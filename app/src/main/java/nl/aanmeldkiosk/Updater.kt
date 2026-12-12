package nl.aanmeldkiosk

import android.util.Log
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Self-updater. The update source is one URL pointing to either
 *  - a manifest: {"versionCode":2,"versionName":"1.1","apkUrl":"https://…apk","sha256":"…"}, or
 *  - a GitHub Releases API URL (…/releases/latest): uses a version.json asset if present,
 *    otherwise the .apk asset with the version taken from the tag.
 * An available update is offered in the admin menu. The sideload build downloads, verifies and
 * installs it in the app ([UpdateInstaller]); without it the download link opens in the browser.
 * Network calls block: call from a background thread.
 */
object Updater {
    private const val TAG = "Aanmeldkiosk"

    data class Available(val versionCode: Long, val versionName: String, val apkUrl: String, val sha256: String?)

    sealed class Check {
        object Disabled : Check()
        object UpToDate : Check()
        data class Update(val info: Available) : Check()
        data class Failed(val reason: String) : Check()
    }

    fun check(url: String): Check {
        if (url.isBlank()) return Check.Disabled
        return try {
            val info = parse(httpGet(url), url) ?: return Check.Failed("Geen bruikbare update-informatie")
            if (info.versionCode > 0 && info.versionCode <= BuildConfig.VERSION_CODE) return Check.UpToDate
            if (info.versionCode <= 0 && compareVersions(info.versionName, BuildConfig.VERSION_NAME) <= 0) {
                return Check.UpToDate
            }
            Check.Update(info)
        } catch (e: Exception) {
            Log.w(TAG, "Updatecontrole mislukt", e)
            Check.Failed(e.message ?: e.javaClass.simpleName)
        }
    }

    private fun parse(body: String, sourceUrl: String): Available? {
        val json = JSONObject(body)
        if (json.has("assets")) {
            val assets = json.getJSONArray("assets")
            var apk: String? = null
            for (i in 0 until assets.length()) {
                val a = assets.getJSONObject(i)
                val name = a.optString("name")
                val dl = a.optString("browser_download_url")
                if (name.equals("version.json", true)) return parse(httpGet(dl), dl)
                if (name.endsWith(".apk", true) && apk == null) apk = dl
            }
            val tag = json.optString("tag_name").trimStart('v', 'V')
            return apk?.let { Available(0, tag, it, null) }
        }
        val apkUrl = URL(URL(sourceUrl), json.getString("apkUrl")).toString()
        return Available(
            json.optLong("versionCode", 0),
            json.optString("versionName", ""),
            apkUrl,
            json.optString("sha256").takeIf { it.isNotBlank() }?.lowercase(),
        )
    }

    /** HTTPS-only GET with manual redirects; returns a connection with status 200. */
    fun open(url: String): HttpURLConnection {
        var current = URL(url)
        repeat(6) {
            if (!current.protocol.equals("https", true)) error("Alleen https is toegestaan")
            val conn = current.openConnection() as HttpURLConnection
            conn.instanceFollowRedirects = false
            conn.connectTimeout = 20_000
            conn.readTimeout = 60_000
            conn.setRequestProperty("User-Agent", "Aanmeldkiosk/${BuildConfig.VERSION_NAME}")
            conn.setRequestProperty("Accept", "application/json, application/octet-stream, */*")
            val code = conn.responseCode
            if (code in 300..399) {
                val loc = conn.getHeaderField("Location") ?: error("Doorverwijzing zonder adres")
                conn.disconnect()
                current = URL(current, loc)
                return@repeat
            }
            if (code != 200) { conn.disconnect(); error("HTTP $code") }
            return conn
        }
        error("Te veel doorverwijzingen")
    }

    /** HTTPS GET of a small text resource (also used for the online settings file). */
    fun httpGet(url: String): String {
        val conn = open(url)
        try {
            return conn.inputStream.bufferedReader().use { it.readText() }
        } finally {
            conn.disconnect()
        }
    }

    /** Compares dotted versions numerically ("1.10.0" > "1.9"). */
    fun compareVersions(a: String, b: String): Int {
        val pa = a.split('.', '-').map { it.toIntOrNull() ?: 0 }
        val pb = b.split('.', '-').map { it.toIntOrNull() ?: 0 }
        for (i in 0 until maxOf(pa.size, pb.size)) {
            val c = (pa.getOrElse(i) { 0 }).compareTo(pb.getOrElse(i) { 0 })
            if (c != 0) return c
        }
        return 0
    }
}
