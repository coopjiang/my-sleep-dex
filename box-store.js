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
  function validDay(day) {
    return typeof day==='string' && /^\d{4}-\d\d-\d\d$/.test(day) &&
      !isNaN(Date.parse(day)) && new Date(day).toISOString().slice(0,10)===day;
  }
  // Preserve catch timestamps from older backups independently of the registration date.
  // Check the local calendar day before Date.parse can roll an invalid one forward.
  function catchTime(value) {
    if(typeof value!=='string'||!validDay(value.slice(0,10)))return;
    if(!/^T(?:[01]\d|2[0-3]):\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(value.slice(10)))return;
    const time=Date.parse(value);
    if(!Number.isFinite(time))return;
    const iso=new Date(time).toISOString();
    if(iso.length===24)return iso;
  }
  // Record the native skill's level. For Mew this is Versatile, even
  // when the selected effect reaches its own limit earlier.
  const skillCap=id=>BOX_OUTPUT_DATA.species[id][2];
  const ribbonAt=minutes=>[200,500,1000,2000].filter(hours=>minutes>=hours*60).length;
  // Only the display preference is synced. Its score always comes from
  // the matching species, level, form and current build on this device.
  const ratingKeys=new Set(['regular','favorite','berry','berryCount','skill','food','ingA','ingB',
    ...'strength shards helps heal team self food berries pot tasty zone candy juice checks'.split(' ').map(k=>'fx-'+k)]);
  function helper(v) {
    const id = species(record(v).id);
    const defaults = Production.defaults(id);
    check(v.nature==='Unknown'||natures.includes(v.nature));
    check(Array.isArray(v.ingredients) && v.ingredients.length<=3);
    // The catalog owns the count. Even a locked slot must match this
    // form's own choices. A partial record keeps its known prefix only.
    const slots=Production.profile(id).slots;
    check(v.ingredients.length>0||slots[0].length>1);
    check(Array.from(v.ingredients).every((id,i)=>slots[i].some(([k,n])=>k===id&&n>0)));
    check(Array.isArray(v.subSkills) && v.subSkills.length<=5);
    // Null records an empty level, while an older short list keeps its
    // original length. Never compact the array or move a skill to a new level.
    const seen=new Set();
    const subSkills=Array.from(v.subSkills,k=>{
      if(k===null)return null;
      check(Object.hasOwn(BOX_ART.subSkill,int(k,1,99))&&!seen.has(k));
      seen.add(k);
      return k;
    });
    const mainSkill=int(v.mainSkill??defaults.mainSkill,1,9999);
    check(Object.hasOwn(Production.skills,mainSkill));
    const p = {id, level:int(v.level,1,100), nature:v.nature,
      ingredients:v.ingredients.map(k=>int(k,1,YIELDS.length)), subSkills, mainSkill,
      skillLevel:int(v.skillLevel,1,20), berry:int(v.berry??defaults.berry,1,18),
      type:int(v.type??defaults.type,1,18), ribbon:int(v.ribbon??0,0,4)};
    // Existing saves have real numeric levels. For incomplete new entries
    // the numeric minimum is only a storage fallback, never an observation.
    for(const k of ['level','skillLevel']){
      const flag=k+'Unknown';
      if(v[flag]===true){check(p[k]===1);p[flag]=true}
      else check(v[flag]===undefined||v[flag]===false);
    }
    for(const k of ['shiny','mint']) {check(v[k]===undefined||typeof v[k]==='boolean');p[k]=v[k]===true}
    // A Box favorite belongs to this individual, even when two helpers
    // have identical builds. Leave legacy records byte-for-byte unchanged.
    if(v.favorite!==undefined){
      check(typeof v.favorite==='boolean');
      if(v.favorite)p.favorite=true;
    }
    // Keep the calendar day unchanged across devices, regardless of time zone.
    if(validDay(v.registeredOn)&&v.registeredOn>='0001-01-01')p.registeredOn=v.registeredOn;
    const caughtAt=catchTime(v.caughtAt);
    if(caughtAt)p.caughtAt=caughtAt;
    // Versatile is an individual preference. Keep the recorded main skill
    // intact for matching historical observations, including after undo.
    if(id==='151'&&v.mewChoice!==undefined){
      check(v.mewChoice==='best'||(Number.isInteger(v.mewChoice)&&Object.hasOwn(window.DexMew.bySkill,v.mewChoice)));
      p.mewChoice=v.mewChoice;
    }
    if(v.ratingKey!==undefined){
      check(ratingKeys.has(v.ratingKey)||YIELDS.some(f=>v.ratingKey==='food-'+f.id));
      p.ratingKey=v.ratingKey;
    }
    if(v.sleepMinutes!==undefined){
      p.sleepMinutes=int(v.sleepMinutes,0,1e8);
      if(v.ribbon===undefined)p.ribbon=ribbonAt(p.sleepMinutes);
      check(p.ribbon===ribbonAt(p.sleepMinutes));
    }
    for(const k of ['exp','mainSeeds','subSeeds']) if(v[k]!=null) p[k]=int(v[k],0,1e8);
    if(v.timesEvolved!==undefined)p.timesEvolved=int(v.timesEvolved,0,RatingPlan.maxPast(id));
    else {
      if(v.skillLevelAt!==undefined)p.skillLevelAt=int(v.skillLevelAt,1,100);
      if(v.observedSkillBonus!==undefined)p.observedSkillBonus=int(v.observedSkillBonus,0,3);
    }
    if(v.ratings!==undefined)p.ratings=RatingResults.sanitize(p,v.ratings);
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
  // Keep default settings out of the wire format. Existing encrypted snapshots
  // must still round-trip byte for byte, regardless of edit order.
  function cookingSettings(value){
    const source=record(value),out={};
    check(Object.keys(source).every(k=>['levels','bonuses','pot'].includes(k)));
    function overrides(key,allowed,min,max){
      if(!Object.hasOwn(source,key))return;
      const entries=record(source[key]),map={};
      for(const k of Object.keys(entries).sort()){
        check(allowed.has(k));
        const n=int(entries[k],min,max);
        if(n!==min)map[k]=n;
      }
      if(Object.keys(map).length)out[key]=map;
    }
    overrides('levels',new Set(LiveTeams.dishIds),1,LiveTeams.maxDishLevel);
    overrides('bonuses',new Set(LiveTeams.areas.map(a=>String(a.key))),0,95);
    if(Object.hasOwn(source,'pot')&&source.pot!==87)out.pot=int(source.pot,1,Number.MAX_SAFE_INTEGER);
    return Object.keys(out).length?out:undefined;
  }
  function sanitize(x, base={}) {
    check(record(x).format===format);
    check(validDay(x.date));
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
    const settings=Object.hasOwn(x,'cooking')?x.cooking:base.cooking;
    if(settings!==undefined){
      const cooking=cookingSettings(settings);
      if(cooking)out.cooking=cooking;
    }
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
      const hasSection=source.candy?.length||Object.keys(source.friendship||{}).length||
        Object.keys(source.inventory||{}).length||Object.keys(source.cooking||{}).length;
      if(partial)check(hasSection);
      const data=sanitize(partial?{...source,pokemon:live.pokemon}:source,live);
      check(data.pokemon.length>0||hasSection);
      const sections=['candy','friendship','inventory','cooking'];
      return {data,partial, fields:['pokemon',...sections].filter(k=>Object.hasOwn(source,k)),
        preserved:sections.filter(k=>source[k]==null&&Object.keys(live[k]||{}).length)};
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
    if(!parts.length||parts.length>5)throw Error(badFile);
    if(parts.length===1)return fromFile(parts[0]);
    const bundle={format,date:'0000-01-01'};
    for(const file of parts){
      const entry=await fromFile(file);
      for(const k of entry.fields){
        if(Object.hasOwn(bundle,k))throw Error('Choose only one update per category.');
        bundle[k]=entry.data[k]??{};
      }
      if(bundle.date<entry.data.date)bundle.date=entry.data.date;
    }
    return parse(JSON.stringify(bundle));
  }
  let live=empty(), history=[], unavailable=false, raw=null, generation=null;
  // Complete the editor's view of partial inventories without adding unknown
  // counts to backups or sync. Row identity is scoped to one saved snapshot.
  const editorRows=new WeakMap();
  function candyRows(inventory=live.candy){
    if(!window.CandyFamilies)return inventory;
    if(editorRows.has(inventory))return editorRows.get(inventory);
    const rows=inventory.slice(),owner=new Map();
    rows.forEach(({family},i)=>family.forEach(id=>owner.set(id,i)));
    for(const group of CandyFamilies){
      const missing=group.filter(id=>!owner.has(id));
      if(!missing.length)continue;
      const i=owner.get(group.find(id=>owner.has(id)));
      if(i==null)rows.push({family:group,count:null});
      else rows[i]={...rows[i],family:[...rows[i].family,...missing]};
    }
    editorRows.set(inventory,rows);
    return rows;
  }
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
  function replace(next,options){
    return commit(sanitize(next),options);
  }
  function toggleFavorite(index){
    const pokemon=live.pokemon.slice(),previous=pokemon[index];
    if(!previous||!Number.isInteger(index))throw Error('invalid');
    const next={...previous};
    if(next.favorite)delete next.favorite;
    else next.favorite=true;
    pokemon[index]=helper(next);
    // Avoid evicting import/undo checkpoints for a star. commit still checks
    // for concurrent writes and notifies the normal Box sync subscription.
    commit({...live,pokemon},{checkpoint:true});
    return !!next.favorite;
  }
  // This edit only replaces cooking inputs. Keep the roster reference and
  // its cached production profiles while staging a new atomic Box revision.
  function saveCooking(settings){
    const cooking=cookingSettings(settings);
    if(JSON.stringify(live.cooking)===JSON.stringify(cooking))return false;
    const next={...live,date:today()};
    if(cooking)next.cooking=cooking;
    else delete next.cooking;
    return commit(next);
  }
  function commit(data,{remote=false,checkpoint=false}={}) {
    const prev=JSON.stringify(live);
    if(prev===JSON.stringify(data)&&(!remote||raw!==null))return false;
    // Several rating groups can finish for one edit. Keep the user's undo points.
    const backups=!checkpoint&&(live.pokemon.length||live.candy.length||live.cooking||Object.keys(live.inventory).length||Object.keys(live.friendship).length)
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
    natures,today,validDay,replace,toggleFavorite,saveCooking,rank,fromFile,fromFiles,parse,helper,skillCap,ribbonAt,empty,candyRows,dbMessage,badFile});
})();
