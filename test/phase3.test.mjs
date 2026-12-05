import test from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_SETTINGS, mergeSettings } from '../shared/defaults.mjs';
import fs from 'node:fs';
import {
  clampScale,
  clampOpacity,
  computeOverlayDimensions,
  clampOverlayPosition,
  CHARACTER_MOODS,
} from '../shared/overlay-bounds.mjs';

test('overlay scale, opacity, and dimensions enforce safe bounds', () => {
  assert.equal(clampScale(0.1), 0.65);
  assert.equal(clampScale(3.0), 1.5);
  assert.equal(clampScale('bad'), 1.0);

  assert.equal(clampOpacity(0.01), 0.2);
  assert.equal(clampOpacity(2.5), 1.0);
  assert.equal(clampOpacity(0.55), 0.55);

  const small = computeOverlayDimensions(0.65);
  assert.ok(small.width >= 300 && small.height >= 340);
  assert.equal(small.charWidth, Math.round(210 * 0.65));

  const large = computeOverlayDimensions(1.5);
  assert.equal(large.charWidth, 315);
  assert.equal(large.charHeight, 330);
});

test('clampOverlayPosition supports multi-monitor placement, disconnection fallback, and resolution shrink', () => {
  const displays = [
    { id: 1, workArea: { x: 0, y: 25, width: 1440, height: 875 } },
    { id: 2, workArea: { x: 1440, y: 0, width: 1920, height: 1080 } },
  ];

  // Saved position on display 2 remains on display 2
  const onSecond = clampOverlayPosition({ x: 2500, y: 300, width: 340, height: 440, displays });
  assert.equal(onSecond.displayId, 2);
  assert.equal(onSecond.x, 2500);

  // Disconnecting display 2 clamps safely onto primary display 1 without leaving character off-screen
  const recovered = clampOverlayPosition({
    x: 2500,
    y: 300,
    width: 340,
    height: 440,
    displays: [displays[0]],
  });
  assert.equal(recovered.displayId, 1);
  assert.ok(recovered.x >= 0 && recovered.x + 340 <= 1440);
  assert.ok(recovered.y >= 25 && recovered.y + 440 <= 900);

  // Explicit target display switches monitor cleanly
  const explicitSecond = clampOverlayPosition({
    x: 100,
    y: 100,
    width: 340,
    height: 440,
    displays,
    preferredDisplayId: '2',
  });
  assert.equal(explicitSecond.displayId, 2);
  assert.ok(explicitSecond.x >= 1440);

  // Negative off-screen coordinates clamp inside visible workArea
  const negative = clampOverlayPosition({ x: -500, y: -200, width: 340, height: 440, displays });
  assert.equal(negative.x, 0);
  assert.equal(negative.y, 25);
});

test('Phase 3 default settings persist and merge cleanly', () => {
  const merged = mergeSettings({
    overlayScale: 1.25,
    overlayOpacity: 0.75,
    overlayClickThrough: true,
    toolbarPosition: 'top',
    overlayX: 120,
    overlayY: 240,
  });
  assert.equal(DEFAULT_SETTINGS.floatingEnabled, true);
  assert.equal(merged.overlayScale, 1.25);
  assert.equal(merged.overlayOpacity, 0.75);
  assert.equal(merged.overlayClickThrough, true);
  assert.equal(merged.toolbarPosition, 'top');
  assert.equal(merged.overlayX, 120);
  assert.equal(merged.overlayY, 240);
});

test('CharacterSVG exports all required interactive companion states', () => {
  const src = fs.readFileSync(new URL('../renderer/character-svg.js', import.meta.url), 'utf8');
  for (const state of ['idle', 'listening', 'thinking', 'speaking', 'focused', 'break', 'notification', 'error']) {
    assert.ok(CHARACTER_MOODS.includes(state), `Missing state ${state}`);
  }
  assert.match(src, /destroy\s*\(/);
  assert.match(src, /setScale\s*\(/);
});
