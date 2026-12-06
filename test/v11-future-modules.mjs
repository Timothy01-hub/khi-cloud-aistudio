// End-to-end tests for v11: Future Feature Stubs Built Into Full Modules (Gated OFF by default)
// Covers: Helpers + 10-language i18n parity, Fail-closed OFF gating, Online Giving (MoMo/Card + Fees + Settlements),
// Assets v2 (Hierarchy/Custody/Transfers/Maintenance -> Expense), Backups (SHA-256/Download/Restore),
// KHI Branded SMS Sender ID, Worker security checks, and JSDOM UI rendering.
import {JSDOM} from 'jsdom';
import {execFileSync} from 'child_process';
import fs from 'fs';
import {build} from 'esbuild';
import {
 ASSET_CATEGORIES,ASSET_CONDITIONS,FUTURE_MODULES,ONLINE_PAYMENT_METHODS,
 SENDER_ID_REGISTRY,computeOnlineGivingFees,computeSha256Hex,validateAttachmentDataUrl
} from '../web/src/intl.js';
import w from '../src/index.js';

execFileSync('node',['scripts/build-preview.mjs','test/.out/preview.html'],{stdio:'ignore'});
const html=fs.readFileSync('test/.out/preview.html','utf8');
await build({entryPoints:['web/src/mockapi.js'],bundle:true,format:'esm',platform:'node',outfile:'test/.out/mock-v11.mjs',logLevel:'silent'});
await build({entryPoints:['web/src/i18n.jsx'],bundle:true,format:'esm',platform:'node',outfile:'test/.out/i18n-v11.mjs',logLevel:'silent',external:['react','react-dom']});
const {api}=await import('./.out/mock-v11.mjs');
const {BASE_EN,DICT}=await import('./.out/i18n-v11.mjs');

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

/* ========================================================================
 * PART 1: HELPERS, FEE CALCULATOR, SECURITY VALIDATORS & 10-LANG i18n
 * ======================================================================== */
const fCov=computeOnlineGivingFees(100,true);
const fAbs=computeOnlineGivingFees(100,false);
ok('v11 fee math: 3% provider + 16% VAT (on 3%) + 5% dev fee with giver-covers-fees & absorb modes',
 fCov.giftAmount===100&&fCov.providerFee===3&&fCov.vatFee===0.48&&fCov.devFee===5&&fCov.totalFees===8.48&&fCov.totalCharged===108.48&&fCov.netSettled===100&&
 fAbs.totalCharged===100&&fAbs.netSettled===91.52);

const goodPdf='data:application/pdf;base64,'+Buffer.from('%PDF-1.4 test').toString('base64');
const badSvg='data:image/svg+xml;base64,'+Buffer.from('<svg onload="alert(1)"/>').toString('base64');
ok('v11 attachment validator: allows PDF/PNG/JPEG, blocks SVG/script payloads',
 validateAttachmentDataUrl(goodPdf).ok&&!validateAttachmentDataUrl(badSvg).ok&&!validateAttachmentDataUrl('javascript:alert(1)').ok);

const h1=await computeSha256Hex('khi-v11-test');
const h2=await computeSha256Hex('khi-v11-test');
ok('v11 computeSha256Hex produces deterministic 64-hex SHA-256 digest',
 /^[0-9a-f]{64}$/.test(h1)&&h1===h2);

const baseKeys=Object.keys(BASE_EN);
const missingPerLang=Object.keys(DICT).map(code=>{
 const missing=baseKeys.filter(k=>typeof DICT[code]?.[k]!=='string'||!DICT[code][k].trim());
 return{code,missing};
}).filter(x=>x.missing.length>0);
ok('v11 i18n: zero missing translation keys across all 10 languages including all v11 keys',
 missingPerLang.length===0&&
 ['give_online_btn','flw_ref_lbl','asset_transfer_btn','backups_title','sms_sender_title'].every(k=>baseKeys.includes(k)));

/* ========================================================================
 * PART 2: DEFAULT OFF GATING (FRESH INIT + AFTER RESET DEMO DATA)
 * ======================================================================== */
await api('/api/demo/reset',{});
const pubFeats=await api('/api/features');
ok('v11 gating (default OFF): /api/features never exposes stub.* keys',
 !Object.keys(pubFeats).some(k=>k.startsWith('stub.')));

await api('/api/member/login',{phone:'0951234567',password:'demo1234'});
const memHomeOff=await api('/api/member/home');
const memGiveOff=await api('/api/member/giving');
const memOnline403=await api('/api/member/online-giving',{branch_id:2,payment_method:'mtn_momo',gift_amount:50,phone:'+260951234567'}).then(()=>false,e=>e.status===403);
ok('v11 gating (default OFF): Member modules.online_giving is false and /api/member/online-giving returns 403',
 memHomeOff.modules?.online_giving===false&&memGiveOff.modules?.online_giving===false&&memOnline403);

await staffLogin('super','superadmin');
const supMeOff=await api('/api/admin/me');
const supOvOff=await api('/api/admin/overview');
const supRepOff=await api('/api/admin/report?kind=offerings&from=2020-01-01&to=2030-01-01');
const supAssets403=await api('/api/admin/assets').then(()=>false,e=>e.status===403);
const supOnline403=await api('/api/admin/online-giving').then(()=>false,e=>e.status===403);
const supBackups403=await api('/api/admin/backups').then(()=>false,e=>e.status===403);
const supSms403=await api('/api/admin/sms-dispatches').then(()=>false,e=>e.status===403);
ok('v11 gating (default OFF): Super Admin Assets tab hidden, settlements null, and all 4 module endpoints return 403',
 !supMeOff.tabs.includes('assets')&&supMeOff.modules.assets===false&&supMeOff.modules.online_giving===false&&
 supOvOff.modules.online_giving===false&&supRepOff.settlements===null&&
 supAssets403&&supOnline403&&supBackups403&&supSms403);

/* ========================================================================
 * PART 3: DEVELOPER CONSOLE ACTIVATION & AUDIT LOGGING
 * ======================================================================== */
await devLogin('timothy');
const flagsBefore=await api('/api/dev/flags');
ok('v11 dev console: all 4 stub.* future modules start OFF by default',
 FUTURE_MODULES.every(m=>flagsBefore.effective[m.key]===false)&&
 FUTURE_MODULES.every(m=>flagsBefore.futureModules.some(x=>x.key===m.key)));

const batchOn=await api('/api/dev/flags',{action:'enable_all_future'});
const flagsAfter=await api('/api/dev/flags');
const cAuditDev=(await api('/api/dev/data?table=audit_log')).rows;
ok('v11 dev console: "Enable All Future Features" turns ON all 4 modules and logs dev_module_toggle',
 batchOn.ok&&FUTURE_MODULES.every(m=>flagsAfter.effective[m.key]===true)&&
 cAuditDev.some(r=>r.action==='dev_module_toggle'));

// Enable feature.sms too so we observe Branded "KHI" outbound SMS on online receipt
await api('/api/dev/flags',{key:'feature.sms',unit_id:null,enabled:true});

/* ========================================================================
 * PART 4: ONLINE GIVING GATEWAY (MoMo, Card, Failure, Pledge & Settlements)
 * ======================================================================== */
await api('/api/member/login',{phone:'0951234567',password:'demo1234'});
const memHomeOn=await api('/api/member/home');
ok('v11 online giving: Member home unlocks modules.online_giving=true when enabled',
 memHomeOn.modules?.online_giving===true);

// 4.1 Simulated failure must NOT record offering or pledge payment
const failTx=await api('/api/member/online-giving',{
 branch_id:2,payment_method:'mtn_momo',gift_amount:150,category:'Offering',
 phone:'0951234567',phone_country_code:'ZM',giver_covers_fees:true,simulate:'fail'
});
const givingAfterFail=await api('/api/member/giving');
ok('v11 online giving: simulated failed payment returns status=failed without creating receipt/offering',
 failTx.ok===false&&failTx.status==='failed'&&failTx.transaction.flw_ref.startsWith('FLW-KHI-')&&
 !givingAfterFail.receipts.some(r=>r.flw_ref===failTx.transaction.flw_ref));

// 4.2 Approved MTN MoMo Pledge Payment
const activePledge=memHomeOn.pledges.find(p=>p.amount-p.paid>0);
const payAmt=100;
const momoRes=await api('/api/member/online-giving',{
 branch_id:2,payment_method:'mtn_momo',gift_amount:payAmt,pledge_id:activePledge.id,
 phone:'0951234567',phone_country_code:'ZM',giver_covers_fees:true
});
const memAfterPay=await api('/api/member/home');
const updatedPledge=memAfterPay.pledges.find(p=>p.id===activePledge.id);
const alertsAfterPay=(await api('/api/member/alerts')).items;
ok('v11 online giving: MTN MoMo pledge payment updates balance, issues FLW-KHI receipt & member notification',
 momoRes.ok===true&&momoRes.status==='succeeded'&&momoRes.receipt.flw_ref.startsWith('FLW-KHI-')&&
 momoRes.receipt.total_charged===108.48&&momoRes.receipt.net_settled===100&&
 updatedPledge.paid===activePledge.paid+payAmt&&
 alertsAfterPay.some(a=>a.message.includes(momoRes.receipt.flw_ref)));

// 4.3 International Visa Card (tokenized/masked only — never storing PAN/CVV)
const cardRes=await api('/api/member/online-giving',{
 branch_id:1,payment_method:'card',gift_amount:200,category:'Tithe',
 card_brand:'Visa',card_last4:'4242',card_expiry:'12/28',giver_covers_fees:false
});
ok('v11 online giving: International Visa stores only masked brand/last4/expiry and computes absorb fees',
 cardRes.ok===true&&cardRes.transaction.account_masked==='Visa •••• 4242 (12/28)'&&
 cardRes.transaction.total_charged===200&&cardRes.transaction.net_settled===183.04&&
 !('card_number' in cardRes.transaction)&&!('cvv' in cardRes.transaction));

// 4.4 Super Admin Overview Preview & Reports Settlements
await staffLogin('super','superadmin');
const supPrev=await api('/api/admin/online-giving',{
 branch_id:1,payment_method:'airtel_money',gift_amount:50,category:'Seed',
 phone:'0971234567',phone_country_code:'ZM',donor_name:'Apostle Preview',giver_covers_fees:true
});
const repOn=await api('/api/admin/report?kind=offerings&from=2020-01-01&to=2030-12-31');
ok('v11 online giving: Admin preview & Reports settlements compute gross, fees, devFee, and netSettled',
 supPrev.ok===true&&!!repOn.settlements&&repOn.settlements.count>=3&&
 repOn.settlements.grossGift>=350&&repOn.settlements.devFees>0&&repOn.settlements.transactions.some(t=>t.flw_ref===cardRes.transaction.flw_ref));

/* ========================================================================
 * PART 5: CHURCH ASSET & EQUIPMENT MANAGEMENT v2
 * ======================================================================== */
const astInit=await api('/api/admin/assets');
ok('v11 assets v2: seeds KHI-AST-001..003 with custodian department & person + totalValuation',
 astInit.rows.length>=3&&
 ['KHI-AST-001','KHI-AST-002','KHI-AST-003'].every(tag=>astInit.rows.some(r=>r.asset_tag===tag))&&
 astInit.rows.some(r=>!!r.custodian_department_name)&&astInit.totalValuation>0);

// Reject invalid attachment URL; accept valid PDF invoice
const badAtt=await api('/api/admin/assets',{a:'add',branch:1,name:'Bad Asset',category:ASSET_CATEGORIES[0],quantity:1,value:100,condition:'Good',photo_url:badSvg}).then(()=>false,e=>e.status===400);
const addAst=await api('/api/admin/assets',{a:'add',branch:1,asset_tag:'KHI-AST-004',name:'LED Sanctuary Projector',category:'Audio & Media',quantity:1,value:18000,condition:'Excellent',custodian_department_id:astInit.departments[0]?.id,photo_url:goodPdf});
const astAfterAdd=await api('/api/admin/assets');
const ast4=astAfterAdd.rows.find(r=>r.asset_tag==='KHI-AST-004');
ok('v11 assets v2: validates attachment MIME/dataURL and adds KHI-AST-004 with PDF invoice',
 badAtt&&addAst.ok&&!!ast4&&ast4.photo_url===goodPdf);

// Transfer branch + Update Condition (v11 + legacy) + Maintenance -> Pending Expense
const trRes=await api('/api/admin/assets',{a:'transfer',id:ast4.id,to_branch:2});
const condRes1=await api('/api/admin/assets',{a:'condition',id:ast4.id,condition:'Needs Repair'});
const condRes2=await api('/api/admin/assets',{a:'condition',id:ast4.id,condition:'Needs repair'});
const condRes3=await api('/api/admin/assets',{a:'condition',id:ast4.id,condition:ASSET_CONDITIONS[0]});
const mntRes=await api('/api/admin/assets',{a:'maintenance',id:ast4.id,maintenance_date:'2026-12-06',description:'Replaced lamp bulb',cost:650,create_expense:true});
const astFinal=await api('/api/admin/assets');
const ast4Final=astFinal.rows.find(r=>r.id===ast4.id);
const expList=await api('/api/admin/expenses');
ok('v11 assets v2: branch transfer, condition update, and maintenance log auto-posting pending Equipment expense',
 trRes.ok&&condRes1.ok&&condRes2.ok&&condRes3.ok&&mntRes.ok&&!!mntRes.expense_id&&
 ast4Final.branch_id===2&&ast4Final.maintenance_logs.length===1&&
 expList.expenses.some(e=>e.id===mntRes.expense_id&&e.category==='Equipment'&&e.status==='pending'&&e.amount===650));

/* ========================================================================
 * PART 6: AUTOMATED CLOUD BACKUPS & POINT-IN-TIME SNAPSHOTS
 * ======================================================================== */
const bkSched=await api('/api/admin/backups',{a:'schedule',frequency:'Every 12 Hours',retention_days:45});
const bkSnap=await api('/api/admin/backups',{a:'snapshot',label:'Pre-Audit Snapshot'});
const bkDl=await api('/api/admin/backups',{a:'download',id:bkSnap.snapshot.id});
ok('v11 backups: schedule update, SHA-256 snapshot creation, and JSON archive download succeed',
 bkSched.ok&&bkSched.config.frequency==='Every 12 Hours'&&
 /^[0-9a-f]{64}$/.test(bkSnap.snapshot.sha256_hash)&&
 bkDl.archive?.format==='KHI-ENCRYPTED-ARCHIVE-V1'&&bkDl.archive?.sha256_hash===bkSnap.snapshot.sha256_hash);

// Security: reject prototype pollution & tampered SHA-256, require confirm:true
const protoErr=await api('/api/admin/backups',{a:'restore',confirm:true,archive:'{"__proto__":{"polluted":true},"payload":{"branches":[]}}'}).then(()=>false,e=>e.status===400);
const tamperedArch=JSON.parse(JSON.stringify(bkDl.archive));
tamperedArch.sha256_hash='0'.repeat(64);
const hashErr=await api('/api/admin/backups',{a:'restore',confirm:true,archive:tamperedArch}).then(()=>false,e=>e.status===400);
const noConfErr=await api('/api/admin/backups',{a:'restore',id:bkSnap.snapshot.id,confirm:false}).then(()=>false,e=>e.status===400);
ok('v11 backups security: rejects prototype pollution, invalid SHA-256 checksum, and unconfirmed restore',
 protoErr&&hashErr&&noConfErr);

// Mutate state (add unit + offering), then restore from snapshot and verify state reverts + audit log recorded
await api('/api/admin/fellowships',{a:'add',name:'Temporary Ephemeral Branch',kind:'branch',parent:1});
const unitsBeforeRestore=await api('/api/admin/fellowships');
const rstRes=await api('/api/admin/backups',{a:'restore',id:bkSnap.snapshot.id,confirm:true});
const unitsAfterRestore=await api('/api/admin/fellowships');
const auditAfterRestore=await api('/api/admin/audit');
ok('v11 backups restore: reverts temporary unit mutation and logs system_backup_restored',
 unitsBeforeRestore.some(u=>u.name==='Temporary Ephemeral Branch')&&
 rstRes.ok&&!unitsAfterRestore.some(u=>u.name==='Temporary Ephemeral Branch')&&
 auditAfterRestore.rows.some(r=>r.action==='system_backup_restored'));

/* ========================================================================
 * PART 7: CUSTOM "KHI" BRANDED SMS SENDER ID & DISPATCH MONITOR
 * ======================================================================== */
const smsDisp=await api('/api/admin/sms-dispatches');
await devLogin('timothy');
const devSms=await api('/api/dev/sms');
ok('v11 branded SMS: senderId="KHI", countryRegistry covers 9 countries, and outbound logs carry sender_id="KHI"',
 smsDisp.senderIdEnabled===true&&smsDisp.senderId==='KHI'&&
 smsDisp.countryRegistry.length===SENDER_ID_REGISTRY.length&&
 smsDisp.rows.some(r=>r.sender_id==='KHI'&&r.kind==='online_receipt')&&
 devSms.senderId==='KHI');

/* ========================================================================
 * PART 8: JSDOM UI VERIFICATION (OFF STATE vs ON STATE)
 * ======================================================================== */
function boot(hash,seedFrom=null){
 const snapshot=seedFrom?Object.fromEntries(Object.keys(seedFrom.w.localStorage).map(k=>[k,seedFrom.w.localStorage.getItem(k)])):null;
 const dom=new JSDOM(html,{runScripts:'dangerously',url:'https://preview.test/#'+hash,pretendToBeVisual:true,beforeParse(win){
  if(snapshot){for(const[k,v]of Object.entries(snapshot))if(v!=null)win.localStorage.setItem(k,v)}
 }});
 const w=dom.window,d=w.document;
 w.confirm=()=>true;w.alert=()=>{};
 w.URL.createObjectURL=()=>'blob:mock';w.URL.revokeObjectURL=()=>{};
 const t=()=>d.getElementById('root').textContent,q=s=>d.querySelector(s),qa=s=>[...d.querySelectorAll(s)];
 const until=async(f,ms=8000)=>{const s=Date.now();while(Date.now()-s<ms){try{if(f())return true}catch{}await new Promise(r=>setTimeout(r,15))}return false};
 const set=(el,v)=>{const P=el.tagName==='SELECT'?w.HTMLSelectElement:el.tagName==='TEXTAREA'?w.HTMLTextAreaElement:w.HTMLInputElement;Object.getOwnPropertyDescriptor(P.prototype,'value').set.call(el,v);el.dispatchEvent(new w.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))};
 const field=(ph,sc=d)=>[...sc.querySelectorAll('input')].find(i=>(i.placeholder||'').includes(ph));
 const fill=(ph,v,sc)=>set(field(ph,sc),v);
 const click=el=>el&&el.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}));
 const btn=(txt,sc=d)=>[...sc.querySelectorAll('button,a')].find(e=>e.textContent.trim()===txt);
 const form=(txt,sc=d)=>[...sc.querySelectorAll('form')].find(f=>f.textContent.includes(txt));
 const submit=f=>f.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 return{w,d,t,q,qa,until,set,fill,field,click,btn,form,submit};
}
const finishOtp=async x=>{await x.until(()=>x.t().includes('Demo verification code:'));const code=x.t().match(/Demo verification code:\s*(\d{6})/)?.[1]||'';x.fill('6-digit verification code',code);x.submit(x.form('Verification'))};

// 8A) Toggle OFF via Reset Demo Data -> check Member UI hides Online Giving completely
await api('/api/demo/reset',{});
const memOffUi=boot('/member/');
await memOffUi.until(()=>memOffUi.t().includes('Member Sign in'));
memOffUi.fill('Phone number','0951234567');memOffUi.fill('Password','demo1234');memOffUi.submit(memOffUi.form('Member Sign in'));
await memOffUi.until(()=>memOffUi.btn('Pledges'));
memOffUi.click(memOffUi.btn('Pledges'));
await memOffUi.until(()=>memOffUi.t().includes('My pledges'));
const offPledgeClean=!memOffUi.t().includes('Give Online')&&!memOffUi.btn('Pay Online');
memOffUi.click(memOffUi.btn('Giving'));
await memOffUi.until(()=>memOffUi.t().includes('My giving receipts'));
const offGivingClean=!memOffUi.t().includes('Give Online');
ok('v11 UI (default OFF): Member Pledges and Giving tabs hide all Online Giving triggers cleanly',
 offPledgeClean&&offGivingClean);

// 8B) Developer UI turns ON all 4 future modules + verifies Future Modules panel & SMS Sender ID badge
const dvUi=boot('/dev/');
await dvUi.until(()=>dvUi.t().includes('Developer Sign in'));
dvUi.fill('Username','timothy');dvUi.fill('Password','demo1234');dvUi.submit(dvUi.form('Developer Sign in'));
await finishOtp(dvUi);
await dvUi.until(()=>dvUi.t().includes('Future Modules & Phase Rollout Controls'));
dvUi.click(dvUi.btn('Enable All Future Features (Demo Preview Mode)'));
await dvUi.until(()=>dvUi.t().includes('All 4 Future Modules enabled'));
dvUi.click(dvUi.btn('SMS'));
await dvUi.until(()=>dvUi.t().includes('SMS & Email Dispatch Log')&&dvUi.t().includes('Sender ID: KHI'));
ok('v11 UI (/dev/): Future Modules panel enables all 4 modules and SMS tab displays Sender ID: KHI & registry badges',
 dvUi.t().includes('ZM: KHI (Approved)'));

// 8C) Member UI with Online Giving ON -> open checkout, compute live fee, approve payment, see receipt
const memOnUi=boot('/member/',dvUi);
await memOnUi.until(()=>memOnUi.t().includes('Member Sign in'));
memOnUi.fill('Phone number','0951234567');memOnUi.fill('Password','demo1234');memOnUi.submit(memOnUi.form('Member Sign in'));
await memOnUi.until(()=>memOnUi.btn('Giving'));
memOnUi.click(memOnUi.btn('Giving'));
const hasOnlineCta=await memOnUi.until(()=>!!memOnUi.btn('Give Online (Mobile Money / Card)'));
memOnUi.click(memOnUi.btn('Give Online (Mobile Money / Card)'));
await memOnUi.until(()=>memOnUi.q('.modal-box')?.textContent.includes('Fee & Settlement Breakdown'));
memOnUi.fill('Amount','100',memOnUi.q('.modal-box'));
await memOnUi.until(()=>memOnUi.q('.modal-box').textContent.includes('108.48'));
memOnUi.submit(memOnUi.q('.modal-box form'));
await memOnUi.until(()=>!!memOnUi.btn('Approve Payment',memOnUi.q('.modal-box')));
memOnUi.click(memOnUi.btn('Approve Payment',memOnUi.q('.modal-box')));
ok('v11 UI (Member Online Giving ON): live fee breakdown, simulated Flutterwave approval & Receipt with FLW-KHI ref',
 hasOnlineCta&&await memOnUi.until(()=>memOnUi.q('.modal-box')?.textContent.includes('OFFICIAL GIVING RECEIPT')&&memOnUi.q('.modal-box').textContent.includes('FLW-KHI-')&&memOnUi.q('.modal-box').textContent.includes('Developer Platform')));

// 8D) Super Admin UI with all 4 modules ON -> Overview CTA, Assets v2, Reports Settlements, Profile Backups & KHI Dispatch Monitor
const saUi=boot('/superadmin/',memOnUi);
await saUi.until(()=>saUi.t().includes('Super Admin Sign in'));
saUi.fill('Username','super');saUi.fill('Password','demo1234');saUi.submit(saUi.form('Super Admin Sign in'));
await finishOtp(saUi);
await saUi.until(()=>saUi.t().includes('Churches · live'));
const saOvHasCta=saUi.t().includes('Give Online (Mobile Money / Card)');
saUi.click(saUi.btn('Assets'));
const saAssetsOk=await saUi.until(()=>saUi.t().includes('KHI-AST-001')&&saUi.t().includes('Transfer Branch')&&saUi.t().includes('Log Maintenance / Repair'));
saUi.click(saUi.btn('Reports'));
const saRepOk=await saUi.until(()=>saUi.t().includes('Digital Gateway & Settlements')&&saUi.t().includes('Dev Platform Fee (5%)'));
saUi.click(saUi.btn('Church profile'));
const saProfOk=await saUi.until(()=>saUi.t().includes('Backups & Recovery')&&saUi.t().includes('Custom "KHI" Branded SMS Sender ID & Dispatch Monitor')&&saUi.t().includes('Sender ID: KHI'));
ok('v11 UI (Super Admin ON): Overview CTA, Assets v2, Reports Settlements, and Profile Backups + SMS Dispatch Monitor render cleanly',
 saOvHasCta&&saAssetsOk&&saRepOk&&saProfOk);

/* ========================================================================
 * PART 9: CLOUDFLARE WORKER (src/index.js) SECURITY CHECK
 * ======================================================================== */
const fakeEnv={};
const wUnauthOnline=await w.fetch(new Request('https://khi.test/api/member/online-giving',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({branch_id:1,gift_amount:50})}),fakeEnv);
const wUnauthBackups=await w.fetch(new Request('https://khi.test/api/admin/backups'),fakeEnv);
const wUnauthSmsDisp=await w.fetch(new Request('https://khi.test/api/admin/sms-dispatches'),fakeEnv);
const wUnauthDevBk=await w.fetch(new Request('https://khi.test/api/dev/backups'),fakeEnv);
ok('v11 Worker security: unauthenticated requests fail closed (401 on member/admin, 404 on /api/dev/backups)',
 wUnauthOnline.status===401&&wUnauthBackups.status===401&&wUnauthSmsDisp.status===401&&wUnauthDevBk.status===404);

// Reset demo store back to clean default OFF state before exiting
await api('/api/demo/reset',{});
console.log(fails?`\n${fails} FAILED`:'\nAll v11 Future Modules tests passed');
process.exit(fails?1:0);
