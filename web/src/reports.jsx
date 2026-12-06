import {useEffect,useRef,useState} from 'react';
import {api} from './api.js';
import {convertAmount,countryOf,currencyOf} from './intl.js';
import {useI18n} from './i18n.jsx';
import {Msg,Scroll,UnitBadge,UnitOptions,buildCountryUnitTree,money,today} from './ui.jsx';

const MONEY_COLS=['Amount','Pledged','Paid','Balance','Income','Approved_Expenses','Budget','Actual','Remaining','Consolidated_ZMW','Consolidated_USD','Consolidated_Actual'];
const KINDS=[['offerings','Offerings & payments'],['pledges','Pledges'],['people','People directory'],['attendance','Attendance register']];

function buildGroupedFinancial(unitRows=[],fellowships=[],churchWideRow=null,opts={}){
 const{mode='LOCAL',targetCur='ZMW',consCur='ZMW',rates={},hqCountry='ZM',t=(_,fb)=>fb}=opts;
 const byCountry=buildCountryUnitTree(fellowships,hqCountry);
 if(!byCountry.length){
  return[...unitRows.map(r=>({...r,_rowType:'unit',_currency:mode!=='LOCAL'?targetCur:(r.Currency||'ZMW')})),...(churchWideRow?[{...churchWideRow,_rowType:'total',_currency:mode!=='LOCAL'?targetCur:(churchWideRow.Currency||consCur)}]:[])];
 }
 const multiCountry=byCountry.length>1;
 const rowByBranch=new Map(unitRows.map(r=>[r.Branch,r]));
 const used=new Set(),out=[];
 const toCur=(row,destCur)=>{
  const src=row.Currency||'ZMW';
  const inc=convertAmount(row.Income,src,destCur,rates);
  const exp=convertAmount(row.Approved_Expenses,src,destCur,rates);
  return{inc,exp,bal:Math.round((inc-exp)*100)/100};
 };
 const dispRow=(row,extra={})=>{
  const src=row.Currency||'ZMW';
  if(mode==='LOCAL')return{...row,...extra,_currency:src};
  const{inc,exp,bal}=toCur(row,targetCur);
  return{...row,Currency:targetCur,Income:inc,Approved_Expenses:exp,Balance:bal,...extra,_currency:targetCur};
 };
 const sumInto=(rows,destCur)=>{
  let inc=0,exp=0;
  for(const r of rows){const x=toCur(r,destCur);inc+=x.inc;exp+=x.exp}
  inc=Math.round(inc*100)/100;exp=Math.round(exp*100)/100;
  return{inc,exp,bal:Math.round((inc-exp)*100)/100};
 };

 for(const{code,country,groups,standalone}of byCountry){
  const countryRows=[];
  if(multiCountry){
   countryRows.push({Country:country.name,Branch:`${country.flag} ${country.name.toUpperCase()}${code===hqCountry?' · '+t('headquarters','Headquarters'):''}`,Currency:'',Income:'',Approved_Expenses:'',Balance:'',_rowType:'country'});
  }
  const countryRawRows=[];
  for(const{centre,children}of groups){
   const cName=centre.label||centre.name;
   const cRow=rowByBranch.get(cName);
   const childItems=children.map(ch=>({ch,row:rowByBranch.get(ch.label||ch.name)})).filter(x=>x.row);
   if(!cRow&&!childItems.length)continue;
   if(cRow){used.add(cRow.Branch);countryRawRows.push(cRow);countryRows.push(dispRow(cRow,{_rowType:'centre',_isMain:!!centre.is_main,_countryCode:code}))}
   for(const{ch,row:chRow}of childItems){
    used.add(chRow.Branch);countryRawRows.push(chRow);
    countryRows.push(dispRow(chRow,{Branch:'↳ '+chRow.Branch,_rowType:ch.kind||'fellowship',_indent:true,_countryCode:code}));
   }
   const groupRows=[cRow,...childItems.map(x=>x.row)].filter(Boolean);
   const subCur=mode!=='LOCAL'?targetCur:(cRow?.Currency||centre.currency_code||country.currency);
   const subSum=sumInto(groupRows,subCur);
   countryRows.push({Country:country.name,Branch:`${cName} Subtotal`,Currency:subCur,Income:subSum.inc,Approved_Expenses:subSum.exp,Balance:subSum.bal,_rowType:'subtotal',_currency:subCur});
  }
  for(const ch of standalone){
   const r=rowByBranch.get(ch.label||ch.name);
   if(r){used.add(r.Branch);countryRawRows.push(r);countryRows.push(dispRow(r,{_rowType:'standalone',_countryCode:code}))}
  }
  if(countryRawRows.length){
   out.push(...countryRows);
   if(multiCountry){
    const cCur=mode!=='LOCAL'?targetCur:country.currency;
    const cSum=sumInto(countryRawRows,cCur);
    out.push({Country:country.name,Branch:`${country.flag} ${country.name} ${t('country_subtotal','Country Subtotal')}`,Currency:cCur,Income:cSum.inc,Approved_Expenses:cSum.exp,Balance:cSum.bal,_rowType:'country_subtotal',_currency:cCur});
   }
  }
 }
 for(const r of unitRows){if(!used.has(r.Branch))out.push(dispRow(r,{_rowType:'standalone'}))}
 if(churchWideRow){
  const cwCur=mode!=='LOCAL'?targetCur:(churchWideRow.Currency||consCur);
  out.push(dispRow(churchWideRow,{Branch:t('church_wide_total','CHURCH-WIDE TOTAL'),_rowType:'total',_currency:cwCur}));
 }
 return out;
}

export function Reports({base,admin,unitId='',fullReports=false,singleBranchOnly=false}){
 const {t}=useI18n();
 const [f,setF]=useState({kind:'offerings',branch:'0',from:today().slice(0,8)+'01',to:today(),type:''});
 const fRef=useRef(f);
 fRef.current=f;
 const [country,setCountry]=useState('ALL');
 const [curMode,setCurMode]=useState('LOCAL');
 const [d,setD]=useState(null),[msg,setMsg]=useState('');
 const budgetOn=d?.features?.['feature.budgets']!==false;
 const exportOn=d?.features?.['feature.exports']!==false;
 const hasFullFin=!!admin||!!fullReports;
 const isMultiBranch=!!admin&&!singleBranchOnly;
 const kinds=hasFullFin?[...KINDS,['financial','Income, expenses & balance'],...(budgetOn?[['budgets','Budget vs actual']]:[])]:KINDS;
 const intl=d?.intl||{hqCountry:'ZM',consolidationCurrency:'ZMW',ratesToZmw:{ZMW:1,USD:27},enabledCountries:['ZM','ZA']};
 const consCur=curMode==='LOCAL'?(intl.consolidationCurrency||'ZMW'):curMode;

 const run=async(nextF=fRef.current,nextCountry=country,nextMode=curMode)=>{
  try{
   const qs=new URLSearchParams(nextF);
   if(isMultiBranch&&nextCountry&&nextCountry!=='ALL')qs.set('country',nextCountry);
   if(nextMode==='ZMW'||nextMode==='USD')qs.set('currency',nextMode);
   if(unitId)qs.set('unit_id',unitId);
   setD(await api(`${base}/report?`+qs));
   setMsg('');
  }catch(x){setMsg('Error: '+x.message)}
 };
 useEffect(()=>{run(fRef.current)},[unitId]);
 const set=k=>e=>{const val=e.target.value;setF(prev=>{const next={...prev,[k]:val};fRef.current=next;return next})};

 const rawFellowships=d?.fellowships||[];
 const availCountryCodes=[...new Set(rawFellowships.map(u=>String(u.country_code||'ZM').toUpperCase()))];
 const filteredFellowships=country==='ALL'?rawFellowships:rawFellowships.filter(u=>String(u.country_code||'ZM').toUpperCase()===country);

 const rawRows=d?d.rows:[];
 const groupOpts={mode:curMode,targetCur:consCur,consCur:intl.consolidationCurrency||'ZMW',rates:intl.ratesToZmw||{},hqCountry:intl.hqCountry||'ZM',t};
 const displayRows=f.kind==='financial'&&rawRows.length
  ?buildGroupedFinancial(rawRows.filter(r=>r.Branch!=='CHURCH-WIDE TOTAL'),filteredFellowships,rawRows.find(r=>r.Branch==='CHURCH-WIDE TOTAL')||null,groupOpts)
  :rawRows.map(r=>{
   const src=r.Currency||r.currency_code||'ZMW';
   if(curMode==='LOCAL')return{...r,_currency:src};
   const converted={...r,_currency:curMode};
   for(const mc of ['Amount','Pledged','Paid','Balance','Budget','Actual','Remaining']){
    if(r[mc]!=null&&r[mc]!=='')converted[mc]=convertAmount(r[mc],src,curMode,intl.ratesToZmw);
   }
   if(converted.Currency!=null)converted.Currency=curMode;
   return converted;
  });

 const finSummaryRows=hasFullFin&&d?.financial?buildGroupedFinancial(d.financial.branches||[],filteredFellowships,d.financial.churchWide||null,groupOpts):[];
 const cols=rawRows[0]?Object.keys(rawRows[0]):[],hd=c=>c.replace(/_/g,' ');
 const sumConverted=(rows,field)=>Math.round(rows.reduce((a,r)=>a+convertAmount(r[field]||0,r._currency||r.Currency||'ZMW',consCur,intl.ratesToZmw),0)*100)/100;
 const total=f.kind==='pledges'?sumConverted(rawRows,'Pledged')
  :f.kind==='financial'?(finSummaryRows.find(r=>r._rowType==='total')?.Balance||0)
  :f.kind==='budgets'?sumConverted(rawRows,'Actual')
  :sumConverted(rawRows.filter(r=>r.Status===''),'Amount');

 const rawBranch=f.branch!=='0'?(rawFellowships.find(b=>String(b.id)===String(f.branch))?.label||rawFellowships.find(b=>String(b.id)===String(f.branch))?.name||'branch')
  :(country!=='ALL'?country:(d?.me?.branch||(admin&&unitId&&rawFellowships.length===1?(rawFellowships[0].label||rawFellowships[0].name):'All-branches')));
 const branchSlug=String(rawBranch||'All-branches').trim().replace(/[^A-Za-z0-9]+/g,'-').replace(/^-+|-+$/g,'')||'All-branches';
 const fileBase=`KHI-${f.kind}-${branchSlug}-${today()}`;

 const cellText=(c,v,row)=>{
  if(v===''||v==null)return'';
  if(c==='Consolidated_ZMW')return money(v,'ZMW');
  if(c==='Consolidated_USD')return money(v,'USD');
  if(c==='Consolidated_Actual')return money(v,intl.consolidationCurrency||'ZMW');
  if(MONEY_COLS.includes(c))return money(v,row?._currency||row?.Currency||(curMode!=='LOCAL'?curMode:'ZMW'));
  return c==='Pct_Used'?`${v}%`:String(v??'');
 };

 const exportExcel=async()=>{
  const m=await import('xlsx'),XLSX=m.utils?m:m.default;
  const exportable=displayRows.filter(r=>r._rowType!=='country');
  const data=exportable.map(r=>Object.fromEntries(cols.map(c=>[hd(c),r[c]])));
  const ws=XLSX.utils.json_to_sheet(data);
  const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,ws,f.kind.slice(0,31));
  if(hasFullFin&&d?.settlements?.transactions?.length){
   const sData=d.settlements.transactions.map(tx=>({
    Date:String(tx.created_at||'').slice(0,10),
    FLW_Ref:tx.flw_ref,
    Receipt_No:tx.receipt_no,
    Unit:tx.bn,
    Method:tx.payment_method,
    Account:tx.account_masked,
    Currency:tx.currency_code,
    Gift:tx.gift_amount,
    Provider_Fee:tx.provider_fee,
    VAT_Fee:tx.vat_fee,
    Dev_Fee:tx.dev_fee,
    Total_Charged:tx.total_charged,
    Net_Settled:tx.net_settled
   }));
   XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(sData),'Settlements');
  }
  XLSX.writeFile(wb,`${fileBase}.xlsx`);
 };
 const exportPdf=async()=>{
  const [mJ,mA]=await Promise.all([import('jspdf'),import('jspdf-autotable')]);
  const jsPDF=mJ.jsPDF||mJ.default?.jsPDF||mJ.default,autoTable=mA.default||mA.autoTable;
  const doc=new jsPDF({orientation:cols.length>6?'landscape':'portrait',unit:'pt',format:'a4'});
  doc.setFontSize(13);
  doc.text(`Kingdom Heralds International — ${kinds.find(x=>x[0]===f.kind)?.[1]||f.kind}`,40,40);
  doc.setFontSize(9);
  doc.text(`Scope: ${rawBranch} | Currency: ${curMode==='LOCAL'?'Local Currencies':curMode} | Generated: ${today()}`,40,56);
  autoTable(doc,{startY:70,head:[cols.map(hd)],body:displayRows.map(r=>cols.map(c=>cellText(c,r[c],r))),styles:{fontSize:8},didParseCell:data=>{
   if(data.section!=='body')return;
   const rt=displayRows[data.row.index]?._rowType;
   if(rt==='country'){data.cell.styles.fontStyle='bold';data.cell.styles.fillColor=[30,27,75];data.cell.styles.textColor=[255,255,255]}
   if(rt==='subtotal'||rt==='country_subtotal'||rt==='total'||rt==='centre')data.cell.styles.fontStyle='bold';
   if(rt==='subtotal'||rt==='country_subtotal')data.cell.styles.fillColor=[224,242,254];
   if(rt==='total')data.cell.styles.fillColor=[226,232,240];
  }});
  if(hasFullFin&&d?.settlements?.transactions?.length){
   const yNext=(doc.lastAutoTable?.finalY||120)+22;
   doc.setFontSize(11);
   doc.text(`Digital Gateway & Settlements (${d.settlements.currency})`,40,yNext);
   autoTable(doc,{
    startY:yNext+10,
    head:[['Date','FLW Ref','Receipt','Unit','Method','Gift','Fees','Net Settled']],
    body:d.settlements.transactions.map(tx=>[String(tx.created_at||'').slice(0,10),tx.flw_ref,tx.receipt_no||'—',tx.bn,tx.payment_method,money(tx.gift_amount,tx.currency_code),money((+tx.provider_fee||0)+(+tx.vat_fee||0)+(+tx.dev_fee||0),tx.currency_code),money(tx.net_settled,tx.currency_code)]),
    styles:{fontSize:8}
   });
  }
  doc.save(`${fileBase}.pdf`);
 };
 const rowClass=rt=>rt==='country'?'country-row':rt==='centre'?'centre-row':(rt==='subtotal'||rt==='country_subtotal')?'subtotal-row':rt==='total'?'total-row':undefined;
 const renderBranchCell=r=>{
  if(r._rowType==='country')return <b>{r.Branch}</b>;
  if(r._rowType==='centre')return <><b>{r.Branch}</b> <UnitBadge kind="center" isMain={r._isMain} currencyCode={r._currency}/></>;
  if(r._rowType==='subtotal'||r._rowType==='country_subtotal'||r._rowType==='total')return <b>{r.Branch}</b>;
  if(r._indent)return <span style={{paddingLeft:'1.1rem',display:'inline-flex',alignItems:'center',gap:'.4rem'}}>{r.Branch} <UnitBadge kind={r._rowType}/></span>;
  return r.Branch;
 };

 const changeCountry=val=>{
  setCountry(val);
  const nextF={...f};
  if(val!=='ALL'&&nextF.branch!=='0'){
   const hit=rawFellowships.find(u=>String(u.id)===String(nextF.branch));
   if(hit&&String(hit.country_code||'ZM').toUpperCase()!==val)nextF.branch='0';
  }
  setF(nextF);
  run(nextF,val,curMode);
 };
 const changeMode=m=>{
  setCurMode(m);
  run(f,country,m);
 };

 const budgetRows=(d?.budgets?.rows||[]).map(r=>{
  const src=r.Currency||r.currency_code||'ZMW';
  if(curMode==='LOCAL')return{...r,_currency:src};
  return{...r,Budget:convertAmount(r.Budget,src,curMode,intl.ratesToZmw),Actual:convertAmount(r.Actual,src,curMode,intl.ratesToZmw),Remaining:convertAmount(r.Remaining,src,curMode,intl.ratesToZmw),_currency:curMode};
 });

 return <>
  <form className="card noprint" onSubmit={e=>{e.preventDefault();run()}}><h3>{t('reports_title','Reports')}</h3><div className="grid">
   <select value={f.kind} onChange={set('kind')}>{kinds.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>
   {isMultiBranch&&<select value={f.branch} onChange={set('branch')}><option value="0">{t('all_fellowships','All fellowships')}</option><UnitOptions units={filteredFellowships}/></select>}
   <input type="date" value={f.from} onChange={set('from')}/><input type="date" value={f.to} onChange={set('to')}/>
   <select value={f.type} onChange={set('type')}><option value="">Physical + digital</option><option value="physical">Physical only</option><option value="digital">Digital only</option></select></div>
   <div style={{display:'flex',gap:'.5rem',flexWrap:'wrap'}}>
    <button style={{width:'auto'}}>{t('show_report','Show report')}</button>
    {exportOn&&<><button type="button" className="ghost" style={{width:'auto'}} onClick={exportExcel} disabled={!displayRows.length}>Excel</button><button type="button" className="ghost" style={{width:'auto'}} onClick={exportPdf} disabled={!displayRows.length}>PDF</button></>}
   </div>
  </form>
  {hasFullFin&&<div className="card noprint filter-bar">
   {isMultiBranch&&availCountryCodes.length>1?<div style={{display:'flex',alignItems:'center',gap:'.5rem',flexWrap:'wrap'}}>
    <label className="muted" style={{margin:0}}>{t('country_lbl','Country')}</label>
    <select aria-label="Country filter" style={{width:'auto',margin:0}} value={country} onChange={e=>changeCountry(e.target.value)}>
     <option value="ALL">{t('all_countries','All Countries')}</option>
     {availCountryCodes.map(cc=>{const c=countryOf(cc);return <option key={cc} value={cc}>{c.flag} {c.name}</option>})}
    </select>
   </div>:<div/>}
   <div style={{display:'flex',alignItems:'center',gap:'.5rem',flexWrap:'wrap'}}>
    <span className="muted">{t('reporting_currency','Reporting Currency')}:</span>
    <div className="cur-toggle" role="group" aria-label="Reporting currency mode">
     <button type="button" className={'cur-btn'+(curMode==='LOCAL'?' on':'')} onClick={()=>changeMode('LOCAL')}>{t('local_currencies','Local Currencies')}</button>
     <button type="button" className={'cur-btn'+(curMode==='ZMW'?' on':'')} onClick={()=>changeMode('ZMW')}>{t('consolidated_in','Consolidated in')} ZMW (K)</button>
     <button type="button" className={'cur-btn'+(curMode==='USD'?' on':'')} onClick={()=>changeMode('USD')}>{t('consolidated_in','Consolidated in')} USD ($)</button>
    </div>
   </div>
  </div>}
  <Msg m={msg}/>{!displayRows.length?<p className="muted">No records for this selection.</p>:<><Scroll><table><thead><tr>{cols.map(c=><th key={c}>{hd(c)}</th>)}</tr></thead><tbody>
   {displayRows.map((r,i)=>r._rowType==='country'?<tr key={i} className="country-row"><td colSpan={cols.length}>{r.Branch}</td></tr>
    :<tr key={i} className={rowClass(r._rowType)}>{cols.map(c=><td key={c} className={MONEY_COLS.includes(c)||c==='Pct_Used'?'r':undefined}>{c==='Branch'&&f.kind==='financial'?renderBranchCell(r):c==='Status'&&f.kind==='budgets'&&+r.Pct_Used>90?<span className="badge" style={{background:'#c62828',color:'#fff'}}>⚠ &gt;90% used</span>:cellText(c,r[c],r)}</td>)}</tr>)}</tbody></table></Scroll>
   <p><b>{['people','attendance'].includes(f.kind)?`${rawRows.length} record(s)`:(f.kind==='pledges'?'Total pledged: ':f.kind==='financial'?'Church-wide net balance: ':f.kind==='budgets'?'Total actual spent: ':'Total received (voided entries excluded): ')+money(total,consCur)}</b></p></>}
  {hasFullFin&&d?.financial&&f.kind!=='financial'&&<div className="card"><h3>{t('income_exp_bal','Income, approved expenses & balance')}</h3>
   <Scroll><table><thead><tr><th>{t('hdr_branch','Branch')}</th><th>{t('currency_lbl','Currency')}</th><th className="r">{t('hdr_income','Income')}</th><th className="r">{t('hdr_approved_expenses','Approved expenses')}</th><th className="r">{t('hdr_balance','Balance')}</th></tr></thead><tbody>
    {finSummaryRows.map((r,i)=>r._rowType==='country'?<tr key={i} className="country-row"><td colSpan={5}>{r.Branch}</td></tr>
     :<tr key={i} className={rowClass(r._rowType)}><td>{renderBranchCell(r)}</td><td><span className="curr-tag">{r._currency||r.Currency||'ZMW'}</span></td><td className="r">{money(r.Income,r._currency||r.Currency||'ZMW')}</td><td className="r">{money(r.Approved_Expenses,r._currency||r.Currency||'ZMW')}</td><td className="r"><b>{money(r.Balance,r._currency||r.Currency||'ZMW')}</b></td></tr>)}
   </tbody></table></Scroll></div>}
  {hasFullFin&&budgetOn&&d?.budgets&&f.kind!=='budgets'&&<div className="card"><h3>{t('budget_vs_actual','Branch budget vs actual')} ({d.budgets.year})</h3>
   {!budgetRows.length?<p className="muted">No budgets configured for {d.budgets.year}.</p>:<Scroll><table><thead><tr><th>{t('hdr_branch','Branch')}</th><th>{t('hdr_category','Category')}</th><th className="r">{t('hdr_budget','Budget')}</th><th className="r">{t('hdr_actual','Actual spent')}</th><th className="r">{t('hdr_remaining','Remaining')}</th><th className="r">{t('hdr_pct_used','% used')}</th><th>{t('hdr_status','Status')}</th></tr></thead><tbody>
    {budgetRows.map((r,i)=><tr key={i}><td>{r.Branch} <span className="curr-tag">{r._currency}</span></td><td>{r.Category}</td><td className="r">{money(r.Budget,r._currency)}</td><td className="r">{money(r.Actual,r._currency)}</td><td className="r">{money(r.Remaining,r._currency)}</td><td className="r"><b>{r.Pct_Used}%</b></td>
     <td>{r.Pct_Used>90||r.warning?<span className="badge" style={{background:'#c62828',color:'#fff'}}>⚠ &gt;90% used</span>:<span className="tag digital">OK</span>}</td></tr>)}
   </tbody></table></Scroll>}</div>}
  {hasFullFin&&d?.settlements&&<div className="card">
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.5rem',flexWrap:'wrap',marginBottom:'.6rem'}}>
    <h3 style={{margin:0}}>{t('settlements_title','Digital Gateway & Settlements')}</h3>
    <span className="curr-tag">{d.settlements.currency} · {d.settlements.count} tx</span>
   </div>
   <div className="stats" style={{marginBottom:'.75rem'}}>
    <div className="stat"><span>Gross Gifts</span><b>{money(d.settlements.grossGift,d.settlements.currency)}</b></div>
    <div className="stat"><span>Provider + VAT Fees</span><b>{money(d.settlements.providerAndVat,d.settlements.currency)}</b></div>
    <div className="stat"><span>Dev Platform Fee (5%)</span><b>{money(d.settlements.devFees,d.settlements.currency)}</b></div>
    <div className="stat"><span>Net Settled to Church</span><b>{money(d.settlements.netSettled,d.settlements.currency)}</b></div>
   </div>
   {d.settlements.byUnit?.length>0&&<>
    <h4>Unit Settlement Summary</h4>
    <Scroll><table><thead><tr><th>{t('hdr_branch','Branch')}</th><th>Country</th><th className="r">Tx</th><th className="r">Gross Gifts</th><th className="r">Provider + VAT</th><th className="r">Dev Fee</th><th className="r">Net Settled</th></tr></thead><tbody>
     {d.settlements.byUnit.map(u=><tr key={u.branch_id}>
      <td>{u.branch} <span className="curr-tag">{u.currency}</span></td><td>{u.country}</td><td className="r">{u.count}</td>
      <td className="r">{money(u.gross,u.currency)}</td><td className="r">{money(u.providerAndVat,u.currency)}</td><td className="r">{money(u.devFee,u.currency)}</td><td className="r"><b>{money(u.net,u.currency)}</b></td>
     </tr>)}
    </tbody></table></Scroll>
   </>}
   {!d.settlements.transactions?.length?<p className="muted" style={{marginTop:'.5rem'}}>No online gateway settlements in this period.</p>:<>
    <h4 style={{marginTop:'.85rem'}}>Online Transaction Log ({d.settlements.transactions.length})</h4>
    <Scroll><table><thead><tr><th>{t('hdr_date','Date')}</th><th>FLW Ref</th><th>Receipt</th><th>{t('church','Church')}</th><th>Method</th><th>Account</th><th className="r">Gift</th><th className="r">Fees</th><th className="r">Net Settled</th></tr></thead><tbody>
     {d.settlements.transactions.map(tx=><tr key={tx.id}>
      <td>{String(tx.created_at||'').slice(0,10)}</td>
      <td className="mono" style={{fontSize:'.78rem'}}>{tx.flw_ref}</td>
      <td className="mono" style={{fontSize:'.78rem'}}>{tx.receipt_no||'—'}</td>
      <td>{tx.bn}</td>
      <td><span className="tag digital">{tx.payment_method}</span></td>
      <td className="mono" style={{fontSize:'.78rem'}}>{tx.account_masked}</td>
      <td className="r">{money(tx.gift_amount,tx.currency_code)}</td>
      <td className="r">{money((+tx.provider_fee||0)+(+tx.vat_fee||0)+(+tx.dev_fee||0),tx.currency_code)}</td>
      <td className="r"><b>{money(tx.net_settled,tx.currency_code)}</b></td>
     </tr>)}
    </tbody></table></Scroll>
   </>}
  </div>}
 </>;
}
