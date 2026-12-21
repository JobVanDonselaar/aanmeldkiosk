package nl.aanmeldkiosk

import android.content.Context
import android.content.SharedPreferences

/** All user-configurable kiosk settings, persisted in SharedPreferences. */
class KioskPrefs(context: Context) {
    private val sp: SharedPreferences =
        context.applicationContext.getSharedPreferences("kiosk", Context.MODE_PRIVATE)

    init {
        // v1.5.0: without a setup QR code the kiosk shows the site unchanged ([enhancedLook] defaults
        // to off). Tablets set up before that may rely on the old default (on): write it out once so
        // they keep their look after the update. A fresh install is not configured yet and skips this.
        if (!sp.getBoolean("lookDefaultMigrated", false)) {
            val e = sp.edit().putBoolean("lookDefaultMigrated", true)
            if (!sp.contains("enhancedLook") && isValidUrl(sp.getString("url", "") ?: "")) e.putBoolean("enhancedLook", true)
            e.apply()
        }
    }

    /**
     * Start URL; can be changed via the admin menu, a setup QR/link or managed config. Without one
     * the kiosk shows the check-in site ([DEFAULT_URL], stored as empty and never shown in the UI).
     */
    var url: String
        get() = (sp.getString("url", "") ?: "").ifEmpty { DEFAULT_URL }
        set(v) = sp.edit().putString("url", if (v == DEFAULT_URL) "" else v).apply()

    /** True when the kiosk uses the built-in check-in site (no own start URL). */
    val usesDefaultUrl: Boolean
        get() = url == DEFAULT_URL

    /** Admin PIN; empty until configured (or when only [pinHash] is known, after a QR import). */
    var pin: String
        get() = sp.getString("pin", "") ?: ""
        set(v) = sp.edit().putString("pin", v).putString("pinHash", "").apply()

    /** Admin PIN as PBKDF2 hash (from a setup QR code / online settings file); see [KioskConfig]. */
    var pinHash: String
        get() = sp.getString("pinHash", "") ?: ""
        set(v) = sp.edit().putString("pinHash", v).putString("pin", "").apply()

    val hasPin: Boolean
        get() = isValidPin(pin) || KioskConfig.isValidPinHash(pinHash)


    /**
     * Site profile: which site-specific adjustments are allowed. [PROFILE_SITE] = all adjustments for
     * a Blazor check-in site (styles, texts, birth-date input, gender filter, language-error
     * prevention, site menu); [PROFILE_NONE] = a plain kiosk browser (only own CSS and the generic
     * parts). Default: [PROFILE_SITE] for the built-in check-in site (its look stays original until a
     * setup QR code turns [enhancedLook] on), [PROFILE_NONE] for an own start URL.
     * The old id [PROFILE_LEGACY] is converted silently.
     */
    var siteProfile: String
        get() = normalizeProfile(sp.getString("siteProfile", null)) ?: if (usesDefaultUrl) PROFILE_SITE else PROFILE_NONE
        set(v) = sp.edit().putString("siteProfile", normalizeProfile(v) ?: PROFILE_NONE).apply()

    /** True when the site adjustments are active (profile [PROFILE_SITE]). */
    val siteAdjustments: Boolean
        get() = siteProfile == PROFILE_SITE

    /** Online settings file (https) that is fetched periodically; empty = off. */
    var configUrl: String
        get() = sp.getString("configUrl", "") ?: ""
        set(v) = sp.edit().putString("configUrl", v).apply()

    var configRefreshMin: Int
        get() = sp.getInt("configRefreshMin", 60)
        set(v) = sp.edit().putInt("configRefreshMin", v).apply()

    var configLastFetch: Long
        get() = sp.getLong("configLastFetch", 0L)
        set(v) = sp.edit().putLong("configLastFetch", v).apply()

    /** Fingerprint of the last applied online settings file (only changes are applied again). */
    var configLastHash: String
        get() = sp.getString("configLastHash", "") ?: ""
        set(v) = sp.edit().putString("configLastHash", v).apply()

    /** Name from the last imported configuration (shown in Info), e.g. "Wachtkamer 1". */
    var configName: String
        get() = sp.getString("configName", "") ?: ""
        set(v) = sp.edit().putString("configName", v).apply()

    /** Extra CSS selector(s) for an error overlay; the page is recovered when a match is visible. */
    var errorSelector: String
        get() = sp.getString("errorSelector", "") ?: ""
        set(v) = sp.edit().putString("errorSelector", v).apply()

    var lockTask: Boolean
        get() = sp.getBoolean("lockTask", true)
        set(v) = sp.edit().putBoolean("lockTask", v).apply()

    /** Step 1: number of plain reloads before escalating. */
    var reloadAttempts: Int
        get() = sp.getInt("reloadAttempts", 1)
        set(v) = sp.edit().putInt("reloadAttempts", v).apply()

    /** Step 2: number of "cache + sessionStorage" cleans before escalating. */
    var softCleanAttempts: Int
        get() = sp.getInt("softCleanAttempts", 2)
        set(v) = sp.edit().putInt("softCleanAttempts", v).apply()

    /** Step 3: allow automatically wiping the site's data (Microsoft login cookies are kept). */
    var autoFullWipe: Boolean
        get() = sp.getBoolean("autoFullWipe", true)
        set(v) = sp.edit().putBoolean("autoFullWipe", v).apply()

    /** An error within this many minutes after the previous recovery escalates to the next step. */
    var escalationWindowMin: Int
        get() = sp.getInt("escalationWindowMin", 10)
        set(v) = sp.edit().putInt("escalationWindowMin", v).apply()

    var nightlyEnabled: Boolean
        get() = sp.getBoolean("nightlyEnabled", true)
        set(v) = sp.edit().putBoolean("nightlyEnabled", v).apply()

    /** Nightly cache-clean time as "HH:mm". */
    var nightlyTime: String
        get() = sp.getString("nightlyTime", "03:00") ?: "03:00"
        set(v) = sp.edit().putString("nightlyTime", v).apply()

    var nightlyLastDate: String
        get() = sp.getString("nightlyLastDate", "") ?: ""
        set(v) = sp.edit().putString("nightlyLastDate", v).apply()

    /** Reload when the app returns to foreground after this many minutes away (0 = off). */
    var wakeReloadMin: Int
        get() = sp.getInt("wakeReloadMin", 30)
        set(v) = sp.edit().putInt("wakeReloadMin", v).apply()

    /** Reload the start screen after this many minutes without touch (0 = off, the default since v1.2.4). */
    var idleRefreshMin: Int
        get() {
            // Up to v1.2.3 the default was 45 and saving the settings stored it: treat that old default as off.
            if (!sp.getBoolean("idleDefaultV124", false)) {
                val e = sp.edit().putBoolean("idleDefaultV124", true)
                if (sp.getInt("idleRefreshMin", 0) == 45) e.putInt("idleRefreshMin", 0)
                e.apply()
            }
            return sp.getInt("idleRefreshMin", 0)
        }
        set(v) = sp.edit().putInt("idleRefreshMin", v).putBoolean("idleDefaultV124", true).apply()

    /**
     * Emergency switch "Originele site tonen": inject nothing into the page (no theme, texts,
     * birth-date input, gender filter, keyboard help or site-menu button). Other settings are kept.
     */
    var originalSite: Boolean
        get() = sp.getBoolean("originalSite", false)
        set(v) = sp.edit().putBoolean("originalSite", v).apply()

    /** "Extra robuuste werking" (culture guard): prevents the site's crash after choosing English (a fix, not cosmetic). */
    var cultureGuard: Boolean
        get() = sp.getBoolean("cultureGuard", true)
        set(v) = sp.edit().putBoolean("cultureGuard", v).apply()

    /** Last "site seems changed" message from the page scripts (empty = none). */
    var siteWarning: String
        get() = sp.getString("siteWarning", "") ?: ""
        set(v) = sp.edit().putString("siteWarning", v).apply()

    /**
     * Automatic fallback: the site was clearly changed (expected elements missing on repeated
     * visits), so adjustments are off since this moment (0 = not active). Retried at the next
     * app start and at the nightly maintenance.
     */
    var autoOriginalSince: Long
        get() = sp.getLong("autoOriginalSince", 0L)
        set(v) = sp.edit().putLong("autoOriginalSince", v).apply()

    /** Recognised build of the site (hash from its Blazor boot configuration) and when it last changed. */
    var siteBuild: String
        get() = sp.getString("siteBuild", "") ?: ""
        set(v) = sp.edit().putString("siteBuild", v).apply()
    var siteBuildSince: Long
        get() = sp.getLong("siteBuildSince", 0L)
        set(v) = sp.edit().putLong("siteBuildSince", v).apply()
    var siteBuildChangedAt: Long
        get() = sp.getLong("siteBuildChangedAt", 0L)
        set(v) = sp.edit().putLong("siteBuildChangedAt", v).apply()

    /** Set by "Kiosk verlaten"; the next start of the app restores lock task and home screen. */
    var kioskLeft: Boolean
        get() = sp.getBoolean("kioskLeft", false)
        set(v) = sp.edit().putBoolean("kioskLeft", v).apply()

    var autoGrantCamera: Boolean
        get() = sp.getBoolean("autoGrantCamera", true)
        set(v) = sp.edit().putBoolean("autoGrantCamera", v).apply()

    /** Update manifest URL (or GitHub Releases API URL); empty = updates off. */
    var updateUrl: String
        get() = sp.getString("updateUrl", DEFAULT_UPDATE_URL) ?: DEFAULT_UPDATE_URL
        set(v) = sp.edit().putString("updateUrl", v).apply()

    /** The background update check only runs after this many minutes without touches. */
    var updateIdleMin: Int
        get() = sp.getInt("updateIdleMin", 15)
        set(v) = sp.edit().putInt("updateIdleMin", v).apply()

    var updateLastCheck: Long
        get() = sp.getLong("updateLastCheck", 0L)
        set(v) = sp.edit().putLong("updateLastCheck", v).apply()

    /** Time of the last update check that ran in the night window (see MainActivity.maybeAutoUpdate). */
    var updateLastNightCheck: Long
        get() = sp.getLong("updateLastNightCheck", 0L)
        set(v) = sp.edit().putLong("updateLastNightCheck", v).apply()

    /** Newer version found by the background check; shown only in the admin menu. */
    var updateAvailable: String
        get() = sp.getString("updateAvailable", "") ?: ""
        set(v) = sp.edit().putString("updateAvailable", v).apply()

    var updateAvailableCode: Long
        get() = sp.getLong("updateAvailableCode", 0L)
        set(v) = sp.edit().putLong("updateAvailableCode", v).apply()

    // Recovery state (persisted so a crash loop still escalates).
    var recoveryStep: Int
        get() = sp.getInt("recoveryStep", 0)
        set(v) = sp.edit().putInt("recoveryStep", v).apply()

    /** Without device owner: admin chose (behind the PIN) to use the kiosk as home screen. */
    /**
     * "Als startscherm instellen" from a setup QR code or settings file (key `home`), not yet carried
     * out: the wizard takes it as its choice, an admin import in the kiosk offers Android's home
     * chooser right away. Consumed (set to null) once acted on, so a later import without `home`
     * changes nothing. Null = no wish.
     */
    var homeWanted: Boolean?
        get() = if (sp.contains("homeWanted")) sp.getBoolean("homeWanted", true) else null
        set(v) = sp.edit().apply { if (v == null) remove("homeWanted") else putBoolean("homeWanted", v) }.apply()

    /** The first-start question "Kiosk als startscherm?" has been shown (once per install). */
    var homeOffered: Boolean
        get() = sp.getBoolean("homeOffered", false)
        set(v) = sp.edit().putBoolean("homeOffered", v).apply()

    var homeByAdmin: Boolean
        get() = sp.getBoolean("homeByAdmin", false)
        set(v) = sp.edit().putBoolean("homeByAdmin", v).apply()

    var lastSiteRestoreAt: Long
        get() = sp.getLong("lastSiteRestoreAt", 0L)
        set(v) = sp.edit().putLong("lastSiteRestoreAt", v).apply()

    var lastRecoveryAt: Long
        get() = sp.getLong("lastRecoveryAt", 0L)
        set(v) = sp.edit().putLong("lastRecoveryAt", v).apply()

    /**
     * "Verbeterde weergave": inject the kiosk theme CSS into the site. Off by default (the site as it
     * is); only switched on by a setup QR code, settings file or managed config, not in the app.
     */
    var enhancedLook: Boolean
        get() = sp.getBoolean("enhancedLook", false)
        set(v) = sp.edit().putBoolean("enhancedLook", v).apply()

    /** Theme variant: one of [THEME_STYLES]. */
    var themeStyle: String
        get() = (sp.getString("themeStyle", THEME_STYLES[0]) ?: THEME_STYLES[0]).takeIf { it in THEME_STYLES } ?: THEME_STYLES[0]
        set(v) = sp.edit().putString("themeStyle", v).apply()

    /** Screen orientation: "auto" (follow the tablet), "landscape" or "portrait". */
    var orientation: String
        get() = (sp.getString("orientation", "auto") ?: "auto").takeIf { it in ORIENTATIONS } ?: "auto"
        set(v) = sp.edit().putString("orientation", if (v in ORIENTATIONS) v else "auto").apply()

    var premiumVariant: String
        get() = (sp.getString("premiumVariant", "auto") ?: "auto").takeIf { it in PREMIUM_VARIANTS } ?: "auto"
        set(v) = sp.edit().putString("premiumVariant", v).apply()

    /**
     * "Logo en kleur van de praktijk volgen": the theme uses the practice's own logo and colours
     * (set in the site's own settings page). Off = the kiosk's standard blue and no logo.
     */
    var practiceBrand: Boolean
        get() = sp.getBoolean("practiceBrand", true)
        set(v) = sp.edit().putBoolean("practiceBrand", v).apply()

    /** Layout of the themed screens: size in percent per part (100 = theme default) and vertical position. */
    var layoutTile: Int
        get() = sp.getInt("layoutTile", 100).coerceIn(LAYOUT_RANGE)
        set(v) = sp.edit().putInt("layoutTile", v.coerceIn(LAYOUT_RANGE)).apply()

    var layoutLogo: Int
        get() = sp.getInt("layoutLogo", 100).coerceIn(LAYOUT_RANGE)
        set(v) = sp.edit().putInt("layoutLogo", v.coerceIn(LAYOUT_RANGE)).apply()

    var layoutButtons: Int
        get() = sp.getInt("layoutButtons", 100).coerceIn(LAYOUT_RANGE)
        set(v) = sp.edit().putInt("layoutButtons", v.coerceIn(LAYOUT_RANGE)).apply()

    var layoutValign: String
        get() = sp.getString("layoutValign", "center")?.takeIf { it in VALIGNS } ?: "center"
        set(v) = sp.edit().putString("layoutValign", v.takeIf { it in VALIGNS } ?: "center").apply()

    /** Background: "" = theme default, "brand" = soft practice colour, or "#rrggbb"; plus a pattern. */
    var bgColor: String
        get() = sp.getString("bgColor", "")?.takeIf { isBgColor(it) } ?: ""
        set(v) = sp.edit().putString("bgColor", v.takeIf { isBgColor(it) } ?: "").apply()

    var bgPattern: String
        get() = sp.getString("bgPattern", "none")?.takeIf { it in BG_PATTERNS } ?: "none"
        set(v) = sp.edit().putString("bgPattern", v.takeIf { it in BG_PATTERNS } ?: "none").apply()

    /** Last practice logo (base64 PNG/JPEG) and main colour seen on the site, for the kiosk's own screens. */
    var practiceLogo: String
        get() = sp.getString("practiceLogo", "") ?: ""
        set(v) = sp.edit().putString("practiceLogo", v).apply()

    var practiceColor: String
        get() = sp.getString("practiceColor", "") ?: ""
        set(v) = sp.edit().putString("practiceColor", v).apply()

    /** Set when the page measured a slow render with Premium (auto mode switches to light). */
    var premiumAutoLite: Boolean
        get() = sp.getBoolean("premiumAutoLite", false)
        set(v) = sp.edit().putBoolean("premiumAutoLite", v).apply()

    /** Admin CSS appended after the theme (also when the theme is off). */
    var customCss: String
        get() = sp.getString("customCss", "") ?: ""
        set(v) = sp.edit().putString("customCss", v).apply()

    /** Free replacement list, one "oud => nieuw" per line. */
    var textReplacements: String
        get() = sp.getString("textReplacements", "") ?: ""
        set(v) = sp.edit().putString("textReplacements", v).apply()

    /** Named text settings (key from [SiteTexts]) → replacement; empty = site text unchanged. */
    var namedTexts: Map<String, String>
        get() = textMap("namedTexts")
        set(v) = putTextMap("namedTexts", v)

    /** Same as [namedTexts], for the English version of the site. */
    var namedTextsEn: Map<String, String>
        get() = textMap("namedTextsEn")
        set(v) = putTextMap("namedTextsEn", v)

    /** Free replacement list for the English version of the site. */
    var textReplacementsEn: String
        get() = sp.getString("textReplacementsEn", "") ?: ""
        set(v) = sp.edit().putString("textReplacementsEn", v).apply()

    /** Language last shown on the texts screen ("nl" or "en"). */
    var textsLang: String
        get() = sp.getString("textsLang", "nl") ?: "nl"
        set(v) = sp.edit().putString("textsLang", v).apply()

    /** Extra kiosk languages (codes, e.g. "de") shown as flags next to NL/EN; see [Languages]. */
    var extraLanguages: List<String>
        get() = Languages.cleanCodes((sp.getString("extraLanguages", "") ?: "").split(','))
        set(v) = sp.edit().putString("extraLanguages", Languages.cleanCodes(v).joinToString(",")).apply()

    /** Own texts per extra language: code → (key from [SiteTexts], or "name"/"location") → text. */
    var extraTexts: Map<String, Map<String, String>>
        get() = Languages.parseTextsByLang(sp.getString("extraTexts", "{}") ?: "{}")
        set(v) = sp.edit().putString("extraTexts", Languages.textsByLangJson(v).toString()).apply()

    private fun textMap(key: String): Map<String, String> {
        val json = try { org.json.JSONObject(sp.getString(key, "{}") ?: "{}") } catch (_: Exception) { org.json.JSONObject() }
        return json.keys().asSequence().associateWith { json.optString(it) }.filterValues { it.isNotBlank() }
    }

    private fun putTextMap(key: String, v: Map<String, String>) =
        sp.edit().putString(key, org.json.JSONObject(v.filterValues { it.isNotBlank() }).toString()).apply()

    /** "Controleren op updates": background checks (never an install) and the update offer when the admin opens the menu. */
    var autoUpdate: Boolean
        get() = sp.getBoolean("autoUpdate", true)
        set(v) = sp.edit().putBoolean("autoUpdate", v).apply()

    /** Smart birth-date input (dd mm jj) on the check-in birthday screen. */
    var smartBirthday: Boolean
        get() = sp.getBoolean("smartBirthday", true)
        set(v) = sp.edit().putBoolean("smartBirthday", v).apply()

    /**
     * Administration name after the welcome text: "show" (as the site renders it), "hide" or "custom"
     * ([welcomeNameText]). Without an explicit choice the v1.2.2 switch is honoured: it hid the
     * name whenever an own welcome text was set.
     */
    var welcomeNameMode: String
        get() = sp.getString("welcomeNameMode", null)?.takeIf { it in WELCOME_MODES }
            ?: if (sp.contains("welcomeName")) (if (sp.getBoolean("welcomeName", true)) "show" else "hide")
            else if (namedTexts["welcome"] != null || namedTextsEn["welcome"] != null) "hide" else "show"
        set(v) = sp.edit().putString("welcomeNameMode", v.takeIf { it in WELCOME_MODES } ?: "show").apply()

    var welcomeNameText: String
        get() = sp.getString("welcomeNameText", "") ?: ""
        set(v) = sp.edit().putString("welcomeNameText", v.trim()).apply()

    /** Location line below the welcome text (e.g. the place name): same modes as [welcomeNameMode]. */
    var welcomeLocationMode: String
        get() = sp.getString("welcomeLocationMode", "show")?.takeIf { it in WELCOME_MODES } ?: "show"
        set(v) = sp.edit().putString("welcomeLocationMode", v.takeIf { it in WELCOME_MODES } ?: "show").apply()

    var welcomeLocationText: String
        get() = sp.getString("welcomeLocationText", "") ?: ""
        set(v) = sp.edit().putString("welcomeLocationText", v.trim()).apply()

    /** User name pre-filled on the Microsoft sign-in page. Passwords are never stored. */
    var loginUser: String
        get() = sp.getString("loginUser", "") ?: ""
        set(v) = sp.edit().putString("loginUser", v.trim()).apply()

    /** What the site itself last showed as administration name and location (for the settings screen). */
    var siteWelcomeName: String
        get() = sp.getString("siteWelcomeName", "") ?: ""
        set(v) = sp.edit().putString("siteWelcomeName", v).apply()

    var siteWelcomeLocation: String
        get() = sp.getString("siteWelcomeLocation", "") ?: ""
        set(v) = sp.edit().putString("siteWelcomeLocation", v).apply()

    /** "Passend maken": shrink the page when it doesn't fit the screen (small/720p tablets). */
    var fitToScreen: Boolean
        get() = sp.getBoolean("fitToScreen", true)
        set(v) = sp.edit().putBoolean("fitToScreen", v).apply()

    /** Gender options hidden on the check-in screen (keys from [GENDERS]); never all of them. */
    var hiddenGenders: Set<String>
        get() = (sp.getStringSet("hiddenGenders", emptySet()) ?: emptySet()).filter { it in GENDERS }.toSet()
            .let { if (it.size >= GENDERS.size) emptySet() else it }
        set(v) = sp.edit().putStringSet("hiddenGenders", v.filter { it in GENDERS }.toSet()
            .let { if (it.size >= GENDERS.size) emptySet() else it }).apply()

    /** Parts of the check-in site hidden on the tablet (keys from [HIDE_SITE]): QR button, appointment time/doctor/room, contact details. */
    var hiddenSite: Set<String>
        get() = (sp.getStringSet("hiddenSite", emptySet()) ?: emptySet()).filter { it in HIDE_SITE }.toSet()
        set(v) = sp.edit().putStringSet("hiddenSite", v.filter { it in HIDE_SITE }.toSet()).apply()

    companion object {
        val HIDE_SITE = listOf("qr", "time", "doctor", "room", "contact")
        const val PROFILE_SITE = "blazor-aanmelden"
        /** Earlier id of [PROFILE_SITE]; still accepted on import and in managed config. */
        const val PROFILE_LEGACY = "aanmeldfunctie"
        const val PROFILE_NONE = "geen"
        /** The check-in site shown on first start; technical only, never shown in the app's texts. */
        const val DEFAULT_URL = "https://aanmeldfunctie.exquise.nl/"

        /** Maps the legacy id to the current one; null for an unknown value. */
        fun normalizeProfile(p: String?): String? = when (p?.trim()?.lowercase()) {
            PROFILE_SITE, PROFILE_LEGACY -> PROFILE_SITE
            PROFILE_NONE -> PROFILE_NONE
            else -> null
        }

        /** Theme variants in assets/theme/; the first is the default. */
        val THEME_STYLES = listOf("premium", "modern", "contrast", "compact")
        /** Premium variants: automatic (fallback by WebView/RAM/speed), always full, always light. */
        val PREMIUM_VARIANTS = listOf("auto", "full", "lite")
        val ORIENTATIONS = listOf("auto", "landscape", "portrait")
        val ORIENTATION_LABELS = listOf("Automatisch", "Liggend", "Staand")
        fun orientationLabel(v: String) = ORIENTATION_LABELS[ORIENTATIONS.indexOf(v).coerceAtLeast(0)]

        /** Applies [value] to [activity] right away (180° rotation stays allowed; auto = follow the tablet). */
        fun applyOrientation(activity: android.app.Activity, value: String) {
            activity.requestedOrientation = when (value) {
                "landscape" -> android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                "portrait" -> android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
                else -> android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
            }
        }
        val WELCOME_MODES = listOf("show", "hide", "custom")
        val LAYOUT_RANGE = 60..160
        val VALIGNS = listOf("top", "center", "bottom")
        val BG_PATTERNS = listOf("none", "dots", "grid", "stripes", "waves", "shapes", "glow")
        fun isBgColor(s: String) = s == "" || s == "brand" || Regex("^#[0-9a-fA-F]{6}$").matches(s)

        /** Gender options on the site's check-in screen, in site order, with their labels. */
        val GENDERS = linkedMapOf("vrouw" to "Vrouw", "nonbinair" to "Non-binair", "man" to "Man")

        /** Default update source; empty string disables updates. */
        val DEFAULT_UPDATE_URL: String =
            "https://github.com/JobVanDonselaar/aanmeldkiosk/releases/latest/download/version.json"

        /** Empty (= off) or a valid https URL. */
        fun isValidUpdateUrl(url: String) = url.isEmpty() || isValidUrl(url)

        /** Empty (off) or a single word such as name@organisatie.nl; never contains a password. */
        fun isValidLoginUser(s: String): Boolean = s.length <= 256 && s.none { it.isWhitespace() || it.isISOControl() }

        /** Typed input: trims and adds "https://" when no scheme was typed (http:// stays, and is rejected). */
        fun normalizeUrl(s: String): String {
            val t = s.trim()
            return if (t.isEmpty() || t.contains("://")) t else "https://$t"
        }

        fun isValidUrl(url: String): Boolean {
            val uri = try {
                android.net.Uri.parse(url.trim())
            } catch (e: Exception) {
                return false
            }
            return uri.scheme.equals("https", ignoreCase = true) && !uri.host.isNullOrBlank() && !url.contains(' ')
        }

        fun isValidPin(pin: String) = pin.length in 4..12 && pin.all { it.isDigit() }

        /** scheme://host[:port] used to match permission requests to the configured site. */
        fun originOf(url: String): String? {
            val uri = android.net.Uri.parse(url)
            val scheme = uri.scheme?.lowercase() ?: return null
            val host = uri.host?.lowercase() ?: return null
            val port = if (uri.port == -1 || uri.port == 443 && scheme == "https") "" else ":${uri.port}"
            return "$scheme://$host$port"
        }
    }
}
