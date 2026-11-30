/* HalqehYar Android experience layer — progressive enhancements */
(function(){
'use strict';
const KEY='halqeyar.preferences.v1';
const read=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}')}catch(e){return {}}};
const save=o=>{try{localStorage.setItem(KEY,JSON.stringify({...read(),...o}))}catch(e){}};
const pref=read();
if(pref.theme==='dark'||pref.theme==='light')document.documentElement.dataset.theme=pref.theme;
if(pref.scale)document.documentElement.style.setProperty('--app-font-scale',String(pref.scale));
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
function panel(){if(document.querySelector('.hy-panel'))return document.querySelector('.hy-panel');const p=document.createElement('div');p.className='hy-panel';p.innerHTML='<div class="hy-panel-backdrop" data-hy-close></div><section class="hy-panel-card" role="dialog" aria-modal="true" aria-label="تنظیمات حلقه‌یار"><header><div><small>شخصی‌سازی تجربه</small><h2>تنظیمات برنامه</h2></div><button class="hy-icon-btn" data-hy-close aria-label="بستن">×</button></header><div class="hy-setting"><div><b>پوسته برنامه</b><small>انتخاب حالت نمایش</small></div><div class="hy-segment"><button data-theme-choice="light">روشن</button><button data-theme-choice="dark">تاریک</button><button data-theme-choice="system">خودکار</button></div></div><div class="hy-setting"><div><b>اندازه نوشته</b><small>متناسب با دید شما</small></div><div class="hy-font-controls"><button data-font="-">−</button><span id="hy-font-value">۱۰۰٪</span><button data-font="+">+</button></div></div><button class="hy-action-row" data-hy-notices><span>مرکز اعلان‌ها</span><span>›</span></button><button class="hy-action-row" data-hy-update><span>بررسی نسخه جدید</span><span>›</span></button><button class="hy-action-row" data-hy-share><span>اشتراک‌گذاری حلقه‌یار</span><span>↗</span></button><p class="hy-privacy-note">حلقه‌یار برای امکانات اصلی فقط از مجوزهای ضروری استفاده می‌کند. تنظیمات ظاهری روی همین دستگاه ذخیره می‌شوند.</p></section></div>';document.body.appendChild(p);p.addEventListener('click',e=>{if(e.target.closest('[data-hy-close]'))p.classList.remove('open');const t=e.target.closest('[data-theme-choice]');if(t)setTheme(t.dataset.themeChoice);const f=e.target.closest('[data-font]');if(f)fontScale(f.dataset.font);if(e.target.closest('[data-hy-notices]'))showNotices();if(e.target.closest('[data-hy-update]'))checkUpdate();if(e.target.closest('[data-hy-share]'))nativeShare('حلقه‌یار؛ شبکه مساجد شهرستان')});return p}
function setTheme(t){const actual=t==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):t;document.documentElement.dataset.theme=actual;if(window.HalqehNative&&window.HalqehNative.setSystemBarsDark)window.HalqehNative.setSystemBarsDark(actual==='dark');save({theme:t});toast('حالت '+(t==='dark'?'تاریک':t==='light'?'روشن':'خودکار')+' فعال شد')}
let scale=Number(pref.scale)||1;function fontScale(dir){scale=Math.min(1.2,Math.max(.9,scale+(dir==='+'?.05:-.05)));document.documentElement.style.setProperty('--app-font-scale',scale);save({scale});const v=document.getElementById('hy-font-value');if(v)v.textContent=Math.round(scale*100)+'٪'}
function showNotices(){let n=document.querySelector('.hy-notices');if(!n){n=document.createElement('div');n.className='hy-notices';document.body.appendChild(n)}const a=getNotices();n.innerHTML='<div class="hy-notices-head"><b>مرکز اعلان‌ها</b><button data-close-notices>×</button></div>'+(a.length?a.map(x=>'<article><b>'+escapeHtml(x.title)+'</b><p>'+escapeHtml(x.body)+'</p><small>'+escapeHtml(x.date)+'</small></article>').join(''):'<div class="hy-empty">فعلاً اعلان تازه‌ای وجود ندارد</div>');n.classList.add('open');n.onclick=e=>{if(e.target.closest('[data-close-notices]'))n.classList.remove('open')}}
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
 document.querySelectorAll('[data-hy-settings]').forEach(btn=>btn.addEventListener('click',()=>{const drawer=document.querySelector('.app-drawer'),back=document.querySelector('.drawer-backdrop');if(drawer)drawer.classList.remove('open');if(back)back.classList.remove('open');document.body.classList.remove('drawer-open');location.href='settings.html?return='+encodeURIComponent(location.pathname.split('/').pop()||'index.html')}));
 if(page!=='index.html'&&page!=='')return;
 const notice=document.querySelector('[data-hy-notice]');if(notice)notice.addEventListener('click',showNotices);
 document.querySelectorAll('[data-hy-share-drawer]').forEach(btn=>btn.addEventListener('click',()=>{const drawer=document.querySelector('.app-drawer'),back=document.querySelector('.drawer-backdrop');if(drawer)drawer.classList.remove('open');if(back)back.classList.remove('open');document.body.classList.remove('drawer-open');nativeShare('حلقه‌یار؛ شبکه مساجد شهرستان')}));
 document.querySelectorAll('a[href]').forEach(a=>{const href=a.getAttribute('href');if(href&&/^(index|activities|schedule|game|profile|leaderboard)\.html/.test(href))a.addEventListener('click',()=>{document.body.classList.add('hy-page-leaving')})});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
window.HalqehExperience={addNotice,showNotices,checkUpdate};
})();
