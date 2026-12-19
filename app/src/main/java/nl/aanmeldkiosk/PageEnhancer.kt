package nl.aanmeldkiosk

import android.content.Context
import org.json.JSONObject

/**
 * Builds the script injected into every page:
 *  - keyboard helper (all pages, including the Microsoft login): keeps the focused field in
 *    view while the soft keyboard is open and closes the keyboard on a tap outside a field;
 *  - only on the kiosk site's own origin: theme CSS ("Verbeterde weergave"), custom CSS and
 *    text replacements, re-applied after each Blazor render; plus a "Kiosk-instellingen"
 *    button in the site's own hidden admin page (/Maintenance/Info).
 * All settings are passed as JSON data, never as code.
 */
object PageEnhancer {
    fun build(ctx: Context, prefs: KioskPrefs): String {
        val css = StringBuilder()
        val look = DeviceCaps.look(ctx, prefs)
        val site = prefs.siteAdjustments
        if (site && prefs.enhancedLook) {
            css.append(asset(ctx, "theme/base.css")).append('\n')
            css.append(asset(ctx, "theme/${look.style}.css")).append('\n')
        } else if (site && prefs.fitToScreen) {
            // Original look: only release the fixed-height main area, so "Passend maken" can measure and shrink.
            css.append(asset(ctx, "theme/fit.css")).append('\n')
        }
        val premium = site && prefs.enhancedLook && look.style == "premium"
        // Theme on + "praktijk volgen" off: the kiosk's own blue palette wins over the site's inline colours.
        if (site && prefs.enhancedLook && !prefs.practiceBrand) css.append(asset(ctx, "theme/standard-brand.css")).append('\n')
        if (prefs.customCss.isNotBlank()) css.append(prefs.customCss).append('\n')

        val exact = JSONObject()
        val prefixes = JSONObject()
        val welcomeTexts = JSONObject()
        // English first, so for a text that is identical in both languages the Dutch setting wins.
        for ((lang, named, list) in listOf(
            Triple("en", prefs.namedTextsEn, prefs.textReplacementsEn),
            Triple("nl", prefs.namedTexts, prefs.textReplacements),
        )) {
            SiteTexts.ENTRIES.forEach { e ->
                val v = named[e.key] ?: return@forEach
                if (e.nlOnly && lang == "en") return@forEach
                val orig = SiteTexts.original(e, lang)
                if (e.key == "welcome") welcomeTexts.put(orig, v)
                else if (e.prefix) prefixes.put(orig, v) else {
                    // The site is not consistent about a closing full stop; match both forms.
                    exact.put(orig, v)
                    exact.put(if (orig.endsWith(".")) orig.dropLast(1) else "$orig.", v)
                }
            }
            SiteTexts.parseReplacements(list).forEach { (k, v) -> exact.put(k, v) }
        }

        if (!site) { exact.keys().asSequence().toList().forEach { exact.remove(it) }; prefixes.keys().asSequence().toList().forEach { prefixes.remove(it) } }
        val cfg = JSONObject()
            .put("origin", KioskPrefs.originOf(prefs.url) ?: "")
            .put("site", site)
            .put("css", css.toString())
            .put("exact", exact)
            .put("prefix", prefixes)
            .put("welcome", if (!site) JSONObject.NULL else JSONObject()
                .put("keys", org.json.JSONArray(SiteTexts.ENTRIES.first { it.key == "welcome" }.let { listOf(it.original, it.en) }))
                .put("text", welcomeTexts)
                .put("name", prefs.welcomeNameMode)
                .put("nameText", prefs.welcomeNameText)
                .put("nameTextEn", prefs.namedTextsEn[Languages.NAME] ?: prefs.welcomeNameText)
                .put("loc", prefs.welcomeLocationMode)
                .put("locText", prefs.welcomeLocationText)
                .put("locTextEn", prefs.namedTextsEn[Languages.LOCATION] ?: prefs.welcomeLocationText))
            .put("langs", if (site) Languages.pageData(ctx, prefs) else org.json.JSONArray())
            .put("hideGender", org.json.JSONArray(if (site) prefs.hiddenGenders.toList() else emptyList()))
            .put("hideSite", org.json.JSONArray(if (site) KioskPrefs.HIDE_SITE.filter { it in prefs.hiddenSite } else emptyList()))
            .put("smartBirthday", site && prefs.smartBirthday)
            .put("fit", site && prefs.fitToScreen)
            .put("brand", site && prefs.enhancedLook && prefs.practiceBrand)
            .put("lite", premium && look.lite)
            .put("measure", premium && !look.lite && prefs.premiumVariant == "auto")
            .put("deco", deco(prefs, site && prefs.enhancedLook, look.style))
        val birthday = if (site && prefs.smartBirthday) asset(ctx, "birthday.js") else "function birthdayHook() {} function bdRelabel() {}"
        // docs/qr/kiosk/enhancer.js: shared with the QR generator's live view (assets srcDir in build.gradle.kts).
        return asset(ctx, "enhancer.js").replace("__CFG__", cfg.toString().replace("</", "<\\/"))
            .replace("/*__BIRTHDAY__*/", birthday)
    }

    /** Layout (sizes, vertical position) and background as classes + CSS variables on <html>; see base.css. */
    private fun deco(prefs: KioskPrefs, themed: Boolean, style: String): JSONObject {
        val cls = org.json.JSONArray()
        val vars = JSONObject()
        if (themed) {
            val sizes = listOf("--ak-tile-s" to prefs.layoutTile, "--ak-logo-s" to prefs.layoutLogo, "--ak-btn-s" to prefs.layoutButtons)
            if (sizes.any { it.second != 100 }) {
                cls.put("ak-lay")
                sizes.forEach { (k, v) -> vars.put(k, "%.2f".format(java.util.Locale.ROOT, v / 100.0)) }
            }
            if (prefs.layoutValign != "center") cls.put("ak-va-${prefs.layoutValign}")
            if (style != "contrast") {
                when (val c = prefs.bgColor) {
                    "" -> {}
                    "brand" -> cls.put("ak-bgc").put("ak-bgc-brand")
                    else -> { cls.put("ak-bgc"); vars.put("--ak-bg", c) }
                }
                if (prefs.bgPattern != "none") cls.put("ak-bgp").put("ak-bgp-${prefs.bgPattern}")
            }
        }
        return JSONObject().put("cls", cls).put("vars", vars)
    }

    private fun asset(ctx: Context, name: String): String = try {
        ctx.assets.open(name).bufferedReader().use { it.readText() }
    } catch (_: Exception) {
        ""
    }

    /** Reads the practice logo and main colour the site keeps in localStorage (null when absent). */
    const val PRACTICE_BRAND_JS = "(function(){function g(k){try{var v=JSON.parse(localStorage.getItem(k)||'null');" +
        "if(typeof v==='string'&&/^[\\[{]/.test(v))v=JSON.parse(v);return v}catch(e){return null}}" +
        "var c=g('Colors'),l=g('Logo');return JSON.stringify({color:c&&c['500']||'',logo:typeof l==='string'?l:''})})()"
}
