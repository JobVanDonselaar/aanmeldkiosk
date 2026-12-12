package nl.aanmeldkiosk

import android.app.Activity
import android.app.ActivityManager
import android.content.Context
import android.util.Log

/** Lock-task (kiosk) helpers shared by the whole app. */
object KioskPolicy {
    fun isInLockTask(activity: Activity): Boolean {
        val am = activity.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        return am.lockTaskModeState != ActivityManager.LOCK_TASK_MODE_NONE
    }

    /**
     * Device owner: silent lock-task mode. Otherwise Android asks
     * once to confirm "App vastmaken" (screen pinning).
     */
    fun enterLockTask(activity: Activity) {
        if (isInLockTask(activity)) return
        try {
            activity.startLockTask()
        } catch (e: Exception) {
            Log.w("Aanmeldkiosk", "startLockTask mislukt", e)
        }
    }

    fun exitLockTask(activity: Activity) {
        if (!isInLockTask(activity)) return
        try {
            activity.stopLockTask()
        } catch (e: Exception) {
            Log.w("Aanmeldkiosk", "stopLockTask mislukt", e)
        }
    }
}
