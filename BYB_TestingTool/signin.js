/* ══════════════════════════════════════════════════════════════════════
   SIGN-IN

   Nothing is shown or loaded until someone signs in, and the tool asks
   every time it is opened. Only a refresh keeps you signed in: the sign-in
   is stored for the one tab, and the small script above the sign-in form in
   index.html throws it away unless the page was refreshed.

   This screen only hides the tool. What protects the saved data is the
   database's own rules, set by running lock-testing-tool.sql in Supabase.

   Accounts are created in the Supabase dashboard. There is no sign-up
   form here on purpose.
   ══════════════════════════════════════════════════════════════════════ */

let signedInUser=null, toolStarted=false;

function showGate(message=''){
  document.body.classList.add('signed-out');
  document.body.classList.remove('resuming');
  window.matrixRain?.start();
  document.getElementById('gateMsg').textContent=message;
  document.getElementById(document.getElementById('gateEmail').value?'gatePass':'gateEmail').focus();
}

// ── PASSWORD BOX ──────────────────────────────────────────────────────
function showPassword(show){
  const eye=document.getElementById('gateEye'), label=show?'Hide password':'Show password';
  document.getElementById('gatePass').type=show?'text':'password';
  eye.title=label; eye.setAttribute('aria-label',label);
  eye.firstElementChild.className=`fas fa-eye${show?'-slash':''}`;
}
// No copying, cutting, pasting or dragging text in the sign-in boxes. A
// browser's saved password still fills in, because that is not a paste.
['copy','cut','paste','drop'].forEach(type=>
  document.getElementById('gateForm').addEventListener(type,e=>e.preventDefault()));

// ── LOCK AFTER TOO MANY TRIES ─────────────────────────────────────────
// Kept in this browser, so a refresh or a second tab does not clear it. It
// cannot stop someone who uses another browser or calls Supabase directly.
const MAX_TRIES=5, LOCK_MS=5*60*1000, TRIES='byb-signin-tries';
let lockTimer=null;
function tries(){
  let t=null;
  try{ t=JSON.parse(localStorage.getItem(TRIES)); }catch(e){}
  // A finished lock starts a fresh count. So does one too far ahead, which
  // only happens when the computer's clock was changed.
  return !t||(t.until&&(t.until<=Date.now()||t.until>Date.now()+LOCK_MS))?{count:0}:t;
}
function failedTry(){
  const t={count:tries().count+1};
  if(t.count>=MAX_TRIES) t.until=Date.now()+LOCK_MS;
  localStorage.setItem(TRIES,JSON.stringify(t));
  const left=MAX_TRIES-t.count;
  if(left>0) showGate(`Invalid username or password. ${left} ${left===1?'try':'tries'} left.`);
}
// Keeps the button in step with the lock, and counts down while it lasts.
function updateLock(){
  const button=document.getElementById('gateButton'), until=tries().until;
  clearTimeout(lockTimer);
  if(!until){
    if(lockTimer) document.getElementById('gateMsg').textContent='';
    lockTimer=null; button.disabled=false; button.textContent='Sign in';
    return;
  }
  if(!lockTimer) showGate('Invalid username or password. Too many tries, so sign-in is locked for 5 minutes.');
  const s=Math.ceil((until-Date.now())/1000);
  button.disabled=true; button.textContent=`Try again in ${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
  lockTimer=setTimeout(updateLock,1000);
}
window.addEventListener('storage',e=>{ if(e.key===TRIES&&document.body.classList.contains('signed-out')) updateLock(); });

async function startSignIn(){
  if(!initCloud()) return showGate('Could not reach the sign-in service. Check your connection and reload the page.');
  db.auth.onAuthStateChange(event=>{
    if(event!=='SIGNED_OUT'||!signedInUser) return;
    // The session ran out. What is on screen stays in the page, out of sight.
    signedInUser=null;
    showGate('Your session ended. Sign in again to carry on where you were.');
  });
  if(document.body.classList.contains('resuming')){
    try{
      const {data}=await db.auth.getSession();
      if(data.session) return await enter(data.session.user);
    }catch(e){ console.warn('Could not pick up the sign-in:', e); }
  }
  showGate();
  updateLock();
}

async function submitSignIn(e){
  e.preventDefault();
  if(!db) return location.reload();
  if(tries().until) return updateLock();
  const button=document.getElementById('gateButton'), pass=document.getElementById('gatePass');
  button.disabled=true; button.textContent='Signing in…';
  document.getElementById('gateMsg').textContent='';
  showPassword(false);
  try{
    const {data,error}=await db.auth.signInWithPassword({email:val('gateEmail').trim(),password:pass.value});
    // Only answered this way when the password was right.
    if(error?.code==='email_not_confirmed') return showGate('This account is not confirmed yet. Confirm it in Supabase, then sign in.');
    if(error?.status===400) return failedTry();
    if(error) return showGate(error.status===429?'Too many tries. Wait a few minutes, then try again.'
      :'Could not sign in. Check your connection and try again.');
    localStorage.removeItem(TRIES);
    await enter(data.user);
  }finally{ updateLock(); }
}

async function enter(user){
  // Signing back in after the session ran out: what is in the page is newer
  // than the saved copy, so it is saved rather than loaded over.
  if(!toolStarted){
    const result=await loadFromCloud();
    if(result==='empty'){
      await db.auth.signOut({scope:'local'});
      return showGate('This account does not have access to the testing tool.');
    }
    // Without any copy of the data the tool would open on its sample projects.
    if(result==='failed'&&!localStorage.getItem('btstore2'))
      return showGate('Your data could not be loaded. Check your connection and try again.');
  }
  signedInUser=user;
  document.getElementById('gatePass').value='';
  document.body.classList.remove('signed-out','resuming');
  window.matrixRain?.stop();   // nothing left running behind the tool
  if(toolStarted) return retryCloud();
  toolStarted=true;
  setCloudBadge(cloudReady&&!localStorage.getItem(UNSYNCED)?'saved':'error');
  openTool();
  retryCloud();
}

async function signOutNow(){
  clearTimeout(saveTimer); saveTimer=null;
  while(pushing) await new Promise(done=>setTimeout(done,100));   // let a save in progress finish
  if(localStorage.getItem(UNSYNCED)) await pushToCloud();
  const unsaved=localStorage.getItem(UNSYNCED);
  if(unsaved&&!confirm('Your latest changes are not saved online yet. They stay in this browser and are saved the next time you sign in here. Sign out anyway?')) return;
  signedInUser=null; toolStarted=false; saveTimer=null;   // also stops the "leave page?" warning
  await db.auth.signOut({scope:'local'}).catch(()=>{});
  // Everything is online, so this browser does not need its copy.
  if(!unsaved) localStorage.removeItem('btstore2');
  location.reload();
}
