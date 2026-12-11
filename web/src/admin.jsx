import {useEffect,useRef,useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {api} from './api.js';
import {ALL_COUNTRIES,ASSET_CATEGORIES,ASSET_CONDITIONS,COUNTRIES,CURRENCIES,DEFAULT_INTL,LANGUAGES,SECRETARY_DELEGABLE,SECRETARY_DELEGABLE_KEYS,allCountryOf,convertAmount,countryOf,currencyOf,formatDateDDMMYYYY,formatEngagementNotice,formatPhoneDisplay,formatShortDayDate,languageOf,phoneMatches} from './intl.js';
import {useI18n} from './i18n.jsx';
import {AppFooter,BrandLogo,CountrySelect,DevPinModal,DialBadge,FlagLangBadge,InternationalPhoneInput,LanguageSelect,Loading,Modal,Msg,MyDepartmentsView,NavMenu,OnlineGivingModal,Pagination,People,Pin,ReceiptCard,RoleSwitcher,Scroll,Stats,UnitBadge,UnitOptions,buildCountryUnitTree,day,deptDisplayName,money,readAttachment,readImage,today,useAct,useData,useLogout,when} from './ui.jsx';
import {Reports} from './reports.jsx';

const small={padding:'.2rem .6rem',width:'auto'};
const uPath=(p,u)=>!u?p:p+(p.includes('?')?'&':'?')+'unit_id='+encodeURIComponent(u);
const useUAct=(setMsg,reload,u)=>{const a=useAct(setMsg,reload);return(p,b)=>a(uPath(p,u),b)};
function DelegationBanner({d}){
 const {t}=useI18n();
 if(!d?.delegatedBy)return null;
 return <div className="card noprint" style={{padding:'.55rem .85rem',marginBottom:'.75rem',borderLeft:'3px solid #38BDF8',display:'flex',alignItems:'center',justifyContent:'space-between',gap:'.5rem',flexWrap:'wrap'}}>
  <span className="muted" style={{fontSize:'.85rem'}}>🛡️ {t('sec_extra_powers_badge','Extra Powers Delegated by Admin')} · {t('sec_delegated_by','Delegated by')}: <b>{d.delegatedBy}</b></span>
  {d.branchName&&<span className="curr-tag">{d.branchName}</span>}
 </div>;
}

function Overview({unitId=''}){
 const {t}=useI18n();
 const [d,load,err]=useData(uPath('/api/admin/overview',unitId)),[msg,setMsg]=useState(''),[receipt,setReceipt]=useState(null),[editing,setEditing]=useState(null),[voiding,setVoiding]=useState(null),[onlineOpen,setOnlineOpen]=useState(false),act=useUAct(setMsg,load,unitId);
 const [country,setCountry]=useState('ALL');
 const [curMode,setCurMode]=useState('LOCAL');
 useEffect(()=>{const tmr=setInterval(load,10000);return()=>clearInterval(tmr)},[load]);
 if(!d)return <Loading err={err}/>;
 const thr=d.threshold??500;
 const intl=d.intl||DEFAULT_INTL;
 const rates=intl.ratesToZmw||DEFAULT_INTL.ratesToZmw;
 const hq=intl.hqCountry||'ZM';
 const consCur=curMode==='LOCAL'?(intl.consolidationCurrency||'ZMW'):curMode;
 const allRows=d.rows||[];
 const availCountries=[...new Set(allRows.map(r=>String(r.country_code||'ZM').toUpperCase()))];
 const visRows=country==='ALL'?allRows:allRows.filter(r=>String(r.country_code||'ZM').toUpperCase()===country);
 const byCountry=buildCountryUnitTree(visRows,hq);
 const multiCountry=byCountry.length>1;
 const rowCur=r=>curMode==='LOCAL'?(r.currency_code||'ZMW'):curMode;
 const conv=(amt,from)=>curMode==='LOCAL'?Number(amt||0):convertAmount(amt,from,curMode,rates);
 const sumInto=(rows,field,destCur)=>Math.round(rows.reduce((a,x)=>a+convertAmount(x[field]||0,x.currency_code||'ZMW',destCur,rates),0)*100)/100;

 const kpiSingleLocal=curMode==='LOCAL'&&country==='ALL'&&availCountries.length<=1;
 const singleCur=availCountries[0]?countryOf(availCountries[0]).currency:'ZMW';
 const kpiCur=kpiSingleLocal?singleCur:consCur;
 const hasPerBranchSplit=visRows.length>0&&visRows.every(r=>r.pToday!=null&&r.dToday!=null);
 const kpiPToday=kpiSingleLocal?d.totals.pToday:(hasPerBranchSplit?sumInto(visRows,'pToday',kpiCur):convertAmount(d.totals.pToday,singleCur,kpiCur,rates));
 const kpiDToday=kpiSingleLocal?d.totals.dToday:(hasPerBranchSplit?sumInto(visRows,'dToday',kpiCur):convertAmount(d.totals.dToday,singleCur,kpiCur,rates));
 const kpiTodayTotal=hasPerBranchSplit?(kpiPToday+kpiDToday):(kpiSingleLocal?(d.totals.pToday+d.totals.dToday):sumInto(visRows,'today',kpiCur));
 const kpiMonth=kpiSingleLocal?d.totals.month:sumInto(visRows,'month',kpiCur);

 const confirmVoid=async e=>{e.preventDefault();const r=await act('/api/admin/void',{id:voiding.id,reason:voiding.reason});if(r)setVoiding(null)};
 const saveEdit=async e=>{e.preventDefault();const r=await act('/api/admin/offering-edit',{id:editing.id,amount:editing.amount,category:editing.category,sender:editing.sender,note:editing.note,reason:editing.reason});if(r)setEditing(null)};
 const showReceipt=async id=>{try{setReceipt(await api(uPath('/api/admin/receipt?id='+id,unitId)))}catch(x){setMsg('Error: '+x.message)}};
 const editSym=editing?currencyOf(editing.currency_code||'ZMW').symbol:'K';
 const recentRows=country==='ALL'?d.recent:(d.recent||[]).filter(r=>String(r.country_code||'ZM').toUpperCase()===country);

 return <><Msg m={msg}/>
  {receipt&&<Modal onClose={()=>setReceipt(null)}><ReceiptCard r={receipt.receipt} church={receipt.church} onClose={()=>setReceipt(null)}/></Modal>}
  {editing&&<Modal title={`Edit entry #${editing.id} (${editing.receipt_no||'—'})`} onClose={()=>setEditing(null)}>
   <form onSubmit={saveEdit}>
    <div className="grid">
     <input type="number" step="0.01" min="0.01" placeholder={`Amount (${editSym})`} value={editing.amount} onChange={e=>setEditing({...editing,amount:e.target.value})} required/>
     <input placeholder={t('hdr_category','Category')} value={editing.category} onChange={e=>setEditing({...editing,category:e.target.value})} required/>
     <input placeholder="Given by" value={editing.sender||''} onChange={e=>setEditing({...editing,sender:e.target.value})}/>
     <input placeholder={t('note','Note')} value={editing.note||''} onChange={e=>setEditing({...editing,note:e.target.value})}/>
    </div>
    <input placeholder="Reason for edit (required)" value={editing.reason} onChange={e=>setEditing({...editing,reason:e.target.value})} required autoFocus/>
    {Math.max(+editing.origAmount||0,+editing.amount||0)>=thr&&<p className="muted">Amount meets or exceeds {money(thr,editing.currency_code||'ZMW')} — edit will be routed to the Approvals queue.</p>}
    <div style={{display:'flex',gap:'.5rem',flexWrap:'wrap'}}><button style={{width:'auto'}}>{t('save','Save')}</button><button type="button" className="ghost" style={{width:'auto'}} onClick={()=>setEditing(null)}>{t('cancel','Cancel')}</button></div>
   </form>
  </Modal>}
  {voiding&&<Modal title={`Void entry #${voiding.id} (${voiding.receipt_no||'—'})`} onClose={()=>setVoiding(null)}>
   <form onSubmit={confirmVoid}>
    <p className="muted">{t('hdr_amount','Amount')}: <b>{money(voiding.amount,voiding.currency_code||'ZMW')}</b> · {voiding.category}</p>
    {+voiding.amount>=thr&&<p className="err">Amount ≥ {money(thr,voiding.currency_code||'ZMW')} — this request will require a second approval in the Approvals queue.</p>}
    <input placeholder="Reason for voiding (required)" value={voiding.reason} onChange={e=>setVoiding({...voiding,reason:e.target.value})} required autoFocus/>
    <div style={{display:'flex',gap:'.5rem',flexWrap:'wrap'}}><button className="danger" style={{width:'auto'}}>Confirm void</button><button type="button" className="ghost" style={{width:'auto'}} onClick={()=>setVoiding(null)}>{t('cancel','Cancel')}</button></div>
   </form>
  </Modal>}
  <OnlineGivingModal open={onlineOpen&&d.modules?.online_giving===true} onClose={()=>setOnlineOpen(false)} endpoint={uPath('/api/admin/online-giving',unitId)} units={d.units||d.rows||[]} defaultUnitId={unitId||d.units?.[0]?.id||''} mode="preview" onSuccess={load}/>
  <div className={receipt?'noprint':''}>
   {d.modules?.online_giving===true&&<div className="card noprint" style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.75rem',flexWrap:'wrap',borderLeft:'4px solid #38BDF8'}}>
    <div><b>{t('online_giving_title','Give Online (Mobile Money / Card)')}</b><div className="muted" style={{fontSize:'.82rem'}}>Preview member checkout, transparent processing fees &amp; instant Flutterwave receipt.</div></div>
    <button type="button" style={{width:'auto'}} onClick={()=>setOnlineOpen(true)}>{t('give_online_btn','Give Online (Mobile Money / Card)')}</button>
   </div>}
   {availCountries.length>1&&<div className="card filter-bar">
    <div style={{display:'flex',alignItems:'center',gap:'.5rem',flexWrap:'wrap'}}>
     <label className="muted" style={{margin:0}}>{t('country_lbl','Country')}</label>
     <select aria-label="Country filter" style={{width:'auto',margin:0}} value={country} onChange={e=>setCountry(e.target.value)}>
      <option value="ALL">{t('all_countries','All Countries')}</option>
      {availCountries.map(cc=>{const c=countryOf(cc);return <option key={cc} value={cc}>{c.flag} {c.name}</option>})}
     </select>
    </div>
    <div style={{display:'flex',alignItems:'center',gap:'.5rem',flexWrap:'wrap'}}>
     <span className="muted">{t('reporting_currency','Reporting Currency')}:</span>
     <div className="cur-toggle" role="group" aria-label="Overview currency mode">
      <button type="button" className={'cur-btn'+(curMode==='LOCAL'?' on':'')} onClick={()=>setCurMode('LOCAL')}>{t('local_currencies','Local Currencies')}</button>
      <button type="button" className={'cur-btn'+(curMode==='ZMW'?' on':'')} onClick={()=>setCurMode('ZMW')}>{t('consolidated_in','Consolidated in')} ZMW (K)</button>
      <button type="button" className={'cur-btn'+(curMode==='USD'?' on':'')} onClick={()=>setCurMode('USD')}>{t('consolidated_in','Consolidated in')} USD ($)</button>
     </div>
    </div>
   </div>}
   <h3>{t('churches_live','Churches · live')}</h3>
   <Scroll><table><thead><tr><th>{t('church','Church')}</th><th className="r">{t('today','Today')}</th><th className="r">{t('this_month','This month')}</th></tr></thead><tbody>
    {byCountry.map(({code,country:cMeta,groups,standalone})=>{
     const countryAll=[...groups.flatMap(g=>[g.centre,...g.children]),...standalone];
     const cCur=curMode==='LOCAL'?cMeta.currency:curMode;
     const cToday=sumInto(countryAll,'today',cCur),cMonth=sumInto(countryAll,'month',cCur);
     return [
      multiCountry&&<tr key={'ch-'+code} className="country-row"><td colSpan={3}>{cMeta.flag} {cMeta.name.toUpperCase()} {code===hq&&<span className="muted">· {t('headquarters','Headquarters')}</span>}</td></tr>,
      ...groups.flatMap(({centre,children})=>{
       const grpRows=[centre,...children];
       const subCur=rowCur(centre);
       const subToday=sumInto(grpRows,'today',subCur);
       const subMonth=sumInto(grpRows,'month',subCur);
       return [
        <tr key={centre.id} className="centre-row">
         <td><b>{String(centre.name).toUpperCase()}</b> <UnitBadge kind={centre.kind||'center'} isMain={centre.is_main} countryCode={multiCountry?null:(centre.country_code||'ZM')} currencyCode={rowCur(centre)}/></td>
         <td className="r"><b>{money(conv(centre.today,centre.currency_code||'ZMW'),rowCur(centre))}</b><div className="muted" style={{fontSize:'.75rem'}}>{t('centre_subtotal','Centre Subtotal')}: {money(subToday,subCur)}</div></td>
         <td className="r"><b>{money(conv(centre.month,centre.currency_code||'ZMW'),rowCur(centre))}</b><div className="muted" style={{fontSize:'.75rem'}}>{t('centre_subtotal','Centre Subtotal')}: {money(subMonth,subCur)}</div></td>
        </tr>,
        ...children.map(c=><tr key={c.id}>
         <td style={{paddingLeft:'1.75rem'}}><span className="muted">↳</span> {c.name} <UnitBadge kind={c.kind} currencyCode={c.currency_code!==centre.currency_code?rowCur(c):null}/></td>
         <td className="r">{money(conv(c.today,c.currency_code||'ZMW'),rowCur(c))}</td>
         <td className="r">{money(conv(c.month,c.currency_code||'ZMW'),rowCur(c))}</td>
        </tr>)
       ];
      }),
      standalone.length>0&&groups.length>0&&<tr key={'st-'+code} className="subtotal-row"><td colSpan={3} className="muted">{t('standalone_units','Standalone / Unassigned Units')}</td></tr>,
      ...standalone.map(r=><tr key={r.id}><td>{r.name} <UnitBadge kind={r.kind} isMain={r.is_main} currencyCode={rowCur(r)}/></td><td className="r">{money(conv(r.today,r.currency_code||'ZMW'),rowCur(r))}</td><td className="r">{money(conv(r.month,r.currency_code||'ZMW'),rowCur(r))}</td></tr>),
      multiCountry&&<tr key={'cs-'+code} className="subtotal-row">
       <td>{cMeta.flag} {cMeta.name} {t('country_subtotal','Country Subtotal')} <span className="curr-tag">{cCur}</span></td>
       <td className="r">{money(cToday,cCur)}</td>
       <td className="r">{money(cMonth,cCur)}</td>
      </tr>
     ];
    })}
    {(multiCountry||curMode!=='LOCAL')&&visRows.length>0&&<tr className="total-row">
     <td><b>{t('church_wide_total','CHURCH-WIDE TOTAL')}</b> <span className="curr-tag">{consCur}</span></td>
     <td className="r"><b>{money(sumInto(visRows,'today',consCur),consCur)}</b></td>
     <td className="r"><b>{money(sumInto(visRows,'month',consCur),consCur)}</b></td>
    </tr>}
   </tbody></table></Scroll>
   <Stats items={[[t('today_physical','Today · Physical'),money(kpiPToday,kpiCur)],[t('today_digital','Today · Digital'),money(kpiDToday,kpiCur)],[t('today_total','Today · Total'),money(kpiTodayTotal,kpiCur)],[t('this_month','This month'),money(kpiMonth,kpiCur)]]}/>
   <Scroll><table><thead><tr><th>{t('hdr_receipt','Receipt')}</th><th>{t('hdr_time','Time')}</th><th>{t('church','Church')}</th><th>{t('hdr_type','Type')}</th><th>{t('hdr_category','Category')}</th><th>{t('hdr_from','From')}</th><th className="r">{t('hdr_amount','Amount')}</th><th/></tr></thead><tbody>
    {recentRows.map(r=><tr key={r.id} style={r.voided?{opacity:.45,textDecoration:'line-through'}:undefined}><td className="mono" style={{fontSize:'.8rem'}}>{r.receipt_no||'—'}</td><td>{when(r.created_at)}</td><td>{allCountryOf(r.country_code||'ZM').flag} {r.bn}</td><td><span className={'tag '+r.type}>{r.type}</span></td><td>{r.category}</td><td>{r.sender||'—'}</td><td className="r">{money(r.amount,r.currency_code||'ZMW')}</td>
     <td style={{display:'flex',gap:'.3rem',flexWrap:'wrap'}}>
      <button type="button" className="ghost" style={small} onClick={()=>showReceipt(r.id)}>{t('receipt_btn','Receipt')}</button>
      {d.canVoid!==false&&!r.voided&&<><button type="button" className="ghost" style={small} onClick={()=>setEditing({id:r.id,receipt_no:r.receipt_no,origAmount:r.amount,amount:r.amount,category:r.category,sender:r.sender||'',note:r.note||'',currency_code:r.currency_code||'ZMW',reason:''})}>{t('edit','Edit')}</button><button type="button" className="ghost" style={small} onClick={()=>setVoiding({id:r.id,receipt_no:r.receipt_no,amount:r.amount,category:r.category,currency_code:r.currency_code||'ZMW',reason:''})}>{t('void_action','Void')}</button></>}
     </td></tr>)}</tbody></table></Scroll>
  </div></>;
}

function Slot({f,slot,label,s,act,delegable=SECRETARY_DELEGABLE,grantableKeys=[],isSuper=false}){
 const {t}=useI18n();
 const defCc=s?.country_code||f.country_code||'ZM';
 const defLang=s?.preferred_language||f.default_lang||'en';
 const grantSet=new Set(Array.isArray(grantableKeys)?grantableKeys:[...grantableKeys]);
 const grantableItems=(delegable||SECRETARY_DELEGABLE).filter(x=>isSuper||grantSet.has(x.key));
 const [pw,setPw]=useState(''),[em,setEm]=useState(s?.email||''),[ph,setPh]=useState(s?.phone||''),[cc,setCc]=useState(defCc),[pl,setPl]=useState(defLang);
 const [newPh,setNewPh]=useState(''),[newCc,setNewCc]=useState(f.country_code||'ZM'),[newPl,setNewPl]=useState(f.default_lang||'en');
 const [newPrivs,setNewPrivs]=useState([]),[showNewPrivs,setShowNewPrivs]=useState(false);
 const activePrivs=Array.isArray(s?.privileges)?s.privileges:[];
 const [selPrivs,setSelPrivs]=useState(activePrivs),[privOpen,setPrivOpen]=useState(false);
 useEffect(()=>{setEm(s?.email||'');setPh(s?.phone||'');setCc(s?.country_code||f.country_code||'ZM');setPl(s?.preferred_language||f.default_lang||'en')},[s?.email,s?.phone,s?.country_code,s?.preferred_language,f.country_code,f.default_lang]);
 useEffect(()=>{setSelPrivs(Array.isArray(s?.privileges)?s.privileges:[])},[s?.id,JSON.stringify(s?.privileges||[])]);
 const c=allCountryOf(newCc);
 const ce=allCountryOf(cc);
 const togglePriv=(list,setList,key)=>setList(list.includes(key)?list.filter(x=>x!==key):[...list,key]);
 const privChecklist=(list,setList)=><div style={{display:'grid',gap:'.25rem',margin:'.4rem 0'}}>
  {(delegable||SECRETARY_DELEGABLE).map(item=>{
   const allowed=isSuper||grantSet.has(item.key);
   const checked=list.includes(item.key);
   return <label key={item.key} className="muted" style={{display:'flex',alignItems:'flex-start',gap:'.45rem',margin:0,opacity:allowed?1:.5,cursor:allowed?'pointer':'not-allowed',textAlign:'left',fontSize:'.8rem'}}>
    <input type="checkbox" style={{width:'auto',marginTop:'.18rem'}} checked={checked} disabled={!allowed} onChange={()=>allowed&&togglePriv(list,setList,item.key)}/>
    <span><b>{item.pill||`+ ${item.key}`}</b> · {item.label}{!allowed&&<> <span style={{fontSize:'.72rem'}}>({t('sec_requires_admin_priv','Requires Admin privilege')})</span></>}</span>
   </label>;
  })}
 </div>;
 if(!s)return <div className="slot"><b>{label}</b><form onSubmit={async e=>{e.preventDefault();const form=e.currentTarget,r=await act('/api/admin/account',{a:'create',branch:f.id,slot,...Object.fromEntries(new FormData(form)),phone:newPh,country_code:newCc,preferred_language:newPl,privileges:newPrivs});if(r){form.reset();setNewPh('');setNewPrivs([]);setShowNewPrivs(false)}}}>
  <input name="name" placeholder="Full name" required/><input name="username" placeholder="Username" required/><input name="email" type="email" placeholder="Email (for login code, optional)"/>
  <InternationalPhoneInput value={newPh} countryCode={newCc} onCountryChange={setNewCc} onChange={(val,meta)=>{setNewPh(val);if(meta?.countryCode)setNewCc(meta.countryCode)}} defaultCountry={f.country_code||'ZM'} placeholder={`Phone (${c.sampleMomo}, optional)`}/>
  <div className="grid">
   <CountrySelect value={newCc} onChange={setNewCc}/>
   <LanguageSelect value={newPl} onChange={setNewPl}/>
  </div>
  <input name="password" placeholder="Password (8+)" required/>
  <div style={{margin:'.35rem 0'}}>
   <button type="button" className="ghost" style={{fontSize:'.8rem',padding:'.28rem .55rem'}} onClick={()=>setShowNewPrivs(x=>!x)}>
    {t('sec_delegated_powers_title','Delegated Admin Powers (Extra Permissions)')} ({newPrivs.length}) {showNewPrivs?'▲':'▼'}
   </button>
   {showNewPrivs&&<div style={{border:'1px solid var(--line)',borderRadius:8,padding:'.55rem',marginTop:'.35rem',background:'rgba(11,8,53,0.45)'}}>
    <div style={{display:'flex',gap:'.35rem',flexWrap:'wrap',marginBottom:'.35rem'}}>
     <button type="button" className="ghost" style={small} onClick={()=>setNewPrivs(grantableItems.map(x=>x.key))}>{t('sec_grant_all','Grant All My Powers')}</button>
     <button type="button" className="ghost" style={small} onClick={()=>setNewPrivs([])}>{t('sec_reset_default','Reset to Default Secretary Only')}</button>
    </div>
    {privChecklist(newPrivs,setNewPrivs)}
   </div>}
  </div>
  <button>Create account</button></form></div>;
 return <div className="slot"><b>{label}</b><p style={{display:'flex',alignItems:'center',gap:'.4rem',flexWrap:'wrap'}}><span>{s.full_name} · <span className="muted">@{s.username}</span></span> <FlagLangBadge countryCode={defCc} lang={defLang}/> · {s.active?'Active':<span style={{color:'#e57'}}>Disabled</span>}{s.locked&&<> · <span className="badge">LOCKED</span></>}</p>
  <div style={{display:'flex',alignItems:'center',gap:'.35rem',flexWrap:'wrap',margin:'0 0 .35rem 0'}}>
   <span className="tag digital">{t('sec_default_duties_badge','Default Secretary Duties (Included)')}</span>
   {activePrivs.length>0&&<span className="tag physical">{t('sec_extra_powers_badge','Extra Powers Delegated by Admin')} ({activePrivs.length} active)</span>}
  </div>
  {activePrivs.length>0&&<div style={{display:'flex',alignItems:'center',gap:'.3rem',flexWrap:'wrap',margin:'0 0 .35rem 0'}}>
   {activePrivs.map(k=>{const meta=(delegable||SECRETARY_DELEGABLE).find(x=>x.key===k);return <span key={k} className="curr-tag">{meta?.pill||`+ ${k}`}</span>})}
   {s.delegated_by_name&&<span className="muted" style={{fontSize:'.76rem'}}>· {t('sec_delegated_by','Delegated by')}: <b>{s.delegated_by_name}</b></span>}
  </div>}
  <p className="muted" style={{marginTop:0}}>Login code email: {s.email||'church profile fallback'}{s.phone?` · SMS phone: ${s.phone}`:''}</p>
  <div style={{margin:'0 0 .5rem 0'}}>
   <button type="button" className="ghost" style={{fontSize:'.82rem',padding:'.32rem .6rem'}} onClick={()=>setPrivOpen(x=>!x)}>
    🛡️ {t('sec_delegated_powers_title','Delegated Admin Powers (Extra Permissions)')} ({selPrivs.length}/{(delegable||SECRETARY_DELEGABLE).length}) {privOpen?'▲':'▼'}
   </button>
   {privOpen&&<div style={{border:'1px solid var(--line)',borderRadius:8,padding:'.6rem',marginTop:'.35rem',background:'rgba(11,8,53,0.55)'}}>
    <div style={{display:'flex',gap:'.35rem',flexWrap:'wrap',marginBottom:'.4rem'}}>
     <button type="button" className="ghost" style={small} onClick={()=>setSelPrivs(grantableItems.map(x=>x.key))}>{t('sec_grant_all','Grant All My Powers')}</button>
     <button type="button" className="ghost" style={small} onClick={()=>setSelPrivs([])}>{t('sec_reset_default','Reset to Default Secretary Only')}</button>
    </div>
    {privChecklist(selPrivs,setSelPrivs)}
    <div style={{display:'flex',gap:'.4rem',flexWrap:'wrap',marginTop:'.45rem'}}>
     <button type="button" style={{width:'auto',padding:'.35rem .8rem'}} onClick={async()=>{const r=await act('/api/admin/account',{a:'privileges',id:s.id,privileges:selPrivs});if(r)setPrivOpen(false)}}>{t('sec_save_powers','Save Delegated Powers')}</button>
     <button type="button" className="ghost" style={{width:'auto',padding:'.35rem .8rem'}} onClick={()=>{setSelPrivs(activePrivs);setPrivOpen(false)}}>{t('cancel','Cancel')}</button>
    </div>
   </div>}
  </div>
  <form onSubmit={async e=>{e.preventDefault();await act('/api/admin/account',{a:'email',id:s.id,email:em,phone:ph,country_code:cc,preferred_language:pl})}}>
   <input type="email" value={em} onChange={e=>setEm(e.target.value)} placeholder="Email (for login code)"/>
   <InternationalPhoneInput value={ph} countryCode={cc} onCountryChange={setCc} onChange={(val,meta)=>{setPh(val);if(meta?.countryCode)setCc(meta.countryCode)}} placeholder={`Phone (${ce.sampleMomo}, optional)`}/>
   <div className="grid">
    <CountrySelect value={cc} onChange={setCc}/>
    <LanguageSelect value={pl} onChange={setPl}/>
   </div>
   <button className="ghost">{t('save','Save')} email, phone &amp; language</button>
  </form>
  <form onSubmit={async e=>{e.preventDefault();const r=await act('/api/admin/account',{a:'password',id:s.id,password:pw});if(r)setPw('')}}><input value={pw} onChange={e=>setPw(e.target.value)} placeholder="New password (8+)" required/><button className="ghost">Change password</button></form>
  {s.locked&&<button type="button" style={{marginBottom:'.3rem'}} onClick={()=>act('/api/admin/unlock',{ident:'s:'+s.username.toLowerCase()})}>Unlock account</button>}
  <button className="ghost" onClick={()=>act('/api/admin/account',{a:'toggle',id:s.id})}>{s.active?'Disable':'Enable'}</button>
  <button className="danger" onClick={()=>window.confirm('Delete this account?')&&act('/api/admin/account',{a:'delete',id:s.id})}>Delete</button></div>;
}
function Accounts({unitId=''}){
 const {t}=useI18n();
 const [d,load,err]=useData(uPath('/api/admin/accounts',unitId)),[msg,setMsg]=useState(''),act=useUAct(setMsg,load,unitId);
 if(!d)return <Loading err={err}/>;
 const delegable=d.delegable||SECRETARY_DELEGABLE;
 const grantableKeys=d.grantableKeys||[...SECRETARY_DELEGABLE_KEYS];
 const byCountry=buildCountryUnitTree(d.fellowships);
 const multiCountry=byCountry.length>1;
 const card=(f,isChild=false)=><div className="card" key={f.id} style={isChild?{borderLeft:'2px solid rgba(56,189,248,0.45)'}:undefined}>
  <h3 style={{display:'flex',alignItems:'center',gap:'.45rem',flexWrap:'wrap'}}>{isChild&&<span className="muted">↳</span>}<span>{f.label||f.name}</span><UnitBadge kind={f.kind} isMain={f.is_main} countryCode={f.country_code} currencyCode={f.currency_code} defaultLang={f.default_lang}/></h3>
  {[['main','Main Secretary'],['assistant','Assistant Secretary']].map(([slot,label])=><Slot key={slot} f={f} slot={slot} label={label} s={f.slots[slot]} act={act} delegable={delegable} grantableKeys={grantableKeys} isSuper={!!d.isSuper}/>)}
 </div>;
 return <><Msg m={msg}/>
  {byCountry.map(({code,country,groups,standalone})=><div key={'acc-country-'+code}>
   {multiCountry&&<div className="country-hdr"><span>{country.flag} {country.name.toUpperCase()}</span><span className="muted">{country.currency} · {country.dial}</span></div>}
   {groups.map(({centre,children})=><details open key={'acc-c-'+centre.id} className="card centre-section">
    <summary><span><b>{centre.label||centre.name}</b> — {centre.is_main?'Main Centre & Fellowships':'Centre & Fellowships'}</span><UnitBadge kind="center" isMain={centre.is_main} currencyCode={centre.currency_code}/></summary>
    <div className="grid">{[centre,...children].map((f,idx)=>card(f,idx>0))}</div>
   </details>)}
   {standalone.length>0&&(groups.length>0
    ?<details open className="card centre-section"><summary><span><b>{t('standalone_units','Standalone / Unassigned Units')}</b></span></summary><div className="grid">{standalone.map(f=>card(f,false))}</div></details>
    :<div className="grid">{standalone.map(f=>card(f,false))}</div>)}
  </div>)}
  <form className="card" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget,r=await act('/api/admin/account',{a:'own',password:new FormData(form).get('password')});if(r)form.reset()}}><h3>My (Super Admin) password</h3><input name="password" type="password" minLength={8} required/><button className="ghost">Change</button></form></>;
}

function Members({unitId='',apiBase='/api/admin',singleUnit=false}){
 const {t}=useI18n();
 const [d,load,err]=useData(uPath(`${apiBase}/members`,unitId)),[msg,setMsg]=useState(''),[q,setQ]=useState(''),[br,setBr]=useState(''),[ccFilter,setCcFilter]=useState('ALL'),[langFilter,setLangFilter]=useState('ALL'),[deptFilter,setDeptFilter]=useState('ALL'),[page,setPage]=useState(1),[editing,setEditing]=useState(null),act=useUAct(setMsg,load,unitId);
 useEffect(()=>{setPage(1)},[q,br,ccFilter,langFilter,deptFilter,unitId]);
 if(!d)return <Loading err={err}/>;
 const availCountries=[...new Set([...(d.fellowships||[]),...(d.rows||[])].map(u=>String(u.country_code||'ZM').toUpperCase()))];
 const availLangs=[...new Set((d.rows||[]).map(m=>String(m.preferred_language||'en').toLowerCase()))];
 const availDeptNames=[...new Set((d.rows||[]).flatMap(m=>Array.isArray(m.department_names)?m.department_names:[]))].sort((a,b)=>a.localeCompare(b));
 const fellowships=ccFilter==='ALL'?d.fellowships:d.fellowships.filter(u=>String(u.country_code||'ZM').toUpperCase()===ccFilter);
 const ql=q.trim().toLowerCase(),rows=(d.rows||[]).filter(m=>{
  const dNames=Array.isArray(m.department_names)?m.department_names:[];
  const deptOk=deptFilter==='ALL'
   ||(deptFilter==='IN_DEPT'&&dNames.length>0)
   ||(deptFilter==='MERE'&&dNames.length===0)
   ||(deptFilter.startsWith('dept:')&&dNames.includes(deptFilter.slice(5)));
  return deptOk&&(ccFilter==='ALL'||String(m.country_code||'ZM').toUpperCase()===ccFilter)&&(langFilter==='ALL'||String(m.preferred_language||'en').toLowerCase()===langFilter)&&(!br||String(m.branch_id)===br)&&(!ql||m.full_name.toLowerCase().includes(ql)||phoneMatches(m.phone,q));
 });
 const totalPages=Math.max(1,Math.ceil(rows.length/25));
 const safePage=Math.min(page,totalPages);
 const pagedRows=rows.slice((safePage-1)*25,safePage*25);
 const canUnlock=apiBase==='/api/admin';
 const canMove=!singleUnit||(d.fellowships||[]).length>1;
 const saveMember=async e=>{
  e.preventDefault();
  const r=await act(`${apiBase}/member`,{a:'edit',id:editing.id,full_name:editing.full_name,phone:editing.phone,country_code:editing.country_code,preferred_language:editing.preferred_language});
  if(r)setEditing(null);
 };
 return <><DelegationBanner d={d}/><Msg m={msg}/>
  {editing&&<Modal title={`${t('edit','Edit')} — ${editing.full_name}`} onClose={()=>setEditing(null)}>
   <form onSubmit={saveMember}>
    <label className="muted">{t('full_name_ph','Full name')}<input value={editing.full_name} onChange={e=>setEditing({...editing,full_name:e.target.value})} required/></label>
    <label className="muted">{t('hdr_phone','Phone')}<InternationalPhoneInput value={editing.phone} countryCode={editing.country_code} onCountryChange={cc=>setEditing({...editing,country_code:cc})} onChange={(val,meta)=>setEditing({...editing,phone:val,country_code:meta?.countryCode||editing.country_code})} placeholder={t('phone_ph','Phone number')} required/></label>
    <div className="grid">
     <label className="muted">{t('country_lbl','Country')}<CountrySelect value={editing.country_code} onChange={cc=>setEditing({...editing,country_code:cc})}/></label>
     <label className="muted">{t('pref_lang_lbl','Preferred Language')}<LanguageSelect value={editing.preferred_language} onChange={pl=>setEditing({...editing,preferred_language:pl})}/></label>
    </div>
    <div style={{display:'flex',gap:'.5rem',flexWrap:'wrap',marginTop:'.5rem'}}>
     <button style={{width:'auto'}}>{t('save_changes','Save changes')}</button>
     <button type="button" className="ghost" style={{width:'auto'}} onClick={()=>setEditing(null)}>{t('cancel','Cancel')}</button>
    </div>
   </form>
  </Modal>}
  <div className="card" style={{padding:'.85rem'}}><div className="grid">
   <input placeholder="Search member by name or phone…" value={q} onChange={e=>setQ(e.target.value)}/>
   {availCountries.length>1&&<select aria-label="Country filter" value={ccFilter} onChange={e=>{setCcFilter(e.target.value);setBr('')}}><option value="ALL">{t('all_countries','All Countries')}</option>{availCountries.map(cc=>{const c=allCountryOf(cc);return <option key={cc} value={cc}>{c.flag} {c.name}</option>})}</select>}
   {availLangs.length>1&&<select aria-label="Language filter" value={langFilter} onChange={e=>setLangFilter(e.target.value)}><option value="ALL">{t('all_languages','All Languages')}</option>{availLangs.map(lc=>{const l=languageOf(lc);return <option key={lc} value={lc}>{l.name} ({l.short})</option>})}</select>}
   {!singleUnit&&<select aria-label="Fellowship filter" value={br} onChange={e=>setBr(e.target.value)}><option value="">{t('all_fellowships','All fellowships')}</option><UnitOptions units={fellowships}/></select>}
   <select aria-label="Department filter" value={deptFilter} onChange={e=>setDeptFilter(e.target.value)}>
    <option value="ALL">All Members (Dept &amp; General)</option>
    <option value="IN_DEPT">In Departments</option>
    <option value="MERE">General / Mere Members</option>
    {availDeptNames.map(dn=><option key={dn} value={`dept:${dn}`}>{dn}</option>)}
   </select>
  </div></div>
  <Scroll><table><thead><tr><th>{t('hdr_member','Member')}</th><th>{t('hdr_phone','Phone')}</th><th>{canMove?'Fellowship (change if wrong)':t('church','Church')}</th><th className="r">{t('hdr_pledged','Pledged')}</th><th className="r">{t('hdr_paid','Paid')}</th><th/></tr></thead><tbody>
   {!pagedRows.length?<tr><td colSpan={6} className="muted">No matching members found.</td></tr>:pagedRows.map(m=>{const cc=m.country_code||'ZM';const dNames=Array.isArray(m.department_names)?m.department_names:[];return <tr key={m.id}><td><div style={{display:'flex',alignItems:'center',gap:'.4rem',flexWrap:'wrap'}}><span>{m.full_name}</span><FlagLangBadge countryCode={cc} lang={m.preferred_language||'en'}/>{m.locked&&<span className="badge">LOCKED</span>}</div><div className="muted" style={{fontSize:'.75rem'}}>{dNames.length?dNames.join(', '):'General Member'}</div></td>
    <td><span style={{display:'inline-flex',alignItems:'center',gap:'.35rem',flexWrap:'wrap'}}><DialBadge phone={m.phone} countryCode={cc}/><span className="mono">{formatPhoneDisplay(m.phone,cc)}</span></span></td>
    <td>{canMove?<select value={m.branch_id} onChange={e=>act(`${apiBase}/member`,{a:'move',id:m.id,branch:e.target.value})}><UnitOptions units={d.fellowships}/></select>:<span>{m.bn||d.fellowships?.[0]?.name||'—'}</span>}</td>
    <td className="r">{money(m.pledged,m.currency_code||'ZMW')}</td><td className="r">{money(m.paid,m.currency_code||'ZMW')}</td><td style={{display:'flex',gap:'.3rem',flexWrap:'wrap'}}>
     <button type="button" className="ghost" style={small} onClick={()=>setEditing({id:m.id,full_name:m.full_name,phone:m.phone,country_code:cc,preferred_language:m.preferred_language||'en'})}>{t('edit','Edit')}</button>
     <button className="ghost" style={small} onClick={()=>window.confirm('Reset password?')&&act(`${apiBase}/member`,{a:'reset',id:m.id})}>Reset password</button>
     {canUnlock&&m.locked&&<button style={small} onClick={()=>act('/api/admin/unlock',{ident:m.phone})}>Unlock</button>}
    </td></tr>})}</tbody></table></Scroll>
  <Pagination page={safePage} total={rows.length} pageSize={25} onPage={setPage}/></>;
}

const EXP_CATS=['Utilities','Welfare','Maintenance','Transport','Supplies','Ministry Event','Equipment','Other'];
function Expenses({unitId='',apiBase='/api/admin',singleUnit=false}){
 const {t}=useI18n();
 const [d,load,err]=useData(uPath(`${apiBase}/expenses`,unitId)),[msg,setMsg]=useState(''),[rejecting,setRejecting]=useState(null),act=useUAct(setMsg,load,unitId);
 const E0={expense_date:today(),category:'Utilities',amount:'',description:'',branch:'',receipt_photo:''},[v,setV]=useState(E0),set=k=>e=>setV({...v,[k]:e.target.value});
 if(!d)return <Loading err={err}/>;
 const effBranch=v.branch||(singleUnit&&d.units?.length===1?String(d.units[0].id):'');
 const selUnit=d.units?.find(u=>String(u.id)===String(effBranch));
 const selCur=selUnit?.currency_code||'ZMW';
 const selSym=currencyOf(selCur).symbol;
 const confirmReject=async e=>{e.preventDefault();const r=await act(`${apiBase}/expenses`,{a:'reject',id:rejecting.id,note:rejecting.note});if(r)setRejecting(null)};
 return <><DelegationBanner d={d}/><Msg m={msg}/>
  {rejecting&&<Modal title={`Reject expense #${rejecting.id}`} onClose={()=>setRejecting(null)}>
   <form onSubmit={confirmReject}>
    <p className="muted">{rejecting.category} · {money(rejecting.amount,rejecting.currency_code||'ZMW')}</p>
    <input placeholder="Rejection note (optional)" value={rejecting.note} onChange={e=>setRejecting({...rejecting,note:e.target.value})} autoFocus/>
    <div style={{display:'flex',gap:'.5rem',flexWrap:'wrap'}}><button className="danger" style={{width:'auto'}}>Confirm reject</button><button type="button" className="ghost" style={{width:'auto'}} onClick={()=>setRejecting(null)}>{t('cancel','Cancel')}</button></div>
   </form>
  </Modal>}
  <form className="card" onSubmit={async e=>{e.preventDefault();const r=await act(`${apiBase}/expenses`,{a:'add',...v,branch:effBranch});if(r)setV(E0)}}>
   <h3>Log an expense</h3>
   <div className="grid">
    <input type="date" value={v.expense_date} onChange={set('expense_date')} required/>
    <select value={v.category} onChange={set('category')}>{EXP_CATS.map(c=><option key={c} value={c}>{c}</option>)}</select>
    <input type="number" step="0.01" min="0.01" placeholder={`Amount (${selSym})`} value={v.amount} onChange={set('amount')} required/>
    <select value={effBranch} onChange={set('branch')} required><option value="">Choose branch…</option><UnitOptions units={d.units}/></select>
   </div>
   <input placeholder="Description / purpose of expense" value={v.description} onChange={set('description')} required/>
   <label className="muted">Receipt photo (optional, JPG/PNG/WEBP max 3MB)</label>
   <input type="file" accept="image/*" key={v.receipt_photo?'ep1':'ep0'} onChange={async e=>{const f=e.target.files[0];if(!f)return;try{const img=await readImage(f);setV(x=>({...x,receipt_photo:img}))}catch(x){setMsg('Error: '+x.message)}}}/>
   {v.receipt_photo&&<img src={v.receipt_photo} alt="Receipt" style={{maxHeight:180,borderRadius:8,margin:'.4rem 0'}}/>}
   <button>Log expense</button>
  </form>
  <Stats items={[['Pending',money(d.totals.pending)],['Approved',money(d.totals.approved)],['Rejected',money(d.totals.rejected)]]}/>
  <Scroll><table><thead><tr><th>{t('hdr_date','Date')}</th><th>{t('church','Church')}</th><th>{t('hdr_category','Category')}</th><th>{t('hdr_description','Description')}</th><th>{t('hdr_receipt','Receipt')}</th><th className="r">{t('hdr_amount','Amount')}</th><th>{t('hdr_logged_by','Logged by')}</th><th>{t('hdr_status','Status')}</th><th/></tr></thead><tbody>
   {!d.expenses.length?<tr><td colSpan={9} className="muted">No expenses logged yet.</td></tr>:d.expenses.map(r=><tr key={r.id}>
    <td>{r.expense_date}</td><td>{r.bn}</td><td>{r.category}</td><td>{r.description}{r.review_note&&<div className="muted">Note: {r.review_note}</div>}</td>
    <td>{r.receipt_photo?<a href={r.receipt_photo} target="_blank" rel="noreferrer">View photo</a>:'—'}</td>
    <td className="r">{money(r.amount,r.currency_code||'ZMW')}</td><td>{r.logged_by}</td>
    <td><span className={'tag '+(r.status==='approved'?'digital':r.status==='rejected'?'leader':'physical')}>{r.status}</span>{r.reviewed_by&&<div className="muted">by {r.reviewed_by}</div>}</td>
    <td style={{display:'flex',gap:'.3rem',flexWrap:'wrap'}}>
     {r.status==='pending'&&(r.canReview?<>
      <button type="button" style={small} onClick={()=>act(`${apiBase}/expenses`,{a:'approve',id:r.id})}>{t('approve','Approve')}</button>
      <button type="button" className="danger" style={small} onClick={()=>setRejecting({id:r.id,category:r.category,amount:r.amount,currency_code:r.currency_code||'ZMW',note:''})}>{t('reject','Reject')}</button>
     </>:<span className="muted">Needs another reviewer</span>)}
    </td>
   </tr>)}</tbody></table></Scroll></>;
}

function Approvals({unitId='',apiBase='/api/admin'}){
 const {t}=useI18n();
 const [d,load,err]=useData(uPath(`${apiBase}/approvals`,unitId)),[msg,setMsg]=useState(''),act=useUAct(setMsg,load,unitId);
 const [thr,setThr]=useState('');
 useEffect(()=>{if(d)setThr(String(d.threshold??500))},[d]);
 if(!d)return <Loading err={err}/>;
 return <><DelegationBanner d={d}/><Msg m={msg}/>
  <div className="card">
   <h3>Two-step approval threshold: {money(d.threshold)}</h3>
   <p className="muted">Voiding or editing an offering/pledge payment at or above this amount requires a second, different authorised approver (Main Secretary of that branch, Admin, or Super Admin).</p>
   {d.canEditThreshold&&<form onSubmit={e=>{e.preventDefault();act('/api/admin/profile',{threshold:thr})}} style={{display:'flex',gap:'.5rem',alignItems:'center',flexWrap:'wrap',marginTop:'.5rem'}}>
    <input type="number" step="0.01" min="0" value={thr} onChange={e=>setThr(e.target.value)} style={{width:180}} required/>
    <button style={{width:'auto'}}>Save threshold</button>
   </form>}
  </div>
  <Scroll><table><thead><tr><th>{t('hdr_time','Time')}</th><th>{t('church','Church')}</th><th>{t('hdr_action','Action')}</th><th>Entry</th><th className="r">{t('hdr_amount','Amount')}</th><th>Reason / Change</th><th>Requested by</th><th>{t('hdr_status','Status')}</th><th/></tr></thead><tbody>
   {!d.requests.length?<tr><td colSpan={9} className="muted">No approval requests yet.</td></tr>:d.requests.map(r=><tr key={r.id}>
    <td>{when(r.created_at)}</td><td>{r.bn}</td><td><span className="tag physical">{r.action}</span></td><td>#{r.offering_id}</td><td className="r">{money(r.amount,r.currency_code||'ZMW')}</td>
    <td>{r.reason}{r.action==='edit'&&r.payload?.amount!=null&&<div className="muted">Edit to {money(r.payload.amount,r.currency_code||'ZMW')} ({r.payload.category})</div>}</td>
    <td>{r.requested_by}</td>
    <td><span className={'tag '+(r.status==='approved'?'digital':r.status==='rejected'?'leader':'physical')}>{r.status}</span>{r.reviewed_by&&<div className="muted">by {r.reviewed_by}</div>}</td>
    <td style={{display:'flex',gap:'.3rem',flexWrap:'wrap'}}>
     {r.status==='pending'&&(r.isMine?<span className="muted">Awaiting another approver</span>:<>
      <button type="button" style={small} onClick={()=>act(`${apiBase}/approval`,{id:r.id,action:'approve'})}>{t('approve','Approve')}</button>
      <button type="button" className="danger" style={small} onClick={()=>act(`${apiBase}/approval`,{id:r.id,action:'reject'})}>{t('reject','Reject')}</button>
     </>)}
    </td>
   </tr>)}</tbody></table></Scroll></>;
}

function DispatchPreviewBanner({preview,onClose}){
 const {t}=useI18n();
 if(!preview?.dispatch)return null;
 const d=preview.dispatch,deliveries=preview.deliveries||[];
 return <div className="card" style={{border:'1px solid rgba(56,189,248,0.55)',background:'rgba(23,18,99,0.92)'}}>
  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.5rem',flexWrap:'wrap',marginBottom:'.45rem'}}>
   <div style={{display:'flex',alignItems:'center',gap:'.45rem',flexWrap:'wrap'}}>
    <b>SMS Preview · {deptDisplayName(d.department_name,t)}</b>
    <span className="tag digital">{d.cadence_kind==='urgent_30m'?'Final 30-Min Alert':'Every 2 Days Reminder'}</span>
    <span className="curr-tag">🌐 {String(d.lang||'en').toUpperCase()}</span>
    <span className="muted">{d.sms_sent} SMS · {d.email_fallback} Email fallback</span>
   </div>
   {onClose&&<button type="button" className="ghost" style={small} onClick={onClose}>{t('close','Close')}</button>}
  </div>
  <p style={{background:'#0B0835',border:'1px solid rgba(255,255,255,0.2)',borderRadius:8,padding:'.65rem',margin:'.4rem 0',fontFamily:'monospace',fontSize:'.85rem',whiteSpace:'pre-wrap'}}>{d.message}</p>
  {deliveries.length>0&&<Scroll><table><thead><tr><th>Recipient</th><th>Role &amp; Duty</th><th>Channel</th><th>Destination</th><th>Delivery Status</th><th>Personalized Message</th></tr></thead><tbody>
   {deliveries.map((x,i)=><tr key={i}>
    <td><b>{x.name}</b> <FlagLangBadge countryCode={x.country_code||'ZM'} lang={x.lang||'en'}/></td>
    <td style={{fontSize:'.8rem'}}>{x.role&&<span className={'tag '+(x.role.includes('Lead')?'digital':'physical')}>{x.role}</span>}{x.task&&<div className="muted" style={{marginTop:'.2rem'}}>{x.task}</div>}</td>
    <td><span className={'tag '+(x.channel==='SMS'?'digital':'physical')}>{x.channel}</span></td>
    <td className="mono" style={{fontSize:'.8rem'}}>{x.channel==='SMS'?formatPhoneDisplay(x.target,x.country_code):x.target}</td>
    <td className="muted">{x.status}</td>
    <td className="mono" style={{fontSize:'.76rem',whiteSpace:'pre-wrap',minWidth:220,maxWidth:340}}>{x.message}</td>
   </tr>)}
  </tbody></table></Scroll>}
 </div>;
}

function DutyAssignmentBuilder({departments=[],value=[],onChange}){
 const {t}=useI18n();
 const list=Array.isArray(value)?value:[];
 const byId=new Map(list.map(x=>[Number(x.department_id),x]));
 const toggle=(dept,checked)=>{
  if(checked){
   onChange([...list.filter(x=>Number(x.department_id)!==dept.id),{department_id:dept.id,custom_duties:dept.standard_duties||'',sms_enabled:true}]);
  }else{
   onChange(list.filter(x=>Number(x.department_id)!==dept.id));
  }
 };
 const update=(deptId,patch)=>{
  onChange(list.map(x=>Number(x.department_id)===deptId?{...x,...patch}:x));
 };
 return <div style={{border:'1px solid var(--line)',borderRadius:10,padding:'.75rem',margin:'.6rem 0',background:'rgba(11,8,53,0.45)'}}>
  <b style={{display:'block',marginBottom:'.35rem'}}>{t('duty_assignments_title','Department Duty Assignments')}</b>
  {!departments.length?<p className="muted" style={{margin:0}}>No departments configured yet. Create departments in the Departments tab.</p>:
  <div style={{display:'grid',gap:'.45rem'}}>
   {departments.map(dept=>{
    const sel=byId.get(dept.id);
    return <div key={dept.id} style={{border:'1px solid rgba(255,255,255,0.1)',borderRadius:8,padding:'.45rem .6rem'}}>
     <label style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:'.5rem',margin:0,cursor:'pointer',flexWrap:'wrap'}}>
      <span style={{display:'inline-flex',alignItems:'center',gap:'.45rem'}}>
       <input type="checkbox" style={{width:'auto',margin:0}} checked={!!sel} onChange={e=>toggle(dept,e.target.checked)}/>
       <b>{dept.name}</b>
       <span className="muted" style={{fontSize:'.78rem'}}>({dept.branch_label||'Church-Wide'})</span>
      </span>
      <span className="muted" style={{fontSize:'.78rem'}}>{dept.member_count||0} member(s) · {dept.active_phone_count||0} SMS</span>
     </label>
     {sel&&<div style={{marginTop:'.45rem',paddingLeft:'1.35rem',display:'grid',gap:'.35rem'}}>
      <label className="muted" style={{margin:0,fontSize:'.8rem'}}>{t('duty_custom','Specific Event/Program Duties')}
       <input aria-label={`Specific duties for ${dept.name}`} placeholder="Enter specific event/program duties…" value={sel.custom_duties||''} onChange={e=>update(dept.id,{custom_duties:e.target.value})}/>
      </label>
      <label className="muted" style={{display:'inline-flex',alignItems:'center',gap:'.45rem',margin:0,width:'auto'}}>
       <input type="checkbox" style={{width:'auto',margin:0}} checked={sel.sms_enabled!==false} onChange={e=>update(dept.id,{sms_enabled:e.target.checked})}/>
       <span>{t('duty_enable_sms','Enable Automated SMS Reminders')} (Every 2 days + 30 mins prior)</span>
      </label>
     </div>}
    </div>;
   })}
  </div>}
 </div>;
}

function DutySchedulePanel({schedules=[],dispatches=[],act,onPreview,filterType=null,title,apiBase='/api/admin',canManageDepartments=true}){
 const {t}=useI18n();
 const rows=(schedules||[]).filter(s=>!filterType||s.target_type===filterType);
 const statusTag=code=>code==='completed'?'digital':code==='alert_30m_sent'?'physical':code==='paused'?'leader':'digital';
 return <>
  <div className="card">
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.5rem',flexWrap:'wrap',marginBottom:'.5rem'}}>
    <h3 style={{margin:0}}>{title||t('duty_schedule_title','Automated Duty SMS Schedule')}</h3>
    <span className="muted" style={{fontSize:'.82rem'}}>{t('duty_cadence_rule','Every 2 days + Final 30 mins prior')}</span>
   </div>
   {!rows.length?<p className="muted" style={{margin:0}}>No department duty assignments scheduled yet.</p>:
   <Scroll><table><thead><tr>
    <th>Event / Program / Service</th><th>Department &amp; Duties</th><th>Recipients</th><th>Cadence Rule</th><th>Next Scheduled SMS</th><th>{t('hdr_status','Status')}</th>{canManageDepartments!==false&&<th/>}
   </tr></thead><tbody>
    {rows.map(s=><tr key={s.id}>
     <td>
      <b>{s.target_title}</b> <span className="curr-tag">{String(s.target_type||'event').toUpperCase()}</span>
      <div className="muted" style={{fontSize:'.8rem'}}>{s.start_date_fmt||formatDateDDMMYYYY(s.start_date)} · {s.start_time||'09:00'} · {s.branch_label}</div>
     </td>
     <td>
      <b>{deptDisplayName(s.department_name,t)}</b>
      <div className="muted" style={{fontSize:'.78rem',maxWidth:260}}>{s.custom_duties||'Standard department duty'}</div>
      {s.roster&&<div style={{marginTop:'.3rem',paddingTop:'.25rem',borderTop:'1px solid rgba(255,255,255,0.1)',fontSize:'.76rem'}}>
       <div><b>{t('roster_in_charge','In Charge (Duty Lead)')}:</b> {s.roster.lead_name}</div>
       {(s.roster.tasks||[]).map(tk=><div key={tk.id||tk.person_id+tk.task_title} className="muted">• {tk.full_name} → {tk.task_title}{tk.reporting_time?` (${tk.reporting_time})`:''}</div>)}
      </div>}
     </td>
     <td>
      <span>{s.recipients_count||0} member(s)</span>
      <div className="muted" style={{fontSize:'.75rem'}}>{s.active_phone_count||0} SMS · {Math.max(0,(s.recipients_count||0)-(s.active_phone_count||0))} Email fallback</div>
     </td>
     <td className="muted" style={{fontSize:'.8rem'}}>{s.cadenceRule||t('duty_cadence_rule','Every 2 days + Final 30 mins prior')}</td>
     <td>{s.nextLabel||'—'}</td>
     <td><span className={'tag '+statusTag(s.statusCode)}>{s.status}</span></td>
     {canManageDepartments!==false&&<td style={{display:'flex',gap:'.3rem',flexWrap:'wrap'}}>
      {s.statusCode!=='completed'&&<button type="button" className="ghost" style={small} onClick={async()=>{const r=await act(`${apiBase}/departments`,{a:'simulate_sms',id:s.id});if(r?.preview)onPreview?.(r.preview)}}>{t('duty_preview_btn','Preview & Simulate Next SMS')}</button>}
      {s.statusCode!=='completed'&&<button type="button" className="ghost" style={small} onClick={()=>act(`${apiBase}/departments`,{a:'toggle_duty_sms',id:s.id})}>{s.sms_enabled?'Pause':'Resume'}</button>}
      <button type="button" className="danger" style={small} onClick={()=>window.confirm('Remove this duty assignment?')&&act(`${apiBase}/departments`,{a:'remove_duty',id:s.id})}>×</button>
     </td>}
    </tr>)}
   </tbody></table></Scroll>}
  </div>
  {dispatches&&dispatches.length>0&&<div className="card">
   <h3>Recent Duty SMS Dispatches</h3>
   <Scroll><table><thead><tr><th>{t('hdr_time','Time')}</th><th>Department</th><th>Event / Program</th><th>Cadence</th><th>Lang</th><th>Channels</th><th>Message</th></tr></thead><tbody>
    {dispatches.map(x=><tr key={x.id}>
     <td>{when(x.created_at)}</td>
     <td><b>{x.department_name}</b></td>
     <td>{x.target_title}</td>
     <td><span className={'tag '+(x.cadence_kind==='urgent_30m'?'physical':'digital')}>{x.cadence_kind==='urgent_30m'?'30-Min Alert':'2-Day Reminder'}</span>{x.simulated&&<div className="muted" style={{fontSize:'.72rem'}}>Simulated</div>}</td>
     <td><span className="curr-tag">{String(x.lang||'en').toUpperCase()}</span></td>
     <td className="muted">{x.sms_sent} SMS / {x.email_fallback} Email</td>
     <td style={{maxWidth:300,fontSize:'.8rem'}}>{x.message}</td>
    </tr>)}
   </tbody></table></Scroll>
  </div>}
 </>;
}

const EMPTY={title:'',date:'',time:'09:00',start_date:'',deadline:'',location:'',description:'',branch:'',lat:'',lng:'',banner:'',assignments:[]};
function Form({ev,fellowships,departments=[],act,setMsg,canAll,initial=null,onDone,apiBase='/api/admin',singleUnit=false}){
 const {t}=useI18n();
 const mkInit=()=>initial?{
  id:initial.id,
  title:initial.title||'',
  date:initial.event_date||'',
  time:ev?(initial.event_time||'09:00'):(initial.start_time||'09:00'),
  start_date:initial.start_date||'',
  deadline:initial.deadline||'',
  location:initial.location||'',
  description:initial.description||'',
  branch:initial.branch_id==null?'':String(initial.branch_id),
  lat:initial.lat!=null?String(initial.lat):'',
  lng:initial.lng!=null?String(initial.lng):'',
  banner:initial.banner||'',
  assignments:(initial.assignments||[]).map(a=>({department_id:a.department_id,custom_duties:a.custom_duties||'',sms_enabled:a.sms_enabled!==false}))
 }:EMPTY;
 const [v,setV]=useState(mkInit),set=k=>e=>setV({...v,[k]:e.target.value});
 const effBranch=v.branch||(singleUnit&&fellowships?.length===1?String(fellowships[0].id):'');
 const selUnit=fellowships?.find(u=>String(u.id)===String(effBranch));
 const cc=selUnit?.country_code||'ZM';
 const isEdit=!!initial?.id;
 return <form className="card" onSubmit={async e=>{e.preventDefault();const r=await act(ev?`${apiBase}/event`:`${apiBase}/program`,{a:isEdit?'edit':'add',...v,branch:effBranch});if(r){if(isEdit)onDone?.();else setV(EMPTY)}}}>
  <h3>{isEdit?(ev?`Edit event #${initial.id}`:`Edit pledge program #${initial.id}`):(ev?'Add event':'Add pledge program')}</h3>
  <input placeholder={ev?'Event title':'e.g. Church Building Project'} value={v.title} onChange={set('title')} required/>
  {ev?<div className="grid">
   <label className="muted" style={{margin:0}}>{t('start_date_lbl','Start Date (dd/mm/yyyy)')}<input type="date" value={v.date} onChange={set('date')} required/></label>
   <label className="muted" style={{margin:0}}>{t('start_time_lbl','Start Time (HH:MM)')}<input type="time" aria-label="Start Time" value={v.time||'09:00'} onChange={set('time')} required/></label>
  </div>:<div className="grid">
   <label className="muted" style={{margin:0}}>Program Start Date (optional)<input type="date" aria-label="Program Start Date" value={v.start_date} onChange={set('start_date')}/></label>
   <label className="muted" style={{margin:0}}>{t('start_time_lbl','Start Time (HH:MM)')}<input type="time" aria-label="Start Time" value={v.time||'09:00'} onChange={set('time')}/></label>
   <label className="muted" style={{margin:0}}>Pledge deadline (optional)<input type="date" aria-label="Pledge deadline" value={v.deadline} onChange={set('deadline')}/></label>
  </div>}
  <input placeholder={ev?'Venue name / address':'Where is it held / located? (optional)'} value={v.location} onChange={set('location')} required={ev}/>
  <input placeholder="Short description" value={v.description} onChange={set('description')}/>
  <select value={effBranch} onChange={set('branch')} required={!canAll}><option value="">{canAll?'All churches':'Choose the church…'}</option><UnitOptions units={fellowships}/></select>
  <DutyAssignmentBuilder departments={departments} value={v.assignments} onChange={assignments=>setV(x=>({...x,assignments}))}/>
  <label className="muted">Pin the venue on the map {cc==='ZM'?'(Zambia only) ':''}— click the map or type coordinates</label><Pin lat={v.lat} lng={v.lng} countryCode={cc} onPick={(lat,lng)=>setV(x=>({...x,lat,lng}))} onPreset={p=>setV(x=>({...x,lat:p.lat.toFixed(6),lng:p.lng.toFixed(6),location:x.location||p.location}))}/>
  <div className="grid"><input placeholder="Latitude e.g. -15.4167" value={v.lat} onChange={set('lat')}/><input placeholder="Longitude e.g. 28.2833" value={v.lng} onChange={set('lng')}/></div>
  <label className="muted">Banner image (JPG/PNG/WEBP, max 3MB — shown in full to members)</label>
  <input type="file" accept="image/*" key={v.banner?'f1':'f0'} onChange={async e=>{const f=e.target.files[0];if(!f)return;try{const b=await readImage(f);setV(x=>({...x,banner:b}))}catch(x){setMsg('Error: '+x.message)}}}/>
  {v.banner&&<img src={v.banner} alt="" style={{width:'100%',borderRadius:10}}/>}
  <div style={{display:'flex',gap:'.5rem',flexWrap:'wrap'}}>
   <button style={{width:isEdit?'auto':undefined}}>{isEdit?t('save','Save'):(ev?'Publish event':'Add program')}</button>
   {isEdit&&onDone&&<button type="button" className="ghost" style={{width:'auto'}} onClick={onDone}>{t('cancel','Cancel')}</button>}
  </div>
 </form>;
}

function Content({which,unitId='',apiBase='/api/admin',singleUnit=false}){
 const {t}=useI18n();
 const [d,load,err]=useData(uPath(`${apiBase}/content`,unitId)),[msg,setMsg]=useState(''),[editing,setEditing]=useState(null),[preview,setPreview]=useState(null),act=useUAct(setMsg,load,unitId);
 if(!d)return <Loading err={err}/>;
 const ev=which==='events';
 const canManageDepartments=d.canManageDepartments!==false;
 return <><DelegationBanner d={d}/><Msg m={msg}/><DispatchPreviewBanner preview={preview} onClose={()=>setPreview(null)}/>
  {editing&&<Modal title={ev?`Edit Event: ${editing.title}`:`Edit Program: ${editing.title}`} onClose={()=>setEditing(null)}>
   <Form key={editing.id} ev={ev} fellowships={d.fellowships} departments={d.departments||[]} act={act} setMsg={setMsg} canAll={d.canAll} initial={editing} onDone={()=>setEditing(null)} apiBase={apiBase} singleUnit={singleUnit}/>
  </Modal>}
  <Form ev={ev} fellowships={d.fellowships} departments={d.departments||[]} act={act} setMsg={setMsg} canAll={d.canAll} apiBase={apiBase} singleUnit={singleUnit}/>
  {ev?<Scroll><table><thead><tr><th>Date &amp; Time</th><th>Event</th><th>Venue</th><th>Departments</th><th>Pin</th><th/></tr></thead><tbody>{d.events.map(r=><tr key={r.id}>
   <td>{formatDateDDMMYYYY(r.event_date)} · {r.event_time||'09:00'}<div className="muted" style={{fontSize:'.75rem'}}>{day(r.event_date)}</div></td>
   <td>{r.title}</td><td>{r.location}</td>
   <td>{(r.assignments||[]).length>0?<div style={{display:'grid',gap:'.3rem'}}>
    <span className="tag digital" style={{width:'fit-content'}}>{r.assignments.length} dept(s)</span>
    {r.assignments.map((a,i)=><div key={a.id||i} style={{fontSize:'.76rem',borderLeft:'2px solid rgba(56,189,248,0.45)',paddingLeft:'.4rem'}}>
     <b>{deptDisplayName(a.department_name||'Department',t)}</b>
     {a.roster?<>
      <div className="muted">Lead: <b>{a.roster.lead_name}</b></div>
      {(a.roster.tasks||[]).map((tk,ti)=><div key={tk.id||ti} className="muted">• {tk.full_name}: {tk.task_title}</div>)}
     </>:(a.custom_duties?<div className="muted">{a.custom_duties}</div>:null)}
    </div>)}
   </div>:<span className="muted">—</span>}</td>
   <td>{r.lat!=null?'✔':'—'}</td>
   <td style={{display:'flex',gap:'.3rem',flexWrap:'wrap'}}>
    <button type="button" className="ghost" style={small} onClick={()=>setEditing(r)}>{t('edit','Edit')}</button>
    <button type="button" className="danger" style={small} onClick={()=>window.confirm('Delete?')&&act(`${apiBase}/event`,{a:'delete',id:r.id})}>×</button>
   </td></tr>)}</tbody></table></Scroll>
  :<Scroll><table><thead><tr><th>Program</th><th>Schedule</th><th className="r">Pledged</th><th className="r">Paid</th><th>Progress</th><th>Departments</th><th>Pin</th><th/></tr></thead><tbody>{d.programs.map(r=>{const pct=r.pledged>0?Math.min(100,Math.round((r.paid/r.pledged)*100)):0;const cur=r.currency_code||'ZMW';return <tr key={r.id}>
   <td>{r.title}{!r.active&&<span className="muted"> (closed)</span>}</td>
   <td className="muted" style={{fontSize:'.8rem'}}>{r.start_date?`${formatDateDDMMYYYY(r.start_date)} · ${r.start_time||'09:00'}`:(r.deadline?`Due ${formatDateDDMMYYYY(r.deadline)}`:'—')}</td>
   <td className="r">{money(r.pledged,cur)}</td><td className="r">{money(r.paid,cur)}</td>
   <td><div style={{minWidth:110}}><div className="bar"><i style={{width:pct+'%'}}/></div><div className="muted" style={{fontSize:'.75rem'}}>{pct}%</div></div></td>
   <td>{(r.assignments||[]).length>0?<div style={{display:'grid',gap:'.3rem'}}>
    <span className="tag digital" style={{width:'fit-content'}}>{r.assignments.length} dept(s)</span>
    {r.assignments.map((a,i)=><div key={a.id||i} style={{fontSize:'.76rem',borderLeft:'2px solid rgba(56,189,248,0.45)',paddingLeft:'.4rem'}}>
     <b>{deptDisplayName(a.department_name||'Department',t)}</b>
     {a.roster?<>
      <div className="muted">Lead: <b>{a.roster.lead_name}</b></div>
      {(a.roster.tasks||[]).map((tk,ti)=><div key={tk.id||ti} className="muted">• {tk.full_name}: {tk.task_title}</div>)}
     </>:(a.custom_duties?<div className="muted">{a.custom_duties}</div>:null)}
    </div>)}
   </div>:<span className="muted">—</span>}</td>
   <td>{r.lat!=null?'✔':'—'}</td>
   <td style={{display:'flex',gap:'.3rem',flexWrap:'wrap'}}>
    <button type="button" className="ghost" style={small} onClick={()=>setEditing(r)}>{t('edit','Edit')}</button>
    <button type="button" className="ghost" style={small} onClick={()=>act(`${apiBase}/program`,{a:'toggle',id:r.id})}>{r.active?'Close':'Open'}</button>
   </td></tr>})}</tbody></table></Scroll>}
  <DutySchedulePanel schedules={d.schedules||[]} filterType={ev?'event':'program'} act={act} onPreview={setPreview} apiBase={apiBase} canManageDepartments={canManageDepartments}/>
 </>;
}

function AdminAtt({unitId=''}){
 const {t}=useI18n();
 const [sp,setSp]=useSearchParams(),g=k=>sp.get(k)||'',[qq,setQq]=useState(g('q')),[msg,setMsg]=useState(''),[preview,setPreview]=useState(null);
 const [deptFilter,setDeptFilter]=useState('ALL'),[dirPage,setDirPage]=useState(1);
 const [d,load,err]=useData(uPath(`/api/admin/attendance?branch=${g('branch')}&k=${g('k')}&q=${encodeURIComponent(g('q'))}&svc=${g('svc')}`,unitId));
 const [svcForm,setSvcForm]=useState({branch:'',service_date:today(),service_time:'09:00',service_type:'Sunday Service',department_id:'',custom_duties:'',sms_enabled:true});
 const act=useUAct(setMsg,load,unitId);
 useEffect(()=>{setDirPage(1)},[g('branch'),g('k'),g('q'),deptFilter,unitId]);
 const set=(o)=>{const n=new URLSearchParams(sp);Object.entries(o).forEach(([k,v])=>v?n.set(k,v):n.delete(k));setSp(n)};if(!d)return <Loading err={err}/>;
 const byCountry=buildCountryUnitTree(d.summary);
 const multiCountry=byCountry.length>1;
 const onDeptPick=did=>{
  const dp=(d.departments||[]).find(x=>String(x.id)===String(did));
  setSvcForm(f=>({...f,department_id:did,custom_duties:dp?.standard_duties||''}));
 };
 const dirDeptNames=[...new Set((d.people||[]).flatMap(p=>Array.isArray(p.department_names)?p.department_names:[]))].sort((a,b)=>a.localeCompare(b));
 const filteredPeople=(d.people||[]).filter(p=>{
  const dNames=Array.isArray(p.department_names)?p.department_names:[];
  if(deptFilter==='ALL')return true;
  if(deptFilter==='IN_DEPT')return dNames.length>0;
  if(deptFilter==='MERE')return dNames.length===0;
  if(deptFilter.startsWith('dept:'))return dNames.includes(deptFilter.slice(5));
  return true;
 });
 const dirTotalPages=Math.max(1,Math.ceil(filteredPeople.length/25));
 const safeDirPage=Math.min(dirPage,dirTotalPages);
 const pagedPeople=filteredPeople.slice((safeDirPage-1)*25,safeDirPage*25);
 return <><Msg m={msg}/><DispatchPreviewBanner preview={preview} onClose={()=>setPreview(null)}/><form className="card noprint" onSubmit={e=>{e.preventDefault();set({q:qq})}}><div className="grid"><select value={g('branch')} onChange={e=>set({branch:e.target.value})}><option value="">{t('all_fellowships','All fellowships')}</option><UnitOptions units={d.fellowships}/></select>
  <select value={g('k')} onChange={e=>set({k:e.target.value})}><option value="">Members &amp; visitors</option><option value="member">Members only</option><option value="visitor">Visitors only</option></select><input value={qq} onChange={e=>setQq(e.target.value)} placeholder="Search name or phone"/></div><button>Filter</button></form>
  <h3>Fellowship summary</h3><Scroll><table><thead><tr><th>{t('church','Church')}</th><th className="r">Members</th><th className="r">Visitors</th><th className="r">Latest service (date · present)</th></tr></thead><tbody>
   {byCountry.map(({code,country,groups,standalone})=>[
    multiCountry&&<tr key={'ac-'+code} className="country-row"><td colSpan={4}>{country.flag} {country.name.toUpperCase()}</td></tr>,
    ...groups.flatMap(({centre,children})=>{
     const rollMembers=(+centre.members||0)+children.reduce((a,c)=>a+(+c.members||0),0);
     const rollVisitors=(+centre.visitors||0)+children.reduce((a,c)=>a+(+c.visitors||0),0);
     return [<tr key={centre.id} className="centre-row">
      <td><b>{String(centre.name).toUpperCase()}</b> <UnitBadge kind={centre.kind||'center'} isMain={centre.is_main}/></td>
      <td className="r"><b>{centre.members}</b>{children.length>0&&<div className="muted" style={{fontSize:'.75rem'}}>Roll-up: {rollMembers}</div>}</td>
      <td className="r"><b>{centre.visitors}</b>{children.length>0&&<div className="muted" style={{fontSize:'.75rem'}}>Roll-up: {rollVisitors}</div>}</td>
      <td className="r">{centre.latest||'—'}</td>
     </tr>,...children.map(c=><tr key={c.id}>
      <td style={{paddingLeft:'1.75rem'}}><span className="muted">↳</span> {c.name} <UnitBadge kind={c.kind}/></td>
      <td className="r">{c.members}</td><td className="r">{c.visitors}</td><td className="r">{c.latest||'—'}</td>
     </tr>)];
    }),
    standalone.length>0&&groups.length>0&&<tr key={'as-'+code} className="subtotal-row"><td colSpan={4} className="muted">{t('standalone_units','Standalone / Unassigned Units')}</td></tr>,
    ...standalone.map(r=><tr key={r.id}><td>{r.name} <UnitBadge kind={r.kind} isMain={r.is_main}/></td><td className="r">{r.members}</td><td className="r">{r.visitors}</td><td className="r">{r.latest||'—'}</td></tr>)
   ])}</tbody></table></Scroll>
  <h3>Services</h3><Scroll><table><thead><tr><th>{t('hdr_date','Date')}</th><th>Service</th><th>{t('church','Church')}</th><th className="r">Present</th><th/></tr></thead><tbody>{d.services.map(r=><tr key={r.id}><td>{formatDateDDMMYYYY(r.service_date)} · {r.service_time||'09:00'}</td><td>{r.service_type}</td><td>{r.bn}</td><td className="r">{r.count}</td><td><a href="#" onClick={e=>{e.preventDefault();set({svc:r.id})}}>View list</a></td></tr>)}</tbody></table></Scroll>
  {g('svc')&&<Modal title={`Present at service (${d.present.length})`} onClose={()=>set({svc:''})}><People rows={d.present} branch/></Modal>}
  {(d.departments||[]).length>0&&<form className="card" onSubmit={async e=>{e.preventDefault();const r=await act('/api/admin/attendance',{a:'assign_service_duty',...svcForm});if(r)setSvcForm(f=>({...f,department_id:'',custom_duties:''}))}}>
   <h3>Service Duty Assignments</h3>
   <div className="grid">
    <select value={svcForm.branch} onChange={e=>setSvcForm({...svcForm,branch:e.target.value})} required><option value="">Choose church unit…</option><UnitOptions units={d.fellowships}/></select>
    <select value={svcForm.service_type} onChange={e=>setSvcForm({...svcForm,service_type:e.target.value})}>{['Sunday Service','Midweek Service','Prayer Meeting','Youth Service','Other'].map(st=><option key={st} value={st}>{st}</option>)}</select>
    <input type="date" value={svcForm.service_date} onChange={e=>setSvcForm({...svcForm,service_date:e.target.value})} required/>
    <input type="time" aria-label="Service Time" value={svcForm.service_time} onChange={e=>setSvcForm({...svcForm,service_time:e.target.value})} required/>
   </div>
   <div className="grid">
    <select value={svcForm.department_id} onChange={e=>onDeptPick(e.target.value)} required><option value="">Choose department…</option>{(d.departments||[]).map(dp=><option key={dp.id} value={dp.id}>{dp.name} ({dp.branch_label||'Church-Wide'})</option>)}</select>
    <input placeholder="Specific service duties…" value={svcForm.custom_duties} onChange={e=>setSvcForm({...svcForm,custom_duties:e.target.value})}/>
   </div>
   <label className="muted" style={{display:'inline-flex',alignItems:'center',gap:'.45rem',margin:'.35rem 0'}}><input type="checkbox" style={{width:'auto',margin:0}} checked={svcForm.sms_enabled} onChange={e=>setSvcForm({...svcForm,sms_enabled:e.target.checked})}/> {t('duty_enable_sms','Enable Automated SMS Reminders')}</label>
   <button style={{width:'auto'}}>Assign service duty</button>
  </form>}
  {(d.serviceSchedules||[]).length>0&&<DutySchedulePanel schedules={d.serviceSchedules} filterType="service" title="Service Duty SMS Schedule" act={act} onPreview={setPreview}/>}
  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.5rem',flexWrap:'wrap',marginTop:'.85rem'}}>
   <h3 style={{margin:0}}>People directory</h3>
   <select aria-label="Directory department filter" style={{width:'auto',margin:0}} value={deptFilter} onChange={e=>setDeptFilter(e.target.value)}>
    <option value="ALL">All Members (Dept &amp; General)</option>
    <option value="IN_DEPT">In Departments</option>
    <option value="MERE">General / Mere Members</option>
    {dirDeptNames.map(dn=><option key={dn} value={`dept:${dn}`}>{dn}</option>)}
   </select>
  </div>
  <People rows={pagedPeople} branch act={r=>r.kind==='visitor'?<button type="button" className="ghost" style={small} onClick={()=>act('/api/admin/attendance',{a:'convert',id:r.id})}>Make member</button>:null}/>
  <Pagination page={safeDirPage} total={filteredPeople.length} pageSize={25} onPage={setDirPage}/></>;
}

function Audit({unitId='',apiBase='/api/admin'}){
 const {t}=useI18n();
 const [d,,err]=useData(uPath(`${apiBase}/audit`,unitId)),[q,setQ]=useState(''),[actF,setActF]=useState('');if(!d)return <Loading err={err}/>;
 const actions=[...new Set(d.rows.map(r=>r.action).filter(Boolean))].sort();
 const ql=q.trim().toLowerCase(),rows=d.rows.filter(r=>(!actF||r.action===actF)&&(!ql||[r.actor,r.action,r.detail,r.ip].join(' ').toLowerCase().includes(ql)));
 return <><DelegationBanner d={d}/>
  <div className="card" style={{padding:'.85rem'}}><div className="grid">
   <input placeholder="Search actor, action or details…" value={q} onChange={e=>setQ(e.target.value)}/>
   <select value={actF} onChange={e=>setActF(e.target.value)}><option value="">All actions</option>{actions.map(a=><option key={a} value={a}>{a}</option>)}</select>
  </div></div>
  <Scroll><table><thead><tr><th>{t('hdr_time','Time')}</th><th>{t('hdr_who','Who')}</th><th>{t('hdr_action','Action')}</th><th>{t('hdr_details','Details')}</th><th>{t('hdr_ip','IP / Source')}</th></tr></thead><tbody>{!rows.length?<tr><td colSpan={5} className="muted">No matching audit entries.</td></tr>:rows.map(r=><tr key={r.id}><td>{when(r.created_at)}</td><td>{r.actor}</td><td>{r.action}</td><td>{r.detail}</td><td>{r.ip}</td></tr>)}</tbody></table></Scroll></>;
}

const KWORD={center:'Centre',branch:'Branch',fellowship:'Fellowship'};
const preview=(n,k)=>{const t=n.trim(),u=t.toUpperCase(),w=KWORD[k].toUpperCase();return u.endsWith(w)||(k==='center'&&u.endsWith('CENTER'))?t:t+' '+KWORD[k]};
const COND=['New','Good','Fair','Poor','Needs repair'];

function UnitEdit({u,all,act,isChild=false,onAddChild,adminScoped=false,endpoint='/api/admin/fellowships',isAssignedParent=false}){
 const {t}=useI18n();
 const [v,setV]=useState({name:u.name,kind:u.kind,parent:u.parent_id||'',country_code:u.country_code||'ZM',currency_code:u.currency_code||'ZMW',default_lang:u.default_lang||'en',momo:u.momo_number||'',is_main:!!u.is_main});
 const set=k=>e=>{const val=e.target.value;setV(x=>({...x,[k]:val}))};
 const onParentChange=e=>{
  const pid=e.target.value;
  if(!pid){setV(x=>({...x,parent:''}));return}
  const pUnit=all.find(x=>String(x.id)===String(pid));
  if(pUnit){
   const cc=pUnit.country_code||'ZM';
   setV(x=>({...x,parent:pid,country_code:cc,currency_code:pUnit.currency_code||countryOf(cc).currency,default_lang:pUnit.default_lang||x.default_lang||'en'}));
  }else setV(x=>({...x,parent:pid}));
 };
 const onCountryChange=cc=>{
  const cMeta=countryOf(cc);
  setV(x=>({...x,country_code:cc,currency_code:cMeta.currencies.includes(x.currency_code)?x.currency_code:cMeta.currency}));
 };
 const cMeta=countryOf(v.country_code);
 const title=preview(v.name||u.name,v.kind);
 if(adminScoped&&(isAssignedParent||u.kind!=='fellowship')){
  return <div className={'card '+(u.kind==='center'?'unit-centre':isChild?'unit-child':'')}>
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.5rem',flexWrap:'wrap'}}>
    <div style={{display:'flex',alignItems:'center',gap:'.45rem',flexWrap:'wrap'}}>
     {isChild&&<span className="muted">↳</span>}
     <b>{u.kind==='center'?title.toUpperCase():title}</b>
     <UnitBadge kind={u.kind} isMain={u.is_main} countryCode={u.country_code||'ZM'} currencyCode={u.currency_code||'ZMW'} defaultLang={u.default_lang||'en'}/>
     {u.momo_number&&<span className="muted">· MoMo: {formatPhoneDisplay(u.momo_number,u.country_code)}</span>}
    </div>
    {(u.kind==='center'||u.kind==='branch')&&onAddChild&&<button type="button" className="ghost" style={{width:'auto',margin:0,padding:'.32rem .75rem',fontSize:'.82rem'}} onClick={()=>onAddChild(u.id)}>{t('add_fellowship_btn','+ Add Fellowship')}</button>}
   </div>
  </div>;
 }
 const parentChoices=adminScoped?all.filter(x=>x.id!==u.id&&['center','branch'].includes(x.kind)):all;
 return <form className={'card '+(u.kind==='center'?'unit-centre':isChild?'unit-child':'')} onSubmit={e=>{e.preventDefault();act(endpoint,{a:'save',id:u.id,...v})}}>
  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.5rem',flexWrap:'wrap',marginBottom:'.35rem'}}>
   <div style={{display:'flex',alignItems:'center',gap:'.45rem',flexWrap:'wrap'}}>
    {isChild&&<span className="muted">↳</span>}
    <b>{u.kind==='center'?title.toUpperCase():title}</b>
    <UnitBadge kind={u.kind} isMain={u.is_main} countryCode={u.country_code||'ZM'} currencyCode={u.currency_code||'ZMW'} defaultLang={u.default_lang||'en'}/>
    {u.momo_number&&<span className="muted">· MoMo: {formatPhoneDisplay(u.momo_number,u.country_code)}</span>}
   </div>
   {u.kind==='center'&&onAddChild&&<button type="button" className="ghost" style={{width:'auto',margin:0,padding:'.32rem .75rem',fontSize:'.82rem'}} onClick={()=>onAddChild(u.id)}>{adminScoped?t('add_fellowship_btn','+ Add Fellowship'):t('add_child_btn','+ Add Fellowship / Branch under this Centre')}</button>}
  </div>
  <input value={v.name} onChange={set('name')} required/>
  {adminScoped?<>
   <div style={{display:'flex',alignItems:'center',gap:'.45rem',flexWrap:'wrap',margin:'.25rem 0'}}>
    <span className="tag physical">{t('fellowship','Fellowship')}</span>
    <span className="muted" style={{fontSize:'.78rem'}}>{t('centres_superadmin_only','Centres can only be created by Super Admin')}</span>
   </div>
   <select aria-label={t('parent_centre_lbl','Parent Centre')} value={v.parent} onChange={onParentChange} disabled={parentChoices.length<=1}>
    {parentChoices.map(p=><option key={p.id} value={p.id}>{p.label||p.name}</option>)}
   </select>
   <div className="grid">
    <input value={`${cMeta.flag} ${cMeta.name} (${v.currency_code} · ${currencyOf(v.currency_code).symbol})`} disabled aria-label={t('inherited_country_cur','Inherited Country & Currency')}/>
    <LanguageSelect ariaLabel="Default Branch Language" value={v.default_lang} onChange={dl=>setV(x=>({...x,default_lang:dl}))}/>
   </div>
  </>:<>
   <select value={v.kind} onChange={set('kind')}><option value="center">{t('centre','Centre')}</option><option value="branch">{t('branch','Branch')}</option><option value="fellowship">{t('fellowship','Fellowship')}</option></select>
   <select value={v.parent} onChange={onParentChange}><option value="">{t('no_parent','Stands on its own (no parent)')}</option><UnitOptions units={all} excludeId={u.id}/></select>
   <div className="grid">
    <CountrySelect ariaLabel="Country" value={v.country_code} onChange={onCountryChange}/>
    <select aria-label="Currency" value={v.currency_code} onChange={set('currency_code')} disabled={cMeta.currencies.length<=1}>{cMeta.currencies.map(cur=>{const cm=currencyOf(cur);return <option key={cur} value={cur}>{cm.code} · {cm.symbol} ({cm.name})</option>})}</select>
    <LanguageSelect ariaLabel="Default Branch Language" value={v.default_lang} onChange={dl=>setV(x=>({...x,default_lang:dl}))}/>
   </div>
   {v.kind==='center'&&<label className="muted" style={{display:'inline-flex',alignItems:'center',gap:'.45rem',margin:'.2rem 0',width:'auto'}}>
    <input type="checkbox" style={{width:'auto',margin:0}} checked={!!v.is_main} onChange={e=>setV(x=>({...x,is_main:e.target.checked}))}/>
    <span>Mark as MAIN Centre</span>
   </label>}
  </>}
  <InternationalPhoneInput value={v.momo} countryCode={v.country_code} onChange={val=>setV(x=>({...x,momo:val}))} placeholder={`${t('momo_ph','Mobile-money number')} (${cMeta.sampleMomo})`} ariaLabel={t('momo_ph','Mobile-money number')}/>
  <button className="ghost">{t('save_changes','Save changes')}</button></form>;
}

function Units({unitId='',onChange,adminScoped=false}){
 const {t}=useI18n();
 const endpoint=adminScoped?'/api/admin/branch-fellowships':'/api/admin/fellowships';
 const [d,load,err]=useData(uPath(endpoint,unitId)),[msg,setMsg]=useState(''),act=useUAct(setMsg,async()=>{await load();onChange?.()},unitId);
 const E0={name:'',kind:adminScoped?'fellowship':'center',parent:'',country_code:'ZM',currency_code:'ZMW',default_lang:'en',momo:'',is_main:false},[v,setV]=useState(E0),formRef=useRef(null),nameRef=useRef(null);
 const unitList=Array.isArray(d)?d:(d?.units||[]);
 const assignedParent=!Array.isArray(d)?(d?.parentUnit||unitList[0]||null):null;
 useEffect(()=>{
  if(adminScoped&&assignedParent){
   setV(x=>x.parent===String(assignedParent.id)&&x.kind==='fellowship'?x:({...x,kind:'fellowship',parent:String(assignedParent.id),country_code:assignedParent.country_code||'ZM',currency_code:assignedParent.currency_code||countryOf(assignedParent.country_code||'ZM').currency,default_lang:assignedParent.default_lang||'en'}));
  }
 },[adminScoped,assignedParent?.id,assignedParent?.country_code,assignedParent?.currency_code,assignedParent?.default_lang]);
 if(!d)return <Loading err={err}/>;
 const set=k=>e=>{const val=e.target.value;setV(x=>({...x,[k]:val}))};
 const onParentChange=e=>{
  const pid=e.target.value;
  if(!pid){setV(x=>({...x,parent:''}));return}
  const pUnit=unitList.find(x=>String(x.id)===String(pid));
  if(pUnit){
   const cc=pUnit.country_code||'ZM';
   setV(x=>({...x,parent:pid,country_code:cc,currency_code:pUnit.currency_code||countryOf(cc).currency,default_lang:pUnit.default_lang||x.default_lang||'en'}));
  }else setV(x=>({...x,parent:pid}));
 };
 const onCountryChange=cc=>{
  const cMeta=countryOf(cc);
  setV(x=>({...x,country_code:cc,currency_code:cMeta.currencies.includes(x.currency_code)?x.currency_code:cMeta.currency}));
 };
 const prefillUnder=cid=>{
  const pUnit=unitList.find(x=>x.id===cid)||assignedParent;
  const cc=pUnit?.country_code||'ZM';
  setV({...E0,kind:'fellowship',parent:String(cid),country_code:cc,currency_code:pUnit?.currency_code||countryOf(cc).currency,default_lang:pUnit?.default_lang||'en'});
  formRef.current?.scrollIntoView?.({behavior:'smooth',block:'nearest'});
  nameRef.current?.focus?.();
 };
 const cMeta=countryOf(v.country_code);
 const byCountry=buildCountryUnitTree(unitList);
 const resetAfterAdd=()=>{
  if(adminScoped&&assignedParent){
   setV({name:'',kind:'fellowship',parent:String(assignedParent.id),country_code:assignedParent.country_code||'ZM',currency_code:assignedParent.currency_code||countryOf(assignedParent.country_code||'ZM').currency,default_lang:assignedParent.default_lang||'en',momo:'',is_main:false});
  }else setV(E0);
 };
 return <><Msg m={msg}/><form ref={formRef} className="card" onSubmit={async e=>{e.preventDefault();const r=await act(endpoint,{a:'add',...v});if(r)resetAfterAdd()}}>
  <h3>{adminScoped?t('admin_fellowships_title','Add a fellowship under your assigned Centre'):t('add_unit_title','Add a centre, branch or fellowship')}</h3>
  <input ref={nameRef} placeholder={adminScoped?'Fellowship name, e.g. UNZA':'Name, e.g. Lusaka'} value={v.name} onChange={set('name')} required/>
  {adminScoped?<>
   <div style={{display:'flex',alignItems:'center',gap:'.45rem',flexWrap:'wrap',margin:'.25rem 0'}}>
    <span className="tag physical">{t('fellowship','Fellowship')}</span>
    <span className="muted" style={{fontSize:'.78rem'}}>{t('centres_superadmin_only','Centres can only be created by Super Admin')}</span>
   </div>
   <label className="muted" style={{margin:'.35rem 0 .15rem 0',display:'block'}}>{t('parent_centre_lbl','Parent Centre')}
    <select aria-label={t('parent_centre_lbl','Parent Centre')} value={v.parent} onChange={onParentChange} disabled>
     {assignedParent&&<option value={assignedParent.id}>{assignedParent.label||assignedParent.name}</option>}
    </select>
   </label>
   <div className="grid">
    <label className="muted" style={{margin:0}}>{t('inherited_country_cur','Inherited Country & Currency')}
     <input value={`${cMeta.flag} ${cMeta.name} (${v.currency_code} · ${currencyOf(v.currency_code).symbol})`} disabled aria-label={t('inherited_country_cur','Inherited Country & Currency')}/>
    </label>
    <label className="muted" style={{margin:0}}>{t('default_lang_lbl','Default Branch Language')}
     <LanguageSelect ariaLabel="Default Branch Language" value={v.default_lang} onChange={dl=>setV(x=>({...x,default_lang:dl}))}/>
    </label>
   </div>
  </>:<>
   <select value={v.kind} onChange={set('kind')}><option value="center">{t('centre','Centre')}</option><option value="branch">{t('branch','Branch')}</option><option value="fellowship">{t('fellowship','Fellowship')}</option></select>
   <select value={v.parent} onChange={onParentChange}><option value="">{t('no_parent','Stands on its own (no parent)')}</option><UnitOptions units={unitList}/></select>
   <div className="grid">
    <CountrySelect ariaLabel="Country" value={v.country_code} onChange={onCountryChange}/>
    <select aria-label="Currency" value={v.currency_code} onChange={set('currency_code')} disabled={cMeta.currencies.length<=1}>{cMeta.currencies.map(cur=>{const cm=currencyOf(cur);return <option key={cur} value={cur}>{cm.code} · {cm.symbol} ({cm.name})</option>})}</select>
    <LanguageSelect ariaLabel="Default Branch Language" value={v.default_lang} onChange={dl=>setV(x=>({...x,default_lang:dl}))}/>
   </div>
  </>}
  <InternationalPhoneInput value={v.momo} countryCode={v.country_code} onChange={val=>setV(x=>({...x,momo:val}))} placeholder={`${t('momo_ph','Mobile-money number')} (optional, e.g. ${cMeta.sampleMomo})`} ariaLabel={t('momo_ph','Mobile-money number')}/>
  {!adminScoped&&v.kind==='center'&&<label className="muted" style={{display:'inline-flex',alignItems:'center',gap:'.45rem',margin:'.2rem 0',width:'auto'}}>
   <input type="checkbox" style={{width:'auto',margin:0}} checked={!!v.is_main} onChange={e=>setV(x=>({...x,is_main:e.target.checked}))}/>
   <span>Mark as MAIN Centre</span>
  </label>}
  <p className="muted">It will appear as: <b>{v.name.trim()?preview(v.name,v.kind):'…'}</b> · {cMeta.flag} {v.currency_code} ({currencyOf(v.currency_code).symbol}) · 🌐 {v.default_lang.toUpperCase()}</p>
  <button>{t('add','Add')}</button></form>
  <div className="unit-tree">
   {byCountry.map(({code,country,groups,standalone})=><div key={'uc-'+code} style={{display:'grid',gap:'.75rem'}}>
    <div className="country-hdr"><span>{country.flag} {country.name.toUpperCase()}</span><span className="muted">{code==='ZM'?`${t('headquarters','Headquarters')} · `:''}{country.currency} ({country.symbol}) · {country.dial}</span></div>
    {groups.map(({centre,children})=><div key={'ut-'+centre.id} style={{display:'grid',gap:'.75rem'}}>
     <UnitEdit key={[centre.id,centre.name,centre.kind,centre.parent_id,centre.country_code,centre.currency_code,centre.default_lang,centre.momo_number,centre.is_main].join('|')} u={centre} all={unitList} act={act} onAddChild={prefillUnder} adminScoped={adminScoped} endpoint={endpoint} isAssignedParent={adminScoped&&assignedParent?.id===centre.id}/>
     {children.length>0&&<div className="unit-children">
      {children.map(ch=><UnitEdit key={[ch.id,ch.name,ch.kind,ch.parent_id,ch.country_code,ch.currency_code,ch.default_lang,ch.momo_number].join('|')} u={ch} all={unitList} act={act} isChild adminScoped={adminScoped} endpoint={endpoint}/>)}
     </div>}
    </div>)}
    {standalone.length>0&&<div style={{display:'grid',gap:'.75rem',marginTop:'.35rem'}}>
     {!adminScoped&&<h3 style={{marginBottom:0}}>{t('standalone_units','Standalone / Unassigned Units')}</h3>}
     {standalone.map(u=><UnitEdit key={[u.id,u.name,u.kind,u.parent_id,u.country_code,u.currency_code,u.default_lang,u.momo_number].join('|')} u={u} all={unitList} act={act} onAddChild={adminScoped&&assignedParent?.id===u.id?prefillUnder:undefined} adminScoped={adminScoped} endpoint={endpoint} isAssignedParent={adminScoped&&assignedParent?.id===u.id} isChild={adminScoped&&assignedParent?.id!==u.id}/>)}
    </div>}
   </div>)}
  </div></>;
}

function Privs({d,value,onChange}){return <div><p className="muted">Privileges this admin may use:</p>
 {d.grantable.map(([k,l])=><label key={k} className="muted" style={{display:'flex',gap:'.5rem',textAlign:'left'}}><input type="checkbox" style={{width:'auto'}} checked={value.includes(k)} onChange={e=>onChange(e.target.checked?[...value,k]:value.filter(x=>x!==k))}/> {l}</label>)}
 <p className="muted" style={{marginTop:'.6rem'}}>🔒 Reserved for the Super Admin (can never be given to an admin):</p>
 {d.blocked.map(([k,l])=><label key={k} className="muted" style={{display:'flex',gap:'.5rem',opacity:.55,textAlign:'left'}}><input type="checkbox" style={{width:'auto'}} disabled/> {l}</label>)}</div>}
function AdminCard({a,d,act}){
 const {t}=useI18n();
 const [p,setP]=useState(a.privileges),[pw,setPw]=useState(''),[em,setEm]=useState(a.email||''),[ph,setPh]=useState(a.phone||''),[cc,setCc]=useState(a.country_code||'ZM'),[pl,setPl]=useState(a.preferred_language||'en');
 useEffect(()=>{setEm(a.email||'');setPh(a.phone||'');setCc(a.country_code||'ZM');setPl(a.preferred_language||'en')},[a.email,a.phone,a.country_code,a.preferred_language]);
 return <div className="card"><h3 style={{display:'flex',alignItems:'center',gap:'.4rem',flexWrap:'wrap'}}><span>{a.full_name} <span className="muted">@{a.username}</span></span> <FlagLangBadge countryCode={a.country_code||'ZM'} lang={a.preferred_language||'en'}/></h3><p>{allCountryOf(a.country_code||'ZM').flag} {a.unit} · {a.active?'Active':<span style={{color:'#e57'}}>Disabled</span>}{a.locked&&<> · <span className="badge">LOCKED</span></>}</p>
  <p className="muted" style={{marginTop:0}}>Login code email: {a.email||'church profile fallback'}{a.phone?` · SMS phone: ${a.phone}`:''}</p>
  <Privs d={d} value={p} onChange={setP}/>
  {a.locked&&<button type="button" style={{marginBottom:'.4rem'}} onClick={()=>act('/api/admin/unlock',{ident:'s:'+a.username.toLowerCase()})}>Unlock account</button>}
  <button className="ghost" onClick={()=>act('/api/admin/admin',{a:'privileges',id:a.id,privileges:p})}>Save privileges</button>
  <form onSubmit={async e=>{e.preventDefault();await act('/api/admin/admin',{a:'email',id:a.id,email:em,phone:ph,country_code:cc,preferred_language:pl})}}>
   <input type="email" value={em} onChange={e=>setEm(e.target.value)} placeholder="Email (for login code)"/>
   <InternationalPhoneInput value={ph} countryCode={cc} onCountryChange={setCc} onChange={(val,meta)=>{setPh(val);if(meta?.countryCode)setCc(meta.countryCode)}} placeholder="Phone (for SMS code, optional)"/>
   <div className="grid">
    <CountrySelect value={cc} onChange={setCc}/>
    <LanguageSelect value={pl} onChange={setPl}/>
   </div>
   <button className="ghost">{t('save','Save')} email &amp; phone</button>
  </form>
  <form onSubmit={async e=>{e.preventDefault();const r=await act('/api/admin/admin',{a:'password',id:a.id,password:pw});if(r)setPw('')}}><input value={pw} onChange={e=>setPw(e.target.value)} placeholder="New password (8+)" required/><button className="ghost">Change password</button></form>
  <button className="ghost" onClick={()=>act('/api/admin/admin',{a:'toggle',id:a.id})}>{a.active?'Disable':'Enable'}</button>
  <button className="danger" onClick={()=>window.confirm('Delete this admin?')&&act('/api/admin/admin',{a:'delete',id:a.id})}>Delete</button></div>}
function Admins({unitId=''}){
 const [d,load,err]=useData(uPath('/api/admin/admins',unitId)),[lkData,loadLk]=useData(uPath('/api/admin/locks',unitId)),[msg,setMsg]=useState(''),act=useUAct(setMsg,async()=>{await load();await loadLk()},unitId),
 E0={name:'',username:'',email:'',phone:'',country_code:'ZM',preferred_language:'en',password:'',branch:'',privileges:['attendance','reports']},[v,setV]=useState(E0),set=k=>e=>setV({...v,[k]:e.target.value});
 if(!d)return <Loading err={err}/>;
 const onUnitPick=e=>{
  const bid=e.target.value;
  const u=d.units?.find(x=>String(x.id)===String(bid));
  setV(x=>({...x,branch:bid,country_code:u?.country_code||x.country_code,preferred_language:u?.default_lang||x.preferred_language}));
 };
 return <><Msg m={msg}/>
  {(lkData?.locks||[]).length>0&&<div className="card"><h3>Locked accounts (15-min password lock)</h3>
   <Scroll><table><thead><tr><th>Account</th><th>Type</th><th>Church</th><th/></tr></thead><tbody>
    {lkData.locks.map(l=><tr key={l.ident}><td>{l.label}</td><td>{l.kind}</td><td>{l.unit||'—'}</td>
     <td><button type="button" style={small} onClick={()=>act('/api/admin/unlock',{ident:l.ident})}>Unlock</button></td></tr>)}
   </tbody></table></Scroll></div>}
  <form className="card" onSubmit={async e=>{e.preventDefault();const r=await act('/api/admin/admin',{a:'create',...v});if(r)setV(E0)}}><h3>Create an admin</h3>
   <input placeholder="Full name" value={v.name} onChange={set('name')} required/><input placeholder="Username" value={v.username} onChange={set('username')} required/><input type="email" placeholder="Email (for login code, optional)" value={v.email} onChange={set('email')}/>
   <InternationalPhoneInput value={v.phone} countryCode={v.country_code} onCountryChange={cc=>setV(x=>({...x,country_code:cc}))} onChange={(val,meta)=>setV(x=>({...x,phone:val,country_code:meta?.countryCode||x.country_code}))} placeholder="Phone (for SMS code, optional)"/>
   <input placeholder="Password (8+)" value={v.password} onChange={set('password')} required/>
   <select value={v.branch} onChange={onUnitPick} required><option value="">Which centre, branch or fellowship will they run?</option><UnitOptions units={d.units}/></select>
   <div className="grid">
    <CountrySelect value={v.country_code} onChange={cc=>setV(x=>({...x,country_code:cc}))}/>
    <LanguageSelect value={v.preferred_language} onChange={pl=>setV(x=>({...x,preferred_language:pl}))}/>
   </div>
   <Privs d={d} value={v.privileges} onChange={p=>setV({...v,privileges:p})}/><button>Create admin</button></form>
  <div className="grid">{d.admins.map(a=><AdminCard key={a.id+a.privileges.join()+String(!!a.locked)+(a.email||'')+(a.phone||'')+(a.country_code||'')+(a.preferred_language||'')} a={a} d={d} act={act}/>)}</div></>}

function Leaders({unitId=''}){const {t}=useI18n();const [sp,setSp]=useSearchParams(),q=sp.get('q')||'',[qq,setQq]=useState(q),[br,setBr]=useState(''),[deptFilter,setDeptFilter]=useState('ALL'),[page,setPage]=useState(1),[d,load,err]=useData(uPath('/api/admin/leaders?q='+encodeURIComponent(q),unitId)),[msg,setMsg]=useState(''),act=useUAct(setMsg,load,unitId);useEffect(()=>{setPage(1)},[q,br,deptFilter,unitId]);if(!d)return <Loading err={err}/>;
 const people=d.people||[];
 const unitOpts=[...new Map(people.filter(x=>x.branch_id&&x.bn).map(x=>[String(x.branch_id),{id:String(x.branch_id),name:x.bn}])).values()];
 const deptNames=[...new Set(people.flatMap(p=>Array.isArray(p.department_names)?p.department_names:[]))].sort((a,b)=>a.localeCompare(b));
 const filtered=people.filter(p=>{
  const dNames=Array.isArray(p.department_names)?p.department_names:[];
  const deptOk=deptFilter==='ALL'||(deptFilter==='IN_DEPT'&&dNames.length>0)||(deptFilter==='MERE'&&dNames.length===0)||(deptFilter.startsWith('dept:')&&dNames.includes(deptFilter.slice(5)));
  return deptOk&&(!br||String(p.branch_id)===br);
 });
 const totalPages=Math.max(1,Math.ceil(filtered.length/25));
 const safePage=Math.min(page,totalPages);
 const paged=filtered.slice((safePage-1)*25,safePage*25);
 return <><Msg m={msg}/><p className="muted">{d.canAll?'Super Admin can appoint or remove any Leader church-wide. Authorized Centre/Branch Admins may appoint Leaders strictly within their own Centre or Branch.':'You may appoint or remove Leaders strictly within your assigned Centre / Branch ('+(d.scopeName||'your area')+').'}</p>
  <form className="card" onSubmit={e=>{e.preventDefault();const n=new URLSearchParams(sp);qq?n.set('q',qq):n.delete('q');setSp(n)}}><div className="grid"><input value={qq} onChange={e=>setQq(e.target.value)} placeholder="Search anyone by name or phone"/>
   {unitOpts.length>1&&<select aria-label="Fellowship filter" value={br} onChange={e=>setBr(e.target.value)}><option value="">{t('all_fellowships','All fellowships')}</option>{unitOpts.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select>}
   <select aria-label="Leaders department filter" value={deptFilter} onChange={e=>setDeptFilter(e.target.value)}><option value="ALL">All Members (Dept &amp; General)</option><option value="IN_DEPT">In Departments</option><option value="MERE">General / Mere Members</option>{deptNames.map(dn=><option key={dn} value={`dept:${dn}`}>{dn}</option>)}</select>
  </div><button>Search</button></form>
  <People rows={paged} branch showAppointedBy act={r=>r.kind==='leader'?<button className="ghost" style={small} onClick={()=>window.confirm('Remove Leader status?')&&act('/api/admin/leaders',{id:r.id,make:false})}>Remove Leader</button>:<button style={small} onClick={()=>window.confirm('Make '+r.full_name+' a Leader?')&&act('/api/admin/leaders',{id:r.id,make:true})}>Make Leader</button>}/>
  <Pagination page={safePage} total={filtered.length} pageSize={25} onPage={setPage}/></>;
}

function DeptRosterModal({dept,people=[],targets=[],act,onClose,apiBase='/api/admin'}){
 const {t}=useI18n();
 const emptyTask=()=>({person_id:dept.head_person_id?String(dept.head_person_id):(people[0]?String(people[0].id):''),task_title:'',reporting_time:'08:00'});
 const mkEmpty=()=>({id:null,duty_date:today(),start_time:'09:00',day_label:'',target_type:'custom',target_id:'',lead_person_id:dept.head_person_id?String(dept.head_person_id):(people[0]?String(people[0].id):''),notes:'',tasks:[emptyTask()]});
 const [form,setForm]=useState(mkEmpty);
 const [copyId,setCopyId]=useState(null);
 const [copyData,setCopyData]=useState({target_date:today(),start_time:'09:00',day_label:''});
 const startEditRoster=r=>{
  setForm({
   id:r.id,
   duty_date:r.duty_date||today(),
   start_time:r.start_time||'09:00',
   day_label:r.day_label||'',
   target_type:r.target_type||'custom',
   target_id:r.target_id?String(r.target_id):'',
   lead_person_id:r.lead_person_id?String(r.lead_person_id):'',
   notes:r.notes||'',
   tasks:(r.tasks&&r.tasks.length)?r.tasks.map(tk=>({id:tk.id,person_id:tk.person_id?String(tk.person_id):'',task_title:tk.task_title||'',reporting_time:tk.reporting_time||''})):[emptyTask()]
  });
 };
 const linkTarget=val=>{
  if(!val){setForm(f=>({...f,target_type:'custom',target_id:''}));return}
  const [tp,tid]=val.split(':');
  const hit=targets.find(tg=>tg.target_type===tp&&String(tg.target_id)===String(tid));
  if(hit)setForm(f=>({...f,target_type:tp,target_id:String(tid),duty_date:hit.start_date||f.duty_date,start_time:hit.start_time||f.start_time,day_label:hit.title||f.day_label}));
 };
 const addTaskRow=()=>setForm(f=>({...f,tasks:[...(f.tasks||[]),emptyTask()]}));
 const updTask=(idx,patch)=>setForm(f=>({...f,tasks:f.tasks.map((x,i)=>i===idx?{...x,...patch}:x)}));
 const rmTask=idx=>setForm(f=>({...f,tasks:f.tasks.filter((_,i)=>i!==idx)}));
 const submitRoster=async e=>{
  e.preventDefault();
  const res=await act(`${apiBase}/departments`,{
   a:'roster_save',
   id:form.id,
   department_id:dept.id,
   duty_date:form.duty_date,
   start_time:form.start_time,
   day_label:form.day_label,
   target_type:form.target_type,
   target_id:form.target_id?+form.target_id:null,
   lead_person_id:+form.lead_person_id,
   notes:form.notes,
   tasks:form.tasks
  });
  if(res)setForm(mkEmpty());
 };
 const submitCopy=async(e,r)=>{
  e.preventDefault();
  const res=await act(`${apiBase}/departments`,{
   a:'roster_copy',
   source_id:r.id,
   target_date:copyData.target_date,
   start_time:copyData.start_time,
   day_label:copyData.day_label
  });
  if(res)setCopyId(null);
 };
 const rosters=dept.rosters||[];
 return <Modal title={`${deptDisplayName(dept.name,t)} · ${t('roster_title','Day-by-Day Duty Roster')}`} onClose={onClose}>
  <div style={{display:'grid',gap:'.65rem',marginBottom:'.9rem'}}>
   {!rosters.length?<p className="muted" style={{margin:0}}>{t('roster_no_duties','No day-by-day roster scheduled yet.')}</p>:
   rosters.map(r=><div key={r.id} style={{border:'1px solid var(--line)',borderRadius:10,padding:'.65rem',background:'rgba(11,8,53,0.55)'}}>
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:'.5rem',flexWrap:'wrap'}}>
     <div>
      <b>{r.day_short||formatShortDayDate(r.duty_date)}</b> <span className="muted">({r.duty_date_fmt||formatDateDDMMYYYY(r.duty_date)}) · {r.start_time||'09:00'}</span>
      {r.day_label&&<div style={{fontWeight:600,marginTop:'.15rem'}}>{r.day_label}</div>}
     </div>
     <div style={{display:'flex',gap:'.3rem',flexWrap:'wrap'}}>
      <button type="button" className="ghost" style={small} onClick={()=>startEditRoster(r)}>{t('edit','Edit')}</button>
      <button type="button" className="ghost" style={small} onClick={()=>{setCopyId(r.id);setCopyData({target_date:r.duty_date,start_time:r.start_time||'09:00',day_label:r.day_label||''})}}>{t('roster_copy_btn','Copy Roster to Another Date')}</button>
      <button type="button" className="danger" style={small} onClick={()=>window.confirm('Remove this duty roster day?')&&act(`${apiBase}/departments`,{a:'roster_delete',id:r.id})}>×</button>
     </div>
    </div>
    <p style={{margin:'.4rem 0 .25rem 0'}}>
     <span className="tag digital">{t('roster_lead_badge','IN CHARGE')}</span>{' '}
     <span className="muted">{t('roster_in_charge','In Charge (Duty Lead)')}:</span> <b>{r.lead_name}</b>
     {r.lead_phone&&<span className="mono muted" style={{fontSize:'.8rem'}}> · {r.lead_phone}</span>}
    </p>
    <div style={{display:'grid',gap:'.2rem',paddingLeft:'.5rem',borderLeft:'2px solid rgba(56,189,248,0.4)'}}>
     <span className="muted" style={{fontSize:'.78rem'}}>{t('roster_handling_what','Who is Handling What')}:</span>
     {(r.tasks||[]).map(tk=><div key={tk.id||tk.person_id+tk.task_title} style={{fontSize:'.84rem'}}>
      <b>{tk.full_name}</b> → {tk.task_title}
      {tk.reporting_time&&<span className="curr-tag" style={{marginLeft:'.35rem'}}>{tk.reporting_time}</span>}
     </div>)}
    </div>
    {r.assigned_by&&<div className="muted" style={{fontSize:'.76rem',marginTop:'.3rem'}}>{t('assigned_by_lbl','Assigned by')}: <b>{r.assigned_by}</b></div>}
    {copyId===r.id&&<form onSubmit={e=>submitCopy(e,r)} style={{marginTop:'.55rem',paddingTop:'.5rem',borderTop:'1px solid var(--line)',display:'grid',gap:'.4rem'}}>
     <b style={{fontSize:'.85rem'}}>{t('roster_copy_btn','Copy Roster to Another Date')}</b>
     <div className="grid">
      <input type="date" aria-label="Copy Target Date" value={copyData.target_date} onChange={e=>setCopyData({...copyData,target_date:e.target.value})} required/>
      <input type="time" aria-label="Copy Start Time" value={copyData.start_time} onChange={e=>setCopyData({...copyData,start_time:e.target.value})} required/>
      <input placeholder="Day / Service Label" value={copyData.day_label} onChange={e=>setCopyData({...copyData,day_label:e.target.value})} required/>
     </div>
     <div style={{display:'flex',gap:'.4rem'}}>
      <button style={small}>Confirm Copy</button>
      <button type="button" className="ghost" style={small} onClick={()=>setCopyId(null)}>{t('cancel','Cancel')}</button>
     </div>
    </form>}
   </div>)}
  </div>

  <form onSubmit={submitRoster} style={{border:'1px solid var(--line)',borderRadius:10,padding:'.75rem',background:'rgba(23,18,99,0.5)'}}>
   <h4 style={{margin:'0 0 .5rem 0'}}>{form.id?`${t('edit','Edit')} ${t('roster_title','Day-by-Day Duty Roster')}`:t('roster_add_day','Add / Edit Duty Day')}</h4>
   {targets.length>0&&<label className="muted" style={{margin:'0 0 .4rem 0',display:'block'}}>Link to Event / Program / Service (optional)
    <select value={form.target_id?`${form.target_type}:${form.target_id}`:''} onChange={e=>linkTarget(e.target.value)}>
     <option value="">Custom date / Standalone service</option>
     {targets.map(tg=><option key={`${tg.target_type}:${tg.target_id}`} value={`${tg.target_type}:${tg.target_id}`}>[{String(tg.target_type).toUpperCase()}] {tg.title} ({formatDateDDMMYYYY(tg.start_date)} · {tg.start_time})</option>)}
    </select>
   </label>}
   <div className="grid">
    <label className="muted" style={{margin:0}}>{t('roster_duty_date','Duty Date')}
     <input type="date" aria-label="Duty Date" value={form.duty_date} onChange={e=>setForm({...form,duty_date:e.target.value})} required/>
    </label>
    <label className="muted" style={{margin:0}}>{t('start_time_lbl','Start Time (HH:MM)')}
     <input type="time" aria-label="Duty Start Time" value={form.start_time} onChange={e=>setForm({...form,start_time:e.target.value})} required/>
    </label>
    <label className="muted" style={{margin:0}}>{t('roster_day_label','Day / Service Label')}
     <input placeholder="e.g. Sunday Revival Service" value={form.day_label} onChange={e=>setForm({...form,day_label:e.target.value})} required/>
    </label>
   </div>
   <label className="muted" style={{margin:'.45rem 0',display:'block'}}>{t('roster_in_charge','In Charge (Duty Lead)')}
    <select aria-label="Person in Charge" value={form.lead_person_id} onChange={e=>setForm({...form,lead_person_id:e.target.value})} required>
     <option value="">Choose Person in Charge…</option>
     {people.map(p=><option key={p.id} value={p.id}>{p.full_name} ({p.bn}) {p.phone?`· ${p.phone}`:''}</option>)}
    </select>
   </label>
   <div style={{margin:'.5rem 0'}}>
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:'.35rem',flexWrap:'wrap',gap:'.4rem'}}>
     <b>{t('roster_handling_what','Who is Handling What')}</b>
     <button type="button" className="ghost" style={small} onClick={addTaskRow}>{t('roster_add_task','+ Add Duty Assignment')}</button>
    </div>
    <div style={{display:'grid',gap:'.4rem'}}>
     {(form.tasks||[]).map((tk,idx)=><div key={idx} style={{display:'grid',gridTemplateColumns:'1fr 1.4fr 110px auto',gap:'.35rem',alignItems:'center'}}>
      <select aria-label={`Task Member ${idx+1}`} value={tk.person_id} onChange={e=>updTask(idx,{person_id:e.target.value})} required>
       <option value="">Member…</option>
       {people.map(p=><option key={p.id} value={p.id}>{p.full_name}</option>)}
      </select>
      <input aria-label={`Specific Duty ${idx+1}`} placeholder={t('roster_task_lbl','Specific Duty / Role')} value={tk.task_title} onChange={e=>updTask(idx,{task_title:e.target.value})} required/>
      <input type="time" aria-label={`Arrival Time ${idx+1}`} title={t('roster_reporting_time','Arrival Time')} value={tk.reporting_time||''} onChange={e=>updTask(idx,{reporting_time:e.target.value})}/>
      {form.tasks.length>1?<button type="button" className="danger" style={small} onClick={()=>rmTask(idx)}>×</button>:<span/>}
     </div>)}
    </div>
   </div>
   <div style={{display:'flex',gap:'.45rem',flexWrap:'wrap',marginTop:'.55rem'}}>
    <button style={{width:'auto'}}>{form.id?t('save_changes','Save changes'):t('save','Save')}</button>
    {form.id&&<button type="button" className="ghost" style={{width:'auto'}} onClick={()=>setForm(mkEmpty())}>{t('cancel','Cancel')}</button>}
   </div>
  </form>
 </Modal>;
}

function Departments({unitId='',apiBase='/api/admin',singleUnit=false}){
 const {t}=useI18n();
 const [d,load,err]=useData(uPath(`${apiBase}/departments`,unitId)),[msg,setMsg]=useState(''),[preview,setPreview]=useState(null);
 const [memberPreview,setMemberPreview]=useState(false);
 const [rosterQ,setRosterQ]=useState(''),[rosterPage,setRosterPage]=useState(1),[editId,setEditId]=useState(null),[rosterDeptId,setRosterDeptId]=useState(null);
 const D0={name:'',branch:'',head_person_id:'',assistant_person_id:'',member_ids:[],standard_duties:'',sms_status:'active'};
 const [v,setV]=useState(D0);
 const [dutyForm,setDutyForm]=useState({department_id:'',targetKey:'',custom_duties:'',sms_enabled:true});
 const act=useUAct(setMsg,load,unitId);
 useEffect(()=>{setRosterPage(1)},[rosterQ,unitId]);
 if(!d)return <Loading err={err}/>;
 const people=d.people||[];
 const peopleMap=new Map(people.map(p=>[p.id,p]));
 const ql=rosterQ.trim().toLowerCase();
 const filteredRoster=people.filter(p=>!ql||p.full_name.toLowerCase().includes(ql)||(p.email||'').toLowerCase().includes(ql)||(p.bn||'').toLowerCase().includes(ql)||phoneMatches(p.phone,rosterQ));
 const rosterPages=Math.max(1,Math.ceil(filteredRoster.length/25));
 const safeRosterPage=Math.min(rosterPage,rosterPages);
 const pagedRoster=filteredRoster.slice((safeRosterPage-1)*25,safeRosterPage*25);
 const selectedPhones=[...new Set([...(v.member_ids||[]),...(v.head_person_id?[+v.head_person_id]:[]),...(v.assistant_person_id?[+v.assistant_person_id]:[])])].filter(id=>peopleMap.get(id)?.phone).length;
 const effBranch=v.branch||(singleUnit&&d.units?.length===1?String(d.units[0].id):'');
 const toggleMember=pid=>{
  const has=(v.member_ids||[]).includes(pid);
  setV(x=>({...x,member_ids:has?x.member_ids.filter(i=>i!==pid):[...(x.member_ids||[]),pid]}));
 };
 const startEdit=dept=>{
  setEditId(dept.id);
  setV({name:dept.name||'',branch:dept.branch_id==null?'':String(dept.branch_id),head_person_id:dept.head_person_id?String(dept.head_person_id):'',assistant_person_id:dept.assistant_person_id?String(dept.assistant_person_id):'',member_ids:dept.member_ids||[],standard_duties:dept.standard_duties||'',sms_status:dept.sms_status==='paused'?'paused':'active'});
 };
 const submitDept=async e=>{
  e.preventDefault();
  const payload=editId?{a:'edit',id:editId,...v,branch:effBranch}:{a:'add',...v,branch:effBranch};
  const r=await act(`${apiBase}/departments`,payload);
  if(r){setV(D0);setEditId(null)}
 };
 const submitAssign=async e=>{
  e.preventDefault();
  const [tType,tIdStr]=String(dutyForm.targetKey||'').split(':');
  const r=await act(`${apiBase}/departments`,{a:'assign_duty',department_id:dutyForm.department_id,target_type:tType,target_id:+tIdStr,custom_duties:dutyForm.custom_duties,sms_enabled:dutyForm.sms_enabled});
  if(r)setDutyForm({department_id:'',targetKey:'',custom_duties:'',sms_enabled:true});
 };
 const depts=d.departments||[],schedules=d.schedules||[],dispatches=d.dispatches||[];
 const activeDepts=depts.filter(x=>x.sms_status!=='paused').length;
 const globalUnits=d.units||[];
 const byCountry=buildCountryUnitTree(globalUnits);
 const churchWideDepts=depts.filter(x=>x.branch_id==null);
 const activeRosterDept=rosterDeptId?depts.find(x=>x.id===rosterDeptId):null;
 const renderDeptCard=dept=>{
  const nr=dept.next_roster;
  return <div key={dept.id} className="card" style={{margin:0}}>
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:'.5rem',flexWrap:'wrap'}}>
    <div>
     <h3 style={{margin:'0 0 .25rem 0'}}>{deptDisplayName(dept.name,t)}</h3>
     <div style={{display:'flex',gap:'.4rem',alignItems:'center',flexWrap:'wrap'}}>
      <span className="curr-tag">{dept.branch_label||'Church-Wide'}</span>
      <span className={'tag '+(dept.sms_status==='paused'?'leader':'digital')}>{dept.sms_status==='paused'?t('dept_paused','Paused'):t('dept_active','Active')}</span>
     </div>
    </div>
    <div style={{display:'flex',gap:'.3rem',flexWrap:'wrap'}}>
     <button type="button" className="ghost" style={small} onClick={()=>setRosterDeptId(dept.id)}>{t('roster_manage','Manage Day-by-Day Roster')}</button>
     <button type="button" className="ghost" style={small} onClick={()=>startEdit(dept)}>{t('edit','Edit')}</button>
     <button type="button" className="ghost" style={small} onClick={()=>act(`${apiBase}/departments`,{a:'toggle_status',id:dept.id})}>{dept.sms_status==='paused'?'Activate SMS':'Pause SMS'}</button>
     <button type="button" className="danger" style={small} onClick={()=>window.confirm(`Delete ${dept.name}?`)&&act(`${apiBase}/departments`,{a:'delete',id:dept.id})}>×</button>
    </div>
   </div>
   <div className="dept-tree">
    <div className="dept-tier">
     <span>👑 <span className="muted">{t('dept_head','Department Head')}:</span> <span className="tag head">{t('dept_head_badge','HEAD')}</span> <b>{dept.head_name||'Unassigned'}</b></span>
     {dept.head_phone&&<span style={{display:'inline-flex',alignItems:'center',gap:'.3rem'}}><DialBadge phone={dept.head_phone} countryCode={dept.head_country_code}/> <span className="mono" style={{fontSize:'.82rem'}}>{formatPhoneDisplay(dept.head_phone,dept.head_country_code)}</span></span>}
    </div>
    <div className="dept-tier dept-tier-sub">
     <span>↳ 🛡️ <span className="muted">{t('dept_assistant','Assistant Department Head')}:</span> <span className="tag assistant">{t('dept_assistant_badge','ASSISTANT')}</span> <b>{dept.assistant_name||'Unassigned'}</b></span>
     {dept.assistant_phone&&<span style={{display:'inline-flex',alignItems:'center',gap:'.3rem'}}><DialBadge phone={dept.assistant_phone} countryCode={dept.assistant_country_code}/> <span className="mono" style={{fontSize:'.82rem'}}>{formatPhoneDisplay(dept.assistant_phone,dept.assistant_country_code)}</span></span>}
    </div>
    <div className="dept-tier dept-tier-sub">
     <span>↳ 👥 <span className="muted">{t('dept_team','Department Team')}:</span> <b>{dept.member_count||0}</b> member(s) in roster · <b>{dept.active_phone_count||0}</b> active SMS number(s){dept.member_count>(dept.active_phone_count||0)?` · ${dept.member_count-(dept.active_phone_count||0)} email fallback`:''}</span>
    </div>
   </div>
   <p className="muted" style={{margin:'0 0 .45rem 0'}}>{dept.standard_duties||'No standard duties set.'}</p>
   <div style={{border:'1px solid rgba(56,189,248,0.28)',borderRadius:8,padding:'.55rem .65rem',background:'rgba(11,8,53,0.55)'}}>
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.4rem',flexWrap:'wrap',marginBottom:'.25rem'}}>
     <b style={{fontSize:'.82rem'}}>{t('roster_next_duty','Today / Next Scheduled Duty')}</b>
     {(dept.rosters||[]).length>0&&<span className="curr-tag">{dept.rosters.length} day(s)</span>}
    </div>
    {!nr?<p className="muted" style={{margin:0,fontSize:'.8rem'}}>{t('roster_no_duties','No day-by-day roster scheduled yet.')}</p>:<>
     <div className="muted" style={{fontSize:'.78rem',marginBottom:'.25rem'}}>
      <b>{nr.day_short||formatShortDayDate(nr.duty_date)}</b> ({nr.duty_date_fmt||formatDateDDMMYYYY(nr.duty_date)}) · {nr.start_time||'09:00'}{nr.day_label?` · ${nr.day_label}`:''}
     </div>
     <div style={{fontSize:'.82rem',marginBottom:'.3rem'}}>
      <span className="tag digital">{t('roster_lead_badge','IN CHARGE')}</span>{' '}
      <span className="muted">{t('roster_in_charge','In Charge (Duty Lead)')}:</span> <b>{nr.lead_name}</b>
      {nr.lead_phone&&<span className="mono muted" style={{fontSize:'.76rem'}}> · {formatPhoneDisplay(nr.lead_phone)}</span>}
     </div>
     <div style={{display:'grid',gap:'.18rem',paddingLeft:'.45rem',borderLeft:'2px solid rgba(56,189,248,0.35)'}}>
      {(nr.tasks||[]).map(tk=><div key={tk.id||tk.person_id+tk.task_title} style={{fontSize:'.78rem'}}>
       <b>{tk.full_name}</b> → {tk.task_title}{tk.reporting_time?<span className="muted"> ({tk.reporting_time})</span>:null}
      </div>)}
     </div>
     {nr.assigned_by&&<div className="muted" style={{fontSize:'.75rem',marginTop:'.25rem'}}>{t('assigned_by_lbl','Assigned by')}: <b>{nr.assigned_by}</b></div>}
    </>}
   </div>
  </div>;
 };

 if(memberPreview){
  return <><DelegationBanner d={d}/><MyDepartmentsView previewData={{departments:depts,schedules,today:today(),me:{name:d.canAll?'Super Admin Preview':'Branch Admin Preview',branch:depts[0]?.branch_label||'',person_id:null}}} onClosePreview={()=>setMemberPreview(false)}/></>;
 }

 return <><DelegationBanner d={d}/><Msg m={msg}/><DispatchPreviewBanner preview={preview} onClose={()=>setPreview(null)}/>
  {activeRosterDept&&<DeptRosterModal dept={activeRosterDept} people={people} targets={d.targets||[]} act={act} onClose={()=>setRosterDeptId(null)} apiBase={apiBase}/>}
  <div style={{display:'flex',justifyContent:'flex-end',marginBottom:'.55rem'}}>
   <button type="button" className="ghost" style={{width:'auto',margin:0}} onClick={()=>setMemberPreview(true)}>👁️ {t('preview_member_view','Preview Member View')}</button>
  </div>
  <Stats items={[
   [t('dept_title','Church Departments'),depts.length],
   ['SMS Active',activeDepts],
   ['Scheduled Duties',schedules.filter(s=>s.statusCode!=='completed').length],
   ['SMS Dispatches',dispatches.length]
  ]}/>
  <form className="card" onSubmit={submitDept}>
   <h3>{editId?`${t('dept_edit','Edit department')} #${editId}`:t('dept_add','Add department')}</h3>
   <div className="grid">
    <input placeholder="Department Name, e.g. Protocol & Ushering" value={v.name} onChange={e=>setV({...v,name:e.target.value})} required/>
    <select aria-label="Assigned Unit" value={effBranch} onChange={e=>setV({...v,branch:e.target.value})} required={!d.canAll}>
     <option value="">{d.canAll?t('dept_church_wide','Church-Wide (All Units)'):'Choose church unit…'}</option>
     <UnitOptions units={globalUnits}/>
    </select>
   </div>
   <div className="grid">
    <select aria-label="Department Head" value={v.head_person_id} onChange={e=>setV({...v,head_person_id:e.target.value})}>
     <option value="">Department Head / Coordinator (optional)</option>
     {people.map(p=><option key={p.id} value={p.id}>{p.full_name} ({p.bn}) {p.phone?`· ${formatPhoneDisplay(p.phone,p.country_code)}`:(p.email?`· ${p.email}`:'')}</option>)}
    </select>
    <select aria-label="Assistant Department Head" value={v.assistant_person_id} onChange={e=>setV({...v,assistant_person_id:e.target.value})}>
     <option value="">Assistant Department Head (optional)</option>
     {people.map(p=><option key={p.id} value={p.id}>{p.full_name} ({p.bn}) {p.phone?`· ${formatPhoneDisplay(p.phone,p.country_code)}`:(p.email?`· ${p.email}`:'')}</option>)}
    </select>
    <select aria-label="SMS Reminder Status" value={v.sms_status} onChange={e=>setV({...v,sms_status:e.target.value})}>
     <option value="active">{t('dept_sms_status','SMS Reminder Status')}: {t('dept_active','Active')}</option>
     <option value="paused">{t('dept_sms_status','SMS Reminder Status')}: {t('dept_paused','Paused')}</option>
    </select>
   </div>
   <input placeholder="Standard / Default Duties (e.g. Sound check, microphones, livestream setup)" value={v.standard_duties} onChange={e=>setV({...v,standard_duties:e.target.value})}/>
   <div style={{border:'1px solid var(--line)',borderRadius:10,padding:'.65rem',margin:'.5rem 0',background:'rgba(11,8,53,0.45)'}}>
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.5rem',flexWrap:'wrap',marginBottom:'.4rem'}}>
     <b>{t('dept_members','Department Members')}</b>
     <span className="muted" style={{fontSize:'.82rem'}}>{(v.member_ids||[]).length} selected · {selectedPhones} active SMS number(s)</span>
    </div>
    <input placeholder="Search members to add to department…" value={rosterQ} onChange={e=>setRosterQ(e.target.value)}/>
    <div style={{maxHeight:210,overflowY:'auto',display:'grid',gap:'.3rem',marginTop:'.35rem'}}>
     {pagedRoster.map(p=><label key={p.id} style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:'.5rem',margin:0,padding:'.25rem .4rem',borderRadius:6,background:'rgba(255,255,255,0.03)',cursor:'pointer',flexWrap:'wrap'}}>
      <span style={{display:'inline-flex',alignItems:'center',gap:'.45rem'}}>
       <input type="checkbox" style={{width:'auto',margin:0}} checked={(v.member_ids||[]).includes(p.id)} onChange={()=>toggleMember(p.id)}/>
       <span>{p.full_name}</span>
       <FlagLangBadge countryCode={p.country_code||'ZM'} lang={p.preferred_language||'en'}/>
       <span className="muted" style={{fontSize:'.78rem'}}>· {p.bn}</span>
      </span>
      <span style={{fontSize:'.8rem'}}>{p.phone?<><DialBadge phone={p.phone} countryCode={p.country_code}/> <span className="mono">{formatPhoneDisplay(p.phone,p.country_code)}</span></>:<span className="muted">Email fallback ({p.email||'church office'})</span>}</span>
     </label>)}
    </div>
    <Pagination page={safeRosterPage} total={filteredRoster.length} pageSize={25} onPage={setRosterPage}/>
   </div>
   <div style={{display:'flex',gap:'.5rem',flexWrap:'wrap'}}>
    <button style={{width:'auto'}}>{editId?t('save_changes','Save changes'):t('dept_add','Add department')}</button>
    {editId&&<button type="button" className="ghost" style={{width:'auto'}} onClick={()=>{setEditId(null);setV(D0)}}>{t('cancel','Cancel')}</button>}
   </div>
  </form>

  {churchWideDepts.length>0&&<div style={{marginBottom:'1rem'}}>
   <h3>{t('dept_church_wide','Church-Wide (All Units)')}</h3>
   <div className="grid">{churchWideDepts.map(renderDeptCard)}</div>
  </div>}
  {byCountry.map(({code,country,groups,standalone})=>{
   const countryHasAny=groups.some(g=>depts.some(dp=>dp.branch_id===g.centre.id||g.children.some(ch=>ch.id===dp.branch_id)))||standalone.some(u=>depts.some(dp=>dp.branch_id===u.id));
   if(!countryHasAny)return null;
   return <div key={'dc-'+code} style={{display:'grid',gap:'.75rem',marginBottom:'1rem'}}>
    {byCountry.length>1&&<div className="country-hdr"><span>{country.flag} {country.name.toUpperCase()}</span></div>}
    {groups.map(({centre,children})=>{
     const orderIds=[centre.id,...children.map(c=>c.id)];
     const grpDepts=orderIds.flatMap(uid=>depts.filter(dp=>dp.branch_id===uid));
     if(!grpDepts.length)return null;
     return <div key={'dg-'+centre.id} className="card centre-section">
      <div style={{display:'flex',alignItems:'center',gap:'.45rem',marginBottom:'.6rem',flexWrap:'wrap'}}>
       <b>{centre.label||centre.name}</b> <UnitBadge kind={centre.kind||'center'} isMain={centre.is_main} countryCode={centre.country_code}/>
      </div>
      <div className="grid">{grpDepts.map(renderDeptCard)}</div>
     </div>;
    })}
    {(()=>{
     const stDepts=standalone.flatMap(u=>depts.filter(dp=>dp.branch_id===u.id));
     return stDepts.length>0?<div className="grid">{stDepts.map(renderDeptCard)}</div>:null;
    })()}
   </div>;
  })}

  {(d.targets||[]).length>0&&depts.length>0&&<form className="card" onSubmit={submitAssign}>
   <h3>Assign Department Duty to Event / Program / Service</h3>
   <div className="grid">
    <select value={dutyForm.department_id} onChange={e=>{const id=e.target.value;const dp=depts.find(x=>String(x.id)===id);setDutyForm(f=>({...f,department_id:id,custom_duties:dp?.standard_duties||''}))}} required>
     <option value="">Choose department…</option>
     {depts.map(dp=><option key={dp.id} value={dp.id}>{dp.name} ({dp.branch_label})</option>)}
    </select>
    <select value={dutyForm.targetKey} onChange={e=>setDutyForm({...dutyForm,targetKey:e.target.value})} required>
     <option value="">Choose event, program or service…</option>
     {(d.targets||[]).map(tg=><option key={`${tg.target_type}:${tg.target_id}`} value={`${tg.target_type}:${tg.target_id}`}>[{String(tg.target_type).toUpperCase()}] {tg.title} ({formatDateDDMMYYYY(tg.start_date)} · {tg.start_time})</option>)}
    </select>
   </div>
   <input placeholder="Specific duties for this assignment…" value={dutyForm.custom_duties} onChange={e=>setDutyForm({...dutyForm,custom_duties:e.target.value})}/>
   <label className="muted" style={{display:'inline-flex',alignItems:'center',gap:'.45rem',margin:'.35rem 0'}}>
    <input type="checkbox" style={{width:'auto',margin:0}} checked={dutyForm.sms_enabled} onChange={e=>setDutyForm({...dutyForm,sms_enabled:e.target.checked})}/>
    <span>{t('duty_enable_sms','Enable Automated SMS Reminders')} (Every 2 days + 30 mins prior)</span>
   </label>
   <div><button style={{width:'auto'}}>Save duty assignment</button></div>
  </form>}

  <DutySchedulePanel schedules={schedules} dispatches={dispatches} act={act} onPreview={setPreview} apiBase={apiBase}/>
 </>;
}

function Assets({unitId=''}){
 const {t}=useI18n();
 const [d,load,err]=useData(uPath('/api/admin/assets',unitId)),[msg,setMsg]=useState(''),act=useUAct(setMsg,load,unitId);
 const E0={branch:'',asset_tag:'',name:'',category:ASSET_CATEGORIES[0],quantity:'1',value:'',condition:'Good',acquired_on:'',custodian_department_id:'',custodian_person_id:'',photo_url:'',notes:''};
 const [v,setV]=useState(E0),set=k=>e=>setV({...v,[k]:e.target.value});
 const [transferM,setTransferM]=useState(null);
 const [maintM,setMaintM]=useState(null);
 const [condM,setCondM]=useState(null);
 const [detailM,setDetailM]=useState(null);
 if(!d)return <Loading err={err}/>;
 const selUnit=d.units?.find(u=>String(u.id)===String(v.branch));
 const selSym=currencyOf(selUnit?.currency_code||'ZMW').symbol;
 const units=d.units||[],depts=d.departments||[],people=d.people||[],rows=d.rows||[];
 const byCountry=buildCountryUnitTree(units);
 const multiCountry=byCountry.length>1;
 const rowByUnit=new Map();
 for(const r of rows){const arr=rowByUnit.get(r.branch_id)||[];arr.push(r);rowByUnit.set(r.branch_id,arr)}
 const needsRepairCount=rows.filter(r=>r.condition==='Needs Repair'||r.condition==='Needs repair'||r.condition==='Out of Service').length;
 const condTag=c=>(c==='Excellent'||c==='Good'||c==='New')?'digital':(c==='Out of Service'||c==='Poor')?'physical':'leader';
 const pickFile=async e=>{
  const file=e.target.files?.[0];if(!file)return;
  try{const url=await readAttachment(file);setV(x=>({...x,photo_url:url||''}))}
  catch(x){setMsg('Error: '+x.message)}
 };
 const renderAssetRow=(r,indent=false)=><tr key={r.id}>
  <td className="mono" style={{fontSize:'.78rem'}}>{r.asset_tag||('#'+r.id)}</td>
  <td style={indent?{paddingLeft:'1.4rem'}:undefined}>{indent&&<span className="muted">↳ </span>}<b>{r.name}</b>{r.category&&<div className="muted" style={{fontSize:'.76rem'}}>{r.category}</div>}</td>
  <td>{r.bn}</td>
  <td>{r.custodian_department_name||'—'}{r.custodian_person_name&&<div className="muted" style={{fontSize:'.76rem'}}>{r.custodian_person_name}</div>}</td>
  <td className="r">{r.quantity}</td>
  <td className="r">{r.value==null?'—':money(r.value,r.currency_code||'ZMW')}</td>
  <td><span className={'tag '+condTag(r.condition)}>{r.condition}</span></td>
  <td>{r.acquired_on||'—'}{r.photo_url&&<div><button type="button" className="ghost" style={{padding:'.15rem .4rem',fontSize:'.72rem',width:'auto'}} onClick={()=>setDetailM(r)}>Photo / Log ({r.maintenance_logs?.length||0})</button></div>}</td>
  <td style={{display:'flex',gap:'.3rem',flexWrap:'wrap'}}>
   <button type="button" className="ghost" style={small} onClick={()=>setTransferM({id:r.id,name:r.name,to_branch:String(r.branch_id),custodian_department_id:String(r.custodian_department_id||''),custodian_person_id:String(r.custodian_person_id||'')})}>{t('asset_transfer_btn','Transfer Branch')}</button>
   <button type="button" className="ghost" style={small} onClick={()=>setMaintM({id:r.id,name:r.name,currency_code:r.currency_code||'ZMW',maintenance_date:today(),description:'',cost:'',create_expense:true})}>{t('asset_maint_btn','Log Maintenance / Repair')}</button>
   <button type="button" className="ghost" style={small} onClick={()=>setCondM({id:r.id,name:r.name,condition:ASSET_CONDITIONS.includes(r.condition)?r.condition:'Good'})}>{t('asset_cond_btn','Update Condition')}</button>
   {!r.photo_url&&(r.maintenance_logs?.length||0)>0&&<button type="button" className="ghost" style={small} onClick={()=>setDetailM(r)}>Logs ({r.maintenance_logs.length})</button>}
   <button type="button" className="danger" style={small} onClick={()=>window.confirm('Remove this asset?')&&act('/api/admin/assets',{a:'delete',id:r.id})}>×</button>
  </td>
 </tr>;

 return <><Msg m={msg}/>
  {transferM&&<Modal title={`${t('asset_transfer','Transfer Branch')}: ${transferM.name}`} onClose={()=>setTransferM(null)}>
   <form onSubmit={async e=>{e.preventDefault();const r=await act('/api/admin/assets',{a:'transfer',...transferM});if(r)setTransferM(null)}}>
    <label className="muted">Target Church Unit
     <select aria-label="Target Church Unit" value={transferM.to_branch} onChange={e=>setTransferM({...transferM,to_branch:e.target.value})} required><UnitOptions units={units}/></select>
    </label>
    <label className="muted">Custodian Department (optional)
     <select value={transferM.custodian_department_id} onChange={e=>setTransferM({...transferM,custodian_department_id:e.target.value})}><option value="">Unchanged / None</option>{depts.map(dp=><option key={dp.id} value={dp.id}>{dp.name} ({dp.bn})</option>)}</select>
    </label>
    <label className="muted">Custodian Person (optional)
     <select value={transferM.custodian_person_id} onChange={e=>setTransferM({...transferM,custodian_person_id:e.target.value})}><option value="">Unchanged / None</option>{people.map(p=><option key={p.id} value={p.id}>{p.full_name} ({p.bn})</option>)}</select>
    </label>
    <div style={{display:'flex',gap:'.5rem'}}><button style={{width:'auto'}}>Confirm Transfer</button><button type="button" className="ghost" style={{width:'auto'}} onClick={()=>setTransferM(null)}>{t('cancel','Cancel')}</button></div>
   </form>
  </Modal>}
  {condM&&<Modal title={`${t('asset_condition','Update Condition')}: ${condM.name}`} onClose={()=>setCondM(null)}>
   <form onSubmit={async e=>{e.preventDefault();const r=await act('/api/admin/assets',{a:'condition',id:condM.id,condition:condM.condition});if(r)setCondM(null)}}>
    <select aria-label="Updated Condition" value={condM.condition} onChange={e=>setCondM({...condM,condition:e.target.value})}>{ASSET_CONDITIONS.map(c=><option key={c} value={c}>{c}</option>)}</select>
    <div style={{display:'flex',gap:'.5rem'}}><button style={{width:'auto'}}>{t('save','Save')}</button><button type="button" className="ghost" style={{width:'auto'}} onClick={()=>setCondM(null)}>{t('cancel','Cancel')}</button></div>
   </form>
  </Modal>}
  {maintM&&<Modal title={`${t('asset_maintenance','Log Maintenance / Repair')}: ${maintM.name}`} onClose={()=>setMaintM(null)}>
   <form onSubmit={async e=>{e.preventDefault();const r=await act('/api/admin/assets',{a:'maintenance',...maintM});if(r)setMaintM(null)}}>
    <div className="grid">
     <label className="muted">Maintenance Date<input type="date" value={maintM.maintenance_date} onChange={e=>setMaintM({...maintM,maintenance_date:e.target.value})} required/></label>
     <label className="muted">Repair Cost ({currencyOf(maintM.currency_code).symbol})<input type="number" step="0.01" min="0" placeholder="0.00" value={maintM.cost} onChange={e=>setMaintM({...maintM,cost:e.target.value})}/></label>
    </div>
    <textarea rows={2} placeholder="Maintenance or repair details…" value={maintM.description} onChange={e=>setMaintM({...maintM,description:e.target.value})} required/>
    <label className="muted" style={{display:'inline-flex',alignItems:'center',gap:'.45rem',margin:'.35rem 0'}}>
     <input type="checkbox" style={{width:'auto',margin:0}} checked={!!maintM.create_expense} onChange={e=>setMaintM({...maintM,create_expense:e.target.checked})}/>
     <span>Also post a pending Equipment Expense to branch ledger</span>
    </label>
    <div style={{display:'flex',gap:'.5rem'}}><button style={{width:'auto'}}>Save Maintenance Log</button><button type="button" className="ghost" style={{width:'auto'}} onClick={()=>setMaintM(null)}>{t('cancel','Cancel')}</button></div>
   </form>
  </Modal>}
  {detailM&&<Modal title={`${detailM.asset_tag||('#'+detailM.id)} · ${detailM.name}`} onClose={()=>setDetailM(null)}>
   {detailM.photo_url&&<div style={{marginBottom:'.75rem'}}>
    {detailM.photo_url.startsWith('data:application/pdf')
     ?<a className="tag digital" href={detailM.photo_url} download={`${detailM.asset_tag||'asset'}-invoice.pdf`}>Download Attached PDF Invoice</a>
     :<img src={detailM.photo_url} alt={detailM.name} style={{maxWidth:'100%',maxHeight:260,borderRadius:8,border:'1px solid var(--line)'}}/>}
   </div>}
   <h4>Maintenance History ({detailM.maintenance_logs?.length||0})</h4>
   {!(detailM.maintenance_logs?.length)?<p className="muted">No maintenance records logged yet.</p>:<Scroll><table><thead><tr><th>Date</th><th>Details</th><th className="r">Cost</th><th>By</th></tr></thead><tbody>
    {detailM.maintenance_logs.map(m=><tr key={m.id}><td>{m.maintenance_date}</td><td>{m.description}</td><td className="r">{money(m.cost,detailM.currency_code||'ZMW')}</td><td className="muted">{m.logged_by}</td></tr>)}
   </tbody></table></Scroll>}
  </Modal>}

  <form className="card" onSubmit={async e=>{e.preventDefault();const r=await act('/api/admin/assets',{a:'add',...v});if(r)setV(E0)}}><h3>{t('asset_add_title','Add Church Asset')}</h3>
   <div className="grid">
    <input placeholder="Asset Tag (e.g. KHI-AST-004, optional)" value={v.asset_tag} onChange={set('asset_tag')}/>
    <input placeholder="Item name, e.g. Sound desk" value={v.name} onChange={set('name')} required/>
    <select aria-label="Asset Category" value={v.category} onChange={set('category')}>{(d.categories||ASSET_CATEGORIES).map(c=><option key={c} value={c}>{c}</option>)}</select>
    <select value={v.branch} onChange={set('branch')} required><option value="">Which church holds it?</option><UnitOptions units={units}/></select>
   </div>
   <div className="grid">
    <input type="number" min="1" placeholder="Quantity" value={v.quantity} onChange={set('quantity')} required/>
    <input type="number" min="0" step="0.01" placeholder={`Value of each (${selSym})`} value={v.value} onChange={set('value')}/>
    <select aria-label="Asset Condition" value={v.condition} onChange={set('condition')}>{(d.conditions||ASSET_CONDITIONS).map(c=><option key={c} value={c}>{c}</option>)}</select>
    <input type="date" aria-label="Date acquired" value={v.acquired_on} onChange={set('acquired_on')}/>
   </div>
   <div className="grid">
    <select aria-label="Custodian Department" value={v.custodian_department_id} onChange={set('custodian_department_id')}><option value="">Custodian Department (optional)</option>{depts.map(dp=><option key={dp.id} value={dp.id}>{dp.name} ({dp.bn})</option>)}</select>
    <select aria-label="Custodian Leader" value={v.custodian_person_id} onChange={set('custodian_person_id')}><option value="">Custodian Leader / Person (optional)</option>{people.map(p=><option key={p.id} value={p.id}>{p.full_name} ({p.bn})</option>)}</select>
    <label className="muted" style={{margin:0}}>Photo / Invoice (Image or PDF)<input type="file" accept="image/*,application/pdf" onChange={pickFile}/></label>
    <input placeholder="Notes (optional)" value={v.notes} onChange={set('notes')}/>
   </div>
   {v.photo_url&&<p className="ok" style={{margin:'.25rem 0'}}>Attachment ready ({v.photo_url.startsWith('data:application/pdf')?'PDF Invoice':'Photo'}).</p>}
   <button style={{width:'auto'}}>Add asset</button>
  </form>
  <Stats items={[['Items',rows.reduce((a,r)=>a+r.quantity,0)],['Total Valuation',money(d.totalValuation??rows.reduce((a,r)=>a+(r.value||0)*r.quantity,0))],['Needs Attention',needsRepairCount]]}/>
  <Scroll><table><thead><tr><th>Tag</th><th>Item / Category</th><th>{t('church','Church')}</th><th>Custodian</th><th className="r">Qty</th><th className="r">Value each</th><th>Condition</th><th>Acquired / Files</th><th/></tr></thead><tbody>
   {!rows.length?<tr><td colSpan={9} className="muted">No assets registered yet.</td></tr>:byCountry.map(({code,country:cMeta,groups,standalone})=>[
    multiCountry&&<tr key={'ac-'+code} className="country-row"><td colSpan={9}>{cMeta.flag} {cMeta.name.toUpperCase()}</td></tr>,
    ...groups.flatMap(({centre,children})=>[
     ...(rowByUnit.get(centre.id)||[]).map(r=>renderAssetRow(r,false)),
     ...children.flatMap(ch=>(rowByUnit.get(ch.id)||[]).map(r=>renderAssetRow(r,true)))
    ]),
    ...standalone.flatMap(u=>(rowByUnit.get(u.id)||[]).map(r=>renderAssetRow(r,false)))
   ])}
  </tbody></table></Scroll>
 </>;
}

function ProfileForm({p,act}){
 const {t}=useI18n();
 const [v,setV]=useState(p),set=k=>e=>setV({...v,[k]:e.target.value});
 return <form className="card" onSubmit={e=>{e.preventDefault();act('/api/admin/profile',{profile:v})}}><h3>{t('church_profile','Church profile')}</h3><label className="muted">Vision</label><input value={v.vision} onChange={set('vision')}/><label className="muted">Mission</label><input value={v.mission} onChange={set('mission')}/>
  <label className="muted">Year founded</label><input value={v.founded} onChange={set('founded')}/><label className="muted">Contact email</label><input value={v.email} onChange={set('email')}/><button>Save profile</button></form>;
}

function IntlSettingsForm({intl,act,onChange}){
 const {t,setEnabledLanguages}=useI18n();
 const [v,setV]=useState(()=>({...DEFAULT_INTL,...(intl||{}),ratesToZmw:{...DEFAULT_INTL.ratesToZmw,...(intl?.ratesToZmw||{})}}));
 const [countryQ,setCountryQ]=useState('');
 const toggleArr=(key,code,lockedVal)=>{
  if(code===lockedVal)return;
  const cur=v[key]||[];
  const next=cur.includes(code)?cur.filter(x=>x!==code):[...cur,code];
  setV({...v,[key]:next});
 };
 const save=async e=>{
  e.preventDefault();
  const r=await act('/api/admin/profile',{intl:v});
  if(r){
   if(r.intl?.enabledLanguages)setEnabledLanguages(r.intl.enabledLanguages);
   onChange?.();
  }
 };
 const cq=countryQ.trim().toLowerCase();
 const countryOpts=cq?ALL_COUNTRIES.filter(c=>`${c.name} ${c.code} ${c.dial}`.toLowerCase().includes(cq)):[...COUNTRIES,...ALL_COUNTRIES.filter(c=>(v.enabledCountries||[]).includes(c.code)&&!COUNTRIES.some(x=>x.code===c.code))];
 return <form className="card" onSubmit={save}>
  <h3>{t('intl_settings','International & Localization Settings')}</h3>
  <div className="grid">
   <label className="muted">{t('hq_country','Global HQ Country')}
    <CountrySelect ariaLabel="Global HQ Country" value={v.hqCountry} onChange={hq=>setV({...v,hqCountry:hq,enabledCountries:[...new Set([hq,...(v.enabledCountries||[])])]})}/>
   </label>
   <label className="muted">{t('primary_cons_cur','Primary Consolidation Currency')}
    <select value={v.consolidationCurrency} onChange={e=>setV({...v,consolidationCurrency:e.target.value})}>
     <option value="ZMW">ZMW (K · Zambian Kwacha)</option>
     <option value="USD">USD ($ · US Dollar)</option>
    </select>
   </label>
   <label className="muted">{t('default_sys_lang','Default System Language')}
    <LanguageSelect ariaLabel="Default System Language" value={v.defaultLang} onChange={dl=>setV({...v,defaultLang:dl})}/>
   </label>
  </div>
  <p className="muted" style={{marginBottom:'.3rem'}}>{t('enabled_langs','Enabled Member Languages')} ({LANGUAGES.length})</p>
  <div style={{display:'flex',gap:'.8rem',flexWrap:'wrap',marginBottom:'.75rem'}}>
   {LANGUAGES.map(l=><label key={l.code} className="muted" style={{display:'inline-flex',alignItems:'center',gap:'.35rem',width:'auto'}}>
    <input type="checkbox" style={{width:'auto'}} checked={l.code==='en'||(v.enabledLanguages||[]).includes(l.code)} disabled={l.code==='en'} onChange={()=>toggleArr('enabledLanguages',l.code,'en')}/>
    <span>{l.name} ({l.native})</span>
   </label>)}
  </div>
  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.5rem',flexWrap:'wrap',marginBottom:'.3rem'}}>
   <p className="muted" style={{margin:0}}>{t('active_countries','Active Countries')} ({(v.enabledCountries||[]).length} / {ALL_COUNTRIES.length})</p>
   <input type="search" style={{width:'min(280px,100%)',margin:0,padding:'.38rem .55rem',fontSize:'.82rem'}} placeholder={t('country_dial_search','Search country or code (+260, France...)')} value={countryQ} onChange={e=>setCountryQ(e.target.value)}/>
  </div>
  <div style={{display:'flex',gap:'.8rem',flexWrap:'wrap',marginBottom:'.75rem',maxHeight:170,overflowY:'auto',padding:'.25rem 0'}}>
   {countryOpts.map(c=><label key={c.code} className="muted" style={{display:'inline-flex',alignItems:'center',gap:'.35rem',width:'auto'}}>
    <input type="checkbox" style={{width:'auto'}} checked={c.code===v.hqCountry||(v.enabledCountries||[]).includes(c.code)} disabled={c.code===v.hqCountry} onChange={()=>toggleArr('enabledCountries',c.code,v.hqCountry)}/>
    <span>{c.flag} {c.name} <small>({c.dial})</small></span>
   </label>)}
  </div>
  <p className="muted" style={{marginBottom:'.3rem'}}>{t('exchange_rates','Exchange Rates to ZMW (1 unit = X ZMW)')}</p>
  <div className="grid">
   {Object.values(CURRENCIES).filter(c=>c.code!=='ZMW').map(c=><label key={c.code} className="muted">
    1 {c.code} ({c.symbol}) = ZMW
    <input type="number" step="0.0001" min="0.0001" aria-label={`Rate ${c.code} to ZMW`} value={v.ratesToZmw?.[c.code]??1} onChange={e=>setV({...v,ratesToZmw:{...(v.ratesToZmw||{}),[c.code]:e.target.value}})} required/>
   </label>)}
  </div>
  <button>{t('save_intl','Save international settings')}</button>
 </form>;
}

export function BackupsPanel({endpoint='/api/admin/backups'}){
 const {t}=useI18n();
 const [d,load,err]=useData(endpoint),[msg,setMsg]=useState(''),act=useAct(setMsg,load);
 const [freq,setFreq]=useState('Daily at 02:00 CAT'),[retDays,setRetDays]=useState('30'),[label,setLabel]=useState('');
 const [restoreM,setRestoreM]=useState(null),[confirmChk,setConfirmChk]=useState(false);
 useEffect(()=>{if(d?.config){setFreq(d.config.frequency||'Daily at 02:00 CAT');setRetDays(String(d.config.retention_days||30))}},[d?.config]);
 if(err)return <div className="card"><p className="muted">{err}</p></div>;
 if(!d)return <Loading err={err}/>;
 const downloadSnap=async id=>{
  try{
   const r=await api(endpoint,{a:'download',id});
   const blob=new Blob([JSON.stringify(r.archive,null,2)],{type:'application/json'});
   const url=URL.createObjectURL(blob);
   const a=document.createElement('a');
   a.href=url;a.download=r.filename||`khi-backup-${today()}.json`;
   document.body.appendChild(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),1000);
   setMsg(`Downloaded ${a.download}.`);
  }catch(x){setMsg('Error: '+x.message)}
 };
 const uploadArchive=e=>{
  const file=e.target.files?.[0];if(!file)return;
  const r=new FileReader();
  r.onload=()=>{setConfirmChk(false);setRestoreM({archive:String(r.result||''),label:file.name})};
  r.readAsText(file);
 };
 return <div className="card">
  <h3>{t('backups_title','Automated Cloud Backups & Snapshots')}</h3>
  <Msg m={msg}/>
  {restoreM&&<Modal title={t('backup_restore','Restore from Snapshot')} onClose={()=>setRestoreM(null)}>
   <p className="err">Warning: Restoring from <b>{restoreM.label}</b> replaces active offerings, members, units, departments, assets, and settings with the selected snapshot.</p>
   <label className="muted" style={{display:'inline-flex',alignItems:'center',gap:'.45rem',margin:'.4rem 0'}}>
    <input type="checkbox" style={{width:'auto',margin:0}} checked={confirmChk} onChange={e=>setConfirmChk(e.target.checked)}/>
    <span>I confirm I want to overwrite live data with this snapshot</span>
   </label>
   <div style={{display:'flex',gap:'.5rem',marginTop:'.5rem'}}>
    <button type="button" className="danger" disabled={!confirmChk} style={{width:'auto'}} onClick={async()=>{const r=await act(endpoint,{a:'restore',id:restoreM.id,archive:restoreM.archive,confirm:true});if(r)setRestoreM(null)}}>Confirm Restore</button>
    <button type="button" className="ghost" style={{width:'auto'}} onClick={()=>setRestoreM(null)}>{t('cancel','Cancel')}</button>
   </div>
  </Modal>}
  <form onSubmit={e=>{e.preventDefault();act(endpoint,{a:'schedule',frequency:freq,retention_days:retDays})}} style={{display:'flex',gap:'.5rem',alignItems:'center',flexWrap:'wrap',marginBottom:'.7rem'}}>
   <select aria-label="Backup frequency" style={{width:'auto',margin:0}} value={freq} onChange={e=>setFreq(e.target.value)}>
    <option value="Daily at 02:00 CAT">Daily at 02:00 CAT</option>
    <option value="Every 12 Hours">Every 12 Hours</option>
    <option value="Weekly on Sunday 23:00">Weekly on Sunday 23:00</option>
   </select>
   <input type="number" min="1" max="3650" aria-label="Retention days" style={{width:96,margin:0}} value={retDays} onChange={e=>setRetDays(e.target.value)}/>
   <span className="muted">days retention</span>
   <button className="ghost" style={{width:'auto',margin:0}}>{t('save','Save')} Schedule</button>
  </form>
  <div style={{display:'flex',gap:'.5rem',alignItems:'center',flexWrap:'wrap',marginBottom:'.75rem'}}>
   <input placeholder="Snapshot label (optional)" style={{width:'min(240px,100%)',margin:0}} value={label} onChange={e=>setLabel(e.target.value)}/>
   <button type="button" style={{width:'auto',margin:0}} onClick={async()=>{const r=await act(endpoint,{a:'snapshot',label});if(r)setLabel('')}}>{t('run_snapshot_btn','Run Manual Snapshot Now')}</button>
   <button type="button" className="ghost" style={{width:'auto',margin:0}} onClick={()=>downloadSnap()}>{t('download_archive_btn','Download Encrypted Archive (.json)')}</button>
   <label className="ghost" style={{display:'inline-flex',alignItems:'center',gap:'.35rem',padding:'.45rem .7rem',border:'1px solid var(--line)',borderRadius:8,cursor:'pointer',fontSize:'.85rem',margin:0}}>
    Restore JSON File<input type="file" accept="application/json,.json" style={{display:'none'}} onChange={uploadArchive}/>
   </label>
  </div>
  <Scroll><table><thead><tr><th>Label</th><th>Type</th><th>SHA-256</th><th>Records</th><th>Created</th><th/></tr></thead><tbody>
   {!(d.snapshots||[]).length?<tr><td colSpan={6} className="muted">No backup snapshots created yet.</td></tr>:(d.snapshots||[]).map(s=><tr key={s.id}>
    <td><b>{s.label}</b></td><td><span className="tag digital">{s.kind}</span></td>
    <td className="mono" style={{fontSize:'.76rem'}} title={s.sha256_hash}>{String(s.sha256_hash||'').slice(0,12)}…</td>
    <td className="muted" style={{fontSize:'.8rem'}}>{s.record_counts?.offerings||0} off · {s.record_counts?.members||0} mem · {s.record_counts?.assets||0} ast</td>
    <td>{when(s.created_at)}</td>
    <td style={{display:'flex',gap:'.35rem',flexWrap:'wrap'}}>
     <button type="button" className="ghost" style={small} onClick={()=>downloadSnap(s.id)}>Download</button>
     <button type="button" className="danger" style={small} onClick={()=>{setConfirmChk(false);setRestoreM({id:s.id,label:s.label})}}>{t('restore_snapshot_btn','Restore from Snapshot')}</button>
    </td>
   </tr>)}
  </tbody></table></Scroll>
 </div>;
}

function SmsDispatchMonitorPanel({unitId=''}){
 const {t}=useI18n();
 const [d,load,err]=useData(uPath('/api/admin/sms-dispatches',unitId));
 if(err)return null;
 if(!d)return <Loading err={err}/>;
 return <div className="card">
  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.5rem',flexWrap:'wrap',marginBottom:'.55rem'}}>
   <h3 style={{margin:0}}>{t('sms_sender_title','Custom "KHI" Branded SMS Sender ID & Dispatch Monitor')}</h3>
   <div style={{display:'flex',gap:'.35rem',alignItems:'center'}}>
    <span className="badge">{t('sms_sender_id_label','Sender ID')}: {d.senderId}</span>
    <button type="button" className="ghost" style={small} onClick={load}>Refresh</button>
   </div>
  </div>
  <div style={{display:'flex',gap:'.4rem',flexWrap:'wrap',marginBottom:'.7rem'}}>
   {(d.countryRegistry||[]).map(c=><span key={c.country} className={'tag '+(c.status.includes('Pending')?'leader':'digital')} title={c.carrier}>{c.flag} {c.country}: {c.senderId} ({c.status})</span>)}
  </div>
  <Scroll><table><thead><tr><th>{t('hdr_time','Time')}</th><th>{t('sms_sender_id_label','Sender ID')}</th><th>Channel</th><th>Lang</th><th>Recipient</th><th>{t('hdr_status','Status')}</th><th>Cost</th><th>Message</th></tr></thead><tbody>
   {!(d.rows||[]).length?<tr><td colSpan={8} className="muted">No dispatches logged yet.</td></tr>:d.rows.map(r=><tr key={r.id}>
    <td>{when(r.created_at)}</td>
    <td><span className="badge">{r.sender_id||d.senderId}</span></td>
    <td><span className="tag">{r.channel||'sms'}</span></td>
    <td><span className="curr-tag">{String(r.lang||'en').toUpperCase()}</span></td>
    <td className="mono">{formatPhoneDisplay(r.to_phone)}</td>
    <td><span className={'tag '+(r.ok?'digital':'physical')}>{r.status}</span></td>
    <td>{r.cost||'—'}</td>
    <td>{r.message}</td>
   </tr>)}
  </tbody></table></Scroll>
 </div>;
}

function Profile({onChange,unitId=''}){
 const [d,load,err]=useData(uPath('/api/admin/profile',unitId)),[lkData,loadLk]=useData(uPath('/api/admin/locks',unitId)),[msg,setMsg]=useState(''),[thr,setThr]=useState('500'),[dispatchTime,setDispatchTime]=useState('09:00'),act=useUAct(setMsg,async()=>{await load();await loadLk()},unitId);
 useEffect(()=>{
  if(d&&d.threshold!=null)setThr(String(d.threshold));
  if(d?.deptSmsSettings?.dispatchTime)setDispatchTime(String(d.deptSmsSettings.dispatchTime));
 },[d]);
 if(!d)return <Loading err={err}/>;
 const deptSmsOn=d.deptSmsSettings?.enabled!==false;
 const assetsModuleActive=!!d.modules?.assets||!!d.systemFeatures?.assets||!!d.assetsUnlocked;
 return <><Msg m={msg}/><ProfileForm key={JSON.stringify(d.profile)} p={d.profile} act={act}/>
  <form className="card" onSubmit={e=>{e.preventDefault();act('/api/admin/profile',{threshold:thr})}}><h3>Two-step approval threshold</h3>
   <label className="muted">Void or edit amount requiring a second approver (ZMW)</label>
   <input type="number" step="0.01" min="0" value={thr} onChange={e=>setThr(e.target.value)} required/>
   <button>Save threshold</button></form>
  <div className="card"><h3>Features</h3>
   {assetsModuleActive&&<><label className="muted" style={{display:'flex',gap:'.6rem',textAlign:'left'}}><input type="checkbox" style={{width:'auto'}} checked={!!d.features.assets} onChange={async e=>{await act('/api/admin/profile',{feature:'assets',on:e.target.checked});onChange?.()}}/> Church assets register — {d.features.assets?'ON':'OFF'}</label>
   <p className="muted">When off, the Assets tab disappears for everyone.</p></>}
   {d.systemFeatures&&<div style={{marginTop:assetsModuleActive?'.9rem':0,borderTop:assetsModuleActive?'1px solid var(--line)':'none',paddingTop:assetsModuleActive?'.8rem':0}}>
    <b style={{display:'block',marginBottom:'.45rem'}}>System feature switches</b>
    <div style={{display:'grid',gap:'.45rem'}}>
     <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.5rem',flexWrap:'wrap'}}>
      <label style={{display:'inline-flex',alignItems:'center',gap:'.5rem',margin:0,cursor:'pointer'}}>
       <input type="checkbox" aria-label="Department Duty SMS Reminders" style={{width:'auto',margin:0}} checked={deptSmsOn} onChange={e=>act('/api/admin/profile',{deptSms:{enabled:e.target.checked,dispatchTime}})}/>
       <span>Department Duty SMS Reminders (Every 2 Days + 30m Prior)</span>
      </label>
      <span className={'tag '+(deptSmsOn?'digital':'pending')}>{deptSmsOn?'ON':'OFF'}</span>
     </div>
     <form onSubmit={e=>{e.preventDefault();act('/api/admin/profile',{deptSms:{enabled:deptSmsOn,dispatchTime}})}} style={{display:'flex',alignItems:'center',gap:'.5rem',flexWrap:'wrap',paddingLeft:'1.4rem'}}>
      <label className="muted" style={{margin:0}}>Standard Daily Dispatch Time</label>
      <input type="time" aria-label="Standard Daily Dispatch Time" value={dispatchTime} onChange={e=>setDispatchTime(e.target.value)} style={{width:'auto',margin:0}} required/>
      <button className="ghost" style={small}>Save dispatch time</button>
     </form>
     {[['SMS OTP & Alerts',d.systemFeatures.sms],['Online Giving',d.systemFeatures.mobile_money],['Self-Service Member Check-In',d.systemFeatures.self_checkin],['Asset Management',assetsModuleActive],['Automated Cloud Backups',!!d.systemFeatures.backups],['Branded "KHI" SMS Sender ID',!!d.systemFeatures.sms_sender_id]].map(([lbl,on])=><div key={lbl} style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><span>{lbl}</span><span className={'tag '+(on?'digital':'pending')}>{on?'ON':'OFF'}</span></div>)}
    </div>
    <p className="muted" style={{marginBottom:0}}>Global platform switches are governed by Developer configuration; Department Duty SMS cadence is controlled directly above.</p>
   </div>}
  </div>
  {(d.modules?.backups||d.systemFeatures?.backups)&&<BackupsPanel endpoint={uPath('/api/admin/backups',unitId)}/>}
  {(d.modules?.sms_sender_id||d.systemFeatures?.sms_sender_id)&&<SmsDispatchMonitorPanel unitId={unitId}/>}
  <IntlSettingsForm key={JSON.stringify(d.intl||DEFAULT_INTL)} intl={d.intl||DEFAULT_INTL} act={act} onChange={onChange}/>
  <div className="card"><h3>Locked accounts</h3>
   {!(lkData?.locks||[]).length?<p className="muted">No accounts are currently locked.</p>:<Scroll><table><thead><tr><th>Account</th><th>Type</th><th>Church</th><th/></tr></thead><tbody>
    {lkData.locks.map(l=><tr key={l.ident}><td>{l.label}</td><td>{l.kind}</td><td>{l.unit||'—'}</td><td><button type="button" style={small} onClick={()=>act('/api/admin/unlock',{ident:l.ident})}>Unlock</button></td></tr>)}
   </tbody></table></Scroll>}</div></>;
}

const EMPTY_ANN={title:'',body:'',expires_at:'',branch:'',send_sms:false};
function Announcements({unitId='',apiBase='/api/admin',singleUnit=false}){
 const [d,load,err]=useData(uPath(`${apiBase}/announcements`,unitId)),[msg,setMsg]=useState(''),act=useUAct(setMsg,load,unitId);
 const [v,setV]=useState(EMPTY_ANN),[editId,setEditId]=useState(null),set=k=>e=>setV({...v,[k]:e.target.type==='checkbox'?e.target.checked:e.target.value});
 if(!d)return <Loading err={err}/>;
 const effBranch=v.branch||(singleUnit&&d.units?.length===1?String(d.units[0].id):'');
 const save=async e=>{e.preventDefault();
  const payload=editId?{a:'edit',id:editId,...v,branch:effBranch}:{a:'add',...v,branch:effBranch};
  const r=await act(`${apiBase}/announcements`,payload);
  if(r){setV(EMPTY_ANN);setEditId(null)}};
 return <><DelegationBanner d={d}/><Msg m={msg}/>
  <form className="card" onSubmit={save}>
   <h3>{editId?`Edit announcement #${editId}`:'Post announcement'}</h3>
   <input placeholder="Announcement title" value={v.title} onChange={set('title')} required/>
   <textarea rows={3} placeholder="Announcement details…" value={v.body} onChange={set('body')} required/>
   <div className="grid">
    <select value={effBranch} onChange={set('branch')} required={!d.canAll}><option value="">{d.canAll?'All branches':'Choose branch…'}</option><UnitOptions units={d.units}/></select>
    <label className="muted">Expiry date (optional)<input type="date" value={v.expires_at} onChange={set('expires_at')}/></label>
   </div>
   {d.smsEnabled&&<label className="muted" style={{display:'flex',gap:'.5rem',alignItems:'center',margin:'.4rem 0'}}><input type="checkbox" style={{width:'auto'}} checked={!!v.send_sms} onChange={set('send_sms')}/> Also send by SMS</label>}
   <div style={{display:'flex',gap:'.5rem',flexWrap:'wrap'}}>
    <button style={{width:'auto'}}>{editId?'Save announcement':'Post announcement'}</button>
    {editId&&<button type="button" className="ghost" style={{width:'auto'}} onClick={()=>{setEditId(null);setV(EMPTY_ANN)}}>Cancel</button>}
   </div>
  </form>
  <Scroll><table><thead><tr><th>Title</th><th>Audience</th><th>Expires</th><th>Status</th><th/></tr></thead><tbody>
   {!d.announcements.length?<tr><td colSpan={5} className="muted">No announcements yet.</td></tr>:d.announcements.map(a=><tr key={a.id}>
    <td><b>{a.title}</b><div className="muted">{a.body}</div></td>
    <td>{a.branch_label}</td>
    <td>{a.expires_at||'No expiry'}</td>
    <td><span className={'tag '+(a.active?'digital':'leader')}>{a.active?'Active':'Expired'}</span></td>
    <td style={{display:'flex',gap:'.3rem',flexWrap:'wrap'}}>
     <button type="button" className="ghost" style={small} onClick={()=>{setEditId(a.id);setV({title:a.title,body:a.body,expires_at:a.expires_at||'',branch:a.branch_id==null?'':String(a.branch_id),send_sms:false})}}>Edit</button>
     <button type="button" className="danger" style={small} onClick={()=>window.confirm('Delete this announcement?')&&act(`${apiBase}/announcements`,{a:'delete',id:a.id})}>Delete</button>
    </td>
   </tr>)}
  </tbody></table></Scroll>
 </>;
}

function Budgets({unitId=''}){
 const curYear=today().slice(0,4);
 const [yr,setYr]=useState(curYear);
 const [d,load,err]=useData(uPath('/api/admin/budgets?year='+encodeURIComponent(yr),unitId)),[msg,setMsg]=useState(''),act=useUAct(setMsg,load,unitId);
 const B0={branch:'',budget_year:curYear,category:'Utilities',amount:''},[v,setV]=useState(B0),set=k=>e=>setV({...v,[k]:e.target.value});
 if(!d)return <Loading err={err}/>;
 const selUnit=d.units?.find(u=>String(u.id)===String(v.branch));
 const selSym=currencyOf(selUnit?.currency_code||'ZMW').symbol;
 return <><Msg m={msg}/>
  <form className="card" onSubmit={async e=>{e.preventDefault();const r=await act('/api/admin/budgets',{a:'save',...v});if(r){setYr(String(v.budget_year));setV({...B0,budget_year:String(v.budget_year)})}}}>
   <h3>Set yearly branch budget</h3>
   <div className="grid">
    <select value={v.branch} onChange={set('branch')} required><option value="">Choose branch…</option><UnitOptions units={d.units}/></select>
    <input type="number" min="2000" max="2100" placeholder="Budget year" value={v.budget_year} onChange={set('budget_year')} required/>
    <select value={v.category} onChange={set('category')}>{(d.categories||EXP_CATS).map(c=><option key={c} value={c}>{c}</option>)}</select>
    <input type="number" step="0.01" min="0" placeholder={`Yearly budget (${selSym})`} value={v.amount} onChange={set('amount')} required/>
   </div>
   <button style={{width:'auto'}}>Save budget</button>
  </form>
  <div className="card">
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:'.6rem',marginBottom:'.6rem'}}>
    <h3 style={{margin:0}}>Budgets vs actual ({d.year})</h3>
    <label className="muted" style={{display:'inline-flex',alignItems:'center',gap:'.4rem'}}>Year
     <input type="number" min="2000" max="2100" value={yr} onChange={e=>setYr(e.target.value)} style={{width:100}}/>
    </label>
   </div>
   <Scroll><table><thead><tr><th>Branch</th><th>Category</th><th className="r">Budget</th><th className="r">Actual spent</th><th className="r">Remaining</th><th className="r">% used</th><th>Status</th><th/></tr></thead><tbody>
    {!d.rows.length?<tr><td colSpan={8} className="muted">No budgets set for {d.year}.</td></tr>:d.rows.map(r=>{const cur=r.currency_code||r.Currency||'ZMW';return <tr key={r.id}>
     <td>{r.Branch} <span className="curr-tag">{cur}</span></td><td>{r.Category}</td><td className="r">{money(r.Budget,cur)}</td><td className="r">{money(r.Actual,cur)}</td><td className="r">{money(r.Remaining,cur)}</td>
     <td className="r"><b>{r.Pct_Used}%</b></td>
     <td>{r.warning?(r.Pct_Used>100?<span className="tag danger">Over</span>:<span className="badge" style={{background:'#c62828',color:'#fff'}}>⚠ &gt;90% used</span>):<span className="tag digital">OK</span>}</td>
     <td><button type="button" className="danger" style={small} onClick={()=>window.confirm('Remove this budget?')&&act('/api/admin/budgets',{a:'delete',id:r.id})}>×</button></td>
    </tr>})}
   </tbody></table></Scroll>
  </div>
 </>;
}

function Engagements({unitId='',apiBase='/api/admin',singleUnit=false}){
 const {t,lang}=useI18n();
 const [d,load,err]=useData(uPath(`${apiBase}/engagements`,unitId)),[msg,setMsg]=useState(''),act=useUAct(setMsg,load,unitId);
 const E0={groom_person_id:'',groom_name:'',bride_person_id:'',bride_name:'',branch:'',announcement_date:today(),banns_days:21,send_sms:false,notice_text:''};
 const [v,setV]=useState(E0);
 const [pvId,setPvId]=useState(''),[pvMsg,setPvMsg]=useState(''),[pvConf,setPvConf]=useState(false);
 if(!d)return <Loading err={err}/>;
 const people=d.people||[],units=d.units||[],engagements=d.engagements||[],inbox=d.inbox||[];
 const activeEngs=engagements.filter(e=>e.status==='active');
 const selPreview=activeEngs.find(e=>String(e.id)===String(pvId))||activeEngs[0]||null;
 const effBranch=v.branch||(singleUnit&&units.length===1?String(units[0].id):'');
 const selUnit=units.find(u=>String(u.id)===String(effBranch));
 const noticeLang=selUnit?.default_lang||lang||'en';
 const branchName=selUnit?(selUnit.label||selUnit.name):'Kingdom Heralds International';
 const gPick=people.find(p=>String(p.id)===String(v.groom_person_id));
 const bPick=people.find(p=>String(p.id)===String(v.bride_person_id));
 const autoNotice=formatEngagementNotice({lang:noticeLang,groomName:v.groom_name.trim()||(gPick?`Br. ${gPick.full_name}`:'Br. Groom'),brideName:v.bride_name.trim()||(bPick?`Sr. ${bPick.full_name}`:'Sr. Bride'),branchName,bannsDays:v.banns_days});
 const previewText=v.notice_text.trim()||autoNotice;
 const publish=async e=>{
  e.preventDefault();
  const r=await act(`${apiBase}/engagements`,{a:'add',...v,branch:effBranch});
  if(r)setV(E0);
 };
 const submitPreview=async e=>{
  e.preventDefault();
  if(!selPreview)return;
  const r=await act(`${apiBase}/engagements`,{a:'preview_submit',engagement_id:selPreview.id,message:pvMsg,is_confidential:pvConf});
  if(r){setPvMsg('');setPvConf(false)}
 };
 const fbTag=st=>st==='resolved'?'digital':st==='reviewing'?'leader':'physical';
 const fbLabel=st=>st==='resolved'?'Resolved':st==='reviewing'?'Under Pastoral Review':'New';
 return <><DelegationBanner d={d}/><Msg m={msg}/>
  {d.enableEngagementBanns===false&&<div className="card" style={{borderLeft:'4px solid #D97706'}}>
   <b>Engagement Banns &amp; Member Objection Box is currently switched OFF</b>
   <p className="muted" style={{margin:'.25rem 0 0 0'}}>Members cannot view notices or submit feedback while the module is OFF in Developer Console, but leadership retains full access to records below.</p>
  </div>}
  <form className="card" onSubmit={publish}>
   <h3>{t('eng_announce_title','Announce Member Engagement')}</h3>
   <div className="grid">
    <div>
     <select aria-label="Pick Groom from directory" value={v.groom_person_id} onChange={e=>{const pid=e.target.value;const p=people.find(x=>String(x.id)===pid);setV(x=>({...x,groom_person_id:pid,groom_name:p?`Br. ${p.full_name}`:x.groom_name}))}}>
      <option value="">Pick Groom from directory (optional)…</option>
      {people.map(p=><option key={p.id} value={p.id}>{p.full_name} ({p.bn})</option>)}
     </select>
     <input aria-label="Groom Name" placeholder="Groom full name (e.g. Br. David Mulenga)" value={v.groom_name} onChange={e=>setV({...v,groom_name:e.target.value})} required/>
    </div>
    <div>
     <select aria-label="Pick Bride from directory" value={v.bride_person_id} onChange={e=>{const pid=e.target.value;const p=people.find(x=>String(x.id)===pid);setV(x=>({...x,bride_person_id:pid,bride_name:p?`Sr. ${p.full_name}`:x.bride_name}))}}>
      <option value="">Pick Bride from directory (optional)…</option>
      {people.map(p=><option key={p.id} value={p.id}>{p.full_name} ({p.bn})</option>)}
     </select>
     <input aria-label="Bride Name" placeholder="Bride full name (e.g. Sr. Esther Kunda)" value={v.bride_name} onChange={e=>setV({...v,bride_name:e.target.value})} required/>
    </div>
   </div>
   <div className="grid">
    <select aria-label="Home Centre or Branch" value={effBranch} onChange={e=>setV({...v,branch:e.target.value})} required={!d.canAll}>
     <option value="">{d.canAll?'Church-Wide (All Units)':'Choose Home Centre / Branch…'}</option>
     <UnitOptions units={units}/>
    </select>
    <label className="muted" style={{margin:0}}>Announcement Date
     <input type="date" aria-label="Announcement Date" value={v.announcement_date} onChange={e=>setV({...v,announcement_date:e.target.value})} required/>
    </label>
    <label className="muted" style={{margin:0}}>{t('eng_banns_window','Banns Objection Window')} (days)
     <input type="number" min="1" max="180" aria-label="Banns Objection Window" value={v.banns_days} onChange={e=>setV({...v,banns_days:e.target.value})} required/>
    </label>
   </div>
   <textarea rows={2} aria-label="Custom pastoral notice" placeholder="Custom pastoral notice (optional — leave blank to use localized banns text)" value={v.notice_text} onChange={e=>setV({...v,notice_text:e.target.value})}/>
   <div className="card engagement-notice" style={{margin:'.45rem 0',padding:'.75rem'}}>
    <div className="muted" style={{fontSize:'.78rem',marginBottom:'.2rem'}}>Live Localized Pastoral Notice Preview ({noticeLang.toUpperCase()})</div>
    <div>{previewText}</div>
   </div>
   {d.smsEnabled&&<label className="muted" style={{display:'inline-flex',alignItems:'center',gap:'.45rem',margin:'.3rem 0',width:'auto'}}>
    <input type="checkbox" style={{width:'auto',margin:0}} checked={!!v.send_sms} onChange={e=>setV({...v,send_sms:e.target.checked})}/>
    <span>Also notify members via SMS</span>
   </label>}
   <div><button style={{width:'auto'}}>{t('eng_publish_btn','Publish Engagement Notice & Notify Members')}</button></div>
  </form>

  <div className="card">
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.5rem',flexWrap:'wrap',marginBottom:'.55rem'}}>
    <h3 style={{margin:0}}>{t('eng_inbox_title','Confidential Leadership Inbox')}</h3>
    <span className="badge">{d.unreadCount||0} New</span>
   </div>
   {!inbox.length?<p className="muted" style={{margin:0}}>No confidential member submissions yet.</p>:
   <Scroll><table><thead><tr><th>{t('hdr_status','Status')}</th><th>Couple</th><th>{t('church','Church')}</th><th>Sender</th><th>{t('hdr_time','Time')}</th><th>Message</th><th/></tr></thead><tbody>
    {inbox.map(f=><tr key={f.id}>
     <td><span className={'tag '+fbTag(f.status)}>{fbLabel(f.status)}</span>{f.reviewed_by&&<div className="muted" style={{fontSize:'.74rem'}}>by {f.reviewed_by}</div>}</td>
     <td><b>{f.couple}</b></td>
     <td>{f.branch_label}</td>
     <td>{f.display_sender}</td>
     <td>{when(f.created_at)}</td>
     <td style={{maxWidth:320}}>{f.message}</td>
     <td style={{display:'flex',gap:'.3rem',flexWrap:'wrap'}}>
      <button type="button" className="ghost" style={small} disabled={f.status==='new'} onClick={()=>act(`${apiBase}/engagements`,{a:'feedback_status',id:f.id,status:'new'})}>New</button>
      <button type="button" className="ghost" style={small} disabled={f.status==='reviewing'} onClick={()=>act(`${apiBase}/engagements`,{a:'feedback_status',id:f.id,status:'reviewing'})}>Under Pastoral Review</button>
      <button type="button" style={small} disabled={f.status==='resolved'} onClick={()=>act(`${apiBase}/engagements`,{a:'feedback_status',id:f.id,status:'resolved'})}>Resolved</button>
     </td>
    </tr>)}
   </tbody></table></Scroll>}
  </div>

  <div className="card">
   <h3>Published Engagement Notices ({engagements.length})</h3>
   {!engagements.length?<p className="muted" style={{margin:0}}>No engagement banns published yet.</p>:
   <Scroll><table><thead><tr><th>{t('hdr_date','Date')}</th><th>Couple</th><th>{t('church','Church')}</th><th>{t('eng_banns_window','Banns Objection Window')}</th><th>{t('hdr_status','Status')}</th><th/></tr></thead><tbody>
    {engagements.map(e=><tr key={e.id}>
     <td>{formatDateDDMMYYYY(e.announcement_date)}</td>
     <td><b>{e.groom_name} &amp; {e.bride_name}</b><div className="muted" style={{fontSize:'.78rem',maxWidth:340}}>{e.notice_text}</div></td>
     <td>{e.branch_label}</td>
     <td>{e.banns_days||21} days</td>
     <td><span className={'tag '+(e.status==='active'?'digital':'leader')}>{e.status==='active'?'Active':'Archived'}</span></td>
     <td><button type="button" className="ghost" style={small} onClick={()=>act(`${apiBase}/engagements`,{a:'archive',id:e.id,status:e.status==='active'?'archived':'active'})}>{e.status==='active'?'Archive':'Restore'}</button></td>
    </tr>)}
   </tbody></table></Scroll>}
  </div>

  <div className="card engagement-notice">
   <h3>{t('eng_preview_title','Preview Member View & Confidential Objection Box')}</h3>
   {!selPreview?<p className="muted" style={{margin:0}}>No active engagement notice to preview.</p>:<>
    {activeEngs.length>1&&<select aria-label="Preview Engagement Notice" value={selPreview.id} onChange={e=>setPvId(e.target.value)}>{activeEngs.map(e=><option key={e.id} value={e.id}>{e.groom_name} &amp; {e.bride_name} ({e.branch_label})</option>)}</select>}
    <div style={{margin:'.4rem 0'}}>
     <b>💍 {selPreview.groom_name} &amp; {selPreview.bride_name}</b> <span className="tag digital">{selPreview.branch_label}</span> <span className="curr-tag">{selPreview.banns_days||21}d</span>
     <p style={{margin:'.35rem 0'}}>{selPreview.notice_text}</p>
    </div>
    <form onSubmit={submitPreview}>
     <textarea rows={2} aria-label="Member Preview Confidential Message" placeholder="Simulate a confidential member message to Leadership…" value={pvMsg} onChange={e=>setPvMsg(e.target.value)} required/>
     <label className="muted" style={{display:'inline-flex',alignItems:'center',gap:'.45rem',margin:'.25rem 0',width:'auto'}}>
      <input type="checkbox" style={{width:'auto',margin:0}} checked={pvConf} onChange={e=>setPvConf(e.target.checked)}/>
      <span>{t('eng_confidential_chk','Submit confidentially (hide my name from notice / mark Confidential)')}</span>
     </label>
     <div><button style={{width:'auto'}} disabled={d.enableEngagementBanns===false}>{t('eng_submit_btn','Submit Confidentially to Leadership')}</button></div>
    </form>
   </>}
  </div>
 </>;
}

export const ADMIN_LABEL={overview:'Overview',units:'Units',fellowships:'Fellowships',admins:'Admins',leaders:'Leaders',departments:'Departments',engagements:'Engagements',accounts:'Accounts',members:'Members',events:'Events',programs:'Programs',announcements:'Announcements',expenses:'Expenses',budgets:'Budgets',approvals:'Approvals',attendance:'Attendance',reports:'Reports',assets:'Assets',audit:'Audit log',profile:'Church profile'};
export function AdminTabBody({tab,unitId='',onChange}){
 const C={overview:<Overview unitId={unitId}/>,units:<Units unitId={unitId} onChange={onChange}/>,fellowships:<Units unitId={unitId} onChange={onChange} adminScoped/>,admins:<Admins unitId={unitId}/>,leaders:<Leaders unitId={unitId}/>,departments:<Departments unitId={unitId}/>,engagements:<Engagements unitId={unitId}/>,accounts:<Accounts unitId={unitId}/>,members:<Members unitId={unitId}/>,events:<Content which="events" unitId={unitId}/>,programs:<Content which="programs" unitId={unitId}/>,announcements:<Announcements unitId={unitId}/>,expenses:<Expenses unitId={unitId}/>,budgets:<Budgets unitId={unitId}/>,approvals:<Approvals unitId={unitId}/>,attendance:<AdminAtt unitId={unitId}/>,reports:<Reports base="/api/admin" admin unitId={unitId}/>,assets:<Assets unitId={unitId}/>,audit:<Audit unitId={unitId}/>,profile:<Profile unitId={unitId} onChange={onChange}/>};
 return C[tab]||null;
}
export function SecModuleBody({tab}){
 const C={
  members:<Members apiBase="/api/staff" singleUnit/>,
  events:<Content which="events" apiBase="/api/staff" singleUnit/>,
  programs:<Content which="programs" apiBase="/api/staff" singleUnit/>,
  announcements:<Announcements apiBase="/api/staff" singleUnit/>,
  engagements:<Engagements apiBase="/api/staff" singleUnit/>,
  departments:<Departments apiBase="/api/staff" singleUnit/>,
  expenses:<Expenses apiBase="/api/staff" singleUnit/>,
  approvals:<Approvals apiBase="/api/staff"/>,
  audit:<Audit apiBase="/api/staff"/>
 };
 return C[tab]||null;
}
export function AdminHome(){
 const {t,setEnabledLanguages}=useI18n();
 const [sp,setSp]=useSearchParams(),logout=useLogout(),[me,reloadMe,err]=useData('/api/admin/me'),[demo,setDemo]=useState(false),[pinOpen,setPinOpen]=useState(false),[pw1,setPw1]=useState(''),[pw2,setPw2]=useState(''),[pwErr,setPwErr]=useState(''),[pwBusy,setPwBusy]=useState(false);
 useEffect(()=>{let alive=true;api('/api/mode').then(r=>{if(alive)setDemo(!!r?.demo)}).catch(()=>{});return()=>{alive=false}},[]);
 useEffect(()=>{if(me?.intl?.enabledLanguages?.length)setEnabledLanguages(me.intl.enabledLanguages)},[me?.intl?.enabledLanguages,setEnabledLanguages]);
 if(!me)return <Loading err={err}/>;
 const savePermPw=async ev=>{ev.preventDefault();setPwErr('');
  if(pw1.length<10){setPwErr('Password must be at least 10 characters.');return}
  if(pw1!==pw2){setPwErr('The two passwords do not match.');return}
  setPwBusy(true);
  try{await api('/api/admin/account',{a:'own',password:pw1,confirm:pw2,first_time:true});setPw1('');setPw2('');await reloadMe()}
  catch(x){setPwErr(x.message)}
  finally{setPwBusy(false)}};
 if(me.must_change_password)return <div style={{minHeight:'80vh',display:'grid',placeItems:'center',padding:'1rem'}}>
  <form onSubmit={savePermPw} className="card login-box">
   <BrandLogo center title={t('app_title','KINGDOM HERALDS INTERNATIONAL CHURCH')}/>
   <h2>Set Your Permanent Password</h2>
   <p className="muted">Choose a permanent password (minimum 10 characters) before opening the Super Admin dashboard.</p>
   {pwErr&&<p className="err">{pwErr}</p>}
   <input name="pw" type="password" minLength={10} placeholder="New permanent password (10+ characters)" value={pw1} onChange={ev=>setPw1(ev.target.value)} required autoFocus/>
   <input name="pw2" type="password" minLength={10} placeholder="Confirm permanent password" value={pw2} onChange={ev=>setPw2(ev.target.value)} required/>
   <button disabled={pwBusy}>{pwBusy?'Saving…':'Save Permanent Password'}</button>
   <button type="button" className="ghost" onClick={logout}>Sign out</button>
  </form>
 </div>;
 const tab=me.tabs.includes(sp.get('p'))?sp.get('p'):(me.tabs[0]||'overview');
 return <><header>{me.role==='superadmin'?<BrandLogo title={t('app_title','KINGDOM HERALDS INTERNATIONAL CHURCH')} onTrigger={()=>setPinOpen(true)}/>:<div style={{display:'flex',alignItems:'center',gap:'.6rem',flexWrap:'wrap',minWidth:0,maxWidth:'100%'}}><BrandLogo sub={me.brand||me.unit} onTrigger={()=>setPinOpen(true)}/> <span className="muted">· {me.name}</span></div>}
  <NavMenu items={me.tabs.map(k=>({key:k,label:t('tab_'+k,ADMIN_LABEL[k]),active:tab===k,onClick:()=>setSp({p:k})}))} maxDesktop={3} onLangSelect={code=>api('/api/admin/account',{a:'own_prefs',preferred_language:code}).catch(()=>{})} extra={<RoleSwitcher demo={demo}/>} onLogout={logout}/></header>
 <main key={tab}><AdminTabBody tab={tab} onChange={reloadMe}/></main>
 <AppFooter leftText={`Kingdom Heralds International · ${me.role==='superadmin'?t('mother_system','Mother System'):t('branch_office','Branch Office')}`} showReset={demo} onResetDemo={async()=>{await api('/api/demo/reset',{});window.location.reload()}} onOpenDev={()=>setPinOpen(true)}/>
 <DevPinModal open={pinOpen} onClose={()=>setPinOpen(false)}/></>;
}
