/* ══════════════════════════════════════════════════════════════════════
   TYPES OF TESTING, AND THE GUIDE THAT EXPLAINS THEM

   TEST_TYPES is the one list behind every test type menu in the tool. Add
   an entry here and it appears in the case form, the filters, the run
   window, the board, the import and the guide.

   Three separate questions describe a case:
     c.cat   what kind of test it is      (one of TEST_TYPES)
     c.box   how it was designed          (black, white, grey, or empty)
     c.exec  who carries it out           (manual or automated)
   An API test can be black-box and automated, so they are not one list.

   The ids are saved with each case. Never change an existing one.
   ══════════════════════════════════════════════════════════════════════ */

const TYPE_GROUPS=[['level','How much of the system it covers'],['purpose','Why you are testing'],['quality','How well it works']];
const TEST_TYPES=[
  {id:'unit',label:'Unit',group:'level',what:'Checks one small piece of code, such as a single function, on its own.',
    when:'While the code is being written. Usually automated, and usually written by developers.',
    eg:{title:'Discount function takes 10% off',steps:'1. Call discount(200, 10)\n2. Read the value it returns',exp:'It returns 180',box:'white',exec:'automated'}},
  {id:'integration',label:'Integration',group:'level',what:'Checks that two or more parts work together, such as the booking form and the database.',
    when:'Once the parts work on their own.',
    eg:{title:'A new booking is saved to the database',steps:'1. Submit the booking form\n2. Look up the booking in the database',exp:'One record exists with the same dates and price',box:'grey',exec:'manual'}},
  {id:'api',label:'API',group:'level',what:'Sends requests straight to the server, without the screen, and checks what comes back.',
    when:'When the server is ready, even if the pages are not. Postman is a common tool for this.',
    eg:{title:'Login API refuses a wrong password',steps:'1. Send POST /api/login with a valid email and a wrong password\n2. Read the status code and the body',exp:'Status 401 and an error message. No login token is returned.',box:'black',exec:'automated'}},
  {id:'system',label:'System',group:'level',what:'Checks the complete system against its requirements, in a setup like the real one.',
    when:'When every part is built and joined together.',
    eg:{title:'Booking works on the test server',steps:'1. Open the test server\n2. Search, book and pay for a room\n3. Check the confirmation email',exp:'The booking is confirmed and the email arrives',box:'black',exec:'manual'}},
  {id:'end-to-end (e2e)',label:'End-to-End',group:'level',what:'Follows a full user journey from start to finish.',
    when:'For the few journeys that matter most, because these tests are slow to run and to maintain.',
    eg:{title:'A guest books a room and cancels it',steps:'1. Sign up\n2. Search for a room\n3. Book it\n4. Cancel the booking',exp:'The room is free again and the guest sees the cancellation',box:'black',exec:'automated'}},
  {id:'acceptance',label:'Acceptance (UAT)',group:'level',what:'The client or real users check that the system does what they asked for.',
    when:'Last, before going live. UAT stands for user acceptance testing.',
    eg:{title:'Landlord can list a property without help',steps:'1. Ask a landlord to add a property\n2. Watch without helping',exp:'The landlord publishes the property and agrees it meets their need',box:'black',exec:'manual'}},

  {id:'functional',label:'Functional',group:'purpose',what:'Checks that a feature does what its requirement says.',
    when:'For every feature. If you are new to testing, start here.',
    eg:{title:'Sign in with a valid password',steps:'1. Open the sign-in page\n2. Enter a valid email and password\n3. Click Sign in',exp:'The dashboard opens',box:'black',exec:'manual'}},
  {id:'ui',label:'UI',group:'purpose',what:'Checks what the user sees: layout, text, buttons and messages.',
    when:'When a screen is built or changed.',
    eg:{title:'Sign-in form shows an error under an empty field',steps:'1. Open the sign-in page\n2. Leave the email empty\n3. Click Sign in',exp:'A message under the email field says it is required',box:'black',exec:'manual'}},
  {id:'smoke',label:'Smoke',group:'purpose',what:'A few quick checks that the main features work at all.',
    when:'First, on every new build. If a smoke test fails, stop and send the build back.',
    eg:{title:'Site opens and a user can sign in',steps:'1. Open the home page\n2. Sign in\n3. Open the main page',exp:'Every page opens without an error',box:'black',exec:'automated'}},
  {id:'sanity',label:'Sanity',group:'purpose',what:'A quick, narrow check that one fix or change works.',
    when:'After a small change, before you spend time on full regression.',
    eg:{title:'Password reset email now arrives',steps:'1. Click Forgot password\n2. Enter a registered email\n3. Check the inbox',exp:'The reset email arrives and its link works',box:'black',exec:'manual'}},
  {id:'regression',label:'Regression',group:'purpose',what:'Runs older tests again to make sure a change did not break what already worked.',
    when:'After every change. The same tests repeat often, so automate them when you can.',
    eg:{title:'Search still works after the booking change',steps:'1. Search for a city\n2. Filter by price',exp:'The same results appear as before the change',box:'black',exec:'automated'}},
  {id:'exploratory',label:'Exploratory',group:'purpose',what:'You explore without fixed steps, and learn and test at the same time.',
    when:'When a feature is new, or when scripted tests all pass but you still have doubts.',
    eg:{title:'Explore booking with unusual dates for 30 minutes',steps:'1. Set a 30 minute timer\n2. Try past dates, long stays and leap days\n3. Write down anything odd',exp:'Notes on what was tried, and a defect for each problem found',box:'black',exec:'manual'}},

  {id:'security',label:'Security',group:'quality',what:'Checks that data is protected and people cannot do what they are not allowed to do.',
    when:'For sign-in, payments, personal data and anything with user roles. Only test systems you have permission to test.',
    eg:{title:'A guest cannot open the admin page',steps:'1. Sign in as a guest\n2. Type the admin page address into the browser',exp:'Access is refused',box:'black',exec:'manual'}},
  {id:'performance',label:'Performance',group:'quality',what:'Checks speed and how the system copes with many users.',
    when:'Before a launch or a busy period. JMeter and k6 are common tools for this.',
    eg:{title:'Search stays fast with 100 users',steps:'1. Simulate 100 users searching for five minutes\n2. Record the response times',exp:'95% of searches finish within 2 seconds, with no errors',box:'black',exec:'automated'}},
  {id:'usability',label:'Usability',group:'quality',what:'Checks how easy the system is for real people to use.',
    when:'Early, while the design is still easy to change.',
    eg:{title:'A new user can find the cancel button',steps:'1. Ask someone who has never seen the site to cancel a booking\n2. Time them without helping',exp:'They cancel the booking within one minute',box:'black',exec:'manual'}},
  {id:'accessibility',label:'Accessibility',group:'quality',what:'Checks that people with disabilities can use the system, for example with a keyboard or a screen reader.',
    when:'On every page. WCAG is the standard to test against.',
    eg:{title:'Booking form works with the keyboard only',steps:'1. Put the mouse away\n2. Use Tab, Space and Enter to complete a booking',exp:'Every field can be reached, and you can always see which one is selected',box:'black',exec:'manual'}},
  {id:'compatibility',label:'Compatibility',group:'quality',what:'Checks that the system works on different browsers, devices and screen sizes.',
    when:'Before a release, on the browsers and phones your users have.',
    eg:{title:'Sign-in works in Chrome, Firefox and Safari',steps:'1. Sign in using each browser\n2. Repeat on a phone',exp:'Sign-in works and looks right in all of them',box:'black',exec:'manual'}},
];
const TEST_BOXES={
  black:{label:'Black-box',what:'You test from the outside, using only the requirements. You do not look at the code.',eg:'Enter a wrong password and check the message.'},
  white:{label:'White-box',what:'You test with the code in front of you, and choose tests that reach each branch in it.',eg:'Write one test for each side of an if statement.'},
  grey:{label:'Grey-box',what:'A mix. You test from the outside, but you know some of the inside, such as the database.',eg:'Submit a form, then check the record it saved.'},
};
const TEST_EXECS={
  manual:{label:'Manual',what:'A person follows the steps and judges the result.',eg:'Best for new features, usability and exploring.'},
  automated:{label:'Automated',what:'A script runs the test and reports the result.',eg:'Best for tests you repeat often, such as regression and unit tests. Run them in your own tool, then bring the results in under Test Runs, Import Automated Results.'},
};
const typeName=id=>TEST_TYPES.find(t=>t.id===id)?.label||id||'';
const caseExec=c=>c.exec||'manual';
// What a search should find: "api", "black-box" and "automated" all work.
const typeWords=c=>[c.cat,typeName(c.cat),TEST_BOXES[c.box]?.label,caseExec(c)].join(' ');

function typeOptions(){
  return TYPE_GROUPS.map(([g,name])=>`<optgroup label="${name}">${TEST_TYPES.filter(t=>t.group===g).map(t=>`<option value="${t.id}">${t.label}</option>`).join('')}</optgroup>`).join('');
}
// Runs once, as this file loads: the menus are already on the page.
document.querySelectorAll('select[data-types]').forEach(el=>{ el.innerHTML=(el.dataset.types?`<option value="">${el.dataset.types}</option>`:'')+typeOptions(); });

// ── READING TYPES FROM AN IMPORTED FILE ───────────────────────────────
const TYPE_ALIASES={'user interface':'ui',presentation:'ui',logic:'functional',persistence:'integration',e2e:'end-to-end (e2e)','end to end':'end-to-end (e2e)',
  journey:'end-to-end (e2e)',uat:'acceptance','user acceptance':'acceptance',load:'performance',stress:'performance',a11y:'accessibility'};
function typeFromText(text){
  const t=String(text||'').toLowerCase().trim().replace(/ (test|tests|testing)$/,'');
  return TEST_TYPES.find(x=>x.id===t||x.label.toLowerCase()===t)?.id||(Object.hasOwn(TYPE_ALIASES,t)?TYPE_ALIASES[t]:'functional');
}
function boxFromText(text){ return (/^(black|white|gr[ea]y)/i.exec(String(text||'').trim())?.[1]||'').toLowerCase().replace('gray','grey'); }

// ── GUIDE PAGE ────────────────────────────────────────────────────────
function renderGuide(){
  const mine=(key,id)=>store.cases.filter(c=>(key==='exec'?caseExec(c):c[key])===id).length;
  const show=(key,id)=>{ const n=mine(key,id); return n?`<button class="btn btn-ghost" onclick="showCasesOf('${key}','${id}')">Show my ${n}</button>`:''; };
  document.getElementById('guideTypes').innerHTML=TYPE_GROUPS.map(([g,name])=>`
    <h2 class="gd-group">${name}</h2>
    <div class="gd-grid">${TEST_TYPES.filter(t=>t.group===g).map(t=>`<article class="gd">
      <h3>${t.label}</h3><p>${t.what}</p>
      <p><b>When:</b> ${t.when}</p>
      <p><b>Example:</b> ${esc(t.eg.title)}</p>
      <div class="gd-act"><button class="btn btn-outline" onclick="startFromExample('${t.id}')">Use this example</button>${show('cat',t.id)}</div>
    </article>`).join('')}</div>`).join('');
  const plain=(title,key,list)=>`<h2 class="gd-group">${title}</h2><div class="gd-grid">${Object.entries(list).map(([id,t])=>`<article class="gd">
      <h3>${t.label}</h3><p>${t.what}</p><p>${t.eg}</p>${mine(key,id)?`<div class="gd-act">${show(key,id)}</div>`:''}</article>`).join('')}</div>`;
  document.getElementById('guideHow').innerHTML=plain('Who carries it out','exec',TEST_EXECS)+plain('How you design it','box',TEST_BOXES);
}
function showCasesOf(key,id){
  goTo('testcases',document.getElementById('nav-testcases'));
  activeProject=null;   // every project, for this visit only, so the project last chosen is still remembered
  ['caseSearch','filterStatus','filterPriority','filterCategory','filterSuite','filterBox','filterExec'].forEach(f=>document.getElementById(f).value='');
  document.getElementById({cat:'filterCategory',box:'filterBox',exec:'filterExec'}[key]).value=id;
  renderSwitch('testcases'); renderCases();
}
// Opens the new case form filled in, so an example can be edited into a
// real test. Nothing is saved until Save is pressed.
function startFromExample(id){
  if(!store.projects.length) return toast('Create a project first','#dc2626');
  const t=TEST_TYPES.find(t=>t.id===id), set=(f,v)=>document.getElementById(f).value=v;
  openCaseModal();
  set('cLayer',t.id); set('cTitle',t.eg.title); set('cSteps',t.eg.steps); set('cExpectedResult',t.eg.exp); set('cBox',t.eg.box); set('cExec',t.eg.exec);
  formAsOpened.caseModal=formText('caseModal');
}
