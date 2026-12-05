# Study Buddy Fundamentals Upgrade Notes

## 1. Speech Synchronization & Non-Blocking Audio Pipeline
- **[shared/speech-sync.mjs](shared/speech-sync.mjs)**: Added sentence splitting (`splitSentences`) that preserves decimals/abbreviations and merges tiny fragments, plus character-and-punctuation-weighted word timing calculation (`computeWordTimings`, `getActiveWordIndex`).
- **[main.js](main.js)** & **[native/ai-worker.js](native/ai-worker.js)**: Isolated Kokoro-82M TTS onto a dedicated `ttsWorker` thread (separate from `aiWorker` used for Qwen chat, intent classification, and Whisper STT), and added startup pre-warming (`warmup_chat`, `warmup_tts`) so speech never blocks chat or STT.
- **[renderer/audio-sfx.js](renderer/audio-sfx.js)**: Updated `SpeechManager` to pre-synthesize sentence `N+1` while playing sentence `N`, track Web Audio playback `ctx.currentTime` inside `requestAnimationFrame`, and emit per-word progress callbacks (with estimation / `onboundary` fallback for `say` and Web Speech).
- **[renderer/overlay.js](renderer/overlay.js)** & **[renderer/overlay.css](renderer/overlay.css)**: Highlighted spoken and active words live in the floating speech bubble synchronized with audio playback, keeping the bubble visible until speech completes.

## 2. Independent, Drift-Free Timer Engine
- **[shared/timer-engine.mjs](shared/timer-engine.mjs)**: Refactored `TimerEngine` to manage independent `studyTimer` and `breakTimer` state objects while keeping existing fields/methods backwards-compatible. Taking a break preserves the paused study timer state (`remainingSec`, `elapsedSec`), and new verified action methods (`execStartNewSession`, `execRestart`, `execStartBreak`, `execPause`, `execResume`, `execReset`, `execExtend`, `execSetCustomDuration`, `execCompleteSession`) return structured `{ ok, changed, reason, events, snapshot }` results.
- **[renderer/overlay.js](renderer/overlay.js)** & **[renderer/panel.js](renderer/panel.js)**: Replaced fixed 1s decrementing with wall-clock delta stepping (`lastTimerWallMs`) so paused periods and background timer jitter do not skew remaining time, and broadcast `timer.getSnapshot()` cleanly to the Control Panel (which also shows paused study remaining time during breaks).

## 3. Natural-Language Command Interpretation & Verified Execution
- **[shared/command-interpreter.mjs](shared/command-interpreter.mjs)**: Implemented semantic intent classification (`classifyIntent`) supporting natural paraphrases (`"Restart my timer"`, `"Start over"`, `"Give me another 50 minutes"`, `"I've finished this session"`, `"Let's take a break"`, `"Pause for a second"`, `"How much time do I have left?"`), spoken/written durations (`extractDurationMinutes`), conversational context resolution, LLM JSON validation (`validateLlmIntent`), and verified action execution (`executeStructuredIntent`) that inspects real backend state and never reports false success.
- **[shared/voice-commands.mjs](shared/voice-commands.mjs)**: Preserved `parseVoiceCommand` API as a thin adapter over `classifyIntent`.
- **[native/ai-worker.js](native/ai-worker.js)**, **[main.js](main.js)**, **[preload.js](preload.js)**, **[renderer/overlay.js](renderer/overlay.js)**: Added `ai:classifyIntent` IPC for ambiguous utterances and unified both voice and typed chat through `handleUserChat()` with `lastIntent` and recent-message context.

## Tests
- Extended [test/engines.test.mjs](test/engines.test.mjs) with unit tests covering speech sentence/word timing sync, independent study/break timer operations, natural-language intent classification, and verified failure/success responses.
