package com.example

import android.content.Context
import java.io.BufferedInputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import org.json.JSONObject

class UpdateManager(
  private val context: Context,
  private val onEvent: (JSONObject) -> Unit,
  private val onInstallReady: (File) -> Unit,
) {
  private val executor = Executors.newSingleThreadExecutor()
  private val cancelFlag = AtomicBoolean(false)

  @Volatile private var activeConnection: HttpURLConnection? = null
  @Volatile private var pendingApkUrl: String? = null
  @Volatile private var pendingApkSize: Long = -1L
  @Volatile private var pendingVersionName: String? = null
  @Volatile private var pendingVersionCode: Int = 0
  @Volatile private var isDownloading: Boolean = false

  fun currentVersionJson(): String {
    return JSONObject()
      .apply {
        put("versionCode", BuildConfig.VERSION_CODE)
        put("versionName", BuildConfig.VERSION_NAME)
      }
      .toString()
  }

  fun checkForUpdate() {
    if (isDownloading) return

    executor.execute {
      emitBase("checking", "Memeriksa pembaruan...")
      try {
        val releaseJson = fetchJsonString(LATEST_RELEASE_URL)
        val releaseObj = JSONObject(releaseJson)
        val assets = releaseObj.optJSONArray("assets")

        var versionJsonUrl: String? = null
        var apkUrl: String? = null
        var apkSize = -1L

        if (assets != null) {
          for (i in 0 until assets.length()) {
            val asset = assets.optJSONObject(i) ?: continue
            val name = asset.optString("name", "").trim()
            val url = asset.optString("browser_download_url", "").trim()
            if (name.equals("version.json", ignoreCase = true)) {
              versionJsonUrl = url
            } else if (name.equals("zonerays.apk", ignoreCase = true)) {
              apkUrl = url
              apkSize = asset.optLong("size", -1L)
            }
          }
        }

        if (versionJsonUrl.isNullOrBlank()) {
          emitError("File version.json tidak ditemukan pada rilis terbaru.")
          return@execute
        }

        val remoteVersionStr = fetchJsonString(versionJsonUrl)
        val remoteVersionObj = JSONObject(remoteVersionStr)
        val remoteCode = remoteVersionObj.optInt("versionCode", -1)
        val remoteName =
          remoteVersionObj.optString("versionName", "").ifBlank {
            releaseObj.optString("tag_name", "").removePrefix("v")
          }

        if (remoteCode <= 0 || remoteName.isBlank()) {
          emitError("Format version.json tidak valid.")
          return@execute
        }

        if (remoteCode <= BuildConfig.VERSION_CODE) {
          pendingApkUrl = null
          pendingApkSize = -1L
          pendingVersionName = remoteName
          pendingVersionCode = remoteCode
          onEvent(
            basePayload("uptodate", "Aplikasi sudah versi terbaru.")
              .put("latestVersionName", remoteName)
              .put("latestVersionCode", remoteCode)
          )
          return@execute
        }

        if (apkUrl.isNullOrBlank()) {
          emitError("File zonerays.apk tidak ditemukan pada rilis v$remoteName.")
          return@execute
        }

        pendingApkUrl = apkUrl
        pendingApkSize = apkSize
        pendingVersionName = remoteName
        pendingVersionCode = remoteCode

        onEvent(
          basePayload("available", "Pembaruan tersedia.")
            .put("latestVersionName", remoteName)
            .put("latestVersionCode", remoteCode)
            .put("apkSize", apkSize)
        )
      } catch (e: HttpNotFoundException) {
        emitBase("uptodate", "Belum ada rilis tersedia.")
      } catch (e: Exception) {
        val msg =
          when {
            isNetworkError(e) -> "Tidak ada koneksi internet atau server tidak dapat dijangkau."
            else -> e.message ?: "Gagal memeriksa pembaruan."
          }
        emitError(msg)
      }
    }
  }

  fun downloadUpdate() {
    val apkUrl = pendingApkUrl
    if (apkUrl.isNullOrBlank()) {
      emitError("Tidak ada pembaruan yang siap diunduh.")
      return
    }
    if (isDownloading) return

    cancelFlag.set(false)
    isDownloading = true

    executor.execute {
      val updatesDir = File(context.cacheDir, "updates")
      if (!updatesDir.exists() && !updatesDir.mkdirs()) {
        isDownloading = false
        emitError("Gagal menyiapkan folder unduhan.")
        return@execute
      }

      val partFile = File(updatesDir, "zonerays.apk.part")
      val finalFile = File(updatesDir, "zonerays.apk")
      if (partFile.exists()) partFile.delete()

      var conn: HttpURLConnection? = null
      try {
        emitProgress(0, 0L, pendingApkSize, "Mengunduh pembaruan...")
        conn = openTrustedConnection(apkUrl, "application/octet-stream")
        activeConnection = conn

        val code = conn.responseCode
        if (code !in 200..299) {
          throw IllegalStateException("Server mengembalikan HTTP $code.")
        }

        val headerLength = conn.contentLengthLong
        val totalBytes = if (headerLength > 0L) headerLength else pendingApkSize

        var downloaded = 0L
        var lastEmitTime = 0L
        var lastPercent = -1

        BufferedInputStream(conn.inputStream, BUFFER_SIZE).use { input ->
          FileOutputStream(partFile).use { output ->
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
              val pct =
                if (totalBytes > 0L) {
                  ((downloaded * 100L) / totalBytes).toInt().coerceIn(0, 100)
                } else {
                  0
                }
              if (pct != lastPercent || now - lastEmitTime >= 150L) {
                lastPercent = pct
                lastEmitTime = now
                emitProgress(pct, downloaded, totalBytes, "Mengunduh pembaruan...")
              }
            }
            output.flush()
          }
        }

        if (cancelFlag.get()) {
          partFile.delete()
          onEvent(
            basePayload("cancelled", "Unduhan dibatalkan.")
              .put("latestVersionName", pendingVersionName ?: "")
              .put("latestVersionCode", pendingVersionCode)
          )
          return@execute
        }

        if (partFile.length() < 1024L || !hasZipSignature(partFile)) {
          partFile.delete()
          emitError("File APK yang diunduh tidak valid atau rusak.")
          return@execute
        }

        if (finalFile.exists()) finalFile.delete()
        if (!partFile.renameTo(finalFile)) {
          partFile.copyTo(finalFile, overwrite = true)
          partFile.delete()
        }

        emitProgress(100, downloaded, if (totalBytes > 0L) totalBytes else downloaded, "Membuka pemasang...")
        onEvent(
          basePayload("downloaded", "Unduhan selesai. Membuka pemasang...")
            .put("percent", 100)
            .put("latestVersionName", pendingVersionName ?: "")
            .put("latestVersionCode", pendingVersionCode)
        )
        onInstallReady(finalFile)
      } catch (e: Exception) {
        partFile.delete()
        if (cancelFlag.get()) {
          onEvent(
            basePayload("cancelled", "Unduhan dibatalkan.")
              .put("latestVersionName", pendingVersionName ?: "")
              .put("latestVersionCode", pendingVersionCode)
          )
        } else {
          val msg =
            when {
              isNetworkError(e) -> "Unduhan gagal. Periksa koneksi internet Anda."
              else -> e.message ?: "Gagal mengunduh pembaruan."
            }
          emitError(msg)
        }
      } finally {
        activeConnection = null
        conn?.disconnect()
        isDownloading = false
      }
    }
  }

  fun cancelUpdate() {
    cancelFlag.set(true)
    val conn = activeConnection
    if (conn != null) {
      Thread { runCatching { conn.disconnect() } }.start()
    }
  }

  fun shutdown() {
    cancelUpdate()
    executor.shutdownNow()
  }

  private fun fetchJsonString(url: String): String {
    val conn = openTrustedConnection(url, "application/vnd.github+json")
    try {
      val code = conn.responseCode
      if (code == HttpURLConnection.HTTP_NOT_FOUND) {
        throw HttpNotFoundException()
      }
      if (code !in 200..299) {
        throw IllegalStateException("Gagal memuat data rilis (HTTP $code).")
      }
      return conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
    } finally {
      conn.disconnect()
    }
  }

  private fun openTrustedConnection(startUrl: String, acceptHeader: String): HttpURLConnection {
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
          setRequestProperty("User-Agent", "Zonerays-Android/${BuildConfig.VERSION_NAME}")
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

  private fun isTrustedGithubUrl(url: URL): Boolean {
    if (!url.protocol.equals("https", ignoreCase = true)) return false
    val host = url.host.lowercase(Locale.US)
    return host == "api.github.com" ||
      host == "github.com" ||
      host.endsWith(".githubusercontent.com")
  }

  private fun hasZipSignature(file: File): Boolean {
    return runCatching {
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

  private fun isNetworkError(e: Exception): Boolean {
    return e is java.net.UnknownHostException ||
      e is java.net.SocketTimeoutException ||
      e is java.net.ConnectException ||
      e is java.net.NoRouteToHostException ||
      e is javax.net.ssl.SSLException ||
      e is java.io.InterruptedIOException
  }

  private fun basePayload(status: String, message: String): JSONObject {
    return JSONObject()
      .put("status", status)
      .put("message", message)
      .put("currentVersionName", BuildConfig.VERSION_NAME)
      .put("currentVersionCode", BuildConfig.VERSION_CODE)
  }

  private fun emitBase(status: String, message: String) {
    onEvent(basePayload(status, message))
  }

  private fun emitProgress(percent: Int, downloaded: Long, total: Long, message: String) {
    onEvent(
      basePayload("downloading", message)
        .put("percent", percent)
        .put("downloadedBytes", downloaded)
        .put("totalBytes", total)
        .put("latestVersionName", pendingVersionName ?: "")
        .put("latestVersionCode", pendingVersionCode)
    )
  }

  private fun emitError(message: String) {
    val payload = basePayload("error", message)
    if (!pendingVersionName.isNullOrBlank()) {
      payload.put("latestVersionName", pendingVersionName)
      payload.put("latestVersionCode", pendingVersionCode)
    }
    onEvent(payload)
  }

  private class HttpNotFoundException : Exception()

  companion object {
    const val LATEST_RELEASE_URL =
      "https://api.github.com/repos/menungsoordinarius-jpg/Zonerays/releases/latest"
    private const val BUFFER_SIZE = 16 * 1024
    private const val MAX_REDIRECTS = 5
  }
}
