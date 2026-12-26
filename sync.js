// Optional encrypted snapshot sync. Keep an acknowledged content hash and the
// storage provider's version together. Neither wall clock nor Box date wins a race.
window.BoxSync = (() => {
  'use strict';
  const io=window.BoxSyncStorage, store=window.BoxStore, vault=io.vault();
  const subscribers=new Set(), lockName='my-sleep-dex.sync.v1';
  let config=null, link=null, conflict=null, channel, timer, running=false, queued=false;
  let phase='loading', error='', failures=0, lastSync=0;
  const summary=data=>({count:data.pokemon.length,date:data.date,candy:data.candy.length,
    inventory:Object.keys(data.inventory).length,friendship:Object.keys(data.friendship).length});
  // Counts alone can be identical after conflicting edits. Show a few concrete
  // differences without exposing either full snapshot to the general status UI.
  function differences(left,right){
    const names=Object.fromEntries(window.DEX), a=[], b=[];
    const values=(p,q)=>{
      if(!p)return '—';
      const field=q&&Object.keys({...p,...q}).find(k=>JSON.stringify(p[k])!==JSON.stringify(q[k]));
      const label=names[p.id]+' · Lv. '+p.level;
      if(!field||field==='id'||field==='level')return label;
      if(field==='ingredients')return label+' · '+p.ingredients.map(i=>window.YIELDS[i-1].name).join(', ');
      if(field==='subSkills')return label+' · '+p.subSkills.map(i=>window.BOX_ART.subSkill[i]).join(', ');
      if(field==='stats'){
        const metrics=s=>({...s,yields:undefined,...s?.yields});
        const x=metrics(p.stats),y=metrics(q.stats);
        const id=Object.keys({...x,...y}).find(k=>x[k]!==y[k]);
        if(id)return label+' · '+(window.YIELDS[id-1]?.name||id)+' '+(x[id]??'—');
        return label+' · RaenonX '+(p.stats?'✓':'—');
      }
      return label+' · '+field+' '+(p[field]??'—');
    };
    for(let i=0;i<Math.max(left.pokemon.length,right.pokemon.length)&&a.length<3;i++){
      const p=left.pokemon[i],q=right.pokemon[i];
      if(JSON.stringify(p)===JSON.stringify(q))continue;
      const prefix='#'+String(i+1).padStart(3,'0')+' ';
      a.push(prefix+values(p,q));b.push(prefix+values(q,p));
    }
    const candy=d=>Object.fromEntries(d.candy.map(row=>[row.family[0],row.count]));
    for(const [x,y,title] of [[candy(left),candy(right),i=>'🍬 '+names[i]],
      [left.inventory,right.inventory,i=>window.YIELDS[i-1].name],
      [left.friendship,right.friendship,i=>'♡ '+names[i]]]){
      for(const i of Object.keys({...x,...y})){
        if(a.length===3)break;
        if(x[i]!==y[i]){a.push(title(i)+' × '+(x[i]??'—'));b.push(title(i)+' × '+(y[i]??'—'))}
      }
    }
    return {local:a,cloud:b};
  }
  const getState=()=>({provider:config?.provider||null,preview:!!config?.preview,connected:!!link,
    repo:link?.repo||'',phase,error,lastSync,local:{...summary(store.live),details:conflict?.local.slice()||[]},
    remote:conflict?{...summary(conflict.box),details:conflict.cloud.slice()}:null});
  function status(next,code=''){
    phase=next;error=code;
    for(const listener of subscribers)listener(getState());
  }
  const subscribe=listener=>{subscribers.add(listener);return ()=>subscribers.delete(listener)};
  const backend=c=>c.provider==='github'?window.BoxGithub({repo:c.repo,token:c.token}):io.relay({key:c.key});
  const context=c=>'my-sleep-dex/box/1/'+c.provider+'/'+(c.repo||'relay');
  function snapshot(data){
    const json=JSON.stringify(store.sanitize(data));
    if(json.length>3000000)throw Error('tooLarge');
    return json;
  }
  async function decode(c,data) {
    const json=await io.open(await io.importKey(c.secret),context(c),data);
    let box;
    try{box=JSON.parse(json)}catch{throw Error('invalid')}
    // Refuse partial exports or unknown fields instead of losing them on the next save.
    if(snapshot(box)!==json)throw Error('invalid');
    return {box,hash:await io.digest(json)};
  }
  async function encode(c,json){
    const data=await io.seal(await io.importKey(c.secret),context(c),json);
    if(data.length>4100000)throw Error('tooLarge');
    return data;
  }
  function checkStore(){
    try{
      if(!store.current){
        if(Box.isEditing())throw Error('busy');
        if(store.reload())Box.applied();
      }
      if(store.unavailable)throw Error('storage');
    }catch(e){throw Error(e.message==='busy'?'busy':'storage')}
  }
  function apply(data){
    if(Box.isEditing())throw Error('busy');
    try{if(store.replace(data,{remote:true}))Box.applied()}catch{throw Error('storage')}
  }
  async function remember(next){
    await vault.save(next);
    link=next;
  }
  async function acknowledge(version,base,local){
    const now=Date.now();
    if(link.generation!==store.generation||link.version!==version||link.base!==base||now-(link.lastSync||0)>300000){
      await remember({...link,version,base,generation:store.generation,lastSync:now});
    }
    conflict=null;
    if(link.provider==='github'&&window.PrivateBook){
      await PrivateBook.sync(link,remember);
    }
    lastSync=now;failures=0;
    if(store.live!==local||!store.current){queued=true;status('pending')}
    else status('synced');
  }
  async function reconcile(choice,attempt=0){
    const api=backend(link);
    // A missing local store is a fresh download, never a request to delete a Box.
    const changed=await api.read(choice||!store.saved||link.generation!==store.generation?0:link.version);
    if(changed?.version===0&&(link.version||link.joining))throw Error('missing');
    if(changed&&link.provider==='relay'&&changed.version<link.version)throw Error('stale');
    const remote=changed?.version?await decode(link,changed.data):null;
    checkStore();
    const local=store.live, json=snapshot(local), hash=await io.digest(json);
    const version=changed?.version??link.version, remoteHash=remote?.hash??link.base;
    if(local!==store.live||!store.current)throw Error('busy');
    if(choice&&(!conflict||conflict.hash!==hash||conflict.version!==version||
        conflict.remoteHash!==remoteHash||conflict.secret!==link.secret)){
      choice=null; // The confirmation only covers the exact pair that was displayed.
    }
    const detached=link.version&&link.generation!==store.generation;
    if(detached&&!remote)throw Error('busy');
    if(!store.saved&&link.version){
      // localStorage may have been cleared while a conditional GET was in flight.
      if(!remote)throw Error('busy');
      choice='remote';
    }
    if(hash===remoteHash&&version){
      if(!store.saved)apply(local);
      return acknowledge(version,hash,store.live);
    }
    if(remote&&!choice&&(detached||remoteHash!==link.base)){
      if(!store.saved||(!detached&&hash===link.base))choice='remote';
      else {
        conflict={hash,remoteHash,version,secret:link.secret,box:remote.box,...differences(local,remote.box)};
        status('conflict');
        return;
      }
    }
    if(choice==='remote'){
      apply(remote.box);
      return acknowledge(version,remoteHash,store.live);
    }
    // A fresh create or a local edit against an unchanged remote snapshot.
    const data=await encode(link,json);
    if(local!==store.live||!store.current)throw Error('busy');
    try{
      const next=await api.write(version,data);
      return acknowledge(next,hash,local);
    }catch(e){
      if(e.message!=='conflict')throw e;
      if(attempt)throw Error('stale');
      return reconcile(null,attempt+1);
    }
  }
  async function connect(kind,input){
    if(link)throw Error('exists');
    const {provider,preview}=config;
    let c;
    if(kind==='create'){
      c={provider,secret:io.random()};
      if(provider==='relay')c.key=preview?await io.createKey():io.checkKey(input.key?.trim());
      else c.repo=input.repo?.trim();
    }else c=io.unpack(input.code?.trim(),provider);
    if(provider==='github')c.token=input.token?.trim();
    const first=await backend(c).read(0);
    if(kind==='create'){
      if(first?.version!==0)throw Error('exists');
      if(!store.saved)apply(store.live);
    }else{
      if(!first?.version)throw Error('missing');
      await decode(c,first.data); // Wrong codes never replace a saved link or local data.
    }
    // Save key material before the first upload, including recovery after a lost response.
    await remember({...c,version:0,base:null,lastSync:0,joining:kind==='join'});
    conflict=null;
  }
  function schedule(delay){
    clearTimeout(timer);
    timer=setTimeout(()=>sync().catch(()=>{}),delay);
  }
  async function loadLink(){
    const saved=await vault.load();
    if(saved&&saved.provider!==config.provider)throw Error('invalid');
    if(link?.secret!==saved?.secret||link?.repo!==saved?.repo){window.PrivateBook?.clear();lastSync=0;conflict=null}
    link=saved;lastSync=Math.max(lastSync,link?.lastSync||0);
  }
  async function task(kind,input){
    if(kind==='disconnect'){
      await vault.clear();
      window.PrivateBook?.clear();
      link=null;conflict=null;lastSync=0;failures=0;
      status('off');notifyTabs();return;
    }
    if(!window.isSecureContext||!crypto?.subtle||!window.indexedDB||!navigator.locks)throw Error('unsupported');
    if(!config)config=await io.config();
    await loadLink();
    checkStore();
    if(kind==='create'||kind==='join'){
      await connect(kind,input);
      notifyTabs();
    }
    if(!link){status('off');return}
    if(kind==='resolve'&&!['local','remote'].includes(input))throw Error('invalid');
    status('syncing');
    await reconcile(kind==='resolve'?input:null);
  }
  async function run(kind='sync',input={}){
    if(running){
      if(kind==='sync'){queued=true;return}
      throw Error('busy');
    }
    running=true;clearTimeout(timer);queued=false;
    if(kind!=='sync')status('syncing');
    try{
      if(!navigator.locks)throw Error('unsupported');
      await navigator.locks.request(lockName,()=>task(kind,input));
    }catch(e){
      const safe=['offline','auth','private','key','storage','invalid','missing','exists','stale','tooLarge','unsupported','rate','busy'];
      const code=safe.includes(e?.message)?e.message:'invalid';
      if(['auth','private','key','missing'].includes(code))window.PrivateBook?.clear();
      if(code==='busy'&&link)status('pending');
      else {failures++;status('error',code)}
      throw Error(code);
    }finally{
      running=false;
      if(queued)schedule(500);
      else if(link&&phase==='pending')schedule(2500);
      else if(!document.hidden&&phase==='error'&&['offline','rate','stale'].includes(error)){
        schedule(error==='rate'?120000:Math.min(120000,3000*2**Math.min(failures,6)));
      }else if(link&&!document.hidden&&phase==='synced')schedule(config.provider==='github'?30000:8000);
    }
  }
  function sync(){return run()}
  function wake(){
    if(!document.hidden&&!running&&phase!=='conflict')schedule(100);
  }
  const notifyTabs=()=>channel?.postMessage('refresh');
  async function pairingCode(){
    if(!link?.version||running)throw Error('busy');
    const saved=await vault.load();
    if(!saved||saved.secret!==link.secret)throw Error('stale');
    return io.pairing(link);
  }
  function remoteBackup(){
    if(phase!=='conflict'||!conflict)return null;
    return new Blob([JSON.stringify(conflict.box)],{type:'application/json'});
  }
  function progressChanged(){
    if(link?.provider!=='github'||phase==='conflict')return;
    if(running)queued=true;
    else{status('pending');schedule(600)}
  }
  function start(){
    store.subscribe(()=>{
      if(!link)return;
      if(running)queued=true;
      else{status('pending');schedule(600)}
    });
    window.addEventListener('storage',e=>{if(e.key===store.key||e.key===null||e.key===window.DexProgress?.key)schedule(100)});
    window.addEventListener('online',wake);
    window.addEventListener('focus',wake);
    window.addEventListener('pageshow',wake);
    document.addEventListener('visibilitychange',wake);
    document.addEventListener('close',()=>{if(phase==='pending')wake()},true);
    try{
      channel=new BroadcastChannel(lockName);
      channel.onmessage=()=>schedule(100);
    }catch{}
    sync().catch(()=>{});
  }
  document.addEventListener('DOMContentLoaded',start,{once:true});
  return Object.freeze({getState,subscribe,pairingCode,remoteBackup,sync,progressChanged,
    create:options=>run('create',options),join:options=>run('join',options),
    disconnect:()=>run('disconnect'),resolve:choice=>run('resolve',choice)});
})();
