package nl.aanmeldkiosk

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions

/**
 * Installation wizard: first run, or re-opened from the admin menu (behind the PIN).
 * One step per screen with a short explanation and the recommended choice marked.
 * This is the only place that explains how to leave the kiosk; the running kiosk never does.
 */
class WizardActivity : AppCompatActivity() {
    override fun onPostCreate(savedInstanceState: android.os.Bundle?) {
        super.onPostCreate(savedInstanceState)
        Ui.fitSystemBars(this)
    }

    private lateinit var prefs: KioskPrefs
    private var rerun = false
    private var isOwner = false

    // Choices (prefilled from the current settings, defaults = recommended).
    private var pin = ""
    private var pinRepeat = ""
    private var customUrl = ""
    private var pendingUpdateUrl: String? = null
    private var lockTask = true
    private var asHome = true
    private var autoUpdate = true
    private var orientation = "auto"
    private var style = "premium"
    private var autoCamera = true
    private var hiddenGenders = mutableSetOf<String>()

    private var step = 0
    private lateinit var content: LinearLayout
    private lateinit var scroll: ScrollView
    private lateinit var stepLabel: TextView
    private lateinit var progress: LinearLayout
    private lateinit var backBtn: View
    private lateinit var skipBtn: TextView
    private lateinit var nextBtn: TextView
    private var urlField: EditText? = null

    private enum class Step { WELCOME, PIN, BOOT, LOCK, SCREEN, UPDATES, LOOK, CAMERA, GENDER, SUMMARY }
    private var profile = KioskPrefs.PROFILE_NONE
    /**
     * Short wizard for a typed address (no profile): PIN, home screen, lock, orientation, camera, summary.
     * Update, look and gender steps only apply to the check-in site profile (set via QR).
     */
    private val steps: List<Step>
        get() = Step.entries.filter { profile == KioskPrefs.PROFILE_SITE || (it != Step.UPDATES && it != Step.LOOK && it != Step.GENDER) }

    /** Set while a follow-up scan ("Nog een code scannen") is open; runs when it is cancelled. */
    private var pendingFinish: (() -> Unit)? = null

    private val scanner = registerForActivityResult(ScanContract()) { result ->
        val finish = pendingFinish; pendingFinish = null
        val text = result.contents
        if (text == null) { finish?.invoke(); return@registerForActivityResult }
        if (KioskConfig.looksLikeConfig(text)) { importConfig(text); return@registerForActivityResult }
        val url = SetupActivity.urlFromSetupText(text)
        if (url == null) { toast("Geen geldige instel-QR-code (alleen https-adressen)"); return@registerForActivityResult }
        SetupActivity.updateFromSetupText(text)?.let { pendingUpdateUrl = it }
        customUrl = url
        render()
    }

    /** Applies a configuration QR, then shows the summary with the imported choices to confirm. */
    private fun importConfig(text: String) {
        val finish = {
            loadChoices()
            pin = ""; pinRepeat = ""
            toast("Instellingen geïmporteerd")
            step = steps.indexOf(if (KioskPrefs.isValidUrl(prefs.url) && prefs.hasPin) Step.SUMMARY else if (prefs.hasPin) Step.WELCOME else Step.PIN)
            render()
        }
        ConfigQr.confirmImport(this, prefs, text, more = {
            pendingFinish = finish
            scanner.launch(ConfigQr.scanOptions())
        }) { r -> if (r.ok) finish() }
    }

    private fun loadChoices() {
        profile = prefs.siteProfile
        val startUrl = prefs.url
        customUrl = startUrl
        lockTask = prefs.lockTask
        orientation = prefs.orientation
        KioskPrefs.applyOrientation(this, orientation)
        autoUpdate = prefs.autoUpdate
        style = if (prefs.enhancedLook) prefs.themeStyle else STYLE_OFF
        autoCamera = prefs.autoGrantCamera
        hiddenGenders = prefs.hiddenGenders.toMutableSet()
    }

    private fun scanSetupQr() {
        readUrl()
        scanner.launch(ConfigQr.scanOptions())
    }

    private val cameraPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { render() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = KioskPrefs(this)
        ManagedConfig.apply(this, prefs)
        KioskPrefs.applyOrientation(this, prefs.orientation)
        // Re-running needs an in-process grant from the admin menu (after PIN); intent extras aren't trusted.
        rerun = prefs.isConfigured
        if (rerun && System.currentTimeMillis() >= grantUntil) { openKiosk(); return }
        grantUntil = 0
        isOwner = DeviceOwner.isDeviceOwner(this)

        profile = prefs.siteProfile
        val startUrl = handoffUrl ?: prefs.url
        handoffUrl = null
        pendingUpdateUrl = handoffUpdate.also { handoffUpdate = null }
        customUrl = startUrl
        if (rerun) {
            lockTask = prefs.lockTask
            asHome = prefs.homeByAdmin
            autoUpdate = prefs.autoUpdate
            style = if (prefs.enhancedLook) prefs.themeStyle else STYLE_OFF
            autoCamera = prefs.autoGrantCamera
            hiddenGenders = prefs.hiddenGenders.toMutableSet()
        } else {
            autoCamera = false // typed-address flow: camera off unless chosen
        }

        buildFrame()
        render()
        handoffConfig?.let { handoffConfig = null; importConfig(it) }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                when {
                    step > 0 -> { step--; render() }
                    rerun -> openKiosk()
                    else -> finishAffinity()
                }
            }
        })
    }

    // ------------------------------------------------------------------ frame

    private fun buildFrame() {
        val maxW = minOf(resources.displayMetrics.widthPixels, dp(680))
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Ui.BG)
        }

        val header = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(24), dp(18), dp(24), dp(6))
        }
        stepLabel = Ui.body(this, "", 13f, Ui.BRAND_DARK).apply { typeface = Typeface.DEFAULT_BOLD; letterSpacing = 0.06f }
        header.addView(stepLabel)
        progress = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        header.addView(progress, LinearLayout.LayoutParams(MATCH, dp(6)).apply { topMargin = dp(8) })
        root.addView(centered(header, maxW))

        content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(24), dp(12), dp(24), dp(24))
        }
        scroll = ScrollView(this).apply {
            isFillViewport = true
            addView(centered(content, maxW))
        }
        root.addView(scroll, LinearLayout.LayoutParams(MATCH, 0, 1f))

        // Narrow screen or large system font: "Overslaan" gets its own row, so "Volgende" always fits.
        val cfg = resources.configuration
        val narrow = cfg.screenWidthDp / maxOf(1f, cfg.fontScale) < 480
        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(20), dp(if (narrow) 4 else 10), dp(20), dp(16))
        }
        backBtn = Ui.button(this, "Vorige", primary = false) { onBackPressedDispatcher.onBackPressed() }
        bar.addView(backBtn, LinearLayout.LayoutParams(WRAP, WRAP))
        bar.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f))
        skipBtn = TextView(this).apply {
            text = "Overslaan"
            textSize = 16f
            setTextColor(Ui.MUTED)
            gravity = Gravity.CENTER
            setPadding(dp(16), dp(if (narrow) 10 else 14), dp(16), dp(if (narrow) 6 else 14))
            setOnClickListener { skip() }
        }
        if (!narrow) bar.addView(skipBtn)
        nextBtn = Ui.button(this, "Volgende") { next() }.apply { maxLines = 1; setPadding(dp(22), paddingTop, dp(22), paddingBottom) }
        bar.addView(nextBtn, LinearLayout.LayoutParams(WRAP, WRAP).apply { marginStart = dp(8) })
        root.addView(View(this).apply { setBackgroundColor(Ui.LINE) }, LinearLayout.LayoutParams(MATCH, 1))
        val bottom = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        if (narrow) bottom.addView(skipBtn, LinearLayout.LayoutParams(MATCH, WRAP))
        bottom.addView(bar, LinearLayout.LayoutParams(MATCH, WRAP))
        root.addView(centered(bottom, maxW).apply { setBackgroundColor(Color.WHITE) })

        setContentView(root)
    }

    private fun centered(child: View, width: Int) = LinearLayout(this).apply {
        gravity = Gravity.CENTER_HORIZONTAL
        addView(child, LinearLayout.LayoutParams(width, WRAP))
    }

    private fun render() {
        val s = steps[step]
        stepLabel.text = "Stap ${step + 1} van ${steps.size}"
        progress.removeAllViews()
        steps.indices.forEach { i ->
            progress.addView(View(this).apply {
                background = Ui.rounded(this@WizardActivity, if (i <= step) Ui.BRAND else Ui.LINE, 3)
            }, LinearLayout.LayoutParams(0, MATCH, 1f).apply { if (i > 0) marginStart = dp(4) })
        }
        backBtn.visibility = if (step > 0) View.VISIBLE else View.INVISIBLE
        // PIN is required on first run; everything else can be skipped (recommended choice is kept).
        skipBtn.visibility = if (s == Step.SUMMARY || s == Step.WELCOME || (s == Step.PIN && !rerun)) View.GONE else View.VISIBLE
        nextBtn.let { (it as TextView).text = when (s) { Step.SUMMARY -> "Kiosk starten"; else -> "Volgende" } }

        content.removeAllViews()
        urlField = null
        when (s) {
            Step.WELCOME -> welcome()
            Step.PIN -> pinStep()
            Step.LOCK -> lockStep()
            Step.SCREEN -> screenStep()
            Step.BOOT -> bootStep()
            Step.UPDATES -> updatesStep()
            Step.LOOK -> lookStep()
            Step.CAMERA -> cameraStep()
            Step.GENDER -> genderStep()
            Step.SUMMARY -> summary()
        }
        scroll.scrollTo(0, 0)
    }

    private fun next() {
        when (steps[step]) {
            Step.PIN -> if (!validatePin()) return
            Step.WELCOME -> {
                readUrl()
                if (customUrl.isEmpty()) { toast("Vul een adres in, of scan een instel-QR-code"); return }
                if (!KioskPrefs.isValidUrl(customUrl)) { toast("Vul een geldig adres in dat met https:// begint"); return }
            }
            Step.SUMMARY -> { finishWizard(); return }
            else -> {}
        }
        step++
        render()
    }

    /** Skip keeps the current (recommended) choice; a half-typed PIN is discarded on re-run. */
    private fun skip() {
        when (steps[step]) {
            Step.PIN -> { pin = ""; pinRepeat = "" }
            else -> {}
        }
        step++
        render()
    }

    // ------------------------------------------------------------------ steps

    private fun welcome() {
        heading(if (rerun) "Installatiewizard" else "Welkom bij ${getString(R.string.app_name)}")
        text(
            "Deze app toont één website schermvullend en vergrendeld op deze tablet. Gaat er iets mis met de " +
                "pagina, dan herstelt de app dat zelf."
        )
        val card = Ui.card(this)
        card.addView(Ui.section(this, "Welk adres toont de kiosk?"))
        card.addView(Ui.body(this, "Typ het adres van de website; https:// hoeft u niet te typen.", 15f, Ui.TEXT))
        urlField = Ui.input(this, InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI, customUrl, "https://")
        card.addView(urlField, LinearLayout.LayoutParams(MATCH, WRAP))
        content.addView(card, Ui.cardParams(this))
        val qr = Ui.card(this)
        qr.addView(Ui.section(this, "Of: instel-QR-code"))
        qr.addView(Ui.body(this,
            "Heb je een instel-QR-code (van de QR-generator of van een andere kiosk via 'Exporteer als QR')? " +
                "Scan die, dan staan alle instellingen in één keer goed.", 15f, Ui.TEXT))
        qr.addView(Ui.gap(this, 10))
        qr.addView(Ui.button(this, "Scan instel-QR-code", primary = false) { scanSetupQr() },
            LinearLayout.LayoutParams(MATCH, WRAP))
        content.addView(qr, Ui.cardParams(this))
        leaveHelp()
        tip("Houd de tablet aan de lader. Het scherm blijft aan zolang de kiosk draait.")
    }

    private fun pinStep() {
        heading("Beheer-PIN")
        text(
            "Met deze PIN open je het beheermenu van de kiosk. Kies 4 tot 12 cijfers die patiënten niet raden." +
                if (rerun || prefs.hasPin) " Laat leeg om de huidige PIN te houden." else ""
        )
        val card = Ui.card(this)
        card.addView(Ui.section(this, "PIN"))
        val p1 = Ui.pinInput(this).apply { setText(pin) }
        card.addView(p1, LinearLayout.LayoutParams(MATCH, WRAP))
        card.addView(Ui.gap(this, 10))
        card.addView(Ui.body(this, "Herhaal PIN", 14f))
        val p2 = Ui.pinInput(this).apply { setText(pinRepeat) }
        card.addView(p2, LinearLayout.LayoutParams(MATCH, WRAP))
        val watcher = { pin = p1.text.toString().trim(); pinRepeat = p2.text.toString().trim() }
        p1.addTextChangedListener(simpleWatcher(watcher))
        p2.addTextChangedListener(simpleWatcher(watcher))
        content.addView(card, Ui.cardParams(this))
        tip("Na 5 foute pogingen wordt de PIN-invoer tijdelijk geblokkeerd.")
    }

    private fun validatePin(): Boolean {
        if ((rerun || prefs.hasPin) && pin.isEmpty() && pinRepeat.isEmpty()) return true
        if (!KioskPrefs.isValidPin(pin)) { toast("PIN moet 4 tot 12 cijfers zijn"); return false }
        if (pin != pinRepeat) { toast("De PIN-codes zijn niet gelijk"); return false }
        return true
    }

    private fun readUrl() { urlField?.let { customUrl = KioskPrefs.normalizeUrl(it.text.toString()) } }

    private fun lockStep() {
        heading("Kioskvergrendeling")
        if (isOwner) {
            text("Deze tablet is ingericht als device owner: de kiosk is volledig vergrendeld en Android toont geen meldingen of hints. Hier hoef je niets te kiezen.")
            badgeCard("Volledige kiosk (device owner)", "Actief", "Statusbalk, Home en Overzicht zijn uitgeschakeld.")
        } else {
            text(
                "Vastzetten zorgt dat patiënten de app niet kunnen verlaten. Android toont bij het vastzetten zelf kort " +
                    "een melding; dat is alleen te voorkomen met device owner (zie README, voor beheerde tablets)."
            )
            choice("Scherm vastzetten", "Patiënten kunnen de app niet verlaten.", recommended = true, selected = lockTask) { lockTask = true; render() }
            choice("Niet vastzetten", "Alleen voor testen.", selected = !lockTask) { lockTask = false; render() }
        }
    }

    /** The one place that explains how to leave the kiosk; the running kiosk never does. */
    private fun leaveHelp() {
        val help = Ui.card(this)
        help.addView(Ui.section(this, "Kiosk verlaten – alleen voor beheerders, onthoud dit"))
        help.addView(Ui.body(this,
            "1. Tik 5× snel in de hoek linksonder van het scherm (of houd die hoek 3 seconden vast).\n" +
                "2. Voer de beheer-PIN in.\n" +
                "3. Kies in het beheermenu 'Kiosk verlaten'. Je komt op het gewone Android-startscherm; " +
                "tik op het app-icoon om de kiosk weer te starten.\n\n" +
                "Kom je er niet uit? Reageert het scherm niet, druk dan 5× snel op volume omlaag voor de PIN. " +
                "Blijft de pagina mislukken, dan stopt de kiosk vanzelf met herladen en toont een storingsscherm " +
                "met 'Opnieuw proberen' en 'Beheer'.\n\n" +
                (if (profile != KioskPrefs.PROFILE_SITE) "" else "Het beheermenu is ook bereikbaar via de verborgen knop van de pagina zelf (rechtsboven " +
                "5 seconden vasthouden) → 'Kiosk-instellingen'.") +
                if (isOwner) "" else "\n\nLosmaken kan ook door Terug en Recente apps (Overzicht) tegelijk ingedrukt te houden.",
            15f, Ui.TEXT))
        content.addView(help, Ui.cardParams(this))
    }

    private fun screenStep() {
        heading("Schermstand")
        text("Hoe staat de tablet in de standaard? Liggend en Staand zetten de stand vast; de tablet mag 180° gedraaid hangen.")
        val labels = listOf(
            "Automatisch" to "Volgt de tablet (zoals nu).",
            "Liggend" to "Breed scherm.",
            "Staand" to "Hoog scherm.",
        )
        KioskPrefs.ORIENTATIONS.forEachIndexed { i, o ->
            choice(labels[i].first, labels[i].second, recommended = o == "auto", selected = orientation == o) {
                orientation = o
                KioskPrefs.applyOrientation(this, o)
                render()
            }
        }
    }

    private fun bootStep() {
        heading("Automatisch starten na herstart")
        val appName = getString(R.string.app_name)
        if (isOwner) {
            text("Als device owner start de kiosk na elke herstart vanzelf. Hier hoef je niets te kiezen.")
            badgeCard("Start na herstart", "Actief", "$appName is het vaste startscherm.")
            return
        }
        text(
            "Android 10 en nieuwer laten een app na het opstarten alleen zelf starten als het startscherm. " +
                "Daarom wordt $appName als startscherm ingesteld: na een herstart, of als iemand op Home drukt, " +
                "komt de kiosk vanzelf terug."
        )
        choice("$appName als startscherm", "Na 'Kiosk starten' vraagt Android welk startscherm: kies $appName en 'Altijd'.",
            recommended = true, selected = asHome) { asHome = true; render() }
        choice("Niet als startscherm", "Na een herstart moet iemand de app zelf openen.", selected = !asHome) { asHome = false; render() }
        tip("Terugzetten kan altijd via beheermenu > 'Terug naar origineel startscherm'.")
    }

    private fun updatesStep() {
        heading("Automatisch bijwerken")
        text(
            "De kiosk zoekt op rustige momenten (niemand raakt het scherm aan) naar een nieuwe versie. " +
                "Is er een update, dan wordt die aangeboden zodra een beheerder de PIN invoert; je bevestigt alleen nog. " +
                "Patiënten zien hier niets van."
        )
        choice("Aan", "Altijd de nieuwste herstelfuncties en verbeteringen.", recommended = true, selected = autoUpdate) { autoUpdate = true; render() }
        choice("Uit", "Alleen handmatig via beheermenu > 'Zoek naar updates'.", selected = !autoUpdate) { autoUpdate = false; render() }
    }

    private fun lookStep() {
        heading("Weergave")
        text("De kiosk kan de pagina mooier en beter aan te tikken maken op telefoon en tablet. De werking van de pagina verandert niet.")
        choice("Premium", "Rustige zorgstijl met zwevende kaart, tegels en een succes-animatie. Op oudere tablets past de kiosk hem vanzelf aan.", recommended = true, selected = style == "premium", preview = "premium") { style = "premium"; render() }
        choice("Modern", "Zachte achtergrond, kaartvlak, grote ronde knoppen.", selected = style == "modern", preview = "modern") { style = "modern"; render() }
        choice("Hoog contrast", "Donkere tekst, extra grote knoppen. Goed voor slechtzienden.", selected = style == "contrast", preview = "contrast") { style = "contrast"; render() }
        choice("Compact", "Bijna origineel, met nette ronde knoppen.", selected = style == "compact", preview = "compact") { style = "compact"; render() }
        choice("Origineel", "De pagina precies zoals de website hem toont.", selected = style == STYLE_OFF, preview = STYLE_OFF) { style = STYLE_OFF; render() }
        tip("Later te wijzigen in Instellingen > Weergave. Daar kun je ook teksten op de pagina aanpassen.")
    }

    private fun cameraStep() {
        heading("Camera voor QR-codes")
        text(if (profile == KioskPrefs.PROFILE_SITE) "Bezoekers kunnen hun QR-code voor de camera houden. De camera wordt alleen gebruikt door de pagina." else "Gebruikt de website de camera (bijvoorbeeld om QR-codes te scannen), dan krijgt alleen die website toegang zonder steeds te vragen.")
        val granted = ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        choice("Camera toestaan", if (granted) "Toegestaan door Android ✓" else "Tik op 'Camera nu toestaan' en kies 'Toestaan'.",
            recommended = true, selected = autoCamera) { autoCamera = true; render() }
        choice("Niet gebruiken", "Patiënten melden zich aan met hun geboortedatum.", selected = !autoCamera) { autoCamera = false; render() }
        if (autoCamera && !granted) {
            content.addView(Ui.button(this, "Camera nu toestaan") { cameraPermission.launch(Manifest.permission.CAMERA) }, Ui.cardParams(this))
        }
    }

    private fun genderStep() {
        heading("Geslachtsvraag")
        text("Optioneel. Standaard ziet de patiënt alle drie de keuzes; dat raden we aan.")
        choice("Alle keuzes tonen", "Vrouw, Non-binair en Man.", recommended = true, selected = hiddenGenders.isEmpty()) {
            hiddenGenders.clear(); render()
        }
        choice("Keuzes beperken", "Niet aanbevolen: zie de uitleg hieronder.", selected = hiddenGenders.isNotEmpty()) {
            if (hiddenGenders.isEmpty()) hiddenGenders.add("nonbinair"); render()
        }
        if (hiddenGenders.isNotEmpty()) {
            val card = Ui.card(this)
            card.addView(Ui.section(this, "Zichtbare keuzes"))
            KioskPrefs.GENDERS.forEach { (key, label) ->
                card.addView(androidx.appcompat.widget.SwitchCompat(this).apply {
                    text = label
                    textSize = 16f
                    setTextColor(Ui.TEXT)
                    minHeight = dp(48)
                    isChecked = key !in hiddenGenders
                    setOnCheckedChangeListener { v, on ->
                        if (on) hiddenGenders.remove(key)
                        else if (hiddenGenders.size + 1 >= KioskPrefs.GENDERS.size) { v.isChecked = true; toast("Minstens één keuze blijft zichtbaar") }
                        else hiddenGenders.add(key)
                    }
                }, LinearLayout.LayoutParams(MATCH, WRAP))
            }
            content.addView(card, Ui.cardParams(this))
        }
        tip(SettingsActivity.GENDER_EXPLANATION)
    }

    private fun summary() {
        heading("Klaar om te starten")
        text("Controleer de keuzes. Tik op een regel om die stap te wijzigen.")
        val rows = listOfNotNull(
            Step.PIN to ("Beheer-PIN" to if (pin.isNotEmpty()) "Nieuw ingesteld" else if (prefs.hasPin) "Ingesteld" else "Ongewijzigd"),
            Step.WELCOME to ("Startadres" to customUrl.ifEmpty { "Nog niet ingesteld" }),
            Step.LOCK to ("Vergrendeling" to when { isOwner -> "Volledige kiosk (device owner)"; lockTask -> "Scherm vastzetten"; else -> "Niet vastzetten" }),
            Step.SCREEN to ("Schermstand" to KioskPrefs.orientationLabel(orientation)),
            Step.BOOT to ("Na herstart" to when { isOwner -> "Start vanzelf"; asHome -> "Als startscherm (start vanzelf)"; else -> "Handmatig openen" }),
            (Step.UPDATES to ("Automatisch bijwerken" to if (autoUpdate) "Aan" else "Uit")).takeIf { Step.UPDATES in steps },
            (Step.LOOK to ("Weergave" to styleName(style))).takeIf { Step.LOOK in steps },
            Step.CAMERA to ("Camera" to if (autoCamera) "Toestaan" else "Niet gebruiken"),
            (Step.GENDER to ("Geslachtsvraag" to KioskPrefs.GENDERS.filterKeys { it !in hiddenGenders }.values.joinToString(" / "))).takeIf { Step.GENDER in steps },
        )
        val card = Ui.card(this).apply { setPadding(0, dp(4), 0, dp(4)) }
        rows.forEachIndexed { i, (target, row) ->
            if (i > 0) card.addView(View(this).apply { setBackgroundColor(Ui.LINE) }, LinearLayout.LayoutParams(MATCH, 1).apply { marginStart = dp(20) })
            card.addView(LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(20), dp(12), dp(20), dp(12))
                isClickable = true
                setOnClickListener { step = steps.indexOf(target); render() }
                addView(Ui.body(this@WizardActivity, row.first, 13f))
                addView(Ui.body(this@WizardActivity, row.second, 17f, Ui.TEXT))
            })
        }
        content.addView(card, Ui.cardParams(this))
        tip(
            if (profile == KioskPrefs.PROFILE_SITE)
                "Na 'Kiosk starten' opent de pagina. Log daar in met het Microsoft-account en kies " +
                    "Licentie, Administratie en Locatie, en druk op [Opstarten]. Dat hoeft maar één keer."
            else
                "Na 'Kiosk starten' opent de website. Moet je daar inloggen, dan hoeft dat meestal maar één keer."
        )
    }

    // ------------------------------------------------------------------ finish

    private fun finishWizard() {
        if (!rerun && !prefs.hasPin && !KioskPrefs.isValidPin(pin)) { step = steps.indexOf(Step.PIN); render(); toast("Kies eerst een beheer-PIN"); return }
        if (!KioskPrefs.isValidUrl(customUrl)) { step = steps.indexOf(Step.WELCOME); render(); toast("Vul eerst een startadres in"); return }
        if (pin.isNotEmpty()) prefs.pin = pin
        val url = customUrl
        if (url != prefs.url) prefs.recoveryStep = 0
        prefs.url = url
        pendingUpdateUrl?.let { prefs.updateUrl = it }
        prefs.lockTask = lockTask || isOwner
        prefs.orientation = orientation
        prefs.autoUpdate = autoUpdate
        prefs.enhancedLook = style != STYLE_OFF
        if (style != STYLE_OFF) prefs.themeStyle = style
        prefs.autoGrantCamera = autoCamera
        prefs.hiddenGenders = hiddenGenders
        if (!isOwner) {
            if (asHome && !prefs.homeByAdmin) {
                pendingHomeSetup = true
            } else if (!asHome && prefs.homeByAdmin) {
                prefs.homeByAdmin = false
                DeviceOwner.setHomeAlias(this, false)
            }
        }
        RecoveryLog(this).add(
            (if (rerun) "Installatiewizard opnieuw doorlopen" else "Kiosk ingesteld met installatiewizard") +
                " (startadres ${Uri.parse(url).host}, weergave ${styleName(style)})"
        )
        openKiosk()
    }

    private fun openKiosk() {
        startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP))
        finish()
    }

    // ------------------------------------------------------------------ widgets

    private fun heading(t: String) = content.addView(Ui.title(this, t))

    private fun text(t: String) = content.addView(Ui.body(this, t, 16f).apply { setPadding(0, dp(6), 0, dp(4)) })

    private fun tip(t: String) = content.addView(Ui.body(this, t, 14f).apply {
        background = Ui.rounded(this@WizardActivity, Color.parseColor("#E6F2FA"), 14)
        setTextColor(Ui.BRAND_DARK)
        setPadding(dp(16), dp(12), dp(16), dp(12))
    }, Ui.cardParams(this))

    private fun badge(label: String) = TextView(this).apply {
        text = label
        textSize = 12f
        typeface = Typeface.DEFAULT_BOLD
        setTextColor(Color.WHITE)
        background = Ui.rounded(this@WizardActivity, Ui.BRAND, 10)
        setPadding(dp(10), dp(3), dp(10), dp(3))
        maxLines = 1
        isSingleLine = true
    }

    private fun badgeCard(title: String, badgeText: String, detail: String) {
        val card = Ui.card(this)
        card.addView(LinearLayout(this).apply {
            gravity = Gravity.CENTER_VERTICAL
            addView(Ui.body(this@WizardActivity, title, 17f, Ui.TEXT), LinearLayout.LayoutParams(0, WRAP, 1f))
            addView(badge(badgeText))
        })
        card.addView(Ui.body(this, detail, 14f))
        content.addView(card, Ui.cardParams(this))
    }

    /** Selectable option card; the recommended one carries an "Aanbevolen" badge. */
    private fun choice(
        title: String,
        detail: String,
        recommended: Boolean = false,
        selected: Boolean,
        preview: String? = null,
        onClick: () -> Unit,
    ) {
        val row = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            minimumHeight = dp(72)
            setPadding(dp(16), dp(14), dp(16), dp(14))
            background = GradientDrawable().apply {
                setColor(if (selected) Color.parseColor("#EAF5FC") else Color.WHITE)
                cornerRadius = dp(16).toFloat()
                setStroke(dp(if (selected) 2 else 1), if (selected) Ui.BRAND else Ui.LINE)
            }
            isClickable = true
            setOnClickListener { onClick() }
        }
        row.addView(FrameLayout(this).apply {
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.WHITE)
                setStroke(dp(2), if (selected) Ui.BRAND else Color.parseColor("#9CA3AF"))
            }
            if (selected) addView(View(this@WizardActivity).apply {
                background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(Ui.BRAND) }
            }, FrameLayout.LayoutParams(dp(12), dp(12), Gravity.CENTER))
        }, LinearLayout.LayoutParams(dp(24), dp(24)).apply { marginEnd = dp(14) })
        val texts = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        // Badge on its own line: next to a long title on a narrow screen/large font it got squeezed
        // to one letter per line.
        if (recommended) texts.addView(badge("Aanbevolen"), LinearLayout.LayoutParams(WRAP, WRAP).apply { bottomMargin = dp(4) })
        texts.addView(Ui.body(this@WizardActivity, title, 17f, Ui.TEXT).apply { typeface = Typeface.DEFAULT_BOLD })
        texts.addView(Ui.body(this, detail, 14f).apply { setPadding(0, dp(3), 0, 0) })
        row.addView(texts, LinearLayout.LayoutParams(0, WRAP, 1f))
        if (preview != null) row.addView(stylePreview(preview), LinearLayout.LayoutParams(dp(60), dp(92)).apply { marginStart = dp(12) })
        content.addView(row, LinearLayout.LayoutParams(MATCH, WRAP).apply { topMargin = dp(12) })
    }

    /** Small drawn impression of a theme style (no screenshots of the site in the app). */
    private fun stylePreview(kind: String): View {
        val (bgTop, btn, radius, cardBg) = when (kind) {
            "modern" -> Quad(Color.parseColor("#E2F3FE"), Ui.BRAND, 8, Color.WHITE)
            "contrast" -> Quad(Color.WHITE, Ui.BRAND_DARK, 6, Color.WHITE)
            "compact" -> Quad(Color.WHITE, Ui.BRAND, 5, Color.TRANSPARENT)
            "premium" -> Quad(Color.parseColor("#D6EEFB"), Ui.BRAND, 10, Color.parseColor("#F5FAFD"))
            else -> Quad(Color.WHITE, Ui.BRAND, 1, Color.TRANSPARENT)
        }
        val frame = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(6), dp(8), dp(6), dp(8))
            background = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(bgTop, Color.WHITE)).apply {
                cornerRadius = dp(8).toFloat(); setStroke(dp(1), Ui.LINE)
            }
        }
        val inner = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(4), dp(6), dp(4), dp(6))
            if (cardBg != Color.TRANSPARENT) background = Ui.rounded(this@WizardActivity, cardBg, 6)
            if (kind == "modern") elevation = dp(2).toFloat()
            if (kind == "premium") elevation = dp(4).toFloat()
        }
        inner.addView(View(this).apply { background = Ui.rounded(this@WizardActivity, if (kind == "contrast") Ui.TEXT else Color.parseColor("#9CA3AF"), 2) },
            LinearLayout.LayoutParams(MATCH, dp(if (kind == "contrast") 5 else 4)).apply { setMargins(dp(4), 0, dp(4), dp(8)) })
        repeat(2) { i ->
            inner.addView(View(this).apply {
                background = GradientDrawable().apply {
                    cornerRadius = dp(radius).toFloat()
                    if (kind == "contrast" && i == 1) { setColor(Color.WHITE); setStroke(dp(2), Ui.TEXT) } else setColor(btn)
                }
            }, LinearLayout.LayoutParams(MATCH, dp(if (kind == "contrast") 16 else if (kind == "compact") 11 else 14)).apply { topMargin = dp(5) })
        }
        frame.addView(inner, LinearLayout.LayoutParams(MATCH, WRAP))
        return frame
    }

    private data class Quad(val a: Int, val b: Int, val c: Int, val d: Int)

    private fun styleName(s: String) = when (s) {
        "modern" -> "Modern"; "contrast" -> "Hoog contrast"; "compact" -> "Compact"; "premium" -> "Premium"; else -> "Origineel"
    }

    private fun simpleWatcher(onChange: () -> Unit) = object : android.text.TextWatcher {
        override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
        override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
        override fun afterTextChanged(s: android.text.Editable?) = onChange()
    }

    private fun dp(v: Int) = Ui.dp(this, v)
    private fun toast(msg: String) = Toast.makeText(this, msg, Toast.LENGTH_LONG).show()

    companion object {
        private const val MATCH = ViewGroup.LayoutParams.MATCH_PARENT
        private const val WRAP = ViewGroup.LayoutParams.WRAP_CONTENT
        private const val STYLE_OFF = "off"

        /** In-process grant from the admin menu (after PIN) to re-run the wizard. */
        @Volatile var grantUntil = 0L

        /** Set by the wizard; MainActivity then offers itself as home screen (once). */
        @Volatile var pendingHomeSetup = false

        /** Start URL / update URL handed over from a setup link or QR on first run. */
        @Volatile var handoffUrl: String? = null
        @Volatile var handoffUpdate: String? = null
        @Volatile var handoffConfig: String? = null
    }
}
