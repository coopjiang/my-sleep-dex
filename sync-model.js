// A separate encrypted snapshot of completed comparisons. Never merge it into
// measured ratings, Box edits, or undo history. Only live builds are eligible.
window.SyncModel=(()=>{
  'use strict';
  let remote,boxVersion,checkedAt=0,revision=0,uploaded=0;
  const version=()=>window.BoxRatingCache?.version||'model-2';
  function clear(){
    remote=boxVersion=undefined;
    checkedAt=revision=uploaded=0;
  }
  function computed(id){
    // A projected upgrade is only a comparison. It must not light up
    // "Changes pending" unless it also rates a real build in this Box.
    if(remote&&(remote.entries.has(id)||!remote.runs.has(id)))return false;
    revision++;
    return true;
  }
  async function sync(link,box,force,session,retry=false){
    const scores=window.BoxPercentiles,wire=window.SyncRatings;
    if(!scores?.runs||!wire||link.provider!=='github'||window.dexPreviewIsolated)return;
    const stable=()=>BoxStore.live===box&&BoxStore.current;
    if(!stable())return;
    // A cooking, candy or bag edit changes the collective version but cannot
    // invalidate a score. Only the actual roster's revision determines this.
    const roster=link.parts?.pokemon?.version??link.version;
    if(session&&session.versions.box!==roster)throw Error('stale');
    const same=boxVersion===roster,localRevision=revision;
    const changed=session?session.versions.ratings!==remote?.sha:Date.now()-checkedAt>=300000;
    const check=force||retry||!same||changed;
    if(!check&&localRevision===uploaded)return;

    // A cold device must still obtain and validate the actual scores, either
    // from its sealed cache or from the Git blob at the advertised revision.
    let candidate=remote,trim=false;
    const incoming=check&&(!session||changed)?
      await wire.read(link,retry||!same?undefined:remote?.sha,session):null;
    if(!stable())return;
    if(incoming||!same||!remote||force){
      const entries=incoming?.version?await wire.decode(incoming.data,version()):
        incoming?new Map():remote?.entries;
      // Do not replace a different model generation with an older one.
      if(!entries)throw Error('ratings');
      if(!stable())return;
      const runs=session&&same&&remote?remote.runs:scores.runs(box.pokemon);
      const valid=scores.restore(runs,entries);
      // A rejected live score is corruption, not an orphan to delete.
      for(const id of entries.keys())if(runs.has(id)&&!valid.has(id))throw Error('ratings');
      candidate={sha:incoming?.version??remote.sha,entries:valid,runs};
      trim=entries.size!==valid.size;
    }

    const next=new Map(candidate.entries);
    if(next.size<candidate.runs.size){
      const missing=new Map();
      for(const [id,run] of candidate.runs)if(!next.has(id))missing.set(id,run);
      for(const [id,result] of await scores.collect(missing))next.set(id,result);
    }
    if(!stable())return;
    if(next.size!==candidate.entries.size||trim){
      // The other device may have saved a different build between the two
      // files. Never trim its scores using this device's obsolete Box.
      const account={repo:link.repo,token:link.token};
      const latest=session&&await BoxGithub.session(account);
      if(session?latest?.versions.box!==roster:
         await BoxGithub(account).read(roster))throw Error('stale');
      if(!stable())return;
      if(latest&&latest.versions.ratings!==candidate.sha){
        if(retry)throw Error('stale');
        return sync(link,box,true,latest,true);
      }
      try{
        const sha=await wire.write(link,candidate.sha,next,version(),latest);
        candidate={sha,entries:next,runs:candidate.runs};
      }catch(e){
        if(e.message!=='conflict')throw e;
        if(retry)throw Error('stale');
        const fresh=session&&await BoxGithub.session(account);
        if(session&&!fresh)throw Error('stale');
        return sync(link,box,true,fresh,true);
      }
    }else if(incoming?.cache)await incoming.cache();
    // Publish the validated map and the two baselines together only after
    // a successful exchange. A failed write must read the winning file again.
    remote=candidate;
    if(check)checkedAt=Date.now();
    boxVersion=roster;
    uploaded=localRevision;
  }
  return Object.freeze({sync,clear,computed,get count(){return remote?.entries.size}});
})();
