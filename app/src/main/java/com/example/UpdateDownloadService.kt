package com.example

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import java.io.BufferedInputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

class UpdateDownloadService : Service() {

  private val executor = Executors.newSingleThreadExecutor()
  private val cancelFlag = AtomicBoolean(false)

  @Volatile private var activeConnection: HttpURLConnection? = null
  @Volatile private var downloadRunning = false

  override fun onCreate() {
    super.onCreate()
    createNotificationChannel()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_CANCEL -> {
        requestCancel()
        return START_NOT_STICKY
      }
      ACTION_START_DOWNLOAD -> {
        startDownloadIfNeeded()
        return START_NOT_STICKY
      }
      else -> {
        stopSelf(startId)
        return START_NOT_STICKY
      }
    }
  }

  override fun onTimeout(startId: Int, fgsType: Int) {
    // API 35+ dataSync timeout safeguard: pause cleanly while keeping .part file
    requestCancel(timeoutMessage = "Unduhan dijeda oleh sistem. Tekan Lanjutkan.")
    super.onTimeout(startId, fgsType)
  }

  override fun onDestroy() {
    cancelFlag.set(true)
    disconnectActiveConnection()
    UpdateStore.isDownloading = false
    executor.shutdownNow()
    super.onDestroy()
  }

  private fun requestCancel(timeoutMessage: String? = null) {
    cancelFlag.set(true)
    disconnectActiveConnection()
    if (!downloadRunning) {
      val meta = UpdateStore.readMeta(this)
      val partSize = UpdateStore.partFile(this).takeIf { it.exists() }?.length() ?: 0L
      val pct = UpdateStore.computePartialPercent(partSize, meta.expectedSize)
      val msg = timeoutMessage ?: if (partSize > 0L) "Unduhan dijeda ($pct%)." else "Unduhan dibatalkan."
      UpdateStore.saveProgressState(this, UpdateStore.STATUS_PAUSED, msg, pct, partSize)
      UpdateStore.dispatch(UpdateStore.buildStatePayload(this, UpdateStore.STATUS_PAUSED, msg))
      stopForegroundAndCancelNotif()
      stopSelf()
    }
  }

  private fun startDownloadIfNeeded() {
    val meta = UpdateStore.readMeta(this)
    if (downloadRunning) {
      val notif = buildProgressNotification(meta.percent, meta.downloadedBytes, meta.expectedSize)
      startForegroundCompat(notif)
      UpdateStore.dispatch(UpdateStore.buildStatePayload(this))
      return
    }

    if (meta.apkUrl.isBlank() || meta.latestVersionCode <= BuildConfig.VERSION_CODE) {
      val payload =
        UpdateStore.buildStatePayload(
          this,
          UpdateStore.STATUS_ERROR,
          "Tidak ada pembaruan yang siap diunduh.",
        )
      UpdateStore.dispatch(payload)
      stopSelf()
      return
    }

    // If complete APK already exists and matches version + size, don't re-download
    val finalFile = UpdateStore.finalFile(this)
    if (UpdateStore.verifyCompletedApk(this, finalFile, meta.latestVersionCode, meta.expectedSize)) {
      UpdateStore.saveProgressState(
        this,
        UpdateStore.STATUS_READY_TO_INSTALL,
        "Pembaruan siap dipasang.",
        100,
        finalFile.length(),
        finalFile.length(),
      )
      showReadyNotification(meta.latestVersionName)
      UpdateStore.dispatch(
        UpdateStore.buildStatePayload(
          this,
          UpdateStore.STATUS_READY_TO_INSTALL,
          "Pembaruan siap dipasang.",
        )
      )
      if (UpdateStore.isAppInForeground) {
        sendBroadcastToOpenInstaller(finalFile)
      }
      stopSelf()
      return
    }

    cancelFlag.set(false)
    downloadRunning = true
    UpdateStore.isDownloading = true

    val existingPart = UpdateStore.partFile(this).takeIf { it.exists() }?.length() ?: 0L
    val startPct = UpdateStore.computePartialPercent(existingPart, meta.expectedSize)
    startForegroundCompat(buildProgressNotification(startPct, existingPart, meta.expectedSize))

    executor.execute {
      runDownloadTask(meta)
    }
  }

  private fun runDownloadTask(meta: UpdateStore.StoredMeta) {
    val updatesDir = UpdateStore.updatesDir(this)
    val partFile = UpdateStore.partFile(this)
    val finalFile = UpdateStore.finalFile(this)

    if (!updatesDir.exists() && !updatesDir.mkdirs()) {
      finishWithError("Gagal menyiapkan folder unduhan.", keepPart = true)
      return
    }

    var conn: HttpURLConnection? = null
    var downloaded = if (partFile.exists()) partFile.length() else 0L
    var totalBytes = meta.expectedSize

    try {
      // If a full-length .part already exists, verify directly without hitting network again
      if (totalBytes > 0L && downloaded == totalBytes && UpdateStore.hasZipSignature(partFile)) {
        promotePartToFinal(partFile, finalFile, downloaded, meta.latestVersionName)
        return
      } else if (totalBytes > 0L && downloaded > totalBytes) {
        partFile.delete()
        downloaded = 0L
      }

      val initialPct = UpdateStore.computePartialPercent(downloaded, totalBytes)
      emitDownloading(initialPct, downloaded, totalBytes)

      val requestRangeStart = if (downloaded > 0L) downloaded else 0L
      conn = openTrustedConnection(meta.apkUrl, "application/octet-stream", requestRangeStart)
      activeConnection = conn

      var code = conn.responseCode

      // Handle 416 Range Not Satisfiable (either already complete or stale part file)
      if (code == 416) {
        conn.disconnect()
        activeConnection = null
        if (totalBytes > 0L && downloaded == totalBytes && UpdateStore.hasZipSignature(partFile)) {
          promotePartToFinal(partFile, finalFile, downloaded, meta.latestVersionName)
          return
        }
        // Reset corrupt/oversized .part and retry fresh from byte 0
        partFile.delete()
        downloaded = 0L
        conn = openTrustedConnection(meta.apkUrl, "application/octet-stream", 0L)
        activeConnection = conn
        code = conn.responseCode
      }

      val appendMode: Boolean
      when (code) {
        HttpURLConnection.HTTP_PARTIAL -> {
          // Server replied 206 Partial Content: append to existing .part file
          val contentRange = conn.getHeaderField("Content-Range")
          val rangeTotal = parseContentRangeTotal(contentRange)
          val rangeStart = parseContentRangeStart(contentRange)
          if (requestRangeStart > 0L && rangeStart != null && rangeStart != requestRangeStart) {
            // Range offset mismatch -> safely restart from zero
            appendMode = false
            downloaded = 0L
          } else {
            appendMode = requestRangeStart > 0L
          }
          totalBytes =
            when {
              rangeTotal != null && rangeTotal > 0L -> rangeTotal
              conn.contentLengthLong > 0L -> downloaded + conn.contentLengthLong
              else -> totalBytes
            }
        }
        HttpURLConnection.HTTP_OK -> {
          // Server replied 200 OK: ignore partial file and restart from zero
          appendMode = false
          downloaded = 0L
          if (conn.contentLengthLong > 0L) {
            totalBytes = conn.contentLengthLong
          }
        }
        HttpURLConnection.HTTP_FORBIDDEN, 429 -> {
          throw IllegalStateException("Server sedang membatasi, coba lagi nanti.")
        }
        else -> {
          throw IllegalStateException("Server mengembalikan HTTP $code.")
        }
      }

      if (totalBytes > 0L && totalBytes != meta.expectedSize) {
        UpdateStore.saveReleaseMeta(
          this,
          meta.latestVersionCode,
          meta.latestVersionName,
          meta.apkUrl,
          totalBytes,
        )
      }

      var lastEmitTime = 0L
      var lastPercent = -1

      BufferedInputStream(conn.inputStream, BUFFER_SIZE).use { input ->
        FileOutputStream(partFile, appendMode).use { output ->
          val buf = ByteArray(BUFFER_SIZE)
          while (true) {
            if (cancelFlag.get()) {
              output.flush()
              break
            }
            val read = input.read(buf)
            if (read == -1) break
            output.write(buf, 0, read)
            downloaded += read

            val now = System.currentTimeMillis()
            val pct = UpdateStore.computePercent(downloaded, totalBytes)
            if (pct != lastPercent || now - lastEmitTime >= 250L) {
              lastPercent = pct
              lastEmitTime = now
              emitDownloading(pct, downloaded, totalBytes)
            }
          }
          output.flush()
        }
      }

      val savedSize = partFile.length()
      if (cancelFlag.get()) {
        val pct = UpdateStore.computePartialPercent(savedSize, totalBytes)
        val msg = "Unduhan dijeda ($pct%)."
        UpdateStore.saveProgressState(this, UpdateStore.STATUS_PAUSED, msg, pct, savedSize, totalBytes)
        UpdateStore.dispatch(UpdateStore.buildStatePayload(this, UpdateStore.STATUS_PAUSED, msg))
        stopForegroundAndCancelNotif()
        return
      }

      if (totalBytes > 0L && savedSize < totalBytes) {
        val pct = UpdateStore.computePartialPercent(savedSize, totalBytes)
        val msg = "Koneksi terputus ($pct%). Tekan Lanjutkan untuk meneruskan."
        UpdateStore.saveProgressState(this, UpdateStore.STATUS_ERROR, msg, pct, savedSize, totalBytes)
        UpdateStore.dispatch(UpdateStore.buildStatePayload(this, UpdateStore.STATUS_ERROR, msg))
        stopForegroundAndCancelNotif()
        return
      }

      if (savedSize < 1024L || !UpdateStore.hasZipSignature(partFile)) {
        partFile.delete()
        finishWithError("File APK yang diunduh tidak valid atau rusak.", keepPart = false)
        return
      }

      promotePartToFinal(partFile, finalFile, savedSize, meta.latestVersionName)
    } catch (e: Exception) {
      val currentSize = if (partFile.exists()) partFile.length() else 0L
      val pct = UpdateStore.computePartialPercent(currentSize, totalBytes)
      if (cancelFlag.get()) {
        val msg = if (currentSize > 0L) "Unduhan dijeda ($pct%)." else "Unduhan dibatalkan."
        UpdateStore.saveProgressState(this, UpdateStore.STATUS_PAUSED, msg, pct, currentSize, totalBytes)
        UpdateStore.dispatch(UpdateStore.buildStatePayload(this, UpdateStore.STATUS_PAUSED, msg))
        stopForegroundAndCancelNotif()
      } else {
        val msg =
          when {
            isNetworkError(e) && currentSize > 0L ->
              "Koneksi terputus ($pct%). Tekan Lanjutkan untuk meneruskan."
            isNetworkError(e) -> "Unduhan gagal. Periksa koneksi internet Anda."
            else -> e.message ?: "Gagal mengunduh pembaruan."
          }
        finishWithError(msg, keepPart = true)
      }
    } finally {
      activeConnection = null
      conn?.disconnect()
      UpdateStore.isDownloading = false
      downloadRunning = false
      stopSelf()
    }
  }

  private fun promotePartToFinal(
    partFile: File,
    finalFile: File,
    finalSize: Long,
    latestVersionName: String,
  ) {
    if (finalFile.exists()) finalFile.delete()
    if (!partFile.renameTo(finalFile)) {
      partFile.copyTo(finalFile, overwrite = true)
      partFile.delete()
    }
    UpdateStore.saveProgressState(
      this,
      UpdateStore.STATUS_READY_TO_INSTALL,
      "Pembaruan siap dipasang.",
      100,
      finalSize,
      finalSize,
    )
    val payload =
      UpdateStore.buildStatePayload(
        this,
        UpdateStore.STATUS_READY_TO_INSTALL,
        "Unduhan selesai. Siap dipasang.",
      )
    UpdateStore.dispatch(payload)
    stopForegroundCompat()
    showReadyNotification(latestVersionName)

    if (UpdateStore.isAppInForeground) {
      sendBroadcastToOpenInstaller(finalFile)
    }
  }

  private fun sendBroadcastToOpenInstaller(finalFile: File) {
    val intent =
      Intent(ACTION_INSTALL_READY).apply {
        setPackage(packageName)
        putExtra(EXTRA_APK_PATH, finalFile.absolutePath)
      }
    sendBroadcast(intent)
  }

  private fun finishWithError(message: String, keepPart: Boolean) {
    val meta = UpdateStore.readMeta(this)
    if (!keepPart) {
      runCatching { UpdateStore.partFile(this).delete() }
    }
    val currentSize = UpdateStore.partFile(this).takeIf { it.exists() }?.length() ?: 0L
    val pct = UpdateStore.computePartialPercent(currentSize, meta.expectedSize)
    UpdateStore.saveProgressState(
      this,
      UpdateStore.STATUS_ERROR,
      message,
      pct,
      currentSize,
      meta.expectedSize,
    )
    UpdateStore.dispatch(UpdateStore.buildStatePayload(this, UpdateStore.STATUS_ERROR, message))
    stopForegroundAndCancelNotif()
  }

  private fun emitDownloading(percent: Int, downloaded: Long, total: Long) {
    val msg = "Mengunduh pembaruan... $percent%"
    UpdateStore.saveProgressState(
      this,
      UpdateStore.STATUS_DOWNLOADING,
      msg,
      percent,
      downloaded,
      if (total > 0L) total else null,
    )
    updateProgressNotification(percent, downloaded, total)
    UpdateStore.dispatch(UpdateStore.buildStatePayload(this, UpdateStore.STATUS_DOWNLOADING, msg))
  }

  private fun openTrustedConnection(
    startUrl: String,
    acceptHeader: String,
    rangeStart: Long,
  ): HttpURLConnection {
    var currentUrl = startUrl
    var redirects = 0
    while (redirects <= MAX_REDIRECTS) {
      val parsed = URL(currentUrl)
      if (!isTrustedGithubUrl(parsed)) {
        throw SecurityException("URL update tidak diizinkan.")
      }
      val conn =
        (parsed.openConnection() as HttpURLConnection).apply {
          instanceFollowRedirects = false
          requestMethod = "GET"
          connectTimeout = 12_000
          readTimeout = 20_000
          setRequestProperty("Accept", acceptHeader)
          setRequestProperty("Accept-Encoding", "identity")
          setRequestProperty("User-Agent", "Zonerays-Android/${BuildConfig.VERSION_NAME}")
          if (rangeStart > 0L) {
            setRequestProperty("Range", "bytes=$rangeStart-")
          }
        }
      val status = conn.responseCode
      if (
        status == HttpURLConnection.HTTP_MOVED_PERM ||
          status == HttpURLConnection.HTTP_MOVED_TEMP ||
          status == HttpURLConnection.HTTP_SEE_OTHER ||
          status == 307 ||
          status == 308
      ) {
        val nextLocation = conn.getHeaderField("Location")
        conn.disconnect()
        if (nextLocation.isNullOrBlank()) {
          throw IllegalStateException("Redirect URL kosong.")
        }
        currentUrl = URL(parsed, nextLocation).toString()
        redirects += 1
        continue
      }
      return conn
    }
    throw IllegalStateException("Terlalu banyak redirect.")
  }

  private fun parseContentRangeStart(header: String?): Long? {
    if (header.isNullOrBlank()) return null
    val match = Regex("""bytes\s+(\d+)-(\d+)/(\d+|\*)""").find(header) ?: return null
    return match.groupValues[1].toLongOrNull()
  }

  private fun parseContentRangeTotal(header: String?): Long? {
    if (header.isNullOrBlank()) return null
    val match = Regex("""bytes\s+(\d+)-(\d+)/(\d+)""").find(header) ?: return null
    return match.groupValues[3].toLongOrNull()
  }

  private fun isTrustedGithubUrl(url: URL): Boolean {
    if (!url.protocol.equals("https", ignoreCase = true)) return false
    val host = url.host.lowercase(Locale.US)
    return host == "github.com" || host.endsWith(".githubusercontent.com")
  }

  private fun isNetworkError(e: Exception): Boolean {
    return e is java.net.UnknownHostException ||
      e is java.net.SocketTimeoutException ||
      e is java.net.ConnectException ||
      e is java.net.NoRouteToHostException ||
      e is javax.net.ssl.SSLException ||
      e is java.io.InterruptedIOException ||
      e is java.io.IOException
  }

  private fun disconnectActiveConnection() {
    val conn = activeConnection ?: return
    Thread { runCatching { conn.disconnect() } }.start()
  }

  private fun createNotificationChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val manager = getSystemService(NotificationManager::class.java) ?: return
      val channel =
        NotificationChannel(
          CHANNEL_ID,
          "Pembaruan Aplikasi",
          NotificationManager.IMPORTANCE_LOW,
        ).apply {
          description = "Menampilkan progres unduhan pembaruan Zonerays"
          setShowBadge(false)
        }
      manager.createNotificationChannel(channel)
    }
  }

  private fun openUpdatePendingIntent(): PendingIntent {
    val openIntent =
      Intent(this, MainActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        putExtra(EXTRA_OPEN_UPDATE_DIALOG, true)
      }
    return PendingIntent.getActivity(
      this,
      REQ_OPEN_DIALOG,
      openIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  private fun cancelPendingIntent(): PendingIntent {
    val cancelIntent =
      Intent(this, UpdateDownloadService::class.java).apply {
        action = ACTION_CANCEL
      }
    return PendingIntent.getService(
      this,
      REQ_CANCEL,
      cancelIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  private fun buildProgressNotification(percent: Int, downloaded: Long, total: Long): Notification {
    val safePct = percent.coerceIn(0, 100)
    val contentText =
      if (total > 0L) {
        "$safePct% • ${formatMb(downloaded)} / ${formatMb(total)}"
      } else {
        "$safePct% • ${formatMb(downloaded)}"
      }
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(android.R.drawable.stat_sys_download)
      .setContentTitle("Mengunduh pembaruan Zonerays")
      .setContentText(contentText)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setCategory(NotificationCompat.CATEGORY_PROGRESS)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setProgress(100, safePct, total <= 0L)
      .setContentIntent(openUpdatePendingIntent())
      .addAction(0, "Batal", cancelPendingIntent())
      .build()
  }

  private fun updateProgressNotification(percent: Int, downloaded: Long, total: Long) {
    val manager = getSystemService(NotificationManager::class.java) ?: return
    runCatching {
      manager.notify(NOTIF_ID_PROGRESS, buildProgressNotification(percent, downloaded, total))
    }
  }

  private fun showReadyNotification(versionName: String) {
    val manager = getSystemService(NotificationManager::class.java) ?: return
    val verText = if (versionName.isNotBlank()) "v$versionName siap dipasang." else "Pembaruan siap dipasang."
    val notif =
      NotificationCompat.Builder(this, CHANNEL_ID)
        .setSmallIcon(android.R.drawable.stat_sys_download_done)
        .setContentTitle("Pembaruan Zonerays siap")
        .setContentText("Ketuk untuk membuka dan memasang $verText")
        .setAutoCancel(true)
        .setOnlyAlertOnce(true)
        .setPriority(NotificationCompat.PRIORITY_DEFAULT)
        .setContentIntent(openUpdatePendingIntent())
        .build()
    runCatching { manager.notify(NOTIF_ID_READY, notif) }
  }

  private fun startForegroundCompat(notification: Notification) {
    val fgsType =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
      } else {
        0
      }
    ServiceCompat.startForeground(this, NOTIF_ID_PROGRESS, notification, fgsType)
  }

  private fun stopForegroundCompat() {
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
  }

  private fun stopForegroundAndCancelNotif() {
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    val manager = getSystemService(NotificationManager::class.java)
    runCatching { manager?.cancel(NOTIF_ID_PROGRESS) }
  }

  private fun formatMb(bytes: Long): String {
    val mb = bytes.coerceAtLeast(0L) / (1024.0 * 1024.0)
    return String.format(Locale.US, "%.1f MB", mb)
  }

  companion object {
    const val CHANNEL_ID = "zonerays_updates"
    const val NOTIF_ID_PROGRESS = 1001
    const val NOTIF_ID_READY = 1002
    const val REQ_OPEN_DIALOG = 2001
    const val REQ_CANCEL = 2002

    const val ACTION_START_DOWNLOAD = "com.sanny.zonerays.action.START_UPDATE_DOWNLOAD"
    const val ACTION_CANCEL = "com.sanny.zonerays.action.CANCEL_UPDATE_DOWNLOAD"
    const val ACTION_INSTALL_READY = "com.sanny.zonerays.action.UPDATE_INSTALL_READY"
    const val EXTRA_OPEN_UPDATE_DIALOG = "open_update_dialog"
    const val EXTRA_APK_PATH = "apk_path"

    private const val BUFFER_SIZE = 16 * 1024
    private const val MAX_REDIRECTS = 5

    fun startDownload(context: Context) {
      val intent =
        Intent(context.applicationContext, UpdateDownloadService::class.java).apply {
          action = ACTION_START_DOWNLOAD
        }
      androidx.core.content.ContextCompat.startForegroundService(context.applicationContext, intent)
    }

    fun cancelDownload(context: Context) {
      val intent =
        Intent(context.applicationContext, UpdateDownloadService::class.java).apply {
          action = ACTION_CANCEL
        }
      runCatching { context.applicationContext.startService(intent) }
    }
  }
}
