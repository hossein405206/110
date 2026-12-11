/* HalqehYar Android experience layer — progressive enhancements */
(function(){
'use strict';
if(window.__halqehExperienceLoaded)return;
window.__halqehExperienceLoaded=true;
const KEY='halqeyar.preferences.v1';
const read=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}')}catch(e){return {}}};
const save=o=>{try{localStorage.setItem(KEY,JSON.stringify({...read(),...o}))}catch(e){}};
const pref=read();
const resolveTheme=()=>!pref.theme||pref.theme==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):(pref.theme==='dark'?'dark':'light');
document.documentElement.dataset.theme=resolveTheme();
document.documentElement.style.setProperty('--app-font-scale',String(pref.scale||1));
const preferenceAttributes={reduceMotion:'data-reduce-motion',highContrast:'data-high-contrast',compact:'data-compact'};Object.keys(preferenceAttributes).forEach(k=>{if(pref[k])document.documentElement.setAttribute(preferenceAttributes[k],'true');else document.documentElement.removeAttribute(preferenceAttributes[k])});
if(window.matchMedia){const mq=matchMedia('(prefers-color-scheme: dark)'),sync=()=>{if(!pref.theme||pref.theme==='system')document.documentElement.dataset.theme=resolveTheme()};if(mq.addEventListener)mq.addEventListener('change',sync);else if(mq.addListener)mq.addListener(sync)}
document.documentElement.classList.add('halqeyar-app-ready');if(window.HalqehNative&&window.HalqehNative.setSystemBarsDark)window.HalqehNative.setSystemBarsDark(document.documentElement.dataset.theme==='dark');
const icons={
 settings:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"/><path d="m19.4 15 .1.1a1.8 1.8 0 0 1-2.5 2.5l-.1-.1a1.8 1.8 0 0 0-3 .9v.2a1.8 1.8 0 0 1-3.6 0v-.2a1.8 1.8 0 0 0-3-.9l-.1.1a1.8 1.8 0 0 1-2.5-2.5l.1-.1a1.8 1.8 0 0 0-.9-3H3.7a1.8 1.8 0 0 1 0-3.6h.2a1.8 1.8 0 0 0 .9-3l-.1-.1a1.8 1.8 0 0 1 2.5-2.5l.1.1a1.8 1.8 0 0 0 3-.9v-.2a1.8 1.8 0 0 1 3.6 0v.2a1.8 1.8 0 0 0 3 .9l.1-.1a1.8 1.8 0 0 1 2.5 2.5l-.1.1a1.8 1.8 0 0 0 .9 3h.2a1.8 1.8 0 0 1 0 3.6h-.2a1.8 1.8 0 0 0-.9 3Z"/></svg>',
 bell:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4"/></svg>',
 share:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V3m-5 5 5-5 5 5M5 13v7h14v-7"/></svg>'
};
function toast(msg){let el=document.querySelector('.hy-toast');if(!el){el=document.createElement('div');el.className='hy-toast';document.body.appendChild(el)}el.textContent=msg;el.classList.add('show');clearTimeout(el._t);el._t=setTimeout(()=>el.classList.remove('show'),2600)}
function nativeShare(text){if(window.HalqehNative&&window.HalqehNative.shareText){window.HalqehNative.shareText(text);return}if(navigator.share)navigator.share({title:'حلقه‌یار',text}).catch(()=>{});else if(navigator.clipboard)navigator.clipboard.writeText(text).then(()=>toast('متن کپی شد'))}
function getNotices(){try{return JSON.parse(localStorage.getItem('hy.notice.list')||'[]')}catch(e){return []}}
function addNotice(title,body){if(read().inAppNotifications===false)return;if(window.HalqehNative&&window.HalqehNative.showLocalNotification)window.HalqehNative.showLocalNotification(title,body);const a=getNotices();a.unshift({title,body,date:new Date().toLocaleDateString('fa-IR'),read:false});localStorage.setItem('hy.notice.list',JSON.stringify(a.slice(0,30)))}
function showNotices(){let n=document.querySelector('.hy-notices');if(!n){n=document.createElement('div');n.className='hy-notices';document.body.appendChild(n)}const a=getNotices();n.innerHTML='<div class="hy-notices-head"><b>مرکز اعلان‌ها</b><button data-close-notices>×</button></div>'+(a.length?a.map(x=>'<article><b>'+escapeHtml(x.title)+'</b><p>'+escapeHtml(x.body)+'</p><small>'+escapeHtml(x.date)+'</small></article>').join(''):'<div class="hy-empty">فعلاً اعلان تازه‌ای وجود ندارد</div>');n.classList.add('open');n.onclick=e=>{if(e.target.closest('[data-close-notices]'))n.classList.remove('open')}}
window.__halqehReceivePush=function(title,body){addNotice(title,body);};
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function compareVersions(a,b){const x=String(a||'0').replace(/^v/i,'').split('.').map(Number),y=String(b||'0').replace(/^v/i,'').split('.').map(Number);for(let i=0;i<Math.max(x.length,y.length);i++){const d=(x[i]||0)-(y[i]||0);if(d)return d>0?1:-1}return 0}
async function checkUpdate(){
 toast('در حال بررسی نسخه جدید…');
 try{
  const r=await fetch('https://api.github.com/repos/hossein405206/110/releases/latest',{headers:{Accept:'application/vnd.github+json'}});
  if(!r.ok)throw Error('RELEASE_LOOKUP_FAILED');
  const d=await r.json(),latest=String(d.tag_name||'').replace(/^v/i,'');
  if(!latest){toast('هنوز نسخه انتشار عمومی ثبت نشده است');return}
  const native=window.HalqehNative&&typeof window.HalqehNative.getAppVersion==='function';
  const current=native?String(window.HalqehNative.getAppVersion()||'1.0.0'):'0.0.0';
  if(native&&compareVersions(latest,current)<=0){toast('حلقه‌یار به‌روز است · نسخه '+latest);return}
  const apk=(d.assets||[]).find(x=>String(x.name||'').toLowerCase().endsWith('.apk')&&x.browser_download_url);
  if(native&&apk&&typeof window.HalqehNative.downloadAndInstall==='function'){
   if(confirm('نسخه '+latest+' آماده است. دانلود و نصب به‌روزرسانی انجام شود؟')){
    window.HalqehNative.downloadAndInstall(apk.browser_download_url);
   }
   return;
  }
  if(d.html_url){toast('نسخه '+latest+' منتشر شده است');window.location.href=d.html_url;return}
  toast('نسخه جدید پیدا نشد');
 }catch(e){toast('بررسی نسخه انجام نشد؛ اتصال یا انتشار را بررسی کن')}
}
function mount(){const page=(location.pathname.split('/').pop()||'index.html').toLowerCase();
  if(page!=='index.html'&&page!=='')return;
 const notice=document.querySelector('[data-hy-notice]');if(notice)notice.addEventListener('click',showNotices);
 document.querySelectorAll('[data-hy-share-drawer]').forEach(btn=>btn.addEventListener('click',()=>{const drawer=document.querySelector('.app-drawer'),back=document.querySelector('.drawer-backdrop');if(drawer)drawer.classList.remove('open');if(back)back.classList.remove('open');document.body.classList.remove('drawer-open');nativeShare('حلقه‌یار؛ شبکه مساجد شهرستان')}));
 document.querySelectorAll('a[href]').forEach(a=>{const href=a.getAttribute('href');if(href&&/^(index|activities|schedule|game|profile|leaderboard)\.html/.test(href))a.addEventListener('click',()=>{document.body.classList.add('hy-page-leaving')})});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
window.HalqehExperience={addNotice,showNotices,checkUpdate};
})();
