/**
 * Browser-native mono microphone recorder with adaptive noise floor calibration.
 * Measures ambient room/keyboard noise during the first 300ms so fans/clacks
 * don't trigger false speech, and resamples to 16 kHz Float32Array for Whisper.
 */
export class MicRecorder {
  constructor({ onStateChange } = {}) {
    this.onStateChange = onStateChange || (() => {});
    this.recording = false;
    this.stream = null;
    this.ctx = null;
    this.source = null;
    this.processor = null;
    this.chunks = [];
    this.sampleRate = 48000;
    this.heardSpeech = false;
    this.lastSpeechAt = 0;
    this.startedAt = 0;
    this.noiseSamples = [];
    this.noiseFloor = 0.008;
    this.silenceCheckTimer = null;
    this.resolveStop = null;
  }

  async start() {
    if (this.recording) return null;

    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    this.sampleRate = this.ctx.sampleRate || 48000;
    this.source = this.ctx.createMediaStreamSource(this.stream);
    this.processor = this.ctx.createScriptProcessor(4096, 1, 1);

    this.chunks = [];
    this.heardSpeech = false;
    this.noiseSamples = [];
    this.noiseFloor = 0.008;
    this.startedAt = Date.now();
    this.lastSpeechAt = this.startedAt;
    this.recording = true;

    this.processor.onaudioprocess = (ev) => {
      if (!this.recording) return;
      const input = ev.inputBuffer.getChannelData(0);
      this.chunks.push(new Float32Array(input));

      let sum = 0;
      for (let i = 0; i < input.length; i++) {
        sum += input[i] * input[i];
      }
      const rms = Math.sqrt(sum / input.length);
      const elapsed = Date.now() - this.startedAt;

      // Adaptive room noise calibration during first 300ms
      if (elapsed < 300) {
        this.noiseSamples.push(rms);
        const avg = this.noiseSamples.reduce((a, b) => a + b, 0) / this.noiseSamples.length;
        this.noiseFloor = Math.min(0.03, avg);
      }

      const speechThreshold = Math.max(0.012, this.noiseFloor * 2.6);
      if (rms > speechThreshold) {
        this.heardSpeech = true;
        this.lastSpeechAt = Date.now();
      }
    };

    this.source.connect(this.processor);
    this.processor.connect(this.ctx.destination);
    this.onStateChange('listening');

    return new Promise((resolve) => {
      this.resolveStop = resolve;
      this.silenceCheckTimer = setInterval(() => {
        if (!this.recording) return;
        const now = Date.now();
        if (this.heardSpeech && now - this.lastSpeechAt >= 900) {
          this.stop();
        } else if (!this.heardSpeech && now - this.startedAt >= 8000) {
          this.stop();
        } else if (now - this.startedAt >= 20000) {
          this.stop();
        }
      }, 150);
    });
  }

  stop() {
    if (!this.recording) return;
    this.recording = false;

    if (this.silenceCheckTimer) {
      clearInterval(this.silenceCheckTimer);
      this.silenceCheckTimer = null;
    }

    try {
      this.processor?.disconnect();
      this.source?.disconnect();
    } catch (_) {}

    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }

    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }

    const resampled = this.heardSpeech ? resampleTo16k(this.chunks, this.sampleRate) : new Float32Array(0);
    this.chunks = [];

    if (this.resolveStop) {
      const cb = this.resolveStop;
      this.resolveStop = null;
      cb(resampled);
    }
  }
}

function resampleTo16k(chunks, fromRate) {
  let totalLen = 0;
  for (const c of chunks) totalLen += c.length;
  if (totalLen === 0) return new Float32Array(0);

  const merged = new Float32Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }

  const targetRate = 16000;
  if (fromRate === targetRate) return merged;

  const ratio = fromRate / targetRate;
  const outLen = Math.max(1, Math.floor(totalLen / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = merged[idx] || 0;
    const s1 = merged[Math.min(idx + 1, totalLen - 1)] || 0;
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}
