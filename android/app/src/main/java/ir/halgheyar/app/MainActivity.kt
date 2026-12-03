package ir.halgheyar.app

import android.animation.ValueAnimator
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.ClipData
import android.content.Intent
import android.content.Context
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import androidx.core.content.ContextCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.app.DownloadManager
import android.net.Uri
import android.os.Environment
import android.provider.Settings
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
import android.widget.ProgressBar
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class MainActivity : ComponentActivity() {
    private lateinit var webView: WebView
    private lateinit var container: FrameLayout
    private lateinit var offlineBanner: TextView
    private lateinit var assetLoader: WebViewAssetLoader
    private lateinit var connectivityManager: ConnectivityManager
    private var networkCallback: ConnectivityManager.NetworkCallback? = null
    private var updateDownloadId: Long = -1L
    private var updateReceiverRegistered = false
    private lateinit var updateBanner: LinearLayout
    private lateinit var updateTitle: TextView
    private lateinit var updatePercent: TextView
    private lateinit var updateProgress: ProgressBar
    private val updateHandler = Handler(Looper.getMainLooper())
    private var updateAvailableUrl: String? = null
    private var installerUri: Uri? = null
    private var updateState = UpdateState.HIDDEN
    private var lastAnimatedProgress = 0
    private var progressPolling = false
    @Volatile private var updateCheckInProgress = false

    private enum class UpdateState { HIDDEN, AVAILABLE, DOWNLOADING, INSTALL_READY, WAITING_PERMISSION }
    private val updatePreferences by lazy { getSharedPreferences("halqeh_updates", MODE_PRIVATE) }
    private val updateReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != DownloadManager.ACTION_DOWNLOAD_COMPLETE) return
            val id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)
            if (id != updateDownloadId) return
            val manager = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
            val cursor = manager.query(DownloadManager.Query().setFilterById(id))
            val successful = cursor?.use {
                it.moveToFirst() && it.getInt(it.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)) == DownloadManager.STATUS_SUCCESSFUL
            } ?: false
            if (successful) onUpdateDownloadComplete(manager.getUriForDownloadedFile(id))
            else {
                stopProgressPolling()
                updateState = UpdateState.AVAILABLE
                updateAvailableUrl?.let { showUpdateAvailable(it, "دریافت ناموفق بود؛ دوباره تلاش کن") }
                Toast.makeText(this@MainActivity, "دریافت نسخه جدید ناموفق بود؛ دوباره تلاش کن.", Toast.LENGTH_LONG).show()
            }
        }
    }

    companion object {
        private const val APP_HOST = "appassets.androidplatform.net"
        private const val HOME_URL = "https://$APP_HOST/assets/site/index.html"
    }

    override fun onResume() {
        super.onResume()
        val waitingForPermission = updatePreferences.getBoolean("waiting_install_permission", false)
        if (waitingForPermission && (Build.VERSION.SDK_INT < 26 || packageManager.canRequestPackageInstalls())) {
            updatePreferences.edit().putBoolean("waiting_install_permission", false).apply()
            installerUri?.let { openDownloadedInstaller(it) }
                ?: resumeCompletedDownload()
        }
    }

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
        webView.addJavascriptInterface(HalqehBridge(), "HalqehNative")
        setupNetworkMonitoring()
        createUpdateBanner()
        restoreUpdateDownloadState()
        checkForAppUpdate()
        val updateFilter = android.content.IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE)
        ContextCompat.registerReceiver(this, updateReceiver, updateFilter, ContextCompat.RECEIVER_NOT_EXPORTED)
        updateReceiverRegistered = true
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
        fun getAppVersion(): String {
            return try {
                packageManager.getPackageInfo(packageName, 0).versionName ?: "1.0.0"
            } catch (_: Exception) { "1.0.0" }
        }

        @JavascriptInterface
        fun downloadAndInstall(url: String) {
            runOnUiThread {
                val uri = try { Uri.parse(url) } catch (_: Exception) { null }
                if (uri == null || uri.scheme != "https" || uri.host != "github.com" ||
                    !(uri.path ?: "").startsWith("/hossein405206/110/releases/download/") ||
                    !(uri.path ?: "").endsWith(".apk", ignoreCase = true)) {
                    Toast.makeText(this@MainActivity, "پیوند دریافت نسخه معتبر نیست.", Toast.LENGTH_LONG).show()
                    return@runOnUiThread
                }
                updateAvailableUrl = url
                beginApkDownload(url)
            }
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
                    .setContentTitle(title.take(80))
                    .setContentText(body.take(180))
                    .setStyle(NotificationCompat.BigTextStyle().bigText(body.take(500)))
                    .setAutoCancel(true)
                    .build()
                NotificationManagerCompat.from(this@MainActivity).notify(
                    (System.currentTimeMillis() % Int.MAX_VALUE).toInt(), notification
                )
            }
        }
    }

    private fun createUpdateBanner() {
        updateTitle = TextView(this).apply {
            text = "به‌روزرسانی برنامه"
            textSize = 12.5f
            setTextColor(Color.WHITE)
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            maxLines = 1
        }
        updatePercent = TextView(this).apply {
            text = "نسخه جدید"
            textSize = 11f
            setTextColor(Color.rgb(185, 210, 218))
            gravity = Gravity.END or Gravity.CENTER_VERTICAL
            maxLines = 1
        }
        updateProgress = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = 100
            progress = 0
            progressTintList = android.content.res.ColorStateList.valueOf(Color.rgb(83, 205, 177))
            progressBackgroundTintList = android.content.res.ColorStateList.valueOf(Color.rgb(52, 74, 91))
            visibility = View.GONE
        }
        val labels = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            addView(updateTitle, LinearLayout.LayoutParams(0, -2, 1f))
            addView(updatePercent, LinearLayout.LayoutParams(-2, -2))
        }
        updateBanner = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(14), dp(9), dp(14), dp(8))
            background = GradientDrawable().apply {
                setColor(Color.rgb(17, 39, 55))
                cornerRadius = dp(15).toFloat()
                setStroke(dp(1), Color.rgb(63, 139, 132))
            }
            elevation = dp(8).toFloat()
            alpha = 0f
            visibility = View.GONE
            isClickable = true
            isFocusable = true
            contentDescription = "به‌روزرسانی برنامه"
            addView(labels, LinearLayout.LayoutParams(-1, -2))
            addView(updateProgress, LinearLayout.LayoutParams(-1, dp(3)).apply {
                topMargin = dp(6)
            })
            setOnClickListener {
                when (updateState) {
                    UpdateState.AVAILABLE -> updateAvailableUrl?.let { beginApkDownload(it) }
                    UpdateState.INSTALL_READY, UpdateState.WAITING_PERMISSION -> requestInstallPermissionOrOpen()
                    UpdateState.DOWNLOADING -> Toast.makeText(this@MainActivity, "دریافت نسخه جدید در حال انجام است.", Toast.LENGTH_SHORT).show()
                    else -> Unit
                }
            }
        }
        val bannerWidth = minOf(dp(440), resources.displayMetrics.widthPixels - dp(28))
        val params = FrameLayout.LayoutParams(
            bannerWidth,
            FrameLayout.LayoutParams.WRAP_CONTENT,
            Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
        ).apply {
            bottomMargin = dp(76)
        }
        container.addView(updateBanner, params)
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    private fun showUpdateAvailable(url: String, detail: String? = null) {
        updateAvailableUrl = url
        updateState = UpdateState.AVAILABLE
        updateTitle.text = "به‌روزرسانی برنامه"
        updatePercent.text = detail ?: "نسخه جدید آماده است"
        updateProgress.visibility = View.GONE
        revealUpdateBanner()
    }

    private fun revealUpdateBanner() {
        updateBanner.visibility = View.VISIBLE
        updateBanner.animate().cancel()
        updateBanner.translationY = dp(12).toFloat()
        updateBanner.alpha = 0f
        updateBanner.animate().alpha(1f).translationY(0f).setDuration(260).start()
    }

    private fun checkForAppUpdate() {
        if (updateCheckInProgress || updateState != UpdateState.HIDDEN) return
        updateCheckInProgress = true
        Thread {
            var connection: HttpURLConnection? = null
            try {
                connection = (URL("https://api.github.com/repos/hossein405206/110/releases/latest").openConnection() as HttpURLConnection).apply {
                    connectTimeout = 9000
                    readTimeout = 9000
                    requestMethod = "GET"
                    setRequestProperty("Accept", "application/vnd.github+json")
                    setRequestProperty("User-Agent", "HalqehYar-Android")
                }
                if (connection.responseCode !in 200..299) return@Thread
                val payload = connection.inputStream.bufferedReader().use { it.readText() }
                val release = JSONObject(payload)
                val tag = release.optString("tag_name").removePrefix("v").trim()
                val current = packageManager.getPackageInfo(packageName, 0).versionName ?: "1.0.0"
                if (!isNewerVersion(tag, current)) return@Thread
                val assets = release.optJSONArray("assets") ?: return@Thread
                var apkUrl: String? = null
                for (index in 0 until assets.length()) {
                    val asset = assets.optJSONObject(index) ?: continue
                    if (asset.optString("name") == "app-release.apk") {
                        apkUrl = asset.optString("browser_download_url")
                        break
                    }
                }
                val url = apkUrl ?: return@Thread
                val uri = Uri.parse(url)
                if (uri.scheme != "https" || uri.host != "github.com" ||
                    !(uri.path ?: "").startsWith("/hossein405206/110/releases/download/") ||
                    !(uri.path ?: "").endsWith(".apk", ignoreCase = true)) return@Thread
                runOnUiThread { showUpdateAvailable(url, "نسخه $tag آماده است") }
            } catch (_: Exception) {
                // Update checks are silent; the app remains usable when GitHub is unavailable.
            } finally {
                connection?.disconnect()
                updateCheckInProgress = false
            }
        }.start()
    }

    private fun restoreUpdateDownloadState() {
        updateDownloadId = updatePreferences.getLong("active_update_download_id", -1L)
        updateAvailableUrl = updatePreferences.getString("active_update_url", null)
        if (updateDownloadId <= 0L) return
        val manager = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
        val cursor = manager.query(DownloadManager.Query().setFilterById(updateDownloadId))
        var status = -1
        cursor?.use { if (it.moveToFirst()) status = it.getInt(it.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)) }
        when (status) {
            DownloadManager.STATUS_PENDING, DownloadManager.STATUS_RUNNING, DownloadManager.STATUS_PAUSED -> {
                updateState = UpdateState.DOWNLOADING
                updateTitle.text = "دریافت به‌روزرسانی"
                updatePercent.text = "در حال دریافت"
                updateProgress.visibility = View.VISIBLE
                revealUpdateBanner()
                startProgressPolling()
            }
            DownloadManager.STATUS_SUCCESSFUL -> onUpdateDownloadComplete(manager.getUriForDownloadedFile(updateDownloadId))
            DownloadManager.STATUS_FAILED -> {
                updateAvailableUrl?.let { showUpdateAvailable(it, "دریافت ناموفق بود؛ لمس برای تلاش مجدد") }
            }
        }
    }

    private fun isNewerVersion(remote: String, local: String): Boolean {
        fun parts(value: String): List<Int>? {
            val clean = value.trim().removePrefix("v")
            if (!clean.matches(Regex("\\d+(\\.\\d+){0,3}"))) return null
            return clean.split(".").map { it.toIntOrNull() ?: return null }
        }
        val a = parts(remote) ?: return false
        val b = parts(local) ?: return false
        for (index in 0 until maxOf(a.size, b.size)) {
            val left = a.getOrElse(index) { 0 }
            val right = b.getOrElse(index) { 0 }
            if (left != right) return left > right
        }
        return false
    }

    private fun beginApkDownload(url: String) {
        if (updateState == UpdateState.DOWNLOADING) return
        try {
            val request = DownloadManager.Request(Uri.parse(url))
                .setTitle("به‌روزرسانی حلقه‌یار")
                .setDescription("دریافت نسخه جدید برنامه")
                .setMimeType("application/vnd.android.package-archive")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setAllowedOverMetered(true)
                .setAllowedOverRoaming(false)
                .setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, "halqeh-yar-update-${System.currentTimeMillis()}.apk")
            updateDownloadId = (getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(request)
            updatePreferences.edit().putLong("active_update_download_id", updateDownloadId).putString("active_update_url", url).apply()
            lastAnimatedProgress = 0
            updateState = UpdateState.DOWNLOADING
            updateTitle.text = "دریافت به‌روزرسانی"
            updatePercent.text = "۰٪"
            updateProgress.progress = 0
            updateProgress.visibility = View.VISIBLE
            revealUpdateBanner()
            startProgressPolling()
        } catch (_: Exception) {
            Toast.makeText(this, "شروع دریافت نسخه جدید ممکن نشد.", Toast.LENGTH_LONG).show()
        }
    }

    private fun startProgressPolling() {
        if (progressPolling) return
        progressPolling = true
        updateHandler.post(progressRunnable)
    }

    private val progressRunnable = object : Runnable {
        override fun run() {
            if (!progressPolling || updateDownloadId <= 0L) return
            val manager = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
            val cursor = manager.query(DownloadManager.Query().setFilterById(updateDownloadId))
            var downloaded = 0L
            var total = -1L
            var status = DownloadManager.STATUS_PENDING
            cursor?.use {
                if (it.moveToFirst()) {
                    downloaded = it.getLong(it.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR))
                    total = it.getLong(it.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES))
                    status = it.getInt(it.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
                }
            }
            when (status) {
                DownloadManager.STATUS_SUCCESSFUL -> {
                    stopProgressPolling()
                    onUpdateDownloadComplete(manager.getUriForDownloadedFile(updateDownloadId))
                    return
                }
                DownloadManager.STATUS_FAILED -> {
                    stopProgressPolling()
                    updateState = UpdateState.AVAILABLE
                    updateAvailableUrl?.let { showUpdateAvailable(it, "دریافت ناموفق بود؛ لمس برای تلاش مجدد") }
                    return
                }
                else -> {
                    val percent = if (total > 0L) ((downloaded * 100L) / total).toInt().coerceIn(0, 100) else -1
                    if (percent >= 0) animateDownloadProgress(percent)
                    else updatePercent.text = "در حال دریافت"
                }
            }
            updateHandler.postDelayed(this, 350L)
        }
    }

    private fun animateDownloadProgress(target: Int) {
        if (target == lastAnimatedProgress) return
        val start = lastAnimatedProgress
        ValueAnimator.ofInt(start, target).apply {
            duration = 280L
            addUpdateListener { animation ->
                val value = animation.animatedValue as Int
                updateProgress.progress = value
                updatePercent.text = "${toPersianDigits(value)}٪"
            }
            start()
        }
        lastAnimatedProgress = target
    }

    private fun toPersianDigits(value: Int): String =
        value.toString().map { char -> if (char in '0'..'9') ('۰'.code + (char - '0')).toChar() else char }.joinToString("")

    private fun stopProgressPolling() {
        progressPolling = false
        updateHandler.removeCallbacks(progressRunnable)
    }

    private fun onUpdateDownloadComplete(uri: Uri?) {
        if (updateState == UpdateState.INSTALL_READY || updateState == UpdateState.WAITING_PERMISSION) return
        installerUri = uri
        updatePreferences.edit().putBoolean("update_download_complete", true).apply()
        updateState = UpdateState.INSTALL_READY
        updateProgress.visibility = View.VISIBLE
        updatePercent.text = "۱۰۰٪"
        updateProgress.progress = 100
        updateTitle.text = "دانلود کامل شد"
        revealUpdateBanner()
        requestInstallPermissionOrOpen()
    }

    private fun requestInstallPermissionOrOpen() {
        if (Build.VERSION.SDK_INT >= 26 && !packageManager.canRequestPackageInstalls()) {
            updateState = UpdateState.WAITING_PERMISSION
            updatePreferences.edit().putBoolean("waiting_install_permission", true).apply()
            updateTitle.text = "اجازه نصب را فعال کن"
            updatePercent.text = "برای ادامه لمس کن"
            try {
                startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName")))
            } catch (_: Exception) {
                Toast.makeText(this, "تنظیم اجازه نصب را از تنظیمات برنامه فعال کن.", Toast.LENGTH_LONG).show()
            }
            return
        }
        updatePreferences.edit().putBoolean("waiting_install_permission", false).apply()
        installerUri?.let { openDownloadedInstaller(it) } ?: resumeCompletedDownload()
    }

    private fun resumeCompletedDownload() {
        val id = updatePreferences.getLong("active_update_download_id", -1L)
        if (id <= 0L) return
        val manager = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
        val cursor = manager.query(DownloadManager.Query().setFilterById(id))
        val successful = cursor?.use {
            it.moveToFirst() && it.getInt(it.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)) == DownloadManager.STATUS_SUCCESSFUL
        } ?: false
        if (successful) onUpdateDownloadComplete(manager.getUriForDownloadedFile(id))
    }

    private fun openDownloadedInstaller(uri: Uri?) {
        if (uri == null) {
            Toast.makeText(this, "فایل به‌روزرسانی پیدا نشد.", Toast.LENGTH_LONG).show()
            return
        }
        try {
            val installIntent = Intent(Intent.ACTION_INSTALL_PACKAGE).apply {
                setData(uri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                clipData = ClipData.newUri(contentResolver, "به‌روزرسانی حلقه‌یار", uri)
                putExtra(Intent.EXTRA_RETURN_RESULT, true)
            }
            startActivity(installIntent)
        } catch (error: SecurityException) {
            updateState = UpdateState.INSTALL_READY
            Toast.makeText(this, "اندروید اجازه دسترسی به فایل نصب را نداد. مجوز نصب برنامه را بررسی کن.", Toast.LENGTH_LONG).show()
        } catch (error: ActivityNotFoundException) {
            updateState = UpdateState.INSTALL_READY
            Toast.makeText(this, "نصب‌کننده‌ای برای بازکردن فایل APK پیدا نشد.", Toast.LENGTH_LONG).show()
        } catch (_: Exception) {
            updateState = UpdateState.INSTALL_READY
            Toast.makeText(this, "باز کردن نصب‌کننده اندروید ممکن نشد؛ فایل دانلودشده حفظ شد.", Toast.LENGTH_LONG).show()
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
        webView.webChromeClient = WebChromeClient()
        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest) =
                assetLoader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest): Boolean {
                val uri = request.url
                if (uri.scheme == "https" && uri.host == APP_HOST) return false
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
                    if (updateState == UpdateState.HIDDEN) checkForAppUpdate()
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
        if (updateReceiverRegistered) {
            try { unregisterReceiver(updateReceiver) } catch (_: Exception) {}
            updateReceiverRegistered = false
        }
        stopProgressPolling()
        if (::updateBanner.isInitialized) updateBanner.animate().cancel()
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
