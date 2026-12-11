package expo.modules.stepcounter

import android.content.Context
import android.provider.Settings
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Turns the phone's step counter (total steps since the phone booted) into steps per local day.
 * Each sample adds the steps taken since the previous sample to the day the sample is taken on.
 */
object StepStore {
  private const val PREFS = "logfit_steps"
  private const val KEEP_DAYS = 60

  private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun today(): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

  private fun bootCount(ctx: Context): Int =
    try {
      Settings.Global.getInt(ctx.contentResolver, Settings.Global.BOOT_COUNT)
    } catch (e: Settings.SettingNotFoundException) {
      -1
    }

  @Synchronized
  fun record(ctx: Context, counter: Float) {
    val p = prefs(ctx)
    val last = p.getFloat("last", -1f)
    val lastBoot = p.getInt("boot", -1)
    val boot = bootCount(ctx)
    val days = read(p.getString("days", null))

    if (last >= 0f) {
      // The counter restarts from 0 after a reboot: then everything it shows is new.
      val rebooted = (boot != -1 && lastBoot != -1 && boot != lastBoot) || counter < last
      val delta = if (rebooted) counter else counter - last
      if (delta > 0f) {
        val day = today()
        days[day] = (days[day] ?: 0) + delta.toInt()
      }
    }

    val kept = days.keys.sorted().takeLast(KEEP_DAYS).associateWith { days[it]!! }
    p.edit()
      .putFloat("last", counter)
      .putInt("boot", boot)
      .putString("days", JSONObject(kept).toString())
      .apply()
  }

  @Synchronized
  fun days(ctx: Context): Map<String, Int> = read(prefs(ctx).getString("days", null))

  @Synchronized
  fun reset(ctx: Context) {
    prefs(ctx).edit().clear().apply()
  }

  private fun read(json: String?): MutableMap<String, Int> {
    val out = mutableMapOf<String, Int>()
    if (json == null) return out
    val o = JSONObject(json)
    for (k in o.keys()) out[k] = o.getInt(k)
    return out
  }
}
