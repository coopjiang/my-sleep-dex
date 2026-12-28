// Expected daily production for an actual lineup. The independent Box PR
// calculator deliberately keeps its own comparison conditions.
// Reference schedule and Optimistic bands: pks.raenonx.cc/en/energy and
// pks.raenonx.cc/en/docs/view/mechanics/energy. Units are ten minutes.
window.TeamEnergy=(()=>{
  'use strict';
  const meal=e=>Math.max(0,Math.min(150-e,Math.max(1,9-Math.max(0,Math.floor((e-1)/10)))));
  // Integral of the five help speeds. Include time spent at zero Energy.
  const work=e=>e+Math.max(0,e-1)*(1/.66-1)+Math.max(0,e-40)*(1/.58-1/.66)+
    Math.max(0,e-60)*(1/.52-1/.58)+Math.max(0,e-80)*(1/.45-1/.52);
  const segment=(e,t)=>work(e)-work(e-t);

  function curve(mood,bonus,stacks,net){
    const cap=bonus?105:100;
    const rested=Math.min(cap,Math.ceil(100*mood*(1+.14*stacks)-1e-8));
    // A low recovery nature can carry surplus from the previous night.
    // Optimistic mode uses the day's skill budget to extend fast bands.
    // It is not all applied as a single wake-up heal. Limit the budget to
    // the daily loss plus available headroom at bedtime (150 Energy).
    let wake=rested;
    if(rested<cap){
      const initial=rested+net,first=meal(initial-24);
      if(initial+first+meal(initial+first-63)>144)wake=cap;
    }
    const start=Math.max(0,Math.min(150+93,wake+net));
    const lunch=Math.max(0,start-24),a=meal(lunch);
    const dinner=Math.max(0,lunch+a-39),b=meal(dinner);
    const bedtime=Math.max(0,Math.min(150,dinner+b-30));
    const day=segment(start,24)+segment(lunch+a,39)+segment(dinner+b,30);
    const night=segment(bedtime,51);
    return {wake,net:start-wake,meals:a+b,bedtime,day:day/93,night:night/51,multiplier:(day+night)/144};
  }
  const full={wake:150,net:0,meals:0,bedtime:150,day:1/.45,night:1/.45,multiplier:1/.45};

  // Expected recovery. One- and two-target skills distribute a single
  // activation over eligible recipients, with the recipient's nature applied
  // before averaging. Moonlight's secondary heal is an estimated 50% roll.
  function perProc(source,target,size,partners,self){
    const id=source.skill;
    if(id===22)return !self&&target.type!==16?-12:0;
    const amount=Math.ceil(source.heal*target.mood);
    switch(id){
      case 7:return self?amount:0;
      case 1005:return self?amount:amount*.5/(size-1);
      case 8:case 21:case 32:return amount;
      case 35:return amount*Math.min(1,2/size);
      case 1009:if(partners<2)return 0;
      // fall through
      case 4:case 1012:return amount/size;
      default:return 0;
    }
  }
  // Keep the solver's repeated swaps cheap. Summaries belong to a profile,
  // and never keep another member of a discarded lineup alive.
  const memo=new WeakMap();
  let nextId=0;
  function cacheFor(p){
    let entry=memo.get(p);
    if(!entry)memo.set(p,entry={id:++nextId,forecast:new Map(),output:new Map()});
    return entry;
  }
  function remember(cache,key,value){
    if(cache.size>=192)cache.clear();
    cache.set(key,value);
    return value;
  }

  // Estimate skill opportunities from the bands applicable to this recipient.
  // For example, Bad Dreams slows the non-Dark recipients but doesn't reduce
  // the forecast for a Dark ally. Count started helps in each period here.
  // The credited production below still uses fractional helps and actual
  // inventory limits. This is an approximation of Optimistic Team Analysis.
  function forecast(profiles,i,sources,hb,rb,partners){
    const target=profiles[i],weights=[];
    let cache,key;
    for(const j of sources){
      const weight=perProc(profiles[j],target,profiles.length,partners,i===j);
      weights.push(weight);
      if(!weight)continue;
      const entry=cacheFor(profiles[j]);
      if(!cache){
        cache=entry.forecast;
        key=hb+':'+rb+':'+target.mood+':'+Number(target.bonus)+':'+weight;
      }else key+=';'+entry.id+':'+weight;
    }
    if(!cache)return 0;
    if(cache.has(key))return cache.get(key);
    let incoming=0;
    for(let iteration=0;iteration<10;iteration++){
      const e=curve(target.mood,target.bonus,rb,incoming);
      let next=0;
      for(let j=0;j<sources.length;j++){
        if(!weights[j])continue;
        const giver=profiles[sources[j]],f=giver.frequency(hb);
        const starts=giver.harvest(Math.ceil(55800*e.day/f),Math.ceil(30600*e.night/f));
        next+=starts.procs*weights[j];
      }
      if(Math.abs(next-incoming)<.001)break;
      incoming=next;
    }
    return remember(cache,key,incoming);
  }
  function sample(p,hb,rb,net,alwaysMax){
    const cache=cacheFor(p).output;
    const key=alwaysMax?'max:'+hb:hb+':'+rb+':'+net;
    if(cache.has(key))return cache.get(key);
    const energy=alwaysMax?full:curve(p.mood,p.bonus,rb,net);
    const f=p.frequency(hb);
    // During sleep a help keeps the speed it had when it started, even
    // when Energy crosses a threshold partway through that help.
    const helps=p.harvest(55800*energy.day/f,p.nightHelps(f,energy.bedtime));
    return remember(cache,key,p.produce(helps,energy,f));
  }
  function evaluate(profiles,{alwaysMax=false}={}){
    const n=profiles.length;
    let hb=0,rb=0,partners=0;
    const sources=[];
    for(let i=0;i<n;i++){
      const p=profiles[i];
      hb+=p.helping;rb+=p.bonus;
      if(p.skill===1008||p.skill===1009)partners++;
      if(!alwaysMax&&(p.heal||p.skill===22))sources.push(i);
    }
    return profiles.map((p,i)=>{
      const net=sources.length?forecast(profiles,i,sources,hb,rb,partners):0;
      return sample(p,hb,rb,net,alwaysMax);
    });
  }
  return Object.freeze({curve,evaluate});
})();
