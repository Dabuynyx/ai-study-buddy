import test from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_SETTINGS, mergeSettings } from '../shared/defaults.mjs';
import {
  DEFAULT_CHARACTERS,
  getDefaultCharacter,
  getCharacterIntroduction,
} from '../shared/avatar-catalog.mjs';
import {
  ARABIC_DIALECTS,
  getArabicDialect,
  containsArabicScript,
  detectLanguage,
  normalizeArabiziForChat,
  resolveResponseLanguage,
  buildDrNabeelSystemHint,
} from '../shared/arabic-dialect.mjs';
import {
  PERSONALITIES,
  getPersonality,
  buildSystemPrompt,
  generateBuiltinReply,
} from '../shared/personality.mjs';

test('Every Companion Studio character has a unique introduction and greeting mood', () => {
  assert.ok(DEFAULT_CHARACTERS.length >= 13);
  const intros = new Set();
  for (const ch of DEFAULT_CHARACTERS) {
    assert.ok(ch.greetingMood && typeof ch.greetingMood === 'string', `${ch.id} missing greetingMood`);
    const intro = getCharacterIntroduction(ch.id, { languageMode: 'en' });
    assert.ok(intro && intro.length > 10, `${ch.id} intro too short`);
    assert.ok(!intros.has(intro), `Duplicate intro detected for ${ch.id}`);
    intros.add(intro);
  }
  const nabeel = getDefaultCharacter('dr_nabeel');
  assert.equal(nabeel.id, 'dr_nabeel');
  assert.equal(nabeel.defaultPersonality, 'dr_nabeel');
});

test('Dr. Nabeel supports all 7 Arabic dialects with distinct regional intros and English intro mode', () => {
  const dialectIds = ['jordanian', 'saudi', 'palestinian', 'emirati', 'egyptian', 'lebanese', 'msa'];
  const dialectIntros = new Set();

  for (const id of dialectIds) {
    const cfg = getArabicDialect(id);
    assert.equal(cfg.id, id);
    assert.ok(containsArabicScript(cfg.intro), `${id} dialect intro should contain Arabic script`);
    assert.ok(!dialectIntros.has(cfg.intro), `Duplicate dialect intro for ${id}`);
    dialectIntros.add(cfg.intro);

    const resolvedIntro = getCharacterIntroduction('dr_nabeel', {
      languageMode: 'auto',
      arabicDialect: id,
    });
    assert.equal(resolvedIntro, cfg.intro);
  }

  assert.equal(Object.keys(ARABIC_DIALECTS).length, 7);
  const enIntro = getCharacterIntroduction('dr_nabeel', { languageMode: 'en' });
  assert.ok(!containsArabicScript(enIntro));
  assert.match(enIntro, /Doctor Nabeel/i);
});

test('Language detection, Arabizi normalization, response-language routing, and bilingual prompt work cleanly', () => {
  assert.equal(detectLanguage('Hello, let us study calculus'), 'en');
  assert.equal(detectLanguage('مرحبا دكتور نبيل بدي أدرس'), 'ar');
  assert.equal(detectLanguage('yalla keefak 7abibi'), 'arabizi');
  assert.equal(detectLanguage('بدي أدرس Calculus اليوم'), 'mixed');

  const norm = normalizeArabiziForChat('salam keefak yalla tamam');
  assert.ok(containsArabicScript(norm));

  assert.equal(resolveResponseLanguage('hello', 'auto'), 'en');
  assert.equal(resolveResponseLanguage('مرحبا', 'auto'), 'ar');
  assert.equal(resolveResponseLanguage('kifak ya doktor', 'auto'), 'ar');
  assert.equal(resolveResponseLanguage('hello', 'ar'), 'ar');
  assert.equal(resolveResponseLanguage('مرحبا', 'en'), 'en');

  const arHint = buildDrNabeelSystemHint({ dialectId: 'jordanian', responseLang: 'ar', userLang: 'arabizi' });
  assert.match(arHint, /Jordanian/i);
  assert.match(arHint, /Arabizi/i);

  const enHint = buildDrNabeelSystemHint({ dialectId: 'jordanian', responseLang: 'en', userLang: 'en' });
  assert.match(enHint, /Dr\. Nabeel/i);
  assert.match(enHint, /English/i);
});

test('Dr. Nabeel personality preset and Arabic fallback chat preserve style and no unwanted prefixes', () => {
  const nabeelPers = getPersonality('dr_nabeel');
  assert.equal(nabeelPers.id, 'dr_nabeel');
  for (const [key, lines] of Object.entries(nabeelPers.lines)) {
    assert.ok(Array.isArray(lines) && lines.length > 0, `dr_nabeel.lines.${key} empty`);
    for (const line of lines) {
      assert.ok(!/\bpsst\b/i.test(line), `Unexpected psst prefix in ${key}: ${line}`);
    }
  }
  assert.ok(PERSONALITIES.dr_nabeel);

  const prompt = buildSystemPrompt('dr_nabeel', {
    currentSubject: 'Linear Algebra',
    bilingualHint: buildDrNabeelSystemHint({ dialectId: 'lebanese', responseLang: 'ar', userLang: 'ar' }),
  });
  assert.match(prompt, /Dr\. Nabeel/);
  assert.match(prompt, /Lebanese/i);

  const arReply = generateBuiltinReply('مرحبا دكتور نبيل', { currentSubject: 'الفيزياء' }, 'dr_nabeel');
  assert.ok(containsArabicScript(arReply));

  const arabiziReply = generateBuiltinReply('kifak 7abibi', { studiedSeconds: 600 }, 'dr_nabeel');
  assert.ok(containsArabicScript(arabiziReply));
});

test('Phase 4.1 settings defaults and persistence preserve language, dialect, and intro preferences', () => {
  assert.equal(DEFAULT_SETTINGS.languageMode, 'auto');
  assert.equal(DEFAULT_SETTINGS.arabicDialect, 'jordanian');
  assert.equal(DEFAULT_SETTINGS.arabicVoiceEngine, 'auto');
  assert.equal(DEFAULT_SETTINGS.introMuted, false);
  assert.deepEqual(DEFAULT_SETTINGS.heardIntroductions, []);

  const merged = mergeSettings({
    languageMode: 'ar',
    arabicDialect: 'emirati',
    arabicVoiceEngine: 'majed',
    introMuted: true,
    heardIntroductions: ['soldier', 'dr_nabeel'],
  });
  assert.equal(merged.languageMode, 'ar');
  assert.equal(merged.arabicDialect, 'emirati');
  assert.equal(merged.arabicVoiceEngine, 'majed');
  assert.equal(merged.introMuted, true);
  assert.deepEqual(merged.heardIntroductions, ['soldier', 'dr_nabeel']);
});
