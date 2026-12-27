// Public game data adapted from Neroli's Lab, d3753f148c0d40366e332b2ae51fdef855818b96
// common/src/types/{island,recipe,constants.ts} and common/src/utils/recipe-utils.
// Apache-2.0, see img/nerolis-NOTICE.md and img/nerolis-LICENSE.md.
// Recipe rows contain the name, Chinese label, Lv. 1 Strength and required ingredients.
// These are not a player's known recipes, pot upgrades, inventory or saved teams.
window.LiveTeams=(()=>{
  'use strict';
  const menu=[[],
    [
      ["Fancy Apple Curry","特选苹果咖喱",748,[[5,7]]],
      ["Simple Chowder","简单白酱浓汤",814,[[8,7]]],
      ["Mild Honey Curry","甜甜蜜温和咖喱",839,[[9,7]]],
      ["Beanburger Curry","豆制肉汉堡咖喱",856,[[7,7]]],
      ["Hearty Cheeseburger Curry","饱足起司肉排咖喱",1910,[[8,8],[7,8]]],
      ["“Drought” Katsu Curry","日照炸肉排咖喱",1942,[[7,10],[10,5]]],
      ["“Solar Power” Tomato Curry","太阳之力番茄咖喱",2078,[[12,10],[6,5]]],
      ["Melty Omelette Curry","软绵绵蛋包咖喱",2150,[[3,10],[12,6]]],
      ["Soft Potato Chowder","软嫩马铃薯浓汤",3181,[[8,10],[4,8],[2,4]]],
      ["“Bulk Up” Bean Curry","健美豆子咖喱",3372,[[15,12],[7,6],[6,4],[3,4]]],
      ["“Spore” Mushroom Curry","蘑菇孢子咖喱",4162,[[2,14],[4,9]]],
      ["“Egg Bomb” Curry","炸蛋咖喱",4523,[[9,12],[5,11],[3,8],[4,4]]],
      ["“Limber” Corn Stew","柔软玉米浓汤",4670,[[16,14],[8,8],[4,8]]],
      ["“Dizzy Punch” Spicy Curry","迷昏拳辣咖喱",5702,[[17,11],[6,11],[9,11]]],
      ["Spicy Leek Curry","辣味大葱咖喱",5900,[[1,14],[11,10],[6,8]]],
      ["Ninja Curry","忍者咖喱",9445,[[15,24],[7,9],[1,12],[2,5]]],
      ["Grilled Tail Curry","炙烤尾巴咖喱",7483,[[14,8],[6,25]]],
      ["“Dream Eater” Butter Curry","食梦奶油咖喱",9010,[[4,18],[12,15],[13,12],[8,10]]],
      ["“Inferno” Corn Keema Curry","炼狱玉米肉酱咖喱",13690,[[6,27],[7,24],[16,14],[11,12]]],
      ["“Hidden Power” Perk-Up Stew","觉醒力量提神浓汤",19061,[[15,28],[12,25],[2,23],[17,16]]],
      ["“Cut” Sukiyaki Curry","居合斩寿喜烧咖喱",20655,[[1,27],[7,26],[9,26],[3,22]]],
      ["“Role Play” Pumpkaboo Stew","扮演南瓜精浓汤",15621,[[18,10],[7,16],[4,18],[2,25]]],
      ["“Overgrow” Avocado Gratin","茂盛焗烤鳄梨",24803,[[19,22],[4,20],[8,41],[10,32]]],
      ["Greengrass Curry Bun","萌绿咖喱面包",10945,[[11,20],[6,20],[15,8],[10,15]]],
      ["“Bounce” Curry Udon","弹跳咖喱乌冬面",25539,[[11,39],[2,31],[6,22],[7,20]]],
      ["“Seed Bomb” Naan and Curry","种子炸弹烤饼咖喱",7950,[[20,15],[18,12],[16,12]]],
    ],
    [
      ["Fancy Apple Salad","特选苹果沙拉",855,[[5,8]]],
      ["Bean Ham Salad","豆制肉火腿沙拉",978,[[7,8]]],
      ["Snoozy Tomato Salad","好眠番茄沙拉",1045,[[12,8]]],
      ["“Snow Cloak” Caesar Salad","雪隐凯撒沙拉",1898,[[8,10],[7,6]]],
      ["“Water Veil” Tofu Salad","水幕豆腐沙拉",3113,[[15,15],[12,9]]],
      ["“Heat Wave” Tofu Salad","热风豆腐沙拉",2114,[[15,10],[6,6]]],
      ["“Dazzling” Apple Cheese Salad","闪耀苹果起司沙拉",2655,[[5,15],[8,5],[10,3]]],
      ["“Fury Attack” Corn Salad","乱击玉米沙拉",2785,[[16,9],[10,8]]],
      ["Moomoo Caprese Salad","哞哞番茄起司沙拉",2942,[[8,12],[12,6],[10,5]]],
      ["“Immunity” Leek Salad","免疫大葱沙拉",2845,[[1,10],[11,5]]],
      ["“Superpower” Extreme Salad","蛮力顶级沙拉",3046,[[7,9],[11,6],[3,5],[4,3]]],
      ["“Contrary” Chocolate Meat Salad","唱反调巧克力肉沙拉",3665,[[13,14],[7,9]]],
      ["“Gluttony” Potato Salad","贪吃鬼马铃薯沙拉",5040,[[4,14],[3,9],[7,7],[5,6]]],
      ["“Overheat” Ginger Salad","过热姜沙拉",5225,[[6,17],[11,10],[12,8]]],
      ["“Spore” Mushroom Salad","蘑菇孢子沙拉",5859,[[2,17],[12,8],[10,8]]],
      ["“Calm Mind” Fruit Salad","冥想水果沙拉",7675,[[5,21],[9,16],[16,12]]],
      ["Slowpoke Tail Pepper Salad","美味尾巴胡椒沙拉",8169,[[14,10],[6,10],[10,15]]],
      ["Ninja Salad","忍者沙拉",11659,[[1,15],[15,19],[2,12],[11,11]]],
      ["“Cross Chop” Salad","十字劈沙拉",8755,[[3,20],[7,15],[16,11],[12,10]]],
      ["Greengrass Salad","萌绿沙拉",11393,[[10,22],[16,17],[12,14],[4,9]]],
      ["“Petal Blizzard” Layered Salad","落英缤纷叠层沙拉",11881,[[3,25],[10,17],[4,15],[7,12]]],
      ["“Apple Acid” Yogurt-Dressed Salad","苹果酸酸奶沙拉",19293,[[3,35],[5,28],[12,23],[8,18]]],
      ["“Defiant” Coffee-Dressed Salad","不服输咖啡酱沙拉",20218,[[17,28],[7,28],[10,22],[4,22]]],
      ["Luscious Avocado Salad","浓郁鳄梨沙拉",7125,[[19,14],[15,18],[10,10]]],
      ["“Bulldoze” Guacamole and Chips","重踏鳄梨酱玉米片",25162,[[19,28],[16,25],[6,30],[15,22]]],
      ["“Scald” Chunky Salad","热水大块头沙拉",25356,[[18,20],[4,30],[16,18],[2,27]]],
      ["“Grass Knot” Salad Wrap","打草结沙拉卷",26350,[[20,30],[19,22],[11,36],[12,33]]],
    ],
    [
      ["Warm Moomoo Milk","热哞哞鲜奶",814,[[8,7]]],
      ["Fancy Apple Juice","特选苹果汁",855,[[5,8]]],
      ["Craft Soda Pop","手作汽水",1079,[[9,9]]],
      ["“Lucky Chant” Apple Pie","幸运咒语苹果派",1748,[[5,12],[8,4]]],
      ["“Fluffy” Sweet Potatoes","毛茸茸甜薯",1907,[[4,9],[8,5]]],
      ["“Ember” Ginger Tea","火花姜茶",1913,[[11,9],[5,7]]],
      ["“Cloud Nine” Soy Cake","无关天气豆香蛋糕",1924,[[3,8],[15,7]]],
      ["“Stalwart” Vegetable Juice","坚毅蔬菜汁",1924,[[12,9],[5,7]]],
      ["Big Malasada","大马拉萨达",3015,[[10,10],[8,7],[9,6]]],
      ["“Hustle” Protein Smoothie","活力蛋白饮",3263,[[15,15],[13,8]]],
      ["“Huge Power” Soy Donuts","大力士豆香甜甜圈",5547,[[10,12],[15,16],[13,7]]],
      ["“Sweet Scent” Chocolate Cake","甜甜香气巧克力蛋糕",3378,[[9,9],[13,8],[8,7]]],
      ["“Petal Dance” Chocolate Tart","花瓣舞巧克力挞",3314,[[5,11],[13,11]]],
      ["“Lovely Kiss” Smoothie","恶魔之吻冰沙",4734,[[5,11],[8,9],[9,7],[13,8]]],
      ["“Steadfast” Ginger Cookies","不屈之心姜饼",4921,[[9,14],[11,12],[13,5],[3,4]]],
      ["Neroli's Restorative Tea","博士的养生茶",5065,[[11,11],[5,15],[2,9]]],
      ["“Explosion” Popcorn","大爆炸爆米花",6048,[[16,15],[10,14],[8,7]]],
      ["“Early Bird” Coffee Jelly","早起咖啡冻",6793,[[17,16],[8,14],[9,12]]],
      ["“Mold Breaker” Corn Tiramisu","破格玉米提拉米苏",7125,[[17,14],[16,14],[8,12]]],
      ["Jigglypuff's Fruity Flan","胖丁水果布丁",7594,[[9,20],[3,15],[8,10],[5,10]]],
      ["“Teatime” Corn Scones","茶会玉米司康",10925,[[5,20],[11,20],[16,18],[8,9]]],
      ["“Flower Gift” Macarons","花之礼马卡龙",13834,[[13,25],[3,25],[9,17],[8,10]]],
      ["“Zing Zap” Spiced Cola","麻麻刺刺香料可乐",17494,[[5,35],[11,20],[1,20],[17,12]]],
      ["Clodsire Éclair","土王闪电泡芙",20885,[[13,30],[8,26],[17,24],[9,22]]],
      ["“Honey Gather” Chocolate Waffles","采蜜巧克力松饼",25484,[[9,38],[16,28],[10,28],[13,21]]],
      ["“Scary Face” Pancakes","鬼面煎饼",24354,[[18,18],[3,24],[9,32],[12,29]]],
      ["“Leaf Tornado” Smoothie","青草搅拌器冰沙",8165,[[19,18],[12,16],[8,14]]],
      ["Slowpoke Tail Roll Cake","美味尾巴蛋糕卷",19846,[[20,26],[14,10],[15,22],[3,33]]],
    ],
  ];
  const recipes=menu.map(list=>list.map(([name,zh,strength,required])=>({
    name,zh,strength,required,size:required.reduce((sum,[,n])=>sum+n,0)
  })).sort((a,b)=>b.strength-a.strength));
  // Regular islands with fixed favorites use production.js berry IDs. Empty
  // lists are random weekly rolls, left neutral until the user picks them.
  const areas=[
    ['Greengrass Isle',1,[]],['Cyan Beach',2,[3,10,18]],['Taupe Hollow',3,[9,2,13]],
    ['Snowdrop Tundra',4,[6,1,16]],['Lapis Lakeside',5,[5,11,7]],
    ['Old Gold Power Plant',6,[4,14,17]],['Amber Canyon',7,[8,12,15]],
    ['Greengrass Isle EX',10001,[]],['Cyan Beach EX',10002,[3,10,18]]
  ].map(([name,key,berries])=>({name,key,berries,random:!berries.length,ex:key>10000}));
  const special=new Set(['150','151','243','244','245','380','381','488','491']);
  const pots=Array.from({length:25},(_,i)=>i<6?21+2*i:33+(i-6)*3);
  const memo=new WeakMap();
  // BoxRanks owns the per-helper simulations. Reuse them even on the first
  // visit. A replaced list is a new cache; in-place edits also change the key.
  function index(list){
    const stamp=list.map(p=>[BoxRanks.signature(p),p.level,p.mainSkill,p.mewChoice].join(':')).join(';');
    const previous=memo.get(list);
    if(previous?.stamp===stamp)return previous;
    const data={stamp,plans:new Map(),items:[]};
    list.forEach((p,i)=>{
      const regular=BoxRanks.select(p,'now',false,'regular');
      if(!regular)return;
      const favorite=p.mewChoice==='best'&&regular.id==='151'?BoxRanks.select(p,'now',false,'favorite'):regular;
      data.items.push({i,regular,favorite,berry:Production.defaults(regular.id).berry});
    });
    memo.set(list,data);
    return data;
  }
  function candidates(items,berries){
    const rows=[];
    for(const item of items){
      const {i,berry}=item;
      const favorite=berries.includes(berry);
      const run=favorite?item.favorite:item.regular;
      const {id,level,ingredients}=run;
      // Recipe modes price actual ingredient combinations below, so never
      // add the Box model's generic ingredient Strength a second time.
      const direct=run[favorite?'favorite':'regular']-run.foodStrength;
      if(!Number.isFinite(direct))continue;
      const stock=new Float64Array(21);
      for(const id in ingredients)stock[id]=ingredients[id]*7;
      rows.push({i,run,id,level,berry,favorite,special:special.has(id),direct,
        berries:run.berry*(favorite?2:1),stock});
    }
    return rows.sort((a,b)=>b.direct-a.direct||a.i-b.i);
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
  // One fixed team for seven days. Spend each ingredient once, up to
  // 18 weekday meals plus three Sunday meals at double pot capacity.
  // No assumed Bag stock, fill ingredients, recipe upgrades or criticals.
  function cook(team,dishes,pot,stock,details){
    stock.fill(0);
    for(const member of team)for(let id=1;id<=20;id++)stock[id]+=member.stock[id];
    let meals=21,sunday=3,strength=0;
    for(const dish of dishes){
      if(!meals)break;
      if(dish.size>2*pot)continue;
      let count=dish.size>pot?sunday:meals;
      for(const unit of dish.required){
        count=Math.min(count,Math.floor(stock[unit[0]]/unit[1]));
        if(!count)break;
      }
      if(!count)continue;
      for(const unit of dish.required)stock[unit[0]]-=count*unit[1];
      meals-=count;
      sunday=dish.size>pot?sunday-count:Math.min(sunday,meals);
      strength+=dish.strength*count;
      if(details)details.push({dish,count});
    }
    return strength;
  }
  // Search ingredient leaders as well as high direct producers. Taking the
  // best improving swap keeps the phone workload bounded. This is a team
  // recommendation, not an exhaustive combination or rotation simulation.
  function lineup(rows,dishes,pot){
    const team=fixed(rows);
    if(!dishes.length||team.length===rows.length)return team;
    const pool=new Set(rows.slice(0,10));
    const ids=new Set(dishes.flatMap(dish=>dish.required.map(([id])=>id)));
    for(const id of ids){
      let first,second;
      for(const row of rows){
        const n=row.run.ingredients[id];
        if(!n)continue;
        if(!first||n>first.run.ingredients[id]){second=first;first=row}
        else if(!second||n>second.run.ingredients[id])second=row;
      }
      if(first)pool.add(first);
      if(second)pool.add(second);
    }
    const scratch=new Float64Array(21);
    const score=()=>team.reduce((s,m)=>s+7*m.direct,0)+cook(team,dishes,pot,scratch);
    let best=score();
    for(let round=0;round<5;round++){
      let swap;
      for(let j=0;j<team.length;j++){
        const old=team[j];
        for(const row of pool){
          if(team.includes(row)||row.special&&!old.special&&team.some(m=>m.special))continue;
          team[j]=row;
          const value=score();
          team[j]=old;
          if(value>best){best=value;swap={j,row}}
        }
      }
      if(!swap)break;
      team[swap.j]=swap.row;
    }
    return team.sort((a,b)=>b.direct-a.direct||a.i-b.i);
  }
  function estimate(data,area,mode,pot,favorites){
    const berries=area.random?favorites:area.berries;
    const key=[mode,mode?pot:0,berries.join('.')].join('/');
    if(data.plans.has(key))return data.plans.get(key);
    const dishes=recipes[mode],rows=candidates(data.items,berries);
    const team=lineup(rows,dishes,pot),meals=[];
    const cooking=mode?cook(team,dishes,pot,new Float64Array(21),meals):0;
    const direct=7*team.reduce((n,row)=>n+row.direct,0);
    const berry=7*team.reduce((n,row)=>n+row.berries,0);
    const plan={team,meals,berry,skill:Math.max(0,direct-berry),cooking,strength:direct+cooking,berries};
    if(data.plans.size>=72)data.plans.clear();
    data.plans.set(key,plan);
    return plan;
  }
  function plan(area,mode,pot=87,favorites=[]){
    const data=index(BoxStore.live.pokemon);
    return estimate(data,areas[area],mode,pot,favorites);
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
  return Object.freeze({areas,recipes,pots,plan,suggestions});
})();
