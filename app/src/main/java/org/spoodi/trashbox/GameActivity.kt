package org.spoodi.trashbox

import android.os.Bundle
import android.util.Log
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity

/**
 * Проигрыватель HTML-игр (категория TRASHBOX).
 * GB/GBC/GBA запускаются отдельно — в NativeEmuActivity на нативных ядрах.
 */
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
        webView.webViewClient = WebViewClient()

        val fileName = intent.getStringExtra("gameFile") ?: return finish()

        try {
            val inputStream = assets.open("games/$fileName")
            val htmlContent = inputStream.bufferedReader().use { it.readText() }
            webView.loadDataWithBaseURL(
                "file:///android_asset/games/",
                htmlContent,
                "text/html",
                "UTF-8",
                null
            )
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
