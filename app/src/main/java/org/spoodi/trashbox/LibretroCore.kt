package org.spoodi.trashbox

import android.view.Surface

/**
 * JNI-обёртка над libretro-bridge (нативный фронтенд для ядер mGBA / SameBoy).
 */
object LibretroCore {

    init {
        System.loadLibrary("libretro-bridge")
    }

    // Коды кнопок libretro (RETRO_DEVICE_ID_JOYPAD_*)
    const val BTN_B = 0
    const val BTN_Y = 1
    const val BTN_SELECT = 2
    const val BTN_START = 3
    const val BTN_UP = 4
    const val BTN_DOWN = 5
    const val BTN_LEFT = 6
    const val BTN_RIGHT = 7
    const val BTN_A = 8
    const val BTN_X = 9
    const val BTN_L = 10
    const val BTN_R = 11

    /** Загрузить ядро .so. 0 — успех */
    external fun nativeLoadCore(corePath: String, sysDir: String, saveDir: String): Int

    /** Загрузить ROM по пути. 0 — успех */
    external fun nativeLoadGame(romPath: String): Int

    /** [ширина, высота] видео ядра */
    external fun nativeGetVideoSize(): IntArray

    /** Частота дискретизации звука ядра */
    external fun nativeGetSampleRate(): Int

    /** Передать/убрать (null не принимаем — отдельный вызов с пустым surface) Surface для вывода видео */
    external fun nativeSetSurface(surface: Surface?)

    /** Установить битовую маску нажатых кнопок */
    external fun nativeSetPad(mask: Int)

    /** Выполнить один кадр эмуляции (вызывать из эмуляторного потока) */
    external fun nativeRunFrame()

    /**
     * Блокирующе прочитать звук из кольцевого буфера.
     * @return число стерео-фреймов, -1 при остановке
     */
    external fun nativeAudioRead(out: ShortArray, frames: Int): Int

    /** Сохранить батарейный сейв (SRAM) в файл. 1 — записан, 0 — сейва нет, <0 — ошибка */
    external fun nativeSaveSram(path: String): Int

    /** Загрузить батарейный сейв из файла (если есть) */
    external fun nativeLoadSram(path: String): Int

    /** Остановить эмуляцию и выгрузить ядро (будит заблокированные потоки) */
    external fun nativeStop()

    external fun nativeReset()
}
