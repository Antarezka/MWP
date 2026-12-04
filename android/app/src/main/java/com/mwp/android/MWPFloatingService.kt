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
        val mark = GrimoireBubble()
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
            bubble = mark; params = p; bubbleVisible = true
        } catch (_: Exception) { bubbleVisible = false; stopSelf() }
    }

    private inner class GrimoireBubble : View(this@MWPFloatingService) {
        private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        private val density = resources.displayMetrics.density

        private fun fill(color: Int) { paint.color = color; paint.style = Paint.Style.FILL }
        private fun stroke(color: Int, width: Float) {
            paint.color = color; paint.strokeWidth = width
            paint.style = Paint.Style.STROKE; paint.strokeJoin = Paint.Join.ROUND
            paint.strokeCap = Paint.Cap.ROUND
        }
        private fun path(canvas: Canvas, points: FloatArray, color: Int, outline: Int, width: Float = 1f) {
            val p = Path().apply {
                moveTo(points[0], points[1])
                var i = 2
                while (i < points.size) { lineTo(points[i], points[i + 1]); i += 2 }
                close()
            }
            fill(color); canvas.drawPath(p, paint)
            stroke(outline, width); canvas.drawPath(p, paint)
        }
        override fun onDraw(canvas: Canvas) {
            super.onDraw(canvas)
            canvas.save()
            canvas.scale(width / 128f, height / 128f)
            canvas.save()
            canvas.rotate(-12f, 64f, 64f)

            val gold = Color.rgb(224, 181, 105)
            val paleGold = Color.rgb(250, 220, 157)
            val burgundy = Color.rgb(91, 31, 39)
            val dark = Color.rgb(39, 20, 25)
            val jade = Color.rgb(112, 145, 105)
            val page = Color.rgb(218, 190, 145)

            // Thick illuminated page block and the book's right edge.
            path(canvas, floatArrayOf(29f,48f,91f,32f,111f,43f,91f,105f,37f,117f,18f,105f), page, dark, 2.4f)
            path(canvas, floatArrayOf(91f,32f,111f,43f,91f,105f,91f,93f), Color.rgb(74,43,35), gold, 1.5f)
            // Main leather cover, intentionally frameless outside its own silhouette.
            path(canvas, floatArrayOf(26f,39f,88f,23f,103f,34f,82f,99f,24f,113f,11f,102f), burgundy, gold, 2.2f)
            // Leather inset and ornamental gold corner plates.
            path(canvas, floatArrayOf(34f,44f,84f,31f,94f,38f,76f,91f,29f,103f,20f,96f), Color.rgb(111,48,43), Color.rgb(156,105,61), 1f)
            path(canvas, floatArrayOf(27f,40f,42f,36f,34f,53f,19f,57f), gold, paleGold, 1f)
            path(canvas, floatArrayOf(83f,25f,99f,34f,91f,49f,78f,39f), gold, paleGold, 1f)
            path(canvas, floatArrayOf(24f,94f,39f,90f,33f,108f,15f,103f), gold, paleGold, 1f)
            path(canvas, floatArrayOf(76f,88f,91f,84f,84f,103f,68f,107f), gold, paleGold, 1f)

            // Central celestial seal.
            val seal = Path().apply {
                moveTo(55f,48f); cubicTo(43f,50f,42f,65f,55f,69f)
                cubicTo(68f,73f,77f,60f,67f,51f)
                cubicTo(62f,46f,53f,48f,51f,56f)
                cubicTo(50f,63f,61f,66f,65f,59f)
            }
            stroke(paleGold, 3f); canvas.drawPath(seal, paint)
            stroke(gold, 1f); canvas.drawCircle(59f,61f,19f,paint)

            // Jade clasp and red binding ribbon on the right edge.
            path(canvas, floatArrayOf(85f,57f,98f,54f,104f,61f,99f,76f,86f,79f,78f,70f), jade, Color.rgb(183,166,111), 2f)
            stroke(Color.rgb(185,211,155), 1.4f)
            val jadeCurl = Path().apply {
                moveTo(83f,67f); cubicTo(88f,57f,99f,60f,95f,67f)
                cubicTo(92f,72f,84f,67f,89f,64f)
            }
            canvas.drawPath(jadeCurl, paint)
            stroke(Color.rgb(128,36,43), 5f)
            val ribbon = Path().apply { moveTo(101f,65f); cubicTo(111f,69f,104f,83f,95f,96f) }
            canvas.drawPath(ribbon, paint)
            fill(Color.rgb(128,36,43))
            canvas.drawOval(88f,94f,101f,108f,paint)

            // Small gold page glints.
            stroke(paleGold, 1.2f)
            canvas.drawLine(34f,108f,77f,97f,paint)
            canvas.drawLine(39f,112f,80f,102f,paint)
            canvas.restore()
            canvas.restore()
        }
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
        const val ACTION_BUBBLE = "com.mwp.android.FLOATING_BUBBLE"
        const val ACTION_HIDE_BUBBLE = "com.mwp.android.HIDE_FLOATING_BUBBLE"
        @Volatile var running = false
            private set
        @Volatile var bubbleVisible = false
            private set
        private const val CHANNEL_ID = "mwp_floating_control"
        private const val NOTIFICATION_ID = 7301
        private const val PREFS = "mwp_floating_control"
        private const val KEY_X = "floating_bubble_x"
        private const val KEY_Y = "floating_bubble_y"
    }
}
