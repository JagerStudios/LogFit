package expo.modules.stepcounter

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.suspendCancellableCoroutine
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume

/** Samples the step counter about every 15 minutes, even when the app is closed, so each day gets its steps. */
class StepWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
  override suspend fun doWork(): Result {
    val v = suspendCancellableCoroutine { cont ->
      StepSensor.read(applicationContext, 10_000) { if (cont.isActive) cont.resume(it) }
    }
    if (v != null) StepStore.record(applicationContext, v)
    return Result.success()
  }

  companion object {
    private const val NAME = "logfit-steps"

    fun schedule(ctx: Context) {
      val req = PeriodicWorkRequestBuilder<StepWorker>(15, TimeUnit.MINUTES).build()
      WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(NAME, ExistingPeriodicWorkPolicy.KEEP, req)
    }

    fun cancel(ctx: Context) {
      WorkManager.getInstance(ctx).cancelUniqueWork(NAME)
    }
  }
}
