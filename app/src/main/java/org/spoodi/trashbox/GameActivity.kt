package org.spoodi.trashbox
import android.os.Bundle
import android.util.Log
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import java.io.BufferedReader
import java.io.InputStreamReader

class GameActivity : AppCompatActivity() {
    private lateinit var webView: WebView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_game)

        webView = findViewById(R.id.webView)

        // Настройки WebView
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

        // Отладка: если включить, в логах будет видно вывод console.log() из JS
        // webView.setWebChromeClient(android.webkit.WebChromeClient())

        webView.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                Log.d("Trashbox", "Страница загружена: $url")
                // Принудительно пересчитать размеры после загрузки
                webView.loadUrl("javascript:if(window.resize) resize();")
            }

            override fun onReceivedError(
                view: WebView?,
                errorCode: Int,
                description: String?,
                failingUrl: String?
            ) {
                super.onReceivedError(view, errorCode, description, failingUrl)
                Log.e("Trashbox", "Ошибка загрузки: $errorCode - $description - $failingUrl")
            }
        }

        val fileName = intent.getStringExtra("gameFile")
        if (fileName != null) {
            try {
                val inputStream = assets.open("games/$fileName")
                val reader = BufferedReader(InputStreamReader(inputStream))
                val stringBuilder = StringBuilder()
                var line: String? = reader.readLine()
                while (line != null) {
                    stringBuilder.append(line).append("\n")
                    line = reader.readLine()
                }
                reader.close()
                val htmlContent = stringBuilder.toString()
                Log.d("Trashbox", "Файл загружен, длина: ${htmlContent.length} символов")

                webView.loadDataWithBaseURL(
                    "file:///android_asset/games/",
                    htmlContent,
                    "text/html",
                    "UTF-8",
                    null
                )
            } catch (e: Exception) {
                Log.e("Trashbox", "Ошибка чтения файла", e)
                // Показываем ошибку прямо в WebView для наглядности
                webView.loadDataWithBaseURL(
                    null,
                    "<html><body style='background:white;color:black;padding:20px;font-size:18px;'>" +
                            "❌ Не удалось загрузить игру:<br>${e.message}<br><br>" +
                            "Проверь, что файл <b>$fileName</b> лежит в папке <b>assets/games/</b>",
                    "text/html",
                    "UTF-8",
                    null
                )
            }
        } else {
            finish()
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