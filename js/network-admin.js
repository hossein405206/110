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
function tab(name){document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===name));document.querySelectorAll('.na-section').forEach(s=>s.classList.toggle('active',s.id==='tab-'+name));if(name==='mosques'&&map)setTimeout(()=>map.invalidateSize(),100)}
function initMap(){
 if(!window.L)return;map=L.map('adminMap',{minZoom:5}).setView([31.936,49.303],13);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(map);
 map.on('click',e=>setPin(e.latlng.lat,e.latlng.lng));
}
function setPin(lat,lng){$('#mosqueLat').value=Number(lat).toFixed(6);$('#mosqueLng').value=Number(lng).toFixed(6);if(map){if(pin)map.removeLayer(pin);pin=L.marker([lat,lng]).addTo(map)}}
function featureValues(){return {game:$('#featureGame').checked,events:$('#featureEvents').checked,schedule:$('#featureSchedule').checked,registrations:$('#featureRegistrations').checked,attendance:$('#featureAttendance').checked,reports:$('#featureReports').checked,feedback:$('#featureFeedback').checked};}
function applyFeatures(f){f=f&&typeof f==='object'?f:{};$('#featureGame').checked=f.game!==false;$('#featureEvents').checked=f.events!==false;$('#featureSchedule').checked=f.schedule!==false;$('#featureRegistrations').checked=f.registrations!==false;$('#featureAttendance').checked=f.attendance!==false;$('#featureReports').checked=f.reports!==false;$('#featureFeedback').checked=f.feedback!==false;}
function clearForm(){ $('#mosqueForm').reset();applyFeatures(null);$('#mosqueId').value='';$('#mosqueImageId').value='';$('#mosqueImageFile').value='';$('#mosqueColor').value='#245f9e';$('#mosqueStatus').value='فعال';$('#mosqueShowProfilePoints').checked=false;$('#mosqueShowProfileBestScore').checked=false;if(pin&&map){map.removeLayer(pin);pin=null}msg('');}
function fillForm(m){tab('mosques');$('#mosqueId').value=m.id||'';$('#mosqueName').value=m.name||m.mosqueName||'';$('#imamName').value=m.imamName||'';$('#imamPhone').value=m.imamPhone||'';$('#mosqueProvince').value=m.province||'';$('#mosqueCity').value=m.city||'';$('#mosqueAddress').value=m.address||'';$('#mosqueDescription').value=m.description||'';$('#mosqueImage').value=m.imageUrl||'';$('#mosqueImageId').value=m.imageId||'';$('#mosqueImageFile').value='';$('#mosqueColor').value=m.themeColor||'#245f9e';$('#mosqueStatus').value=m.status||'فعال';$('#mosqueShowProfilePoints').checked=m.showProfilePoints===true;$('#mosqueShowProfileBestScore').checked=m.showProfileBestScore===true;applyFeatures(m.features);if(m.latitude!=null&&m.longitude!=null&&m.latitude!==0&&m.longitude!==0){setPin(m.latitude,m.longitude);if(map)map.setView([m.latitude,m.longitude],15)}}
async function loadMosques(){
 const r=await call('listMosquesAdmin');mosques=r.items||[];
 $('#adminMosqueList').innerHTML=mosques.length?mosques.map(m=>'<div class="na-item"><div class="na-item-main"><b>'+esc(m.name)+'</b><small>'+esc([m.city,m.province].filter(Boolean).join('، '))+' · '+esc(m.status)+'</small></div><div class="na-actions"><button data-edit-m="'+esc(m.id)+'">ویرایش</button></div></div>').join(''):'<div class="na-empty">هنوز مسجدی ثبت نشده است.</div>';
 $('#membershipMosque').innerHTML='<option value="">انتخاب مسجد</option>'+mosques.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.name)+'</option>').join('');
 $('#managerMosque').innerHTML=mosques.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.name)+'</option>').join('');
 $('#pushMosque').innerHTML='<option value="">انتخاب مسجد مقصد</option>'+mosques.filter(m=>m.status==='فعال').map(m=>'<option value="'+esc(m.id)+'">'+esc(m.name)+'</option>').join('');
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
 const id=$('#membershipMosque').value;activeMosque=id;if(!id){$('#membershipList').innerHTML='<div class="na-empty">مسجدی انتخاب نشده است.</div>';return}
 try{const r=await call('listMosqueMembershipRequests',{mosqueId:id});const items=r.items||[];$('#statMemberships').textContent=items.length;$('#membershipList').innerHTML=items.length?items.map(x=>'<article class="na-item"><div class="na-item-main"><b>'+esc(x.name)+'</b><small>'+esc(x.phone)+' · '+esc(x.createdAt)+'<br>'+esc(x.message||'بدون توضیح')+'</small><div class="na-actions"><button class="good" data-approve="'+esc(x.id)+'">تأیید عضویت</button><button class="bad" data-reject="'+esc(x.id)+'">رد درخواست</button></div></div></article>').join(''):'<div class="na-empty">درخواست در انتظار بررسی برای این مسجد وجود ندارد.</div>';
 $('#membershipList').querySelectorAll('[data-approve]').forEach(b=>b.onclick=()=>membershipDecision(b.dataset.approve,'تأیید شد'));
 $('#membershipList').querySelectorAll('[data-reject]').forEach(b=>b.onclick=()=>membershipDecision(b.dataset.reject,'رد شد'));
 }catch(e){$('#membershipList').innerHTML='<div class="na-empty">'+esc(e.message)+'</div>'}
}
async function membershipDecision(id,status){try{await call('setMosqueMembershipStatus',{mosqueId:activeMosque,id:id,status:status});await loadMemberships();await loadOverview()}catch(e){alert(e.message)}}
async function loadManagers(){
 try{const r=await call('listMosqueManagers');const items=r.items||[];$('#managerList').innerHTML=items.length?items.map(x=>{const m=mosques.find(z=>z.id===x.mosqueId),kind=x.accountType==='official'?'مسئول قدیمی':'مربی',roleLabel=x.accountType==='official'?({attendance:'حضور و غیاب',supervision:'نظارت',camp:'اردو'}[x.role]||x.role):x.role;return '<div class="na-item"><div class="na-item-main"><b>'+esc(x.coachName)+' · '+esc(roleLabel)+' · '+kind+'</b><small>'+esc(m?m.name:x.mosqueId)+' · '+(x.active?'فعال':'غیرفعال')+'</small><div class="na-actions"><button data-toggle-manager="'+esc(x.id)+'">'+(x.active?'غیرفعال‌سازی':'فعال‌سازی')+'</button></div></div></div>'}).join(''):'<div class="na-empty">هنوز مسئولی برای مسجدها تعیین نشده است.</div>';
 $('#managerList').querySelectorAll('[data-toggle-manager]').forEach(btn=>btn.onclick=async()=>{const x=items.find(v=>v.id===btn.dataset.toggleManager);if(!x)return;btn.disabled=true;try{await call('saveMosqueManager',{mosqueId:x.mosqueId,coachCode:x.coachCode,role:x.role,accountType:x.accountType||'coach',active:!x.active});await loadManagers()}catch(e){alert(e.message);btn.disabled=false}});
 }catch(e){$('#managerList').innerHTML='<div class="na-empty">'+esc(e.message)+'</div>'}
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
async function saveMosque(e){e.preventDefault();const p={id:$('#mosqueId').value,name:$('#mosqueName').value.trim(),imamName:$('#imamName').value.trim(),imamPhone:$('#imamPhone').value.trim(),province:$('#mosqueProvince').value.trim(),city:$('#mosqueCity').value.trim(),address:$('#mosqueAddress').value.trim(),description:$('#mosqueDescription').value.trim(),imageUrl:$('#mosqueImage').value.trim(),imageId:$('#mosqueImageId').value,themeColor:$('#mosqueColor').value,status:$('#mosqueStatus').value,showProfilePoints:$('#mosqueShowProfilePoints').checked,showProfileBestScore:$('#mosqueShowProfileBestScore').checked,features:featureValues(),latitude:$('#mosqueLat').value,longitude:$('#mosqueLng').value};let uploadedId='';
 try{const file=$('#mosqueImageFile').files[0];if(file){if(['image/jpeg','image/png','image/webp'].indexOf(String(file.type||'').toLowerCase())<0)throw new Error('تصویر باید JPG، PNG یا WebP باشد');const blob=await compressMosqueImage(file);if(blob.size>2*1024*1024)throw new Error('حجم تصویر پس از فشرده‌سازی باید حداکثر ۲ مگابایت باشد');const up=await call('uploadEventImage',{base64:await file64(blob),mimeType:'image/jpeg'});if(!up.fileId||!up.url)throw new Error('بارگذاری تصویر کامل نشد');uploadedId=up.fileId;p.imageId=up.fileId;p.imageUrl=up.url;}
 await call('saveMosque',p);$('#mosqueImageId').value=p.imageId||'';$('#mosqueImage').value=p.imageUrl||'';$('#mosqueImageFile').value='';msg('اطلاعات مسجد ذخیره شد.');await loadMosques();await loadManagers();await loadOverview()
 }catch(e){if(uploadedId){try{await call('cleanupEventImage',{imageId:uploadedId})}catch(ignore){}}msg(e.message,true)}}
async function saveManager(e){e.preventDefault();const accountType=$('#managerAccountType').value,role=$('#managerRole').value;try{await call('saveMosqueManager',{mosqueId:$('#managerMosque').value,coachCode:$('#managerCode').value.trim(),role:role,accountType:accountType});$('#managerCode').value='';await loadManagers();alert('تخصیص مسئول مسجد ثبت شد.')}catch(e){alert(e.message)}}
function updateManagerFields(){const official=$('#managerAccountType').value==='official';$('#managerRole').value=official?'attendance':'مربی مسجد';Array.from($('#managerRole').options).forEach(o=>{o.hidden=official?o.value==='مربی مسجد':o.value!=='مربی مسجد'});$('#managerCodeHint').textContent=official?'کد مسئولیت قدیمی را وارد کن؛ هر مسئول فقط به یک مسجد فعال تخصیص می‌یابد.':'هر مربی فقط می‌تواند به یک مسجد فعال تخصیص داشته باشد.';$('#managerCode').placeholder=official?'کد مسئولیت':'کد ورود مربی'}
async function sendPushNotification(e){
 e.preventDefault();
 const title=$('#pushTitle').value.trim(),body=$('#pushBody').value.trim(),button=$('#sendPushNotification'),status=$('#pushNotificationStatus'),scope=$('#pushScope').value,mosqueId=$('#pushMosque').value;
 if(!title||!body){if(status)status.textContent='عنوان و متن اعلان را کامل کن.';return}
 if(scope==='mosque'&&!mosqueId){if(status)status.textContent='ابتدا مسجد مقصد را انتخاب کن.';return}
 if(!window.confirm(scope==='network'?'اعلان برای تمام دستگاه‌های همه مسجدها ارسال شود؟':'اعلان فقط برای اعضای مسجد انتخاب‌شده ارسال شود؟'))return;
 button.disabled=true;button.textContent='در حال ارسال…';if(status)status.textContent='در حال ارتباط امن با سرویس اعلان…';
 try{
  const result=await call('sendPushNotification',{title:title,body:body,scope:scope,mosqueId:scope==='mosque'?mosqueId:''});
  const attempted=Number(result.attempted||0),sent=Number(result.sent||0),failed=Number(result.failed||0),remaining=Number(result.remaining||0);
  if(status)status.textContent='نتیجه: '+sent+' ارسال موفق از '+attempted+' دستگاه؛ '+failed+' ناموفق.'+(remaining?' '+remaining+' دستگاه در این نوبت ارسال نشدند؛ سقف هر نوبت ۳۰۰ دستگاه است.':'');
  if(!remaining&&sent>0)$('#pushNotificationForm').reset();
 }catch(error){if(status)status.textContent=error.message||'ارسال اعلان انجام نشد.'}
 finally{button.disabled=false;button.textContent='ارسال اعلان'}
}
async function start(){
 if(!auth())return;
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
 $('#mosqueForm').onsubmit=saveMosque;$('#managerForm').onsubmit=saveManager;$('#managerAccountType').onchange=updateManagerFields;updateManagerFields();$('#pushScope').onchange=()=>{$('#pushMosque').disabled=$('#pushScope').value==='network'};$('#newMosque').onclick=clearForm;$('#membershipMosque').onchange=loadMemberships;
 const pushForm=$('#pushNotificationForm');if(pushForm)pushForm.addEventListener('submit',sendPushNotification);
 initMap();
 try{await Promise.all([loadMosques(),loadProposals()]);await Promise.all([loadOverview(),loadManagers()])}catch(e){alert(e.message)}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();