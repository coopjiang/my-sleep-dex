// One transient cache per helper. Only the player's recorded build is evaluated.
// These numbers are model outputs. They never write to the measured PR archive.
window.BoxRanks=(()=>{
  'use strict';
  const cache=new WeakMap();
  const levels=[10,25,30,50,60,70,80];
  const variants=Object.keys(window.DexMew.bySkill).map(Number);
  // Ratings at a fixed comparison level do not depend on the date, display
  // preferences or the helper's level. The level only selects a row. Keep
  // derived natural growth in the key for imports without evolution history.
  const signature=p=>JSON.stringify([p.id,p.nature,!!p.mint,p.ribbon||0,p.timesEvolved,
    naturalHistory(p,String(p.id)),p.ingredients,p.subSkills]);
  const metrics=['regular','favorite','berry','berryCount','skill','ingA','ingB','food'];
  function value(r,key){
    if(!r)return null;
    if(metrics.includes(key))return r[key];
    if(key.startsWith('fx-'))return r.effects[key.slice(3)]??null;
    if(key.startsWith('food-'))return r.ingredients[key.slice(5)]??null;
    return null;
  }
  // A and B denote species foods, not necessarily this helper's first two
  // slots. Every other individual ingredient gets its own population.
  function poolKey(run,key){
    if(!Number.isFinite(value(run,key)))return null;
    if(key.startsWith('food-')){
      const id=Number(key.slice(5));
      return id===run.foodA?'ingA':id===run.foodB?'ingB':key;
    }
    return key.startsWith('fx-')?'skill':key;
  }
  function percentile(run,key,results){
    const metric=poolKey(run,key);
    if(!metric)return null;
    const score=results?.[metric];
    if(!score||!key.startsWith('fx-'))return score;
    // Within one species, active skill and MAX level, all modeled skill
    // effects increase with triggers. Transform both endpoints, including
    // nonlinear effects such as the first great success of Disguise.
    const peak=DexSkillOutput.calculate(run.id,score.peak,run.skillLevel,run.effectSkill)[key.slice(3)];
    return peak>0?{...score,value:value(run,key),peak}:null;
  }
  // Recorded growth, independent of MAX-level rating projections. A wild
  // evolved form starts at Lv. 1. Only personal evolutions give a bonus.
  function skillProgress(p){
    const cap=BoxStore.skillCap(p.id);
    const evolved=p.timesEvolved??0,seeds=p.mainSeeds??0;
    const bonus=p.levelUnknown?0:Production.skillLevelBonus(p,p.level);
    const total=1+evolved+seeds+bonus,level=Math.min(cap,total);
    const linked=!p.skillLevelUnknown&&p.skillLevel===level;
    return {evolved,seeds,bonus,total,cap,level,linked};
  }
  function naturalHistory(p,id){
    if(p.timesEvolved!=null||p.skillLevelUnknown||p.levelUnknown||!Number.isInteger(p.skillLevel)||!Number.isInteger(p.level))return;
    const observed=p.skillLevelAt??p.level;
    const bonus=p.observedSkillBonus??Production.skillLevelBonus(p,observed);
    // With unrecorded seeds this is an upper bound. Carry still follows the
    // reference model's species depth until an explicit history is supplied.
    const depth=RatingPlan.maxPast(p.id);
    return Math.min(depth,Math.max(0,p.skillLevel-1-bonus-(p.mainSeeds||0)))+RatingPlan.maxPast(id)-depth;
  }
  // Register a change of form without replacing the player's food line or
  // inventory. Count only actual steps, not all prior stages of a wild catch.
  function formPatch(p,id){
    if(!RatingPlan.sameFamily(p.id,id))throw Error('invalid');
    const {type,berry,mainSkill}=Production.defaults(id);
    const from=RatingPlan.maxPast(p.id),to=RatingPlan.maxPast(id);
    // Older imports have no count. Start from the same bounded skill-based
    // history as their ratings. The Level sheet can correct this draft.
    const past=p.timesEvolved??naturalHistory(p,String(p.id))??0;
    const timesEvolved=Math.max(0,Math.min(to,past+to-from));
    const skillLevel=Math.max(1,Math.min(BoxStore.skillCap(id),p.skillLevel+to-from));
    return {id,type,berry,mainSkill,skillLevel:p.skillLevelUnknown?1:skillLevel,timesEvolved};
  }
  function choices(p,level,final,keepRibbon=false){
    // Comparisons at an explicit target level remain possible, but the
    // current-level fallback of an unrecorded helper must never rank.
    if((p.levelUnknown&&(level==='now'||Number(level)===p.level))||!p.ingredients?.length)return [];
    const stamp=signature(p);
    if(cache.get(p)?.stamp!==stamp)cache.set(p,{stamp,builds:new Map()});
    const {builds}=cache.get(p);
    const id=String(p.id),target=(final&&RatingPlan.finalId(p))||id;
    const lv=level==='now'?p.level:Number(level);
    // The comparison matches the recorded species-change simulation. Original
    // form and opt-in retained-ribbon comparisons keep the saved ribbon.
    const omitRibbon=!!(target!==id&&p.ribbon&&!keepRibbon);
    const key=[target,lv,omitRibbon].join('/');
    if(builds.has(key))return builds.get(key);
    const neutral=p.nature==='Unknown'&&!p.mint;
    // The neutral placeholder must itself be eligible for Low Key Form.
    const nature=p.nature==='Unknown'?(target==='8001'?'Serious':'Hardy'):p.nature;
    const limited=Production.specialty(id)==='All'&&(p.ingredients.length<3||p.subSkills.length<5);
    const helper=omitRibbon?{...p,ribbon:0}:p;
    const rows=[];
    for(const mewSkill of target==='151'?variants:[undefined]){
      const r=BoxOutput.calculate(helper,target,lv,{
        mewSkill,knownSlotsOnly:limited,nature,
        naturalTimesEvolved:naturalHistory(p,target)
      });
      if(!r)continue;
      r.ribbon=helper.ribbon??0;
      r.neutral=neutral;
      r.omitRibbon=omitRibbon;
      r.assumedEvolution=p.timesEvolved==null&&RatingPlan.maxPast(id)>0;
      r.effects=DexSkillOutput.calculate(target,r.skill,r.skillLevel,mewSkill);
      rows.push(r);
    }
    builds.set(key,rows);
    return rows;
  }
  // One calculation covers ordinary and favorite berries and all metrics.
  // Each entry represents the recorded food line, nature and sub skills.
  function scenarios(p){
    const rows=[],finalId=RatingPlan.finalId(p);
    for(const final of finalId&&finalId!==String(p.id)?[false,true]:[false]){
      for(const keep of final&&p.ribbon?[false,true]:[false]){
        for(const level of new Set([p.level,...levels])){
          for(const run of choices(p,level,final,keep))rows.push({run,level,final,keep});
        }
      }
    }
    return rows;
  }
  function prepare(list){
    for(const p of list)for(const lv of new Set([p.level,...levels])){
      choices(p,lv,false);
      choices(p,lv,true);
      if(p.ribbon)choices(p,lv,true,true);
    }
  }
  // A store write reconstructs every helper. When only the selected Mew
  // effect changes, reuse all already-rated variants of unchanged builds.
  function reuse(previous,next){
    const saved=cache.get(previous);
    if(saved&&saved.stamp===signature(next))cache.set(next,saved);
  }
  function select(p,level,final,metric,mode=p.mewChoice??'saved',keepRibbon=false){
    const rows=choices(p,level,final,keepRibbon);
    if(rows.length<2)return rows[0]??null;
    const saved=rows.find(r=>r.effectSkill===Number(p.mainSkill))||rows.find(r=>r.effectSkill===2);
    if(mode==='best'){
      // Prefer the saved effect on exact ties. One individual, one place.
      return rows.reduce((a,b)=>(value(b,metric)??-1)>(value(a,metric)??-1)?b:a,saved);
    }
    return rows.find(r=>r.effectSkill===Number(mode))||saved;
  }
  function rank(rows,reverse){
    // Assign competition ranks before reversing. Reversal keeps stable ties.
    rows.sort((a,b)=>b.score-a.score||a.i-b.i);
    rows.forEach((row,i)=>{row.rank=i&&row.score===rows[i-1].score?rows[i-1].rank:i+1});
    if(reverse)rows.sort((a,b)=>a.score-b.score||a.i-b.i);
    return rows;
  }
  return Object.freeze({formPatch,skillProgress,scenarios,signature,prepare,choices,select,reuse,value,poolKey,percentile,rank,variants:Object.freeze(variants),levels:Object.freeze(levels)});
})();
