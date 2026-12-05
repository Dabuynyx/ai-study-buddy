const ABBREVIATIONS = /(?:^|\s)(?:mr|mrs|ms|dr|prof|sr|jr|vs|etc|e\.g|i\.e)\./i;

/**
 * Splits text into natural speakable sentence chunks (English & Arabic punctuation)
 * while keeping decimals and common abbreviations intact and merging tiny fragments (< 12 chars).
 */
export function splitSentences(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];

  const rawChunks = [];
  let start = 0;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === '\n') {
      const part = clean.slice(start, i).trim();
      if (part) rawChunks.push(part);
      start = i + 1;
      continue;
    }

    if (ch === '.' || ch === '!' || ch === '?' || ch === '؟' || ch === '؛') {
      const next = clean[i + 1] || '';
      const prev = clean[i - 1] || '';
      if (ch === '.' && /\d/.test(prev) && /\d/.test(next)) continue;
      if (ch === '.' && next === '.') continue;
      const sliceSoFar = clean.slice(start, i + 1);
      if (ch === '.' && ABBREVIATIONS.test(sliceSoFar) && next === ' ') continue;

      if (!next || /\s/.test(next)) {
        const part = clean.slice(start, i + 1).trim();
        if (part) rawChunks.push(part);
        start = i + 1;
      }
    }
  }

  const tail = clean.slice(start).trim();
  if (tail) rawChunks.push(tail);

  if (rawChunks.length <= 1) return rawChunks;

  const merged = [];
  for (const chunk of rawChunks) {
    if (merged.length > 0 && chunk.length < 12) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${chunk}`;
    } else if (merged.length > 0 && merged[merged.length - 1].length < 12) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${chunk}`;
    } else {
      merged.push(chunk);
    }
  }
  return merged;
}

function normalizeToken(tok) {
  return String(tok || '')
    .replace(/[\u064B-\u065F\u0670]/g, '') // strip Arabic harakat for matching
    .replace(/[^\p{L}\p{N}]/gu, '')
    .toLowerCase();
}

/**
 * Computes per-word [startSec, endSec] timings weighted by Unicode letter length
 * and punctuation pauses, optionally bounded to the detected [speechStartSec, speechEndSec] window.
 */
export function computeWordTimings(sentence, durationSec, options = {}) {
  const words = String(sentence || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const totalDur = Math.max(0.05, Number(durationSec) || words.length * 0.28);
  const startAnchor = Math.max(0, Math.min(totalDur * 0.65, Number(options.speechStartSec) || 0));
  const endAnchor =
    options.speechEndSec != null
      ? Math.max(startAnchor + 0.04, Math.min(totalDur, Number(options.speechEndSec)))
      : totalDur;
  const activeSpan = endAnchor - startAnchor;

  const weights = words.map((w) => {
    const cleanLen = w.replace(/[^\p{L}\p{N}]/gu, '').length;
    let weight = Math.max(1, cleanLen) + 1.4;
    if (/[,;:،؛]$/.test(w)) weight += 1.6;
    else if (/[.!?؟]$/.test(w)) weight += 2.4;
    return weight;
  });

  const weightSum = weights.reduce((acc, v) => acc + v, 0);
  let cursor = startAnchor;

  return words.map((word, idx) => {
    const dur = (weights[idx] / weightSum) * activeSpan;
    const startSec = cursor;
    const endSec = idx === words.length - 1 ? endAnchor : cursor + dur;
    cursor = endSec;
    return { word, startSec, endSec, source: 'estimated' };
  });
}

/**
 * Aligns genuine provider word-boundary metadata ({ text, offsetSec, durationSec })
 * scaled by playbackRate onto displayed tokens of `sentence`.
 */
export function alignProviderWordTimings(sentence, rawBoundaries, durationSec, playbackRate = 1.0) {
  const words = String(sentence || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  if (!Array.isArray(rawBoundaries) || rawBoundaries.length === 0) {
    return computeWordTimings(sentence, durationSec);
  }

  const rate = Math.max(0.5, Number(playbackRate) || 1.0);
  const totalDur = Math.max(
    0.05,
    Number(durationSec) ||
      ((rawBoundaries[rawBoundaries.length - 1]?.offsetSec || 0) +
        (rawBoundaries[rawBoundaries.length - 1]?.durationSec || 0.25)) /
        rate
  );

  const bounds = rawBoundaries
    .map((b) => {
      const startSec = Math.max(0, Math.min(totalDur, (Number(b.offsetSec) || 0) / rate));
      const dur = Math.max(0.03, (Number(b.durationSec) || 0.08) / rate);
      return {
        norm: normalizeToken(b.text),
        startSec,
        endSec: Math.min(totalDur, startSec + dur),
      };
    })
    .filter((b) => b.norm.length > 0);

  if (bounds.length === 0) {
    return computeWordTimings(sentence, totalDur);
  }

  const aligned = new Array(words.length).fill(null);
  let bIdx = 0;

  for (let wIdx = 0; wIdx < words.length && bIdx < bounds.length; wIdx++) {
    const wNorm = normalizeToken(words[wIdx]);
    if (!wNorm) continue;

    // Look ahead up to 3 boundaries to match the displayed word cleanly
    let foundIdx = -1;
    for (let probe = bIdx; probe < Math.min(bounds.length, bIdx + 4); probe++) {
      if (
        bounds[probe].norm === wNorm ||
        bounds[probe].norm.includes(wNorm) ||
        wNorm.includes(bounds[probe].norm)
      ) {
        foundIdx = probe;
        break;
      }
    }

    if (foundIdx !== -1) {
      aligned[wIdx] = {
        word: words[wIdx],
        startSec: bounds[foundIdx].startSec,
        endSec: bounds[foundIdx].endSec,
        source: 'provider',
      };
      bIdx = foundIdx + 1;
    } else if (bounds.length === words.length) {
      aligned[wIdx] = {
        word: words[wIdx],
        startSec: bounds[wIdx].startSec,
        endSec: bounds[wIdx].endSec,
        source: 'provider',
      };
      bIdx = wIdx + 1;
    }
  }

  const matchedCount = aligned.filter(Boolean).length;
  if (matchedCount === 0) {
    return computeWordTimings(sentence, totalDur);
  }

  // Interpolate any punctuation-only or skipped tokens monotonically
  let prevEnd = bounds[0].startSec;
  for (let i = 0; i < aligned.length; i++) {
    if (aligned[i]) {
      aligned[i].startSec = Math.max(prevEnd, aligned[i].startSec);
      aligned[i].endSec = Math.max(aligned[i].startSec + 0.02, Math.min(totalDur, aligned[i].endSec));
      prevEnd = aligned[i].endSec;
      continue;
    }
    let nextKnownIdx = -1;
    for (let j = i + 1; j < aligned.length; j++) {
      if (aligned[j]) {
        nextKnownIdx = j;
        break;
      }
    }
    const nextStart = nextKnownIdx !== -1 ? aligned[nextKnownIdx].startSec : totalDur;
    const gapCount = (nextKnownIdx !== -1 ? nextKnownIdx : aligned.length) - i;
    const step = Math.max(0.02, (nextStart - prevEnd) / gapCount);
    const startSec = prevEnd;
    const endSec = Math.min(totalDur, startSec + step);
    aligned[i] = { word: words[i], startSec, endSec, source: 'provider' };
    prevEnd = endSec;
  }

  return aligned;
}

/**
 * Detects actual audible [startSec, endSec] speech span from mono PCM samples
 * so leading/trailing codec silence does not shift captions ahead of audio.
 */
export function detectSpeechBounds(samples, sampleRate, threshold = 0.015) {
  const sr = Math.max(8000, Number(sampleRate) || 24000);
  if (!samples || !samples.length) {
    return { startSec: 0, endSec: 0, durationSec: 0 };
  }
  const totalSec = samples.length / sr;
  const frameSize = Math.max(80, Math.floor(sr * 0.01)); // 10ms window
  const frameCount = Math.floor(samples.length / frameSize);
  if (frameCount <= 0) {
    return { startSec: 0, endSec: totalSec, durationSec: totalSec };
  }

  let firstActive = -1;
  let lastActive = -1;
  for (let f = 0; f < frameCount; f++) {
    const offset = f * frameSize;
    let sum = 0;
    for (let k = 0; k < frameSize; k++) {
      const s = samples[offset + k];
      sum += s * s;
    }
    const rms = Math.sqrt(sum / frameSize);
    if (rms >= threshold) {
      if (firstActive === -1) firstActive = f;
      lastActive = f;
    }
  }

  if (firstActive === -1) {
    return { startSec: 0, endSec: totalSec, durationSec: totalSec };
  }

  const startSec = Math.max(0, (firstActive * frameSize) / sr - 0.01);
  const endSec = Math.min(totalSec, ((lastActive + 1) * frameSize) / sr + 0.02);
  if (endSec - startSec < 0.04) {
    return { startSec: 0, endSec: totalSec, durationSec: totalSec };
  }
  return { startSec, endSec, durationSec: endSec - startSec };
}

/**
 * Builds one continuous token array across all sentences so captions match
 * the full spoken message without jarring mid-utterance resets.
 */
export function buildFullCaptionTokens(sentences) {
  const list = Array.isArray(sentences) ? sentences : [];
  const words = [];
  const sentenceOffsets = [];
  for (const s of list) {
    sentenceOffsets.push(words.length);
    const tokens = String(s || '').trim().split(/\s+/).filter(Boolean);
    words.push(...tokens);
  }
  return { words, sentenceOffsets };
}

/**
 * Maps live playback RMS + zero-crossing rate + active word cues into a mouth aperture and viseme shape.
 */
export function classifyMouthShape(rms, zcr = 0, activeWord = '') {
  const energy = Math.max(0, Number(rms) || 0);
  if (energy < 0.025) {
    return { open: 0, shape: 'closed' };
  }
  const open = Math.min(1, energy * 4.5);
  const word = String(activeWord || '');
  const looksRound = /(?:oo|oh|ow|[ou]{2}|^[ou]|o$|و)/i.test(word);
  if (looksRound && open > 0.22 && zcr < 0.25) {
    return { open, shape: 'round' };
  }
  if (zcr > 0.28 && open < 0.65) {
    return { open: Math.min(0.42, open), shape: 'narrow' };
  }
  if (open > 0.65) {
    return { open, shape: 'wide' };
  }
  if (open > 0.3) {
    return { open, shape: 'mid' };
  }
  return { open, shape: 'narrow' };
}

/**
 * Returns the index of the active word at elapsedSec (-1 if before speech start or empty).
 */
export function getActiveWordIndex(timings, elapsedSec) {
  if (!Array.isArray(timings) || timings.length === 0) return -1;
  const t = Math.max(0, Number(elapsedSec) || 0);
  if (t < timings[0].startSec) return -1;
  for (let i = timings.length - 1; i >= 0; i--) {
    if (t >= timings[i].startSec) {
      return i;
    }
  }
  return 0;
}
