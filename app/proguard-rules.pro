# JavaScript bridge methods are called from the web page by name.
-keepclassmembers class nl.aanmeldkiosk.MainActivity$KioskBridge {
    @android.webkit.JavascriptInterface <methods>;
}
