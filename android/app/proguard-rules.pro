# Argon2Kt crosses a JNI boundary; retain native entry points and class names.
-keep class com.lambdapioneer.argon2kt.** { *; }

# Keep the archive-reader artifact family in release APKs.
-keep class com.mwp.android.storage.archive.** { *; }

# The WebView bridge methods are invoked reflectively by JavaScript.
-keepclassmembers class com.mwp.android.MainActivity$NativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}
