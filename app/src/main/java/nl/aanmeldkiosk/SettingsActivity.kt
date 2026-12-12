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
        card("Uiterlijk", siteOnly = true)
        val enhanced = switch("Verbeterde weergave", prefs.enhancedLook,
            "Mooiere knoppen en een rustige lay-out op telefoon en tablet. Zet uit als de website er vreemd uitziet na een wijziging van de website.")
        label("Stijl")
        val style = choice(listOf("Premium (aanbevolen)", "Modern", "Hoog contrast", "Compact"),
            KioskPrefs.THEME_STYLES.indexOf(prefs.themeStyle))
        label("Effecten bij Premium")
        val variant = choice(listOf("Automatisch (aanbevolen)", "Altijd met effecten", "Zonder effecten (licht)"),
            KioskPrefs.PREMIUM_VARIANTS.indexOf(prefs.premiumVariant))
        hint(PREMIUM_EXPLANATION)
        if (!DeviceCaps.premiumSupported(this)) hint("Premium vereist een nieuwere Android System WebView (${DeviceCaps.MIN_PREMIUM_WEBVIEW}+) – werk deze bij via de Play Store (beheermenu > Info > WebView bijwerken). Tot die tijd toont de kiosk bij Automatisch de stijl Modern.")
        hint("Deze tablet: " + DeviceCaps.summary(this, prefs).replace("\n", " · "))
        val fitToScreen = switch("Scherm passend maken (niet scrollen)", prefs.fitToScreen,
            "Past een scherm van de website niet in de hoogte (bijvoorbeeld op een 720p-tablet), dan wordt het iets verkleind zodat de patiënt niet hoeft te scrollen. Werkt bij elke stijl. Doet niets als alles al past.")
        val practiceBrand = switch("Logo en kleur van de praktijk volgen", prefs.practiceBrand,
            "Gebruikt het logo en de accentkleur die in de instellingen van de website zelf staan (Beheermenu › Site-instellingen openen). Uit = standaard blauw zonder logo.")

        card("Teksten", siteOnly = true)
        val texts = TextsEditor().also { it.build() }

        card("Geboortedatum", siteOnly = true)
        val smartBirthday = switch("Makkelijke geboortedatum-invoer (dd mm jj)", prefs.smartBirthday, BIRTHDAY_EXPLANATION)

        card("Geslachtsvraag", siteOnly = true)
        hint(GENDER_EXPLANATION)
        val hiddenNow = prefs.hiddenGenders
        val genderSwitches = KioskPrefs.GENDERS.mapValues { (key, label) -> switch("\u201C$label\u201D tonen", key !in hiddenNow) }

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
            "Website-adres, Microsoft-account, soort website, extra robuuste werking, eigen CSS, automatisch herstel, onderhoud, updates en online instellingen. Meestal hoeft hier niets te veranderen.", tech)
        page.addView(tech, wide())
        host = tech

        card("Website")
        val url = text("Adres van de pagina (https://…)", prefs.url, InputType.TYPE_TEXT_VARIATION_URI)
        val loginUser = text("Microsoft-account", prefs.loginUser,
            InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS, hintText = "naam@organisatie.nl")
        hint("De tablet vult deze gebruikersnaam in bij de Microsoft-aanmelding. Wachtwoord en Authenticator blijven handwerk.")
        if (prefs.siteAdjustments) {
            label("Siteprofiel: actief")
            hint("De aanpassingen voor deze website (stijl, teksten, taalkeuze, geboortedatum, geslachtsvraag) zijn ingesteld via een instel-QR-code. Uitzetten maakt er een gewone kioskbrowser van; alleen eigen CSS en de algemene onderdelen blijven.")
            card.addView(Ui.button(this, "Uitzetten", primary = false) {
                prefs.siteProfile = KioskPrefs.PROFILE_NONE
                toast("Siteprofiel uitgezet")
                recreate()
            }, wide().apply { topMargin = dp(6) })
        }
        val cgFrom = card.childCount
        val cultureGuard = switch("Extra robuuste werking", prefs.cultureGuard, CULTURE_EXPLANATION)
        markSite(cgFrom)
        val customCss = text("Eigen CSS (voor gevorderden, optioneel)", prefs.customCss, InputType.TYPE_CLASS_TEXT, multiLine = true)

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
            val newUrl = KioskPrefs.normalizeUrl(url.text.toString())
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
            if (genderSwitches.values.none { it.isChecked }) {
                toast("Laat minstens één geslacht zichtbaar"); return@button
            }
            prefs.smartBirthday = smartBirthday.isChecked
            texts.saveWelcome()
            prefs.fitToScreen = fitToScreen.isChecked
            prefs.practiceBrand = practiceBrand.isChecked
            prefs.hiddenGenders = genderSwitches.filterValues { !it.isChecked }.keys
            prefs.url = newUrl
            prefs.loginUser = newLoginUser
            if (!keepHash && newPin != prefs.pin) prefs.pin = newPin
            if (newConfigUrl != prefs.configUrl) { prefs.configUrl = newConfigUrl; prefs.configLastHash = ""; prefs.configLastFetch = 0L }
            prefs.configRefreshMin = configRefresh.intValue(60).coerceAtLeast(15)
            prefs.lockTask = lockTask.isChecked
            prefs.autoGrantCamera = camera.isChecked
            prefs.orientation = KioskPrefs.ORIENTATIONS[screenOrient.selectedItemPosition.coerceIn(0, KioskPrefs.ORIENTATIONS.size - 1)]
            prefs.enhancedLook = enhanced.isChecked
            prefs.themeStyle = KioskPrefs.THEME_STYLES[style.selectedItemPosition.coerceIn(0, KioskPrefs.THEME_STYLES.size - 1)]
            val newVariant = KioskPrefs.PREMIUM_VARIANTS[variant.selectedItemPosition.coerceIn(0, KioskPrefs.PREMIUM_VARIANTS.size - 1)]
            if (newVariant != prefs.premiumVariant) { prefs.premiumVariant = newVariant; prefs.premiumAutoLite = false }
            prefs.customCss = customCss.text.toString()
            texts.save()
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

    /**
     * "Teksten op de website" with an NL | EN switch: the same fields show the Dutch or the English
     * texts, with the site's original as placeholder. A small note shows when the other language
     * has been changed too. Both languages are kept in memory and saved together.
     */
    private inner class TextsEditor {
        private val named = mutableMapOf("nl" to prefs.namedTexts.toMutableMap(), "en" to prefs.namedTextsEn.toMutableMap())
        private val lists = mutableMapOf("nl" to prefs.textReplacements, "en" to prefs.textReplacementsEn)
        private var lang = if (prefs.textsLang == "en") "en" else "nl"
        private val fields = linkedMapOf<String, EditText>()
        private val labels = mutableMapOf<String, TextView>()
        private val marks = mutableMapOf<String, TextView>()
        private lateinit var list: EditText
        private lateinit var listMark: TextView
        private lateinit var segNl: TextView
        private lateinit var segEn: TextView
        private lateinit var nameMode: Spinner
        private lateinit var nameText: EditText
        private lateinit var locMode: Spinner
        private lateinit var locText: EditText
        private val ctx get() = this@SettingsActivity

        fun build() {
            hint("Laat een veld leeg om de tekst van de website te houden. Kies hieronder de taal; patiënten " +
                "wisselen op de pagina met de vlaggetjes NL/EN en zien dan de tekst van die taal.")
            val seg = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                background = Ui.rounded(ctx, android.graphics.Color.WHITE, 14, Ui.LINE)
                setPadding(dp(4), dp(4), dp(4), dp(4))
            }
            fun segment(label: String, code: String) = TextView(ctx).apply {
                text = label
                textSize = 16f
                gravity = Gravity.CENTER
                minHeight = dp(48)
                setOnClickListener { switchTo(code) }
            }.also { seg.addView(it, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)) }
            segNl = segment("\uD83C\uDDF3\uD83C\uDDF1  Nederlands", "nl")
            segEn = segment("\uD83C\uDDEC\uD83C\uDDE7  English", "en")
            card.addView(seg, wide().apply { topMargin = dp(8) })

            var lastScreen = ""
            SiteTexts.ENTRIES.forEach { e ->
                if (e.screen != lastScreen) {
                    lastScreen = e.screen
                    card.addView(Ui.body(ctx, e.screen, 15f, Ui.TEXT).apply { setTypeface(null, android.graphics.Typeface.BOLD); setPadding(0, dp(16), 0, 0) })
                }
                labels[e.key] = Ui.body(ctx, "", 15f, Ui.TEXT).apply { setPadding(0, dp(12), 0, dp(6)) }.also { card.addView(it) }
                fields[e.key] = Ui.input(ctx, InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES)
                    .also { card.addView(it, wide()) }
                marks[e.key] = mark().also { card.addView(it) }
                if (e.key == "welcome") {
                    welcomePart("Naam van de administratie (achter de welkomsttekst)", prefs.siteWelcomeName,
                        prefs.welcomeNameMode, prefs.welcomeNameText).let { nameMode = it.first; nameText = it.second }
                    welcomePart("Locatieregel (onder de welkomsttekst)", prefs.siteWelcomeLocation,
                        prefs.welcomeLocationMode, prefs.welcomeLocationText).let { locMode = it.first; locText = it.second }
                }
            }
            label("Overige teksten: één per regel als  oud => nieuw")
            list = Ui.input(ctx, InputType.TYPE_CLASS_TEXT, multiLine = true).also { card.addView(it, wide()) }
            listMark = mark().also { card.addView(it) }
            show()
        }

        /** Name or location on the start screen: as the site shows it, left out, or an own text (both languages). */
        private fun welcomePart(title: String, seen: String, mode: String, own: String): Pair<Spinner, EditText> {
            card.addView(Ui.body(ctx, title, 15f, Ui.TEXT).apply { setPadding(0, dp(16), 0, dp(2)) })
            hint(if (seen.isNotBlank()) "Nu op de website: \u201C$seen\u201D" else
                "Wat de website hier toont, verschijnt na het eerste bezoek aan het startscherm.")
            val spinner = choice(listOf("Tonen zoals de website het geeft", "Weglaten", "Eigen tekst"),
                KioskPrefs.WELCOME_MODES.indexOf(mode).coerceAtLeast(0))
            val field = Ui.input(ctx, InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS, own,
                seen.ifBlank { "Eigen tekst" }).also { card.addView(it, wide().apply { topMargin = dp(6) }) }
            val note = Ui.body(ctx, "Geldt voor Nederlands en Engels.", 13f, Ui.HINT).also { card.addView(it) }
            fun sync() { val v = if (spinner.selectedItemPosition == 2) View.VISIBLE else View.GONE; field.visibility = v; note.visibility = v }
            spinner.onItemSelectedListener = object : android.widget.AdapterView.OnItemSelectedListener {
                override fun onItemSelected(p: android.widget.AdapterView<*>?, v: View?, pos: Int, id: Long) = sync()
                override fun onNothingSelected(p: android.widget.AdapterView<*>?) {}
            }
            sync()
            return spinner to field
        }

        fun saveWelcome() {
            prefs.welcomeNameMode = KioskPrefs.WELCOME_MODES[nameMode.selectedItemPosition.coerceIn(0, 2)]
            prefs.welcomeNameText = nameText.text.toString()
            prefs.welcomeLocationMode = KioskPrefs.WELCOME_MODES[locMode.selectedItemPosition.coerceIn(0, 2)]
            prefs.welcomeLocationText = locText.text.toString()
        }

        private fun mark() = Ui.body(ctx, "", 12f, Ui.BRAND_DARK).apply { setPadding(0, dp(2), 0, 0) }

        private fun collect() {
            fields.forEach { (k, f) -> named.getValue(lang)[k] = f.text.toString().trim() }
            lists[lang] = list.text.toString()
        }

        private fun switchTo(code: String) {
            if (code == lang) return
            collect()
            lang = code
            prefs.textsLang = code
            show()
        }

        private fun show() {
            val other = if (lang == "en") "nl" else "en"
            val otherName = if (other == "en") "Engels" else "Nederlands"
            SiteTexts.ENTRIES.forEach { e ->
                val orig = SiteTexts.original(e, lang)
                labels.getValue(e.key).text = if (e.prefix) "\u201C$orig …\u201D (begin van de zin)" else "\u201C$orig\u201D"
                val shared = e.nlOnly && lang == "en"
                fields.getValue(e.key).apply {
                    setText(named.getValue(lang)[e.key] ?: "")
                    isEnabled = !shared
                    hint = if (shared) "Zelfde als Nederlands" else orig
                }
                val changed = !named.getValue(other)[e.key].isNullOrBlank()
                marks.getValue(e.key).apply {
                    text = if (changed) "● ook aangepast in het $otherName" else ""
                    visibility = if (changed) View.VISIBLE else View.GONE
                }
            }
            list.setText(lists.getValue(lang))
            list.hint = if (lang == "en") "Back => Previous" else "Terug => Vorige"
            val listChanged = lists.getValue(other).isNotBlank()
            listMark.text = if (listChanged) "● ook regels in het $otherName" else ""
            listMark.visibility = if (listChanged) View.VISIBLE else View.GONE
            for ((v, on) in listOf(segNl to (lang == "nl"), segEn to (lang == "en"))) {
                v.background = if (on) Ui.rounded(ctx, Ui.BRAND_DARK, 11) else null
                v.setTextColor(if (on) android.graphics.Color.WHITE else Ui.TEXT)
                v.setTypeface(null, if (on) android.graphics.Typeface.BOLD else android.graphics.Typeface.NORMAL)
            }
        }

        fun save() {
            collect()
            prefs.namedTexts = named.getValue("nl")
            prefs.namedTextsEn = named.getValue("en")
            prefs.textReplacements = lists.getValue("nl")
            prefs.textReplacementsEn = lists.getValue("en")
        }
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
        const val PREMIUM_EXPLANATION =
            "Automatisch: de kiosk kiest zelf wat deze tablet aankan. Is de Android System WebView ouder dan versie 105, " +
                "dan toont hij Modern. Draait de tablet Android 10 of ouder, heeft hij 4 of minder processorkernen, " +
                "weinig geheugen (minder dan ongeveer 2 GB) of meet hij een trage " +
                "weergave, dan gebruikt hij Premium licht: dezelfde look zonder glaseffect en animaties. " +
                "Kies je zelf Altijd volledig of Altijd licht, dan gaat die keuze voor."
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
        /** Shared with the wizard: what hiding a gender option does, and the risk. */
        const val GENDER_EXPLANATION =
            "Bij aanmelden zonder QR-code vraagt de website na de geboortedatum het geslacht. Hier kies je welke " +
                "knoppen patiënten zien; standaard alle drie.\n\n" +
                "Let op: de website zoekt de afspraak op met geboortedatum én geslacht. Een patiënt van wie het " +
                "geslacht in het dossier een verborgen keuze is, kan zich dan niet aanmelden (\u2018Afspraak niet " +
                "gevonden\u2019) en moet zich bij de balie melden. Verberg een keuze dus alleen als die in jullie " +
                "dossiers niet voorkomt. Aanmelden met QR-code werkt altijd. Minstens één keuze blijft zichtbaar."

        const val BIRTHDAY_EXPLANATION =
            "Patiënten typen hun geboortedatum als dd mm jj (Engels: dd mm yy), bijvoorbeeld 12 03 85. " +
                "Een jaar van twee cijfers tot en met het huidige jaar (in 2026 is dat 26) wordt 20.., daarboven 19.. " +
                "(85 = 1985, 11 = 2011). Dit schuift elk jaar vanzelf mee. Wie met 19 of 20 begint, mag ook " +
                "het hele jaar typen (1985). Onder de velden staat de datum voluit, zodat de patiënt die kan " +
                "controleren. Zet uit om weer de invoer van de website zelf (dd mm jjjj) te gebruiken."
    }
}
