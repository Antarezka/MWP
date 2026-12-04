package com.mwp.android

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent

import android.graphics.Color


import android.graphics.PixelFormat
import android.os.Build
import android.os.IBinder
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.widget.ImageView
import android.view.WindowManager

class MWPFloatingService : Service() {
    private var windowManager: WindowManager? = null
    private var bubble: View? = null
    private var params: WindowManager.LayoutParams? = null

    override fun onCreate() {
        super.onCreate()
        running = true
        createNotificationChannel()
        val openApp = PendingIntent.getActivity(
            this, 0,
            Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .setAction(ACTION_OPEN_WINDOW),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, CHANNEL_ID)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(this)
        }
        val notification = builder.setSmallIcon(R.drawable.ic_notification_grimoire)
            .setContentTitle("MWP Floating Control")
            .setContentText("Mystical Jade Grimoire shortcut is active.")
            .setContentIntent(openApp).setOngoing(true).build()
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIFICATION_ID, notification, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_HIDE_BUBBLE -> removeBubble()
            ACTION_BUBBLE, null -> showBubble()
            else -> showBubble()
        }
        return START_STICKY
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannel(
                NotificationChannel(CHANNEL_ID, "MWP Floating Control", NotificationManager.IMPORTANCE_LOW)
            )
        }
    }

    private fun showBubble() {
        if (bubble?.parent != null) {
            bubbleVisible = true
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !android.provider.Settings.canDrawOverlays(this)) {
            stopSelf(); return
        }
        windowManager = getSystemService(WINDOW_SERVICE) as WindowManager
        val prefs = getSharedPreferences(PREFS, MODE_PRIVATE)
        val size = dp(58)
        val p = WindowManager.LayoutParams(
            size, size,
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            else @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = prefs.getInt(KEY_X, dp(14)).coerceAtLeast(0)
            y = prefs.getInt(KEY_Y, dp(150)).coerceAtLeast(0)
        }
        val mark = ImageView(this@MWPFloatingService).apply {
            setImageResource(R.drawable.mystical_jade_grimoire)
            scaleType = ImageView.ScaleType.FIT_CENTER
            contentDescription = "Open MWP floating mini window"
            setBackgroundColor(Color.TRANSPARENT)
        }
        mark.setOnTouchListener(object : View.OnTouchListener {
            var downX = 0f; var downY = 0f; var startX = 0; var startY = 0; var moved = false
            override fun onTouch(view: View, event: MotionEvent): Boolean {
                when (event.actionMasked) {
                    MotionEvent.ACTION_DOWN -> {
                        downX = event.rawX; downY = event.rawY
                        startX = p.x; startY = p.y; moved = false
                        return true
                    }
                    MotionEvent.ACTION_MOVE -> {
                        val dx = (event.rawX - downX).toInt()
                        val dy = (event.rawY - downY).toInt()
                        if (kotlin.math.abs(dx) + kotlin.math.abs(dy) > dp(5)) moved = true
                        val metrics = resources.displayMetrics
                        p.x = (startX + dx).coerceIn(0, (metrics.widthPixels - size).coerceAtLeast(0))
                        p.y = (startY + dy).coerceIn(0, (metrics.heightPixels - size).coerceAtLeast(0))
                        try { windowManager?.updateViewLayout(view, p) } catch (_: Exception) {}
                        return true
                    }
                    MotionEvent.ACTION_UP -> {
                        if (moved) {
                            val screenWidth = resources.displayMetrics.widthPixels
                            p.x = if (p.x + size / 2 < screenWidth / 2) dp(4) else (screenWidth - size - dp(4)).coerceAtLeast(dp(4))
                            prefs.edit().putInt(KEY_X, p.x).putInt(KEY_Y, p.y).apply()
                            try { windowManager?.updateViewLayout(view, p) } catch (_: Exception) {}
                        } else {
                            val intent = Intent(this@MWPFloatingService, MainActivity::class.java)
                                .setAction(ACTION_OPEN_HOMEPAGE)
                                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                            startActivity(intent)
                        }
                        return true
                    }
                    MotionEvent.ACTION_CANCEL -> return true
                }
                return true
            }
        })
        try {
            windowManager?.addView(mark, p)
            bubble = mark; params = p; bubbleVisible = true
        } catch (_: Exception) { bubbleVisible = false; stopSelf() }
    }

    private fun removeBubble() {
        try { bubble?.let { if (it.parent != null) windowManager?.removeView(it) } } catch (_: Exception) {}
        bubble = null
        params = null
        bubbleVisible = false
    }

    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

    override fun onDestroy() {
        removeBubble()
        windowManager = null; running = false
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val ACTION_OPEN_WINDOW = "com.mwp.android.OPEN_FLOATING_WINDOW"
        const val ACTION_OPEN_HOMEPAGE = "com.mwp.android.OPEN_HOMEPAGE"
        const val ACTION_BUBBLE = "com.mwp.android.FLOATING_BUBBLE"
        const val ACTION_HIDE_BUBBLE = "com.mwp.android.HIDE_FLOATING_BUBBLE"
        @Volatile var running = false
            private set
        @Volatile var bubbleVisible = false
            private set

        @JvmStatic
        fun isBubbleReady(): Boolean = running && bubbleVisible

        private const val CHANNEL_ID = "mwp_floating_control"
        private const val NOTIFICATION_ID = 7301
        private const val PREFS = "mwp_floating_control"
        private const val KEY_X = "floating_bubble_x"
        private const val KEY_Y = "floating_bubble_y"
    }
}
