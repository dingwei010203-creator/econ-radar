/* No external scripts, analytics, fonts, or remote storage. */
'use strict';
const C=window.RadarCore,seed={resources:[],links:[]},$=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link=(url,title='打开原文 ↗')=>C.safeURL(url)?`<a href="${esc(C.safeURL(url))}" target="_blank" rel="noopener noreferrer">${esc(title)}</a>`:'';
function fresh(){return {version:1,jobs:[],events:[],consultations:[],hidden:[],keywords:'经济 金融 财政 计量 劳动 社会保障 公共管理 博士后'};}
let state=fresh(),tab='feed',query='',filter='',page=1,feed={items:[],runs:[]},sources=[],online=false,editing=null,dirtySources=false;
function mergeFeed(local){
  const pub=window.RADAR_PUBLIC_JOBS||{items:[],runs:[]};
  const seen=new Set(), publicURLs=new Set();
  const items=[];
  for(const x of pub.items||[]){
    // A single official announcement can contain several distinct jobs.
    const k=x.id||x.url;
    if(seen.has(k))continue;
    seen.add(k);
    if(x.url)publicURLs.add(x.url);
    items.push(x);
  }
  const localURLs=new Set();
  for(const x of local.items||[]){
    const k=x.id||x.url;
    if(seen.has(k)||(x.url&&(publicURLs.has(x.url)||localURLs.has(x.url))))continue;
    seen.add(k);
    if(x.url)localURLs.add(x.url);
    items.push(x);
  }
  return {...local,items,runs:local.runs||[]};
}
async function persist(next) {
  if(saving){toast('上一次保存尚未完成，请稍后重试。');return false;}
  if(!Vault.ready())return false;
  saving=true;
  try{
    const checked={version:1,...C.backup(JSON.stringify(next))};
    await Vault.write(checked);
    if(!Vault.ready())return false;
    state=checked;
    return true;
  }catch{
    alert('未保存。请检查浏览器存储空间，或在其他窗口修改后重新解锁。');
    return false;
  }finally{saving=false;}
}
let toastTimer;function toast(s){$('#toast').textContent=s;$('#toast').style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').style.display='none',4500);}
function download(name,text,type='application/json'){const a=document.createElement('a'),u=URL.createObjectURL(new Blob([text],{type}));a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
function exportBackup(){
  if(!Vault.ready()||saving)return;
  const data=Vault.read();
  if(data)download('econ-radar-'+C.today()+'.encrypted.json',data);
}
function switchTab(t){
  if(!['feed','conferences','resources'].includes(t)&&!Vault.ready())return requestUnlock(()=>switchTab(t));
  tab=t;query='';filter='';page=1;render();window.scrollTo(0,0);
}
const meta={overview:['我的日程','今天的安排、近期截止与下一步跟进。'],consultations:['咨询记录','保留交流原意，把需要跟进的事项加入日程。'],conferences:['会议信息','浏览会议与征稿，选择需要准备的机会。'],jobs:['我的投递','这里仅记录你自己的申请；每一次推进都有迹可循。'],feed:['招聘信息','重点关注社科院、高校、政策研究机构及公职招考。'],resources:['求职资料','公开求职指南与招聘入口。'],settings:['来源与备份','管理招聘来源，备份或迁移本机加密记录。']};
function toolbar(options,placeholder){return `<div class="toolbar"><input id="search" aria-label="搜索" placeholder="${placeholder}" value="${esc(query)}">${options?`<select id="filter" aria-label="筛选"><option value="">全部</option>${options.map(s=>`<option ${filter===s?'selected':''}>${esc(s)}</option>`).join('')}</select>`:''}</div>`;}
function matches(x){return !query||JSON.stringify(x).toLowerCase().includes(query.toLowerCase());}
function deadline(s){const d=C.days(s);return d===null?'<span class="muted">未确认</span>':`<span class="pill ${d<0?'red':d<=7?'warn':''}">${esc(s)}</span><span class="muted">${d<0?'已过 '+(-d)+' 天':d===0?'今天截止':'剩余 '+d+' 天'}</span>`;}
function jobs(){const rows=state.jobs.filter(j=>matches(j)&&(!filter||j.stage===filter)).sort((a,b)=>(a.deadline||'9999').localeCompare(b.deadline||'9999'));return toolbar(C.stages,'搜索学校、岗位、方向或备注…')+`<div class="toolbar"><button data-backup>导出加密备份</button><button data-import>导入 CSV / 备份</button><span class="muted">${rows.length} 条申请</span></div>`+(rows.length?`<div class="table-wrap"><table><thead><tr><th>学校 / 岗位</th><th>阶段</th><th>截止日期</th><th>材料与推荐信</th><th>下一步</th><th>操作</th></tr></thead><tbody>${rows.map(j=>`<tr><td><strong>${esc(j.school)}</strong><span class="muted">${esc([j.department,j.role].filter(Boolean).join(' · '))}</span><span class="pill ${j.verified?'':'warn'}">${j.verified?'已人工核实':'待核实'}</span> ${j.priority==='优先'?'<span class="pill">优先</span>':''}</td><td>${esc(j.stage)}</td><td>${deadline(j.deadline)}</td><td>${j.materials.length} / ${C.materials.length} 项材料<span class="muted">推荐信：${esc(j.referenceState)}</span></td><td>${j.followupAt?esc(j.followupAt):'<span class="muted">未设跟进日</span>'}<span class="muted">${esc(j.notes.slice(0,60))}</span></td><td><button data-edit="${esc(j.id)}">编辑 / 跟进</button></td></tr>`).join('')}</tbody></table></div>`:`<div class="panel empty"><strong>${state.jobs.length?'没有匹配的申请':'你的投递清单还是空的'}</strong>新建申请，或在招聘表中更新投递状态。</div>`);}
function resourcesView(){return `<div class="notice">仅列公开参考资料，招聘条件以最新公告为准。</div><div class="grid"><section class="panel"><h2>模板与求职经验</h2>${seed.resources.map(r=>`<div class="resource"><span>${esc(r.title)}<small class="muted"> · ${esc(r.group)}</small></span><a href="${esc(r.path)}" download>下载</a></div>`).join('')}</section><section class="panel links-list"><h2>原文入口</h2><p class="muted">职位以招聘机构实际发布情况为准。</p>${seed.links.map(x=>link(x.url,x.title||x.url)).join('')}</section></div>`;}
function settings(){return backupPanel() + (online?`<section class="panel"><div class="panel-head"><h2>招聘来源</h2><span class="pill">启动时 + 每 6 小时</span></div><p class="muted">仅在 START.cmd 运行且电脑联网时检查；关机后不会继续，也不补跑关机期间的检查。默认 3 个来源取自旧模板，能否读取以检查结果为准。最多同时启用 20 个来源。</p><div id="sources">${sources.length?sources.map(s=>`<div class="source-row"><input type="checkbox" aria-label="启用 ${esc(s.name)}" data-source="${esc(s.id)}" ${s.enabled?'checked':''} ${!online||feed.running?'disabled':''}><div><h3>${esc(s.name)}</h3><p>${link(s.url,s.url)}</p></div><button data-remove-source="${esc(s.id)}" ${!online||feed.running?'disabled':''}>移除</button></div>`).join(''):'<p class="muted">连接本地服务后显示来源配置。</p>'}</div><form id="source-form" class="source-add"><input name="name" placeholder="学校 / 来源名称" required aria-label="来源名称"><input name="url" type="url" placeholder="学校、政府或 AEA 招聘列表网址" required aria-label="来源网址"><button ${!online||feed.running?'disabled':''}>添加来源</button></form><div class="card-actions"><button id="save-sources" ${!online||feed.running?'disabled':''}>保存来源设置</button><span class="muted">${dirtySources?'有未保存的修改':'支持 edu.cn、gov.cn、aeaweb.org；请添加招聘列表页。'}</span></div></section>`:'') + `<section class="panel"><h2>我的关键词</h2><p class="muted">用空格分隔。用于招聘线索页的“匹配我的关键词”，不会把其他标题永久删除。</p><div class="toolbar"><input id="keywords" aria-label="研究方向关键词" value="${esc(state.keywords)}"><button id="save-keywords">保存关键词</button></div></section>`;} 
function render(){
  const onDesk=tab==='feed';
  $('#desk').hidden=!onDesk;
  $('#aux').hidden=onDesk;
  $('#more').open=false;
  document.querySelectorAll('[data-tab]').forEach(e=>e.classList.toggle('active',e.dataset.tab===tab));
  $('#lockText').textContent=Vault.ready()?'立即锁定':hasVault()?'解锁记录':'启用私密记录';
  $('#privacy').textContent=Vault.ready()?'仅本机加密保存 · 10 分钟无操作自动锁定':'招聘信息公开 · 个人记录需用本机密码解锁';
  if(onDesk){$('#main-content').replaceChildren();renderDesk();return;}
  const [title,sub]=meta[tab];$('#page-title').textContent=title;$('#page-subtitle').textContent=sub;
  $('#main-content').innerHTML=({overview,consultations,conferences,jobs,resources:resourcesView,settings})[tab]();
  bind();
}
function bind(){
 $('#search')?.addEventListener('input',e=>{const pos=e.target.selectionStart;query=e.target.value;page=1;render();$('#search').focus();$('#search').setSelectionRange(pos,pos);});
 $('#filter')?.addEventListener('change',e=>{filter=e.target.value;page=1;render();});
 $('#prev')?.addEventListener('click',()=>{page--;render();});$('#next')?.addEventListener('click',()=>{page++;render();});
 $('#csv-template')?.addEventListener('click',()=>download('求职导入模板.csv',C.csv([['学校','学院','岗位','城市','研究方向','招聘链接','截止日期','阶段','投递日期','面试日期','跟进日期','备注']]),'text/csv;charset=utf-8'));
 $('#unhide')?.addEventListener('click',async()=>{if(await persist({...state,hidden:[]})){toast('已恢复全部线索');render();}});
 $('#save-keywords')?.addEventListener('click',async()=>{if(await persist({...state,keywords:$('#keywords').value.trim()}))toast('关键词已保存');});
 $('#scan')?.addEventListener('click',async()=>{try{await api('/api/scan',{method:'POST',body:'{}'});feed.running=true;render();poll();}catch(e){toast('检查失败：'+e.message);}});
 $('#source-form')?.addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.target),url=C.safeURL(f.get('url'));if(!url)return toast('请输入有效网址');if(sources.some(x=>x.url===url))return toast('该来源已经存在');sources.push({id:C.id(),name:f.get('name').trim(),url,enabled:true});dirtySources=true;render();});
 document.querySelectorAll('[data-source]').forEach(e=>e.addEventListener('change',()=>{sources.find(s=>s.id===e.dataset.source).enabled=e.checked;dirtySources=true;}));
 $('#save-sources')?.addEventListener('click',async()=>{try{await api('/api/sources',{method:'POST',body:JSON.stringify(sources)});dirtySources=false;toast('来源设置已保存；下次检查生效');render();}catch(e){toast('保存失败：'+e.message);}});
}
function openEditor(job){if(!Vault.ready())return requestUnlock(()=>openEditor(job));editing=job?structuredClone(job):C.newJob({submission:"not_applied"});const f=$('#job-form');f.reset();for(const el of f.elements){if(el.name&&el.name!=='material'){if(el.type==='checkbox')el.checked=editing[el.name]===true;else el.value=editing[el.name]??'';}}
 f.querySelectorAll('[name="material"]').forEach(e=>e.checked=editing.materials.includes(e.value));$('#editor-title').textContent=state.jobs.some(j=>j.id===editing.id)?'编辑申请':'新建申请';$('#delete-job').hidden=!state.jobs.some(j=>j.id===editing.id);$('#form-error').textContent='';$('#job-history').innerHTML='<strong>来源：</strong>'+esc(editing.source)+(editing.history.length?'<br><strong>进度记录：</strong><br>'+editing.history.slice(-8).map(x=>esc(x.at.slice(0,10)+' · '+x.text)).join('<br>'):'');$('#editor').showModal();}
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.tab)switchTab(d.tab);if(d.go)switchTab(d.go);if('close'in d)b.closest('dialog').close();if('backup'in d)exportBackup();if('import'in d)$('#import-file').click();
 if(d.edit)openEditor(state.jobs.find(j=>j.id===d.edit));
 if(d.removeSource){sources=sources.filter(x=>x.id!==d.removeSource);dirtySources=true;render();}
});
$('#add-job').onclick=()=>requestUnlock(()=>openEditor());
$('#stage-options').innerHTML=C.stages.map(s=>`<option>${s}</option>`).join('');$('#material-options').innerHTML=C.materials.map(m=>`<label><input name="material" type="checkbox" value="${esc(m)}">${esc(m)}</label>`).join('');
$('#job-form').addEventListener('submit',async e=>{e.preventDefault();try{const f=new FormData(e.target),x={...editing,...Object.fromEntries(f),materials:f.getAll('material'),verified:f.has('verified')};adjustSubmission(x,editing);const j=C.validateJob(x);const old=state.jobs.find(r=>r.id===j.id);j.history=[...j.history,{at:new Date().toISOString(),text:old?(old.stage===j.stage?'更新申请信息':old.stage+' → '+j.stage):'建立申请'}];const jobs=old?state.jobs.map(r=>r.id===j.id?j:r):[...state.jobs,j];if(await persist({...state,jobs})){$('#editor').close();toast('申请已保存');render();}}catch(err){$('#form-error').textContent=err.message;}});
$('#delete-job').onclick=async()=>{if(confirm('删除这条申请？建议先导出备份。')){if(await persist({...state,jobs:state.jobs.filter(j=>j.id!==editing.id)})){$('#editor').close();render();toast('申请已删除');}}};
async function api(url,options={}){const res=await fetch(url,{cache:'no-store',...options,headers:{'Content-Type':'application/json',...options.headers}});const body=await res.json();if(!res.ok)throw Error(body.error||'服务不可用');return body;}
let polling=false;async function poll(){if(polling||location.protocol==='file:')return;polling=true;try{const wasRunning=feed.running;feed=mergeFeed(await api('/api/feed'));online=true;if(['feed','overview'].includes(tab)||(tab==='settings'&&wasRunning!==feed.running))render();if(feed.running)setTimeout(()=>{polling=false;poll();},2000);else polling=false;}catch(e){online=false;polling=false;if(['feed'].includes(tab))render();}}
let conferenceList=[];
let scheduleRange='week',plannerKind='events',plannerEditing=null;
function mergePlanner(a=[],b=[]){return [...new Map([...a,...b].map(x=>[x.id,x])).values()];}
function agenda(){return [...C.tasks(state.jobs,C.today(),Infinity).map(t=>({...t,title:t.school,label:t.label,kind:'job'})),...(state.events||[]).filter(x=>!x.done).map(x=>({...x,label:x.category||'日程',days:C.days(x.date),kind:'event'})),...(state.consultations||[]).filter(x=>x.followupAt).map(x=>({id:x.id,title:x.person,date:x.followupAt,label:x.nextAction||'咨询后续跟进',days:C.days(x.followupAt),kind:'consultation'}))].sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'').localeCompare(b.time||''));}
function agendaRow(item, actions, showStatus = false) {
  const {date, time, title, label, days} = item;
  const status = days < 0 ? `逾期 ${-days} 天` : days === 0 ? "今天" : `${days} 天后`;
  return `<li class="agenda-row">
    <div class="agenda-date">${date ? `<time datetime="${esc(date)}">${esc(date)}</time>` : "日期未填"}${time ? `<time class="agenda-time" datetime="${esc(time)}">${esc(time)}</time>` : ""}</div>
    <div class="agenda-item"><strong>${esc(title)}</strong>${label ? `<span>${esc(label)}</span>` : ""}</div>
    ${showStatus ? `<span class="agenda-status pill ${days < 0 ? "red" : days === 0 ? "warn" : ""}">${status}</span>` : ""}
    <div class="agenda-actions">${actions}</div>
  </li>`;
}

function pendingAgendaRow(item) {
  const id = esc(item.id);
  const kind = item.kind === "event" ? "events" : "consultations";
  const view = item.kind === "job" ? `data-edit="${id}"` : `data-plan-edit="${id}" data-kind="${kind}"`;
  const complete = item.kind === "event" ? `<button class="subtle" data-plan-done="${id}">完成</button>` : "";
  return agendaRow(item, `<button ${view}>查看</button>${complete}`, true);
}

function overview() {
  const all = agenda();
  const upcoming = all.filter(item => item.days >= 0);
  const overdue = all.filter(item => item.days < 0);
  const rangeDays = {today: 0, week: 7, month: 30, all: Infinity};
  const visible = upcoming.filter(item => item.days <= rangeDays[scheduleRange]);
  const completed = state.events.filter(item => item.done).sort((a, b) => b.date.localeCompare(a.date));
  const calls = conferenceList.filter(item => C.validDate(item.deadline) && C.days(item.deadline) >= 0 && item.status !== "closed")
    .sort((a, b) => a.deadline.localeCompare(b.deadline)).slice(0, 4);
  const recentConsultations = [...state.consultations].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  const activeJobs = state.jobs.filter(item => !["已结束", "已获 Offer"].includes(item.stage)).length;
  const ranges = [["today", "今天"], ["week", "未来七天"], ["month", "未来三十天"], ["all", "全部待办"]];
  return `<div class="agenda">
    <div class="agenda-summary">
      <span>今天 <strong>${upcoming.filter(item => item.days === 0).length}</strong></span>
      <span>未来七天 <strong>${upcoming.filter(item => item.days <= 7).length}</strong></span>
      <span>已逾期 <strong>${overdue.length}</strong></span>
      <span>进行中申请 <strong>${activeJobs}</strong></span>
    </div>
    <div class="agenda-toolbar">
      <div class="agenda-controls" role="group" aria-label="日程范围">
        ${ranges.map(([range, label]) => `<button data-range="${range}" aria-pressed="${range === scheduleRange}"${range === scheduleRange ? ' class="primary"' : ""}>${label}</button>`).join("")}
      </div>
      <div class="agenda-controls">
        <button class="primary" data-plan-new="events">＋ 新建日程</button>
        <button data-plan-new="consultations">＋ 记一次咨询</button>
      </div>
    </div>
    <section class="agenda-section" aria-labelledby="agenda-upcoming">
      <h2 id="agenda-upcoming">待办日程 <small>${visible.length} 项</small></h2>
      ${visible.length ? `<ul class="agenda-list" role="list">${visible.map(pendingAgendaRow).join("")}</ul>` : '<p class="agenda-empty">这段时间暂无待办日程。</p>'}
    </section>
    ${scheduleRange !== "today" && overdue.length ? `<section class="agenda-section" aria-labelledby="agenda-overdue">
      <h2 id="agenda-overdue">逾期未处理 <small>${overdue.length} 项</small></h2>
      <ul class="agenda-list" role="list">${overdue.map(pendingAgendaRow).join("")}</ul>
    </section>` : ""}
    <details class="agenda-section">
      <summary>已完成的日程 <small>${completed.length} 项</small></summary>
      ${completed.length ? `<ul class="agenda-list" role="list">${completed.map(item => agendaRow({...item, label: item.category},
        `<button data-plan-edit="${esc(item.id)}" data-kind="events">编辑</button><button data-plan-done="${esc(item.id)}">恢复</button>`)).join("")}</ul>` : '<p class="agenda-empty">暂无已完成的日程。</p>'}
    </details>
    <details class="agenda-section">
      <summary>近期征稿</summary>
      ${calls.length ? `<ul class="agenda-list" role="list">${calls.map(item => agendaRow({title: item.title, date: item.deadline, label: "投稿截止"},
        `<button data-conference-plan="${esc(item.id)}">加入日程</button>`)).join("")}</ul>` : '<p class="agenda-empty">暂无仍开放的征稿记录。</p>'}
      <button class="subtle agenda-more" data-go="conferences">全部会议与征稿</button>
    </details>
    <details class="agenda-section">
      <summary>最近咨询</summary>
      ${recentConsultations.length ? `<ul class="agenda-list" role="list">${recentConsultations.map(item => agendaRow({...item, title: item.person, label: item.topic || item.institution},
        `<button data-plan-edit="${esc(item.id)}" data-kind="consultations">查看记录</button>`)).join("")}</ul>` : '<p class="agenda-empty">暂无咨询记录。</p>'}
      <button class="subtle agenda-more" data-go="consultations">全部咨询记录</button>
    </details>
  </div>`;
}
function consultations(){const rows=(state.consultations||[]).filter(matches).sort((a,b)=>b.date.localeCompare(a.date));return `<div class="toolbar"><button class="primary" data-plan-new="consultations">＋ 新建咨询记录</button></div>`+toolbar(null,'搜索咨询对象、单位、主题或原始记录…')+`<div class="cards">${rows.map(x=>`<article class="card"><div class="panel-head"><h3>${esc(x.person)}</h3><span class="pill">${esc(x.date||'日期未填')}</span></div><p class="muted">${esc(x.institution)}</p><h3>${esc(x.topic)}</h3><p class="record-text">${esc(x.notes)}</p>${x.nextAction?`<p><strong>下一步：</strong>${esc(x.nextAction)}</p>`:''}${x.followupAt?`<p class="muted">跟进日期 ${esc(x.followupAt)}</p>`:''}<button data-plan-edit="${esc(x.id)}" data-kind="consultations">编辑 / 跟进</button></article>`).join('')}</div>${rows.length?'':'<div class="panel empty"><strong>把一次有用的交流记下来</strong>记录咨询对象、日期和原始要点；需要跟进时填写下一步与跟进日期。</div>'}`;}
function conferences(){const rows=conferenceList.filter(matches).filter(x=>!filter||(filter==='仍可投稿'?C.validDate(x.deadline)&&C.days(x.deadline)>=0&&x.status!=='closed':filter==='重点关注'?x.priority==='core':C.validDate(x.deadline)&&C.days(x.deadline)<0||x.status==='closed')).sort((a,b)=>(a.deadline||'9999').localeCompare(b.deadline||'9999'));return `<div class="notice">会议信息沿用已有快照；加入日程前请核对原通知的日期和要求。<a href="conferences.html">打开完整会议页 ↗</a></div>`+toolbar(['仍可投稿','重点关注','历史记录'],'搜索会议、机构、主题或期刊…')+`<div class="cards">${rows.map(x=>`<article class="card"><span class="pill ${C.days(x.deadline)<0?'':'warn'}">${esc(x.deadline||'截止待确认')}</span><h3>${esc(x.title)}</h3><p>${esc(x.location)} · ${esc(x.meetingDates)}</p><p class="muted">${esc(x.relationship)}</p><p>${esc(x.journals.join(' · ')||'未列明期刊支持')}</p><p class="muted">${esc(x.deadlineNote)}</p><div class="card-actions">${link(x.noticeUrl,'查看通知 ↗')}<button data-conference-plan="${esc(x.id)}">加入日程</button></div></article>`).join('')}</div>${rows.length?'':'<div class="panel empty">没有匹配的会议</div>'}`;}
function plannerOpen(kind,item={}){if(!Vault.ready())return;plannerKind=kind;plannerEditing={id:C.id(),...item};const event=kind==='events',fields=event?[['title','日程名称 *','text'],['date','日期 *','date'],['time','时间','time'],['category','类别','category'],['jobId','关联申请','job'],['notes','备注与准备事项','textarea']]:[['person','咨询对象 *','text'],['date','咨询日期','date'],['institution','单位 / 机构','text'],['topic','交流主题','text'],['jobId','关联申请','job'],['notes','原始要点 / 交流记录','textarea'],['nextAction','下一步','text'],['followupAt','跟进日期','date']];$('#planner-title').textContent=event?'日程安排':'咨询记录';$('#planner-fields').innerHTML=fields.map(([k,l,t])=>`<label class="${t==='textarea'?'wide':''}">${l}${t==='textarea'?`<textarea name="${k}" rows="5">${esc(item[k])}</textarea>`:t==='job'?`<select name="${k}"><option value="">不关联</option>${state.jobs.map(j=>`<option value="${esc(j.id)}" ${j.id===item[k]?'selected':''}>${esc(j.school+' · '+j.role)}</option>`).join('')}</select>`:t==='category'?`<select name="${k}">${['求职','会议投稿','参会','研究','咨询','其他'].map(v=>`<option ${v===item[k]?'selected':''}>${v}</option>`).join('')}</select>`:`<input name="${k}" type="${t}" value="${esc(item[k])}" ${k==='title'||k==='person'||event&&k==='date'?'required':''} maxlength="20000">`}</label>`).join('');$('#planner-delete').hidden=!(state[kind]||[]).some(x=>x.id===item.id);$('#planner-error').textContent='';$('#planner-editor').showModal();}
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;if(d.range){scheduleRange=d.range;render();}if(d.planNew)plannerOpen(d.planNew);if(d.planEdit)plannerOpen(d.kind,(state[d.kind]||[]).find(x=>x.id===d.planEdit));if(d.planDone){if(await persist({...state,events:(state.events||[]).map(x=>x.id===d.planDone?{...x,done:!x.done}:x)}))render();}if(d.conferencePlan){if(!Vault.ready())return requestUnlock(()=>document.querySelector('[data-conference-plan="'+CSS.escape(d.conferencePlan)+'"]')?.click());const x=conferenceList.find(x=>x.id===d.conferencePlan);const old=(state.events||[]).find(y=>y.conferenceId===x.id);plannerOpen('events',old||{title:x.title+' · 投稿准备',date:x.deadline||'',category:'会议投稿',conferenceId:x.id,notes:[x.material,x.deadlineNote,x.noticeUrl].filter(Boolean).join('\n')});}});
$('#planner-form').addEventListener('submit',async e=>{e.preventDefault();try{const item=C.plannerRows([{...plannerEditing,...Object.fromEntries(new FormData(e.target))}],plannerKind)[0];const next={...state,[plannerKind]:mergePlanner(state[plannerKind], [item])};if(await persist(next)){$('#planner-editor').close();render();toast('记录已保存');}}catch(err){$('#planner-error').textContent=err.message;}});
$('#planner-delete').onclick=async()=>{if(confirm('删除这条记录？')){if(await persist({...state,[plannerKind]:(state[plannerKind]||[]).filter(x=>x.id!==plannerEditing.id)})){$('#planner-editor').close();render();}}};
