package nl.aanmeldkiosk

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log

/**
 * Starts the kiosk after boot / app update. Android 10+ blocks activity starts from the
 * background except for a device owner. Without device owner the kiosk still comes up after a
 * reboot when an admin made it the home screen ("Als startscherm instellen"): Android then
 * starts it as launcher by itself.
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val log = RecoveryLog(context)
        log.add("Opstart-event: ${intent.action}")
        if (!canStartFromBackground(context)) {
            if (!isDefaultHome(context)) {
                log.add("Automatisch starten geblokkeerd door Android: stel de kiosk in als " +
                    "startscherm (beheermenu) of gebruik device owner")
            }
            return
        }
        try {
            context.startActivity(
                Intent(context, MainActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            )
        } catch (e: Exception) {
            Log.w("Aanmeldkiosk", "Kon kiosk niet starten na boot", e)
        }
    }

    companion object {
        fun canStartFromBackground(ctx: Context): Boolean =
            Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || DeviceOwner.isDeviceOwner(ctx)

        fun isDefaultHome(ctx: Context): Boolean {
            val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
            val info = ctx.packageManager.resolveActivity(home, PackageManager.MATCH_DEFAULT_ONLY)
            return info?.activityInfo?.packageName == ctx.packageName
        }
    }
}
