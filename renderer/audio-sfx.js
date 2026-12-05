import { getPersonality } from '../shared/personality.mjs';
import { isQuietHours } from '../shared/attention-engine.mjs';
import {
  splitSentences,
  computeWordTimings,
  alignProviderWordTimings,
  detectSpeechBounds,
  buildFullCaptionTokens,
  classifyMouthShape,
  getActiveWordIndex,
} from '../shared/speech-sync.mjs';
import { getDefaultCharacter, getCharacterIntroduction } from '../shared/avatar-catalog.mjs';
import { resolveVoiceForSettings, getVoiceById, clampVoicePitch, clampVoiceSpeed } from '../shared/voice-catalog.mjs';
import { containsArabicScript, getArabicDialect } from '../shared/arabic-dialect.mjs';

/**
 * Web Audio SFX synthesizer + Neural (Kokoro-82M) / macOS Speech manager
 * with real-time audio-amplitude lip-sync.
 */
export class AudioSfx {
  constructor() {
    this.ctx = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(freq, durationSec, type = 'sine', gainVal = 0.18, delaySec = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, gainVal), now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  play(effect, settings) {
    if (settings.muted || !settings.sfxEnabled) return;
    if (isQuietHours(new Date(), settings)) return;

    const vol = Math.max(0.05, Math.min(1, Number(settings.volume ?? 0.85)));
    const g = 0.22 * vol;

    switch (effect) {
      case 'chime':
        this.playTone(523.25, 0.18, 'sine', g, 0);
        this.playTone(659.25, 0.25, 'sine', g, 0.1);
        break;
      case 'nudge':
        this.playTone(440, 0.14, 'triangle', g * 0.75, 0);
        this.playTone(523.25, 0.16, 'triangle', g * 0.75, 0.11);
        break;
      case 'reminder':
        this.playTone(587.33, 0.15, 'triangle', g, 0);
        this.playTone(587.33, 0.2, 'triangle', g, 0.17);
        break;
      case 'shout':
        this.playTone(680, 0.12, 'sawtooth', g * 0.7, 0);
        this.playTone(880, 0.18, 'sawtooth', g * 0.85, 0.12);
        this.playTone(987, 0.22, 'square', g * 0.6, 0.28);
        break;
      case 'dramatic':
        this.playTone(220, 0.18, 'sawtooth', g * 0.8, 0);
        this.playTone(440, 0.18, 'sawtooth', g * 0.85, 0.14);
        this.playTone(880, 0.3, 'square', g * 0.9, 0.28);
        this.playTone(660, 0.28, 'sawtooth', g * 0.8, 0.52);
        break;
      case 'celebrate':
        this.playTone(523.25, 0.14, 'triangle', g, 0);
        this.playTone(659.25, 0.14, 'triangle', g, 0.1);
        this.playTone(783.99, 0.16, 'triangle', g, 0.2);
        this.playTone(1046.5, 0.35, 'sine', g * 1.1, 0.31);
        break;
      case 'break':
        this.playTone(659.25, 0.18, 'sine', g * 0.8, 0);
        this.playTone(523.25, 0.28, 'sine', g * 0.8, 0.16);
        break;
      default:
        this.playTone(500, 0.1, 'sine', g * 0.6, 0);
    }
  }
}

export class SpeechManager {
  constructor({ onSpeakStart, onSpeakEnd, onMouthLevel, onWordSync } = {}) {
    const win = typeof window !== 'undefined' ? window : globalThis;
    this.onSpeakStart = onSpeakStart || (() => {});
    this.onSpeakEnd = onSpeakEnd || (() => {});
    this.onMouthLevel = onMouthLevel || (() => {});
    this.onWordSync = onWordSync || (() => {});
    this.synth = win.speechSynthesis || null;
    this.audioCtx = null;
    this.activeSource = null;
    this.activeResolve = null;
    this.fallbackTimer = null;
    this.pendingSayFinish = null;
    this.lipRaf = null;
    this.speakSeq = 0;
    this.isSpeaking = false;
    this.isPaused = false;

    if (win.studyBuddy?.onTtsSpeaking) {
      win.studyBuddy.onTtsSpeaking((isSpeaking) => {
        if (isSpeaking) {
          this.isSpeaking = true;
          this.onSpeakStart();
        } else if (!this.activeSource) {
          this.clearFallbackTimer();
          this.isSpeaking = false;
          this.onMouthLevel(0, 'closed');
          this.onSpeakEnd();
          const finish = this.pendingSayFinish;
          this.pendingSayFinish = null;
          finish?.();
        }
      });
    }
  }

  async ensureAudioCtx() {
    const win = typeof window !== 'undefined' ? window : globalThis;
    if (!this.audioCtx) {
      const AudioCtx = win.AudioContext || win.webkitAudioContext;
      if (AudioCtx) this.audioCtx = new AudioCtx();
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      try {
        await this.audioCtx.resume();
      } catch (_) {}
    }
    return this.audioCtx;
  }

  getVoices() {
    if (!this.synth) return [];
    return this.synth.getVoices() || [];
  }

  clearFallbackTimer() {
    if (this.fallbackTimer) {
      clearInterval(this.fallbackTimer);
      this.fallbackTimer = null;
    }
  }

  pause() {
    this.isPaused = true;
    if (this.audioCtx && this.audioCtx.state === 'running') {
      this.audioCtx.suspend().catch(() => {});
    }
    if (this.synth?.speaking && !this.synth.paused) {
      try {
        this.synth.pause();
      } catch (_) {}
    }
    this.onMouthLevel(0, 'closed');
  }

  resume() {
    this.isPaused = false;
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    if (this.synth?.paused) {
      try {
        this.synth.resume();
      } catch (_) {}
    }
  }

  stop() {
    this.speakSeq += 1;
    this.isPaused = false;
    this.clearFallbackTimer();
    this.pendingSayFinish = null;
    if (this.lipRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.lipRaf);
      this.lipRaf = null;
    }
    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
        this.activeSource.disconnect?.();
      } catch (_) {}
      this.activeSource = null;
    }
    if (this.activeResolve) {
      const resolve = this.activeResolve;
      this.activeResolve = null;
      resolve(false);
    }
    const win = typeof window !== 'undefined' ? window : globalThis;
    win.studyBuddy?.ttsStop?.();
    if (this.synth) {
      this.synth.cancel();
    }
    this.isSpeaking = false;
    this.onMouthLevel(0, 'closed');
    this.onSpeakEnd();
  }

  async playAudioBuffer(buf, volume, seq, syncOpts = {}) {
    const ctx = await this.ensureAudioCtx();
    if (!ctx || !buf || seq !== this.speakSeq) return false;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    const detuneCents = Math.round((clampVoicePitch(syncOpts.pitch ?? 1.0) - 1.0) * 600);
    if (src.detune && detuneCents !== 0) {
      src.detune.value = detuneCents;
    }
    const playbackRateRatio = Math.pow(2, detuneCents / 1200);
    const effectiveDur = buf.duration / Math.max(0.5, playbackRateRatio);

    const gainNode = ctx.createGain();
    gainNode.gain.value = Math.max(0.05, Math.min(1.25, volume));

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    const dataArray = new Uint8Array(analyser.frequencyBinCount);

    src.connect(gainNode);
    gainNode.connect(analyser);
    analyser.connect(ctx.destination);

    let timings = [];
    if (syncOpts.sentence) {
      if (Array.isArray(syncOpts.wordBoundaries) && syncOpts.wordBoundaries.length > 0) {
        timings = alignProviderWordTimings(syncOpts.sentence, syncOpts.wordBoundaries, effectiveDur, playbackRateRatio);
      } else {
        let speechBounds = { startSec: 0, endSec: effectiveDur };
        try {
          const channel = buf.getChannelData(0);
          speechBounds = detectSpeechBounds(channel, buf.sampleRate);
        } catch (_) {}
        timings = computeWordTimings(syncOpts.sentence, effectiveDur, {
          speechStartSec: speechBounds.startSec / Math.max(0.5, playbackRateRatio),
          speechEndSec: speechBounds.endSec / Math.max(0.5, playbackRateRatio),
        });
      }
    }

    const sentenceWords = timings.map((t) => t.word);
    const fullWords = Array.isArray(syncOpts.fullWords) && syncOpts.fullWords.length ? syncOpts.fullWords : sentenceWords;
    const sentenceOffset = Number(syncOpts.sentenceOffset || 0);
    const outputLatency = Math.min(0.12, Math.max(0, Number(ctx.outputLatency || ctx.baseLatency || 0)));
    const scheduledStart = ctx.currentTime + 0.015;
    let lastLocalIdx = -2;

    return new Promise((resolve) => {
      this.activeSource = src;
      this.activeResolve = resolve;
      this.isSpeaking = true;
      this.onSpeakStart();

      const pumpSync = () => {
        if (!this.activeSource || seq !== this.speakSeq) return;
        const elapsed = ctx.currentTime - scheduledStart - outputLatency;

        let activeWord = '';
        if (timings.length > 0 && syncOpts.onWordSync) {
          const localIdx = elapsed < 0 ? -1 : getActiveWordIndex(timings, elapsed);
          if (localIdx >= 0 && sentenceWords[localIdx]) activeWord = sentenceWords[localIdx];
          if (localIdx !== lastLocalIdx) {
            lastLocalIdx = localIdx;
            const globalIdx = localIdx >= 0 ? sentenceOffset + localIdx : sentenceOffset > 0 ? sentenceOffset - 1 : -1;
            syncOpts.onWordSync({
              sentenceIndex: syncOpts.sentenceIndex || 0,
              totalSentences: syncOpts.totalSentences || 1,
              words: fullWords,
              wordIndex: globalIdx,
              timingSource: timings[0]?.source || 'estimated',
              done: false,
            });
          }
        }

        if (elapsed < 0 || this.isPaused) {
          this.onMouthLevel(0, 'closed');
        } else {
          analyser.getByteTimeDomainData(dataArray);
          let sum = 0;
          let zeroCrossings = 0;
          let prev = (dataArray[0] - 128) / 128;
          for (let i = 0; i < dataArray.length; i++) {
            const v = (dataArray[i] - 128) / 128;
            sum += v * v;
            if ((v >= 0 && prev < 0) || (v < 0 && prev >= 0)) zeroCrossings += 1;
            prev = v;
          }
          const rms = Math.sqrt(sum / dataArray.length);
          const zcr = zeroCrossings / Math.max(1, dataArray.length);
          const mouth = classifyMouthShape(rms, zcr, activeWord);
          this.onMouthLevel(mouth.open, mouth.shape);
        }

        this.lipRaf = requestAnimationFrame(pumpSync);
      };

      src.onended = () => {
        if (this.activeSource === src) {
          this.activeSource = null;
          if (this.lipRaf) cancelAnimationFrame(this.lipRaf);
          this.lipRaf = null;
          this.onMouthLevel(0, 'closed');
        }
        if (this.activeResolve === resolve) {
          this.activeResolve = null;
          resolve(seq === this.speakSeq);
        }
      };

      src.start(scheduledStart);
      pumpSync();
    });
  }

  async playPcmBuffer(samples, sampleRate, volume, seq, syncOpts = {}) {
    const ctx = await this.ensureAudioCtx();
    if (!ctx || seq !== this.speakSeq) return false;
    const floatData = samples instanceof Float32Array ? samples : new Float32Array(samples);
    if (!floatData.length) return false;
    const buf = ctx.createBuffer(1, floatData.length, sampleRate || 24000);
    buf.copyToChannel(floatData, 0);
    return this.playAudioBuffer(buf, volume, seq, syncOpts);
  }

  async playEncodedAudioBuffer(base64Audio, volume, seq, syncOpts = {}) {
    const ctx = await this.ensureAudioCtx();
    if (!ctx || !base64Audio || seq !== this.speakSeq) return false;
    try {
      const bin = atob(base64Audio);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const decoded = await ctx.decodeAudioData(bytes.buffer.slice(0));
      if (seq !== this.speakSeq) return false;
      return this.playAudioBuffer(decoded, volume, seq, syncOpts);
    } catch (err) {
      console.warn('Encoded audio decode failed:', err);
      return false;
    }
  }

  async runPipelinedSentences(sentences, startIndex, synthesizeFn, { volume, pitch, seq, fullWords, sentenceOffsets, onWordSync }) {
    if (startIndex >= sentences.length) return true;
    let currentReq = synthesizeFn(sentences[startIndex]);
    for (let i = startIndex; i < sentences.length; i++) {
      const res = await currentReq;
      if (seq !== this.speakSeq) return false;
      if (!res?.ok) {
        return { failedIndex: i };
      }
      const nextReq = i + 1 < sentences.length ? synthesizeFn(sentences[i + 1]) : null;
      const syncOpts = {
        sentence: sentences[i],
        sentenceIndex: i,
        totalSentences: sentences.length,
        fullWords,
        sentenceOffset: sentenceOffsets[i] || 0,
        pitch,
        wordBoundaries: res.wordBoundaries || null,
        onWordSync,
      };
      let played = false;
      if (res.audio) {
        played = await this.playPcmBuffer(res.audio, res.sampleRate, volume, seq, syncOpts);
      } else if (res.audioBase64) {
        played = await this.playEncodedAudioBuffer(res.audioBase64, volume, seq, syncOpts);
      }
      if (!played || seq !== this.speakSeq) return false;
      currentReq = nextReq;
    }
    return { failedIndex: -1 };
  }

  finishSpeech(text, mySeq, emitWordSync, onDone) {
    if (mySeq !== this.speakSeq) return;
    this.isSpeaking = false;
    this.onMouthLevel(0, 'closed');
    this.onSpeakEnd();
    emitWordSync?.({ done: true, fullText: text });
    onDone?.();
  }

  startEstimatedWordSync(text, durationSec, seq, onWordSync) {
    const timings = computeWordTimings(text, durationSec);
    if (!timings.length || !onWordSync) return;
    const words = timings.map((t) => t.word);
    const startedMs = performance.now();
    let lastIdx = -1;
    this.clearFallbackTimer();
    const tick = () => {
      if (seq !== this.speakSeq) {
        this.clearFallbackTimer();
        return;
      }
      const elapsedSec = (performance.now() - startedMs) / 1000;
      const idx = getActiveWordIndex(timings, elapsedSec);
      if (idx !== lastIdx) {
        lastIdx = idx;
        onWordSync({ sentenceIndex: 0, totalSentences: 1, words, wordIndex: idx, done: false });
      }
    };
    tick();
    this.fallbackTimer = setInterval(tick, 70);
  }

  async speak(text, settings, { level = 0, force = false, onWordSync = null, onDone = null } = {}) {
    if (!text) {
      onDone?.();
      return;
    }
    if (!force && (settings.muted || isQuietHours(new Date(), settings))) {
      onDone?.();
      return;
    }

    this.stop();
    const mySeq = this.speakSeq;
    this.isSpeaking = true;

    const p = getPersonality(settings.personality);
    const charDefaultVoice = getDefaultCharacter(settings.selectedCharacterId).defaultVoiceId;
    const resolvedVoice = resolveVoiceForSettings(settings, charDefaultVoice);

    const baseRate = clampVoiceSpeed(Number(settings.speechRate || resolvedVoice?.defaultSpeed || 1.05)) * (p.voiceRateMod || 1.0);
    const intensityBoost = Number(settings.intensity || 3) >= 4 ? 0.05 : 0;
    const isShout = level >= 3;
    const rate = Math.max(0.7, Math.min(1.6, baseRate + (isShout ? 0.08 : 0) + intensityBoost));
    const voicePitch = clampVoicePitch(settings.voicePitch ?? resolvedVoice?.defaultPitch ?? 1.0);
    const baseVol = Math.max(0.05, Math.min(1, Number(settings.volume ?? 0.85)));
    const targetVol = isShout ? Math.min(1.2, baseVol * 1.15) : baseVol * 0.95;

    const emitWordSync = onWordSync || this.onWordSync;
    const sentences = splitSentences(text);
    const { words: fullWords, sentenceOffsets } = buildFullCaptionTokens(sentences);

    const kokoroVoice = resolvedVoice?.kokoroVoice || p.kokoroVoice || 'af_heart';
    const isArabic = containsArabicScript(text);
    const win = typeof window !== 'undefined' ? window : globalThis;
    const macArabicVoice = getArabicDialect(settings.arabicDialect).macFallback || 'Majed';
    const macVoice = isArabic ? macArabicVoice : settings.voiceName || resolvedVoice?.macFallback || p.defaultVoice || '';
    const macWpm = Math.round((isArabic ? 175 : 185) * rate);

    let resumeFromIdx = 0;

    // 0. Dedicated Arabic TTS path (Edge Neural with genuine WordBoundary timestamps)
    if (isArabic) {
      const dialect = getArabicDialect(settings.arabicDialect);
      if (settings.arabicVoiceEngine !== 'majed' && win.studyBuddy?.ttsSynthesizeArabic && sentences.length > 0) {
        const arOutcome = await this.runPipelinedSentences(
          sentences,
          resumeFromIdx,
          (s) => win.studyBuddy.ttsSynthesizeArabic({ text: s, edgeVoice: dialect.edgeVoice, speed: rate }),
          { volume: targetVol, pitch: voicePitch, seq: mySeq, fullWords, sentenceOffsets, onWordSync: emitWordSync }
        );
        if (arOutcome === false || mySeq !== this.speakSeq) return;
        if (arOutcome.failedIndex === -1) {
          this.finishSpeech(text, mySeq, emitWordSync, onDone);
          return;
        }
        resumeFromIdx = arOutcome.failedIndex;
      }
    }

    // 1. Pipelined Kokoro-82M neural TTS (English)
    const useKokoro = !isArabic && settings.ttsEngine !== 'say' && !settings.voiceName && win.studyBuddy?.ttsSynthesize && sentences.length > 0;
    if (useKokoro) {
      const kOutcome = await this.runPipelinedSentences(
        sentences,
        resumeFromIdx,
        (s) => win.studyBuddy.ttsSynthesize({ text: s, kokoroVoice, speed: rate }),
        { volume: targetVol, pitch: voicePitch, seq: mySeq, fullWords, sentenceOffsets, onWordSync: emitWordSync }
      );
      if (kOutcome === false || mySeq !== this.speakSeq) return;
      if (kOutcome.failedIndex === -1) {
        this.finishSpeech(text, mySeq, emitWordSync, onDone);
        return;
      }
      resumeFromIdx = kOutcome.failedIndex;
    }

    // 2. Unified macOS `say` WAV synthesis through AudioContext (exact start/amplitude/duration sync)
    if (win.studyBuddy?.ttsSynthesizeMac && sentences.length > 0) {
      const sayOutcome = await this.runPipelinedSentences(
        sentences,
        resumeFromIdx,
        (s) => win.studyBuddy.ttsSynthesizeMac({ text: s, voice: macVoice, rateWpm: macWpm }),
        { volume: targetVol, pitch: 1.0, seq: mySeq, fullWords, sentenceOffsets, onWordSync: emitWordSync }
      );
      if (sayOutcome === false || mySeq !== this.speakSeq) return;
      if (sayOutcome.failedIndex === -1) {
        this.finishSpeech(text, mySeq, emitWordSync, onDone);
        return;
      }
      resumeFromIdx = sayOutcome.failedIndex;
    }

    // 3. Direct spawned macOS `say` last resort if WAV IPC is unavailable
    const remainingText = sentences.slice(resumeFromIdx).join(' ') || text;
    const estDurSec = Math.max(0.6, (remainingText.split(/\s+/).filter(Boolean).length / Math.max(90, macWpm)) * 60);
    if (win.studyBuddy?.ttsSpeak) {
      this.startEstimatedWordSync(remainingText, estDurSec, mySeq, emitWordSync);
      this.pendingSayFinish = () => {
        if (mySeq !== this.speakSeq) return;
        this.clearFallbackTimer();
        this.finishSpeech(text, mySeq, emitWordSync, onDone);
      };
      const res = await win.studyBuddy.ttsSpeak({
        text: remainingText,
        voice: macVoice,
        rateWpm: macWpm,
        volume: baseVol,
        shout: isShout,
      });
      if (res?.ok) return;
      this.clearFallbackTimer();
      this.pendingSayFinish = null;
    }

    // 3. Final fallback to Web Speech API
    if (!this.synth || mySeq !== this.speakSeq) {
      this.isSpeaking = false;
      onDone?.();
      return;
    }
    const words = String(text).trim().split(/\s+/).filter(Boolean);
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = this.getVoices();
    if (voice) {
      const match = voices.find((v) => v.name === voice);
      if (match) utterance.voice = match;
    }
    utterance.rate = rate;
    utterance.pitch = Math.max(0.6, Math.min(1.6, (p.voicePitch || 1.0) + (isShout ? 0.12 : 0)));
    utterance.volume = Math.min(1, targetVol);
    utterance.onstart = () => {
      if (mySeq !== this.speakSeq) return;
      this.isSpeaking = true;
      this.onSpeakStart();
      this.startEstimatedWordSync(text, estDurSec, mySeq, emitWordSync);
    };
    utterance.onboundary = (ev) => {
      if (mySeq !== this.speakSeq || ev.name !== 'word') return;
      this.clearFallbackTimer();
      const prefixWords = text.slice(0, ev.charIndex + 1).trim().split(/\s+/).filter(Boolean);
      const wordIndex = Math.max(0, Math.min(words.length - 1, prefixWords.length - 1));
      emitWordSync?.({ sentenceIndex: 0, totalSentences: 1, words, wordIndex, done: false });
    };
    const finishUtterance = () => {
      if (mySeq !== this.speakSeq) return;
      this.clearFallbackTimer();
      this.isSpeaking = false;
      this.onSpeakEnd();
      emitWordSync?.({ done: true, fullText: text });
      onDone?.();
    };
    utterance.onend = finishUtterance;
    utterance.onerror = finishUtterance;
    this.synth.speak(utterance);
  }

  async previewVoice(voiceId, { speed, pitch, settings = {}, onWordSync = null, onDone = null } = {}) {
    const v = getVoiceById(voiceId);
    const sample = v?.sampleLine || 'Hey there! Testing this voice profile right now.';
    const tempSettings = {
      ...settings,
      selectedVoiceId: voiceId,
      characterVoices: { ...(settings.characterVoices || {}), [settings.selectedCharacterId || 'casual']: voiceId },
      voiceName: '',
      speechRate: clampVoiceSpeed(speed ?? settings.speechRate ?? v?.defaultSpeed ?? 1.04),
      voicePitch: clampVoicePitch(pitch ?? settings.voicePitch ?? v?.defaultPitch ?? 1.0),
      muted: false,
    };
    return this.speak(sample, tempSettings, { force: true, onWordSync, onDone });
  }

  async introduceCharacter(characterId, settings = {}, { onWordSync = null, onDone = null } = {}) {
    const line = getCharacterIntroduction(characterId, {
      languageMode: settings.languageMode || 'auto',
      arabicDialect: settings.arabicDialect || 'jordanian',
    });
    const tempSettings = {
      ...settings,
      selectedCharacterId: characterId,
      voiceName: '',
      muted: false,
    };
    return this.speak(line, tempSettings, { force: true, onWordSync, onDone });
  }
}
