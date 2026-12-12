package nl.aanmeldkiosk

import android.content.Context
import android.net.Uri
import org.json.JSONObject

/** Pre-fills the configured user name on the Microsoft sign-in page (assets/loginfill.js). */
object LoginFill {
    const val HOST = "login.microsoftonline.com"
    const val ORIGIN = "https://$HOST"

    fun isLoginPage(url: String?): Boolean =
        url != null && Uri.parse(url).let { it.scheme == "https" && it.host.equals(HOST, ignoreCase = true) }

    /** The script, or "" when no user name is configured. */
    fun build(ctx: Context, prefs: KioskPrefs): String {
        val user = prefs.loginUser
        if (user.isEmpty()) return ""
        val js = ctx.assets.open("loginfill.js").bufferedReader().use { it.readText() }
        return js.replace("__AK_LOGIN_USER__", JSONObject.quote(user))
    }
}
