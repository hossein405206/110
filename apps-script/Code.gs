/* ============================================================================
   313 / حلقه شهید هادی ذوالفقاری
   Google Apps Script Backend v4
   ----------------------------------------------------------------------------
   این فایل را داخل Google Apps Script پروژه‌ی backend قرار بده.

   قبل از Deploy:
   1) SPREADSHEET_ID را وارد کن
   2) DRIVE_FOLDER_ID را وارد کن
   3) تابع setup() را یک بار اجرا کن
   4) کدهای تصادفی مسئولین را از شیت «مسئولین» بردار و امن به مسئول مربوطه تحویل بده؛ اطلاعات مربی ارشد را در Script Properties تنظیم کن
   4.1) ورود اعضا با شماره همراه + گذرواژه است؛ گذرواژه فقط به صورت HMAC hash نگه‌داری می‌شود
   4.2) برای تغییر ساختار شیت‌ها، بعد از ذخیره این کد تابع setup() را اجرا کن
   5) Deploy > Manage deployments > ویرایش Deployment فعلی > انتخاب نسخه جدید > Deploy
      Execute as: Me
      Who has access: Anyone
   6) فقط اگر عمداً Deployment جدید ساختی، URL جدید را در js/main.js هم جایگزین کن.

   ساختار داده‌ها در Google Sheets:
   تنظیمات، مربیان، مسئولین، اعضا، رویدادها، اردوها،
   ثبت‌نام‌ها، حضورغیاب، اخطارها، بازی
   ============================================================================ */

var CFG = {
  SPREADSHEET_ID: '181xhlPLXByFjDRqos0pSi7K-iUsN8MUxTacTtzFTh4U',
  DRIVE_FOLDER_ID: '1D0UJh3swn-wXDfn0rGORpZh9hWqO00xd',
  TIMEZONE: 'Asia/Tehran',
  TOKEN_TTL_MS: 1000 * 60 * 60 * 12,
  MEMBER_TOKEN_TTL_MS: 1000 * 60 * 60 * 24 * 365 * 100,
  DEFAULT_GAME_PRIZE: 'به بیشترین رکورد هفته جایزه داده می شود',
  MASTER_COACH_NAME: 'مربی ارشد'
};

// Credentials are stored in Script Properties, never in the public repository.
function getMasterCoachConfig() {
  var props = PropertiesService.getScriptProperties();
  return {
    phone: normalizeIranMobile_(props.getProperty('MASTER_COACH_PHONE') || ''),
    code: String(props.getProperty('MASTER_COACH_CODE') || '').trim(),
    name: String(props.getProperty('MASTER_COACH_NAME') || CFG.MASTER_COACH_NAME).trim() || CFG.MASTER_COACH_NAME
  };
}

var HEADERS = {
  'تنظیمات': ['key','value'],
  'مربیان': ['code','name','phone','active','role','permissions','createdAt','updatedAt'],
  'مسئولین': ['code','name','role','active','createdAt','phone'],
  'اعضا': ['id','firstName','lastName','name','phone','nickname','bio','profileCompleted','bestScore','active','createdAt','passwordSalt','passwordHash','profileImage','approvalStatus','approvedAt','approvedBy'],
  'رویدادها': ['id','title','description','imageUrl','imageId','label','date','active','sort','createdAt','updatedAt','targetPage'],
  'گزارش فعالیت‌ها': ['id','title','description','date','imageIds','active','createdAt','updatedAt','createdBy'],
  'اردوها': ['id','title','status','createdAt','cardNumber','cost','registrationDeadline','capacity'],
  'کیف پول بازی': ['memberId','coins','owned','equippedHat','equippedOutfit','runs','updatedAt'],
  'ثبت‌نام‌ها': ['id','campId','firstName','lastName','fatherName','fatherPhone','phone','nationalCode','photoUrl','status','createdAt','updatedAt','receiptPhotoUrl','paymentStatus','receiptUploadToken'],
  'حضورغیاب': ['date','memberId','memberName','prayer','status','note','officialCode','createdAt'],
  'اخطارها': ['date','responsibility','memberId','memberName','reason','officialCode','createdAt'],
  'بازی': ['weekKey','memberId','playerName','score','updatedAt'],
  'برنامه': ['id','day','title','time','location','active','sort','createdAt','updatedAt','category','audience'],
  'سانس‌ها': ['id','title','day','time','location','cost','cardNumber','capacity','registrationDeadline','active','createdAt','updatedAt'],
  'ثبت‌نام سانس': ['id','sessionId','firstName','lastName','phone','status','paymentStatus','receiptPhotoUrl','receiptUploadToken','createdAt','updatedAt'],
  'بازخوردها': ['id','name','phone','category','message','status','createdAt','memberId','ticketId','replies','updatedAt'],
  'ثبت‌نام حلقه': ['id','memberId','firstName','lastName','phone','nationalCode','birthDate','fatherName','fatherPhone','address','school','grade','guardianName','emergencyPhone','status','createdAt','updatedAt','mosqueId','ringId','ringName'],
  'گزارش خطاها': ['timestamp','requestId','method','action','category','message','stack'],
  'مساجد': ['id','name','imamName','imamPhone','address','city','province','latitude','longitude','imageUrl','imageId','themeColor','description','showProfilePoints','showProfileBestScore','status','createdAt','updatedAt','createdBy'],
  'درخواست ثبت مسجد': ['id','mosqueName','imamName','imamPhone','address','city','province','latitude','longitude','submitterName','submitterPhone','notes','status','createdAt','updatedAt','reviewedAt','reviewedBy'],
  'عضویت‌های مسجد': ['id','mosqueId','memberId','memberPhone','status','message','createdAt','updatedAt','reviewedAt','reviewedBy'],
  'مسئولان مسجد': ['id','mosqueId','coachCode','coachName','role','active','createdAt','updatedAt'],
  'انتخاب مسجد': ['memberId','mosqueId','selectedAt','lockedUntil','updatedAt'],
  'حلقه‌های مسجد': ['id','mosqueId','name','description','active','createdAt','updatedAt'],
  'دستگاه‌های اعلان': ['token','memberId','phone','active','createdAt','updatedAt'],
  'دنبال‌کردن‌ها': ['followerId','followingId','createdAt'],
  'بازی‌های چندگانه': ['gameId','weekKey','memberId','playerName','score','updatedAt']
};

/* -------------------------------------------------------------------------- */
/* HTTP                                                                      */
/* -------------------------------------------------------------------------- */

var APP_VERSION = '4.54.0-arcade-registry';
var CURRENT_API_ACTION_ = '';

function doGet(e) {
  var p = (e && e.parameter) || {};
  var requestId = Utilities.getUuid();
  try {
    var result = handleGet(p);
    if (result && typeof result === 'object' && !result.requestId) result.requestId = requestId;
    return json(result);
  } catch (err) {
    return json(backendErrorResponse_(err, 'GET', String(p.action || 'ping'), requestId));
  }
}

function doPost(e) {
  var requestId = Utilities.getUuid();
  var p = {};
  try {
    var raw = e && e.postData ? e.postData.contents : '{}';
    p = JSON.parse(raw || '{}');
    if (!p || typeof p !== 'object' || Array.isArray(p)) throw new Error('بدنهٔ درخواست باید یک شیء معتبر باشد');
    var result = handlePost(p);
    if (result && typeof result === 'object' && !result.requestId) result.requestId = requestId;
    return json(result);
  } catch (err) {
    return json(backendErrorResponse_(err, 'POST', String(p.action || 'parse'), requestId));
  }
}

function json(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function safeError(err) {
  var message = err && err.message ? err.message : String(err);
  return String(message || 'خطای ناشناخته').slice(0, 800);
}

// این تابع هیچ توکن، گذرواژه، شماره همراه یا بدنهٔ کامل درخواست را ذخیره نمی‌کند.
function backendErrorResponse_(err, method, action, requestId) {
  var message = safeError(err);
  var expected = isExpectedClientError_(message);
  var category = expected ? 'درخواست/اعتبارسنجی' : 'خطای فنی';
  recordBackendError_({
    timestamp: nowIso(),
    requestId: requestId,
    method: method,
    action: String(action || 'unknown').slice(0, 80),
    category: category,
    message: message,
    stack: expected ? '' : String(err && err.stack || '').slice(0, 4000)
  });

  var publicMessage = expected
    ? message
    : 'فعلاً انجام این درخواست با یک اختلال فنی روبه‌رو شده است. نگران نباش؛ اطلاعات حسابت پاک نشده. چند دقیقه دیگر دوباره تلاش کن.';

  return {
    ok: false,
    error: expected ? publicMessage : (publicMessage + ' (کد پیگیری: ' + requestId + ')'),
    errorCode: expected ? 'REQUEST_ERROR' : 'SERVER_ERROR',
    requestId: requestId,
    hint: expected ? '' : 'اگر مشکل ادامه داشت، همین کد پیگیری را برای پشتیبانی بفرست.',
    version: APP_VERSION
  };
}

function isExpectedClientError_(message) {
  return /نامعتبر|الزامی|وارد کن|انتخاب کن|پیدا نشد|نشست|دسترسی|غیرفعال|مجاز نیست|قبلاً|تکمیل کن|حداکثر|باید|اشتباه است|نادرست است|معتبر نیست|حجم|فرمت|فقط |ثبت‌نام|تغییر کرده|منقضی|تکراری|کد مربی|گذرواژه|شماره همراه|بدنهٔ درخواست/.test(String(message || ''));
}

function recordBackendError_(entry) {
  try {
    var sheet = getSheet('گزارش خطاها');
    sheet.appendRow([
      entry.timestamp || nowIso(),
      entry.requestId || '',
      entry.method || '',
      entry.action || '',
      entry.category || '',
      entry.message || '',
      entry.stack || ''
    ]);
    // نگه‌داری آخرین 1000 خطا برای جلوگیری از بزرگ‌شدن بی‌پایان گزارش.
    var last = sheet.getLastRow();
    if (last > 1001) sheet.deleteRows(2, last - 1001);
  } catch (logErr) {
    console.error('[313][' + String(entry.requestId || '') + '] Failed to write error log: ' + safeError(logErr));
  }
}

function listSystemErrors_(limit) {
  var rows = getSheetObjects('گزارش خطاها');
  var count = Math.max(1, Math.min(100, Number(limit || 50)));
  return rows.slice(-count).reverse().map(function(r) {
    return {
      timestamp: String(r.timestamp || ''),
      requestId: String(r.requestId || ''),
      method: String(r.method || ''),
      action: String(r.action || ''),
      category: String(r.category || ''),
      message: String(r.message || ''),
      stack: String(r.stack || '')
    };
  });
}

/* -------------------------------------------------------------------------- */
/* Setup                                                                      */
/* -------------------------------------------------------------------------- */

function scheduleDayIndex(day){
  var normalized=String(day||'').replace(/\u200c/g,'').trim();
  return ['شنبه','یکشنبه','دوشنبه','سهشنبه','چهارشنبه','پنجشنبه','جمعه'].indexOf(normalized);
}
function listSchedulePublic(){
  var rows=getSheetObjects('برنامه').filter(function(x){return String(x.active).toLowerCase()!=='false';});
  rows=rows.map(function(x){x.category=(String(x.category||'حلقه')==='بازی')?'بازی':'حلقه';var a=String(x.audience||'').trim();x.audience=['راهنمایی','دبستان','هر دو'].indexOf(a)>=0?a:'هر دو';return x;});
  rows.sort(function(a,b){
    var ai=scheduleDayIndex(a.day),bi=scheduleDayIndex(b.day);
    if(ai<0)ai=99;if(bi<0)bi=99;
    if(ai!==bi)return ai-bi;
    var ac=String(a.createdAt||''),bc=String(b.createdAt||'');
    if(ac!==bc)return ac.localeCompare(bc);
    return String(a.title||'').localeCompare(String(b.title||''),'fa');
  });
  return {ok:true,items:rows};
}
function weeklySessionCounts_(){
  var counts={};
  getSheetObjects('ثبت‌نام سانس').forEach(function(r){
    var id=String(r.sessionId||'').trim(),status=String(r.status||'').trim();
    if(!id||status==='رد شد'||status==='لغو شد')return;
    counts[id]=(counts[id]||0)+1;
  });
  return counts;
}
function listWeeklySessionsPublic_(includeInactive){
  var counts=weeklySessionCounts_(),today=currentDate();
  return {ok:true,items:getSheetObjects('سانس‌ها').filter(function(r){
    if(!includeInactive&&!truthy(r.active))return false;
    if(includeInactive)return true;
    var deadline=String(r.registrationDeadline||'').trim();
    return !deadline||(isValidIsoDate_(deadline)&&deadline>=today);
  }).map(function(r){
    var id=String(r.id||''),capacity=Number(r.capacity||0),count=Number(counts[id]||0);
    return {id:id,title:String(r.title||''),day:String(r.day||''),time:String(r.time||''),
      location:String(r.location||''),cost:Number(r.cost||0),cardNumber:String(r.cardNumber||''),
      capacity:capacity,registrationCount:count,isFull:capacity>0&&count>=capacity,
      registrationDeadline:String(r.registrationDeadline||'')};
  })};
}
function saveWeeklySession_(p){
  requireCoachPermission(p.token,'registrations');
  var title=String(p.title||'').trim(),day=String(p.day||'').trim(),time=String(p.time||'').trim();
  var location=String(p.location||'').trim();
  var costText=normalizeIranDigits(String(p.cost==null?'':p.cost)).replace(/[\s,،٬]/g,'');
  var cost=Number(costText||0),card=normalizeIranDigits(String(p.cardNumber||'')).replace(/[\s-]/g,'');
  var capText=normalizeIranDigits(String(p.capacity==null?'':p.capacity)).replace(/[\s,،٬]/g,'');
  var capacity=Number(capText||0),deadline=String(p.registrationDeadline||'').trim(),id=String(p.id||'').trim();
  if(!title||title.length>120)throw new Error('عنوان سانس را وارد کن (حداکثر ۱۲۰ نویسه)');
  if(!day||day.length>30)throw new Error('روز سانس را وارد کن');
  if(!time||!/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(time))throw new Error('ساعت سانس را به شکل ۱۸:۳۰ وارد کن');
  if(location.length>160)throw new Error('مکان سانس بیش از حد طولانی است');
  if(!isFinite(cost)||cost<0||cost>10000000000)throw new Error('هزینه سانس معتبر نیست');
  if(cost>0&&!/^\d{16,26}$/.test(card))throw new Error('شماره کارت یا شبای مقصد را درست وارد کن');
  if(!Number.isInteger(capacity)||capacity<1||capacity>100000)throw new Error('ظرفیت باید عددی بین ۱ تا ۱۰۰٬۰۰۰ نفر باشد');
  if(deadline&&!isValidIsoDate_(deadline))throw new Error('مهلت ثبت‌نام معتبر نیست');
  if(deadline&&deadline<currentDate())throw new Error('مهلت ثبت‌نام نمی‌تواند در گذشته باشد');
  var sheet=getSheet('سانس‌ها'),pos=id?findRow(sheet,'id',id):0,rows=getSheetObjects('سانس‌ها');
  if(id&&!pos)throw new Error('سانس برای ویرایش پیدا نشد');
  if(pos){
    var old=rows.filter(function(r){return String(r.id)===id;})[0]||{};
    if(Number(weeklySessionCounts_()[id]||0)>capacity)throw new Error('ظرفیت جدید از تعداد ثبت‌نام‌های فعلی کمتر است');
  }
  var obj={id:id||uid('WEEK'),title:title,day:day,time:time,location:location,cost:cost,
    cardNumber:cost?card:'',capacity:capacity,registrationDeadline:deadline,active:p.active!==false,
    createdAt:String((pos&&rows.filter(function(r){return String(r.id)===id;})[0]||{}).createdAt||nowIso()),updatedAt:nowIso()};
  var values=rowToArray('سانس‌ها',obj);
  if(pos)sheet.getRange(pos,1,1,values.length).setValues([values]);else sheet.appendRow(values);
  return {ok:true,item:obj};
}
function deleteWeeklySession_(p){
  requireCoachPermission(p.token,'registrations');
  var id=String(p.id||'').trim(),sheet=getSheet('سانس‌ها'),pos=findRow(sheet,'id',id);
  if(!id||!pos)throw new Error('سانس پیدا نشد');
  sheet.getRange(pos,HEADERS['سانس‌ها'].indexOf('active')+1).setValue(false);
  sheet.getRange(pos,HEADERS['سانس‌ها'].indexOf('updatedAt')+1).setValue(nowIso());
  return {ok:true,id:id};
}
function registerWeeklySession_(p){
  var auth=requireToken(p.token,['member']),phone=normalizeIranMobile_(auth.subject);
  var first=String(p.firstName||'').trim(),last=String(p.lastName||'').trim(),sessionId=String(p.sessionId||'').trim();
  if(!first||first.length>60||!last||last.length>80)throw new Error('نام و نام خانوادگی را کامل وارد کن');
  if(!/^09\d{9}$/.test(phone))throw new Error('شماره همراه حساب معتبر نیست');
  if(!sessionId)throw new Error('سانس موردنظر را انتخاب کن');
  var lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    var session=listWeeklySessionsPublic_().items.filter(function(x){return x.id===sessionId;})[0];
    if(!session)throw new Error('این سانس فعال نیست یا مهلت ثبت‌نام آن تمام شده است');
    if(session.isFull)throw new Error('ظرفیت این سانس تکمیل شده است');
    var existing=getSheetObjects('ثبت‌نام سانس').filter(function(r){
      return String(r.sessionId)===sessionId&&normalizeIranMobile_(r.phone)===phone&&String(r.status)!=='رد شد'&&String(r.status)!=='لغو شد';
    })[0];
    if(existing)throw new Error('برای این سانس قبلاً درخواست ثبت کرده‌ای');
    var paid=session.cost>0,token=paid?Utilities.getUuid()+'-'+Utilities.getUuid():'';
    var row={id:uid('WREG'),sessionId:sessionId,firstName:first,lastName:last,phone:phone,
      status:paid?'در انتظار پرداخت':'تایید شد',paymentStatus:paid?'منتظر ارسال رسید':'پرداخت لازم نیست',
      receiptPhotoUrl:'',receiptUploadToken:token,createdAt:nowIso(),updatedAt:nowIso()};
    getSheet('ثبت‌نام سانس').appendRow(rowToArray('ثبت‌نام سانس',row));
    return {ok:true,id:row.id,status:row.status,receiptUploadToken:token,
      session:{id:session.id,title:session.title,day:session.day,time:session.time,location:session.location,
        cost:session.cost,cardNumber:session.cardNumber,capacity:session.capacity}};
  }finally{lock.releaseLock();}
}
function uploadWeeklySessionReceipt_(p){
  var id=String(p.registrationId||'').trim(),token=String(p.receiptUploadToken||'').trim();
  if(!id||!token)throw new Error('اطلاعات امن ارسال رسید ناقص است');
  var sheet=getSheet('ثبت‌نام سانس'),pos=findRow(sheet,'id',id);
  if(!pos)throw new Error('درخواست سانس پیدا نشد');
  var width=HEADERS['ثبت‌نام سانس'].length,values=sheet.getRange(pos,1,1,width).getValues()[0];
  var ti=HEADERS['ثبت‌نام سانس'].indexOf('receiptUploadToken'),si=HEADERS['ثبت‌نام سانس'].indexOf('status');
  if(String(values[ti]||'')!==token)throw new Error('مجوز ارسال رسید معتبر نیست');
  if(String(values[si]||'')!=='در انتظار پرداخت')throw new Error('این درخواست در انتظار پرداخت نیست');
  var base64=String(p.receiptBase64||''),mime=String(p.receiptMimeType||'image/jpeg').toLowerCase();
  if(!base64)throw new Error('تصویر رسید پرداخت را انتخاب کن');
  var uploaded=uploadConsentPhotoPrivate(base64,mime,'weekly-session-payment-'+Date.now());
  values[HEADERS['ثبت‌نام سانس'].indexOf('receiptPhotoUrl')]=uploaded.url;
  values[ti]='';values[si]='در انتظار تایید رسید';
  values[HEADERS['ثبت‌نام سانس'].indexOf('paymentStatus')]='در انتظار تایید رسید';
  values[HEADERS['ثبت‌نام سانس'].indexOf('updatedAt')]=nowIso();
  sheet.getRange(pos,1,1,width).setValues([values]);
  return {ok:true,status:'در انتظار تایید رسید'};
}
function listWeeklySessionReceipts_(){
  var sessions={};getSheetObjects('سانس‌ها').forEach(function(s){sessions[String(s.id||'')]={title:String(s.title||''),cost:Number(s.cost||0)};});
  return getSheetObjects('ثبت‌نام سانس').filter(function(r){
    return sessions[String(r.sessionId||'')]&&sessions[String(r.sessionId||'')].cost>0&&String(r.status||'')!=='رد شد';
  }).map(function(r){var s=sessions[String(r.sessionId||'')]||{};return {
    id:String(r.id||''),sessionId:String(r.sessionId||''),sessionTitle:s.title||'',cost:s.cost||0,
    firstName:String(r.firstName||''),lastName:String(r.lastName||''),phone:String(r.phone||''),
    status:String(r.status||''),paymentStatus:String(r.paymentStatus||''),hasReceipt:!!r.receiptPhotoUrl,createdAt:String(r.createdAt||'')
  };}).sort(function(a,b){return String(b.createdAt).localeCompare(String(a.createdAt));});
}
function getWeeklySessionReceipt_(p){
  requireCoachPermission(p.token,'registrations');
  var id=String(p.id||'').trim(),row=getSheetObjects('ثبت‌نام سانس').filter(function(r){return String(r.id||'')===id;})[0];
  if(!row)throw new Error('درخواست سانس پیدا نشد');
  var url=String(row.receiptPhotoUrl||''),match=/[?&]id=([A-Za-z0-9_-]{10,})/.exec(url);
  if(!match)throw new Error('برای این درخواست رسیدی ارسال نشده است');
  var file=DriveApp.getFileById(match[1]);
  if(file.isTrashed()||!/^weekly-session-payment-/i.test(String(file.getName()||'')))throw new Error('فایل رسید معتبر نیست');
  var parents=file.getParents(),inside=false;while(parents.hasNext()){if(parents.next().getId()===CFG.DRIVE_FOLDER_ID){inside=true;break;}}
  if(!inside)throw new Error('فایل رسید در پوشه خصوصی برنامه نیست');
  file.setSharing(DriveApp.Access.PRIVATE,DriveApp.Permission.NONE);
  if(file.getSharingAccess()!==DriveApp.Access.PRIVATE)throw new Error('دسترسی خصوصی فایل تأیید نشد');
  var blob=file.getBlob(),bytes=blob.getBytes();
  if(!bytes||!bytes.length||bytes.length>5*1024*1024)throw new Error('حجم رسید بیش از حد مجاز است');
  return {ok:true,mimeType:String(blob.getContentType()||'image/jpeg'),base64:Utilities.base64Encode(bytes)};
}
function setWeeklySessionPaymentStatus_(p){
  requireCoachPermission(p.token,'registrations');
  var id=String(p.id||'').trim(),next=String(p.status||'').trim();
  if(['تایید پرداخت','رد پرداخت'].indexOf(next)<0)throw new Error('وضعیت پرداخت معتبر نیست');
  var sheet=getSheet('ثبت‌نام سانس'),pos=findRow(sheet,'id',id);
  if(!pos)throw new Error('درخواست سانس پیدا نشد');
  var width=HEADERS['ثبت‌نام سانس'].length,values=sheet.getRange(pos,1,1,width).getValues()[0];
  var receiptIndex=HEADERS['ثبت‌نام سانس'].indexOf('receiptPhotoUrl');
  if(!values[receiptIndex])throw new Error('برای این درخواست رسیدی ارسال نشده است');
  values[HEADERS['ثبت‌نام سانس'].indexOf('paymentStatus')]=next;
  values[HEADERS['ثبت‌نام سانس'].indexOf('status')]=next==='تایید پرداخت'?'تایید شد':'رد شد';
  values[HEADERS['ثبت‌نام سانس'].indexOf('updatedAt')]=nowIso();
  sheet.getRange(pos,1,1,width).setValues([values]);
  return {ok:true,id:id,paymentStatus:next};
}

function saveSchedule(p){
  requireCoachPermission(p.token,'schedule');
  var sheet=getSheet('برنامه'), id=String(p.id||Utilities.getUuid()), rows=getSheetObjects('برنامه'), pos=findRowById('برنامه',id);
  var day=String(p.day||'').trim(),dayIndex=scheduleDayIndex(day);
  var category=String(p.category||'حلقه').trim();
  var audience=String(p.audience||'راهنمایی').trim();
  if(category!=='حلقه'&&category!=='بازی')throw new Error('دسته برنامه را انتخاب کن');
  if(['راهنمایی','دبستان','هر دو'].indexOf(audience)<0)throw new Error('گروه برنامه را انتخاب کن');
  var obj={id:id,day:day,title:String(p.title||'').trim(),time:'',location:String(p.location||'').trim(),active:p.active!==false,sort:dayIndex<0?99:dayIndex,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),category:category,audience:audience};
  if(dayIndex<0||!obj.title)throw new Error('روز معتبر و عنوان برنامه را وارد کن');
  if(obj.title.length>120)throw new Error('عنوان برنامه نباید بیشتر از ۱۲۰ نویسه باشد');
  if(obj.location.length>160)throw new Error('مکان برنامه نباید بیشتر از ۱۶۰ نویسه باشد');
  if(pos){var old=rows[pos-2];obj.createdAt=old.createdAt||obj.createdAt;sheet.getRange(pos,1,1,HEADERS['برنامه'].length).setValues([rowToArray('برنامه',obj)]);}else sheet.appendRow(rowToArray('برنامه',obj));
  return {ok:true,item:obj};
}
function deleteSchedule(p){requireCoachPermission(p.token,'schedule');var pos=findRowById('برنامه',String(p.id||''));if(!pos)throw new Error('برنامه پیدا نشد');getSheet('برنامه').deleteRow(pos);return {ok:true,deleted:true};}
function setup() {
  var ss = getSS();
  Object.keys(HEADERS).forEach(function(name) {
    var sh = ensureSheet(ss, name, HEADERS[name]);
    migrateSheetHeaders(sh, name);
  });

  var settings = getSheet('تنظیمات');
  if (!findRow(settings, 'key', 'gamePrize')) {
    settings.appendRow(['gamePrize', CFG.DEFAULT_GAME_PRIZE]);
  }
  if (!findRow(settings, 'key', 'campConsentUrl')) settings.appendRow(['campConsentUrl', '']);

  var coaches = getSheet('مربیان');
  migrateSheetHeaders(coaches, 'مربیان');
  ensureMasterCoach();
  normalizeCoachRecords();
  var generatedOfficialCodes = ensureOfficialRoles();
  generatedOfficialCodes = generatedOfficialCodes.concat(rotateUnsafeDefaultOfficialCodes_());

  // Keep empty operational lists empty; do not seed public-facing demo camps.
  getSheet('اردوها');

  ensureLifetimeGameRecords();
  ensureSecret();

  return {
    ok: true,
    message: 'راه‌اندازی اولیه انجام شد',
    generatedOfficialCodes: generatedOfficialCodes
  };
}


/* -------------------------------------------------------------------------- */
/* Firebase Cloud Messaging                                                   */
/* -------------------------------------------------------------------------- */

// FCM credentials belong in Apps Script > Project Settings > Script Properties.
// Required keys: FCM_PROJECT_ID, FCM_CLIENT_EMAIL, FCM_PRIVATE_KEY.
function registerFcmToken_(p) {
  var auth = requireToken(p.token, ['member']);
  var member = findMemberByPhone(auth.subject, true);
  if (!member || !truthy(member.active)) throw new Error('حساب عضو فعال نیست');
  var deviceToken = String(p.fcmToken || '').trim();
  if (deviceToken.length < 50 || deviceToken.length > 4096 || /\\s/.test(deviceToken)) {
    throw new Error('شناسه اعلان دستگاه معتبر نیست');
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = getSheet('دستگاه‌های اعلان');
    var rows = getSheetObjects('دستگاه‌های اعلان');
    var now = nowIso();
    var found = rows.filter(function(row) { return String(row.token || '') === deviceToken; })[0];
    var record = {
      token: deviceToken,
      memberId: String(member.id || ''),
      phone: normalizeIranMobile_(auth.subject),
      active: true,
      createdAt: String(found && found.createdAt || now),
      updatedAt: now
    };
    if (found) {
      var rowNumber = findRow(sheet, 'token', deviceToken);
      sheet.getRange(rowNumber, 1, 1, HEADERS['دستگاه‌های اعلان'].length)
        .setValues([rowToArray('دستگاه‌های اعلان', record)]);
    } else {
      sheet.appendRow(rowToArray('دستگاه‌های اعلان', record));
    }
    return { ok: true, registered: true };
  } finally {
    lock.releaseLock();
  }
}

function unregisterFcmToken_(p) {
  var auth = requireToken(p.token, ['member']);
  var member = findMemberByPhone(auth.subject, true);
  if (!member) throw new Error('حساب عضو پیدا نشد');
  var deviceToken = String(p.fcmToken || '').trim();
  if (!deviceToken) throw new Error('شناسه اعلان دستگاه مشخص نیست');
  var sheet = getSheet('دستگاه‌های اعلان');
  var rowNumber = findRow(sheet, 'token', deviceToken);
  if (!rowNumber) return { ok: true, unregistered: true };
  var values = sheet.getRange(rowNumber, 1, 1, HEADERS['دستگاه‌های اعلان'].length).getValues()[0];
  var headers = HEADERS['دستگاه‌های اعلان'];
  if (String(values[headers.indexOf('memberId')]) !== String(member.id)) {
    throw new Error('این دستگاه متعلق به حساب شما نیست');
  }
  values[headers.indexOf('active')] = false;
  values[headers.indexOf('updatedAt')] = nowIso();
  sheet.getRange(rowNumber, 1, 1, headers.length).setValues([values]);
  return { ok: true, unregistered: true };
}

function fcmConfig_() {
  var props = PropertiesService.getScriptProperties();
  var config = {
    projectId: String(props.getProperty('FCM_PROJECT_ID') || 'halqeyar').trim(),
    clientEmail: String(props.getProperty('FCM_CLIENT_EMAIL') || '').trim(),
    privateKey: String(props.getProperty('FCM_PRIVATE_KEY') || '').replace(/\\n/g, '\n').trim()
  };
  if (!config.projectId || !config.clientEmail || !config.privateKey) {
    throw new Error('تنظیمات امن Firebase کامل نیست؛ کلیدهای FCM_CLIENT_EMAIL و FCM_PRIVATE_KEY را در Script Properties وارد کن');
  }
  return config;
}

function fcmAccessToken_() {
  var cache = CacheService.getScriptCache();
  var cached = cache.get('FCM_ACCESS_TOKEN_V1');
  if (cached) return cached;

  var config = fcmConfig_();
  var now = Math.floor(Date.now() / 1000);
  var header = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  var claims = b64(JSON.stringify({
    iss: config.clientEmail,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600
  }));
  var unsigned = header + '.' + claims;
  var signature = b64Bytes(Utilities.computeRsaSha256Signature(unsigned, config.privateKey));
  var assertion = unsigned + '.' + signature;
  var response = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', {
    method: 'post',
    contentType: 'application/x-www-form-urlencoded',
    payload: {
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: assertion
    },
    muteHttpExceptions: true
  });
  var status = response.getResponseCode();
  var data = {};
  try { data = JSON.parse(response.getContentText() || '{}'); } catch (_) {}
  if (status < 200 || status >= 300 || !data.access_token) {
    console.error('[FCM] OAuth token request failed: HTTP ' + status);
    throw new Error('دریافت مجوز امن Firebase ناموفق بود؛ تنظیمات حساب سرویس را بررسی کن');
  }
  cache.put('FCM_ACCESS_TOKEN_V1', String(data.access_token), Math.max(60, Math.min(3500, Number(data.expires_in || 3600) - 60)));
  return String(data.access_token);
}

function sendPushNotification_(p) {
  masterNetworkAuth_(p.token);
  var title = String(p.title || '').trim();
  var body = String(p.body || '').trim();
  var mosqueId = String(p.mosqueId || '').trim();
  if (!title || title.length > 100) throw new Error('عنوان اعلان را وارد کن (حداکثر ۱۰۰ نویسه)');
  if (!body || body.length > 1000) throw new Error('متن اعلان را وارد کن (حداکثر ۱۰۰۰ نویسه)');

  var approvedMembers = null;
  if (mosqueId) {
    var targetMosque = getSheetObjects('مساجد').filter(function(m) {
      return String(m.id) === mosqueId && String(m.status) === 'فعال';
    })[0];
    if (!targetMosque) throw new Error('مسجد انتخاب‌شده فعال نیست یا پیدا نشد');
    approvedMembers = {};
    getSheetObjects('عضویت‌های مسجد').forEach(function(membership) {
      if (String(membership.mosqueId) === mosqueId &&
          String(membership.status) === 'تأیید شد' &&
          String(membership.memberId || '')) {
        approvedMembers[String(membership.memberId)] = true;
      }
    });
    getSheetObjects('ثبت‌نام حلقه').forEach(function(registration) {
      if (String(registration.mosqueId) === mosqueId &&
          String(registration.status) === 'تایید شد' &&
          String(registration.memberId || '')) {
        approvedMembers[String(registration.memberId)] = true;
      }
    });
  }

  // Do not send pushes to accounts that have been disabled or are still pending approval.
  var activeMemberIds = {};
  getSheetObjects('اعضا').forEach(function(member) {
    var approval = String(member.approvalStatus || '').toLowerCase();
    if (String(member.id || '') && truthy(member.active) && approval !== 'pending' && approval !== 'rejected') {
      activeMemberIds[String(member.id)] = true;
    }
  });

  // Paginate over physical sheet rows so deactivating invalid tokens never shifts
  // the next page and causes a device to be skipped.
  var allRows = getSheetObjects('دستگاه‌های اعلان');
  var offset = Math.max(0, Math.floor(Number(p.offset) || 0));
  offset = Math.min(offset, allRows.length);
  var nextOffset = Math.min(allRows.length, offset + 100);
  var batch = allRows.slice(offset, nextOffset).filter(function(row) {
    var memberId = String(row.memberId || '');
    if (!truthy(row.active) || String(row.token || '').length < 50 || !activeMemberIds[memberId]) return false;
    return !approvedMembers || !!approvedMembers[memberId];
  });

  var sent = 0, failed = 0, invalidated = 0;
  if (batch.length) {
    var config = fcmConfig_();
    var accessToken = fcmAccessToken_();
    var endpoint = 'https://fcm.googleapis.com/v1/projects/' +
      encodeURIComponent(config.projectId) + '/messages:send';
    var sheet = getSheet('دستگاه‌های اعلان');
    var headers = HEADERS['دستگاه‌های اعلان'];

    for (var offsetInBatch = 0; offsetInBatch < batch.length; offsetInBatch += 25) {
      var group = batch.slice(offsetInBatch, offsetInBatch + 25);
      var requests = group.map(function(row) {
        return {
          url: endpoint,
          method: 'post',
          contentType: 'application/json',
          headers: { Authorization: 'Bearer ' + accessToken },
          payload: JSON.stringify({
            message: {
              token: String(row.token),
              data: { title: title, body: body, source: 'halqehyar' },
              android: { priority: 'HIGH' }
            }
          }),
          muteHttpExceptions: true
        };
      });
      var finalResponses = new Array(group.length);
      var pendingIndexes = group.map(function(_, index) { return index; });
      for (var attempt = 0; attempt < 3 && pendingIndexes.length; attempt++) {
        var attemptRequests = pendingIndexes.map(function(index) { return requests[index]; });
        var attemptResponses = UrlFetchApp.fetchAll(attemptRequests);
        var retryIndexes = [];
        for (var responseIndex = 0; responseIndex < attemptResponses.length; responseIndex++) {
          var originalIndex = pendingIndexes[responseIndex];
          var attemptResponse = attemptResponses[responseIndex];
          var attemptStatus = attemptResponse.getResponseCode();
          if ((attemptStatus === 429 || (attemptStatus >= 500 && attemptStatus < 600)) && attempt < 2) {
            retryIndexes.push(originalIndex);
          } else {
            finalResponses[originalIndex] = attemptResponse;
          }
        }
        pendingIndexes = retryIndexes;
        if (pendingIndexes.length && attempt < 2) Utilities.sleep(400 * (attempt + 1));
      }

      for (var i = 0; i < finalResponses.length; i++) {
        var response = finalResponses[i];
        if (!response) { failed++; continue; }
        var status = response.getResponseCode();
        if (status >= 200 && status < 300) { sent++; continue; }
        failed++;
        var errorText = response.getContentText() || '';
        if (/UNREGISTERED|registration-token-not-registered/i.test(errorText)) {
          var rowNumber = findRow(sheet, 'token', String(group[i].token));
          if (rowNumber) {
            var values = sheet.getRange(rowNumber, 1, 1, headers.length).getValues()[0];
            values[headers.indexOf('active')] = false;
            values[headers.indexOf('updatedAt')] = nowIso();
            sheet.getRange(rowNumber, 1, 1, headers.length).setValues([values]);
            invalidated++;
          }
        } else {
          console.warn('[FCM] Delivery failed with HTTP ' + status + ' for one device; token omitted.');
        }
      }
    }
  }

  return {
    ok: true,
    target: mosqueId ? 'mosque' : 'all',
    mosqueId: mosqueId,
    scanned: nextOffset - offset,
    nextOffset: nextOffset,
    done: nextOffset >= allRows.length,
    attempted: batch.length,
    sent: sent,
    failed: failed,
    invalidated: invalidated,
    remaining: Math.max(0, allRows.length - nextOffset)
  };
}

function isPostOnlyAuthenticatedReadAction_(action) {
  return [
    'listSystemErrors', 'listFeedback', 'listActivityReportsManage',
    'listCoaches', 'listOfficialsManage', 'getRingRegistration',
    'getMyGameRole', 'getGameWallet', 'getPublicMemberProfile', 'getMyAchievements', 'getFollowSummary', 'getFollowList', 'listMembers', 'getAttendanceToday', 'getAttendanceForDate',
    'getAttendanceMemberHistory', 'listMonthlyAttendance', 'listWarnings', 'listRegistrations', 'listCampPaymentReceipts',
    'getDashboard', 'listWeeklySessions', 'listWeeklySessionsManage', 'listWeeklySessionReceipts',
    'listMyMosqueMemberships', 'listMosquesAdmin', 'listMosqueProposals', 'listMosqueMembershipRequests', 'listMosqueManagers', 'listMosqueMembers', 'getMosquePortal', 'listMosqueRings', 'getMyFeedbackTickets', 'listMyManagedMosques'
  ].indexOf(String(action || '')) >= 0;
}

function handleGet(p, allowPostOnlyAuthenticatedRead) {
  var action = String(p.action || 'ping');
  CURRENT_API_ACTION_ = action;
  if (!allowPostOnlyAuthenticatedRead && isPostOnlyAuthenticatedReadAction_(action)) {
    throw new Error('برای امنیت نشست، این عملیات فقط از طریق POST مجاز است');
  }

  if (action === 'ping') return { ok: true, service: '313', version: APP_VERSION, serverTime: nowIso() };
  if (action === 'listMosquesPublic') return listMosquesPublic_();
  if (action === 'listMosquesAdmin') return listMosquesAdmin_(p);
  if (action === 'listMyMosqueMemberships') return listMyMosqueMemberships_(p);
  if (action === 'listMosqueProposals') return listMosqueProposals_(p);
  if (action === 'listMosqueMembershipRequests') return listMosqueMembershipRequests_(p);
  if (action === 'listMosqueManagers') return listMosqueManagers_(p);
  if (action === 'getMosquePortal') return getMosquePortal_(p);
  if (action === 'listMosqueRings') return listMosqueRings_(p);
  if (action === 'listMyManagedMosques') return listMyManagedMosques_(p);
  if (action === 'listMosqueMembers') return listMosqueMembers_(p);
  if (action === 'getMosquePublic') return getMosquePublic_(p.id);

  if (action === 'coachStatus') {
    var masterConfig = getMasterCoachConfig();
    return { ok: true, service: '313', version: APP_VERSION, masterConfigured: !!(masterConfig.phone && masterConfig.code) };
  }

  if (action === 'listSystemErrors') {
    var diagnosticsAuth = requireToken(p.token, ['coach']);
    if (!diagnosticsAuth.isMaster) throw new Error('گزارش خطاها فقط برای مدیر اصلی سامانه قابل مشاهده است');
    return { ok: true, version: APP_VERSION, items: listSystemErrors_(p.limit) };
  }

  if (action === 'listFeedback') {
    requireCoachPermission(p.token, 'feedback');
    return { ok: true, items: listFeedbackRecords() };
  }

  if (action === 'listEvents' || action === 'listActivities') {
    return { ok: true, items: listEventsPublic() };
  }

  if (action === 'listActivityReports') {
    return { ok: true, items: listActivityReportsPublic() };
  }

  if (action === 'listActivityReportsManage') {
    requireCoachPermission(p.token, 'events');
    return { ok: true, items: listActivityReportsManage() };
  }

  if (action === 'listSchedule') { return listSchedulePublic(); }
  if (action === 'listWeeklySessions') { requireToken(p.token, ['member']); return listWeeklySessionsPublic_(); }
  if (action === 'listWeeklySessionsManage') { requireCoachPermission(p.token, 'registrations'); return listWeeklySessionsPublic_(true); }
  if (action === 'listWeeklySessionReceipts') { requireCoachPermission(p.token, 'registrations'); return {ok:true, items:listWeeklySessionReceipts_()}; }

  if (action === 'listCoaches') {
    var coachAuthGet = requireToken(p.token, ['coach']);
    if (!coachAuthGet.isMaster) throw new Error('فقط مربی ارشد به فهرست مربیان دسترسی دارد');
    return { ok: true, items: listCoachRecords() };
  }

  if (action === 'listOfficialsManage') {
    requireCoachPermission(p.token, 'officials');
    return { ok:true, items:listOfficialRecords() };
  }

  if (action === 'getRingRegistration') return getRingRegistration(p);

  if (action === 'getCampConsentUrl') return {ok:true,url:getSetting('campConsentUrl')};
  if (action === 'getGameWallet') return getGameWallet_(p);
  if (action === 'getPublicMemberProfile') return getPublicMemberProfile_(p);
  if (action === 'getMyAchievements') return getMyAchievements_(p);
  if (action === 'getFollowSummary') return getFollowSummary_(p);
  if (action === 'getFollowList') return getFollowList_(p);


  if (action === 'getMyGameRole') return getMyGameRole_(p);

  if (action === 'listCamps') {
    return { ok: true, items: listCamps() };
  }

  if (action === 'listOfficials') {
    return {
      ok: true,
      items: getSheetObjects('مسئولین')
        .filter(function(r){ return truthy(r.active); })
        .map(function(r){
          return { name: r.name, role: r.role, type: 'official' };
        })
    };
  }

  // Credential verification is POST-only so access codes never appear in URL query strings.

  if (action === 'verifyCoachCode') {
    throw new Error('برای ورود مربیان، شماره همراه و کد ورود هر دو لازم است');
  }

  if (action === 'listMembers') {
    var auth = requireToken(p.token, ['attendance']);
    return { ok: true, items: listActiveMembers(), role: auth.role };
  }

  if (action === 'getAttendanceToday') {
    requireToken(p.token, ['attendance']);
    var date = currentDate();
    return {
      ok: true,
      date: date,
      locked: hasAttendanceDate(date),
      items: attendanceForDate(date)
    };
  }

  if (action === 'getAttendanceArchiveDates') {
    requireCoachPermission(p.token, 'reports');
    var dates = {};
    getSheetObjects('حضورغیاب').forEach(function(row){
      var key = attendanceDateKey_(row.date);
      if (key && key <= currentDate()) dates[key] = true;
    });
    return { ok:true, dates:Object.keys(dates).sort() };
  }

  if (action === 'getAttendanceForDate') {
    requireCoachPermission(p.token, 'reports');
    var requestedDate = String(p.date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) throw new Error('تاریخ انتخاب‌شده معتبر نیست');
    if (requestedDate > currentDate()) throw new Error('گزارش آینده قابل مشاهده نیست');
    return { ok:true, date:requestedDate, items:attendanceForDate(requestedDate) };
  }

  if (action === 'getAttendanceMemberHistory') {
    requireCoachPermission(p.token, 'reports');
    var searchQuery = normalizeAttendanceSearchText_(p.query);
    if (searchQuery.length < 2) throw new Error('برای جست‌وجو دست‌کم دو نویسه از نام عضو وارد کن');
    var asOfDate = currentDate();
    var attendanceRows = getSheetObjects('حضورغیاب');
    var firstRecordedDate = '';
    var byMemberAndDate = {};
    attendanceRows.forEach(function(row) {
      var date = attendanceDateKey_(row.date);
      if (!date || date > asOfDate) return;
      if (!firstRecordedDate || date < firstRecordedDate) firstRecordedDate = date;
      var memberId = String(row.memberId == null ? '' : row.memberId).trim();
      var memberName = String(row.memberName || '').trim();
      var identity = memberId ? 'id:' + memberId : 'name:' + normalizeAttendanceSearchText_(memberName);
      if (identity === 'name:') return;
      var prayer = String(row.prayer || 'maghrib');
      // Keep a separate history item for each prayer on the same date.
      byMemberAndDate[identity + '|' + date + '|' + prayer] = {
        identity: identity,
        memberId: memberId,
        memberName: memberName,
        date: date,
        prayer: prayer,
        status: String(row.status || '').trim()
      };
    });

    var grouped = {};
    Object.keys(byMemberAndDate).forEach(function(key) {
      var row = byMemberAndDate[key];
      var item = grouped[row.identity];
      if (!item) {
        item = grouped[row.identity] = {
          memberId: row.memberId,
          memberName: row.memberName || 'عضو بدون نام',
          latestNameDate: row.date,
          nameVariants: {},
          history: []
        };
      }
      var normalizedName = normalizeAttendanceSearchText_(row.memberName);
      if (normalizedName) item.nameVariants[normalizedName] = true;
      if (row.memberName && row.date >= item.latestNameDate) {
        item.memberName = row.memberName;
        item.latestNameDate = row.date;
      }
      item.history.push({date: row.date, prayer: row.prayer, status: row.status || 'ثبت‌نشده'});
    });

    var matches = [];
    Object.keys(grouped).forEach(function(key) {
      var item = grouped[key];
      var found = Object.keys(item.nameVariants).some(function(name) {
        return name.indexOf(searchQuery) >= 0;
      });
      if (!found) return;
      item.history.sort(function(a, b) { return a.date.localeCompare(b.date); });
      item.counts = {present: 0, excused: 0, absent: 0};
      item.history.forEach(function(entry) {
        if (entry.status === 'حاضر') item.counts.present++;
        else if (entry.status === 'موجه') item.counts.excused++;
        else if (entry.status === 'غیبت' || entry.status === 'غایب') item.counts.absent++;
      });
      item.firstDate = item.history.length ? item.history[0].date : '';
      item.lastDate = item.history.length ? item.history[item.history.length - 1].date : '';
      item.recordCount = item.history.length;
      delete item.nameVariants;
      delete item.latestNameDate;
      matches.push(item);
    });
    matches.sort(function(a, b) {
      return String(a.memberName || '').localeCompare(String(b.memberName || ''), 'fa');
    });
    return {
      ok: true,
      firstRecordedDate: firstRecordedDate,
      asOfDate: asOfDate,
      totalMatches: matches.length,
      truncated: matches.length > 30,
      items: matches.slice(0, 30)
    };
  }

  if (action === 'listMonthlyAttendance') {
    requireCoachPermission(p.token, 'reports');
    var month = String(p.month || currentMonth());
    if (month !== currentMonth()) throw new Error('مربی فقط به اطلاعات ماه جاری دسترسی دارد');
    return {
      ok: true,
      month: month,
      items: attendanceForMonth(month)
    };
  }

  if (action === 'listWarnings') {
    var warningAuth = requireToken(p.token, ['supervision', 'coach']);
    if (warningAuth.role === 'coach') requireCoachPermission(p.token, 'reports');
    var requestedMonth = String(p.month || currentMonth());
    if (requestedMonth !== currentMonth()) {
      throw new Error('فقط اطلاعات ماه جاری قابل مشاهده است');
    }
    return {
      ok: true,
      month: requestedMonth,
      items: warningsForMonth(requestedMonth),
      role: warningAuth.role
    };
  }

  if (action === 'listCampPaymentReceipts') {
    var paymentAuth = requireToken(p.token, ['coach', 'camp']);
    if (paymentAuth.role === 'coach') requireCoachPermission(p.token, 'registrations');
    return {ok:true, items:listCampPaymentReceipts_()};
  }

  if (action === 'listRegistrations') {
    if (!p.token) throw new Error('نشست معتبر نیست');
    var registrationAuth = requireToken(p.token, ['coach', 'member']);
    var registrations = getSheetObjects('ثبت‌نام‌ها');
    if (registrationAuth.role === 'coach') {
      requireCoachPermission(p.token, 'registrations');
      return { ok: true, items: registrations.sort(byNewest) };
    }
    return {
      ok: true,
      items: registrations
        .filter(function(r){ return normalizeMemberPhone(r.phone) === normalizeMemberPhone(registrationAuth.subject); })
        .sort(byNewest)
    };
  }

  if (action === 'getDashboard') { var dashAuth=requireToken(p.token,['coach']); var dash=dashboardData(dashAuth); dash.isMaster=!!dashAuth.isMaster; dash.permissions=dashAuth.isMaster?allCoachPermissions():dashAuth.permissions; return dash; }

  if (action === 'getGameData') return gameDataSnapshot_();
  if (action === 'getArcadeCatalog') return getArcadeCatalog_();
  if (action === 'getCampConsentUrl') return {ok:true,url:getSetting('campConsentUrl')};

  return { ok: false, error: 'عملیات شناخته نشد: ' + action };
}

/* -------------------------------------------------------------------------- */
/* POST Actions                                                               */
/* -------------------------------------------------------------------------- */

function handlePost(p) {
  var action = String(p.action || '');
  CURRENT_API_ACTION_ = action;
  if (isPostOnlyAuthenticatedReadAction_(action)) return handleGet(p, true);
  if (action === 'getArcadeCatalog') return getArcadeCatalog_();
  if (action === 'submitMosqueProposal') return submitMosqueProposal_(p);
  if (action === 'requestMosqueMembership') return requestMosqueMembership_(p);
  if (action === 'saveMosque') return saveMosque_(p);
  if (action === 'setMosqueProposalStatus') return setMosqueProposalStatus_(p);
  if (action === 'setMosqueMembershipStatus') return setMosqueMembershipStatus_(p);
  if (action === 'saveMosqueManager') return saveMosqueManager_(p);
  if (action === 'selectMosquePortal') return selectMosquePortal_(p);
  if (action === 'saveMosqueRing') return saveMosqueRing_(p);
  if (action === 'setMosqueRingStatus') return setMosqueRingStatus_(p);
  if (action === 'submitRingApplication') return submitRingApplication_(p);
  if (action === 'replyFeedbackTicket') return replyFeedbackTicket_(p);
  if (action === 'getMyFeedbackTickets') return getMyFeedbackTickets_(p);
  if (action === 'registerFcmToken') return registerFcmToken_(p);
  if (action === 'unregisterFcmToken') return unregisterFcmToken_(p);
  if (action === 'sendPushNotification') return sendPushNotification_(p);
  if (action === 'followMember') return setMemberFollow_(p, true);
  if (action === 'unfollowMember') return setMemberFollow_(p, false);

  if (action === 'memberAuth') { return withLoginThrottle_('member', p.phone, function(){ return memberAuth(p); }); }
  if (action === 'approveMember') return approvePendingMember_(p);
  if (action === 'rejectPendingMember') return rejectPendingMember_(p);
  if (action === 'listPendingMembers') {
    requireToken(p.token, ['attendance']);
    return {ok:true, items:listPendingMembers_()};
  }
  if (action === 'listRingRegistrations') {
    var ringMosqueId=String(p.mosqueId||'').trim();
    if(!ringMosqueId)throw new Error('مسجد مشخص نیست');
    requireMosqueManager_(p.token,ringMosqueId);
    var ringRows=ensureRingRegistrationMemberIdentity_().filter(function(r){return String(r.mosqueId||'')===ringMosqueId;}).sort(byNewest);
    return {ok:true,items:ringRows.map(function(r){return {
      id:String(r.id||''),memberId:String(r.memberId||''),firstName:String(r.firstName||''),lastName:String(r.lastName||''),phone:String(r.phone||''),
      nationalCode:String(r.nationalCode||''),birthDate:ringRegistrationDate(r.birthDate),fatherName:String(r.fatherName||''),fatherPhone:String(r.fatherPhone||''),
      address:String(r.address||''),school:String(r.school||''),grade:String(r.grade||''),guardianName:String(r.guardianName||''),emergencyPhone:String(r.emergencyPhone||''),
      status:String(r.status||'در انتظار تایید'),createdAt:String(r.createdAt||''),mosqueId:String(r.mosqueId||''),ringId:String(r.ringId||''),ringName:String(r.ringName||'')
    };})};
  }
  if (action === 'setRingRegistrationStatus') {
    var ringId=String(p.id||'').trim(),ringStatus=String(p.status||'').trim(),ringSheet=getSheet('ثبت‌نام حلقه');
    if(!ringId||['تایید شد','رد شد'].indexOf(ringStatus)<0)throw new Error('وضعیت درخواست معتبر نیست');
    var approvalLock=LockService.getScriptLock();approvalLock.waitLock(20000);
    try {
      var ringPos=findRow(ringSheet,'id',ringId);if(!ringPos)throw new Error('درخواست عضویت پیدا نشد');
      var ringWidth=HEADERS['ثبت‌نام حلقه'].length,ringValues=ringSheet.getRange(ringPos,1,1,ringWidth).getValues()[0],ringHeaders=HEADERS['ثبت‌نام حلقه'];
      var mosqueId=String(ringValues[ringHeaders.indexOf('mosqueId')]||'');
      if(!mosqueId)throw new Error('این درخواست قدیمی است و مسجد مشخصی ندارد؛ برای بررسی دستی به مدیر سامانه ارجاع بده.');
      var ringManagerAuth=requireMosqueManager_(p.token,mosqueId);
      var statusIndex=ringHeaders.indexOf('status'),updatedIndex=ringHeaders.indexOf('updatedAt');
      var currentRingStatus=String(ringValues[statusIndex]||'');
      if(currentRingStatus!=='در انتظار تایید')throw new Error('این درخواست قبلاً بررسی شده است و امکان تغییر دوبارهٔ وضعیت آن وجود ندارد.');
      var previousUpdated=ringValues[updatedIndex];
      ringValues[statusIndex]=ringStatus;ringValues[updatedIndex]=nowIso();
      ringSheet.getRange(ringPos,1,1,ringWidth).setValues([ringValues]);
      if(ringStatus==='تایید شد'){
        try {
          var membershipSheet=getSheet('عضویت‌های مسجد'),memberId=String(ringValues[ringHeaders.indexOf('memberId')]||'');
          if(!memberId)throw new Error('شناسه عضو در درخواست ثبت‌نام موجود نیست؛ عضویت همگام نشد.');
          var memberships=getSheetObjects('عضویت‌های مسجد');
          var existingMembership=memberships.filter(function(m){return String(m.memberId)===memberId&&String(m.mosqueId)===mosqueId;})[0];
          var membership={
            id:existingMembership?String(existingMembership.id):uid('MEM'),
            mosqueId:mosqueId,
            memberId:memberId,
            memberPhone:String(ringValues[ringHeaders.indexOf('phone')]||''),
            status:'تأیید شد',
            message:String(existingMembership&&existingMembership.message||''),
            createdAt:String(existingMembership&&existingMembership.createdAt||nowIso()),
            updatedAt:nowIso(),
            reviewedAt:nowIso(),
            reviewedBy:String(ringManagerAuth.subject||'master')
          };
          var membershipValues=rowToArray('عضویت‌های مسجد',membership);
          if(existingMembership){
            var membershipPos=findRow(membershipSheet,'id',membership.id);
            if(!membershipPos)throw new Error('رکورد عضویت قبلی پیدا نشد.');
            membershipSheet.getRange(membershipPos,1,1,membershipValues.length).setValues([membershipValues]);
          }else membershipSheet.appendRow(membershipValues);
        } catch(syncError) {
          ringValues[statusIndex]='در انتظار تایید';ringValues[updatedIndex]=previousUpdated;
          ringSheet.getRange(ringPos,1,1,ringWidth).setValues([ringValues]);
          throw syncError;
        }
      }
      return {ok:true,status:ringStatus};
    } finally {
      approvalLock.releaseLock();
    }
  }
  if (action === 'saveRingRegistration') return submitRingApplication_(p);
  if (action === 'registerMember') { throw new Error('برای ثبت‌نام و ورود از فرم شماره همراه و گذرواژه استفاده کن'); }
  if (action === 'loginCoach') { return withLoginThrottle_('coach', p.phone, function(){ return loginCoach(p); }); }
  if (action === 'addCoach') { return addCoach(p); }
  if (action === 'listCoaches') {
    var coachAuth = requireToken(p.token, ['coach']);
    if (!coachAuth.isMaster) throw new Error('فقط مربی ارشد به فهرست مربیان دسترسی دارد');
    return { ok:true, items:listCoachRecords() };
  }
  if (action === 'updateCoach') return updateCoach(p);
  if (action === 'setCoachStatus') return setCoachStatus(p);
   if (action === 'deleteCoach') return deleteCoach(p);
  if (action === 'updateCoachCode') return updateCoachCode(p);
  if (action === 'addOfficial') return addOfficial(p);
  if (action === 'updateOfficial') return updateOfficial(p);
  if (action === 'setOfficialStatus') return setOfficialStatus(p);
   if (action === 'deleteOfficial') return deleteOfficial(p);
  if (action === 'generateLoginCode' || action === 'verifyLoginCode') {
    throw new Error('ورود پیامکی فعال نیست؛ با شماره همراه و گذرواژه وارد شو');
  }

  if (action === 'updateMember') return updateMember(p);

  if (action === 'uploadProfileImage') return uploadProfileImage(p);

  if (action === 'updateOwnCoachCredentials') return updateOwnCoachCredentials(p);

  if (action === 'setFeedbackStatus') return setFeedbackStatus(p);

  if (action === 'saveCamp') return saveCamp(p);
  if (action === 'saveWeeklySession') return saveWeeklySession_(p);
  if (action === 'deleteWeeklySession') return deleteWeeklySession_(p);
  if (action === 'registerWeeklySession') return registerWeeklySession_(p);
  if (action === 'uploadWeeklySessionReceipt') return uploadWeeklySessionReceipt_(p);
  if (action === 'getWeeklySessionReceipt') return getWeeklySessionReceipt_(p);
  if (action === 'setWeeklySessionPaymentStatus') return setWeeklySessionPaymentStatus_(p);
  if (action === 'saveCampConsentUrl') return saveCampConsentUrl_(p);
  if (action === 'buyGameCosmetic') return buyGameCosmetic_(p);
  if (action === 'equipGameCosmetic') return equipGameCosmetic_(p);
  if (action === 'deleteCamp') return deleteCamp(p);
  if (action === 'uploadCampReceipt') return uploadCampReceipt(p);
  if (action === 'setCampPaymentStatus') return setCampPaymentStatus(p);

  if (action === 'registerCamp') {
    return registerCamp(p);
  }

  if (action === 'uploadEventImage') {
    requireCoachPermission(p.token, 'events');
    return uploadEventImage(p);
  }

  if (action === 'uploadActivityPhoto') {
    requireCoachPermission(p.token, 'events');
    return uploadActivityPhoto(p);
  }

  if (action === 'cleanupActivityPhotos') {
    requireCoachPermission(p.token, 'events');
    return { ok:true, trashed:cleanupUnusedActivityPhotos_(p.imageIds) };
  }

  if (action === 'cleanupEventImage') {
    requireCoachPermission(p.token, 'events');
    return { ok:true, trashed:cleanupUnusedEventPhoto_(p.imageId) };
  }

  if (action === 'saveActivityReport') {
    requireCoachPermission(p.token, 'events');
    return saveActivityReport(p);
  }

  if (action === 'deleteActivityReport') {
    requireCoachPermission(p.token, 'events');
    return deleteActivityReport(String(p.id || ''));
  }

  if (action === 'saveEvent') {
    requireCoachPermission(p.token, 'events');
    return saveEvent(p);
  }

  if (action === 'saveSchedule') return saveSchedule(p);
  if (action === 'deleteSchedule') return deleteSchedule(p);

  if (action === 'deleteEvent') {
    requireCoachPermission(p.token, 'events');
    return deleteEvent(String(p.id || ''));
  }

  if (action === 'getRegistrationPhoto') return getRegistrationPhoto(p);

  if (action === 'setRegistrationStatus') {
    requireCoachPermission(p.token, 'registrations');
    return setRegistrationStatus(p);
  }

  if (action === 'addMember') {
    requireToken(p.token, ['attendance']);
    return addMember(p);
  }

  if (action === 'deleteMember') {
    var memberDeleteAuth = requireToken(p.token, ['coach']);
    if (!memberDeleteAuth.isMaster) throw new Error('غیرفعال‌کردن حساب اعضا فقط با دسترسی مالک اصلی امکان‌پذیر است');
    return deleteMember(String(p.id || ''));
  }
  if (action === 'resetMemberHistory') return resetMemberHistory(p);

  if (action === 'saveAttendanceBatch') {
    requireToken(p.token, ['attendance']);
    return saveAttendanceBatch(p);
  }

  if (action === 'saveWarning') {
    requireToken(p.token, ['supervision']);
    return saveWarning(p);
  }

  if (action === 'saveGamePrize') {
    requireCoachPermission(p.token, 'game');
    return saveGamePrize(String(p.prize || '').trim());
  }

  if (action === 'getArcadeCoachStats') return getArcadeCoachStats_(p);
  if (action === 'saveArcadeCatalog') return saveArcadeCatalog_(p);
  if (action === 'startArcadeRun') return startArcadeRun_(p);
  if (action === 'submitArcadeRun') return submitArcadeRun_(p);
  if (action === 'startGameRun') return startGameRun_(p);
  if (action === 'submitGameScore') {
    return submitGameScore(p);
  }
  if (action === 'verifyOfficialCode') {
    var official = verifyOfficialCode(normalizeIranDigits(String(p.code || '').trim()).toUpperCase());
    if (!official) throw new Error('کد مسئولیت نامعتبر است');
    return { ok:true, official:officialPublic(official), token:issueToken(official.roleCode, official.code, false, official.roleCode === 'camp' ? {events:true} : {}) };
  }

  if (action === 'feedback') { return submitFeedback(p); }

  throw new Error('عملیات شناخته نشد: ' + action);
}

/* -------------------------------------------------------------------------- */
/* Auth                                                                       */
/* -------------------------------------------------------------------------- */

function officialDefaultCodePrefix_(code) {
  var target = normalizeIranDigits(String(code || '').trim()).toUpperCase();
  var defaults = {
    'ATT-GUIDE-CHANGE-ME': 'ATT-GUIDE',
    'ATT-ELEMENTARY-CHANGE-ME': 'ATT-ELEMENTARY',
    'SUP-CHANGE-ME': 'SUP',
    'CAMP-CHANGE-ME': 'CAMP'
  };
  return defaults[target] || '';
}

function generateOfficialAccessCode_(prefix) {
  return String(prefix || 'OFFICIAL') + '-' +
    Utilities.getUuid().replace(/-/g, '').slice(0, 16).toUpperCase();
}

function rotateUnsafeDefaultOfficialCodes_() {
  var sheet = getSheet('مسئولین');
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];
  var headers = values[0].map(String);
  var codeIndex = headers.indexOf('code');
  var nameIndex = headers.indexOf('name');
  if (codeIndex < 0) return [];
  var rotated = [];
  for (var i = 1; i < values.length; i++) {
    var oldCode = normalizeIranDigits(String(values[i][codeIndex] || '').trim()).toUpperCase();
    var prefix = officialDefaultCodePrefix_(oldCode);
    if (!prefix) continue;
    var newCode = generateOfficialAccessCode_(prefix);
    sheet.getRange(i + 1, codeIndex + 1).setValue(newCode);
    rotated.push({
      name: nameIndex >= 0 ? String(values[i][nameIndex] || '') : '',
      code: newCode
    });
  }
  return rotated;
}

function verifyOfficialCode(code) {
  var target = normalizeIranDigits(String(code || '').trim()).toUpperCase();
  if (!target || officialDefaultCodePrefix_(target)) return null;
  var rows = getSheetObjects('مسئولین');
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (truthy(r.active) && normalizeIranDigits(String(r.code || '').trim()).toUpperCase() === target) {
      var roleKey = normalizeRole(String(r.role || ''));
      return {
        code: String(r.code),
        name: String(r.name || ''),
        phone: String(r.phone || ''),
        role: String(r.role || ''),
        roleCode: roleKey
      };
    }
  }
  return null;
}

function verifyCoachCode(code) {
  var rows=getSheetObjects('مربیان');
  for(var i=0;i<rows.length;i++){
    var r=rows[i];
    // مربی ارشد باید از مسیر loginCoach و با شماره + کد احراز شود؛ کد تنها کافی نیست.
    if(String(r.role||'')==='master')continue;
    if(!truthy(r.active)||String(r.code||'').toUpperCase()!==String(code||'').toUpperCase())continue;
    return {code:String(r.code),name:String(r.name||''),phone:String(r.phone||''),role:String(r.role||'coach'),isMaster:false};
  }
  return null;
}
function loginCoach(p){
  var phone=normalizeIranMobile_(p.phone||'');
  var code=normalizeCoachCode_(p.code);
  if(!/^09\d{9}$/.test(phone)) throw new Error('شماره مربی نامعتبر است');
  if(!code) throw new Error('کد مربی را وارد کن');

  // مربی ارشد مستقیماً از تنظیمات اصلی احراز می‌شود؛
  // بنابراین ورود به وجود ردیف شیت مربیان وابسته نیست.
  var masterConfig = getMasterCoachConfig();
  var masterCode = normalizeCoachCode_(masterConfig.code);
  if(masterConfig.phone && masterCode && phone===masterConfig.phone && code===masterCode){
    ensureMasterCoach();
    return {
      ok:true,
      coach:{name:masterConfig.name,phone:masterConfig.phone,role:'master',isMaster:true,permissions:allCoachPermissions()},
      token:issueToken('coach',masterCode,true,allCoachPermissions())
    };
  }

  var coachSheet=getSheet('مربیان');
  migrateSheetHeaders(coachSheet,'مربیان');
  var rows=getSheetObjects('مربیان');
  var coach=rows.filter(function(r){
    var rowPhone=normalizeIranMobile_(r.phone||'');
    var rowCode=normalizeCoachCode_(r.code);
    return truthy(r.active)&&rowPhone===phone&&rowCode===code&&(String(r.role||'')!=='master'||(masterConfig.phone===phone&&masterCode===code));
  })[0];

  if(!coach){
    // مالک می‌تواند در پنل مربیان با گذرواژهٔ حساب عضو خود وارد شود.
    // شماره فقط شناسهٔ مجاز است؛ گذرواژه با هش ذخیره‌شده در برگهٔ اعضا بررسی می‌شود.
    // The existing Script Property is the allow-list; no private phone number is hard-coded in the public repository.
    var ownerPhone = masterConfig.phone;
    if(ownerPhone && phone === ownerPhone){
      var owner = findMemberByPhone(phone, true);
      var ownerPassword = String(p.code || '');
      var ownerSalt = String(owner && owner.passwordSalt || '');
      var ownerHash = String(owner && owner.passwordHash || '');
      if(owner && truthy(owner.active) && ownerSalt && ownerHash &&
         verifyMemberPassword_(ownerPassword, ownerSalt, ownerHash)){
        if (isLegacyMemberPasswordHash_(ownerHash)) setMemberPassword(owner.id, ownerPassword);
        var props = PropertiesService.getScriptProperties();
        var effectiveCode = (masterConfig.phone === phone && masterCode)
          ? masterConfig.code
          : ('owner-' + Utilities.getUuid() + '-' + Utilities.getUuid());
        var ownerName = String(owner.name || ((owner.firstName || '') + ' ' + (owner.lastName || '')).trim() || CFG.MASTER_COACH_NAME);
        props.setProperty('MASTER_COACH_PHONE', phone);
        props.setProperty('MASTER_COACH_CODE', effectiveCode);
        props.setProperty('MASTER_COACH_NAME', ownerName);
        ensureMasterCoach();
        return {
          ok:true,
          coach:{name:ownerName,phone:phone,role:'master',isMaster:true,permissions:allCoachPermissions()},
          token:issueToken('coach', effectiveCode, true, allCoachPermissions())
        };
      }
      throw new Error('شماره مالک یا گذرواژه حساب مالک نادرست است');
    }
    throw new Error('شماره یا کد مربی نادرست است');
  }
  var isMaster=String(coach.role||'')==='master';
  return {
    ok:true,
    coach:{name:coach.name,phone:phone,role:coach.role,isMaster:isMaster,permissions:coachPermissions(coach)},
    token:issueToken('coach',coach.code,isMaster,coachPermissions(coach))
  };
}
function ensureMasterCoach(){
  var config=getMasterCoachConfig();
  if(!config.phone||!config.code)return;
  var rows=getSheetObjects('مربیان');
  var found=rows.some(function(r){return normalizeIranMobile_(r.phone||'')===config.phone&&normalizeCoachCode_(r.code)===normalizeCoachCode_(config.code)&&String(r.role||'')==='master';});
  if(!found)getSheet('مربیان').appendRow([config.code,config.name,config.phone,true,'master',JSON.stringify(allCoachPermissions()),nowIso(),nowIso()]);
}
function normalizeMemberPhone(value) {
  return normalizeIranMobile_(value);
}

function normalizeIranDigits(value){
  return String(value||'')
    .replace(/[۰-۹]/g,function(c){return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c));})
    .replace(/[٠-٩]/g,function(c){return String('٠١٢٣٤٥٦٧٨٩'.indexOf(c));});
}

// شماره‌های ایران را مستقل از ارقام فارسی/عربی، فاصله، خط تیره یا پیش‌شماره بین‌المللی یکسان می‌کند.
function normalizeCoachCode_(value) { return normalizeIranDigits(String(value || '').trim()); }

function normalizeIranMobile_(value){
  var phone=normalizeIranDigits(String(value||'')).replace(/[^0-9]/g,'');
  if(/^00989\d{9}$/.test(phone)) return '0'+phone.slice(4);
  if(/^989\d{9}$/.test(phone)) return '0'+phone.slice(2);
  if(/^9\d{9}$/.test(phone)) return '0'+phone;
  return phone;
}
function updateOwnCoachCredentials(p) {
  var auth = requireToken(p.token, ['coach']);
  var newPhoneInput = normalizeIranMobile_(p.newPhone || '');
  var newCodeInput = normalizeCoachCode_(p.newCode);
  if (!newPhoneInput && !newCodeInput) throw new Error('شماره یا کد جدید را وارد کن');
  if (newPhoneInput && !/^09\d{9}$/.test(newPhoneInput)) throw new Error('شماره همراه نامعتبر است');
  if (newCodeInput && newCodeInput.length < 8) throw new Error('کد ورود جدید باید دست‌کم ۸ نویسه داشته باشد');
  if (newCodeInput.length > 64) throw new Error('کد ورود بیش از حد طولانی است');

  var sheet = getSheet('مربیان');
  var values = sheet.getDataRange().getValues();
  var headers = values[0].map(String);
  var idx = {};
  headers.forEach(function(h, i) { idx[h] = i; });
  var rows = getSheetObjects('مربیان');
  var oldCode = normalizeCoachCode_(auth.subject);
  var current;
  var rowNumber = 0;
  var isMaster = !!auth.isMaster;

  if (isMaster) {
    current = getMasterCoachConfig();
    if (!current.phone || !current.code || normalizeCoachCode_(current.code) !== oldCode) {
      throw new Error('اطلاعات مربی ارشد تغییر کرده؛ دوباره وارد شو');
    }
    for (var mi = 1; mi < values.length; mi++) {
      if (String(values[mi][idx.role] || '') === 'master' && normalizeCoachCode_(values[mi][idx.code]) === oldCode) {
        rowNumber = mi + 1;
        break;
      }
    }
  } else {
    current = rows.filter(function(r) {
      return normalizeCoachCode_(r.code) === oldCode && truthy(r.active) && String(r.role || '') !== 'master';
    })[0];
    if (!current) throw new Error('حساب مربی پیدا نشد یا غیرفعال است');
    rowNumber = findCoachRowByCode(oldCode);
  }

  var newPhone = newPhoneInput || normalizeIranMobile_(current.phone || '');
  var newCode = newCodeInput || normalizeCoachCode_(current.code);
  var newName = String(current.name || (isMaster ? 'مربی ارشد' : '')).trim();
  if (!/^09\d{9}$/.test(newPhone)) throw new Error('شماره همراه فعلی معتبر نیست');

  rows.forEach(function(r) {
    if (String(r.role || '') === 'master' && isMaster) return;
    if (normalizeCoachCode_(r.code) === oldCode && !isMaster) return;
    if (normalizeIranMobile_(r.phone || '') === newPhone) {
      throw new Error('این شماره همراه قبلاً برای مربی دیگری ثبت شده است');
    }
    if (normalizeCoachCode_(r.code) === newCode) {
      throw new Error('این کد ورود قبلاً استفاده شده است');
    }
  });

  var permissions = isMaster ? allCoachPermissions() : coachPermissions(current);

  if (isMaster) {
    var props = PropertiesService.getScriptProperties();
    props.setProperty('MASTER_COACH_PHONE', newPhone);
    props.setProperty('MASTER_COACH_CODE', newCode);
    if (newName) props.setProperty('MASTER_COACH_NAME', newName);

    if (rowNumber) {
      var masterRow = sheet.getRange(rowNumber, 1, 1, headers.length).getValues()[0];
      masterRow[idx.code] = newCode;
      masterRow[idx.name] = newName;
      masterRow[idx.phone] = newPhone;
      masterRow[idx.active] = true;
      masterRow[idx.role] = 'master';
      masterRow[idx.permissions] = JSON.stringify(allCoachPermissions());
      if (idx.updatedAt !== undefined) masterRow[idx.updatedAt] = nowIso();
      sheet.getRange(rowNumber, 1, 1, headers.length).setValues([masterRow]);
    } else {
      sheet.appendRow(rowToArray('مربیان', {
        code:newCode, name:newName, phone:newPhone, active:true, role:'master',
        permissions:JSON.stringify(allCoachPermissions()), createdAt:nowIso(), updatedAt:nowIso()
      }));
    }
  } else {
    if (!rowNumber) throw new Error('رکورد مربی پیدا نشد');
    var coachRow = sheet.getRange(rowNumber, 1, 1, headers.length).getValues()[0];
    coachRow[idx.phone] = newPhone;
    coachRow[idx.code] = newCode;
    if (idx.updatedAt !== undefined) coachRow[idx.updatedAt] = nowIso();
    sheet.getRange(rowNumber, 1, 1, headers.length).setValues([coachRow]);
  }

  return {
    ok: true,
    coach: { name:newName, phone:newPhone, role:isMaster ? 'master' : String(current.role || 'admin'), isMaster:isMaster, permissions:permissions },
    token: issueToken('coach', newCode, isMaster, permissions)
  };
}

function addCoach(p){
  var auth=requireToken(p.token,['coach']); if(!auth.isMaster)throw new Error('فقط مربی ارشد می‌تواند مربی اضافه کند');
  var name=String(p.name||'').trim(),phone=normalizeIranMobile_(p.phone||''),code=normalizeCoachCode_(p.code);
  if(!name)throw new Error('نام مربی را وارد کن'); if(name.length>120)throw new Error('نام مربی نباید بیشتر از ۱۲۰ نویسه باشد'); if(!/^09\d{9}$/.test(phone))throw new Error('شماره مربی نامعتبر است'); if(code.length<8)throw new Error('رمز ورود مربی باید دست‌کم ۸ نویسه داشته باشد'); if(code.length>64)throw new Error('رمز ورود مربی بیش از حد طولانی است');
  var rows=getSheetObjects('مربیان');
  if(rows.some(function(r){return normalizeIranMobile_(r.phone||'')===phone;}))throw new Error('این شماره قبلاً ثبت شده');
  if(rows.some(function(r){return normalizeCoachCode_(r.code)===code;}))throw new Error('این کد قبلاً استفاده شده');
  getSheet('مربیان').appendRow([code,name,phone,true,'admin',JSON.stringify(normalizePermissions(p.permissions)),nowIso(),nowIso()]);
  return {ok:true,coach:{name:name,phone:phone,role:'coach',isMaster:false}};
}

function allCoachPermissions() {
  return { events:true, schedule:true, registrations:true, reports:true, game:true, coaches:true, officials:true, feedback:true };
}
function normalizePermissions(value) {
  var base = { events:false, schedule:false, registrations:false, reports:false, game:false, coaches:false, officials:false, feedback:false };
  if (typeof value === 'string') {
    try { value = JSON.parse(value || '{}'); } catch (e) { value = {}; }
  }
  value = value || {};
  Object.keys(base).forEach(function(k){ base[k] = value[k] === true || String(value[k]).toLowerCase() === 'true'; });
  return base;
}
function coachPermissions(row) {
  if (String(row.role || '') === 'master') return allCoachPermissions();
  return normalizePermissions(row.permissions);
}
function listCoachRecords() {
  normalizeCoachRecords();
  var config = getMasterCoachConfig();
  var records = getSheetObjects('مربیان').filter(function(r) {
    return String(r.role || '') !== 'master';
  }).map(function(r) {
    return {
      name:String(r.name||''), phone:String(r.phone||''), code:String(r.code||''),
      role:String(r.role||'admin'), active:truthy(r.active),
      permissions:coachPermissions(r), createdAt:r.createdAt||'', updatedAt:r.updatedAt||''
    };
  });
  if (config.phone && config.code) {
    records.unshift({
      name:config.name,
      phone:config.phone,
      code:config.code,
      role:'master',
      active:true,
      permissions:allCoachPermissions(),
      createdAt:'',
      updatedAt:''
    });
  }
  return records;
}
function normalizeCoachRecords() {
  var sheet=getSheet('مربیان'), rows=sheet.getDataRange().getValues();
  if(rows.length<2)return;
  var headers=rows[0].map(String), idx={};
  headers.forEach(function(h,i){idx[h]=i;});
  var seenPhone={}, seenCode={}, masterKept=false, changed=false;
  for(var i=1;i<rows.length;i++){
    var phone=String(rows[i][idx.phone]||'').replace(/\s+/g,'');
    var code=normalizeCoachCode_(rows[i][idx.code]);
    var isMaster=String(rows[i][idx.role]||'')==='master';
    var duplicate=(phone && seenPhone[phone]) || (code && seenCode[code]);
    if(isMaster && masterKept) duplicate=true;
    if(duplicate && truthy(rows[i][idx.active])) { rows[i][idx.active]=false; changed=true; continue; }
    if(phone)seenPhone[phone]=true;
    if(code)seenCode[code]=true;
    if(isMaster)masterKept=true;
    if(idx.permissions!==undefined){
      if(!String(rows[i][idx.permissions]||'').trim() && String(rows[i][idx.role]||'')!=='master') rows[i][idx.permissions]=JSON.stringify({events:true,schedule:true,registrations:true,reports:true,game:true,coaches:false,officials:false,feedback:false});
      var normalized=JSON.stringify(coachPermissions(rowToObject('مربیان',rows[i])));
      if(String(rows[i][idx.permissions]||'')!==normalized){rows[i][idx.permissions]=normalized;changed=true;}
    }
  }
  if(changed) sheet.getRange(1,1,rows.length,headers.length).setValues(rows);
}
function findCoachRowByCode(code) {
  var target = normalizeCoachCode_(code);
  var sheet = getSheet('مربیان');
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return 0;
  var codeIndex = values[0].map(String).indexOf('code');
  if (codeIndex < 0) return 0;
  for (var i = 1; i < values.length; i++) {
    if (normalizeCoachCode_(values[i][codeIndex]) === target) return i + 1;
  }
  return 0;
}
function syncMosqueManagerCoachIdentity_(oldCode,newCode,coachName){
  var oldNormalized=normalizeCoachCode_(oldCode),newNormalized=normalizeCoachCode_(newCode);
  if(!oldNormalized)return;
  var sheet=getSheet('مسئولان مسجد'),rows=getSheetObjects('مسئولان مسجد'),headers=HEADERS['مسئولان مسجد'];
  rows.filter(function(item){return normalizeCoachCode_(item.coachCode)===oldNormalized;}).forEach(function(item){
    var pos=findRow(sheet,'id',String(item.id||''));if(!pos)return;
    var values=sheet.getRange(pos,1,1,headers.length).getValues()[0];
    values[headers.indexOf('coachCode')]=newNormalized;
    values[headers.indexOf('coachName')]=String(coachName||item.coachName||'');
    values[headers.indexOf('updatedAt')]=nowIso();
    sheet.getRange(pos,1,1,headers.length).setValues([values]);
  });
}

function deactivateMosqueManagerAssignments_(coachCode){
  var target=normalizeCoachCode_(coachCode);if(!target)return;
  var sheet=getSheet('مسئولان مسجد'),rows=getSheetObjects('مسئولان مسجد'),headers=HEADERS['مسئولان مسجد'];
  rows.filter(function(item){return normalizeCoachCode_(item.coachCode)===target&&truthy(item.active);}).forEach(function(item){
    var pos=findRow(sheet,'id',String(item.id||''));if(!pos)return;
    var values=sheet.getRange(pos,1,1,headers.length).getValues()[0];
    values[headers.indexOf('active')]=false;
    values[headers.indexOf('updatedAt')]=nowIso();
    sheet.getRange(pos,1,1,headers.length).setValues([values]);
  });
}

function updateCoach(p) {
  var auth=requireToken(p.token,['coach']); if(!auth.isMaster)throw new Error('فقط مربی ارشد می‌تواند مربیان را ویرایش کند');
  var oldCode=normalizeCoachCode_(p.oldCode); var pos=findCoachRowByCode(oldCode); if(!pos)throw new Error('مربی پیدا نشد');
  var sheet=getSheet('مربیان'), rows=sheet.getDataRange().getValues(), headers=rows[0].map(String), row=rows[pos-1], idx={};
  headers.forEach(function(h,i){idx[h]=i;});
  if(String(row[idx.role]||'')==='master')throw new Error('مربی ارشد قابل ویرایش از این بخش نیست');
  var name=String(p.name||'').trim(), phone=normalizeIranMobile_(p.phone||''), code=normalizeCoachCode_(p.code);
  if(!name)throw new Error('نام مربی را وارد کن'); if(!/^09\d{9}$/.test(phone))throw new Error('شماره مربی نامعتبر است'); if(code.length<8)throw new Error('رمز ورود مربی باید دست‌کم ۸ نویسه داشته باشد');
  for(var i=1;i<rows.length;i++){if(i===pos-1)continue;var rr=rows[i];if(normalizeIranMobile_(rr[idx.phone]||'')===phone)throw new Error('این شماره قبلاً ثبت شده');if(normalizeCoachCode_(rr[idx.code])===code)throw new Error('این کد قبلاً استفاده شده');}
  row[idx.name]=name; row[idx.phone]=phone; row[idx.code]=code; row[idx.permissions]=JSON.stringify(normalizePermissions(p.permissions)); row[idx.updatedAt]=nowIso();
  sheet.getRange(pos,1,1,headers.length).setValues([row]);
  if(oldCode!==code)syncMosqueManagerCoachIdentity_(oldCode,code,name);
  else syncMosqueManagerCoachIdentity_(oldCode,oldCode,name);
  return {ok:true,item:{name:name,phone:phone,code:code,role:'admin',active:truthy(row[idx.active]),permissions:normalizePermissions(p.permissions)}};
}
function setCoachStatus(p) {
  var auth=requireToken(p.token,['coach']); if(!auth.isMaster)throw new Error('فقط مربی ارشد می‌تواند وضعیت مربیان را تغییر دهد');
  var pos=findCoachRowByCode(normalizeCoachCode_(p.code)); if(!pos)throw new Error('مربی پیدا نشد');
  var sheet=getSheet('مربیان'), headers=sheet.getDataRange().getValues()[0].map(String), idx={}; headers.forEach(function(h,i){idx[h]=i;});
  var row=sheet.getRange(pos,1,1,headers.length).getValues()[0]; if(String(row[idx.role]||'')==='master')throw new Error('مربی ارشد قابل اخراج نیست');
  row[idx.active]=p.active===true || String(p.active).toLowerCase()==='true'; row[idx.updatedAt]=nowIso(); sheet.getRange(pos,1,1,headers.length).setValues([row]);
  return {ok:true,active:truthy(row[idx.active])};
}
function deleteCoach(p){
  var auth=requireToken(p.token,['coach']);
  if(!auth.isMaster)throw new Error('فقط مالک می‌تواند مربی را حذف کند');
  var target=normalizeCoachCode_(p.code);
  if(!target)throw new Error('مربی انتخاب نشده است');
  var pos=findCoachRowByCode(target);
  if(!pos)throw new Error('مربی پیدا نشد');
  var sheet=getSheet('مربیان');
  var headers=sheet.getDataRange().getValues()[0].map(String);
  var row=sheet.getRange(pos,1,1,headers.length).getValues()[0];
  if(String(row[headers.indexOf('role')]||'')==='master')throw new Error('حساب مالک قابل حذف نیست');
  sheet.deleteRow(pos);
  deactivateMosqueManagerAssignments_(target);
  return {ok:true,deleted:true};
}
function updateCoachCode(p) {
  var auth=requireToken(p.token,['coach']); if(!auth.isMaster)throw new Error('فقط مربی ارشد می‌تواند کد را تغییر دهد');
  var oldCode=normalizeCoachCode_(p.oldCode); var pos=findCoachRowByCode(oldCode); if(!pos)throw new Error('مربی پیدا نشد');
  var newCode=normalizeCoachCode_(p.code); if(newCode.length<8)throw new Error('رمز ورود جدید باید دست‌کم ۸ نویسه داشته باشد');
  var rows=getSheetObjects('مربیان'); if(rows.some(function(r){var existing=normalizeCoachCode_(r.code);return existing===newCode && existing!==oldCode;}))throw new Error('این کد قبلاً استفاده شده');
  var sheet=getSheet('مربیان'), headers=sheet.getDataRange().getValues()[0].map(String), ci=headers.indexOf('code'), ui=headers.indexOf('updatedAt'); var row=sheet.getRange(pos,1,1,headers.length).getValues()[0]; if(String(row[headers.indexOf('role')]||'')==='master')throw new Error('کد مربی ارشد قابل تغییر نیست'); row[ci]=newCode; row[ui]=nowIso(); sheet.getRange(pos,1,1,headers.length).setValues([row]);
  syncMosqueManagerCoachIdentity_(oldCode,newCode,String(row[headers.indexOf('name')]||''));
  return {ok:true,code:newCode};
}
function ensureOfficialRoles() {
  var sheet = getSheet('مسئولین');
  var rows = getSheetObjects('مسئولین');
  var roles = ['حضور و غیاب - راهنمایی', 'حضور و غیاب - دبستان', 'نظارت', 'مسئول اردو'];
  var generated = [];
  roles.forEach(function(role) {
    var exists = rows.some(function(r) {
      return truthy(r.active) && String(r.role || '') === role;
    });
    if (!exists) {
      var prefix = role === 'مسئول اردو' ? 'CAMP' :
        (role.indexOf('راهنمایی') >= 0 ? 'ATT-GUIDE' :
        (role.indexOf('دبستان') >= 0 ? 'ATT-ELEMENTARY' : 'SUP'));
      var code = generateOfficialAccessCode_(prefix);
      var name = 'مسئول ' + role;
      sheet.appendRow([code, name, role, true, nowIso()]);
      generated.push({ name: name, code: code });
      rows.push({ code: code, name: name, role: role, active: true });
    }
  });
  return generated;
}
function ensureOfficialPhoneColumn_(){
  var sheet=getSheet('مسئولین'),values=sheet.getDataRange().getValues();
  if(!values.length)return;
  var headers=values[0].map(String);
  if(headers.indexOf('phone')<0)sheet.getRange(1,headers.length+1).setValue('phone');
}
function listOfficialRecords() {
  ensureOfficialPhoneColumn_();
  return getSheetObjects('مسئولین').map(function(r){return {code:String(r.code||''),name:String(r.name||''),role:String(r.role||''),active:truthy(r.active),createdAt:r.createdAt||'',phone:String(r.phone||'')};});
}
function officialActiveLimit_(role) {
  return String(role||'').indexOf('نظارت')>=0 ? 5 : 1;
}
function assertOfficialActiveLimit_(rows, role, excludedCode) {
  var target=String(role||''),excluded=normalizeIranDigits(String(excludedCode||'').trim()).toUpperCase();
  var count=(rows||[]).filter(function(r){
    return truthy(r.active) && String(r.role||'')===target && normalizeIranDigits(String(r.code||'').trim()).toUpperCase()!==excluded;
  }).length;
  if(count>=officialActiveLimit_(target)) throw new Error('امکان افزودن مسئول دیگری برای این مسئولیت وجود ندارد');
}

function addOfficial(p) {
  requireCoachPermission(p.token, 'officials');
  ensureOfficialPhoneColumn_();
  var code=String(p.code||'').trim(),name=String(p.name||'').trim(),role=String(p.role||'').trim(),phone=normalizeMemberPhone(p.phone||'');
  if(!code||!name||!role)throw new Error('نام، کد و نوع مسئولیت الزامی است');
  if(name.length>120)throw new Error('نام مسئول نباید بیشتر از ۱۲۰ نویسه باشد');
  if(phone&&!/^09\d{9}$/.test(phone))throw new Error('شماره همراه مسئول باید ۱۱ رقم و با ۰۹ شروع شود');
  if(code.length<8)throw new Error('کد مسئولیت باید دست‌کم ۸ نویسه داشته باشد');
  if(code.length>64)throw new Error('کد مسئولیت بیش از حد طولانی است');
  if(['حضور و غیاب - راهنمایی','حضور و غیاب - دبستان','نظارت','مسئول اردو'].indexOf(role)<0)throw new Error('نوع مسئولیت نامعتبر است');
  var existingOfficials=getSheetObjects('مسئولین'); if(existingOfficials.some(function(r){return String(r.code||'').trim().toUpperCase()===code.toUpperCase();}))throw new Error('این کد قبلاً استفاده شده'); assertOfficialActiveLimit_(existingOfficials,role,'');
  getSheet('مسئولین').appendRow(rowToArray('مسئولین',{code:code,name:name,role:role,active:true,createdAt:nowIso(),phone:phone})); return {ok:true};
}
function updateOfficial(p) {
  requireCoachPermission(p.token, 'officials');
  ensureOfficialPhoneColumn_();
  var oldCode=String(p.oldCode||'').trim(), pos=findRow(getSheet('مسئولین'),'code',oldCode); if(!pos)throw new Error('مسئول پیدا نشد');
  var code=String(p.code||'').trim(),name=String(p.name||'').trim(),role=String(p.role||'').trim(),phone=normalizeMemberPhone(p.phone||'');
  if(!code||!name||!role)throw new Error('نام، کد و نوع مسئولیت الزامی است');
  if(name.length>120)throw new Error('نام مسئول نباید بیشتر از ۱۲۰ نویسه باشد');
  if(phone&&!/^09\d{9}$/.test(phone))throw new Error('شماره همراه مسئول باید ۱۱ رقم و با ۰۹ شروع شود');
  if(code.length<8)throw new Error('کد مسئولیت باید دست‌کم ۸ نویسه داشته باشد');
  if(code.length>64)throw new Error('کد مسئولیت بیش از حد طولانی است');
  if(['حضور و غیاب - راهنمایی','حضور و غیاب - دبستان','نظارت','مسئول اردو'].indexOf(role)<0)throw new Error('نوع مسئولیت نامعتبر است');
  var rows=getSheetObjects('مسئولین');
  if(rows.some(function(r){return String(r.code||'').trim().toUpperCase()===code.toUpperCase() && String(r.code||'').trim()!==oldCode;}))throw new Error('این کد قبلاً استفاده شده');
  var currentOfficial=rows.filter(function(r){return normalizeIranDigits(String(r.code||'').trim()).toUpperCase()===normalizeIranDigits(oldCode).toUpperCase();})[0];
  if(currentOfficial && truthy(currentOfficial.active)) assertOfficialActiveLimit_(rows,role,oldCode);
  var sheet=getSheet('مسئولین'), headers=sheet.getDataRange().getValues()[0].map(String), vals=sheet.getRange(pos,1,1,headers.length).getValues()[0];
  vals[headers.indexOf('code')]=code;vals[headers.indexOf('name')]=name;vals[headers.indexOf('role')]=role;vals[headers.indexOf('phone')]=phone;
  sheet.getRange(pos,1,1,headers.length).setValues([vals]); return {ok:true};
}
function setOfficialStatus(p) {
  requireCoachPermission(p.token, 'officials');
  var code=normalizeIranDigits(String(p.code||'').trim()).toUpperCase();
  var officialRows=getSheetObjects('مسئولین');
  var pos=0;
  for(var oi=0;oi<officialRows.length;oi++){
    if(normalizeIranDigits(String(officialRows[oi].code||'').trim()).toUpperCase()===code){pos=oi+2;break;}
  }
  if(!pos)throw new Error('مسئول پیدا نشد');
  var sheet=getSheet('مسئولین'), vals=sheet.getRange(pos,1,1,5).getValues()[0];
  var makeActive=p.active===true || String(p.active).toLowerCase()==='true';
  if(makeActive){
    var targetRole=String(vals[2]||'');
    var rows=getSheetObjects('مسئولین');
    assertOfficialActiveLimit_(rows,targetRole,code);
  }
  vals[3]=makeActive; sheet.getRange(pos,1,1,5).setValues([vals]); return {ok:true,active:truthy(vals[3])};
}
function deleteOfficial(p){
  requireCoachPermission(p.token,'officials');
  var target=normalizeIranDigits(String(p.code||'').trim()).toUpperCase();
  if(!target)throw new Error('مسئول انتخاب نشده است');
  var rows=getSheetObjects('مسئولین'),pos=0;
  for(var i=0;i<rows.length;i++){if(normalizeIranDigits(String(rows[i].code||'').trim()).toUpperCase()===target){pos=i+2;break;}}
  if(!pos)throw new Error('مسئول پیدا نشد');
  getSheet('مسئولین').deleteRow(pos);
  return {ok:true,deleted:true};
}
function requireCoachPermission(token, permission) {
  var auth = requireToken(token, ['coach', 'camp']);
  if (auth.isMaster) return auth;
  if (auth.role === 'camp' && permission !== 'events') throw new Error('مسئول اردو فقط به مدیریت اردوها دسترسی دارد');
  if (!auth.permissions || auth.permissions[permission] !== true) throw new Error('دسترسی این بخش برای شما فعال نیست');
  return auth;
}

function normalizeRole(role) {
  if (role.indexOf('اردو') >= 0) return 'camp';
  if (role.indexOf('حضور') >= 0) return 'attendance';
  if (role.indexOf('نظارت') >= 0) return 'supervision';
  throw new Error('نقش مسئول معتبر نیست');
}

function officialPublic(o) {
  return { code: o.code, name: o.name, role: o.role };
}

function withLoginThrottle_(kind,identifier,callback){
  var normalized=kind==='coach'?normalizeIranMobile_(identifier||''):normalizeIranDigits(String(identifier||'').trim()).replace(/\s+/g,'');
  var digest=b64Bytes(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,kind+':'+normalized)).replace(/[^A-Za-z0-9_-]/g,'').slice(0,32);
  var key='login_fail_'+kind+'_'+digest,cache=CacheService.getScriptCache(),lock=LockService.getScriptLock();
  lock.waitLock(5000);try{if(Number(cache.get(key)||0)>=5)throw new Error('تلاش‌های ورود بیش از حد مجاز است؛ ۱۵ دقیقه دیگر دوباره امتحان کن');}finally{lock.releaseLock();}
  try{var result=callback();cache.remove(key);return result;}
  catch(err){lock.waitLock(5000);try{cache.put(key,String(Number(cache.get(key)||0)+1),900);}finally{lock.releaseLock();}throw err;}
}

function issueToken(role, subject, isMaster, permissions) {
  ensureSecret();
  var payload = {
    r: role,
    s: subject,
    exp: Date.now() + (role === 'member' ? CFG.MEMBER_TOKEN_TTL_MS : CFG.TOKEN_TTL_MS),
    n: Utilities.getUuid(),
    m: !!isMaster,
    p: permissions || (role === 'coach' ? allCoachPermissions() : {})
  };
  if (role === 'member') {
    var sessionProps = PropertiesService.getScriptProperties(), sessionNow = Date.now(), savedSessions = sessionProps.getProperties();
    Object.keys(savedSessions).forEach(function(k) {
      if (k.indexOf('MEMBER_LAST_ACTIVE_') !== 0) return;
      if (sessionNow - Number(savedSessions[k] || 0) > 48 * 60 * 60 * 1000) sessionProps.deleteProperty(k);
    });
    sessionProps.setProperty('MEMBER_LAST_ACTIVE_' + payload.n, String(sessionNow));
  }
  var body = b64(JSON.stringify(payload));
  var sig = b64Bytes(Utilities.computeHmacSha256Signature(body, getSecret()));
  return body + '.' + sig;
}


function requireApprovedMosqueRingForAction_(payload){
 var protectedActions=['getGameWallet','buyGameCosmetic','equipGameCosmetic','startGameRun','submitGameScore','startArcadeRun','submitArcadeRun','listWeeklySessions','registerWeeklySession','uploadWeeklySessionReceipt','getWeeklySessionReceipt','registerCamp','uploadCampReceipt'];
 if(protectedActions.indexOf(String(CURRENT_API_ACTION_||''))<0)return;
 var member=findMemberByPhone(String(payload.s||''),true);if(!member)throw new Error('حساب عضو پیدا نشد');
 var selected=getSheetObjects('انتخاب مسجد').filter(function(r){return String(r.memberId)===String(member.id);})[0];
 if(!selected)throw new Error('برای استفاده از امکانات، ابتدا مسجد خود را از روی نقشه انتخاب کن.');
 var activeMosque=getSheetObjects('مساجد').some(function(m){return String(m.id)===String(selected.mosqueId)&&String(m.status)==='فعال';});
 if(!activeMosque)throw new Error('مسجد انتخاب‌شده در حال حاضر غیرفعال است؛ برای پیگیری با مدیر سامانه تماس بگیر.');
 var approved=getSheetObjects('ثبت‌نام حلقه').some(function(r){return String(r.memberId)===String(member.id)&&String(r.mosqueId)===String(selected.mosqueId)&&isApprovedRingRegistration_(r);});
 if(!approved)throw new Error('امکانات پنل پس از تأیید عضویت شما در یکی از حلقه‌های مسجد فعال می‌شوند.');
}

function requireToken(token, roles) {
  if (!token) throw new Error('نشست معتبر نیست');
  var parts = String(token).split('.');
  if (parts.length !== 2) throw new Error('نشست نامعتبر است');

  var expected = b64Bytes(Utilities.computeHmacSha256Signature(parts[0], getSecret()));
  if (expected !== parts[1]) throw new Error('نشست نامعتبر است');

  var payload;
  try { payload = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString()); }
  catch (e) { throw new Error('نشست نامعتبر است'); }

  if (payload.r !== 'member' && (!payload.exp || Date.now() > Number(payload.exp))) throw new Error('نشست منقضی شده');
  if(payload.r==='member'){
    var sid=String(payload.n||'');if(!/^[0-9a-f-]{20,50}$/i.test(sid))throw new Error('نشست قدیمی است؛ دوباره وارد شو');
    var props=PropertiesService.getScriptProperties(),key='MEMBER_LAST_ACTIVE_'+sid,now=Date.now(),last=Number(props.getProperty(key)||0);
    if(last&&now-last>48*60*60*1000){props.deleteProperty(key);throw new Error('نشست به دلیل ۴۸ ساعت عدم فعالیت منقضی شده؛ دوباره وارد شو');}
    props.setProperty(key,String(now));
  }
  if (roles.indexOf(payload.r) < 0) throw new Error('دسترسی کافی نیست');

  // Persistent member tokens must still respect the account's current active status.
  if (payload.r === 'member') {
    var currentMember = findMemberByPhone(String(payload.s || ''), true);
    if (currentMember && String(currentMember.approvalStatus || '').toLowerCase() === 'pending') {
      throw new Error('حساب ساخته شده و در انتظار تأیید حضوری مسئول حلقه است؛ پس از تأیید می‌توانی وارد شوی.');
    }
    if (!currentMember || !truthy(currentMember.active)) {
      throw new Error('حساب این شماره همراه غیرفعال است؛ با مربی حلقه تماس بگیر');
    }
    requireApprovedMosqueRingForAction_(payload);
  }

  // لغو فوری دسترسی مسئولان و مربیان غیرفعال‌شده یا تغییرکرده.
  if (payload.r === 'attendance' || payload.r === 'supervision' || payload.r === 'camp') {
    var currentOfficial = verifyOfficialCode(String(payload.s || '').toUpperCase());
    if (!currentOfficial || currentOfficial.roleCode !== payload.r) {
      throw new Error('دسترسی مسئول غیرفعال شده یا تغییر کرده است؛ دوباره وارد شو');
    }
  }
  if (payload.r === 'coach') {
    if (payload.m) {
      var master = getMasterCoachConfig();
      if (!master.phone || !master.code || normalizeCoachCode_(master.code) !== normalizeCoachCode_(payload.s)) {
        throw new Error('حساب مربی ارشد تغییر کرده است؛ دوباره وارد شو');
      }
      payload.p = allCoachPermissions();
    } else {
      var currentCoach = null;
      var coachRows = getSheetObjects('مربیان');
      for (var ci = 0; ci < coachRows.length; ci++) {
        if (String(coachRows[ci].role || '') !== 'master' &&
            normalizeCoachCode_(coachRows[ci].code) === normalizeCoachCode_(payload.s)) {
          currentCoach = coachRows[ci]; break;
        }
      }
      if (!currentCoach || !truthy(currentCoach.active)) throw new Error('حساب مربی غیرفعال شده است؛ دوباره وارد شو');
      payload.p = coachPermissions(currentCoach);
    }
  }

  return { role: payload.r, subject: payload.s, exp: payload.exp, isMaster: !!payload.m, permissions: payload.p || {} };
}

function ensureSecret() {
  var sp = PropertiesService.getScriptProperties();
  if (!sp.getProperty('AUTH_SECRET')) {
    sp.setProperty('AUTH_SECRET', Utilities.getUuid() + '-' + Utilities.getUuid());
  }
}

function getSecret() {
  var secret = PropertiesService.getScriptProperties().getProperty('AUTH_SECRET');
  if (!secret || String(secret).trim().length < 32) {
    throw new Error('کلید امنیتی سامانه تنظیم نشده است؛ مدیر باید تابع setup() را اجرا کند.');
  }
  return secret;
}

function b64(s) {
  return Utilities.base64EncodeWebSafe(String(s), Utilities.Charset.UTF_8).replace(/=+$/,'');
}

function b64Bytes(bytes) {
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/,'');
}

/* -------------------------------------------------------------------------- */
/* Member auth                                                                */
/* -------------------------------------------------------------------------- */

var MEMBER_PASSWORD_KDF_ITERATIONS_ = 12000;
function legacyMemberPasswordHash_(password,salt){ensureSecret();return b64Bytes(Utilities.computeHmacSha256Signature(String(salt)+':'+String(password),getSecret()));}
function memberPasswordHash(password,salt){
  var key=Utilities.newBlob(String(password)).getBytes(),sb=Utilities.newBlob(String(salt)).getBytes().concat([0,0,0,1]);
  var u=Utilities.computeHmacSha256Signature(sb,key),derived=u.slice();
  for(var i=1;i<MEMBER_PASSWORD_KDF_ITERATIONS_;i++){u=Utilities.computeHmacSha256Signature(u,key);for(var j=0;j<derived.length;j++)derived[j]=derived[j]^u[j];}
  return 'pbkdf2-sha256$'+MEMBER_PASSWORD_KDF_ITERATIONS_+'$'+b64Bytes(derived);
}
function constantTimeStringEqual_(a,b){a=String(a||'');b=String(b||'');var d=a.length^b.length,m=Math.max(a.length,b.length);for(var i=0;i<m;i++)d|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return d===0;}
function verifyMemberPassword_(password,salt,hash){
  hash=String(hash||'');if(!salt||!hash)return false;
  if(hash.indexOf('pbkdf2-sha256$')===0){
    var p=hash.split('$'),n=Number(p[1]||0);if(p.length!==3||n<10000||n>50000)return false;
    var key=Utilities.newBlob(String(password)).getBytes(),sb=Utilities.newBlob(String(salt)).getBytes().concat([0,0,0,1]);
    var u=Utilities.computeHmacSha256Signature(sb,key),d=u.slice();
    for(var i=1;i<n;i++){u=Utilities.computeHmacSha256Signature(u,key);for(var j=0;j<d.length;j++)d[j]=d[j]^u[j];}
    return constantTimeStringEqual_(b64Bytes(d),p[2]);
  }
  return constantTimeStringEqual_(legacyMemberPasswordHash_(password,salt),hash);
}
function isLegacyMemberPasswordHash_(hash){return String(hash||'').indexOf('pbkdf2-sha256$')!==0;}

function validateMemberPassword(password) {
  var value = String(password == null ? '' : password);
  if (value.length < 8) throw new Error('گذرواژه باید دست‌کم ۸ نویسه داشته باشد');
  if (value.length > 128) throw new Error('گذرواژه بیش از حد طولانی است');
  if (!value.trim()) throw new Error('گذرواژه را وارد کن');
  return value;
}

function setMemberPassword(memberId, password) {
  var sheet = getSheet('اعضا');
  var rowNumber = findRow(sheet, 'id', String(memberId || ''));
  if (!rowNumber) throw new Error('حساب عضو پیدا نشد');
  var headers = sheet.getDataRange().getValues()[0].map(String);
  var saltIndex = headers.indexOf('passwordSalt');
  var hashIndex = headers.indexOf('passwordHash');
  if (saltIndex < 0 || hashIndex < 0) throw new Error('ستون‌های گذرواژه آماده نیستند؛ setup را اجرا کن');
  var salt = Utilities.getUuid() + '-' + Utilities.getUuid();
  var hash = memberPasswordHash(password, salt);
  sheet.getRange(rowNumber, saltIndex + 1).setValue(salt);
  sheet.getRange(rowNumber, hashIndex + 1).setValue(hash);
}

function activateMemberAccount_(memberId, fullName, salt, hash) {
  var sheet = getSheet('اعضا');
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) throw new Error('حساب پیدا نشد');
  var headers = values[0].map(String), idx = {};
  headers.forEach(function(h,i){idx[h]=i;});
  for (var i=1;i<values.length;i++) {
    if (String(values[i][idx.id] || '') !== String(memberId || '')) continue;
    var row = values[i];
    if (idx.active !== undefined) row[idx.active] = true;
    if (idx.approvalStatus !== undefined) row[idx.approvalStatus] = 'approved';
    if (idx.approvedAt !== undefined && !row[idx.approvedAt]) row[idx.approvedAt] = nowIso();
    if (idx.approvedBy !== undefined && !row[idx.approvedBy]) row[idx.approvedBy] = 'سیستم';
    if (salt) row[idx.passwordSalt] = salt;
    if (hash) row[idx.passwordHash] = hash;
    if (fullName && !String(row[idx.name] || '').trim()) {
      var parts = String(fullName).trim().split(/\s+/);
      row[idx.firstName] = parts.slice(0,-1).join(' ');
      row[idx.lastName] = parts.slice(-1).join('');
      row[idx.name] = String(fullName).trim();
    }
    sheet.getRange(i+1,1,1,row.length).setValues([row]);
    return true;
  }
  throw new Error('حساب پیدا نشد');
}

function memberAuth(p) {
  var fullName = String(p.name || '').trim().replace(/\s+/g, ' ');
  var phone = normalizeIranDigits(String(p.phone || '').trim()).replace(/\s+/g, '');
  var password = validateMemberPassword(p.password);

  if (!/^09\d{9}$/.test(phone)) throw new Error('شماره همراه نامعتبر است');

  var existing = findMemberByPhone(phone, true);
  var isExisting = !!existing;

  if (existing) {
    var currentApprovalStatus = String(existing.approvalStatus || '').toLowerCase();
    if (currentApprovalStatus === 'pending' || currentApprovalStatus === 'rejected') {
      // ساخت حساب سایت نیازی به تأیید ندارد؛ تأیید جداگانه فقط برای عضویت در حلقه است.
      var legacySalt = String(existing.passwordSalt || '');
      var legacyHash = String(existing.passwordHash || '');
      var initialized = false;
      if (legacyHash && legacySalt) {
        if (!verifyMemberPassword_(password, legacySalt, legacyHash)) {
          throw new Error('شماره همراه یا گذرواژه اشتباه است');
        }
        if (isLegacyMemberPasswordHash_(legacyHash)) setMemberPassword(existing.id, password);
      } else {
        var pendingStoredName = String(existing.name || ((existing.firstName || '') + ' ' + (existing.lastName || '')))
          .trim().replace(/\s+/g, ' ');
        if (!pendingStoredName) {
          throw new Error('اطلاعات این حساب قدیمی برای فعال‌سازی امن کافی نیست؛ از مربی حلقه بخواه نام ثبت‌شده را بررسی و حساب را اصلاح کند.');
        }
        if (!fullName || pendingStoredName !== fullName) {
          throw new Error('این حساب قدیمی هنوز گذرواژه ندارد. برای فعال‌سازی اولیه، یک‌بار نام ثبت‌شده را دقیق وارد کن؛ بعد از آن فقط شماره و گذرواژه لازم است.');
        }
        setMemberPassword(existing.id, password);
        initialized = true;
      }
      var upgraded = findMemberByPhone(phone, true);
      activateMemberAccount_(existing.id, fullName, upgraded.passwordSalt, upgraded.passwordHash);
      existing = findMemberByPhone(phone, true);
      return {ok:true, member:publicMember(existing), token:issueToken('member', phone), existing:true, passwordInitialized:initialized};
    }
    if (!truthy(existing.active)) throw new Error('حساب این شماره همراه غیرفعال است؛ با مربی حلقه تماس بگیر');

    var storedHash = String(existing.passwordHash || '');
    var storedSalt = String(existing.passwordSalt || '');

    if (storedHash) {
      if (!storedSalt || !verifyMemberPassword_(password, storedSalt, storedHash)) {
        throw new Error('شماره همراه یا گذرواژه اشتباه است');
      }
      if (isLegacyMemberPasswordHash_(storedHash)) { setMemberPassword(existing.id, password); existing = findMemberByPhone(phone, true); }
      // اگر حساب قبلاً گذرواژه دارد، شماره همراه شناسه اصلی است؛ نام ارسالی نقشی در ورود ندارد.
    } else {
      // حساب‌های قدیمی پیش از اضافه شدن گذرواژه: فقط یک‌بار با نام ثبت‌شده فعال می‌شوند.
      var storedName = String(existing.name || ((existing.firstName || '') + ' ' + (existing.lastName || ''))).trim().replace(/\s+/g, ' ');
      // نام و شماره همراه به‌تنهایی اثبات مالکیت حساب نیستند. اگر رکورد قدیمی نام قابل
      // تطبیق ندارد، اجازه نده اولین درخواست‌کننده گذرواژهٔ آن را تصاحب کند.
      if (!storedName) {
        throw new Error('اطلاعات این حساب قدیمی برای فعال‌سازی امن کافی نیست؛ از مربی حلقه بخواه نام ثبت‌شده را بررسی و حساب را اصلاح کند.');
      }
      if (!fullName || storedName !== fullName) {
        throw new Error('این حساب قدیمی هنوز گذرواژه ندارد. برای فعال‌سازی اولیه، یک‌بار نام ثبت‌شده را دقیق وارد کن؛ بعد از آن فقط شماره و گذرواژه لازم است.');
      }
      setMemberPassword(existing.id, password);
      existing = findMemberByPhone(phone, true);
    }

    return {
      ok: true,
      member: publicMember(existing),
      token: issueToken('member', phone),
      existing: true,
      passwordInitialized: !storedHash
    };
  }

  if (!fullName || fullName.length < 2) throw new Error('برای ساخت حساب جدید، نام و نام خانوادگی را وارد کن');

  var parts = fullName.split(' ');
  if (parts.length < 2 || !parts[0] || !parts[1]) {
    throw new Error('برای ساخت حساب جدید، نام و نام خانوادگی را وارد کن');
  }
  var last = parts.pop();
  var first = parts.join(' ');
  var salt = Utilities.getUuid() + '-' + Utilities.getUuid();
  var hash = memberPasswordHash(password, salt);
  var member = addMemberInternal({
    firstName: first,
    lastName: last,
    phone: phone,
    nickname: '',
    profileCompleted: false,
    active: true,
    approvalStatus: 'approved',
    approvedAt: nowIso(),
    approvedBy: 'سیستم',
    passwordSalt: salt,
    passwordHash: hash,
    profileImage: ''
  });

  var createdMember = findMemberByPhone(phone, true);
  return {ok:true, member:publicMember(createdMember), token:issueToken('member', phone), existing:false};
}

// Endpoint قدیمی عمداً غیرفعال است تا بدون گذرواژه نتوان حساب عضو ساخت.
function registerMember() {
  throw new Error('برای ورود امن از عملیات memberAuth با شماره همراه و گذرواژه استفاده کن');
}

function generateLoginCode() {
  throw new Error('ورود پیامکی پیکربندی نشده است؛ با شماره همراه و گذرواژه وارد شو');
}

function verifyLoginCode() {
  throw new Error('ورود پیامکی فعال نیست؛ با شماره همراه و گذرواژه وارد شو');
}

/* -------------------------------------------------------------------------- */
/* Members                                                                    */
/* -------------------------------------------------------------------------- */

function addMember(p) {
  // حضور و غیاب فقط به نام عضو نیاز دارد؛ ورودی قدیمی نیز برای سازگاری پشتیبانی می‌شود.
  var fullName = String(p.name || '').trim();
  var first = String(p.firstName || '').trim();
  var last = String(p.lastName || '').trim();
  var phone = normalizeIranMobile_(p.phone || '');

  if (fullName) {
    var parts = fullName.split(/\s+/);
    first = parts.shift() || '';
    last = parts.join(' ');
  } else {
    fullName = (first + ' ' + last).trim();
  }

  if (!fullName) throw new Error('نام عضو را وارد کن');
  if (fullName.length > 140 || first.length > 60 || last.length > 80) {
    throw new Error('نام عضو بیش از حد طولانی است');
  }
  if (phone && !/^09\d{9}$/.test(phone)) throw new Error('شماره همراه نامعتبر است');

  var existing = getSheetObjects('اعضا').some(function(row) {
    if (!truthy(row.active)) return false;
    if (phone && normalizeMemberPhone(row.phone) === phone) return true;
    var existingName = String(row.name || ((row.firstName || '') + ' ' + (row.lastName || '')).trim()).trim();
    return !phone && existingName.toLocaleLowerCase() === fullName.toLocaleLowerCase();
  });
  if (existing) throw new Error(phone ? 'این عضو قبلاً وجود دارد' : 'عضوی با این نام قبلاً ثبت شده است');

  var m = addMemberInternal({
    firstName: first,
    lastName: last,
    phone: phone,
    active: true
  });

  return { ok: true, member: publicMember(m) };
}

function addMemberInternal(o) {
  var sheet = getSheet('اعضا');
  var name = ((o.firstName || '') + ' ' + (o.lastName || '')).trim();
  var row = {
    id: uid('MEM'),
    firstName: o.firstName || '',
    lastName: o.lastName || '',
    name: name,
    phone: o.phone || '',
    nickname: o.nickname || '',
    profileCompleted: o.profileCompleted === true,
    bestScore: Number(o.bestScore || 0),
    active: o.active !== false,
    createdAt: nowIso(),
    passwordSalt: o.passwordSalt || '',
    passwordHash: o.passwordHash || '',
    profileImage: o.profileImage || '',
    approvalStatus: o.approvalStatus || 'approved',
    approvedAt: o.approvedAt || '',
    approvedBy: o.approvedBy || ''
  };
  sheet.appendRow(rowToArray('اعضا', row));
  return row;
}

function getMyGameRole_(p) {
  var auth = requireToken(String(p.token || ''), ['member','coach','attendance','supervision','camp']);
  if (auth.role === 'member') {
    var member = findMemberByPhone(auth.subject, true);
    if (!member || !truthy(member.active)) throw new Error('حساب عضو پیدا نشد یا غیرفعال است');
    var roles = gameRoleMap_([member], registeredRingPhones_());
    var role = roles[String(member.id)] || {roleKey:'unregistered',roleLabel:'کاربر عادی'};
    return {ok:true,roleKey:role.roleKey,roleLabel:role.roleLabel,
      displayName:String(member.nickname || member.name || 'عضو'),phone:String(member.phone || '')};
  }
  if (auth.role === 'coach') {
    if (auth.isMaster) {
      var master = getMasterCoachConfig();
      return {ok:true,roleKey:'owner',roleLabel:'توسعه‌دهنده',
        displayName:String(master.name || 'توسعه‌دهنده'),phone:String(master.phone || '')};
    }
    var coach = getSheetObjects('مربیان').filter(function(row) {
      return normalizeCoachCode_(row.code) === normalizeCoachCode_(auth.subject) &&
        truthy(row.active) && String(row.role || '') !== 'master';
    })[0];
    if (!coach) throw new Error('حساب مربی پیدا نشد یا غیرفعال است');
    return {ok:true,roleKey:'coach',roleLabel:'مربی حلقه',
      displayName:String(coach.name || 'مربی'),phone:String(coach.phone || '')};
  }
  var official = verifyOfficialCode(String(auth.subject || '').toUpperCase());
  if (!official) throw new Error('حساب مسئول پیدا نشد یا غیرفعال است');
  return {ok:true,roleKey:'official',roleLabel:'مسئول مسجد',
    displayName:String(official.name || 'مسئول'),phone:String(official.phone || '')};
}

function getMyAchievements_(p) {
  var auth = requireToken(String(p.token || ''), ['member']);
  var member = findMemberByPhone(auth.subject, true);
  if (!member || !truthy(member.active)) throw new Error('حساب عضو پیدا نشد یا غیرفعال است');
  var best = Math.max(0, Number(member.bestScore || 0));
  var milestones = [
    { id: 'first-flight', title: 'اولین پرواز', description: 'ثبت نخستین رکورد معتبر در بازی', threshold: 1 },
    { id: 'score-100', title: 'عبور از ۱۰۰ مانع', description: 'ثبت رکورد ۱۰۰ یا بیشتر', threshold: 100 },
    { id: 'score-250', title: 'پرواز حرفه‌ای', description: 'ثبت رکورد ۲۵۰ یا بیشتر', threshold: 250 },
    { id: 'score-500', title: 'استاد پرواز', description: 'ثبت رکورد ۵۰۰ یا بیشتر', threshold: 500 }
  ];
  var achievements = milestones.map(function(item) {
    return { id:item.id, title:item.title, description:item.description,
      unlocked:best >= item.threshold, progress:Math.min(best,item.threshold), target:item.threshold };
  });
  return {ok:true,bestScore:best,
    unlockedCount:achievements.filter(function(item){return item.unlocked;}).length,
    totalCount:achievements.length,achievements:achievements};
}

function memberFollowRows_() {
  return getSheetObjects('دنبال‌کردن‌ها');
}

function getFollowSummary_(p) {
  var me=activeMemberForToken_(p.token).member;
  var targetId=String(p.memberId||me.id);
  var members=getSheetObjects('اعضا');
  var target=members.filter(function(m){return String(m.id)===targetId&&truthy(m.active)&&String(m.approvalStatus||'approved')!=='pending';})[0];
  if(!target)throw new Error('پروفایل عضو پیدا نشد');
  var rows=memberFollowRows_();
  return {ok:true,memberId:targetId,
    followers:rows.filter(function(r){return String(r.followingId)===targetId;}).length,
    following:rows.filter(function(r){return String(r.followerId)===targetId;}).length,
    isFollowing:rows.some(function(r){return String(r.followerId)===String(me.id)&&String(r.followingId)===targetId;}),
    isSelf:String(me.id)===targetId};
}

function getFollowList_(p) {
  var me=activeMemberForToken_(p.token).member;
  var targetId=String(p.memberId||me.id);
  var direction=String(p.direction||'followers');
  if(['followers','following'].indexOf(direction)<0)throw new Error('نوع فهرست معتبر نیست');
  var members=getSheetObjects('اعضا'),target=members.filter(function(m){return String(m.id)===targetId&&truthy(m.active);})[0];
  if(!target)throw new Error('پروفایل عضو پیدا نشد');
  var rows=memberFollowRows_().filter(function(r){return direction==='followers'?String(r.followingId)===targetId:String(r.followerId)===targetId;});
  var ids=rows.map(function(r){return direction==='followers'?String(r.followerId):String(r.followingId);});
  var byId={};members.forEach(function(m){byId[String(m.id)]=m;});
  return {ok:true,direction:direction,items:ids.map(function(id){var m=byId[id];return m&&truthy(m.active)?{id:id,displayName:String(m.nickname||'عضو'),profileImage:String(m.profileImage||'')}:null;}).filter(Boolean).slice(0,100)};
}

function setMemberFollow_(p, follow) {
  var me=activeMemberForToken_(p.token).member;
  var targetId=String(p.memberId||'').trim();
  if(!targetId||targetId.length>100)throw new Error('شناسه عضو معتبر نیست');
  if(String(me.id)===targetId)throw new Error('نمی‌توانی خودت را دنبال کنی');
  var target=getSheetObjects('اعضا').filter(function(m){return String(m.id)===targetId&&truthy(m.active)&&String(m.approvalStatus||'approved')!=='pending';})[0];
  if(!target)throw new Error('پروفایل عضو پیدا نشد');
  var lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    var sheet=getSheet('دنبال‌کردن‌ها'),rows=memberFollowRows_();
    var existing=rows.filter(function(r){return String(r.followerId)===String(me.id)&&String(r.followingId)===targetId;})[0];
    if(follow&&!existing){
      if(rows.filter(function(r){return String(r.followerId)===String(me.id);}).length>=500)throw new Error('به سقف ۵۰۰ دنبال‌شونده رسیده‌ای');
      sheet.appendRow([String(me.id),targetId,nowIso()]);
    }else if(!follow&&existing){
      var row=findRow(sheet,'followerId',String(me.id));
      if(row){
        var all=sheet.getDataRange().getValues(),headers=all[0].map(String),toDelete=[];
        for(var i=1;i<all.length;i++)if(String(all[i][headers.indexOf('followerId')])===String(me.id)&&String(all[i][headers.indexOf('followingId')])===targetId)toDelete.push(i+1);
        toDelete.reverse().forEach(function(n){sheet.deleteRow(n);});
      }
    }
  }finally{lock.releaseLock();}
  return getFollowSummary_({token:p.token,memberId:targetId});
}

function getPublicMemberProfile_(p){
  requireToken(String(p.token||''),['member']);
  var id=String(p.memberId||'').trim();if(!id||id.length>100)throw new Error('شناسه عضو معتبر نیست');
  var rows=getSheetObjects('اعضا');
  for(var i=0;i<rows.length;i++){var r=rows[i];if(String(r.id||'')!==id)continue;
    if(!truthy(r.active)||['pending','rejected'].indexOf(String(r.approvalStatus||'').toLowerCase())>=0)throw new Error('پروفایل این عضو در دسترس نیست');
    var follow=getFollowSummary_({token:p.token,memberId:id});
    return {ok:true,profile:{id:String(r.id||''),displayName:String(r.nickname||'عضو'),profileImage:String(r.profileImage||''),bio:String(r.bio||'').slice(0,180),followers:follow.followers,following:follow.following,isFollowing:follow.isFollowing,isSelf:follow.isSelf}};
  }
  throw new Error('پروفایل عضو پیدا نشد');
}

function updateMember(p) {
  var auth = requireToken(String(p.token || ''), ['member']);
  var phone = String(auth.subject || '');
  var sheet = getSheet('اعضا');
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) throw new Error('عضو پیدا نشد');

  var headers = values[0].map(String);
  var idx = {};
  headers.forEach(function(h, i) { idx[h] = i; });
  if (idx.phone === undefined || idx.firstName === undefined || idx.lastName === undefined ||
      idx.name === undefined || idx.nickname === undefined || idx.profileCompleted === undefined) {
    throw new Error('ساختار شیت اعضا کامل نیست؛ setup را اجرا کن');
  }

  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    if (normalizeMemberPhone(row[idx.phone]) !== normalizeMemberPhone(phone)) continue;
    if (!truthy(row[idx.active])) throw new Error('حساب عضو غیرفعال است');

    var firstName = String(p.firstName || '').trim();
    var lastName = String(p.lastName || '').trim();
    var nickname = String(p.nickname || '').trim();
    var bio = String(p.bio || '').trim();
    if (!firstName || !lastName || !nickname) throw new Error('نام، نام خانوادگی و نام نمایشی الزامی است');
    if (firstName.length > 60 || lastName.length > 80) throw new Error('نام یا نام خانوادگی بیش از حد طولانی است');
    if (nickname.length > 24) throw new Error('نام نمایشی حداکثر ۲۴ نویسه باشد');
    if (bio.length > 180) throw new Error('بیوگرافی حداکثر ۱۸۰ نویسه باشد');

    row[idx.firstName] = firstName;
    row[idx.lastName] = lastName;
    row[idx.name] = (firstName + ' ' + lastName).trim();
    row[idx.nickname] = nickname;
    if (idx.bio !== undefined) row[idx.bio] = bio;
    row[idx.profileCompleted] = true;
    sheet.getRange(i + 1, 1, 1, row.length).setValues([row]);

    return { ok: true, member: publicMember(rowToObject('اعضا', row)) };
  }
  throw new Error('عضو پیدا نشد');
}

function uploadProfileImage(p) {
  var auth = requireToken(String(p.token || ''), ['member']);
  var mime = String(p.mimeType || '').toLowerCase();
  if (['image/jpeg', 'image/png', 'image/webp'].indexOf(mime) < 0) {
    throw new Error('فرمت عکس باید JPG، PNG یا WebP باشد');
  }

  var base64 = String(p.base64 || '').replace(/\s+/g, '');
  if (base64.indexOf(',') >= 0) base64 = base64.slice(base64.lastIndexOf(',') + 1);
  if (!base64 || base64.length > 3000000) throw new Error('حجم عکس زیاد است؛ یک عکس کوچک‌تر انتخاب کن');

  var bytes;
  try { bytes = Utilities.base64Decode(base64); }
  catch (e) { throw new Error('فایل عکس معتبر نیست'); }
  if (!bytes || !bytes.length || bytes.length > 2 * 1024 * 1024) {
    throw new Error('حجم عکس باید کمتر از ۲ مگابایت باشد');
  }

  // حساب و ساختار شیت را قبل از ساخت فایل بررسی می‌کنیم تا فایل یتیم ایجاد نشود.
  var sheet = getSheet('اعضا');
  var rowNumber = findMemberRowByPhone(sheet, String(auth.subject || ''));
  if (!rowNumber) throw new Error('حساب عضو پیدا نشد');
  var headers = sheet.getDataRange().getValues()[0].map(String);
  var imageIndex = headers.indexOf('profileImage');
  if (imageIndex < 0) throw new Error('ستون عکس پروفایل آماده نیست؛ تابع setup را اجرا کن');

  var ext = mime === 'image/png' ? 'png' : (mime === 'image/webp' ? 'webp' : 'jpg');
  var blob = Utilities.newBlob(bytes, mime, 'profile-' + Date.now() + '.' + ext);
  var file = getDriveFolder().createFile(blob);
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    if (file.getSharingAccess() !== DriveApp.Access.ANYONE_WITH_LINK) {
      throw new Error('PUBLIC_SHARING_NOT_CONFIRMED');
    }
  } catch (shareErr) {
    try { file.setTrashed(true); } catch (trashError) {}
    throw new Error('گوگل درایو اجازه نمایش عمومی عکس پروفایل را نداد. تنظیمات اشتراک‌گذاری پوشه و دسترسی برنامه را بررسی کن.');
  }

  var url = 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(file.getId()) + '&sz=w400';
  try {
    sheet.getRange(rowNumber, imageIndex + 1).setValue(url);
  } catch (saveErr) {
    try { file.setTrashed(true); } catch (trashError2) {}
    throw new Error('عکس آپلود شد اما ذخیرهٔ آن در پروفایل ناموفق بود؛ دوباره تلاش کن. کد پیگیری برای بررسی در گزارش خطاها ثبت می‌شود.');
  }
  var member = findMemberByPhone(String(auth.subject || ''), true);
  return { ok: true, profileImage: url, member: member ? publicMember(member) : null };
}

function deleteRowsForMember_(sheetName, predicate) {
  var sheet = getSheet(sheetName);
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return 0;
  var headers = values[0].map(String), removed = 0;
  for (var i = values.length - 1; i >= 1; i--) {
    var obj = {};
    for (var j = 0; j < headers.length; j++) obj[headers[j]] = values[i][j];
    if (predicate(obj)) {
      sheet.deleteRow(i + 1);
      removed++;
    }
  }
  return removed;
}
function resetMemberHistory(p) {
  var auth = requireToken(p.token, ['coach']);
  if (!auth.isMaster) throw new Error('فقط مالک اصلی می‌تواند سابقه عضویت را پاک کند');
  var phone = normalizeMemberPhone(p.phone);
  if (!/^09\d{9}$/.test(phone)) throw new Error('شماره همراه عضو معتبر نیست');
  var members = getSheetObjects('اعضا').filter(function(m) {
    return normalizeMemberPhone(m.phone) === phone;
  });
  if (!members.length) throw new Error('حساب عضویت با این شماره پیدا نشد');
  var ids = {};
  members.forEach(function(m) { if (m.id) ids[String(m.id)] = true; });
  var removed = {};
  removed.ring = deleteRowsForMember_('ثبت‌نام حلقه', function(r) {
    return normalizeMemberPhone(r.phone) === phone || !!ids[String(r.memberId || '')];
  });
  removed.game = deleteRowsForMember_('بازی', function(r) {
    return !!ids[String(r.memberId || '')];
  });
  removed.attendance = deleteRowsForMember_('حضورغیاب', function(r) {
    return !!ids[String(r.memberId || '')];
  });
  removed.warnings = deleteRowsForMember_('اخطارها', function(r) {
    return !!ids[String(r.memberId || '')];
  });
  removed.camps = deleteRowsForMember_('ثبت‌نام‌ها', function(r) {
    return normalizeMemberPhone(r.phone) === phone;
  });
  removed.feedback = deleteRowsForMember_('بازخوردها', function(r) {
    return normalizeMemberPhone(r.phone) === phone;
  });
  var memberSheet = getSheet('اعضا');
  var values = memberSheet.getDataRange().getValues(), headers = values[0].map(String);
  var phoneIndex = headers.indexOf('phone'), idIndex = headers.indexOf('id'), memberRows = [];
  for (var ri = 1; ri < values.length; ri++) {
    var rowPhone = phoneIndex >= 0 ? normalizeMemberPhone(values[ri][phoneIndex]) : '';
    var rowId = idIndex >= 0 ? String(values[ri][idIndex] || '') : '';
    if (rowPhone === phone || !!ids[rowId]) memberRows.push(ri + 1);
  }
  for (var mr = memberRows.length - 1; mr >= 0; mr--) memberSheet.deleteRow(memberRows[mr]);
  return {
    ok: true,
    reset: true,
    removed: removed,
    membersRemoved: memberRows.length,
    ownerLoginPreserved: true,
    message: 'سابقه عضویت پاک شد. حساب ورود مالک بدون تغییر باقی مانده است.'
  };
}
function deleteMember(id) {
  // Defense in depth: never allow attendance-only staff to deactivate member accounts.
  var sheet = getSheet('اعضا');
  var values = sheet.getDataRange().getValues();
  if (!values.length) throw new Error('عضو پیدا نشد');
  var headers = values[0].map(String);
  var idCol = headers.indexOf('id');
  var activeCol = headers.indexOf('active');
  if (idCol < 0 || activeCol < 0) throw new Error('ساختار شیت اعضا معتبر نیست؛ سرستون‌ها را بررسی کن');
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][idCol]) === String(id)) {
      sheet.getRange(i + 1, activeCol + 1).setValue(false);
      return {ok:true, deactivated:true, attendanceHistoryPreserved:true};
    }
  }
  throw new Error('عضو پیدا نشد');
}

function listActiveMembers() {
  return getSheetObjects('اعضا')
    .filter(function(r){ return truthy(r.active) && String(r.approvalStatus || '').toLowerCase() !== 'pending'; })
    .sort(function(a,b){ return String(a.name).localeCompare(String(b.name), 'fa'); })
    .map(publicMember);
}

function listPendingMembers_() {
  return getSheetObjects('اعضا')
    .filter(function(r){ return !truthy(r.active) && String(r.approvalStatus || '').toLowerCase() === 'pending'; })
    .sort(function(a,b){ return String(a.createdAt || '').localeCompare(String(b.createdAt || '')); })
    .map(function(r){ return {id:String(r.id || ''),name:String(r.name || ((r.firstName || '')+' '+(r.lastName || '')).trim()),phone:String(r.phone || ''),createdAt:String(r.createdAt || '')}; });
}

function approvePendingMember_(p) {
  var auth = requireToken(String(p.token || ''), ['attendance']);
  var id = String(p.id || '').trim();
  if (!id) throw new Error('حساب موردنظر معتبر نیست');
  var sheet = getSheet('اعضا');
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) throw new Error('درخواست عضویت پیدا نشد');
  var headers = values[0].map(String), idx = {};
  headers.forEach(function(h,i){idx[h]=i;});
  for (var i=1;i<values.length;i++) {
    var row = values[i];
    if (String(row[idx.id] || '') !== id) continue;
    if (String(row[idx.approvalStatus] || '').toLowerCase() !== 'pending' || truthy(row[idx.active])) throw new Error('این درخواست دیگر در انتظار تأیید نیست');
    var official = verifyOfficialCode(String(auth.subject || '').toUpperCase());
    if (!official || official.roleCode !== 'attendance') throw new Error('فقط مسئول مجاز حضور و غیاب می‌تواند عضویت را تأیید کند');
    row[idx.active] = true;
    row[idx.approvalStatus] = 'approved';
    if (idx.approvedAt !== undefined) row[idx.approvedAt] = nowIso();
    if (idx.approvedBy !== undefined) row[idx.approvedBy] = String(official.name || official.code || 'مسئول');
    sheet.getRange(i+1,1,1,row.length).setValues([row]);
    return {ok:true, approved:true, member:{id:id,name:String(row[idx.name] || ''),phone:String(row[idx.phone] || '')}};
  }
  throw new Error('درخواست عضویت پیدا نشد');
}

function rejectPendingMember_(p) {
  var auth = requireToken(String(p.token || ''), ['attendance']);
  var id = String(p.id || '').trim();
  if (!id) throw new Error('حساب موردنظر معتبر نیست');
  var official = verifyOfficialCode(String(auth.subject || '').toUpperCase());
  if (!official || official.roleCode !== 'attendance') throw new Error('فقط مسئول مجاز حضور و غیاب می‌تواند درخواست را رد کند');
  var sheet = getSheet('اعضا');
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) throw new Error('درخواست عضویت پیدا نشد');
  var headers = values[0].map(String), idx = {};
  headers.forEach(function(h,i){idx[h]=i;});
  for (var i=1;i<values.length;i++) {
    var row=values[i];
    if (String(row[idx.id] || '') !== id) continue;
    if (String(row[idx.approvalStatus] || '').toLowerCase() !== 'pending' || truthy(row[idx.active])) throw new Error('فقط درخواست در انتظار را می‌توان رد کرد');
    row[idx.approvalStatus] = 'rejected';
    row[idx.active] = false;
    if (idx.approvedAt !== undefined) row[idx.approvedAt] = nowIso();
    if (idx.approvedBy !== undefined) row[idx.approvedBy] = String(official.name || official.code || 'مسئول') + ' (رد درخواست)';
    sheet.getRange(i+1,1,1,row.length).setValues([row]);
    return {ok:true,rejected:true};
  }
  throw new Error('درخواست عضویت پیدا نشد');
}

function updateRejectedMemberForRetry_(member, fullName, salt, hash) {
  if (!fullName || fullName.length < 2 || fullName.split(' ').filter(Boolean).length < 2) throw new Error('برای ساخت حساب جدید، نام و نام خانوادگی را وارد کن');
  var parts=fullName.split(' '), last=parts.pop(), first=parts.join(' ');
  var sheet=getSheet('اعضا'), rowNumber=findRow(sheet,'id',String(member.id || ''));
  if (!rowNumber) throw new Error('حساب عضو پیدا نشد');
  var values=sheet.getDataRange().getValues(), headers=values[0].map(String), idx={};
  headers.forEach(function(h,i){idx[h]=i;});
  var row=values[rowNumber-1];
  row[idx.firstName]=first; row[idx.lastName]=last; row[idx.name]=fullName;
  row[idx.nickname]=''; row[idx.profileCompleted]=false; row[idx.active]=false;
  row[idx.passwordSalt]=salt; row[idx.passwordHash]=hash; row[idx.approvalStatus]='pending';
  if(idx.approvedAt!==undefined)row[idx.approvedAt]='';
  if(idx.approvedBy!==undefined)row[idx.approvedBy]='';
  sheet.getRange(rowNumber,1,1,row.length).setValues([row]);
}

function findMemberByPhone(phone, includeInactive) {
  var rows = getSheetObjects('اعضا');
  for (var i = 0; i < rows.length; i++) {
    if (normalizeMemberPhone(rows[i].phone) === normalizeMemberPhone(phone) && (includeInactive || truthy(rows[i].active))) {
      return rows[i];
    }
  }
  return null;
}


/* -------------------------------------------------------------------------- */
/* Ring membership registration                                               */
/* -------------------------------------------------------------------------- */

function findMemberRowByPhone(sheet, phone) {
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return 0;
  var headers = values[0].map(String);
  var phoneIndex = headers.indexOf('phone');
  if (phoneIndex < 0) return 0;
  for (var i = 1; i < values.length; i++) {
    if (normalizeMemberPhone(values[i][phoneIndex]) === normalizeMemberPhone(phone)) return i + 1;
  }
  return 0;
}

function getRingRegistrationByPhone(phone) {
  var target = normalizeMemberPhone(phone);
  if (!target) return null;
  var rows = getSheetObjects('ثبت‌نام حلقه');
  for (var i = 0; i < rows.length; i++) {
    if (normalizeMemberPhone(rows[i].phone) === target) return rows[i];
  }
  return null;
}

function ensureRingRegistrationMemberIdentity_() {
  var members = getSheetObjects('اعضا');
  var byPhone = {};
  members.forEach(function(m) {
    var phone = normalizeMemberPhone(m.phone);
    if (phone) byPhone[phone] = m;
  });
  var sheet = getSheet('ثبت‌نام حلقه');
  var rows = getSheetObjects('ثبت‌نام حلقه');
  var headers = HEADERS['ثبت‌نام حلقه'];
  var idCol = headers.indexOf('memberId') + 1;
  var firstCol = headers.indexOf('firstName') + 1;
  var lastCol = headers.indexOf('lastName') + 1;
  rows.forEach(function(row) {
    var member = byPhone[normalizeMemberPhone(row.phone)];
    if (!member) return;
    var changed = false;
    if (!row.memberId && member.id) { row.memberId = String(member.id); changed = true; }
    if (!row.firstName && member.firstName) { row.firstName = String(member.firstName); changed = true; }
    if (!row.lastName && member.lastName) { row.lastName = String(member.lastName); changed = true; }
    if (changed) {
      var rowNumber = findRingRegistrationRow(sheet, row.phone);
      if (!rowNumber) return;
      if (idCol) sheet.getRange(rowNumber, idCol).setValue(row.memberId || '');
      if (firstCol) sheet.getRange(rowNumber, firstCol).setValue(row.firstName || '');
      if (lastCol) sheet.getRange(rowNumber, lastCol).setValue(row.lastName || '');
    }
  });
  return rows;
}

function ringRegistrationDate(value) {
  if (Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, CFG.TIMEZONE, 'yyyy-MM-dd');
  }
  return String(value || '');
}

function getRingRegistration(p) {
  var auth = requireToken(String(p.token || ''), ['member']);
  var registration = getRingRegistrationByPhone(auth.subject);
  if (!registration) return { ok:true, registered:false, item:null };
  return {
    ok:true,
    registered:true,
    item:{
      id:String(registration.id || ''),
      firstName:String(registration.firstName || ''),
      lastName:String(registration.lastName || ''),
      memberId:String(registration.memberId || ''),
      nationalCode:String(registration.nationalCode || ''),
      birthDate:ringRegistrationDate(registration.birthDate),
      fatherName:String(registration.fatherName || ''),
      fatherPhone:String(registration.fatherPhone || ''),
      address:String(registration.address || ''),
      school:String(registration.school || ''),
      grade:String(registration.grade || ''),
      guardianName:String(registration.guardianName || ''),
      emergencyPhone:String(registration.emergencyPhone || ''),
      status:String(registration.status || 'ثبت‌نام‌شده'),
      createdAt:String(registration.createdAt || '')
    }
  };
}

function normalizeJalaliRingDate_(value){
  // Accept Persian, Arabic, and Latin digits plus /, - or . separators;
  // always persist a canonical yyyy/MM/dd value.
  var normalized=normalizeIranDigits(String(value||'').trim()).replace(/[.-]/g,'/').replace(/\s+/g,'');
  var m=/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(normalized);
  if(!m)return '';
  var y=Number(m[1]),mo=Number(m[2]),d=Number(m[3]);
  if(y<1300||y>1500||mo<1||mo>12||d<1)return '';
  var breaks=[-61,9,38,199,426,686,756,818,1111,1181,1210,1635,2060,2097,2192,2262,2324,2394,2456,3178];
  var leapJ=-14,jp=breaks[0],jm,jump,leapG,march,n;
  for(var i=1;i<breaks.length;i++){jm=breaks[i];jump=jm-jp;if(y<jm)break;leapJ+=Math.floor(jump/33)*8+Math.floor((jump%33)/4);jp=jm;}
  n=y-jp;leapJ+=Math.floor(n/33)*8+Math.floor(((n%33)+3)/4);
  if(((jump%33)===4)&&(jump-n===4))leapJ++;
  leapG=Math.floor((y+621)/4)-Math.floor((Math.floor((y+621)/100)+1)*3/4)-150;
  march=20+leapJ-leapG;
  if(jump-n<6)n=n-jump+Math.floor((jump+4)/33)*33;
  var leap=((n+1)%33-1)%4;if(leap===-1)leap=4;
  var leapYear=leap===0,max=mo<=6?31:(mo<=11?30:(leapYear?30:29));
  if(d>max)return '';
  return y+'/'+('0'+mo).slice(-2)+'/'+('0'+d).slice(-2);
}
function isValidJalaliRingDate(value){return !!normalizeJalaliRingDate_(value);}

function saveRingRegistration(p) {
  var auth = requireToken(String(p.token || ''), ['member']);
  var phone = normalizeMemberPhone(auth.subject);
  var member = findMemberByPhone(phone, true);
  if (!member || !truthy(member.active)) throw new Error('حساب عضو پیدا نشد؛ یک‌بار خارج شو و دوباره وارد شو');

  var nationalCode = normalizeIranDigits(String(p.nationalCode || '')).replace(/\s+/g, '');
  var birthDate = normalizeJalaliRingDate_(p.birthDate);
  var fatherName = String(p.fatherName || '').trim();
  var fatherPhone = normalizeMemberPhone(p.fatherPhone);
  var address = String(p.address || '').trim();
  var school = String(p.school || '').trim();
  var grade = String(p.grade || '').trim();
  var guardianName = String(p.guardianName || p.fatherName || '').trim();
  var emergencyPhone = normalizeMemberPhone(p.emergencyPhone || p.fatherPhone);

  if (!/^\d{10}$/.test(nationalCode)) throw new Error('کد ملی باید ۱۰ رقم باشد');
  if (!birthDate) throw new Error('تاریخ تولد شمسی معتبر نیست؛ لطفاً از تقویم یک تاریخ معتبر انتخاب کن.');
  if (!fatherName) throw new Error('نام پدر را وارد کن');
  if (fatherName.length > 100 || guardianName.length > 100) throw new Error('نام پدر یا سرپرست بیش از حد طولانی است');
  if (!/^09\d{9}$/.test(fatherPhone)) throw new Error('شماره همراه پدر نامعتبر است');
  if (address.length < 8) throw new Error('آدرس را کامل‌تر وارد کن');
  if (address.length > 500) throw new Error('آدرس نباید بیشتر از ۵۰۰ نویسه باشد');
  if (!school) throw new Error('نام مدرسه را وارد کن');
  if (school.length > 120) throw new Error('نام مدرسه نباید بیشتر از ۱۲۰ نویسه باشد');
  if (!grade || grade.length > 40) throw new Error('پایه تحصیلی را به‌درستی انتخاب کن');
  if (!guardianName) throw new Error('نام پدر را وارد کن');
  if (!/^09\d{9}$/.test(emergencyPhone)) throw new Error('شماره تماس اضطراری نامعتبر است');

  var sheet = getSheet('ثبت‌نام حلقه');
  var existingRow = findRingRegistrationRow(sheet, phone);
  var existing = {
    id: existingRow ? String(sheet.getRange(existingRow, HEADERS['ثبت‌نام حلقه'].indexOf('id') + 1).getValue() || '') : uid('RING'),
    memberId: String(member.id || ''),
    firstName: String(member.firstName || ''),
    lastName: String(member.lastName || ''),
    phone: phone,
    nationalCode: nationalCode,
    birthDate: birthDate,
    fatherName: fatherName,
    fatherPhone: fatherPhone,
    address: address,
    school: school,
    grade: grade,
    guardianName: guardianName,
    emergencyPhone: emergencyPhone,
    status: 'در انتظار تایید',
    createdAt: existingRow ? String(sheet.getRange(existingRow, HEADERS['ثبت‌نام حلقه'].indexOf('createdAt') + 1).getValue() || nowIso()) : nowIso(),
    updatedAt: nowIso()
  };
  var row = rowToArray('ثبت‌نام حلقه', existing);
  if (existingRow) sheet.getRange(existingRow, 1, 1, row.length).setValues([row]);
  else sheet.appendRow(row);

  return { ok:true, registered:true, pendingApproval:true, message:'درخواست عضویت در حلقه ثبت شد و پس از بررسی مسئول حلقه اعلام نتیجه می‌شود.', item:{
    id:existing.id, memberId:existing.memberId, firstName:existing.firstName, lastName:existing.lastName,
    nationalCode:nationalCode, birthDate:birthDate, fatherName:fatherName,
    fatherPhone:fatherPhone, address:address, school:school, grade:grade,
    guardianName:guardianName, emergencyPhone:emergencyPhone, status:existing.status
  }};
}

function findRingRegistrationRow(sheet, phone) {
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return 0;
  var headers = values[0].map(String);
  var index = headers.indexOf('phone');
  if (index < 0) return 0;
  for (var i = 1; i < values.length; i++) {
    if (normalizeMemberPhone(values[i][index]) === normalizeMemberPhone(phone)) return i + 1;
  }
  return 0;
}


function publicMember(r) {
  return {
    id: r.id,
    firstName: r.firstName,
    lastName: r.lastName,
    name: r.name,
    phone: r.phone,
    nickname: r.nickname || '',
    bio: String(r.bio || ''),
    profileCompleted: truthy(r.profileCompleted),
    bestScore: Number(r.bestScore || 0),
    profileImage: r.profileImage || '',
    active: truthy(r.active),
    approvalStatus: String(r.approvalStatus || (truthy(r.active) ? 'approved' : 'inactive')),
    createdAt: r.createdAt
  };
}

/* -------------------------------------------------------------------------- */
/* Events / Drive                                                             */
/* -------------------------------------------------------------------------- */

function normalizeEventTargetPage_(value) {
  var allowed = ['activities.html','register.html','game.html','mosques.html','schedule.html','index.html'];
  var target = String(value || '').trim();
  return allowed.indexOf(target) >= 0 ? target : 'activities.html';
}

function listEventsPublic() {
  var today = currentDate();
  return getSheetObjects('رویدادها')
    .filter(function(r){
      if (!truthy(r.active)) return false;
      var eventDate = String(r.date || '').trim();
      return !eventDate || eventDate >= today;
    })
    .sort(function(a,b){ return Number(a.sort || 0) - Number(b.sort || 0); })
    .map(function(r){
      return {
        id: r.id,
        title: r.title,
        description: r.description,
        imageUrl: r.imageId ? ('https://drive.google.com/thumbnail?id=' + encodeURIComponent(String(r.imageId)) + '&sz=w1200') : r.imageUrl,
        imageId: r.imageId || '',
        label: r.label,
        date: r.date,
        targetPage: normalizeEventTargetPage_(r.targetPage)
      };
    });
}

function uploadEventImage(p) {
  var data = String(p.base64 || '').replace(/\s+/g, '');
  if (data.indexOf(',') >= 0) data = data.slice(data.lastIndexOf(',') + 1);
  if (!data || data.length > 3000000) throw new Error('حجم عکس رویداد زیاد است؛ عکس کوچک‌تری انتخاب کن');
  var mime = String(p.mimeType || 'image/jpeg').toLowerCase();
  if (['image/jpeg','image/png','image/webp'].indexOf(mime) < 0) throw new Error('فرمت عکس رویداد باید JPG، PNG یا WebP باشد');
  var bytes;
  try { bytes = Utilities.base64Decode(data); } catch (e) { throw new Error('فایل عکس رویداد معتبر نیست'); }
  if (!bytes || !bytes.length || bytes.length > 2 * 1024 * 1024) throw new Error('حجم عکس رویداد پس از فشرده‌سازی باید حداکثر ۲ مگابایت باشد');
  var ext = mime === 'image/png' ? 'png' : (mime === 'image/webp' ? 'webp' : 'jpg');
  var blob = Utilities.newBlob(bytes, mime, 'event-' + Date.now() + '.' + ext);
  var file = getDriveFolder().createFile(blob);
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {
    try { file.setTrashed(true); } catch (trashError) {}
    throw new Error('گوگل درایو اجازه نمایش عمومی عکس را نداد. تنظیمات اشتراک‌گذاری پوشهٔ تصاویر را بررسی کن.');
  }
  return { ok:true, fileId:file.getId(), url:'https://drive.google.com/thumbnail?id=' + encodeURIComponent(file.getId()) + '&sz=w1200' };
}

function saveEvent(p) {
  var sheet = getSheet('رویدادها');
  var id = String(p.id || '').trim();

  var rowObj = {
    id: id || uid('EVT'),
    title: String(p.title || '').trim(),
    description: String(p.description || '').trim(),
    imageUrl: String(p.imageUrl || '').trim(),
    imageId: String(p.imageId || '').trim(),
    label: String(p.label || 'رویداد').trim(),
    date: String(p.date || '').trim(),
    targetPage: normalizeEventTargetPage_(p.targetPage),
    active: p.active !== false,
    sort: Number(p.sort || 0),
    createdAt: nowIso(),
    updatedAt: nowIso()
  };

  if (!rowObj.title) throw new Error('عنوان رویداد الزامی است');
  if (rowObj.title.length > 160) throw new Error('عنوان رویداد نباید بیشتر از ۱۶۰ نویسه باشد');
  if (rowObj.description.length > 3000) throw new Error('توضیحات رویداد نباید بیشتر از ۳۰۰۰ نویسه باشد');
  if (rowObj.label.length > 60) throw new Error('برچسب رویداد نباید بیشتر از ۶۰ نویسه باشد');
  if (rowObj.imageUrl.length > 2048 || rowObj.imageId.length > 256) throw new Error('اطلاعات تصویر رویداد بیش از حد طولانی است');
  if (rowObj.date && !isValidIsoDate_(rowObj.date)) throw new Error('تاریخ رویداد معتبر نیست');
  if (rowObj.date && rowObj.date > addYearsToIsoDate_(currentDate(), 1)) throw new Error('تاریخ رویداد حداکثر تا یک سال آینده قابل انتخاب است');
  if (!isFinite(rowObj.sort) || rowObj.sort < 0 || rowObj.sort > 9999) throw new Error('ترتیب نمایش رویداد معتبر نیست');

  if (!id) {
    sheet.appendRow(rowToArray('رویدادها', rowObj));
  } else {
    var pos = findRow(sheet, 'id', id);
    if (!pos) throw new Error('رویداد پیدا نشد');

    rowObj.createdAt = sheet.getRange(pos, 10).getValue() || rowObj.createdAt;
    sheet.getRange(pos, 1, 1, HEADERS['رویدادها'].length).setValues([rowToArray('رویدادها', rowObj)]);
  }

  return { ok: true, item: rowObj };
}

function deleteEvent(id) {
  var sheet = getSheet('رویدادها');
  var pos = findRow(sheet, 'id', id);
  if (!pos) throw new Error('رویداد پیدا نشد');

  var row = sheet.getRange(pos, 1, 1, HEADERS['رویدادها'].length).getValues()[0];
  row[7] = false;
  row[10] = nowIso();
  sheet.getRange(pos, 1, 1, HEADERS['رویدادها'].length).setValues([row]);
  return { ok: true };
}


/* -------------------------------------------------------------------------- */
/* Activity reports / multi-photo galleries                                   */
/* -------------------------------------------------------------------------- */

function parseActivityImageIds(value) {
  if (Array.isArray(value)) return value.map(function(x){ return String(x || '').trim(); }).filter(Boolean);
  try {
    var parsed = JSON.parse(String(value || '[]'));
    return Array.isArray(parsed) ? parsed.map(function(x){ return String(x || '').trim(); }).filter(Boolean) : [];
  } catch (e) {
    return [];
  }
}

function activityReportObject(row) {
  var ids = parseActivityImageIds(row.imageIds).slice(0, 10);
  return {
    id: String(row.id || ''),
    title: String(row.title || ''),
    description: String(row.description || ''),
    date: String(row.date || ''),
    images: ids.map(function(id){
      return {
        fileId: id,
        url: 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w1200'
      };
    }),
    active: truthy(row.active),
    createdAt: String(row.createdAt || ''),
    updatedAt: String(row.updatedAt || '')
  };
}

function listActivityReportsPublic() {
  return getSheetObjects('گزارش فعالیت‌ها')
    .filter(function(row){ return truthy(row.active); })
    .sort(function(a,b){
      var ad = String(a.date || a.createdAt || '');
      var bd = String(b.date || b.createdAt || '');
      return bd.localeCompare(ad);
    })
    .map(activityReportObject);
}

function listActivityReportsManage() {
  return getSheetObjects('گزارش فعالیت‌ها')
    .filter(function(row){ return truthy(row.active); })
    .sort(function(a,b){
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    })
    .map(activityReportObject);
}

function uploadActivityPhoto(p) {
  var data = String(p.base64 || '').replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
  if (!data) throw new Error('عکس انتخاب‌شده خالی است');
  var mime = String(p.mimeType || 'image/jpeg').toLowerCase();
  if (['image/jpeg','image/png','image/webp'].indexOf(mime) < 0) {
    throw new Error('فرمت عکس پشتیبانی نمی‌شود؛ عکس را با فرمت JPG، PNG یا WebP انتخاب کن');
  }
  var bytes;
  try { bytes = Utilities.base64Decode(data); }
  catch (e) { throw new Error('اطلاعات عکس قابل خواندن نیست'); }
  if (!bytes.length) throw new Error('عکس انتخاب‌شده خالی است');
  if (bytes.length > 2 * 1024 * 1024) throw new Error('حجم عکس پس از فشرده‌سازی هنوز زیاد است؛ عکس کوچک‌تری انتخاب کن');
  var ext = mime === 'image/png' ? 'png' : (mime === 'image/webp' ? 'webp' : 'jpg');
  var blob = Utilities.newBlob(bytes, mime, 'activity-' + Date.now() + '-' + Math.floor(Math.random() * 100000) + '.' + ext);
  var file = getDriveFolder().createFile(blob);
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {
    try { file.setTrashed(true); } catch (trashError) {}
    throw new Error('گوگل درایو اجازه نمایش عمومی عکس را نداد. تنظیمات اشتراک‌گذاری پوشهٔ تصاویر را بررسی کن.');
  }
  return { ok:true, fileId:file.getId() };
}


function cleanupUnusedEventPhoto_(imageId) {
  var id = String(imageId || '').trim();
  if (!/^[A-Za-z0-9_-]{10,}$/.test(id)) return false;
  try {
    var referenced = getSheetObjects('رویدادها').some(function(row) {
      return String(row.imageId || '').trim() === id;
    });
    if (referenced) return false;
    var file = DriveApp.getFileById(id);
    if (!/^event-/i.test(String(file.getName() || ''))) return false;
    var parents = file.getParents(), insideTargetFolder = false;
    while (parents.hasNext()) {
      if (parents.next().getId() === CFG.DRIVE_FOLDER_ID) { insideTargetFolder = true; break; }
    }
    if (!insideTargetFolder || file.isTrashed()) return false;
    file.setTrashed(true);
    return true;
  } catch (e) {
    return false;
  }
}

function cleanupUnusedActivityPhotos_(imageIds) {
  var ids = parseActivityImageIds(imageIds).filter(function(id, index, list) {
    return list.indexOf(id) === index && /^[A-Za-z0-9_-]{10,}$/.test(id);
  }).slice(0, 10);
  if (!ids.length) return 0;

  // Never trash a photo that any saved report still references.
  var referenced = {};
  getSheetObjects('گزارش فعالیت‌ها').forEach(function(row) {
    parseActivityImageIds(row.imageIds).forEach(function(id) { referenced[id] = true; });
  });

  var trashed = 0;
  ids.forEach(function(id) {
    if (referenced[id]) return;
    try {
      var file = DriveApp.getFileById(id);
      if (!/^activity-/.test(String(file.getName() || ''))) return;
      var parents = file.getParents(), insideTargetFolder = false;
      while (parents.hasNext()) {
        if (parents.next().getId() === CFG.DRIVE_FOLDER_ID) { insideTargetFolder = true; break; }
      }
      if (!insideTargetFolder || file.isTrashed()) return;
      file.setTrashed(true);
      trashed++;
    } catch (e) {
      // One inaccessible item must not stop cleanup of the remaining uploads.
    }
  });
  return trashed;
}

function validateActivityPhotoFiles_(ids) {
  ids.forEach(function(id) {
    try {
      var file = DriveApp.getFileById(id);
      if (file.isTrashed() || !/^activity-/.test(String(file.getName() || ''))) {
        throw new Error('invalid');
      }
      var parents = file.getParents(), insideTargetFolder = false;
      while (parents.hasNext()) {
        if (parents.next().getId() === CFG.DRIVE_FOLDER_ID) { insideTargetFolder = true; break; }
      }
      if (!insideTargetFolder) throw new Error('invalid');
    } catch (e) {
      throw new Error('یکی از عکس‌ها در پوشهٔ گزارش‌های فعالیت ثبت نشده است؛ عکس‌ها را دوباره انتخاب و بارگذاری کن');
    }
  });
}

function saveActivityReport(p) {
  var title = String(p.title || '').trim();
  var description = String(p.description || '').trim();
  var date = String(p.date || '').trim();
  if (!title) throw new Error('عنوان گزارش اردو یا فعالیت را وارد کن');
  if (title.length > 160) throw new Error('عنوان گزارش نباید بیشتر از ۱۶۰ نویسه باشد');
  if (description.length > 6000) throw new Error('توضیحات گزارش بیش از حد طولانی است');
  if (date && !isValidIsoDate_(date)) throw new Error('تاریخ گزارش معتبر نیست');
  if (date && date > currentDate()) throw new Error('تاریخ گزارش فعالیت نمی‌تواند در آینده باشد');
  var ids = parseActivityImageIds(p.imageIds);
  ids = ids.filter(function(id, index){ return ids.indexOf(id) === index; });
  if (!ids.length) throw new Error('برای ثبت گزارش دست‌کم یک عکس انتخاب کن');
  if (ids.length > 10) throw new Error('هر گزارش حداکثر می‌تواند ۱۰ عکس داشته باشد');
  ids.forEach(function(id){
    if (!/^[A-Za-z0-9_-]{10,}$/.test(id)) throw new Error('شناسه یکی از عکس‌ها معتبر نیست');
  });
  var auth = requireToken(p.token, ['coach']);
  if (!auth.isMaster) requireCoachPermission(p.token, 'events');
  validateActivityPhotoFiles_(ids);
  var now = nowIso();
  var obj = {
    id: uid('ACT'),
    title: title,
    description: description,
    date: date,
    imageIds: JSON.stringify(ids),
    active: true,
    createdAt: now,
    updatedAt: now,
    createdBy: String(auth.subject || '')
  };
  getSheet('گزارش فعالیت‌ها').appendRow(rowToArray('گزارش فعالیت‌ها', obj));
  return { ok:true, id:obj.id, photoCount:ids.length };
}

function deleteActivityReport(id) {
  if (!id) throw new Error('شناسه گزارش مشخص نیست');
  var sheet = getSheet('گزارش فعالیت‌ها');
  var pos = findRow(sheet, 'id', id);
  if (!pos) throw new Error('گزارش فعالیت پیدا نشد یا قبلاً حذف شده است');
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  var imageColumn = headers.indexOf('imageIds');
  var imageIds = imageColumn >= 0 ? parseActivityImageIds(sheet.getRange(pos, imageColumn + 1).getValue()) : [];
  sheet.deleteRow(pos);
  var cleaned = cleanupUnusedActivityPhotos_(imageIds);
  return { ok:true, photosTrashed:cleaned };
}

/* -------------------------------------------------------------------------- */
/* Feedback                                                                   */
/* -------------------------------------------------------------------------- */

function submitFeedback(p) {
  var name = String(p.name || '').trim();
  var phone = normalizeIranDigits(String(p.phone || '').trim());
  var category = String(p.category || 'پیشنهاد').trim();
  var message = String(p.message || '').trim();

  if (!message) throw new Error('متن پیام خالی است');
  if (name.length > 100) throw new Error('نام نباید بیشتر از ۱۰۰ نویسه باشد');
  if (phone && !/^09\d{9}$/.test(phone)) throw new Error('شماره تماس نامعتبر است');
  if (['پیشنهاد','انتقاد','شکایت','سایر'].indexOf(category) < 0) category = 'سایر';
  if (message.length > 2000) throw new Error('متن پیام بیش از حد طولانی است');

  var id = uid('FDB'), created=nowIso(), member=null;
  if(p.token){try{var auth=requireToken(p.token,['member']);member=findMemberByPhone(auth.subject,true);}catch(ignore){member=null;}}
  getSheet('بازخوردها').appendRow([id,name,phone,category,message,'جدید',created,member?String(member.id):'',id,'[]',created]);
  return { ok: true, id: id, message: 'پیام با موفقیت ثبت شد' };
}

function listFeedbackRecords() {
  return getSheetObjects('بازخوردها').sort(byNewest).map(function(r) {
    return {
      id: String(r.id || ''),
      name: String(r.name || ''),
      phone: String(r.phone || ''),
      category: String(r.category || 'سایر'),
      message: String(r.message || ''),
      status: String(r.status || 'جدید'),
      createdAt: String(r.createdAt || ''),
      ticketId:String(r.ticketId||r.id||''),
      replies:parseTicketReplies_(r.replies),
      updatedAt:String(r.updatedAt||r.createdAt||'')
    };
  });
}

function setFeedbackStatus(p) {
  requireCoachPermission(p.token, 'feedback');
  var id = String(p.id || '').trim();
  var status = String(p.status || '').trim();
  if (['جدید', 'در حال بررسی', 'بررسی شد'].indexOf(status) < 0) throw new Error('وضعیت پیام نامعتبر است');
  var sheet = getSheet('بازخوردها');
  var rowNumber = findRow(sheet, 'id', id);
  if (!rowNumber) throw new Error('پیام پیدا نشد');
  var headers = sheet.getDataRange().getValues()[0].map(String);
  var statusIndex = headers.indexOf('status');
  if (statusIndex < 0) throw new Error('ستون وضعیت پیام پیدا نشد');
  sheet.getRange(rowNumber, statusIndex + 1).setValue(status);
  return { ok: true, id: id, status: status };
}

/* -------------------------------------------------------------------------- */
/* Camps / Registrations                                                      */
/* -------------------------------------------------------------------------- */

function campRegistrationCounts_() {
  var counts = {};
  getSheetObjects('ثبت‌نام‌ها').forEach(function(row) {
    var campId = String(row.campId || '').trim();
    var status = String(row.status || '').trim();
    if (!campId || status === 'رد شد' || status === 'لغو شد') return;
    counts[campId] = (counts[campId] || 0) + 1;
  });
  return counts;
}

function campRegistrationCount_(campId) {
  return Number(campRegistrationCounts_()[String(campId || '').trim()] || 0);
}

function listCamps() {
  var registrationCounts = campRegistrationCounts_();
  var sheet = getSheet('اردوها');
  var rows = getSheetObjects('اردوها');
  var today = currentDate();
  rows.forEach(function(r) {
    var deadline = String(r.registrationDeadline || '').trim();
    if (String(r.status) === 'active' && /^\d{4}-\d{2}-\d{2}$/.test(deadline) && deadline < today) {
      var pos = findRow(sheet, 'id', String(r.id || ''));
      if (pos) sheet.getRange(pos, HEADERS['اردوها'].indexOf('status') + 1).setValue('expired');
      r.status = 'expired';
    }
  });
  return rows.filter(function(r){ return String(r.status) === 'active'; }).map(function(r) {
    var id = String(r.id || '');
    var capacity = Number(r.capacity || 0);
    var registrationCount = Number(registrationCounts[id] || 0);
    return {
      id:id, title:String(r.title || ''), status:String(r.status || ''),
      cardNumber:String(r.cardNumber || ''), cost:Number(r.cost || 0),
      registrationDeadline:String(r.registrationDeadline || ''),
      capacity:capacity, registrationCount:registrationCount,
      isFull:capacity > 0 && registrationCount >= capacity
    };
  });
}

function saveCamp(p) {
  requireCoachPermission(p.token, 'events');
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var title = String(p.title || '').trim();
    var cardNumber = normalizeIranDigits(String(p.cardNumber || '')).replace(/[\s-]/g, '');
    var costText = normalizeIranDigits(String(p.cost == null ? '' : p.cost)).replace(/[\s,،٬]/g, '');
    var cost = Number(costText || 0);
    var capacityText = normalizeIranDigits(String(p.capacity == null ? '' : p.capacity)).replace(/[\s,،٬]/g, '');
    var capacity = capacityText === '' ? null : Number(capacityText);
    var deadline = String(p.registrationDeadline || '').trim();
    var id = String(p.id || '').trim();
    if (!title) throw new Error('نام اردو را وارد کن');
    if (title.length > 140) throw new Error('نام اردو نباید بیش از ۱۴۰ نویسه باشد');
    if (!isFinite(cost) || cost < 0 || cost > 10000000000) throw new Error('هزینه اردو معتبر نیست');
    if (cost > 0 && !/^\d{16,26}$/.test(cardNumber)) throw new Error('شماره کارت یا شبای مقصد را درست وارد کن');
    if (cost === 0) cardNumber = '';
    if (!isValidIsoDate_(deadline)) throw new Error('تاریخ پایان ثبت‌نام معتبر نیست');
    var today = currentDate();
    if (deadline < today) throw new Error('تاریخ پایان ثبت‌نام نمی‌تواند در گذشته باشد');
    if (deadline > addYearsToIsoDate_(today, 1)) throw new Error('مهلت ثبت‌نام اردو حداکثر تا یک سال آینده قابل تعیین است');
    var sheet = getSheet('اردوها');
    var pos = id ? findRow(sheet, 'id', id) : 0;
    if (id && !pos) throw new Error('اردو برای ویرایش پیدا نشد');
    var existing = pos ? getSheetObjects('اردوها').filter(function(r){return String(r.id) === id;})[0] : null;
    if (capacity === null) capacity = existing ? Number(existing.capacity || 0) : 0;
    if (!isFinite(capacity) || Math.floor(capacity) !== capacity || capacity < 0 || capacity > 100000) {
      throw new Error('ظرفیت باید یک عدد صحیح بین ۱ تا ۱۰۰٬۰۰۰ نفر باشد');
    }
    if (!existing && capacity < 1) throw new Error('ظرفیت اردو را به تعداد نفرات وارد کن');
    var registrationCount = existing ? campRegistrationCount_(id) : 0;
    if (capacity > 0 && registrationCount > capacity) throw new Error('ظرفیت جدید از تعداد ثبت‌نام‌های فعلی کمتر است');
    var camp = {
      id:id || uid('CAMP'), title:title, status:'active',
      createdAt:String(existing && existing.createdAt || nowIso()),
      cardNumber:cardNumber, cost:cost, registrationDeadline:deadline, capacity:capacity
    };
    var values = rowToArray('اردوها', camp);
    if (pos) sheet.getRange(pos, 1, 1, values.length).setValues([values]);
    else sheet.appendRow(values);
    return {ok:true, item:camp};
  } finally {
    lock.releaseLock();
  }
}
function deleteCamp(p) {
  requireCoachPermission(p.token, 'events');
  var id = String(p.id || '').trim();
  var sheet = getSheet('اردوها');
  var pos = findRow(sheet, 'id', id);
  if (!id || !pos) throw new Error('اردو پیدا نشد');
  sheet.getRange(pos, HEADERS['اردوها'].indexOf('status') + 1).setValue('inactive');
  return {ok:true, id:id};
}

function uploadCampReceipt(p) {
  var id = String(p.registrationId || '').trim();
  var uploadToken = String(p.receiptUploadToken || '').trim();
  if (!id || !uploadToken) throw new Error('اطلاعات امن ارسال رسید ناقص است؛ با تازه‌سازی صفحه دوباره تلاش کن');
  var sheet = getSheet('ثبت‌نام‌ها');
  var pos = findRow(sheet, 'id', id);
  if (!pos) throw new Error('درخواست ثبت‌نام پیدا نشد');
  var width = HEADERS['ثبت‌نام‌ها'].length;
  var values = sheet.getRange(pos, 1, 1, width).getValues()[0];
  var statusIndex = HEADERS['ثبت‌نام‌ها'].indexOf('status');
  var tokenIndex = HEADERS['ثبت‌نام‌ها'].indexOf('receiptUploadToken');
  if (tokenIndex < 0 || String(values[tokenIndex] || '') !== uploadToken) throw new Error('اجازهٔ ارسال رسید برای این ثبت‌نام معتبر نیست');
  var receiptIndex = HEADERS['ثبت‌نام‌ها'].indexOf('receiptPhotoUrl');
  var payIndex = HEADERS['ثبت‌نام‌ها'].indexOf('paymentStatus');
  var updatedIndex = HEADERS['ثبت‌نام‌ها'].indexOf('updatedAt');
  if (String(values[statusIndex] || '') !== 'در انتظار تایید') throw new Error('این ثبت‌نام دیگر منتظر پرداخت نیست');
  var receiptBase64 = String(p.receiptBase64 || '');
  var mime = String(p.receiptMimeType || 'image/jpeg').toLowerCase();
  if (!receiptBase64) throw new Error('عکس رسید کارت‌به‌کارت را انتخاب کن');
  var uploaded = uploadConsentPhotoPrivate(receiptBase64, mime, 'registration-payment-' + Date.now());
  values[receiptIndex] = uploaded.url;
  values[tokenIndex] = ''; // مجوز یک‌بارمصرف است؛ پس از ثبت رسید فوراً باطل می‌شود.
  values[payIndex] = 'در انتظار تایید رسید';
  values[updatedIndex] = nowIso();
  sheet.getRange(pos, 1, 1, width).setValues([values]);
  return {ok:true, status:'در انتظار تایید رسید'};
}

function setCampPaymentStatus(p) {
  var paymentAuth = requireToken(p.token, ['coach', 'camp']);
  if (paymentAuth.role === 'coach') requireCoachPermission(p.token, 'registrations');
  var id = String(p.id || '').trim();
  var nextStatus = String(p.status || '').trim();
  if (['تایید پرداخت', 'رد پرداخت'].indexOf(nextStatus) < 0) throw new Error('وضعیت رسید معتبر نیست');
  var sheet = getSheet('ثبت‌نام‌ها');
  var pos = findRow(sheet, 'id', id);
  if (!pos) throw new Error('ثبت‌نام اردو پیدا نشد');
  var width = HEADERS['ثبت‌نام‌ها'].length;
  var values = sheet.getRange(pos, 1, 1, width).getValues()[0];
  var receiptIndex = HEADERS['ثبت‌نام‌ها'].indexOf('receiptPhotoUrl');
  var paymentIndex = HEADERS['ثبت‌نام‌ها'].indexOf('paymentStatus');
  var updatedIndex = HEADERS['ثبت‌نام‌ها'].indexOf('updatedAt');
  if (!values[receiptIndex]) throw new Error('برای این ثبت‌نام رسیدی ارسال نشده است');
  values[paymentIndex] = nextStatus;
  values[updatedIndex] = nowIso();
  sheet.getRange(pos, 1, 1, width).setValues([values]);
  if (nextStatus === 'تایید پرداخت') {
    setRegistrationStatus({token:p.token, id:id, status:'تایید شد'});
  }
  return {ok:true, id:id, paymentStatus:nextStatus};
}

function listCampPaymentReceipts_() {
  var camps = {};
  getSheetObjects('اردوها').forEach(function(c) {
    camps[String(c.id || '')] = {title:String(c.title || ''), cost:Number(c.cost || 0)};
  });
  return getSheetObjects('ثبت‌نام‌ها').filter(function(r) {
    var camp = camps[String(r.campId || '')];
    return camp && camp.cost > 0 && String(r.status || '') !== 'رد شد' &&
      String(r.paymentStatus || '') !== 'تایید پرداخت';
  }).map(function(r) {
    var camp = camps[String(r.campId || '')] || {};
    return {
      id:String(r.id || ''), campId:String(r.campId || ''),
      campTitle:String(camp.title || ''), campCost:Number(camp.cost || 0),
      firstName:String(r.firstName || ''), lastName:String(r.lastName || ''),
      phone:String(r.phone || ''), status:String(r.status || ''),
      paymentStatus:String(r.paymentStatus || 'منتظر ارسال رسید'),
      receiptPhotoUrl:String(r.receiptPhotoUrl || ''), createdAt:String(r.createdAt || '')
    };
  }).sort(function(a,b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
}

function registerCamp(p) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var campId = String(p.campId || '').trim();
    var activeCamp = listCamps().filter(function(camp){ return String(camp.id) === campId; })[0];
    var firstName = String(p.firstName || '').trim();
    var lastName = String(p.lastName || '').trim();
    var fatherName = String(p.fatherName || '').trim();
    var phone = normalizeIranMobile_(p.phone || '');
    var fatherPhone = normalizeIranMobile_(p.fatherPhone || '');
    var nationalCode = normalizeIranDigits(String(p.nationalCode || '')).replace(/\s+/g, '');
    if (!campId) throw new Error('اردو انتخاب نشده');
    if (!activeCamp) throw new Error('این اردو دیگر فعال نیست یا مهلت ثبت‌نام آن تمام شده؛ صفحه را تازه‌سازی کن');
    if (!firstName || !lastName || !fatherName) throw new Error('اطلاعات ناقص است');
    if (!/^09\d{9}$/.test(phone)) throw new Error('شماره همراه نامعتبر است');
    if (!/^09\d{9}$/.test(fatherPhone)) throw new Error('شماره همراه پدر نامعتبر است');
    if (nationalCode && !/^\d{10}$/.test(nationalCode)) throw new Error('کد ملی باید ۱۰ رقم باشد');

    var capacity = Number(activeCamp.capacity || 0);
    if (capacity < 1) throw new Error('ظرفیت این اردو هنوز تعیین نشده است؛ مسئول اردو باید ابتدا ظرفیت را ثبت کند');
    var registrationCount = campRegistrationCount_(campId);
    if (registrationCount >= capacity) throw new Error('ظرفیت این اردو تکمیل شده است؛ ثبت‌نام جدید پذیرفته نمی‌شود');
    if (!p.photoBase64) throw new Error('عکس رضایت‌نامه پدر الزامی است');

    var uploaded = uploadConsentPhotoPrivate(
      String(p.photoBase64),
      String(p.photoMimeType || 'image/jpeg'),
      'registration-' + Date.now()
    );
    var receiptUploadToken = Utilities.getUuid() + '-' + Utilities.getUuid();
    var row = {
      id: uid('REG'),
      campId: campId,
      firstName: firstName,
      lastName: lastName,
      fatherName: fatherName,
      fatherPhone: fatherPhone,
      phone: phone,
      nationalCode: nationalCode,
      photoUrl: uploaded.url,
      status: 'در انتظار تایید',
      createdAt: nowIso(),
      updatedAt: nowIso(),
      receiptPhotoUrl: '',
      paymentStatus: Number(activeCamp.cost || 0) > 0 ? 'منتظر ارسال رسید' : 'پرداخت لازم نیست',
      receiptUploadToken: Number(activeCamp.cost || 0) > 0 ? receiptUploadToken : ''
    };
    getSheet('ثبت‌نام‌ها').appendRow(rowToArray('ثبت‌نام‌ها', row));
    return {
      ok:true, id:row.id, status:row.status,
      receiptUploadToken: Number(activeCamp.cost || 0) > 0 ? receiptUploadToken : '',
      camp:{
        id:activeCamp.id, title:activeCamp.title, cardNumber:activeCamp.cardNumber,
        cost:activeCamp.cost, registrationDeadline:activeCamp.registrationDeadline,
        capacity:capacity, registrationCount:registrationCount + 1
      }
    };
  } finally {
    lock.releaseLock();
  }
}
function getRegistrationPhoto(p) {
  var isReceiptRequest = String(p.type || '') === 'receipt';
  var photoAuth = requireToken(p.token, isReceiptRequest ? ['coach', 'camp'] : ['coach']);
  if (photoAuth.role === 'coach') requireCoachPermission(p.token, 'registrations');
  if (photoAuth.role === 'camp' && !isReceiptRequest) throw new Error('مسئول اردو فقط به رسید پرداخت دسترسی دارد');
  var registrationId = String(p.id || '').trim();
  if (!registrationId) throw new Error('شناسهٔ ثبت‌نام مشخص نیست');
  var registration = getSheetObjects('ثبت‌نام‌ها').filter(function(row) {
    return String(row.id || '') === registrationId;
  })[0];
  if (!registration) throw new Error('ثبت‌نام پیدا نشد');
  var isReceipt = isReceiptRequest;
  var url = String((isReceipt ? registration.receiptPhotoUrl : registration.photoUrl) || '');
  var match = /[?&]id=([A-Za-z0-9_-]{10,})/.exec(url);
  if (!match) throw new Error(isReceipt ? 'برای این ثبت‌نام رسید پرداختی ثبت نشده است' : 'برای این ثبت‌نام عکس رضایت‌نامه‌ای ثبت نشده است');
  var file;
  try { file = DriveApp.getFileById(match[1]); }
  catch (e) { throw new Error('فایل رضایت‌نامه پیدا نشد یا دسترسی به آن ممکن نیست'); }
  var expectedFileName = isReceipt ? /^registration-payment-/i : /^registration-/i;
  if (file.isTrashed() || !expectedFileName.test(String(file.getName() || ''))) {
    throw new Error(isReceipt ? 'فایل به‌عنوان رسید پرداخت قابل تأیید نیست' : 'فایل به‌عنوان عکس رضایت‌نامه قابل تأیید نیست');
  }
  var parents = file.getParents(), insideTargetFolder = false;
  while (parents.hasNext()) {
    if (parents.next().getId() === CFG.DRIVE_FOLDER_ID) { insideTargetFolder = true; break; }
  }
  if (!insideTargetFolder) throw new Error('فایل در پوشهٔ خصوصی رضایت‌نامه‌ها نیست');
  try {
    file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    if (file.getSharingAccess() !== DriveApp.Access.PRIVATE) throw new Error('PRIVATE_ACCESS_NOT_CONFIRMED');
  } catch (e) {
    throw new Error('نشد دسترسی عمومی این رضایت‌نامه را بست؛ اشتراک‌گذاری فایل را در Google Drive بررسی کن');
  }
  var blob = file.getBlob();
  var bytes = blob.getBytes();
  if (!bytes || !bytes.length || bytes.length > 5 * 1024 * 1024) throw new Error('حجم فایل رضایت‌نامه برای نمایش بیش از حد مجاز است');
  return {
    ok:true,
    mimeType:String(blob.getContentType() || 'image/jpeg'),
    base64:Utilities.base64Encode(bytes)
  };
}

function setRegistrationStatus(p) {
  var id = String(p.id || '');
  var status = String(p.status || '');
  if (['تایید شد','رد شد'].indexOf(status) < 0) throw new Error('وضعیت نامعتبر');

  var sheet = getSheet('ثبت‌نام‌ها');
  var pos = findRow(sheet, 'id', id);
  if (!pos) throw new Error('ثبت‌نام پیدا نشد');
  if (status === 'تایید شد') {
    var regBeforeApproval = getSheetObjects('ثبت‌نام‌ها').filter(function(r){return String(r.id) === id;})[0];
    var campBeforeApproval = getSheetObjects('اردوها').filter(function(c){return String(c.id) === String(regBeforeApproval && regBeforeApproval.campId || '');})[0];
    if (campBeforeApproval && Number(campBeforeApproval.cost || 0) > 0 &&
        (!regBeforeApproval.receiptPhotoUrl || String(regBeforeApproval.paymentStatus || '') !== 'تایید پرداخت')) {
      throw new Error('برای تأیید این اردو ابتدا رسید کارت‌به‌کارت را بررسی و تأیید کن');
    }
  }

  var width = HEADERS['ثبت‌نام‌ها'].length;
  var values = sheet.getRange(pos, 1, 1, width).getValues()[0];
  var statusIndex = HEADERS['ثبت‌نام‌ها'].indexOf('status');
  var updatedIndex = HEADERS['ثبت‌نام‌ها'].indexOf('updatedAt');
  var phoneIndex = HEADERS['ثبت‌نام‌ها'].indexOf('phone');
  values[statusIndex] = status;
  values[updatedIndex] = nowIso();
  sheet.getRange(pos, 1, 1, width).setValues([values]);

  if (status === 'تایید شد') {
    var phone = String(values[phoneIndex] || '');
    if (!findMemberByPhone(phone, true)) {
      addMemberInternal({
        firstName: values[2],
        lastName: values[3],
        phone: phone,
        active: true
      });
    } else {
      reactivateMember(phone);
    }
  }

  return { ok: true };
}

function reactivateMember(phone) {
  var sheet = getSheet('اعضا');
  var rows = sheet.getDataRange().getValues();
  for (var i=1;i<rows.length;i++){
    if (String(rows[i][4]) === String(phone)) {
      rows[i][8] = true;
      sheet.getRange(i+1,1,1,rows[i].length).setValues([rows[i]]);
      return;
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Attendance                                                                 */
/* -------------------------------------------------------------------------- */

function attendanceDateKey_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, CFG.TIMEZONE, 'yyyy-MM-dd');
  }
  var text = String(value == null ? '' : value).trim();
  var iso = /^(\d{4}-\d{2}-\d{2})/.exec(text);
  if (iso) return iso[1];
  if (!text) return '';
  var parsed = new Date(text);
  if (isNaN(parsed.getTime())) return '';
  return Utilities.formatDate(parsed, CFG.TIMEZONE, 'yyyy-MM-dd');
}

function attendanceForDate(date) {
  return getSheetObjects('حضورغیاب')
    .filter(function(r){ return attendanceDateKey_(r.date) === String(date); })
    .map(function(r){
      return {
        memberId: r.memberId,
        memberName: r.memberName,
        prayer: String(r.prayer || 'maghrib'),
        status: r.status,
        note: r.note
      };
    });
}

function normalizeAttendanceSearchText_(value) {
  return String(value == null ? '' : value).toLowerCase()
    .replace(/[۰-۹]/g, function(c) { return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)); })
    .replace(/[٠-٩]/g, function(c) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)); })
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\u200c\u200e\u200f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function attendanceForMonth(month) {
  return getSheetObjects('حضورغیاب')
    .filter(function(r){ return attendanceDateKey_(r.date).indexOf(month) === 0; })
    .sort(function(a,b){ return String(a.date).localeCompare(String(b.date)); })
    .map(function(r){
      return {
        date: attendanceDateKey_(r.date),
        memberId: r.memberId,
        memberName: r.memberName,
        prayer: String(r.prayer || 'maghrib'),
        status: r.status,
        note: r.note
      };
    });
}


function attendanceTrend_() {
  var today = currentDate();
  var anchor = new Date(today + 'T12:00:00Z');
  var days = [];
  for (var offset = 7; offset >= 0; offset--) {
    var date = new Date(anchor.getTime() - offset * 86400000);
    var key = Utilities.formatDate(date, 'GMT', 'yyyy-MM-dd');
    days.push({date:key, present:0, excused:0, absent:0, recorded:false});
  }
  var byDate = {};
  days.forEach(function(d){byDate[d.date] = d;});
  getSheetObjects('حضورغیاب').forEach(function(row) {
    var key = attendanceDateKey_(row.date);
    if (!byDate[key]) return;
    byDate[key].recorded = true;
    var status = String(row.status || '').trim();
    if (status === 'حاضر') byDate[key].present++;
    else if (status === 'موجه') byDate[key].excused++;
    else if (status === 'غیبت' || status === 'غایب') byDate[key].absent++;
  });
  return days;
}

function hasAttendanceDate(date) {
  var rows = getSheetObjects('حضورغیاب');
  return rows.some(function(r){ return attendanceDateKey_(r.date) === String(date); });
}

function saveAttendanceBatch(p) {
  var official = requireToken(p.token, ['attendance']);
  var date = String(p.date || currentDate());
  if (date !== currentDate()) throw new Error('ثبت حضور فقط برای امروز مجاز است');
  var records = Array.isArray(p.records) ? p.records : [];
  if (!records.length) throw new Error('رکوردی برای ذخیره وجود ندارد');
  if (records.length > 1000) throw new Error('تعداد رکوردهای حضور بیش از حد مجاز است');

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    // ثبت مجدد در همان روز مجاز است؛ رکورد هر عضو به‌روزرسانی می‌شود تا ردیف تکراری ساخته نشود.

    var sheet = getSheet('حضورغیاب');
    var activeMembers = getSheetObjects('اعضا').filter(function(m) { return truthy(m.active); });
    if (records.length !== activeMembers.length * 2) throw new Error('برای هر عضو فعال باید وضعیت نماز مغرب و نماز عشاء جداگانه ثبت شود');
    var memberById = {};
    activeMembers.forEach(function(m) { memberById[String(m.id)] = m; });
    var seen = {};
    var now = nowIso();
    var values = [];
    var validStatuses = ['حاضر', 'موجه', 'غیبت'];
    var validPrayers = ['maghrib', 'isha'];

    records.forEach(function(r) {
      if (!r || typeof r !== 'object') throw new Error('یکی از رکوردهای حضور نامعتبر است');
      var memberId = String(r.memberId || '').trim();
      if (!memberId || !memberById[memberId]) throw new Error('یکی از اعضا پیدا نشد یا غیرفعال است؛ فهرست را تازه‌سازی کن');
      var prayer = String(r.prayer || '').trim();
      if (validPrayers.indexOf(prayer) < 0) throw new Error('نماز انتخاب‌شده برای یکی از رکوردها معتبر نیست');
      var uniqueKey = memberId + '|' + prayer;
      if (seen[uniqueKey]) throw new Error('برای یک عضو و یک نماز بیش از یک وضعیت ارسال شده است');
      seen[uniqueKey] = true;
      var status = String(r.status || '').trim();
      if (validStatuses.indexOf(status) < 0) throw new Error('وضعیت حضور یکی از اعضا معتبر نیست');
      var note = String(r.note || '').trim();
      if (note.length > 500) throw new Error('یادداشت حضور نباید بیشتر از ۵۰۰ نویسه باشد');
      var member = memberById[memberId];
      var recordName = String(member.name || [member.firstName, member.lastName].filter(Boolean).join(' ') || 'عضو').trim();
      values.push([date, memberId, recordName, prayer, status, note, official.subject, now]);
    });

    if (!values.length) throw new Error('رکورد معتبر وجود ندارد');
    var existingData = sheet.getDataRange().getValues();
    var headers = existingData.length ? existingData[0].map(String) : [];
    var dateCol = headers.indexOf('date'), memberCol = headers.indexOf('memberId'), prayerCol = headers.indexOf('prayer'), existingRows = {}, duplicateRows = [];
    // Compare normalized dates: Sheets may return a Date object, not the ISO string sent by the client.
    for (var er = 1; er < existingData.length; er++) {
      if (attendanceDateKey_(existingData[er][dateCol]) !== date) continue;
      var existingMemberId = String(existingData[er][memberCol] || '').trim();
      if (!existingMemberId) continue;
      // Old rows without a prayer value are preserved as Maghrib records.
      var existingPrayer = prayerCol >= 0 ? String(existingData[er][prayerCol] || 'maghrib').trim() : 'maghrib';
      var existingKey = existingMemberId + '|' + existingPrayer;
      if (existingRows[existingKey] === undefined) existingRows[existingKey] = er + 1;
      else duplicateRows.push(er + 1);
    }
    var added = 0, updated = 0;
    values.forEach(function(row) {
      var rowNumber = existingRows[String(row[1]) + '|' + String(row[3])];
      if (rowNumber) { sheet.getRange(rowNumber, 1, 1, 8).setValues([row]); updated++; }
      else { sheet.appendRow(row); added++; }
    });
    // Remove any duplicate legacy rows for this date/member, keeping the first row updated above.
    duplicateRows.sort(function(a,b){return b-a;}).forEach(function(rowNumber){sheet.deleteRow(rowNumber);});
    return { ok:true, locked:true, count:values.length, added:added, updated:updated, duplicatesRemoved:duplicateRows.length };
  } finally {
    lock.releaseLock();
  }
}

/* -------------------------------------------------------------------------- */
/* Supervision                                                                */
/* -------------------------------------------------------------------------- */

function saveWarning(p) {
  var auth = requireToken(p.token, ['supervision']);
  var responsibility = String(p.responsibility || '').trim();
  var memberId = String(p.memberId || '').trim();
  var memberName = String(p.memberName || responsibility).trim();
  var reason = String(p.reason || '').trim();
  var allowedResponsibilities = ['مسئول PS5','مسئول سیستم صوتی','مسئول خرید','مسئول مسجد','مسئول کانون','مسئول هیئت','مسئول مکبری','مسئول آشپزخانه','مسئول تدارکات','مسئول هماهنگی','مسئول رسانه','مسئول اتاق رسانه','مسئول ورزش','مسئول VR','مسئول عکاسی','مسئول حضور و غیاب'];

  if (allowedResponsibilities.indexOf(responsibility) < 0) throw new Error('از فهرست مسئولیت‌های تعریف‌شدهٔ مسجد انتخاب کن');
  if (!reason) throw new Error('دلیل اخطار الزامی است');
  if (responsibility.length > 100) throw new Error('مسئولیت نباید بیشتر از ۱۰۰ نویسه باشد');
  if (memberName.length > 120) throw new Error('نام مسئول بیش از حد طولانی است');
  if (reason.length > 300) throw new Error('دلیل اخطار نباید بیشتر از ۳۰۰ نویسه باشد');
  var sheet = getSheet('اخطارها');
  sheet.appendRow([
    currentDate(),
    responsibility,
    memberId,
    memberName,
    reason,
    auth.subject,
    nowIso()
  ]);

  return { ok:true };
}

function warningsForMonth(month) {
  return getSheetObjects('اخطارها')
    .filter(function(r){ return String(r.date).indexOf(month) === 0; })
    .sort(function(a,b){ return String(a.date).localeCompare(String(b.date)); })
    .map(function(r){
      return {
        date:r.date,
        responsibility:r.responsibility,
        memberId:r.memberId,
        memberName:r.memberName,
        reason:r.reason
      };
    });
}

/* -------------------------------------------------------------------------- */
/* Dashboard                                                                  */
/* -------------------------------------------------------------------------- */

function getRecentSiteMembers_() {
  return getSheetObjects('اعضا')
    .filter(function(r){ return truthy(r.active); })
    .sort(function(a,b){ return String(b.createdAt||'').localeCompare(String(a.createdAt||'')); })
    .slice(0,20)
    .map(function(r){ return {id:String(r.id||''),name:String(r.name||((r.firstName||'')+' '+(r.lastName||'')).trim()),phone:String(r.phone||''),createdAt:String(r.createdAt||'')}; });
}
function getPendingRingRegistrations_() {
  return ensureRingRegistrationMemberIdentity_()
    .filter(function(r){ return String(r.status||'در انتظار تایید') === 'در انتظار تایید'; })
    .sort(function(a,b){ return String(a.createdAt||'').localeCompare(String(b.createdAt||'')); })
    .map(function(r){ return {id:String(r.id||''),memberId:String(r.memberId||''),firstName:String(r.firstName||''),lastName:String(r.lastName||''),phone:String(r.phone||''),nationalCode:String(r.nationalCode||''),birthDate:ringRegistrationDate(r.birthDate),fatherName:String(r.fatherName||''),fatherPhone:String(r.fatherPhone||''),address:String(r.address||''),school:String(r.school||''),grade:String(r.grade||''),guardianName:String(r.guardianName||''),emergencyPhone:String(r.emergencyPhone||''),status:String(r.status||'در انتظار تایید'),createdAt:String(r.createdAt||'')}; });
}

function dashboardData(auth) {
  var month = currentMonth();
  var today = currentDate();
  var regs = getSheetObjects('ثبت‌نام‌ها');
  var pending = regs.filter(function(r){ return String(r.status) === 'در انتظار تایید'; }).length;
  var attendance = attendanceForMonth(month);
  var warnings = warningsForMonth(month);
  var todayAttendance = attendance.filter(function(r){ return r.date === today; });
  var presentToday = todayAttendance.filter(function(r){ return String(r.status || '') === 'حاضر'; }).length;
  var campRows = getSheetObjects('اردوها');
  var adminRegistrations = regs.sort(byNewest).slice(0, 50).map(function(r) {
    var camp = campRows.filter(function(c){ return String(c.id) === String(r.campId || ''); })[0] || {};
    var item = Object.assign({}, r);
    item.campTitle = String(camp.title || 'اردوی حذف‌شده');
    item.campCost = Number(camp.cost || 0);
    return item;
  });

  return {
    ok:true,
    month:month,
    today:today,
    attendanceTrend:attendanceTrend_(),
    stats:{
      activeMembers:listActiveMembers().length,
      pendingRegistrations:pending,
      todayAttendance:presentToday,
      monthWarnings:warnings.length
    },
    events:(!auth || auth.isMaster || auth.permissions.events) ? listEventsPublic() : [],
    recentMembers:(!auth || auth.isMaster || auth.permissions.registrations) ? getRecentSiteMembers_() : [],
    ringRegistrations:[], // درخواست‌های مسجد فقط در فضای اختصاصی مسئول همان مسجد نمایش داده می‌شوند.
    registrations:(!auth || auth.isMaster || auth.permissions.registrations) ? adminRegistrations : [],
    attendance:(!auth || auth.isMaster || auth.permissions.reports) ? attendance : [],
    warnings:(!auth || auth.isMaster || auth.permissions.reports) ? warnings : [],
    prize:(!auth || auth.isMaster || auth.permissions.game) ? (getSetting('gamePrize') || CFG.DEFAULT_GAME_PRIZE) : '',
    leaderboard:leaderboardForWeek(currentWeekKey()),
    previousWinner:previousWinner()
  };
}

/* -------------------------------------------------------------------------- */
/* Game                                                                       */
/* -------------------------------------------------------------------------- */

function saveGamePrize(prize) {
  var value = prize || CFG.DEFAULT_GAME_PRIZE;
  setSetting('gamePrize', value);
  return { ok:true, prize:value };
}

function ensureLifetimeGameRecords() {
  var memberSheet = getSheet('اعضا');
  var gameRows = getSheetObjects('بازی');
  if (!gameRows.length) return;

  var members = getSheetObjects('اعضا');
  var bestById = {};
  members.forEach(function(m){ bestById[String(m.id)] = Number(m.bestScore || 0); });

  gameRows.forEach(function(g){
    var score = Number(g.score || 0);
    if (score <= 0) return;
    var memberId = String(g.memberId || '');
    if (memberId && bestById[memberId] !== undefined) {
      if (score > bestById[memberId]) bestById[memberId] = score;
      return;
    }

    // برای رکوردهای قدیمی که memberId نداشتند، فقط در صورت تطبیق یکتای نام تلاش می‌کنیم.
    var playerName = String(g.playerName || '').trim();
    if (!playerName) return;
    var matches = members.filter(function(m){
      return String(m.nickname || '').trim() === playerName || String(m.name || '').trim() === playerName;
    });
    if (matches.length === 1) {
      var id = String(matches[0].id);
      if (score > (bestById[id] || 0)) bestById[id] = score;
    }
  });

  var rows = memberSheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    var id = String(rows[i][0] || '');
    if (!id || bestById[id] === undefined) continue;
    var current = Number(rows[i][7] || 0);
    if (bestById[id] > current) {
      rows[i][7] = bestById[id];
      memberSheet.getRange(i + 1, 1, 1, rows[i].length).setValues([rows[i]]);
    }
  }
}

var GAME_COSMETICS_ = {
  hat_soldier:{id:'hat_soldier',category:'hat',name:'کلاه سربازی',price:2000},
  hat_police:{id:'hat_police',category:'hat',name:'کلاه پلیس',price:3500},
  hat_winter:{id:'hat_winter',category:'hat',name:'کلاه زمستانی',price:1500},
  hat_crown:{id:'hat_crown',category:'hat',name:'تاج طلایی',price:8000},
  hat_party:{id:'hat_party',category:'hat',name:'کلاه جشن',price:1200},
  hat_cowboy:{id:'hat_cowboy',category:'hat',name:'کلاه کابویی',price:2800},
  hat_tophat:{id:'hat_tophat',category:'hat',name:'کلاه سیلندری',price:4200},
  hat_chef:{id:'hat_chef',category:'hat',name:'کلاه سرآشپز',price:2400},
  hat_pirate:{id:'hat_pirate',category:'hat',name:'کلاه دزد دریایی',price:6500},
  hat_wizard:{id:'hat_wizard',category:'hat',name:'کلاه جادوگر',price:9000},
  hat_grad:{id:'hat_grad',category:'hat',name:'کلاه فارغ‌التحصیلی',price:5000},
  hat_beanie:{id:'hat_beanie',category:'hat',name:'بینی بافتنی',price:1800},
  hat_headphones:{id:'hat_headphones',category:'hat',name:'هدفون گیمر',price:7500},
  hat_royal:{id:'hat_royal',category:'hat',name:'تاج یاقوتی',price:18000},
  hat_halo:{id:'hat_halo',category:'hat',name:'هاله نورانی',price:22000},
  hat_flower:{id:'hat_flower',category:'hat',name:'تاج گل بهاری',price:6000},
  hat_ninja:{id:'hat_ninja',category:'hat',name:'هدبند نینجا',price:8500},
  hat_astronaut:{id:'hat_astronaut',category:'hat',name:'کلاه فضانوردی',price:25000},
  hat_detective:{id:'hat_detective',category:'hat',name:'کلاه کارآگاهی',price:5500},
  hat_rainbow:{id:'hat_rainbow',category:'hat',name:'کلاه رنگین‌کمانی',price:12000},
  outfit_scout:{id:'outfit_scout',category:'outfit',name:'لباس پیشاهنگی',price:3000},
  outfit_winter:{id:'outfit_winter',category:'outfit',name:'پالتوی زمستانی',price:2500},
  outfit_royal:{id:'outfit_royal',category:'outfit',name:'لباس سلطنتی',price:10000},
  outfit_hoodie:{id:'outfit_hoodie',category:'outfit',name:'هودی خیابانی',price:4500},
  outfit_sport:{id:'outfit_sport',category:'outfit',name:'لباس ورزشی',price:5000},
  outfit_astronaut:{id:'outfit_astronaut',category:'outfit',name:'لباس فضانوردی',price:28000},
  outfit_ninja:{id:'outfit_ninja',category:'outfit',name:'لباس نینجا',price:16000},
  outfit_firefighter:{id:'outfit_firefighter',category:'outfit',name:'لباس آتش‌نشان',price:12000},
  outfit_pirate:{id:'outfit_pirate',category:'outfit',name:'لباس دزد دریایی',price:14000},
  outfit_tuxedo:{id:'outfit_tuxedo',category:'outfit',name:'کت‌وشلوار رسمی',price:20000},
  outfit_rainbow:{id:'outfit_rainbow',category:'outfit',name:'لباس رنگین‌کمانی',price:24000},
  outfit_galaxy:{id:'outfit_galaxy',category:'outfit',name:'لباس کهکشانی',price:45000},
  outfit_gold:{id:'outfit_gold',category:'outfit',name:'لباس طلای ناب',price:50000}
};
function gameWalletRow_(memberId,create) {
  var sheet=getSheet('کیف پول بازی'), rows=getSheetObjects('کیف پول بازی');
  for(var i=0;i<rows.length;i++) if(String(rows[i].memberId)===String(memberId)) return {row:i+2,item:rows[i],sheet:sheet};
  if(!create)return {row:0,item:null,sheet:sheet};
  var item={memberId:String(memberId),coins:0,owned:'[]',equippedHat:'',equippedOutfit:'',runs:'[]',updatedAt:nowIso()};
  sheet.appendRow(rowToArray('کیف پول بازی',item));
  return {row:sheet.getLastRow(),item:item,sheet:sheet};
}
function saveGameWallet_(wallet) {
  wallet.item.updatedAt=nowIso();
  wallet.sheet.getRange(wallet.row,1,1,HEADERS['کیف پول بازی'].length).setValues([rowToArray('کیف پول بازی',wallet.item)]);
}
function walletPublic_(item) {
  item=item||{coins:0,owned:'[]',equippedHat:'',equippedOutfit:''};
  var owned=[];try{owned=JSON.parse(String(item.owned||'[]'));}catch(e){owned=[];}
  return {coins:Math.max(0,Number(item.coins||0)),owned:owned,equippedHat:String(item.equippedHat||''),equippedOutfit:String(item.equippedOutfit||''),catalog:Object.keys(GAME_COSMETICS_).map(function(k){return GAME_COSMETICS_[k];})};
}
function getGameWallet_(p) {
  var auth=requireToken(p.token,['member']),member=findMemberByPhone(auth.subject,true);
  if(!member||!truthy(member.active))throw new Error('حساب عضو پیدا نشد یا غیرفعال است');
  var wallet=gameWalletRow_(member.id,true);
  return {ok:true,wallet:walletPublic_(wallet.item)};
}
function saveCampConsentUrl_(p) {
  requireCoachPermission(p.token,'events');
  var url=String(p.url||'').trim();
  if(url && !/^https?:\/\//i.test(url))throw new Error('لینک باید با https:// یا http:// شروع شود');
  if(url.length>1000)throw new Error('لینک بیش از حد طولانی است');
  setSetting('campConsentUrl',url);
  return {ok:true,url:url};
}
function buyGameCosmetic_(p) {
  var auth=requireToken(p.token,['member']),member=findMemberByPhone(auth.subject,true);
  if(!member||!truthy(member.active))throw new Error('حساب عضو پیدا نشد یا غیرفعال است');
  var id=String(p.id||''),item=GAME_COSMETICS_[id];
  if(!item)throw new Error('این وسیله تزئینی وجود ندارد');
  var lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    var wallet=gameWalletRow_(member.id,true),owned=[];
    try{owned=JSON.parse(String(wallet.item.owned||'[]'));}catch(e){owned=[];}
    if(owned.indexOf(id)>=0)return {ok:true,wallet:walletPublic_(wallet.item),alreadyOwned:true};
    var coins=Math.max(0,Number(wallet.item.coins||0));
    if(coins<item.price)throw new Error('سکه کافی نداری؛ از عبور از موانع سکه جمع کن');
    wallet.item.coins=coins-item.price;owned.push(id);wallet.item.owned=JSON.stringify(owned);
    saveGameWallet_(wallet);
    return {ok:true,wallet:walletPublic_(wallet.item)};
  }finally{lock.releaseLock();}
}
function equipGameCosmetic_(p) {
  var auth=requireToken(p.token,['member']),member=findMemberByPhone(auth.subject,true);
  if(!member||!truthy(member.active))throw new Error('حساب عضو پیدا نشد یا غیرفعال است');
  var id=String(p.id||''),slot=String(p.slot||''),item=GAME_COSMETICS_[id];
  if(!item||['hat','outfit'].indexOf(slot)<0||item.category!==slot)throw new Error('انتخاب تزئینی معتبر نیست');
  var lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    var wallet=gameWalletRow_(member.id,true),owned=[];
    try{owned=JSON.parse(String(wallet.item.owned||'[]'));}catch(e){owned=[];}
    if(owned.indexOf(id)<0)throw new Error('ابتدا این وسیله را با سکه بخر');
    if(slot==='hat')wallet.item.equippedHat=id;else wallet.item.equippedOutfit=id;
    saveGameWallet_(wallet);return {ok:true,wallet:walletPublic_(wallet.item)};
  }finally{lock.releaseLock();}
}
function startGameRun_(p) {
  var auth = requireToken(p.token, ['member']);
  if (!arcadeCatalog_().some(function(g){return g.id==='flappy'&&g.enabled;})) throw new Error('بازی پرنده در حال حاضر غیرفعال است');
  var member = findMemberByPhone(auth.subject, true);
  if (!member || !truthy(member.active)) throw new Error('حساب عضو پیدا نشد یا غیرفعال است');
  if (!hasApprovedRingRegistration_(auth.subject)) throw new Error('برای بازی ابتدا عضویت در حلقه را تأیید کن');
  var runId = 'gr_' + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('GAME_RUN_' + runId, JSON.stringify({
    memberId: String(member.id),
    startedAt: Date.now()
  }), 1200);
  return {ok:true, runId:runId};
}

function submitGameScore(p) {
  var auth = requireToken(p.token, ['member']);
  var member = findMemberByPhone(auth.subject, true);
  if (!member || !truthy(member.active)) throw new Error('حساب عضو پیدا نشد یا غیرفعال است');
  if (!hasApprovedRingRegistration_(auth.subject)) throw new Error('برای بازی ابتدا عضویت تأییدشده در حلقه را تکمیل کن');

  var score = Math.floor(Number(p.score));
  if (!isFinite(score) || score < 0 || score > 600) throw new Error('امتیاز نامعتبر است');
  var runId = String(p.runId || '').trim();
  if (!/^gr_[A-Za-z0-9]{32}$/.test(runId)) throw new Error('شناسهٔ امن دور بازی معتبر نیست؛ بازی را دوباره شروع کن');

  var memberSheet = getSheet('اعضا');
  var memberRow = findRow(memberSheet, 'id', member.id);
  if (!memberRow) throw new Error('رکورد عضو پیدا نشد');
  var week = currentWeekKey(), sheet = getSheet('بازی');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var wallet = gameWalletRow_(member.id, true), runs = [];
    try { runs = JSON.parse(String(wallet.item.runs || '[]')); } catch (e) { runs = []; }
    if (!Array.isArray(runs)) runs = [];

    // Older entries are plain IDs; new entries are ID|day|coins for daily reward accounting.
    var alreadyProcessed = runs.some(function(entry) {
      return String(entry || '').split('|')[0] === runId;
    });
    if (!alreadyProcessed) {
      var cache = CacheService.getScriptCache();
      var rawSession = cache.get('GAME_RUN_' + runId);
      if (!rawSession) throw new Error('زمان اعتبار دور بازی تمام شده یا دوری برای این شناسه وجود ندارد؛ دوباره بازی را شروع کن');
      var session;
      try { session = JSON.parse(rawSession); } catch (e) { session = null; }
      if (!session || String(session.memberId) !== String(member.id)) throw new Error('این دور بازی متعلق به حساب شما نیست');

      var elapsed = Date.now() - Number(session.startedAt || 0);
      if (!isFinite(elapsed) || elapsed < 500 || elapsed > 20 * 60 * 1000) throw new Error('زمان دور بازی معتبر نیست');
      // First pipe scoring occurs after ~2.4s; subsequent pipes are spaced ~1.4s apart.
      var plausibleMax = Math.min(600, elapsed < 2200 ? 0 : Math.floor((elapsed - 2200) / 1350) + 1);
      if (score > plausibleMax) throw new Error('امتیاز با مدت زمان این دور بازی سازگار نیست؛ رکورد ثبت نشد');

      var todayKey = Utilities.formatDate(new Date(), CFG.TIMEZONE, 'yyyyMMdd');
      var dailyCoins = runs.reduce(function(total, entry) {
        var parts = String(entry || '').split('|');
        return parts.length === 3 && parts[1] === todayKey
          ? total + Math.max(0, Number(parts[2] || 0)) : total;
      }, 0);
      var reward = Math.min(score * 2, Math.max(0, 500 - dailyCoins));
      wallet.item.coins = Math.max(0, Number(wallet.item.coins || 0)) + reward;
      runs.push(runId + '|' + todayKey + '|' + reward);
      if (runs.length > 500) runs = runs.slice(-500);
      wallet.item.runs = JSON.stringify(runs);
      saveGameWallet_(wallet);
      cache.remove('GAME_RUN_' + runId);
    }

    var walletState = walletPublic_(wallet.item);
    var rows = getSheetObjects('بازی'), existing = null, existingRow = 0;
    for (var i = 0; i < rows.length; i++) {
      if (normalizeGameWeekKey_(rows[i].weekKey) === week && String(rows[i].memberId) === String(member.id)) {
        existing = rows[i];
        existingRow = findRow(sheet, 'weekKey', week, 'memberId', member.id);
        break;
      }
    }

    var playerName = String(member.nickname || member.name || 'عضو').trim();
    var weeklyBest = existing ? Number(existing.score || 0) : 0;
    var lifetimeBest = Number(member.bestScore || 0);

    if (score <= weeklyBest) {
      return {ok:true, saved:false, score:weeklyBest, weekKey:week, lifetimeBest:lifetimeBest,
        coins:walletState.coins, wallet:walletState, leaderboard:leaderboardForWeek(week),
        allTimeLeaderboard:allTimeLeaderboard()};
    }

    if (score > lifetimeBest) {
      var bestScoreColumn = HEADERS['اعضا'].indexOf('bestScore') + 1;
      if (bestScoreColumn < 1) throw new Error('ستون رکورد تاریخی در شیت اعضا پیدا نشد');
      memberSheet.getRange(memberRow, bestScoreColumn).setValue(score);
      lifetimeBest = score;
    }

    if (existing) {
      var vals = sheet.getRange(existingRow, 1, 1, 5).getValues()[0];
      vals[1] = member.id;
      vals[2] = playerName;
      vals[3] = score;
      vals[4] = nowIso();
      sheet.getRange(existingRow, 1, 1, 5).setValues([vals]);
    } else {
      sheet.appendRow([week, member.id, playerName, score, nowIso()]);
    }

    return {ok:true, saved:true, score:score, weekKey:week, lifetimeBest:lifetimeBest,
      coins:walletState.coins, wallet:walletState, leaderboard:leaderboardForWeek(week),
      allTimeLeaderboard:allTimeLeaderboard()};
  } finally {
    lock.releaseLock();
  }
}
function isApprovedRingRegistration_(registration) {
  var status = String(registration && registration.status || '').trim();
  return status === 'تایید شد' || status === 'تأیید شد';
}
function hasApprovedRingRegistration_(phone) {
  var target = normalizeMemberPhone(phone);
  if (!target) return false;
  return getSheetObjects('ثبت‌نام حلقه').some(function(registration) {
    return normalizeMemberPhone(registration.phone) === target &&
      isApprovedRingRegistration_(registration);
  });
}
function registeredRingPhones_(){
  var phones={};
  getSheetObjects('ثبت‌نام حلقه').forEach(function(r){
    var phone=normalizeMemberPhone(r.phone);
    if(phone && isApprovedRingRegistration_(r))phones[phone]=true;
  });
  return phones;
}
function gameRoleMap_(members, registeredPhones){
  var byPhone={}, byId={}, master=getMasterCoachConfig();
  var masterPhone=normalizeMemberPhone(master.phone);
  if(masterPhone)byPhone[masterPhone]={roleKey:'owner',roleLabel:'توسعه‌دهنده'};
  getSheetObjects('مربیان').forEach(function(r){
    if(!truthy(r.active))return;
    var phone=normalizeMemberPhone(r.phone);
    if(!phone)return;
    if(String(r.role||'')==='master'||(masterPhone&&phone===masterPhone))byPhone[phone]={roleKey:'owner',roleLabel:'توسعه‌دهنده'};
    else if(!byPhone[phone])byPhone[phone]={roleKey:'coach',roleLabel:'مربی'};
  });
  getSheetObjects('مسئولین').forEach(function(r){
    if(!truthy(r.active))return;
    var phone=normalizeMemberPhone(r.phone);
    if(phone&&!byPhone[phone])byPhone[phone]={roleKey:'official',roleLabel:'مسئول'};
  });
  members.forEach(function(m){
    var id=String(m.id||''),phone=normalizeMemberPhone(m.phone),role;
    // نقش‌های ویژه مستقل از ثبت‌نام عادی حلقه هستند؛ مالک همیشه قاب ویژه دارد.
    if(byPhone[phone])role=byPhone[phone];
    else if(registeredPhones[phone])role={roleKey:'member',roleLabel:'عضو حلقه'};
    else role={roleKey:'unregistered',roleLabel:'کاربر عادی'};
    byId[id]=role;
  });
  return byId;
}

function gameDataSnapshot_() {
  // Reduce repeated Google Sheets reads: weekly, previous-winner, and all-time
  // data are built from one snapshot of each relevant sheet.
  var week=currentWeekKey(),prevWeek=previousWeekKey();
  var members=getSheetObjects('اعضا'),memberById={};
  members.forEach(function(m){memberById[String(m.id||'')]=m;});
  var registeredPhones=registeredRingPhones_();
  var roles=gameRoleMap_(members,registeredPhones);
  var games=getSheetObjects('بازی');
  function rowsForWeek_(key) {
    return games.filter(function(r){return normalizeGameWeekKey_(r.weekKey)===normalizeGameWeekKey_(key);})
      .map(function(r){
        var id=String(r.memberId||''),m=memberById[id]||{};
        var role=roles[id]||{roleKey:'unregistered',roleLabel:'عضو نشده'};
        return {memberId:id,playerName:String(r.playerName||m.nickname||m.name||'عضو'),
          score:Number(r.score||0),profileImage:String(m.profileImage||''),
          registered:!!registeredPhones[normalizeMemberPhone(m.phone)],
          roleKey:role.roleKey,roleLabel:role.roleLabel};
      }).sort(function(a,b){return b.score-a.score;});
  }
  var weekly=rowsForWeek_(week).slice(0,10);
  var previous=rowsForWeek_(prevWeek);
  var lifetime=members.filter(function(m){return truthy(m.active)&&Number(m.bestScore||0)>0;})
    .map(function(m){
      var id=String(m.id||''),role=roles[id]||{roleKey:'unregistered',roleLabel:'عضو نشده'};
      return {memberId:id,playerName:String(m.nickname||m.name||'عضو'),score:Number(m.bestScore||0),
        profileImage:String(m.profileImage||''),registered:!!registeredPhones[normalizeMemberPhone(m.phone)],
        roleKey:role.roleKey,roleLabel:role.roleLabel};
    }).sort(function(a,b){return b.score-a.score;}).slice(0,10);
  return {ok:true,weekKey:week,prize:getSetting('gamePrize')||CFG.DEFAULT_GAME_PRIZE,
    leaderboard:weekly,
    previousWinner:previous.length?{weekKey:prevWeek,playerName:previous[0].playerName,score:previous[0].score}:null,
    allTimeLeaderboard:lifetime};
}

function leaderboardForWeek(week) {
  var members=getSheetObjects('اعضا'),memberById={};
  members.forEach(function(m){memberById[String(m.id||'')]=m;});
  var registeredPhones=registeredRingPhones_(),roles=gameRoleMap_(members,registeredPhones);
  return getSheetObjects('بازی')
    .filter(function(r){return normalizeGameWeekKey_(r.weekKey)===normalizeGameWeekKey_(week);})
    .map(function(r){
      var id=String(r.memberId||''),member=memberById[id]||{},role=roles[id]||{roleKey:'unregistered',roleLabel:'عضو نشده'};
      return {memberId:id,playerName:r.playerName,score:Number(r.score||0),profileImage:String(member.profileImage||''),registered:!!registeredPhones[normalizeMemberPhone(member.phone)],roleKey:role.roleKey,roleLabel:role.roleLabel};
    })
    .sort(function(a,b){return b.score-a.score;})
    .slice(0,10);
}
function allTimeLeaderboard() {
  var members=getSheetObjects('اعضا'),registeredPhones=registeredRingPhones_(),roles=gameRoleMap_(members,registeredPhones);
  return members.filter(function(r){return truthy(r.active)&&Number(r.bestScore||0)>0;})
    .map(function(r){
      var id=String(r.id||''),role=roles[id]||{roleKey:'unregistered',roleLabel:'عضو نشده'};
      return {memberId:id,playerName:String(r.nickname||r.name||'عضو'),score:Number(r.bestScore||0),profileImage:String(r.profileImage||''),registered:!!registeredPhones[normalizeMemberPhone(r.phone)],roleKey:role.roleKey,roleLabel:role.roleLabel};
    })
    .sort(function(a,b){return b.score-a.score;})
    .slice(0,10);
}

function previousWinner() {
  var prev = previousWeekKey();
  var top = leaderboardForWeek(prev);
  if (!top.length) return null;
  return { weekKey:prev, playerName:top[0].playerName, score:top[0].score };
}

/* -------------------------------------------------------------------------- */
/* Settings                                                                   */
/* -------------------------------------------------------------------------- */

function getSetting(key) {
  var row = findRow(getSheet('تنظیمات'), 'key', key);
  if (!row) return '';
  return String(getSheet('تنظیمات').getRange(row,2).getValue() || '');
}

function setSetting(key, value) {
  var sheet = getSheet('تنظیمات');
  var row = findRow(sheet, 'key', key);
  if (row) {
    sheet.getRange(row,2).setValue(value);
  } else {
    sheet.appendRow([key,value]);
  }
}

/* -------------------------------------------------------------------------- */
/* Drive                                                                      */
/* -------------------------------------------------------------------------- */

function uploadConsentPhotoPrivate(base64, mime, name) {
  var data = String(base64 || '').replace(/\s+/g, '');
  if (data.indexOf(',') >= 0) data = data.slice(data.lastIndexOf(',') + 1);
  if (!data || data.length > 7100000) throw new Error('حجم عکس رضایت‌نامه باید حداکثر ۵ مگابایت باشد');
  var type = String(mime || 'image/jpeg').toLowerCase();
  if (['image/jpeg','image/png','image/webp'].indexOf(type) < 0) throw new Error('فرمت عکس رضایت‌نامه باید JPG، PNG یا WebP باشد');
  var bytes;
  try { bytes = Utilities.base64Decode(data); } catch (e) { throw new Error('فایل رضایت‌نامه معتبر نیست'); }
  if (!bytes || !bytes.length || bytes.length > 5 * 1024 * 1024) throw new Error('حجم عکس رضایت‌نامه باید حداکثر ۵ مگابایت باشد');
  var blob = Utilities.newBlob(bytes, type, String(name || ('registration-' + Date.now())));
  var file = getDriveFolder().createFile(blob);
  try {
    file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    if (file.getSharingAccess() !== DriveApp.Access.PRIVATE) throw new Error('PRIVATE_ACCESS_NOT_CONFIRMED');
  } catch (e) {
    try { file.setTrashed(true); } catch (trashError) {}
    throw new Error('گوگل درایو اجازهٔ خصوصی‌ماندن عکس رضایت‌نامه را نداد. پوشهٔ تصاویر را بررسی کن.');
  }
  return {
    id:file.getId(),
    url:'https://drive.google.com/thumbnail?id=' + encodeURIComponent(file.getId()) + '&sz=w1200'
  };
}

function getDriveFolder() {
  if (!CFG.DRIVE_FOLDER_ID || CFG.DRIVE_FOLDER_ID.indexOf('PASTE_') === 0) {
    throw new Error('DRIVE_FOLDER_ID را در Code.gs تنظیم کن');
  }
  return DriveApp.getFolderById(CFG.DRIVE_FOLDER_ID);
}

/* -------------------------------------------------------------------------- */
/* Sheets helpers                                                             */
/* -------------------------------------------------------------------------- */

function migrateSheetHeaders(sheet,name){
  var desired=HEADERS[name]; if(!desired||!desired.length)return;
  var last=sheet.getLastRow(); if(last===0){sheet.getRange(1,1,1,desired.length).setValues([desired]);sheet.setFrozenRows(1);return;}
  var vals=sheet.getDataRange().getValues(), old=vals[0].map(String), same=desired.length===old.length&&desired.every(function(h,i){return h===old[i];});
  if(same)return;
  var output=[desired];
  for(var r=1;r<vals.length;r++){var obj={};for(var j=0;j<old.length;j++)obj[old[j]]=vals[r][j];output.push(desired.map(function(h){return obj[h]!==undefined?obj[h]:'';}));}
  sheet.clearContents();sheet.getRange(1,1,output.length,desired.length).setValues(output);sheet.setFrozenRows(1);
}
function findRowById(name,id){return findRow(getSheet(name),'id',id);}
function getSS() {
  if (!CFG.SPREADSHEET_ID || CFG.SPREADSHEET_ID.indexOf('PASTE_') === 0) {
    throw new Error('SPREADSHEET_ID را در Code.gs تنظیم کن');
  }
  return SpreadsheetApp.openById(CFG.SPREADSHEET_ID);
}

function getSheet(name) {
  var ss = getSS();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    ensureSheet(ss,name,HEADERS[name] || []);
    sheet = ss.getSheetByName(name);
  }
  migrateSheetHeaders(sheet,name);
  return sheet;
}

function ensureSheet(ss,name,headers) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);

  if (sheet.getLastRow() === 0 && headers.length) {
    sheet.getRange(1,1,1,headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getSheetObjects(name) {
  var sheet = getSheet(name);
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];

  var headers = values[0].map(String);
  var out = [];
  for (var i=1;i<values.length;i++){
    var row = values[i];
    if (row.every(function(v){ return v === '' || v === null; })) continue;
    var obj = {};
    for (var j=0;j<headers.length;j++) obj[headers[j]] = row[j];
    out.push(obj);
  }
  return out;
}

function rowToArray(name,obj) {
  return HEADERS[name].map(function(h){ return obj[h] !== undefined ? obj[h] : ''; });
}

function rowToObject(name,row) {
  var headers = HEADERS[name];
  var o = {};
  for (var i=0;i<headers.length;i++) o[headers[i]] = row[i];
  return o;
}

function normalizeGameWeekKey_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) return Utilities.formatDate(value, CFG.TIMEZONE, 'yyyy-MM-dd');
  var s = String(value == null ? '' : value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  var parsed = new Date(s);
  if (s && !isNaN(parsed.getTime()) && /GMT|UTC|T|\//.test(s)) return Utilities.formatDate(parsed, CFG.TIMEZONE, 'yyyy-MM-dd');
  return s;
}

function findRow(sheet, key1, val1, key2, val2) {
  var range = sheet.getDataRange();
  var values = range.getValues();
  if (values.length < 2) return 0;
  var headers = values[0].map(String);
  var i1 = headers.indexOf(key1);
  var i2 = key2 ? headers.indexOf(key2) : -1;

  for (var r=1;r<values.length;r++){
    var left = key1 === 'weekKey' ? normalizeGameWeekKey_(values[r][i1]) : String(values[r][i1]);
    var right = key1 === 'weekKey' ? normalizeGameWeekKey_(val1) : String(val1);
    if (left === right &&
        (!key2 || String(values[r][i2]) === String(val2))) {
      return r+1;
    }
  }
  return 0;
}

function truthy(v) {
  if (v === true) return true;
  var s = String(v).toLowerCase();
  return s === 'true' || s === '1' || s === 'بله';
}

function uid(prefix) {
  return prefix + '-' + Utilities.getUuid().split('-')[0].toUpperCase();
}

function nowIso() {
  return Utilities.formatDate(new Date(), CFG.TIMEZONE, "yyyy-MM-dd'T'HH:mm:ss");
}

function isValidIsoDate_(value) {
  var s = String(value || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  var p = s.split('-').map(Number);
  var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  return d.getUTCFullYear() === p[0] && d.getUTCMonth() === p[1] - 1 && d.getUTCDate() === p[2];
}

function addYearsToIsoDate_(value, years) {
  var p = String(value || '').split('-').map(Number);
  var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  var month = d.getUTCMonth();
  d.setUTCFullYear(d.getUTCFullYear() + years);
  if (d.getUTCMonth() !== month) d.setUTCDate(0);
  return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
}

function currentDate() {
  return Utilities.formatDate(new Date(), CFG.TIMEZONE, 'yyyy-MM-dd');
}

function currentMonth() {
  return Utilities.formatDate(new Date(), CFG.TIMEZONE, 'yyyy-MM');
}

function currentWeekKey() {
  var d = localDateOnly(new Date());
  var day = d.getDay(); // Sunday=0, Saturday=6
  // هفته‌ی بازی از شنبه شروع می‌شود و جمعه پایان می‌یابد.
  var delta = (day + 1) % 7;
  d.setDate(d.getDate() - delta);
  return Utilities.formatDate(d, CFG.TIMEZONE, 'yyyy-MM-dd');
}

function previousWeekKey() {
  var d = localDateOnly(new Date());
  d.setDate(d.getDate() - 7);
  var day = d.getDay();
  var delta = (day + 1) % 7;
  d.setDate(d.getDate() - delta);
  return Utilities.formatDate(d, CFG.TIMEZONE, 'yyyy-MM-dd');
}

function localDateOnly(date) {
  var text = Utilities.formatDate(date, CFG.TIMEZONE, 'yyyy-MM-dd');
  var parts = text.split('-').map(Number);
  return new Date(parts[0], parts[1]-1, parts[2]);
}

function byNewest(a,b) {
  return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
}
/* ======================== شبکه مساجد: API پایه ======================== */
function mosqueText_(v,max){return String(v==null?'':v).replace(/[<>]/g,'').trim().slice(0,max);}
function validIranPhone_(v){var p=normalizeIranMobile_(String(v||''));return /^09\d{9}$/.test(p)?p:'';}
function validCoordinate_(v,min,max){if(v===''||v==null)return '';var n=Number(v);if(!isFinite(n)||n<min||n>max)throw new Error('موقعیت جغرافیایی معتبر نیست');return n;}
function masterNetworkAuth_(token){var a=requireToken(token,['coach']);if(!a.isMaster)throw new Error('این بخش فقط در اختیار مدیر مرکزی سامانه است');return a;}
function mosquePublicShape_(m){return {id:String(m.id||''),name:String(m.name||''),address:String(m.address||''),city:String(m.city||''),province:String(m.province||''),latitude:m.latitude===''||m.latitude==null?null:Number(m.latitude),longitude:m.longitude===''||m.longitude==null?null:Number(m.longitude),imageUrl:String(m.imageUrl||''),themeColor:/^#[0-9a-f]{6}$/i.test(String(m.themeColor||''))?String(m.themeColor):'#245f9e',description:String(m.description||''),showProfilePoints:truthy(m.showProfilePoints),showProfileBestScore:truthy(m.showProfileBestScore)};}
function listMosquesPublic_(){return {ok:true,items:getSheetObjects('مساجد').filter(function(m){return String(m.status||'')==='فعال';}).map(mosquePublicShape_)};}
function getMosquePublic_(id){var target=String(id||'').trim();if(!target)throw new Error('شناسه مسجد مشخص نیست');var m=getSheetObjects('مساجد').filter(function(x){return String(x.id)===target&&String(x.status)==='فعال';})[0];if(!m)throw new Error('مسجد موردنظر پیدا نشد');return {ok:true,item:mosquePublicShape_(m)};}
function submitMosqueProposal_(p){
 var name=mosqueText_(p.mosqueName,140),imam=mosqueText_(p.imamName,100),phone=validIranPhone_(p.imamPhone),address=mosqueText_(p.address,500),city=mosqueText_(p.city,100),province=mosqueText_(p.province,100),submitter=mosqueText_(p.submitterName,100),submitterPhone=validIranPhone_(p.submitterPhone);
 if(!name||!imam||!phone||!address||!city||!province||!submitter||!submitterPhone)throw new Error('همه اطلاعات ضروری را کامل وارد کن');
 var duplicate=getSheetObjects('درخواست ثبت مسجد').some(function(x){return normalizeIranMobile_(x.imamPhone)===phone&&String(x.status)==='در انتظار بررسی';});if(duplicate)throw new Error('درخواست مشابهی برای این شماره قبلاً ثبت شده است');
 var cache=CacheService.getScriptCache(),rateKey='MOSQUE_PROPOSAL_'+Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,phone)).slice(0,24);if(cache.get(rateKey))throw new Error('برای این شماره اخیراً درخواست ثبت شده است؛ کمی بعد دوباره تلاش کن');
 var row={id:uid('MP'),mosqueName:name,imamName:imam,imamPhone:phone,address:address,city:city,province:province,latitude:validCoordinate_(p.latitude,-90,90),longitude:validCoordinate_(p.longitude,-180,180),submitterName:submitter,submitterPhone:submitterPhone,notes:mosqueText_(p.notes,1000),status:'در انتظار بررسی',createdAt:nowIso(),updatedAt:nowIso(),reviewedAt:'',reviewedBy:''};
 getSheet('درخواست ثبت مسجد').appendRow(rowToArray('درخواست ثبت مسجد',row));cache.put(rateKey,'1',600);return {ok:true,id:row.id,status:row.status,message:'درخواست ثبت مسجد دریافت شد و پس از بررسی با شما تماس گرفته می‌شود.'};
}
function saveMosque_(p){
 var auth=masterNetworkAuth_(p.token),id=String(p.id||'').trim(),name=mosqueText_(p.name,140),imam=mosqueText_(p.imamName,100),imamPhone=validIranPhone_(p.imamPhone),address=mosqueText_(p.address,500),city=mosqueText_(p.city,100),province=mosqueText_(p.province,100),status=String(p.status||'فعال');
 if(!name||!imam||!imamPhone||!address||!city||!province)throw new Error('اطلاعات ضروری مسجد کامل نیست');if(['فعال','در انتظار بررسی','تعلیق'].indexOf(status)<0)throw new Error('وضعیت مسجد معتبر نیست');
 var imageUrl=String(p.imageUrl||'').trim();if(imageUrl&&(!/^https:\/\//i.test(imageUrl)||imageUrl.length>2048))throw new Error('نشانی تصویر باید یک پیوند امن HTTPS باشد');
 var color=String(p.themeColor||'#245f9e');if(!/^#[0-9a-f]{6}$/i.test(color))throw new Error('رنگ نشان مسجد معتبر نیست');
 var sh=getSheet('مساجد'),rows=getSheetObjects('مساجد'),pos=id?findRow(sh,'id',id):0;if(id&&!pos)throw new Error('مسجد برای ویرایش پیدا نشد');var old=pos?rows.filter(function(x){return String(x.id)===id;})[0]||{}:{};
 var row={id:id||uid('MSQ'),name:name,imamName:imam,imamPhone:imamPhone,address:address,city:city,province:province,latitude:validCoordinate_(p.latitude,-90,90),longitude:validCoordinate_(p.longitude,-180,180),imageUrl:imageUrl,imageId:mosqueText_(p.imageId,256),themeColor:color,description:mosqueText_(p.description,1200),showProfilePoints:truthy(p.showProfilePoints),showProfileBestScore:truthy(p.showProfileBestScore),status:status,createdAt:String(old.createdAt||nowIso()),updatedAt:nowIso(),createdBy:String(old.createdBy||auth.subject||'master')};
 if(pos)sh.getRange(pos,1,1,HEADERS['مساجد'].length).setValues([rowToArray('مساجد',row)]);else sh.appendRow(rowToArray('مساجد',row));return {ok:true,item:mosquePublicShape_(row)};
}
function listMosqueProposals_(p){
 masterNetworkAuth_(p.token);return {ok:true,items:getSheetObjects('درخواست ثبت مسجد').sort(byNewest).map(function(x){return {id:String(x.id||''),mosqueName:String(x.mosqueName||''),imamName:String(x.imamName||''),imamPhone:String(x.imamPhone||''),address:String(x.address||''),city:String(x.city||''),province:String(x.province||''),latitude:x.latitude===''?null:Number(x.latitude),longitude:x.longitude===''?null:Number(x.longitude),submitterName:String(x.submitterName||''),submitterPhone:String(x.submitterPhone||''),notes:String(x.notes||''),status:String(x.status||''),createdAt:String(x.createdAt||'')};})};
}
function setMosqueProposalStatus_(p){
 var auth=masterNetworkAuth_(p.token),id=String(p.id||'').trim(),status=String(p.status||'');if(['در حال پیگیری','تأیید شد','رد شد'].indexOf(status)<0)throw new Error('وضعیت درخواست معتبر نیست');
 var sh=getSheet('درخواست ثبت مسجد'),pos=findRow(sh,'id',id);if(!pos)throw new Error('درخواست ثبت مسجد پیدا نشد');var row=sh.getRange(pos,1,1,HEADERS['درخواست ثبت مسجد'].length).getValues()[0],h=HEADERS['درخواست ثبت مسجد'];row[h.indexOf('status')]=status;row[h.indexOf('updatedAt')]=nowIso();row[h.indexOf('reviewedAt')]=nowIso();row[h.indexOf('reviewedBy')]=auth.subject||'master';sh.getRange(pos,1,1,h.length).setValues([row]);return {ok:true,status:status};
}
function requestMosqueMembership_(p){
 throw new Error('عضویت مسجد دیگر با درخواست جداگانه انجام نمی‌شود؛ مسجد را انتخاب کن و از پنل آن در یک حلقه ثبت‌نام کن.');
 var auth=requireToken(p.token,['member']),member=findMemberByPhone(auth.subject,true);if(!member||!truthy(member.active))throw new Error('حساب عضو فعال نیست');var mosqueId=String(p.mosqueId||'').trim();if(!mosqueId)throw new Error('مسجد را انتخاب کن');
 var mosque=getSheetObjects('مساجد').filter(function(x){return String(x.id)===mosqueId&&String(x.status)==='فعال';})[0];if(!mosque)throw new Error('این مسجد در حال حاضر برای عضویت فعال نیست');
 var lock=LockService.getScriptLock();lock.waitLock(20000);try{var sh=getSheet('عضویت‌های مسجد'),rows=getSheetObjects('عضویت‌های مسجد'),existing=rows.filter(function(x){return String(x.mosqueId)===mosqueId&&String(x.memberId)===String(member.id);})[0];
 if(existing&&String(existing.status)==='تأیید شد')throw new Error('عضویت شما در این مسجد از قبل فعال است');if(existing&&String(existing.status)==='در انتظار بررسی')throw new Error('درخواست عضویت شما قبلاً ارسال شده و در انتظار بررسی است');
 var row={id:existing?String(existing.id):uid('MEM'),mosqueId:mosqueId,memberId:String(member.id),memberPhone:normalizeIranMobile_(auth.subject),status:'در انتظار بررسی',message:mosqueText_(p.message,500),createdAt:existing?String(existing.createdAt||nowIso()):nowIso(),updatedAt:nowIso(),reviewedAt:'',reviewedBy:''};
 if(existing){var pos=findRow(sh,'id',row.id);sh.getRange(pos,1,1,HEADERS['عضویت‌های مسجد'].length).setValues([rowToArray('عضویت‌های مسجد',row)]);}else sh.appendRow(rowToArray('عضویت‌های مسجد',row));return {ok:true,id:row.id,status:row.status,message:'درخواست عضویت برای مسئول مسجد ارسال شد.'};
 }finally{lock.releaseLock();}
}
function listMyMosqueMemberships_(p){
 var auth=requireToken(p.token,['member']),member=findMemberByPhone(auth.subject,true);if(!member)throw new Error('حساب عضو پیدا نشد');var mosques=getSheetObjects('مساجد');
 return {ok:true,items:getSheetObjects('عضویت‌های مسجد').filter(function(x){return String(x.memberId)===String(member.id);}).map(function(x){var m=mosques.filter(function(z){return String(z.id)===String(x.mosqueId);})[0]||{};return {id:String(x.id||''),mosqueId:String(x.mosqueId||''),status:String(x.status||''),createdAt:String(x.createdAt||''),mosqueActive:String(m.status||'')==='فعال',mosque:mosquePublicShape_(m)};})};
}
function requireMosqueManager_(token,mosqueId){
 var auth=requireToken(token,['coach']);if(auth.isMaster)return auth;var ok=getSheetObjects('مسئولان مسجد').some(function(x){return String(x.mosqueId)===String(mosqueId)&&normalizeCoachCode_(x.coachCode)===normalizeCoachCode_(auth.subject)&&truthy(x.active);});if(!ok)throw new Error('شما مسئول تأیید درخواست‌های این مسجد نیستید');return auth;
}
function listMosqueMembershipRequests_(p){
 var mosqueId=String(p.mosqueId||'').trim();if(!mosqueId)throw new Error('مسجد مشخص نیست');requireMosqueManager_(p.token,mosqueId);var members=getSheetObjects('اعضا');
 return {ok:true,items:getSheetObjects('عضویت‌های مسجد').filter(function(x){return String(x.mosqueId)===mosqueId&&String(x.status)==='در انتظار بررسی';}).map(function(x){var m=members.filter(function(z){return String(z.id)===String(x.memberId);})[0]||{};return {id:String(x.id||''),memberId:String(x.memberId||''),name:String(m.name||''),phone:String(x.memberPhone||''),message:String(x.message||''),createdAt:String(x.createdAt||'')};}).sort(byNewest)};
}
function setMosqueMembershipStatus_(p){
 var mosqueId=String(p.mosqueId||'').trim(),id=String(p.id||'').trim(),status=String(p.status||''),auth=requireMosqueManager_(p.token,mosqueId);if(['تأیید شد','رد شد'].indexOf(status)<0)throw new Error('وضعیت عضویت معتبر نیست');
 var sh=getSheet('عضویت‌های مسجد'),pos=findRow(sh,'id',id);if(!pos)throw new Error('درخواست عضویت پیدا نشد');var row=sh.getRange(pos,1,1,HEADERS['عضویت‌های مسجد'].length).getValues()[0],h=HEADERS['عضویت‌های مسجد'];if(String(row[h.indexOf('mosqueId')])!==mosqueId)throw new Error('درخواست متعلق به این مسجد نیست');if(String(row[h.indexOf('status')])!=='در انتظار بررسی')throw new Error('این درخواست قبلاً بررسی شده است');
 row[h.indexOf('status')]=status;row[h.indexOf('updatedAt')]=nowIso();row[h.indexOf('reviewedAt')]=nowIso();row[h.indexOf('reviewedBy')]=String(auth.subject||'master');sh.getRange(pos,1,1,h.length).setValues([row]);return {ok:true,status:status};
}

/* Mosque portal, ring directory and member ticket threads (v4.52). */
function activeMemberForToken_(token){
 var a=requireToken(token,['member']),m=findMemberByPhone(a.subject,true);
 if(!m||!truthy(m.active))throw new Error('حساب عضو فعال نیست');
 return {auth:a,member:m};
}
function selectMosquePortal_(p){
 var x=activeMemberForToken_(p.token),id=String(p.mosqueId||'').trim();
 if(!id)throw new Error('مسجد را انتخاب کن');
 var mosque=getSheetObjects('مساجد').filter(function(m){return String(m.id)===id&&String(m.status)==='فعال';})[0];
 if(!mosque)throw new Error('مسجد فعال پیدا نشد');
 var lock=LockService.getScriptLock();lock.waitLock(20000);
 try{
  var sh=getSheet('انتخاب مسجد'),rows=getSheetObjects('انتخاب مسجد'),mid=String(x.member.id);
  var old=rows.filter(function(r){return String(r.memberId)===mid;})[0],now=Date.now();
  var allMosques=getSheetObjects('مساجد');
  var leavingInactiveMosque=!!(old&&String(old.mosqueId)!==id&&!allMosques.some(function(m){return String(m.id)===String(old.mosqueId)&&String(m.status)==='فعال';}));
  if(old&&String(old.mosqueId)!==id&&!leavingInactiveMosque&&old.lockedUntil&&new Date(String(old.lockedUntil)).getTime()>now)
   throw new Error('برای تغییر مسجد باید تا پایان مهلت ۲۴ ساعته صبر کنی.');
  var legacyApproved=getSheetObjects('ثبت‌نام حلقه').some(function(r){return String(r.memberId)===mid&&String(r.status)==='تایید شد'&&!String(r.mosqueId||'');});
  if(legacyApproved)throw new Error('یک عضویت تأییدشدهٔ قدیمی در حساب شما وجود دارد که هنوز به مسجدی متصل نشده است؛ مدیر سامانه باید آن را بررسی کند.');
  var oldConfirmed=getSheetObjects('عضویت‌های مسجد').filter(function(r){return String(r.memberId)===mid&&String(r.status)==='تأیید شد'&&String(r.mosqueId)!==id&&!(leavingInactiveMosque&&String(r.mosqueId)===String(old.mosqueId));})[0];
  if(oldConfirmed)throw new Error('عضویت تأییدشدهٔ شما به مسجد دیگری متصل است؛ برای انتقال با مدیر سامانه تماس بگیر.');
  if(old&&String(old.mosqueId)!==id&&!leavingInactiveMosque){var pendingOld=getSheetObjects('ثبت‌نام حلقه').some(function(r){return String(r.memberId)===mid&&String(r.mosqueId)===String(old.mosqueId)&&String(r.status)==='در انتظار تایید';});if(pendingOld)throw new Error('درخواست عضویت شما در مسجد فعلی هنوز بررسی نشده است؛ ابتدا نتیجهٔ همان درخواست مشخص شود.');}
  var confirmed=getSheetObjects('ثبت‌نام حلقه').filter(function(r){return String(r.memberId)===mid&&String(r.status)==='تایید شد'&&String(r.mosqueId||'')&&String(r.mosqueId)!==id&&!(leavingInactiveMosque&&String(r.mosqueId)===String(old.mosqueId));})[0];
  if(confirmed)throw new Error('عضویت تأییدشدهٔ شما به مسجد دیگری متصل است؛ برای انتقال با مدیر سامانه تماس بگیر.');
  var stamp=nowIso(),row={memberId:mid,mosqueId:id,selectedAt:old&&String(old.mosqueId)===id?String(old.selectedAt||stamp):stamp,lockedUntil:old&&String(old.mosqueId)===id?String(old.lockedUntil||''):new Date(now+24*60*60*1000).toISOString(),updatedAt:stamp};
  var values=HEADERS['انتخاب مسجد'].map(function(h){return row[h]||'';});
  if(old){var pos=findRow(sh,'memberId',mid);sh.getRange(pos,1,1,values.length).setValues([values]);}else sh.appendRow(values);
  return getMosquePortal_({token:p.token});
 }finally{lock.releaseLock();}
}
function getMosquePortal_(p){
 var x=activeMemberForToken_(p.token),mid=String(x.member.id),sel=getSheetObjects('انتخاب مسجد').filter(function(r){return String(r.memberId)===mid;})[0];
 if(!sel)return {ok:true,selected:false,approved:false};
 var mosque=getSheetObjects('مساجد').filter(function(m){return String(m.id)===String(sel.mosqueId);})[0]||{};
 if(String(mosque.status||'')!=='فعال')throw new Error('مسجد انتخاب‌شده در حال حاضر غیرفعال است؛ برای پیگیری با مدیر سامانه تماس بگیر.');
 var apps=getSheetObjects('ثبت‌نام حلقه').filter(function(r){return String(r.memberId)===mid&&String(r.mosqueId)===String(sel.mosqueId);}).sort(byNewest);
 var app=apps[0]||null;
 return {ok:true,selected:true,mosque:mosquePublicShape_(mosque),lockedUntil:String(sel.lockedUntil||''),approved:!!(app&&String(app.status)==='تایید شد'),applicationStatus:app?String(app.status||''):'',ringId:app?String(app.ringId||''):'',ringName:app?String(app.ringName||''):''};
}
function listMosqueRings_(p){
 var id=String(p.mosqueId||'').trim();if(!id)throw new Error('مسجد مشخص نیست');
 if(!getSheetObjects('مساجد').some(function(m){return String(m.id)===id&&String(m.status)==='فعال';}))throw new Error('مسجد انتخاب‌شده فعال نیست');
 var items=getSheetObjects('حلقه‌های مسجد').filter(function(r){return String(r.mosqueId)===id&&truthy(r.active);}).map(function(r){return {id:String(r.id),mosqueId:id,name:String(r.name),description:String(r.description||'')};});
 return {ok:true,items:items};
}
function saveMosqueRing_(p){
 var mosqueId=String(p.mosqueId||'').trim();requireMosqueManager_(p.token,mosqueId);
 var name=mosqueText_(p.name,100),description=mosqueText_(p.description,500),id=String(p.id||'').trim();
 if(!name)throw new Error('نام حلقه را وارد کن');
 var sh=getSheet('حلقه‌های مسجد'),old=id?getSheetObjects('حلقه‌های مسجد').filter(function(r){return String(r.id)===id&&String(r.mosqueId)===mosqueId;})[0]:null;
 if(id&&!old)throw new Error('حلقه پیدا نشد');
 var row={id:old?id:uid('RNG'),mosqueId:mosqueId,name:name,description:description,active:true,createdAt:old?old.createdAt:nowIso(),updatedAt:nowIso()};
 var vals=HEADERS['حلقه‌های مسجد'].map(function(h){return row[h]===undefined?'':row[h];});
 if(old){var pos=findRow(sh,'id',id);sh.getRange(pos,1,1,vals.length).setValues([vals]);}else sh.appendRow(vals);
 return {ok:true,item:row};
}
function setMosqueRingStatus_(p){
 var mosqueId=String(p.mosqueId||'').trim(),id=String(p.id||'').trim();requireMosqueManager_(p.token,mosqueId);
 var sh=getSheet('حلقه‌های مسجد'),pos=findRow(sh,'id',id);if(!pos)throw new Error('حلقه پیدا نشد');
 var h=HEADERS['حلقه‌های مسجد'],v=sh.getRange(pos,1,1,h.length).getValues()[0];if(String(v[h.indexOf('mosqueId')])!==mosqueId)throw new Error('حلقه متعلق به این مسجد نیست');
 v[h.indexOf('active')]=p.active===false?false:true;v[h.indexOf('updatedAt')]=nowIso();sh.getRange(pos,1,1,h.length).setValues([v]);return {ok:true};
}
function submitRingApplication_(p){
 var x=activeMemberForToken_(p.token),portal=getMosquePortal_({token:p.token});if(!portal.selected)throw new Error('ابتدا مسجد خود را انتخاب کن');
 var mosqueId=String(portal.mosque.id),ringId=String(p.ringId||'').trim();
 var ring=getSheetObjects('حلقه‌های مسجد').filter(function(r){return String(r.id)===ringId&&String(r.mosqueId)===mosqueId&&truthy(r.active);})[0];
 if(!ring)throw new Error('حلقهٔ فعال این مسجد را انتخاب کن');
 var nationalCode=normalizeIranDigits(String(p.nationalCode||'')).replace(/\s+/g,'');
 var birthDate=normalizeJalaliRingDate_(p.birthDate),fatherName=mosqueText_(p.fatherName,100),fatherPhone=normalizeMemberPhone(p.fatherPhone);
 var address=mosqueText_(p.address,500),school=mosqueText_(p.school,120),grade=mosqueText_(p.grade,40),guardianName=mosqueText_(p.guardianName||p.fatherName,100),emergencyPhone=normalizeMemberPhone(p.emergencyPhone||p.fatherPhone);
 if(!/^\d{10}$/.test(nationalCode)||!birthDate||!fatherName||!/^09\d{9}$/.test(fatherPhone)||address.length<8||!school||!grade||!guardianName||!/^09\d{9}$/.test(emergencyPhone))throw new Error('اطلاعات ثبت‌نام کامل یا معتبر نیست');
 var sh=getSheet('ثبت‌نام حلقه'),applicationLock=LockService.getScriptLock();
 applicationLock.waitLock(20000);
 try {
  var rows=getSheetObjects('ثبت‌نام حلقه');
  var duplicateNationalCode=rows.filter(function(r){
   return normalizeIranDigits(String(r.nationalCode||'')).replace(/\\s+/g,'')===nationalCode&&
    String(r.memberId)!==String(x.member.id)&&['در انتظار تایید','تایید شد'].indexOf(String(r.status))>=0;
  })[0];
  if(duplicateNationalCode)throw new Error('این کد ملی قبلاً برای یک حساب دیگر ثبت‌نام فعال دارد؛ اگر این خطا اشتباه است، با مدیر سامانه پیگیری کن.');
  var existing=rows.filter(function(r){return String(r.memberId)===String(x.member.id)&&String(r.mosqueId)===mosqueId&&String(r.ringId)===ringId;}).sort(byNewest)[0];
  var otherActive=rows.filter(function(r){
   return String(r.memberId)===String(x.member.id)&&String(r.mosqueId)===mosqueId&&
    String(r.ringId)!==ringId&&['در انتظار تایید','تایید شد'].indexOf(String(r.status))>=0;
  }).sort(byNewest)[0];
  if(otherActive){
   if(String(otherActive.status)==='تایید شد')throw new Error('عضویت شما در حلقهٔ «'+String(otherActive.ringName||'دیگر')+'» از قبل تأیید شده است.');
   throw new Error('درخواست شما برای حلقهٔ «'+String(otherActive.ringName||'دیگر')+'» هنوز در انتظار بررسی است.');
  }
  if(existing&&String(existing.status)==='در انتظار تایید')return {ok:true,pendingApproval:true,message:'مشخصات شما برای تأیید ارسال شده است.'};
  if(existing&&String(existing.status)==='تایید شد')return {ok:true,approved:true,message:'عضویت شما در این حلقه تأیید شده است.'};
  var row={id:existing?String(existing.id):uid('RING'),memberId:String(x.member.id),firstName:String(x.member.firstName||''),lastName:String(x.member.lastName||''),phone:normalizeMemberPhone(x.auth.subject),nationalCode:nationalCode,birthDate:birthDate,fatherName:fatherName,fatherPhone:fatherPhone,address:address,school:school,grade:grade,guardianName:guardianName,emergencyPhone:emergencyPhone,status:'در انتظار تایید',createdAt:existing?String(existing.createdAt||nowIso()):nowIso(),updatedAt:nowIso(),mosqueId:mosqueId,ringId:ringId,ringName:String(ring.name)};
  var vals=HEADERS['ثبت‌نام حلقه'].map(function(h){return row[h]===undefined?'':row[h];});
  if(existing){var pos=findRow(sh,'id',row.id);sh.getRange(pos,1,1,vals.length).setValues([vals]);}else sh.appendRow(vals);
  return {ok:true,pendingApproval:true,message:'مشخصات شما برای تأیید ارسال شده است.'};
 } finally {
  applicationLock.releaseLock();
 }
}
function getMyFeedbackTickets_(p){
 var x=activeMemberForToken_(p.token),id=String(x.member.id);
 return {ok:true,items:getSheetObjects('بازخوردها').filter(function(r){return String(r.memberId||'')===id;}).sort(byNewest).map(function(r){return {id:String(r.id),ticketId:String(r.ticketId||r.id),category:String(r.category||''),message:String(r.message||''),status:String(r.status||''),replies:parseTicketReplies_(r.replies),createdAt:String(r.createdAt||''),updatedAt:String(r.updatedAt||r.createdAt||'')};})};
}
function parseTicketReplies_(raw){try{var v=JSON.parse(String(raw||'[]'));return Array.isArray(v)?v:[];}catch(e){return [];}}
function replyFeedbackTicket_(p){
 var id=String(p.id||'').trim(),message=mosqueText_(p.message,2000);if(!id||!message)throw new Error('شناسهٔ تیکت و متن پاسخ لازم است');
 var auth=requireToken(p.token,['member','coach']),sh=getSheet('بازخوردها'),pos=findRow(sh,'id',id);if(!pos)throw new Error('تیکت پیدا نشد');
 var h=HEADERS['بازخوردها'],v=sh.getRange(pos,1,1,h.length).getValues()[0],ix=function(k){return h.indexOf(k);};
 var replies=parseTicketReplies_(v[ix('replies')]),memberId=String(v[ix('memberId')]||'');
 if(auth.role==='member'){
  var m=findMemberByPhone(auth.subject,true);if(!m||String(m.id)!==memberId)throw new Error('این تیکت متعلق به حساب شما نیست');
  replies.push({by:'member',message:message,at:nowIso()});
 }else{
  requireCoachPermission(p.token,'feedback');replies.push({by:'support',message:message,at:nowIso()});
  if(ix('status')>=0)v[ix('status')]='در حال بررسی';
 }
 v[ix('replies')]=JSON.stringify(replies);v[ix('updatedAt')]=nowIso();sh.getRange(pos,1,1,h.length).setValues([v]);return {ok:true,replies:replies};
}


function listMyManagedMosques_(p){
 var auth=requireToken(p.token,['coach']),rows=getSheetObjects('مساجد');
 if(auth.isMaster)return {ok:true,items:rows.filter(function(m){return String(m.status)==='فعال';}).map(mosquePublicShape_)};
 var ids={};getSheetObjects('مسئولان مسجد').forEach(function(r){if(normalizeCoachCode_(r.coachCode)===normalizeCoachCode_(auth.subject)&&truthy(r.active))ids[String(r.mosqueId)]=true;});
 return {ok:true,items:rows.filter(function(m){return ids[String(m.id)]&&String(m.status)==='فعال';}).map(mosquePublicShape_)};
}

function saveMosqueManager_(p){
 masterNetworkAuth_(p.token);var mosqueId=String(p.mosqueId||'').trim(),coachCode=normalizeCoachCode_(p.coachCode),role=mosqueText_(p.role||'مربی مسجد',50);if(!mosqueId||!coachCode)throw new Error('مسجد و کد مربی را انتخاب کن');if(!getSheetObjects('مساجد').some(function(x){return String(x.id)===mosqueId;}))throw new Error('مسجد پیدا نشد');
 var coach=getSheetObjects('مربیان').filter(function(x){return normalizeCoachCode_(x.code)===coachCode&&truthy(x.active);})[0];if(!coach)throw new Error('مربی فعال با این کد پیدا نشد');
 var sh=getSheet('مسئولان مسجد'),existing=getSheetObjects('مسئولان مسجد').filter(function(x){return String(x.mosqueId)===mosqueId&&normalizeCoachCode_(x.coachCode)===coachCode;})[0];
 var row={id:existing?String(existing.id):uid('MGR'),mosqueId:mosqueId,coachCode:coachCode,coachName:String(coach.name||''),role:role,active:p.active!==false,createdAt:existing?String(existing.createdAt||nowIso()):nowIso(),updatedAt:nowIso()};
 if(existing){var pos=findRow(sh,'id',row.id);sh.getRange(pos,1,1,HEADERS['مسئولان مسجد'].length).setValues([rowToArray('مسئولان مسجد',row)]);}else sh.appendRow(rowToArray('مسئولان مسجد',row));return {ok:true,item:{id:row.id,mosqueId:row.mosqueId,coachCode:row.coachCode,coachName:row.coachName,role:row.role,active:row.active}};
}
function listMosqueManagers_(p){
 masterNetworkAuth_(p.token);var id=String(p.mosqueId||'').trim();return {ok:true,items:getSheetObjects('مسئولان مسجد').filter(function(x){return !id||String(x.mosqueId)===id;}).map(function(x){return {id:String(x.id||''),mosqueId:String(x.mosqueId||''),coachCode:String(x.coachCode||''),coachName:String(x.coachName||''),role:String(x.role||''),active:truthy(x.active)};})};
}
function listMosqueMembers_(p){
 var mosqueId=String(p.mosqueId||'').trim();if(!mosqueId)throw new Error('مسجد مشخص نیست');requireMosqueManager_(p.token,mosqueId);
 var members=getSheetObjects('اعضا'),registrations=getSheetObjects('ثبت‌نام حلقه');
 return {ok:true,items:getSheetObjects('عضویت‌های مسجد').filter(function(x){return String(x.mosqueId)===mosqueId&&String(x.status)==='تأیید شد';}).map(function(x){
  var m=members.filter(function(z){return String(z.id)===String(x.memberId);})[0]||{};
  var registration=registrations.filter(function(r){return String(r.memberId)===String(x.memberId)&&String(r.mosqueId)===mosqueId&&String(r.status)==='تایید شد';}).sort(byNewest)[0]||{};
  return {membershipId:String(x.id||''),memberId:String(x.memberId||''),name:String(m.name||''),phone:String(x.memberPhone||''),joinedAt:String(x.createdAt||''),ringName:String(registration.ringName||'')};
 })};
}

function listMosquesAdmin_(p){masterNetworkAuth_(p.token);return {ok:true,items:getSheetObjects('مساجد').map(function(m){var x=mosquePublicShape_(m);x.imamName=String(m.imamName||'');x.imamPhone=String(m.imamPhone||'');x.imageId=String(m.imageId||'');x.status=String(m.status||'');x.createdAt=String(m.createdAt||'');return x;})};}


/* Central arcade registry and server-verified mini-games. */
var ARCADE_DEFAULTS_ = [
  {id:'flappy',title:'پرنده رو رد کن',description:'بازی مهارتی پرواز و عبور از موانع',url:'game.html',enabled:true,kind:'existing'},
  {id:'quiz',title:'دانش‌آزمایی',description:'ده پرسش کوتاه از دانستنی‌های عمومی و علمی',url:'quiz-game.html',enabled:true,kind:'quiz'},
  {id:'memory',title:'حافظه طلایی',description:'به خاطر بسپار و ترتیب اعداد را بازسازی کن',url:'memory-game.html',enabled:true,kind:'memory'}
];
var ARCADE_QUESTIONS_ = [
 {id:'q1',q:'کدام سیاره به سیاره سرخ معروف است؟',a:['زهره','مریخ','مشتری','عطارد'],c:1},
 {id:'q2',q:'واحد اندازه‌گیری نیرو چیست؟',a:['ژول','وات','نیوتن','پاسکال'],c:2},
 {id:'q3',q:'بزرگ‌ترین اقیانوس زمین کدام است؟',a:['اطلس','هند','منجمد شمالی','آرام'],c:3},
 {id:'q4',q:'کدام گاز بیشترین سهم را در هوای زمین دارد؟',a:['اکسیژن','نیتروژن','دی‌اکسید کربن','هیدروژن'],c:1},
 {id:'q5',q:'حاصل ۱۲ ضربدر ۸ چند است؟',a:['۸۶','۹۲','۹۶','۱۰۸'],c:2},
 {id:'q6',q:'کدام اندام خون را در بدن به گردش درمی‌آورد؟',a:['ریه','مغز','کبد','قلب'],c:3},
 {id:'q7',q:'نور خورشید تقریباً چند دقیقه تا زمین در راه است؟',a:['۸ دقیقه','۲ دقیقه','۲۰ دقیقه','یک ساعت'],c:0},
 {id:'q8',q:'کدام شکل هندسی سه ضلع دارد؟',a:['مربع','مثلث','پنج‌ضلعی','دایره'],c:1},
 {id:'q9',q:'کدام بخش گیاه بیشتر آب را جذب می‌کند؟',a:['گل','برگ','ریشه','میوه'],c:2},
 {id:'q10',q:'عدد اول کدام است؟',a:['۲۱','۲۷','۲۹','۳۳'],c:2},
 {id:'q11',q:'کدام قاره از همه بزرگ‌تر است؟',a:['آفریقا','آسیا','اروپا','استرالیا'],c:1},
 {id:'q12',q:'سرعت نور در خلأ نسبت به صوت چگونه است؟',a:['بیشتر است','کمتر است','برابر است','به دما وابسته است'],c:0}
];
function arcadeCatalog_(){
 var saved={};try{saved=JSON.parse(String(getSetting('arcadeCatalog')||'{}'))||{};}catch(e){saved={};}
 return ARCADE_DEFAULTS_.map(function(base){
  var item=saved[base.id]||{};
  return {id:base.id,title:base.title,description:base.description,url:base.url,kind:base.kind,enabled:item.enabled!==false};
 });
}
function getArcadeCatalog_(){
 var week=currentWeekKey(),rows=getSheetObjects('بازی‌های چندگانه');
 return {ok:true,games:arcadeCatalog_(),weekKey:week,leaderboards:arcadeCatalog_().filter(function(g){return g.id!=='flappy';}).map(function(g){
  return {gameId:g.id,items:rows.filter(function(r){return String(r.gameId)===g.id&&normalizeGameWeekKey_(r.weekKey)===week;}).sort(function(a,b){return Number(b.score||0)-Number(a.score||0);}).slice(0,10).map(function(r){return {playerName:String(r.playerName||'عضو'),score:Number(r.score||0)};})};
 })};
}
function saveArcadeCatalog_(p){
 masterNetworkAuth_(p.token);
 if(!Array.isArray(p.games))throw new Error('فهرست بازی‌ها معتبر نیست');
 var allowed={flappy:true,quiz:true,memory:true},next={};
 p.games.forEach(function(g){
  var id=String(g&&g.id||'');
  if(!allowed[id])throw new Error('شناسه بازی معتبر نیست');
  next[id]={enabled:g.enabled===true};
 });
 ['flappy','quiz','memory'].forEach(function(id){if(!next[id])next[id]={enabled:false};});
 setSetting('arcadeCatalog',JSON.stringify(next));
 return {ok:true,games:arcadeCatalog_()};
}
function arcadeQuestionSet_(){
 var pool=ARCADE_QUESTIONS_.slice();
 for(var i=pool.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1)),t=pool[i];pool[i]=pool[j];pool[j]=t;}
 return pool.slice(0,10);
}
function startArcadeRun_(p){
 var auth=requireToken(p.token,['member']),member=findMemberByPhone(auth.subject,true);
 if(!member||!truthy(member.active))throw new Error('حساب عضو پیدا نشد یا غیرفعال است');
 if(!hasApprovedRingRegistration_(auth.subject))throw new Error('برای بازی ابتدا عضویت تأییدشده در حلقه را تکمیل کن');
 var gameId=String(p.gameId||'');
 var game=arcadeCatalog_().filter(function(g){return g.id===gameId&&g.enabled&&g.id!=='flappy';})[0];
 if(!game)throw new Error('این بازی در حال حاضر فعال نیست');
 var runId='ar_'+Utilities.getUuid().replace(/-/g,'');
 var session={memberId:String(member.id),gameId:gameId,startedAt:Date.now()};
 var response={ok:true,runId:runId,gameId:gameId};
 if(gameId==='quiz'){
  var questions=arcadeQuestionSet_();
  session.answers={};questions.forEach(function(q){session.answers[q.id]=q.c;});
  response.questions=questions.map(function(q){return {id:q.id,question:q.q,choices:q.a};});
 }else{
  var sequence=[];for(var n=0;n<7;n++)sequence.push(1+Math.floor(Math.random()*9));
  session.sequence=sequence;response.sequence=sequence;
 }
 CacheService.getScriptCache().put('ARCADE_RUN_'+runId,JSON.stringify(session),1200);
 return response;
}
function submitArcadeRun_(p){
 var auth=requireToken(p.token,['member']),member=findMemberByPhone(auth.subject,true);
 if(!member||!truthy(member.active))throw new Error('حساب عضو پیدا نشد یا غیرفعال است');
 if(!hasApprovedRingRegistration_(auth.subject))throw new Error('برای ثبت نتیجه، عضویت تأییدشده در حلقه لازم است');
 var runId=String(p.runId||''),gameId=String(p.gameId||'');
 if(!/^ar_[A-Za-z0-9]{32}$/.test(runId))throw new Error('شناسه دور بازی معتبر نیست');
 var cache=CacheService.getScriptCache(),cachedResult=cache.get('ARCADE_RESULT_'+runId);
 if(cachedResult)return JSON.parse(cachedResult);
 var raw=cache.get('ARCADE_RUN_'+runId),session=null;
 try{session=raw?JSON.parse(raw):null;}catch(e){session=null;}
 if(!session||String(session.memberId)!==String(member.id)||String(session.gameId)!==gameId)throw new Error('دور بازی پیدا نشد یا منقضی شده است');
 var elapsed=Date.now()-Number(session.startedAt||0);
 if(!isFinite(elapsed)||elapsed<3500||elapsed>20*60*1000)throw new Error('زمان انجام بازی معتبر نیست');
 var score=0;
 if(gameId==='quiz'){
  if(!Array.isArray(p.answers)||p.answers.length!==10)throw new Error('پاسخ‌های آزمون کامل نیستند');
  var seen={};
  p.answers.forEach(function(a){
   var id=String(a&&a.id||''),value=Number(a&&a.choice);
   if(seen[id]||!Object.prototype.hasOwnProperty.call(session.answers,id)||!isFinite(value)||Math.floor(value)!==value||value<0||value>3)throw new Error('پاسخ آزمون معتبر نیست');
   seen[id]=true;if(session.answers[id]===value)score+=10;
  });
  if(Object.keys(seen).length!==10)throw new Error('همه پرسش‌ها باید پاسخ داده شوند');
 }else if(gameId==='memory'){
  if(!Array.isArray(p.answer)||p.answer.length!==session.sequence.length)throw new Error('پاسخ حافظه کامل نیست');
  var correct=0;
  for(var k=0;k<session.sequence.length;k++){if(Number(p.answer[k])===session.sequence[k])correct++;else break;}
  score=Math.round(correct/session.sequence.length*100);
 }else throw new Error('بازی ناشناخته است');
 var week=currentWeekKey(),sheet=getSheet('بازی‌های چندگانه'),rows=getSheetObjects('بازی‌های چندگانه'),existing=null;
 for(var r=0;r<rows.length;r++){if(String(rows[r].gameId)===gameId&&normalizeGameWeekKey_(rows[r].weekKey)===week&&String(rows[r].memberId)===String(member.id)){existing=rows[r];break;}}
 var saved=!existing||score>Number(existing.score||0);
 if(saved){
  var item={gameId:gameId,weekKey:week,memberId:String(member.id),playerName:String(member.nickname||member.name||'عضو'),score:score,updatedAt:nowIso()};
  if(existing){var pos=0,allValues=sheet.getDataRange().getValues(),headerValues=allValues[0].map(String),gameIx=headerValues.indexOf('gameId'),weekIx=headerValues.indexOf('weekKey'),memberIx=headerValues.indexOf('memberId');for(var z=1;z<allValues.length;z++){if(String(allValues[z][gameIx])===gameId&&normalizeGameWeekKey_(allValues[z][weekIx])===week&&String(allValues[z][memberIx])===String(member.id)){pos=z+1;break;}}if(pos)sheet.getRange(pos,1,1,HEADERS['بازی‌های چندگانه'].length).setValues([rowToArray('بازی‌های چندگانه',item)]);else sheet.appendRow(rowToArray('بازی‌های چندگانه',item));}
  else sheet.appendRow(rowToArray('بازی‌های چندگانه',item));
 }
 cache.remove('ARCADE_RUN_'+runId);
 var result={ok:true,score:score,saved:saved,leaderboard:getArcadeCatalog_().leaderboards.filter(function(x){return x.gameId===gameId;})[0].items};
 cache.put('ARCADE_RESULT_'+runId,JSON.stringify(result),1200);
 return result;
}


function getArcadeCoachStats_(p){
 var auth=requireCoachPermission(p.token,'game'),allowed={},members=getSheetObjects('اعضا');
 if(auth.isMaster){members.forEach(function(m){allowed[String(m.id)]=m;});}
 else{
  var mosqueIds={};getSheetObjects('مسئولان مسجد').forEach(function(x){if(normalizeCoachCode_(x.coachCode)===normalizeCoachCode_(auth.subject)&&truthy(x.active))mosqueIds[String(x.mosqueId)]=true;});
  getSheetObjects('عضویت‌های مسجد').forEach(function(x){if(mosqueIds[String(x.mosqueId)]&&String(x.status)==='تأیید شد')allowed[String(x.memberId)]=true;});
  getSheetObjects('ثبت‌نام حلقه').forEach(function(x){if(mosqueIds[String(x.mosqueId)]&&['تایید شد','تأیید شد'].indexOf(String(x.status))>=0)allowed[String(x.memberId)]=true;});
  var memberMap={};members.forEach(function(m){memberMap[String(m.id)]=m;});
  Object.keys(allowed).forEach(function(id){allowed[id]=memberMap[id]||true;});
 }
 var week=currentWeekKey(),multi=getSheetObjects('بازی‌های چندگانه').filter(function(r){return normalizeGameWeekKey_(r.weekKey)===week&&!!allowed[String(r.memberId)];});
 var arcade=arcadeCatalog_().filter(function(g){return g.id!=='flappy';}).map(function(g){return {gameId:g.id,title:g.title,items:multi.filter(function(r){return String(r.gameId)===g.id;}).sort(function(a,b){return Number(b.score||0)-Number(a.score||0);}).slice(0,10).map(function(r){return {playerName:String(r.playerName||'عضو'),score:Number(r.score||0)};})};});
 var flappy=getSheetObjects('بازی').filter(function(r){return normalizeGameWeekKey_(r.weekKey)===week&&!!allowed[String(r.memberId)];}).sort(function(a,b){return Number(b.score||0)-Number(a.score||0);}).slice(0,10).map(function(r){return {playerName:String(r.playerName||'عضو'),score:Number(r.score||0)};});
 arcade.unshift({gameId:'flappy',title:'پرنده رو رد کن',items:flappy});
 return {ok:true,weekKey:week,games:arcade,scope:auth.isMaster?'global':'managed-mosques'};
}
