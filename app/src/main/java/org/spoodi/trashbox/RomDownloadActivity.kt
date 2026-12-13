package org.spoodi.trashbox

import android.os.Bundle
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * Загрузка ROM'ов из интернета во внутреннее хранилище.
 * Поддерживает прямые ссылки на .gb/.gbc/.gba и .zip-архивы с ними
 * (содержимое архива автоматически раскладывается по секциям).
 * Также показывает список уже загруженных ROM'ов с возможностью удаления.
 */
class RomDownloadActivity : AppCompatActivity() {

    /** Легально распространяемые homebrew (freeware), проверенные прямые ссылки */
    private data class Preset(val title: String, val url: String)

    private val presets = listOf(
        Preset(
            "Anguna (GBA, Zelda-like, freeware)",
            "https://raw.githubusercontent.com/retrobrews/gba-games/master/anguna.gba"
        ),
        Preset(
            "Goodboy Advance (GBA, platformer, freeware)",
            "https://raw.githubusercontent.com/retrobrews/gba-games/master/goodboyadvance.gba"
        )
    )

    private val gbRomDir: File by lazy { File(filesDir, "roms_gb") }
    private val gbaRomDir: File by lazy { File(filesDir, "roms_gba") }
    private val executor = Executors.newSingleThreadExecutor()

    private lateinit var urlInput: EditText
    private lateinit var downloadButton: Button
    private lateinit var progress: ProgressBar
    private lateinit var statusText: TextView
    private lateinit var presetsContainer: LinearLayout
    private lateinit var downloadedContainer: LinearLayout

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_rom_download)

        urlInput = findViewById(R.id.urlInput)
        downloadButton = findViewById(R.id.downloadButton)
        progress = findViewById(R.id.progress)
        statusText = findViewById(R.id.statusText)
        presetsContainer = findViewById(R.id.presetsContainer)
        downloadedContainer = findViewById(R.id.downloadedContainer)

        gbRomDir.mkdirs()
        gbaRomDir.mkdirs()

        presets.forEach { preset ->
            val btn = Button(this).apply {
                text = "⬇ ${preset.title}"
                setOnClickListener {
                    urlInput.setText(preset.url)
                    startDownload(preset.url)
                }
            }
            presetsContainer.addView(btn)
        }

        downloadButton.setOnClickListener {
            val url = urlInput.text.toString().trim()
            if (url.isEmpty()) {
                showStatus("Вставь ссылку на .gb/.gbc/.gba или .zip")
            } else {
                startDownload(url)
            }
        }

        refreshDownloadedList()
    }

    private fun startDownload(urlString: String) {
        downloadButton.isEnabled = false
        progress.visibility = View.VISIBLE
        progress.progress = 0
        showStatus("Скачивание…")

        executor.execute {
            val tmpFile = File(cacheDir, "dl_${System.currentTimeMillis()}.part")
            try {
                val url = URL(urlString)

                val conn = url.openConnection() as HttpURLConnection
                conn.connectTimeout = 15_000
                conn.readTimeout = 30_000
                // Выглядим как браузер: многие ROM-сайты отдают файл только с такими заголовками
                conn.setRequestProperty(
                    "User-Agent",
                    "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 " +
                            "(KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36"
                )
                conn.setRequestProperty("Referer", urlString)
                conn.instanceFollowRedirects = true
                conn.connect()

                val code = conn.responseCode
                if (code !in 200..299) {
                    throw Exception("HTTP $code")
                }

                // Имя файла: из Content-Disposition, иначе из финального URL (после редиректов)
                val fileName = resolveFileName(
                    conn.getHeaderField("Content-Disposition"),
                    conn.url
                )

                val total = conn.contentLengthLong
                val maxBytes = 64L * 1024 * 1024 // защита: больше 64 МБ не принимаем
                if (total > maxBytes) {
                    conn.disconnect()
                    throw Exception("Файл слишком большой (${total / 1024 / 1024} МБ)")
                }

                conn.inputStream.use { input ->
                    tmpFile.outputStream().use { output ->
                        val buffer = ByteArray(16 * 1024)
                        var downloaded = 0L
                        while (true) {
                            val read = input.read(buffer)
                            if (read < 0) break
                            downloaded += read
                            if (downloaded > maxBytes) {
                                throw Exception("Файл слишком большой (>64 МБ)")
                            }
                            output.write(buffer, 0, read)
                            if (total > 0) {
                                val pct = (downloaded * 100 / total).toInt()
                                runOnUiThread { progress.progress = pct }
                            }
                        }
                    }
                }
                conn.disconnect()

                // Определяем тип по содержимому: ZIP распаковывается, ROM проверяется и сохраняется
                val added = tmpFile.inputStream().use { input ->
                    RomImporter.import(input, fileName, gbRomDir, gbaRomDir)
                }

                runOnUiThread {
                    if (added.isEmpty()) {
                        showStatus("✖ В архиве не найдено .gb/.gbc/.gba файлов")
                    } else {
                        val names = added.joinToString(", ") { "${it.name} (${it.length() / 1024} КБ)" }
                        showStatus("✔ Добавлено: $names")
                    }
                    downloadButton.isEnabled = true
                    progress.visibility = View.GONE
                    refreshDownloadedList()
                }
            } catch (e: Exception) {
                runOnUiThread {
                    showStatus("✖ Ошибка: ${e.message}")
                    downloadButton.isEnabled = true
                    progress.visibility = View.GONE
                }
            } finally {
                tmpFile.delete()
            }
        }
    }

    /** Имя файла из заголовка Content-Disposition, иначе последний сегмент пути URL */
    private fun resolveFileName(contentDisposition: String?, finalUrl: URL): String {
        if (contentDisposition != null) {
            val match = Regex(
                "filename\\*?=(?:UTF-8'')?\"?([^\";]+)\"?",
                RegexOption.IGNORE_CASE
            ).find(contentDisposition)
            if (match != null) {
                return match.groupValues[1].trim()
            }
        }
        return finalUrl.path.substringAfterLast('/').ifBlank { "rom" }
    }

    private fun refreshDownloadedList() {
        downloadedContainer.removeAllViews()

        // Объединяем обе папки, помечая секцию
        val all = listOf(gbRomDir to "GB/GBC", gbaRomDir to "GBA")
            .flatMap { (dir, tag) ->
                dir.listFiles { f -> f.isFile && f.extension.lowercase() in RomImporter.SUPPORTED_EXT }
                    ?.map { it to tag }
                    ?: emptyList()
            }
            .sortedBy { it.first.name.lowercase() }

        if (all.isEmpty()) {
            val empty = TextView(this).apply {
                text = "Пока ничего не скачано"
                setTextColor(0xFF888888.toInt())
                setPadding(0, 8, 0, 8)
            }
            downloadedContainer.addView(empty)
            return
        }

        all.forEach { (rom, tag) ->
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
            }
            val name = TextView(this).apply {
                text = "[$tag] ${rom.nameWithoutExtension} (${rom.length() / 1024} КБ)"
                setTextColor(0xFFCCCCCC.toInt())
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            }
            val deleteBtn = Button(this).apply {
                text = "🗑"
                setOnClickListener {
                    rom.delete()
                    refreshDownloadedList()
                    showStatus("Удалён: ${rom.name}")
                }
            }
            row.addView(name)
            row.addView(deleteBtn)
            downloadedContainer.addView(row)
        }
    }

    private fun showStatus(text: String) {
        statusText.text = text
    }
}
