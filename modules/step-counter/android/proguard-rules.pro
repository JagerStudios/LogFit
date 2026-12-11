# Applied to the app's release build (consumer rules).
# WorkManager creates its Room database and our worker by reflection. R8 removed the
# no-argument constructor of WorkDatabase_Impl, so the app crashed on start with
# NoSuchMethodException: androidx.work.impl.WorkDatabase_Impl.<init> [].
-keep class * extends androidx.room.RoomDatabase { <init>(...); }
-keep class androidx.work.impl.WorkDatabase_Impl { *; }
-keep class * extends androidx.work.ListenableWorker {
  public <init>(android.content.Context, androidx.work.WorkerParameters);
}
