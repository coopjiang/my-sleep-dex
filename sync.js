// Optional encrypted snapshot sync. Keep an acknowledged content hash and the
// storage provider's version together. Neither wall clock nor Box date wins a race.
window.BoxSync = (() => {
  'use strict';
  const io=window.BoxSyncStorage, store=window.BoxStore, vault=io.vault();
  const subscribers=new Set(), lockName='my-sleep-dex.sync.v1';
  const autoKey='my-sleep-dex.sync.auto';
  function preference(){
    try{return localStorage.getItem(autoKey)!=='0'}catch{return false}
  }
  let autoSync=preference(),localDeferred=false;
  let config=null, link=null, conflict=null, channel, timer, running=false, queued=false;
  let phase='loading', error='', failures=0, lastSync=0;
  const summary=data=>({count:data.pokemon.length,date:data.date,candy:data.candy.length,
    inventory:Object.values(data.inventory).reduce((n,q)=>n+q,0),friendship:Object.keys(data.friendship).length});
  // Counts alone can be identical after conflicting edits. Show a few concrete
  // differences without exposing either full snapshot to the general status UI.
  function differences(left,right){
    const names=Object.fromEntries(window.DEX), a=[], b=[];
    const values=(p,q)=>{
      if(!p)return '—';
      const field=q&&Object.keys({...p,...q}).find(k=>JSON.stringify(p[k])!==JSON.stringify(q[k]));
      const label=names[p.id]+' · Lv. '+(p.levelUnknown?'—':p.level);
      if(!field||field==='id'||field==='level')return label;
      if(field==='ingredients')return label+' · '+p.ingredients.map(i=>window.YIELDS[i-1].name).join(', ');
      if(field==='subSkills')return label+' · '+p.subSkills.map(i=>window.BOX_ART.subSkill[i]??'—').join(', ');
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
  const getState=()=>({provider:link?.provider||config?.provider||null,preview:!!config?.preview,connected:!!link,autoSync,
    repo:link?.repo||'',ratingCount:window.SyncModel?.count,phase,error,lastSync,local:{...summary(store.live),details:conflict?.local.slice()||[]},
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
  async function acknowledge(version,base,local,force){
    const now=Date.now();
    if(link.generation!==store.generation||link.version!==version||link.base!==base||now-(link.lastSync||0)>300000){
      await remember({...link,version,base,generation:store.generation,lastSync:now});
    }
    conflict=null;
    if(link.provider==='github'&&window.PrivateBook){
      await PrivateBook.sync(link,remember,vault,force);
    }
    if(link.provider==='github'&&window.SyncModel){
      try{await SyncModel.sync(link,local,force)}
      catch(e){
        // A bad rating archive must not evict the independent fieldbook or
        // undo the Box acknowledgement. Allow retry on the next manual sync.
        if(['invalid','key','missing','unsupported','tooLarge'].includes(e.message))throw Error('ratings');
        throw e;
      }
    }
    lastSync=now;failures=0;
    if(store.live!==local||!store.current){queued=true;status('pending')}
    else status('synced');
  }
  // The Box has no immutable per-Pokémon IDs. Never guess which individuals,
  // slots, deletions or reordered rows correspond across competing edits.
  function combine(base,local,cloud){
    const next={...cloud};
    for(const section of ['pokemon','inventory','candy','friendship']){
      const here=JSON.stringify(local[section]),there=JSON.stringify(cloud[section]);
      if(here===there)continue;
      const was=JSON.stringify(base[section]);
      if(here===was)continue;
      if(there!==was)return null;
      next[section]=local[section];
    }
    // Date is export metadata only. It never decides which data to keep.
    if(local.date>cloud.date)next.date=local.date;
    return next;
  }
  function showConflict(local,hash,remote,version){
    conflict={hash,remoteHash:remote.hash,version,secret:link.secret,box:remote.box,...differences(local,remote.box)};
    status('conflict');
  }
  async function mergeBase(api){
    // Existing pairings already keep both values in the device vault. A
    // provider without a pinned snapshot requires a manual choice.
    if(!api.readBase||!link.version||!link.base||!link.generation||link.generation==='legacy')return null;
    try{
      const prior=await decode(link,await api.readBase(link.version));
      return prior.hash===link.base?prior.box:null;
    }catch(e){
      // A pruned or unauthenticated ancestor must never authorize a merge.
      if(['invalid','missing','key','tooLarge'].includes(e.message))return null;
      throw e;
    }
  }
  async function mergeChanges(api,local,hash,remote,version,force,attempt){
    const verify=async(expected)=>{
      const saved=await vault.load();
      if(!saved||['provider','repo','secret','token','version','base','generation'].some(k=>saved[k]!==link[k])){
        throw Error('stale');
      }
      if(!store.current||!store.saved||store.generation!==link.generation||Box.isEditing()||
          expected&&store.live!==expected)throw Error('busy');
    };
    if(Box.isEditing())throw Error('busy');
    const base=await mergeBase(api);
    await verify(local);
    const merged=base&&combine(base,local,remote.box);
    if(!merged)return showConflict(local,hash,remote,version);
    const json=snapshot(merged),digest=await io.digest(json);
    let next=version;
    try{
      if(digest===remote.hash){
        // A concurrent upload may already include all our edits. Check that
        // the read is still current after fetching the historical blob.
        if(await api.read(version))throw Error('conflict');
      }else{
        const data=await encode(link,json);
        next=await api.write(version,data,()=>verify(local));
      }
    }catch(e){
      if(e.message!=='conflict')throw e;
      await verify(local);
      if(attempt)throw Error('stale');
      return reconcile(null,force,attempt+1);
    }
    // Rebase an edit saved during the PUT on the exact accepted version.
    // A second collision still needs a decision. Never acknowledge a merge
    // while the local device is showing an older copy of the changed section.
    await verify();
    const latest=store.live;
    const visible=latest===local?merged:combine(local,latest,merged);
    if(!visible){
      const fresh=await io.digest(snapshot(latest));
      await verify(latest);
      return showConflict(latest,fresh,{box:merged,hash:digest},next);
    }
    const pending=visible!==merged&&snapshot(visible)!==json;
    apply(visible);
    return acknowledge(next,digest,pending?merged:store.live,force);
  }
  async function reconcile(choice,force,attempt=0){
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
      return acknowledge(version,hash,store.live,force);
    }
    if(remote&&!choice&&(detached||remoteHash!==link.base)){
      if(!store.saved||(!detached&&hash===link.base))choice='remote';
      else if(!detached&&link.provider==='github'&&link.version&&link.base){
        return mergeChanges(api,local,hash,remote,version,force,attempt);
      }else return showConflict(local,hash,remote,version);
    }
    if(choice==='remote'){
      apply(remote.box);
      return acknowledge(version,remoteHash,store.live,force);
    }
    // A fresh create or a local edit against an unchanged remote snapshot.
    const data=await encode(link,json);
    if(local!==store.live||!store.current)throw Error('busy');
    try{
      const next=await api.write(version,data);
      return acknowledge(next,hash,local,force);
    }catch(e){
      if(e.message!=='conflict')throw e;
      if(attempt)throw Error('stale');
      return reconcile(null,force,attempt+1);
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
    if(autoSync)timer=setTimeout(()=>run('auto').catch(()=>{}),delay);
  }
  function updateAuto(enabled){
    if(autoSync===enabled)return;
    autoSync=enabled;
    clearTimeout(timer);
    status(!enabled&&phase==='synced'?'manual':phase,error);
    if(enabled&&link&&!running&&phase!=='conflict')schedule(100);
  }
  function setAutoSync(enabled){
    if(typeof enabled!=='boolean')throw Error('invalid');
    try{localStorage.setItem(autoKey,enabled?'1':'0')}catch{throw Error('storage')}
    updateAuto(enabled);
  }
  async function loadLink(){
    const saved=await vault.load();
    if(saved&&!['github','relay'].includes(saved.provider))throw Error('invalid');
    if(link?.secret!==saved?.secret||link?.repo!==saved?.repo){window.PrivateBook?.clear();window.SyncModel?.clear();lastSync=0;conflict=null}
    link=saved;lastSync=Math.max(lastSync,link?.lastSync||0);
  }
  async function localStatus(){
    if(conflict){status('conflict');return}
    const progress=link.provider==='github'&&window.DexProgress;
    const current=progress&&progress.snapshot();
    if(current&&JSON.stringify(current)!==JSON.stringify(progress.read()))progress.apply(current);
    const dirty=store.saved&&await io.digest(snapshot(store.live))!==link.base;
    const changed=current&&!['stars','checks'].every(k=>
      JSON.stringify([...current[k]].sort())===JSON.stringify(link.progress?.data[k]||[]));
    status(dirty||changed?'pending':'manual');
  }
  async function task(kind,input){
    if(kind==='disconnect'){
      await vault.clear();
      window.PrivateBook?.clear();window.SyncModel?.clear();
      link=null;conflict=null;lastSync=0;failures=0;
      status('off');notifyTabs();return;
    }
    if(!window.isSecureContext||!crypto?.subtle||!window.indexedDB||!navigator.locks)throw Error('unsupported');
    await loadLink();
    checkStore();
    // Restore the paired device's last validated ciphertext before even
    // fetching site configuration. Manual mode makes no startup requests.
    localDeferred=false;
    if(link?.provider==='github')await window.PrivateBook?.restore(link,vault);
    const background=kind==='auto'||kind==='local';
    if(background)autoSync=preference();
    if(link&&background&&(!autoSync||kind==='local'))return localStatus();
    if(link)status('syncing');
    if(!config)config=await io.config();
    if(link&&link.provider!==config.provider)throw Error('invalid');
    if(link&&background&&!autoSync)return localStatus();
    if(kind==='create'||kind==='join'){
      await connect(kind,input);
      notifyTabs();
    }
    if(!link){status('off');return}
    if(kind==='resolve'&&!['local','remote'].includes(input))throw Error('invalid');
    if(phase!=='syncing')status('syncing');
    // Give a cold pairing a head start on the visible cards. Regular
    // polling and a stalled connection must not block an Update.
    const release=link.provider==='github'&&window.SyncModel&&SyncModel.count==null&&window.BoxPercentiles?.hold?.();
    const timeout=release?setTimeout(release,6000):null;
    try{await reconcile(kind==='resolve'?input:null,kind==='sync')}
    finally{if(release){clearTimeout(timeout);release()}}
  }
  async function run(kind='sync',input={}){
    const background=kind==='auto'||kind==='local';
    if(running){
      if(background){localDeferred=true;return}
      if(kind==='sync'){queued=true;return}
      throw Error('busy');
    }
    running=true;clearTimeout(timer);queued=false;
    if(!background&&kind!=='sync')status('syncing');
    try{
      if(!navigator.locks)throw Error('unsupported');
      await navigator.locks.request(lockName,async()=>{
        try{await task(kind,input)}
        catch(e){
          if(['auth','private','key','missing','invalid'].includes(e.message)&&link?.provider==='github'){
            window.PrivateBook?.clear();
            await vault.clearArchive().catch(()=>{});
            channel?.postMessage('clear-archive');
          }
          throw e;
        }
      });
    }catch(e){
      const safe=['ratings','offline','auth','private','key','storage','invalid','missing','exists','stale','tooLarge','unsupported','rate','busy'];
      const code=safe.includes(e?.message)?e.message:'invalid';
      if(code==='busy'&&link){localDeferred=true;status('pending')}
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
    if(!document.hidden&&!running&&phase!=='conflict'){
      if(autoSync)schedule(100);
      else if(localDeferred)run('local').catch(()=>{});
    }
  }
  function refreshTab(){
    if(autoSync)schedule(100);
    else run('local').catch(()=>{});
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
    window.BoxPercentiles?.onComputed?.(id=>{
      if(link?.provider!=='github'||phase==='conflict'||!window.SyncModel?.computed(id))return;
      // Coalesce a burst of visible cards. Saves also notify via the store,
      // after Update commits the edited helper to the live Box.
      if(running)queued=true;
      else if(phase==='synced'||phase==='manual'){status('pending');schedule(2200)}
    });
    store.subscribe(()=>{
      if(!link)return;
      if(running)queued=true;
      else{status('pending');schedule(600)}
    });
    window.addEventListener('storage',e=>{
      if(e.key===autoKey||e.key===null)updateAuto(preference());
      if(e.key===store.key||e.key===null||e.key===window.DexProgress?.key)refreshTab();
    });
    window.addEventListener('online',wake);
    window.addEventListener('focus',wake);
    window.addEventListener('pageshow',wake);
    document.addEventListener('visibilitychange',wake);
    document.addEventListener('close',()=>{if(phase==='pending')wake()},true);
    document.addEventListener('focusout',()=>{if(localDeferred)wake()});
    try{
      channel=new BroadcastChannel(lockName);
      channel.onmessage=e=>{
        if(e.data==='clear-archive')window.PrivateBook?.clear();
        else refreshTab();
      };
    }catch{}
    // A returning device may already have requested its first visible cards
    // before IndexedDB finishes opening the vault. Let disk reads win first.
    const release=autoSync&&store.saved&&window.SyncModel&&window.BoxPercentiles?.hold?.();
    const timeout=release?setTimeout(release,6000):null;
    run('auto').catch(()=>{}).finally(()=>{if(release){clearTimeout(timeout);release()}});
  }
  document.addEventListener('DOMContentLoaded',start,{once:true});
  return Object.freeze({getState,subscribe,pairingCode,remoteBackup,sync,progressChanged,setAutoSync,
    create:options=>run('create',options),join:options=>run('join',options),
    disconnect:()=>run('disconnect'),resolve:choice=>run('resolve',choice)});
})();
