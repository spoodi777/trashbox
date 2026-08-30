package org.spoodi.trashbox

import android.os.Bundle
import android.util.Base64
import android.util.Log
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity

class GameActivity : AppCompatActivity() {
    private lateinit var webView: WebView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_game)

        webView = findViewById(R.id.webView)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            loadWithOverviewMode = true
            useWideViewPort = true
            setSupportZoom(true)
            builtInZoomControls = true
            displayZoomControls = false
            allowFileAccess = true
            allowFileAccessFromFileURLs = true
            allowUniversalAccessFromFileURLs = true
        }

        webView.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                val category = intent.getStringExtra("category") ?: Category.TRASHBOX.name
                if (category == Category.NINTENDOBOX.name) {
                    val fileName = intent.getStringExtra("gameFile") ?: return
                    try {
                        val inputStream = assets.open("games/roms/$fileName")
                        val romBytes = inputStream.readBytes()
                        inputStream.close()
                        val base64 = Base64.encodeToString(romBytes, Base64.NO_WRAP)
                        val escapedBase64 = base64.replace("\\", "\\\\").replace("'", "\\'")
                        webView.evaluateJavascript("loadROMFromBase64('$escapedBase64')", null)
                        Log.d("Trashbox", "ROM loaded, size: ${romBytes.size} bytes")
                    } catch (e: Exception) {
                        Log.e("Trashbox", "Failed to load ROM", e)
                        webView.loadDataWithBaseURL(
                            null,
                            "<html><body style='background:white;color:black;padding:20px;'>" +
                                    "❌ ROM not found: ${e.message}<br>" +
                                    "Check that <b>$fileName</b> is in <b>assets/games/roms/</b>",
                            "text/html",
                            "UTF-8",
                            null
                        )
                    }
                }
            }
        }

        val fileName = intent.getStringExtra("gameFile") ?: return finish()
        val category = intent.getStringExtra("category") ?: Category.TRASHBOX.name

        try {
            if (category == Category.NINTENDOBOX.name) {
                webView.loadUrl("file:///android_asset/gbemu.html")
            } else {
                val inputStream = assets.open("games/$fileName")
                val htmlContent = inputStream.bufferedReader().use { it.readText() }
                webView.loadDataWithBaseURL(
                    "file:///android_asset/games/",
                    htmlContent,
                    "text/html",
                    "UTF-8",
                    null
                )
            }
        } catch (e: Exception) {
            Log.e("Trashbox", "Ошибка чтения", e)
            webView.loadDataWithBaseURL(
                null,
                "<html><body style='background:white;color:black;padding:20px;font-size:18px;'>" +
                        "❌ Не удалось загрузить игру:<br>${e.message}",
                "text/html",
                "UTF-8",
                null
            )
        }
    }

    override fun onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }
}