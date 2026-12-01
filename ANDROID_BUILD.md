# ساخت APK حلقه‌یار

## معماری فعلی
- اپ Android بومی با Kotlin و WebView امن؛ **Capacitor استفاده نمی‌شود**.
- Application ID: `ir.halgheyar.app` — بعد از انتشار تغییر نکند.
- رابط HTML/CSS/JS و فونت‌ها هنگام Gradle `preBuild` از ریشه به assets کپی می‌شوند.
- JDK 17، Android Gradle Plugin 8.13.2 و Gradle 8.13.
- حداقل Android API 23.
- Workflow ساخت Debug: `.github/workflows/android-debug-apk.yml`.

## گرفتن APK آزمایشی
1. GitHub → Actions → **Build Android Debug APK**.
2. Run workflow (یا با تغییر فایل‌های برنامه روی main، ساخت خودکار).
3. پس از موفقیت، Artifact با نام `halqeyar-debug-apk` را دانلود کن.
4. روی گوشی نصب و موارد زیر را تست کن: باز شدن، ورود/ثبت‌نام، صفحات اصلی، اتصال اینترنت/API، بازگشت اندروید، اشتراک‌گذاری، لینک‌های خارجی و حالت آفلاین.

Debug APK فقط برای تست است؛ آن را برای انتشار عمومی مایکت استفاده نکن.

## نسخه Release و به‌روزرسانی
Workflow `.github/workflows/android-release.yml` برای APK امضاشده آماده است؛ اما نیازمند تنظیم Secrets است:
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

Keystore را خارج از GitHub نگه دار و چند نسخه پشتیبان رمزگذاری‌شده تهیه کن. هر نسخه عمومی باید با همان Application ID، همان کلید امضا و `versionCode` افزایشی ساخته شود. اولین نصب نسخه Release ممکن است اگر APK قبلی debug-signed بوده، نیاز به حذف یک‌باره داشته باشد؛ پس از آن آپدیت‌های هم‌امضا روی نسخه قبلی نصب می‌شوند.

قبل از انتشار در مایکت، نسخه Release روی گوشی واقعی آزمایش شود و سیاست/نیازهای جاری مایکت بررسی شود.
