package nl.aanmeldkiosk

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.ConnectivityManager
import android.net.Network
import android.net.Uri
import android.net.http.SslError
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.Message
import android.provider.Settings
import android.text.InputType
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.SslErrorHandler
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.WebViewDatabase
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

class MainActivity : AppCompatActivity() {

    private enum class Recovery { RELOAD, SOFT_CLEAN, SITE_RESET, FULL_WIPE }

    private lateinit var prefs: KioskPrefs
    private lateinit var log: RecoveryLog
    private val handler = Handler(Looper.getMainLooper())

    private lateinit var root: FrameLayout
    private lateinit var updateBadge: TextView
    private lateinit var overlay: LinearLayout
    private lateinit var overlayText: TextView
    private var webView: WebView? = null
    private var popupView: WebView? = null
    private var popupContainer: FrameLayout? = null

    private var loadedUrl: String? = null
    private var homeReleased = false
    private var lastTouchAt = System.currentTimeMillis()
    private var lastIdleRefreshAt = System.currentTimeMillis()
    private var updateBusy = false
    private var updateCheckedThisRun = false
    private var monitorJs = ""
    private var loginJs = ""
    private var restrictionsReceiverRegistered = false
    private val restrictionsReceiver = object : android.content.BroadcastReceiver() {
        override fun onReceive(context: android.content.Context, intent: Intent) {
            if (!ManagedConfig.apply(this@MainActivity, prefs)) return
            KioskPrefs.applyOrientation(this@MainActivity, prefs.orientation)
            if (scriptsStale()) recreateWebView()
            loadHome("beheerde configuratie gewijzigd")
        }
    }
    private var mainFrameFailed = false
    private var loadRetryAttempt = 0
    private var recoveryPending = false
    private var pausedAt = 0L
    private var adminUnlockedUntil = 0L
    private var pendingCameraRequest: PermissionRequest? = null

    private var cornerTapCount = 0
    private var cornerFirstTapAt = 0L
    private var volumeTapCount = 0
    private var volumeFirstTapAt = 0L
    private val cornerLongPress = Runnable { cornerTapCount = 0; showPinDialog() }

    private lateinit var faultView: LinearLayout
    private lateinit var faultCountdown: TextView
    private var faultShown = false
    private var faultRetryAt = 0L
    private val faultTick = object : Runnable {
        override fun run() {
            if (!faultShown) return
            val left = faultRetryAt - System.currentTimeMillis()
            if (left <= 0) { retryFromFault("automatisch"); return }
            val s = (left + 999) / 1000
            faultCountdown.text = "Automatisch opnieuw proberen over %d:%02d".format(s / 60, s % 60)
            handler.postDelayed(this, 1_000)
        }
    }

    private val cameraPermission =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            val req = pendingCameraRequest
            pendingCameraRequest = null
            if (req != null) {
                if (granted) req.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) else req.deny()
            }
            if (!granted) log.add("Cameratoestemming geweigerd")
        }

    private val retryLoad = Runnable { loadHome("automatische nieuwe poging") }
    private val loadWatchdog = Runnable {
        log.add("Pagina laadt niet binnen ${LOAD_TIMEOUT_MS / 1000}s")
        handleLoadError("Time-out bij laden")
    }
    private var lastAuthStuckAt = 0L
    private var authWatching = false
    private val authWatchdog = Runnable {
        authWatching = false
        onAuthStuck()
    }
    private val ticker = object : Runnable {
        override fun run() {
            checkNightly()
            if (previewOriginal && System.currentTimeMillis() - lastTouchAt > PREVIEW_ORIGINAL_MS) endOriginalPreview("10 min zonder aanraking")
            maybeLeaveSiteAdmin()
            maybeAutoOriginal()
            maybeIdleRefresh()
            maybeAutoUpdate()
            refreshUpdateBadge()
            maybeFetchConfig()
            handler.postDelayed(this, TICK_MS)
        }
    }

    private val networkCallback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            handler.post {
                if (faultShown) {
                    retryFromFault("netwerk weer beschikbaar")
                } else if (mainFrameFailed) {
                    handler.removeCallbacks(retryLoad)
                    loadHome("netwerk weer beschikbaar")
                }
            }
        }
    }

    // ------------------------------------------------------------------ lifecycle

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = KioskPrefs(this)
        log = RecoveryLog(this)

        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        }
        WindowCompat.setDecorFitsSystemWindows(window, false)
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true)

        ManagedConfig.apply(this, prefs)
        KioskPrefs.applyOrientation(this, prefs.orientation)
        DeviceOwner.applyPolicies(this)
        DeviceOwner.syncHome(this)
        clearStaleUpdateFlag()
        removeLegacyLoginData()
        buildLayout()
        refreshUpdateBadge()
        // First start: no wizard. The check-in site opens as it is (with the robustness fixes); the
        // admin sets a PIN via 5 taps bottom-left, and only then is the screen pinned.
        retryAdjustments("app gestart", reload = false)
        createWebView()
        loadHome("app gestart")
        ContextCompat.registerReceiver(
            this, restrictionsReceiver,
            android.content.IntentFilter(Intent.ACTION_APPLICATION_RESTRICTIONS_CHANGED),
            ContextCompat.RECEIVER_NOT_EXPORTED
        )
        restrictionsReceiverRegistered = true

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            // Kiosk: back only closes a login popup, never leaves the app.
            override fun handleOnBackPressed() {
                if (popupView != null) closePopup()
                else if (isSiteAdminPage(webView?.url)) backToStart("terugknop")
            }
        })

        try {
            (getSystemService(CONNECTIVITY_SERVICE) as ConnectivityManager)
                .registerDefaultNetworkCallback(networkCallback)
        } catch (e: Exception) {
            Log.w(TAG, "Netwerk-callback mislukt", e)
        }

        if (prefs.autoGrantCamera && !hasCameraPermission()) {
            cameraPermission.launch(Manifest.permission.CAMERA)
        }
    }

    override fun onResume() {
        super.onResume()
        hideSystemBars()
        KioskPrefs.applyOrientation(this, prefs.orientation)
        applyPracticeBrand()
        handler.removeCallbacks(ticker)
        handler.post(ticker)
        if (prefs.kioskLeft) {
            prefs.kioskLeft = false
            adminUnlockedUntil = 0
            homeReleased = false
            DeviceOwner.syncHome(this)
            log.add("Kiosk weer gestart")
        }

        if (endAdminSession) {
            // Settings were taken over from the generator: the admin session is over, lock again.
            endAdminSession = false
            adminUnlockedUntil = 0
            generatorUntil = 0
            if (homeWish()) { becomeHome(); return }
        }
        if (webView == null || scriptsStale()) {
            val first = webView == null
            recreateWebView()
            loadHome(if (first) "app gestart" else "weergave-instellingen gewijzigd")
        } else if (prefs.url != loadedUrl) {
            loadHome("adres gewijzigd")
        } else if (pausedAt > 0 && prefs.wakeReloadMin > 0 &&
            System.currentTimeMillis() - pausedAt > prefs.wakeReloadMin * 60_000L
        ) {
            log.add("Herladen na ${prefs.wakeReloadMin}+ min op de achtergrond")
            webView?.reload()
        }
        pausedAt = 0
        applyLockTask()
        updateInstaller?.onResume(this)
    }

    override fun onPause() {
        super.onPause()
        pausedAt = System.currentTimeMillis()
        handler.removeCallbacks(ticker)
        CookieManager.getInstance().flush()
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        if (restrictionsReceiverRegistered) {
            try { unregisterReceiver(restrictionsReceiver) } catch (_: Exception) {}
        }
        try {
            (getSystemService(CONNECTIVITY_SERVICE) as ConnectivityManager)
                .unregisterNetworkCallback(networkCallback)
        } catch (_: Exception) {
        }
        closePopup()
        destroyWebView()
        super.onDestroy()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    private fun applyLockTask() {
        val adminSession = System.currentTimeMillis() < adminUnlockedUntil
        if (!adminSession && homeReleased) {
            homeReleased = false
            DeviceOwner.syncHome(this)
        }
        // Without a PIN nobody could get out again, so nothing is pinned until one is set.
        if (prefs.lockTask && prefs.hasPin && !adminSession) KioskPolicy.enterLockTask(this)
    }

    private fun hideSystemBars() {
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }

    // ------------------------------------------------------------------ layout

    private fun dp(v: Int) =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    private fun buildLayout() {
        root = FrameLayout(this).apply { setBackgroundColor(Color.WHITE) }

        overlay = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.WHITE)
            visibility = View.GONE
            isClickable = true
            setPadding(dp(32), dp(32), dp(32), dp(32))
        }
        overlay.addView(practiceLogoView(), LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(28) })
        overlay.addView(ProgressBar(this).apply {
            indeterminateTintList = android.content.res.ColorStateList.valueOf(Ui.BRAND)
            overlayProgress = this
        })
        overlayText = TextView(this).apply {
            setTextColor(Color.DKGRAY)
            textSize = 22f
            gravity = Gravity.CENTER
            setPadding(0, dp(24), 0, dp(24))
        }
        overlay.addView(overlayText)
        overlay.addView(Button(this).apply {
            text = "Nu opnieuw proberen"
            setOnClickListener {
                handler.removeCallbacks(retryLoad)
                loadHome("handmatig opnieuw proberen")
            }
        })
        root.addView(overlay, FrameLayout.LayoutParams(MATCH, MATCH))
        buildFaultView()
        root.addView(faultView, FrameLayout.LayoutParams(MATCH, MATCH))
        previewBar = TextView(this).apply {
            text = "Origineel  ·  Terug naar aangepast"
            textSize = 13f
            setTextColor(android.graphics.Color.WHITE)
            background = Ui.rounded(this@MainActivity, Ui.BRAND_DARK, 20)
            setPadding(dp(16), dp(8), dp(16), dp(8))
            elevation = dp(6).toFloat()
            alpha = 0.92f
            visibility = View.GONE
            setOnClickListener { endOriginalPreview("knop") }
        }
        // Small, top centre over the (non-clickable) logo: the bottom holds the site's "Volgende"
        // button on low screens, the top corners belong to the site, bottom-left to our admin gesture.
        root.addView(previewBar, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT,
            Gravity.TOP or Gravity.CENTER_HORIZONTAL).apply { topMargin = dp(6) })
        siteBackBar = TextView(this).apply {
            text = "←  Terug naar aanmeldscherm"
            textSize = 16f
            setTextColor(android.graphics.Color.WHITE)
            background = Ui.rounded(this@MainActivity, Ui.BRAND_DARK, 28)
            setPadding(dp(24), dp(12), dp(24), dp(12))
            elevation = dp(6).toFloat()
            visibility = View.GONE
            setOnClickListener { backToStart("knop") }
        }
        // Top centre: the site uses the top corners, our admin gesture the bottom-left corner.
        root.addView(siteBackBar, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT,
            Gravity.TOP or Gravity.CENTER_HORIZONTAL).apply { topMargin = dp(12) })
        // Small "update available" notice, top centre. A tap asks for the PIN, then offers the update.
        updateBadge = TextView(this).apply {
            text = "↑  Update beschikbaar"
            textSize = 12f
            gravity = Gravity.CENTER
            setTextColor(android.graphics.Color.WHITE)
            background = Ui.rounded(this@MainActivity, Ui.BRAND_DARK, 20)
            setPadding(dp(14), dp(6), dp(14), dp(6))
            alpha = 0.85f
            elevation = dp(4).toFloat()
            contentDescription = "Update beschikbaar, tik om bij te werken"
            visibility = View.GONE
            setOnClickListener { askPinForUpdate() }
        }
        root.addView(updateBadge, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT,
            Gravity.TOP or Gravity.CENTER_HORIZONTAL).apply { topMargin = dp(4) })
        setContentView(root)
        applyKeyboardInsets()
    }

    /**
     * Keeps the page above the soft keyboard. The window is edge-to-edge, so adjustResize alone
     * doesn't shrink the content: pad the root by the keyboard height instead. Android 10 and
     * older don't always report IME insets in fullscreen; measure the visible frame there.
     */
    private fun applyKeyboardInsets() {
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            // Bars that stay visible (e.g. screen pinning on some tablets) would otherwise cover
            // the bottom of the page and make it look as if it needs scrolling.
            barInsets = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
            setKeyboardPadding(v, if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) ime else imeLegacy)
            insets
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            root.viewTreeObserver.addOnGlobalLayoutListener {
                val frame = android.graphics.Rect()
                root.getWindowVisibleDisplayFrame(frame)
                val screen = root.rootView.height
                val covered = screen - frame.bottom
                // Below ~15% of the screen it's a navigation bar, not a keyboard.
                imeLegacy = if (covered > screen * 0.15) covered else 0
                setKeyboardPadding(root, imeLegacy)
            }
        }
    }

    private var barInsets = androidx.core.graphics.Insets.NONE
    private var imeLegacy = 0

    private fun setKeyboardPadding(v: View, ime: Int) {
        val b = barInsets
        val bottom = maxOf(ime, b.bottom)
        if (v.paddingBottom != bottom || v.paddingTop != b.top || v.paddingLeft != b.left || v.paddingRight != b.right)
            v.setPadding(b.left, b.top, b.right, bottom)
    }

    /**
     * Native fault screen ("storingsscherm"), shown instead of yet another reload when automatic
     * recovery keeps failing. It lives outside the WebView, so it always responds.
     */
    private fun buildFaultView() {
        faultView = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Ui.BG)
            visibility = View.GONE
            isClickable = true
            setPadding(dp(32), dp(32), dp(32), dp(32))
        }
        val card = Ui.card(this).apply { gravity = Gravity.CENTER_HORIZONTAL }
        card.addView(practiceLogoView(), LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(20) })
        card.addView(TextView(this).apply {
            text = "De pagina laadt even niet"
            textSize = 30f
            setTypeface(typeface, android.graphics.Typeface.BOLD)
            setTextColor(Ui.TEXT)
            gravity = Gravity.CENTER
        })
        card.addView(Ui.body(this, "Meld u alstublieft bij de balie.\nPlease report to the reception desk.", 20f).apply {
            gravity = Gravity.CENTER
            setPadding(0, dp(12), 0, dp(28))
        })
        card.addView(Ui.button(this, "Opnieuw proberen") { retryFromFault("knop") }.apply {
            textSize = 22f
            minHeight = dp(72)
        }, LinearLayout.LayoutParams(MATCH, ViewGroup.LayoutParams.WRAP_CONTENT))
        faultCountdown = Ui.body(this, "", 15f).apply { gravity = Gravity.CENTER; setPadding(0, dp(14), 0, dp(6)) }
        card.addView(faultCountdown)
        card.addView(Ui.button(this, "Beheer", primary = false) { showPinDialog() },
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(10) })
        faultView.addView(card, LinearLayout.LayoutParams(minOf(dp(560), resources.displayMetrics.widthPixels - dp(64)), ViewGroup.LayoutParams.WRAP_CONTENT))
    }

    private fun showFault(reason: String) {
        handler.removeCallbacks(retryLoad)
        handler.removeCallbacks(loadWatchdog)
        recoveryPending = false
        faultShown = true
        faultRetryAt = System.currentTimeMillis() + FAULT_RETRY_MS
        log.add("Storingsscherm getoond ($reason) – geen automatisch herladen meer, nieuwe poging over ${FAULT_RETRY_MS / 60_000} min")
        hideOverlay()
        faultView.visibility = View.VISIBLE
        faultView.bringToFront()
        handler.removeCallbacks(faultTick)
        handler.post(faultTick)
    }

    private fun retryFromFault(source: String) {
        if (!faultShown) return
        faultShown = false
        handler.removeCallbacks(faultTick)
        faultView.visibility = View.GONE
        loadRetryAttempt = 0
        log.add("Opnieuw proberen vanaf storingsscherm ($source)")
        recoveryPending = true
        showOverlay("Een moment geduld…")
        performRecovery(Recovery.SOFT_CLEAN, "storingsscherm, $source")
    }

    private fun showOverlay(message: String) {
        overlayText.text = message
        overlay.visibility = View.VISIBLE
        overlay.bringToFront()
    }

    private val practiceLogoViews = mutableListOf<android.widget.ImageView>()
    private var overlayProgress: ProgressBar? = null
    private var appliedBrandKey = ""

    private fun practiceBrandActive() = prefs.siteAdjustments && prefs.practiceBrand && !prefs.originalSite

    /** Remembers the practice logo/colour the site keeps in localStorage, for the kiosk's own screens. */
    private fun cachePracticeBrand(view: WebView, url: String?) {
        if (!practiceBrandActive() || url == null) return
        if (KioskPrefs.originOf(url) != KioskPrefs.originOf(prefs.url) || isSiteAdminPage(url)) return
        view.evaluateJavascript(PageEnhancer.PRACTICE_BRAND_JS) { r ->
            try {
                val j = JSONObject(org.json.JSONArray("[$r]").getString(0))
                val color = j.optString("color").takeIf { Regex("^#[0-9a-fA-F]{6}$").matches(it) } ?: ""
                val logo = j.optString("logo").takeIf { it.length in 1..600_000 } ?: ""
                if (color.isEmpty() && logo.isEmpty()) return@evaluateJavascript
                if (color != prefs.practiceColor) prefs.practiceColor = color
                if (logo != prefs.practiceLogo) prefs.practiceLogo = logo
                applyPracticeBrand()
            } catch (_: Exception) {
            }
        }
    }

    private fun applyPracticeBrand() {
        val on = practiceBrandActive()
        val key = if (on) prefs.practiceColor + prefs.practiceLogo.length + prefs.practiceLogo.takeLast(32) else ""
        if (key == appliedBrandKey) return
        appliedBrandKey = key
        val color = if (on) try { Color.parseColor(prefs.practiceColor) } catch (_: Exception) { Ui.BRAND } else Ui.BRAND
        overlayProgress?.indeterminateTintList = android.content.res.ColorStateList.valueOf(color)
        val bmp = if (on && prefs.practiceLogo.isNotEmpty()) try {
            val bytes = android.util.Base64.decode(prefs.practiceLogo.substringAfter("base64,"), android.util.Base64.DEFAULT)
            android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        } catch (_: Exception) { null } else null
        practiceLogoViews.forEach {
            it.setImageBitmap(bmp)
            it.visibility = if (bmp != null) View.VISIBLE else View.GONE
        }
    }

    private fun practiceLogoView(): android.widget.ImageView = android.widget.ImageView(this).apply {
        adjustViewBounds = true
        scaleType = android.widget.ImageView.ScaleType.FIT_CENTER
        val screenH = resources.displayMetrics.heightPixels
        maxHeight = (screenH * 0.2f).toInt().coerceIn(dp(72), dp(168))
        maxWidth = dp(420)
        visibility = View.GONE
        practiceLogoViews += this
    }

    private fun hideOverlay() {
        overlay.visibility = View.GONE
    }

    // ------------------------------------------------------------------ WebView

    @SuppressLint("SetJavaScriptEnabled")
    private fun configure(wv: WebView) {
        wv.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            @Suppress("DEPRECATION")
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            setSupportMultipleWindows(true)
            javaScriptCanOpenWindowsAutomatically = true
            loadWithOverviewMode = true
            useWideViewPort = true
            setSupportZoom(false)
            // Follow a larger Android font size a little (max 115%): more breaks the site's fixed
            // layouts, and "passend maken" absorbs the extra height.
            textZoom = (resources.configuration.fontScale * 100).toInt().coerceIn(100, 115)
            builtInZoomControls = false
            displayZoomControls = false
            cacheMode = WebSettings.LOAD_DEFAULT
            allowFileAccess = false
            allowContentAccess = false
        }
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(wv, true)
        wv.setBackgroundColor(Color.WHITE)
    }

    @SuppressLint("JavascriptInterface")
    private fun createWebView() {
        val wv = WebView(this)
        configure(wv)
        wv.addJavascriptInterface(KioskBridge(), "KioskBridge")
        monitorJs = pageScript()
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(wv, monitorJs, setOf("*"))
        }
        addLoginFill(wv)
        wv.webViewClient = MainClient()
        wv.webChromeClient = MainChrome()
        root.addView(wv, 0, FrameLayout.LayoutParams(MATCH, MATCH))
        webView = wv
    }

    /** Error monitor + keyboard/theme/text enhancer; a change in settings rebuilds the WebView. */
    /** True while the page must run without any of our adjustments (emergency switch or preview). */
    private fun originalActive() = prefs.originalSite || previewOriginal || prefs.autoOriginalSince > 0

    // ------------------------------------------------------------------ site change detection

    /** Misses per screen in this run; a screen missing its elements on 2 visits switches to the original site. */
    private val siteStrikes = mutableMapOf<String, Int>()
    private var pendingAutoOriginal = ""

    private fun siteMiss(page: String, detail: String) {
        if (originalActive() || pendingAutoOriginal.isNotEmpty()) return
        val n = (siteStrikes[page] ?: 0) + 1
        siteStrikes[page] = n
        prefs.siteWarning = detail
        if (n < 2) { log.add("Site lijkt gewijzigd: $detail (wordt bij volgend bezoek opnieuw gecontroleerd)"); return }
        pendingAutoOriginal = detail
        maybeAutoOriginal()
    }

    /** Switches only when nobody is using the screen, so a patient is never sent back mid check-in. */
    private fun maybeAutoOriginal() {
        val detail = pendingAutoOriginal
        if (detail.isEmpty() || System.currentTimeMillis() - lastTouchAt < AUTO_ORIGINAL_IDLE_MS) return
        pendingAutoOriginal = ""
        siteStrikes.clear()
        prefs.autoOriginalSince = System.currentTimeMillis()
        log.add("Site gewijzigd – aanpassingen tijdelijk uit ($detail). Nieuwe poging bij herstart of nachtonderhoud")
        recreateWebView()
        loadHome("site gewijzigd: originele site")
    }

    /** Ends the automatic fallback; the checks run again and switch back if the site is still changed. */
    private fun retryAdjustments(reason: String, reload: Boolean) {
        if (prefs.autoOriginalSince <= 0) return
        prefs.autoOriginalSince = 0
        siteStrikes.clear()
        log.add("Aanpassingen opnieuw geprobeerd na sitewijziging ($reason)")
        if (reload) { recreateWebView(); loadHome("aanpassingen opnieuw proberen") }
    }

    /** User name on the Microsoft sign-in page, also in a sign-in popup. Only that origin gets the script. */
    private fun addLoginFill(wv: WebView) {
        loginJs = LoginFill.build(this, prefs)
        if (loginJs.isNotEmpty() && WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(wv, loginJs, setOf(LoginFill.ORIGIN))
        }
    }

    /** Fallback for WebViews without document-start scripts. */
    private fun loginFillFallback(view: WebView, url: String?) {
        if (loginJs.isNotEmpty() && LoginFill.isLoginPage(url) &&
            !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) view.evaluateJavascript(loginJs, null)
    }

    private fun guardJs() = if (prefs.cultureGuard && prefs.siteAdjustments) cultureGuardJs(prefs.url) else ""

    private fun pageScript(): String =
        guardJs() + "\n" + buildMonitorJs(prefs.errorSelector) +
            if (originalActive()) "" else "\n" + PageEnhancer.build(this, prefs)

    /** Document-start scripts are fixed per WebView: rebuild it when the page script or the sign-in name changed. */
    private fun scriptsStale(): Boolean =
        pageScript() != monitorJs || LoginFill.build(this, prefs) != loginJs

    // ------------------------------------------------------------------ original site

    private var previewOriginal = false
    private lateinit var previewBar: TextView

    /** "Even origineel bekijken": temporary, with a native button back; ends after 10 min untouched. */
    private fun startOriginalPreview() {
        previewOriginal = true
        log.add("Originele site tijdelijk getoond (vergelijken)")
        recreateWebView()
        loadHome("originele site bekijken")
        previewBar.visibility = View.VISIBLE
        previewBar.bringToFront()
    }

    private fun endOriginalPreview(reason: String) {
        if (!previewOriginal) return
        previewOriginal = false
        previewBar.visibility = View.GONE
        log.add("Terug naar aangepaste weergave ($reason)")
        recreateWebView()
        loadHome("aangepaste weergave")
    }

    private fun setOriginalSite(on: Boolean) {
        prefs.originalSite = on
        if (on) prefs.siteWarning = ""
        if (!on) { prefs.autoOriginalSince = 0; siteStrikes.clear() }
        previewOriginal = false
        previewBar.visibility = View.GONE
        log.add(if (on) "Noodknop: originele site getoond, alle aanpassingen uit" else "Aanpassingen weer aan")
        recreateWebView()
        loadHome(if (on) "originele site" else "aanpassingen weer aan")
    }

    private fun destroyWebView() {
        webView?.let {
            handler.removeCallbacks(loadWatchdog)
            root.removeView(it)
            it.stopLoading()
            it.webChromeClient = null
            it.destroy()
        }
        webView = null
    }

    /** Recreating the WebView guarantees sessionStorage and in-memory state are gone. */
    private fun recreateWebView() {
        closePopup()
        destroyWebView()
        createWebView()
    }

    private fun loadHome(reason: String) {
        val url = prefs.url
        loadedUrl = url
        mainFrameFailed = false
        Log.i(TAG, "Laden ($reason): $url")
        webView?.loadUrl(url)
    }

    private fun isAppHost(url: String?): Boolean {
        val host = url?.let { Uri.parse(it).host } ?: return false
        val appHost = Uri.parse(prefs.url).host ?: return false
        return host.equals(appHost, ignoreCase = true)
    }

    private fun handleLoadError(description: String) {
        if (recoveryPending || faultShown) return
        if (loadRetryAttempt >= MAX_LOAD_RETRIES) {
            mainFrameFailed = true
            showFault("laadfout: $description")
            return
        }
        mainFrameFailed = true
        handler.removeCallbacks(loadWatchdog)
        handler.removeCallbacks(retryLoad)
        val delaySec = minOf(5L shl minOf(loadRetryAttempt, 4), 60L)
        loadRetryAttempt++
        log.add("Laadfout: $description – nieuwe poging over ${delaySec}s")
        showOverlay("Geen verbinding met de webpagina.\nNieuwe poging over $delaySec seconden…")
        handler.postDelayed(retryLoad, delaySec * 1000)
    }

    private inner class MainClient : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val scheme = request.url.scheme?.lowercase()
            if (scheme == "http" || scheme == "https") return false
            log.add("Externe link geblokkeerd: ${request.url.scheme}:")
            return true
        }

        override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) {
            handler.removeCallbacks(loadWatchdog)
            handler.postDelayed(loadWatchdog, LOAD_TIMEOUT_MS)
        }

        override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
            updateSiteBackBar(url)
            watchAuthCallback(url)
        }

        override fun onPageFinished(view: WebView, url: String?) {
            handler.removeCallbacks(loadWatchdog)
            updateSiteBackBar(url)
            watchAuthCallback(url)
            if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
                view.evaluateJavascript(monitorJs, null)
            }
            loginFillFallback(view, url)
            cachePracticeBrand(view, url)
            if (!mainFrameFailed && !recoveryPending) {
                loadRetryAttempt = 0
                hideOverlay()
            }
            CookieManager.getInstance().flush()
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (request.isForMainFrame) handleLoadError("${error.errorCode} ${error.description}")
        }

        override fun onReceivedHttpError(
            view: WebView, request: WebResourceRequest, errorResponse: WebResourceResponse
        ) {
            if (request.isForMainFrame && errorResponse.statusCode >= 500) {
                handleLoadError("HTTP ${errorResponse.statusCode}")
            }
        }

        @SuppressLint("WebViewClientOnReceivedSslError")
        override fun onReceivedSslError(view: WebView, handler: SslErrorHandler, error: SslError) {
            handler.cancel()
            if (isAppHost(error.url)) handleLoadError("certificaatfout")
        }

        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            val crashed = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) detail.didCrash() else true
            log.add("WebView-renderer gestopt (crash=$crashed) – WebView opnieuw opgebouwd")
            if (view === popupView) {
                closePopup()
            } else {
                recreateWebView()
                loadHome("renderer hersteld")
            }
            return true
        }
    }

    private inner class MainChrome : WebChromeClient() {
        override fun onPermissionRequest(request: PermissionRequest) {
            runOnUiThread { handlePermissionRequest(request) }
        }

        override fun onCreateWindow(
            view: WebView, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message
        ): Boolean {
            // OAuth/OpenID logins (e.g. MSAL) may open a popup; keep it inside the app.
            openPopup(resultMsg)
            return true
        }

        override fun onConsoleMessage(consoleMessage: ConsoleMessage): Boolean {
            if (BuildConfig.DEBUG) Log.d(TAG, "console: ${consoleMessage.message()}")
            return true
        }
    }

    // ------------------------------------------------------------------ camera (QR)

    private fun hasCameraPermission() =
        ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED

    private fun handlePermissionRequest(request: PermissionRequest) {
        val wantsVideo = PermissionRequest.RESOURCE_VIDEO_CAPTURE in request.resources
        val appOrigin = KioskPrefs.originOf(prefs.url)
        val trusted = appOrigin != null && KioskPrefs.originOf(request.origin.toString()) == appOrigin
        if (!wantsVideo || !trusted || !prefs.autoGrantCamera) {
            request.deny()
            return
        }
        if (hasCameraPermission()) {
            request.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE))
        } else {
            pendingCameraRequest?.deny()
            pendingCameraRequest = request
            cameraPermission.launch(Manifest.permission.CAMERA)
        }
    }

    // ------------------------------------------------------------------ popups

    @SuppressLint("SetJavaScriptEnabled")
    private fun openPopup(resultMsg: Message) {
        closePopup()
        val container = FrameLayout(this).apply { setBackgroundColor(Color.WHITE) }
        val popup = WebView(this)
        configure(popup)
        addLoginFill(popup)
        popup.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val scheme = request.url.scheme?.lowercase()
                return !(scheme == "http" || scheme == "https")
            }

            override fun onPageFinished(view: WebView, url: String?) = loginFillFallback(view, url)
        }
        popup.webChromeClient = object : WebChromeClient() {
            override fun onCloseWindow(window: WebView) = closePopup()
            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread { request.deny() }
            }
        }
        container.addView(popup, FrameLayout.LayoutParams(MATCH, MATCH))
        container.addView(Button(this).apply {
            text = "Sluiten"
            setOnClickListener { closePopup() }
        }, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT,
            Gravity.BOTTOM or Gravity.END).apply { setMargins(dp(16), dp(16), dp(16), dp(16)) })
        root.addView(container, FrameLayout.LayoutParams(MATCH, MATCH))
        popupContainer = container
        popupView = popup
        (resultMsg.obj as WebView.WebViewTransport).webView = popup
        resultMsg.sendToTarget()
    }

    private fun closePopup() {
        popupContainer?.let { root.removeView(it) }
        popupView?.destroy()
        popupView = null
        popupContainer = null
    }

    // ------------------------------------------------------------------ recovery

    inner class KioskBridge {
        @JavascriptInterface
        fun onPageError(detail: String?) {
            handler.post { onPageErrorDetected(detail.orEmpty().trim()) }
        }

        /** Premium (auto) measured a slow render: switch to the light variant from now on. */
        @JavascriptInterface
        fun onSlowRender(fps: Int) {
            handler.post {
                if (prefs.premiumAutoLite || prefs.premiumVariant != "auto") return@post
                prefs.premiumAutoLite = true
                log.add("Trage weergave gemeten ($fps beelden/s): Premium licht ingeschakeld")
            }
        }

        /** One of our page scripts failed (caught, the site keeps working): counts as a miss. */
        @JavascriptInterface
        fun onSiteChanged(detail: String?) {
            val d = detail.orEmpty().trim().take(120)
            handler.post { if (d.isNotEmpty()) siteMiss("script", d) }
        }

        /** Result of the check on a known screen: elements our adjustments rely on present or not. */
        @JavascriptInterface
        fun onSiteCheck(page: String?, ok: Boolean, detail: String?) {
            val p = page.orEmpty().take(20)
            val d = detail.orEmpty().trim().take(120)
            handler.post {
                if (p.isEmpty()) return@post
                if (ok) siteStrikes.remove(p) else siteMiss(p, d.ifEmpty { "$p: elementen niet gevonden" })
            }
        }

        /** Build hash of the site; a change is only logged, never a reason to switch off. */
        @JavascriptInterface
        fun onSiteVersion(hash: String?) {
            val h = hash.orEmpty().trim().take(80)
            handler.post {
                if (h.isEmpty() || h == prefs.siteBuild) return@post
                val now = System.currentTimeMillis()
                if (prefs.siteBuild.isNotEmpty()) {
                    prefs.siteBuildChangedAt = now
                    log.add("Siteversie gewijzigd (${prefs.siteBuild.take(10)} → ${h.take(10)})")
                }
                prefs.siteBuild = h
                prefs.siteBuildSince = now
            }
        }

        /** Administration name and location the site shows on the start screen (before our changes). */
        @JavascriptInterface
        fun onWelcomeInfo(name: String?, location: String?) {
            val n = name.orEmpty().trim().take(200)
            val l = location.orEmpty().trim().take(200)
            handler.post {
                if (n.isNotEmpty() || l.isNotEmpty()) {
                    if (n != prefs.siteWelcomeName) prefs.siteWelcomeName = n
                    if (l != prefs.siteWelcomeLocation) prefs.siteWelcomeLocation = l
                }
            }
        }

        /** "Kiosk-instellingen" button injected into the site's own admin page. Only opens the PIN prompt. */
        @JavascriptInterface
        fun openAdmin() {
            handler.post {
                val now = System.currentTimeMillis()
                if (now - lastBridgeAdminAt < 2_000) return@post
                lastBridgeAdminAt = now
                showPinDialog()
            }
        }
    }

    private var lastBridgeAdminAt = 0L

    /** Opens a route of the kiosk site (its own admin/settings) without reloading the app. */
    private fun openSitePage(path: String) {
        val origin = KioskPrefs.originOf(prefs.url) ?: return
        val wv = webView ?: return
        val onSite = KioskPrefs.originOf(wv.url ?: "") == origin
        if (onSite) {
            val p = org.json.JSONObject.quote(path)
            wv.evaluateJavascript(
                "(function(){try{Blazor.navigateTo($p);return 'ok'}catch(e){location.assign($p);return 'href'}})()", null
            )
        } else {
            wv.loadUrl(origin + path)
        }
        log.add("Site-pagina geopend via beheermenu: $path")
    }

    /**
     * Tiered recovery: plain reload → clear HTTP cache + sessionStorage (keeps login and
     * location choice) → full wipe (last resort). An error within the escalation window
     * after the previous recovery moves to the next step.
     */
    private fun onPageErrorDetected(detail: String) {
        if (recoveryPending || faultShown) return
        val now = System.currentTimeMillis()
        var step = prefs.recoveryStep
        if (now - prefs.lastRecoveryAt > prefs.escalationWindowMin * 60_000L) step = 0

        val reloads = prefs.reloadAttempts.coerceAtLeast(0)
        val softs = prefs.softCleanAttempts.coerceAtLeast(0)
        val fullAt = reloads + softs
        val action = when {
            step < reloads -> Recovery.RELOAD
            step < fullAt -> Recovery.SOFT_CLEAN
            step == fullAt && prefs.autoFullWipe -> Recovery.SITE_RESET
            else -> Recovery.SOFT_CLEAN
        }
        // All steps used: stop reloading (v1.1.4 kept looping here) and show the fault screen.
        val overflow = step - fullAt - (if (prefs.autoFullWipe) 1 else 0)
        prefs.recoveryStep = step + 1
        prefs.lastRecoveryAt = now
        if (overflow >= 0) {
            showFault("foutmelding bleef terugkomen" + if (detail.isNotEmpty()) " – \"${detail.take(80)}\"" else "")
            return
        }
        val delayMs = 1_500L

        recoveryPending = true
        log.add(
            "Foutmelding op pagina (stap ${step + 1}): ${actionLabel(action)}" +
                (if (delayMs > 5_000) " over ${delayMs / 1000}s" else "") +
                (if (detail.isNotEmpty()) " – \"${detail.take(80)}\"" else "")
        )
        showOverlay("Een moment geduld…\nDe pagina wordt automatisch hersteld.")
        handler.postDelayed({ performRecovery(action, "automatisch") }, delayMs)
    }

    /**
     * The site's sign-in return page. Opened without the one-time code (restored or reloaded page) the
     * site does nothing there: "Authoriseren" stays forever and a reload does not help.
     */
    private fun isAuthCallback(url: String?): Boolean {
        if (url.isNullOrEmpty() || !prefs.cultureGuard || !prefs.siteAdjustments) return false
        val origin = KioskPrefs.originOf(prefs.url) ?: return false
        if (KioskPrefs.originOf(url) != origin) return false
        return (Uri.parse(url).path ?: "").lowercase().trimEnd('/') == AUTH_CALLBACK_PATH
    }

    private fun watchAuthCallback(url: String?) {
        if (!isAuthCallback(url)) {
            handler.removeCallbacks(authWatchdog)
            authWatching = false
        } else if (!authWatching) {
            authWatching = true
            handler.postDelayed(authWatchdog, AUTH_STUCK_MS)
        }
    }

    /** Still on the sign-in return page: load the start address. Again within 10 min: the normal recovery steps. */
    private fun onAuthStuck() {
        if (recoveryPending || faultShown || mainFrameFailed || !isAuthCallback(webView?.url)) return
        val now = System.currentTimeMillis()
        val again = now - lastAuthStuckAt < AUTH_REPEAT_MS
        lastAuthStuckAt = now
        if (again) {
            onPageErrorDetected("inloggen blijft hangen op Authoriseren")
        } else {
            log.add("Inloggen bleef hangen op Authoriseren – startadres geladen")
            loadHome("inloggen bleef hangen")
        }
    }

    private fun actionLabel(a: Recovery) = when (a) {
        Recovery.RELOAD -> "herladen"
        Recovery.SOFT_CLEAN -> "cache + sessie wissen en herladen"
        Recovery.SITE_RESET -> "sitegegevens wissen (Microsoft-login blijft)"
        Recovery.FULL_WIPE -> "VOLLEDIGE reset (opnieuw inloggen nodig)"
    }

    private fun performRecovery(action: Recovery, source: String) {
        handler.removeCallbacks(retryLoad)
        when (action) {
            Recovery.RELOAD -> {
                recoveryPending = false
                mainFrameFailed = false
                val wv = webView
                if (wv == null) loadHome("herladen")
                else wv.evaluateJavascript(guardJs()) { wv.reload() }
            }
            Recovery.SOFT_CLEAN -> {
                webView?.evaluateJavascript(guardJs(), null)
                webView?.clearCache(true)
                webView?.evaluateJavascript("try{sessionStorage.clear()}catch(e){}", null)
                handler.postDelayed({
                    recreateWebView()
                    recoveryPending = false
                    loadHome("cache gewist ($source)")
                }, 300)
            }
            Recovery.SITE_RESET -> siteReset(source)
            Recovery.FULL_WIPE -> {
                closePopup()
                webView?.clearCache(true)
                destroyWebView()
                WebStorage.getInstance().deleteAllData()
                WebViewDatabase.getInstance(this).clearHttpAuthUsernamePassword()
                @Suppress("DEPRECATION")
                WebViewDatabase.getInstance(this).clearFormData()
                CookieManager.getInstance().removeAllCookies {
                    CookieManager.getInstance().flush()
                    createWebView()
                    webView?.clearCache(true)
                    recoveryPending = false
                    loadHome("volledige reset ($source)")
                }
            }
        }
    }

    /**
     * Quietly reloads the start screen after a period without touch. The site renews its
     * Microsoft tokens during start-up, so this happens at a calm moment instead of in the middle
     * of a patient's check-in after the tablet has been idle for a long time.
     */
    // ------------------------------------------------------------------ site admin pages

    private lateinit var siteBackBar: TextView

    /**
     * The site's own admin pages. /Settings has no way back at all (Opslaan/Annuleren stay on
     * the page; in a normal browser you'd press Back), so the kiosk offers a native way out.
     */
    private fun isSiteAdminPage(url: String?): Boolean {
        if (url.isNullOrEmpty() || !prefs.siteAdjustments) return false
        val origin = KioskPrefs.originOf(prefs.url) ?: return false
        if (KioskPrefs.originOf(url) != origin) return false
        val path = (Uri.parse(url).path ?: "").lowercase().trimEnd('/')
        return path == "/settings" || path.startsWith("/settings/") || path.startsWith("/maintenance")
    }

    private fun updateSiteBackBar(url: String?) {
        if (!::siteBackBar.isInitialized) return
        val show = isSiteAdminPage(url)
        siteBackBar.visibility = if (show) View.VISIBLE else View.GONE
        if (show) siteBackBar.bringToFront()
        refreshUpdateBadge()
    }

    private fun backToStart(reason: String) {
        log.add("Terug naar aanmeldscherm ($reason)")
        siteBackBar.visibility = View.GONE
        loadHome("terug naar aanmeldscherm")
    }

    /** Never leave the tablet on a site admin page: back to the start screen after 5 min untouched. */
    private fun maybeLeaveSiteAdmin() {
        if (recoveryPending || faultShown) return
        if (System.currentTimeMillis() - lastTouchAt < SITE_ADMIN_IDLE_MS) return
        if (isSiteAdminPage(webView?.url)) backToStart("${SITE_ADMIN_IDLE_MS / 60_000} min zonder aanraking op beheerpagina")
    }

    /**
     * Optional (default off, prefs.idleRefreshMin = 0), only for fixing a problem: after N min without touch
     * load the start address again, on any page. On the start page this is a refresh; elsewhere it returns to start.
     */
    private fun maybeIdleRefresh() {
        val min = prefs.idleRefreshMin
        if (min <= 0 || recoveryPending || mainFrameFailed || faultShown) return
        val now = System.currentTimeMillis()
        val idleMs = min * 60_000L
        if (now - lastTouchAt < idleMs || now - lastIdleRefreshAt < idleMs) return
        val current = webView?.url ?: return
        lastIdleRefreshAt = now
        if (current.trimEnd('/') == prefs.url.trimEnd('/')) {
            log.add("Startscherm ververst na $min min zonder aanraking")
        } else {
            log.add("Terug naar startpagina na $min min zonder aanraking")
        }
        loadHome("verversen of terug naar start bij stilstand")
    }

    private fun checkNightly() {
        if (!prefs.nightlyEnabled) return
        val parts = prefs.nightlyTime.split(":")
        val h = parts.getOrNull(0)?.toIntOrNull() ?: return
        val m = parts.getOrNull(1)?.toIntOrNull() ?: 0
        val now = Calendar.getInstance()
        val target = (now.clone() as Calendar).apply {
            set(Calendar.HOUR_OF_DAY, h); set(Calendar.MINUTE, m); set(Calendar.SECOND, 0)
        }
        val today = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
        val diff = now.timeInMillis - target.timeInMillis
        // Only within one hour after the scheduled time, so a later start doesn't trigger it.
        if (diff in 0..3_600_000L && prefs.nightlyLastDate != today && !recoveryPending && !faultShown) {
            prefs.nightlyLastDate = today
            log.add("Nachtelijke onderhoudsreload: cache gewist (login blijft behouden)")
            webView?.clearCache(true)
            if (prefs.autoOriginalSince > 0) { retryAdjustments("nachtonderhoud", reload = false); recreateWebView() }
            loadHome("nachtelijk onderhoud")
        }
    }

    // ------------------------------------------------------------------ admin

    override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
        // Hidden admin gestures: 5 quick taps or holding 3 s in the bottom-left corner. Handled
        // natively here, so they work even when the page hangs. Touches still reach the page;
        // top corners are left alone (the site uses them).
        val zone = dp(90)
        val inCorner = ev.x < zone && ev.y > root.height - zone
        when (ev.actionMasked) {
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL, MotionEvent.ACTION_POINTER_DOWN ->
                handler.removeCallbacks(cornerLongPress)
            MotionEvent.ACTION_MOVE -> if (!inCorner) handler.removeCallbacks(cornerLongPress)
        }
        if (ev.actionMasked == MotionEvent.ACTION_DOWN) {
            lastTouchAt = System.currentTimeMillis()
            handler.removeCallbacks(cornerLongPress)
            if (inCorner) {
                handler.postDelayed(cornerLongPress, CORNER_HOLD_MS)
                val now = System.currentTimeMillis()
                if (now - cornerFirstTapAt > 3_000) {
                    cornerFirstTapAt = now
                    cornerTapCount = 0
                }
                cornerTapCount++
                if (cornerTapCount >= 5) {
                    cornerTapCount = 0
                    showPinDialog()
                }
            }
        }
        return super.dispatchTouchEvent(ev)
    }

    /** Hardware fallback when the screen doesn't respond: press volume-down 5× quickly. */
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.keyCode == KeyEvent.KEYCODE_VOLUME_DOWN && event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) {
            val now = System.currentTimeMillis()
            if (now - volumeFirstTapAt > 3_000) {
                volumeFirstTapAt = now
                volumeTapCount = 0
            }
            if (++volumeTapCount >= 5) {
                volumeTapCount = 0
                showPinDialog()
            }
        }
        return super.dispatchKeyEvent(event)
    }

    private fun showPinDialog() {
        if (!prefs.hasPin) { askNewPin(); return }
        Ui.askPin(this, "Beheer", null, onSuccess = { showAdminMenu() })
    }

    /** First time in the admin menu: choose a PIN; from then on the kiosk is pinned and needs it. */
    private fun askNewPin() {
        Ui.askNewPin(this, onSaved = { pin ->
            prefs.pin = pin
            log.add("Beheer-PIN ingesteld")
            showAdminMenu()
            applyLockTask()
        })
    }

    /** The update notice: staff tap it, enter the PIN and get the update offer (nothing else). */
    private fun askPinForUpdate() {
        val v = prefs.updateAvailable
        Ui.askPin(this, "Update", if (v.isNotEmpty()) "Versie $v installeren (nu ${BuildConfig.VERSION_NAME})" else null,
            onSuccess = { updateNow() })
    }

    /** Shows the update notice when an update waits, unless another top-centre bar is in view. */
    private fun refreshUpdateBadge() {
        if (!::updateBadge.isInitialized) return
        val show = prefs.autoUpdate && prefs.updateAvailable.isNotEmpty() &&
            siteBackBar.visibility != View.VISIBLE && previewBar.visibility != View.VISIBLE
        updateBadge.visibility = if (show) View.VISIBLE else View.GONE
    }

    private class MenuItem(val label: String, val detail: String? = null, val danger: Boolean = false, val action: () -> Unit)

    /** Admin menu (behind the PIN): only the everyday tasks; the rest is under "Meer opties". */
    private fun showAdminMenu() {
        val sections = mutableListOf<Pair<String, List<MenuItem>>>()
        warningItems()?.let { sections += "Let op" to it }
        val main = mutableListOf(
            MenuItem("Kiosk verlaten", "Naar Android. Terug: tik op het app-icoon") { leaveToAndroidHome() },
            MenuItem("Instel-QR-code scannen", "Instellingen laden van een QR-code") { scanConfig() },
            MenuItem("Generator openen", "Instellingen maken in Chrome; kiosk ${GENERATOR_MS / 60_000} min open") { openGenerator() },
        )
        if (!DeviceOwner.isDeviceOwner(this) && !prefs.homeByAdmin) {
            main += MenuItem("Kiosk als startscherm", "Start vanzelf na herstart en na de Home-knop") { becomeHome() }
        }
        if (prefs.siteAdjustments) main += MenuItem("Menu van de aanmeldsite", "Locatie, licentie of praktijk opnieuw kiezen") {
            openSitePage("/Maintenance/Info")
        }
        val waiting = prefs.updateAvailable
        main += if (waiting.isNotEmpty()) MenuItem("Bijwerken naar $waiting", "Nu versie ${BuildConfig.VERSION_NAME}") { updateNow() }
        else MenuItem("Zoeken naar update", "Nu versie ${BuildConfig.VERSION_NAME}") { updateNow() }
        main += MenuItem("Meer opties") { showMoreMenu() }
        sections += "" to main
        showMenu("Beheer", sections)
    }

    /** Warnings about the site (adjustments switched off, or site seems changed); null when all is well. */
    private fun warningItems(): List<MenuItem>? {
        val warning = prefs.siteWarning
        return if (prefs.autoOriginalSince > 0 && !prefs.originalSite) listOf(
            MenuItem("Aanpassingen staan tijdelijk uit", "Site gewijzigd sinds ${shortTime(prefs.autoOriginalSince)}: $warning") { showLog() },
            MenuItem("Aanpassingen opnieuw proberen", "Gaan vanzelf weer uit als de site nog niet werkt") {
                retryAdjustments("beheermenu", reload = true)
            },
        ) else if (warning.isNotEmpty() && !prefs.originalSite) listOf(
            MenuItem("Site lijkt gewijzigd", "$warning. Tik om de originele site te bekijken") { startOriginalPreview() },
            MenuItem("Melding wissen") { prefs.siteWarning = ""; siteStrikes.clear() },
        ) else null
    }

    private fun showMoreMenu() {
        val sections = mutableListOf<Pair<String, List<MenuItem>>>()
        sections += "Pagina" to listOf(
            MenuItem("Pagina herladen") { performRecovery(Recovery.RELOAD, "beheer") },
            MenuItem("Cache wissen", "Login en locatie blijven") {
                recoveryPending = true
                showOverlay("Cache wordt gewist…")
                performRecovery(Recovery.SOFT_CLEAN, "beheer")
            },
            MenuItem("Sitegegevens wissen", "Microsoft-login blijft") {
                recoveryPending = true
                showOverlay("Sitegegevens worden gewist…")
                performRecovery(Recovery.SITE_RESET, "beheer")
            },
            MenuItem("Alles wissen", "Ook de Microsoft-login: daarna opnieuw inloggen", danger = true) { confirmFullWipe() },
            MenuItem("Logboek", "Wat de kiosk zelf heeft hersteld") { showLog() },
        )
        if (prefs.siteAdjustments) {
            val site = mutableListOf(
                MenuItem("Instellingen van de aanmeldsite", "Logo, kleur, tijdvak, bericht. Geldt voor alle tablets") { openSitePage("/Settings") },
            )
            if (isSiteAdminPage(webView?.url)) site += MenuItem("Terug naar aanmeldscherm", "Gaat ook vanzelf na ${SITE_ADMIN_IDLE_MS / 60_000} min") {
                backToStart("beheermenu")
            }
            site += if (prefs.originalSite) MenuItem("Aanpassingen weer aan", "Nu: originele site (noodknop)") { setOriginalSite(false) }
            else MenuItem("Originele site tonen", "Noodknop: alle aanpassingen uit tot je ze weer aanzet", danger = true) { setOriginalSite(true) }
            if (!prefs.originalSite) site += if (previewOriginal) MenuItem("Terug naar aangepaste weergave") { endOriginalPreview("beheermenu") }
            else MenuItem("Even origineel bekijken", "10 minuten, daarna vanzelf terug") { startOriginalPreview() }
            sections += "Aanmeldsite" to site
        }
        sections += "Instellingen" to listOf(
            MenuItem("Instellingen", "Tablet, herstel, updates") { startActivity(Intent(this, SettingsActivity::class.java)) },
            MenuItem("Startadres wijzigen") { openSetup(authorized = true) },
            MenuItem("QR-code van deze tablet tonen", "Om een volgende tablet hetzelfde in te stellen") { showExportQr() },
            MenuItem("Instellingen opslaan als bestand") { exportConfigFile() },
            MenuItem("Instellingen laden uit bestand") { importConfigFile() },
        )
        val android = mutableListOf(
            MenuItem("Android-instellingen", "Kiosk 10 minuten uit") { leaveKiosk(Intent(Settings.ACTION_SETTINGS), releaseHome = true) },
        )
        when {
            DeviceOwner.isDeviceOwner(this) ->
                android += MenuItem("Device owner verwijderen", "Nodig om de app te verwijderen", danger = true) { confirmRemoveDeviceOwner() }
            prefs.homeByAdmin -> android += MenuItem("Gewoon startscherm terugzetten", "Kiosk start dan niet meer vanzelf") { restoreOriginalHome() }
            else -> android += MenuItem("Kiosk als startscherm", "Start vanzelf na herstart en na de Home-knop") { becomeHome() }
        }
        android += MenuItem("Info", "Versie ${BuildConfig.VERSION_NAME} · WebView ${DeviceCaps.webViewVersion(this).substringBefore('.').ifEmpty { "?" }} · stijl ${activeStyleLabel()}") { showInfo() }
        sections += "Android" to android
        showMenu("Meer opties", sections)
    }

    private fun showMenu(title: String, sections: List<Pair<String, List<MenuItem>>>) {
        val list = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(4), dp(16), dp(8))
        }
        lateinit var dialog: AlertDialog
        sections.forEach { (head, items) ->
            if (head.isNotEmpty()) list.addView(Ui.section(this, head).apply { setPadding(dp(4), dp(14), 0, dp(6)) })
            else list.addView(View(this), LinearLayout.LayoutParams(MATCH, dp(10)))
            val card = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                background = Ui.rounded(this@MainActivity, android.graphics.Color.WHITE, 14, Ui.LINE)
            }
            items.forEachIndexed { i, item ->
                if (i > 0) card.addView(View(this).apply { setBackgroundColor(Ui.LINE) },
                    LinearLayout.LayoutParams(MATCH, 1).apply { marginStart = dp(16) })
                card.addView(menuRow(item) { dialog.dismiss(); item.action() }, LinearLayout.LayoutParams(MATCH, ViewGroup.LayoutParams.WRAP_CONTENT))
            }
            list.addView(card, LinearLayout.LayoutParams(MATCH, ViewGroup.LayoutParams.WRAP_CONTENT))
        }
        dialog = AlertDialog.Builder(this)
            .setTitle(title)
            .setView(ScrollView(this).apply { addView(list) })
            .setNegativeButton("Sluiten", null)
            .create()
        dialog.show()
    }

    // ------------------------------------------------------------------ settings QR / online file

    /** Runs when a follow-up scan ("Nog een code scannen") is cancelled: the earlier import still counts. */
    private var pendingScanFinish: (() -> Unit)? = null
    private var importedChanges = false

    private val configScanner = registerForActivityResult(com.journeyapps.barcodescanner.ScanContract()) { result ->
        val finish = pendingScanFinish; pendingScanFinish = null
        val text = result.contents
        if (text == null) { finish?.invoke(); return@registerForActivityResult }
        ConfigQr.confirmImport(this, prefs, text, more = {
            importedChanges = true
            pendingScanFinish = { finishScanImport() }
            scanConfig()
        }) { r ->
            if (r.ok) {
                if (r.changes.isNotEmpty()) importedChanges = true
                finishScanImport()
            }
        }
    }

    private fun finishScanImport() {
        val changed = importedChanges
        importedChanges = false
        Toast.makeText(this, if (!changed) "Geen wijzigingen" else "Instellingen geïmporteerd", Toast.LENGTH_LONG).show()
        if (changed) {
            applyConfigChange("instellingen geïmporteerd")
            if (homeWish()) becomeHome()
        }
    }

    /**
     * Carries out a "home" wish from an imported code or file: releasing the home screen happens
     * right away, becoming it returns true so the caller can show Android's chooser. Consumes the wish.
     */
    private fun homeWish(): Boolean {
        val want = prefs.homeWanted ?: return false
        prefs.homeWanted = null
        if (DeviceOwner.isDeviceOwner(this)) return false
        if (!want && prefs.homeByAdmin) {
            prefs.homeByAdmin = false
            DeviceOwner.setHomeAlias(this, false)
            log.add("Startscherm teruggezet naar het originele startscherm (instellingen geïmporteerd)")
        }
        return want && !prefs.homeByAdmin
    }

    private fun scanConfig() {
        if (!hasCameraPermission()) {
            Toast.makeText(this, "Camera-toestemming nodig om te scannen", Toast.LENGTH_LONG).show()
            cameraPermission.launch(Manifest.permission.CAMERA)
            return
        }
        configScanner.launch(ConfigQr.scanOptions())
    }

    private fun showExportQr() = ConfigQr.showExport(this, prefs)

    // Settings file (.akcfg = readable JSON, same schema as the QR code and the online file).
    // The system file picker runs outside the kiosk lock, so the lock is released while it is open.
    private var pickerUnlockBefore = 0L

    private val exportFile = registerForActivityResult(ActivityResultContracts.CreateDocument("application/octet-stream")) { uri ->
        endFilePicker()
        if (uri == null) return@registerForActivityResult
        try {
            val text = KioskConfig.export(prefs).toString(2) + "\n"
            contentResolver.openOutputStream(uri, "wt")!!.use { it.write(text.toByteArray(Charsets.UTF_8)) }
            log.add("Instellingen geëxporteerd naar bestand")
            Toast.makeText(this, "Instellingen opgeslagen", Toast.LENGTH_LONG).show()
        } catch (e: Exception) {
            log.add("Exporteren naar bestand mislukt: ${e.message}")
            Toast.makeText(this, "Opslaan mislukt: ${e.message}", Toast.LENGTH_LONG).show()
        }
    }

    private val importFile = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        endFilePicker()
        if (uri == null) return@registerForActivityResult
        val text = try {
            contentResolver.openInputStream(uri)!!.use { input ->
                val bytes = input.readBytes()
                require(bytes.size <= 1_000_000) { "bestand is te groot" }
                String(bytes, Charsets.UTF_8).removePrefix("\uFEFF")
            }
        } catch (e: Exception) {
            Toast.makeText(this, "Bestand lezen mislukt: ${e.message}", Toast.LENGTH_LONG).show()
            return@registerForActivityResult
        }
        ConfigQr.confirmImport(this, prefs, text, "bestand") { r ->
            if (r.ok) {
                Toast.makeText(this, if (r.changes.isEmpty()) "Geen wijzigingen" else "Instellingen geïmporteerd", Toast.LENGTH_LONG).show()
                if (r.changes.isNotEmpty()) {
                    applyConfigChange("instellingen geïmporteerd uit bestand")
                    if (homeWish()) becomeHome()
                }
            }
        }
    }

    private fun beginFilePicker(launch: () -> Unit) {
        pickerUnlockBefore = adminUnlockedUntil
        adminUnlockedUntil = System.currentTimeMillis() + 10 * 60_000L
        KioskPolicy.exitLockTask(this)
        try {
            launch()
        } catch (_: Exception) {
            endFilePicker()
            applyLockTask()
            Toast.makeText(this, "Geen bestandskiezer beschikbaar op dit apparaat", Toast.LENGTH_LONG).show()
        }
    }

    /** Back from the picker: onResume re-applies the kiosk lock. */
    private fun endFilePicker() {
        adminUnlockedUntil = pickerUnlockBefore
    }

    private fun exportConfigFile() {
        val base = prefs.configName.lowercase(Locale.ROOT).replace(Regex("[^a-z0-9]+"), "-").trim('-')
            .ifEmpty { "kiosk-instellingen" }
        beginFilePicker { exportFile.launch("$base.akcfg") }
    }

    private fun importConfigFile() = beginFilePicker { importFile.launch(arrayOf("*/*")) }

    private var configBusy = false
    private var configReloadPending = false

    /** Periodically fetches the online settings file (https only); changes apply at a quiet moment. */
    private fun maybeFetchConfig() {
        val now = System.currentTimeMillis()
        if (configReloadPending && now - lastTouchAt > 60_000L && !recoveryPending && !faultShown && now >= adminUnlockedUntil) {
            configReloadPending = false
            applyConfigChange("online instellingen gewijzigd")
        }
        val url = prefs.configUrl
        if (url.isEmpty() || configBusy) return
        if (now - prefs.configLastFetch < prefs.configRefreshMin.coerceAtLeast(15) * 60_000L) return
        prefs.configLastFetch = now
        configBusy = true
        Thread {
            var error: String? = null
            val body = try { Updater.httpGet(url).trim() } catch (e: Exception) { error = e.message ?: e.javaClass.simpleName; null }
            handler.post {
                configBusy = false
                if (isFinishing || isDestroyed) return@post
                if (body == null) { log.add("Online instellingen ophalen mislukt: $error"); return@post }
                if (body.length > 200_000) { log.add("Online instellingen genegeerd: bestand te groot"); return@post }
                val hash = KioskConfig.sha256(body)
                if (hash == prefs.configLastHash) return@post
                val json = KioskConfig.decode(body)
                if (json == null) { log.add("Online instellingen genegeerd: geen geldig bestand"); return@post }
                val r = KioskConfig.apply(this, prefs, json, "online")
                if (!r.ok) { log.add("Online instellingen genegeerd: ${r.error}"); return@post }
                prefs.configLastHash = hash
                if (r.changes.isNotEmpty()) configReloadPending = true
            }
        }.start()
    }

    /** Makes imported settings take effect: rebuild the page if needed and re-apply the kiosk lock. */
    private fun applyConfigChange(reason: String) {
        KioskPrefs.applyOrientation(this, prefs.orientation)
        if (webView == null || scriptsStale()) recreateWebView()
        loadHome(reason)
        applyLockTask()
    }

    private fun activeStyleLabel(): String = when {
        !prefs.siteAdjustments -> "geen (siteprofiel geen)"
        originalActive() -> "origineel"
        !prefs.enhancedLook -> "uit"
        else -> DeviceCaps.styleLabel(DeviceCaps.look(this, prefs))
    }

    /** App/WebView/RAM and the style actually in use, with a shortcut to update the WebView. */
    private fun showInfo() {
        val wv = webView ?: return showInfo(null)
        // Page size in CSS px + dpr (what the site really gets), plus the "passend maken" zoom.
        val js = "(function(){var a=document.getElementById('app');" +
            "var z=a&&a.style.zoom?' · passend '+Math.round(parseFloat(a.style.zoom)*100)+'%':'';" +
            "return innerWidth+'×'+innerHeight+' CSS px @ '+Math.round(devicePixelRatio*100)/100+'x'+z})()"
        wv.evaluateJavascript(js) { r ->
            val v = try { org.json.JSONArray("[$r]").optString(0) } catch (_: Exception) { "" }
            showInfo(v.takeIf { it.isNotEmpty() && it != "null" })
        }
    }

    private fun showInfo(viewport: String?) {
        val major = DeviceCaps.webViewMajor(this)
        val msg = StringBuilder()
            .append("${getString(R.string.app_name)} ${BuildConfig.VERSION_NAME}\n")
            .append(DeviceCaps.summary(this, prefs, viewport))
        msg.append("\nSiteprofiel: ${prefs.siteProfile}")
        msg.append("\nSchermstand: ${KioskPrefs.orientationLabel(prefs.orientation)}")
        if (prefs.configName.isNotBlank()) msg.append("\nInstellingen: ${prefs.configName}")
        if (prefs.configUrl.isNotBlank()) {
            val last = prefs.configLastFetch
            msg.append("\nOnline instellingen: ${Uri.parse(prefs.configUrl).host}, elke ${prefs.configRefreshMin} min")
            if (last > 0) msg.append(" (laatst ${SimpleDateFormat("dd-MM HH:mm", Locale.getDefault()).format(Date(last))})")
        }
        if (prefs.autoOriginalSince > 0) msg.append("\nSite gewijzigd – aanpassingen tijdelijk uit (sinds ${shortTime(prefs.autoOriginalSince)})")
        if (prefs.siteBuild.isNotEmpty()) {
            msg.append("\nSiteversie: ${prefs.siteBuild.take(10)}")
            if (prefs.siteBuildChangedAt > 0) msg.append(" (gewijzigd op ${shortTime(prefs.siteBuildChangedAt)})")
        }
        val oldWebView = major in 1 until DeviceCaps.MIN_PREMIUM_WEBVIEW
        if (oldWebView) msg.append("\n\nPremium vereist Android System WebView ${DeviceCaps.MIN_PREMIUM_WEBVIEW} of nieuwer. ")
            .append("Werk deze bij via de Play Store; tot die tijd toont de kiosk automatisch Modern.")
        val b = AlertDialog.Builder(this).setTitle("Info").setMessage(msg).setNegativeButton("Sluiten", null)
        if (oldWebView) b.setPositiveButton("WebView bijwerken") { _, _ -> openWebViewInStore() }
        else if (prefs.premiumAutoLite) b.setNeutralButton("Premium licht resetten") { _, _ ->
            prefs.premiumAutoLite = false
            log.add("Meting trage weergave gewist")
            recreateWebView()
            loadHome("Premium licht gereset")
        }
        val siteBlock = prefs.siteAdjustments
        if (siteBlock) msg.append("\n\nInstellingen pagina (alleen lezen)\nLaden…")
        val dialog = b.setMessage(msg).show()
        if (siteBlock) loadSiteSettingsSummary { text ->
            if (!dialog.isShowing) return@loadSiteSettingsSummary
            val base = msg.substring(0, msg.lastIndexOf("Laden…"))
            dialog.setMessage(base + text)
        }
    }

    /**
     * Read-only summary of the settings the check-in site keeps itself (time window, WID, QR,
     * message). Uses the site's own login from localStorage for one GET; never writes anything.
     * Falls back to what the site cached locally for this tablet.
     */
    private fun loadSiteSettingsSummary(done: (String) -> Unit) {
        val wv = webView
        val origin = KioskPrefs.originOf(prefs.url)
        if (wv == null || origin == null || KioskPrefs.originOf(wv.url ?: "") != origin) {
            return done("Niet beschikbaar: de pagina is nu niet geopend.")
        }
        val js = "(function(){function g(k){try{var v=JSON.parse(localStorage.getItem(k)||'null');" +
            "if(typeof v==='string'&&/^[\\[{]/.test(v))v=JSON.parse(v);return v}catch(e){return null}}" +
            "return JSON.stringify({b:g('BearerToken'),w:g('WrappedToken'),loc:g('Location'),msg:g('Message'),qr:g('UseQrCode')})})()"
        wv.evaluateJavascript(js) { r ->
            val local = try { JSONObject(JSONArray("[$r]").getString(0)) } catch (_: Exception) { JSONObject() }
            Thread {
                val text = try {
                    describeSiteSettings(fetchSiteSettings(origin, local), local)
                } catch (e: Exception) {
                    val qr = local.opt("qr")
                    val parts = mutableListOf("Kon de instellingen niet ophalen (${e.message ?: "fout"}). Op deze tablet bewaard:")
                    if (qr is Boolean) parts += "Aanmelden met QR-code: ${onOff(qr)}"
                    local.optString("msg").takeIf { it.isNotBlank() && it != "null" }?.let { parts += "Welkomstbericht: $it" }
                    parts.joinToString("\n")
                }
                handler.post { done(text) }
            }.start()
        }
    }

    private fun fetchSiteSettings(origin: String, local: JSONObject): JSONObject {
        val bearer = local.optString("b").takeIf { it.isNotBlank() && it != "null" } ?: throw IllegalStateException("niet ingelogd")
        val wrapped = local.optString("w").takeIf { it.isNotBlank() && it != "null" } ?: throw IllegalStateException("geen licentie gekozen")
        val api = JSONObject(httpGet("$origin/appsettings.json", emptyMap())).optString("Api")
        if (!api.startsWith("https://")) throw IllegalStateException("onbekend adres")
        val url = api.trimEnd('/') + "/settings/all"
        return JSONObject(httpGet(url, mapOf("Authorization" to "Bearer $bearer", "wrappedtoken" to wrapped)))
    }

    private fun httpGet(url: String, headers: Map<String, String>): String {
        val c = java.net.URL(url).openConnection() as java.net.HttpURLConnection
        try {
            c.requestMethod = "GET"
            c.connectTimeout = 10_000
            c.readTimeout = 15_000
            c.setRequestProperty("Accept", "application/json")
            headers.forEach { (k, v) -> c.setRequestProperty(k, v) }
            val code = c.responseCode
            if (code !in 200..299) throw IllegalStateException("HTTP $code")
            return c.inputStream.bufferedReader().use { it.readText() }
        } finally {
            c.disconnect()
        }
    }

    private fun onOff(b: Boolean) = if (b) "aan" else "uit"

    private fun describeSiteSettings(s: JSONObject, local: JSONObject): String {
        val out = mutableListOf<String>()
        out += "Tijdvak: ${s.optInt("before")} min vóór tot ${s.optInt("after")} min na de afspraak"
        out += "WID-controle: ${onOff(s.optBoolean("widCheck"))}"
        out += "Aanmelden met QR-code: ${onOff(s.optBoolean("useQrCode", s.optBoolean("useQRCode")))}"
        out += "Patiëntgegevens in beeld: ${s.optInt("secondsOnScreen")} sec"
        val shows = listOf("showAppointmentTime" to "tijdstip", "showDoctorName" to "behandelaar",
            "showRoomName" to "kamer", "showContactInfo" to "contactgegevens").filter { s.optBoolean(it.first) }.map { it.second }
        out += "Bericht toont: " + (shows.joinToString(", ").ifEmpty { "alleen de bevestiging" })
        val loc = local.optJSONObject("loc")
        val locId = loc?.opt("Id")?.toString()
        val messages = s.optJSONArray("messages")
        var msg: JSONObject? = null
        for (i in 0 until (messages?.length() ?: 0)) {
            val m = messages!!.optJSONObject(i) ?: continue
            if (m.opt("locationId")?.toString() == locId) { msg = m; break }
        }
        val name = msg?.optString("locationName")?.takeIf { it.isNotBlank() } ?: loc?.optString("Naam") ?: "deze locatie"
        val text = msg?.optString("message")?.takeIf { it.isNotBlank() && it != "null" }
        out += "Welkomstbericht ($name): " + (text ?: "geen")
        out += "\nWijzigen: Beheermenu › Site-instellingen openen (geldt voor alle tablets van de praktijk)."
        return out.joinToString("\n")
    }

    private fun openWebViewInStore() {
        val pkg = (if (Build.VERSION.SDK_INT >= 26) try { WebView.getCurrentWebViewPackage()?.packageName } catch (_: Throwable) { null } else null)
            ?: "com.google.android.webview"
        val market = Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$pkg"))
        val target = if (market.resolveActivity(packageManager) != null) market
            else Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=$pkg"))
        log.add("WebView bijwerken: Play Store geopend ($pkg)")
        leaveKiosk(target, releaseHome = true)
    }

    private fun menuRow(item: MenuItem, onClick: () -> Unit): View {
        val outValue = TypedValue()
        theme.resolveAttribute(android.R.attr.selectableItemBackground, outValue, true)
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            minimumHeight = dp(56)
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(16), dp(10), dp(16), dp(10))
            setBackgroundResource(outValue.resourceId)
            isClickable = true
            setOnClickListener { onClick() }
            addView(TextView(this@MainActivity).apply {
                text = item.label
                textSize = 17f
                setTextColor(if (item.danger) Ui.DANGER else Ui.TEXT)
            })
            item.detail?.let {
                addView(TextView(this@MainActivity).apply {
                    text = it
                    textSize = 13f
                    setTextColor(if (it.startsWith("Update beschikbaar")) Ui.BRAND else Ui.MUTED)
                })
            }
        }
    }
    // ------------------------------------------------------------------ updates

    /** Versions 1.1.1–1.1.2 could store a login; that feature is gone, so delete any leftovers. */
    private fun removeLegacyLoginData() {
        try {
            if (java.io.File(applicationInfo.dataDir, "shared_prefs/login.xml").exists()) {
                deleteSharedPreferences("login")
                java.security.KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
                    .deleteEntry("aanmeldkiosk_login")
                log.add("Oude opgeslagen inloggegevens verwijderd")
            }
        } catch (_: Exception) {
        }
    }

    private fun clearStaleUpdateFlag() {
        val code = prefs.updateAvailableCode
        val stale = if (code > 0) code <= BuildConfig.VERSION_CODE
        else Updater.compareVersions(prefs.updateAvailable, BuildConfig.VERSION_NAME) <= 0
        if (prefs.updateAvailable.isNotEmpty() && stale) {
            prefs.updateAvailable = ""
            prefs.updateAvailableCode = 0
        }
    }

    /**
     * "Controleren op updates" (setting key autoUpdate, default on): background update check at a quiet moment
     * (nobody touched the screen for [KioskPrefs.updateIdleMin] minutes), once after start.
     * Preferably in the night window ([NIGHT_FROM_HOUR]..[NIGHT_TO_HOUR]) when the tablet is on;
     * a tablet that was off at night is checked during the day instead, every 6 hours at most
     * (a few times a day). It only checks, it never installs: a found update shows a small notice at the
     * top of the screen; staff tap it, enter the PIN and get the update offer. "Bijwerken naar …" in
     * the admin menu does the same.
     */
    private fun maybeAutoUpdate() {
        val url = prefs.updateUrl
        if (!prefs.autoUpdate || url.isEmpty() || updateBusy || recoveryPending) return
        val now = System.currentTimeMillis()
        if (now < adminUnlockedUntil) return
        if (now - lastTouchAt < prefs.updateIdleMin * 60_000L) return
        val hour = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY)
        val inNight = hour in NIGHT_FROM_HOUR until NIGHT_TO_HOUR
        if (updateCheckedThisRun) {
            if (inNight) {
                // One check per night is enough.
                if (now - prefs.updateLastNightCheck < NIGHT_CHECK_GAP_MS) return
            } else {
                // Daytime: only when the last night check was missed (tablet off), a few times a day.
                if (now - prefs.updateLastNightCheck < DAY_SKIP_AFTER_NIGHT_MS) return
                if (now - prefs.updateLastCheck < UPDATE_INTERVAL_MS) return
            }
        }
        updateCheckedThisRun = true
        prefs.updateLastCheck = now
        if (inNight) prefs.updateLastNightCheck = now
        updateBusy = true
        Thread {
            val result = Updater.check(url)
            handler.post {
                updateBusy = false
                when (result) {
                    is Updater.Check.Update -> {
                        if (prefs.updateAvailableCode != result.info.versionCode ||
                            prefs.updateAvailable != result.info.versionName
                        ) {
                            log.add("Update ${result.info.versionName} beschikbaar (bijwerken via beheermenu)")
                        }
                        prefs.updateAvailable = result.info.versionName
                        prefs.updateAvailableCode = result.info.versionCode
                        // Never installs by itself: updating is up to the practice, after the admin PIN.
                        // (Automatic updating can come back with the Play Store build.)
                        refreshUpdateBadge()
                    }
                    is Updater.Check.Failed -> log.add("Updatecontrole mislukt: ${result.reason}")
                    else -> Unit
                }
            }
        }.start()
    }

    /**
     * Admin menu: checks for a newer version and installs it in the app (sideload build), with
     * the browser download as fallback.
     */
    private fun updateNow() {
        val url = prefs.updateUrl
        if (url.isEmpty()) {
            Toast.makeText(this, "Geen update-adres ingesteld (Instellingen)", Toast.LENGTH_LONG).show()
            return
        }
        if (updateBusy) return
        updateBusy = true
        val progress = AlertDialog.Builder(this)
            .setTitle("Updates")
            .setMessage("Zoeken…")
            .setCancelable(false)
            .show()
        Thread {
            val result = Updater.check(url)
            handler.post {
                updateBusy = false
                if (isFinishing || isDestroyed) return@post
                progress.dismiss()
                when (result) {
                    is Updater.Check.UpToDate, is Updater.Check.Disabled -> {
                        prefs.updateAvailable = ""
                        prefs.updateAvailableCode = 0
                        refreshUpdateBadge()
                        message("Geen update", "Versie ${BuildConfig.VERSION_NAME} is de nieuwste.")
                    }
                    is Updater.Check.Failed -> message("Updatecontrole mislukt", result.reason)
                    is Updater.Check.Update -> confirmDownload(result.info)
                }
            }
        }.start()
    }

    private fun confirmDownload(info: Updater.Available) {
        val installer = updateInstaller
        if (installer == null) {
            AlertDialog.Builder(this)
                .setTitle("Update ${info.versionName} beschikbaar")
                .setMessage(
                    "De kioskmodus wordt 10 minuten verlaten en de download opent in de browser. " +
                        "Open daarna het gedownloade bestand, kies Bijwerken en daarna Openen."
                )
                .setPositiveButton("Downloaden") { _, _ -> browserDownload(info) }
                .setNegativeButton("Annuleren", null)
                .show()
            return
        }
        AlertDialog.Builder(this)
            .setTitle("Update ${info.versionName} beschikbaar")
            .setMessage(
                "De app downloadt en controleert de update zelf en installeert hem daarna. " +
                    "Vraagt Android om bevestiging, kies dan Bijwerken. De kiosk start daarna opnieuw."
            )
            .setPositiveButton("Bijwerken") { _, _ -> installer.install(this, updateHost, info) }
            .setNeutralButton("Via browser") { _, _ -> browserDownload(info) }
            .setNegativeButton("Annuleren", null)
            .show()
    }

    /** Fallback: open the APK link in the browser (Android's installer does the rest). */
    private fun browserDownload(info: Updater.Available) {
        log.add("Update ${info.versionName}: download geopend in browser")
        leaveKiosk(Intent(Intent.ACTION_VIEW, Uri.parse(info.apkUrl)))
    }

    private val updateInstaller: UpdateInstaller? by lazy { UpdateInstaller.create() }

    private val updateHost = object : UpdateInstaller.Host {
        override fun log(text: String) = log.add(text)
        override fun suspendKiosk() {
            adminUnlockedUntil = System.currentTimeMillis() + 10 * 60_000L
            KioskPolicy.exitLockTask(this@MainActivity)
        }
        override fun resumeKiosk() {
            adminUnlockedUntil = 0
            applyLockTask()
            hideSystemBars()
        }
        override fun browserFallback(info: Updater.Available) = browserDownload(info)
    }

    private fun message(title: String, text: String) {
        AlertDialog.Builder(this).setTitle(title).setMessage(text).setPositiveButton("OK", null).show()
    }

    // ------------------------------------------------------------------ site reset

    /**
     * Clears only the kiosk site's data (web storage of its origin, its cookies, HTTP cache)
     * and keeps the Microsoft login cookies, so MSAL can sign in again silently. The site's own
     * (non-MSAL) localStorage, e.g. the chosen location, is put back afterwards, unless the
     * previous site reset with restore happened within the escalation window.
     */
    private fun siteReset(source: String) {
        closePopup()
        val origin = KioskPrefs.originOf(prefs.url)
        if (origin == null) { performRecovery(Recovery.FULL_WIPE, source); return }
        val now = System.currentTimeMillis()
        val restore = now - prefs.lastSiteRestoreAt > prefs.escalationWindowMin * 60_000L
        val onSite = KioskPrefs.originOf(webView?.url ?: "") == origin
        val snapshotJs = """
(function(){try{var o={},n=0;for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);
if(k==='BlazorCulture'||/^msal\.|login\.windows\.net|login\.microsoftonline|-(idtoken|accesstoken|refreshtoken)-/i.test(k))continue;
var v=localStorage.getItem(k);n+=k.length+v.length;if(n>262144)return null;o[k]=v;}return JSON.stringify(o);}catch(e){return null;}})()
""".trimIndent()
        val wipe = { snapshot: String? ->
            webView?.clearCache(true)
            destroyWebView()
            WebStorage.getInstance().deleteOrigin(origin)
            expireCookies(origin)
            CookieManager.getInstance().flush()
            createWebView()
            webView?.clearCache(true)
            recoveryPending = false
            if (snapshot != null && restore) {
                prefs.lastSiteRestoreAt = now
                log.add("Sitegegevens gewist, Microsoft-login behouden, siteinstellingen teruggezet ($source)")
                val script = "<!doctype html><script>try{var d=" + snapshot.replace("</", "<\\/") +
                    ";for(var k in d)localStorage.setItem(k,d[k]);}catch(e){}location.replace(" +
                    JSONObject.quote(prefs.url) + ");</script>"
                loadedUrl = prefs.url
                mainFrameFailed = false
                webView?.loadDataWithBaseURL("$origin/", script, "text/html", "utf-8", null)
            } else {
                log.add("Sitegegevens gewist, Microsoft-login behouden ($source)" +
                    if (!restore) " – siteinstellingen niet teruggezet (fout kwam terug)" else "")
                loadHome("sitegegevens gewist ($source)")
            }
        }
        val wv = webView
        if (onSite && restore && wv != null) {
            wv.evaluateJavascript(snapshotJs) { result ->
                val snap = try {
                    if (result == null || result == "null") null else JSONArray("[$result]").getString(0)
                } catch (_: Exception) { null }
                wipe(snap)
            }
        } else {
            wipe(null)
        }
    }

    /** Expires all cookies visible for the site (host-only and for each parent domain). */
    private fun expireCookies(origin: String) {
        val cm = CookieManager.getInstance()
        val host = Uri.parse(origin).host ?: return
        val cookies = cm.getCookie(origin) ?: return
        val labels = host.split('.')
        val domains = (0 until maxOf(labels.size - 1, 1)).map { labels.drop(it).joinToString(".") }
        cookies.split(';').map { it.substringBefore('=').trim() }.filter { it.isNotEmpty() }.forEach { name ->
            val base = "$name=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/"
            cm.setCookie(origin, base)
            cm.setCookie(origin, "$base; Secure")
            domains.forEach { d -> cm.setCookie(origin, "$base; Domain=$d"); cm.setCookie(origin, "$base; Domain=$d; Secure") }
        }
    }

    private fun confirmFullWipe() {
        AlertDialog.Builder(this)
            .setTitle("Volledige reset?")
            .setMessage(
                "Alle websitegegevens worden gewist. Daarna moet opnieuw worden ingelogd " +
                    "op de website en moeten keuzes in de website (zoals locatie) opnieuw " +
                    "worden gemaakt."
            )
            .setPositiveButton("Reset") { _, _ ->
                log.add("Volledige reset via beheermenu")
                prefs.recoveryStep = 0
                recoveryPending = true
                showOverlay("Alle gegevens worden gewist…")
                performRecovery(Recovery.FULL_WIPE, "beheer")
            }
            .setNegativeButton("Annuleren", null)
            .show()
    }

    private fun shortTime(ms: Long): String = SimpleDateFormat("dd-MM HH:mm", Locale.getDefault()).format(Date(ms))

    private fun showLog() {
        val text = TextView(this).apply {
            text = log.read().ifEmpty { "Nog geen gebeurtenissen." }
            setTextIsSelectable(true)
            textSize = 13f
            setPadding(dp(20), dp(12), dp(20), dp(12))
        }
        AlertDialog.Builder(this)
            .setTitle("Herstel-logboek (nieuwste eerst)")
            .setView(ScrollView(this).apply { addView(text) })
            .setPositiveButton("Sluiten", null)
            .setNeutralButton("Wissen") { _, _ -> log.clear() }
            .show()
    }

    /**
     * Leaves kiosk mode for 10 minutes and opens an Android settings screen. As device owner
     * the fixed home screen is released too, so the normal launcher is reachable.
     */
    private fun leaveKiosk(target: Intent, releaseHome: Boolean = false, unlockMs: Long = 10 * 60_000L) {
        adminUnlockedUntil = System.currentTimeMillis() + unlockMs
        KioskPolicy.exitLockTask(this)
        if (DeviceOwner.isDeviceOwner(this)) {
            DeviceOwner.setHome(this, false)
            homeReleased = true
        } else if (releaseHome && prefs.homeByAdmin) {
            // Hand the home screen back for good; the admin can set it again via the menu.
            prefs.homeByAdmin = false
            DeviceOwner.setHomeAlias(this, false)
            log.add("Startscherm teruggezet naar het originele startscherm")
        }
        log.add("Kioskmodus tijdelijk verlaten via beheermenu")
        try {
            startActivity(target)
        } catch (_: Exception) {
            try { startActivity(Intent(Settings.ACTION_SETTINGS)) } catch (_: Exception) {}
        }
    }

    /**
     * One tap out of the kiosk: stop lock task, temporarily hand the home role back and open the
     * normal launcher. Starting the app again via its icon restores everything (see onResume).
     */
    private fun leaveToAndroidHome() {
        prefs.kioskLeft = true
        adminUnlockedUntil = Long.MAX_VALUE
        handler.removeCallbacks(faultTick)
        KioskPolicy.exitLockTask(this)
        DeviceOwner.setHome(this, false)
        homeReleased = true
        log.add("Kiosk verlaten via beheermenu")
        try {
            startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (_: Exception) {
            try { startActivity(homeSettingsIntent()) } catch (_: Exception) {}
        }
    }

    private fun homeSettingsIntent(): Intent = HomeScreen.settingsIntent(this)

    /** Admin (behind PIN): enable the HOME alias and let the admin pick Aanmeldkiosk as home. */
    private fun becomeHome() {
        log.add("${getString(R.string.app_name)} aangeboden als startscherm (beheer)")
        adminUnlockedUntil = System.currentTimeMillis() + 10 * 60_000L
        KioskPolicy.exitLockTask(this)
        HomeScreen.offer(this)
    }

    /** Admin (behind PIN): disable the HOME alias (Android drops the preference) and leave. */
    private fun restoreOriginalHome() {
        prefs.homeByAdmin = false
        DeviceOwner.setHomeAlias(this, false)
        log.add("Startscherm teruggezet naar het originele startscherm")
        adminUnlockedUntil = System.currentTimeMillis() + 10 * 60_000L
        KioskPolicy.exitLockTask(this)
        try {
            startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (_: Exception) {
            try { startActivity(homeSettingsIntent()) } catch (_: Exception) {}
        }
    }

    private fun openSetup(authorized: Boolean) {
        if (authorized) SetupActivity.adminGrantUntil = System.currentTimeMillis() + 60_000L
        startActivity(Intent(this, SetupActivity::class.java))
    }

    /**
     * Opens the generator in the browser with the kiosk released for [GENERATOR_MS]. In that window
     * its "Instellen op deze tablet" link is accepted (SetupActivity shows the changes first).
     */
    private fun openGenerator() {
        generatorUntil = System.currentTimeMillis() + GENERATOR_MS
        leaveKiosk(Intent(Intent.ACTION_VIEW, Uri.parse(GENERATOR_URL)), unlockMs = GENERATOR_MS)
        Toast.makeText(this, "Generator: tik op 'Instellen op deze tablet' om de instellingen over te nemen", Toast.LENGTH_LONG).show()
    }

    private fun confirmRemoveDeviceOwner() {
        AlertDialog.Builder(this)
            .setTitle("Device owner verwijderen?")
            .setMessage("De tablet is daarna geen vergrendelde kiosk meer en de app kan worden verwijderd.")
            .setPositiveButton("Verwijderen") { _, _ ->
                KioskPolicy.exitLockTask(this)
                DeviceOwner.remove(this)
                prefs.lockTask = false
                log.add("Device owner verwijderd")
            }
            .setNegativeButton("Annuleren", null)
            .show()
    }

    companion object {
        /** Until when a setup link from the generator is accepted (set by "Generator openen", behind the PIN). */
        @Volatile var generatorUntil = 0L
        /** Set by SetupActivity after taking over the generator's settings: lock again on return. */
        @Volatile var endAdminSession = false
        const val GENERATOR_URL = "https://jobvandonselaar.github.io/aanmeldkiosk/qr/"
        private const val GENERATOR_MS = 15 * 60_000L
        private const val TAG = "Aanmeldkiosk"
        private const val MATCH = ViewGroup.LayoutParams.MATCH_PARENT
        private const val LOAD_TIMEOUT_MS = 60_000L
        private const val TICK_MS = 30_000L
        private const val AUTH_CALLBACK_PATH = "/authentication/login-callback"
        // Well above the ~33 s the site itself may need when its server is slow.
        private const val AUTH_STUCK_MS = 60_000L
        private const val AUTH_REPEAT_MS = 10 * 60_000L
        private const val FAULT_RETRY_MS = 5 * 60_000L
        private const val CORNER_HOLD_MS = 3_000L
        private const val PREVIEW_ORIGINAL_MS = 10 * 60_000L
        private const val AUTO_ORIGINAL_IDLE_MS = 30_000L
        private const val SITE_ADMIN_IDLE_MS = 5 * 60_000L
        private const val MAX_LOAD_RETRIES = 6
        private const val UPDATE_INTERVAL_MS = 6 * 3_600_000L
        private const val NIGHT_FROM_HOUR = 1
        private const val NIGHT_TO_HOUR = 5
        private const val NIGHT_CHECK_GAP_MS = 12 * 3_600_000L
        private const val DAY_SKIP_AFTER_NIGHT_MS = 24 * 3_600_000L

        /**
         * Common framework error overlays. Blazor WebAssembly/Server error bar and the Blazor
         * Server reconnect dialog once it has given up. Extra selectors come from the settings.
         */
        private val BUILTIN_ERROR_SELECTORS = listOf(
            "#blazor-error-ui",
            "#components-reconnect-modal.components-reconnect-failed",
            "#components-reconnect-modal.components-reconnect-rejected",
        )

        /**
         * Runs before the site boots. After a patient taps the English flag the site stores
         * localStorage.BlazorCulture = "en-UK", and every later page load then crashes during
         * startup ("body stream already read" -> #blazor-error-ui) until the key is gone. Removing
         * only that key keeps the login and location choice; the site then starts in Dutch.
         * Switching language on the page itself happens without a reload, so the flag keeps working.
         */
        fun cultureGuardJs(siteUrl: String): String {
            val origin = org.json.JSONObject.quote(KioskPrefs.originOf(siteUrl) ?: "")
            return "(function(){try{if(location.origin!==$origin)return;" +
                "var c=localStorage.getItem('BlazorCulture');" +
                "if(c&&!/^nl/i.test(c))localStorage.removeItem('BlazorCulture');}catch(e){}})();"
        }

        /** Builds the page monitor; selectors are passed as a JSON array, so no JS injection is possible. */
        fun buildMonitorJs(extraSelector: String): String {
            val selectors = org.json.JSONArray()
            BUILTIN_ERROR_SELECTORS.forEach { selectors.put(it) }
            extraSelector.split('\n').map { it.trim() }.filter { it.isNotEmpty() }.forEach { selectors.put(it) }
            return MONITOR_TEMPLATE.replace("__SELECTORS__", selectors.toString())
        }

        /** Reports (once per appearance) when one of the selectors matches a visible element. */
        private val MONITOR_TEMPLATE = """
            (function () {
              if (window.__aanmeldkioskMonitor) return;
              window.__aanmeldkioskMonitor = true;
              var selectors = __SELECTORS__;
              var reported = false;
              function visible(el) {
                for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
                  var s = window.getComputedStyle(n);
                  if (s.display === 'none' || s.visibility === 'hidden') return false;
                }
                return true;
              }
              function findShown() {
                for (var i = 0; i < selectors.length; i++) {
                  var list;
                  try { list = document.querySelectorAll(selectors[i]); } catch (e) { continue; }
                  for (var j = 0; j < list.length; j++) if (visible(list[j])) return list[j];
                }
                return null;
              }
              function check() {
                var el = findShown();
                if (el && !reported) {
                  reported = true;
                  try { KioskBridge.onPageError((el.innerText || el.textContent || '').substring(0, 200)); } catch (e) {}
                } else if (!el) {
                  reported = false;
                }
              }
              function start() {
                check();
                try {
                  new MutationObserver(check).observe(document.documentElement, {
                    subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'class', 'hidden']
                  });
                } catch (e) {}
                setInterval(check, 5000);
              }
              if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
              else start();
            })();
        """.trimIndent()
    }
}
