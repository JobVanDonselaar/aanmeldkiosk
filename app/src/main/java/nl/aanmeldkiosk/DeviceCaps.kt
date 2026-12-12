package nl.aanmeldkiosk

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import android.webkit.WebSettings
import android.webkit.WebView

/**
 * Decides which look the page actually gets. Premium needs CSS :has() (WebView 105+) and its
 * glass effect is heavy on low-end tablets, so in "auto" mode it falls back to Modern on an old
 * WebView and to "Premium licht" on low-RAM devices or after a measured slow render.
 * A manual Premium variant (volledig/licht) always overrides the automatic choice.
 */
object DeviceCaps {
    const val MIN_PREMIUM_WEBVIEW = 105
    /** Nominal 2 GB devices report roughly 1.8-1.9 GB total memory. */
    private const val LOW_RAM_MB = 2200L

    data class Look(val style: String, val lite: Boolean, val reason: String)

    @Volatile private var cachedVersion: String? = null

    fun webViewVersion(ctx: Context): String {
        cachedVersion?.let { return it }
        var v = ""
        if (Build.VERSION.SDK_INT >= 26) v = try { WebView.getCurrentWebViewPackage()?.versionName.orEmpty() } catch (_: Throwable) { "" }
        if (v.isEmpty()) v = try {
            Regex("Chrome/([\\d.]+)").find(WebSettings.getDefaultUserAgent(ctx))?.groupValues?.get(1).orEmpty()
        } catch (_: Throwable) { "" }
        cachedVersion = v
        return v
    }

    /** Major WebView version, or 0 when unknown. */
    fun webViewMajor(ctx: Context): Int = webViewVersion(ctx).substringBefore('.').toIntOrNull() ?: 0

    fun totalRamMb(ctx: Context): Long {
        val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val mi = ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }
        return mi.totalMem / (1024 * 1024)
    }

    fun lowEnd(ctx: Context): Boolean {
        val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        return am.isLowRamDevice || totalRamMb(ctx) in 1 until LOW_RAM_MB
    }

    fun cores(): Int = Runtime.getRuntime().availableProcessors()

    fun premiumSupported(ctx: Context): Boolean = webViewMajor(ctx).let { it == 0 || it >= MIN_PREMIUM_WEBVIEW }

    fun look(ctx: Context, prefs: KioskPrefs): Look {
        val style = prefs.themeStyle
        if (style != "premium") return Look(style, false, "gekozen stijl")
        return when (prefs.premiumVariant) {
            "full" -> Look(style, false, "handmatig: Premium volledig")
            "lite" -> Look(style, true, "handmatig: Premium licht")
            else -> when {
                !premiumSupported(ctx) -> Look("modern", false, "WebView ${webViewMajor(ctx)} is ouder dan $MIN_PREMIUM_WEBVIEW")
                lowEnd(ctx) -> Look(style, true, "weinig geheugen (${totalRamMb(ctx)} MB)")
                Build.VERSION.SDK_INT <= 29 -> Look(style, true, "Android ${Build.VERSION.RELEASE} (oudere tablet)")
                cores() <= 4 -> Look(style, true, "${cores()} processorkernen")
                prefs.premiumAutoLite -> Look(style, true, "trage weergave gemeten")
                else -> Look(style, false, "automatisch")
            }
        }
    }

    fun styleLabel(look: Look): String = when (look.style) {
        "premium" -> if (look.lite) "Premium licht" else "Premium"
        "modern" -> "Modern"; "contrast" -> "Hoog contrast"; "compact" -> "Compact"; else -> look.style
    }

    /** Summary for the admin menu; [viewport] is the page's CSS size as reported by the WebView. */
    fun summary(ctx: Context, prefs: KioskPrefs, viewport: String? = null): String {
        val wv = webViewVersion(ctx).ifEmpty { "onbekend" }
        val ram = String.format(java.util.Locale("nl", "NL"), "%.1f GB", totalRamMb(ctx) / 1024.0)
        val active = when {
            prefs.originalSite -> "originele site"
            !prefs.enhancedLook -> "geen (verbeterde weergave uit)"
            else -> look(ctx, prefs).let { "${styleLabel(it)} (${it.reason})" }
        }
        val dm = ctx.resources.displayMetrics
        val screen = "${dm.widthPixels}×${dm.heightPixels} px · ${(dm.widthPixels / dm.density).toInt()}×${(dm.heightPixels / dm.density).toInt()} dp"
        val vp = viewport?.let { "\nPagina: $it" }.orEmpty()
        return "Android ${Build.VERSION.RELEASE} · WebView $wv · $ram RAM · ${cores()} kernen\nScherm: $screen$vp\nStijl nu: $active"
    }
}
