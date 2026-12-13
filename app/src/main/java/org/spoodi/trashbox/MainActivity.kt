package org.spoodi.trashbox

import android.content.Intent
import android.content.SharedPreferences
import android.database.Cursor
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import java.io.File

class MainActivity : AppCompatActivity() {
    private lateinit var prefs: SharedPreferences
    private lateinit var gameList: RecyclerView

    // Псевдо-элементы списка: кнопки действий (state=PLAYED, чтобы не рисовать иконку "новой игры")
    private val importGbItem = GameItem("📂 Добавить .gb / .gbc файл…", "@@import_gb@@", Category.NINTENDOBOX)
        .apply { state = State.PLAYED }
    private val downloadGbItem = GameItem("⬇ Скачать ROM из интернета…", "@@download_gb@@", Category.NINTENDOBOX)
        .apply { state = State.PLAYED }
    private val importGbaItem = GameItem("📂 Добавить .gba файл…", "@@import_gba@@", Category.GBA)
        .apply { state = State.PLAYED }
    private val downloadGbaItem = GameItem("⬇ Скачать ROM из интернета…", "@@download_gba@@", Category.GBA)
        .apply { state = State.PLAYED }

    /** Красивые имена для встроенных ROM'ов из assets (по желанию, остальные — по имени файла) */
    private val bundledPrettyNames = mapOf(
        "tobudx.gb" to "Tobu Tobu Girl"
    )

    /** Папки с пользовательскими ROM'ами (внутреннее хранилище приложения) */
    private val gbRomDir: File by lazy { File(filesDir, "roms_gb") }
    private val gbaRomDir: File by lazy { File(filesDir, "roms_gba") }

    /** Какие расширения допустимы, когда сработает выбор файла (zip разрешён всегда) */
    private var pendingImportExt: List<String>? = null

    private val pickRomLauncher =
        registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
            val allowedExt = pendingImportExt
            pendingImportExt = null
            if (uri != null && allowedExt != null) {
                importRom(uri, allowedExt)
            }
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        prefs = getSharedPreferences("game_state", MODE_PRIVATE)

        gameList = findViewById(R.id.gameList)
        gameList.layoutManager = LinearLayoutManager(this)

        gbRomDir.mkdirs()
        gbaRomDir.mkdirs()
        rebuildList()
    }

    override fun onResume() {
        super.onResume()
        // Подхватываем ROM'ы, скачанные, пока главный экран был закрыт
        rebuildList()
    }

    private fun rebuildList() {
        val trashBoxGames = listOf(
            GameItem("World Bike", "bicycle.html", Category.TRASHBOX),
            GameItem("Fishing", "fishing.html", Category.TRASHBOX),
            GameItem("Root Bear", "bearroot.html", Category.TRASHBOX),
            GameItem("Voidblazers", "spaceshooter.html", Category.TRASHBOX),
            GameItem("Tooth Empire", "toothempire.html", Category.TRASHBOX),
            GameItem("Unolatro", "unolatro.html", Category.TRASHBOX)
        )

        // GB / GBC: встроенные из assets/games/roms + пользовательские из хранилища
        val gbGames = listBundledRoms(listOf("gb", "gbc"), Category.NINTENDOBOX) +
                listUserRoms(gbRomDir, listOf("gb", "gbc"), Category.NINTENDOBOX)

        // GBA: встроенные из assets/games/roms + пользовательские из хранилища
        val gbaGames = listBundledRoms(listOf("gba"), Category.GBA) +
                listUserRoms(gbaRomDir, listOf("gba"), Category.GBA)

        (trashBoxGames + gbGames + gbaGames).forEach { game ->
            val key = "${game.category}_${game.fileName}"
            val savedState = prefs.getString(key, State.NEW.name)
            game.state = State.valueOf(savedState ?: State.NEW.name)
        }

        val items = mutableListOf<Any>()
        items.add("TrashBox")
        items.addAll(trashBoxGames)
        items.add("GB / GBC")
        items.add(importGbItem)
        items.add(downloadGbItem)
        items.addAll(gbGames)
        items.add("GBA")
        items.add(importGbaItem)
        items.add(downloadGbaItem)
        items.addAll(gbaGames)

        val adapter = GameListAdapter(items, { item ->
            onGameClick(item)
        }, { item ->
            confirmDeleteUserRom(item)
        })
        gameList.adapter = adapter
    }

    private fun onGameClick(item: GameItem) {
        when (item.fileName) {
            importGbItem.fileName -> {
                startImport(listOf("gb", "gbc"))
                return
            }
            importGbaItem.fileName -> {
                startImport(listOf("gba"))
                return
            }
            downloadGbItem.fileName -> {
                startActivity(Intent(this, RomDownloadActivity::class.java))
                return
            }
            downloadGbaItem.fileName -> {
                startActivity(Intent(this, RomDownloadActivity::class.java))
                return
            }
        }

        val key = "${item.category}_${item.fileName}"
        prefs.edit().putString(key, State.PLAYED.name).apply()

        // GB/GBC и GBA запускаются на нативных ядрах (NativeEmuActivity)
        if (item.category == Category.NINTENDOBOX || item.category == Category.GBA) {
            val emuIntent = Intent(this, NativeEmuActivity::class.java)
            emuIntent.putExtra("title", item.displayName)
            emuIntent.putExtra(
                "coreName",
                if (item.category == Category.GBA) "mgba" else "sameboy"
            )
            // Пользовательские ROM'ы — с диска; встроенные — извлекаются из assets внутри активити
            val userFile = userRomFile(item)
            if (userFile != null) {
                emuIntent.putExtra("romPath", userFile.absolutePath)
            } else {
                emuIntent.putExtra("assetName", item.fileName)
            }
            startActivity(emuIntent)
            return
        }

        // TRASHBOX — HTML-игры в WebView
        val intent = Intent(this, GameActivity::class.java)
        intent.putExtra("gameFile", item.fileName)
        intent.putExtra("category", item.category.name)
        startActivity(intent)
    }

    // ---- Импорт своих ROM-файлов ----

    private fun startImport(allowedExt: List<String>) {
        pendingImportExt = allowedExt
        pickRomLauncher.launch("*/*")
    }

    private fun importRom(uri: Uri, allowedExt: List<String>) {
        try {
            val displayName = queryDisplayName(uri) ?: "rom_${System.currentTimeMillis()}"
            val ext = displayName.substringAfterLast('.', "").lowercase()

            // ZIP принимаем всегда: содержимое само разложится по секциям
            if (ext != "zip" && ext !in allowedExt) {
                val need = (allowedExt + "zip").joinToString(" / ") { ".$it" }
                Toast.makeText(this, "Нужен файл: $need", Toast.LENGTH_LONG).show()
                return
            }

            val added = contentResolver.openInputStream(uri)?.use { input ->
                RomImporter.import(input, displayName, gbRomDir, gbaRomDir)
            } ?: throw Exception("не удалось открыть файл")

            if (added.isEmpty()) {
                Toast.makeText(this, "В архиве не найдено .gb/.gbc/.gba файлов", Toast.LENGTH_LONG).show()
            } else {
                val names = added.joinToString(", ") { it.nameWithoutExtension }
                Toast.makeText(this, "Добавлено: $names", Toast.LENGTH_SHORT).show()
            }
            rebuildList()
        } catch (e: Exception) {
            Toast.makeText(this, "Ошибка импорта: ${e.message}", Toast.LENGTH_LONG).show()
        }
    }

    private fun queryDisplayName(uri: Uri): String? {
        var cursor: Cursor? = null
        return try {
            cursor = contentResolver.query(uri, null, null, null, null)
            if (cursor != null && cursor.moveToFirst()) {
                val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (idx >= 0) cursor.getString(idx) else null
            } else null
        } catch (e: Exception) {
            null
        } finally {
            cursor?.close()
        }
    }

    // ---- Удаление пользовательских ROM'ов (долгое нажатие) ----

    private fun userRomFile(item: GameItem): File? = when (item.category) {
        Category.NINTENDOBOX -> File(gbRomDir, item.fileName).takeIf { it.exists() }
        Category.GBA -> File(gbaRomDir, item.fileName).takeIf { it.exists() }
        else -> null
    }

    private fun confirmDeleteUserRom(item: GameItem) {
        val file = userRomFile(item) ?: return // встроенные игры удалять нельзя
        AlertDialog.Builder(this)
            .setTitle("Удалить игру?")
            .setMessage(item.displayName)
            .setPositiveButton("Удалить") { _, _ ->
                file.delete()
                prefs.edit().remove("${item.category}_${item.fileName}").apply()
                rebuildList()
            }
            .setNegativeButton("Отмена", null)
            .show()
    }

    // ---- Источники ROM'ов ----

    /** ROM'ы, встроенные в APK: assets/games/roms/ — сканируется автоматически */
    private fun listBundledRoms(extensions: List<String>, category: Category): List<GameItem> {
        val names = try {
            assets.list("games/roms") ?: emptyArray()
        } catch (e: Exception) {
            emptyArray()
        }
        return names
            .filter { it.substringAfterLast('.', "").lowercase() in extensions }
            .sortedBy { it.lowercase() }
            .map { fileName ->
                val pretty = bundledPrettyNames[fileName]
                    ?: fileName.substringBeforeLast('.')
                GameItem(pretty, fileName, category)
            }
    }

    /** Пользовательские ROM'ы из внутреннего хранилища */
    private fun listUserRoms(dir: File, extensions: List<String>, category: Category): List<GameItem> {
        return dir.listFiles { f -> f.isFile && f.extension.lowercase() in extensions }
            ?.sortedBy { it.name.lowercase() }
            ?.map { GameItem(it.nameWithoutExtension, it.name, category) }
            ?: emptyList()
    }
}
