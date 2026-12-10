(function(){
'use strict';
const $=s=>document.querySelector(s),esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let all=[],filtered=[],map=null,markers=[],selected=null,userLocated=false,userMarker=null,userPosition=null; const cityFallback=[31.9364,49.3039];
function token(){const m=window.KanoonApp&&KanoonApp.session&&KanoonApp.session.getMember();return m&&m.token||''}
function avatar(m){return m.imageUrl?'<img src="'+esc(m.imageUrl)+'" alt="">':'<span>م</span>'}
function initMap(){
 if(!window.L){$('#mosqueMap').innerHTML='<div class="md-empty">نقشه بارگذاری نشد؛ فهرست مساجد همچنان قابل استفاده است.</div>';return}
 map=L.map('mosqueMap',{scrollWheelZoom:false}).setView(cityFallback,12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
  // درخواست مجوز از مرورگر؛ در صورت رد مجوز، نقشه روی محدوده مسجدسلیمان می‌ماند.
  if(navigator.geolocation){
    navigator.geolocation.getCurrentPosition(function(pos){
      userLocated=true;
      userPosition=[pos.coords.latitude,pos.coords.longitude];
      map.setView(userPosition,14);
      if(userMarker)map.removeLayer(userMarker);
      userMarker=L.circleMarker(userPosition,{radius:9,color:'#fff',weight:3,fillColor:'#2a9b8d',fillOpacity:1}).addTo(map).bindTooltip('موقعیت فعلی شما',{permanent:false,direction:'top'});
      const note=document.querySelector('.md-map-note');
      if(note)note.textContent='موقعیت تقریبی تو روی نقشه نمایش داده شد · © OpenStreetMap';
    },function(){
      map.setView(cityFallback,12);
      const note=document.querySelector('.md-map-note');
      if(note)note.textContent='موقعیت دریافت نشد؛ محدوده مسجدسلیمان نمایش داده می‌شود · © OpenStreetMap';
    },{enableHighAccuracy:false,timeout:9000,maximumAge:60000});
  }
}
function drawMarkers(){
 markers.forEach(x=>map&&map.removeLayer(x));markers=[];
 if(!map)return;
 filtered.forEach(m=>{if(m.latitude==null||m.longitude==null||!isFinite(m.latitude)||!isFinite(m.longitude))return;
 const color=/^#[0-9a-f]{6}$/i.test(m.themeColor||'')?m.themeColor:'#176b67';
 const pinFace=m.imageUrl?'<img src="'+esc(m.imageUrl)+'" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%">':'<span style="display:block;color:white;font-size:14px;font-weight:900;text-align:center;line-height:34px">م</span>';const icon=L.divIcon({className:'',html:'<div style="width:38px;height:38px;border:3px solid white;border-radius:50%;background:'+color+';box-shadow:0 2px 9px #173b6070;overflow:hidden">'+pinFace+'</div>',iconSize:[38,38],iconAnchor:[19,19]});
 const marker=L.marker([m.latitude,m.longitude],{icon}).addTo(map);marker.bindTooltip(esc(m.name),{direction:'top'});marker.on('click',()=>openDetail(m));markers.push(marker);
 });
 if(userLocated&&userPosition){map.setView(userPosition,14);if(userMarker&&!map.hasLayer(userMarker))userMarker.addTo(map)}else if(markers.length){const group=L.featureGroup(markers);map.fitBounds(group.getBounds().pad(.18),{maxZoom:14})}else{map.setView(cityFallback,12)}
}
function renderList(){
 const box=$('#mosqueList');$('#mosqueCount').textContent=filtered.length+' مسجد';
 if(!filtered.length){box.innerHTML='<div class="md-empty">مسجدی با این مشخصات پیدا نشد.<br>نام شهر یا مسجد را کوتاه‌تر جستجو کن.</div>';drawMarkers();return}
 box.innerHTML=filtered.map(m=>'<article class="md-card" data-id="'+esc(m.id)+'"><div class="md-avatar" style="background:'+esc(m.themeColor||'#176b67')+'">'+avatar(m)+'</div><div class="md-card-info"><b>'+esc(m.name)+'</b><small>'+esc([m.city,m.province].filter(Boolean).join('، '))+'<br>'+esc(m.address||'نشانی ثبت نشده')+'</small></div><svg viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg></article>').join('');
 box.querySelectorAll('[data-id]').forEach(el=>el.addEventListener('click',()=>openDetail(all.find(m=>m.id===el.dataset.id))));
 drawMarkers();
}
function filter(){const q=$('#mosqueSearch').value.trim().toLocaleLowerCase('fa');filtered=all.filter(m=>[m.name,m.address,m.city,m.province].join(' ').toLocaleLowerCase('fa').includes(q));renderList()}
function openDetail(m){
 if(!m)return;selected=m;
 $('#mosqueDetail').innerHTML='<div class="md-detail-cover"><div class="md-avatar" style="background:'+esc(m.themeColor||'#176b67')+'">'+avatar(m)+'</div><div><h2>'+esc(m.name)+'</h2><p>'+esc([m.city,m.province].filter(Boolean).join('، '))+'</p></div></div><p class="md-detail-text">'+esc(m.description||'اطلاعات بیشتری برای این مسجد ثبت نشده است.')+'</p><div class="md-detail-address"><span>⌖</span><span>'+esc(m.address||'نشانی ثبت نشده')+'</span></div><button class="md-primary" id="requestMosqueJoin">ورود به پنل این مسجد</button><div class="md-status" id="mosqueJoinStatus" hidden></div>';
 $('#mosqueModal').classList.add('open');
 $('#requestMosqueJoin').addEventListener('click',sendRequest);
}
async function sendRequest(){
 const b=$('#requestMosqueJoin'),status=$('#mosqueJoinStatus');if(!selected)return;
 if(!token()){location.href='login.html?return='+encodeURIComponent('mosques.html');return;}
 b.disabled=true;b.textContent='در حال ورود…';
 try{await KanoonApp.api.post({action:'selectMosquePortal',token:token(),mosqueId:selected.id});var required=new URLSearchParams(location.search).get('required')==='1';location.href='mosque-portal.html'+(required?'?required=1':'');}
 catch(e){status.hidden=false;status.textContent=e.message||'ورود به پنل انجام نشد';b.disabled=false;b.textContent='تلاش دوباره'}
}

async function loadMyMemberships(){
 const box=$('#myMosqueMemberships');if(!box)return;if(!token()){box.style.display='none';return}
 try{const r=await KanoonApp.api.post({action:'listMyMosqueMemberships',token:token()});const items=r.items||[];if(!items.length){box.style.display='none';return}
 box.style.display='block';box.innerHTML='<div style="margin:12px 1px 8px;font-size:12px;font-weight:900;color:var(--md-ink)">وضعیت عضویت‌های من</div>'+items.map(x=>{const status=x.mosqueActive===false?'مسجد غیرفعال':(x.status==='تأیید شد'?'عضویت فعال':(x.status==='رد شد'?'درخواست رد شده':'در انتظار بررسی'));const color=x.mosqueActive===false?'#ad4a40':(x.status==='تأیید شد'?'#21834d':(x.status==='رد شد'?'#ad4a40':'#9a7427'));return '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;margin-top:7px;padding:11px;border:1px solid var(--md-line);border-radius:13px;background:var(--md-surface,#fff);font-size:10px"><b>'+esc(x.mosque&&x.mosque.name||'مسجد')+'</b><span style="color:'+color+';font-weight:800">'+status+'</span></div>'}).join('');
 }catch(e){box.style.display='none'}
}
function finishMapLoading(message){const wrap=$('#mosqueMapWrap'),veil=$('#mosqueMapLoading');if(message&&veil){veil.querySelector('b').textContent='بارگذاری نقشه ناموفق بود';veil.querySelector('small').textContent=message}if(map){requestAnimationFrame(()=>{map.invalidateSize(true);requestAnimationFrame(()=>{if(veil)veil.hidden=true;if(wrap)wrap.classList.remove('is-loading')})})}else if(veil)veil.hidden=true}
async function load(){
 try{const r=await KanoonApp.api.get({action:'listMosquesPublic'});all=Array.isArray(r.items)?r.items:[];filtered=all.slice();renderList();finishMapLoading();}
 catch(e){$('#mosqueList').innerHTML='<div class="md-empty">دریافت اطلاعات مساجد ناموفق بود.<br>'+esc(e.message)+'</div>';$('#mosqueCount').textContent='خطا در دریافت اطلاعات';finishMapLoading('فهرست مساجد دریافت نشد؛ دوباره تلاش کن')}
}
function start(){
 initMap();$('#mosqueSearch').addEventListener('input',filter);
 $('#mosqueSearchClear').addEventListener('click',()=>{$('#mosqueSearch').value='';filter()});
 $('#mosqueModalClose').addEventListener('click',()=>$('#mosqueModal').classList.remove('open'));
 $('#mosqueModal').addEventListener('click',e=>{if(e.target.id==='mosqueModal')$('#mosqueModal').classList.remove('open')});
 load();
 loadMyMemberships();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();