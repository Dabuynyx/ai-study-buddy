# Phase 4 Upgrade Notes: Character Customization, Avatar Builder & Voice Studio

## 1. Implemented Functionality
- **Character Library (12 Distinct Companions)**: Created [shared/avatar-catalog.mjs](shared/avatar-catalog.mjs) with 12 visually distinct default characters, each with unique outfit/accessory geometry, accent color, default personality, and paired default voice.
- **Modular Procedural Avatar Studio**: Replaced monolithic SVG markup in [renderer/character-svg.js](renderer/character-svg.js) with composable vector layers (`renderOutfit`, `renderFaceShape`, `renderEyes`, `renderBackHair`, `renderFrontHair`, `renderFacialHair`, `renderAccessory`), supporting live previews, mood previews (`idle`, `happy`/speaking, `listening`, `thinking`, `break`), **Randomize**, **Reset**, and saved custom preset management (Save, Apply, Rename, Duplicate, Delete).
- **Voice Studio & Character Pairing**: Created [shared/voice-catalog.mjs](shared/voice-catalog.mjs) with 12 named voices (6 female, 6 male) featuring style badges, descriptions, **Preview**, **Select**, **Assign to Character**, **Speed** (`0.75x–1.45x`), and **Pitch** (`0.80x–1.20x`) integrated directly into `SpeechManager` in [renderer/audio-sfx.js](renderer/audio-sfx.js) (`src.detune` pitch shifting + timing compensation so word sync stays locked to spoken audio).
- **Expanded Personality System**: Added `professional`, `motivational`, `calm`, and `minimal` presets alongside the 5 existing personalities in [shared/personality.mjs](shared/personality.mjs), plus a sanitized `customPersonalityPrompt` field that guides tone without overriding safety, privacy, or timer accuracy.
- **Companion Studio UI**: Added the **Companion Studio** tab (`Characters`, `Customize`, `Voices`, `Personality`) in [renderer/panel.html](renderer/panel.html), [renderer/panel.css](renderer/panel.css), and [renderer/panel.js](renderer/panel.js) with real-time persistence to [shared/defaults.mjs](shared/defaults.mjs) / `study-buddy-data.json` and instant reflection on the floating overlay character ([renderer/overlay.js](renderer/overlay.js)).

## 2. Files Added & Modified
- **Added**: [shared/avatar-catalog.mjs](shared/avatar-catalog.mjs), [shared/voice-catalog.mjs](shared/voice-catalog.mjs), [test/phase4.test.mjs](test/phase4.test.mjs), [PHASE4_CHANGES.md](PHASE4_CHANGES.md)
- **Modified**: [shared/defaults.mjs](shared/defaults.mjs), [shared/personality.mjs](shared/personality.mjs), [renderer/character-svg.js](renderer/character-svg.js), [renderer/audio-sfx.js](renderer/audio-sfx.js), [renderer/overlay.js](renderer/overlay.js), [renderer/panel.html](renderer/panel.html), [renderer/panel.css](renderer/panel.css), [renderer/panel.js](renderer/panel.js)

## 3. Available Characters (12)
1. **Sgt. Vance** (`soldier`) — Tactical armor & helmet
2. **Archmage Eldrin** (`wizard`) — Arcane robe, long beard & star wizard hat
3. **Officer Maya** (`police`) — Police uniform, gold badge & cap
4. **Commander Nova** (`astronaut`) — Spacesuit & orbital glass visor
5. **Unit BMO-9** (`robot`) — Robotic chassis, LED visor & goggles
6. **Alex** (`casual`) — Cozy hoodie & headphones
7. **Sora** (`anime`) — Academy blazer, large anime eyes & spiky sakura hair
8. **Lyra of Silverwood** (`fantasy`) — Forest cloak, pointed elf ears & circlet
9. **AURA-7** (`futuristic_ai`) — Cyber suit, cyan visor & holographic halo
10. **Dr. Faraday** (`scientist`) — Lab coat, pens, goatee & round glasses
11. **Kage** (`ninja`) — Shinobi wraps, wild dark hair & headband
12. **Capt. Morgan** (`pirate`) — Crimson captain coat, mustache & tricorne hat

## 4. Customization Options
- **Appearance**: 5 Face Shapes, 7 Skin Tones, 5 Eye Shapes, 7 Eye Colors, 8 Hair Styles, 8 Hair Colors, 5 Facial Hair styles
- **Clothing & Accessories**: 12 Clothing styles, 8 Outfit Color palettes, 13 Accessories/Headgear options

## 5. Available Voices & Actual TTS Providers
All 12 Voice Studio voices use the local offline **Kokoro-82M** (`kokoro-js` in dedicated `ttsWorker`) as primary provider, with **macOS `/usr/bin/say`** fallback and Web Speech fallback:
- **Female**: `Heart` (`af_heart` / `Samantha`), `Bella` (`af_bella` / `Samantha`), `Nova` (`af_nova` / `Samantha`), `Sarah` (`af_sarah` / `Samantha`), `Emma` (`bf_emma` / `Karen`), `Lily` (`bf_lily` / `Karen`)
- **Male**: `Onyx` (`am_onyx` / `Alex`), `Michael` (`am_michael` / `Daniel`), `Adam` (`am_adam` / `Alex`), `Puck` (`am_puck` / `Alex`), `George` (`bm_george` / `Daniel`), `Echo` (`am_echo` / `Alex`)

## 6. Testing Results
- `npm test` (`node --test test/*.test.mjs`): verifies all Phase 1, Phase 2, Phase 3, and Phase 4 unit tests cleanly.
- Syntax validation (`node --check`) across all `.js` and `.mjs` modules.
- Electron app relaunched live (`npm start`) and verified running cleanly.

## 7. Known Limitations
- Pitch adjustment uses Web Audio `BufferSourceNode.detune` (`±1.2` semitones across `0.80–1.20`) because `kokoro-js` exposes `speed` without a native pitch parameter; extreme pitch changes slightly shift duration (compensated cleanly in `computeWordTimings`), and macOS `say` fallback does not receive detune pitch.
- Automated Node tests verify avatar geometry/catalogs, preset CRUD, voice resolution, personality banks, and persistence; interactive button clicks and audio output are tested inside the running Electron window.
