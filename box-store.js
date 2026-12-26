// Local gameplay data only. Import reconstructs all records from an allowlist.
window.BoxStore = (() => {
  'use strict';
  const key = 'my-sleep-dex.box.v1', format = 'my-sleep-dex/1';
  const known = new Set(DEX.map(([id]) => id));
  const natures = 'Adamant Bashful Bold Brave Calm Careful Docile Gentle Hardy Hasty Impish Jolly Lax Lonely Mild Modest Naive Naughty Quiet Quirky Rash Relaxed Sassy Serious Timid'.split(' ');
  const today = () => new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
  const check = condition => { if (!condition) throw Error('invalid'); };
  function int(x, min, max) {
    check(Number.isInteger(x) && x >= min && x <= max);
    return x;
  }
  function species(value) {
    check(['string','number'].includes(typeof value) && known.has(String(value)));
    return String(value);
  }
  function record(x) {
    check(x && typeof x==='object' && !Array.isArray(x));
    return x;
  }
  function metric(x,max=1e9) {
    check(Number.isFinite(x) && x >= 0 && x <= max);
    return x;
  }
  function mapping(o, keyFn, valFn) {
    return Object.fromEntries(Object.entries(record(o)).map(([k,v])=>[keyFn(k),valFn(v)]));
  }
  function foodId(k) {
    check(String(+k)===k);
    return int(+k,1,YIELDS.length);
  }
  function helper(v) {
    const id = species(record(v).id);
    const defaults = Production.defaults(id);
    check(v.nature==='Unknown'||natures.includes(v.nature));
    check(Array.isArray(v.ingredients) && v.ingredients.length>=1 && v.ingredients.length<=3);
    check(Array.isArray(v.subSkills) && v.subSkills.length<=5);
    const subSkills=v.subSkills.map(k=>{check(Object.hasOwn(BOX_ART.subSkill,int(k,1,99)));return k});
    const mainSkill=int(v.mainSkill??defaults.mainSkill,1,9999);
    check(Object.hasOwn(Production.skills,mainSkill));
    const p = {id, level:int(v.level,1,100), nature:v.nature,
      ingredients:v.ingredients.map(k=>int(k,1,YIELDS.length)), subSkills, mainSkill,
      skillLevel:int(v.skillLevel,1,20), berry:int(v.berry??defaults.berry,1,18),
      type:int(v.type??defaults.type,1,18), ribbon:int(v.ribbon??0,0,4)};
    for(const k of ['shiny','mint']) {check(v[k]===undefined||typeof v[k]==='boolean');p[k]=v[k]===true}
    for(const k of ['exp','mainSeeds','subSeeds']) if(v[k]!=null) p[k]=int(v[k],0,1e8);
    if(v.stats!=null){
      const s=record(v.stats), stats={};
      for(const k of ['ingredientRate','skillRate','strength','berries','berryStrength','ingredientStrength','triggers','helps','carry'])
        if(s[k]!=null)stats[k]=metric(s[k],k.endsWith('Rate')?100:1e9);
      if(s.frequency!=null){
        check(typeof s.frequency==='string' && /^\d{1,3}:\d\d:\d\d$/.test(s.frequency));
        stats.frequency=s.frequency;
      }
      stats.yields=mapping(s.yields,foodId,n=>metric(n,1e5));
      check(Object.keys(stats.yields).every(k=>p.ingredients.includes(+k)));
      p.stats=stats;
    }
    return p;
  }
  function sanitize(x, base={}) {
    check(record(x).format===format);
    check(typeof x.date==='string' && /^\d{4}-\d\d-\d\d$/.test(x.date) &&
      !isNaN(Date.parse(x.date)) && new Date(x.date).toISOString().slice(0,10)===x.date);
    check(Array.isArray(x.pokemon) && x.pokemon.length<=3000);
    const out={format,date:x.date,pokemon:x.pokemon.map(helper)};
    const candy = x.candy??base.candy??[], used = new Set();
    check(Array.isArray(candy) && candy.length<=known.size);
    out.candy = candy.map(row=>{
      check(Array.isArray(row.family) && row.family.length>0);
      const family=row.family.map(species);
      family.forEach(i=>{check(!used.has(i));used.add(i)});
      return {family,count:row.count==null?null:int(row.count,0,1e7)};
    });
    out.friendship=mapping(x.friendship??base.friendship??{},species,n=>int(n,0,1e6));
    out.inventory=mapping(x.inventory??base.inventory??{},foodId,n=>int(n,0,1e6));
    return out;
  }
  const empty=()=>sanitize({format,date:today(),pokemon:[]});
  const dbMessage='This file has no standard SQLite header. The Box cannot be read locally from this system.db. Your saved data is unchanged.';
  const badFile='Use a My Sleep Dex JSON backup. The file is incomplete or has an unsupported format.';
  function parse(text) {
    if(typeof text!=='string'||text.length>3000000)throw Error(badFile);
    try {
      const source=JSON.parse(text.trim());
      const partial=!Object.hasOwn(source,'pokemon');
      if(partial)check(source.candy?.length||Object.keys(source.friendship||{}).length||Object.keys(source.inventory||{}).length);
      const data=sanitize(partial?{...source,pokemon:live.pokemon}:source,live);
      check(data.pokemon.length>0 || source.candy?.length || Object.keys(source.friendship||{}).length || Object.keys(source.inventory||{}).length);
      return {data,partial, fields:['pokemon','candy','friendship','inventory'].filter(k=>Object.hasOwn(source,k)), preserved:['candy','friendship','inventory'].filter(k=>source[k]==null&&Object.keys(live[k]).length)};
    }catch{throw Error(badFile)}
  }
  async function fromFile(file) {
    // A DB check reads only its 16-byte signature, never its contents or credentials.
    const sig=await file.slice(0,16).text();
    if(sig==='SQLite format 3\0')throw Error('SQLite detected. A documented Pokémon Sleep schema is required. Please choose a My Sleep Dex JSON backup.');
    if(/\.db$/i.test(file.name))throw Error(dbMessage);
    if(file.size>3000000||!file.size)throw Error(badFile);
    return parse(await file.text());
  }
  async function fromFiles(files) {
    const parts=Array.from(files);
    if(!parts.length||parts.length>4)throw Error(badFile);
    if(parts.length===1)return fromFile(parts[0]);
    const bundle={format,date:'0000-01-01'};
    for(const file of parts){
      const entry=await fromFile(file);
      for(const k of entry.fields){
        if(Object.hasOwn(bundle,k))throw Error('Choose only one update per category.');
        bundle[k]=entry.data[k];
      }
      if(bundle.date<entry.data.date)bundle.date=entry.data.date;
    }
    return parse(JSON.stringify(bundle));
  }
  let live=empty(), history=[], unavailable=false, raw=null, generation=null;
  const listeners=new Set();
  function reload(){
    const value=localStorage.getItem(key);
    if(value===raw&&!unavailable)return false;
    const saved=value===null?{live:empty(),history:[]}:JSON.parse(value);
    const current=sanitize(saved.live), previous=saved.history.slice(0,3).map(x=>sanitize(x));
    // A new storage history must not inherit an old browser's sync baseline.
    generation=value===null?null:(typeof saved.generation==='string'?saved.generation:'legacy');
    live=current;history=previous;raw=value;unavailable=false;
    return true;
  }
  try{reload()}catch{unavailable=true}
  function subscribe(listener){listeners.add(listener);return ()=>listeners.delete(listener)}
  function replace(next,{remote=false}={}) {
    const data=sanitize(next);
    const prev=JSON.stringify(live);
    if(prev===JSON.stringify(data)&&(!remote||raw!==null))return false;
    const backups=(live.pokemon.length||live.candy.length||Object.keys(live.inventory).length||Object.keys(live.friendship).length)
      ?[live,...history].slice(0,3):history;
    if(unavailable)throw Error('Storage unavailable. Allow browser storage before saving.');
    try{
      if(localStorage.getItem(key)!==raw)throw Error('conflict');
      const id=generation||globalThis.crypto?.randomUUID?.()||'legacy';
      const serialized=JSON.stringify({live:data,history:backups,generation:id});
      localStorage.setItem(key,serialized);
      raw=serialized;generation=id;
    }catch(err){
      throw Error(err.message==='conflict'?'Another tab saved changes. Reload before editing.':'Could not save. Check your available browser storage.');
    }
    history=backups;live=data;
    if(!remote)for(const notify of listeners)notify();
    return true;
  }
  // Never compare a simulated projection with a live snapshot in the same column.
  function rank(list,mode='stats',minimum=0) {
    const groups=YIELDS.map(f=>({id:f.id,name:f.name,rows:[]}));
    let count=0;
    list.forEach((p,index)=>{
      const level=mode==='stats'?p.level:Math.max(minimum,p.level);
      const values=mode==='stats'?p.stats:Production.estimate(p,level);
      if(!values)return;
      count++;
      for(const [k,value] of Object.entries(values.yields))if(value>0)
        groups[k-1].rows.push({index,p,level,value});
    });
    for(const g of groups)g.rows.sort((a,b)=>b.value-a.value||a.index-b.index);
    return {groups,count};
  }
  return Object.freeze({get live(){return live},get history(){return history},get unavailable(){return unavailable},
    get generation(){return generation},get saved(){return raw!==null},get current(){return !unavailable&&localStorage.getItem(key)===raw},key,reload,subscribe,sanitize,
    natures,today,replace,rank,fromFile,fromFiles,parse,helper,empty,dbMessage,badFile});
})();
