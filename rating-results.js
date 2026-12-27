// Validate completed per-level observations before they enter a saved Box.
window.RatingResults = (() => {
  'use strict';
  const skills = new Set(Object.values(BOX_ART.subSkill));
  const fields = ['level','pr','value','rank','pool','peak','bestNature','bestSkills',
    'bestFoods','bestSkillLevel','skillLevel','equivalent','measuredAt'];
  function check(ok) {
    if (!ok) throw Error('invalid');
  }
  const integer = (n,min,max) => Number.isInteger(n) && n >= min && n <= max;
  const exact = (object,keys) => object && typeof object === 'object' && !Array.isArray(object) &&
    Object.keys(object).length === keys.length && keys.every(k => Object.hasOwn(object,k));
  function list(values,length) {
    if (!Array.isArray(values) || values.length !== length || Object.keys(values).length !== length) return false;
    for (let i=0; i<length; i++) if (!Object.hasOwn(values,i)) return false;
    return true;
  }

  // Bind the full ordered input, including evolution history. The prefix also
  // distinguishes this set of rating settings from future calculation rules.
  function identity(p) {
    const species = Production.defaults(p.id);
    const past = p.timesEvolved ?? (RatingPlan.maxPast(p.id) === 0 ? 0 : null);
    return JSON.stringify(['P0-P4/v1',String(p.id),p.level,p.nature,p.mint??false,p.shiny??false,
      p.type??species.type,p.berry??species.berry,p.ribbon??0,p.mainSkill??species.mainSkill,
      p.skillLevel,past,p.mainSeeds,p.subSeeds,p.ingredients,p.subSkills]);
  }

  function sameJob(input,job) {
    const keys = Object.keys(job);
    return exact(input,keys) && keys.every(k => k === 'levels'
      ? list(input.levels,job.levels.length) && job.levels.every((level,i) => level === input.levels[i])
      : input[k] === job[k]);
  }
  function count(text) {
    check(typeof text === 'string' && text.length <= 32 && text.trim() === text);
    const match = /^((?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?)(?:[ \u00a0]?([KMB]))?$/.exec(text);
    check(match);
    const n = Number(match[1].replaceAll(',','')) * ({K:1e3,M:1e6,B:1e9}[match[2]] ?? 1);
    check(n > 0 && Number.isFinite(n));
    return n;
  }
  function timestamp(text) {
    check(typeof text === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(text));
    const ms = Date.parse(text);
    check(Number.isFinite(ms));
    const iso = new Date(ms).toISOString();
    check(iso === text || iso.replace('.000Z','Z') === text);
    return iso;
  }
  function observation(input,job,maximums) {
    check(exact(input,fields));
    const {level,pr,value,rank,pool,peak,bestNature,bestSkills,bestFoods,
      bestSkillLevel,skillLevel,equivalent,measuredAt} = input;
    check(job.levels.includes(level) && integer(pr,0,100));
    check(Number.isFinite(value) && value >= 0 && equivalent === value);
    check(Number.isFinite(peak) && peak >= value && count(rank) <= count(pool));
    check(Production.natureEffects({nature:bestNature}));
    check(list(bestSkills,level === 70 ? 4 : 3) && new Set(bestSkills).size === bestSkills.length &&
      bestSkills.every(name => skills.has(name)));
    const slots = Production.options(job.id);
    check(list(bestFoods,level === 50 ? 2 : 3) &&
      bestFoods.every((name,i) => slots[i].some(id => YIELDS[id-1].name === name)));
    check(integer(skillLevel,1,20) && integer(bestSkillLevel,1,20));
    if (job.mainSkillMode === 'max') {
      check(!maximums.has(job.id) || maximums.get(job.id) === skillLevel);
      maximums.set(job.id,skillLevel);
    }
    return {level,pr,value,rank,pool,peak,bestNature,bestSkills:[...bestSkills],
      bestFoods:[...bestFoods],bestSkillLevel,skillLevel,equivalent,measuredAt:timestamp(measuredAt)};
  }

  // Only whole groups can be acknowledged. Reconstruct both groups and rows
  // in plan order so parallel completions produce the same sync snapshot.
  function validate(p,saved,{status,jobs}) {
    check(status === 'ready' && exact(saved,['build','groups']) && saved.build === identity(p));
    check(Array.isArray(saved.groups) && integer(saved.groups.length,1,jobs.length) &&
      list(saved.groups,saved.groups.length));
    const complete = new Map(), maximums = new Map();
    for (const entry of saved.groups) {
      check(exact(entry,['job','rows']));
      const job = jobs.find(j => sameJob(entry.job,j));
      check(job && !complete.has(job) && list(entry.rows,job.levels.length));
      const rows = entry.rows.map(row => observation(row,job,maximums)).sort((a,b) => a.level-b.level);
      check(job.levels.every((level,i) => level === rows[i].level));
      complete.set(job,{job,rows});
    }
    return {build:saved.build,groups:jobs.filter(job => complete.has(job)).map(job => complete.get(job))};
  }
  function sanitize(p,saved) {
    return validate(p,saved,RatingPlan.plan(p));
  }
  function accept(p,job,rows) {
    const previous = p.ratings === undefined ? [] : sanitize(p,p.ratings).groups;
    return sanitize(p,{build:identity(p),groups:[...previous,{job,rows}]});
  }
  function missing(p) {
    const plan = RatingPlan.plan(p);
    if (p.ratings === undefined) return plan.jobs;
    try {
      const saved = validate(p,p.ratings,plan);
      return plan.jobs.filter(job => !saved.groups.some(group => group.job === job));
    } catch {
      // Stale or corrupt records cannot mark any job as measured.
      return plan.jobs;
    }
  }
  return Object.freeze({identity,accept,sanitize,missing});
})();
