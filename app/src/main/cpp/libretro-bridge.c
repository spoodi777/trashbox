/*
 * libretro-bridge — минимальный libretro-фронтенд для Trashbox.
 *
 * Загружает ядро (.so) через dlopen и гоняет его:
 *  - видео: кадр из video_refresh -> ANativeWindow (SurfaceView)
 *  - звук:  audio_batch -> ресэмплер -> кольцевой буфер -> Java-поток (AudioTrack).
 *           Pull-модель: кадры ядра прогоняются из аудио-потока по мере
 *           опустошения кольца — темп эмуляции задаётся проигрыванием,
 *           а очередь звука не растёт со временем.
 *  - ввод:  битовая маска кнопок из Java.
 *
 * Ядра (mGBA — MPL-2.0, SameBoy — MIT) лежат в jniLibs и сами по себе
 * лицензионно совместимы с проприетарным приложением. Этот файл —
 * собственный код Trashbox, код RetroArch не используется.
 */

#include <jni.h>
#include <dlfcn.h>
#include <pthread.h>
#include <stdint.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <android/native_window.h>
#include <android/native_window_jni.h>
#include <android/log.h>

#include "libretro.h"

#define LOG_TAG "LibretroBridge"
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO,  LOG_TAG, __VA_ARGS__)
#define LOGW(...) __android_log_print(ANDROID_LOG_WARN,  LOG_TAG, __VA_ARGS__)
#define LOGE(...) __android_log_print(ANDROID_LOG_ERROR, LOG_TAG, __VA_ARGS__)

/* ---------- указатели на функции ядра ---------- */
static void  *g_handle = NULL;
static void   (*p_init)(void);
static void   (*p_deinit)(void);
static unsigned (*p_api_version)(void);
static void   (*p_get_system_info)(struct retro_system_info *);
static void   (*p_get_system_av_info)(struct retro_system_av_info *);
static void   (*p_set_environment)(retro_environment_t);
static void   (*p_set_video_refresh)(retro_video_refresh_t);
static void   (*p_set_audio_sample)(retro_audio_sample_t);
static void   (*p_set_audio_batch)(retro_audio_sample_batch_t);
static void   (*p_set_input_poll)(retro_input_poll_t);
static void   (*p_set_input_state)(retro_input_state_t);
static bool   (*p_load_game)(const struct retro_game_info *);
static void   (*p_unload_game)(void);
static void   (*p_run)(void);
static void   (*p_reset)(void);
static void  *(*p_get_memory_data)(unsigned);
static size_t (*p_get_memory_size)(unsigned);

/* ---------- состояние ---------- */
static pthread_mutex_t g_mtx = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t  g_cond = PTHREAD_COND_INITIALIZER;

static ANativeWindow *g_win = NULL;
static int  g_win_w = 0, g_win_h = 0, g_win_fmt = 0;
static enum retro_pixel_format g_pixel_fmt = RETRO_PIXEL_FORMAT_XRGB8888;

static uint16_t g_pad = 0;          /* битовая маска кнопок (RETRO_DEVICE_ID_JOYPAD_*) */
static uint8_t  g_running = 0;      /* 0 — потоки должны остановиться */
static long     g_in_run = 0;       /* сколько потоков сейчас внутри p_run() */

/* Телеметрия очереди звука (сэмплы; 2 сэмпла = 1 стерео-фрейм) */
static uint64_t g_audio_produced = 0, g_audio_consumed = 0;

static char g_sys_dir[512]  = {0};
static char g_save_dir[512] = {0};

/* ROM, загруженный в память (нужен ядрам с need_fullpath=false, напр. SameBoy).
   Буфер живёт всю сессию: mGBA не копирует данные, а маппит указатель. */
static uint8_t *g_rom_buf = NULL;
static size_t   g_rom_size = 0;
static int      g_need_fullpath = 0;

/* видео-геометрия ядра (для getVideoSize) */
static int  g_base_w = 0, g_base_h = 0;
static double g_fps = 60.0;
static double g_sample_rate = 44100.0;

/* ---------- кольцевой буфер звука (int16, стерео) ---------- */
/* Кольцо должно вмещать всплеск одного кадра эмуляции (~740 фреймов у обоих
   ядер) с запасом. В pull-модели оно почти пустое в установившемся режиме,
   так что его ёмкость — это потолок всплеска, а не задержка. */
#define RING_SAMPLES (1 << 13)  /* 8192 сэмпла = 4096 фреймов ≈ 93 мс при 44.1 кГц */
static int16_t  g_ring[RING_SAMPLES];
static uint32_t g_ring_r = 0, g_ring_w = 0;

static inline uint32_t ring_avail(void) { return g_ring_w - g_ring_r; }
static inline uint32_t ring_space(void) { return RING_SAMPLES - ring_avail(); }

/* ---------- ресэмплер: частота ядра -> фиксированные 44100 Гц ----------
   Ядра выдают звук на своей «железной» частоте (SameBoy — 2 097 152 Гц,
   mGBA — 32768 Гц). AudioTrack столько не умеет, поэтому сводим всё
   к 44100 Гц усреднением по скользящему окну (boxcar) с дробными
   границами сэмплов — корректно работает и на даунсэмпл (SameBoy),
   и на апсэмпл (mGBA, вырождается в линейную интерполяцию). */
#define OUT_RATE 44100
static double g_rs_step = 1.0;                 /* входных сэмплов на 1 выходной */
static double g_rs_acc_l = 0, g_rs_acc_r = 0;  /* накопленная сумма окна */
static double g_rs_acc_n = 0.0;                /* сколько входа уже в окне */

static void rs_reset(double in_rate) {
    g_rs_step = (in_rate > 0.0 ? in_rate : (double)OUT_RATE) / (double)OUT_RATE;
    g_rs_acc_l = g_rs_acc_r = 0.0;
    g_rs_acc_n = 0.0;
}

/* ---------- колбэки ядра ---------- */

static void cb_log(enum retro_log_level level, const char *fmt, ...) {
    /* Проксируем лог ядра в logcat — без этого отказ retro_load_game
       диагностировать почти невозможно (ядра пишут причину именно сюда). */
    int prio = ANDROID_LOG_INFO;
    switch (level) {
        case RETRO_LOG_DEBUG: prio = ANDROID_LOG_DEBUG; break;
        case RETRO_LOG_WARN:  prio = ANDROID_LOG_WARN;  break;
        case RETRO_LOG_ERROR: prio = ANDROID_LOG_ERROR; break;
        default: break;
    }
    va_list ap;
    va_start(ap, fmt);
    __android_log_vprint(prio, LOG_TAG, fmt, ap);
    va_end(ap);
}

static bool cb_environment(unsigned cmd, void *data) {
    switch (cmd) {
    case RETRO_ENVIRONMENT_GET_OVERSCAN:
        *(bool *)data = false;
        return true;
    case RETRO_ENVIRONMENT_GET_CAN_DUPE:
        *(bool *)data = true;
        return true;
    case RETRO_ENVIRONMENT_SET_PIXEL_FORMAT: {
        enum retro_pixel_format fmt = *(enum retro_pixel_format *)data;
        if (fmt == RETRO_PIXEL_FORMAT_XRGB8888 || fmt == RETRO_PIXEL_FORMAT_RGB565) {
            pthread_mutex_lock(&g_mtx);
            g_pixel_fmt = fmt;
            g_win_fmt = 0; /* форсировать setBuffersGeometry при следующем кадре */
            pthread_mutex_unlock(&g_mtx);
            LOGI("pixel format: %d", fmt);
            return true;
        }
        return false;
    }
    case RETRO_ENVIRONMENT_GET_SYSTEM_DIRECTORY:
        *(const char **)data = g_sys_dir;
        return true;
    case RETRO_ENVIRONMENT_GET_SAVE_DIRECTORY:
        *(const char **)data = g_save_dir;
        return true;
    case RETRO_ENVIRONMENT_GET_LOG_INTERFACE: {
        struct retro_log_callback *lc = (struct retro_log_callback *)data;
        lc->log = cb_log;
        return true;
    }
    case RETRO_ENVIRONMENT_SET_GEOMETRY: {
        const struct retro_game_geometry *g = (const struct retro_game_geometry *)data;
        g_base_w = g->base_width;
        g_base_h = g->base_height;
        return true;
    }
    case RETRO_ENVIRONMENT_SET_INPUT_DESCRIPTORS:
    case RETRO_ENVIRONMENT_SET_PERFORMANCE_LEVEL:
    case RETRO_ENVIRONMENT_SET_CONTROLLER_INFO:
    case RETRO_ENVIRONMENT_SET_SUBSYSTEM_INFO:
    case RETRO_ENVIRONMENT_SET_MEMORY_MAPS:
    case RETRO_ENVIRONMENT_SET_SUPPORT_NO_GAME:
        return true;
    default:
        return false;
    }
}

static int window_format_for(enum retro_pixel_format fmt) {
    /* AHARDWAREBUFFER_FORMAT_R8G8B8X8_UNORM = 2, R5G6B5_UNORM = 4 */
    return fmt == RETRO_PIXEL_FORMAT_XRGB8888 ? 2 : 4;
}

static void cb_video(const void *data, unsigned width, unsigned height, size_t pitch) {
    if (!data) return; /* кадр-дубль, оставляем предыдущий */

    pthread_mutex_lock(&g_mtx);
    ANativeWindow *win = g_win;
    if (!win) { pthread_mutex_unlock(&g_mtx); return; }

    if (g_win_w != (int)width || g_win_h != (int)height ||
        g_win_fmt != window_format_for(g_pixel_fmt)) {
        g_win_fmt = window_format_for(g_pixel_fmt);
        g_win_w = width;
        g_win_h = height;
        ANativeWindow_setBuffersGeometry(win, width, height, g_win_fmt);
    }

    ANativeWindow_Buffer buf;
    if (ANativeWindow_lock(win, &buf, NULL) == 0) {
        const uint8_t *src = (const uint8_t *)data;
        uint8_t *dst = (uint8_t *)buf.bits;
        if (g_pixel_fmt == RETRO_PIXEL_FORMAT_XRGB8888) {
            /* libretro XRGB8888 = uint32 0xXXRRGGBB -> в памяти байты B,G,R,X.
               ANativeWindow R8G8B8X8_UNORM ждёт байты R,G,B,X.
               Без обмена R<->B красный и синий каналы перевёрнуты. */
            const size_t dst_stride = (size_t)buf.stride * 4;
            for (unsigned y = 0; y < height; y++) {
                const uint32_t *s = (const uint32_t *)(src + y * pitch);
                uint32_t *d = (uint32_t *)(dst + y * dst_stride);
                for (unsigned x = 0; x < width; x++) {
                    uint32_t p = s[x];
                    d[x] = (p & 0xFF00FF00u) | ((p >> 16) & 0xFFu) | ((p & 0xFFu) << 16);
                }
            }
        } else {
            /* RGB565: раскладка бит совпадает с HAL_RGB_565, копируем как есть */
            const size_t dst_stride = (size_t)buf.stride * 2;
            const size_t row_bytes = (size_t)width * 2;
            for (unsigned y = 0; y < height; y++) {
                memcpy(dst + y * dst_stride, src + y * pitch, row_bytes);
            }
        }
        ANativeWindow_unlockAndPost(win);
    }
    pthread_mutex_unlock(&g_mtx);
}

/* Кладём один выходной стерео-фрейм в кольцо; если места нет — ждём.
   Это и есть синхронизация скорости эмуляции по реальному времени. */
static void ring_push_stereo(int l, int r) {
    if (l > 32767) l = 32767; else if (l < -32768) l = -32768;
    if (r > 32767) r = 32767; else if (r < -32768) r = -32768;
    pthread_mutex_lock(&g_mtx);
    while (g_running && ring_space() < 2) {
        pthread_cond_wait(&g_cond, &g_mtx);
    }
    if (g_running) {
        g_ring[g_ring_w & (RING_SAMPLES - 1)] = (int16_t)l;
        g_ring[(g_ring_w + 1) & (RING_SAMPLES - 1)] = (int16_t)r;
        g_ring_w += 2;
        g_audio_produced += 2;
        pthread_cond_signal(&g_cond);
    }
    pthread_mutex_unlock(&g_mtx);
}

static size_t cb_audio_batch(const int16_t *data, size_t frames) {
    /* Ресэмплируем вход (частота ядра) в OUT_RATE через усредняющее окно
       шириной g_rs_step входных сэмплов. Окно может делить один входной
       сэмпл дробно — остаток переходит в следующее окно. */
    size_t i = 0;
    while (i < frames && g_running) {
        double remaining = g_rs_step - g_rs_acc_n;
        double avail = (double)(frames - i);
        if (avail < remaining) {
            /* весь остаток батча — в накопитель, выходного сэмпла не родилось */
            for (; i < frames; i++) {
                g_rs_acc_l += data[i * 2];
                g_rs_acc_r += data[i * 2 + 1];
            }
            g_rs_acc_n += avail;
            break;
        }
        size_t whole = (size_t)remaining;
        double frac = remaining - (double)whole;
        for (size_t k = 0; k < whole; k++, i++) {
            g_rs_acc_l += data[i * 2];
            g_rs_acc_r += data[i * 2 + 1];
        }
        double out_l = g_rs_acc_l, out_r = g_rs_acc_r, n = g_rs_acc_n + (double)whole;
        if (frac > 1e-9) { /* avail >= remaining > whole — data[i] существует */
            out_l += data[i * 2] * frac;
            out_r += data[i * 2 + 1] * frac;
            n += frac;
        }
        out_l /= n; out_r /= n;
        ring_push_stereo(
            (int)(out_l >= 0 ? out_l + 0.5 : out_l - 0.5),
            (int)(out_r >= 0 ? out_r + 0.5 : out_r - 0.5));
        /* неиспользованная часть data[i] уходит в следующее окно */
        if (frac > 1e-9) {
            g_rs_acc_l = data[i * 2] * (1.0 - frac);
            g_rs_acc_r = data[i * 2 + 1] * (1.0 - frac);
            g_rs_acc_n = 1.0 - frac;
            i++;
        } else {
            g_rs_acc_l = g_rs_acc_r = 0.0;
            g_rs_acc_n = 0.0;
        }
    }
    return frames;
}

static void cb_audio(int16_t left, int16_t right) {
    int16_t lr[2] = { left, right };
    cb_audio_batch(lr, 1);
}

static void cb_input_poll(void) { /* состояние приходит из Java синхронно */ }

static int16_t cb_input_state(unsigned port, unsigned device, unsigned index, unsigned id) {
    if (port != 0 || index != 0) return 0;
    if (device == RETRO_DEVICE_JOYPAD && id <= 15) {
        return (g_pad >> id) & 1;
    }
    return 0;
}

/* ---------- загрузка ядра ---------- */

static void *sym(const char *name) {
    void *s = dlsym(g_handle, name);
    if (!s) LOGE("нет символа %s: %s", name, dlerror());
    return s;
}

static int load_core(const char *path) {
    g_handle = dlopen(path, RTLD_NOW | RTLD_LOCAL);
    if (!g_handle) { LOGE("dlopen: %s", dlerror()); return -1; }

    p_init            = (void (*)(void))sym("retro_init");
    p_deinit          = (void (*)(void))sym("retro_deinit");
    p_api_version     = (unsigned (*)(void))sym("retro_api_version");
    p_get_system_info = (void (*)(struct retro_system_info *))sym("retro_get_system_info");
    p_get_system_av_info = (void (*)(struct retro_system_av_info *))sym("retro_get_system_av_info");
    p_set_environment = (void (*)(retro_environment_t))sym("retro_set_environment");
    p_set_video_refresh = (void (*)(retro_video_refresh_t))sym("retro_set_video_refresh");
    p_set_audio_sample = (void (*)(retro_audio_sample_t))sym("retro_set_audio_sample");
    p_set_audio_batch  = (void (*)(retro_audio_sample_batch_t))sym("retro_set_audio_sample_batch");
    p_set_input_poll   = (void (*)(retro_input_poll_t))sym("retro_set_input_poll");
    p_set_input_state  = (void (*)(retro_input_state_t))sym("retro_set_input_state");
    p_load_game        = (bool (*)(const struct retro_game_info *))sym("retro_load_game");
    p_unload_game      = (void (*)(void))sym("retro_unload_game");
    p_run              = (void (*)(void))sym("retro_run");
    p_reset            = (void (*)(void))sym("retro_reset");
    p_get_memory_data  = (void *(*)(unsigned))sym("retro_get_memory_data");
    p_get_memory_size  = (size_t (*)(unsigned))sym("retro_get_memory_size");

    if (!p_run || !p_load_game || !p_init) {
        LOGE("это не libretro-ядро");
        dlclose(g_handle);
        g_handle = NULL;
        return -2;
    }
    if (p_api_version && p_api_version() != RETRO_API_VERSION) {
        LOGE("несовместимая версия API: %u", p_api_version());
        dlclose(g_handle);
        g_handle = NULL;
        return -3;
    }

    struct retro_system_info si;
    memset(&si, 0, sizeof(si));
    p_get_system_info(&si);
    LOGI("ядро: %s %s", si.library_name ? si.library_name : "?",
         si.library_version ? si.library_version : "?");
    g_need_fullpath = si.need_fullpath ? 1 : 0;

    p_set_environment(cb_environment);
    p_set_video_refresh(cb_video);
    p_set_audio_sample(cb_audio);
    p_set_audio_batch(cb_audio_batch);
    p_set_input_poll(cb_input_poll);
    p_set_input_state(cb_input_state);
    p_init();
    return 0;
}

/* ---------- JNI ---------- */

JNIEXPORT jint JNICALL
Java_org_spoodi_trashbox_LibretroCore_nativeLoadCore(
        JNIEnv *env, jclass cls, jstring corePath, jstring sysDir, jstring saveDir) {
    const char *cp = (*env)->GetStringUTFChars(env, corePath, NULL);
    const char *sd = (*env)->GetStringUTFChars(env, sysDir, NULL);
    const char *vd = (*env)->GetStringUTFChars(env, saveDir, NULL);
    strncpy(g_sys_dir,  sd, sizeof(g_sys_dir) - 1);
    strncpy(g_save_dir, vd, sizeof(g_save_dir) - 1);
    int r = load_core(cp);
    (*env)->ReleaseStringUTFChars(env, corePath, cp);
    (*env)->ReleaseStringUTFChars(env, sysDir, sd);
    (*env)->ReleaseStringUTFChars(env, saveDir, vd);
    return r;
}

JNIEXPORT jint JNICALL
Java_org_spoodi_trashbox_LibretroCore_nativeLoadGame(JNIEnv *env, jclass cls, jstring romPath) {
    if (!g_handle) return -1;
    const char *rp = (*env)->GetStringUTFChars(env, romPath, NULL);
    struct retro_game_info gi;
    memset(&gi, 0, sizeof(gi));
    gi.path = rp;

    if (!g_need_fullpath) {
        /* Ядро хочет ROM в памяти (SameBoy, mGBA). SameBoy при этом ВООБЩЕ
           не открывает файл сам: с data=NULL он возвращает false ("Invalid content"). */
        FILE *f = fopen(rp, "rb");
        if (!f) {
            LOGE("не открыть ROM: %s", rp);
            (*env)->ReleaseStringUTFChars(env, romPath, rp);
            return -4;
        }
        fseek(f, 0, SEEK_END);
        long sz = ftell(f);
        fseek(f, 0, SEEK_SET);
        if (sz <= 0) {
            fclose(f);
            LOGE("ROM пуст или не читается: %s", rp);
            (*env)->ReleaseStringUTFChars(env, romPath, rp);
            return -4;
        }
        free(g_rom_buf);
        g_rom_buf = (uint8_t *)malloc((size_t)sz);
        if (!g_rom_buf || fread(g_rom_buf, 1, (size_t)sz, f) != (size_t)sz) {
            fclose(f);
            free(g_rom_buf); g_rom_buf = NULL; g_rom_size = 0;
            LOGE("не прочитать ROM: %s", rp);
            (*env)->ReleaseStringUTFChars(env, romPath, rp);
            return -4;
        }
        fclose(f);
        g_rom_size = (size_t)sz;
        gi.data = g_rom_buf;
        gi.size = g_rom_size;
        LOGI("ROM в памяти: %ld байт, %s", sz, rp);
    }

    bool ok = p_load_game(&gi);
    (*env)->ReleaseStringUTFChars(env, romPath, rp);
    if (!ok) {
        LOGE("ядро отвергло ROM (см. лог ядра выше)");
        return -2;
    }

    struct retro_system_av_info av;
    memset(&av, 0, sizeof(av));
    p_get_system_av_info(&av);
    g_base_w = av.geometry.base_width;
    g_base_h = av.geometry.base_height;
    g_fps = av.timing.fps;
    g_sample_rate = av.timing.sample_rate;
    rs_reset(g_sample_rate);
    LOGI("игра загружена: %dx%d, %.2f fps, %.0f Hz -> %d Hz",
         g_base_w, g_base_h, g_fps, g_sample_rate, OUT_RATE);

    pthread_mutex_lock(&g_mtx);
    g_ring_r = g_ring_w = 0;
    g_audio_produced = g_audio_consumed = 0;
    g_running = 1;
    pthread_mutex_unlock(&g_mtx);
    return 0;
}

JNIEXPORT jintArray JNICALL
Java_org_spoodi_trashbox_LibretroCore_nativeGetVideoSize(JNIEnv *env, jclass cls) {
    jintArray arr = (*env)->NewIntArray(env, 2);
    jint v[2] = { g_base_w, g_base_h };
    (*env)->SetIntArrayRegion(env, arr, 0, 2, v);
    return arr;
}

JNIEXPORT jint JNICALL
Java_org_spoodi_trashbox_LibretroCore_nativeGetSampleRate(JNIEnv *env, jclass cls) {
    return OUT_RATE; /* кольцевой буфер уже в частоте устройства — см. ресэмплер */
}

JNIEXPORT void JNICALL
Java_org_spoodi_trashbox_LibretroCore_nativeSetSurface(JNIEnv *env, jclass cls, jobject surface) {
    pthread_mutex_lock(&g_mtx);
    if (g_win) { ANativeWindow_release(g_win); g_win = NULL; }
    g_win_w = g_win_h = g_win_fmt = 0;
    if (surface) {
        g_win = ANativeWindow_fromSurface(env, surface);
    }
    pthread_mutex_unlock(&g_mtx);
}

JNIEXPORT void JNICALL
Java_org_spoodi_trashbox_LibretroCore_nativeSetPad(JNIEnv *env, jclass cls, jint mask) {
    pthread_mutex_lock(&g_mtx);
    g_pad = (uint16_t)mask;
    pthread_mutex_unlock(&g_mtx);
}

/* Прогон одного кадра ядра с учётом занятости (nativeStop не выгрузит
   библиотеку, пока кто-то внутри p_run). */
static void run_one_frame(void) {
    pthread_mutex_lock(&g_mtx);
    g_in_run++;
    pthread_mutex_unlock(&g_mtx);
    p_run();
    pthread_mutex_lock(&g_mtx);
    g_in_run--;
    pthread_cond_broadcast(&g_cond);
    pthread_mutex_unlock(&g_mtx);
}

JNIEXPORT void JNICALL
Java_org_spoodi_trashbox_LibretroCore_nativeRunFrame(JNIEnv *env, jclass cls) {
    if (g_handle && g_running) run_one_frame();
}

/*
 * Чтение звука, PULL-модель: если данных нет — прогоняем кадры ядра прямо
 * из аудио-потока. Эмуляция таким образом идёт ровно в темпе проигрывания
 * (как в RetroArch), а очередь звука не зависит от особенностей HAL и
 * не может накапливаться со временем: только кольцо (маленькое) + буфер
 * AudioTrack.
 */
JNIEXPORT jint JNICALL
Java_org_spoodi_trashbox_LibretroCore_nativeAudioRead(
        JNIEnv *env, jclass cls, jshortArray out, jint frames) {
    int silent_frames = 0;
    for (;;) {
        pthread_mutex_lock(&g_mtx);
        uint8_t running = g_running;
        uint32_t avail = ring_avail();
        pthread_mutex_unlock(&g_mtx);
        if (!running) return -1;
        if (avail >= 2) break;
        if (!g_handle || !p_run) return -1;
        run_one_frame();
        /* защита от вечного цикла, если ядро вдруг не даёт звук */
        if (++silent_frames > 60) {
            struct timespec ts;
            clock_gettime(CLOCK_REALTIME, &ts);
            ts.tv_nsec += 5 * 1000 * 1000;
            if (ts.tv_nsec >= 1000000000L) { ts.tv_sec++; ts.tv_nsec -= 1000000000L; }
            pthread_mutex_lock(&g_mtx);
            pthread_cond_timedwait(&g_cond, &g_mtx, &ts);
            pthread_mutex_unlock(&g_mtx);
            silent_frames = 0;
        }
    }

    pthread_mutex_lock(&g_mtx);
    uint32_t want = (uint32_t)frames * 2;
    uint32_t avail = ring_avail();
    uint32_t n = avail < want ? avail : want;
    n &= ~1u; /* только целые стерео-фреймы */

    jshort *dst = (*env)->GetShortArrayElements(env, out, NULL);
    for (uint32_t i = 0; i < n; i++) {
        dst[i] = g_ring[(g_ring_r + i) & (RING_SAMPLES - 1)];
    }
    (*env)->ReleaseShortArrayElements(env, out, dst, 0);
    g_ring_r += n;
    g_audio_consumed += n;

    static uint64_t last_report = 0;
    if (g_audio_consumed - last_report >= (uint64_t)OUT_RATE * 5 * 2) {
        last_report = g_audio_consumed;
        uint64_t q = g_audio_produced - g_audio_consumed;
        LOGI("очередь звука в кольце: %llu мс",
             (unsigned long long)(q / 2 * 1000 / OUT_RATE));
    }
    pthread_mutex_unlock(&g_mtx);
    return (jint)(n / 2);
}

JNIEXPORT jint JNICALL
Java_org_spoodi_trashbox_LibretroCore_nativeSaveSram(JNIEnv *env, jclass cls, jstring path) {
    if (!g_handle || !p_get_memory_size || !p_get_memory_data) return -1;
    size_t size = p_get_memory_size(RETRO_MEMORY_SAVE_RAM);
    if (size == 0) return 0;
    void *data = p_get_memory_data(RETRO_MEMORY_SAVE_RAM);
    if (!data) return -2;

    const char *p = (*env)->GetStringUTFChars(env, path, NULL);
    FILE *f = fopen(p, "wb");
    int r = 0;
    if (f) {
        r = fwrite(data, 1, size, f) == size ? 1 : -3;
        fclose(f);
    } else r = -4;
    (*env)->ReleaseStringUTFChars(env, path, p);
    return r;
}

JNIEXPORT jint JNICALL
Java_org_spoodi_trashbox_LibretroCore_nativeLoadSram(JNIEnv *env, jclass cls, jstring path) {
    if (!g_handle || !p_get_memory_size || !p_get_memory_data) return -1;
    size_t size = p_get_memory_size(RETRO_MEMORY_SAVE_RAM);
    if (size == 0) return 0;
    void *data = p_get_memory_data(RETRO_MEMORY_SAVE_RAM);
    if (!data) return -2;

    const char *p = (*env)->GetStringUTFChars(env, path, NULL);
    FILE *f = fopen(p, "rb");
    int r = 0;
    if (f) {
        r = fread(data, 1, size, f) > 0 ? 1 : -3;
        fclose(f);
    } else r = -4; /* файла нет — первая игра, это нормально */
    (*env)->ReleaseStringUTFChars(env, path, p);
    return r;
}

JNIEXPORT void JNICALL
Java_org_spoodi_trashbox_LibretroCore_nativeStop(JNIEnv *env, jclass cls) {
    pthread_mutex_lock(&g_mtx);
    g_running = 0;
    pthread_cond_broadcast(&g_cond); /* разбудить все ждущие потоки */
    pthread_mutex_unlock(&g_mtx);

    /* ждём, пока все потоки выйдут из p_run (до ~1 с), и только потом
       выгружаем ядро — иначе dlclose посреди кадра = падение */
    for (int i = 0; i < 100; i++) {
        pthread_mutex_lock(&g_mtx);
        long busy = g_in_run;
        pthread_mutex_unlock(&g_mtx);
        if (!busy) break;
        usleep(10000);
    }

    if (g_handle) {
        if (p_unload_game) p_unload_game();
        if (p_deinit) p_deinit();
        dlclose(g_handle);
        g_handle = NULL;
    }
    free(g_rom_buf); g_rom_buf = NULL; g_rom_size = 0;
    pthread_mutex_lock(&g_mtx);
    if (g_win) { ANativeWindow_release(g_win); g_win = NULL; }
    pthread_mutex_unlock(&g_mtx);
}

JNIEXPORT void JNICALL
Java_org_spoodi_trashbox_LibretroCore_nativeReset(JNIEnv *env, jclass cls) {
    if (g_handle && g_running && p_reset) p_reset();
}
