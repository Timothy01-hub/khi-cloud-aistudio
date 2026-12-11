import {useCallback,useEffect,useState} from 'react';
import {useNavigate,useSearchParams} from 'react-router-dom';
import {api} from './api.js';
import {FUTURE_MODULES,SECRETARY_DELEGABLE,SECRETARY_DELEGABLE_KEYS,allCountryOf,formatPhoneDisplay} from './intl.js';
import {BrandLogo,CountrySelect,FlagLangBadge,InternationalPhoneInput,LanguageSelect,Loading,Msg,NavMenu,Scroll,useAct,when} from './ui.jsx';
import {ADMIN_LABEL,AdminTabBody,BackupsPanel} from './admin.jsx';

const small={padding:'.2rem .6rem',width:'auto'};
const taStyle={width:'100%',minHeight:84,padding:'.7rem',margin:'.3rem 0',borderRadius:8,border:'1px solid var(--line)',background:'#0f0b3f',color:'var(--tx)',font:'inherit',fontFamily:'monospace',fontSize:'.85rem'};

export function NotFound(){
 return <div className="login"><div className="card login-box"><h2>404</h2><p className="muted">Not found.</p></div></div>;
}

export function DevGate(){
 const nav=useNavigate(),[mode,setMode]=useState('loading'),[e,setE]=useState(''),[otp,setOtp]=useState(null),[code,setCode]=useState(''),[un,setUn]=useState('');
 useEffect(()=>{document.body.classList.add('login');return()=>document.body.classList.remove('login')},[]);
 useEffect(()=>{api('/api/dev/gate').then(r=>{if(r.ok)nav('/home',{replace:true});else setMode('login')}).catch(()=>setMode('404'))},[nav]);
 if(mode==='loading')return <p className="muted" style={{padding:'2rem'}}>Loading…</p>;
 if(mode==='404')return <NotFound/>;
 const submit=async ev=>{ev.preventDefault();const f=new FormData(ev.target);setE('');
  try{const r=await api('/api/dev/login',{username:f.get('username'),password:f.get('password')});
   if(r?.otp_required){setOtp({challenge:r.challenge,sent_to:r.sent_to,demo_code:r.demo_code});setCode('');return}
   nav('/home')}catch(x){setE(x.message)}};
 const firstTimeSetup=async()=>{setE('');
  try{await api('/api/dev/first-time-setup',{username:un});nav('/home')}catch(x){setE(x.message)}};
 const verify=async ev=>{ev.preventDefault();setE('');
  try{await api('/api/dev/otp',{challenge:otp.challenge,code});nav('/home')}catch(x){setE(x.message)}};
 if(otp)return <form onSubmit={verify} className="card login-box"><BrandLogo center sub="Developer"/><h2>Developer Sign in — Verification</h2>
  <p className="muted">Enter the 6-digit one-time code sent to {otp.sent_to||'your email'}.</p>
  {otp.demo_code&&<p className="ok">Demo verification code: <b>{otp.demo_code}</b></p>}
  {e&&<p className="err">{e}</p>}
  <input name="code" placeholder="6-digit verification code" inputMode="numeric" maxLength={6} value={code} onChange={ev=>setCode(ev.target.value)} required autoFocus/>
  <button>Verify code</button>
  <button type="button" className="ghost" onClick={()=>{setOtp(null);setCode('');setE('')}}>Back</button></form>;
 return <form onSubmit={submit} className="card login-box"><BrandLogo center sub="Developer"/><h2>Developer Sign in</h2>{e&&<p className="err">{e}</p>}
  <input name="username" placeholder="Username" value={un} onChange={ev=>setUn(ev.target.value)} required autoFocus/><input name="password" type="password" placeholder="Password" required/><button>Sign in</button>
  <button type="button" className="ghost" onClick={firstTimeSetup}>First-time Setup (No password set yet)</button>
  <p><a href="#" id="install" hidden onClick={ev=>{ev.preventDefault();window.khInstall&&window.khInstall()}}>⬇ Install this app</a></p></form>;
}

function FlagsTab({units}){
 const [unit,setUnit]=useState(''),[d,setD]=useState(null),[msg,setMsg]=useState(''),[err,setErr]=useState('');
 const load=useCallback(async()=>{try{setD(await api('/api/dev/flags'+(unit?'?unit='+unit:'')));setErr('')}catch(x){setErr(x.message)}},[unit]);
 useEffect(()=>{load()},[load]);
 const act=useAct(setMsg,load);
 if(!d)return <Loading err={err}/>;
 const scopeId=unit?+unit:null;
 const curFlag=key=>d.flags.find(f=>f.key===key&&f.unit_id===scopeId);
 const setFlag=(key,val)=>act('/api/dev/flags',{key,unit_id:scopeId,enabled:val});
 const renderGroup=(title,items)=><div className="card"><h3>{title}</h3><Scroll><table><thead><tr><th>Feature</th><th>Key</th><th>Effective</th><th>Scope override</th><th/></tr></thead><tbody>
  {items.map(c=>{const ov=curFlag(c.key),eff=d.effective[c.key];
   return <tr key={c.key}><td>{c.label}{c.note&&<div className="muted">{c.note}</div>}</td><td className="muted">{c.key}</td>
    <td><span className={'tag '+(eff?'digital':'physical')}>{eff?'ON':'OFF'}</span></td>
    <td>{ov?(ov.enabled?'Explicit ON':'Explicit OFF'):<span className="muted">Inherited / Default</span>}</td>
    <td style={{display:'flex',gap:'.4rem',flexWrap:'wrap'}}>
     <button style={small} onClick={()=>setFlag(c.key,true)}>ON</button>
     <button className="danger" style={small} onClick={()=>setFlag(c.key,false)}>OFF</button>
     {ov&&<button className="ghost" style={small} onClick={()=>setFlag(c.key,null)}>Reset</button>}
    </td></tr>})}</tbody></table></Scroll></div>;
 const main=d.catalog.filter(c=>c.kind!=='stub'),stubs=d.catalog.filter(c=>c.kind==='stub');
 const MASTER_SWITCHES=[
  ['feature.engagement_banns','Engagement Banns & Member Objection Box','Controls visibility of engagement notices and the confidential objection box on Member Home.'],
  ['feature.sms',"SMS Gateway (Africa's Talking +260)",'Controls OTP SMS, receipt SMS, and announcement SMS dispatches.'],
  ['feature.dept_sms','Department Duty SMS Reminders (Every 2 Days + 30m Prior)','Controls automated 2-day and 30-minute prior departmental duty SMS reminders.'],
  ['stub.mobile_money','Online Giving (Flutterwave)','Controls mobile-money online giving availability.']
 ];
 return <><Msg m={msg}/>
  <div className="card"><h3>Feature flags scope</h3>
   <select value={unit} onChange={e=>setUnit(e.target.value)}><option value="">Global (all churches unless overridden)</option>
    {units.map(u=><option key={u.id} value={u.id}>{u.label}</option>)}</select>
   <p className="muted">Changes take effect immediately across Member, Secretary, Admin, and Super Admin apps.</p></div>
  <div className="card">
   <h3>Feature Flags &amp; Module Switches</h3>
   <div className="dev-switch-grid">
    {MASTER_SWITCHES.map(([key,title,desc])=>{
     const on=!!d.effective[key];
     return <div key={key} className="dev-switch-card">
      <div>
       <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.4rem',marginBottom:'.25rem'}}>
        <b>{title}</b>
        <span className={'tag '+(on?'digital':'physical')}>{on?'ON':'OFF'}</span>
       </div>
       <div className="muted" style={{fontSize:'.78rem'}}>{desc}</div>
      </div>
      <div style={{display:'flex',gap:'.4rem',flexWrap:'wrap'}}>
       <button type="button" style={small} disabled={on} onClick={()=>setFlag(key,true)}>Turn ON</button>
       <button type="button" className="danger" style={small} disabled={!on} onClick={()=>setFlag(key,false)}>Turn OFF</button>
      </div>
     </div>;
    })}
   </div>
  </div>
  <div className="card">
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.6rem',flexWrap:'wrap',marginBottom:'.6rem'}}>
    <div>
     <h3 style={{margin:0}}>Future Modules &amp; Phase Rollout Controls</h3>
     <div className="muted" style={{fontSize:'.8rem'}}>All 4 future modules start OFF by default on fresh database initialization and after Reset Demo Data.</div>
    </div>
    <div style={{display:'flex',gap:'.4rem',flexWrap:'wrap'}}>
     <button type="button" style={small} onClick={()=>act('/api/dev/flags',{action:'enable_all_future'})}>Enable All Future Features (Demo Preview Mode)</button>
     <button type="button" className="danger" style={small} onClick={()=>act('/api/dev/flags',{action:'disable_all_future'})}>Disable All Future Modules</button>
    </div>
   </div>
   <div className="dev-switch-grid">
    {(d.futureModules||FUTURE_MODULES).map(fm=>{
     const on=!!d.effective[fm.key];
     return <div key={fm.key} className="dev-switch-card">
      <div>
       <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.4rem',marginBottom:'.25rem'}}>
        <b>{fm.title}</b>
        <span className={'tag '+(on?'digital':'physical')}>{on?'ON':'OFF'}</span>
       </div>
       <div className="muted" style={{fontSize:'.78rem'}}>{fm.description}</div>
      </div>
      <div style={{display:'flex',gap:'.4rem',flexWrap:'wrap',alignItems:'center'}}>
       <span className="curr-tag">{fm.badge}</span>
       <button type="button" style={small} disabled={on} onClick={()=>setFlag(fm.key,true)}>Turn ON</button>
       <button type="button" className="danger" style={small} disabled={!on} onClick={()=>setFlag(fm.key,false)}>Turn OFF</button>
      </div>
     </div>;
    })}
   </div>
  </div>
  {renderGroup('Apps, menus & features',main)}
  {renderGroup('Future feature stubs (developer-only, disabled by default)',stubs)}
  <BackupsPanel endpoint="/api/dev/backups"/></>;
}

function UsersTab(){
 const [d,setD]=useState(null),[msg,setMsg]=useState(''),[err,setErr]=useState('');
 const [sf,setSf]=useState({role:'admin',branch:'',slot:'main',name:'',username:'',password:'',country_code:'ZM',preferred_language:'en',privileges:['events','reports']});
 const [mf,setMf]=useState({branch_id:'',full_name:'',phone:'',country_code:'ZM',preferred_language:'en',address:'Lusaka',password:'',birth_date:'1995-01-01'});
 const [pf,setPf]=useState({branch_id:'',full_name:'',address:'',phone:'',country_code:'ZM',preferred_language:'en',kind:'leader',notes:''});
 const [devPw,setDevPw]=useState('');
 const load=useCallback(async()=>{try{setD(await api('/api/dev/users'));setErr('')}catch(x){setErr(x.message)}},[]);
 useEffect(()=>{load()},[load]);
 const act=useAct(setMsg,load);
 if(!d)return <Loading err={err}/>;
 const imp=async(kind,id)=>{try{const r=await api('/api/dev/impersonate',{kind,id});
  const base=location.hash.startsWith('#/')?'#':'';window.location.href=base+r.redirect}catch(x){setMsg('Error: '+x.message)}};
 return <><Msg m={msg}/>
  <form className="card" onSubmit={async e=>{e.preventDefault();const privs=sf.role==='secretary'?sf.privileges.filter(k=>SECRETARY_DELEGABLE_KEYS.has(k)):sf.privileges;const r=await act('/api/dev/users',{target:'staff',a:'create',...sf,privileges:privs});if(r)setSf({...sf,name:'',username:'',password:''})}}>
   <h3>Create staff (Super Admin / Admin / Secretary)</h3>
   <div className="grid">
    <select value={sf.role} onChange={e=>{const role=e.target.value;setSf({...sf,role,privileges:role==='secretary'?sf.privileges.filter(k=>SECRETARY_DELEGABLE_KEYS.has(k)):(role==='admin'?['events','reports']:[])})}}><option value="superadmin">Super Admin</option><option value="admin">Admin</option><option value="secretary">Secretary</option></select>
    {sf.role!=='superadmin'&&<select value={sf.branch} onChange={e=>setSf({...sf,branch:e.target.value})} required><option value="">Choose unit…</option>{d.units.map(u=><option key={u.id} value={u.id}>{u.label}</option>)}</select>}
    {sf.role==='secretary'&&<select value={sf.slot} onChange={e=>setSf({...sf,slot:e.target.value})}><option value="main">Main</option><option value="assistant">Assistant</option></select>}
    <input placeholder="Full name" value={sf.name} onChange={e=>setSf({...sf,name:e.target.value})} required/>
    <input placeholder="Username" value={sf.username} onChange={e=>setSf({...sf,username:e.target.value})} required/>
    <input placeholder="Password (8+)" value={sf.password} onChange={e=>setSf({...sf,password:e.target.value})} required/>
   </div>
   {sf.role==='admin'&&<div style={{margin:'.4rem 0'}}><p className="muted">Admin privileges:</p>
    <div style={{display:'flex',gap:'.8rem',flexWrap:'wrap'}}>{d.grantable.map(([k])=><label key={k} className="muted" style={{display:'flex',gap:'.3rem',width:'auto'}}><input type="checkbox" style={{width:'auto'}} checked={sf.privileges.includes(k)} onChange={e=>setSf({...sf,privileges:e.target.checked?[...sf.privileges,k]:sf.privileges.filter(x=>x!==k)})}/>{k}</label>)}</div></div>}
   {sf.role==='secretary'&&<div style={{margin:'.4rem 0'}}><p className="muted">Delegable extra Secretary powers (optional):</p>
    <div style={{display:'flex',gap:'.8rem',flexWrap:'wrap'}}>{(d.secretaryDelegable||SECRETARY_DELEGABLE).map(({key,pill})=><label key={key} className="muted" style={{display:'flex',gap:'.3rem',width:'auto'}}><input type="checkbox" style={{width:'auto'}} checked={sf.privileges.includes(key)} onChange={e=>setSf({...sf,privileges:e.target.checked?[...sf.privileges,key]:sf.privileges.filter(x=>x!==key)})}/>{pill||key}</label>)}</div></div>}
   <button>Create staff</button></form>

  <div className="card"><h3>Staff accounts</h3><Scroll><table><thead><tr><th>Name</th><th>User</th><th>Role</th><th>Unit</th><th>Status</th><th/></tr></thead><tbody>
   {d.staff.map(s=><tr key={s.id}><td>{s.full_name} <FlagLangBadge countryCode={s.country_code||'ZM'} lang={s.preferred_language||'en'}/></td><td>@{s.username}</td><td>{s.role}{s.slot?` (${s.slot})`:''}{s.role==='secretary'&&(s.privileges||[]).length>0&&<div className="muted" style={{fontSize:'.75rem'}}>{s.privileges.join(', ')}{s.delegated_by_name?` · by ${s.delegated_by_name}`:''}</div>}</td><td>{s.unit}</td><td>{s.active?'Active':'Disabled'}{s.locked&&<> · <span className="badge">LOCKED</span></>}</td>
    <td style={{display:'flex',gap:'.35rem',flexWrap:'wrap'}}>
     {s.active&&<button style={small} onClick={()=>imp('staff',s.id)}>Impersonate</button>}
     {s.locked&&<button style={small} onClick={()=>act('/api/dev/users',{target:'unlock',ident:'s:'+s.username.toLowerCase()})}>Unlock</button>}
     <button className="ghost" style={small} onClick={()=>act('/api/dev/users',{target:'staff',a:'update',id:s.id,role:s.role,branch_id:s.branch_id,slot:s.slot,full_name:s.full_name,username:s.username,privileges:s.privileges,active:!s.active})}>{s.active?'Disable':'Enable'}</button>
     <button className="ghost" style={small} onClick={()=>{const pw=window.prompt('New password (8+ chars)?');if(pw)act('/api/dev/users',{target:'staff',a:'password',id:s.id,password:pw})}}>Password</button>
     <button className="danger" style={small} onClick={()=>window.confirm('Delete staff account?')&&act('/api/dev/users',{target:'staff',a:'delete',id:s.id})}>Delete</button>
    </td></tr>)}</tbody></table></Scroll></div>

  <form className="card" onSubmit={async e=>{e.preventDefault();const r=await act('/api/dev/users',{target:'member',a:'create',...mf});if(r)setMf({...mf,full_name:'',phone:'',password:''})}}>
   <h3>Create member</h3><div className="grid">
    <select value={mf.branch_id} onChange={e=>{const bid=e.target.value;const u=d.units.find(x=>String(x.id)===bid);setMf({...mf,branch_id:bid,country_code:u?.country_code||mf.country_code,preferred_language:u?.default_lang||mf.preferred_language})}} required><option value="">Choose unit…</option>{d.units.map(u=><option key={u.id} value={u.id}>{u.label}</option>)}</select>
    <input placeholder="Full name" value={mf.full_name} onChange={e=>setMf({...mf,full_name:e.target.value})} required/>
    <InternationalPhoneInput value={mf.phone} countryCode={mf.country_code} onCountryChange={cc=>setMf(x=>({...x,country_code:cc}))} onChange={(val,meta)=>setMf(x=>({...x,phone:val,country_code:meta?.countryCode||x.country_code}))} placeholder="Phone" required/>
    <CountrySelect value={mf.country_code} onChange={cc=>setMf(x=>({...x,country_code:cc}))}/>
    <LanguageSelect value={mf.preferred_language} onChange={pl=>setMf(x=>({...x,preferred_language:pl}))}/>
    <input placeholder="Address" value={mf.address} onChange={e=>setMf({...mf,address:e.target.value})} required/>
    <input type="date" value={mf.birth_date} onChange={e=>setMf({...mf,birth_date:e.target.value})} required/>
    <input placeholder="Password (6+)" value={mf.password} onChange={e=>setMf({...mf,password:e.target.value})} required/>
   </div><button>Create member</button></form>

  <div className="card"><h3>Members</h3><Scroll><table><thead><tr><th>Name</th><th>Phone</th><th>Unit</th><th/></tr></thead><tbody>
   {d.members.map(m=><tr key={m.id}><td>{m.full_name} <FlagLangBadge countryCode={m.country_code||'ZM'} lang={m.preferred_language||'en'}/>{m.locked&&<> <span className="badge">LOCKED</span></>}</td><td className="mono">{formatPhoneDisplay(m.phone,m.country_code)}</td><td>{m.unit}</td>
    <td style={{display:'flex',gap:'.35rem',flexWrap:'wrap'}}>
     <button style={small} onClick={()=>imp('member',m.id)}>Impersonate</button>
     {m.locked&&<button style={small} onClick={()=>act('/api/dev/users',{target:'unlock',ident:m.phone})}>Unlock</button>}
     <button className="ghost" style={small} onClick={()=>{const n=window.prompt('Full name:',m.full_name);if(n)act('/api/dev/users',{target:'member',a:'update',id:m.id,full_name:n,phone:m.phone,branch_id:m.branch_id,country_code:m.country_code,preferred_language:m.preferred_language,must_change:m.must_change})}}>Rename</button>
     <button className="ghost" style={small} onClick={()=>act('/api/dev/users',{target:'member',a:'reset',id:m.id})}>Reset PW</button>
     <button className="danger" style={small} onClick={()=>window.confirm('Delete member?')&&act('/api/dev/users',{target:'member',a:'delete',id:m.id})}>Delete</button>
    </td></tr>)}</tbody></table></Scroll></div>

  <form className="card" onSubmit={async e=>{e.preventDefault();const r=await act('/api/dev/users',{target:'person',a:'create',...pf});if(r)setPf({...pf,full_name:'',address:'',phone:''})}}>
   <h3>Add person / Leader (RLS allows direct Leader status)</h3><div className="grid">
    <select value={pf.branch_id} onChange={e=>{const bid=e.target.value;const u=d.units.find(x=>String(x.id)===bid);setPf({...pf,branch_id:bid,country_code:u?.country_code||pf.country_code,preferred_language:u?.default_lang||pf.preferred_language})}} required><option value="">Choose unit…</option>{d.units.map(u=><option key={u.id} value={u.id}>{u.label}</option>)}</select>
    <input placeholder="Full name" value={pf.full_name} onChange={e=>setPf({...pf,full_name:e.target.value})} required/>
    <input placeholder="Address" value={pf.address} onChange={e=>setPf({...pf,address:e.target.value})} required/>
    <InternationalPhoneInput value={pf.phone} countryCode={pf.country_code} onCountryChange={cc=>setPf(x=>({...x,country_code:cc}))} onChange={(val,meta)=>setPf(x=>({...x,phone:val,country_code:meta?.countryCode||x.country_code}))} placeholder="Phone (optional)"/>
    <CountrySelect value={pf.country_code} onChange={cc=>setPf(x=>({...x,country_code:cc}))}/>
    <LanguageSelect value={pf.preferred_language} onChange={pl=>setPf(x=>({...x,preferred_language:pl}))}/>
    <select value={pf.kind} onChange={e=>setPf({...pf,kind:e.target.value})}><option value="leader">Leader</option><option value="member">Member</option><option value="visitor">Visitor</option></select>
   </div><button>Add person</button></form>

  <div className="card"><h3>People &amp; Leaders</h3><Scroll><table><thead><tr><th>Name</th><th>Role</th><th>Unit</th><th>Phone</th><th/></tr></thead><tbody>
   {d.people.map(x=><tr key={x.id}><td>{x.full_name} <FlagLangBadge countryCode={x.country_code||'ZM'} lang={x.preferred_language||'en'}/></td><td>{x.kind}</td><td>{x.unit}</td><td className="mono">{x.phone?formatPhoneDisplay(x.phone,x.country_code):'—'}</td>
    <td style={{display:'flex',gap:'.35rem',flexWrap:'wrap'}}>
     <select style={{width:'auto',padding:'.2rem'}} value={x.kind} onChange={e=>act('/api/dev/users',{target:'person',a:'update',id:x.id,branch_id:x.branch_id,full_name:x.full_name,address:x.address,phone:x.phone,country_code:x.country_code,preferred_language:x.preferred_language,kind:e.target.value,notes:x.notes})}>
      <option value="member">member</option><option value="visitor">visitor</option><option value="leader">leader</option></select>
     <button className="danger" style={small} onClick={()=>window.confirm('Delete person?')&&act('/api/dev/users',{target:'person',a:'delete',id:x.id})}>Delete</button>
    </td></tr>)}</tbody></table></Scroll></div>

  <div className="card"><h3>Developer accounts</h3>
   <Scroll><table><thead><tr><th>Name</th><th>Username</th><th>Active</th><th/></tr></thead><tbody>
    {d.devAccounts.map(a=><tr key={a.id}><td>{a.full_name}</td><td>@{a.username}</td><td>{a.active?'Yes':'No'}{a.locked&&<> · <span className="badge">LOCKED</span></>}</td>
     <td style={{display:'flex',gap:'.35rem',flexWrap:'wrap'}}>
      {a.locked&&<button style={small} onClick={()=>act('/api/dev/users',{target:'unlock',ident:'d:'+a.username.toLowerCase()})}>Unlock</button>}
      <button className="ghost" style={small} onClick={()=>act('/api/dev/users',{target:'dev',a:'toggle',id:a.id})}>{a.active?'Disable':'Enable'}</button>
     </td></tr>)}</tbody></table></Scroll>
   <form onSubmit={async e=>{e.preventDefault();const r=await act('/api/dev/password',{password:devPw});if(r)setDevPw('')}} style={{marginTop:'.8rem'}}>
    <input type="password" minLength={10} placeholder="New developer password (10+)" value={devPw} onChange={e=>setDevPw(e.target.value)} required/>
    <button className="ghost">Change my password</button></form></div></>;
}

function SettingsTab(){
 const [d,setD]=useState(null),[msg,setMsg]=useState(''),[err,setErr]=useState('');
 const [newKey,setNewKey]=useState(''),[newVal,setNewVal]=useState('{}');
 const [bu,setBu]=useState({name:'',kind:'branch',parent_id:'',country_code:'ZM',currency_code:'ZMW',default_lang:'en',momo_number:''});
 const load=useCallback(async()=>{try{setD(await api('/api/dev/settings'));setErr('')}catch(x){setErr(x.message)}},[]);
 useEffect(()=>{load()},[load]);
 const act=useAct(setMsg,load);
 if(!d)return <Loading err={err}/>;
 return <><Msg m={msg}/>
  <div className="card"><h3>Settings CRUD</h3>
   {d.settings.map(s=><SettingRow key={s.key+JSON.stringify(s.value)} s={s} act={act}/>)}
   <form onSubmit={async e=>{e.preventDefault();try{JSON.parse(newVal)}catch{setMsg('Error: Invalid JSON');return}
    const r=await act('/api/dev/settings',{target:'setting',a:'save',key:newKey,value:newVal});if(r){setNewKey('');setNewVal('{}')}}}>
    <h4>Add setting</h4><input placeholder="Key" value={newKey} onChange={e=>setNewKey(e.target.value)} required/>
    <textarea style={taStyle} value={newVal} onChange={e=>setNewVal(e.target.value)} required/><button>Save setting</button></form></div>
  <div className="card"><h3>Church units CRUD</h3>
   <form onSubmit={async e=>{e.preventDefault();const r=await act('/api/dev/settings',{target:'branch',a:'create',...bu});if(r)setBu({name:'',kind:'branch',parent_id:'',country_code:'ZM',currency_code:'ZMW',default_lang:'en',momo_number:''})}}>
    <div className="grid"><input placeholder="Unit name" value={bu.name} onChange={e=>setBu({...bu,name:e.target.value})} required/>
     <select value={bu.kind} onChange={e=>setBu({...bu,kind:e.target.value})}><option value="center">Centre</option><option value="branch">Branch</option><option value="fellowship">Fellowship</option></select>
     <select value={bu.parent_id} onChange={e=>setBu({...bu,parent_id:e.target.value})}><option value="">No parent</option>{d.branches.map(b=><option key={b.id} value={b.id}>{b.label}</option>)}</select>
     <CountrySelect value={bu.country_code} onChange={cc=>setBu(x=>({...x,country_code:cc,currency_code:allCountryOf(cc).currency}))}/>
     <LanguageSelect value={bu.default_lang} onChange={dl=>setBu(x=>({...x,default_lang:dl}))}/>
     <input placeholder="MoMo number (optional)" value={bu.momo_number} onChange={e=>setBu({...bu,momo_number:e.target.value})}/></div><button>Add unit</button></form>
   <Scroll><table><thead><tr><th>Label</th><th>Kind</th><th>Parent ID</th><th/></tr></thead><tbody>
    {d.branches.map(b=><tr key={b.id}><td>{b.label} <FlagLangBadge countryCode={b.country_code||'ZM'} lang={b.default_lang||'en'}/></td><td>{b.kind}</td><td>{b.parent_id||'—'}</td>
     <td style={{display:'flex',gap:'.35rem'}}><button className="ghost" style={small} onClick={()=>{const n=window.prompt('Unit name:',b.name);if(n)act('/api/dev/settings',{target:'branch',a:'update',id:b.id,name:n,kind:b.kind,parent_id:b.parent_id,country_code:b.country_code,currency_code:b.currency_code,default_lang:b.default_lang,momo_number:b.momo_number})}}>Rename</button>
      {!b.is_main&&<button className="danger" style={small} onClick={()=>window.confirm('Delete unit?')&&act('/api/dev/settings',{target:'branch',a:'delete',id:b.id})}>Delete</button>}</td></tr>)}</tbody></table></Scroll></div></>;
}
function SettingRow({s,act}){const [v,setV]=useState(JSON.stringify(s.value,null,2));
 return <form onSubmit={e=>{e.preventDefault();try{JSON.parse(v)}catch{return}act('/api/dev/settings',{target:'setting',a:'save',key:s.key,value:v})}} style={{marginBottom:'1rem'}}>
  <b>{s.key}</b><textarea style={taStyle} value={v} onChange={e=>setV(e.target.value)}/>
  <div style={{display:'flex',gap:'.5rem'}}><button style={{width:'auto'}}>Save {s.key}</button>
   {s.key!=='profile'&&s.key!=='features'&&<button type="button" className="danger" style={{width:'auto'}} onClick={()=>act('/api/dev/settings',{target:'setting',a:'delete',key:s.key})}>Delete</button>}</div></form>}

function DataTab(){
 const [tbl,setTbl]=useState('offerings'),[d,setD]=useState(null),[msg,setMsg]=useState(''),[err,setErr]=useState('');
 const [rowJson,setRowJson]=useState('{}'),[editId,setEditId]=useState('');
 const load=useCallback(async()=>{try{setD(await api('/api/dev/data?table='+tbl));setErr('')}catch(x){setErr(x.message)}},[tbl]);
 useEffect(()=>{load()},[load]);
 const act=useAct(setMsg,load);
 if(!d)return <Loading err={err}/>;
 const save=async e=>{e.preventDefault();let parsed;try{parsed=JSON.parse(rowJson)}catch{setMsg('Error: Invalid JSON');return}
  const r=await act('/api/dev/data',editId?{table:tbl,a:'update',id:editId,row:parsed}:{table:tbl,a:'create',row:parsed});
  if(r){setEditId('');setRowJson('{}')}};
 return <><Msg m={msg}/>
  <div className="card"><h3>Data CRUD</h3>
   <select value={tbl} onChange={e=>{setTbl(e.target.value);setEditId('');setRowJson('{}')}}>{d.tables.map(t=><option key={t} value={t}>{t}</option>)}</select>
   <form onSubmit={save} style={{marginTop:'.6rem'}}><label className="muted">{editId?`Editing row #${editId}`:'Insert new row (JSON)'}</label>
    <textarea style={taStyle} value={rowJson} onChange={e=>setRowJson(e.target.value)}/>
    <div style={{display:'flex',gap:'.5rem'}}><button style={{width:'auto'}}>{editId?'Update row':'Insert row'}</button>
     {editId&&<button type="button" className="ghost" style={{width:'auto'}} onClick={()=>{setEditId('');setRowJson('{}')}}>Cancel</button>}</div></form></div>
  <div className="card"><h3>{tbl} ({d.rows.length})</h3>
   <Scroll><table><thead><tr><th>ID</th><th>JSON</th><th/></tr></thead><tbody>
    {d.rows.map((r,i)=><tr key={r.id||i}><td>{r.id??i+1}</td><td style={{fontFamily:'monospace',fontSize:'.78rem',wordBreak:'break-all'}}>{JSON.stringify(r)}</td>
     <td style={{display:'flex',gap:'.3rem'}}>
      {r.id!=null&&<button className="ghost" style={small} onClick={()=>{setEditId(String(r.id));const c={...r};delete c.id;setRowJson(JSON.stringify(c,null,2))}}>Edit</button>}
      {r.id!=null&&<button className="danger" style={small} onClick={()=>window.confirm('Delete row?')&&act('/api/dev/data',{table:tbl,a:'delete',id:r.id})}>Delete</button>}
     </td></tr>)}</tbody></table></Scroll></div></>;
}

function ChurchTab({units,onUnitsChange}){
 const [unitId,setUnitId]=useState('');
 const [sub,setSub]=useState('overview');
 const [me,setMe]=useState(null),[err,setErr]=useState('');
 const loadMe=useCallback(async()=>{try{setMe(await api('/api/admin/me'+(unitId?'?unit_id='+encodeURIComponent(unitId):'')));setErr('')}catch(x){setErr(x.message)}},[unitId]);
 useEffect(()=>{loadMe()},[loadMe]);
 const activeTab=me?.tabs?.includes(sub)?sub:(me?.tabs?.[0]||'overview');
 const refresh=()=>{loadMe();onUnitsChange?.()};
 return <>
  <div className="card">
   <h3>Church scope</h3>
   <select value={unitId} onChange={e=>{setUnitId(e.target.value);setSub('overview')}}>
    <option value="">Whole church (Super Admin)</option>
    {units.map(u=><option key={u.id} value={u.id}>{u.label}</option>)}
   </select>
   <p className="muted">{unitId?`Acting as Admin of ${me?.brand||me?.unit||'this unit'} (all privileges enabled; feature flags bypassed; actions logged in dev_audit).`:'Acting as Super Admin for the whole church (all privileges enabled; feature flags bypassed; actions logged in dev_audit).'}</p>
  </div>
  {!me?<Loading err={err}/>:<>
   <NavMenu subNav maxDesktop={5} items={me.tabs.map(k=>({key:k,label:ADMIN_LABEL[k],active:activeTab===k,onClick:()=>setSub(k)}))}/>
   <div key={(unitId||'all')+':'+activeTab}><AdminTabBody tab={activeTab} unitId={unitId} onChange={refresh}/></div>
  </>}
 </>;
}

function SmsTab(){
 const [d,setD]=useState(null),[msg,setMsg]=useState(''),[err,setErr]=useState('');
 const [to,setTo]=useState(''),[toCountry,setToCountry]=useState('ZM'),[text,setText]=useState('Kingdom Heralds International: Test SMS from Developer Console.');
 const load=useCallback(async()=>{try{setD(await api('/api/dev/sms'));setErr('')}catch(x){setErr(x.message)}},[]);
 useEffect(()=>{load()},[load]);
 const act=useAct(setMsg,load);
 if(!d)return <Loading err={err}/>;
 const sendTest=async e=>{e.preventDefault();await act('/api/dev/sms',{to,country_code:toCountry,message:text})};
 return <><Msg m={msg}/>
  <form className="card" onSubmit={sendTest}>
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.5rem',flexWrap:'wrap'}}>
    <h3 style={{margin:0}}>Africa&apos;s Talking SMS — {d.enabled?'ON':'OFF'} ({d.sandbox?'Sandbox':'Live'})</h3>
    <span className="badge">Sender ID: {d.senderId||(d.senderIdEnabled?'KHI':'+260000000')}</span>
   </div>
   <p className="muted">Env status: {d.configured?'AT credentials configured':'AT_USERNAME / AT_API_KEY missing'}. Numbers are normalised to strict international E.164 (+CountryCode...).</p>
   {(d.countryRegistry||[]).length>0&&<div style={{display:'flex',gap:'.4rem',flexWrap:'wrap',marginBottom:'.65rem'}}>
    {d.countryRegistry.map(c=><span key={c.country} className={'tag '+(c.status.includes('Pending')?'leader':'digital')} title={c.carrier}>{c.flag} {c.country}: {d.senderIdEnabled?c.senderId:'Numeric'} ({c.status})</span>)}
   </div>}
   <InternationalPhoneInput value={to} countryCode={toCountry} onCountryChange={setToCountry} onChange={(val,meta)=>{setTo(val);if(meta?.countryCode)setToCountry(meta.countryCode)}} placeholder="Test recipient phone (e.g. 0971234567)" required/>
   <textarea rows={2} placeholder="Test SMS message" value={text} onChange={e=>setText(e.target.value)} required/>
   <button style={{width:'auto'}}>Send test SMS</button>
  </form>
  <div className="card"><h3>SMS &amp; Email Dispatch Log ({d.rows.length})</h3>
   <Scroll><table><thead><tr><th>Time</th><th>Sender ID</th><th>Channel</th><th>Lang</th><th>Kind</th><th>Recipient</th><th>Status</th><th>Cost</th><th>Message</th></tr></thead><tbody>
    {!d.rows.length?<tr><td colSpan={9} className="muted">No SMS messages sent yet.</td></tr>:d.rows.map(r=><tr key={r.id}>
     <td>{when(r.created_at)}</td>
     <td><span className="badge">{r.sender_id||(d.senderIdEnabled?'KHI':'+260000000')}</span></td>
     <td><span className="tag">{r.channel||'sms'}</span></td>
     <td><span className="curr-tag">{String(r.lang||'en').toUpperCase()}</span></td>
     <td><span className="tag">{r.kind}</span></td><td style={{fontFamily:'monospace'}}>{formatPhoneDisplay(r.to_phone)}</td>
     <td><span className={'tag '+(r.ok?'digital':'physical')}>{r.status}</span>{r.error&&!r.ok&&<div className="muted">{r.error}</div>}</td>
     <td>{r.cost||'—'}</td><td>{r.message}</td>
    </tr>)}
   </tbody></table></Scroll>
  </div>
 </>;
}

const TABS=[['flags','Flags & Stubs'],['users','Users & Roles'],['settings','Settings & Units'],['data','Data'],['sms','SMS'],['church','Church']];
export function DevHome(){
 const [sp,setSp]=useSearchParams(),nav=useNavigate(),[me,setMe]=useState(null),[fail,setFail]=useState(false),[pw1,setPw1]=useState(''),[pw2,setPw2]=useState(''),[pwErr,setPwErr]=useState(''),[pwBusy,setPwBusy]=useState(false);
 const loadMe=useCallback(()=>{api('/api/dev/me').then(setMe).catch(()=>setFail(true))},[]);
 useEffect(()=>{loadMe()},[loadMe]);
 if(fail)return <NotFound/>;
 if(!me)return <p className="muted" style={{padding:'2rem'}}>Loading…</p>;
 const logout=async()=>{await api('/api/dev/logout',{}).catch(()=>{});nav('/')};
 const savePermPw=async ev=>{ev.preventDefault();setPwErr('');
  if(pw1.length<10){setPwErr('Password must be at least 10 characters.');return}
  if(pw1!==pw2){setPwErr('The two passwords do not match.');return}
  setPwBusy(true);
  try{await api('/api/dev/password',{password:pw1,confirm:pw2});setPw1('');setPw2('');await loadMe()}
  catch(x){setPwErr(x.message)}
  finally{setPwBusy(false)}};
 if(me.dev?.must_change_password)return <div style={{minHeight:'80vh',display:'grid',placeItems:'center',padding:'1rem'}}>
  <form onSubmit={savePermPw} className="card login-box">
   <BrandLogo center sub="Developer"/>
   <h2>Set Your Permanent Password</h2>
   <p className="muted">Choose a permanent password (minimum 10 characters) before opening the Developer dashboard.</p>
   {pwErr&&<p className="err">{pwErr}</p>}
   <input name="pw" type="password" minLength={10} placeholder="New permanent password (10+ characters)" value={pw1} onChange={ev=>setPw1(ev.target.value)} required autoFocus/>
   <input name="pw2" type="password" minLength={10} placeholder="Confirm permanent password" value={pw2} onChange={ev=>setPw2(ev.target.value)} required/>
   <button disabled={pwBusy}>{pwBusy?'Saving…':'Save Permanent Password'}</button>
   <button type="button" className="ghost" onClick={logout}>Sign out</button>
  </form>
 </div>;
 const tab=TABS.some(t=>t[0]===sp.get('p'))?sp.get('p'):'flags';
 return <><header><div style={{display:'flex',alignItems:'center',gap:'.6rem',flexWrap:'wrap',minWidth:0,maxWidth:'100%'}}><BrandLogo sub="Developer"/> <span className="muted">· {me.dev.full_name}</span></div>
  <NavMenu items={TABS.map(([k,l])=>({key:k,label:l,active:tab===k,onClick:()=>setSp({p:k})}))} maxDesktop={4} onLogout={logout}/></header>
  <main key={tab}>{tab==='flags'&&<FlagsTab units={me.units}/>}{tab==='users'&&<UsersTab/>}{tab==='settings'&&<SettingsTab/>}{tab==='data'&&<DataTab/>}{tab==='sms'&&<SmsTab/>}{tab==='church'&&<ChurchTab units={me.units} onUnitsChange={loadMe}/>}</main></>;
}
