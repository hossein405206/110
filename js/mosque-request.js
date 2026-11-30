(function(){
'use strict';
const $=s=>document.querySelector(s);
let map=null,pin=null;
function norm(v){return String(v||'').replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/[\\s-]/g,'')}
function setStatus(text,type){const el=$('#proposalStatus');el.textContent=text;el.className='mr-status '+(type||'')}
function initMap(){if(!window.L)return;map=L.map('proposalMap').setView([32.2,53.7],5);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(map);map.on('click',e=>{const {lat,lng}=e.latlng;$('#pLat').value=lat.toFixed(6);$('#pLng').value=lng.toFixed(6);if(pin)map.removeLayer(pin);pin=L.marker([lat,lng]).addTo(map)})}
function init(){
 initMap();const form=$('#mosqueProposalForm'),btn=$('#proposalSubmit');
 form.addEventListener('submit',async e=>{e.preventDefault();const imamPhone=norm($('#pImamPhone').value),submitterPhone=norm($('#pSubmitterPhone').value);
 if(!/^09\\d{9}$/.test(imamPhone)||!/^09\\d{9}$/.test(submitterPhone)){setStatus('شماره‌های همراه را به شکل ۰۹xxxxxxxxx وارد کن.','err');return}
 const payload={action:'submitMosqueProposal',mosqueName:$('#pMosque').value.trim(),imamName:$('#pImam').value.trim(),imamPhone:imamPhone,province:$('#pProvince').value.trim(),city:$('#pCity').value.trim(),address:$('#pAddress').value.trim(),latitude:$('#pLat').value,longitude:$('#pLng').value,submitterName:$('#pSubmitter').value.trim(),submitterPhone:submitterPhone,notes:$('#pNotes').value.trim()};
 btn.disabled=true;btn.textContent='در حال ارسال…';setStatus('درخواست در حال ارسال است.','');
 try{const r=await KanoonApp.api.post(payload);setStatus(r.message||'درخواست ثبت شد. پس از بررسی با شما تماس می‌گیریم.','ok');form.reset();$('#pLat').value='';$('#pLng').value='';if(pin&&map){map.removeLayer(pin);pin=null}}
 catch(err){setStatus(err.message||'ارسال درخواست ناموفق بود.','err')}
 finally{btn.disabled=false;btn.textContent='ارسال درخواست بررسی'}
 });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();