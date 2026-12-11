// End-to-end tests for v13: Strict Department-Scoped Visibility & Automatic Default Leader Fallback
import {JSDOM} from 'jsdom';
import {execFileSync} from 'child_process';
import fs from 'fs';
import {build} from 'esbuild';
import w from '../src/index.js';
import {formatDutySms} from '../web/src/intl.js';

execFileSync('node',['scripts/build-preview.mjs','test/.out/preview.html'],{stdio:'ignore'});
const html=fs.readFileSync('test/.out/preview.html','utf8');
await build({entryPoints:['web/src/mockapi.js'],bundle:true,format:'esm',platform:'node',outfile:'test/.out/mock-v13.mjs',logLevel:'silent'});
const {api}=await import('./.out/mock-v13.mjs');

let fails=0;
const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)fails++};
const plusDate=n=>{const d=new Date();d.setDate(d.getDate()+n);return d.toLocaleDateString('en-CA',{timeZone:'Africa/Lusaka'})};
const mustFail=async(fn)=>{try{await fn();return null}catch(e){return e}};

/* ========================================================================
 * PART 1: i18n PARITY (ALL 10 LANGUAGES) & 10-LANGUAGE SMS FALLBACK PARITY
 * ======================================================================== */
const i18nSrc=fs.readFileSync('web/src/i18n.jsx','utf8');
const v13Keys=['no_dept_assigned','event_duty_schedule','assigned_event_lead','default_leader_fallback_lbl','default_leader_badge','dept_team_roster','assign_lead_tasks_btn'];
const langCountPerKey=k=>(i18nSrc.match(new RegExp(`\\b${k}:`,'g'))||[]).length;
ok('v13 i18n: all 7 new/updated keys appear across all 10 language dictionaries',
 v13Keys.every(k=>langCountPerKey(k)===10)&&
 i18nSrc.includes('You are not currently assigned to a ministry department. Contact your Branch Admin or Department Head to be added.'));

const allLangs=['en','bem','ny','fr','pt','sw','es','ar','zh','hi'];
const leadSmsOk=allLangs.every(l=>{
 const s=formatDutySms({lang:l,kind:'two_day',memberName:'Grace Phiri',departmentName:'Child Ministries',eventTitle:'Prayer Night',dateStr:plusDate(1),timeStr:'18:00',venue:'Main Sanctuary',isLead:true,isDefaultFallback:true,defaultLeadRole:'head',leadName:'Grace Phiri (Head) & Peter Mwansa (Assistant)',teamSummary:''});
 return typeof s==='string'&&s.length>40&&s.includes('Grace Phiri')&&s.includes('Child Ministries');
});
const memSmsOk=allLangs.every(l=>{
 const s=formatDutySms({lang:l,kind:'urgent_30m',memberName:'Sarah Banda',departmentName:'Child Ministries',eventTitle:'Prayer Night',dateStr:plusDate(1),timeStr:'18:00',venue:'Main Sanctuary',isLead:false,isDefaultFallback:true,leadName:'Grace Phiri (Head) & Peter Mwansa (Assistant)'});
 return typeof s==='string'&&s.length>40&&s.includes('Sarah Banda')&&s.includes('Grace Phiri (Head)');
});
ok('v13 intl: formatDutySms supports Default Leader Fallback in all 10 languages (2-day & 30-min)',
 leadSmsOk&&memSmsOk);

/* ========================================================================
 * PART 2: MOCKAPI — STRICT DEPARTMENT ISOLATION & ZERO SYSTEM-WIDE ACCESS
 * ======================================================================== */
await api('/api/demo/reset',{});

// 2A. Grace Phiri (Child Ministries Head, KHI City Centre) sees ONLY Child Ministries (City Centre)
await api('/api/member/login',{phone:'0971234567',password:'demo1234'});
const graceHome=await api('/api/member/home');
const graceDepts=await api('/api/member/departments');
const graceDeptNames=graceDepts.departments.map(d=>`${d.name}@${d.branch_id}`);
const errGraceAdmin=await mustFail(()=>api('/api/admin/overview'));
const errGraceAdminDepts=await mustFail(()=>api('/api/admin/departments'));
const errGraceAudit=await mustFail(()=>api('/api/admin/audit'));
const errGraceStaff=await mustFail(()=>api('/api/staff/home'));
const errGraceDev=await mustFail(()=>api('/api/dev/state'));
const errGraceOtherDept=await mustFail(()=>api('/api/member/department-roster',{a:'roster_save',department_id:2,duty_date:plusDate(5),start_time:'09:00',day_label:'Bypass',lead_person_id:1,tasks:[{person_id:1,task_title:'X'}]}));
const errGraceNipaDept=await mustFail(()=>api('/api/member/department-roster',{a:'roster_save',department_id:9,duty_date:plusDate(5),start_time:'09:00',day_label:'Bypass',lead_person_id:9,tasks:[{person_id:9,task_title:'X'}]}));

ok('v13 mock isolation (Grace Phiri): strictly scoped to Child Ministries@1 only & blocked from other depts/branches/admin/staff/dev',
 graceHome.me.dept_count===1&&
 graceDepts.departments.length===1&&
 graceDeptNames[0]==='Child Ministries@1'&&
 graceDepts.schedules.every(s=>s.department_id===7)&&
 errGraceAdmin?.status===401&&
 errGraceAdminDepts?.status===401&&
 errGraceAudit?.status===401&&
 errGraceStaff?.status===401&&
 errGraceDev?.status===404&&
 errGraceOtherDept?.status===403&&
 errGraceNipaDept?.status===403);

// 2B. Mary Tembo (Child Ministries Member, NIPA Fellowship) sees ONLY Child Ministries@2 & zero PII/admin data
await api('/api/demo/switch-role',{role:'dept_member'});
const maryHome=await api('/api/member/home');
const maryDepts=await api('/api/member/departments');
const maryFellow=maryDepts.departments[0]?.fellow_members||[];
const errMaryRoster=await mustFail(()=>api('/api/member/department-roster',{a:'roster_save',department_id:9,duty_date:plusDate(5),start_time:'09:00',day_label:'Bypass',lead_person_id:3,tasks:[{person_id:3,task_title:'X'}]}));

ok('v13 mock isolation (Mary Tembo): strictly scoped to Child Ministries@2, zero people/targets, no member PII on fellow_members, 403 on write',
 maryHome.me.dept_count===1&&
 maryDepts.departments.length===1&&
 maryDepts.departments[0].id===9&&
 maryDepts.departments[0].branch_id===2&&
 maryDepts.departments[0].can_manage_roster===false&&
 maryDepts.people.length===0&&
 maryDepts.targets.length===0&&
 maryDepts.schedules.every(s=>s.department_id===9&&s.recipients===undefined)&&
 maryFellow.length>=3&&
 maryFellow.every(f=>f.phone===undefined&&f.email===undefined&&f.address===undefined&&f.birth_date===undefined)&&
 errMaryRoster?.status===403);

// 2C. Sarah Banda (Regular Child Ministries Member, KHI City Centre) sees ONLY Child Ministries@1 & zero PII
await api('/api/member/login',{phone:'0979111222',password:'demo1234'});
const sarahDepts=await api('/api/member/departments');
const sarahFellow=sarahDepts.departments[0]?.fellow_members||[];
ok('v13 mock isolation (Sarah Banda): City Centre regular member sees ONLY Child Ministries@1 with stripped PII',
 sarahDepts.departments.length===1&&
 sarahDepts.departments[0].id===7&&
 sarahDepts.departments[0].can_manage_roster===false&&
 sarahDepts.people.length===0&&
 sarahDepts.targets.length===0&&
 sarahFellow.some(f=>f.full_name==='Sarah Banda')&&
 sarahFellow.every(f=>f.phone===undefined&&f.email===undefined&&f.address===undefined));

// 2D. Mere Member (NIPA-MAIN CAMPUS FELLOWSHIP, 0 departments) receives empty departments & dept_count === 0
await api('/api/member/login',{phone:'+260975000058',password:'demo1234'});
const thaboHome=await api('/api/member/home');
const thaboDepts=await api('/api/member/departments');
ok('v13 mock isolation (0-department member at NIPA Main): dept_count=0 and departments=[]',
 thaboHome.me.dept_count===0&&
 thaboHome.me.can_manage_depts===false&&
 thaboDepts.departments.length===0&&
 thaboDepts.schedules.length===0);

/* ========================================================================
 * PART 3: DEFAULT LEADER FALLBACK — SCHEDULE & AUTOMATED 2-DAY / 30-MIN SMS
 * ======================================================================== */
await api('/api/demo/switch-role',{role:'dept_head'});
const graceSched=await api('/api/member/departments');
const childSchedItems=graceSched.departments[0]?.duty_schedule||[];
const assignedSunday=childSchedItems.find(x=>x.target_type==='event'&&x.target_id===1);
const unassignedPrayerNight=childSchedItems.find(x=>x.target_type==='event'&&x.target_id===2);
const unassignedBuilding=childSchedItems.find(x=>x.target_type==='program'&&x.target_id===1);

ok('v13 fallback schedule: explicit event shows Assigned Lead; unassigned events/programs fall back to Head & Assistant',
 assignedSunday?.has_explicit_lead===true&&
 assignedSunday?.effective_lead_mode==='assigned'&&
 assignedSunday?.assigned_lead_name==='Grace Phiri'&&
 unassignedPrayerNight?.has_explicit_lead===false&&
 unassignedPrayerNight?.effective_lead_mode==='default_leaders'&&
 unassignedPrayerNight?.default_lead_summary==='Grace Phiri (Head) & Peter Mwansa (Assistant)'&&
 unassignedBuilding?.has_explicit_lead===false&&
 unassignedBuilding?.effective_lead_mode==='default_leaders');

// Remove explicit roster 1 so Sunday Revival Service (assignment 7) falls back to Department Leadership
const sundayAssign=graceSched.schedules.find(s=>s.department_id===7&&s.target_type==='event'&&s.target_id===1);
await api('/api/member/department-roster',{a:'roster_delete',id:assignedSunday.roster_id});
const afterDeleteDepts=await api('/api/member/departments');
const sundayAfterDelete=afterDeleteDepts.departments[0].duty_schedule.find(x=>x.target_type==='event'&&x.target_id===1);
const smsFallbackRes=await api('/api/member/department-roster',{a:'simulate_sms',id:sundayAssign.id});
const fbDeliveries=smsFallbackRes.preview?.deliveries||[];
const fbGrace=fbDeliveries.find(d=>d.name==='Grace Phiri');
const fbPeter=fbDeliveries.find(d=>d.name==='Peter Mwansa');
const fbSarah=fbDeliveries.find(d=>d.name==='Sarah Banda');

ok('v13 fallback SMS (2-Day / 30-Min): unassigned event alerts BOTH Head & Assistant as Default Leads and names them to members',
 !!sundayAssign&&
 sundayAfterDelete?.has_explicit_lead===false&&
 sundayAfterDelete?.effective_lead_mode==='default_leaders'&&
 fbGrace?.role==='Default Lead (Department Head)'&&
 (fbGrace?.message.includes('Default — Department Leadership')||fbGrace?.message.includes('DEFAULT DUTY LEAD'))&&
 fbPeter?.role==='Default Lead (Assistant Head)'&&
 (fbPeter?.message.includes('Default — Department Leadership')||fbPeter?.message.includes('DEFAULT DUTY LEAD'))&&
 fbSarah?.role==='Department Member'&&
 fbSarah?.message.includes('Default Leads (Department Leadership): Grace Phiri (Head) & Peter Mwansa (Assistant)'));

// Assign explicit lead (Peter Mwansa) for Sunday Revival Service -> fallback transitions dynamically to explicit Assigned Lead
await api('/api/member/department-roster',{
 a:'roster_save',department_id:7,duty_date:sundayAfterDelete.duty_date,start_time:'08:30',
 day_label:'Sunday Revival Service',target_type:'event',target_id:1,lead_person_id:2,
 tasks:[{person_id:5,task_title:'Children Check-in Oversight',reporting_time:'08:00'}]
});
const afterAssignDepts=await api('/api/member/departments');
const sundayAfterAssign=afterAssignDepts.departments[0].duty_schedule.find(x=>x.target_type==='event'&&x.target_id===1);
const smsExplicitRes=await api('/api/member/department-roster',{a:'simulate_sms',id:sundayAssign.id});
const exDeliveries=smsExplicitRes.preview?.deliveries||[];
const exPeter=exDeliveries.find(d=>d.name==='Peter Mwansa');
const exGrace=exDeliveries.find(d=>d.name==='Grace Phiri');

ok('v13 fallback transition: assigning explicit Event Lead dynamically switches schedule & SMS off Default Fallback',
 sundayAfterAssign?.has_explicit_lead===true&&
 sundayAfterAssign?.assigned_lead_name==='Peter Mwansa'&&
 exPeter?.role==='Duty Lead in Charge'&&
 exPeter?.message.includes('DUTY LEAD IN CHARGE')&&
 !exPeter?.message.includes('DEFAULT DUTY LEAD')&&
 exGrace?.role==='Department Member');

/* ========================================================================
 * PART 4: JSDOM UI — ISOLATION, FALLBACK BADGES, ROLE SWITCHER & EMPTY STATE
 * ======================================================================== */
await api('/api/demo/reset',{});

function boot(hash){
 const dom=new JSDOM(html,{runScripts:'dangerously',url:'https://preview.test/#'+hash,pretendToBeVisual:true});
 const w=dom.window,d=w.document;
 w.confirm=()=>true;w.prompt=()=>'test';w.alert=()=>{};
 Object.defineProperty(w.navigator,'clipboard',{configurable:true,value:{writeText:async()=>{}}});
 const t=()=>d.getElementById('root').textContent,qa=s=>[...d.querySelectorAll(s)],q=s=>d.querySelector(s);
 const until=async(f,ms=8000)=>{const s=Date.now();while(Date.now()-s<ms){try{if(f())return true}catch{}await new Promise(r=>setTimeout(r,15))}return false};
 const set=(el,v)=>{const P=el.tagName==='SELECT'?w.HTMLSelectElement:el.tagName==='TEXTAREA'?w.HTMLTextAreaElement:w.HTMLInputElement;Object.getOwnPropertyDescriptor(P.prototype,'value').set.call(el,v);el.dispatchEvent(new w.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))};
 const field=(ph,scope=d)=>[...scope.querySelectorAll('input')].find(i=>(i.placeholder||'').includes(ph));
 const fill=(ph,v,scope)=>set(field(ph,scope),v);
 const click=el=>el.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}));
 const btn=(txt,scope=d)=>[...scope.querySelectorAll('button,a')].find(e=>e.textContent.trim()===txt);
 const submit=f=>f.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 return{dom,w,d,t,qa,q,until,set,fill,field,click,btn,submit};
}

const uiAdm=boot('/admin/');
await uiAdm.until(()=>uiAdm.t().includes('Admin Sign in')&&!!uiAdm.q('.role-btn'));
uiAdm.click(uiAdm.q('.role-btn'));
await uiAdm.until(()=>!!uiAdm.q('.role-pop'));
const roleOptsText=uiAdm.qa('.role-opt').map(x=>x.textContent);
ok('v13 UI RoleSwitcher (Admin portal): displays updated Grace Phiri (Child Ministries Head) & Mary Tembo (Child Ministries Member) labels',
 roleOptsText.some(x=>x.includes('Grace Phiri (Child Ministries Head)'))&&
 roleOptsText.some(x=>x.includes('Mary Tembo (Child Ministries Member)')));

// Sign in directly as Grace Phiri on /member/ -> verify strict Child Ministries only + Default Fallback + NO Super Admin/Admin tabs or RoleSwitcher
const ui=boot('/member/');
await ui.until(()=>ui.t().includes('Member Sign in'));
ui.fill('Phone number','0971234567');ui.fill('Password','demo1234');ui.submit(ui.q('form'));
await ui.until(()=>ui.t().includes('Upcoming events'));
ui.click(ui.btn('My Departments'));
await ui.until(()=>ui.t().includes('Event & Service Duty Leadership Schedule')&&ui.t().includes('Default: Led by Department Leaders'));
const graceCards=ui.qa('.dept-member-card');
const navText=ui.q('header nav')?.textContent||'';
ok('v13 UI (Grace Phiri): shows 1 dept card (Child Ministries), Default Fallback badge & zero Admin/SuperAdmin nav tabs',
 graceCards.length===1&&
 graceCards[0].textContent.includes('Child Ministries')&&
 !ui.t().includes('Media & Sound')&&
 !ui.t().includes('Protocol & Ushering')&&
 ui.t().includes('Assigned Event Lead:')&&
 ui.t().includes('Default: Led by Department Leaders')&&
 ui.t().includes('Grace Phiri (Head) & Peter Mwansa (Assistant)')&&
 ui.t().includes('Department Team Roster')&&
 !ui.q('.role-btn')&&
 !navText.includes('Overview')&&
 !navText.includes('Admins')&&
 !navText.includes('Audit'));

// Click Assign Lead & Tasks button on a default fallback row -> form opens pre-populated
const assignQuickBtn=ui.qa('button').find(b=>b.textContent.trim()==='Assign Lead & Tasks');
ui.click(assignQuickBtn);
await ui.until(()=>ui.t().includes('Manage Duty Roster · Child Ministries'));
ok('v13 UI (Grace Phiri): quick Assign Lead & Tasks button on fallback event opens roster editor pre-populated',
 !!ui.q('select[aria-label="Person in Charge"]'));

// Sign in directly as Mary Tembo on /member/ -> verify strictly NIPA Child Ministries only & read-only
const uiMary=boot('/member/');
await uiMary.until(()=>uiMary.t().includes('Member Sign in'));
uiMary.fill('Phone number','0951234567');uiMary.fill('Password','demo1234');uiMary.submit(uiMary.q('form'));
await uiMary.until(()=>uiMary.t().includes('Upcoming events'));
uiMary.click(uiMary.btn('My Departments'));
await uiMary.until(()=>uiMary.t().includes('Samuel Phiri')&&uiMary.t().includes('NIPA-MAIN CAMPUS FELLOWSHIP'));
const maryCards=uiMary.qa('.dept-member-card');
ok('v13 UI (Mary Tembo): shows 1 NIPA Child Ministries card only, no City Center dept data & no Manage Duty Roster / Assign Lead buttons',
 maryCards.length===1&&
 maryCards[0].textContent.includes('Samuel Phiri')&&
 maryCards[0].textContent.includes('Victor Banda')&&
 !maryCards[0].textContent.includes('Grace Phiri')&&
 !maryCards[0].textContent.includes('CITY CENTER')&&
 !uiMary.t().includes('Protocol & Ushering')&&
 !uiMary.t().includes('Manage Duty Roster')&&
 !uiMary.t().includes('Assign Lead & Tasks'));

// Verify zero-department empty state via NIPA Main 0-dept mere member (+260975000058)
const uiEmpty=boot('/member/');
await uiEmpty.until(()=>uiEmpty.t().includes('Member Sign in'));
uiEmpty.fill('Phone', '+260975000058');
uiEmpty.fill('Password', 'demo1234');
uiEmpty.submit(uiEmpty.q('form'));
await uiEmpty.until(()=>uiEmpty.t().includes('Upcoming events'));
const deptLink=uiEmpty.qa('header a').find(a=>a.textContent.trim()==='My Departments');
if(deptLink)uiEmpty.click(deptLink);
ok('v13 UI (Unassigned Member): My Departments shows clear Branch Admin / Department Head empty-state message',
 await uiEmpty.until(()=>uiEmpty.t().includes('You are not currently assigned to a ministry department. Contact your Branch Admin or Department Head to be added.')));

/* ========================================================================
 * PART 5: CLOUDFLARE WORKER (src/index.js) — ISOLATION & SMS FALLBACK
 * ======================================================================== */
const wSmsSent=[],wNotifs=[];
const env={SUPABASE_URL:'http://sb',SUPABASE_SERVICE_KEY:'k',SESSION_SECRET:'secret',GEO_ENFORCE:'false'};
const J=x=>new Response(JSON.stringify(x),{headers:{'Content-Type':'application/json'}});

globalThis.fetch=async(url,o={})=>{
 const u=String(url),rawBody=o.body,body=rawBody?JSON.parse(rawBody):null;
 if(u.includes('/rpc/member_login'))return J(7);
 if(u.includes('/rpc/staff_login'))return J([{id:1}]);
 if(u.includes('/rpc/login_locked'))return J(false);
 if(u.includes('/rpc/feature_enabled'))return J(body?.p_key==='feature.login_otp'||body?.p_key==='feature.sms'?false:true);
 if(u.includes('/rpc/feature_flag_explicit'))return J(null);
 if(u.includes('/rpc/'))return J(null);
 if(u.includes('/rest/v1/staff?id=eq.1'))return J([{id:1,username:'super',full_name:'Apostle Felix Mwamba',role:'superadmin',branch_id:1,active:true,must_change:false,branches:{name:'KHI CITY CENTRE'}}]);
 if(u.includes('/rest/v1/members?id=eq.7'))return J([{id:7,branch_id:1,full_name:'Sarah Banda',phone:'+260976611223',country_code:'ZM',preferred_language:'en',must_change:false,department:'Child Ministries',branches:{name:'KHI CITY CENTRE'}}]);
 if(u.includes('/rest/v1/people?member_id=eq.7'))return J([{id:11,branch_id:1,full_name:'Sarah Banda'}]);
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
  {id:3,department_id:7,person_id:11,member_id:7,full_name:'Sarah Banda',phone:'+260976611223',email:'sarah@khi.local'}
 ]);
 if(u.includes('/rest/v1/people'))return J([
  {id:1,branch_id:1,full_name:'Grace Phiri',phone:'+260971234567',email:'grace@khi.local',address:'Secret Plot 12',member_id:1,country_code:'ZM',preferred_language:'en'},
  {id:2,branch_id:1,full_name:'Peter Mwansa',phone:'+260961234567',email:'peter@khi.local',address:'Secret Plot 34',member_id:2,country_code:'ZM',preferred_language:'en'},
  {id:11,branch_id:1,full_name:'Sarah Banda',phone:'+260976611223',email:'sarah@khi.local',address:'Secret Plot 99',member_id:7,country_code:'ZM',preferred_language:'en'}
 ]);
 if(u.includes('/rest/v1/events'))return J([
  {id:2,branch_id:1,title:'Prayer Night',event_date:plusDate(1),event_time:'18:00',location:'Main Sanctuary'}
 ]);
 if(u.includes('/rest/v1/duty_assignments'))return J([
  {id:7,department_id:7,target_type:'event',target_id:2,custom_duties:'Kids supervision during evening prayer',sms_enabled:true,two_day_count:0,urgent_30m_sent:false}
 ]);
 if(u.includes('/rest/v1/department_rosters'))return J([]);
 if(u.includes('/rest/v1/department_roster_tasks'))return J([]);
 if(u.includes('/rest/v1/notifications')&&o.method==='POST'){wNotifs.push(body);return new Response(null,{status:201})}
 if(u.includes('/rest/v1/sms_logs')&&o.method==='POST'){wSmsSent.push(body);return new Response(null,{status:201})}
 if(u.includes('/rest/v1/dept_sms_dispatches')&&o.method==='POST')return new Response(null,{status:201});
 if(u.includes('/rest/v1/audit_log')&&o.method==='POST')return new Response(null,{status:201});
 return J([]);
};

const H='https://t.example',call=(p,body,o={})=>w.fetch(new Request(H+p,body===undefined?o:{method:'POST',headers:{'Content-Type':'application/json',...(o.headers||{})},body:JSON.stringify(body)}),env);
const sLogin=await call('/api/member/login',{phone:'0976611223',password:'good'});
const sCk={headers:{Cookie:sLogin.headers.get('Set-Cookie').split(';')[0]}};
const wSarahDepts=await(await call('/api/member/departments',undefined,sCk)).json();
const wSarahFellow=wSarahDepts.departments?.[0]?.fellow_members||[];
const wSarahSched=wSarahDepts.departments?.[0]?.duty_schedule?.[0]||null;
const wSarahAdminErr=await call('/api/admin/overview',undefined,sCk);

ok('v13 worker isolation: Sarah Banda sees ONLY Child Ministries@1, zero PII, Default Fallback schedule & 401 on admin',
 wSarahDepts.departments?.length===1&&
 wSarahDepts.departments[0].id===7&&
 wSarahDepts.people?.length===0&&
 wSarahDepts.targets?.length===0&&
 wSarahFellow.length===3&&
 wSarahFellow.every(f=>f.phone===undefined&&f.email===undefined&&f.address===undefined)&&
 wSarahSched?.has_explicit_lead===false&&
 wSarahSched?.effective_lead_mode==='default_leaders'&&
 wSarahSched?.default_lead_summary==='Grace Phiri (Head) & Peter Mwansa (Assistant)'&&
 wSarahAdminErr.status===401);

const aLogin=await call('/api/staff/login',{username:'super',password:'good',app:'superadmin'});
const aCk={headers:{Cookie:aLogin.headers.get('Set-Cookie').split(';')[0]}};
const wSim=await(await call('/api/admin/departments',{a:'simulate_sms',id:7},aCk)).json();
const wDeliveries=wSim.preview?.deliveries||[];
ok('v13 worker SMS fallback: unassigned duty_assignment alerts Grace Phiri (Head) & Peter Mwansa (Assistant) as Default Leads',
 wSim.ok===true&&
 wDeliveries.find(d=>d.name==='Grace Phiri')?.role==='Default Lead (Department Head)'&&
 (wDeliveries.find(d=>d.name==='Grace Phiri')?.message.includes('Default — Department Leadership')||wDeliveries.find(d=>d.name==='Grace Phiri')?.message.includes('DEFAULT DUTY LEAD'))&&
 wDeliveries.find(d=>d.name==='Peter Mwansa')?.role==='Default Lead (Assistant Head)'&&
 (wDeliveries.find(d=>d.name==='Peter Mwansa')?.message.includes('Default — Department Leadership')||wDeliveries.find(d=>d.name==='Peter Mwansa')?.message.includes('DEFAULT DUTY LEAD'))&&
 wDeliveries.find(d=>d.name==='Sarah Banda')?.message.includes('Default Leads (Department Leadership): Grace Phiri (Head) & Peter Mwansa (Assistant)'));

console.log(fails?`\n${fails} FAILED`:'\nAll v13 Department Isolation & Default Leader Fallback checks passed');
process.exit(fails?1:0);
