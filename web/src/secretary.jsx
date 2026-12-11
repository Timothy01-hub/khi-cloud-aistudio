import {useCallback,useEffect,useState} from 'react';
import {Link,useNavigate,useParams} from 'react-router-dom';
import {api} from './api.js';
import {SECRETARY_DELEGABLE,currencyOf,formatPhoneDisplay,phoneMatches} from './intl.js';
import {LangSwitcher,useI18n} from './i18n.jsx';
import {AppFooter,BrandLogo,DevPinModal,InternationalPhoneInput,NavMenu,ReceiptCard,RoleSwitcher,Scroll,money,useLogout,when} from './ui.jsx';
import {SecModuleBody} from './admin.jsx';

const useLoginBody=()=>useEffect(()=>{document.body.classList.add('login');return()=>document.body.classList.remove('login')},[]);
const Install=({text})=><a href="#" id="install" hidden onClick={e=>{e.preventDefault();window.khInstall&&window.khInstall()}}>{text}</a>;
const CATS=[['Offering','cat_offering'],['Tithe','cat_tithe'],['Seed','cat_seed'],['Thanksgiving','cat_thanksgiving'],['Building Fund','cat_building']];
const small={padding:'.2rem .6rem',width:'auto'};

export function StaffLogin({app,title}){
 useLoginBody();
 const {t}=useI18n();
 const nav=useNavigate(),[e,setE]=useState(''),[otp,setOtp]=useState(null),[code,setCode]=useState(''),[demo,setDemo]=useState(false),[pinOpen,setPinOpen]=useState(false),[un,setUn]=useState('');
 useEffect(()=>{let alive=true;api('/api/mode').then(r=>{if(alive)setDemo(!!r?.demo)}).catch(()=>{});return()=>{alive=false}},[]);
 const doLogin=async creds=>{setE('');
  try{const r=await api('/api/staff/login',{...creds,app});
   if(r?.otp_required){setOtp({challenge:r.challenge,sent_to:r.sent_to,demo_code:r.demo_code});setCode('');return}
   nav('/home')}catch(x){setE(x.message)}};
 const submit=async ev=>{ev.preventDefault();const f=new FormData(ev.target);await doLogin({username:f.get('username'),password:f.get('password')})};
 const firstTimeSetup=async()=>{setE('');
  try{await api('/api/staff/first-time-setup',{username:un,app});nav('/home')}catch(x){setE(x.message)}};
 const verify=async ev=>{ev.preventDefault();setE('');
  try{await api('/api/staff/otp',{challenge:otp.challenge,code});nav('/home')}catch(x){setE(x.message)}};
 const locTitle=app==='superadmin'?t('signin_superadmin',title):app==='admin'?t('signin_admin',title):app==='secretary'?t('signin_secretary',title):title;
 const hdr=app==='superadmin'?<BrandLogo center title={t('app_title','KINGDOM HERALDS INTERNATIONAL CHURCH')} onTrigger={()=>setPinOpen(true)}/>:<BrandLogo center sub="Raising True Christians who Impact Nations with God's Kingdom" onTrigger={()=>setPinOpen(true)}/>;
 if(otp)return <form onSubmit={verify} className="card login-box">
  <div style={{display:'flex',justifyContent:'flex-end',marginBottom:'.25rem'}}><LangSwitcher compact/></div>
  {hdr}<h2>{locTitle} — {t('verification','Verification')}</h2>
  <p className="muted">{t('otp_prompt','Enter the 6-digit one-time code sent to')} {otp.sent_to||'your email'}.</p>
  {otp.demo_code&&<p className="ok">Demo verification code: <b>{otp.demo_code}</b></p>}
  {e&&<p className="err">{e}</p>}
  <input name="code" placeholder={t('otp_code_ph','6-digit verification code')} inputMode="numeric" maxLength={6} value={code} onChange={ev=>setCode(ev.target.value)} required autoFocus/>
  <button>{t('verify_btn','Verify code')}</button>
  <button type="button" className="ghost" onClick={()=>{setOtp(null);setCode('');setE('')}}>{t('back_btn','Back')}</button></form>;
 return <><form onSubmit={submit} className="card login-box">
  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.4rem',flexWrap:'wrap',marginBottom:'.25rem'}}><RoleSwitcher demo={demo}/><LangSwitcher compact/></div>
  {hdr}<h2>{locTitle}</h2>{e&&<p className="err">{e}</p>}
  <input name="username" placeholder={t('username_ph','Username')} value={un} onChange={ev=>setUn(ev.target.value)} required autoFocus/><input name="password" type="password" placeholder={t('password_ph','Password')} required/><button>{t('signin_btn','Sign in')}</button>
  {app==='superadmin'&&<button type="button" className="ghost" onClick={firstTimeSetup}>{t('first_time_setup','First-time Setup (No password set yet)')}</button>}
  {demo&&app==='superadmin'&&<button type="button" className="ghost" onClick={()=>doLogin({username:'super',password:'demo1234'})}>{t('demo_login','Demo One-Click Login')}</button>}
  <p><Install text="⬇ Install this app"/></p><p className="muted">{t('forgot_pw','Forgot password? Contact the Super Admin.')}</p>
  <div style={{marginTop:'.35rem'}}><button type="button" className="footer-dev-link" onClick={()=>setPinOpen(true)}>v2.6 · Dev Console</button></div></form>
  <DevPinModal open={pinOpen} onClose={()=>setPinOpen(false)}/></>;
}

function CashForm({act,currency='ZMW',countryCode='ZM'}){
 const {t}=useI18n();
 const sym=currencyOf(currency).symbol;
 const [smsPhone,setSmsPhone]=useState('');
 return <form className="card noprint" onSubmit={async e=>{e.preventDefault();const f=e.currentTarget,x=new FormData(f),r=await act('/api/staff/cash',{...Object.fromEntries(x),phone:smsPhone});if(r){f.reset();setSmsPhone('')}}}>
  <h3>{t('sec_cash_title','Record physical cash')} <span className="curr-tag">{currency} · {sym}</span></h3>
  <div className="grid"><input name="amount" type="number" step="0.01" min="0.01" placeholder={`${t('hdr_amount','Amount')} (${sym})`} required/>
   <select name="category">{CATS.map(([v,k])=><option key={v} value={v}>{t(k,v)}</option>)}</select><input name="sender" placeholder="Given by (optional)"/><input name="note" placeholder={`${t('note','Note')} (optional)`}/></div>
  <InternationalPhoneInput value={smsPhone} onChange={setSmsPhone} defaultCountry={countryCode} placeholder="Donor SMS phone (optional)"/>
  <button>{t('save_offering','Save offering')}</button></form>;
}

function PledgePay({owing,act,currency='ZMW'}){
 const {t}=useI18n();
 const sym=currencyOf(currency).symbol;
 const [q,setQ]=useState(''),[mid,setMid]=useState(''),[pid,setPid]=useState(''),[amt,setAmt]=useState('');
 if(!owing.length)return <div className="card noprint"><h3>{t('sec_pledge_title','Record pledge payment')}</h3><p className="muted">No member in this fellowship currently owes a pledge.</p></div>;
 const members=[...new Map(owing.map(o=>[o.member_id,o])).values()].filter(o=>!q||o.member.toLowerCase().includes(q.toLowerCase())||phoneMatches(o.phone,q));
 const mine=owing.filter(o=>String(o.member_id)===mid),cur=owing.find(o=>String(o.id)===pid);
 return <form className="card noprint" onSubmit={async e=>{e.preventDefault();const r=await act('/api/staff/pledge-payment',{pledge:pid,amount:amt});if(r){setMid('');setPid('');setAmt('');setQ('')}}}>
  <h3>{t('sec_pledge_title','Record pledge payment')}</h3><input placeholder="Search member by name or phone…" value={q} onChange={e=>setQ(e.target.value)}/>
  <select value={mid} onChange={e=>{setMid(e.target.value);const m=owing.filter(o=>String(o.member_id)===e.target.value);setPid(m.length===1?String(m[0].id):'')}} required><option value="">1. Choose member…</option>{members.map(o=><option key={o.member_id} value={o.member_id}>{o.member} · {formatPhoneDisplay(o.phone,o.country_code)}</option>)}</select>
  <select value={pid} onChange={e=>setPid(e.target.value)} disabled={!mid} required><option value="">2. Choose pledge…</option>{mine.map(o=><option key={o.id} value={o.id}>{o.program} — owes {money(o.balance,o.currency_code||currency)}</option>)}</select>
  <input type="number" step="0.01" min="0.01" max={cur?cur.balance:undefined} placeholder={cur?`3. Amount paid (max ${money(cur.balance,cur.currency_code||currency)})`:`3. Amount paid (${sym})`} value={amt} onChange={e=>setAmt(e.target.value)} disabled={!cur} required/>
  <button type="button" className="ghost" disabled={!cur} onClick={()=>setAmt(String(cur.balance))}>{t('fill_balance','Fill full balance')}</button><button disabled={!cur}>{t('record_payment','Record payment')}</button></form>;
}

export function secNavItems(d,t=(_,fb)=>fb){
 const fOn=k=>d?.features?.[k]!==false;
 const privs=Array.isArray(d?.me?.privileges)?d.me.privileges:[];
 const hasPriv=k=>privs.includes(k);
 const canVoid=!!(d?.me?.canVoid||hasPriv('void'));
 const canBasicReports=!!(d?.me?.canBasicReports??(d?.me?.canVoid||hasPriv('reports')));
 return [
  fOn('secretary.menu.attendance')&&{key:'attendance',to:'/attendance',label:t('s_attendance','Attendance')},
  canBasicReports&&fOn('secretary.menu.reports')&&{key:'reports',to:'/reports',label:t('s_reports','Reports')},
  hasPriv('members')&&fOn('admin.menu.members')&&{key:'members',to:'/m/members',label:t('tab_members','Members')},
  hasPriv('events')&&fOn('admin.menu.events')&&{key:'events',to:'/m/events',label:t('tab_events','Events')},
  hasPriv('programs')&&fOn('admin.menu.programs')&&{key:'programs',to:'/m/programs',label:t('tab_programs','Programs')},
  hasPriv('announcements')&&fOn('feature.announcements')&&{key:'announcements',to:'/m/announcements',label:t('tab_announcements','Announcements')},
  hasPriv('engagements')&&{key:'engagements',to:'/m/engagements',label:t('tab_engagements','Engagements')},
  hasPriv('departments')&&{key:'departments',to:'/m/departments',label:t('tab_departments','Departments')},
  hasPriv('expenses')&&fOn('feature.expenses')&&{key:'expenses',to:'/m/expenses',label:t('tab_expenses','Expenses')},
  canVoid&&fOn('feature.two_step_approval')&&{key:'approvals',to:'/m/approvals',label:t('tab_approvals','Approvals')},
  hasPriv('audit')&&fOn('admin.menu.audit')&&{key:'audit',to:'/m/audit',label:t('tab_audit','Audit log')}
 ].filter(Boolean);
}

export function SecView({d,msg,act,receipt,onReprint,onCloseReceipt,onLogout}){
 const {t}=useI18n();
 const [editing,setEditing]=useState(null),[pinOpen,setPinOpen]=useState(false);
 const cur=d.me?.currency_code||'ZMW';
 const sym=currencyOf(cur).symbol;
 const fOn=k=>d.features?.[k]!==false;
 const privs=Array.isArray(d.me?.privileges)?d.me.privileges:[];
 const canVoid=!!(d.me?.canVoid||privs.includes('void'));
 const voidIt=id=>{const reason=window.prompt('Reason for voiding this entry? (required)');if(reason)act('/api/staff/void',{id,reason})};
 const saveEdit=async e=>{e.preventDefault();const r=await act('/api/staff/offering-edit',{id:editing.id,amount:editing.amount,category:editing.category,sender:editing.sender,note:editing.note,reason:editing.reason});if(r)setEditing(null)};
 const hasAct=fOn('feature.receipts')||canVoid;
 const navItems=secNavItems(d,t);
 const delegableList=d.me?.delegable||SECRETARY_DELEGABLE;
 return <><header><div style={{display:'flex',alignItems:'center',gap:'.6rem',flexWrap:'wrap',minWidth:0,maxWidth:'100%'}}><BrandLogo sub={d.me.brand||d.me.branch} onTrigger={()=>setPinOpen(true)}/> <span className="muted">· {d.me.name} ({d.me.slot==='main'?'Main Secretary':'Assistant'})</span></div>
  <NavMenu items={navItems} maxDesktop={4} onLangSelect={code=>act('/api/staff/profile',{preferred_language:code})} extra={<><Install text="⬇ Install app"/><RoleSwitcher/></>} onLogout={onLogout}/></header>
 <main>{msg&&<p className={msg.startsWith('Error')?'err noprint':'ok noprint'}>{msg}</p>}
  {privs.length>0&&<div className="card noprint" style={{padding:'.65rem .9rem',borderLeft:'3px solid #38BDF8'}}>
   <div style={{display:'flex',alignItems:'center',gap:'.4rem',flexWrap:'wrap'}}>
    <span className="tag digital">{t('sec_default_duties_badge','Default Secretary Duties (Included)')}</span>
    <span className="tag physical">{t('sec_extra_powers_badge','Extra Powers Delegated by Admin')} ({privs.length})</span>
    {d.me.delegated_by_name&&<span className="muted" style={{fontSize:'.8rem'}}>· {t('sec_delegated_by','Delegated by')}: <b>{d.me.delegated_by_name}</b></span>}
   </div>
   <div style={{display:'flex',alignItems:'center',gap:'.35rem',flexWrap:'wrap',marginTop:'.4rem'}}>
    {privs.map(k=>{const meta=delegableList.find(x=>x.key===k);return <span key={k} className="curr-tag">{meta?.pill||`+ ${k}`}</span>})}
   </div>
  </div>}
  {receipt&&<ReceiptCard r={receipt.receipt} church={receipt.church} onClose={onCloseReceipt}/>}
  {editing&&<form className="card noprint" onSubmit={saveEdit}><h3>{t('edit','Edit')} #{editing.id} ({editing.receipt_no})</h3>
   <div className="grid">
    <input type="number" step="0.01" min="0.01" placeholder={`${t('hdr_amount','Amount')} (${sym})`} value={editing.amount} onChange={e=>setEditing({...editing,amount:e.target.value})} required/>
    <input placeholder={t('hdr_category','Category')} value={editing.category} onChange={e=>setEditing({...editing,category:e.target.value})} required/>
    <input placeholder="Given by" value={editing.sender||''} onChange={e=>setEditing({...editing,sender:e.target.value})}/>
    <input placeholder={t('note','Note')} value={editing.note||''} onChange={e=>setEditing({...editing,note:e.target.value})}/>
   </div>
   <input placeholder="Reason for edit (required)" value={editing.reason} onChange={e=>setEditing({...editing,reason:e.target.value})} required/>
   <div style={{display:'flex',gap:'.5rem'}}><button style={{width:'auto'}}>{t('save','Save')}</button><button type="button" className="ghost" style={{width:'auto'}} onClick={()=>setEditing(null)}>{t('cancel','Cancel')}</button></div></form>}
  <div className={receipt?'noprint':''}>
   {fOn('feature.announcements')&&(d.announcements||[]).length>0&&<div className="card noprint" style={{borderLeft:'4px solid var(--gold, #b8860b)'}}><h3>{t('tab_announcements','Announcements')}</h3>
    {d.announcements.map(a=><div key={a.id} style={{padding:'.45rem 0',borderTop:'1px solid var(--line, #eee)'}}>
     <b>{a.title}</b> <span className="tag digital">{a.branch_label||'All branches'}</span>
     <p style={{margin:'.25rem 0'}}>{a.body}</p>
     {a.expires_at&&<div className="muted">Expires: {a.expires_at}</div>}
    </div>)}
   </div>}
   <CashForm act={act} currency={cur} countryCode={d.me?.country_code||'ZM'}/><PledgePay owing={d.owing} act={act} currency={cur}/>
   {canVoid&&fOn('feature.two_step_approval')&&(d.approvals||[]).length>0&&<div className="card"><h3>Pending two-step approvals (≥ {money(d.threshold??500,cur)})</h3>
    <Scroll><table><thead><tr><th>{t('hdr_action','Action')}</th><th>Entry</th><th className="r">{t('hdr_amount','Amount')}</th><th>Requested by</th><th>Reason</th><th/></tr></thead><tbody>
     {d.approvals.map(r=><tr key={r.id}><td><span className="tag physical">{r.action}</span></td><td>#{r.offering_id}</td><td className="r">{money(r.amount,r.currency_code||cur)}</td>
      <td>{r.requested_by}</td><td>{r.reason}{r.action==='edit'&&r.payload?.amount!=null&&<div className="muted">New amount: {money(r.payload.amount,r.currency_code||cur)}</div>}</td>
      <td style={{display:'flex',gap:'.35rem',flexWrap:'wrap'}}>{r.isMine?<span className="muted">Awaiting another approver</span>:<>
       <button type="button" style={small} onClick={()=>act('/api/staff/approval',{id:r.id,action:'approve'})}>{t('approve','Approve')}</button>
       <button type="button" className="danger" style={small} onClick={()=>act('/api/staff/approval',{id:r.id,action:'reject'})}>{t('reject','Reject')}</button>
      </>}</td></tr>)}
    </tbody></table></Scroll></div>}
   <h3>{t('sec_live_records','Live records')} <span className="muted">· digital payments appear automatically</span></h3>
   <div className="stats">{[[t('today_physical','Today · Physical'),d.totals.pToday],[t('today_digital','Today · Digital'),d.totals.dToday],[t('today_total','Today · Total'),d.totals.pToday+d.totals.dToday],[t('this_month','This month'),d.totals.month]].map(([l,v])=><div className="stat" key={l}><span>{l}</span><b>{money(v,cur)}</b></div>)}</div>
   <div style={{overflowX:'auto'}}><table><thead><tr><th>{t('hdr_receipt','Receipt')}</th><th>{t('hdr_time','Time')}</th><th>{t('hdr_type','Type')}</th><th>{t('hdr_category','Category')}</th><th>{t('hdr_from','From')}</th><th className="r">{t('hdr_amount','Amount')}</th>{hasAct&&<th/>}</tr></thead><tbody>
    {d.recent.map(r=><tr key={r.id} style={r.voided?{opacity:.45,textDecoration:'line-through'}:undefined} title={r.voided?'Voided: '+r.void_reason:undefined}>
     <td style={{fontFamily:'monospace',fontSize:'.8rem'}}>{r.receipt_no||'—'}</td><td>{when(r.created_at)}</td><td><span className={'tag '+r.type}>{r.type}</span></td><td>{r.category}</td><td>{r.sender||'—'}</td><td className="r">{money(r.amount,r.currency_code||cur)}</td>
     {hasAct&&<td style={{display:'flex',gap:'.3rem',flexWrap:'wrap'}}>
      {fOn('feature.receipts')&&onReprint&&<button type="button" className="ghost" style={small} onClick={()=>onReprint(r.id)}>{t('receipt_btn','Receipt')}</button>}
      {canVoid&&!r.voided&&<><button type="button" className="ghost" style={small} onClick={()=>setEditing({id:r.id,receipt_no:r.receipt_no,amount:r.amount,category:r.category,sender:r.sender||'',note:r.note||'',reason:''})}>{t('edit','Edit')}</button><button type="button" className="ghost" style={small} onClick={()=>voidIt(r.id)}>{t('void_action','Void')}</button></>}
     </td>}</tr>)}
   </tbody></table></div>
  </div></main>
  <AppFooter leftText={`Kingdom Heralds International · ${d.me.branch}`} onOpenDev={()=>setPinOpen(true)}/>
  <DevPinModal open={pinOpen} onClose={()=>setPinOpen(false)}/></>;
}

export function SecHome(){
 const nav=useNavigate(),[d,setD]=useState(null),[msg,setMsg]=useState(''),[receipt,setReceipt]=useState(null);
 const load=useCallback(async()=>{try{setD(await api('/api/staff/home'))}catch(x){x.status===401?nav('/'):setMsg('Error: '+x.message)}},[nav]);
 useEffect(()=>{load()},[load]);
 useEffect(()=>{const t=setInterval(()=>api('/api/staff/feed').then(f=>setD(v=>v&&{...v,...f})).catch(()=>{}),10000);return()=>clearInterval(t)},[]);
 const act=async(path,body)=>{try{const r=await api(path,body);setMsg(r.message||'');await load();return r}catch(x){setMsg('Error: '+x.message)}};
 const onReprint=async id=>{try{setReceipt(await api('/api/staff/receipt?id='+id))}catch(x){setMsg('Error: '+x.message)}};
 if(!d)return <p className="muted" style={{padding:'2rem'}}>{msg||'Loading…'}</p>;
 return <SecView d={d} msg={msg} act={act} receipt={receipt} onReprint={onReprint} onCloseReceipt={()=>setReceipt(null)} onLogout={async()=>{await api('/api/staff/logout',{}).catch(()=>{});nav('/')}}/>;
}

export function SecModule(){
 const {tab}=useParams(),{t}=useI18n(),nav=useNavigate(),logout=useLogout();
 const [d,setD]=useState(null),[err,setErr]=useState(''),[pinOpen,setPinOpen]=useState(false);
 useEffect(()=>{api('/api/staff/home').then(setD).catch(x=>x.status===401?nav('/'):setErr(x.message))},[nav]);
 if(err)return <main><p className="err">{err}</p><p><Link to="/home">Back to Dashboard</Link></p></main>;
 if(!d)return <p className="muted" style={{padding:'2rem'}}>Loading…</p>;
 const navItems=secNavItems(d,t);
 const allowed=navItems.some(it=>it.key===tab&&it.to===`/m/${tab}`);
 const headerItems=[
  {key:'home',to:'/home',label:t('tab_overview','Dashboard'),active:false},
  ...navItems.map(it=>({...it,active:it.to===`/m/${tab}`}))
 ];
 return <><header><div style={{display:'flex',alignItems:'center',gap:'.6rem',flexWrap:'wrap',minWidth:0,maxWidth:'100%'}}><BrandLogo sub={d.me.brand||d.me.branch} onTrigger={()=>setPinOpen(true)}/> <span className="muted">· {d.me.name} ({d.me.slot==='main'?'Main Secretary':'Assistant'})</span></div>
  <NavMenu items={headerItems} maxDesktop={4} onLangSelect={code=>api('/api/staff/profile',{preferred_language:code}).catch(()=>{})} extra={<><Install text="⬇ Install app"/><RoleSwitcher/></>} onLogout={logout}/></header>
  <main key={tab}>{allowed?<SecModuleBody tab={tab}/>:<div className="card"><h3>Access not permitted</h3><p className="muted">This module has not been delegated to your Secretary account by your Branch Admin.</p><Link to="/home">Return to Dashboard</Link></div>}</main>
  <AppFooter leftText={`Kingdom Heralds International · ${d.me.branch}`} onOpenDev={()=>setPinOpen(true)}/>
  <DevPinModal open={pinOpen} onClose={()=>setPinOpen(false)}/></>;
}
