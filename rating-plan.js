// Describe the measurements needed for one Box build. No scores are generated here.
window.RatingPlan = (() => {
  'use strict';

  // Pokémon Sleep families, adapted to the Dex's form IDs from nitoyon/pokesleep-tool
  // b5ef00fdb1a04dfc30dc9a810b9673d915e0008b, src/data/pokemon.json (MIT).
  // See pokesleep-tool-LICENSE.md. A nested last entry lists alternative finals.
  const routes = new Map();
  for (const family of [
    [1,2,3], [4,5,6], [7,8,9], [10,11,12], [19,20], [23,24], [172,25,26],
    [27,28], [173,35,36], [37,38], [7006,7007], [174,39,40], [50,51], [52,53],
    [54,55], [56,57], [58,59], [7045,7046], [69,70,71], [74,75,76], [79,[80,199]],
    [81,82,462], [84,85], [92,93,94], [95,208], [104,105], [440,113,242], [439,122],
    [133,[134,135,136,196,197,470,471,700]], [147,148,149], [152,153,154], [155,156,157],
    [158,159,160], [175,176,468], [177,178], [179,180,181], [438,185], [194,195],
    [7054,980], [198,430], [200,429], [360,202], [215,461], [228,229], [246,247,248],
    [252,253,254], [255,256,257], [258,259,260], [280,281,[282,475]], [287,288,289],
    [304,305,306], [316,317], [328,329,330], [333,334], [353,354], [363,364,365],
    [371,372,373], [387,388,389], [390,391,392], [393,394,395], [403,404,405],
    [425,426], [447,448], [453,454], [459,460], [517,518], [546,547], [557,558],
    [590,591], [627,628], [696,697], [710,711], ['710-A2','711-A2'],
    ['710-A3','711-A3'], ['710-A4','711-A4'], [714,715], [736,737,738], [742,743],
    [759,760], [848,[849,8001]], [872,873], [906,907,908], [909,910,911],
    [912,913,914], [921,922,923], [957,958,959], [974,975],
  ]) {
    const end = family.length - 1;
    const finals = [family[end]].flat().map(String);
    for (let i = 0; i <= end; i++) {
      const previous = i ? String(family[i-1]) : null;
      const next = i === end ? [] : [family[i+1]].flat().map(String);
      for (const id of [family[i]].flat().map(String)) {
        routes.set(id,{root:String(family[0]),past:i,finals:i===end?[id]:finals,previous,next});
      }
    }
  }

  // The maximum is not the actual number of times an individual evolved.
  function maxPast(id) {
    return Production.specialty(id) ? routes.get(String(id))?.past ?? 0 : null;
  }

  // src/util/Nature.ts and PokemonIv.ts: a Mint does not change Toxel's route.
  const amped = new Set(['Hardy','Docile','Quirky','Lax','Impish','Hasty','Naive',
    'Jolly','Brave','Naughty','Adamant','Sassy','Rash']);
  const both = new Set([20,37,16,21,40,2,5,39]);
  const regular = new Set([...both,14,9,35]);

  function finalId(p) {
    const id = String(p.id);
    const finals = routes.get(id)?.finals ?? [id];
    if (finals.length === 1) return finals[0];
    if (id === '280' || id === '281') return '282';
    if (id === '848' && Production.natureEffects({nature:p.nature})) {
      return amped.has(p.nature) ? '849' : '8001';
    }
    return null; // No default branch for ordinary Eevee or Slowpoke.
  }

  // Direct changes to an individual are independent of the default final
  // projection. The player chooses the branch, except for nature-bound forms.
  function adjacent(p) {
    const route=routes.get(String(p.id));
    const next=String(p.id)==='848' ? [finalId(p)].filter(Boolean) : route?.next.slice()??[];
    return {previous:route?.previous??null,next};
  }
  function sameFamily(a,b) {
    const root=routes.get(String(a))?.root;
    return !!root&&root===routes.get(String(b))?.root;
  }

  function plan(p) {
    const jobs = [];
    const result = (status,reason='') => ({status,reason,jobs});
    const specialty = Production.specialty(p?.id);
    if (!specialty) return result('incomplete','species');
    if (specialty === 'All') return result('excluded','all');
    const id = String(p.id);
    const knownNature = !!Production.natureEffects({nature:p.nature});
    const final = finalId(p);
    if (!final) return id === '848' ? result('incomplete','nature') : result('deferred','branch');

    const subs = p.subSkills, foods = p.ingredients;
    if (!Array.isArray(subs) || subs.length !== 5 || new Set(subs).size !== 5 ||
        !subs.every(k => Number.isInteger(k) && Object.hasOwn(BOX_ART.subSkill,k))) {
      return result('incomplete','skills');
    }
    const options = Production.options(id);
    if (!Array.isArray(foods) || foods.length !== 3 ||
        !options.every((slot,i) => slot.includes(foods[i]))) {
      return result('incomplete','ingredients');
    }

    const max = maxPast(id);
    const supplied = p.timesEvolved ?? (max === 0 ? 0 : null);
    const past = Number.isInteger(supplied) && supplied >= 0 && supplied <= max ? supplied : null;
    function add(phase,target,metric,levels,fav=false,targetFood=null) {
      if (!levels.length) return;
      const additionalEvolutions = maxPast(target) - max;
      jobs.push({phase,id:target,metric,levels,fav,targetFood,
        mainSkillMode:specialty === 'Ingredients' ? 'natural' : 'max',
        additionalEvolutions,timesEvolved:past === null ? null : past + additionalEvolutions});
    }

    if (specialty === 'Berries') {
      for (const target of new Set([id,final])) {
        add('P0',target,'total',[50,70]);
        add('P0',target,'total',[50,70],true);
      }
    } else if (specialty === 'Ingredients') {
      const same = foods[0] === foods[1];
      add('P2',final,same ? 'ingA' : 'ingB',[50,60],false,foods[same ? 0 : 1]);
    } else {
      add('P1',final,'skill',[50,70]);
      const skill = Production.defaults(final).mainSkill;
      // Berry Finding S is local sub-skill 8. Slot four only applies at Lv. 70.
      const levels = allowed => [50,70].filter(lv =>
        allowed.has(skill) || subs.slice(0,lv === 70 ? 4 : 3).includes(8));
      add('P3',final,'total',levels(regular));
      add('P4',final,'total',levels(both),true);
    }
    if (!knownNature) return result('incomplete','nature');
    if (past === null) return result('incomplete','evolutions');
    return result('ready');
  }
  return Object.freeze({plan,maxPast,finalId,adjacent,sameFamily});
})();
