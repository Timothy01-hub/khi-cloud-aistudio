// End-to-end tests for v15 CITY CENTER + 200 NIPA Campus Members, Directory Filters/Pagination & Live Leaflet/GPS Directions
import {JSDOM} from 'jsdom';
import {execFileSync} from 'child_process';
import fs from 'fs';
import {build} from 'esbuild';
import w from '../src/index.js';

execFileSync('node',['scripts/build-preview.mjs','test/.out/preview.html'],{stdio:'ignore'});
const html=fs.readFileSync('test/.out/preview.html','utf8');
await build({entryPoints:['web/src/mockapi.js'],bundle:true,format:'esm',platform:'node',outfile:'test/.out/mock-v15.mjs',logLevel:'silent'});
const {api}=await import('./.out/mock-v15.mjs');

let fails=0;
const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)fails++};
const staffLogin=async(username,app,password='demo1234')=>{
 const r=await api('/api/staff/login',{username,password,app});
 if(r?.otp_required)return api('/api/staff/otp',{challenge:r.challenge,code:r.demo_code});
 return r;
};

/* ========================================================================
 * PART 1: MOCK API — CITY CENTER + NIPA-MAIN & NIPA-BURMA (100+100) + RESET
 * ======================================================================== */
await staffLogin('super','superadmin');
const units=await api('/api/admin/fellowships');
const cityCenter=units.find(u=>u.id===1);
const nipaMain=units.find(u=>u.id===2);
const nipaBurma=units.find(u=>u.id===3);

ok('v15 mock: seeds CITY CENTER (parent Centre) + NIPA-MAIN & NIPA- BURMA child fellowships in Zambia',
 units.length===3&&
 cityCenter?.name==='CITY CENTER'&&cityCenter?.kind==='center'&&cityCenter?.is_main===true&&cityCenter?.parent_id===null&&
 nipaMain?.name==='NIPA-MAIN CAMPUS FELLOWSHIP'&&nipaMain?.kind==='fellowship'&&nipaMain?.parent_id===1&&
 Math.abs(nipaMain.lat-(-15.4148))<0.001&&Math.abs(nipaMain.lng-28.2886)<0.001&&
 nipaBurma?.name==='NIPA- BURMA CAMPUS FELLOWSHIP'&&nipaBurma?.kind==='fellowship'&&nipaBurma?.parent_id===1&&
 Math.abs(nipaBurma.lat-(-15.4265))<0.001&&Math.abs(nipaBurma.lng-28.2994)<0.001);

const membersRes=await api('/api/admin/members');
const deptRes=await api('/api/admin/departments');
const allMembers=membersRes.rows||[];
const mainMembers=allMembers.filter(m=>m.branch_id===2);
const burmaMembers=allMembers.filter(m=>m.branch_id===3);
const mainInDept=mainMembers.filter(m=>(m.department_ids||[]).length>0);
const mainMere=mainMembers.filter(m=>(m.department_ids||[]).length===0);
const burmaInDept=burmaMembers.filter(m=>(m.department_ids||[]).length>0);
const burmaMere=burmaMembers.filter(m=>(m.department_ids||[]).length===0);
const mainDepts=deptRes.departments.filter(d=>d.branch_id===2);
const burmaDepts=deptRes.departments.filter(d=>d.branch_id===3);

ok('v15 mock: seeds 100 NIPA-MAIN members (60 in 7 departments + 40 mere) and 100 NIPA-BURMA members (60 in 7 departments + 40 mere)',
 deptRes.departments.length===21&&
 mainDepts.length===7&&burmaDepts.length===7&&
 mainMembers.length===100&&mainInDept.length===60&&mainMere.length===40&&
 burmaMembers.length===100&&burmaInDept.length===60&&burmaMere.length===40);

const contentRes=await api('/api/admin/content');
ok('v15 mock: seeded Lusaka events & programs carry valid Zambia coordinates',
 contentRes.events.length>=5&&
 contentRes.events.every(e=>e.lat!=null&&e.lng!=null)&&
 contentRes.programs.some(p=>p.lat!=null&&p.lng!=null));

// Test demo reset restores exact hierarchy & counts cleanly
await api('/api/admin/fellowships',{a:'add',name:'Temp Check Fellowship',kind:'fellowship',parent:1});
ok('v15 mock: temporary mutation changes unit count before reset',(await api('/api/admin/fellowships')).length===4);
await api('/api/demo/reset',{});
await staffLogin('super','superadmin');
const afterResetUnits=await api('/api/admin/fellowships');
const afterResetMembers=await api('/api/admin/members');
ok('v15 mock: /api/demo/reset restores CITY CENTER + 2 NIPA fellowships and exact 100+100 member counts',
 afterResetUnits.length===3&&
 afterResetMembers.rows.filter(m=>m.branch_id===2).length===100&&
 afterResetMembers.rows.filter(m=>m.branch_id===3).length===100);

/* ========================================================================
 * PART 2: JSDOM UI — FILTERS, 25/PAGE PAGINATION, GEOPICKER & GEODIRECTIONS
 * ======================================================================== */
function boot(hash,{gpsMode='cairo'}={}){
 let alertCalls=0,openCalls=0;
 const dom=new JSDOM(html,{
  runScripts:'dangerously',
  url:'https://preview.test/#'+hash,
  pretendToBeVisual:true,
  beforeParse(win){
   win.alert=()=>{alertCalls++};
   win.open=()=>{openCalls++;return null};
   win.confirm=()=>true;
   win.prompt=()=>'test';
   win.matchMedia=()=>({matches:false,addListener(){},removeListener(){}});
   const geoImpl={
    getCurrentPosition(success,error){
     if(gpsMode==='cairo'){
      setTimeout(()=>success({coords:{latitude:-15.4182,longitude:28.2821,accuracy:12}}),10);
     }else{
      setTimeout(()=>error({code:1,message:'User denied Geolocation'}),10);
     }
    }
   };
   Object.defineProperty(win.navigator,'geolocation',{configurable:true,value:geoImpl});
  }
 });
 const w=dom.window,d=w.document;
 const t=()=>d.getElementById('root')?.textContent||'';
 const q=s=>d.querySelector(s);
 const qa=s=>[...d.querySelectorAll(s)];
 const until=async(f,ms=8000)=>{const s=Date.now();while(Date.now()-s<ms){try{if(f())return true}catch{}await new Promise(r=>setTimeout(r,15))}return false};
 const set=(el,v)=>{const P=el.tagName==='SELECT'?w.HTMLSelectElement:el.tagName==='TEXTAREA'?w.HTMLTextAreaElement:w.HTMLInputElement;Object.getOwnPropertyDescriptor(P.prototype,'value').set.call(el,v);el.dispatchEvent(new w.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))};
 const field=(ph,scope=d)=>[...scope.querySelectorAll('input')].find(i=>(i.placeholder||'').includes(ph));
 const fill=(ph,v,scope)=>set(field(ph,scope),v);
 const click=el=>el.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}));
 const btn=(txt,scope=d)=>[...scope.querySelectorAll('button,a')].find(e=>e.textContent.trim()===txt);
 const form=(txt,scope=d)=>[...scope.querySelectorAll('form')].find(f=>f.textContent.includes(txt));
 const submit=f=>f.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 const noAlertsOpens=()=>alertCalls===0&&openCalls===0;
 return{dom,w,d,t,q,qa,until,set,fill,field,click,btn,form,submit,noAlertsOpens};
}

// A. Super Admin UI: Members / Attendance Directory / Leaders / Departments Pagination + Filters + GeoPicker
const sa=boot('/superadmin/',{gpsMode:'denied'});
await sa.until(()=>sa.t().includes('Super Admin Sign in'));
sa.fill('Username','super');sa.fill('Password','demo1234');sa.submit(sa.q('form'));
await sa.until(()=>sa.t().includes('Demo verification code:'));
sa.fill('6-digit verification code',sa.t().match(/Demo verification code:\s*(\d{6})/)[1]);sa.submit(sa.form('Verification'));
await sa.until(()=>sa.t().includes('CHURCH-WIDE TOTAL'));

// Members tab pagination & filters
sa.click(sa.btn('Members'));
await sa.until(()=>sa.t().includes('Showing 1–25 of 205'));
ok('v15 UI Members: renders 25-per-page pagination on initial load (Showing 1–25 of 205)',
 sa.t().includes('Showing 1–25 of 205')&&sa.t().includes('Page 1 of 9'));
sa.click(sa.btn('Next →'));
await sa.until(()=>sa.t().includes('Showing 26–50 of 205'));
ok('v15 UI Members: Next → button advances cleanly to Page 2 (26–50)',
 sa.t().includes('Showing 26–50 of 205'));

sa.set(sa.q('select[aria-label="Fellowship filter"]'),'2');
await sa.until(()=>sa.t().includes('of 100'));
sa.set(sa.q('select[aria-label="Department filter"]'),'IN_DEPT');
await sa.until(()=>sa.t().includes('of 60'));
const nipaInDeptTxt=sa.t();
sa.set(sa.q('select[aria-label="Department filter"]'),'MERE');
await sa.until(()=>sa.t().includes('of 40'));
const nipaMereTxt=sa.t();
ok('v15 UI Members: NIPA-MAIN filters cleanly to 100 total, 60 In Departments, 40 General / Mere Members',
 nipaInDeptTxt.includes('of 60')&&nipaMereTxt.includes('of 40'));

// Attendance -> People Directory filters & pagination
sa.click(sa.btn('Attendance'));
await sa.until(()=>sa.t().includes('People directory'));
await sa.until(()=>sa.t().includes('Showing 1–25 of'));
const dirTotalMatch=sa.t().match(/Showing 1–25 of (\d+)/);
const dirTotalCount=dirTotalMatch?Number(dirTotalMatch[1]):0;
sa.set(sa.q('select[aria-label="Directory department filter"]'),'MERE');
await sa.until(()=>{const m=sa.t().match(/of (\d+)/);return m&&Number(m[1])<dirTotalCount});
const dirMereMatch=sa.t().match(/of (\d+)/);
const dirMereCount=dirMereMatch?Number(dirMereMatch[1]):0;
ok('v15 UI Attendance Directory: paginates 25/page and filters to General / Mere Members cleanly',
 dirTotalCount>=205&&dirMereCount>=80&&dirMereCount<dirTotalCount);

// Leaders filters & pagination
sa.click(sa.btn('Leaders'));
await sa.until(()=>sa.t().includes('Search anyone by name or phone'));
await sa.until(()=>sa.t().includes('Showing 1–25 of'));
sa.set(sa.q('select[aria-label="Fellowship filter"]'),'3');
await sa.until(()=>sa.t().includes('of 100'));
sa.set(sa.q('select[aria-label="Leaders department filter"]'),'MERE');
await sa.until(()=>sa.t().includes('of 40'));
ok('v15 UI Leaders: filters to NIPA-BURMA (100) and General / Mere Members (40) with 25/page pagination',
 sa.t().includes('of 40'));

// Departments team member picker pagination
sa.click(sa.btn('Departments'));
await sa.until(()=>sa.t().includes('Department Members')&&sa.t().includes('Showing 1–25 of'));
const deptForm=sa.form('Department Members');
const pickerHasPage1=deptForm?.textContent.includes('Showing 1–25 of');
if(pickerHasPage1)sa.click(sa.btn('Next →',deptForm));
await sa.until(()=>sa.form('Department Members')?.textContent.includes('Showing 26–50 of'));
ok('v15 UI Departments: team member picker paginates large congregation at 25/page',
 pickerHasPage1&&sa.form('Department Members')?.textContent.includes('Showing 26–50 of'));

// Events tab GeoPicker Lusaka presets & GPS denial handling without window.alert
sa.click(sa.btn('Events'));
await sa.until(()=>sa.t().includes('Pin the venue on the map'));
sa.click(sa.btn('📍 NIPA-MAIN CAMPUS FELLOWSHIP'));
await sa.until(()=>sa.field('Latitude')?.value==='-15.414800');
const latPinned=sa.field('Latitude')?.value;
const lngPinned=sa.field('Longitude')?.value;
sa.click(sa.btn('📡 Use My Current Location'));
await sa.until(()=>sa.t().includes('Location permission was denied'));
ok('v15 UI Admin Events GeoPicker: Lusaka preset sets -15.414800, 28.288600 & GPS rejection handles cleanly without alert()',
 latPinned==='-15.414800'&&lngPinned==='28.288600'&&sa.t().includes('Location permission was denied')&&sa.noAlertsOpens());

// B. Member UI GeoDirections with Live GPS (mocked Cairo Road Lusaka)
const memGps=boot('/member/',{gpsMode:'cairo'});
await memGps.until(()=>memGps.t().includes('Sign in'));
memGps.fill('Phone number','0971234567');memGps.fill('Password','demo1234');memGps.submit(memGps.q('form'));
await memGps.until(()=>memGps.t().includes('Sunday Revival Service'));
const dirBtn=memGps.qa('button').find(b=>b.textContent.includes('Get directions from my location'));
memGps.click(dirBtn);
await memGps.until(()=>memGps.t().includes('Your Live GPS Location')&&memGps.t().includes('Compass Heading'));
const gmLink=memGps.qa('a').find(a=>a.href.includes('google.com/maps/dir/'));
ok('v15 UI Member GeoDirections (Live GPS): renders Distance, Drive/Walk ETA, Compass Heading & safe target="_blank" Google Maps link',
 memGps.t().includes('Your Live GPS Location')&&
 /\d+(\.\d+)?\s*km/.test(memGps.t())&&
 /~\d+\s*min/.test(memGps.t())&&
 gmLink?.target==='_blank'&&
 (gmLink?.rel||'').includes('noopener')&&
 gmLink?.href.includes('origin=-15.418200,28.282100')&&
 gmLink?.href.includes('destination=-15.416700,28.283300')&&
 memGps.noAlertsOpens());

// Member Pledges tab also renders interactive GeoDirections for pinned Church Building Project
memGps.click(memGps.btn('Pledges'));
await memGps.until(()=>memGps.t().includes('Church Building Project'));
const progDirBtn=memGps.qa('button').find(b=>b.textContent.includes('Get directions from my location'));
memGps.click(progDirBtn);
await memGps.until(()=>memGps.t().includes('Route guidance:'));
ok('v15 UI Member Pledges GeoDirections: renders live route guidance for pinned pledge program',
 memGps.t().includes('Route guidance:')&&memGps.noAlertsOpens());

// C. Member UI GeoDirections with Denied GPS -> Landmark Fallback & Manual Coordinates
const memFallback=boot('/member/',{gpsMode:'denied'});
await memFallback.until(()=>memFallback.t().includes('Sign in'));
memFallback.fill('Phone number','0971234567');memFallback.fill('Password','demo1234');memFallback.submit(memFallback.q('form'));
await memFallback.until(()=>memFallback.t().includes('Sunday Revival Service'));
memFallback.click(memFallback.qa('button').find(b=>b.textContent.includes('Get directions from my location')));
await memFallback.until(()=>memFallback.t().includes('Start from Lusaka landmark:'));
memFallback.click(memFallback.btn('EastPark Mall, Lusaka'));
await memFallback.until(()=>memFallback.t().includes('EastPark Mall, Lusaka')&&/\d+(\.\d+)?\s*km/.test(memFallback.t()));
const eastParkKm=memFallback.t().includes('FromEastPark Mall, Lusaka')||memFallback.t().includes('EastPark Mall, Lusaka');
const manualForm=memFallback.qa('form').find(f=>f.textContent.includes('Set Origin'));
memFallback.set(memFallback.q('input[aria-label="Origin Latitude"]'),'-15.4300');
memFallback.set(memFallback.q('input[aria-label="Origin Longitude"]'),'28.3000');
memFallback.submit(manualForm);
await memFallback.until(()=>memFallback.t().includes('Custom Point (-15.4300, 28.3000)'));
ok('v15 UI Member GeoDirections (Fallback & Manual): Lusaka landmark chips & manual lat/lng compute route cleanly without window.open/alert',
 eastParkKm&&memFallback.t().includes('Custom Point (-15.4300, 28.3000)')&&memFallback.noAlertsOpens());

/* ========================================================================
 * PART 3: WORKER PARITY CHECK — LARGE MEMBER LIMIT + DEPT METADATA ENRICHMENT
 * ======================================================================== */
const seenUrls=[];
function mkWorkerEnv(){
 const stubRows={
  branches:[
   {id:1,name:'CITY CENTER',kind:'center',parent_id:null,is_main:true,country_code:'ZM',currency_code:'ZMW',default_lang:'en',momo_number:'+260971000001'},
   {id:2,name:'NIPA-MAIN CAMPUS FELLOWSHIP',kind:'fellowship',parent_id:1,country_code:'ZM',currency_code:'ZMW',default_lang:'en',momo_number:'+260971000002'}
  ],
  people:[
   {id:1,branch_id:2,full_name:'Mary Tembo',phone:'+260951234567',kind:'member',member_id:3,address:'NIPA Main Campus'},
   {id:2,branch_id:2,full_name:'Mwamba Chanda',phone:'+260975000058',kind:'member',member_id:15,address:'NIPA Hostels'}
  ],
  members:[
   {id:3,branch_id:2,full_name:'Mary Tembo',phone:'+260951234567',country_code:'ZM',preferred_language:'en',pledges:[]},
   {id:15,branch_id:2,full_name:'Mwamba Chanda',phone:'+260975000058',country_code:'ZM',preferred_language:'en',pledges:[]}
  ],
  church_departments:[
   {id:9,branch_id:2,name:'Child Ministries',head_person_id:1,assistant_person_id:null,member_ids:[1]}
  ],
  staff:[{id:1,username:'super',role:'superadmin',branch_id:null,full_name:'Apostle Felix Mwamba',email:'super@khi.local',privileges:['*'],active:true}],
  services:[],attendance:[],pledges:[],pledge_payments:[],settings:[]
 };
 globalThis.fetch=async(url,opts={})=>{
  const u=String(url);seenUrls.push(u);
  const body=opts.body?JSON.parse(opts.body):null;
  const table=u.split('/rest/v1/')[1]?.split('?')[0];
  if(u.includes('/rpc/login_locked'))return new Response(JSON.stringify(false),{status:200});
  if(u.includes('/rpc/staff_login'))return new Response(JSON.stringify([{id:1,role:'superadmin'}]),{status:200});
  if(u.includes('/rpc/feature_enabled'))return new Response(JSON.stringify(body?.p_key==='feature.login_otp'?false:true),{status:200});
  if(u.includes('/rpc/feature_flag_explicit'))return new Response(JSON.stringify(true),{status:200});
  if(u.includes('/rpc/my_features'))return new Response(JSON.stringify({'app.superadmin':true,'admin.menu.members':true,'admin.menu.leaders':true,'admin.menu.attendance':true,'feature.departments':true}),{status:200});
  if((opts.method||'GET')==='GET'){
   return new Response(JSON.stringify(stubRows[table]||[]),{status:200});
  }
  return new Response(JSON.stringify([]),{status:200});
 };
 return{
  SUPABASE_URL:'https://demo.supabase.co',
  SUPABASE_SERVICE_KEY:'service-role-key',
  SESSION_SECRET:'0123456789abcdef0123456789abcdef',
  GEO_ENFORCE:'false',
  ASSETS:{fetch:async()=>new Response('ok',{status:200})}
 };
}
const origFetch=globalThis.fetch;
try{
 const env=mkWorkerEnv();
 const loginRes=await w.fetch(new Request('https://app.test/api/staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'super',password:'demo1234',app:'superadmin'})}),env);
 const ck=loginRes.headers.get('Set-Cookie').split(';')[0];
 const headers={'cookie':ck};

 const mRes=await w.fetch(new Request('https://app.test/api/admin/members',{headers}),env);
 const mJson=await mRes.json();
 const lRes=await w.fetch(new Request('https://app.test/api/admin/leaders',{headers}),env);
 const lJson=await lRes.json();
 const aRes=await w.fetch(new Request('https://app.test/api/admin/attendance',{headers}),env);
 const aJson=await aRes.json();

 const maryM=(mJson.rows||[]).find(x=>x.id===3),mereM=(mJson.rows||[]).find(x=>x.id===15);
 const maryL=(lJson.people||[]).find(x=>x.id===1),mereL=(lJson.people||[]).find(x=>x.id===2);
 const maryA=(aJson.people||[]).find(x=>x.id===1);

 ok('v15 Worker parity: /api/admin/members, /leaders & /attendance fetch with limit=1000 and enrich department_ids/department_names',
  mRes.status===200&&lRes.status===200&&aRes.status===200&&
  seenUrls.some(u=>u.includes('/rest/v1/members?')&&u.includes('limit=1000'))&&
  seenUrls.some(u=>u.includes('/rest/v1/people?')&&u.includes('limit=1000'))&&
  maryM?.department_names?.includes('Child Ministries')&&mereM?.department_ids?.length===0&&
  maryL?.department_names?.includes('Child Ministries')&&mereL?.department_ids?.length===0&&
  maryA?.department_names?.includes('Child Ministries'));
}finally{
 globalThis.fetch=origFetch;
}

try{sa.dom.window.close();memGps.dom.window.close();memFallback.dom.window.close()}catch{}
if(fails){console.error(`${fails} check(s) failed`);process.exit(1)}
console.log('All v15 CITY CENTER / NIPA seed & GPS directions checks passed');
process.exit(0);
