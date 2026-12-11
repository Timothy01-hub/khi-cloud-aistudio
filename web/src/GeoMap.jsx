import {useEffect,useMemo,useRef,useState} from 'react';
let _L=null;
async function getLeaflet(){
 if(typeof window==='undefined'||typeof document==='undefined')return null;
 if(!_L){
  try{
   const m=await import('leaflet');
   _L=m?.default||m;
  }catch{return null}
 }
 return _L;
}

export const LUSAKA_CENTER=[-15.4167,28.2833];
export const ZAMBIA_BOUNDS=[[-18.1,21.9],[-8.1,33.8]];
export const inZambia=(lat,lng)=>Number.isFinite(lat)&&Number.isFinite(lng)&&lat>=-18.08&&lat<=-8.22&&lng>=21.99&&lng<=33.71;

export const LUSAKA_VENUE_PRESETS=[
 {key:'city_center',label:'CITY CENTER (HQ)',location:'CITY CENTER · Lusaka HQ, Independence Ave',lat:-15.4167,lng:28.2833},
 {key:'nipa_main',label:'NIPA-MAIN CAMPUS FELLOWSHIP',location:'NIPA Main Campus, Dunelm Rd / Great East Rd, Lusaka',lat:-15.4148,lng:28.2886},
 {key:'nipa_burma',label:'NIPA- BURMA CAMPUS FELLOWSHIP',location:'NIPA Burma Road Campus, Lusaka',lat:-15.4265,lng:28.2994}
];

export const LUSAKA_ORIGIN_LANDMARKS=[
 {key:'lusaka_centre',label:'Lusaka City Centre',lat:-15.4167,lng:28.2833},
 {key:'cairo_rd',label:'Cairo Road, Lusaka',lat:-15.4182,lng:28.2821},
 {key:'eastpark',label:'EastPark Mall, Lusaka',lat:-15.3941,lng:28.3168},
 {key:'levy',label:'Levy Junction Mall, Lusaka',lat:-15.4085,lng:28.2806}
];

export function haversineKm(lat1,lng1,lat2,lng2){
 const R=6371,rad=d=>(d*Math.PI)/180;
 const dLat=rad(lat2-lat1),dLng=rad(lng2-lng1);
 const a=Math.sin(dLat/2)**2+Math.cos(rad(lat1))*Math.cos(rad(lat2))*(Math.sin(dLng/2)**2);
 return 2*R*Math.asin(Math.min(1,Math.sqrt(a)));
}

export function bearingInfo(lat1,lng1,lat2,lng2){
 const rad=d=>(d*Math.PI)/180,deg=r=>(r*180)/Math.PI;
 const φ1=rad(lat1),φ2=rad(lat2),Δλ=rad(lng2-lng1);
 const y=Math.sin(Δλ)*Math.cos(φ2);
 const x=Math.cos(φ1)*Math.sin(φ2)-Math.sin(φ1)*Math.cos(φ2)*Math.cos(Δλ);
 const br=(deg(Math.atan2(y,x))+360)%360;
 const dirs=['North','Northeast','East','Southeast','South','Southwest','West','Northwest'];
 const cardinal=dirs[Math.round(br/45)%8];
 return{deg:Math.round(br),cardinal};
}

export function estimateEtas(km){
 const driveMins=Math.max(1,Math.round((km/30)*60));
 const walkMins=Math.max(1,Math.round((km/4.8)*60));
 return{driveMins,walkMins};
}

export function googleMapsDirUrl(destLat,destLng,origLat=null,origLng=null){
 const dest=`${Number(destLat).toFixed(6)},${Number(destLng).toFixed(6)}`;
 if(Number.isFinite(origLat)&&Number.isFinite(origLng)){
  return`https://www.google.com/maps/dir/?api=1&origin=${origLat.toFixed(6)},${origLng.toFixed(6)}&destination=${dest}&travelmode=driving`;
 }
 return`https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=driving`;
}

function makeVenueIcon(L,label='Venue'){
 return L.divIcon({
  className:'khi-pin-wrap',
  iconSize:[30,38],
  iconAnchor:[15,36],
  popupAnchor:[0,-32],
  html:`<svg width="30" height="38" viewBox="0 0 30 38" xmlns="http://www.w3.org/2000/svg" aria-label="${String(label).replace(/"/g,'')}">
   <path d="M15 2C8.4 2 3 7.4 3 14c0 9.4 12 22 12 22s12-12.6 12-22C27 7.4 21.6 2 15 2z" fill="#171263" stroke="#38BDF8" stroke-width="2.5"/>
   <circle cx="15" cy="14" r="5" fill="#FFFFFF"/>
  </svg>`
 });
}

function makeUserIcon(L){
 return L.divIcon({
  className:'khi-user-wrap',
  iconSize:[20,20],
  iconAnchor:[10,10],
  popupAnchor:[0,-10],
  html:'<div class="khi-user-dot" title="Your location"></div>'
 });
}

function createOsmMap(L,el,center=LUSAKA_CENTER,zoom=14){
 if(typeof window==='undefined'||!L||!el||typeof L?.map!=='function')return null;
 try{
  const m=L.map(el,{minZoom:6,maxZoom:19,zoomControl:true}).setView(center,zoom);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap contributors'}).addTo(m);
  setTimeout(()=>{try{m.invalidateSize()}catch{}},80);
  return m;
 }catch{return null}
}

export function GeoPicker({lat,lng,onPick,onPreset,countryCode='ZM'}){
 const boxRef=useRef(null);
 const mapRef=useRef(null);
 const pinRef=useRef(null);
 const leafletRef=useRef(null);
 const onPickRef=useRef(onPick);
 onPickRef.current=onPick;
 const [geoErr,setGeoErr]=useState('');
 const [geoBusy,setGeoBusy]=useState(false);

 const parsedLat=lat!==''&&lat!=null&&!Number.isNaN(parseFloat(lat))?parseFloat(lat):null;
 const parsedLng=lng!==''&&lng!=null&&!Number.isNaN(parseFloat(lng))?parseFloat(lng):null;
 const latestCoordsRef=useRef({lat:parsedLat,lng:parsedLng});
 latestCoordsRef.current={lat:parsedLat,lng:parsedLng};

 useEffect(()=>{
  const el=boxRef.current;
  if(!el)return;
  let disposed=false,m=null;
  getLeaflet().then(L=>{
   if(disposed||!L||!el)return;
   leafletRef.current=L;
   const initLat=latestCoordsRef.current.lat,initLng=latestCoordsRef.current.lng;
   const initCenter=initLat!=null&&initLng!=null?[initLat,initLng]:LUSAKA_CENTER;
   m=createOsmMap(L,el,initCenter,initLat!=null?15:13);
   mapRef.current=m;
   if(!m)return;

   const placePin=(a,b,move=false)=>{
    if(pinRef.current){pinRef.current.setLatLng([a,b])}
    else{
     pinRef.current=L.marker([a,b],{draggable:true,icon:makeVenueIcon(L,'Selected Venue')}).addTo(m);
     pinRef.current.on('dragend',()=>{
      const pos=pinRef.current.getLatLng();
      if(countryCode==='ZM'&&!inZambia(pos.lat,pos.lng)){
       setGeoErr('Please pick a venue inside Zambia.');
       return;
      }
      setGeoErr('');
      onPickRef.current?.(pos.lat.toFixed(6),pos.lng.toFixed(6));
     });
    }
    if(move){try{m.setView([a,b],Math.max(m.getZoom(),15))}catch{}}
   };

   if(initLat!=null&&initLng!=null)placePin(initLat,initLng,false);
   m.on('click',e=>{
    const a=e.latlng.lat,b=e.latlng.lng;
    if(countryCode==='ZM'&&!inZambia(a,b)){
     setGeoErr('Please pick a venue inside Zambia.');
     return;
    }
    setGeoErr('');
    placePin(a,b,false);
    onPickRef.current?.(a.toFixed(6),b.toFixed(6));
   });
  });

  return()=>{disposed=true;pinRef.current=null;mapRef.current=null;try{m?.remove()}catch{}};
 },[countryCode]);

 useEffect(()=>{
  const m=mapRef.current,L=leafletRef.current;
  if(!m||!L)return;
  if(parsedLat!=null&&parsedLng!=null){
   if(countryCode==='ZM'&&!inZambia(parsedLat,parsedLng))return;
   if(pinRef.current){pinRef.current.setLatLng([parsedLat,parsedLng])}
   else{pinRef.current=L.marker([parsedLat,parsedLng],{draggable:true,icon:makeVenueIcon(L,'Selected Venue')}).addTo(m)}
   try{m.setView([parsedLat,parsedLng],Math.max(m.getZoom(),15))}catch{}
  }
 },[parsedLat,parsedLng,countryCode]);

 const applyPreset=p=>{
  setGeoErr('');
  onPick?.(p.lat.toFixed(6),p.lng.toFixed(6));
  onPreset?.(p);
 };

 const useMyGps=()=>{
  if(typeof navigator==='undefined'||!navigator.geolocation){
   setGeoErr('GPS location is not available on this device. Choose a Lusaka preset or click the map.');
   return;
  }
  setGeoBusy(true);
  setGeoErr('');
  navigator.geolocation.getCurrentPosition(
   pos=>{
    setGeoBusy(false);
    const a=pos.coords.latitude,b=pos.coords.longitude;
    if(countryCode==='ZM'&&!inZambia(a,b)){
     setGeoErr(`Your current GPS (${a.toFixed(4)}, ${b.toFixed(4)}) is outside Zambia. Choose a Lusaka preset or click the map.`);
     return;
    }
    onPick?.(a.toFixed(6),b.toFixed(6));
   },
   ()=>{
    setGeoBusy(false);
    setGeoErr('Location permission was denied or unavailable. Select a Lusaka venue preset or click directly on the map.');
   },
   {enableHighAccuracy:true,timeout:8000,maximumAge:10000}
  );
 };

 return <div className="geomap-picker">
  <div className="geomap-presets">
   <span className="muted" style={{fontSize:'.78rem',marginRight:'.25rem'}}>Quick Lusaka Pin:</span>
   {LUSAKA_VENUE_PRESETS.map(p=><button key={p.key} type="button" className="ghost geomap-chip" onClick={()=>applyPreset(p)}>📍 {p.label}</button>)}
   <button type="button" className="ghost geomap-chip" disabled={geoBusy} onClick={useMyGps}>{geoBusy?'Detecting GPS…':'📡 Use My Current Location'}</button>
  </div>
  {geoErr&&<p className="err" style={{margin:'.35rem 0',fontSize:'.82rem'}}>{geoErr}</p>}
  <div ref={boxRef} className="map geomap-canvas" role="region" aria-label="Interactive Lusaka venue map picker"/>
  <div className="geomap-coords-bar muted">
   {parsedLat!=null&&parsedLng!=null
    ?<span>Pinned coordinates: <b className="mono">{parsedLat.toFixed(6)}, {parsedLng.toFixed(6)}</b> · Drag pin or click map to adjust</span>
    :<span>Click anywhere on the Lusaka map or choose a quick preset above to pin the venue.</span>}
  </div>
 </div>;
}

export function GeoDirections({r,k}){
 const [open,setOpen]=useState(false);
 const [gpsState,setGpsState]=useState('idle'); // idle | locating | ready | fallback | denied
 const [origin,setOrigin]=useState(null); // {lat, lng, label, isFallback}
 const [routeData,setRouteData]=useState(null); // {distanceKm, durationMin, source:'osrm'|'direct', coords:[]}
 const [manualLat,setManualLat]=useState('');
 const [manualLng,setManualLng]=useState('');
 const [errMsg,setErrMsg]=useState('');

 const mapElRef=useRef(null);
 const mapObjRef=useRef(null);
 const leafletRef=useRef(null);
 const userMarkerRef=useRef(null);
 const routeLineRef=useRef(null);

 const destLat=r?.lat!=null?Number(r.lat):null;
 const destLng=r?.lng!=null?Number(r.lng):null;

 const detectGps=()=>{
  if(typeof navigator==='undefined'||!navigator.geolocation){
   setGpsState('denied');
   setErrMsg('GPS is unavailable on this browser. Pick a nearby Lusaka landmark below or enter coordinates to preview directions.');
   return;
  }
  setGpsState('locating');
  setErrMsg('');
  navigator.geolocation.getCurrentPosition(
   pos=>{
    const lat=Number(pos.coords.latitude.toFixed(6));
    const lng=Number(pos.coords.longitude.toFixed(6));
    setOrigin({lat,lng,label:'Your Live GPS Location',isFallback:false});
    setGpsState('ready');
   },
   ()=>{
    setGpsState('denied');
    setErrMsg('Location permission unavailable. Select a Lusaka starting landmark below or type your starting coordinates.');
   },
   {enableHighAccuracy:true,timeout:8000,maximumAge:15000}
  );
 };

 useEffect(()=>{
  if(!open||destLat==null||destLng==null)return;
  if(!origin)detectGps();
  let disposed=false,m=null;
  getLeaflet().then(L=>{
   if(disposed||!L||!mapElRef.current)return;
   leafletRef.current=L;
   m=createOsmMap(L,mapElRef.current,[destLat,destLng],14);
   mapObjRef.current=m;
   if(m){
    try{
     L.marker([destLat,destLng],{icon:makeVenueIcon(L,r.title||'Venue')}).addTo(m).bindPopup(`<b>${r.title||'Event Venue'}</b>${r.location?'<br/>'+r.location:''}`).openPopup();
    }catch{}
   }
  });
  return()=>{
   disposed=true;
   userMarkerRef.current=null;
   routeLineRef.current=null;
   mapObjRef.current=null;
   try{m?.remove()}catch{}
  };
 },[open,destLat,destLng]);

 useEffect(()=>{
  if(!open||!origin||destLat==null||destLng==null)return;
  const directKm=haversineKm(origin.lat,origin.lng,destLat,destLng);
  const {driveMins}=estimateEtas(directKm);
  setRouteData({distanceKm:directKm,durationMin:driveMins,source:'direct',coords:[[origin.lat,origin.lng],[destLat,destLng]]});

  const m=mapObjRef.current,L=leafletRef.current;
  if(m&&L){
   try{
    if(userMarkerRef.current)userMarkerRef.current.setLatLng([origin.lat,origin.lng]);
    else userMarkerRef.current=L.marker([origin.lat,origin.lng],{icon:makeUserIcon(L)}).addTo(m).bindPopup(origin.label||'You');
    if(routeLineRef.current)routeLineRef.current.remove();
    routeLineRef.current=L.polyline([[origin.lat,origin.lng],[destLat,destLng]],{color:'#38BDF8',weight:4,dashArray:'7 6'}).addTo(m);
    m.fitBounds(L.latLngBounds([[origin.lat,origin.lng],[destLat,destLng]]),{padding:[32,32]});
   }catch{}
  }

  let cancelled=false;
  const controller=typeof AbortController!=='undefined'?new AbortController():null;
  const timer=setTimeout(()=>controller?.abort(),5000);
  if(typeof fetch==='function'){
   fetch(`https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${destLng},${destLat}?overview=full&geometries=geojson`,{signal:controller?.signal})
    .then(res=>res.ok?res.json():null)
    .then(data=>{
     if(cancelled||!data?.routes?.[0])return;
     const rt=data.routes[0];
     const coords=(rt.geometry?.coordinates||[]).map(([x,y])=>[y,x]);
     const km=Number((rt.distance/1000).toFixed(2));
     const mins=Math.max(1,Math.round(rt.duration/60));
     setRouteData({distanceKm:km,durationMin:mins,source:'osrm',coords:coords.length?coords:[[origin.lat,origin.lng],[destLat,destLng]]});
     const mapInst=mapObjRef.current,Lf=leafletRef.current;
     if(mapInst&&Lf&&coords.length){
      try{
       if(routeLineRef.current)routeLineRef.current.remove();
       routeLineRef.current=Lf.polyline(coords,{color:'#38BDF8',weight:5}).addTo(mapInst);
       mapInst.fitBounds(routeLineRef.current.getBounds(),{padding:[28,28]});
      }catch{}
     }
    })
    .catch(()=>{})
    .finally(()=>clearTimeout(timer));
  }
  return()=>{cancelled=true;clearTimeout(timer);controller?.abort()};
 },[open,origin,destLat,destLng]);

 const metrics=useMemo(()=>{
  if(!origin||destLat==null||destLng==null)return null;
  const km=routeData?.distanceKm??haversineKm(origin.lat,origin.lng,destLat,destLng);
  const etas=estimateEtas(km);
  const br=bearingInfo(origin.lat,origin.lng,destLat,destLng);
  return{
   km:km.toFixed(km<10?2:1),
   driveMin:routeData?.durationMin??etas.driveMins,
   walkMin:etas.walkMins,
   cardinal:br.cardinal,
   deg:br.deg,
   source:routeData?.source||'direct'
  };
 },[origin,destLat,destLng,routeData]);

 if(destLat==null||destLng==null)return null;

 const pickFallback=lm=>{
  setErrMsg('');
  setGpsState('fallback');
  setOrigin({lat:lm.lat,lng:lm.lng,label:lm.label,isFallback:true});
 };

 const applyManual=e=>{
  e.preventDefault();
  const a=parseFloat(manualLat),b=parseFloat(manualLng);
  if(!Number.isFinite(a)||!Number.isFinite(b)||a<-90||a>90||b<-180||b>180){
   setErrMsg('Enter valid numeric Latitude and Longitude coordinates.');
   return;
  }
  setErrMsg('');
  setGpsState('fallback');
  setOrigin({lat:a,lng:b,label:`Custom Point (${a.toFixed(4)}, ${b.toFixed(4)})`,isFallback:true});
 };

 const gmUrl=googleMapsDirUrl(destLat,destLng,origin?.lat??null,origin?.lng??null);

 return <div className="geomap-directions">
  <button type="button" className="ghost" aria-expanded={open} onClick={()=>setOpen(o=>!o)}>
   {open?'Hide live map & directions':'📍 Get directions from my location'}
  </button>
  {open&&<div className="geomap-panel" id={'map-panel-'+k}>
   <div className="geomap-panel-head">
    <div>
     <b>{r.title}</b>
     {r.location&&<div className="muted" style={{fontSize:'.8rem'}}>{r.location}</div>}
    </div>
    <span className="mono muted" style={{fontSize:'.78rem'}}>{destLat.toFixed(4)}, {destLng.toFixed(4)}</span>
   </div>

   <div ref={mapElRef} id={'map-'+k} className="map geomap-canvas" role="region" aria-label={`Map directions to ${r.title}`}/>

   {gpsState==='locating'&&<div className="geomap-status">Detecting your live GPS location…</div>}
   {errMsg&&<p className="err" style={{margin:'.4rem 0',fontSize:'.82rem'}}>{errMsg}</p>}

   {origin&&metrics&&<div className="geomap-metrics" id={'info-'+k}>
    <div className="geomap-metric"><span>From</span><b>{origin.label}</b></div>
    <div className="geomap-metric"><span>Distance</span><b className="mono">{metrics.km} km</b></div>
    <div className="geomap-metric"><span>Drive ETA</span><b className="mono">~{metrics.driveMin} min</b></div>
    <div className="geomap-metric"><span>Walk ETA</span><b className="mono">~{metrics.walkMin} min</b></div>
    <div className="geomap-metric"><span>Compass Heading</span><b>{metrics.cardinal} ({metrics.deg}°)</b></div>
   </div>}

   {origin&&metrics&&<p className="muted" style={{margin:'.35rem 0',fontSize:'.83rem'}}>
    Route guidance: Head <b>{metrics.cardinal}</b> approx. <b className="mono">{metrics.km} km</b> from <b>{origin.label}</b> toward <b>{r.title}</b>{metrics.source==='osrm'?' (road route mapped)':' (direct route preview)'}.
   </p>}

   <div className="geomap-fallback">
    <div className="geomap-presets">
     <span className="muted" style={{fontSize:'.78rem'}}>Start from Lusaka landmark:</span>
     {LUSAKA_ORIGIN_LANDMARKS.map(lm=><button key={lm.key} type="button" className={'ghost geomap-chip'+(origin?.label===lm.label?' active':'')} onClick={()=>pickFallback(lm)}>{lm.label}</button>)}
     <button type="button" className="ghost geomap-chip" onClick={detectGps}>↻ Retry Live GPS</button>
    </div>
    <form className="geomap-manual" onSubmit={applyManual}>
     <input placeholder="Origin Lat (e.g. -15.4167)" aria-label="Origin Latitude" value={manualLat} onChange={e=>setManualLat(e.target.value)}/>
     <input placeholder="Origin Lng (e.g. 28.2833)" aria-label="Origin Longitude" value={manualLng} onChange={e=>setManualLng(e.target.value)}/>
     <button type="submit" className="ghost" style={{width:'auto',margin:0}}>Set Origin</button>
    </form>
   </div>

   <div className="geomap-actions">
    <a className="btn-link" href={gmUrl} target="_blank" rel="noopener noreferrer">🧭 Open in Google Maps Turn-by-Turn Navigation</a>
   </div>
  </div>}
 </div>;
}
