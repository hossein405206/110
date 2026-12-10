# حلقه‌یار — شبکهٔ مساجد شهرستان

سامانهٔ موبایل‌محور مدیریت حلقه‌ها، حضور و غیاب، نظارت، ثبت‌نام اردو و اعلان‌ها. نسخهٔ فعلی: فرانت‌اند `7.0.1`، بک‌اند `4.53.0` (مرجع: `js/main.js` و `apps-script/Code.gs`).

## معماری

| بخش | فناوری | مسیر |
|---|---|---|
| فرانت‌اند | HTML/CSS/JavaScript خالص، بدون build، GitHub Pages، PWA | `*.html`، `css/`، `js/`، `service-worker.js` |
| بک‌اند (API) | Google Apps Script Web App | `apps-script/Code.gs` |
| پایگاه داده / فایل | Google Sheets / Google Drive | تعریف شیت‌ها در `setup()` |
| اعلان | Firebase Cloud Messaging (Service Account در Script Properties) | `Code.gs`، `android/` |
| اندروید | Kotlin WebView + FCM | `android/` — راهنما: `ANDROID_BUILD.md` |

نشانی API فقط در `js/main.js` نگه‌داری می‌شود؛ صفحه‌ها از `KanoonApp.api` استفاده می‌کنند.

## اجرا و بررسی محلی

- اجرای فرانت‌اند: `python3 -m http.server 8080` و باز کردن `http://localhost:8080` (build لازم نیست).
- بررسی کیفیت: `node scripts/quality-check.mjs` (نحو JS/Apps Script، CSS، شناسه‌ها، پیوندها، هم‌نسخه‌بودن و هماهنگی نسخهٔ فرانت و بک).
- تغییر نسخهٔ کش مرورگر: `node scripts/bump-version.mjs X.Y.Z` (همهٔ `?v=`ها، `main.js` و `service-worker.js` را یکجا عوض می‌کند).
- CSS: `css/halqeh-ds.css` باید آخرین stylesheet هر صفحه بماند.

## انتشار بک‌اند (یک روش برای همیشه)

1. `apps-script/Code.gs` را در پروژهٔ Apps Script جایگزین و ذخیره کن.
2. فقط اگر نسخه ستون/شیت تازه می‌سازد (در `docs/CHANGELOG.md` ذکر شده): `setup()` را یک‌بار اجرا کن.
3. **Deploy → Manage deployments → Edit → New version → Deploy** (Deployment جدید نساز؛ نشانی باید ثابت بماند).
4. تنظیم Web App: `Execute as: Me`، `Who has access: Anyone`.
5. `?action=ping` باید دقیقاً همان `APP_VERSION` داخل `Code.gs` را برگرداند.

## Script Propertiesهای لازم

`MASTER_COACH_PHONE`، `MASTER_COACH_CODE` (و اختیاری `MASTER_COACH_NAME`)، `FCM_PROJECT_ID`، `FCM_CLIENT_EMAIL`، `FCM_PRIVATE_KEY`. مقدار `AUTH_SECRET` خودکار ساخته می‌شود. هیچ کلید یا رمزی را در GitHub یا APK نگذار.

## مستندات بیشتر

- `docs/PROJECT-ANALYSIS.md` — تحلیل کامل ساختار، ریسک‌ها و کارهای باقی‌مانده
- `docs/CHANGELOG.md` — تاریخچهٔ کامل تغییرات (README قدیمی بدون حذف)
- `ARCHITECTURE.md`، `ANDROID_BUILD.md`، `docs/multi-mosque-*.md`، `apps-script/README.md`
