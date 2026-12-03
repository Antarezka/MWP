package com.mwp.android

import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader
import com.mwp.android.security.OfflineAuthManager
import org.json.JSONObject
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private lateinit var authManager: OfflineAuthManager
    private val worker = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())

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
        webView.loadUrl("https://$ASSET_DOMAIN/assets/index.html")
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

    private inner class NativeBridge {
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
        val CALLBACK_ID = Regex("^[0-9]{1,12}$")
    }
}
