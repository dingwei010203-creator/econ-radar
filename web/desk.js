'use strict';
const icons={
  cap:'M2 9 12 4l10 5-10 5z M6 11v6q6 4 12 0v-6 M22 9v7',
  check:'M22 12a10 10 0 1 1-4-8 M8 11l4 4 9-10',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 6v6l4 2',
  lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
  plus:'M5 12h14 M12 5v14',x:'M6 6l12 12 M6 18 18 6',
  link:'M10 13.5a4 4 0 0 0 6 .4l4-4a4.3 4.3 0 0 0-6-6l-2 2 M14 10.5a4 4 0 0 0-6-.4l-4 4a4.3 4.3 0 0 0 6 6l2-2',
  down:'M6 9l6 6 6-6',filter:'M3 6h18 M3 12h12 M3 18h6',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M15 15l6 6',
  pen:'M14 5l5 5 M4 16 17 3q1-1 2 0l2 2q1 1 0 2L8 20l-5 1z',
  date:'M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4'
};
function icon(id,size=16){
  return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[id]+'"/></svg>';
}
for(const item of document.querySelectorAll('[data-icon]')){
  item.innerHTML=icon(item.dataset.icon,item.closest('.overview,.brand')?22:16);
}
let saving=false, afterUnlock=null, restoreRaw=null, importRaw=null, ticket=0;
let activity=Date.now(), hiddenAt=0, publicError=false, currentRows=[];
const hasVault=()=>{try{return Vault.read()!==null;}catch{return false;}};
const oldExists=()=>{try{return Vault.old()!==null;}catch{return false;}};
function clearGate(){
  $('#unlock').reset(); $('#gateError').textContent='';
  afterUnlock=restoreRaw=importRaw=null;
}
function lock(message=''){
  ticket++; Vault.lock(); clearGate();
  document.querySelectorAll('dialog[open]').forEach(d=>d.close());
  $('#job-form').reset();
  $('#job-form').querySelectorAll('input[type=hidden]').forEach(el=>el.value=''); $('#planner-fields').replaceChildren();
  for(const id of ['job-history','form-error','planner-error','detail','toast','main-content'])$('#'+id).replaceChildren();
  editing=plannerEditing=null; state=fresh(); currentRows=[];
  $('#q').value=''; $('#range').value='verified'; $('#status').value='all';
  tab='feed';query=filter='';render();if(message)toast(message);
}
function requestUnlock(callback=()=>{},restore=null,combine=null){
  if(Vault.ready()&&!combine)return callback();
  try{Vault.read();}catch{return alert('浏览器禁止本地存储，个人记录功能已暂停。');}
  if(!window.isSecureContext||!crypto.subtle)return alert('请使用 HTTPS 打开工作台。');
  const creating=!hasVault()&&!restore;
  clearGate(); afterUnlock=callback;restoreRaw=restore;importRaw=combine;
  $('#gateTitle').textContent=creating?'设置本机密码':restore||combine?'解密备份':'解锁个人记录';
  $('#gateInfo').textContent=creating?'请使用至少 12 位的独立密码。记录只加密保存在此浏览器，不上传、不自动同步。密码无法找回，清理浏览器或换设备前请导出加密备份。':restore||combine?'请输入生成这份备份时使用的密码。备份只在本机解密。':'使用此浏览器上的独立密码。10 分钟无操作或切到后台超过 1 分钟会自动锁定。';
  $('#legacyInfo').hidden=!oldExists()||!!combine;
  $('#confirmLine').hidden=!creating;$('#confirmPass').required=creating;
  $('#enter').textContent=creating?'启用并继续':restore?'恢复备份':combine?'合并备份':'解锁';
  $('#restore').hidden=!creating;
  $('#gate').showModal(); $('#pass').focus();
}
$('#gate').addEventListener('close',clearGate);
$('#gate').addEventListener('cancel',()=>{if($('#enter').disabled)lock();});
$('#lock').onclick=()=>Vault.ready()?lock():requestUnlock();
$('#create').onclick=()=>requestUnlock(()=>openEditor());
$('#restore').onclick=()=>$('#restoreFile').click();
$('#restoreFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file||!$('#gate').open)return;
  try{
    if(file.size>24*1024*1024)throw Error();
    const raw=await file.text();
    if(JSON.parse(raw)?.format!==Vault.name)throw Error();
    if($('#gate').open)requestUnlock(afterUnlock,raw);
  }catch{$('#gateError').textContent='请选择有效的加密备份。';}
};
$('#unlock').onsubmit=async e=>{
  e.preventDefault();
  const pass=$('#pass').value, mine=ticket;
  if(!$('#confirmLine').hidden && (pass.trim().length<12||pass!==$('#confirmPass').value)){
    $('#gateError').textContent='请确认两次输入一致，且密码至少 12 位。';return;
  }
  const callback=afterUnlock||(()=>{});
  const controls=$('#unlock').querySelectorAll('button,input');
  controls.forEach(b=>b.disabled=true);
  $('#gateError').textContent='';
  try{
    if(importRaw){
      const data=await Vault.recover(importRaw,pass);
      if(mine!==ticket||!Vault.ready())return;
      $('#gate').close();await mergeData(data);return;
    }
    const data=await Vault.unlock(pass,fresh(),restoreRaw);
    if(mine!==ticket){Vault.lock();return;}
    state=data;activity=Date.now();$('#gate').close();render();callback();
  }catch{
    $('#gateError').textContent='无法解锁。请核对密码、备份和浏览器存储设置。';
    $('#pass').value='';
  }finally{controls.forEach(b=>b.disabled=false);}
};
for(const event of ['pointerdown','keydown','input','scroll'])document.addEventListener(event,()=>{
  if(Vault.ready()&&Date.now()-activity>=600000)lock();
  activity=Date.now();
},{passive:true,capture:true});
window.addEventListener('pagehide',()=>lock());
window.addEventListener('storage',e=>{if(e.key===Vault.name||e.key===null)lock('本机数据已变更，请重新解锁。');});
function expire(){
  if(Vault.ready()&&(Date.now()-activity>=600000||(hiddenAt&&Date.now()-hiddenAt>=60000)))lock();
}
setInterval(expire,5000);
document.addEventListener('visibilitychange',()=>{
  expire();hiddenAt=document.hidden?Date.now():0;
});
function backupPanel(){
  return `<section class="panel"><h2>本机加密记录</h2>
    <p>申请、日程、咨询与备注使用本机密码加密。更换设备或清理网站数据前，请保存加密备份并单独保管密码。</p>
    <div class="toolbar"><button data-backup class="primary">导出加密备份</button><button data-import>导入备份 / CSV</button><button id="csv-template">下载空白模板</button>
    <button id="unhide">恢复隐藏的线索（${state.hidden.length}）</button></div>
    ${oldExists()?'<div class="notice">此浏览器还有旧版未加密数据。请在确认后合并并清除旧副本。<button id="migrate">迁移旧版记录</button></div>':''}
    <p class="muted">北京时间每日 08:00 启动公开招聘检索。网络和核验进度可能影响发布时刻。</p></section>`;
}
async function mergeData(data,legacy=null){
  const incoming={version:1,...data};
  if(!Vault.ready()||!confirm('合并 '+incoming.jobs.length+' 条申请、'+incoming.events.length+' 条日程和 '+incoming.consultations.length+' 条咨询？编号相同时保留当前版本。'))return;
  const next={...state, jobs:mergePlanner(incoming.jobs,state.jobs),
    events:mergePlanner(incoming.events,state.events),
    consultations:mergePlanner(incoming.consultations,state.consultations),
    hidden:[...new Set([...incoming.hidden,...state.hidden])],keywords:state.jobs.length?state.keywords:incoming.keywords||state.keywords};
  if(await persist(next)){
    if(legacy&&confirm('已加密保存。确认从本浏览器移除旧版明文副本？若存在重复编号，请先取消并核对。'))Vault.forgetOld(legacy);
    render();toast('已合并到本机加密记录');
  }
}
document.addEventListener('click',async e=>{
  if(!e.target.closest('#more'))$('#more').open=false;
  if(!e.target.closest('#migrate')||!Vault.ready())return;
  try{
    const raw=Vault.old();
    await mergeData(C.backup(raw),raw);
  }catch{alert('无法迁移，旧记录已保留。');}
});
$('#import-file').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file||!Vault.ready())return;
  const mine=ticket;
  try{
    if(file.size>24*1024*1024)throw Error();
    const raw=await file.text();
    if(mine!==ticket||!Vault.ready())return;
    if(/\.csv$/i.test(file.name)){
      const jobs=C.importCSV(raw).filter(j=>!state.jobs.some(r=>r.id===j.id||r.school===j.school&&r.department===j.department&&r.role===j.role));
      return await mergeData({...fresh(),jobs});
    }
    if(JSON.parse(raw)?.format===Vault.name)return requestUnlock(()=>{},null,raw);
    await mergeData(C.backup(raw));
  }catch{alert('文件格式或数据不正确，未导入。');}
};
const statusLabels={unknown:'待确认',not_applied:'未投递',submitted:'已投递'};
const progress={'未记录进度':'未记录进度','待准备':'关注中','准备材料':'准备材料','已投递':'等待反馈','笔试':'笔试','面试':'面试／试讲','Job talk':'Job talk','已获 Offer':'意向／录用','已结束':'已结束'};
const submittedStages=['已投递','笔试','面试','Job talk','已获 Offer'];
const needsFollow=j=>['准备材料','已投递','笔试','面试','Job talk','已获 Offer'].includes(j?.stage);
function adjustSubmission(j,old){
  if(j.stage!==old.stage && submittedStages.includes(j.stage))j.submission='submitted';
  else if(j.submission==='submitted'&&!submittedStages.includes(j.stage)&&j.stage!=='已结束')j.stage='已投递';
  else if(j.submission!=='submitted'&&submittedStages.includes(j.stage))j.stage=j.submission==='unknown'?'未记录进度':'待准备';
}
function splitTitle(title){
  const [,school,role]=title.match(/^([^：:]+)[：:]\s*(.+)$/) || [null,title,''];
  return {school,role};
}
function mark(s){
  if(s.startsWith('中国社会科学院'))return '社科';
  if(s.startsWith('对外经济贸易大学'))return '外经';
  if(s.startsWith('首都经济贸易大学'))return '首经';
  return s.replace(/^中国/,'').slice(0,2);
}
function localDate(s,withTime=false){
  if(!s)return '';
  if(C.validDate(s))return s;
  const n=Date.parse(s);
  return Number.isFinite(n)?new Date(n+28800000).toISOString().slice(0,withTime?16:10).replace('T',' '):'';
}
function describe(item,j){
  const title=item?.title||[j.school,j.department,j.role].filter(Boolean).join('：');
  const {school,role}=item?splitTitle(title):{school:j.school,role:[j.department,j.role].filter(Boolean).join(' · ')};
  const url=C.safeURL(item?.url||j?.url);
  const date=item?.deadline??j?.deadline;
  const delta=C.days(date,today);
  const status=item?.status||'';
  const past=delta!==null?delta<0:/已截止|已结束|已举行|已举办|已过期|提前关闭/.test(status);
  const forum=/论坛|宣讲|招聘会|推介会/.test(title);
  const pending=/转载页面索引|待官方|待核线索|转载所列|平台显示|待核实|具体岗位待核|招聘线索|进展待核|原文直接访问受限|经济学专任岗位待核/.test(status+' '+title+' '+(item?.verification||''))||!url;
  const event=/学术展示|年会暨|笔试确认|报名确认|笔试及预测试/.test(title);
  const label=forum?'论坛／宣讲':event?'招考节点':pending?'待核线索':'';
  return {item,j,school,role,url,title,date,delta,past,forum,pending,event,label,status};
}
let today=C.today();
function buildRows(){
  today=C.today();
  const saved=new Map(state.jobs.filter(j=>j.feedId).map(j=>[j.feedId,j]));
  const ids=new Set(feed.items.map(x=>x.id));
  const publicRows=feed.items.filter(x=>!state.hidden.includes(x.id)||saved.has(x.id)).map(x=>describe(x,saved.get(x.id)));
  const personal=state.jobs.filter(j=>!ids.has(j.feedId)||saved.get(j.feedId)!==j).map(j=>describe(null,j));
  return [...personal,...publicRows].sort((a,b)=>Number(a.past)-Number(b.past)||
    (a.past?(b.date||'').localeCompare(a.date||''):(a.date||'9999').localeCompare(b.date||'9999')));
}
function options(list,value){return Object.entries(list).map(([k,v])=>`<option value="${esc(k)}" ${k===value?'selected':''}>${esc(v)}</option>`).join('');}
function filterRows(all){
  const search=$('#q').value.trim().toLowerCase();
  const range=$('#range').value, value=$('#status').value;
  return all.filter(r=>{
    const {item,j,delta,past,forum,event,pending}=r;
    if(value==='follow'?!needsFollow(j):value!=='all'&&(j?.submission||'unknown')!==value)return false;
    if(search&&![r.title,item?.sourceName,item?.summary,item?.status,j?.notes,j?.school,j?.role,j?.department].join(' ').toLowerCase().includes(search))return false;
    switch(range){
      case 'verified':return Boolean(item)&&!forum&&!event&&!pending;
      case 'new':{const d=C.days(localDate(item?.firstSeenAt),today);return d!==null&&d>=-6&&d<=0;}
      case 'soon':return delta!==null&&delta>=0&&delta<=14&&!past;
      case 'mine':return state.keywords.toLowerCase().split(/[\s,，]+/).some(k=>k&&r.title.toLowerCase().includes(k));
      case 'past':return past;
      case 'forum':return forum;
      case 'pending':return pending;
      default:return true;
    }
  });
}
function deadlineText(r){
  const label=r.item?.deadlineLabel||r.date||'截止时间待核';
  return (r.past?'已过所列日期 · ':r.delta===0?'今日 · ':r.delta!==null&&r.delta<=14?r.delta+' 天后 · ':'')+label;
}
function rowHTML(r,index){
  const {school,role,url,item,j,label}=r;
  const s=j?.submission||'unknown', stage=j?.stage||'未记录进度';
  const brief=localDate(item?.publishedAt);
  const name=esc(school+' '+role);
  const unlocked=Vault.ready();
  return `<tr data-index="${index}">
    <td><button class="school-cell" data-action="details" aria-label="查看 ${name}">
      <span class="school-mark mark-${index%4}">${esc(mark(school))}</span>
      <span><strong>${esc(school)}</strong><small title="${name}">${esc(role||label||'查看详情')}</small></span>
    </button></td>
    <td><span class="link-cell">${url?link(url,item?(r.pending?'查看来源':'公告原文'):'原文链接'):'未填链接'}
      <small>${!item?'本机记录':r.pending?'待核线索':label|| (brief?esc(brief)+' 发布':'发布日期待核')}</small></span></td>
    <td>${unlocked?`<label class="status-select ${s}"><span class="status-dot"></span><select aria-label="${name} 投递状态" data-choice>${options(statusLabels,s)}</select>${icon('down',13)}</label>`:`<button class="locked" data-action="progress" aria-label="解锁 ${name} 的投递记录">${icon('lock',14)}解锁记录</button>`}</td>
    <td><button class="progress-cell" data-action="progress" aria-label="更新 ${name} 的后续进度">
      <span><span class="stage ${unlocked?'open-stage':''}">${unlocked?esc(progress[stage]):esc(r.past?'已过所列日期':r.pending?'待核线索':label||'查看进度')}</span>
      ${j?.notes?`<small class="row-note" title="${esc(j.notes)}">${esc(j.notes)}</small>`:''}
      <small class="${r.past?'past':'date'}">${icon('date',14)}${esc(!unlocked&&r.past?r.item?.deadlineLabel||r.date||r.status:deadlineText(r))}</small></span>
      ${icon('pen',15)}</button></td></tr>`;
}
function renderDesk(){
  const all=buildRows();
  currentRows=filterRows(all);
  $('#total').textContent=all.filter(x=>x.item).length;
  $('#submitted').textContent=Vault.ready()?state.jobs.filter(j=>j.submission==='submitted').length:'—';
  $('#follow').textContent=Vault.ready()?state.jobs.filter(needsFollow).length:'—';
  for(const metric of document.querySelectorAll('[data-metric]')){
    const selected=metric.dataset.metric===$('#status').value;
    metric.classList.toggle('selected',selected);
    metric.setAttribute('aria-pressed',String(selected));
  }
  const pub=window.RADAR_PUBLIC_JOBS||{};
  const time=localDate(pub.lastCompletedAt,true);
  $('#checked').textContent=publicError?'公告读取失败，请刷新重试。个人记录仍可单独使用。':time?'每日自动检索 · 最近更新 '+time+'（北京时间）':'正在读取招聘快照…';
  $('#count').textContent=currentRows.length+' 条';
  $('#empty').hidden=!!currentRows.length;
  $('#results').innerHTML=currentRows.map(rowHTML).join('');
  $('#foot').textContent='共 '+currentRows.length+' 条 · 日期与条件以公告原文为准';
  const warning=$('#storage-warning');
  warning.hidden=!oldExists();
  warning.innerHTML=warning.hidden?'':'此浏览器有旧版未加密数据。<button data-tab="settings" class="plain">迁移旧记录</button>';
}
function draftFor(r){
  return r.j?structuredClone(r.j):C.newJob({school:r.school,role:r.role,url:r.url,
    source:'招聘公告',feedId:r.item.id,stage:'未记录进度',submission:'unknown',deadline:C.validDate(r.date)?r.date:''});
}
async function updateRecord(j,r){
  adjustSubmission(j,r.j||{stage:'未记录进度'});
  const changed=r.j?r.j.stage!==j.stage||r.j.submission!==j.submission:true;
  if(changed)j.history.push({at:new Date().toISOString(),text:statusLabels[j.submission]+' · '+progress[j.stage]});
  const jobs=r.j?state.jobs.map(x=>x.id===j.id?j:x):[j,...state.jobs];
  if(await persist({...state,jobs})){render();toast('已加密保存到本机');return true;}
  render();return false;
}
function showJob(r,edit){
  if(edit&&!Vault.ready())return requestUnlock(()=>showJob(buildRows().find(x=>x.item?.id===r.item?.id)||r,true));
  const d=$('#detail'),j=draftFor(r), item=r.item;
  d.innerHTML=`<form id="progressForm" autocomplete="off">
    <div class="editor-head"><h2>${edit?'编辑投递记录':'招聘详情'}</h2><button type="button" class="icon-button" aria-label="关闭" data-close>${icon('x',20)}</button></div>
    <div class="editor-fields">
      <div class="notice-context"><strong>${esc(r.school)}</strong><span>${esc(r.role)}</span>
      ${link(r.url,item?.sourceName||'招聘链接')}</div>
      <p class="editor-deadline">${esc(deadlineText(r))}</p>
      ${item?`<p class="source-state">${esc(item.status)}</p><details ${edit?'':'open'}><summary>招聘条件与核验情况</summary>
      <p>${esc(item.summary)}</p><p>${esc(item.verification)}</p><small>发布 ${esc(localDate(item.publishedAt)||'待核')} · 核验 ${esc(localDate(item.checkedAt)||'待核')}</small></details>`:''}
      ${edit?`<div class="form-grid"><label>是否投递<select id="choice">${options(statusLabels,j.submission)}</select></label><label>后续进度<select id="progress">${options(progress,j.stage)}</select></label></div>
      <label>下次跟进日期<input id="nextDate" type="date" value="${esc(j.followupAt)}"></label>
      <label>私人备注<textarea id="notes" rows="3" maxlength="5000" spellcheck="false" placeholder="记录笔试、面试安排或下一步">${esc(j.notes)}</textarea></label>`:''}
    </div>
    <div class="editor-foot">
    ${edit?'<button type="button" id="advanced" class="plain">材料与更多信息</button>':!r.j?'<button type="button" id="hide" class="plain">隐藏这条</button>':''}
    <button type="button" class="secondary" data-close>取消</button>
    <button class="primary" type="submit">${edit?'保存记录':Vault.ready()?'编辑进度':'解锁记录'}</button></div></form>`;
  const readDraft=()=>({...j,submission:$('#choice').value,stage:$('#progress').value,notes:$('#notes').value,followupAt:$('#nextDate').value});
  if(edit){
    $('#choice').onchange=()=>{const x=readDraft();adjustSubmission(x,{stage:x.stage});$('#progress').value=x.stage;};
    $('#progress').onchange=()=>{const s=$('#progress').value;if(submittedStages.includes(s))$('#choice').value='submitted';else if(s!=='已结束')$('#choice').value=s==='未记录进度'?'unknown':'not_applied';};
    $('#advanced').onclick=()=>{const draft=readDraft();d.close();openEditor(draft);};
  }else if(!r.j){
    $('#hide').onclick=()=>{d.close();requestUnlock(async()=>{
      if(await persist({...state,hidden:[...new Set([...state.hidden,item.id])]}))render();
    });};
  }
  $('#progressForm').onsubmit=async e=>{
    e.preventDefault();
    if(!edit){d.close();showJob(r,true);return;}
    if(await updateRecord(readDraft(),r))d.close();
  };
  d.showModal();
}
$('#detail').addEventListener('close',()=>{if(!$('#detail').open)$('#detail').replaceChildren();});
$('#results').onclick=e=>{
  const b=e.target.closest('[data-action]');
  if(b)showJob(currentRows[+b.closest('tr').dataset.index],b.dataset.action==='progress');
};
$('#results').onchange=async e=>{
  if(!e.target.matches('[data-choice]')||!Vault.ready())return;
  const r=currentRows[+e.target.closest('tr').dataset.index];
  await updateRecord({...draftFor(r),submission:e.target.value},r);
};
function choose(value){
  const apply=()=>{$('#status').value=value;$('#range').value='all';$('#q').value='';renderDesk();};
  if(value!=='all'&&!Vault.ready()){$('#status').value='all';requestUnlock(apply);}else apply();
}
for(const b of document.querySelectorAll('[data-metric]'))b.onclick=()=>choose(b.dataset.metric);
$('#status').onchange=e=>{const v=e.target.value;if(v!=='all'&&!Vault.ready())choose(v);else renderDesk();};
$('#range').onchange=e=>{
  if(e.target.value==='mine'&&!Vault.ready()){e.target.value='verified';return requestUnlock(()=>{$('#range').value='mine';renderDesk();});}
  renderDesk();
};
$('#q').oninput=renderDesk;$('#reset').onclick=()=>choose('all');$('#up').onclick=()=>window.scrollTo(0,0);

// Treat snapshots as data only. Never execute a feed as a script.
async function readSnapshot(file,name){
  const response=await fetch('./'+file,{cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error('快照不可用');
  const raw=(await response.text()).replace(/^\s*\/\*[\s\S]*?\*\//,'').trim();
  const eq=raw.indexOf('=');
  if(raw.slice(0,eq).trim()!=='window.'+name)throw Error('快照格式不正确');
  return JSON.parse(raw.slice(eq+1).trim().replace(/;$/,''));
}
async function loadFeed(){
  try{
    const data=await readSnapshot('public-jobs.js','RADAR_PUBLIC_JOBS');
    if(!Array.isArray(data.items)||!data.items.length)throw Error();
    const fields=['id','title','url','status','verification','publishedAt','sourceName','deadline','deadlineLabel','checkedAt','firstSeenAt','summary'];
    const items=data.items.map(row=>Object.fromEntries(fields.map(k=>[k,typeof row[k]==='string'?row[k]:'']))).filter(x=>x.id&&x.title);
    if(!items.length)throw Error();
    window.RADAR_PUBLIC_JOBS={lastCompletedAt:data.lastCompletedAt,items};
    feed=mergeFeed({items:[],runs:[]});publicError=false;
  }catch{publicError=true;}
  if(tab==='feed')renderDesk();
}
async function start(){
  render();
  await Promise.allSettled([loadFeed(),readSnapshot('conference-data.js','RADAR_CONFERENCES').then(rows=>{
    conferenceList=rows.filter(x=>['conference','journal'].includes(x.category));
    if(tab==='conferences')render();
  }),readSnapshot('reference-data.js','RADAR_SEED').then(data=>{
    seed.resources=data.resources.filter(r=>/^references\/[0-9a-f]+\.pdf$/.test(r.path));
    seed.links=data.links;if(tab==='resources')render();
  })]);
  if(['localhost','127.0.0.1'].includes(location.hostname)){
    try{
      sources=await api('/api/sources');if(!Array.isArray(sources))return;
      await poll();setInterval(()=>{if(!document.hidden)poll();},60000);
    }catch{online=false;}
  }
}
start();
// Refresh a long-lived tab from the same public snapshot, without sending filter or record data.
setInterval(()=>{
  if(!document.hidden&&tab==='feed'&&!online&&!saving&&!document.querySelector('dialog[open]'))void loadFeed();
},30*60*1000);

