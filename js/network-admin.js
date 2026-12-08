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
function clearForm(){ $('#mosqueForm').reset();$('#mosqueId').value='';$('#mosqueImageId').value='';$('#mosqueImageFile').value='';$('#mosqueColor').value='#245f9e';$('#mosqueStatus').value='فعال';$('#mosqueShowProfilePoints').checked=false;$('#mosqueShowProfileBestScore').checked=false;if(pin&&map){map.removeLayer(pin);pin=null}msg('');}
function fillForm(m){tab('mosques');$('#mosqueId').value=m.id||'';$('#mosqueName').value=m.name||m.mosqueName||'';$('#imamName').value=m.imamName||'';$('#imamPhone').value=m.imamPhone||'';$('#mosqueProvince').value=m.province||'';$('#mosqueCity').value=m.city||'';$('#mosqueAddress').value=m.address||'';$('#mosqueDescription').value=m.description||'';$('#mosqueImage').value=m.imageUrl||'';$('#mosqueImageId').value=m.imageId||'';$('#mosqueImageFile').value='';$('#mosqueColor').value=m.themeColor||'#245f9e';$('#mosqueStatus').value=m.status||'فعال';$('#mosqueShowProfilePoints').checked=m.showProfilePoints===true;$('#mosqueShowProfileBestScore').checked=m.showProfileBestScore===true;if(m.latitude!=null&&m.longitude!=null&&m.latitude!==0&&m.longitude!==0){setPin(m.latitude,m.longitude);if(map)map.setView([m.latitude,m.longitude],15)}}
async function renderNotificationTargets(){
 const root=$('#pushMosqueTargets');if(!root)return;
 const active=mosques.filter(m=>m.status==='فعال');
 root.innerHTML=active.length?'<label class="na-target-option"><input type="checkbox" id="pushAllMosques" checked> <span><b>همه مساجد</b><small>ارسال به همه اعضای دارای دستگاه اعلان</small></span></label>'+active.map(m=>'<label class="na-target-option"><input type="checkbox" data-push-mosque value="'+esc(m.id)+'"> <span><b>'+esc(m.name)+'</b><small>'+esc([m.city,m.province].filter(Boolean).join('، '))+'</small></span></label>').join(''):'<p class="na-status">برای انتخاب مخاطب، ابتدا مسجد فعالی ثبت کن.</p>';
 const all=$('#pushAllMosques');if(all)all.addEventListener('change',function(){root.querySelectorAll('[data-push-mosque]').forEach(x=>{x.checked=false;x.disabled=all.checked});});
 root.querySelectorAll('[data-push-mosque]').forEach(x=>{x.disabled=true;x.addEventListener('change',function(){if(x.checked&&all)all.checked=false;});});
}
function loadMosques(){
 const r=await call('listMosquesAdmin');mosques=r.items||[];
 $('#adminMosqueList').innerHTML=mosques.length?mosques.map(m=>'<div class="na-item"><div class="na-item-main"><b>'+esc(m.name)+'</b><small>'+esc([m.city,m.province].filter(Boolean).join('، '))+' · '+esc(m.status)+'</small></div><div class="na-actions"><button data-edit-m="'+esc(m.id)+'">ویرایش</button></div></div>').join(''):'<div class="na-empty">هنوز مسجدی ثبت نشده است.</div>';
 $('#membershipMosque').innerHTML='<option value="">انتخاب مسجد</option>'+mosques.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.name)+'</option>').join('');
 $('#managerMosque').innerHTML=mosques.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.name)+'</option>').join('');\n $('#managerAccountMosque').innerHTML=mosques.filter(m=>m.status==='فعال').map(m=>'<option value="'+esc(m.id)+'">'+esc(m.name)+'</option>').join('');
 $('#adminMosqueList').querySelectorAll('[data-edit-m]').forEach(b=>b.onclick=()=>fillForm(mosques.find(m=>m.id===b.dataset.editM)));
 $('#statMosques').textContent=mosques.filter(m=>m.status==='فعال').length;\n renderNotificationTargets();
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
 try{
  const r=await call('listMosqueManagers'),items=r.items||[];
  $('#managerList').innerHTML=items.length?items.map(x=>{
   const m=mosques.find(z=>z.id===x.mosqueId),account=x.accountType==='account';
   return '<div class="na-item"><div class="na-item-main"><b>'+esc(x.coachName)+' · '+esc(x.role)+'</b><small>'+esc(m?m.name:x.mosqueId)+' · '+(account?'حساب مستقل · '+esc(x.loginPhone||''):'حساب مربی')+' · '+(x.active?'فعال':'غیرفعال')+'</small></div>'+(account?'<div class="na-actions"><button class="'+(x.active?'bad':'good')+'" data-manager-account-status="'+esc(x.id)+'" data-active="'+(x.active?'0':'1')+'">'+(x.active?'غیرفعال‌کردن حساب':'فعال‌کردن حساب')+'</button></div>':'')+'</div>';
  }).join(''):'<div class="na-empty">هنوز مسئول یا مربی‌ای برای مسجدها تعیین نشده است.</div>';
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
async function saveMosque(e){e.preventDefault();const p={id:$('#mosqueId').value,name:$('#mosqueName').value.trim(),imamName:$('#imamName').value.trim(),imamPhone:$('#imamPhone').value.trim(),province:$('#mosqueProvince').value.trim(),city:$('#mosqueCity').value.trim(),address:$('#mosqueAddress').value.trim(),description:$('#mosqueDescription').value.trim(),imageUrl:$('#mosqueImage').value.trim(),imageId:$('#mosqueImageId').value,themeColor:$('#mosqueColor').value,status:$('#mosqueStatus').value,showProfilePoints:$('#mosqueShowProfilePoints').checked,showProfileBestScore:$('#mosqueShowProfileBestScore').checked,latitude:$('#mosqueLat').value,longitude:$('#mosqueLng').value};let uploadedId='';
 try{const file=$('#mosqueImageFile').files[0];if(file){if(['image/jpeg','image/png','image/webp'].indexOf(String(file.type||'').toLowerCase())<0)throw new Error('تصویر باید JPG، PNG یا WebP باشد');const blob=await compressMosqueImage(file);if(blob.size>2*1024*1024)throw new Error('حجم تصویر پس از فشرده‌سازی باید حداکثر ۲ مگابایت باشد');const up=await call('uploadEventImage',{base64:await file64(blob),mimeType:'image/jpeg'});if(!up.fileId||!up.url)throw new Error('بارگذاری تصویر کامل نشد');uploadedId=up.fileId;p.imageId=up.fileId;p.imageUrl=up.url;}
 await call('saveMosque',p);$('#mosqueImageId').value=p.imageId||'';$('#mosqueImage').value=p.imageUrl||'';$('#mosqueImageFile').value='';msg('اطلاعات مسجد ذخیره شد.');await loadMosques();await loadManagers();await loadOverview()
 }catch(e){if(uploadedId){try{await call('cleanupEventImage',{imageId:uploadedId})}catch(ignore){}}msg(e.message,true)}}
async function saveManager(e){e.preventDefault();try{await call('saveMosqueManager',{mosqueId:$('#managerMosque').value,coachCode:$('#managerCode').value.trim(),role:$('#managerRole').value.trim()});$('#managerCode').value='';await loadManagers();alert('مسئول مسجد ثبت شد.')}catch(e){alert(e.message)}}
async function saveManagerAccount(e){
 e.preventDefault();
 const button=$('#managerAccountForm button[type="submit"]');
 try{
  button.disabled=true;button.textContent='در حال ساخت حساب…';
  await call('saveMosqueManagerAccount',{mosqueId:$('#managerAccountMosque').value,name:$('#managerAccountName').value.trim(),phone:$('#managerAccountPhone').value.trim(),password:$('#managerAccountPassword').value,role:$('#managerAccountRole').value.trim()});
  $('#managerAccountForm').reset();await loadManagers();
  $('#managerAccountStatus').textContent='حساب مستقل مسئول مسجد ساخته شد. اطلاعات ورود را به‌صورت امن در اختیار مسئول قرار بده.';
 }catch(error){$('#managerAccountStatus').textContent=error.message||'ساخت حساب ناموفق بود';}
 finally{button.disabled=false;button.textContent='ساخت حساب مسئول'};
}
async function sendPushNotification(e){
 e.preventDefault();
 const title=$('#pushTitle').value.trim(),body=$('#pushBody').value.trim(),button=$('#sendPushNotification'),status=$('#pushNotificationStatus');
 if(!title||!body){if(status)status.textContent='عنوان و متن اعلان را کامل کن.';return}
 const allTarget=$('#pushAllMosques'),selectedTargets=Array.from(document.querySelectorAll('[data-push-mosque]:checked'));\n const targetLabel=allTarget&&allTarget.checked?'همه مساجد':selectedTargets.length+' مسجد انتخاب‌شده';\n if(!window.confirm('اعلان برای '+targetLabel+' ارسال شود؟'))return;
 button.disabled=true;button.textContent='در حال ارسال…';if(status)status.textContent='در حال ارتباط امن با سرویس اعلان…';
 try{
  const all=$('#pushAllMosques'),selected=Array.from(document.querySelectorAll('[data-push-mosque]:checked')).map(x=>x.value);
  const targetMode=all&&all.checked?'all':'selected';
  if(targetMode==='selected'&&!selected.length)throw new Error('حداقل یک مسجد را انتخاب کن یا گزینه همه مساجد را فعال بگذار.');
  const result=await call('sendPushNotification',{title:title,body:body,targetMode:targetMode,mosqueIds:selected});
  const attempted=Number(result.attempted||0),sent=Number(result.sent||0),failed=Number(result.failed||0),remaining=Number(result.remaining||0);
  if(status)status.textContent='نتیجه: '+sent+' ارسال موفق از '+attempted+' دستگاه؛ '+failed+' ناموفق.'+(remaining?' '+remaining+' دستگاه در این نوبت ارسال نشدند؛ سقف هر نوبت ۳۰۰ دستگاه است.':'');
  if(!remaining&&sent>0)$('#pushNotificationForm').reset();
 }catch(error){if(status)status.textContent=error.message||'ارسال اعلان انجام نشد.'}
 finally{button.disabled=false;button.textContent='ارسال اعلان'}
}
async function start(){
 const managerAccountForm=$('#managerAccountForm');if(managerAccountForm)managerAccountForm.addEventListener('submit',saveManagerAccount);
 const managerList=$('#managerList');if(managerList)managerList.addEventListener('click',async function(event){const button=event.target.closest('[data-manager-account-status]');if(!button)return;button.disabled=true;try{await call('setMosqueManagerAccountStatus',{id:button.dataset.managerAccountStatus,active:button.dataset.active==='1'});await loadManagers();}catch(error){alert(error.message||'تغییر وضعیت حساب ناموفق بود');}finally{button.disabled=false;}});

 if(!auth())return;
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
 $('#mosqueForm').onsubmit=saveMosque;$('#managerForm').onsubmit=saveManager;$('#newMosque').onclick=clearForm;$('#membershipMosque').onchange=loadMemberships;
 const pushForm=$('#pushNotificationForm');if(pushForm)pushForm.addEventListener('submit',sendPushNotification);
 initMap();
 try{await Promise.all([loadMosques(),loadProposals()]);await Promise.all([loadOverview(),loadManagers()])}catch(e){alert(e.message)}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();