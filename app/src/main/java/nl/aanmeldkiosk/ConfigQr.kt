package nl.aanmeldkiosk

import android.app.Activity
import android.graphics.Bitmap
import android.graphics.Color
import android.view.ViewGroup
import android.widget.ImageView
import android.widget.LinearLayout
import androidx.appcompat.app.AlertDialog
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.MultiFormatWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import com.journeyapps.barcodescanner.ScanOptions

/** Dialogs around the setup QR code: scanning options, export as QR, confirming an import. */
object ConfigQr {
    fun scanOptions(): ScanOptions = ScanOptions()
        .setDesiredBarcodeFormats(ScanOptions.QR_CODE)
        .setPrompt("Richt de camera op de instel-QR-code")
        .setBeepEnabled(false)
        .setOrientationLocked(false)

    fun bitmap(text: String, size: Int): Bitmap {
        val hints = mapOf(EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.L, EncodeHintType.MARGIN to 2)
        val m = MultiFormatWriter().encode(text, BarcodeFormat.QR_CODE, size, size, hints)
        val px = IntArray(m.width * m.height)
        for (y in 0 until m.height) for (x in 0 until m.width) px[y * m.width + x] = if (m.get(x, y)) Color.BLACK else Color.WHITE
        return Bitmap.createBitmap(px, m.width, m.height, Bitmap.Config.RGB_565)
    }

    /** Shows the current settings as a QR code (without site texts when it doesn't fit otherwise). */
    fun showExport(a: Activity, prefs: KioskPrefs) {
        var text = KioskConfig.encode(KioskConfig.export(prefs))
        var note = ""
        if (text.length > KioskConfig.MAX_QR_CHARS) {
            text = KioskConfig.encode(KioskConfig.export(prefs, includeTexts = false))
            note = "\n\nDe aangepaste teksten passen niet in de QR-code en zijn weggelaten. Wil je alles meenemen? Gebruik Beheermenu > Instellingen exporteren naar bestand."
        }
        if (text.length > KioskConfig.MAX_QR_CHARS) {
            AlertDialog.Builder(a).setTitle("Te veel instellingen voor één QR-code")
                .setMessage("Vooral eigen CSS maakt de instellingen te groot. Gebruik Beheermenu > Instellingen exporteren naar bestand, of zet ze in een online instellingenbestand en gebruik een QR-code met alleen dat adres (zie de QR-generator).")
                .setPositiveButton("OK", null).show()
            return
        }
        val dm = a.resources.displayMetrics
        val size = (minOf(dm.widthPixels, dm.heightPixels) * 0.7).toInt()
        val box = LinearLayout(a).apply {
            orientation = LinearLayout.VERTICAL
            val pad = (16 * dm.density).toInt()
            setPadding(pad, pad, pad, 0)
            addView(ImageView(a).apply { setImageBitmap(bitmap(text, size)); adjustViewBounds = true },
                LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
            addView(Ui.body(a,
                "Scan deze code op een nieuwe tablet in de installatiewizard of via Beheermenu > Instellingen importeren (QR).\n\n" +
                    "Bevat de beheer-PIN alleen als versleutelde hash. Een korte PIN is daaruit toch te raden: " +
                    "bewaar of deel deze QR-code net zo zorgvuldig als de PIN zelf.$note", 14f))
        }
        AlertDialog.Builder(a).setTitle("Instellingen als QR-code")
            .setView(android.widget.ScrollView(a).apply { addView(box) })
            .setPositiveButton("Sluiten", null).show()
    }

    /** Asks for confirmation, then applies the document; [done] gets the result, [onCancel] runs when nothing is imported. */
    fun confirmImport(a: Activity, prefs: KioskPrefs, text: String, source: String = "QR-code", more: (() -> Unit)? = null,
                      onCancel: () -> Unit = {}, done: (KioskConfig.Result) -> Unit) {
        val json = KioskConfig.decode(text)
        if (json == null) {
            val file = source == "bestand"
            AlertDialog.Builder(a).setTitle(if (file) "Geen instellingenbestand" else "Geen instel-QR-code")
                .setMessage(if (file) "Dit bestand bevat geen kiosk-instellingen." else "Deze QR-code bevat geen kiosk-instellingen.")
                .setPositiveButton("OK") { _, _ -> onCancel() }.setCancelable(false).show()
            return
        }
        val lines = mutableListOf<String>()
        json.optString("name").takeIf { it.isNotBlank() }?.let { lines += "Naam: $it" }
        json.optString("url").takeIf { it.isNotBlank() }?.let { lines += "Startadres: " + if (it == KioskPrefs.DEFAULT_URL) "aanmeldsite (standaard)" else it }
        json.optString("profile").takeIf { it.isNotBlank() }?.let { lines += "Siteprofiel: $it" }
        if (json.has("pin")) lines += "Beheer-PIN: wordt ingesteld"
        json.optString("configUrl").takeIf { it.isNotBlank() }?.let { lines += "Online instellingen: $it" }
        lines += "${json.length() - 1} instelling(en) in totaal"
        AlertDialog.Builder(a).setTitle("Instellingen importeren?")
            .setMessage(lines.joinToString("\n") + "\n\nOntbrekende instellingen blijven zoals ze zijn.")
            .setCancelable(false)
            .setNegativeButton("Annuleren") { _, _ -> onCancel() }
            .setPositiveButton("Importeren") { _, _ ->
                val r = KioskConfig.apply(a, prefs, json, source)
                if (!r.ok) {
                    AlertDialog.Builder(a).setTitle("Niet geïmporteerd").setMessage(r.error).setPositiveButton("OK", null).show()
                }
                if (!r.ok || more == null) { done(r); return@setPositiveButton }
                // Settings may come in two codes: offer the next scan before moving on.
                val shown = if (r.changes.isEmpty()) "Geen wijzigingen" else r.changes.take(12).joinToString("\n") +
                    if (r.changes.size > 12) "\n… en ${r.changes.size - 12} meer" else ""
                AlertDialog.Builder(a).setTitle("Instellingen geïmporteerd").setMessage(shown)
                    .setCancelable(false)
                    .setNeutralButton("Nog een code scannen") { _, _ -> more() }
                    .setPositiveButton("Klaar") { _, _ -> done(r) }.show()
            }.show()
    }
}
