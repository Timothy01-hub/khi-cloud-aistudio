import {createRoot} from 'react-dom/client';
import {BrowserRouter} from 'react-router-dom';
import {MemberRoutes,SecretaryRoutes,AdminRoutes,DevRoutes} from './routes.jsx';
import {I18nProvider} from './i18n.jsx';

// One bundle, five isolated portal routes; '/' redirects directly to '/member/'.
const seg=location.pathname.split('/')[1],app=['member','secretary','admin','superadmin','dev'].includes(seg)?seg:'';
if(app){const m=document.querySelector('link[rel=manifest]');if(m)m.href=`/${app}/manifest.webmanifest`}
else{location.replace('/member/'+(location.pathname==='/'?location.search+location.hash:''))}

createRoot(document.getElementById('root')).render(
 app
  ?<I18nProvider><BrowserRouter basename={'/'+app}>{app==='dev'?<DevRoutes/>:app==='member'?<MemberRoutes/>:app==='secretary'?<SecretaryRoutes/>:<AdminRoutes app={app}/>}</BrowserRouter></I18nProvider>
  :null
);
