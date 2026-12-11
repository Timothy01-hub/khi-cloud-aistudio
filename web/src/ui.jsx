import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Link,useLocation,useNavigate} from 'react-router-dom';
import {api} from './api.js';
import {LANGUAGES,ONLINE_PAYMENT_METHODS,PINNED_COUNTRY_CODES,allCountryOf,computeOnlineGivingFees,countryOf,currencyOf,detectPhoneCountry,fmtMoney,formatDateDDMMYYYY,formatPhoneDisplay,formatShortDayDate,languageOf,orderedCountries,parseE164,validateAttachmentDataUrl,validateE164} from './intl.js';
import {LangSwitcher,useI18n} from './i18n.jsx';
import {GeoPicker} from './GeoMap.jsx';

export const deptDisplayName=(name,t)=>String(name||'').trim().toLowerCase()==='child ministries'?t('dept_child_ministries','Child Ministries'):name;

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
export function Pin({lat,lng,onPick,onPreset,countryCode='ZM'}){
 return <GeoPicker lat={lat} lng={lng} onPick={onPick} onPreset={onPreset} countryCode={countryCode}/>;
}

export function Pagination({page=1,total=0,pageSize=25,onPage}){
 const pages=Math.max(1,Math.ceil(total/pageSize));
 const safe=Math.min(Math.max(1,page),pages);
 if(total<=pageSize)return null;
 const from=(safe-1)*pageSize+1,to=Math.min(total,safe*pageSize);
 return <div className="pagination-bar noprint" role="navigation" aria-label="Pagination">
  <span className="muted">Showing <b>{from}–{to}</b> of <b>{total}</b> (Page <b>{safe}</b> of <b>{pages}</b>)</span>
  <div className="pagination-btns">
   <button type="button" className="ghost" disabled={safe<=1} onClick={()=>onPage?.(safe-1)}>← Prev</button>
   <button type="button" className="ghost" disabled={safe>=pages} onClick={()=>onPage?.(safe+1)}>Next →</button>
  </div>
 </div>;
}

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

const DEMO_ROLES=[
 {role:'super',title:'Apostle Felix Mwamba (Super Admin)',sub:'Mother System · All Units'},
 {role:'admin',title:'CITY CENTER Admin (CITY CENTER)',sub:'Centre & Child NIPA Fellowships'},
 {role:'dept_head',title:'Grace Phiri (Child Ministries Head)',sub:'CITY CENTER · Manage Child Ministries'},
 {role:'dept_member',title:'Mary Tembo (Child Ministries Member)',sub:'NIPA-MAIN CAMPUS FELLOWSHIP · Child Ministries Only'}
];

export function RoleSwitcher({demo}){
 const {t}=useI18n();
 const [isDemo,setIsDemo]=useState(()=>demo!==undefined?!!demo:false);
 const [open,setOpen]=useState(false);
 const [busy,setBusy]=useState(false);
 const ref=useRef(null);
 useEffect(()=>{
  if(demo!==undefined){setIsDemo(!!demo);return}
  let alive=true;
  api('/api/mode').then(r=>{if(alive)setIsDemo(!!r?.demo)}).catch(()=>{});
  return()=>{alive=false};
 },[demo]);
 useEffect(()=>{
  const off=e=>{if(ref.current&&!ref.current.contains(e.target))setOpen(false)};
  const esc=e=>{if(e.key==='Escape')setOpen(false)};
  document.addEventListener('mousedown',off);
  document.addEventListener('keydown',esc);
  return()=>{document.removeEventListener('mousedown',off);document.removeEventListener('keydown',esc)};
 },[]);
 if(!isDemo)return null;
 const pick=async roleKey=>{
  if(busy)return;
  setBusy(true);
  try{
   const r=await api('/api/demo/switch-role',{role:roleKey});
   setOpen(false);
   const target=r?.redirect||'/member/home?p=departments';
   if(typeof window!=='undefined'&&window.location.hash.startsWith('#/')){
    window.location.hash='#'+target;
    window.dispatchEvent(new CustomEvent('khi-role-switched',{detail:r}));
   }else if(typeof window!=='undefined'){
    window.location.assign(target);
   }
  }catch{}finally{setBusy(false)}
 };
 return <div ref={ref} className="role-sw noprint">
  <button type="button" className={'role-btn'+(open?' open':'')} disabled={busy} aria-expanded={open} aria-haspopup="menu" onClick={()=>setOpen(o=>!o)}>
   🎭 {t('preview_as_role','Preview As Role…')} ▾
  </button>
  {open&&<div className="role-pop" role="menu" aria-label={t('preview_as_role','Preview As Role…')}>
   {DEMO_ROLES.map(it=><button type="button" key={it.role} role="menuitem" className="role-opt" disabled={busy} onClick={()=>pick(it.role)}>
    <span>{it.title}</span>
    <span className="muted" style={{fontSize:'.74rem'}}>{it.sub}</span>
   </button>)}
  </div>}
 </div>;
}

export function MyDepartmentsView({previewData=null,onClosePreview=null}){
 const {t}=useI18n();
 const isPreview=!!previewData;
 const [data,setData]=useState(previewData);
 const [err,setErr]=useState('');
 const [msg,setMsg]=useState('');
 const [smsPreview,setSmsPreview]=useState(null);
 const [copiedKey,setCopiedKey]=useState('');
 const [activeDeptId,setActiveDeptId]=useState(null);
 const [copyRosterId,setCopyRosterId]=useState(null);
 const [copyData,setCopyData]=useState({target_date:today(),start_time:'09:00',day_label:''});
 const [form,setForm]=useState(null);

 const load=useCallback(async()=>{
  if(previewData){setData(previewData);return}
  try{setData(await api('/api/member/departments'));setErr('')}
  catch(x){setErr(x.message)}
 },[previewData]);

 useEffect(()=>{load()},[load]);

 const smallBtn={padding:'.22rem .58rem',width:'auto',margin:0};
 const copyPhone=(key,phone)=>{
  if(!phone)return;
  try{if(typeof navigator!=='undefined'&&navigator.clipboard?.writeText)navigator.clipboard.writeText(phone).catch(()=>{})}catch{}
  setCopiedKey(key);
  setTimeout(()=>setCopiedKey(cur=>cur===key?'':cur),2200);
 };

 const actRoster=async body=>{
  setMsg('');
  try{
   const r=await api('/api/member/department-roster',body);
   setMsg(r.message||'');
   if(r.preview)setSmsPreview(r.preview);
   await load();
   return r;
  }catch(x){setMsg('Error: '+x.message);return null}
 };

 if(!data)return <Loading err={err}/>;

 const depts=data.departments||[];
 const schedules=data.schedules||[];
 const targets=data.targets||[];
 const people=data.people||[];
 const myPersonId=data.me?.person_id||null;
 const todayStr=data.today||today();

 const openNewForm=dept=>{
  const fallbackPid=dept.head_person_id?String(dept.head_person_id):(people[0]?String(people[0].id):'');
  setActiveDeptId(dept.id);
  setCopyRosterId(null);
  setForm({
   id:null,
   department_id:dept.id,
   duty_date:todayStr,
   start_time:'09:00',
   day_label:'',
   target_type:'custom',
   target_id:'',
   lead_person_id:fallbackPid,
   notes:'',
   tasks:[{person_id:fallbackPid,task_title:'',reporting_time:'08:00'}]
  });
 };

 const openAssignForItem=(dept,item)=>{
  const fallbackPid=item.assigned_lead_person_id?String(item.assigned_lead_person_id):(dept.head_person_id?String(dept.head_person_id):(people[0]?String(people[0].id):''));
  setActiveDeptId(dept.id);
  setCopyRosterId(null);
  setForm({
   id:item.roster_id||null,
   department_id:dept.id,
   duty_date:item.duty_date||todayStr,
   start_time:item.start_time||'09:00',
   day_label:item.title||'',
   target_type:item.target_type||'custom',
   target_id:item.target_id?String(item.target_id):'',
   lead_person_id:fallbackPid,
   notes:'',
   tasks:(item.tasks&&item.tasks.length)?item.tasks.map(tk=>({id:tk.id,person_id:tk.person_id?String(tk.person_id):'',task_title:tk.task_title||'',reporting_time:tk.reporting_time||''})):[{person_id:fallbackPid,task_title:'',reporting_time:'08:00'}]
  });
 };

 const startEditForm=(dept,r)=>{
  setActiveDeptId(dept.id);
  setCopyRosterId(null);
  setForm({
   id:r.id,
   department_id:dept.id,
   duty_date:r.duty_date||todayStr,
   start_time:r.start_time||'09:00',
   day_label:r.day_label||'',
   target_type:r.target_type||'custom',
   target_id:r.target_id?String(r.target_id):'',
   lead_person_id:r.lead_person_id?String(r.lead_person_id):'',
   notes:r.notes||'',
   tasks:(r.tasks&&r.tasks.length)?r.tasks.map(tk=>({id:tk.id,person_id:tk.person_id?String(tk.person_id):'',task_title:tk.task_title||'',reporting_time:tk.reporting_time||''})):[{person_id:r.lead_person_id?String(r.lead_person_id):'',task_title:'',reporting_time:'08:00'}]
  });
 };

 const renderLeaderCard=(roleTitle,badgeCls,name,phone,email,cc,lang,branchLabel,keyPrefix)=>{
  const hasPerson=name&&name!=='Unassigned';
  const rawPh=phone||'';
  const fmtPh=rawPh?formatPhoneDisplay(rawPh,cc||'ZM'):'';
  const waDigits=rawPh.replace(/\D/g,'');
  return <div style={{border:'1px solid var(--line)',borderRadius:10,padding:'.65rem',background:'rgba(11,8,53,0.55)'}}>
   <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:'.4rem',flexWrap:'wrap',marginBottom:'.25rem'}}>
    <span className={'tag '+badgeCls}>{roleTitle}</span>
    {lang&&<FlagLangBadge countryCode={cc||'ZM'} lang={lang||'en'}/>}
   </div>
   <div style={{fontWeight:700,fontSize:'1rem'}}>{hasPerson?name:'Unassigned'}</div>
   {branchLabel&&<div className="muted" style={{fontSize:'.78rem',marginBottom:'.25rem'}}>{branchLabel}</div>}
   {hasPerson&&rawPh&&<div style={{display:'flex',alignItems:'center',gap:'.35rem',flexWrap:'wrap',margin:'.25rem 0'}}>
    <DialBadge phone={rawPh} countryCode={cc||'ZM'}/>
    <span className="mono" style={{fontSize:'.86rem'}}>{fmtPh}</span>
   </div>}
   {hasPerson&&email&&<div style={{fontSize:'.8rem',marginBottom:'.2rem'}}>✉️ <a href={'mailto:'+email}>{email}</a></div>}
   {hasPerson&&rawPh&&<div className="contact-pills">
    <a className="contact-pill" href={'tel:'+rawPh}>📞 {t('btn_call','Call')}</a>
    {waDigits&&<a className="contact-pill" href={'https://wa.me/'+waDigits} target="_blank" rel="noopener noreferrer">💬 {t('btn_whatsapp','WhatsApp')}</a>}
    <button type="button" className="contact-pill" onClick={()=>copyPhone(keyPrefix,rawPh)}>
     {copiedKey===keyPrefix?`✔ ${t('copied_msg','Copied')}`:`📋 ${t('btn_copy','Copy')}`}
    </button>
   </div>}
  </div>;
 };

 return <>
  {isPreview&&<div className="card noprint" style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.6rem',flexWrap:'wrap',borderLeft:'4px solid #38BDF8'}}>
   <div>
    <b>{t('preview_member_view','Preview Member View')}</b>
    <div className="muted" style={{fontSize:'.82rem'}}>Viewing how church members see department leaders, contact actions, and day-by-day duty rosters.</div>
   </div>
   {onClosePreview&&<button type="button" className="ghost" style={{width:'auto'}} onClick={onClosePreview}>← {t('back_to_admin_view','Back to Admin View')}</button>}
  </div>}
  <Msg m={msg}/>
  {smsPreview?.dispatch&&<div className="card" style={{border:'1px solid rgba(56,189,248,0.55)',background:'rgba(23,18,99,0.92)'}}>
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.5rem',flexWrap:'wrap',marginBottom:'.45rem'}}>
    <div style={{display:'flex',alignItems:'center',gap:'.45rem',flexWrap:'wrap'}}>
     <b>SMS Preview · {deptDisplayName(smsPreview.dispatch.department_name,t)}</b>
     <span className="tag digital">{smsPreview.dispatch.cadence_kind==='urgent_30m'?'Final 30-Min Alert':'Every 2 Days Reminder'}</span>
     <span className="muted">{smsPreview.dispatch.sms_sent} SMS · {smsPreview.dispatch.email_fallback} Email fallback</span>
    </div>
    <button type="button" className="ghost" style={smallBtn} onClick={()=>setSmsPreview(null)}>{t('close','Close')}</button>
   </div>
   <p style={{background:'#0B0835',border:'1px solid rgba(255,255,255,0.2)',borderRadius:8,padding:'.65rem',margin:'.4rem 0',fontFamily:'monospace',fontSize:'.84rem',whiteSpace:'pre-wrap'}}>{smsPreview.dispatch.message}</p>
   {(smsPreview.deliveries||[]).length>0&&<Scroll><table><thead><tr><th>Recipient</th><th>Role &amp; Duty</th><th>Channel</th><th>Destination</th><th>Delivery Status</th></tr></thead><tbody>
    {smsPreview.deliveries.map((x,i)=><tr key={i}>
     <td><b>{x.name}</b></td>
     <td>{x.role&&<span className={'tag '+(x.role.includes('Lead')?'digital':'physical')}>{x.role}</span>}{x.task&&<div className="muted" style={{fontSize:'.78rem'}}>{x.task}</div>}</td>
     <td><span className={'tag '+(x.channel==='SMS'?'digital':'physical')}>{x.channel}</span></td>
     <td className="mono" style={{fontSize:'.8rem'}}>{x.channel==='SMS'?formatPhoneDisplay(x.target,x.country_code):x.target}</td>
     <td className="muted">{x.status}</td>
    </tr>)}
   </tbody></table></Scroll>}
  </div>}

  {!depts.length?<div className="card"><h3>{t('m_departments','My Departments')}</h3><p className="muted">{t('no_dept_assigned','You are not currently assigned to any department.')}</p></div>:
  depts.map(dept=>{
   const canManage=!isPreview&&!!dept.can_manage_roster;
   const rosters=dept.rosters||[];
   const nr=dept.next_roster||rosters[0]||null;
   const fellow=dept.fellow_members||dept.recipients||[];
   const deptScheds=schedules.filter(s=>s.department_id===dept.id);
   const defaultLeadSummary=[
    dept.head_name&&dept.head_name!=='Unassigned'?`${dept.head_name} (Head)`:'',
    dept.assistant_name&&dept.assistant_name!=='Unassigned'?`${dept.assistant_name} (Assistant)`:''
   ].filter(Boolean).join(' & ')||'Department Leadership';
   const schedList=Array.isArray(dept.duty_schedule)?dept.duty_schedule:rosters.map(r=>({
    id:`roster:${r.id}`,roster_id:r.id,target_type:r.target_type||'custom',target_id:r.target_id||null,
    title:r.day_label||'Scheduled Duty',duty_date:r.duty_date,duty_date_fmt:r.duty_date_fmt||formatDateDDMMYYYY(r.duty_date),
    day_short:r.day_short||formatShortDayDate(r.duty_date),start_time:r.start_time||'09:00',
    has_explicit_lead:!!r.lead_person_id,effective_lead_mode:r.lead_person_id?'assigned':'default_leaders',
    assigned_lead_person_id:r.lead_person_id||null,assigned_lead_name:r.lead_name||null,assigned_by:r.assigned_by||null,
    default_lead_summary:defaultLeadSummary,tasks:r.tasks||[]
   }));
   const nextItem=schedList.find(s=>String(s.duty_date||'')>=todayStr)||schedList[0]||null;
   const nrMyTasks=nr&&myPersonId?(nr.tasks||[]).filter(tk=>tk.person_id===myPersonId):[];
   const nrIsMyLead=!!(nr&&myPersonId&&nr.lead_person_id===myPersonId);
   const nextIsDefaultFallback=!!(nextItem&&!nextItem.has_explicit_lead);
   const roleBadge=dept.is_head?t('dept_head_role','DEPARTMENT HEAD'):dept.is_assistant?t('dept_asst_role','ASSISTANT HEAD'):t('member','Member');
   return <div key={dept.id} className="card dept-member-card">
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:'.6rem',flexWrap:'wrap',marginBottom:'.65rem'}}>
     <div>
      <h3 style={{margin:'0 0 .25rem 0'}}>{deptDisplayName(dept.name,t)}</h3>
      <div style={{display:'flex',gap:'.4rem',alignItems:'center',flexWrap:'wrap'}}>
       <span className="curr-tag">{dept.branch_label||'Church-Wide'}</span>
       {!isPreview&&<span className={'tag '+(dept.is_head?'head':dept.is_assistant?'assistant':'digital')}>{roleBadge}</span>}
       {canManage&&<span className="tag active">🔓 {t('dept_head_powers_badge','Department Roster Management Unlocked')}</span>}
      </div>
     </div>
     {canManage&&<div style={{display:'flex',gap:'.4rem',flexWrap:'wrap'}}>
      <button type="button" style={{width:'auto'}} onClick={()=>(activeDeptId===dept.id&&form&&!form.id)?setActiveDeptId(null):openNewForm(dept)}>
       {t('manage_dept_roster','Manage Duty Roster')}
      </button>
     </div>}
    </div>
    {dept.standard_duties&&<p className="muted" style={{margin:'0 0 .7rem 0'}}>{dept.standard_duties}</p>}

    {/* 1. Department Leadership Card */}
    <h4 style={{margin:'.4rem 0'}}>{t('dept_dir_title','Department Leadership Directory')}</h4>
    <div className="grid">
     {renderLeaderCard(`👑 ${t('dept_head_role','DEPARTMENT HEAD')}`,'head',dept.head_name,dept.head_phone,dept.head_email,dept.head_country_code,dept.head_preferred_language,dept.head_branch_label,`h-${dept.id}`)}
     {renderLeaderCard(`🛡️ ${t('dept_asst_role','ASSISTANT HEAD')}`,'assistant',dept.assistant_name,dept.assistant_phone,dept.assistant_email,dept.assistant_country_code,dept.assistant_preferred_language,dept.assistant_branch_label,`a-${dept.id}`)}
    </div>

    {/* 2. Event & Service Duty Leadership Schedule (With Automatic Default Leader Fallback) */}
    <div className="duty-highlight-card">
     <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.4rem',flexWrap:'wrap',marginBottom:'.3rem'}}>
      <b>📅 {t('who_in_charge_today','Who Is In Charge Today / This Week')}</b>
      {(nr||nextItem)&&<span className="curr-tag">{(nr||nextItem).day_short||formatShortDayDate((nr||nextItem).duty_date)} · {(nr||nextItem).start_time||'09:00'}</span>}
     </div>
     {!(nr||nextItem)?<p className="muted" style={{margin:0}}>{t('roster_no_duties','No day-by-day roster scheduled yet.')}</p>:nr?<>
      <div style={{fontSize:'.92rem',marginBottom:'.25rem'}}>
       {nr.day_label&&<b>{nr.day_label} · </b>}
       <span className="tag digital">{t('roster_lead_badge','IN CHARGE')}</span>{' '}
       <b>{nr.lead_name}</b>
       {nr.lead_phone&&<span className="mono muted" style={{fontSize:'.82rem'}}> · {formatPhoneDisplay(nr.lead_phone,nr.lead_country_code||'ZM')}</span>}
      </div>
      {(nrMyTasks.length>0||nrIsMyLead)&&<div className="my-task-pill">
       <b>⭐ {t('my_assigned_task','My Assigned Task')}:</b>{' '}
       {nrMyTasks.length>0
        ?nrMyTasks.map((tk,i)=><span key={i}>{i>0?', ':''}{tk.task_title}{tk.reporting_time?` (${t('roster_reporting_time','Arrival Time')}: ${tk.reporting_time})`:''}</span>)
        :<span>{t('roster_in_charge','In Charge (Duty Lead)')}</span>}
      </div>}
      {nr.assigned_by&&<div className="muted" style={{fontSize:'.78rem'}}>{t('assigned_by_lbl','Assigned by')}: <b>{nr.assigned_by}</b></div>}
     </>:<>
      <div style={{fontSize:'.92rem',marginBottom:'.25rem',display:'flex',alignItems:'center',gap:'.4rem',flexWrap:'wrap'}}>
       <b>{nextItem.title}</b>
       {nextIsDefaultFallback&&<span className="tag fallback">{t('default_leader_badge','Default: Led by Department Leaders')}</span>}
      </div>
      <div style={{fontSize:'.88rem'}}>
       <span className="muted">{t('default_leader_fallback_lbl','Event Lead (Default — Department Leadership)')}:</span> <b>{nextItem.default_lead_summary||defaultLeadSummary}</b>
      </div>
     </>}
    </div>

    <h4 style={{margin:'.75rem 0 .4rem 0'}}>{t('event_duty_schedule','Event & Service Duty Leadership Schedule')} ({schedList.length})</h4>
    {!schedList.length?<p className="muted">{t('roster_no_duties','No day-by-day roster scheduled yet.')}</p>:
    <div style={{display:'grid',gap:'.6rem'}}>
     {schedList.map(item=>{
      const r=item.roster_id?rosters.find(x=>x.id===item.roster_id):null;
      const rMyTasks=myPersonId?(item.tasks||[]).filter(tk=>tk.person_id===myPersonId):[];
      const rIsMyLead=!!(myPersonId&&((item.has_explicit_lead&&item.assigned_lead_person_id===myPersonId)||(!item.has_explicit_lead&&(dept.head_person_id===myPersonId||dept.assistant_person_id===myPersonId))));
      return <div key={item.id} className={!item.has_explicit_lead?'duty-fallback-row':''} style={{border:'1px solid var(--line)',borderRadius:10,padding:'.65rem',background:'rgba(11,8,53,0.55)'}}>
       <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:'.5rem',flexWrap:'wrap'}}>
        <div>
         <b>{item.day_short||formatShortDayDate(item.duty_date)}</b> <span className="muted">({item.duty_date_fmt||formatDateDDMMYYYY(item.duty_date)}) · {item.start_time||'09:00'}</span>
         {item.title&&<div style={{fontWeight:700,marginTop:'.12rem',display:'flex',alignItems:'center',gap:'.4rem',flexWrap:'wrap'}}>
          <span>{item.title}</span>
          {!item.has_explicit_lead&&<span className="tag fallback">{t('default_leader_badge','Default: Led by Department Leaders')}</span>}
         </div>}
        </div>
        {canManage&&<div style={{display:'flex',gap:'.3rem',flexWrap:'wrap'}}>
         {r?<>
          <button type="button" className="ghost" style={smallBtn} onClick={()=>startEditForm(dept,r)}>{t('edit','Edit')}</button>
          <button type="button" className="ghost" style={smallBtn} onClick={()=>{setCopyRosterId(r.id);setCopyData({target_date:r.duty_date,start_time:r.start_time||'09:00',day_label:r.day_label||''})}}>{t('roster_copy_btn','Copy Roster to Another Date')}</button>
          <button type="button" className="danger" style={smallBtn} onClick={()=>window.confirm('Remove this duty roster day?')&&actRoster({a:'roster_delete',id:r.id})}>×</button>
         </>:<button type="button" className="ghost" style={smallBtn} onClick={()=>openAssignForItem(dept,item)}>{t('assign_lead_tasks_btn','Assign Lead & Tasks')}</button>}
        </div>}
       </div>
       {item.has_explicit_lead?<>
        <p style={{margin:'.35rem 0 .25rem 0',fontSize:'.88rem'}}>
         <span className="tag digital">{t('roster_lead_badge','IN CHARGE')}</span>{' '}
         <span className="muted">{t('assigned_event_lead','Assigned Event Lead')}:</span> <b>{item.assigned_lead_name}</b>
         {r?.lead_phone&&<span className="mono muted" style={{fontSize:'.8rem'}}> · {formatPhoneDisplay(r.lead_phone,r.lead_country_code||'ZM')}</span>}
        </p>
       </>:<>
        <p style={{margin:'.35rem 0 .25rem 0',fontSize:'.88rem'}}>
         <span className="tag fallback">{t('default_leader_badge','Default: Led by Department Leaders')}</span>{' '}
         <span className="muted">{t('default_leader_fallback_lbl','Event Lead (Default — Department Leadership)')}:</span> <b>{item.default_lead_summary||defaultLeadSummary}</b>
        </p>
       </>}
       {(rMyTasks.length>0||rIsMyLead)&&<div className="my-task-pill" style={{fontSize:'.86rem'}}>
        <b>⭐ {t('my_assigned_task','My Assigned Task')}:</b>{' '}
        {rMyTasks.length>0
         ?rMyTasks.map((tk,i)=><span key={i}>{i>0?', ':''}{tk.task_title}{tk.reporting_time?` (${tk.reporting_time})`:''}</span>)
         :<span>{item.has_explicit_lead?t('roster_in_charge','In Charge (Duty Lead)'):t('default_leader_badge','Default: Led by Department Leaders')}</span>}
       </div>}
       {(item.tasks||[]).length>0&&<div style={{display:'grid',gap:'.2rem',paddingLeft:'.55rem',borderLeft:'2px solid rgba(56,189,248,0.4)'}}>
        <span className="muted" style={{fontSize:'.78rem'}}>{t('team_task_breakdown','Team Task Breakdown')}:</span>
        {item.tasks.map(tk=><div key={tk.id||tk.person_id+tk.task_title} style={{fontSize:'.84rem'}}>
         <b>{tk.full_name}</b> → {tk.task_title}
         {tk.reporting_time&&<span className="curr-tag" style={{marginLeft:'.35rem'}}>{tk.reporting_time}</span>}
        </div>)}
       </div>}
       {item.has_explicit_lead&&item.assigned_by&&<div className="muted" style={{fontSize:'.76rem',marginTop:'.35rem'}}>{t('assigned_by_lbl','Assigned by')}: <b>{item.assigned_by}</b></div>}
       {canManage&&r&&copyRosterId===r.id&&<form onSubmit={async e=>{e.preventDefault();const res=await actRoster({a:'roster_copy',source_id:r.id,target_date:copyData.target_date,start_time:copyData.start_time,day_label:copyData.day_label});if(res)setCopyRosterId(null)}} style={{marginTop:'.55rem',paddingTop:'.5rem',borderTop:'1px solid var(--line)',display:'grid',gap:'.4rem'}}>
        <b style={{fontSize:'.85rem'}}>{t('roster_copy_btn','Copy Roster to Another Date')}</b>
        <div className="grid">
         <input type="date" aria-label="Copy Target Date" value={copyData.target_date} onChange={e=>setCopyData({...copyData,target_date:e.target.value})} required/>
         <input type="time" aria-label="Copy Start Time" value={copyData.start_time} onChange={e=>setCopyData({...copyData,start_time:e.target.value})} required/>
         <input placeholder={t('roster_day_label','Day / Service Label')} value={copyData.day_label} onChange={e=>setCopyData({...copyData,day_label:e.target.value})} required/>
        </div>
        <div style={{display:'flex',gap:'.4rem'}}>
         <button style={smallBtn}>Confirm Copy</button>
         <button type="button" className="ghost" style={smallBtn} onClick={()=>setCopyRosterId(null)}>{t('cancel','Cancel')}</button>
        </div>
       </form>}
      </div>;
     })}
    </div>}

    {/* 3. Department Team Roster (Own Department Only — Least Privilege) */}
    <div style={{margin:'.85rem 0 .25rem 0'}}>
     <div style={{fontWeight:700,fontSize:'.92rem',marginBottom:'.35rem'}}>
      👥 {t('dept_team_roster','Department Team Roster')} <span className="muted" style={{fontWeight:500}}>· {t('dept_fellow_members','Fellow Department Members')} ({fellow.length})</span>
     </div>
     {!fellow.length?<p className="muted" style={{margin:0}}>No members listed yet.</p>:
     <div style={{display:'flex',gap:'.4rem',flexWrap:'wrap'}}>
      {fellow.map(fm=><div key={fm.person_id||fm.full_name} style={{padding:'.32rem .55rem',borderRadius:8,border:'1px solid var(--line)',background:'rgba(255,255,255,0.04)',fontSize:'.82rem',display:'inline-flex',alignItems:'center',gap:'.35rem',flexWrap:'wrap'}}>
       <b>{fm.full_name}</b>
       {fm.is_head&&<span className="tag head">{t('dept_head_badge','HEAD')}</span>}
       {fm.is_assistant&&<span className="tag assistant">{t('dept_assistant_badge','ASSISTANT')}</span>}
       {!fm.is_head&&!fm.is_assistant&&<span className="tag digital">{t('member','Member')}</span>}
       {canManage&&fm.phone&&<><DialBadge phone={fm.phone} countryCode={fm.country_code||'ZM'}/> <span className="mono">{formatPhoneDisplay(fm.phone,fm.country_code||'ZM')}</span></>}
       <FlagLangBadge countryCode={fm.country_code||'ZM'} lang={fm.preferred_language||'en'}/>
      </div>)}
     </div>}
    </div>

    {canManage&&activeDeptId===dept.id&&form&&<form onSubmit={async e=>{
     e.preventDefault();
     const res=await actRoster({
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
     if(res){setForm(null);setActiveDeptId(null)}
    }} style={{border:'1px solid rgba(56,189,248,0.45)',borderRadius:10,padding:'.8rem',marginTop:'.75rem',background:'rgba(23,18,99,0.55)'}}>
     <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.5rem',flexWrap:'wrap',marginBottom:'.45rem'}}>
      <h4 style={{margin:0}}>{t('manage_dept_roster','Manage Duty Roster')} · {deptDisplayName(dept.name,t)}</h4>
      <button type="button" className="ghost" style={smallBtn} onClick={()=>{setForm(null);setActiveDeptId(null)}}>{t('close','Close')}</button>
     </div>
     {targets.length>0&&<label className="muted" style={{margin:'0 0 .4rem 0',display:'block'}}>Link to Event / Program / Service (optional)
      <select value={form.target_id?`${form.target_type}:${form.target_id}`:''} onChange={e=>{
       const val=e.target.value;
       if(!val){setForm(f=>({...f,target_type:'custom',target_id:''}));return}
       const [tp,tid]=val.split(':');
       const hit=targets.find(tg=>tg.target_type===tp&&String(tg.target_id)===String(tid));
       if(hit)setForm(f=>({...f,target_type:tp,target_id:String(tid),duty_date:hit.start_date||f.duty_date,start_time:hit.start_time||f.start_time,day_label:hit.title||f.day_label}));
      }}>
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
       {people.map(p=><option key={p.id} value={p.id}>{p.full_name} ({p.bn}) {p.phone?`· ${formatPhoneDisplay(p.phone,p.country_code)}`:''}</option>)}
      </select>
     </label>
     <div style={{margin:'.5rem 0'}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:'.35rem',flexWrap:'wrap',gap:'.4rem'}}>
       <b>{t('roster_handling_what','Who is Handling What')}</b>
       <button type="button" className="ghost" style={smallBtn} onClick={()=>setForm(f=>({...f,tasks:[...(f.tasks||[]),{person_id:dept.head_person_id?String(dept.head_person_id):(people[0]?String(people[0].id):''),task_title:'',reporting_time:'08:00'}]}))}>{t('roster_add_task','+ Add Duty Assignment')}</button>
      </div>
      <div style={{display:'grid',gap:'.4rem'}}>
       {(form.tasks||[]).map((tk,idx)=><div key={idx} style={{display:'grid',gridTemplateColumns:'1fr 1.4fr 110px auto',gap:'.35rem',alignItems:'center'}}>
        <select aria-label={`Task Member ${idx+1}`} value={tk.person_id} onChange={e=>setForm(f=>({...f,tasks:f.tasks.map((x,i)=>i===idx?{...x,person_id:e.target.value}:x)}))} required>
         <option value="">Member…</option>
         {people.map(p=><option key={p.id} value={p.id}>{p.full_name}</option>)}
        </select>
        <input aria-label={`Specific Duty ${idx+1}`} placeholder={t('roster_task_lbl','Specific Duty / Role')} value={tk.task_title} onChange={e=>setForm(f=>({...f,tasks:f.tasks.map((x,i)=>i===idx?{...x,task_title:e.target.value}:x)}))} required/>
        <input type="time" aria-label={`Arrival Time ${idx+1}`} title={t('roster_reporting_time','Arrival Time')} value={tk.reporting_time||''} onChange={e=>setForm(f=>({...f,tasks:f.tasks.map((x,i)=>i===idx?{...x,reporting_time:e.target.value}:x)}))}/>
        {form.tasks.length>1?<button type="button" className="danger" style={smallBtn} onClick={()=>setForm(f=>({...f,tasks:f.tasks.filter((_,i)=>i!==idx)}))}>×</button>:<span/>}
       </div>)}
      </div>
     </div>
     <div style={{display:'flex',gap:'.45rem',flexWrap:'wrap',marginTop:'.55rem'}}>
      <button style={{width:'auto'}}>{form.id?t('save_changes','Save changes'):t('save','Save')}</button>
      <button type="button" className="ghost" style={{width:'auto'}} onClick={()=>{setForm(null);setActiveDeptId(null)}}>{t('cancel','Cancel')}</button>
     </div>
    </form>}

    {canManage&&deptScheds.length>0&&<div style={{marginTop:'.75rem',paddingTop:'.65rem',borderTop:'1px solid var(--line)'}}>
     <div style={{fontWeight:700,fontSize:'.9rem',marginBottom:'.35rem'}}>📲 {t('trigger_dept_sms','Trigger 2-Day / 30-Min SMS')}</div>
     <div style={{display:'grid',gap:'.4rem'}}>
      {deptScheds.map(sc=><div key={sc.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.5rem',flexWrap:'wrap',padding:'.45rem .6rem',borderRadius:8,background:'rgba(255,255,255,0.04)',border:'1px solid var(--line)'}}>
       <div>
        <b>{sc.target_title}</b> <span className="muted" style={{fontSize:'.82rem'}}>· {sc.start_date_fmt||formatDateDDMMYYYY(sc.start_date)} {sc.start_time} · {sc.statusLabel}</span>
       </div>
       <div style={{display:'flex',gap:'.35rem',flexWrap:'wrap'}}>
        <button type="button" className="ghost" style={smallBtn} onClick={()=>actRoster({a:'simulate_sms',id:sc.id})}>{t('simulate_sms','Preview & Simulate Next SMS')}</button>
        <button type="button" style={smallBtn} onClick={()=>actRoster({a:'trigger_sms',id:sc.id})}>{t('trigger_dept_sms','Trigger 2-Day / 30-Min SMS')}</button>
       </div>
      </div>)}
     </div>
    </div>}
   </div>;
  })}
 </>;
}

