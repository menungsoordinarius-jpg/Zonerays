package com.example

import android.Manifest
import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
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
  @Volatile private var pendingOpenUpdateDialog: Boolean = false
  @Volatile private var webPageReady: Boolean = false
  @Volatile private var installLaunchedThisResume: Boolean = false

  private val updateEventListener: (JSONObject) -> Unit = { payload ->
    notifyWebUpdateEvent(payload)
  }

  private val installReadyReceiver =
    object : BroadcastReceiver() {
      override fun onReceive(context: Context?, intent: Intent?) {
        if (intent?.action != UpdateDownloadService.ACTION_INSTALL_READY) return
        val apkFile = UpdateStore.finalFile(this@MainActivity)
        if (apkFile.exists() && UpdateStore.isAppInForeground) {
          installApk(apkFile)
        }
      }
    }

  private val notificationPermissionLauncher =
    registerForActivityResult(ActivityResultContracts.RequestPermission()) {
      // Proceed with download regardless of notification permission so progress still works in popup
      UpdateDownloadService.startDownload(this)
    }

  private val installPermissionLauncher =
    registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
      handleReturnFromInstallPermissionSettings()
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
    fun getUpdateStateJson(): String {
      return updateManager.currentUpdateStateJson()
    }

    @JavascriptInterface
    fun checkForUpdate() {
      updateManager.checkForUpdate()
    }

    @JavascriptInterface
    fun downloadUpdate() {
      runOnUiThread { startUpdateDownloadWithPermission() }
    }

    @JavascriptInterface
    fun cancelUpdate() {
      UpdateDownloadService.cancelDownload(this@MainActivity)
    }

    @JavascriptInterface
    fun installPendingApk() {
      runOnUiThread {
        UpdateStore.cleanupIfInstalledOrStale(this@MainActivity)
        val meta = UpdateStore.readMeta(this@MainActivity)
        val cachedApk = UpdateStore.finalFile(this@MainActivity)
        val valid =
          meta.latestVersionCode > BuildConfig.VERSION_CODE &&
            UpdateStore.verifyCompletedApk(
              this@MainActivity,
              cachedApk,
              meta.latestVersionCode,
              meta.expectedSize,
            )
        if (!valid) {
          UpdateStore.dispatch(
            UpdateStore.buildStatePayload(
              this@MainActivity,
              UpdateStore.STATUS_ERROR,
              "File APK pembaruan tidak lengkap atau versi tidak cocok.",
            )
          )
          return@runOnUiThread
        }
        installApk(cachedApk)
      }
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

  private fun openUpdateDialogInWeb() {
    runOnUiThread {
      if (::webView.isInitialized && !isDestroyed && !isFinishing && webPageReady) {
        pendingOpenUpdateDialog = false
        webView.evaluateJavascript(
          "window.openZoneraysUpdateDialog && window.openZoneraysUpdateDialog();",
          null,
        )
      }
    }
  }

  private fun startUpdateDownloadWithPermission() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val granted =
        ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) ==
          PackageManager.PERMISSION_GRANTED
      if (!granted) {
        notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        return
      }
    }
    UpdateDownloadService.startDownload(this)
  }

  private fun handleReturnFromInstallPermissionSettings() {
    UpdateStore.cleanupIfInstalledOrStale(this)
    val meta = UpdateStore.readMeta(this)
    val apkFile = UpdateStore.finalFile(this)
    val apkValid =
      meta.latestVersionCode > BuildConfig.VERSION_CODE &&
        UpdateStore.verifyCompletedApk(this, apkFile, meta.latestVersionCode, meta.expectedSize)

    if (!apkValid) {
      UpdateStore.setAwaitingInstallPermission(this, false)
      return
    }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
      UpdateStore.saveProgressState(
        this,
        UpdateStore.STATUS_PERMISSION_REQUIRED,
        "Izin instalasi belum diberikan. Aktifkan izin lalu tekan Pasang.",
        100,
        apkFile.length(),
        apkFile.length(),
      )
      UpdateStore.dispatch(
        UpdateStore.buildStatePayload(
          this,
          UpdateStore.STATUS_PERMISSION_REQUIRED,
          "Izin instalasi belum diberikan. Aktifkan izin lalu tekan Pasang.",
        )
      )
      return
    }

    UpdateStore.setAwaitingInstallPermission(this, false)
    UpdateStore.saveProgressState(
      this,
      UpdateStore.STATUS_READY_TO_INSTALL,
      "Membuka pemasang pembaruan...",
      100,
      apkFile.length(),
      apkFile.length(),
    )
    UpdateStore.dispatch(
      UpdateStore.buildStatePayload(
        this,
        UpdateStore.STATUS_READY_TO_INSTALL,
        "Membuka pemasang pembaruan...",
      )
    )
    launchInstallerIntent(apkFile)
  }

  private fun maybeResumePendingInstallAfterPermission() {
    if (installLaunchedThisResume) return
    UpdateStore.cleanupIfInstalledOrStale(this)
    if (!UpdateStore.isAwaitingInstallPermission(this)) return

    val meta = UpdateStore.readMeta(this)
    val apkFile = UpdateStore.finalFile(this)
    val apkValid =
      meta.latestVersionCode > BuildConfig.VERSION_CODE &&
        UpdateStore.verifyCompletedApk(this, apkFile, meta.latestVersionCode, meta.expectedSize)
    if (!apkValid) {
      UpdateStore.setAwaitingInstallPermission(this, false)
      return
    }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && packageManager.canRequestPackageInstalls()) {
      installLaunchedThisResume = true
      UpdateStore.setAwaitingInstallPermission(this, false)
      UpdateStore.saveProgressState(
        this,
        UpdateStore.STATUS_READY_TO_INSTALL,
        "Membuka pemasang pembaruan...",
        100,
        apkFile.length(),
        apkFile.length(),
      )
      pendingOpenUpdateDialog = true
      if (webPageReady) openUpdateDialogInWeb()
      launchInstallerIntent(apkFile)
    }
  }

  private fun installApk(apkFile: File) {
    UpdateStore.cleanupIfInstalledOrStale(this)
    val meta = UpdateStore.readMeta(this)
    if (!UpdateStore.verifyCompletedApk(this, apkFile, meta.latestVersionCode, meta.expectedSize)) {
      UpdateStore.dispatch(
        UpdateStore.buildStatePayload(
          this,
          UpdateStore.STATUS_ERROR,
          "File APK tidak lengkap atau tidak sesuai versi.",
        )
      )
      return
    }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
      UpdateStore.setAwaitingInstallPermission(this, true)
      UpdateStore.saveProgressState(
        this,
        UpdateStore.STATUS_PERMISSION_REQUIRED,
        "Izinkan pemasangan dari sumber ini untuk memasang pembaruan.",
        100,
        apkFile.length(),
        apkFile.length(),
      )
      UpdateStore.dispatch(
        UpdateStore.buildStatePayload(
          this,
          UpdateStore.STATUS_PERMISSION_REQUIRED,
          "Izinkan pemasangan dari sumber ini untuk memasang pembaruan.",
        )
      )
      val settingsIntent =
        Intent(
          Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
          Uri.parse("package:$packageName"),
        )
      try {
        installPermissionLauncher.launch(settingsIntent)
      } catch (_: ActivityNotFoundException) {
        UpdateStore.setAwaitingInstallPermission(this, false)
        UpdateStore.dispatch(
          UpdateStore.buildStatePayload(
            this,
            UpdateStore.STATUS_ERROR,
            "Tidak dapat membuka pengaturan izin instalasi.",
          )
        )
      }
      return
    }

    UpdateStore.setAwaitingInstallPermission(this, false)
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
      UpdateStore.dispatch(
        UpdateStore.buildStatePayload(
          this,
          UpdateStore.STATUS_ERROR,
          "Gagal membuka pemasang APK: ${e.message ?: "error"}",
        )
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

    UpdateStore.cleanupIfInstalledOrStale(applicationContext)
    updateManager = UpdateManager(applicationContext)
    UpdateStore.addListener(updateEventListener)
    ContextCompat.registerReceiver(
      this,
      installReadyReceiver,
      IntentFilter(UpdateDownloadService.ACTION_INSTALL_READY),
      ContextCompat.RECEIVER_NOT_EXPORTED,
    )

    if (intent?.getBooleanExtra(UpdateDownloadService.EXTRA_OPEN_UPDATE_DIALOG, false) == true) {
      pendingOpenUpdateDialog = true
    }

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

            override fun onPageFinished(view: WebView?, url: String?) {
              super.onPageFinished(view, url)
              webPageReady = true
              if (pendingOpenUpdateDialog) {
                openUpdateDialogInWeb()
              }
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

              val allowMultiple =
                fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE

              val openIntent =
                Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                  addCategory(Intent.CATEGORY_OPENABLE)
                  type = "*/*"
                  if (allowMultiple) {
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                  }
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
                      if (allowMultiple) {
                        putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                      }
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

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    if (intent.getBooleanExtra(UpdateDownloadService.EXTRA_OPEN_UPDATE_DIALOG, false)) {
      pendingOpenUpdateDialog = true
      if (webPageReady) {
        openUpdateDialogInWeb()
      }
    }
  }

  override fun onResume() {
    super.onResume()
    UpdateStore.isAppInForeground = true
    installLaunchedThisResume = false
    webView.onResume()
    webView.resumeTimers()
    applyFullscreenMode()
    maybeResumePendingInstallAfterPermission()
    if (pendingOpenUpdateDialog && webPageReady) {
      openUpdateDialogInWeb()
    }
  }

  override fun onPause() {
    UpdateStore.isAppInForeground = false
    webView.onPause()
    webView.pauseTimers()
    super.onPause()
  }

  override fun onDestroy() {
    UpdateStore.removeListener(updateEventListener)
    runCatching { unregisterReceiver(installReadyReceiver) }
    pendingPngBytes = null
    pendingPngFileName = null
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
