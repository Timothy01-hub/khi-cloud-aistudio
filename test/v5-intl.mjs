// End-to-end tests for v5 International Country, Multi-Currency & Multi-Language (i18n) Support
import {JSDOM} from 'jsdom';
import {execFileSync} from 'child_process';
import fs from 'fs';
import {build} from 'esbuild';
import w from '../src/index.js';

execFileSync('node',['scripts/build-preview.mjs','test/.out/preview.html'],{stdio:'ignore'});
const html=fs.readFileSync('test/.out/preview.html','utf8');
const memStore=new Map();
globalThis.localStorage={getItem:k=>memStore.has(k)?memStore.get(k):null,setItem:(k,v)=>memStore.set(k,String(v)),removeItem:k=>memStore.delete(k)};
await build({entryPoints:['web/src/mockapi.js'],bundle:true,format:'esm',platform:'node',outfile:'test/.out/mock-v5.mjs',logLevel:'silent'});
const {api}=await import('./.out/mock-v5.mjs');

let fails=0;
const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)fails++};
const bad=(p,b,status)=>api(p,b).then(()=>false,e=>!status||e.status===status);
const staffLogin=async(username,app,password='demo1234')=>{
 const r=await api('/api/staff/login',{username,password,app});
 if(r?.otp_required)return api('/api/staff/otp',{challenge:r.challenge,code:r.demo_code});
 return r;
};
const TODAY=new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Lusaka'});

/* ========================================================================
 * PART 1: MOCK API — INTERNATIONAL UNITS, MULTI-CURRENCY, LOCALIZED SMS
 * ======================================================================== */
await staffLogin('super','superadmin');

// Seed South Africa KHI JOHANNESBURG CENTRE + Thabo Mokoena + ZAR 2400 offering for multi-country tests
const jhbRes=await api('/api/admin/fellowships',{a:'add',name:'KHI JOHANNESBURG CENTRE',kind:'center',country_code:'ZA',currency_code:'ZAR',default_lang:'en',momo:'+27821000004'});
const jhbUnitId=jhbRes.id;
await api('/api/member/register',{name:'Thabo Mokoena',phone:'+27821000004',address:'Sandton, Johannesburg',birth:'1991-04-12',branch:jhbUnitId,department:'Ushering',password:'demo1234',password2:'demo1234',agree:true});
const devOtp0=await api('/api/dev/login',{username:'timothy',password:'demo1234'});
if(devOtp0?.otp_required)await api('/api/dev/otp',{challenge:devOtp0.challenge,code:devOtp0.demo_code});
await api('/api/dev/users',{target:'staff',a:'create',role:'secretary',branch:jhbUnitId,slot:'main',name:'Sipho Dlamini',username:'jhb1',password:'Password1'});
await staffLogin('jhb1','secretary','Password1');
await api('/api/staff/cash',{amount:2400,category:'Tithe',sender:'Thabo Mokoena',phone:'+27821000004'});
const uiSeedSnapshot=globalThis.localStorage.getItem('khi_demo_db_v3');
delete globalThis.localStorage;
await staffLogin('super','superadmin');

// 1. Seeded South Africa centre & ZAR offering
const ov0=await api('/api/admin/overview');
const jhbRow=ov0.rows.find(r=>r.name==='KHI JOHANNESBURG CENTRE');
ok('v5 mock: seeded KHI JOHANNESBURG CENTRE with ZA/ZAR/en',
 !!jhbRow&&jhbRow.country_code==='ZA'&&jhbRow.currency_code==='ZAR'&&jhbRow.today===2400);
ok('v5 mock: recent offerings carry ZAR currency for JHB',
 ov0.recent.some(r=>r.currency_code==='ZAR'&&r.amount===2400&&r.bn==='KHI JOHANNESBURG CENTRE'));

// 2. Country MoMo validation & DRC (CD) multi-currency + French SMS
ok('v5 mock: rejects Zambian MoMo prefix on UK (GB) unit',
 await bad('/api/admin/fellowships',{a:'add',name:'London',kind:'center',country_code:'GB',currency_code:'GBP',default_lang:'en',momo:'+260971000001'},400));
const lub=await api('/api/admin/fellowships',{a:'add',name:'Lubumbashi',kind:'center',country_code:'CD',currency_code:'USD',default_lang:'fr',momo:'+243811000001'});
ok('v5 mock: creates DRC (CD) Centre with USD and French (fr) default language',lub.ok===true&&lub.message==='Lubumbashi Centre added.');
const allUnits=await api('/api/admin/fellowships');
const lubUnit=allUnits.find(u=>u.name==='Lubumbashi');
ok('v5 mock: child fellowship under Lubumbashi inherits CD / USD / fr',
 (await api('/api/admin/fellowships',{a:'add',name:'Katuba',kind:'fellowship',parent:lubUnit.id})).ok===true);
const katUnit=(await api('/api/admin/fellowships')).find(u=>u.name==='Katuba');
ok('v5 mock: Katuba Fellowship inherited country=CD, currency=USD, default_lang=fr',
 katUnit?.country_code==='CD'&&katUnit?.currency_code==='USD'&&katUnit?.default_lang==='fr');

// 3. Localized French SMS receipt when recording offering for DRC unit (enable SMS flag first via dev)
const devOtp=await api('/api/dev/login',{username:'timothy',password:'demo1234'});
if(devOtp?.otp_required)await api('/api/dev/otp',{challenge:devOtp.challenge,code:devOtp.demo_code});
await api('/api/dev/flags',{key:'feature.sms',unit_id:null,enabled:true});
await api('/api/dev/users',{target:'staff',a:'create',role:'secretary',branch:katUnit.id,slot:'main',name:'Jean Mukendi',username:'kat1',password:'Password1'});
await staffLogin('kat1','secretary','Password1');
const cashRes=await api('/api/staff/cash',{amount:120,category:'Tithe',sender:'Pierre',phone:'+243812345678'});
ok('v5 mock: Katuba secretary cash receipt formatted in USD ($ 120.00)',
 cashRes.message.includes('$ 120.00'));
await api('/api/dev/login',{username:'timothy',password:'demo1234'}).then(r=>r?.otp_required?api('/api/dev/otp',{challenge:r.challenge,code:r.demo_code}):r);
const smsLogs=await api('/api/dev/sms');
ok('v5 mock: DRC SMS receipt sent in French',
 smsLogs.rows.some(s=>s.to_phone==='+243812345678'&&s.message.includes('Reçu')&&s.message.includes('$ 120.00')));

// 4. Reports country filter + consolidated ZMW / USD + Profile intl_settings_edit audit
await staffLogin('super','superadmin');
const zaRep=await api(`/api/admin/report?kind=offerings&country=ZA&from=${TODAY.slice(0,8)}01&to=${TODAY}`);
ok('v5 mock: report country=ZA filters to South Africa rows only',
 zaRep.rows.length>0&&zaRep.rows.every(r=>r.Country==='South Africa'&&r.Currency==='ZAR'));
const finUsd=await api(`/api/admin/report?kind=financial&currency=USD&from=${TODAY.slice(0,8)}01&to=${TODAY}`);
const cwUsd=finUsd.rows.find(r=>r.Branch==='CHURCH-WIDE TOTAL');
ok('v5 mock: financial report consolidated in USD sets CHURCH-WIDE TOTAL Currency=USD',
 cwUsd?.Currency==='USD'&&finUsd.rows.some(r=>r.Consolidated_USD!=null));

// Update exchange rate & HQ settings
const profSave=await api('/api/admin/profile',{intl:{hqCountry:'ZM',consolidationCurrency:'USD',defaultLang:'en',enabledCountries:['ZM','ZA','CD'],enabledLanguages:['en','bem','ny','fr'],ratesToZmw:{ZMW:1,ZAR:1.5,USD:25,CDF:0.01,MWK:0.0155,TZS:0.0102,BWP:1.98,NAD:1.45,GBP:34.2}}});
ok('v5 mock: saves international settings & logs intl_settings_edit audit',
 profSave.ok===true&&(await api('/api/admin/audit')).rows.some(r=>r.action==='intl_settings_edit'));

/* ========================================================================
 * PART 2: JSDOM UI — LANGUAGE SWITCHER, OVERVIEW, UNITS, REPORTS, MEMBERS, PROFILE
 * ======================================================================== */
function boot(hash,seed=uiSeedSnapshot){
 const dom=new JSDOM(html,{runScripts:'dangerously',url:'https://preview.test/#'+hash,pretendToBeVisual:true,beforeParse(win){if(seed)win.localStorage.setItem('khi_demo_db_v3',seed)}});
 const w=dom.window,d=w.document;
 w.confirm=()=>true;w.prompt=()=>'test';w.alert=()=>{};
 w.__downloads=[];
 const origClick=w.HTMLAnchorElement.prototype.click;
 w.HTMLAnchorElement.prototype.click=function(){if(this.download)w.__downloads.push({download:this.download,href:this.href});try{return origClick.apply(this,arguments)}catch{}};
 w.URL.createObjectURL=()=>'blob:mock';w.URL.revokeObjectURL=()=>{};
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

// Test Language Switcher on Sign-in screen + localStorage persistence
const langBtn=ui.q('button[aria-label="Language"]');
ok('v5 UI: Language Switcher renders on Sign-in screen',!!langBtn);
ui.click(langBtn);
await ui.until(()=>!!ui.q('.lang-pop'));
ui.click(ui.qa('.lang-opt').find(x=>x.textContent.includes('French')));
ok('v5 UI: switches to French reactively & persists khi_lang in localStorage',
 await ui.until(()=>ui.t().includes('Connexion Super Admin')&&ui.w.localStorage.getItem('khi_lang')==='fr'));

// Switch back to English before logging in
ui.click(ui.q('button[aria-label="Language"]'));
await ui.until(()=>!!ui.q('.lang-pop'));
ui.click(ui.qa('.lang-opt').find(x=>x.textContent.includes('English')));
await ui.until(()=>ui.t().includes('Super Admin Sign in'));

// Log in as Super Admin
ui.fill('Username','super');ui.fill('Password','demo1234');ui.submit(ui.form('Super Admin Sign in'));
await ui.until(()=>ui.t().includes('Demo verification code:'));
const otpCode=ui.t().match(/Demo verification code:\s*(\d{6})/)?.[1]||'';
ui.fill('6-digit verification code',otpCode);ui.submit(ui.form('Verification'));
await ui.until(()=>ui.t().includes('Churches · live'));

// Verify Overview multi-country headers, Country Subtotal, CHURCH-WIDE TOTAL, and R 2,400.00
ok('v5 UI overview: shows ZAMBIA & SOUTH AFRICA groups, Country Subtotal, CHURCH-WIDE TOTAL, and R 2,400.00',
 ui.t().includes('ZAMBIA')&&ui.t().includes('SOUTH AFRICA')&&ui.t().includes('Country Subtotal')&&ui.t().includes('CHURCH-WIDE TOTAL')&&ui.t().includes('R 2,400.00'));

// Switch reporting currency toggle to Consolidated in USD ($)
ui.click(ui.btn('Consolidated in USD ($)'));
ok('v5 UI overview: Consolidated in USD ($) updates CHURCH-WIDE TOTAL currency tag',
 await ui.until(()=>ui.q('.total-row')?.textContent.includes('$')));

// Test Bemba & Nyanja reactive switching inside AdminHome top bar
ui.click(ui.q('button[aria-label="Language"]'));
await ui.until(()=>!!ui.q('.lang-pop'));
ui.click(ui.qa('.lang-opt').find(x=>x.textContent.includes('Bemba')));
ok('v5 UI top-bar: Bemba switches UI to Ifiputulwa / Ifyaikalapo',
 await ui.until(()=>ui.t().includes('Ifiputulwa')&&ui.t().includes('Ifyaikalapo')));
ui.click(ui.q('button[aria-label="Language"]'));
await ui.until(()=>!!ui.q('.lang-pop'));
ui.click(ui.qa('.lang-opt').find(x=>x.textContent.includes('English')));
await ui.until(()=>ui.t().includes('Units'));

// Units tab: country headers + CD currency selector
ui.click(ui.btn('Units'));
await ui.until(()=>ui.t().includes('Add a centre, branch or fellowship'));
const addUForm=ui.form('Add a centre, branch or fellowship');
const ccSel=ui.q('select[aria-label="Country"]',addUForm);
ui.set(ccSel,'CD');
await ui.until(()=>ui.q('select[aria-label="Currency"]',addUForm)?.options.length===2);
ok('v5 UI units: selecting DRC (CD) enables CDF & USD currency options',
 [...ui.q('select[aria-label="Currency"]',addUForm).options].some(o=>o.value==='USD')&&[...ui.q('select[aria-label="Currency"]',addUForm).options].some(o=>o.value==='CDF'));

// Members tab: dial badges + country filter
ui.click(ui.btn('Members'));
await ui.until(()=>ui.t().includes('Grace Phiri'));
ui.set(ui.q('select[aria-label="Country filter"]'),'ZA');
ok('v5 UI members: Country filter ZA narrows list to South African members',
 await ui.until(()=>ui.t().includes('Thabo Mokoena')&&ui.t().includes('+27')&&!ui.t().includes('Grace Phiri')));
ui.set(ui.q('select[aria-label="Country filter"]'),'ZM');
ok('v5 UI members: displays ZM +260 international dial badges',
 await ui.until(()=>ui.t().includes('Grace Phiri')&&ui.t().includes('+260')));

// Reports tab: Country filter, Reporting Currency Toggle, and exports
ui.click(ui.btn('Reports'));
await ui.until(()=>!!ui.q('select[aria-label="Country filter"]')&&!!ui.btn('Excel'));
ui.set(ui.q('select[aria-label="Country filter"]'),'ZA');
await ui.until(()=>ui.t().includes('KHI JOHANNESBURG CENTRE')&&!ui.t().includes('Grace Phiri'));
ok('v5 UI reports: Country filter ZA shows South Africa offerings in ZAR',ui.t().includes('R 2,400.00'));

// Church profile tab: International & Localization Settings card
ui.click(ui.btn('Church profile'));
await ui.until(()=>ui.t().includes('International & Localization Settings'));
const usdInput=ui.q('input[aria-label="Rate USD to ZMW"]');
ui.set(usdInput,'26.5');
ui.submit(ui.form('International & Localization Settings'));
ok('v5 UI profile: saves International & Localization Settings',
 await ui.until(()=>ui.t().includes('International & localization settings saved.')));

/* ========================================================================
 * PART 3: CLOUDFLARE WORKER (src/index.js)
 * ======================================================================== */
const env={SUPABASE_URL:'http://sb',SUPABASE_SERVICE_KEY:'k',SESSION_SECRET:'secret',GEO_ENFORCE:'false'};
const J=x=>new Response(JSON.stringify(x),{headers:{'Content-Type':'application/json'}});
const wPosts=[];
globalThis.fetch=async(url,o={})=>{
 const u=String(url),body=o.body?JSON.parse(o.body):null;
 if(u.includes('/rpc/staff_login'))return J([{id:1,role:'superadmin'}]);
 if(u.includes('/rpc/login_locked'))return J(false);
 if(u.includes('/rpc/feature_enabled')&&body?.p_key==='feature.login_otp')return J(false);
 if(u.includes('/rpc/branch_totals'))return J(body.p_branch===4?[{type:'digital',today:'2400',month:'2400'}]:[{type:'physical',today:'100',month:'100'}]);
 if(u.includes('/rpc/'))return J(null);
 if(u.includes('/rest/v1/staff?id=eq.1'))return J([{id:1,role:'superadmin',username:'super',full_name:'Apostle Felix Mwamba',branch_id:null,active:true}]);
 if(u.includes('/rest/v1/branches')){
  if(o.method==='POST'){wPosts.push(['branch',body]);return J([{id:9,name:body.name,kind:body.kind,country_code:body.country_code,currency_code:body.currency_code,default_lang:body.default_lang}])}
  return J([
   {id:1,name:'KHI CITY CENTRE',kind:'center',parent_id:null,is_main:true,country_code:'ZM',currency_code:'ZMW',default_lang:'en'},
   {id:4,name:'KHI JOHANNESBURG CENTRE',kind:'center',parent_id:null,is_main:false,country_code:'ZA',currency_code:'ZAR',default_lang:'en'}
  ]);
 }
 if(u.includes('/rest/v1/settings')){
  if(o.method==='POST'){wPosts.push(['settings',body]);return new Response(null,{status:201})}
  if(u.includes('key=eq.intl'))return J([{key:'intl',value:{hqCountry:'ZM',consolidationCurrency:'ZMW',defaultLang:'en',enabledCountries:['ZM','ZA'],enabledLanguages:['en','bem','ny','fr','pt','sw'],ratesToZmw:{ZMW:1,ZAR:1.5,USD:25}}}]);
  return J([]);
 }
 if(u.includes('/rest/v1/offerings'))return J([
  {id:1,branch_id:1,type:'physical',category:'Tithe',amount:100,voided:false,created_at:`${TODAY}T10:00:00Z`},
  {id:2,branch_id:4,type:'digital',category:'Offering',amount:200,voided:false,created_at:`${TODAY}T11:00:00Z`}
 ]);
 if(u.includes('/rest/v1/expenses'))return J([]);
 if(u.includes('/rest/v1/audit_log')){wPosts.push(['audit',body]);return new Response(null,{status:201})}
 return J([]);
};

const H='https://t.example',call=(p,body,o={})=>w.fetch(new Request(H+p,body===undefined?o:{method:'POST',headers:{'Content-Type':'application/json',...(o.headers||{})},body:JSON.stringify(body)}),env);
const intlRes=await(await call('/api/intl')).json();
ok('v5 worker: public /api/intl returns countries, currencies, and languages',
 intlRes.countries?.length>=10&&!!intlRes.currencies?.ZAR&&intlRes.languages?.length===10);
const lr=await call('/api/staff/login',{username:'super',password:'good',app:'superadmin'});
const wCk={headers:{Cookie:lr.headers.get('Set-Cookie').split(';')[0]}};
const wRep=await(await call(`/api/admin/report?kind=financial&currency=USD&from=${TODAY}&to=${TODAY}`,undefined,wCk)).json();
const wCw=wRep.rows.find(r=>r.Branch==='CHURCH-WIDE TOTAL');
// 100 ZMW (4 USD at rate 25) + 200 ZAR (300 ZMW = 12 USD at rate 1.5/25) = 16 USD
ok('v5 worker: consolidated USD financial report computes cross-currency CHURCH-WIDE TOTAL (16 USD)',
 wCw?.Currency==='USD'&&wCw?.Income===16);
const wBadUnit=await call('/api/admin/fellowships',{a:'add',name:'Accra',kind:'center',country_code:'ZA',momo:'+260971000001'},wCk);
ok('v5 worker: rejects mismatched country dial code on MoMo number (400)',wBadUnit.status===400);

console.log(fails?`\n${fails} FAILED`:'\nAll v5 international checks passed');
process.exit(fails?1:0);
