/* ══════════════════════════════════════════════════════════════════════
   SIGN-IN

   Nothing is shown or loaded until someone signs in. Hiding the page is
   only half of it: the database itself refuses anyone who is not listed
   in its app_members table, so reading this file gives nobody access.

   Accounts are created in the Supabase dashboard. There is no sign-up
   form here on purpose.
   ══════════════════════════════════════════════════════════════════════ */

let signedInUser=null, toolStarted=false;
const hasLocalCopy=()=>!!localStorage.getItem('btstore2');
const hasSavedSession=()=>Object.keys(localStorage).some(k=>/^sb-.*-auth-token$/.test(k));

function showGate(message=''){
  document.body.classList.add('signed-out');
  document.getElementById('gateMsg').textContent=message;
  document.getElementById(document.getElementById('gateEmail').value?'gatePass':'gateEmail').focus();
}
function hideGate(){ document.body.classList.remove('signed-out'); }

async function startSignIn(){
  if(!initCloud()){
    // The sign-in library did not load, so there is probably no connection.
    // Someone already signed in on this device can keep working offline.
    if(hasSavedSession()&&hasLocalCopy()){ setCloudBadge('error'); return openTool(); }
    return showGate('Could not reach the sign-in service. Check your connection and reload.');
  }
  db.auth.onAuthStateChange((event)=>{
    if(event==='SIGNED_OUT'&&signedInUser) setTimeout(sessionEnded,500);
  });
  const {data}=await db.auth.getSession();
  if(!data.session) return showGate();
  await enter(data.session.user);
}

async function submitSignIn(e){
  e.preventDefault();
  const button=document.getElementById('gateButton'), pass=document.getElementById('gatePass');
  if(!db) return location.reload();
  button.disabled=true; button.textContent='Signing in…';
  try{
    const {data,error}=await db.auth.signInWithPassword({email:val('gateEmail').trim(),password:pass.value});
    if(error){
      document.getElementById('gateMsg').textContent=error.status===400
        ?'That email and password do not match an account.':'Could not sign in. Check your connection and try again.';
      return;
    }
    pass.value='';
    await enter(data.user);
  }finally{ button.disabled=false; button.textContent='Sign in'; }
}

async function enter(user){
  // Signing back in after the session ran out: what is on screen is newer
  // than the saved copy, so save it instead of loading over it.
  if(toolStarted){ signedInUser=user; hideGate(); setCloudBadge('saving'); return pushToCloud(); }
  setCloudBadge('saving');
  const result=await loadFromCloud();
  if(result==='empty'){
    await db.auth.signOut({scope:'local'});
    return showGate('This account does not have access to the testing tool.');
  }
  if(result==='failed'&&!hasLocalCopy()) return showGate('Signed in, but your data could not be loaded. Reload to try again.');
  signedInUser=user;
  setCloudBadge(cloudReady?'saved':'error');
  openTool();
}

function openTool(){
  toolStarted=true;
  hideGate();
  document.getElementById('whoami').textContent=signedInUser?.email||'';
  linkOrphanCases();
  renderDash();
  applyBackground();
  initTrello();
  runDueRules();
  setInterval(runDueRules,600000);
}

// The session ran out, or another tab signed out. Only a deliberate sign
// out clears the local copy, and then nothing should stay on this screen.
function sessionEnded(){
  signedInUser=null;
  if(!hasLocalCopy()){ saveTimer=null; return location.reload(); }
  showGate('Your session ended. Sign in again to carry on where you were.');
}

async function signOutNow(){
  if(saveTimer){ clearTimeout(saveTimer); await pushToCloud(); }
  if((saveTimer||!cloudReady)&&!confirm('Your latest changes are not saved online yet and will be lost if you sign out. Sign out anyway?')) return;
  signedInUser=null; saveTimer=null;
  if(db) await db.auth.signOut({scope:'local'});
  // Also removes the session when there was no connection to end it with.
  Object.keys(localStorage).filter(k=>k==='btstore2'||/^sb-.*-auth-token/.test(k)).forEach(k=>localStorage.removeItem(k));
  location.reload();
}

// ── TRELLO CONNECTION ─────────────────────────────────────────────────
// The Trello key and token live in the locked database, never in the code.
async function loadTrelloConnection(){
  if(!db||!signedInUser) return null;
  const {data}=await db.from(CLOUD.table).select('data').eq('id','trello').maybeSingle();
  return data?.data||null;
}

// Asks for the saved data the way a stranger would. Anything other than a
// clear refusal or an empty answer counts as not locked.
async function dataIsLocked(){
  try{
    const r=await fetch(`${CLOUD.url}/rest/v1/${CLOUD.table}?select=id`,{headers:{apikey:CLOUD.key}});
    if(r.status===401||r.status===403) return true;
    return r.ok&&(await r.json()).length===0;
  }catch(e){ return false; }
}

async function saveTrelloConnection(e){
  e.preventDefault();
  if(!db||!signedInUser) return toast('Connect to the internet first','#dc2626');
  if(!await dataIsLocked()) return toast('Lock the database first, or the token could be read by anyone','#dc2626');
  const data={key:val('trKey').trim(),token:val('trToken').trim(),board:val('trBoard').trim()};
  if(!data.key||!data.token||!data.board) return toast('Fill in all three boxes','#dc2626');
  const {error}=await db.from(CLOUD.table).upsert({id:'trello',data,updated_at:new Date().toISOString()});
  if(error) return toast('Could not save the Trello connection','#dc2626');
  await initTrello(); renderTrelloPage();
}

const trelloFormHTML=()=>`
  <form onsubmit="saveTrelloConnection(event)" style="max-width:440px">
    <p class="cd-note">${trelloConfig?'Trello did not accept the saved connection. Enter new details to reconnect.':'Connect a Trello board. The details are saved in your private database, not in the website.'}</p>
    <div class="fg"><label class="fl" for="trKey">API key</label><input class="fi" id="trKey" autocomplete="off"></div>
    <div class="fg"><label class="fl" for="trToken">Token</label><input class="fi" id="trToken" type="password" autocomplete="off"></div>
    <div class="fg"><label class="fl" for="trBoard">Board ID</label><input class="fi" id="trBoard" value="${esc(trelloConfig?.board||'qr3AcASr')}"></div>
    <button class="btn btn-green">Connect</button> <button type="button" class="btn btn-ghost" onclick="initTrello().then(renderTrelloPage)">Try again</button>
  </form>`;
