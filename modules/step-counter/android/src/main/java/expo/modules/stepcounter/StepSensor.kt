package expo.modules.stepcounter

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Handler
import android.os.Looper

/** One reading of the hardware step counter. The sensor reports its current total right after it is switched on. */
object StepSensor {
  fun available(ctx: Context): Boolean = sensor(ctx) != null

  private fun sensor(ctx: Context): Sensor? =
    (ctx.getSystemService(Context.SENSOR_SERVICE) as SensorManager?)?.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)

  /** Calls back once with the total since boot, or null if there is no sensor, no permission or no answer in time. */
  fun read(ctx: Context, timeoutMs: Long, done: (Float?) -> Unit) {
    val sm = ctx.getSystemService(Context.SENSOR_SERVICE) as SensorManager?
    val s = sm?.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)
    if (sm == null || s == null) return done(null)
    val handler = Handler(Looper.getMainLooper())
    var finished = false
    lateinit var listener: SensorEventListener
    val finish = { v: Float? ->
      if (!finished) {
        finished = true
        sm.unregisterListener(listener)
        handler.removeCallbacksAndMessages(null)
        done(v)
      }
    }
    listener = object : SensorEventListener {
      override fun onSensorChanged(e: SensorEvent) {
        finish(e.values[0])
      }
      override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
    }
    val ok = try {
      sm.registerListener(listener, s, SensorManager.SENSOR_DELAY_NORMAL, 0, handler)
    } catch (e: SecurityException) {
      false
    }
    if (!ok) return finish(null)
    handler.postDelayed({ finish(null) }, timeoutMs)
  }
}
