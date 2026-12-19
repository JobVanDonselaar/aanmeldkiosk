package nl.aanmeldkiosk

import android.app.Activity
import androidx.appcompat.app.AlertDialog
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.Log
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.core.content.IntentCompat
import androidx.core.content.pm.PackageInfoCompat
import java.io.File
import java.io.IOException
import java.lang.ref.WeakReference
import java.net.ConnectException
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import java.security.MessageDigest

/**
 * In-app updater (sideload build): downloads the APK into the app's cache, checks the SHA-256
 * from version.json plus package name, version and signing certificate against the installed
 * app, and installs it with a PackageInstaller session. As device owner Android installs
 * silently; otherwise Android shows its own "Bijwerken" confirmation. After the update Android
 * restarts the app via MY_PACKAGE_REPLACED (device owner) or the home screen role.
 */
class ApkInstaller : UpdateInstaller {
    private class Fail(val title: String, val text: String, val fallback: Boolean = true) : Exception(text)

    private val main = Handler(Looper.getMainLooper())
    private var activityRef: WeakReference<Activity>? = null
    private var host: UpdateInstaller.Host? = null
    private var info: Updater.Available? = null
    private var waitingForPermission: Updater.Available? = null
    private var progress: AlertDialog? = null
    private var silent = false
    @Volatile private var cancelled = false
    @Volatile private var busy = false
    private var sessionId = -1
    private var pendingConfirm: Intent? = null

    override fun install(activity: Activity, host: UpdateInstaller.Host, info: Updater.Available) {
        if (busy) return
        activityRef = WeakReference(activity)
        this.host = host
        this.info = info
        silent = false
        if (!mayInstall(activity)) {
            askPermission(activity, info)
            return
        }
        start(activity.applicationContext, info)
    }

    override fun installSilently(context: Context, host: UpdateInstaller.Host, info: Updater.Available): Boolean {
        if (busy || !DeviceOwner.isDeviceOwner(context)) return false
        this.host = host
        this.info = info
        activityRef = null
        silent = true
        start(context.applicationContext, info)
        return true
    }

    override fun onResume(activity: Activity) {
        if (pendingConfirm != null) {
            activityRef = WeakReference(activity)
            // Back in the kiosk after Android's confirmation. After 'Installeren' Android needs a
            // while before the result arrives (old tablets: 10-30 s); opening the confirmation again
            // in that time aborts the running install ("Session relinquished"). So wait, and only
            // offer to show it again when no result came at all (closed without a choice).
            if (progress == null) showProgress()
            setStatus("Installeren\u2026 even geduld", -1)
            main.removeCallbacks(retryCheck)
            main.postDelayed(retryCheck, RETRY_AFTER_MS)
            return
        }
        val pending = waitingForPermission ?: return
        waitingForPermission = null
        activityRef = WeakReference(activity)
        if (mayInstall(activity)) {
            // Keep the kiosk suspended: Android's confirmation screen follows right after the download.
            host?.log("Toestemming voor app-updates gegeven")
            start(activity.applicationContext, pending)
        } else {
            host?.resumeKiosk()
            showFailure(Fail("Geen toestemming",
                "Zonder de toestemming 'Toestaan van deze bron' kan de app zichzelf niet bijwerken."))
        }
    }

    // ------------------------------------------------------------------ permission

    private fun mayInstall(ctx: Context): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.O || DeviceOwner.isDeviceOwner(ctx) ||
            ctx.packageManager.canRequestPackageInstalls()

    private fun askPermission(activity: Activity, info: Updater.Available) {
        AlertDialog.Builder(activity)
            .setTitle("Eenmalige toestemming nodig")
            .setMessage(
                "Android vraagt eenmalig toestemming om deze app zichzelf te laten bijwerken.\n\n" +
                    "Zet in het volgende scherm 'Toestaan van deze bron' aan en tik daarna op Terug. " +
                    "De update gaat dan vanzelf verder."
            )
            .setPositiveButton("Naar instelling") { _, _ ->
                waitingForPermission = info
                host?.suspendKiosk()
                try {
                    activity.startActivity(
                        Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${activity.packageName}"))
                    )
                } catch (e: Exception) {
                    waitingForPermission = null
                    host?.resumeKiosk()
                    showFailure(Fail("Instelling niet gevonden",
                        "Deze tablet kan het scherm voor app-toestemming niet openen."))
                }
            }
            .setNeutralButton("Via browser") { _, _ -> host?.browserFallback(info) }
            .setNegativeButton("Annuleren", null)
            .show()
    }

    // ------------------------------------------------------------------ download + verify

    private fun start(ctx: Context, info: Updater.Available) {
        busy = true
        cancelled = false
        current = this
        if (!silent) showProgress()
        host?.log("Update ${info.versionName}: downloaden in de app" + if (silent) " (stil, device owner)" else "")
        Thread {
            try {
                val file = download(ctx, info)
                setStatus("Controleren…", -1)
                verify(ctx, file, info)
                setStatus("Installeren…", -1)
                commit(ctx, file)
            } catch (e: Fail) {
                busy = false
                main.post { showFailure(e) }
            } catch (e: Exception) {
                Log.w(TAG, "Update mislukt", e)
                busy = false
                main.post { showFailure(Fail("Update mislukt", e.message ?: e.javaClass.simpleName)) }
            }
        }.start()
    }

    private fun download(ctx: Context, info: Updater.Available): File {
        val dir = File(ctx.cacheDir, "updates").apply { mkdirs() }
        dir.listFiles()?.forEach { it.delete() }
        val file = File(dir, "update.apk")
        val digest = MessageDigest.getInstance("SHA-256")
        try {
            val conn = Updater.open(info.apkUrl)
            try {
                val total = conn.contentLengthLong
                conn.inputStream.use { input ->
                    file.outputStream().use { out ->
                        val buf = ByteArray(64 * 1024)
                        var done = 0L
                        var shown = -1
                        while (true) {
                            if (cancelled) throw Fail("Geannuleerd", "De download is geannuleerd.", fallback = false)
                            val n = input.read(buf)
                            if (n < 0) break
                            out.write(buf, 0, n)
                            digest.update(buf, 0, n)
                            done += n
                            val pct = if (total > 0) (done * 100 / total).toInt() else -1
                            if (pct != shown) {
                                shown = pct
                                setStatus("Downloaden… " + (if (pct >= 0) "$pct%" else "${done / 1024} kB"), pct)
                            }
                        }
                    }
                }
            } finally {
                conn.disconnect()
            }
        } catch (e: Fail) {
            file.delete(); throw e
        } catch (e: Exception) {
            file.delete()
            throw when (e) {
                is UnknownHostException, is ConnectException, is SocketTimeoutException ->
                    Fail("Geen verbinding", "De update kon niet worden gedownload: geen verbinding met de updateserver. " +
                        "Controleer de wifi en probeer het opnieuw.")
                is IOException -> Fail("Download mislukt", "De download is afgebroken (${e.message ?: "netwerkfout"}). Probeer het opnieuw.")
                else -> Fail("Download mislukt", e.message ?: e.javaClass.simpleName)
            }
        }
        val sha = digest.digest().joinToString("") { "%02x".format(it) }
        val expected = info.sha256
        if (expected != null && !expected.equals(sha, ignoreCase = true)) {
            file.delete()
            throw Fail("Controle mislukt", "Het gedownloade bestand is beschadigd of niet het verwachte bestand " +
                "(controlegetal klopt niet). Er is niets geïnstalleerd.", fallback = false)
        }
        return file
    }

    private fun verify(ctx: Context, file: File, info: Updater.Available) {
        val pm = ctx.packageManager
        @Suppress("DEPRECATION")
        val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) PackageManager.GET_SIGNING_CERTIFICATES
        else PackageManager.GET_SIGNATURES
        val bad = { text: String -> file.delete(); Fail("Controle mislukt", "$text Er is niets geïnstalleerd.", fallback = false) }
        val archive = pm.getPackageArchiveInfo(file.path, flags) ?: throw bad("Het gedownloade bestand is geen geldige app.")
        if (archive.packageName != ctx.packageName) throw bad("Het bestand is een andere app (${archive.packageName}).")
        val code = PackageInfoCompat.getLongVersionCode(archive)
        if (code <= BuildConfig.VERSION_CODE) throw bad("Het bestand is niet nieuwer dan de geïnstalleerde versie.")
        if (info.versionCode > 0 && code != info.versionCode) throw bad("Het bestand heeft een andere versie dan aangekondigd.")
        val installed = signers(pm.getPackageInfo(ctx.packageName, flags))
        val incoming = signers(archive)
        // Some Android versions return no certificates for an archive; Android itself still
        // refuses an update with another signing key, so only a known mismatch stops us here.
        if (installed.isNotEmpty() && incoming.isNotEmpty() && installed.intersect(incoming).isEmpty()) {
            throw bad("Handtekening klopt niet: het bestand is niet ondertekend met dezelfde sleutel als deze app.")
        }
    }

    @Suppress("DEPRECATION")
    private fun signers(p: PackageInfo): Set<String> {
        val sigs = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val s = p.signingInfo ?: return emptySet()
            if (s.hasMultipleSigners()) s.apkContentsSigners else s.signingCertificateHistory
        } else {
            p.signatures
        } ?: return emptySet()
        val md = MessageDigest.getInstance("SHA-256")
        return sigs.map { sig -> md.digest(sig.toByteArray()).joinToString("") { "%02x".format(it) } }.toSet()
    }

    // ------------------------------------------------------------------ install

    private fun commit(ctx: Context, file: File) {
        val installer = ctx.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
            setAppPackageName(ctx.packageName)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                // Once this app is the installer of record, later updates need no confirmation.
                setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
            }
        }
        val id = installer.createSession(params)
        sessionId = id
        try {
            installer.openSession(id).use { session ->
                session.openWrite("update.apk", 0, file.length()).use { out ->
                    file.inputStream().use { it.copyTo(out, 64 * 1024) }
                    session.fsync(out)
                }
                val intent = Intent(ctx, InstallResultReceiver::class.java).setPackage(ctx.packageName)
                val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
                session.commit(PendingIntent.getBroadcast(ctx, id, intent, flags).intentSender)
            }
        } catch (e: Exception) {
            try { installer.abandonSession(id) } catch (_: Exception) {}
            throw Fail("Installeren mislukt", "Android kon de installatie niet starten (${e.message ?: e.javaClass.simpleName}).")
        } finally {
            file.delete()
        }
    }

    private val retryCheck = Runnable { if (pendingConfirm != null && busy) offerRetry() }
    private var retryDialog: AlertDialog? = null

    private fun handleResult(ctx: Context, status: Int, message: String?, intent: Intent) {
        if (status != PackageInstaller.STATUS_PENDING_USER_ACTION) {
            pendingConfirm = null
            main.removeCallbacks(retryCheck)
            try { retryDialog?.dismiss() } catch (_: Exception) {}
            retryDialog = null
        }
        when (status) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                val confirm = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_INTENT, Intent::class.java)
                val activity = activityRef?.get()
                if (silent || confirm == null || activity == null || activity.isFinishing) {
                    busy = false
                    host?.log("Update wacht op bevestiging: bijwerken via beheermenu")
                    dismissProgress()
                    host?.resumeKiosk()
                    return
                }
                setStatus("Kies 'Bijwerken' in het scherm van Android…", -1)
                host?.log("Android vraagt om bevestiging van de update")
                pendingConfirm = confirm
                host?.suspendKiosk()
                try {
                    activity.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                } catch (e: Exception) {
                    busy = false
                    pendingConfirm = null
                    host?.resumeKiosk()
                    showFailure(Fail("Installeren mislukt", "Het bevestigingsscherm van Android kon niet worden geopend."))
                }
            }
            PackageInstaller.STATUS_SUCCESS -> {
                busy = false
                host?.log("Update geïnstalleerd")
                dismissProgress()
            }
            else -> {
                busy = false
                host?.resumeKiosk()
                val fail = when (status) {
                    PackageInstaller.STATUS_FAILURE_ABORTED ->
                        Fail("Geannuleerd", "De update is geannuleerd. Er is niets veranderd.", fallback = false)
                    PackageInstaller.STATUS_FAILURE_CONFLICT, PackageInstaller.STATUS_FAILURE_INCOMPATIBLE ->
                        Fail("Handtekening klopt niet", "Android weigert de update: het bestand past niet bij de " +
                            "geïnstalleerde app (andere ondertekening of versie).", fallback = false)
                    PackageInstaller.STATUS_FAILURE_STORAGE ->
                        Fail("Te weinig opslagruimte", "Er is te weinig ruimte op de tablet om de update te installeren.")
                    PackageInstaller.STATUS_FAILURE_BLOCKED ->
                        Fail("Geblokkeerd", "Het installeren is geblokkeerd door Android of het beheerbeleid.")
                    else -> Fail("Installeren mislukt", "Android kon de update niet installeren" +
                        (message?.let { " ($it)" } ?: "") + ".")
                }
                showFailure(fail)
            }
        }
    }

    // ------------------------------------------------------------------ UI

    private fun showProgress() {
        val activity = activityRef?.get() ?: return
        val density = activity.resources.displayMetrics.density
        val pad = (20 * density).toInt()
        val bar = ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = 100; isIndeterminate = true
        }
        val label = TextView(activity).apply { text = "Downloaden…"; textSize = 15f }
        val box = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad / 2, pad, 0)
            addView(label)
            addView(bar)
        }
        progress = AlertDialog.Builder(activity)
            .setTitle("Update ${info?.versionName ?: ""}")
            .setView(box)
            .setCancelable(false)
            .setNegativeButton("Annuleren") { _, _ -> cancelled = true }
            .show()
        progressBar = WeakReference(bar)
        progressLabel = WeakReference(label)
    }

    private var progressBar: WeakReference<ProgressBar>? = null
    private var progressLabel: WeakReference<TextView>? = null

    private fun setStatus(text: String, pct: Int) {
        if (silent) return
        main.post {
            progressLabel?.get()?.text = text
            progressBar?.get()?.let { bar ->
                if (pct in 0..100) { bar.isIndeterminate = false; bar.progress = pct } else bar.isIndeterminate = true
            }
            if (text.startsWith("Installeren") || text.startsWith("Kies")) {
                progress?.getButton(AlertDialog.BUTTON_NEGATIVE)?.isEnabled = false
            }
        }
    }

    private fun dismissProgress() {
        try { progress?.dismiss() } catch (_: Exception) {}
        progress = null
    }

    private fun offerRetry() {
        val activity = activityRef?.get() ?: return
        val confirm = pendingConfirm ?: return
        if (activity.isFinishing || activity.isDestroyed) return
        dismissProgress()
        retryDialog = AlertDialog.Builder(activity)
            .setTitle("Update nog niet bevestigd")
            .setMessage("Het bevestigingsscherm van Android is gesloten zonder keuze. " +
                "Tik op 'Opnieuw' en kies daar 'Bijwerken'.")
            .setCancelable(false)
            .setPositiveButton("Opnieuw") { _, _ ->
                retryDialog = null
                if (activity.packageManager.packageInstaller.getSessionInfo(sessionId) == null) {
                    // The session is gone (installed, aborted or cleaned up by Android): nothing to confirm.
                    abandon(activity)
                    showFailure(Fail("Update niet afgerond", "Android heeft de update afgebroken. Probeer het opnieuw."))
                    return@setPositiveButton
                }
                showProgress()
                setStatus("Kies 'Bijwerken' in het scherm van Android…", -1)
                host?.suspendKiosk()
                try {
                    activity.startActivity(confirm)
                } catch (e: Exception) {
                    abandon(activity)
                    showFailure(Fail("Installeren mislukt", "Het bevestigingsscherm van Android kon niet worden geopend."))
                }
            }
            .setNegativeButton("Annuleren") { _, _ ->
                retryDialog = null
                abandon(activity)
                host?.log("Update geannuleerd")
            }
            .show()
    }

    private fun abandon(ctx: Context) {
        pendingConfirm = null
        busy = false
        try { ctx.packageManager.packageInstaller.abandonSession(sessionId) } catch (_: Exception) {}
        host?.resumeKiosk()
    }

    private fun showFailure(fail: Fail) {
        dismissProgress()
        host?.resumeKiosk()
        host?.log("Update mislukt: ${fail.title} – ${fail.text}")
        if (silent) return
        val activity = activityRef?.get() ?: return
        if (activity.isFinishing || activity.isDestroyed) return
        val b = AlertDialog.Builder(activity)
            .setTitle(fail.title)
            .setMessage(fail.text)
            .setPositiveButton("OK", null)
        val i = info
        if (fail.fallback && i != null) b.setNeutralButton("Via browser") { _, _ -> host?.browserFallback(i) }
        b.show()
    }

    companion object {
        private const val TAG = "Aanmeldkiosk"
        private const val RETRY_AFTER_MS = 30_000L
        private var current: ApkInstaller? = null

        fun onResult(ctx: Context, status: Int, message: String?, intent: Intent) {
            val c = current
            if (c == null) {
                RecoveryLog(ctx).add("Update-resultaat zonder lopende update (status $status)")
                return
            }
            c.handleResult(ctx, status, message, intent)
        }
    }
}
