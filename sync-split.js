// The repository tree is the manifest. No extra index file changes when an
// individual category changes. Only authenticated payloads reach BoxStore.
window.BoxSplit = (() => {
  'use strict';
  const sections=['pokemon','candy','friendship','inventory','cooking'];
  const resource=k=>k==='pokemon'?'box':k;
  const payload=(box,k)=>box[k]??null;
  const revision=parts=>sections.map(k=>parts[k].version).join('.');
  const io=window.BoxSyncStorage,store=window.BoxStore;
  const hash=data=>io.digest(JSON.stringify(data));
  // The export day is metadata. An old backup or a different time zone must
  // not dirty five independent files merely by changing its date.
  const fingerprint=box=>hash(sections.map(k=>payload(box,k)));

  function open(link,session){
    const versions=session.versions;
    const extra=sections.slice(1).filter(k=>versions[k]);
    const split=extra.length===sections.length-1;
    if((extra.length&&!split)||(split&&!versions.box)||(link.parts&&!split))throw Error('missing');
    const legacy=!!versions.box&&!split;
    const files=()=>Object.fromEntries(sections.map(k=>[k,{version:session.versions[resource(k)]}]));
    let parts=split?files():null;
    let version=split?revision(parts):versions.box;
    const context=k=>'my-sleep-dex/'+k+'/2/github/'+link.repo;
    const cache=new Map();
    function raw(sha){
      if(!cache.has(sha))cache.set(sha,session.readBase(sha));
      return cache.get(sha);
    }
    // Only reuse a local field when both its stored blob SHA and its
    // canonical content hash match this device's authenticated baseline.
    async function assemble(target,local,overlay=false){
      const key=await io.importKey(link.secret);
      const values=await Promise.all(sections.map(async k=>{
        const part=target[k],saved=link.parts?.[k];
        const here=payload(local,k);
        if(saved&&part.version===saved.version&&(overlay||await hash(here)===saved.hash)){
          Object.assign(part,saved);
          return here;
        }
        const text=await io.open(key,context(k),await raw(part.version));
        let record;
        try{record=JSON.parse(text)}catch{throw Error('invalid')}
        if(!record||text!==JSON.stringify({date:record.date,data:record.data})||
            !Object.hasOwn(record,'data'))throw Error('invalid');
        store.sanitize({format:local.format,date:record.date,pokemon:[]});
        part.hash=await hash(record.data);
        part.date=record.date;
        return record.data;
      }));
      const box={format:local.format,date:sections.map(k=>target[k].date).sort().at(-1)};
      sections.forEach((k,i)=>{if(k!=='cooking'||values[i]!==null)box[k]=values[i]});
      const clean=store.sanitize(box);
      if(JSON.stringify(clean)!==JSON.stringify(box))throw Error('invalid');
      return clean;
    }
    async function read(known){
      if(!version)return {version:0};
      // Even an unchanged legacy file needs one authenticated read before
      // an atomic conversion. Old tabs cannot decode the new roster context.
      if(legacy)return {version,data:await raw(version)};
      if(known===version&&link.parts&&revision(link.parts)===version){
        parts=link.parts;
        return null;
      }
      const local=store.live;
      if(known&&link.parts&&link.generation&&link.generation!=='legacy'&&
          known===revision(link.parts)&&await fingerprint(local)!==link.base){
        // Separate files give us an authenticated three-way comparison
        // without fetching the previous roster for an unrelated remote edit.
        const changed=sections.filter(k=>link.parts[k].version!==parts[k].version);
        const untouched=await Promise.all(changed.map(async k=>await hash(payload(local,k))===link.parts[k].hash));
        if(untouched.every(Boolean)){
          const merged=await assemble(parts,local,true);
          if(local.date>merged.date)merged.date=local.date;
          return {version,merged,local};
        }
      }
      return {version,box:await assemble(parts,local)};
    }
    async function ancestor(local){
      if(revision(link.parts)!==link.version)throw Error('invalid');
      const prior=Object.fromEntries(sections.map(k=>[k,{version:link.parts[k].version}]));
      return assemble(prior,local);
    }
    async function publish(box,beforeSend){
      const changes={},next={},key=await io.importKey(link.secret);
      for(const k of sections){
        const data=payload(box,k),digest=await hash(data);
        if(parts?.[k]?.hash===digest){
          next[k]=parts[k];
          continue;
        }
        next[k]={date:box.date,hash:digest};
        changes[resource(k)]=await io.seal(key,context(k),JSON.stringify({date:box.date,data}));
      }
      const names=Object.keys(changes);
      if(names.length===1){
        const [name]=names;
        await session.write(name,versions[name],changes[name],beforeSend);
      }else if(names.length){
        await session.writeMany(changes,beforeSend);
      }
      const updated=session.versions;
      for(const k of sections)next[k].version=updated[resource(k)];
      parts=next;
      version=revision(parts);
      return version;
    }
    return {session,legacy,read,readBase:raw,ancestor,publish,
      get parts(){return parts},get version(){return version}};
  }
  return Object.freeze({open,fingerprint});
})();
