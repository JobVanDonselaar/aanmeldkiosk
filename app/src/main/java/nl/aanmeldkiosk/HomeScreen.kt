package nl.aanmeldkiosk

import android.app.Activity
import android.content.Intent
import android.provider.Settings

/** "Kiosk als startscherm" without device owner: enable the HOME alias and let the admin pick it in Android. */
object HomeScreen {
    /** Enables the HOME alias and opens Android's home-app setting (or its chooser). */
    fun offer(activity: Activity) {
        KioskPrefs(activity).homeByAdmin = true
        DeviceOwner.setHomeAlias(activity, true)
        try {
            activity.startActivity(settingsIntent(activity))
        } catch (_: Exception) {
            try {
                activity.startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME))
            } catch (_: Exception) {}
        }
    }

    fun settingsIntent(activity: Activity): Intent {
        val pm = activity.packageManager
        val home = Intent(Settings.ACTION_HOME_SETTINGS)
        if (home.resolveActivity(pm) != null) return home
        val defaults = Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS)
        if (defaults.resolveActivity(pm) != null) return defaults
        // Last resort: the HOME intent itself makes Android show its chooser.
        return Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
}
