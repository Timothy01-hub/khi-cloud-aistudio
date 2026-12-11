// KHI Offering System · Cloudflare Worker · JSON API for the React apps (Supabase + RLS)
import {ALL_COUNTRIES,ALL_COUNTRY_MAP,COUNTRIES,CURRENCIES,LANGUAGES,DEFAULT_INTL,SECRETARY_DELEGABLE,SECRETARY_DELEGABLE_KEYS,validateDelegatedPrivileges,effectiveSecretaryPrivileges,diffPrivileges,countryOf,currencyOf,sanitizeIntl,fmtMoney,convertAmount,toE164,validateE164,detectPhoneCountry,phoneMatches,phoneSearchVariants,intlPhone,validateMomoForCountry,formatOtpSms,formatReceiptSms,formatPledgeNote,computeDutySchedule,formatDutySms,formatEngagementNotice,formatDateDDMMYYYY,formatShortDayDate,FUTURE_MODULES,ONLINE_PAYMENT_METHODS,computeOnlineGivingFees,ASSET_CATEGORIES,ASSET_CONDITIONS,ALL_VALID_ASSET_CONDITIONS,SENDER_ID_REGISTRY,validateAttachmentDataUrl,computeSha256Hex} from '../web/src/intl.js';

const enc=new TextEncoder();
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Lusaka'});
const validCountry=(cc,fb='ZM')=>{const c=String(cc||'').trim().toUpperCase();return ALL_COUNTRY_MAP[c]?c:fb};
const validLang=(l,fb='en')=>{const x=String(l||'').trim().toLowerCase();return LANGUAGES.some(a=>a.code===x)?x:fb};
const phoneN=(s,cc='ZM')=>{
 const raw=String(s||'').trim();if(!raw)return'';
 return toE164(raw,cc)||raw.replace(/\s+/g,'');
};
const okDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const money=(n,cur='ZMW')=>fmtMoney(n,cur);
const CLEAR='khm=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0';
const CLEAR_S=CLEAR.replace('khm','khs');
const CLEAR_D=CLEAR.replace('khm','khd');
const json=(o,status=200,cookie)=>{const h=new Headers({'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});if(cookie)(Array.isArray(cookie)?cookie:[cookie]).forEach(c=>h.append('Set-Cookie',c));return new Response(JSON.stringify(o),{status,headers:h})};
const bad=(error,status=400)=>json({error},status);
const DEPTS=['Ushering','Intercessory','Media','Protocol','Hospitality','Praise Team','Evangelism','Sanctuary Keeping','Child Ministries'];
const KW={center:'Centre',branch:'Branch',fellowship:'Fellowship'};
const unitLabel=b=>{if(!b)return'';const k=KW[b.kind]||'Fellowship',n=String(b.name||''),u=n.toUpperCase(),w=k.toUpperCase();return!b.kind||u.endsWith(w)||(b.kind==='center'&&u.endsWith('CENTER'))?n:n+' '+k};
const normUnit=b=>{if(!b)return b;const cc=b.country_code||'ZM';return{...b,country_code:cc,currency_code:b.currency_code||countryOf(cc).currency,default_lang:b.default_lang||'en',label:unitLabel(b)}};
const inZambia=(a,b)=>a>=-18.08&&a<=-8.22&&b>=21.99&&b<=33.71;
const GRANT=[['accounts','Manage secretary accounts'],['members','Manage members (move, reset passwords)'],['events','Post events'],['programs','Manage pledge programs'],['attendance','View attendance'],['reports','View reports and downloads'],['void','Void and edit entries'],['audit','View the audit log'],['assets','Manage church assets (when the feature is on)'],['expenses','Log and review branch expenses'],['announcements','Post branch announcements'],['budgets','Set branch budgets'],['departments','Manage church departments & duty SMS'],['leaders','Promote or demote Leaders (within assigned branch/centre)'],['engagements','Manage engagement banns & confidential inbox'],['fellowships','Create & manage fellowships under assigned Centre']];
const BLOCK=[['units','Add or edit centres, branches and fellowships'],['admins','Create admins or change their privileges'],['features','Switch features on or off'],['profile','Edit the vision, mission and church profile']];
const EXP_CATS=['Utilities','Welfare','Maintenance','Transport','Supplies','Ministry Event','Equipment','Other'];
const kidsOf=(all,id)=>{const out=[id];for(const b of all)if(b.parent_id===id)out.push(...kidsOf(all,b.id));return out};
const randOtp=()=>{const a=new Uint32Array(1);crypto.getRandomValues(a);return String(100000+(a[0]%900000))};
const smsPhone=(s,cc='ZM')=>intlPhone(s,cc);
const maskPhone=p=>{const n=smsPhone(p)||String(p||'').trim();if(n.length<8)return n||'phone';return n.slice(0,6)+'***'+n.slice(-3)};
const maskEmail=e=>{const s=String(e||'').trim();const i=s.indexOf('@');if(i<2)return s?s[0]+'***'+(i>=0?s.slice(i):''):'church office email';return s[0]+'***'+s.slice(i-1)};
const parseEmail=e=>{const s=String(e||'').trim();if(!s)return{ok:true,val:null};if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))return{ok:false,val:null};return{ok:true,val:s}};
const parsePhone=(p,cc='ZM')=>{const s=String(p||'').trim();if(!s)return{ok:true,val:null};const chk=validateE164(s,cc);if(!chk.ok)return{ok:false,val:null,error:chk.error};return{ok:true,val:chk.e164}};
const getIntl=async dbUse=>{try{const rows=await dbUse('settings?key=eq.intl&select=key,value');const hit=(rows||[]).find(r=>r.key==='intl'||r.value?.hqCountry);return hit?sanitizeIntl(hit.value):{...DEFAULT_INTL}}catch{return{...DEFAULT_INTL}}};
const smsOn=async(env,unitId=null)=>{try{return(await rpc(env,'feature_enabled',{p_key:'feature.sms',p_unit:unitId}))===true}catch{return false}};
async function cascadeRevokeWorker(env,dbUse,adminId,allowedPrivs,byTag,forceAll=false,ip='local'){
 const secs=await dbUse(`staff?role=eq.secretary&delegated_by=eq.${+adminId}&select=id,username,full_name,privileges,delegated_by`).catch(()=>[]);
 for(const sec of (secs||[])){
  const cur=Array.isArray(sec.privileges)?sec.privileges:[];
  const next=forceAll?[]:cur.filter(k=>(allowedPrivs||[]).includes(k));
  const removed=cur.filter(k=>!next.includes(k));
  if(!removed.length&&(!forceAll||!sec.delegated_by))continue;
  await dbUse(`staff?id=eq.${sec.id}`,{m:'PATCH',b:{privileges:next,...(next.length?{}:{delegated_by:null,delegated_by_name:null,delegated_at:null})},prefer:'return=minimal'}).catch(()=>{});
  if(removed.length){
   await sb(env,'audit_log',{m:'POST',b:{actor:byTag,action:'secretary_permissions_updated',detail:`@${sec.username}: auto-revoked [${removed.join(', ')}] (delegating admin updated/removed)`,ip},prefer:'return=minimal'}).catch(()=>{});
  }
 }
}
async function sendSms(env,{to,message,kind='general',branch_id=null,by='system',dbWrite=null,channel='sms',lang='en',recipient_name=null}){
 const rawList=Array.isArray(to)?to:[to];
 const msg=String(message||'').trim().slice(0,640);
 const writeLog=dbWrite||((path,o)=>sb(env,path,o));
 const saveRows=async rows=>{if(!rows.length)return;try{await writeLog('sms_log',{m:'POST',b:rows,prefer:'return=minimal'})}catch{}};
 const senderOn=(await explicitFeatFlag(env,'stub.sms_sender_id',branch_id).catch(()=>null))===true;
 const senderId=senderOn?'KHI':(env.AT_SENDER_ID||'+260000000');
 if(channel==='email'){
  const emList=[...new Set(rawList.map(x=>String(x||'').trim()).filter(Boolean))];
  const targets=emList.length?emList:['office@khi.local'];
  await saveRows(targets.map(em=>({branch_id,kind,channel:'email',sender_id:senderId,lang:lang||'en',recipient_name,to_phone:em,message:msg,status:'Delivered',status_code:200,cost:'$0.0000',message_id:'EM_'+Date.now(),ok:true,error:null,created_by:by})));
  return{ok:true,to:targets[0],status:'Delivered',cost:'$0.0000',sender_id:senderId};
 }
 const list=[...new Set(rawList.map(smsPhone).filter(Boolean))];
 if(!list.length)return{ok:false,to:null,status:'Invalid phone number',cost:null,sender_id:senderId,error:'Invalid phone number'};
 if(!env.AT_USERNAME||!env.AT_API_KEY){
  const err='Missing AT credentials';
  await saveRows(list.map(ph=>({branch_id,kind,channel:'sms',sender_id:senderId,lang:lang||'en',recipient_name,to_phone:ph,message:msg,status:err,status_code:null,cost:null,message_id:null,ok:false,error:err,created_by:by})));
  return{ok:false,to:list[0],status:err,cost:null,sender_id:senderId,error:err}}
 try{
  const base=env.AT_SANDBOX==='true'?'https://api.sandbox.africastalking.com':'https://api.africastalking.com';
  const params=new URLSearchParams({username:env.AT_USERNAME,to:list.join(','),message:msg});
  if(senderOn||env.AT_SENDER_ID)params.set('from',senderId);
  const r=await fetch(base+'/version1/messaging',{method:'POST',headers:{apiKey:env.AT_API_KEY,Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},body:params.toString()});
  const txt=await r.text().catch(()=>'');
  let j=null;try{j=txt?JSON.parse(txt):null}catch{}
  const recs=Array.isArray(j?.SMSMessageData?.Recipients)?j.SMSMessageData.Recipients:[];
  if(recs.length){
   const rows=recs.map(rec=>{
    const sc=rec.statusCode,st=String(rec.status||'');
    const okSt=r.ok&&(sc===100||sc===101||sc===102||/^(Success|Sent|Queued|Processed)$/i.test(st));
    return{branch_id,kind,channel:'sms',sender_id:senderId,lang:lang||'en',recipient_name,to_phone:smsPhone(rec.number)||String(rec.number||list[0]),message:msg,status:String(rec.status||(okSt?'Success':'Failed')).slice(0,120),status_code:Number.isFinite(+sc)?+sc:null,cost:rec.cost!=null?String(rec.cost):null,message_id:rec.messageId!=null?String(rec.messageId):null,ok:!!okSt,error:okSt?null:String(rec.status||j?.SMSMessageData?.Message||'Send failed').slice(0,255),created_by:by}});
   await saveRows(rows);
   return{ok:rows.some(x=>x.ok),to:rows[0].to_phone,status:rows[0].status,cost:rows[0].cost,sender_id:senderId,recipients:rows}}
  const stTxt=String(j?.SMSMessageData?.Message||txt||('HTTP '+r.status)).slice(0,120)||'HTTP '+r.status;
  await saveRows(list.map(ph=>({branch_id,kind,channel:'sms',sender_id:senderId,lang:lang||'en',recipient_name,to_phone:ph,message:msg,status:stTxt,status_code:null,cost:null,message_id:null,ok:false,error:stTxt,created_by:by})));
  return{ok:false,to:list[0],status:stTxt,cost:null,sender_id:senderId,error:stTxt}
 }catch(e){
  const stTxt=String(e?.message||'Network error').slice(0,120);
  await saveRows(list.map(ph=>({branch_id,kind,channel:'sms',sender_id:senderId,lang:lang||'en',recipient_name,to_phone:ph,message:msg,status:stTxt,status_code:null,cost:null,message_id:null,ok:false,error:stTxt,created_by:by})));
  return{ok:false,to:list[0],status:stTxt,cost:null,sender_id:senderId,error:stTxt}}}
async function sendOtpEmail(env,toEmail,name,role,code){
 const email=String(toEmail||'').trim()||env.NOTIFY_EMAIL||'';
 let target=email;
 if(!target){try{const p=(await sb(env,"settings?key=eq.profile&select=value"))[0]?.value;target=String(p?.email||'').trim()}catch{}}
 const subject=`KHI ${role} verification code: ${code}`;
 const text=`Hello ${name},\n\nYour 6-digit Kingdom Heralds verification code is: ${code}\nIt expires in 10 minutes.`;
 if(target&&env.RESEND_API_KEY){
  await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},
   body:JSON.stringify({from:env.EMAIL_FROM||'Kingdom Heralds <no-reply@kingdomheralds.org>',to:[target],subject,text})}).catch(()=>{})}
 else if(target&&env.NOTIFY_WEBHOOK){
  await fetch(env.NOTIFY_WEBHOOK,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({to:target,subject,text,code,role,name})}).catch(()=>{})}
 return maskEmail(target||'church email')}
async function sendEmailFallback(env,toEmail,subject,text){
 let target=String(toEmail||'').trim()||env.NOTIFY_EMAIL||'';
 if(!target){try{const p=(await sb(env,"settings?key=eq.profile&select=value"))[0]?.value;target=String(p?.email||'').trim()}catch{}}
 if(target&&env.RESEND_API_KEY){
  await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},
   body:JSON.stringify({from:env.EMAIL_FROM||'Kingdom Heralds <no-reply@kingdomheralds.org>',to:[target],subject,text})}).catch(()=>{})}
 else if(target&&env.NOTIFY_WEBHOOK){
  await fetch(env.NOTIFY_WEBHOOK,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({to:target,subject,text,kind:'duty_email_fallback'})}).catch(()=>{})}
 return maskEmail(target||'church office email')}
const getDeptSmsCfg=async dbUse=>{try{const rows=await dbUse('settings?key=eq.dept_sms&select=key,value');const hit=(rows||[]).find(r=>r.key==='dept_sms');const v=hit?.value||{};return{enabled:v.enabled!==false,dispatchTime:/^\d{2}:\d{2}$/.test(String(v.dispatchTime||''))?String(v.dispatchTime).slice(0,5):'09:00'}}catch{return{enabled:true,dispatchTime:'09:00'}}};
async function loadDeptContext(env,dbUse,bMap,intl){
 const [depts,dms,assigns,rosters,rosterTasks,evs,prs,svs,ps,ms,cfg,deptFlag]=await Promise.all([
  dbUse('church_departments?order=id.asc').catch(()=>[]),
  dbUse('department_members?order=id.asc').catch(()=>[]),
  dbUse('duty_assignments?order=id.asc').catch(()=>[]),
  dbUse('department_rosters?order=duty_date.asc,id.asc').catch(()=>[]),
  dbUse('department_roster_tasks?order=sort_order.asc,id.asc').catch(()=>[]),
  dbUse('events?order=event_date.desc').catch(()=>[]),
  dbUse('programs?order=id.desc').catch(()=>[]),
  dbUse('services?order=service_date.desc&limit=80').catch(()=>[]),
  dbUse('people?order=full_name.asc&limit=300').catch(()=>[]),
  dbUse('members?select=id,email,country_code,preferred_language').catch(()=>[]),
  getDeptSmsCfg(dbUse),
  featOn(env,'feature.dept_sms',null)
 ]);
 const memEmail=new Map((ms||[]).map(m=>[m.id,m.email||null]));
 const memMeta=new Map((ms||[]).map(m=>[m.id,m]));
 const pMap=new Map((ps||[]).map(p=>{const mm=p.member_id?memMeta.get(p.member_id):null;const cc=validCountry(p.country_code||mm?.country_code,bMap.get(p.branch_id)?.country_code||intl.hqCountry||'ZM');const lang=validLang(p.preferred_language||mm?.preferred_language,bMap.get(p.branch_id)?.default_lang||intl.defaultLang||'en');return[p.id,{...p,country_code:cc,preferred_language:lang,email:p.email||memEmail.get(p.member_id)||null}]}));
 const evMap=new Map((evs||[]).map(e=>[e.id,e]));
 const prMap=new Map((prs||[]).map(g=>[g.id,g]));
 const svMap=new Map((svs||[]).map(s=>[s.id,s]));
 const tasksByRoster=new Map();
 for(const t of (rosterTasks||[])){
  const arr=tasksByRoster.get(t.roster_id)||[];
  arr.push(t);
  tasksByRoster.set(t.roster_id,arr);
 }
 const deptBranchMap=new Map((depts||[]).map(d=>[d.id,d.branch_id]));
 const personRec=(pid,deptCc,headId=null,asstId=null)=>{
  const pe=pMap.get(pid);if(!pe)return null;
  const cc=validCountry(pe.country_code,(bMap.get(pe.branch_id)?.country_code)||deptCc||intl.hqCountry||'ZM');
  const lang=validLang(pe.preferred_language,(bMap.get(pe.branch_id)?.default_lang)||intl.defaultLang||'en');
  const ph=pe.phone?smsPhone(pe.phone,cc):null;
  return{person_id:pe.id,member_id:pe.member_id||null,full_name:pe.full_name,phone:ph,raw_phone:pe.phone||null,email:pe.email||null,country_code:cc,preferred_language:lang,branch_label:pe.branch_id?(bMap.get(pe.branch_id)?.label||''):'',is_head:headId!=null&&pid===headId,is_assistant:asstId!=null&&pid===asstId};
 };
 const hydrateRoster=r=>{
  const cc=(r.branch_id?bMap.get(r.branch_id)?.country_code:null)||(deptBranchMap.get(r.department_id)?bMap.get(deptBranchMap.get(r.department_id))?.country_code:null)||intl.hqCountry||'ZM';
  const lead=r.lead_person_id?pMap.get(r.lead_person_id):null;
  const leadPh=lead?.phone?smsPhone(lead.phone,lead.country_code||bMap.get(lead.branch_id)?.country_code||cc):null;
  const tasks=(tasksByRoster.get(r.id)||[]).map(t=>{
   const pe=t.person_id?pMap.get(t.person_id):null;
   const rawPh=t.phone||pe?.phone||null;
   const tCc=pe?.country_code||(pe?bMap.get(pe.branch_id)?.country_code:null)||cc;
   const tLang=pe?.preferred_language||(pe?bMap.get(pe.branch_id)?.default_lang:null)||intl.defaultLang||'en';
   return{...t,person_id:t.person_id||pe?.id||null,member_id:t.member_id||pe?.member_id||null,full_name:t.full_name||pe?.full_name||'Member',phone:rawPh?smsPhone(rawPh,tCc):null,raw_phone:rawPh,country_code:tCc,preferred_language:tLang,email:t.email||pe?.email||null};
  });
  return{
   ...r,
   duty_date_fmt:formatDateDDMMYYYY(r.duty_date),
   day_short:formatShortDayDate(r.duty_date),
   lead_name:lead?.full_name||r.lead_name||'Unassigned',
   lead_phone:leadPh||r.lead_phone||lead?.phone||null,
   lead_raw_phone:lead?.phone||r.lead_phone||null,
   lead_email:lead?.email||null,
   lead_country_code:lead?(lead.country_code||bMap.get(lead.branch_id)?.country_code||cc):cc,
   lead_preferred_language:lead?.preferred_language||bMap.get(r.branch_id)?.default_lang||intl.defaultLang||'en',
   assigned_by:r.assigned_by||'Church Administration',
   assigned_by_role:r.assigned_by_role||null,
   tasks
  };
 };
 const hydratedRosters=(rosters||[]).map(hydrateRoster);
 const rostersByDept=new Map();
 for(const hr of hydratedRosters){
  const arr=rostersByDept.get(hr.department_id)||[];
  arr.push(hr);
  rostersByDept.set(hr.department_id,arr);
 }
 const findMatchingRoster=(deptId,targetType,targetId,dateStr)=>{
  const list=rostersByDept.get(deptId)||[];
  return list.find(r=>r.target_type===targetType&&Number(r.target_id||0)===Number(targetId||0))||(dateStr?list.find(r=>r.duty_date===dateStr):null)||null;
 };
 const hydrateDept=d=>{
  const rows=(dms||[]).filter(m=>m.department_id===d.id);
  const bu=d.branch_id?bMap.get(d.branch_id):null;
  const recs=rows.map(m=>{const pe=m.person_id?pMap.get(m.person_id):null;const cc=validCountry(pe?.country_code,(pe?bMap.get(pe.branch_id)?.country_code:null)||(d.branch_id?bMap.get(d.branch_id)?.country_code:null)||intl.hqCountry||'ZM');const lang=validLang(pe?.preferred_language,(pe?bMap.get(pe.branch_id)?.default_lang:null)||(d.branch_id?bMap.get(d.branch_id)?.default_lang:null)||intl.defaultLang||'en');const ph=m.phone||pe?.phone;return{person_id:m.person_id,member_id:m.member_id||pe?.member_id||null,full_name:m.full_name||pe?.full_name||'Member',phone:ph?smsPhone(ph,cc):null,raw_phone:ph||null,country_code:cc,preferred_language:lang,branch_label:pe?.branch_id?(bMap.get(pe.branch_id)?.label||''):(bu?bu.label:'Church-Wide'),email:m.email||pe?.email||null,is_head:m.person_id&&m.person_id===d.head_person_id,is_assistant:m.person_id&&m.person_id===d.assistant_person_id}});
  if(d.head_person_id&&!recs.some(r=>r.person_id===d.head_person_id)){
   const hp=pMap.get(d.head_person_id);
   if(hp){const cc=validCountry(hp.country_code,bMap.get(hp.branch_id)?.country_code||intl.hqCountry||'ZM'),lang=validLang(hp.preferred_language,bMap.get(hp.branch_id)?.default_lang||intl.defaultLang||'en');recs.unshift({person_id:hp.id,member_id:hp.member_id||null,full_name:hp.full_name,phone:hp.phone?smsPhone(hp.phone,cc):null,raw_phone:hp.phone||null,country_code:cc,preferred_language:lang,branch_label:hp.branch_id?(bMap.get(hp.branch_id)?.label||''):'Church-Wide',email:hp.email||null,is_head:true,is_assistant:d.assistant_person_id===hp.id})}
  }
  if(d.assistant_person_id&&!recs.some(r=>r.person_id===d.assistant_person_id)){
   const ap=pMap.get(d.assistant_person_id);
   if(ap){const cc=validCountry(ap.country_code,bMap.get(ap.branch_id)?.country_code||intl.hqCountry||'ZM'),lang=validLang(ap.preferred_language,bMap.get(ap.branch_id)?.default_lang||intl.defaultLang||'en');recs.push({person_id:ap.id,member_id:ap.member_id||null,full_name:ap.full_name,phone:ap.phone?smsPhone(ap.phone,cc):null,raw_phone:ap.phone||null,country_code:cc,preferred_language:lang,branch_label:ap.branch_id?(bMap.get(ap.branch_id)?.label||''):'Church-Wide',email:ap.email||null,is_head:false,is_assistant:true})}
  }
  const hp=d.head_person_id?pMap.get(d.head_person_id):null;
  const ap=d.assistant_person_id?pMap.get(d.assistant_person_id):null;
  const deptRosters=(rostersByDept.get(d.id)||[]).slice().sort((a,c)=>String(a.duty_date||'').localeCompare(String(c.duty_date||''))||a.id-c.id);
  const tday=today();
  const next_roster=deptRosters.find(r=>r.duty_date>=tday)||deptRosters[deptRosters.length-1]||null;
  return{...d,member_ids:rows.map(r=>r.person_id).filter(Boolean),branch_label:bu?bu.label:'Church-Wide',country_code:bu?.country_code||null,default_lang:bu?.default_lang||intl.defaultLang||'en',head_name:d.head_name||hp?.full_name||'Unassigned',head_phone:d.head_phone||hp?.phone||null,head_email:d.head_email||hp?.email||null,head_country_code:hp?(hp.country_code||bMap.get(hp.branch_id)?.country_code||intl.hqCountry||'ZM'):(bu?.country_code||intl.hqCountry||'ZM'),head_preferred_language:hp?.preferred_language||bu?.default_lang||intl.defaultLang||'en',head_branch_label:hp?.branch_id?(bMap.get(hp.branch_id)?.label||''):(bu?bu.label:'Church-Wide'),assistant_person_id:d.assistant_person_id||null,assistant_name:d.assistant_name||ap?.full_name||'Unassigned',assistant_phone:d.assistant_phone||ap?.phone||null,assistant_email:d.assistant_email||ap?.email||null,assistant_country_code:ap?(ap.country_code||bMap.get(ap.branch_id)?.country_code||intl.hqCountry||'ZM'):(bu?.country_code||intl.hqCountry||'ZM'),assistant_preferred_language:ap?.preferred_language||bu?.default_lang||intl.defaultLang||'en',assistant_branch_label:ap?.branch_id?(bMap.get(ap.branch_id)?.label||''):(bu?bu.label:'Church-Wide'),recipients:recs,fellow_members:recs,member_count:recs.length,active_phone_count:recs.filter(r=>!!r.phone).length,rosters:deptRosters,next_roster};
 };
 const deptMap=new Map((depts||[]).map(d=>[d.id,hydrateDept(d)]));
 const hydrateAssignment=(a,nowMs=Date.now())=>{
  const d=deptMap.get(a.department_id);if(!d)return null;
  let meta=null;
  if(a.target_type==='event'){const e=evMap.get(a.target_id);if(e)meta={title:e.title,start_date:e.event_date,start_time:e.event_time||'09:00',venue:e.location||'Church Auditorium',branch_id:e.branch_id,active:true,cancelled:false}}
  else if(a.target_type==='program'){const g=prMap.get(a.target_id);if(g)meta={title:g.title,start_date:g.start_date||g.deadline||today(),start_time:g.start_time||'09:00',venue:g.location||'Church Auditorium',branch_id:g.branch_id,active:g.active!==false,cancelled:g.active===false}}
  else{const s=svMap.get(a.target_id);if(s){const bu=bMap.get(s.branch_id);meta={title:s.service_type,start_date:s.service_date,start_time:s.service_time||'09:00',venue:bu?.label||'Main Sanctuary',branch_id:s.branch_id,active:true,cancelled:false}}}
  if(!meta)return null;
  const branchId=meta.branch_id??d.branch_id??null,bu=branchId?bMap.get(branchId):null;
  const cc=bu?.country_code||intl.hqCountry||'ZM',lang=bu?.default_lang||intl.defaultLang||'en';
  const globalOn=cfg.enabled!==false&&deptFlag!==false;
  const sched=computeDutySchedule({...a,start_date:meta.start_date,start_time:meta.start_time,active:meta.active,cancelled:meta.cancelled},{nowMs,dispatchTime:cfg.dispatchTime,globalDeptSmsOn:globalOn,deptActive:d.sms_status!=='paused',countryCode:cc});
  const roster=findMatchingRoster(d.id,a.target_type,a.target_id,meta.start_date);
  const recMap=new Map(d.recipients.map(r=>[r.person_id||('n:'+r.full_name),r]));
  if(roster){
   if(roster.lead_person_id&&!recMap.has(roster.lead_person_id)){
    const lr=personRec(roster.lead_person_id,cc,d.head_person_id,d.assistant_person_id);if(lr)recMap.set(lr.person_id,lr);
   }
   for(const t of roster.tasks||[]){
    if(t.person_id&&!recMap.has(t.person_id)){
     const tr=personRec(t.person_id,cc,d.head_person_id,d.assistant_person_id);if(tr)recMap.set(tr.person_id,tr);
    }
   }
  }
  const recipients=[...recMap.values()];
  return{...a,department_name:d.name,department_status:d.sms_status,head_person_id:d.head_person_id||null,head_name:d.head_name||'Unassigned',assistant_person_id:d.assistant_person_id||null,assistant_name:d.assistant_name||'Unassigned',branch_id:branchId,branch_label:bu?bu.label:'Church-Wide',country_code:cc,lang,target_title:meta.title,start_date:meta.start_date,start_date_fmt:formatDateDDMMYYYY(meta.start_date),start_time:meta.start_time,venue:meta.venue,roster,recipients_count:recipients.length,active_phone_count:recipients.filter(r=>!!r.phone).length,recipients,...sched};
 };
 return{depts:[...deptMap.values()],deptMap,assigns:assigns||[],rosters:hydratedRosters,findMatchingRoster,evs:evs||[],prs:prs||[],svs:svs||[],ps:[...pMap.values()],pMap,cfg,deptFlag,hydrateAssignment};
}
async function dispatchWorkerAssignment(env,dbUse,ctx,a,opts={}){
 const ha=ctx.hydrateAssignment(a,opts.nowMs);
 if(!ha)throw Object.assign(new Error('Duty assignment not found.'),{status:404,public:true});
 if(!opts.allowPaused&&(!ctx.cfg.enabled||!ctx.deptFlag))throw Object.assign(new Error('Department Duty SMS Reminders are currently switched OFF in Church profile.'),{status:400,public:true});
 if(ha.statusCode==='completed')throw Object.assign(new Error('This event or program has already started/completed.'),{status:400,public:true});
 const kind=opts.forceKind||ha.dueNowKind||ha.nextKind||'two_day';
 const smsMasterOn=await smsOn(env,ha.branch_id??null);
 const roster=ha.roster;
 const hasExplicitLead=!!(roster&&roster.lead_person_id);
 const isDefaultFallback=!hasExplicitLead&&!!(ha.head_person_id||ha.assistant_person_id);
 const defaultLeadNames=[
  ha.head_person_id&&ha.head_name&&ha.head_name!=='Unassigned'?`${ha.head_name} (Head)`:'',
  ha.assistant_person_id&&ha.assistant_name&&ha.assistant_name!=='Unassigned'?`${ha.assistant_name} (Assistant)`:''
 ].filter(Boolean).join(' & ');
 const effectiveLeadName=hasExplicitLead?(roster.lead_name||''):defaultLeadNames;
 const teamSummary=roster?.tasks?.length?roster.tasks.map(t=>`${t.full_name} (${t.task_title})`).join('; '):'';
 const deliveries=[];let smsSent=0,emailFallback=0;
 const by=opts.by||'system';
 for(const rec of ha.recipients){
  const isExplicitLead=!!(hasExplicitLead&&rec.person_id===roster.lead_person_id);
  const isDefaultHead=!!(!hasExplicitLead&&ha.head_person_id&&rec.person_id===ha.head_person_id);
  const isDefaultAsst=!!(!hasExplicitLead&&ha.assistant_person_id&&rec.person_id===ha.assistant_person_id);
  const isLead=isExplicitLead||isDefaultHead||isDefaultAsst;
  const defaultLeadRole=isDefaultHead?'head':(isDefaultAsst?'assistant':'');
  const taskRow=roster?.tasks?.find(t=>t.person_id===rec.person_id)||null;
  const recLang=validLang(rec.preferred_language,ha.lang||'en');
  const msg=formatDutySms({
   lang:recLang,kind,memberName:rec.full_name,departmentName:ha.department_name,eventTitle:ha.target_title,
   dateStr:ha.start_date,timeStr:roster?.start_time||ha.start_time,venue:ha.venue,customDuties:ha.custom_duties,
   isLead,isDefaultFallback:isLead?isDefaultFallback:isDefaultFallback,defaultLeadRole,
   leadName:effectiveLeadName,teamSummary:isLead?teamSummary:'',taskTitle:taskRow?.task_title||'',reportingTime:taskRow?.reporting_time||''
  });
  const roleLabel=isExplicitLead?'Duty Lead in Charge':isDefaultHead?'Default Lead (Department Head)':isDefaultAsst?'Default Lead (Assistant Head)':(taskRow?'Assigned Duty':'Department Member');
  const taskLabel=taskRow?.task_title||(isLead?'Lead oversight':ha.custom_duties);
  if(rec.phone&&smsMasterOn){
   const sr=await sendSms(env,{to:rec.phone,message:msg,kind:'duty_'+kind,branch_id:ha.branch_id,by,dbWrite:dbUse,channel:'sms',lang:recLang,recipient_name:rec.full_name}).catch(()=>({ok:false}));
   if(sr?.ok){smsSent++;deliveries.push({name:rec.full_name,role:roleLabel,task:taskLabel,lang:recLang,channel:'SMS',target:rec.phone,status:'Sent via Africa\'s Talking',message:msg})}
   else{emailFallback++;await sendEmailFallback(env,rec.email,`[KHI Duty Reminder] ${ha.department_name} · ${ha.target_title}`,msg);await sendSms(env,{to:rec.email||'church-office',message:msg,kind:'duty_'+kind,branch_id:ha.branch_id,by,dbWrite:dbUse,channel:'email',lang:recLang,recipient_name:rec.full_name}).catch(()=>{});deliveries.push({name:rec.full_name,role:roleLabel,task:taskLabel,lang:recLang,channel:'Email Fallback',target:rec.email||'church-office',status:'SMS failed -> Email fallback',message:msg})}
  }else{
   emailFallback++;const reason=!rec.phone?'No mobile phone':'SMS gateway standby (feature.sms OFF)';
   await sendEmailFallback(env,rec.email,`[KHI Duty Reminder] ${ha.department_name} · ${ha.target_title}`,msg);
   await sendSms(env,{to:rec.email||'church-office',message:msg,kind:'duty_'+kind,branch_id:ha.branch_id,by,dbWrite:dbUse,channel:'email',lang:recLang,recipient_name:rec.full_name}).catch(()=>{});
   deliveries.push({name:rec.full_name,role:roleLabel,task:taskLabel,lang:recLang,channel:'Email Fallback',target:rec.email||'church-office',status:`Email fallback (${reason})`,message:msg});
  }
  if(rec.member_id)await dbUse('notifications',{m:'POST',b:{member_id:rec.member_id,message:msg},prefer:'return=minimal'}).catch(()=>{});
 }
 const sampleMsg=deliveries.find(d=>d.lang===ha.lang)?.message||formatDutySms({lang:ha.lang,kind,memberName:deliveries[0]?.name||'Team',departmentName:ha.department_name,eventTitle:ha.target_title,dateStr:ha.start_date,timeStr:roster?.start_time||ha.start_time,venue:ha.venue,customDuties:ha.custom_duties,isDefaultFallback,leadName:effectiveLeadName,teamSummary});
 const nowIso=new Date().toISOString();
 const patch=kind==='urgent_30m'?{urgent_30m_sent:true,urgent_30m_sent_at:nowIso,status:'alert_30m_sent',updated_at:nowIso}:{last_two_day_sent_at:nowIso,two_day_count:(a.two_day_count||0)+1,updated_at:nowIso};
 await dbUse(`duty_assignments?id=eq.${a.id}`,{m:'PATCH',b:patch,prefer:'return=minimal'});
 const dispRow={assignment_id:a.id,department_id:a.department_id,branch_id:ha.branch_id,cadence_kind:kind,lang:ha.lang,message:sampleMsg,recipients_count:ha.recipients.length,sms_sent:smsSent,email_fallback:emailFallback,simulated:!!opts.simulated,dispatched_by:by};
 await dbUse('dept_sms_dispatches',{m:'POST',b:dispRow,prefer:'return=minimal'}).catch(()=>{});
 await dbUse('audit_log',{m:'POST',b:{actor:by,action:'dept_sms_dispatched',detail:`${ha.department_name} · ${ha.target_title} [${kind}] (${smsSent} SMS, ${emailFallback} email fallback)`,ip:opts.ip||'cron'},prefer:'return=minimal'}).catch(()=>{});
 return{dispatch:{...dispRow,department_name:ha.department_name,target_title:ha.target_title,created_at:nowIso},deliveries,updated:ctx.hydrateAssignment({...a,...patch},opts.nowMs)};
}
async function runScheduledDutySms(env){
 try{
  const dbUse=(path,o={})=>sb(env,path,o);
  const [brs,intl]=await Promise.all([dbUse('branches?select=*'),getIntl(dbUse)]);
  const bMap=new Map((brs||[]).map(x=>[x.id,normUnit(x)]));
  const ctx=await loadDeptContext(env,dbUse,bMap,intl);
  const sent=[];
  for(const a of ctx.assigns){
   const ha=ctx.hydrateAssignment(a);
   if(!ha)continue;
   if(ha.statusCode==='completed'&&a.status!=='completed'){await dbUse(`duty_assignments?id=eq.${a.id}`,{m:'PATCH',b:{status:'completed',updated_at:new Date().toISOString()},prefer:'return=minimal'}).catch(()=>{});continue}
   if(ha.dueNowKind){const res=await dispatchWorkerAssignment(env,dbUse,ctx,a,{simulated:false,forceKind:ha.dueNowKind,by:'scheduler',ip:'cron'}).catch(()=>null);if(res)sent.push(res.dispatch)}
  }
  return sent;
 }catch{return[]}
}

/* ---- Supabase (server-side service_role for normal routes; authenticated JWT for developer RLS) ---- */
function cleanSbUrl(u){
 let s=String(u||'').trim();
 const md=s.match(/^\[[^\]]*\]\(([^)]+)\)$/);
 if(md)s=md[1].trim();
 return s.replace(/\/+$/,'')}
const isJwtToken=k=>{
 if(typeof k!=='string')return false;
 const t=k.trim();
 if(!t.startsWith('eyJ'))return false;
 const parts=t.split('.');
 return parts.length===3&&parts.every(Boolean)};
function sbHeaders(apiKey,bearerToken,prefer){
 const h={apikey:String(apiKey||'').trim(),'Content-Type':'application/json'};
 if(isJwtToken(bearerToken))h.Authorization='Bearer '+bearerToken.trim();
 if(prefer)h.Prefer=prefer;
 return h}
async function sb(env,path,o={}){
 const base=cleanSbUrl(env.SUPABASE_URL);
 if(!base)throw Object.assign(new Error('SUPABASE_URL is not configured.'),{status:500});
 const r=await fetch(base+'/rest/v1/'+path,{method:o.m||'GET',headers:sbHeaders(env.SUPABASE_SERVICE_KEY,env.SUPABASE_SERVICE_KEY,o.prefer),body:o.b?JSON.stringify(o.b):undefined});
 const t=await r.text();
 let j=null;
 if(t){try{j=JSON.parse(t)}catch{j=null}}
 if(!r.ok){
  const msg=j?.message||j?.hint||j?.error_description||j?.error||t||r.statusText;
  console.error(`[sb error] ${o.m||'GET'} ${path} -> HTTP ${r.status}: ${t||r.statusText}`);
  throw Object.assign(new Error(`Supabase HTTP ${r.status}: ${msg}`),{code:j?.code,status:r.status,sbMessage:msg});
 }
 return j}
const rpc=(env,fn,b)=>sb(env,'rpc/'+fn,{m:'POST',b});

async function devSb(env,jwt,path,o={}){
 const base=cleanSbUrl(env.SUPABASE_URL);
 if(!base)throw Object.assign(new Error('SUPABASE_URL is not configured.'),{status:500});
 const key=env.SUPABASE_ANON_KEY||env.SUPABASE_SERVICE_KEY;
 const r=await fetch(base+'/rest/v1/'+path,{method:o.m||'GET',headers:sbHeaders(key,jwt,o.prefer),body:o.b?JSON.stringify(o.b):undefined});
 const t=await r.text();
 let j=null;
 if(t){try{j=JSON.parse(t)}catch{j=null}}
 if(!r.ok){
  const msg=j?.message||j?.hint||j?.error_description||j?.error||t||r.statusText;
  console.error(`[devSb error] ${o.m||'GET'} ${path} -> HTTP ${r.status}: ${t||r.statusText}`);
  throw Object.assign(new Error(`Supabase HTTP ${r.status}: ${msg}`),{code:j?.code,status:r.status,sbMessage:msg});
 }
 return j}
const devRpc=(env,jwt,fn,b)=>devSb(env,jwt,'rpc/'+fn,{m:'POST',b});
const isMissingRpc=e=>{
 const s=e?.status,c=String(e?.code||''),m=String(e?.message||'').toLowerCase();
 return s===404||c==='PGRST202'||c==='42883'||(m.includes('could not find')&&m.includes('function'))};
async function isLoginLocked(env,ident,ip){
 try{return !!(await rpc(env,'login_locked',{p_ident:ident,p_ip:ip}))}
 catch(e){if(isMissingRpc(e)){console.warn('[auth] login_locked RPC missing in Supabase; failing open:',e.message);return false}throw e}}
async function safeLoginFail(env,ident,ip){
 try{await rpc(env,'login_fail',{p_ident:ident,p_ip:ip})}
 catch(e){if(isMissingRpc(e))console.warn('[auth] login_fail RPC missing in Supabase:',e.message);else console.warn('[auth] login_fail error:',e.message)}}
async function safeLoginClear(env,ident){
 try{await rpc(env,'login_clear',{p_ident:ident})}
 catch(e){if(isMissingRpc(e))console.warn('[auth] login_clear RPC missing in Supabase:',e.message);else console.warn('[auth] login_clear error:',e.message)}}

/* ---- signed session cookie + Supabase RLS JWT ---- */
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const b64s=s=>b64(enc.encode(s));
async function sign(env,v){const k=await crypto.subtle.importKey('raw',enc.encode(env.SESSION_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);return b64(await crypto.subtle.sign('HMAC',k,enc.encode(v)))}
const eq=(a,b)=>{let d=a.length^b.length;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^(b.charCodeAt(i)||0);return d===0};
async function mkCookie(env,id,n='khm'){const v=id+'.'+(Date.now()+7*864e5);return `${n}=${v}.${await sign(env,v)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=604800`}
async function who(env,req,n='khm'){const m=(req.headers.get('Cookie')||'').match(new RegExp('(?:^|; )'+n+'=(\\d+)\\.(\\d+)\\.([\\w-]+)'));
 if(!m||+m[2]<Date.now()||!eq(m[3],await sign(env,m[1]+'.'+m[2])))return null;return +m[1]}
const sameOrigin=req=>{const o=req.headers.get('Origin');if(!o)return true;try{return new URL(o).host===new URL(req.url).host}catch{return false}};
async function mkDevJwt(env,devId){
 if(!env.SUPABASE_JWT_SECRET)throw Object.assign(new Error('Not found'),{status:404,public:true});
 const now=Math.floor(Date.now()/1000),hdr=b64s(JSON.stringify({alg:'HS256',typ:'JWT'})),pay=b64s(JSON.stringify({role:'authenticated',aud:'authenticated',khi_role:'developer',sub:String(devId),iat:now,exp:now+300}));
 const k=await crypto.subtle.importKey('raw',enc.encode(env.SUPABASE_JWT_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const sig=b64(await crypto.subtle.sign('HMAC',k,enc.encode(hdr+'.'+pay)));
 return hdr+'.'+pay+'.'+sig}

/* ---- branding & feature-flag helpers (safe fallbacks if dev.sql / mocks return null) ---- */
async function brandOf(env,unitId,fallback=''){
 if(!unitId)return{branch:fallback,centre:null,brand:fallback};
 try{const b=await rpc(env,'unit_brand',{p_unit:unitId});if(b&&b.branch)return{branch:b.branch,centre:b.centre||null,brand:b.centre?`${b.branch} · ${b.centre}`:b.branch}}catch{}
 return{branch:fallback,centre:null,brand:fallback}}
async function featOn(env,key,unitId=null){
 try{return(await rpc(env,'feature_enabled',{p_key:key,p_unit:unitId}))!==false}catch{return true}}
async function stubOn(env,key,unitId=null){
 try{return(await rpc(env,'feature_enabled',{p_key:key,p_unit:unitId}))===true}catch{return false}}
async function explicitFeatFlag(env,key,unitId=null){
 try{
  const v=await rpc(env,'feature_flag_explicit',{p_key:key,p_unit:unitId??null});
  return v===true?true:v===false?false:null;
 }catch{return null}}
async function myFeats(env,unitId=null){
 try{const raw=(await rpc(env,'my_features',{p_unit:unitId}))||{};return Object.fromEntries(Object.entries(raw).filter(([k])=>!k.startsWith('stub.')))}catch{return{}}}
async function assetsModuleOnWorker(env,fs,feats,unitId=null,isDev=false){
 if(isDev)return true;
 const exp=await explicitFeatFlag(env,'stub.assets',unitId);
 if(exp===false)return false;
 return !!(fs&&fs.assets)&&(feats?.['admin.menu.assets']!==false);
}
async function modulesForWorker(env,fs,feats,unitId=null,isDev=false){
 const [og,bk,si,ast]=await Promise.all([
  stubOn(env,'stub.mobile_money',unitId),
  stubOn(env,'stub.backups_export',unitId),
  stubOn(env,'stub.sms_sender_id',unitId),
  assetsModuleOnWorker(env,fs,feats,unitId,isDev)
 ]);
 return{online_giving:og,assets:ast,backups:bk,sms_sender_id:si};
}

const SNAPSHOT_TABLES=['branches','members','people','programs','pledges','pledge_payments','offerings','expenses','branch_budgets','announcements','church_departments','duty_assignments','engagements','engagement_feedback','assets','asset_maintenance','online_transactions'];
const sanitizePlainWorker=v=>{
 if(Array.isArray(v))return v.map(sanitizePlainWorker);
 if(v&&typeof v==='object'){
  const out={};
  for(const k of Object.keys(v)){
   if(k==='__proto__'||k==='constructor'||k==='prototype')throw Object.assign(new Error('Invalid backup archive structure.'),{status:400,public:true});
   out[k]=sanitizePlainWorker(v[k]);
  }
  return out;
 }
 return v;
};
async function getBackupCfgWorker(dbUse){
 try{
  const s=(await dbUse("settings?key=eq.backup_config&select=value").catch(()=>[]))[0]?.value;
  return s&&typeof s==='object'?{frequency:s.frequency||'Daily at 02:00 CAT',retention_days:Math.max(1,parseInt(s.retention_days||30,10)||30),encrypted:true}:{frequency:'Daily at 02:00 CAT',retention_days:30,encrypted:true};
 }catch{return{frequency:'Daily at 02:00 CAT',retention_days:30,encrypted:true}}
}
async function createBackupSnapshotWorker(dbUse,kind='manual',by='system',label=''){
 const entries=await Promise.all(SNAPSHOT_TABLES.map(async t=>[t,await dbUse(`${t}?order=id.asc`).catch(()=>[])]));
 const payload=Object.fromEntries(entries);
 const serialized=JSON.stringify(payload);
 const sha=await computeSha256Hex(serialized);
 const counts={
  offerings:(payload.offerings||[]).length,
  members:(payload.members||[]).length,
  pledges:(payload.pledges||[]).length,
  expenses:(payload.expenses||[]).length,
  assets:(payload.assets||[]).length,
  online_transactions:(payload.online_transactions||[]).length
 };
 const cfg=await getBackupCfgWorker(dbUse);
 const lbl=String(label||'').trim()||`${kind==='auto'?'Automated':'Manual'} Snapshot (${today()})`;
 const ins=(await dbUse('system_backups',{m:'POST',b:{label:lbl,kind:kind==='auto'?'auto':'manual',frequency:cfg.frequency,retention_days:cfg.retention_days,sha256_hash:sha,record_counts:counts,encrypted:true,payload,created_by:by},prefer:'return=representation'}))[0];
 return ins||{label:lbl,kind,frequency:cfg.frequency,retention_days:cfg.retention_days,sha256_hash:sha,record_counts:counts,encrypted:true,payload,created_by:by,created_at:new Date().toISOString()};
}
async function restoreBackupPayloadWorker(rawPayload,expectedSha=null){
 if(!rawPayload||typeof rawPayload!=='object'||Array.isArray(rawPayload))throw Object.assign(new Error('Invalid backup payload.'),{status:400,public:true});
 const clean=sanitizePlainWorker(rawPayload);
 for(const k of ['branches','members','offerings']){
  if(!Array.isArray(clean[k]))throw Object.assign(new Error(`Backup archive is missing valid "${k}" records.`),{status:400,public:true});
 }
 if(expectedSha){
  const actual=await computeSha256Hex(JSON.stringify(clean));
  if(actual!==expectedSha)throw Object.assign(new Error('Backup integrity verification (SHA-256) failed.'),{status:400,public:true});
 }
 return{
  offerings:clean.offerings.length,
  members:clean.members.length,
  pledges:(clean.pledges||[]).length,
  expenses:(clean.expenses||[]).length,
  assets:(clean.assets||[]).length
 };
}
async function computeSettlementsWorker(dbUse,allB,scopeIds,fc='ALL',fb=0,from='1900-01-01',to='2999-12-31',consCur='ZMW',intl=DEFAULT_INTL){
 const bMap=new Map((allB||[]).map(x=>[x.id,x]));
 const targetCur=['ZMW','USD'].includes(String(consCur||'').toUpperCase())?String(consCur).toUpperCase():(intl?.consolidationCurrency||'ZMW');
 const txs=await dbUse('online_transactions?status=eq.succeeded&order=id.desc&limit=500').catch(()=>[]);
 const list=(txs||[]).filter(tx=>{
  if(scopeIds&&!scopeIds.includes(tx.branch_id))return false;
  if(fb&&tx.branch_id!==fb)return false;
  const u=bMap.get(tx.branch_id);
  if(fc&&fc!=='ALL'&&(u?.country_code||'ZM')!==fc)return false;
  const d=String(tx.created_at||'').slice(0,10);
  return d>=from&&d<=to;
 }).map(tx=>{
  const u=bMap.get(tx.branch_id);
  return{...tx,bn:u?.label||'',country_code:u?.country_code||'ZM',country_name:countryOf(u?.country_code||'ZM').name};
 });
 let grossGift=0,grossCharged=0,providerFees=0,vatFees=0,devFees=0,netSettled=0;
 const unitMap=new Map(),methodMap=new Map();
 for(const tx of list){
  const cur=tx.currency_code||bMap.get(tx.branch_id)?.currency_code||'ZMW';
  const cGift=convertAmount(tx.gift_amount,cur,targetCur,intl?.ratesToZmw);
  const cCharged=convertAmount(tx.total_charged,cur,targetCur,intl?.ratesToZmw);
  const cProv=convertAmount(tx.provider_fee,cur,targetCur,intl?.ratesToZmw);
  const cVat=convertAmount(tx.vat_fee,cur,targetCur,intl?.ratesToZmw);
  const cDev=convertAmount(tx.dev_fee,cur,targetCur,intl?.ratesToZmw);
  const cNet=convertAmount(tx.net_settled,cur,targetCur,intl?.ratesToZmw);
  grossGift+=cGift;grossCharged+=cCharged;providerFees+=cProv;vatFees+=cVat;devFees+=cDev;netSettled+=cNet;
  const uAgg=unitMap.get(tx.branch_id)||{branch_id:tx.branch_id,branch:tx.bn,country:tx.country_name,currency:cur,count:0,gross:0,providerAndVat:0,devFee:0,net:0};
  uAgg.count++;uAgg.gross+=+tx.gift_amount;uAgg.providerAndVat+=+(+tx.provider_fee+ +tx.vat_fee);uAgg.devFee+=+tx.dev_fee;uAgg.net+=+tx.net_settled;
  unitMap.set(tx.branch_id,uAgg);
  const mAgg=methodMap.get(tx.payment_method)||{method:tx.payment_method,count:0,gross:0,net:0};
  mAgg.count++;mAgg.gross+=cGift;mAgg.net+=cNet;
  methodMap.set(tx.payment_method,mAgg);
 }
 const r2=n=>Math.round((n+Number.EPSILON)*100)/100;
 return{
  currency:targetCur,count:list.length,
  grossGift:r2(grossGift),grossCharged:r2(grossCharged),providerFees:r2(providerFees),vatFees:r2(vatFees),
  providerAndVat:r2(providerFees+vatFees),devFees:r2(devFees),netSettled:r2(netSettled),
  byUnit:[...unitMap.values()].map(u=>({...u,gross:r2(u.gross),providerAndVat:r2(u.providerAndVat),devFee:r2(u.devFee),net:r2(u.net)})),
  byMethod:[...methodMap.values()].map(m=>({...m,gross:r2(m.gross),net:r2(m.net)})),
  transactions:list
 };
}

/* ---- Zambia-only + VPN/proxy block ---- */
async function geoOK(env,req){
 if(env.GEO_ENFORCE!=='true')return true;
 const ip=req.headers.get('CF-Connecting-IP')||'';if(!ip||ip==='127.0.0.1'||ip==='::1')return true;
 if(req.headers.get('CF-IPCountry')!=='ZM')return false;
 const key=new Request('https://geo.cache/'+ip);let c=await caches.default.match(key),isBad;
 if(c)isBad=(await c.text())==='1';
 else{try{const j=await(await fetch(`https://proxycheck.io/v2/${ip}?vpn=1`+(env.PROXYCHECK_KEY?`&key=${env.PROXYCHECK_KEY}`:''))).json();
   if(!j[ip])throw 0;isBad=j[ip].proxy==='yes';await caches.default.put(key,new Response(isBad?'1':'0',{headers:{'Cache-Control':'max-age=86400'}}))}
  catch{return env.GEO_FAIL_OPEN==='true'}}
 return !isBad}

const wherePrograms=(B,D)=>`active=eq.true&and=(or(branch_id.is.null,branch_id.eq.${B}),or(deadline.is.null,deadline.gte.${D}))`;

async function route(req,env,p,q){
 const post=req.method==='POST',b=post?await req.json().catch(()=>({})):{},ip=req.headers.get('CF-Connecting-IP')||'local';
 if(post&&!(req.headers.get('Content-Type')||'').includes('application/json'))return bad('Bad request');
 if(p.startsWith('/api/dev/'))return devRoute(req,env,p,q,b,ip);
 if(p.startsWith('/api/staff/'))return staffRoute(req,env,p,q,b,ip);
 if(p.startsWith('/api/admin/'))return adminRoute(req,env,p,q,b,ip);
 if(p==='/api/branches'){const bs=await sb(env,'branches?select=*&order=is_main.desc,name.asc');return json((bs||[]).map(normUnit))}
 if(p==='/api/intl')return json({countries:COUNTRIES,allCountries:ALL_COUNTRIES,currencies:CURRENCIES,languages:LANGUAGES,settings:await getIntl((path,o)=>sb(env,path,o))});
 if(p==='/api/mode')return json({demo:false});
 if(p==='/api/features')return json(await myFeats(env,q.unit?+q.unit:null));
 if(p==='/api/about'){const s=(await sb(env,"settings?key=eq.profile&select=value").catch(()=>[]))[0];return json(s?.value||{vision:'To reach all nations for Christ',mission:"Raising true Christians who will impact nations with God's kingdom.",founded:2015,email:'kingdomheralds.info@gmail.com'})}
 if(p==='/api/departments')return json(await featOn(env,'feature.departments',q.unit?+q.unit:null)?DEPTS:[]);
 if(p==='/api/member/logout')return json({ok:true},200,CLEAR);
 if(p==='/api/member/login'&&post){
  const ph=phoneN(b.phone,'ZM');
  if(await isLoginLocked(env,ph,ip))return bad('Too many failed attempts. Please wait 15 minutes and try again.',429);
  const id=await rpc(env,'member_login',{p_phone:ph,p_password:String(b.password||'')});
  if(!id){await safeLoginFail(env,ph,ip);return bad('Wrong phone number or password.',401)}
  const mem=(await sb(env,`members?id=eq.${id}&select=id,branch_id,full_name,phone,country_code,preferred_language`))[0];
  if(mem&&!await featOn(env,'app.member',mem.branch_id))return bad('This app is currently disabled.',403);
  if(await smsOn(env,mem?.branch_id||null)){
   let bLang=mem?.preferred_language||'';
   if(!bLang){
    const [brRows,intl]=await Promise.all([mem?.branch_id?sb(env,`branches?id=eq.${mem.branch_id}&select=default_lang`).catch(()=>[]):Promise.resolve([]),getIntl((path,o)=>sb(env,path,o))]);
    bLang=brRows?.[0]?.default_lang||intl.defaultLang||'en';
   }
   const otpLang=validLang(bLang,'en');
   const code=randOtp();
   const challenge=await rpc(env,'create_login_otp',{p_role:'member',p_user_id:id,p_code:code,p_ttl_seconds:600});
   const sr=await sendSms(env,{to:mem?.phone||ph,message:formatOtpSms({lang:otpLang,code}),kind:'member_otp',branch_id:mem?.branch_id||null,by:'member:'+ph});
   const sentTo=sr.ok?maskPhone(sr.to||mem?.phone||ph):await sendOtpEmail(env,null,mem?.full_name||'Member','member',code);
   return json({ok:true,otp_required:true,challenge,sent_to:sentTo})}
  await safeLoginClear(env,ph);return json({ok:true},200,await mkCookie(env,id))}
 if(p==='/api/member/otp'&&post){
  const vr=(await rpc(env,'verify_login_otp',{p_token:String(b.challenge||''),p_code:String(b.code||'')}))[0];
  if(!vr||!vr.ok||vr.role!=='member'){
   if(vr?.user_id){const mm=(await sb(env,`members?id=eq.${vr.user_id}&select=phone`).catch(()=>[]))[0];if(mm)await safeLoginFail(env,mm.phone,ip)}
   return bad(vr?.err||'Invalid verification code.',401)}
  const mem=(await sb(env,`members?id=eq.${vr.user_id}&select=id,branch_id,phone`))[0];
  if(!mem)return bad('Wrong phone number or password.',401);
  if(await isLoginLocked(env,mem.phone,ip))return bad('Too many failed attempts. Please wait 15 minutes and try again.',429);
  if(!await featOn(env,'app.member',mem.branch_id))return bad('This app is currently disabled.',403);
  await safeLoginClear(env,mem.phone);return json({ok:true},200,await mkCookie(env,mem.id))}
 if(p==='/api/member/register'&&post){
  const bs=await sb(env,'branches?select=id,country_code,currency_code,default_lang');
  if(!await featOn(env,'app.member',+b.branch||null))return bad('This app is currently disabled.',403);
  const deptOn=await featOn(env,'feature.departments',+b.branch||null);
  const dept=deptOn?String(b.department||''):'';
  const bObj=(bs||[]).find(x=>String(x.id)===String(b.branch||''));
  const detCc=detectPhoneCountry(b.phone,bObj?.country_code||'ZM').code;
  const cc=validCountry(b.country_code,detCc);
  const phoneChk=validateE164(b.phone,cc);
  const prefLang=validLang(b.preferred_language,bObj?.default_lang||'en');
  const v={name:String(b.name||'').trim(),phone:phoneChk.e164||'',address:String(b.address||'').trim(),branch:String(b.branch||''),pw:String(b.password||''),pw2:String(b.password2||''),birth:String(b.birth||''),marriage:String(b.marriage||''),dept};
  const err=!v.name?'Please enter your full name.':!phoneChk.ok?phoneChk.error:!v.address?'Please enter your home address.':!bObj?'Please choose your fellowship.':v.dept&&!DEPTS.includes(v.dept)?'Please choose a valid department.':v.pw.length<6?'Password must be at least 6 characters.':v.pw!==v.pw2?'The two passwords do not match.':!okDate(v.birth)||v.birth>today()||v.birth<'1900-01-01'?'Please enter a valid date of birth.':v.marriage&&(!okDate(v.marriage)||v.marriage>today()||v.marriage<=v.birth)?'Please enter a valid date of marriage (after your date of birth, not in the future).':!b.agree?'Please accept the Privacy Notice to register.':'';
  if(err)return bad(err);
  try{await rpc(env,'member_register',{p_branch:+v.branch,p_name:v.name,p_phone:v.phone,p_password:v.pw,p_address:v.address,p_birth:v.birth,p_marriage:v.marriage||null,p_department:v.dept||null,p_country_code:cc,p_preferred_language:prefLang})}
  catch(e){return bad(e.code==='23505'?`This number (${v.phone}) is already registered. Try signing in instead.`:'Could not register. Please try again or contact the church office.')}
  return json({ok:true})}

 /* ---- signed-in member endpoints ---- */
 const mid=await who(env,req);if(!mid)return bad('Please sign in.',401);
 const me=(await sb(env,`members?id=eq.${mid}&select=*,branches(name)`))[0];if(!me)return json({error:'Please sign in.'},401,CLEAR);
 const B=me.branch_id,D=today();
 if(!await featOn(env,'app.member',B))return bad('This app is currently disabled.',403);
 const feats=await myFeats(env,B);
 const fOn=k=>feats[k]!==false;
 const brList=await sb(env,'branches?select=id,name,kind,parent_id,country_code,currency_code,default_lang').catch(()=>[]);
 const brSelf=(brList||[]).find(x=>x.id===B)||{};
 const bCc=brSelf.country_code||'ZM',bCur=brSelf.currency_code||countryOf(bCc).currency,bLang=brSelf.default_lang||'en';
 if(p==='/api/member/count')return json({unread:fOn('member.menu.alerts')?(await sb(env,`notifications?member_id=eq.${mid}&is_read=eq.false&select=id`)).length:0});
 if(p==='/api/member/home'&&!post){
  const [events,programs,pl,pe,un,br,anns,engs,cDepts,dmRows,rRows,rtRows]=await Promise.all([
   fOn('member.menu.events')?sb(env,`events?event_date=gte.${D}&or=(branch_id.is.null,branch_id.eq.${B})&order=event_date.asc`):Promise.resolve([]),
   fOn('member.menu.pledges')?sb(env,`programs?${wherePrograms(B,D)}&order=id.desc`):Promise.resolve([]),
   fOn('member.menu.pledges')?sb(env,`pledges?member_id=eq.${mid}&select=id,amount,programs(title),pledge_payments(amount)&order=id.desc`):Promise.resolve([]),
   sb(env,`people?member_id=eq.${mid}&select=id`),
   fOn('member.menu.alerts')?sb(env,`notifications?member_id=eq.${mid}&is_read=eq.false&select=id`):Promise.resolve([]),
   brandOf(env,B,me.branches.name),
   fOn('feature.announcements')?sb(env,`announcements?or=(branch_id.is.null,branch_id.eq.${B})&or=(expires_at.is.null,expires_at.gte.${D})&order=id.desc`).catch(()=>[]):Promise.resolve([]),
   fOn('feature.engagement_banns')?sb(env,'engagements?status=eq.active&order=announcement_date.desc,id.desc').catch(()=>[]):Promise.resolve([]),
   sb(env,'church_departments?order=id.asc').catch(()=>[]),
   sb(env,'department_members?select=department_id,person_id').catch(()=>[]),
   sb(env,'department_rosters?select=id,department_id,lead_person_id').catch(()=>[]),
   sb(env,'department_roster_tasks?select=roster_id,person_id').catch(()=>[])]);
  const peId=pe[0]?.id||null;
  const dmDepts=new Set((dmRows||[]).filter(m=>peId&&m.person_id===peId).map(m=>m.department_id));
  const rtSet=new Set((rtRows||[]).filter(t=>peId&&t.person_id===peId).map(t=>t.roster_id));
  const rDepts=new Set((rRows||[]).filter(r=>peId&&(r.lead_person_id===peId||rtSet.has(r.id))).map(r=>r.department_id));
  const myDepts=(cDepts||[]).filter(d=>{
   if(d.branch_id!==null&&d.branch_id!==B)return false;
   if(peId&&(d.head_person_id===peId||d.assistant_person_id===peId||dmDepts.has(d.id)||rDepts.has(d.id)))return true;
   if(me.department){
    const reg=String(me.department).trim().toLowerCase(),dn=String(d.name||'').trim().toLowerCase();
    return dn===reg||dn.includes(reg);
   }
   return false;
  });
  const canManageDepts=!!(peId&&myDepts.some(d=>d.head_person_id===peId||d.assistant_person_id===peId));
  const bnMap=Object.fromEntries((brList||[]).map(x=>[x.id,unitLabel(x)]));
  const visEng=(engs||[]).filter(e=>e.branch_id===null||kidsOf(brList||[],e.branch_id).includes(B)).map(e=>({id:e.id,branch_id:e.branch_id,branch_label:e.branch_id?(bnMap[e.branch_id]||br.branch):'Church-Wide',groom_name:e.groom_name,bride_name:e.bride_name,announcement_date:e.announcement_date,banns_days:e.banns_days,notice_text:e.notice_text}));
  let services=[];
  if(pe[0]&&fOn('feature.self_checkin')){const sv=await sb(env,`services?branch_id=eq.${B}&service_date=eq.${D}&is_open=eq.true`);
   if(sv.length){const at=await sb(env,`attendance?person_id=eq.${pe[0].id}&service_id=in.(${sv.map(s=>s.id).join(',')})&select=service_id`),h=new Set(at.map(a=>a.service_id));services=sv.map(s=>({id:s.id,type:s.service_type,here:h.has(s.id)}))}}
  const memMods=await modulesForWorker(env,{assets:false},feats,B,false);
  return json({me:{name:me.full_name,phone:me.phone||'',branch:br.branch,centre:br.centre,brand:br.brand,branch_id:B,person_id:peId,country_code:validCountry(me.country_code,bCc),unit_country_code:bCc,currency_code:bCur,preferred_language:validLang(me.preferred_language,bLang),default_lang:bLang,mustChange:me.must_change,dept_count:myDepts.length,can_manage_depts:canManageDepts},today:D,events,programs,services,unread:un.length,features:feats,modules:memMods,units:(brList||[]).map(normUnit),
   announcements:(anns||[]).map(a=>({...a,branch_label:a.branch_id?(bnMap[a.branch_id]||br.branch):'All branches'})),
   engagements:visEng,
   pledges:pl.map(x=>({id:x.id,title:x.programs.title,amount:+x.amount,paid:x.pledge_payments.reduce((a,y)=>a+Number(y.amount),0),currency_code:bCur}))})}
 if(p==='/api/member/departments'&&!post){
  const dbUse=(path,o)=>sb(env,path,o),bMap=new Map((brList||[]).map(x=>[x.id,normUnit(x)]));
  const [intl,peRows]=await Promise.all([getIntl(dbUse),sb(env,`people?member_id=eq.${mid}&select=id,branch_id,full_name`).catch(()=>[])]);
  const pe=peRows?.[0]||null,peId=pe?.id||null;
  const ctx=await loadDeptContext(env,dbUse,bMap,intl);
  const myRawDepts=ctx.depts.filter(d=>{
   if(d.branch_id!==null&&d.branch_id!==B)return false;
   if(peId&&(d.head_person_id===peId||d.assistant_person_id===peId||(d.member_ids||[]).includes(peId)))return true;
   if(peId&&(d.rosters||[]).some(r=>r.lead_person_id===peId||(r.tasks||[]).some(t=>t.person_id===peId)))return true;
   if(me.department){
    const reg=String(me.department).trim().toLowerCase(),dn=String(d.name||'').trim().toLowerCase();
    return dn===reg||dn.includes(reg);
   }
   return false;
  });
  const branchEvents=ctx.evs.filter(e=>(e.branch_id===B||e.branch_id===null)&&String(e.event_date||'')>=D);
  const branchPrograms=ctx.prs.filter(g=>g.active!==false&&(g.branch_id===B||g.branch_id===null)&&(!g.deadline||String(g.deadline)>=D));
  const branchServices=ctx.svs.filter(s=>s.branch_id===B&&String(s.service_date||'')>=D);
  const depts=myRawDepts.map(d=>{
   const isHead=!!(peId&&d.head_person_id===peId),isAsst=!!(peId&&d.assistant_person_id===peId),canManage=isHead||isAsst;
   const defaultHead=d.head_name&&d.head_name!=='Unassigned'?`${d.head_name} (Head)`:'';
   const defaultAsst=d.assistant_name&&d.assistant_name!=='Unassigned'?`${d.assistant_name} (Assistant)`:'';
   const defaultLeadSummary=[defaultHead,defaultAsst].filter(Boolean).join(' & ')||'Department Leadership';
   const schedMap=new Map();
   for(const r of (d.rosters||[])){
    const hasExp=!!r.lead_person_id;
    const key=(r.target_type&&r.target_type!=='custom'&&r.target_id)?`${r.target_type}:${r.target_id}`:`roster:${r.id}`;
    schedMap.set(key,{
     id:key,roster_id:r.id,target_type:r.target_type||'custom',target_id:r.target_id||null,
     title:r.day_label||'Scheduled Duty',duty_date:r.duty_date,duty_date_fmt:r.duty_date_fmt||formatDateDDMMYYYY(r.duty_date),
     day_short:r.day_short||formatShortDayDate(r.duty_date),start_time:r.start_time||'09:00',
     has_explicit_lead:hasExp,effective_lead_mode:hasExp?'assigned':'default_leaders',
     assigned_lead_person_id:hasExp?r.lead_person_id:null,assigned_lead_name:hasExp?r.lead_name:null,
     assigned_by:hasExp?(r.assigned_by||'Church Administration'):null,
     default_lead_summary:defaultLeadSummary,default_head_name:d.head_name||'Unassigned',default_assistant_name:d.assistant_name||'Unassigned',
     tasks:(r.tasks||[]).map(tk=>({id:tk.id,person_id:tk.person_id||null,full_name:tk.full_name,task_title:tk.task_title,reporting_time:tk.reporting_time||''}))
    });
   }
   const pushFallbackTarget=(tp,tid,title,date,time,venue)=>{
    if(!date||String(date)<D)return;
    const key=`${tp}:${tid}`;
    if(schedMap.has(key))return;
    schedMap.set(key,{
     id:key,roster_id:null,target_type:tp,target_id:tid,title,duty_date:date,
     duty_date_fmt:formatDateDDMMYYYY(date),day_short:formatShortDayDate(date),start_time:time||'09:00',venue:venue||'',
     has_explicit_lead:false,effective_lead_mode:'default_leaders',
     assigned_lead_person_id:null,assigned_lead_name:null,assigned_by:null,
     default_lead_summary:defaultLeadSummary,default_head_name:d.head_name||'Unassigned',default_assistant_name:d.assistant_name||'Unassigned',
     tasks:[]
    });
   };
   for(const ev of branchEvents)pushFallbackTarget('event',ev.id,ev.title,ev.event_date,ev.event_time,ev.location);
   for(const pr of branchPrograms)pushFallbackTarget('program',pr.id,pr.title,pr.start_date||pr.deadline||D,pr.start_time,pr.location);
   for(const sv of branchServices)pushFallbackTarget('service',sv.id,`${sv.service_type} (${bMap.get(B)?.label||me.branches.name})`,sv.service_date,sv.service_time,bMap.get(B)?.label||me.branches.name);
   const duty_schedule=[...schedMap.values()].sort((x,y)=>String(x.duty_date||'').localeCompare(String(y.duty_date||''))||String(x.start_time||'').localeCompare(String(y.start_time||'')));
   const safeFellow=(d.fellow_members||[]).map(fm=>({
    person_id:fm.person_id,full_name:fm.full_name,is_head:!!fm.is_head,is_assistant:!!fm.is_assistant,
    role:fm.is_head?'Department Head':(fm.is_assistant?'Assistant Head':'Department Member'),
    country_code:fm.country_code,preferred_language:fm.preferred_language,branch_label:fm.branch_label,
    ...(canManage?{phone:fm.phone,email:fm.email}:{})
   }));
   const safeRosters=(d.rosters||[]).map(r=>({
    ...r,
    lead_phone:canManage?r.lead_phone:null,lead_raw_phone:null,lead_email:null,
    tasks:(r.tasks||[]).map(tk=>({id:tk.id,person_id:tk.person_id||null,full_name:tk.full_name,task_title:tk.task_title,reporting_time:tk.reporting_time||''}))
   }));
   return{...d,fellow_members:safeFellow,recipients:canManage?d.recipients:safeFellow,rosters:safeRosters,duty_schedule,my_role:isHead?'head':(isAsst?'assistant':'member'),is_head:isHead,is_assistant:isAsst,can_manage_roster:canManage};
  });
  const deptIds=new Set(depts.map(d=>d.id));
  const canManageAny=depts.some(d=>d.can_manage_roster);
  const allowedPersonIds=new Set();
  for(const d of depts){for(const rec of d.fellow_members||[]){if(rec.person_id)allowedPersonIds.add(rec.person_id)}}
  const people=canManageAny?ctx.ps.filter(x=>x.branch_id===B||allowedPersonIds.has(x.id)).map(x=>({id:x.id,full_name:x.full_name,branch_id:x.branch_id,bn:bMap.get(x.branch_id)?.label||'',phone:x.phone||'',country_code:x.country_code||bCc,preferred_language:x.preferred_language||bLang})):[];
  const targets=canManageAny?[
   ...ctx.evs.filter(e=>e.branch_id===B||e.branch_id===null).map(e=>({target_type:'event',target_id:e.id,title:e.title,start_date:e.event_date,start_time:e.event_time||'09:00',branch_id:e.branch_id})),
   ...ctx.prs.filter(g=>g.branch_id===B||g.branch_id===null).map(g=>({target_type:'program',target_id:g.id,title:g.title,start_date:g.start_date||g.deadline||D,start_time:g.start_time||'09:00',branch_id:g.branch_id})),
   ...ctx.svs.filter(s=>s.branch_id===B).map(s=>({target_type:'service',target_id:s.id,title:`${s.service_type} (${bMap.get(B)?.label||me.branches.name})`,start_date:s.service_date,start_time:s.service_time||'09:00',branch_id:s.branch_id}))
  ]:[];
  const schedules=ctx.assigns.filter(a=>deptIds.has(a.department_id)).map(a=>ctx.hydrateAssignment(a)).filter(Boolean).map(s=>canManageAny?s:{...s,recipients:undefined});
  const dispatches=(await sb(env,'dept_sms_dispatches?order=id.desc&limit=40').catch(()=>[]))||[];
  return json({me:{id:mid,person_id:peId,name:me.full_name,branch_id:B,branch:unitLabel(brSelf)||me.branches.name,country_code:validCountry(me.country_code,bCc),preferred_language:validLang(me.preferred_language,bLang),can_manage_any:canManageAny},today:D,departments:depts,targets,people,schedules,dispatches:dispatches.filter(x=>x.department_id&&deptIds.has(x.department_id)).map(x=>({...x,department_name:ctx.deptMap.get(x.department_id)?.name||'Department'})),smsEnabled:await smsOn(env,B),deptSmsSettings:ctx.cfg})}
 if(post&&p==='/api/member/department-roster'){
  const dbUse=(path,o)=>sb(env,path,o),bMap=new Map((brList||[]).map(x=>[x.id,normUnit(x)]));
  const [intl,peRows]=await Promise.all([getIntl(dbUse),sb(env,`people?member_id=eq.${mid}&select=id,branch_id,full_name`).catch(()=>[])]);
  const pe=peRows?.[0]||null;
  if(!pe)return bad('Your member profile is not linked to a branch directory record.',403);
  const ctx=await loadDeptContext(env,dbUse,bMap,intl);
  let targetDept=null;
  if(b.a==='roster_save'){targetDept=ctx.deptMap.get(+b.department_id)}
  else if(b.a==='roster_copy'){const src=ctx.rosters.find(r=>r.id===+b.source_id);targetDept=src&&ctx.deptMap.get(src.department_id)}
  else if(b.a==='roster_delete'){const r=ctx.rosters.find(x=>x.id===+b.id);targetDept=r&&ctx.deptMap.get(r.department_id)}
  else if(b.a==='simulate_sms'||b.a==='trigger_sms'){const a=ctx.assigns.find(x=>x.id===+b.id);targetDept=a&&ctx.deptMap.get(a.department_id)}
  else return bad('Bad request');
  if(!targetDept)return bad('Department or roster record not found.',404);
  if(targetDept.branch_id!==null&&targetDept.branch_id!==B)return bad('You can only manage duty rosters in your own branch or centre.',403);
  const isHead=targetDept.head_person_id===pe.id,isAsst=targetDept.assistant_person_id===pe.id;
  if(!isHead&&!isAsst)return bad('Only the Department Head or Assistant Department Head can manage this duty roster.',403);
  const roleTitle=isHead?'Department Head':'Assistant Head',assignedBy=`${me.full_name} (${roleTitle})`,tag='member:'+mid;
  const deptAllowedIds=new Set([...(targetDept.member_ids||[]),...(targetDept.head_person_id?[targetDept.head_person_id]:[]),...(targetDept.assistant_person_id?[targetDept.assistant_person_id]:[])].map(Number).filter(Boolean));
  const allowedPerson=pid=>{const x=ctx.pMap.get(pid);return x&&(x.branch_id===B||deptAllowedIds.has(x.id))?x:null};
  if(b.a==='roster_save'){
   const dt=String(b.duty_date||'').trim();if(!okDate(dt))return bad('Choose a valid duty date.');
   const tm=String(b.start_time||'09:00').slice(0,5);if(!/^\d{2}:\d{2}$/.test(tm))return bad('Enter a valid start time (HH:MM).');
   const tType=['event','program','service','custom'].includes(b.target_type)?b.target_type:'custom',tId=b.target_id?+b.target_id:null;
   const dayLabel=String(b.day_label||'').trim().slice(0,120)||'Scheduled Duty';
   const lead=allowedPerson(+b.lead_person_id);
   if(!lead){
    if(ctx.pMap.has(+b.lead_person_id))return bad('You can only assign a Duty Lead from your own branch or department.',403);
    return bad('Choose the Person in Charge for this duty day.');
   }
   const rawTasks=Array.isArray(b.tasks)?b.tasks:[],cleanTasks=[];
   for(let i=0;i<rawTasks.length;i++){
    const t=rawTasks[i]||{},pid=+t.person_id;if(!pid)continue;
    const tPe=allowedPerson(pid);
    if(!tPe){
     if(ctx.pMap.has(pid))return bad('You can only assign tasks to members of your own branch or department.',403);
     continue;
    }
    const title=String(t.task_title||'').trim().slice(0,200),rep=String(t.reporting_time||'').trim().slice(0,5);
    if(!title)continue;
    if(rep&&!/^\d{2}:\d{2}$/.test(rep))return bad('Enter a valid arrival time (HH:MM) or leave it blank.');
    cleanTasks.push({person_id:tPe.id,member_id:tPe.member_id||null,full_name:tPe.full_name,phone:tPe.phone||null,email:tPe.email||null,task_title:title,reporting_time:rep,sort_order:i});
   }
   if(!cleanTasks.length)return bad('Add at least one member duty assignment for this day.');
   const notes=String(b.notes||'').trim().slice(0,400);
   const ex=(b.id?ctx.rosters.find(r=>r.id===+b.id&&r.department_id===targetDept.id):null)||ctx.rosters.find(r=>r.department_id===targetDept.id&&r.duty_date===dt&&r.target_type===tType&&Number(r.target_id||0)===Number(tId||0));
   const rosterRow={department_id:targetDept.id,branch_id:targetDept.branch_id,duty_date:dt,day_label:dayLabel,target_type:tType,target_id:tId,start_time:tm,lead_person_id:lead.id,lead_name:lead.full_name,lead_phone:lead.phone||null,assigned_by:assignedBy,assigned_by_role:roleTitle,notes,updated_at:new Date().toISOString()};
   let rosterId=ex?.id||null;
   if(ex)await sb(env,`department_rosters?id=eq.${ex.id}`,{m:'PATCH',b:rosterRow,prefer:'return=minimal'});
   else{const ins=(await sb(env,'department_rosters',{m:'POST',b:{...rosterRow,created_by:tag},prefer:'return=representation'}))?.[0];rosterId=ins?.id}
   if(rosterId){await sb(env,`department_roster_tasks?roster_id=eq.${rosterId}`,{m:'DELETE',prefer:'return=minimal'}).catch(()=>{});await sb(env,'department_roster_tasks',{m:'POST',b:cleanTasks.map(t=>({...t,roster_id:rosterId})),prefer:'return=minimal'})}
   await sb(env,'audit_log',{m:'POST',b:{actor:tag,action:'dept_roster_updated_by_lead',detail:`${targetDept.name} · ${dt} (${dayLabel}) · Lead: ${lead.full_name} · ${cleanTasks.length} task(s) · by ${assignedBy}`,ip},prefer:'return=minimal'}).catch(()=>{});
   return json({ok:true,id:rosterId,message:`Duty roster ${ex?'updated':'saved'} for ${formatDateDDMMYYYY(dt)} (${assignedBy}).`})}
  if(b.a==='roster_copy'){
   const src=ctx.rosters.find(r=>r.id===+b.source_id&&r.department_id===targetDept.id);if(!src)return bad('Source roster not found.',404);
   const dt=String(b.target_date||'').trim();if(!okDate(dt))return bad('Choose a valid target date.');
   const tm=String(b.start_time||src.start_time||'09:00').slice(0,5);if(!/^\d{2}:\d{2}$/.test(tm))return bad('Enter a valid start time (HH:MM).');
   const tType=b.target_type&&['event','program','service','custom'].includes(b.target_type)?b.target_type:'custom',tId=b.target_id?+b.target_id:null,dayLabel=String(b.day_label||src.day_label||'Scheduled Duty').trim().slice(0,120);
   const ex=ctx.rosters.find(r=>r.department_id===targetDept.id&&r.duty_date===dt&&r.target_type===tType&&Number(r.target_id||0)===Number(tId||0));
   const rosterRow={department_id:targetDept.id,branch_id:targetDept.branch_id,duty_date:dt,day_label:dayLabel,target_type:tType,target_id:tId,start_time:tm,lead_person_id:src.lead_person_id,lead_name:src.lead_name,lead_phone:src.lead_phone||null,assigned_by:assignedBy,assigned_by_role:roleTitle,notes:src.notes||'',updated_at:new Date().toISOString()};
   let rosterId=ex?.id||null;
   if(ex)await sb(env,`department_rosters?id=eq.${ex.id}`,{m:'PATCH',b:rosterRow,prefer:'return=minimal'});
   else{const ins=(await sb(env,'department_rosters',{m:'POST',b:{...rosterRow,created_by:tag},prefer:'return=representation'}))?.[0];rosterId=ins?.id}
   if(rosterId){await sb(env,`department_roster_tasks?roster_id=eq.${rosterId}`,{m:'DELETE',prefer:'return=minimal'}).catch(()=>{});const cloned=(src.tasks||[]).map((t,i)=>({roster_id:rosterId,person_id:t.person_id||null,member_id:t.member_id||null,full_name:t.full_name,phone:t.raw_phone||t.phone||null,email:t.email||null,task_title:t.task_title,reporting_time:t.reporting_time||'',sort_order:i}));if(cloned.length)await sb(env,'department_roster_tasks',{m:'POST',b:cloned,prefer:'return=minimal'})}
   await sb(env,'audit_log',{m:'POST',b:{actor:tag,action:'dept_roster_updated_by_lead',detail:`Copied ${targetDept.name}: ${src.duty_date} -> ${dt} · by ${assignedBy}`,ip},prefer:'return=minimal'}).catch(()=>{});
   return json({ok:true,id:rosterId,message:`Roster copied to ${formatDateDDMMYYYY(dt)} (${assignedBy}).`})}
  if(b.a==='roster_delete'){
   const r=ctx.rosters.find(x=>x.id===+b.id&&x.department_id===targetDept.id);if(!r)return bad('Roster not found.',404);
   await sb(env,`department_rosters?id=eq.${r.id}`,{m:'DELETE',prefer:'return=minimal'});
   await sb(env,'audit_log',{m:'POST',b:{actor:tag,action:'dept_roster_updated_by_lead',detail:`Deleted ${targetDept.name} · ${r.duty_date} (${r.day_label}) · by ${assignedBy}`,ip},prefer:'return=minimal'}).catch(()=>{});
   return json({ok:true,message:'Duty roster day removed.'})}
  if(b.a==='simulate_sms'||b.a==='trigger_sms'){
   const a=ctx.assigns.find(x=>x.id===+b.id&&x.department_id===targetDept.id);if(!a)return bad('Duty assignment not found.',404);
   const res=await dispatchWorkerAssignment(env,dbUse,ctx,a,{simulated:b.a==='simulate_sms',by:assignedBy,ip});
   await sb(env,'audit_log',{m:'POST',b:{actor:tag,action:'dept_roster_updated_by_lead',detail:`SMS ${b.a==='simulate_sms'?'preview':'dispatch'} for ${targetDept.name} · ${res.dispatch.target_title} · by ${assignedBy}`,ip},prefer:'return=minimal'}).catch(()=>{});
   return json({ok:true,preview:res,message:`${b.a==='simulate_sms'?'Previewed':'Sent'} ${res.dispatch.cadence_kind==='urgent_30m'?'Final 30-Min Alert':'2-Day Reminder'} for ${res.dispatch.department_name} (${res.dispatch.recipients_count} recipients).`})}
  return bad('Bad request')}
 if(post&&p==='/api/member/profile'){
  if(!fOn('member.menu.account'))return bad('Account settings are currently disabled.',403);
  const cc=validCountry(b.country_code,validCountry(me.country_code,bCc));
  const lang=validLang(b.preferred_language,validLang(me.preferred_language,bLang));
  let newPhone=null;
  if(b.phone!==undefined&&String(b.phone).trim()!==''){
   const chk=validateE164(b.phone,cc);if(!chk.ok)return bad(chk.error);
   newPhone=chk.e164;
  }
  const patch={country_code:cc,preferred_language:lang,...(newPhone?{phone:newPhone}:{})};
  try{await sb(env,`members?id=eq.${mid}`,{m:'PATCH',b:patch,prefer:'return=minimal'})}
  catch(e){return bad(e.code==='23505'?`This number (${newPhone}) is already registered to another member.`:'Could not update profile.')}
  await sb(env,`people?member_id=eq.${mid}`,{m:'PATCH',b:patch,prefer:'return=minimal'}).catch(()=>{});
  await sb(env,'audit_log',{m:'POST',b:{actor:'member:'+mid,action:'member_profile_updated',detail:`Country=${cc}, Lang=${lang}${newPhone?', Phone='+newPhone:''}`,ip},prefer:'return=minimal'}).catch(()=>{});
  return json({ok:true,country_code:cc,preferred_language:lang,phone:newPhone||me.phone,message:'Profile & language preferences saved.'})}
 if(post&&p==='/api/member/engagement-feedback'){
  if(!fOn('feature.engagement_banns'))return bad('Engagement notices and confidential feedback are currently disabled.',403);
  const [engRows,pe]=await Promise.all([
   sb(env,`engagements?id=eq.${+b.engagement_id||0}&status=eq.active`).catch(()=>[]),
   sb(env,`people?member_id=eq.${mid}&select=id`).catch(()=>[])
  ]);
  const eng=engRows?.[0];
  if(!eng||(eng.branch_id!==null&&!kidsOf(brList||[],eng.branch_id).includes(B)))return bad('Engagement notice not found.',404);
  const txt=String(b.message||'').trim().slice(0,2000);
  if(!txt)return bad('Please enter your confidential message before submitting.');
  await sb(env,'engagement_feedback',{m:'POST',b:{engagement_id:eng.id,branch_id:eng.branch_id??B,submitted_by_person_id:pe?.[0]?.id||null,submitted_by_member_id:mid,submitted_by_name:me.full_name,submitted_by_phone:me.phone,is_confidential:!!b.is_confidential,message:txt,status:'new'},prefer:'return=minimal'});
  return json({ok:true,message:'Confidential message received by church leadership. Thank you.'})}
 if(p==='/api/member/alerts'&&!post){
  if(!fOn('member.menu.alerts'))return bad('Alerts are currently disabled.',403);
  const items=await sb(env,`notifications?member_id=eq.${mid}&order=id.desc&limit=50`);
  await sb(env,`notifications?member_id=eq.${mid}&is_read=eq.false`,{m:'PATCH',b:{is_read:true},prefer:'return=minimal'});return json({items})}
 if(post&&p==='/api/member/checkin'){
  if(!fOn('feature.self_checkin'))return bad('Self check-in is currently disabled.',403);
  const sv=(await sb(env,`services?id=eq.${+b.id||0}&branch_id=eq.${B}&service_date=eq.${D}&is_open=eq.true`))[0],pe=(await sb(env,`people?member_id=eq.${mid}&select=id`))[0];
  if(!sv||!pe)return bad('This service is not open for check-in.');
  await sb(env,'attendance?on_conflict=service_id,person_id',{m:'POST',b:{service_id:sv.id,person_id:pe.id,via:'self'},prefer:'resolution=ignore-duplicates'});
  return json({ok:true,message:'You are checked in. God bless you!'})}
 if(post&&p==='/api/member/pledge'){
  if(!fOn('member.menu.pledges'))return bad('Pledges are currently disabled.',403);
  const amt=Math.round(parseFloat(b.amount)*100)/100,pr=(await sb(env,`programs?id=eq.${+b.program||0}&${wherePrograms(B,D)}`))[0];
  if(!pr||!(amt>=1&&amt<1e7))return bad('Choose a program and enter a valid amount.');
  const t=await rpc(env,'make_pledge',{p_member:mid,p_program:pr.id,p_amount:amt});
  return json({ok:true,message:`Thank you! Your pledge to ${pr.title} is now ${money(t)}.`})}
 if(p==='/api/member/giving'&&!post){
  if(!fOn('feature.receipts'))return bad('Receipts and statements are currently disabled.',403);
  const yr=/^\d{4}$/.test(q.year||'')?+q.year:+today().slice(0,4);
  const pVars=phoneSearchVariants(me.phone,validCountry(me.country_code,bCc));
  const orConds=[`member_id.eq.${mid}`,...pVars.map(v=>`sender.eq.${encodeURIComponent(v)}`)].join(',');
  const [offs,pps,prof,txs,memMods]=await Promise.all([
   sb(env,`offerings?or=(${orConds})&order=created_at.desc,id.desc&limit=500`),
   sb(env,`pledge_payments?select=id,pledge_id,amount,offering_id,receipt_no,created_at,pledges!inner(member_id,programs(title))&pledges.member_id=eq.${mid}&order=created_at.desc,id.desc`),
   sb(env,"settings?key=eq.profile&select=value").catch(()=>[]),
   sb(env,`online_transactions?member_id=eq.${mid}&status=eq.succeeded&order=id.desc&limit=200`).catch(()=>[]),
   modulesForWorker(env,{assets:false},feats,B,false)
  ]);
  const bnMap=Object.fromEntries((brList||[]).map(x=>[x.id,unitLabel(x)]));
  const bMapM=new Map((brList||[]).map(x=>[x.id,normUnit(x)]));
  const br=await brandOf(env,B,me.branches?.name||'');
  const seenOff=new Set(),ppByOff=new Map(),txByOff=new Map();
  for(const pp of (pps||[]))if(pp.offering_id)ppByOff.set(pp.offering_id,pp);
  for(const tx of (txs||[]))if(tx.offering_id)txByOff.set(tx.offering_id,tx);
  const list=[];
  for(const o of (offs||[])){
   seenOff.add(o.id);
   const d=String(o.created_at||'').slice(0,10),tx=txByOff.get(o.id),bu=bMapM.get(o.branch_id);
   list.push({id:o.id,receipt_no:o.receipt_no||`KHI-${o.branch_id}-${d.slice(0,4)||today().slice(0,4)}-${String(o.id).padStart(4,'0')}`,
    date:d,created_at:o.created_at,branch:bnMap[o.branch_id]||br.branch,brand:o.branch_id===B?br.brand:(bnMap[o.branch_id]||''),
    country_code:bu?.country_code||bCc,currency_code:bu?.currency_code||bCur,
    type:o.type,category:o.category,amount:+o.amount,sender:o.sender||me.full_name,recorded_by:o.recorded_by||'',
    note:o.note||'',voided:!!o.voided,void_reason:o.void_reason||'',is_pledge:ppByOff.has(o.id),
    flw_ref:tx?.flw_ref||o.reference||null,payment_method:tx?.payment_method||null,account_masked:tx?.account_masked||null,
    provider_fee:tx?.provider_fee??null,vat_fee:tx?.vat_fee??null,dev_fee:tx?.dev_fee??null,total_charged:tx?.total_charged??null,net_settled:tx?.net_settled??null});
  }
  for(const pp of (pps||[])){
   if(pp.offering_id&&seenOff.has(pp.offering_id))continue;
   const d=String(pp.created_at||'').slice(0,10);
   list.push({id:'pp-'+pp.id,receipt_no:pp.receipt_no||`KHI-P-${d.slice(0,4)||today().slice(0,4)}-${String(pp.id).padStart(4,'0')}`,
    date:d,created_at:pp.created_at,branch:br.branch,brand:br.brand,country_code:bCc,currency_code:bCur,type:'physical',
    category:pp.pledges?.programs?.title||'Pledge payment',amount:+pp.amount,sender:me.full_name,
    recorded_by:'',note:'Pledge #'+pp.pledge_id,voided:false,void_reason:'',is_pledge:true});
  }
  list.sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));
  const yrSet=new Set([+today().slice(0,4),...list.map(x=>+String(x.date||'').slice(0,4)).filter(Boolean)]);
  const years=[...yrSet].sort((a,b)=>b-a);
  const stmtRows=list.filter(x=>!x.voided&&String(x.date||'').startsWith(String(yr)));
  const byType={},byMethod={physical:0,digital:0};
  let total=0;
  for(const r of stmtRows){total+=r.amount;byType[r.category]=(byType[r.category]||0)+r.amount;byMethod[r.type]=(byMethod[r.type]||0)+r.amount}
  return json({receipts:list,statement:{year:yr,years,rows:stmtRows,byType,byMethod,total,currency_code:bCur,member:{full_name:me.full_name,phone:me.phone,country_code:validCountry(me.country_code,bCc),preferred_language:validLang(me.preferred_language,bLang),currency_code:bCur,branch:br.branch,brand:br.brand},profile:prof?.[0]?.value||{}},features:feats,modules:memMods,units:(brList||[]).map(normUnit)})}
 if(p==='/api/member/online-giving'){
  const brId=b.branch_id?+b.branch_id:B;
  const brObj=(brList||[]).map(normUnit).find(x=>x.id===brId);
  if(!brObj)return bad('Choose a valid church unit.');
  if(!await stubOn(env,'stub.mobile_money',brId))return bad('Online Giving Gateway is currently disabled.',403);
  if(!post){
   const txs=await sb(env,`online_transactions?member_id=eq.${mid}&order=id.desc&limit=30`).catch(()=>[]);
   return json({enabled:true,units:(brList||[]).map(normUnit),methods:ONLINE_PAYMENT_METHODS,txs:txs||[]});
  }
  const method=String(b.payment_method||'').trim();
  if(!ONLINE_PAYMENT_METHODS.some(m=>m.id===method))return bad('Choose a valid payment method.');
  const gift=Math.round(parseFloat(b.gift_amount)*100)/100;
  if(!(gift>0&&gift<1e7))return bad('Enter a valid gift amount.');
  const tCc=brObj.country_code||'ZM',tCur=brObj.currency_code||'ZMW',mLang=validLang(me.preferred_language,bLang);
  let acctMasked='';
  if(method==='card'){
   const brand=['Visa','Mastercard'].includes(String(b.card_brand||'').trim())?String(b.card_brand).trim():'Visa';
   const last4=String(b.card_last4||'').replace(/\D/g,'').slice(-4);
   const exp=String(b.card_expiry||'').trim();
   if(last4.length!==4)return bad('Enter the last 4 digits of your card.');
   if(!/^(0[1-9]|1[0-2])\/\d{2}$/.test(exp))return bad('Enter a valid card expiry (MM/YY).');
   acctMasked=`${brand} •••• ${last4} (${exp})`;
  }else{
   const pCc=validCountry(b.phone_country_code,tCc);
   const chk=validateE164(b.phone||me.phone,pCc);
   if(!chk.ok)return bad(chk.error);
   acctMasked=maskPhone(chk.e164);
  }
  const pledgeId=b.pledge_id?+b.pledge_id:null;
  let pl=null,pr=null;
  if(pledgeId){
   pl=(await sb(env,`pledges?id=eq.${pledgeId}&member_id=eq.${mid}&select=id,amount,program_id,programs(title),pledge_payments(amount)`)).find(Boolean);
   if(!pl)return bad('Selected pledge was not found.',404);
   const paid=(pl.pledge_payments||[]).reduce((a,y)=>a+Number(y.amount),0);
   if(+pl.amount-paid<=0)return bad('That pledge is already fully paid.');
   pr=pl.programs;
  }
  const fees=computeOnlineGivingFees(gift,b.giver_covers_fees!==false);
  const cat=pr?.title?pr.title:(['Tithe','Offering','Thanksgiving','Seed','Building Fund'].includes(b.category)?b.category:'Offering');
  const flwRef=`FLW-KHI-${D.slice(0,4)}${String(Date.now()).slice(-4)}`;
  if(b.simulate==='fail'){
   const txFail=(await sb(env,'online_transactions',{m:'POST',b:{branch_id:brId,member_id:mid,pledge_id:pledgeId,category:cat,payment_method:method,account_masked:acctMasked,flw_ref:flwRef,currency_code:tCur,gift_amount:fees.giftAmount,provider_fee:fees.providerFee,vat_fee:fees.vatFee,dev_fee:fees.devFee,giver_covers_fees:fees.giverCoversFees,total_charged:fees.totalCharged,net_settled:fees.netSettled,status:'failed',receipt_no:null,offering_id:null,created_by:'member:'+mid},prefer:'return=representation'}))[0];
   await sb(env,'audit_log',{m:'POST',b:{actor:'member:'+mid,action:'online_giving_failed',detail:`${flwRef} ${money(fees.giftAmount,tCur)} (${method})`,ip},prefer:'return=minimal'}).catch(()=>{});
   return json({ok:false,status:'failed',transaction:txFail,message:`Payment ${flwRef} failed / declined in gateway simulation. No offering was recorded.`});
  }
  let off=null,receiptNo=null;
  if(pl){
   const paidAmt=+await rpc(env,'record_pledge_payment',{p_pledge:pl.id,p_amount:fees.giftAmount,p_by:'flutterwave',p_type:'digital'});
   if(!(paidAmt>0))return bad('That pledge is already fully paid.');
   const latest=(await sb(env,`pledge_payments?pledge_id=eq.${pl.id}&order=id.desc&limit=1`).catch(()=>[]))[0];
   receiptNo=latest?.receipt_no||`KHI-P-${D.slice(0,4)}-${pl.id}`;
   if(latest?.offering_id){
    await sb(env,`offerings?id=eq.${latest.offering_id}`,{m:'PATCH',b:{reference:flwRef},prefer:'return=minimal'}).catch(()=>{});
    off=(await sb(env,`offerings?id=eq.${latest.offering_id}`).catch(()=>[]))[0]||null;
   }
  }else{
   off=(await sb(env,'offerings',{m:'POST',b:{branch_id:brId,member_id:mid,type:'digital',category:cat,amount:fees.giftAmount,sender:me.full_name,reference:flwRef,note:`Online (${ONLINE_PAYMENT_METHODS.find(m=>m.id===method)?.label||method}) · ${flwRef}`,recorded_by:'flutterwave'},prefer:'return=representation'}))[0];
   receiptNo=off?.receipt_no;
  }
  const tx=(await sb(env,'online_transactions',{m:'POST',b:{branch_id:brId,member_id:mid,pledge_id:pledgeId,category:cat,payment_method:method,account_masked:acctMasked,flw_ref:flwRef,currency_code:tCur,gift_amount:fees.giftAmount,provider_fee:fees.providerFee,vat_fee:fees.vatFee,dev_fee:fees.devFee,giver_covers_fees:fees.giverCoversFees,total_charged:fees.totalCharged,net_settled:fees.netSettled,status:'succeeded',receipt_no:receiptNo,offering_id:off?.id||null,created_by:'member:'+mid},prefer:'return=representation'}))[0];
  await sb(env,'notifications',{m:'POST',b:{member_id:mid,message:`Online ${cat} gift of ${money(fees.giftAmount,tCur)} received (Ref: ${flwRef}, Receipt: ${receiptNo}).`},prefer:'return=minimal'}).catch(()=>{});
  if(me.phone&&await smsOn(env,brId)){
   const smsTxt=formatReceiptSms({lang:mLang,kind:pl?'pledge':'offering',receiptNo,category:cat,amountStr:money(fees.giftAmount,tCur),programTitle:pr?.title})+` [${flwRef}]`;
   await sendSms(env,{to:me.phone,message:smsTxt,kind:'online_receipt',branch_id:brId,by:'flutterwave',lang:mLang,recipient_name:me.full_name}).catch(()=>{});
  }
  await sb(env,'audit_log',{m:'POST',b:{actor:'member:'+mid,action:'online_giving_succeeded',detail:`${flwRef} ${money(fees.giftAmount,tCur)} (${method}, net ${money(fees.netSettled,tCur)})`,ip},prefer:'return=minimal'}).catch(()=>{});
  const brTx=await brandOf(env,brId,brObj.label||'');
  return json({ok:true,status:'succeeded',transaction:tx,receipt:{id:off?.id||tx?.id,receipt_no:receiptNo,date:D,created_at:tx?.created_at||new Date().toISOString(),branch:brTx.branch,brand:brTx.brand,country_code:tCc,currency_code:tCur,type:'digital',category:cat,amount:fees.giftAmount,sender:me.full_name,recorded_by:'Flutterwave Gateway',note:`${ONLINE_PAYMENT_METHODS.find(m=>m.id===method)?.label||method} · ${acctMasked}`,flw_ref:flwRef,provider_fee:fees.providerFee,vat_fee:fees.vatFee,dev_fee:fees.devFee,total_charged:fees.totalCharged,net_settled:fees.netSettled},message:`Thank you! Online payment confirmed (${receiptNo}).`})}
 if(post&&p==='/api/member/password'){
  if(!fOn('member.menu.account'))return bad('Account settings are currently disabled.',403);
  const n=String(b.new||'');
  if(n.length<6||n!==b.new2)return bad('New passwords must match and be 6+ characters.');
  if(!await rpc(env,'member_set_password',{p_id:mid,p_old:String(b.old||''),p_new:n}))return bad('Current password is wrong.');
  return json({ok:true,message:'Password changed.'})}
 return bad('Not found',404)}

/* ---- staff: secretary dashboard + 2FA OTP ---- */
async function staffRoute(req,env,p,q,b,ip){
 const post=req.method==='POST';
 if(p==='/api/staff/logout')return json({ok:true},200,CLEAR_S);
 if(p==='/api/staff/login'&&post){
  const un=String(b.username||'').trim().toLowerCase(),id='s:'+un,role=b.app==='superadmin'?'superadmin':b.app==='admin'?'admin':'secretary';
  try{
   if(await isLoginLocked(env,id,ip))return bad('Too many failed attempts. Please wait 15 minutes or ask the Super Admin to unlock.',429);
   const r=((await rpc(env,'staff_login',{p_username:un,p_password:String(b.password||''),p_role:role}))||[])[0];
   if(!r){await safeLoginFail(env,id,ip);return bad('Invalid login or account disabled.',401)}
   const st=(await sb(env,`staff?id=eq.${r.id}&select=id,branch_id,full_name,username,email,phone,country_code,preferred_language`))[0];
   if(!await featOn(env,'app.'+role,st?.branch_id||null))return bad('This app is currently disabled.',403);
   if(await featOn(env,'feature.login_otp',st?.branch_id||null)){
    let sLang=st?.preferred_language||'';
    if(!sLang){
     const [brRows,intl]=await Promise.all([st?.branch_id?sb(env,`branches?id=eq.${st.branch_id}&select=default_lang`).catch(()=>[]):Promise.resolve([]),getIntl((path,o)=>sb(env,path,o))]);
     sLang=brRows?.[0]?.default_lang||intl.defaultLang||'en';
    }
    const otpLang=validLang(sLang,'en');
    const code=randOtp();
    const challenge=await rpc(env,'create_login_otp',{p_role:role,p_user_id:r.id,p_code:code,p_ttl_seconds:600});
    let sentTo=null;
    if(await smsOn(env,st?.branch_id||null)&&st?.phone){
     const sr=await sendSms(env,{to:st.phone,message:formatOtpSms({lang:otpLang,code}),kind:'staff_otp',branch_id:st?.branch_id||null,by:role+':'+un});
     if(sr.ok)sentTo=maskPhone(sr.to||st.phone)}
    if(!sentTo)sentTo=await sendOtpEmail(env,st?.email,st?.full_name||un,role,code);
    return json({ok:true,otp_required:true,challenge,sent_to:sentTo})}
   await safeLoginClear(env,id);
   await sb(env,'audit_log',{m:'POST',b:{actor:role+':'+un,action:'login',ip},prefer:'return=minimal'}).catch(()=>{});
   return json({ok:true},200,await mkCookie(env,r.id,'khs'));
  }catch(err){
   return bad(err?.message||'Staff sign-in failed due to a database error.',err?.status>=400?err.status:500);
  }}
 if(p==='/api/staff/first-time-setup'&&post){
  const role=b.app==='superadmin'||!b.app?'superadmin':b.app==='admin'?'admin':'secretary';
  if(role!=='superadmin')return bad('First-time setup is only available for Super Admin.',403);
  const un=String(b.username||'').trim().toLowerCase(),lockKey='s:'+(un||'superadmin');
  try{
   if(await isLoginLocked(env,lockKey,ip))return bad('Too many failed attempts. Please wait 15 minutes or ask the Super Admin to unlock.',429);
   const res=((await rpc(env,'staff_first_time_setup',{p_username:un||null,p_role:'superadmin'}))||[])[0];
   if(!res||!res.ok)return bad(res?.err||'Setup already completed — please sign in with your password',403);
   if(!await featOn(env,'app.superadmin',res.branch_id||null))return bad('This app is currently disabled.',403);
   await safeLoginClear(env,'s:'+String(res.username||un).toLowerCase());
   await sb(env,'audit_log',{m:'POST',b:{actor:'superadmin:'+res.username,action:'first_time_setup',ip},prefer:'return=minimal'}).catch(()=>{});
   return json({ok:true,must_change_password:true,username:res.username},200,await mkCookie(env,res.id,'khs'));
  }catch(err){
   return bad(err?.message||'First-time setup failed due to a database error.',err?.status>=400?err.status:500);
  }}
 if(p==='/api/staff/otp'&&post){
  const vr=(await rpc(env,'verify_login_otp',{p_token:String(b.challenge||''),p_code:String(b.code||'')}))[0];
  if(!vr||!vr.ok){
   if(vr?.user_id){const st=(await sb(env,`staff?id=eq.${vr.user_id}&select=username`).catch(()=>[]))[0];if(st)await safeLoginFail(env,'s:'+st.username.toLowerCase(),ip)}
   return bad(vr?.err||'Invalid verification code.',401)}
  const st=(await sb(env,`staff?id=eq.${vr.user_id}&active=eq.true&select=id,role,branch_id,username`))[0];
  if(!st||st.role!==vr.role)return bad('Invalid login or account disabled.',401);
  const id='s:'+st.username.toLowerCase();
  if(await isLoginLocked(env,id,ip))return bad('Too many failed attempts. Please wait 15 minutes or ask the Super Admin to unlock.',429);
  if(!await featOn(env,'app.'+st.role,st.branch_id||null))return bad('This app is currently disabled.',403);
  await safeLoginClear(env,id);
  await sb(env,'audit_log',{m:'POST',b:{actor:st.role+':'+st.username,action:'login_otp',ip},prefer:'return=minimal'});
  return json({ok:true},200,await mkCookie(env,st.id,'khs'))}
 const sid=await who(env,req,'khs');if(!sid)return bad('Please sign in.',401);
 const me=(await sb(env,`staff?id=eq.${sid}&active=eq.true&select=*,branches(name)`))[0];
 if(!me||me.role!=='secretary')return json({error:'Please sign in.'},401,CLEAR_S);
 const B=me.branch_id,by=me.username,tag='secretary:'+by;
 if(!await featOn(env,'app.secretary',B))return bad('This app is currently disabled.',403);
 const grantor=me.delegated_by
  ?(await sb(env,`staff?id=eq.${me.delegated_by}&select=id,role,active,privileges,full_name`).catch(()=>[]))[0]||null
  :null;
 const effPrivs=effectiveSecretaryPrivileges(me,grantor);
 const canSec=k=>effPrivs.includes(k);
 const needSec=k=>{if(!canSec(k))throw Object.assign(new Error('You do not have permission for that.'),{status:403,public:true})};
 const canVoid=me.slot==='main'||canSec('void');
 const canBasicReports=me.slot==='main'||canSec('reports');
 const canFullReports=canSec('reports');
 const delegatedByName=effPrivs.length?(me.delegated_by_name||grantor?.full_name||'Branch Admin'):null;
 const brRow=(await sb(env,`branches?id=eq.${B}&select=id,name,kind,parent_id,is_main,country_code,currency_code,default_lang`).catch(()=>[]))[0]||{};
 const unitObj=normUnit({id:B,name:brRow.name||me.branches?.name||'',kind:brRow.kind||'fellowship',parent_id:brRow.parent_id||null,is_main:!!brRow.is_main,country_code:brRow.country_code||'ZM',currency_code:brRow.currency_code,default_lang:brRow.default_lang||'en'});
 const unitList=[unitObj];
 const bCc=unitObj.country_code||'ZM',bCur=unitObj.currency_code||countryOf(bCc).currency,bLang=unitObj.default_lang||'en';
 const feats=await myFeats(env,B),fOn=k=>feats[k]!==false;
 const auditSec=(action,detail='')=>sb(env,'audit_log',{m:'POST',b:{actor:tag,action,detail:String(detail||''),ip},prefer:'return=minimal'});
 const feed=async()=>{const [totals,recent]=await Promise.all([rpc(env,'branch_totals',{p_branch:B}),sb(env,`offerings?branch_id=eq.${B}&order=id.desc&limit=40`)]);
  const t=k=>totals.find(x=>x.type===k)||{today:0,month:0};
  return{totals:{pToday:+t('physical').today,dToday:+t('digital').today,month:+t('physical').month+ +t('digital').month},recent:(recent||[]).map(x=>({...x,country_code:bCc,currency_code:bCur}))}};
 const getThreshold=async()=>{const s=(await sb(env,"settings?key=eq.approval_threshold&select=value").catch(()=>[]))[0];const n=Number(s?.value?.amount);return Number.isFinite(n)&&n>=0?n:500};
 if(p==='/api/staff/feed')return json(await feed());
 if(post&&p==='/api/staff/profile'){
  const lang=validLang(b.preferred_language,validLang(me.preferred_language,bLang));
  const cc=b.country_code?validCountry(b.country_code,bCc):validCountry(me.country_code,bCc);
  await sb(env,`staff?id=eq.${me.id}`,{m:'PATCH',b:{preferred_language:lang,country_code:cc},prefer:'return=minimal'});
  await auditSec('staff_profile_updated',`Lang=${lang}, Country=${cc}`).catch(()=>{});
  return json({ok:true,preferred_language:lang,country_code:cc,message:'Preferences saved.'})}
 if(p==='/api/staff/home'&&!post){
  const D=today();
  const [fd,ow,br,thr,reqs,anns,brs]=await Promise.all([feed(),rpc(env,'owing_pledges',{p_branch:B}),brandOf(env,B,me.branches?.name||''),getThreshold(),canVoid&&fOn('feature.two_step_approval')?sb(env,`approval_requests?branch_id=eq.${B}&status=eq.pending&order=id.desc`).catch(()=>[]):Promise.resolve([]),
   fOn('feature.announcements')?sb(env,`announcements?or=(branch_id.is.null,branch_id.eq.${B})&or=(expires_at.is.null,expires_at.gte.${D})&order=id.desc`).catch(()=>[]):Promise.resolve([]),
   fOn('feature.announcements')?sb(env,'branches?select=id,name,kind').catch(()=>[]):Promise.resolve([])]);
  const bnMap=Object.fromEntries((brs||[]).map(x=>[x.id,unitLabel(x)]));
  return json({me:{name:me.full_name,branch:br.branch,centre:br.centre,brand:br.brand,country_code:validCountry(me.country_code,bCc),unit_country_code:bCc,currency_code:bCur,preferred_language:validLang(me.preferred_language,bLang),default_lang:bLang,slot:me.slot,canVoid,canBasicReports,canFullReports,privileges:effPrivs,delegated_by_name:delegatedByName,delegable:SECRETARY_DELEGABLE},features:feats,threshold:thr,
   announcements:(anns||[]).map(a=>({...a,branch_label:a.branch_id?(bnMap[a.branch_id]||br.branch):'All branches'})),
   approvals:(reqs||[]).map(r=>({...r,currency_code:bCur,isMine:r.requested_by===tag||(r.requested_by_staff_id!=null&&r.requested_by_staff_id===me.id)})),...fd,owing:(ow||[]).map(x=>({...x,currency_code:bCur}))})}
 if(p==='/api/staff/receipt'&&!post){
  if(!fOn('feature.receipts'))return bad('Receipts are currently disabled.',403);
  const [o,br,prof]=await Promise.all([sb(env,`offerings?id=eq.${+q.id||0}&branch_id=eq.${B}`),brandOf(env,B,me.branches?.name||''),sb(env,"settings?key=eq.profile&select=value").catch(()=>[])]);
  if(!o?.[0])return bad('Receipt not found.',404);
  const row=o[0];
  return json({receipt:{...row,amount:+row.amount,branch:br.branch,brand:br.brand,country_code:bCc,currency_code:bCur,date:String(row.created_at||'').slice(0,10)},church:prof?.[0]?.value||{}})}
 if(post&&p==='/api/staff/cash'){
  const a=Math.round(parseFloat(b.amount)*100)/100,cat=['Offering','Tithe','Seed','Thanksgiving','Building Fund'].includes(b.category)?b.category:'Offering';
  if(!(a>0&&a<1e7))return bad('Enter a valid amount.');
  const senderStr=String(b.sender||'').trim().slice(0,120)||null;
  let midLink=b.member_id?+b.member_id:null,memPhone=null,memLang=bLang;
  if(!midLink&&senderStr){
   const ph=phoneN(senderStr,bCc);
   if(ph.length>=7){
    const branchMems=await sb(env,`members?branch_id=eq.${B}&select=id,phone,preferred_language,country_code`).catch(()=>[]);
    const mm=(branchMems||[]).find(x=>phoneMatches(x.phone,senderStr,bCc))||null;
    if(mm){midLink=mm.id;memPhone=mm.phone;memLang=validLang(mm.preferred_language,bLang)}
   }
  }
  else if(midLink){const mm=(await sb(env,`members?id=eq.${midLink}&select=phone,preferred_language,country_code`).catch(()=>[]))[0];if(mm){memPhone=mm.phone;memLang=validLang(mm.preferred_language,bLang)}}
  if(!memPhone&&b.phone)memPhone=smsPhone(b.phone,bCc);
  if(!memPhone&&senderStr)memPhone=smsPhone(senderStr,bCc);
  const ins=(await sb(env,'offerings',{m:'POST',b:{branch_id:B,type:'physical',category:cat,amount:a,sender:senderStr,note:String(b.note||'').trim().slice(0,255)||null,recorded_by:by,...(midLink?{member_id:midLink}:{})},prefer:'return=representation'}))?.[0]||null;
  await auditSec('record_physical',money(a,bCur)+' '+cat+(ins?.receipt_no?' ('+ins.receipt_no+')':''));
  if(memPhone&&ins?.receipt_no&&await smsOn(env,B)){
   await sendSms(env,{to:memPhone,message:formatReceiptSms({lang:memLang,kind:'offering',receiptNo:ins.receipt_no,category:cat,amountStr:money(a,bCur)}),kind:'receipt',branch_id:B,by:tag}).catch(()=>{})}
  return json({ok:true,id:ins?.id,receipt_no:ins?.receipt_no,currency_code:bCur,message:'Recorded '+money(a,bCur)+'.'})}
 if(post&&p==='/api/staff/pledge-payment'){
  const a=Math.round(parseFloat(b.amount)*100)/100,pl=(await sb(env,`pledges?id=eq.${+b.pledge||0}&select=id,programs(title),members(id,branch_id,full_name,phone,preferred_language,country_code)`))[0];
  if(!pl||pl.members.branch_id!==B)return bad('Choose a pledge from your fellowship.');
  if(!(a>0))return bad('Enter a valid amount.');
  const done=+await rpc(env,'record_pledge_payment',{p_pledge:pl.id,p_amount:a,p_by:by,p_type:'physical'});
  if(done<=0)return bad('Nothing to record: that pledge is already fully paid.');
  const latest=(await sb(env,`pledge_payments?pledge_id=eq.${pl.id}&order=id.desc&limit=1`).catch(()=>[]))[0];
  if(pl.members?.phone&&await smsOn(env,B)){
   const rno=latest?.receipt_no||'Pledge #'+pl.id;
   const memLang=validLang(pl.members?.preferred_language,bLang);
   await sendSms(env,{to:pl.members.phone,message:formatReceiptSms({lang:memLang,kind:'pledge',receiptNo:rno,amountStr:money(done,bCur),programTitle:pl.programs?.title}),kind:'receipt',branch_id:B,by:tag}).catch(()=>{})}
  return json({ok:true,receipt_no:latest?.receipt_no,currency_code:bCur,message:'Pledge payment of '+money(done,bCur)+' recorded.'})}
 if(post&&p==='/api/staff/void'){
  if(!canVoid)return bad('Only the Main Secretary or a delegated Secretary can void entries.',403);
  const reason=String(b.reason||'').trim();if(!reason)return bad('Please enter a reason.');
  const o=(await sb(env,`offerings?id=eq.${+b.id||0}&branch_id=eq.${B}&voided=eq.false`))[0];
  if(!o)return bad('Cannot void this entry.');
  const thr=await getThreshold();
  if(fOn('feature.two_step_approval')&&Number(o.amount)>=thr){
   try{
    const reqRow=(await sb(env,'approval_requests',{m:'POST',b:{branch_id:B,offering_id:o.id,action:'void',amount:+o.amount,payload:{reason},reason,requested_by:tag,requested_by_staff_id:me.id},prefer:'return=representation'}))?.[0]||null;
    await auditSec('approval_requested',`void #${o.id} (${money(o.amount)}) - ${reason}`);
    return json({ok:true,pending:true,request_id:reqRow?.id,message:`Approval required (amount ≥ ${money(thr)}). Pending request sent to a second authorised approver.`});
   }catch(e){if(e.code==='23505')return bad('There is already a pending approval request for this entry.');throw e}}
  const m=await rpc(env,'void_offering',{p_id:o.id,p_reason:reason,p_by:by,p_branch:B});
  return m==='Entry voided.'?json({ok:true,message:m}):bad(m)}
 if(post&&p==='/api/staff/offering-edit'){
  if(!canVoid)return bad('Only the Main Secretary or a delegated Secretary can edit entries.',403);
  const reason=String(b.reason||'').trim(),amt=Math.round(parseFloat(b.amount)*100)/100;
  if(!reason)return bad('Please enter a reason for this edit.');
  if(!(amt>0&&amt<1e7))return bad('Enter a valid amount.');
  const o=(await sb(env,`offerings?id=eq.${+b.id||0}&branch_id=eq.${B}&voided=eq.false`))[0];
  if(!o)return bad('Cannot edit this entry.');
  const cat=String(b.category||o.category).trim().slice(0,80)||o.category;
  const sender=b.sender!==undefined?(String(b.sender||'').trim().slice(0,120)||null):o.sender;
  const note=b.note!==undefined?(String(b.note||'').trim().slice(0,255)||null):o.note;
  const thr=await getThreshold();
  if(fOn('feature.two_step_approval')&&Math.max(Number(o.amount),amt)>=thr){
   try{
    const reqRow=(await sb(env,'approval_requests',{m:'POST',b:{branch_id:B,offering_id:o.id,action:'edit',amount:Math.max(+o.amount,amt),payload:{amount:amt,category:cat,sender,note,old_amount:+o.amount},reason,requested_by:tag,requested_by_staff_id:me.id},prefer:'return=representation'}))?.[0]||null;
    await auditSec('approval_requested',`edit #${o.id} (${money(o.amount)} -> ${money(amt)}) - ${reason}`);
    return json({ok:true,pending:true,request_id:reqRow?.id,message:`Approval required (amount ≥ ${money(thr)}). Edit request sent to a second authorised approver.`});
   }catch(e){if(e.code==='23505')return bad('There is already a pending approval request for this entry.');throw e}}
  const m=await rpc(env,'edit_offering',{p_id:o.id,p_amount:amt,p_category:cat,p_sender:sender,p_note:note,p_reason:reason,p_by:tag,p_branch:B,p_audit:true});
  return m==='Entry updated.'?json({ok:true,message:m}):bad(m)}
 if(p==='/api/staff/approvals'&&!post){
  if(!canVoid)return bad('You do not have permission for that.',403);
  if(!fOn('feature.two_step_approval'))return bad('Two-step approval is currently disabled.',403);
  const [reqs,thr]=await Promise.all([sb(env,`approval_requests?branch_id=eq.${B}&order=id.desc&limit=100`).catch(()=>[]),getThreshold()]);
  return json({threshold:thr,canEditThreshold:false,delegatedBy:delegatedByName,singleUnit:true,requests:(reqs||[]).map(r=>({...r,bn:unitObj.label,currency_code:bCur,isMine:r.requested_by===tag||(r.requested_by_staff_id!=null&&r.requested_by_staff_id===me.id)}))})}
 if(post&&p==='/api/staff/approval'){
  if(!canVoid)return bad('Only the Main Secretary or a delegated Secretary can review approval requests.',403);
  if(!fOn('feature.two_step_approval'))return bad('Two-step approval is currently disabled.',403);
  const ar=(await sb(env,`approval_requests?id=eq.${+b.id||0}&branch_id=eq.${B}`))[0];
  if(!ar)return bad('Approval request not found.',404);
  if(ar.requested_by===tag||(ar.requested_by_staff_id!=null&&ar.requested_by_staff_id===me.id))return bad('You cannot approve or reject your own request.',403);
  const approve=b.action==='approve';
  try{
   const m=await rpc(env,'resolve_approval',{p_req:ar.id,p_approve:approve,p_by:tag,p_staff_id:me.id,p_dev_id:null,p_note:String(b.note||''),p_scope:[B],p_audit:true});
   return json({ok:true,message:m});
  }catch(e){return bad(e.message,String(e.message).includes('own request')?403:400)}}
 if(p==='/api/staff/attendance'){
  if(!fOn('secretary.menu.attendance'))return bad('Attendance is currently disabled.',403);
  const br=await brandOf(env,B,me.branches?.name||'');
  return json({...(await sbAttView(env,[B],B,q)),me:{branch:br.branch,brand:br.brand,slot:me.slot,privileges:effPrivs,canVoid,canBasicReports,canFullReports,delegated_by_name:delegatedByName},features:feats})}
 if(p==='/api/staff/att'){
  if(!fOn('secretary.menu.attendance'))return bad('Attendance is currently disabled.',403);
  return json(await sbAttAct(env,B,by,b))}
 if(p==='/api/staff/report'){
  if(!canBasicReports)return bad('Only the Main Secretary or a delegated Secretary can open reports.',403);
  if(!fOn('secretary.menu.reports'))return bad('Reports are currently disabled.',403);
  if((q.kind==='financial'||q.kind==='budgets')&&!canFullReports)return bad('You do not have permission for full financial or budget reports.',403);
  if(q.kind==='budgets'&&!fOn('feature.budgets'))return bad('Branch budgets are currently disabled.',403);
  const dbUse=(path,o)=>sb(env,path,o);
  const [br,intl]=await Promise.all([brandOf(env,B,me.branches?.name||''),getIntl(dbUse)]);
  const qFix={...q,branch:String(B),country:'ALL'};
  const rows=await sbReport(env,qFix,[B],dbUse,intl);
  let financial=null,budgets=null;
  if(canFullReports&&fOn('feature.expenses')){const fin=await sbReport(env,{...qFix,kind:'financial'},[B],dbUse,intl);financial={branches:fin.filter(r=>r.Branch!=='CHURCH-WIDE TOTAL'),churchWide:null}}
  if(canFullReports&&fOn('feature.budgets')){const yr=/^\d{4}$/.test(String(q.year||''))?+q.year:+((q.to||q.from||today()).slice(0,4));budgets={year:yr,rows:await sbBudgetVsActual(env,yr,[B],B,dbUse,'ALL',intl)}}
  return json({rows,financial,budgets,fellowships:unitList,intl,me:{branch:br.branch,brand:br.brand,slot:me.slot,privileges:effPrivs,canVoid,canBasicReports,canFullReports,delegated_by_name:delegatedByName},features:{...feats,'feature.exports':fOn('feature.exports'),'feature.budgets':fOn('feature.budgets')}})}
 /* ---- Delegated Branch-Scoped Secretary Endpoints (never touch /api/admin/*) ---- */
 if(p==='/api/staff/members'){needSec('members');if(!fOn('admin.menu.members'))return bad('This feature is currently disabled.',403);
  const [ms,intl,peo,depts]=await Promise.all([sb(env,`members?branch_id=eq.${B}&select=id,branch_id,full_name,phone,country_code,preferred_language,pledges(amount,pledge_payments(amount))`),getIntl((path,o)=>sb(env,path,o)),sb(env,`people?branch_id=eq.${B}&select=id,member_id`).catch(()=>[]),sb(env,'church_departments?select=id,name,head_person_id,assistant_person_id,member_ids').catch(()=>[])]);
  const dm=sbDeptMeta(depts),pByMem=new Map((peo||[]).filter(x=>x.member_id!=null).map(x=>[x.member_id,x.id]));
  return json({fellowships:unitList,singleUnit:true,delegatedBy:delegatedByName,intl,rows:(ms||[]).map(m=>{const pid=pByMem.get(m.id),meta=pid?dm.get(pid):null;return{id:m.id,branch_id:m.branch_id,bn:br.branch,country_code:validCountry(m.country_code,bCc),unit_country_code:bCc,preferred_language:validLang(m.preferred_language,bLang),currency_code:bCur,full_name:m.full_name,phone:m.phone,locked:false,department_ids:meta?[...meta.ids]:[],department_names:meta?meta.names:[],pledged:(m.pledges||[]).reduce((a,x)=>a+ +x.amount,0),paid:(m.pledges||[]).reduce((a,x)=>a+(x.pledge_payments||[]).reduce((s,y)=>s+ +y.amount,0),0)}})})}
 if(p==='/api/staff/member'){needSec('members');if(!fOn('admin.menu.members'))return bad('This feature is currently disabled.',403);
  const m=(await sb(env,`members?id=eq.${+b.id||0}&branch_id=eq.${B}`))[0];if(!m)return bad('Not found',404);
  if(b.a==='move'){if(+b.branch!==B)return bad('Secretaries can only manage members inside their assigned branch.',403);return json({ok:true,message:'Member verified in your branch.'})}
  if(b.a==='edit'||b.a==='profile'){
   const cc=validCountry(b.country_code,validCountry(m.country_code,bCc)),lang=validLang(b.preferred_language,validLang(m.preferred_language,bLang));
   const nm=b.full_name!==undefined?String(b.full_name||'').trim():m.full_name;if(!nm)return bad('Full name is required.');
   let ph=m.phone;
   if(b.phone!==undefined&&String(b.phone).trim()!==''){const chk=validateE164(b.phone,cc);if(!chk.ok)return bad(chk.error);ph=chk.e164}
   const patch={full_name:nm,phone:ph,country_code:cc,preferred_language:lang};
   try{await sb(env,`members?id=eq.${m.id}`,{m:'PATCH',b:patch,prefer:'return=minimal'})}
   catch(e){return bad(e.code==='23505'?`This number (${ph}) is already registered.`:'Could not update member.')}
   await sb(env,`people?member_id=eq.${m.id}`,{m:'PATCH',b:patch,prefer:'return=minimal'}).catch(()=>{});
   await auditSec('sec_edit_member',`#${m.id} ${nm} [${cc}/${lang}]`).catch(()=>{});
   return json({ok:true,message:'Member details updated.'})}
  if(b.a==='reset'){const t=await rpc(env,'member_reset_password',{p_id:m.id});await auditSec('sec_reset_member','#'+m.id).catch(()=>{});return json({ok:true,message:`Temporary password for this member: ${t} (shown once; they must change it at next login).`})}}
 if(p==='/api/staff/content'){if(!canSec('events')&&!canSec('programs'))return bad('You do not have permission for that.',403);
  const dbUse=(path,o)=>sb(env,path,o),bMap=new Map([[B,unitObj]]),intl=await getIntl(dbUse);
  const [ev,pr,ctx]=await Promise.all([canSec('events')&&fOn('admin.menu.events')?sb(env,`events?branch_id=eq.${B}&order=event_date.desc`):Promise.resolve([]),canSec('programs')&&fOn('admin.menu.programs')?sb(env,`programs?branch_id=eq.${B}&select=*,pledges(amount,pledge_payments(amount))&order=id.desc`):Promise.resolve([]),loadDeptContext(env,dbUse,bMap,intl).catch(()=>({depts:[],deptMap:new Map(),assigns:[],hydrateAssignment:()=>null,findMatchingRoster:()=>null}))]);
  const visDepts=(ctx.depts||[]).filter(d=>d.branch_id===B),dIds=new Set(visDepts.map(d=>d.id));
  const schedules=(ctx.assigns||[]).filter(a=>dIds.has(a.department_id)).map(a=>ctx.hydrateAssignment(a)).filter(Boolean);
  const enrichAssign=(a,dateStr)=>({...a,department_name:ctx.deptMap?.get(a.department_id)?.name||'Department',roster:ctx.findMatchingRoster?ctx.findMatchingRoster(a.department_id,a.target_type,a.target_id,dateStr):null});
  return json({canAll:false,singleUnit:true,delegatedBy:delegatedByName,canManageDepartments:canSec('departments'),departments:visDepts,schedules,fellowships:unitList,
   events:(ev||[]).filter(e=>e.branch_id===B).map(e=>({...e,event_time:e.event_time||'09:00',assignments:(ctx.assigns||[]).filter(a=>a.target_type==='event'&&a.target_id===e.id).map(a=>enrichAssign(a,e.event_date))})),
   programs:(pr||[]).filter(g=>g.branch_id===B).map(g=>({...g,start_time:g.start_time||'09:00',currency_code:bCur,pledged:(g.pledges||[]).reduce((a,x)=>a+ +x.amount,0),paid:(g.pledges||[]).reduce((a,x)=>a+(x.pledge_payments||[]).reduce((s,y)=>s+ +y.amount,0),0),assignments:(ctx.assigns||[]).filter(a=>a.target_type==='program'&&a.target_id===g.id).map(a=>enrichAssign(a,g.start_date||g.deadline||today()))}))})}
 if(p==='/api/staff/event'||p==='/api/staff/program'){const ev=p.endsWith('event');needSec(ev?'events':'programs');if(!fOn('admin.menu.'+(ev?'events':'programs')))return bad('This feature is currently disabled.',403);
  const owns=x=>x&&x.branch_id===B;
  const syncTarget=async(tType,tId,list)=>{if(!Array.isArray(list))return;
   await sb(env,`duty_assignments?target_type=eq.${tType}&target_id=eq.${tId}`,{m:'DELETE',prefer:'return=minimal'}).catch(()=>{});
   const rows=list.filter(x=>+x.department_id).map(x=>({department_id:+x.department_id,target_type:tType,target_id:tId,custom_duties:String(x.custom_duties||'').trim().slice(0,500),sms_enabled:x.sms_enabled!==false,created_by:tag}));
   if(rows.length)await sb(env,'duty_assignments',{m:'POST',b:rows,prefer:'return=minimal'}).catch(()=>{});
  };
  if(b.a==='delete'){const e=(await sb(env,`events?id=eq.${+b.id||0}`))[0];if(!owns(e))return bad('Not found',404);await sb(env,`duty_assignments?target_type=eq.event&target_id=eq.${e.id}`,{m:'DELETE',prefer:'return=minimal'}).catch(()=>{});await sb(env,`events?id=eq.${e.id}`,{m:'DELETE',prefer:'return=minimal'});await auditSec('sec_delete_event',e.title).catch(()=>{});return json({ok:true,message:'Event deleted.'})}
  if(b.a==='toggle'){const g=(await sb(env,`programs?id=eq.${+b.id||0}`))[0];if(!owns(g))return bad('Not found',404);await sb(env,`programs?id=eq.${g.id}`,{m:'PATCH',b:{active:!g.active},prefer:'return=minimal'});await auditSec('sec_toggle_program',g.title).catch(()=>{});return json({ok:true})}
  const br=b.branch===''||b.branch==null?B:+b.branch;if(br!==B)return bad('That church is outside your assigned branch.',403);
  const lat=b.lat===''||b.lat==null?null:+b.lat,lng=b.lng===''||b.lng==null?null:+b.lng;
  const badCoord=(lat===null)!==(lng===null)||(lat!==null&&(bCc==='ZM'?!inZambia(lat,lng):(lat<-90||lat>90||lng<-180||lng>180)));
  if(badCoord)return bad(bCc==='ZM'?'The location must be a valid point inside Zambia.':'Enter valid latitude (-90 to 90) and longitude (-180 to 180).');
  const tm=String(b.time||b.start_time||'09:00').slice(0,5);if(!/^\d{2}:\d{2}$/.test(tm))return bad('Enter a valid start time (HH:MM).');
  if(ev){
   if(b.a==='edit'){const ex=(await sb(env,`events?id=eq.${+b.id||0}`))[0];if(!owns(ex))return bad('Not found',404);
    await sb(env,`events?id=eq.${ex.id}`,{m:'PATCH',b:{branch_id:B,title:b.title.trim(),event_date:b.date,event_time:tm,location:b.location.trim(),description:b.description||'',banner:b.banner!==undefined?b.banner:ex.banner,lat,lng},prefer:'return=minimal'});
    await syncTarget('event',ex.id,b.assignments);await auditSec('sec_edit_event',b.title).catch(()=>{});return json({ok:true,message:'Event updated.'})}
   const ins=(await sb(env,'events',{m:'POST',b:{branch_id:B,title:b.title.trim(),event_date:b.date,event_time:tm,location:b.location.trim(),description:b.description||'',banner:b.banner||null,lat,lng},prefer:'return=representation'}))?.[0]||null;
   if(ins?.id)await syncTarget('event',ins.id,b.assignments);
   await auditSec('sec_add_event',b.title).catch(()=>{});return json({ok:true,id:ins?.id,message:'Event published to members.'})}
  if(b.a==='edit'){const ex=(await sb(env,`programs?id=eq.${+b.id||0}`))[0];if(!owns(ex))return bad('Not found',404);
   await sb(env,`programs?id=eq.${ex.id}`,{m:'PATCH',b:{branch_id:B,title:b.title.trim(),description:b.description||'',start_date:b.start_date||b.deadline||ex.start_date||null,start_time:tm,deadline:b.deadline||null,location:b.location||null,banner:b.banner!==undefined?b.banner:ex.banner,lat,lng},prefer:'return=minimal'});
   await syncTarget('program',ex.id,b.assignments);await auditSec('sec_edit_program',b.title).catch(()=>{});return json({ok:true,message:'Program updated.'})}
  const pins=(await sb(env,'programs',{m:'POST',b:{branch_id:B,title:b.title.trim(),description:b.description||'',start_date:b.start_date||b.deadline||null,start_time:tm,deadline:b.deadline||null,location:b.location||null,banner:b.banner||null,lat,lng,active:true},prefer:'return=representation'}))?.[0]||null;
  if(pins?.id)await syncTarget('program',pins.id,b.assignments);
  await auditSec('sec_add_program',b.title).catch(()=>{});return json({ok:true,id:pins?.id,message:'Program added.'})}
 if(p==='/api/staff/announcements'){needSec('announcements');if(!fOn('feature.announcements'))return bad('Announcements are currently disabled.',403);
  const owns=a=>a&&a.branch_id===B,smsFlag=await smsOn(env,B);
  if(!post){const [rows,D]=[await sb(env,`announcements?branch_id=eq.${B}&order=id.desc&limit=200`).catch(()=>[]),today()];
   return json({canAll:false,singleUnit:true,delegatedBy:delegatedByName,smsEnabled:smsFlag,units:unitList,announcements:(rows||[]).filter(owns).map(a=>({...a,branch_label:unitObj.label,active:!a.expires_at||a.expires_at>=D}))})}
  if(b.a==='add'||b.a==='edit'){
   const title=String(b.title||'').trim().slice(0,140),bodyTxt=String(b.body||'').trim().slice(0,2000),exp=String(b.expires_at||'').trim()||null;
   if(!title||!bodyTxt)return bad('Title and body are required.');if(exp&&!okDate(exp))return bad('Choose a valid expiry date.');
   const br=b.branch===''||b.branch==null?B:+b.branch;if(br!==B)return bad('That church is outside your assigned branch.',403);
   const sendScopedSms=async()=>{if(!b.send_sms||!(await smsOn(env,B)))return;const ms=await sb(env,`members?branch_id=eq.${B}&select=id,phone`).catch(()=>[]);const phones=(ms||[]).map(m=>m.phone).filter(Boolean);if(phones.length)await sendSms(env,{to:phones,message:`${title}: ${bodyTxt}`,kind:'announcement',branch_id:B,by:tag}).catch(()=>{})};
   if(b.a==='add'){const ins=(await sb(env,'announcements',{m:'POST',b:{branch_id:B,title,body:bodyTxt,expires_at:exp,created_by:tag,created_by_staff_id:me.id},prefer:'return=representation'}))?.[0]||null;
    await auditSec('announcement_add',`${unitObj.label}: ${title}`).catch(()=>{});await sendScopedSms();return json({ok:true,id:ins?.id,message:'Announcement posted.'})}
   const ex=(await sb(env,`announcements?id=eq.${+b.id||0}`))[0];if(!ex)return bad('Announcement not found.',404);if(!owns(ex))return bad('You cannot edit an announcement outside your scope.',403);
   await sb(env,`announcements?id=eq.${ex.id}`,{m:'PATCH',b:{branch_id:B,title,body:bodyTxt,expires_at:exp,updated_at:new Date().toISOString()},prefer:'return=minimal'});
   await auditSec('announcement_edit',`#${ex.id} ${title}`).catch(()=>{});await sendScopedSms();return json({ok:true,message:'Announcement updated.'})}
  if(b.a==='delete'){const ex=(await sb(env,`announcements?id=eq.${+b.id||0}`))[0];if(!ex)return bad('Announcement not found.',404);if(!owns(ex))return bad('You cannot delete an announcement outside your scope.',403);
   await sb(env,`announcements?id=eq.${ex.id}`,{m:'DELETE',prefer:'return=minimal'});await auditSec('announcement_delete',`#${ex.id} ${ex.title}`).catch(()=>{});return json({ok:true,message:'Announcement deleted.'})}
  return bad('Bad request')}
 if(p==='/api/staff/engagements'){needSec('engagements');
  const [engs,fbs,ps]=await Promise.all([sb(env,'engagements?order=announcement_date.desc,id.desc').catch(()=>[]),sb(env,'engagement_feedback?order=created_at.desc,id.desc').catch(()=>[]),sb(env,`people?branch_id=eq.${B}&order=full_name.asc&limit=300`).catch(()=>[])]);
  const bannsOn=fOn('feature.engagement_banns'),ownsEng=e=>e&&e.branch_id===B,visEng=e=>e&&(e.branch_id===null||e.branch_id===B);
  const engMap=new Map((engs||[]).map(e=>[e.id,e]));
  const visFb=f=>{const eng=engMap.get(f.engagement_id);return(eng&&eng.branch_id===B)||f.branch_id===B};
  if(!post){
   const inbox=(fbs||[]).filter(visFb).map(f=>{const eng=engMap.get(f.engagement_id);return{...f,couple:eng?`${eng.groom_name} & ${eng.bride_name}`:'Engagement Notice',branch_label:unitObj.label,display_sender:f.is_confidential?'Confidential':(f.submitted_by_phone?`${f.submitted_by_name} (${f.submitted_by_phone})`:f.submitted_by_name)}});
   return json({engagements:(engs||[]).filter(visEng).map(e=>({...e,branch_label:e.branch_id?unitObj.label:'Church-Wide',country_code:e.branch_id?bCc:'ZM'})),inbox,unreadCount:inbox.filter(x=>x.status==='new').length,units:unitList,people:(ps||[]).filter(x=>x.branch_id===B).map(x=>({id:x.id,full_name:x.full_name,branch_id:x.branch_id,bn:unitObj.label,phone:x.phone||''})),canAll:false,singleUnit:true,delegatedBy:delegatedByName,enableEngagementBanns:bannsOn,smsEnabled:await smsOn(env,B)})}
  if(b.a==='add'){
   const br=b.branch===''||b.branch==null?B:+b.branch;if(br!==B)return bad('That church is outside your assigned branch.',403);
   const pMap=new Map((ps||[]).map(x=>[x.id,x])),groomId=b.groom_person_id?+b.groom_person_id:null,brideId=b.bride_person_id?+b.bride_person_id:null;
   const gPerson=groomId?pMap.get(groomId):null,bPerson=brideId?pMap.get(brideId):null;
   const groomName=String(b.groom_name||(gPerson?`Br. ${gPerson.full_name}`:'')).trim().slice(0,120),brideName=String(b.bride_name||(bPerson?`Sr. ${bPerson.full_name}`:'')).trim().slice(0,120);
   if(!groomName||!brideName)return bad('Enter both the Groom and Bride names.');
   const dt=String(b.announcement_date||today()).trim();if(!okDate(dt))return bad('Choose a valid announcement date.');
   const days=parseInt(b.banns_days||21,10);if(!(days>0&&days<=180))return bad('Banns window must be between 1 and 180 days.');
   const noticeText=String(b.notice_text||'').trim().slice(0,1500)||formatEngagementNotice({lang:bLang,groomName,brideName,branchName:unitObj.label,bannsDays:days});
   const ins=(await sb(env,'engagements',{m:'POST',b:{branch_id:B,groom_person_id:groomId,groom_name:groomName,bride_person_id:brideId,bride_name:brideName,announcement_date:dt,banns_days:days,notice_text:noticeText,status:'active',created_by:tag},prefer:'return=representation'}))[0];
   const ms=(await sb(env,`members?branch_id=eq.${B}&select=id,phone,preferred_language`).catch(()=>[]))||[];
   const notifRows=ms.map(m=>{const mLang=validLang(m.preferred_language,bLang),mNotice=String(b.notice_text||'').trim().slice(0,1500)||formatEngagementNotice({lang:mLang,groomName,brideName,branchName:unitObj.label,bannsDays:days});return{member_id:m.id,message:`💍 Engagement Banns (${unitObj.label}): ${groomName} & ${brideName} — ${mNotice}`,_lang:mLang,_phone:m.phone}});
   if(notifRows.length)await sb(env,'notifications',{m:'POST',b:notifRows.map(({member_id,message})=>({member_id,message})),prefer:'return=minimal'}).catch(()=>{});
   if(b.send_sms&&await smsOn(env,B)){const byLang=new Map();for(const r of notifRows){if(!r._phone)continue;const arr=byLang.get(r._lang)||[];arr.push(r._phone);byLang.set(r._lang,arr)}for(const [l,phones] of byLang){await sendSms(env,{to:phones,message:String(b.notice_text||'').trim().slice(0,1500)||formatEngagementNotice({lang:l,groomName,brideName,branchName:unitObj.label,bannsDays:days}),kind:'engagement_banns',branch_id:B,by:tag}).catch(()=>{})}}
   await auditSec('engagement_published',`${groomName} & ${brideName} (${unitObj.label})`).catch(()=>{});
   return json({ok:true,id:ins?.id,message:`Engagement notice published & ${ms.length} member(s) notified.`})}
  if(b.a==='feedback_status'){const f=(fbs||[]).find(x=>x.id===+b.id);if(!f)return bad('Feedback not found.',404);if(!visFb(f))return bad('That submission is outside your area.',403);
   const st=['new','reviewing','resolved'].includes(b.status)?b.status:'reviewing';await sb(env,`engagement_feedback?id=eq.${f.id}`,{m:'PATCH',b:{status:st,reviewed_by:tag,reviewed_at:new Date().toISOString()},prefer:'return=minimal'});await auditSec('engagement_feedback_status',`#${f.id} -> ${st}`).catch(()=>{});return json({ok:true,message:`Feedback marked as ${st}.`})}
  if(b.a==='archive'){const eng=engMap.get(+b.id);if(!eng)return bad('Engagement not found.',404);if(!ownsEng(eng))return bad('That engagement is outside your area.',403);
   const st=b.status==='active'?'active':'archived';await sb(env,`engagements?id=eq.${eng.id}`,{m:'PATCH',b:{status:st,updated_at:new Date().toISOString()},prefer:'return=minimal'});await auditSec('engagement_status',`#${eng.id} -> ${st}`).catch(()=>{});return json({ok:true,message:`Engagement notice ${st}.`})}
  if(b.a==='preview_submit'){const eng=engMap.get(+b.engagement_id);if(!eng||eng.status!=='active'||!visEng(eng))return bad('Select an active engagement notice.',404);if(!bannsOn)return bad('Engagement Banns Member Objection Box is currently switched OFF.',403);
   const txt=String(b.message||'').trim().slice(0,2000);if(!txt)return bad('Enter a confidential message to submit.');
   const ins=(await sb(env,'engagement_feedback',{m:'POST',b:{engagement_id:eng.id,branch_id:B,submitted_by_person_id:null,submitted_by_member_id:null,submitted_by_name:`${me.full_name} (Member Preview)`,submitted_by_phone:'',is_confidential:!!b.is_confidential,message:txt,status:'new'},prefer:'return=representation'}))[0];
   await auditSec('engagement_feedback_preview',`#${eng.id}`).catch(()=>{});return json({ok:true,id:ins?.id,message:'Confidential message submitted to Leadership Inbox.'})}
  return bad('Bad request')}
 if(p==='/api/staff/departments'){needSec('departments');
  const dbUse=(path,o)=>sb(env,path,o),bMap=new Map([[B,unitObj]]),intl=await getIntl(dbUse),ctx=await loadDeptContext(env,dbUse,bMap,intl);
  const visDept=d=>d&&d.branch_id===B;
  const syncMembers=async(deptId,memberIds,headId,asstId)=>{
   await sb(env,`department_members?department_id=eq.${deptId}`,{m:'DELETE',prefer:'return=minimal'}).catch(()=>{});
   const ids=[...new Set([...(Array.isArray(memberIds)?memberIds:[]),...(headId?[headId]:[]),...(asstId?[asstId]:[])].map(Number).filter(Boolean))];
   const rows=ids.map(pid=>{const pe=ctx.pMap.get(pid);if(!pe)return null;return{department_id:deptId,person_id:pe.id,member_id:pe.member_id||null,full_name:pe.full_name,phone:pe.phone||null,email:pe.email||null}}).filter(Boolean);
   if(rows.length)await sb(env,'department_members',{m:'POST',b:rows,prefer:'return=minimal'});
  };
  if(!post){
   const depts=ctx.depts.filter(visDept),dIds=new Set(depts.map(d=>d.id));
   const schedules=ctx.assigns.filter(a=>dIds.has(a.department_id)).map(a=>ctx.hydrateAssignment(a)).filter(Boolean);
   const dispatches=(await sb(env,'dept_sms_dispatches?order=id.desc&limit=40').catch(()=>[]))||[];
   const targets=[
    ...ctx.evs.filter(e=>e.branch_id===B).map(e=>({target_type:'event',target_id:e.id,title:e.title,start_date:e.event_date,start_time:e.event_time||'09:00',branch_id:B})),
    ...ctx.prs.filter(g=>g.branch_id===B).map(g=>({target_type:'program',target_id:g.id,title:g.title,start_date:g.start_date||g.deadline||today(),start_time:g.start_time||'09:00',branch_id:B})),
    ...ctx.svs.filter(s=>s.branch_id===B).map(s=>({target_type:'service',target_id:s.id,title:`${s.service_type} (${unitObj.label})`,start_date:s.service_date,start_time:s.service_time||'09:00',branch_id:B}))
   ];
   return json({departments:depts,schedules,targets,dispatches:dispatches.filter(x=>!x.department_id||dIds.has(x.department_id)).map(x=>({...x,department_name:ctx.deptMap.get(x.department_id)?.name||'Department'})),people:ctx.ps.filter(x=>x.branch_id===B).map(x=>({...x,bn:unitObj.label,country_code:bCc})),units:unitList,canAll:false,singleUnit:true,delegatedBy:delegatedByName,smsEnabled:await smsOn(env,B),deptSmsSettings:ctx.cfg})}
  if(b.a==='add'||b.a==='edit'){
   const name=String(b.name||'').trim().slice(0,120);if(!name)return bad('Enter a department name.');
   const br=b.branch===''||b.branch==null?B:+b.branch;if(br!==B)return bad('That church is outside your assigned branch.',403);
   const headId=b.head_person_id?+b.head_person_id:null,hp=headId?ctx.pMap.get(headId):null;
   const asstId=b.assistant_person_id?+b.assistant_person_id:null,ap=asstId?ctx.pMap.get(asstId):null;
   const duties=String(b.standard_duties||'').trim().slice(0,500),smsSt=b.sms_status==='paused'?'paused':'active';
   const bodyRow={branch_id:B,name,head_person_id:headId,head_name:hp?.full_name||null,head_phone:hp?.phone||null,head_email:hp?.email||null,assistant_person_id:asstId,assistant_name:ap?.full_name||null,assistant_phone:ap?.phone||null,assistant_email:ap?.email||null,standard_duties:duties,sms_status:smsSt,updated_at:new Date().toISOString()};
   if(b.a==='add'){const ins=(await sb(env,'church_departments',{m:'POST',b:{...bodyRow,created_by:tag},prefer:'return=representation'}))[0];await syncMembers(ins.id,b.member_ids,headId,asstId);await auditSec('dept_add',`${name} (${unitObj.label})`).catch(()=>{});if(headId)await auditSec('dept_head_updated',`${name}: ${hp?.full_name||'Unassigned'}`).catch(()=>{});if(asstId)await auditSec('dept_assistant_updated',`${name}: ${ap?.full_name||'Unassigned'}`).catch(()=>{});return json({ok:true,id:ins.id,message:`${name} department added.`})}
   const ex=ctx.deptMap.get(+b.id);if(!ex||!visDept(ex))return bad('Department not found.',404);
   const headChanged=(ex.head_person_id||null)!==headId,asstChanged=(ex.assistant_person_id||null)!==asstId;
   await sb(env,`church_departments?id=eq.${ex.id}`,{m:'PATCH',b:bodyRow,prefer:'return=minimal'});await syncMembers(ex.id,b.member_ids,headId,asstId);await auditSec('dept_edit',name).catch(()=>{});
   if(headChanged)await auditSec('dept_head_updated',`${name}: ${hp?.full_name||'Unassigned'}`).catch(()=>{});if(asstChanged)await auditSec('dept_assistant_updated',`${name}: ${ap?.full_name||'Unassigned'}`).catch(()=>{});
   return json({ok:true,message:`${name} updated.`})}
  if(b.a==='toggle_status'){const d=ctx.deptMap.get(+b.id);if(!d||!visDept(d))return bad('Department not found.',404);const next=d.sms_status==='paused'?'active':'paused';await sb(env,`church_departments?id=eq.${d.id}`,{m:'PATCH',b:{sms_status:next,updated_at:new Date().toISOString()},prefer:'return=minimal'});await auditSec('dept_toggle',`${d.name} -> ${next}`).catch(()=>{});return json({ok:true,message:`${d.name} SMS reminders ${next}.`})}
  if(b.a==='delete'){const d=ctx.deptMap.get(+b.id);if(!d||!visDept(d))return bad('Department not found.',404);await sb(env,`church_departments?id=eq.${d.id}`,{m:'DELETE',prefer:'return=minimal'});await auditSec('dept_delete',d.name).catch(()=>{});return json({ok:true,message:`${d.name} deleted.`})}
  if(b.a==='roster_save'){
   const d=ctx.deptMap.get(+b.department_id);if(!d||!visDept(d))return bad('Department not found.',404);
   const dt=String(b.duty_date||'').trim();if(!okDate(dt))return bad('Choose a valid duty date.');
   const tm=String(b.start_time||'09:00').slice(0,5);if(!/^\d{2}:\d{2}$/.test(tm))return bad('Enter a valid start time (HH:MM).');
   const tType=['event','program','service','custom'].includes(b.target_type)?b.target_type:'custom',tId=b.target_id?+b.target_id:null;
   const dayLabel=String(b.day_label||'').trim().slice(0,120)||'Scheduled Duty',lead=ctx.pMap.get(+b.lead_person_id);if(!lead)return bad('Choose the Person in Charge for this duty day.');
   const rawTasks=Array.isArray(b.tasks)?b.tasks:[],cleanTasks=[];
   for(let i=0;i<rawTasks.length;i++){const t=rawTasks[i]||{},pe=ctx.pMap.get(+t.person_id),title=String(t.task_title||'').trim().slice(0,200),rep=String(t.reporting_time||'').trim().slice(0,5);if(!pe||!title)continue;if(rep&&!/^\d{2}:\d{2}$/.test(rep))return bad('Enter a valid arrival time (HH:MM) or leave it blank.');cleanTasks.push({person_id:pe.id,member_id:pe.member_id||null,full_name:pe.full_name,phone:pe.phone||null,email:pe.email||null,task_title:title,reporting_time:rep,sort_order:i})}
   if(!cleanTasks.length)return bad('Add at least one member duty assignment for this day.');
   const notes=String(b.notes||'').trim().slice(0,400);
   const ex=(b.id?ctx.rosters.find(r=>r.id===+b.id&&r.department_id===d.id):null)||ctx.rosters.find(r=>r.department_id===d.id&&r.duty_date===dt&&r.target_type===tType&&Number(r.target_id||0)===Number(tId||0));
   const rosterRow={department_id:d.id,branch_id:d.branch_id,duty_date:dt,day_label:dayLabel,target_type:tType,target_id:tId,start_time:tm,lead_person_id:lead.id,lead_name:lead.full_name,lead_phone:lead.phone||null,assigned_by:me.full_name||'Secretary',assigned_by_role:'Secretary',notes,updated_at:new Date().toISOString()};
   let rosterId=ex?.id||null;
   if(ex)await sb(env,`department_rosters?id=eq.${ex.id}`,{m:'PATCH',b:rosterRow,prefer:'return=minimal'});
   else{const ins=(await sb(env,'department_rosters',{m:'POST',b:{...rosterRow,created_by:tag},prefer:'return=representation'}))?.[0];rosterId=ins?.id}
   if(rosterId){await sb(env,`department_roster_tasks?roster_id=eq.${rosterId}`,{m:'DELETE',prefer:'return=minimal'}).catch(()=>{});await sb(env,'department_roster_tasks',{m:'POST',b:cleanTasks.map(t=>({...t,roster_id:rosterId})),prefer:'return=minimal'})}
   await auditSec('roster_saved',`${d.name} · ${dt} (${dayLabel}) · Lead: ${lead.full_name} · ${cleanTasks.length} task(s)`).catch(()=>{});
   if(!ex||ex.lead_person_id!==lead.id)await auditSec('duty_lead_updated',`${d.name} · ${dt}: ${lead.full_name}`).catch(()=>{});
   return json({ok:true,id:rosterId,message:`Duty roster ${ex?'updated':'saved'} for ${formatDateDDMMYYYY(dt)}.`})}
  if(b.a==='roster_copy'){
   const src=ctx.rosters.find(r=>r.id===+b.source_id),d=src&&ctx.deptMap.get(src.department_id);if(!src||!d||!visDept(d))return bad('Source roster not found.',404);
   const dt=String(b.target_date||'').trim();if(!okDate(dt))return bad('Choose a valid target date.');
   const tm=String(b.start_time||src.start_time||'09:00').slice(0,5);if(!/^\d{2}:\d{2}$/.test(tm))return bad('Enter a valid start time (HH:MM).');
   const tType=b.target_type&&['event','program','service','custom'].includes(b.target_type)?b.target_type:'custom',tId=b.target_id?+b.target_id:null,dayLabel=String(b.day_label||src.day_label||'Scheduled Duty').trim().slice(0,120);
   const ex=ctx.rosters.find(r=>r.department_id===d.id&&r.duty_date===dt&&r.target_type===tType&&Number(r.target_id||0)===Number(tId||0));
   const rosterRow={department_id:d.id,branch_id:d.branch_id,duty_date:dt,day_label:dayLabel,target_type:tType,target_id:tId,start_time:tm,lead_person_id:src.lead_person_id,lead_name:src.lead_name,lead_phone:src.lead_phone||null,assigned_by:me.full_name||'Secretary',assigned_by_role:'Secretary',notes:src.notes||'',updated_at:new Date().toISOString()};
   let rosterId=ex?.id||null;
   if(ex)await sb(env,`department_rosters?id=eq.${ex.id}`,{m:'PATCH',b:rosterRow,prefer:'return=minimal'});
   else{const ins=(await sb(env,'department_rosters',{m:'POST',b:{...rosterRow,created_by:tag},prefer:'return=representation'}))?.[0];rosterId=ins?.id}
   if(rosterId){await sb(env,`department_roster_tasks?roster_id=eq.${rosterId}`,{m:'DELETE',prefer:'return=minimal'}).catch(()=>{});const cloned=(src.tasks||[]).map((t,i)=>({roster_id:rosterId,person_id:t.person_id||null,member_id:t.member_id||null,full_name:t.full_name,phone:t.raw_phone||t.phone||null,email:t.email||null,task_title:t.task_title,reporting_time:t.reporting_time||'',sort_order:i}));if(cloned.length)await sb(env,'department_roster_tasks',{m:'POST',b:cloned,prefer:'return=minimal'})}
   await auditSec('roster_copied',`${d.name}: ${src.duty_date} -> ${dt} (${(src.tasks||[]).length} task(s))`).catch(()=>{});
   return json({ok:true,id:rosterId,message:`Roster copied to ${formatDateDDMMYYYY(dt)}.`})}
  if(b.a==='roster_delete'){const r=ctx.rosters.find(x=>x.id===+b.id),d=r&&ctx.deptMap.get(r.department_id);if(!r||!d||!visDept(d))return bad('Roster not found.',404);await sb(env,`department_rosters?id=eq.${r.id}`,{m:'DELETE',prefer:'return=minimal'});await auditSec('roster_deleted',`${d.name} · ${r.duty_date} (${r.day_label})`).catch(()=>{});return json({ok:true,message:'Duty roster day removed.'})}
  if(b.a==='assign_duty'){const d=ctx.deptMap.get(+b.department_id);if(!d||!visDept(d))return bad('Department not found.',404);
   const tType=['event','program','service'].includes(b.target_type)?b.target_type:'event',tId=+b.target_id,custom=String(b.custom_duties||d.standard_duties||'').trim().slice(0,500),smsEnabled=b.sms_enabled!==false;
   await sb(env,'duty_assignments?on_conflict=department_id,target_type,target_id',{m:'POST',b:{department_id:d.id,target_type:tType,target_id:tId,custom_duties:custom,sms_enabled:smsEnabled,created_by:tag,updated_at:new Date().toISOString()},prefer:'resolution=merge-duplicates,return=minimal'});
   await auditSec('duty_assigned',`${d.name} -> ${tType}#${tId}`).catch(()=>{});return json({ok:true,message:'Duty assignment saved.'})}
  if(b.a==='toggle_duty_sms'){const a=ctx.assigns.find(x=>x.id===+b.id),d=a&&ctx.deptMap.get(a.department_id);if(!a||!d||!visDept(d))return bad('Not found.',404);await sb(env,`duty_assignments?id=eq.${a.id}`,{m:'PATCH',b:{sms_enabled:!a.sms_enabled,updated_at:new Date().toISOString()},prefer:'return=minimal'});return json({ok:true,message:`Reminder ${!a.sms_enabled?'resumed':'paused'}.`})}
  if(b.a==='remove_duty'){const a=ctx.assigns.find(x=>x.id===+b.id),d=a&&ctx.deptMap.get(a.department_id);if(!a||!d||!visDept(d))return bad('Not found.',404);await sb(env,`duty_assignments?id=eq.${a.id}`,{m:'DELETE',prefer:'return=minimal'});return json({ok:true,message:'Duty assignment removed.'})}
  if(b.a==='simulate_sms'){const a=ctx.assigns.find(x=>x.id===+b.id),d=a&&ctx.deptMap.get(a.department_id);if(!a||!d||!visDept(d))return bad('Duty assignment not found.',404);const res=await dispatchWorkerAssignment(env,dbUse,ctx,a,{simulated:true,by:tag,ip});return json({ok:true,preview:res,message:`Simulated ${res.dispatch.cadence_kind==='urgent_30m'?'Final 30-Min Alert':'2-Day Reminder'} for ${res.dispatch.department_name} (${res.dispatch.recipients_count} recipients).`})}
  if(b.a==='run_due'){const sent=[];for(const a of ctx.assigns){const d=ctx.deptMap.get(a.department_id);if(!d||!visDept(d))continue;const ha=ctx.hydrateAssignment(a,b.nowMs);if(!ha||!ha.dueNowKind)continue;sent.push((await dispatchWorkerAssignment(env,dbUse,ctx,a,{simulated:false,forceKind:ha.dueNowKind,by:'scheduler',ip})).dispatch)}return json({ok:true,sent,message:`Processed ${sent.length} due duty reminder(s).`})}
  return bad('Bad request')}
 if(p==='/api/staff/expenses'){needSec('expenses');if(!fOn('feature.expenses'))return bad('Expenses are currently disabled.',403);
  if(!post){const rows=await sb(env,`expenses?branch_id=eq.${B}&order=expense_date.desc,id.desc&limit=200`);
   const mapped=(rows||[]).map(x=>({...x,amount:+x.amount,bn:unitObj.label,country_code:bCc,currency_code:bCur,canReview:x.status==='pending'&&x.logged_by!==tag&&!(x.logged_by_staff_id!=null&&x.logged_by_staff_id===me.id)}));
   const sumSt=st=>mapped.filter(x=>x.status===st).reduce((a,x)=>a+x.amount,0);
   return json({expenses:mapped,units:unitList,singleUnit:true,delegatedBy:delegatedByName,totals:{pending:sumSt('pending'),approved:sumSt('approved'),rejected:sumSt('rejected')}})}
  if(b.a==='add'){
   const br=b.branch===''||b.branch==null?B:+b.branch;if(br!==B)return bad('That church is outside your assigned branch.',403);
   const dt=String(b.expense_date||today()),cat=String(b.category||'').trim().slice(0,60),amt=Math.round(parseFloat(b.amount)*100)/100,desc=String(b.description||'').trim().slice(0,500),photo=b.receipt_photo?String(b.receipt_photo):null;
   if(!okDate(dt))return bad('Choose a valid date.');if(!cat||!desc)return bad('Category and description are required.');if(!(amt>0&&amt<1e7))return bad('Enter a valid amount.');
   if(photo&&(!photo.startsWith('data:image/')||photo.length>4.5e6))return bad('Invalid receipt image.');
   await sb(env,'expenses',{m:'POST',b:{branch_id:B,expense_date:dt,category:cat,amount:amt,description:desc,receipt_photo:photo,status:'pending',logged_by:tag,logged_by_staff_id:me.id,logged_by_dev_id:null},prefer:'return=minimal'});
   await auditSec('expense_logged',`${unitObj.label}: ${money(amt,bCur)} ${cat}`).catch(()=>{});
   return json({ok:true,message:'Expense logged (pending approval).'})}
  if(b.a==='approve'||b.a==='reject'){
   const ex=(await sb(env,`expenses?id=eq.${+b.id||0}&branch_id=eq.${B}`))[0];if(!ex)return bad('Expense not found.',404);
   if(ex.status!=='pending')return bad('This expense has already been reviewed.');
   if(ex.logged_by===tag||(ex.logged_by_staff_id!=null&&ex.logged_by_staff_id===me.id))return bad('A different authorised officer must review this expense.',403);
   const status=b.a==='approve'?'approved':'rejected';
   await sb(env,`expenses?id=eq.${ex.id}`,{m:'PATCH',b:{status,reviewed_by:tag,reviewed_by_staff_id:me.id,reviewed_by_dev_id:null,review_note:String(b.note||'').trim().slice(0,255)||null,reviewed_at:new Date().toISOString()},prefer:'return=minimal'});
   await auditSec(b.a==='approve'?'expense_approved':'expense_rejected',`#${ex.id} ${money(ex.amount,bCur)} ${ex.category}`).catch(()=>{});
   return json({ok:true,message:`Expense ${status}.`})}
  return bad('Bad request')}
 if(p==='/api/staff/audit'){needSec('audit');if(!fOn('admin.menu.audit'))return bad('Audit log is currently disabled.',403);
  const [rows,st]=await Promise.all([sb(env,'audit_log?order=id.desc&limit=300'),sb(env,`staff?branch_id=eq.${B}&select=username`)]);
  const mine=new Set((st||[]).map(s=>s.username));
  return json({rows:(rows||[]).filter(r=>mine.has(String(r.actor||'').split(':')[1])),singleUnit:true,delegatedBy:delegatedByName})}
 return bad('Not found',404)}

/* ---- shared Supabase attendance + report helpers ---- */
function sbDeptMeta(depts){
 const map=new Map();
 const add=(pid,d)=>{if(!pid)return;let cur=map.get(pid);if(!cur){cur={ids:new Set(),names:[]};map.set(pid,cur)}if(!cur.ids.has(d.id)){cur.ids.add(d.id);cur.names.push(d.name)}};
 for(const d of (depts||[])){add(d.head_person_id,d);add(d.assistant_person_id,d);for(const pid of (Array.isArray(d.member_ids)?d.member_ids:[]))add(pid,d)}
 return map;
}
async function sbAttView(env,scopeIds,B,q){
 const inS=scopeIds?`branch_id=in.(${scopeIds.join(',')})`:'';
 const [svs,peo,atts,brs,depts]=await Promise.all([
  sb(env,`services?${inS?inS+'&':''}order=service_date.desc,id.desc&limit=100`),
  sb(env,`people?${inS?inS+'&':''}order=full_name.asc&limit=1000`),
  sb(env,'attendance?select=service_id,person_id,via'),
  sb(env,'branches?select=id,name,kind,country_code,default_lang'),
  sb(env,'church_departments?select=id,name,head_person_id,assistant_person_id,member_ids').catch(()=>[])]);
 const bnMap=Object.fromEntries((brs||[]).map(x=>[x.id,unitLabel(x)]));
 const bCcMap=new Map((brs||[]).map(x=>[x.id,x.country_code||'ZM']));
 const bLangMap=new Map((brs||[]).map(x=>[x.id,x.default_lang||'en']));
 const peMap=Object.fromEntries((peo||[]).map(x=>[x.id,x]));
 const dm=sbDeptMeta(depts);
 const cnt=sid=>{const ps=(atts||[]).filter(a=>a.service_id===sid).map(a=>peMap[a.person_id]).filter(Boolean);return{total:ps.length,members:ps.filter(p=>p.kind!=='visitor').length,visitors:ps.filter(p=>p.kind==='visitor').length}};
 const cur=(svs||[]).find(s=>String(s.id)===String(q.s||q.svc));
 const here=new Set(cur?(atts||[]).filter(a=>a.service_id===cur.id).map(a=>a.person_id):[]);
 const ql=(q.q||'').toLowerCase(),dq=(q.dq||'').toLowerCase(),fk=q.dk||q.k||'';
 const enrichP=p=>{const cc=validCountry(p.country_code,bCcMap.get(p.branch_id)||'ZM'),meta=dm.get(p.id);return{...p,bn:bnMap[p.branch_id]||'',country_code:cc,preferred_language:validLang(p.preferred_language,bLangMap.get(p.branch_id)||'en'),department_ids:meta?[...meta.ids]:[],department_names:meta?meta.names:[]}};
 const dir=(peo||[]).filter(p=>(!q.branch||q.branch==='0'||String(p.branch_id)===q.branch)&&(!fk||p.kind===fk)&&(!dq||[p.full_name,p.address].join(' ').toLowerCase().includes(dq)||phoneMatches(p.phone,dq,bCcMap.get(p.branch_id)||'ZM'))).map(enrichP);
 const present=cur?(atts||[]).filter(a=>a.service_id===cur.id).map(a=>peMap[a.person_id]?({...enrichP(peMap[a.person_id]),via:a.via}):null).filter(Boolean):[];
 return{services:(svs||[]).map(s=>({...s,count:cnt(s.id).total,bn:bnMap[s.branch_id]||''})),current:cur?{...cur,...cnt(cur.id)}:null,present,
  results:cur&&ql&&B?(peo||[]).filter(p=>p.branch_id===B&&!here.has(p.id)&&(String(p.full_name||'').toLowerCase().includes(ql)||phoneMatches(p.phone,ql,bCcMap.get(p.branch_id)||'ZM'))).slice(0,10).map(enrichP):[],
  directory:dir.slice(0,1000),types:['Sunday Service','Midweek Service','Prayer Meeting','Youth Service','Other']}}

async function sbAttAct(env,B,by,b){
 if(b.a==='start'){if(!okDate(b.date||''))throw Object.assign(new Error('Choose a valid date.'),{status:400,public:true});
  let s=(await sb(env,`services?branch_id=eq.${B}&service_date=eq.${b.date}&service_type=eq.${encodeURIComponent(b.type)}`))?.[0];
  if(!s){s=(await sb(env,'services',{m:'POST',b:{branch_id:B,service_date:b.date,service_type:b.type,is_open:true,created_by:by},prefer:'return=representation'}))[0];
   await sb(env,'audit_log',{m:'POST',b:{actor:by,action:'service_start',detail:b.type+' '+b.date},prefer:'return=minimal'})}
  return{ok:true,id:s.id}}
 if(b.a==='toggle'){const s=(await sb(env,`services?id=eq.${+b.s||0}&branch_id=eq.${B}`))[0];if(!s)throw Object.assign(new Error('Invalid service.'),{status:400,public:true});
  await sb(env,`services?id=eq.${s.id}`,{m:'PATCH',b:{is_open:!s.is_open},prefer:'return=minimal'});return{ok:true}}
 if(b.a==='checkin'){const s=(await sb(env,`services?id=eq.${+b.s||0}&branch_id=eq.${B}`))[0],p=(await sb(env,`people?id=eq.${+b.pid||0}&branch_id=eq.${B}`))[0];
  if(!s||!p)throw Object.assign(new Error('Choose a service and a person.'),{status:400,public:true});
  await sb(env,'attendance?on_conflict=service_id,person_id',{m:'POST',b:{service_id:s.id,person_id:p.id,via:'secretary'},prefer:'resolution=ignore-duplicates'});
  return{ok:true,message:p.full_name+' marked present.'}}
 if(b.a==='uncheck'){const s=(await sb(env,`services?id=eq.${+b.s||0}&branch_id=eq.${B}`))[0];if(!s)throw Object.assign(new Error('Invalid service.'),{status:400,public:true});
  await sb(env,`attendance?service_id=eq.${s.id}&person_id=eq.${+b.pid||0}`,{m:'DELETE',prefer:'return=minimal'});return{ok:true,message:'Removed from this service.'}}
 if(b.a==='add'){const brInfo=(await sb(env,`branches?id=eq.${B}&select=country_code,default_lang`).catch(()=>[]))[0]||{};
  const cc=validCountry(b.country_code,brInfo.country_code||'ZM'),lang=validLang(b.preferred_language,brInfo.default_lang||'en');
  const name=String(b.name||'').trim(),addr=String(b.address||'').trim(),rawPh=String(b.phone||'').trim();
  if(!name||!addr)throw Object.assign(new Error('Full names and address are required.'),{status:400,public:true});
  let ph=null;
  if(rawPh){const chk=validateE164(rawPh,cc);if(!chk.ok)throw Object.assign(new Error(chk.error),{status:400,public:true});ph=chk.e164}
  const kind=b.kind==='member'?'member':'visitor';
  const p=(await sb(env,'people',{m:'POST',b:{branch_id:B,full_name:name,address:addr,phone:ph,country_code:cc,preferred_language:lang,kind,notes:b.notes||'',created_by:by},prefer:'return=representation'}))[0];
  let m=name+' added.';if(b.present&&+b.s){await sb(env,'attendance?on_conflict=service_id,person_id',{m:'POST',b:{service_id:+b.s,person_id:p.id,via:'secretary'},prefer:'resolution=ignore-duplicates'});m+=' Marked present.'}
  return{ok:true,message:m}}
 if(b.a==='edit'){const p=(await sb(env,`people?id=eq.${+b.id||0}&branch_id=eq.${B}`))[0];if(!p)throw Object.assign(new Error('Person not found.'),{status:400,public:true});
  const brInfo=(await sb(env,`branches?id=eq.${B}&select=country_code,default_lang`).catch(()=>[]))[0]||{};
  const cc=validCountry(b.country_code,validCountry(p.country_code,brInfo.country_code||'ZM')),lang=validLang(b.preferred_language,validLang(p.preferred_language,brInfo.default_lang||'en'));
  const rawPh=String(b.phone||'').trim();let ph=p.phone;
  if(!p.member_id){if(!rawPh)ph=null;else{const chk=validateE164(rawPh,cc);if(!chk.ok)throw Object.assign(new Error(chk.error),{status:400,public:true});ph=chk.e164}}
  const n=String(b.name||'').trim(),ad=String(b.address||'').trim();
  if(!n||!ad)throw Object.assign(new Error('Full names and address are required.'),{status:400,public:true});
  await sb(env,`people?id=eq.${p.id}`,{m:'PATCH',b:{full_name:n,address:ad,phone:ph,country_code:cc,preferred_language:lang,notes:b.notes||''},prefer:'return=minimal'});return{ok:true,message:'Details updated.'}}
 if(b.a==='convert'){const p=(await sb(env,`people?id=eq.${+b.id||0}&branch_id=eq.${B}`))[0];if(!p||p.kind!=='visitor')throw Object.assign(new Error('Only a visitor can be made a member.'),{status:400,public:true});
  await sb(env,`people?id=eq.${p.id}`,{m:'PATCH',b:{kind:'member'},prefer:'return=minimal'});return{ok:true,message:p.full_name+' is now a member.'}}
 throw Object.assign(new Error('Not found'),{status:404,public:true})}

async function sbBudgetVsActual(env,yr,scopeIds,fb=0,dbUse=sb,fc='ALL',intl=DEFAULT_INTL){
 const inB=(id,cc)=>(!scopeIds||scopeIds.includes(id))&&(!fb||id===fb)&&(!fc||fc==='ALL'||cc===fc);
 const [buds,exps,brs]=await Promise.all([
  dbUse(`branch_budgets?budget_year=eq.${yr}&order=branch_id.asc,category.asc`).catch(()=>[]),
  dbUse('expenses?status=eq.approved&order=id.desc').catch(()=>[]),
  dbUse('branches?select=id,name,kind,country_code,currency_code')]);
 const bMap=new Map((brs||[]).map(x=>[x.id,normUnit(x)]));
 const consCur=intl?.consolidationCurrency||'ZMW';
 const spent=new Map();
 for(const e of (exps||[])){
  if(!String(e.expense_date||'').startsWith(String(yr)))continue;
  const k=e.branch_id+'|'+String(e.category||'').trim().toLowerCase();
  spent.set(k,(spent.get(k)||0)+Number(e.amount||0));
 }
 return(buds||[]).filter(b=>{const u=bMap.get(b.branch_id);return inB(b.branch_id,u?.country_code||'ZM')}).map(b=>{
  const u=bMap.get(b.branch_id)||{label:'',country_code:'ZM',currency_code:'ZMW'};
  const bud=+b.amount||0,k=b.branch_id+'|'+String(b.category||'').trim().toLowerCase(),act=Math.round((spent.get(k)||0)*100)/100;
  const pct=bud>0?Math.round((act/bud)*1000)/10:(act>0?100:0);
  const warn=bud>0?(act/bud)*100>90:act>0;
  return{id:b.id,branch_id:b.branch_id,country_code:u.country_code,currency_code:u.currency_code,Year:b.budget_year,Country:countryOf(u.country_code).name,Branch:u.label,Category:b.category,Currency:u.currency_code,Budget:bud,Actual:act,Remaining:Math.round((bud-act)*100)/100,Consolidated_Actual:convertAmount(act,u.currency_code,consCur,intl?.ratesToZmw),Pct_Used:pct,Status:warn?'WARNING (>90%)':'OK',warning:warn}})}

async function sbReport(env,f,scopeIds,dbUse=sb,intl=DEFAULT_INTL){
 const fb=+f.branch||0,fc=String(f.country||'ALL').toUpperCase();
 const brs=(await dbUse('branches?select=id,name,kind,parent_id,is_main,country_code,currency_code,default_lang')).map(normUnit);
 const bMap=new Map(brs.map(x=>[x.id,x]));
 const inB=id=>{const u=bMap.get(id);return(!scopeIds||scopeIds.includes(id))&&(!fb||id===fb)&&(!fc||fc==='ALL'||(u?.country_code||'ZM')===fc)};
 const bn=Object.fromEntries(brs.map(x=>[x.id,x.label])),k=f.kind;
 const consCur=['ZMW','USD'].includes(String(f.currency||'').toUpperCase())?String(f.currency).toUpperCase():(intl?.consolidationCurrency||'ZMW');
 const consCol='Consolidated_'+consCur;
 if(k==='budgets'){
  const yr=/^\d{4}$/.test(String(f.year||''))?+f.year:+((f.to||f.from||today()).slice(0,4));
  const rows=await sbBudgetVsActual(env,yr,scopeIds,fb,dbUse,fc,intl);
  return rows.map(({Year,Country,Branch,Category,Currency,Budget,Actual,Remaining,Pct_Used,Status})=>({Year,Country,Branch,Category,Currency,Budget,Actual,Remaining,Pct_Used,Status}))}
 if(k==='financial'){
  const from=okDate(f.from||'')?f.from:'1900-01-01',to=okDate(f.to||'')?f.to:'2999-12-31';
  const [off,exp]=await Promise.all([dbUse('offerings?order=id.desc'),dbUse('expenses?order=id.desc').catch(()=>[])]);
  const selBrs=brs.filter(b=>inB(b.id));
  const rows=selBrs.map(b=>{
   const inc=(off||[]).filter(x=>!x.voided&&x.branch_id===b.id&&x.created_at.slice(0,10)>=from&&x.created_at.slice(0,10)<=to).reduce((a,x)=>a+ +x.amount,0);
   const expA=(exp||[]).filter(x=>x.status==='approved'&&x.branch_id===b.id&&x.expense_date>=from&&x.expense_date<=to).reduce((a,x)=>a+ +x.amount,0);
   const bal=inc-expA;
   const cInc=convertAmount(inc,b.currency_code,consCur,intl?.ratesToZmw),cExp=convertAmount(expA,b.currency_code,consCur,intl?.ratesToZmw);
   return{Country:countryOf(b.country_code).name,Branch:b.label,Currency:b.currency_code,Income:inc,Approved_Expenses:expA,Balance:bal,[consCol]:Math.round((cInc-cExp)*100)/100}});
  const cwBrs=brs.filter(b=>(!scopeIds||scopeIds.includes(b.id))&&(!fc||fc==='ALL'||b.country_code===fc));
  let cwInc=0,cwExp=0;
  for(const b of cwBrs){
   const inc=(off||[]).filter(x=>!x.voided&&x.branch_id===b.id&&x.created_at.slice(0,10)>=from&&x.created_at.slice(0,10)<=to).reduce((a,x)=>a+ +x.amount,0);
   const expA=(exp||[]).filter(x=>x.status==='approved'&&x.branch_id===b.id&&x.expense_date>=from&&x.expense_date<=to).reduce((a,x)=>a+ +x.amount,0);
   cwInc+=convertAmount(inc,b.currency_code,consCur,intl?.ratesToZmw);
   cwExp+=convertAmount(expA,b.currency_code,consCur,intl?.ratesToZmw);
  }
  cwInc=Math.round(cwInc*100)/100;cwExp=Math.round(cwExp*100)/100;
  return[...rows,{Country:'All',Branch:'CHURCH-WIDE TOTAL',Currency:consCur,Income:cwInc,Approved_Expenses:cwExp,Balance:Math.round((cwInc-cwExp)*100)/100,[consCol]:Math.round((cwInc-cwExp)*100)/100}]}
 if(k==='people'){const ps=await dbUse('people?order=full_name.asc');return ps.filter(p=>inB(p.branch_id)).map(p=>({Country:countryOf(bMap.get(p.branch_id)?.country_code||'ZM').name,Fellowship:bn[p.branch_id]||'',Name:p.full_name,Type:p.kind,Phone:p.phone||'',Address:p.address}))}
 if(k==='attendance'){const at=await dbUse('attendance?select=via,services(branch_id,service_date,service_type),people(full_name,kind,phone,address)');
  return at.filter(x=>x.services&&inB(x.services.branch_id)&&x.services.service_date>=f.from&&x.services.service_date<=f.to).map(x=>({Date:x.services.service_date,Service:x.services.service_type,Country:countryOf(bMap.get(x.services.branch_id)?.country_code||'ZM').name,Fellowship:bn[x.services.branch_id]||'',Name:x.people?.full_name||'',Type:x.people?.kind||'',Phone:x.people?.phone||'',Address:x.people?.address||'',Checked_in_by:x.via}))}
 if(k==='pledges'){const pl=await dbUse('pledges?select=amount,members(full_name,phone,branch_id),programs(title),pledge_payments(amount)');
  return pl.filter(x=>x.members&&inB(x.members.branch_id)).map(x=>{const u=bMap.get(x.members.branch_id),paid=(x.pledge_payments||[]).reduce((a,y)=>a+Number(y.amount),0);return{Member:x.members.full_name,Phone:x.members.phone,Country:countryOf(u?.country_code||'ZM').name,Fellowship:bn[x.members.branch_id]||'',Program:x.programs?.title||'',Currency:u?.currency_code||'ZMW',Pledged:+x.amount,Paid:paid,Balance:+x.amount-paid}})}
 const off=await dbUse('offerings?order=id.desc');
 return off.filter(x=>inB(x.branch_id)&&x.created_at.slice(0,10)>=f.from&&x.created_at.slice(0,10)<=f.to&&(!f.type||x.type===f.type)).map(x=>{const u=bMap.get(x.branch_id),cur=u?.currency_code||'ZMW',amt=+x.amount;return{Receipt_No:x.receipt_no||'',Date:x.created_at.slice(0,16).replace('T',' '),Country:countryOf(u?.country_code||'ZM').name,Fellowship:bn[x.branch_id]||'',Type:x.type,Category:x.category,Given_by:x.sender||'',Reference:x.reference||'',Currency:cur,Amount:amt,[consCol]:convertAmount(amt,cur,consCur,intl?.ratesToZmw),Status:x.voided?'VOIDED':''}})}

/* ---- admin & Super Admin ---- */
async function adminRoute(req,env,p,q,b,ip){
 const sid=await who(env,req,'khs'),did=await who(env,req,'khd');
 const staffRow=sid?(await sb(env,`staff?id=eq.${sid}&active=eq.true&select=*,branches(name)`))[0]:null;
 const staffAdmin=staffRow&&(staffRow.role==='superadmin'||staffRow.role==='admin')?staffRow:null;
 let devUser=null,devJwt=null;
 if(did){devJwt=await mkDevJwt(env,did);devUser=(await devSb(env,devJwt,`dev_accounts?id=eq.${did}&active=eq.true&select=id,username,full_name,active`).catch(()=>[]))[0]||null}
 const wantDev=!!devUser&&(!staffAdmin||q.unit_id!==undefined||b.unit_id!==undefined);
 if(!wantDev&&!staffAdmin)return json({error:'Please sign in.'},401,CLEAR_S);
 const isDev=wantDev;
 const dbUse=(path,o)=>isDev?devSb(env,devJwt,path,o):sb(env,path,o);
 const auditDev=(action,detail='')=>isDev?devSb(env,devJwt,'dev_audit',{m:'POST',b:{dev_id:devUser.id,action,detail:String(detail||''),ip},prefer:'return=minimal'}):Promise.resolve();
 const auditStaff=(action,detail='')=>!isDev?sb(env,'audit_log',{m:'POST',b:{actor:tag,action,detail:String(detail||''),ip},prefer:'return=minimal'}):auditDev(action,detail);
 const allB=(await dbUse('branches?select=*&order=is_main.desc,name.asc')).map(normUnit);
 const rawUid=q.unit_id??b.unit_id;
 const devUnitId=isDev&&rawUid!==undefined&&rawUid!==null&&rawUid!==''&&rawUid!=='all'?+rawUid:null;
 if(isDev&&devUnitId!==null&&(!Number.isInteger(devUnitId)||!allB.some(x=>x.id===devUnitId)))return bad('Invalid unit_id.');
 const isSuper=isDev?devUnitId===null:staffAdmin.role==='superadmin';
 const me=isDev?{id:devUser.id,role:isSuper?'superadmin':'admin',branch_id:devUnitId,full_name:devUser.full_name,username:devUser.username,privileges:GRANT.map(g=>g[0]),branches:devUnitId?{name:allB.find(x=>x.id===devUnitId)?.name||''}:null}:staffAdmin;
 const unitScope=isSuper?null:me.branch_id;
 if(!isDev&&!await featOn(env,isSuper?'app.superadmin':'app.admin',unitScope))return bad('This app is currently disabled.',403);
 const feats=isDev?{}:await myFeats(env,unitScope),flagOn=k=>isDev?true:feats['admin.menu.'+k]!==false,v2On=k=>isDev?true:feats['feature.'+k]!==false;
 const scope=isSuper?null:kidsOf(allB,me.branch_id);
 const can=pr=>isDev||isSuper||(me.privileges||[]).includes(pr),by=isDev?'developer:'+devUser.username:me.username,tag=isDev?'developer:'+devUser.username:me.role+':'+by,post=req.method==='POST';
 const units=()=>allB.filter(x=>!scope||scope.includes(x.id));
 const bMap=new Map(allB.map(x=>[x.id,x]));
 const featSet=async()=>((await dbUse("settings?key=eq.features&select=value"))[0]?.value)||{assets:false};
 const getThreshold=async()=>{const s=(await dbUse("settings?key=eq.approval_threshold&select=value").catch(()=>[]))[0];const n=Number(s?.value?.amount);return Number.isFinite(n)&&n>=0?n:500};
 const lockedSet=async()=>{try{const rows=isDev?await devRpc(env,devJwt,'dev_locked_idents',{}):await rpc(env,'locked_idents',{});return new Set((rows||[]).map(x=>x.ident))}catch{return new Set()}};
 const myUnitObj=unitScope?bMap.get(unitScope):null;
 if(p==='/api/admin/me'){
  const [fs,intl]=await Promise.all([featSet(),getIntl(dbUse)]);
  const mods=await modulesForWorker(env,fs,feats,unitScope,isDev);
  const tabs=['overview',...(isSuper?['units','admins']:[]),...(!isSuper&&can('fellowships')&&(!myUnitObj||['center','branch'].includes(myUnitObj.kind))?['fellowships']:[]),...(isSuper||can('leaders')?['leaders']:[]),...(isSuper||can('departments')?['departments']:[]),...(isSuper||can('engagements')?['engagements']:[]),...(can('accounts')&&flagOn('accounts')?['accounts']:[]),...(can('members')&&flagOn('members')?['members']:[]),...(can('events')&&flagOn('events')?['events']:[]),...(can('programs')&&flagOn('programs')?['programs']:[]),...(can('announcements')&&v2On('announcements')?['announcements']:[]),...(can('expenses')&&v2On('expenses')?['expenses']:[]),...(can('budgets')&&v2On('budgets')?['budgets']:[]),...(can('void')&&v2On('two_step_approval')?['approvals']:[]),...(can('attendance')&&flagOn('attendance')?['attendance']:[]),...(can('reports')&&flagOn('reports')?['reports']:[]),...(mods.assets&&can('assets')?['assets']:[]),...(can('audit')&&flagOn('audit')?['audit']:[]),...(isSuper?['profile']:[])];
  const br=isSuper?{brand:'KINGDOM HERALDS INTERNATIONAL CHURCH'}:await brandOf(env,me.branch_id,me.branches?.name||'');
  const myCc=validCountry(me.country_code,unitScope?(bMap.get(unitScope)?.country_code||'ZM'):(intl.hqCountry||'ZM'));
  const myLang=validLang(me.preferred_language,unitScope?(bMap.get(unitScope)?.default_lang||intl.defaultLang||'en'):(intl.defaultLang||'en'));
  return json({role:me.role,is_dev:isDev,must_change_password:!!(!isDev&&staffAdmin?.must_change_password),name:me.full_name,country_code:myCc,preferred_language:myLang,tabs,unit:isSuper?'KINGDOM HERALDS INTERNATIONAL CHURCH':br.branch,brand:br.brand,privileges:me.privileges||[],features:feats,modules:mods,canVoid:can('void'),intl})}
 if(!isDev&&staffAdmin?.must_change_password&&!(p==='/api/admin/account'&&b?.a==='own'))return bad('Please set your permanent password first.',403);
 if(p==='/api/admin/overview'){
  const us=units(),inS=scope?`branch_id=in.(${scope.join(',')})&`:'';
  const [recent,ts,thr,intl,fs]=await Promise.all([dbUse(`offerings?${inS}order=id.desc&limit=40`),Promise.all(us.map(x=>rpc(env,'branch_totals',{p_branch:x.id}))),getThreshold(),getIntl(dbUse),featSet()]);
  const mods=await modulesForWorker(env,fs,feats,unitScope,isDev);
  const bnMap=Object.fromEntries(allB.map(x=>[x.id,x.label]));
  const rows=us.map((x,i)=>{const a=ts[i]||[],pT=+(a.find(y=>y.type==='physical')?.today||0),dT=+(a.find(y=>y.type==='digital')?.today||0),m=+(a.find(y=>y.type==='physical')?.month||0)+ +(a.find(y=>y.type==='digital')?.month||0);return{id:x.id,name:x.label,is_main:x.is_main,kind:x.kind,parent_id:x.parent_id,country_code:x.country_code,currency_code:x.currency_code,default_lang:x.default_lang,today:pT+dT,month:m}});
  const tot=rows.reduce((a,r)=>({today:a.today+r.today,month:a.month+r.month}),{today:0,month:0});
  return json({rows,totals:{pToday:tot.today,dToday:0,month:tot.month},canVoid:can('void'),threshold:thr,intl,modules:mods,units:us,recent:(recent||[]).map(x=>({...x,bn:bnMap[x.branch_id]||'',country_code:bMap.get(x.branch_id)?.country_code||'ZM',currency_code:bMap.get(x.branch_id)?.currency_code||'ZMW'}))})}
 if(p==='/api/admin/receipt'&&!post){
  if(!v2On('receipts'))return bad('Receipts are currently disabled.',403);
  const o=(await dbUse(`offerings?id=eq.${+q.id||0}`))[0];
  if(!o||(scope&&!scope.includes(o.branch_id)))return bad('Receipt not found.',404);
  const u=bMap.get(o.branch_id);
  const [br,prof,txs]=await Promise.all([brandOf(env,o.branch_id,u?.label||''),dbUse("settings?key=eq.profile&select=value").catch(()=>[]),dbUse(`online_transactions?offering_id=eq.${o.id}&status=eq.succeeded&limit=1`).catch(()=>[])]);
  const tx=txs?.[0]||null;
  return json({receipt:{...o,amount:+o.amount,branch:br.branch,brand:br.brand,country_code:u?.country_code||'ZM',currency_code:u?.currency_code||'ZMW',date:String(o.created_at||'').slice(0,10),flw_ref:tx?.flw_ref||o.reference||null,payment_method:tx?.payment_method||null,account_masked:tx?.account_masked||null,provider_fee:tx?.provider_fee??null,vat_fee:tx?.vat_fee??null,dev_fee:tx?.dev_fee??null,total_charged:tx?.total_charged??null,net_settled:tx?.net_settled??null},church:prof?.[0]?.value||{}})}
 if(p==='/api/admin/online-giving'){
  if(!isSuper)return bad('Only the Super Admin can do that.',403);
  const onlineOn=isDev||(await stubOn(env,'stub.mobile_money',unitScope));
  if(!onlineOn)return bad('Online Giving Gateway is currently disabled.',403);
  if(!post){
   const inS=scope?`branch_id=in.(${scope.join(',')})&`:'';
   const txs=await dbUse(`online_transactions?${inS}order=id.desc&limit=40`).catch(()=>[]);
   return json({enabled:true,units:units(),methods:ONLINE_PAYMENT_METHODS,transactions:txs||[]});
  }
  const brId=b.branch_id?+b.branch_id:(units()[0]?.id||1);
  const brObj=bMap.get(brId);
  if(!brObj||(scope&&!scope.includes(brId)))return bad('Choose a valid church unit.');
  const method=String(b.payment_method||'mtn_momo').trim();
  if(!ONLINE_PAYMENT_METHODS.some(m=>m.id===method))return bad('Choose a valid payment method.');
  const gift=Math.round(parseFloat(b.gift_amount)*100)/100;
  if(!(gift>0&&gift<1e7))return bad('Enter a valid gift amount.');
  const tCc=brObj.country_code||'ZM',tCur=brObj.currency_code||'ZMW';
  let acctMasked='';
  if(method==='card'){
   const brand=['Visa','Mastercard'].includes(String(b.card_brand||'').trim())?String(b.card_brand).trim():'Visa';
   const last4=String(b.card_last4||'4242').replace(/\D/g,'').slice(-4);
   const exp=String(b.card_expiry||'12/28').trim();
   if(last4.length!==4)return bad('Enter the last 4 digits of the card.');
   if(!/^(0[1-9]|1[0-2])\/\d{2}$/.test(exp))return bad('Enter a valid card expiry (MM/YY).');
   acctMasked=`${brand} •••• ${last4} (${exp})`;
  }else{
   const pCc=validCountry(b.phone_country_code,tCc);
   const chk=validateE164(b.phone||countryOf(pCc).sampleMomo,pCc);
   if(!chk.ok)return bad(chk.error);
   acctMasked=maskPhone(chk.e164);
  }
  const fees=computeOnlineGivingFees(gift,b.giver_covers_fees!==false);
  const cat=['Tithe','Offering','Thanksgiving','Seed','Building Fund'].includes(b.category)?b.category:'Offering';
  const flwRef=`FLW-KHI-${today().slice(0,4)}${String(Date.now()).slice(-4)}`;
  const donor=String(b.donor_name||me.full_name||'Admin Preview').trim().slice(0,100);
  if(b.simulate==='fail'){
   const txFail=(await dbUse('online_transactions',{m:'POST',b:{branch_id:brId,member_id:null,pledge_id:null,category:cat,payment_method:method,account_masked:acctMasked,flw_ref:flwRef,currency_code:tCur,gift_amount:fees.giftAmount,provider_fee:fees.providerFee,vat_fee:fees.vatFee,dev_fee:fees.devFee,giver_covers_fees:fees.giverCoversFees,total_charged:fees.totalCharged,net_settled:fees.netSettled,status:'failed',receipt_no:null,offering_id:null,created_by:tag},prefer:'return=representation'}))[0];
   await auditStaff('online_giving_failed',`${flwRef} ${money(fees.giftAmount,tCur)}`);
   return json({ok:false,status:'failed',transaction:txFail,message:`Gateway simulation declined (${flwRef}). No offering posted.`});
  }
  const off=(await dbUse('offerings',{m:'POST',b:{branch_id:brId,type:'digital',category:cat,amount:fees.giftAmount,sender:donor,reference:flwRef,note:`Online Gateway (${ONLINE_PAYMENT_METHODS.find(m=>m.id===method)?.label||method}) · ${flwRef}`,recorded_by:'flutterwave'},prefer:'return=representation'}))[0];
  const tx=(await dbUse('online_transactions',{m:'POST',b:{branch_id:brId,member_id:null,pledge_id:null,category:cat,payment_method:method,account_masked:acctMasked,flw_ref:flwRef,currency_code:tCur,gift_amount:fees.giftAmount,provider_fee:fees.providerFee,vat_fee:fees.vatFee,dev_fee:fees.devFee,giver_covers_fees:fees.giverCoversFees,total_charged:fees.totalCharged,net_settled:fees.netSettled,status:'succeeded',receipt_no:off?.receipt_no,offering_id:off?.id||null,created_by:tag},prefer:'return=representation'}))[0];
  await auditStaff('online_giving_succeeded',`${flwRef} ${money(fees.giftAmount,tCur)} (${method})`);
  return json({ok:true,status:'succeeded',transaction:tx,receipt:{id:off?.id||tx?.id,receipt_no:off?.receipt_no,date:today(),created_at:tx?.created_at||new Date().toISOString(),branch:brObj.label,brand:brObj.label,country_code:tCc,currency_code:tCur,type:'digital',category:cat,amount:fees.giftAmount,sender:donor,recorded_by:'Flutterwave Gateway',note:`${method} · ${acctMasked}`,flw_ref:flwRef,provider_fee:fees.providerFee,vat_fee:fees.vatFee,dev_fee:fees.devFee,total_charged:fees.totalCharged,net_settled:fees.netSettled},message:`Preview payment confirmed (${off?.receipt_no||flwRef}).`})}
 if(p==='/api/admin/fellowships'){if(!isSuper)return bad('Only the Super Admin can do that.',403);if(!post)return json(allB);
  const par=b.parent?+b.parent:null,kind=['center','branch','fellowship'].includes(b.kind)?b.kind:'fellowship';
  const parObj=par?bMap.get(par):null;
  if(par&&!parObj)return bad('Choose a valid parent.');
  const cc=String(b.country_code||parObj?.country_code||'ZM').toUpperCase();
  const cMeta=countryOf(cc);
  const cur=b.currency_code&&cMeta.currencies.includes(String(b.currency_code).toUpperCase())?String(b.currency_code).toUpperCase():(parObj&&parObj.country_code===cc?parObj.currency_code:cMeta.currency);
  const defLang=LANGUAGES.some(l=>l.code===String(b.default_lang||'').toLowerCase())?String(b.default_lang).toLowerCase():(parObj?.default_lang||'en');
  const momoChk=validateMomoForCountry(b.momo,cc);if(!momoChk.ok)return bad(momoChk.error);
  if(b.a==='add'){const nm=String(b.name||'').trim();if(!nm)return bad('Enter a name.');
   const isMain=kind==='center'&&(b.is_main===true||b.is_main==='true'||!allB.some(x=>x.is_main));
   const u=(await dbUse('branches',{m:'POST',b:{name:nm,kind,parent_id:par,is_main:isMain,momo_number:momoChk.val,country_code:cc,currency_code:cur,default_lang:defLang},prefer:'return=representation'}))[0];
   await auditStaff('admin_add_unit',`${unitLabel(u)} [${cc}·${cur}]`);
   await auditStaff('unit_created',`${KW[kind]||'Fellowship'} | ${unitLabel(u)} | Parent: ${parObj?parObj.label:'Top-Level'} | Country: ${cc} · ${cur}`);
   return json({ok:true,id:u?.id,unit:normUnit(u),message:unitLabel(u)+' added.'})}
  const nm=String(b.name||'').trim();const uid=+b.id||0;
  if(par&&kidsOf(allB,uid).includes(par))return bad('A unit cannot sit under itself or under one of its own fellowships.');
  const patch={name:nm,kind,parent_id:par,momo_number:momoChk.val,country_code:cc,currency_code:cur,default_lang:defLang,...(kind==='center'&&b.is_main!==undefined?{is_main:!!(b.is_main===true||b.is_main==='true')}:kind!=='center'?{is_main:false}:{})};
  await dbUse(`branches?id=eq.${uid}`,{m:'PATCH',b:patch,prefer:'return=minimal'});
  await auditStaff('admin_edit_unit',`${unitLabel({name:nm,kind})} [${cc}·${cur}]${parObj?' (under '+parObj.label+')':' (standalone)'}`);return json({ok:true,message:'Saved.'})}
 if(p==='/api/admin/branch-fellowships'){if(!can('fellowships'))return bad('You do not have permission for that.',403);
  if(!isSuper&&(!myUnitObj||!['center','branch'].includes(myUnitObj.kind)))return bad('Only Centre or Branch Admins can manage child fellowships.',403);
  if(!post)return json({canAll:isSuper,parentUnit:myUnitObj||null,units:units(),intl:await getIntl(dbUse)});
  if(b.kind&&String(b.kind).toLowerCase()!=='fellowship')return bad('Centres and Branches can only be created by the Super Admin.',403);
  if(b.a==='add'){
   const nm=String(b.name||'').trim();if(!nm)return bad('Enter a name.');
   const par=(b.parent!==undefined&&b.parent!==''&&b.parent!==null)?+b.parent:me.branch_id;
   const parObj=par?bMap.get(par):null;
   if(!parObj||(!isSuper&&(!scope||!scope.includes(par))))return bad('You can only add fellowships under your own assigned Centre.',403);
   if(!['center','branch'].includes(parObj.kind))return bad('A fellowship must sit under a Centre or Branch.');
   if(allB.some(x=>String(x.name||'').toUpperCase()===nm.toUpperCase()&&x.kind==='fellowship'))return bad('That fellowship already exists.');
   const cc=parObj.country_code||'ZM',cur=parObj.currency_code||countryOf(cc).currency;
   const defLang=LANGUAGES.some(l=>l.code===String(b.default_lang||'').toLowerCase())?String(b.default_lang).toLowerCase():(parObj.default_lang||'en');
   const momoChk=validateMomoForCountry(b.momo,cc);if(!momoChk.ok)return bad(momoChk.error);
   const u=(await dbUse('branches',{m:'POST',b:{name:nm,kind:'fellowship',parent_id:par,is_main:false,momo_number:momoChk.val,country_code:cc,currency_code:cur,default_lang:defLang},prefer:'return=representation'}))[0];
   await auditStaff('unit_created',`Fellowship | ${unitLabel(u)} | Parent: ${parObj.label} | Country: ${cc} · ${cur}`);
   return json({ok:true,id:u?.id,unit:normUnit(u),message:unitLabel(u)+' added.'});
  }
  const uid=+b.id||0,curRow=bMap.get(uid);if(!curRow)return bad('Not found',404);
  if(!isSuper&&(!scope||!scope.includes(uid)||uid===me.branch_id||curRow.kind!=='fellowship'))return bad('Admins can only edit fellowships under their assigned Centre.',403);
  const par=(b.parent!==undefined&&b.parent!==''&&b.parent!==null)?+b.parent:curRow.parent_id;
  const parObj=par?bMap.get(par):null;
  if(!parObj||(!isSuper&&(!scope||!scope.includes(par)))||!['center','branch'].includes(parObj.kind)||kidsOf(allB,uid).includes(par))return bad('Choose a valid parent Centre or Branch in your area.',403);
  const nm=String(b.name||'').trim()||curRow.name;
  const cc=parObj.country_code||curRow.country_code||'ZM',cur=parObj.currency_code||countryOf(cc).currency;
  const defLang=LANGUAGES.some(l=>l.code===String(b.default_lang||'').toLowerCase())?String(b.default_lang).toLowerCase():(curRow.default_lang||parObj.default_lang||'en');
  const momoChk=validateMomoForCountry(b.momo,cc);if(!momoChk.ok)return bad(momoChk.error);
  await dbUse(`branches?id=eq.${uid}`,{m:'PATCH',b:{name:nm,kind:'fellowship',parent_id:par,momo_number:momoChk.val,country_code:cc,currency_code:cur,default_lang:defLang},prefer:'return=minimal'});
  await auditStaff('admin_edit_unit',`Fellowship | ${unitLabel({name:nm,kind:'fellowship'})} | Parent: ${parObj.label} | Country: ${cc} · ${cur}`);
  return json({ok:true,message:'Saved.'})}
 if(p==='/api/admin/admins'){if(!isSuper)return bad('Only the Super Admin can do that.',403);
  const [st,lk]=await Promise.all([dbUse("staff?role=eq.admin&select=id,username,full_name,email,phone,country_code,preferred_language,branch_id,privileges,active"),lockedSet()]);
  const bnMap=Object.fromEntries(allB.map(x=>[x.id,x.label]));
  return json({admins:(st||[]).map(s=>({...s,unit:bnMap[s.branch_id]||'',country_code:validCountry(s.country_code,bMap.get(s.branch_id)?.country_code||'ZM'),preferred_language:validLang(s.preferred_language,bMap.get(s.branch_id)?.default_lang||'en'),locked:lk.has('s:'+String(s.username||'').toLowerCase())})),units:allB,grantable:GRANT,blocked:BLOCK})}
 if(p==='/api/admin/admin'){if(!isSuper)return bad('Only the Super Admin can do that.',403);
  const chkPrivs=arr=>{const list=Array.isArray(arr)?arr:[];const inv=list.find(x=>!GRANT.some(g=>g[0]===x));if(inv)throw Object.assign(new Error(`"${inv}" is reserved for the Super Admin and cannot be given to an admin.`),{status:400,public:true});return list};
  if(b.a==='create'){const cc=validCountry(b.country_code,bMap.get(+b.branch)?.country_code||'ZM'),lang=validLang(b.preferred_language,bMap.get(+b.branch)?.default_lang||'en'),em=parseEmail(b.email),ph=parsePhone(b.phone,cc),privs=chkPrivs(b.privileges);if(!em.ok)return bad('Enter a valid email address or leave it blank.');if(!ph.ok)return bad(ph.error||`Enter a valid phone number for ${countryOf(cc).name} (e.g. ${countryOf(cc).sampleMomo}) or leave it blank.`);
   const sid=isDev?await devRpc(env,devJwt,'dev_create_staff',{p_role:'admin',p_branch:+b.branch,p_slot:null,p_name:String(b.name||''),p_username:String(b.username||''),p_password:String(b.password||''),p_privileges:privs})
    :await rpc(env,'create_staff',{p_role:'admin',p_branch:+b.branch,p_slot:null,p_name:String(b.name||''),p_username:String(b.username||''),p_password:String(b.password||''),p_privileges:privs});
   if(sid)await dbUse(`staff?id=eq.${sid}`,{m:'PATCH',b:{country_code:cc,preferred_language:lang,...(em.val?{email:em.val}:{}),...(ph.val?{phone:ph.val}:{})},prefer:'return=minimal'});
   await auditDev('admin_create_admin',b.username);return json({ok:true,message:'Admin created.'})}
  if(b.a==='privileges'){const privs=chkPrivs(b.privileges);await dbUse(`staff?id=eq.${+b.id}&role=eq.admin`,{m:'PATCH',b:{privileges:privs},prefer:'return=minimal'});await cascadeRevokeWorker(env,dbUse,+b.id,privs,tag,false,ip);await auditDev('admin_set_privileges','#'+b.id);return json({ok:true,message:'Privileges saved.'})}
  if(b.a==='email'){const s=(await dbUse(`staff?id=eq.${+b.id}&role=eq.admin`))[0];if(!s)return bad('Not found',404);
   const cc=validCountry(b.country_code,validCountry(s.country_code,bMap.get(s.branch_id)?.country_code||'ZM')),lang=b.preferred_language!==undefined?validLang(b.preferred_language,s.preferred_language||'en'):undefined;
   const em=parseEmail(b.email),ph=parsePhone(b.phone,cc);if(!em.ok)return bad('Enter a valid email address or leave it blank.');if(b.phone!==undefined&&!ph.ok)return bad(ph.error||`Enter a valid phone number for ${countryOf(cc).name} or leave it blank.`);
   const patch={email:em.val,country_code:cc,...(lang?{preferred_language:lang}:{}),...(b.phone!==undefined?{phone:ph.val}:{})};
   await dbUse(`staff?id=eq.${s.id}&role=eq.admin`,{m:'PATCH',b:patch,prefer:'return=minimal'});await auditDev('admin_set_email',s.username);return json({ok:true,message:!em.val&&b.phone!==undefined&&ph.val?'Phone saved.':em.val?'Email saved.':'Email cleared.'})}
  if(b.a==='password'){if(isDev)await devRpc(env,devJwt,'dev_set_staff_password',{p_id:+b.id,p_password:String(b.password||'')});
   else await rpc(env,'staff_set_password',{p_id:+b.id,p_password:String(b.password||'')});
   await auditDev('admin_reset','#'+b.id);return json({ok:true,message:'Password changed.'})}
  if(b.a==='toggle'){const s=(await dbUse(`staff?id=eq.${+b.id}&role=eq.admin`))[0];if(!s)return bad('Not found',404);const nextActive=!s.active;await dbUse(`staff?id=eq.${s.id}`,{m:'PATCH',b:{active:nextActive},prefer:'return=minimal'});if(!nextActive)await cascadeRevokeWorker(env,dbUse,s.id,[],tag,true,ip);await auditDev('admin_toggle_admin',s.username);return json({ok:true,message:nextActive?'Admin enabled.':'Admin disabled.'})}
  if(b.a==='delete'){await dbUse(`staff?id=eq.${+b.id}&role=eq.admin`,{m:'DELETE',prefer:'return=minimal'});await cascadeRevokeWorker(env,dbUse,+b.id,[],tag,true,ip);await auditDev('admin_delete_admin','#'+b.id);return json({ok:true,message:'Admin deleted.'})}}
 if(p==='/api/admin/leaders'){if(!can('leaders'))return bad('You do not have permission for that.',403);
  if(!post){const [ps,depts]=await Promise.all([dbUse('people?order=full_name.asc&limit=1000'),dbUse('church_departments?select=id,name,head_person_id,assistant_person_id,member_ids').catch(()=>[])]),bnMap=Object.fromEntries(allB.map(x=>[x.id,x.label])),dm=sbDeptMeta(depts),ql=(q.q||'').toLowerCase();
   const rows=(ps||[]).filter(x=>(!scope||scope.includes(x.branch_id))&&(!ql||String(x.full_name||'').toLowerCase().includes(ql)||phoneMatches(x.phone,ql,bMap.get(x.branch_id)?.country_code||'ZM'))).sort((a,c)=>(c.kind==='leader')-(a.kind==='leader')||String(a.full_name||'').localeCompare(String(c.full_name||''))).slice(0,1000).map(x=>{const meta=dm.get(x.id);return{...x,bn:bnMap[x.branch_id]||'',country_code:validCountry(x.country_code,bMap.get(x.branch_id)?.country_code||'ZM'),preferred_language:validLang(x.preferred_language,bMap.get(x.branch_id)?.default_lang||'en'),department_ids:meta?[...meta.ids]:[],department_names:meta?meta.names:[],leader_appointed_by:x.leader_appointed_by||(x.kind==='leader'?'Apostle Felix Mwamba':null)}});
   return json({canAll:isSuper,scopeName:isSuper?'Church-Wide':(bMap.get(me.branch_id)?.label||''),people:rows})}
  const pe=(await dbUse(`people?id=eq.${+b.id||0}`))[0];if(!pe)return bad('Person not found.',404);
  if(scope&&!scope.includes(pe.branch_id))return bad('That person belongs to a church outside your assigned area.',403);
  const appointedBy=isDev?`Developer (${devUser.full_name})`:(isSuper?me.full_name:`${me.full_name} (${bMap.get(me.branch_id)?.label||''})`);
  if(isDev){
   await devSb(env,devJwt,`people?id=eq.${pe.id}`,{m:'PATCH',b:{kind:b.make?'leader':'member',leader_since:b.make?today():null,leader_appointed_by:b.make?appointedBy:null},prefer:'return=minimal'});
   await auditDev(b.make?'make_leader':'remove_leader',`${pe.full_name} (#${pe.id}) by ${appointedBy}`);
   return json({ok:true,message:pe.full_name+(b.make?' is now a Leader.':' is no longer a Leader.')})}
  return json({ok:true,message:await rpc(env,'set_leader',{p_person:pe.id,p_make:!!b.make,p_by:appointedBy})})}
 if(p==='/api/admin/profile'){if(!isSuper)return bad('Only the Super Admin can do that.',403);
  if(!post){const [pr,fs,thr,smsFlag,ciFlag,intl,deptCfg,deptFlag,mods,astExp]=await Promise.all([dbUse("settings?key=eq.profile&select=value"),featSet(),getThreshold(),smsOn(env,unitScope),featOn(env,'feature.self_checkin',unitScope),getIntl(dbUse),getDeptSmsCfg(dbUse),featOn(env,'feature.dept_sms',unitScope),featSet().then(s=>modulesForWorker(env,s,feats,unitScope,isDev)),explicitFeatFlag(env,'stub.assets',unitScope)]);
   return json({profile:pr?.[0]?.value||{},features:fs,threshold:thr,intl,deptSmsSettings:deptCfg,modules:mods,assetsUnlocked:isDev||astExp===true,systemFeatures:{sms:smsFlag,dept_sms:(deptCfg.enabled!==false)&&(deptFlag!==false),mobile_money:mods.online_giving,self_checkin:ciFlag,assets:mods.assets,backups:mods.backups,sms_sender_id:mods.sms_sender_id}})}
  if(b.feature==='assets'){
   if(!isDev&&(await explicitFeatFlag(env,'stub.assets',unitScope))===false)return bad('Assets module is disabled in Developer Console.',403);
   await dbUse('settings?on_conflict=key',{m:'POST',b:{key:'features',value:{assets:!!b.on}},prefer:'resolution=merge-duplicates,return=minimal'});
   await auditDev('feature_assets',b.on?'on':'off');return json({ok:true,message:'Assets feature switched '+(b.on?'ON':'OFF')+'.'})}
  if(b.deptSms!==undefined){
   const en=b.deptSms.enabled!==false,dt=String(b.deptSms.dispatchTime||'09:00').slice(0,5);
   if(!/^\d{2}:\d{2}$/.test(dt))return bad('Enter a valid daily dispatch time (HH:MM).');
   const clean={enabled:en,dispatchTime:dt};
   await dbUse('settings?on_conflict=key',{m:'POST',b:{key:'dept_sms',value:clean},prefer:'resolution=merge-duplicates,return=minimal'});
   await auditStaff('dept_sms_settings_edit',`Enabled=${en}, DispatchTime=${dt}`);
   return json({ok:true,deptSmsSettings:clean,message:`Department Duty SMS settings saved (${en?'ON':'OFF'}, ${dt}).`})}
  if(b.threshold!==undefined){const t=Math.round(parseFloat(b.threshold)*100)/100;if(!(t>=0&&t<1e7))return bad('Enter a valid threshold amount (0 or higher).');
   await dbUse('settings?on_conflict=key',{m:'POST',b:{key:'approval_threshold',value:{amount:t}},prefer:'resolution=merge-duplicates,return=minimal'});
   await auditStaff('approval_threshold_edit',money(t));return json({ok:true,message:`Two-step approval threshold set to ${money(t)}.`})}
  if(b.intl!==undefined){const clean=sanitizeIntl(b.intl);
   await dbUse('settings?on_conflict=key',{m:'POST',b:{key:'intl',value:clean},prefer:'resolution=merge-duplicates,return=minimal'});
   await auditStaff('intl_settings_edit',`HQ=${clean.hqCountry}, Cons=${clean.consolidationCurrency}, Lang=${clean.defaultLang}, Countries=${clean.enabledCountries.join(',')}`);
   return json({ok:true,intl:clean,message:'International & localization settings saved.'})}
  await dbUse("settings?key=eq.profile",{m:'PATCH',b:{value:b.profile},prefer:'return=minimal'});await auditDev('profile_edit','');return json({ok:true,message:'Profile saved.'})}
 if(p==='/api/admin/departments'){if(!isSuper&&!can('departments'))return bad('You do not have permission for that.',403);
  const intl=await getIntl(dbUse),ctx=await loadDeptContext(env,dbUse,bMap,intl);
  const visDept=d=>isSuper||(d.branch_id!==null&&scope.includes(d.branch_id));
  const visUnit=id=>isSuper||(id!==null&&scope.includes(id));
  const syncMembers=async(deptId,memberIds,headId,asstId)=>{
   await dbUse(`department_members?department_id=eq.${deptId}`,{m:'DELETE',prefer:'return=minimal'}).catch(()=>{});
   const ids=[...new Set([...(Array.isArray(memberIds)?memberIds:[]),...(headId?[headId]:[]),...(asstId?[asstId]:[])].map(Number).filter(Boolean))];
   const rows=ids.map(pid=>{const pe=ctx.pMap.get(pid);if(!pe)return null;return{department_id:deptId,person_id:pe.id,member_id:pe.member_id||null,full_name:pe.full_name,phone:pe.phone||null,email:pe.email||null}}).filter(Boolean);
   if(rows.length)await dbUse('department_members',{m:'POST',b:rows,prefer:'return=minimal'});
  };
  if(!post){
   const depts=ctx.depts.filter(visDept);const dIds=new Set(depts.map(d=>d.id));
   const schedules=ctx.assigns.filter(a=>dIds.has(a.department_id)).map(a=>ctx.hydrateAssignment(a)).filter(Boolean);
   const dispatches=(await dbUse('dept_sms_dispatches?order=id.desc&limit=40').catch(()=>[]))||[];
   const targets=[
    ...ctx.evs.filter(e=>visUnit(e.branch_id)).map(e=>({target_type:'event',target_id:e.id,title:e.title,start_date:e.event_date,start_time:e.event_time||'09:00',branch_id:e.branch_id})),
    ...ctx.prs.filter(g=>visUnit(g.branch_id)).map(g=>({target_type:'program',target_id:g.id,title:g.title,start_date:g.start_date||g.deadline||today(),start_time:g.start_time||'09:00',branch_id:g.branch_id})),
    ...ctx.svs.filter(s=>visUnit(s.branch_id)).map(s=>({target_type:'service',target_id:s.id,title:`${s.service_type} (${bMap.get(s.branch_id)?.label||''})`,start_date:s.service_date,start_time:s.service_time||'09:00',branch_id:s.branch_id}))
   ];
   return json({departments:depts,schedules,targets,dispatches:dispatches.filter(x=>!x.department_id||dIds.has(x.department_id)).map(x=>({...x,department_name:ctx.deptMap.get(x.department_id)?.name||'Department'})),people:ctx.ps.filter(x=>visUnit(x.branch_id)).map(x=>({...x,bn:bMap.get(x.branch_id)?.label||'',country_code:bMap.get(x.branch_id)?.country_code||'ZM'})),units:units(),canAll:isSuper,smsEnabled:await smsOn(env,unitScope),deptSmsSettings:ctx.cfg})}
  if(b.a==='add'||b.a==='edit'){
   const name=String(b.name||'').trim().slice(0,120);if(!name)return bad('Enter a department name.');
   const br=b.branch===''||b.branch==null?null:+b.branch;
   if(br===null&&!isSuper)return bad('Choose the church unit for this department.',403);
   if(br!==null&&(!allB.some(x=>x.id===br)||(scope&&!scope.includes(br))))return bad('That church is outside your area.',403);
   const headId=b.head_person_id?+b.head_person_id:null,hp=headId?ctx.pMap.get(headId):null;
   const asstId=b.assistant_person_id?+b.assistant_person_id:null,ap=asstId?ctx.pMap.get(asstId):null;
   const duties=String(b.standard_duties||'').trim().slice(0,500),smsSt=b.sms_status==='paused'?'paused':'active';
   const bodyRow={branch_id:br,name,head_person_id:headId,head_name:hp?.full_name||null,head_phone:hp?.phone||null,head_email:hp?.email||null,assistant_person_id:asstId,assistant_name:ap?.full_name||null,assistant_phone:ap?.phone||null,assistant_email:ap?.email||null,standard_duties:duties,sms_status:smsSt,updated_at:new Date().toISOString()};
   if(b.a==='add'){
    const ins=(await dbUse('church_departments',{m:'POST',b:{...bodyRow,created_by:tag},prefer:'return=representation'}))[0];
    await syncMembers(ins.id,b.member_ids,headId,asstId);
    await auditStaff('dept_add',`${name} (${br?bMap.get(br)?.label:'Church-Wide'})`);
    if(headId)await auditStaff('dept_head_updated',`${name}: ${hp?.full_name||'Unassigned'}`);
    if(asstId)await auditStaff('dept_assistant_updated',`${name}: ${ap?.full_name||'Unassigned'}`);
    return json({ok:true,id:ins.id,message:`${name} department added.`})}
   const ex=ctx.deptMap.get(+b.id);if(!ex||!visDept(ex))return bad('Department not found.',404);
   const headChanged=(ex.head_person_id||null)!==headId;
   const asstChanged=(ex.assistant_person_id||null)!==asstId;
   await dbUse(`church_departments?id=eq.${ex.id}`,{m:'PATCH',b:bodyRow,prefer:'return=minimal'});
   await syncMembers(ex.id,b.member_ids,headId,asstId);
   await auditStaff('dept_edit',name);
   if(headChanged)await auditStaff('dept_head_updated',`${name}: ${hp?.full_name||'Unassigned'}`);
   if(asstChanged)await auditStaff('dept_assistant_updated',`${name}: ${ap?.full_name||'Unassigned'}`);
   return json({ok:true,message:`${name} updated.`})}
  if(b.a==='toggle_status'){const d=ctx.deptMap.get(+b.id);if(!d||!visDept(d))return bad('Department not found.',404);
   const next=d.sms_status==='paused'?'active':'paused';
   await dbUse(`church_departments?id=eq.${d.id}`,{m:'PATCH',b:{sms_status:next,updated_at:new Date().toISOString()},prefer:'return=minimal'});
   await auditStaff('dept_toggle',`${d.name} -> ${next}`);return json({ok:true,message:`${d.name} SMS reminders ${next}.`})}
  if(b.a==='delete'){const d=ctx.deptMap.get(+b.id);if(!d||!visDept(d))return bad('Department not found.',404);
   await dbUse(`church_departments?id=eq.${d.id}`,{m:'DELETE',prefer:'return=minimal'});await auditStaff('dept_delete',d.name);return json({ok:true,message:`${d.name} deleted.`})}
  if(b.a==='roster_save'){
   const d=ctx.deptMap.get(+b.department_id);if(!d||!visDept(d))return bad('Department not found.',404);
   const dt=String(b.duty_date||'').trim();if(!okDate(dt))return bad('Choose a valid duty date.');
   const tm=String(b.start_time||'09:00').slice(0,5);if(!/^\d{2}:\d{2}$/.test(tm))return bad('Enter a valid start time (HH:MM).');
   const tType=['event','program','service','custom'].includes(b.target_type)?b.target_type:'custom';
   const tId=b.target_id?+b.target_id:null;
   const dayLabel=String(b.day_label||'').trim().slice(0,120)||'Scheduled Duty';
   const lead=ctx.pMap.get(+b.lead_person_id);if(!lead)return bad('Choose the Person in Charge for this duty day.');
   const rawTasks=Array.isArray(b.tasks)?b.tasks:[];
   const cleanTasks=[];
   for(let i=0;i<rawTasks.length;i++){
    const t=rawTasks[i]||{};
    const pe=ctx.pMap.get(+t.person_id);
    const title=String(t.task_title||'').trim().slice(0,200);
    const rep=String(t.reporting_time||'').trim().slice(0,5);
    if(!pe||!title)continue;
    if(rep&&!/^\d{2}:\d{2}$/.test(rep))return bad('Enter a valid arrival time (HH:MM) or leave it blank.');
    cleanTasks.push({person_id:pe.id,member_id:pe.member_id||null,full_name:pe.full_name,phone:pe.phone||null,email:pe.email||null,task_title:title,reporting_time:rep,sort_order:i});
   }
   if(!cleanTasks.length)return bad('Add at least one member duty assignment for this day.');
   const notes=String(b.notes||'').trim().slice(0,400);
   const ex=(b.id?ctx.rosters.find(r=>r.id===+b.id&&r.department_id===d.id):null)||ctx.rosters.find(r=>r.department_id===d.id&&r.duty_date===dt&&r.target_type===tType&&Number(r.target_id||0)===Number(tId||0));
   const rosterRow={department_id:d.id,branch_id:d.branch_id,duty_date:dt,day_label:dayLabel,target_type:tType,target_id:tId,start_time:tm,lead_person_id:lead.id,lead_name:lead.full_name,lead_phone:lead.phone||null,assigned_by:me.full_name||(isSuper?'Super Admin':'Branch Admin'),assigned_by_role:isSuper?'Super Admin':'Branch Admin',notes,updated_at:new Date().toISOString()};
   let rosterId=ex?.id||null;
   if(ex){
    await dbUse(`department_rosters?id=eq.${ex.id}`,{m:'PATCH',b:rosterRow,prefer:'return=minimal'});
   }else{
    const ins=(await dbUse('department_rosters',{m:'POST',b:{...rosterRow,created_by:tag},prefer:'return=representation'}))?.[0];
    rosterId=ins?.id;
   }
   if(rosterId){
    await dbUse(`department_roster_tasks?roster_id=eq.${rosterId}`,{m:'DELETE',prefer:'return=minimal'}).catch(()=>{});
    await dbUse('department_roster_tasks',{m:'POST',b:cleanTasks.map(t=>({...t,roster_id:rosterId})),prefer:'return=minimal'});
   }
   await auditStaff('roster_saved',`${d.name} · ${dt} (${dayLabel}) · Lead: ${lead.full_name} · ${cleanTasks.length} task(s)`);
   if(!ex||ex.lead_person_id!==lead.id)await auditStaff('duty_lead_updated',`${d.name} · ${dt}: ${lead.full_name}`);
   return json({ok:true,id:rosterId,message:`Duty roster ${ex?'updated':'saved'} for ${formatDateDDMMYYYY(dt)}.`})}
  if(b.a==='roster_copy'){
   const src=ctx.rosters.find(r=>r.id===+b.source_id);
   const d=src&&ctx.deptMap.get(src.department_id);
   if(!src||!d||!visDept(d))return bad('Source roster not found.',404);
   const dt=String(b.target_date||'').trim();if(!okDate(dt))return bad('Choose a valid target date.');
   const tm=String(b.start_time||src.start_time||'09:00').slice(0,5);if(!/^\d{2}:\d{2}$/.test(tm))return bad('Enter a valid start time (HH:MM).');
   const tType=b.target_type&&['event','program','service','custom'].includes(b.target_type)?b.target_type:'custom';
   const tId=b.target_id?+b.target_id:null;
   const dayLabel=String(b.day_label||src.day_label||'Scheduled Duty').trim().slice(0,120);
   const ex=ctx.rosters.find(r=>r.department_id===d.id&&r.duty_date===dt&&r.target_type===tType&&Number(r.target_id||0)===Number(tId||0));
   const rosterRow={department_id:d.id,branch_id:d.branch_id,duty_date:dt,day_label:dayLabel,target_type:tType,target_id:tId,start_time:tm,lead_person_id:src.lead_person_id,lead_name:src.lead_name,lead_phone:src.lead_phone||null,assigned_by:me.full_name||(isSuper?'Super Admin':'Branch Admin'),assigned_by_role:isSuper?'Super Admin':'Branch Admin',notes:src.notes||'',updated_at:new Date().toISOString()};
   let rosterId=ex?.id||null;
   if(ex){
    await dbUse(`department_rosters?id=eq.${ex.id}`,{m:'PATCH',b:rosterRow,prefer:'return=minimal'});
   }else{
    const ins=(await dbUse('department_rosters',{m:'POST',b:{...rosterRow,created_by:tag},prefer:'return=representation'}))?.[0];
    rosterId=ins?.id;
   }
   if(rosterId){
    await dbUse(`department_roster_tasks?roster_id=eq.${rosterId}`,{m:'DELETE',prefer:'return=minimal'}).catch(()=>{});
    const cloned=(src.tasks||[]).map((t,i)=>({roster_id:rosterId,person_id:t.person_id||null,member_id:t.member_id||null,full_name:t.full_name,phone:t.raw_phone||t.phone||null,email:t.email||null,task_title:t.task_title,reporting_time:t.reporting_time||'',sort_order:i}));
    if(cloned.length)await dbUse('department_roster_tasks',{m:'POST',b:cloned,prefer:'return=minimal'});
   }
   await auditStaff('roster_copied',`${d.name}: ${src.duty_date} -> ${dt} (${(src.tasks||[]).length} task(s))`);
   return json({ok:true,id:rosterId,message:`Roster copied to ${formatDateDDMMYYYY(dt)}.`})}
  if(b.a==='roster_delete'){
   const r=ctx.rosters.find(x=>x.id===+b.id);
   const d=r&&ctx.deptMap.get(r.department_id);
   if(!r||!d||!visDept(d))return bad('Roster not found.',404);
   await dbUse(`department_rosters?id=eq.${r.id}`,{m:'DELETE',prefer:'return=minimal'});
   await auditStaff('roster_deleted',`${d.name} · ${r.duty_date} (${r.day_label})`);
   return json({ok:true,message:'Duty roster day removed.'})}
  if(b.a==='assign_duty'){const d=ctx.deptMap.get(+b.department_id);if(!d||!visDept(d))return bad('Department not found.',404);
   const tType=['event','program','service'].includes(b.target_type)?b.target_type:'event',tId=+b.target_id;
   const custom=String(b.custom_duties||d.standard_duties||'').trim().slice(0,500),smsEnabled=b.sms_enabled!==false;
   await dbUse('duty_assignments?on_conflict=department_id,target_type,target_id',{m:'POST',b:{department_id:d.id,target_type:tType,target_id:tId,custom_duties:custom,sms_enabled:smsEnabled,created_by:tag,updated_at:new Date().toISOString()},prefer:'resolution=merge-duplicates,return=minimal'});
   await auditStaff('duty_assigned',`${d.name} -> ${tType}#${tId}`);return json({ok:true,message:'Duty assignment saved.'})}
  if(b.a==='toggle_duty_sms'){const a=ctx.assigns.find(x=>x.id===+b.id),d=a&&ctx.deptMap.get(a.department_id);if(!a||!d||!visDept(d))return bad('Not found.',404);
   await dbUse(`duty_assignments?id=eq.${a.id}`,{m:'PATCH',b:{sms_enabled:!a.sms_enabled,updated_at:new Date().toISOString()},prefer:'return=minimal'});
   return json({ok:true,message:`Reminder ${!a.sms_enabled?'resumed':'paused'}.`})}
  if(b.a==='remove_duty'){const a=ctx.assigns.find(x=>x.id===+b.id),d=a&&ctx.deptMap.get(a.department_id);if(!a||!d||!visDept(d))return bad('Not found.',404);
   await dbUse(`duty_assignments?id=eq.${a.id}`,{m:'DELETE',prefer:'return=minimal'});return json({ok:true,message:'Duty assignment removed.'})}
  if(b.a==='simulate_sms'){const a=ctx.assigns.find(x=>x.id===+b.id),d=a&&ctx.deptMap.get(a.department_id);if(!a||!d||!visDept(d))return bad('Duty assignment not found.',404);
   const res=await dispatchWorkerAssignment(env,dbUse,ctx,a,{simulated:true,by:tag,ip});
   return json({ok:true,preview:res,message:`Simulated ${res.dispatch.cadence_kind==='urgent_30m'?'Final 30-Min Alert':'2-Day Reminder'} for ${res.dispatch.department_name} (${res.dispatch.recipients_count} recipients).`})}
  if(b.a==='run_due'){const sent=[];
   for(const a of ctx.assigns){const d=ctx.deptMap.get(a.department_id);if(!d||!visDept(d))continue;const ha=ctx.hydrateAssignment(a,b.nowMs);if(!ha||!ha.dueNowKind)continue;sent.push((await dispatchWorkerAssignment(env,dbUse,ctx,a,{simulated:false,forceKind:ha.dueNowKind,by:'scheduler',ip})).dispatch)}
   return json({ok:true,sent,message:`Processed ${sent.length} due duty reminder(s).`})}
  return bad('Bad request')}
 if(p==='/api/admin/engagements'){if(!isSuper&&!can('engagements'))return bad('You do not have permission for that.',403);
  const [engs,fbs,ps,intl]=await Promise.all([
   dbUse('engagements?order=announcement_date.desc,id.desc').catch(()=>[]),
   dbUse('engagement_feedback?order=created_at.desc,id.desc').catch(()=>[]),
   dbUse('people?order=full_name.asc&limit=300').catch(()=>[]),
   getIntl(dbUse)
  ]);
  const bannsOn=isDev?true:await featOn(env,'feature.engagement_banns',unitScope);
  const ownsEng=e=>e&&(isSuper||(e.branch_id!==null&&scope.includes(e.branch_id)));
  const visEng=e=>isSuper||e.branch_id===null||scope.includes(e.branch_id);
  const engMap=new Map((engs||[]).map(e=>[e.id,e]));
  const visFb=f=>{const eng=engMap.get(f.engagement_id);return isSuper||(eng&&eng.branch_id!==null&&scope.includes(eng.branch_id))||(f.branch_id!==null&&scope.includes(f.branch_id))};
  if(!post){
   const inbox=(fbs||[]).filter(visFb).map(f=>{
    const eng=engMap.get(f.engagement_id),brId=eng?.branch_id||f.branch_id;
    return{...f,couple:eng?`${eng.groom_name} & ${eng.bride_name}`:'Engagement Notice',branch_label:brId?(bMap.get(brId)?.label||'Church'):'Church-Wide',display_sender:f.is_confidential?'Confidential':(f.submitted_by_phone?`${f.submitted_by_name} (${f.submitted_by_phone})`:f.submitted_by_name)};
   });
   return json({
    engagements:(engs||[]).filter(visEng).map(e=>({...e,branch_label:e.branch_id?(bMap.get(e.branch_id)?.label||'Church'):'Church-Wide',country_code:e.branch_id?(bMap.get(e.branch_id)?.country_code||'ZM'):'ZM'})),
    inbox,
    unreadCount:inbox.filter(x=>x.status==='new').length,
    units:units(),
    people:(ps||[]).filter(x=>!scope||scope.includes(x.branch_id)).map(x=>({id:x.id,full_name:x.full_name,branch_id:x.branch_id,bn:bMap.get(x.branch_id)?.label||'',phone:x.phone||''})),
    canAll:isSuper,
    enableEngagementBanns:bannsOn,
    smsEnabled:await smsOn(env,unitScope)
   });
  }
  if(b.a==='add'){
   const br=b.branch===''||b.branch==null?null:+b.branch;
   if(br===null&&!isSuper)return bad('Choose a church in your area.',403);
   if(br!==null&&(!allB.some(x=>x.id===br)||(scope&&!scope.includes(br))))return bad('That church is outside your area.',403);
   const pMap=new Map((ps||[]).map(x=>[x.id,x]));
   const groomId=b.groom_person_id?+b.groom_person_id:null,brideId=b.bride_person_id?+b.bride_person_id:null;
   const gPerson=groomId?pMap.get(groomId):null,bPerson=brideId?pMap.get(brideId):null;
   const groomName=String(b.groom_name||(gPerson?`Br. ${gPerson.full_name}`:'')).trim().slice(0,120);
   const brideName=String(b.bride_name||(bPerson?`Sr. ${bPerson.full_name}`:'')).trim().slice(0,120);
   if(!groomName||!brideName)return bad('Enter both the Groom and Bride names.');
   const dt=String(b.announcement_date||today()).trim();if(!okDate(dt))return bad('Choose a valid announcement date.');
   const days=parseInt(b.banns_days||21,10);if(!(days>0&&days<=180))return bad('Banns window must be between 1 and 180 days.');
   const lang=br?(bMap.get(br)?.default_lang||'en'):(intl.defaultLang||'en');
   const brName=br?(bMap.get(br)?.label||'Church'):'Kingdom Heralds International';
   const noticeText=String(b.notice_text||'').trim().slice(0,1500)||formatEngagementNotice({lang,groomName,brideName,branchName:brName,bannsDays:days});
   const ins=(await dbUse('engagements',{m:'POST',b:{branch_id:br,groom_person_id:groomId,groom_name:groomName,bride_person_id:brideId,bride_name:brideName,announcement_date:dt,banns_days:days,notice_text:noticeText,status:'active',created_by:tag},prefer:'return=representation'}))[0];
   const scIds=br===null?null:kidsOf(allB,br);
   const ms=(await dbUse(scIds?`members?branch_id=in.(${scIds.join(',')})&select=id,phone,preferred_language,country_code`:'members?select=id,phone,preferred_language,country_code').catch(()=>[]))||[];
   const notifRows=ms.map(m=>{
    const mLang=validLang(m.preferred_language,lang);
    const mNotice=String(b.notice_text||'').trim().slice(0,1500)||formatEngagementNotice({lang:mLang,groomName,brideName,branchName:brName,bannsDays:days});
    return{member_id:m.id,message:`💍 Engagement Banns (${br?brName:'Church-Wide'}): ${groomName} & ${brideName} — ${mNotice}`,_lang:mLang,_notice:mNotice,_phone:m.phone};
   });
   if(notifRows.length)await dbUse('notifications',{m:'POST',b:notifRows.map(({member_id,message})=>({member_id,message})),prefer:'return=minimal'}).catch(()=>{});
   if(b.send_sms&&await smsOn(env,br??unitScope)){
    const byLang=new Map();
    for(const r of notifRows){if(!r._phone)continue;const arr=byLang.get(r._lang)||[];arr.push(r._phone);byLang.set(r._lang,arr)}
    for(const [l,phones] of byLang){
     const smsTxt=String(b.notice_text||'').trim().slice(0,1500)||formatEngagementNotice({lang:l,groomName,brideName,branchName:brName,bannsDays:days});
     await sendSms(env,{to:phones,message:smsTxt,kind:'engagement_banns',branch_id:br,by:tag,dbWrite:dbUse}).catch(()=>{});
    }
   }
   await auditStaff('engagement_published',`${groomName} & ${brideName} (${br?brName:'Church-Wide'})`);
   return json({ok:true,id:ins?.id,message:`Engagement notice published & ${ms.length} member(s) notified.`});
  }
  if(b.a==='feedback_status'){
   const f=(fbs||[]).find(x=>x.id===+b.id);if(!f)return bad('Feedback not found.',404);
   if(!visFb(f))return bad('That submission is outside your area.',403);
   const st=['new','reviewing','resolved'].includes(b.status)?b.status:'reviewing';
   await dbUse(`engagement_feedback?id=eq.${f.id}`,{m:'PATCH',b:{status:st,reviewed_by:tag,reviewed_at:new Date().toISOString()},prefer:'return=minimal'});
   await auditStaff('engagement_feedback_status',`#${f.id} -> ${st}`);
   return json({ok:true,message:`Feedback marked as ${st}.`});
  }
  if(b.a==='archive'){
   const eng=engMap.get(+b.id);if(!eng)return bad('Engagement not found.',404);
   if(!ownsEng(eng))return bad('That engagement is outside your area.',403);
   const st=b.status==='active'?'active':'archived';
   await dbUse(`engagements?id=eq.${eng.id}`,{m:'PATCH',b:{status:st,updated_at:new Date().toISOString()},prefer:'return=minimal'});
   await auditStaff('engagement_status',`#${eng.id} -> ${st}`);
   return json({ok:true,message:`Engagement notice ${st}.`});
  }
  if(b.a==='preview_submit'){
   const eng=engMap.get(+b.engagement_id);if(!eng||eng.status!=='active'||!visEng(eng))return bad('Select an active engagement notice.',404);
   if(!isDev&&!await featOn(env,'feature.engagement_banns',eng.branch_id??unitScope))return bad('Engagement Banns Member Objection Box is currently switched OFF.',403);
   const txt=String(b.message||'').trim().slice(0,2000);if(!txt)return bad('Enter a confidential message to submit.');
   const ins=(await dbUse('engagement_feedback',{m:'POST',b:{engagement_id:eng.id,branch_id:eng.branch_id??unitScope??allB[0]?.id??1,submitted_by_person_id:null,submitted_by_member_id:null,submitted_by_name:`${me.full_name} (Member Preview)`,submitted_by_phone:'',is_confidential:!!b.is_confidential,message:txt,status:'new'},prefer:'return=representation'}))[0];
   await auditStaff('engagement_feedback_preview',`#${eng.id}`);
   return json({ok:true,id:ins?.id,message:'Confidential message submitted to Leadership Inbox.'});
  }
  return bad('Bad request')}
 if(p==='/api/admin/accounts'){if(!can('accounts')||!flagOn('accounts'))return bad('You do not have permission for that.',403);
  const [st,lk]=await Promise.all([dbUse("staff?role=eq.secretary&select=id,branch_id,slot,username,full_name,email,phone,country_code,preferred_language,active,privileges,delegated_by,delegated_by_name,delegated_at"),isSuper?lockedSet():Promise.resolve(new Set())]);
  const delegableArr=[...SECRETARY_DELEGABLE_KEYS];
  const grantableKeys=(isSuper||isDev)?delegableArr:delegableArr.filter(k=>can(k));
  const mapS=s=>{if(!s)return null;const secPrivs=Array.isArray(s.privileges)?s.privileges.filter(k=>SECRETARY_DELEGABLE_KEYS.has(k)):[];return{...s,privileges:secPrivs,delegated_by:s.delegated_by||null,delegated_by_name:s.delegated_by_name||null,delegated_at:s.delegated_at||null,country_code:validCountry(s.country_code,bMap.get(s.branch_id)?.country_code||'ZM'),preferred_language:validLang(s.preferred_language,bMap.get(s.branch_id)?.default_lang||'en'),locked:lk.has('s:'+String(s.username||'').toLowerCase())}};
  return json({fellowships:units().map(x=>({id:x.id,name:x.name,label:x.label,kind:x.kind,parent_id:x.parent_id,is_main:x.is_main,country_code:x.country_code,currency_code:x.currency_code,default_lang:x.default_lang,slots:{main:mapS((st||[]).find(s=>s.branch_id===x.id&&s.slot==='main')),assistant:mapS((st||[]).find(s=>s.branch_id===x.id&&s.slot==='assistant'))}})),delegable:SECRETARY_DELEGABLE,grantableKeys,isSuper:isSuper||isDev,me:{username:by,full_name:me.full_name}})}
 if(p==='/api/admin/account'){
  if(b.a==='own_prefs'){
   const lang=validLang(b.preferred_language,validLang(me.preferred_language,'en'));
   const cc=b.country_code?validCountry(b.country_code,'ZM'):validCountry(me.country_code,'ZM');
   if(!isDev){await dbUse(`staff?id=eq.${me.id}`,{m:'PATCH',b:{preferred_language:lang,country_code:cc},prefer:'return=minimal'})}
   await auditStaff('staff_profile_updated',`Lang=${lang}, Country=${cc}`);
   return json({ok:true,preferred_language:lang,country_code:cc,message:'Preferences saved.'})}
  if(b.a==='own'){
   const pw=String(b.password||'');
   const need10=isDev||!!b.first_time||!!(!isDev&&staffAdmin?.must_change_password);
   if(need10&&pw.length<10)return bad('Password must be at least 10 characters.');
   if(!need10&&pw.length<8)return bad('Password must be 8+ characters.');
   if(b.confirm!==undefined&&pw!==String(b.confirm||''))return bad('The two passwords do not match.');
   if(isDev){await devRpc(env,devJwt,'dev_change_password',{p_id:devUser.id,p_password:pw});await devSb(env,devJwt,`dev_accounts?id=eq.${devUser.id}`,{m:'PATCH',b:{must_change_password:false},prefer:'return=minimal'}).catch(()=>{});await auditDev('change_password','')}
   else{await rpc(env,'staff_set_password',{p_id:me.id,p_password:pw});await sb(env,`staff?id=eq.${me.id}`,{m:'PATCH',b:{must_change_password:false},prefer:'return=minimal'}).catch(()=>{});await auditStaff('change_password','')}
   return json({ok:true,message:'Your password changed.'})}
  if(!can('accounts'))return bad('You do not have permission for that.',403);
  if(!flagOn('accounts'))return bad('This feature is currently disabled.',403);
  if(b.a==='create'){if(scope&&!scope.includes(+b.branch))return bad('That church is outside your area.',403);
   const cc=validCountry(b.country_code,bMap.get(+b.branch)?.country_code||'ZM'),lang=validLang(b.preferred_language,bMap.get(+b.branch)?.default_lang||'en'),em=parseEmail(b.email),ph=parsePhone(b.phone,cc);if(!em.ok)return bad('Enter a valid email address or leave it blank.');if(!ph.ok)return bad(ph.error||`Enter a valid phone number for ${countryOf(cc).name} or leave it blank.`);
   const privChk=validateDelegatedPrivileges(b.privileges||[],me.privileges||[],isSuper||isDev);
   if(!privChk.ok)return bad(privChk.error,403);
   const grantorLabel=isDev?`Developer (${devUser.full_name})`:me.full_name;
   const sid=isDev?await devRpc(env,devJwt,'dev_create_staff',{p_role:'secretary',p_branch:+b.branch,p_slot:b.slot,p_name:String(b.name||''),p_username:String(b.username||''),p_password:String(b.password||''),p_privileges:privChk.privileges})
    :await rpc(env,'create_staff',{p_role:'secretary',p_branch:+b.branch,p_slot:b.slot,p_name:String(b.name||''),p_username:String(b.username||''),p_password:String(b.password||''),p_privileges:privChk.privileges});
   if(sid)await dbUse(`staff?id=eq.${sid}`,{m:'PATCH',b:{country_code:cc,preferred_language:lang,...(em.val?{email:em.val}:{}),...(ph.val?{phone:ph.val}:{}),...(privChk.privileges.length?{privileges:privChk.privileges,delegated_by:(!isDev&&!isSuper)?me.id:null,delegated_by_name:grantorLabel,delegated_at:new Date().toISOString()}:{})},prefer:'return=minimal'});
   await auditDev('admin_create',b.username);
   if(privChk.privileges.length)await auditStaff('secretary_permissions_updated',`@${b.username}: granted [${privChk.privileges.join(', ')}]`);
   return json({ok:true,message:'Account created.'})}
  const s=(await dbUse(`staff?id=eq.${+b.id}&role=eq.secretary`))[0];if(!s||(scope&&!scope.includes(s.branch_id)))return bad('Not found',404);
  if(b.a==='privileges'){
   const privChk=validateDelegatedPrivileges(b.privileges||[],me.privileges||[],isSuper||isDev);
   if(!privChk.ok)return bad(privChk.error,403);
   const prev=Array.isArray(s.privileges)?s.privileges:[],diff=diffPrivileges(prev,privChk.privileges);
   const grantorLabel=isDev?`Developer (${devUser.full_name})`:me.full_name;
   const rpcRes=isDev
    ?await devRpc(env,devJwt,'delegate_secretary_privileges',{p_actor_id:null,p_sec_id:s.id,p_privileges:privChk.privileges,p_actor_label:grantorLabel})
    :await rpc(env,'delegate_secretary_privileges',{p_actor_id:me.id,p_sec_id:s.id,p_privileges:privChk.privileges,p_actor_label:grantorLabel});
   if(!Array.isArray(rpcRes)){
    const nextPatch=privChk.privileges.length?{privileges:privChk.privileges,delegated_by:(!isDev&&!isSuper)?me.id:null,delegated_by_name:grantorLabel,delegated_at:new Date().toISOString()}:{privileges:[],delegated_by:null,delegated_by_name:null,delegated_at:null};
    await dbUse(`staff?id=eq.${s.id}`,{m:'PATCH',b:nextPatch,prefer:'return=minimal'});
    const summary=[`Active: [${privChk.privileges.length?privChk.privileges.join(', '):'Default duties only'}]`,diff.added.length?`+Added: ${diff.added.join(', ')}`:'',diff.removed.length?`-Removed: ${diff.removed.join(', ')}`:''].filter(Boolean).join(' · ');
    await auditStaff('secretary_permissions_updated',`${s.full_name} (@${s.username}) · ${summary}`);
   }
   return json({ok:true,privileges:privChk.privileges,message:privChk.privileges.length?`Delegated ${privChk.privileges.length} extra power(s) to ${s.full_name}.`:`Reset ${s.full_name} to default secretary duties only.`})}
  if(b.a==='email'){const cc=validCountry(b.country_code,validCountry(s.country_code,bMap.get(s.branch_id)?.country_code||'ZM')),lang=b.preferred_language!==undefined?validLang(b.preferred_language,s.preferred_language||'en'):undefined;
   const em=parseEmail(b.email),ph=parsePhone(b.phone,cc);if(!em.ok)return bad('Enter a valid email address or leave it blank.');if(b.phone!==undefined&&!ph.ok)return bad(ph.error||`Enter a valid phone number for ${countryOf(cc).name} or leave it blank.`);
   const patch={email:em.val,country_code:cc,...(lang?{preferred_language:lang}:{}),...(b.phone!==undefined?{phone:ph.val}:{})};
   await dbUse(`staff?id=eq.${s.id}`,{m:'PATCH',b:patch,prefer:'return=minimal'});await auditDev('admin_set_email',s.username);return json({ok:true,message:!em.val&&b.phone!==undefined&&ph.val?'Phone saved.':em.val?'Email saved.':'Email cleared.'})}
  if(b.a==='password'){if(isDev)await devRpc(env,devJwt,'dev_set_staff_password',{p_id:s.id,p_password:String(b.password||'')});
   else await rpc(env,'staff_set_password',{p_id:s.id,p_password:String(b.password||'')});
   await auditDev('admin_reset',s.username);return json({ok:true,message:'Password changed.'})}
  if(b.a==='toggle'){await dbUse(`staff?id=eq.${s.id}`,{m:'PATCH',b:{active:!s.active},prefer:'return=minimal'});await auditDev('admin_toggle',s.username);return json({ok:true,message:!s.active?'Account enabled.':'Account disabled.'})}
  if(b.a==='delete'){await dbUse(`staff?id=eq.${s.id}`,{m:'DELETE',prefer:'return=minimal'});await auditDev('admin_delete',s.username);return json({ok:true,message:'Account deleted.'})}}
 if(p==='/api/admin/members'){if(!can('members')||!flagOn('members'))return bad('You do not have permission for that.',403);
  const [ms,lk,peo,depts]=await Promise.all([dbUse(`members?${scope?`branch_id=in.(${scope.join(',')})&`:''}select=id,branch_id,full_name,phone,country_code,preferred_language,pledges(amount,pledge_payments(amount))&limit=1000`),isSuper?lockedSet():Promise.resolve(new Set()),dbUse(`people?${scope?`branch_id=in.(${scope.join(',')})&`:''}select=id,member_id&limit=1000`).catch(()=>[]),dbUse('church_departments?select=id,name,head_person_id,assistant_person_id,member_ids').catch(()=>[])]);
  const dm=sbDeptMeta(depts),pByMem=new Map((peo||[]).filter(x=>x.member_id!=null).map(x=>[x.member_id,x.id]));
  return json({fellowships:units(),rows:(ms||[]).map(m=>{const u=bMap.get(m.branch_id),pid=pByMem.get(m.id),meta=pid?dm.get(pid):null;return{id:m.id,branch_id:m.branch_id,bn:u?.label||'',country_code:validCountry(m.country_code,u?.country_code||'ZM'),preferred_language:validLang(m.preferred_language,u?.default_lang||'en'),currency_code:u?.currency_code||'ZMW',full_name:m.full_name,phone:m.phone,locked:lk.has(m.phone),department_ids:meta?[...meta.ids]:[],department_names:meta?meta.names:[],pledged:(m.pledges||[]).reduce((a,x)=>a+ +x.amount,0),paid:(m.pledges||[]).reduce((a,x)=>a+(x.pledge_payments||[]).reduce((s,y)=>s+ +y.amount,0),0)}})})}
 if(p==='/api/admin/member'){if(!can('members')||!flagOn('members'))return bad('You do not have permission for that.',403);
  const m=(await dbUse(`members?id=eq.${+b.id||0}`))[0];if(!m||(scope&&!scope.includes(m.branch_id)))return bad('Not found',404);
  if(b.a==='move'){if(scope&&!scope.includes(+b.branch))return bad('You can only move members within your own area.',403);
   await dbUse(`members?id=eq.${m.id}`,{m:'PATCH',b:{branch_id:+b.branch},prefer:'return=minimal'});
   await dbUse(`people?member_id=eq.${m.id}`,{m:'PATCH',b:{branch_id:+b.branch},prefer:'return=minimal'});await auditDev('admin_move_member','#'+m.id);return json({ok:true,message:'Member moved.'})}
  if(b.a==='edit'||b.a==='profile'){
   const u=bMap.get(m.branch_id);
   const cc=validCountry(b.country_code,validCountry(m.country_code,u?.country_code||'ZM'));
   const lang=validLang(b.preferred_language,validLang(m.preferred_language,u?.default_lang||'en'));
   const nm=b.full_name!==undefined?String(b.full_name||'').trim():m.full_name;
   if(!nm)return bad('Full name is required.');
   let ph=m.phone;
   if(b.phone!==undefined&&String(b.phone).trim()!==''){const chk=validateE164(b.phone,cc);if(!chk.ok)return bad(chk.error);ph=chk.e164}
   const patch={full_name:nm,phone:ph,country_code:cc,preferred_language:lang};
   try{await dbUse(`members?id=eq.${m.id}`,{m:'PATCH',b:patch,prefer:'return=minimal'})}
   catch(e){return bad(e.code==='23505'?`This number (${ph}) is already registered.`:'Could not update member.')}
   await dbUse(`people?member_id=eq.${m.id}`,{m:'PATCH',b:patch,prefer:'return=minimal'}).catch(()=>{});
   await auditDev('admin_edit_member',`${nm} [${cc}/${lang}]`);
   return json({ok:true,message:'Member details updated.'})}
  if(b.a==='reset'){const t=isDev?await devRpc(env,devJwt,'dev_reset_member_password',{p_id:m.id}):await rpc(env,'member_reset_password',{p_id:m.id});await auditDev('admin_reset_member','#'+m.id);return json({ok:true,message:`Temporary password for this member: ${t} (shown once; they must change it at next login).`})}}
 if(p==='/api/admin/locks'&&!post){
  if(!isSuper)return bad('Only the Super Admin can manage account locks.',403);
  const [lk,st,ms,ds]=await Promise.all([lockedSet(),dbUse('staff?select=id,username,full_name,role,branch_id'),dbUse('members?select=id,full_name,phone,branch_id'),isDev?devSb(env,devJwt,'dev_accounts?select=id,username,full_name').catch(()=>[]):Promise.resolve([])]);
  const bnMap=Object.fromEntries(allB.map(x=>[x.id,unitLabel(x)]));
  const locks=[];
  for(const ident of lk){
   if(ident.startsWith('s:')){const un=ident.slice(2),s=(st||[]).find(x=>String(x.username||'').toLowerCase()===un);locks.push({ident,kind:'staff',label:s?`${s.full_name} (@${s.username} · ${s.role})`:ident,unit:s?.branch_id?bnMap[s.branch_id]:'All'})}
   else if(ident.startsWith('d:')){if(!isDev)continue;const un=ident.slice(2),d=(ds||[]).find(x=>String(x.username||'').toLowerCase()===un);locks.push({ident,kind:'dev',label:d?`${d.full_name} (@${d.username} · developer)`:ident,unit:'Developer'})}
   else{const m=(ms||[]).find(x=>x.phone===ident);locks.push({ident,kind:'member',label:m?`${m.full_name} (${m.phone})`:ident,unit:m?bnMap[m.branch_id]:''})}}
  return json({locks})}
 if(p==='/api/admin/unlock'&&post){
  if(!isSuper)return bad('Only the Super Admin can unlock accounts.',403);
  const ident=String(b.ident||'').trim();
  if(!ident||(ident.startsWith('d:')&&!isDev))return bad('Not found',404);
  if(isDev){await devRpc(env,devJwt,'dev_unlock_login',{p_ident:ident});await auditDev('unlock_account',ident)}
  else await rpc(env,'unlock_login',{p_ident:ident,p_by:tag});
  return json({ok:true,message:'Account unlocked.'})}
 if(p==='/api/admin/expenses'){
  if(!can('expenses')||!v2On('expenses'))return bad('You do not have permission for that.',403);
  const bnMap=Object.fromEntries(allB.map(x=>[x.id,x.label]));
  if(!post){
   const rows=await dbUse(`expenses?${scope?`branch_id=in.(${scope.join(',')})&`:''}order=expense_date.desc,id.desc&limit=200`);
   const mapped=(rows||[]).map(x=>{const u=bMap.get(x.branch_id);return{...x,amount:+x.amount,bn:bnMap[x.branch_id]||'',country_code:u?.country_code||'ZM',currency_code:u?.currency_code||'ZMW',canReview:x.status==='pending'&&(isSuper||(x.logged_by!==tag&&!( !isDev&&x.logged_by_staff_id!=null&&x.logged_by_staff_id===me.id )))}});
   const sumSt=st=>mapped.filter(x=>x.status===st).reduce((a,x)=>a+x.amount,0);
   return json({expenses:mapped,units:units(),totals:{pending:sumSt('pending'),approved:sumSt('approved'),rejected:sumSt('rejected')}})}
  if(b.a==='add'){
   const br=+b.branch;if(!allB.some(x=>x.id===br)||(scope&&!scope.includes(br)))return bad('Choose a church in your area.',403);
   const dt=String(b.expense_date||today()),cat=String(b.category||'').trim().slice(0,60),amt=Math.round(parseFloat(b.amount)*100)/100,desc=String(b.description||'').trim().slice(0,500);
   const photo=b.receipt_photo?String(b.receipt_photo):null,cur=bMap.get(br)?.currency_code||'ZMW';
   if(!okDate(dt))return bad('Choose a valid date.');
   if(!cat||!desc)return bad('Category and description are required.');
   if(!(amt>0&&amt<1e7))return bad('Enter a valid amount.');
   if(photo&&(!photo.startsWith('data:image/')||photo.length>4.5e6))return bad('Invalid receipt image.');
   await dbUse('expenses',{m:'POST',b:{branch_id:br,expense_date:dt,category:cat,amount:amt,description:desc,receipt_photo:photo,status:'pending',logged_by:tag,logged_by_staff_id:isDev?null:me.id,logged_by_dev_id:isDev?devUser.id:null},prefer:'return=minimal'});
   await auditStaff('expense_logged',`${bnMap[br]||br}: ${money(amt,cur)} ${cat}`);
   return json({ok:true,message:'Expense logged (pending approval).'})}
  if(b.a==='approve'||b.a==='reject'){
   const ex=(await dbUse(`expenses?id=eq.${+b.id||0}`))[0];
   if(!ex||(scope&&!scope.includes(ex.branch_id)))return bad('Expense not found.',404);
   if(ex.status!=='pending')return bad('This expense has already been reviewed.');
   if(!isSuper&&(ex.logged_by===tag||(!isDev&&ex.logged_by_staff_id!=null&&ex.logged_by_staff_id===me.id)))return bad('A different admin or Super Admin must review this expense.',403);
   const status=b.a==='approve'?'approved':'rejected',cur=bMap.get(ex.branch_id)?.currency_code||'ZMW';
   await dbUse(`expenses?id=eq.${ex.id}`,{m:'PATCH',b:{status,reviewed_by:tag,reviewed_by_staff_id:isDev?null:me.id,reviewed_by_dev_id:isDev?devUser.id:null,review_note:String(b.note||'').trim().slice(0,255)||null,reviewed_at:new Date().toISOString()},prefer:'return=minimal'});
   await auditStaff(b.a==='approve'?'expense_approved':'expense_rejected',`#${ex.id} ${money(ex.amount,cur)} ${ex.category}`);
   return json({ok:true,message:`Expense ${status}.`})}
  return bad('Bad request')}
 if(p==='/api/admin/content'){if(!can('events')&&!can('programs'))return bad('You do not have permission for that.',403);
  const intl=await getIntl(dbUse);
  const [ev,pr,ctx]=await Promise.all([flagOn('events')?dbUse('events?order=event_date.desc'):Promise.resolve([]),flagOn('programs')?dbUse('programs?select=*,pledges(amount,pledge_payments(amount))&order=id.desc'):Promise.resolve([]),loadDeptContext(env,dbUse,bMap,intl).catch(()=>({depts:[],deptMap:new Map(),assigns:[],hydrateAssignment:()=>null,findMatchingRoster:()=>null}))]);
  const vis=id=>isSuper||(id!==null&&scope.includes(id));
  const visDepts=(ctx.depts||[]).filter(d=>vis(d.branch_id));const dIds=new Set(visDepts.map(d=>d.id));
  const schedules=(ctx.assigns||[]).filter(a=>dIds.has(a.department_id)).map(a=>ctx.hydrateAssignment(a)).filter(Boolean);
  const enrichAssign=(a,dateStr)=>({...a,department_name:ctx.deptMap?.get(a.department_id)?.name||'Department',roster:ctx.findMatchingRoster?ctx.findMatchingRoster(a.department_id,a.target_type,a.target_id,dateStr):null});
  return json({canAll:isSuper,departments:visDepts,schedules,fellowships:units(),events:(ev||[]).filter(e=>vis(e.branch_id)).map(e=>({...e,event_time:e.event_time||'09:00',assignments:(ctx.assigns||[]).filter(a=>a.target_type==='event'&&a.target_id===e.id).map(a=>enrichAssign(a,e.event_date))})),programs:(pr||[]).filter(g=>vis(g.branch_id)).map(g=>({...g,start_time:g.start_time||'09:00',currency_code:g.branch_id?(bMap.get(g.branch_id)?.currency_code||'ZMW'):'ZMW',pledged:(g.pledges||[]).reduce((a,x)=>a+ +x.amount,0),paid:(g.pledges||[]).reduce((a,x)=>a+(x.pledge_payments||[]).reduce((s,y)=>s+ +y.amount,0),0),assignments:(ctx.assigns||[]).filter(a=>a.target_type==='program'&&a.target_id===g.id).map(a=>enrichAssign(a,g.start_date||g.deadline||today()))}))})}
 if(p==='/api/admin/event'||p==='/api/admin/program'){const ev=p.endsWith('event');if(!can(ev?'events':'programs')||!flagOn(ev?'events':'programs'))return bad('You do not have permission for that.',403);
  const owns=x=>x&&(isSuper||(x.branch_id!==null&&scope.includes(x.branch_id)));
  const syncTarget=async(tType,tId,list)=>{if(!Array.isArray(list))return;
   await dbUse(`duty_assignments?target_type=eq.${tType}&target_id=eq.${tId}`,{m:'DELETE',prefer:'return=minimal'}).catch(()=>{});
   const rows=list.filter(x=>+x.department_id).map(x=>({department_id:+x.department_id,target_type:tType,target_id:tId,custom_duties:String(x.custom_duties||'').trim().slice(0,500),sms_enabled:x.sms_enabled!==false,created_by:tag}));
   if(rows.length)await dbUse('duty_assignments',{m:'POST',b:rows,prefer:'return=minimal'}).catch(()=>{});
  };
  if(b.a==='delete'){const e=(await dbUse(`events?id=eq.${+b.id||0}`))[0];if(!owns(e))return bad('Not found',404);await dbUse(`duty_assignments?target_type=eq.event&target_id=eq.${e.id}`,{m:'DELETE',prefer:'return=minimal'}).catch(()=>{});await dbUse(`events?id=eq.${e.id}`,{m:'DELETE',prefer:'return=minimal'});await auditDev('admin_delete_event',e.title);return json({ok:true,message:'Event deleted.'})}
  if(b.a==='toggle'){const g=(await dbUse(`programs?id=eq.${+b.id||0}`))[0];if(!owns(g))return bad('Not found',404);await dbUse(`programs?id=eq.${g.id}`,{m:'PATCH',b:{active:!g.active},prefer:'return=minimal'});await auditDev('admin_toggle_program',g.title);return json({ok:true})}
  const br=b.branch===''||b.branch==null?null:+b.branch;if(br===null&&!isSuper)return bad('Choose the church this is for.');if(br!==null&&scope&&!scope.includes(br))return bad('That church is outside your area.',403);
  const cc=br===null?'ZM':(bMap.get(br)?.country_code||'ZM');
  const lat=b.lat===''||b.lat==null?null:+b.lat,lng=b.lng===''||b.lng==null?null:+b.lng;
  const badCoord=(lat===null)!==(lng===null)||(lat!==null&&(cc==='ZM'?!inZambia(lat,lng):(lat<-90||lat>90||lng<-180||lng>180)));
  if(badCoord)return bad(cc==='ZM'?'The location must be a valid point inside Zambia.':'Enter valid latitude (-90 to 90) and longitude (-180 to 180).');
  const tm=String(b.time||b.start_time||'09:00').slice(0,5);
  if(!/^\d{2}:\d{2}$/.test(tm))return bad('Enter a valid start time (HH:MM).');
  if(ev){
   if(b.a==='edit'){const ex=(await dbUse(`events?id=eq.${+b.id||0}`))[0];if(!owns(ex))return bad('Not found',404);
    await dbUse(`events?id=eq.${ex.id}`,{m:'PATCH',b:{branch_id:br,title:b.title.trim(),event_date:b.date,event_time:tm,location:b.location.trim(),description:b.description||'',banner:b.banner!==undefined?b.banner:ex.banner,lat,lng},prefer:'return=minimal'});
    await syncTarget('event',ex.id,b.assignments);await auditDev('admin_edit_event',b.title);return json({ok:true,message:'Event updated.'})}
   const ins=(await dbUse('events',{m:'POST',b:{branch_id:br,title:b.title.trim(),event_date:b.date,event_time:tm,location:b.location.trim(),description:b.description||'',banner:b.banner||null,lat,lng},prefer:'return=representation'}))?.[0]||null;
   if(ins?.id)await syncTarget('event',ins.id,b.assignments);
   await auditDev('admin_add_event',b.title);return json({ok:true,id:ins?.id,message:'Event published to members.'})}
  if(b.a==='edit'){const ex=(await dbUse(`programs?id=eq.${+b.id||0}`))[0];if(!owns(ex))return bad('Not found',404);
   await dbUse(`programs?id=eq.${ex.id}`,{m:'PATCH',b:{branch_id:br,title:b.title.trim(),description:b.description||'',start_date:b.start_date||b.deadline||ex.start_date||null,start_time:tm,deadline:b.deadline||null,location:b.location||null,banner:b.banner!==undefined?b.banner:ex.banner,lat,lng},prefer:'return=minimal'});
   await syncTarget('program',ex.id,b.assignments);await auditDev('admin_edit_program',b.title);return json({ok:true,message:'Program updated.'})}
  const pins=(await dbUse('programs',{m:'POST',b:{branch_id:br,title:b.title.trim(),description:b.description||'',start_date:b.start_date||b.deadline||null,start_time:tm,deadline:b.deadline||null,location:b.location||null,banner:b.banner||null,lat,lng,active:true},prefer:'return=representation'}))?.[0]||null;
  if(pins?.id)await syncTarget('program',pins.id,b.assignments);
  await auditDev('admin_add_program',b.title);return json({ok:true,id:pins?.id,message:'Program added.'})}
 if(p==='/api/admin/assets'){
  const fs=await featSet();
  if(!(await assetsModuleOnWorker(env,fs,feats,unitScope,isDev)))return bad('The assets feature is switched off.',403);
  if(!can('assets'))return bad('You do not have permission for that.',403);
  const bnMap=Object.fromEntries(allB.map(x=>[x.id,x.label]));
  if(!post){
   const inS=scope?`branch_id=in.(${scope.join(',')})&`:'';
   const [rows,maint,depts,ps]=await Promise.all([
    dbUse(`assets?${inS}order=id.desc`),
    dbUse(`asset_maintenance?${inS}order=maintenance_date.desc,id.desc&limit=200`).catch(()=>[]),
    dbUse('church_departments?order=id.asc').catch(()=>[]),
    dbUse(`people?${inS}order=full_name.asc&limit=300`).catch(()=>[])
   ]);
   const dMap=new Map((depts||[]).map(d=>[d.id,d.name]));
   const pMap=new Map((ps||[]).map(x=>[x.id,x.full_name]));
   const maintByAsset=new Map();
   for(const m of (maint||[])){const arr=maintByAsset.get(m.asset_id)||[];arr.push(m);maintByAsset.set(m.asset_id,arr)}
   const enriched=(rows||[]).map(a=>({...a,bn:bnMap[a.branch_id]||'',country_code:bMap.get(a.branch_id)?.country_code||'ZM',currency_code:bMap.get(a.branch_id)?.currency_code||'ZMW',custodian_department_name:a.custodian_department_id?(dMap.get(a.custodian_department_id)||null):null,custodian_person_name:a.custodian_person_id?(pMap.get(a.custodian_person_id)||null):null,maintenance_logs:maintByAsset.get(a.id)||[]}));
   const totalValuation=enriched.reduce((s,a)=>s+((Number(a.value)||0)*(Number(a.quantity)||1)),0);
   const visDepts=(depts||[]).filter(d=>isSuper||(d.branch_id!==null&&scope.includes(d.branch_id))).map(d=>({id:d.id,name:d.name,branch_id:d.branch_id,bn:d.branch_id?(bnMap[d.branch_id]||''):'Church-Wide'}));
   const visPeople=(ps||[]).filter(x=>!scope||scope.includes(x.branch_id)).map(x=>({id:x.id,full_name:x.full_name,branch_id:x.branch_id,bn:bnMap[x.branch_id]||'',kind:x.kind}));
   return json({rows:enriched,units:units(),departments:visDepts,people:visPeople,categories:ASSET_CATEGORIES,conditions:ASSET_CONDITIONS,totalValuation});
  }
  if(b.a==='delete'){const a=(await dbUse(`assets?id=eq.${+b.id||0}`))[0];if(!a||(scope&&!scope.includes(a.branch_id)))return bad('Not found',404);await dbUse(`assets?id=eq.${a.id}`,{m:'DELETE',prefer:'return=minimal'});await auditStaff('asset_deleted',a.name);return json({ok:true,message:'Asset removed.'})}
  if(b.a==='transfer'){
   const a=(await dbUse(`assets?id=eq.${+b.id||0}`))[0];if(!a||(scope&&!scope.includes(a.branch_id)))return bad('Asset not found.',404);
   const toBr=+b.to_branch;if(!allB.some(x=>x.id===toBr)||(scope&&!scope.includes(toBr)))return bad('Choose a target unit within your area.',403);
   const fromName=bnMap[a.branch_id]||a.branch_id;
   const patch={branch_id:toBr};
   if(b.custodian_department_id!==undefined)patch.custodian_department_id=b.custodian_department_id?+b.custodian_department_id:null;
   if(b.custodian_person_id!==undefined)patch.custodian_person_id=b.custodian_person_id?+b.custodian_person_id:null;
   await dbUse(`assets?id=eq.${a.id}`,{m:'PATCH',b:patch,prefer:'return=minimal'});
   await auditStaff('asset_transferred',`${a.asset_tag||('#'+a.id)} ${a.name}: ${fromName} -> ${bnMap[toBr]||toBr}`);
   return json({ok:true,message:`${a.name} transferred to ${bnMap[toBr]||toBr}.`});
  }
  if(b.a==='condition'){
   const a=(await dbUse(`assets?id=eq.${+b.id||0}`))[0];if(!a||(scope&&!scope.includes(a.branch_id)))return bad('Asset not found.',404);
   if(!ALL_VALID_ASSET_CONDITIONS.has(b.condition))return bad('Choose a valid condition.');
   await dbUse(`assets?id=eq.${a.id}`,{m:'PATCH',b:{condition:b.condition},prefer:'return=minimal'});
   await auditStaff('asset_condition_updated',`${a.asset_tag||('#'+a.id)} ${a.name} -> ${b.condition}`);
   return json({ok:true,message:`Condition updated to ${b.condition}.`});
  }
  if(b.a==='maintenance'){
   const a=(await dbUse(`assets?id=eq.${+b.id||0}`))[0];if(!a||(scope&&!scope.includes(a.branch_id)))return bad('Asset not found.',404);
   const dt=String(b.maintenance_date||today()),desc=String(b.description||'').trim().slice(0,500),cost=b.cost===''||b.cost==null?0:Math.round(parseFloat(b.cost)*100)/100;
   if(!okDate(dt))return bad('Choose a valid maintenance date.');
   if(!desc)return bad('Enter maintenance or repair details.');
   if(!(cost>=0&&cost<1e7))return bad('Enter a valid maintenance cost.');
   let expId=null;
   if(b.create_expense&&cost>0){
    if(!can('expenses')&&!isSuper&&!isDev)return bad('You do not have permission to post expenses.',403);
    const exp=(await dbUse('expenses',{m:'POST',b:{branch_id:a.branch_id,expense_date:dt,category:'Equipment',amount:cost,description:`Asset Maintenance [${a.asset_tag||('#'+a.id)} ${a.name}]: ${desc}`,receipt_photo:null,status:'pending',logged_by:tag,logged_by_staff_id:isDev?null:me.id,logged_by_dev_id:isDev?devUser.id:null},prefer:'return=representation'}))[0];
    expId=exp?.id||null;
    await auditStaff('expense_logged',`${bnMap[a.branch_id]||a.branch_id}: ${money(cost,bMap.get(a.branch_id)?.currency_code||'ZMW')} Equipment (${a.name})`);
   }
   await dbUse('asset_maintenance',{m:'POST',b:{asset_id:a.id,branch_id:a.branch_id,maintenance_date:dt,description:desc,cost,expense_id:expId,logged_by:tag},prefer:'return=minimal'});
   await auditStaff('asset_maintenance_logged',`${a.asset_tag||('#'+a.id)} ${a.name}: ${desc}`);
   return json({ok:true,expense_id:expId,message:expId?'Maintenance logged and pending expense created.':'Maintenance log saved.'});
  }
  const br=+b.branch,qty=parseInt(b.quantity||1,10),val=b.value===''||b.value==null?null:+b.value;
  if(!allB.some(x=>x.id===br)||(scope&&!scope.includes(br)))return bad('Choose a church in your area.');
  if(!String(b.name||'').trim())return bad('Enter the item name.');
  if(!(qty>0))return bad('Quantity must be at least 1.');
  if(val!==null&&!(val>=0))return bad('Enter a valid value.');
  if(!ALL_VALID_ASSET_CONDITIONS.has(b.condition))return bad('Choose a valid condition.');
  const attChk=validateAttachmentDataUrl(b.photo_url);if(!attChk.ok)return bad(attChk.error);
  const tagCode=String(b.asset_tag||'').trim().toUpperCase()||`KHI-AST-${String(Date.now()).slice(-4)}`;
  await dbUse('assets',{m:'POST',b:{branch_id:br,asset_tag:tagCode,name:b.name.trim(),category:b.category||'',quantity:qty,value:val,condition:b.condition,acquired_on:b.acquired_on||null,custodian_department_id:b.custodian_department_id?+b.custodian_department_id:null,custodian_person_id:b.custodian_person_id?+b.custodian_person_id:null,photo_url:attChk.value,notes:b.notes||'',created_by:by},prefer:'return=minimal'});
  await auditStaff('asset_added',`${tagCode} ${b.name}`);return json({ok:true,message:'Asset added.'})}
 if(p==='/api/admin/attendance'){if(!can('attendance')||!flagOn('attendance'))return bad('You do not have permission for that.',403);
  if(post){
   if(b.a==='convert'){const pe=(await dbUse(`people?id=eq.${+b.id||0}`))[0];if(!pe||(scope&&!scope.includes(pe.branch_id))||pe.kind!=='visitor')return bad('Only a visitor can be made a member.');
    await dbUse(`people?id=eq.${pe.id}`,{m:'PATCH',b:{kind:'member'},prefer:'return=minimal'});await auditDev('visitor_to_member',pe.full_name);return json({ok:true,message:pe.full_name+' is now a member.'})}
   if(b.a==='assign_service_duty'){
    const br=+b.branch||unitScope||allB[0]?.id;if(scope&&!scope.includes(br))return bad('That church is outside your area.',403);
    const dt=String(b.service_date||today()),tm=String(b.service_time||'09:00').slice(0,5),tp=String(b.service_type||'Sunday Service').trim();
    let sv=b.service_id?(await dbUse(`services?id=eq.${+b.service_id}`))[0]:(await dbUse(`services?branch_id=eq.${br}&service_date=eq.${dt}&service_type=eq.${encodeURIComponent(tp)}`))[0];
    if(!sv)sv=(await dbUse('services',{m:'POST',b:{branch_id:br,service_date:dt,service_time:tm,service_type:tp,is_open:true,created_by:by},prefer:'return=representation'}))[0];
    else if(b.service_time)await dbUse(`services?id=eq.${sv.id}`,{m:'PATCH',b:{service_time:tm},prefer:'return=minimal'});
    await dbUse('duty_assignments?on_conflict=department_id,target_type,target_id',{m:'POST',b:{department_id:+b.department_id,target_type:'service',target_id:sv.id,custom_duties:String(b.custom_duties||'').trim(),sms_enabled:b.sms_enabled!==false,created_by:tag},prefer:'resolution=merge-duplicates,return=minimal'});
    await auditStaff('service_duty_assigned',`${tp} (${dt} ${tm})`);return json({ok:true,message:`Duty assigned for ${tp}.`})}
   return bad('Bad request')}
  const intl=await getIntl(dbUse);
  const [v,ctx]=[await sbAttView(env,scope,null,q),await loadDeptContext(env,dbUse,bMap,intl).catch(()=>({depts:[],assigns:[],hydrateAssignment:()=>null}))];const us=units();
  const vis=id=>isSuper||(id!==null&&scope.includes(id));
  const visDepts=(ctx.depts||[]).filter(d=>vis(d.branch_id));
  const svcSched=(ctx.assigns||[]).filter(a=>a.target_type==='service').map(a=>ctx.hydrateAssignment(a)).filter(Boolean);
  return json({summary:us.map(x=>({id:x.id,name:x.label,kind:x.kind,parent_id:x.parent_id,is_main:x.is_main,country_code:x.country_code,currency_code:x.currency_code,members:v.directory.filter(y=>y.branch_id===x.id&&y.kind!=='visitor').length,visitors:v.directory.filter(y=>y.branch_id===x.id&&y.kind==='visitor').length,latest:null})),services:v.services.filter(s=>!+q.branch||String(s.branch_id)===q.branch),present:v.present,people:v.directory,fellowships:us,departments:visDepts,serviceSchedules:svcSched})}
 if(p==='/api/admin/report'){if(!can('reports')||!flagOn('reports'))return bad('You do not have permission for that.',403);
  if(q.kind==='budgets'&&!v2On('budgets'))return bad('Branch budgets are currently disabled.',403);
  const [intl,fs]=await Promise.all([getIntl(dbUse),featSet()]);
  const mods=await modulesForWorker(env,fs,feats,unitScope,isDev);
  const rows=await sbReport(env,q,scope,dbUse,intl);
  let financial=null,budgets=null,settlements=null;
  if(v2On('expenses')){const fin=await sbReport(env,{...q,kind:'financial'},scope,dbUse,intl);financial={branches:fin.slice(0,-1),churchWide:fin.at(-1)||null}}
  if(v2On('budgets')){const yr=/^\d{4}$/.test(String(q.year||''))?+q.year:+((q.to||q.from||today()).slice(0,4));budgets={year:yr,rows:await sbBudgetVsActual(env,yr,scope,+q.branch||0,dbUse,String(q.country||'ALL').toUpperCase(),intl)}}
  if(mods.online_giving){
   const from=okDate(q.from||'')?q.from:'1900-01-01',to=okDate(q.to||'')?q.to:'2999-12-31';
   settlements=await computeSettlementsWorker(dbUse,allB,scope,String(q.country||'ALL').toUpperCase(),+q.branch||0,from,to,q.currency||intl.consolidationCurrency,intl);
  }
  return json({rows,financial,budgets,settlements,fellowships:units(),intl,modules:mods,features:{'feature.exports':v2On('exports'),'feature.budgets':v2On('budgets')}})}
 if(p==='/api/admin/backups'){
  if(!isSuper)return bad('Only the Super Admin can do that.',403);
  const fs=await featSet();
  const mods=await modulesForWorker(env,fs,feats,unitScope,isDev);
  if(!isDev&&!mods.backups)return bad('Backups & Recovery module is currently disabled.',403);
  if(!post){
   const [cfg,snaps]=await Promise.all([getBackupCfgWorker(dbUse),dbUse('system_backups?select=id,label,kind,frequency,retention_days,sha256_hash,record_counts,encrypted,created_by,created_at&order=id.desc&limit=30').catch(()=>[])]);
   return json({config:cfg,snapshots:snaps||[],latest:(snaps||[])[0]||null});
  }
  if(b.a==='schedule'){
   const curCfg=await getBackupCfgWorker(dbUse);
   const freq=['Daily at 02:00 CAT','Every 12 Hours','Weekly on Sunday 23:00'].includes(b.frequency)?b.frequency:curCfg.frequency;
   const ret=Math.max(1,Math.min(3650,parseInt(b.retention_days||curCfg.retention_days||30,10)||30));
   const nextCfg={frequency:freq,retention_days:ret,encrypted:true};
   await dbUse('settings?on_conflict=key',{m:'POST',b:{key:'backup_config',value:nextCfg},prefer:'resolution=merge-duplicates,return=minimal'});
   await auditStaff('backup_schedule_updated',`${freq} · retain ${ret} days`);
   return json({ok:true,config:nextCfg,message:`Backup schedule saved (${freq}, retain ${ret} days).`});
  }
  if(b.a==='snapshot'){
   const snap=await createBackupSnapshotWorker(dbUse,'manual',tag,b.label||'');
   await auditStaff('system_backup_created',`${snap.label} [${String(snap.sha256_hash||'').slice(0,12)}…]`);
   return json({ok:true,snapshot:{...snap,payload:undefined},message:`Snapshot created (${String(snap.sha256_hash||'').slice(0,12)}…).`});
  }
  if(b.a==='download'){
   let snap=b.id?(await dbUse(`system_backups?id=eq.${+b.id}`))[0]:(await dbUse('system_backups?order=id.desc&limit=1').catch(()=>[]))[0];
   if(!snap)snap=await createBackupSnapshotWorker(dbUse,'manual',tag,'Export Snapshot');
   await auditStaff('system_backup_downloaded',snap.label);
   return json({ok:true,filename:`khi-backup-${today()}-${snap.id||1}.json`,archive:{format:'KHI-ENCRYPTED-ARCHIVE-V1',label:snap.label,sha256_hash:snap.sha256_hash,created_at:snap.created_at,record_counts:snap.record_counts,payload:snap.payload}});
  }
  if(b.a==='restore'){
   if(b.confirm!==true)return bad('Please confirm backup restoration before proceeding.');
   let payload=null,sha=null,srcLabel='';
   if(b.id){
    const snap=(await dbUse(`system_backups?id=eq.${+b.id}`))[0];if(!snap)return bad('Snapshot not found.',404);
    payload=snap.payload;sha=snap.sha256_hash;srcLabel=snap.label;
   }else if(b.archive){
    const arch=typeof b.archive==='string'?JSON.parse(b.archive):b.archive;
    payload=arch?.payload||arch;sha=arch?.sha256_hash||null;srcLabel=arch?.label||'Uploaded JSON Archive';
   }else return bad('Choose a snapshot or upload a valid JSON archive.');
   const counts=await restoreBackupPayloadWorker(payload,sha);
   await auditStaff('system_backup_restored',`Restored from "${srcLabel}" (${counts.offerings} offerings, ${counts.members} members)`);
   return json({ok:true,counts,message:`System restored from "${srcLabel}".`});
  }
  return bad('Bad request')}
 if(p==='/api/admin/sms-dispatches'){
  if(!isSuper)return bad('Only the Super Admin can do that.',403);
  const senderOn=isDev||(await stubOn(env,'stub.sms_sender_id',unitScope));
  if(!isDev&&!senderOn)return bad('Custom SMS Sender ID & Dispatch Monitor is currently disabled.',403);
  const rows=await dbUse('sms_log?order=id.desc&limit=100').catch(()=>[]);
  const senderId=senderOn?'KHI':(env.AT_SENDER_ID||'+260000000');
  return json({senderIdEnabled:senderOn,senderId,countryRegistry:SENDER_ID_REGISTRY,rows:(rows||[]).map(r=>({...r,sender_id:r.sender_id||senderId,channel:r.channel||'sms',lang:r.lang||'en'}))})}
 if(p==='/api/admin/announcements'){
  if(!can('announcements')||!v2On('announcements'))return bad('You do not have permission for that.',403);
  const bnMap=Object.fromEntries(allB.map(x=>[x.id,unitLabel(x)]));
  const owns=a=>a&&(isSuper||(a.branch_id!==null&&scope.includes(a.branch_id)));
  const smsFlag=await smsOn(env,unitScope);
  if(!post){
   const [rows,D]=[await dbUse('announcements?order=id.desc&limit=200').catch(()=>[]),today()];
   return json({canAll:isSuper,smsEnabled:smsFlag,units:units(),announcements:(rows||[]).filter(owns).map(a=>({...a,branch_label:a.branch_id?bnMap[a.branch_id]||'':'All branches',active:!a.expires_at||a.expires_at>=D}))})}
  if(b.a==='add'||b.a==='edit'){
   const title=String(b.title||'').trim().slice(0,140),bodyTxt=String(b.body||'').trim().slice(0,2000),exp=String(b.expires_at||'').trim()||null;
   if(!title||!bodyTxt)return bad('Title and body are required.');
   if(exp&&!okDate(exp))return bad('Choose a valid expiry date.');
   const br=b.branch===''||b.branch==null?null:+b.branch;
   if(br===null&&!isSuper)return bad('Choose a branch in your area.',403);
   if(br!==null&&(!allB.some(x=>x.id===br)||(scope&&!scope.includes(br))))return bad('That church is outside your area.',403);
   const sendScopedSms=async()=>{
    if(!b.send_sms||!(await smsOn(env,br??unitScope)))return;
    const scIds=br===null?null:kidsOf(allB,br);
    const ms=await dbUse(`members?${scIds?`branch_id=in.(${scIds.join(',')})&`:''}select=id,phone,branch_id`).catch(()=>[]);
    const phones=(ms||[]).map(m=>m.phone).filter(Boolean);
    if(phones.length)await sendSms(env,{to:phones,message:`${title}: ${bodyTxt}`,kind:'announcement',branch_id:br,by:tag,dbWrite:dbUse}).catch(()=>{})};
   if(b.a==='add'){
    const ins=(await dbUse('announcements',{m:'POST',b:{branch_id:br,title,body:bodyTxt,expires_at:exp,created_by:tag,created_by_staff_id:isDev?null:me.id,created_by_dev_id:isDev?devUser.id:null},prefer:'return=representation'}))?.[0]||null;
    await auditStaff('announcement_add',`${br?bnMap[br]:'All branches'}: ${title}`);
    await sendScopedSms();
    return json({ok:true,id:ins?.id,message:'Announcement posted.'})}
   const ex=(await dbUse(`announcements?id=eq.${+b.id||0}`))[0];
   if(!ex)return bad('Announcement not found.',404);
   if(!owns(ex))return bad('You cannot edit an announcement outside your scope.',403);
   await dbUse(`announcements?id=eq.${ex.id}`,{m:'PATCH',b:{branch_id:br,title,body:bodyTxt,expires_at:exp,updated_at:new Date().toISOString()},prefer:'return=minimal'});
   await auditStaff('announcement_edit',`#${ex.id} ${title}`);
   await sendScopedSms();
   return json({ok:true,message:'Announcement updated.'})}
  if(b.a==='delete'){
   const ex=(await dbUse(`announcements?id=eq.${+b.id||0}`))[0];
   if(!ex)return bad('Announcement not found.',404);
   if(!owns(ex))return bad('You cannot delete an announcement outside your scope.',403);
   await dbUse(`announcements?id=eq.${ex.id}`,{m:'DELETE',prefer:'return=minimal'});
   await auditStaff('announcement_delete',`#${ex.id} ${ex.title}`);
   return json({ok:true,message:'Announcement deleted.'})}
  return bad('Bad request')}
 if(p==='/api/admin/budgets'){
  if(!can('budgets')||!v2On('budgets'))return bad('You do not have permission for that.',403);
  const bnMap=Object.fromEntries(allB.map(x=>[x.id,unitLabel(x)]));
  if(!post){
   const yr=/^\d{4}$/.test(String(q.year||''))?+q.year:+today().slice(0,4);
   return json({year:yr,categories:EXP_CATS,units:units(),rows:await sbBudgetVsActual(env,yr,scope,0,dbUse)})}
  if(b.a==='save'){
   const br=+b.branch,yr=+b.budget_year,cat=String(b.category||'').trim().slice(0,60),amt=Math.round(parseFloat(b.amount)*100)/100;
   if(!allB.some(x=>x.id===br)||(scope&&!scope.includes(br)))return bad('Choose a church in your area.',403);
   if(!Number.isInteger(yr)||yr<2000||yr>2100)return bad('Enter a valid budget year.');
   if(!cat)return bad('Category is required.');
   if(!(amt>=0&&amt<1e8))return bad('Enter a valid budget amount.');
   const cur=bMap.get(br)?.currency_code||'ZMW';
   await dbUse('branch_budgets?on_conflict=branch_id,budget_year,category',{m:'POST',b:{branch_id:br,budget_year:yr,category:cat,amount:amt,updated_by:tag,updated_at:new Date().toISOString()},prefer:'resolution=merge-duplicates,return=minimal'});
   await auditStaff('budget_save',`${bnMap[br]||br} ${yr} ${cat}: ${money(amt,cur)}`);
   return json({ok:true,message:'Budget saved.'})}
  if(b.a==='delete'){
   const ex=(await dbUse(`branch_budgets?id=eq.${+b.id||0}`))[0];
   if(!ex)return bad('Budget not found.',404);
   if(scope&&!scope.includes(ex.branch_id))return bad('That church is outside your area.',403);
   await dbUse(`branch_budgets?id=eq.${ex.id}`,{m:'DELETE',prefer:'return=minimal'});
   await auditStaff('budget_delete',`#${ex.id} ${bnMap[ex.branch_id]||ex.branch_id} ${ex.budget_year} ${ex.category}`);
   return json({ok:true,message:'Budget removed.'})}
  return bad('Bad request')}
 if(p==='/api/admin/audit'){if(!can('audit')||!flagOn('audit'))return bad('You do not have permission for that.',403);
  const rows=await dbUse('audit_log?order=id.desc&limit=300');
  if(isSuper)return json({rows});
  const st=await dbUse('staff?select=username,branch_id');
  const mine=new Set((st||[]).filter(s=>s.branch_id!=null&&scope.includes(s.branch_id)).map(s=>s.username));
  return json({rows:(rows||[]).filter(r=>mine.has(String(r.actor||'').split(':')[1]))})}
 if(p==='/api/admin/approvals'&&!post){if(!can('void')||!v2On('two_step_approval'))return bad('You do not have permission for that.',403);
  const inS=scope?`branch_id=in.(${scope.join(',')})&`:'';
  const [reqs,thr]=await Promise.all([dbUse(`approval_requests?${inS}order=id.desc&limit=100`).catch(()=>[]),getThreshold()]);
  const bnMap=Object.fromEntries(allB.map(x=>[x.id,x.label]));
  return json({threshold:thr,canEditThreshold:isSuper,requests:(reqs||[]).map(r=>({...r,bn:bnMap[r.branch_id]||'',currency_code:bMap.get(r.branch_id)?.currency_code||'ZMW',isMine:r.requested_by===tag||(isDev?r.requested_by_dev_id===devUser.id:(!isDev&&r.requested_by_staff_id!=null&&r.requested_by_staff_id===me.id))}))})}
 if(post&&p==='/api/admin/approval'){if(!can('void')||!v2On('two_step_approval'))return bad('You do not have permission for that.',403);
  const ar=(await dbUse(`approval_requests?id=eq.${+b.id||0}`))[0];
  if(!ar||(scope&&!scope.includes(ar.branch_id)))return bad('Approval request not found.',404);
  if(ar.requested_by===tag||(isDev?ar.requested_by_dev_id===devUser.id:(ar.requested_by_staff_id!=null&&ar.requested_by_staff_id===me.id)))return bad('You cannot approve or reject your own request.',403);
  const approve=b.action==='approve';
  if(isDev){
   const m=await devRpc(env,devJwt,'dev_resolve_approval',{p_req:ar.id,p_approve:approve,p_by:tag,p_dev_id:devUser.id,p_note:String(b.note||''),p_scope:scope});
   await auditDev(approve?'approval_approved':'approval_rejected',`Req #${ar.id} (${ar.action} #${ar.offering_id})`);
   return json({ok:true,message:m})}
  const m=await rpc(env,'resolve_approval',{p_req:ar.id,p_approve:approve,p_by:tag,p_staff_id:me.id,p_dev_id:null,p_note:String(b.note||''),p_scope:scope,p_audit:true});
  return json({ok:true,message:m})}
 if(post&&p==='/api/admin/void'){if(!can('void'))return bad('You do not have permission for that.',403);
  const reason=String(b.reason||'').trim();if(!reason)return bad('Cannot void this entry.');
  const o=(await dbUse(`offerings?id=eq.${+b.id||0}&voided=eq.false`))[0];
  if(!o||(scope&&!scope.includes(o.branch_id)))return bad('Cannot void this entry.');
  const thr=await getThreshold();
  const twoOn=await featOn(env,'feature.two_step_approval',o.branch_id);
  if(twoOn&&Number(o.amount)>=thr){
   try{
    const reqRow=(await dbUse('approval_requests',{m:'POST',b:{branch_id:o.branch_id,offering_id:o.id,action:'void',amount:+o.amount,payload:{reason},reason,requested_by:tag,requested_by_staff_id:isDev?null:me.id,requested_by_dev_id:isDev?devUser.id:null},prefer:'return=representation'}))?.[0]||null;
    await auditStaff('approval_requested',`void #${o.id} (${money(o.amount)}) - ${reason}`);
    return json({ok:true,pending:true,request_id:reqRow?.id,message:`Approval required (amount ≥ ${money(thr)}). Pending request sent to a second authorised approver.`});
   }catch(e){if(e.code==='23505')return bad('There is already a pending approval request for this entry.');throw e}}
  if(isDev){
   await devSb(env,devJwt,`offerings?id=eq.${o.id}`,{m:'PATCH',b:{voided:true,void_reason:reason.slice(0,255),voided_by:by,voided_at:new Date().toISOString()},prefer:'return=minimal'});
   const pps=await devSb(env,devJwt,`pledge_payments?offering_id=eq.${o.id}&select=id,amount,pledges(member_id,programs(title))`);
   for(const x of (pps||[])){await devSb(env,devJwt,`pledge_payments?id=eq.${x.id}`,{m:'DELETE',prefer:'return=minimal'});
    if(x.pledges)await devSb(env,devJwt,'notifications',{m:'POST',b:{member_id:x.pledges.member_id,message:`A payment of K${Number(x.amount).toFixed(2)} for ${x.pledges.programs?.title||''} was reversed by the church office. Your balance has been restored.`},prefer:'return=minimal'})}
   await auditDev('void_offering',`#${o.id} - ${reason}`);return json({ok:true,message:'Entry voided.'})}
  const m=await rpc(env,'void_offering',{p_id:o.id,p_reason:reason,p_by:tag,p_branch:isSuper?null:me.branch_id});return m==='Entry voided.'?json({ok:true,message:m}):bad(m)}
 if(post&&p==='/api/admin/offering-edit'){if(!can('void'))return bad('You do not have permission for that.',403);
  const reason=String(b.reason||'').trim(),amt=Math.round(parseFloat(b.amount)*100)/100;
  if(!reason)return bad('Please enter a reason for this edit.');
  if(!(amt>0&&amt<1e7))return bad('Enter a valid amount.');
  const o=(await dbUse(`offerings?id=eq.${+b.id||0}&voided=eq.false`))[0];
  if(!o||(scope&&!scope.includes(o.branch_id)))return bad('Cannot edit this entry.');
  const cat=String(b.category||o.category).trim().slice(0,80)||o.category;
  const sender=b.sender!==undefined?(String(b.sender||'').trim().slice(0,120)||null):o.sender;
  const note=b.note!==undefined?(String(b.note||'').trim().slice(0,255)||null):o.note;
  const thr=await getThreshold(),twoOn=await featOn(env,'feature.two_step_approval',o.branch_id);
  if(twoOn&&Math.max(Number(o.amount),amt)>=thr){
   try{
    const reqRow=(await dbUse('approval_requests',{m:'POST',b:{branch_id:o.branch_id,offering_id:o.id,action:'edit',amount:Math.max(+o.amount,amt),payload:{amount:amt,category:cat,sender,note,old_amount:+o.amount},reason,requested_by:tag,requested_by_staff_id:isDev?null:me.id,requested_by_dev_id:isDev?devUser.id:null},prefer:'return=representation'}))?.[0]||null;
    await auditStaff('approval_requested',`edit #${o.id} (${money(o.amount)} -> ${money(amt)}) - ${reason}`);
    return json({ok:true,pending:true,request_id:reqRow?.id,message:`Approval required (amount ≥ ${money(thr)}). Edit request sent to a second authorised approver.`});
   }catch(e){if(e.code==='23505')return bad('There is already a pending approval request for this entry.');throw e}}
  if(isDev){
   await devSb(env,devJwt,`offerings?id=eq.${o.id}`,{m:'PATCH',b:{amount:amt,category:cat,sender,note},prefer:'return=minimal'});
   await devSb(env,devJwt,`pledge_payments?offering_id=eq.${o.id}`,{m:'PATCH',b:{amount:amt},prefer:'return=minimal'}).catch(()=>{});
   await auditDev('edit_offering',`#${o.id} ${money(o.amount)} -> ${money(amt)} - ${reason}`);
   return json({ok:true,message:'Entry updated.'})}
  const m=await rpc(env,'edit_offering',{p_id:o.id,p_amount:amt,p_category:cat,p_sender:sender,p_note:note,p_reason:reason,p_by:tag,p_branch:isSuper?null:me.branch_id,p_audit:true});
  return m==='Entry updated.'?json({ok:true,message:m}):bad(m)}
 return bad('Not found',404)}

/* ---- hidden Developer app (/dev/): RLS-enforced via authenticated JWT with khi_role='developer' ---- */
async function devRoute(req,env,p,q,b,ip){
 const post=req.method==='POST';
 if(p==='/api/dev/logout')return json({ok:true},200,CLEAR_D);
 if(p==='/api/dev/pin'&&post){
  if(!env.DEV_PIN)return bad('Not found',404);
  const pin=String(b.pin||'').trim();
  if(!pin||!eq(pin,String(env.DEV_PIN)))return bad('Invalid Developer PIN.',401);
  return json({ok:true,redirect:'/dev/'});
 }
 if(p==='/api/dev/gate'){
  const did=await who(env,req,'khd');if(did)return json({ok:true});
  if(await who(env,req,'khm')||await who(env,req,'khs'))return bad('Not found',404);
  return json({login:true})}
 if(p==='/api/dev/login'&&post){
  const un=String(b.username||'').trim().toLowerCase(),id='d:'+un;
  try{
   if(await isLoginLocked(env,id,ip))return bad('Too many failed attempts. Please wait 15 minutes or ask the Super Admin to unlock.',429);
   const devId=await rpc(env,'dev_login',{p_username:un,p_password:String(b.password||'')});
   if(!devId){await safeLoginFail(env,id,ip);return bad('Invalid login or account disabled.',401)}
   if(await featOn(env,'feature.login_otp',null)){
    const code=randOtp();
    const challenge=await rpc(env,'create_login_otp',{p_role:'developer',p_user_id:devId,p_code:code,p_ttl_seconds:600});
    const jwtTmp=await mkDevJwt(env,devId);
    const dRow=(await devSb(env,jwtTmp,`dev_accounts?id=eq.${devId}&select=full_name,email,phone`).catch(()=>[]))[0];
    let sentTo=null;
    if(await smsOn(env,null)&&dRow?.phone){
     const sr=await sendSms(env,{to:dRow.phone,message:`Your Kingdom Heralds Developer code is: ${code}. It expires in 10 minutes.`,kind:'staff_otp',by:'developer:'+un,dbWrite:(path,o)=>devSb(env,jwtTmp,path,o)});
     if(sr.ok)sentTo=maskPhone(sr.to||dRow.phone)}
    if(!sentTo)sentTo=await sendOtpEmail(env,dRow?.email,dRow?.full_name||un,'developer',code);
    return json({ok:true,otp_required:true,challenge,sent_to:sentTo})}
   await safeLoginClear(env,id);
   const jwt=await mkDevJwt(env,devId);
   await devSb(env,jwt,'dev_audit',{m:'POST',b:{dev_id:devId,action:'login',detail:un,ip},prefer:'return=minimal'}).catch(()=>{});
   return json({ok:true},200,[await mkCookie(env,devId,'khd'),CLEAR_S]);
  }catch(err){
   return bad(err?.message||'Developer sign-in failed due to a database error.',err?.status>=400?err.status:500);
  }}
 if(p==='/api/dev/first-time-setup'&&post){
  const un=String(b.username||'').trim().toLowerCase(),lockKey='d:'+(un||'timothy');
  try{
   if(await isLoginLocked(env,lockKey,ip))return bad('Too many failed attempts. Please wait 15 minutes or ask the Super Admin to unlock.',429);
   const res=((await rpc(env,'dev_first_time_setup',{p_username:un||null}))||[])[0];
   if(!res||!res.ok)return bad(res?.err||'Setup already completed — please sign in with your password',403);
   const devId=res.id;
   await safeLoginClear(env,'d:'+String(res.username||un||'timothy').toLowerCase());
   const jwt=await mkDevJwt(env,devId);
   await devSb(env,jwt,'dev_audit',{m:'POST',b:{dev_id:devId,action:'first_time_setup',detail:res.username||un,ip},prefer:'return=minimal'}).catch(()=>{});
   return json({ok:true,must_change_password:true,username:res.username},200,[await mkCookie(env,devId,'khd'),CLEAR_S]);
  }catch(err){
   return bad(err?.message||'First-time setup failed due to a database error.',err?.status>=400?err.status:500);
  }}
 if(p==='/api/dev/otp'&&post){
  const vr=(await rpc(env,'verify_login_otp',{p_token:String(b.challenge||''),p_code:String(b.code||'')}))[0];
  if(!vr||!vr.ok||vr.role!=='developer'){
   if(vr?.user_id){const jt=await mkDevJwt(env,vr.user_id);const dr=(await devSb(env,jt,`dev_accounts?id=eq.${vr.user_id}&select=username`).catch(()=>[]))[0];if(dr)await safeLoginFail(env,'d:'+dr.username.toLowerCase(),ip)}
   return bad(vr?.err||'Invalid verification code.',401)}
  const jwt=await mkDevJwt(env,vr.user_id);
  const d=(await devSb(env,jwt,`dev_accounts?id=eq.${vr.user_id}&active=eq.true&select=id,username,full_name,active`))[0];
  if(!d)return bad('Not found',404);
  const id='d:'+d.username.toLowerCase();
  if(await isLoginLocked(env,id,ip))return bad('Too many failed attempts. Please wait 15 minutes.',429);
  await safeLoginClear(env,id);
  await devSb(env,jwt,'dev_audit',{m:'POST',b:{dev_id:d.id,action:'login_otp',detail:d.username,ip},prefer:'return=minimal'}).catch(()=>{});
  return json({ok:true},200,[await mkCookie(env,d.id,'khd'),CLEAR_S])}

 const did=await who(env,req,'khd');if(!did)return bad('Not found',404);
 const jwt=await mkDevJwt(env,did);
 const dev=(await devSb(env,jwt,`dev_accounts?id=eq.${did}&active=eq.true&select=id,username,full_name,active,must_change_password`).catch(()=>devSb(env,jwt,`dev_accounts?id=eq.${did}&active=eq.true&select=id,username,full_name,active`)))[0];
 if(!dev)return json({error:'Not found'},404,CLEAR_D);
 const audit=(action,detail='')=>devSb(env,jwt,'dev_audit',{m:'POST',b:{dev_id:dev.id,action,detail:String(detail||''),ip},prefer:'return=minimal'});

 if(p==='/api/dev/me'){
  const [brs,cat,fl,hasS]=await Promise.all([devSb(env,jwt,'branches?select=*&order=is_main.desc,name.asc'),devSb(env,jwt,'feature_catalog?order=kind.asc,key.asc'),devSb(env,jwt,'feature_flags?order=id.asc'),who(env,req,'khs')]);
  return json({dev:{...dev,must_change_password:!!dev.must_change_password},units:(brs||[]).map(x=>({...x,label:unitLabel(x)})),catalog:cat||[],flags:fl||[]},200,hasS?CLEAR_S:undefined)}
 if(p==='/api/dev/password'&&post){
  const pw=String(b.password||'');
  if(pw.length<10)return bad('Password must be at least 10 characters.');
  if(b.confirm!==undefined&&pw!==String(b.confirm||''))return bad('The two passwords do not match.');
  await devRpc(env,jwt,'dev_change_password',{p_id:dev.id,p_password:pw});
  await devSb(env,jwt,`dev_accounts?id=eq.${dev.id}`,{m:'PATCH',b:{must_change_password:false},prefer:'return=minimal'}).catch(()=>{});
  await audit('change_password','');return json({ok:true,message:'Developer password updated.'})}
 if(dev.must_change_password)return bad('Please set your permanent password first.',403);
 if(p==='/api/dev/flags'){
  if(!post){const [cat,fl,brs]=await Promise.all([devSb(env,jwt,'feature_catalog?order=kind.asc,key.asc'),devSb(env,jwt,'feature_flags?order=id.asc'),devSb(env,jwt,'branches?select=*&order=is_main.desc,name.asc')]);
   const uid=q.unit?+q.unit:null;
   const eff=Object.fromEntries(await Promise.all((cat||[]).map(async c=>[c.key,await featOn(env,c.key,uid)])));
   return json({catalog:cat||[],flags:fl||[],units:(brs||[]).map(x=>({...x,label:unitLabel(x)})),futureModules:FUTURE_MODULES,effective:eff})}
  if(b.action==='enable_all_future'||b.action==='disable_all_future'){
   const on=b.action==='enable_all_future';
   for(const fm of FUTURE_MODULES){
    const ex=(await devSb(env,jwt,`feature_flags?key=eq.${encodeURIComponent(fm.key)}&unit_id=is.null`))[0];
    if(ex)await devSb(env,jwt,`feature_flags?id=eq.${ex.id}`,{m:'PATCH',b:{enabled:on},prefer:'return=minimal'});
    else await devSb(env,jwt,'feature_flags',{m:'POST',b:{key:fm.key,unit_id:null,enabled:on},prefer:'return=minimal'});
   }
   await devSb(env,jwt,'settings?on_conflict=key',{m:'POST',b:{key:'features',value:{assets:on}},prefer:'resolution=merge-duplicates,return=minimal'}).catch(()=>{});
   await audit('dev_module_toggle',`${on?'Enabled':'Disabled'} all 4 future modules (Demo Preview Mode)`);
   await sb(env,'audit_log',{m:'POST',b:{actor:'developer:'+dev.username,action:'dev_module_toggle',detail:`${on?'Enabled':'Disabled'} all 4 future modules (Global)`,ip},prefer:'return=minimal'}).catch(()=>{});
   return json({ok:true,message:on?'All 4 Future Modules enabled in Demo Preview Mode.':'All 4 Future Modules disabled.'});
  }
  const key=String(b.key||''),uid=b.unit_id===''||b.unit_id==null?null:+b.unit_id;
  if(b.enabled===null||b.enabled==='default'){
   await devSb(env,jwt,`feature_flags?key=eq.${encodeURIComponent(key)}&${uid===null?'unit_id=is.null':`unit_id=eq.${uid}`}`,{m:'DELETE',prefer:'return=minimal'});
   if(key==='stub.assets'&&uid===null)await devSb(env,jwt,'settings?on_conflict=key',{m:'POST',b:{key:'features',value:{assets:false}},prefer:'resolution=merge-duplicates,return=minimal'}).catch(()=>{});
   await audit('flag_clear',`${key}@${uid??'global'}`);
   await sb(env,'audit_log',{m:'POST',b:{actor:'developer:'+dev.username,action:key.startsWith('stub.')?'dev_module_toggle':'dev_feature_toggle',detail:`${key} (${uid??'Global'}) -> default`,ip},prefer:'return=minimal'}).catch(()=>{});
   return json({ok:true,message:'Flag reset to inherited/default.'})}
  const on=!!b.enabled;
  const ex=(await devSb(env,jwt,`feature_flags?key=eq.${encodeURIComponent(key)}&${uid===null?'unit_id=is.null':`unit_id=eq.${uid}`}`))[0];
  if(ex)await devSb(env,jwt,`feature_flags?id=eq.${ex.id}`,{m:'PATCH',b:{enabled:on},prefer:'return=minimal'});
  else await devSb(env,jwt,'feature_flags',{m:'POST',b:{key,unit_id:uid,enabled:on},prefer:'return=minimal'});
  if(key==='stub.assets'&&uid===null)await devSb(env,jwt,'settings?on_conflict=key',{m:'POST',b:{key:'features',value:{assets:on}},prefer:'resolution=merge-duplicates,return=minimal'}).catch(()=>{});
  await audit('flag_set',`${key}@${uid??'global'}=${on}`);
  await sb(env,'audit_log',{m:'POST',b:{actor:'developer:'+dev.username,action:key.startsWith('stub.')?'dev_module_toggle':'dev_feature_toggle',detail:`${key} (${uid??'Global'}) -> ${on?'ON':'OFF'}`,ip},prefer:'return=minimal'}).catch(()=>{});
  return json({ok:true,message:`${key} set to ${on?'ON':'OFF'}.`})}
 if(p==='/api/dev/backups'){
  const devDb=(path,o)=>devSb(env,jwt,path,o);
  if(!post){
   const [en,cfg,snaps]=await Promise.all([stubOn(env,'stub.backups_export',null),getBackupCfgWorker(devDb),devDb('system_backups?select=id,label,kind,frequency,retention_days,sha256_hash,record_counts,encrypted,created_by,created_at&order=id.desc&limit=30').catch(()=>[])]);
   return json({enabled:en,config:cfg,snapshots:snaps||[]});
  }
  if(b.a==='schedule'){
   const curCfg=await getBackupCfgWorker(devDb);
   const freq=['Daily at 02:00 CAT','Every 12 Hours','Weekly on Sunday 23:00'].includes(b.frequency)?b.frequency:curCfg.frequency;
   const ret=Math.max(1,Math.min(3650,parseInt(b.retention_days||curCfg.retention_days||30,10)||30));
   const nextCfg={frequency:freq,retention_days:ret,encrypted:true};
   await devDb('settings?on_conflict=key',{m:'POST',b:{key:'backup_config',value:nextCfg},prefer:'resolution=merge-duplicates,return=minimal'});
   await audit('backup_schedule_updated',`${freq} (${ret}d)`);
   return json({ok:true,config:nextCfg,message:`Backup schedule saved (${freq}).`});
  }
  if(b.a==='snapshot'){
   const snap=await createBackupSnapshotWorker(devDb,'manual','developer:'+dev.username,b.label||'');
   await audit('system_backup_created',`${snap.label} [${String(snap.sha256_hash||'').slice(0,12)}…]`);
   return json({ok:true,snapshot:{...snap,payload:undefined},message:`Snapshot created (${String(snap.sha256_hash||'').slice(0,12)}…).`});
  }
  if(b.a==='download'){
   let snap=b.id?(await devDb(`system_backups?id=eq.${+b.id}`))[0]:(await devDb('system_backups?order=id.desc&limit=1').catch(()=>[]))[0];
   if(!snap)snap=await createBackupSnapshotWorker(devDb,'manual','developer:'+dev.username,'Dev Export Snapshot');
   await audit('system_backup_downloaded',snap.label);
   return json({ok:true,filename:`khi-backup-${today()}-${snap.id||1}.json`,archive:{format:'KHI-ENCRYPTED-ARCHIVE-V1',label:snap.label,sha256_hash:snap.sha256_hash,created_at:snap.created_at,record_counts:snap.record_counts,payload:snap.payload}});
  }
  if(b.a==='restore'){
   if(b.confirm!==true)return bad('Please confirm backup restoration before proceeding.');
   let payload=null,sha=null,srcLabel='';
   if(b.id){const snap=(await devDb(`system_backups?id=eq.${+b.id}`))[0];if(!snap)return bad('Snapshot not found.',404);payload=snap.payload;sha=snap.sha256_hash;srcLabel=snap.label}
   else if(b.archive){const arch=typeof b.archive==='string'?JSON.parse(b.archive):b.archive;payload=arch?.payload||arch;sha=arch?.sha256_hash||null;srcLabel=arch?.label||'Uploaded JSON Archive'}
   else return bad('Choose a snapshot or upload a valid JSON archive.');
   const counts=await restoreBackupPayloadWorker(payload,sha);
   await audit('system_backup_restored',srcLabel);
   await sb(env,'audit_log',{m:'POST',b:{actor:'developer:'+dev.username,action:'system_backup_restored',detail:`Restored from "${srcLabel}" (${counts.offerings} offerings, ${counts.members} members)`,ip},prefer:'return=minimal'}).catch(()=>{});
   return json({ok:true,counts,message:`System restored from "${srcLabel}".`});
  }
  return bad('Bad request')}
 if(p==='/api/dev/sms'){
  const senderOn=await stubOn(env,'stub.sms_sender_id',null);
  const senderId=senderOn?'KHI':(env.AT_SENDER_ID||'+260000000');
  if(!post){
   const [rows,enabled]=await Promise.all([devSb(env,jwt,'sms_log?order=id.desc&limit=100').catch(()=>[]),smsOn(env,null)]);
   return json({rows:(rows||[]).map(r=>({...r,sender_id:r.sender_id||senderId,channel:r.channel||'sms',lang:r.lang||'en'})),enabled,senderIdEnabled:senderOn,senderId,countryRegistry:SENDER_ID_REGISTRY,sandbox:env.AT_SANDBOX==='true',configured:!!(env.AT_USERNAME&&env.AT_API_KEY)})}
  const cc=validCountry(b.country_code,detectPhoneCountry(b.to,'ZM').code);
  const ph=parsePhone(b.to,cc);
  if(!ph.ok||!ph.val)return bad(ph.error||'Enter a valid phone number (e.g. +260971234567, +243812345678, +447700900123).');
  const txt=String(b.message||'Kingdom Heralds International: Test SMS from Developer Console.').trim()||'Test SMS';
  const res=await sendSms(env,{to:ph.val,message:txt,kind:'test',by:'developer:'+dev.username,dbWrite:(path,o)=>devSb(env,jwt,path,o)});
  await audit('test_sms',`${ph.val}: ${res.status}`).catch(()=>{});
  return json({ok:res.ok,result:res,message:res.ok?`Test SMS sent to ${ph.val} (${res.status}${res.cost?', '+res.cost:''}).`:`Error: SMS send failed — ${res.status}`})}
 if(p==='/api/dev/users'){
  if(!post){const [st,ms,ps,ds,brs,lks]=await Promise.all([devSb(env,jwt,'staff?select=id,role,branch_id,slot,full_name,username,email,phone,country_code,preferred_language,active,privileges,delegated_by,delegated_by_name,delegated_at&order=id.asc'),devSb(env,jwt,'members?select=id,branch_id,full_name,phone,country_code,preferred_language,must_change,birth_date,marriage_date,department&order=id.asc'),devSb(env,jwt,'people?order=id.asc&limit=300'),devSb(env,jwt,'dev_accounts?select=id,username,full_name,active,created_at&order=id.asc'),devSb(env,jwt,'branches?select=*&order=is_main.desc,name.asc'),devRpc(env,jwt,'dev_locked_idents',{}).catch(()=>[])]);
   const bn=Object.fromEntries((brs||[]).map(x=>[x.id,unitLabel(x)])),bMapD=new Map((brs||[]).map(x=>[x.id,x])),lkSet=new Set((lks||[]).map(x=>x.ident));
   return json({staff:(st||[]).map(s=>({...s,country_code:validCountry(s.country_code,bMapD.get(s.branch_id)?.country_code||'ZM'),preferred_language:validLang(s.preferred_language,bMapD.get(s.branch_id)?.default_lang||'en'),unit:s.branch_id?bn[s.branch_id]:'All',locked:lkSet.has('s:'+String(s.username||'').toLowerCase())})),members:(ms||[]).map(m=>({...m,country_code:validCountry(m.country_code,bMapD.get(m.branch_id)?.country_code||'ZM'),preferred_language:validLang(m.preferred_language,bMapD.get(m.branch_id)?.default_lang||'en'),unit:bn[m.branch_id]||'',locked:lkSet.has(m.phone)})),people:(ps||[]).map(x=>({...x,country_code:validCountry(x.country_code,bMapD.get(x.branch_id)?.country_code||'ZM'),preferred_language:validLang(x.preferred_language,bMapD.get(x.branch_id)?.default_lang||'en'),unit:bn[x.branch_id]||''})),devAccounts:(ds||[]).map(a=>({...a,locked:lkSet.has('d:'+String(a.username||'').toLowerCase())})),units:(brs||[]).map(x=>({...x,label:unitLabel(x)})),grantable:GRANT,secretaryDelegable:SECRETARY_DELEGABLE,locks:lks||[]})}
  const t=b.target;
  if(t==='unlock'){const ident=String(b.ident||'').trim();if(!ident)return bad('Account identifier required.');
   await devRpc(env,jwt,'dev_unlock_login',{p_ident:ident});await audit('dev_unlock',ident);return json({ok:true,message:'Account unlocked.'})}
  if(t==='staff'){
   const devDb=(path,o)=>devSb(env,jwt,path,o);
   if(b.a==='create'){const cc=validCountry(b.country_code,detectPhoneCountry(b.phone,'ZM').code),lang=validLang(b.preferred_language,'en'),ph=parsePhone(b.phone,cc),em=parseEmail(b.email);if(!em.ok)return bad('Enter a valid email.');if(!ph.ok)return bad(ph.error||'Enter a valid phone number.');
    let privs=[];
    if(b.role==='admin'){privs=Array.isArray(b.privileges)?b.privileges:[]}
    else if(b.role==='secretary'){const pChk=validateDelegatedPrivileges(b.privileges||[],GRANT.map(g=>g[0]),true);if(!pChk.ok)return bad(pChk.error,400);privs=pChk.privileges}
    const sid=await devRpc(env,jwt,'dev_create_staff',{p_role:b.role||'secretary',p_branch:b.role==='superadmin'?null:+b.branch,p_slot:b.role==='secretary'?(b.slot||'main'):null,p_name:String(b.name||''),p_username:String(b.username||''),p_password:String(b.password||''),p_privileges:privs});
    if(sid)await devSb(env,jwt,`staff?id=eq.${sid}`,{m:'PATCH',b:{country_code:cc,preferred_language:lang,...(em.val?{email:em.val}:{}),...(ph.val?{phone:ph.val}:{}),...(b.role==='secretary'&&privs.length?{privileges:privs,delegated_by_name:`Developer (${dev.full_name})`,delegated_at:new Date().toISOString()}:{})},prefer:'return=minimal'});
    await audit('dev_create_staff',`${b.role}:${b.username}`);return json({ok:true,message:'Staff account created.'})}
   if(b.a==='update'){
    let privs=[];
    if(b.role==='admin'){privs=Array.isArray(b.privileges)?b.privileges:[]}
    else if(b.role==='secretary'){const pChk=validateDelegatedPrivileges(b.privileges||[],GRANT.map(g=>g[0]),true);if(!pChk.ok)return bad(pChk.error,400);privs=pChk.privileges}
    const patch={role:b.role,branch_id:b.role==='superadmin'?null:+b.branch_id,slot:b.role==='secretary'?(b.slot||'main'):null,full_name:b.full_name,username:b.username,privileges:privs,active:b.active!==undefined?!!b.active:true};
    if(b.role==='secretary'){if(privs.length){patch.delegated_by_name=`Developer (${dev.full_name})`;patch.delegated_at=new Date().toISOString()}else{patch.delegated_by=null;patch.delegated_by_name=null;patch.delegated_at=null}}
    if(b.country_code)patch.country_code=validCountry(b.country_code,'ZM');
    if(b.preferred_language)patch.preferred_language=validLang(b.preferred_language,'en');
    await devSb(env,jwt,`staff?id=eq.${+b.id}`,{m:'PATCH',b:patch,prefer:'return=minimal'});
    if(b.role==='admin')await cascadeRevokeWorker(env,devDb,+b.id,privs,'developer:'+dev.username,!patch.active,ip);
    await audit('dev_update_staff',b.username);return json({ok:true,message:'Staff updated.'})}
   if(b.a==='password'){await devRpc(env,jwt,'dev_set_staff_password',{p_id:+b.id,p_password:String(b.password||'')});await audit('dev_set_staff_password','#'+b.id);return json({ok:true,message:'Staff password updated.'})}
   if(b.a==='delete'){await devSb(env,jwt,`staff?id=eq.${+b.id}`,{m:'DELETE',prefer:'return=minimal'});await cascadeRevokeWorker(env,devDb,+b.id,[],'developer:'+dev.username,true,ip);await audit('dev_delete_staff','#'+b.id);return json({ok:true,message:'Staff deleted.'})}}
  if(t==='member'){
   if(b.a==='create'){const cc=validCountry(b.country_code,detectPhoneCountry(b.phone,'ZM').code),lang=validLang(b.preferred_language,'en'),chk=validateE164(b.phone,cc);if(!chk.ok)return bad(chk.error);
    await devRpc(env,jwt,'dev_create_member',{p_branch:+b.branch_id,p_name:String(b.full_name||''),p_phone:chk.e164,p_password:String(b.password||''),p_address:String(b.address||'Lusaka'),p_birth:b.birth_date||'1990-01-01',p_marriage:b.marriage_date||null,p_department:b.department||null,p_country_code:cc,p_preferred_language:lang});
    await audit('dev_create_member',b.full_name);return json({ok:true,message:'Member created.'})}
   if(b.a==='update'){const cc=validCountry(b.country_code,detectPhoneCountry(b.phone,'ZM').code),chk=validateE164(b.phone,cc);if(!chk.ok)return bad(chk.error);
    const patch={full_name:b.full_name,phone:chk.e164,branch_id:+b.branch_id,must_change:!!b.must_change,country_code:cc,...(b.preferred_language?{preferred_language:validLang(b.preferred_language,'en')}:{})};
    await devSb(env,jwt,`members?id=eq.${+b.id}`,{m:'PATCH',b:patch,prefer:'return=minimal'});await audit('dev_update_member','#'+b.id);return json({ok:true,message:'Member updated.'})}
   if(b.a==='reset'){const tmp=await devRpc(env,jwt,'dev_reset_member_password',{p_id:+b.id});await audit('dev_reset_member_password','#'+b.id);return json({ok:true,message:`Temporary password: ${tmp}`})}
   if(b.a==='delete'){await devSb(env,jwt,`members?id=eq.${+b.id}`,{m:'DELETE',prefer:'return=minimal'});await audit('dev_delete_member','#'+b.id);return json({ok:true,message:'Member deleted.'})}}
  if(t==='person'){
   if(b.a==='create'){const cc=validCountry(b.country_code,detectPhoneCountry(b.phone,'ZM').code),lang=validLang(b.preferred_language,'en'),ph=parsePhone(b.phone,cc);if(!ph.ok)return bad(ph.error);
    await devSb(env,jwt,'people',{m:'POST',b:{branch_id:+b.branch_id,full_name:b.full_name,address:b.address||'',phone:ph.val||null,country_code:cc,preferred_language:lang,kind:b.kind||'visitor',notes:b.notes||'',leader_since:b.kind==='leader'?today():null},prefer:'return=minimal'});await audit('dev_create_person',b.full_name);return json({ok:true,message:'Person added.'})}
   if(b.a==='update'){const cc=validCountry(b.country_code,detectPhoneCountry(b.phone,'ZM').code),ph=parsePhone(b.phone,cc);if(!ph.ok)return bad(ph.error);
    const patch={branch_id:+b.branch_id,full_name:b.full_name,address:b.address||'',phone:ph.val||null,country_code:cc,kind:b.kind,notes:b.notes||'',leader_since:b.kind==='leader'?today():null,...(b.preferred_language?{preferred_language:validLang(b.preferred_language,'en')}:{})};
    await devSb(env,jwt,`people?id=eq.${+b.id}`,{m:'PATCH',b:patch,prefer:'return=minimal'});await audit('dev_update_person','#'+b.id);return json({ok:true,message:'Person updated.'})}
   if(b.a==='delete'){await devSb(env,jwt,`people?id=eq.${+b.id}`,{m:'DELETE',prefer:'return=minimal'});await audit('dev_delete_person','#'+b.id);return json({ok:true,message:'Person deleted.'})}}
  if(t==='dev'&&b.a==='toggle'){const d=(await devSb(env,jwt,`dev_accounts?id=eq.${+b.id}`))[0];if(!d||d.id===dev.id)return bad('Cannot update this account.');
   await devSb(env,jwt,`dev_accounts?id=eq.${d.id}`,{m:'PATCH',b:{active:!d.active},prefer:'return=minimal'});await audit('dev_toggle',d.username);return json({ok:true,message:'Updated.'})}}
 if(p==='/api/dev/impersonate'&&post){
  if(b.kind==='member'){const m=(await devSb(env,jwt,`members?id=eq.${+b.id||0}`))[0];if(!m)return bad('Member not found.',404);
   await audit('impersonate',`member:${m.phone}`);return json({ok:true,redirect:'/member/home',as:`Member: ${m.full_name}`},200,await mkCookie(env,m.id,'khm'))}
  if(b.kind==='staff'){const s=(await devSb(env,jwt,`staff?id=eq.${+b.id||0}&active=eq.true`))[0];if(!s)return bad('Staff account not found.',404);
   await audit('impersonate',`${s.role}:${s.username}`);const redir=s.role==='superadmin'?'/superadmin/home':s.role==='admin'?'/admin/home':'/secretary/home';
   return json({ok:true,redirect:redir,as:`${s.role}: ${s.full_name}`},200,await mkCookie(env,s.id,'khs'))}
  return bad('Invalid impersonation target.')}
 if(p==='/api/dev/settings'){
  if(!post){const [st,brs]=await Promise.all([devSb(env,jwt,'settings?order=key.asc'),devSb(env,jwt,'branches?select=*&order=is_main.desc,name.asc')]);
   return json({settings:st||[],branches:(brs||[]).map(x=>({...x,label:unitLabel(x)}))})}
  if(b.target==='setting'){const k=String(b.key||'').trim();
   if(b.a==='delete'){await devSb(env,jwt,`settings?key=eq.${encodeURIComponent(k)}`,{m:'DELETE',prefer:'return=minimal'});await audit('delete_setting',k);return json({ok:true,message:'Setting deleted.'})}
   const val=typeof b.value==='string'?JSON.parse(b.value):b.value;
   await devSb(env,jwt,'settings?on_conflict=key',{m:'POST',b:{key:k,value:val},prefer:'resolution=merge-duplicates,return=minimal'});await audit('save_setting',k);return json({ok:true,message:'Setting saved.'})}
  if(b.target==='branch'){
   if(b.a==='create'){const cc=String(b.country_code||'ZM').toUpperCase(),cur=String(b.currency_code||countryOf(cc).currency).toUpperCase(),dl=String(b.default_lang||'en').toLowerCase();
    await devSb(env,jwt,'branches',{m:'POST',b:{name:String(b.name||'').trim(),kind:b.kind||'fellowship',parent_id:b.parent_id?+b.parent_id:null,is_main:!!b.is_main,country_code:cc,currency_code:cur,default_lang:dl,momo_number:b.momo_number||null},prefer:'return=minimal'});await audit('create_unit',b.name);return json({ok:true,message:'Unit added.'})}
   if(b.a==='update'){const patch={name:String(b.name||'').trim(),kind:b.kind,parent_id:b.parent_id?+b.parent_id:null,momo_number:b.momo_number||null};
    if(b.country_code)patch.country_code=String(b.country_code).toUpperCase();
    if(b.currency_code)patch.currency_code=String(b.currency_code).toUpperCase();
    if(b.default_lang)patch.default_lang=String(b.default_lang).toLowerCase();
    await devSb(env,jwt,`branches?id=eq.${+b.id}`,{m:'PATCH',b:patch,prefer:'return=minimal'});await audit('update_unit',b.name);return json({ok:true,message:'Unit saved.'})}
   if(b.a==='delete'){await devSb(env,jwt,`branches?id=eq.${+b.id}`,{m:'DELETE',prefer:'return=minimal'});await audit('delete_unit','#'+b.id);return json({ok:true,message:'Unit deleted.'})}}}
 if(p==='/api/dev/data'){const ALLOWED=['offerings','pledges','pledge_payments','expenses','branch_budgets','announcements','approval_requests','events','programs','services','attendance','church_departments','department_members','department_rosters','department_roster_tasks','duty_assignments','dept_sms_dispatches','engagements','engagement_feedback','notifications','assets','asset_maintenance','online_transactions','system_backups','sms_log','audit_log','dev_audit'];
  const tbl=String(q.table||b.table||'offerings');if(!ALLOWED.includes(tbl))return bad('Unknown table.');
  if(!post)return json({table:tbl,tables:ALLOWED,rows:await devSb(env,jwt,`${tbl}?order=id.desc&limit=200`)});
  let row=b.row;
  if(b.a==='create'||b.a==='update'){
   if(typeof row==='string'){try{row=JSON.parse(row)}catch{return bad('Invalid JSON row.',400)}}
   if(!row||typeof row!=='object'||Array.isArray(row))return bad('Row must be a JSON object.',400);
  }
  if(b.a==='create'){await devSb(env,jwt,tbl,{m:'POST',b:row,prefer:'return=minimal'});await audit('data_create',tbl);return json({ok:true,message:'Row created.'})}
  const id=typeof b.id==='number'||(typeof b.id==='string'&&/^\d+$/.test(b.id.trim()))?Number(b.id):NaN;
  if((b.a==='update'||b.a==='delete')&&(!Number.isSafeInteger(id)||id<=0))return bad('Invalid row id.',400);
  if(b.a==='update'){await devSb(env,jwt,`${tbl}?id=eq.${id}`,{m:'PATCH',b:row,prefer:'return=minimal'});await audit('data_update',`${tbl}#${id}`);return json({ok:true,message:'Row updated.'})}
  if(b.a==='delete'){await devSb(env,jwt,`${tbl}?id=eq.${id}`,{m:'DELETE',prefer:'return=minimal'});await audit('data_delete',`${tbl}#${id}`);return json({ok:true,message:'Row deleted.'})}}
 return bad('Not found',404)}

export default{
 async fetch(req,env){
  const u=new URL(req.url);
  if(!u.pathname.startsWith('/api/'))return new Response('Not found',{status:404});
  if(!await geoOK(env,req))return json({error:'Access blocked',blocked:true},403);
  if(req.method==='POST'&&!sameOrigin(req))return bad('Bad origin',403);
  const cl=Number(req.headers.get('Content-Length'));
  if(Number.isFinite(cl)&&cl>6*1024*1024)return bad('Payload too large.',413);
  try{return await route(req,env,u.pathname.replace(/\/$/,''),Object.fromEntries(u.searchParams))}
  catch(e){console.error(e);return bad(e.public&&e.status&&e.status<500?e.message:'Something went wrong. Please try again, or contact the church office.',e.status||500)}},
 async scheduled(_e,env,ctx){ctx.waitUntil(Promise.all([rpc(env,'notify_run',{}).catch(()=>null),runScheduledDutySms(env)]))}};
