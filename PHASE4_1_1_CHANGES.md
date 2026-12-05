# Phase 4.1.1 — Dr. Nabeel Likeness & Speech Synchronization Fix

## 1. Objective 1: Dr. Nabeel Portrait Likeness & Traditional Sheikh Outfit
- **Reference Features Captured in Study Buddy Vector Style** ([avatar-catalog.mjs](file:///Users/adnan.alhmoud/Desktop/study-buddy/shared/avatar-catalog.mjs), [character-svg.js](file:///Users/adnan.alhmoud/Desktop/study-buddy/renderer/character-svg.js)):
  - Defined adult oval facial contour (`long_oval`) with tapered chin/jawline, neck inside collar, subtle straight nose bridge/tip, proportionate oval ears, and toned-down blush (`0.12` idle opacity).
  - Skin tone (`levant_olive`: `#d9a980` -> `#bd885e`), close-set almond dark-brown eyes (`almond` + `dark_brown`: `#2c1810`), thicker dark arched eyebrows (`stroke-width="5.2"`), jet-black short cropped hair (`buzz` + `jet_black`), and neat center-parted trimmed upper-lip moustache (`trimmed_mustache`).
  - Traditional Sheikh attire: crisp white thobe with mandarin collar, front placket, and 3 buttons (`white_thobe` + `thobe_white`) paired with a back-draping white ghutra (`renderBackAccessory`) and twin-coil black agal (`ghutra_agal`).
  - Preserved all Studio customization layers, randomization/reset, presets, blinking, gaze tracking, expressions/moods, and live lip-sync visemes.

## 2. Objective 2: Speech, Caption & Lip-Sync Root Causes Found & Fixed

### Root Causes Identified
1. **Unanchored English-only word weights & missing speech-bounds alignment** (`shared/speech-sync.mjs`):
   - `computeWordTimings` stripped non-ASCII letters (`[^a-zA-Z0-9]`), giving every Arabic word zero character weight and causing Arabic captions to advance at uniform wrong speeds.
   - `computeWordTimings` spanned the full `[0, buf.duration]`, ignoring leading/trailing codec silence. Real Kokoro-82M synthesis (`"First sentence done. Second sentence starts now!"`) measured `totalDur = 3.375s` with **`0.340s` leading silence and `0.435s` trailing silence (`2.940s -> 3.375s`)**, making captions highlight `340ms` early and linger past speech end.
2. **Un-synchronized spawned `macOS say` & suspended `AudioContext` clock drift** (`renderer/audio-sfx.js`, `main.js`):
   - `startCtxTime = ctx.currentTime` was captured before `ctx.resume()` awaited or audio scheduling settled, without compensating for `scheduledStart` or `outputLatency`.
   - `macOS say` (`Samantha`, `Majed`) spawned asynchronously via `/usr/bin/say` with a guessed WPM timer that never knew actual spawn latency or speech duration.
3. **Discarded provider WordBoundary metadata** (`main.js`, `renderer/audio-sfx.js`):
   - `tts:synthesizeArabic` did not request `WordBoundary` metadata from `msedge-tts` (`wordBoundaryEnabled: true`), throwing away genuine word onset timestamps.
4. **Mid-sentence caption replacement & pause grinning** (`renderer/audio-sfx.js`, `renderer/character-svg.js`, `renderer/panel.js`):
   - Multi-sentence playback replaced displayed caption text at sentence boundaries rather than walking across unified tokens.
   - `CharacterSVG.setMouthLevel(0)` previously cleared `hasLiveAudioSync = false`, letting the dummy `speakInterval` animate the mouth during inter-word silence pauses.
   - Companion Studio preview used a hardcoded `3200ms` timer instead of actual `speech.isSpeaking` state.

### Architecture Implemented
- **Authoritative AudioContext Timeline (`renderer/audio-sfx.js`)**:
  - Awaits `ensureAudioCtx()` resume before scheduling (`scheduledStart = ctx.currentTime + 0.015`) and drives word highlight index + RMS/ZCR lip-sync inside one shared `requestAnimationFrame` clock (`elapsed = ctx.currentTime - scheduledStart - outputLatency`).
  - All primary audio paths decode into Web Audio `AudioBuffer`:
    - **Arabic Neural (`msedge-tts`)**: `tts:synthesizeArabic` now collects genuine `WordBoundary` events (`offsetSec`, `durationSec`) mapped through `alignProviderWordTimings()` with pitch-rate scaling (`playbackRate`).
    - **Kokoro-82M English**: PCM buffer analyzed by `detectSpeechBounds()` to map word timings onto `[startSec, endSec]` of audible speech.
    - **macOS `say` (`Samantha`, `Majed`)**: New `tts:synthesizeMac` IPC generates temporary `.wav` (`LEI16@22050`), decodes it into `AudioContext`, detects real `speechBounds`, and drives real-time RMS/ZCR mouth visemes + captions identically to neural TTS (direct `tts:speak` retained only as last-resort fallback).
- **Continuous Captions & Clean Visemes (`shared/speech-sync.mjs`, `renderer/character-svg.js`, `renderer/overlay.js`, `renderer/panel.js`)**:
  - Added Arabic sentence delimiters (`؟`, `؛`), Unicode `\p{L}\p{N}` word weighting, `buildFullCaptionTokens()`, `classifyMouthShape()` (`< 0.025` RMS silence gate -> `'closed'`, `'narrow'`, `'mid'`, `'wide'`, `'round'`), `dir="auto"` on captions, and live `isSpeaking` broadcast to Companion Studio.
  - `SpeechManager.stop()` immediately increments `speakSeq`, stops & disconnects `activeSource`, cancels `requestAnimationFrame`, and resets mouth to `(0, 'closed')` so skipped/superseded utterances leave zero stale state. Added `pause()` / `resume()` support via `AudioContext`.

## 3. Modified Files
- [shared/avatar-catalog.mjs](file:///Users/adnan.alhmoud/Desktop/study-buddy/shared/avatar-catalog.mjs)
- [shared/speech-sync.mjs](file:///Users/adnan.alhmoud/Desktop/study-buddy/shared/speech-sync.mjs)
- [renderer/character-svg.js](file:///Users/adnan.alhmoud/Desktop/study-buddy/renderer/character-svg.js)
- [renderer/audio-sfx.js](file:///Users/adnan.alhmoud/Desktop/study-buddy/renderer/audio-sfx.js)
- [renderer/overlay.js](file:///Users/adnan.alhmoud/Desktop/study-buddy/renderer/overlay.js)
- [renderer/panel.js](file:///Users/adnan.alhmoud/Desktop/study-buddy/renderer/panel.js)
- [main.js](file:///Users/adnan.alhmoud/Desktop/study-buddy/main.js)
- [native/ai-worker.js](file:///Users/adnan.alhmoud/Desktop/study-buddy/native/ai-worker.js)
- [preload.js](file:///Users/adnan.alhmoud/Desktop/study-buddy/preload.js)
- [test/phase4_1_1.test.mjs](file:///Users/adnan.alhmoud/Desktop/study-buddy/test/phase4_1_1.test.mjs)

## 4. Verification & Real Audio Measurements
- **Automated Test Suite (`npm test`)**: **48/48 passing** (`node --test test/*.test.mjs`, 0 failures, 0 skipped), including 5 new Phase 4.1.1 tests covering Dr. Nabeel's SVG likeness/outfit/visemes, Arabic/English `computeWordTimings`, `alignProviderWordTimings`, `detectSpeechBounds`, `buildFullCaptionTokens`, `classifyMouthShape`, and `SpeechManager` cancellation/fallback/multi-sentence flows.
- **Electron Worker Stability Fix (`main.js`, `native/ai-worker.js`)**: Isolated `onnxruntime-node` from Electron's `worker_threads.Worker` (`v8::HandleScope::CreateHandle()` SIGABRT) by spawning `native/ai-worker.js` via `child_process.fork` with `ELECTRON_RUN_AS_NODE: '1'` and base64 PCM transfer (`FORKED_WORKER_KOKORO_OK { ok: true, sampleRate: 24000, samples: 57000 }`).
- **Syntax Checks**: Passed across `main.js`, `preload.js`, `native/ai-worker.js`, `shared/*.mjs`, `test/*.mjs`, and `renderer/*.js`.
- **Real Synthesis & Timestamp Inspection (Live Providers on This Mac)**:
  - **Edge Neural Arabic (`ar-JO-TaimNeural`)**:
    - Short (`"السلام عليكم يا غالي!"`): `synthMs=1602ms`, `4/4` WordBoundary alignments (`0.100s` -> `1.775s`, `source: 'provider'`).
    - Multi-sentence (`"أنا الدكتور نبيل. يلا نشد حيلنا وننجز اليوم!"`): Sentence 1 `3/3` (`0.100s` -> `1.325s`), Sentence 2 `5/5` (`0.100s` -> `2.250s`).
  - **Kokoro-82M (`af_heart`)**:
    - Multi-sentence (`"First sentence done. Second sentence starts now!"`): `24kHz` PCM `totalDur=3.375s`, `detectSpeechBounds` trimmed leading silence to `0.340s` and trailing silence to `2.940s`.
  - **macOS `say` WAV (`Samantha`, `Majed`)**:
    - English (`Samantha`): `totalDur=2.300s`, active `bounds: 0.000s..2.115s` (trimmed `185ms` trailing silence).
    - Arabic offline fallback (`Majed`): `totalDur=3.802s`, active `bounds: 0.000s..3.632s` (trimmed `170ms` trailing silence).

## 5. Remaining Limitations
- Spoken audio vs visual frames were not recorded/captured through an Electron GUI speaker loopback or screen recording in an interactive desktop session; runtime scheduling logic inside Web Audio playback was verified structurally and against deterministic fake `AudioContext` tests, while provider audio buffers/WordBoundary timestamps were verified directly against live Kokoro, `msedge-tts`, and macOS `say` outputs.
- Spoken word timestamps for Kokoro-82M and macOS `say` remain phoneme/energy-bounded estimated alignments (`source: 'estimated'`) rather than genuine per-word acoustic timestamps (`source: 'provider'`, which Edge Neural Arabic provides).
- Viseme classification is amplitude/ZCR/orthography-driven rather than true phoneme forced alignment.
