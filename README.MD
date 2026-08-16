# Trashbox — Black & White Game Collection for Android

**Trashbox** is a minimalist Android launcher for a growing collection of retro‑style mini‑games.  
Each game is a standalone HTML file loaded in a full‑screen WebView — no extra permissions, no bloat.  
The app interface is in English, but you can add games with any language inside.

> 🎮 **Current version includes 4 games.** New games are added monthly.

---

## 🎮 Games Included

| Game | Description | Controls (mobile) |
|------|-------------|-------------------|
| **Fishing** | Relaxing fishing simulator with day/night cycle, shop for bait & supplies, and auto‑sell. Cast your line, wait for a bite, then reel in. | Tap water to cast; tap **REEL** button or swipe up/down to reel; tap bait name to change bait; tap **Shop**, **Food**, **Beer**, **Coffee** to manage resources. |
| **Root Bear** | Pour the perfect root beer! A Playdate‑style timing game. Customers order a specific fill level — don't overfill or underfill. | Hold your finger on the screen to pour; release to stop. Tap **SERVE** button or tap the screen quickly (short tap) to serve the drink. |
| **Voidblazers** | Classic top‑down space shooter. Dodge enemy fire, collect stars to restore shields, survive waves of enemies. Auto‑fire is always on. | Drag your finger anywhere on the screen to move your ship. Tap **RESTART** button on game over. |
| **Tooth Empire** | A god‑game / civilization simulator set on a giant tooth. Settlements grow, fight wars, and evolve through 10 historical epochs. Each epoch brings a new random cultural variation. | Tap a city to see its details (info bar at bottom). Tap empty space to trigger a phase transition preview. Use speed buttons (1×, 2×, 5×, 10×) to adjust game speed. |

---

## 📁 Project Structure (important)

```
app/src/main/
├── assets/
│   └── games/                ← place all HTML games here
│       ├── fishing.html
│       ├── bearroot.html
│       ├── spaceshooter.html
│       └── toothempire.html
├── java/com/trashbox/
│   ├── MainActivity.kt       ← game list (add new games here)
│   ├── GameActivity.kt       ← WebView loader
│   └── GameItem.kt           ← data model
└── res/layout/               ← XML layouts
```

---

## ➕ How to Add a New Game (monthly updates)

1. **Prepare your HTML file**
   - Must be fully self‑contained (all CSS/JS inside one file).
   - Add the `viewport` meta tag:  
     `<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">`
   - Use **touch events** (or both touch and mouse) for mobile‑friendly controls.
   - If using Canvas, make it responsive via `canvas.width = window.innerWidth` etc.
   - Test it in a mobile browser before adding.

2. **Place the file in `assets/games/`**
   - For example: `yourgame.html`.

3. **Add an entry to the game list in `MainActivity.kt`**  
   Open `MainActivity.kt`, find the `games` list:
   ```kotlin
   val games = listOf(
       GameItem("Fishing", "fishing.html"),
       GameItem("Root Bear", "bearroot.html"),
       GameItem("Voidblazers", "spaceshooter.html"),
       GameItem("Tooth Empire", "toothempire.html")
       // Add your new game here:
       // GameItem("My Game", "mygame.html")
   )
   ```
   The order on screen matches the list order.

4. **Rebuild the APK** — your new game will appear in the main menu.

---

## 🛠️ Adapting HTML Games for Trashbox

- The app applies a **grayscale(100%)** filter to the entire WebView. Your game will appear black & white automatically — no need to modify colours.
- The screen is fully occupied by the game. Add `touch-action: none` and `user-select: none` to prevent zoom and text selection.
- Use the system **Back** button to exit the game (returns to main menu, or goes back inside the game's history if you implement it).

---

## 🤝 Contributing

If you'd like to add more games or improve the launcher, feel free to fork the repository. Please keep the black‑and‑white aesthetic and mobile‑first approach.

---

**Enjoy your Trashbox collection!** 🎮

## 💖 Support
[![DonationAlerts](https://img.shields.io/badge/DonationAlerts-Support-FF6B6B?style=for-the-badge&logo=donationalerts)](https://www.donationalerts.com/r/spooodi)