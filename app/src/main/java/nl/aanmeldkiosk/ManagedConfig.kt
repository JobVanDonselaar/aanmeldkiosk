package nl.aanmeldkiosk

import android.content.Context
import android.content.RestrictionsManager

/**
 * Reads Android managed configurations (Managed Google Play / MDM). Values set by the
 * administrator override local settings.
 */
object ManagedConfig {
    /** Returns true if anything changed. */
    fun apply(ctx: Context, prefs: KioskPrefs): Boolean {
        val rm = ctx.getSystemService(Context.RESTRICTIONS_SERVICE) as? RestrictionsManager ?: return false
        val r = try {
            rm.applicationRestrictions
        } catch (e: Exception) {
            return false
        }
        if (r == null || r.isEmpty) return false
        var changed = false

        r.getString("start_url")?.trim()?.let {
            if (KioskPrefs.isValidUrl(it) && it != prefs.url) { prefs.url = it; changed = true }
        }
        r.getString("admin_pin")?.trim()?.let {
            if (KioskPrefs.isValidPin(it) && it != prefs.pin) { prefs.pin = it; changed = true }
        }
        r.getString("site_profile")?.let { raw ->
            val it = KioskPrefs.normalizeProfile(raw)
            if (it != null && it != prefs.siteProfile) { prefs.siteProfile = it; changed = true }
        }
        r.getString("config_url")?.trim()?.let {
            if ((it.isEmpty() || KioskPrefs.isValidUrl(it)) && it != prefs.configUrl) {
                prefs.configUrl = it; prefs.configLastHash = ""; prefs.configLastFetch = 0L; changed = true
            }
        }
        r.getString("error_selector")?.trim()?.let {
            if (it != prefs.errorSelector) { prefs.errorSelector = it; changed = true }
        }
        r.getString("update_url")?.trim()?.let {
            if (KioskPrefs.isValidUpdateUrl(it) && it != prefs.updateUrl) { prefs.updateUrl = it; changed = true }
        }
        if (r.containsKey("lock_task")) {
            val v = r.getBoolean("lock_task")
            if (v != prefs.lockTask) { prefs.lockTask = v; changed = true }
        }
        if (r.containsKey("auto_grant_camera")) {
            val v = r.getBoolean("auto_grant_camera")
            if (v != prefs.autoGrantCamera) { prefs.autoGrantCamera = v; changed = true }
        }
        for ((key, get, set) in listOf(
            Triple("enhanced_look", { prefs.enhancedLook }, { v: Boolean -> prefs.enhancedLook = v }),
            Triple("auto_update", { prefs.autoUpdate }, { v: Boolean -> prefs.autoUpdate = v }),
            Triple("smart_birthday", { prefs.smartBirthday }, { v: Boolean -> prefs.smartBirthday = v }),
            Triple("fit_to_screen", { prefs.fitToScreen }, { v: Boolean -> prefs.fitToScreen = v }),
            Triple("practice_brand", { prefs.practiceBrand }, { v: Boolean -> prefs.practiceBrand = v }),
            Triple("original_site", { prefs.originalSite }, { v: Boolean -> prefs.originalSite = v }),
            Triple("culture_guard", { prefs.cultureGuard }, { v: Boolean -> prefs.cultureGuard = v }),
        )) {
            if (r.containsKey(key)) {
                val v = r.getBoolean(key)
                if (v != get()) { set(v); changed = true }
            }
        }
        // Start screen name / location: "show" | "hide" | "custom". The v1.2.2 switch
        // welcome_show_name still counts when the new key is not set.
        (r.getString("welcome_name_mode")?.trim()?.lowercase()
            ?: if (r.containsKey("welcome_show_name")) (if (r.getBoolean("welcome_show_name")) "show" else "hide") else null)?.let {
            if (it in KioskPrefs.WELCOME_MODES && it != prefs.welcomeNameMode) { prefs.welcomeNameMode = it; changed = true }
        }
        r.getString("welcome_location_mode")?.trim()?.lowercase()?.let {
            if (it in KioskPrefs.WELCOME_MODES && it != prefs.welcomeLocationMode) { prefs.welcomeLocationMode = it; changed = true }
        }
        r.getString("welcome_name_text")?.trim()?.let {
            if (it != prefs.welcomeNameText) { prefs.welcomeNameText = it; changed = true }
        }
        r.getString("welcome_location_text")?.trim()?.let {
            if (it != prefs.welcomeLocationText) { prefs.welcomeLocationText = it; changed = true }
        }
        r.getString("login_user")?.trim()?.let {
            if (KioskPrefs.isValidLoginUser(it) && it != prefs.loginUser) { prefs.loginUser = it; changed = true }
        }
        r.getString("theme_style")?.trim()?.lowercase()?.let {
            if (it in KioskPrefs.THEME_STYLES && it != prefs.themeStyle) { prefs.themeStyle = it; changed = true }
        }
        r.getString("premium_variant")?.trim()?.lowercase()?.let {
            if (it in KioskPrefs.PREMIUM_VARIANTS && it != prefs.premiumVariant) { prefs.premiumVariant = it; prefs.premiumAutoLite = false; changed = true }
        }
        r.getString("orientation")?.trim()?.lowercase()?.let {
            if (it in KioskPrefs.ORIENTATIONS && it != prefs.orientation) { prefs.orientation = it; changed = true }
        }
        r.getString("custom_css")?.let {
            if (it != prefs.customCss) { prefs.customCss = it; changed = true }
        }
        r.getString("text_replacements")?.let {
            if (it != prefs.textReplacements) { prefs.textReplacements = it; changed = true }
        }
        r.getString("text_replacements_en")?.let {
            if (it != prefs.textReplacementsEn) { prefs.textReplacementsEn = it; changed = true }
        }
        // Named texts as JSON: {"welcome": "Welkom bij", ...} (keys as in SiteTexts).
        for ((key, get, set) in listOf(
            Triple("site_texts", { prefs.namedTexts }, { v: Map<String, String> -> prefs.namedTexts = v }),
            Triple("site_texts_en", { prefs.namedTextsEn }, { v: Map<String, String> -> prefs.namedTextsEn = v }),
        )) {
            val raw = r.getString(key) ?: continue
            val json = try { org.json.JSONObject(raw.ifBlank { "{}" }) } catch (_: Exception) { continue }
            val known = SiteTexts.ENTRIES.map { it.key }.toSet() +
                (if (key == "site_texts_en") setOf(Languages.NAME, Languages.LOCATION) else emptySet())
            val v = json.keys().asSequence().filter { it in known }.associateWith { json.optString(it).trim() }.filterValues { it.isNotEmpty() }
            if (v != get()) { set(v); changed = true }
        }
        // Extra kiosk languages: "de,fr" and their own texts as {"de": {"welcome": "…"}}.
        r.getString("languages")?.let { raw ->
            val codes = Languages.cleanCodes(raw.split(',', ' ', ';'))
            if (codes != prefs.extraLanguages) { prefs.extraLanguages = codes; changed = true }
        }
        r.getString("lang_texts")?.let { raw ->
            val v = try { Languages.parseTextsByLang(org.json.JSONObject(raw.ifBlank { "{}" })) } catch (_: Exception) { null }
            if (v != null && v != prefs.extraTexts) { prefs.extraTexts = v; changed = true }
        }
        if (changed) RecoveryLog(ctx).add("Beheerde configuratie (MDM) toegepast")
        return changed
    }
}
