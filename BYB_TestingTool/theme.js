/* The dark and normal themes. Loaded in the head, so a saved dark theme is
   in place before anything is drawn and the page never flashes white.
   Normal is the default. The choice is kept in this browser only. */
const THEME='byb-theme';
const isDark=()=>document.documentElement.dataset.theme==='dark';

function applyTheme(dark){
  if(dark) document.documentElement.dataset.theme='dark';
  else delete document.documentElement.dataset.theme;
  const button=document.getElementById('themeBtn'); if(!button) return;
  const label=dark?'Switch to the normal theme':'Switch to the dark theme';
  button.title=label; button.setAttribute('aria-label',label);
  button.firstElementChild.className=`fas ${dark?'fa-sun':'fa-moon'}`;
}
function toggleTheme(){
  const dark=!isDark();
  applyTheme(dark);
  // Blocked storage must not stop the switch from working for now.
  try{ localStorage.setItem(THEME,dark?'dark':'normal'); }catch(e){}
}
function savedTheme(){ try{ return localStorage.getItem(THEME)==='dark'; }catch(e){ return false; } }

applyTheme(savedTheme());
document.addEventListener('DOMContentLoaded',()=>applyTheme(isDark()));   // now the button exists
window.addEventListener('storage',e=>{ if(e.key===THEME) applyTheme(e.newValue==='dark'); });
