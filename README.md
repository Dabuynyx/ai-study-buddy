# 🎓 AI Study Buddy

An animated desktop study companion that sits on your screen, runs a focus timer, notices when you leave or get distracted (using your camera), and talks with you.

**Website:** https://dabuynyx.github.io/ai-study-buddy/

## ⬇️ Download

Go to the **[latest release](https://github.com/Dabuynyx/ai-study-buddy/releases/latest)** and pick your file:

| Your computer | Download this file |
|---|---|
| Windows 10/11 | `AI-Study-Buddy-Setup-x.x.x.exe` |
| Mac with Apple chip (M1/M2/M3/M4) | `AI-Study-Buddy-x.x.x-arm64.dmg` |
| Mac with Intel chip | `AI-Study-Buddy-x.x.x-x64.dmg` |

Not sure which Mac you have?  → Apple menu → **About This Mac**. If it says "Chip: Apple M…", pick **arm64**.

## 🪟 Install on Windows

1. Double-click the `.exe` you downloaded.
2. If a blue **"Windows protected your PC"** box appears, click **More info** → **Run anyway**.
   (This shows because the app isn't paid-signed by Microsoft. It's safe.)
3. It installs by itself and opens. You'll find **AI Study Buddy** on your Desktop and in the Start menu.

## 🍎 Install on Mac

1. Double-click the `.dmg` you downloaded.
2. Drag **AI Study Buddy** into the **Applications** folder.
3. Open **Terminal** (press ⌘ Space, type `Terminal`, press Enter), paste this line and press Enter:
   ```
   xattr -cr "/Applications/AI Study Buddy.app"
   ```
   (Needed once, because the app isn't paid-signed by Apple. Without it macOS may say the app "is damaged".)
4. Open **AI Study Buddy** from Applications or Spotlight (⌘ Space → "AI Study Buddy").
5. When asked, click **Allow** for Camera and Microphone.

## 🚀 First use

- The buddy appears on your screen. Click the **timer** to start a focus session.
- Click the **⚙️** button to open the Control Panel (characters, settings, camera).
- Click the **🎤** button to talk to it. Click again to turn the mic off.
- **Faster, smarter replies (optional, free):** get a key at https://aistudio.google.com/apikey, then in Settings → AI choose **Gemini** and paste the key.

## 🛠️ Run from source (developers)

```bash
git clone https://github.com/Dabuynyx/ai-study-buddy.git
cd ai-study-buddy
npm install
npm start
```

Build installers yourself: `npm run dist`. Pushing a tag like `v1.0.1` builds Windows and Mac installers automatically via GitHub Actions.

## ❓ Problems

- **Camera not working (Mac):** System Settings → Privacy & Security → Camera → turn on AI Study Buddy.
- **No sound:** check the app isn't muted in the Control Panel.
- **Something else:** [open an issue](https://github.com/Dabuynyx/ai-study-buddy/issues).
