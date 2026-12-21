package nl.aanmeldkiosk

import android.app.Activity
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.text.InputType
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.appcompat.app.AlertDialog

/** Shared look for the kiosk's own screens (setup, PIN, admin menu, settings). */
object Ui {
    val BRAND = Color.parseColor("#0A81C4")
    val BRAND_DARK = Color.parseColor("#064C74")
    val BG = Color.parseColor("#F1F6FA")
    val TEXT = Color.parseColor("#1F2937")
    val MUTED = Color.parseColor("#6B7280")
    /** Explanations under settings: darker than MUTED for comfortable reading on older screens. */
    val HINT = Color.parseColor("#4B5563")
    val LINE = Color.parseColor("#DCE3EA")
    val DANGER = Color.parseColor("#B42318")

    fun dp(ctx: Context, v: Int) =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), ctx.resources.displayMetrics).toInt()

    fun rounded(ctx: Context, color: Int, radiusDp: Int = 14, stroke: Int? = null): GradientDrawable =
        GradientDrawable().apply {
            setColor(color)
            cornerRadius = dp(ctx, radiusDp).toFloat()
            if (stroke != null) setStroke(dp(ctx, 1), stroke)
        }

    private fun ripple(ctx: Context, base: Drawable, radiusDp: Int) =
        RippleDrawable(ColorStateList.valueOf(Color.argb(40, 0, 0, 0)), base, rounded(ctx, Color.BLACK, radiusDp))

    /**
     * Keeps a settings-style screen clear of the status/navigation bars, the ActionBar and the
     * keyboard. targetSdk 35+ forces edge-to-edge, and depending on the device the content can then
     * start under the ActionBar. So the top is measured from where the ActionBar really ends, and
     * the sides/bottom come from the insets. Padding only grows when something actually overlaps.
     */
    fun fitSystemBars(act: Activity) {
        val content = act.findViewById<ViewGroup>(android.R.id.content) ?: return
        var sides = androidx.core.graphics.Insets.NONE
        val update = {
            val loc = IntArray(2)
            content.getLocationInWindow(loc)
            val bar = act.window.decorView.findViewById<View>(androidx.appcompat.R.id.action_bar_container)
            val barBottom = if (bar != null && bar.isShown && bar.height > 0) {
                val b = IntArray(2); bar.getLocationInWindow(b); b[1] + bar.height
            } else sides.top
            val top = maxOf(0, barBottom - loc[1])
            if (content.paddingTop != top || content.paddingLeft != sides.left ||
                content.paddingRight != sides.right || content.paddingBottom != sides.bottom
            ) content.setPadding(sides.left, top, sides.right, sides.bottom)
        }
        androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(content) { _, insets ->
            val t = androidx.core.view.WindowInsetsCompat.Type.systemBars() or
                androidx.core.view.WindowInsetsCompat.Type.displayCutout()
            val bars = insets.getInsets(t)
            val ime = insets.getInsets(androidx.core.view.WindowInsetsCompat.Type.ime())
            sides = androidx.core.graphics.Insets.of(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
            content.post(update)
            insets
        }
        content.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ -> update() }
        content.post { androidx.core.view.ViewCompat.requestApplyInsets(content) }
    }

    private val WIDE get() = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)

    fun button(ctx: Context, label: String, primary: Boolean = true, onClick: () -> Unit): Button =
        Button(ctx).apply {
            text = label
            isAllCaps = false
            textSize = 17f
            typeface = Typeface.DEFAULT_BOLD
            minHeight = dp(ctx, 54)
            stateListAnimator = null
            setTextColor(if (primary) Color.WHITE else BRAND_DARK)
            background = ripple(
                ctx,
                if (primary) rounded(ctx, BRAND, 14) else rounded(ctx, Color.WHITE, 14, LINE),
                14,
            )
            setOnClickListener { onClick() }
        }

    /** White rounded card used to group form fields. */
    fun card(ctx: Context): LinearLayout = LinearLayout(ctx).apply {
        orientation = LinearLayout.VERTICAL
        background = rounded(ctx, Color.WHITE, 18, LINE)
        setPadding(dp(ctx, 20), dp(ctx, 12), dp(ctx, 20), dp(ctx, 18))
        elevation = dp(ctx, 1).toFloat()
    }

    fun cardParams(ctx: Context) = WIDE.apply { topMargin = dp(ctx, 14) }

    fun title(ctx: Context, t: String) = TextView(ctx).apply {
        text = t
        textSize = 26f
        typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        setTextColor(TEXT)
    }

    fun section(ctx: Context, t: String) = TextView(ctx).apply {
        text = t
        textSize = 18f
        typeface = Typeface.DEFAULT_BOLD
        setTextColor(TEXT)
        setPadding(0, dp(ctx, 8), 0, dp(ctx, 4))
    }

    fun body(ctx: Context, t: String, size: Float = 15f, color: Int = MUTED) = TextView(ctx).apply {
        text = t
        textSize = size
        setTextColor(color)
        setLineSpacing(0f, 1.15f)
    }

    fun input(ctx: Context, type: Int, value: String = "", hintText: String = "", multiLine: Boolean = false) =
        EditText(ctx).apply {
            inputType = type or if (multiLine) InputType.TYPE_TEXT_FLAG_MULTI_LINE else 0
            isSingleLine = !multiLine
            if (multiLine) { minLines = 3; gravity = Gravity.TOP or Gravity.START }
            setText(value)
            hint = hintText
            textSize = 16f
            setTextColor(TEXT)
            setHintTextColor(Color.parseColor("#9CA3AF"))
            background = rounded(ctx, Color.parseColor("#F8FAFC"), 12, LINE)
            setPadding(dp(ctx, 14), dp(ctx, 12), dp(ctx, 14), dp(ctx, 12))
            imeOptions = if (multiLine) EditorInfo.IME_ACTION_NONE else EditorInfo.IME_ACTION_DONE
        }

    fun pinInput(ctx: Context) = input(
        ctx, InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD
    ).apply {
        textSize = 26f
        gravity = Gravity.CENTER
        letterSpacing = 0.4f
        filters = arrayOf(android.text.InputFilter.LengthFilter(12))
    }

    fun gap(ctx: Context, h: Int) = View(ctx).apply { layoutParams = LinearLayout.LayoutParams(1, dp(ctx, h)) }

    /**
     * PIN prompt shared by the kiosk and setup screens. Accepts the admin PIN and the service
     * PIN via [PinGuard] (with its lockout). Wrong input keeps the dialog open.
     */
    fun askPin(
        activity: Activity,
        title: String,
        message: String?,
        onSuccess: () -> Unit,
        onCancel: () -> Unit = {},
    ) {
        val ctx = activity
        val prefs = KioskPrefs(ctx)
        val box = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(ctx, 24), dp(ctx, 4), dp(ctx, 24), 0)
        }
        if (message != null) box.addView(body(ctx, message).apply { setPadding(0, 0, 0, dp(ctx, 12)) })
        val input = pinInput(ctx)
        box.addView(input, WIDE)
        val error = body(ctx, "", 14f, DANGER).apply { setPadding(0, dp(ctx, 8), 0, 0); visibility = View.GONE }
        box.addView(error)
        val dialog = AlertDialog.Builder(ctx)
            .setTitle(title)
            .setView(box)
            .setCancelable(false)
            .setPositiveButton("Ontgrendelen", null)
            .setNegativeButton("Annuleren") { _, _ -> onCancel() }
            .create()
        dialog.window?.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE)
        dialog.setOnShowListener {
            val ok = dialog.getButton(AlertDialog.BUTTON_POSITIVE)
            val submit = {
                when (val r = PinGuard.check(ctx, input.text.toString(), prefs.pin, prefs.pinHash)) {
                    is PinGuard.Result.Ok -> { dialog.dismiss(); onSuccess() }
                    else -> {
                        input.setText("")
                        error.text = PinGuard.message(r)
                        error.visibility = View.VISIBLE
                    }
                }
            }
            ok.setOnClickListener { submit() }
            input.setOnEditorActionListener { _, _, _ -> submit(); true }
            input.requestFocus()
        }
        dialog.show()
    }

    /**
     * Choose the admin PIN (first time in the admin menu). Explains how to get back in, asks the PIN
     * twice and hands it to [onSaved]; cancelling changes nothing.
     */
    fun askNewPin(activity: Activity, onSaved: (String) -> Unit) {
        val ctx = activity
        val box = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(ctx, 24), dp(ctx, 4), dp(ctx, 24), 0)
        }
        box.addView(body(ctx, "Kies 4 tot 12 cijfers en schrijf de PIN op. Terug in het beheermenu: " +
            "tik 5 keer snel linksonder en voer de PIN in.").apply { setPadding(0, 0, 0, dp(ctx, 12)) })
        val first = pinInput(ctx).apply { imeOptions = EditorInfo.IME_ACTION_NEXT }
        box.addView(first, WIDE)
        box.addView(body(ctx, "Herhaal de PIN", 14f).apply { setPadding(0, dp(ctx, 10), 0, dp(ctx, 4)) })
        val repeat = pinInput(ctx).apply { imeOptions = EditorInfo.IME_ACTION_DONE }
        box.addView(repeat, WIDE)
        val error = body(ctx, "", 14f, DANGER).apply { setPadding(0, dp(ctx, 8), 0, 0); visibility = View.GONE }
        box.addView(error)
        val dialog = AlertDialog.Builder(ctx)
            .setTitle("Beheer-PIN instellen")
            // In een ScrollView: met het toetsenbord open (telefoon) blijft het tweede veld bereikbaar.
            .setView(ScrollView(ctx).apply { isFillViewport = true; addView(box) })
            .setCancelable(false)
            .setPositiveButton("PIN opslaan", null)
            .setNegativeButton("Annuleren", null)
            .create()
        dialog.window?.setSoftInputMode(
            WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE or WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
        )
        dialog.setOnShowListener {
            val submit = {
                val pin = first.text.toString().trim()
                val msg = when {
                    !KioskPrefs.isValidPin(pin) -> "De PIN moet 4 tot 12 cijfers zijn"
                    pin != repeat.text.toString().trim() -> "De PIN-codes zijn niet gelijk"
                    else -> null
                }
                if (msg == null) { dialog.dismiss(); onSaved(pin) }
                else { error.text = msg; error.visibility = View.VISIBLE; repeat.setText("") }
            }
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener { submit() }
            first.setOnEditorActionListener { _, _, _ -> repeat.requestFocus(); true }
            repeat.setOnEditorActionListener { _, _, _ -> submit(); true }
            first.requestFocus()
        }
        dialog.show()
    }
}
