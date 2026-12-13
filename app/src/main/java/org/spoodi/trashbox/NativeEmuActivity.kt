package org.spoodi.trashbox

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Bundle
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.View
import android.widget.FrameLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import java.io.File
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

/**
 * Нативный эмулятор на libretro-ядрах (mGBA для GBA, SameBoy для GB/GBC).
 * Видео — в SurfaceView из нативного кода, звук — AudioTrack,
 * синхронизация скорости — по звуковому буферу (как в RetroArch).
 *
 * Intent extras:
 *  - "romPath"   — путь к ROM-файлу, ИЛИ
 *  - "assetName" — имя ROM'а в assets/games/roms (будет извлечён в cacheDir)
 *  - "coreName"  — "mgba" | "sameboy"
 *  - "title"     — имя игры для отображения
 */
class NativeEmuActivity : AppCompatActivity() {

    private val running = AtomicBoolean(false)
    private val surfaceReady = AtomicBoolean(false)
    private val padMask = AtomicInteger(0)

    private var audioThread: Thread? = null
    private var audioTrack: AudioTrack? = null

    private lateinit var surfaceView: SurfaceView
    private lateinit var statusText: TextView

    private lateinit var coreName: String
    private lateinit var romFile: File
    private lateinit var sramFile: File

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_native_emu)

        surfaceView = findViewById(R.id.emuSurface)
        statusText = findViewById(R.id.statusText)

        coreName = intent.getStringExtra("coreName") ?: "mgba"
        val title = intent.getStringExtra("title") ?: ""

        // L/R только у GBA
        findViewById<View>(R.id.btnL).visibility =
            if (coreName == "mgba") View.VISIBLE else View.GONE
        findViewById<View>(R.id.btnR).visibility =
            if (coreName == "mgba") View.VISIBLE else View.GONE

        // Определяем ROM-файл: пользовательский путь или извлечённый из assets
        romFile = try {
            resolveRomFile()
        } catch (e: Exception) {
            showStatus("❌ ${e.message}")
            return
        }

        val saveDir = File(filesDir, "saves").apply { mkdirs() }
        sramFile = File(saveDir, romFile.nameWithoutExtension + ".srm")

        bindButtons()
        setupSurface()

        // Стартуем после того, как surface будет создан (см. surfaceChanged)
        Thread { initAndRun() }.start()
    }

    private fun resolveRomFile(): File {
        val romPath = intent.getStringExtra("romPath")
        if (romPath != null) {
            val f = File(romPath)
            if (!f.exists()) throw Exception("ROM не найден: $romPath")
            return f
        }
        val assetName = intent.getStringExtra("assetName")
            ?: throw Exception("Не передан ROM")
        // Встроенный ROM: нативному ядру нужен файл на диске — извлекаем в cacheDir
        val out = File(cacheDir, "bundled_roms/$assetName")
        if (!out.exists()) {
            out.parentFile?.mkdirs()
            assets.open("games/roms/$assetName").use { input ->
                out.outputStream().use { output -> input.copyTo(output) }
            }
        }
        return out
    }

    private fun initAndRun() {
        // Ждём surface (surfaceChanged в main-потоке)
        while (!surfaceReady.get() && running.get() != true) {
            if (isFinishing) return
            Thread.sleep(16)
        }

        val libDir = applicationInfo.nativeLibraryDir
        val corePath = "$libDir/${coreName}_libretro_android.so"
        if (!File(corePath).exists()) {
            showStatus("❌ Ядро не найдено: $corePath")
            return
        }

        val sysDir = File(filesDir, "system").apply { mkdirs() }
        val r1 = LibretroCore.nativeLoadCore(corePath, sysDir.absolutePath,
            File(filesDir, "saves").absolutePath)
        if (r1 != 0) {
            showStatus("❌ Не удалось загрузить ядро (код $r1)")
            return
        }

        val r2 = LibretroCore.nativeLoadGame(romFile.absolutePath)
        if (r2 != 0) {
            showStatus("❌ Не удалось запустить ROM (код $r2)")
            return
        }

        // Батарейный сейв
        LibretroCore.nativeLoadSram(sramFile.absolutePath)

        runOnUiThread {
            statusText.visibility = View.GONE
            fitSurfaceToCore()
        }

        running.set(true)
        startAudio()
        // Отдельного потока эмуляции нет: кадры прогоняются из звукового
        // потока по требованию (pull-модель) — темп задаёт проигрывание.
    }

    private fun startAudio() {
        val sampleRate = LibretroCore.nativeGetSampleRate().coerceIn(8000, 96000)
        val minBuf = AudioTrack.getMinBufferSize(
            sampleRate, AudioFormat.CHANNEL_OUT_STEREO, AudioFormat.ENCODING_PCM_16BIT
        )
        val track = AudioTrack.Builder()
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_GAME)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build()
            )
            .setAudioFormat(
                AudioFormat.Builder()
                    .setSampleRate(sampleRate)
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_STEREO)
                    .build()
            )
            // ~0.12 c: компромисс между задержкой звука и недогрузами
            // (буфер AudioTrack + кольцо в native-коде = суммарная задержка)
            .setBufferSizeInBytes(maxOf(minBuf, sampleRate * 2 * 2 * 12 / 100))
            .setTransferMode(AudioTrack.MODE_STREAM)
            .build()
        audioTrack = track
        track.play()

        val chunk = ShortArray(2048)
        audioThread = Thread {
            var written = 0L
            var lastLog = android.os.SystemClock.elapsedRealtime()
            while (true) {
                val frames = LibretroCore.nativeAudioRead(chunk, chunk.size / 2)
                if (frames < 0) break // остановка
                written += frames
                // Блокирующая запись — этим и задаётся темп эмуляции
                track.write(chunk, 0, frames * 2)
                val now = android.os.SystemClock.elapsedRealtime()
                if (now - lastLog > 3000) {
                    lastLog = now
                    val played = track.playbackHeadPosition.toLong() and 0xFFFFFFFFL
                    val queued = written - played
                    android.util.Log.i("LibretroBridge",
                        "очередь AudioTrack: $queued фреймов (~${queued * 1000 / sampleRate} мс)")
                }
            }
        }.apply { name = "emu-audio"; start() }
    }

    private fun fitSurfaceToCore() {
        val size = LibretroCore.nativeGetVideoSize()
        val w = size[0].takeIf { it > 0 } ?: return
        val h = size[1].takeIf { it > 0 } ?: return
        val container = findViewById<FrameLayout>(R.id.surfaceContainer)
        container.post {
            val cw = container.width
            val ch = container.height
            if (cw <= 0 || ch <= 0) return@post
            val scale = minOf(cw.toFloat() / w, ch.toFloat() / h)
            val lp = surfaceView.layoutParams
            lp.width = (w * scale).toInt()
            lp.height = (h * scale).toInt()
            surfaceView.layoutParams = lp
        }
    }

    private fun setupSurface() {
        surfaceView.holder.addCallback(object : SurfaceHolder.Callback {
            override fun surfaceCreated(h: SurfaceHolder) {}
            override fun surfaceChanged(h: SurfaceHolder, fmt: Int, w: Int, ht: Int) {
                LibretroCore.nativeSetSurface(h.surface)
                surfaceReady.set(true)
            }
            override fun surfaceDestroyed(h: SurfaceHolder) {
                surfaceReady.set(false)
                LibretroCore.nativeSetSurface(null)
            }
        })
    }

    // ---- Кнопки ----

    private fun bindButtons() {
        bindButton(R.id.btnUp, LibretroCore.BTN_UP)
        bindButton(R.id.btnDown, LibretroCore.BTN_DOWN)
        bindButton(R.id.btnLeft, LibretroCore.BTN_LEFT)
        bindButton(R.id.btnRight, LibretroCore.BTN_RIGHT)
        bindButton(R.id.btnA, LibretroCore.BTN_A)
        bindButton(R.id.btnB, LibretroCore.BTN_B)
        bindButton(R.id.btnStart, LibretroCore.BTN_START)
        bindButton(R.id.btnSelect, LibretroCore.BTN_SELECT)
        bindButton(R.id.btnL, LibretroCore.BTN_L)
        bindButton(R.id.btnR, LibretroCore.BTN_R)
    }

    private fun bindButton(viewId: Int, btn: Int) {
        findViewById<View>(viewId).setOnTouchListener { v, ev ->
            when (ev.actionMasked) {
                android.view.MotionEvent.ACTION_DOWN -> {
                    padMask.updateAndGet { it or (1 shl btn) }
                    LibretroCore.nativeSetPad(padMask.get())
                    v.isPressed = true
                }
                android.view.MotionEvent.ACTION_UP,
                android.view.MotionEvent.ACTION_CANCEL -> {
                    padMask.updateAndGet { it and (1 shl btn).inv() }
                    LibretroCore.nativeSetPad(padMask.get())
                    v.isPressed = false
                }
            }
            true
        }
    }

    // ---- Жизненный цикл ----

    override fun onPause() {
        super.onPause()
        // Сохраняем батарейный сейв и завершаем сессию
        saveSramSafe()
        running.set(false)
        finish()
    }

    override fun onDestroy() {
        running.set(false)
        audioTrack?.apply {
            // разблокирует write(), чтобы звуковой поток смог завершиться
            try { pause(); flush() } catch (_: Exception) {}
        }
        LibretroCore.nativeStop() // будит ждущие потоки и ждёт выхода из p_run
        audioThread?.join(1000)
        audioTrack?.apply {
            try { stop(); release() } catch (_: Exception) {}
        }
        audioTrack = null
        super.onDestroy()
    }

    private fun saveSramSafe() {
        try {
            LibretroCore.nativeSaveSram(sramFile.absolutePath)
        } catch (_: Exception) {}
    }

    private fun showStatus(text: String) {
        runOnUiThread {
            statusText.visibility = View.VISIBLE
            statusText.text = text
        }
    }
}
