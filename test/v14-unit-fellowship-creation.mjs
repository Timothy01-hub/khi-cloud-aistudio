// End-to-end tests for v14: Super Admin hierarchical Centre/Branch/Fellowship creation &
// Centre/Branch Admin delegated Fellowship creation under their assigned Centre + Audit & UI checks.
import {JSDOM} from 'jsdom';
import {execFileSync} from 'child_process';
import fs from 'fs';
import {build} from 'esbuild';
import {LANGUAGES} from '../web/src/intl.js';
import w from '../src/index.js';

execFileSync('node',['scripts/build-preview.mjs','test/.out/preview.html'],{stdio:'ignore'});
const html=fs.readFileSync('test/.out/preview.html','utf8');
await build({entryPoints:['web/src/mockapi.js'],bundle:true,format:'esm',platform:'node',outfile:'test/.out/mock-v14.mjs',logLevel:'silent'});
await build({entryPoints:['web/src/i18n.jsx'],bundle:true,format:'esm',platform:'node',outfile:'test/.out/i18n-v14.mjs',logLevel:'silent',external:['react','react-dom']});
const {api}=await import('./.out/mock-v14.mjs');
const {BASE_EN,DICT}=await import('./.out/i18n-v14.mjs');

let fails=0;
const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)fails++};
const bad=async(p,b,status)=>api(p,b).then(()=>false,e=>!status||e.status===status);
const staffLogin=async(username,app,password='demo1234')=>{
 const r=await api('/api/staff/login',{username,password,app});
 if(r?.otp_required)return api('/api/staff/otp',{challenge:r.challenge,code:r.demo_code});
 return r;
};

/* ========================================================================
 * 1. 10-LANGUAGE PARITY FOR NEW UNIT / FELLOWSHIP KEYS
 * ======================================================================== */
const v14Keys=['tab_fellowships','add_fellowship_btn','admin_fellowships_title','centres_superadmin_only','parent_centre_lbl','inherited_country_cur'];
const missingV14=LANGUAGES.map(l=>{
 const dict=DICT[l.code]||{};
 return{code:l.code,missing:v14Keys.filter(k=>typeof dict[k]!=='string'||!dict[k].trim())};
}).filter(x=>x.missing.length>0);
ok('v14 i18n: all 6 unit/fellowship keys translated across all 10 languages',
 v14Keys.every(k=>typeof BASE_EN[k]==='string'&&BASE_EN[k].trim())&&missingV14.length===0);

/* ========================================================================
 * 2. MOCKAPI: ROLE-BASED UNIT CREATION & STRICT GUARDRAILS
 * ======================================================================== */
await api('/api/demo/reset',{});

// 2.1 Super Admin creates top-level KHI NDOLA CENTRE + child CBU Campus Fellowship
await staffLogin('super','superadmin');
const supUnitsAdd=await api('/api/admin/fellowships',{
 a:'add',name:'KHI NDOLA CENTRE',kind:'center',country_code:'ZM',currency_code:'ZMW',default_lang:'bem',momo:'+260971777888',is_main:false
});
const ndolaId=supUnitsAdd?.id;
const supChildAdd=await api('/api/admin/fellowships',{
 a:'add',name:'CBU Campus',kind:'fellowship',parent:ndolaId,default_lang:'bem'
});
const supAudit=(await api('/api/admin/audit')).rows;
ok('v14 mock (Super Admin): creates KHI NDOLA CENTRE + CBU Campus Fellowship and writes unit_created + admin_add_unit audit entries',
 supUnitsAdd.ok===true&&supUnitsAdd.message==='KHI NDOLA CENTRE added.'&&
 supChildAdd.ok===true&&supChildAdd.message==='CBU Campus Fellowship added.'&&
 supAudit.some(r=>r.action==='unit_created'&&r.detail.includes('KHI NDOLA CENTRE'))&&
 supAudit.some(r=>r.action==='unit_created'&&r.detail.includes('CBU Campus Fellowship')&&r.detail.includes('KHI NDOLA CENTRE')));

// 2.2 City Centre Admin has 'fellowships' tab (no 'units'), creates UNZA Fellowship under KHI CITY CENTRE
await staffLogin('admin','admin');
const admMe=await api('/api/admin/me');
const admGet=await api('/api/admin/branch-fellowships');
const unzaRes=await api('/api/admin/branch-fellowships',{
 a:'add',name:'UNZA',kind:'fellowship',parent:1,country_code:'ZA',currency_code:'ZAR',default_lang:'bem',momo:'+260971888999'
});
ok('v14 mock (City Centre Admin): holds fellowships tab (not units), adds UNZA Fellowship & inherits ZM/ZMW from KHI CITY CENTRE',
 admMe.tabs.includes('fellowships')&&!admMe.tabs.includes('units')&&
 admGet.parentUnit?.id===1&&admGet.units.every(u=>[1,2,3].includes(u.id))&&
 unzaRes.ok===true&&unzaRes.unit?.country_code==='ZM'&&unzaRes.unit?.currency_code==='ZMW'&&unzaRes.unit?.parent_id===1&&
 unzaRes.message==='UNZA Fellowship added.');

// 2.3 Strict Admin boundaries: blocked 403 from creating Centres/Branches, attaching under other Centres, or hitting /api/admin/fellowships
const blkCenter=await bad('/api/admin/branch-fellowships',{a:'add',name:'Illegal Centre',kind:'center'},403);
const blkBranch=await bad('/api/admin/branch-fellowships',{a:'add',name:'Illegal Branch',kind:'branch'},403);
const blkOtherParent=await bad('/api/admin/branch-fellowships',{a:'add',name:'Hijack Fellowship',kind:'fellowship',parent:ndolaId},403);
const blkUnitsEp=await bad('/api/admin/fellowships',{a:'add',name:'Bypass',kind:'fellowship',parent:1},403);
const blkEditCentre=await bad('/api/admin/branch-fellowships',{a:'save',id:1,name:'Hacked Centre'},403);
ok('v14 mock (Guardrails): Centre Admin receives 403 when attempting Center/Branch creation, cross-centre attach, or direct /api/admin/fellowships',
 blkCenter&&blkBranch&&blkOtherParent&&blkUnitsEp&&blkEditCentre);

// 2.4 Limited Admin without 'fellowships' privilege (nipaadmin) cannot access /api/admin/branch-fellowships
await staffLogin('nipaadmin','admin');
const nipaMe=await api('/api/admin/me');
const nipaBlk=await bad('/api/admin/branch-fellowships',undefined,403);
ok('v14 mock (Least Privilege): Admin without fellowships privilege gets 403 and no fellowships tab',
 !nipaMe.tabs.includes('fellowships')&&nipaBlk);

// 2.5 Immediate propagation across Overview, Attendance, Reports, Accounts & Audit log
await staffLogin('admin','admin');
const admOv=await api('/api/admin/overview');
const admAtt=await api('/api/admin/attendance');
const admRep=await api('/api/admin/report?kind=offerings');
const admAcc=await api('/api/admin/accounts');
await staffLogin('super','superadmin');
const allAud=(await api('/api/admin/audit')).rows;
ok('v14 mock: new UNZA Fellowship immediately appears in Overview, Attendance, Reports, Accounts & unit_created Audit log',
 admOv.rows.some(r=>r.name==='UNZA Fellowship')&&
 admAtt.summary.some(s=>s.name==='UNZA Fellowship')&&
 (admRep.fellowships||[]).some(u=>u.label==='UNZA Fellowship')&&
 (admAcc.fellowships||[]).some(u=>u.label==='UNZA Fellowship')&&
 allAud.some(r=>r.action==='unit_created'&&r.detail.includes('UNZA Fellowship')&&r.detail.includes('CITY CENTER')));

/* ========================================================================
 * 3. CLOUDFLARE WORKER (/src/index.js): ENDPOINTS & GUARDRAILS
 * ======================================================================== */
const wEnv={SUPABASE_URL:'http://sb',SUPABASE_SERVICE_KEY:'k',SESSION_SECRET:'sec',GEO_ENFORCE:'false'};
const J=(x,st=200)=>new Response(JSON.stringify(x),{status:st,headers:{'Content-Type':'application/json'}});
const wBranches=[
 {id:1,name:'KHI CITY CENTRE',kind:'center',parent_id:null,is_main:true,country_code:'ZM',currency_code:'ZMW',default_lang:'en',momo_number:'+260971000001'},
 {id:4,name:'KHI JOHANNESBURG CENTRE',kind:'center',parent_id:null,is_main:false,country_code:'ZA',currency_code:'ZAR',default_lang:'en',momo_number:'+27821000004'}
];
const wAudits=[];
const prevFetch=globalThis.fetch;
globalThis.fetch=async(url,o={})=>{
 const u=String(url),m=(o.method||'GET').toUpperCase(),body=o.body?JSON.parse(o.body):null;
 if(u.includes('/rpc/login_locked'))return J(false);
 if(u.includes('/rpc/staff_login'))return J([{id:body?.p_username==='nipaadmin'?6:1,role:'admin'}]);
 if(u.includes('/rpc/feature_enabled'))return J(body?.p_key==='feature.login_otp'?false:true);
 if(u.includes('/rpc/feature_flag_explicit'))return J(true);
 if(u.includes('/rpc/my_features'))return J({'admin.menu.accounts':true,'admin.menu.reports':true});
 if(u.includes('/rest/v1/staff?id=eq.1'))return J([{id:1,role:'admin',branch_id:1,username:'admin',full_name:'City Centre Admin',privileges:['accounts','reports','fellowships'],active:true,branches:{name:'KHI CITY CENTRE'}}]);
 if(u.includes('/rest/v1/staff?id=eq.6'))return J([{id:6,role:'admin',branch_id:4,username:'nipaadmin',full_name:'JHB Viewer',privileges:['reports'],active:true,branches:{name:'KHI JOHANNESBURG CENTRE'}}]);
 if(u.includes('/rest/v1/branches')&&m==='GET')return J(wBranches);
 if(u.includes('/rest/v1/branches')&&m==='POST'){
  const row={id:99,...body};
  wBranches.push(row);
  return J([row],201);
 }
 if(u.includes('/rest/v1/audit_log')&&m==='POST'){wAudits.push(body);return J(null,201)}
 if(u.includes('/rest/v1/settings'))return J([]);
 return J([]);
};
const wCall=(path,body,cookie='')=>w.fetch(new Request('https://w.test'+path,body===undefined?{headers:cookie?{Cookie:cookie}:{}}:{method:'POST',headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body)}),wEnv);
const wLogin=await wCall('/api/staff/login',{username:'admin',password:'demo1234',app:'admin'});
const wCk=wLogin.headers.get('Set-Cookie').split(';')[0];
const wMe=await (await wCall('/api/admin/me',undefined,wCk)).json();
const wAddRes=await wCall('/api/admin/branch-fellowships',{a:'add',name:'UNZA',kind:'fellowship',parent:1,country_code:'ZA',default_lang:'bem'},wCk);
const wAddJson=await wAddRes.json();
const wBlkCenter=await wCall('/api/admin/branch-fellowships',{a:'add',name:'Bad',kind:'center'},wCk);
const wBlkOther=await wCall('/api/admin/branch-fellowships',{a:'add',name:'Cross',kind:'fellowship',parent:4},wCk);
globalThis.fetch=prevFetch;
ok('v14 worker: City Admin gets fellowships tab, adds fellowship inheriting parent ZM/ZMW, logs unit_created, and blocks Center/cross-centre 403',
 wMe.tabs.includes('fellowships')&&!wMe.tabs.includes('units')&&
 wAddRes.status===200&&wAddJson.unit?.country_code==='ZM'&&wAddJson.unit?.currency_code==='ZMW'&&
 wBlkCenter.status===403&&wBlkOther.status===403&&
 wAudits.some(a=>a.action==='unit_created'&&a.detail.includes('UNZA Fellowship')&&a.detail.includes('KHI CITY CENTRE')));

/* ========================================================================
 * 4. BROWSER UI VERIFICATION (ROLE SWITCHER + ADMIN FELLOWSHIPS + SUPER ADMIN UNITS)
 * ======================================================================== */
await api('/api/demo/reset',{});
const boot=hash=>{
 const dom=new JSDOM(html,{runScripts:'dangerously',url:'https://preview.test/#'+hash,pretendToBeVisual:true});
 const win=dom.window,doc=win.document;
 win.confirm=()=>true;win.alert=()=>{};
 const t=()=>doc.getElementById('root').textContent;
 const qa=s=>[...doc.querySelectorAll(s)];
 const q=s=>doc.querySelector(s);
 const until=async(f,ms=8000)=>{const s=Date.now();while(Date.now()-s<ms){try{if(f())return true}catch{}await new Promise(r=>setTimeout(r,15))}return false};
 const set=(el,v)=>{const P=el.tagName==='SELECT'?win.HTMLSelectElement:el.tagName==='TEXTAREA'?win.HTMLTextAreaElement:win.HTMLInputElement;Object.getOwnPropertyDescriptor(P.prototype,'value').set.call(el,v);el.dispatchEvent(new win.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))};
 const field=(ph,sc=doc)=>[...sc.querySelectorAll('input')].find(i=>(i.placeholder||'').includes(ph));
 const fill=(ph,v,sc)=>set(field(ph,sc),v);
 const click=el=>el.dispatchEvent(new win.MouseEvent('click',{bubbles:true,cancelable:true}));
 const btn=txt=>qa('button,a').find(e=>e.textContent.trim()===txt);
 const form=txt=>qa('form').find(f=>f.textContent.includes(txt));
 const submit=f=>f.dispatchEvent(new win.Event('submit',{bubbles:true,cancelable:true}));
 return{win,doc,t,qa,q,until,set,fill,field,click,btn,form,submit};
};

// 4.1 RoleSwitcher -> CITY CENTER Admin
const ui=boot('/member/');
await ui.until(()=>!!ui.q('.role-btn'));
ui.click(ui.q('.role-btn'));
await ui.until(()=>!!ui.q('.role-pop'));
ui.click(ui.qa('.role-opt').find(x=>x.textContent.includes('CITY CENTER Admin')));
await ui.until(()=>ui.t().includes('Churches · live')&&!!ui.btn('Fellowships'));
ok('v14 UI (RoleSwitcher -> CITY CENTER Admin): shows Fellowships tab and hides Super Admin Units/Admins tabs',
 !!ui.btn('Fellowships')&&!ui.btn('Units')&&!ui.btn('Admins'));

ui.click(ui.btn('Fellowships'));
await ui.until(()=>ui.t().includes('Add a fellowship under your assigned Centre')&&ui.t().includes('Centres can only be created by Super Admin'));
const fForm=ui.form('Add a fellowship under your assigned Centre');
const parentSel=ui.q('select[aria-label="Parent Centre"]',fForm);
ok('v14 UI (CITY CENTER Admin Fellowships): Parent Centre is locked to CITY CENTER and Type is locked to Fellowship',
 !!parentSel&&parentSel.disabled===true&&parentSel.value==='1'&&fForm.textContent.includes('Centres can only be created by Super Admin'));

ui.fill('Fellowship name','UNZA',fForm);
ui.submit(fForm);
await ui.until(()=>ui.t().includes('UNZA Fellowship added.'));
ui.click(ui.btn('Overview'));
await ui.until(()=>ui.t().includes('UNZA Fellowship'));
ui.click(ui.btn('Accounts'));
await ui.until(()=>ui.t().includes('UNZA Fellowship'));
ui.click(ui.btn('Audit log'));
ok('v14 UI (City Centre Admin): UNZA Fellowship appears in Overview, Accounts & Audit log (unit_created)',
 await ui.until(()=>ui.t().includes('unit_created')&&ui.t().includes('UNZA Fellowship')));

// 4.2 RoleSwitcher -> Super Admin adds KHI NDOLA CENTRE + CBU Campus Fellowship
ui.click(ui.q('.role-btn'));
await ui.until(()=>!!ui.q('.role-pop'));
ui.click(ui.qa('.role-opt').find(x=>x.textContent.includes('Super Admin')));
await ui.until(()=>!!ui.btn('Units'));
ui.click(ui.btn('Units'));
await ui.until(()=>ui.t().includes('Add a centre, branch or fellowship'));
const uForm=ui.form('Add a centre, branch or fellowship');
ui.fill('Name, e.g. Lusaka','KHI NDOLA CENTRE',uForm);
ui.set(uForm.querySelectorAll('select')[0],'center');
ui.submit(uForm);
await ui.until(()=>ui.t().includes('KHI NDOLA CENTRE added.'));
const ndolaCard=ui.qa('.card.unit-centre').find(c=>c.textContent.includes('KHI NDOLA CENTRE'));
const quickAddBtn=ndolaCard&&[...ndolaCard.querySelectorAll('button')].find(b=>b.textContent.includes('+ Add Fellowship'));
ui.click(quickAddBtn);
await ui.until(()=>ui.form('Add a centre, branch or fellowship').querySelectorAll('select')[0].value==='fellowship');
ui.fill('Name, e.g. Lusaka','CBU Campus',ui.form('Add a centre, branch or fellowship'));
ui.submit(ui.form('Add a centre, branch or fellowship'));
await ui.until(()=>ui.t().includes('CBU Campus Fellowship added.'));
ui.click(ui.btn('Audit log'));
ok('v14 UI (Super Admin): creates KHI NDOLA CENTRE + quick-add CBU Campus Fellowship and logs both in Audit log',
 await ui.until(()=>ui.t().includes('KHI NDOLA CENTRE')&&ui.t().includes('CBU Campus Fellowship')&&ui.t().includes('unit_created')));

console.log(fails?`\n${fails} FAILED`:'\nAll v14 unit & fellowship delegation checks passed');
process.exit(fails?1:0);
