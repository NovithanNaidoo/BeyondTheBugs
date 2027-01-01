/* ══════════════════════════════════════════════════════════════════════
   BOARD, CARDS AND AUTOMATION

   Loaded before the main script in index.html. Everything here works on
   the same `store` as the rest of the tool: a card IS a test case, so a
   label, due date or comment added on the board travels with the case.

   Board-wide settings live in store.board (see boardData). Per-card
   extras are optional fields on the case: labels, members, due, start,
   dueDone, checklists, comments, links, cover, log, pos, archived, exec.
   ══════════════════════════════════════════════════════════════════════ */

// ── DATA ──────────────────────────────────────────────────────────────
// The five original columns. Test runs write into 'approved' and 'failed',
// so these can be renamed and recoloured but never deleted.
// Failed sits after Approved: a case is written, reviewed, approved, then
// executed, and failing is an outcome of execution, not a draft state.
const BCOLS=[
  {id:'draft',name:'Draft',color:'#6b7280'},
  {id:'ready',name:'Ready',color:'#3b82f6'},
  {id:'review',name:'In Review',color:'#eab308'},
  {id:'approved',name:'Approved',color:'#16a34a'},
  {id:'failed',name:'Failed',color:'#dc2626'},
];
const PALETTE=['#15803d','#a16207','#c2410c','#b91c1c','#7e22ce','#1d4ed8','#0e7490','#be185d','#4b5563'];
const PRIORITY_ORDER={critical:0,high:1,medium:2,low:3};

/* Settings for the board, filled in on first use. Stores saved by an
   older version have none of this, so nothing may assume it exists. */
function boardData(){
  const b=store.board=store.board||{};
  b.lists=b.lists||BCOLS.map(c=>({...c,project:null}));
  b.labels=b.labels||[
    {id:1,name:'Smoke',color:'#1d4ed8'},{id:2,name:'Needs data',color:'#a16207'},
    {id:3,name:'Blocked',color:'#b91c1c'},{id:4,name:'Retest',color:'#7e22ce'}];
  b.members=b.members||[];
  b.rules=b.rules||[];
  b.bg=b.bg||{};
  b.nextId=b.nextId||100;
  return b;
}
const newId=()=>boardData().nextId++;
const caseById=id=>store.cases.find(c=>c.id===id);
const labelById=id=>boardData().labels.find(l=>l.id===id);
const memberById=id=>boardData().members.find(m=>m.id===id);
const isoDay=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const today=()=>isoDay(new Date());
const dayFrom=n=>{const d=new Date();d.setDate(d.getDate()+n);return isoDay(d);};
const niceDay=s=>new Date(s+'T00:00').toLocaleDateString(undefined,{day:'numeric',month:'short'});
const initials=n=>n.trim().split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase();
// Only web links are ever opened, so a pasted "javascript:" link cannot run.
const webUrl=s=>{try{const u=new URL(s);return /^https?:$/.test(u.protocol)?u.href:null;}catch(e){return null;}};

function visibleLists(){
  return boardData().lists.filter(l=>l.project===null||activeProject===null||l.project===activeProject);
}
const listById=id=>boardData().lists.find(l=>l.id===id);
// A card whose list has been deleted falls back to Draft instead of vanishing.
const listOf=c=>listById(c.boardCol)?c.boardCol:'draft';
function cardsIn(listId){
  return store.cases.map((c,i)=>[c,i]).filter(([c])=>!c.archived&&listOf(c)===listId)
    .sort(([a,i],[b,j])=>(a.pos??1e9)-(b.pos??1e9)||i-j).map(([c])=>c);
}
function logCard(c,text){
  c.log=[{at:new Date().toISOString(),text},...(c.log||[])].slice(0,40);
}

// ── FILTERS ───────────────────────────────────────────────────────────
let kView='board', calMonth=null, tableSort='list', quickAddIn=null;
const val=id=>document.getElementById(id)?.value||'';

function setOptions(id,first,pairs){
  const el=document.getElementById(id); if(!el) return;
  const keep=el.value;
  el.innerHTML=`<option value="">${first}</option>`+pairs.map(([v,l])=>`<option value="${v}">${esc(l)}</option>`).join('');
  el.value=keep; if(el.selectedIndex<0) el.value='';
}
function dueState(c){
  if(!c.due) return 'none';
  if(c.dueDone) return 'done';
  return c.due<today()?'overdue':c.due<=dayFrom(2)?'soon':'later';
}
function cardMatches(c){
  const p=val('kFilterPriority'),l=val('kFilterLayer'),lab=Number(val('kFilterLabel')),
        m=Number(val('kFilterMember')),d=val('kFilterDue'),x=val('kFilterExec');
  return inProject(c)&&!c.archived&&caseMatchesQuery(c,val('kSearch').trim().toLowerCase())
    &&(!p||c.priority===p)&&(!l||c.cat===l)
    &&(!lab||(c.labels||[]).includes(lab))&&(!m||(c.members||[]).includes(m))
    &&(!d||dueState(c)===d)&&(!x||(c.exec||'manual')===x);
}
function clearBoardFilters(){
  ['kSearch','kFilterPriority','kFilterLayer','kFilterLabel','kFilterMember','kFilterDue','kFilterExec']
    .forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
}

// ── BOARD ─────────────────────────────────────────────────────────────
function setBoardView(v){ kView=v; renderBoards(); }

function renderBoards(){
  const b=boardData();
  setOptions('kFilterLabel','All labels',b.labels.map(l=>[l.id,l.name]));
  setOptions('kFilterMember','All members',b.members.map(m=>[m.id,m.name]));
  document.querySelectorAll('[data-kview]').forEach(el=>{
    el.classList.toggle('active',el.dataset.kview===kView);
    el.setAttribute('aria-pressed',el.dataset.kview===kView);
  });
  document.getElementById('kanbanWrap').style.display=kView==='board'?'block':'none';
  const other=document.getElementById('kOther');
  other.style.display=kView==='board'?'none':'block';
  applyBackground();
  if(kView==='table')    { other.innerHTML=tableHTML(); return; }
  if(kView==='calendar') { other.innerHTML=calendarHTML(); return; }
  renderKanban();
}

function renderKanban(){
  const kb=document.getElementById('kanban'), lists=visibleLists();
  const scroll={}; kb.querySelectorAll('.k-col').forEach(el=>scroll[el.dataset.col]=el.querySelector('.k-col-body').scrollTop);
  const typed=document.getElementById('qaTitle')?.value||'', typedProj=val('qaProj');
  kb.innerHTML=lists.map((l,i)=>{
    const all=cardsIn(l.id).filter(inProject), cc=all.filter(cardMatches);
    const over=l.limit&&all.length>l.limit;
    const owner=l.project!==null&&activeProject===null?` <span class="k-owner">${esc(projName(l.project))}</span>`:'';
    return `
      <div class="k-col${over?' over-limit':''}" data-col="${l.id}"
           ondragover="onDO(event)" ondragleave="onDL(event)" ondrop="onDP(event,'${l.id}')">
        <div class="k-col-hd" draggable="true" ondragstart="onListDS(event,'${l.id}')" ondragend="onDE(event)">
          <div class="k-col-title"><div class="kdot" style="background:${l.color}"></div><span>${esc(l.name)}${owner}</span></div>
          <div class="k-col-tools">
            <span class="k-col-count" ${over?'title="Over this list\'s limit"':''}>${cc.length===all.length?all.length:`${cc.length} of ${all.length}`}${l.limit?` / ${l.limit}`:''}</span>
            <button class="k-icon" aria-label="Options for ${esc(l.name)}" onclick="openList('${l.id}')"><i class="fas fa-ellipsis"></i></button>
          </div>
        </div>
        <div class="k-col-body">
          ${cc.map(c=>cardHTML(c,lists[i-1],lists[i+1])).join('')||`<div class="k-empty">Drop a card here</div>`}
        </div>
        ${quickAddIn===l.id?quickAddHTML(l):`<button class="k-add" onclick="startQuickAdd('${l.id}')"><i class="fas fa-plus"></i> Add a card</button>`}
      </div>`;
  }).join('')+`<button class="k-add-list" onclick="addList()"><i class="fas fa-plus"></i> Add another list</button>`;
  kb.querySelectorAll('.k-col').forEach(el=>el.querySelector('.k-col-body').scrollTop=scroll[el.dataset.col]||0);
  const qa=document.getElementById('qaTitle');
  if(qa){ qa.value=typed; if(typedProj) document.getElementById('qaProj').value=typedProj; }
}

function dueBadge(c){
  if(!c.due) return '';
  const s=dueState(c), word={overdue:'Overdue',soon:'Due soon',done:'Done',later:'Due'}[s];
  return `<span class="k-due ${s}"><i class="far fa-clock"></i> ${word} ${niceDay(c.due)}</span>`;
}
const labelChips=c=>(c.labels||[]).map(labelById).filter(Boolean)
  .map(l=>`<span class="k-label" style="background:${l.color}">${esc(l.name)}</span>`).join('');
const memberDots=c=>(c.members||[]).map(memberById).filter(Boolean)
  .map(m=>`<span class="k-who" style="background:${m.color}" title="${esc(m.name)}">${esc(initials(m.name))}</span>`).join('');
function checkCount(c){
  const items=(c.checklists||[]).flatMap(k=>k.items);
  return {done:items.filter(i=>i.done).length,total:items.length};
}

function cardHTML(c,prev,next){
  const ck=checkCount(c), n=(c.comments||[]).length, at=(c.links||[]).length, labels=labelChips(c);
  return `
    <div class="k-card" draggable="true" data-id="${c.id}" tabindex="0" onclick="openCard(${c.id})"
      onkeydown="if(event.key==='Enter'&&event.target===this)openCard(${c.id})" ondragstart="onDS(event)" ondragend="onDE(event)">
      ${c.cover?`<div class="k-cover" style="background:${c.cover}"></div>`:''}
      ${labels?`<div class="k-labels">${labels}</div>`:''}
      <div class="k-card-title">${c.jsonId?`<span class="k-ref">${esc(c.jsonId)}</span> `:''}${esc(c.title)}</div>
      <div class="k-card-foot">
        ${priBadge(c.priority)}
        ${c.cat?`<span class="badge b-func">${esc(typeName(c.cat))}</span>`:''}
        ${c.exec==='automated'?`<span class="badge b-ready"><i class="fas fa-robot"></i>&nbsp;Automated</span>`:''}
        ${activeProject===null&&!isOrphan(c)?`<span class="k-owner">${esc(projName(c.project))}</span>`:''}
      </div>
      ${c.due||ck.total||n||at||(c.members||[]).length?`<div class="k-meta">
        ${dueBadge(c)}
        ${ck.total?`<span title="Checklist items done"><i class="far fa-square-check"></i> ${ck.done}/${ck.total}</span>`:''}
        ${n?`<span title="Comments"><i class="far fa-comment"></i> ${n}</span>`:''}
        ${at?`<span title="Links"><i class="fas fa-paperclip"></i> ${at}</span>`:''}
        <span class="k-people">${memberDots(c)}</span></div>`:''}
      <div class="k-card-move">
        <button class="k-move-btn" ${prev?'':'disabled'} title="${prev?'Move to '+esc(prev.name):'Already in the first list'}"
          onclick="event.stopPropagation();moveCard(${c.id},'${prev?prev.id:''}')">&#8592;</button>
        <button class="k-move-btn" ${next?'':'disabled'} title="${next?'Move to '+esc(next.name):'Already in the last list'}"
          onclick="event.stopPropagation();moveCard(${c.id},'${next?next.id:''}')">&#8594;</button>
      </div>
    </div>`;
}

/* The one place a card changes list, shared by the arrows, drag and drop,
   the card window and automation, so the paths can never drift apart.
   beforeId places it above that card; otherwise it goes to the end. */
function placeCard(c,col,beforeId=null){
  const from=listOf(c);
  const order=cardsIn(col).filter(x=>x.id!==c.id);
  const at=beforeId===null?-1:order.findIndex(x=>x.id===beforeId);
  order.splice(at<0?order.length:at,0,c);
  c.boardCol=col;
  order.forEach((x,i)=>x.pos=i);
  if(from!==col) logCard(c,`Moved from ${listById(from).name} to ${listById(col).name}`);
  return from!==col;
}
function moveCard(id,col,beforeId){
  const c=caseById(id);
  if(!c||!listById(col)||(listOf(c)===col&&beforeId===undefined)) return;
  const moved=placeCard(c,col,beforeId??null);
  if(moved) fireRules('moved',c,col);
  saveStore();
  renderBoards();
  if(moved) toast(`Moved to ${esc(listById(listOf(c)).name)}`,'#16a34a');
}

// ── DRAG AND DROP ─────────────────────────────────────────────────────
let dragList=null;
function onDS(e){
  dragId=e.currentTarget.dataset.id; dragList=null;
  e.stopPropagation();
  e.currentTarget.classList.add('dragging');
  edgeScroll.start();
}
function onListDS(e,id){
  dragList=id; dragId=null;
  e.currentTarget.parentElement.classList.add('dragging');
  edgeScroll.start();
}
function onDE(){
  document.querySelectorAll('.dragging').forEach(el=>el.classList.remove('dragging'));
  edgeScroll.stop(); dragId=null; dragList=null;
}
function onDO(e){e.preventDefault();e.currentTarget.classList.add('over');}
function onDL(e){
  // dragleave also fires when moving onto a child element, which would
  // flicker the highlight, so only clear it when genuinely outside.
  if(!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove('over');
}
function onDP(e,col){
  e.preventDefault();
  e.currentTarget.classList.remove('over');
  edgeScroll.stop();
  if(dragList){
    const r=e.currentTarget.getBoundingClientRect();
    reorderList(dragList,col,e.clientX>r.left+r.width/2);
  }else if(dragId){
    const below=[...e.currentTarget.querySelectorAll('.k-card')].find(el=>{
      const r=el.getBoundingClientRect();
      return el.dataset.id!==dragId&&e.clientY<r.top+r.height/2;});
    moveCard(Number(dragId),col,below?Number(below.dataset.id):null);
  }
  dragId=null; dragList=null;
}

// Scrolls the board sideways while something is held near either edge, so
// a list that is off-screen can still be reached.
const edgeScroll={
  timer:null, x:0,
  start(){
    document.addEventListener('dragover',this.track);
    clearInterval(this.timer);
    this.timer=setInterval(()=>{
      const wrap=document.getElementById('kanbanWrap'); if(!wrap) return;
      const r=wrap.getBoundingClientRect(), zone=90;
      if(this.x>0&&this.x-r.left<zone)       wrap.scrollLeft-=18;
      else if(this.x>0&&r.right-this.x<zone) wrap.scrollLeft+=18;
    },16);
  },
  stop(){
    clearInterval(this.timer); this.timer=null; this.x=0;
    document.removeEventListener('dragover',this.track);
    document.querySelectorAll('.k-col.over').forEach(el=>el.classList.remove('over'));
  },
  track(e){ edgeScroll.x=e.clientX; }
};

// ── LISTS ─────────────────────────────────────────────────────────────
function addList(){
  const name=(prompt('Name of the new list')||'').trim(); if(!name) return;
  boardData().lists.push({id:'list'+newId(),name,color:PALETTE[boardData().lists.length%PALETTE.length],project:activeProject});
  saveStore(); renderBoards();
  const wrap=document.getElementById('kanbanWrap'); wrap.scrollLeft=wrap.scrollWidth;
}
function reorderList(id,targetId,after){
  if(id===targetId) return;
  const ls=boardData().lists, [l]=ls.splice(ls.findIndex(x=>x.id===id),1);
  ls.splice(ls.findIndex(x=>x.id===targetId)+(after?1:0),0,l);
  saveStore(); renderBoards();
}
function shiftList(id,step){
  const ls=visibleLists(), t=ls[ls.findIndex(l=>l.id===id)+step];
  if(t){ reorderList(id,t.id,step>0); openList(id); }
}
const swatches=(current,call)=>`<div class="sw-row">${PALETTE.map(c=>
  `<button class="sw${c===current?' on':''}" style="background:${c}" aria-label="Colour ${c}" onclick="${call(c)}"></button>`).join('')}</div>`;

function openList(id){
  const l=listById(id), n=cardsIn(id).filter(inProject).length, base=BCOLS.some(b=>b.id===id);
  showBoardModal(l.name,`
    <div class="fr">
      <div class="fg"><label class="fl" for="lName">Name</label><input class="fi" id="lName" value="${esc(l.name)}" onchange="editList('${id}','name',this.value)"></div>
      <div class="fg"><label class="fl" for="lLimit">Card limit</label><input class="fi" id="lLimit" type="number" min="0" placeholder="No limit" value="${l.limit||''}" onchange="editList('${id}','limit',this.value)"></div>
    </div>
    <div class="fg"><span class="fl">Colour</span>${swatches(l.color,c=>`editList('${id}','color','${c}')`)}</div>
    <div class="fr">
      <div class="fg"><label class="fl" for="lSort">Sort cards</label><select class="fs" id="lSort" onchange="sortList('${id}',this.value)">
        <option value="">Choose…</option><option value="priority">Priority, critical first</option><option value="due">Due date, soonest first</option><option value="title">Title, A to Z</option></select></div>
      <div class="fg"><label class="fl" for="lMove">Move all ${n} cards to</label><select class="fs" id="lMove" onchange="moveAll('${id}',this.value)">
        <option value="">Choose…</option>${visibleLists().filter(x=>x.id!==id).map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></div>
    </div>
    <div class="cd-row">
      <button class="btn btn-outline" onclick="shiftList('${id}',-1)">← Move list left</button>
      <button class="btn btn-outline" onclick="shiftList('${id}',1)">Move list right →</button>
      <button class="btn btn-outline" onclick="archiveAll('${id}')">Archive all cards</button>
      ${base?'':`<button class="btn btn-ghost" style="color:var(--red)" onclick="deleteList('${id}')">Delete list</button>`}
    </div>
    ${base?'<p class="cd-note">This is one of the original lists. Test runs move cards into Approved and Failed, so it can be renamed but not deleted.</p>':''}`);
}
function editList(id,key,value){
  const l=listById(id);
  if(key==='name'){ if(!value.trim()) return openList(id); l.name=value.trim(); }
  else if(key==='limit') l.limit=Math.max(0,parseInt(value)||0)||null;
  else l[key]=value;
  saveStore(); renderBoards(); openList(id);
}
function sortList(id,by){
  if(!by) return;
  const key={priority:c=>PRIORITY_ORDER[c.priority]??9,due:c=>c.due||'9999',title:c=>(c.title||'').toLowerCase()}[by];
  cardsIn(id).sort((a,b)=>key(a)<key(b)?-1:key(a)>key(b)?1:0).forEach((c,i)=>c.pos=i);
  saveStore(); renderBoards(); closeModal('boardModal');
}
function moveAll(id,to){
  if(!to) return;
  cardsIn(id).filter(inProject).forEach(c=>{ placeCard(c,to); fireRules('moved',c,to); });
  saveStore(); renderBoards(); closeModal('boardModal');
}
function archiveAll(id){
  const cc=cardsIn(id).filter(inProject);
  if(!cc.length||!confirm(`Archive ${cc.length} card${cc.length===1?'':'s'}? They leave the board but stay in Test Cases, and you can bring them back.`)) return;
  cc.forEach(c=>{c.archived=true;logCard(c,'Archived');});
  saveStore(); renderBoards(); closeModal('boardModal');
}
function deleteList(id){
  const cc=store.cases.filter(c=>listOf(c)===id);
  if(!confirm(`Delete the list "${listById(id).name}"?`+(cc.length?`\n\nIts ${cc.length} card${cc.length===1?'':'s'} will move to ${listById('draft').name}.`:''))) return;
  cc.forEach(c=>placeCard(c,'draft'));
  const b=boardData(); b.lists=b.lists.filter(l=>l.id!==id);
  saveStore(); renderBoards(); closeModal('boardModal');
}

// ── QUICK ADD ─────────────────────────────────────────────────────────
function quickAddHTML(l){
  const ps=l.project!==null?store.projects.filter(p=>p.id===l.project):store.projects;
  return `<div class="k-quick">
    ${activeProject===null&&ps.length>1?`<select class="fs" id="qaProj" aria-label="Project">${ps.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select>`:''}
    <textarea class="ft" id="qaTitle" aria-label="Card title" placeholder="Title of the test case" onkeydown="if(event.key==='Enter'){event.preventDefault();quickAdd('${l.id}')}if(event.key==='Escape')startQuickAdd(null)"></textarea>
    <div class="cd-row"><button class="btn btn-green" onclick="quickAdd('${l.id}')">Add card</button><button class="btn btn-ghost" onclick="startQuickAdd(null)">Cancel</button></div></div>`;
}
function startQuickAdd(id){
  quickAddIn=null; renderKanban();            // drops anything half typed elsewhere
  quickAddIn=id; renderKanban();
  document.getElementById('qaTitle')?.focus();
}
// Continues the project's own numbering: after TC-60 comes TC-61. Cases in
// the trash count too, so restoring one never brings back a duplicate ID.
function nextRef(project){
  let best=null;
  [...store.cases,...(store.trash||[])].filter(c=>c.project===project).forEach(c=>{
    const m=/^(.*?)(\d+)$/.exec(c.jsonId||c.externalId||'');
    if(m&&(!best||Number(m[2])>best.n)) best={pre:m[1],n:Number(m[2]),w:m[2].length};
  });
  return best?best.pre+String(best.n+1).padStart(best.w,'0'):'TC-01';
}
function newCase(project,title,extra={}){
  const c={id:store.nextId.case++,project,jsonId:nextRef(project),title,desc:'',priority:'medium',status:'draft',
    cat:'functional',pre:'',steps:'',exp:'',tags:'',date:today(),ai:false,boardCol:'draft',...extra};
  store.cases.push(c); logCard(c,'Created');
  return c;
}
function quickAdd(listId){
  const title=val('qaTitle').trim(); if(!title) return;
  const project=activeProject??listById(listId).project??(Number(val('qaProj'))||store.projects[0]?.id);
  if(!project) return toast('Create a project first','#dc2626');
  const c=newCase(project,title,{boardCol:listId});
  fireRules('created',c);
  saveStore();
  document.getElementById('qaTitle').value='';
  renderBoards(); document.getElementById('qaTitle').focus();
}

// ── TABLE AND CALENDAR VIEWS ──────────────────────────────────────────
function tableHTML(){
  const listIx=c=>boardData().lists.findIndex(l=>l.id===listOf(c));
  const keys={ref:c=>c.jsonId||'',title:c=>(c.title||'').toLowerCase(),list:listIx,priority:c=>PRIORITY_ORDER[c.priority]??9,due:c=>c.due||'9999'};
  const key=keys[tableSort], rows=store.cases.filter(cardMatches).sort((a,b)=>key(a)<key(b)?-1:key(a)>key(b)?1:0);
  const head=[['ref','ID'],['title','Title'],['list','List'],[null,'Labels'],[null,'Members'],['priority','Priority'],['due','Due'],[null,'Checklist']];
  return `<div class="k-table"><table><thead><tr>${head.map(([k,l])=>`<th>${k?`<button class="th-sort${k===tableSort?' on':''}" onclick="tableSort='${k}';renderBoards()">${l}${k===tableSort?' ↓':''}</button>`:l}</th>`).join('')}</tr></thead><tbody>
    ${groupRows(rows,c=>{const ck=checkCount(c);return `<tr class="row-link" tabindex="0" onclick="openCard(${c.id})" onkeydown="if(event.key==='Enter')openCard(${c.id})">
      <td class="k-ref">${esc(c.jsonId||'')}</td><td><strong>${esc(c.title)}</strong></td><td>${esc(listById(listOf(c)).name)}</td>
      <td><div class="k-labels">${labelChips(c)}</div></td><td>${memberDots(c)}</td><td>${priBadge(c.priority)}</td><td>${dueBadge(c)}</td><td>${ck.total?`${ck.done}/${ck.total}`:''}</td></tr>`;},8)
      ||'<tr><td colspan="8"><div class="k-empty">No cards match</div></td></tr>'}</tbody></table></div>`;
}
function calMove(n){
  calMonth=n===0?null:new Date(calMonth.getFullYear(),calMonth.getMonth()+n,1);
  renderBoards();
}
function calendarHTML(){
  if(!calMonth){ const d=new Date(); calMonth=new Date(d.getFullYear(),d.getMonth(),1); }
  const y=calMonth.getFullYear(), m=calMonth.getMonth(), lead=(calMonth.getDay()+6)%7;
  const weeks=Math.ceil((lead+new Date(y,m+1,0).getDate())/7);
  const cards=store.cases.filter(cardMatches), noDate=cards.filter(c=>!c.due).length;
  const cells=Array.from({length:weeks*7},(_,i)=>{
    const d=new Date(y,m,1-lead+i), iso=isoDay(d);
    return `<div class="cal-day${d.getMonth()!==m?' out':''}${iso===today()?' today':''}" ondragover="event.preventDefault()" ondrop="calDrop(event,'${iso}')">
      <span class="cal-n">${d.getDate()}</span>${cards.filter(c=>c.due===iso).map(c=>
        `<button class="cal-card ${dueState(c)}" draggable="true" data-id="${c.id}" ondragstart="dragId='${c.id}'" onclick="openCard(${c.id})" title="${esc(c.title)}">${esc(c.jsonId||'')} ${esc(c.title)}</button>`).join('')}</div>`;});
  return `<div class="cal"><div class="cal-hd"><button class="btn btn-outline" aria-label="Previous month" onclick="calMove(-1)">←</button>
      <strong>${calMonth.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</strong>
      <button class="btn btn-outline" aria-label="Next month" onclick="calMove(1)">→</button><button class="btn btn-ghost" onclick="calMove(0)">Today</button>
      <span class="k-hint">${noDate} card${noDate===1?' has':'s have'} no due date. Drag a card to another day to change its date.</span></div>
    <div class="cal-scroll"><div class="cal-grid">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>`<div class="cal-dow">${d}</div>`).join('')}${cells.join('')}</div></div></div>`;
}
function calDrop(e,iso){
  e.preventDefault(); const c=caseById(Number(dragId)); dragId=null;
  if(!c) return; setDue(c,iso); saveStore(); renderBoards();
}
function setDue(c,iso){ c.due=iso||null; c.dueDone=false; logCard(c,iso?`Due date set to ${niceDay(iso)}`:'Due date removed'); }

// ── CARD WINDOW ───────────────────────────────────────────────────────
let openCardId=null;
function openCard(id){ openCardId=id; renderCard(); openModal('cardModal'); }

/* Applies a change to the open card, then saves and redraws. Half-typed
   text in the other boxes is carried across the redraw. */
function editCard(fn){
  const c=caseById(openCardId); if(!c) return;
  fn(c); saveStore(); renderCard(); renderBoards();
  if(document.getElementById('page-testcases').classList.contains('active')) renderCases();
}
const toggleIn=(c,key,id)=>{const s=new Set(c[key]||[]);s.has(id)?s.delete(id):s.add(id);c[key]=[...s];};

function renderCard(){
  const c=caseById(openCardId), box=document.getElementById('cardBody');
  if(!c){ closeModal('cardModal'); return; }
  const drafts=Object.fromEntries([...box.querySelectorAll('[data-draft]')].map(el=>[el.id,el.value]));
  const b=boardData(), steps=(c.steps||'').split('\n').filter(s=>s.trim());
  const runs=store.runs.filter(r=>r.results?.[c.id]&&r.results[c.id].result!=='pending').slice(-6).reverse();
  const defects=store.defects.filter(d=>d.caseId===c.id);
  const buttons=b.rules.filter(r=>r.on==='button'&&ruleApplies(r,c));
  const me=Number(localStorage.getItem('byb-me'))||'';
  const sec=(icon,title,html)=>`<section class="cd-sec"><h3><i class="${icon}"></i> ${title}</h3>${html}</section>`;
  box.innerHTML=`
    ${c.cover?`<div class="cd-cover" style="background:${c.cover}"></div>`:''}
    <div class="modal-hd"><div class="cd-head"><span class="k-ref">${esc(c.jsonId||'')} · ${esc(projName(c.project))}</span><h2>${esc(c.title)}</h2></div>
      <button class="modal-x" aria-label="Close" onclick="closeModal('cardModal')">✕</button></div>
    <div class="cd-grid"><div class="cd-main">
      ${c.archived?'<p class="cd-note">This card is archived, so it is not on the board.</p>':''}
      ${sec('fas fa-align-left','Test case',`
        <div class="k-card-foot">${priBadge(c.priority)} ${statBadge(c.status)} ${c.cat?`<span class="badge b-func">${esc(typeName(c.cat))}</span>`:''}</div>
        ${c.desc?`<p>${esc(c.desc)}</p>`:''}${c.pre?`<p><strong>Before you start:</strong> ${esc(c.pre)}</p>`:''}
        ${steps.length?`<ol>${steps.map(s=>`<li>${esc(s.replace(/^\s*\d+[.)]\s*/,''))}</li>`).join('')}</ol>`:''}
        ${c.exp?`<div class="exec-expected">${esc(c.exp)}</div>`:''}
        <button class="btn btn-outline" onclick="closeModal('cardModal');openCaseModal(${c.id})"><i class="fas fa-edit"></i> Edit test case</button>`)}
      ${(c.checklists||[]).map(k=>{const d=k.items.filter(i=>i.done).length;return sec('far fa-square-check',esc(k.name),`
        <div class="exec-bar"><div class="exec-bar-fill" style="width:${k.items.length?d/k.items.length*100:0}%"></div></div>
        ${k.items.map(i=>`<div class="ck-item"><label><input type="checkbox" ${i.done?'checked':''} onchange="tickItem(${k.id},${i.id})"><span class="${i.done?'done':''}">${esc(i.t)}</span></label>
          <button class="k-icon" aria-label="Remove item" onclick="editCard(c=>{const k=c.checklists.find(k=>k.id===${k.id});k.items=k.items.filter(i=>i.id!==${i.id})})">✕</button></div>`).join('')}
        <div class="cd-row"><input class="fi" data-draft id="ck${k.id}" aria-label="New checklist item" placeholder="Add an item and press Enter" onkeydown="if(event.key==='Enter')addItem(${k.id})">
          <button class="btn btn-ghost" onclick="if(confirm('Delete this checklist?'))editCard(c=>c.checklists=c.checklists.filter(k=>k.id!==${k.id}))">Delete checklist</button></div>`);}).join('')}
      ${sec('fas fa-paperclip','Links',`${(c.links||[]).map(l=>`<div class="ck-item"><a href="${esc(webUrl(l.url)||'#')}" target="_blank" rel="noopener noreferrer">${esc(l.name)}</a>
          <button class="k-icon" aria-label="Remove link" onclick="editCard(c=>c.links=c.links.filter(l=>l.id!==${l.id}))">✕</button></div>`).join('')}
        <div class="cd-row"><input class="fi" data-draft id="cdUrl" aria-label="Link address" placeholder="Paste a link to a screenshot, video or ticket"><input class="fi" data-draft id="cdUrlName" aria-label="Link name" placeholder="Name (optional)"><button class="btn btn-outline" onclick="addLink()">Add</button></div>`)}
      ${runs.length?sec('fas fa-play','Results',runs.map(r=>{const v=r.results[c.id];return `<div class="ck-item"><span>${esc(r.name)}${v.note?`<br><small>${esc(v.note)}</small>`:''}</span><span class="run-result rr-${esc(v.result)}">${esc(v.result)}</span></div>`;}).join('')):''}
      ${defects.length?sec('fas fa-bug','Defects',defects.map(d=>`<div class="ck-item"><span>${bugRef(d)} ${esc(d.title||'Untitled bug')}</span>${defStatBadge(d.status)}</div>`).join('')):''}
      ${sec('far fa-comment','Comments',`
        <div class="cd-row"><select class="fs" style="width:auto" aria-label="Commenting as" onchange="localStorage.setItem('byb-me',this.value)"><option value="">No name</option>${b.members.map(m=>`<option value="${m.id}"${m.id===me?' selected':''}>${esc(m.name)}</option>`).join('')}</select></div>
        <textarea class="ft" data-draft id="cdComment" aria-label="Comment" placeholder="Write a comment"></textarea>
        <div class="cd-row"><button class="btn btn-green" onclick="addComment()">Comment</button></div>
        ${(c.comments||[]).map(m=>`<div class="cm"><strong>${esc(m.by||'No name')}</strong> <small>${new Date(m.at).toLocaleString()}</small>
          <button class="k-icon" aria-label="Delete comment" onclick="if(confirm('Delete this comment?'))editCard(c=>c.comments=c.comments.filter(m=>m.id!==${m.id}))">✕</button><p>${esc(m.text)}</p></div>`).join('')}`)}
      ${(c.log||[]).length?`<details class="cd-sec"><summary>Activity</summary>${c.log.map(l=>`<div class="cm"><small>${new Date(l.at).toLocaleString()}</small> ${esc(l.text)}</div>`).join('')}</details>`:''}
    </div>
    <aside class="cd-side">
      <div><label class="fl" for="cdList">List</label><select class="fs" id="cdList" onchange="moveCard(${c.id},this.value);renderCard()">${boardData().lists.filter(l=>l.project===null||l.project===c.project).map(l=>`<option value="${l.id}"${l.id===listOf(c)?' selected':''}>${esc(l.name)}</option>`).join('')}</select></div>
      <div><span class="fl">Labels</span><div class="pick">${b.labels.map(l=>`<button class="k-label pickable${(c.labels||[]).includes(l.id)?' on':''}" aria-pressed="${(c.labels||[]).includes(l.id)}" style="background:${l.color}" onclick="toggleLabel(${l.id})">${esc(l.name)}</button>`).join('')}</div></div>
      <div><span class="fl">Members</span><div class="pick">${b.members.map(m=>`<button class="mem${(c.members||[]).includes(m.id)?' on':''}" aria-pressed="${(c.members||[]).includes(m.id)}" onclick="editCard(c=>toggleIn(c,'members',${m.id}))">${esc(m.name)}</button>`).join('')||'<small>No members yet.</small>'}</div>
        <button class="btn btn-ghost" onclick="closeModal('cardModal');openManage()">Edit labels and members</button></div>
      <div class="fr"><div><label class="fl" for="cdStart">Start</label><input class="fi" type="date" id="cdStart" value="${esc(c.start||'')}" onchange="editCard(c=>c.start=this.value||null)"></div>
        <div><label class="fl" for="cdDue">Due</label><input class="fi" type="date" id="cdDue" value="${esc(c.due||'')}" onchange="editCard(c=>setDue(c,this.value))"></div></div>
      ${c.due?`<label class="ck-item"><span><input type="checkbox" ${c.dueDone?'checked':''} onchange="tickDue(this.checked)"> Mark as done</span>${dueBadge(c)}</label>`:''}
      <div><label class="fl" for="cdExec">How it is tested</label><select class="fs" id="cdExec" onchange="editCard(c=>c.exec=this.value)"><option value="manual">Manual</option><option value="automated"${c.exec==='automated'?' selected':''}>Automated</option></select></div>
      <div><span class="fl">Cover</span>${swatches(c.cover,x=>`editCard(c=>c.cover=c.cover==='${x}'?null:'${x}')`)}</div>
      <div class="cd-actions">
        ${buttons.map(r=>`<button class="btn btn-green" onclick="pressRule(${r.id})"><i class="fas fa-bolt"></i> ${esc(r.name)}</button>`).join('')}
        <button class="btn btn-outline" onclick="addChecklist()"><i class="far fa-square-check"></i> Add checklist</button>
        <button class="btn btn-outline" onclick="raiseFromCard()"><i class="fas fa-bug"></i> Raise a defect</button>
        <button class="btn btn-outline" onclick="closeModal('cardModal');cloneCase(${c.id})"><i class="fas fa-copy"></i> Copy card</button>
        <button class="btn btn-outline" onclick="editCard(c=>{c.archived=!c.archived;logCard(c,c.archived?'Archived':'Returned to the board')})"><i class="fas fa-box-archive"></i> ${c.archived?'Return to board':'Archive'}</button>
        <button class="btn btn-ghost" style="color:var(--red)" onclick="delCase(${c.id});renderCard()"><i class="fas fa-trash"></i> Move to trash</button>
      </div>
    </aside></div>`;
  Object.entries(drafts).forEach(([id,v])=>{const el=document.getElementById(id);if(el)el.value=v;});
}
const takeDraft=id=>{const el=document.getElementById(id),v=el.value.trim();el.value='';return v;};
function toggleLabel(id){ editCard(c=>{ toggleIn(c,'labels',id); if(c.labels.includes(id)) fireRules('label',c,id); }); }
function tickDue(on){ editCard(c=>{ c.dueDone=on; if(on) fireRules('dueDone',c); }); }
function addChecklist(){
  const name=(prompt('Name of the checklist','Checklist')||'').trim(); if(!name) return;
  editCard(c=>c.checklists=[...(c.checklists||[]),{id:newId(),name,items:[]}]);
}
function addItem(kid){
  const t=takeDraft('ck'+kid); if(!t) return;
  editCard(c=>c.checklists.find(k=>k.id===kid).items.push({id:newId(),t,done:false}));
  document.getElementById('ck'+kid).focus();
}
function tickItem(kid,iid){
  editCard(c=>{
    const i=c.checklists.find(k=>k.id===kid).items.find(i=>i.id===iid); i.done=!i.done;
    const n=checkCount(c); if(i.done&&n.done===n.total) fireRules('checklist',c);
  });
}
function addLink(){
  const url=webUrl(val('cdUrl').trim());
  if(!url) return toast('Paste a full link starting with https://','#dc2626');
  const name=takeDraft('cdUrlName')||url.replace(/^https?:\/\//,'').slice(0,60); takeDraft('cdUrl');
  editCard(c=>c.links=[...(c.links||[]),{id:newId(),name,url}]);
}
function addComment(){
  const text=takeDraft('cdComment'); if(!text) return;
  const by=memberById(Number(localStorage.getItem('byb-me')))?.name||'';
  editCard(c=>c.comments=[{id:newId(),by,at:new Date().toISOString(),text},...(c.comments||[])]);
}
// One open defect per case is enough: a second failure is the same bug
// until somebody closes it.
function raiseDefect(c,actual=''){
  if(store.defects.some(d=>d.caseId===c.id&&d.status!=='closed')) return null;
  const d={id:store.nextId.defect++,title:c.title,severity:c.priority||'medium',status:'open',project:c.project,
    caseId:c.id,desc:c.steps||'',exp:c.exp||'',actual,found:today()};
  store.defects.push(d); logCard(c,`Raised ${bugRef(d)}`);
  return d;
}
function raiseFromCard(){
  let d; editCard(c=>d=raiseDefect(c));
  renderDefects(); renderBugSheet();
  toast(d?`${bugRef(d)} raised ✓`:'This card already has an open defect',d?'#16a34a':'#6b7280');
}

// ── SHARED WINDOW, LABELS AND MEMBERS, ARCHIVE ────────────────────────
function showBoardModal(title,html){
  document.getElementById('boardModalTitle').textContent=title;
  document.getElementById('boardModalBody').innerHTML=html;
  if(!document.getElementById('boardModal').classList.contains('open')) openModal('boardModal');
}
function openManage(){
  const b=boardData();
  const rows=(key,items)=>items.map(x=>`<div class="mg-row"><input class="fi" value="${esc(x.name)}" aria-label="Name" onchange="editTag('${key}',${x.id},'name',this.value)">
    ${swatches(x.color,c=>`editTag('${key}',${x.id},'color','${c}')`)}<button class="k-icon" aria-label="Delete ${esc(x.name)}" onclick="delTag('${key}',${x.id})">✕</button></div>`).join('');
  showBoardModal('Labels and members',`
    <h3 class="mg-h">Labels</h3>${rows('labels',b.labels)}<button class="btn btn-outline" onclick="addTag('labels')"><i class="fas fa-plus"></i> Add label</button>
    <h3 class="mg-h">Members</h3>${rows('members',b.members)}<button class="btn btn-outline" onclick="addTag('members')"><i class="fas fa-plus"></i> Add member</button>
    <p class="cd-note">Members are names you can put on cards. They are not accounts, so nobody is invited or notified.</p>`);
}
function addTag(key){
  const name=(prompt(key==='labels'?'Name of the label':'Name of the member')||'').trim(); if(!name) return;
  const xs=boardData()[key]; xs.push({id:newId(),name,color:PALETTE[xs.length%PALETTE.length]});
  saveStore(); renderBoards(); openManage();
}
function editTag(key,id,field,value){
  if(value.trim()) boardData()[key].find(x=>x.id===id)[field]=value.trim();
  saveStore(); renderBoards(); openManage();
}
function delTag(key,id){
  const x=boardData()[key].find(x=>x.id===id);
  if(!confirm(`Delete "${x.name}"? It will be removed from every card.`)) return;
  boardData()[key]=boardData()[key].filter(x=>x.id!==id);
  store.cases.forEach(c=>{if(c[key])c[key]=c[key].filter(v=>v!==id);});
  saveStore(); renderBoards(); openManage();
}
function openArchive(){
  const cc=store.cases.filter(c=>c.archived&&inProject(c));
  showBoardModal('Archived cards',cc.map(c=>`<div class="ck-item"><span><span class="k-ref">${esc(c.jsonId||'')}</span> ${esc(c.title)}</span>
    <button class="btn btn-outline" onclick="unarchive(${c.id})">Return to board</button></div>`).join('')
    ||'<p class="cd-note">Nothing is archived. Archiving takes a card off the board but keeps it in Test Cases.</p>');
}
function unarchive(id){ const c=caseById(id); c.archived=false; logCard(c,'Returned to the board'); saveStore(); renderBoards(); openArchive(); }

// ── BACKGROUNDS ───────────────────────────────────────────────────────
// Scenes are drawn here as small SVGs, so there is nothing to download.
const svgBg=(body,sky)=>`url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1600 900' preserveAspectRatio='xMidYMid slice'><defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${sky[0]}'/><stop offset='1' stop-color='${sky[1]}'/></linearGradient></defs><rect width='1600' height='900' fill='url(#g)'/>${body}</svg>`)}")`;
const stars=Array.from({length:90},(_,i)=>`<circle cx='${(i*397)%1600}' cy='${(i*211)%620}' r='${1+i%3*0.7}' fill='#fff' opacity='${0.35+i%5*0.12}'/>`).join('');
const BACKGROUNDS={
  leaf:['Forest green','#166534'],ocean:['Ocean blue','#1e5a8a'],plum:['Plum','#6b2f6b'],clay:['Clay','#9a4a2f'],slate:['Slate','#334155'],sand:['Sand','#d6c7a8'],
  dawn:['Dawn','linear-gradient(135deg,#f9a8a8,#fcd38d)'],lagoon:['Lagoon','linear-gradient(135deg,#0f766e,#38bdf8)'],dusk:['Dusk','linear-gradient(135deg,#312e81,#be5a83)'],mint:['Mint','linear-gradient(135deg,#bbf7d0,#5eead4)'],
  hills:['Hills',svgBg("<circle cx='1180' cy='250' r='80' fill='#fff3c4'/><path d='M0 560 Q300 380 640 540 T1240 500 T1600 560 V900 H0Z' fill='#7fb08a'/><path d='M0 680 Q400 520 820 670 T1600 640 V900 H0Z' fill='#4b8a5f'/><path d='M0 790 Q500 680 960 790 T1600 760 V900 H0Z' fill='#2b6245'/>",['#a9d6ee','#eaf6e6'])],
  peaks:['Mountains',svgBg("<path d='M0 700 L320 330 L560 610 L860 240 L1180 620 L1370 430 L1600 690 V900 H0Z' fill='#5b7089'/><path d='M860 240 L770 352 L835 335 L870 380 L915 330 L952 350Z M320 330 L246 416 L305 400 L340 430 L388 409Z' fill='#f1f5f9'/><path d='M0 790 L420 610 L820 780 L1220 640 L1600 790 V900 H0Z' fill='#33475c'/>",['#f6c9a8','#d8dff0'])],
  night:['Night sky',svgBg(stars+"<circle cx='1280' cy='190' r='62' fill='#f1f0d8'/><path d='M0 760 Q420 610 860 750 T1600 700 V900 H0Z' fill='#0b1a2e'/>",['#0c1445','#33407a'])],
  waves:['Waves',svgBg("<path d='M0 420 Q200 340 400 420 T800 420 T1200 420 T1600 420 V900 H0Z' fill='#4aa3c4'/><path d='M0 560 Q200 480 400 560 T800 560 T1200 560 T1600 560 V900 H0Z' fill='#2b7ea6'/><path d='M0 710 Q200 630 400 710 T800 710 T1200 710 T1600 710 V900 H0Z' fill='#175a80'/>",['#d9f1f7','#8fcfe0'])],
};
const bgKey=()=>activeProject===null?'all':String(activeProject);
// A project without its own background uses the one set for all projects.
const currentBg=()=>{const s=boardData().bg,k=bgKey();return (k in s?s[k]:s.all)||null;};
function bgCss(bg){
  if(!bg) return '';
  if(BACKGROUNDS[bg.preset]) return BACKGROUNDS[bg.preset][1];
  if(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(bg.image||'')) return `url("${bg.image}")`;
  const u=webUrl(bg.image||''); return u?`url("${u.replace(/["\\()]/g,encodeURIComponent)}")`:'';
}
function applyBackground(){
  const bg=currentBg(), css=bgCss(bg), all=!!(css&&bg.everywhere);
  const paint=(el,on)=>{el.style.background=on?css:'';if(on){el.style.backgroundSize='cover';el.style.backgroundPosition='center';}};
  const board=document.querySelector('#page-boards > .section');
  paint(document.querySelector('.main'),all);
  paint(board,!!css&&!all);
  board.classList.toggle('has-bg',!!css);
  board.classList.toggle('see-through',all);
}
function openBackgrounds(){
  const bg=currentBg(), where=activeProject===null?'all projects':projName(activeProject);
  showBoardModal('Change background',`
    <p class="cd-note">Background for ${esc(where)}.</p>
    <div class="bg-grid">${Object.entries(BACKGROUNDS).map(([k,[name,css]])=>`<button class="bg-tile${bg?.preset===k?' on':''}" onclick="setBackground({preset:'${k}'})"><span style="background:${esc(css)};background-size:cover;background-position:center"></span>${name}</button>`).join('')}</div>
    <div class="fg"><label class="fl" for="bgUrl">Use a picture from a link</label><div class="cd-row"><input class="fi" id="bgUrl" placeholder="https://…"><button class="btn btn-outline" onclick="bgFromLink()">Use</button></div></div>
    <div class="fg"><label class="fl" for="bgFile">Use a picture from this device</label><input type="file" id="bgFile" accept="image/*" onchange="bgFromFile(this)"></div>
    <label class="cd-row"><input type="checkbox" ${bg?.everywhere?'checked':''} ${bg?'':'disabled'} onchange="setBackground({everywhere:this.checked})"> Show it behind every page, not only the board</label>
    <div class="mf"><button class="btn btn-ghost" onclick="clearBackground()">Remove background</button><button class="btn btn-green" onclick="closeModal('boardModal')">Done</button></div>`);
}
function setBackground(change){
  const b=boardData(), old=currentBg();
  b.bg[bgKey()]='everywhere' in change?{...old,...change}:{everywhere:!!old?.everywhere,...change};
  saveStore(); applyBackground(); openBackgrounds();
}
function clearBackground(){
  const s=boardData().bg;
  if(activeProject===null) delete s.all; else s[bgKey()]=null;   // null: none, even if all projects have one
  saveStore(); applyBackground(); openBackgrounds();
}
function bgFromLink(){
  const u=webUrl(val('bgUrl').trim()); if(!u) return toast('Paste a full link starting with https://','#dc2626');
  const img=new Image();
  img.onload=()=>setBackground({image:u});
  img.onerror=()=>toast('That link did not open as a picture','#dc2626');
  img.src=u;
}
// Pictures are saved inside the tool's own data, which is sent in full on
// every save, so they are shrunk hard before being stored.
function bgFromFile(input){
  const file=input.files[0]; if(!file) return;
  const img=new Image(), src=URL.createObjectURL(file);
  img.onerror=()=>{URL.revokeObjectURL(src);toast('That file did not open as a picture','#dc2626');};
  img.onload=()=>{
    URL.revokeObjectURL(src);
    let size=1600,q=.75,out;
    do{
      const k=Math.min(1,size/Math.max(img.width,img.height)), cv=document.createElement('canvas');
      cv.width=Math.round(img.width*k); cv.height=Math.round(img.height*k);
      const x=cv.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,cv.width,cv.height); x.drawImage(img,0,0,cv.width,cv.height);
      out=cv.toDataURL('image/jpeg',q); size*=.8; q=Math.max(.5,q-.08);
    }while(out.length>300000&&size>400);
    setBackground({image:out});
  };
  img.src=src;
}

// ── AUTOMATION RULES ──────────────────────────────────────────────────
// "When this happens, do that." Rules run in the open page, so the due
// date ones are checked when the tool is opened and every ten minutes.
const listPairs=()=>boardData().lists.filter(l=>l.project===null||activeProject===null||l.project===activeProject).map(l=>[l.id,l.name]);
const labelPairs=()=>boardData().labels.map(l=>[l.id,l.name]);
const RESULTS=[['failed','Failed'],['passed','Passed'],['blocked','Blocked'],['skipped','Skipped']];
const TRIGGERS={
  result:['a test result is recorded as',()=>RESULTS], moved:['a card is moved to',listPairs], created:['a card is created'],
  label:['a label is added:',labelPairs], checklist:['every checklist item is ticked'], dueDone:['the due date is marked done'],
  overdue:['a card becomes overdue'], dueSoon:['a card is due within 2 days'], button:['I press a button on the card'],
};
const ACTIONS={
  move:['move the card to',listPairs], defect:['raise a defect'], addLabel:['add the label',labelPairs], removeLabel:['remove the label',labelPairs],
  assign:['add the member',()=>boardData().members.map(m=>[m.id,m.name])],
  priority:['set the priority to',()=>['critical','high','medium','low'].map(p=>[p,p])],
  due:['set the due date to',()=>[[0,'today'],[1,'tomorrow'],[3,'in 3 days'],[7,'in 7 days'],[14,'in 14 days']]],
  dueDone:['mark the due date done'], checklist:['add a checklist with these items','text'], comment:['add the comment','text'], archive:['archive the card'],
};
const part=(defs,kind,v)=>{
  const [text,opts]=defs[kind]; if(!opts) return text;
  if(opts==='text') return `${text}: "${v}"`;
  return `${text} ${opts().find(([k])=>String(k)===String(v))?.[1]??listById(v)?.name??'(deleted)'}`;
};
const ruleText=r=>`When ${part(TRIGGERS,r.on,r.value)}, ${r.actions.map(a=>part(ACTIONS,a.do,a.value)).join(', then ')}.`;
const ruleApplies=(r,c)=>r.enabled!==false&&(r.project===null||r.project===c.project);

/* Callers save afterwards. A rule can set off another rule, so depth stops
   two rules that undo each other from going round for ever. */
function fireRules(on,c,value,extra={},depth=0){
  if(depth>3) return;
  boardData().rules.filter(r=>r.on===on&&ruleApplies(r,c)&&(!TRIGGERS[on][1]||String(r.value)===String(value)))
    .forEach(r=>runRule(r,c,extra,depth));
}
function runRule(r,c,extra={},depth=0){
  logCard(c,`Automation: ${r.name}`);
  r.actions.forEach(a=>{
    const id=Number(a.value);
    if(a.do==='move'&&listById(a.value)&&listOf(c)!==a.value){ placeCard(c,a.value); fireRules('moved',c,a.value,extra,depth+1); }
    if(a.do==='defect') raiseDefect(c,extra.note||'');
    if(a.do==='addLabel'&&labelById(id)&&!(c.labels||[]).includes(id)){ c.labels=[...(c.labels||[]),id]; fireRules('label',c,id,extra,depth+1); }
    if(a.do==='removeLabel') c.labels=(c.labels||[]).filter(l=>l!==id);
    if(a.do==='assign'&&memberById(id)) c.members=[...new Set([...(c.members||[]),id])];
    if(a.do==='priority') c.priority=a.value;
    if(a.do==='due') setDue(c,dayFrom(id));
    if(a.do==='dueDone'&&c.due&&!c.dueDone){ c.dueDone=true; fireRules('dueDone',c,undefined,extra,depth+1); }
    if(a.do==='checklist') c.checklists=[...(c.checklists||[]),{id:newId(),name:'Checklist',items:a.value.split(',').map(t=>t.trim()).filter(Boolean).map(t=>({id:newId(),t,done:false}))}];
    if(a.do==='comment') c.comments=[{id:newId(),by:'Automation',at:new Date().toISOString(),text:a.value},...(c.comments||[])];
    if(a.do==='archive') c.archived=true;
  });
}
function pressRule(id){ const r=boardData().rules.find(r=>r.id===id); editCard(c=>runRule(r,c)); toast(`${esc(r.name)} ✓`,'#16a34a'); }

// Called wherever a run records a result, after the case's list is updated.
function resultRecorded(c,result,note,fromCol){
  if(fromCol!==undefined&&fromCol!==listOf(c)){
    logCard(c,`Test ${result}: moved to ${listById(listOf(c)).name}`); fireRules('moved',c,listOf(c));
  }
  fireRules('result',c,result,{note});
}
// Each due date sets a rule off once, remembered on the card.
function runDueRules(){
  let ran=false;
  const rules=boardData().rules.filter(r=>r.on==='overdue'||r.on==='dueSoon');
  store.cases.filter(c=>c.due&&!c.dueDone&&!c.archived).forEach(c=>rules.forEach(r=>{
    const s=dueState(c), hit=r.on==='overdue'?s==='overdue':s==='soon', due=c.due;
    if(!hit||!ruleApplies(r,c)||c.ruleRan?.[r.id]===due) return;
    c.ruleRan={...c.ruleRan,[r.id]:due}; runRule(r,c); ran=true;
  }));
  if(ran){ saveStore(); renderBoards(); }
}

let ruleDraft=null;
const RECIPES=[
  ['Raise a defect when a test fails',{on:'result',value:'failed',actions:[{do:'defect'}]}],
  ['Move to Ready when the checklist is done',{on:'checklist',actions:[{do:'move',value:'ready'}]}],
  ['Mark blocked tests',{on:'result',value:'blocked',actions:[{do:'addLabel',value:3}]}],
];
function openAutomation(){
  const rules=boardData().rules.filter(r=>r.project===null||activeProject===null||r.project===activeProject);
  const pick=(id,opts,v,change,label)=>opts==='text'?`<input class="fi" value="${esc(v||'')}" aria-label="${label}" placeholder="${id==='checklist'?'First item, second item':'Text'}" onchange="${change}">`
    :`<select class="fs" aria-label="${label}" onchange="${change}">${opts().map(([k,l])=>`<option value="${k}"${String(k)===String(v)?' selected':''}>${esc(l)}</option>`).join('')||'<option value="">Nothing to choose yet</option>'}</select>`;
  const kinds=(defs,v)=>Object.entries(defs).map(([k,[t]])=>`<option value="${k}"${k===v?' selected':''}>${t}</option>`).join('');
  const d=ruleDraft;
  showBoardModal('Automation',d?`
    <div class="fg"><label class="fl" for="rnName">Name</label><input class="fi" id="rnName" value="${esc(d.name)}" placeholder="e.g. Raise a defect when a test fails" onchange="ruleDraft.name=this.value"></div>
    <span class="fl">When</span><div class="ru"><select class="fs" aria-label="When" onchange="setTrigger(this.value)">${kinds(TRIGGERS,d.on)}</select>${TRIGGERS[d.on][1]?pick(d.on,TRIGGERS[d.on][1],d.value,'ruleDraft.value=this.value','Which one'):''}</div>
    <span class="fl">Then</span>${d.actions.map((a,i)=>`<div class="ru"><select class="fs" aria-label="Then" onchange="setAction(${i},this.value)">${kinds(ACTIONS,a.do)}</select>${ACTIONS[a.do][1]?pick(a.do,ACTIONS[a.do][1],a.value,`ruleDraft.actions[${i}].value=this.value`,'Which one'):''}
      ${d.actions.length>1?`<button class="k-icon" aria-label="Remove step" onclick="ruleDraft.actions.splice(${i},1);openAutomation()">✕</button>`:''}</div>`).join('')}
    <button class="btn btn-ghost" onclick="ruleDraft.actions.push({do:'comment',value:''});openAutomation()"><i class="fas fa-plus"></i> Add another step</button>
    <p class="cd-note">Applies to ${activeProject===null?'every project':esc(projName(activeProject))}.</p>
    <div class="mf"><button class="btn btn-outline" onclick="ruleDraft=null;openAutomation()">Cancel</button><button class="btn btn-green" onclick="saveRule()">Save rule</button></div>`
  :`${rules.map(r=>`<div class="ck-item"><label><input type="checkbox" ${r.enabled!==false?'checked':''} aria-label="Rule on" onchange="toggleRule(${r.id},this.checked)"><span><strong>${esc(r.name)}</strong><br><small>${esc(ruleText(r))} ${r.project===null?'Every project.':esc(projName(r.project))+' only.'}</small></span></label>
      <button class="k-icon" aria-label="Delete rule" onclick="deleteRule(${r.id})">✕</button></div>`).join('')||'<p class="cd-note">No rules yet. A rule does a step for you, such as raising a defect whenever a test fails.</p>'}
    <div class="cd-row"><button class="btn btn-green" onclick="startRule()"><i class="fas fa-plus"></i> New rule</button></div>
    <h3 class="mg-h">Start from an example</h3><div class="cd-row">${RECIPES.map(([n],i)=>`<button class="btn btn-outline" onclick="startRule(${i})">${n}</button>`).join('')}</div>
    <p class="cd-note">Rules run while the tool is open. Due date rules are checked when you open it.</p>`);
}
function startRule(i){
  const [name,r]=RECIPES[i]||['',{on:'result',value:'failed',actions:[{do:'defect'}]}];
  ruleDraft={name,value:null,...structuredClone(r)}; openAutomation();
}
const firstOf=opts=>opts==='text'?'':opts?String(opts()[0]?.[0]??''):null;
function setTrigger(on){ ruleDraft.on=on; ruleDraft.value=firstOf(TRIGGERS[on][1]); openAutomation(); }
function setAction(i,kind){ ruleDraft.actions[i]={do:kind,value:firstOf(ACTIONS[kind][1])}; openAutomation(); }
function saveRule(){
  const d=ruleDraft;
  if([d.value!==null||!TRIGGERS[d.on][1],...d.actions.map(a=>!ACTIONS[a.do][1]||String(a.value??'').trim()!=='')].includes(false)
     ||(TRIGGERS[d.on][1]&&d.value==='')) return toast('Fill in every part of the rule first','#dc2626');
  const r={...d,id:newId(),project:activeProject,enabled:true};
  r.name=d.name.trim()||ruleText(r).slice(0,60);
  boardData().rules.push(r); ruleDraft=null;
  saveStore(); openAutomation(); runDueRules();
}
function toggleRule(id,on){ boardData().rules.find(r=>r.id===id).enabled=on; saveStore(); }
function deleteRule(id){ if(!confirm('Delete this rule?')) return; const b=boardData(); b.rules=b.rules.filter(r=>r.id!==id); saveStore(); openAutomation(); }

// ── AUTOMATED TEST RESULTS ────────────────────────────────────────────
// Reads JUnit XML, the report format nearly every test runner can write,
// and records it as a test run beside the manual ones.
let autoTests=null;
function openAutoImport(){
  if(!store.projects.length) return toast('Create a project first','#dc2626');
  autoTests=null;
  showBoardModal('Import automated results',`
    <div class="fg"><label class="fl" for="arProj">Project</label><select class="fs" id="arProj" onchange="previewAuto()"></select></div>
    <div class="fg"><label class="fl" for="arFile">Results file (JUnit XML)</label><input type="file" id="arFile" accept=".xml,text/xml,application/xml" multiple onchange="readAuto(this)"></div>
    <details class="cd-note"><summary>How to get this file</summary><p>pytest: <code>pytest --junitxml=results.xml</code></p><p>Playwright: <code>npx playwright test --reporter=junit</code></p><p>Cypress: <code>npx cypress run --reporter junit</code></p><p>Put the test case ID in the test's name, such as <code>test_tc_31_login</code>, and its result goes to TC-31.</p></details>
    <div id="arPreview"></div>`);
  fillProjSel('arProj');
}
function parseJUnit(text){
  const doc=new DOMParser().parseFromString(text,'text/xml');
  if(doc.querySelector('parsererror')) throw new Error('not XML');
  return [...doc.querySelectorAll('testcase')].map(t=>{
    const bad=t.querySelector('failure,error');
    return {name:t.getAttribute('name')||'Unnamed test',suite:t.getAttribute('classname')||'',
      result:bad?'failed':t.querySelector('skipped')?'skipped':'passed',
      note:bad?(bad.getAttribute('message')||bad.textContent||'').trim().slice(0,500):''};
  });
}
async function readAuto(input){
  try{
    const texts=await Promise.all([...input.files].map(f=>f.text()));
    autoTests=texts.flatMap(parseJUnit);
    if(!autoTests.length) throw new Error('no tests');
  }catch(e){ autoTests=null; input.value=''; toast('No test results found. Choose a JUnit XML file.','#dc2626'); }
  previewAuto();
}
const plain=s=>s.replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/^test[\s_-]+/,'').replace(/[^a-z0-9]+/g,' ').trim();
const refKey=(l,n)=>l.toUpperCase()+Number(n);
/* Finds the case a test belongs to: one created from it earlier, then an
   ID in its name (TC-31, tc_31 and TC031 all mean TC-31), then its title. */
function matchTests(tests,project){
  const cases=store.cases.filter(c=>c.project===project), refs=new Map();
  cases.forEach(c=>{const m=/^([A-Za-z]+)[-_ ]?(\d+)$/.exec(c.jsonId||'');if(m)refs.set(refKey(m[1],m[2]),c);});
  return tests.map(t=>{
    const key=`${t.suite}::${t.name}`;
    const ids=[...t.name.replace(/([a-z])([A-Z])/g,'$1 $2').matchAll(/(?<![A-Za-z])([A-Za-z]+)[-_ ]?(\d+)(?!\d)/g)];
    const c=cases.find(c=>c.autoName===key)||ids.map(m=>refs.get(refKey(m[1],m[2]))).find(Boolean)
      ||cases.find(c=>plain(c.title||'')===plain(t.name));
    return {...t,key,case:c||null};
  });
}
function previewAuto(){
  const box=document.getElementById('arPreview'), project=Number(val('arProj'));
  if(!autoTests||!project){ box.innerHTML=autoTests?'<p class="cd-note">Choose a project to continue.</p>':''; return; }
  const m=matchTests(autoTests,project), n=r=>m.filter(t=>t.result===r).length, un=m.filter(t=>!t.case);
  box.innerHTML=`
    <p><strong>${m.length} tests:</strong> ${n('passed')} passed, ${n('failed')} failed, ${n('skipped')} skipped.</p>
    <p>${m.length-un.length} match a test case in ${esc(projName(project))}. ${un.length} do not.</p>
    ${un.length?`<label class="cd-row"><input type="checkbox" id="arCreate" checked> Create a test case for each test that does not match</label>
      <div class="fg"><label class="fl" for="arType">Test type for the new cases</label><select class="fs" id="arType">${typeOptions()}</select></div>
      <details class="cd-note"><summary>Show them</summary>${un.slice(0,200).map(t=>`<div>${esc(t.name)}</div>`).join('')}</details>`:''}
    <div class="fr"><div class="fg"><label class="fl" for="arName">Run name</label><input class="fi" id="arName" value="Automated run ${today()}"></div>
      <div class="fg"><label class="fl" for="arBuild">Build under test</label><input class="fi" id="arBuild" placeholder="e.g. v1.2"></div></div>
    <div class="mf"><button class="btn btn-green" onclick="saveAuto()">Import results</button></div>`;
  if(un.length) document.getElementById('arType').value='functional';
}
function saveAuto(){
  const project=Number(val('arProj')), create=document.getElementById('arCreate')?.checked, at=new Date().toISOString();
  const tests=matchTests(autoTests,project), rank={failed:3,passed:2,skipped:1}, results={}, made=[];
  tests.forEach(t=>{
    if(!t.case){
      if(!create) return;
      // Two tests in the file can share a name; they share a case too.
      t.case=made.find(c=>c.autoName===t.key);
      if(!t.case) made.push(t.case=newCase(project,t.name.replace(/^test[\s_-]+/,'').replace(/_/g,' '),{desc:`Automated test: ${t.suite?t.suite+' · ':''}${t.name}`,autoName:t.key,cat:val('arType')||'functional'}));
    }
    t.case.exec='automated';
    // Several tests can cover one case. One failure fails the case.
    const old=results[t.case.id];
    if(!old||rank[t.result]>rank[old.result]) results[t.case.id]={result:t.result,note:t.note,at};
  });
  const ids=Object.keys(results).map(Number);
  if(!ids.length) return toast('None of these tests match a test case','#dc2626');
  const run={id:store.nextId.run++,name:val('arName').trim()||'Automated run',project,build:val('arBuild').trim(),env:'',date:today(),
    status:ids.some(i=>results[i].result==='failed')?'failed':'passed',kind:'automated',caseIds:ids,results};
  store.runs.push(run);
  made.forEach(c=>fireRules('created',c));
  ids.forEach(i=>{
    const c=caseById(i), {result,note}=results[i], from=listOf(c);
    if(result!=='skipped'){ c.status=c.boardCol=result==='passed'?'approved':'failed'; }
    resultRecorded(c,result,note,from);
  });
  autoTests=null; saveStore(); closeModal('boardModal');
  followProject(project); renderRuns(); renderCases(); renderBoards(); renderDefects(); renderBugSheet(); renderDash();
  toast(`Imported results for ${ids.length} test case${ids.length===1?'':'s'} ✓`,'#16a34a');
}
