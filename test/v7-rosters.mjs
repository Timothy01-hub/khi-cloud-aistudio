// End-to-end tests for v7 Child Ministries Department & Day-by-Day Departmental Duty Roster
import {JSDOM} from 'jsdom';
import {execFileSync} from 'child_process';
import fs from 'fs';
import {build} from 'esbuild';
import w from '../src/index.js';

execFileSync('node',['scripts/build-preview.mjs','test/.out/preview.html'],{stdio:'ignore'});
const html=fs.readFileSync('test/.out/preview.html','utf8');
await build({entryPoints:['web/src/mockapi.js'],bundle:true,format:'esm',platform:'node',outfile:'test/.out/mock-v7.mjs',logLevel:'silent'});
const {api}=await import('./.out/mock-v7.mjs');

let fails=0;
const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)fails++};
const staffLogin=async(username,app,password='demo1234')=>{
 const r=await api('/api/staff/login',{username,password,app});
 if(r?.otp_required)return api('/api/staff/otp',{challenge:r.challenge,code:r.demo_code});
 return r;
};
const plusDate=n=>{const d=new Date();d.setDate(d.getDate()+n);return d.toLocaleDateString('en-CA',{timeZone:'Africa/Lusaka'})};

/* ========================================================================
 * PART 1: MOCK API — CHILD MINISTRIES, ROSTER CRUD/COPY, PERSONALIZED SMS
 * ======================================================================== */
const devOtp=await api('/api/dev/login',{username:'timothy',password:'demo1234'});
if(devOtp?.otp_required)await api('/api/dev/otp',{challenge:devOtp.challenge,code:devOtp.demo_code});
await api('/api/dev/flags',{key:'feature.sms',unit_id:null,enabled:true});

await staffLogin('super','superadmin');
const deptData=await api('/api/admin/departments');
const childDept=deptData.departments.find(d=>d.name==='Child Ministries');
ok('v7 mock: seeds Child Ministries and NIPA core departments with default scope & multi-day rosters',
 deptData.departments.length===21&&
 !!childDept&&
 childDept.standard_duties.includes('Sunday School')&&
 childDept.rosters.length>=2&&
 !!childDept.next_roster&&
 deptData.departments.every(d=>Array.isArray(d.rosters)&&d.rosters.length>=2&&!!d.next_roster?.lead_name));

ok('v7 mock: Child Ministries next_roster shows Grace Phiri in charge or Mary Tembo with granular tasks',
 childDept.rosters.some(r=>r.lead_name==='Grace Phiri'&&r.tasks.some(t=>t.full_name==='Mary Tembo'&&t.task_title.includes('Juniors Class'))));

// Test personalized SMS dispatch for Child Ministries Sunday Revival Service
const childSched=deptData.schedules.find(s=>s.department_id===childDept.id&&s.target_type==='event'&&s.target_id===1);
const simChild=await api('/api/admin/departments',{a:'simulate_sms',id:childSched.id});
const leadDeliv=simChild.preview.deliveries.find(x=>x.name==='Grace Phiri');
const maryDeliv=simChild.preview.deliveries.find(x=>x.name==='Mary Tembo');
ok('v7 mock: simulate_sms sends personalized Duty Lead SMS to person in charge and task-specific SMS to roster members',
 simChild.ok===true&&
 leadDeliv?.role==='Duty Lead in Charge'&&
 leadDeliv?.message?.includes('DUTY LEAD IN CHARGE')&&
 leadDeliv?.message?.includes('Juniors Class')&&
 maryDeliv?.role==='Assigned Duty'&&
 maryDeliv?.message?.includes('Lead in charge: Grace Phiri')&&
 maryDeliv?.message?.includes('Your duty: Juniors Class (Ages 6–9) Bible Lesson'));

// Test roster_save (new custom day + update lead) & roster_copy & roster_delete
const newDate=plusDate(8);
const copyDate=plusDate(15);
const savedRoster=await api('/api/admin/departments',{
 a:'roster_save',
 department_id:childDept.id,
 duty_date:newDate,
 start_time:'08:45',
 day_label:'Children Dedication Sunday',
 target_type:'custom',
 lead_person_id:5,
 tasks:[
  {person_id:5,task_title:'Dedication Certificates & Parent Escort',reporting_time:'08:00'},
  {person_id:4,task_title:'Safety Gate & Visitor Check-in',reporting_time:'08:15'}
 ]
});
ok('v7 mock: roster_save creates new day roster with Duty Lead and tasks',
 savedRoster.ok===true&&savedRoster.roster.lead_name==='Ruth Chanda'&&savedRoster.roster.tasks.length===2);

const copiedRoster=await api('/api/admin/departments',{
 a:'roster_copy',
 source_id:savedRoster.id,
 target_date:copyDate,
 start_time:'09:00',
 day_label:'Next Week Children Service'
});
ok('v7 mock: roster_copy clones Duty Lead and task assignments to another date',
 copiedRoster.ok===true&&copiedRoster.roster.duty_date===copyDate&&copiedRoster.roster.lead_name==='Ruth Chanda'&&copiedRoster.roster.tasks.length===2);

const auditRows=(await api('/api/admin/audit')).rows;
ok('v7 mock: roster operations write roster_saved, duty_lead_updated & roster_copied audit logs',
 auditRows.some(r=>r.action==='roster_saved'&&r.detail.includes('Child Ministries'))&&
 auditRows.some(r=>r.action==='duty_lead_updated'&&r.detail.includes('Ruth Chanda'))&&
 auditRows.some(r=>r.action==='roster_copied'&&r.detail.includes(copyDate)));

ok('v7 mock: roster_delete removes a scheduled roster day',
 (await api('/api/admin/departments',{a:'roster_delete',id:copiedRoster.id})).ok===true);

// Events content returns enriched roster breakdown
const contentData=await api('/api/admin/content');
const ev1=contentData.events.find(e=>e.id===1);
ok('v7 mock: /api/admin/content enriches event assignments with department_name and matching day roster',
 ev1.assignments.some(a=>a.department_name==='Child Ministries'&&a.roster?.lead_name==='Grace Phiri'));

/* ========================================================================
 * PART 2: JSDOM UI — CHILD MINISTRIES, ROSTER MODAL, i18n, EVENTS VIEW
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

ui.click(ui.btn('Departments'));
await ui.until(()=>ui.t().includes('Child Ministries')&&ui.t().includes('Today / Next Scheduled Duty'));
ok('v7 UI: Departments tab displays Child Ministries card, Next Scheduled Duty, In Charge badge & member tasks',
 ui.t().includes('Child Ministries')&&
 ui.t().includes('Today / Next Scheduled Duty')&&
 ui.t().includes('IN CHARGE')&&
 ui.t().includes('Check-in Desk & Parent Security Tags'));

// Switch language to French and verify translation of Child Ministries & Roster labels
ui.click(ui.q('button[aria-label="Language"]'));
await ui.until(()=>!!ui.q('.lang-pop'));
ui.click(ui.qa('.lang-opt').find(x=>x.textContent.includes('French')));
ok('v7 UI: switching language to French translates Child Ministries and Day-by-Day Roster labels',
 await ui.until(()=>ui.t().includes('Ministère des Enfants')&&ui.t().includes('Responsable du jour')));
ui.click(ui.q('button[aria-label="Language"]'));
await ui.until(()=>!!ui.q('.lang-pop'));
ui.click(ui.qa('.lang-opt').find(x=>x.textContent.includes('English')));
await ui.until(()=>ui.t().includes('Child Ministries'));

// Open Manage Day-by-Day Roster on Child Ministries card (last card in KHI City Centre)
const manageBtns=ui.qa('button').filter(b=>b.textContent.trim()==='Manage Day-by-Day Roster');
ui.click(manageBtns[manageBtns.length-1]);
await ui.until(()=>ui.t().includes('Child Ministries · Day-by-Day Duty Roster')&&ui.t().includes('Add / Edit Duty Day'));

// Add a new duty day with 2 dynamic assignment rows
const rModalForm=ui.form('Add / Edit Duty Day');
ui.set(rModalForm.querySelector('input[aria-label="Duty Date"]'),plusDate(10));
ui.set(rModalForm.querySelector('input[aria-label="Duty Start Time"]'),'08:15');
ui.fill('Sunday Revival Service','Pre-Teens Rally Day',rModalForm);
ui.set(rModalForm.querySelector('select[aria-label="Person in Charge"]'),'2');
ui.click(ui.btn('+ Add Duty Assignment',rModalForm));
await ui.until(()=>!!rModalForm.querySelector('input[aria-label="Specific Duty 2"]'));
ui.set(rModalForm.querySelector('select[aria-label="Task Member 1"]'),'2');
ui.set(rModalForm.querySelector('input[aria-label="Specific Duty 1"]'),'Pre-Teens Teaching');
ui.set(rModalForm.querySelector('select[aria-label="Task Member 2"]'),'3');
ui.set(rModalForm.querySelector('input[aria-label="Specific Duty 2"]'),'Worship & Games');
ui.submit(rModalForm);
ok('v7 UI: Manage Day-by-Day Roster modal saves new Duty Lead & multi-member task assignments',
 await ui.until(()=>ui.t().includes('Pre-Teens Rally Day')&&ui.t().includes('Pre-Teens Teaching')&&ui.t().includes('Worship & Games')));

// Test Copy Roster to Another Date in UI
const copyBtns=ui.qa('button').filter(b=>b.textContent.trim()==='Copy Roster to Another Date');
ui.click(copyBtns[copyBtns.length-1]);
await ui.until(()=>!!ui.q('input[aria-label="Copy Target Date"]'));
const copyForm=ui.form('Confirm Copy');
ui.set(copyForm.querySelector('input[aria-label="Copy Target Date"]'),plusDate(17));
ui.fill('Day / Service Label','Copied Pre-Teens Rally',copyForm);
ui.submit(copyForm);
ok('v7 UI: Copy Roster to Another Date clones roster day inside modal',
 await ui.until(()=>ui.t().includes('Copied Pre-Teens Rally')));

// Close modal and check Preview & Simulate Next SMS on schedule row
ui.click(ui.btn('Close'));
await ui.until(()=>!ui.t().includes('Add / Edit Duty Day'));
const simBtns=ui.qa('button').filter(b=>b.textContent.trim()==='Preview & Simulate Next SMS');
ui.click(simBtns[simBtns.length-1]);
ok('v7 UI: Preview & Simulate Next SMS displays personalized Role & Duty + message per recipient',
 await ui.until(()=>ui.t().includes('SMS Preview ·')&&ui.t().includes('Duty Lead in Charge')&&ui.t().includes('Assigned Duty')));

// Events tab displays Lead & Who is Handling What breakdown
ui.click(ui.btn('Events'));
await ui.until(()=>ui.t().includes('Sunday Revival Service')&&ui.t().includes('Lead:'));
ok('v7 UI: Events tab shows assigned departments with Duty Lead and member tasks',
 ui.t().includes('Lead: Grace Phiri')&&ui.t().includes('Check-in Desk & Parent Security Tags'));

/* ========================================================================
 * PART 3: CLOUDFLARE WORKER (src/index.js) — ROSTERS & PERSONALIZED SMS
 * ======================================================================== */
const wPosts=[];
const wSmsCalls=[];
const in20Mins=new Date(Date.now()+20*60000);
const lusakaDate=in20Mins.toLocaleDateString('en-CA',{timeZone:'Africa/Lusaka'});
const lusakaTime=in20Mins.toLocaleTimeString('en-GB',{timeZone:'Africa/Lusaka',hour:'2-digit',minute:'2-digit',hour12:false});

const env={SUPABASE_URL:'http://sb',SUPABASE_SERVICE_KEY:'k',SESSION_SECRET:'secret',GEO_ENFORCE:'false',AT_USERNAME:'sandbox',AT_API_KEY:'at_key',AT_FROM:'KHI'};
const J=x=>new Response(JSON.stringify(x),{headers:{'Content-Type':'application/json'}});

globalThis.fetch=async(url,o={})=>{
 const u=String(url),rawBody=o.body;
 if(u.includes('africastalking.com')){
  wSmsCalls.push(String(rawBody));
  const p=new URLSearchParams(String(rawBody));
  return J({SMSMessageData:{Recipients:[{statusCode:101,status:'Success',number:p.get('to')||'+260971234567',cost:'ZMW 0.15',messageId:'AT-V7'}]}});
 }
 const body=rawBody?JSON.parse(rawBody):null;
 if(u.includes('/rpc/staff_login'))return J([{id:1,role:'superadmin'}]);
 if(u.includes('/rpc/login_locked'))return J(false);
 if(u.includes('/rpc/feature_enabled')&&body?.p_key==='feature.login_otp')return J(false);
 if(u.includes('/rpc/feature_enabled')&&body?.p_key==='feature.sms')return J(true);
 if(u.includes('/rpc/feature_enabled')&&body?.p_key==='feature.dept_sms')return J(true);
 if(u.includes('/rpc/'))return J(null);
 if(u.includes('/rest/v1/staff?id=eq.1'))return J([{id:1,role:'superadmin',username:'super',full_name:'Apostle Felix Mwamba',branch_id:null,active:true}]);
 if(u.includes('/rest/v1/branches'))return J([{id:1,name:'KHI CITY CENTRE',kind:'center',parent_id:null,is_main:true,country_code:'ZM',currency_code:'ZMW',default_lang:'en'}]);
 if(u.includes('/rest/v1/settings')){
  if(u.includes('key=eq.dept_sms'))return J([{key:'dept_sms',value:{enabled:true,dispatchTime:'09:00'}}]);
  if(u.includes('key=eq.intl'))return J([{key:'intl',value:{hqCountry:'ZM',consolidationCurrency:'ZMW',defaultLang:'en',enabledCountries:['ZM'],enabledLanguages:['en'],ratesToZmw:{ZMW:1}}}]);
  return J([]);
 }
 if(u.includes('/rest/v1/church_departments'))return J([{id:7,branch_id:1,name:'Child Ministries',head_person_id:1,head_name:'Grace Phiri',head_phone:'0971234567',standard_duties:'Sunday School',sms_status:'active'}]);
 if(u.includes('/rest/v1/department_members'))return J([
  {id:1,department_id:7,person_id:1,member_id:1,full_name:'Grace Phiri',phone:'0971234567',email:'grace@khi.local'},
  {id:2,department_id:7,person_id:3,member_id:3,full_name:'Mary Tembo',phone:'0951234567',email:'mary@khi.local'}
 ]);
 if(u.includes('/rest/v1/department_rosters')){
  if(o.method==='POST'){wPosts.push(['roster_POST',body]);return J([{id:88,...body}])}
  if(o.method==='PATCH'||o.method==='DELETE'){wPosts.push(['roster_'+o.method,body]);return new Response(null,{status:204})}
  return J([{id:40,department_id:7,branch_id:1,duty_date:lusakaDate,day_label:'Urgent Children Service',target_type:'event',target_id:70,start_time:lusakaTime,lead_person_id:1,lead_name:'Grace Phiri',lead_phone:'0971234567'}]);
 }
 if(u.includes('/rest/v1/department_roster_tasks')){
  if(o.method==='POST'){wPosts.push(['roster_tasks_POST',body]);return new Response(null,{status:201})}
  if(o.method==='DELETE'){wPosts.push(['roster_tasks_DELETE',null]);return new Response(null,{status:204})}
  return J([
   {id:1,roster_id:40,person_id:1,member_id:1,full_name:'Grace Phiri',phone:'0971234567',task_title:'Check-in Desk & Parent Tags',reporting_time:'08:00',sort_order:0},
   {id:2,roster_id:40,person_id:3,member_id:3,full_name:'Mary Tembo',phone:'0951234567',task_title:'Juniors Bible Lesson',reporting_time:'08:30',sort_order:1}
  ]);
 }
 if(u.includes('/rest/v1/duty_assignments')){
  if(o.method==='PATCH'){wPosts.push(['duty_PATCH',body]);return new Response(null,{status:204})}
  return J([{id:50,department_id:7,target_type:'event',target_id:70,custom_duties:'Sunday School',sms_enabled:true,last_two_day_sent_at:null,two_day_count:0,urgent_30m_sent:false}]);
 }
 if(u.includes('/rest/v1/events'))return J([{id:70,branch_id:1,title:'Sunday Children Watch',event_date:lusakaDate,event_time:lusakaTime,location:'Children Hall'}]);
 if(u.includes('/rest/v1/programs')||u.includes('/rest/v1/services'))return J([]);
 if(u.includes('/rest/v1/people'))return J([
  {id:1,branch_id:1,full_name:'Grace Phiri',phone:'0971234567',email:'grace@khi.local',member_id:1},
  {id:3,branch_id:1,full_name:'Mary Tembo',phone:'0951234567',email:'mary@khi.local',member_id:3}
 ]);
 if(u.includes('/rest/v1/dept_sms_dispatches')||u.includes('/rest/v1/sms_log')||u.includes('/rest/v1/notifications')||u.includes('/rest/v1/audit_log')){
  wPosts.push([u.split('/rest/v1/')[1].split('?')[0],body]);
  return new Response(null,{status:201});
 }
 return J([]);
};

const H='https://t.example',call=(p,body,o={})=>w.fetch(new Request(H+p,body===undefined?o:{method:'POST',headers:{'Content-Type':'application/json',...(o.headers||{})},body:JSON.stringify(body)}),env);
const lr=await call('/api/staff/login',{username:'super',password:'good',app:'superadmin'});
const wCk={headers:{Cookie:lr.headers.get('Set-Cookie').split(';')[0]}};

const wDepts=await(await call('/api/admin/departments',undefined,wCk)).json();
ok('v7 worker: GET /api/admin/departments returns Child Ministries with hydrated rosters & next_roster',
 wDepts.departments[0]?.name==='Child Ministries'&&
 wDepts.departments[0]?.next_roster?.lead_name==='Grace Phiri'&&
 wDepts.departments[0]?.next_roster?.tasks?.length===2);

const wSaveRoster=await(await call('/api/admin/departments',{
 a:'roster_save',department_id:7,duty_date:plusDate(5),start_time:'08:30',day_label:'Youth & Kids Day',target_type:'custom',lead_person_id:3,
 tasks:[{person_id:3,task_title:'Lead Kids Choir',reporting_time:'08:00'}]
},wCk)).json();
ok('v7 worker: roster_save persists department_rosters, department_roster_tasks & writes audit logs',
 wSaveRoster.ok===true&&
 wPosts.some(x=>x[0]==='roster_POST'&&x[1].lead_name==='Mary Tembo')&&
 wPosts.some(x=>x[0]==='roster_tasks_POST'&&x[1][0].task_title==='Lead Kids Choir')&&
 wPosts.some(x=>x[0]==='audit_log'&&x[1].action==='roster_saved'));

const wCopyRoster=await(await call('/api/admin/departments',{a:'roster_copy',source_id:40,target_date:plusDate(12)},wCk)).json();
ok('v7 worker: roster_copy clones roster and tasks to new target date',
 wCopyRoster.ok===true&&
 wPosts.some(x=>x[0]==='roster_POST'&&x[1].duty_date===plusDate(12))&&
 wPosts.some(x=>x[0]==='audit_log'&&x[1].action==='roster_copied'));

wSmsCalls.length=0;
let cronP=null;
await w.scheduled({cron:'*/15 * * * *'},env,{waitUntil:p=>{cronP=p}});
if(cronP)await cronP;
const decodedSms=wSmsCalls.map(s=>new URLSearchParams(s).get('message')||'');
ok('v7 worker: scheduled() cron sends distinct personalized Duty Lead SMS and Task Member SMS',
 decodedSms.some(m=>m.includes('DUTY LEAD IN CHARGE')&&m.includes('Check-in Desk'))&&
 decodedSms.some(m=>m.includes('Lead in charge: Grace Phiri')&&m.includes('Juniors Bible Lesson')));

console.log(fails?`\n${fails} FAILED`:'\nAll v7 Child Ministries & Day-by-Day Duty Roster checks passed');
process.exit(fails?1:0);
