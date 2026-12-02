# ساخت APK حلقه‌یار

## معماری فعلی
- اپلیکیشن اندروید بومی با Kotlin و WebView امن؛ Capacitor استفاده نمی‌شود.
- Application ID ثابت: `ir.halgheyar.app`؛ پس از انتشار تغییر نکند.
- فایل‌های HTML/CSS/JS، تصاویر و فونت‌ها هنگام Gradle `preBuild` از ریشه مخزن به assets کپی می‌شوند.
- JDK 17، Android Gradle Plugin 8.13.2، Gradle 8.13 و حداقل Android API 23.

## APK آزمایشی (Debug)
1. GitHub → Actions → **Build Android Debug APK**.
2. Run workflow را اجرا کن.
3. پس از موفقیت، Artifact با نام `halqeyar-debug-apk` را دریافت کن.
4. روی گوشی تست کن: بازشدن، ورود/ثبت‌نام، API، صفحات، بازگشت اندروید، لینک‌های خارجی و اعلان‌ها.

نسخه Debug برای انتشار عمومی مناسب نیست. اگر نسخه Debug روی گوشی نصب باشد، نصب نخستین نسخه Release با امضای متفاوت ممکن است نیازمند حذف نسخه Debug باشد؛ از داده‌های مهم حساب/برنامه مطمئن شو.

## ساخت کلید Release (یک‌بار برای همیشه)

این کار را روی رایانه‌ای امن انجام بده که فقط خودت به آن دسترسی داری. JDK 17 باید نصب باشد. در ترمینال اجرا کن:

```bash
keytool -genkeypair -v \
  -keystore halqeyar-release.jks \
  -alias halqeyar \
  -keyalg RSA -keysize 4096 \
  -validity 10000
```

- برای فایل Keystore و کلید، رمز قوی و متفاوت انتخاب کن.
- نام و رمز Alias را دقیق نگه دار.
- فایل `halqeyar-release.jks` و رمزها را در GitHub، پیام‌رسان یا مخزن عمومی قرار نده.
- دست‌کم دو نسخه پشتیبان رمزگذاری‌شده و آفلاین از Keystore نگه دار. گم‌شدن کلید می‌تواند امکان انتشار به‌روزرسانی سازگار را از بین ببرد.
- فایل Keystore را به هیچ‌کس ارسال نکن؛ برای تنظیم GitHub Secrets فقط از رایانه خودت استفاده کن.

برای تبدیل Keystore به Base64:
- Linux: `base64 -w 0 halqeyar-release.jks`
- macOS: `base64 < halqeyar-release.jks | tr -d '\\n'`
- PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("halqeyar-release.jks"))`

## تنظیم GitHub Secrets

در مخزن GitHub به Settings → Secrets and variables → Actions → New repository secret برو و این چهار Secret را بساز:

| نام Secret | مقدار |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | متن Base64 فایل Keystore |
| `ANDROID_KEYSTORE_PASSWORD` | رمز Keystore |
| `ANDROID_KEY_ALIAS` | نام Alias، مثلاً `halqeyar` |
| `ANDROID_KEY_PASSWORD` | رمز کلید Alias |

مقادیر را در کد، فایل workflow یا گفتگو قرار نده. اگر هرکدام افشا شد، آن را محرمانه تلقی کن و برای امنیت اقدام مناسب انجام بده.

## ساخت نسخه Release امضاشده

پس از تنظیم هر چهار Secret:
1. GitHub → Actions → **Android signed release**.
2. Run workflow را انتخاب کن.
3. `version_name` را مانند `1.0.0` وارد کن.
4. `version_code` را عدد صحیحی بزرگ‌تر از نسخه منتشرشده قبلی قرار بده (مثلاً `1` برای اولین انتشار).
5. اجرا را شروع کن. APK امضاشده در GitHub Release قرار می‌گیرد.

هر به‌روزرسانی عمومی باید Application ID یکسان، همان Keystore و Alias، و `versionCode` افزایشی داشته باشد. هرگز کلید امضا را عوض نکن.

## پیش از انتشار در مایکت
- APK Release را روی گوشی واقعی نصب و آزمایش کن.
- ارتقا از نسخه قبلی را بدون حذف برنامه آزمایش کن.
- مجوزها و رفتار شبکه را بازبینی کن.
- هشدار Play Protect را تضمین‌شده قابل حذف فرض نکن؛ امضای Release هویت ثابت برنامه را فراهم می‌کند، اما به‌تنهایی تضمین تأیید گوگل نیست.
- نسخه Debug را برای کاربران عمومی توزیع نکن.
