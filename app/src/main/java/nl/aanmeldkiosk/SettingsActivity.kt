package nl.aanmeldkiosk

import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.ArrayAdapter
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.widget.SwitchCompat

/** Admin-only settings, reachable via the PIN-protected admin menu. */
class SettingsActivity : AppCompatActivity() {
    override fun onPostCreate(savedInstanceState: android.os.Bundle?) {
        super.onPostCreate(savedInstanceState)
        Ui.fitSystemBars(this)
    }

    private lateinit var prefs: KioskPrefs
    private lateinit var page: LinearLayout
    private lateinit var card: LinearLayout

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = KioskPrefs(this)
        KioskPrefs.applyOrientation(this, prefs.orientation)
        page = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(8), dp(20), dp(32))
        }
        host = page

        // ---- 1. What the kiosk changes on the check-in page
        siteViews += Ui.body(this, "Wat de kiosk aanpast aan de pagina", 20f, Ui.TEXT).apply {
            setTypeface(null, android.graphics.Typeface.BOLD)
            setPadding(0, dp(8), 0, 0)
        }.also { page.addView(it) }
        card("Vormgeving", siteOnly = true)
        label("Nu: " + when {
            !prefs.enhancedLook -> "de site zoals hij is (Origineel)"
            else -> DeviceCaps.styleLabel(DeviceCaps.look(this, prefs))
        })
        hint(LOOK_EXPLANATION)
        val fitToScreen = switch("Scherm passend maken (niet scrollen)", prefs.fitToScreen,
            "Past een scherm van de website niet in de hoogte (bijvoorbeeld op een 720p-tablet), dan wordt het iets verkleind zodat de patiënt niet hoeft te scrollen. Werkt bij elke stijl. Doet niets als alles al past.")

        card("Noodknop", siteOnly = true)
        val originalSite = switch("Originele site tonen (alle aanpassingen uit)", prefs.originalSite, ORIGINAL_EXPLANATION)

        // ---- 2. The tablet itself
        card("Tablet")
        val pin = text(if (prefs.pin.isEmpty() && prefs.pinHash.isNotEmpty()) "Beheer-PIN (ingesteld via QR-code; leeg laten = behouden)" else "Beheer-PIN (4 tot 12 cijfers)", prefs.pin,
            InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD)
        val lockTask = switch("Kioskmodus (scherm vastzetten)", prefs.lockTask)
        val camera = switch("Camera automatisch toestaan (voor de QR-code)", prefs.autoGrantCamera)
        label("Schermstand")
        val screenOrient = choice(KioskPrefs.ORIENTATION_LABELS, KioskPrefs.ORIENTATIONS.indexOf(prefs.orientation))
        screenOrient.onItemSelectedListener = object : android.widget.AdapterView.OnItemSelectedListener {
            override fun onItemSelected(p: android.widget.AdapterView<*>?, v: View?, pos: Int, id: Long) {
                KioskPrefs.applyOrientation(this@SettingsActivity, KioskPrefs.ORIENTATIONS[pos.coerceIn(0, KioskPrefs.ORIENTATIONS.size - 1)])
            }
            override fun onNothingSelected(p: android.widget.AdapterView<*>?) {}
        }

        // ---- 3. Technical settings, collapsed by default
        val tech = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; visibility = View.GONE }
        openTech = expander("Technische instellingen",
            "Website-adres, Microsoft-account, soort website, extra robuuste werking, automatisch herstel, onderhoud, updates en online instellingen. Meestal hoeft hier niets te veranderen.", tech)
        page.addView(tech, wide())
        host = tech

        card("Website")
        val url = text("Adres van de pagina (leeg = de aanmeldsite)", if (prefs.usesDefaultUrl) "" else prefs.url,
            InputType.TYPE_TEXT_VARIATION_URI, hintText = "https://")
        val loginUser = text("Microsoft-account", prefs.loginUser,
            InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS, hintText = "naam@organisatie.nl")
        hint("De tablet vult deze gebruikersnaam in bij de Microsoft-aanmelding. Wachtwoord en Authenticator blijven handwerk.")
        if (prefs.siteAdjustments) {
            label("Siteprofiel: actief")
            hint("De aanpassingen voor deze website (stijl, teksten, taalkeuze, geboortedatum, geslachtsvraag) zijn ingesteld via een instel-QR-code. Uitzetten maakt er een gewone kioskbrowser van; alleen de algemene onderdelen blijven.")
            card.addView(Ui.button(this, "Uitzetten", primary = false) {
                prefs.siteProfile = KioskPrefs.PROFILE_NONE
                toast("Siteprofiel uitgezet")
                recreate()
            }, wide().apply { topMargin = dp(6) })
        }
        val cgFrom = card.childCount
        val cultureGuard = switch("Extra robuuste werking", prefs.cultureGuard, CULTURE_EXPLANATION)
        markSite(cgFrom)

        card("Automatisch herstel bij foutmelding")
        val reloads = number("Stap 1: aantal keer gewoon herladen", prefs.reloadAttempts)
        val softs = number("Stap 2: aantal keer tijdelijke bestanden wissen (blijft ingelogd)", prefs.softCleanAttempts)
        val fullWipe = switch("Stap 3: daarna alle sitegegevens wissen (opnieuw inloggen nodig)", prefs.autoFullWipe,
            "Stap 1 en 2 houden de Microsoft-login en de locatiekeuze vast. Stap 3 is het laatste redmiddel.")
        val window = number("Volgende stap als de fout terugkomt binnen (minuten)", prefs.escalationWindowMin)
        val selector = text("Extra herkenning van een foutmelding (CSS-selector, optioneel)", prefs.errorSelector, InputType.TYPE_CLASS_TEXT, hintText = "#app-error")

        card("Onderhoud")
        val nightly = switch("Elke nacht tijdelijke bestanden wissen en herladen", prefs.nightlyEnabled)
        val nightlyTime = text("Tijdstip (UU:MM)", prefs.nightlyTime, InputType.TYPE_CLASS_DATETIME or InputType.TYPE_DATETIME_VARIATION_TIME)
        val idle = number("Terug naar startpagina na zoveel minuten zonder aanraking (0 = uit). Alleen nodig om een probleem op te lossen, bijvoorbeeld als de pagina blijft hangen.", prefs.idleRefreshMin)
        val wake = number("Herladen na zoveel minuten op de achtergrond (0 = uit)", prefs.wakeReloadMin)

        card("Updates")
        val autoUpdate = switch("Controleren op updates", prefs.autoUpdate,
            "Zoekt 's nachts of op een rustig moment naar een nieuwe versie en toont dan een klein icoon bovenin het scherm. Er wordt nooit vanzelf bijgewerkt: dat doet de praktijk in het beheermenu, na de beheer-PIN.")
        val updateUrl = text("Update-adres (leeg = geen updates)", prefs.updateUrl, InputType.TYPE_TEXT_VARIATION_URI)
        val updateIdle = number("Pas zoeken na zoveel minuten zonder aanraking", prefs.updateIdleMin)

        card("Online instellingen (centraal beheer)")
        val configUrl = text("Adres van instellingenbestand (leeg = uit)", prefs.configUrl, InputType.TYPE_TEXT_VARIATION_URI, hintText = "https://")
        val configRefresh = number("Ophalen elke zoveel minuten (minimaal 15)", prefs.configRefreshMin)
        hint(CONFIG_URL_EXPLANATION)
        host = page

        val site = prefs.siteAdjustments
        siteViews.forEach { it.visibility = if (site) View.VISIBLE else View.GONE }

        page.addView(Ui.button(this, "Opslaan") {
            val time = nightlyTime.text.toString().trim()
            if (!Regex("^([01]?\\d|2[0-3]):[0-5]\\d$").matches(time)) {
                openTech(); toast("Tijdstip moet UU:MM zijn"); return@button
            }
            val newUrl = url.text.toString().trim().let { if (it.isEmpty()) KioskPrefs.DEFAULT_URL else KioskPrefs.normalizeUrl(it) }
            if (!KioskPrefs.isValidUrl(newUrl)) {
                openTech(); toast("Vul een geldig adres in dat met https:// begint"); return@button
            }
            val newUpdateUrl = updateUrl.text.toString().trim()
            if (!KioskPrefs.isValidUpdateUrl(newUpdateUrl)) {
                openTech(); toast("Update-adres moet leeg zijn of met https:// beginnen"); return@button
            }
            val newPin = pin.text.toString().trim()
            val keepHash = newPin.isEmpty() && KioskConfig.isValidPinHash(prefs.pinHash)
            if (!keepHash && !KioskPrefs.isValidPin(newPin)) {
                toast("PIN moet 4 tot 12 cijfers zijn"); return@button
            }
            val newConfigUrl = configUrl.text.toString().trim()
            val newLoginUser = loginUser.text.toString().trim()
            if (!KioskPrefs.isValidLoginUser(newLoginUser)) {
                openTech(); toast("Microsoft-account mag geen spaties bevatten"); return@button
            }
            if (newConfigUrl.isNotEmpty() && !KioskPrefs.isValidUrl(newConfigUrl)) {
                openTech(); toast("Adres van instellingenbestand moet leeg zijn of met https:// beginnen"); return@button
            }
            prefs.fitToScreen = fitToScreen.isChecked
            prefs.url = newUrl
            prefs.loginUser = newLoginUser
            if (!keepHash && newPin != prefs.pin) prefs.pin = newPin
            if (newConfigUrl != prefs.configUrl) { prefs.configUrl = newConfigUrl; prefs.configLastHash = ""; prefs.configLastFetch = 0L }
            prefs.configRefreshMin = configRefresh.intValue(60).coerceAtLeast(15)
            prefs.lockTask = lockTask.isChecked
            prefs.autoGrantCamera = camera.isChecked
            prefs.orientation = KioskPrefs.ORIENTATIONS[screenOrient.selectedItemPosition.coerceIn(0, KioskPrefs.ORIENTATIONS.size - 1)]
            prefs.originalSite = originalSite.isChecked
            prefs.cultureGuard = cultureGuard.isChecked
            prefs.reloadAttempts = reloads.intValue(1)
            prefs.softCleanAttempts = softs.intValue(2)
            prefs.autoFullWipe = fullWipe.isChecked
            prefs.escalationWindowMin = window.intValue(10).coerceAtLeast(1)
            prefs.nightlyEnabled = nightly.isChecked
            prefs.nightlyTime = time
            prefs.wakeReloadMin = wake.intValue(30)
            prefs.idleRefreshMin = idle.intValue(0)
            prefs.errorSelector = selector.text.toString().trim()
            prefs.autoUpdate = autoUpdate.isChecked
            prefs.updateUrl = newUpdateUrl
            prefs.updateIdleMin = updateIdle.intValue(15).coerceAtLeast(1)
            prefs.recoveryStep = 0
            RecoveryLog(this@SettingsActivity).add("Instellingen gewijzigd")
            toast("Opgeslagen")
            finish()
        }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
            .apply { topMargin = dp(24) })

        page.addView(Ui.body(this, "Versie ${BuildConfig.VERSION_NAME}" +
            if (DeviceOwner.isDeviceOwner(this@SettingsActivity)) " – device owner actief" else "", 13f).apply {
            gravity = Gravity.CENTER
            setPadding(0, dp(16), 0, 0)
        }, wide())

        setContentView(ScrollView(this).apply {
            setBackgroundColor(Ui.BG)
            addView(LinearLayout(this@SettingsActivity).apply {
                gravity = Gravity.CENTER_HORIZONTAL
                addView(page, LinearLayout.LayoutParams(minOf(resources.displayMetrics.widthPixels, dp(720)),
                    ViewGroup.LayoutParams.WRAP_CONTENT))
            })
        })
    }

    private fun dp(v: Int) = Ui.dp(this, v)
    private fun wide() = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)

    private fun toast(msg: String) = Toast.makeText(this, msg, Toast.LENGTH_SHORT).show()

    /** Cards/views that only matter for the check-in site profile; hidden for profile "geen". */
    private val siteViews = mutableListOf<View>()

    /** Where card() adds new cards: the page, or the collapsible technical block. */
    private lateinit var host: LinearLayout
    private var openTech: () -> Unit = {}

    /** A tappable header that shows/hides [box]; returns a function that opens it. */
    private fun expander(title: String, summary: String, box: View): () -> Unit {
        val head = TextView(this).apply {
            textSize = 17f
            setTypeface(null, android.graphics.Typeface.BOLD)
            setTextColor(Ui.TEXT)
            minHeight = dp(56)
            gravity = Gravity.CENTER_VERTICAL
        }
        val sub = Ui.body(this, summary, 14f, Ui.TEXT)
        val row = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = Ui.rounded(this@SettingsActivity, android.graphics.Color.WHITE, 18, Ui.LINE)
            setPadding(dp(20), dp(6), dp(20), dp(16))
            isClickable = true
            addView(head)
            addView(sub)
        }
        fun render() { head.text = (if (box.visibility == View.VISIBLE) "\u25BE  " else "\u25B8  ") + title }
        render()
        row.setOnClickListener { box.visibility = if (box.visibility == View.VISIBLE) View.GONE else View.VISIBLE; render() }
        page.addView(row, Ui.cardParams(this).apply { topMargin = dp(28) })
        return { if (box.visibility != View.VISIBLE) { box.visibility = View.VISIBLE; render() } }
    }

    /** Drop-down with explicit colours (dark text on white), readable on every device/theme. */
    private fun choice(names: List<String>, selected: Int): Spinner {
        val adapter = object : ArrayAdapter<String>(this, android.R.layout.simple_list_item_1, names) {
            private fun style(v: View, dropDown: Boolean): View {
                (v as TextView).apply {
                    setTextColor(Ui.TEXT)
                    textSize = 16f
                    setBackgroundColor(if (dropDown) android.graphics.Color.WHITE else android.graphics.Color.TRANSPARENT)
                    setPadding(dp(14), dp(12), dp(14), dp(12))
                    minHeight = dp(48)
                    gravity = Gravity.CENTER_VERTICAL
                }
                return v
            }
            override fun getView(position: Int, convertView: View?, parent: ViewGroup): View =
                style(super.getView(position, convertView, parent), false).also { (it as TextView).text = names[position] + "   \u25BE" }
            override fun getDropDownView(position: Int, convertView: View?, parent: ViewGroup): View =
                style(super.getDropDownView(position, convertView, parent), true).also { (it as TextView).text = names[position] }
        }
        return Spinner(this, Spinner.MODE_DROPDOWN).apply {
            this.adapter = adapter
            background = Ui.rounded(this@SettingsActivity, android.graphics.Color.parseColor("#F8FAFC"), 12, Ui.LINE)
            setPopupBackgroundDrawable(Ui.rounded(this@SettingsActivity, android.graphics.Color.WHITE, 12, Ui.LINE))
            setSelection(selected.coerceIn(0, names.size - 1))
        }.also { card.addView(it, wide()) }
    }

    private fun card(title: String, siteOnly: Boolean = false) {
        card = Ui.card(this)
        card.addView(Ui.section(this, title))
        host.addView(card, Ui.cardParams(this))
        if (siteOnly) siteViews += card
    }

    private fun markSite(from: Int) { for (i in from until card.childCount) siteViews += card.getChildAt(i) }

    private fun label(title: String) {
        card.addView(Ui.body(this, title, 15f, Ui.TEXT).apply { setPadding(0, dp(12), 0, dp(6)) })
    }

    private fun hint(t: String) {
        card.addView(Ui.body(this, t, 14f, Ui.HINT).apply { setPadding(0, dp(2), 0, dp(4)) })
    }

    private fun text(
        title: String, value: String, type: Int, multiLine: Boolean = false, hintText: String = "",
    ): EditText {
        label(title)
        return Ui.input(this, type, value, hintText, multiLine).also { card.addView(it, wide()) }
    }

    private fun number(title: String, value: Int) = text(title, value.toString(), InputType.TYPE_CLASS_NUMBER)

    private fun switch(title: String, value: Boolean, description: String? = null): SwitchCompat {
        val sw = SwitchCompat(this).apply {
            text = title
            textSize = 16f
            setTextColor(Ui.TEXT)
            isChecked = value
            minHeight = dp(48)
        }
        card.addView(sw, wide().apply { topMargin = dp(6) })
        if (description != null) hint(description)
        return sw
    }

    private fun EditText.intValue(default: Int) = text.toString().trim().toIntOrNull()?.coerceAtLeast(0) ?: default

    @Suppress("unused")
    private fun View.gone() { visibility = View.GONE }

    companion object {
        const val CONFIG_URL_EXPLANATION =
            "Optioneel. De kiosk haalt dit bestand (JSON of de AK1-tekst uit de QR-generator) periodiek op en past " +
                "wijzigingen toe op een rustig moment. Zo beheer je meerdere tablets vanaf één plek. Alleen https."
        const val LOOK_EXPLANATION =
            "De vormgeving van de pagina (stijl, logo en kleur, teksten, talen, geboortedatum-invoer en " +
                "geslachtsvraag) stel je niet in de app in, maar met een instel-QR-code uit de generator: " +
                "beheermenu > Instellingen importeren (QR). Zonder zo'n code toont de kiosk de site zoals hij is " +
                "en zorgt hij alleen dat die op de tablet blijft werken."
        const val ORIGINAL_EXPLANATION =
            "Noodknop voor als de website verandert en de aanpassingen van de kiosk niet meer goed passen. " +
                "Aan: de site draait 100% origineel (geen weergave, teksten, slimme geboortedatum, geslachtsfilter of " +
                "toetsenbordhulp). Kiosk, camera, beheer-gebaar en automatisch herstel blijven werken. Al je instellingen " +
                "blijven bewaard: zet hem op dezelfde plek weer uit en alles is terug. Even vergelijken zonder iets te " +
                "veranderen kan via beheermenu > \u2018Even origineel bekijken\u2019."
        const val CULTURE_EXPLANATION =
            "Vangt bekende problemen van de pagina op, zoals bij het wisselen van taal, zodat het aanmeldscherm " +
                "altijd blijft werken. Dit verandert niets aan het uiterlijk en blijft daarom ook aan bij " +
                "\u2018Originele site tonen\u2019. Laat dit aan."
    }
}
