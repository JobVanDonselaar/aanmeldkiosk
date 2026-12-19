package nl.aanmeldkiosk

import android.content.Context
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.zip.Deflater
import java.util.zip.Inflater
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/**
 * Settings as a portable JSON document, for the setup QR code ("AK1:" + base64url(raw deflate))
 * and the optional online settings file (plain JSON or the same AK1 text).
 *
 * Schema version 1. Every key is optional; only keys that are present are applied.
 *  v                 1 (required; a higher version needs a newer app)
 *  name              free label, e.g. "Wachtkamer 1"
 *  url               start page (https)
 *  loginUser         user name pre-filled on the Microsoft sign-in page (never a password)
 *  profile           "blazor-aanmelden" (old id "aanmeldfunctie" also accepted) | "geen"
 *  pin               PIN as "pbkdf2-sha256$<iterations>$<salt base64>$<hash hex>", never plain digits
 *  lockTask, camera, autoUpdate, fit, birthday, cultureGuard, original, autoFullWipe   booleans
 *  home              boolean: "Als startscherm instellen" (Android asks the admin to confirm; ignored online)
 *  style             "premium" | "modern" | "contrast" | "compact" | "uit"
 *  premiumVariant    "auto" | "full" | "lite"
 *  orientation       "auto" (follow the tablet) | "landscape" | "portrait"
 *  hideGender        ["vrouw","nonbinair","man"] subset
 *  hideSite          ["qr","time","doctor","room","contact"] subset: parts of the check-in site hidden on the tablet
 *  layout            {"tile":100,"logo":100,"buttons":100,"valign":"center"}  sizes in % (60–160), valign top|center|bottom
 *  background        {"color":""|"brand"|"#rrggbb","pattern":"none"|"dots"|"grid"|"stripes"|"waves"|"shapes"|"glow"}
 *  updateUrl         https or "" (off)
 *  nightly           "HH:mm" or "" (off)
 *  idleRefreshMin, wakeReloadMin, reloadAttempts, softCleanAttempts, escalationMin   numbers
 *  errorSelector, customCss, replacements, replacementsEn   strings
 *  texts, textsEn    {"welcome": "…"} (keys from SiteTexts; textsEn also "name"/"location": own name/location line in English)
 *  languages         ["de", …] extra kiosk languages (flags next to NL/EN, max 6; [] = none)
 *  langTexts         {"de": {"welcome": "…", "name": "…", …}} own texts per extra language (empty = built-in translation)
 *  welcomeNameMode, welcomeLocationMode   "show" | "hide" | "custom" (start screen name / location line)
 *  welcomeNameText, welcomeLocationText   own text for "custom"
 *  welcomeName       legacy boolean (v1.2.2): false = hide name; used only without welcomeNameMode
 *  configUrl         https URL of an online settings file, or "" (off)
 *  configRefreshMin  minutes between fetches (min 15)
 */
object KioskConfig {
    const val VERSION = 1
    const val PREFIX = "AK1:"
    private const val PIN_ITERATIONS = 20_000
    /** Byte-mode QR version 40 with error correction M holds 2331 bytes. */
    const val MAX_QR_CHARS = 2300

    class Result(val changes: List<String>, val error: String? = null) {
        val ok get() = error == null
    }

    // ------------------------------------------------------------------ encoding

    fun encode(json: JSONObject): String {
        val input = json.toString().toByteArray(Charsets.UTF_8)
        val deflater = Deflater(Deflater.BEST_COMPRESSION, true)
        deflater.setInput(input)
        deflater.finish()
        val out = ByteArrayOutputStream()
        val buf = ByteArray(4096)
        while (!deflater.finished()) out.write(buf, 0, deflater.deflate(buf))
        deflater.end()
        return PREFIX + Base64.encodeToString(out.toByteArray(), Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    }

    /** True if [text] looks like a configuration (AK1 text, JSON or a setup link with c=). */
    fun looksLikeConfig(text: String): Boolean {
        val t = text.trim()
        return t.startsWith(PREFIX, true) || t.startsWith("{") || setupLinkPayload(t) != null
    }

    /** Parses AK1 text, plain JSON or "<scheme>://setup?c=AK1…"; null if it isn't a configuration. */
    fun decode(text: String): JSONObject? = try {
        val t = setupLinkPayload(text.trim()) ?: text.trim()
        when {
            t.startsWith(PREFIX, true) -> {
                val data = Base64.decode(t.substring(PREFIX.length), Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
                val inflater = Inflater(true)
                inflater.setInput(data)
                val out = ByteArrayOutputStream()
                val buf = ByteArray(4096)
                while (!inflater.finished()) {
                    val n = inflater.inflate(buf)
                    if (n == 0 && (inflater.needsInput() || inflater.needsDictionary())) break
                    out.write(buf, 0, n)
                    if (out.size() > 512 * 1024) error("te groot")
                }
                inflater.end()
                JSONObject(out.toString("UTF-8"))
            }
            t.startsWith("{") -> JSONObject(t)
            else -> null
        }
    } catch (_: Exception) {
        null
    }

    /** "aanmeldkiosk://setup" or "kioskbrowser://setup". */
    fun isSetupLink(uri: android.net.Uri) =
        (uri.scheme.equals("aanmeldkiosk", true) || uri.scheme.equals("kioskbrowser", true)) && uri.host.equals("setup", true)

    private fun setupLinkPayload(t: String): String? {
        val uri = try { android.net.Uri.parse(t) } catch (_: Exception) { return null }
        if (!isSetupLink(uri)) return null
        return try { uri.getQueryParameter("c")?.trim()?.takeIf { it.isNotEmpty() } } catch (_: Exception) { null }
    }

    // ------------------------------------------------------------------ export

    /** Current settings as a configuration document. The PIN is exported as a salted hash only. */
    fun export(prefs: KioskPrefs, includeTexts: Boolean = true): JSONObject {
        val j = JSONObject().put("v", VERSION)
        if (prefs.configName.isNotBlank()) j.put("name", prefs.configName)
        j.put("url", prefs.url)
        if (prefs.loginUser.isNotEmpty()) j.put("loginUser", prefs.loginUser)
        j.put("profile", prefs.siteProfile)
        when {
            KioskPrefs.isValidPin(prefs.pin) -> j.put("pin", hashPin(prefs.pin))
            isValidPinHash(prefs.pinHash) -> j.put("pin", prefs.pinHash)
        }
        j.put("orientation", prefs.orientation)
        j.put("lockTask", prefs.lockTask)
        j.put("home", prefs.homeByAdmin)
        j.put("camera", prefs.autoGrantCamera)
        j.put("autoUpdate", prefs.autoUpdate)
        j.put("updateUrl", prefs.updateUrl)
        j.put("nightly", if (prefs.nightlyEnabled) prefs.nightlyTime else "")
        j.put("idleRefreshMin", prefs.idleRefreshMin)
        j.put("wakeReloadMin", prefs.wakeReloadMin)
        j.put("reloadAttempts", prefs.reloadAttempts)
        j.put("softCleanAttempts", prefs.softCleanAttempts)
        j.put("autoFullWipe", prefs.autoFullWipe)
        j.put("escalationMin", prefs.escalationWindowMin)
        if (prefs.errorSelector.isNotBlank()) j.put("errorSelector", prefs.errorSelector)
        if (prefs.customCss.isNotBlank()) j.put("customCss", prefs.customCss)
        if (prefs.siteAdjustments) {
            j.put("style", if (prefs.enhancedLook) prefs.themeStyle else "uit")
            j.put("premiumVariant", prefs.premiumVariant)
            j.put("fit", prefs.fitToScreen)
            j.put("practiceBrand", prefs.practiceBrand)
            j.put("birthday", prefs.smartBirthday)
            j.put("welcomeNameMode", prefs.welcomeNameMode)
            if (prefs.welcomeNameText.isNotEmpty()) j.put("welcomeNameText", prefs.welcomeNameText)
            j.put("welcomeLocationMode", prefs.welcomeLocationMode)
            if (prefs.welcomeLocationText.isNotEmpty()) j.put("welcomeLocationText", prefs.welcomeLocationText)
            // For apps up to v1.2.2, which only know the on/off switch.
            j.put("welcomeName", prefs.welcomeNameMode != "hide")
            j.put("cultureGuard", prefs.cultureGuard)
            j.put("hideGender", JSONArray(prefs.hiddenGenders.toList()))
            j.put("hideSite", JSONArray(KioskPrefs.HIDE_SITE.filter { it in prefs.hiddenSite }))
            j.put("layout", JSONObject().put("tile", prefs.layoutTile).put("logo", prefs.layoutLogo)
                .put("buttons", prefs.layoutButtons).put("valign", prefs.layoutValign))
            j.put("background", JSONObject().put("color", prefs.bgColor).put("pattern", prefs.bgPattern))
            if (prefs.extraLanguages.isNotEmpty()) j.put("languages", JSONArray(prefs.extraLanguages))
            if (includeTexts) {
                if (prefs.namedTexts.isNotEmpty()) j.put("texts", JSONObject(prefs.namedTexts))
                if (prefs.namedTextsEn.isNotEmpty()) j.put("textsEn", JSONObject(prefs.namedTextsEn))
                if (prefs.textReplacements.isNotBlank()) j.put("replacements", prefs.textReplacements)
                if (prefs.textReplacementsEn.isNotBlank()) j.put("replacementsEn", prefs.textReplacementsEn)
                val lt = Languages.textsByLangJson(prefs.extraTexts)
                if (lt.length() > 0) j.put("langTexts", lt)
            }
        }
        if (prefs.configUrl.isNotBlank()) {
            j.put("configUrl", prefs.configUrl)
            j.put("configRefreshMin", prefs.configRefreshMin)
        }
        return j
    }

    // ------------------------------------------------------------------ import

    /**
     * Validates the whole document first and only then applies it, so a bad file changes nothing.
     * Missing keys keep their current value (an online file without configUrl stays active).
     */
    fun apply(ctx: Context, prefs: KioskPrefs, json: JSONObject, source: String): Result {
        val v = json.optInt("v", 0)
        if (v < 1) return Result(emptyList(), "Geen geldige kiosk-instellingen (versie ontbreekt)")
        if (v > VERSION) return Result(emptyList(), "Deze instellingen zijn voor een nieuwere versie van de app. Werk de app eerst bij.")

        val ops = mutableListOf<Pair<String, () -> Unit>>()
        fun err(msg: String) = Result(emptyList(), msg)

        json.optStr("url")?.let { u ->
            if (!KioskPrefs.isValidUrl(u)) return err("Ongeldig startadres (alleen https)")
            if (u != prefs.url) ops += "startadres ${android.net.Uri.parse(u).host}" to { prefs.url = u }
        }
        json.optStr("profile")?.let { p ->
            val np = KioskPrefs.normalizeProfile(p) ?: return err("Onbekend siteprofiel: $p")
            if (np != prefs.siteProfile) ops += "siteprofiel $np" to { prefs.siteProfile = np }
        }
        if (json.has("loginUser")) {
            val u = (json.opt("loginUser") as? String)?.trim() ?: return err("loginUser moet tekst zijn")
            if (!KioskPrefs.isValidLoginUser(u)) return err("Ongeldige gebruikersnaam voor inloggen")
            if (u != prefs.loginUser) ops += "gebruikersnaam voor inloggen" to { prefs.loginUser = u }
        }
        json.optStr("pin")?.let { h ->
            if (!isValidPinHash(h)) return err("Ongeldige PIN in de instellingen (alleen als hash toegestaan)")
            if (h != prefs.pinHash) ops += "beheer-PIN" to { prefs.pinHash = h }
        }
        json.optStr("updateUrl")?.let { u ->
            if (!KioskPrefs.isValidUpdateUrl(u)) return err("Ongeldig update-adres")
            if (u != prefs.updateUrl) ops += "update-adres" to { prefs.updateUrl = u }
        }
        json.optStr("configUrl")?.let { u ->
            if (u.isNotEmpty() && !KioskPrefs.isValidUrl(u)) return err("Ongeldig adres van het online instellingenbestand (alleen https)")
            if (u != prefs.configUrl) ops += (if (u.isEmpty()) "online instellingen uit" else "online instellingen ${android.net.Uri.parse(u).host}") to {
                prefs.configUrl = u; prefs.configLastHash = ""; prefs.configLastFetch = 0L
            }
        }
        json.optStr("nightly")?.let { n ->
            if (n.isNotEmpty() && !Regex("^([01]?\\d|2[0-3]):[0-5]\\d$").matches(n)) return err("Ongeldig tijdstip voor nachtelijk onderhoud")
            val on = n.isNotEmpty()
            if (on != prefs.nightlyEnabled || (on && n != prefs.nightlyTime)) ops += "nachtelijk onderhoud" to {
                prefs.nightlyEnabled = on; if (on) prefs.nightlyTime = n
            }
        }
        json.optStr("style")?.let { s ->
            if (s != "uit" && s !in KioskPrefs.THEME_STYLES) return err("Onbekende stijl: $s")
            val on = s != "uit"
            if (on != prefs.enhancedLook || (on && s != prefs.themeStyle)) ops += "stijl $s" to {
                prefs.enhancedLook = on; if (on) prefs.themeStyle = s
            }
        }
        if (json.has("orientation")) {
            val s = (json.opt("orientation") as? String)?.trim()?.lowercase()
            if (s == null || s !in KioskPrefs.ORIENTATIONS) return err("orientation moet auto, landscape of portrait zijn")
            if (s != prefs.orientation) ops += "schermstand ${KioskPrefs.orientationLabel(s).lowercase()}" to { prefs.orientation = s }
        }
        json.optStr("premiumVariant")?.let { s ->
            if (s !in KioskPrefs.PREMIUM_VARIANTS) return err("Onbekende Premium-variant: $s")
            if (s != prefs.premiumVariant) ops += "Premium-variant" to { prefs.premiumVariant = s; prefs.premiumAutoLite = false }
        }
        // Start screen: administration name and location, each "show" | "hide" | "custom" (+ text).
        // The older on/off key "welcomeName" only counts when the new key is absent.
        val nameMode = json.optStr("welcomeNameMode")
            ?: (json.opt("welcomeName") as? Boolean)?.let { if (it) "show" else "hide" }
        for ((key, mode, acc) in listOf(
            Triple("welcomeNameMode", nameMode, { prefs.welcomeNameMode } to { v: String -> prefs.welcomeNameMode = v }),
            Triple("welcomeLocationMode", json.optStr("welcomeLocationMode"), { prefs.welcomeLocationMode } to { v: String -> prefs.welcomeLocationMode = v }),
        )) {
            if (mode == null) continue
            if (mode !in KioskPrefs.WELCOME_MODES) return err("$key moet show, hide of custom zijn")
            if (mode != acc.first()) ops += key to { acc.second(mode) }
        }
        if (json.has("welcomeName") && json.opt("welcomeName") !is Boolean) return err("welcomeName moet true of false zijn")

        if (json.has("hideGender")) {
            val arr = json.optJSONArray("hideGender") ?: return err("hideGender moet een lijst zijn")
            val set = (0 until arr.length()).map { arr.optString(it) }.toSet()
            if (!KioskPrefs.GENDERS.keys.containsAll(set) || set.size >= KioskPrefs.GENDERS.size) return err("Ongeldige geslachtskeuzes")
            if (set != prefs.hiddenGenders) ops += "geslachtsvraag" to { prefs.hiddenGenders = set }
        }

        if (json.has("hideSite")) {
            val arr = json.optJSONArray("hideSite") ?: return err("hideSite moet een lijst zijn")
            val set = (0 until arr.length()).map { arr.optString(it) }.toSet()
            if (!KioskPrefs.HIDE_SITE.containsAll(set)) return err("Ongeldige onderdelen in hideSite")
            if (set != prefs.hiddenSite) ops += "verborgen onderdelen" to { prefs.hiddenSite = set }
        }

        if (json.has("layout")) {
            val o = json.optJSONObject("layout") ?: return err("layout moet een object zijn")
            for ((key, acc) in listOf<Pair<String, Pair<() -> Int, (Int) -> Unit>>>(
                "tile" to ({ prefs.layoutTile } to { v: Int -> prefs.layoutTile = v }),
                "logo" to ({ prefs.layoutLogo } to { v: Int -> prefs.layoutLogo = v }),
                "buttons" to ({ prefs.layoutButtons } to { v: Int -> prefs.layoutButtons = v }),
            )) {
                if (!o.has(key)) continue
                val n = (o.opt(key) as? Number)?.toInt() ?: return err("layout.$key moet een getal zijn")
                if (n !in KioskPrefs.LAYOUT_RANGE) return err("layout.$key moet tussen ${KioskPrefs.LAYOUT_RANGE.first} en ${KioskPrefs.LAYOUT_RANGE.last} liggen")
                if (n != acc.first()) ops += "indeling $key" to { acc.second(n) }
            }
            if (o.has("valign")) {
                val s = o.opt("valign") as? String
                if (s !in KioskPrefs.VALIGNS) return err("layout.valign moet top, center of bottom zijn")
                if (s != prefs.layoutValign) ops += "indeling positie" to { prefs.layoutValign = s!! }
            }
        }
        if (json.has("background")) {
            val o = json.optJSONObject("background") ?: return err("background moet een object zijn")
            if (o.has("color")) {
                val s = o.opt("color") as? String
                if (s == null || !KioskPrefs.isBgColor(s)) return err("background.color moet leeg, \"brand\" of #rrggbb zijn")
                if (s != prefs.bgColor) ops += "achtergrondkleur" to { prefs.bgColor = s }
            }
            if (o.has("pattern")) {
                val s = o.opt("pattern") as? String
                if (s !in KioskPrefs.BG_PATTERNS) return err("Onbekend achtergrondpatroon")
                if (s != prefs.bgPattern) ops += "achtergrondpatroon" to { prefs.bgPattern = s!! }
            }
        }

        // Home screen needs Android's own confirmation on the tablet, so only from an import someone
        // is standing next to (QR code, file, wizard), never from the online settings file.
        if (json.has("home") && source != "online") {
            val b = json.opt("home") as? Boolean ?: return err("home moet true of false zijn")
            if (b != prefs.homeByAdmin || prefs.homeWanted != null) ops += (if (b) "als startscherm" else "niet als startscherm") to { prefs.homeWanted = b }
        }

        val bools = listOf<Triple<String, () -> Boolean, (Boolean) -> Unit>>(
            Triple("lockTask", { prefs.lockTask }, { prefs.lockTask = it }),
            Triple("camera", { prefs.autoGrantCamera }, { prefs.autoGrantCamera = it }),
            Triple("autoUpdate", { prefs.autoUpdate }, { prefs.autoUpdate = it }),
            Triple("fit", { prefs.fitToScreen }, { prefs.fitToScreen = it }),
            Triple("practiceBrand", { prefs.practiceBrand }, { prefs.practiceBrand = it }),
            Triple("birthday", { prefs.smartBirthday }, { prefs.smartBirthday = it }),
            Triple("cultureGuard", { prefs.cultureGuard }, { prefs.cultureGuard = it }),
            Triple("original", { prefs.originalSite }, { prefs.originalSite = it }),
            Triple("autoFullWipe", { prefs.autoFullWipe }, { prefs.autoFullWipe = it }),
        )
        for ((key, get, set) in bools) {
            if (!json.has(key)) continue
            val b = json.opt(key) as? Boolean ?: return err("$key moet true of false zijn")
            if (b != get()) ops += key to { set(b) }
        }
        val ints = listOf<Triple<String, IntRange, Pair<() -> Int, (Int) -> Unit>>>(
            Triple("idleRefreshMin", 0..1440, { prefs.idleRefreshMin } to { v: Int -> prefs.idleRefreshMin = v }),
            Triple("wakeReloadMin", 0..1440, { prefs.wakeReloadMin } to { v: Int -> prefs.wakeReloadMin = v }),
            Triple("reloadAttempts", 0..10, { prefs.reloadAttempts } to { v: Int -> prefs.reloadAttempts = v }),
            Triple("softCleanAttempts", 0..10, { prefs.softCleanAttempts } to { v: Int -> prefs.softCleanAttempts = v }),
            Triple("escalationMin", 1..1440, { prefs.escalationWindowMin } to { v: Int -> prefs.escalationWindowMin = v }),
            Triple("configRefreshMin", 15..10080, { prefs.configRefreshMin } to { v: Int -> prefs.configRefreshMin = v }),
        )
        for ((key, range, acc) in ints) {
            if (!json.has(key)) continue
            val n = (json.opt(key) as? Number)?.toInt() ?: return err("$key moet een getal zijn")
            if (n !in range) return err("$key moet tussen ${range.first} en ${range.last} liggen")
            if (n != acc.first()) ops += key to { acc.second(n) }
        }
        val strings = listOf<Triple<String, () -> String, (String) -> Unit>>(
            Triple("name", { prefs.configName }, { prefs.configName = it }),
            Triple("errorSelector", { prefs.errorSelector }, { prefs.errorSelector = it }),
            Triple("customCss", { prefs.customCss }, { prefs.customCss = it }),
            Triple("replacements", { prefs.textReplacements }, { prefs.textReplacements = it }),
            Triple("replacementsEn", { prefs.textReplacementsEn }, { prefs.textReplacementsEn = it }),
            Triple("welcomeNameText", { prefs.welcomeNameText }, { prefs.welcomeNameText = it }),
            Triple("welcomeLocationText", { prefs.welcomeLocationText }, { prefs.welcomeLocationText = it }),
        )
        for ((key, get, set) in strings) {
            if (!json.has(key)) continue
            val s = json.opt(key) as? String ?: return err("$key moet tekst zijn")
            if (s.length > 100_000) return err("$key is te lang")
            if (s != get()) ops += key to { set(s) }
        }
        val known = SiteTexts.ENTRIES.map { it.key }.toSet()
        for ((key, get, set) in listOf<Triple<String, () -> Map<String, String>, (Map<String, String>) -> Unit>>(
            Triple("texts", { prefs.namedTexts }, { prefs.namedTexts = it }),
            Triple("textsEn", { prefs.namedTextsEn }, { prefs.namedTextsEn = it }),
        )) {
            if (!json.has(key)) continue
            val o = json.optJSONObject(key) ?: return err("$key moet een object zijn")
            val keys = if (key == "textsEn") known + Languages.NAME + Languages.LOCATION else known
            val m = o.keys().asSequence().filter { it in keys }.associateWith { o.optString(it).trim() }.filterValues { it.isNotEmpty() }
            if (m != get()) ops += key to { set(m) }
        }
        if (json.has("languages")) {
            val arr = json.optJSONArray("languages") ?: return err("languages moet een lijst zijn")
            val raw = (0 until arr.length()).map { arr.optString(it) }
            val codes = Languages.cleanCodes(raw)
            if (codes.size != raw.size) return err("Ongeldige talenlijst (taalcodes zoals \"de\", geen nl/en, hoogstens ${Languages.MAX})")
            if (codes != prefs.extraLanguages) ops += "talen" to { prefs.extraLanguages = codes }
        }
        if (json.has("langTexts")) {
            val o = json.optJSONObject("langTexts") ?: return err("langTexts moet een object zijn")
            val m = Languages.parseTextsByLang(o)
            if (m != prefs.extraTexts) ops += "teksten extra talen" to { prefs.extraTexts = m }
        }

        ops.forEach { it.second() }
        if (ops.isNotEmpty()) {
            prefs.recoveryStep = 0
            RecoveryLog(ctx).add("Instellingen geïmporteerd ($source): " + ops.joinToString(", ") { it.first }.take(300))
        }
        return Result(ops.map { it.first })
    }

    private fun JSONObject.optStr(key: String): String? =
        if (has(key) && !isNull(key)) (opt(key) as? String)?.trim() else null

    // ------------------------------------------------------------------ PIN hash

    fun hashPin(pin: String, iterations: Int = PIN_ITERATIONS): String {
        val salt = ByteArray(16).also { SecureRandom().nextBytes(it) }
        val hash = pbkdf2(pin.toByteArray(), salt, iterations)
        return "pbkdf2-sha256\$" + iterations + "\$" + Base64.encodeToString(salt, Base64.NO_WRAP) + "\$" + hex(hash)
    }

    fun isValidPinHash(h: String): Boolean {
        val p = h.split('$')
        if (p.size != 4 || p[0] != "pbkdf2-sha256") return false
        val it = p[1].toIntOrNull() ?: return false
        if (it !in 1_000..1_000_000) return false
        val salt = try { Base64.decode(p[2], Base64.DEFAULT) } catch (_: Exception) { return false }
        return salt.size >= 8 && Regex("^[0-9a-f]{64}$").matches(p[3])
    }

    fun verifyPin(pin: String, h: String): Boolean {
        if (!isValidPinHash(h) || pin.isEmpty()) return false
        val p = h.split('$')
        val actual = hex(pbkdf2(pin.toByteArray(), Base64.decode(p[2], Base64.DEFAULT), p[1].toInt()))
        return MessageDigest.isEqual(actual.toByteArray(), p[3].toByteArray())
    }

    /** PBKDF2-HMAC-SHA256, one 32-byte block (PBKDF2WithHmacSHA256 is missing before Android 8). */
    private fun pbkdf2(password: ByteArray, salt: ByteArray, iterations: Int): ByteArray {
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(if (password.isEmpty()) byteArrayOf(0) else password, "HmacSHA256"))
        mac.update(salt)
        mac.update(byteArrayOf(0, 0, 0, 1))
        var u = mac.doFinal()
        val out = u.copyOf()
        repeat(iterations - 1) {
            u = mac.doFinal(u)
            for (i in out.indices) out[i] = (out[i].toInt() xor u[i].toInt()).toByte()
        }
        return out
    }

    fun sha256(s: String): String = hex(MessageDigest.getInstance("SHA-256").digest(s.toByteArray()))

    private fun hex(b: ByteArray) = b.joinToString("") { "%02x".format(it) }
}
