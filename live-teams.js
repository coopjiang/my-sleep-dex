// Public game data adapted from Neroli's Lab, d3753f148c0d40366e332b2ae51fdef855818b96
// common/src/types/{island,recipe,constants.ts} and common/src/utils/recipe-utils.
// Apache-2.0, see img/nerolis-NOTICE.md and img/nerolis-LICENSE.md.
// Recipe rows contain the name, Chinese label, Lv. 1 Strength and required ingredients.
// In-game Chinese dish names (simplified characters) cross-checked against
// https://wiki.52poke.com/wiki/料理（Pokémon_Sleep） and https://hugo3c.tw/archives/29560.
// These are not a player's known recipes, pot upgrades, inventory or saved teams.
window.LiveTeams=(()=>{
  'use strict';
  const menu=[[],
    [
      ["Fancy Apple Curry","特选苹果咖哩",748,[[5,7]]],
      ["Simple Chowder","单纯白酱浓汤",814,[[8,7]]],
      ["Mild Honey Curry","宝宝甜蜜咖哩",839,[[9,7]]],
      ["Beanburger Curry","豆制肉排咖哩",856,[[7,7]]],
      ["Hearty Cheeseburger Curry","吃饱饱起司肉排咖哩",1910,[[8,8],[7,8]]],
      ["“Drought” Katsu Curry","日照炸肉排咖哩",1942,[[7,10],[10,5]]],
      ["“Solar Power” Tomato Curry","太阳之力番茄咖哩",2078,[[12,10],[6,5]]],
      ["Melty Omelette Curry","入口即化蛋卷咖哩",2150,[[3,10],[12,6]]],
      ["Soft Potato Chowder","窝心白酱浓汤",3181,[[8,10],[4,8],[2,4]]],
      ["“Bulk Up” Bean Curry","健美豆子咖哩",3372,[[15,12],[7,6],[6,4],[3,4]]],
      ["“Spore” Mushroom Curry","蘑菇孢子咖哩",4162,[[2,14],[4,9]]],
      ["“Egg Bomb” Curry","亲子爱咖哩",4523,[[9,12],[5,11],[3,8],[4,4]]],
      ["“Limber” Corn Stew","柔软玉米浓汤",4670,[[16,14],[8,8],[4,8]]],
      ["“Dizzy Punch” Spicy Curry","迷昏拳辣味咖哩",5702,[[17,11],[6,11],[9,11]]],
      ["Spicy Leek Curry","辣味葱劲十足咖哩",5900,[[1,14],[11,10],[6,8]]],
      ["Ninja Curry","忍者咖哩",9445,[[15,24],[7,9],[1,12],[2,5]]],
      ["Grilled Tail Curry","炙烧尾肉咖哩",7483,[[14,8],[6,25]]],
      ["“Dream Eater” Butter Curry","绝对睡眠奶油咖哩",9010,[[4,18],[12,15],[13,12],[8,10]]],
      ["“Inferno” Corn Keema Curry","炼狱玉米干咖哩",13690,[[6,27],[7,24],[16,14],[11,12]]],
      ["“Hidden Power” Perk-Up Stew","觉醒力量浓汤",19061,[[15,28],[12,25],[2,23],[17,16]]],
      ["“Cut” Sukiyaki Curry","居合斩寿喜烧咖哩",20655,[[1,27],[7,26],[9,26],[3,22]]],
      ["“Role Play” Pumpkaboo Stew","扮演南瓜精浓汤",15621,[[18,10],[7,16],[4,18],[2,25]]],
      // Lv. 1 as displayed by RaenonX Recipes / Dishes (pks.raenonx.cc/en/meal).
      ["“Overgrow” Avocado Gratin","茂盛焗烤酪梨",24802,[[19,22],[4,20],[8,41],[10,32]]],
      ["Greengrass Curry Bun","萌绿咖哩面包",10945,[[11,20],[6,20],[15,8],[10,15]]],
      ["“Bounce” Curry Udon","弹跳咖哩乌龙面",25539,[[11,39],[2,31],[6,22],[7,20]]],
      ["“Seed Bomb” Naan and Curry","种子炸弹烤饼咖哩",7950,[[20,15],[18,12],[16,12]]],
    ],
    [
      ["Fancy Apple Salad","特选苹果沙拉",855,[[5,8]]],
      ["Bean Ham Salad","豆制火腿沙拉",978,[[7,8]]],
      ["Snoozy Tomato Salad","好眠番茄沙拉",1045,[[12,8]]],
      ["“Snow Cloak” Caesar Salad","拨雪凯撒沙拉",1898,[[8,10],[7,6]]],
      ["“Water Veil” Tofu Salad","湿润豆腐沙拉",3113,[[15,15],[12,9]]],
      ["“Heat Wave” Tofu Salad","热风豆腐沙拉",2114,[[15,10],[6,6]]],
      ["“Dazzling” Apple Cheese Salad","迷人苹果起司沙拉",2655,[[5,15],[8,5],[10,3]]],
      ["“Fury Attack” Corn Salad","乱击玉米沙拉",2785,[[16,9],[10,8]]],
      ["Moomoo Caprese Salad","哞哞起司番茄沙拉",2942,[[8,12],[12,6],[10,5]]],
      ["“Immunity” Leek Salad","免疫葱花沙拉",2845,[[1,10],[11,5]]],
      ["“Superpower” Extreme Salad","蛮力豪迈沙拉",3046,[[7,9],[11,6],[3,5],[4,3]]],
      ["“Contrary” Chocolate Meat Salad","心情不定肉沙拉淋巧克力酱",3665,[[13,14],[7,9]]],
      ["“Gluttony” Potato Salad","贪吃鬼洋芋沙拉",5040,[[4,14],[3,9],[7,7],[5,6]]],
      ["“Overheat” Ginger Salad","过热沙拉",5225,[[6,17],[11,10],[12,8]]],
      ["“Spore” Mushroom Salad","蘑菇孢子沙拉",5859,[[2,17],[12,8],[10,8]]],
      ["“Calm Mind” Fruit Salad","冥想香甜沙拉",7675,[[5,21],[9,16],[16,12]]],
      ["Slowpoke Tail Pepper Salad","呆呆兽尾巴的胡椒沙拉",8169,[[14,10],[6,10],[10,15]]],
      ["Ninja Salad","忍者沙拉",11659,[[1,15],[15,19],[2,12],[11,11]]],
      ["“Cross Chop” Salad","十字切碎丁沙拉",8755,[[3,20],[7,15],[16,11],[12,10]]],
      ["Greengrass Salad","萌绿沙拉",11393,[[10,22],[16,17],[12,14],[4,9]]],
      ["“Petal Blizzard” Layered Salad","落英缤纷含羞草蛋沙拉",11881,[[3,25],[10,17],[4,15],[7,12]]],
      ["“Apple Acid” Yogurt-Dressed Salad","苹果酸优格沙拉",19293,[[3,35],[5,28],[12,23],[8,18]]],
      ["“Defiant” Coffee-Dressed Salad","不服输咖啡沙拉",20218,[[17,28],[7,28],[10,22],[4,22]]],
      ["Luscious Avocado Salad","碎裂酪梨沙拉",7125,[[19,14],[15,18],[10,10]]],
      ["“Bulldoze” Guacamole and Chips","重踏酪梨酱脆片",25162,[[19,28],[16,25],[6,30],[15,22]]],
      ["“Scald” Chunky Salad","大块满满热水沙拉",25356,[[18,20],[4,30],[16,18],[2,27]]],
      ["“Grass Knot” Salad Wrap","打草结沙拉卷",26350,[[20,30],[19,22],[11,36],[12,33]]],
    ],
    [
      ["Warm Moomoo Milk","哞哞热鲜奶",814,[[8,7]]],
      ["Fancy Apple Juice","特选苹果汁",855,[[5,8]]],
      ["Craft Soda Pop","手制劲爽汽水",1079,[[9,9]]],
      ["“Lucky Chant” Apple Pie","祈愿苹果派",1748,[[5,12],[8,4]]],
      ["“Fluffy” Sweet Potatoes","熟成甜薯烧",1907,[[4,9],[8,5]]],
      ["“Ember” Ginger Tea","火花姜茶",1913,[[11,9],[5,7]]],
      ["“Cloud Nine” Soy Cake","轻装豆香蛋糕",1924,[[3,8],[15,7]]],
      ["“Stalwart” Vegetable Juice","我行我素蔬菜汁",1924,[[12,9],[5,7]]],
      ["Big Malasada","大马拉萨达",3015,[[10,10],[8,7],[9,6]]],
      ["“Hustle” Protein Smoothie","活力蛋白饮",3263,[[15,15],[13,8]]],
      ["“Huge Power” Soy Donuts","大力士豆香甜甜圈",5547,[[10,12],[15,16],[13,7]]],
      ["“Sweet Scent” Chocolate Cake","甜甜香气巧克力蛋糕",3378,[[9,9],[13,8],[8,7]]],
      ["“Petal Dance” Chocolate Tart","花瓣舞巧克力塔",3314,[[5,11],[13,11]]],
      ["“Lovely Kiss” Smoothie","恶魔之吻水果牛奶",4734,[[5,11],[8,9],[9,7],[13,8]]],
      ["“Steadfast” Ginger Cookies","不屈姜饼",4921,[[9,14],[11,12],[13,5],[3,4]]],
      ["Neroli's Restorative Tea","橙梦的排毒茶",5065,[[11,11],[5,15],[2,9]]],
      ["“Explosion” Popcorn","大爆炸爆米花",6048,[[16,15],[10,14],[8,7]]],
      ["“Early Bird” Coffee Jelly","早起咖啡冻",6793,[[17,16],[8,14],[9,12]]],
      ["“Mold Breaker” Corn Tiramisu","破格玉米香提拉米苏",7125,[[17,14],[16,14],[8,12]]],
      ["Jigglypuff's Fruity Flan","胖丁百汇布丁",7594,[[9,20],[3,15],[8,10],[5,10]]],
      ["“Teatime” Corn Scones","茶会玉米司康",10925,[[5,20],[11,20],[16,18],[8,9]]],
      ["“Flower Gift” Macarons","花之礼马卡龙",13834,[[13,25],[3,25],[9,17],[8,10]]],
      ["“Zing Zap” Spiced Cola","电光香料可乐",17494,[[5,35],[11,20],[1,20],[17,12]]],
      ["Clodsire Éclair","土王闪电泡芙",20885,[[13,30],[8,26],[17,24],[9,22]]],
      ["“Honey Gather” Chocolate Waffles","采蜜巧克力格子松饼",25484,[[9,38],[16,28],[10,28],[13,21]]],
      ["“Scary Face” Pancakes","心跳加速鬼面松饼",24354,[[18,18],[3,24],[9,32],[12,29]]],
      ["“Leaf Tornado” Smoothie","青草搅拌器冰沙",8165,[[19,18],[12,16],[8,14]]],
      ["Slowpoke Tail Roll Cake","美味尾巴蛋糕卷",19846,[[20,26],[14,10],[15,22],[3,33]]],
    ],
  ];
  // Recipe level multipliers in whole percent. RaenonX Recipes / Dishes
  // applies these to the displayed Lv. 1 integer and rounds each serving.
  const levelPercent=[0,
    100,102,104,106,108,109,111,113,116,118,
    119,121,123,124,126,128,130,131,133,135,
    137,140,142,145,147,150,152,155,158,161,
    164,167,170,174,177,181,184,188,192,196,
    200,204,208,213,217,222,227,232,237,242,
    248,253,259,265,271,277,283,290,297,303,
    309,315,321,327,334,339,343,348,352,358
  ];
  const maxDishLevel=levelPercent.length-1;
  function dishStrength(dish,level){
    if(!Number.isInteger(level)||level<1||level>maxDishLevel)return null;
    return Math.round(dish.baseStrength*levelPercent[level]/100);
  }
  // IDs use the original English names, independent of locale and rank.
  const baseRecipes=menu.map(list=>list.map(([name,zh,baseStrength,required])=>({
    id:name.toLowerCase().replace(/[^a-z0-9]/g,''),name,zh,baseStrength,required,
    size:required.reduce((sum,[,n])=>sum+n,0)
  })));
  const dishIds=Object.freeze(baseRecipes.flat().map(d=>d.id));
  const catalogs=[];
  function recipesFor(mode){
    const levels=window.BoxStore?.live?.cooking?.levels;
    const levelOf=d=>levels?.[d.id]??1;
    const old=catalogs[mode];
    if(old&&old.every(d=>d.level===levelOf(d)))return old;
    // Allocation bounds and greedy seeds both require descending Strength.
    return catalogs[mode]=baseRecipes[mode].map(dish=>{
      const level=levelOf(dish);
      return {...dish,level,strength:dishStrength(dish,level)};
    }).sort((a,b)=>b.strength-a.strength);
  }
  // Regular islands with fixed favorites use production.js berry IDs. Empty
  // lists are random weekly rolls, left neutral until the user picks them.
  const areas=[
    ['Greengrass Isle',1,[]],['Cyan Beach',2,[3,10,18]],['Taupe Hollow',3,[9,2,13]],
    ['Snowdrop Tundra',4,[6,1,16]],['Lapis Lakeside',5,[5,11,7]],
    ['Old Gold Power Plant',6,[4,14,17]],['Amber Canyon',7,[8,12,15]],
    ['Greengrass Isle EX',10001,[]],['Cyan Beach EX',10002,[3,10,18]]
  ].map(([artKey,key,berries])=>({
    // Keep the existing artwork keys separate from the game's area labels.
    name:artKey.replace(/ EX$/, ' (Expert)'),artKey,key,berries,random:!berries.length,ex:key>10000
  }));
  const special=new Set(['150','151','243','244','245','380','381','488','491']);
  const memo=new WeakMap();
  // Keep projections separate from the live Box and from each other. A
  // replaced list or an edited helper invalidates all its cached lineups.
  function index(list,{level='now',form='box'}={}){
    const stamp=list.map(p=>[BoxRanks.signature(p),p.level,p.levelUnknown,p.skillLevel,p.skillLevelUnknown,
      p.mainSkill,p.mewChoice].join(':')).join(';');
    let cache=memo.get(list);
    if(cache?.stamp!==stamp){
      cache={stamp,views:new Map()};
      memo.set(list,cache);
    }
    const key=level+'/'+form;
    if(cache.views.has(key))return cache.views.get(key);
    const data={plans:new Map(),targets:new Map(),servings:new Map(),items:[]};
    const final=form==='full'||form==='upgraded';
    list.forEach((p,i)=>{
      const projected=form==='upgraded'?BoxUI.upgradeHelper(p,level):p;
      const regular=BoxRanks.select(projected,level,final,'regular');
      if(!regular)return;
      const favorite=p.mewChoice==='best'&&regular.id==='151'?BoxRanks.select(projected,level,final,'favorite'):regular;
      const base=BoxOutput.teamProfile(projected,regular);
      const fav=regular===favorite?base:BoxOutput.teamProfile(projected,favorite);
      data.items.push({i,regular,favorite,base,fav,berry:Production.defaults(regular.id).berry});
    });
    data.rows=candidates(data.items,[]);
    if(cache.views.size>=6)cache.views.delete(cache.views.keys().next().value);
    cache.views.set(key,data);
    return data;
  }
  // Keep the unmodified Box run for opening the detail view. Weekly totals,
  // ranks and dish stocks always use the selected lineup's production.
  function output(entry,production){
    const {favorite,results}=entry;
    if(results.has(production))return results.get(production);
    const direct=production[favorite?'favorite':'regular']-production.foodStrength;
    const stock=new Float64Array(21);
    for(const id in production.ingredients)stock[id]=production.ingredients[id]*7;
    const row={...entry,production,direct,berries:production.berry*(favorite?2:1),stock};
    results.set(production,row);
    return row;
  }
  function candidates(items,berries){
    const rows=[];
    for(const item of items){
      const {i,berry}=item;
      const favorite=berries.includes(berry);
      const run=favorite?item.favorite:item.regular;
      const profile=favorite?item.fav:item.base;
      const {id,level}=run;
      // All islands share just two versions of this helper.
      const key=favorite?'preferred':'ordinary';
      let row=item[key];
      if(!row){
        const entry={i,run,id,level,berry,favorite,special:special.has(id),profile,results:new WeakMap()};
        row=item[key]=output(entry,TeamEnergy.evaluate([profile])[0]);
      }
      if(Number.isFinite(row.direct))rows.push(row);
    }
    return rows.sort((a,b)=>b.direct-a.direct||a.i-b.i);
  }
  function together(team){
    const production=TeamEnergy.evaluate(team.map(row=>row.profile));
    return team.map((row,i)=>output(row,production[i]));
  }
  // A healer may have little direct Strength. Preserve the best providers
  // of each team effect even if the ingredient/Strength shortlist omits them.
  function supporters(rows){
    const groups=new Map();
    function add(key,row,weight){
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push({row,weight});
    }
    for(const row of rows){
      const p=row.profile;
      if(p.helping)add('speed',row,row.direct);
      if(p.bonus)add('recovery',row,row.direct);
      if(p.heal&&p.skill!==7||p.skill===1008)add(p.skill,row,row.production.skill);
    }
    const result=new Set();
    for(const list of groups.values()){
      list.sort((a,b)=>b.weight-a.weight);
      for(const {row} of list.slice(0,2))result.add(row);
    }
    return result;
  }
  function swaps(team,pool,visit){
    const hasSpecial=team.some(m=>m.special);
    for(let j=0;j<team.length;j++){
      const old=team[j];
      for(const row of pool){
        if(team.some(m=>m.i===row.i)||row.special&&!old.special&&hasSpecial)continue;
        team[j]=row;visit(team);team[j]=old;
      }
    }
  }
  // A pair of suppliers can complete a recipe even when neither is a
  // useful swap on its own. Limit the second pass to 280 more lineups.
  function pairedSwaps(team,ranked,visit){
    const chosen=new Set(team.map(row=>row.i)),incoming=new Map();
    for(const {entry} of ranked){
      const row=entry.team.find(member=>!chosen.has(member.i));
      incoming.set(row.i,row);
      if(incoming.size===8)break;
    }
    const pool=[...incoming.values()];
    for(let a=0;a<pool.length;a++)for(let b=0;b<a;b++){
      if(pool[a].special&&pool[b].special)continue;
      for(let j=0;j<team.length;j++)for(let k=0;k<j;k++){
        const trial=team.slice();
        trial[j]=pool[a];trial[k]=pool[b];
        if(trial.filter(row=>row.special).length<=1)visit(trial);
      }
    }
  }
  function fixed(rows){
    const team=[];
    for(const row of rows){
      if(row.special&&team.some(m=>m.special))continue;
      team.push(row);
      if(team.length===5)break;
    }
    return team;
  }
  function inventory(team,stock=new Float64Array(21)){
    stock.fill(0);
    for(const member of team)for(let id=1;id<=20;id++)stock[id]+=member.stock[id];
    return stock;
  }
  // Up to twelve eligible helpers yield at most 792 lineups. Enumerate once
  // per projection and keep only the neutral and most recent island pools.
  // Each lineup has its own Energy forecast, including non-gathering allies.
  function lineups(data,rows){
    if(rows.length>12)return null;
    const key=rows===data.rows?'neutral':'island';
    const old=data[key];
    if(old&&rows.every((row,i)=>old.rows[i]===row))return old.entries;
    const size=fixed(rows).length,chosen=[],entries=[];
    function visit(start,special){
      if(chosen.length===size){
        const team=together(chosen).sort((a,b)=>b.direct-a.direct||a.i-b.i);
        entries.push({team,stock:inventory(team),base:direct(team)});
        return;
      }
      for(let i=start;i<=rows.length-size+chosen.length;i++){
        const row=rows[i];
        if(special&&row.special)continue;
        chosen.push(row);
        visit(i+1,special||row.special);
        chosen.pop();
      }
    }
    visit(0,false);
    data[key]={rows,entries};
    return entries;
  }
  function direct(team){return team.reduce((s,m)=>s+m.direct,0)*7}

  function recipeBest(entries,dish,needed){
    let winner,count=-1,coverage=-1,shortage=Infinity;
    for(const entry of entries){
      const stock=entry.stock,n=portions(stock,dish,needed);
      if(n<count)continue;
      let covered=0,missing=0;
      for(const [id,qty] of dish.required){
        covered+=Math.min(needed,stock[id]/qty);
        missing+=Math.max(0,needed*qty-stock[id]);
      }
      if(n===count&&(covered<coverage||covered===coverage&&
         (missing>shortage||missing===shortage&&entry.base<=winner.base)))continue;
      winner=entry;count=n;coverage=covered;shortage=missing;
    }
    return {dish,needed,count,team:winner.team,stock:winner.stock};
  }
  // Compare teams in meals of this recipe, so the most abundant food
  // cannot compensate for an ingredient that is completely missing.
  function target(rows,dish,needed,support,entries){
    if(!needed)return {dish,needed,count:0,team:[],stock:new Float64Array(21)};
    if(entries)return recipeBest(entries,dish,needed);
    const units=dish.required,k=units.length;
    const pool=[];
    for(const row of rows){
      const amounts=units.map(([id,n])=>Math.min(needed,row.stock[id]/n));
      const supply=amounts.reduce((s,n)=>s+n,0);
      if(supply)pool.push({row,amounts,supply});
    }
    pool.sort((a,b)=>b.supply-a.supply||b.row.direct-a.row.direct||a.row.i-b.row.i);
    // A dominated helper cannot improve a lineup if five alternatives
    // already cover every ingredient at least as well. Only one Special
    // Pokémon can be present, so one better Special also suffices.
    const options=[];
    for(const entry of pool){
      let better=0;
      for(const other of options){
        if(other.row.special&&!entry.row.special)continue;
        let j=0;
        while(j<k&&other.amounts[j]>=entry.amounts[j])j++;
        if(j===k&&(other.row.special||++better>=5)){better=5;break}
      }
      if(better<5)options.push(entry);
    }
    // Suffix bounds relax the Special limit and let each ingredient choose
    // its own best remaining helpers. Even this optimistic team must be
    // able to improve our best meal count or its ingredient coverage.
    const size=(k+1)*6;
    const bound=new Float64Array((options.length+1)*size);
    for(let i=options.length-1;i>=0;i--){
      const at=i*size;
      for(let d=1;d<=5;d++)for(let j=0;j<=k;j++){
        const y=at+d*(k+1)+j;
        const gain=j===k?options[i].supply:options[i].amounts[j];
        bound[y]=Math.max(bound[y+size],gain+bound[y+size-k-1]);
      }
    }
    // Sum actual units at each depth. Repeatedly subtracting meal fractions
    // can incorrectly round an exact meal down after exploring other teams.
    const current=[],stockAt=new Float64Array(6*k);
    let team=[],best=-1,covered=-1,missing=Infinity,visits=0;
    function search(from,hasSpecial,total){
      // Bound the main-thread cost for unusually large, diverse collections.
      if(best===needed||++visits>30000)return;
      const remaining=5-current.length,at=from*size+remaining*(k+1),start=current.length*k;
      let count=needed,coverage=0,shortage=0,possible=needed;
      for(let j=0;j<k;j++){
        const meals=stockAt[start+j]/units[j][1];
        count=Math.min(count,Math.floor(meals));
        coverage+=Math.min(needed,meals);
        shortage+=Math.max(0,needed*units[j][1]-stockAt[start+j]);
        possible=Math.min(possible,meals+bound[at+j]);
      }
      if(count>best||count===best&&(coverage>covered||coverage===covered&&shortage<missing)){
        best=count;covered=coverage;missing=shortage;team=current.slice();
      }
      const limit=total+bound[at+k];
      possible=Math.min(possible,limit/k);
      if(!remaining||possible<best-1e-9||possible<best+1-1e-9&&limit<covered-1e-9)return;
      for(let i=from;i<options.length&&best<needed&&visits<30000;i++){
        const {row,supply}=options[i];
        if(hasSpecial&&row.special)continue;
        current.push(row);
        for(let j=0;j<k;j++)stockAt[start+k+j]=stockAt[start+j]+row.stock[units[j][0]];
        search(i+1,hasSpecial||row.special,total+supply);
        current.pop();
      }
    }
    search(0,false,0);
    // Spare places go to the strongest eligible direct producers.
    team=fixed(team.concat(rows.filter(r=>!team.includes(r))));
    // DFS bounds are for solo seeds only. Re-evaluate whole lineups,
    // including healers who do not themselves supply the target ingredient.
    let result;
    const scratch=new Float64Array(21);
    function consider(lineup){
      const current=together(lineup);
      inventory(current,scratch);
      const count=portions(scratch,dish,needed);
      const coverage=units.reduce((n,[id,q])=>n+Math.min(needed,scratch[id]/q),0);
      const shortage=units.reduce((n,[id,q])=>n+Math.max(0,needed*q-scratch[id]),0);
      if(result&&(count<result.count||count===result.count&&
         (coverage<covered||coverage===covered&&shortage>=missing)))return;
      covered=coverage;missing=shortage;
      result={dish,team:current,count,needed,stock:scratch.slice()};
    }
    consider(team);
    const drain=team.some(row=>row.profile.skill===22);
    if(result.count<needed&&team.length<rows.length&&(support.size||drain)){
      const pool=new Set(support);
      // A high-Strength filler with Bad Dreams can cost the team a meal.
      // Try an ordinary replacement even if it supplies no recipe ingredient.
      if(drain)for(const row of rows.filter(r=>!r.special).slice(0,5))pool.add(row);
      for(const [id] of units){
        const top=rows.filter(r=>r.stock[id]).sort((a,b)=>b.stock[id]-a.stock[id]);
        for(const row of top.slice(0,5))pool.add(row);
      }
      for(let round=0;round<2;round++){
        const prev=result;
        swaps(prev.team.slice(),pool,consider);
        if(result===prev||result.count===needed)break;
      }
    }
    return result;
  }
  // The same pot limit drives the editor preview and the team optimizer.
  const mealLimit=(dish,pot)=>dish.size<=pot?21:dish.size<=2*pot?3:0;
  function targets(data,mode,pot){
    const key=mode+'/'+pot,recipes=recipesFor(mode),old=data.targets.get(key);
    if(old?.recipes===recipes)return old.plans;
    // Changes to the pot can only move a recipe between 0, 3 and 21
    // available slots. Reuse the same team until that threshold changes.
    // A dish level edit only changes the Strength of the finished meal.
    if(data.targets.size>=9)data.targets.clear();
    const plans=recipes.map(dish=>{
      const needed=mealLimit(dish,pot),id=dish.id+'/'+needed;
      let plan=data.servings.get(id);
      if(!plan){
        const entries=lineups(data,data.rows);
        if(!entries&&!data.support)data.support=supporters(data.rows);
        plan=target(data.rows,dish,needed,data.support,entries);
        data.servings.set(id,plan);
      }
      return plan.dish===dish?plan:{...plan,dish};
    });
    data.targets.set(key,{recipes,plans});
    return plans;
  }
  function dishPlans(mode,pot=87,options={}){
    return targets(index(BoxStore.live.pokemon,options),mode,pot);
  }
  // Stock is this lineup's seven-day production, never the player's Bag.
  // Count whole ingredients and cap each separately. Percent of required
  // units is intentionally distinct from the number of complete servings.
  function recipeCoverage({dish,stock,needed}){
    if(!dish||!needed||!stock)return null;
    let required=0,covered=0;
    const items=dish.required.map(([id,quantity])=>{
      const target=quantity*needed;
      const produced=Math.max(0,Math.floor((stock[id]??0)+1e-9));
      const used=Math.min(target,produced);
      required+=target;
      covered+=used;
      return {id,quantity,produced,target,missing:target-used,percent:Math.floor(100*used/target)};
    });
    // Rounding 99.9% up would hide the last missing ingredient.
    return {items,required,covered,percent:Math.floor(100*covered/required)};
  }
  // One fixed team, 18 weekday meals and three Sunday meals at double pot
  // capacity. No assumed Bag stock, fill ingredients, upgrades or criticals.
  function portions(stock,dish,limit){
    // Only truncate when the ratio is below the remaining 0–21 slots.
    const required=dish.required;
    for(let i=0;i<required.length&&limit;i++){
      const pair=required[i],available=(stock[pair[0]]+1e-9)/pair[1];
      if(available<limit)limit=available|0;
    }
    return limit;
  }
  function spend(stock,dish,count){
    const req=dish.required;
    for(let i=0;i<req.length;i++)stock[req[i][0]]-=count*req[i][1];
  }
  // Fast evaluation during lineup search. Revisit the best candidates with
  // a bounded allocation search so competing dishes can share ingredients.
  function quickMenu(team,dishes,pot,stock,unique){
    inventory(team,stock);
    let meals=21,sunday=3,strength=0;
    for(const dish of dishes){
      const count=portions(stock,dish,Math.min(dish.size>pot?sunday:meals,unique?1:21));
      if(!count)continue;
      spend(stock,dish,count);
      meals-=count;
      sunday=dish.size>pot?sunday-count:Math.min(sunday,meals);
      strength+=dish.strength*count;
      if(!meals)break;
    }
    return unique?21-meals:strength;
  }
  // Optimize the menu exactly for a fixed inventory. The upper bound fills
  // slots in descending value, allowing recipes to reuse the same ingredients
  // only in the bound. Feasible branches spend every ingredient exactly once.
  function allocate(team,dishes,pot,unique){
    if(!dishes.length)return {cooking:0,meals:[]};
    const stock=inventory(team);
    for(let i=1;i<stock.length;i++)stock[i]=Math.floor(stock[i]+1e-9);
    const menu=dishes.filter(dish=>portions(stock,dish,1));
    if(!menu.length)return {cooking:0,meals:[]};
    // One more distinct dish outranks any possible difference in Strength.
    const priority=unique?1+21*menu[0].strength:0,per=unique?1:21;
    const values=menu.map(d=>d.strength+priority),large=menu.map(d=>d.size>pot);
    const current=new Uint8Array(menu.length),best=new Uint8Array(menu.length);
    let score=0;
    function search(at,left,sunday,value){
      if(value>score){score=value;best.set(current)}
      if(!left||at===menu.length||value+left*values[at]<=score)return;
      let bound=value,slots=left,extra=sunday,first=-1,max=0;
      for(let j=at;j<menu.length&&slots;j++){
        const available=large[j]&&extra<slots?extra:slots;
        const n=portions(stock,menu[j],per<available?per:available);
        if(!n)continue;
        if(first<0){first=j;max=n}
        bound+=n*values[j];
        slots-=n;
        if(large[j])extra-=n;
      }
      if(bound<=score)return;
      const dish=menu[first];
      for(let n=max;n>=0&&score<bound;n--){
        current[first]=n;
        if(n)spend(stock,dish,n);
        search(first+1,left-n,large[first]?sunday-n:sunday,value+n*values[first]);
        if(n)spend(stock,dish,-n);
      }
      current[first]=0;
    }
    search(0,21,3,0);
    let cooking=0;
    const meals=[];
    best.forEach((count,i)=>{
      if(count){cooking+=count*menu[i].strength;meals.push({dish:menu[i],count})}
    });
    return {cooking,meals};
  }

  // Rank candidates by an optimistic menu before allocating any ingredients.
  // A recipe can spend all its own stock here, so overlap can only reduce the
  // result. An equal score still needs the total Strength tiebreak.
  function contenders(entries,dishes,pot,unique,value){
    return entries.map(entry=>{
      let slots=21,sunday=3,cap=0;
      for(const dish of dishes){
        const large=dish.size>pot,available=large&&sunday<slots?sunday:slots;
        const n=portions(entry.stock,dish,unique?Math.min(1,available):available);
        cap+=dish.strength*n;
        slots-=n;
        if(large)sunday-=n;
        if(!slots)break;
      }
      const score=value(unique?21-slots:cap,entry.base);
      return {entry,score,total:entry.base+cap};
    }).sort((a,b)=>b.score-a.score||b.total-a.total);
  }

  // Keep six promising lineups from recipe seeds and improving swaps. These
  // projections compare fixed teams, not all possible rotations or lineups.
  function estimate(data,area,mode,pot,favorites,goal='total'){
    const berries=area.random?favorites.slice():area.berries;
    const key=[mode,mode?pot:0,berries.join('.'),mode?goal:'total'].join('/');
    const recipes=recipesFor(mode),cached=data.plans.get(key);
    if(cached?.recipes===recipes)return cached.plan;
    const rows=berries.length?candidates(data.items,berries):data.rows;
    const dishes=recipes.filter(dish=>dish.size<=2*pot);
    const unique=goal==='variety';
    const quickDishes=unique?[...dishes].sort((a,b)=>a.size-b.size||b.strength-a.strength):dishes;
    const scratch=new Float64Array(21);
    const entries=lineups(data,rows);
    const value=(cooking,base)=>goal==='total'?base+cooking:cooking;
    const best=[];
    function consider(rows){
      const team=together(rows);
      const base=direct(team);
      const score=value(dishes.length?quickMenu(team,quickDishes,pot,scratch,unique):0,base);
      let pos=0;
      while(pos<best.length&&(score<best[pos].score||score===best[pos].score&&base<=best[pos].base))pos++;
      if(pos>=6||best.some(entry=>entry.team.length===team.length&&entry.team.every(row=>team.some(m=>m.i===row.i))))return;
      best.splice(pos,0,{team:team.slice(),score,base});
      if(best.length>6)best.pop();
    }
    const initial=fixed(rows);
    if(!entries)consider(initial);
    if(!entries&&initial.length<rows.length){
      // Multi-ingredient recipes can require several simultaneous changes.
      // Seed their feasible teams before trying individual improvements.
      const byIndex=new Map(rows.map(row=>[row.i,row]));
      if(dishes.length)consider(estimate(data,area,0,pot,favorites).team);
      if(dishes.length)for(const entry of targets(data,mode,pot)){
        if(entry.needed)consider(entry.team.map(row=>byIndex.get(row.i)));
      }
      const pool=dishes.length?supporters(rows):new Set(rows);
      for(const row of rows.slice(0,10))pool.add(row);
      const ids=new Set(dishes.flatMap(d=>d.required.map(([id])=>id)));
      for(const id of ids){
        let first,second;
        for(const row of rows){
          if(!row.stock[id])continue;
          if(!first||row.stock[id]>first.stock[id]){second=first;first=row}
          else if(!second||row.stock[id]>second.stock[id])second=row;
        }
        if(first)pool.add(first);
        if(second)pool.add(second);
      }
      for(let round=0;round<5;round++){
        const top=best[0],team=top.team.slice();
        swaps(team,pool,consider);
        if(top===best[0])break;
      }
      // Separately optimize a lineup with Bad Dreams. Several Dark allies
      // may need to enter together before the new team beats the old one.
      const drain=!dishes.length&&rows.find(row=>row.profile.skill===22);
      if(drain){
        const allies=rows.filter(row=>row.profile.type===16&&!row.special);
        const alternatives=new Set([...rows.slice(0,12),...allies,...supporters(rows)]);
        let challenger=together(fixed([drain,...rows.filter(row=>row!==drain)]));
        let high=direct(challenger);
        for(let round=0;round<4;round++){
          const before=challenger;
          swaps(before.slice(),alternatives,trial=>{
            if(trial[0].i!==drain.i)return;
            const next=together(trial),score=direct(next);
            if(score>high){high=score;challenger=next}
          });
          if(before===challenger)break;
        }
        consider(challenger);
      }
    }
    // Dish Strength always considers the regular total-Strength winner.
    if(!entries&&goal==='dish'&&mode)best.push(estimate(data,area,mode,pot,favorites));
    let plan,score=-1;
    const menuKey=mode+'/'+pot+'/'+unique;
    function compare(entry,cache){
      const team=entry.team;
      const result=entry.menuKey===menuKey&&entry.recipes===recipes?entry.menu:allocate(team,dishes,pot,unique);
      if(cache&&mode){entry.menuKey=menuKey;entry.recipes=recipes;entry.menu=result}
      const {meals,cooking}=result;
      const base=entry.base,current=value(unique?meals.length:cooking,base);
      const strength=base+cooking;
      if(plan&&(current<score-1e-7||Math.abs(current-score)<1e-7&&strength<=plan.strength+1e-7))return;
      const berry=7*team.reduce((n,row)=>n+row.berries,0);
      plan={team,meals,berry,skill:Math.max(0,base-berry),cooking,strength,berries};
      score=current;
    }
    function refine(options,cache=false){
      const ranked=contenders(options,dishes,pot,unique,value);
      for(const candidate of ranked){
        if(plan&&(candidate.score<score||candidate.score===score&&candidate.total<=plan.strength))break;
        compare(candidate.entry,cache);
      }
      return ranked;
    }
    if(entries)refine(entries,true);
    else{
      for(const entry of best)compare({team:entry.team,base:direct(entry.team)},false);
      // Recheck every legal single substitution against the actual menu.
      // Greedy seeds alone can miss allies who complete a second recipe.
      let triedPairs=false;
      if(dishes.length)for(let round=0;round<7;round++){
        const previous=plan,neighbors=[];
        function add(trial){
          const team=together(trial);
          neighbors.push({team,base:direct(team),stock:inventory(team)});
        }
        swaps(plan.team.slice(),rows,add);
        const ranked=refine(neighbors);
        if(plan===previous&&!triedPairs){
          triedPairs=true;
          neighbors.length=0;
          pairedSwaps(previous.team,ranked,add);
          refine(neighbors);
        }
        if(plan===previous)break;
      }
      plan.team=plan.team.slice().sort((a,b)=>b.direct-a.direct||a.i-b.i);
      plan.strength=direct(plan.team)+plan.cooking;
    }
    if(data.plans.size>=72)data.plans.clear();
    data.plans.set(key,{recipes,plan});
    return plan;
  }
  function plan(area,mode,pot=87,favorites=[],options={}){
    return estimate(index(BoxStore.live.pokemon,options),areas[area],mode,pot,favorites,
      options.goal==='dish'?'dish':'total');
  }
  function variety(mode,pot=87,options={}){
    return estimate(index(BoxStore.live.pokemon,options),areas[0],mode,pot,[],'variety');
  }
  function suggestions(pot=87,selected={}){
    const list=BoxStore.live.pokemon;
    if(!list.length)return [];
    const data=index(list);
    const counts=new Map();
    for(const area of areas)for(let mode=0;mode<4;mode++){
      const {team}=estimate(data,area,mode,pot,selected[area.key]||[]);
      for(const {i,id,level,direct} of team){
        const item=counts.get(i)||{i,id,level,score:0,uses:0};
        item.uses++;item.score=Math.max(item.score,direct);
        counts.set(i,item);
      }
    }
    return [...counts.values()].sort((a,b)=>b.uses-a.uses||b.score-a.score||a.i-b.i);
  }
  return Object.freeze({areas,dishIds,maxDishLevel,dishStrength,
    get recipes(){return baseRecipes.map((_,mode)=>recipesFor(mode))},
    plan,dishPlans,mealLimit,recipeCoverage,variety,suggestions});
})();
