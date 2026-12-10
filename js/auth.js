(function(window,document){
'use strict';
const ALI_WISDOMS = [
 {a:"العِلمُ سُلطانٌ",m:"دانش، قدرت و فرمانروایی است",s:"غررالحکم"},
 {a:"الحِلمُ عِشْرةٌ",m:"بردباری، وسیله نیک‌رفتاری با مردم است",s:"غررالحکم"},
 {a:"الصَّبرُ ظَفَرٌ",m:"صبر، سرانجام به پیروزی می‌انجامد",s:"غررالحکم"},
 {a:"مَن عَرَفَ نَفسَهُ فَقَد عَرَفَ رَبَّهُ",m:"هر کس خود را بشناسد، پروردگارش را شناخته است",s:"غررالحکم"},
 {a:"قِیمَةُ کُلِّ امرِئٍ ما یُحسِنُهُ",m:"ارزش هر انسان به چیزی است که آن را نیکو انجام می‌دهد",s:"نهج‌البلاغه، حکمت ۸۱"},
 {a:"العَقلُ حِفظُ التَّجارِبِ",m:"عقل، نگه‌داری تجربه‌هاست",s:"غررالحکم"},
 {a:"العَفوُ تاجُ المَکارِمِ",m:"گذشت، تاج بزرگواری‌هاست",s:"غررالحکم"},
 {a:"مَن قَلَّ کَلامُهُ قَلَّت آثامُهُ",m:"هر که سخنش کمتر باشد، لغزش‌هایش کمتر است",s:"غررالحکم"},
 {a:"الصِّدقُ نَجاةٌ",m:"راستگویی، مایه نجات است",s:"غررالحکم"},
 {a:"الأمانَةُ أَداءٌ",m:"امانت، به‌جا آوردن حق است",s:"غررالحکم"},
 {a:"حُسنُ الخُلُقِ خَیرُ قَرینٍ",m:"خوش‌اخلاقی بهترین همنشین است",s:"غررالحکم"},
 {a:"التَّواضُعُ رِفعةٌ",m:"فروتنی، مایه سربلندی است",s:"غررالحکم"},
 {a:"الحِلمُ سِترُ العیوبِ",m:"بردباری، پوشاننده عیب‌هاست",s:"غررالحکم"},
 {a:"الشُّکرُ زینَةُ الغِنَى",m:"شکرگزاری، زینت بی‌نیازی است",s:"غررالحکم"},
 {a:"القَناعَةُ مالٌ لا یَنفَدُ",m:"قناعت، مالی پایان‌ناپذیر است",s:"نهج‌البلاغه، حکمت ۵۷"},
 {a:"لا غِنَى کَالعَقلِ",m:"هیچ بی‌نیازی‌ای مانند عقل نیست",s:"نهج‌البلاغه، حکمت ۵۴"},
 {a:"لا میراثَ کَالأدَبِ",m:"هیچ میراثی مانند ادب نیست",s:"نهج‌البلاغه، حکمت ۵۴"},
 {a:"لا ظَهیرَ کَالمُشاورةِ",m:"هیچ پشتیبانی مانند مشورت نیست",s:"نهج‌البلاغه، حکمت ۵۴"},
 {a:"مَن استَبدَّ بِرَأیِهِ هَلَکَ",m:"هر که در رأی خود استبداد کند، هلاک می‌شود",s:"غررالحکم"},
 {a:"الفِکرُ مِرآةٌ صافیةٌ",m:"اندیشه، آینه‌ای صاف است",s:"غررالحکم"},
 {a:"مَن صَبَرَ ظَفِرَ",m:"هر که صبر کند، پیروز می‌شود",s:"غررالحکم"},
 {a:"العَدلُ حَیاةٌ",m:"عدالت، زندگی‌بخش است",s:"غررالحکم"},
 {a:"الجَهلُ مَوتٌ",m:"نادانی، مرگ است",s:"غررالحکم"},
 {a:"العِلمُ خَیرٌ مِنَ المالِ",m:"دانش از مال بهتر است",s:"نهج‌البلاغه، حکمت ۱۴۷"},
 {a:"العِلمُ یَحکُمُ وَالمالُ مَحکومٌ عَلَیهِ",m:"دانش فرمان می‌راند و مال فرمان‌بردار است",s:"نهج‌البلاغه، حکمت ۱۴۷"},
 {a:"الصَّدَقَةُ دَواءٌ",m:"صدقه، درمان است",s:"غررالحکم"},
 {a:"حُسنُ الظَّنِّ راحةُ القَلبِ",m:"خوش‌گمانی، آرامش دل است",s:"غررالحکم"},
 {a:"کَفى بِالعِلمِ شَرَفاً أن یَدَّعِیَهُ مَن لا یُحسِنُهُ",m:"برای شرافت دانش همین بس که حتی نادان آن را ادعا می‌کند",s:"نهج‌البلاغه، حکمت ۲۰۵"},
 {a:"مَن نَصَبَ نَفسَهُ لِلنّاسِ إماماً فَلیَبدَأ بِتَعلیمِ نَفسِهِ",m:"هر که خود را پیشوای مردم می‌داند، باید از آموزش خویش آغاز کند",s:"نهج‌البلاغه، حکمت ۷۳"},
 {a:"مَن أبطَأَ بِهِ عَمَلُهُ لَم یُسرِع بِهِ نَسَبُهُ",m:"هر که عملش او را عقب اندازد، نسبش او را پیش نمی‌اندازد",s:"نهج‌البلاغه، حکمت ۲۳"},
 {a:"الصَّمتُ حُکمٌ",m:"سکوت، حکمتی است",s:"غررالحکم"},
 {a:"الصَّمتُ زَینُ العالِمِ",m:"سکوت، زینت دانشمند است",s:"غررالحکم"},
 {a:"مَن لَم یَملِک غَضَبَهُ لَم یَملِک عَقلَهُ",m:"هر که خشم خود را در اختیار نداشته باشد، عقل خود را در اختیار ندارد",s:"غررالحکم"},
 {a:"أکبَرُ العَیبِ أن تَعیبَ ما فیکَ مِثلُهُ",m:"بزرگ‌ترین عیب این است که چیزی را عیب بدانی که مانندش در خودت هست",s:"غررالحکم"},
 {a:"مَن کَثُرَ فِکرُهُ فی العَواقِبِ لَم یَشجَع عَلَى المَخاطِرِ",m:"هر که بسیار در عاقبت کار بیندیشد، بی‌محابا وارد خطر نمی‌شود",s:"غررالحکم"},
 {a:"ثَمَرَةُ العِلمِ العَمَلُ بِهِ",m:"میوه دانش، عمل کردن به آن است",s:"غررالحکم"},
 {a:"العِلمُ یَدعُو إِلَى العَمَلِ",m:"دانش، انسان را به عمل فرا می‌خواند",s:"غررالحکم"},
 {a:"خَیرُ النّاسِ مَن نَفَعَ النّاسَ",m:"بهترین مردم کسی است که به مردم سود برساند",s:"غررالحکم"},
 {a:"مَن کَرُمَت عَلَیهِ نَفسُهُ هانَت عَلَیهِ شَهَواتُهُ",m:"هر که نفسش نزد او گرامی باشد، خواهش‌های نفسانی نزدش خوار می‌شود",s:"غررالحکم"},
 {a:"التَّقوى رَأسُ الأخلاقِ",m:"تقوا سرآمد اخلاق است",s:"غررالحکم"},
 {a:"الإیمانُ شَجاعَةٌ",m:"ایمان، مایه شجاعت است",s:"غررالحکم"},
 {a:"الحَسَدُ داءٌ لا دَواءَ لَهُ",m:"حسد بیماری‌ای است که درمانی دشوار دارد",s:"غررالحکم"},
 {a:"مَن کَثُرَ مِزاحُهُ استُخِفَّ بِهِ",m:"هر که شوخی‌اش بسیار شود، سبک شمرده می‌شود",s:"غررالحکم"},
 {a:"مَن عَظُمَت هِمَّتُهُ صَغُرَت فِتنَتُهُ",m:"هر که همتش بلند باشد، دل‌مشغولی‌های کوچک بر او چیره نمی‌شوند",s:"غررالحکم"},
 {a:"الوَفاءُ مِن شِیَمِ الأحرارِ",m:"وفاداری از خصلت‌های آزادگان است",s:"غررالحکم"},
 {a:"مَن کَثُرَ مَعروفُهُ کَثُرَ مَحبوبُهُ",m:"هر که نیکی‌اش بسیار باشد، محبوبیتش بسیار می‌شود",s:"غررالحکم"},
 {a:"مَن جادَ سادَ",m:"هر که بخشش کند، سروری می‌یابد",s:"غررالحکم"},
 {a:"مَن شاوَرَ ذَوِی الألبابِ دَلَّ على الصَّوابِ",m:"هر که با خردمندان مشورت کند، به راه درست راهنمایی می‌شود",s:"غررالحکم"},
 {a:"الحِلمُ سَیِّدُ الأخلاقِ",m:"بردباری سرور اخلاق است",s:"غررالحکم"},
 {a:"العَدلُ أحلَى مِنَ العَسلِ",m:"عدالت از عسل شیرین‌تر است",s:"غررالحکم"},
 {a:"الکَذِبُ خِیانَةٌ",m:"دروغ، خیانت است",s:"غررالحکم"},
 {a:"مَن طَلَبَ العِلمَ لِیُباهیَ بِهِ لَم یَنفَعْهُ عِلمُهُ",m:"هر که دانش را برای فخرفروشی بخواهد، دانشش به او سود نمی‌رساند",s:"غررالحکم"},
 {a:"أحسَنُ الکَلامِ ما زانَهُ حُسنُ النِّظامِ",m:"بهترین سخن آن است که نظم و ساختار نیکو داشته باشد",s:"غررالحکم، حکمت ۳۳۰۴"},
{a:"الْعَجْزُ آفَةٌ وَالصَّبْرُ شَجَاعَةٌ وَالزُّهْدُ ثَرْوَةٌ وَالْوَرَعُ جُنَّةٌ وَنِعْمَ الْقَرِينُ الرِّضَى",m:"ناتوانی آفت است؛ شکیبایی شجاعت، پارسایی سپر، و خشنودی بهترین همراه است",s:"نهج‌البلاغه، حکمت ۴"},
 {a:"الْعِلْمُ وِرَاثَةٌ كَرِيمَةٌ وَالْآدَابُ حُلَلٌ مُجَدَّدَةٌ وَالْفِكْرُ مِرْآةٌ صَافِيَةٌ",m:"دانش میراثی گران‌بهاست؛ ادب جامه‌هایی نو و اندیشه آینه‌ای شفاف است",s:"نهج‌البلاغه، حکمت ۵"},
 {a:"صَدْرُ الْعَاقِلِ صُنْدُوقُ سِرِّهِ وَالْبَشَاشَةُ حِبَالَةُ الْمَوَدَّةِ وَالِاحْتِمَالُ قَبْرُ الْعُيُوبِ",m:"سینه خردمند صندوق راز اوست؛ گشاده‌رویی دام دوستی و بردباری پوشاننده عیب‌هاست",s:"نهج‌البلاغه، حکمت ۶"},
 {a:"وَالْبُخْلُ عَارٌ وَالْجُبْنُ مَنْقَصَةٌ وَالْفَقْرُ يُخْرِسُ الْفَطِنَ عَنْ حُجَّتِهِ وَالْمُقِلُّ غَرِيبٌ فِي بَلْدَتِهِ",m:"بخل ننگ است، ترس کاستی است؛ تنگدستی زبان زیرک را از بیان حجتش بازمی‌دارد و تهیدست در شهر خود غریب است",s:"نهج‌البلاغه، حکمت ۳"},
 {a:"قُرِنَتِ الْهَيْبَةُ بِالْخَيْبَةِ وَالْحَيَاءُ بِالْحِرْمَانِ وَالْفُرْصَةُ تَمُرُّ مَرَّ السَّحَابِ فَانْتَهِزُوا فُرَصَ الْخَيْرِ",m:"ترس با نومیدی و آزرم با محرومیت همراه است؛ فرصت چون ابر می‌گذرد، پس فرصت‌های نیک را غنیمت بشمارید",s:"نهج‌البلاغه، حکمت ۲۱"},
 {a:"أَزْرَى بِنَفْسِهِ مَنِ اسْتَشْعَرَ الطَّمَعَ وَرَضِيَ بِالذُّلِّ مَنْ كَشَفَ ضُرَّهُ وَهَانَتْ عَلَيْهِ نَفْسُهُ مَنْ أَمَّرَ عَلَيْهَا لِسَانَهُ",m:"کسی که طمع را پیشه کند خود را خوار کرده؛ آن‌که رنجش را نزد هرکس آشکار سازد به خواری تن داده و کسی که زبانش بر او فرمان براند، بی‌ارج می‌شود",s:"نهج‌البلاغه، کلمات قصار"},
 {a:"كُنْ فِي الْفِتْنَةِ كَابْنِ اللَّبُونِ لَا ظَهْرٌ فَيُرْكَبَ وَلَا ضَرْعٌ فَيُحْلَبَ",m:"در فتنه مانند بچه‌شتر باش؛ نه پشتی داشته باش که بر آن سوار شوند و نه شیری که بدوشند",s:"نهج‌البلاغه، کلمات قصار"},
 {a:"وَمَنْ رَضِيَ عَنْ نَفْسِهِ كَثُرَ السَّاخِطُ عَلَيْهِ",m:"هرکس از خودراضی باشد، ناخشنودان از او بسیار می‌شوند",s:"نهج‌البلاغه، کلمات قصار"}

];

function showWisdom(){
 var a=$('#aliWisdomArabic'),m=$('#aliWisdomMeaning'),s=$('#aliWisdomSource');
 if(!a||!m||!s)return;
 var item=ALI_WISDOMS[Math.floor(Math.random()*ALI_WISDOMS.length)];
 a.classList.remove('is-typing');
 a.textContent='« '+item.a+' »';m.textContent=item.m;s.textContent=item.s;
}
var $=function(s){return document.querySelector(s);};
function api(){return window.KanoonApp&&window.KanoonApp.api;}
function toast(m,e){var t=window.KanoonApp&&window.KanoonApp.toast;if(t)(e?t.error:t.success)(m);else alert(m);}
 function showAuthFeedback(form,message){
  if(!form)return;
  var box=form.querySelector('.auth-feedback');
  if(!box){box=document.createElement('p');box.className='auth-feedback';box.setAttribute('role','alert');box.setAttribute('aria-live','assertive');form.insertBefore(box,form.firstChild);}
  box.textContent=String(message||'خطای نامشخص در ورود');box.hidden=false;
 }
function normalizeDigits(value){return String(value||'').replace(/[۰-۹]/g,function(c){return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c));}).replace(/[٠-٩]/g,function(c){return String('٠١٢٣٤٥٦٧٨٩'.indexOf(c));});}
function validPhone(p){return /^09\d{9}$/.test(normalizeDigits(p).trim());}
function init(){
 showWisdom();
 if(new URLSearchParams(window.location.search).get('reason')==='session-expired')toast('نشست ورودت منقضی شده؛ دوباره با شماره همراه و گذرواژه وارد شو.','error');
 var form=$('#memberForm'), name=$('#nameInput'), phone=$('#phoneInput'), password=$('#passwordInput'), btn=$('#memberSubmit');
 if(!form||!name||!phone||!password)return;
 var authMode=form.getAttribute('data-auth-mode')==='register'?'register':'login';
 var submitLabel=authMode==='register'?'ساخت حساب':'ورود';
 function revealAuthResult(title,subtitle,pending){
  var card=form.closest('.auth-direct-card');
  var success=document.querySelector('.auth-step-success');
  if(card)card.hidden=true;
  if(success){success.hidden=false;success.classList.add('active');}
  var titleEl=$('#welcomeTitle'),subtitleEl=$('#welcomeSubtitle');
  if(titleEl)titleEl.textContent=title;
  if(subtitleEl)subtitleEl.textContent=subtitle;
  var profileLink=document.querySelector('.auth-actions a[href="profile.html"]');
  if(profileLink)profileLink.hidden=!!pending;
  var homeLink=document.querySelector('.auth-actions a[href="index.html"]');
  if(pending&&homeLink){homeLink.href='login.html';homeLink.textContent='بازگشت به صفحه ورود';}
  document.querySelectorAll('.auth-step').forEach(function(step){step.classList.toggle('active',step===success);});
  password.value='';
  window.scrollTo(0,0);
 }
 if(authMode==='register')name.required=true;
 phone.addEventListener('input',function(){phone.value=normalizeDigits(phone.value).replace(/\D/g,'').slice(0,11);});
 form.addEventListener('submit',async function(e){
  e.preventDefault();
  var previousFeedback=form.querySelector('.auth-feedback');if(previousFeedback){previousFeedback.hidden=true;previousFeedback.textContent='';}
  var n=String(name.value||'').trim().replace(/\s+/g,' '), p=normalizeDigits(phone.value).trim(), pass=password.value;
  if(authMode==='register'&&n.split(' ').filter(Boolean).length<2){toast('نام و نام خانوادگی را کامل وارد کن','error');name.focus();return;}
  if(!validPhone(p)){toast('شماره همراه نامعتبر است','error');phone.focus();return;}
  if(!pass||pass.length<8){toast('گذرواژه باید دست‌کم ۸ نویسه داشته باشد','error');password.focus();return;}
  var service=api(); if(!service){toast('اتصال به سرور آماده نیست','error');return;}
  btn.disabled=true;btn.textContent='در حال بررسی...';
   form.setAttribute('aria-busy','true');
   var loading=document.createElement('div');
   loading.className='hy-auth-loading-overlay';
   loading.setAttribute('role','status');
   loading.setAttribute('aria-live','polite');
   loading.innerHTML='<div class="hy-auth-loading-card"><span class="hy-auth-gear" aria-hidden="true"><svg viewBox="0 0 48 48"><path d="M20 4h8l1.5 5.2a15.5 15.5 0 0 1 3.5 1.5l4.9-2.4 5.7 5.7-2.4 4.9a15.5 15.5 0 0 1 1.5 3.5L48 24v8l-5.2 1.5a15.5 15.5 0 0 1-1.5 3.5l2.4 4.9-5.7 5.7-4.9-2.4a15.5 15.5 0 0 1-3.5 1.5L28 52h-8l-1.5-5.2a15.5 15.5 0 0 1-3.5-1.5l-4.9 2.4-5.7-5.7 2.4-4.9a15.5 15.5 0 0 1-1.5-3.5L0 32v-8l5.2-1.5a15.5 15.5 0 0 1 1.5-3.5l-2.4-4.9L10 8.4l4.9 2.4a15.5 15.5 0 0 1 3.5-1.5Z" transform="translate(4 0) scale(.83)"/><circle cx="24" cy="24" r="7"/></svg></span><strong>در حال اتصال به حلقه‌یار</strong><small>لطفاً چند لحظه صبر کن…</small></div>';
   document.body.appendChild(loading);
   document.body.classList.add('hy-auth-loading');
   var authNavigating=false,requestTimer=null;
   try{
   var request=service.post({action:'memberAuth',name:n,phone:p,password:pass});
   var res=await Promise.race([request,new Promise(function(_,reject){requestTimer=setTimeout(function(){reject(new Error('پاسخ سرور بیش از ۳۵ ثانیه طول کشید؛ اتصال اینترنت را بررسی کن و دوباره تلاش کن.'));},35000);})]);
   if(!res||typeof res!=='object')throw new Error('پاسخ سرور معتبر نیست؛ دوباره تلاش کن.');
   if(res.pendingApproval){
    var resultIcon=document.querySelector('.auth-hero__icon--success span');
    if(resultIcon)resultIcon.textContent='⌛';
    revealAuthResult('درخواست عضویت ثبت شد',res.message||'حساب پس از بررسی مسئول حلقه فعال می‌شود.',true);
    return;
   }
   var profileLink=document.querySelector('.auth-actions a[href="profile.html"]');if(profileLink)profileLink.hidden=false;
   if(!res.member||typeof res.member!=='object'||!res.token)throw new Error('سرور پاسخ ورود را کامل برنگرداند. اتصال را بررسی کن و دوباره تلاش کن.');
   var session=window.KanoonApp&&window.KanoonApp.session;
   if(!session)throw new Error('بخش مدیریت ورود برنامه آماده نیست؛ برنامه را ببند و دوباره باز کن.');
   var previousMember=session.getMember();
   if(session.clearOfficial)session.clearOfficial();
   if(!previousMember||String(previousMember.id)!==String(res.member.id)){
    try{
     localStorage.removeItem('hy.notice.list');
     if(window.HalqehNative&&typeof window.HalqehNative.clearPendingPushHistory==='function')window.HalqehNative.clearPendingPushHistory();
    }catch(ignore){}
   }
   session.setMember(res.member,res.token);
   try {
    ['coach_token','coach_name','coach_master','coach_permissions','coach_camp_official'].forEach(function(key){sessionStorage.removeItem(key);});
   } catch (ignore) {}
   try {
    if(window.HalqehNative&&typeof window.HalqehNative.setMemberSessionActive==='function')window.HalqehNative.setMemberSessionActive(true);
   } catch (ignore) {}
   // Register the device token through the shared helper; this also records the
   // token locally so Firebase token refreshes do not cause duplicate requests.
   try {
    var nativeBridge=window.HalqehNative;
    if(nativeBridge&&typeof nativeBridge.getFcmToken==='function'&&typeof window.__halqehRegisterFcmToken==='function'){
     Promise.resolve(nativeBridge.getFcmToken()).then(function(nativeToken){
      return window.__halqehRegisterFcmToken(nativeToken,res.token);
     }).catch(function(error){
      if(window.console&&console.warn)console.warn('[HalqehYar] FCM token registration failed:',error&&error.message||'unknown');
     });
    }
   } catch(notificationError) {
    if(window.console&&console.warn)console.warn('[HalqehYar] FCM token unavailable:',notificationError&&notificationError.message||'unknown');
   }
   var savedSession=session.getMember();
   if(!savedSession||savedSession.token!==res.token)throw new Error('ورود تأیید شد، اما ذخیره نشست در گوشی انجام نشد. فضای ذخیره‌سازی برنامه را بررسی کن و دوباره تلاش کن.');
   var returnTo = new URLSearchParams(window.location.search).get('return') || 'index.html';
   if (/^[a-z0-9-]+\.html(?:\?[^#]*)?(?:#[\w-]+)?$/i.test(returnTo) && !/^login\.html/i.test(returnTo)) {
    authNavigating=true;

    window.location.replace(returnTo);
    return;
   }
   authNavigating=true;

   window.location.replace('index.html');
   return;
   $('#welcomeSubtitle').textContent=!res.existing?'حساب شما با موفقیت ساخته شد':(res.passwordInitialized?'حساب قدیمی فعال شد؛ از این به بعد با شماره و گذرواژه وارد شو':'ورود با موفقیت انجام شد');
   document.querySelectorAll('.auth-step').forEach(function(step){step.classList.toggle('active',step.getAttribute('data-step')==='2')});
   password.value='';
   window.scrollTo(0,0);
  }catch(err){var authError=String(err&&err.message||'خطا در ورود');if(authMode==='login'&&/این حساب قدیمی هنوز گذرواژه ندارد/.test(authError)){var nameGroup=name.closest('.form-group');if(nameGroup)nameGroup.hidden=false;name.required=true;name.placeholder='نام و نام خانوادگی ثبت‌شده';showAuthFeedback(form,'برای فعال‌سازی اولیه این حساب، نام و نام خانوادگی را دقیقاً مطابق اطلاعات ثبت‌شده وارد کن و دوباره دکمه ورود را بزن.');name.focus();}else{showAuthFeedback(form,authError);toast(authError,'error');}}
  finally{
    if(requestTimer)clearTimeout(requestTimer);
    btn.disabled=false;btn.textContent=submitLabel;
    form.removeAttribute('aria-busy');
    if(!authNavigating){
     document.body.classList.remove('hy-auth-loading');
     var activeOverlay=document.querySelector('.hy-auth-loading-overlay');
     if(activeOverlay)activeOverlay.remove();
    }
   }
 });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})(window,document);
