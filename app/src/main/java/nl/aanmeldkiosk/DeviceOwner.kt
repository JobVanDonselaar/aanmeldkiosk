package nl.aanmeldkiosk

import android.Manifest
import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.BatteryManager
import android.os.Build
import android.provider.Settings
import android.util.Log

class KioskDeviceAdminReceiver : DeviceAdminReceiver() {
    override fun onEnabled(context: Context, intent: Intent) {
        DeviceOwner.applyPolicies(context)
    }
}

/** Managed build: full kiosk when provisioned as device owner via adb (see README). */
object DeviceOwner {
    const val SUPPORTED = true
    private const val TAG = "Aanmeldkiosk"

    private fun dpm(ctx: Context) =
        ctx.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager

    private fun admin(ctx: Context) = ComponentName(ctx, KioskDeviceAdminReceiver::class.java)

    fun isDeviceOwner(ctx: Context): Boolean = dpm(ctx).isDeviceOwnerApp(ctx.packageName)

    fun applyPolicies(ctx: Context) {
        if (!isDeviceOwner(ctx)) return
        val dpm = dpm(ctx)
        val admin = admin(ctx)
        val pkg = ctx.packageName
        safe("lockTaskPackages") { dpm.setLockTaskPackages(admin, arrayOf(pkg)) }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            // Keep the power menu so staff can still restart the tablet.
            safe("lockTaskFeatures") {
                dpm.setLockTaskFeatures(admin, DevicePolicyManager.LOCK_TASK_FEATURE_NONE)
            }
        }
        safe("persistentHome") { setHome(ctx, true) }
        safe("keyguard") { dpm.setKeyguardDisabled(admin, true) }
        safe("statusBar") { dpm.setStatusBarDisabled(admin, true) }
        safe("stayOn") {
            val plugged = BatteryManager.BATTERY_PLUGGED_AC or
                BatteryManager.BATTERY_PLUGGED_USB or
                BatteryManager.BATTERY_PLUGGED_WIRELESS
            dpm.setGlobalSetting(admin, Settings.Global.STAY_ON_WHILE_PLUGGED_IN, plugged.toString())
        }
        safe("cameraGrant") {
            dpm.setPermissionGrantState(
                admin, pkg, Manifest.permission.CAMERA,
                DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED
            )
        }
    }

    private fun homeAlias(ctx: Context) = ComponentName(ctx.packageName, "nl.aanmeldkiosk.KioskHome")

    /**
     * Enables/disables the HOME activity-alias. While it is disabled Android never offers the
     * app as a home-screen choice and drops any "always" choice that pointed at it.
     */
    fun setHomeAlias(ctx: Context, enabled: Boolean) {
        val pm = ctx.packageManager
        val wanted = if (enabled) PackageManager.COMPONENT_ENABLED_STATE_ENABLED
        else PackageManager.COMPONENT_ENABLED_STATE_DISABLED
        if (pm.getComponentEnabledSetting(homeAlias(ctx)) != wanted) {
            pm.setComponentEnabledSetting(homeAlias(ctx), wanted, PackageManager.DONT_KILL_APP)
        }
        if (!enabled) {
            @Suppress("DEPRECATION")
            pm.clearPackagePreferredActivities(ctx.packageName)
        }
    }

    /**
     * Device owner: makes the kiosk the fixed home screen (enabled = true) or removes that
     * again. Without device owner only the admin's "Als startscherm instellen" choice
     * (KioskPrefs.homeByAdmin) can enable the HOME alias.
     */
    fun setHome(ctx: Context, enabled: Boolean) {
        val alias = homeAlias(ctx)
        if (!isDeviceOwner(ctx)) {
            setHomeAlias(ctx, enabled && KioskPrefs(ctx).homeByAdmin)
            return
        }
        setHomeAlias(ctx, enabled)
        val dpm = dpm(ctx)
        val admin = admin(ctx)
        dpm.clearPackagePersistentPreferredActivities(admin, ctx.packageName)
        if (enabled) {
            val filter = IntentFilter(Intent.ACTION_MAIN).apply {
                addCategory(Intent.CATEGORY_HOME)
                addCategory(Intent.CATEGORY_DEFAULT)
            }
            dpm.addPersistentPreferredActivity(admin, filter, alias)
        }
    }

    /**
     * Called at app start. Device owner: fixed home screen. Otherwise the HOME alias follows the
     * admin's choice; when that is off, any earlier "always use as home" choice is forgotten.
     */
    fun syncHome(ctx: Context) {
        safe("syncHome") { setHome(ctx, true) }
    }

    /** Removes device-owner status so the app can be uninstalled normally. */
    fun remove(ctx: Context) {
        if (!isDeviceOwner(ctx)) return
        val dpm = dpm(ctx)
        val admin = admin(ctx)
        safe("clearHome") { setHome(ctx, false) }
        safe("unlockTask") { dpm.setLockTaskPackages(admin, arrayOf()) }
        safe("keyguardOn") { dpm.setKeyguardDisabled(admin, false) }
        safe("statusBarOn") { dpm.setStatusBarDisabled(admin, false) }
        safe("clearOwner") {
            @Suppress("DEPRECATION")
            dpm.clearDeviceOwnerApp(ctx.packageName)
        }
    }

    private inline fun safe(what: String, block: () -> Unit) {
        try {
            block()
        } catch (e: Exception) {
            Log.w(TAG, "Policy '$what' mislukt", e)
        }
    }
}
