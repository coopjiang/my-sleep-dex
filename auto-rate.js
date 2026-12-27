// All planning and archive lookups are local. The static site has no remote
// rating endpoint. A private host may supply a trusted, same-origin adapter.
window.AutoRate=(()=>{
  'use strict';
  const language={
    'Times evolved':'已进化次数',
    'Rating tasks':'评分任务',
    'Rating files':'评分文件',
    'Ratings update after saving.':'保存后将自动更新评分。',
    'No rating for the All specialty.':'全能型未列入原实测计划。',
    'Evolution route on hold.':'进化路线暂缓实测。',
    'Select the actual number of evolutions in Edit.':'请点「编辑」填写这只宝可梦实际经历的进化次数。',
    'Select the original nature in Edit.':'请点「编辑」选择原始性格。',
    'Check all three ingredient slots.':'请核对三个食材槽。',
    'Check all five Sub Skills in order.':'请按顺序核对五个副技能。',
    'Check this build before rating.':'请核对这只宝可梦的配置。',
    'No connected calculator. Missing results stay pending.':'尚未连接计算服务，缺少的实测结果会保留为待测。',
    'New measurements need a signed-in RaenonX calculator.':'新实测需要登录 RaenonX，任务已保留。',
    'The calculator could not verify Site Settings.':'无法确认 RaenonX 评分设置，任务已保留。',
    'Could not verify the result. Pending tasks are saved.':'无法核实实测结果，待测任务已保留。',
    'Could not save the result. Check storage and reload.':'评分保存失败，请检查存储空间并刷新。',
    'Queued for rating':'等待计算',
    'Measuring on RaenonX…':'正在 RaenonX 实测…',
    'Checking private results…':'正在核对私有实测记录…',
    'Check saved results':'核对历史实测',
    'Matched saved results':'已匹配历史实测',
    'The private preview checks this build against your saved results.':'私有预览仅将这只的配置与云端历史实测进行匹配。',
    'All results available':'实测已齐全',
    'Rate missing tasks':'继续实测',
    'Save to check existing ratings and prepare missing tasks on this device.':'保存后将核对已有实测，并在本机列出待测任务。',
    'Saving sends only this build to the private calculator and RaenonX.':'保存后只会将这只的评分配置发送给私有计算服务及 RaenonX。',
    'Export tasks':'导出任务',
    'Import results':'导入评分',
    'Files include this build only. Only import trusted rating files.':'文件仅含这只的配置。请只导入可信来源的评分文件。',
    'File does not match this build or has incomplete results.':'文件与当前配置不匹配，或实测结果不完整。',
    'Open Rate my Pokémon':'打开 RaenonX 评分页',
    'Main Skill MAX':'主技能满级',
    'Natural skill level':'自然技能等级'
  };
  Object.assign(uiText,language);
  const reasons={all:'No rating for the All specialty.',branch:'Evolution route on hold.',
    evolutions:'Select the actual number of evolutions in Edit.',nature:'Select the original nature in Edit.',
    ingredients:'Check all three ingredient slots.',skills:'Check all five Sub Skills in order.'};
  const statuses={running:'Measuring on RaenonX…',queued:'Queued for rating',
    login:'New measurements need a signed-in RaenonX calculator.',settings:'The calculator could not verify Site Settings.',
    file:'File does not match this build or has incomplete results.',save:'Could not save the result. Check storage and reload.',
    error:'Could not verify the result. Pending tasks are saved.'};
  const metrics={total:'Total Strength',skill:'Expected skill count',ingA:'Ingredient Count A',ingB:'Ingredient Count B'};
  const helpers=()=>BoxStore.live.pokemon;
  const match=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const target=(p,job)=>job.phase!=='P0'?'final':p.id===job.id?'max':'evolved';
  const states=new Map();
  const service=()=>window.DexRatingService;
  const jobFile='my-sleep-dex/rating-jobs/1', resultFile='my-sleep-dex/rating-results/1';
  function inspect(p){
    const plan=RatingPlan.plan(p);
    const tasks=plan.jobs.map(job=>{
      const record=Ratings.match(p,target(p,job));
      const local=p.ratings?.groups.find(g=>match(g.job,job));
      const scores=job.levels.map(level=>{
        const saved=local?.rows.find(row=>row.level===level);
        if(saved)return saved.pr;
        if(record?.id!==job.id)return;
        const row=RatingView.run(record,{level,metric:job.metric,fav:job.fav});
        if(row&&Number.isFinite(row.value)&&row.rank&&row.pool&&row.bestNature&&row.bestSkills?.length&&row.bestFoods?.length&&row.peak>0&&row.bestSkillLevel)return row.pr;
      });
      return {job,scores};
    });
    const scores=tasks.flatMap(t=>t.scores);
    const missing=tasks.filter(t=>t.scores.some(v=>v==null)).map(t=>t.job);
    return {...plan,tasks,missing,done:scores.filter(Number.isFinite).length,total:scores.length};
  }
  function editorNote(p){
    if(window.BoxRatingPanel&&(!service()||service().historyOnly))return '<p class="box-note ar-notice">Ratings update after saving.</p>';
    if(['deferred','excluded'].includes(RatingPlan.plan(p).status))return '';
    const hint=service()?.historyOnly?'The private preview checks this build against your saved results.':
      service()?'Saving sends only this build to the private calculator and RaenonX.':'Save to check existing ratings and prepare missing tasks on this device.';
    return '<p class="box-note ar-notice">'+hint+'</p>';
  }
  function panel(i){
    const p=helpers()[i];
    if(!p)return '';
    const {status,reason,tasks,done,total,missing}=inspect(p);
    const complete=total>0&&!missing.length;
    const state=states.get(i);
    const phase=state?.build===RatingResults.identity(p)?state.phase:null;
    const busy=phase==='queued'||phase==='running';
    const ready=status==='ready'&&!complete;
    const checkHistory=service()?.historyOnly;
    const action=checkHistory?'Check saved results':'Rate missing tasks';
    const message=complete?(phase==='reused'||!p.ratings?'Matched saved results':'All results available'):
      status!=='ready'?reasons[reason]||'Check this build before rating.':
      checkHistory&&phase==='running'?'Checking private results…':
      statuses[phase]||(service()?action:'No connected calculator. Missing results stay pending.');
    const row=({job,scores})=>{
      const sub=job.metric==='total'?'<span>'+(job.fav?'Favorite Berry':'Regular Berry')+'</span>':'';
      const levels=job.levels.map((lv,k)=>'<span>Lv. '+lv+' <b>PR '+(scores[k]??'—')+'</b></span>').join('');
      return '<li><img width="38" height="38" alt="" src="img/dex/'+job.id+'.webp"><div><strong>'+monName(job.id)+'</strong><span>'+metrics[job.metric]+'</span>'+sub+'</div><div>'+levels+'</div></li>';
    };
    const actions=ready&&!busy?'<div class="ar-files">'+
      (service()?'<button class="btn primary" type="button" data-ar-start="'+i+'">'+action+'</button>':'')+
      '<button class="btn" type="button" data-ar-export="'+i+'">Export tasks</button>'+
      '<label class="btn"><span>Import results</span><input type="file" accept=".json,application/json" aria-label="Import results" data-ar-file="'+i+'"></label></div>'+
      '<small>Files include this build only. Only import trusted rating files.</small>'+
      '<a class="textBtn" rel="noopener noreferrer" target="_blank" href="https://pks.raenonx.cc/en/rating">Open Rate my Pokémon</a>':'';
    if(window.BoxRatingPanel&&!service()){
      // A complete percentile is already on screen. Keep file tools separate.
      if(!ready)return '';
      const warning=['file','save'].includes(phase)?'<p role="status">'+message+'</p>':'';
      return '<details class="ar-panel" data-ar-panel="'+i+'"><summary><span>Rating files</span></summary>'+warning+actions+'</details>';
    }
    return '<details class="ar-panel" data-ar-panel="'+i+'" '+(!complete&&tasks.length?'open':'')+'>'+
      '<summary><span>Rating tasks</span><b>'+(total?done+' / '+total:'—')+'</b></summary>'+
      '<p role="status">'+message+'</p>'+
      (tasks.length?'<small>'+(tasks[0].job.mainSkillMode==='max'?'Main Skill MAX':'Natural skill level')+'</small><ul>'+tasks.map(row).join('')+'</ul>':'')+
      actions+'</details>';
  }
  function update(i,build,phase){
    if(!helpers()[i]||RatingResults.identity(helpers()[i])!==build){
      if(states.get(i)?.build===build)states.delete(i);
      return;
    }
    if(phase)states.set(i,{build,phase});else states.delete(i);
    const el=document.querySelector('dialog[open] [data-ar-panel="'+i+'"]');
    if(!el)return;
    const open=el.open;
    el.outerHTML=panel(i);
    const replacement=document.querySelector('[data-ar-panel="'+i+'"]');
    if(replacement)replacement.open=open;
    localize();
  }
  function request(p,jobs){
    const {stats,ratings,exp,...helper}=p;
    return {format:jobFile,helper,build:RatingResults.identity(p),jobs};
  }
  function save(i,build,reply,expected){
    const p=helpers()[i];
    if(!p||RatingResults.identity(p)!==build||reply?.format!==resultFile||reply?.build!==build||
      !Array.isArray(reply.groups)||!reply.groups.length||reply.groups.length>expected.length)throw Error('invalid');
    let next=p;
    const pending=inspect(p).missing;
    for(const {job,rows} of reply.groups){
      if(!expected.some(j=>match(j,job))||!pending.some(j=>match(j,job)))throw Error('invalid');
      next={...next,ratings:RatingResults.accept(next,job,rows)};
    }
    const pokemon=helpers().slice();
    pokemon[i]=next;
    try{
      BoxStore.replace({...BoxStore.live,date:BoxStore.today(),pokemon},{checkpoint:true});
    }catch{throw Error('save')}
    Ratings.refreshLive();
    if(!Box.isEditing()||document.querySelector('dialog[open] [data-ar-panel]'))Box.applied();
    const summary=document.querySelector('dialog[open] [data-rating-summary="'+i+'"]');
    if(summary)summary.innerHTML=window.BoxUI?.ratingDetail?.(i)||'';
    const report=document.querySelector('dialog[open] [data-ar-report="'+i+'"]');
    if(report&&!report.contains(document.activeElement)){
      report.innerHTML=Box.ratingHistory(i);
    }
  }
  let tail=Promise.resolve();
  function start(i){
    const p=helpers()[i],api=service();
    if(!p||!api)return;
    const build=RatingResults.identity(p),state=states.get(i);
    if(state?.build===build&&['running','queued'].includes(state.phase))return tail;
    const info=inspect(p);
    if(info.status!=='ready'||!info.missing.length)return;
    update(i,build,'queued');
    const run=async()=>{
      try{
        let reused=true;
        for(const job of info.missing){
          const current=helpers()[i];
          if(!current||RatingResults.identity(current)!==build)return update(i,build,null);
          if(!BoxStore.current)throw Error('save');
          if(!inspect(current).missing.some(j=>match(j,job)))continue;
          update(i,build,'running');
          const reply=await api.measure(request(current,[job]));
          if(!reply.reused)reused=false;
          save(i,build,reply,[job]);
        }
        update(i,build,reused?'reused':null);
      }catch(err){
        const phase=({RAENONX_LOGIN_REQUIRED:'login',UNVERIFIED_BASELINE:'settings',save:'save'})[err.code||err.message];
        update(i,build,phase||'error');
      }
    };
    tail=tail.then(run,run);
    return tail;
  }
  document.addEventListener('click',e=>{
    const el=e.target.closest('[data-ar-export],[data-ar-start]');
    if(!el)return;
    if(el.hasAttribute('data-ar-start'))return start(+el.dataset.arStart);
    const p=helpers()[+el.dataset.arExport],info=inspect(p);
    if(info.status!=='ready'||!info.missing.length)return;
    const a=document.createElement('a');
    a.download='rating-jobs.json';
    a.href=URL.createObjectURL(new Blob([JSON.stringify(request(p,info.missing))],{type:'application/json'}));
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  });
  document.addEventListener('change',async e=>{
    const el=e.target;
    if(!el.matches('[data-ar-file]')||!el.files?.length)return;
    const i=+el.dataset.arFile,p=helpers()[i],build=RatingResults.identity(p);
    try{
      const file=el.files[0];
      if(file.size>64000)throw Error('invalid');
      const reply=JSON.parse(await file.text());
      if(!el.isConnected||helpers()[i]!==p)return;
      save(i,build,reply,inspect(p).missing);
      update(i,build,null);
    }catch(err){update(i,build,err.message==='save'?'save':'file')}
  });
  return Object.freeze({panel,start,editorNote,inspect});
})();
