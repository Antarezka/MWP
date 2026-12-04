package com.mwp.android

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.RectF
import android.os.Build
import android.os.IBinder
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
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
        startForeground(NOTIFICATION_ID, builder.setSmallIcon(android.R.drawable.ic_menu_view)
            .setContentTitle("MWP Floating Control")
            .setContentText("Floating television shortcut is active.")
            .setContentIntent(openApp).setOngoing(true).build())
        showBubble()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannel(
                NotificationChannel(CHANNEL_ID, "MWP Floating Control", NotificationManager.IMPORTANCE_LOW)
            )
        }
    }

    private fun showBubble() {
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
        val mark = TelevisionBubble()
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
                                .setAction(ACTION_OPEN_WINDOW)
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
            bubble = mark; params = p
        } catch (_: Exception) { stopSelf() }
    }

    private inner class TelevisionBubble : View(this@MWPFloatingService) {
        private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        private val density = resources.displayMetrics.density
        private val casing = RectF(12f, 20f, 48f, 45f)
        private val glass = RectF(16f, 23f, 39f, 42f)
        private fun stroke(color: Int, width: Float) {
            paint.color = color; paint.strokeWidth = width
            paint.style = Paint.Style.STROKE; paint.strokeCap = Paint.Cap.ROUND; paint.strokeJoin = Paint.Join.ROUND
        }
        override fun onDraw(canvas: Canvas) {
            super.onDraw(canvas); canvas.save(); canvas.scale(density, density)
            val brass = Color.rgb(198,164,105); val bright = Color.rgb(226,198,143)
            stroke(brass,1.5f)
            val antenna=Path().apply { moveTo(28f,20f); lineTo(20f,7f); moveTo(30f,20f); lineTo(39f,7f) }
            canvas.drawPath(antenna,paint); paint.style=Paint.Style.FILL; paint.color=bright
            canvas.drawCircle(20f,7f,1.1f,paint); canvas.drawCircle(39f,7f,1.1f,paint)
            paint.color=Color.rgb(31,25,21); canvas.drawRoundRect(11f,22f,49f,48f,6f,6f,paint)
            paint.color=Color.rgb(76,48,34); canvas.drawRoundRect(casing,6f,6f,paint)
            stroke(brass,1.5f); canvas.drawRoundRect(casing,6f,6f,paint)
            paint.style=Paint.Style.FILL; paint.color=Color.rgb(19,27,27); canvas.drawRoundRect(glass,4f,4f,paint)
            stroke(bright,.8f); canvas.drawRoundRect(glass,4f,4f,paint)
            paint.style=Paint.Style.FILL; paint.color=Color.argb(42,206,193,144)
            canvas.drawRoundRect(18f,25f,37f,40f,3f,3f,paint)
            stroke(bright,.7f); canvas.drawLine(18f,27f,35f,27f,paint); canvas.drawLine(18f,30f,31f,30f,paint)
            paint.style=Paint.Style.FILL; paint.color=bright; canvas.drawCircle(44f,29f,2.2f,paint)
            stroke(brass,.8f); canvas.drawCircle(44f,29f,2.2f,paint); canvas.drawCircle(44f,36f,1.35f,paint)
            stroke(brass,1.2f); canvas.drawLine(17f,46f,14f,50f,paint); canvas.drawLine(42f,46f,45f,50f,paint)
            canvas.restore()
        }
    }

    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

    override fun onDestroy() {
        try { bubble?.let { windowManager?.removeView(it) } } catch (_: Exception) {}
        bubble = null; params = null; windowManager = null; running = false
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val ACTION_OPEN_WINDOW = "com.mwp.android.OPEN_FLOATING_WINDOW"
        @Volatile var running = false
            private set
        private const val CHANNEL_ID = "mwp_floating_control"
        private const val NOTIFICATION_ID = 7301
        private const val PREFS = "mwp_floating_control"
        private const val KEY_X = "floating_bubble_x"
        private const val KEY_Y = "floating_bubble_y"
    }
}
