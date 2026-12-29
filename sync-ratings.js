// Derived comparisons travel separately from Box edits and measured ratings.
// Compress the entire map before sealing; repeated peaks and builds are common.
window.SyncRatings=(()=>{
  'use strict';
  const format='my-sleep-dex/ratings/1';
  // Keep the last published ID for older paired clients. Only change it when
  // the solo rating model changes, independently of static asset revisions.
  const currentModel='v=804586d9236c';
  // These releases used the cache script's query as their ID. They share
  // the same solo ratings. BoxPercentiles still verifies each live result.
  const legacyModels=new Set(['v=11caa423273a','v=ffba247a00ff']);
  // The outer base64url envelope has a 29 byte header + IV + tag. The inner
  // base64 is ASCII because BoxSyncStorage authenticates and seals UTF-8 text.
  const maxEnvelope=4100000,maxPacked=Math.floor((maxEnvelope*3/4-29)/4)*3;
  const maxJson=24*1024*1024;
  const validModel=m=>typeof m==='string'&&m.length>0&&m.length<=256;
  function collect(rows){
    const map=new Map();
    if(!Array.isArray(rows))throw Error('invalid');
    for(const pair of rows){
      if(!Array.isArray(pair)||pair.length!==2)throw Error('invalid');
      const [id,scores]=pair;
      if(typeof id!=='string'||!id||map.has(id)||!scores||
          typeof scores!=='object'||Array.isArray(scores))throw Error('invalid');
      // BoxPercentiles validates each result against its matching live run.
      map.set(id,scores);
    }
    return map;
  }

  async function transform(bytes,compress){
    const Codec=compress?window.CompressionStream:window.DecompressionStream;
    if(!Codec)throw Error('unsupported');
    const limit=compress?maxPacked:maxJson;
    const reader=new Blob([bytes]).stream().pipeThrough(new Codec('gzip')).getReader();
    let length=0;
    const chunks=[];
    try{
      for(;;){
        const {value,done}=await reader.read();
        if(done)break;
        length+=value.byteLength;
        if(length>limit){
          await reader.cancel().catch(()=>{});
          throw Error('tooLarge');
        }
        chunks.push(value);
      }
    }finally{reader.releaseLock()}
    const result=new Uint8Array(length);
    let offset=0;
    for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.byteLength}
    return result;
  }
  function base64(bytes){
    let text='';
    for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(text);
  }
  // Put like species together and omit repeated property names. The digits
  // of every result, including ties, travel without rounding.
  function pack(scores){
    return Object.entries(scores).map(([metric,s])=>s===null?[metric]:
      [metric,s.pr,s.rank,s.pool,s.value,s.peak,s.best.nature,s.best.skillLevel,s.best.subs,s.best.foods]);
  }
  function unpack(rows){
    if(!Array.isArray(rows)||!rows.length||rows.length>32)throw Error('invalid');
    const scores={};
    for(const row of rows){
      if(!Array.isArray(row)||![1,10].includes(row.length))throw Error('invalid');
      const [metric,pr,rank,pool,value,peak,nature,skillLevel,subs,foods]=row;
      if(typeof metric!=='string'||!/^(regular|favorite|berry|berryCount|skill|food|ingA|ingB|food-\d+)$/.test(metric)||
          Object.hasOwn(scores,metric))throw Error('invalid');
      scores[metric]=row.length===1?null:{pr,rank,pool,value,peak,best:{nature,skillLevel,subs,foods},source:'model'};
    }
    return scores;
  }
  async function encode(entries,model){
    if(!validModel(model))throw Error('invalid');
    let bytes;
    try{
      const rows=Array.from(collect([...entries]),([id,scores])=>[id,pack(scores)]);
      rows.sort(([a],[b])=>a<b?-1:a>b?1:0);
      bytes=new TextEncoder().encode(JSON.stringify({format,model,rows}));
    }catch{throw Error('invalid')}
    if(bytes.length>maxJson)throw Error('tooLarge');
    return base64(await transform(bytes,true));
  }
  async function decode(text,model){
    if(!validModel(model)||typeof text!=='string'||!text)throw Error('invalid');
    if(text.length>maxPacked/3*4)throw Error('tooLarge');
    try{
      const binary=atob(text);
      if(btoa(binary)!==text)throw Error('invalid');
      const packed=new Uint8Array(binary.length);
      for(let i=0;i<binary.length;i++)packed[i]=binary.charCodeAt(i);
      const bytes=await transform(packed,false);
      const json=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
      const data=JSON.parse(json);
      if(data?.format!==format||!validModel(data.model))throw Error('invalid');
      if(data.model!==model&&!(model===currentModel&&legacyModels.has(data.model)))return null;
      return collect(data.rows.map(pair=>{
        if(!Array.isArray(pair)||pair.length!==2)throw Error('invalid');
        return [pair[0],unpack(pair[1])];
      }));
    }catch(e){
      if(e?.message==='tooLarge'||e?.message==='unsupported')throw e;
      throw Error('invalid');
    }
  }

  const context=link=>format+'/github/'+link.repo;
  // A cached blob must be bound to the acknowledged Git revision. Changing
  // just its IndexedDB version label must not make stale ratings authoritative.
  const cacheScope=(link,version)=>context(link)+'/local/'+version;
  async function remember(link,key,version,text){
    const io=window.BoxSyncStorage;
    try{
      const vault=io.vault();
      if(!vault.saveRatings)return;
      const data=await io.seal(key,cacheScope(link,version),text);
      await vault.saveRatings({version,data});
    }catch{/* A full or unavailable cache must not block sync. */}
  }
  function api(link,session){
    if(link?.provider!=='github')throw Error('invalid');
    if(session)return {
      read:version=>session.read('ratings',version),
      write:(version,data)=>session.write('ratings',version,data)
    };
    return window.BoxGithub({repo:link.repo,token:link.token,resource:'ratings'});
  }
  async function read(link,knownVersion,session){
    const client=api(link,session),io=window.BoxSyncStorage;
    const version=session?.versions.ratings;
    if(version&&version!==knownVersion){
      const vault=io.vault();
      try{
        const cached=await vault.readRatings?.();
        if(cached?.version===version){
          const key=await io.importKey(link.secret);
          return {version,data:await io.open(key,cacheScope(link,version),cached.data)};
        }
      }catch{
        await vault.clearRatings?.().catch(()=>{});
      }
    }
    const file=await client.read(knownVersion);
    if(!file?.version)return file;
    const key=await io.importKey(link.secret);
    const data=await io.open(key,context(link),file.data);
    const result={version:file.version,data};
    // Cache only after the model and live score checks have succeeded.
    if(session)result.cache=()=>remember(link,key,file.version,data);
    return result;
  }
  async function write(link,version,entries,model,session){
    const client=api(link,session);
    const io=window.BoxSyncStorage,key=await io.importKey(link.secret);
    const text=await encode(entries,model);
    const data=await io.seal(key,context(link),text);
    if(data.length>maxEnvelope)throw Error('tooLarge');
    const sha=await client.write(version,data);
    if(session)await remember(link,key,sha,text);
    return sha;
  }
  return Object.freeze({model:currentModel,encode,decode,read,write});
})();
