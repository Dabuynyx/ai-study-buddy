# Phase 3 Upgrade Notes: Floating Character & Native Desktop Integration

## 1. What Was Implemented
- **Global Floating `NSPanel` Management**: Enhanced `overlayWindow` in [main.js](main.js) with single-instance guards, focus-free launch (`show: false` + `showInactive()`), live `applyOverlayWindowSettings()`, persisted dragged coordinates (`moved` debounced save + `overlay:positionSynced`), multi-monitor display enumeration/re-clamping (`display-added`, `display-removed`, `display-metrics-changed`), and global recovery hotkeys (`⌘⇧H` Show/Hide, `⌘⇧K` Click-Through toggle, `⌘⇧B` Mic) plus matching Tray menu actions.
- **Responsive Bounds & Multi-Monitor Clamping**: Created [shared/overlay-bounds.mjs](shared/overlay-bounds.mjs) (`clampScale`, `clampOpacity`, `computeOverlayDimensions`, `clampOverlayPosition`) so resizing, resolution drops, and monitor disconnects keep the buddy within a valid visible `workArea`.
- **Character States & Compact Floating Toolbar**: Updated [renderer/character-svg.js](renderer/character-svg.js) (`CHARACTER_MOODS`, `setScale`, `destroy`) and [renderer/overlay.css](renderer/overlay.css) / [renderer/overlay.html](renderer/overlay.html) / [renderer/overlay.js](renderer/overlay.js) for all 8 required states (`idle`, `listening`, `thinking`, `speaking`, `focused`, `break`, `notification`, `error`), crisp SVG scaling, optional click-through class, `toolbarVisible`/`toolbarPosition` switching (`top`/`bottom`), and a compact quick-actions menu (`⚡` -> `↻ Restart Timer` / `☕ Take Break`).
- **Simple Controls UI**: Added a clean **Floating Character & Desktop** card in [renderer/panel.html](renderer/panel.html) wired in [renderer/panel.js](renderer/panel.js) for size, opacity, Always on Top, All Spaces, Click-Through, Toolbar toggle/position, Monitor selection, and Reset Position.

## 2. Files Changed
- **Added**: [shared/overlay-bounds.mjs](shared/overlay-bounds.mjs), [test/phase3.test.mjs](test/phase3.test.mjs), [PHASE3_CHANGES.md](PHASE3_CHANGES.md)
- **Modified**: [shared/defaults.mjs](shared/defaults.mjs), [main.js](main.js), [preload.js](preload.js), [renderer/character-svg.js](renderer/character-svg.js), [renderer/overlay.html](renderer/overlay.html), [renderer/overlay.css](renderer/overlay.css), [renderer/overlay.js](renderer/overlay.js), [renderer/panel.html](renderer/panel.html), [renderer/panel.js](renderer/panel.js)

## 3. macOS APIs & Window Behaviour Used
- `type: 'panel'` (`NSPanel` non-activating panel on `darwin`) + `fullscreenable: false` + `showInactive()` so the companion never steals keyboard focus from Brave, VS Code, terminals, or PDFs.
- `overlayWindow.setAlwaysOnTop(true, 'screen-saver', 1)` to stay visible above normal app windows and full-screen overlays where permitted.
- `overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true })` to follow Space switching without hiding the Dock icon (`app.dock.show()`).
- `overlayWindow.setOpacity(...)`, `overlayWindow.setIgnoreMouseEvents(true, { forward: true })`, `screen.getAllDisplays()` + display hot-plug events, `Tray`, and `globalShortcut`.

## 4. Settings Added
`floatingEnabled`, `overlayAlwaysOnTop`, `overlayAllSpaces`, `overlayClickThrough`, `overlayScale`, `overlayOpacity`, `overlayDisplayId`, `overlayX`, `overlayY`, `toolbarVisible`, `toolbarPosition`.

## 5. Testing Performed
- Ran `npm test` (`node --test test/*.test.mjs`) covering Phase 1, Phase 2, and Phase 3 geometry/persistence/state modules.
- Ran `node --check` syntax validation across main, preload, worker, shared, test, and renderer scripts.
- Launched Electron live (`npm start`), verified zero startup errors, and checked process CPU/RSS usage.

## 6. Known macOS Limitations
- **Native macOS Full-Screen Spaces**: While `setAlwaysOnTop(true, 'screen-saver', 1)` and `setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })` keep `NSPanel` visible over many full-screen windows (e.g., borderless/YouTube full-screen), macOS Mission Control sometimes isolates native OS full-screen Spaces (`NSWindowCollectionBehaviorCanJoinAllSpaces` cannot override certain system full-screen video/DRM Spaces depending on macOS version and app sandboxing).
- **Drag vs. Click on `-webkit-app-region: drag`**: On macOS Electron, dragging uses native AppKit window drag regions (`-webkit-app-region: drag`) on `#character-stage`, while interactive controls (`#mini-bar`, `#speech-bubble`, `#quick-chat-form`) use `-webkit-app-region: no-drag` so dragging never misfires buttons.
- **Click-Through Focus**: In `overlayClickThrough` mode (`setIgnoreMouseEvents(true, { forward: true })`), clicks pass cleanly to underlying apps; interaction is restored via `⌘⇧K`, the Tray menu, or Control Panel.

## 7. Remaining Limitations
- Automated unit tests cannot simulate physical macOS Mission Control gesture switching or multi-monitor hot-plug at the desktop compositor level; visual multi-Space/full-screen stacking is verified manually on desktop.
