# Trashbox — Black & White Game Collection for Android

**Trashbox** is a minimalist Android launcher for a growing collection of retro‑style mini‑games and **GameBoy emulation**.  
Each game is either a standalone HTML file loaded in a full‑screen WebView, or a GameBoy ROM powered by a built‑in emulator.

> 🎮 **Current version includes 5 HTML games + 1 GameBoy demo.** New content is added monthly.

---

## 🎮 Games Included

| Game                     | Type | Description |
|--------------------------|------|-------------|
| **Fishing**              | HTML | Relaxing fishing simulator with day/night cycle, shop for bait & supplies, and auto‑sell. Cast your line, wait for a bite, then reel in. |
| **Root Bear**            | HTML | Pour the perfect root beer! A timing game where customers order a specific fill level — don't overfill or underfill. |
| **Voidblazers**          | HTML | Classic top‑down space shooter. Dodge enemy fire, collect stars to restore shields, survive waves of enemies. Auto‑fire is always on. |
| **Tooth Empire**         | HTML | A god‑game / civilization simulator set on a giant tooth. Settlements grow, fight wars, and evolve through 10 historical epochs. |
| **Unolatro** (new)       | HTML | A minimalist card‑based strategy game – plan your moves, outwit the opponent, and climb the ranks. |
| **Tobu Tobu Girl** (new) | GameBoy (ROM) | Arcade platformer — jump and dash your way through challenging levels. This game is included as a demonstration of the GameBoy emulator. |

---

## 📁 Project Structure (important)

```
app/src/main/
├── assets/
│   ├── games/                    ← HTML games
│   │   ├── fishing.html
│   │   ├── bearroot.html
│   │   ├── spaceshooter.html
│   │   ├── toothempire.html
│   │   └── unolatro.html
│   ├── games/roms/               ← GameBoy ROM files (.gb / .gbc)
│   │   └── tobudx.gb             (Tobu Tobu Girl)
│   └── gbemu.html                ← GameBoy emulator interface (HTML + JS)
├── java/com/trashbox/
│   ├── MainActivity.kt           ← game list (add new games here)
│   ├── GameActivity.kt           ← WebView loader (handles both HTML & GameBoy)
│   └── GameItem.kt               ← data model (includes Category enum)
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

### GameBoy ROM (NintendoBox category)
1. **Obtain a ROM** – ensure you have the legal right to distribute it (e.g., open‑source license like MIT, GPL, CC0, or explicit permission from the author).  
   ⚠️ **Never include commercial ROMs** – this will lead to DMCA takedown and account suspension.
2. Place the ROM file (`.gb` or `.gbc`) in `assets/games/roms/`.
3. Add an entry in `MainActivity.kt` inside the `nintendoBoxGames` list:
   ```kotlin
   GameItem("My Game", "mygame.gb", Category.NINTENDOBOX)
   ```
4. Rebuild the APK.

The emulator will automatically load the ROM when the user selects it.

---

## 📜 License & Legal Notice

### Code & Emulator
- The **Trashbox launcher** (Kotlin code, layouts) is proprietary and © its author.
- The **GameBoy emulator** core is based on [GameBoy-Online](https://github.com/taisel/GameBoy-Online) by Grant Galitz, distributed under the MIT License.  
  You can use, modify, and distribute the emulator code freely as long as you retain the original copyright notice.

### Games
- **HTML games** in the TrashBox category are freeware created by the author of Trashbox – they are part of this project and may be redistributed.
- **NintendoBox games** (GameBoy ROMs) are **not** part of the Trashbox codebase. The only included ROM, **Tobu Tobu Girl**, is distributed under the MIT License (code) and CC BY 4.0 (assets), which allow redistribution with attribution.  
  Any other ROM you add must have a similarly permissive license or explicit permission from its author.

**Important:** You are solely responsible for ensuring that any ROM you add to the `roms/` folder is legally distributable. The Trashbox project does not condone piracy and will not accept pull requests containing unlicensed ROMs.

---

## 🛠️ Technical Notes

- HTML games automatically receive a **grayscale(100%)** filter for a unified black‑and‑white aesthetic.
- GameBoy emulation runs in a separate WebView with its own HTML/JS interface – no grayscale filter is applied, preserving the original console look.
- The app uses the system **Back** button to exit the game (returns to main menu).
- All controls are touch‑optimised – no keyboard required.

---

## 🤝 Contributing

If you'd like to add more games or improve the launcher, feel free to fork the repository. Please keep the black‑and‑white aesthetic and mobile‑first approach.  
**PRs containing new ROM files will be rejected** – only code improvements and new HTML games (with proper attribution) are welcome.

---

## 💖 Support

[![DonationAlerts](https://img.shields.io/badge/DonationAlerts-Support-FF6B6B?style=for-the-badge&logo=donationalerts)](https://www.donationalerts.com/r/spooodi)

**Enjoy your Trashbox collection!** 🎮