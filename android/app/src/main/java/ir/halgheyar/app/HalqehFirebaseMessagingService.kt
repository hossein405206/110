package ir.halgheyar.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.Manifest
import android.content.pm.PackageManager
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.core.app.NotificationManagerCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import org.json.JSONArray
import org.json.JSONObject

class HalqehFirebaseMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        super.onNewToken(token)
        getSharedPreferences("halqeh_firebase", Context.MODE_PRIVATE)
            .edit()
            .putString("fcm_token", token)
            .apply()
        MainActivity.refreshFcmTokenInOpenApp(token)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val sessionActive = getSharedPreferences("halqeh_firebase", Context.MODE_PRIVATE)
            .getBoolean("member_session_active", false)
        if (!sessionActive) return

        val title = message.notification?.title
            ?: message.data["title"]
            ?: "حلقه‌یار"
        val body = message.notification?.body
            ?: message.data["body"]
            ?: return
        val deliveredToOpenInbox = MainActivity.recordPushForOpenApp(this, title, body)
        if (!deliveredToOpenInbox) savePendingInboxItem(title, body)
        showNotification(title, body)
    }

    private fun savePendingInboxItem(title: String, body: String) {
        val prefs = getSharedPreferences("halqeh_push_history", Context.MODE_PRIVATE)
        val items = try { JSONArray(prefs.getString("pending", "[]") ?: "[]") } catch (_: Exception) { JSONArray() }
        items.put(JSONObject().put("title", title.take(100)).put("body", body.take(1000)))
        while (items.length() > 50) items.remove(0)
        prefs.edit().putString("pending", items.toString()).apply()
    }

    private fun showNotification(title: String, body: String) {
        val channelId = "halqeh_notifications"
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(
                NotificationChannel(
                    channelId,
                    "اعلان‌های حلقه‌یار",
                    NotificationManager.IMPORTANCE_DEFAULT
                )
            )
        }

        val openApp = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        val pendingIntent = PendingIntent.getActivity(
            this,
            (System.currentTimeMillis() % Int.MAX_VALUE).toInt(),
            openApp,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED) {
            return
        }

        val notification = NotificationCompat.Builder(this, channelId)
            .setSmallIcon(R.drawable.ic_halqeh_yar)
            .setContentTitle(title.take(80))
            .setContentText(body.take(180))
            .setStyle(NotificationCompat.BigTextStyle().bigText(body.take(500)))
            .setContentIntent(pendingIntent)
            .setAutoCancel(true)
            .build()

        NotificationManagerCompat.from(this).notify(
            (System.currentTimeMillis() % Int.MAX_VALUE).toInt(),
            notification
        )
    }
}
