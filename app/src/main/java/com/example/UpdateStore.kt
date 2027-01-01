package com.example

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import java.io.File
import java.util.concurrent.CopyOnWriteArraySet
import org.json.JSONObject

object UpdateStore {
  private const val PREFS_NAME = "zonerays_update_prefs"
  private const val KEY_LATEST_CODE = "latest_version_code"
  private const val KEY_LATEST_NAME = "latest_version_name"
  private const val KEY_APK_URL = "apk_url"
  private const val KEY_EXPECTED_SIZE = "expected_size"
  private const val KEY_DOWNLOADED_BYTES = "downloaded_bytes"
  private const val KEY_PERCENT = "percent"
  private const val KEY_STATUS = "status"
  private const val KEY_MESSAGE = "message"
  private const val KEY_AWAITING_INSTALL_PERM = "awaiting_install_permission"

  const val STATUS_IDLE = "idle"
  const val STATUS_CHECKING = "checking"
  const val STATUS_UPTODATE = "uptodate"
  const val STATUS_AVAILABLE = "available"
  const val STATUS_DOWNLOADING = "downloading"
  const val STATUS_PAUSED = "paused"
  const val STATUS_READY_TO_INSTALL = "ready_to_install"
  const val STATUS_PERMISSION_REQUIRED = "permission_required"
  const val STATUS_ERROR = "error"

  @Volatile var isDownloading: Boolean = false
  @Volatile var isAppInForeground: Boolean = false

  private val listeners = CopyOnWriteArraySet<(JSONObject) -> Unit>()

  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  fun addListener(listener: (JSONObject) -> Unit) {
    listeners.add(listener)
  }

  fun removeListener(listener: (JSONObject) -> Unit) {
    listeners.remove(listener)
  }

  fun dispatch(payload: JSONObject) {
    val copy = JSONObject(payload.toString())
    for (listener in listeners) {
      runCatching { listener(copy) }
    }
  }

  fun updatesDir(context: Context): File = File(context.applicationContext.cacheDir, "updates")

  fun partFile(context: Context): File = File(updatesDir(context), "zonerays.apk.part")

  fun finalFile(context: Context): File = File(updatesDir(context), "zonerays.apk")

  fun readMeta(context: Context): StoredMeta {
    val p = prefs(context)
    return StoredMeta(
      latestVersionCode = p.getInt(KEY_LATEST_CODE, 0),
      latestVersionName = p.getString(KEY_LATEST_NAME, "") ?: "",
      apkUrl = p.getString(KEY_APK_URL, "") ?: "",
      expectedSize = p.getLong(KEY_EXPECTED_SIZE, -1L),
      downloadedBytes = p.getLong(KEY_DOWNLOADED_BYTES, 0L),
      percent = p.getInt(KEY_PERCENT, 0),
      status = p.getString(KEY_STATUS, STATUS_IDLE) ?: STATUS_IDLE,
      message = p.getString(KEY_MESSAGE, "") ?: "",
      awaitingInstallPermission = p.getBoolean(KEY_AWAITING_INSTALL_PERM, false),
    )
  }

  fun saveReleaseMeta(
    context: Context,
    versionCode: Int,
    versionName: String,
    apkUrl: String,
    expectedSize: Long,
  ) {
    prefs(context).edit()
      .putInt(KEY_LATEST_CODE, versionCode)
      .putString(KEY_LATEST_NAME, versionName)
      .putString(KEY_APK_URL, apkUrl)
      .putLong(KEY_EXPECTED_SIZE, expectedSize)
      .apply()
  }

  fun saveProgressState(
    context: Context,
    status: String,
    message: String,
    percent: Int,
    downloadedBytes: Long,
    expectedSize: Long? = null,
  ) {
    val editor = prefs(context).edit()
      .putString(KEY_STATUS, status)
      .putString(KEY_MESSAGE, message)
      .putInt(KEY_PERCENT, percent.coerceIn(0, 100))
      .putLong(KEY_DOWNLOADED_BYTES, downloadedBytes.coerceAtLeast(0L))
    if (expectedSize != null) {
      editor.putLong(KEY_EXPECTED_SIZE, expectedSize)
    }
    editor.apply()
  }

  fun setAwaitingInstallPermission(context: Context, awaiting: Boolean) {
    prefs(context).edit().putBoolean(KEY_AWAITING_INSTALL_PERM, awaiting).apply()
  }

  fun isAwaitingInstallPermission(context: Context): Boolean {
    return prefs(context).getBoolean(KEY_AWAITING_INSTALL_PERM, false)
  }

  fun discardFilesAndReset(context: Context) {
    runCatching { partFile(context).delete() }
    runCatching { finalFile(context).delete() }
    prefs(context).edit().clear().apply()
  }

  fun discardFilesOnly(context: Context) {
    runCatching { partFile(context).delete() }
    runCatching { finalFile(context).delete() }
    prefs(context).edit()
      .putLong(KEY_DOWNLOADED_BYTES, 0L)
      .putInt(KEY_PERCENT, 0)
      .putBoolean(KEY_AWAITING_INSTALL_PERM, false)
      .apply()
  }

  fun hasZipSignature(file: File): Boolean {
    return runCatching {
      file.length() >= 1024L &&
        file.inputStream().use { input ->
          val header = ByteArray(4)
          input.read(header) == 4 &&
            header[0] == 0x50.toByte() &&
            header[1] == 0x4B.toByte() &&
            header[2] == 0x03.toByte() &&
            header[3] == 0x04.toByte()
        }
    }.getOrDefault(false)
  }

  @Suppress("DEPRECATION")
  fun getArchiveVersionCode(context: Context, apkFile: File): Pair<String, Int>? {
    if (!apkFile.exists()) return null
    return runCatching {
      val pm = context.applicationContext.packageManager
      val info =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          pm.getPackageArchiveInfo(apkFile.absolutePath, PackageManager.PackageInfoFlags.of(0))
        } else {
          pm.getPackageArchiveInfo(apkFile.absolutePath, 0)
        } ?: return@runCatching null
      val versionCode =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
          info.longVersionCode.toInt()
        } else {
          info.versionCode
        }
      Pair(info.packageName ?: "", versionCode)
    }.getOrNull()
  }

  fun verifyCompletedApk(
    context: Context,
    apkFile: File,
    expectedVersionCode: Int,
    expectedSize: Long,
  ): Boolean {
    if (!apkFile.exists() || !hasZipSignature(apkFile)) return false
    if (expectedSize > 0L && apkFile.length() != expectedSize) return false
    val archiveInfo = getArchiveVersionCode(context, apkFile)
    if (archiveInfo != null) {
      val (pkgName, archCode) = archiveInfo
      if (pkgName.isNotBlank() && pkgName != context.packageName) return false
      if (archCode <= BuildConfig.VERSION_CODE) return false
      if (expectedVersionCode > 0 && archCode != expectedVersionCode) return false
    } else if (expectedVersionCode <= BuildConfig.VERSION_CODE) {
      return false
    }
    return true
  }

  /**
   * Deletes cached APK / .part files once the installed app matches or exceeds the cached release.
   */
  fun cleanupIfInstalledOrStale(context: Context) {
    val meta = readMeta(context)
    val finalApk = finalFile(context)
    val partApk = partFile(context)

    if (finalApk.exists()) {
      val archiveInfo = getArchiveVersionCode(context, finalApk)
      val archCode = archiveInfo?.second ?: meta.latestVersionCode
      if (archCode in 1..BuildConfig.VERSION_CODE) {
        discardFilesAndReset(context)
        return
      }
    }

    if (meta.latestVersionCode in 1..BuildConfig.VERSION_CODE && (partApk.exists() || finalApk.exists())) {
      discardFilesAndReset(context)
    }
  }

  fun computePercent(downloaded: Long, total: Long): Int {
    if (total <= 0L) return 0
    return ((downloaded * 100L) / total).toInt().coerceIn(0, 100)
  }

  fun computePartialPercent(downloaded: Long, total: Long): Int {
    if (total <= 0L || downloaded <= 0L) return 0
    return ((downloaded * 100L) / total).toInt().coerceIn(0, 99)
  }

  fun buildStatePayload(
    context: Context,
    overrideStatus: String? = null,
    overrideMessage: String? = null,
  ): JSONObject {
    cleanupIfInstalledOrStale(context)
    val meta = readMeta(context)
    val finalApk = finalFile(context)
    val partApk = partFile(context)

    val hasValidFinal =
      meta.latestVersionCode > BuildConfig.VERSION_CODE &&
        verifyCompletedApk(context, finalApk, meta.latestVersionCode, meta.expectedSize)

    val partSize = if (partApk.exists()) partApk.length() else 0L
    val hasPartial =
      !hasValidFinal &&
        meta.latestVersionCode > BuildConfig.VERSION_CODE &&
        partSize > 0L &&
        meta.apkUrl.isNotBlank()

    val effectiveStatus =
      when {
        overrideStatus != null -> overrideStatus
        isDownloading -> STATUS_DOWNLOADING
        hasValidFinal && meta.status == STATUS_PERMISSION_REQUIRED -> STATUS_PERMISSION_REQUIRED
        hasValidFinal -> STATUS_READY_TO_INSTALL
        meta.status == STATUS_PAUSED && hasPartial -> STATUS_PAUSED
        meta.status == STATUS_ERROR && hasPartial -> STATUS_ERROR
        hasPartial -> STATUS_PAUSED
        else -> meta.status.ifBlank { STATUS_IDLE }
      }

    val effectiveDownloaded =
      when {
        hasValidFinal -> finalApk.length()
        isDownloading -> meta.downloadedBytes
        hasPartial -> partSize
        else -> meta.downloadedBytes
      }

    val effectivePercent =
      when {
        hasValidFinal -> 100
        isDownloading -> meta.percent.coerceIn(0, 100)
        hasPartial -> computePartialPercent(partSize, meta.expectedSize)
        else -> meta.percent.coerceIn(0, 100)
      }

    val effectiveMessage =
      when {
        overrideMessage != null -> overrideMessage
        effectiveStatus == STATUS_READY_TO_INSTALL -> "Pembaruan siap dipasang."
        effectiveStatus == STATUS_PERMISSION_REQUIRED ->
          "Izinkan pemasangan dari sumber ini untuk memasang pembaruan."
        effectiveStatus == STATUS_DOWNLOADING -> "Mengunduh pembaruan..."
        effectiveStatus == STATUS_PAUSED && hasPartial -> "Unduhan dijeda."
        else -> meta.message
      }

    return JSONObject()
      .put("status", effectiveStatus)
      .put("message", effectiveMessage)
      .put("currentVersionName", BuildConfig.VERSION_NAME)
      .put("currentVersionCode", BuildConfig.VERSION_CODE)
      .put("latestVersionName", meta.latestVersionName)
      .put("latestVersionCode", meta.latestVersionCode)
      .put("percent", effectivePercent)
      .put("downloadedBytes", effectiveDownloaded)
      .put("totalBytes", meta.expectedSize)
      .put("canResume", hasPartial)
      .put("apkReady", hasValidFinal)
      .put("isDownloading", isDownloading)
  }

  data class StoredMeta(
    val latestVersionCode: Int,
    val latestVersionName: String,
    val apkUrl: String,
    val expectedSize: Long,
    val downloadedBytes: Long,
    val percent: Int,
    val status: String,
    val message: String,
    val awaitingInstallPermission: Boolean,
  )
}
