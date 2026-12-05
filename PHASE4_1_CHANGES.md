# Phase 4.1: Interactive Character Introductions & Bilingual Dr. Nabeel

This update builds on the existing Phases 1–5 architecture without rewriting core engines.

## 1. Interactive Companion Introductions (`shared/avatar-catalog.mjs`, `renderer/overlay.js`, `renderer/panel.html`, `renderer/panel.js`, `renderer/audio-sfx.js`)
- **Unique Spoken Introductions**: Every one of the 13 default characters (`casual`, `soldier`, `wizard`, `police`, `astronaut`, `robot`, `anime`, `fantasy`, `futuristic_ai`, `scientist`, `ninja`, `pirate`, `dr_nabeel`) has a distinct personality-aligned introduction line and `greetingMood` animation (`greetingMood` -> e.g. `focused`, `happy`, `celebrating`, `thinking`).
- **Studio Trigger & Anti-Overlap**: Clicking any character card in **Companion Studio -> 1. Characters** cancels any active speech (`speech.stop()`), animates the studio preview and desktop character, displays word-synced subtitles in `#speech-bubble`, and returns cleanly to ambient idle after speech completes.
- **No Auto-Replay Spam**: Opening Settings or switching Studio tabs never auto-plays introductions.
- **User Controls**: Added **Replay Intro**, **Skip**, and **Mute Intros** (`introMuted`) controls on the Studio preview card, plus `heardIntroductions` tracking persisted in settings.

## 2. Dr. Nabeel (`dr_nabeel`) — Bilingual Arabic & English Mentor (`shared/arabic-dialect.mjs`, `shared/personality.mjs`)
- **Persona & Preset**: Added `dr_nabeel` (`Dr. Nabeel (د. نبيل)`) to `DEFAULT_CHARACTERS` and `PERSONALITIES` in `shared/personality.mjs` with a complete line bank (without any unwanted `psst` prefixes).
- **Language Detection & Code-Switching**: `detectLanguage()`, `normalizeArabiziForChat()`, `resolveResponseLanguage()`, and `buildDrNabeelSystemHint()` support English, Arabic script, Latin-script Arabizi (e.g. `salam`, `keefak`, `yalla`, `7abibi`), and mixed code-switching.
- **7 Arabic Regional Dialects**:
  1. `jordanian` — Jordanian (`أردني`)
  2. `saudi` — Saudi Arabian (`سعودي`)
  3. `palestinian` — Palestinian (`فلسطيني`)
  4. `emirati` — Emirati (`إماراتي`)
  5. `egyptian` — Egyptian (`مصري`)
  6. `lebanese` — Lebanese (`لبناني`)
  7. `msa` — Modern Standard Arabic (`فصحى`)
- **Language & Dialect Settings**: Added persisted `languageMode` (`auto` | `ar` | `en`), `arabicDialect`, and `arabicVoiceEngine` (`auto` | `majed`) selectors under **Companion Studio -> 3. Voices**.

## 3. Natural Arabic Voice Routing & Empirical Evaluation (`main.js`, `preload.js`, `renderer/audio-sfx.js`)
- Arabic script (`[\u0600-\u06FF]`) is detected via `containsArabicScript()` in `SpeechManager.speak()` and routed strictly away from the English-only Kokoro-82M worker.
- Primary Arabic neural provider: `ipcMain.handle('tts:synthesizeArabic')` using `msedge-tts` (`OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3`), decoded and played through Web Audio (`playEncodedAudioBuffer`) with mouth lip-sync and word-timing synchronization.
- Offline fallback: macOS `say -v Majed` (`ar_001`) via `tts:speak` when neural synthesis is unavailable or `arabicVoiceEngine` is set to `'majed'`.

### Empirical Voice Verification Results (Tested Live on This Machine)
| Dialect | Text Persona | Voice Routing | Empirical Test Outcome | Classification |
| :--- | :--- | :--- | :--- | :--- |
| Jordanian (`jordanian`) | Jordanian | `ar-JO-TaimNeural` | Verified MP3 synthesis (`45,936 B`) | **Fully Supported Natural Male Neural** |
| Saudi Arabian (`saudi`) | Saudi Gulf | `ar-SA-HamedNeural` | Verified MP3 synthesis (`50,688 B`) | **Fully Supported Natural Male Neural** |
| Emirati (`emirati`) | Emirati Khaleeji | `ar-AE-HamdanNeural` | Verified MP3 synthesis (`51,408 B`) | **Fully Supported Natural Male Neural** |
| Lebanese (`lebanese`) | Lebanese | `ar-LB-RamiNeural` | Verified MP3 synthesis (`52,992 B`) | **Fully Supported Natural Male Neural** |
| Modern Standard Arabic (`msa`) | MSA / Fusha | `ar-SA-HamedNeural` | Verified MP3 synthesis (`58,032 B`) | **Fully Supported Natural Male Neural** |
| Palestinian (`palestinian`) | Palestinian phrasing | `ar-JO-TaimNeural` | Verified Levantine voice (`45,936 B`; Edge offers no `ar-PS-*` voice; `ar-SY-LaithNeural` also verified `25,344 B`) | **Usable Shared Levantine Neural + Majed Fallback** |
| Egyptian (`egyptian`) | Egyptian phrasing | `ar-EG-ShakirNeural` -> `Majed` | `ar-EG-ShakirNeural` failed twice upstream (`Stream closed before the synthesis completed`); automatically falls back to macOS `say -v Majed` (verified `.aiff` generation) | **Usable Offline Fallback Only (`Majed`)** |

## 4. Verification Summary
- Added `test/phase4_1.test.mjs` covering all 13 character introductions, all 7 dialect greetings, English intro mode, Arabizi/mixed/Arabic language routing, `dr_nabeel` personality & Arabic fallback replies, and settings persistence.
- `npm test`: **43/43 passing** (`node --test test/*.test.mjs`).
- Syntax verification passed across `main.js`, `preload.js`, `native/ai-worker.js`, `shared/*.mjs`, `test/*.mjs`, and `renderer/*.js`.
- Known limitations: `msedge-tts` neural voices require internet connectivity (falling back automatically to offline `Majed`), `ar-EG-ShakirNeural` is currently unreliable upstream on Microsoft Edge TTS, and Electron UI audio playback/mic capture in a live window remains interactive-only (verified structurally in code + IPC tests rather than headless GUI audio loopback).
