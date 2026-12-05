import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { getDefaultCharacter, mergeAvatarAppearance } from '../shared/avatar-catalog.mjs';
import {
  splitSentences,
  computeWordTimings,
  alignProviderWordTimings,
  detectSpeechBounds,
  buildFullCaptionTokens,
  classifyMouthShape,
  getActiveWordIndex,
} from '../shared/speech-sync.mjs';

const ROOT_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SHARED_URL = pathToFileURL(path.join(ROOT_DIR, 'shared')).href;

async function loadRendererModule(relPath) {
  const raw = fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
  const rewritten = raw.replace(/from\s+['"]\.\.\/shared\/([^'"]+)['"]/g, `from '${SHARED_URL}/$1'`);
  return import(`data:text/javascript,${encodeURIComponent(rewritten)}`);
}

function createMockContainer() {
  const mkEl = () => ({
    attrs: {},
    style: { setProperty() {} },
    classList: {
      toggle() {},
      add() {},
      remove() {},
    },
    _innerHTML: '',
    set innerHTML(v) {
      this._innerHTML = String(v);
    },
    get innerHTML() {
      return this._innerHTML;
    },
    setAttribute(k, v) {
      this.attrs[k] = String(v);
    },
    getAttribute(k) {
      return this.attrs[k];
    },
    appendChild() {},
  });

  const browLeft = mkEl();
  const browRight = mkEl();
  const mouthGroup = mkEl();
  const svg = mkEl();
  const eyelids = [mkEl(), mkEl()];
  const pupils = [mkEl(), mkEl()];
  const blushes = [mkEl(), mkEl()];
  const burstLayer = mkEl();

  return {
    _html: '',
    set innerHTML(v) {
      this._html = String(v);
    },
    get innerHTML() {
      return this._html;
    },
    querySelector(sel) {
      if (sel === '.buddy-svg') return svg;
      if (sel === '.brow-left') return browLeft;
      if (sel === '.brow-right') return browRight;
      if (sel === '.mouth-group') return mouthGroup;
      if (sel === '.burst-layer') return burstLayer;
      return mkEl();
    },
    querySelectorAll(sel) {
      if (sel === '.eyelid') return eyelids;
      if (sel === '.pupil-group') return pupils;
      if (sel === '.blush') return blushes;
      return [];
    },
    _parts: { browLeft, browRight, mouthGroup, svg },
  };
}

test('Dr. Nabeel uses portrait likeness traits, plaid shirt outfit, and animates all expressions/visemes', async () => {
  const { CharacterSVG } = await loadRendererModule('renderer/character-svg.js');
  const nabeel = getDefaultCharacter('dr_nabeel');
  assert.equal(nabeel.appearance.faceShape, 'long_oval');
  assert.equal(nabeel.appearance.skinTone, 'levant_olive');
  assert.equal(nabeel.appearance.eyeColor, 'dark_brown');
  assert.equal(nabeel.appearance.eyeShape, 'almond');
  assert.equal(nabeel.appearance.hairStyle, 'buzz');
  assert.equal(nabeel.appearance.hairColor, 'jet_black');
  assert.equal(nabeel.appearance.facialHair, 'trimmed_mustache');
  assert.equal(nabeel.appearance.clothing, 'plaid_shirt');
  assert.equal(nabeel.appearance.outfitColor, 'khaki_tan');
  assert.equal(nabeel.appearance.accessory, 'none');

  const merged = mergeAvatarAppearance('dr_nabeel', null);
  assert.deepEqual(merged, nabeel.appearance);

  const prevDoc = globalThis.document;
  globalThis.document = {
    createElementNS: () => ({
      setAttribute() {},
      style: { setProperty() {} },
    }),
  };

  try {
    const container = createMockContainer();
    const avatar = new CharacterSVG(container, nabeel.appearance);
    // Elongated oval portrait contour + nose bridge + almond eyes + short dark hairline + trimmed mustache + plaid button-up shirt
    assert.match(container.innerHTML, /M72 82 C72 48/);
    assert.match(container.innerHTML, /M-9\.5 0 Q0 -7\.2 9\.5 0/);
    assert.match(container.innerHTML, /plaidPat-/); // tan windowpane plaid pattern
    assert.match(container.innerHTML, /M72 87 L70 72 C70 36/); // short dark cropped hair & sideburns
    assert.match(container.innerHTML, /stroke-width="5\.2"/); // fuller dark eyebrows

    avatar.setMood('happy');
    assert.match(container._parts.browLeft.getAttribute('d'), /^M79 76/);

    avatar.setSpeaking(true);
    avatar.setMouthLevel(0.8, 'wide');
    assert.match(container._parts.mouthGroup.innerHTML, /rx="10"/);

    avatar.setMouthLevel(0.45, 'round');
    assert.match(container._parts.mouthGroup.innerHTML, /rx="5\.8"/);

    // Silence pause during live audio keeps mouth closed rather than grinning or cycling
    avatar.setMouthLevel(0, 'closed');
    assert.match(container._parts.mouthGroup.innerHTML, /M-8\.5 0/);

    avatar.setSpeaking(false);
    avatar.setMood('idle');
    assert.equal(avatar.speaking, false);
    assert.equal(avatar.mouthLevel, 0);
    avatar.destroy();
  } finally {
    globalThis.document = prevDoc;
  }
});

test('splitSentences, Unicode word timings, and detectSpeechBounds handle Arabic and English cleanly', () => {
  const arSentences = splitSentences('السلام عليكم يا غالي! كيف الدراسة اليوم؟ خلينا نركز سوا.');
  assert.equal(arSentences.length, 3);

  // Detect leading and trailing silence in 24kHz PCM buffer
  const sr = 24000;
  const pcm = new Float32Array(sr * 1.2); // 0..0.25s silence, 0.25..0.95s tone, 0.95..1.2s silence
  for (let i = Math.floor(sr * 0.25); i < Math.floor(sr * 0.95); i++) {
    pcm[i] = 0.25 * Math.sin((2 * Math.PI * 220 * i) / sr);
  }
  const bounds = detectSpeechBounds(pcm, sr, 0.015);
  assert.ok(bounds.startSec >= 0.22 && bounds.startSec <= 0.27, `Unexpected startSec ${bounds.startSec}`);
  assert.ok(bounds.endSec >= 0.94 && bounds.endSec <= 0.99, `Unexpected endSec ${bounds.endSec}`);

  // Arabic words get Unicode letter weighting and start cleanly after leading silence
  const timings = computeWordTimings('مرحبا يا الدكتور نبيل!', 1.2, {
    speechStartSec: bounds.startSec,
    speechEndSec: bounds.endSec,
  });
  assert.equal(timings.length, 4);
  assert.equal(getActiveWordIndex(timings, 0.05), -1); // before speech starts
  assert.equal(getActiveWordIndex(timings, bounds.startSec + 0.01), 0);
  // Longer Arabic word ("الدكتور") takes longer than short particle ("يا")
  const durYa = timings[1].endSec - timings[1].startSec;
  const durDr = timings[2].endSec - timings[2].startSec;
  assert.ok(durDr > durYa, `Expected longer Arabic word weight (${durDr} > ${durYa})`);
});

test('alignProviderWordTimings maps Edge WordBoundary timestamps and respects pitch playbackRate', () => {
  const rawBoundaries = [
    { text: 'السلام', offsetSec: 0.1, durationSec: 0.5 },
    { text: 'عليكم', offsetSec: 0.62, durationSec: 0.45 },
    { text: 'يا', offsetSec: 1.1, durationSec: 0.15 },
    { text: 'غالي', offsetSec: 1.28, durationSec: 0.45 },
  ];
  const sentence = 'السلام عليكم يا غالي!';
  const alignedNormal = alignProviderWordTimings(sentence, rawBoundaries, 2.0, 1.0);
  assert.equal(alignedNormal.length, 4);
  assert.equal(alignedNormal[0].source, 'provider');
  assert.equal(alignedNormal[0].startSec, 0.1);
  assert.equal(getActiveWordIndex(alignedNormal, 0.02), -1);
  assert.equal(getActiveWordIndex(alignedNormal, 0.15), 0);
  assert.equal(getActiveWordIndex(alignedNormal, 0.7), 1);
  assert.equal(getActiveWordIndex(alignedNormal, 1.35), 3);

  // Higher pitch/playbackRate=1.25 scales offsets inversely
  const alignedFast = alignProviderWordTimings(sentence, rawBoundaries, 1.6, 1.25);
  assert.ok(Math.abs(alignedFast[0].startSec - 0.08) < 1e-6);
  assert.ok(Math.abs(alignedFast[1].startSec - 0.62 / 1.25) < 1e-6);
});

test('buildFullCaptionTokens and classifyMouthShape preserve full captions and enforce silence gate', () => {
  const { words, sentenceOffsets } = buildFullCaptionTokens(['Hello friend.', 'Ready to focus?']);
  assert.deepEqual(words, ['Hello', 'friend.', 'Ready', 'to', 'focus?']);
  assert.deepEqual(sentenceOffsets, [0, 2]);

  assert.deepEqual(classifyMouthShape(0.01, 0.1, 'hello'), { open: 0, shape: 'closed' });
  assert.equal(classifyMouthShape(0.22, 0.08, 'go').shape, 'round');
  assert.equal(classifyMouthShape(0.2, 0.08, 'cat').shape, 'wide');
  assert.equal(classifyMouthShape(0.08, 0.35, 'say').shape, 'narrow');
});

test('SpeechManager routes Edge Arabic, falls back on failure, and stops cleanly on skip/switch', async () => {
  const { SpeechManager } = await loadRendererModule('renderer/audio-sfx.js');
  const origWindow = globalThis.window;
  const origRaf = globalThis.requestAnimationFrame;
  const origCancelRaf = globalThis.cancelAnimationFrame;

  let fakeNow = 0;
  let sources = [];
  let rafQueue = [];
  let rafId = 0;
  let kokoroCalls = 0;
  let macSynthCalls = [];
  let arabicShouldFail = false;

  globalThis.requestAnimationFrame = (cb) => {
    const id = ++rafId;
    rafQueue.push({ id, cb });
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => {
    rafQueue = rafQueue.filter((item) => item.id !== id);
  };

  class FakeAudioCtx {
    constructor() {
      this.state = 'running';
      this.outputLatency = 0;
      this.baseLatency = 0;
      this.destination = {};
    }
    get currentTime() {
      return fakeNow;
    }
    async resume() {
      this.state = 'running';
    }
    async suspend() {
      this.state = 'suspended';
    }
    createBuffer(_ch, len, sr) {
      const data = new Float32Array(len);
      return {
        duration: len / sr,
        sampleRate: sr,
        copyToChannel(arr) {
          data.set(arr);
        },
        getChannelData() {
          return data;
        },
      };
    }
    async decodeAudioData() {
      const data = new Float32Array(24000 * 2);
      for (let i = 2400; i < data.length; i++) data[i] = 0.2;
      return {
        duration: 2.0,
        sampleRate: 24000,
        getChannelData() {
          return data;
        },
      };
    }
    createGain() {
      return { gain: { value: 1 }, connect() {} };
    }
    createAnalyser() {
      return {
        fftSize: 256,
        frequencyBinCount: 128,
        connect() {},
        getByteTimeDomainData(arr) {
          arr.fill(160); // active signal amplitude
        },
      };
    }
    createBufferSource() {
      const src = {
        buffer: null,
        detune: { value: 0 },
        stopped: false,
        onended: null,
        connect() {},
        start() {},
        stop() {
          this.stopped = true;
        },
        disconnect() {},
      };
      sources.push(src);
      return src;
    }
  }

  globalThis.window = {
    AudioContext: FakeAudioCtx,
    studyBuddy: {
      ttsSynthesize: async () => {
        kokoroCalls += 1;
        return { ok: true, audio: new Float32Array(24000), sampleRate: 24000 };
      },
      ttsSynthesizeArabic: async () => {
        if (arabicShouldFail) return { ok: false, reason: 'upstream_closed' };
        return {
          ok: true,
          audioBase64: Buffer.from('fake-mp3').toString('base64'),
          wordBoundaries: [
            { text: 'أهلا', offsetSec: 0.15, durationSec: 0.45 },
            { text: 'بكم', offsetSec: 0.65, durationSec: 0.5 },
          ],
        };
      },
      ttsSynthesizeMac: async (payload) => {
        macSynthCalls.push(payload);
        return { ok: true, audioBase64: Buffer.from('fake-wav').toString('base64') };
      },
      ttsStop() {},
    },
  };

  try {
    const syncEvents = [];
    const mouthEvents = [];
    let speakEnds = 0;
    let doneCount = 0;

    const sm = new SpeechManager({
      onSpeakEnd: () => {
        speakEnds += 1;
      },
      onMouthLevel: (lvl, shape) => {
        mouthEvents.push({ lvl, shape });
      },
    });

    // 1. Arabic Neural path should bypass Kokoro and emit leading -1 then word 0 then word 1
    const speakPromise = sm.speak(
      'أهلا بكم',
      { personality: 'dr_nabeel', arabicDialect: 'jordanian' },
      {
        force: true,
        onWordSync: (ev) => syncEvents.push(ev),
        onDone: () => {
          doneCount += 1;
        },
      }
    );

    // Wait microtasks for decode & source start
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(kokoroCalls, 0);
    assert.equal(sources.length, 1);
    assert.ok(syncEvents.some((e) => e.wordIndex === -1 && e.timingSource === 'provider'));

    // Advance authoritative AudioContext clock past scheduledStart (0.015) + offset (0.15)
    fakeNow = 0.25;
    while (rafQueue.length) {
      const item = rafQueue.shift();
      item.cb();
      break;
    }
    assert.ok(syncEvents.some((e) => e.wordIndex === 0));

    // Skip/stop mid-playback: must stop activeSource, reset mouth to closed, and prevent onDone
    sm.stop();
    assert.equal(sources[0].stopped, true);
    assert.equal(sm.isSpeaking, false);
    assert.deepEqual(mouthEvents[mouthEvents.length - 1], { lvl: 0, shape: 'closed' });
    await speakPromise;
    assert.equal(doneCount, 0);
    assert.ok(speakEnds >= 1);

    // 2. Multi-sentence Kokoro English keeps complete caption tokens across sentence transitions
    kokoroCalls = 0;
    sources = [];
    syncEvents.length = 0;
    doneCount = 0;
    fakeNow = 0;
    const multiPromise = sm.speak(
      'First sentence done. Second sentence starts now!',
      { selectedCharacterId: 'casual' },
      {
        force: true,
        onWordSync: (ev) => syncEvents.push(ev),
        onDone: () => {
          doneCount += 1;
        },
      }
    );
    await new Promise((r) => setTimeout(r, 15));
    assert.ok(kokoroCalls >= 1);
    assert.equal(sources.length, 1);
    fakeNow = 0.05;
    if (rafQueue.length) rafQueue.shift().cb();
    const firstEv = syncEvents.find((e) => !e.done);
    assert.deepEqual(firstEv.words, ['First', 'sentence', 'done.', 'Second', 'sentence', 'starts', 'now!']);
    sources[0].onended();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(sources.length, 2); // second sentence started playing smoothly
    sources[1].onended();
    await multiPromise;
    assert.equal(doneCount, 1);
    assert.equal(sm.isSpeaking, false);

    // 3. Rapidly switching characters cancels previous intro and plays all sentences of new intro cleanly
    sources = [];
    const intro1 = sm.introduceCharacter('dr_nabeel', { arabicDialect: 'jordanian' });
    await new Promise((r) => setTimeout(r, 10));
    const intro2 = sm.introduceCharacter('wizard', {});
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(sources[0].stopped, true);
    assert.ok(sources.length >= 2);
    for (let k = 1; k < sources.length; k++) {
      sources[k]?.onended?.();
      await new Promise((r) => setTimeout(r, 15));
    }
    await Promise.all([intro1, intro2]);

    // 4. Pause and resume SpeechManager
    sm.pause();
    assert.equal(sm.isPaused, true);
    sm.resume();
    assert.equal(sm.isPaused, false);

    // 5. Fallback from failed Edge Neural Arabic to offline macOS Majed WAV synthesis
    arabicShouldFail = true;
    sources = [];
    macSynthCalls = [];
    const fallbackPromise = sm.speak('مرحبا يا بطل', { arabicDialect: 'egyptian' }, { force: true });
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(macSynthCalls.length, 1);
    assert.equal(macSynthCalls[0].voice, 'Majed');
    sources[0].onended();
    await fallbackPromise;
  } finally {
    globalThis.window = origWindow;
    globalThis.requestAnimationFrame = origRaf;
    globalThis.cancelAnimationFrame = origCancelRaf;
  }
});
