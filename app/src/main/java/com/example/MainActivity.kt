package com.example

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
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
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader

class MainActivity : ComponentActivity() {

  private lateinit var webView: WebView
  private lateinit var assetLoader: WebViewAssetLoader
  private var filePathCallback: ValueCallback<Array<Uri>>? = null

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
