import {useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {HashRouter} from 'react-router-dom';
import {MemberRoutes,SecretaryRoutes,AdminRoutes,DevRoutes} from './routes.jsx';
import {I18nProvider} from './i18n.jsx';
// Preview build: runs on the in-browser demo backend (see mockapi.js). Address looks like  #/member/  #/secretary/  #/admin/
const APPS=['member','secretary','admin','superadmin','dev'];
const parseApp=()=>{const seg=location.hash.split('/')[1];return APPS.includes(seg)?seg:''};
if(!parseApp()&&typeof location!=='undefined')location.hash='#/member/';
function PreviewRoot(){
 const [app,setApp]=useState(()=>parseApp()||'member');
 const [rev,setRev]=useState(0);
 useEffect(()=>{
  const sync=()=>{
   const next=parseApp();
   if(!next){location.hash='#/member/';return}
   setApp(next);setRev(r=>r+1);
  };
  window.addEventListener('hashchange',sync);
  window.addEventListener('khi-role-switched',sync);
  return()=>{window.removeEventListener('hashchange',sync);window.removeEventListener('khi-role-switched',sync)};
 },[]);
 return <I18nProvider><HashRouter basename={'/'+app} key={app+'-'+rev}>{app==='dev'?<DevRoutes/>:app==='member'?<MemberRoutes/>:app==='secretary'?<SecretaryRoutes/>:<AdminRoutes app={app}/>}</HashRouter></I18nProvider>;
}
createRoot(document.getElementById('root')).render(<PreviewRoot/>);
