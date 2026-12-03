package ir.halgheyar.app

import android.content.Intent
import android.content.ActivityNotFoundException
import android.content.Context
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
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
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import androidx.webkit.WebMessageCompat
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.net.HttpURLConnection
import java.net.URL
import com.google.firebase.messaging.FirebaseMessaging

class MainActivity : ComponentActivity() {
    private lateinit var webView: WebView
    private lateinit var container: FrameLayout
    private lateinit var offlineBanner: TextView
    private lateinit var assetLoader: WebViewAssetLoader
    private lateinit var connectivityManager: ConnectivityManager
    private var networkCallback: ConnectivityManager.NetworkCallback? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)

        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.TRANSPARENT

        container = FrameLayout(this)
        ViewCompat.setOnApplyWindowInsetsListener(container) { view, insets ->
            val systemBars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            view.setPadding(systemBars.left, systemBars.top, systemBars.right, systemBars.bottom)
            insets
        }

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
        ViewCompat.requestApplyInsets(container)
        WindowInsetsControllerCompat(window, container).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }

        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        configureWebView()
        configureSecureBridge()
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


    private fun configureSecureBridge() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) ||
            !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            android.util.Log.e("HalqehYar", "Secure WebView messaging is unavailable; native bridge remains disabled.")
            return
        }

        WebViewCompat.addWebMessageListener(
            webView,
            "HalqehNativePort",
            setOf("https://$APP_HOST")
        ) { _, message, sourceOrigin, isMainFrame, replyProxy ->
            if (!isMainFrame || sourceOrigin.scheme != "https" || sourceOrigin.host != APP_HOST) return@addWebMessageListener
            val data = try { JSONObject(message.data ?: return@addWebMessageListener) }
                catch (_: Exception) { return@addWebMessageListener }
            when (data.optString("type")) {
                "getFcmToken" -> {
                    val token = getSharedPreferences("halqeh_firebase", MODE_PRIVATE)
                        .getString("fcm_token", "") ?: ""
                    sendBridgeReply(replyProxy, JSONObject().put("type", "fcmToken")
                        .put("requestId", data.optString("requestId")).put("token", token))
                }
                "getAppVersion" -> {
                    val version = try { packageManager.getPackageInfo(packageName, 0).versionName ?: "1.0.0" }
                        catch (_: Exception) { "1.0.0" }
                    sendBridgeReply(replyProxy, JSONObject().put("type", "appVersion")
                        .put("requestId", data.optString("requestId")).put("version", version))
                }
                "setSystemBarsDark" -> runOnUiThread {
                    val dark = data.optBoolean("isDark", false)
                    WindowInsetsControllerCompat(window, container).apply {
                        isAppearanceLightStatusBars = !dark
                        isAppearanceLightNavigationBars = !dark
                    }
                }
                "shareText" -> runOnUiThread {
                    val send = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_TEXT, data.optString("text").take(4000))
                    }
                    try { startActivity(Intent.createChooser(send, "اشتراک‌گذاری حلقه‌یار")) }
                    catch (_: ActivityNotFoundException) { }
                }
                "showLocalNotification" -> showLocalNotification(
                    data.optString("title").take(80), data.optString("body").take(500)
                )
                "postApi" -> handleNativeApiRequest(data, replyProxy)
            }
        }

        WebViewCompat.addDocumentStartJavaScript(
            webView,
            SECURE_BRIDGE_SCRIPT,
            setOf("https://$APP_HOST")
        )
    }

    private fun sendBridgeReply(replyProxy: androidx.webkit.JavaScriptReplyProxy, data: JSONObject) {
        runOnUiThread {
            try { replyProxy.postMessage(WebMessageCompat(data.toString())) }
            catch (error: Exception) { android.util.Log.w("HalqehYar", "Bridge reply failed", error) }
        }
    }

    private fun handleNativeApiRequest(
        data: JSONObject,
        replyProxy: androidx.webkit.JavaScriptReplyProxy
    ) {
        val callbackId = data.optString("callbackId")
        val apiUrl = data.optString("url")
        val payloadJson = data.optString("payload")
        if (!callbackId.matches(Regex("api_[A-Za-z0-9_]{1,80}"))) return
        if (payloadJson.length > 250_000) {
            sendBridgeReply(replyProxy, JSONObject().put("type", "apiResult")
                .put("callbackId", callbackId).put("body", "")
                .put("error", "درخواست بیش از اندازه بزرگ است."))
            return
        }

        val endpoint = try { Uri.parse(apiUrl) } catch (_: Exception) { null }
        val validEndpoint = endpoint != null && endpoint.scheme == "https" &&
            endpoint.host == "script.google.com" &&
            Regex("^/macros/s/[A-Za-z0-9_-]+/exec/?$").matches(endpoint.path ?: "")
        val validPayload = try {
            val parsed = JSONObject(payloadJson)
            parsed.has("action") && parsed.optString("action").matches(Regex("[A-Za-z][A-Za-z0-9_]{0,80}"))
        } catch (_: Exception) { false }
        if (!validEndpoint || !validPayload) {
            sendBridgeReply(replyProxy, JSONObject().put("type", "apiResult")
                .put("callbackId", callbackId).put("body", "")
                .put("error", "درخواست یا نشانی سرور معتبر نیست."))
            return
        }

        Thread {
            var activeConnection: HttpURLConnection? = null
            try {
                var connection = (URL(apiUrl).openConnection() as HttpURLConnection).apply {
                    instanceFollowRedirects = false
                    connectTimeout = 15_000
                    readTimeout = 30_000
                    requestMethod = "POST"
                    doOutput = true
                    setRequestProperty("Content-Type", "text/plain;charset=utf-8")
                    setRequestProperty("Accept", "application/json")
                    setRequestProperty("User-Agent", "HalqehYar-Android")
                }
                activeConnection = connection
                connection.outputStream.use { it.write(payloadJson.toByteArray(Charsets.UTF_8)) }

                var responseCode = connection.responseCode
                var responseBody: String
                if (responseCode in 300..399) {
                    val location = connection.getHeaderField("Location")
                        ?: throw IllegalStateException("سرور نشانی پاسخ را برنگرداند.")
                    val redirectUrl = URL(URL(apiUrl), location)
                    val redirectUri = Uri.parse(redirectUrl.toString())
                    if (redirectUri.scheme != "https" || redirectUri.host != "script.googleusercontent.com") {
                        throw IllegalStateException("مسیر پاسخ سرور معتبر نیست.")
                    }
                    connection.disconnect()
                    connection = (redirectUrl.openConnection() as HttpURLConnection).apply {
                        instanceFollowRedirects = true
                        connectTimeout = 15_000
                        readTimeout = 30_000
                        requestMethod = "GET"
                        setRequestProperty("Accept", "application/json")
                        setRequestProperty("User-Agent", "HalqehYar-Android")
                    }
                    activeConnection = connection
                    responseCode = connection.responseCode
                }

                val stream = if (responseCode in 200..299) connection.inputStream else connection.errorStream
                responseBody = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
                if (responseCode !in 200..299) throw IllegalStateException("پاسخ سرور ناموفق بود (HTTP $responseCode).")
                if (responseBody.isBlank()) throw IllegalStateException("پاسخ سرور خالی بود.")
                sendBridgeReply(replyProxy, JSONObject().put("type", "apiResult")
                    .put("callbackId", callbackId).put("body", responseBody).put("error", ""))
            } catch (error: Exception) {
                sendBridgeReply(replyProxy, JSONObject().put("type", "apiResult")
                    .put("callbackId", callbackId).put("body", "")
                    .put("error", error.message ?: "ارتباط با سرور برقرار نشد."))
            } finally {
                activeConnection?.disconnect()
            }
        }.start()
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

    private companion object {
        private const val APP_HOST = "appassets.androidplatform.net"
        private const val HOME_URL = "https://$APP_HOST/assets/site/index.html"
        const val SECURE_BRIDGE_SCRIPT = """
            (function () {
              'use strict';
              var port = window.HalqehNativePort;
              if (!port || window.HalqehNative) return;
              var pending = Object.create(null);
              var sequence = 0;
              function request(type, extra) {
                var id = 'native_' + (++sequence) + '_' + Date.now().toString(36);
                return new Promise(function (resolve, reject) {
                  pending[id] = { resolve: resolve, reject: reject };
                  var message = Object.assign({ type: type, requestId: id }, extra || {});
                  try { port.postMessage(JSON.stringify(message)); }
                  catch (error) { delete pending[id]; reject(error); }
                });
              }
              port.onmessage = function (event) {
                var data;
                try { data = JSON.parse(event.data); } catch (_) { return; }
                if (data.type === 'apiResult') {
                  if (typeof window.__halqehNativeApiResult === 'function') {
                    window.__halqehNativeApiResult(data.callbackId, data.body || '', data.error || '');
                  }
                  return;
                }
                var item = pending[data.requestId];
                if (!item) return;
                delete pending[data.requestId];
                if (data.error) item.reject(new Error(data.error));
                else item.resolve(data.token !== undefined ? data.token :
                                  data.version !== undefined ? data.version : '');
              };
              Object.defineProperty(window, 'HalqehNative', {
                configurable: false,
                enumerable: false,
                writable: false,
                value: Object.freeze({
                  postApi: function (url, payload, callbackId) {
                    port.postMessage(JSON.stringify({ type: 'postApi', url: url, payload: payload, callbackId: callbackId }));
                  },
                  getFcmToken: function () { return request('getFcmToken'); },
                  getAppVersion: function () { return request('getAppVersion'); },
                  setSystemBarsDark: function (isDark) {
                    port.postMessage(JSON.stringify({ type: 'setSystemBarsDark', isDark: !!isDark }));
                  },
                  shareText: function (text) {
                    port.postMessage(JSON.stringify({ type: 'shareText', text: String(text || '').slice(0, 4000) }));
                  },
                  showLocalNotification: function (title, body) {
                    port.postMessage(JSON.stringify({ type: 'showLocalNotification',
                      title: String(title || '').slice(0, 80), body: String(body || '').slice(0, 500) }));
                  }
                })
              });
            })();
        """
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
        webView.webChromeClient = WebChromeClient()
        webView.webViewClient = object : WebViewClient() {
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
        super.onDestroy()
    }
}
