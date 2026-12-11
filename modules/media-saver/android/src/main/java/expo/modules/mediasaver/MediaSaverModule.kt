package expo.modules.mediasaver

import android.content.ContentValues
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/**
 * Saves an image into the phone's gallery (Pictures/LogFit) through MediaStore.
 * From Android 10 (API 29) an app may add its own files to shared storage without any
 * permission, so no READ/WRITE media permission is declared. Older phones report
 * `isAvailable() == false` and the app shares the image instead.
 */
class MediaSaverModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MediaSaver")

    Function("isAvailable") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q }

    AsyncFunction("saveImage") { fileUri: String, name: String, mime: String, promise: Promise ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
        promise.reject("ERR_UNSUPPORTED", "Saving needs Android 10 or newer", null)
        return@AsyncFunction
      }
      val ctx = appContext.reactContext
      if (ctx == null) {
        promise.reject("ERR_CONTEXT", "No Android context", null)
        return@AsyncFunction
      }
      val resolver = ctx.contentResolver
      val values = ContentValues().apply {
        put(MediaStore.Images.Media.DISPLAY_NAME, name)
        put(MediaStore.Images.Media.MIME_TYPE, mime)
        put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/LogFit")
        put(MediaStore.Images.Media.IS_PENDING, 1)
      }
      val collection = MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
      val target = resolver.insert(collection, values)
      if (target == null) {
        promise.reject("ERR_INSERT", "Could not create the gallery entry", null)
        return@AsyncFunction
      }
      try {
        val src = Uri.parse(fileUri)
        val input = if (src.scheme == "file" || src.scheme == null) File(src.path ?: fileUri).inputStream()
          else resolver.openInputStream(src) ?: throw IllegalStateException("Cannot open $fileUri")
        input.use { inp ->
          resolver.openOutputStream(target)?.use { out -> inp.copyTo(out) }
            ?: throw IllegalStateException("Cannot write to the gallery")
        }
        values.clear()
        values.put(MediaStore.Images.Media.IS_PENDING, 0)
        resolver.update(target, values, null, null)
        promise.resolve(target.toString())
      } catch (e: Exception) {
        resolver.delete(target, null, null)
        promise.reject("ERR_SAVE", e.message ?: "Saving failed", e)
      }
    }
  }
}
