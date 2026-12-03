# حلقه‌یار — Android

این پروژه یک پوستهٔ اندرویدی Kotlin دارد و رابط سایت را داخل WebView امن نمایش می‌دهد. فایل‌های HTML/CSS/JS، تصاویر و فونت‌ها هنگام ساخت از ریشهٔ مخزن به assets اپلیکیشن کپی می‌شوند. رابط داخل APK از نسخهٔ وب مستقل است، ولی هر دو به همان Google Apps Script متصل می‌مانند.

## مشخصات

- Application ID ثابت: `ir.halgheyar.app`
- حداقل Android: 6.0 (API 23)
- Java: 17
- WebView محلی با WebViewAssetLoader
- پل پیام‌رسانی محدود و قفل‌شده به مبدأ داخلی WebView با `WebMessageListener`؛ بدون `addJavascriptInterface`
- بدون `REQUEST_INSTALL_PACKAGES` و بدون نصب APK از داخل برنامه
- پیوندهای خارجی در مرورگر سیستم باز می‌شوند

## ساخت در Android Studio

1. پوشهٔ `android` را باز کن.
2. JDK 17 را برای Gradle انتخاب کن.
3. Gradle Sync را کامل کن.
4. از منوی Build گزینهٔ Build APK(s) را اجرا کن.

## امضای انتشار

پروژهٔ ۱۱۰ از کلید امضای Release اختصاصی خودش استفاده می‌کند؛ کلید پروژهٔ ۳۱۳ نباید جایگزین آن شود.

در مخزن ۱۱۰، از Settings → Secrets and variables → Actions این سه Secret را نگه دار:

- `SIGNING_KEYSTORE_BASE64`
- `SIGNING_STORE_PASSWORD`
- `SIGNING_KEY_ALIAS`

این مقادیر را در کد، فایل مخزن یا گفتگو قرار نده و Keystore را در مخزن آپلود نکن. کلید و Alias فعلی را بازتولید یا تعویض نکن.

## انتشار و به‌روزرسانی

1. مخزن ۱۱۰ → Actions → **Android signed release**.
2. Run workflow را اجرا کن و `version_name` و `version_code` جدید بده.
3. `version_code` باید از آخرین نسخهٔ منتشرشده بیشتر باشد.
4. پس از موفقیت Workflow، APK از GitHub Releases دریافت می‌شود.

**به‌روزرسانی خودکار داخل برنامه فعلاً غیرفعال است.** کد دانلود و اجرای نصب‌کننده و مجوز `REQUEST_INSTALL_PACKAGES` از برنامه حذف شده‌اند. برای به‌روزرسانی، APK را از صفحهٔ انتشار رسمی GitHub دریافت و نصب کن. انتشار نسخهٔ جدید باید با همان کلید ثابت انجام شود تا روی نسخهٔ Release قبلی نصب شود و نیازی به حذف برنامه نباشد.

## هشدار Google Play Protect

در نصب APK خارج از Google Play، Play Protect ممکن است برای برنامه‌ای که هنوز سابقه یا اعتبار شناخته‌شده‌ای نزد گوگل ندارد هشدار نشان دهد. پیام «Play Protect hasn't seen an app from this developer before» به‌تنهایی به معنی شناسایی بدافزار نیست؛ اما اصالت فایل باید با دریافت از Release رسمی و حفظ امضای ثابت بررسی شود. امضای ثابت به‌تنهایی تضمین حذف فوری این هشدار نیست.

## همگام‌سازی رابط

برای تغییر رابط وب، فایل‌های ریشهٔ مخزن را ویرایش کن. برای تغییرات مخصوص اندروید، فایل‌های داخل `android/app/src/main` را ویرایش کن. رابط وب در زمان ساخت APK بسته‌بندی می‌شود.

## امنیت WebView و کنترل‌های انتشار

- ارتباط بومی و JavaScript فقط از مبدأ HTTPS داخلی `appassets.androidplatform.net` پذیرفته می‌شود و پیام‌های فریم‌های فرعی رد می‌شوند.
- پل بومی از `WebMessageListener` و اسکریپت زمان شروع سند استفاده می‌کند؛ `addJavascriptInterface` حذف شده است.
- درخواست API فقط به endpoint مشخص Apps Script روی HTTPS پذیرفته می‌شود؛ اندازهٔ payload محدود است و مقصد redirect نیز اعتبارسنجی می‌شود.
- بارگذاری Leaflet در صفحات نقشه با Subresource Integrity و `crossorigin=anonymous` قفل شده است؛ این کنترل، دست‌کاری فایل CDN را تشخیص می‌دهد، اما همچنان برای دریافت فایل به CDN نیاز است.

## کنترل‌های امنیتی انتشار و پیگیری Play Protect

Workflow انتشار قبل از ساخت Release این کنترل‌ها را انجام می‌دهد:
- شناسهٔ برنامه باید `ir.halgheyar.app` باقی بماند.
- APK باید با همان گواهی ثابت پروژه امضا شده باشد؛ اثرانگشت SHA-256 مورد انتظار در Workflow قفل شده است تا تعویض ناخواستهٔ Keystore باعث انتشار نسخهٔ ناسازگار نشود.
- وجود مجوزهای حساس و غیرضروری از جمله `REQUEST_INSTALL_PACKAGES`، `QUERY_ALL_PACKAGES`، پیامک، مخاطبین، دوربین، میکروفون و موقعیت مکانی باعث توقف انتشار می‌شود.
- همراه هر Release فایل‌های `SHA256SUMS.txt` و `RELEASE_SECURITY.txt` منتشر می‌شوند تا هش APK و گزارش هویت/مجوزهای آن برای بررسی امنیتی در دسترس باشند.

**محدودیت مهم:** این کنترل‌ها کیفیت و ثبات بستهٔ انتشار را بهتر می‌کنند؛ اما هشدار Play Protect با متن «Play Protect hasn't seen an app from this developer before» یک هشدار شناخت/اعتبار است و صرفاً با تغییر کد، نسخه یا نام برنامه قابل حذف تضمینی نیست. برای درخواست بررسی رسمی، مالک برنامه باید APK همان نسخه را در VirusTotal بارگذاری کند، SHA-256 گزارش‌شده را بردارد و فرم رسمی اعتراض/بررسی Play Protect را با شناسهٔ بسته و اطلاعات توسعه‌دهنده تکمیل کند. اسکن VirusTotal جایگزین بررسی گوگل یا تضمین حذف هشدار نیست.

- راهنمای رسمی پیام‌های هشدار: https://developers.google.com/android/play-protect/warning-strings
- راهنمای توسعه‌دهندگان: https://developers.google.com/android/play-protect/warning-dev-guidance
- فرم رسمی اعتراض: https://support.google.com/googleplay/android-developer/contact/protectappeals

نسخهٔ قبلی منتشرشده v1.0.8 است؛ اصلاحات رابط در نسخهٔ بعدی v1.0.9 با همان کلید امضا و versionCode بالاتر منتشر می‌شوند. هشدار شناخت Play Protect با ساخت نسخهٔ تازه به‌تنهایی حذف‌شدنش تضمین نمی‌شود.

