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

## استفاده از امضای ثابت پروژهٔ ۳۱۳

پروژهٔ ۳۱۳ از چهار Secret با نام‌های زیر برای کلید امضای Release استفاده می‌کند. برای اینکه حلقه‌یار ۱۱۰ با همان هویت امضاکننده ساخته شود، **همان فایل Keystore و همان مقادیر قبلی** را در Secrets مخزن ۱۱۰ نیز تنظیم کن؛ کلید جدید نساز.

مقادیر Secretهای مخزن ۳۱۳ قابل بازیابی یا انتقال خودکار از طریق GitHub API نیستند. اگر فایل Keystore اصلی را در پشتیبان امن داری، همان فایل را استفاده کن. هرگز فایل یا رمزها را در گفتگو، Issue، Commit یا فایل عمومی مخزن قرار نده.

در مخزن GitHub پروژهٔ ۱۱۰ به Settings → Secrets and variables → Actions → New repository secret برو و همین چهار Secret را با مقادیر دقیق پروژهٔ ۳۱۳ بساز:

| نام Secret | مقدار |
|---|---|
| `SIGNING_KEYSTORE_BASE64` | متن Base64 فایل Keystore |
| `SIGNING_STORE_PASSWORD` | رمز Keystore |
| `SIGNING_KEY_ALIAS` | نام Alias، مثلاً `halqeyar` |
| `SIGNING_KEY_PASSWORD` | رمز کلید Alias |

مقادیر را در کد، فایل workflow یا گفتگو قرار نده. اگر هرکدام افشا شد، آن را محرمانه تلقی کن و برای امنیت اقدام مناسب انجام بده.

## ساخت نسخه Release امضاشده

پس از تنظیم هر چهار Secret:
1. GitHub → Actions → **Android signed release**.
2. Run workflow را انتخاب کن.
3. `version_name` را مانند `1.0.0` وارد کن.
4. `version_code` را عدد صحیحی بزرگ‌تر از نسخه منتشرشده قبلی قرار بده (مثلاً `1` برای اولین انتشار).
5. اجرا را شروع کن. APK امضاشده در GitHub Release قرار می‌گیرد.

هر به‌روزرسانی عمومی باید Application ID ثابت `ir.halgheyar.app`، همان Keystore و Alias، و `versionCode` افزایشی داشته باشد. هرگز کلید امضا را عوض نکن. امضای یکسان به‌تنهایی جایگزینی برنامه‌ای با `applicationId` متفاوت را ممکن نمی‌کند؛ شناسهٔ برنامهٔ ۱۱۰ با ۳۱۳ متفاوت است و نباید از ۱۱۰ به ۳۱۳ تغییر کند.

اگر نسخهٔ فعلی نصب‌شده با کلید Debug امضا شده باشد، نصب نخستین Release با کلید ثابت ممکن است یک‌بار نیازمند حذف نسخهٔ Debug شود؛ پس از مهاجرت به Release ثابت، به‌روزرسانی‌های بعدی باید با همان کلید و `versionCode` بالاتر نصب شوند.

## پیش از انتشار در مایکت
- APK Release را روی گوشی واقعی نصب و آزمایش کن.
- ارتقا از نسخه قبلی را بدون حذف برنامه آزمایش کن.
- مجوزها و رفتار شبکه را بازبینی کن.
- هشدار Play Protect را تضمین‌شده قابل حذف فرض نکن؛ امضای Release هویت ثابت برنامه را فراهم می‌کند، اما به‌تنهایی تضمین تأیید گوگل نیست.
- نسخه Debug را برای کاربران عمومی توزیع نکن.
