// Candy is shared. Friendship, its thresholds and sleeping profile belong to a form.
window.BoxFriendship=(()=>{
 'use strict';
 const t=(zh,en)=>lang==='zh'?zh:en;
 const name=id=>bookText(lang==='zh'&&window.BoxNames?.mon(id)||monName(id));
 const candyName=id=>name(id)+t('的糖果',' Candy');
 const levelLabel=()=>t('友情等级','Friendship Level');
 const rankName=rank=>({
   all:t('全部','All'),none:t('未获得','No badge'),bronze:t('铜徽章','Bronze'),
   silver:t('银徽章','Silver'),gold:t('金徽章','Gold')
 })[rank];
 const unavailable=()=>t('这只宝可梦没有友情徽章','No Befriending Badges');
 const shown=value=>value==null?'—':fmt(value);
 const editIcon='<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4"/></svg>';
 const art=(key,cl,size,alt='',dir='friendship')=>
   `<img class="${cl}" width="${size}" height="${size}" src="img/${dir}/${key}.webp" alt="${alt}" decoding="async" loading="lazy">`;
 const medal=(rank,size)=>art(rank||'friendship','fc-medal',size);
 function portrait(id,rank){
   const eligible=!!FriendBadges.thresholds[id];
   const label=name(id)+(eligible?t(' · 个人头像预览',' · Profile icon preview'):'');
   return `<span class="fc-portrait" data-rank="${rank||'none'}">
     ${art(id,'fc-face',54,label,eligible?'friendship':'dex')}${eligible?medal(rank,rank?34:20):''}
   </span>`;
 }
 function progress(id,value){
   const levels=FriendBadges.thresholds[id];
   if(!levels)return `<span class="fc-na">${unavailable()}</span>`;
   return `<span class="fc-steps">${levels.map((goal,j)=>{
     const rank=FriendBadges.ranks[j],start=levels[j-1]||0;
     const earned=value>=goal;
     const pct=Math.max(0,Math.min(100,100*((value??0)-start)/(goal-start)));
     const label=rankName(rank)+' · Lv. '+goal+(earned?t(' · 已获得',' · Earned'):'');
     return `<span class="fc-step${earned?' fc-earned':''}" title="${label}" style="--fc-progress:${pct}%">
        <span>${medal(rank,28)}Lv. ${goal}${earned?icon('check',13):''}</span>
     </span>`;
   }).join('')}</span>`;
 }
 function species(id,i){
   const value=BoxStore.live.friendship[id],rank=FriendBadges.rank(id,value);
   const levels=FriendBadges.thresholds[id];
   const status=levels?[rankName(rank||'none'),...levels.map((n,j)=>rankName(FriendBadges.ranks[j])+' Lv. '+n)].join(' · '):unavailable();
   return `<button type="button" class="fc-species" data-box="family" data-i="${i}" data-id="${id}" aria-haspopup="dialog"
      aria-label="${name(id)} · ${levelLabel()} ${shown(value)} · ${status}">
     ${portrait(id,rank)}
     <span class="fc-stats"><span class="fc-top"><b>${name(id)}</b><strong>Lv. ${shown(value)}</strong>${icon('down',15)}</span>${progress(id,value)}</span>
   </button>`;
 }
 function view(filter='all'){
   const {friendship}=BoxStore.live;
   // Keep rewards browsable in an empty or partial Box. Unknown values stay
   // blank, and only an explicit save can create a new inventory row.
   const rows=BoxStore.candyRows().map((row,i)=>{
     const hits=row.family.filter(id=>matches(names[id],window.BoxNames?.mon(id),window.BoxNames?.searchAlias?.(id)));
     return {row,i,hits};
   }).filter(({hits})=>hits.length)
     .sort((a,b)=>(b.row.count??-1)-(a.row.count??-1));
   // Counts are mutually exclusive: the highest badge held by each form.
   const counts={all:0,none:0,bronze:0,silver:0,gold:0};
   const groups=[];
   for(const {row,i,hits} of rows){
     // Keep family context, with the searched form first even for Eevee.
     const ordered=hits.length===row.family.length?hits:[...hits,...row.family.filter(id=>!hits.includes(id))];
     const ids=ordered.filter(id=>{
       const rank=FriendBadges.rank(id,friendship[id])||'none';
       counts.all++;counts[rank]++;
       return filter==='all'||filter===rank;
     });
     if(!ids.length)continue;
     const first=row.family[0];
     groups.push(`<section class="fc-family">
       <button type="button" class="fc-heading" data-box="family" data-i="${i}" data-id="${ids[0]}" aria-haspopup="dialog">
         ${Visual.candy(first,28)}<b>${candyName(first)}</b><strong>${shown(row.count)}</strong>${editIcon}
       </button>${ids.map(id=>species(id,i)).join('')}
     </section>`);
   }
   const tabs=Object.entries(counts).map(([rank,n])=>`<button type="button" data-box="friend-filter" data-i="${rank}"
     aria-pressed="${filter===rank}" aria-label="${rankName(rank)} · ${n}">
     <span>${rank==='all'?'':medal(rank==='none'?null:rank,rank==='none'?18:29)}${n}</span>${rankName(rank)}
   </button>`).join('');
   const count=groups.length+' '+t('种糖果',groups.length===1?'kind of Candy':'kinds of Candy');
   return `<div class="fc-board">
     <div class="fc-filter" role="group" aria-label="${t('友情徽章','Befriending Badges')}">${tabs}</div>
     <div class="fc-caption"><span>${count}</span><span>${icon('check',15)}${t('已获得','Earned')}</span></div>
     ${groups.length?`<div class="fc-list">${groups.join('')}</div>`:
       `<div class="fc-empty">${t('没有符合条件的宝可梦','No matching Pokémon')}
          <button type="button" data-box="friend-reset">${t('显示全部','Show all')}</button></div>`}
   </div>`;
 }

 // Preview each tier without committing the family inventory or replacing
 // the focused input while the user types.
 function rewards(id,value){
   const levels=FriendBadges.thresholds[id];
   if(!levels)return `<div class="fc-na">${unavailable()}</div>`;
   const next=levels.findIndex(goal=>value==null||value<goal);
   const gap=levels[next]-value;
   const message=value==null?t('输入友情等级查看进度','Enter a Friendship Level to see progress'):
     next<0?t('所有徽章均已获得','All badges earned'):
       t('距'+rankName(FriendBadges.ranks[next])+'还差 '+gap+' 级',
       gap+' level'+(gap===1?'':'s')+' to '+rankName(FriendBadges.ranks[next]));
   return `<div class="fc-rewards">${levels.map((goal,j)=>{
     const rank=FriendBadges.ranks[j],earned=value>=goal;
     return `<div data-rank="${rank}" class="fc-reward${earned?' fc-earned':''}">
       <b>${rankName(rank)}</b>
       <span class="fc-prize">${j?art(id,'fc-face',58,name(id)+t(' · 个人头像预览',' · Profile icon preview')):''}${medal(rank,j?37:72)}</span>
       <span class="fc-goal">${earned?icon('check',14):''}Lv. ${goal}</span>
     </div>`;
   }).join('')}</div>
   <div class="fc-status">${message}</div>
   <div class="fc-help">${t('银徽章开放个人头像，金徽章为头像加上限定边框。','The Silver Badge unlocks a profile icon. The Gold Badge adds an exclusive frame.')}</div>`;
 }
 const field=(key,value,label,max)=>`<input type="number" name="${key}" aria-label="${label}" inputmode="numeric" min="0" max="${max}" value="${value??''}" placeholder="—">`;
 function open(i,selected){
   const row=BoxStore.candyRows()[i];
   if(!row)return;
   const id=row.family.includes(selected)?selected:row.family[0];
   // Start with the requested form, even near the end of a large family.
   const members=[id,...row.family.filter(k=>k!==id)];
   const body=members.map(k=>{
     const current=k===id,value=BoxStore.live.friendship[k],rank=FriendBadges.rank(k,value);
     return `<div class="fc-member" data-id="${k}">
       <div class="fc-entry"><button type="button" data-box="friend-rewards" aria-label="${name(k)}" aria-expanded="${current}" aria-controls="fc-rewards-${k}">
         ${portrait(k,rank)}<b>${name(k)}</b>${icon('down',17)}
       </button><label>Lv. ${field('friend-'+k,value,name(k)+' · '+levelLabel(),1e6)}</label></div>
       <div class="fc-preview" id="fc-rewards-${k}" aria-live="polite" ${current?'':'hidden'}>${current?rewards(k,value):''}</div>
     </div>`;
   }).join('');
   show(candyName(row.family[0]),`<form id="family-form" class="fc-form">
      <label class="fc-owned">${t('持有数量','Owned')}${field('candies',row.count,t('持有数量','Owned'),1e7)}</label>
      <h3>${levelLabel()}</h3>${body}
      <div class="form-actions"><button type="button" class="btn primary" data-box="save-family" data-i="${i}">${icon('check',17)}${t('保存修改','Save changes')}</button></div>
   </form>`,Visual.candy(row.family[0],33));
 }
 function update(input,toggle=false){
   const member=input.closest('.fc-member');
   const panel=member.querySelector('.fc-preview'),trigger=member.querySelector('button');
   const id=member.dataset.id;
   const value=input.value===''?null:input.valueAsNumber;
   if(!input.validity.valid)return;
   const rank=FriendBadges.rank(id,value);
   const avatar=trigger.querySelector('.fc-portrait');
   if(avatar.dataset.rank!==(rank||'none'))avatar.outerHTML=portrait(id,rank);
   if(toggle||panel.hidden){
     panel.hidden=!panel.hidden;
     trigger.setAttribute('aria-expanded',String(!panel.hidden));
   }
   if(!panel.hidden)panel.innerHTML=rewards(id,value);
 }
 return Object.freeze({view,open,update});
})();
