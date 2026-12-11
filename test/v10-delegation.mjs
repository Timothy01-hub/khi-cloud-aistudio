// End-to-end tests for v10: Granular Admin-to-Secretary Permission Delegation
// (Shared helpers + i18n parity, Mock API security & cascading revocation, Worker enforcement, and JSDOM UI)
import {JSDOM} from 'jsdom';
import {execFileSync} from 'child_process';
import fs from 'fs';
import {build} from 'esbuild';
import {
 SECRETARY_DELEGABLE,SECRETARY_DELEGABLE_KEYS,
 effectiveSecretaryPrivileges,validateDelegatedPrivileges
} from '../web/src/intl.js';
import w from '../src/index.js';

execFileSync('node',['scripts/build-preview.mjs','test/.out/preview.html'],{stdio:'ignore'});
const html=fs.readFileSync('test/.out/preview.html','utf8');
await build({entryPoints:['web/src/mockapi.js'],bundle:true,format:'esm',platform:'node',outfile:'test/.out/mock-v10.mjs',logLevel:'silent'});
await build({entryPoints:['web/src/i18n.jsx'],bundle:true,format:'esm',platform:'node',outfile:'test/.out/i18n-v10.mjs',logLevel:'silent',external:['react','react-dom']});
const {api}=await import('./.out/mock-v10.mjs');
const {BASE_EN,DICT}=await import('./.out/i18n-v10.mjs');

let fails=0;
const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)fails++};
const staffLogin=async(username,app,password='demo1234')=>{
 const r=await api('/api/staff/login',{username,password,app});
 if(r?.otp_required)return api('/api/staff/otp',{challenge:r.challenge,code:r.demo_code});
 return r;
};

/* ========================================================================
 * PART 1: DELEGATION HELPERS & 10-LANGUAGE i18n COMPLETENESS
 * ======================================================================== */
ok('v10 helpers: SECRETARY_DELEGABLE contains exactly 10 powers and blocks reserved powers',
 SECRETARY_DELEGABLE.length===10&&
 SECRETARY_DELEGABLE_KEYS.has('events')&&
 SECRETARY_DELEGABLE_KEYS.has('reports')&&
 !validateDelegatedPrivileges(['units'],['units'],true).ok&&
 !validateDelegatedPrivileges(['budgets'],['budgets'],true).ok&&
 !validateDelegatedPrivileges(['audit'],['events','members'],false).ok&&
 validateDelegatedPrivileges(['events','members'],['accounts','events','members'],false).ok);

ok('v10 helpers: effectiveSecretaryPrivileges intersects grantor privileges and zeroes disabled grantors',
 JSON.stringify(effectiveSecretaryPrivileges({privileges:['events','reports'],delegated_by:1},{id:1,role:'admin',active:true,privileges:['events']}))==='["events"]'&&
 effectiveSecretaryPrivileges({privileges:['events'],delegated_by:1},{id:1,role:'admin',active:false,privileges:['events']}).length===0);

const baseKeys=Object.keys(BASE_EN);
const missingPerLang=Object.keys(DICT).map(code=>{
 const missing=baseKeys.filter(k=>typeof DICT[code]?.[k]!=='string'||!DICT[code][k].trim());
 return{code,missing};
}).filter(x=>x.missing.length>0);
ok('v10 i18n: zero missing sec_* or existing translation keys across all 10 languages',
 missingPerLang.length===0&&baseKeys.includes('sec_delegated_powers_title')&&baseKeys.includes('sec_save_powers'));

/* ========================================================================
 * PART 2: MOCK API — SEEDING, PRIVILEGE GUARDRAILS, SCOPING & CASCADE
 * ======================================================================== */
await api('/api/demo/reset',{});

// 2.1 Seeded sec1 (Mary Banda, HQ Main) & sec2 (Joe Zulu, HQ Assistant)
await staffLogin('sec1','secretary');
const h1=await api('/api/staff/home');
const sec1CanContent=await api('/api/staff/content').then(r=>!!r.events,()=>false);
const sec1CanDept=await api('/api/staff/departments').then(r=>!!r.departments,()=>false);
const sec1NoMembers=await api('/api/staff/members').then(()=>false,e=>e.status===403);
const sec1NoFinReport=await api('/api/staff/report?kind=financial').then(()=>false,e=>e.status===403);
const sec1NoAdminEndpoint=await api('/api/admin/members').then(()=>false,e=>e.status===401);
ok('v10 mock: seeded Mary Banda (sec1) has ["events","departments"] only, can access delegated endpoints, 403 on undelegated, 401 on /api/admin/*',
 JSON.stringify(h1.me.privileges)==='["events","departments"]'&&
 h1.me.canVoid===true&&h1.me.canBasicReports===true&&h1.me.canFullReports===false&&
 sec1CanContent&&sec1CanDept&&sec1NoMembers&&sec1NoFinReport&&sec1NoAdminEndpoint);

await staffLogin('sec2','secretary');
const h2=await api('/api/staff/home');
const sec2NoRep=await api('/api/staff/report?kind=offerings').then(()=>false,e=>e.status===403);
const sec2NoApp=await api('/api/staff/approvals').then(()=>false,e=>e.status===403);
ok('v10 mock: seeded Joe Zulu (sec2, Assistant) starts with default duties only (no Void, no Reports)',
 h2.me.privileges.length===0&&h2.me.canVoid===false&&h2.me.canBasicReports===false&&sec2NoRep&&sec2NoApp);

// 2.2 Admin delegation guardrails (cannot escalate unheld/reserved powers or cross-branch)
await staffLogin('super','superadmin');
const admData=await api('/api/admin/admins');
const cityAdmin=admData.admins.find(a=>a.username==='admin');
const nipaAdmin=admData.admins.find(a=>a.username==='nipaadmin');
const accData=await api('/api/admin/accounts');
const nipaUnit=accData.fellowships.find(u=>u.name==='NIPA'||u.name==='NIPA FELLOWSHIP'||u.name==='NIPA-MAIN CAMPUS FELLOWSHIP');
const nipaSecId=nipaUnit?.slots?.main?.id;
const sec2Id=accData.fellowships.find(u=>u.id===1)?.slots?.assistant?.id;

// First ensure City Admin holds accounts + events + members, but NOT 'audit'; NIPA Admin holds accounts + events
await api('/api/admin/admin',{a:'privileges',id:cityAdmin.id,privileges:['accounts','events','members','departments','programs']});
await api('/api/admin/admin',{a:'privileges',id:nipaAdmin.id,privileges:['accounts','events']});
await staffLogin('admin','admin');
const cityAcc=await api('/api/admin/accounts');
const errReserved=await api('/api/admin/account',{a:'privileges',id:sec2Id,privileges:['units']}).then(()=>false,e=>e.status===403);
const errUnheld=await api('/api/admin/account',{a:'privileges',id:sec2Id,privileges:['audit']}).then(()=>false,e=>e.status===403);
await staffLogin('nipaadmin','admin');
const errCrossUnit=await api('/api/admin/account',{a:'privileges',id:sec2Id,privileges:['events']}).then(()=>false,e=>e.status===403||e.status===404);
ok('v10 mock: Admin blocked from delegating reserved keys, unheld privileges, or cross-unit secretaries (403/404)',
 !cityAcc.isSuper&&errReserved&&errUnheld&&errCrossUnit);

// 2.3 Super Admin grants City Admin all 10 delegable privileges + accounts, then City Admin delegates all 10 to Joe Zulu (sec2)
await staffLogin('super','superadmin');
const all10=SECRETARY_DELEGABLE.map(x=>x.key);
await api('/api/admin/admin',{a:'privileges',id:cityAdmin.id,privileges:['accounts',...all10]});
await staffLogin('admin','admin');
const delOk=await api('/api/admin/account',{a:'privileges',id:sec2Id,privileges:all10});
ok('v10 mock: City Admin delegates all 10 held powers to Assistant Secretary (Joe Zulu)',
 delOk.ok===true&&delOk.privileges.length===10);

// 2.4 Assistant Secretary (sec2) now uses delegated modules strictly scoped to branch 1
await staffLogin('sec2','secretary');
const h2Full=await api('/api/staff/home');
const mSec=await api('/api/staff/members');
const nipaMem=await (async()=>{await staffLogin('super','superadmin');const allM=await api('/api/admin/members');await staffLogin('sec2','secretary');return allM.rows.find(x=>x.branch_id===nipaUnit.id)})();
const sec2CrossMem=nipaMem?await api('/api/staff/member',{a:'edit',id:nipaMem.id,full_name:'Hack'}).then(()=>false,e=>e.status===404||e.status===403):true;
const sec2AddEv=await api('/api/staff/event',{a:'add',title:'Youth Night',date:'2026-12-28',time:'18:00',location:'Auditorium',branch:1});
const sec2CrossEv=await api('/api/staff/event',{a:'add',title:'Cross',date:'2026-12-28',time:'18:00',location:'Elsewhere',branch:nipaUnit.id}).then(()=>false,e=>e.status===403);
const sec2Exp=await api('/api/staff/expenses',{a:'add',expense_date:'2026-12-05',category:'Supplies',amount:120,description:'Stationery',branch:1});
const sec2FinRep=await api('/api/staff/report?kind=financial&branch='+nipaUnit.id);
const sec2BudRep=await api('/api/staff/report?kind=budgets');
const sec2Audit=await api('/api/staff/audit');
const sec2App=await api('/api/staff/approvals');
ok('v10 mock: fully-delegated Assistant Secretary unlocks all 10 modules strictly locked to own branch [B]',
 h2Full.me.canVoid===true&&h2Full.me.canBasicReports===true&&h2Full.me.canFullReports===true&&
 mSec.rows.every(m=>m.branch_id===1)&&sec2CrossMem&&
 sec2AddEv.ok===true&&sec2CrossEv&&sec2Exp.ok===true&&
 sec2FinRep.financial.branches.length===1&&sec2FinRep.financial.branches[0].Branch==='CITY CENTER'&&
 Array.isArray(sec2BudRep.rows)&&Array.isArray(sec2Audit.rows)&&Array.isArray(sec2App.requests));

// 2.5 Cascading Revocation when Super Admin revokes privileges from City Admin or disables City Admin
await staffLogin('super','superadmin');
await api('/api/admin/admin',{a:'privileges',id:cityAdmin.id,privileges:['accounts','events','members']});
await staffLogin('sec2','secretary');
const h2AfterStrip=await api('/api/staff/home');
const sec2NoExpAfter=await api('/api/staff/expenses').then(()=>false,e=>e.status===403);
const sec2NoRepAfter=await api('/api/staff/report?kind=financial').then(()=>false,e=>e.status===403);
ok('v10 mock: cascading revocation immediately strips expenses & reports from sec2 when removed from City Admin',
 JSON.stringify(h2AfterStrip.me.privileges)==='["members","events"]'&&
 h2AfterStrip.me.canFullReports===false&&sec2NoExpAfter&&sec2NoRepAfter);

await staffLogin('super','superadmin');
await api('/api/admin/admin',{a:'toggle',id:cityAdmin.id}); // disable City Admin
const auditCheck=await api('/api/admin/audit');
await staffLogin('sec2','secretary');
const h2AfterDisable=await api('/api/staff/home');
ok('v10 mock: disabling delegating Admin clears all delegated powers on sec2 and writes secretary_permissions_updated audit',
 h2AfterDisable.me.privileges.length===0&&
 h2AfterDisable.me.canVoid===false&&
 auditCheck.rows.some(r=>r.action==='secretary_permissions_updated'));

// Re-enable City Admin and restore clean seed state for JSDOM UI tests
await api('/api/demo/reset',{});

/* ========================================================================
 * PART 3: WORKER ROUTING & ZERO ESCALATION CHECKS
 * ======================================================================== */
const wkSession=async(staffRow,adminRow=null)=>{
 const env={SESSION_SECRET:'dev',SUPABASE_URL:'http://sb.test',SUPABASE_SERVICE_KEY:'k',GEO_ENFORCE:'false',ASSETS:{fetch:async()=>new Response('ok')}};
 globalThis.fetch=async(url,opts={})=>{
  const u=String(url),body=opts?.body?JSON.parse(opts.body):null;
  if(u.includes('/rpc/staff_login'))return new Response(JSON.stringify([{id:staffRow.id,role:staffRow.role}]));
  if(u.includes('/rpc/login_locked'))return new Response(JSON.stringify(false));
  if(u.includes('/rpc/feature_enabled'))return new Response(JSON.stringify(body?.p_key==='feature.login_otp'?false:true));
  if(u.includes('/rpc/my_features'))return new Response(JSON.stringify({'app.secretary':true,'app.admin':true,'admin.menu.events':true,'admin.menu.members':true,'admin.menu.accounts':true,'feature.departments':true}));
  if(u.includes('/rpc/branch_totals'))return new Response(JSON.stringify([]));
  if(u.includes('/rpc/owing_pledges'))return new Response(JSON.stringify([]));
  if(u.includes('/rpc/unit_brand'))return new Response(JSON.stringify({branch:'KHI CITY CENTRE',centre:null}));
  if(u.includes('/staff?id=eq.'+staffRow.id))return new Response(JSON.stringify([{...staffRow,branches:{name:'KHI CITY CENTRE'}}]));
  if(u.includes('role=eq.secretary'))return new Response(JSON.stringify([{id:3,role:'secretary',slot:'main',branch_id:1,full_name:'Mary Banda',username:'sec1',active:true,privileges:['events','departments']}]));
  if(staffRow.delegated_by&&u.includes('/staff?id=eq.'+staffRow.delegated_by))return new Response(JSON.stringify(adminRow?[adminRow]:[]));
  if(u.includes('/branches?'))return new Response(JSON.stringify([{id:1,name:'KHI CITY CENTRE',is_main:true,kind:'center',parent_id:null,country_code:'ZM',currency_code:'ZMW',default_lang:'en'},{id:2,name:'NIPA',is_main:false,kind:'fellowship',parent_id:1,country_code:'ZM',currency_code:'ZMW',default_lang:'en'}]));
  if(u.includes('/members?'))return new Response(JSON.stringify([{id:10,branch_id:1,full_name:'Grace',phone:'+260971234567'}]));
  return new Response(JSON.stringify([]));
 };
 const lg=await w.fetch(new Request('https://x.test/api/staff/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:staffRow.username,password:'demo1234',app:staffRow.role})}),env);
 const cookie=(lg.headers.get('set-cookie')||'').split(';')[0];
 return{env,cookie};
};

const secRow={id:3,role:'secretary',slot:'main',branch_id:1,full_name:'Mary Banda',username:'sec1',active:true,privileges:['events','departments'],delegated_by:2,delegated_by_name:'City Centre Admin'};
const admRow={id:2,role:'admin',slot:null,branch_id:1,full_name:'City Centre Admin',username:'admin',active:true,privileges:['accounts','events','departments']};
const wkSec=await wkSession(secRow,admRow);
const wHome=await (await w.fetch(new Request('https://x.test/api/staff/home',{headers:{cookie:wkSec.cookie}}),wkSec.env)).json();
const wNoMem=await w.fetch(new Request('https://x.test/api/staff/members',{headers:{cookie:wkSec.cookie}}),wkSec.env);
const wNoAdm=await w.fetch(new Request('https://x.test/api/admin/members',{headers:{cookie:wkSec.cookie}}),wkSec.env);
const wOkEvt=await w.fetch(new Request('https://x.test/api/staff/content',{headers:{cookie:wkSec.cookie}}),wkSec.env);
ok('v10 worker: Secretary gets intersected delegated privileges on /api/staff/home, 200 on delegated /api/staff/content, 403 on undelegated, 401 on /api/admin/*',
 JSON.stringify(wHome.me.privileges)==='["events","departments"]'&&wOkEvt.status===200&&wNoMem.status===403&&wNoAdm.status===401);

// Admin calling /api/admin/account a=privileges with unheld privilege fails 403 in Worker
const wkAdm=await wkSession(admRow);
const wEsc=await w.fetch(new Request('https://x.test/api/admin/account',{method:'POST',headers:{'content-type':'application/json',cookie:wkAdm.cookie},body:JSON.stringify({a:'privileges',id:3,privileges:['audit']})}),wkAdm.env);
ok('v10 worker: Admin attempting to delegate unheld privilege ("audit") gets 403',wEsc.status===403);

/* ========================================================================
 * PART 4: JSDOM UI — ADMIN DELEGATION EDITOR & DYNAMIC SECRETARY UI
 * ======================================================================== */
function boot(hash){
 const dom=new JSDOM(html,{runScripts:'dangerously',url:'https://preview.test/#'+hash,pretendToBeVisual:true});
 const win=dom.window,doc=win.document;
 win.confirm=()=>true;win.prompt=()=>'test';win.alert=()=>{};
 const txt=()=>doc.getElementById('root').textContent,qa=s=>[...doc.querySelectorAll(s)],q=s=>doc.querySelector(s);
 const wait=async(fn,ms=4500)=>{const s=Date.now();while(Date.now()-s<ms){try{if(fn())return}catch{}await new Promise(r=>setTimeout(r,25))}throw new Error('timeout '+hash+'\n'+txt().slice(0,300))};
 const setVal=(inp,val)=>{const P=inp.tagName==='SELECT'?win.HTMLSelectElement:win.HTMLInputElement;Object.getOwnPropertyDescriptor(P.prototype,'value').set.call(inp,val);inp.dispatchEvent(new win.Event(inp.tagName==='SELECT'?'change':'input',{bubbles:true}))};
 const field=ph=>[...doc.querySelectorAll('input')].find(i=>(i.placeholder||'').includes(ph));
 const submitOtp=async()=>{await wait(()=>txt().includes('Demo verification code:'));const code=txt().match(/Demo verification code:\s*(\d{6})/)?.[1]||'';setVal(field('6-digit verification code'),code);q('form').dispatchEvent(new win.Event('submit',{bubbles:true,cancelable:true}))};
 return{win,doc,txt,qa,q,wait,setVal,field,submitOtp};
}

// 4.1 Admin Accounts tab: shows Default Duties badge, Delegated Extra Powers pills, and collapsible editor
{
 const b=boot('/admin/');
 await b.wait(()=>!!b.field('Username'));
 b.setVal(b.field('Username'),'admin');
 b.setVal(b.field('Password'),'demo1234');
 b.q('form').dispatchEvent(new b.win.Event('submit',{bubbles:true,cancelable:true}));
 await b.submitOtp();
 await b.wait(()=>b.qa('header a').some(a=>a.textContent.includes('Accounts')));
 b.qa('header a').find(a=>a.textContent.includes('Accounts')).click();
 await b.wait(()=>b.txt().includes('Mary Banda')&&b.txt().includes('Joe Zulu'));
 const maryText=b.txt();
 const expandBtn=b.qa('button').find(el=>el.textContent.includes('Delegated Admin Powers (Extra Permissions)'));
 if(expandBtn)expandBtn.click();
 await b.wait(()=>b.txt().includes('Grant All My Powers')&&b.txt().includes('Save Delegated Powers'));
 ok('v10 UI Admin Accounts: shows Default Secretary Duties badge, Extra Powers pills (+ Post Events), Delegated by attribution & editor controls',
  maryText.includes('Default Secretary Duties (Included)')&&
  maryText.includes('Extra Powers Delegated by Admin')&&
  maryText.includes('+ Post Events')&&
  maryText.includes('+ Department Rosters')&&
  maryText.includes('CITY CENTER Admin')&&
  b.txt().includes('Reset to Default Secretary Only'));
}

// 4.2 Secretary Home & /m/departments & blocked /m/audit
{
 const b=boot('/secretary/');
 await b.wait(()=>!!b.field('Username'));
 b.setVal(b.field('Username'),'sec1');
 b.setVal(b.field('Password'),'demo1234');
 b.q('form').dispatchEvent(new b.win.Event('submit',{bubbles:true,cancelable:true}));
 await b.submitOtp();
 await b.wait(()=>b.txt().includes('Mary Banda')&&b.txt().includes('Extra Powers Delegated by Admin'));
 ok('v10 UI Secretary Home: displays delegated badge bar (+ Post Events, + Department Rosters) and dynamic Events link',
  b.txt().includes('Extra Powers Delegated by Admin')&&
  b.txt().includes('+ Post Events')&&
  b.qa('header a').some(a=>a.textContent.includes('Events')));

 // Navigate to /secretary/m/departments via hash change
 b.win.location.hash='#/secretary/m/departments';
 b.win.dispatchEvent(new b.win.HashChangeEvent('hashchange'));
 await b.wait(()=>b.txt().includes('Church Departments')||b.txt().includes('Day-by-Day'));
 ok('v10 UI Secretary /m/departments: renders delegated Departments management module',
  b.txt().includes('Church Departments')&&b.txt().includes('Delegated by'));

 // Navigate to un-delegated /secretary/m/audit -> Access not permitted
 b.win.location.hash='#/secretary/m/audit';
 b.win.dispatchEvent(new b.win.HashChangeEvent('hashchange'));
 await b.wait(()=>b.txt().includes('Access not permitted'));
 ok('v10 UI Secretary /m/audit: blocks un-delegated module with Access not permitted notice',
  b.txt().includes('Access not permitted'));
}

console.log(fails?`\n${fails} FAILED`:'\nAll v10 Secretary delegation checks passed');
process.exit(fails?1:0);
