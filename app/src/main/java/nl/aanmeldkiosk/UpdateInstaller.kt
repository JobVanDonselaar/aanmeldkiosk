package nl.aanmeldkiosk

import android.app.Activity
import android.content.Context

/**
 * In-app update installation (download, verify, PackageInstaller). The implementation lives in
 * the separate `src/sideload` source set together with REQUEST_INSTALL_PACKAGES and is only built
 * with `-PinAppInstall=true` (Play Protect blocks sideloaded APKs with that permission). Otherwise
 * [create] returns null and updates use the browser download or the store itself.
 */
interface UpdateInstaller {
    interface Host {
        fun log(text: String)
        /** Temporarily leaves lock task so Android's installer/settings screens can appear. */
        fun suspendKiosk()
        /** Back into kiosk mode after the installer/settings screen (cancel or failure). */
        fun resumeKiosk()
        /** Old route: open the APK link in the browser. */
        fun browserFallback(info: Updater.Available)
    }

    /** Interactive update from the admin menu (progress dialog, Android confirmation). */
    fun install(activity: Activity, host: Host, info: Updater.Available)

    /** Silent update without any UI; only possible as device owner. Returns false if not possible. */
    fun installSilently(context: Context, host: Host, info: Updater.Available): Boolean

    /** Called from the activity's onResume, e.g. after returning from the unknown-sources setting. */
    fun onResume(activity: Activity)

    companion object {
        fun create(): UpdateInstaller? {
            if (!BuildConfig.IN_APP_INSTALL) return null
            return try {
                Class.forName("nl.aanmeldkiosk.ApkInstaller").getDeclaredConstructor().newInstance() as UpdateInstaller
            } catch (_: Throwable) {
                null
            }
        }
    }
}
