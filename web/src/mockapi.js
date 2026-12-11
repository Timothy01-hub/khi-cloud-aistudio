// In-browser DEMO backend with sample data. Same endpoints as the real Worker API. Used only by the preview build.
import {ALL_COUNTRIES,ALL_COUNTRY_MAP,COUNTRIES,CURRENCIES,LANGUAGES,DEFAULT_INTL,countryOf,currencyOf,sanitizeIntl,fmtMoney,convertAmount,toE164,validateE164,detectPhoneCountry,phoneMatches,phoneSearchVariants,intlPhone,validateMomoForCountry,formatOtpSms,formatReceiptSms,formatPledgeNote,computeDutySchedule,formatDutySms,formatEngagementNotice,formatDateDDMMYYYY,formatShortDayDate,SECRETARY_DELEGABLE,SECRETARY_DELEGABLE_KEYS,validateDelegatedPrivileges,effectiveSecretaryPrivileges,diffPrivileges,FUTURE_MODULES,ONLINE_PAYMENT_METHODS,computeOnlineGivingFees,ASSET_CATEGORIES,ASSET_CONDITIONS,ALL_VALID_ASSET_CONDITIONS,SENDER_ID_REGISTRY,validateAttachmentDataUrl,computeSha256Hex} from './intl.js';

const tz='Africa/Lusaka',ymd=d=>d.toLocaleDateString('en-CA',{timeZone:tz}),D0=()=>ymd(new Date());
const plus=n=>{const d=new Date();d.setDate(d.getDate()+n);return ymd(d)},mins=m=>new Date(Date.now()-m*6e4).toISOString();
let seq=100;const nid=()=>++seq;const PW='demo1234',S={m:null,s:null,d:null},failLog={},otps=new Map();
const LOCK_MS=15*60*1000,OTP_MS=10*60*1000;
const inZambia=(a,b)=>a>=-18.08&&a<=-8.22&&b>=21.99&&b<=33.71;
const validCountry=(cc,fb='ZM')=>{const c=String(cc||'').trim().toUpperCase();return ALL_COUNTRY_MAP[c]?c:fb};
const validLang=(l,fb='en')=>{const x=String(l||'').trim().toLowerCase();return LANGUAGES.some(a=>a.code===x)?x:fb};
const phoneN=(s,cc='ZM')=>{
 const raw=String(s||'').trim();
 if(!raw)return'';
 return toE164(raw,cc)||raw.replace(/\s+/g,'');
};
const DEPTS=['Ushering','Intercessory','Media','Protocol','Hospitality','Praise Team','Evangelism','Sanctuary Keeping','Child Ministries'];
const E=(m,s=400)=>Object.assign(new Error(m),{status:s});
const maskEmail=e=>{const s=String(e||'').trim();const i=s.indexOf('@');if(i<2)return s?s[0]+'***'+(i>=0?s.slice(i):''):'church email';return s[0]+'***'+s.slice(i-1)};
const parseEmail=e=>{const s=String(e||'').trim();if(!s)return'';if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))throw E('Enter a valid email address or leave it blank.');return s};
const smsPhone=(s,cc='ZM')=>toE164(s,cc);
const maskPhone=p=>{const n=smsPhone(p)||String(p||'').trim();if(n.length<8)return n||'phone';return n.slice(0,6)+'***'+n.slice(-3)};
const parsePhone=(p,cc='ZM')=>{
 const s=String(p||'').trim();
 if(!s)return'';
 const chk=validateE164(s,cc);
 if(!chk.ok)throw E(chk.error);
 return chk.e164;
};
const genOtp=()=>String(100000+Math.floor(Math.random()*900000));
const isLocked=ident=>{const r=failLog[ident];if(!r)return false;const now=Date.now();if(r.lockedUntil>now)return true;r.ts=(r.ts||[]).filter(t=>now-t<LOCK_MS);if(r.lockedUntil&&r.lockedUntil<=now&&r.ts.length<5){delete failLog[ident];return false}return r.ts.length>=5};
const recordFail=ident=>{const now=Date.now(),r=failLog[ident]||{ts:[],lockedUntil:0};r.ts=r.ts.filter(t=>now-t<LOCK_MS);r.ts.push(now);if(r.ts.length>=5)r.lockedUntil=now+LOCK_MS;failLog[ident]=r};
const clearFail=ident=>{
 delete failLog[ident];
 const norm=toE164(ident,'ZM');if(norm)delete failLog[norm];
 for(const k of Object.keys(failLog)){if(!k.startsWith('s:')&&!k.startsWith('d:')&&phoneMatches(k,ident))delete failLog[k]}
};
const lockedIdents=()=>Object.keys(failLog).filter(isLocked);

const CATALOG=[
 {key:'app.member',label:'Member app',kind:'app',default_enabled:true,note:null},
 {key:'app.secretary',label:'Secretary app',kind:'app',default_enabled:true,note:null},
 {key:'app.admin',label:'Admin app',kind:'app',default_enabled:true,note:null},
 {key:'app.superadmin',label:'Super Admin app',kind:'app',default_enabled:true,note:null},
 {key:'member.menu.events',label:'Member menu: Events',kind:'menu',default_enabled:true,note:null},
 {key:'member.menu.pledges',label:'Member menu: Pledges',kind:'menu',default_enabled:true,note:null},
 {key:'member.menu.alerts',label:'Member menu: Alerts',kind:'menu',default_enabled:true,note:null},
 {key:'member.menu.account',label:'Member menu: Account',kind:'menu',default_enabled:true,note:null},
 {key:'member.menu.about',label:'Member menu: About us',kind:'menu',default_enabled:true,note:null},
 {key:'secretary.menu.attendance',label:'Secretary menu: Attendance',kind:'menu',default_enabled:true,note:null},
 {key:'secretary.menu.reports',label:'Secretary menu: Reports',kind:'menu',default_enabled:true,note:null},
 {key:'admin.menu.accounts',label:'Admin menu: Accounts',kind:'menu',default_enabled:true,note:null},
 {key:'admin.menu.members',label:'Admin menu: Members',kind:'menu',default_enabled:true,note:null},
 {key:'admin.menu.events',label:'Admin menu: Events',kind:'menu',default_enabled:true,note:null},
 {key:'admin.menu.programs',label:'Admin menu: Programs',kind:'menu',default_enabled:true,note:null},
 {key:'admin.menu.attendance',label:'Admin menu: Attendance',kind:'menu',default_enabled:true,note:null},
 {key:'admin.menu.reports',label:'Admin menu: Reports',kind:'menu',default_enabled:true,note:null},
 {key:'admin.menu.assets',label:'Admin menu: Assets',kind:'menu',default_enabled:true,note:null},
 {key:'admin.menu.audit',label:'Admin menu: Audit log',kind:'menu',default_enabled:true,note:null},
 {key:'feature.self_checkin',label:'Member self check-in',kind:'feature',default_enabled:true,note:null},
 {key:'feature.departments',label:'Department choice at registration',kind:'feature',default_enabled:true,note:null},
 {key:'feature.receipts',label:'Receipts & yearly giving statements',kind:'feature',default_enabled:true,note:null},
 {key:'feature.expenses',label:'Expenses & income/balance reports',kind:'feature',default_enabled:true,note:null},
 {key:'feature.two_step_approval',label:'Two-step approval for void/edit above threshold',kind:'feature',default_enabled:true,note:null},
 {key:'feature.login_otp',label:'6-digit email verification code for Admin/Super Admin/Developer login',kind:'feature',default_enabled:true,note:null},
 {key:'feature.announcements',label:'Announcements for Members & Secretaries',kind:'feature',default_enabled:true,note:null},
 {key:'feature.budgets',label:'Branch yearly budgets & variance tracking',kind:'feature',default_enabled:true,note:null},
 {key:'feature.exports',label:'Excel & PDF report exports',kind:'feature',default_enabled:true,note:null},
 {key:'feature.dept_sms',label:'Department Duty SMS Reminders (Every 2 Days + 30m Prior)',kind:'feature',default_enabled:true,note:null},
 {key:'feature.engagement_banns',label:'Engagement Banns & Member Objection Box',kind:'feature',default_enabled:true,note:null},
 {key:'feature.sms',label:'SMS notifications',kind:'feature',default_enabled:false,note:null},
 {key:'stub.mobile_money',label:'Mobile-money payments',kind:'stub',default_enabled:false,note:'Online Giving Gateway (Flutterwave)'},
 {key:'stub.assets',label:'Church Asset & Equipment Management',kind:'stub',default_enabled:false,note:'Gated Asset Register & Maintenance'},
 {key:'stub.backups_export',label:'Backups and data export',kind:'stub',default_enabled:false,note:'Automated Cloud Backups & Snapshots'},
 {key:'stub.sms_sender_id',label:'Custom "KHI" Branded SMS Sender ID',kind:'stub',default_enabled:false,note:'Branded Sender ID & Dispatch Monitor'},
 {key:'stub.multi_language',label:'Multi-language',kind:'stub',default_enabled:false,note:'Not built yet'},
 {key:'stub.audit_log_advanced',label:'Audit log (advanced)',kind:'stub',default_enabled:false,note:'Not built yet'},
 {key:'stub.api_keys',label:'API keys',kind:'stub',default_enabled:false,note:'Not built yet'},
 {key:'stub.payments_reports',label:'Payments reports',kind:'stub',default_enabled:false,note:'Not built yet'}
];

const receiptCounters={};
const db={
 branches:[
  {id:1,name:'CITY CENTER',kind:'center',parent_id:null,is_main:true,country_code:'ZM',currency_code:'ZMW',default_lang:'en',momo_number:'+260971000001',code:'KCC',lat:-15.4167,lng:28.2833},
  {id:2,name:'NIPA-MAIN CAMPUS FELLOWSHIP',kind:'fellowship',parent_id:1,is_main:false,country_code:'ZM',currency_code:'ZMW',default_lang:'en',momo_number:null,code:'NMC',lat:-15.4148,lng:28.2886},
  {id:3,name:'NIPA- BURMA CAMPUS FELLOWSHIP',kind:'fellowship',parent_id:1,is_main:false,country_code:'ZM',currency_code:'ZMW',default_lang:'en',momo_number:null,code:'NBC',lat:-15.4265,lng:28.2994}
 ],
 staff:[{id:1,role:'admin',branch_id:1,privileges:['accounts','members','events','programs','attendance','reports','void','audit','assets','expenses','announcements','budgets','departments','engagements','fellowships'],username:'admin',full_name:'CITY CENTER Admin',email:'admin@khi.local',phone:'',country_code:'ZM',preferred_language:'en',active:true},{id:5,role:'superadmin',branch_id:null,slot:null,privileges:[],username:'super',full_name:'Apostle Felix Mwamba',email:'super@khi.local',phone:'',country_code:'ZM',preferred_language:'en',active:true},{id:6,role:'admin',branch_id:2,privileges:['events','attendance','reports'],username:'nipaadmin',full_name:'Nipa Admin',email:'nipa@khi.local',phone:'',country_code:'ZM',preferred_language:'en',active:true},{id:2,role:'secretary',branch_id:1,slot:'main',username:'sec1',full_name:'Mary Banda',email:'',phone:'',country_code:'ZM',preferred_language:'en',active:true,privileges:['events','departments'],delegated_by:1,delegated_by_name:'CITY CENTER Admin',delegated_at:mins(120)},{id:3,role:'secretary',branch_id:1,slot:'assistant',username:'sec2',full_name:'Joe Zulu',email:'',phone:'',country_code:'ZM',preferred_language:'en',active:true,privileges:[],delegated_by:null,delegated_by_name:null,delegated_at:null},{id:4,role:'secretary',branch_id:2,slot:'main',username:'nipa1',full_name:'Ruth Mumba',email:'',phone:'',country_code:'ZM',preferred_language:'en',active:true,privileges:[],delegated_by:null,delegated_by_name:null,delegated_at:null}],
 dev_accounts:[{id:1,username:'timothy',full_name:'Timothy',email:'timothy@khi.local',phone:'',active:true}],
 dev_audit:[],
 sms_log:[],
 feature_flags:[],
 extra_settings:{},
 intl:{...DEFAULT_INTL},
 dept_sms_settings:{enabled:true,dispatchTime:'09:00'},
 members:[
  {id:1,branch_id:1,full_name:'Grace Phiri',phone:'+260971234567',email:'grace.phiri@khi.local',country_code:'ZM',preferred_language:'en',must_change:false},
  {id:2,branch_id:1,full_name:'Peter Mwansa',phone:'+260961234567',email:'peter.mwansa@khi.local',country_code:'ZM',preferred_language:'en',must_change:false},
  {id:3,branch_id:2,full_name:'Mary Tembo',phone:'+260951234567',email:'mary.tembo@khi.local',country_code:'ZM',preferred_language:'en',must_change:false},
  {id:5,branch_id:1,full_name:'Jean-Luc Kabongo',phone:'+243812345678',email:'jeanluc.kabongo@khi.local',country_code:'CD',preferred_language:'fr',must_change:false},
  {id:6,branch_id:1,full_name:'Beatriz Sitoe',phone:'+258842345678',email:'beatriz.sitoe@khi.local',country_code:'MZ',preferred_language:'pt',must_change:false},
  {id:7,branch_id:1,full_name:'Sarah Banda',phone:'+260979111222',email:'sarah.banda@khi.local',country_code:'ZM',preferred_language:'en',must_change:false},
  {id:8,branch_id:2,full_name:'Samuel Phiri',phone:'+260978222333',email:'samuel.phiri@khi.local',country_code:'ZM',preferred_language:'en',must_change:false},
  {id:9,branch_id:2,full_name:'Victor Banda',phone:'+260978333444',email:'victor.banda@khi.local',country_code:'ZM',preferred_language:'en',must_change:false}
 ],
 people:[
  {id:1,branch_id:1,full_name:'Grace Phiri',address:'Plot 12, Kabulonga',phone:'+260971234567',email:'grace.phiri@khi.local',kind:'member',member_id:1,country_code:'ZM',preferred_language:'en',notes:''},
  {id:2,branch_id:1,full_name:'Peter Mwansa',address:'House 4, Roma',phone:'+260961234567',email:'peter.mwansa@khi.local',kind:'member',member_id:2,country_code:'ZM',preferred_language:'en',notes:''},
  {id:3,branch_id:2,full_name:'Mary Tembo',address:'NIPA Main Campus, Lusaka',phone:'+260951234567',email:'mary.tembo@khi.local',kind:'member',member_id:3,country_code:'ZM',preferred_language:'en',notes:''},
  {id:4,branch_id:1,full_name:'John Banda',address:'Chilenje, Lusaka',phone:null,email:'john.banda@khi.local',kind:'visitor',member_id:null,country_code:'ZM',preferred_language:'en',notes:''},
  {id:5,branch_id:1,full_name:'Ruth Chanda',address:'Woodlands, Lusaka',phone:'+260977000111',email:'ruth.chanda@khi.local',kind:'visitor',member_id:null,country_code:'ZM',preferred_language:'en',notes:''},
  {id:7,branch_id:1,full_name:'Jean-Luc Kabongo',address:'Gombe, Kinshasa',phone:'+243812345678',email:'jeanluc.kabongo@khi.local',kind:'member',member_id:5,country_code:'CD',preferred_language:'fr',notes:''},
  {id:8,branch_id:1,full_name:'Beatriz Sitoe',address:'Polana, Maputo',phone:'+258842345678',email:'beatriz.sitoe@khi.local',kind:'member',member_id:6,country_code:'MZ',preferred_language:'pt',notes:''},
  {id:9,branch_id:2,full_name:'Samuel Phiri',address:'NIPA Main Campus, Lusaka',phone:'+260978222333',email:'samuel.phiri@khi.local',kind:'member',member_id:8,country_code:'ZM',preferred_language:'en',notes:''},
  {id:10,branch_id:2,full_name:'Victor Banda',address:'Olympia, Lusaka',phone:'+260978333444',email:'victor.banda@khi.local',kind:'member',member_id:9,country_code:'ZM',preferred_language:'en',notes:''},
  {id:11,branch_id:1,full_name:'Sarah Banda',address:'Kamwala, Lusaka',phone:'+260979111222',email:'sarah.banda@khi.local',kind:'member',member_id:7,country_code:'ZM',preferred_language:'en',notes:''}
 ],
 programs:[
  {id:1,branch_id:null,title:'Church Building Project',description:'Help us complete the new auditorium roof.',start_date:plus(5),start_time:'10:00',deadline:plus(60),location:'CITY CENTER, Lusaka',banner:null,lat:-15.4167,lng:28.2833,active:true},
  {id:2,branch_id:1,title:'Youth Camp 2026',description:'Annual youth camp for ages 13-25.',start_date:plus(14),start_time:'08:00',deadline:plus(30),location:'CITY CENTER Grounds, Lusaka',banner:null,lat:-15.4167,lng:28.2833,active:true},
  {id:3,branch_id:2,title:'NIPA Main Campus Sound & Tent Drive',description:'Campus audio & fellowship tent expansion for NIPA Main students.',start_date:plus(10),start_time:'09:00',deadline:plus(45),location:'NIPA Main Campus, Dunelm Rd, Lusaka',banner:null,lat:-15.4148,lng:28.2886,active:true},
  {id:4,branch_id:3,title:'NIPA Burma Campus Fellowship Expansion Fund',description:'Fellowship equipment and hall outreach fund for Burma Road campus.',start_date:plus(12),start_time:'09:00',deadline:plus(50),location:'NIPA Burma Road Campus, Lusaka',banner:null,lat:-15.4265,lng:28.2994,active:true}
 ],
 pledges:[{id:1,member_id:1,program_id:1,amount:500},{id:2,member_id:2,program_id:1,amount:1000},{id:3,member_id:3,program_id:1,amount:300}],
 payments:[],
 offerings:[],
 expenses:[],
 branch_budgets:[],
 announcements:[{id:1,branch_id:null,title:'Annual Prayer & Fasting Week',body:'Join daily prayer at 18:00 across all branches.',expires_at:null,created_by:'superadmin:super',created_at:mins(60),updated_at:mins(60)}],
 approvals:[],
 threshold:500,
 events:[
  {id:1,branch_id:null,title:'Sunday Revival Service',event_date:plus(4),event_time:'09:00',location:'CITY CENTER, Lusaka',description:'Come expecting a move of God.',banner:null,lat:-15.4167,lng:28.2833},
  {id:2,branch_id:1,title:'Prayer Night',event_date:D0(),event_time:'18:00',location:'CITY CENTER Main hall',description:'All welcome.',banner:null,lat:-15.4167,lng:28.2833},
  {id:3,branch_id:1,title:'Annual Prayer & Fasting Week',event_date:plus(1),event_time:'18:00',location:'CITY CENTER Auditorium',description:'Evening corporate prayer & fasting session.',banner:null,lat:-15.4167,lng:28.2833},
  {id:4,branch_id:2,title:'NIPA Main Campus Fellowship Midweek Worship',event_date:plus(2),event_time:'17:30',location:'NIPA Main Campus, Dunelm Rd / Great East Rd, Lusaka',description:'Campus midweek worship & Word service for students and fellowship members.',banner:null,lat:-15.4148,lng:28.2886},
  {id:5,branch_id:3,title:'NIPA Burma Campus Prayer & Word Service',event_date:plus(3),event_time:'17:30',location:'NIPA Burma Road Campus, Lusaka',description:'Evening intercession, worship & teaching at NIPA Burma Campus.',banner:null,lat:-15.4265,lng:28.2994}
 ],
 services:[{id:1,branch_id:1,service_date:D0(),service_time:'09:00',service_type:'Sunday Service',is_open:true},{id:2,branch_id:1,service_date:plus(3),service_time:'09:00',service_type:'Sunday Service',is_open:true},{id:3,branch_id:2,service_date:plus(3),service_time:'09:00',service_type:'Sunday Service',is_open:true},{id:4,branch_id:3,service_date:plus(3),service_time:'09:00',service_type:'Sunday Service',is_open:true}],
 attendance:[{service_id:1,person_id:2,via:'secretary'}],
 departments:[
  {id:1,branch_id:1,name:'Protocol & Ushering',head_person_id:5,assistant_person_id:2,member_ids:[2,4,5],standard_duties:'Welcome guests, seat congregation, collect offerings, and assist Apostle Felix Mwamba.',sms_status:'active',created_by:'system'},
  {id:2,branch_id:1,name:'Media & Sound',head_person_id:2,assistant_person_id:5,member_ids:[2,5],standard_duties:'Sound check, microphones, livestream setup, and recording.',sms_status:'active',created_by:'system'},
  {id:3,branch_id:1,name:'Praise & Worship',head_person_id:7,assistant_person_id:8,member_ids:[7,8],standard_duties:'Vocal warm-up, instrument tuning, and leading praise & worship.',sms_status:'active',created_by:'system'},
  {id:4,branch_id:1,name:'Intercessory & Prayer',head_person_id:5,assistant_person_id:7,member_ids:[5,7],standard_duties:'Pre-service prayer altar coverage and spiritual intercession.',sms_status:'active',created_by:'system'},
  {id:5,branch_id:1,name:'Finance & Treasury',head_person_id:2,assistant_person_id:8,member_ids:[2,8],standard_duties:'Count offerings, verify mobile money sheets, and prepare treasury envelopes.',sms_status:'active',created_by:'system'},
  {id:6,branch_id:1,name:'Hospitality & Welfare',head_person_id:5,assistant_person_id:4,member_ids:[5,4],standard_duties:'Prepare communion elements, guest refreshments, and welfare follow-up.',sms_status:'active',created_by:'system'},
  {id:7,branch_id:1,name:'Child Ministries',head_person_id:1,assistant_person_id:2,member_ids:[1,2,3,5,11],standard_duties:"Sunday School teaching, children's check-in & safety, age-group classes (Toddlers, Juniors, Pre-Teens), and child welfare during services and events.",sms_status:'active',created_by:'system'},
  {id:8,branch_id:2,name:'Protocol & Ushering',head_person_id:null,assistant_person_id:null,member_ids:[],standard_duties:'Welcome NIPA students & visitors, seat congregation, collect offerings, and coordinate fellowship order.',sms_status:'active',created_by:'system'},
  {id:9,branch_id:2,name:'Child Ministries',head_person_id:9,assistant_person_id:10,member_ids:[3,9,10],standard_duties:"Fellowship Sunday School teaching, children's check-in & safety, and age-group care during services.",sms_status:'active',created_by:'system'}
 ],
 duty_assignments:[
  {id:1,department_id:1,target_type:'event',target_id:1,custom_duties:'Welcome VIP guests, seat congregation, and coordinate offering baskets.',sms_enabled:true,last_two_day_sent_at:null,two_day_count:0,urgent_30m_sent:false,urgent_30m_sent_at:null,created_by:'superadmin:super'},
  {id:2,department_id:2,target_type:'event',target_id:1,custom_duties:'Arrive 1 hour early for Apostle\'s wireless mic test and podium setup.',sms_enabled:true,last_two_day_sent_at:null,two_day_count:0,urgent_30m_sent:false,urgent_30m_sent_at:null,created_by:'superadmin:super'},
  {id:3,department_id:3,target_type:'event',target_id:1,custom_duties:'Sound check at 07:45 and lead opening revival worship.',sms_enabled:true,last_two_day_sent_at:null,two_day_count:0,urgent_30m_sent:false,urgent_30m_sent_at:null,created_by:'superadmin:super'},
  {id:4,department_id:1,target_type:'event',target_id:3,custom_duties:'Prepare prayer hall doors and ushering team by 17:15.',sms_enabled:true,last_two_day_sent_at:null,two_day_count:0,urgent_30m_sent:false,urgent_30m_sent_at:null,created_by:'superadmin:super'},
  {id:5,department_id:2,target_type:'event',target_id:3,custom_duties:'Setup altar microphones and livestream feed by 17:15.',sms_enabled:true,last_two_day_sent_at:null,two_day_count:0,urgent_30m_sent:false,urgent_30m_sent_at:null,created_by:'superadmin:super'},
  {id:6,department_id:3,target_type:'event',target_id:3,custom_duties:'Lead soaking prayer & worship session from 17:45.',sms_enabled:true,last_two_day_sent_at:null,two_day_count:0,urgent_30m_sent:false,urgent_30m_sent_at:null,created_by:'superadmin:super'},
  {id:7,department_id:7,target_type:'event',target_id:1,custom_duties:'Sunday School age-group classes, parent security check-in tags, and child safety.',sms_enabled:true,last_two_day_sent_at:null,two_day_count:0,urgent_30m_sent:false,urgent_30m_sent_at:null,created_by:'superadmin:super'}
 ],
 rosters:[
  {id:1,department_id:7,branch_id:1,duty_date:plus(4),day_label:'Sunday Revival Service',target_type:'event',target_id:1,start_time:'08:30',lead_person_id:1,assigned_by:'Grace Phiri (Department Head)',notes:'Full age-group classes & parent check-in tags.',tasks:[
   {id:1,person_id:1,task_title:'Check-in Desk & Parent Security Tags',reporting_time:'08:00'},
   {id:2,person_id:3,task_title:'Juniors Class (Ages 6–9) Bible Lesson',reporting_time:'08:30'},
   {id:3,person_id:5,task_title:'Toddlers Care & Snacks',reporting_time:'08:15'}
  ]},
  {id:2,department_id:7,branch_id:1,duty_date:plus(1),day_label:'Annual Prayer & Fasting Week',target_type:'event',target_id:3,start_time:'17:30',lead_person_id:5,assigned_by:'Grace Phiri (Department Head)',notes:'Evening children prayer watch.',tasks:[
   {id:4,person_id:5,task_title:"Children's Prayer Supervision",reporting_time:'17:15'},
   {id:5,person_id:11,task_title:'Check-in & Safe Sign-out',reporting_time:'17:15'}
  ]},
  {id:3,department_id:1,branch_id:1,duty_date:plus(4),day_label:'Sunday Revival Service',target_type:'event',target_id:1,start_time:'09:00',lead_person_id:5,notes:'VIP & main sanctuary protocol.',tasks:[
   {id:6,person_id:5,task_title:'VIP Entrance & Apostle Escort',reporting_time:'08:00'},
   {id:7,person_id:4,task_title:'Main Sanctuary Ushering & Offering Baskets',reporting_time:'08:15'}
  ]},
  {id:4,department_id:1,branch_id:1,duty_date:plus(1),day_label:'Annual Prayer & Fasting Week',target_type:'event',target_id:3,start_time:'18:00',lead_person_id:5,notes:'Evening prayer hall doors.',tasks:[
   {id:8,person_id:5,task_title:'Sanctuary Doors & Altar Protocol',reporting_time:'17:15'},
   {id:9,person_id:4,task_title:'Evening Prayer Seating & Greeting',reporting_time:'17:15'}
  ]},
  {id:5,department_id:2,branch_id:1,duty_date:plus(4),day_label:'Sunday Revival Service',target_type:'event',target_id:1,start_time:'09:00',lead_person_id:2,notes:'Sunday broadcast & audio.',tasks:[
   {id:10,person_id:2,task_title:'FOH Sound Console & Wireless Mics',reporting_time:'07:45'},
   {id:11,person_id:5,task_title:'Livestream Cameras & Projection Slides',reporting_time:'08:00'}
  ]},
  {id:6,department_id:2,branch_id:1,duty_date:plus(1),day_label:'Annual Prayer & Fasting Week',target_type:'event',target_id:3,start_time:'18:00',lead_person_id:2,notes:'Evening audio & livestream.',tasks:[
   {id:12,person_id:2,task_title:'Altar Microphones & Recording',reporting_time:'17:15'},
   {id:13,person_id:5,task_title:'Livestream Feed & Lyrics',reporting_time:'17:15'}
  ]},
  {id:7,department_id:3,branch_id:1,duty_date:plus(4),day_label:'Sunday Revival Service',target_type:'event',target_id:1,start_time:'09:00',lead_person_id:7,assigned_by:'Jean-Luc Kabongo (Department Head)',notes:'Revival praise & altar worship.',tasks:[
   {id:14,person_id:7,task_title:'Lead Praise & Worship Vocals',reporting_time:'07:45'},
   {id:15,person_id:8,task_title:'Keyboard & Choir Harmony',reporting_time:'08:00'}
  ]},
  {id:8,department_id:3,branch_id:1,duty_date:plus(1),day_label:'Annual Prayer & Fasting Week',target_type:'event',target_id:3,start_time:'18:00',lead_person_id:8,assigned_by:'Jean-Luc Kabongo (Department Head)',notes:'Soaking worship session.',tasks:[
   {id:16,person_id:8,task_title:'Soaking Prayer & Worship Lead',reporting_time:'17:30'},
   {id:17,person_id:7,task_title:'Acoustic & Harmony Lead',reporting_time:'17:30'}
  ]},
  {id:9,department_id:4,branch_id:1,duty_date:D0(),day_label:'Prayer Night',target_type:'event',target_id:2,start_time:'18:00',lead_person_id:5,notes:'Altar intercession before Prayer Night.',tasks:[
   {id:18,person_id:5,task_title:'Pre-Service Altar Watch',reporting_time:'17:15'},
   {id:19,person_id:7,task_title:'Pastoral & Branch Intercession',reporting_time:'17:30'}
  ]},
  {id:10,department_id:4,branch_id:1,duty_date:plus(4),day_label:'Sunday Revival Service',target_type:'event',target_id:1,start_time:'09:00',lead_person_id:7,notes:'Sunday morning prayer cover.',tasks:[
   {id:20,person_id:7,task_title:'Morning Intercession Lead',reporting_time:'07:30'},
   {id:21,person_id:5,task_title:'Altar Ministry Support',reporting_time:'08:15'}
  ]},
  {id:11,department_id:5,branch_id:1,duty_date:plus(4),day_label:'Sunday Revival Service',target_type:'event',target_id:1,start_time:'09:00',lead_person_id:2,notes:'Offering count & reconciliation.',tasks:[
   {id:22,person_id:2,task_title:'Main Offering Count & MoMo Reconciliation',reporting_time:'11:00'}
  ]},
  {id:12,department_id:5,branch_id:1,duty_date:D0(),day_label:'Midweek Treasury Audit',target_type:'custom',target_id:null,start_time:'17:30',lead_person_id:2,notes:'Verify pledge receipts & envelopes.',tasks:[
   {id:23,person_id:2,task_title:'Verify Pledge Envelopes & Bank Deposit Slip',reporting_time:'17:30'}
  ]},
  {id:13,department_id:6,branch_id:1,duty_date:plus(4),day_label:'Sunday Revival Service',target_type:'event',target_id:1,start_time:'09:00',lead_person_id:5,notes:'Guest lounge & communion.',tasks:[
   {id:24,person_id:5,task_title:'Communion Elements & Guest Lounge Setup',reporting_time:'08:00'},
   {id:25,person_id:4,task_title:'First-Time Visitor Welcome Refreshments',reporting_time:'08:30'}
  ]},
  {id:14,department_id:6,branch_id:1,duty_date:plus(1),day_label:'Annual Prayer & Fasting Week',target_type:'event',target_id:3,start_time:'18:00',lead_person_id:5,notes:'Water & welfare station.',tasks:[
   {id:26,person_id:5,task_title:'Pastoral Water & Prayer Care Station',reporting_time:'17:30'}
  ]},
  {id:17,department_id:9,branch_id:2,duty_date:plus(4),day_label:'Sunday Revival Service',target_type:'event',target_id:1,start_time:'09:00',lead_person_id:9,assigned_by:'Samuel Phiri (Department Head)',notes:'NIPA children corner.',tasks:[
   {id:29,person_id:3,task_title:'NIPA Children Safety & Lesson',reporting_time:'08:30'},
   {id:33,person_id:9,task_title:'Parent Check-in Oversight',reporting_time:'08:15'}
  ]},
  {id:18,department_id:9,branch_id:2,duty_date:plus(7),day_label:'Next Sunday NIPA Kids Class',target_type:'custom',target_id:null,start_time:'09:00',lead_person_id:10,assigned_by:'Samuel Phiri (Department Head)',notes:'Children Bible lesson.',tasks:[
   {id:30,person_id:3,task_title:'NIPA Sunday School Check-in',reporting_time:'08:30'},
   {id:34,person_id:10,task_title:'Kids Worship & Age-Group Supervision',reporting_time:'08:15'}
  ]}
 ],
 dept_dispatches:[],
 engagements:[
  {id:1,branch_id:1,groom_person_id:2,groom_name:'Br. Peter Mwansa',bride_person_id:1,bride_name:'Sr. Grace Phiri',announcement_date:D0(),banns_days:21,notice_text:formatEngagementNotice({lang:'en',groomName:'Br. Peter Mwansa',brideName:'Sr. Grace Phiri',branchName:'CITY CENTER',bannsDays:21}),status:'active',created_by:'superadmin:super',created_at:mins(45)}
 ],
 engagement_feedback:[
  {id:1,engagement_id:1,branch_id:1,submitted_by_person_id:3,submitted_by_member_id:3,submitted_by_name:'Mary Tembo',submitted_by_phone:'+260951234567',is_confidential:true,message:'Pastoral inquiry: Please confirm completion of pre-marital counseling sessions prior to the wedding date.',status:'new',reviewed_by:null,reviewed_at:null,created_at:mins(20)}
 ],
 notifications:[{id:1,member_id:1,message:'Payment of K 200.00 received for Church Building Project. Balance remaining: K 300.00',is_read:false,created_at:mins(90)}],
 audit:[{id:1,actor:'secretary:sec1',action:'record_physical',detail:'K 850.00 Offering',ip:'demo',created_at:mins(300)},{id:2,actor:'admin:admin',action:'login',detail:'',ip:'demo',created_at:mins(400)}],pw:{},features:{assets:false},profile:{vision:'To reach all nations for Christ',mission:"Raising true Christians who will impact nations with God's kingdom.",founded:2015,email:'kingdomheralds.info@gmail.com'},
 assets:[
  {id:1,branch_id:1,asset_tag:'KHI-AST-001',name:'Behringer X32 Digital Sound Desk',category:'Audio & Media',quantity:1,value:45000,condition:'Excellent',acquired_on:'2024-03-15',custodian_department_id:2,custodian_person_id:2,photo_url:null,notes:'Main Sanctuary FOH console with wireless rack.',created_by:'admin'},
  {id:2,branch_id:1,asset_tag:'KHI-AST-002',name:'Toyota HiAce Church Minibus (16-Seater)',category:'Vehicles & Transport',quantity:1,value:285000,condition:'Good',acquired_on:'2023-08-10',custodian_department_id:1,custodian_person_id:1,photo_url:null,notes:'Outreach & fellowship shuttle bus.',created_by:'admin'},
  {id:3,branch_id:2,asset_tag:'KHI-AST-003',name:'Portable PA Speaker & Kids Projector Kit',category:'Audio & Media',quantity:2,value:14500,condition:'Good',acquired_on:'2025-01-20',custodian_department_id:9,custodian_person_id:3,photo_url:null,notes:'Used for NIPA-MAIN CAMPUS FELLOWSHIP & Child Ministries classes.',created_by:'nipaadmin'}
 ],
 asset_maintenance:[],
 online_transactions:[],
 system_backups:[],
 backup_config:{frequency:'Daily at 02:00 CAT',retention_days:30,encrypted:true},
 sms_sender_config:{sender_id:'KHI'}
};

// Seed 100 members in NIPA-MAIN CAMPUS FELLOWSHIP (id:2) and 100 in NIPA- BURMA CAMPUS FELLOWSHIP (id:3):
// 60 distributed across 7 ministry departments + 40 mere/general members per campus.
{
 const ZM_FIRST=['Chanda','Mutale','Bwalya','Mulenga','Kabwe','Mwape','Chileshe','Mwansa','Chisomo','Kondwani','Thandiwe','Dalitso','Mapalo','Luyando','Chilufya','Kangwa','Bupe','Mwila','Chipo','Natasha','Tasha','kelvin','Kelvin','Brian','Joseph','Martha','Esther','Daniel','Emmanuel','Ruth','Sarah','Miriam','David','Caleb','Joshua','Faith','Mercy','Patience','Charity','Hope'];
 const ZM_FIRST_CLEAN=['Chanda','Mutale','Bwalya','Mulenga','Kabwe','Mwape','Chileshe','Mwansa','Chisomo','Kondwani','Thandiwe','Dalitso','Mapalo','Luyando','Chilufya','Kangwa','Bupe','Mwila','Chipo','Natasha','Kelvin','Brian','Joseph','Martha','Esther','Daniel','Emmanuel','Rebecca','Lombe','Musonda','David','Caleb','Joshua','Faith','Mercy','Patience','Charity','Hope','Mumba','Mweemba'];
 const ZM_LAST=['Phiri','Banda','Tembo','Mwamba','Zulu','Mumba','Sakala','Lungu','Chibwe','Kunda','Mwanza','Sichone','Ngoma','Kaluba','Sinkala','Mushota','Chomba','Katongo','Chilombo','Simukonda','Chisha','Kapata','Mulwanda','Nkonde','Mambwe','Mbewe','Nyirenda','Chulu','Nsofwa','Kasonde'];
 const NIPA_DEPT_SPECS=[
  {name:'Protocol & Ushering',duties:'Welcome NIPA students & visitors, seat congregation, collect offerings, and coordinate fellowship order.'},
  {name:'Media & Sound',duties:'Sound check, campus PA audio, projection slides, microphones, and livestream coverage.'},
  {name:'Praise & Worship',duties:'Vocal warm-up, keyboard & acoustic worship setup, and leading campus praise & worship.'},
  {name:'Intercessory & Prayer',duties:'Pre-service prayer altar watch, student intercession, and campus spiritual cover.'},
  {name:'Finance & Treasury',duties:'Count campus offerings, reconcile mobile money sheets, and submit branch treasury slips.'},
  {name:'Hospitality & Welfare',duties:'Welcome new students, fellowship refreshments, and campus welfare support.'},
  {name:'Child Ministries',duties:'Fellowship Sunday School teaching, parent check-in safety tags, and age-group Bible care.'}
 ];
 const counts7=[9,9,9,9,8,8,8]; // sums to 60 department members per campus
 let mSeq=10,pSeq=12,dSeq=10,rSeq=19,tSeq=35,daSeq=8;
 const nextMemId=()=>++mSeq,nextPerId=()=>++pSeq,nextDeptId=()=>++dSeq,nextRosId=()=>++rSeq,nextTaskId=()=>++tSeq,nextAssignId=()=>++daSeq;
 const usedNames=new Set(db.members.map(m=>m.full_name.toLowerCase()));
 let nameIdx=0;
 const pickName=prefix=>{
  for(let k=0;k<1200;k++){
   const i=nameIdx++;
   const fn=ZM_FIRST_CLEAN[i%ZM_FIRST_CLEAN.length];
   const ln=ZM_LAST[(Math.floor(i/ZM_FIRST_CLEAN.length)*7+(prefix==='main'?3:11)+k)%ZM_LAST.length];
   const full=`${fn} ${ln}`;
   if(!usedNames.has(full.toLowerCase())){usedNames.add(full.toLowerCase());return full}
  }
  return `${ZM_FIRST_CLEAN[nameIdx%ZM_FIRST_CLEAN.length]} ${ZM_LAST[(nameIdx++)%ZM_LAST.length]} ${prefix==='main'?'M':'B'}${nameIdx}`;
 };
 const mkNipaPerson=(branchId,idx,prefix,address)=>{
  const full_name=pickName(prefix);
  const idNum=String(idx).padStart(4,'0');
  const phone=branchId===2?`+260975${String(idx).padStart(6,'0')}`:`+260965${String(idx).padStart(6,'0')}`;
  const slug=full_name.toLowerCase().replace(/[^a-z0-9]+/g,'.');
  const email=`${slug}.${prefix}${idNum}@khi.local`;
  const mid=nextMemId(),pid=nextPerId();
  db.members.push({id:mid,branch_id:branchId,full_name,phone,email,country_code:'ZM',preferred_language:'en',must_change:false});
  db.people.push({id:pid,branch_id:branchId,full_name,address,phone,email,kind:'member',member_id:mid,country_code:'ZM',preferred_language:'en',notes:''});
  return pid;
 };

 // 1) NIPA-MAIN CAMPUS FELLOWSHIP (branch_id: 2): already has 3 members in Child Ministries (#3 Mary Tembo, #8 Samuel Phiri, #9 Victor Banda).
 // Add 57 more department members + 40 mere members = 97 generated + 3 existing = 100 total members.
 let mainCounter=1;
 // Fill dept #8 (Protocol & Ushering, 9 members)
 const mainProtoPids=Array.from({length:9},()=>mkNipaPerson(2,mainCounter++,'main','NIPA Main Campus Hostel, Lusaka'));
 const d8=db.departments.find(x=>x.id===8);
 if(d8){d8.head_person_id=mainProtoPids[0];d8.assistant_person_id=mainProtoPids[1];d8.member_ids=mainProtoPids;}
 // Top up dept #9 (Child Ministries) from 3 to 8 members (+5)
 const mainChildExtra=Array.from({length:5},()=>mkNipaPerson(2,mainCounter++,'main','Dunelm Rd, Lusaka'));
 const d9=db.departments.find(x=>x.id===9);
 if(d9){d9.member_ids=[3,9,10,...mainChildExtra];}
 // Create the remaining 5 NIPA-MAIN departments (ids 10..14) with counts [9,9,9,8,8] -> 43 members (9+8+43 = 60)
 const mainRemainSpecs=[
  {spec:NIPA_DEPT_SPECS[1],n:9},
  {spec:NIPA_DEPT_SPECS[2],n:9},
  {spec:NIPA_DEPT_SPECS[3],n:9},
  {spec:NIPA_DEPT_SPECS[4],n:8},
  {spec:NIPA_DEPT_SPECS[5],n:8}
 ];
 const mainNewDepts=[];
 for(const item of mainRemainSpecs){
  const pids=Array.from({length:item.n},()=>mkNipaPerson(2,mainCounter++,'main','NIPA Main Campus / Great East Rd, Lusaka'));
  const dept={id:nextDeptId(),branch_id:2,name:item.spec.name,head_person_id:pids[0],assistant_person_id:pids[1],member_ids:pids,standard_duties:item.spec.duties,sms_status:'active',created_by:'system'};
  db.departments.push(dept);
  mainNewDepts.push(dept);
 }
 // Add roster for NIPA Main Protocol (#8) and the 5 new NIPA Main depts (#10..#14) on NIPA Main Midweek Worship (event #4)
 for(const dept of [d8,...mainNewDepts].filter(Boolean)){
  const headP=db.people.find(x=>x.id===dept.head_person_id);
  const asstP=db.people.find(x=>x.id===dept.assistant_person_id);
  const thirdId=(dept.member_ids||[])[2]||dept.assistant_person_id;
  db.duty_assignments.push({id:nextAssignId(),department_id:dept.id,target_type:'event',target_id:4,custom_duties:dept.standard_duties,sms_enabled:true,last_two_day_sent_at:null,two_day_count:0,urgent_30m_sent:false,urgent_30m_sent_at:null,created_by:'admin:nipaadmin'});
  db.rosters.push({id:nextRosId(),department_id:dept.id,branch_id:2,duty_date:plus(2),day_label:'NIPA Main Campus Fellowship Midweek Worship',target_type:'event',target_id:4,start_time:'17:30',lead_person_id:dept.head_person_id,assigned_by:`${headP?.full_name||'Department Head'} (Department Head)`,notes:`${dept.name} duty team at NIPA Main Campus.`,tasks:[
   {id:nextTaskId(),person_id:dept.head_person_id,task_title:`${dept.name} Team Oversight`,reporting_time:'16:45'},
   {id:nextTaskId(),person_id:dept.assistant_person_id,task_title:`${dept.name} Assistant & Checklist`,reporting_time:'17:00'},
   {id:nextTaskId(),person_id:thirdId,task_title:`${dept.name} Floor Support`,reporting_time:'17:00'}
  ]});
  if(asstP){
   db.rosters.push({id:nextRosId(),department_id:dept.id,branch_id:2,duty_date:plus(9),day_label:'Next Week NIPA Main Fellowship',target_type:'custom',target_id:null,start_time:'17:30',lead_person_id:dept.assistant_person_id,assigned_by:`${asstP.full_name} (Assistant Head)`,notes:'Follow-up campus rotation.',tasks:[
    {id:nextTaskId(),person_id:dept.assistant_person_id,task_title:`${dept.name} Weekly Lead`,reporting_time:'16:45'}
   ]});
  }
 }
 // Add 40 mere members in NIPA-MAIN CAMPUS FELLOWSHIP (0 departments)
 for(let i=0;i<40;i++)mkNipaPerson(2,mainCounter++,'main','NIPA Main Campus Area, Lusaka');

 // 2) NIPA- BURMA CAMPUS FELLOWSHIP (branch_id: 3): 60 across 7 depts + 40 mere members = 100 members
 let burmaCounter=1;
 for(let i=0;i<NIPA_DEPT_SPECS.length;i++){
  const spec=NIPA_DEPT_SPECS[i],cntDept=counts7[i];
  const pids=Array.from({length:cntDept},()=>mkNipaPerson(3,burmaCounter++,'burma','NIPA Burma Road Campus, Lusaka'));
  const dept={id:nextDeptId(),branch_id:3,name:spec.name,head_person_id:pids[0],assistant_person_id:pids[1],member_ids:pids,standard_duties:spec.duties,sms_status:'active',created_by:'system'};
  db.departments.push(dept);
  const headP=db.people.find(x=>x.id===dept.head_person_id);
  const asstP=db.people.find(x=>x.id===dept.assistant_person_id);
  const thirdId=pids[2]||pids[1];
  db.duty_assignments.push({id:nextAssignId(),department_id:dept.id,target_type:'event',target_id:5,custom_duties:dept.standard_duties,sms_enabled:true,last_two_day_sent_at:null,two_day_count:0,urgent_30m_sent:false,urgent_30m_sent_at:null,created_by:'superadmin:super'});
  db.rosters.push({id:nextRosId(),department_id:dept.id,branch_id:3,duty_date:plus(3),day_label:'NIPA Burma Campus Prayer & Word Service',target_type:'event',target_id:5,start_time:'17:30',lead_person_id:dept.head_person_id,assigned_by:`${headP?.full_name||'Department Head'} (Department Head)`,notes:`${dept.name} team serving at NIPA Burma Road.`,tasks:[
   {id:nextTaskId(),person_id:dept.head_person_id,task_title:`${dept.name} Lead Coordination`,reporting_time:'16:45'},
   {id:nextTaskId(),person_id:dept.assistant_person_id,task_title:`${dept.name} Setup & Verification`,reporting_time:'17:00'},
   {id:nextTaskId(),person_id:thirdId,task_title:`${dept.name} Campus Duty Support`,reporting_time:'17:00'}
  ]});
  if(asstP){
   db.rosters.push({id:nextRosId(),department_id:dept.id,branch_id:3,duty_date:plus(10),day_label:'Next Week NIPA Burma Fellowship',target_type:'custom',target_id:null,start_time:'17:30',lead_person_id:dept.assistant_person_id,assigned_by:`${asstP.full_name} (Assistant Head)`,notes:'Follow-up Burma campus rotation.',tasks:[
    {id:nextTaskId(),person_id:dept.assistant_person_id,task_title:`${dept.name} Weekly Lead`,reporting_time:'16:45'}
   ]});
  }
 }
 // Add 40 mere members in NIPA- BURMA CAMPUS FELLOWSHIP (0 departments)
 for(let i=0;i<40;i++)mkNipaPerson(3,burmaCounter++,'burma','Burma Road / Kabwata, Lusaka');
 void ZM_FIRST;
}
seq=1000;

function genUnitCode(name,branches){
 let base=String(name||'UNIT').toUpperCase().replace(/[^A-Z0-9 ]/g,'').replace(/\bKHI\b/g,'').trim().replace(/\s+/g,'').slice(0,3)||'UNI';
 if(base.length<2)base=(base+'XX').slice(0,3);
 const used=new Set(branches.map(b=>b.code).filter(Boolean));
 let cand=base,n=1;while(used.has(cand)){cand=base.slice(0,2)+n;n++}
 return cand;
}
function nextReceiptNo(branchId,createdAt){
 const br=db.branches.find(b=>b.id===branchId);
 if(br&&!br.code)br.code=genUnitCode(br.name,db.branches);
 const code=br?.code||('U'+branchId);
 const yr=String(createdAt||D0()).slice(0,4)||D0().slice(0,4);
 const k=branchId+'-'+yr;
 receiptCounters[k]=(receiptCounters[k]||0)+1;
 return `KHI-${code}-${yr}-${String(receiptCounters[k]).padStart(4,'0')}`;
}
const todayMins=m=>{const d=new Date(Date.now()-m*6e4);return ymd(d)===D0()?d.toISOString():new Date(new Date(D0()+'T00:00:00+02:00').getTime()+Math.max(1,600-m)*1000).toISOString()};
const o=(id,branch_id,type,category,amount,sender,note,by,age,extra={})=>{
 const created_at=extra.created_at||(age?todayMins(age):new Date().toISOString());
 const receipt_no=extra.receipt_no||nextReceiptNo(branch_id,created_at);
 return{id,branch_id,type,category,amount,sender,note,recorded_by:by,voided:false,void_reason:null,created_at,receipt_no,...extra};
};
 // Seed initial offerings + pledge payment
{
 const o1=o(1,1,'physical','Offering',850,null,null,'sec1',300);
 const o2=o(2,1,'digital','Offering',120,'+260971234567',null,'webhook',200,{reference:'TXN1',member_id:1});
 const o3=o(3,1,'physical','Church Building Project',200,'Grace Phiri','Pledge #1','sec1',100,{member_id:1});
 const o4=o(4,2,'physical','Tithe',400,'Mary Tembo',null,'nipa1',150,{member_id:3});
 const o5=o(5,3,'physical','Offering',350,'NIPA Burma Campus Fellowship','Campus service offering','system',120);
 db.offerings.push(o1,o2,o3,o4,o5);
 db.payments.push({id:1,pledge_id:1,amount:200,offering_id:3,receipt_no:o3.receipt_no,created_at:o3.created_at});
}
const DEMO_STORE_KEY='khi_demo_db_v3';
const INIT_SNAPSHOT=JSON.stringify({db,receiptCounters,seq});
function loadDemoStore(){
 if(typeof localStorage==='undefined'||typeof localStorage.getItem!=='function')return;
 try{const raw=localStorage.getItem(DEMO_STORE_KEY);if(!raw)return;const s=JSON.parse(raw);
  if(s?.db)Object.keys(db).forEach(k=>{if(s.db[k]!==undefined)db[k]=s.db[k]});
  db.intl=sanitizeIntl(db.intl);
  db.dept_sms_settings=db.dept_sms_settings&&typeof db.dept_sms_settings==='object'?{enabled:db.dept_sms_settings.enabled!==false,dispatchTime:db.dept_sms_settings.dispatchTime||'09:00'}:{enabled:true,dispatchTime:'09:00'};
  db.branches=(db.branches||[]).map(b=>({...b,country_code:b.country_code||'ZM',currency_code:b.currency_code||countryOf(b.country_code).currency,default_lang:b.default_lang||'en'}));
  const bCcMap=new Map(db.branches.map(b=>[b.id,b.country_code||'ZM']));
  const bLangMap=new Map(db.branches.map(b=>[b.id,b.default_lang||'en']));
  db.staff=(Array.isArray(db.staff)?db.staff:[]).map(st=>{
   const cc=validCountry(st.country_code,bCcMap.get(st.branch_id)||'ZM');
   return{...st,privileges:Array.isArray(st.privileges)?st.privileges:[],delegated_by:st.delegated_by??null,delegated_by_name:st.delegated_by_name??null,delegated_at:st.delegated_at??null,country_code:cc,preferred_language:validLang(st.preferred_language,bLangMap.get(st.branch_id)||'en'),phone:st.phone?(toE164(st.phone,cc)||st.phone):''};
  });
  db.members=(Array.isArray(db.members)?db.members:[]).map(m=>{
   const fbCc=bCcMap.get(m.branch_id)||'ZM';
   const cc=validCountry(m.country_code,detectPhoneCountry(m.phone,fbCc).code||fbCc);
   return{...m,country_code:cc,preferred_language:validLang(m.preferred_language,bLangMap.get(m.branch_id)||'en'),phone:m.phone?(toE164(m.phone,cc)||m.phone):''};
  });
  db.people=(Array.isArray(db.people)?db.people:[]).map(x=>{
   const fbCc=bCcMap.get(x.branch_id)||'ZM';
   const cc=validCountry(x.country_code,detectPhoneCountry(x.phone,fbCc).code||fbCc);
   return{leader_appointed_by:null,...x,country_code:cc,preferred_language:validLang(x.preferred_language,bLangMap.get(x.branch_id)||'en'),phone:x.phone?(toE164(x.phone,cc)||x.phone):null};
  });
  db.departments=(Array.isArray(db.departments)?db.departments:[]).map(d=>({assistant_person_id:null,...d}));
  db.duty_assignments=Array.isArray(db.duty_assignments)?db.duty_assignments:[];
  db.rosters=Array.isArray(db.rosters)?db.rosters:[];
  db.dept_dispatches=Array.isArray(db.dept_dispatches)?db.dept_dispatches:[];
  db.engagements=Array.isArray(db.engagements)?db.engagements:[];
  db.engagement_feedback=(Array.isArray(db.engagement_feedback)?db.engagement_feedback:[]).map(f=>{
   const fbCc=bCcMap.get(f.branch_id)||'ZM';
   return{...f,submitted_by_phone:f.submitted_by_phone?(toE164(f.submitted_by_phone,fbCc)||f.submitted_by_phone):f.submitted_by_phone};
  });
  db.asset_maintenance=Array.isArray(db.asset_maintenance)?db.asset_maintenance:[];
  db.online_transactions=Array.isArray(db.online_transactions)?db.online_transactions:[];
  db.system_backups=Array.isArray(db.system_backups)?db.system_backups:[];
  db.backup_config=db.backup_config&&typeof db.backup_config==='object'?{frequency:db.backup_config.frequency||'Daily at 02:00 CAT',retention_days:Math.max(1,parseInt(db.backup_config.retention_days||30,10)),encrypted:true}:{frequency:'Daily at 02:00 CAT',retention_days:30,encrypted:true};
  db.sms_sender_config=db.sms_sender_config&&typeof db.sms_sender_config==='object'?{sender_id:db.sms_sender_config.sender_id||'KHI'}:{sender_id:'KHI'};
  if(s?.receiptCounters){Object.keys(receiptCounters).forEach(k=>delete receiptCounters[k]);Object.assign(receiptCounters,s.receiptCounters)}
  if(typeof s?.seq==='number')seq=s.seq}catch{}}
function saveDemoStore(){
 if(typeof localStorage==='undefined'||typeof localStorage.setItem!=='function')return;
 try{localStorage.setItem(DEMO_STORE_KEY,JSON.stringify({db,receiptCounters,seq}))}catch{}}
function resetDemoStore(){
 const s=JSON.parse(INIT_SNAPSHOT);
 Object.keys(db).forEach(k=>{db[k]=s.db[k]});
 Object.keys(receiptCounters).forEach(k=>delete receiptCounters[k]);
 Object.assign(receiptCounters,s.receiptCounters);
 seq=s.seq;S.m=null;S.s=null;S.d=null;otps.clear();Object.keys(failLog).forEach(k=>delete failLog[k]);
 if(typeof localStorage!=='undefined'&&typeof localStorage.removeItem==='function'){try{localStorage.removeItem(DEMO_STORE_KEY)}catch{}}}
let EMPTY_DEFAULT=false;
export function emptyDemoStore(){
 Object.assign(db,{
  branches:[],
  staff:[{id:1,role:'superadmin',branch_id:null,slot:null,privileges:[],username:'super',full_name:'Apostle Felix Mwamba',email:'super@khi.local',phone:'',country_code:'ZM',preferred_language:'en',active:true}],
  dev_accounts:[{id:1,username:'timothy',full_name:'Timothy',email:'timothy@khi.local',phone:'',active:true}],
  dev_audit:[],sms_log:[],feature_flags:[],extra_settings:{},
  intl:{...DEFAULT_INTL},dept_sms_settings:{enabled:true,dispatchTime:'09:00'},
  members:[],people:[],programs:[],pledges:[],payments:[],offerings:[],expenses:[],branch_budgets:[],
  announcements:[],approvals:[],threshold:500,events:[],services:[],attendance:[],
  departments:[],duty_assignments:[],rosters:[],dept_dispatches:[],engagements:[],engagement_feedback:[],
  notifications:[],audit:[],pw:{},features:{assets:false},
  profile:{vision:'To reach all nations for Christ',mission:"Raising true Christians who will impact nations with God's kingdom.",founded:2015,email:'kingdomheralds.info@gmail.com'},
  assets:[],asset_maintenance:[],online_transactions:[],system_backups:[],
  backup_config:{frequency:'Daily at 02:00 CAT',retention_days:30,encrypted:true},
  sms_sender_config:{sender_id:'KHI'}
 });
 Object.keys(receiptCounters).forEach(k=>delete receiptCounters[k]);
 seq=1;S.m=null;S.s=null;S.d=null;otps.clear();Object.keys(failLog).forEach(k=>delete failLog[k]);
 if(typeof localStorage!=='undefined'&&typeof localStorage.removeItem==='function'){try{localStorage.removeItem(DEMO_STORE_KEY)}catch{}}
}
export function enableEmptyStart(on=true){EMPTY_DEFAULT=!!on;if(EMPTY_DEFAULT)emptyDemoStore()}
loadDemoStore();

const KW={center:'Centre',branch:'Branch',fellowship:'Fellowship'};
const labelOf=b=>{if(!b)return'';const n=b.name.toUpperCase(),w=KW[b.kind].toUpperCase();return n.endsWith(w)||(b.kind==='center'&&n.endsWith('CENTER'))?b.name:b.name+' '+KW[b.kind]};
const branchOf=id=>db.branches.find(b=>b.id===id)||null;
const branchCountry=id=>branchOf(id)?.country_code||db.intl?.hqCountry||'ZM';
const branchCur=id=>branchOf(id)?.currency_code||countryOf(branchCountry(id)).currency||'ZMW';
const branchLang=id=>branchOf(id)?.default_lang||db.intl?.defaultLang||'en';
const bn=id=>labelOf(branchOf(id)),U=b=>{const cc=b.country_code||'ZM';return{...b,country_code:cc,currency_code:b.currency_code||countryOf(cc).currency,default_lang:b.default_lang||'en',label:labelOf(b)}};
const unitBrand=id=>{const u=db.branches.find(b=>b.id===id);if(!u)return{branch:'',centre:null};const branch=labelOf(u);let cur=u.parent_id,centre=null;const seen=new Set([u.id]);while(cur&&!seen.has(cur)){seen.add(cur);const p=db.branches.find(b=>b.id===cur);if(!p)break;if(p.kind==='center'){centre=labelOf(p);break}cur=p.parent_id}return{branch,centre}};
const brandText=id=>{const b=unitBrand(id);return b.centre?`${b.branch} · ${b.centre}`:b.branch};
const explicitFlag=(key,unitId=null)=>{let cur=unitId;const seen=new Set();while(cur!=null&&!seen.has(cur)){seen.add(cur);const fl=db.feature_flags.find(f=>f.key===key&&f.unit_id===cur);if(fl)return fl.enabled;const u=db.branches.find(b=>b.id===cur);cur=u?u.parent_id:null}const gl=db.feature_flags.find(f=>f.key===key&&f.unit_id===null);return gl?gl.enabled:null};
const featureEnabled=(key,unitId=null)=>{const exp=explicitFlag(key,unitId);if(exp!==null)return exp;const cat=CATALOG.find(c=>c.key===key);return cat?cat.default_enabled:false};
const assetsModuleOn=(unitId=null,isDev=false)=>{if(isDev)return true;const exp=explicitFlag('stub.assets',unitId);if(exp===false)return false;return !!db.features.assets&&featureEnabled('admin.menu.assets',unitId)};
const modulesFor=(unitId=null,isDev=false)=>({
 online_giving:featureEnabled('stub.mobile_money',unitId),
 assets:assetsModuleOn(unitId,isDev),
 backups:featureEnabled('stub.backups_export',unitId),
 sms_sender_id:featureEnabled('stub.sms_sender_id',unitId)
});
const myFeatures=(unitId=null)=>Object.fromEntries(CATALOG.filter(c=>c.kind!=='stub').map(c=>[c.key,featureEnabled(c.key,unitId)]));
const kids=id=>{const out=[id];db.branches.filter(b=>b.parent_id===id).forEach(c=>out.push(...kids(c.id)));return out};
const inSc=(S,id)=>!S||(Array.isArray(S)?S.includes(id):S===id);
const GRANT=[['accounts','Manage secretary accounts'],['members','Manage members (move, reset passwords)'],['events','Post events'],['programs','Manage pledge programs'],['attendance','View attendance'],['reports','View reports and downloads'],['void','Void and edit entries'],['audit','View the audit log'],['assets','Manage church assets (when the feature is on)'],['expenses','Log and review branch expenses'],['announcements','Post branch announcements'],['budgets','Set branch budgets'],['departments','Manage church departments & duty SMS'],['leaders','Promote or demote Leaders (within assigned branch/centre)'],['engagements','Manage engagement banns & confidential inbox'],['fellowships','Create & manage fellowships under assigned Centre']];
const BLOCK=[['units','Add or edit centres, branches and fellowships'],['admins','Create admins or change their privileges'],['features','Switch features on or off'],['profile','Edit the vision, mission and church profile']];
const EXP_CATS=['Utilities','Welfare','Maintenance','Transport','Supplies','Ministry Event','Equipment','Other'];
const paidOf=p=>db.payments.filter(x=>x.pledge_id===p.id).reduce((a,x)=>a+x.amount,0),balOf=p=>p.amount-paidOf(p);
const log=(actor,action,detail='')=>db.audit.unshift({id:nid(),actor,action,detail,ip:'demo',created_at:new Date().toISOString()});
function cascadeRevokeForAdmin(adminRow,byTag='system:cascade',forceRevokeAll=false){
 if(!adminRow)return;
 const allowed=(!forceRevokeAll&&adminRow.active&&adminRow.role==='admin')?new Set(Array.isArray(adminRow.privileges)?adminRow.privileges:[]):new Set();
 for(const sec of db.staff){
  if(sec.role!=='secretary'||sec.delegated_by!==adminRow.id)continue;
  const prev=Array.isArray(sec.privileges)?sec.privileges:[];
  if(!prev.length)continue;
  const kept=prev.filter(k=>allowed.has(k));
  const stripped=prev.filter(k=>!allowed.has(k));
  if(stripped.length){
   sec.privileges=kept;
   if(!kept.length){sec.delegated_by=null;sec.delegated_by_name=null;sec.delegated_at=null}
   log(byTag,'secretary_permissions_updated',`Cascaded from Admin @${adminRow.username} -> ${sec.full_name} (@${sec.username}) · -Removed: ${stripped.join(', ')}`);
  }
 }
}
const devLog=(devId,action,detail='')=>db.dev_audit.unshift({id:nid(),dev_id:devId,action,detail,ip:'demo',created_at:new Date().toISOString()});
const notify=(mid,message)=>db.notifications.unshift({id:nid(),member_id:mid,message,is_read:false,created_at:new Date().toISOString()});
function mockSendSms({to,message,kind='general',branch_id=null,by='system',channel='sms',lang='en',recipient_name=null}){
 const raw=Array.isArray(to)?to:[to];
 const cc=branch_id?branchCountry(branch_id):'ZM';
 const senderEnabled=featureEnabled('stub.sms_sender_id',branch_id);
 const senderId=senderEnabled?'KHI':'+260000000';
 if(channel==='email'){
  const list=[...new Set(raw.map(x=>String(x||'').trim()).filter(Boolean))];
  const msg=String(message||'').trim().slice(0,640);
  const rows=(list.length?list:['office@khi.local']).map(em=>{
   const item={id:nid(),branch_id,kind,channel:'email',sender_id:senderId,lang:lang||'en',recipient_name,to_phone:em,message:msg,status:'Delivered',status_code:200,cost:'$0.0000',message_id:'EMid_demo_'+nid(),ok:true,error:null,created_by:by,created_at:new Date().toISOString()};
   db.sms_log.unshift(item);return item});
  return{ok:true,to:rows[0].to_phone,status:'Delivered',cost:'$0.0000',sender_id:senderId,recipients:rows};
 }
 const list=[...new Set(raw.map(x=>smsPhone(x,cc)).filter(Boolean))];
 if(!list.length)return{ok:false,to:null,status:'Invalid phone number',cost:null,error:'Invalid phone number'};
 const msg=String(message||'').trim().slice(0,640);
 const rows=list.map(ph=>{
  const item={id:nid(),branch_id,kind,channel:'sms',sender_id:senderId,lang:lang||'en',recipient_name,to_phone:ph,message:msg,status:'Success',status_code:101,cost:'ZMW 0.1500',message_id:'ATXid_demo_'+nid(),ok:true,error:null,created_by:by,created_at:new Date().toISOString()};
  db.sms_log.unshift(item);return item});
 return{ok:true,to:rows[0].to_phone,status:'Success',cost:'ZMW 0.1500',sender_id:senderId,recipients:rows}}
const money=(n,cur='ZMW')=>fmtMoney(n,cur);
const pwOf=k=>Object.prototype.hasOwnProperty.call(db.pw,k)?db.pw[k]:PW;
const pwOk=(k,p)=>{const cur=pwOf(k);return !!cur&&cur===p};
export function __testSetPendingSetup({role='developer',username='timothy',clearPassword=true}={}){
 if(role==='developer'){
  const un=String(username||'timothy').trim().toLowerCase();
  const d=db.dev_accounts.find(x=>x.username.toLowerCase()===un&&x.active);
  if(d){d.must_change_password=true;if(clearPassword)db.pw['d'+d.id]=null}
 }else{
  const un=String(username||'super').trim().toLowerCase();
  const s=db.staff.find(x=>x.username.toLowerCase()===un&&x.role===role&&x.active);
  if(s){s.must_change_password=true;if(clearPassword)db.pw['s'+s.id]=null}
 }
 S.d=null;S.s=null;S.m=null;saveDemoStore();
}
const staffMe=role=>{const s=db.staff.find(x=>x.id===S.s&&x.active);if(!s||(role&&s.role!==role))throw E('Please sign in.',401);return s};
const memberMe=()=>{const m=db.members.find(x=>x.id===S.m);if(!m)throw E('Please sign in.',401);return m};
const devMe=()=>{const d=db.dev_accounts.find(x=>x.id===S.d&&x.active);if(!d)throw E('Not found',404);return d};

const personLang=pe=>{if(!pe)return sanitizeIntl(db.intl).defaultLang||'en';const mm=pe.member_id?db.members.find(m=>m.id===pe.member_id):null;return validLang(pe.preferred_language||mm?.preferred_language,branchLang(pe.branch_id))};
const memberLang=m=>validLang(m?.preferred_language,branchLang(m?.branch_id));
const memberCountry=m=>validCountry(m?.country_code,branchCountry(m?.branch_id));

function pay(pl,amt,by,type){const m=db.members.find(x=>x.id===pl.member_id),pr=db.programs.find(x=>x.id===pl.program_id),a=Math.min(amt,balOf(pl));if(a<=0)return 0;
 const cur=branchCur(m.branch_id),lang=memberLang(m);
 const off=o(nid(),m.branch_id,type,pr.title,a,m.full_name,'Pledge #'+pl.id,by,0,{member_id:m.id});db.offerings.unshift(off);db.payments.push({id:nid(),pledge_id:pl.id,amount:a,offering_id:off.id,receipt_no:off.receipt_no,created_at:off.created_at});
 const left=balOf(pl);
 const baseMsg=formatPledgeNote({lang,amountStr:money(a,cur),programTitle:pr.title});
 const balSuffix=left>0?` (${money(left,cur)})`:'';
 notify(m.id,baseMsg+balSuffix);log(by,'pledge_payment',money(a,cur)+' pledge #'+pl.id);return{amount:a,receipt_no:off.receipt_no,currency_code:cur}}

function voidIt(id,reason,by,B,onLog){const f=db.offerings.find(x=>x.id===id&&!x.voided);if(!f||!inSc(B,f.branch_id)||!String(reason||'').trim())throw E('Cannot void this entry.');
 const cur=branchCur(f.branch_id);
 f.voided=true;f.void_reason=reason;db.payments=db.payments.filter(p=>{if(p.offering_id!==f.id)return true;const pl=db.pledges.find(x=>x.id===p.pledge_id);notify(pl.member_id,`A payment of ${money(p.amount,cur)} was reversed by the church office. Your balance has been restored.`);return false});
 if(onLog)onLog('void_offering','#'+id+' - '+reason);else log(by,'void_offering','#'+id+' - '+reason);return{ok:true,message:'Entry voided.'}}

function editIt(oRow,amt,cat,sender,note,reason,by,onLog){
 const oldAmt=oRow.amount,cur=branchCur(oRow.branch_id);
 oRow.amount=amt;oRow.category=cat;oRow.sender=sender;oRow.note=note;
 db.payments.forEach(p=>{if(p.offering_id===oRow.id)p.amount=amt});
 if(onLog)onLog('edit_offering',`#${oRow.id} ${money(oldAmt,cur)} -> ${money(amt,cur)} - ${reason}`);else log(by,'edit_offering',`#${oRow.id} ${money(oldAmt,cur)} -> ${money(amt,cur)} - ${reason}`);
 return{ok:true,message:'Entry updated.'}}

function totals(B){const live=db.offerings.filter(x=>!x.voided&&inSc(B,x.branch_id)),t=D0(),mo=t.slice(0,7),sum=(ty,f)=>live.filter(x=>x.type===ty&&f(ymd(new Date(x.created_at)))).reduce((a,x)=>a+x.amount,0);
 return{pToday:sum('physical',d=>d===t),dToday:sum('digital',d=>d===t),month:sum('physical',d=>d.startsWith(mo))+sum('digital',d=>d.startsWith(mo))}}
const feed=B=>({totals:totals(B),recent:db.offerings.filter(x=>inSc(B,x.branch_id)).slice(0,40).map(x=>({...x,bn:bn(x.branch_id),country_code:branchCountry(x.branch_id),currency_code:branchCur(x.branch_id)}))});
const owing=B=>db.pledges.filter(p=>balOf(p)>0&&db.members.find(m=>m.id===p.member_id).branch_id===B).map(p=>{const m=db.members.find(x=>x.id===p.member_id);return{id:p.id,member_id:m.id,member:m.full_name,phone:m.phone,program:db.programs.find(g=>g.id===p.program_id).title,balance:balOf(p),currency_code:branchCur(m.branch_id)}});
const cnt=sid=>{const pe=db.attendance.filter(a=>a.service_id===sid).map(a=>db.people.find(p=>p.id===a.person_id));return{total:pe.length,members:pe.filter(p=>p.kind==='member').length,visitors:pe.filter(p=>p.kind==='visitor').length}};
const present=sid=>db.attendance.filter(a=>a.service_id===sid).map(a=>({...db.people.find(p=>p.id===a.person_id),bn:'',via:a.via}));
function deptMetaByPerson(){
 const map=new Map();
 const add=(pid,dept)=>{if(!pid)return;let cur=map.get(pid);if(!cur){cur={ids:new Set(),names:[]};map.set(pid,cur)}if(!cur.ids.has(dept.id)){cur.ids.add(dept.id);cur.names.push(dept.name)}};
 for(const d of db.departments){add(d.head_person_id,d);add(d.assistant_person_id,d);for(const pid of (d.member_ids||[]))add(pid,d)}
 return map;
}
function attView(B,q){const sv=db.services.filter(s=>inSc(B,s.branch_id)).sort((a,b)=>b.service_date.localeCompare(a.service_date)||b.id-a.id),cur=sv.find(s=>String(s.id)===String(q.s||q.svc));
 const here=cur?new Set(db.attendance.filter(a=>a.service_id===cur.id).map(a=>a.person_id)):new Set(),ql=String(q.q||'').trim(),dq=String(q.dq||'').trim();
 const matchQ=(p,query)=>{if(!query)return true;const qlc=query.toLowerCase();return[p.full_name,p.address].join(' ').toLowerCase().includes(qlc)||phoneMatches(p.phone,query,p.country_code||branchCountry(p.branch_id))};
 const dm=deptMetaByPerson();
 const normP=p=>{const meta=dm.get(p.id);return{...p,bn:bn(p.branch_id),country_code:validCountry(p.country_code,branchCountry(p.branch_id)),preferred_language:personLang(p),department_ids:meta?[...meta.ids]:[],department_names:meta?meta.names:[]}};
 const inB=p=>inSc(B,p.branch_id)&&(!q.branch||q.branch==='0'||String(p.branch_id)===q.branch),dir=db.people.filter(p=>inB(p)&&(!(q.dk||q.k)||p.kind===(q.dk||q.k))&&matchQ(p,dq)&&(!B||!ql?true:matchQ(p,ql))).map(normP);
 return{services:sv.map(s=>({...s,count:cnt(s.id).total,bn:bn(s.branch_id)})),current:cur?{...cur,...cnt(cur.id)}:null,present:cur?present(cur.id).map(normP):[],
  results:cur&&ql&&B?db.people.filter(p=>p.branch_id===B&&!here.has(p.id)&&matchQ(p,ql)).slice(0,10).map(normP):[],directory:dir.slice(0,1000),types:['Sunday Service','Midweek Service','Prayer Meeting','Youth Service','Other']}}
function budgetVsActual(yr,scopeIds,fb=0,fc='ALL'){
 const spent=new Map();
 for(const e of db.expenses){
  if(e.status!=='approved'||!String(e.expense_date||'').startsWith(String(yr)))continue;
  const k=e.branch_id+'|'+String(e.category||'').trim().toLowerCase();
  spent.set(k,(spent.get(k)||0)+Number(e.amount||0));
 }
 const intl=sanitizeIntl(db.intl),consCur=intl.consolidationCurrency||'ZMW';
 return db.branch_budgets.filter(b=>b.budget_year===yr&&inSc(scopeIds,b.branch_id)&&(!fb||b.branch_id===fb)&&(!fc||fc==='ALL'||branchCountry(b.branch_id)===fc)).sort((a,c)=>a.branch_id-c.branch_id||a.category.localeCompare(c.category)).map(b=>{
  const bud=+b.amount||0,k=b.branch_id+'|'+String(b.category||'').trim().toLowerCase(),act=Math.round((spent.get(k)||0)*100)/100;
  const pct=bud>0?Math.round((act/bud)*1000)/10:(act>0?100:0);
  const warn=bud>0?(act/bud)*100>90:act>0;
  const cc=branchCountry(b.branch_id),cur=branchCur(b.branch_id);
  return{id:b.id,branch_id:b.branch_id,country_code:cc,currency_code:cur,Year:b.budget_year,Country:countryOf(cc).name,Branch:bn(b.branch_id),Category:b.category,Currency:cur,Budget:bud,Actual:act,Remaining:Math.round((bud-act)*100)/100,Consolidated_Actual:convertAmount(act,cur,consCur,intl.ratesToZmw),Pct_Used:pct,Status:warn?'WARNING (>90%)':'OK',warning:warn}})}
const activeAnnouncements=(B,D)=>db.announcements.filter(a=>(a.branch_id===null||a.branch_id===B)&&(!a.expires_at||a.expires_at>=D)).sort((a,c)=>c.id-a.id).map(a=>({...a,branch_label:a.branch_id?bn(a.branch_id):'All branches'}));

function report(f,Bfix){
 const fb=+f.branch||0,fc=String(f.country||'ALL').toUpperCase(),inB=id=>inSc(Bfix,id)&&(!fb||id===fb)&&(!fc||fc==='ALL'||branchCountry(id)===fc),k=f.kind;
 const intl=sanitizeIntl(db.intl),consCur=['ZMW','USD'].includes(String(f.currency||'').toUpperCase())?String(f.currency).toUpperCase():intl.consolidationCurrency;
 const consCol='Consolidated_'+consCur;
 if(k==='budgets'){const yr=/^\d{4}$/.test(String(f.year||''))?+f.year:+((f.to||f.from||D0()).slice(0,4));return budgetVsActual(yr,Bfix,fb,fc).map(({Year,Country,Branch,Category,Currency,Budget,Actual,Remaining,Pct_Used,Status})=>({Year,Country,Branch,Category,Currency,Budget,Actual,Remaining,Pct_Used,Status}))}
 if(k==='financial'){
  const from=okDate(f.from||'')?f.from:'1900-01-01',to=okDate(f.to||'')?f.to:'2999-12-31';
  let cwConsInc=0,cwConsExp=0;
  const rows=db.branches.filter(b=>inB(b.id)).map(b=>{
   const cc=b.country_code||'ZM',cur=b.currency_code||countryOf(cc).currency;
   const inc=db.offerings.filter(x=>!x.voided&&x.branch_id===b.id&&ymd(new Date(x.created_at))>=from&&ymd(new Date(x.created_at))<=to).reduce((a,x)=>a+ +x.amount,0);
   const expA=db.expenses.filter(x=>x.status==='approved'&&x.branch_id===b.id&&x.expense_date>=from&&x.expense_date<=to).reduce((a,x)=>a+ +x.amount,0);
   const bal=inc-expA;
   const cInc=convertAmount(inc,cur,consCur,intl.ratesToZmw),cExp=convertAmount(expA,cur,consCur,intl.ratesToZmw);
   cwConsInc+=cInc;cwConsExp+=cExp;
   return{Country:countryOf(cc).name,Branch:labelOf(b),Currency:cur,Income:inc,Approved_Expenses:expA,Balance:bal,[consCol]:Math.round((cInc-cExp)*100)/100}});
  cwConsInc=Math.round(cwConsInc*100)/100;cwConsExp=Math.round(cwConsExp*100)/100;
  return[...rows,{Country:'All',Branch:'CHURCH-WIDE TOTAL',Currency:consCur,Income:cwConsInc,Approved_Expenses:cwConsExp,Balance:Math.round((cwConsInc-cwConsExp)*100)/100,[consCol]:Math.round((cwConsInc-cwConsExp)*100)/100}]}
 if(k==='people')return db.people.filter(p=>inB(p.branch_id)).map(p=>({Country:countryOf(branchCountry(p.branch_id)).name,Fellowship:bn(p.branch_id),Name:p.full_name,Type:p.kind,Phone:p.phone||'',Address:p.address}));
 if(k==='attendance')return db.attendance.map(a=>({a,s:db.services.find(x=>x.id===a.service_id),p:db.people.find(x=>x.id===a.person_id)})).filter(x=>inB(x.s.branch_id)&&x.s.service_date>=f.from&&x.s.service_date<=f.to).map(({a,s,p})=>({Date:s.service_date,Service:s.service_type,Country:countryOf(branchCountry(s.branch_id)).name,Fellowship:bn(s.branch_id),Name:p.full_name,Type:p.kind,Phone:p.phone||'',Address:p.address,Checked_in_by:a.via}));
 if(k==='pledges')return db.pledges.map(p=>({p,m:db.members.find(x=>x.id===p.member_id)})).filter(x=>inB(x.m.branch_id)).map(({p,m})=>{
  const cc=branchCountry(m.branch_id),cur=branchCur(m.branch_id),pl=+p.amount,pd=paidOf(p),bl=balOf(p);
  return{Member:m.full_name,Phone:m.phone,Country:countryOf(cc).name,Fellowship:bn(m.branch_id),Program:db.programs.find(g=>g.id===p.program_id).title,Currency:cur,Pledged:pl,Paid:pd,Balance:bl,[consCol]:convertAmount(pd,cur,consCur,intl.ratesToZmw)}});
 return db.offerings.filter(x=>inB(x.branch_id)&&ymd(new Date(x.created_at))>=f.from&&ymd(new Date(x.created_at))<=f.to&&(!f.type||x.type===f.type)).map(x=>{
  const cc=branchCountry(x.branch_id),cur=branchCur(x.branch_id);
  return{Receipt_No:x.receipt_no||'',Date:x.created_at.slice(0,16).replace('T',' '),Country:countryOf(cc).name,Fellowship:bn(x.branch_id),Type:x.type,Category:x.category,Given_by:x.sender||'',Reference:x.reference||'',Currency:cur,Amount:x.amount,[consCol]:convertAmount(x.amount,cur,consCur,intl.ratesToZmw),Status:x.voided?'VOIDED':''}})}
const dupe=(B,name,addr,phone,except=0)=>db.people.find(p=>p.branch_id===B&&p.id!==except&&((phone&&p.phone===phone)||(p.full_name.toLowerCase()===name.toLowerCase()&&p.address.toLowerCase()===addr.toLowerCase())));
function att(B,by,b){const sv=id=>db.services.find(s=>s.id===+id&&s.branch_id===B),pe=id=>db.people.find(p=>p.id===+id&&p.branch_id===B);
 if(b.a==='start'){if(!/^\d{4}-\d{2}-\d{2}$/.test(b.date||''))throw E('Choose a valid date.');let s=db.services.find(x=>x.branch_id===B&&x.service_date===b.date&&x.service_type===b.type);if(!s){s={id:nid(),branch_id:B,service_date:b.date,service_type:b.type,is_open:true};db.services.push(s);log(by,'service_start',b.type+' '+b.date)}return{ok:true,id:s.id}}
 if(b.a==='toggle'){const s=sv(b.s);if(!s)throw E('Invalid service.');s.is_open=!s.is_open;return{ok:true}}
 if(b.a==='checkin'){const s=sv(b.s),p=pe(b.pid);if(!s||!p)throw E('Choose a service and a person.');if(!db.attendance.some(a=>a.service_id===s.id&&a.person_id===p.id))db.attendance.push({service_id:s.id,person_id:p.id,via:'secretary'});return{ok:true,message:p.full_name+' marked present.'}}
 if(b.a==='uncheck'){const s=sv(b.s);if(!s)throw E('Invalid service.');db.attendance=db.attendance.filter(a=>!(a.service_id===s.id&&a.person_id===+b.pid));log(by,'attendance_removed','service #'+s.id);return{ok:true,message:'Removed from this service.'}}
 if(b.a==='add'){const name=String(b.name||'').trim(),addr=String(b.address||'').trim(),fbCc=branchCountry(B),rawPh=String(b.phone||'').trim();
  const pCc=validCountry(b.country_code,rawPh?detectPhoneCountry(rawPh,fbCc).code:fbCc);
  const ph=rawPh?parsePhone(rawPh,pCc):null;
  const pLang=validLang(b.preferred_language,branchLang(B));
  if(!name||!addr)throw E('Full names and address are required.');
  const d=dupe(B,name,addr,ph);if(d)throw E(d.full_name+' is already on the list. Search for them instead of adding again.');const p={id:nid(),branch_id:B,full_name:name,address:addr,phone:ph,kind:b.kind==='member'?'member':'visitor',member_id:null,country_code:pCc,preferred_language:pLang,notes:b.notes||''};db.people.push(p);log(by,'person_added',name);
  let m=name+' added.';const s=sv(b.s);if(b.present&&s){db.attendance.push({service_id:s.id,person_id:p.id,via:'secretary'});m+=' Marked present.'}return{ok:true,message:m}}
 if(b.a==='edit'){const p=pe(b.id);if(!p)throw E('Person not found.');
  const fbCc=validCountry(p.country_code,branchCountry(B)),rawPh=String(b.phone||'').trim();
  const pCc=validCountry(b.country_code,rawPh?detectPhoneCountry(rawPh,fbCc).code:fbCc);
  const ph=p.member_id?p.phone:(rawPh?parsePhone(rawPh,pCc):null),n=String(b.name||'').trim(),ad=String(b.address||'').trim();
  const pLang=b.preferred_language!==undefined?validLang(b.preferred_language,personLang(p)):personLang(p);
  if(!n||!ad)throw E('Full names and address are required.');if(dupe(B,n,ad,ph,p.id))throw E('Another person already has these details.');
  Object.assign(p,{full_name:n,address:ad,phone:ph,country_code:pCc,preferred_language:pLang,notes:b.notes||''});
  if(p.member_id){const mm=db.members.find(x=>x.id===p.member_id);if(mm)Object.assign(mm,{country_code:pCc,preferred_language:pLang})}
  log(by,'person_edited',`${n} [${pCc}·${pLang}]`);return{ok:true,message:'Details updated.'}}
 if(b.a==='convert'){const p=pe(b.id);if(p&&p.kind==='visitor'){p.kind='member';log(by,'visitor_to_member',p.full_name);return{ok:true,message:p.full_name+' is now a member.'}}throw E('Only a visitor can be made a member.')}
 throw E('Not found',404)}
const okDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&new Date(s).toISOString().slice(0,10)===s;

const SNAPSHOT_KEYS=['branches','members','people','programs','pledges','payments','offerings','expenses','branch_budgets','announcements','departments','duty_assignments','rosters','engagements','engagement_feedback','assets','asset_maintenance','online_transactions'];
const sanitizePlain=(v)=>{
 if(Array.isArray(v))return v.map(sanitizePlain);
 if(v&&typeof v==='object'){
  const out={};
  for(const k of Object.keys(v)){
   if(k==='__proto__'||k==='constructor'||k==='prototype')throw E('Invalid backup archive structure.');
   out[k]=sanitizePlain(v[k]);
  }
  return out;
 }
 return v;
};
async function createBackupSnapshot(kind='manual',by='system',label=''){
 const payload={};
 for(const k of SNAPSHOT_KEYS)payload[k]=JSON.parse(JSON.stringify(db[k]||[]));
 const serialized=JSON.stringify(payload);
 const sha256=await computeSha256Hex(serialized);
 const counts={
  offerings:db.offerings.length,
  members:db.members.length,
  pledges:db.pledges.length,
  expenses:db.expenses.length,
  audit_logs:db.audit.length,
  assets:db.assets.length,
  online_transactions:db.online_transactions.length
 };
 const cfg=db.backup_config||{frequency:'Daily at 02:00 CAT',retention_days:30,encrypted:true};
 const snap={
  id:nid(),
  label:String(label||'').trim()||`${kind==='auto'?'Automated':'Manual'} Snapshot (${D0()})`,
  kind:kind==='auto'?'auto':'manual',
  frequency:cfg.frequency||'Daily at 02:00 CAT',
  retention_days:cfg.retention_days||30,
  sha256_hash:sha256,
  record_counts:counts,
  encrypted:true,
  payload,
  created_by:by,
  created_at:new Date().toISOString()
 };
 db.system_backups.unshift(snap);
 if(db.system_backups.length>30)db.system_backups=db.system_backups.slice(0,30);
 return snap;
}
async function restoreBackupPayload(rawPayload,expectedSha=null){
 if(!rawPayload||typeof rawPayload!=='object'||Array.isArray(rawPayload))throw E('Invalid backup payload.');
 const clean=sanitizePlain(rawPayload);
 for(const k of ['branches','members','offerings']){
  if(!Array.isArray(clean[k]))throw E(`Backup archive is missing valid "${k}" records.`);
 }
 if(expectedSha){
  const actual=await computeSha256Hex(JSON.stringify(clean));
  if(actual!==expectedSha)throw E('Backup integrity verification (SHA-256) failed.');
 }
 for(const k of SNAPSHOT_KEYS){
  if(Array.isArray(clean[k]))db[k]=clean[k];
 }
 return{
  offerings:db.offerings.length,
  members:db.members.length,
  pledges:db.pledges.length,
  expenses:db.expenses.length,
  assets:db.assets.length
 };
}
function computeSettlements(scopeIds,fc='ALL',fb=0,from='1900-01-01',to='2999-12-31',consCur='ZMW'){
 const intl=sanitizeIntl(db.intl);
 const targetCur=['ZMW','USD'].includes(String(consCur||'').toUpperCase())?String(consCur).toUpperCase():(intl.consolidationCurrency||'ZMW');
 const list=db.online_transactions.filter(tx=>{
  if(tx.status!=='succeeded')return false;
  if(!inSc(scopeIds,tx.branch_id))return false;
  if(fb&&tx.branch_id!==fb)return false;
  if(fc&&fc!=='ALL'&&branchCountry(tx.branch_id)!==fc)return false;
  const d=String(tx.created_at||'').slice(0,10);
  return d>=from&&d<=to;
 }).map(tx=>({...tx,bn:bn(tx.branch_id),country_code:branchCountry(tx.branch_id),country_name:countryOf(branchCountry(tx.branch_id)).name}));
 let grossGift=0,grossCharged=0,providerFees=0,vatFees=0,devFees=0,netSettled=0;
 const unitMap=new Map();
 const methodMap=new Map();
 for(const tx of list){
  const cur=tx.currency_code||branchCur(tx.branch_id);
  const cGift=convertAmount(tx.gift_amount,cur,targetCur,intl.ratesToZmw);
  const cCharged=convertAmount(tx.total_charged,cur,targetCur,intl.ratesToZmw);
  const cProv=convertAmount(tx.provider_fee,cur,targetCur,intl.ratesToZmw);
  const cVat=convertAmount(tx.vat_fee,cur,targetCur,intl.ratesToZmw);
  const cDev=convertAmount(tx.dev_fee,cur,targetCur,intl.ratesToZmw);
  const cNet=convertAmount(tx.net_settled,cur,targetCur,intl.ratesToZmw);
  grossGift+=cGift;grossCharged+=cCharged;providerFees+=cProv;vatFees+=cVat;devFees+=cDev;netSettled+=cNet;
  const uKey=tx.branch_id;
  const uAgg=unitMap.get(uKey)||{branch_id:tx.branch_id,branch:tx.bn,country:tx.country_name,currency:cur,count:0,gross:0,providerAndVat:0,devFee:0,net:0};
  uAgg.count++;uAgg.gross+=+tx.gift_amount;uAgg.providerAndVat+=+(+tx.provider_fee+ +tx.vat_fee);uAgg.devFee+=+tx.dev_fee;uAgg.net+=+tx.net_settled;
  unitMap.set(uKey,uAgg);
  const mAgg=methodMap.get(tx.payment_method)||{method:tx.payment_method,count:0,gross:0,net:0};
  mAgg.count++;mAgg.gross+=cGift;mAgg.net+=cNet;
  methodMap.set(tx.payment_method,mAgg);
 }
 const r2=n=>Math.round((n+Number.EPSILON)*100)/100;
 return{
  currency:targetCur,
  count:list.length,
  grossGift:r2(grossGift),
  grossCharged:r2(grossCharged),
  providerFees:r2(providerFees),
  vatFees:r2(vatFees),
  providerAndVat:r2(providerFees+vatFees),
  devFees:r2(devFees),
  netSettled:r2(netSettled),
  byUnit:[...unitMap.values()].map(u=>({...u,gross:r2(u.gross),providerAndVat:r2(u.providerAndVat),devFee:r2(u.devFee),net:r2(u.net)})),
  byMethod:[...methodMap.values()].map(m=>({...m,gross:r2(m.gross),net:r2(m.net)})),
  transactions:list
 };
}

export async function api(path,body){
 const [p,qs]=path.split('?'),q=Object.fromEntries(new URLSearchParams(qs||'')),post=body!==undefined,b=body||{};await Promise.resolve();
 const out=(await route(p,q,b,post))||{ok:true};
 if(post&&p!=='/api/demo/reset'&&p!=='/api/demo/empty')saveDemoStore();
 return JSON.parse(JSON.stringify(out))}

function resolveApproval(ar,approve,tag,onLog){
 if(ar.status!=='pending')throw E('This approval request has already been resolved.');
 if(ar.requested_by===tag)throw E('You cannot approve or reject your own request.',403);
 ar.status=approve?'approved':'rejected';
 ar.reviewed_by=tag;
 ar.reviewed_at=new Date().toISOString();
 if(approve){
  const oRow=db.offerings.find(x=>x.id===ar.offering_id&&!x.voided);
  if(!oRow)throw E('Target entry is already voided or missing.');
  if(ar.action==='void')voidIt(oRow.id,ar.payload?.reason||ar.reason,tag,null,onLog);
  else if(ar.action==='edit')editIt(oRow,+ar.payload.amount,ar.payload.category,ar.payload.sender??null,ar.payload.note??null,ar.reason,tag,onLog);
 }
 if(onLog)onLog(approve?'approval_approved':'approval_rejected',`Req #${ar.id} (${ar.action} #${ar.offering_id})`);
 else log(tag,approve?'approval_approved':'approval_rejected',`Req #${ar.id} (${ar.action} #${ar.offering_id})`);
 return{ok:true,message:approve?'Request approved and applied.':'Request rejected.'};
}

function makeDeptHelpers({tag,audit,unitScope}){
 const deptRecipients=dept=>{
  const ids=new Set([...(dept.member_ids||[]),...(dept.head_person_id?[dept.head_person_id]:[]),...(dept.assistant_person_id?[dept.assistant_person_id]:[])].map(Number).filter(Boolean));
  const cc=dept.branch_id?branchCountry(dept.branch_id):(sanitizeIntl(db.intl).hqCountry||'ZM');
  return [...ids].map(pid=>{
   const pe=db.people.find(x=>x.id===pid);if(!pe)return null;
   const pCc=validCountry(pe.country_code,branchCountry(pe.branch_id)||cc);
   const ph=pe.phone?smsPhone(pe.phone,pCc):null;
   return{person_id:pe.id,member_id:pe.member_id||null,full_name:pe.full_name,phone:ph,raw_phone:pe.phone||null,email:pe.email||null,country_code:pCc,preferred_language:personLang(pe),branch_label:pe.branch_id?bn(pe.branch_id):(dept.branch_id?bn(dept.branch_id):'Church-Wide'),is_head:pid===dept.head_person_id,is_assistant:pid===dept.assistant_person_id};
  }).filter(Boolean);
 };
 const personRec=(pid,deptCc,headId=null,asstId=null)=>{
  const pe=db.people.find(x=>x.id===pid);if(!pe)return null;
  const pCc=validCountry(pe.country_code,branchCountry(pe.branch_id)||deptCc);
  const ph=pe.phone?smsPhone(pe.phone,pCc):null;
  return{person_id:pe.id,member_id:pe.member_id||null,full_name:pe.full_name,phone:ph,raw_phone:pe.phone||null,email:pe.email||null,country_code:pCc,preferred_language:personLang(pe),branch_label:pe.branch_id?bn(pe.branch_id):'',is_head:headId!=null&&pid===headId,is_assistant:asstId!=null&&pid===asstId};
 };
 const hydrateRoster=r=>{
  const dept=db.departments.find(d=>d.id===r.department_id);
  const cc=(r.branch_id?branchCountry(r.branch_id):null)||(dept?.branch_id?branchCountry(dept.branch_id):null)||(sanitizeIntl(db.intl).hqCountry||'ZM');
  const lead=r.lead_person_id?db.people.find(x=>x.id===r.lead_person_id):null;
  const leadPh=lead?.phone?smsPhone(lead.phone,branchCountry(lead.branch_id)||cc):null;
  const tasks=(r.tasks||[]).map(t=>{
   const pe=t.person_id?db.people.find(x=>x.id===t.person_id):null;
   const ph=pe?.phone?smsPhone(pe.phone,branchCountry(pe.branch_id)||cc):null;
   return{...t,person_id:pe?.id||t.person_id||null,member_id:pe?.member_id||null,full_name:pe?.full_name||t.full_name||'Member',phone:ph,raw_phone:pe?.phone||null,email:pe?.email||null};
  });
  return{
   ...r,
   duty_date_fmt:formatDateDDMMYYYY(r.duty_date),
   day_short:formatShortDayDate(r.duty_date),
   lead_name:lead?.full_name||r.lead_name||'Unassigned',
   lead_phone:leadPh||lead?.phone||r.lead_phone||null,
   lead_raw_phone:lead?.phone||null,
   lead_email:lead?.email||null,
   lead_country_code:lead?branchCountry(lead.branch_id):cc,
   assigned_by:r.assigned_by||'Church Administration',
   assigned_by_role:r.assigned_by_role||null,
   tasks
  };
 };
 const findMatchingRoster=(deptId,targetType,targetId,dateStr)=>{
  const list=(db.rosters||[]).filter(r=>r.department_id===deptId);
  const exact=list.find(r=>r.target_type===targetType&&Number(r.target_id||0)===Number(targetId||0));
  const byDate=exact||(dateStr?list.find(r=>r.duty_date===dateStr):null);
  return byDate?hydrateRoster(byDate):null;
 };
 const hydrateDept=dept=>{
  const recs=deptRecipients(dept);
  const head=dept.head_person_id?db.people.find(x=>x.id===dept.head_person_id):null;
  const assistant=dept.assistant_person_id?db.people.find(x=>x.id===dept.assistant_person_id):null;
  const cc=dept.branch_id?branchCountry(dept.branch_id):(sanitizeIntl(db.intl).hqCountry||'ZM');
  const rosters=(db.rosters||[]).filter(r=>r.department_id===dept.id).sort((a,c)=>String(a.duty_date||'').localeCompare(String(c.duty_date||''))||a.id-c.id).map(hydrateRoster);
  const todayStr=D0();
  const next_roster=rosters.find(r=>r.duty_date>=todayStr)||rosters[rosters.length-1]||null;
  return{
   ...dept,
   branch_label:dept.branch_id?bn(dept.branch_id):'Church-Wide',
   country_code:dept.branch_id?branchCountry(dept.branch_id):null,
   default_lang:dept.branch_id?branchLang(dept.branch_id):(sanitizeIntl(db.intl).defaultLang||'en'),
   head_name:head?.full_name||'Unassigned',
   head_phone:head?.phone||null,
   head_email:head?.email||null,
   head_country_code:head?validCountry(head.country_code,branchCountry(head.branch_id)):cc,
   head_preferred_language:head?personLang(head):(dept.branch_id?branchLang(dept.branch_id):'en'),
   head_branch_label:head?.branch_id?bn(head.branch_id):(dept.branch_id?bn(dept.branch_id):'Church-Wide'),
   assistant_person_id:dept.assistant_person_id||null,
   assistant_name:assistant?.full_name||'Unassigned',
   assistant_phone:assistant?.phone||null,
   assistant_email:assistant?.email||null,
   assistant_country_code:assistant?validCountry(assistant.country_code,branchCountry(assistant.branch_id)):cc,
   assistant_preferred_language:assistant?personLang(assistant):(dept.branch_id?branchLang(dept.branch_id):'en'),
   assistant_branch_label:assistant?.branch_id?bn(assistant.branch_id):(dept.branch_id?bn(dept.branch_id):'Church-Wide'),
   recipients:recs,
   fellow_members:recs,
   member_count:recs.length,
   active_phone_count:recs.filter(r=>!!r.phone).length,
   rosters,
   next_roster
  };
 };
 const targetMetaOf=a=>{
  if(a.target_type==='event'){
   const ev=db.events.find(x=>x.id===a.target_id);
   if(!ev)return null;
   return{title:ev.title,start_date:ev.event_date,start_time:ev.event_time||'09:00',venue:ev.location||'Church Auditorium',branch_id:ev.branch_id,active:true,cancelled:false};
  }
  if(a.target_type==='program'){
   const pr=db.programs.find(x=>x.id===a.target_id);
   if(!pr)return null;
   return{title:pr.title,start_date:pr.start_date||pr.deadline||D0(),start_time:pr.start_time||'09:00',venue:pr.location||'Church Auditorium',branch_id:pr.branch_id,active:pr.active!==false,cancelled:pr.active===false};
  }
  const sv=db.services.find(x=>x.id===a.target_id);
  if(!sv)return null;
  return{title:sv.service_type,start_date:sv.service_date,start_time:sv.service_time||'09:00',venue:bn(sv.branch_id)||'Main Sanctuary',branch_id:sv.branch_id,active:true,cancelled:false};
 };
 const hydrateAssignment=(a,nowMs=Date.now())=>{
  const dept=db.departments.find(d=>d.id===a.department_id);
  const meta=targetMetaOf(a);
  if(!dept||!meta)return null;
  const hDept=hydrateDept(dept);
  const branchId=meta.branch_id??dept.branch_id??null;
  const cc=branchId?branchCountry(branchId):(sanitizeIntl(db.intl).hqCountry||'ZM');
  const lang=branchId?branchLang(branchId):(sanitizeIntl(db.intl).defaultLang||'en');
  const cfg=db.dept_sms_settings||{enabled:true,dispatchTime:'09:00'};
  const globalOn=cfg.enabled!==false&&featureEnabled('feature.dept_sms',branchId??unitScope);
  const sched=computeDutySchedule({...a,start_date:meta.start_date,start_time:meta.start_time,active:meta.active,cancelled:meta.cancelled},{nowMs,dispatchTime:cfg.dispatchTime||'09:00',globalDeptSmsOn:globalOn,deptActive:dept.sms_status!=='paused',countryCode:cc});
  const roster=findMatchingRoster(dept.id,a.target_type,a.target_id,meta.start_date);
  const recMap=new Map(hDept.recipients.map(r=>[r.person_id,r]));
  if(roster){
   if(roster.lead_person_id&&!recMap.has(roster.lead_person_id)){
    const lr=personRec(roster.lead_person_id,cc,dept.head_person_id,dept.assistant_person_id);if(lr)recMap.set(lr.person_id,lr);
   }
   for(const t of roster.tasks||[]){
    if(t.person_id&&!recMap.has(t.person_id)){
     const tr=personRec(t.person_id,cc,dept.head_person_id,dept.assistant_person_id);if(tr)recMap.set(tr.person_id,tr);
    }
   }
  }
  const recipients=[...recMap.values()];
  return{
   ...a,
   department_name:dept.name,
   department_status:dept.sms_status,
   head_person_id:dept.head_person_id||null,
   head_name:hDept.head_name||'Unassigned',
   assistant_person_id:dept.assistant_person_id||null,
   assistant_name:hDept.assistant_name||'Unassigned',
   branch_id:branchId,
   branch_label:branchId?bn(branchId):'Church-Wide',
   country_code:cc,
   lang,
   target_title:meta.title,
   start_date:meta.start_date,
   start_date_fmt:formatDateDDMMYYYY(meta.start_date),
   start_time:meta.start_time,
   venue:meta.venue,
   roster,
   recipients_count:recipients.length,
   active_phone_count:recipients.filter(r=>!!r.phone).length,
   recipients,
   ...sched
  };
 };
 const syncTargetAssignments=(targetType,targetId,list)=>{
  if(!Array.isArray(list))return;
  const existing=db.duty_assignments.filter(x=>x.target_type===targetType&&x.target_id===targetId);
  const keepDeptIds=new Set();
  for(const item of list){
   const did=+item.department_id;if(!did)continue;
   const dept=db.departments.find(d=>d.id===did);if(!dept)continue;
   keepDeptIds.add(did);
   const custom=String(item.custom_duties||dept.standard_duties||'').trim();
   const smsOn=item.sms_enabled!==false;
   const prev=existing.find(x=>x.department_id===did);
   if(prev){prev.custom_duties=custom;prev.sms_enabled=smsOn}
   else db.duty_assignments.push({id:nid(),department_id:did,target_type:targetType,target_id:targetId,custom_duties:custom,sms_enabled:smsOn,last_two_day_sent_at:null,two_day_count:0,urgent_30m_sent:false,urgent_30m_sent_at:null,created_by:tag});
  }
  db.duty_assignments=db.duty_assignments.filter(x=>!(x.target_type===targetType&&x.target_id===targetId&&!keepDeptIds.has(x.department_id)));
 };
 const dispatchAssignment=(a,opts={})=>{
  const ha=hydrateAssignment(a);
  if(!ha)throw E('Duty assignment not found.',404);
  const cfg=db.dept_sms_settings||{enabled:true,dispatchTime:'09:00'};
  if(!opts.allowPaused&&(!cfg.enabled||!featureEnabled('feature.dept_sms',ha.branch_id??unitScope)))throw E('Department Duty SMS Reminders are currently switched OFF in Church profile.');
  if(ha.statusCode==='completed')throw E('This event or program has already started/completed.');
  const kind=opts.forceKind||ha.dueNowKind||ha.nextKind||'two_day';
  const smsMasterOn=featureEnabled('feature.sms',ha.branch_id??unitScope);
  const roster=ha.roster;
  const hasExplicitLead=!!(roster&&roster.lead_person_id);
  const isDefaultFallback=!hasExplicitLead&&!!(ha.head_person_id||ha.assistant_person_id);
  const defaultLeadNames=[
   ha.head_person_id&&ha.head_name&&ha.head_name!=='Unassigned'?`${ha.head_name} (Head)`:'',
   ha.assistant_person_id&&ha.assistant_name&&ha.assistant_name!=='Unassigned'?`${ha.assistant_name} (Assistant)`:''
  ].filter(Boolean).join(' & ');
  const effectiveLeadName=hasExplicitLead?(roster.lead_name||''):defaultLeadNames;
  const teamSummary=roster?.tasks?.length?roster.tasks.map(t=>`${t.full_name} (${t.task_title})`).join('; '):'';
  const deliveries=[];
  let smsSent=0,emailFallback=0;
  for(const rec of ha.recipients){
   const isExplicitLead=!!(hasExplicitLead&&rec.person_id===roster.lead_person_id);
   const isDefaultHead=!!(!hasExplicitLead&&ha.head_person_id&&rec.person_id===ha.head_person_id);
   const isDefaultAsst=!!(!hasExplicitLead&&ha.assistant_person_id&&rec.person_id===ha.assistant_person_id);
   const isLead=isExplicitLead||isDefaultHead||isDefaultAsst;
   const defaultLeadRole=isDefaultHead?'head':(isDefaultAsst?'assistant':'');
   const taskRow=roster?.tasks?.find(t=>t.person_id===rec.person_id)||null;
   const recLang=validLang(rec.preferred_language,ha.lang);
   const msg=formatDutySms({
    lang:recLang,kind,memberName:rec.full_name,departmentName:ha.department_name,eventTitle:ha.target_title,
    dateStr:ha.start_date,timeStr:roster?.start_time||ha.start_time,venue:ha.venue,customDuties:ha.custom_duties,
    isLead,isDefaultFallback,defaultLeadRole,
    leadName:effectiveLeadName,teamSummary:isLead?teamSummary:'',taskTitle:taskRow?.task_title||'',reportingTime:taskRow?.reporting_time||''
   });
   const roleLabel=isExplicitLead?'Duty Lead in Charge':isDefaultHead?'Default Lead (Department Head)':isDefaultAsst?'Default Lead (Assistant Head)':(taskRow?'Assigned Duty':'Department Member');
   const taskLabel=taskRow?.task_title||(isLead?'Lead oversight':ha.custom_duties);
   if(rec.phone&&smsMasterOn){
    const sr=mockSendSms({to:rec.phone,message:msg,kind:'duty_'+kind,branch_id:ha.branch_id,by:tag});
    if(sr.ok){smsSent++;deliveries.push({name:rec.full_name,role:roleLabel,task:taskLabel,lang:recLang,channel:'SMS',target:rec.phone,status:'Sent via Africa\'s Talking',message:msg})}
    else{emailFallback++;deliveries.push({name:rec.full_name,role:roleLabel,task:taskLabel,lang:recLang,channel:'Email Fallback',target:rec.email||db.profile.email||'church-office',status:'SMS failed -> Email fallback',message:msg})}
   }else{
    emailFallback++;
    const reason=!rec.phone?'No mobile phone':'SMS gateway standby (feature.sms OFF)';
    deliveries.push({name:rec.full_name,role:roleLabel,task:taskLabel,lang:recLang,channel:'Email Fallback',target:rec.email||db.profile.email||'church-office',status:`Email fallback (${reason})`,message:msg});
   }
   if(rec.member_id)notify(rec.member_id,msg);
  }
  const sampleMsg=deliveries.find(d=>d.lang===ha.lang)?.message||formatDutySms({lang:ha.lang,kind,memberName:deliveries[0]?.name||'Team',departmentName:ha.department_name,eventTitle:ha.target_title,dateStr:ha.start_date,timeStr:roster?.start_time||ha.start_time,venue:ha.venue,customDuties:ha.custom_duties,isDefaultFallback,leadName:effectiveLeadName,teamSummary});
  if(kind==='urgent_30m'){a.urgent_30m_sent=true;a.urgent_30m_sent_at=new Date().toISOString()}
  else{a.last_two_day_sent_at=new Date().toISOString();a.two_day_count=(a.two_day_count||0)+1}
  const disp={id:nid(),assignment_id:a.id,department_id:a.department_id,department_name:ha.department_name,target_title:ha.target_title,branch_id:ha.branch_id,cadence_kind:kind,lang:ha.lang,message:sampleMsg,recipients_count:ha.recipients.length,sms_sent:smsSent,email_fallback:emailFallback,simulated:!!opts.simulated,dispatched_by:tag,created_at:new Date().toISOString()};
  db.dept_dispatches.unshift(disp);
  audit('dept_sms_dispatched',`${ha.department_name} · ${ha.target_title} [${kind}] (${smsSent} SMS, ${emailFallback} email fallback)`);
  return{dispatch:disp,deliveries,updated:hydrateAssignment(a)};
 };
 return{deptRecipients,personRec,hydrateRoster,findMatchingRoster,hydrateDept,targetMetaOf,hydrateAssignment,syncTargetAssignments,dispatchAssignment};
}

async function route(p,q,b,post){
 if(p==='/api/intl')return{countries:COUNTRIES,allCountries:ALL_COUNTRIES,currencies:CURRENCIES,languages:LANGUAGES,settings:sanitizeIntl(db.intl)};
 if(p==='/api/branches')return[...db.branches].sort((x,y)=>y.is_main-x.is_main||x.name.localeCompare(y.name)).map(U);
 if(p==='/api/mode')return{demo:true};
 if(post&&p==='/api/demo/reset'){if(EMPTY_DEFAULT){emptyDemoStore();return{ok:true,message:'Database emptied for clean-slate testing.'}}resetDemoStore();return{ok:true,message:'Demo data reset to clean state.'}}
 if(post&&p==='/api/demo/empty'){emptyDemoStore();return{ok:true,message:'Database completely emptied for from-scratch testing.'}}
 if(post&&p==='/api/demo/switch-role'){
  if(!db.branches.length||!db.members.length||!db.departments.length)resetDemoStore();
  const roleKey=String(b.role||'').trim();
  S.m=null;S.s=null;otps.clear();
  if(roleKey==='super'){
   const st=db.staff.find(x=>x.role==='superadmin'&&x.active)||db.staff[0];
   if(!st)throw E('Super Admin account not found.',404);
   S.s=st.id;
   return{ok:true,role:'super',redirect:'/superadmin/home',label:`${st.full_name} (Super Admin)`};
  }
  if(roleKey==='admin'){
   const st=db.staff.find(x=>x.username==='admin'&&x.role==='admin'&&x.active)||db.staff.find(x=>x.role==='admin'&&x.active);
   if(!st)throw E('Branch Admin account not found.',404);
   S.s=st.id;
   return{ok:true,role:'admin',redirect:'/admin/home',label:`${st.full_name} (${bn(st.branch_id)})`};
  }
  if(roleKey==='dept_head'){
   const m=db.members.find(x=>x.id===1)||db.members.find(x=>{const pe=db.people.find(y=>y.member_id===x.id);return pe&&db.departments.some(d=>d.head_person_id===pe.id||d.assistant_person_id===pe.id)})||db.members[0];
   if(!m)throw E('Department Head member account not found.',404);
   S.m=m.id;
   return{ok:true,role:'dept_head',redirect:'/member/home?p=departments',label:`${m.full_name} (Child Ministries Head)`};
  }
  if(roleKey==='dept_member'){
   const m=db.members.find(x=>x.id===3)||db.members.find(x=>{const pe=db.people.find(y=>y.member_id===x.id);return pe&&!db.departments.some(d=>d.head_person_id===pe.id||d.assistant_person_id===pe.id)})||db.members[0];
   if(!m)throw E('Department Member account not found.',404);
   S.m=m.id;
   return{ok:true,role:'dept_member',redirect:'/member/home?p=departments',label:`${m.full_name} (Child Ministries Member)`};
  }
  throw E('Choose a valid preview role.');
 }
 if(p==='/api/about')return db.profile;
 if(p==='/api/features')return myFeatures(q.unit?+q.unit:null);
 /* ---------- member ---------- */
 if(p==='/api/departments')return featureEnabled('feature.departments',q.unit?+q.unit:null)?DEPTS:[];
 if(p==='/api/member/login'){
  const rawPh=String(b.phone||'').trim();
  const normZm=toE164(rawPh,'ZM');
  const m=db.members.find(x=>{
   const mcc=memberCountry(x),cand=toE164(rawPh,mcc);
   return x.phone===rawPh||(normZm&&x.phone===normZm)||(cand&&x.phone===cand)||(normZm&&toE164(x.phone,mcc)===normZm);
  });
  const lockKey=m?m.phone:(normZm||rawPh);
  if(isLocked(lockKey))throw E('Too many failed attempts. Please wait 15 minutes and try again.',429);
  if(!m||!pwOk('m'+m.id,b.password)){recordFail(lockKey);throw E('Wrong phone number or password.',401)}
  if(!featureEnabled('app.member',m.branch_id))throw E('This app is currently disabled.',403);
  if(featureEnabled('feature.sms',m.branch_id)){
   const code=genOtp(),challenge=Math.random().toString(36).slice(2)+Date.now().toString(36);
   otps.set(challenge,{role:'member',userId:m.id,code,attempts:0,expiresAt:Date.now()+OTP_MS});
   const sr=mockSendSms({to:m.phone,message:formatOtpSms({lang:memberLang(m),code}),kind:'member_otp',branch_id:m.branch_id,by:'member:'+m.phone});
   const sentTo=sr.ok?maskPhone(sr.to||m.phone):maskEmail(db.profile.email);
   return{ok:true,otp_required:true,challenge,sent_to:sentTo,demo_code:code}}
  clearFail(lockKey);S.m=m.id;return{ok:true}}
 if(p==='/api/member/otp'){
  const ch=String(b.challenge||''),entry=otps.get(ch);
  if(!entry||entry.expiresAt<Date.now()||entry.role!=='member')throw E('Verification code expired or invalid.',401);
  if(entry.attempts>=5){otps.delete(ch);throw E('Too many invalid codes. Please sign in again.',401)}
  const m=db.members.find(x=>x.id===entry.userId);
  if(!m)throw E('Wrong phone number or password.',401);
  if(String(b.code||'').trim()!==entry.code){entry.attempts++;recordFail(m.phone);
   if(entry.attempts>=5){otps.delete(ch);throw E('Too many invalid codes. Please sign in again.',401)}
   throw E('Wrong verification code.',401)}
  if(isLocked(m.phone))throw E('Too many failed attempts. Please wait 15 minutes and try again.',429);
  if(!featureEnabled('app.member',m.branch_id))throw E('This app is currently disabled.',403);
  otps.delete(ch);clearFail(m.phone);S.m=m.id;return{ok:true}}
 if(p==='/api/member/logout'){S.m=null;return{ok:true}}
 if(p==='/api/member/register'){
  const br=+b.branch;
  if(!featureEnabled('app.member',br||null))throw E('This app is currently disabled.',403);
  const deptOn=featureEnabled('feature.departments',br||null);
  const dept=deptOn?String(b.department||''):'';
  const bCc=branchCountry(br);
  const rawPh=String(b.phone||'').trim();
  const reqCc=b.country_code?validCountry(b.country_code,bCc):detectPhoneCountry(rawPh,bCc).code;
  const phChk=validateE164(rawPh,reqCc);
  const e164Ph=phChk.ok?phChk.e164:'';
  const mCc=validCountry(b.country_code,phChk.ok?phChk.country.code:reqCc);
  const mLang=validLang(b.preferred_language,branchLang(br));
  const v={name:String(b.name||'').trim(),phone:e164Ph,address:String(b.address||'').trim(),branch:br,birth:String(b.birth||''),marriage:String(b.marriage||'')};
  const err=!v.name?'Please enter your full name.':!phChk.ok?`Enter a valid phone number (${phChk.country.name} ${phChk.country.dial}, e.g. ${phChk.country.sampleMomo}).`:!v.address?'Please enter your home address.':!db.branches.some(x=>x.id===v.branch)?'Please choose your fellowship.':dept&&!DEPTS.includes(dept)?'Please choose a valid department.':String(b.password||'').length<6?'Password must be at least 6 characters.':b.password!==b.password2?'The two passwords do not match.':!okDate(v.birth)||v.birth>D0()||v.birth<'1900-01-01'?'Please enter a valid date of birth.':v.marriage&&(!okDate(v.marriage)||v.marriage>D0()||v.marriage<=v.birth)?'Please enter a valid date of marriage (after your date of birth, not in the future).':!b.agree?'Please accept the Privacy Notice to register.':'';
  if(err)throw E(err);if(db.members.some(x=>x.phone===v.phone))throw E(`This number (${v.phone}) is already registered. Try signing in instead.`);
  const m={id:nid(),branch_id:v.branch,full_name:v.name,phone:v.phone,country_code:mCc,preferred_language:mLang,must_change:false,birth_date:v.birth,marriage_date:v.marriage||null,department:dept||null};db.members.push(m);db.pw['m'+m.id]=b.password;
  const pe=db.people.find(x=>x.branch_id===v.branch&&x.phone===v.phone&&!x.member_id);if(pe)Object.assign(pe,{kind:'member',member_id:m.id,full_name:v.name,address:v.address,country_code:mCc,preferred_language:mLang,department:dept||null});else db.people.push({id:nid(),branch_id:v.branch,full_name:v.name,address:v.address,phone:v.phone,country_code:mCc,preferred_language:mLang,kind:'member',member_id:m.id,notes:'',department:dept||null});return{ok:true}}
 if(p.startsWith('/api/member/')){const me=memberMe(),B=me.branch_id,D=D0(),pe=db.people.find(x=>x.member_id===me.id);
  if(!featureEnabled('app.member',B))throw E('This app is currently disabled.',403);
  const feats=myFeatures(B),cur=branchCur(B),cc=memberCountry(me),unitCc=branchCountry(B),lang=memberLang(me),unitLang=branchLang(B);
  const progs=()=>db.programs.filter(g=>g.active&&(g.branch_id===null||g.branch_id===B)&&(!g.deadline||g.deadline>=D)),unread=()=>feats['member.menu.alerts']?db.notifications.filter(n=>n.member_id===me.id&&!n.is_read).length:0;
  const activeEngagements=()=>feats['feature.engagement_banns']===false?[]:db.engagements.filter(e=>e.status==='active'&&(e.branch_id===null||inSc(kids(e.branch_id),B))).sort((a,c)=>String(c.announcement_date||'').localeCompare(String(a.announcement_date||''))||c.id-a.id).map(e=>({id:e.id,branch_id:e.branch_id,branch_label:e.branch_id?bn(e.branch_id):'Church-Wide',groom_name:e.groom_name,bride_name:e.bride_name,announcement_date:e.announcement_date,banns_days:e.banns_days,notice_text:e.notice_text}));
  const memberDepts=()=>{
   const deptMatch=d=>{
    if(d.branch_id!==null&&d.branch_id!==B)return false;
    if(pe&&(d.head_person_id===pe.id||d.assistant_person_id===pe.id||(d.member_ids||[]).includes(pe.id)))return true;
    if(pe&&(db.rosters||[]).some(r=>r.department_id===d.id&&(r.lead_person_id===pe.id||(r.tasks||[]).some(t=>t.person_id===pe.id))))return true;
    if(me.department){
     const reg=String(me.department).trim().toLowerCase(),dn=String(d.name||'').trim().toLowerCase();
     return dn===reg||dn.includes(reg);
    }
    return false;
   };
   return db.departments.filter(deptMatch);
  };
  if(p==='/api/member/count')return{unread:unread()};
  if(p==='/api/member/home'){
   const myDepts=memberDepts();
   const canManageDepts=!!(pe&&myDepts.some(d=>d.head_person_id===pe.id||d.assistant_person_id===pe.id));
   return{me:{name:me.full_name,phone:me.phone,branch:bn(B),brand:brandText(B),branch_id:B,person_id:pe?.id||null,country_code:cc,unit_country_code:unitCc,currency_code:cur,preferred_language:lang,default_lang:unitLang,mustChange:me.must_change,dept_count:myDepts.length,can_manage_depts:canManageDepts},today:D,unread:unread(),features:feats,modules:modulesFor(B,false),units:db.branches.map(U),
   announcements:feats['feature.announcements']?activeAnnouncements(B,D):[],
   engagements:activeEngagements(),
   programs:feats['member.menu.pledges']?progs():[],
   events:feats['member.menu.events']?db.events.filter(e=>e.event_date>=D&&(e.branch_id===null||e.branch_id===B)).sort((x,y)=>x.event_date.localeCompare(y.event_date)):[],
   pledges:feats['member.menu.pledges']?db.pledges.filter(x=>x.member_id===me.id).map(x=>({id:x.id,title:db.programs.find(g=>g.id===x.program_id).title,amount:x.amount,paid:paidOf(x),currency_code:cur})):[],
   services:feats['feature.self_checkin']?db.services.filter(s=>s.branch_id===B&&s.service_date===D&&s.is_open).map(s=>({id:s.id,type:s.service_type,here:!!pe&&db.attendance.some(a=>a.service_id===s.id&&a.person_id===pe.id)})):[]};
  }
  if(p==='/api/member/departments'){
   const{hydrateDept,hydrateAssignment}=makeDeptHelpers({tag:'member:'+me.id,audit:(a,d)=>log('member:'+me.id,a,d),unitScope:B});
   const myRawDepts=memberDepts();
   const branchEvents=db.events.filter(e=>(e.branch_id===B||e.branch_id===null)&&String(e.event_date||'')>=D);
   const branchPrograms=db.programs.filter(g=>g.active!==false&&(g.branch_id===B||g.branch_id===null)&&(!g.deadline||String(g.deadline)>=D));
   const branchServices=db.services.filter(s=>s.branch_id===B&&String(s.service_date||'')>=D);
   const depts=myRawDepts.map(d=>{
    const hd=hydrateDept(d);
    const isHead=!!(pe&&d.head_person_id===pe.id);
    const isAsst=!!(pe&&d.assistant_person_id===pe.id);
    const canManage=isHead||isAsst;
    const defaultHead=hd.head_name&&hd.head_name!=='Unassigned'?`${hd.head_name} (Head)`:'';
    const defaultAsst=hd.assistant_name&&hd.assistant_name!=='Unassigned'?`${hd.assistant_name} (Assistant)`:'';
    const defaultLeadSummary=[defaultHead,defaultAsst].filter(Boolean).join(' & ')||'Department Leadership';
    const schedMap=new Map();
    for(const r of (hd.rosters||[])){
     const hasExp=!!r.lead_person_id;
     const key=(r.target_type&&r.target_type!=='custom'&&r.target_id)?`${r.target_type}:${r.target_id}`:`roster:${r.id}`;
     schedMap.set(key,{
      id:key,roster_id:r.id,target_type:r.target_type||'custom',target_id:r.target_id||null,
      title:r.day_label||'Scheduled Duty',duty_date:r.duty_date,duty_date_fmt:r.duty_date_fmt||formatDateDDMMYYYY(r.duty_date),
      day_short:r.day_short||formatShortDayDate(r.duty_date),start_time:r.start_time||'09:00',
      has_explicit_lead:hasExp,effective_lead_mode:hasExp?'assigned':'default_leaders',
      assigned_lead_person_id:hasExp?r.lead_person_id:null,assigned_lead_name:hasExp?r.lead_name:null,
      assigned_by:hasExp?(r.assigned_by||'Church Administration'):null,
      default_lead_summary:defaultLeadSummary,default_head_name:hd.head_name||'Unassigned',default_assistant_name:hd.assistant_name||'Unassigned',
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
      default_lead_summary:defaultLeadSummary,default_head_name:hd.head_name||'Unassigned',default_assistant_name:hd.assistant_name||'Unassigned',
      tasks:[]
     });
    };
    for(const ev of branchEvents)pushFallbackTarget('event',ev.id,ev.title,ev.event_date,ev.event_time,ev.location);
    for(const pr of branchPrograms)pushFallbackTarget('program',pr.id,pr.title,pr.start_date||pr.deadline||D,pr.start_time,pr.location);
    for(const sv of branchServices)pushFallbackTarget('service',sv.id,`${sv.service_type} (${bn(B)})`,sv.service_date,sv.service_time,bn(B));
    const duty_schedule=[...schedMap.values()].sort((x,y)=>String(x.duty_date||'').localeCompare(String(y.duty_date||''))||String(x.start_time||'').localeCompare(String(y.start_time||'')));
    const safeFellow=(hd.fellow_members||[]).map(fm=>({
     person_id:fm.person_id,full_name:fm.full_name,is_head:!!fm.is_head,is_assistant:!!fm.is_assistant,
     role:fm.is_head?'Department Head':(fm.is_assistant?'Assistant Head':'Department Member'),
     country_code:fm.country_code,preferred_language:fm.preferred_language,branch_label:fm.branch_label,
     ...(canManage?{phone:fm.phone,email:fm.email}:{})
    }));
    const safeRosters=(hd.rosters||[]).map(r=>({
     ...r,
     lead_phone:canManage?r.lead_phone:null,lead_raw_phone:null,lead_email:null,
     tasks:(r.tasks||[]).map(tk=>({id:tk.id,person_id:tk.person_id||null,full_name:tk.full_name,task_title:tk.task_title,reporting_time:tk.reporting_time||''}))
    }));
    return{...hd,fellow_members:safeFellow,recipients:canManage?hd.recipients:safeFellow,rosters:safeRosters,duty_schedule,my_role:isHead?'head':(isAsst?'assistant':'member'),is_head:isHead,is_assistant:isAsst,can_manage_roster:canManage};
   });
   const deptIds=new Set(depts.map(d=>d.id));
   const canManageAny=depts.some(d=>d.can_manage_roster);
   const allowedPersonIds=new Set();
   for(const d of depts){for(const rec of d.fellow_members||[]){if(rec.person_id)allowedPersonIds.add(rec.person_id)}}
   const scopedPeople=canManageAny?db.people.filter(x=>x.branch_id===B||allowedPersonIds.has(x.id)).map(x=>({id:x.id,full_name:x.full_name,branch_id:x.branch_id,bn:bn(x.branch_id),phone:x.phone||'',country_code:validCountry(x.country_code,branchCountry(x.branch_id)),preferred_language:personLang(x)})):[];
   const targets=canManageAny?[
    ...db.events.filter(e=>e.branch_id===B||e.branch_id===null).map(e=>({target_type:'event',target_id:e.id,title:e.title,start_date:e.event_date,start_time:e.event_time||'09:00',branch_id:e.branch_id})),
    ...db.programs.filter(g=>g.branch_id===B||g.branch_id===null).map(g=>({target_type:'program',target_id:g.id,title:g.title,start_date:g.start_date||g.deadline||D,start_time:g.start_time||'09:00',branch_id:g.branch_id})),
    ...db.services.filter(s=>s.branch_id===B).map(s=>({target_type:'service',target_id:s.id,title:`${s.service_type} (${bn(B)})`,start_date:s.service_date,start_time:s.service_time||'09:00',branch_id:s.branch_id}))
   ]:[];
   const schedules=db.duty_assignments.filter(a=>deptIds.has(a.department_id)).map(a=>hydrateAssignment(a)).filter(Boolean).map(s=>canManageAny?s:{...s,recipients:undefined});
   const dispatches=db.dept_dispatches.filter(x=>x.department_id&&deptIds.has(x.department_id)).slice(0,30);
   return{
    me:{id:me.id,person_id:pe?.id||null,name:me.full_name,branch_id:B,branch:bn(B),country_code:cc,preferred_language:lang,can_manage_any:canManageAny},
    today:D,
    departments:depts,
    targets,
    people:scopedPeople,
    schedules,
    dispatches,
    smsEnabled:featureEnabled('feature.sms',B),
    deptSmsSettings:db.dept_sms_settings||{enabled:true,dispatchTime:'09:00'}
   };
  }
  if(p==='/api/member/department-roster'&&post){
   if(!pe)throw E('Your member profile is not linked to a branch directory record.',403);
   const memAudit=(a,detail)=>log('member:'+me.id,a,detail);
   const{hydrateRoster,hydrateDept,dispatchAssignment}=makeDeptHelpers({tag:'member:'+me.id,audit:memAudit,unitScope:B});
   let targetDept=null;
   if(b.a==='roster_save'){targetDept=db.departments.find(d=>d.id===+b.department_id)}
   else if(b.a==='roster_copy'){const src=db.rosters.find(r=>r.id===+b.source_id);targetDept=src&&db.departments.find(d=>d.id===src.department_id)}
   else if(b.a==='roster_delete'){const r=db.rosters.find(x=>x.id===+b.id);targetDept=r&&db.departments.find(d=>d.id===r.department_id)}
   else if(b.a==='simulate_sms'||b.a==='trigger_sms'){const a=db.duty_assignments.find(x=>x.id===+b.id);targetDept=a&&db.departments.find(d=>d.id===a.department_id)}
   else throw E('Bad request');
   if(!targetDept)throw E('Department or roster record not found.',404);
   if(targetDept.branch_id!==null&&targetDept.branch_id!==B)throw E('You can only manage duty rosters in your own branch or centre.',403);
   const isHead=targetDept.head_person_id===pe.id,isAsst=targetDept.assistant_person_id===pe.id;
   if(!isHead&&!isAsst)throw E('Only the Department Head or Assistant Department Head can manage this duty roster.',403);
   const roleTitle=isHead?'Department Head':'Assistant Head';
   const assignedBy=`${me.full_name} (${roleTitle})`;
   const deptAllowedIds=new Set([...(targetDept.member_ids||[]),...(targetDept.head_person_id?[targetDept.head_person_id]:[]),...(targetDept.assistant_person_id?[targetDept.assistant_person_id]:[])].map(Number).filter(Boolean));
   const allowedPerson=pid=>{const x=db.people.find(y=>y.id===pid);return x&&(x.branch_id===B||deptAllowedIds.has(x.id))?x:null};
   if(b.a==='roster_save'){
    const dt=String(b.duty_date||'').trim();if(!okDate(dt))throw E('Choose a valid duty date.');
    const tm=String(b.start_time||'09:00').slice(0,5);if(!/^\d{2}:\d{2}$/.test(tm))throw E('Enter a valid start time (HH:MM).');
    const tType=['event','program','service','custom'].includes(b.target_type)?b.target_type:'custom';
    const tId=b.target_id?+b.target_id:null;
    const dayLabel=String(b.day_label||'').trim().slice(0,120)||'Scheduled Duty';
    const lead=allowedPerson(+b.lead_person_id);
    if(!lead){
     if(db.people.some(x=>x.id===+b.lead_person_id))throw E('You can only assign a Duty Lead from your own branch or department.',403);
     throw E('Choose the Person in Charge for this duty day.');
    }
    const rawTasks=Array.isArray(b.tasks)?b.tasks:[];
    const cleanTasks=[];
    for(const t of rawTasks){
     const pid=+t.person_id;if(!pid)continue;
     const tPe=allowedPerson(pid);
     if(!tPe){
      if(db.people.some(x=>x.id===pid))throw E('You can only assign tasks to members of your own branch or department.',403);
      continue;
     }
     const title=String(t.task_title||'').trim().slice(0,200);if(!title)continue;
     const rep=String(t.reporting_time||'').trim().slice(0,5);
     if(rep&&!/^\d{2}:\d{2}$/.test(rep))throw E('Enter a valid arrival time (HH:MM) or leave it blank.');
     cleanTasks.push({id:t.id?+t.id:nid(),person_id:tPe.id,task_title:title,reporting_time:rep});
    }
    if(!cleanTasks.length)throw E('Add at least one member duty assignment for this day.');
    const notes=String(b.notes||'').trim().slice(0,400);
    const ex=(b.id?db.rosters.find(r=>r.id===+b.id&&r.department_id===targetDept.id):null)||db.rosters.find(r=>r.department_id===targetDept.id&&r.duty_date===dt&&r.target_type===tType&&Number(r.target_id||0)===Number(tId||0));
    if(ex){
     Object.assign(ex,{duty_date:dt,day_label:dayLabel,target_type:tType,target_id:tId,start_time:tm,lead_person_id:lead.id,assigned_by:assignedBy,assigned_by_role:roleTitle,notes,tasks:cleanTasks});
     memAudit('dept_roster_updated_by_lead',`${targetDept.name} · ${dt} (${dayLabel}) · Lead: ${lead.full_name} · ${cleanTasks.length} task(s) · by ${assignedBy}`);
     return{ok:true,id:ex.id,roster:hydrateRoster(ex),department:hydrateDept(targetDept),message:`Duty roster updated for ${formatDateDDMMYYYY(dt)} (${assignedBy}).`};
    }
    const row={id:nid(),department_id:targetDept.id,branch_id:targetDept.branch_id,duty_date:dt,day_label:dayLabel,target_type:tType,target_id:tId,start_time:tm,lead_person_id:lead.id,assigned_by:assignedBy,assigned_by_role:roleTitle,notes,tasks:cleanTasks};
    db.rosters.push(row);
    memAudit('dept_roster_updated_by_lead',`${targetDept.name} · ${dt} (${dayLabel}) · Lead: ${lead.full_name} · ${cleanTasks.length} task(s) · by ${assignedBy}`);
    return{ok:true,id:row.id,roster:hydrateRoster(row),department:hydrateDept(targetDept),message:`Duty roster saved for ${formatDateDDMMYYYY(dt)} (${assignedBy}).`};
   }
   if(b.a==='roster_copy'){
    const src=db.rosters.find(r=>r.id===+b.source_id&&r.department_id===targetDept.id);if(!src)throw E('Source roster not found.',404);
    const dt=String(b.target_date||'').trim();if(!okDate(dt))throw E('Choose a valid target date.');
    const tm=String(b.start_time||src.start_time||'09:00').slice(0,5);if(!/^\d{2}:\d{2}$/.test(tm))throw E('Enter a valid start time (HH:MM).');
    const tType=b.target_type&&['event','program','service','custom'].includes(b.target_type)?b.target_type:'custom';
    const tId=b.target_id?+b.target_id:null;
    const dayLabel=String(b.day_label||src.day_label||'Scheduled Duty').trim().slice(0,120);
    const clonedTasks=(src.tasks||[]).map(t=>({...t,id:nid()}));
    const ex=db.rosters.find(r=>r.department_id===targetDept.id&&r.duty_date===dt&&r.target_type===tType&&Number(r.target_id||0)===Number(tId||0));
    if(ex){
     Object.assign(ex,{day_label:dayLabel,start_time:tm,lead_person_id:src.lead_person_id,assigned_by:assignedBy,assigned_by_role:roleTitle,notes:src.notes||'',tasks:clonedTasks});
     memAudit('dept_roster_updated_by_lead',`Copied ${targetDept.name}: ${src.duty_date} -> ${dt} · by ${assignedBy}`);
     return{ok:true,id:ex.id,roster:hydrateRoster(ex),message:`Roster copied to ${formatDateDDMMYYYY(dt)} (${assignedBy}).`};
    }
    const copy={id:nid(),department_id:targetDept.id,branch_id:targetDept.branch_id,duty_date:dt,day_label:dayLabel,target_type:tType,target_id:tId,start_time:tm,lead_person_id:src.lead_person_id,assigned_by:assignedBy,assigned_by_role:roleTitle,notes:src.notes||'',tasks:clonedTasks};
    db.rosters.push(copy);
    memAudit('dept_roster_updated_by_lead',`Copied ${targetDept.name}: ${src.duty_date} -> ${dt} · by ${assignedBy}`);
    return{ok:true,id:copy.id,roster:hydrateRoster(copy),message:`Roster copied to ${formatDateDDMMYYYY(dt)} (${assignedBy}).`};
   }
   if(b.a==='roster_delete'){
    const r=db.rosters.find(x=>x.id===+b.id&&x.department_id===targetDept.id);if(!r)throw E('Roster not found.',404);
    db.rosters=db.rosters.filter(x=>x!==r);
    memAudit('dept_roster_updated_by_lead',`Deleted ${targetDept.name} · ${r.duty_date} (${r.day_label}) · by ${assignedBy}`);
    return{ok:true,message:'Duty roster day removed.'};
   }
   if(b.a==='simulate_sms'||b.a==='trigger_sms'){
    const a=db.duty_assignments.find(x=>x.id===+b.id&&x.department_id===targetDept.id);
    if(!a)throw E('Duty assignment not found.',404);
    const res=dispatchAssignment(a,{simulated:b.a==='simulate_sms',by:assignedBy});
    memAudit('dept_roster_updated_by_lead',`SMS ${b.a==='simulate_sms'?'preview':'dispatch'} for ${targetDept.name} · ${res.dispatch.target_title} · by ${assignedBy}`);
    return{ok:true,preview:res,message:`${b.a==='simulate_sms'?'Previewed':'Sent'} ${res.dispatch.cadence_kind==='urgent_30m'?'Final 30-Min Alert':'2-Day Reminder'} for ${res.dispatch.department_name} (${res.dispatch.recipients_count} recipients).`};
   }
  }
  if(p==='/api/member/profile'&&post){
   if(!feats['member.menu.account'])throw E('Account settings are currently disabled.',403);
   const nextCc=b.country_code?validCountry(b.country_code,cc):cc;
   const nextLang=b.preferred_language?validLang(b.preferred_language,lang):lang;
   let nextPh=me.phone;
   if(b.phone!==undefined&&String(b.phone||'').trim()){
    const chk=validateE164(b.phone,nextCc);
    if(!chk.ok)throw E(chk.error);
    if(db.members.some(x=>x.id!==me.id&&x.phone===chk.e164))throw E(`This number (${chk.e164}) is already registered.`);
    nextPh=chk.e164;
   }
   Object.assign(me,{country_code:nextCc,preferred_language:nextLang,phone:nextPh});
   if(pe)Object.assign(pe,{country_code:nextCc,preferred_language:nextLang,phone:nextPh});
   log('member:'+me.id,'member_profile_updated',`${nextCc} · ${nextLang} · ${nextPh}`);
   return{ok:true,country_code:nextCc,preferred_language:nextLang,phone:nextPh,message:'Preferences saved.'}}
  if(p==='/api/member/engagement-feedback'){
   if(feats['feature.engagement_banns']===false)throw E('Engagement notices and confidential feedback are currently disabled.',403);
   const eng=db.engagements.find(e=>e.id===+b.engagement_id&&e.status==='active'&&(e.branch_id===null||inSc(kids(e.branch_id),B)));
   if(!eng)throw E('Engagement notice not found.',404);
   const txt=String(b.message||'').trim().slice(0,2000);
   if(!txt)throw E('Please enter your confidential message before submitting.');
   const row={id:nid(),engagement_id:eng.id,branch_id:eng.branch_id??B,submitted_by_person_id:pe?.id||null,submitted_by_member_id:me.id,submitted_by_name:me.full_name,submitted_by_phone:me.phone,is_confidential:!!b.is_confidential,message:txt,status:'new',reviewed_by:null,reviewed_at:null,created_at:new Date().toISOString()};
   db.engagement_feedback.unshift(row);
   return{ok:true,id:row.id,message:'Confidential message received by church leadership. Thank you.'};
  }
  if(p==='/api/member/giving'){
   if(!feats['feature.receipts'])throw E('Receipts and statements are currently disabled.',403);
   const yr=/^\d{4}$/.test(q.year||'')?+q.year:+D.slice(0,4);
   const ppMap=new Map(db.payments.filter(x=>x.offering_id).map(x=>[x.offering_id,x]));
   const txMap=new Map(db.online_transactions.filter(x=>x.offering_id&&x.status==='succeeded').map(x=>[x.offering_id,x]));
   const mVariants=new Set(phoneSearchVariants(me.phone,cc));
   const list=db.offerings.filter(x=>x.member_id===me.id||(x.sender&&mVariants.has(x.sender))).map(x=>{
    const d=String(x.created_at||'').slice(0,10),tx=txMap.get(x.id);
    return{id:x.id,receipt_no:x.receipt_no,date:d,created_at:x.created_at,branch:bn(x.branch_id),brand:x.branch_id===B?brandText(B):bn(x.branch_id),
     country_code:branchCountry(x.branch_id),currency_code:branchCur(x.branch_id),
     type:x.type,category:x.category,amount:+x.amount,sender:x.sender||me.full_name,recorded_by:x.recorded_by||'',
     note:x.note||'',voided:!!x.voided,void_reason:x.void_reason||'',is_pledge:ppMap.has(x.id),
     flw_ref:tx?.flw_ref||x.reference||null,payment_method:tx?.payment_method||null,account_masked:tx?.account_masked||null,
     provider_fee:tx?.provider_fee??null,vat_fee:tx?.vat_fee??null,dev_fee:tx?.dev_fee??null,total_charged:tx?.total_charged??null,net_settled:tx?.net_settled??null};
   });
   list.sort((a,c)=>String(c.created_at||'').localeCompare(String(a.created_at||'')));
   const years=[...new Set([+D.slice(0,4),...list.map(x=>+String(x.date||'').slice(0,4)).filter(Boolean)])].sort((a,c)=>c-a);
   const rows=list.filter(x=>!x.voided&&String(x.date||'').startsWith(String(yr)));
   const byType={},byMethod={physical:0,digital:0};let total=0;
   for(const r of rows){total+=r.amount;byType[r.category]=(byType[r.category]||0)+r.amount;byMethod[r.type]=(byMethod[r.type]||0)+r.amount}
   return{receipts:list,statement:{year:yr,years,rows,byType,byMethod,total,currency_code:cur,member:{full_name:me.full_name,phone:me.phone,branch:bn(B),brand:brandText(B),country_code:cc,preferred_language:lang,currency_code:cur},profile:db.profile},features:feats,modules:modulesFor(B,false),units:db.branches.map(U)}}
  if(p==='/api/member/online-giving'){
   const brId=b.branch_id?+b.branch_id:B;
   if(!db.branches.some(x=>x.id===brId))throw E('Choose a valid church unit.');
   if(!featureEnabled('stub.mobile_money',brId))throw E('Online Giving Gateway is currently disabled.',403);
   if(!post){return{enabled:true,units:db.branches.map(U),methods:ONLINE_PAYMENT_METHODS,txs:db.online_transactions.filter(x=>x.member_id===me.id).slice(0,30)}}
   const method=String(b.payment_method||'').trim();
   if(!ONLINE_PAYMENT_METHODS.some(m=>m.id===method))throw E('Choose a valid payment method.');
   const gift=Math.round(parseFloat(b.gift_amount)*100)/100;
   if(!(gift>0&&gift<1e7))throw E('Enter a valid gift amount.');
   const tCc=branchCountry(brId),tCur=branchCur(brId);
   let acctMasked='';
   if(method==='card'){
    const brand=['Visa','Mastercard'].includes(String(b.card_brand||'').trim())?String(b.card_brand).trim():'Visa';
    const last4=String(b.card_last4||'').replace(/\D/g,'').slice(-4);
    const exp=String(b.card_expiry||'').trim();
    if(last4.length!==4)throw E('Enter the last 4 digits of your card.');
    if(!/^(0[1-9]|1[0-2])\/\d{2}$/.test(exp))throw E('Enter a valid card expiry (MM/YY).');
    acctMasked=`${brand} •••• ${last4} (${exp})`;
   }else{
    const pCc=validCountry(b.phone_country_code,tCc);
    const chk=validateE164(b.phone||me.phone,pCc);
    if(!chk.ok)throw E(chk.error);
    acctMasked=maskPhone(chk.e164);
   }
   const pledgeId=b.pledge_id?+b.pledge_id:null;
   let pl=null,pr=null;
   if(pledgeId){
    pl=db.pledges.find(x=>x.id===pledgeId&&x.member_id===me.id);
    if(!pl)throw E('Selected pledge was not found.',404);
    if(balOf(pl)<=0)throw E('That pledge is already fully paid.');
    pr=db.programs.find(g=>g.id===pl.program_id);
   }
   const fees=computeOnlineGivingFees(gift,b.giver_covers_fees!==false);
   const cat=pr?pr.title:(['Tithe','Offering','Thanksgiving','Seed','Building Fund'].includes(b.category)?b.category:'Offering');
   const flwRef=`FLW-KHI-${D.slice(0,4)}${String(nid()).padStart(4,'0')}`;
   if(b.simulate==='fail'){
    const txFail={id:nid(),branch_id:brId,member_id:me.id,pledge_id:pledgeId,category:cat,payment_method:method,account_masked:acctMasked,flw_ref:flwRef,currency_code:tCur,gift_amount:fees.giftAmount,provider_fee:fees.providerFee,vat_fee:fees.vatFee,dev_fee:fees.devFee,giver_covers_fees:fees.giverCoversFees,total_charged:fees.totalCharged,net_settled:fees.netSettled,status:'failed',receipt_no:null,offering_id:null,created_by:'member:'+me.id,created_at:new Date().toISOString()};
    db.online_transactions.unshift(txFail);
    log('member:'+me.id,'online_giving_failed',`${flwRef} ${money(fees.giftAmount,tCur)} (${method})`);
    return{ok:false,status:'failed',transaction:txFail,message:`Payment ${flwRef} failed / declined in gateway simulation. No offering was recorded.`};
   }
   let off=null,receiptNo=null;
   if(pl){
    const paidRes=pay(pl,fees.giftAmount,'flutterwave','digital');
    if(!paidRes)throw E('That pledge is already fully paid.');
    receiptNo=paidRes.receipt_no;
    off=db.offerings.find(x=>x.receipt_no===receiptNo)||null;
    if(off)off.reference=flwRef;
   }else{
    off=o(nid(),brId,'digital',cat,fees.giftAmount,me.full_name,`Online (${ONLINE_PAYMENT_METHODS.find(m=>m.id===method)?.label||method}) · ${flwRef}`,'flutterwave',0,{member_id:me.id,reference:flwRef});
    db.offerings.unshift(off);
    receiptNo=off.receipt_no;
   }
   const tx={id:nid(),branch_id:brId,member_id:me.id,pledge_id:pledgeId,category:cat,payment_method:method,account_masked:acctMasked,flw_ref:flwRef,currency_code:tCur,gift_amount:fees.giftAmount,provider_fee:fees.providerFee,vat_fee:fees.vatFee,dev_fee:fees.devFee,giver_covers_fees:fees.giverCoversFees,total_charged:fees.totalCharged,net_settled:fees.netSettled,status:'succeeded',receipt_no:receiptNo,offering_id:off?.id||null,created_by:'member:'+me.id,created_at:new Date().toISOString()};
   db.online_transactions.unshift(tx);
   notify(me.id,`Online ${cat} gift of ${money(fees.giftAmount,tCur)} received (Ref: ${flwRef}, Receipt: ${receiptNo}).`);
   if(me.phone&&featureEnabled('feature.sms',brId)){
    const smsTxt=formatReceiptSms({lang,kind:pl?'pledge':'offering',receiptNo,category:cat,amountStr:money(fees.giftAmount,tCur),programTitle:pr?.title})+` [${flwRef}]`;
    mockSendSms({to:me.phone,message:smsTxt,kind:'online_receipt',branch_id:brId,by:'flutterwave',lang,recipient_name:me.full_name});
   }
   log('member:'+me.id,'online_giving_succeeded',`${flwRef} ${money(fees.giftAmount,tCur)} (${method}, net ${money(fees.netSettled,tCur)})`);
   return{ok:true,status:'succeeded',transaction:tx,receipt:{id:off?.id||tx.id,receipt_no:receiptNo,date:D,created_at:tx.created_at,branch:bn(brId),brand:brandText(brId),country_code:tCc,currency_code:tCur,type:'digital',category:cat,amount:fees.giftAmount,sender:me.full_name,recorded_by:'Flutterwave Gateway',note:`${ONLINE_PAYMENT_METHODS.find(m=>m.id===method)?.label||method} · ${acctMasked}`,flw_ref:flwRef,provider_fee:fees.providerFee,vat_fee:fees.vatFee,dev_fee:fees.devFee,total_charged:fees.totalCharged,net_settled:fees.netSettled},message:`Thank you! Online payment confirmed (${receiptNo}).`}}
  if(p==='/api/member/alerts'){if(!feats['member.menu.alerts'])throw E('Alerts are currently disabled.',403);const items=db.notifications.filter(n=>n.member_id===me.id).slice(0,50).map(n=>({...n}));db.notifications.forEach(n=>{if(n.member_id===me.id)n.is_read=true});return{items}}
  if(p==='/api/member/checkin'){if(!feats['feature.self_checkin'])throw E('Self check-in is currently disabled.',403);const s=db.services.find(x=>x.id===+b.id&&x.branch_id===B&&x.service_date===D&&x.is_open);if(!s||!pe)throw E('This service is not open for check-in.');if(!db.attendance.some(a=>a.service_id===s.id&&a.person_id===pe.id))db.attendance.push({service_id:s.id,person_id:pe.id,via:'self'});return{ok:true,message:'You are checked in. God bless you!'}}
  if(p==='/api/member/pledge'){if(!feats['member.menu.pledges'])throw E('Pledges are currently disabled.',403);const a=Math.round(parseFloat(b.amount)*100)/100,g=progs().find(x=>x.id===+b.program);if(!g||!(a>=1&&a<1e7))throw E('Choose a program and enter a valid amount.');
   let pl=db.pledges.find(x=>x.member_id===me.id&&x.program_id===g.id);if(pl)pl.amount+=a;else db.pledges.push(pl={id:nid(),member_id:me.id,program_id:g.id,amount:a});return{ok:true,message:`Thank you! Your pledge to ${g.title} is now ${money(pl.amount,cur)}.`}}
  if(p==='/api/member/password'){if(!feats['member.menu.account'])throw E('Account settings are currently disabled.',403);const n=String(b.new||'');if(n.length<6||n!==b.new2)throw E('New passwords must match and be 6+ characters.');if(!pwOk('m'+me.id,b.old))throw E('Current password is wrong.');db.pw['m'+me.id]=n;me.must_change=false;return{ok:true,message:'Password changed.'}}}
 /* ---------- staff ---------- */
 if(p==='/api/staff/login'){const un=String(b.username||'').trim().toLowerCase(),role=b.app==='superadmin'?'superadmin':b.app==='admin'?'admin':'secretary',s=db.staff.find(x=>x.username.toLowerCase()===un&&x.role===role&&x.active),k='s:'+un;
  if(isLocked(k))throw E('Too many failed attempts. Please wait 15 minutes or ask the Super Admin to unlock.',429);
  if(!s||!pwOk('s'+s.id,b.password)){recordFail(k);throw E('Invalid login or account disabled.',401)}
  if(!featureEnabled('app.'+role,s.branch_id||null))throw E('This app is currently disabled.',403);
  if(featureEnabled('feature.login_otp',s.branch_id||null)){
   const code=genOtp(),challenge=Math.random().toString(36).slice(2)+Date.now().toString(36);
   otps.set(challenge,{role,userId:s.id,code,attempts:0,expiresAt:Date.now()+OTP_MS});
   let sentTo=null;
   if(featureEnabled('feature.sms',s.branch_id||null)&&s.phone){
    const sLang=validLang(s.preferred_language,s.branch_id?branchLang(s.branch_id):(sanitizeIntl(db.intl).defaultLang||'en'));
    const sr=mockSendSms({to:s.phone,message:formatOtpSms({lang:sLang,code}),kind:'staff_otp',branch_id:s.branch_id||null,by:role+':'+s.username});
    if(sr.ok)sentTo=maskPhone(sr.to||s.phone)}
   if(!sentTo)sentTo=maskEmail(s.email||db.profile.email);
   return{ok:true,otp_required:true,challenge,sent_to:sentTo,demo_code:code}}
  clearFail(k);S.s=s.id;log(role+':'+s.username,'login');return{ok:true}}
 if(p==='/api/staff/first-time-setup'){
  const role=b.app==='superadmin'||!b.app?'superadmin':b.app==='admin'?'admin':'secretary';
  if(role!=='superadmin')throw E('First-time setup is only available for Super Admin.',403);
  const un=String(b.username||'').trim().toLowerCase();
  const s=un
   ?db.staff.find(x=>x.role==='superadmin'&&x.active&&x.username.toLowerCase()===un)
   :db.staff.filter(x=>x.role==='superadmin'&&x.active).sort((a,c)=>((c.must_change_password||!pwOf('s'+c.id))?1:0)-((a.must_change_password||!pwOf('s'+a.id))?1:0))[0];
  if(!s)throw E('Super Admin account not found.',403);
  const hasPw=!!pwOf('s'+s.id);
  if(hasPw&&!s.must_change_password)throw E('Setup already completed — please sign in with your password',403);
  if(!featureEnabled('app.superadmin',s.branch_id||null))throw E('This app is currently disabled.',403);
  s.must_change_password=true;
  clearFail('s:'+s.username.toLowerCase());
  S.s=s.id;
  log('superadmin:'+s.username,'first_time_setup');
  return{ok:true,must_change_password:true,username:s.username}}
 if(p==='/api/staff/otp'){
  const ch=String(b.challenge||''),entry=otps.get(ch);
  if(!entry||entry.expiresAt<Date.now()||!['secretary','admin','superadmin'].includes(entry.role))throw E('Verification code expired or invalid.',401);
  if(entry.attempts>=5){otps.delete(ch);throw E('Too many invalid codes. Please sign in again.',401)}
  const st=db.staff.find(x=>x.id===entry.userId&&x.active&&x.role===entry.role);
  if(!st)throw E('Invalid login or account disabled.',401);
  if(String(b.code||'').trim()!==entry.code){entry.attempts++;recordFail('s:'+st.username.toLowerCase());
   if(entry.attempts>=5){otps.delete(ch);throw E('Too many invalid codes. Please sign in again.',401)}
   throw E('Wrong verification code.',401)}
  const k='s:'+st.username.toLowerCase();
  if(isLocked(k))throw E('Too many failed attempts. Please wait 15 minutes or ask the Super Admin to unlock.',429);
  if(!featureEnabled('app.'+st.role,st.branch_id||null))throw E('This app is currently disabled.',403);
  otps.delete(ch);clearFail(k);S.s=st.id;log(st.role+':'+st.username,'login_otp');return{ok:true}}
 if(p==='/api/staff/logout'){S.s=null;return{ok:true}}
 if(p.startsWith('/api/staff/')){const me=staffMe('secretary'),B=me.branch_id,by=me.username,tag='secretary:'+by;
  if(!featureEnabled('app.secretary',B))throw E('This app is currently disabled.',403);
  const feats=myFeatures(B),fOn=k=>feats[k]!==false,cur=branchCur(B),cc=branchCountry(B),lang=branchLang(B),myLang=validLang(me.preferred_language,lang);
  const grantor=me.delegated_by?db.staff.find(x=>x.id===me.delegated_by):null;
  const effPrivs=effectiveSecretaryPrivileges(me,grantor);
  const canSec=k=>effPrivs.includes(k),needSec=k=>{if(!canSec(k))throw E('You do not have permission for that.',403)};
  const canVoid=me.slot==='main'||canSec('void'),canBasicReports=me.slot==='main'||canSec('reports'),canFullReports=canSec('reports');
  const delegatedByName=effPrivs.length?(me.delegated_by_name||grantor?.full_name||'Branch Admin'):null;
  const unitObj=branchOf(B)?U(branchOf(B)):null,unitList=unitObj?[unitObj]:[];
  const audit=(action,detail='')=>log(tag,action,detail);
  const sum=(arr,fn)=>arr.reduce((a,x)=>a+fn(x),0);
  if(p==='/api/staff/feed')return feed(B);
  if(p==='/api/staff/profile'&&post){
   if(b.preferred_language!==undefined)me.preferred_language=validLang(b.preferred_language,myLang);
   if(b.country_code!==undefined)me.country_code=validCountry(b.country_code,cc);
   log(tag,'staff_lang_updated',`${me.country_code||cc} · ${me.preferred_language||myLang}`);
   return{ok:true,preferred_language:me.preferred_language||myLang,country_code:me.country_code||cc,message:'Preferences saved.'}}
  if(p==='/api/staff/home')return{me:{name:me.full_name,branch:bn(B),brand:brandText(B),country_code:cc,unit_country_code:cc,currency_code:cur,preferred_language:myLang,default_lang:lang,slot:me.slot,canVoid,canBasicReports,canFullReports,privileges:effPrivs,delegated_by_name:delegatedByName,delegable:SECRETARY_DELEGABLE},features:feats,threshold:db.threshold,
   announcements:fOn('feature.announcements')?activeAnnouncements(B,D0()):[],
   approvals:canVoid&&fOn('feature.two_step_approval')?db.approvals.filter(r=>r.branch_id===B&&r.status==='pending').map(r=>({...r,currency_code:cur,isMine:r.requested_by===tag})):[],...feed(B),owing:owing(B)};
  if(p==='/api/staff/receipt'){if(!fOn('feature.receipts'))throw E('Receipts are currently disabled.',403);
   const row=db.offerings.find(x=>x.id===+q.id&&x.branch_id===B);if(!row)throw E('Receipt not found.',404);
   return{receipt:{...row,amount:+row.amount,branch:bn(B),brand:brandText(B),country_code:cc,currency_code:cur,default_lang:lang,date:String(row.created_at||'').slice(0,10)},church:db.profile}}
  if(p==='/api/staff/cash'){const a=Math.round(parseFloat(b.amount)*100)/100;if(!(a>0&&a<1e7))throw E('Enter a valid amount.');const cat=['Offering','Tithe','Seed','Thanksgiving','Building Fund'].includes(b.category)?b.category:'Offering';
   const senderStr=String(b.sender||'').trim()||null;let midLink=b.member_id?+b.member_id:null,memPhone=null,recLang=lang;
   if(!midLink&&senderStr){const ph=toE164(senderStr,cc);if(ph){const mm=db.members.find(x=>x.branch_id===B&&(x.phone===ph||x.phone===senderStr||toE164(x.phone,memberCountry(x))===ph));if(mm){midLink=mm.id;memPhone=mm.phone;recLang=memberLang(mm)}}}
   else if(midLink){const mm=db.members.find(x=>x.id===midLink);if(mm){memPhone=mm.phone;recLang=memberLang(mm)}}
   if(!memPhone&&b.phone){memPhone=smsPhone(b.phone,cc);if(memPhone){const pm=db.members.find(x=>x.phone===memPhone)||db.people.find(x=>x.phone===memPhone);if(pm)recLang=pm.member_id!==undefined?memberLang(pm):personLang(pm)}}
   if(!memPhone&&senderStr)memPhone=smsPhone(senderStr,cc);
   const row=o(nid(),B,'physical',cat,a,senderStr,String(b.note||'').trim()||null,by,0,midLink?{member_id:midLink}:{});
   db.offerings.unshift(row);log(tag,'record_physical',money(a,cur)+' '+cat+' ('+row.receipt_no+')');
   if(memPhone&&featureEnabled('feature.sms',B)){
    const smsTxt=formatReceiptSms({lang:recLang,kind:'offering',receiptNo:row.receipt_no,category:cat,amountStr:money(a,cur)});
    mockSendSms({to:memPhone,message:smsTxt,kind:'receipt',branch_id:B,by:tag});
   }
   return{ok:true,id:row.id,receipt_no:row.receipt_no,currency_code:cur,message:'Recorded '+money(a,cur)+'.'}}
  if(p==='/api/staff/pledge-payment'){const pl=db.pledges.find(x=>x.id===+b.pledge),a=Math.round(parseFloat(b.amount)*100)/100,mm=pl?db.members.find(m=>m.id===pl.member_id):null,pr=pl?db.programs.find(g=>g.id===pl.program_id):null;if(!pl||mm?.branch_id!==B)throw E('Choose a pledge from your fellowship.');if(!(a>0))throw E('Enter a valid amount.');
   const res=pay(pl,a,by,'physical');if(!res)throw E('Nothing to record: that pledge is already fully paid.');
   if(mm?.phone&&featureEnabled('feature.sms',B)){
    const smsTxt=formatReceiptSms({lang:memberLang(mm),kind:'pledge',receiptNo:res.receipt_no,amountStr:money(res.amount,cur),programTitle:pr?.title});
    mockSendSms({to:mm.phone,message:smsTxt,kind:'receipt',branch_id:B,by:tag});
   }
   return{ok:true,receipt_no:res.receipt_no,currency_code:cur,message:'Pledge payment of '+money(res.amount,cur)+' recorded.'}}
  if(p==='/api/staff/void'){if(!canVoid)throw E('Only the Main Secretary or a delegated Secretary can void entries.',403);
   const reason=String(b.reason||'').trim();if(!reason)throw E('Please enter a reason.');
   const row=db.offerings.find(x=>x.id===+b.id&&x.branch_id===B&&!x.voided);if(!row)throw E('Cannot void this entry.');
   if(fOn('feature.two_step_approval')&&row.amount>=db.threshold){
    if(db.approvals.some(x=>x.offering_id===row.id&&x.status==='pending'))throw E('There is already a pending approval request for this entry.');
    const ar={id:nid(),branch_id:B,offering_id:row.id,action:'void',amount:row.amount,payload:{reason},reason,requested_by:tag,status:'pending',reviewed_by:null,created_at:new Date().toISOString()};
    db.approvals.unshift(ar);log(tag,'approval_requested',`void #${row.id} (${money(row.amount)}) - ${reason}`);
    return{ok:true,pending:true,request_id:ar.id,message:`Approval required (amount ≥ ${money(db.threshold)}). Pending request sent to a second authorised approver.`}}
   return voidIt(row.id,reason,by,B)}
  if(p==='/api/staff/offering-edit'){if(!canVoid)throw E('Only the Main Secretary or a delegated Secretary can edit entries.',403);
   const reason=String(b.reason||'').trim(),amt=Math.round(parseFloat(b.amount)*100)/100;
   if(!reason)throw E('Please enter a reason for this edit.');if(!(amt>0&&amt<1e7))throw E('Enter a valid amount.');
   const row=db.offerings.find(x=>x.id===+b.id&&x.branch_id===B&&!x.voided);if(!row)throw E('Cannot edit this entry.');
   const cat=String(b.category||row.category).trim().slice(0,80)||row.category;
   const sender=b.sender!==undefined?(String(b.sender||'').trim().slice(0,120)||null):row.sender;
   const note=b.note!==undefined?(String(b.note||'').trim().slice(0,255)||null):row.note;
   if(fOn('feature.two_step_approval')&&Math.max(row.amount,amt)>=db.threshold){
    if(db.approvals.some(x=>x.offering_id===row.id&&x.status==='pending'))throw E('There is already a pending approval request for this entry.');
    const ar={id:nid(),branch_id:B,offering_id:row.id,action:'edit',amount:Math.max(row.amount,amt),payload:{amount:amt,category:cat,sender,note,old_amount:row.amount},reason,requested_by:tag,status:'pending',reviewed_by:null,created_at:new Date().toISOString()};
    db.approvals.unshift(ar);log(tag,'approval_requested',`edit #${row.id} (${money(row.amount)} -> ${money(amt)}) - ${reason}`);
    return{ok:true,pending:true,request_id:ar.id,message:`Approval required (amount ≥ ${money(db.threshold)}). Edit request sent to a second authorised approver.`}}
   return editIt(row,amt,cat,sender,note,reason,tag)}
  if(p==='/api/staff/approvals'&&!post){if(!canVoid)throw E('You do not have permission for that.',403);
   if(!fOn('feature.two_step_approval'))throw E('Two-step approval is currently disabled.',403);
   return{threshold:db.threshold,canEditThreshold:false,delegatedBy:delegatedByName,singleUnit:true,requests:db.approvals.filter(r=>r.branch_id===B).map(r=>({...r,bn:bn(r.branch_id),currency_code:cur,isMine:r.requested_by===tag}))}}
  if(p==='/api/staff/approval'){if(!canVoid)throw E('Only the Main Secretary or a delegated Secretary can review approval requests.',403);
   if(!fOn('feature.two_step_approval'))throw E('Two-step approval is currently disabled.',403);
   const ar=db.approvals.find(x=>x.id===+b.id&&x.branch_id===B);if(!ar)throw E('Approval request not found.',404);
   return resolveApproval(ar,b.action==='approve',tag)}
  if(p==='/api/staff/attendance'){if(!feats['secretary.menu.attendance'])throw E('Attendance is currently disabled.',403);
   return{...attView(B,q),me:{branch:bn(B),brand:brandText(B),slot:me.slot,privileges:effPrivs,canVoid,canBasicReports,canFullReports,delegated_by_name:delegatedByName},features:feats}}
  if(p==='/api/staff/att'){if(!feats['secretary.menu.attendance'])throw E('Attendance is currently disabled.',403);return att(B,by,b)}
  if(p==='/api/staff/report'){if(!canBasicReports)throw E('Only the Main Secretary or a delegated Secretary can open reports.',403);if(!feats['secretary.menu.reports'])throw E('Reports are currently disabled.',403);
   if((q.kind==='financial'||q.kind==='budgets')&&!canFullReports)throw E('You do not have permission for full financial or budget reports.',403);
   if(q.kind==='budgets'&&!fOn('feature.budgets'))throw E('Branch budgets are currently disabled.',403);
   const qFix={...q,branch:String(B),country:'ALL'},intl=sanitizeIntl(db.intl);
   let financial=null,budgets=null;
   if(canFullReports&&fOn('feature.expenses')){const fin=report({...qFix,kind:'financial'},[B]);financial={branches:fin.slice(0,-1),churchWide:null}}
   if(canFullReports&&fOn('feature.budgets')){const yr=/^\d{4}$/.test(String(q.year||''))?+q.year:+((q.to||q.from||D0()).slice(0,4));budgets={year:yr,rows:budgetVsActual(yr,[B],B,'ALL')}}
   return{rows:report(qFix,[B]),financial,budgets,fellowships:unitList,intl,me:{branch:bn(B),brand:brandText(B),slot:me.slot,privileges:effPrivs,canVoid,canBasicReports,canFullReports,delegated_by_name:delegatedByName},features:{...feats,'feature.exports':fOn('feature.exports'),'feature.budgets':fOn('feature.budgets')}}}
  /* ---- Delegated Branch-Scoped Secretary Endpoints (never touch /api/admin/*) ---- */
  if(p==='/api/staff/members'){needSec('members');if(!fOn('admin.menu.members'))throw E('This feature is currently disabled.',403);
   const dm=deptMetaByPerson(),pByMem=new Map(db.people.filter(x=>x.member_id!=null).map(x=>[x.member_id,x]));
   return{fellowships:unitList,singleUnit:true,delegatedBy:delegatedByName,intl:sanitizeIntl(db.intl),rows:db.members.filter(m=>m.branch_id===B).map(m=>{const pe=pByMem.get(m.id),meta=pe?dm.get(pe.id):null;return{...m,bn:bn(m.branch_id),country_code:memberCountry(m),unit_country_code:cc,preferred_language:memberLang(m),currency_code:cur,locked:false,department_ids:meta?[...meta.ids]:[],department_names:meta?meta.names:[],pledged:sum(db.pledges.filter(x=>x.member_id===m.id),x=>x.amount),paid:sum(db.pledges.filter(x=>x.member_id===m.id),paidOf)}})}}
  if(p==='/api/staff/member'){needSec('members');if(!fOn('admin.menu.members'))throw E('This feature is currently disabled.',403);
   const m=db.members.find(x=>x.id===+b.id&&x.branch_id===B);if(!m)throw E('Not found',404);
   if(b.a==='move'){if(+b.branch!==B)throw E('Secretaries can only manage members inside their assigned branch.',403);return{ok:true,message:'Member verified in your branch.'}}
   if(b.a==='edit'||b.a==='profile'){
    const nextCc=b.country_code!==undefined?validCountry(b.country_code,memberCountry(m)):memberCountry(m);
    const nextLang=b.preferred_language!==undefined?validLang(b.preferred_language,memberLang(m)):memberLang(m);
    const nextName=b.full_name!==undefined?(String(b.full_name||'').trim()||m.full_name):m.full_name;
    let nextPh=m.phone;
    if(b.phone!==undefined&&String(b.phone||'').trim()){
     const chk=validateE164(b.phone,nextCc);if(!chk.ok)throw E(chk.error);
     if(db.members.some(x=>x.id!==m.id&&x.phone===chk.e164))throw E(`This number (${chk.e164}) is already registered.`);
     nextPh=chk.e164;
    }
    Object.assign(m,{full_name:nextName,country_code:nextCc,preferred_language:nextLang,phone:nextPh});
    db.people.forEach(x=>{if(x.member_id===m.id)Object.assign(x,{full_name:nextName,country_code:nextCc,preferred_language:nextLang,phone:nextPh})});
    audit('sec_edit_member',`#${m.id} ${nextName} [${nextCc}·${nextLang}·${nextPh}]`);
    return{ok:true,message:'Member profile updated.'}}
   if(b.a==='reset'){const t=Math.random().toString(36).slice(2,10);db.pw['m'+m.id]=t;m.must_change=true;audit('sec_reset_member','#'+m.id);return{ok:true,message:`Temporary password for this member: ${t} (shown once; they must change it at next login).`}}}
  if(p==='/api/staff/content'){if(!canSec('events')&&!canSec('programs'))throw E('You do not have permission for that.',403);
   const{hydrateDept,findMatchingRoster,hydrateAssignment}=makeDeptHelpers({tag,audit,unitScope:B});
   const visDepts=db.departments.filter(d=>d.branch_id===B).map(hydrateDept),visDeptIds=new Set(visDepts.map(d=>d.id)),deptNameMap=new Map(visDepts.map(d=>[d.id,d.name]));
   const schedules=db.duty_assignments.filter(a=>visDeptIds.has(a.department_id)).map(a=>hydrateAssignment(a)).filter(Boolean);
   const enrichAssign=(a,dateStr)=>({...a,department_name:deptNameMap.get(a.department_id)||'Department',roster:findMatchingRoster(a.department_id,a.target_type,a.target_id,dateStr)});
   return{canAll:false,singleUnit:true,delegatedBy:delegatedByName,canManageDepartments:canSec('departments'),departments:visDepts,schedules,fellowships:unitList,
    events:canSec('events')&&fOn('admin.menu.events')?db.events.filter(e=>e.branch_id===B).sort((x,y)=>y.event_date.localeCompare(x.event_date)).map(e=>({...e,event_time:e.event_time||'09:00',assignments:db.duty_assignments.filter(a=>a.target_type==='event'&&a.target_id===e.id).map(a=>enrichAssign(a,e.event_date))})):[],
    programs:canSec('programs')&&fOn('admin.menu.programs')?db.programs.filter(g=>g.branch_id===B).reverse().map(g=>({...g,start_time:g.start_time||'09:00',currency_code:cur,pledged:sum(db.pledges.filter(x=>x.program_id===g.id),x=>x.amount),paid:sum(db.pledges.filter(x=>x.program_id===g.id),paidOf),assignments:db.duty_assignments.filter(a=>a.target_type==='program'&&a.target_id===g.id).map(a=>enrichAssign(a,g.start_date||g.deadline||D0()))})):[]}}
  if(p==='/api/staff/event'||p==='/api/staff/program'){const ev=p.endsWith('event');needSec(ev?'events':'programs');if(!fOn('admin.menu.'+(ev?'events':'programs')))throw E('This feature is currently disabled.',403);
   const{syncTargetAssignments}=makeDeptHelpers({tag,audit,unitScope:B});
   const owns=x=>x&&x.branch_id===B;
   if(b.a==='delete'){const e=db.events.find(x=>x.id===+b.id);if(!owns(e))throw E('Not found',404);db.events=db.events.filter(x=>x!==e);db.duty_assignments=db.duty_assignments.filter(a=>!(a.target_type==='event'&&a.target_id===e.id));audit('sec_delete_event',e.title);return{ok:true,message:'Event deleted.'}}
   if(b.a==='toggle'){const g=db.programs.find(x=>x.id===+b.id);if(!owns(g))throw E('Not found',404);g.active=!g.active;audit('sec_toggle_program',g.title);return{ok:true}}
   const br=b.branch===''||b.branch==null?B:+b.branch;if(br!==B)throw E('That church is outside your assigned branch.',403);
   const lat=b.lat===''||b.lat==null?null:+b.lat,lng=b.lng===''||b.lng==null?null:+b.lng;
   if((lat===null)!==(lng===null)||(lat!==null&&(cc==='ZM'?!inZambia(lat,lng):(lat<-90||lat>90||lng<-180||lng>180))))throw E(cc==='ZM'?'The location must be a valid point inside Zambia.':'Enter valid map coordinates.');
   if(!String(b.title||'').trim())throw E('Enter a title.');
   const tm=String(b.time||b.start_time||'09:00').slice(0,5);if(!/^\d{2}:\d{2}$/.test(tm))throw E('Enter a valid start time (HH:MM).');
   if(ev){
    if(!b.date||!String(b.location||'').trim())throw E('Enter the date and the venue.');
    if(b.a==='edit'){const ex=db.events.find(x=>x.id===+b.id);if(!owns(ex))throw E('Not found',404);
     Object.assign(ex,{branch_id:B,title:b.title.trim(),event_date:b.date,event_time:tm,location:b.location.trim(),description:b.description||'',banner:b.banner!==undefined?b.banner:ex.banner,lat,lng});
     if(Array.isArray(b.assignments))syncTargetAssignments('event',ex.id,b.assignments);
     audit('sec_edit_event',ex.title);return{ok:true,message:'Event updated.'}}
    const row={id:nid(),branch_id:B,title:b.title.trim(),event_date:b.date,event_time:tm,location:b.location.trim(),description:b.description||'',banner:b.banner||null,lat,lng};
    db.events.push(row);if(Array.isArray(b.assignments))syncTargetAssignments('event',row.id,b.assignments);
    audit('sec_add_event',b.title);return{ok:true,id:row.id,message:'Event published to members.'}}
   if(b.a==='edit'){const ex=db.programs.find(x=>x.id===+b.id);if(!owns(ex))throw E('Not found',404);
    Object.assign(ex,{branch_id:B,title:b.title.trim(),description:b.description||'',start_date:b.start_date||b.deadline||ex.start_date||null,start_time:tm,deadline:b.deadline||null,location:b.location||null,banner:b.banner!==undefined?b.banner:ex.banner,lat,lng});
    if(Array.isArray(b.assignments))syncTargetAssignments('program',ex.id,b.assignments);
    audit('sec_edit_program',ex.title);return{ok:true,message:'Program updated.'}}
   const prow={id:nid(),branch_id:B,title:b.title.trim(),description:b.description||'',start_date:b.start_date||b.deadline||null,start_time:tm,deadline:b.deadline||null,location:b.location||null,banner:b.banner||null,lat,lng,active:true};
   db.programs.push(prow);if(Array.isArray(b.assignments))syncTargetAssignments('program',prow.id,b.assignments);
   audit('sec_add_program',b.title);return{ok:true,id:prow.id,message:'Program added.'}}
  if(p==='/api/staff/announcements'){needSec('announcements');if(!fOn('feature.announcements'))throw E('Announcements are currently disabled.',403);
   const owns=a=>a&&a.branch_id===B;
   if(!post){const D=D0();return{canAll:false,singleUnit:true,delegatedBy:delegatedByName,smsEnabled:featureEnabled('feature.sms',B),units:unitList,announcements:db.announcements.filter(owns).sort((a,c)=>c.id-a.id).map(a=>({...a,branch_label:bn(B),active:!a.expires_at||a.expires_at>=D}))}}
   if(b.a==='add'||b.a==='edit'){
    const title=String(b.title||'').trim().slice(0,140),bodyTxt=String(b.body||'').trim().slice(0,2000),exp=String(b.expires_at||'').trim()||null;
    if(!title||!bodyTxt)throw E('Title and body are required.');
    if(exp&&!okDate(exp))throw E('Choose a valid expiry date.');
    const br=b.branch===''||b.branch==null?B:+b.branch;if(br!==B)throw E('That church is outside your assigned branch.',403);
    const sendScopedSms=()=>{if(!b.send_sms||!featureEnabled('feature.sms',B))return;const phones=db.members.filter(m=>m.branch_id===B).map(m=>m.phone).filter(Boolean);if(phones.length)mockSendSms({to:phones,message:`${title}: ${bodyTxt}`,kind:'announcement',branch_id:B,by:tag})};
    if(b.a==='add'){const row={id:nid(),branch_id:B,title,body:bodyTxt,expires_at:exp,created_by:tag,created_at:new Date().toISOString(),updated_at:new Date().toISOString()};
     db.announcements.unshift(row);audit('announcement_add',`${bn(B)}: ${title}`);sendScopedSms();return{ok:true,id:row.id,message:'Announcement posted.'}}
    const ex=db.announcements.find(x=>x.id===+b.id);if(!ex)throw E('Announcement not found.',404);if(!owns(ex))throw E('You cannot edit an announcement outside your scope.',403);
    Object.assign(ex,{branch_id:B,title,body:bodyTxt,expires_at:exp,updated_at:new Date().toISOString()});audit('announcement_edit',`#${ex.id} ${title}`);sendScopedSms();return{ok:true,message:'Announcement updated.'}}
   if(b.a==='delete'){const ex=db.announcements.find(x=>x.id===+b.id);if(!ex)throw E('Announcement not found.',404);if(!owns(ex))throw E('You cannot delete an announcement outside your scope.',403);
    db.announcements=db.announcements.filter(x=>x!==ex);audit('announcement_delete',`#${ex.id} ${ex.title}`);return{ok:true,message:'Announcement deleted.'}}
   throw E('Bad request')}
  if(p==='/api/staff/engagements'){needSec('engagements');
   const bannsOn=featureEnabled('feature.engagement_banns',B);
   const ownsEng=e=>e&&e.branch_id===B,visEng=e=>e&&(e.branch_id===null||e.branch_id===B);
   const visFb=f=>{const eng=db.engagements.find(e=>e.id===f.engagement_id);return(eng&&eng.branch_id===B)||f.branch_id===B};
   if(!post){
    const inbox=db.engagement_feedback.filter(visFb).sort((a,c)=>String(c.created_at||'').localeCompare(String(a.created_at||''))||c.id-a.id).map(f=>{
     const eng=db.engagements.find(e=>e.id===f.engagement_id),brId=eng?.branch_id||f.branch_id;
     return{...f,couple:eng?`${eng.groom_name} & ${eng.bride_name}`:'Engagement Notice',branch_label:brId?bn(brId):'Church-Wide',display_sender:f.is_confidential?'Confidential':(f.submitted_by_phone?`${f.submitted_by_name} (${f.submitted_by_phone})`:f.submitted_by_name)};
    });
    return{engagements:db.engagements.filter(visEng).sort((a,c)=>String(c.announcement_date||'').localeCompare(String(a.announcement_date||''))||c.id-a.id).map(e=>({...e,branch_label:e.branch_id?bn(e.branch_id):'Church-Wide',country_code:e.branch_id?branchCountry(e.branch_id):'ZM'})),
     inbox,unreadCount:inbox.filter(x=>x.status==='new').length,units:unitList,people:db.people.filter(x=>x.branch_id===B).map(x=>({id:x.id,full_name:x.full_name,branch_id:x.branch_id,bn:bn(B),phone:x.phone||''})),canAll:false,singleUnit:true,delegatedBy:delegatedByName,enableEngagementBanns:bannsOn,smsEnabled:featureEnabled('feature.sms',B)}}
   if(b.a==='add'){
    const br=b.branch===''||b.branch==null?B:+b.branch;if(br!==B)throw E('That church is outside your assigned branch.',403);
    const groomId=b.groom_person_id?+b.groom_person_id:null,brideId=b.bride_person_id?+b.bride_person_id:null;
    const gPerson=groomId?db.people.find(x=>x.id===groomId&&x.branch_id===B):null,bPerson=brideId?db.people.find(x=>x.id===brideId&&x.branch_id===B):null;
    const groomName=String(b.groom_name||(gPerson?`Br. ${gPerson.full_name}`:'')).trim().slice(0,120);
    const brideName=String(b.bride_name||(bPerson?`Sr. ${bPerson.full_name}`:'')).trim().slice(0,120);
    if(!groomName||!brideName)throw E('Enter both the Groom and Bride names.');
    const dt=String(b.announcement_date||D0()).trim();if(!okDate(dt))throw E('Choose a valid announcement date.');
    const days=parseInt(b.banns_days||21,10);if(!(days>0&&days<=180))throw E('Banns window must be between 1 and 180 days.');
    const brName=bn(B),customTxt=String(b.notice_text||'').trim().slice(0,1500),noticeText=customTxt||formatEngagementNotice({lang,groomName,brideName,branchName:brName,bannsDays:days});
    const row={id:nid(),branch_id:B,groom_person_id:gPerson?.id||null,groom_name:groomName,bride_person_id:bPerson?.id||null,bride_name:brideName,announcement_date:dt,banns_days:days,notice_text:noticeText,status:'active',created_by:tag,created_at:new Date().toISOString()};
    db.engagements.unshift(row);
    const targetMembers=db.members.filter(m=>m.branch_id===B);
    for(const m of targetMembers){const mLang=memberLang(m),locNotice=customTxt||formatEngagementNotice({lang:mLang,groomName,brideName,branchName:brName,bannsDays:days});notify(m.id,`💍 Engagement Banns (${brName}): ${groomName} & ${brideName} — ${locNotice}`);if(b.send_sms&&m.phone&&featureEnabled('feature.sms',B))mockSendSms({to:m.phone,message:locNotice,kind:'engagement_banns',branch_id:B,by:tag})}
    audit('engagement_published',`${groomName} & ${brideName} (${brName})`);return{ok:true,id:row.id,message:`Engagement notice published & ${targetMembers.length} member(s) notified.`}}
   if(b.a==='feedback_status'){const f=db.engagement_feedback.find(x=>x.id===+b.id);if(!f)throw E('Feedback not found.',404);if(!visFb(f))throw E('That submission is outside your area.',403);
    const st=['new','reviewing','resolved'].includes(b.status)?b.status:'reviewing';f.status=st;f.reviewed_by=tag;f.reviewed_at=new Date().toISOString();audit('engagement_feedback_status',`#${f.id} -> ${st}`);return{ok:true,message:`Feedback marked as ${st}.`}}
   if(b.a==='archive'){const eng=db.engagements.find(x=>x.id===+b.id);if(!eng)throw E('Engagement not found.',404);if(!ownsEng(eng))throw E('That engagement is outside your area.',403);
    eng.status=b.status==='active'?'active':'archived';audit('engagement_status',`#${eng.id} -> ${eng.status}`);return{ok:true,message:`Engagement notice ${eng.status}.`}}
   if(b.a==='preview_submit'){const eng=db.engagements.find(e=>e.id===+b.engagement_id&&e.status==='active');if(!eng||!visEng(eng))throw E('Select an active engagement notice.',404);
    if(!featureEnabled('feature.engagement_banns',B))throw E('Engagement Banns Member Objection Box is currently switched OFF.',403);
    const txt=String(b.message||'').trim().slice(0,2000);if(!txt)throw E('Enter a confidential message to submit.');
    const row={id:nid(),engagement_id:eng.id,branch_id:B,submitted_by_person_id:null,submitted_by_member_id:null,submitted_by_name:`${me.full_name} (Member Preview)`,submitted_by_phone:'',is_confidential:!!b.is_confidential,message:txt,status:'new',reviewed_by:null,reviewed_at:null,created_at:new Date().toISOString()};
    db.engagement_feedback.unshift(row);audit('engagement_feedback_preview',`#${eng.id}`);return{ok:true,id:row.id,message:'Confidential message submitted to Leadership Inbox.'}}
   throw E('Bad request')}
  if(p==='/api/staff/departments'){needSec('departments');
   const{hydrateDept,hydrateRoster,hydrateAssignment,dispatchAssignment}=makeDeptHelpers({tag,audit,unitScope:B});
   const visDept=d=>d&&d.branch_id===B;
   if(!post){
    const depts=db.departments.filter(visDept).map(hydrateDept),deptIds=new Set(depts.map(d=>d.id));
    const schedules=db.duty_assignments.filter(a=>deptIds.has(a.department_id)).map(a=>hydrateAssignment(a)).filter(Boolean);
    const targets=[
     ...db.events.filter(e=>e.branch_id===B).map(e=>({target_type:'event',target_id:e.id,title:e.title,start_date:e.event_date,start_time:e.event_time||'09:00',branch_id:B})),
     ...db.programs.filter(g=>g.branch_id===B).map(g=>({target_type:'program',target_id:g.id,title:g.title,start_date:g.start_date||g.deadline||D0(),start_time:g.start_time||'09:00',branch_id:B})),
     ...db.services.filter(s=>s.branch_id===B).map(s=>({target_type:'service',target_id:s.id,title:`${s.service_type} (${bn(B)})`,start_date:s.service_date,start_time:s.service_time||'09:00',branch_id:B}))
    ];
    return{departments:depts,schedules,targets,dispatches:db.dept_dispatches.filter(x=>!x.department_id||deptIds.has(x.department_id)).slice(0,40),people:db.people.filter(x=>x.branch_id===B).map(x=>({...x,bn:bn(B),country_code:cc})),units:unitList,canAll:false,singleUnit:true,delegatedBy:delegatedByName,smsEnabled:featureEnabled('feature.sms',B),deptSmsSettings:db.dept_sms_settings||{enabled:true,dispatchTime:'09:00'}}}
   if(b.a==='add'||b.a==='edit'){
    const name=String(b.name||'').trim().slice(0,120);if(!name)throw E('Enter a department name.');
    const br=b.branch===''||b.branch==null?B:+b.branch;if(br!==B)throw E('That church is outside your assigned branch.',403);
    const headId=b.head_person_id?+b.head_person_id:null,asstId=b.assistant_person_id?+b.assistant_person_id:null;
    const memberIds=[...new Set((Array.isArray(b.member_ids)?b.member_ids:[]).map(Number).filter(Boolean))];
    const duties=String(b.standard_duties||'').trim().slice(0,500),smsSt=b.sms_status==='paused'?'paused':'active';
    const pName=pid=>{const pe=pid?db.people.find(x=>x.id===pid):null;return pe?pe.full_name:'Unassigned'};
    if(b.a==='add'){if(db.departments.some(d=>(d.branch_id??0)===B&&d.name.toLowerCase()===name.toLowerCase()))throw E('A department with that name already exists in this unit.');
     const row={id:nid(),branch_id:B,name,head_person_id:headId,assistant_person_id:asstId,member_ids:memberIds,standard_duties:duties,sms_status:smsSt,created_by:tag};
     db.departments.push(row);audit('dept_add',`${name} (${bn(B)})`);
     if(headId)audit('dept_head_updated',`${name}: ${pName(headId)}`);if(asstId)audit('dept_assistant_updated',`${name}: ${pName(asstId)}`);
     return{ok:true,id:row.id,department:hydrateDept(row),message:`${name} department added.`}}
    const ex=db.departments.find(d=>d.id===+b.id);if(!ex||!visDept(ex))throw E('Department not found.',404);
    const headChanged=(ex.head_person_id||null)!==headId,asstChanged=(ex.assistant_person_id||null)!==asstId;
    Object.assign(ex,{branch_id:B,name,head_person_id:headId,assistant_person_id:asstId,member_ids:memberIds,standard_duties:duties,sms_status:smsSt});
    audit('dept_edit',name);if(headChanged)audit('dept_head_updated',`${name}: ${pName(headId)}`);if(asstChanged)audit('dept_assistant_updated',`${name}: ${pName(asstId)}`);
    return{ok:true,department:hydrateDept(ex),message:`${name} updated.`}}
   if(b.a==='toggle_status'){const d=db.departments.find(x=>x.id===+b.id);if(!d||!visDept(d))throw E('Department not found.',404);d.sms_status=d.sms_status==='paused'?'active':'paused';audit('dept_toggle',`${d.name} -> ${d.sms_status}`);return{ok:true,message:`${d.name} SMS reminders ${d.sms_status}.`}}
   if(b.a==='delete'){const d=db.departments.find(x=>x.id===+b.id);if(!d||!visDept(d))throw E('Department not found.',404);db.departments=db.departments.filter(x=>x!==d);db.duty_assignments=db.duty_assignments.filter(a=>a.department_id!==d.id);db.rosters=db.rosters.filter(r=>r.department_id!==d.id);audit('dept_delete',d.name);return{ok:true,message:`${d.name} deleted.`}}
   if(b.a==='roster_save'){
    const dept=db.departments.find(x=>x.id===+b.department_id);if(!dept||!visDept(dept))throw E('Department not found.',404);
    const dt=String(b.duty_date||'').trim();if(!okDate(dt))throw E('Choose a valid duty date.');
    const tm=String(b.start_time||'09:00').slice(0,5);if(!/^\d{2}:\d{2}$/.test(tm))throw E('Enter a valid start time (HH:MM).');
    const tType=['event','program','service','custom'].includes(b.target_type)?b.target_type:'custom',tId=b.target_id?+b.target_id:null;
    const dayLabel=String(b.day_label||'').trim().slice(0,120)||'Scheduled Duty',lead=db.people.find(x=>x.id===+b.lead_person_id);if(!lead)throw E('Choose the Person in Charge for this duty day.');
    const cleanTasks=(Array.isArray(b.tasks)?b.tasks:[]).map(t=>{const pe=db.people.find(x=>x.id===+t.person_id),title=String(t.task_title||'').trim().slice(0,200),rep=String(t.reporting_time||'').trim().slice(0,5);if(!pe||!title)return null;if(rep&&!/^\d{2}:\d{2}$/.test(rep))throw E('Enter a valid arrival time (HH:MM) or leave it blank.');return{id:t.id?+t.id:nid(),person_id:pe.id,task_title:title,reporting_time:rep}}).filter(Boolean);
    if(!cleanTasks.length)throw E('Add at least one member duty assignment for this day.');
    const notes=String(b.notes||'').trim().slice(0,400);
    const adminAssignedBy=`${me.full_name} (Secretary)`;
    const ex=(b.id?db.rosters.find(r=>r.id===+b.id&&r.department_id===dept.id):null)||db.rosters.find(r=>r.department_id===dept.id&&r.duty_date===dt&&r.target_type===tType&&Number(r.target_id||0)===Number(tId||0));
    if(ex){const leadChanged=ex.lead_person_id!==lead.id;Object.assign(ex,{duty_date:dt,day_label:dayLabel,target_type:tType,target_id:tId,start_time:tm,lead_person_id:lead.id,assigned_by:adminAssignedBy,assigned_by_role:'Secretary',notes,tasks:cleanTasks});audit('roster_saved',`${dept.name} · ${dt} (${dayLabel}) · Lead: ${lead.full_name} · ${cleanTasks.length} task(s)`);if(leadChanged)audit('duty_lead_updated',`${dept.name} · ${dt}: ${lead.full_name}`);return{ok:true,id:ex.id,roster:hydrateRoster(ex),message:`Duty roster updated for ${formatDateDDMMYYYY(dt)}.`}}
    const row={id:nid(),department_id:dept.id,branch_id:dept.branch_id,duty_date:dt,day_label:dayLabel,target_type:tType,target_id:tId,start_time:tm,lead_person_id:lead.id,assigned_by:adminAssignedBy,assigned_by_role:'Secretary',notes,tasks:cleanTasks};
    db.rosters.push(row);audit('roster_saved',`${dept.name} · ${dt} (${dayLabel}) · Lead: ${lead.full_name} · ${cleanTasks.length} task(s)`);audit('duty_lead_updated',`${dept.name} · ${dt}: ${lead.full_name}`);
    return{ok:true,id:row.id,roster:hydrateRoster(row),message:`Duty roster saved for ${formatDateDDMMYYYY(dt)}.`}}
   if(b.a==='roster_copy'){
    const src=db.rosters.find(r=>r.id===+b.source_id),dept=src&&db.departments.find(d=>d.id===src.department_id);if(!src||!dept||!visDept(dept))throw E('Source roster not found.',404);
    const dt=String(b.target_date||'').trim();if(!okDate(dt))throw E('Choose a valid target date.');
    const tm=String(b.start_time||src.start_time||'09:00').slice(0,5);if(!/^\d{2}:\d{2}$/.test(tm))throw E('Enter a valid start time (HH:MM).');
    const tType=b.target_type&&['event','program','service','custom'].includes(b.target_type)?b.target_type:'custom',tId=b.target_id?+b.target_id:null,dayLabel=String(b.day_label||src.day_label||'Scheduled Duty').trim().slice(0,120),clonedTasks=(src.tasks||[]).map(t=>({...t,id:nid()}));
    const adminAssignedBy=`${me.full_name} (Secretary)`;
    const ex=db.rosters.find(r=>r.department_id===dept.id&&r.duty_date===dt&&r.target_type===tType&&Number(r.target_id||0)===Number(tId||0));
    if(ex){Object.assign(ex,{day_label:dayLabel,start_time:tm,lead_person_id:src.lead_person_id,assigned_by:adminAssignedBy,assigned_by_role:'Secretary',notes:src.notes||'',tasks:clonedTasks});audit('roster_copied',`${dept.name}: ${src.duty_date} -> ${dt} (${clonedTasks.length} task(s))`);return{ok:true,id:ex.id,roster:hydrateRoster(ex),message:`Roster copied to ${formatDateDDMMYYYY(dt)}.`}}
    const copy={id:nid(),department_id:dept.id,branch_id:dept.branch_id,duty_date:dt,day_label:dayLabel,target_type:tType,target_id:tId,start_time:tm,lead_person_id:src.lead_person_id,assigned_by:adminAssignedBy,assigned_by_role:'Secretary',notes:src.notes||'',tasks:clonedTasks};
    db.rosters.push(copy);audit('roster_copied',`${dept.name}: ${src.duty_date} -> ${dt} (${clonedTasks.length} task(s))`);return{ok:true,id:copy.id,roster:hydrateRoster(copy),message:`Roster copied to ${formatDateDDMMYYYY(dt)}.`}}
   if(b.a==='roster_delete'){const r=db.rosters.find(x=>x.id===+b.id),dept=r&&db.departments.find(d=>d.id===r.department_id);if(!r||!dept||!visDept(dept))throw E('Roster not found.',404);db.rosters=db.rosters.filter(x=>x!==r);audit('roster_deleted',`${dept.name} · ${r.duty_date} (${r.day_label})`);return{ok:true,message:'Duty roster day removed.'}}
   if(b.a==='assign_duty'){const dept=db.departments.find(x=>x.id===+b.department_id);if(!dept||!visDept(dept))throw E('Department not found.',404);
    const tType=['event','program','service'].includes(b.target_type)?b.target_type:'event',tId=+b.target_id,custom=String(b.custom_duties||dept.standard_duties||'').trim().slice(0,500),smsOn=b.sms_enabled!==false;
    const ex=db.duty_assignments.find(x=>x.department_id===dept.id&&x.target_type===tType&&x.target_id===tId);
    if(ex){ex.custom_duties=custom;ex.sms_enabled=smsOn}else db.duty_assignments.push({id:nid(),department_id:dept.id,target_type:tType,target_id:tId,custom_duties:custom,sms_enabled:smsOn,last_two_day_sent_at:null,two_day_count:0,urgent_30m_sent:false,urgent_30m_sent_at:null,created_by:tag});
    audit('duty_assigned',`${dept.name} -> ${tType}#${tId}`);return{ok:true,message:'Duty assignment saved.'}}
   if(b.a==='toggle_duty_sms'){const a=db.duty_assignments.find(x=>x.id===+b.id),d=a&&db.departments.find(x=>x.id===a.department_id);if(!a||!d||!visDept(d))throw E('Not found.',404);a.sms_enabled=!a.sms_enabled;return{ok:true,message:`Reminder ${a.sms_enabled?'resumed':'paused'}.`}}
   if(b.a==='remove_duty'){const a=db.duty_assignments.find(x=>x.id===+b.id),d=a&&db.departments.find(x=>x.id===a.department_id);if(!a||!d||!visDept(d))throw E('Not found.',404);db.duty_assignments=db.duty_assignments.filter(x=>x!==a);return{ok:true,message:'Duty assignment removed.'}}
   if(b.a==='simulate_sms'){const a=db.duty_assignments.find(x=>x.id===+b.id),d=a&&db.departments.find(x=>x.id===a.department_id);if(!a||!d||!visDept(d))throw E('Duty assignment not found.',404);
    const res=dispatchAssignment(a,{simulated:true,by:tag});return{ok:true,preview:res,message:`Simulated ${res.dispatch.cadence_kind==='urgent_30m'?'Final 30-Min Alert':'2-Day Reminder'} for ${res.dispatch.department_name} (${res.dispatch.recipients_count} recipients).`}}
   if(b.a==='run_due'){const sent=[];for(const a of db.duty_assignments){const d=db.departments.find(x=>x.id===a.department_id);if(!d||!visDept(d))continue;const ha=hydrateAssignment(a,b.nowMs);if(!ha||!ha.dueNowKind)continue;sent.push(dispatchAssignment(a,{simulated:false,forceKind:ha.dueNowKind,by:'scheduler'}).dispatch)}
    return{ok:true,sent,message:`Processed ${sent.length} due duty reminder(s).`}}
   throw E('Bad request')}
  if(p==='/api/staff/expenses'){needSec('expenses');if(!fOn('feature.expenses'))throw E('Expenses are currently disabled.',403);
   if(!post){const rows=db.expenses.filter(x=>x.branch_id===B).sort((a,c)=>c.expense_date.localeCompare(a.expense_date)||c.id-a.id).map(x=>({...x,amount:+x.amount,bn:bn(B),country_code:cc,currency_code:cur,canReview:x.status==='pending'&&x.logged_by!==tag}));
    const sumSt=st=>rows.filter(x=>x.status===st).reduce((a,x)=>a+x.amount,0);
    return{expenses:rows,units:unitList,singleUnit:true,delegatedBy:delegatedByName,totals:{pending:sumSt('pending'),approved:sumSt('approved'),rejected:sumSt('rejected')}}}
   if(b.a==='add'){const br=b.branch===''||b.branch==null?B:+b.branch;if(br!==B)throw E('That church is outside your assigned branch.',403);
    const dt=String(b.expense_date||D0()),cat=String(b.category||'').trim().slice(0,60),amt=Math.round(parseFloat(b.amount)*100)/100,desc=String(b.description||'').trim().slice(0,500),photo=b.receipt_photo?String(b.receipt_photo):null;
    if(!okDate(dt))throw E('Choose a valid date.');if(!cat||!desc)throw E('Category and description are required.');if(!(amt>0&&amt<1e7))throw E('Enter a valid amount.');
    if(photo&&(!photo.startsWith('data:image/')||photo.length>4.5e6))throw E('Invalid receipt image.');
    db.expenses.unshift({id:nid(),branch_id:B,expense_date:dt,category:cat,amount:amt,description:desc,receipt_photo:photo,status:'pending',logged_by:tag,reviewed_by:null,review_note:null,reviewed_at:null,created_at:new Date().toISOString()});
    audit('expense_logged',`${bn(B)}: ${money(amt,cur)} ${cat}`);return{ok:true,message:'Expense logged (pending approval).'}}
   if(b.a==='approve'||b.a==='reject'){const ex=db.expenses.find(x=>x.id===+b.id&&x.branch_id===B);if(!ex)throw E('Expense not found.',404);
    if(ex.status!=='pending')throw E('This expense has already been reviewed.');if(ex.logged_by===tag)throw E('A different authorised officer must review this expense.',403);
    ex.status=b.a==='approve'?'approved':'rejected';ex.reviewed_by=tag;ex.review_note=String(b.note||'').trim().slice(0,255)||null;ex.reviewed_at=new Date().toISOString();
    audit(b.a==='approve'?'expense_approved':'expense_rejected',`#${ex.id} ${money(ex.amount,cur)} ${ex.category}`);return{ok:true,message:`Expense ${ex.status}.`}}
   throw E('Bad request')}
  if(p==='/api/staff/audit'){needSec('audit');if(!fOn('admin.menu.audit'))throw E('Audit log is currently disabled.',403);
   const mine=r=>{const u=(r.actor||'').split(':')[1],s=db.staff.find(x=>x.username===u);return !!s&&s.branch_id===B};
   return{rows:db.audit.filter(mine).slice(0,300),singleUnit:true,delegatedBy:delegatedByName}}
  throw E('Not found',404)}
 /* ---------- admin (one church + everything beneath it, chosen privileges), Super Admin, and Developer ---------- */
 if(p.startsWith('/api/admin/')){
  const st=db.staff.find(x=>x.id===S.s&&x.active),staffAdmin=st&&(st.role==='superadmin'||st.role==='admin')?st:null;
  const devUser=db.dev_accounts.find(x=>x.id===S.d&&x.active)||null;
  const wantDev=!!devUser&&(!staffAdmin||q.unit_id!==undefined||b.unit_id!==undefined);
  if(!wantDev&&!staffAdmin)throw E('Please sign in.',401);
  const isDev=wantDev,rawUid=q.unit_id??b.unit_id;
  const devUnitId=isDev&&rawUid!==undefined&&rawUid!==null&&rawUid!==''&&rawUid!=='all'?+rawUid:null;
  if(isDev&&devUnitId!==null&&(!Number.isInteger(devUnitId)||!db.branches.some(x=>x.id===devUnitId)))throw E('Invalid unit_id.');
  const isSuper=isDev?devUnitId===null:staffAdmin.role==='superadmin';
  const me=isDev?{id:devUser.id,role:isSuper?'superadmin':'admin',branch_id:devUnitId,full_name:devUser.full_name,username:devUser.username,privileges:GRANT.map(g=>g[0])}:staffAdmin;
  const unitScope=isSuper?null:me.branch_id;
  if(!isDev&&!featureEnabled(isSuper?'app.superadmin':'app.admin',unitScope))throw E('This app is currently disabled.',403);
  const flagOn=k=>isDev?true:featureEnabled('admin.menu.'+k,unitScope);
  const v2On=k=>isDev?true:featureEnabled('feature.'+k,unitScope);
  const scope=isSuper?null:kids(me.branch_id),can=pr=>isDev||isSuper||(me.privileges||[]).includes(pr),need=pr=>{if(!can(pr))throw E('You do not have permission for that.',403)},sup=()=>{if(!isSuper)throw E('Only the Super Admin can do that.',403)};
  const needFlag=k=>{if(!flagOn(k))throw E('This feature is currently disabled.',403)};
  const by=isDev?'developer:'+devUser.username:me.username,tag=isDev?'developer:'+devUser.username:me.role+':'+by,units=()=>db.branches.filter(x=>inSc(scope,x.id)).map(U),sum=(arr,f)=>arr.reduce((a,x)=>a+f(x),0);
  const audit=(action,detail='')=>isDev?devLog(devUser.id,action,detail):log(tag,action,detail);
  const lkSet=()=>new Set(lockedIdents());
  const latest=id=>{const s=db.services.filter(v=>v.branch_id===id).sort((a,c)=>c.service_date.localeCompare(a.service_date))[0];return s?s.service_date+' · '+cnt(s.id).total:null};
  const{deptRecipients,personRec,hydrateRoster,findMatchingRoster,hydrateDept,targetMetaOf,hydrateAssignment,syncTargetAssignments,dispatchAssignment}=makeDeptHelpers({tag,audit,unitScope});
  const mods=modulesFor(unitScope,isDev);
  const myUnit=me.branch_id?branchOf(me.branch_id):null;
  if(p==='/api/admin/me'){const tabs=['overview',...(isSuper?['units','admins']:[]),...(!isSuper&&can('fellowships')&&(!myUnit||['center','branch'].includes(myUnit.kind))?['fellowships']:[]),...(isSuper||can('leaders')?['leaders']:[]),...(isSuper||can('departments')?['departments']:[]),...(isSuper||can('engagements')?['engagements']:[]),...(can('accounts')&&flagOn('accounts')?['accounts']:[]),...(can('members')&&flagOn('members')?['members']:[]),...(can('events')&&flagOn('events')?['events']:[]),...(can('programs')&&flagOn('programs')?['programs']:[]),...(can('announcements')&&v2On('announcements')?['announcements']:[]),...(can('expenses')&&v2On('expenses')?['expenses']:[]),...(can('budgets')&&v2On('budgets')?['budgets']:[]),...(can('void')&&v2On('two_step_approval')?['approvals']:[]),...(can('attendance')&&flagOn('attendance')?['attendance']:[]),...(can('reports')&&flagOn('reports')?['reports']:[]),...(mods.assets&&can('assets')?['assets']:[]),...(can('audit')&&flagOn('audit')?['audit']:[]),...(isSuper?['profile']:[])];
   const intlCfg=sanitizeIntl(db.intl);
   return{role:me.role,is_dev:isDev,must_change_password:!!(!isDev&&staffAdmin?.must_change_password),name:me.full_name,preferred_language:validLang(me.preferred_language,me.branch_id?branchLang(me.branch_id):intlCfg.defaultLang),country_code:validCountry(me.country_code,me.branch_id?branchCountry(me.branch_id):intlCfg.hqCountry),tabs,unit:isSuper?'KINGDOM HERALDS INTERNATIONAL CHURCH':bn(me.branch_id),brand:isSuper?'KINGDOM HERALDS INTERNATIONAL CHURCH':brandText(me.branch_id),intl:intlCfg,privileges:me.privileges||[],features:isDev?{}:myFeatures(unitScope),modules:mods,canVoid:can('void')}}
  if(!isDev&&staffAdmin?.must_change_password&&!(p==='/api/admin/account'&&b?.a==='own'))throw E('Please set your permanent password first.',403);
  if(p==='/api/admin/overview'){
   const intl=sanitizeIntl(db.intl);
   return{rows:units().map(x=>({id:x.id,name:x.label,is_main:x.is_main,kind:x.kind,parent_id:x.parent_id,country_code:x.country_code,currency_code:x.currency_code,default_lang:x.default_lang,...(t=>({today:t.pToday+t.dToday,pToday:t.pToday,dToday:t.dToday,month:t.month}))(totals(x.id))})),intl,canVoid:can('void'),threshold:db.threshold,modules:mods,units:units(),...feed(scope)}}
  if(p==='/api/admin/receipt'){if(!v2On('receipts'))throw E('Receipts are currently disabled.',403);
   const row=db.offerings.find(x=>x.id===+q.id);if(!row||!inSc(scope,row.branch_id))throw E('Receipt not found.',404);
   const tx=db.online_transactions.find(x=>x.offering_id===row.id&&x.status==='succeeded');
   return{receipt:{...row,amount:+row.amount,branch:bn(row.branch_id),brand:brandText(row.branch_id),country_code:branchCountry(row.branch_id),currency_code:branchCur(row.branch_id),default_lang:branchLang(row.branch_id),date:String(row.created_at||'').slice(0,10),flw_ref:tx?.flw_ref||row.reference||null,provider_fee:tx?.provider_fee??null,vat_fee:tx?.vat_fee??null,dev_fee:tx?.dev_fee??null,total_charged:tx?.total_charged??null,net_settled:tx?.net_settled??null},church:db.profile}}
  if(p==='/api/admin/online-giving'){
   sup();
   if(!isDev&&!mods.online_giving)throw E('Online Giving Gateway is currently disabled.',403);
   if(!post){return{enabled:true,units:units(),methods:ONLINE_PAYMENT_METHODS,transactions:db.online_transactions.filter(x=>inSc(scope,x.branch_id)).slice(0,40)}}
   const brId=b.branch_id?+b.branch_id:(units()[0]?.id||1);
   if(!db.branches.some(x=>x.id===brId)||!inSc(scope,brId))throw E('Choose a valid church unit.');
   const method=String(b.payment_method||'mtn_momo').trim();
   if(!ONLINE_PAYMENT_METHODS.some(m=>m.id===method))throw E('Choose a valid payment method.');
   const gift=Math.round(parseFloat(b.gift_amount)*100)/100;
   if(!(gift>0&&gift<1e7))throw E('Enter a valid gift amount.');
   const tCc=branchCountry(brId),tCur=branchCur(brId);
   let acctMasked='';
   if(method==='card'){
    const brand=['Visa','Mastercard'].includes(String(b.card_brand||'').trim())?String(b.card_brand).trim():'Visa';
    const last4=String(b.card_last4||'4242').replace(/\D/g,'').slice(-4);
    const exp=String(b.card_expiry||'12/28').trim();
    if(last4.length!==4)throw E('Enter the last 4 digits of the card.');
    if(!/^(0[1-9]|1[0-2])\/\d{2}$/.test(exp))throw E('Enter a valid card expiry (MM/YY).');
    acctMasked=`${brand} •••• ${last4} (${exp})`;
   }else{
    const pCc=validCountry(b.phone_country_code,tCc);
    const chk=validateE164(b.phone||countryOf(pCc).sampleMomo,pCc);
    if(!chk.ok)throw E(chk.error);
    acctMasked=maskPhone(chk.e164);
   }
   const fees=computeOnlineGivingFees(gift,b.giver_covers_fees!==false);
   const cat=['Tithe','Offering','Thanksgiving','Seed','Building Fund'].includes(b.category)?b.category:'Offering';
   const flwRef=`FLW-KHI-${D0().slice(0,4)}${String(nid()).padStart(4,'0')}`;
   const donor=String(b.donor_name||me.full_name||'Admin Preview').trim().slice(0,100);
   if(b.simulate==='fail'){
    const txFail={id:nid(),branch_id:brId,member_id:null,pledge_id:null,category:cat,payment_method:method,account_masked:acctMasked,flw_ref:flwRef,currency_code:tCur,gift_amount:fees.giftAmount,provider_fee:fees.providerFee,vat_fee:fees.vatFee,dev_fee:fees.devFee,giver_covers_fees:fees.giverCoversFees,total_charged:fees.totalCharged,net_settled:fees.netSettled,status:'failed',receipt_no:null,offering_id:null,created_by:tag,created_at:new Date().toISOString()};
    db.online_transactions.unshift(txFail);
    audit('online_giving_failed',`${flwRef} ${money(fees.giftAmount,tCur)}`);
    return{ok:false,status:'failed',transaction:txFail,message:`Gateway simulation declined (${flwRef}). No offering posted.`};
   }
   const off=o(nid(),brId,'digital',cat,fees.giftAmount,donor,`Online Gateway (${ONLINE_PAYMENT_METHODS.find(m=>m.id===method)?.label||method}) · ${flwRef}`,'flutterwave',0,{reference:flwRef});
   db.offerings.unshift(off);
   const tx={id:nid(),branch_id:brId,member_id:null,pledge_id:null,category:cat,payment_method:method,account_masked:acctMasked,flw_ref:flwRef,currency_code:tCur,gift_amount:fees.giftAmount,provider_fee:fees.providerFee,vat_fee:fees.vatFee,dev_fee:fees.devFee,giver_covers_fees:fees.giverCoversFees,total_charged:fees.totalCharged,net_settled:fees.netSettled,status:'succeeded',receipt_no:off.receipt_no,offering_id:off.id,created_by:tag,created_at:new Date().toISOString()};
   db.online_transactions.unshift(tx);
   audit('online_giving_succeeded',`${flwRef} ${money(fees.giftAmount,tCur)} (${method})`);
   return{ok:true,status:'succeeded',transaction:tx,receipt:{id:off.id,receipt_no:off.receipt_no,date:D0(),created_at:tx.created_at,branch:bn(brId),brand:brandText(brId),country_code:tCc,currency_code:tCur,type:'digital',category:cat,amount:fees.giftAmount,sender:donor,recorded_by:'Flutterwave Gateway',note:`${method} · ${acctMasked}`,flw_ref:flwRef,provider_fee:fees.providerFee,vat_fee:fees.vatFee,dev_fee:fees.devFee,total_charged:fees.totalCharged,net_settled:fees.netSettled},message:`Preview payment confirmed (${off.receipt_no}).`}}
  /* units: only the Super Admin */
  if(p==='/api/admin/fellowships'){sup();if(!post)return db.branches.map(U);
   const par=b.parent?+b.parent:null,kind=['center','branch','fellowship'].includes(b.kind)?b.kind:'fellowship';
   const parUnit=par?db.branches.find(x=>x.id===par):null;
   if(par&&!parUnit)throw E('Choose a valid parent.');
   const resolveIntlFields=(curUnit)=>{
    const rawCc=String(b.country_code||(parUnit?parUnit.country_code:(curUnit?.country_code||'ZM'))).toUpperCase();
    const ccObj=countryOf(rawCc);
    const reqCur=String(b.currency_code||(parUnit?parUnit.currency_code:ccObj.currency)).toUpperCase();
    const cur=ccObj.currencies.includes(reqCur)?reqCur:ccObj.currency;
    const reqLang=String(b.default_lang||(parUnit?parUnit.default_lang:(curUnit?.default_lang||'en'))).toLowerCase();
    const lang=LANGUAGES.some(l=>l.code===reqLang)?reqLang:'en';
    const momoChk=validateMomoForCountry(b.momo,ccObj.code);
    if(!momoChk.ok)throw E(momoChk.error);
    return{cc:ccObj.code,cur,lang,momo:momoChk.val};
   };
   if(b.a==='add'){const n=String(b.name||'').trim();if(!n)throw E('Enter a name.');if(db.branches.some(x=>x.name.toUpperCase()===n.toUpperCase()&&x.kind===kind))throw E('That church already exists.');
    const{cc,cur,lang,momo}=resolveIntlFields(null);
    const isMain=kind==='center'&&(b.is_main===true||b.is_main==='true'||!db.branches.some(x=>x.is_main));
    const u={id:nid(),name:n,kind,parent_id:par,is_main:isMain,country_code:cc,currency_code:cur,default_lang:lang,momo_number:momo,code:genUnitCode(n,db.branches)};
    db.branches.push(u);
    audit('admin_add_unit',`${labelOf(u)} [${cc} · ${cur}]`);
    audit('unit_created',`${KW[kind]||'Fellowship'} | ${labelOf(u)} | Parent: ${parUnit?labelOf(parUnit):'Top-Level'} | Country: ${cc} · ${cur}`);
    return{ok:true,id:u.id,unit:U(u),message:labelOf(u)+' added.'}}
   const f=db.branches.find(x=>x.id===+b.id);if(!f)throw E('Not found',404);if(par&&kids(f.id).includes(par))throw E('A unit cannot sit under itself or under one of its own fellowships.');
   const{cc,cur,lang,momo}=resolveIntlFields(f);
   f.name=String(b.name||'').trim()||f.name;if(b.kind)f.kind=kind;f.parent_id=par;f.country_code=cc;f.currency_code=cur;f.default_lang=lang;f.momo_number=momo;
   if(f.kind==='center'&&b.is_main!==undefined)f.is_main=!!(b.is_main===true||b.is_main==='true');else if(f.kind!=='center')f.is_main=false;
   audit('admin_edit_unit',`${labelOf(f)} [${cc} · ${cur}]${par?' (under '+bn(par)+')':' (standalone)'}`);return{ok:true,message:'Saved.'}}
  /* fellowships: Centre / Branch Admin scoped creation & management under assigned Centre */
  if(p==='/api/admin/branch-fellowships'){need('fellowships');
   if(!isSuper&&(!myUnit||!['center','branch'].includes(myUnit.kind)))throw E('Only Centre or Branch Admins can manage child fellowships.',403);
   if(!post)return{canAll:isSuper,parentUnit:myUnit?U(myUnit):null,units:units(),intl:sanitizeIntl(db.intl)};
   if(b.kind&&String(b.kind).toLowerCase()!=='fellowship')throw E('Centres and Branches can only be created by the Super Admin.',403);
   if(b.a==='add'){
    const n=String(b.name||'').trim();if(!n)throw E('Enter a name.');
    const par=(b.parent!==undefined&&b.parent!==''&&b.parent!==null)?+b.parent:me.branch_id;
    const parUnit=par?branchOf(par):null;
    if(!parUnit||(!isSuper&&!inSc(scope,par)))throw E('You can only add fellowships under your own assigned Centre.',403);
    if(!['center','branch'].includes(parUnit.kind))throw E('A fellowship must sit under a Centre or Branch.',400);
    if(db.branches.some(x=>x.name.toUpperCase()===n.toUpperCase()&&x.kind==='fellowship'))throw E('That fellowship already exists.');
    const cc=parUnit.country_code||'ZM',cur=parUnit.currency_code||countryOf(cc).currency;
    const reqLang=String(b.default_lang||parUnit.default_lang||'en').toLowerCase();
    const lang=LANGUAGES.some(l=>l.code===reqLang)?reqLang:(parUnit.default_lang||'en');
    const momoChk=validateMomoForCountry(b.momo,cc);if(!momoChk.ok)throw E(momoChk.error);
    const u={id:nid(),name:n,kind:'fellowship',parent_id:par,is_main:false,country_code:cc,currency_code:cur,default_lang:lang,momo_number:momoChk.val,code:genUnitCode(n,db.branches)};
    db.branches.push(u);
    audit('unit_created',`Fellowship | ${labelOf(u)} | Parent: ${labelOf(parUnit)} | Country: ${cc} · ${cur}`);
    return{ok:true,id:u.id,unit:U(u),message:labelOf(u)+' added.'};
   }
   const f=db.branches.find(x=>x.id===+b.id);if(!f)throw E('Not found',404);
   if(!isSuper&&(!inSc(scope,f.id)||f.id===me.branch_id||f.kind!=='fellowship'))throw E('Admins can only edit fellowships under their assigned Centre.',403);
   const par=(b.parent!==undefined&&b.parent!==''&&b.parent!==null)?+b.parent:f.parent_id;
   const parUnit=par?branchOf(par):null;
   if(!parUnit||(!isSuper&&!inSc(scope,par))||!['center','branch'].includes(parUnit.kind)||kids(f.id).includes(par))throw E('Choose a valid parent Centre or Branch in your area.',403);
   const cc=parUnit.country_code||f.country_code||'ZM',cur=parUnit.currency_code||countryOf(cc).currency;
   const reqLang=String(b.default_lang||f.default_lang||parUnit.default_lang||'en').toLowerCase();
   const lang=LANGUAGES.some(l=>l.code===reqLang)?reqLang:'en';
   const momoChk=validateMomoForCountry(b.momo,cc);if(!momoChk.ok)throw E(momoChk.error);
   f.name=String(b.name||'').trim()||f.name;f.kind='fellowship';f.parent_id=par;f.country_code=cc;f.currency_code=cur;f.default_lang=lang;f.momo_number=momoChk.val;
   audit('admin_edit_unit',`Fellowship | ${labelOf(f)} | Parent: ${labelOf(parUnit)} | Country: ${cc} · ${cur}`);
   return{ok:true,message:'Saved.'};
  }
  /* admins and their privileges: only the Super Admin; blocked privileges can never be granted */
  if(p==='/api/admin/admins'){sup();const lk=lkSet();return{admins:db.staff.filter(s=>s.role==='admin').map(s=>({id:s.id,username:s.username,full_name:s.full_name,email:s.email||'',phone:s.phone||'',branch_id:s.branch_id,country_code:validCountry(s.country_code,branchCountry(s.branch_id)),preferred_language:validLang(s.preferred_language,branchLang(s.branch_id)),unit:bn(s.branch_id),privileges:s.privileges,active:s.active,locked:lk.has('s:'+s.username.toLowerCase())})),units:db.branches.map(U),grantable:GRANT,blocked:BLOCK}}
  if(p==='/api/admin/admin'){sup();const chk=a=>{const bad=(a||[]).find(x=>!GRANT.some(g=>g[0]===x));if(bad)throw E(`"${bad}" is reserved for the Super Admin and cannot be given to an admin.`);return a||[]};
   if(b.a==='create'){if(String(b.password||'').length<8)throw E('Password must be 8+ characters.');if(!db.branches.some(x=>x.id===+b.branch))throw E('Choose the church this admin will run.');if(db.staff.some(s=>s.username===String(b.username).trim()))throw E('That username is already taken.');
    const bCc=branchCountry(+b.branch),cc=validCountry(b.country_code,bCc),prefLang=validLang(b.preferred_language,branchLang(+b.branch)),em=parseEmail(b.email),ph=parsePhone(b.phone,cc);
    const s={id:nid(),role:'admin',branch_id:+b.branch,privileges:chk(b.privileges),username:String(b.username).trim(),full_name:String(b.name).trim(),email:em,phone:ph,country_code:cc,preferred_language:prefLang,active:true};db.staff.push(s);db.pw['s'+s.id]=b.password;audit('admin_create_admin',s.username);return{ok:true,message:'Admin created.'}}
   const s=db.staff.find(x=>x.id===+b.id&&x.role==='admin');if(!s)throw E('Not found',404);
   const cc=validCountry(b.country_code,s.country_code||branchCountry(s.branch_id));
   if(b.a==='privileges'){s.privileges=chk(b.privileges);cascadeRevokeForAdmin(s,tag);audit('admin_set_privileges',s.username);return{ok:true,message:'Privileges saved.'}}
   if(b.a==='email'){s.email=parseEmail(b.email);if(b.phone!==undefined)s.phone=parsePhone(b.phone,cc);if(b.country_code!==undefined)s.country_code=cc;if(b.preferred_language!==undefined)s.preferred_language=validLang(b.preferred_language,s.preferred_language||branchLang(s.branch_id));audit('admin_set_email',s.username);return{ok:true,message:!s.email&&b.phone!==undefined&&s.phone?'Phone saved.':s.email?'Email saved.':'Email cleared.'}}
   if(b.a==='password'){if(String(b.password||'').length<8)throw E('Password must be 8+ characters.');db.pw['s'+s.id]=b.password;audit('admin_reset',s.username);return{ok:true,message:'Password changed.'}}
   if(b.a==='toggle'){s.active=!s.active;if(!s.active)cascadeRevokeForAdmin(s,tag,true);if(isDev)audit('admin_toggle_admin',s.username);return{ok:true,message:s.active?'Admin enabled.':'Admin disabled.'}}
   if(b.a==='delete'){cascadeRevokeForAdmin(s,tag,true);db.staff=db.staff.filter(x=>x!==s);audit('admin_delete_admin',s.username);return{ok:true,message:'Admin deleted.'}}}
  /* leaders: Super Admin globally, or Centre/Branch Admin with `leaders` privilege strictly within their branch scope */
  if(p==='/api/admin/leaders'){need('leaders');
   if(!post){const dm=deptMetaByPerson(),qStr=String(q.q||'').trim(),ql=qStr.toLowerCase();return{canAll:isSuper,scopeName:isSuper?'Church-Wide':bn(me.branch_id),people:db.people.filter(x=>inSc(scope,x.branch_id)&&(!qStr||String(x.full_name||'').toLowerCase().includes(ql)||phoneMatches(x.phone,qStr,x.country_code||branchCountry(x.branch_id)))).sort((a,c)=>(c.kind==='leader')-(a.kind==='leader')||a.full_name.localeCompare(c.full_name)).slice(0,1000).map(x=>{const meta=dm.get(x.id);return{...x,bn:bn(x.branch_id),country_code:validCountry(x.country_code,branchCountry(x.branch_id)),preferred_language:personLang(x),department_ids:meta?[...meta.ids]:[],department_names:meta?meta.names:[],leader_appointed_by:x.leader_appointed_by||(x.kind==='leader'?'Apostle Felix Mwamba':null)}})}}
   const x=db.people.find(y=>y.id===+b.id);if(!x)throw E('Person not found.',404);
   if(!inSc(scope,x.branch_id))throw E('That person belongs to a church outside your assigned area.',403);
   const appointedBy=isDev?`Developer (${devUser.full_name})`:(isSuper?me.full_name:`${me.full_name} (${bn(me.branch_id)})`);
   if(b.make){x.kind='leader';x.leader_since=D0();x.leader_appointed_by=appointedBy}else{x.kind='member';x.leader_since=null;x.leader_appointed_by=null}
   audit(b.make?'make_leader':'remove_leader',`${x.full_name} [${bn(x.branch_id)}] by ${appointedBy}`);return{ok:true,message:x.full_name+(b.make?' is now a Leader.':' is no longer a Leader.')}}
  /* engagement banns + confidential leadership inbox */
  if(p==='/api/admin/engagements'){need('engagements');
   const engUnitScope=unitScope;
   const bannsOn=featureEnabled('feature.engagement_banns',engUnitScope);
   const ownsEng=e=>e&&(isSuper||(e.branch_id!==null&&inSc(scope,e.branch_id)));
   const visEng=e=>isSuper||e.branch_id===null||inSc(scope,e.branch_id);
   const visFb=f=>{const eng=db.engagements.find(e=>e.id===f.engagement_id);return isSuper||(eng&&eng.branch_id!==null&&inSc(scope,eng.branch_id))||(f.branch_id!==null&&inSc(scope,f.branch_id))};
   if(!post){
    const inbox=db.engagement_feedback.filter(visFb).sort((a,c)=>String(c.created_at||'').localeCompare(String(a.created_at||''))||c.id-a.id).map(f=>{
     const eng=db.engagements.find(e=>e.id===f.engagement_id);
     const brId=eng?.branch_id||f.branch_id;
     return{...f,couple:eng?`${eng.groom_name} & ${eng.bride_name}`:'Engagement Notice',branch_label:brId?bn(brId):'Church-Wide',display_sender:f.is_confidential?'Confidential':(f.submitted_by_phone?`${f.submitted_by_name} (${f.submitted_by_phone})`:f.submitted_by_name)};
    });
    return{
     engagements:db.engagements.filter(visEng).sort((a,c)=>String(c.announcement_date||'').localeCompare(String(a.announcement_date||''))||c.id-a.id).map(e=>({...e,branch_label:e.branch_id?bn(e.branch_id):'Church-Wide',country_code:e.branch_id?branchCountry(e.branch_id):'ZM'})),
     inbox,
     unreadCount:inbox.filter(x=>x.status==='new').length,
     units:units(),
     people:db.people.filter(x=>inSc(scope,x.branch_id)).map(x=>({id:x.id,full_name:x.full_name,branch_id:x.branch_id,bn:bn(x.branch_id),phone:x.phone||''})),
     canAll:isSuper,
     enableEngagementBanns:bannsOn,
     smsEnabled:featureEnabled('feature.sms',engUnitScope)
    };
   }
   if(b.a==='add'){
    const br=b.branch===''||b.branch==null?null:+b.branch;
    if(br===null&&!isSuper)throw E('Choose a church in your area.',403);
    if(br!==null&&(!db.branches.some(x=>x.id===br)||!inSc(scope,br)))throw E('That church is outside your area.',403);
    const groomId=b.groom_person_id?+b.groom_person_id:null;
    const brideId=b.bride_person_id?+b.bride_person_id:null;
    const gPerson=groomId?db.people.find(x=>x.id===groomId):null;
    const bPerson=brideId?db.people.find(x=>x.id===brideId):null;
    const groomName=String(b.groom_name||(gPerson?`Br. ${gPerson.full_name}`:'')).trim().slice(0,120);
    const brideName=String(b.bride_name||(bPerson?`Sr. ${bPerson.full_name}`:'')).trim().slice(0,120);
    if(!groomName||!brideName)throw E('Enter both the Groom and Bride names.');
    const dt=String(b.announcement_date||D0()).trim();if(!okDate(dt))throw E('Choose a valid announcement date.');
    const days=parseInt(b.banns_days||21,10);if(!(days>0&&days<=180))throw E('Banns window must be between 1 and 180 days.');
    const lang=br?branchLang(br):(sanitizeIntl(db.intl).defaultLang||'en');
    const brName=br?bn(br):'Kingdom Heralds International';
    const customTxt=String(b.notice_text||'').trim().slice(0,1500);
    const noticeText=customTxt||formatEngagementNotice({lang,groomName,brideName,branchName:brName,bannsDays:days});
    const row={id:nid(),branch_id:br,groom_person_id:groomId,groom_name:groomName,bride_person_id:brideId,bride_name:brideName,announcement_date:dt,banns_days:days,notice_text:noticeText,status:'active',created_by:tag,created_at:new Date().toISOString()};
    db.engagements.unshift(row);
    const targetMembers=br===null?db.members:db.members.filter(m=>inSc(kids(br),m.branch_id));
    for(const m of targetMembers){
     const mLang=memberLang(m);
     const locNotice=customTxt||formatEngagementNotice({lang:mLang,groomName,brideName,branchName:brName,bannsDays:days});
     notify(m.id,`💍 Engagement Banns (${br?bn(br):'Church-Wide'}): ${groomName} & ${brideName} — ${locNotice}`);
     if(b.send_sms&&m.phone&&featureEnabled('feature.sms',br??engUnitScope)){
      mockSendSms({to:m.phone,message:locNotice,kind:'engagement_banns',branch_id:br,by:tag});
     }
    }
    audit('engagement_published',`${groomName} & ${brideName} (${br?bn(br):'Church-Wide'})`);
    return{ok:true,id:row.id,message:`Engagement notice published & ${targetMembers.length} member(s) notified.`};
   }
   if(b.a==='feedback_status'){
    const f=db.engagement_feedback.find(x=>x.id===+b.id);if(!f)throw E('Feedback not found.',404);
    if(!visFb(f))throw E('That submission is outside your area.',403);
    const st=['new','reviewing','resolved'].includes(b.status)?b.status:'reviewing';
    f.status=st;f.reviewed_by=tag;f.reviewed_at=new Date().toISOString();
    audit('engagement_feedback_status',`#${f.id} -> ${st}`);
    return{ok:true,message:`Feedback marked as ${st}.`};
   }
   if(b.a==='archive'){
    const eng=db.engagements.find(x=>x.id===+b.id);if(!eng)throw E('Engagement not found.',404);
    if(!ownsEng(eng))throw E('That engagement is outside your area.',403);
    eng.status=b.status==='active'?'active':'archived';
    audit('engagement_status',`#${eng.id} -> ${eng.status}`);
    return{ok:true,message:`Engagement notice ${eng.status}.`};
   }
   if(b.a==='preview_submit'){
    const eng=db.engagements.find(e=>e.id===+b.engagement_id&&e.status==='active');if(!eng||!visEng(eng))throw E('Select an active engagement notice.',404);
    if(!isDev&&!featureEnabled('feature.engagement_banns',eng.branch_id??engUnitScope))throw E('Engagement Banns Member Objection Box is currently switched OFF.',403);
    const txt=String(b.message||'').trim().slice(0,2000);if(!txt)throw E('Enter a confidential message to submit.');
    const row={id:nid(),engagement_id:eng.id,branch_id:eng.branch_id??unitScope??db.branches[0]?.id??1,submitted_by_person_id:null,submitted_by_member_id:null,submitted_by_name:`${me.full_name} (Member Preview)`,submitted_by_phone:'',is_confidential:!!b.is_confidential,message:txt,status:'new',reviewed_by:null,reviewed_at:null,created_at:new Date().toISOString()};
    db.engagement_feedback.unshift(row);
    audit('engagement_feedback_preview',`#${eng.id}`);
    return{ok:true,id:row.id,message:'Confidential message submitted to Leadership Inbox.'};
   }
   throw E('Bad request');
  }
  /* profile + features + threshold + international settings: only the Super Admin */
  if(p==='/api/admin/profile'){sup();if(!post)return{profile:db.profile,features:db.features,threshold:db.threshold,intl:sanitizeIntl(db.intl),deptSmsSettings:db.dept_sms_settings||{enabled:true,dispatchTime:'09:00'},modules:mods,assetsUnlocked:isDev||explicitFlag('stub.assets',unitScope)===true,systemFeatures:{sms:featureEnabled('feature.sms',unitScope),dept_sms:(db.dept_sms_settings?.enabled!==false)&&featureEnabled('feature.dept_sms',unitScope),mobile_money:mods.online_giving,self_checkin:featureEnabled('feature.self_checkin',unitScope),assets:mods.assets,backups:mods.backups,sms_sender_id:mods.sms_sender_id}};
   if(b.feature==='assets'){if(!isDev&&explicitFlag('stub.assets',unitScope)===false)throw E('Assets module is disabled in Developer Console.',403);db.features.assets=!!b.on;audit('feature_assets',b.on?'on':'off');return{ok:true,message:'Assets feature switched '+(b.on?'ON':'OFF')+'.'}}
   if(b.deptSms!==undefined){
    const en=b.deptSms.enabled!==false;
    const dt=String(b.deptSms.dispatchTime||'09:00').slice(0,5);
    if(!/^\d{2}:\d{2}$/.test(dt))throw E('Enter a valid daily dispatch time (HH:MM).');
    db.dept_sms_settings={enabled:en,dispatchTime:dt};
    const fRow=db.feature_flags.find(f=>f.key==='feature.dept_sms'&&f.unit_id===null);
    if(fRow)fRow.enabled=en;else db.feature_flags.push({key:'feature.dept_sms',unit_id:null,enabled:en});
    audit('dept_sms_settings_edit',`Enabled=${en}, DispatchTime=${dt}`);
    return{ok:true,deptSmsSettings:db.dept_sms_settings,message:`Department Duty SMS settings saved (${en?'ON':'OFF'}, ${dt}).`}}
   if(b.threshold!==undefined){const t=Math.round(parseFloat(b.threshold)*100)/100;if(!(t>=0&&t<1e7))throw E('Enter a valid threshold amount (0 or higher).');
    db.threshold=t;audit('approval_threshold_edit',money(t));return{ok:true,message:`Two-step approval threshold set to ${money(t)}.`}}
   if(b.intl!==undefined){
    const next=sanitizeIntl(b.intl);
    db.intl=next;
    audit('intl_settings_edit',`HQ:${next.hqCountry} Cons:${next.consolidationCurrency} Lang:${next.defaultLang}`);
    return{ok:true,intl:next,message:'International & localization settings saved.'}}
   const pr=b.profile||{};if(!String(pr.vision||'').trim()||!String(pr.mission||'').trim())throw E('Vision and mission cannot be empty.');
   db.profile={vision:pr.vision.trim(),mission:pr.mission.trim(),founded:+pr.founded||db.profile.founded,email:String(pr.email||'').trim()};audit('profile_edit');return{ok:true,message:'Profile saved.'}}
  /* departments + automated duty SMS scheduler */
  if(p==='/api/admin/departments'){need('departments');
   const visDept=d=>isSuper||(d.branch_id!==null&&inSc(scope,d.branch_id));
   if(!post){
    const depts=db.departments.filter(visDept).map(hydrateDept);
    const deptIds=new Set(depts.map(d=>d.id));
    const schedules=db.duty_assignments.filter(a=>deptIds.has(a.department_id)).map(a=>hydrateAssignment(a)).filter(Boolean);
    const targets=[
     ...db.events.filter(e=>isSuper||(e.branch_id!==null&&inSc(scope,e.branch_id))).map(e=>({target_type:'event',target_id:e.id,title:e.title,start_date:e.event_date,start_time:e.event_time||'09:00',branch_id:e.branch_id})),
     ...db.programs.filter(g=>isSuper||(g.branch_id!==null&&inSc(scope,g.branch_id))).map(g=>({target_type:'program',target_id:g.id,title:g.title,start_date:g.start_date||g.deadline||D0(),start_time:g.start_time||'09:00',branch_id:g.branch_id})),
     ...db.services.filter(s=>inSc(scope,s.branch_id)).map(s=>({target_type:'service',target_id:s.id,title:`${s.service_type} (${bn(s.branch_id)})`,start_date:s.service_date,start_time:s.service_time||'09:00',branch_id:s.branch_id}))
    ];
    return{departments:depts,schedules,targets,dispatches:db.dept_dispatches.filter(x=>!x.department_id||deptIds.has(x.department_id)).slice(0,40),people:db.people.filter(x=>inSc(scope,x.branch_id)).map(x=>({...x,bn:bn(x.branch_id),country_code:branchCountry(x.branch_id)})),units:units(),canAll:isSuper,smsEnabled:featureEnabled('feature.sms',unitScope),deptSmsSettings:db.dept_sms_settings||{enabled:true,dispatchTime:'09:00'}}}
   if(b.a==='add'||b.a==='edit'){
    const name=String(b.name||'').trim().slice(0,120);if(!name)throw E('Enter a department name.');
    const br=b.branch===''||b.branch==null?null:+b.branch;
    if(br===null&&!isSuper)throw E('Choose the church unit for this department.',403);
    if(br!==null&&(!db.branches.some(x=>x.id===br)||!inSc(scope,br)))throw E('That church is outside your area.',403);
    const headId=b.head_person_id?+b.head_person_id:null;
    const asstId=b.assistant_person_id?+b.assistant_person_id:null;
    const memberIds=[...new Set((Array.isArray(b.member_ids)?b.member_ids:[]).map(Number).filter(Boolean))];
    const duties=String(b.standard_duties||'').trim().slice(0,500);
    const smsSt=b.sms_status==='paused'?'paused':'active';
    const pName=pid=>{const pe=pid?db.people.find(x=>x.id===pid):null;return pe?pe.full_name:'Unassigned'};
    if(b.a==='add'){
     if(db.departments.some(d=>(d.branch_id??0)===(br??0)&&d.name.toLowerCase()===name.toLowerCase()))throw E('A department with that name already exists in this unit.');
     const row={id:nid(),branch_id:br,name,head_person_id:headId,assistant_person_id:asstId,member_ids:memberIds,standard_duties:duties,sms_status:smsSt,created_by:tag};
     db.departments.push(row);audit('dept_add',`${name} (${br?bn(br):'Church-Wide'})`);
     if(headId)audit('dept_head_updated',`${name}: ${pName(headId)}`);
     if(asstId)audit('dept_assistant_updated',`${name}: ${pName(asstId)}`);
     return{ok:true,id:row.id,department:hydrateDept(row),message:`${name} department added.`}}
    const ex=db.departments.find(d=>d.id===+b.id);if(!ex||!visDept(ex))throw E('Department not found.',404);
    const headChanged=(ex.head_person_id||null)!==headId;
    const asstChanged=(ex.assistant_person_id||null)!==asstId;
    Object.assign(ex,{branch_id:br,name,head_person_id:headId,assistant_person_id:asstId,member_ids:memberIds,standard_duties:duties,sms_status:smsSt});
    audit('dept_edit',`${name}`);
    if(headChanged)audit('dept_head_updated',`${name}: ${pName(headId)}`);
    if(asstChanged)audit('dept_assistant_updated',`${name}: ${pName(asstId)}`);
    return{ok:true,department:hydrateDept(ex),message:`${name} updated.`}}
   if(b.a==='toggle_status'){const d=db.departments.find(x=>x.id===+b.id);if(!d||!visDept(d))throw E('Department not found.',404);
    d.sms_status=d.sms_status==='paused'?'active':'paused';audit('dept_toggle',`${d.name} -> ${d.sms_status}`);
    return{ok:true,message:`${d.name} SMS reminders ${d.sms_status}.`}}
   if(b.a==='delete'){const d=db.departments.find(x=>x.id===+b.id);if(!d||!visDept(d))throw E('Department not found.',404);
    db.departments=db.departments.filter(x=>x!==d);db.duty_assignments=db.duty_assignments.filter(a=>a.department_id!==d.id);db.rosters=db.rosters.filter(r=>r.department_id!==d.id);audit('dept_delete',d.name);
    return{ok:true,message:`${d.name} deleted.`}}
   if(b.a==='roster_save'){
    const dept=db.departments.find(x=>x.id===+b.department_id);if(!dept||!visDept(dept))throw E('Department not found.',404);
    const dt=String(b.duty_date||'').trim();if(!okDate(dt))throw E('Choose a valid duty date.');
    const tm=String(b.start_time||'09:00').slice(0,5);if(!/^\d{2}:\d{2}$/.test(tm))throw E('Enter a valid start time (HH:MM).');
    const tType=['event','program','service','custom'].includes(b.target_type)?b.target_type:'custom';
    const tId=b.target_id?+b.target_id:null;
    const dayLabel=String(b.day_label||'').trim().slice(0,120)||'Scheduled Duty';
    const leadId=+b.lead_person_id;const lead=db.people.find(x=>x.id===leadId);if(!lead)throw E('Choose the Person in Charge for this duty day.');
    const rawTasks=Array.isArray(b.tasks)?b.tasks:[];
    const cleanTasks=rawTasks.map(t=>{
     const pid=+t.person_id;const pe=db.people.find(x=>x.id===pid);
     const title=String(t.task_title||'').trim().slice(0,200);
     const rep=String(t.reporting_time||'').trim().slice(0,5);
     if(!pe||!title)return null;
     if(rep&&!/^\d{2}:\d{2}$/.test(rep))throw E('Enter a valid arrival time (HH:MM) or leave it blank.');
     return{id:t.id?+t.id:nid(),person_id:pe.id,task_title:title,reporting_time:rep};
    }).filter(Boolean);
    if(!cleanTasks.length)throw E('Add at least one member duty assignment for this day.');
    const notes=String(b.notes||'').trim().slice(0,400);
    const roleLabel=isDev?'Developer':(isSuper?'Super Admin':'Branch Admin');
    const adminAssignedBy=`${me.full_name} (${roleLabel})`;
    const ex=(b.id?db.rosters.find(r=>r.id===+b.id&&r.department_id===dept.id):null)||db.rosters.find(r=>r.department_id===dept.id&&r.duty_date===dt&&r.target_type===tType&&Number(r.target_id||0)===Number(tId||0));
    if(ex){
     const leadChanged=ex.lead_person_id!==lead.id;
     Object.assign(ex,{duty_date:dt,day_label:dayLabel,target_type:tType,target_id:tId,start_time:tm,lead_person_id:lead.id,assigned_by:adminAssignedBy,assigned_by_role:roleLabel,notes,tasks:cleanTasks});
     audit('roster_saved',`${dept.name} · ${dt} (${dayLabel}) · Lead: ${lead.full_name} · ${cleanTasks.length} task(s)`);
     if(leadChanged)audit('duty_lead_updated',`${dept.name} · ${dt}: ${lead.full_name}`);
     return{ok:true,id:ex.id,roster:hydrateRoster(ex),message:`Duty roster updated for ${formatDateDDMMYYYY(dt)}.`};
    }
    const row={id:nid(),department_id:dept.id,branch_id:dept.branch_id,duty_date:dt,day_label:dayLabel,target_type:tType,target_id:tId,start_time:tm,lead_person_id:lead.id,assigned_by:adminAssignedBy,assigned_by_role:roleLabel,notes,tasks:cleanTasks};
    db.rosters.push(row);
    audit('roster_saved',`${dept.name} · ${dt} (${dayLabel}) · Lead: ${lead.full_name} · ${cleanTasks.length} task(s)`);
    audit('duty_lead_updated',`${dept.name} · ${dt}: ${lead.full_name}`);
    return{ok:true,id:row.id,roster:hydrateRoster(row),message:`Duty roster saved for ${formatDateDDMMYYYY(dt)}.`};
   }
   if(b.a==='roster_copy'){
    const src=db.rosters.find(r=>r.id===+b.source_id);
    const dept=src&&db.departments.find(d=>d.id===src.department_id);
    if(!src||!dept||!visDept(dept))throw E('Source roster not found.',404);
    const dt=String(b.target_date||'').trim();if(!okDate(dt))throw E('Choose a valid target date.');
    const tm=String(b.start_time||src.start_time||'09:00').slice(0,5);if(!/^\d{2}:\d{2}$/.test(tm))throw E('Enter a valid start time (HH:MM).');
    const tType=b.target_type&&['event','program','service','custom'].includes(b.target_type)?b.target_type:'custom';
    const tId=b.target_id?+b.target_id:null;
    const dayLabel=String(b.day_label||src.day_label||'Scheduled Duty').trim().slice(0,120);
    const clonedTasks=(src.tasks||[]).map(t=>({...t,id:nid()}));
    const roleLabel=isDev?'Developer':(isSuper?'Super Admin':'Branch Admin');
    const adminAssignedBy=`${me.full_name} (${roleLabel})`;
    const ex=db.rosters.find(r=>r.department_id===dept.id&&r.duty_date===dt&&r.target_type===tType&&Number(r.target_id||0)===Number(tId||0));
    if(ex){
     Object.assign(ex,{day_label:dayLabel,start_time:tm,lead_person_id:src.lead_person_id,assigned_by:adminAssignedBy,assigned_by_role:roleLabel,notes:src.notes||'',tasks:clonedTasks});
     audit('roster_copied',`${dept.name}: ${src.duty_date} -> ${dt} (${clonedTasks.length} task(s))`);
     return{ok:true,id:ex.id,roster:hydrateRoster(ex),message:`Roster copied to ${formatDateDDMMYYYY(dt)}.`};
    }
    const copy={id:nid(),department_id:dept.id,branch_id:dept.branch_id,duty_date:dt,day_label:dayLabel,target_type:tType,target_id:tId,start_time:tm,lead_person_id:src.lead_person_id,assigned_by:adminAssignedBy,assigned_by_role:roleLabel,notes:src.notes||'',tasks:clonedTasks};
    db.rosters.push(copy);
    audit('roster_copied',`${dept.name}: ${src.duty_date} -> ${dt} (${clonedTasks.length} task(s))`);
    return{ok:true,id:copy.id,roster:hydrateRoster(copy),message:`Roster copied to ${formatDateDDMMYYYY(dt)}.`};
   }
   if(b.a==='roster_delete'){
    const r=db.rosters.find(x=>x.id===+b.id);
    const dept=r&&db.departments.find(d=>d.id===r.department_id);
    if(!r||!dept||!visDept(dept))throw E('Roster not found.',404);
    db.rosters=db.rosters.filter(x=>x!==r);
    audit('roster_deleted',`${dept.name} · ${r.duty_date} (${r.day_label})`);
    return{ok:true,message:'Duty roster day removed.'};
   }
   if(b.a==='assign_duty'){
    const dept=db.departments.find(x=>x.id===+b.department_id);if(!dept||!visDept(dept))throw E('Department not found.',404);
    const tType=['event','program','service'].includes(b.target_type)?b.target_type:'event',tId=+b.target_id;
    const custom=String(b.custom_duties||dept.standard_duties||'').trim().slice(0,500),smsOn=b.sms_enabled!==false;
    const ex=db.duty_assignments.find(x=>x.department_id===dept.id&&x.target_type===tType&&x.target_id===tId);
    if(ex){ex.custom_duties=custom;ex.sms_enabled=smsOn}
    else db.duty_assignments.push({id:nid(),department_id:dept.id,target_type:tType,target_id:tId,custom_duties:custom,sms_enabled:smsOn,last_two_day_sent_at:null,two_day_count:0,urgent_30m_sent:false,urgent_30m_sent_at:null,created_by:tag});
    audit('duty_assigned',`${dept.name} -> ${tType}#${tId}`);
    return{ok:true,message:'Duty assignment saved.'}}
   if(b.a==='toggle_duty_sms'){const a=db.duty_assignments.find(x=>x.id===+b.id);const d=a&&db.departments.find(x=>x.id===a.department_id);if(!a||!d||!visDept(d))throw E('Not found.',404);
    a.sms_enabled=!a.sms_enabled;return{ok:true,message:`Reminder ${a.sms_enabled?'resumed':'paused'}.`}}
   if(b.a==='remove_duty'){const a=db.duty_assignments.find(x=>x.id===+b.id);const d=a&&db.departments.find(x=>x.id===a.department_id);if(!a||!d||!visDept(d))throw E('Not found.',404);
    db.duty_assignments=db.duty_assignments.filter(x=>x!==a);return{ok:true,message:'Duty assignment removed.'}}
   if(b.a==='simulate_sms'){const a=db.duty_assignments.find(x=>x.id===+b.id);const d=a&&db.departments.find(x=>x.id===a.department_id);if(!a||!d||!visDept(d))throw E('Duty assignment not found.',404);
    const res=dispatchAssignment(a,{simulated:true,by:tag});
    return{ok:true,preview:res,message:`Simulated ${res.dispatch.cadence_kind==='urgent_30m'?'Final 30-Min Alert':'2-Day Reminder'} for ${res.dispatch.department_name} (${res.dispatch.recipients_count} recipients).`}}
   if(b.a==='run_due'){
    const sent=[];
    for(const a of db.duty_assignments){
     const d=db.departments.find(x=>x.id===a.department_id);if(!d||!visDept(d))continue;
     const ha=hydrateAssignment(a,b.nowMs);if(!ha||!ha.dueNowKind)continue;
     sent.push(dispatchAssignment(a,{simulated:false,forceKind:ha.dueNowKind,by:'scheduler'}).dispatch);
    }
    return{ok:true,sent,message:`Processed ${sent.length} due duty reminder(s).`}}
   throw E('Bad request')}
  /* secretary accounts (privilege: accounts) */
  if(p==='/api/admin/accounts'){need('accounts');needFlag('accounts');const lk=isSuper?lkSet():new Set();
   const grantableKeys=isSuper?SECRETARY_DELEGABLE.map(x=>x.key):SECRETARY_DELEGABLE.filter(x=>can(x.key)).map(x=>x.key);
   const mapS=s=>s?({...s,email:s.email||'',phone:s.phone||'',country_code:validCountry(s.country_code,branchCountry(s.branch_id)),preferred_language:validLang(s.preferred_language,branchLang(s.branch_id)),privileges:effectiveSecretaryPrivileges(s,db.staff),delegated_by:s.delegated_by??null,delegated_by_name:s.delegated_by_name||null,delegated_at:s.delegated_at||null,locked:lk.has('s:'+s.username.toLowerCase())}):null;
   return{fellowships:units().sort((x,y)=>y.is_main-x.is_main).map(x=>({id:x.id,name:x.name,label:x.label,kind:x.kind,parent_id:x.parent_id,is_main:x.is_main,country_code:x.country_code,currency_code:x.currency_code,default_lang:x.default_lang,slots:{main:mapS(db.staff.find(s=>s.role==='secretary'&&s.branch_id===x.id&&s.slot==='main')),assistant:mapS(db.staff.find(s=>s.role==='secretary'&&s.branch_id===x.id&&s.slot==='assistant'))}})),delegable:SECRETARY_DELEGABLE,grantableKeys,isSuper,me:{username:by,full_name:me.full_name}}}
  if(p==='/api/admin/account'){if(b.a==='own_prefs'){if(!isDev){me.preferred_language=validLang(b.preferred_language,me.preferred_language||'en');if(b.country_code)me.country_code=validCountry(b.country_code,me.country_code||'ZM');audit('staff_lang_updated',`${me.country_code||'ZM'} · ${me.preferred_language}`)}return{ok:true,preferred_language:me.preferred_language||b.preferred_language||'en',message:'Preferences saved.'}}
   if(b.a==='own'){
    const pw=String(b.password||'');
    const need10=isDev||!!b.first_time||!!(!isDev&&staffAdmin?.must_change_password);
    if(need10&&pw.length<10)throw E('Password must be at least 10 characters.');
    if(!need10&&pw.length<8)throw E('Password must be 8+ characters.');
    if(b.confirm!==undefined&&pw!==String(b.confirm||''))throw E('The two passwords do not match.');
    if(isDev){db.pw['d'+devUser.id]=pw;devUser.must_change_password=false;audit('change_password')}
    else{db.pw['s'+me.id]=pw;me.must_change_password=false;audit('change_password')}
    return{ok:true,message:'Your password changed.'}}
   need('accounts');needFlag('accounts');
   if(b.a==='create'){if(!inSc(scope,+b.branch))throw E('That church is outside your area.',403);if(String(b.password||'').length<8)throw E('Password must be 8+ characters.');if(db.staff.some(s=>s.username===String(b.username).trim()))throw E('That username is already taken.');if(db.staff.some(s=>s.role==='secretary'&&s.branch_id===+b.branch&&s.slot===b.slot))throw E('That slot already has an account.');
    const chkP=validateDelegatedPrivileges(b.privileges||[],me.privileges||[],isSuper||isDev);if(!chkP.ok)throw E(chkP.error,403);
    const cc=validCountry(b.country_code,branchCountry(+b.branch)),prefLang=validLang(b.preferred_language,branchLang(+b.branch)),em=parseEmail(b.email),ph=parsePhone(b.phone,cc);
    const actorName=isDev?`Developer (${devUser.full_name})`:me.full_name;
    const privs=chkP.privileges;
    const s={id:nid(),role:'secretary',branch_id:+b.branch,slot:b.slot,username:String(b.username).trim(),full_name:String(b.name).trim(),email:em,phone:ph,country_code:cc,preferred_language:prefLang,active:true,privileges:privs,delegated_by:privs.length?(isDev?null:me.id):null,delegated_by_name:privs.length?actorName:null,delegated_at:privs.length?new Date().toISOString():null};
    db.staff.push(s);db.pw['s'+s.id]=b.password;audit('admin_create',s.username);
    if(privs.length)audit('secretary_permissions_updated',`${s.full_name} (@${s.username} · ${bn(s.branch_id)}) · +Added: ${privs.join(', ')}`);
    return{ok:true,message:'Account created.'}}
   const s=db.staff.find(x=>x.id===+b.id&&x.role==='secretary'&&inSc(scope,x.branch_id));if(!s)throw E('Not found',404);
   const cc=validCountry(b.country_code,s.country_code||branchCountry(s.branch_id));
   if(b.a==='privileges'){const chkP=validateDelegatedPrivileges(b.privileges||[],me.privileges||[],isSuper||isDev);if(!chkP.ok)throw E(chkP.error,403);
    const prevPrivs=Array.isArray(s.privileges)?s.privileges:[],nextPrivs=chkP.privileges,{added,removed}=diffPrivileges(prevPrivs,nextPrivs);
    const actorName=isDev?`Developer (${devUser.full_name})`:me.full_name;
    s.privileges=nextPrivs;
    if(!nextPrivs.length){s.delegated_by=null;s.delegated_by_name=null;s.delegated_at=null}
    else{s.delegated_by=isDev?null:me.id;s.delegated_by_name=actorName;s.delegated_at=new Date().toISOString()}
    audit('secretary_permissions_updated',`${s.full_name} (@${s.username} · ${bn(s.branch_id)}) · Active: [${nextPrivs.join(', ')||'Default duties only'}]${added.length?' · +Added: '+added.join(', '):''}${removed.length?' · -Removed: '+removed.join(', '):''}`);
    return{ok:true,privileges:s.privileges,delegated_by_name:s.delegated_by_name,message:nextPrivs.length?'Delegated powers updated.':'Reset to default Secretary duties only.'}}
   if(b.a==='email'){s.email=parseEmail(b.email);if(b.phone!==undefined)s.phone=parsePhone(b.phone,cc);if(b.country_code!==undefined)s.country_code=cc;if(b.preferred_language!==undefined)s.preferred_language=validLang(b.preferred_language,s.preferred_language||branchLang(s.branch_id));audit('admin_set_email',s.username);return{ok:true,message:!s.email&&b.phone!==undefined&&s.phone?'Phone saved.':s.email?'Email saved.':'Email cleared.'}}
   if(b.a==='password'){if(String(b.password||'').length<8)throw E('Password must be 8+ characters.');db.pw['s'+s.id]=b.password;audit('admin_reset',s.username);return{ok:true,message:'Password changed.'}}
   if(b.a==='toggle'){s.active=!s.active;audit('admin_toggle',s.username);return{ok:true,message:s.active?'Account enabled.':'Account disabled.'}}
   if(b.a==='delete'){db.staff=db.staff.filter(x=>x!==s);audit('admin_delete',s.username);return{ok:true,message:'Account deleted.'}}}
  /* members (privilege: members) */
  if(p==='/api/admin/members'){need('members');needFlag('members');const lk=isSuper?lkSet():new Set(),dm=deptMetaByPerson(),pByMem=new Map(db.people.filter(x=>x.member_id!=null).map(x=>[x.member_id,x]));return{fellowships:units(),intl:sanitizeIntl(db.intl),rows:db.members.filter(m=>inSc(scope,m.branch_id)).map(m=>{const pe=pByMem.get(m.id),meta=pe?dm.get(pe.id):null;return{...m,bn:bn(m.branch_id),country_code:memberCountry(m),unit_country_code:branchCountry(m.branch_id),preferred_language:memberLang(m),currency_code:branchCur(m.branch_id),locked:lk.has(m.phone),department_ids:meta?[...meta.ids]:[],department_names:meta?meta.names:[],pledged:sum(db.pledges.filter(x=>x.member_id===m.id),x=>x.amount),paid:sum(db.pledges.filter(x=>x.member_id===m.id),paidOf)}})}}
  if(p==='/api/admin/member'){need('members');needFlag('members');const m=db.members.find(x=>x.id===+b.id&&inSc(scope,x.branch_id));if(!m)throw E('Not found',404);
   if(b.a==='move'){if(!inSc(scope,+b.branch))throw E('You can only move members within your own area.',403);m.branch_id=+b.branch;db.people.forEach(x=>{if(x.member_id===m.id)x.branch_id=m.branch_id});audit('admin_move_member','#'+m.id);return{ok:true,message:'Member moved.'}}
   if(b.a==='edit'||b.a==='profile'){
    const nextCc=b.country_code!==undefined?validCountry(b.country_code,memberCountry(m)):memberCountry(m);
    const nextLang=b.preferred_language!==undefined?validLang(b.preferred_language,memberLang(m)):memberLang(m);
    const nextName=b.full_name!==undefined?(String(b.full_name||'').trim()||m.full_name):m.full_name;
    let nextPh=m.phone;
    if(b.phone!==undefined&&String(b.phone||'').trim()){
     const chk=validateE164(b.phone,nextCc);
     if(!chk.ok)throw E(chk.error);
     if(db.members.some(x=>x.id!==m.id&&x.phone===chk.e164))throw E(`This number (${chk.e164}) is already registered.`);
     nextPh=chk.e164;
    }
    Object.assign(m,{full_name:nextName,country_code:nextCc,preferred_language:nextLang,phone:nextPh});
    db.people.forEach(x=>{if(x.member_id===m.id)Object.assign(x,{full_name:nextName,country_code:nextCc,preferred_language:nextLang,phone:nextPh})});
    audit('admin_edit_member',`#${m.id} ${nextName} [${nextCc}·${nextLang}·${nextPh}]`);
    return{ok:true,message:'Member profile updated.'}}
   if(b.a==='reset'){const t=Math.random().toString(36).slice(2,10);db.pw['m'+m.id]=t;m.must_change=true;audit('admin_reset_member','#'+m.id);return{ok:true,message:`Temporary password for this member: ${t} (shown once; they must change it at next login).`}}}
  /* locks / unlock (Super Admin & Developer only) */
  if(p==='/api/admin/locks'&&!post){sup();const locks=[];
   for(const ident of lockedIdents()){
    if(ident.startsWith('s:')){const un=ident.slice(2),s=db.staff.find(x=>x.username.toLowerCase()===un);locks.push({ident,kind:'staff',label:s?`${s.full_name} (@${s.username} · ${s.role})`:ident,unit:s?.branch_id?bn(s.branch_id):'All'})}
    else if(ident.startsWith('d:')){if(!isDev)continue;const un=ident.slice(2),d=db.dev_accounts.find(x=>x.username.toLowerCase()===un);locks.push({ident,kind:'dev',label:d?`${d.full_name} (@${d.username} · developer)`:ident,unit:'Developer'})}
    else{const m=db.members.find(x=>x.phone===ident);locks.push({ident,kind:'member',label:m?`${m.full_name} (${m.phone})`:ident,unit:m?bn(m.branch_id):''})}}
   return{locks}}
  if(p==='/api/admin/unlock'&&post){sup();const ident=String(b.ident||'').trim();if(!ident||(ident.startsWith('d:')&&!isDev))throw E('Not found',404);clearFail(ident);audit('unlock_account',ident);return{ok:true,message:'Account unlocked.'}}
  /* expenses (privilege: expenses, feature.expenses) */
  if(p==='/api/admin/expenses'){if(!can('expenses')||!v2On('expenses'))throw E('You do not have permission for that.',403);
   if(!post){const rows=db.expenses.filter(x=>inSc(scope,x.branch_id)).sort((a,c)=>c.expense_date.localeCompare(a.expense_date)||c.id-a.id).map(x=>({...x,amount:+x.amount,bn:bn(x.branch_id),country_code:branchCountry(x.branch_id),currency_code:branchCur(x.branch_id),canReview:x.status==='pending'&&(isSuper||x.logged_by!==tag)}));
    const sumSt=st=>rows.filter(x=>x.status===st).reduce((a,x)=>a+x.amount,0);
    return{expenses:rows,units:units(),totals:{pending:sumSt('pending'),approved:sumSt('approved'),rejected:sumSt('rejected')}}}
   if(b.a==='add'){const br=+b.branch;if(!db.branches.some(x=>x.id===br)||!inSc(scope,br))throw E('Choose a church in your area.',403);
    const dt=String(b.expense_date||D0()),cat=String(b.category||'').trim().slice(0,60),amt=Math.round(parseFloat(b.amount)*100)/100,desc=String(b.description||'').trim().slice(0,500),photo=b.receipt_photo?String(b.receipt_photo):null;
    if(!okDate(dt))throw E('Choose a valid date.');if(!cat||!desc)throw E('Category and description are required.');if(!(amt>0&&amt<1e7))throw E('Enter a valid amount.');
    if(photo&&(!photo.startsWith('data:image/')||photo.length>4.5e6))throw E('Invalid receipt image.');
    const cur=branchCur(br);
    db.expenses.unshift({id:nid(),branch_id:br,expense_date:dt,category:cat,amount:amt,description:desc,receipt_photo:photo,status:'pending',logged_by:tag,reviewed_by:null,review_note:null,reviewed_at:null,created_at:new Date().toISOString()});
    audit('expense_logged',`${bn(br)}: ${money(amt,cur)} ${cat}`);return{ok:true,message:'Expense logged (pending approval).'}}
   if(b.a==='approve'||b.a==='reject'){const ex=db.expenses.find(x=>x.id===+b.id&&inSc(scope,x.branch_id));if(!ex)throw E('Expense not found.',404);
    if(ex.status!=='pending')throw E('This expense has already been reviewed.');
    if(!isSuper&&ex.logged_by===tag)throw E('A different admin or Super Admin must review this expense.',403);
    const cur=branchCur(ex.branch_id);
    ex.status=b.a==='approve'?'approved':'rejected';ex.reviewed_by=tag;ex.review_note=String(b.note||'').trim().slice(0,255)||null;ex.reviewed_at=new Date().toISOString();
    audit(b.a==='approve'?'expense_approved':'expense_rejected',`#${ex.id} ${money(ex.amount,cur)} ${ex.category}`);return{ok:true,message:`Expense ${ex.status}.`}}
   throw E('Bad request')}
  /* events + programs (privileges: events, programs) */
  if(p==='/api/admin/content'){if(!can('events')&&!can('programs'))throw E('You do not have permission for that.',403);const vis=id=>isSuper||(id!==null&&scope.includes(id));
   const visDepts=db.departments.filter(d=>isSuper||(d.branch_id!==null&&inSc(scope,d.branch_id))).map(hydrateDept);
   const visDeptIds=new Set(visDepts.map(d=>d.id));
   const deptNameMap=new Map(visDepts.map(d=>[d.id,d.name]));
   const schedules=db.duty_assignments.filter(a=>visDeptIds.has(a.department_id)).map(a=>hydrateAssignment(a)).filter(Boolean);
   const enrichAssign=(a,dateStr)=>({...a,department_name:deptNameMap.get(a.department_id)||'Department',roster:findMatchingRoster(a.department_id,a.target_type,a.target_id,dateStr)});
   return{canAll:isSuper,departments:visDepts,schedules,events:flagOn('events')?db.events.filter(e=>vis(e.branch_id)).sort((x,y)=>y.event_date.localeCompare(x.event_date)).map(e=>({...e,event_time:e.event_time||'09:00',assignments:db.duty_assignments.filter(a=>a.target_type==='event'&&a.target_id===e.id).map(a=>enrichAssign(a,e.event_date))})):[],fellowships:units(),programs:flagOn('programs')?db.programs.filter(g=>vis(g.branch_id)).reverse().map(g=>({...g,start_time:g.start_time||'09:00',currency_code:g.branch_id?branchCur(g.branch_id):(sanitizeIntl(db.intl).consolidationCurrency||'ZMW'),pledged:sum(db.pledges.filter(x=>x.program_id===g.id),x=>x.amount),paid:sum(db.pledges.filter(x=>x.program_id===g.id),paidOf),assignments:db.duty_assignments.filter(a=>a.target_type==='program'&&a.target_id===g.id).map(a=>enrichAssign(a,g.start_date||g.deadline||D0()))})):[]}}
  if(p==='/api/admin/event'||p==='/api/admin/program'){const ev=p.endsWith('event');need(ev?'events':'programs');needFlag(ev?'events':'programs');const owns=x=>x&&(isSuper||(x.branch_id!==null&&scope.includes(x.branch_id)));
   if(b.a==='delete'){const e=db.events.find(x=>x.id===+b.id);if(!owns(e))throw E('Not found',404);db.events=db.events.filter(x=>x!==e);db.duty_assignments=db.duty_assignments.filter(a=>!(a.target_type==='event'&&a.target_id===e.id));audit('admin_delete_event',e.title);return{ok:true,message:'Event deleted.'}}
   if(b.a==='toggle'){const g=db.programs.find(x=>x.id===+b.id);if(!owns(g))throw E('Not found',404);g.active=!g.active;if(isDev)audit('admin_toggle_program',g.title);return{ok:true}}
   const br=b.branch===''||b.branch==null?null:+b.branch;if(br===null&&!isSuper)throw E('Choose the church this is for.');if(br!==null&&!inSc(scope,br))throw E('That church is outside your area.',403);
   const cc=br===null?'ZM':branchCountry(br);
   const lat=b.lat===''||b.lat==null?null:+b.lat,lng=b.lng===''||b.lng==null?null:+b.lng;
   if((lat===null)!==(lng===null)||(lat!==null&&(cc==='ZM'?!inZambia(lat,lng):(lat<-90||lat>90||lng<-180||lng>180))))throw E(cc==='ZM'?'The location must be a valid point inside Zambia.':'Enter valid map coordinates.');
   if(!String(b.title||'').trim())throw E('Enter a title.');
   const tm=String(b.time||b.start_time||'09:00').slice(0,5);
   if(!/^\d{2}:\d{2}$/.test(tm))throw E('Enter a valid start time (HH:MM).');
   if(ev){
    if(!b.date||!String(b.location||'').trim())throw E('Enter the date and the venue.');
    if(b.a==='edit'){
     const ex=db.events.find(x=>x.id===+b.id);if(!owns(ex))throw E('Not found',404);
     Object.assign(ex,{branch_id:br,title:b.title.trim(),event_date:b.date,event_time:tm,location:b.location.trim(),description:b.description||'',banner:b.banner!==undefined?b.banner:ex.banner,lat,lng});
     if(Array.isArray(b.assignments))syncTargetAssignments('event',ex.id,b.assignments);
     audit('admin_edit_event',ex.title);return{ok:true,message:'Event updated.'}}
    const row={id:nid(),branch_id:br,title:b.title.trim(),event_date:b.date,event_time:tm,location:b.location.trim(),description:b.description||'',banner:b.banner||null,lat,lng};
    db.events.push(row);if(Array.isArray(b.assignments))syncTargetAssignments('event',row.id,b.assignments);
    audit('admin_add_event',b.title);return{ok:true,id:row.id,message:'Event published to members.'}}
   if(b.a==='edit'){
    const ex=db.programs.find(x=>x.id===+b.id);if(!owns(ex))throw E('Not found',404);
    Object.assign(ex,{branch_id:br,title:b.title.trim(),description:b.description||'',start_date:b.start_date||b.deadline||ex.start_date||null,start_time:tm,deadline:b.deadline||null,location:b.location||null,banner:b.banner!==undefined?b.banner:ex.banner,lat,lng});
    if(Array.isArray(b.assignments))syncTargetAssignments('program',ex.id,b.assignments);
    audit('admin_edit_program',ex.title);return{ok:true,message:'Program updated.'}}
   const prow={id:nid(),branch_id:br,title:b.title.trim(),description:b.description||'',start_date:b.start_date||b.deadline||null,start_time:tm,deadline:b.deadline||null,location:b.location||null,banner:b.banner||null,lat,lng,active:true};
   db.programs.push(prow);if(Array.isArray(b.assignments))syncTargetAssignments('program',prow.id,b.assignments);
   audit('admin_add_program',b.title);return{ok:true,id:prow.id,message:'Program added.'}}
  /* assets (privilege: assets, gated by stub.assets + db.features.assets unless developer) */
  if(p==='/api/admin/assets'){if(!assetsModuleOn(unitScope,isDev))throw E('The assets feature is switched off.',403);need('assets');
   if(!post){
    const visDepts=db.departments.filter(d=>inSc(scope,d.branch_id)||(d.branch_id===null&&isSuper)).map(d=>({id:d.id,name:d.name,branch_id:d.branch_id,bn:d.branch_id?bn(d.branch_id):'Church-Wide'}));
    const visPeople=db.people.filter(x=>inSc(scope,x.branch_id)).map(x=>({id:x.id,full_name:x.full_name,branch_id:x.branch_id,bn:bn(x.branch_id),kind:x.kind}));
    const dMap=new Map(db.departments.map(d=>[d.id,d.name]));
    const pMap=new Map(db.people.map(x=>[x.id,x.full_name]));
    const rows=db.assets.filter(a=>inSc(scope,a.branch_id)).map(a=>({
     ...a,
     bn:bn(a.branch_id),
     country_code:branchCountry(a.branch_id),
     currency_code:branchCur(a.branch_id),
     custodian_department_name:a.custodian_department_id?(dMap.get(a.custodian_department_id)||null):null,
     custodian_person_name:a.custodian_person_id?(pMap.get(a.custodian_person_id)||null):null,
     maintenance_logs:db.asset_maintenance.filter(m=>m.asset_id===a.id).sort((x,y)=>y.maintenance_date.localeCompare(x.maintenance_date)||y.id-x.id)
    }));
    const totalValuation=rows.reduce((s,a)=>s+((Number(a.value)||0)*(Number(a.quantity)||1)),0);
    return{rows,units:units(),departments:visDepts,people:visPeople,categories:ASSET_CATEGORIES,conditions:ASSET_CONDITIONS,totalValuation};
   }
   if(b.a==='delete'){const a=db.assets.find(x=>x.id===+b.id&&inSc(scope,x.branch_id));if(!a)throw E('Not found',404);db.assets=db.assets.filter(x=>x!==a);db.asset_maintenance=db.asset_maintenance.filter(m=>m.asset_id!==a.id);audit('asset_deleted',a.name);return{ok:true,message:'Asset removed.'}}
   if(b.a==='transfer'){
    const a=db.assets.find(x=>x.id===+b.id&&inSc(scope,x.branch_id));if(!a)throw E('Asset not found.',404);
    const toBr=+b.to_branch;if(!db.branches.some(x=>x.id===toBr)||!inSc(scope,toBr))throw E('Choose a target unit within your area.',403);
    const fromName=bn(a.branch_id);
    a.branch_id=toBr;
    if(b.custodian_department_id!==undefined)a.custodian_department_id=b.custodian_department_id?+b.custodian_department_id:null;
    if(b.custodian_person_id!==undefined)a.custodian_person_id=b.custodian_person_id?+b.custodian_person_id:null;
    audit('asset_transferred',`${a.asset_tag||('#'+a.id)} ${a.name}: ${fromName} -> ${bn(toBr)}`);
    return{ok:true,message:`${a.name} transferred to ${bn(toBr)}.`};
   }
   if(b.a==='condition'){
    const a=db.assets.find(x=>x.id===+b.id&&inSc(scope,x.branch_id));if(!a)throw E('Asset not found.',404);
    if(!ALL_VALID_ASSET_CONDITIONS.has(b.condition))throw E('Choose a valid condition.');
    a.condition=b.condition;
    audit('asset_condition_updated',`${a.asset_tag||('#'+a.id)} ${a.name} -> ${b.condition}`);
    return{ok:true,message:`Condition updated to ${b.condition}.`};
   }
   if(b.a==='maintenance'){
    const a=db.assets.find(x=>x.id===+b.id&&inSc(scope,x.branch_id));if(!a)throw E('Asset not found.',404);
    const dt=String(b.maintenance_date||D0()),desc=String(b.description||'').trim().slice(0,500),cost=b.cost===''||b.cost==null?0:Math.round(parseFloat(b.cost)*100)/100;
    if(!okDate(dt))throw E('Choose a valid maintenance date.');
    if(!desc)throw E('Enter maintenance or repair details.');
    if(!(cost>=0&&cost<1e7))throw E('Enter a valid maintenance cost.');
    let expId=null;
    if(b.create_expense&&cost>0){
     if(!can('expenses')&&!isSuper&&!isDev)throw E('You do not have permission to post expenses.',403);
     const expRow={id:nid(),branch_id:a.branch_id,expense_date:dt,category:'Equipment',amount:cost,description:`Asset Maintenance [${a.asset_tag||('#'+a.id)} ${a.name}]: ${desc}`,receipt_photo:null,status:'pending',logged_by:tag,reviewed_by:null,review_note:null,reviewed_at:null,created_at:new Date().toISOString()};
     db.expenses.unshift(expRow);
     expId=expRow.id;
     audit('expense_logged',`${bn(a.branch_id)}: ${money(cost,branchCur(a.branch_id))} Equipment (${a.name})`);
    }
    const mRow={id:nid(),asset_id:a.id,branch_id:a.branch_id,maintenance_date:dt,description:desc,cost,expense_id:expId,logged_by:tag,created_at:new Date().toISOString()};
    db.asset_maintenance.unshift(mRow);
    audit('asset_maintenance_logged',`${a.asset_tag||('#'+a.id)} ${a.name}: ${desc}`);
    return{ok:true,expense_id:expId,message:expId?'Maintenance logged and pending expense created.':'Maintenance log saved.'};
   }
   const br=+b.branch,qty=parseInt(b.quantity||1,10),val=b.value===''||b.value==null?null:+b.value;
   if(!db.branches.some(x=>x.id===br)||!inSc(scope,br))throw E('Choose a church in your area.');if(!String(b.name||'').trim())throw E('Enter the item name.');if(!(qty>0))throw E('Quantity must be at least 1.');if(val!==null&&!(val>=0))throw E('Enter a valid value.');if(!ALL_VALID_ASSET_CONDITIONS.has(b.condition))throw E('Choose a valid condition.');
   const attChk=validateAttachmentDataUrl(b.photo_url);if(!attChk.ok)throw E(attChk.error);
   const nextTagNum=db.assets.length+1;
   const tagCode=String(b.asset_tag||'').trim().toUpperCase()||`KHI-AST-${String(nextTagNum).padStart(3,'0')}`;
   db.assets.push({id:nid(),branch_id:br,asset_tag:tagCode,name:b.name.trim(),category:b.category||'',quantity:qty,value:val,condition:b.condition,acquired_on:b.acquired_on||null,custodian_department_id:b.custodian_department_id?+b.custodian_department_id:null,custodian_person_id:b.custodian_person_id?+b.custodian_person_id:null,photo_url:attChk.value,notes:b.notes||'',created_by:by});
   audit('asset_added',`${tagCode} ${b.name}`);return{ok:true,message:'Asset added.'}}
  /* attendance, reports, audit, approvals, void, offering-edit */
  if(p==='/api/admin/attendance'){need('attendance');needFlag('attendance');
   if(post){
    if(b.a==='convert'){const x=db.people.find(y=>y.id===+b.id&&inSc(scope,y.branch_id));if(!x||x.kind!=='visitor')throw E('Only a visitor can be made a member.');x.kind='member';audit('visitor_to_member',x.full_name);return{ok:true,message:x.full_name+' is now a member.'}}
    if(b.a==='assign_service_duty'){
     const br=+b.branch||unitScope||db.branches[0]?.id;if(!inSc(scope,br))throw E('That church is outside your area.',403);
     const dt=String(b.service_date||plus(3)),tm=String(b.service_time||'09:00').slice(0,5),tp=String(b.service_type||'Sunday Service').trim();
     let sv=b.service_id?db.services.find(s=>s.id===+b.service_id&&inSc(scope,s.branch_id)):db.services.find(s=>s.branch_id===br&&s.service_date===dt&&s.service_type===tp);
     if(!sv){sv={id:nid(),branch_id:br,service_date:dt,service_time:tm,service_type:tp,is_open:true};db.services.unshift(sv)}
     else if(b.service_time)sv.service_time=tm;
     const dept=db.departments.find(d=>d.id===+b.department_id);if(!dept)throw E('Choose a valid department.');
     syncTargetAssignments('service',sv.id,[...db.duty_assignments.filter(x=>x.target_type==='service'&&x.target_id===sv.id&&x.department_id!==dept.id),{department_id:dept.id,custom_duties:b.custom_duties||dept.standard_duties,sms_enabled:b.sms_enabled!==false}]);
     audit('service_duty_assigned',`${tp} (${dt} ${tm}) · ${dept.name}`);return{ok:true,message:`Duty assigned to ${dept.name} for ${tp}.`}}
    throw E('Bad request')}
   const v=attView(scope,q),us=units();
   const depts=db.departments.filter(d=>isSuper||(d.branch_id!==null&&inSc(scope,d.branch_id))).map(hydrateDept);
   const svcSched=db.duty_assignments.filter(a=>a.target_type==='service').map(a=>hydrateAssignment(a)).filter(Boolean);
   return{summary:us.map(x=>({id:x.id,name:x.label,kind:x.kind,parent_id:x.parent_id,is_main:x.is_main,country_code:x.country_code,currency_code:x.currency_code,members:db.people.filter(y=>y.branch_id===x.id&&y.kind!=='visitor').length,visitors:db.people.filter(y=>y.branch_id===x.id&&y.kind==='visitor').length,latest:latest(x.id)})),services:v.services.filter(s=>!+q.branch||String(s.branch_id)===q.branch),present:v.present,people:v.directory,fellowships:us,departments:depts,serviceSchedules:svcSched}}
  if(p==='/api/admin/report'){need('reports');needFlag('reports');if(q.kind==='budgets'&&!v2On('budgets'))throw E('Branch budgets are currently disabled.',403);
   const intl=sanitizeIntl(db.intl);
   let financial=null,budgets=null,settlements=null;
   if(v2On('expenses')){const fin=report({...q,kind:'financial'},scope);financial={branches:fin.slice(0,-1),churchWide:fin.at(-1)||null}}
   if(v2On('budgets')){const yr=/^\d{4}$/.test(String(q.year||''))?+q.year:+((q.to||q.from||D0()).slice(0,4));budgets={year:yr,rows:budgetVsActual(yr,scope,+q.branch||0,q.country||'ALL')}}
   if(mods.online_giving){
    const from=okDate(q.from||'')?q.from:'1900-01-01',to=okDate(q.to||'')?q.to:'2999-12-31';
    settlements=computeSettlements(scope,String(q.country||'ALL').toUpperCase(),+q.branch||0,from,to,q.currency||intl.consolidationCurrency);
   }
   return{rows:report(q,scope),financial,budgets,settlements,fellowships:units(),intl,modules:mods,features:{'feature.exports':v2On('exports'),'feature.budgets':v2On('budgets')}}}
  if(p==='/api/admin/backups'){sup();
   if(!isDev&&!mods.backups)throw E('Backups & Recovery module is currently disabled.',403);
   if(!post)return{config:db.backup_config,snapshots:db.system_backups.map(({payload,...meta})=>meta),latest:db.system_backups[0]?{...db.system_backups[0],payload:undefined}:null};
   if(b.a==='schedule'){
    const freq=['Daily at 02:00 CAT','Every 12 Hours','Weekly on Sunday 23:00'].includes(b.frequency)?b.frequency:(db.backup_config?.frequency||'Daily at 02:00 CAT');
    const ret=Math.max(1,Math.min(3650,parseInt(b.retention_days||db.backup_config?.retention_days||30,10)||30));
    db.backup_config={frequency:freq,retention_days:ret,encrypted:true};
    audit('backup_schedule_updated',`${freq} · retain ${ret} days`);
    return{ok:true,config:db.backup_config,message:`Backup schedule saved (${freq}, retain ${ret} days).`};
   }
   if(b.a==='snapshot'){
    const snap=await createBackupSnapshot('manual',tag,b.label||'');
    audit('system_backup_created',`${snap.label} [${snap.sha256_hash.slice(0,12)}…]`);
    return{ok:true,snapshot:{...snap,payload:undefined},message:`Snapshot created (${snap.sha256_hash.slice(0,12)}…).`};
   }
   if(b.a==='download'){
    let snap=b.id?db.system_backups.find(x=>x.id===+b.id):db.system_backups[0];
    if(!snap)snap=await createBackupSnapshot('manual',tag,'Export Snapshot');
    audit('system_backup_downloaded',snap.label);
    return{ok:true,filename:`khi-backup-${D0()}-${snap.id}.json`,archive:{format:'KHI-ENCRYPTED-ARCHIVE-V1',label:snap.label,sha256_hash:snap.sha256_hash,created_at:snap.created_at,record_counts:snap.record_counts,payload:snap.payload}};
   }
   if(b.a==='restore'){
    if(b.confirm!==true)throw E('Please confirm backup restoration before proceeding.');
    let payload=null,sha=null,srcLabel='';
    if(b.id){
     const snap=db.system_backups.find(x=>x.id===+b.id);if(!snap)throw E('Snapshot not found.',404);
     payload=snap.payload;sha=snap.sha256_hash;srcLabel=snap.label;
    }else if(b.archive){
     const arch=typeof b.archive==='string'?JSON.parse(b.archive):b.archive;
     payload=arch?.payload||arch;sha=arch?.sha256_hash||null;srcLabel=arch?.label||'Uploaded JSON Archive';
    }else throw E('Choose a snapshot or upload a valid JSON archive.');
    const counts=await restoreBackupPayload(payload,sha);
    audit('system_backup_restored',`Restored from "${srcLabel}" (${counts.offerings} offerings, ${counts.members} members)`);
    return{ok:true,counts,message:`System restored from "${srcLabel}".`};
   }
   throw E('Bad request')}
  if(p==='/api/admin/sms-dispatches'){sup();
   if(!isDev&&!mods.sms_sender_id)throw E('Custom SMS Sender ID & Dispatch Monitor is currently disabled.',403);
   return{senderIdEnabled:mods.sms_sender_id,senderId:mods.sms_sender_id?'KHI':'+260000000',countryRegistry:SENDER_ID_REGISTRY,rows:db.sms_log.slice(0,500).map(r=>({...r,sender_id:r.sender_id||(mods.sms_sender_id?'KHI':'+260000000'),channel:r.channel||'sms',lang:r.lang||'en'}))}}
  if(p==='/api/admin/announcements'){if(!can('announcements')||!v2On('announcements'))throw E('You do not have permission for that.',403);
   const owns=a=>a&&(isSuper||(a.branch_id!==null&&scope.includes(a.branch_id)));
   if(!post){const D=D0();return{canAll:isSuper,smsEnabled:featureEnabled('feature.sms',unitScope),units:units(),announcements:db.announcements.filter(owns).sort((a,c)=>c.id-a.id).map(a=>({...a,branch_label:a.branch_id?bn(a.branch_id):'All branches',active:!a.expires_at||a.expires_at>=D}))}}
   if(b.a==='add'||b.a==='edit'){
    const title=String(b.title||'').trim().slice(0,140),bodyTxt=String(b.body||'').trim().slice(0,2000),exp=String(b.expires_at||'').trim()||null;
    if(!title||!bodyTxt)throw E('Title and body are required.');
    if(exp&&!okDate(exp))throw E('Choose a valid expiry date.');
    const br=b.branch===''||b.branch==null?null:+b.branch;
    if(br===null&&!isSuper)throw E('Choose a branch in your area.',403);
    if(br!==null&&(!db.branches.some(x=>x.id===br)||!inSc(scope,br)))throw E('That church is outside your area.',403);
    const sendScopedSms=()=>{
     if(!b.send_sms||!featureEnabled('feature.sms',br??unitScope))return;
     const scIds=br===null?null:kids(br);
     const phones=db.members.filter(m=>inSc(scIds,m.branch_id)).map(m=>m.phone).filter(Boolean);
     if(phones.length)mockSendSms({to:phones,message:`${title}: ${bodyTxt}`,kind:'announcement',branch_id:br,by:tag})};
    if(b.a==='add'){const row={id:nid(),branch_id:br,title,body:bodyTxt,expires_at:exp,created_by:tag,created_at:new Date().toISOString(),updated_at:new Date().toISOString()};
     db.announcements.unshift(row);audit('announcement_add',`${br?bn(br):'All branches'}: ${title}`);sendScopedSms();return{ok:true,id:row.id,message:'Announcement posted.'}}
    const ex=db.announcements.find(x=>x.id===+b.id);if(!ex)throw E('Announcement not found.',404);if(!owns(ex))throw E('You cannot edit an announcement outside your scope.',403);
    Object.assign(ex,{branch_id:br,title,body:bodyTxt,expires_at:exp,updated_at:new Date().toISOString()});audit('announcement_edit',`#${ex.id} ${title}`);sendScopedSms();return{ok:true,message:'Announcement updated.'}}
   if(b.a==='delete'){const ex=db.announcements.find(x=>x.id===+b.id);if(!ex)throw E('Announcement not found.',404);if(!owns(ex))throw E('You cannot delete an announcement outside your scope.',403);
    db.announcements=db.announcements.filter(x=>x!==ex);audit('announcement_delete',`#${ex.id} ${ex.title}`);return{ok:true,message:'Announcement deleted.'}}
   throw E('Bad request')}
  if(p==='/api/admin/budgets'){if(!can('budgets')||!v2On('budgets'))throw E('You do not have permission for that.',403);
   if(!post){const yr=/^\d{4}$/.test(String(q.year||''))?+q.year:+D0().slice(0,4);return{year:yr,categories:EXP_CATS,units:units(),rows:budgetVsActual(yr,scope,0)}}
   if(b.a==='save'){const br=+b.branch,yr=+b.budget_year,cat=String(b.category||'').trim().slice(0,60),amt=Math.round(parseFloat(b.amount)*100)/100;
    if(!db.branches.some(x=>x.id===br)||!inSc(scope,br))throw E('Choose a church in your area.',403);
    if(!Number.isInteger(yr)||yr<2000||yr>2100)throw E('Enter a valid budget year.');
    if(!cat)throw E('Category is required.');
    if(!(amt>=0&&amt<1e8))throw E('Enter a valid budget amount.');
    const cur=branchCur(br);
    const ex=db.branch_budgets.find(x=>x.branch_id===br&&x.budget_year===yr&&x.category.toLowerCase()===cat.toLowerCase());
    if(ex)Object.assign(ex,{category:cat,amount:amt,updated_by:tag,updated_at:new Date().toISOString()});
    else db.branch_budgets.push({id:nid(),branch_id:br,budget_year:yr,category:cat,amount:amt,updated_by:tag,updated_at:new Date().toISOString()});
    audit('budget_save',`${bn(br)} ${yr} ${cat}: ${money(amt,cur)}`);return{ok:true,message:'Budget saved.'}}
   if(b.a==='delete'){const ex=db.branch_budgets.find(x=>x.id===+b.id);if(!ex)throw E('Budget not found.',404);if(!inSc(scope,ex.branch_id))throw E('That church is outside your area.',403);
    db.branch_budgets=db.branch_budgets.filter(x=>x!==ex);audit('budget_delete',`#${ex.id} ${bn(ex.branch_id)} ${ex.budget_year} ${ex.category}`);return{ok:true,message:'Budget removed.'}}
   throw E('Bad request')}
  if(p==='/api/admin/audit'){need('audit');needFlag('audit');const mine=r=>{const u=(r.actor||'').split(':')[1],s=db.staff.find(x=>x.username===u);return !!s&&s.branch_id!=null&&scope.includes(s.branch_id)};return{rows:db.audit.filter(r=>isSuper||mine(r)).slice(0,300)}}
  if(p==='/api/admin/approvals'&&!post){need('void');if(!v2On('two_step_approval'))throw E('Two-step approval is currently disabled.',403);
   return{threshold:db.threshold,canEditThreshold:isSuper,requests:db.approvals.filter(r=>inSc(scope,r.branch_id)).map(r=>({...r,bn:bn(r.branch_id),isMine:r.requested_by===tag}))}}
  if(post&&p==='/api/admin/approval'){need('void');if(!v2On('two_step_approval'))throw E('Two-step approval is currently disabled.',403);
   const ar=db.approvals.find(x=>x.id===+b.id&&inSc(scope,x.branch_id));if(!ar)throw E('Approval request not found.',404);
   return resolveApproval(ar,b.action==='approve',tag,isDev?(actn,det)=>audit(actn,det):null)}
  if(p==='/api/admin/void'){need('void');
   const reason=String(b.reason||'').trim();if(!reason)throw E('Cannot void this entry.');
   const row=db.offerings.find(x=>x.id===+b.id&&inSc(scope,x.branch_id)&&!x.voided);if(!row)throw E('Cannot void this entry.');
   if(featureEnabled('feature.two_step_approval',row.branch_id)&&row.amount>=db.threshold){
    if(db.approvals.some(x=>x.offering_id===row.id&&x.status==='pending'))throw E('There is already a pending approval request for this entry.');
    const ar={id:nid(),branch_id:row.branch_id,offering_id:row.id,action:'void',amount:row.amount,payload:{reason},reason,requested_by:tag,status:'pending',reviewed_by:null,created_at:new Date().toISOString()};
    db.approvals.unshift(ar);audit('approval_requested',`void #${row.id} (${money(row.amount)}) - ${reason}`);
    return{ok:true,pending:true,request_id:ar.id,message:`Approval required (amount ≥ ${money(db.threshold)}). Pending request sent to a second authorised approver.`}}
   return voidIt(row.id,reason,by,scope,isDev?(actn,det)=>audit(actn,det):null)}
  if(p==='/api/admin/offering-edit'){need('void');
   const reason=String(b.reason||'').trim(),amt=Math.round(parseFloat(b.amount)*100)/100;
   if(!reason)throw E('Please enter a reason for this edit.');if(!(amt>0&&amt<1e7))throw E('Enter a valid amount.');
   const row=db.offerings.find(x=>x.id===+b.id&&inSc(scope,x.branch_id)&&!x.voided);if(!row)throw E('Cannot edit this entry.');
   const cat=String(b.category||row.category).trim().slice(0,80)||row.category;
   const sender=b.sender!==undefined?(String(b.sender||'').trim().slice(0,120)||null):row.sender;
   const note=b.note!==undefined?(String(b.note||'').trim().slice(0,255)||null):row.note;
   if(featureEnabled('feature.two_step_approval',row.branch_id)&&Math.max(row.amount,amt)>=db.threshold){
    if(db.approvals.some(x=>x.offering_id===row.id&&x.status==='pending'))throw E('There is already a pending approval request for this entry.');
    const ar={id:nid(),branch_id:row.branch_id,offering_id:row.id,action:'edit',amount:Math.max(row.amount,amt),payload:{amount:amt,category:cat,sender,note,old_amount:row.amount},reason,requested_by:tag,status:'pending',reviewed_by:null,created_at:new Date().toISOString()};
    db.approvals.unshift(ar);audit('approval_requested',`edit #${row.id} (${money(row.amount)} -> ${money(amt)}) - ${reason}`);
    return{ok:true,pending:true,request_id:ar.id,message:`Approval required (amount ≥ ${money(db.threshold)}). Edit request sent to a second authorised approver.`}}
   return editIt(row,amt,cat,sender,note,reason,tag,isDev?(actn,det)=>audit(actn,det):null)}
  throw E('Not found',404)}
 /* ---------- developer (hidden /dev/, invisible to every other role) ---------- */
 if(p==='/api/dev/pin'){
  const pin=String(b.pin||'').trim();
  if(!pin||pin!=='260260')throw E('Invalid Developer PIN.',401);
  return{ok:true,redirect:'/dev/'};
 }
 if(p==='/api/dev/gate'){if(S.d&&db.dev_accounts.some(x=>x.id===S.d&&x.active))return{ok:true};if(S.m||S.s)throw E('Not found',404);return{login:true}}
 if(p==='/api/dev/logout'){S.d=null;return{ok:true}}
 if(p==='/api/dev/login'){const un=String(b.username||'').trim().toLowerCase(),k='d:'+un;
  if(isLocked(k))throw E('Too many failed attempts. Please wait 15 minutes or ask the Super Admin to unlock.',429);
  const d=db.dev_accounts.find(x=>x.username.toLowerCase()===un&&x.active);
  if(!d||!pwOk('d'+d.id,b.password)){recordFail(k);throw E('Invalid login or account disabled.',401)}
  if(featureEnabled('feature.login_otp',null)){
   const code=genOtp(),challenge=Math.random().toString(36).slice(2)+Date.now().toString(36);
   otps.set(challenge,{role:'developer',userId:d.id,code,attempts:0,expiresAt:Date.now()+OTP_MS});
   let sentTo=null;
   if(featureEnabled('feature.sms',null)&&d.phone){
    const sr=mockSendSms({to:d.phone,message:`Your Kingdom Heralds Developer code is: ${code}. It expires in 10 minutes.`,kind:'staff_otp',by:'developer:'+un});
    if(sr.ok)sentTo=maskPhone(sr.to||d.phone)}
   if(!sentTo)sentTo=maskEmail(d.email||db.profile.email);
   return{ok:true,otp_required:true,challenge,sent_to:sentTo,demo_code:code}}
  clearFail(k);S.d=d.id;S.s=null;devLog(d.id,'login',d.username);return{ok:true}}
 if(p==='/api/dev/first-time-setup'){
  const un=String(b.username||'').trim().toLowerCase(),k='d:'+(un||'timothy');
  if(isLocked(k))throw E('Too many failed attempts. Please wait 15 minutes or ask the Super Admin to unlock.',429);
  const activeDevs=db.dev_accounts.filter(x=>x.active);
  let d=null;
  if(!activeDevs.length){
   if(un&&un!=='timothy')throw E('Developer account not found.',403);
   if(db.dev_accounts.some(x=>x.username.toLowerCase()==='timothy'&&!x.active))throw E('Developer account is disabled.',403);
   d={id:nid(),username:'timothy',full_name:'Timothy',email:'timothy@khi.local',phone:'',active:true,must_change_password:true};
   db.dev_accounts.push(d);db.pw['d'+d.id]=null;
  }else{
   d=un
    ?activeDevs.find(x=>x.username.toLowerCase()===un)
    :activeDevs.slice().sort((a,c)=>(((c.must_change_password||!pwOf('d'+c.id))?1:0)-((a.must_change_password||!pwOf('d'+a.id))?1:0))||((c.username.toLowerCase()==='timothy'?1:0)-(a.username.toLowerCase()==='timothy'?1:0)))[0];
   if(!d)throw E('Developer account not found.',403);
   const hasPw=!!pwOf('d'+d.id);
   if(hasPw&&!d.must_change_password)throw E('Setup already completed — please sign in with your password',403);
   d.must_change_password=true;
  }
  clearFail('d:'+d.username.toLowerCase());S.d=d.id;S.s=null;devLog(d.id,'first_time_setup',d.username);
  return{ok:true,must_change_password:true,username:d.username}}
 if(p==='/api/dev/otp'){
  const ch=String(b.challenge||''),entry=otps.get(ch);
  if(!entry||entry.expiresAt<Date.now()||entry.role!=='developer')throw E('Verification code expired or invalid.',401);
  if(entry.attempts>=5){otps.delete(ch);throw E('Too many invalid codes. Please sign in again.',401)}
  const d=db.dev_accounts.find(x=>x.id===entry.userId&&x.active);
  if(!d)throw E('Not found',404);
  if(String(b.code||'').trim()!==entry.code){entry.attempts++;recordFail('d:'+d.username.toLowerCase());
   if(entry.attempts>=5){otps.delete(ch);throw E('Too many invalid codes. Please sign in again.',401)}
   throw E('Wrong verification code.',401)}
  const k='d:'+d.username.toLowerCase();if(isLocked(k))throw E('Too many failed attempts. Please wait 15 minutes.',429);
  otps.delete(ch);clearFail(k);S.d=d.id;S.s=null;devLog(d.id,'login_otp',d.username);return{ok:true}}
 if(p.startsWith('/api/dev/')){const me=devMe();
  if(p==='/api/dev/me'){S.s=null;return{dev:{id:me.id,username:me.username,full_name:me.full_name,must_change_password:!!me.must_change_password},units:db.branches.map(U),catalog:CATALOG,flags:db.feature_flags}}
  if(p==='/api/dev/password'){const pw=String(b.password||'');if(pw.length<10)throw E('Password must be at least 10 characters.');if(b.confirm!==undefined&&pw!==String(b.confirm||''))throw E('The two passwords do not match.');db.pw['d'+me.id]=pw;me.must_change_password=false;devLog(me.id,'change_password');return{ok:true,message:'Developer password updated.'}}
  if(me.must_change_password)throw E('Please set your permanent password first.',403);
  if(p==='/api/dev/flags'){
   if(!post){const uid=q.unit?+q.unit:null;return{catalog:CATALOG,flags:db.feature_flags,units:db.branches.map(U),futureModules:FUTURE_MODULES,effective:Object.fromEntries(CATALOG.map(c=>[c.key,featureEnabled(c.key,uid)]))}}
   if(b.action==='enable_all_future'||b.action==='disable_all_future'){
    const on=b.action==='enable_all_future';
    for(const fm of FUTURE_MODULES){
     const ex=db.feature_flags.find(f=>f.key===fm.key&&f.unit_id===null);
     if(ex)ex.enabled=on;else db.feature_flags.push({id:nid(),key:fm.key,unit_id:null,enabled:on});
    }
    db.features.assets=on;
    devLog(me.id,'dev_module_toggle',`${on?'Enabled':'Disabled'} all 4 future modules (Demo Preview Mode)`);
    log('developer:'+me.username,'dev_module_toggle',`${on?'Enabled':'Disabled'} all 4 future modules (Global)`);
    return{ok:true,message:on?'All 4 Future Modules enabled in Demo Preview Mode.':'All 4 Future Modules disabled.'};
   }
   const key=String(b.key||'');if(!CATALOG.some(c=>c.key===key))throw E('Unknown feature flag.');
   const uid=b.unit_id===''||b.unit_id==null?null:+b.unit_id;
   if(uid!==null&&!db.branches.some(x=>x.id===uid))throw E('Unknown unit.');
   if(b.enabled===null||b.enabled==='default'){
    db.feature_flags=db.feature_flags.filter(f=>!(f.key===key&&f.unit_id===uid));
    if(key==='stub.assets'&&uid===null)db.features.assets=false;
    devLog(me.id,'flag_clear',`${key}@${uid??'global'}`);
    log('developer:'+me.username,key.startsWith('stub.')?'dev_module_toggle':'dev_feature_toggle',`${key} (${uid?bn(uid):'Global'}) -> default`);
    return{ok:true,message:'Flag reset to inherited/default.'};
   }
   const on=!!b.enabled;const ex=db.feature_flags.find(f=>f.key===key&&f.unit_id===uid);
   if(ex)ex.enabled=on;else db.feature_flags.push({id:nid(),key,unit_id:uid,enabled:on});
   if(key==='stub.assets'&&uid===null)db.features.assets=on;
   devLog(me.id,'flag_set',`${key}@${uid??'global'}=${on}`);
   log('developer:'+me.username,key.startsWith('stub.')?'dev_module_toggle':'dev_feature_toggle',`${key} (${uid?bn(uid):'Global'}) -> ${on?'ON':'OFF'}`);
   return{ok:true,message:`${key} set to ${on?'ON':'OFF'} (${uid?bn(uid):'Global'}).`}}
  if(p==='/api/dev/backups'){
   if(!post)return{enabled:featureEnabled('stub.backups_export',null),config:db.backup_config,snapshots:db.system_backups.map(({payload,...meta})=>meta)};
   if(b.a==='schedule'){
    const freq=['Daily at 02:00 CAT','Every 12 Hours','Weekly on Sunday 23:00'].includes(b.frequency)?b.frequency:(db.backup_config?.frequency||'Daily at 02:00 CAT');
    const ret=Math.max(1,Math.min(3650,parseInt(b.retention_days||db.backup_config?.retention_days||30,10)||30));
    db.backup_config={frequency:freq,retention_days:ret,encrypted:true};
    devLog(me.id,'backup_schedule_updated',`${freq} (${ret}d)`);
    return{ok:true,config:db.backup_config,message:`Backup schedule saved (${freq}).`};
   }
   if(b.a==='snapshot'){
    const snap=await createBackupSnapshot('manual','developer:'+me.username,b.label||'');
    devLog(me.id,'system_backup_created',`${snap.label} [${snap.sha256_hash.slice(0,12)}…]`);
    return{ok:true,snapshot:{...snap,payload:undefined},message:`Snapshot created (${snap.sha256_hash.slice(0,12)}…).`};
   }
   if(b.a==='download'){
    let snap=b.id?db.system_backups.find(x=>x.id===+b.id):db.system_backups[0];
    if(!snap)snap=await createBackupSnapshot('manual','developer:'+me.username,'Dev Export Snapshot');
    devLog(me.id,'system_backup_downloaded',snap.label);
    return{ok:true,filename:`khi-backup-${D0()}-${snap.id}.json`,archive:{format:'KHI-ENCRYPTED-ARCHIVE-V1',label:snap.label,sha256_hash:snap.sha256_hash,created_at:snap.created_at,record_counts:snap.record_counts,payload:snap.payload}};
   }
   if(b.a==='restore'){
    if(b.confirm!==true)throw E('Please confirm backup restoration before proceeding.');
    let payload=null,sha=null,srcLabel='';
    if(b.id){const snap=db.system_backups.find(x=>x.id===+b.id);if(!snap)throw E('Snapshot not found.',404);payload=snap.payload;sha=snap.sha256_hash;srcLabel=snap.label}
    else if(b.archive){const arch=typeof b.archive==='string'?JSON.parse(b.archive):b.archive;payload=arch?.payload||arch;sha=arch?.sha256_hash||null;srcLabel=arch?.label||'Uploaded JSON Archive'}
    else throw E('Choose a snapshot or upload a valid JSON archive.');
    const counts=await restoreBackupPayload(payload,sha);
    devLog(me.id,'system_backup_restored',srcLabel);
    log('developer:'+me.username,'system_backup_restored',`Restored from "${srcLabel}" (${counts.offerings} offerings, ${counts.members} members)`);
    return{ok:true,counts,message:`System restored from "${srcLabel}".`};
   }
   throw E('Bad request')}
  if(p==='/api/dev/sms'){
   const senderOn=featureEnabled('stub.sms_sender_id',null);
   if(!post)return{rows:db.sms_log.slice(0,500).map(r=>({...r,sender_id:r.sender_id||(senderOn?'KHI':'+260000000'),channel:r.channel||'sms',lang:r.lang||'en'})),enabled:featureEnabled('feature.sms',null),senderIdEnabled:senderOn,senderId:senderOn?'KHI':'+260000000',countryRegistry:SENDER_ID_REGISTRY,sandbox:true,configured:true};
   const ph=parsePhone(b.to,'ZM');if(!ph)throw E('Enter a valid international or Zambian phone number (e.g. +260971234567 or +447700900123).');
   const txt=String(b.message||'Kingdom Heralds International: Test SMS from Developer Console.').trim()||'Test SMS';
   const res=mockSendSms({to:ph,message:txt,kind:'test',by:'developer:'+me.username});
   devLog(me.id,'test_sms',`${ph}: ${res.status}`);
   return{ok:res.ok,result:res,message:res.ok?`Test SMS sent to ${ph} (${res.status}${res.cost?', '+res.cost:''}).`:`Error: SMS send failed — ${res.status}`}}
  if(p==='/api/dev/users'){
   if(!post){const lk=new Set(lockedIdents());
    return{staff:db.staff.map(s=>({...s,privileges:s.role==='secretary'?effectiveSecretaryPrivileges(s,db.staff):(s.privileges||[]),delegated_by:s.delegated_by??null,delegated_by_name:s.delegated_by_name||null,delegated_at:s.delegated_at||null,country_code:validCountry(s.country_code,s.branch_id?branchCountry(s.branch_id):'ZM'),preferred_language:validLang(s.preferred_language,s.branch_id?branchLang(s.branch_id):'en'),unit:s.branch_id?bn(s.branch_id):'All',locked:lk.has('s:'+s.username.toLowerCase())})),members:db.members.map(m=>({...m,country_code:memberCountry(m),preferred_language:memberLang(m),unit:bn(m.branch_id),locked:lk.has(m.phone)})),people:db.people.map(x=>({...x,country_code:validCountry(x.country_code,branchCountry(x.branch_id)),preferred_language:personLang(x),unit:bn(x.branch_id)})),devAccounts:db.dev_accounts.map(a=>({...a,locked:lk.has('d:'+a.username.toLowerCase())})),units:db.branches.map(U),grantable:GRANT,delegable:SECRETARY_DELEGABLE,locks:[...lk].map(ident=>({ident}))}}
   const t=b.target;
   if(t==='unlock'){const ident=String(b.ident||'').trim();if(!ident)throw E('Account identifier required.');clearFail(ident);devLog(me.id,'dev_unlock',ident);return{ok:true,message:'Account unlocked.'}}
   if(t==='staff'){
    const chkPrivs=(role,privs)=>{
     if(role==='admin'){const bad=(privs||[]).find(x=>!GRANT.some(g=>g[0]===x));if(bad)throw E(`"${bad}" is reserved for the Super Admin.`);return privs||[]}
     if(role==='secretary'){const chkS=validateDelegatedPrivileges(privs||[],GRANT.map(g=>g[0]),true);if(!chkS.ok)throw E(chkS.error);return chkS.privileges}
     return[]};
    if(b.a==='create'){const role=['superadmin','admin','secretary'].includes(b.role)?b.role:'secretary',br=role==='superadmin'?null:+b.branch,slot=role==='secretary'?(b.slot==='assistant'?'assistant':'main'):null;
     if(String(b.password||'').length<8)throw E('Password must be 8+ characters.');
     if(role!=='superadmin'&&!db.branches.some(x=>x.id===br))throw E('Choose a church unit.');
     if(db.staff.some(s=>s.username===String(b.username||'').trim()))throw E('Username already taken.');
     if(role==='secretary'&&db.staff.some(s=>s.role==='secretary'&&s.branch_id===br&&s.slot===slot))throw E('That slot already has a secretary.');
     const bCc=br?branchCountry(br):'ZM',cc=validCountry(b.country_code,bCc),prefLang=validLang(b.preferred_language,br?branchLang(br):'en'),em=parseEmail(b.email),ph=parsePhone(b.phone,cc);
     const privs=chkPrivs(role,b.privileges);
     const s={id:nid(),role,branch_id:br,slot,privileges:privs,delegated_by:null,delegated_by_name:role==='secretary'&&privs.length?`Developer (${me.full_name})`:null,delegated_at:role==='secretary'&&privs.length?new Date().toISOString():null,username:String(b.username||'').trim(),full_name:String(b.name||'').trim(),email:em,phone:ph,country_code:cc,preferred_language:prefLang,active:true};
     db.staff.push(s);db.pw['s'+s.id]=b.password;devLog(me.id,'dev_create_staff',`${role}:${s.username}`);return{ok:true,message:'Staff account created.'}}
    const s=db.staff.find(x=>x.id===+b.id);if(!s)throw E('Not found',404);
    if(b.a==='update'){const role=['superadmin','admin','secretary'].includes(b.role)?b.role:s.role,br=role==='superadmin'?null:+b.branch_id,slot=role==='secretary'?(b.slot==='assistant'?'assistant':'main'):null;
     if(role!=='superadmin'&&!db.branches.some(x=>x.id===br))throw E('Choose a church unit.');
     const nextCc=b.country_code!==undefined?validCountry(b.country_code,s.country_code||'ZM'):(s.country_code||'ZM');
     const nextLang=b.preferred_language!==undefined?validLang(b.preferred_language,s.preferred_language||'en'):(s.preferred_language||'en');
     const nextPrivs=b.privileges!==undefined?chkPrivs(role,b.privileges):(role==='secretary'||role==='admin'?(s.privileges||[]):[]);
     Object.assign(s,{role,branch_id:br,slot,full_name:String(b.full_name||s.full_name).trim(),username:String(b.username||s.username).trim(),country_code:nextCc,preferred_language:nextLang,privileges:nextPrivs,active:b.active!==undefined?!!b.active:s.active});
     if(role==='secretary'){if(!nextPrivs.length){s.delegated_by=null;s.delegated_by_name=null;s.delegated_at=null}else if(b.privileges!==undefined){s.delegated_by=null;s.delegated_by_name=`Developer (${me.full_name})`;s.delegated_at=new Date().toISOString()}}
     if(role==='admin')cascadeRevokeForAdmin(s,'developer:'+me.username,!s.active);
     devLog(me.id,'dev_update_staff',s.username);return{ok:true,message:'Staff updated.'}}
    if(b.a==='password'){if(String(b.password||'').length<8)throw E('Password must be 8+ characters.');db.pw['s'+s.id]=b.password;devLog(me.id,'dev_set_staff_password',s.username);return{ok:true,message:'Staff password updated.'}}
    if(b.a==='delete'){if(s.role==='admin')cascadeRevokeForAdmin(s,'developer:'+me.username,true);db.staff=db.staff.filter(x=>x!==s);devLog(me.id,'dev_delete_staff',s.username);return{ok:true,message:'Staff deleted.'}}}
   if(t==='member'){
    if(b.a==='create'){const br=+b.branch_id,fbCc=db.branches.some(x=>x.id===br)?branchCountry(br):'ZM',mCc=validCountry(b.country_code,detectPhoneCountry(b.phone,fbCc).code),phChk=validateE164(b.phone,mCc);
     if(!String(b.full_name||'').trim()||!phChk.ok||!db.branches.some(x=>x.id===br)||String(b.password||'').length<6)throw E('Enter name, valid phone, unit and 6+ password.');
     const ph=phChk.e164,mLang=validLang(b.preferred_language,branchLang(br));
     if(db.members.some(x=>x.phone===ph))throw E('Phone already registered.');
     const m={id:nid(),branch_id:br,full_name:b.full_name.trim(),phone:ph,country_code:mCc,preferred_language:mLang,must_change:!!b.must_change,birth_date:b.birth_date||'1990-01-01',marriage_date:b.marriage_date||null,department:b.department||null};
     db.members.push(m);db.pw['m'+m.id]=b.password;db.people.push({id:nid(),branch_id:br,full_name:m.full_name,address:b.address||'Lusaka',phone:ph,country_code:mCc,preferred_language:mLang,kind:'member',member_id:m.id,notes:''});
     devLog(me.id,'dev_create_member',m.full_name);return{ok:true,message:'Member created.'}}
    const m=db.members.find(x=>x.id===+b.id);if(!m)throw E('Not found',404);
    if(b.a==='update'){const br=+b.branch_id||m.branch_id;if(!db.branches.some(x=>x.id===br))throw E('Invalid unit.');
     const mCc=b.country_code!==undefined?validCountry(b.country_code,memberCountry(m)):memberCountry(m);
     const mLang=b.preferred_language!==undefined?validLang(b.preferred_language,memberLang(m)):memberLang(m);
     const nextPh=b.phone!==undefined?parsePhone(b.phone,mCc):m.phone;
     Object.assign(m,{full_name:String(b.full_name||m.full_name).trim(),phone:nextPh||m.phone,country_code:mCc,preferred_language:mLang,branch_id:br,must_change:!!b.must_change});
     db.people.forEach(x=>{if(x.member_id===m.id)Object.assign(x,{full_name:m.full_name,phone:m.phone,country_code:mCc,preferred_language:mLang,branch_id:m.branch_id})});
     devLog(me.id,'dev_update_member','#'+m.id);return{ok:true,message:'Member updated.'}}
    if(b.a==='reset'){const tmp=Math.random().toString(36).slice(2,10);db.pw['m'+m.id]=tmp;m.must_change=true;devLog(me.id,'dev_reset_member_password','#'+m.id);return{ok:true,message:`Temporary password: ${tmp}`}}
    if(b.a==='delete'){db.members=db.members.filter(x=>x!==m);db.people.forEach(x=>{if(x.member_id===m.id)x.member_id=null});devLog(me.id,'dev_delete_member','#'+m.id);return{ok:true,message:'Member deleted.'}}}
   if(t==='person'){
    if(b.a==='create'){const br=+b.branch_id,kind=['member','visitor','leader'].includes(b.kind)?b.kind:'visitor';if(!String(b.full_name||'').trim()||!db.branches.some(x=>x.id===br))throw E('Enter name and church unit.');
     const fbCc=branchCountry(br),pCc=validCountry(b.country_code,b.phone?detectPhoneCountry(b.phone,fbCc).code:fbCc),pLang=validLang(b.preferred_language,branchLang(br));
     const ph=b.phone?parsePhone(b.phone,pCc):null;
     const pe={id:nid(),branch_id:br,full_name:b.full_name.trim(),address:String(b.address||'').trim(),phone:ph,country_code:pCc,preferred_language:pLang,kind,member_id:null,notes:b.notes||'',leader_since:kind==='leader'?D0():null};
     db.people.push(pe);devLog(me.id,'dev_create_person',`${pe.full_name} (${kind})`);return{ok:true,message:'Person added.'}}
    const pe=db.people.find(x=>x.id===+b.id);if(!pe)throw E('Not found',404);
    if(b.a==='update'){const kind=['member','visitor','leader'].includes(b.kind)?b.kind:pe.kind,br=+b.branch_id||pe.branch_id;
     const pCc=b.country_code!==undefined?validCountry(b.country_code,validCountry(pe.country_code,branchCountry(br))):validCountry(pe.country_code,branchCountry(br));
     const pLang=b.preferred_language!==undefined?validLang(b.preferred_language,personLang(pe)):personLang(pe);
     const ph=b.phone===undefined?pe.phone:(String(b.phone||'').trim()?parsePhone(b.phone,pCc):null);
     Object.assign(pe,{full_name:String(b.full_name||pe.full_name).trim(),address:String(b.address??pe.address).trim(),phone:ph,country_code:pCc,preferred_language:pLang,branch_id:br,kind,leader_since:kind==='leader'?(pe.leader_since||D0()):null,notes:b.notes??pe.notes});
     devLog(me.id,'dev_update_person',`${pe.full_name} (${kind})`);return{ok:true,message:'Person updated.'}}
    if(b.a==='delete'){db.people=db.people.filter(x=>x!==pe);devLog(me.id,'dev_delete_person','#'+pe.id);return{ok:true,message:'Person deleted.'}}}
   if(t==='dev'){const d=db.dev_accounts.find(x=>x.id===+b.id);if(!d)throw E('Not found',404);if(b.a==='toggle'){if(d.id===me.id)throw E('Cannot disable your own active account.');d.active=!d.active;devLog(me.id,'dev_toggle',d.username);return{ok:true,message:'Updated.'}}}
   throw E('Bad request')}
  if(p==='/api/dev/impersonate'){
   if(b.kind==='member'){const m=db.members.find(x=>x.id===+b.id);if(!m)throw E('Member not found.',404);S.m=m.id;devLog(me.id,'impersonate',`member:${m.phone}`);return{ok:true,redirect:'/member/home',as:`Member: ${m.full_name}`}}
   if(b.kind==='staff'){const s=db.staff.find(x=>x.id===+b.id&&x.active);if(!s)throw E('Staff account not found or disabled.',404);S.s=s.id;devLog(me.id,'impersonate',`${s.role}:${s.username}`);
    const redir=s.role==='superadmin'?'/superadmin/home':s.role==='admin'?'/admin/home':'/secretary/home';
    return{ok:true,redirect:redir,as:`${s.role}: ${s.full_name}`}}
   throw E('Invalid impersonation target.')}
  if(p==='/api/dev/settings'){
   if(!post)return{settings:[{key:'profile',value:db.profile},{key:'features',value:db.features},{key:'approval_threshold',value:{amount:db.threshold}},...Object.entries(db.extra_settings).map(([key,value])=>({key,value}))],branches:db.branches.map(U)};
   if(b.target==='setting'){const k=String(b.key||'').trim();if(!k)throw E('Key required.');
    if(b.a==='delete'){if(['profile','features','approval_threshold'].includes(k))throw E('Cannot delete core setting.');delete db.extra_settings[k];devLog(me.id,'delete_setting',k);return{ok:true,message:'Setting deleted.'}}
    const val=typeof b.value==='string'?JSON.parse(b.value):b.value;
    if(k==='profile')db.profile=val;else if(k==='features')db.features=val;else if(k==='approval_threshold')db.threshold=Math.max(0,+val?.amount||0);else db.extra_settings[k]=val;
    devLog(me.id,'save_setting',k);return{ok:true,message:'Setting saved.'}}
   if(b.target==='branch'){
    if(b.a==='create'){const n=String(b.name||'').trim(),kind=['center','branch','fellowship'].includes(b.kind)?b.kind:'fellowship',par=b.parent_id?+b.parent_id:null;
     if(!n)throw E('Name required.');
     const parObj=par?db.branches.find(x=>x.id===par):null;
     const cc=String(b.country_code||parObj?.country_code||'ZM').toUpperCase(),cur=String(b.currency_code||parObj?.currency_code||countryOf(cc).currency).toUpperCase(),dl=String(b.default_lang||parObj?.default_lang||'en').toLowerCase();
     const u={id:nid(),name:n,kind,parent_id:par,is_main:!!b.is_main,country_code:cc,currency_code:cur,default_lang:dl,momo_number:b.momo_number||null,code:genUnitCode(n,db.branches)};db.branches.push(u);devLog(me.id,'create_unit',labelOf(u));return{ok:true,message:'Unit added.'}}
    const u=db.branches.find(x=>x.id===+b.id);if(!u)throw E('Not found',404);
    if(b.a==='update'){const par=b.parent_id?+b.parent_id:null;if(par&&kids(u.id).includes(par))throw E('A unit cannot sit under itself or under one of its own fellowships.');
     u.name=String(b.name||u.name).trim();if(b.kind)u.kind=b.kind;u.parent_id=par;u.momo_number=b.momo_number||null;
     if(b.country_code)u.country_code=String(b.country_code).toUpperCase();
     if(b.currency_code)u.currency_code=String(b.currency_code).toUpperCase();
     if(b.default_lang)u.default_lang=String(b.default_lang).toLowerCase();
     devLog(me.id,'update_unit',labelOf(u));return{ok:true,message:'Unit saved.'}}
    if(b.a==='delete'){db.branches=db.branches.filter(x=>x!==u);devLog(me.id,'delete_unit',u.name);return{ok:true,message:'Unit deleted.'}}}
   throw E('Bad request')}
  if(p==='/api/dev/data'){const TABLES={offerings:()=>db.offerings,pledges:()=>db.pledges,pledge_payments:()=>db.payments,expenses:()=>db.expenses,branch_budgets:()=>db.branch_budgets,announcements:()=>db.announcements,engagements:()=>db.engagements,engagement_feedback:()=>db.engagement_feedback,approval_requests:()=>db.approvals,events:()=>db.events,programs:()=>db.programs,services:()=>db.services,attendance:()=>db.attendance,church_departments:()=>db.departments,duty_assignments:()=>db.duty_assignments,department_rosters:()=>db.rosters,dept_sms_dispatches:()=>db.dept_dispatches,notifications:()=>db.notifications,assets:()=>db.assets,asset_maintenance:()=>db.asset_maintenance,online_transactions:()=>db.online_transactions,system_backups:()=>db.system_backups.map(({payload,...m})=>m),sms_log:()=>db.sms_log,audit_log:()=>db.audit,dev_audit:()=>db.dev_audit};
   const tbl=String(q.table||b.table||'offerings');if(!TABLES[tbl])throw E('Unknown table.');
   if(!post)return{table:tbl,tables:Object.keys(TABLES),rows:TABLES[tbl]().slice(0,200)};
   const arr=TABLES[tbl]();
   if(b.a==='create'){const row=typeof b.row==='string'?JSON.parse(b.row):b.row;const item={id:nid(),created_at:new Date().toISOString(),...row};arr.unshift(item);devLog(me.id,'data_create',tbl);return{ok:true,message:'Row created.'}}
   if(b.a==='update'){const row=typeof b.row==='string'?JSON.parse(b.row):b.row;const ex=arr.find(x=>x.id===+b.id);if(!ex)throw E('Row not found.',404);Object.assign(ex,row);devLog(me.id,'data_update',`${tbl}#${b.id}`);return{ok:true,message:'Row updated.'}}
   if(b.a==='delete'){const idx=arr.findIndex(x=>x.id===+b.id);if(idx<0)throw E('Row not found.',404);arr.splice(idx,1);devLog(me.id,'data_delete',`${tbl}#${b.id}`);return{ok:true,message:'Row deleted.'}}
   throw E('Bad request')}
  throw E('Not found',404)}
 throw E('Not found',404)}
