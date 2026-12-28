// Daily output for one helper in the Pokédex peak model's neutral setting.
// No ranking, network requests or writes to a Box. Effect tables, skill caps
// and pity thresholds adapted from nitoyon/pokesleep-tool, MIT license in
// pokesleep-tool-LICENSE.md (b5ef00fdb1a04dfc30dc9a810b9673d915e0008b).
window.BoxOutput = (() => {
  'use strict';
  const {species, berry: berryBase, food: kcal} = window.BOX_OUTPUT_DATA;
  const {defaults, profile, natureEffects, specialty} = window.Production;
  const unlocks = [10, 25, 50, 70, 80];
  const validSubs = new Set([1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,18,19]);
  const amped = new Set(['Hardy','Docile','Quirky','Lax','Impish','Hasty','Naive',
    'Jolly','Brave','Naughty','Adamant','Sassy','Rash']);
  // Copied skill's base chance and level cap. Versatile itself caps at 8.
  const versatile = {
    5:[6.4,7], 2:[4,7], 6:[4,8], 10:[4,7], 7:[6.4,6], 4:[4.39,6],
    8:[3.37,6], 13:[4,6], 11:[4,7], 9:[4,7], 1001:[4,7], 20:[2.84,6]
  };
  const draws = {
    27:[4,16,18], 198:[2,7,15,17], 303:[4,10,12,16],
    557:[4,10,19], 701:[6,11,7], 742:[9,10,16]
  };
  const magnet = [6,8,11,14,17,21,24];
  const drops = {10:magnet, 31:magnet, 1006:[4,6,8,10,12,15,17], 1008:[5,7,9,11,13,16,18]};
  const drawCount = [5,6,8,11,13,16,18];
  const charge = [12,16,21,27,34,43], everyone = [5,7,9,11,15,18];
  const heals = {
    4:[12,15,20,25,33,44], 7:charge, 8:everyone, 21:[3,4,5,7,9,11],
    32:everyone, 35:[6,8,10,13,17,22], 1005:charge, 1012:[9,12,16,20,27,35]
  };
  const directStrength = {1:3212, 2:6858, 5:4015, 22:18515, 39:2042, 40:7274, 1010:4502};
  // Neutral reference team and 19 ingredients available to Ingredient Magnet.
  const randomFoods = Array.from({length:19}, (_,i)=>i+1);
  const meanValue = foods => foods.reduce((total,k)=>total+kcal[k],0)/foods.length;
  const magnetMean = meanValue(randomFoods), cookBonus = 41/35;
  const helpingBonus = 1 + [1,2,3,4,5].reduce((sum,n)=>sum+.05/(1-.05*n),0);

  // Carry a fractional last help into the binomial expectation, limiting
  // uncollected skills to one (other) or two (Skills and All) overnight.
  function stocked(n,p,two) {
    if(n<=0 || !p)return 0;
    if(n<=1)return n*p;
    if(p===1)return Math.min(n,two?2:1);
    const k=Math.floor(n), t=n-k, q=1-p;
    const noneK=Math.pow(q,k), none=noneK*(1-t*p);
    if(!two)return 1-none;
    const once=noneK*p*((1-t)*k/q+t*(k+1));
    return 2-2*none-once;
  }

  const intervals=[.45,.52,.58,.66,1], boundaries=[79,59,39,0];
  function band(f,t0,t1,energy) {
    let time=t0, count=0;
    for(let i=0;i<5;i++){
      const end=i===4?t1:600*(energy-boundaries[i]);
      if(time>=end)continue;
      const interval=f*intervals[i];
      const n=Math.ceil((end-time)/interval-1e-10);
      if(time+n*interval>=t1)return count+(t1-time)/interval;
      count+=n;
      time+=n*interval;
    }
    return count;
  }
  function integrated(e) {
    return 600*(e+Math.max(0,e)*(1/.66-1)+Math.max(0,e-39)*(1/.58-1/.66)+
      Math.max(0,e-59)*(1/.52-1/.58)+Math.max(0,e-79)*(1/.45-1/.52));
  }
  function mealEnergy(e) {
    return Math.max(0,Math.min(150-e,Math.max(1,9-Math.max(0,Math.floor((e-1)/10)))));
  }
  // Two passes estimate self-recovery and the resulting lunch/dinner energy.
  function selfRecovery(f,rate,inventory,two,mood,boost,gain) {
    const initial=100*(boost?Math.max(mood,1):mood);
    function heal(dayTop,nightTop,last){
      const day=band(f,0,55800,dayTop-1);
      const night=(integrated(nightTop-93)-integrated(nightTop-144))/f;
      return gain*(day*rate+stocked(Math.min(inventory,last?Math.ceil(night):night),rate,two));
    }
    const awake=initial+heal(initial+6,initial-1,false);
    const lunch=mealEnergy(awake-24);
    const dinner=mealEnergy(awake+lunch-63);
    return heal(awake+lunch+dinner,awake,true);
  }
  // Weekly meal expectation. Each critical cook resets the stacked bonus.
  function tasty(procs,start,increment) {
    let prev=0,eff=0;
    for(let i=0;i<5;i++){
      const end=i===4?86400:Math.max(0,Math.min(86400,600*(start-boundaries[i])));
      eff+=(end-prev)/intervals[i];
      prev=end;
    }
    const e=(6.5*3600/.45)/eff;
    const portions=[procs*increment*e,0,procs*increment*(1-e)];
    const mass=new Float64Array(22);
    mass[0]=1;
    let value=0;
    for(let i=0;i<21;i++){
      const base=i>=18 ? .3 : .1;
      let win=0, sum=0;
      for(let j=0;j<=i;j++){
        if(j<i)sum+=portions[(i-j)%3];
        const chance=base+Math.min(.7,sum);
        win+=mass[j]*chance;
        mass[j]*=1-chance;
      }
      for(let j=i;j>=0;j--)mass[j+1]=mass[j];
      mass[0]=win;
      value+=win*(i>=18?2:1);
    }
    return 1+value/21;
  }
  // Berry Zone uses ten intervals per day, rounded only at the model boundaries.
  function zone(base,procs) {
    const berry=x=>Math.round(base*(1+.02*Math.min(12,Math.round(x))));
    const delta=7*procs/70;
    let sum=0;
    for(let i=0;i<70;i++){
      const start=Math.round(delta*i*100)/100;
      sum+=(berry(start)+berry(start+delta))/2;
    }
    return Math.round(sum/70);
  }
  function extraHelps(skill,lv) {
    if(skill===9)return [6,7,8,9,10,11,12][lv-1]/5;
    if(skill===14)return [2,3,3,4,4,5][lv-1];
    if(skill===35)return [1,2,2,3,4,4][lv-1]*.4;
    if(skill===1002)return [3,3,4,4,5,6,7][lv-1]/5;
    return 0;
  }

  // Each ordinary ingredient slot is equally likely. Combine identical foods
  // before multiplying so that the final values use the same precision as Dex.
  function ingredientsAt(slots,foods,level,knownOnly) {
    if(!Array.isArray(foods)||foods.length===0||foods.length>3)return null;
    const unlocked=level>=60?3:level>=30?2:1;
    const count=knownOnly?Math.min(unlocked,foods.length):unlocked;
    if(foods.length<count)return null;
    let average=0, strength=0;
    const amounts={};
    for(let i=0;i<count;i++){
      const id=foods[i], q=slots[i].find(([k])=>k===id)?.[1];
      if(!q)return null;
      average+=q;
      strength+=q*kcal[id];
      amounts[id]=(amounts[id]||0)+q;
    }
    for(const k of Object.keys(amounts))amounts[k]/=count;
    return {average:average/count,strength:strength/count,amounts,count};
  }

  // Both a single helper and the comparison pool use this exact evaluator.
  // Fixed species inputs, active traits and food lines can be prepared once.
  function model(id,level,ribbon,mewSkill) {
    const [chance,baseCarry,skillLevel,depth,family]=species[id];
    const kind=specialty(id);
    const {slots,seconds,rate,evolutionsLeft}=profile(id);
    const {type,mainSkill,ingredients:defaultFoods}=defaults(id);
    const foodA=kind==='All'?defaultFoods[0]:slots[0][0][0];
    const foodB=kind==='All'?defaultFoods[1]:slots[1].find(([k])=>k!==foodA)?.[0];
    const mew=mainSkill===1004;
    const effectSkill=mew?Number(mewSkill??2):mainSkill;
    if(mew&&!Object.hasOwn(versatile,effectSkill))return null;
    const [skillChance,effectSkillLevel]=mew?versatile[effectSkill]:[chance,skillLevel];
    const two=kind==='Skills'||kind==='All';
    const pity=two?Math.ceil(142000/seconds):78;
    const ratio=ribbon===4?[1,.88,.75][evolutionsLeft]:ribbon>=2?[1,.95,.89][evolutionsLeft]:1;
    const base=berryBase[type];
    const berryValue=Math.max(base+level-1,Math.round(base*1.025**(level-1)));
    const draw=[23,33,1007].includes(effectSkill)?draws[family]:null;
    const natural=!!(heals[effectSkill]||drops[effectSkill]||draw||extraHelps(effectSkill,1));
    const specials=[13,31,1011,40].includes(effectSkill)?new Map():null;
    return {kind,level,depth,slots,seconds,rate,mainSkill,skillLevel,skillChance,effectSkill,effectSkillLevel,
      foodA,foodB,two,pity,ratio,baseCarry:baseCarry+[0,1,3,6,8][ribbon],draw,drawMean:draw?meanValue(draw):0,
      baseBerry:kind==='Berries'||kind==='All'?2:1,berryValue,natural,specials};
  }

  function natureMods(id,nature,mint) {
    const original=natureEffects({nature});
    if(!original&&!mint)return null;
    // A Mint neutralizes modifiers but never changes Toxel's evolution.
    if((id==='849'||id==='8001')&&(!original||amped.has(nature)!==(id==='849')))return null;
    const effects=mint?{}:original;
    const mod=(key,lo=.8,hi=1.2)=>effects.up===key?hi:effects.down===key?lo:1;
    return {speed:mod('speed',1.075,.9),ingredient:mod('ingredient'),trigger:mod('mainSkill'),mood:mod('mood',.88)};
  }

  function traits(active) {
    const has=k=>Number(active.has(k));
    return {
      speed:Math.max(.65,(1-.07*has(6)-.14*has(7))/(has(2)?helpingBonus:1)),
      ingredient:1+.18*has(12)+.36*has(13),trigger:1+.18*has(14)+.36*has(15),
      up:has(11)+2*has(18),berry:has(8),boost:5*has(3),carry:6*(has(9)+2*has(10)+3*has(19))
    };
  }

  function frame(s,n,t,timesEvolved,growth) {
    const naturalSkillLevel=Math.min(s.skillLevel,1+growth+t.up);
    const raw=s.skillChance/100*(n.trigger*t.trigger);
    const skillRate=raw===0?0:raw/(1-Math.pow(1-raw,s.pity+1));
    const follow=s.skillChance/100*n.trigger*t.trigger;
    // Truncate the speed multiplier before applying it to the base interval.
    const delay=n.speed*t.speed*s.ratio*(501-s.level)/500;
    const frequency=Math.floor(s.seconds*(Math.floor(delay*10000+1e-8)/10000));
    const ing=s.rate/100*n.ingredient*t.ingredient;
    const bc=s.baseBerry+t.berry, carry=s.baseCarry+5*timesEvolved+t.carry;
    const mood=n.mood,boost=t.boost;
    const start=(mood===1?100+19*4.2189:mood>1?100+22*4.2189:101+16*4.2189)+boost;
    return {naturalSkillLevel,skillRate,follow,frequency,ing,bc,carry,mood,boost,start,
      inventory:-1,full:null,natural:null};
  }

  function simulate(s,a,inventory,lv) {
    const {effectSkill:sk,two}=s;
    const {mood,boost,start,frequency,skillRate}=a;
    let top=start;
    const heal=heals[sk]?.[lv-1];
    if(heal){
      const gain=Math.ceil(heal*mood)*([4,1012].includes(sk) ? .2 : sk===35 ? .4 : 1);
      let extra=selfRecovery(frequency,skillRate,inventory,two,mood,boost,gain);
      if(mood<1&&start+extra>=175)extra--;
      if(start+extra>=213)extra--;
      top+=extra;
    }
    const day=(124000-Math.max(0,172-top)*600*(1/.45-1/.52))/frequency;
    const night=band(frequency,55800,86400,top);
    return harvest(s,a,inventory,lv,day,night);
  }
  function harvest(s,a,inventory,lv,day,night) {
    const {effectSkill:sk,two,draw}=s;
    const {skillRate,follow}=a;
    const eligible=Math.min(night,inventory);
    let procs=day*skillRate+stocked(eligible,skillRate,two);
    if(sk===1012||sk===1002){
      const chances=sk===1012?lv+1:[1,2,2,3,4,5,6][lv-1];
      procs*=1+(1-(1-follow)**chances)/5;
    }
    const norm=day+eligible;
    const helps=extraHelps(sk,lv)*procs;
    const magnetCount=drops[sk]?procs*drops[sk][lv-1]:0;
    const drawn=draw?procs*drawCount[lv-1]*(sk===23 ? .86 : sk===1007 ? 1.1668 : 1):0;
    return {day,night,norm,procs,helps,magnetCount,drawn};
  }

  // Numeric ingredient order is the same as Object.values(ingredients).
  // Keep addition order too, including random drops, for exact tie handling.
  function line(s,foods,knownOnly) {
    const slots=ingredientsAt(s.slots,foods,s.level,knownOnly);
    if(!slots)return null;
    const extras=drops[s.effectSkill]?randomFoods:s.draw||[];
    const ids=new Set([...Object.keys(slots.amounts).map(Number),...extras]);
    slots.items=[...ids].sort((a,b)=>a-b).map(id=>({
      id,quantity:slots.amounts[id]||0,extra:extras.includes(id)
    }));
    return slots;
  }

  function score(s,a,foodSlots,out,ingredients,teamHarvest) {
    const {effectSkill,effectSkillLevel,berryValue}=s;
    const {ing,bc,start}=a;
    const average=foodSlots.average*ing+(1-ing)*bc;
    const inventory=Math.ceil(a.carry/average-1e-9);
    // A change in ingredient line only affects timing via the bag limit.
    if(teamHarvest){
      // Teams supply their own day/night counts and use MAX for all outputs.
      a.full=a.natural=teamHarvest;
    }else if(inventory!==a.inventory){
      a.inventory=inventory;
      a.full=simulate(s,a,inventory,effectSkillLevel);
      // MAX for power and skills, natural level for ingredients. Simulations
      // coincide for effects which never change ingredient production.
      const lv=Math.min(a.naturalSkillLevel,effectSkillLevel);
      a.natural=lv===effectSkillLevel||!s.natural?a.full:simulate(s,a,inventory,lv);
    }
    const natural=a.natural;
    const bonus=natural.magnetCount?natural.magnetCount/19:natural.drawn?natural.drawn/s.draw.length:0;
    let food=0,ingA=0,ingB=0;
    for(const {id,quantity,extra} of foodSlots.items){
      const value=ing*natural.norm*quantity+ing*natural.helps*quantity+(extra?bonus:0);
      if(ingredients&&(quantity||value))ingredients[id]=value;
      if(id===s.foodA)ingA=value;
      if(id===s.foodB)ingB=value;
      food+=value;
    }
    const {day,night,norm,procs,helps,magnetCount,drawn}=a.full;
    const berryCount=(day+night-ing*norm)*bc;
    let special;
    if(s.specials){
      let memo=s.specials.get(start);
      if(!memo)s.specials.set(start,memo=new Map());
      special=memo.get(procs);
      if(special===undefined){
        special=effectSkill===40?zone(berryValue,procs):tasty(procs,start,effectSkill===13?.1:.05);
        memo.set(procs,special);
      }
    }
    const berry=berryCount*(effectSkill===40?special:berryValue);
    const rawFood=ing*norm*foodSlots.strength;
    let foodStrength=rawFood*cookBonus;
    if(magnetCount)foodStrength+=magnetCount*magnetMean*cookBonus;
    if(s.draw)foodStrength+=drawn*s.drawMean*cookBonus;
    if(s.specials&&effectSkill!==40)foodStrength=(rawFood+magnetCount*magnetMean)*special;
    function power(multiplier) {
      const b=berryValue*multiplier;
      let skill=(directStrength[effectSkill]||0)*procs;
      if(helps)skill=helps*(bc*(1-ing)*b+ing*foodSlots.strength*cookBonus);
      if(effectSkill===20)skill=b*50*procs;
      if(effectSkill===21)skill=b*68*procs;
      if(effectSkill===37)skill=b*78*procs;
      if(effectSkill===16)skill=b*41*(procs+2*(1-.815**procs));
      return berry*multiplier+foodStrength+skill;
    }
    out.regular=power(1);out.favorite=power(2);out.skill=procs;
    out.berry=berry;out.berryCount=berryCount;out.food=food;out.ingA=ingA;out.ingB=ingB;
    out.foodStrength=foodStrength;
    return out;
  }

  function calculate(p,id,level,options={}) {
    if(!p||!options||!Number.isInteger(level)||level<1||level>100)return null;
    id=String(id);
    const source=String(p.id);
    if(!Object.hasOwn(species,id)||!Object.hasOwn(species,source))return null;
    const [,,,depth,family]=species[id];
    const prior=species[source][3], delta=depth-prior;
    if(source!==id&&(family!==species[source][4]||delta<=0||profile(source).evolutionsLeft<delta))return null;
    const timesEvolved=options.timesEvolved??(p.timesEvolved==null?depth:p.timesEvolved+delta);
    // Older imports can constrain natural skill growth separately from carry.
    const growth=options.naturalTimesEvolved??timesEvolved;
    const ribbon=p.ribbon??0;
    if(!Number.isInteger(timesEvolved)||timesEvolved<0||timesEvolved>depth||
       !Number.isInteger(growth)||growth<0||growth>depth||
       !Number.isInteger(ribbon)||ribbon<0||ribbon>4||
       (p.mint!==undefined&&typeof p.mint!=='boolean'))return null;
    const nature=options.nature??p.nature,n=natureMods(id,nature,p.mint);
    if(!n)return null;
    const s=model(id,level,ribbon,options.mewSkill);
    if(!s)return null;
    // All forms can use an explicit known-slots scenario, without padding.
    const knownSlotsOnly=s.kind==='All'&&options.knownSlotsOnly===true;
    if(!Array.isArray(p.subSkills)||p.subSkills.length>5)return null;
    const unlocked=unlocks.filter(lv=>level>=lv).length;
    const count=knownSlotsOnly?Math.min(unlocked,p.subSkills.length):unlocked;
    // Unlock positions first. A cleared slot contributes no trait, but
    // still counts toward the normal same-level comparison population.
    const active=new Set();
    for(let i=0;i<count;i++){
      const k=p.subSkills[i];
      if(k===null)continue;
      if(!validSubs.has(k)||active.has(k))return null;
      active.add(k);
    }
    const foodSlots=line(s,p.ingredients,knownSlotsOnly);
    if(!foodSlots)return null;
    const {mainSkill,effectSkill,effectSkillLevel,skillLevel,foodA,foodB}=s;
    const a=frame(s,n,traits(active),timesEvolved,growth),ingredients={};
    const {regular,favorite,skill,berry,berryCount,food,ingA,ingB,foodStrength}=score(s,a,foodSlots,{},ingredients);
    return {id,level,timesEvolved,nature,mainSkill,effectSkill,effectSkillLevel,skillLevel,naturalSkillLevel:a.naturalSkillLevel,
      regular,favorite,skill,berry,berryCount,food,ingredients,foodA,foodB,ingA,ingB,
      carry:a.carry,frequency:a.frequency,foodStrength,knownSlotsOnly,activeFoodSlots:foodSlots.count,activeSubSkills:count};
  }

  // Bounded to one run. No candidate records or cross-run personal state.
  function comparison(run) {
    if(!run||!Object.hasOwn(species,run.id))return null;
    const id=String(run.id),{level,effectSkill,ribbon=0}=run;
    if(!Number.isInteger(level)||level<1||level>100||
       !Number.isInteger(ribbon)||ribbon<0||ribbon>4||!Number.isInteger(effectSkill))return null;
    const s=model(id,level,ribbon,effectSkill);
    if(!s||s.effectSkill!==effectSkill)return null;
    const knownOnly=run.knownSlotsOnly===true;
    if(knownOnly&&s.kind!=='All')return null;
    const unlocked=unlocks.filter(lv=>level>=lv).length,slots=level>=60?3:level>=30?2:1;
    const count=knownOnly?run.activeSubSkills:unlocked;
    const foods=knownOnly?run.activeFoodSlots:slots;
    if(!Number.isInteger(count)||count<0||count>unlocked||!Number.isInteger(foods)||foods<1||foods>slots)return null;
    return {
      count,skillLevel:s.skillLevel,options:s.slots.slice(0,foods).map(slot=>slot.map(([k])=>k)),
      traits,nature:name=>natureMods(id,name,false),line:foods=>line(s,foods,knownOnly),
      // Reference helpers are raised through the full species line. Different
      // personal histories stay in the supplied target only, not the pool.
      frame:(n,t)=>frame(s,n,t,s.depth,s.depth),
      // Optional scratch buffer for natural ingredient yields. Only IDs in
      // slots.items are populated, so other indices must not be read.
      score:(a,slots,out,ingredients)=>score(s,a,slots,out,ingredients)
    };
  }

  // Keep the solo reference curve and its Helping Bonus valuation out of
  // lineup calculations. The run supplies the resolved form, ribbon and Mew
  // choice. The projected helper supplies only its own active unlocked traits.
  function teamProfile(p,run,{raw=false,infinite=false}={}) {
    const {id,level,ribbon,effectSkill:skill,effectSkillLevel:lv}=run;
    const s=model(id,level,ribbon||0,skill);
    const n=natureMods(id,run.nature,p.mint);
    const active=new Set(p.subSkills.slice(0,run.activeSubSkills));
    const slots=line(s,p.ingredients,run.knownSlotsOnly);
    const t=traits(active),speed=1-.07*active.has(6)-.14*active.has(7);
    const a=frame(s,n,t,run.timesEvolved,run.timesEvolved);
    if(raw)a.skillRate=a.follow;
    const inventory=infinite?Infinity:Math.ceil(a.carry/(slots.average*a.ing+(1-a.ing)*a.bc)-1e-9);
    const frequencies=[];
    function frequency(stacks) {
      return frequencies[stacks]??=frame(s,n,{...t,speed:Math.max(.65,speed-.05*stacks)},
        run.timesEvolved,run.timesEvolved).frequency;
    }
    return {
      skill,type:defaults(id).type,mood:n.mood,bonus:active.has(3),helping:active.has(2),
      heal:skill===1009?35:heals[skill]?.[lv-1]||0,
      frequency,
      // Team night starts at bedtime. Use the same stepped intervals as
      // solo production, with the team curve's thresholds of 80/60/40/1.
      nightHelps:(f,bedtime)=>band(f,0,30600,bedtime-1),
      harvest:(day,night)=>harvest(s,a,inventory,lv,day,night),
      produce(helps,energy,frequency) {
        const ingredients={};
        // The team planner allocates actual dishes separately and only needs
        // the generic food value to subtract it from total Strength.
        a.start=energy.wake+energy.net+energy.meals;
        if(s.specials?.size>=32)s.specials.clear();
        return score(s,a,slots,{ingredients,energy,frequency},ingredients,helps);
      }
    };
  }
  return Object.freeze({calculate,comparison,teamProfile});
})();
