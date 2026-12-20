# Preserve WebView JavascriptInterface annotation and bridge methods for release shrinking
-keepattributes JavascriptInterface
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.b866f.customlauncher.MainActivity$AndroidBridge {
    *;
}
