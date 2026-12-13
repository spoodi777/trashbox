# Trashbox — Black & White Game Collection for Android

**Trashbox** is a minimalist Android launcher for a growing collection of retro‑style mini‑games and **Game Boy / Game Boy Advance emulation**.
HTML games run in a full‑screen WebView; ROMs run on **native libretro cores** — the same technology that powers RetroArch, at native speed.

> 🎮 **Current version: 6 HTML games + GB/GBC/GBA emulation with import.** New content is added monthly.

---

## 🎮 Games Included

| Game                     | Type | Description |
|--------------------------|------|-------------|
| **World Bike** (new)     | HTML | A black‑and‑white round‑the‑world bicycle ride: pedal two buttons in turns, brake by holding one and pressing the other. One continuous shoreline route through **142 countries and coasts** (England → the Mediterranean → all around Africa → Arabia → India → Asia → ice → around both Americas → the Arctic → home), day/night cycle with real time zones, needs (food, water, sleep, teeth, toilet), roadside shops, Twitch‑donation income, and autosaves. Two modes: a ~10‑minute test world or a full real year. |
| **Fishing**              | HTML | Relaxing fishing simulator with day/night cycle, shop for bait & supplies, and auto‑sell. Cast your line, wait for a bite, then reel in. |
| **Root Bear**            | HTML | Pour the perfect root beer! A timing game where customers order a specific fill level — don't overfill or underfill. |
| **Voidblazers**          | HTML | Classic top‑down space shooter. Dodge enemy fire, collect stars to restore shields, survive waves of enemies. Auto‑fire is always on. |
| **Tooth Empire**         | HTML | A god‑game / civilization simulator set on a giant tooth. Settlements grow, fight wars, and evolve through 10 historical epochs. |
| **Unolatro**             | HTML | A minimalist card‑based strategy game – plan your moves, outwit the opponent, and climb the ranks. |
| **Tobu Tobu Girl**       | Game Boy (ROM) | Arcade platformer — jump and dash your way through challenging levels. Included as a demonstration of the Game Boy emulator. |

---

## 🕹️ Emulation (native libretro cores)

The launcher has three sections: **TrashBox** (HTML games), **GB / GBC** and **GBA**. Emulation runs on native cores loaded through a custom minimal libretro frontend (`libretro-bridge.c`) — **no RetroArch code (GPLv3) is used**, so the proprietary launcher stays license‑clean.

| System | Core | License | Notes |
|--------|------|---------|-------|
| GBA | **mGBA** | MPL‑2.0 | Full speed, L/R buttons shown |
| GB / GBC | **SameBoy** | MIT | Accurate, battery saves supported |

- Video is rendered straight into a `SurfaceView` (`ANativeWindow`), audio into an `AudioTrack` ring buffer — frame pacing follows the audio queue, just like RetroArch.
- **Battery saves (SRAM)** are written automatically on exit to `filesDir/saves/*.srm` and restored on the next launch.
- On‑screen touch controls: D‑pad, A/B, Start/Select (+ L/R for GBA).

### Adding your own ROMs — three ways

1. **File picker** — "📂 Add file…" in the GB/GBC or GBA section. Supports `.gb`, `.gbc`, `.gba` **and `.zip` archives** (validated and unpacked automatically).
2. **Download by URL** — "⬇ Download ROM…", with browser headers and anti‑leech handling; two freeware homebrew presets included.
3. **Bundle into the APK** — drop files into `app/src/main/assets/games/roms/`; they are picked up automatically (no list editing needed).

Long‑press a user‑added ROM to delete it. Every file is validated (cartridge header check, HTML‑page rejection) before it lands in the list.

> ⚠️ Only add ROMs you have the legal right to use — freeware/homebrew with permissive licenses. **Never commercial ROMs.**

---

## 📁 Project Structure (important)

```
app/src/main/
├── assets/
│   ├── games/                    ← HTML games
│   │   ├── bicycle.html / bicycle.js   (World Bike)
│   │   ├── fishing.html
│   │   ├── bearroot.html
│   │   ├── spaceshooter.html
│   │   ├── toothempire.html
│   │   └── unolatro.html
│   └── games/roms/               ← bundled ROMs (.gb / .gbc / .gba), auto‑scanned
│       └── tobudx.gb             (Tobu Tobu Girl)
├── cpp/
│   ├── libretro-bridge.c         ← custom libretro frontend (video/audio/input/saves)
│   ├── libretro.h                ← libretro API header (MIT)
│   └── CMakeLists.txt
├── jniLibs/{arm64-v8a,armeabi-v7a}/
│   ├── mgba_libretro_android.so      ← GBA core (MPL‑2.0)
│   └── sameboy_libretro_android.so   ← GB/GBC core (MIT)
├── java/org/spoodi/trashbox/
│   ├── MainActivity.kt           ← sections & game list (add new HTML games here)
│   ├── GameActivity.kt           ← WebView loader for HTML games
│   ├── NativeEmuActivity.kt      ← native emulator screen
│   ├── LibretroCore.kt           ← JNI wrapper
│   ├── RomImporter.kt            ← zip unpack + ROM validation
│   ├── RomDownloadActivity.kt    ← download ROMs by URL
│   ├── GameItem.kt               ← data model (Category enum)
│   └── GameListAdapter.kt
└── res/layout/                   ← XML layouts
```

---

## 🎮 How to Add a New Game

### HTML Game (TrashBox category)
1. **Prepare your HTML file** – fully self‑contained, responsive, touch‑friendly.
2. Place it in `assets/games/`.
3. Add an entry in `MainActivity.kt` inside the `trashBoxGames` list:
   ```kotlin
   GameItem("My Game", "mygame.html", Category.TRASHBOX)
   ```
4. Rebuild the APK.

### Bundled ROM
1. **Obtain a ROM** – ensure you have the legal right to distribute it (e.g., open‑source license like MIT, CC0, or explicit permission from the author).
2. Place the ROM file (`.gb`, `.gbc`, `.gba`) in `assets/games/roms/` — it appears in the matching section automatically.
3. Rebuild the APK.

---

## 📜 License & Legal Notice

### Code & Cores
- The **Trashbox launcher** (Kotlin code, layouts, the libretro bridge) is proprietary and © its author.
- **mGBA** is distributed under the **MPL‑2.0** license; **SameBoy** under the **MIT** license. Both are used as unmodified prebuilt cores from the official libretro buildbot; their license texts ship in `licenses/`.
- The **libretro API header** (`libretro.h`) is MIT‑licensed.

### Games
- **HTML games** in the TrashBox category are freeware created by the author of Trashbox – they are part of this project and may be redistributed.
- **Bundled ROMs** are **not** part of the Trashbox codebase. The only included ROM, **Tobu Tobu Girl**, is distributed under the MIT License (code) and CC BY 4.0 (assets), which allow redistribution with attribution.
  Any other ROM you add must have a similarly permissive license or explicit permission from its author.

**Important:** You are solely responsible for ensuring that any ROM you add is legally distributable. The Trashbox project does not condone piracy and will not accept pull requests containing unlicensed ROMs.

---

## 🛠️ Technical Notes

- HTML games automatically receive a **grayscale(100%)** filter for a unified black‑and‑white aesthetic.
- **World Bike** is the only HTML game with a persistent save (`localStorage`, autosave every 5 s and on minimize).
- Emulation runs natively via JNI/NDK — no Java‑side frame copying; requires **NDK (Side by side)** and **CMake** to build.
- Core `.so` files use legacy JNI‑lib packaging so they can be `dlopen`ed from disk.
- The app uses the system **Back** button to exit a game (ROMs are SRAM‑saved automatically on exit).
- All controls are touch‑optimised – no keyboard required.

---

## 🤝 Contributing

If you'd like to add more games or improve the launcher, feel free to fork the repository. Please keep the black‑and‑white aesthetic and mobile‑first approach.
**PRs containing new ROM files will be rejected** – only code improvements and new HTML games (with proper attribution) are welcome.

---

## 💖 Support

[![DonationAlerts](https://img.shields.io/badge/DonationAlerts-Support-FF6B6B?style=for-the-badge&logo=donationalerts)](https://www.donationalerts.com/r/spooodi)

**Enjoy your Trashbox collection!** 🎮
