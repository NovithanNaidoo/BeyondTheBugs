/* ══════════════════════════════════════════════════════════════════════
   TEST SUITES, REQUIREMENTS AND RUN REPORTS

   Loaded before the main script in index.html and only defines functions.

   A suite is a named set of cases (Login, Smoke, Regression). A
   requirement is something the system must do. Both live in the store as
   short records, and each case holds the ids it belongs to, in c.suites
   and c.reqs. Keeping the link on the case means it survives editing,
   duplicating and a trip through the trash without any extra work.

   Older saved data has none of this, so nothing here may assume it exists.
   ══════════════════════════════════════════════════════════════════════ */

const LINKS={
  suites:{one:'suite', many:'suites', counter:'suite', name:x=>x.name},
  reqs:{one:'requirement', many:'requirements', counter:'req', name:x=>x.ref},
};
function linkList(kind){ return store[kind]||(store[kind]=[]); }
function linkById(kind,id){ return linkList(kind).find(x=>x.id===id); }
function nextLinkId(kind){
  const key=LINKS[kind].counter, id=store.nextId[key]||1;
  store.nextId[key]=id+1;
  return id;
}
// The project is checked too: a case moved to another project leaves its
// old project's suites and requirements behind.
function linkedCases(kind,x){ return store.cases.filter(c=>c.project===x.project&&(c[kind]||[]).includes(x.id)); }
function linksOf(kind,c){ return linkList(kind).filter(x=>x.project===c.project&&(c[kind]||[]).includes(x.id)); }
function setLinked(kind,x,ids){
  store.cases.filter(c=>c.project===x.project).forEach(c=>{
    const had=(c[kind]||[]).includes(x.id), want=ids.has(c.id);
    if(had!==want) c[kind]=want?[...(c[kind]||[]),x.id]:c[kind].filter(i=>i!==x.id);
  });
}
function dropLink(kind,id){
  store[kind]=linkList(kind).filter(x=>x.id!==id);
  [...store.cases,...(store.trash||[])].forEach(c=>{ if(c[kind]) c[kind]=c[kind].filter(i=>i!==id); });
}
const caseRef=c=>c.jsonId||('#'+c.id);
const count=(n,word)=>`${n} ${word}${n===1?'':'s'}`;

// ── LATEST RESULTS ────────────────────────────────────────────────────
// What each case did the last time it was judged, in any run. A skipped
// case was not tested, so it leaves the earlier result standing.
function latestResults(){
  const last=new Map();
  store.runs.forEach(r=>Object.entries(r.results||{}).forEach(([id,v])=>{
    if(!v||!['passed','failed','blocked'].includes(v.result)) return;
    const old=last.get(Number(id)), at=v.at||r.date||'';
    if(!old||at>=old.at) last.set(Number(id),{result:v.result,at});
  }));
  return id=>last.get(id)?.result;
}
function tally(cases,resultOf){
  const t={passed:0,failed:0,blocked:0,skipped:0,pending:0};
  cases.forEach(c=>{ const r=resultOf(c.id); t[r in t?r:'pending']++; });
  return t;
}
function tallyHTML(t){
  return [['passed','passed'],['failed','failed'],['blocked','blocked'],['pending','not run']]
    .filter(([k])=>t[k]).map(([k,l])=>`<span class="q-n q-${k}">${t[k]} ${l}</span>`).join('');
}
// Rounded down, so 199 of 200 never reads as 100%.
const percent=(n,of)=>of?Math.floor(n/of*100):0;

// ── SUITES PAGE ───────────────────────────────────────────────────────
function renderSuites(){
  const suites=linkList('suites').filter(inProject), resultOf=latestResults();
  document.getElementById('suitesEmpty').style.display=suites.length?'none':'flex';
  document.getElementById('suitesWrap').style.display=suites.length?'block':'none';
  document.getElementById('suitesHead').innerHTML=`<th>Suite</th>${activeProject===null?'<th>Project</th>':''}<th>Test Cases</th><th>Latest results</th><th></th>`;
  document.getElementById('suitesBody').innerHTML=suites.map(s=>{
    const cases=linkedCases('suites',s);
    return `<tr>
      <td><button class="q-name" onclick="openLink('suites',${s.id})">${esc(s.name)}</button>${s.desc?`<div class="q-sub">${esc(s.desc)}</div>`:''}</td>
      ${activeProject===null?`<td>${esc(projName(s.project))}</td>`:''}
      <td>${cases.length}</td>
      <td><div class="q-tally">${cases.length?tallyHTML(tally(cases,resultOf)):'<span class="q-sub">Add test cases first</span>'}</div></td>
      <td><div class="q-act">
        <button class="btn btn-green" ${cases.length?'':'disabled'} onclick="openRunModal(${s.id})"><i class="fas fa-play"></i> Run suite</button>
        <button class="btn btn-ghost" aria-label="Edit ${esc(s.name)}" title="Edit" onclick="openLink('suites',${s.id})"><i class="fas fa-edit"></i></button>
        <button class="btn btn-ghost" style="color:var(--red)" aria-label="Delete ${esc(s.name)}" title="Delete" onclick="deleteLink('suites',${s.id})"><i class="fas fa-trash"></i></button>
      </div></td></tr>`;}).join('');
}

// ── REQUIREMENTS PAGE ─────────────────────────────────────────────────
const REQ_STATE={
  none:['No test cases','b-failed'], failed:['Failing','b-failed'], blocked:['Blocked','b-pending'],
  pending:['Not fully run','b-pending'], passed:['Passing','b-approved'],
};
// The worst news wins: one failing case means the requirement is not met.
function reqState(cases,resultOf){
  if(!cases.length) return 'none';
  const t=tally(cases,resultOf);
  return t.failed?'failed':t.blocked?'blocked':(t.pending||t.skipped)?'pending':'passed';
}
const isOpen=d=>d.status!=='closed';

function renderRequirements(){
  const resultOf=latestResults();
  const rows=linkList('reqs').filter(inProject).map(r=>{
    const cases=linkedCases('reqs',r);
    return {r,cases,state:reqState(cases,resultOf)};
  });
  const n=s=>rows.filter(x=>x.state===s).length, covered=rows.length-n('none');
  const cases=store.cases.filter(inProject), loose=cases.filter(c=>!linksOf('reqs',c).length).length;

  document.getElementById('reqsEmpty').style.display=rows.length?'none':'flex';
  document.getElementById('reqsWrap').style.display=rows.length?'block':'none';
  document.getElementById('reqStats').innerHTML=[
    [`${percent(covered,rows.length)}%`,'Coverage',`${covered} of ${rows.length} have a test case`],
    [n('none'),'Not tested','No test case linked'],
    [n('failed'),'Failing','At least one case failed'],
    [n('passed'),'Passing','Every linked case passed'],
  ].map(([v,l,s])=>`<div class="q-stat"><b>${v}</b><strong>${l}</strong><span>${s}</span></div>`).join('');

  const f=document.getElementById('reqFilter').value, shown=rows.filter(x=>!f||x.state===f);
  document.getElementById('reqsHead').innerHTML=`<th>ID</th><th>Requirement</th>${activeProject===null?'<th>Project</th>':''}<th>Test cases</th><th>Open defects</th><th>Status</th><th></th>`;
  document.getElementById('reqsBody').innerHTML=shown.map(({r,cases,state})=>{
    const ids=new Set(cases.map(c=>c.id)), bugs=store.defects.filter(d=>isOpen(d)&&ids.has(d.caseId));
    return `<tr>
      <td><button class="q-name k-ref" onclick="openLink('reqs',${r.id})">${esc(r.ref)}</button></td>
      <td>${r.name?esc(r.name):'<span class="q-sub">No description yet</span>'}</td>
      ${activeProject===null?`<td>${esc(projName(r.project))}</td>`:''}
      <td class="q-refs">${cases.slice(0,6).map(c=>`<button class="k-ref" title="${esc(c.title)}" onclick="openCaseModal(${c.id})">${esc(caseRef(c))}</button>`).join('')}${cases.length>6?`<span class="q-sub">+${cases.length-6} more</span>`:''}</td>
      <td>${bugs.map(d=>bugRef(d)).join(', ')||'0'}</td>
      <td><span class="badge ${REQ_STATE[state][1]}">${REQ_STATE[state][0]}</span></td>
      <td><div class="q-act">
        <button class="btn btn-ghost" aria-label="Edit ${esc(r.ref)}" title="Edit" onclick="openLink('reqs',${r.id})"><i class="fas fa-edit"></i></button>
        <button class="btn btn-ghost" style="color:var(--red)" aria-label="Delete ${esc(r.ref)}" title="Delete" onclick="deleteLink('reqs',${r.id})"><i class="fas fa-trash"></i></button>
      </div></td></tr>`;}).join('')||'<tr><td colspan="7" class="q-sub">No requirements have this status.</td></tr>';
  document.getElementById('reqsNote').textContent=!cases.length?''
    :loose?`${count(loose,'test case')} of ${cases.length} ${loose===1?'is':'are'} not linked to a requirement yet.`
    :'Every test case is linked to a requirement.';
}

/* Tags already hold the requirement a case verifies, written as BR-06 or
   FR-12. This turns those codes into requirements and links the cases, so
   nothing has to be typed twice. Test case and defect numbers are ignored. */
function reqsInTags(){
  const found=new Map();
  store.cases.filter(c=>inProject(c)&&!isOrphan(c)).forEach(c=>{
    const refs=new Set(store.cases.filter(x=>x.project===c.project).map(x=>(x.jsonId||'').toUpperCase()));
    (c.tags||'').split(/[\s,;]+/).map(t=>t.toUpperCase()).forEach(t=>{
      if(!/^[A-Z]{1,8}[-_]?\d+(\.\d+)*$/.test(t)||/^(TC|DEF|TR)[-_]?\d/.test(t)||refs.has(t)) return;
      const key=c.project+' '+t;
      if(!found.has(key)) found.set(key,{project:c.project,ref:t,cases:new Set()});
      found.get(key).cases.add(c.id);
    });
  });
  return [...found.values()].map(x=>{
    const req=linkList('reqs').find(r=>r.project===x.project&&r.ref.toUpperCase()===x.ref);
    const fresh=[...x.cases].filter(id=>!req||!(caseById(id).reqs||[]).includes(req.id));
    return {...x,req,fresh};
  }).filter(x=>x.fresh.length).sort((a,b)=>a.project-b.project||a.ref.localeCompare(b.ref,undefined,{numeric:true}));
}
function openReqsFromTags(){
  const found=reqsInTags();
  showBoardModal('Find requirements in tags',found.length?`
    <p>These codes are in your test case tags. Tick the ones that are requirements.</p>
    <div class="q-pick">${found.map((x,i)=>`<label><input type="checkbox" data-tag="${i}" checked>
      <span class="k-ref">${esc(x.ref)}</span><span>${activeProject===null?esc(projName(x.project))+' · ':''}${count(x.fresh.length,'test case')}${x.req?' to add':''}</span></label>`).join('')}</div>
    <div class="mf"><button class="btn btn-outline" onclick="closeModal('boardModal')">Cancel</button>
      <button class="btn btn-green" onclick="saveReqsFromTags()">Add ticked requirements</button></div>`
    :'<p class="cd-note">No new requirement codes were found. A code looks like BR-06 or FR-12 in a test case\'s Tags field.</p>');
}
function saveReqsFromTags(){
  const found=reqsInTags(), on=[...document.querySelectorAll('#boardModalBody [data-tag]:checked')].map(el=>found[el.dataset.tag]).filter(Boolean);
  if(!on.length) return toast('Tick at least one requirement','#dc2626');
  on.forEach(x=>{
    const req=x.req||{id:nextLinkId('reqs'),project:x.project,ref:x.ref,name:'',desc:''};
    if(!x.req) linkList('reqs').push(req);
    x.fresh.forEach(id=>{ const c=caseById(id); c.reqs=[...(c.reqs||[]),req.id]; });
  });
  saveStore(); closeModal('boardModal'); renderRequirements();
  toast(`Linked ${count(on.length,'requirement')} ✓`,'#16a34a');
}

// ── ADD OR EDIT A SUITE OR REQUIREMENT ────────────────────────────────
let editLink=null;   // {kind,id}, id null for a new one

function nextReqRef(project){
  let best=null;
  linkList('reqs').filter(r=>r.project===project).forEach(r=>{
    const m=/^(.*?)(\d+)$/.exec(r.ref);
    if(m&&(!best||Number(m[2])>best.n)) best={pre:m[1],n:Number(m[2]),w:m[2].length};
  });
  return best?best.pre+String(best.n+1).padStart(best.w,'0'):'REQ-01';
}
function openLink(kind,id=null){
  if(!store.projects.length) return toast('Create a project first','#dc2626');
  const x=id===null?null:linkById(kind,id), req=kind==='reqs';
  editLink={kind,id};
  fillProjSel('lProj');
  const proj=document.getElementById('lProj');
  if(x) proj.value=x.project;
  proj.disabled=!!x;
  document.getElementById('linkMT').textContent=`${x?'Edit':'New'} ${req?'Requirement':'Test Suite'}`;
  document.getElementById('lRefWrap').style.display=req?'block':'none';
  document.getElementById('lRef').value=x?.ref||'';
  document.getElementById('lNameLabel').textContent=req?'What must it do?':'Suite name *';
  document.getElementById('lName').placeholder=req?'e.g. Only signed-in users can book':'e.g. Smoke';
  document.getElementById('lName').value=x?.name||'';
  document.getElementById('lDesc').value=x?.desc||'';
  document.getElementById('lSearch').value='';
  linkProjectChanged();
  openModal('linkModal');
}
let autoReqRef='';
function linkProjectChanged(){
  const {kind,id}=editLink, project=Number(val('lProj'))||null, el=document.getElementById('lRef');
  if(kind==='reqs'&&id===null&&(!el.value||el.value===autoReqRef)) el.value=autoReqRef=project?nextReqRef(project):'';
  const cases=store.cases.filter(c=>c.project===project);
  document.getElementById('lCases').innerHTML=cases.map(c=>`<label data-text="${esc([caseRef(c),c.title,c.tags,typeWords(c),c.priority,c.status].join(' ').toLowerCase())}">
      <input type="checkbox" value="${c.id}" ${id!==null&&(c[kind]||[]).includes(id)?'checked':''} onchange="countLinked()">
      <span class="k-ref">${esc(caseRef(c))}</span><span>${esc(c.title)}</span></label>`).join('')
    ||`<p class="q-sub">${project?'This project has no test cases yet.':'Choose a project to see its test cases.'}</p>`;
  filterLinkCases();
}
function filterLinkCases(){
  const words=val('lSearch').toLowerCase().split(/\s+/).filter(Boolean);
  document.querySelectorAll('#lCases label').forEach(l=>l.hidden=!words.every(w=>l.dataset.text.includes(w)));
  countLinked();
}
function tickShown(on){
  document.querySelectorAll('#lCases label:not([hidden]) input').forEach(i=>i.checked=on);
  countLinked();
}
function countLinked(){
  const all=[...document.querySelectorAll('#lCases input')], on=all.filter(i=>i.checked);
  const hidden=on.filter(i=>i.closest('label').hidden).length;
  document.getElementById('lCount').textContent=`${on.length} of ${all.length} ticked${hidden?`, ${hidden} hidden by the search`:''}`;
}
function saveLink(){
  const {kind,id}=editLink, req=kind==='reqs', project=Number(val('lProj'))||null;
  const name=val('lName').trim(), ref=val('lRef').trim(), key=req?ref:name;
  if(!project) return toast('Choose a project','#dc2626');
  if(!key) return toast(req?'Give the requirement an ID':'Give the suite a name','#dc2626');
  if(linkList(kind).some(x=>x.id!==id&&x.project===project&&LINKS[kind].name(x).toLowerCase()===key.toLowerCase()))
    return toast(`This project already has a ${LINKS[kind].one} called ${esc(key)}`,'#dc2626');
  let x=id===null?null:linkById(kind,id);
  if(id!==null&&!x) return toast('This was deleted in another tab','#dc2626');
  if(!x){ x={id:nextLinkId(kind),project}; linkList(kind).push(x); }
  Object.assign(x,{name,desc:val('lDesc').trim()},req?{ref}:{});
  setLinked(kind,x,new Set([...document.querySelectorAll('#lCases input:checked')].map(i=>Number(i.value))));
  saveStore(); closeModal('linkModal');
  renderSuites(); renderRequirements(); renderCases();
  toast(`${esc(key)} saved ✓`,'#16a34a');
}
function deleteLink(kind,id){
  const x=linkById(kind,id), n=linkedCases(kind,x).length;
  if(!confirm(`Delete the ${LINKS[kind].one} "${LINKS[kind].name(x)}"?`+(n?`\n\nIts ${count(n,'test case')} will be kept.`:''))) return;
  dropLink(kind,id);
  saveStore(); renderSuites(); renderRequirements(); renderCases();
  toast('Deleted','#ef4444');
}

// ── ON THE TEST CASE FORM, LIST AND FILES ─────────────────────────────
function renderCaseLinks(){
  const project=Number(val('cProj'))||null, c=store.cases.find(x=>x.id===editCase);
  document.getElementById('cLinks').innerHTML=Object.keys(LINKS).map(kind=>{
    const xs=linkList(kind).filter(x=>x.project===project);
    return xs.length?`<div class="fg"><span class="fl">${kind==='suites'?'Test suites':'Requirements'}</span><div class="q-chips">${xs.map(x=>
      `<label title="${esc(x.name)}"><input type="checkbox" data-kind="${kind}" value="${x.id}" ${c&&c.project===project&&(c[kind]||[]).includes(x.id)?'checked':''}>${esc(LINKS[kind].name(x))}</label>`).join('')}</div></div>`:'';
  }).join('');
}
function caseLinksChosen(){
  const on=kind=>[...document.querySelectorAll(`#cLinks [data-kind="${kind}"]:checked`)].map(i=>Number(i.value));
  return {suites:on('suites'),reqs:on('reqs')};
}
function renderSuiteFilter(){
  const el=document.getElementById('filterSuite'), old=el.value, xs=linkList('suites').filter(inProject);
  el.style.display=xs.length?'':'none';
  el.innerHTML='<option value="">All Suites</option>'+xs.map(s=>`<option value="${s.id}">${esc(s.name)}${activeProject===null?' · '+esc(projName(s.project)):''}</option>`).join('')
    +'<option value="none">Not in a suite</option>';
  el.value=xs.length?old:'';
  if(el.selectedIndex===-1) el.value='';
}
function caseInSuite(c,suite){
  const mine=linksOf('suites',c);
  return !suite||(suite==='none'?!mine.length:mine.some(s=>s.id===Number(suite)));
}
// Ids mean nothing in another copy of the tool, so files carry names.
function caseForExport(c){
  const {reqs,...rest}=c;
  return {...rest,suites:linksOf('suites',c).map(s=>s.name),
    requirements:linksOf('reqs',c).map(r=>({ref:r.ref,name:r.name,desc:r.desc}))};
}
function linksFromImport(raw,project){
  const find=(kind,key,extra)=>{
    let x=linkList(kind).find(x=>x.project===project&&LINKS[kind].name(x).toLowerCase()===key.toLowerCase());
    if(!x){ x={id:nextLinkId(kind),project,name:'',desc:'',...extra}; linkList(kind).push(x); }
    return x.id;
  };
  const list=v=>Array.isArray(v)?v:v?[v]:[], text=v=>typeof v==='string'?v.trim():'';
  const suites=list(raw.suites||raw.suite).map(text).filter(Boolean).map(name=>find('suites',name,{name}));
  const reqs=list(raw.requirements).map(r=>typeof r==='string'?{ref:r}:r||{}).filter(r=>text(r.ref))
    .map(r=>find('reqs',text(r.ref),{ref:text(r.ref),name:text(r.name),desc:text(r.desc)}));
  return {suites:[...new Set(suites)],reqs:[...new Set(reqs)]};
}

// ── STARTING A RUN FROM A SUITE ───────────────────────────────────────
function fillRunSuites(){
  const el=document.getElementById('rSuite'), old=el.value, project=Number(val('rProj'))||null;
  const xs=linkList('suites').filter(s=>s.project===project);
  el.innerHTML=xs.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')||'<option value="">No suites in this project yet</option>';
  if(xs.some(s=>String(s.id)===old)) el.value=old;
}
function chosenRunSuite(){ return val('rScope')==='suite'?linkById('suites',Number(val('rSuite'))):undefined; }

// ── RUN REPORT ────────────────────────────────────────────────────────
let reportRunId=null, reportAll=false;

function openReport(id){
  reportRunId=id; reportAll=false;
  goTo('report',document.getElementById(activeProject===null?'nav-testruns':'nav-projects'),activeProject!==null);
  document.querySelector('.content').scrollTop=0;
}
function closeReport(){
  if(activeProject!==null) openProject(activeProject,'testruns');
  else goTo('testruns',document.getElementById('nav-testruns'));
}
function runVerdict(t){
  if(t.failed) return ['bad',`${count(t.failed,'test case')} failed`];
  if(t.pending) return ['warn',`Not finished: ${count(t.pending,'test case')} still to run`];
  if(t.blocked) return ['warn',`No failures, but ${count(t.blocked,'test case')} could not be tested`];
  if(t.skipped) return ['warn',`No failures, but ${count(t.skipped,'test case')} ${t.skipped===1?'was':'were'} skipped`];
  return ['good','Every test case passed'];
}
function renderReport(){
  const box=document.getElementById('reportBody'), run=store.runs.find(r=>r.id===reportRunId);
  document.getElementById('reportTools').style.display=run?'contents':'none';
  if(!run){ box.innerHTML='<div class="empty"><i class="fas fa-file-lines"></i><h3>This run no longer exists</h3></div>'; return; }

  const results=run.results||{}, ids=run.caseIds||Object.keys(results).map(Number);
  const cases=ids.map(id=>store.cases.find(c=>c.id===id)||(store.trash||[]).find(c=>c.id===id)||{id,title:'Deleted test case',gone:true});
  const resultOf=id=>results[id]?.result, t=tally(cases,resultOf), total=cases.length;
  const [tone,verdict]=runVerdict(t), LABEL={passed:'Passed',failed:'Failed',blocked:'Blocked',skipped:'Skipped',pending:'Not run'};
  const inRun=new Set(ids), open=store.defects.filter(d=>d.project===run.project&&isOpen(d));
  const bugs=open.filter(d=>inRun.has(d.caseId)), other=open.length-bugs.length;
  const reqs=linkList('reqs').filter(r=>r.project===run.project)
    .map(r=>({r,cases:cases.filter(c=>!c.gone&&(c.reqs||[]).includes(r.id))})).filter(x=>x.cases.length);
  const trouble=cases.filter(c=>['failed','blocked'].includes(resultOf(c.id)));
  const badge=r=>`<span class="run-result rr-${r in LABEL?r:'pending'}">${LABEL[r]||LABEL.pending}</span>`;
  const row=(c,note)=>`<tr><td class="k-ref">${c.gone?'':esc(caseRef(c))}</td><td>${esc(c.title)}${note&&results[c.id]?.note?`<div class="q-sub">${esc(results[c.id].note)}</div>`:''}</td><td>${badge(resultOf(c.id))}</td></tr>`;

  box.innerHTML=`
    <header class="rp-hd">
      <div><p>${esc(projName(run.project))} · Test report</p><h1>${esc(run.name)}</h1></div>
      <div class="rp-verdict ${tone}">${verdict}</div>
    </header>
    <dl class="rp-facts">${[['Date',run.date],['Build',run.build],['Environment',run.env],['Suite',run.suite],
      ['Type',run.kind==='automated'?'Automated':'Manual']].filter(([,v])=>v).map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    <section class="rp-sum">
      <div class="rp-rate"><b>${percent(t.passed,total)}%</b><span>pass rate<br>${t.passed} of ${count(total,'test case')} passed</span></div>
      <div class="rp-chart">
        <div class="rp-bar" role="img" aria-label="${Object.keys(LABEL).filter(k=>t[k]).map(k=>`${t[k]} ${LABEL[k].toLowerCase()}`).join(', ')}">${Object.keys(LABEL).filter(k=>t[k]).map(k=>`<i class="q-bg-${k}" style="flex:${t[k]}"></i>`).join('')}</div>
        <div class="rp-key">${Object.keys(LABEL).filter(k=>t[k]||k!=='skipped').map(k=>`<span><i class="q-bg-${k}"></i>${LABEL[k]} <b>${t[k]}</b></span>`).join('')}</div>
      </div>
    </section>
    <section><h2>Failed and blocked test cases</h2>
      ${trouble.length?`<table><thead><tr><th>ID</th><th>Test case</th><th>Result</th></tr></thead><tbody>${trouble.map(c=>row(c,true)).join('')}</tbody></table>`:'<p>None.</p>'}</section>
    <section><h2>Open defects</h2>
      ${bugs.length?`<table><thead><tr><th>ID</th><th>Defect</th><th>Severity</th><th>Status</th><th>Found by</th></tr></thead><tbody>${bugs.map(d=>
        `<tr><td class="k-ref">${bugRef(d)}</td><td>${esc(d.title||'Untitled bug')}</td><td>${priBadge(d.severity)}</td><td>${defStatBadge(d.status)}</td><td>${caseLabel(d.caseId)}</td></tr>`).join('')}</tbody></table>`
        :'<p>No open defects are linked to the test cases in this run.</p>'}
      ${other?`<p>${count(other,'other open defect')} in this project ${other===1?'is':'are'} not linked to a test case in this run.</p>`:''}</section>
    ${reqs.length?`<section><h2>Requirements tested in this run</h2>
      <table><thead><tr><th>ID</th><th>Requirement</th><th>Test cases</th><th>Status</th></tr></thead><tbody>${reqs.map(({r,cases})=>{
        const s=REQ_STATE[reqState(cases,resultOf)];
        return `<tr><td class="k-ref">${esc(r.ref)}</td><td>${esc(r.name||'No description yet')}</td><td>${cases.length}</td><td><span class="badge ${s[1]}">${s[0]}</span></td></tr>`;}).join('')}</tbody></table></section>`:''}
    ${reportAll?`<section><h2>Every test case</h2><table><thead><tr><th>ID</th><th>Test case</th><th>Result</th></tr></thead><tbody>${cases.map(c=>row(c)).join('')}</tbody></table></section>`:''}
    <footer>Report made on ${new Date().toLocaleDateString('en-ZA',{day:'numeric',month:'long',year:'numeric'})}. Defects are shown as they stand on that day.</footer>`;
  document.getElementById('reportAll').checked=reportAll;
}
// The browser's print window saves to PDF, and suggests the page title as
// the file name.
function printReport(){
  const run=store.runs.find(r=>r.id===reportRunId), title=document.title;
  document.title=`${projName(run.project)} - ${run.name} - Test report`.replace(/[\\/:*?"<>|]+/g,'-');
  window.addEventListener('afterprint',()=>{ document.title=title; },{once:true});
  window.print();
}

// ── TRENDS ────────────────────────────────────────────────────────────
/* One block per project, because a pass rate that mixes two projects says
   nothing about either. Runs still in progress are left out: their untouched
   cases would look like a sudden drop. */
function renderTrends(){
  const sel=document.getElementById('trendFilter'), old=sel.value, suites=[...new Set(store.runs.filter(inProject).map(r=>r.suite).filter(Boolean))].sort();
  sel.innerHTML='<option value="">All runs</option><option value="manual">Manual runs</option><option value="automated">Automated runs</option>'
    +suites.map(s=>`<option value="suite:${esc(s)}">Suite: ${esc(s)}</option>`).join('');
  sel.value=old; if(sel.selectedIndex===-1) sel.value='';
  const f=sel.value, wanted=r=>!f||(f.startsWith('suite:')?r.suite===f.slice(6):(r.kind==='automated'?'automated':'manual')===f);
  const projects=store.projects.filter(p=>activeProject===null?store.runs.some(r=>r.project===p.id):p.id===activeProject);
  document.getElementById('trendsBody').innerHTML=projects.map(p=>{
    const all=store.runs.filter(r=>r.project===p.id&&wanted(r)).map(r=>{
      const ids=r.caseIds||Object.keys(r.results||{}).map(Number), t=tally(ids.map(id=>({id})),id=>r.results?.[id]?.result);
      return {r,t,total:ids.length,rate:percent(t.passed,ids.length)};
    });
    const done=all.filter(x=>x.total&&!x.t.pending), left=all.length-done.length;
    return `<section class="tr">${activeProject===null?`<h2>${esc(p.name)}</h2>`:''}
      <h3>Pass rate by run</h3>${trendChart(done.slice(-20))}
      ${left?`<p class="q-sub">${count(left,'unfinished run')} left out.</p>`:''}
      <h3>Tests that keep switching</h3>${switchers(p.id,all.map(x=>x.r))}</section>`;
  }).join('')||`<div class="empty"><i class="fas fa-chart-line"></i><h3>No test runs yet</h3><p>Finish two or more test runs to see how your results change.</p></div>`;
}
function trendChart(runs){
  if(runs.length<2) return `<p class="q-sub">${runs.length?'One finished run so far. Finish another to see a trend.':'No finished runs to show.'}</p>`;
  const x=i=>i/(runs.length-1)*100, last=runs.at(-1), step=last.rate-runs.at(-2).rate;
  const move=step>0?`up ${count(step,'point')} from`:step<0?`down ${count(-step,'point')} from`:'the same as';
  return `<p class="tr-now"><b>${last.rate}%</b> in the latest run, ${move} the run before.</p>
    <div class="tr-chart">
      <div class="tr-axis" aria-hidden="true"><span>100%</span><span>50%</span><span>0%</span></div>
      <div class="tr-plot">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path class="tr-grid" d="M0 0H100M0 50H100M0 100H100"/><polyline points="${runs.map((q,i)=>`${x(i)},${100-q.rate}`).join(' ')}"/></svg>
        ${runs.map((q,i)=>{ const tip=`${q.r.name}, ${q.r.date||'no date'}: ${q.rate}%, ${q.t.passed} of ${q.total} passed`;
          return `<button class="tr-dot${x(i)<30?' tip-r':x(i)>70?' tip-l':''}" style="left:${x(i)}%;top:${100-q.rate}%" aria-label="${esc(tip)}. Open report" data-tip="${esc(tip)}" onclick="openReport(${q.r.id})"></button>`;}).join('')}
      </div>
      <div class="tr-dates" aria-hidden="true"><span>${esc(runs[0].r.date||'')}</span><span>${esc(last.r.date||'')}</span></div>
    </div>
    <details class="tr-table"><summary>Show the numbers</summary><div class="q-scroll"><table><thead><tr><th>Run</th><th>Date</th><th>Build</th><th>Passed</th><th>Failed</th><th>Pass rate</th></tr></thead><tbody>${[...runs].reverse().map(q=>
      `<tr><td>${esc(q.r.name)}</td><td>${esc(q.r.date||'')}</td><td>${esc(q.r.build||'')}</td><td>${q.t.passed} of ${q.total}</td><td>${q.t.failed}</td><td>${q.rate}%</td></tr>`).join('')}</tbody></table></div></details>`;
}
/* Pass, fail, fix, pass is a normal life for a test, so one change is not
   reported. Two or more changes are. A change with no new build is the
   strongest sign that the test, not the product, is unreliable. */
function switchers(project,runs){
  const rows=store.cases.filter(c=>c.project===project).map(c=>{
    const seen=runs.map(r=>({r,v:r.results?.[c.id]?.result})).filter(x=>x.v==='passed'||x.v==='failed');
    const turns=seen.filter((x,i)=>i&&x.v!==seen[i-1].v);
    const same=seen.some((x,i)=>i&&x.v!==seen[i-1].v&&x.r.build&&x.r.build===seen[i-1].r.build);
    return {c,seen,turns:turns.length,same};
  }).filter(x=>x.turns>1).sort((a,b)=>b.same-a.same||b.turns-a.turns);
  if(!rows.length) return '<p class="q-sub">None. A test appears here after its result changes at least twice, such as pass, fail, pass.</p>';
  return `<div class="q-scroll"><table><thead><tr><th>ID</th><th>Test case</th><th>Results, oldest first</th><th>What to check</th></tr></thead><tbody>${rows.map(({c,seen,turns,same})=>`<tr>
    <td><button class="q-name k-ref" onclick="openCaseModal(${c.id})">${esc(caseRef(c))}</button></td><td>${esc(c.title)}</td>
    <td><div class="tr-hist">${seen.slice(-10).map(x=>`<span class="run-result rr-${x.v}" title="${esc(x.r.name)}">${x.v==='passed'?'Pass':'Fail'}</span>`).join('')}</div></td>
    <td>${same?'Changed on the same build, so the test itself may be unreliable (flaky).':`Changed ${turns} times. The feature may keep breaking, or the test may be unreliable.`}</td></tr>`).join('')}</tbody></table></div>`;
}
