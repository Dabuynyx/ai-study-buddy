/**
 * Offline Neural Voice Studio catalog backed by verified Kokoro-82M voices
 * with per-entry macOS `say` fallbacks.
 */
export const VOICE_LIBRARY = [
  {
    id: 'heart_warm',
    name: 'Heart',
    gender: 'female',
    style: 'Warm & Friendly',
    description: 'Natural, conversational US female voice — upbeat and supportive.',
    kokoroVoice: 'af_heart',
    macFallback: 'Samantha',
    defaultSpeed: 1.04,
    defaultPitch: 1.0,
    sampleLine: "Hey! I'm right beside you — let's lock in and knock out this study block!",
  },
  {
    id: 'bella_bright',
    name: 'Bella',
    gender: 'female',
    style: 'Energetic',
    description: 'Bright, lively voice great for animated cheers and high energy.',
    kokoroVoice: 'af_bella',
    macFallback: 'Samantha',
    defaultSpeed: 1.08,
    defaultPitch: 1.04,
    sampleLine: "You've got serious momentum right now — keep riding that wave!",
  },
  {
    id: 'nova_calm',
    name: 'Nova',
    gender: 'female',
    style: 'Calm & Clear',
    description: 'Steady, smooth narration ideal for deep reading and exploration.',
    kokoroVoice: 'af_nova',
    macFallback: 'Samantha',
    defaultSpeed: 1.0,
    defaultPitch: 0.98,
    sampleLine: 'Take a deep breath, read line by line, and stay centered.',
  },
  {
    id: 'sarah_pro',
    name: 'Sarah',
    gender: 'female',
    style: 'Professional',
    description: 'Clean, composed studio clarity suited for futuristic AI & coaching.',
    kokoroVoice: 'af_sarah',
    macFallback: 'Samantha',
    defaultSpeed: 1.02,
    defaultPitch: 1.0,
    sampleLine: 'Telemetry looks solid. Stay on objective for the remaining minutes.',
  },
  {
    id: 'emma_crisp',
    name: 'Emma',
    gender: 'female',
    style: 'Crisp British',
    description: 'Witty, articulated UK voice with sharp comedic or strict timing.',
    kokoroVoice: 'bf_emma',
    macFallback: 'Karen',
    defaultSpeed: 1.03,
    defaultPitch: 1.0,
    sampleLine: 'Eyes back on your notes please — no scrolling while on the clock.',
  },
  {
    id: 'lily_serene',
    name: 'Lily',
    gender: 'female',
    style: 'Expressive British',
    description: 'Soft, story-like UK cadence well suited for fantasy or calm study.',
    kokoroVoice: 'bf_lily',
    macFallback: 'Karen',
    defaultSpeed: 0.98,
    defaultPitch: 1.02,
    sampleLine: 'Quiet focus carries us farther than rushing ever could.',
  },
  {
    id: 'onyx_deep',
    name: 'Onyx',
    gender: 'male',
    style: 'Deep & Confident',
    description: 'Commanding low baritone ideal for tactical accountability.',
    kokoroVoice: 'am_onyx',
    macFallback: 'Alex',
    defaultSpeed: 1.0,
    defaultPitch: 0.92,
    sampleLine: 'Lock in, zero excuses. Finish this block stronger than you started.',
  },
  {
    id: 'michael_clear',
    name: 'Michael',
    gender: 'male',
    style: 'Professional',
    description: 'Balanced, articulate voice great for technical study discussions.',
    kokoroVoice: 'am_michael',
    macFallback: 'Daniel',
    defaultSpeed: 1.02,
    defaultPitch: 0.98,
    sampleLine: 'Good pace. Break the problem into small steps and verify each one.',
  },
  {
    id: 'adam_confident',
    name: 'Adam',
    gender: 'male',
    style: 'Conversational',
    description: 'Approachable, natural everyday male study partner.',
    kokoroVoice: 'am_adam',
    macFallback: 'Alex',
    defaultSpeed: 1.04,
    defaultPitch: 1.0,
    sampleLine: "You're cruising through this section! Want a quick break soon?",
  },
  {
    id: 'puck_energetic',
    name: 'Puck',
    gender: 'male',
    style: 'Playful & Expressive',
    description: 'Quick, punchy delivery with animated personality.',
    kokoroVoice: 'am_puck',
    macFallback: 'Alex',
    defaultSpeed: 1.08,
    defaultPitch: 1.05,
    sampleLine: 'Whoa, locked in like a pro! Keep that focus razor-sharp!',
  },
  {
    id: 'george_sage',
    name: 'George',
    gender: 'male',
    style: 'Warm Sage British',
    description: 'Dignified, expressive UK voice tailored for mentors and wizards.',
    kokoroVoice: 'bm_george',
    macFallback: 'Daniel',
    defaultSpeed: 0.96,
    defaultPitch: 0.95,
    sampleLine: 'Patience and steady reflection reveal the trickiest concepts.',
  },
  {
    id: 'echo_synth',
    name: 'Echo',
    gender: 'male',
    style: 'Synthetic Precision',
    description: 'Crisp, measured cadence tuned for robots and cyber companions.',
    kokoroVoice: 'am_echo',
    macFallback: 'Alex',
    defaultSpeed: 1.05,
    defaultPitch: 0.9,
    sampleLine: 'Focus sensors nominal. Proceeding with study sequence.',
  },
];

export function getVoiceById(id) {
  return VOICE_LIBRARY.find((v) => v.id === id) || null;
}

export function clampVoicePitch(pitch) {
  const num = Number(pitch);
  if (!Number.isFinite(num)) return 1.0;
  return Math.max(0.8, Math.min(1.2, Math.round(num * 100) / 100));
}

export function clampVoiceSpeed(speed) {
  const num = Number(speed);
  if (!Number.isFinite(num)) return 1.05;
  return Math.max(0.75, Math.min(1.45, Math.round(num * 100) / 100));
}

/**
 * Resolves the active voice definition across per-character assignments,
 * global Studio selection, character default voice, and gender fallback.
 */
export function resolveVoiceForSettings(settings = {}, characterDefaultVoiceId = 'heart_warm') {
  const charVoiceId = settings.characterVoices?.[settings.selectedCharacterId];
  if (charVoiceId) {
    const v = getVoiceById(charVoiceId);
    if (v) return v;
  }
  if (settings.selectedVoiceId) {
    const v = getVoiceById(settings.selectedVoiceId);
    if (v) return v;
  }
  if (characterDefaultVoiceId) {
    const v = getVoiceById(characterDefaultVoiceId);
    if (v) return v;
  }
  if (settings.voiceGender === 'male') return getVoiceById('adam_confident');
  return getVoiceById('heart_warm');
}
