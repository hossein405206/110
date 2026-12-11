(function(){
'use strict';
const $=s=>document.querySelector(s),esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let mosques=[],proposals=[],map=null,pin=null,activeMosque='';
const token=()=>sessionStorage.getItem('coach_token')||'';
const api=()=>window.KanoonApp&&KanoonApp.api;
function msg(s,bad){const el=$('#mosqueFormStatus');if(el){el.textContent=s;el.style.color=bad?'#a53c33':'#52718c'}}
function call(action,data){return api().post(Object.assign({action:action,token:token()},data||{}))}
function auth(){
 if(!token()||sessionStorage.getItem('coach_master')!=='1'){location.replace('coach.html?return=network-admin.html');return false}
 return true;
}
function tab(name){
 document.querySelectorAll('.na-tabs [role="tab"]').forEach(button=>{
  const active=button.dataset.tab===name;
  button.classList.toggle('active',active);
  button.setAttribute('aria-selected',active?'true':'false');
  button.tabIndex=active?0:-1;
 });
 document.querySelectorAll('.na-section[role="tabpanel"]').forEach(panel=>{
  const active=panel.id==='tab-'+name;
  panel.classList.toggle('active',active);
  panel.setAttribute('aria-hidden',active?'false':'true');
 });
 if(name==='mosques'&&map)setTimeout(()=>map.invalidateSize(),100);
}
function initMap(){
 if(!window.L)return;map=L.map('adminMap',{minZoom:5}).setView([31.936,49.303],13);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(map);
 map.on('click',e=>setPin(e.latlng.lat,e.latlng.lng));
}
function setPin(lat,lng){$('#mosqueLat').value=Number(lat).toFixed(6);$('#mosqueLng').value=Number(lng).toFixed(6);if(map){if(pin)map.removeLayer(pin);pin=L.marker([lat,lng]).addTo(map)}}
function clearForm(){ $('#mosqueForm').reset();$('#mosqueId').value='';$('#mosqueImageId').value='';$('#mosqueImageFile').value='';$('#mosqueColor').value='#245f9e';$('#mosqueStatus').value='فعال';$('#mosqueShowProfilePoints').checked=false;$('#mosqueShowProfileBestScore').checked=false;if(pin&&map){map.removeLayer(pin);pin=null}msg('');}
function fillForm(m){tab('mosques');$('#mosqueId').value=m.id||'';$('#mosqueName').value=m.name||m.mosqueName||'';$('#imamName').value=m.imamName||'';$('#imamPhone').value=m.imamPhone||'';$('#mosqueProvince').value=m.province||'';$('#mosqueCity').value=m.city||'';$('#mosqueAddress').value=m.address||'';$('#mosqueDescription').value=m.description||'';$('#mosqueImage').value=m.imageUrl||'';$('#mosqueImageId').value=m.imageId||'';$('#mosqueImageFile').value='';$('#mosqueColor').value=m.themeColor||'#245f9e';$('#mosqueStatus').value=m.status||'فعال';$('#mosqueShowProfilePoints').checked=m.showProfilePoints===true;$('#mosqueShowProfileBestScore').checked=m.showProfileBestScore===true;if(m.latitude!=null&&m.longitude!=null&&m.latitude!==0&&m.longitude!==0){setPin(m.latitude,m.longitude);if(map)map.setView([m.latitude,m.longitude],15)}}
async function loadMosques(){
 const r=await call('listMosquesAdmin');mosques=r.items||[];
 $('#adminMosqueList').innerHTML=mosques.length?mosques.map(m=>'<div class="na-item"><div class="na-item-main"><b>'+esc(m.name)+'</b><small>'+esc([m.city,m.province].filter(Boolean).join('، '))+' · '+esc(m.status)+'</small></div><div class="na-actions"><button data-edit-m="'+esc(m.id)+'">ویرایش</button></div></div>').join(''):'<div class="na-empty">هنوز مسجدی ثبت نشده است.</div>';
 $('#membershipMosque').innerHTML='<option value="">انتخاب مسجد</option>'+mosques.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.name)+'</option>').join('');
 $('#managerMosque').innerHTML=mosques.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.name)+'</option>').join('');
 $('#pushMosqueTarget').innerHTML='<option value="all">همه کاربران حلقه‌یار · اعلان همگانی</option>'+mosques.filter(m=>m.status==='فعال').map(m=>'<option value="'+esc(m.id)+'">فقط اعضای '+esc(m.name)+'</option>').join('');
 $('#adminMosqueList').querySelectorAll('[data-edit-m]').forEach(b=>b.onclick=()=>fillForm(mosques.find(m=>m.id===b.dataset.editM)));
 $('#statMosques').textContent=mosques.filter(m=>m.status==='فعال').length;
}
async function loadProposals(){
 const r=await call('listMosqueProposals');proposals=r.items||[];
 $('#proposalList').innerHTML=proposals.length?proposals.map(p=>'<article class="na-item"><div class="na-item-main"><b>'+esc(p.mosqueName)+' · '+esc(p.status)+'</b><small>امام جماعت: '+esc(p.imamName)+' · تماس: '+esc(p.imamPhone)+'<br>ثبت‌کننده: '+esc(p.submitterName)+' · '+esc(p.submitterPhone)+'<br>'+esc([p.address,p.city,p.province].filter(Boolean).join('، '))+'<br>'+esc(p.notes||'')+'</small><div class="na-actions"><button data-fill-proposal="'+esc(p.id)+'">تکمیل اطلاعات مسجد</button><button class="good" data-proposal-status="'+esc(p.id)+'" data-status="تأیید شد">تأیید درخواست</button><button class="bad" data-proposal-status="'+esc(p.id)+'" data-status="رد شد">رد درخواست</button><button data-proposal-status="'+esc(p.id)+'" data-status="در حال پیگیری">در حال پیگیری</button></div></div></article>').join(''):'<div class="na-empty">درخواست ثبت مسجدی وجود ندارد.</div>';
 $('#statProposals').textContent=proposals.filter(p=>p.status==='در انتظار بررسی').length;
 $('#proposalList').querySelectorAll('[data-fill-proposal]').forEach(b=>b.onclick=()=>{const p=proposals.find(x=>x.id===b.dataset.fillProposal);fillForm(p);$('#mosqueStatus').value='در انتظار بررسی';msg('اطلاعات درخواست وارد شد؛ پس از بررسی و ذخیره مسجد، وضعیت درخواست را تأیید کن.')});
 $('#proposalList').querySelectorAll('[data-proposal-status]').forEach(b=>b.onclick=async()=>{try{await call('setMosqueProposalStatus',{id:b.dataset.proposalStatus,status:b.dataset.status});await loadProposals()}catch(e){alert(e.message)}});
}
async function loadMemberships(){
 const id=$('#membershipMosque').value;activeMosque=id;
 if(!id){$('#membershipList').innerHTML='<div class="na-empty">مسجدی انتخاب نشده است.</div>';return}
 try{
  const r=await call('listMosqueMembers',{mosqueId:id}),items=r.items||[];
  $('#statMemberships').textContent=items.length;
  $('#membershipList').innerHTML=items.length?items.map(x=>'<article class="na-item"><div class="na-item-main"><b>'+esc(x.name||'عضو بدون نام')+'</b><small>'+esc(x.phone||'شماره ثبت نشده')+' · عضویت از '+esc(x.joinedAt||'نامشخص')+(x.ringName?' · حلقه: '+esc(x.ringName):'')+'</small></div></article>').join(''):'<div class="na-empty">هنوز عضو تأییدشده‌ای برای این مسجد ثبت نشده است.</div>';
 }catch(e){
  $('#membershipList').innerHTML='<div class="na-empty">'+esc(e.message)+'</div>';
 }
}
async function loadManagers(){
 try{const r=await call('listMosqueManagers');const items=r.items||[];$('#managerList').innerHTML=items.length?items.map(x=>{const m=mosques.find(z=>z.id===x.mosqueId);return '<div class="na-item"><div class="na-item-main"><b>'+esc(x.coachName)+' · '+esc(x.role)+'</b><small>'+esc(m?m.name:x.mosqueId)+' · '+(x.active?'فعال':'غیرفعال')+'</small></div></div>'}).join(''):'<div class="na-empty">هنوز مسئولی برای مسجدها تعیین نشده است.</div>'}catch(e){$('#managerList').innerHTML='<div class="na-empty">'+esc(e.message)+'</div>'}
}
function loadOverview(){
 // Reuse the lists already fetched by start(); do not fan out one membership request
 // per mosque during initial render. Memberships are fetched only after a mosque is selected.
 const pp=Array.isArray(proposals)?proposals:[],mm=Array.isArray(mosques)?mosques:[];
 $('#statProposals').textContent=pp.filter(x=>x.status==='در انتظار بررسی').length;
 $('#statMosques').textContent=mm.filter(x=>x.status==='فعال').length;
 $('#statMemberships').textContent='—';
 const pending=pp.filter(x=>x.status==='در انتظار بررسی').slice(0,5);
 $('#overviewPending').innerHTML=pending.length?pending.map(x=>'<div class="na-item"><div class="na-item-main"><b>'+esc(x.mosqueName)+'</b><small>'+esc(x.city)+' · '+esc(x.submitterName)+'</small></div><div class="na-actions"><button data-go-proposal="'+esc(x.id)+'">بررسی</button></div></div>').join(''):'<div class="na-empty">درخواست ثبت مسجدی در انتظار بررسی نیست.</div>';
 $('#overviewPending').querySelectorAll('[data-go-proposal]').forEach(b=>b.onclick=()=>{tab('proposals');});
}
function file64(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=reject;r.readAsDataURL(file)})}
function compressMosqueImage(file){return new Promise((resolve,reject)=>{const img=new Image(),url=URL.createObjectURL(file);img.onload=()=>{const scale=Math.min(1,1400/Math.max(img.width,img.height)),canvas=document.createElement('canvas');canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,canvas.width,canvas.height);URL.revokeObjectURL(url);canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('فشرده‌سازی تصویر انجام نشد')),'image/jpeg',.82)};img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('تصویر قابل خواندن نیست'))};img.src=url})}
async function saveMosque(e){e.preventDefault();const p={id:$('#mosqueId').value,name:$('#mosqueName').value.trim(),imamName:$('#imamName').value.trim(),imamPhone:$('#imamPhone').value.trim(),province:$('#mosqueProvince').value.trim(),city:$('#mosqueCity').value.trim(),address:$('#mosqueAddress').value.trim(),description:$('#mosqueDescription').value.trim(),imageUrl:$('#mosqueImage').value.trim(),imageId:$('#mosqueImageId').value,themeColor:$('#mosqueColor').value,status:$('#mosqueStatus').value,showProfilePoints:$('#mosqueShowProfilePoints').checked,showProfileBestScore:$('#mosqueShowProfileBestScore').checked,latitude:$('#mosqueLat').value,longitude:$('#mosqueLng').value};let uploadedId='';
 try{const file=$('#mosqueImageFile').files[0];if(file){if(['image/jpeg','image/png','image/webp'].indexOf(String(file.type||'').toLowerCase())<0)throw new Error('تصویر باید JPG، PNG یا WebP باشد');const blob=await compressMosqueImage(file);if(blob.size>2*1024*1024)throw new Error('حجم تصویر پس از فشرده‌سازی باید حداکثر ۲ مگابایت باشد');const up=await call('uploadEventImage',{base64:await file64(blob),mimeType:'image/jpeg'});if(!up.fileId||!up.url)throw new Error('بارگذاری تصویر کامل نشد');uploadedId=up.fileId;p.imageId=up.fileId;p.imageUrl=up.url;}
 await call('saveMosque',p);$('#mosqueImageId').value=p.imageId||'';$('#mosqueImage').value=p.imageUrl||'';$('#mosqueImageFile').value='';msg('اطلاعات مسجد ذخیره شد.');await loadMosques();await loadManagers();await loadOverview()
 }catch(e){if(uploadedId){try{await call('cleanupEventImage',{imageId:uploadedId})}catch(ignore){}}msg(e.message,true)}}
async function saveManager(e){e.preventDefault();try{await call('saveMosqueManager',{mosqueId:$('#managerMosque').value,coachCode:$('#managerCode').value.trim(),role:$('#managerRole').value.trim()});$('#managerCode').value='';await loadManagers();alert('مسئول مسجد ثبت شد.')}catch(e){alert(e.message)}}
async function sendPushNotification(e){
 e.preventDefault();
 const title=$('#pushTitle').value.trim(),body=$('#pushBody').value.trim(),button=$('#sendPushNotification'),status=$('#pushNotificationStatus');
 if(!title||!body){if(status)status.textContent='عنوان و متن اعلان را کامل کن.';return}
 const mosqueId=$('#pushMosqueTarget').value==='all'?'':$('#pushMosqueTarget').value;
 const targetLabel=mosqueId?($('#pushMosqueTarget').selectedOptions[0]?.textContent||'مسجد انتخاب‌شده'):'همه کاربران حلقه‌یار';
 if(!window.confirm('اعلان برای '+targetLabel+' ارسال شود؟'))return;
 button.disabled=true;button.textContent='در حال ارسال…';
 let offset=0,totalSent=0,totalFailed=0,totalAttempted=0,batchNumber=0;
 if(status)status.textContent='در حال آماده‌سازی فهرست دستگاه‌ها…';
 try{
  let result;
  do{
   result=await call('sendPushNotification',{title:title,body:body,mosqueId:mosqueId,offset:offset});
   batchNumber++;
   totalSent+=Number(result.sent||0);
   totalFailed+=Number(result.failed||0);
   totalAttempted+=Number(result.attempted||0);
   const nextOffset=Number(result.nextOffset);
   if(!Number.isFinite(nextOffset))throw new Error('نسخه بک‌اند قدیمی است؛ ابتدا Code.gs جدید را در همان Deployment با New version منتشر کن.');
   if(nextOffset<offset||(!result.done&&nextOffset===offset))throw new Error('پاسخ مرحله‌بندی ارسال اعلان معتبر نیست.');
   offset=nextOffset;
   if(status)status.textContent='دسته '+batchNumber+' · '+totalSent+' ارسال موفق · '+totalFailed+' ناموفق · '+totalAttempted+' دستگاه بررسی‌شده'+(result.done?'':' · ادامه ارسال…');
  }while(!result.done);
  if(status)status.textContent='ارسال کامل شد: '+totalSent+' اعلان موفق از '+totalAttempted+' دستگاه؛ '+totalFailed+' ناموفق.';
  $('#pushNotificationForm').reset();
 }catch(error){
  if(status)status.textContent='ارسال متوقف شد. تا این مرحله '+totalSent+' موفق و '+totalFailed+' ناموفق ثبت شده است. '+(error.message||'خطای نامشخص');
 }finally{
  button.disabled=false;button.textContent='ارسال اعلان';
 }
}

async function loadArcadeRegistry(){
 const root=$('#arcadeRegistry'),boards=$('#arcadeLeaderboards'),status=$('#arcadeRegistryStatus');
 if(!root)return;
 try{
  const data=await call('getArcadeCatalog');
  root.innerHTML=(data.games||[]).map(g=>'<label class="na-game-toggle"><span><strong>'+esc(g.title)+'</strong><small>'+esc(g.description)+'</small></span><input type="checkbox" data-arcade-game="'+esc(g.id)+'" '+(g.enabled?'checked':'')+(g.id==='flappy'?' disabled':'')+' aria-label="فعال بودن '+esc(g.title)+'"></label>').join('');
  boards.innerHTML=(data.leaderboards||[]).map(group=>'<section class="na-game-board"><h3>'+esc((data.games.find(g=>g.id===group.gameId)||{}).title||group.gameId)+'</h3>'+(group.items.length?group.items.map((x,i)=>'<p><b>'+String(i+1)+'</b> '+esc(x.playerName)+' <strong>'+Number(x.score||0)+'</strong></p>').join(''):'<p class="na-empty">هنوز رکوردی ثبت نشده است.</p>')+'</section>').join('')||'<p class="na-empty">هنوز بازی دیگری فعال نیست.</p>';
  if(status)status.textContent='فهرست مرکزی به‌روز شد.';
 }catch(error){root.textContent=error.message||'دریافت فهرست بازی‌ها ناموفق بود';if(status)status.textContent=root.textContent;}
}
async function saveArcadeRegistry(){
 const button=$('#saveArcadeRegistry'),status=$('#arcadeRegistryStatus');
 if(!button)return;
 const games=Array.from(document.querySelectorAll('[data-arcade-game]')).map(input=>({id:input.dataset.arcadeGame,enabled:input.checked}));
 button.disabled=true;button.textContent='در حال ذخیره…';
 try{await call('saveArcadeCatalog',{games:games});if(status)status.textContent='تنظیمات سراسری بازی‌ها ذخیره شد.';await loadArcadeRegistry();}
 catch(error){if(status)status.textContent=error.message||'ذخیره تنظیمات ناموفق بود';}
 finally{button.disabled=false;button.textContent='ذخیره تنظیمات بازی‌ها';}
}

async function start(){
 if(!auth())return;
 const tabButtons=Array.from(document.querySelectorAll('.na-tabs [role="tab"]'));
 tabButtons.forEach((button,index)=>{
  button.onclick=()=>tab(button.dataset.tab);
  button.onkeydown=event=>{
   let next=index;
   if(event.key==='ArrowLeft')next=(index+1)%tabButtons.length;
   else if(event.key==='ArrowRight')next=(index-1+tabButtons.length)%tabButtons.length;
   else if(event.key==='Home')next=0;
   else if(event.key==='End')next=tabButtons.length-1;
   else return;
   event.preventDefault();
   tabButtons[next].focus();
   tab(tabButtons[next].dataset.tab);
  };
 });
 $('#mosqueForm').onsubmit=saveMosque;$('#managerForm').onsubmit=saveManager;$('#newMosque').onclick=clearForm;$('#membershipMosque').onchange=loadMemberships;
 const pushForm=$('#pushNotificationForm');if(pushForm)pushForm.addEventListener('submit',sendPushNotification);
 initMap();
 const saveGames=$('#saveArcadeRegistry');if(saveGames)saveGames.addEventListener('click',saveArcadeRegistry);
 try{await Promise.all([loadMosques(),loadProposals()]);await Promise.all([loadOverview(),loadManagers()]);await loadArcadeRegistry();}catch(e){
  const message=String(e&&e.message||'');
  if(/نشست|توکن|منقضی|دسترسی مدیر|مربی غیرفعال/i.test(message)){
   try{['coach_token','coach_name','coach_master','coach_permissions'].forEach(key=>sessionStorage.removeItem(key));}catch(ignore){}
   location.replace('coach.html?return=network-admin.html');
   return;
  }
  alert(message||'بارگذاری پنل مالک ناموفق بود');
 }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();