// End-to-end tests for v12: Member-Facing Department Leadership Directory, Dept Head / Assistant Roster Powers & Quick Role Switcher
import {JSDOM} from 'jsdom';
import {execFileSync} from 'child_process';
import fs from 'fs';
import {build} from 'esbuild';
import w from '../src/index.js';

execFileSync('node',['scripts/build-preview.mjs','test/.out/preview.html'],{stdio:'ignore'});
const html=fs.readFileSync('test/.out/preview.html','utf8');
await build({entryPoints:['web/src/mockapi.js'],bundle:true,format:'esm',platform:'node',outfile:'test/.out/mock-v12.mjs',logLevel:'silent'});
const {api}=await import('./.out/mock-v12.mjs');

let fails=0;
const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)fails++};
const plusDate=n=>{const d=new Date();d.setDate(d.getDate()+n);return d.toLocaleDateString('en-CA',{timeZone:'Africa/Lusaka'})};
const mustFail=async(fn)=>{try{await fn();return null}catch(e){return e}};

/* ========================================================================
 * PART 1: i18n KEY PARITY (ALL 10 LANGUAGES INCLUDE ALL 21 v12 KEYS)
 * ======================================================================== */
const i18nSrc=fs.readFileSync('web/src/i18n.jsx','utf8');
const v12Keys=['m_departments','dept_dir_title','dept_head_role','dept_asst_role','dept_fellow_members','btn_call','btn_whatsapp','btn_copy','copied_msg','my_duty_schedule','who_in_charge_today','my_assigned_task','team_task_breakdown','assigned_by_lbl','manage_dept_roster','dept_head_powers_badge','trigger_dept_sms','preview_as_role','no_dept_assigned','preview_member_view','back_to_admin_view'];
const langCountPerKey=k=>(i18nSrc.match(new RegExp(`\\b${k}:`,'g'))||[]).length;
ok('v12 i18n: all 21 new keys appear across all 10 language dictionaries',
 v12Keys.every(k=>langCountPerKey(k)===10));

/* ========================================================================
 * PART 2: MOCKAPI — PERMISSIONS, DIRECTORY, ROSTER POWERS & STRICT ISOLATION
 * ======================================================================== */
await api('/api/demo/reset',{});

// Login as Grace Phiri (Member id:1, Person id:1 — Department Head of Child Ministries branch 1)
await api('/api/member/login',{phone:'0971234567',password:'demo1234'});
const graceHome=await api('/api/member/home');
ok('v12 mock: Grace Phiri home shows dept_count > 0 and can_manage_depts === true',
 graceHome.me.dept_count>0&&graceHome.me.can_manage_depts===true&&graceHome.me.person_id===1&&graceHome.me.branch_id===1);

const graceDepts=await api('/api/member/departments');
const graceChild=graceDepts.departments.find(d=>d.name==='Child Ministries'&&d.branch_id===1);
const graceUsher=graceDepts.departments.find(d=>d.name==='Protocol & Ushering'&&d.branch_id===1);
ok('v12 mock: GET /api/member/departments returns Head, Assistant, emails, E.164 phones, fellow members & assigned_by',
 !!graceChild&&
 graceChild.can_manage_roster===true&&
 graceChild.is_head===true&&
 graceChild.head_name==='Grace Phiri'&&
 graceChild.head_email?.includes('@')&&
 graceChild.assistant_name==='Peter Mwansa'&&
 graceChild.assistant_email?.includes('@')&&
 Array.isArray(graceChild.fellow_members)&&graceChild.fellow_members.length>=3&&
 graceChild.rosters.some(r=>!!r.assigned_by));

// Grace adds a new day roster as Department Head
const newDutyDate=plusDate(9);
const savedByHead=await api('/api/member/department-roster',{
 a:'roster_save',
 department_id:graceChild.id,
 duty_date:newDutyDate,
 start_time:'08:30',
 day_label:'Sunday Kids Outreach',
 target_type:'custom',
 lead_person_id:2,
 tasks:[
  {person_id:2,task_title:'Children Team Coordination',reporting_time:'08:00'},
  {person_id:5,task_title:'Praise & Games Corner',reporting_time:'08:15'}
 ]
});
ok('v12 mock: Dept Head creates duty roster with assigned_by attribution',
 savedByHead.ok===true&&
 savedByHead.roster.lead_name==='Peter Mwansa'&&
 savedByHead.roster.assigned_by==='Grace Phiri (Department Head)'&&
 savedByHead.roster.tasks.length===2);

// Grace copies & triggers SMS for her department
const copyDutyDate=plusDate(16);
const copiedByHead=await api('/api/member/department-roster',{
 a:'roster_copy',
 source_id:savedByHead.id,
 target_date:copyDutyDate,
 start_time:'09:00',
 day_label:'Next Week Kids Outreach'
});
ok('v12 mock: Dept Head copies roster date with Department Head attribution',
 copiedByHead.ok===true&&copiedByHead.roster.duty_date===copyDutyDate&&copiedByHead.roster.assigned_by==='Grace Phiri (Department Head)');

const childSched=graceDepts.schedules.find(s=>s.department_id===graceChild.id);
const simByHead=await api('/api/member/department-roster',{a:'simulate_sms',id:childSched.id});
ok('v12 mock: Dept Head can simulate/trigger SMS reminders for own department',
 simByHead.ok===true&&simByHead.preview?.dispatch?.department_name==='Child Ministries');

ok('v12 mock: Dept Head can delete own department roster day',
 (await api('/api/member/department-roster',{a:'roster_delete',id:copiedByHead.id})).ok===true);

// Strict 403 boundary checks for Grace Phiri
const errOtherDept=await mustFail(()=>api('/api/member/department-roster',{
 a:'roster_save',department_id:2,duty_date:plusDate(12),start_time:'09:00',day_label:'Media Hack',lead_person_id:1,tasks:[{person_id:1,task_title:'Unauthorized'}]
}));
const errOtherBranchDept=await mustFail(()=>api('/api/member/department-roster',{
 a:'roster_save',department_id:9,duty_date:plusDate(12),start_time:'09:00',day_label:'NIPA Hack',lead_person_id:9,tasks:[{person_id:9,task_title:'Unauthorized'}]
}));
const errCrossBranchLead=await mustFail(()=>api('/api/member/department-roster',{
 a:'roster_save',department_id:graceChild.id,duty_date:plusDate(12),start_time:'09:00',day_label:'Cross Branch Lead',lead_person_id:9,tasks:[{person_id:1,task_title:'Test'}]
}));
const errCrossBranchTask=await mustFail(()=>api('/api/member/department-roster',{
 a:'roster_save',department_id:graceChild.id,duty_date:plusDate(12),start_time:'09:00',day_label:'Cross Branch Task',lead_person_id:1,tasks:[{person_id:9,task_title:'Test'}]
}));
const errAdminPanel=await mustFail(()=>api('/api/admin/overview'));
ok('v12 mock: strict 403 security blocks cross-dept, cross-branch dept, cross-branch person & admin panel for Dept Head',
 errOtherDept?.status===403&&
 errOtherBranchDept?.status===403&&
 errCrossBranchLead?.status===403&&
 errCrossBranchTask?.status===403&&
 errAdminPanel?.status===401);

// Switch to Super Admin and verify audit log has dept_roster_updated_by_lead
await api('/api/demo/switch-role',{role:'super'});
const superAudit=(await api('/api/admin/audit')).rows;
ok('v12 mock: dept_roster_updated_by_lead logged in audit trail with Grace Phiri (Department Head)',
 superAudit.some(r=>r.action==='dept_roster_updated_by_lead'&&r.detail.includes('Grace Phiri (Department Head)')));

// Switch to Regular Member (Mary Tembo, NIPA) via demo switcher
const swMember=await api('/api/demo/switch-role',{role:'dept_member'});
const maryHome=await api('/api/member/home');
const maryDepts=await api('/api/member/departments');
const nipaChild=maryDepts.departments.find(d=>d.name==='Child Ministries'&&d.branch_id===2);
const errMaryManage=await mustFail(()=>api('/api/member/department-roster',{
 a:'roster_save',department_id:nipaChild.id,duty_date:plusDate(11),start_time:'09:00',day_label:'Unauthorized Member Edit',lead_person_id:3,tasks:[{person_id:3,task_title:'Test'}]
}));
ok('v12 mock: regular dept member Mary Tembo sees NIPA Head/Assistant directory, can_manage_depts=false & gets 403 on manage',
 swMember.role==='dept_member'&&
 maryHome.me.dept_count>0&&
 maryHome.me.can_manage_depts===false&&
 !!nipaChild&&
 nipaChild.can_manage_roster===false&&
 nipaChild.head_name==='Samuel Phiri'&&
 nipaChild.assistant_name==='Victor Banda'&&
 errMaryManage?.status===403);

// Empty DB -> demo switch-role auto-reseeds cleanly
await api('/api/demo/empty',{});
const swAfterEmpty=await api('/api/demo/switch-role',{role:'dept_head'});
ok('v12 mock: switch-role auto-reseeds if demo database was emptied',
 swAfterEmpty.ok===true&&swAfterEmpty.role==='dept_head');

/* ========================================================================
 * PART 3: JSDOM UI — MY DEPARTMENTS, CONTACT LINKS, ROSTER MANAGEMENT, ROLE SWITCHER
 * ======================================================================== */
function boot(hash){
 const dom=new JSDOM(html,{runScripts:'dangerously',url:'https://preview.test/#'+hash,pretendToBeVisual:true});
 const w=dom.window,d=w.document;
 w.confirm=()=>true;w.prompt=()=>'test';w.alert=()=>{};
 let clipCopied='';
 Object.defineProperty(w.navigator,'clipboard',{configurable:true,value:{writeText:async txt=>{clipCopied=txt}}});
 const t=()=>d.getElementById('root').textContent,qa=s=>[...d.querySelectorAll(s)],q=s=>d.querySelector(s);
 const until=async(f,ms=8000)=>{const s=Date.now();while(Date.now()-s<ms){try{if(f())return true}catch{}await new Promise(r=>setTimeout(r,15))}return false};
 const set=(el,v)=>{const P=el.tagName==='SELECT'?w.HTMLSelectElement:el.tagName==='TEXTAREA'?w.HTMLTextAreaElement:w.HTMLInputElement;Object.getOwnPropertyDescriptor(P.prototype,'value').set.call(el,v);el.dispatchEvent(new w.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))};
 const field=(ph,scope=d)=>[...scope.querySelectorAll('input')].find(i=>(i.placeholder||'').includes(ph));
 const fill=(ph,v,scope)=>set(field(ph,scope),v);
 const click=el=>el.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}));
 const btn=(txt,scope=d)=>[...scope.querySelectorAll('button,a')].find(e=>e.textContent.trim()===txt);
 const form=(txt,scope=d)=>[...scope.querySelectorAll('form')].find(f=>f.textContent.includes(txt));
 const submit=f=>f.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 return{dom,w,d,t,qa,q,until,set,fill,field,click,btn,form,submit,getClip:()=>clipCopied};
}

// Member login has zero RoleSwitcher / internal portal links
const ui=boot('/member/');
await ui.until(()=>ui.t().includes('Member Sign in'));
ok('v12 UI: /member/ login hides RoleSwitcher and internal Dev Console links',
 ui.qa('.role-btn').length===0&&!ui.t().includes('Dev Console'));
ui.fill('Phone number','0971234567');ui.fill('Password','demo1234');ui.submit(ui.form('Member Sign in'));
await ui.until(()=>ui.t().includes('Upcoming events'));
ui.click(ui.btn('My Departments'));
await ui.until(()=>ui.t().includes('Department Leadership Directory')&&ui.t().includes('Department Roster Management Unlocked'));

const telLinks=ui.qa('a[href^="tel:"]').map(a=>a.getAttribute('href'));
const waLinks=ui.qa('a[href^="https://wa.me/"]').map(a=>a.getAttribute('href'));
ok('v12 UI: Grace Phiri My Departments shows Leadership Directory, clickable tel:/WhatsApp links, fellow members & roster unlock',
 ui.t().includes('My Departments')&&
 ui.t().includes('DEPARTMENT HEAD')&&
 ui.t().includes('ASSISTANT HEAD')&&
 ui.t().includes('Peter Mwansa')&&
 ui.t().includes('Fellow Department Members')&&
 telLinks.length>=2&&waLinks.length>=2);

// Click Copy phone button and confirm clipboard + Copied indicator
const copyBtns=ui.qa('button.contact-pill');
ui.click(copyBtns[0]);
ok('v12 UI: Copy button copies leader phone and shows inline Copied indicator',
 await ui.until(()=>ui.t().includes('Copied')&&ui.getClip().startsWith('+260')));

// Open Manage Duty Roster form on Child Ministries (second Manage button in list; verify by form title)
const manageBtns=ui.qa('button').filter(b=>b.textContent.trim()==='Manage Duty Roster');
ui.click(manageBtns[manageBtns.length-1]);
await ui.until(()=>ui.t().includes('Manage Duty Roster · Child Ministries'));
const rosterForm=ui.form('Manage Duty Roster · Child Ministries');
ui.set(rosterForm.querySelector('input[aria-label="Duty Date"]'),plusDate(14));
ui.set(rosterForm.querySelector('input[aria-label="Duty Start Time"]'),'08:45');
ui.fill('Sunday Revival Service','Children Talent Sunday',rosterForm);
ui.set(rosterForm.querySelector('select[aria-label="Person in Charge"]'),'2');
ui.set(rosterForm.querySelector('select[aria-label="Task Member 1"]'),'5');
ui.set(rosterForm.querySelector('input[aria-label="Specific Duty 1"]'),'Drama & Memory Verse Coach');
ui.submit(rosterForm);
ok('v12 UI: Dept Head saves new duty day live and displays Assigned by: Grace Phiri (Department Head)',
 await ui.until(()=>ui.t().includes('Children Talent Sunday')&&ui.t().includes('Drama & Memory Verse Coach')&&ui.t().includes('Assigned by: Grace Phiri (Department Head)')));

// Sign in directly as Regular Department Member (Mary Tembo) on /member/
const uiMary=boot('/member/');
await uiMary.until(()=>uiMary.t().includes('Member Sign in'));
uiMary.fill('Phone number','0951234567');uiMary.fill('Password','demo1234');uiMary.submit(uiMary.form('Member Sign in'));
await uiMary.until(()=>uiMary.t().includes('Upcoming events'));
uiMary.click(uiMary.btn('My Departments'));
await uiMary.until(()=>uiMary.t().includes('Samuel Phiri')&&uiMary.t().includes('Victor Banda'));
ok('v12 UI: Mary Tembo sees NIPA Head (Samuel Phiri), Assistant (Victor Banda), My Assigned Task & NO Manage Duty Roster button',
 uiMary.t().includes('Samuel Phiri')&&
 uiMary.t().includes('Victor Banda')&&
 uiMary.t().includes('My Assigned Task')&&
 !uiMary.t().includes('Manage Duty Roster'));

// RoleSwitcher on internal portal (/superadmin/) uses custom popover button (zero <select> interference) and opens Super Admin -> Preview Member View
const uiSa=boot('/superadmin/');
await uiSa.until(()=>uiSa.t().includes('Super Admin Sign in')&&!!uiSa.q('.role-btn'));
ok('v12 UI: RoleSwitcher on internal portal uses custom popover button (zero <select> interference)',
 uiSa.qa('.role-btn').length===1&&uiSa.qa('select').length===0);
uiSa.click(uiSa.q('.role-btn'));
await uiSa.until(()=>!!uiSa.q('.role-pop'));
uiSa.click(uiSa.qa('.role-opt').find(x=>x.textContent.includes('Super Admin')));
await uiSa.until(()=>uiSa.t().includes('Churches · live')&&uiSa.btn('Departments'));
uiSa.click(uiSa.btn('Departments'));
await uiSa.until(()=>uiSa.t().includes('Preview Member View'));
uiSa.click(uiSa.qa('button').find(b=>b.textContent.includes('Preview Member View')));
ok('v12 UI: Super Admin Departments tab supports Preview Member View & Back to Admin View',
 await uiSa.until(()=>uiSa.t().includes('Department Leadership Directory')&&uiSa.t().includes('Back to Admin View')));
uiSa.click(uiSa.qa('button').find(b=>b.textContent.includes('Back to Admin View')));
await uiSa.until(()=>uiSa.t().includes('Today / Next Scheduled Duty'));

/* ========================================================================
 * PART 4: CLOUDFLARE WORKER (src/index.js) — /api/member/departments & /api/member/department-roster
 * ======================================================================== */
const wWrites=[];
const env={SUPABASE_URL:'http://sb',SUPABASE_SERVICE_KEY:'k',SESSION_SECRET:'secret',GEO_ENFORCE:'false'};
const J=x=>new Response(JSON.stringify(x),{headers:{'Content-Type':'application/json'}});

globalThis.fetch=async(url,o={})=>{
 const u=String(url),rawBody=o.body,body=rawBody?JSON.parse(rawBody):null;
 if(u.includes('/rpc/member_login'))return J(1);
 if(u.includes('/rpc/login_locked'))return J(false);
 if(u.includes('/rpc/feature_enabled'))return J(body?.p_key==='feature.login_otp'||body?.p_key==='feature.sms'?false:true);
 if(u.includes('/rpc/feature_flag_explicit'))return J(null);
 if(u.includes('/rpc/'))return J(null);
 if(u.includes('/rest/v1/members?id=eq.1'))return J([{id:1,branch_id:1,full_name:'Grace Phiri',phone:'+260971234567',country_code:'ZM',preferred_language:'en',must_change:false,department:'Child Ministries',branches:{name:'KHI CITY CENTRE'}}]);
 if(u.includes('/rest/v1/people?member_id=eq.1'))return J([{id:1,branch_id:1,full_name:'Grace Phiri'}]);
 if(u.includes('/rest/v1/branches'))return J([
  {id:1,name:'KHI CITY CENTRE',kind:'center',parent_id:null,is_main:true,country_code:'ZM',currency_code:'ZMW',default_lang:'en'},
  {id:2,name:'NIPA FELLOWSHIP',kind:'fellowship',parent_id:1,is_main:false,country_code:'ZM',currency_code:'ZMW',default_lang:'en'}
 ]);
 if(u.includes('/rest/v1/settings')){
  if(u.includes('key=eq.intl'))return J([{key:'intl',value:{hqCountry:'ZM',consolidationCurrency:'ZMW',defaultLang:'en',enabledCountries:['ZM'],enabledLanguages:['en'],ratesToZmw:{ZMW:1}}}]);
  return J([]);
 }
 if(u.includes('/rest/v1/church_departments'))return J([
  {id:7,branch_id:1,name:'Child Ministries',head_person_id:1,assistant_person_id:2,standard_duties:'Sunday School',sms_status:'active'},
  {id:2,branch_id:1,name:'Media & Sound',head_person_id:4,assistant_person_id:5,standard_duties:'Sound & Livestream',sms_status:'active'},
  {id:9,branch_id:2,name:'Child Ministries',head_person_id:9,assistant_person_id:10,standard_duties:'Kids Bible Class',sms_status:'active'}
 ]);
 if(u.includes('/rest/v1/department_members'))return J([
  {id:1,department_id:7,person_id:1,member_id:1,full_name:'Grace Phiri',phone:'+260971234567',email:'grace@khi.local'},
  {id:2,department_id:7,person_id:2,member_id:2,full_name:'Peter Mwansa',phone:'+260961234567',email:'peter@khi.local'},
  {id:3,department_id:9,person_id:9,member_id:9,full_name:'Samuel Phiri',phone:'+260977880101',email:'samuel@khi.local'}
 ]);
 if(u.includes('/rest/v1/people'))return J([
  {id:1,branch_id:1,full_name:'Grace Phiri',phone:'+260971234567',email:'grace@khi.local',member_id:1,country_code:'ZM',preferred_language:'en'},
  {id:2,branch_id:1,full_name:'Peter Mwansa',phone:'+260961234567',email:'peter@khi.local',member_id:2,country_code:'ZM',preferred_language:'en'},
  {id:9,branch_id:2,full_name:'Samuel Phiri',phone:'+260977880101',email:'samuel@khi.local',member_id:9,country_code:'ZM',preferred_language:'en'}
 ]);
 if(u.includes('/rest/v1/department_rosters')){
  if(o.method==='POST'){wWrites.push(['roster_POST',body]);return J([{id:99,...body}])}
  return J([{id:40,department_id:7,branch_id:1,duty_date:plusDate(2),day_label:'Sunday Service',target_type:'custom',start_time:'09:00',lead_person_id:1,lead_name:'Grace Phiri',lead_phone:'+260971234567',assigned_by:'Church Administration'}]);
 }
 if(u.includes('/rest/v1/department_roster_tasks')){
  if(o.method==='POST'){wWrites.push(['tasks_POST',body]);return new Response(null,{status:201})}
  if(o.method==='DELETE')return new Response(null,{status:204});
  return J([{id:1,roster_id:40,person_id:1,member_id:1,full_name:'Grace Phiri',task_title:'Check-in Desk',reporting_time:'08:00',sort_order:0}]);
 }
 if(u.includes('/rest/v1/audit_log')){
  wWrites.push(['audit_POST',body]);
  return new Response(null,{status:201});
 }
 return J([]);
};

const H='https://t.example',call=(p,body,o={})=>w.fetch(new Request(H+p,body===undefined?o:{method:'POST',headers:{'Content-Type':'application/json',...(o.headers||{})},body:JSON.stringify(body)}),env);
const mLogin=await call('/api/member/login',{phone:'0971234567',password:'good'});
const mCk={headers:{Cookie:mLogin.headers.get('Set-Cookie').split(';')[0]}};

const wHome=await(await call('/api/member/home',undefined,mCk)).json();
ok('v12 worker: GET /api/member/home returns dept_count, can_manage_depts, branch_id, person_id',
 wHome.me?.dept_count===1&&wHome.me?.can_manage_depts===true&&wHome.me?.branch_id===1&&wHome.me?.person_id===1);

const wDepts=await(await call('/api/member/departments',undefined,mCk)).json();
ok('v12 worker: GET /api/member/departments returns hydrated leadership directory & fellow members',
 wDepts.departments?.length===1&&
 wDepts.departments[0].head_name==='Grace Phiri'&&
 wDepts.departments[0].head_email==='grace@khi.local'&&
 wDepts.departments[0].assistant_name==='Peter Mwansa'&&
 wDepts.departments[0].fellow_members?.length===2&&
 wDepts.departments[0].can_manage_roster===true);

const wSave=await call('/api/member/department-roster',{
 a:'roster_save',department_id:7,duty_date:plusDate(5),start_time:'08:30',day_label:'Head Roster Save',target_type:'custom',lead_person_id:2,
 tasks:[{person_id:2,task_title:'Lead Class',reporting_time:'08:00'}]
},mCk);
const wSaveJson=await wSave.json();
ok('v12 worker: Dept Head saves roster with assigned_by and writes dept_roster_updated_by_lead audit',
 wSave.status===200&&
 wSaveJson.ok===true&&
 wWrites.some(x=>x[0]==='roster_POST'&&x[1].assigned_by==='Grace Phiri (Department Head)')&&
 wWrites.some(x=>x[0]==='audit_POST'&&x[1].action==='dept_roster_updated_by_lead'));

const wForbidOtherDept=await call('/api/member/department-roster',{
 a:'roster_save',department_id:2,duty_date:plusDate(6),start_time:'09:00',day_label:'Forbidden',lead_person_id:1,tasks:[{person_id:1,task_title:'X'}]
},mCk);
const wForbidCrossBranchDept=await call('/api/member/department-roster',{
 a:'roster_save',department_id:9,duty_date:plusDate(6),start_time:'09:00',day_label:'Forbidden',lead_person_id:9,tasks:[{person_id:9,task_title:'X'}]
},mCk);
const wForbidCrossBranchPerson=await call('/api/member/department-roster',{
 a:'roster_save',department_id:7,duty_date:plusDate(6),start_time:'09:00',day_label:'Forbidden',lead_person_id:9,tasks:[{person_id:1,task_title:'X'}]
},mCk);
ok('v12 worker: returns 403 for non-head dept, cross-branch dept & cross-branch person assignment',
 wForbidOtherDept.status===403&&wForbidCrossBranchDept.status===403&&wForbidCrossBranchPerson.status===403);

console.log(fails?`\n${fails} FAILED`:'\nAll v12 Member Departments, Leadership Directory & Role Switcher checks passed');
process.exit(fails?1:0);
