package nl.aanmeldkiosk

import android.content.Context
import android.os.SystemClock
import java.security.MessageDigest

/**
 * Checks the admin PIN. After 5 wrong attempts input is blocked for 1 minute, doubling with each
 * further failure (max 30 minutes).
 */
object PinGuard {
    sealed class Result {
        object Ok : Result()
        data class Wrong(val attemptsLeft: Int) : Result()
        data class Locked(val seconds: Long) : Result()
    }

    private const val FREE_ATTEMPTS = 5
    private const val MAX_LOCK_MS = 30 * 60_000L

    private fun sp(ctx: Context) = ctx.applicationContext.getSharedPreferences("pinguard", Context.MODE_PRIVATE)

    /** Remaining lock time in seconds (0 = not locked). Uses elapsed time, so changing the clock doesn't help. */
    fun lockedSeconds(ctx: Context): Long {
        val sp = sp(ctx)
        val until = sp.getLong("lockUntil", 0L)
        val now = SystemClock.elapsedRealtime()
        // A reboot resets elapsedRealtime; keep the lock for its original duration in that case.
        if (until - now > MAX_LOCK_MS) { sp.edit().putLong("lockUntil", now + MAX_LOCK_MS).apply(); return MAX_LOCK_MS / 1000 }
        return if (until > now) (until - now + 999) / 1000 else 0
    }

    fun check(ctx: Context, entered: String, userPin: String, userPinHash: String = ""): Result {
        val locked = lockedSeconds(ctx)
        if (locked > 0) return Result.Locked(locked)
        val input = entered.trim()
        val ok = input.isNotEmpty() && (matchesUserPin(input, userPin) || KioskConfig.verifyPin(input, userPinHash))
        val sp = sp(ctx)
        if (ok) {
            sp.edit().putInt("fails", 0).putLong("lockUntil", 0L).apply()
            return Result.Ok
        }
        val fails = sp.getInt("fails", 0) + 1
        val edit = sp.edit().putInt("fails", fails)
        if (fails >= FREE_ATTEMPTS) {
            val lockMs = minOf(60_000L shl minOf(fails - FREE_ATTEMPTS, 5), MAX_LOCK_MS)
            edit.putLong("lockUntil", SystemClock.elapsedRealtime() + lockMs).apply()
            return Result.Locked(lockMs / 1000)
        }
        edit.apply()
        return Result.Wrong(FREE_ATTEMPTS - fails)
    }

    /** Dutch user-facing message for a failed check. */
    fun message(result: Result): String = when (result) {
        is Result.Ok -> ""
        is Result.Wrong -> "Onjuiste PIN"
        is Result.Locked -> "Te veel onjuiste pogingen. Probeer het over ${formatWait(result.seconds)} opnieuw."
    }

    private fun formatWait(seconds: Long) =
        if (seconds < 90) "$seconds seconden" else "${(seconds + 59) / 60} minuten"

    private fun matchesUserPin(input: String, userPin: String) =
        userPin.isNotEmpty() && MessageDigest.isEqual(input.toByteArray(), userPin.toByteArray())
}
