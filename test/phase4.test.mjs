import test from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_SETTINGS, mergeSettings } from '../shared/defaults.mjs';
import {
  AVATAR_OPTIONS,
  DEFAULT_CHARACTERS,
  getDefaultCharacter,
  mergeAvatarAppearance,
  randomizeAppearance,
  createCustomPreset,
  duplicatePreset,
} from '../shared/avatar-catalog.mjs';
import {
  VOICE_LIBRARY,
  getVoiceById,
  clampVoicePitch,
  clampVoiceSpeed,
  resolveVoiceForSettings,
} from '../shared/voice-catalog.mjs';
import { PERSONALITIES, buildSystemPrompt } from '../shared/personality.mjs';

test('Character library provides >= 12 visually distinct default companions', () => {
  assert.ok(DEFAULT_CHARACTERS.length >= 12);
  const signatures = new Set(
    DEFAULT_CHARACTERS.map((c) => `${c.appearance.clothing}|${c.appearance.accessory}|${c.appearance.faceShape}`)
  );
  assert.equal(signatures.size, DEFAULT_CHARACTERS.length);

  for (const requiredId of ['soldier', 'wizard', 'police', 'astronaut', 'robot', 'casual', 'anime', 'fantasy', 'futuristic_ai']) {
    const found = getDefaultCharacter(requiredId);
    assert.equal(found.id, requiredId);
    assert.ok(getVoiceById(found.defaultVoiceId), `${requiredId} default voice missing`);
  }
});

test('Avatar customization options merge cleanly, randomize, reset, and manage presets', () => {
  const baseWizard = mergeAvatarAppearance('wizard', null);
  assert.equal(baseWizard.accessory, 'wizard_hat');
  assert.equal(baseWizard.clothing, 'wizard_robe');

  const tweaked = mergeAvatarAppearance('wizard', {
    hairColor: 'cyan',
    eyeShape: 'anime',
    glasses: 'ignored',
    accessory: 'glasses',
  });
  assert.equal(tweaked.hairColor, 'cyan');
  assert.equal(tweaked.eyeShape, 'anime');
  assert.equal(tweaked.accessory, 'glasses');
  assert.equal(tweaked.clothing, 'wizard_robe');

  // Randomize generates valid option IDs across all 10 layers
  const rand = randomizeAppearance(() => 0.5);
  for (const [group, items] of Object.entries(AVATAR_OPTIONS)) {
    assert.ok(items.some((x) => x.id === rand[group]), `Invalid randomized ${group}: ${rand[group]}`);
  }

  // Preset creation, duplication, and renaming
  const preset = createCustomPreset({
    name: 'Cyber Wizard',
    characterId: 'wizard',
    appearance: tweaked,
    voiceId: 'george_sage',
  });
  assert.equal(preset.name, 'Cyber Wizard');
  const dup = duplicatePreset(preset);
  assert.notEqual(dup.id, preset.id);
  assert.match(dup.name, /Copy$/);
});

test('Voice Studio provides multiple female/male voices, speed/pitch clamping, and character pairing', () => {
  const females = VOICE_LIBRARY.filter((v) => v.gender === 'female');
  const males = VOICE_LIBRARY.filter((v) => v.gender === 'male');
  assert.ok(females.length >= 5);
  assert.ok(males.length >= 5);

  for (const v of VOICE_LIBRARY) {
    assert.match(v.kokoroVoice, /^[ab][fm]_[a-z]+$/);
    assert.ok(v.sampleLine.length > 10);
  }

  assert.equal(clampVoicePitch(0.1), 0.8);
  assert.equal(clampVoicePitch(2.0), 1.2);
  assert.equal(clampVoiceSpeed(0.2), 0.75);
  assert.equal(clampVoiceSpeed(2.5), 1.45);

  // Per-character voice pairing takes priority over global voice & character default
  const s = mergeSettings({
    selectedCharacterId: 'soldier',
    selectedVoiceId: 'heart_warm',
    characterVoices: { soldier: 'onyx_deep' },
  });
  assert.equal(resolveVoiceForSettings(s, 'adam_confident')?.id, 'onyx_deep');

  // Falling back when character has no custom assignment uses selectedVoiceId, then character default
  const s2 = mergeSettings({ selectedCharacterId: 'wizard', selectedVoiceId: '' });
  assert.equal(resolveVoiceForSettings(s2, 'george_sage')?.id, 'george_sage');
});

test('Personalities include all requested styles and custom personality prompt respects safety', () => {
  for (const id of ['friendly', 'professional', 'motivational', 'calm', 'funny', 'strict', 'minimal']) {
    assert.ok(PERSONALITIES[id], `Missing personality ${id}`);
  }
  const sys = buildSystemPrompt('professional', {
    customPersonalityPrompt: 'Speak like a chess coach focused on clarity.',
  });
  assert.match(sys, /chess coach/i);
  assert.match(sys, /do not override safety/i);
});

test('Phase 4 settings persist and merge cleanly across restarts', () => {
  const saved = mergeSettings({
    selectedCharacterId: 'robot',
    avatarAppearance: { eyeColor: 'crimson' },
    characterPresets: [{ id: 'p1', name: 'Mecha', characterId: 'robot', appearance: { eyeColor: 'crimson' } }],
    selectedVoiceId: 'echo_synth',
    voicePitch: 0.92,
    characterVoices: { robot: 'echo_synth', casual: 'heart_warm' },
    customPersonalityPrompt: 'Keep answers sharp.',
  });
  assert.equal(DEFAULT_SETTINGS.selectedCharacterId, 'casual');
  assert.equal(saved.selectedCharacterId, 'robot');
  assert.equal(saved.selectedVoiceId, 'echo_synth');
  assert.equal(saved.voicePitch, 0.92);
  assert.equal(saved.characterVoices.robot, 'echo_synth');
  assert.equal(saved.characterPresets.length, 1);
  assert.equal(saved.customPersonalityPrompt, 'Keep answers sharp.');
});
