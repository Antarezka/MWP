package com.mwp.android

import android.annotation.SuppressLint
import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.IntentFilter
import android.net.Uri
import android.provider.Settings
import android.app.PictureInPictureParams
import android.util.Rational
import android.os.PowerManager
import android.app.NotificationManager
import android.content.Intent
import android.graphics.Color
import android.graphics.Bitmap
import android.util.Base64
import java.io.ByteArrayOutputStream
import android.os.Bundle
import android.os.Build
import android.provider.OpenableColumns
import android.os.Handler
import android.os.Looper
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.MultiFormatWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import androidx.webkit.WebViewAssetLoader
import com.mwp.android.security.OfflineAuthManager
import org.json.JSONObject
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private lateinit var authManager: OfflineAuthManager
    private var floatingWindow: MWPFloatingWindow? = null
    private val worker = Executors.newSingleThreadExecutor()

    /** True only after the vault itself accepted a developer login in this process. */
    @Volatile
    private var developerSessionVerified = false
    private val mainHandler = Handler(Looper.getMainLooper())
    private var returnUrl: String? = null
    private var pendingKorzSave: Triple<String, String, String>? = null
    private var pendingKorzPickCallback: String? = null
    private val pendingKorzImports = mutableMapOf<String, String>()
    private var audioReceiverRegistered = false
    private val audioStateReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (!::webView.isInitialized || isFinishing || intent == null) return
            val payload = JSONObject()
                .put("index", intent.getIntExtra(MWPAudioService.EXTRA_INDEX, 0))
                .put("title", intent.getStringExtra(MWPAudioService.EXTRA_TITLE).orEmpty())
                .put("playing", intent.getBooleanExtra(MWPAudioService.EXTRA_PLAYING, false))
                .put("preparing", intent.getBooleanExtra(MWPAudioService.EXTRA_PREPARING, false))
                .put("position", intent.getIntExtra(MWPAudioService.EXTRA_POSITION, 0))
                .put("duration", intent.getIntExtra(MWPAudioService.EXTRA_DURATION, 0))
                .put("error", intent.getStringExtra(MWPAudioService.EXTRA_ERROR).orEmpty())
            val script = "window.MWPAudioPlayerState&&window.MWPAudioPlayerState(" +
                JSONObject.quote(payload.toString()) + ");"
            webView.post {
                if (::webView.isInitialized && !isFinishing) webView.evaluateJavascript(script, null)
            }
        }
    }

    @SuppressLint("UnspecifiedRegisterReceiverFlag")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        window.statusBarColor = Color.rgb(18, 20, 22)
        window.navigationBarColor = Color.rgb(5, 5, 6)

        authManager = OfflineAuthManager(applicationContext)
        val assetLoader = WebViewAssetLoader.Builder()
            .setDomain(ASSET_DOMAIN)
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(Color.rgb(18, 20, 22))
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = false
                databaseEnabled = false
                allowFileAccess = false
                allowContentAccess = false
                allowFileAccessFromFileURLs = false
                allowUniversalAccessFromFileURLs = false
                javaScriptCanOpenWindowsAutomatically = false
                setSupportMultipleWindows(false)
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                cacheMode = WebSettings.LOAD_NO_CACHE
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
                    safeBrowsingEnabled = true
                }
            }
            addJavascriptInterface(NativeBridge(), BRIDGE_NAME)
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView?,
                    request: WebResourceRequest
                ) = assetLoader.shouldInterceptRequest(request.url)

                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest
                ): Boolean {
                    val uri = request.url
                    return uri.scheme != "https" ||
                        uri.host != ASSET_DOMAIN ||
                        !uri.path.orEmpty().startsWith("/assets/")
                }

                override fun onRenderProcessGone(
                    view: WebView?,
                    detail: android.webkit.RenderProcessGoneDetail?
                ): Boolean {
                    finish()
                    return true
                }
            }
        }

        setContentView(webView)
        val audioFilter = IntentFilter(MWPAudioService.ACTION_STATE)
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(audioStateReceiver, audioFilter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            registerReceiver(audioStateReceiver, audioFilter)
        }
        audioReceiverRegistered = true
        floatingWindow = MWPFloatingWindow(this, webView)
        loadRequestedRoute(intent)
        handleFloatingLaunchIntent(intent)
    }

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (!::webView.isInitialized) return
        if (handleFloatingLaunchIntent(intent)) return
        if (!isDonateRoomIntent(intent)) return
        val current = webView.url
        if (current != null && current.startsWith(assetUrl("")) &&
            !current.endsWith("/donate-qr.html") &&
            !current.endsWith("/hidden/donate-room.html")
        ) returnUrl = current
        webView.loadUrl(assetUrl("hidden/donate-room.html"))
    }

    @Deprecated("Deprecated in Android API; retained for the current Activity flow")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQUEST_SAVE_KORZ) {
            val pending = pendingKorzSave
            pendingKorzSave = null
            if (pending == null) return
            val (callbackId, archive, _) = pending
            val uri = if (resultCode == RESULT_OK) data?.data else null
            val payload = try {
                if (uri == null) {
                    JSONObject().put("ok", false).put("code", "SAVE_CANCELLED")
                } else {
                    contentResolver.openOutputStream(uri, "w")!!.use { output ->
                        output.write(("KORZ\n" + archive).toByteArray(Charsets.UTF_8))
                        output.flush()
                    }
                    JSONObject().put("ok", true).put("code", "OK")
                }
            } catch (error: Exception) {
                JSONObject().put("ok", false).put("code", "SAVE_FAILED")
                    .put("message", error.message ?: "Could not write the backup file.")
            }
            deliverPayload(callbackId, payload)
        } else if (requestCode == REQUEST_PICK_KORZ) {
            val callbackId = pendingKorzPickCallback
            pendingKorzPickCallback = null
            if (callbackId == null) return
            val uri = if (resultCode == RESULT_OK) data?.data else null
            val payload = try {
                if (uri == null) {
                    JSONObject().put("ok", false).put("code", "PICK_CANCELLED")
                } else {
                    val displayName = contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
                        if (cursor.moveToFirst()) cursor.getString(0).orEmpty() else ""
                    }.orEmpty()
                    require(displayName.endsWith(".Korz", ignoreCase = true)) { "Choose a file with the .Korz extension." }
                    val archive = contentResolver.openInputStream(uri)!!.use { input ->
                        val bytes = input.readBytes()
                        require(bytes.size in 1..MAX_KORZ_BYTES) { "The .Korz file is empty or too large." }
                        String(bytes, Charsets.UTF_8).also { bytes.fill(0) }
                    }
                    require(archive.startsWith("KORZ\n")) { "This is not a valid MWP .Korz archive." }
                    val token = java.util.UUID.randomUUID().toString()
                    synchronized(pendingKorzImports) { pendingKorzImports[token] = archive.substringAfter("KORZ\n") }
                    JSONObject().put("ok", true).put("fileToken", token)
                        .put("fileName", data?.data?.lastPathSegment ?: "Selected .Korz archive")
                }
            } catch (error: Exception) {
                JSONObject().put("ok", false).put("code", "PICK_FAILED")
                    .put("message", error.message ?: "Could not read the backup file.")
            }
            deliverPayload(callbackId, payload)
        }
    }

    @Suppress("DEPRECATION")
    override fun onBackPressed() {
        if (floatingWindow?.isShowing() == true) {
            floatingWindow?.restoreToActivity()
            return
        }
        if (::webView.isInitialized) {
            val current = webView.url.orEmpty()
            if (current.endsWith("/donate-qr.html") || current.endsWith("/hidden/donate-room.html")) {
                webView.loadUrl(returnUrl ?: assetUrl("index.html"))
                return
            }
            // Pop one level inside the page first (sub-page, panel, sheet); leave the app only when nothing is left to close.
            webView.evaluateJavascript(
                "(function(){try{return window.MWPHandleBack?window.MWPHandleBack()===true:false}catch(e){return false}})()"
            ) { handled ->
                if (handled != "true") leaveFromBack()
            }
            return
        }
        leaveFromBack()
    }

    @Suppress("DEPRECATION")
    private fun leaveFromBack() {
        super.onBackPressed()
    }

    override fun onResume() {
        super.onResume()
        MWPAudioService.requestSnapshot()
        if (::webView.isInitialized) {
            handleFloatingLaunchIntent(intent)
            webView.postDelayed({
                if (!isFinishing) webView.evaluateJavascript("window.MWPRefreshFloatingStatus?.()", null)
            }, 250)
        }
    }

    override fun onDestroy() {
        if (audioReceiverRegistered) {
            try { unregisterReceiver(audioStateReceiver) } catch (_: Exception) {}
            audioReceiverRegistered = false
        }
        floatingWindow?.dispose()
        floatingWindow = null
        if (::webView.isInitialized) {
            webView.removeJavascriptInterface(BRIDGE_NAME)
            webView.stopLoading()
            webView.loadUrl("about:blank")
            webView.destroy()
        }
        worker.shutdownNow()
        synchronized(pendingKorzImports) { pendingKorzImports.clear() }
        pendingKorzSave = null
        super.onDestroy()
    }

    private fun assetUrl(path: String) = "https://$ASSET_DOMAIN/assets/$path"

    private fun isDonateRoomIntent(intent: android.content.Intent?): Boolean {
        val uri = intent?.data ?: return false
        return uri.scheme == DONATE_SCHEME && uri.host == DONATE_HOST && uri.path == DONATE_PATH
    }

    private fun handleFloatingLaunchIntent(intent: android.content.Intent?): Boolean {
        if (intent?.action != ACTION_OPEN_FLOATING_WINDOW) return false
        intent.action = null
        setIntent(intent)
        mainHandler.post {
            try {
                // The Grimoire bubble reopens the same app in its Mini Window.
                floatingWindow?.show()
            } catch (_: Exception) {
                if (::webView.isInitialized) setContentView(webView)
            }
        }
        return true
    }

    private fun routeHomepageWhenReady(onComplete: (Boolean) -> Unit = {}) {
        var attempts = 0
        lateinit var attempt: Runnable
        attempt = Runnable {
            if (!::webView.isInitialized || isFinishing) {
                onComplete(false)
            } else {
                webView.evaluateJavascript("(typeof window.MWPEnterHomepage === 'function')") { ready ->
                    if (ready == "true") {
                        webView.evaluateJavascript("(window.MWPEnterHomepage() === true)") { result ->
                            onComplete(result == "true")
                        }
                    } else if (attempts < 30) {
                        attempts += 1
                        webView.postDelayed(attempt, 100)
                    } else {
                        onComplete(false)
                    }
                }
            }
        }
        webView.post(attempt)
    }

    private fun loadRequestedRoute(intent: android.content.Intent?) {
        if (isDonateRoomIntent(intent)) {
            returnUrl = assetUrl("index.html")
            webView.loadUrl(assetUrl("hidden/donate-room.html"))
        } else {
            webView.loadUrl(assetUrl("index.html"))
        }
    }

    private fun buildDonateQrDataUrl(): String {
        val size = 420
        val hints = mapOf<EncodeHintType, Any>(
            EncodeHintType.MARGIN to 2,
            EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.M
        )
        val matrix = MultiFormatWriter().encode(DONATE_DEEP_LINK, BarcodeFormat.QR_CODE, size, size, hints)
        val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val pixels = IntArray(size * size)
        for (y in 0 until size) {
            for (x in 0 until size) {
                pixels[y * size + x] = if (matrix[x, y]) Color.BLACK else Color.WHITE
            }
        }
        bitmap.setPixels(pixels, 0, size, 0, 0, size, size)
        val output = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.PNG, 100, output)
        bitmap.recycle()
        return "data:image/png;base64," + Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
    }

    private fun runOnMainThread(action: () -> Unit) {
        if (Looper.myLooper() == Looper.getMainLooper()) action()
        else mainHandler.post(action)
    }

    private inner class NativeBridge {
        @JavascriptInterface
        fun openDonateQr() {
            mainHandler.post {
                if (!::webView.isInitialized || isFinishing) return@post
                val current = webView.url
                if (current != null && current.startsWith(assetUrl("")) &&
                    !current.endsWith("/donate-qr.html") &&
                    !current.endsWith("/hidden/donate-room.html")
                ) returnUrl = current
                webView.loadUrl(assetUrl("donate-qr.html"))
            }
        }

        @JavascriptInterface
        fun donateQrDataUrl(): String {
            return try { buildDonateQrDataUrl() } catch (_: Exception) { "" }
        }

        @JavascriptInterface
        fun startAudioPlayback(playlistJson: String, index: Int, musicVolume: Int, sfxVolume: Int, fadeMs: Int) {
            if (playlistJson.length > 12000) return
            runOnMainThread {
                val intent = Intent(this@MainActivity, MWPAudioService::class.java)
                    .setAction(MWPAudioService.ACTION_PLAY)
                    .putExtra(MWPAudioService.EXTRA_PLAYLIST, playlistJson)
                    .putExtra(MWPAudioService.EXTRA_INDEX, index)
                    .putExtra(MWPAudioService.EXTRA_MUSIC_VOLUME, musicVolume)
                    .putExtra(MWPAudioService.EXTRA_SFX_VOLUME, sfxVolume)
                    .putExtra(MWPAudioService.EXTRA_FADE_MS, fadeMs)
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(intent)
                    else startService(intent)
                } catch (_: Exception) {}
            }
        }

        @JavascriptInterface
        fun pauseAudioPlayback(fadeMs: Int) {
            runOnMainThread {
                if (!MWPAudioService.isActive()) return@runOnMainThread
                startService(
                    Intent(this@MainActivity, MWPAudioService::class.java)
                        .setAction(MWPAudioService.ACTION_PAUSE)
                        .putExtra(MWPAudioService.EXTRA_FADE_MS, fadeMs)
                )
            }
        }

        @JavascriptInterface
        fun selectAudioTrack(index: Int) {
            runOnMainThread {
                if (!MWPAudioService.isActive()) return@runOnMainThread
                startService(
                    Intent(this@MainActivity, MWPAudioService::class.java)
                        .setAction(MWPAudioService.ACTION_SELECT)
                        .putExtra(MWPAudioService.EXTRA_INDEX, index)
                )
            }
        }

        @JavascriptInterface
        fun setAudioVolumes(musicVolume: Int, sfxVolume: Int) {
            runOnMainThread {
                if (!MWPAudioService.isActive()) return@runOnMainThread
                startService(
                    Intent(this@MainActivity, MWPAudioService::class.java)
                        .setAction(MWPAudioService.ACTION_VOLUMES)
                        .putExtra(MWPAudioService.EXTRA_MUSIC_VOLUME, musicVolume)
                        .putExtra(MWPAudioService.EXTRA_SFX_VOLUME, sfxVolume)
                )
            }
        }

        @JavascriptInterface
        fun playAudioSfx(name: String) {
            if (name !in setOf("needle", "placement")) return
            runOnMainThread {
                try {
                    startService(
                        Intent(this@MainActivity, MWPAudioService::class.java)
                            .setAction(MWPAudioService.ACTION_SFX)
                            .putExtra(MWPAudioService.EXTRA_SFX, name)
                    )
                } catch (_: Exception) {}
            }
        }

        @JavascriptInterface
        fun requestAudioSnapshot() {
            MWPAudioService.requestSnapshot()
        }

        @JavascriptInterface
        fun bootstrap(): String {
            return try {
                authManager.bootstrap().toString()
            } catch (_: Exception) {
                JSONObject().put("rememberedDeveloperId", "").toString()
            }
        }

        @JavascriptInterface
        fun submit(
            action: String,
            role: String,
            accountId: String,
            password: String,
            remember: Boolean,
            callbackId: String
        ) {
            if (!CALLBACK_ID.matches(callbackId)) return
            if (action != "login" && action != "register") {
                deliver(callbackId, "INVALID_ACTION")
                return
            }

            worker.execute {
                val code = try {
                    when {
                        action == "login" && role == "player" &&
                            !NetworkAvailability.hasValidatedInternet(applicationContext) ->
                            "NO_INTERNET"

                        action == "register" ->
                            if (authManager.register(role, accountId, password, remember)) {
                                "OK"
                            } else {
                                "REGISTER_FAILED"
                            }

                        action == "login" && role == "player" ->
                            if (authManager.authenticate(role, accountId, password, remember)) {
                                "OK"
                            } else {
                                "PLAYER_ID_NOT_FOUND"
                            }

                        else ->
                            if (authManager.authenticate(role, accountId, password, remember)) {
                                "OK"
                            } else {
                                "AUTH_FAILED"
                            }
                    }
                } catch (_: Exception) {
                    if (action == "login" && role == "player") "AUTH_ERROR" else "AUTH_FAILED"
                }
                if (code == "OK") developerSessionVerified = action == "login" && role == "developer"
                deliver(callbackId, code)
            }
        }

        @JavascriptInterface
        fun checkGameIgn(ign: String, callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            worker.execute {
                val payload = try {
                    JSONObject().put("ok", true).put("available", authManager.isGameIgnAvailable(ign))
                } catch (error: Exception) {
                    JSONObject().put("ok", false).put("code", "CHECK_FAILED")
                        .put("message", error.message ?: "Could not check this IGN.")
                }
                deliverPayload(callbackId, payload)
            }
        }

        @JavascriptInterface
        fun createGameAccount(playerId: String, ign: String, passcode: String, callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            worker.execute {
                val payload = try {
                    val ok = authManager.createGameAccount(playerId, ign, passcode, developerSessionVerified)
                    JSONObject().put("ok", ok).put("code", if (ok) "OK" else "CREATE_FAILED")
                } catch (error: Exception) {
                    JSONObject().put("ok", false).put("code", "CREATE_FAILED")
                        .put("message", error.message ?: "Could not create the game identity.")
                }
                deliverPayload(callbackId, payload)
            }
        }

        @JavascriptInterface
        fun authenticateGameAccount(playerId: String, passcode: String, callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            worker.execute {
                val payload = try {
                    val ok = authManager.authenticateGameAccount(playerId, passcode)
                    JSONObject().put("ok", ok).put("code", if (ok) "OK" else "AUTH_FAILED")
                } catch (error: Exception) {
                    JSONObject().put("ok", false).put("code", "AUTH_FAILED")
                        .put("message", error.message ?: "Could not verify the game identity.")
                }
                deliverPayload(callbackId, payload)
            }
        }

        @JavascriptInterface
        fun rememberGameCredentials(playerId: String, passcode: String, remember: Boolean, callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            worker.execute {
                val payload = try {
                    val ok = authManager.rememberGameCredentials(playerId, passcode, remember)
                    JSONObject().put("ok", ok).put("code", if (ok) "OK" else "REMEMBER_FAILED")
                } catch (error: Exception) {
                    JSONObject().put("ok", false).put("code", "REMEMBER_FAILED")
                        .put("message", error.message ?: "Could not save remembered game credentials.")
                }
                deliverPayload(callbackId, payload)
            }
        }

        @JavascriptInterface
        fun rememberedGameCredentials(playerId: String, callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            worker.execute {
                val payload = try {
                    JSONObject().put("ok", true).put("credentials", authManager.rememberedGameCredentials(playerId))
                } catch (error: Exception) {
                    JSONObject().put("ok", false).put("code", "REMEMBER_READ_FAILED")
                        .put("message", error.message ?: "Could not read remembered game credentials.")
                }
                deliverPayload(callbackId, payload)
            }
        }

        @JavascriptInterface
        fun gameProfile(playerId: String, callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            worker.execute {
                val payload = try {
                    val profile = authManager.gameProfile(playerId)
                    JSONObject().put("ok", true).put("profile", profile ?: JSONObject.NULL)
                } catch (error: Exception) {
                    JSONObject().put("ok", false).put("code", "PROFILE_FAILED")
                        .put("message", error.message ?: "Could not read the player profile.")
                }
                deliverPayload(callbackId, payload)
            }
        }

        @JavascriptInterface
        fun haptic(kind: String) {
            runOnMainThread {
                if (::webView.isInitialized) {
                    webView.performHapticFeedback(android.view.HapticFeedbackConstants.VIRTUAL_KEY)
                }
            }
        }

        @JavascriptInterface
        fun listGameProfiles(callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            worker.execute {
                val payload = try {
                    if (developerSessionVerified) {
                        JSONObject().put("ok", true).put("profiles", authManager.listGameProfiles())
                    } else {
                        JSONObject().put("ok", false).put("code", "DEVELOPER_ONLY")
                    }
                } catch (error: Exception) {
                    JSONObject().put("ok", false).put("code", "LIST_FAILED")
                        .put("message", error.message ?: "Could not read the local records.")
                }
                deliverPayload(callbackId, payload)
            }
        }

        @JavascriptInterface
        fun saveGameData(playerId: String, saveJson: String, callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            worker.execute {
                val payload = try {
                    val ok = authManager.saveGameData(playerId, saveJson)
                    JSONObject().put("ok", ok).put("code", if (ok) "OK" else "SAVE_FAILED")
                } catch (error: Exception) {
                    JSONObject().put("ok", false).put("code", "SAVE_FAILED")
                        .put("message", error.message ?: "Could not save game data.")
                }
                deliverPayload(callbackId, payload)
            }
        }

        @JavascriptInterface
        fun exportKorz(playerId: String, backupPassword: String, callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            worker.execute {
                val payload = try {
                    JSONObject().put("ok", true).put("envelope", authManager.exportKorz(playerId, backupPassword))
                } catch (error: Exception) {
                    JSONObject().put("ok", false).put("code", "EXPORT_FAILED")
                        .put("message", error.message ?: "Could not create the .Korz backup.")
                }
                deliverPayload(callbackId, payload)
            }
        }

        @JavascriptInterface
        fun inspectKorz(envelopeJson: String, backupPassword: String, callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            worker.execute {
                val payload = try {
                    val details = authManager.inspectKorz(envelopeJson, backupPassword)
                    JSONObject().put("ok", true).put("details", details)
                } catch (error: Exception) {
                    JSONObject().put("ok", false).put("code", "BACKUP_INVALID")
                        .put("message", error.message ?: "Could not read this .Korz backup.")
                }
                deliverPayload(callbackId, payload)
            }
        }

        @JavascriptInterface
        fun restoreKorz(envelopeJson: String, backupPassword: String, typedPlayerId: String, callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            worker.execute {
                val payload = try {
                    val ok = authManager.restoreKorz(envelopeJson, backupPassword, typedPlayerId)
                    JSONObject().put("ok", ok).put("code", if (ok) "OK" else "RESTORE_FAILED")
                } catch (error: Exception) {
                    JSONObject().put("ok", false).put("code", "RESTORE_FAILED")
                        .put("message", error.message ?: "Could not restore the .Korz backup.")
                }
                deliverPayload(callbackId, payload)
            }
        }

        @JavascriptInterface
        fun pickKorzFile(callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            mainHandler.post {
                if (isFinishing || pendingKorzPickCallback != null) {
                    deliverPayload(callbackId, JSONObject().put("ok", false).put("code", "PICK_BUSY"))
                    return@post
                }
                pendingKorzPickCallback = callbackId
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "application/vnd.mwp.korz"
                    putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/vnd.mwp.korz", "application/octet-stream"))
                }
                try {
                    startActivityForResult(intent, REQUEST_PICK_KORZ)
                } catch (error: Exception) {
                    pendingKorzPickCallback = null
                    deliverPayload(callbackId, JSONObject().put("ok", false).put("code", "PICK_FAILED")
                        .put("message", error.message ?: "File picker is unavailable."))
                }
            }
        }

        @JavascriptInterface
        fun saveKorzFile(fileName: String, envelope: String, callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            if (envelope.length > MAX_KORZ_BYTES) {
                deliverPayload(callbackId, JSONObject().put("ok", false).put("code", "SAVE_TOO_LARGE"))
                return
            }
            mainHandler.post {
                if (isFinishing || pendingKorzSave != null) {
                    deliverPayload(callbackId, JSONObject().put("ok", false).put("code", "SAVE_BUSY"))
                    return@post
                }
                val safeName = fileName.replace(Regex("[^A-Za-z0-9._-]"), "_").take(80).ifBlank { "MWP-Backup.Korz" }
                pendingKorzSave = Triple(callbackId, envelope, safeName)
                val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "application/vnd.mwp.korz"
                    putExtra(Intent.EXTRA_TITLE, if (safeName.endsWith(".Korz", true)) safeName else "$safeName.Korz")
                }
                try {
                    startActivityForResult(intent, REQUEST_SAVE_KORZ)
                } catch (error: Exception) {
                    pendingKorzSave = null
                    deliverPayload(callbackId, JSONObject().put("ok", false).put("code", "SAVE_FAILED")
                        .put("message", error.message ?: "File save dialog is unavailable."))
                }
            }
        }

        @JavascriptInterface
        fun inspectKorzFile(fileToken: String, backupPassword: String, callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            worker.execute {
                val payload = try {
                    val archive = synchronized(pendingKorzImports) { pendingKorzImports[fileToken] }
                        ?: throw IllegalArgumentException("The selected backup is no longer available. Select it again.")
                    JSONObject().put("ok", true).put("details", authManager.inspectKorz(archive, backupPassword))
                } catch (error: Exception) {
                    JSONObject().put("ok", false).put("code", "BACKUP_INVALID")
                        .put("message", error.message ?: "Could not inspect the backup.")
                }
                deliverPayload(callbackId, payload)
            }
        }

        @JavascriptInterface
        fun restoreKorzFile(fileToken: String, backupPassword: String, typedPlayerId: String, callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            worker.execute {
                val payload = try {
                    val archive = synchronized(pendingKorzImports) { pendingKorzImports[fileToken] }
                        ?: throw IllegalArgumentException("The selected backup is no longer available. Select it again.")
                    val ok = authManager.restoreKorz(archive, backupPassword, typedPlayerId)
                    if (ok) synchronized(pendingKorzImports) { pendingKorzImports.remove(fileToken) }
                    JSONObject().put("ok", ok).put("code", if (ok) "OK" else "RESTORE_FAILED")
                } catch (error: Exception) {
                    JSONObject().put("ok", false).put("code", "RESTORE_FAILED")
                        .put("message", error.message ?: "Could not restore the backup.")
                }
                deliverPayload(callbackId, payload)
            }
        }

        @JavascriptInterface
        fun enterHomepage(callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            mainHandler.post {
                if (!::webView.isInitialized || isFinishing) {
                    deliverPayload(callbackId, JSONObject().put("ok", false).put("code", "HOME_ACTIVITY_UNAVAILABLE"))
                    return@post
                }
                // A Continue tap may originate inside the native Mini Window. Restore the full Activity first.
                if (floatingWindow?.isShowing() == true) {
                    floatingWindow?.restoreToActivity()
                } else {
                    stopService(Intent(this@MainActivity, MWPFloatingService::class.java))
                    webView.evaluateJavascript("document.body.classList.remove('native-floating-mode')", null)
                }
                routeHomepageWhenReady { opened ->
                    deliverPayload(
                        callbackId,
                        JSONObject().put("ok", opened)
                            .put("code", if (opened) "HOMEPAGE_OPENED" else "HOME_ROUTE_UNAVAILABLE")
                    )
                }
            }
        }

        @JavascriptInterface
        fun floatingStatus(callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            val overlay = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) Settings.canDrawOverlays(this@MainActivity) else true
            val notifications = (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).areNotificationsEnabled()
            val battery = (getSystemService(POWER_SERVICE) as PowerManager).isIgnoringBatteryOptimizations(packageName)
            val payload = JSONObject().put("ok", true).put("overlay", overlay)
                .put("notifications", notifications).put("batteryExempt", battery)
                .put("serviceRunning", MWPFloatingService.running)
                .put("bubbleVisible", MWPFloatingService.bubbleVisible)
            deliverPayload(callbackId, payload)
        }

        @JavascriptInterface
        fun openOverlaySettings(callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            mainHandler.post {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(this@MainActivity)) {
                        startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
                    }
                    deliverPayload(callbackId, JSONObject().put("ok", true).put("code", "SETTINGS_OPENED"))
                } catch (error: Exception) {
                    deliverPayload(callbackId, JSONObject().put("ok", false).put("code", "SETTINGS_FAILED")
                        .put("message", error.message ?: "Could not open overlay settings."))
                }
            }
        }

        @JavascriptInterface
        fun openNotificationSettings(callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            mainHandler.post {
                try {
                    if (Build.VERSION.SDK_INT >= 33 &&
                        checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                        requestPermissions(
                            arrayOf(android.Manifest.permission.POST_NOTIFICATIONS),
                            REQUEST_POST_NOTIFICATIONS
                        )
                        deliverPayload(callbackId, JSONObject().put("ok", true).put("code", "PERMISSION_REQUESTED"))
                        return@post
                    }
                    val notificationsEnabled = (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).areNotificationsEnabled()
                    if (!notificationsEnabled) {
                        val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
                        } else Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))
                        startActivity(intent)
                        deliverPayload(callbackId, JSONObject().put("ok", true).put("code", "SETTINGS_OPENED"))
                    } else {
                        deliverPayload(callbackId, JSONObject().put("ok", true).put("code", "ALREADY_GRANTED"))
                    }
                } catch (error: Exception) {
                    deliverPayload(callbackId, JSONObject().put("ok", false).put("code", "SETTINGS_FAILED")
                        .put("message", error.message ?: "Could not open notification settings."))
                }
            }
        }

        @JavascriptInterface
        fun openBatterySettings(callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            mainHandler.post {
                try {
                    try {
                        startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName")))
                    } catch (_: Exception) {
                        startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
                    }
                    deliverPayload(callbackId, JSONObject().put("ok", true).put("code", "SETTINGS_OPENED"))
                } catch (error: Exception) {
                    deliverPayload(callbackId, JSONObject().put("ok", false).put("code", "SETTINGS_FAILED")
                        .put("message", error.message ?: "Could not open battery settings."))
                }
            }
        }

        @JavascriptInterface
        fun startFloatingBubble(callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            mainHandler.post {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(this@MainActivity)) {
                        deliverPayload(callbackId, JSONObject().put("ok", false).put("code", "OVERLAY_PERMISSION_REQUIRED"))
                        return@post
                    }
                    if (floatingWindow?.isShowing() == true) {
                        floatingWindow?.minimizeToBubble()
                        mainHandler.postDelayed({
                            val ready = MWPFloatingService.running && MWPFloatingService.bubbleVisible
                            deliverPayload(callbackId, JSONObject().put("ok", ready)
                                .put("code", if (ready) "BUBBLE_MODE_STARTED" else "BUBBLE_NOT_VISIBLE"))
                        }, 600)
                        return@post
                    }
                    webView.evaluateJavascript("document.body.classList.add('native-floating-mode')", null)
                    val intent = Intent(this@MainActivity, MWPFloatingService::class.java)
                        .setAction(MWPFloatingService.ACTION_BUBBLE)
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(intent) else startService(intent)
                    mainHandler.postDelayed({
                        val ready = MWPFloatingService.running && MWPFloatingService.bubbleVisible
                        if (ready) {
                            deliverPayload(callbackId, JSONObject().put("ok", true).put("code", "BUBBLE_MODE_STARTED"))
                            mainHandler.postDelayed({
                                if (!isFinishing && MWPFloatingService.bubbleVisible) moveTaskToBack(true)
                            }, 100)
                        } else {
                            stopService(Intent(this@MainActivity, MWPFloatingService::class.java))
                            webView.evaluateJavascript("document.body.classList.remove('native-floating-mode')", null)
                            deliverPayload(callbackId, JSONObject().put("ok", false).put("code", "BUBBLE_NOT_VISIBLE")
                                .put("message", "The floating Grimoire icon could not be displayed. Check overlay permission and try again."))
                        }
                    }, 450)
                } catch (error: Exception) {
                    deliverPayload(callbackId, JSONObject().put("ok", false).put("code", "SERVICE_START_FAILED")
                        .put("message", error.message ?: "Could not start the floating bubble."))
                }
            }
        }

        @JavascriptInterface
        fun stopFloatingBubble(callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            mainHandler.post {
                val stopped = stopService(Intent(this@MainActivity, MWPFloatingService::class.java))
                if (floatingWindow?.isShowing() != true) {
                    webView.evaluateJavascript("document.body.classList.remove('native-floating-mode')", null)
                }
                deliverPayload(callbackId, JSONObject().put("ok", true).put("stopped", stopped).put("code", "STOP_REQUESTED"))
            }
        }

        @JavascriptInterface
        fun enterMiniWindow(callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            mainHandler.post {
                try {
                    floatingWindow?.show()
                    deliverPayload(callbackId, JSONObject().put("ok", true).put("code", "FLOATING_WINDOW_OPENED"))
                } catch (error: Exception) {
                    deliverPayload(callbackId, JSONObject().put("ok", false).put("code", "FLOATING_WINDOW_FAILED")
                        .put("message", error.message ?: "Could not open the floating mini window."))
                }
            }
        }

        @JavascriptInterface
        fun checkPlayerInternet(callbackId: String) {
            if (!CALLBACK_ID.matches(callbackId)) return
            worker.execute {
                val code = try {
                    if (NetworkAvailability.hasValidatedInternet(applicationContext)) {
                        "OK"
                    } else {
                        "NO_INTERNET"
                    }
                } catch (_: Exception) {
                    "NO_INTERNET"
                }
                deliver(callbackId, code)
            }
        }
    }

    private fun deliverPayload(callbackId: String, payload: JSONObject) {
        val callback = JSONObject.quote(callbackId)
        val response = JSONObject.quote(payload.toString())
        mainHandler.post {
            if (!::webView.isInitialized || isFinishing) return@post
            webView.evaluateJavascript(
                "window.MWPNativeResult && window.MWPNativeResult($callback, $response);",
                null
            )
        }
    }

    private fun deliver(callbackId: String, code: String) {
        val callback = JSONObject.quote(callbackId)
        val payload = JSONObject()
            .put("ok", code == "OK")
            .put("code", code)
        val response = JSONObject.quote(payload.toString())
        mainHandler.post {
            if (!::webView.isInitialized || isFinishing) return@post
            webView.evaluateJavascript(
                "window.MWPNativeResult && window.MWPNativeResult($callback, $response);",
                null
            )
        }
    }

    private companion object {
        const val ASSET_DOMAIN = "appassets.androidplatform.net"
        const val BRIDGE_NAME = "MWPNative"
        const val ACTION_OPEN_FLOATING_WINDOW = "com.mwp.android.OPEN_FLOATING_WINDOW"
        const val DONATE_SCHEME = "mwp"
        const val DONATE_HOST = "hidden"
        const val DONATE_PATH = "/donate-room"
        const val DONATE_DEEP_LINK = "mwp://hidden/donate-room"
        val CALLBACK_ID = Regex("^[0-9]{1,12}$")
        const val REQUEST_POST_NOTIFICATIONS = 7302
        const val REQUEST_SAVE_KORZ = 7201
        const val REQUEST_PICK_KORZ = 7202
        const val MAX_KORZ_BYTES = 64 * 1024 * 1024
    }
}
