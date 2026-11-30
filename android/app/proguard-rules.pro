# Release shrinking (R8). Libraries ship most of their own rules; these cover the reflective bits.

# Credential Manager finds the Play services provider by reflection (documented rule).
-if class androidx.credentials.CredentialManager
-keep class androidx.credentials.playservices.** {
  *;
}
-keep class com.google.android.libraries.identity.googleid.** { *; }

# WorkManager creates the owner's order/review checker by class name.
-keep class com.creativedimensionslb.shop.AdminAlertsWorker { <init>(android.content.Context, androidx.work.WorkerParameters); }

# Keep line numbers readable in Play crash reports.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# WorkManager's Room database is created by reflection.
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class androidx.work.impl.WorkDatabase_Impl { *; }
