package expo.modules.stepcounter

import android.content.Context
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class StepCounterModule : Module() {
  private val ctx: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("StepCounter")

    Function("isAvailable") { StepSensor.available(ctx) }

    /** Starts background sampling (kept across app restarts and reboots by WorkManager). */
    Function("start") { StepWorker.schedule(ctx) }

    /** Stops sampling and forgets the counted days. */
    Function("stop") {
      StepWorker.cancel(ctx)
      StepStore.reset(ctx)
    }

    /** Takes a fresh reading, then returns steps per day ("yyyy-MM-dd" -> steps). */
    AsyncFunction("sample") { promise: Promise ->
      val c = ctx
      StepSensor.read(c, 5_000) { v ->
        if (v != null) StepStore.record(c, v)
        promise.resolve(StepStore.days(c))
      }
    }
  }
}
