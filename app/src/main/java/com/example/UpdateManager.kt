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
        val remoteVersionStr = fetchJsonString(LATEST_VERSION_URL)
        val remoteVersionObj = JSONObject(remoteVersionStr)
        val remoteCode = remoteVersionObj.optInt("versionCode", -1)
        val remoteName = remoteVersionObj.optString("versionName", "").trim()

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

        val apkUrl = LATEST_APK_URL

        // Discard cached .part and .apk if remote release changed (versionCode mismatch)
        val releaseChanged =
          cachedBefore.latestVersionCode > 0 && cachedBefore.latestVersionCode != remoteCode
        if (releaseChanged) {
          UpdateStore.discardFilesOnly(context)
        }

        // Preserve known expectedSize from previous download response header for the same release
        val preservedSize =
          if (!releaseChanged && cachedBefore.latestVersionCode == remoteCode && cachedBefore.expectedSize > 0L) {
            cachedBefore.expectedSize
          } else {
            -1L
          }

        UpdateStore.saveReleaseMeta(context, remoteCode, remoteName, apkUrl, preservedSize)

        // Already downloaded completely and matches remote version (and size if known) -> ready to install
        if (UpdateStore.verifyCompletedApk(context, cachedFinal, remoteCode, preservedSize)) {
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
          val pct = UpdateStore.computePartialPercent(partSize, preservedSize)
          UpdateStore.saveProgressState(
            context,
            UpdateStore.STATUS_PAUSED,
            if (pct > 0) "Unduhan sebelumnya tersimpan ($pct%)." else "Unduhan sebelumnya tersimpan.",
            pct,
            partSize,
            preservedSize,
          )
          UpdateStore.dispatch(
            UpdateStore.buildStatePayload(
              context,
              UpdateStore.STATUS_PAUSED,
              if (pct > 0) {
                "Unduhan sebelumnya tersimpan ($pct%). Tekan Lanjutkan."
              } else {
                "Unduhan sebelumnya tersimpan. Tekan Lanjutkan."
              },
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
          preservedSize,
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
      } catch (e: HttpRateLimitedException) {
        emitCheckError("Server sedang membatasi, coba lagi nanti.")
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
    val conn = openTrustedConnection(url, "application/json")
    try {
      val code = conn.responseCode
      if (code == HttpURLConnection.HTTP_NOT_FOUND) {
        throw HttpNotFoundException()
      }
      if (code == HttpURLConnection.HTTP_FORBIDDEN || code == 429) {
        throw HttpRateLimitedException()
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
    return host == "github.com" || host.endsWith(".githubusercontent.com")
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

  private class HttpRateLimitedException : Exception()

  companion object {
    const val LATEST_VERSION_URL =
      "https://github.com/menungsoordinarius-jpg/Zonerays/releases/latest/download/version.json"
    const val LATEST_APK_URL =
      "https://github.com/menungsoordinarius-jpg/Zonerays/releases/latest/download/zonerays.apk"
    private const val MAX_REDIRECTS = 5
  }
}
