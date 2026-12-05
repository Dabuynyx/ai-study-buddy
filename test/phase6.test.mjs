import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { DEFAULT_SETTINGS, mergeSettings } from '../shared/defaults.mjs';
import {
  OVERLAY_ANCHORS,
  computeOverlayDimensions,
  computeAnchorPosition,
  clampOverlayPosition,
} from '../shared/overlay-bounds.mjs';

const ROOT_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

test('Phase 6 smart anchors, compact dimensions, and multi-display recovery keep overlay unobtrusive', () => {
  const normal = computeOverlayDimensions(1.0, false);
  const compact = computeOverlayDimensions(1.0, true);
  assert.ok(compact.width < normal.width);
  assert.ok(compact.height < normal.height);
  assert.ok(compact.charWidth < normal.charWidth);

  const workArea = { x: 0, y: 25, width: 1440, height: 875 };
  assert.deepEqual(OVERLAY_ANCHORS, ['bottom-right', 'bottom-left', 'top-right', 'top-left']);

  const topRight = computeAnchorPosition({
    width: compact.width,
    height: compact.height,
    workArea,
    anchor: 'top-right',
  });
  // Clears top browser chrome/toolbars (>= workArea.y + 84) and keeps 18px right edge margin
  assert.ok(topRight.y >= workArea.y + 84);
  assert.equal(topRight.x, workArea.width - compact.width - 18);

  const bottomLeft = computeAnchorPosition({
    width: compact.width,
    height: compact.height,
    workArea,
    anchor: 'bottom-left',
  });
  assert.equal(bottomLeft.x, 18);
  assert.equal(bottomLeft.y, workArea.y + workArea.height - compact.height - 18);

  // Explicit display + disconnected display recovery + resolution shrink
  const externalDisplays = [
    { id: 1, workArea },
    { id: 2, workArea: { x: 1440, y: 0, width: 1920, height: 1080 } },
  ];
  const onExt = clampOverlayPosition({
    width: normal.width,
    height: normal.height,
    displays: externalDisplays,
    preferredDisplayId: '2',
    anchor: 'bottom-right',
    forceDefault: true,
  });
  assert.equal(onExt.displayId, 2);
  assert.ok(onExt.x >= 1440 && onExt.x + normal.width <= 3360);

  // Unplug monitor 2 -> automatically clamps onto primary monitor without leaving window offscreen
  const afterUnplug = clampOverlayPosition({
    x: onExt.x,
    y: onExt.y,
    width: normal.width,
    height: normal.height,
    displays: [externalDisplays[0]],
  });
  assert.equal(afterUnplug.displayId, 1);
  assert.ok(afterUnplug.x >= 0 && afterUnplug.x + normal.width <= 1440);
  assert.ok(afterUnplug.y >= 25 && afterUnplug.y + normal.height <= 900);
});

test('Phase 6 settings persist theme, anchor, compact mode, collapsed toolbar, click-through, and shortcuts', () => {
  assert.equal(DEFAULT_SETTINGS.theme, 'dark');
  assert.equal(DEFAULT_SETTINGS.overlayAnchor, 'bottom-right');
  assert.equal(DEFAULT_SETTINGS.overlayCompact, false);
  assert.equal(DEFAULT_SETTINGS.toolbarCollapsed, false);
  assert.equal(DEFAULT_SETTINGS.globalShortcutsEnabled, true);

  const saved = mergeSettings({
    theme: 'light',
    overlayAnchor: 'top-left',
    overlayCompact: true,
    toolbarCollapsed: true,
    overlayClickThrough: true,
    floatingEnabled: false,
    globalShortcutsEnabled: false,
    overlayScale: 0.85,
    overlayOpacity: 0.6,
  });
  assert.equal(saved.theme, 'light');
  assert.equal(saved.overlayAnchor, 'top-left');
  assert.equal(saved.overlayCompact, true);
  assert.equal(saved.toolbarCollapsed, true);
  assert.equal(saved.overlayClickThrough, true);
  assert.equal(saved.floatingEnabled, false);
  assert.equal(saved.globalShortcutsEnabled, false);
  assert.equal(saved.overlayScale, 0.85);
  assert.equal(saved.overlayOpacity, 0.6);
});

test('Main process enforces non-focusable overlay, dynamic click-through, and conflict-free shortcuts', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
  assert.match(mainSrc, /focusable:\s*false/);
  assert.match(mainSrc, /showInactive\(\)/);
  assert.match(mainSrc, /setIgnoreMouseEvents\(true,\s*\{\s*forward:\s*true\s*\}\)/);
  assert.match(mainSrc, /overlay:setPassThrough/);
  assert.match(mainSrc, /overlay:setFocusable/);
  assert.match(mainSrc, /window:snapOverlayAnchor/);
  assert.match(mainSrc, /window:moveOverlay/);
  assert.match(mainSrc, /window:dragOverlay/);
  assert.match(mainSrc, /let overlayPassThrough = true/);
  assert.match(mainSrc, /createPanelWindow\(\)[\s\S]*show:\s*false/);
  assert.match(mainSrc, /Control\+Alt\+K/);
  assert.match(mainSrc, /Control\+Alt\+H/);
  assert.match(mainSrc, /Control\+Alt\+B/);
  // Must not hijack Brave's CommandOrControl+Shift+B bookmarks shortcut or macOS Hide Others (Cmd+Opt+H)
  assert.doesNotMatch(mainSrc, /CommandOrControl\+Shift\+B/);
  assert.doesNotMatch(mainSrc, /CommandOrControl\+Alt\+H/);
});

test('Redesigned overlay & Control Panel preserve existing features while adding compact, theme, and safe confirm UX', () => {
  const overlayHtml = fs.readFileSync(path.join(ROOT_DIR, 'renderer/overlay.html'), 'utf8');
  const overlayJs = fs.readFileSync(path.join(ROOT_DIR, 'renderer/overlay.js'), 'utf8');
  const panelHtml = fs.readFileSync(path.join(ROOT_DIR, 'renderer/panel.html'), 'utf8');
  const panelCss = fs.readFileSync(path.join(ROOT_DIR, 'renderer/panel.css'), 'utf8');
  const panelJs = fs.readFileSync(path.join(ROOT_DIR, 'renderer/panel.js'), 'utf8');

  for (const id of [
    'btn-timer-toggle',
    'btn-mic-toggle',
    'btn-quick-chat',
    'btn-quick-actions',
    'btn-click-through',
    'btn-open-panel',
    'btn-hide-overlay',
    'btn-toolbar-collapse',
    'btn-qa-break',
    'btn-qa-compact',
    'btn-qa-snap',
    'click-through-badge',
  ]) {
    assert.ok(overlayHtml.includes(`id="${id}"`), `Missing overlay element #${id}`);
  }
  assert.match(overlayJs, /updateDynamicPassThrough/);
  assert.match(overlayJs, /#speech-bubble button/);
  assert.match(overlayJs, /setOverlayFocusable/);

  for (const id of [
    'top-toggle-clickthrough',
    'btn-start-break',
    'set-theme',
    'set-shortcuts-enabled',
    'set-overlay-compact',
    'set-toolbar-collapsed',
    'set-overlay-anchor',
    'settings-filter-bar',
    'set-arabic-dialect',
    'btn-replay-intro',
    'btn-clear-memories',
    'btn-clear-productivity',
  ]) {
    assert.ok(panelHtml.includes(`id="${id}"`), `Missing panel element #${id}`);
  }
  assert.match(panelCss, /html\[data-theme="light"\]/);
  assert.match(panelJs, /wireConfirmAction/);
  assert.match(panelJs, /applyPanelTheme/);
});
