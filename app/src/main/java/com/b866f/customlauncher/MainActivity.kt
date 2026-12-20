package com.b866f.customlauncher

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.content.pm.ResolveInfo
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Looper
import android.provider.OpenableColumns
import android.provider.Settings
import android.util.Log
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.window.OnBackInvokedCallback
import android.window.OnBackInvokedDispatcher
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.util.Locale
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

class MainActivity : Activity() {

    private lateinit var webView: WebView
    private var backInvokedCallback: Any? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val isDebuggable = (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
        WebView.setWebContentsDebuggingEnabled(isDebuggable)

        webView = createConfiguredWebView()
        setContentView(webView)
        webView.requestFocus()

        applyImmersiveFullscreen()
        registerBackHandler()

        webView.loadUrl(LAUNCHER_URL)
    }

    override fun onResume() {
        super.onResume()
        applyImmersiveFullscreen()
        if (::webView.isInitialized) {
            webView.onResume()
            evalJs("window.__tvOnResume && window.__tvOnResume();")
        }
    }

    override fun onPause() {
        if (::webView.isInitialized) {
            webView.evaluateJavascript("window.__tvOnPause && window.__tvOnPause();", null)
            webView.onPause()
        }
        super.onPause()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            applyImmersiveFullscreen()
        }
    }

    override fun onDestroy() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            (backInvokedCallback as? OnBackInvokedCallback)?.let { callback ->
                onBackInvokedDispatcher.unregisterOnBackInvokedCallback(callback)
            }
            backInvokedCallback = null
        }

        if (::webView.isInitialized) {
            webView.stopLoading()
            webView.removeJavascriptInterface(BRIDGE_NAME)
            (webView.parent as? ViewGroup)?.removeView(webView)
            webView.destroy()
        }
        super.onDestroy()
    }

    @Deprecated("Deprecated in Java")
    @Suppress("DEPRECATION")
    override fun onBackPressed() {
        // Never finish the launcher on Back; delegate to WebView focus handler.
        dispatchKeyToWeb("Escape")
    }

    @Deprecated("Deprecated in Java")
    @Suppress("DEPRECATION")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != REQ_PICK_WALLPAPER || resultCode != RESULT_OK) {
            return
        }
        val uri = data?.data ?: return
        Thread({ savePickedWallpaper(uri) }, "wallpaper-copy").start()
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val mappedKey = mapKeyEventToJs(event.keyCode) ?: return super.dispatchKeyEvent(event)
        // Consume both ACTION_DOWN and ACTION_UP so WebView does not double-fire native events.
        if (event.action == KeyEvent.ACTION_DOWN) {
            if (event.repeatCount == 0 || isDirectionalKey(mappedKey)) {
                dispatchKeyToWeb(mappedKey)
            }
        }
        return true
    }

    private fun createConfiguredWebView(): WebView {
        return WebView(this).apply {
            setBackgroundColor(BG_COLOR)
            overScrollMode = View.OVER_SCROLL_NEVER
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            isScrollbarFadingEnabled = true
            isFocusable = true
            isFocusableInTouchMode = true

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                @Suppress("DEPRECATION")
                databaseEnabled = true
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = true
                @Suppress("DEPRECATION")
                allowFileAccessFromFileURLs = true
                @Suppress("DEPRECATION")
                allowUniversalAccessFromFileURLs = true
                allowContentAccess = true
                cacheMode = WebSettings.LOAD_DEFAULT
                mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                loadWithOverviewMode = true
                useWideViewPort = true
                setNeedInitialFocus(true)
                textZoom = 100
            }

            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest
                ): Boolean {
                    val uri = request.url ?: return true
                    return when (uri.scheme?.lowercase(Locale.ROOT)) {
                        "file" -> !isAllowedLocalFile(uri.path)
                        "about" -> uri.toString() != "about:blank"
                        else -> true
                    }
                }
            }

            addJavascriptInterface(AndroidBridge(), BRIDGE_NAME)
        }
    }

    private fun registerBackHandler() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val callback = OnBackInvokedCallback {
                dispatchKeyToWeb("Escape")
            }
            backInvokedCallback = callback
            onBackInvokedDispatcher.registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                callback
            )
        }
    }

    private fun applyImmersiveFullscreen() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false)
            window.insetsController?.let { controller ->
                controller.hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
                controller.systemBarsBehavior =
                    WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    or View.SYSTEM_UI_FLAG_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                )
        }
    }

    private fun mapKeyEventToJs(keyCode: Int): String? {
        return when (keyCode) {
            KeyEvent.KEYCODE_DPAD_UP -> "ArrowUp"
            KeyEvent.KEYCODE_DPAD_DOWN -> "ArrowDown"
            KeyEvent.KEYCODE_DPAD_LEFT -> "ArrowLeft"
            KeyEvent.KEYCODE_DPAD_RIGHT -> "ArrowRight"
            KeyEvent.KEYCODE_DPAD_CENTER,
            KeyEvent.KEYCODE_ENTER,
            KeyEvent.KEYCODE_NUMPAD_ENTER -> "Enter"
            KeyEvent.KEYCODE_BACK,
            KeyEvent.KEYCODE_ESCAPE -> "Escape"
            KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE,
            KeyEvent.KEYCODE_MEDIA_PLAY,
            KeyEvent.KEYCODE_MEDIA_PAUSE -> "MediaPlayPause"
            KeyEvent.KEYCODE_MEDIA_NEXT -> "MediaNext"
            KeyEvent.KEYCODE_MEDIA_PREVIOUS -> "MediaPrev"
            else -> null
        }
    }

    private fun isDirectionalKey(key: String): Boolean {
        return key == "ArrowUp" || key == "ArrowDown" || key == "ArrowLeft" || key == "ArrowRight"
    }

    private fun dispatchKeyToWeb(key: String) {
        evalJs("window.__tvKey && window.__tvKey(${JSONObject.quote(key)});")
    }

    private fun evalJs(script: String) {
        runOnUiThread {
            if (!isDestroyed && !isFinishing && ::webView.isInitialized) {
                webView.evaluateJavascript(script, null)
            }
        }
    }

    private fun isAllowedLocalFile(rawPath: String?): Boolean {
        if (rawPath.isNullOrEmpty()) return false
        if (rawPath.startsWith("/android_asset/") && !rawPath.contains("..")) {
            return true
        }
        return try {
            val targetPath = File(rawPath).canonicalPath
            val allowedRoots = listOfNotNull(filesDir, getExternalFilesDir(null))
            allowedRoots.any { root ->
                val basePath = root.canonicalPath
                targetPath == basePath || targetPath.startsWith(basePath + File.separator)
            }
        } catch (_: IOException) {
            false
        }
    }

    private fun runOnUiThreadForResult(action: () -> Boolean): Boolean {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            return if (isDestroyed || isFinishing) false else action()
        }
        val latch = CountDownLatch(1)
        val result = AtomicBoolean(false)
        runOnUiThread {
            try {
                if (!isDestroyed && !isFinishing) {
                    result.set(action())
                }
            } finally {
                latch.countDown()
            }
        }
        return try {
            latch.await(UI_DISPATCH_TIMEOUT_SECONDS, TimeUnit.SECONDS) && result.get()
        } catch (_: InterruptedException) {
            Thread.currentThread().interrupt()
            false
        }
    }

    private fun findLaunchIntent(pkg: String): Intent? {
        val pm = packageManager
        val intent = pm.getLeanbackLaunchIntentForPackage(pkg)
            ?: pm.getLaunchIntentForPackage(pkg)
        return intent?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }

    private fun parsePackageCandidates(packageName: String): List<String> {
        return packageName
            .split(',')
            .map { it.trim() }
            .filter { it.isNotEmpty() }
    }

    private fun queryLauncherActivities(category: String): List<ResolveInfo> {
        val intent = Intent(Intent.ACTION_MAIN).addCategory(category)
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            packageManager.queryIntentActivities(intent, PackageManager.ResolveInfoFlags.of(0L))
        } else {
            @Suppress("DEPRECATION")
            packageManager.queryIntentActivities(intent, 0)
        }
    }

    private fun findWallpaperInDir(dir: File?): File? {
        if (dir == null || !dir.exists()) return null
        for (ext in WALLPAPER_EXTENSIONS) {
            val candidate = File(dir, "wallpaper.$ext")
            if (candidate.exists() && candidate.isFile && candidate.length() > 0L) {
                return candidate
            }
        }
        return null
    }

    private fun deleteWallpapersInDir(dir: File?, exclude: File? = null): Boolean {
        if (dir == null || !dir.exists()) return true
        val excludedPath = try {
            exclude?.canonicalPath
        } catch (_: IOException) {
            null
        }
        var allDeleted = true
        for (ext in WALLPAPER_EXTENSIONS) {
            val file = File(dir, "wallpaper.$ext")
            if (!file.exists()) continue
            val matchesExcluded = excludedPath != null && try {
                file.canonicalPath == excludedPath
            } catch (_: IOException) {
                false
            }
            if (!matchesExcluded && !file.delete()) {
                allDeleted = false
            }
        }
        return allDeleted
    }

    private fun resolveWallpaperExtension(uri: Uri): String {
        val mime = contentResolver.getType(uri)?.lowercase(Locale.ROOT)
        when (mime) {
            "image/webp" -> return "webp"
            "image/png" -> return "png"
            "image/jpeg", "image/jpg" -> return "jpg"
        }
        val displayName = try {
            contentResolver.query(
                uri,
                arrayOf(OpenableColumns.DISPLAY_NAME),
                null,
                null,
                null
            )?.use { cursor ->
                if (cursor.moveToFirst()) cursor.getString(0) else null
            }
        } catch (_: Exception) {
            null
        }
        val candidateName = displayName ?: uri.lastPathSegment.orEmpty()
        val ext = candidateName.substringAfterLast('.', "").lowercase(Locale.ROOT)
        return if (ext in WALLPAPER_EXTENSIONS) ext else "jpg"
    }

    private fun savePickedWallpaper(uri: Uri) {
        val ext = resolveWallpaperExtension(uri)
        val tempFile = File(filesDir, "wallpaper.$ext.tmp")
        val targetFile = File(filesDir, "wallpaper.$ext")

        try {
            val copied = contentResolver.openInputStream(uri)?.use { input ->
                FileOutputStream(tempFile).use { output ->
                    input.copyTo(output)
                }
                true
            } ?: false

            if (!copied || !tempFile.exists() || tempFile.length() <= 0L) {
                tempFile.delete()
                return
            }

            if (!tempFile.renameTo(targetFile)) {
                tempFile.copyTo(targetFile, overwrite = true)
                tempFile.delete()
            }

            deleteWallpapersInDir(filesDir, exclude = targetFile)

            val url = "file://${targetFile.absolutePath}?t=${targetFile.lastModified()}"
            evalJs("window.__tvOnWallpaperUpdated && window.__tvOnWallpaperUpdated(${JSONObject.quote(url)});")
        } catch (e: Exception) {
            tempFile.delete()
            Log.w(TAG, "Failed to save custom wallpaper from picker", e)
        }
    }

    private data class AppEntry(
        val name: String,
        val packageName: String,
        val isLeanback: Boolean
    )

    inner class AndroidBridge {

        @JavascriptInterface
        fun launchApp(packageName: String): Boolean {
            val candidates = parsePackageCandidates(packageName)
            for (pkg in candidates) {
                val intent = try {
                    findLaunchIntent(pkg)
                } catch (e: Exception) {
                    Log.w(TAG, "Failed resolving launch intent for $pkg", e)
                    null
                } ?: continue

                val launched = runOnUiThreadForResult {
                    try {
                        startActivity(intent)
                        true
                    } catch (e: RuntimeException) {
                        Log.w(TAG, "Failed launching $pkg", e)
                        false
                    }
                }
                if (launched) {
                    return true
                }
            }
            return false
        }

        @JavascriptInterface
        fun openSettings(): Boolean {
            val intent = Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            return runOnUiThreadForResult {
                try {
                    startActivity(intent)
                    true
                } catch (e: RuntimeException) {
                    Log.w(TAG, "Failed opening system settings", e)
                    false
                }
            }
        }

        @JavascriptInterface
        fun isAppInstalled(packageName: String): Boolean {
            return parsePackageCandidates(packageName).any { pkg ->
                try {
                    findLaunchIntent(pkg) != null
                } catch (_: Exception) {
                    false
                }
            }
        }

        @JavascriptInterface
        fun getInstalledApps(): String {
            return try {
                val pm = packageManager
                val selfPackage = this@MainActivity.packageName
                val appMap = LinkedHashMap<String, AppEntry>()

                for (info in queryLauncherActivities(Intent.CATEGORY_LEANBACK_LAUNCHER)) {
                    val pkg = info.activityInfo?.packageName ?: continue
                    if (pkg == selfPackage || appMap.containsKey(pkg)) continue
                    val label = info.loadLabel(pm)?.toString()?.trim().orEmpty().ifEmpty { pkg }
                    appMap[pkg] = AppEntry(name = label, packageName = pkg, isLeanback = true)
                }

                for (info in queryLauncherActivities(Intent.CATEGORY_LAUNCHER)) {
                    val pkg = info.activityInfo?.packageName ?: continue
                    if (pkg == selfPackage || appMap.containsKey(pkg)) continue
                    val label = info.loadLabel(pm)?.toString()?.trim().orEmpty().ifEmpty { pkg }
                    appMap[pkg] = AppEntry(name = label, packageName = pkg, isLeanback = false)
                }

                val sorted = appMap.values.sortedWith(
                    compareBy<AppEntry, String>(String.CASE_INSENSITIVE_ORDER) { it.name }
                        .thenBy { it.packageName }
                )

                val result = JSONArray()
                for (entry in sorted) {
                    result.put(
                        JSONObject().apply {
                            put("name", entry.name)
                            put("packageName", entry.packageName)
                            put("isLeanback", entry.isLeanback)
                        }
                    )
                }
                result.toString()
            } catch (e: Exception) {
                Log.w(TAG, "Failed enumerating installed apps", e)
                "[]"
            }
        }

        @JavascriptInterface
        fun getCustomWallpaperUrl(): String {
            // Check external app files dir first so adb push overrides picked internal wallpaper.
            val file = findWallpaperInDir(getExternalFilesDir(null))
                ?: findWallpaperInDir(filesDir)
                ?: return ""
            return "file://${file.absolutePath}?t=${file.lastModified()}"
        }

        @JavascriptInterface
        fun pickCustomWallpaper(): Boolean {
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "image/*"
            }
            return runOnUiThreadForResult {
                try {
                    @Suppress("DEPRECATION")
                    startActivityForResult(intent, REQ_PICK_WALLPAPER)
                    true
                } catch (_: ActivityNotFoundException) {
                    false
                } catch (e: SecurityException) {
                    Log.w(TAG, "Document picker denied", e)
                    false
                }
            }
        }

        @JavascriptInterface
        fun resetCustomWallpaper(): Boolean {
            val deletedInternal = deleteWallpapersInDir(filesDir)
            val deletedExternal = deleteWallpapersInDir(getExternalFilesDir(null))
            evalJs("window.__tvOnWallpaperUpdated && window.__tvOnWallpaperUpdated(\"\");")
            return deletedInternal && deletedExternal
        }

        @JavascriptInterface
        fun getWallpaperDropPath(): String {
            val externalDir = getExternalFilesDir(null)
            return if (externalDir != null) {
                "${externalDir.absolutePath}/wallpaper.jpg"
            } else {
                "/sdcard/Android/data/${this@MainActivity.packageName}/files/wallpaper.jpg"
            }
        }

        @JavascriptInterface
        fun getDeviceInfo(): String {
            val abis = JSONArray()
            Build.SUPPORTED_ABIS.forEach { abi -> abis.put(abi) }
            return JSONObject().apply {
                put("model", Build.MODEL.orEmpty())
                put("manufacturer", Build.MANUFACTURER.orEmpty())
                put("device", Build.DEVICE.orEmpty())
                put("androidRelease", Build.VERSION.RELEASE.orEmpty())
                put("sdkInt", Build.VERSION.SDK_INT)
                put("supportedAbis", abis)
            }.toString()
        }
    }

    companion object {
        private const val TAG = "CustomTvLauncher"
        private const val BRIDGE_NAME = "AndroidBridge"
        private const val LAUNCHER_URL = "file:///android_asset/web/index.html"
        private const val BG_COLOR = 0xFF0B1014.toInt()
        private const val REQ_PICK_WALLPAPER = 1001
        private const val UI_DISPATCH_TIMEOUT_SECONDS = 2L
        private val WALLPAPER_EXTENSIONS = listOf("webp", "jpg", "jpeg", "png")
    }
}
