package com.example

import android.Manifest
import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors
import org.json.JSONObject

class MainActivity : ComponentActivity() {

  private lateinit var webView: WebView
  private lateinit var assetLoader: WebViewAssetLoader
  private lateinit var updateManager: UpdateManager
  private var filePathCallback: ValueCallback<Array<Uri>>? = null
  private val ioExecutor = Executors.newSingleThreadExecutor()

  @Volatile private var pendingPngBytes: ByteArray? = null
  @Volatile private var pendingPngFileName: String? = null
  @Volatile private var pendingInstallFile: File? = null
  @Volatile private var lastKnownLatestVersionName: String = ""
  @Volatile private var lastKnownLatestVersionCode: Int = 0

  private val installPermissionLauncher =
    registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
      val apkFile = pendingInstallFile
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
        notifyWebUpdateEvent(
          JSONObject()
            .put("status", "permission_required")
            .put("message", "Izin instalasi belum diberikan. Aktifkan izin lalu tekan Coba lagi.")
            .put("currentVersionName", BuildConfig.VERSION_NAME)
            .put("currentVersionCode", BuildConfig.VERSION_CODE)
            .put("latestVersionName", lastKnownLatestVersionName)
            .put("latestVersionCode", lastKnownLatestVersionCode)
        )
      } else if (apkFile != null && apkFile.exists()) {
        launchInstallerIntent(apkFile)
      }
    }

  private val storagePermissionLauncher =
    registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
      val bytes = pendingPngBytes
      val name = pendingPngFileName
      pendingPngBytes = null
      pendingPngFileName = null

      if (granted && bytes != null && name != null) {
        ioExecutor.execute { savePngLegacy(bytes, name) }
      } else if (!granted) {
        notifyWebSaveResult(false, "Izin penyimpanan ditolak")
      }
    }

  private val filePickerLauncher =
    registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
      val callback = filePathCallback ?: return@registerForActivityResult
      filePathCallback = null

      val uris: Array<Uri>? =
        if (result.resultCode == RESULT_OK) {
          val data = result.data
          val clipData = data?.clipData
          when {
            clipData != null && clipData.itemCount > 0 -> {
              Array(clipData.itemCount) { idx -> clipData.getItemAt(idx).uri }
            }
            data?.data != null -> arrayOf(data.data!!)
            else -> null
          }
        } else {
          null
        }

      callback.onReceiveValue(uris)
    }

  private inner class RenderBridge {
    @JavascriptInterface
    fun savePng(base64Png: String?, rawFileName: String?) {
      if (base64Png.isNullOrBlank()) {
        notifyWebSaveResult(false, "Data PNG kosong")
        return
      }

      val cleanFileName = sanitizePngFileName(rawFileName)

      ioExecutor.execute {
        val bytes =
          try {
            val payload =
              base64Png.substringAfter("base64,", base64Png).trim()
            Base64.decode(payload, Base64.DEFAULT)
          } catch (_: IllegalArgumentException) {
            notifyWebSaveResult(false, "Format Base64 PNG tidak valid")
            return@execute
          }

        if (bytes.size < 8 || !hasPngSignature(bytes)) {
          notifyWebSaveResult(false, "File hasil render bukan PNG yang valid")
          return@execute
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          savePngMediaStoreQ(bytes, cleanFileName)
        } else {
          val hasPerm =
            ContextCompat.checkSelfPermission(
              this@MainActivity,
              Manifest.permission.WRITE_EXTERNAL_STORAGE,
            ) == PackageManager.PERMISSION_GRANTED
          if (hasPerm) {
            savePngLegacy(bytes, cleanFileName)
          } else {
            pendingPngBytes = bytes
            pendingPngFileName = cleanFileName
            runOnUiThread {
              storagePermissionLauncher.launch(Manifest.permission.WRITE_EXTERNAL_STORAGE)
            }
          }
        }
      }
    }

    @JavascriptInterface
    fun getAppVersionJson(): String {
      return updateManager.currentVersionJson()
    }

    @JavascriptInterface
    fun checkForUpdate() {
      updateManager.checkForUpdate()
    }

    @JavascriptInterface
    fun downloadUpdate() {
      updateManager.downloadUpdate()
    }

    @JavascriptInterface
    fun cancelUpdate() {
      updateManager.cancelUpdate()
    }

    @JavascriptInterface
    fun installPendingApk() {
      val cachedApk = File(cacheDir, "updates/zonerays.apk")
      val target = pendingInstallFile?.takeIf { it.exists() } ?: cachedApk.takeIf { it.exists() }
      if (target == null) {
        notifyWebUpdateEvent(
          JSONObject()
            .put("status", "error")
            .put("message", "File APK pembaruan tidak ditemukan. Silakan unduh ulang.")
            .put("currentVersionName", BuildConfig.VERSION_NAME)
            .put("currentVersionCode", BuildConfig.VERSION_CODE)
            .put("latestVersionName", lastKnownLatestVersionName)
            .put("latestVersionCode", lastKnownLatestVersionCode)
        )
        return
      }
      runOnUiThread { installApk(target) }
    }
  }

  private fun savePngMediaStoreQ(bytes: ByteArray, fileName: String) {
    val resolver = applicationContext.contentResolver
    val relativePath = "${Environment.DIRECTORY_PICTURES}/Zonerays"
    val values =
      ContentValues().apply {
        put(MediaStore.Images.Media.DISPLAY_NAME, fileName)
        put(MediaStore.Images.Media.MIME_TYPE, "image/png")
        put(MediaStore.Images.Media.RELATIVE_PATH, relativePath)
        put(MediaStore.Images.Media.IS_PENDING, 1)
      }

    var insertedUri: Uri? = null
    try {
      insertedUri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
      if (insertedUri == null) {
        notifyWebSaveResult(false, "Gagal membuat file di MediaStore")
        return
      }

      val output = resolver.openOutputStream(insertedUri)
      if (output == null) {
        resolver.delete(insertedUri, null, null)
        notifyWebSaveResult(false, "Gagal membuka stream penyimpanan")
        return
      }

      output.use { stream ->
        stream.write(bytes)
        stream.flush()
      }

      val completeValues =
        ContentValues().apply { put(MediaStore.Images.Media.IS_PENDING, 0) }
      resolver.update(insertedUri, completeValues, null, null)

      notifyWebSaveResult(true, "Tersimpan: Pictures/Zonerays/$fileName")
    } catch (e: Exception) {
      if (insertedUri != null) {
        runCatching { resolver.delete(insertedUri, null, null) }
      }
      notifyWebSaveResult(false, "Gagal menyimpan PNG: ${e.message ?: "error"}")
    }
  }

  @Suppress("DEPRECATION")
  private fun savePngLegacy(bytes: ByteArray, fileName: String) {
    try {
      val picturesDir =
        Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES)
      val outDir = File(picturesDir, "Zonerays")
      if (!outDir.exists() && !outDir.mkdirs()) {
        notifyWebSaveResult(false, "Gagal membuat folder Pictures/Zonerays")
        return
      }

      val outFile = File(outDir, fileName)
      FileOutputStream(outFile).use { stream ->
        stream.write(bytes)
        stream.flush()
      }

      MediaScannerConnection.scanFile(
        applicationContext,
        arrayOf(outFile.absolutePath),
        arrayOf("image/png"),
        null,
      )
      notifyWebSaveResult(true, "Tersimpan: Pictures/Zonerays/$fileName")
    } catch (e: Exception) {
      notifyWebSaveResult(false, "Gagal menyimpan PNG: ${e.message ?: "error"}")
    }
  }

  private fun sanitizePngFileName(rawName: String?): String {
    val fallbackStamp =
      SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
    val fallback = "zonerays_render_$fallbackStamp.png"
    val base = rawName?.trim().orEmpty()
    if (base.isEmpty()) return fallback
    val fileOnly = base.substringAfterLast('/').substringAfterLast('\\')
    val sanitized = fileOnly.replace(Regex("[^a-zA-Z0-9._-]"), "_")
    if (sanitized.isBlank() || sanitized == ".png") return fallback
    return if (sanitized.lowercase(Locale.US).endsWith(".png")) sanitized else "$sanitized.png"
  }

  private fun hasPngSignature(bytes: ByteArray): Boolean {
    return bytes[0] == 0x89.toByte() &&
      bytes[1] == 0x50.toByte() &&
      bytes[2] == 0x4E.toByte() &&
      bytes[3] == 0x47.toByte() &&
      bytes[4] == 0x0D.toByte() &&
      bytes[5] == 0x0A.toByte() &&
      bytes[6] == 0x1A.toByte() &&
      bytes[7] == 0x0A.toByte()
  }

  private fun notifyWebSaveResult(ok: Boolean, message: String) {
    val safeMessage = JSONObject.quote(message)
    runOnUiThread {
      if (::webView.isInitialized && !isDestroyed && !isFinishing) {
        webView.evaluateJavascript(
          "window.onZoneraysSaveResult && window.onZoneraysSaveResult($ok, $safeMessage);",
          null,
        )
      }
    }
  }

  private fun notifyWebUpdateEvent(payload: JSONObject) {
    val latestName = payload.optString("latestVersionName", "")
    val latestCode = payload.optInt("latestVersionCode", 0)
    if (latestName.isNotBlank()) lastKnownLatestVersionName = latestName
    if (latestCode > 0) lastKnownLatestVersionCode = latestCode
    val jsonStr = payload.toString()
    runOnUiThread {
      if (::webView.isInitialized && !isDestroyed && !isFinishing) {
        webView.evaluateJavascript(
          "window.onZoneraysUpdateEvent && window.onZoneraysUpdateEvent($jsonStr);",
          null,
        )
      }
    }
  }

  private fun handleInstallReady(apkFile: File) {
    pendingInstallFile = apkFile
    runOnUiThread { installApk(apkFile) }
  }

  private fun installApk(apkFile: File) {
    if (!apkFile.exists()) {
      notifyWebUpdateEvent(
        JSONObject()
          .put("status", "error")
          .put("message", "File APK tidak ditemukan.")
          .put("currentVersionName", BuildConfig.VERSION_NAME)
          .put("currentVersionCode", BuildConfig.VERSION_CODE)
          .put("latestVersionName", lastKnownLatestVersionName)
          .put("latestVersionCode", lastKnownLatestVersionCode)
      )
      return
    }

    pendingInstallFile = apkFile

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
      notifyWebUpdateEvent(
        JSONObject()
          .put("status", "permission_required")
          .put("message", "Izinkan aplikasi memasang paket dari sumber ini, lalu kembali ke aplikasi.")
          .put("currentVersionName", BuildConfig.VERSION_NAME)
          .put("currentVersionCode", BuildConfig.VERSION_CODE)
          .put("latestVersionName", lastKnownLatestVersionName)
          .put("latestVersionCode", lastKnownLatestVersionCode)
      )
      val settingsIntent =
        Intent(
          Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
          Uri.parse("package:$packageName"),
        )
      try {
        installPermissionLauncher.launch(settingsIntent)
      } catch (_: ActivityNotFoundException) {
        notifyWebUpdateEvent(
          JSONObject()
            .put("status", "error")
            .put("message", "Tidak dapat membuka pengaturan izin instalasi.")
            .put("currentVersionName", BuildConfig.VERSION_NAME)
            .put("currentVersionCode", BuildConfig.VERSION_CODE)
        )
      }
      return
    }

    launchInstallerIntent(apkFile)
  }

  private fun launchInstallerIntent(apkFile: File) {
    try {
      val apkUri = FileProvider.getUriForFile(this, "$packageName.fileprovider", apkFile)
      val installIntent =
        Intent(Intent.ACTION_VIEW).apply {
          setDataAndType(apkUri, "application/vnd.android.package-archive")
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
      startActivity(installIntent)
    } catch (e: Exception) {
      notifyWebUpdateEvent(
        JSONObject()
          .put("status", "error")
          .put("message", "Gagal membuka pemasang APK: ${e.message ?: "error"}")
          .put("currentVersionName", BuildConfig.VERSION_NAME)
          .put("currentVersionCode", BuildConfig.VERSION_CODE)
          .put("latestVersionName", lastKnownLatestVersionName)
          .put("latestVersionCode", lastKnownLatestVersionCode)
      )
    }
  }

  @SuppressLint("SetJavaScriptEnabled")
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge()
    applyFullscreenMode()

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      window.attributes =
        window.attributes.apply {
          layoutInDisplayCutoutMode =
            WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        }
    }

    WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)

    updateManager = UpdateManager(applicationContext, ::notifyWebUpdateEvent, ::handleInstallReady)

    assetLoader =
      WebViewAssetLoader.Builder()
        .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
        .build()

    webView =
      WebView(this).apply {
        layoutParams =
          ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT,
          )
        setBackgroundColor(BG_COLOR)
        overScrollMode = View.OVER_SCROLL_NEVER
        isVerticalScrollBarEnabled = false
        isHorizontalScrollBarEnabled = false

        // Disable built-in WebView long-press context menu
        isLongClickable = false
        isHapticFeedbackEnabled = false
        setOnLongClickListener { true }

        settings.apply {
          javaScriptEnabled = true
          domStorageEnabled = false
          allowFileAccess = false
          allowContentAccess = false
          mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
          setSupportZoom(false)
          builtInZoomControls = false
          displayZoomControls = false
          useWideViewPort = true
          loadWithOverviewMode = true
          mediaPlaybackRequiresUserGesture = true
          cacheMode = WebSettings.LOAD_DEFAULT
        }

        addJavascriptInterface(RenderBridge(), "ZoneraysBridge")

        webViewClient =
          object : WebViewClient() {
            override fun shouldInterceptRequest(
              view: WebView,
              request: WebResourceRequest,
            ): WebResourceResponse? {
              val url = request.url
              val response = assetLoader.shouldInterceptRequest(url) ?: return null
              return ensureModuleMimeType(url, response)
            }

            override fun shouldOverrideUrlLoading(
              view: WebView,
              request: WebResourceRequest,
            ): Boolean {
              // Keep navigation strictly locked inside the local appassets origin
              val host = request.url.host
              return host != APPASSETS_HOST
            }
          }

        webChromeClient =
          object : WebChromeClient() {
            override fun onShowFileChooser(
              webView: WebView?,
              filePathCallback: ValueCallback<Array<Uri>>?,
              fileChooserParams: FileChooserParams?,
            ): Boolean {
              this@MainActivity.filePathCallback?.onReceiveValue(null)
              this@MainActivity.filePathCallback = filePathCallback

              val openIntent =
                Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                  addCategory(Intent.CATEGORY_OPENABLE)
                  type = "*/*"
                  putExtra(
                    Intent.EXTRA_MIME_TYPES,
                    arrayOf(
                      "model/gltf-binary",
                      "model/gltf+json",
                      "application/json",
                      "text/json",
                      "text/plain",
                      "application/octet-stream",
                      "*/*",
                    ),
                  )
                }

              return try {
                filePickerLauncher.launch(openIntent)
                true
              } catch (_: ActivityNotFoundException) {
                try {
                  val fallbackIntent =
                    Intent(Intent.ACTION_GET_CONTENT).apply {
                      addCategory(Intent.CATEGORY_OPENABLE)
                      type = "*/*"
                    }
                  filePickerLauncher.launch(fallbackIntent)
                  true
                } catch (_: ActivityNotFoundException) {
                  this@MainActivity.filePathCallback?.onReceiveValue(null)
                  this@MainActivity.filePathCallback = null
                  false
                }
              }
            }
          }
      }

    setContentView(webView)
    webView.loadUrl(ENTRY_URL)
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) {
      applyFullscreenMode()
    }
  }

  override fun onResume() {
    super.onResume()
    webView.onResume()
    webView.resumeTimers()
    applyFullscreenMode()
  }

  override fun onPause() {
    webView.onPause()
    webView.pauseTimers()
    super.onPause()
  }

  override fun onDestroy() {
    pendingPngBytes = null
    pendingPngFileName = null
    pendingInstallFile = null
    if (::updateManager.isInitialized) {
      updateManager.shutdown()
    }
    ioExecutor.shutdownNow()
    filePathCallback?.onReceiveValue(null)
    filePathCallback = null
    (webView.parent as? ViewGroup)?.removeView(webView)
    webView.destroy()
    super.onDestroy()
  }

  private fun applyFullscreenMode() {
    WindowCompat.setDecorFitsSystemWindows(window, false)
    val controller = WindowInsetsControllerCompat(window, window.decorView)
    controller.systemBarsBehavior =
      WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    controller.hide(WindowInsetsCompat.Type.systemBars())
  }

  /**
   * Ensures ES module scripts, stylesheets, and HTML always return standard MIME types
   * across Android API versions (required for strict importmap module loading).
   */
  private fun ensureModuleMimeType(
    url: Uri,
    response: WebResourceResponse,
  ): WebResourceResponse {
    val path = url.path?.lowercase() ?: return response
    val forcedMime =
      when {
        path.endsWith(".js") || path.endsWith(".mjs") -> "text/javascript"
        path.endsWith(".css") -> "text/css"
        path.endsWith(".html") -> "text/html"
        path.endsWith(".json") -> "application/json"
        path.endsWith(".svg") -> "image/svg+xml"
        else -> null
      }
    if (forcedMime != null && response.mimeType != forcedMime) {
      response.mimeType = forcedMime
      response.encoding = "UTF-8"
    }
    return response
  }

  companion object {
    private const val APPASSETS_HOST = "appassets.androidplatform.net"
    private const val ENTRY_URL = "https://$APPASSETS_HOST/assets/index.html"
    private const val BG_COLOR = 0xFF0D1016.toInt()
  }
}
