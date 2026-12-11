// End-to-end tests for v8 governance: Department Head & Assistant Head, Scoped Admin Leaders, Engagement Banns & Confidential Inbox, Dev PIN Gate & Master Switches
import {JSDOM} from 'jsdom';
import {execFileSync} from 'child_process';
import fs from 'fs';
import {build} from 'esbuild';
import w from '../src/index.js';

execFileSync('node',['scripts/build-preview.mjs','test/.out/preview.html'],{stdio:'ignore'});
const html=fs.readFileSync('test/.out/preview.html','utf8');
await build({entryPoints:['web/src/mockapi.js'],bundle:true,format:'esm',platform:'node',outfile:'test/.out/mock-v8.mjs',logLevel:'silent'});
const {api}=await import('./.out/mock-v8.mjs');

let fails=0;
const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)fails++};
const staffLogin=async(username,app,password='demo1234')=>{
 const r=await api('/api/staff/login',{username,password,app});
 if(r?.otp_required)return api('/api/staff/otp',{challenge:r.challenge,code:r.demo_code});
 return r;
};
const devLogin=async(username='timothy')=>{
 const r=await api('/api/dev/login',{username,password:'demo1234'});
 if(r?.otp_required)return api('/api/dev/otp',{challenge:r.challenge,code:r.demo_code});
 return r;
};
const todayDate=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Lusaka'});

/* ========================================================================
 * PART 1: MOCK API — DEPT HIERARCHY, SCOPED LEADERS, ENGAGEMENTS, DEV PIN
 * ======================================================================== */
await api('/api/demo/reset',{});
await staffLogin('super','superadmin');

// 1.1 Department Leadership Hierarchy (Head & Assistant Head + NIPA departments + Recipients + Audit)
const dData=await api('/api/admin/departments');
const cityChild=dData.departments.find(d=>d.branch_id===1&&d.name==='Child Ministries');
const nipaDepts=dData.departments.filter(d=>d.branch_id===2);
ok('v8 mock: seeds 21 departments (7 City Center + 7 NIPA Main + 7 NIPA Burma) with Head & Assistant Head and includes Assistant in recipients',
 dData.departments.length===21&&
 nipaDepts.length===7&&
 nipaDepts.some(d=>d.name==='Protocol & Ushering')&&
 nipaDepts.some(d=>d.name==='Child Ministries')&&
 !!cityChild?.head_name&&cityChild.head_name!=='Unassigned'&&
 !!cityChild?.assistant_name&&cityChild.assistant_name!=='Unassigned'&&
 cityChild.recipients.some(r=>r.person_id===cityChild.assistant_person_id&&r.is_assistant===true));

const newDept=await api('/api/admin/departments',{
 a:'add',name:'Evangelism & Missions',branch:1,head_person_id:1,assistant_person_id:5,member_ids:[1,5],standard_duties:'Outreach & follow-up',sms_status:'active'
});
const auditAfterDept=(await api('/api/admin/audit')).rows;
ok('v8 mock: creating department with Head & Assistant logs dept_head_updated and dept_assistant_updated',
 newDept.ok===true&&
 newDept.department.head_name==='Grace Phiri'&&
 newDept.department.assistant_name==='Ruth Chanda'&&
 auditAfterDept.some(r=>r.action==='dept_head_updated'&&r.detail.includes('Grace Phiri'))&&
 auditAfterDept.some(r=>r.action==='dept_assistant_updated'&&r.detail.includes('Ruth Chanda')));

// 1.2 Scoped Leader Assignment Permissions
const adList=await api('/api/admin/admins');
ok('v8 mock: Super Admin grantable privileges include leaders & engagements',
 adList.grantable.some(g=>g[0]==='leaders')&&adList.grantable.some(g=>g[0]==='engagements'));

const nipaAdmin=adList.admins.find(a=>a.username==='nipaadmin');
await api('/api/admin/admin',{a:'privileges',id:nipaAdmin.id,privileges:['events','attendance','reports','leaders','departments']});
await staffLogin('nipaadmin','admin');
const nipaMe=await api('/api/admin/me');
const nipaLeaders=await api('/api/admin/leaders');
const nipaPromote=await api('/api/admin/leaders',{id:3,make:true});
const crossBranchErr=await api('/api/admin/leaders',{id:1,make:true}).then(()=>false,e=>e.status===403);
const nipaLeadersAfter=await api('/api/admin/leaders');
const maryLeader=nipaLeadersAfter.people.find(p=>p.id===3);
ok('v8 mock: authorized NIPA Admin sees only NIPA people, promotes Mary Tembo with Appointed By, and gets 403 cross-branch',
 nipaMe.tabs.includes('leaders')&&
 nipaLeaders.people.every(p=>p.branch_id===2)&&
 nipaPromote.ok===true&&
 maryLeader?.kind==='leader'&&
 maryLeader?.leader_appointed_by==='Nipa Admin (NIPA-MAIN CAMPUS FELLOWSHIP)'&&
 crossBranchErr===true);

// 1.3 Engagement Banns & Strict Confidentiality
// NIPA Admin does NOT have `engagements` privilege -> 403
const nipaNoEng=await api('/api/admin/engagements').then(()=>false,e=>e.status===403);
// Secretary (sec1) -> 401
await staffLogin('sec1','secretary');
const secNoEng=await api('/api/admin/engagements').then(()=>false,e=>e.status===401);

// Super Admin publishes a City Centre Engagement Notice
await staffLogin('super','superadmin');
const pubEng=await api('/api/admin/engagements',{
 a:'add',branch:1,groom_name:'Br. John Banda',bride_name:'Sr. Ruth Chanda',announcement_date:todayDate(),banns_days:21,send_sms:false,notice_text:''
});
ok('v8 mock: Super Admin publishes engagement notice and notifies branch members',
 pubEng.ok===true&&pubEng.message.includes('notified'));

// Member Grace Phiri (City Centre, 0971234567) sees Engagement Banns & submits confidential feedback
await api('/api/member/login',{phone:'0971234567',password:'demo1234'});
const mHome=await api('/api/member/home');
const mEng=mHome.engagements.find(e=>e.id===pubEng.id);
const mFb=await api('/api/member/engagement-feedback',{engagement_id:pubEng.id,message:'Please verify family consent before wedding.',is_confidential:true});
ok('v8 mock: Member sees active branch engagement notice and submits confidential feedback',
 !!mEng&&mFb.ok===true);

// Grant `engagements` to NIPA Admin -> NIPA Admin STILL cannot see City Centre confidential feedback
await staffLogin('super','superadmin');
await api('/api/admin/admin',{a:'privileges',id:nipaAdmin.id,privileges:['events','attendance','reports','leaders','departments','engagements']});
await staffLogin('nipaadmin','admin');
const nipaEngView=await api('/api/admin/engagements');
ok('v8 mock: out-of-scope branch Admin cannot read City Centre engagement feedback',
 nipaNoEng&&secNoEng&&!nipaEngView.inbox.some(f=>f.engagement_id===pubEng.id));

// Super Admin views Confidential Leadership Inbox (sender masked as Confidential) & updates status
await staffLogin('super','superadmin');
const supEng=await api('/api/admin/engagements');
const targetFb=supEng.inbox.find(f=>f.engagement_id===pubEng.id);
const markRev=await api('/api/admin/engagements',{a:'feedback_status',id:targetFb.id,status:'reviewing'});
const markRes=await api('/api/admin/engagements',{a:'feedback_status',id:targetFb.id,status:'resolved'});
ok('v8 mock: Super Admin sees Confidential sender and updates feedback status Reviewing -> Resolved',
 targetFb?.display_sender==='Confidential'&&markRev.ok===true&&markRes.ok===true);

// 1.4 Developer PIN Gate & Master Switch (`feature.engagement_banns`)
const wrongPin=await api('/api/dev/pin',{pin:'000000'}).then(()=>false,e=>e.status===401);
const goodPin=await api('/api/dev/pin',{pin:'260260'});
ok('v8 mock: /api/dev/pin rejects wrong PIN with 401 and accepts 260260',
 wrongPin===true&&goodPin?.ok===true&&goodPin?.redirect==='/dev/');

await devLogin('timothy');
await api('/api/dev/flags',{key:'feature.engagement_banns',unit_id:null,enabled:false});
await api('/api/member/login',{phone:'0971234567',password:'demo1234'});
const mHomeOff=await api('/api/member/home');
const mFbOff=await api('/api/member/engagement-feedback',{engagement_id:pubEng.id,message:'Blocked when OFF',is_confidential:true}).then(()=>false,e=>e.status===403);

await staffLogin('super','superadmin');
const supEngOff=await api('/api/admin/engagements');
const churchAudit=(await api('/api/admin/audit')).rows;

await devLogin('timothy');
await api('/api/dev/flags',{key:'feature.engagement_banns',unit_id:null,enabled:true});
await api('/api/member/login',{phone:'0971234567',password:'demo1234'});
const mHomeOn=await api('/api/member/home');
ok('v8 mock: toggling feature.engagement_banns OFF hides Member Home banns & blocks POST (403) while keeping Super Admin access & logging dev_feature_toggle',
 mHomeOff.engagements.length===0&&mFbOff===true&&
 supEngOff.enableEngagementBanns===false&&supEngOff.inbox.length>0&&
 churchAudit.some(a=>a.action==='dev_feature_toggle'&&a.detail.includes('feature.engagement_banns'))&&
 mHomeOn.engagements.length>0);

/* ========================================================================
 * PART 2: JSDOM UI — 3-TIER DEPTS, LEADERS, ENGAGEMENTS, PIN MODAL, DEV FLAGS
 * ======================================================================== */
await api('/api/demo/reset',{});
function boot(hash,seedStorage=null){
 const dom=new JSDOM(html,{runScripts:'dangerously',url:'https://preview.test/#'+hash,pretendToBeVisual:true,beforeParse(win){if(seedStorage)win.localStorage.setItem('khi_demo_db_v3',seedStorage)}});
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
 const snap=()=>w.localStorage.getItem('khi_demo_db_v3');
 return{dom,w,d,t,qa,q,until,set,fill,field,click,btn,form,submit,snap};
}
const finishOtp=async x=>{await x.until(()=>x.t().includes('Demo verification code:'));const code=x.t().match(/Demo verification code:\s*(\d{6})/)?.[1]||'';x.fill('6-digit verification code',code);x.submit(x.form('Verification'))};

// 2.1 Super Admin UI: Departments 3-tier tree + Engagements tab + Admins privilege grant + Footer PIN Modal
const sa=boot('/superadmin/');
await sa.until(()=>sa.t().includes('Super Admin Sign in'));
sa.fill('Username','super');sa.fill('Password','demo1234');sa.submit(sa.form('Super Admin Sign in'));await finishOtp(sa);
await sa.until(()=>sa.t().includes('Churches · live'));

sa.click(sa.btn('Departments'));
await sa.until(()=>sa.t().includes('Assistant Department Head')&&sa.t().includes('HEAD')&&sa.t().includes('ASSISTANT'));
ok('v8 UI: Departments tab renders 3-tier Head -> Assistant -> Team hierarchy and Assistant Head selector',
 !!sa.q('select[aria-label="Assistant Department Head"]')&&
 sa.t().includes('HEAD')&&sa.t().includes('ASSISTANT')&&sa.t().includes('Department Team'));

// Engagements tab UI
sa.click(sa.btn('Engagements'));
await sa.until(()=>sa.t().includes('Announce Member Engagement')&&sa.t().includes('Confidential Leadership Inbox'));
const engForm=sa.form('Announce Member Engagement');
sa.set(engForm.querySelector('input[aria-label="Groom Name"]'),'Br. Samuel Banda');
sa.set(engForm.querySelector('input[aria-label="Bride Name"]'),'Sr. NaomiZulu');
sa.submit(engForm);
await sa.until(()=>sa.t().includes('Br. Samuel Banda & Sr. NaomiZulu'));
ok('v8 UI: Super Admin Engagements tab publishes notice, shows Confidential Inbox & Member Preview',
 sa.t().includes('Confidential Leadership Inbox')&&
 sa.t().includes('Confidential')&&
 sa.t().includes('Preview Member View & Confidential Objection Box'));

// Footer Dev Console link opens DevPinModal
sa.click(sa.btn('v2.6 · Dev Console'));
await sa.until(()=>!!sa.q('.modal-box')&&sa.t().includes('Developer Console Verification'));
ok('v8 UI: footer Dev Console link opens Developer PIN verification modal',
 !!sa.q('input[aria-label="Developer PIN"]'));
sa.click(sa.btn('Close',sa.q('.modal-box')));
await sa.until(()=>!sa.q('.modal-box'));

// Grant `leaders` to NIPA Admin via Admins tab UI
sa.click(sa.btn('Admins'));
await sa.until(()=>sa.t().includes('@nipaadmin'));
const nipaCard=sa.qa('.card').find(c=>c.textContent.includes('@nipaadmin'));
const leadersChk=[...nipaCard.querySelectorAll('label')].find(l=>l.textContent.includes('Promote or demote Leaders'))?.querySelector('input');
sa.click(leadersChk);
sa.click(sa.btn('Save privileges',nipaCard));
await sa.until(()=>sa.t().includes('Privileges saved.'));

// NIPA Admin logs in and views Leaders tab (`Appointed by` column)
const ad=boot('/admin/',sa.snap());
await ad.until(()=>ad.t().includes('Admin Sign in'));
ad.fill('Username','nipaadmin');ad.fill('Password','demo1234');ad.submit(ad.form('Admin Sign in'));await finishOtp(ad);
await ad.until(()=>!!ad.btn('Leaders'));
ad.click(ad.btn('Leaders'));
await ad.until(()=>ad.t().includes('Appointed by'));
ad.fill('Search anyone','Mary Tembo');
ad.submit(ad.form('Search anyone')||ad.qa('form')[0]);
await ad.until(()=>ad.t().includes('Mary Tembo')&&ad.t().includes('Appointed by'));
ad.click(ad.btn('Make Leader'));
ok('v8 UI: NIPA Admin promotes Mary Tembo and Appointed by column displays Nipa Admin (NIPA-MAIN CAMPUS FELLOWSHIP)',
 await ad.until(()=>ad.t().includes('Mary Tembo is now a Leader.')&&ad.t().includes('Nipa Admin (NIPA-MAIN CAMPUS FELLOWSHIP)')));

// Member Home UI: Engagement Banns + Confidential Objection Box
const mb=boot('/member/',ad.snap());
await mb.until(()=>mb.t().includes('Member Sign in'));
mb.fill('Phone number','0971234567');mb.fill('Password','demo1234');mb.submit(mb.form('Member Sign in'));
await mb.until(()=>mb.t().includes('Engagements')&&mb.t().includes('Br. Samuel Banda'));
const fbArea=mb.qa('textarea').find(x=>(x.getAttribute('aria-label')||'').includes('Samuel Banda'));
mb.set(fbArea,'Pastoral observation from UI');
const fbForm=fbArea.closest('form');
mb.click(fbForm.querySelector('input[type="checkbox"]'));
mb.submit(fbForm);
ok('v8 UI: Member Home renders Engagement Banns card and submits confidential feedback',
 await mb.until(()=>mb.t().includes('Confidential message received')));

// Developer Console UI: Master Switches (`Turn OFF` hides Member Engagement Banns)
const dv=boot('/dev/',mb.snap());
await dv.until(()=>dv.t().includes('Developer Sign in'));
dv.fill('Username','timothy');dv.fill('Password','demo1234');dv.submit(dv.form('Developer Sign in'));await finishOtp(dv);
await dv.until(()=>dv.t().includes('Feature Flags & Module Switches'));
const engSwitchCard=dv.qa('.dev-switch-card').find(c=>c.textContent.includes('Engagement Banns & Member Objection Box'));
dv.click(dv.btn('Turn OFF',engSwitchCard));
await dv.until(()=>dv.t().includes('feature.engagement_banns set to OFF'));

const mbOff=boot('/member/',dv.snap());
await mbOff.until(()=>mbOff.t().includes('Member Sign in'));
mbOff.fill('Phone number','0971234567');mbOff.fill('Password','demo1234');mbOff.submit(mbOff.form('Member Sign in'));
await mbOff.until(()=>mbOff.t().includes('Grace Phiri'));
ok('v8 UI: turning Engagement Banns OFF in Dev Console Master Switch hides it on Member Home',
 !mbOff.t().includes('Br. Samuel Banda')&&!mbOff.t().includes('Submit Confidentially to Leadership'));

/* ========================================================================
 * PART 3: CLOUDFLARE WORKER (src/index.js) — PIN GATE, SCOPED LEADERS, ENGAGEMENTS
 * ======================================================================== */
const wPosts=[];
const env={SUPABASE_URL:'http://sb',SUPABASE_SERVICE_KEY:'k',SUPABASE_JWT_SECRET:'jwt_secret_for_tests',SESSION_SECRET:'secret',GEO_ENFORCE:'false',DEV_PIN:'260260'};
const envNoPin={SUPABASE_URL:'http://sb',SUPABASE_SERVICE_KEY:'k',SESSION_SECRET:'secret',GEO_ENFORCE:'false'};
const J=x=>new Response(JSON.stringify(x),{headers:{'Content-Type':'application/json'}});

let bannsEnabled=true;
globalThis.fetch=async(url,o={})=>{
 const u=String(url),body=o.body?JSON.parse(o.body):null;
 if(u.includes('/rpc/staff_login')){
  if(body?.p_username==='nipaadmin')return J([{id:6,role:'admin'}]);
  return J([{id:1,role:'superadmin'}]);
 }
 if(u.includes('/rpc/member_login'))return J(1);
 if(u.includes('/rpc/dev_login'))return J(1);
 if(u.includes('/rpc/login_locked'))return J(false);
 if(u.includes('/rpc/my_features'))return J({'app.member':true,'member.menu.events':true,'member.menu.pledges':true,'member.menu.alerts':true,'member.menu.account':true,'member.menu.about':true,'feature.announcements':true,'feature.engagement_banns':bannsEnabled});
 if(u.includes('/rpc/feature_enabled')){
  if(body?.p_key==='feature.login_otp')return J(false);
  if(body?.p_key==='feature.sms')return J(false);
  if(body?.p_key==='feature.engagement_banns')return J(bannsEnabled);
  return J(true);
 }
 if(u.includes('/rpc/set_leader')){wPosts.push(['set_leader',body]);return J(body.p_make?'Leader appointed':'Leader removed')}
 if(u.includes('/rpc/'))return J(null);
 if(u.includes('/rest/v1/staff?id=eq.6'))return J([{id:6,role:'admin',username:'nipaadmin',full_name:'Nipa Admin',branch_id:2,privileges:['leaders','engagements'],active:true}]);
 if(u.includes('/rest/v1/staff?id=eq.1'))return J([{id:1,role:'superadmin',username:'super',full_name:'Apostle Felix Mwamba',branch_id:null,privileges:[],active:true}]);
 if(u.includes('/rest/v1/dev_accounts?id=eq.1'))return J([{id:1,username:'timothy',full_name:'Timothy',active:true}]);
 if(u.includes('/rest/v1/branches'))return J([
  {id:1,name:'KHI CITY CENTRE',kind:'center',parent_id:null,is_main:true,country_code:'ZM',currency_code:'ZMW',default_lang:'en'},
  {id:2,name:'NIPA FELLOWSHIP',kind:'fellowship',parent_id:1,is_main:false,country_code:'ZM',currency_code:'ZMW',default_lang:'en'}
 ]);
 if(u.includes('/rest/v1/people?id=eq.1'))return J([{id:1,branch_id:1,full_name:'Grace Phiri'}]);
 if(u.includes('/rest/v1/people?id=eq.3'))return J([{id:3,branch_id:2,full_name:'Mary Tembo'}]);
 if(u.includes('/rest/v1/people'))return J([
  {id:1,branch_id:1,full_name:'Grace Phiri',kind:'member',phone:'0971234567'},
  {id:3,branch_id:2,full_name:'Mary Tembo',kind:'member',phone:'0951234567'}
 ]);
 if(u.includes('/rest/v1/engagements'))return J([
  {id:10,branch_id:1,groom_name:'Br. Peter',bride_name:'Sr. Grace',announcement_date:'2026-08-01',banns_days:21,notice_text:'Banns',status:'active'},
  {id:11,branch_id:2,groom_name:'Br. Luke',bride_name:'Sr. Mary',announcement_date:'2026-08-01',banns_days:21,notice_text:'NIPA Banns',status:'active'}
 ]);
 if(u.includes('/rest/v1/engagement_feedback')){
  if(o.method==='POST'){wPosts.push(['fb_POST',body]);return new Response(null,{status:201})}
  return J([
   {id:1,engagement_id:10,branch_id:1,submitted_by_name:'Grace Phiri',submitted_by_phone:'0971234567',is_confidential:true,message:'City confidential',status:'new',created_at:'2026-08-01T10:00:00Z'},
   {id:2,engagement_id:11,branch_id:2,submitted_by_name:'Mary Tembo',submitted_by_phone:'0951234567',is_confidential:false,message:'NIPA note',status:'new',created_at:'2026-08-01T11:00:00Z'}
  ]);
 }
 if(u.includes('/rest/v1/members?id=eq.1'))return J([{id:1,branch_id:1,full_name:'Grace Phiri',phone:'0971234567',must_change:false,branches:{name:'KHI CITY CENTRE'}}]);
 if(u.includes('/rest/v1/feature_catalog'))return J([{key:'feature.engagement_banns',label:'Engagement Banns',kind:'feature',default_enabled:true}]);
 if(u.includes('/rest/v1/feature_flags')){
  if(o.method==='POST'||o.method==='PATCH'){wPosts.push(['flag_write',body]);bannsEnabled=!!body.enabled;return new Response(null,{status:201})}
  return J([]);
 }
 if(u.includes('/rest/v1/audit_log')||u.includes('/rest/v1/dev_audit')){wPosts.push([u.split('/rest/v1/')[1].split('?')[0],body]);return new Response(null,{status:201})}
 return J([]);
};

const H='https://t.example';
const call=(p,body,o={},e=env)=>w.fetch(new Request(H+p,body===undefined?o:{method:'POST',headers:{'Content-Type':'application/json',...(o.headers||{})},body:JSON.stringify(body)}),e);

// 3.1 Worker /api/dev/pin
const wPin404=await call('/api/dev/pin',{pin:'260260'},{},envNoPin);
const wPin401=await call('/api/dev/pin',{pin:'111111'});
const wPin200=await call('/api/dev/pin',{pin:'260260'});
ok('v8 worker: /api/dev/pin returns 404 when DEV_PIN unset, 401 on wrong PIN, 200 on match',
 wPin404.status===404&&wPin401.status===401&&wPin200.status===200&&(await wPin200.json()).redirect==='/dev/');

// 3.2 Worker /api/admin/leaders branch scoping + Appointed By
const wNipaLogin=await call('/api/staff/login',{username:'nipaadmin',password:'good',app:'admin'});
const wNipaCk={headers:{Cookie:wNipaLogin.headers.get('Set-Cookie').split(';')[0]}};
const wNipaLds=await(await call('/api/admin/leaders',undefined,wNipaCk)).json();
const wCrossLeader=await call('/api/admin/leaders',{id:1,make:true},wNipaCk);
const wOwnLeader=await call('/api/admin/leaders',{id:3,make:true},wNipaCk);
ok('v8 worker: /api/admin/leaders scopes NIPA Admin to NIPA members, blocks City Centre (403), passes p_by to set_leader',
 wNipaLds.people.every(p=>p.branch_id===2)&&
 wCrossLeader.status===403&&
 wOwnLeader.status===200&&
 wPosts.some(x=>x[0]==='set_leader'&&x[1].p_person===3&&x[1].p_by==='Nipa Admin (NIPA FELLOWSHIP)'));

// 3.3 Worker /api/admin/engagements isolates feedback by branch & masks Confidential sender
const wNipaEng=await(await call('/api/admin/engagements',undefined,wNipaCk)).json();
const wSupLogin=await call('/api/staff/login',{username:'super',password:'good',app:'superadmin'});
const wSupCk={headers:{Cookie:wSupLogin.headers.get('Set-Cookie').split(';')[0]}};
const wSupEng=await(await call('/api/admin/engagements',undefined,wSupCk)).json();
ok('v8 worker: /api/admin/engagements isolates NIPA Admin from City Centre inbox and masks Confidential sender',
 wNipaEng.inbox.length===1&&wNipaEng.inbox[0].engagement_id===11&&
 wSupEng.inbox.find(x=>x.engagement_id===10)?.display_sender==='Confidential');

// 3.4 Worker /api/dev/flags logs dev_feature_toggle to audit_log & enforces feature.engagement_banns on Member endpoints
const wMemLogin=await call('/api/member/login',{phone:'0971234567',password:'good'});
const wMemCk={headers:{Cookie:wMemLogin.headers.get('Set-Cookie').split(';')[0]}};
const wMemFbOn=await call('/api/member/engagement-feedback',{engagement_id:10,message:'Worker test note',is_confidential:true},wMemCk);

const wDevLogin=await call('/api/dev/login',{username:'timothy',password:'good'});
const wDevCk={headers:{Cookie:wDevLogin.headers.get('Set-Cookie').split(';')[0]}};
await call('/api/dev/flags',{key:'feature.engagement_banns',unit_id:null,enabled:false},wDevCk);
const wMemFbOff=await call('/api/member/engagement-feedback',{engagement_id:10,message:'Blocked when OFF',is_confidential:true},wMemCk);
const wMemHomeOff=await(await call('/api/member/home',undefined,wMemCk)).json();
ok('v8 worker: /api/dev/flags logs dev_feature_toggle and blocks member engagement feedback (403) when OFF',
 wMemFbOn.status===200&&
 wMemFbOff.status===403&&
 wMemHomeOff.engagements.length===0&&
 wPosts.some(x=>x[0]==='dev_audit'&&x[1].action==='flag_set')&&
 wPosts.some(x=>x[0]==='audit_log'&&x[1].action==='dev_feature_toggle'&&x[1].detail.includes('feature.engagement_banns')));

console.log(fails?`\n${fails} FAILED`:'\nAll v8 governance tests passed');
process.exit(fails?1:0);
