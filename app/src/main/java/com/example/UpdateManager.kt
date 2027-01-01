package com.example

import android.content.Context
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import java.util.concurrent.Executors
import org.json.JSONObject

class UpdateManager(
  private val context: Context,
) {
  private val executor = Executors.newSingleThreadExecutor()

  fun currentVersionJson(): String {
    return JSONObject()
      .apply {
        put("versionCode", BuildConfig.VERSION_CODE)
        put("versionName", BuildConfig.VERSION_NAME)
      }
      .toString()
  }

  fun currentUpdateStateJson(): String {
    return UpdateStore.buildStatePayload(context).toString()
  }

  fun checkForUpdate() {
    // If actively downloading in Foreground Service, emit current live state without interrupting
    if (UpdateStore.isDownloading) {
      UpdateStore.dispatch(UpdateStore.buildStatePayload(context))
      return
    }

    executor.execute {
      UpdateStore.cleanupIfInstalledOrStale(context)
      val cachedBefore = UpdateStore.readMeta(context)
      val cachedFinal = UpdateStore.finalFile(context)
      val cachedPart = UpdateStore.partFile(context)
      val cachedFinalValid =
        cachedBefore.latestVersionCode > BuildConfig.VERSION_CODE &&
          UpdateStore.verifyCompletedApk(
            context,
            cachedFinal,
            cachedBefore.latestVersionCode,
            cachedBefore.expectedSize,
          )

      UpdateStore.dispatch(
        UpdateStore.buildStatePayload(
          context,
          UpdateStore.STATUS_CHECKING,
          "Memeriksa pembaruan...",
        )
      )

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
          emitCheckError("File version.json tidak ditemukan pada rilis terbaru.")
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
          emitCheckError("Format version.json tidak valid.")
          return@execute
        }

        if (remoteCode <= BuildConfig.VERSION_CODE) {
          UpdateStore.discardFilesAndReset(context)
          UpdateStore.dispatch(
            JSONObject()
              .put("status", UpdateStore.STATUS_UPTODATE)
              .put("message", "Aplikasi sudah versi terbaru.")
              .put("currentVersionName", BuildConfig.VERSION_NAME)
              .put("currentVersionCode", BuildConfig.VERSION_CODE)
              .put("latestVersionName", remoteName)
              .put("latestVersionCode", remoteCode)
              .put("percent", 0)
              .put("downloadedBytes", 0L)
              .put("totalBytes", -1L)
              .put("canResume", false)
              .put("apkReady", false)
              .put("isDownloading", false)
          )
          return@execute
        }

        if (apkUrl.isNullOrBlank()) {
          emitCheckError("File zonerays.apk tidak ditemukan pada rilis v$remoteName.")
          return@execute
        }

        // Discard cached .part and .apk if remote release changed (versionCode or size mismatch)
        val releaseChanged =
          cachedBefore.latestVersionCode > 0 &&
            (cachedBefore.latestVersionCode != remoteCode ||
              (apkSize > 0L && cachedBefore.expectedSize > 0L && cachedBefore.expectedSize != apkSize))
        if (releaseChanged) {
          UpdateStore.discardFilesOnly(context)
        }

        UpdateStore.saveReleaseMeta(context, remoteCode, remoteName, apkUrl, apkSize)

        // Already downloaded completely and matches remote version + size -> ready to install directly
        if (UpdateStore.verifyCompletedApk(context, cachedFinal, remoteCode, apkSize)) {
          UpdateStore.saveProgressState(
            context,
            UpdateStore.STATUS_READY_TO_INSTALL,
            "Pembaruan siap dipasang.",
            100,
            cachedFinal.length(),
            cachedFinal.length(),
          )
          UpdateStore.dispatch(
            UpdateStore.buildStatePayload(
              context,
              UpdateStore.STATUS_READY_TO_INSTALL,
              "Pembaruan sudah diunduh dan siap dipasang.",
            )
          )
          return@execute
        }

        // Partial download exists for this exact release -> offer resume
        val partSize = if (cachedPart.exists()) cachedPart.length() else 0L
        if (partSize > 0L) {
          val pct = UpdateStore.computePartialPercent(partSize, apkSize)
          UpdateStore.saveProgressState(
            context,
            UpdateStore.STATUS_PAUSED,
            "Unduhan sebelumnya tersimpan ($pct%).",
            pct,
            partSize,
            apkSize,
          )
          UpdateStore.dispatch(
            UpdateStore.buildStatePayload(
              context,
              UpdateStore.STATUS_PAUSED,
              "Unduhan sebelumnya tersimpan ($pct%). Tekan Lanjutkan.",
            )
          )
          return@execute
        }

        UpdateStore.saveProgressState(
          context,
          UpdateStore.STATUS_AVAILABLE,
          "Pembaruan tersedia.",
          0,
          0L,
          apkSize,
        )
        UpdateStore.dispatch(
          UpdateStore.buildStatePayload(
            context,
            UpdateStore.STATUS_AVAILABLE,
            "Pembaruan tersedia.",
          )
        )
      } catch (_: HttpNotFoundException) {
        UpdateStore.dispatch(
          UpdateStore.buildStatePayload(
            context,
            UpdateStore.STATUS_UPTODATE,
            "Belum ada rilis tersedia.",
          )
        )
      } catch (e: Exception) {
        // Offline / failure fallback: keep already-downloaded APK ready to install
        if (cachedFinalValid) {
          UpdateStore.saveProgressState(
            context,
            UpdateStore.STATUS_READY_TO_INSTALL,
            "Pembaruan sudah diunduh dan siap dipasang.",
            100,
            cachedFinal.length(),
            cachedFinal.length(),
          )
          UpdateStore.dispatch(
            UpdateStore.buildStatePayload(
              context,
              UpdateStore.STATUS_READY_TO_INSTALL,
              "Pembaruan sudah diunduh dan siap dipasang.",
            )
          )
          return@execute
        }

        val msg =
          when {
            isNetworkError(e) -> "Tidak ada koneksi internet atau server tidak dapat dijangkau."
            else -> e.message ?: "Gagal memeriksa pembaruan."
          }
        emitCheckError(msg)
      }
    }
  }

  fun shutdown() {
    // Do NOT cancel Foreground Service here — background download must continue.
    executor.shutdownNow()
  }

  private fun emitCheckError(message: String) {
    UpdateStore.dispatch(
      UpdateStore.buildStatePayload(context, UpdateStore.STATUS_ERROR, message)
    )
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

  private fun isNetworkError(e: Exception): Boolean {
    return e is java.net.UnknownHostException ||
      e is java.net.SocketTimeoutException ||
      e is java.net.ConnectException ||
      e is java.net.NoRouteToHostException ||
      e is javax.net.ssl.SSLException ||
      e is java.io.InterruptedIOException
  }

  private class HttpNotFoundException : Exception()

  companion object {
    const val LATEST_RELEASE_URL =
      "https://api.github.com/repos/menungsoordinarius-jpg/Zonerays/releases/latest"
    private const val MAX_REDIRECTS = 5
  }
}
