package nl.aanmeldkiosk

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Extra kiosk languages next to the site's own NL/EN. The site itself keeps running in Dutch;
 * the kiosk translates the visible texts. Built-in translations come from talen.json (shared
 * with the QR generator in docs/qr/lang). A language without a built-in translation falls back
 * to the English texts until the admin fills them in.
 */
object Languages {
    const val MAX = 6
    private val CODE = Regex("^[a-z]{2,3}$")
    private val KEY = Regex("^[a-z_]{1,32}$")

    /** Pseudo keys in the per-language text maps: own name / location line on the start screen. */
    const val NAME = "name"
    const val LOCATION = "location"

    fun cleanCodes(codes: Iterable<String>): List<String> =
        codes.map { it.trim().lowercase() }.filter { CODE.matches(it) && it != "nl" && it != "en" }.distinct().take(MAX)

    fun parseTextsByLang(json: String): Map<String, Map<String, String>> =
        try { parseTextsByLang(JSONObject(json)) } catch (_: Exception) { emptyMap() }

    fun parseTextsByLang(o: JSONObject): Map<String, Map<String, String>> {
        val out = linkedMapOf<String, Map<String, String>>()
        o.keys().forEach { code ->
            if (!CODE.matches(code)) return@forEach
            val m = o.optJSONObject(code) ?: return@forEach
            val texts = m.keys().asSequence().filter { KEY.matches(it) }
                .associateWith { (m.opt(it) as? String)?.trim().orEmpty() }.filterValues { it.isNotEmpty() }
            if (texts.isNotEmpty()) out[code] = texts
        }
        return out
    }

    fun textsByLangJson(v: Map<String, Map<String, String>>): JSONObject {
        val o = JSONObject()
        v.forEach { (code, m) ->
            val clean = m.filter { KEY.matches(it.key) && it.value.isNotBlank() }
            if (CODE.matches(code) && clean.isNotEmpty()) o.put(code, JSONObject(clean))
        }
        return o
    }

    @Volatile private var catalog: JSONObject? = null

    fun catalog(ctx: Context): JSONObject = catalog ?: try {
        JSONObject(ctx.assets.open("talen.json").bufferedReader(Charsets.UTF_8).use { it.readText() })
    } catch (_: Exception) {
        JSONObject()
    }.also { catalog = it }

    fun builtIn(ctx: Context, code: String): JSONObject? = catalog(ctx).optJSONObject("languages")?.optJSONObject(code)

    /** "Deutsch" for a built-in language, otherwise the code in capitals. */
    fun displayName(ctx: Context, code: String): String = builtIn(ctx, code)?.optString("name")?.ifEmpty { null } ?: code.uppercase()

    /**
     * Page-script data for the extra languages: per language the translation of every Dutch site
     * text (own text, else built-in, else English), the appointment-line patterns, the welcome
     * heading, own name/location line and the birthday helper's texts.
     */
    fun pageData(ctx: Context, prefs: KioskPrefs): JSONArray {
        val out = JSONArray()
        val codes = prefs.extraLanguages
        if (codes.isEmpty()) return out
        val cat = catalog(ctx)
        val extra = cat.optJSONObject("extra") ?: JSONObject()
        val aliases = cat.optJSONObject("aliases") ?: JSONObject()
        val own = prefs.extraTexts
        for (code in codes) {
            val b = builtIn(ctx, code)
            val bt = b?.optJSONObject("texts") ?: JSONObject()
            val mine = own[code].orEmpty()
            fun text(key: String, en: String): String = mine[key] ?: bt.optString(key).ifEmpty { en }
            val exact = JSONObject()
            val patterns = JSONArray()
            fun put(nl: String, v: String) {
                exact.put(nl, v)
                exact.put(if (nl.endsWith(".")) nl.dropLast(1) else "$nl.", v)
            }
            var welcome = ""
            SiteTexts.ENTRIES.forEach { e ->
                val v = text(e.key, e.en)
                if (e.key == "welcome") { welcome = v; return@forEach }
                put(e.original, v)
                aliases.optJSONArray(e.key)?.let { a -> for (i in 0 until a.length()) put(a.getString(i), v) }
            }
            extra.keys().forEach { key ->
                val pair = extra.optJSONArray(key) ?: return@forEach
                val nl = pair.optString(0)
                val v = text(key, pair.optString(1))
                if (nl.contains("{")) patterns.put(JSONArray().put(nl).put(v)) else put(nl, v)
            }
            out.put(JSONObject()
                .put("code", code)
                .put("label", b?.optString("label")?.ifEmpty { null } ?: code.uppercase())
                .put("name", displayName(ctx, code))
                .put("dir", if (b?.optString("dir") == "rtl") "rtl" else "ltr")
                .put("flag", flagUri(b?.optString("flag").orEmpty(), code))
                .put("exact", exact)
                .put("patterns", patterns)
                .put("welcome", welcome)
                .put("nameText", mine[NAME] ?: prefs.welcomeNameText)
                .put("locText", mine[LOCATION] ?: prefs.welcomeLocationText)
                .put("bd", b?.optJSONObject("bd") ?: cat.optJSONObject("bdEn") ?: JSONObject()))
        }
        return out
    }

    /** Built-in flag, or a neutral badge with the language code. */
    private fun flagUri(svg: String, code: String): String {
        val s = svg.ifEmpty {
            "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 30 20\"><rect width=\"30\" height=\"20\" rx=\"2\" fill=\"#475467\"/>" +
                "<text x=\"15\" y=\"14\" font-size=\"10\" font-family=\"sans-serif\" font-weight=\"bold\" fill=\"#fff\" text-anchor=\"middle\">" +
                code.uppercase() + "</text></svg>"
        }
        return "data:image/svg+xml;charset=utf-8," + android.net.Uri.encode(s)
    }
}
