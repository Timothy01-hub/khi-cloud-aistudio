import {useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {HashRouter} from 'react-router-dom';
import {MemberRoutes,SecretaryRoutes,AdminRoutes,DevRoutes} from './routes.jsx';
import {BrandLogo} from './ui.jsx';
import {I18nProvider,LangSwitcher} from './i18n.jsx';
// Preview build: runs on the in-browser demo backend (see mockapi.js). Address looks like  #/member/  #/secretary/  #/admin/
const APPS=['member','secretary','admin','superadmin','dev'];
const parseApp=()=>{const seg=location.hash.split('/')[1];return APPS.includes(seg)?seg:''};
const CRED={member:'Phone 0971234567 · password demo1234',secretary:'Username sec1 (Main) or sec2 (Assistant) · password demo1234',admin:'Username admin (City Centre, all privileges) or nipaadmin (Nipa only, limited) · password demo1234',superadmin:'Username super · password demo1234'};
function PreviewRoot(){
 const [app,setApp]=useState(parseApp);
 const [rev,setRev]=useState(0);
 useEffect(()=>{
  const sync=()=>{setApp(parseApp());setRev(r=>r+1)};
  window.addEventListener('hashchange',sync);
  window.addEventListener('khi-role-switched',sync);
  return()=>{window.removeEventListener('hashchange',sync);window.removeEventListener('khi-role-switched',sync)};
 },[]);
 const go=a=>{location.hash='/'+a+'/';setApp(a);setRev(r=>r+1)};
 const Launcher=()=><div className="login"><div className="card login-box" style={{maxWidth:460}}>
  <div style={{display:'flex',justifyContent:'flex-end',marginBottom:'.35rem'}}><LangSwitcher compact/></div>
  <BrandLogo center sub="Raising True Christians who Impact Nations with God's Kingdom"/><h3>App preview</h3>
  <p className="muted">Click through all three apps. This preview uses sample data that lives only in your browser, and resets when you reload.</p>
  {[['member','Member app'],['secretary','Secretary app'],['admin','Admin app (one church)'],['superadmin','Super Admin app (everything)']].map(([a,t])=><div key={a}><button onClick={()=>go(a)}>{t}</button><p className="muted">{CRED[a]}</p></div>)}</div></div>;
 const Bar=()=><div style={{background:'#2b2090',padding:'.4rem 1rem',fontSize:'.8rem',display:'flex',justifyContent:'space-between',gap:'1rem',flexWrap:'wrap'}}><span>Preview · sample data · {CRED[app]||''}</span><a href="#" onClick={e=>{e.preventDefault();location.hash='';setApp('');setRev(r=>r+1)}}>Switch app</a></div>;
 return <I18nProvider>{app?<>{app!=='dev'&&<Bar/>}<HashRouter basename={'/'+app} key={app+'-'+rev}>{app==='dev'?<DevRoutes/>:app==='member'?<MemberRoutes/>:app==='secretary'?<SecretaryRoutes/>:<AdminRoutes app={app}/>}</HashRouter></>:<Launcher/>}</I18nProvider>;
}
createRoot(document.getElementById('root')).render(<PreviewRoot/>);

