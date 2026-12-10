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
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.net.HttpURLConnection
import java.net.URL
import com.google.firebase.messaging.FirebaseMessaging

class MainActivity : ComponentActivity() {
    companion object {
        @Volatile private var active: MainActivity? = null
        fun recordPushForOpenApp(context: Context, title: String, body: String) {
            active?.let { it.runOnUiThread { it.webView.evaluateJavascript("(function(){try{var a=JSON.parse(localStorage.getItem('hy.notice.list')||'[]');a.unshift({title:"+JSONObject.quote(title.take(100))+",body:"+JSONObject.quote(body.take(1000))+",date:new Date().toLocaleDateString('fa-IR'),read:false});localStorage.setItem('hy.notice.list',JSON.stringify(a.slice(0,50)));}catch(e){}})();", null) } }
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

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        active = this

        // Keep the WebView inside the safe content area; Android reserves system-bar insets.
        WindowCompat.setDecorFitsSystemWindows(window, true)
        window.statusBarColor = Color.rgb(15, 107, 98)
        window.navigationBarColor = Color.rgb(16, 26, 44)

        container = FrameLayout(this)

        webView = WebView(this)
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
            runOnUiThread { webView.evaluateJavascript("(function(){try{var a=JSON.parse(localStorage.getItem('hy.notice.list')||'[]');a.unshift({title:$t,body:$b,date:new Date().toLocaleDateString('fa-IR'),read:false});localStorage.setItem('hy.notice.list',JSON.stringify(a.slice(0,50)));}catch(e){}})();", null) }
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

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        consumePushIntent(intent)
    }

    private fun consumePushIntent(source: Intent?) {
        val title = source?.getStringExtra("hy_push_title") ?: return
        val body = source.getStringExtra("hy_push_body") ?: return
        source.removeExtra("hy_push_title"); source.removeExtra("hy_push_body")
        val t = JSONObject.quote(title); val b = JSONObject.quote(body)
        webView.post { webView.evaluateJavascript("(function(){try{var a=JSON.parse(localStorage.getItem('hy.notice.list')||'[]');a.unshift({title:$t,body:$b,date:new Date().toLocaleDateString('fa-IR'),read:false});localStorage.setItem('hy.notice.list',JSON.stringify(a.slice(0,50)));}catch(e){}})();", null) }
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
