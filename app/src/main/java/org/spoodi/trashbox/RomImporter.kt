package org.spoodi.trashbox

import java.io.BufferedInputStream
import java.io.File
import java.io.InputStream
import java.util.zip.ZipInputStream

/**
 * Общий импорт ROM'ов: принимает поток (файл с устройства или скачанный по URL).
 * Если это ZIP — распаковывает все .gb/.gbc/.gba внутри и раскладывает по папкам
 * по расширению. Если обычный файл — сохраняет как есть.
 *
 * Содержимое проверяется: HTML-страницы (защита сайтов от скачивания) и
 * файлы без заголовка картриджа отклоняются с понятным сообщением.
 *
 * .gb / .gbc -> gbDir, .gba -> gbaDir.
 */
object RomImporter {

    val SUPPORTED_EXT = listOf("gb", "gbc", "gba")

    /** Сколько байт читаем для проверки заголовка (покрывает и GB, и GBA) */
    private const val HEADER_SIZE = 0x134

    // GBA: первые 8 байт логотипа Nintendo по смещению 0x04
    private val GBA_LOGO_PREFIX =
        byteArrayOf(0x24, 0xFF.toByte(), 0xAE.toByte(), 0x51, 0x69, 0x9A.toByte(), 0xA2.toByte(), 0x21)

    // GB/GBC: первые 4 байта логотипа Nintendo по смещению 0x104
    private val GB_LOGO_PREFIX = byteArrayOf(0xCE.toByte(), 0xED.toByte(), 0x66, 0x66)

    const val HTML_PAGE_ERROR =
        "Сайт вернул HTML-страницу вместо файла (защита от прямых скачиваний). " +
                "Скачай ROM браузером и добавь через «📂 Добавить файл…»"

    /**
     * Импортирует поток. [displayName] используется для имени файла и определения
     * расширения (для не-zip потоков).
     * @return список добавленных файлов (пустой — если в архиве не нашлось ROM'ов)
     */
    fun import(
        input: InputStream,
        displayName: String,
        gbDir: File,
        gbaDir: File
    ): List<File> {
        gbDir.mkdirs()
        gbaDir.mkdirs()

        val buffered = BufferedInputStream(input)
        buffered.mark(8)
        val magic = ByteArray(4)
        val read = buffered.read(magic)
        buffered.reset()

        val isZip = read >= 4 &&
                magic[0] == 'P'.code.toByte() &&
                magic[1] == 'K'.code.toByte() &&
                magic[2] == 3.toByte() &&
                magic[3] == 4.toByte()

        return if (isZip) {
            extractZip(buffered, gbDir, gbaDir)
        } else {
            val ext = displayName.substringAfterLast('.', "").lowercase()
            val targetDir = dirForExt(ext, gbDir, gbaDir)
                ?: throw IllegalArgumentException("Нужен файл .gb / .gbc / .gba или .zip")
            listOf(saveValidatedRom(buffered, displayName, targetDir, ext))
        }
    }

    /** Распаковывает из zip все файлы .gb/.gbc/.gba (включая вложенные папки архива) */
    private fun extractZip(input: InputStream, gbDir: File, gbaDir: File): List<File> {
        val added = mutableListOf<File>()
        var rejected = 0
        ZipInputStream(input).use { zip ->
            while (true) {
                val entry = zip.nextEntry ?: break
                if (entry.isDirectory) continue
                val name = entry.name.substringAfterLast('/')
                val ext = name.substringAfterLast('.', "").lowercase()
                val targetDir = dirForExt(ext, gbDir, gbaDir)
                if (targetDir != null) {
                    try {
                        // Не закрываем zip-обёртку: читаем только текущий entry
                        added.add(saveValidatedRom(zip, name, targetDir, ext))
                    } catch (e: IllegalArgumentException) {
                        rejected++ // в архиве лежит файл с нужным расширением, но не ROM
                    }
                }
                zip.closeEntry()
            }
        }
        if (added.isEmpty() && rejected > 0) {
            throw IllegalArgumentException("В архиве файлы не похожи на ROM'ы")
        }
        return added
    }

    /**
     * Проверяет заголовок и сохраняет поток в файл.
     * @throws IllegalArgumentException если это HTML-страница или не ROM
     */
    private fun saveValidatedRom(
        input: InputStream,
        displayName: String,
        targetDir: File,
        ext: String
    ): File {
        val header = ByteArray(HEADER_SIZE)
        var n = 0
        while (n < header.size) {
            val r = input.read(header, n, header.size - n)
            if (r < 0) break
            n += r
        }

        if (looksLikeHtml(header, n)) {
            throw IllegalArgumentException(HTML_PAGE_ERROR)
        }
        if (!looksLikeRom(header, n, ext)) {
            throw IllegalArgumentException("Файл не похож на .$ext ROM (нет заголовка картриджа)")
        }

        val outFile = uniqueFile(targetDir, sanitizeFileName(displayName))
        outFile.outputStream().use { output ->
            output.write(header, 0, n)
            input.copyTo(output)
        }
        return outFile
    }

    /** Первый непробельный байт '<' — это HTML/XML-страница, а не ROM */
    private fun looksLikeHtml(header: ByteArray, len: Int): Boolean {
        var i = 0
        while (i < len) {
            val b = header[i]
            if (b != ' '.code.toByte() && b != '\t'.code.toByte() &&
                b != '\n'.code.toByte() && b != '\r'.code.toByte()
            ) break
            i++
        }
        return i < len && header[i] == '<'.code.toByte()
    }

    /**
     * Мягкая проверка заголовка картриджа. Логотип Nintendo целиком НЕ требуем:
     * у части homebrew он нестандартный, а эмуляторы его не проверяют.
     */
    private fun looksLikeRom(h: ByteArray, len: Int, ext: String): Boolean = when (ext) {
        "gba" -> len >= 0xC0 && (
                h[3] == 0xEA.toByte() ||                    // точка входа — ARM branch
                        h[0xB2] == 0x96.toByte() ||          // фиксированный байт заголовка GBA
                        matchAt(h, 0x04, GBA_LOGO_PREFIX)    // начало логотипа Nintendo
                )
        "gb", "gbc" -> len >= HEADER_SIZE && (
                matchAt(h, 0x104, GB_LOGO_PREFIX) ||         // логотип Nintendo (rgbfix добавляет всегда)
                        h[0x100] == 0xC3.toByte() ||         // точка входа — JP
                        (h[0x100] == 0x00.toByte() && h[0x101] == 0xC3.toByte()) // NOP + JP
                )
        else -> false
    }

    private fun matchAt(h: ByteArray, offset: Int, prefix: ByteArray): Boolean {
        if (h.size < offset + prefix.size) return false
        for (i in prefix.indices) {
            if (h[offset + i] != prefix[i]) return false
        }
        return true
    }

    private fun dirForExt(ext: String, gbDir: File, gbaDir: File): File? = when (ext) {
        "gb", "gbc" -> gbDir
        "gba" -> gbaDir
        else -> null
    }

    /** Оставляем в имени только безопасные символы */
    fun sanitizeFileName(name: String): String {
        val cleaned = name.replace(Regex("[^A-Za-z0-9А-Яа-яЁё._() -]"), "_")
        return cleaned.ifBlank { "rom_${System.currentTimeMillis()}" }
    }

    /** Если файл с таким именем уже есть — добавляет суффикс (1), (2), ... */
    fun uniqueFile(dir: File, name: String): File {
        var file = File(dir, name)
        val base = name.substringBeforeLast('.')
        val ext = name.substringAfterLast('.', "")
        var i = 1
        while (file.exists()) {
            file = File(dir, "$base (${i++}).$ext")
        }
        return file
    }
}
