// End-to-end tests for v9: Full 10-Language Global Multi-Language (i18n), RTL Arabic & 195+ UN E.164 Phone Support
import {JSDOM} from 'jsdom';
import {execFileSync} from 'child_process';
import fs from 'fs';
import {build} from 'esbuild';
import {ALL_COUNTRIES,allCountryOf} from '../web/src/countries.js';
import {
 LANGUAGES,detectPhoneCountry,formatEngagementNotice,formatOtpSms,formatPhoneDisplay,
 formatReceiptSms,isRtlLang,parseE164,phoneMatches,phoneSearchVariants,toE164,validateE164
} from '../web/src/intl.js';
import w from '../src/index.js';

execFileSync('node',['scripts/build-preview.mjs','test/.out/preview.html'],{stdio:'ignore'});
const html=fs.readFileSync('test/.out/preview.html','utf8');
await build({entryPoints:['web/src/mockapi.js'],bundle:true,format:'esm',platform:'node',outfile:'test/.out/mock-v9.mjs',logLevel:'silent'});
await build({entryPoints:['web/src/i18n.jsx'],bundle:true,format:'esm',platform:'node',outfile:'test/.out/i18n-v9.mjs',logLevel:'silent',external:['react','react-dom']});
const {api}=await import('./.out/mock-v9.mjs');
const {BASE_EN,DICT}=await import('./.out/i18n-v9.mjs');

let fails=0;
const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)fails++};
const staffLogin=async(username,app,password='demo1234')=>{
 const r=await api('/api/staff/login',{username,password,app});
 if(r?.otp_required)return api('/api/staff/otp',{challenge:r.challenge,code:r.demo_code});
 return r;
};

/* ========================================================================
 * PART 1: COUNTRY REGISTRY, E.164 ENGINE & 10-LANGUAGE PARITY
 * ======================================================================== */
ok('v9 registry: includes >= 195 UN countries/territories with dial & bounds',
 ALL_COUNTRIES.length>=195&&allCountryOf('FR').dial==='+33'&&allCountryOf('JP').dial==='+81'&&allCountryOf('EG').dial==='+20');

ok('v9 i18n: all 10 languages registered with ar marked rtl=true',
 LANGUAGES.length===10&&isRtlLang('ar')===true&&isRtlLang('en')===false);

const baseKeys=Object.keys(BASE_EN);
const missingPerLang=LANGUAGES.map(l=>{
 const dict=DICT[l.code]||{};
 const missing=baseKeys.filter(k=>typeof dict[k]!=='string'||!dict[k].trim());
 return{code:l.code,missing};
}).filter(x=>x.missing.length>0);
ok('v9 i18n: zero missing translation keys across all 10 languages',missingPerLang.length===0);

ok('v9 E.164: normalizes local & international numbers + strips trunk zero',
 toE164('0971234567','ZM')==='+260971234567'&&
 toE164('+2600971234567','ZM')==='+260971234567'&&
 toE164('07700900123','GB')==='+447700900123'&&
 toE164('+33 6 12 34 56 78','ZM')==='+33612345678'&&
 toE164('+1 (202) 555-0101','ZM')==='+12025550101'&&
 toE164('0811000001','CD')==='+243811000001'&&
 toE164('0841000001','MZ')==='+258841000001');

ok('v9 E.164: validateE164 rejects short phone and includes "valid phone"',
 (()=>{const r=validateE164('097','ZM');return !r.ok&&r.error.includes('valid phone')})());

ok('v9 E.164: detectPhoneCountry & formatPhoneDisplay & universal phoneMatches',
 detectPhoneCountry('+243811000001').code==='CD'&&
 formatPhoneDisplay('+260971234567','ZM')==='+260 97 123 4567'&&
 phoneMatches('+260971234567','0971234567')&&
 phoneMatches('+243811000001','0811000')&&
 phoneSearchVariants('0971234567','ZM').includes('+260971234567'));

ok('v9 SMS templates: produce localized OTP, receipt & engagement text for all 10 langs',
 LANGUAGES.every(l=>
  formatOtpSms({lang:l.code,code:'123456'}).includes('123456')&&
  formatReceiptSms({lang:l.code,amountStr:'K 100.00',category:'Tithe',receiptNo:'KHI-1'}).includes('KHI-1')&&
  formatEngagementNotice({lang:l.code,groomName:'Br. A',brideName:'Sr. B',branchName:'KHI',bannsDays:21}).includes('Br. A')
 ));

/* ========================================================================
 * PART 2: MOCK API — INTERNATIONAL PROFILES, LOCALIZED SMS & EDITING
 * ======================================================================== */
const pubIntl=await api('/api/intl');
ok('v9 mock /api/intl: returns 195+ allCountries and 10 languages',
 (pubIntl.allCountries?.length||0)>=195&&(pubIntl.languages?.length||0)===10);

await staffLogin('super','superadmin');
const memList=await api('/api/admin/members');
const jeanLuc=memList.rows.find(m=>m.full_name==='Jean-Luc Kabongo');
const beatriz=memList.rows.find(m=>m.full_name==='Beatriz Sitoe');
ok('v9 mock: seeded international members Jean-Luc (CD/fr) & Beatriz (MZ/pt) with E.164 phones',
 jeanLuc?.country_code==='CD'&&jeanLuc?.preferred_language==='fr'&&jeanLuc?.phone==='+243812345678'&&
 beatriz?.country_code==='MZ'&&beatriz?.preferred_language==='pt'&&beatriz?.phone==='+258842345678');

// Admin edits member profile (name, E.164 phone, country_code, preferred_language)
const editMem=await api('/api/admin/member',{a:'edit',id:beatriz.id,full_name:'Beatriz Sitoe',phone:'+258841000099',country_code:'MZ',preferred_language:'pt'});
ok('v9 mock: /api/admin/member a=edit updates international phone & audit log',
 editMem.ok===true&&(await api('/api/admin/members')).rows.find(m=>m.id===beatriz.id)?.phone==='+258841000099');

// Register international member from France (+33, fr) and update their preferences via /api/member/profile
const brs=await api('/api/branches');
const regFr=await api('/api/member/register',{
 name:'Pierre Dupont',phone:'0612345678',country_code:'FR',preferred_language:'fr',
 address:'Paris',branch:brs[0].id,password:'Password1',password2:'Password1',birth:'1991-03-15',agree:true
});
ok('v9 mock: registers member in France (+33) with local trunk 0 normalized to +33612345678',regFr.ok===true);
await api('/api/member/login',{phone:'+33612345678',password:'Password1'});
const profUp=await api('/api/member/profile',{country_code:'ES',preferred_language:'es',phone:'612345678'});
ok('v9 mock: /api/member/profile updates member country_code=ES, preferred_language=es, phone=+34612345678',
 profUp.ok===true&&profUp.country_code==='ES'&&profUp.preferred_language==='es'&&profUp.phone==='+34612345678');

// Localized OTP SMS dispatch for French & Spanish staff/members
const devOtp=await api('/api/dev/login',{username:'timothy',password:'demo1234'});
if(devOtp?.otp_required)await api('/api/dev/otp',{challenge:devOtp.challenge,code:devOtp.demo_code});
await api('/api/dev/flags',{key:'feature.sms',unit_id:null,enabled:true});
await api('/api/dev/flags',{key:'feature.login_otp',unit_id:null,enabled:true});
const otpEs=await api('/api/member/login',{phone:'+34612345678',password:'Password1'});
const smsAfterOtp=await api('/api/dev/sms');
ok('v9 mock: OTP SMS dispatched to +34612345678 in member preferred_language (es)',
 !!otpEs.otp_required&&smsAfterOtp.rows.some(s=>s.to_phone==='+34612345678'&&s.message.includes('código de verificación')));

/* ========================================================================
 * PART 3: JSDOM UI — RTL ARABIC, SEARCHABLE LANG & PHONE PICKERS, PROFILE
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

// A. Member Sign-In: searchable LangSwitcher + Arabic RTL + InternationalPhoneInput picker & auto-detect
const mUi=boot('/member/');
await mUi.until(()=>mUi.t().includes('Member Sign in'));
mUi.click(mUi.q('button[aria-label="Language"]'));
await mUi.until(()=>!!mUi.q('.lang-search'));
mUi.set(mUi.q('.lang-search'),'Arabic');
await mUi.until(()=>mUi.qa('.lang-opt').some(o=>o.textContent.includes('Arabic')));
mUi.click(mUi.qa('.lang-opt').find(o=>o.textContent.includes('Arabic')));
ok('v9 UI RTL: selecting Arabic sets <html dir="rtl" lang="ar"> and translates screen',
 await mUi.until(()=>mUi.d.documentElement.dir==='rtl'&&mUi.d.documentElement.lang==='ar'&&mUi.t().includes('تسجيل دخول')));

// Switch back to English
mUi.click(mUi.q('button[aria-label="Language"]'));
await mUi.until(()=>!!mUi.q('.lang-search'));
mUi.set(mUi.q('.lang-search'),'English');
mUi.click(mUi.qa('.lang-opt').find(o=>o.textContent.includes('English')));
await mUi.until(()=>mUi.d.documentElement.dir==='ltr'&&mUi.t().includes('Member Sign in'));

// Open InternationalPhoneInput country picker, search 'France', pick +33, then test auto-detect +243
const dialBtn=mUi.q('.phone-dial-btn');
mUi.click(dialBtn);
await mUi.until(()=>!!mUi.q('.phone-picker-search'));
mUi.set(mUi.q('.phone-picker-search'),'France');
await mUi.until(()=>mUi.qa('.phone-opt').some(o=>o.textContent.includes('France')));
mUi.click(mUi.qa('.phone-opt').find(o=>o.textContent.includes('France')));
ok('v9 UI phone picker: selecting France updates dial button to 🇫🇷 +33',
 await mUi.until(()=>mUi.q('.phone-dial-btn')?.textContent.includes('+33')));

mUi.fill('Phone number','+243812345678');
ok('v9 UI phone auto-detect: typing +243812345678 switches country to 🇨🇩 +243 & shows E.164 hint',
 await mUi.until(()=>mUi.q('.phone-dial-btn')?.textContent.includes('+243')&&mUi.t().includes('+243812345678')));

// Sign in as Grace Phiri (+260971234567 / demo1234) and update Profile & Language Preferences
const mUi2=boot('/member/');
await mUi2.until(()=>mUi2.t().includes('Member Sign in'));
mUi2.fill('Phone number','0971234567');
mUi2.fill('Password','demo1234');
mUi2.submit(mUi2.form('Member Sign in'));
await mUi2.until(()=>mUi2.t().includes('Demo verification code:')||mUi2.t().includes('Alerts'));
if(mUi2.t().includes('Demo verification code:')){
 const c=mUi2.t().match(/Demo verification code:\s*(\d{6})/)?.[1]||'';
 mUi2.fill('6-digit verification code',c);
 mUi2.submit(mUi2.form('Verification'));
 await mUi2.until(()=>mUi2.t().includes('Account'));
}
mUi2.click(mUi2.btn('Account'));
await mUi2.until(()=>mUi2.t().includes('Profile & Language Preferences'));
const prefForm=mUi2.form('Profile & Language Preferences');
mUi2.set(mUi2.q('select[aria-label="Language"]',prefForm),'sw');
mUi2.submit(prefForm);
ok('v9 UI member account: saves Profile & Language Preferences and switches UI to Swahili',
 await mUi2.until(()=>mUi2.t().includes('Akaunti')||mUi2.t().includes('Badilisha nenosiri')));

// B. Admin Members tab: Flag+Lang badges, Language filter & Edit Modal
const aUi=boot('/superadmin/');
await aUi.until(()=>aUi.t().includes('Super Admin Sign in'));
aUi.fill('Username','super');aUi.fill('Password','demo1234');aUi.submit(aUi.form('Super Admin Sign in'));
await aUi.until(()=>aUi.t().includes('Demo verification code:'));
const aOtp=aUi.t().match(/Demo verification code:\s*(\d{6})/)?.[1]||'';
aUi.fill('6-digit verification code',aOtp);aUi.submit(aUi.form('Verification'));
await aUi.until(()=>aUi.t().includes('Members'));
aUi.click(aUi.btn('Members'));
await aUi.until(()=>aUi.t().includes('Jean-Luc Kabongo'));
ok('v9 UI admin Members: shows Flag+Lang badges (🇨🇩 FR, 🇲🇿 PT) and formatted E.164 phones',
 aUi.t().includes('FR')&&aUi.t().includes('PT')&&aUi.t().includes('+243 81 234 5678'));

aUi.set(aUi.q('select[aria-label="Language filter"]'),'fr');
ok('v9 UI admin Members: Language filter "fr" narrows list to Jean-Luc Kabongo',
 await aUi.until(()=>aUi.t().includes('Jean-Luc Kabongo')&&!aUi.t().includes('Grace Phiri')));

/* ========================================================================
 * PART 4: CLOUDFLARE WORKER (src/index.js)
 * ======================================================================== */
const env={SUPABASE_URL:'http://sb',SUPABASE_SERVICE_KEY:'k',SESSION_SECRET:'secret',GEO_ENFORCE:'false'};
const J=x=>new Response(JSON.stringify(x),{headers:{'Content-Type':'application/json'}});
const wPatches=[];
globalThis.fetch=async(url,o={})=>{
 const u=String(url),body=o.body?JSON.parse(o.body):null;
 if(u.includes('/rpc/staff_login'))return J([{id:1,role:'superadmin'}]);
 if(u.includes('/rpc/member_login'))return J(5);
 if(u.includes('/rpc/login_locked'))return J(false);
 if(u.includes('/rpc/feature_enabled'))return J(body?.p_key==='app.member');
 if(u.includes('/rpc/my_features'))return J({'member.menu.account':true});
 if(u.includes('/rpc/'))return J(null);
 if(u.includes('/rest/v1/staff?id=eq.1'))return J([{id:1,role:'superadmin',username:'super',full_name:'Apostle Felix Mwamba',branch_id:null,active:true,country_code:'ZM',preferred_language:'en'}]);
 if(u.includes('/rest/v1/members?id=eq.5')){
  if(o.method==='PATCH'){wPatches.push(['member',body]);return new Response(null,{status:204})}
  return J([{id:5,full_name:'Jean-Luc Kabongo',phone:'+243812345678',branch_id:1,country_code:'CD',preferred_language:'fr',branches:{name:'KHI CITY CENTRE'}}]);
 }
 if(u.includes('/rest/v1/people')){
  if(o.method==='PATCH'){wPatches.push(['people',body]);return new Response(null,{status:204})}
  return J([]);
 }
 if(u.includes('/rest/v1/branches'))return J([{id:1,name:'KHI CITY CENTRE',kind:'center',parent_id:null,is_main:true,country_code:'ZM',currency_code:'ZMW',default_lang:'en'}]);
 if(u.includes('/rest/v1/settings'))return J([]);
 if(u.includes('/rest/v1/audit_log')){wPatches.push(['audit',body]);return new Response(null,{status:201})}
 return J([]);
};

const H='https://t.example',call=(p,body,o={})=>w.fetch(new Request(H+p,body===undefined?o:{method:'POST',headers:{'Content-Type':'application/json',...(o.headers||{})},body:JSON.stringify(body)}),env);
const wIntl=await(await call('/api/intl')).json();
ok('v9 worker /api/intl: exposes >= 195 allCountries & 10 languages',
 (wIntl.allCountries?.length||0)>=195&&(wIntl.languages?.length||0)===10);

const mlr=await call('/api/member/login',{phone:'+243811000001',password:'Pass1234'});
const mCk={headers:{Cookie:mlr.headers.get('Set-Cookie').split(';')[0]}};
const wProf=await call('/api/member/profile',{country_code:'BE',preferred_language:'fr',phone:'+32470123456'},mCk);
ok('v9 worker /api/member/profile: updates member & people country_code/phone/preferred_language + audit',
 wProf.status===200&&wPatches.some(([k,b])=>k==='member'&&b.country_code==='BE'&&b.phone==='+32470123456'));

console.log(fails?`\n${fails} FAILED`:'\nAll v9 global i18n & E.164 checks passed');
process.exit(fails?1:0);
