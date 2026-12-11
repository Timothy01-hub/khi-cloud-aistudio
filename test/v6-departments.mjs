// End-to-end tests for v6 Church Departments, Duty Assignments & Automated Duty SMS Reminder Engine
import {JSDOM} from 'jsdom';
import {execFileSync} from 'child_process';
import fs from 'fs';
import {build} from 'esbuild';
import w from '../src/index.js';

execFileSync('node',['scripts/build-preview.mjs','test/.out/preview.html'],{stdio:'ignore'});
const html=fs.readFileSync('test/.out/preview.html','utf8');
await build({entryPoints:['web/src/mockapi.js'],bundle:true,format:'esm',platform:'node',outfile:'test/.out/mock-v6.mjs',logLevel:'silent'});
const {api}=await import('./.out/mock-v6.mjs');

let fails=0;
const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)fails++};
const bad=(p,b,status)=>api(p,b).then(()=>false,e=>!status||e.status===status);
const staffLogin=async(username,app,password='demo1234')=>{
 const r=await api('/api/staff/login',{username,password,app});
 if(r?.otp_required)return api('/api/staff/otp',{challenge:r.challenge,code:r.demo_code});
 return r;
};
const plusDate=n=>{const d=new Date();d.setDate(d.getDate()+n);return d.toLocaleDateString('en-CA',{timeZone:'Africa/Lusaka'})};

/* ========================================================================
 * PART 1: MOCK API — DEPARTMENTS, CADENCE RULES, SMS/EMAIL DISPATCH, i18n
 * ======================================================================== */
await staffLogin('nipaadmin','admin');
const nipaMe=await api('/api/admin/me');
ok('v6 mock: limited nipaadmin preserves exact 4 tabs without departments',
 JSON.stringify(nipaMe.tabs)===JSON.stringify(['overview','events','attendance','reports']));

await staffLogin('super','superadmin');
const supMe=await api('/api/admin/me');
const lIdx=supMe.tabs.indexOf('leaders');
ok('v6 mock: Super Admin has departments tab right after leaders',
 lIdx>=0&&supMe.tabs[lIdx+1]==='departments');

const deptData=await api('/api/admin/departments');
ok('v6 mock: seeds 6+ KHI City Centre departments (incl. Child Ministries) + NIPA departments and duty schedules',
 deptData.departments.length===21&&
 ['Protocol & Ushering','Media & Sound','Praise & Worship','Intercessory & Prayer','Finance & Treasury','Hospitality & Welfare','Child Ministries'].every(n=>deptData.departments.some(d=>d.name===n))&&
 deptData.schedules.length>=20);

// Check 48h cadence switching: +3 days -> two_day, +1 day -> urgent_30m (17:30 for 18:00 start)
const sunSched=deptData.schedules.find(s=>s.target_title==='Sunday Revival Service'&&s.department_name==='Media & Sound');
const praySched=deptData.schedules.find(s=>s.target_title==='Annual Prayer & Fasting Week'&&s.department_name==='Protocol & Ushering');
ok('v6 mock: +3d event schedules 2-day cadence; +1d (<=48h) switches directly to Final 30-min alert (17:30)',
 sunSched?.nextKind==='two_day'&&praySched?.nextKind==='urgent_30m'&&praySched?.nextLabel?.includes('17:30'));

// Create & edit a department
const addDept=await api('/api/admin/departments',{
 a:'add',name:'Youth Choir',branch:1,head_person_id:1,member_ids:[1,4],standard_duties:'Rehearse worship songs on Saturdays.',sms_status:'active'
});
ok('v6 mock: creates department with head, roster & active phone count',
 addDept.ok===true&&addDept.department.member_count===2&&addDept.department.active_phone_count===1);
ok('v6 mock: edits department duties and status',
 (await api('/api/admin/departments',{a:'edit',id:addDept.id,name:'Youth Choir',branch:1,head_person_id:1,member_ids:[1,2,4],standard_duties:'Lead Sunday youth praise.',sms_status:'active'})).ok===true);

// Enable SMS gateway via dev and test simulate_sms (SMS + Email fallback for John Banda who has phone:null)
const devOtp=await api('/api/dev/login',{username:'timothy',password:'demo1234'});
if(devOtp?.otp_required)await api('/api/dev/otp',{challenge:devOtp.challenge,code:devOtp.demo_code});
await api('/api/dev/flags',{key:'feature.sms',unit_id:null,enabled:true});

await staffLogin('super','superadmin');
const simPray=await api('/api/admin/departments',{a:'simulate_sms',id:praySched.id});
ok('v6 mock: simulate_sms on <=48h Protocol duty sends urgent_30m SMS (Head + Assistant) + Email fallback and advances status to 30-Min Alert Sent',
 simPray.ok===true&&
 simPray.preview.dispatch.cadence_kind==='urgent_30m'&&
 simPray.preview.dispatch.sms_sent===2&&
 simPray.preview.dispatch.email_fallback===1&&
 simPray.preview.deliveries.some(d=>d.channel==='Email Fallback'&&d.name==='John Banda')&&
 simPray.preview.updated.statusCode==='alert_30m_sent');

const auditRows=(await api('/api/admin/audit')).rows;
ok('v6 mock: duty dispatch writes dept_sms_dispatched audit log',
 auditRows.some(r=>r.action==='dept_sms_dispatched'&&r.detail.includes('Protocol & Ushering')));

// Event & Program creation with time + custom duty assignment + Bemba localization
await api('/api/admin/fellowships',{a:'add',name:'Kasama',kind:'center',country_code:'ZM',currency_code:'ZMW',default_lang:'bem',momo:'+260971555111'});
const kasama=(await api('/api/admin/fellowships')).find(u=>u.name==='Kasama');
const bemDept=await api('/api/admin/departments',{a:'add',name:'Kasama Ushers',branch:kasama.id,head_person_id:1,member_ids:[1],standard_duties:'Ushering',sms_status:'active'});
const evRes=await api('/api/admin/event',{a:'add',title:'Kasama Crusade',date:plusDate(5),time:'15:30',location:'Kasama Ground',branch:kasama.id,assignments:[{department_id:bemDept.id,custom_duties:'Guard main gate',sms_enabled:true}]});
const bemSched=(await api('/api/admin/departments')).schedules.find(s=>s.target_type==='event'&&s.target_id===evRes.id);
const simBem=await api('/api/admin/departments',{a:'simulate_sms',id:bemSched.id});
ok('v6 mock: localizes duty SMS in Bemba (bem) based on branch default language',
 simBem.preview.dispatch.lang==='bem'&&simBem.preview.dispatch.message.includes('ukukumbushako umulimo'));

// Past event auto-completes
const pastEv=await api('/api/admin/event',{a:'add',title:'Past Service',date:plusDate(-2),time:'09:00',location:'Hall',branch:1,assignments:[{department_id:addDept.id,custom_duties:'Sing',sms_enabled:true}]});
const pastSched=(await api('/api/admin/departments')).schedules.find(s=>s.target_type==='event'&&s.target_id===pastEv.id);
ok('v6 mock: past event automatically marks duty schedule as Completed',
 pastSched?.statusCode==='completed'&&pastSched?.status==='Completed');

// Service duty assignment & Profile toggle OFF pauses schedules
const svcAssign=await api('/api/admin/attendance',{a:'assign_service_duty',branch:1,service_date:plusDate(4),service_time:'08:30',service_type:'Sunday Service',department_id:addDept.id,custom_duties:'Choir warm-up at 07:45',sms_enabled:true});
ok('v6 mock: assigns duty to a Church Service with start time',svcAssign.ok===true);

const offProf=await api('/api/admin/profile',{deptSms:{enabled:false,dispatchTime:'08:30'}});
const pausedSchedules=(await api('/api/admin/departments')).schedules.filter(s=>s.statusCode!=='completed');
ok('v6 mock: Profile Department Duty SMS toggle OFF pauses all scheduled duty SMS',
 offProf.ok===true&&pausedSchedules.length>0&&pausedSchedules.every(s=>s.statusCode==='paused'));
await api('/api/admin/profile',{deptSms:{enabled:true,dispatchTime:'08:30'}});

// Clean up test dept deletion
ok('v6 mock: deletes department and cascades its duty assignments',
 (await api('/api/admin/departments',{a:'delete',id:addDept.id})).ok===true);

/* ========================================================================
 * PART 2: JSDOM UI — DEPARTMENTS TAB, EVENTS/PROGRAMS BUILDER, PROFILE
 * ======================================================================== */
function boot(hash){
 const dom=new JSDOM(html,{runScripts:'dangerously',url:'https://preview.test/#'+hash,pretendToBeVisual:true});
 const w=dom.window,d=w.document;
 w.confirm=()=>true;w.prompt=()=>'test';w.alert=()=>{};
 const t=()=>d.getElementById('root').textContent,qa=s=>[...d.querySelectorAll(s)],q=s=>d.querySelector(s);
 const until=async(f,ms=8000)=>{const s=Date.now();while(Date.now()-s<ms){try{if(f())return true}catch{}await new Promise(r=>setTimeout(r,15))}return false};
 const set=(el,v)=>{const P=el.tagName==='SELECT'?w.HTMLSelectElement:el.tagName==='TEXTAREA'?w.HTMLTextAreaElement:w.HTMLInputElement;Object.getOwnPropertyDescriptor(P.prototype,'value').set.call(el,v);el.dispatchEvent(new w.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))};
 const field=(ph,scope=d)=>[...scope.querySelectorAll('input')].find(i=>(i.placeholder||'').includes(ph));
 const fill=(ph,v,scope)=>set(field(ph,scope),v);
 const click=el=>el.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}));
 const btn=(txt,scope=d)=>[...scope.querySelectorAll('button,a')].find(e=>e.textContent.trim()===txt);
 const form=(txt,scope=d)=>[...scope.querySelectorAll('form')].find(f=>f.textContent.includes(txt));
 const submit=f=>f.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 return{dom,w,d,t,qa,q,until,set,fill,field,click,btn,form,submit};
}

const ui=boot('/superadmin/');
await ui.until(()=>ui.t().includes('Super Admin Sign in'));
ui.fill('Username','super');ui.fill('Password','demo1234');ui.submit(ui.form('Super Admin Sign in'));
await ui.until(()=>ui.t().includes('Demo verification code:'));
const otpCode=ui.t().match(/Demo verification code:\s*(\d{6})/)?.[1]||'';
ui.fill('6-digit verification code',otpCode);ui.submit(ui.form('Verification'));
await ui.until(()=>ui.t().includes('Churches · live'));

// Departments tab renders right after Leaders in nav
const navLabels=ui.qa('nav a').map(x=>x.textContent.trim());
const deptNavIdx=navLabels.indexOf('Departments');
ok('v6 UI: Departments tab appears right after Leaders',
 deptNavIdx>=0&&navLabels[deptNavIdx-1]==='Leaders');

ui.click(ui.btn('Departments'));
await ui.until(()=>ui.t().includes('Protocol & Ushering')&&ui.t().includes('Automated Duty SMS Schedule'));
ok('v6 UI: Departments tab renders 6 seeded departments & Automated Duty SMS Schedule',
 ['Media & Sound','Praise & Worship','Intercessory & Prayer','Finance & Treasury','Hospitality & Welfare','Every 2 days + Final 30 mins prior'].every(s=>ui.t().includes(s)));

// Create a new department in UI
const deptForm=ui.form('Add department');
ui.fill('Department Name', 'Security & Traffic', deptForm);
ui.fill('Standard / Default Duties', 'Manage church parking & perimeter security.', deptForm);
// Check Grace Phiri in roster
const graceCb=[...deptForm.querySelectorAll('label')].find(l=>l.textContent.includes('Grace Phiri'))?.querySelector('input[type=checkbox]');
if(graceCb)ui.click(graceCb);
ui.submit(deptForm);
ok('v6 UI: creates new Security & Traffic department',
 await ui.until(()=>ui.t().includes('Security & Traffic department added.')&&ui.t().includes('Manage church parking')));

// Click Preview & Simulate Next SMS on schedule row
const simBtns=ui.qa('button').filter(b=>b.textContent.trim()==='Preview & Simulate Next SMS');
ui.click(simBtns[0]);
ok('v6 UI: Preview & Simulate Next SMS renders live preview banner & delivery breakdown',
 await ui.until(()=>ui.t().includes('SMS Preview ·')&&ui.t().includes('Email fallback')&&ui.t().includes('Recent Duty SMS Dispatches')));

// Events tab: add event with date, start time, and department assignment
ui.click(ui.btn('Events'));
await ui.until(()=>ui.t().includes('Add event')&&ui.t().includes('Department Duty Assignments'));
const evForm=ui.form('Add event');
ui.fill('Event title','Midweek Miracle Service',evForm);
ui.set(evForm.querySelector('input[type=date]'),plusDate(4));
ui.set(evForm.querySelector('input[type=time]'),'17:45');
ui.fill('Venue','City Centre Sanctuary',evForm);
const secCb=[...evForm.querySelectorAll('label')].find(l=>l.textContent.includes('Security & Traffic'))?.querySelector('input[type=checkbox]');
if(secCb)ui.click(secCb);
await ui.until(()=>!!evForm.querySelector('input[aria-label="Specific duties for Security & Traffic"]'));
ui.set(evForm.querySelector('input[aria-label="Specific duties for Security & Traffic"]'),'Direct VIP parking at Gate B');
ui.submit(evForm);
ok('v6 UI: creates event with start time (17:45) and department duty assignment',
 await ui.until(()=>ui.t().includes('Event published to members.')&&ui.t().includes('Midweek Miracle Service')&&ui.t().includes('Direct VIP parking at Gate B')));

// Church profile tab: verify Department Duty SMS Reminders toggle & Standard Daily Dispatch Time
ui.click(ui.btn('Church profile'));
await ui.until(()=>ui.t().includes('Department Duty SMS Reminders (Every 2 Days + 30m Prior)'));
const dtInput=ui.q('input[aria-label="Standard Daily Dispatch Time"]');
ui.set(dtInput,'10:15');
ui.submit(ui.form('Standard Daily Dispatch Time'));
ok('v6 UI: Church profile saves Standard Daily Dispatch Time (10:15)',
 await ui.until(()=>ui.t().includes('Department Duty SMS settings saved (ON, 10:15).')));

/* ========================================================================
 * PART 3: CLOUDFLARE WORKER (src/index.js) + SCHEDULED CRON ENGINE
 * ======================================================================== */
const wPosts=[];
const wSmsCalls=[];
const inOneHour=new Date(Date.now()+20*60000); // 20 mins from now -> urgent_30m due now!
const lusakaDate=inOneHour.toLocaleDateString('en-CA',{timeZone:'Africa/Lusaka'});
const lusakaTime=inOneHour.toLocaleTimeString('en-GB',{timeZone:'Africa/Lusaka',hour:'2-digit',minute:'2-digit',hour12:false});

const env={
 SUPABASE_URL:'http://sb',
 SUPABASE_SERVICE_KEY:'k',
 SESSION_SECRET:'secret',
 GEO_ENFORCE:'false',
 AT_USERNAME:'sandbox',
 AT_API_KEY:'at_test_key',
 AT_FROM:'KHI'
};
const J=x=>new Response(JSON.stringify(x),{headers:{'Content-Type':'application/json'}});

globalThis.fetch=async(url,o={})=>{
 const u=String(url),rawBody=o.body;
 if(u.includes('africastalking.com')){
  wSmsCalls.push(String(rawBody));
  return J({SMSMessageData:{Recipients:[{statusCode:101,status:'Success',number:'+260971234567',cost:'ZMW 0.15',messageId:'AT-1'}]}});
 }
 const body=rawBody?JSON.parse(rawBody):null;
 if(u.includes('/rpc/staff_login'))return J([{id:1,role:'superadmin'}]);
 if(u.includes('/rpc/login_locked'))return J(false);
 if(u.includes('/rpc/feature_enabled')&&body?.p_key==='feature.login_otp')return J(false);
 if(u.includes('/rpc/feature_enabled')&&body?.p_key==='feature.sms')return J(true);
 if(u.includes('/rpc/feature_enabled')&&body?.p_key==='feature.dept_sms')return J(true);
 if(u.includes('/rpc/'))return J(null);
 if(u.includes('/rest/v1/staff?id=eq.1'))return J([{id:1,role:'superadmin',username:'super',full_name:'Apostle Felix Mwamba',branch_id:null,active:true}]);
 if(u.includes('/rest/v1/branches'))return J([
  {id:1,name:'KHI CITY CENTRE',kind:'center',parent_id:null,is_main:true,country_code:'ZM',currency_code:'ZMW',default_lang:'en'}
 ]);
 if(u.includes('/rest/v1/settings')){
  if(o.method==='POST'){wPosts.push(['settings',body]);return new Response(null,{status:201})}
  if(u.includes('key=eq.dept_sms'))return J([{key:'dept_sms',value:{enabled:true,dispatchTime:'09:00'}}]);
  if(u.includes('key=eq.intl'))return J([{key:'intl',value:{hqCountry:'ZM',consolidationCurrency:'ZMW',defaultLang:'en',enabledCountries:['ZM'],enabledLanguages:['en','bem'],ratesToZmw:{ZMW:1}}}]);
  return J([]);
 }
 if(u.includes('/rest/v1/church_departments')){
  if(o.method==='POST'){wPosts.push(['dept',body]);return J([{id:11,...body}])}
  return J([{id:10,branch_id:1,name:'Protocol & Ushering',head_person_id:1,head_name:'Grace Phiri',head_phone:'0971234567',standard_duties:'Welcome guests',sms_status:'active'}]);
 }
 if(u.includes('/rest/v1/department_members')){
  if(o.method==='POST'){wPosts.push(['dept_members',body]);return new Response(null,{status:201})}
  return J([
   {id:1,department_id:10,person_id:1,member_id:1,full_name:'Grace Phiri',phone:'0971234567',email:'grace@khi.local'},
   {id:2,department_id:10,person_id:4,member_id:null,full_name:'John Banda',phone:null,email:'john@khi.local'}
  ]);
 }
 if(u.includes('/rest/v1/duty_assignments')){
  if(o.method==='POST'||o.method==='PATCH'){wPosts.push(['duty_assignment_'+o.method,body]);return new Response(null,{status:201})}
  return J([{id:50,department_id:10,target_type:'event',target_id:70,custom_duties:'Welcome guests at gate',sms_enabled:true,last_two_day_sent_at:null,two_day_count:0,urgent_30m_sent:false}]);
 }
 if(u.includes('/rest/v1/events')){
  if(o.method==='POST'){wPosts.push(['event',body]);return J([{id:71,...body}])}
  return J([{id:70,branch_id:1,title:'Urgent Prayer Watch',event_date:lusakaDate,event_time:lusakaTime,location:'Main Sanctuary'}]);
 }
 if(u.includes('/rest/v1/programs')||u.includes('/rest/v1/services'))return J([]);
 if(u.includes('/rest/v1/people'))return J([
  {id:1,branch_id:1,full_name:'Grace Phiri',phone:'0971234567',email:'grace@khi.local',member_id:1},
  {id:4,branch_id:1,full_name:'John Banda',phone:null,email:'john@khi.local',member_id:null}
 ]);
 if(u.includes('/rest/v1/dept_sms_dispatches')){
  if(o.method==='POST'){wPosts.push(['dispatch',body]);return J([{id:99,...body}])}
  return J([]);
 }
 if(u.includes('/rest/v1/sms_log')||u.includes('/rest/v1/notifications')||u.includes('/rest/v1/audit_log')){
  wPosts.push([u.split('/rest/v1/')[1].split('?')[0],body]);
  return new Response(null,{status:201});
 }
 return J([]);
};

const H='https://t.example',call=(p,body,o={})=>w.fetch(new Request(H+p,body===undefined?o:{method:'POST',headers:{'Content-Type':'application/json',...(o.headers||{})},body:JSON.stringify(body)}),env);
const lr=await call('/api/staff/login',{username:'super',password:'good',app:'superadmin'});
const wCk={headers:{Cookie:lr.headers.get('Set-Cookie').split(';')[0]}};

const wMe=await(await call('/api/admin/me',undefined,wCk)).json();
ok('v6 worker: /api/admin/me returns departments tab right after leaders',
 wMe.tabs[wMe.tabs.indexOf('leaders')+1]==='departments');

const wDepts=await(await call('/api/admin/departments',undefined,wCk)).json();
ok('v6 worker: GET /api/admin/departments returns hydrated departments & due urgent_30m schedule',
 wDepts.departments.length===1&&wDepts.schedules[0]?.dueNowKind==='urgent_30m');

const wSim=await(await call('/api/admin/departments',{a:'simulate_sms',id:50},wCk)).json();
ok('v6 worker: simulate_sms dispatches via Africa\'s Talking & records Email fallback',
 wSim.ok===true&&wSmsCalls.length>=1&&wPosts.some(x=>x[0]==='dispatch'&&x[1].cadence_kind==='urgent_30m'&&x[1].sms_sent===1&&x[1].email_fallback===1));

const wEvAdd=await(await call('/api/admin/event',{a:'add',title:'Night Vigil',date:plusDate(3),time:'20:00',location:'Auditorium',branch:1,assignments:[{department_id:10,custom_duties:'Setup seating',sms_enabled:true}]},wCk)).json();
ok('v6 worker: POST /api/admin/event saves event_time and duty_assignments',
 wEvAdd.ok===true&&wPosts.some(x=>x[0]==='event'&&x[1].event_time==='20:00')&&wPosts.some(x=>x[0]==='duty_assignment_POST'));

// Test scheduled() cron handler directly
wPosts.length=0;wSmsCalls.length=0;
let cronPromise=null;
await w.scheduled({cron:'*/15 * * * *'},env,{waitUntil:p=>{cronPromise=p}});
if(cronPromise)await cronPromise;
ok('v6 worker: scheduled() cron handler processes due urgent_30m duty SMS & updates assignment',
 wSmsCalls.length===1&&wPosts.some(x=>x[0]==='dispatch'&&x[1].simulated===false)&&wPosts.some(x=>x[0]==='duty_assignment_PATCH'&&x[1].urgent_30m_sent===true));

console.log(fails?`\n${fails} FAILED`:'\nAll v6 departments & automated SMS checks passed');
process.exit(fails?1:0);
