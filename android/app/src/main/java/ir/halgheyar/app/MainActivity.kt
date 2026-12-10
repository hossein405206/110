package ir.halgheyar.app

import android.content.Intent
import android.content.ActivityNotFoundException
import android.content.Context
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import android.webkit.JavascriptInterface
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import android.graphics.Color
import android.net.Uri
import android.widget.Toast
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.fragment.app.FragmentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.biometric.BiometricPrompt
import androidx.biometric.BiometricManager
import androidx.core.content.ContextCompat
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.net.HttpURLConnection
import java.net.URL
import com.google.firebase.messaging.FirebaseMessaging

class MainActivity : FragmentActivity() {
    companion object {
        @Volatile private var active: MainActivity? = null
        fun recordPushForOpenApp(context: Context, title: String, body: String): Boolean {
            val activity = active ?: return false
            if (!activity.webReady) return false
            activity.runOnUiThread { activity.appendPushToInbox(title, body) }
            return true
        }

        fun refreshFcmTokenInOpenApp(token: String): Boolean {
            val activity = active ?: return false
            if (!activity.webReady || token.isBlank()) return false
            val value = JSONObject.quote(token)
            activity.runOnUiThread {
                activity.webView.evaluateJavascript(
                    "window.__halqehRegisterFcmToken && window.__halqehRegisterFcmToken($value);",
                    null
                )
            }
            return true
        }
        private const val APP_HOST = "appassets.androidplatform.net"
        private const val HOME_URL = "https://$APP_HOST/assets/site/index.html"
    }
    private lateinit var webView: WebView
    private lateinit var container: FrameLayout
    private lateinit var offlineBanner: TextView
    private lateinit var assetLoader: WebViewAssetLoader
    private lateinit var connectivityManager: ConnectivityManager
    private var networkCallback: ConnectivityManager.NetworkCallback? = null
    private var pendingGeoCallback: android.webkit.GeolocationPermissions.Callback? = null
    private var pendingGeoOrigin: String? = null
    @Volatile private var webReady = false

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)

        // Keep the WebView inside the safe content area; Android reserves system-bar insets.
        WindowCompat.setDecorFitsSystemWindows(window, true)
        window.statusBarColor = Color.rgb(23, 107, 103)
        window.navigationBarColor = Color.rgb(16, 26, 44)

        container = FrameLayout(this)

        webView = WebView(this)
        active = this
        container.addView(webView, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ))

        offlineBanner = TextView(this).apply {
            text = "اتصال اینترنت برقرار نیست؛ بعضی امکانات در دسترس نخواهند بود"
            textSize = 13f
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.rgb(139, 46, 62))
            gravity = Gravity.CENTER
            setPadding(20, 12, 20, 12)
            visibility = View.GONE
            elevation = 12f
            contentDescription = "وضعیت اتصال اینترنت"
        }
        container.addView(offlineBanner, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.WRAP_CONTENT,
            Gravity.TOP
        ))

        setContentView(container)
        ensureFcmNotificationChannel()
        WindowInsetsControllerCompat(window, container).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }

        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        configureWebView()
        webView.addJavascriptInterface(HalqehBridge(), "HalqehNative")
        setupNetworkMonitoring()
        FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
            getSharedPreferences("halqeh_firebase", MODE_PRIVATE)
                .edit().putString("fcm_token", token).apply()
        }
        if (savedInstanceState == null) webView.loadUrl(HOME_URL)
        else webView.restoreState(savedInstanceState)
        requestRequiredNotificationPermission()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })
    }


    private inner class HalqehBridge {
        @JavascriptInterface
        fun getFcmToken(): String = getSharedPreferences("halqeh_firebase", MODE_PRIVATE)
            .getString("fcm_token", "") ?: ""

        @JavascriptInterface
        fun setMemberSessionActive(active: Boolean) {
            getSharedPreferences("halqeh_firebase", MODE_PRIVATE).edit()
                .putBoolean("member_session_active", active).apply()
        }

        @JavascriptInterface
        fun clearPendingPushHistory() {
            getSharedPreferences("halqeh_push_history", MODE_PRIVATE).edit()
                .remove("pending").apply()
        }

        @JavascriptInterface
        fun hasCoachBiometricSession(): Boolean = getSharedPreferences("coach_biometric", MODE_PRIVATE).contains("payload")

        @JavascriptInterface
        fun saveCoachBiometricSession(payload: String): Boolean {
            if (payload.length > 12000) return false
            return try {
                val cipher = Cipher.getInstance("AES/GCM/NoPadding")
                cipher.init(Cipher.ENCRYPT_MODE, coachBiometricKey())
                val encrypted = cipher.doFinal(payload.toByteArray(Charsets.UTF_8))
                getSharedPreferences("coach_biometric", MODE_PRIVATE).edit()
                    .putString("payload", Base64.encodeToString(cipher.iv + encrypted, Base64.NO_WRAP)).apply()
                true
            } catch (_: Exception) { false }
        }

        @JavascriptInterface
        fun authenticateCoachSession(callbackId: String) {
            if (!callbackId.matches(Regex("bio_[A-Za-z0-9_]{1,60}"))) return
            if (!hasCoachBiometricSession() || !canUseStrongBiometrics()) { deliverBiometricResult(callbackId, "", "ورود بیومتریک روی این دستگاه آماده نیست."); return }
            val prompt = BiometricPrompt(this@MainActivity, ContextCompat.getMainExecutor(this@MainActivity), object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    super.onAuthenticationSucceeded(result)
                    val value = try {
                        val packed = Base64.decode(getSharedPreferences("coach_biometric", MODE_PRIVATE).getString("payload", "") ?: "", Base64.NO_WRAP)
                        if (packed.size <= 12) throw IllegalStateException("invalid")
                        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
                        cipher.init(Cipher.DECRYPT_MODE, coachBiometricKey(), GCMParameterSpec(128, packed.copyOfRange(0, 12)))
                        String(cipher.doFinal(packed.copyOfRange(12, packed.size)), Charsets.UTF_8)
                    } catch (_: Exception) { "" }
                    deliverBiometricResult(callbackId, value, if (value.isBlank()) "نشست ذخیره‌شده معتبر نیست؛ با کد مربی وارد شو." else "")
                }
                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                    super.onAuthenticationError(errorCode, errString); deliverBiometricResult(callbackId, "", errString.toString())
                }
            })
            prompt.authenticate(BiometricPrompt.PromptInfo.Builder().setTitle("ورود امن مربی")
                .setSubtitle("برای ورود به پنل مربیان، هویت خود را تأیید کن")
                .setNegativeButtonText("انصراف")
                .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG).build())
        }

        @JavascriptInterface
        fun canUseStrongBiometrics(): Boolean = BiometricManager.from(this@MainActivity)
            .canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) == BiometricManager.BIOMETRIC_SUCCESS

        @JavascriptInterface
        fun clearCoachBiometricSession() { getSharedPreferences("coach_biometric", MODE_PRIVATE).edit().clear().apply() }

        @JavascriptInterface
        fun getAppVersion(): String {
            return try {
                packageManager.getPackageInfo(packageName, 0).versionName ?: "1.0.0"
            } catch (_: Exception) { "1.0.0" }
        }

        @JavascriptInterface
        fun postApi(apiUrl: String, payloadJson: String, callbackId: String) {
            if (!callbackId.matches(Regex("api_[A-Za-z0-9_]{1,80}"))) return
            if (payloadJson.length > 250_000) {
                deliverNativeApiResult(callbackId, "", "درخواست بیش از اندازه بزرگ است.")
                return
            }
            val endpoint = try { Uri.parse(apiUrl) } catch (_: Exception) { null }
            if (endpoint == null || endpoint.scheme != "https" || endpoint.host != "script.google.com" ||
                !Regex("^/macros/s/[A-Za-z0-9_-]+/exec/?$").matches(endpoint.path ?: "")) {
                deliverNativeApiResult(callbackId, "", "نشانی سرور حلقه‌یار معتبر نیست.")
                return
            }

            Thread {
                var connection: HttpURLConnection? = null
                try {
                    var activeConnection = (URL(apiUrl).openConnection() as HttpURLConnection).apply {
                        instanceFollowRedirects = false
                        connectTimeout = 15_000
                        readTimeout = 30_000
                        requestMethod = "POST"
                        doOutput = true
                        setRequestProperty("Content-Type", "text/plain;charset=utf-8")
                        setRequestProperty("Accept", "application/json")
                        setRequestProperty("User-Agent", "HalqehYar-Android")
                    }
                    connection = activeConnection
                    activeConnection.outputStream.use { it.write(payloadJson.toByteArray(Charsets.UTF_8)) }

                    var responseCode = activeConnection.responseCode
                    val responseBody = if (responseCode in 300..399) {
                        val location = activeConnection.getHeaderField("Location")
                            ?: throw IllegalStateException("سرور نشانی پاسخ را برنگرداند.")
                        val redirectUrl = URL(URL(apiUrl), location)
                        val redirectUri = Uri.parse(redirectUrl.toString())
                        if (redirectUri.scheme != "https" ||
                            redirectUri.host !in setOf("script.googleusercontent.com", "script.google.com")) {
                            throw IllegalStateException("مسیر پاسخ سرور معتبر نیست.")
                        }
                        activeConnection.disconnect()
                        activeConnection = (redirectUrl.openConnection() as HttpURLConnection).apply {
                            instanceFollowRedirects = true
                            connectTimeout = 15_000
                            readTimeout = 30_000
                            requestMethod = "GET"
                            setRequestProperty("Accept", "application/json")
                            setRequestProperty("User-Agent", "HalqehYar-Android")
                        }
                        connection = activeConnection
                        responseCode = activeConnection.responseCode
                        val stream = if (responseCode in 200..299) activeConnection.inputStream else activeConnection.errorStream
                        stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
                    } else {
                        val stream = if (responseCode in 200..299) activeConnection.inputStream else activeConnection.errorStream
                        stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
                    }
                    if (responseCode !in 200..299) {
                        throw IllegalStateException("پاسخ سرور ناموفق بود (HTTP $responseCode).")
                    }
                    if (responseBody.isBlank()) throw IllegalStateException("پاسخ سرور خالی بود.")
                    deliverNativeApiResult(callbackId, responseBody, null)
                } catch (error: Exception) {
                    deliverNativeApiResult(callbackId, "", error.message ?: "ارتباط با سرور برقرار نشد.")
                } finally {
                    connection?.disconnect()
                }
            }.start()
        }

        private fun deliverNativeApiResult(callbackId: String, body: String, error: String?) {
            val id = JSONObject.quote(callbackId)
            val payload = JSONObject.quote(body)
            val message = JSONObject.quote(error ?: "")
            runOnUiThread {
                webView.evaluateJavascript(
                    "window.__halqehNativeApiResult && window.__halqehNativeApiResult($id, $payload, $message);",
                    null
                )
            }
        }

        @JavascriptInterface
        fun shareText(text: String) {
            runOnUiThread {
                val send = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_TEXT, text.take(4000))
                }
                startActivity(Intent.createChooser(send, "اشتراک‌گذاری حلقه‌یار"))
            }
        }

        @JavascriptInterface
        fun setSystemBarsDark(isDark: Boolean) {
            runOnUiThread {
                WindowInsetsControllerCompat(window, container).apply {
                    isAppearanceLightStatusBars = !isDark
                    isAppearanceLightNavigationBars = !isDark
                }
            }
        }

        @JavascriptInterface
        fun showLocalNotification(title: String, body: String) {
            this@MainActivity.showLocalNotification(title.take(80), body.take(500))
        }

        @JavascriptInterface
        fun addPushToNotificationCenter(title: String, body: String) {
            val t = JSONObject.quote(title.take(100)); val b = JSONObject.quote(body.take(1000))
            runOnUiThread { webView.evaluateJavascript("(function(){try{var pref=JSON.parse(localStorage.getItem('halqeyar.preferences.v1')||'{}'),member=JSON.parse(localStorage.getItem('kanoon_member')||'null');if(pref.inAppNotifications===false||!member||!member.token)return;var a=JSON.parse(localStorage.getItem('hy.notice.list')||'[]');a.unshift({title:$t,body:$b,date:new Date().toLocaleDateString('fa-IR'),read:false});localStorage.setItem('hy.notice.list',JSON.stringify(a.slice(0,50)));}catch(e){}})();", null) }
        }
    }

    private fun coachBiometricKey(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        val alias = "halqehyar_coach_biometric_v1"
        (store.getKey(alias, null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setRandomizedEncryptionRequired(true).build())
        return generator.generateKey()
    }

    private fun deliverBiometricResult(callbackId: String, payload: String, error: String) {
        val id = JSONObject.quote(callbackId); val data = JSONObject.quote(payload); val message = JSONObject.quote(error)
        runOnUiThread { webView.evaluateJavascript("window.__halqehCoachBiometricResult && window.__halqehCoachBiometricResult($id,$data,$message);", null) }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == 411 && (grantResults.isEmpty() || grantResults[0] != android.content.pm.PackageManager.PERMISSION_GRANTED)) showNotificationBlockedScreen()
        if (requestCode == 412) {
            val granted = grantResults.isNotEmpty() && grantResults[0] == android.content.pm.PackageManager.PERMISSION_GRANTED
            pendingGeoCallback?.invoke(pendingGeoOrigin, granted, false)
            pendingGeoCallback = null; pendingGeoOrigin = null
        }
    }

    private fun ensureFcmNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.createNotificationChannel(NotificationChannel("halqeh_notifications", "اعلان‌های حلقه‌یار", NotificationManager.IMPORTANCE_DEFAULT))
        }
    }

    private fun requestRequiredNotificationPermission() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 411)
        } else if (!NotificationManagerCompat.from(this).areNotificationsEnabled()) showNotificationBlockedScreen()
    }

    private fun showNotificationBlockedScreen() {
        runOnUiThread {
            if (container.findViewWithTag<View>("notification-blocked") != null) return@runOnUiThread
            val gate = LinearLayout(this).apply {
                tag = "notification-blocked"; orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER
                setPadding(30, 36, 30, 36); setBackgroundColor(Color.rgb(150, 24, 42))
                addView(TextView(this@MainActivity).apply { text = "متأسفانه ورود شما مجاز نیست"; textSize = 22f; setTextColor(Color.WHITE); gravity = Gravity.CENTER; typeface = android.graphics.Typeface.DEFAULT_BOLD })
                addView(TextView(this@MainActivity).apply { text = "برای استفاده از حلقه‌یار، فعال‌بودن اعلان‌ها الزامی است. از تنظیمات گوشی اجازهٔ اعلان را فعال کن."; textSize = 15f; setTextColor(Color.WHITE); gravity = Gravity.CENTER; setPadding(0, 18, 0, 24) })
                addView(TextView(this@MainActivity).apply { text = "رفتن به تنظیمات اعلان‌ها"; textSize = 15f; setTextColor(Color.rgb(120, 20, 35)); gravity = Gravity.CENTER; setPadding(22, 14, 22, 14); setBackgroundColor(Color.WHITE); setOnClickListener { startActivity(Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, packageName)) } })
            }
            container.addView(gate, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT)); gate.bringToFront()
        }
    }

    private fun showLocalNotification(title: String, body: String) {
        runOnUiThread {
            if (Build.VERSION.SDK_INT >= 33 &&
                checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 410)
                return@runOnUiThread
            }
            val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                manager.createNotificationChannel(
                    NotificationChannel("halqeh_updates", "اعلان‌های حلقه‌یار", NotificationManager.IMPORTANCE_DEFAULT)
                )
            }
            val notification = NotificationCompat.Builder(this@MainActivity, "halqeh_updates")
                .setSmallIcon(R.drawable.ic_halqeh_yar)
                .setContentTitle(title)
                .setContentText(body.take(180))
                .setStyle(NotificationCompat.BigTextStyle().bigText(body))
                .setAutoCancel(true)
                .build()
            NotificationManagerCompat.from(this@MainActivity).notify(
                (System.currentTimeMillis() % Int.MAX_VALUE).toInt(), notification
            )
        }
    }

    private fun configureWebView() {
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            javaScriptCanOpenWindowsAutomatically = false
            setSupportMultipleWindows(false)
            mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
        }
        webView.webChromeClient = object : WebChromeClient() {
            override fun onGeolocationPermissionsShowPrompt(origin: String?, callback: android.webkit.GeolocationPermissions.Callback?) {
                if (origin == null || callback == null) return
                if (checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED ||
                    checkSelfPermission(android.Manifest.permission.ACCESS_COARSE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED) {
                    callback.invoke(origin, true, false)
                } else {
                    pendingGeoOrigin = origin; pendingGeoCallback = callback
                    requestPermissions(arrayOf(android.Manifest.permission.ACCESS_FINE_LOCATION, android.Manifest.permission.ACCESS_COARSE_LOCATION), 412)
                }
            }
        }
        webView.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                webReady = true
                webView.evaluateJavascript(
                    "(function(){try{var m=JSON.parse(localStorage.getItem('kanoon_member')||'null'),o=JSON.parse(localStorage.getItem('kanoon_official')||'null');var coach=!!sessionStorage.getItem('coach_token');var active=!!(m&&m.token&&!coach&&!(o&&o.token));if(!active)localStorage.removeItem('hy.notice.list');if(window.HalqehNative&&window.HalqehNative.setMemberSessionActive)window.HalqehNative.setMemberSessionActive(active);}catch(e){}})();",
                    null
                )
                drainPendingPushHistory()
                val savedFcmToken = getSharedPreferences("halqeh_firebase", MODE_PRIVATE)
                    .getString("fcm_token", "") ?: ""
                if (savedFcmToken.isNotBlank()) refreshFcmTokenInOpenApp(savedFcmToken)
                consumePushIntent(intent)
            }
            override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest): android.webkit.WebResourceResponse? {
                val uri = request.url
                val localResponse = assetLoader.shouldInterceptRequest(uri)
                if (localResponse != null) return localResponse
                if (uri.scheme == "https" && uri.host == APP_HOST) {
                    return android.webkit.WebResourceResponse(
                        "text/plain", "utf-8", 403, "Forbidden", emptyMap(),
                        ByteArrayInputStream(ByteArray(0))
                    )
                }
                return null
            }

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest): Boolean {
                val uri = request.url
                if (uri.scheme == "https" && uri.host == APP_HOST && uri.path?.startsWith("/assets/") == true) return false
                if (uri.host == APP_HOST) return true
                if (uri.scheme !in setOf("https", "mailto", "tel")) return true
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, uri))
                    true
                } catch (_: ActivityNotFoundException) {
                    true
                }
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: android.webkit.WebResourceError?
            ) {
                super.onReceivedError(view, request, error)
                if (request?.isForMainFrame == true) showLoadError()
            }
        }
    }

    private fun setupNetworkMonitoring() {
        connectivityManager = getSystemService(ConnectivityManager::class.java)
        val request = NetworkRequest.Builder()
            .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            .build()

        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                runOnUiThread {
                    updateNetworkStatus()
                }
            }

            override fun onLost(network: Network) {
                runOnUiThread { updateNetworkStatus() }
            }

            override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) {
                runOnUiThread { updateNetworkStatus() }
            }
        }
        networkCallback = callback
        connectivityManager.registerNetworkCallback(request, callback)
        updateNetworkStatus()

        offlineBanner.setOnClickListener {
            if (hasValidatedInternet()) {
                offlineBanner.visibility = View.GONE
                webView.reload()
            }
        }
    }

    private fun hasValidatedInternet(): Boolean {
        val network = connectivityManager.activeNetwork ?: return false
        val capabilities = connectivityManager.getNetworkCapabilities(network) ?: return false
        return capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
            capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
    }

    private fun updateNetworkStatus() {
        val offline = !hasValidatedInternet()
        offlineBanner.visibility = if (offline) View.VISIBLE else View.GONE
        offlineBanner.isClickable = !offline
        offlineBanner.alpha = if (offline) 1f else 0f
    }

    private fun showLoadError() {
        if (container.findViewWithTag<View>("load-error") != null) return
        val message = TextView(this).apply {
            tag = "load-error"
            text = "بارگذاری صفحه با مشکل روبه‌رو شد. اتصال اینترنت را بررسی و دوباره تلاش کن.\n\nبرای تلاش مجدد لمس کن"
            textSize = 16f
            gravity = Gravity.CENTER
            setTextColor(Color.rgb(250, 244, 230))
            setBackgroundColor(Color.rgb(16, 26, 44))
            setPadding(40, 40, 40, 40)
            setOnClickListener {
                container.removeView(this)
                webView.loadUrl(HOME_URL)
            }
        }
        container.addView(message, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ))
        message.bringToFront()
    }

    override fun onResume() {
        super.onResume()
        if (::container.isInitialized) {
            if (NotificationManagerCompat.from(this).areNotificationsEnabled()) {
                container.findViewWithTag<View>("notification-blocked")?.let { container.removeView(it) }
            } else {
                showNotificationBlockedScreen()
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (webView.url != null) consumePushIntent(intent)
    }

    private fun appendPushToInbox(title: String, body: String) {
        val t = JSONObject.quote(title.take(100)); val b = JSONObject.quote(body.take(1000))
        webView.evaluateJavascript("(function(){try{var pref=JSON.parse(localStorage.getItem('halqeyar.preferences.v1')||'{}'),member=JSON.parse(localStorage.getItem('kanoon_member')||'null');if(pref.inAppNotifications===false||!member||!member.token)return;var a=JSON.parse(localStorage.getItem('hy.notice.list')||'[]');a.unshift({title:$t,body:$b,date:new Date().toLocaleDateString('fa-IR'),read:false});localStorage.setItem('hy.notice.list',JSON.stringify(a.slice(0,50)));}catch(e){}})();", null)
    }

    private fun drainPendingPushHistory() {
        val prefs = getSharedPreferences("halqeh_push_history", MODE_PRIVATE)
        val raw = prefs.getString("pending", "[]") ?: "[]"
        if (raw == "[]" || raw.isBlank()) return
        prefs.edit().remove("pending").apply()
        val encoded = JSONObject.quote(raw)
        webView.evaluateJavascript("(function(){try{var pref=JSON.parse(localStorage.getItem('halqeyar.preferences.v1')||'{}'),member=JSON.parse(localStorage.getItem('kanoon_member')||'null');if(pref.inAppNotifications===false||!member||!member.token)return;var p=JSON.parse($encoded),a=JSON.parse(localStorage.getItem('hy.notice.list')||'[]');p.forEach(function(x){x.date=x.date||new Date().toLocaleDateString('fa-IR');x.read=false;a.unshift(x)});localStorage.setItem('hy.notice.list',JSON.stringify(a.slice(0,50)));}catch(e){}})();", null)
    }

    private fun consumePushIntent(source: Intent?) {
        val title = source?.getStringExtra("hy_push_title") ?: source?.getStringExtra("title") ?: source?.getStringExtra("gcm.notification.title") ?: return
        val body = source?.getStringExtra("hy_push_body") ?: source?.getStringExtra("body") ?: source?.getStringExtra("gcm.notification.body") ?: return
        source?.removeExtra("hy_push_title"); source?.removeExtra("hy_push_body"); source?.removeExtra("title"); source?.removeExtra("body")
        val t = JSONObject.quote(title); val b = JSONObject.quote(body)
        webView.post { webView.evaluateJavascript("(function(){try{var pref=JSON.parse(localStorage.getItem('halqeyar.preferences.v1')||'{}'),member=JSON.parse(localStorage.getItem('kanoon_member')||'null');if(pref.inAppNotifications===false||!member||!member.token)return;var a=JSON.parse(localStorage.getItem('hy.notice.list')||'[]');a.unshift({title:$t,body:$b,date:new Date().toLocaleDateString('fa-IR'),read:false});localStorage.setItem('hy.notice.list',JSON.stringify(a.slice(0,50)));}catch(e){}})();", null) }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        webView.saveState(outState)
        super.onSaveInstanceState(outState)
    }

    override fun onDestroy() {
        networkCallback?.let {
            try { connectivityManager.unregisterNetworkCallback(it) } catch (_: Exception) {}
        }
        webView.apply {
            stopLoading()
            loadUrl("about:blank")
            clearHistory()
            removeAllViews()
            destroy()
        }
        if (active === this) active = null
        super.onDestroy()
    }
}
