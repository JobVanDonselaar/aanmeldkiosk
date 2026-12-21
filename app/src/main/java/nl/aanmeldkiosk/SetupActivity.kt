package nl.aanmeldkiosk

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.text.InputType
import android.util.TypedValue
import android.view.View
import android.view.ViewGroup
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import com.journeyapps.barcodescanner.ScanContract

/**
 * Changes the start URL (admin menu, behind the PIN) and receives setup links
 * (aanmeldkiosk://setup?url=… or ?c=AK1…). A settings link from the generator is taken over while
 * "Generator openen" is active, or as long as no PIN is set; the changes are shown first.
 */
class SetupActivity : AppCompatActivity() {
    override fun onPostCreate(savedInstanceState: android.os.Bundle?) {
        super.onPostCreate(savedInstanceState)
        Ui.fitSystemBars(this)
    }

    private lateinit var prefs: KioskPrefs
    private lateinit var urlField: EditText
    private lateinit var pinField: EditText
    private lateinit var pinRepeatField: EditText
    private var authorized = false
    /** Update URL from a setup link/QR; saved together with the start URL (after PIN). */
    private var pendingUpdateUrl: String? = null

    private val scanner = registerForActivityResult(ScanContract()) { result ->
        val text = result.contents ?: return@registerForActivityResult
        if (KioskConfig.looksLikeConfig(text)) {
            ConfigQr.confirmImport(this, prefs, text) { r ->
                if (r.ok) { toast("Instellingen geïmporteerd"); openKiosk() }
            }
            return@registerForActivityResult
        }
        val url = urlFromSetupText(text)
        if (url != null) {
            updateFromSetupText(text)?.let { pendingUpdateUrl = it }
            urlField.setText(url)
            toast("Adres overgenomen uit QR-code")
        } else {
            toast("Geen geldige instel-QR-code (alleen https-adressen)")
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = KioskPrefs(this)
        ManagedConfig.apply(this, prefs)
        KioskPrefs.applyOrientation(this, prefs.orientation)
        // Authorization only via in-process grant (admin menu after PIN); intent extras are not trusted.
        authorized = System.currentTimeMillis() < adminGrantUntil || !prefs.hasPin
        adminGrantUntil = 0

        val linkConfig = intent?.data?.toString()?.takeIf { KioskConfig.looksLikeConfig(it) }
        val linkUrl = intent?.data?.let { urlFromSetupText(it.toString()) }
        if (intent?.data != null && linkUrl == null && linkConfig == null) toast("Ongeldige instel-link")
        pendingUpdateUrl = intent?.data?.let { updateFromSetupText(it.toString()) }

        if (linkConfig != null) {
            if (System.currentTimeMillis() < MainActivity.generatorUntil || !prefs.hasPin) {
                ConfigQr.confirmImport(this, prefs, linkConfig, source = "generator", onCancel = { openKiosk() }) { r ->
                    if (r.ok) {
                        MainActivity.endAdminSession = true
                        toast(if (r.changes.isEmpty()) "Geen wijzigingen" else "Instellingen overgenomen")
                    }
                    openKiosk()
                }
            } else {
                // Outside "Generator openen" new settings only come in behind the PIN, via the admin menu.
                toast("Open de generator via het beheermenu (Generator openen), of scan de instel-QR-code")
                openKiosk()
            }
            return
        }

        if (!authorized && linkUrl == null) {
            openKiosk()
            return
        }

        buildForm(linkUrl ?: if (prefs.usesDefaultUrl) "" else prefs.url)
        if (!authorized) askPin()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                openKiosk()
            }
        })
    }

    private fun buildForm(initialUrl: String) {
        val wide = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        val page = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(24), dp(28), dp(24), dp(32))
        }
        page.addView(Ui.title(this, "Startadres wijzigen"))
        page.addView(Ui.body(this, "Vul een eigen startadres in of scan een instel-QR-code. Leeg = de aanmeldsite.", 16f)
            .apply { setPadding(0, dp(6), 0, 0) })

        val urlCard = Ui.card(this)
        page.addView(urlCard, Ui.cardParams(this))
        urlCard.addView(Ui.section(this, "Startadres (https://…)"))
        urlField = Ui.input(this, InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI, initialUrl, "leeg = de aanmeldsite")
        urlCard.addView(urlField, wide)
        urlCard.addView(Ui.gap(this, 10))
        urlCard.addView(Ui.button(this, "Instel-QR-code scannen", primary = false) {
            scanner.launch(ConfigQr.scanOptions())
        }, wide)

        val pinCard = Ui.card(this)
        val keepHint = if (prefs.hasPin) " (leeg = huidige PIN houden)" else ""
        pinCard.addView(Ui.section(this, "Beheer-PIN, 4 tot 12 cijfers$keepHint"))
        pinField = Ui.pinInput(this).also { pinCard.addView(it, wide) }
        pinCard.addView(Ui.gap(this, 10))
        pinCard.addView(Ui.body(this, "Herhaal PIN", 14f))
        pinRepeatField = Ui.pinInput(this).also { pinCard.addView(it, wide) }
        page.addView(pinCard, Ui.cardParams(this))

        page.addView(Ui.button(this, "Opslaan en kiosk starten") { save() },
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                .apply { topMargin = dp(24) })

        setContentView(ScrollView(this).apply {
            setBackgroundColor(Ui.BG)
            isFillViewport = true
            addView(LinearLayout(this@SetupActivity).apply {
                gravity = android.view.Gravity.CENTER_HORIZONTAL
                addView(page, LinearLayout.LayoutParams(minOf(resources.displayMetrics.widthPixels, dp(640)),
                    ViewGroup.LayoutParams.WRAP_CONTENT))
            })
        })
    }
    private fun save() {
        if (!authorized) { askPin(); return }
        val typed = urlField.text.toString().trim()
        val url = if (typed.isEmpty()) KioskPrefs.DEFAULT_URL else KioskPrefs.normalizeUrl(typed)
        if (!KioskPrefs.isValidUrl(url)) {
            toast("Vul een geldig adres in dat met https:// begint"); return
        }
        val pin = pinField.text.toString().trim()
        val repeat = pinRepeatField.text.toString().trim()
        val keepPin = pin.isEmpty() && repeat.isEmpty() && prefs.hasPin
        if (!keepPin) {
            if (!KioskPrefs.isValidPin(pin)) { toast("PIN moet 4 tot 12 cijfers zijn"); return }
            if (pin != repeat) { toast("De PIN-codes zijn niet gelijk"); return }
            prefs.pin = pin
        }
        prefs.url = url
        pendingUpdateUrl?.let { prefs.updateUrl = it }
        prefs.recoveryStep = 0
        RecoveryLog(this).add(if (prefs.usesDefaultUrl) "Startadres: aanmeldsite" else "Startadres gewijzigd (${Uri.parse(url).host})")
        openKiosk()
    }

    private fun askPin() {
        Ui.askPin(
            this, "Beheer-PIN vereist",
            "Deze kiosk is al ingesteld. Voer de beheer-PIN in om het adres te wijzigen.",
            onSuccess = { authorized = true },
            onCancel = { openKiosk() },
        )
    }
    private fun openKiosk() {
        startActivity(
            Intent(this, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        )
        finish()
    }

    private fun dp(v: Int) =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    private fun toast(msg: String) = Toast.makeText(this, msg, Toast.LENGTH_LONG).show()

    companion object {
        @Volatile
        var adminGrantUntil = 0L

        /** Accepts "<scheme>://setup?url=..." or a plain https URL. */
        fun urlFromSetupText(text: String): String? {
            val t = text.trim()
            val uri = Uri.parse(t)
            val candidate = if (KioskConfig.isSetupLink(uri)) {
                uri.getQueryParameter("url")?.trim()
            } else {
                t
            }
            return candidate?.takeIf { KioskPrefs.isValidUrl(it) }
        }

        /** Optional "&update=" in a setup link: https URL, or "off"/empty to disable updates. */
        fun updateFromSetupText(text: String): String? {
            val uri = Uri.parse(text.trim())
            if (!KioskConfig.isSetupLink(uri)) return null
            val v = uri.getQueryParameter("update")?.trim() ?: return null
            val value = if (v.equals("off", true) || v.equals("uit", true)) "" else v
            return value.takeIf { KioskPrefs.isValidUpdateUrl(it) }
        }
    }
}
