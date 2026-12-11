// Runs the Worker API against a stand-in for Supabase. Usage: npm test
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn,spawnSync} from 'node:child_process';
import {PassThrough} from 'node:stream';
import w from '../src/index.js';
import {serveStatic} from '../server.js';
import {api as mockApi} from '../web/src/mockapi.js';
const env={SUPABASE_URL:'http://sb',SUPABASE_SERVICE_KEY:'k',SESSION_SECRET:'secret',GEO_ENFORCE:'false'};
const J=x=>new Response(JSON.stringify(x),{headers:{'Content-Type':'application/json'}});
globalThis.fetch=async(url,o)=>{const u=String(url);
 if(u.includes('/rpc/member_register')){globalThis.lastReg=JSON.parse(o.body);return J(7)}if(u.includes('/rpc/login_locked'))return J(false);if(u.includes('/rpc/member_login'))return J(7);
 if(u.includes('/rpc/make_pledge'))return J(150);if(u.includes('/rpc/member_set_password'))return J(true);if(u.includes('/rpc/'))return J(null);
 if(u.includes('/rest/v1/branches'))return J([{id:1,name:'KHI CITY CENTRE'}]);
 if(u.includes('/rest/v1/members'))return J([{id:7,full_name:'Grace Phiri',phone:'0971234567',branch_id:1,must_change:false,branches:{name:'KHI CITY CENTRE'}}]);
 if(u.includes('/rest/v1/events'))return J([{id:1,title:'Revival Night',event_date:'2099-01-01',location:'Main hall',description:'Join us',banner:null,lat:-15.4167,lng:28.2833}]);
 if(u.includes('/rest/v1/programs'))return J([{id:2,title:'Building Project',description:'Roof',deadline:null,location:null,banner:null,lat:null,lng:null}]);
 if(u.includes('/rest/v1/pledges'))return J([{id:5,amount:500,programs:{title:'Building Project'},pledge_payments:[{amount:200}]}]);
 if(u.includes('/rest/v1/notifications'))return J([{id:1,message:'Payment received',is_read:false,created_at:'2026-11-02T10:00:00Z'}]);
 if(u.includes('/rest/v1/services'))return J([{id:3,service_type:'Sunday Service'}]);
 if(u.includes('/rest/v1/people'))return J([{id:9}]);
 return J([])};
let fails=0;const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)fails++};
const H='https://t.example',call=(p,body,o={})=>w.fetch(new Request(H+p,body===undefined?o:{method:'POST',headers:{'Content-Type':'application/json',...(o.headers||{})},body:JSON.stringify(body)}),env);
let r=await call('/api/branches');ok('branches list',(await r.json())[0].name==='KHI CITY CENTRE');
r=await call('/api/member/register',{name:'Grace',phone:'+260971234567',address:'Lusaka',branch:'1',password:'secret1',password2:'secret1',birth:'1990-05-17',agree:true});ok('register ok',r.status===200);
r=await call('/api/member/register',{name:'Grace',phone:'097',address:'x',branch:'1',password:'secret1',password2:'secret1',birth:'1990-05-17',agree:true});ok('register rejects short phone',r.status===400&&(await r.json()).error.includes('valid phone'));
r=await call('/api/member/register',{name:'Grace',phone:'0971234567',address:'x',branch:'1',password:'secret1',password2:'secret1',birth:'1990-05-17'});ok('register needs privacy consent',r.status===400);
const reg=x=>call('/api/member/register',{name:'Grace',phone:'0971234567',address:'x',branch:'1',password:'secret1',password2:'secret1',agree:true,...x});
r=await reg({});ok('register needs date of birth',r.status===400&&(await r.json()).error.includes('date of birth'));
r=await reg({birth:'2999-01-01'});ok('future birth date rejected',r.status===400);
r=await reg({birth:'2020-02-31'});ok('impossible date rejected',r.status===400);
r=await reg({birth:'1990-05-17',marriage:'1985-01-01'});ok('marriage before birth rejected',r.status===400);
r=await reg({birth:'1990-05-17',marriage:'2015-12-12'});ok('birth + marriage dates saved',r.status===200&&lastReg.p_birth==='1990-05-17'&&lastReg.p_marriage==='2015-12-12');
r=await reg({birth:'1990-05-17'});ok('marriage is optional',r.status===200&&lastReg.p_marriage===null);
r=await reg({birth:'1990-05-17',department:'Hackers'});ok('unknown department rejected',r.status===400);
r=await reg({birth:'1990-05-17',department:'Media'});ok('department saved',r.status===200&&lastReg.p_department==='Media');
ok('department list served',(await(await call('/api/departments')).json()).includes('Ushering'));
r=await call('/api/member/login',{phone:'0971234567',password:'secret1'});ok('login sets cookie',r.status===200&&r.headers.get('Set-Cookie').startsWith('khm='));
const ck=r.headers.get('Set-Cookie').split(';')[0],h={headers:{Cookie:ck}};
r=await call('/api/member/home');ok('home without login -> 401',r.status===401);
r=await call('/api/member/home',undefined,{headers:{Cookie:'khm=7.99999999999999.forged'}});ok('forged cookie rejected',r.status===401);
let d=await(await call('/api/member/home',undefined,h)).json();ok('home data',d.events[0].title==='Revival Night'&&d.pledges[0].paid===200&&d.services[0].type==='Sunday Service'&&d.unread===1&&d.me.name==='Grace Phiri');
d=await(await call('/api/member/alerts',undefined,h)).json();ok('alerts',d.items[0].message==='Payment received');
d=await(await call('/api/member/pledge',{program:'2',amount:'150'},h)).json();ok('pledge top-up message',d.message.includes('is now K 150.00'));
r=await call('/api/member/pledge',{program:'2',amount:'0'},h);ok('pledge rejects bad amount',r.status===400);
d=await(await call('/api/member/checkin',{id:3},h)).json();ok('check-in',d.message.includes('checked in'));
d=await(await call('/api/member/password',{old:'a',new:'secret2',new2:'secret2'},h)).json();ok('password change',d.message==='Password changed.');
r=await call('/api/member/password',{old:'a',new:'x',new2:'x'},h);ok('password rule',r.status===400);
d=await(await call('/api/member/count',undefined,h)).json();ok('unread count',d.unread===1);
r=await call('/api/member/pledge',{program:'2',amount:'5'},{headers:{Cookie:ck,Origin:'https://evil.example'}});ok('cross-site POST blocked',r.status===403);
r=await call('/api/member/logout',{});ok('logout clears cookie',r.headers.get('Set-Cookie').includes('Max-Age=0'));
r=await w.fetch(new Request(H+'/api/branches'),{...env,GEO_ENFORCE:'true'});ok('geo guard skips local/no-IP',r.status===200);

// Hardening checks (Tasks 1 & 2)
r=await call('/api/member/login',{phone:'0971234567',password:'secret1'},{headers:{Origin:'null'}});ok('Origin: null blocked with 403',r.status===403&&(await r.json()).error==='Bad origin');
r=await call('/api/member/login',{phone:'0971234567',password:'secret1'},{headers:{Origin:'not a url'}});ok('malformed Origin blocked with 403',r.status===403&&(await r.json()).error==='Bad origin');
r=await w.fetch(new Request(H+'/api/member/login',{method:'POST',headers:{'Content-Type':'application/json','Content-Length':String(6*1024*1024+1)},body:'{}'}),env);ok('oversized Content-Length > 6MB rejected with 413',r.status===413);

// Upstream sb() errors must not leak; deliberate public:true errors must pass through; /api/dev/data & explicit flag RPC
const prevFetch=globalThis.fetch;
let attFail=false,flagExpVal=false;
const seenSbCalls=[];
const hEnv={...env,SUPABASE_JWT_SECRET:'jwt-sec'};
globalThis.fetch=async(url,o={})=>{
 const u=String(url),body=o.body?JSON.parse(o.body):null;
 seenSbCalls.push({url:u,headers:o.headers||{},body});
 if(u.includes('/rpc/feature_flag_explicit'))return J(flagExpVal);
 if(u.includes('/rpc/feature_enabled'))return J(body?.p_key==='feature.login_otp'?false:true);
 if(u.includes('/rpc/my_features'))return J({'admin.menu.assets':true});
 if(u.includes('/rpc/dev_login'))return J(1);
 if(u.includes('/rpc/staff_login'))return J([{id:2,role:'admin'}]);
 if(u.includes('/rpc/login_locked'))return J(false);
 if(u.includes('/rest/v1/dev_accounts'))return J([{id:1,username:'timothy',full_name:'Timothy',active:true}]);
 if(u.includes('/rest/v1/staff?id=eq.2'))return J([{id:2,role:'admin',branch_id:1,username:'adm',full_name:'Admin',privileges:['assets'],active:true}]);
 if(u.includes('/rest/v1/branches'))return J([{id:1,name:'KHI CITY CENTRE',kind:'center',is_main:true}]);
 if(u.includes('/rest/v1/settings?key=eq.features'))return J([{value:{assets:true}}]);
 if(u.includes('/rest/v1/attendance')&&attFail)return new Response(JSON.stringify({message:'duplicate key value violates unique constraint "pg_internal_detail"',code:'23505'}),{status:400,headers:{'Content-Type':'application/json'}});
 return prevFetch(url,o);
};
attFail=true;
r=await call('/api/member/checkin',{id:3},h);const leakBody=await r.json();
ok('unhandled sb() 400 does not leak raw database error',r.status===400&&leakBody.error==='Something went wrong. Please try again, or contact the church office.'&&!leakBody.error.includes('pg_internal_detail'));
attFail=false;

r=await w.fetch(new Request(H+'/api/staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'adm',password:'pw',app:'admin'})}),hEnv);
const admCk={headers:{Cookie:r.headers.get('Set-Cookie').split(';')[0]}};
flagExpVal=false;
r=await w.fetch(new Request(H+'/api/admin/assets',admCk),hEnv);
ok('explicitFeatFlag false enforces stub.assets OFF via RPC',r.status===403);
flagExpVal=true;
r=await w.fetch(new Request(H+'/api/admin/assets',admCk),hEnv);
ok('explicitFeatFlag true enables stub.assets via RPC',r.status===200);

r=await w.fetch(new Request(H+'/api/dev/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'timothy',password:'pw'})}),hEnv);
const devCk=r.headers.get('Set-Cookie').split(';')[0];
const devPost=body=>w.fetch(new Request(H+'/api/dev/data',{method:'POST',headers:{'Content-Type':'application/json',Cookie:devCk},body:JSON.stringify(body)}),hEnv);
ok('/api/dev/data rejects invalid JSON row with 400',(await devPost({a:'create',table:'offerings',row:'{bad'})).status===400);
ok('/api/dev/data rejects non-object row (array/primitive/null) with 400',
 (await devPost({a:'create',table:'offerings',row:'[1,2]'})).status===400&&
 (await devPost({a:'create',table:'offerings',row:'"str"'})).status===400&&
 (await devPost({a:'create',table:'offerings',row:null})).status===400);
ok('/api/dev/data rejects invalid id on update/delete with 400',
 (await devPost({a:'update',table:'offerings',id:'abc',row:{amount:10}})).status===400&&
 (await devPost({a:'update',table:'offerings',id:0,row:{amount:10}})).status===400&&
 (await devPost({a:'delete',table:'offerings',id:-1})).status===400&&
 (await devPost({a:'delete',table:'offerings',id:'1.5'})).status===400);
ok('/api/dev/data allows valid positive integer delete without row',(await devPost({a:'delete',table:'offerings',id:42})).status===200);

seenSbCalls.length=0;
const sbSecretEnv={...hEnv,SUPABASE_SERVICE_KEY:'sb_secret_test_123',SUPABASE_ANON_KEY:'sb_publishable_test_456'};
await w.fetch(new Request(H+'/api/dev/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'  Timothy ',password:'pw'})}),sbSecretEnv);
const devRpcCall=seenSbCalls.find(c=>c.url.includes('/rpc/dev_login'));
const devAuditCall=seenSbCalls.find(c=>c.url.includes('/rest/v1/dev_audit'));
ok('sb_secret_ sends apikey ONLY (never Authorization: Bearer sb_secret_...) and normalizes username to lowercase',
 devRpcCall?.headers?.apikey==='sb_secret_test_123'&&
 devRpcCall?.headers?.Authorization===undefined&&
 devRpcCall?.body?.p_username==='timothy');
ok('devSb sends sb_publishable_ apikey + eyJ... developer JWT in Authorization header',
 devAuditCall?.headers?.apikey==='sb_publishable_test_456'&&
 String(devAuditCall?.headers?.Authorization||'').startsWith('Bearer eyJ'));

seenSbCalls.length=0;
await w.fetch(new Request(H+'/api/staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:' Adm ',password:'pw',app:'admin'})}),{...hEnv,SUPABASE_SERVICE_KEY:'eyJlegacy.jwt.key'});
const staffRpcCall=seenSbCalls.find(c=>c.url.includes('/rpc/staff_login'));
ok('legacy eyJ... key preserves Bearer Authorization and /api/staff/login normalizes username to lowercase',
 staffRpcCall?.headers?.apikey==='eyJlegacy.jwt.key'&&
 staffRpcCall?.headers?.Authorization==='Bearer eyJlegacy.jwt.key'&&
 staffRpcCall?.body?.p_username==='adm');

// Fix 2 & First-Time Setup regression checks
seenSbCalls.length=0;
const mdUrlEnv={...hEnv,SUPABASE_URL:'  [https://md.supabase.co](https://md.supabase.co)  ',SUPABASE_SERVICE_KEY:'eyJshortNon3PartToken'};
await w.fetch(new Request(H+'/api/dev/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'timothy',password:'pw'})}),mdUrlEnv);
const mdCall=seenSbCalls.find(c=>c.url.includes('/rpc/dev_login'));
ok('cleanSbUrl strips Markdown link + whitespace and rejects non-3-part JWT in Authorization header',
 mdCall?.url==='https://md.supabase.co/rest/v1/rpc/dev_login'&&mdCall?.headers?.Authorization===undefined);

let missingLockRpc=false,failLoginRpc=false,setupOk=true,mustChange=false;
const prevFetch2=globalThis.fetch;
globalThis.fetch=async(url,o={})=>{
 const u=String(url),body=o.body?JSON.parse(o.body):null;
 if(u.includes('/rpc/login_locked')&&missingLockRpc){
  return new Response(JSON.stringify({code:'PGRST202',message:'Could not find the function public.login_locked(p_ident, p_ip) in the schema cache'}),{status:404,headers:{'Content-Type':'application/json'}});
 }
 if((u.includes('/rpc/dev_login')||u.includes('/rpc/staff_login'))&&failLoginRpc){
  return new Response(JSON.stringify({code:'42883',message:'function crypt(text, text) does not exist',hint:'No function matches the given name and argument types.'}),{status:500,headers:{'Content-Type':'application/json'}});
 }
 if(u.includes('/rpc/dev_first_time_setup')){
  return J(setupOk?[{ok:true,id:1,username:'timothy',full_name:'Timothy',err:null}]:[{ok:false,id:null,username:null,full_name:null,err:'Setup already completed — please sign in with your password'}]);
 }
 if(u.includes('/rpc/staff_first_time_setup')){
  return J(setupOk?[{ok:true,id:5,username:'apostle',full_name:'Apostle Felix Mwamba',branch_id:null,err:null}]:[{ok:false,id:null,username:null,full_name:null,branch_id:null,err:'Setup already completed — please sign in with your password'}]);
 }
 if(u.includes('/rest/v1/dev_accounts')){
  if(o.m==='PATCH'&&body?.must_change_password===false){mustChange=false;return J(null)}
  return J([{id:1,username:'timothy',full_name:'Timothy',active:true,must_change_password:mustChange}]);
 }
 if(u.includes('/rest/v1/staff?id=eq.5')){
  if(o.m==='PATCH'&&body?.must_change_password===false){mustChange=false;return J(null)}
  return J([{id:5,role:'superadmin',branch_id:null,username:'apostle',full_name:'Apostle Felix Mwamba',privileges:[],active:true,must_change_password:mustChange}]);
 }
 if(u.includes('/rpc/dev_change_password')){mustChange=false;return J(null)}
 if(u.includes('/rpc/staff_set_password')){mustChange=false;return J(null)}
 return prevFetch2(url,o);
};

missingLockRpc=true;
r=await w.fetch(new Request(H+'/api/dev/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'timothy',password:'pw'})}),hEnv);
ok('login_locked RPC missing (PGRST202/404) fails open on /api/dev/login without crashing 500',r.status===200);
r=await w.fetch(new Request(H+'/api/staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'adm',password:'pw',app:'admin'})}),hEnv);
ok('login_locked RPC missing (PGRST202/404) fails open on /api/staff/login without crashing 500',r.status===200);
missingLockRpc=false;

failLoginRpc=true;
r=await w.fetch(new Request(H+'/api/dev/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'timothy',password:'pw'})}),hEnv);
const diagDev=await r.json();
ok('/api/dev/login returns diagnostic Supabase HTTP status and message on RPC failure',r.status===500&&diagDev.error.includes('HTTP 500')&&diagDev.error.includes('crypt'));
r=await w.fetch(new Request(H+'/api/staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'adm',password:'pw',app:'admin'})}),hEnv);
const diagStaff=await r.json();
ok('/api/staff/login returns diagnostic Supabase HTTP status and message on RPC failure',r.status===500&&diagStaff.error.includes('HTTP 500')&&diagStaff.error.includes('crypt'));
failLoginRpc=false;

setupOk=true;mustChange=true;
r=await w.fetch(new Request(H+'/api/dev/first-time-setup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'timothy'})}),hEnv);
const devSetCk=r.headers.get('Set-Cookie').split(';')[0];
const devSetJson=await r.json();
ok('/api/dev/first-time-setup sets khd cookie and flags must_change_password',r.status===200&&devSetCk.startsWith('khd=')&&devSetJson.must_change_password===true);
r=await w.fetch(new Request(H+'/api/dev/flags',{headers:{Cookie:devSetCk}}),hEnv);
ok('must_change_password blocks /api/dev/flags until permanent password is set',r.status===403);
r=await w.fetch(new Request(H+'/api/dev/password',{method:'POST',headers:{'Content-Type':'application/json',Cookie:devSetCk},body:JSON.stringify({password:'Short1',confirm:'Short1'})}),hEnv);
ok('/api/dev/password rejects < 10 chars',r.status===400);
r=await w.fetch(new Request(H+'/api/dev/password',{method:'POST',headers:{'Content-Type':'application/json',Cookie:devSetCk},body:JSON.stringify({password:'PermDevPass123',confirm:'PermDevPass123'})}),hEnv);
ok('/api/dev/password unlocks developer account on 10+ char matching password',r.status===200&&mustChange===false);
setupOk=false;
r=await w.fetch(new Request(H+'/api/dev/first-time-setup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'timothy'})}),hEnv);
ok('/api/dev/first-time-setup returns 403 once permanent password is set',r.status===403&&(await r.json()).error.includes('Setup already completed'));

setupOk=true;mustChange=true;
r=await w.fetch(new Request(H+'/api/staff/first-time-setup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'apostle',app:'superadmin'})}),hEnv);
const saSetCk=r.headers.get('Set-Cookie').split(';')[0];
ok('/api/staff/first-time-setup sets khs cookie for Super Admin',r.status===200&&saSetCk.startsWith('khs='));
r=await w.fetch(new Request(H+'/api/admin/overview',{headers:{Cookie:saSetCk}}),hEnv);
ok('must_change_password blocks /api/admin/overview until permanent password is set',r.status===403);
r=await w.fetch(new Request(H+'/api/admin/account',{method:'POST',headers:{'Content-Type':'application/json',Cookie:saSetCk},body:JSON.stringify({a:'own',password:'PermSuperPass123',confirm:'PermSuperPass123',first_time:true})}),hEnv);
ok('/api/admin/account own unlocks Super Admin on 10+ char matching password',r.status===200&&mustChange===false);
setupOk=false;
r=await w.fetch(new Request(H+'/api/staff/first-time-setup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'apostle',app:'superadmin'})}),hEnv);
ok('/api/staff/first-time-setup returns 403 once permanent password is set',r.status===403&&(await r.json()).error.includes('Setup already completed'));
globalThis.fetch=prevFetch2;

// Task 3 & 4 verification: web/public/_headers, serveStatic prefix traversal block, --prod fail-closed, emptyDemoStore
const hdrTxt=fs.readFileSync('web/public/_headers','utf8');
ok('_headers contains all required security headers and CSP',
 ['X-Content-Type-Options: nosniff','X-Frame-Options: DENY','Referrer-Policy:','Permissions-Policy:','Strict-Transport-Security:','Content-Security-Policy:',"frame-ancestors 'none'"].every(x=>hdrTxt.includes(x)));

const tmpBase=fs.mkdtempSync(path.join(os.tmpdir(),'khi-srv-'));
const dRoot=path.join(tmpBase,'dist'),dEvil=path.join(tmpBase,'dist-evil');
fs.mkdirSync(dRoot,{recursive:true});fs.mkdirSync(dEvil,{recursive:true});
fs.writeFileSync(path.join(dRoot,'index.html'),'<html>SPA</html>');
fs.writeFileSync(path.join(dRoot,'ok.js'),'console.log(1);');
fs.writeFileSync(path.join(dEvil,'secret.txt'),'TOP_SECRET');
const runStatic=u=>new Promise(resolve=>{
 let status=0,hdrs={},body='';
 const res={writeHead(s,h){status=s;hdrs=h||{}},end(c=''){body+=c;resolve({status,hdrs,body})}};
 const pt=new PassThrough();
 pt.on('data',c=>{body+=c});pt.on('end',()=>resolve({status,hdrs,body}));
 res.once=()=>{};res.on=()=>{};res.emit=()=>{};res.write=c=>{body+=c;return true};
 serveStatic({url:u},{writeHead(s,h){status=s;hdrs=h||{}},end(c=''){body+=c;resolve({status,hdrs,body})},once(){},on(){},emit(){},removeListener(){},write(c){body+=c;return true}},dRoot);
});
const travRes=await runStatic('/../dist-evil/secret.txt');
const legRes=await runStatic('/ok.js');
fs.rmSync(tmpBase,{recursive:true,force:true});
ok('serveStatic blocks sibling prefix directory traversal (dist-evil)',!travRes.body.includes('TOP_SECRET')&&travRes.body.includes('SPA'));
ok('serveStatic serves legitimate asset inside dist root',legRes.status===200&&legRes.body.includes('console.log(1)'));

const prodStrict=spawnSync(process.execPath,['server.js','--prod'],{env:{...process.env,REQUIRE_SUPABASE:'true',SUPABASE_URL:'',SUPABASE_SERVICE_KEY:''},encoding:'utf8'});
ok('server.js --prod exits non-zero when REQUIRE_SUPABASE=true and Supabase env is missing',prodStrict.status===1&&(prodStrict.stderr||'').includes('SUPABASE_URL'));

const prodStandalone=await new Promise(resolve=>{
 const ch=spawn(process.execPath,['server.js','--prod'],{env:{...process.env,PORT:'0',SUPABASE_URL:'',SUPABASE_SERVICE_KEY:''},stdio:['ignore','pipe','pipe']});
 let out='',err='',done=false;
 const fin=c=>{if(done)return;done=true;clearTimeout(tm);try{ch.kill('SIGTERM')}catch{}resolve({code:c,out,err})};
 const tm=setTimeout(()=>fin(-1),6000);
 ch.stdout.on('data',d=>{out+=d;if(out.includes('Server listening on'))fin(0)});
 ch.stderr.on('data',d=>{err+=d});
 ch.on('exit',c=>fin(c));
});
ok('server.js --prod boots cleanly in standalone mode when Supabase env is missing',prodStandalone.code===0&&prodStandalone.out.includes('Server listening on'));

await mockApi('/api/demo/empty',{});
const empBranches=await mockApi('/api/branches');
const empLogin=await mockApi('/api/staff/login',{username:'super',password:'demo1234',app:'superadmin'});
if(empLogin?.otp_required)await mockApi('/api/staff/otp',{challenge:empLogin.challenge,code:empLogin.demo_code});
const empOv=await mockApi('/api/admin/overview');
await mockApi('/api/demo/reset',{});
ok('/api/demo/empty clears all units and records while keeping Super Admin login',empBranches.length===0&&empOv.rows.length===0&&empOv.recent.length===0&&empOv.totals.month===0);

const portals=['member','secretary','admin','superadmin','dev'];
const pwaOk=portals.every(p=>{
 const mp=`web/public/${p}/manifest.webmanifest`;
 if(!fs.existsSync(mp)||!fs.existsSync(`web/public/${p}/sw.js`)||!fs.existsSync(`web/public/${p}/offline.html`))return false;
 const m=JSON.parse(fs.readFileSync(mp,'utf8'));
 return m.id===`/${p}/`&&m.scope===`/${p}/`&&String(m.start_url||'').startsWith(`/${p}/`)&&m.display==='standalone'&&!!m.name&&!!m.short_name;
});
const idxHtml=fs.readFileSync('web/index.html','utf8');
const mainJsx=fs.readFileSync('web/src/main.jsx','utf8');
ok('all 5 portals have isolated standalone PWA manifests, sw.js, and offline.html',pwaOk);
ok('root index/main redirect / directly to /member/ with zero Launcher or Switch app bar',
 idxHtml.includes("location.replace('/member/'")&&!mainJsx.includes('Launcher')&&!mainJsx.includes('Switch app'));

console.log(fails?`\n${fails} FAILED`:'\nAll API checks passed');process.exit(fails?1:0);
