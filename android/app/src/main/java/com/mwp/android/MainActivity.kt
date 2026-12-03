package com.mwp.android

import android.app.Activity
import android.graphics.Color
import android.graphics.Bitmap
import android.util.Base64
import java.io.ByteArrayOutputStream
import android.os.Bundle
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
    private val worker = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())
    private var returnUrl: String? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        window.statusBarColor = Color.rgb(32, 42, 48)
        window.navigationBarColor = Color.rgb(23, 37, 48)

        authManager = OfflineAuthManager(applicationContext)
        val assetLoader = WebViewAssetLoader.Builder()
            .setDomain(ASSET_DOMAIN)
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(Color.rgb(32, 42, 48))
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
        loadRequestedRoute(intent)
    }

    override fun onNewIntent(intent: android.content.Intent?) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (!::webView.isInitialized || !isDonateRoomIntent(intent)) return
        val current = webView.url
        if (current != null && current.startsWith(assetUrl("")) &&
            !current.endsWith("/donate-qr.html") &&
            !current.endsWith("/hidden/donate-room.html")
        ) returnUrl = current
        webView.loadUrl(assetUrl("hidden/donate-room.html"))
    }

    @Suppress("DEPRECATION")
    override fun onBackPressed() {
        if (::webView.isInitialized) {
            val current = webView.url.orEmpty()
            if (current.endsWith("/donate-qr.html") || current.endsWith("/hidden/donate-room.html")) {
                webView.loadUrl(returnUrl ?: assetUrl("index.html"))
                return
            }
        }
        super.onBackPressed()
    }

    override fun onDestroy() {
        if (::webView.isInitialized) {
            webView.removeJavascriptInterface(BRIDGE_NAME)
            webView.stopLoading()
            webView.loadUrl("about:blank")
            webView.destroy()
        }
        worker.shutdownNow()
        super.onDestroy()
    }

    private fun assetUrl(path: String) = "https://$ASSET_DOMAIN/assets/$path"

    private fun isDonateRoomIntent(intent: android.content.Intent?): Boolean {
        val uri = intent?.data ?: return false
        return uri.scheme == DONATE_SCHEME && uri.host == DONATE_HOST && uri.path == DONATE_PATH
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
                deliver(callbackId, code)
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
        const val DONATE_SCHEME = "mwp"
        const val DONATE_HOST = "hidden"
        const val DONATE_PATH = "/donate-room"
        const val DONATE_DEEP_LINK = "mwp://hidden/donate-room"
        val CALLBACK_ID = Regex("^[0-9]{1,12}$")
    }
}
