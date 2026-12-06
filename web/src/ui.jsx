import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Link,useLocation,useNavigate} from 'react-router-dom';
import {api} from './api.js';
import {LANGUAGES,ONLINE_PAYMENT_METHODS,PINNED_COUNTRY_CODES,allCountryOf,computeOnlineGivingFees,countryOf,currencyOf,detectPhoneCountry,fmtMoney,formatPhoneDisplay,languageOf,orderedCountries,parseE164,validateAttachmentDataUrl,validateE164} from './intl.js';
import {LangSwitcher,useI18n} from './i18n.jsx';

export const money=(n,cur='ZMW')=>fmtMoney(n,cur);
export const when=t=>new Date(t).toLocaleString('en-GB',{timeZone:'Africa/Lusaka',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
export const day=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
export const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Lusaka'});
export const Msg=({m})=>m?<p className={m.startsWith('Error')?'err':'ok'}>{m}</p>:null;
export const Loading=({err})=><p className="muted" style={{padding:'1rem'}}>{err?'Error: '+err:'Loading…'}</p>;
export const Stats=({items})=><div className="stats">{items.map(([l,v])=><div className="stat" key={l}><span>{l}</span><b>{v}</b></div>)}</div>;
export const Scroll=({children})=><div style={{overflowX:'auto'}}>{children}</div>;
export const Kind=({k})=><span className={'tag '+(k==='leader'?'leader':k==='member'?'digital':'physical')}>{k==='leader'?'Leader':k==='member'?'Member':'Visitor'}</span>;
export const DialBadge=({phone,countryCode})=>{
 const c=countryCode?allCountryOf(countryCode):detectPhoneCountry(phone);
 return <span className="dial-badge" title={c.name}>{c.flag} {c.dial}</span>;
};
export const FlagLangBadge=({countryCode='ZM',lang='en'})=>{
 const c=allCountryOf(countryCode||'ZM');
 const l=languageOf(lang||'en');
 return <span className="flag-lang-badge" title={`${c.name} · ${l.name} (${l.native})`}>{c.flag} {l.short}</span>;
};
export function CountrySelect({value='ZM',onChange,name,activeCountries=null,includeAll=true,disabled=false,ariaLabel='Country',required=false}){
 const {t}=useI18n();
 const list=useMemo(()=>orderedCountries(activeCountries||PINNED_COUNTRY_CODES,value),[activeCountries,value]);
 const pinnedSet=useMemo(()=>new Set([...(activeCountries||[]),...PINNED_COUNTRY_CODES].map(x=>String(x).toUpperCase())),[activeCountries]);
 const pinned=list.filter(c=>pinnedSet.has(c.code));
 const rest=includeAll?list.filter(c=>!pinnedSet.has(c.code)):[];
 return <select name={name} value={String(value||'ZM').toUpperCase()} onChange={e=>onChange?.(e.target.value)} disabled={disabled} aria-label={ariaLabel} required={required}>
  <optgroup label={t('active_countries','Active & Regional Countries')}>
   {pinned.map(c=><option key={c.code} value={c.code}>{c.flag} {c.name} ({c.dial})</option>)}
  </optgroup>
  {rest.length>0&&<optgroup label={t('all_countries','All Countries')}>
   {rest.map(c=><option key={c.code} value={c.code}>{c.flag} {c.name} ({c.dial})</option>)}
  </optgroup>}
 </select>;
}
export function LanguageSelect({value='en',onChange,name,enabledLanguages=null,includeAuto=false,autoLabel='Use branch default',disabled=false,ariaLabel='Language'}){
 const {enabledLanguages:ctxEnabled}=useI18n();
 const allowed=enabledLanguages||ctxEnabled;
 const list=LANGUAGES.filter(l=>!allowed?.length||allowed.includes(l.code)||l.code===value);
 return <select name={name} value={value??(includeAuto?'':'en')} onChange={e=>onChange?.(e.target.value)} disabled={disabled} aria-label={ariaLabel}>
  {includeAuto&&<option value="">{autoLabel}</option>}
  {list.map(l=><option key={l.code} value={l.code}>{l.native} · {l.name} ({l.short})</option>)}
 </select>;
}
export function InternationalPhoneInput({value,defaultValue='',onChange,name,countryCode,onCountryChange,defaultCountry='ZM',activeCountries=null,placeholder='Phone number',required=false,disabled=false,ariaLabel='',autoComplete='tel'}){
 const {t}=useI18n();
 const isCtrl=value!==undefined;
 const initStr=isCtrl?String(value??''):String(defaultValue??'');
 const [selCountry,setSelCountry]=useState(()=>{
  if(countryCode)return String(countryCode).toUpperCase();
  if(initStr.trim().startsWith('+'))return detectPhoneCountry(initStr,defaultCountry).code;
  return String(defaultCountry||'ZM').toUpperCase();
 });
 const [rawText,setRawText]=useState(initStr);
 const [open,setOpen]=useState(false);
 const [query,setQuery]=useState('');
 const lastEmittedRef=useRef(initStr);
 const wrapRef=useRef(null);

 useEffect(()=>{
  if(countryCode){
   const next=String(countryCode).toUpperCase();
   setSelCountry(prev=>prev===next?prev:next);
  }
 },[countryCode]);

 useEffect(()=>{
  if(!isCtrl)return;
  const v=String(value??'');
  if(v===lastEmittedRef.current)return;
  lastEmittedRef.current=v;
  setRawText(v);
  if(v.trim().startsWith('+')){
   const det=detectPhoneCountry(v,countryCode||defaultCountry);
   setSelCountry(det.code);
  }
 },[isCtrl,value,countryCode,defaultCountry]);

 useEffect(()=>{
  const off=e=>{if(wrapRef.current&&!wrapRef.current.contains(e.target))setOpen(false)};
  const esc=e=>{if(e.key==='Escape')setOpen(false)};
  document.addEventListener('mousedown',off);
  document.addEventListener('keydown',esc);
  return()=>{document.removeEventListener('mousedown',off);document.removeEventListener('keydown',esc)};
 },[]);

 const emitValue=(text,cc)=>{
  const trimmed=String(text||'').trim();
  const parsed=trimmed?parseE164(trimmed,cc):{ok:false,e164:null};
  const out=parsed.ok?parsed.e164:trimmed;
  lastEmittedRef.current=out;
  onChange?.(out,{raw:text,e164:parsed.ok?parsed.e164:null,valid:parsed.ok,countryCode:cc});
 };

 const handleInput=e=>{
  const next=e.target.value;
  setRawText(next);
  let nextCountry=selCountry;
  const trimmed=next.trim();
  if(trimmed.startsWith('+')||trimmed.startsWith('00')){
   const det=detectPhoneCountry(trimmed,selCountry);
   if(det&&det.code!==selCountry){
    nextCountry=det.code;
    setSelCountry(det.code);
    onCountryChange?.(det.code);
   }
  }
  emitValue(next,nextCountry);
 };

 const pickCountry=c=>{
  setSelCountry(c.code);
  setOpen(false);
  setQuery('');
  onCountryChange?.(c.code);
  emitValue(rawText,c.code);
 };

 const activeObj=allCountryOf(selCountry);
 const parsed=rawText.trim()?parseE164(rawText,selCountry):null;
 const hiddenVal=parsed?.ok?parsed.e164:rawText.trim();
 const vCheck=rawText.trim()?validateE164(rawText,selCountry):null;

 const allOrdered=useMemo(()=>orderedCountries(activeCountries||PINNED_COUNTRY_CODES,selCountry),[activeCountries,selCountry]);
 const pinnedSet=useMemo(()=>new Set([...(activeCountries||[]),...PINNED_COUNTRY_CODES].map(x=>String(x).toUpperCase())),[activeCountries]);
 const q=query.trim().toLowerCase();
 const filtered=q?allOrdered.filter(c=>`${c.name} ${c.code} ${c.dial}`.toLowerCase().includes(q)):allOrdered;
 const pinnedList=q?[]:filtered.filter(c=>pinnedSet.has(c.code));
 const restList=q?filtered:filtered.filter(c=>!pinnedSet.has(c.code));

 return <div ref={wrapRef} className="phone-intl">
  <div className="phone-input-row">
   <button type="button" className={'phone-dial-btn'+(open?' open':'')} disabled={disabled} aria-label={`Country code ${activeObj.name} ${activeObj.dial}`} aria-expanded={open} aria-haspopup="listbox" onClick={()=>{setOpen(o=>!o);setQuery('')}}>
    <span>{activeObj.flag}</span><span>{activeObj.dial}</span><span style={{fontSize:'.7rem',opacity:.8}}>▾</span>
   </button>
   <input type="tel" value={rawText} onChange={handleInput} placeholder={placeholder} aria-label={ariaLabel||placeholder} required={required} disabled={disabled} autoComplete={autoComplete}/>
   {name&&<input type="hidden" name={name} value={hiddenVal}/>}
  </div>
  {rawText.trim()&&<div className={'phone-hint'+(parsed?.ok?'':' err-txt')}>
   {parsed?.ok
    ?<span>✓ {formatPhoneDisplay(parsed.e164,selCountry)} ({parsed.e164})</span>
    :<span>{vCheck?.error||t('invalid_phone_err','Enter a valid international phone number.')}</span>}
  </div>}
  {open&&<div className="phone-picker-pop" role="listbox" aria-label={t('country_dial_search','Search country or code')}>
   <input type="search" className="phone-picker-search" placeholder={t('country_dial_search','Search country or code (+260, France...)')} value={query} onChange={e=>setQuery(e.target.value)} autoFocus/>
   <div className="phone-picker-list">
    {pinnedList.length>0&&<>
     <div className="phone-opt-group">{t('active_countries','Active & Regional')}</div>
     {pinnedList.map(c=><button type="button" key={'p-'+c.code} role="option" aria-selected={c.code===selCountry} className={'phone-opt'+(c.code===selCountry?' on':'')} onClick={()=>pickCountry(c)}>
      <span>{c.flag} {c.name}</span><span className="muted mono">{c.dial}</span>
     </button>)}
    </>}
    {restList.length>0&&<>
     {!q&&<div className="phone-opt-group">{t('all_countries','All Countries')}</div>}
     {restList.map(c=><button type="button" key={'r-'+c.code} role="option" aria-selected={c.code===selCountry} className={'phone-opt'+(c.code===selCountry?' on':'')} onClick={()=>pickCountry(c)}>
      <span>{c.flag} {c.name}</span><span className="muted mono">{c.dial}</span>
     </button>)}
    </>}
    {!pinnedList.length&&!restList.length&&<div className="muted" style={{padding:'.4rem .55rem',fontSize:'.8rem'}}>{t('no_matches','No matching results')}</div>}
   </div>
  </div>}
 </div>;
}
export const People=({rows,branch,act,showAppointedBy=false})=>{const {t}=useI18n();return !rows.length?<p className="muted">No records yet.</p>:<Scroll><table><thead><tr><th>{t('full_name_ph','Name')}</th><th>{t('hdr_type','Type')}</th><th>{t('hdr_phone','Phone')}</th><th>{t('home_address_ph','Address')}</th>{branch&&<th>{t('church','Church')}</th>}{showAppointedBy&&<th>{t('leader_appointed_by','Appointed by')}</th>}{act&&<th/>}</tr></thead><tbody>
 {rows.map(r=>{const cc=r.country_code||detectPhoneCountry(r.phone).code;return <tr key={r.id}><td><div style={{display:'flex',alignItems:'center',gap:'.4rem',flexWrap:'wrap'}}><span>{r.full_name}</span><FlagLangBadge countryCode={cc} lang={r.preferred_language||'en'}/></div></td><td><Kind k={r.kind}/></td><td>{r.phone?<span style={{display:'inline-flex',alignItems:'center',gap:'.35rem',flexWrap:'wrap'}}><DialBadge phone={r.phone} countryCode={cc}/><span className="mono">{formatPhoneDisplay(r.phone,cc)}</span></span>:'—'}</td><td>{r.address}</td>{branch&&<td>{r.bn}</td>}{showAppointedBy&&<td>{r.kind==='leader'?(r.leader_appointed_by||'Apostle Felix Mwamba'):'—'}</td>}{act&&<td>{act(r)}</td>}</tr>})}</tbody></table></Scroll>;};
export function buildUnitTree(units=[]){
 const list=[...(units||[])];
 const byId=new Map(list.map(u=>[u.id,u]));
 const nameOf=u=>String(u.label||u.name||'').trim();
 const cmp=(a,b)=>((b.is_main?1:0)-(a.is_main?1:0))||nameOf(a).localeCompare(nameOf(b));
 const centres=list.filter(u=>u.kind==='center').sort(cmp);
 const centreIds=new Set(centres.map(c=>c.id));
 const rootCentreId=u=>{
  let cur=u.parent_id;const seen=new Set([u.id]);
  while(cur!=null&&!seen.has(cur)){seen.add(cur);if(centreIds.has(cur))return cur;const p=byId.get(cur);cur=p?p.parent_id:null}
  return null;
 };
 const childMap=new Map(centres.map(c=>[c.id,[]]));
 const standalone=[];
 for(const u of list){
  if(u.kind==='center')continue;
  const cid=rootCentreId(u);
  if(cid!=null&&childMap.has(cid))childMap.get(cid).push(u);else standalone.push(u);
 }
 for(const arr of childMap.values())arr.sort((a,b)=>nameOf(a).localeCompare(nameOf(b)));
 standalone.sort((a,b)=>nameOf(a).localeCompare(nameOf(b)));
 return{groups:centres.map(c=>({centre:c,children:childMap.get(c.id)||[]})),standalone};
}
export function buildCountryUnitTree(units=[],hqCountry='ZM'){
 const hq=String(hqCountry||'ZM').toUpperCase();
 const byCountry=new Map();
 for(const u of units||[]){
  const cc=String(u.country_code||'ZM').toUpperCase();
  if(!byCountry.has(cc))byCountry.set(cc,[]);
  byCountry.get(cc).push(u);
 }
 const codes=[...byCountry.keys()].sort((a,b)=>{
  if(a===hq&&b!==hq)return -1;
  if(b===hq&&a!==hq)return 1;
  return countryOf(a).name.localeCompare(countryOf(b).name);
 });
 return codes.map(code=>{
  const tree=buildUnitTree(byCountry.get(code)||[]);
  return{code,country:countryOf(code),...tree};
 });
}
export function UnitBadge({kind,isMain,countryCode,currencyCode,defaultLang}){
 const {t}=useI18n();
 const cur=currencyCode?currencyOf(currencyCode):null;
 const lang=defaultLang?languageOf(defaultLang):null;
 return <>
  {isMain&&<span className="tag digital">{t('badge_main','MAIN')}</span>}
  {kind==='center'&&<span className="tag centre">{t('badge_centre','CENTRE')}</span>}
  {kind==='branch'&&<span className="tag branch">{t('badge_branch','BRANCH')}</span>}
  {kind==='fellowship'&&<span className="tag physical">{t('badge_fellowship','FELLOWSHIP')}</span>}
  {countryCode&&!cur&&<span className="muted" style={{fontSize:'.78rem'}}>{countryOf(countryCode).flag}</span>}
  {cur&&<span className="curr-tag">{countryCode?countryOf(countryCode).flag+' ':''}{cur.code} · {cur.symbol}</span>}
  {lang&&<span className="muted" style={{fontSize:'.75rem'}}>🌐 {lang.short}</span>}
 </>;
}
export function UnitOptions({units=[],excludeId=null}){
 const {t}=useI18n();
 const filtered=(units||[]).filter(u=>u.id!==excludeId);
 const countries=new Set(filtered.map(u=>String(u.country_code||'ZM').toUpperCase()));
 const multiCountry=countries.size>1;
 const nameOf=u=>u.label||u.name;
 if(multiCountry){
  const byCountry=buildCountryUnitTree(filtered);
  return <>
   {byCountry.map(({code,country,groups,standalone})=>[
    ...groups.map(({centre,children})=><optgroup key={'cg-'+code+'-'+centre.id} label={`${country.flag} ${nameOf(centre)}`}>
     <option value={centre.id}>{nameOf(centre)}</option>
     {children.map(ch=><option key={ch.id} value={ch.id}>{'↳ '+nameOf(ch)}</option>)}
    </optgroup>),
    standalone.length>0&&<optgroup key={'cs-'+code} label={`${country.flag} ${country.name} · ${t('standalone_units','Standalone / Unassigned Units')}`}>
     {standalone.map(u=><option key={u.id} value={u.id}>{nameOf(u)}</option>)}
    </optgroup>
   ])}
  </>;
 }
 const {groups,standalone}=buildUnitTree(filtered);
 return <>
  {groups.map(({centre,children})=><optgroup key={'g-'+centre.id} label={nameOf(centre)}>
   <option value={centre.id}>{nameOf(centre)}</option>
   {children.map(ch=><option key={ch.id} value={ch.id}>{'↳ '+nameOf(ch)}</option>)}
  </optgroup>)}
  {standalone.length>0&&((groups.length>0||standalone.some(u=>u.parent_id==null))
   ?<optgroup label={t('standalone_units','Standalone / Unassigned Units')}>{standalone.map(u=><option key={u.id} value={u.id}>{nameOf(u)}</option>)}</optgroup>
   :standalone.map(u=><option key={u.id} value={u.id}>{nameOf(u)}</option>))}
 </>;
}
export function KhiEmblem({size=46,onTrigger}){
 const tapsRef=useRef([]);
 const handleClick=onTrigger?()=>{const now=Date.now();tapsRef.current=tapsRef.current.filter(x=>now-x<2500);tapsRef.current.push(now);if(tapsRef.current.length>=5){tapsRef.current=[];onTrigger()}}:undefined;
 return <svg width={size} height={Math.round(size*1.08)} viewBox="0 0 120 130" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" onClick={handleClick} style={{flexShrink:0,display:'block',cursor:onTrigger?'pointer':undefined}}>
  <path d="M40 27 L34 11 L49 19 L60 5 L71 19 L86 11 L80 27 C67 23.5 53 23.5 40 27 Z" fill="#FFFFFF"/>
  <circle cx="60" cy="76" r="43" stroke="#FFFFFF" strokeWidth="3.6"/>
  <circle cx="60" cy="76" r="37.2" stroke="#FFFFFF" strokeWidth="1.5"/>
  <path d="M49 47 C43.5 51.5 42.5 58 46.2 61.5 C48.8 64 53.5 62.5 54 58.2 C54.5 54.5 51.5 51 49 47 Z" fill="#FFFFFF"/>
  <path d="M59.5 110 C46.5 106.5 42.5 92.5 48.5 78.5 C52.2 70 59.2 62.8 59.5 45.5 C71.5 55.2 76.5 69.8 71.2 84 C74.5 81 77.2 76.8 78 72 C83 83.2 79 98.8 67.5 107 C64.8 108.9 62.2 109.7 59.5 110 Z" fill="#FFFFFF"/>
  <path d="M62 110 C57 104 58.2 94.5 64 89.2 C66.8 94.8 66.2 103.5 62 110 Z" fill="#0E0A42" opacity="0.22"/>
 </svg>;
}
export function Modal({title,onClose,children}){
 const {t}=useI18n();
 useEffect(()=>{const esc=e=>{if(e.key==='Escape')onClose?.()};document.addEventListener('keydown',esc);return()=>document.removeEventListener('keydown',esc)},[onClose]);
 return <div className="modal-back" role="dialog" aria-modal="true" onClick={e=>{if(e.target===e.currentTarget)onClose?.()}}>
  <div className="card modal-box">
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.75rem',marginBottom:'.75rem'}}>
    {title?<h3 style={{margin:0}}>{title}</h3>:<span/>}
    {onClose&&<button type="button" className="ghost" style={{width:'auto',margin:0,padding:'.25rem .65rem'}} onClick={onClose}>{t('close','Close')}</button>}
   </div>
   {children}
  </div>
 </div>;
}
export function BrandLogo({sub,title='Kingdom Heralds International',center=false,onTrigger}){
 if(center)return <div style={{display:'flex',flexDirection:'column',alignItems:'center',textAlign:'center',gap:'.4rem',marginBottom:'.85rem'}}>
  <KhiEmblem size={72} onTrigger={onTrigger}/>
  <div style={{fontWeight:800,fontSize:'1.05rem',lineHeight:1.2,letterSpacing:'.01em'}}>{title}</div>
  {sub&&<div className="muted" style={{fontSize:'.8rem',lineHeight:1.3}}>{sub}</div>}
 </div>;
 return <div style={{display:'inline-flex',alignItems:'center',gap:'.65rem',textAlign:'left',minWidth:0,maxWidth:'100%'}}>
  <KhiEmblem size={44} onTrigger={onTrigger}/>
  <div style={{minWidth:0}}><div style={{fontWeight:800,lineHeight:1.2,letterSpacing:'.01em'}}>{title}</div>{sub&&<div className="muted" style={{fontSize:'.8rem',lineHeight:1.25}}>{sub}</div>}</div>
 </div>;
}
export function ReceiptCard({r,church,onClose}){
 const {t}=useI18n();
 if(!r)return null;
 const cur=r.currency_code||'ZMW';
 const cc=r.country_code?countryOf(r.country_code):null;
 const hasFees=r.total_charged!=null||r.provider_fee!=null||r.dev_fee!=null;
 const methodLabel=r.payment_method?(ONLINE_PAYMENT_METHODS.find(m=>m.id===r.payment_method)?.label||r.payment_method):null;
 return <div className="card receipt-card" style={{border:'2px solid var(--line)'}}>
  <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',flexWrap:'wrap',gap:'1rem',marginBottom:'.8rem'}}>
   <BrandLogo sub={r.brand||r.branch||r.bn}/>
   <div style={{textAlign:'right'}}><b>{t('official_receipt','OFFICIAL GIVING RECEIPT')}</b><div style={{fontFamily:'monospace',fontSize:'1.05rem',fontWeight:700}}>{r.receipt_no}</div></div>
  </div>
  {r.voided&&<p className="err">{String(t('badge_voided','Voided')).toUpperCase()}{r.void_reason?': '+r.void_reason:''}</p>}
  <table><tbody>
   <tr><th>{t('hdr_date','Date')}</th><td>{r.date||String(r.created_at||'').slice(0,10)}</td></tr>
   <tr><th>{t('church','Church')}</th><td>{cc&&`${cc.flag} `}{r.branch||r.bn||'—'}</td></tr>
   <tr><th>{t('received_from','Received from')}</th><td>{r.sender||'—'}</td></tr>
   <tr><th>{t('hdr_category','Category')}</th><td>{r.category}</td></tr>
   <tr><th>{t('hdr_method','Method')}</th><td>{methodLabel?`${r.type} · ${methodLabel}`:r.type}{r.account_masked?` (${r.account_masked})`:''}</td></tr>
   {r.flw_ref&&<tr><th>{t('flw_ref_lbl','Flutterwave Ref')}</th><td className="mono">{r.flw_ref}</td></tr>}
   <tr><th>{t('gift_amount_lbl','Gift Amount')}</th><td><b>{money(r.amount,cur)}</b> <span className="curr-tag">{cur}</span></td></tr>
   {hasFees&&<>
    <tr><th>{t('provider_fee_lbl','Provider Processing Fee (3.0%)')}</th><td>{money(r.provider_fee||0,cur)}</td></tr>
    <tr><th>{t('vat_fee_lbl','VAT on Provider Fee (16%)')}</th><td>{money(r.vat_fee||0,cur)}</td></tr>
    <tr><th>{t('dev_fee_lbl','Developer Platform & Maintenance Fee (5.0%)')}</th><td>{money(r.dev_fee||0,cur)}</td></tr>
    <tr><th>{t('total_charged_lbl','Total Charged')}</th><td><b>{money(r.total_charged??r.amount,cur)}</b></td></tr>
    <tr><th>{t('net_settled_lbl','Net Settled to Church')}</th><td><b>{money(r.net_settled??r.amount,cur)}</b></td></tr>
   </>}
   {r.recorded_by&&<tr><th>{t('recorded_by','Recorded by')}</th><td>{r.recorded_by}</td></tr>}
   {r.note&&<tr><th>{t('note','Note')}</th><td>{r.note}</td></tr>}
  </tbody></table>
  {church?.email&&<p className="muted" style={{marginTop:'.6rem'}}>Kingdom Heralds International · {church.email}</p>}
  <div className="noprint" style={{display:'flex',gap:'.5rem',marginTop:'.8rem',flexWrap:'wrap'}}>
   <button type="button" style={{width:'auto'}} onClick={()=>window.print()}>{t('print_receipt','Print receipt')}</button>
   {onClose&&<button type="button" className="ghost" style={{width:'auto'}} onClick={onClose}>{t('close','Close')}</button>}
  </div>
 </div>;
}
function useIsMobile(max=768){
 const [m,setM]=useState(()=>typeof window!=='undefined'&&window.matchMedia?window.matchMedia(`(max-width:${max}px)`).matches:false);
 useEffect(()=>{if(typeof window==='undefined'||!window.matchMedia)return;
  const mq=window.matchMedia(`(max-width:${max}px)`),on=()=>setM(mq.matches);
  on();mq.addEventListener?mq.addEventListener('change',on):mq.addListener(on);
  return()=>{mq.removeEventListener?mq.removeEventListener('change',on):mq.removeListener(on)}},[max]);
 return m;
}
export function NavMenu({items=[],onLogout,extra=null,maxDesktop=4,subNav=false,showLang=!subNav,onLangSelect}){
 const {t}=useI18n();
 const mob=useIsMobile(768),[open,setOpen]=useState(false),ref=useRef(null);
 useEffect(()=>{const off=e=>{if(ref.current&&!ref.current.contains(e.target))setOpen(false)};
  const esc=e=>{if(e.key==='Escape')setOpen(false)};
  document.addEventListener('mousedown',off);document.addEventListener('keydown',esc);
  return()=>{document.removeEventListener('mousedown',off);document.removeEventListener('keydown',esc)}},[]);
 const vis=items.filter(Boolean),limit=mob?1:Math.max(1,maxDesktop);
 let primary=vis.slice(0,limit),rest=vis.slice(limit);
 const active=vis.find(x=>x.active);
 if(active&&rest.includes(active)){
  if(mob){primary=[active];rest=vis.filter(x=>x!==active)}
  else if(limit>1){primary=[...vis.slice(0,limit-1),active];rest=vis.filter(x=>!primary.includes(x))}
 }
 const renderItem=it=>{
  const cls=it.active?'on':undefined,click=e=>{setOpen(false);if(it.onClick)it.onClick(e)};
  return it.to?<Link key={it.key} to={it.to} className={cls} onClick={click}>{it.label}</Link>
   :<a key={it.key} href="#" className={cls} onClick={e=>{e.preventDefault();click(e)}}>{it.label}</a>;
 };
 return <nav ref={ref} className={'nav-menu'+(subNav?' nav-sub':'')}>
  <div className="nav-inline">{primary.map(renderItem)}</div>
  {rest.length>0&&<div className="nav-more">
   <button type="button" className={'nav-more-btn'+(open?' open':'')} aria-expanded={open} aria-haspopup="menu" onClick={()=>setOpen(o=>!o)}>
    {mob?t('options','Options'):t('more','More')} ({rest.length}) ▾
   </button>
   <div className={'nav-pop'+(open?' open':'')} role="menu">{rest.map(renderItem)}</div>
  </div>}
  {extra}
  {showLang&&<LangSwitcher compact onSelect={onLangSelect}/>}
  {onLogout&&<a href="#" className="nav-logout" onClick={e=>{e.preventDefault();setOpen(false);onLogout()}}>{t('logout','Log out')}</a>}
 </nav>;
}
export function Top({sub,links=[],onLogout,onLangSelect}){
 const {pathname}=useLocation();
 return <header><BrandLogo sub={sub}/><NavMenu items={links.map(([to,l])=>({key:to,to,label:l,active:pathname===to}))} onLogout={onLogout} onLangSelect={onLangSelect}/></header>;
}
export function useLogout(){const nav=useNavigate();return async()=>{await api('/api/staff/logout',{}).catch(()=>{});nav('/')}}
export function useData(path){const nav=useNavigate(),[d,setD]=useState(null),[err,setErr]=useState('');
 const load=useCallback(async()=>{try{setD(await api(path));setErr('')}catch(x){x.status===401?nav('/'):setErr(x.message)}},[path,nav]);
 useEffect(()=>{load()},[load]);return [d,load,err]}
export const useAct=(setMsg,reload)=>async(path,body)=>{try{const r=await api(path,body);setMsg(r.message||'');await reload();return r}catch(x){setMsg('Error: '+x.message)}};
export const readImage=file=>new Promise((res,rej)=>{if(file.size>3e6)return rej(new Error('Image must be under 3MB'));const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(file)});
export const readAttachment=file=>new Promise((res,rej)=>{
 if(!file)return res(null);
 if(file.size>4e6)return rej(new Error('Attachment must be under 4MB'));
 const r=new FileReader();
 r.onload=()=>{const chk=validateAttachmentDataUrl(r.result);if(!chk.ok)return rej(new Error(chk.error));res(chk.value)};
 r.onerror=()=>rej(new Error('Could not read file.'));
 r.readAsDataURL(file);
});
export function Pin({lat,lng,onPick,countryCode='ZM'}){
 useEffect(()=>{const L=window.L;if(!L||!window.khMap||!document.getElementById('pick'))return;
  const m=window.khMap('pick');let pin;const put=(a,b)=>{pin?pin.setLatLng([a,b]):pin=L.marker([a,b]).addTo(m)};
  if(lat&&lng)put(+lat,+lng);
  m.on('click',e=>{const a=e.latlng.lat,b=e.latlng.lng;if(countryCode==='ZM'&&typeof inZ==='function'&&!inZ(a,b)){alert('Please pick a place inside Zambia.');return}put(a,b);onPick(a.toFixed(6),b.toFixed(6))});
  return()=>m.remove()},[countryCode]);
 return window.L?<div id="pick" className="map"/>:<p className="muted">🗺️ The click-to-pin map appears on the live site. Type the coordinates below instead.</p>}

export function DevPinModal({open,onClose}){
 const {t}=useI18n();
 const [pin,setPin]=useState(''),[err,setErr]=useState('');
 useEffect(()=>{if(!open){setPin('');setErr('')}},[open]);
 if(!open)return null;
 const verify=async e=>{
  e.preventDefault();setErr('');
  try{
   const r=await api('/api/dev/pin',{pin});
   const base=typeof location!=='undefined'&&location.hash.startsWith('#/')?'#':'';
   onClose?.();
   window.location.href=base+(r.redirect||'/dev/');
  }catch(x){setErr(x.message)}
 };
 return <Modal title="Developer Console Verification" onClose={onClose}>
  <form onSubmit={verify}>
   <p className="muted">Enter the Developer Console PIN to continue.</p>
   {err&&<p className="err">{err}</p>}
   <input type="password" inputMode="numeric" aria-label="Developer PIN" placeholder="Developer PIN" value={pin} onChange={e=>setPin(e.target.value)} required autoFocus/>
   <div style={{display:'flex',gap:'.5rem',flexWrap:'wrap'}}>
    <button style={{width:'auto'}}>Verify &amp; Open Console</button>
    <button type="button" className="ghost" style={{width:'auto'}} onClick={onClose}>{t('close','Close')}</button>
   </div>
  </form>
 </Modal>;
}

export function AppFooter({leftText,onResetDemo,onOpenDev,showReset=false}){
 const {t}=useI18n();
 return <footer className="app-footer">
  <span>{leftText}</span>
  <div style={{display:'flex',alignItems:'center',gap:'.75rem',flexWrap:'wrap'}}>
   {showReset&&onResetDemo&&<button type="button" className="ghost" style={{width:'auto',margin:0,padding:'.32rem .75rem',fontSize:'.8rem'}} onClick={onResetDemo}>{t('reset_demo','Reset Demo Data')}</button>}
   {onOpenDev&&<button type="button" className="footer-dev-link" onClick={onOpenDev}>v2.6 · Dev Console</button>}
  </div>
 </footer>;
}

export function OnlineGivingModal(props){
 if(!props.open)return null;
 return <OnlineGivingModalInner {...props}/>;
}

function OnlineGivingModalInner({onClose,endpoint='/api/member/online-giving',units=[],defaultUnitId='',defaultPhone='',defaultCountry='ZM',pledges=[],initialPledgeId='',mode='member',onSuccess}){
 const {t}=useI18n();
 const unpaidPledges=(pledges||[]).filter(p=>Number(p.amount)-Number(p.paid)>0);
 const initUid=String(defaultUnitId||units[0]?.id||'');
 const initUnit=units.find(x=>String(x.id)===initUid)||units[0];
 const initPl=initialPledgeId?unpaidPledges.find(p=>String(p.id)===String(initialPledgeId)):null;
 const [step,setStep]=useState('form');
 const [branchId,setBranchId]=useState(initUid);
 const [purpose,setPurpose]=useState(initialPledgeId?'pledge':'offering');
 const [category,setCategory]=useState('Offering');
 const [pledgeId,setPledgeId]=useState(initialPledgeId?String(initialPledgeId):(unpaidPledges[0]?String(unpaidPledges[0].id):''));
 const [amount,setAmount]=useState(()=>initPl?String(Math.max(1,Math.round((Number(initPl.amount)-Number(initPl.paid))*100)/100)):'');
 const [method,setMethod]=useState('mtn_momo');
 const [phone,setPhone]=useState(defaultPhone||'');
 const [phoneCountry,setPhoneCountry]=useState(defaultCountry||initUnit?.country_code||'ZM');
 const [cardBrand,setCardBrand]=useState('Visa');
 const [cardLast4,setCardLast4]=useState('');
 const [cardExpiry,setCardExpiry]=useState('');
 const [donorName,setDonorName]=useState('');
 const [coversFees,setCoversFees]=useState(true);
 const [busy,setBusy]=useState(false);
 const [err,setErr]=useState('');
 const [result,setResult]=useState(null);

 const activeBranchId=branchId||String(defaultUnitId||units[0]?.id||'');
 const selUnit=units.find(u=>String(u.id)===String(activeBranchId))||units[0]||null;
 const cur=selUnit?.currency_code||'ZMW';
 const sym=currencyOf(cur).symbol;
 const feeInfo=computeOnlineGivingFees(amount,coversFees);
 const methodMeta=ONLINE_PAYMENT_METHODS.find(m=>m.id===method)||ONLINE_PAYMENT_METHODS[0];
 const maskedPreview=method==='card'?`${cardBrand} •••• ${String(cardLast4||'').replace(/\D/g,'').slice(-4)||'0000'} (${cardExpiry||'MM/YY'})`:(phone||countryOf(phoneCountry).sampleMomo);

 const proceedCheckout=e=>{
  e.preventDefault();
  setErr('');
  if(!activeBranchId)return setErr('Choose a church unit.');
  if(!(Number(amount)>0))return setErr('Enter a valid gift amount.');
  if(purpose==='pledge'&&!pledgeId)return setErr('Select an active pledge to pay.');
  if(method==='card'){
   if(String(cardLast4||'').replace(/\D/g,'').length!==4)return setErr('Enter the last 4 digits of your card.');
   if(!/^(0[1-9]|1[0-2])\/\d{2}$/.test(String(cardExpiry||'').trim()))return setErr('Enter a valid card expiry (MM/YY).');
  }else{
   if(!String(phone||'').trim())return setErr('Enter a mobile money phone number.');
  }
  setStep('gateway');
 };

 const runGateway=async(simulate='')=>{
  setBusy(true);setErr('');
  try{
   const body={
    branch_id:+activeBranchId,
    payment_method:method,
    gift_amount:Number(amount),
    category:purpose==='pledge'?'Pledge':category,
    pledge_id:purpose==='pledge'&&pledgeId?+pledgeId:null,
    phone,
    phone_country_code:phoneCountry,
    card_brand:cardBrand,
    card_last4:cardLast4,
    card_expiry:cardExpiry,
    donor_name:donorName,
    giver_covers_fees:coversFees,
    ...(simulate?{simulate}:{})
   };
   const res=await api(endpoint,body);
   if(res?.ok===false||res?.status==='failed'){
    setErr(res.message||'Payment declined.');
    return;
   }
   setResult(res);
   setStep('receipt');
   onSuccess?.(res);
  }catch(x){
   setErr(x.message||'Gateway error');
  }finally{
   setBusy(false);
  }
 };

 return <Modal title={t('online_giving_title','Give Online (Mobile Money / Card)')} onClose={onClose}>
  {err&&<p className="err">{err}</p>}
  {step==='form'&&<form onSubmit={proceedCheckout}>
   {mode==='preview'&&<p className="muted" style={{marginTop:0}}>Admin Preview Checkout — tests live fee calculation, simulated Flutterwave approval/decline, and official receipt generation.</p>}
   <label className="muted">{t('church','Church')}
    <select aria-label="Giving church unit" value={activeBranchId} onChange={e=>{const id=e.target.value;setBranchId(id);const u=units.find(x=>String(x.id)===String(id));if(u?.country_code)setPhoneCountry(u.country_code)}} required>
     <UnitOptions units={units}/>
    </select>
   </label>
   {mode==='member'&&unpaidPledges.length>0&&<div style={{display:'flex',gap:'.45rem',margin:'.4rem 0',flexWrap:'wrap'}}>
    <button type="button" className={purpose==='offering'?'':'ghost'} style={{width:'auto',padding:'.32rem .7rem'}} onClick={()=>setPurpose('offering')}>Tithe / Offering</button>
    <button type="button" className={purpose==='pledge'?'':'ghost'} style={{width:'auto',padding:'.32rem .7rem'}} onClick={()=>{setPurpose('pledge');if(!pledgeId&&unpaidPledges[0])setPledgeId(String(unpaidPledges[0].id))}}>Pay a Pledge ({unpaidPledges.length})</button>
   </div>}
   {purpose==='pledge'&&unpaidPledges.length>0
    ?<label className="muted">Active Pledge
     <select aria-label="Active Pledge" value={pledgeId} onChange={e=>setPledgeId(e.target.value)} required>
      {unpaidPledges.map(p=><option key={p.id} value={p.id}>{p.title} (Bal: {money(Number(p.amount)-Number(p.paid),p.currency_code||cur)})</option>)}
     </select>
    </label>
    :<label className="muted">{t('hdr_category','Category')}
     <select aria-label="Giving Category" value={category} onChange={e=>setCategory(e.target.value)}>
      {['Tithe','Offering','Thanksgiving','Seed','Building Fund'].map(c=><option key={c} value={c}>{c}</option>)}
     </select>
    </label>}
   {mode==='preview'&&<label className="muted">Donor Name (optional)
    <input placeholder="e.g. Grace Phiri" value={donorName} onChange={e=>setDonorName(e.target.value)}/>
   </label>}
   <label className="muted">{t('gift_amount_lbl','Gift Amount')} ({cur} / {sym})
    <input type="number" step="0.01" min="1" aria-label="Gift Amount" placeholder={`Amount (${sym})`} value={amount} onChange={e=>setAmount(e.target.value)} required/>
   </label>
   <div style={{margin:'.45rem 0'}}>
    <span className="muted" style={{display:'block',marginBottom:'.25rem'}}>{t('payment_method_lbl','Payment Method')}</span>
    <div className="dev-switch-grid">
     {ONLINE_PAYMENT_METHODS.map(m=><button type="button" key={m.id} className={'dev-switch-card'+(method===m.id?' selected':'')} style={{textAlign:'left',cursor:'pointer',borderColor:method===m.id?'#38BDF8':undefined,background:method===m.id?'rgba(56,189,248,0.14)':undefined}} onClick={()=>setMethod(m.id)}>
      <b>{m.label}</b>
      <span className="muted" style={{fontSize:'.75rem'}}>{m.provider}</span>
     </button>)}
    </div>
   </div>
   {method==='card'
    ?<div style={{border:'1px solid var(--line)',borderRadius:8,padding:'.6rem',margin:'.4rem 0'}}>
     <p className="muted" style={{margin:'0 0 .4rem 0',fontSize:'.78rem'}}>Card tokenization is simulated — never enter full 16-digit card numbers or CVV.</p>
     <div className="grid">
      <select aria-label="Card Brand" value={cardBrand} onChange={e=>setCardBrand(e.target.value)}><option value="Visa">Visa</option><option value="Mastercard">Mastercard</option></select>
      <input aria-label="Card Last 4" placeholder="Last 4 digits (e.g. 4242)" maxLength={4} inputMode="numeric" value={cardLast4} onChange={e=>setCardLast4(e.target.value.replace(/\D/g,'').slice(0,4))} required/>
      <input aria-label="Card Expiry" placeholder="Expiry (MM/YY)" maxLength={5} value={cardExpiry} onChange={e=>setCardExpiry(e.target.value)} required/>
     </div>
    </div>
    :<label className="muted">Mobile Money Phone
     <InternationalPhoneInput value={phone} countryCode={phoneCountry} onCountryChange={setPhoneCountry} onChange={(val,meta)=>{setPhone(val);if(meta?.countryCode)setPhoneCountry(meta.countryCode)}} placeholder={`Phone (${countryOf(phoneCountry).sampleMomo})`} required/>
    </label>}
   <label className="muted" style={{display:'inline-flex',alignItems:'center',gap:'.45rem',margin:'.35rem 0'}}>
    <input type="checkbox" style={{width:'auto',margin:0}} checked={coversFees} onChange={e=>setCoversFees(e.target.checked)}/>
    <span>{t('cover_fees_chk','Cover processing & platform fees so 100% reaches the church')}</span>
   </label>
   <div className="card" style={{padding:'.65rem',margin:'.45rem 0',background:'rgba(11,8,53,0.55)'}}>
    <div style={{fontWeight:700,marginBottom:'.3rem'}}>Fee &amp; Settlement Breakdown <span className="curr-tag">{cur}</span></div>
    <div style={{display:'grid',gap:'.2rem',fontSize:'.86rem'}}>
     <div style={{display:'flex',justifyContent:'space-between'}}><span className="muted">{t('gift_amount_lbl','Gift Amount')}</span><b>{money(feeInfo.giftAmount,cur)}</b></div>
     <div style={{display:'flex',justifyContent:'space-between'}}><span className="muted">{t('provider_fee_lbl','Provider Processing Fee (3.0%)')}</span><span>{money(feeInfo.providerFee,cur)}</span></div>
     <div style={{display:'flex',justifyContent:'space-between'}}><span className="muted">{t('vat_fee_lbl','VAT on Provider Fee (16%)')}</span><span>{money(feeInfo.vatFee,cur)}</span></div>
     <div style={{display:'flex',justifyContent:'space-between'}}><span className="muted">{t('dev_fee_lbl','Developer Platform & Maintenance Fee (5.0%)')}</span><span>{money(feeInfo.devFee,cur)}</span></div>
     <div style={{display:'flex',justifyContent:'space-between',borderTop:'1px solid var(--line)',paddingTop:'.25rem',marginTop:'.15rem'}}><b>{t('total_charged_lbl','Total Charged')}</b><b>{money(feeInfo.totalCharged,cur)}</b></div>
     <div style={{display:'flex',justifyContent:'space-between'}}><span className="muted">{t('net_settled_lbl','Net Settled to Church')}</span><b>{money(feeInfo.netSettled,cur)}</b></div>
    </div>
   </div>
   <div style={{display:'flex',gap:'.5rem',flexWrap:'wrap'}}>
    <button style={{width:'auto'}}>{t('proceed_payment_btn','Continue to Payment Confirmation')}</button>
    <button type="button" className="ghost" style={{width:'auto'}} onClick={onClose}>{t('cancel','Cancel')}</button>
   </div>
  </form>}
  {step==='gateway'&&<div>
   <div className="card" style={{background:'rgba(11,8,53,0.65)',borderLeft:'4px solid #38BDF8'}}>
    <b>Flutterwave Simulated Checkout Prompt</b>
    <p className="muted" style={{margin:'.35rem 0'}}>
     Merchant: <b>Kingdom Heralds International</b> · {selUnit?.label||selUnit?.name}<br/>
     Method: <b>{methodMeta.label}</b> ({maskedPreview})<br/>
     Total to Authorize: <b>{money(feeInfo.totalCharged,cur)}</b> (Church receives <b>{money(feeInfo.netSettled,cur)}</b>)
    </p>
    <p className="muted" style={{margin:0,fontSize:'.8rem'}}>{method==='card'?'Simulated 3-D Secure OTP verification ready.':'Simulated USSD / Mobile Money PIN push sent to handset.'}</p>
   </div>
   <div style={{display:'flex',gap:'.5rem',flexWrap:'wrap',marginTop:'.6rem'}}>
    <button type="button" disabled={busy} style={{width:'auto'}} onClick={()=>runGateway()}>{busy?'Processing…':t('approve_payment_btn','Approve Payment')}</button>
    <button type="button" disabled={busy} className="danger" style={{width:'auto'}} onClick={()=>runGateway('fail')}>{t('simulate_fail_btn','Simulate Failed Payment')}</button>
    <button type="button" disabled={busy} className="ghost" style={{width:'auto'}} onClick={()=>{setErr('');setStep('form')}}>{t('back_btn','Back')}</button>
   </div>
  </div>}
  {step==='receipt'&&result?.receipt&&<div>
   <p className="ok">{result.message}</p>
   <ReceiptCard r={result.receipt} onClose={onClose}/>
  </div>}
 </Modal>;
}
