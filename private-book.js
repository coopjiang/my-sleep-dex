// The old Box format remains independent. A previously paired client can save
// its Box without knowing about the read-only archive or the progress file.
window.PrivateBook=(()=>{
  'use strict';
  const files=(c,resource,session)=>session?{
    read:version=>session.read(resource,version),
    write:(version,data)=>session.write(resource,version,data)
  }:window.BoxGithub({repo:c.repo,token:c.token,resource});
  const scope=(c,resource)=>'my-sleep-dex/'+resource+'/1/github/'+c.repo;
  // GitHub's fieldbook is read-only. The local envelope contains just the
  // rating groups and authenticates both the pairing and the remote revision.
  // A dot cannot occur in an old base64url fieldbook envelope.
  const cachePrefix='fieldbook-ratings-v1.';
  const cacheScope=(link,version)=>scope(link,'local/fieldbook-ratings')+'/'+version;
  const groups=['RATING_DATA','BERRY_MAX_DATA','FINAL_RATINGS'];
  const empty=()=>({stars:[],checks:[]});
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  let archiveVersion,checkedAt=0;

  function clear(){
    if(archiveVersion){
      window.applyPrivateRatings(null);
      window.applyPrivateBook(null);
    }
    archiveVersion=undefined;checkedAt=0;
  }
  function parse(text){
    try{
      return JSON.parse(text,(key,value)=>{
        if(['__proto__','prototype','constructor'].includes(key))throw Error('invalid');
        return value;
      });
    }catch{throw Error('invalid')}
  }
  function install(text,local=false){
    const payload=parse(text);
    if(!local&&(payload?.format!=='my-sleep-dex/fieldbook/1'||!payload.book))throw Error('invalid');
    const source=local?payload:payload.ratings;
    if(!source||typeof source!=='object'||Array.isArray(source))throw Error('invalid');
    const ratings=Object.fromEntries(Object.entries(source).filter(([key])=>groups.includes(key)));
    if(local&&Object.keys(source).length!==Object.keys(ratings).length)throw Error('invalid');
    // The rendering modules validate the schema and allowed catalog identifiers.
    // Old rating templates also contain text interpolated into HTML attributes.
    JSON.stringify(ratings,(k,v)=>{
      if(/[<>"&\x00-\x1f]/.test(k)||typeof v==='string'&&/[<>"&\x00-\x1f]/.test(v))throw Error('invalid');
      return v;
    });
    try{
      window.applyPrivateRatings(ratings);
      if(local)window.Box.applied();
      else window.applyPrivateBook(payload.book);
      return ratings;
    }catch{
      window.applyPrivateRatings(null);
      window.applyPrivateBook(null);
      archiveVersion=undefined;checkedAt=0;
      throw Error('invalid');
    }
  }
  async function cacheRatings(link,key,io,vault,version,ratings){
    try{
      const data=await io.seal(key,cacheScope(link,version),JSON.stringify(ratings));
      await vault.saveArchive({version,data:cachePrefix+data});
    }catch{
      // A full device can still use the verified in-memory ratings. Do not
      // leave an older full-book cache behind if migration cannot finish.
      await vault.clearArchive().catch(()=>{});
    }
  }
  async function restore(link,vault){
    if(archiveVersion)return;
    const io=window.BoxSyncStorage;
    try{
      const cached=await vault.readArchive();
      if(!cached)return;
      if(typeof cached.version!=='string'||!/^[0-9a-f]{40}$/.test(cached.version)||
         typeof cached.data!=='string')throw Error('invalid');
      const key=await io.importKey(link.secret);
      const local=cached.data.startsWith(cachePrefix);
      const text=local?await io.open(key,cacheScope(link,cached.version),cached.data.slice(cachePrefix.length)):
        await io.open(key,scope(link,'fieldbook'),cached.data);
      if(window.Box.isEditing())throw Error('busy');
      const ratings=install(text,local);
      archiveVersion=cached.version;
      if(!local)await cacheRatings(link,key,io,vault,cached.version,ratings);
      // A local read must not delay the next check for changes on GitHub.
      checkedAt=0;
    }catch(e){
      if(e.message==='busy')throw e;
      // A damaged or evicted cache must never prevent a fresh download.
      await vault.clearArchive().catch(()=>{});
    }
  }
  async function readBook(link,key,io,vault,force,session){
    // With a tree already in hand we can detect an updated archive immediately
    // without touching either the blob or the user's rating filters otherwise.
    if(session?session.versions.fieldbook===(archiveVersion??0):
       !force&&checkedAt&&Date.now()-checkedAt<300000)return;
    const update=await files(link,'fieldbook',session).read(archiveVersion);
    if(update?.version){
      const text=await io.open(key,scope(link,'fieldbook'),update.data);
      if(window.Box.isEditing())throw Error('busy');
      const ratings=install(text);
      archiveVersion=update.version;
      await cacheRatings(link,key,io,vault,update.version,ratings);
    }else if(update?.version===0){
      clear();
      await vault.clearArchive().catch(()=>{});
    }
    checkedAt=Date.now();
  }

  function normalize(value){
    const validStar=id=>typeof id==='string'&&(/^(?:f(?:[1-9]|1\d|20))$/.test(id)||
      id.startsWith('p')&&window.DEX.some(([n])=>n===id.slice(1)));
    const validCheck=id=>typeof id==='string'&&/^(?:[0-3]-\d{1,4}|t\d{1,4})$/.test(id);
    const list=(a,valid)=>{
      if(!Array.isArray(a)||a.length>4096||!a.every(valid))throw Error('invalid');
      return [...new Set(a)].sort();
    };
    return {stars:list(value?.stars,validStar),checks:list(value?.checks,validCheck)};
  }
  // Each checkbox is a boolean. Apply changes relative to this device's last
  // acknowledged state, preserving independent changes made on other devices.
  function merge(base,local,remote){
    const result=empty();
    for(const name of Object.keys(result)){
      const before=new Set(base[name]),now=new Set(local[name]),next=new Set(remote[name]);
      for(const id of before)if(!now.has(id))next.delete(id);
      for(const id of now)if(!before.has(id))next.add(id);
      result[name]=[...next].sort();
    }
    return result;
  }
  async function progress(link,key,io,remember,session,attempt=0){
    const client=window.DexProgress;
    const api=files(link,'progress',session),context=scope(link,'progress');
    const base=normalize(link.progress?.data??empty()),version=link.progress?.version??0;
    const incoming=session?.versions.progress===version?null:await api.read(version);
    if(incoming?.version===0&&version)throw Error('missing');
    let remote=base,nextVersion=version;
    if(incoming?.version){
      const json=await io.open(key,context,incoming.data);
      const data=parse(json);
      if(data?.format!=='my-sleep-dex/progress/1'||Object.keys(data).length!==3)throw Error('invalid');
      remote=normalize(data);nextVersion=incoming.version;
    }
    const local=client.snapshot();
    const next=local===null?remote:merge(base,normalize(local),remote);
    const unchanged=()=>{if(!equal(client.snapshot(),local))throw Error('busy')};
    if(!equal(next,remote)){
      const text=JSON.stringify({format:'my-sleep-dex/progress/1',...next});
      const data=await io.seal(key,context,text);
      unchanged();
      try{nextVersion=await api.write(nextVersion,data)}
      catch(e){
        if(e.message!=='conflict')throw e;
        if(attempt)throw Error('stale');
        // The previous tree predates the winning write.
        const fresh=session&&await BoxGithub.session({repo:link.repo,token:link.token});
        if(session&&!fresh)throw Error('stale');
        return progress(link,key,io,remember,fresh,1);
      }
    }
    // A successful PUT must advance the baseline even if the user has already
    // toggled an item again. Rebase those newer changes onto the accepted copy
    // so that a quick undo and independent edits from another device both survive.
    const latest=client.snapshot(),edited=!equal(local,latest);
    const visible=edited&&latest!==null?merge(normalize(local??empty()),normalize(latest),next):next;
    // A different tab may already have updated localStorage, while this
    // tab's UI still shows an older copy. Both must agree with the merge.
    const storageChanged=latest===null?!!nextVersion:!equal(normalize(latest),visible);
    if(storageChanged||!equal(normalize(client.read()),visible))client.apply(visible);
    if(nextVersion!==version||!equal(base,next)){
      await remember({...link,progress:{version:nextVersion,data:next}});
    }
    if(edited)throw Error('busy');
  }
  async function sync(link,remember,vault,force,session){
    const io=window.BoxSyncStorage;
    const key=await io.importKey(link.secret);
    await readBook(link,key,io,vault,force,session);
    if(window.DexProgress)await progress(link,key,io,remember,session);
  }
  return Object.freeze({sync,restore,clear});
})();
