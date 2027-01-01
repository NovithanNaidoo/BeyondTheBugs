/* ══════════════════════════════════════════════════════════════════════
   SIGN-IN

   Nothing is shown or loaded until someone signs in, and the tool asks
   every time it is opened: the sign-in is kept in this page's memory only
   (persistSession:false in initCloud), so closing or reloading ends it.

   This screen only hides the tool. What protects the saved data is the
   database's own rules, set by running lock-testing-tool.sql in Supabase.

   Accounts are created in the Supabase dashboard. There is no sign-up
   form here on purpose.
   ══════════════════════════════════════════════════════════════════════ */

let signedInUser=null, toolStarted=false;

function showGate(message=''){
  document.body.classList.add('signed-out');
  document.getElementById('gateMsg').textContent=message;
  document.getElementById(document.getElementById('gateEmail').value?'gatePass':'gateEmail').focus();
}

function startSignIn(){
  if(!initCloud()) return showGate('Could not reach the sign-in service. Check your connection and reload the page.');
  db.auth.onAuthStateChange(event=>{
    if(event!=='SIGNED_OUT'||!signedInUser) return;
    // The session ran out. What is on screen stays in the page, out of sight.
    signedInUser=null;
    showGate('Your session ended. Sign in again to carry on where you were.');
  });
  showGate();
}

async function submitSignIn(e){
  e.preventDefault();
  if(!db) return location.reload();
  const button=document.getElementById('gateButton'), pass=document.getElementById('gatePass');
  button.disabled=true; button.textContent='Signing in…';
  document.getElementById('gateMsg').textContent='';
  try{
    const {data,error}=await db.auth.signInWithPassword({email:val('gateEmail').trim(),password:pass.value});
    if(error) return showGate(error.status===400
      ?'That email and password do not match an account.'
      :error.status===429?'Too many tries. Wait a few minutes, then try again.'
      :'Could not sign in. Check your connection and try again.');
    await enter(data.user);
  }finally{ button.disabled=false; button.textContent='Sign in'; }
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
  document.body.classList.remove('signed-out');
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
