package nl.aanmeldkiosk

import android.content.Context
import android.util.Log
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Small persistent log of recovery actions, viewable from the admin menu. */
class RecoveryLog(context: Context) {
    private val file = File(context.applicationContext.filesDir, "recovery.log")

    @Synchronized
    fun add(message: String) {
        Log.i(TAG, message)
        val stamp = SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(Date())
        try {
            file.appendText("$stamp  $message\n")
            if (file.length() > MAX_BYTES) {
                val lines = file.readLines()
                file.writeText(lines.takeLast(KEEP_LINES).joinToString("\n", postfix = "\n"))
            }
        } catch (e: Exception) {
            Log.w(TAG, "Kon logboek niet schrijven", e)
        }
    }

    @Synchronized
    fun read(): String = try {
        if (file.exists()) file.readLines().takeLast(KEEP_LINES).reversed().joinToString("\n") else ""
    } catch (e: Exception) {
        ""
    }

    @Synchronized
    fun clear() {
        file.delete()
    }

    companion object {
        private const val TAG = "AanmeldKiosk"
        private const val MAX_BYTES = 64 * 1024
        private const val KEEP_LINES = 300
    }
}
