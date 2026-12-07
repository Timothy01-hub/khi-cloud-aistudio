import {useCallback,useEffect,useState} from 'react';
import {Link,useNavigate,useSearchParams} from 'react-router-dom';
import {api} from './api.js';
import {allCountryOf,currencyOf,formatPhoneDisplay} from './intl.js';
import {LangSwitcher,useI18n} from './i18n.jsx';
import {AppFooter,BrandLogo,CountrySelect,DevPinModal,FlagLangBadge,InternationalPhoneInput,LanguageSelect,MyDepartmentsView,NavMenu,OnlineGivingModal,ReceiptCard,RoleSwitcher,Scroll,UnitOptions,money} from './ui.jsx';

const fmt=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const useLoginBody=()=>useEffect(()=>{document.body.classList.add('login');return()=>document.body.classList.remove('login')},[]);
const Install=({text})=><a href="#" id="install" hidden onClick={e=>{e.preventDefault();window.khInstall&&window.khInstall()}}>{text}</a>;
const small={padding:'.2rem .6rem',width:'auto'};

export function Login(){
 useLoginBody();
 const {t}=useI18n();
 const nav=useNavigate(),[sp]=useSearchParams(),[e,setE]=useState(''),[otp,setOtp]=useState(null),[code,setCode]=useState(''),[pinOpen,setPinOpen]=useState(false);
 const submit=async ev=>{ev.preventDefault();const f=new FormData(ev.target);setE('');
  try{const r=await api('/api/member/login',{phone:f.get('phone'),password:f.get('password')});
   if(r?.otp_required){setOtp({challenge:r.challenge,sent_to:r.sent_to,demo_code:r.demo_code});setCode('');return}
   nav('/home')}catch(x){setE(x.message)}};
 const verify=async ev=>{ev.preventDefault();setE('');
  try{await api('/api/member/otp',{challenge:otp.challenge,code});nav('/home')}catch(x){setE(x.message)}};
 if(otp)return <form onSubmit={verify} className="card login-box">
  <div style={{display:'flex',justifyContent:'flex-end',marginBottom:'.25rem'}}><LangSwitcher compact/></div>
  <BrandLogo center sub="Raising True Christians who Impact Nations with God's Kingdom"/><h2>{t('signin_member','Member Sign in')} — {t('verification','Verification')}</h2>
  <p className="muted">{t('otp_prompt','Enter the 6-digit one-time code sent to')} {otp.sent_to||'your phone'}.</p>
  {otp.demo_code&&<p className="ok">Demo verification code: <b>{otp.demo_code}</b></p>}
  {e&&<p className="err">{e}</p>}
  <input name="code" placeholder={t('otp_code_ph','6-digit verification code')} inputMode="numeric" maxLength={6} value={code} onChange={ev=>setCode(ev.target.value)} required autoFocus/>
  <button>{t('verify_btn','Verify code')}</button>
  <button type="button" className="ghost" onClick={()=>{setOtp(null);setCode('');setE('')}}>{t('back_btn','Back')}</button></form>;
 return <><form onSubmit={submit} className="card login-box">
  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.4rem',flexWrap:'wrap',marginBottom:'.25rem'}}><RoleSwitcher/><LangSwitcher compact/></div>
  <BrandLogo center sub="Raising True Christians who Impact Nations with God's Kingdom" onTrigger={()=>setPinOpen(true)}/><h2>{t('signin_member','Member Sign in')}</h2>
  {sp.get('registered')&&!e&&<p className="ok">Registration successful! Please sign in.</p>}{e&&<p className="err">{e}</p>}
  <InternationalPhoneInput name="phone" placeholder={t('phone_ph','Phone number')} required autoFocus/><input name="password" type="password" placeholder={t('password_ph','Password')} required/><button>{t('signin_btn','Sign in')}</button>
  <p><Install text="⬇ Install this app"/></p><p className="muted">New member? <Link to="/register">Create an account</Link></p>
  <div style={{marginTop:'.35rem'}}><button type="button" className="footer-dev-link" onClick={()=>setPinOpen(true)}>v2.6 · Dev Console</button></div></form>
  <DevPinModal open={pinOpen} onClose={()=>setPinOpen(false)}/></>;
}

export function Register(){
 useLoginBody();
 const {t,setEnabledLanguages}=useI18n();
 const nav=useNavigate(),[bs,setBs]=useState([]),[ds,setDs]=useState([]),[deptOn,setDeptOn]=useState(true),[activeCountries,setActiveCountries]=useState(null),[e,setE]=useState(''),
 [v,setV]=useState({name:'',phone:'',country_code:'ZM',preferred_language:'',address:'',branch:'',password:'',password2:'',birth:'',married:false,marriage:'',department:'',agree:false,countryTouched:false,langTouched:false}),
 set=k=>ev=>setV(x=>({...x,[k]:ev.target.type==='checkbox'?ev.target.checked:ev.target.value}));
 useEffect(()=>{
  api('/api/branches').then(setBs).catch(()=>{});
  api('/api/intl').then(r=>{
   if(r?.enabledLanguages?.length)setEnabledLanguages(r.enabledLanguages);
   if(r?.enabledCountries?.length)setActiveCountries(r.enabledCountries);
  }).catch(()=>{});
 },[setEnabledLanguages]);
 useEffect(()=>{const q=v.branch?'?unit='+v.branch:'';api('/api/departments'+q).then(x=>{setDs(x);setDeptOn(x.length>0)}).catch(()=>{});api('/api/features'+q).then(f=>{if(f&&f['feature.departments']===false)setDeptOn(false)}).catch(()=>{})},[v.branch]);
 const selUnit=bs.find(b=>String(b.id)===String(v.branch));
 const selCountry=allCountryOf(v.country_code||selUnit?.country_code||'ZM');
 const onBranchChange=ev=>{
  const bid=ev.target.value;
  const u=bs.find(b=>String(b.id)===String(bid));
  setV(x=>({
   ...x,
   branch:bid,
   country_code:!x.countryTouched&&u?.country_code?u.country_code:x.country_code,
   preferred_language:!x.langTouched&&u?.default_lang?u.default_lang:x.preferred_language
  }));
 };
 const submit=async ev=>{ev.preventDefault();setE('');try{
  const {countryTouched:_,langTouched:__,...payload}=v;
  await api('/api/member/register',{...payload,country_code:v.country_code||'ZM',preferred_language:v.preferred_language||selUnit?.default_lang||'en',marriage:v.married?v.marriage:''});
  nav('/?registered=1')}catch(x){setE(x.message)}};
 return <form onSubmit={submit} className="card login-box">
  <div style={{display:'flex',justifyContent:'flex-end',marginBottom:'.25rem'}}><LangSwitcher compact/></div>
  <BrandLogo center sub="Raising True Christians who Impact Nations with God's Kingdom"/><h2>{t('create_account','Create account')}</h2>{e&&<p className="err">{e}</p>}
  <input placeholder={t('full_name_ph','Full name')} value={v.name} onChange={set('name')} required/>
  <InternationalPhoneInput value={v.phone} countryCode={v.country_code} activeCountries={activeCountries} onCountryChange={cc=>setV(x=>({...x,country_code:cc,countryTouched:true}))} onChange={(val,meta)=>setV(x=>({...x,phone:val,country_code:meta?.countryCode||x.country_code}))} placeholder={`Phone number (${selCountry.sampleMomo})`} required/>
  <input placeholder={t('home_address_ph','Home address')} value={v.address} onChange={set('address')} required/>
  <label className="muted" style={{textAlign:'left'}}>{t('date_of_birth','Date of birth')}<input type="date" value={v.birth} onChange={set('birth')} max={new Date().toISOString().slice(0,10)} required/></label>
  <label className="muted" style={{display:'flex',gap:'.5rem',textAlign:'left'}}><input type="checkbox" style={{width:'auto'}} checked={v.married} onChange={set('married')}/> <span>{t('i_am_married','I am married')}</span></label>
  {v.married&&<label className="muted" style={{textAlign:'left'}}>{t('date_of_marriage','Date of marriage')}<input type="date" value={v.marriage} onChange={set('marriage')} max={new Date().toISOString().slice(0,10)} required/></label>}
  <select value={v.branch} onChange={onBranchChange} required><option value="">Choose your fellowship…</option><UnitOptions units={bs}/></select>
  <div className="grid" style={{textAlign:'left',gap:'.5rem'}}>
   <label className="muted">{t('country_lbl','Country')}<CountrySelect value={v.country_code} activeCountries={activeCountries} onChange={cc=>setV(x=>({...x,country_code:cc,countryTouched:true}))}/></label>
   <label className="muted">{t('pref_lang_lbl','Preferred Language')}<LanguageSelect value={v.preferred_language} onChange={pl=>setV(x=>({...x,preferred_language:pl,langTouched:true}))} includeAuto autoLabel="Branch default"/></label>
  </div>
  {deptOn&&<label className="muted" style={{textAlign:'left'}}>I am registering as<select value={v.department} onChange={set('department')}><option value="">Member</option>{ds.map(x=><option key={x} value={x}>{x} department</option>)}</select></label>}
  <input type="password" placeholder="Password (6+ characters)" value={v.password} onChange={set('password')} required/><input type="password" placeholder={t('confirm_pw_ph','Confirm password')} value={v.password2} onChange={set('password2')} required/>
  <label className="muted" style={{display:'flex',gap:'.5rem',textAlign:'left'}}><input type="checkbox" style={{width:'auto'}} checked={v.agree} onChange={set('agree')} required/> <span>I have read and agree to the <Link to="/privacy" target="_blank">{t('privacy_notice','Privacy Notice')}</Link>.</span></label>
  <button>Register</button><p className="muted">Already registered? <Link to="/">Sign in</Link></p></form>;
}

export function Privacy(){useLoginBody();return <div className="card login-box" style={{textAlign:'left',maxWidth:640}}><BrandLogo center sub="Raising True Christians who Impact Nations with God's Kingdom"/><h2>Privacy Notice — Kingdom Heralds International</h2>
 <p><b>What we keep:</b> your name, phone number, home address, fellowship, attendance, pledges and the payments recorded against them. Your phone's location is used only while you press "Get directions", on your device, and is never stored by us.</p>
 <p><b>Why:</b> to run church programs, record pledges and payments, remind you of pledges, and tell you about events.</p>
 <p><b>Who can see it:</b> the secretaries of your fellowship and the church's system administrator. We do not sell or share your information.</p>
 <p><b>Your rights:</b> you may ask the church office to show you, correct or delete your information, and withdraw your consent at any time (some financial records may have to be kept). Contact: kingdomheralds.info@gmail.com.</p>
 <p className="muted">Draft: please have it reviewed against Zambia's Data Protection Act, 2021 before going live.</p><Link to="/register">← Back</Link></div>}

export function Blocked(){useLoginBody();return <div className="card login-box"><h2>Access blocked</h2><p>Switch off any VPN or proxy, make sure you are in Zambia, then refresh. If you think this is a mistake, contact the church office.</p></div>}

const Geo=({r,k})=>r.lat==null?null:<><button type="button" className="ghost" data-k={k} data-lat={r.lat} data-lng={r.lng} data-name={r.title} onClick={e=>window.khRoute(e.currentTarget)}>📍 Get directions from my location</button><div className="map" id={'map-'+k} hidden/><p className="muted" id={'info-'+k}/></>;

export function About({brand}){const [p,setP]=useState({vision:'To reach all nations for Christ',mission:"Raising true Christians who will impact nations with God's kingdom.",founded:2015,email:'kingdomheralds.info@gmail.com'});
 useEffect(()=>{api('/api/about').then(setP).catch(()=>{})},[]);
 return <div className="card"><div style={{marginBottom:'.6rem'}}><BrandLogo sub={brand}/></div><p className="muted">Serving since {p.founded}</p>
  <p><b>Our vision</b><br/>{p.vision}.</p><p><b>Our mission</b><br/>{p.mission}</p>
  <p><b>Contact us</b><br/><a href={'mailto:'+p.email}>{p.email}</a></p></div>}

export function GivingView({giving,stmtYear,onYearChange,openReceipt,setOpenReceipt,currency='ZMW',onlineEnabled=false,onOpenOnline}){
 const {t}=useI18n();
 if(!giving)return <p className="muted">Loading…</p>;
 const st=giving.statement||{year:stmtYear,years:[],rows:[],byType:{},byMethod:{},total:0,member:{},profile:{}};
 const cur=st.member?.currency_code||currency||'ZMW';
 const canOnline=onlineEnabled&&giving?.modules?.online_giving===true;
 return <>
  {openReceipt&&<ReceiptCard r={openReceipt} church={st.profile} onClose={()=>setOpenReceipt(null)}/>}
  {canOnline&&<div className="card noprint" style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.75rem',flexWrap:'wrap',borderLeft:'4px solid #38BDF8'}}>
   <div>
    <b>{t('online_giving_title','Give Online (Mobile Money / Card)')}</b>
    <div className="muted" style={{fontSize:'.84rem'}}>MTN MoMo, Airtel Money, Zamtel Kwacha &amp; Visa / Mastercard</div>
   </div>
   <button type="button" style={{width:'auto'}} onClick={()=>onOpenOnline?.('')}>{t('give_online_btn','Give Online (Mobile Money / Card)')}</button>
  </div>}
  <div className={'card'+(openReceipt?' noprint':' noprint')}>
   <h3>{t('my_giving_receipts','My giving receipts')}</h3>
   {!giving.receipts?.length?<p className="muted">No receipts recorded yet.</p>:<Scroll><table>
    <thead><tr><th>{t('hdr_receipt_no','Receipt No')}</th><th>{t('hdr_date','Date')}</th><th>{t('hdr_category','Category')}</th><th>{t('hdr_method','Method')}</th><th className="r">{t('hdr_amount','Amount')}</th><th>{t('hdr_status','Status')}</th><th/></tr></thead>
    <tbody>{giving.receipts.map(r=><tr key={r.id} style={r.voided?{opacity:.45,textDecoration:'line-through'}:undefined}>
     <td style={{fontFamily:'monospace'}}>{r.receipt_no}</td><td>{r.date}</td><td>{r.category}</td><td><span className={'tag '+r.type}>{r.type}</span></td>
     <td className="r">{money(r.amount,r.currency_code||cur)}</td><td>{r.voided?t('badge_voided','Voided'):t('badge_issued','Issued')}</td>
     <td><button type="button" className="ghost" style={small} onClick={()=>setOpenReceipt(r)}>{t('receipt_btn','Receipt')}</button></td>
    </tr>)}</tbody></table></Scroll>}
  </div>
  <div className={'card'+(openReceipt?' noprint':'')}>
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',flexWrap:'wrap',gap:'1rem',marginBottom:'.8rem'}}>
    <BrandLogo sub={st.member?.brand||st.member?.branch}/>
    <div style={{textAlign:'right'}}><b>{`${t('annual_statement','ANNUAL GIVING STATEMENT')} (${st.year})`}</b><div className="muted">{st.member?.full_name} · {formatPhoneDisplay(st.member?.phone,st.member?.country_code)} <FlagLangBadge countryCode={st.member?.country_code||'ZM'} lang={st.member?.preferred_language||'en'}/></div></div>
   </div>
   <div className="noprint" style={{display:'flex',gap:'.6rem',alignItems:'center',flexWrap:'wrap',marginBottom:'.8rem'}}>
    <label className="muted" style={{display:'inline-flex',alignItems:'center',gap:'.4rem'}}>Year
     <select aria-label="Statement year" style={{width:'auto'}} value={stmtYear||st.year} onChange={e=>onYearChange?.(e.target.value)}>
      {(st.years?.length?st.years:[st.year]).map(y=><option key={y} value={y}>{y}</option>)}
     </select>
    </label>
    <button type="button" style={{width:'auto'}} onClick={()=>{setOpenReceipt(null);window.print()}}>{t('download_statement','Download yearly statement')}</button>
   </div>
   <h4>{`Totals by giving type (${st.year})`}</h4>
   {!Object.keys(st.byType||{}).length?<p className="muted">No active contributions recorded in {st.year}.</p>:<>
    <Scroll><table><thead><tr><th>Type / Category</th><th className="r">Total given</th></tr></thead><tbody>
     {Object.entries(st.byType).map(([k,v])=><tr key={k}><td>{k}</td><td className="r">{money(v,cur)}</td></tr>)}
     <tr><td><b>{`Total (${st.year})`}</b></td><td className="r"><b>{money(st.total,cur)}</b></td></tr>
    </tbody></table></Scroll>
    <h4 style={{marginTop:'.9rem'}}>{`Itemized contributions (${st.year})`}</h4>
    <Scroll><table><thead><tr><th>{t('hdr_date','Date')}</th><th>{t('hdr_receipt_no','Receipt No')}</th><th>{t('hdr_category','Category')}</th><th>{t('hdr_method','Method')}</th><th>{t('church','Church')}</th><th className="r">{t('hdr_amount','Amount')}</th></tr></thead><tbody>
     {st.rows.map(r=><tr key={r.id}><td>{r.date}</td><td style={{fontFamily:'monospace'}}>{r.receipt_no}</td><td>{r.category}</td><td>{r.type}</td><td>{r.branch}</td><td className="r">{money(r.amount,r.currency_code||cur)}</td></tr>)}
    </tbody></table></Scroll>
   </>}
   {st.profile?.email&&<p className="muted" style={{marginTop:'.8rem'}}>Official statement issued by Kingdom Heralds International · {st.profile.email}</p>}
  </div>
 </>;
}

export function HomeView({d,tab,msg,alerts,giving,stmtYear,onYearChange,openReceipt,setOpenReceipt,act,go,onLogout,onRefresh}){
 const {t,setLang}=useI18n();
 const [fbMsg,setFbMsg]=useState({}),[fbConf,setFbConf]=useState({}),[pinOpen,setPinOpen]=useState(false);
 const [onlineOpen,setOnlineOpen]=useState(false),[onlinePledgeId,setOnlinePledgeId]=useState('');
 const [prefPhone,setPrefPhone]=useState(d.me?.phone||'');
 const [prefCountry,setPrefCountry]=useState(d.me?.country_code||'ZM');
 const [prefLang,setPrefLang]=useState(d.me?.preferred_language||'en');
 useEffect(()=>{
  setPrefPhone(d.me?.phone||'');
  setPrefCountry(d.me?.country_code||'ZM');
  setPrefLang(d.me?.preferred_language||'en');
 },[d.me?.phone,d.me?.country_code,d.me?.preferred_language]);
 const f=d.features||{},show=k=>f[k]!==false;
 const onlineOn=d.modules?.online_giving===true;
 const openOnlineFor=(pid='')=>{if(!onlineOn)return;setOnlinePledgeId(pid);setOnlineOpen(true)};
 const cur=d.me?.currency_code||'ZMW';
 const sym=currencyOf(cur).symbol;
 const navItems=[
  show('member.menu.events')&&{key:'events',label:t('m_events','Events'),active:tab==='events',onClick:()=>go('events')},
  show('member.menu.pledges')&&{key:'pledges',label:t('m_pledges','Pledges'),active:tab==='pledges',onClick:()=>go('pledges')},
  show('feature.receipts')&&{key:'giving',label:t('m_giving','Giving'),active:tab==='giving',onClick:()=>go('giving')},
   (show('feature.departments')||d.me?.dept_count>0||tab==='departments')&&{key:'departments',label:t('m_departments','My Departments'),active:tab==='departments',onClick:()=>go('departments')},
  show('member.menu.alerts')&&{key:'alerts',label:<>{t('m_alerts','Alerts')} <span className="badge" id="bc">{d.unread}</span></>,active:tab==='alerts',onClick:()=>go('alerts')},
  show('member.menu.account')&&{key:'account',label:t('m_account','Account'),active:tab==='account',onClick:()=>go('account')},
  show('member.menu.about')&&{key:'about',label:t('m_about','About us'),active:tab==='about',onClick:()=>go('about')}
 ].filter(Boolean);
 const pledge=async e=>{e.preventDefault();const f=e.currentTarget,x=new FormData(f),r=await act('/api/member/pledge',{program:x.get('program'),amount:x.get('amount')});if(r)f.reset()};
 const pw=async e=>{e.preventDefault();const f=e.currentTarget,x=new FormData(f),r=await act('/api/member/password',{old:x.get('old'),new:x.get('new'),new2:x.get('new2')});if(r)f.reset()};
 const savePrefs=async e=>{e.preventDefault();const r=await act('/api/member/profile',{country_code:prefCountry,preferred_language:prefLang,phone:prefPhone});if(r)setLang(prefLang)};
 const submitEngFb=async(ev,engId)=>{
  ev.preventDefault();
  const message=String(fbMsg[engId]||'').trim();
  if(!message)return;
  const r=await act('/api/member/engagement-feedback',{engagement_id:engId,message,is_confidential:!!fbConf[engId]});
  if(r){setFbMsg(x=>({...x,[engId]:''}));setFbConf(x=>({...x,[engId]:false}))}
 };
 return <><header><div style={{display:'flex',alignItems:'center',gap:'.6rem',flexWrap:'wrap',minWidth:0,maxWidth:'100%'}}><BrandLogo sub={d.me.brand||d.me.branch} onTrigger={()=>setPinOpen(true)}/> <span className="muted">· {d.me.name}</span> <FlagLangBadge countryCode={d.me.country_code||'ZM'} lang={d.me.preferred_language||'en'}/></div>
  <NavMenu items={navItems} maxDesktop={4} onLangSelect={code=>{setPrefLang(code);act('/api/member/profile',{preferred_language:code})}} extra={<><Install text="⬇ Install app"/><RoleSwitcher/></>} onLogout={onLogout}/></header>
 <main>{msg&&<p className={msg.startsWith('Error')?'err':'ok'}>{msg}</p>}
  {show('feature.announcements')&&(d.announcements||[]).length>0&&<div className="card noprint" style={{borderLeft:'4px solid var(--gold, #b8860b)'}}><h3>{t('tab_announcements','Announcements')}</h3>
   {d.announcements.map(a=><div key={a.id} style={{padding:'.45rem 0',borderTop:'1px solid var(--line, #eee)'}}>
    <b>{a.title}</b> <span className="tag digital">{a.branch_label||'All branches'}</span>
    <p style={{margin:'.25rem 0'}}>{a.body}</p>
    {a.expires_at&&<div className="muted">Until {fmt(a.expires_at)}</div>}
   </div>)}
  </div>}
  {show('feature.engagement_banns')&&(d.engagements||[]).length>0&&<div className="card noprint engagement-notice"><h3>💍 {t('tab_engagements','Engagements')}</h3>
   {d.engagements.map(eng=><div key={eng.id} style={{padding:'.55rem 0',borderTop:'1px solid var(--line)'}}>
    <div style={{display:'flex',alignItems:'center',gap:'.45rem',flexWrap:'wrap'}}>
     <b>{eng.groom_name} &amp; {eng.bride_name}</b>
     <span className="tag digital">{eng.branch_label||'Church-Wide'}</span>
     <span className="curr-tag">{eng.banns_days||21}d</span>
    </div>
    <p style={{margin:'.35rem 0'}}>{eng.notice_text}</p>
    <div className="muted" style={{marginBottom:'.45rem'}}>{t('hdr_date','Date')}: {fmt(eng.announcement_date)}</div>
    <form onSubmit={ev=>submitEngFb(ev,eng.id)}>
     <textarea rows={2} aria-label={`Confidential feedback for ${eng.groom_name} and ${eng.bride_name}`} placeholder="Share any biblical, legal, or pastoral concern confidentially with church leadership…" value={fbMsg[eng.id]||''} onChange={ev=>setFbMsg(x=>({...x,[eng.id]:ev.target.value}))} required/>
     <label className="muted" style={{display:'inline-flex',alignItems:'center',gap:'.45rem',margin:'.25rem 0',width:'auto'}}>
      <input type="checkbox" style={{width:'auto',margin:0}} checked={!!fbConf[eng.id]} onChange={ev=>setFbConf(x=>({...x,[eng.id]:ev.target.checked}))}/>
      <span>{t('eng_confidential_chk','Submit confidentially (hide my name from notice / mark Confidential)')}</span>
     </label>
     <div><button style={{width:'auto'}}>{t('eng_submit_btn','Submit Confidentially to Leadership')}</button></div>
    </form>
   </div>)}
  </div>}
  {show('feature.self_checkin')&&d.services.map(s=><div className="card noprint" key={s.id}><b>⛪ {s.type} is on today</b>{s.here?<p>✔ You are checked in. God bless you!</p>:<button onClick={()=>act('/api/member/checkin',{id:s.id})}>I am here — check me in</button>}</div>)}
  {tab==='events'&&show('member.menu.events')&&<><h3>Upcoming events</h3>{d.events.length?d.events.map(e=><div className="card ev" key={e.id}>{e.banner&&<img src={e.banner} alt=""/>}<div><h3>{e.title}{e.event_date===d.today&&<> <span className="badge">TODAY</span></>}</h3><p>📅 {fmt(e.event_date)}<br/>📍 {e.location}</p><p className="muted">{e.description}</p><Geo r={e} k={'e'+e.id}/></div></div>):<p className="muted">No upcoming events yet.</p>}</>}
   {tab==='pledges'&&show('member.menu.pledges')&&<>{d.programs.map(r=><div className="card ev" key={r.id}>{r.banner&&<img src={r.banner} alt=""/>}<div><h3>{r.title}</h3><p className="muted">{r.description}</p>{r.location&&<p>📍 {r.location}</p>}{r.deadline&&<p className="muted">Deadline: {fmt(r.deadline)}</p>}<Geo r={r} k={'g'+r.id}/></div></div>)}
   {onlineOn&&<div className="card noprint" style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.75rem',flexWrap:'wrap',borderLeft:'4px solid #38BDF8'}}>
    <div><b>{t('online_giving_title','Give Online (Mobile Money / Card)')}</b><div className="muted" style={{fontSize:'.82rem'}}>Pay towards a pledge or give an offering online.</div></div>
    <button type="button" style={{width:'auto'}} onClick={()=>openOnlineFor('')}>{t('give_online_btn','Give Online (Mobile Money / Card)')}</button>
   </div>}
   <form className="card" onSubmit={pledge}><h3>Make a pledge</h3><select name="program" required><option value="">Choose a program…</option>{d.programs.map(r=><option key={r.id} value={r.id}>{r.title}</option>)}</select>{!d.programs.length&&<p className="muted">No pledge programs are open right now.</p>}<input name="amount" type="number" min="1" step="0.01" placeholder={`Pledge amount (${sym})`} required/><button>Pledge</button></form>
   <h3>My pledges</h3>{d.pledges.length?d.pledges.map(r=>{const bal=r.amount-r.paid;const pCur=r.currency_code||cur;return <div className="card" key={r.id}><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.5rem',flexWrap:'wrap'}}><b>{r.title}</b>{onlineOn&&bal>0&&<button type="button" style={small} onClick={()=>openOnlineFor(r.id)}>Pay Online</button>}</div><div className="bar"><i style={{width:Math.min(100,Math.round(r.paid/r.amount*100))+'%'}}/></div><p>Pledged {money(r.amount,pCur)} · Paid {money(r.paid,pCur)} · <b>{bal>0?'Balance '+money(bal,pCur):'Fully paid ✔'}</b></p></div>}):<p className="muted">You have no pledges yet.</p>}</>}
  {tab==='giving'&&show('feature.receipts')&&<GivingView giving={giving} stmtYear={stmtYear} onYearChange={onYearChange} openReceipt={openReceipt} setOpenReceipt={setOpenReceipt} currency={cur} onlineEnabled={onlineOn} onOpenOnline={openOnlineFor}/>}
  {tab==='departments'&&<MyDepartmentsView/>}
  {tab==='alerts'&&show('member.menu.alerts')&&<><h3>Notifications</h3>{alerts===null?<p className="muted">Loading…</p>:alerts.length?alerts.map(n=><div className={'card '+(n.is_read?'':'new')} key={n.id}>{n.message}<div className="muted">{new Date(n.created_at).toLocaleString('en-GB',{timeZone:'Africa/Lusaka',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})}</div></div>):<p className="muted">Nothing yet.</p>}</>}
  {tab==='about'&&show('member.menu.about')&&<About brand={d.me.brand||d.me.branch}/>}
  {tab==='account'&&show('member.menu.account')&&<>{d.me.mustChange&&<p className="err">Please set a new password to continue.</p>}
   <form className="card" onSubmit={savePrefs}><h3>{t('profile_prefs_title','Profile & Language Preferences')}</h3>
    <div className="grid">
     <label className="muted">{t('country_lbl','Country')}<CountrySelect value={prefCountry} activeCountries={d.intl?.enabledCountries} onChange={setPrefCountry}/></label>
     <label className="muted">{t('pref_lang_lbl','Preferred Language')}<LanguageSelect value={prefLang} onChange={setPrefLang}/></label>
    </div>
    <label className="muted">{t('phone_ph','Phone number')}<InternationalPhoneInput value={prefPhone} countryCode={prefCountry} activeCountries={d.intl?.enabledCountries} onCountryChange={setPrefCountry} onChange={(val,meta)=>{setPrefPhone(val);if(meta?.countryCode)setPrefCountry(meta.countryCode)}} placeholder={t('phone_ph','Phone number')} required/></label>
    <button style={{width:'auto'}}>{t('save_preferences','Save preferences')}</button>
   </form>
   <form className="card" onSubmit={pw}><h3>{t('change_password','Change password')}</h3><input name="old" type="password" placeholder="Current password" required/><input name="new" type="password" placeholder="New password (6+)" required/><input name="new2" type="password" placeholder="Confirm new password" required/><button>{t('change_password','Change password')}</button></form></>}
 </main>
 <AppFooter leftText={`Kingdom Heralds International · ${d.me.branch}`} onOpenDev={()=>setPinOpen(true)}/>
 <OnlineGivingModal open={onlineOpen&&onlineOn} onClose={()=>setOnlineOpen(false)} endpoint="/api/member/online-giving" units={d.units||[]} defaultUnitId={d.me?.branch_id||d.units?.[0]?.id||''} defaultPhone={d.me?.phone||''} defaultCountry={d.me?.country_code||'ZM'} pledges={d.pledges||[]} initialPledgeId={onlinePledgeId} mode="member" onSuccess={async()=>{await onRefresh?.()}}/>
 <DevPinModal open={pinOpen} onClose={()=>setPinOpen(false)}/></>;
}

export function Home(){
 const {setEnabledLanguages}=useI18n();
 const nav=useNavigate(),[sp,setSp]=useSearchParams(),tab=sp.get('p')||'events',[d,setD]=useState(null),[msg,setMsg]=useState(''),[alerts,setAlerts]=useState(null),[giving,setGiving]=useState(null),[stmtYear,setStmtYear]=useState(''),[openReceipt,setOpenReceipt]=useState(null);
 const load=useCallback(async()=>{try{const hd=await api('/api/member/home');setD(hd);if(hd.intl?.enabledLanguages?.length)setEnabledLanguages(hd.intl.enabledLanguages);setStmtYear(y=>y||String(hd.today||'').slice(0,4))}catch(x){x.status===401?nav('/'):setMsg('Error: '+x.message)}},[nav,setEnabledLanguages]);
 useEffect(()=>{load()},[load]);
 useEffect(()=>{if(!d)return;if(d.me.mustChange&&tab!=='account'&&d.features?.['member.menu.account']!==false){setSp({p:'account'},{replace:true});return}
  if(tab==='giving'&&d.features?.['feature.receipts']===false){setSp({p:'events'},{replace:true});return}
  if(tab!=='giving'&&tab!=='departments'&&d.features&&d.features['member.menu.'+tab]===false){const next=['events','pledges','alerts','account','about'].find(k=>d.features['member.menu.'+k]!==false);if(next&&next!==tab)setSp({p:next},{replace:true})}},[d,tab,setSp]);
 useEffect(()=>{if(tab==='alerts'&&d?.features?.['member.menu.alerts']!==false)api('/api/member/alerts').then(x=>{setAlerts(x.items);setD(v=>v&&{...v,unread:0})}).catch(()=>{})},[tab,d?.features]);
 const loadGiving=useCallback(async y=>{try{const g=await api('/api/member/giving'+(y?'?year='+encodeURIComponent(y):''));setGiving(g)}catch(x){setMsg('Error: '+x.message)}},[]);
 useEffect(()=>{if(tab==='giving'&&d?.features?.['feature.receipts']!==false)loadGiving(stmtYear||String(d.today||'').slice(0,4))},[tab,d?.features,d?.today,stmtYear,loadGiving]);
 useEffect(()=>{const t=setInterval(()=>api('/api/member/count').then(x=>setD(v=>v&&{...v,unread:x.unread})).catch(()=>{}),30000);return()=>clearInterval(t)},[]);
 const act=async(path,body)=>{try{const r=await api(path,body);setMsg(r.message||'');await load();return r}catch(x){setMsg('Error: '+x.message)}};
 const onRefresh=useCallback(async()=>{await load();if(tab==='giving'||giving)await loadGiving(stmtYear||String(d?.today||'').slice(0,4))},[load,loadGiving,tab,giving,stmtYear,d?.today]);
 if(!d)return <p className="muted" style={{padding:'2rem'}}>{msg||'Loading…'}</p>;
 return <HomeView d={d} tab={tab} msg={msg} alerts={alerts} giving={giving} stmtYear={stmtYear} onYearChange={y=>setStmtYear(y)} openReceipt={openReceipt} setOpenReceipt={setOpenReceipt} act={act} go={k=>{setMsg('');setOpenReceipt(null);setSp({p:k})}} onRefresh={onRefresh} onLogout={async()=>{await api('/api/member/logout',{}).catch(()=>{});nav('/')}}/>;
}
