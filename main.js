const {
  app,
  BrowserWindow,
  ipcMain,
  Tray,
  Menu,
  Notification,
  screen,
  session,
  systemPreferences,
  nativeImage,
  shell,
  powerMonitor,
  globalShortcut,
  desktopCapturer,
} = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn, execFile, fork } = require('child_process');

app.setName('AI Study Buddy');
process.title = 'AI Study Buddy';

let overlayWindow = null;
let panelWindow = null;
let tray = null;
let activeSayProcess = null;
let aiWorker = null;
let workerReqId = 0;
const workerPending = new Map();
let ttsWorker = null;
let ttsWorkerReqId = 0;
const ttsWorkerPending = new Map();
let overlayBoundsMod = null;
let interventionMod = null;
let moveDebounceTimer = null;
let dragTracker = null;
let isApplyingOverlayBounds = false;
let overlayPassThrough = true;
let isOverlayFocusable = false;
let passThroughGuardTimer = null;
let overlayGlobalClickThrough = false;
let previousExternalBundleId = '';
app.isQuitting = false;

const DATA_FILE = () => path.join(app.getPath('userData'), 'study-buddy-data.json');
const MEMORY_FILE = () => path.join(app.getPath('userData'), 'study-buddy-memory.json');
const PRODUCTIVITY_FILE = () => path.join(app.getPath('userData'), 'study-buddy-productivity.json');

function loadProductivityFromDisk() {
  try {
    const file = PRODUCTIVITY_FILE();
    if (!fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    console.error('Failed to load productivity data:', err);
    return null;
  }
}

function saveProductivityToDisk(payload) {
  try {
    const file = PRODUCTIVITY_FILE();
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload || {}, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, file);
    return true;
  } catch (err) {
    console.error('Failed to save productivity data:', err);
    return false;
  }
}

function loadMemoryFromDisk() {
  try {
    const file = MEMORY_FILE();
    if (!fs.existsSync(file)) return [];
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(parsed) ? parsed : Array.isArray(parsed?.entries) ? parsed.entries : [];
  } catch (err) {
    console.error('Failed to load memories:', err);
    return [];
  }
}

function saveMemoryToDisk(entries) {
  try {
    const file = MEMORY_FILE();
    const tmp = `${file}.tmp`;
    const list = Array.isArray(entries) ? entries.slice(0, 250) : [];
    fs.writeFileSync(tmp, JSON.stringify({ version: 1, entries: list }, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, file);
    return true;
  } catch (err) {
    console.error('Failed to save memories:', err);
    return false;
  }
}

function loadDataFromDisk() {
  try {
    const file = DATA_FILE();
    if (!fs.existsSync(file)) {
      return { settings: {}, statsByDate: {}, timerState: null, emotionState: null, chatHistory: [] };
    }
    const raw = fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      settings: parsed.settings || {},
      statsByDate: parsed.statsByDate || {},
      timerState: parsed.timerState || null,
      emotionState: parsed.emotionState || null,
      chatHistory: Array.isArray(parsed.chatHistory) ? parsed.chatHistory : [],
    };
  } catch (err) {
    console.error('Failed to load saved data:', err);
    return { settings: {}, statsByDate: {}, timerState: null, emotionState: null, chatHistory: [] };
  }
}

function saveDataToDisk(partial) {
  try {
    const current = loadDataFromDisk();
    const next = {
      settings: partial.settings !== undefined ? partial.settings : current.settings,
      statsByDate: partial.statsByDate !== undefined ? partial.statsByDate : current.statsByDate,
      timerState: partial.timerState !== undefined ? partial.timerState : current.timerState,
      emotionState: partial.emotionState !== undefined ? partial.emotionState : current.emotionState,
      chatHistory: partial.chatHistory !== undefined ? partial.chatHistory : current.chatHistory,
    };
    fs.writeFileSync(DATA_FILE(), JSON.stringify(next, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('Failed to save data:', err);
    return false;
  }
}

function createAppIcon(size = 18) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 18 18">
      <circle cx="9" cy="9" r="7.5" fill="#7c3aed" stroke="#ffffff" stroke-width="1.3"/>
      <circle cx="6.5" cy="8" r="1.2" fill="#ffffff"/>
      <circle cx="11.5" cy="8" r="1.2" fill="#ffffff"/>
      <path d="M6.2 11.4 Q9 13.5 11.8 11.4" fill="none" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round"/>
    </svg>
  `.trim();
  const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  const img = nativeImage.createFromDataURL(dataUrl);
  return img.resize({ width: size, height: size });
}

function createTrayIcon() {
  return createAppIcon(18);
}

function getOverlayBoundsHelper() {
  if (overlayBoundsMod) return overlayBoundsMod;
  return {
    clampScale: (s) => Math.max(0.65, Math.min(1.5, Number(s) || 1.0)),
    clampOpacity: (o) => Math.max(0.2, Math.min(1.0, Number(o) || 1.0)),
    computeOverlayDimensions: () => ({ width: 340, height: 440, charWidth: 210, charHeight: 220, scale: 1 }),
    clampOverlayPosition: ({ x, y, width, height, displays }) => {
      const wa = (displays && displays[0]?.workArea) || { x: 0, y: 0, width: 1440, height: 900 };
      return {
        x: Number.isFinite(Number(x)) ? Number(x) : wa.x + wa.width - width - 20,
        y: Number.isFinite(Number(y)) ? Number(y) : wa.y + wa.height - height - 20,
        displayId: displays?.[0]?.id || 0,
      };
    },
  };
}

function getFormattedDisplays() {
  const primaryId = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((d, idx) => ({
    id: String(d.id),
    primary: d.id === primaryId,
    width: d.bounds.width,
    height: d.bounds.height,
    label: `Display ${idx + 1}${d.id === primaryId ? ' (Primary)' : ''} — ${d.bounds.width}×${d.bounds.height}`,
  }));
}

function syncOverlayIgnoreMouse() {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  if (overlayGlobalClickThrough || overlayPassThrough) {
    if (passThroughGuardTimer) {
      clearInterval(passThroughGuardTimer);
      passThroughGuardTimer = null;
    }
    overlayWindow.setIgnoreMouseEvents(true, { forward: true });
  } else {
    overlayWindow.setIgnoreMouseEvents(false);
    if (!passThroughGuardTimer) {
      passThroughGuardTimer = setInterval(() => {
        if (!overlayWindow || overlayWindow.isDestroyed()) {
          clearInterval(passThroughGuardTimer);
          passThroughGuardTimer = null;
          return;
        }
        if (dragTracker || isOverlayFocusable) return;
        const cur = screen.getCursorScreenPoint();
        const b = overlayWindow.getBounds();
        if (cur.x < b.x || cur.x >= b.x + b.width || cur.y < b.y || cur.y >= b.y + b.height) {
          overlayPassThrough = true;
          syncOverlayIgnoreMouse();
          overlayWindow.webContents.send('command:receive', { type: 'overlay:passThroughReset' });
        }
      }, 120);
    }
  }
}

function applyOverlayWindowSettings(rawSettings = {}, { forceResetPosition = false } = {}) {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  const { clampOpacity, computeOverlayDimensions, clampOverlayPosition } = getOverlayBoundsHelper();
  const s = rawSettings || {};

  const alwaysOnTop = s.overlayAlwaysOnTop !== false;
  if (alwaysOnTop) {
    overlayWindow.setAlwaysOnTop(true, 'screen-saver', 1);
  } else {
    overlayWindow.setAlwaysOnTop(false);
  }

  overlayWindow.setVisibleOnAllWorkspaces(s.overlayAllSpaces !== false, {
    visibleOnFullScreen: true,
    skipTransformProcessType: true,
  });

  overlayWindow.setOpacity(clampOpacity(s.overlayOpacity));

  overlayGlobalClickThrough = Boolean(s.overlayClickThrough);
  syncOverlayIgnoreMouse();

  const dims = computeOverlayDimensions(s.overlayScale, Boolean(s.overlayCompact));
  const currentBounds = overlayWindow.getBounds();
  const targetPos = clampOverlayPosition({
    x: s.overlayX !== undefined && s.overlayX !== null ? s.overlayX : currentBounds.x,
    y: s.overlayY !== undefined && s.overlayY !== null ? s.overlayY : currentBounds.y,
    width: dims.width,
    height: dims.height,
    displays: screen.getAllDisplays(),
    preferredDisplayId: s.overlayDisplayId || 'auto',
    anchor: s.overlayAnchor || 'bottom-right',
    forceDefault: forceResetPosition,
  });

  isApplyingOverlayBounds = true;
  overlayWindow.setBounds({ x: targetPos.x, y: targetPos.y, width: dims.width, height: dims.height }, false);
  setTimeout(() => {
    isApplyingOverlayBounds = false;
  }, 80);

  if (s.floatingEnabled === false) {
    if (overlayWindow.isVisible()) overlayWindow.hide();
  } else if (!overlayWindow.isVisible()) {
    overlayWindow.showInactive();
  }
}

function createOverlayWindow(initialSettings = {}) {
  if (overlayWindow && !overlayWindow.isDestroyed()) return overlayWindow;
  const { computeOverlayDimensions, clampOverlayPosition, clampOpacity } = getOverlayBoundsHelper();
  const dims = computeOverlayDimensions(initialSettings.overlayScale, Boolean(initialSettings.overlayCompact));
  const pos = clampOverlayPosition({
    x: initialSettings.overlayX,
    y: initialSettings.overlayY,
    width: dims.width,
    height: dims.height,
    displays: screen.getAllDisplays(),
    preferredDisplayId: initialSettings.overlayDisplayId || 'auto',
    anchor: initialSettings.overlayAnchor || 'bottom-right',
  });

  overlayWindow = new BrowserWindow({
    width: dims.width,
    height: dims.height,
    x: pos.x,
    y: pos.y,
    show: false,
    focusable: false,
    ...(process.platform === 'darwin' ? { type: 'panel' } : {}),
    transparent: true,
    frame: false,
    hasShadow: false,
    resizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: initialSettings.overlayAlwaysOnTop !== false,
    opacity: clampOpacity(initialSettings.overlayOpacity),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  applyOverlayWindowSettings(initialSettings);
  overlayWindow.loadFile(path.join(__dirname, 'renderer', 'overlay.html'));

  overlayWindow.once('ready-to-show', () => {
    if (!overlayWindow || overlayWindow.isDestroyed()) return;
    const latest = loadDataFromDisk()?.settings || initialSettings;
    if (latest.floatingEnabled !== false) {
      overlayWindow.showInactive();
    }
  });

  overlayWindow.on('moved', () => {
    if (isApplyingOverlayBounds || !overlayWindow || overlayWindow.isDestroyed()) return;
    if (moveDebounceTimer) clearTimeout(moveDebounceTimer);
    moveDebounceTimer = setTimeout(() => {
      if (!overlayWindow || overlayWindow.isDestroyed() || isApplyingOverlayBounds) return;
      const b = overlayWindow.getBounds();
      const current = loadDataFromDisk();
      const nextSettings = { ...(current.settings || {}), overlayX: b.x, overlayY: b.y };
      saveDataToDisk({ settings: nextSettings });
      overlayWindow.webContents.send('command:receive', { type: 'overlay:positionSynced', x: b.x, y: b.y });
    }, 250);
  });

  overlayWindow.on('closed', () => {
    if (dragTracker?.timer) clearInterval(dragTracker.timer);
    dragTracker = null;
    if (passThroughGuardTimer) clearInterval(passThroughGuardTimer);
    passThroughGuardTimer = null;
    if (moveDebounceTimer) clearTimeout(moveDebounceTimer);
    overlayWindow = null;
  });
  return overlayWindow;
}

function createPanelWindow() {
  if (panelWindow && !panelWindow.isDestroyed()) return panelWindow;
  panelWindow = new BrowserWindow({
    width: 1000,
    height: 720,
    minWidth: 820,
    minHeight: 600,
    show: false,
    title: 'AI Study Buddy — Control Panel',
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#0f111a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  panelWindow.loadFile(path.join(__dirname, 'renderer', 'panel.html'));

  panelWindow.on('close', (e) => {
    if (!app.isQuitting) {
      e.preventDefault();
      panelWindow.hide();
    }
  });

  panelWindow.on('closed', () => {
    panelWindow = null;
  });
}

function openPanel() {
  if (!panelWindow || panelWindow.isDestroyed()) {
    createPanelWindow();
  }
  if (panelWindow.isMinimized()) panelWindow.restore();
  if (!panelWindow.isVisible()) {
    const cur = screen.getCursorScreenPoint();
    const d = screen.getDisplayNearestPoint(cur);
    const b = panelWindow.getBounds();
    const nx = Math.round(d.workArea.x + Math.max(0, (d.workArea.width - b.width) / 2));
    const ny = Math.round(d.workArea.y + Math.max(0, (d.workArea.height - b.height) / 2));
    panelWindow.setPosition(nx, ny, false);
  }
  panelWindow.show();
  panelWindow.moveTop();
  panelWindow.focus();
  app.focus({ steal: true });
}

function setupAppMenu() {
  if (process.platform !== 'darwin') return;
  const template = [
    {
      label: app.name,
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { label: 'Open Control Panel', accelerator: 'CmdOrCtrl+0', click: () => openPanel() },
        { label: 'Settings…', accelerator: 'CmdOrCtrl+,', click: () => openPanel() },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        {
          label: 'Quit AI Study Buddy',
          accelerator: 'CmdOrCtrl+Q',
          click: () => {
            app.isQuitting = true;
            app.quit();
          },
        },
      ],
    },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    {
      label: 'Window',
      submenu: [
        { label: 'Open Control Panel', accelerator: 'CmdOrCtrl+0', click: () => openPanel() },
        { label: 'Show / Hide Floating Buddy', click: () => toggleOverlay() },
        { label: 'Toggle Click-Through Mode', click: () => toggleClickThrough() },
        { type: 'separator' },
        { role: 'minimize' },
        { role: 'zoom' },
        { role: 'close' },
        { type: 'separator' },
        { role: 'front' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function toggleOverlay() {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  const nextVisible = !overlayWindow.isVisible();
  if (nextVisible) {
    overlayWindow.showInactive();
  } else {
    overlayWindow.hide();
  }
  const current = loadDataFromDisk();
  saveDataToDisk({ settings: { ...(current.settings || {}), floatingEnabled: nextVisible } });
  overlayWindow.webContents.send('command:receive', {
    type: 'settings:update',
    settings: { floatingEnabled: nextVisible },
  });
}

function toggleClickThrough() {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  const current = loadDataFromDisk()?.settings || {};
  const next = !current.overlayClickThrough;
  const nextSettings = { ...current, overlayClickThrough: next };
  saveDataToDisk({ settings: nextSettings });
  applyOverlayWindowSettings(nextSettings);
  overlayWindow.webContents.send('command:receive', {
    type: 'settings:update',
    settings: { overlayClickThrough: next },
  });
}

function snapOverlayToAnchor(anchor = 'bottom-right') {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  const current = loadDataFromDisk()?.settings || {};
  const nextSettings = { ...current, overlayAnchor: anchor, overlayX: null, overlayY: null, floatingEnabled: true };
  saveDataToDisk({ settings: nextSettings });
  applyOverlayWindowSettings(nextSettings, { forceResetPosition: true });
  const b = overlayWindow.getBounds();
  overlayWindow.webContents.send('command:receive', {
    type: 'overlay:positionSynced',
    x: b.x,
    y: b.y,
    floatingEnabled: true,
    anchor,
  });
}

function resetOverlayPosition() {
  const current = loadDataFromDisk()?.settings || {};
  snapOverlayToAnchor(current.overlayAnchor || 'bottom-right');
}

function createTray() {
  tray = new Tray(createTrayIcon());
  tray.setToolTip('AI Study Buddy');

  const buildMenu = () => {
    const cur = loadDataFromDisk()?.settings || {};
    return Menu.buildFromTemplate([
      { label: 'Open Control Panel', click: () => openPanel() },
      {
        label: overlayWindow?.isVisible() ? 'Hide Study Buddy (⌃⌥H)' : 'Show Study Buddy (⌃⌥H)',
        click: () => toggleOverlay(),
      },
      {
        label: cur.overlayClickThrough ? 'Disable Click-Through (⌃⌥K)' : 'Enable Click-Through (⌃⌥K)',
        click: () => toggleClickThrough(),
      },
      {
        label: cur.overlayCompact ? 'Disable Compact Mode' : 'Enable Compact Mode',
        click: () => {
          const next = !cur.overlayCompact;
          const ns = { ...cur, overlayCompact: next };
          saveDataToDisk({ settings: ns });
          applyOverlayWindowSettings(ns);
          overlayWindow?.webContents.send('command:receive', { type: 'settings:update', settings: { overlayCompact: next } });
        },
      },
      {
        label: 'Snap Position',
        submenu: [
          { label: 'Bottom Right', click: () => snapOverlayToAnchor('bottom-right') },
          { label: 'Bottom Left', click: () => snapOverlayToAnchor('bottom-left') },
          { label: 'Top Right (Below Browser Bar)', click: () => snapOverlayToAnchor('top-right') },
          { label: 'Top Left (Below Browser Bar)', click: () => snapOverlayToAnchor('top-left') },
          { type: 'separator' },
          { label: 'Reset Position', click: () => resetOverlayPosition() },
        ],
      },
      { type: 'separator' },
      {
        label: 'Start / Pause Session',
        click: () => overlayWindow?.webContents.send('command:receive', { type: 'timer:toggle' }),
      },
      {
        label: 'Toggle Mute',
        click: () => overlayWindow?.webContents.send('command:receive', { type: 'audio:toggleMute' }),
      },
      {
        label: 'Toggle Camera',
        click: () => overlayWindow?.webContents.send('command:receive', { type: 'camera:toggle' }),
      },
      { type: 'separator' },
      {
        label: 'Quit Study Buddy',
        click: () => {
          app.isQuitting = true;
          app.quit();
        },
      },
    ]);
  };

  tray.setContextMenu(buildMenu());
  tray.on('click', () => openPanel());
  tray.on('right-click', () => tray.popUpContextMenu(buildMenu()));
}

async function callExternalAI({ provider, apiKey, model, ollamaUrl, systemPrompt, history, userMessage }) {
  if (provider === 'builtin') {
    return { fallback: true };
  }
  if (provider !== 'ollama' && provider !== 'lmstudio' && !apiKey) {
    return { fallback: true };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 16000);

  try {
    if (provider === 'lmstudio') {
      const baseUrl = String(ollamaUrl || 'http://127.0.0.1:1234').replace(/\/+$/, '');
      const messages = [
        { role: 'system', content: systemPrompt },
        ...(history || []).slice(-8).map((m) => ({
          role: m.sender === 'user' ? 'user' : 'assistant',
          content: m.text,
        })),
        { role: 'user', content: userMessage },
      ];
      const res = await fetch(`${baseUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: model || 'local-model',
          messages,
          max_tokens: 220,
          temperature: 0.8,
        }),
      });
      if (!res.ok) return { fallback: true, error: `LM Studio HTTP ${res.status}` };
      const json = await res.json();
      const text = json?.choices?.[0]?.message?.content?.trim();
      return text ? { text } : { fallback: true, error: 'Empty LM Studio response' };
    }
    if (provider === 'ollama') {
      const baseUrl = String(ollamaUrl || 'http://127.0.0.1:11434').replace(/\/+$/, '');
      const modelId = model || 'gemma3:4b';
      const messages = [
        { role: 'system', content: systemPrompt },
        ...(history || []).slice(-6).map((m) => ({
          role: m.sender === 'user' ? 'user' : 'assistant',
          content: m.text,
        })),
        { role: 'user', content: userMessage },
      ];
      const res = await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ model: modelId, messages, stream: false }),
      });
      if (!res.ok) return { fallback: true, error: `Ollama HTTP ${res.status}` };
      const json = await res.json();
      const text = json?.message?.content?.trim();
      return text ? { text } : { fallback: true, error: 'Empty Ollama response' };
    }
    if (provider === 'gemini') {
      const modelId = model || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        modelId
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const contents = (history || []).slice(-6).map((m) => ({
        role: m.sender === 'user' ? 'user' : 'model',
        parts: [{ text: m.text }],
      }));
      contents.push({ role: 'user', parts: [{ text: userMessage }] });

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { maxOutputTokens: 220, temperature: 0.85 },
        }),
      });
      if (!res.ok) {
        return { fallback: true, error: `Gemini HTTP ${res.status}` };
      }
      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      return text ? { text } : { fallback: true, error: 'Empty Gemini response' };
    }

    if (provider === 'openai') {
      const modelId = model || 'gpt-4o-mini';
      const messages = [
        { role: 'system', content: systemPrompt },
        ...(history || []).slice(-6).map((m) => ({
          role: m.sender === 'user' ? 'user' : 'assistant',
          content: m.text,
        })),
        { role: 'user', content: userMessage },
      ];

      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: modelId,
          messages,
          max_tokens: 220,
          temperature: 0.85,
        }),
      });
      if (!res.ok) {
        return { fallback: true, error: `OpenAI HTTP ${res.status}` };
      }
      const json = await res.json();
      const text = json?.choices?.[0]?.message?.content?.trim();
      return text ? { text } : { fallback: true, error: 'Empty OpenAI response' };
    }

    return { fallback: true };
  } catch (err) {
    return { fallback: true, error: err.message };
  } finally {
    clearTimeout(timeout);
  }
}

function listMacVoices() {
  if (process.platform !== 'darwin') return Promise.resolve([]);
  return new Promise((resolve) => {
    execFile('/usr/bin/say', ['-v', '?'], { timeout: 4000 }, (err, stdout) => {
      if (err || !stdout) return resolve([]);
      const seen = new Set();
      const enVoices = [];
      const otherVoices = [];
      for (const line of stdout.split('\n')) {
        const match = line.match(/^(.+?)\s{2,}([a-z]{2}_[A-Z]{2})\s+#/);
        if (!match) continue;
        const name = match[1].trim();
        const lang = match[2].trim();
        if (!name || seen.has(name)) continue;
        seen.add(name);
        const item = { name, lang };
        if (lang.startsWith('en_')) enVoices.push(item);
        else otherVoices.push(item);
      }
      const isEnhanced = (n) => /\((Premium|Enhanced)\)|\bSiri\b/i.test(n);
      enVoices.sort((a, b) => Number(isEnhanced(b.name)) - Number(isEnhanced(a.name)));
      resolve([...enVoices, ...otherVoices]);
    });
  });
}

function sendTtsSpeaking(isSpeaking) {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.webContents.send('tts:speaking', Boolean(isSpeaking));
  }
}

function stopMacSpeech() {
  if (activeSayProcess) {
    try {
      activeSayProcess.kill('SIGTERM');
    } catch (_) {}
    activeSayProcess = null;
  }
  sendTtsSpeaking(false);
}

function sanitizeForSpeech(text) {
  return String(text || '')
    .replace(/\[\[.*?\]\]/g, '')
    .replace(/\bps+t\b/gi, 'hey')
    .replace(/\bH2O\b/g, 'water')
    .replace(/[*_`]/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getActiveScreenInfo() {
  if (process.platform !== 'darwin') {
    return Promise.resolve({ appName: '', windowTitle: '', url: '' });
  }
  const script = `
    tell application "System Events"
      set frontApp to name of first application process whose frontmost is true
    end tell
    set winTitle to ""
    set tabUrl to ""
    try
      if frontApp is in {"Brave Browser", "Google Chrome", "Microsoft Edge", "Arc"} then
        tell application frontApp
          set tabUrl to URL of active tab of front window
          set winTitle to title of active tab of front window
        end tell
      else if frontApp is "Safari" then
        tell application "Safari"
          set tabUrl to URL of current tab of front window
          set winTitle to name of current tab of front window
        end tell
      else
        tell application "System Events"
          tell process frontApp
            set winTitle to name of front window
          end tell
        end tell
      end if
    end try
    return frontApp & "|||" & winTitle & "|||" & tabUrl
  `;
  return new Promise((resolve) => {
    execFile('/usr/bin/osascript', ['-e', script], { timeout: 2200 }, (err, stdout) => {
      if (err || !stdout) {
        return resolve({ appName: '', windowTitle: '', url: '' });
      }
      const [appName = '', windowTitle = '', url = ''] = stdout.trim().split('|||');
      resolve({ appName: appName.trim(), windowTitle: windowTitle.trim(), url: url.trim() });
    });
  });
}

function setupIpc() {
  ipcMain.handle('data:load', () => loadDataFromDisk());

  ipcMain.handle('data:saveSettings', (_event, settings) => {
    const ok = saveDataToDisk({ settings });
    applyOverlayWindowSettings(settings);
    syncGlobalShortcuts(settings);
    return ok;
  });

  ipcMain.handle('data:saveStats', (_event, statsByDate) => {
    return saveDataToDisk({ statsByDate });
  });

  ipcMain.handle('data:saveSession', (_event, payload) => {
    return saveDataToDisk({
      timerState: payload?.timerState,
      emotionState: payload?.emotionState,
      chatHistory: Array.isArray(payload?.chatHistory) ? payload.chatHistory.slice(-30) : undefined,
    });
  });

  ipcMain.handle('memory:load', () => loadMemoryFromDisk());
  ipcMain.handle('memory:save', (_event, entries) => saveMemoryToDisk(entries));
  ipcMain.handle('productivity:load', () => loadProductivityFromDisk());
  ipcMain.handle('productivity:save', (_event, payload) => saveProductivityToDisk(payload));

  ipcMain.handle('system:idleTime', () => {
    try {
      return powerMonitor.getSystemIdleTime();
    } catch (_) {
      return 0;
    }
  });

  ipcMain.on('state:broadcast', (_event, state) => {
    if (panelWindow && !panelWindow.isDestroyed()) {
      panelWindow.webContents.send('state:update', state);
    }
  });

  ipcMain.on('camera:previewFrame', (_event, dataUrl) => {
    if (panelWindow && !panelWindow.isDestroyed()) {
      panelWindow.webContents.send('camera:previewFrame', dataUrl);
    }
  });

  ipcMain.on('command:send', (_event, command) => {
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.webContents.send('command:receive', command);
    }
  });

  ipcMain.on('window:openPanel', () => openPanel());
  ipcMain.on('window:toggleOverlay', () => toggleOverlay());
  ipcMain.on('window:resetOverlayPosition', () => resetOverlayPosition());
  ipcMain.on('window:snapOverlayAnchor', (_event, anchor) => snapOverlayToAnchor(anchor));
  ipcMain.on('window:dragOverlay', (_event, phase) => {
    if (phase === 'start') {
      if (!overlayWindow || overlayWindow.isDestroyed()) return;
      if (dragTracker?.timer) clearInterval(dragTracker.timer);
      const startCursor = screen.getCursorScreenPoint();
      const startWin = overlayWindow.getBounds();
      const allDisplays = screen.getAllDisplays();
      const minX = allDisplays.reduce((m, d) => Math.min(m, d.bounds.x), 0);
      const minY = allDisplays.reduce((m, d) => Math.min(m, d.bounds.y), 0);
      const maxX = allDisplays.reduce((m, d) => Math.max(m, d.bounds.x + d.bounds.width), startWin.width) - startWin.width;
      const maxY = allDisplays.reduce((m, d) => Math.max(m, d.bounds.y + d.bounds.height), startWin.height) - startWin.height;
      dragTracker = {
        startCursor,
        startWin,
        moved: false,
        lastX: startWin.x,
        lastY: startWin.y,
        timer: setInterval(() => {
          if (!dragTracker || !overlayWindow || overlayWindow.isDestroyed()) {
            if (dragTracker?.timer) clearInterval(dragTracker.timer);
            dragTracker = null;
            return;
          }
          const cur = screen.getCursorScreenPoint();
          const dx = cur.x - dragTracker.startCursor.x;
          const dy = cur.y - dragTracker.startCursor.y;
          if (!dragTracker.moved && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) {
            dragTracker.moved = true;
          }
          if (dragTracker.moved) {
            const nx = Math.max(minX, Math.min(maxX, Math.round(dragTracker.startWin.x + dx)));
            const ny = Math.max(minY, Math.min(maxY, Math.round(dragTracker.startWin.y + dy)));
            if (nx !== dragTracker.lastX || ny !== dragTracker.lastY) {
              dragTracker.lastX = nx;
              dragTracker.lastY = ny;
              isApplyingOverlayBounds = true;
              overlayWindow.setBounds(
                { x: nx, y: ny, width: dragTracker.startWin.width, height: dragTracker.startWin.height },
                false
              );
            }
          }
        }, 16),
      };
      return;
    }

    if (phase === 'end') {
      const active = dragTracker;
      if (active?.timer) clearInterval(active.timer);
      dragTracker = null;
      if (!active || !overlayWindow || overlayWindow.isDestroyed()) {
        isApplyingOverlayBounds = false;
        return;
      }
      const cur = screen.getCursorScreenPoint();
      const dx = cur.x - active.startCursor.x;
      const dy = cur.y - active.startCursor.y;
      const didMove = active.moved || Math.abs(dx) > 2 || Math.abs(dy) > 2;
      if (!didMove) {
        setTimeout(() => {
          isApplyingOverlayBounds = false;
        }, 60);
        return;
      }
      const rawX = Math.round(active.startWin.x + dx);
      const rawY = Math.round(active.startWin.y + dy);
      const { clampOverlayPosition } = getOverlayBoundsHelper();
      const current = loadDataFromDisk()?.settings || {};
      const clamped = clampOverlayPosition({
        x: rawX,
        y: rawY,
        width: active.startWin.width,
        height: active.startWin.height,
        displays: screen.getAllDisplays(),
        preferredDisplayId: 'auto',
      });
      isApplyingOverlayBounds = true;
      overlayWindow.setBounds(
        { x: clamped.x, y: clamped.y, width: active.startWin.width, height: active.startWin.height },
        false
      );
      setTimeout(() => {
        isApplyingOverlayBounds = false;
      }, 60);
      const nextSettings = {
        ...current,
        overlayX: clamped.x,
        overlayY: clamped.y,
        ...(current.overlayDisplayId && current.overlayDisplayId !== 'auto'
          ? { overlayDisplayId: String(clamped.displayId) }
          : {}),
      };
      saveDataToDisk({ settings: nextSettings });
      overlayWindow.webContents.send('command:receive', { type: 'overlay:positionSynced', x: clamped.x, y: clamped.y });
    }
  });
  ipcMain.on('window:moveOverlay', (_event, payload) => {
    if (!overlayWindow || overlayWindow.isDestroyed()) return;
    const rawX = Math.round(Number(payload?.x));
    const rawY = Math.round(Number(payload?.y));
    if (!Number.isFinite(rawX) || !Number.isFinite(rawY)) return;
    if (payload?.persist) {
      const { clampOverlayPosition } = getOverlayBoundsHelper();
      const b = overlayWindow.getBounds();
      const current = loadDataFromDisk()?.settings || {};
      const clamped = clampOverlayPosition({
        x: rawX,
        y: rawY,
        width: b.width,
        height: b.height,
        displays: screen.getAllDisplays(),
        preferredDisplayId: 'auto',
      });
      isApplyingOverlayBounds = true;
      overlayWindow.setPosition(clamped.x, clamped.y, false);
      setTimeout(() => {
        isApplyingOverlayBounds = false;
      }, 60);
      const nextSettings = { ...current, overlayX: clamped.x, overlayY: clamped.y };
      saveDataToDisk({ settings: nextSettings });
      overlayWindow.webContents.send('command:receive', { type: 'overlay:positionSynced', x: clamped.x, y: clamped.y });
    } else {
      isApplyingOverlayBounds = true;
      overlayWindow.setPosition(rawX, rawY, false);
      setTimeout(() => {
        isApplyingOverlayBounds = false;
      }, 40);
    }
  });
  ipcMain.on('overlay:setPassThrough', (_event, ignore) => {
    overlayPassThrough = Boolean(ignore);
    syncOverlayIgnoreMouse();
  });
  ipcMain.on('overlay:setFocusable', (_event, focusable) => {
    isOverlayFocusable = Boolean(focusable);
    if (!overlayWindow || overlayWindow.isDestroyed()) return;
    if (focusable) {
      if (process.platform === 'darwin') {
        execFile(
          '/usr/bin/osascript',
          ['-e', 'tell application "System Events" to get bundle identifier of first application process whose frontmost is true'],
          { timeout: 1200 },
          (_err, stdout) => {
            const bid = String(stdout || '').trim();
            if (bid && !bid.toLowerCase().includes('electron') && !bid.toLowerCase().includes('studybuddy')) {
              previousExternalBundleId = bid;
            }
            if (overlayWindow && !overlayWindow.isDestroyed()) {
              overlayWindow.setFocusable(true);
              overlayWindow.focus();
            }
          }
        );
      } else {
        overlayWindow.setFocusable(true);
        overlayWindow.focus();
      }
    } else {
      overlayWindow.blur();
      overlayWindow.setFocusable(false);
      if (process.platform === 'darwin' && previousExternalBundleId) {
        const restoreId = previousExternalBundleId;
        previousExternalBundleId = '';
        if (/^[A-Za-z0-9._-]+$/.test(restoreId)) {
          execFile('/usr/bin/osascript', ['-e', `tell application id "${restoreId}" to activate`], { timeout: 1200 }, () => {});
        }
      }
    }
  });
  ipcMain.on('window:setClickThrough', (_event, enabled) => {
    const current = loadDataFromDisk()?.settings || {};
    const nextSettings = { ...current, overlayClickThrough: Boolean(enabled) };
    saveDataToDisk({ settings: nextSettings });
    applyOverlayWindowSettings(nextSettings);
    overlayWindow?.webContents.send('command:receive', {
      type: 'settings:update',
      settings: { overlayClickThrough: Boolean(enabled) },
    });
  });
  ipcMain.handle('displays:list', () => getFormattedDisplays());

  ipcMain.on('notify:os', (_event, payload) => {
    if (!Notification.isSupported()) return;
    const n = new Notification({
      title: payload?.title || 'AI Study Buddy',
      body: payload?.body || '',
      silent: Boolean(payload?.silent),
    });
    n.on('click', () => openPanel());
    n.show();
  });

  ipcMain.handle('ai:chat', async (_event, payload) => {
    return callExternalAI(payload || {});
  });

  ipcMain.handle('tts:voices', () => listMacVoices());

  ipcMain.handle('tts:speak', (_event, payload) => {
    if (process.platform !== 'darwin') return { ok: false };
    const rawText = sanitizeForSpeech(payload?.text);
    if (!rawText) return { ok: true };

    stopMacSpeech();

    const rateWpm = Math.max(110, Math.min(340, Math.round(Number(payload?.rateWpm || 190))));
    const baseVol = Math.max(0.1, Math.min(1, Number(payload?.volume ?? 0.85)));
    const vol = payload?.shout ? Math.min(1, baseVol * 1.15) : baseVol * 0.92;
    const clampedVol = Math.max(0.1, Math.min(1, vol)).toFixed(2);

    const args = ['-r', String(rateWpm)];
    if (payload?.voice) {
      args.push('-v', String(payload.voice));
    }
    args.push(`[[volm ${clampedVol}]] ${rawText}`);

    try {
      const proc = spawn('/usr/bin/say', args, { stdio: 'ignore' });
      activeSayProcess = proc;
      sendTtsSpeaking(true);

      proc.on('close', () => {
        if (activeSayProcess === proc) {
          activeSayProcess = null;
          sendTtsSpeaking(false);
        }
      });
      proc.on('error', () => {
        if (activeSayProcess === proc) {
          activeSayProcess = null;
          sendTtsSpeaking(false);
        }
      });
      return { ok: true };
    } catch (err) {
      sendTtsSpeaking(false);
      return { ok: false, error: err.message };
    }
  });

  ipcMain.on('tts:stop', () => stopMacSpeech());

  ipcMain.handle('tts:synthesize', async (_event, payload) => {
    try {
      const text = sanitizeForSpeech(payload?.text);
      if (!text) return { ok: false };
      return await runTtsWorker('tts', {
        text,
        kokoroVoice: payload?.kokoroVoice,
        speed: payload?.speed,
      });
    } catch (err) {
      return { ok: false, error: err?.message };
    }
  });

  ipcMain.handle('tts:synthesizeArabic', async (_event, payload) => {
    const text = sanitizeForSpeech(payload?.text);
    if (!text) return { ok: false, reason: 'empty_text' };
    const allowedVoices = new Set([
      'ar-JO-TaimNeural',
      'ar-SA-HamedNeural',
      'ar-AE-HamdanNeural',
      'ar-LB-RamiNeural',
      'ar-SY-LaithNeural',
      'ar-EG-ShakirNeural',
    ]);
    const requestedVoice = allowedVoices.has(payload?.edgeVoice) ? payload.edgeVoice : 'ar-JO-TaimNeural';
    const rateNum = Math.max(0.75, Math.min(1.45, Number(payload?.speed || 1.0)));
    const ratePct = Math.round((rateNum - 1.0) * 100);
    const rateStr = `${ratePct >= 0 ? '+' : ''}${ratePct}%`;

    const trySynthesize = async (voiceId) => {
      const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');
      const tts = new MsEdgeTTS();
      try {
        await tts.setMetadata(voiceId, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, {
          wordBoundaryEnabled: true,
        });
        const { audioStream, metadataStream } = tts.toStream(text, { rate: rateStr });
        const chunks = [];
        const metaChunks = [];
        metadataStream?.on('data', (chunk) => metaChunks.push(chunk.toString('utf8')));
        metadataStream?.on('error', () => {});

        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('edge_tts_timeout')), 6500);
          audioStream.on('data', (chunk) => chunks.push(chunk));
          audioStream.on('error', (err) => {
            clearTimeout(timer);
            reject(err);
          });
          audioStream.on('end', () => {
            clearTimeout(timer);
            resolve();
          });
        });

        const buf = Buffer.concat(chunks);
        if (!buf.length) throw new Error('empty_audio');

        const wordBoundaries = [];
        for (const rawMeta of metaChunks) {
          try {
            const parsed = JSON.parse(rawMeta);
            for (const item of parsed?.Metadata || []) {
              if (item?.Type === 'WordBoundary' && item?.Data) {
                wordBoundaries.push({
                  text: item.Data.text?.Text || '',
                  offsetSec: Number(item.Data.Offset || 0) / 1e7,
                  durationSec: Number(item.Data.Duration || 0) / 1e7,
                });
              }
            }
          } catch (_) {}
        }

        return {
          ok: true,
          audioBase64: buf.toString('base64'),
          wordBoundaries,
          timingSource: wordBoundaries.length > 0 ? 'provider' : 'estimated',
          provider: 'edge-neural',
          voice: voiceId,
        };
      } finally {
        try {
          tts.close();
        } catch (_) {}
      }
    };

    try {
      return await trySynthesize(requestedVoice);
    } catch (err) {
      // If Egyptian ar-EG-ShakirNeural drops on Edge upstream, report cleanly for Majed fallback
      return { ok: false, reason: err?.message || 'arabic_tts_unavailable', voice: requestedVoice };
    }
  });

  ipcMain.handle('tts:synthesizeMac', async (_event, payload) => {
    if (process.platform !== 'darwin') return { ok: false, reason: 'unsupported_platform' };
    const rawText = sanitizeForSpeech(payload?.text);
    if (!rawText) return { ok: false, reason: 'empty_text' };
    const rateWpm = Math.max(110, Math.min(340, Math.round(Number(payload?.rateWpm || 190))));
    const tmpFile = path.join(os.tmpdir(), `sb-say-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.wav`);
    const args = ['-r', String(rateWpm)];
    if (payload?.voice) {
      args.push('-v', String(payload.voice));
    }
    args.push('-o', tmpFile, '--file-format=WAVE', '--data-format=LEI16@22050', rawText);
    try {
      await new Promise((resolve, reject) => {
        execFile('/usr/bin/say', args, { timeout: 12000 }, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
      const buf = fs.readFileSync(tmpFile);
      if (!buf.length) return { ok: false, reason: 'empty_audio' };
      return {
        ok: true,
        audioBase64: buf.toString('base64'),
        provider: 'macos-say',
        voice: payload?.voice || '',
      };
    } catch (err) {
      return { ok: false, reason: err?.message || 'say_synth_failed' };
    } finally {
      try {
        if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
      } catch (_) {}
    }
  });

  ipcMain.on('stt:broadcast', (_event, ev) => {
    sendSttEvent(ev);
  });

  ipcMain.handle('stt:transcribe', async (_event, payload) => {
    try {
      stopMacSpeech();
      const samples = payload?.samples !== undefined ? payload.samples : payload;
      const modelSize = payload?.model === 'tiny' ? 'tiny' : 'base';
      let audio;
      if (samples instanceof Float32Array) {
        audio = samples;
      } else if (ArrayBuffer.isView(samples)) {
        audio = new Float32Array(samples.buffer, samples.byteOffset, Math.floor(samples.byteLength / 4));
      } else if (samples instanceof ArrayBuffer) {
        audio = new Float32Array(samples);
      } else if (Array.isArray(samples)) {
        audio = Float32Array.from(samples);
      } else {
        return { ok: false, error: 'Invalid audio buffer' };
      }

      if (!audio || audio.length < 1600) {
        return { ok: true, text: '' };
      }

      const audioPcmBase64 = Buffer.from(audio.buffer, audio.byteOffset, audio.byteLength).toString('base64');
      return await runAiWorker('stt', { audioPcmBase64, modelSize });
    } catch (err) {
      return { ok: false, error: err?.message || 'Local transcription failed' };
    }
  });

  ipcMain.handle('ai:localChat', async (_event, payload) => {
    try {
      return await runAiWorker('chat', {
        messages: payload?.messages || [],
        maxNewTokens: payload?.maxNewTokens || 90,
        localModel: payload?.localModel,
      });
    } catch (err) {
      return { ok: false, error: err?.message };
    }
  });

  ipcMain.handle('ai:classifyIntent', async (_event, payload) => {
    try {
      return await runAiWorker('classify_intent', {
        text: payload?.text || '',
        timerSnapshot: payload?.timerSnapshot || {},
        localModel: payload?.localModel,
      });
    } catch (err) {
      return { ok: false, error: err?.message };
    }
  });

  ipcMain.on('app:quit', () => {
    app.isQuitting = true;
    app.quit();
  });

  ipcMain.handle('screen:active', () => getActiveScreenInfo());

  ipcMain.handle('permissions:status', () => {
    if (process.platform !== 'darwin') {
      return { screenRecording: 'granted', accessibility: true, camera: 'granted', microphone: 'granted' };
    }
    let screenRecording = 'unknown';
    try {
      screenRecording = systemPreferences.getMediaAccessStatus('screen');
    } catch (_) {}
    let accessibility = false;
    try {
      accessibility = Boolean(systemPreferences.isTrustedAccessibilityClient(false));
    } catch (_) {}
    return {
      screenRecording,
      accessibility,
      camera: systemPreferences.getMediaAccessStatus('camera'),
      microphone: systemPreferences.getMediaAccessStatus('microphone'),
    };
  });

  ipcMain.handle('screen:captureMeta', async () => {
    const cur = loadDataFromDisk()?.settings || {};
    if (cur.screenshotAnalysisEnabled !== true || cur.monitoringPaused) {
      return { ok: false, reason: 'screenshot_analysis_disabled' };
    }
    if (process.platform === 'darwin' && systemPreferences.getMediaAccessStatus('screen') !== 'granted') {
      return { ok: false, reason: 'screen_recording_denied' };
    }
    try {
      const sources = await desktopCapturer.getSources({
        types: ['window'],
        thumbnailSize: { width: 320, height: 180 },
      });
      const titles = sources.slice(0, 6).map((s) => s.name).filter(Boolean);
      return { ok: true, windowTitles: titles };
    } catch (err) {
      return { ok: false, reason: err?.message || 'capture_failed' };
    }
  });

  ipcMain.handle('browser:control', async (_event, payload) => {
    const savedSettings = loadDataFromDisk()?.settings || {};
    const validator = interventionMod?.validateBrowserAction;
    if (!validator) return { ok: false, reason: 'validator_unavailable' };
    const check = validator(payload, savedSettings);
    if (!check.valid) {
      return { ok: false, reason: check.reason };
    }
    if (process.platform !== 'darwin') {
      return { ok: false, reason: 'unsupported_platform' };
    }

    const esc = (s) => String(s || '').replace(/[\r\n]/g, ' ').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const act = check.action;

    if (act.type === 'focus_study_app') {
      const safeApp = esc(act.appName);
      const script = `if application "${safeApp}" is running then\ntell application "${safeApp}" to activate\nreturn "FOCUSED"\nend if\nreturn "NOT_RUNNING"`;
      return new Promise((resolve) => {
        execFile('/usr/bin/osascript', ['-e', script], { timeout: 2000 }, (err, stdout) => {
          if (err) return resolve({ ok: false, reason: err.message });
          resolve({ ok: stdout.trim() === 'FOCUSED', status: stdout.trim() });
        });
      });
    }

    const safeBrowser = esc(act.appName);
    const safeUrl = esc(act.url);
    let script = '';

    if (act.type === 'close_tab') {
      if (act.appName === 'Safari') {
        script = `
          if application "Safari" is not running then return "NOT_RUNNING"
          tell application "Safari"
            repeat with w in windows
              try
                set matchingTabs to (every tab of w whose URL is "${safeUrl}")
                if (count of matchingTabs) > 0 then
                  close item 1 of matchingTabs
                  return "CLOSED"
                end if
              end try
            end repeat
          end tell
          return "NOT_FOUND"
        `;
      } else {
        script = `
          if application "${safeBrowser}" is not running then return "NOT_RUNNING"
          tell application "${safeBrowser}"
            repeat with w in windows
              try
                set matchingTabs to (every tab of w whose URL is "${safeUrl}")
                if (count of matchingTabs) > 0 then
                  close item 1 of matchingTabs
                  return "CLOSED"
                end if
              end try
            end repeat
          end tell
          return "NOT_FOUND"
        `;
      }
    } else if (act.type === 'close_window') {
      script = `
        if application "${safeBrowser}" is not running then return "NOT_RUNNING"
        tell application "${safeBrowser}"
          if (count of windows) > 0 then
            set w to front window
            if (count of tabs of w) <= 1 then
              set tabUrl to URL of active tab of w
              if tabUrl is "${safeUrl}" then
                close w
                return "CLOSED_WINDOW"
              end if
            end if
          end if
        end tell
        return "SKIPPED"
      `;
    }

    return new Promise((resolve) => {
      execFile('/usr/bin/osascript', ['-e', script], { timeout: 2500 }, (err, stdout) => {
        if (err) return resolve({ ok: false, reason: err.message });
        const out = stdout.trim();
        resolve({ ok: out === 'CLOSED' || out === 'CLOSED_WINDOW', status: out });
      });
    });
  });

  ipcMain.handle('media:status', () => {
    if (process.platform !== 'darwin') return { camera: 'granted', microphone: 'granted' };
    return {
      camera: systemPreferences.getMediaAccessStatus('camera'),
      microphone: systemPreferences.getMediaAccessStatus('microphone'),
    };
  });

  ipcMain.handle('media:requestMic', async () => {
    if (process.platform !== 'darwin' || !systemPreferences.askForMediaAccess) {
      return { camera: 'granted', microphone: 'granted' };
    }
    try {
      await systemPreferences.askForMediaAccess('microphone');
    } catch (_) {}
    return {
      camera: systemPreferences.getMediaAccessStatus('camera'),
      microphone: systemPreferences.getMediaAccessStatus('microphone'),
    };
  });

  ipcMain.on('media:openPrivacy', (_event, kind) => {
    const map = {
      microphone: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone',
      speech: 'x-apple.systempreferences:com.apple.preference.security?Privacy_SpeechRecognition',
      camera: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Camera',
      screen: 'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture',
      accessibility: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility',
    };
    const url = map[kind] || map.microphone;
    shell.openExternal(url).catch(() => {});
  });
}

function sendSttEvent(ev) {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.webContents.send('stt:event', ev);
  }
  if (panelWindow && !panelWindow.isDestroyed()) {
    panelWindow.webContents.send('stt:event', ev);
  }
}

function forkNativeWorker() {
  // Isolate onnxruntime-node in an ELECTRON_RUN_AS_NODE child process to prevent V8 Worker HandleScope SIGABRT
  return fork(path.join(__dirname, 'native', 'ai-worker.js'), [], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      SB_CACHE_DIR: path.join(app.getPath('userData'), 'whisper-cache'),
    },
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
  });
}

function getAiWorker() {
  if (!aiWorker) {
    aiWorker = forkNativeWorker();
    aiWorker.on('message', (msg) => {
      if (msg?.type === 'stt_event') {
        sendSttEvent(msg.event);
        return;
      }
      if (msg?.type === 'chat_status') {
        if (overlayWindow && !overlayWindow.isDestroyed()) overlayWindow.webContents.send('chat:status', msg.state);
        if (panelWindow && !panelWindow.isDestroyed()) panelWindow.webContents.send('chat:status', msg.state);
        return;
      }
      if (msg?.type === 'chat_stream') {
        if (overlayWindow && !overlayWindow.isDestroyed()) overlayWindow.webContents.send('chat:stream', msg);
        if (panelWindow && !panelWindow.isDestroyed()) panelWindow.webContents.send('chat:stream', msg);
        return;
      }
      const pending = workerPending.get(msg?.id);
      if (pending) {
        workerPending.delete(msg.id);
        pending.resolve(msg);
      }
    });
    aiWorker.on('error', (err) => {
      for (const pending of workerPending.values()) {
        pending.resolve({ ok: false, error: err?.message || 'Worker error' });
      }
      workerPending.clear();
      aiWorker = null;
    });
    aiWorker.on('exit', () => {
      for (const pending of workerPending.values()) {
        pending.resolve({ ok: false, error: 'Worker exited' });
      }
      workerPending.clear();
      aiWorker = null;
    });
  }
  return aiWorker;
}

function runAiWorker(action, payload) {
  return new Promise((resolve) => {
    const id = ++workerReqId;
    workerPending.set(id, { resolve });
    try {
      getAiWorker().send({ id, action, payload });
    } catch (err) {
      workerPending.delete(id);
      resolve({ ok: false, error: err?.message });
    }
  });
}

function getTtsWorker() {
  if (!ttsWorker) {
    ttsWorker = forkNativeWorker();
    ttsWorker.on('message', (msg) => {
      if (msg?.type) return;
      if (msg?.audioPcmBase64) {
        const b = Buffer.from(msg.audioPcmBase64, 'base64');
        msg.audio = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
        delete msg.audioPcmBase64;
      }
      const pending = ttsWorkerPending.get(msg?.id);
      if (pending) {
        ttsWorkerPending.delete(msg.id);
        pending.resolve(msg);
      }
    });
    ttsWorker.on('error', (err) => {
      for (const pending of ttsWorkerPending.values()) {
        pending.resolve({ ok: false, error: err?.message || 'TTS worker error' });
      }
      ttsWorkerPending.clear();
      ttsWorker = null;
    });
    ttsWorker.on('exit', () => {
      for (const pending of ttsWorkerPending.values()) {
        pending.resolve({ ok: false, error: 'TTS worker exited' });
      }
      ttsWorkerPending.clear();
      ttsWorker = null;
    });
  }
  return ttsWorker;
}

function runTtsWorker(action, payload) {
  return new Promise((resolve) => {
    const id = ++ttsWorkerReqId;
    ttsWorkerPending.set(id, { resolve });
    try {
      getTtsWorker().send({ id, action, payload });
    } catch (err) {
      ttsWorkerPending.delete(id);
      resolve({ ok: false, error: err?.message });
    }
  });
}

function stopAiWorker() {
  if (aiWorker) {
    try {
      aiWorker.kill();
    } catch (_) {}
    aiWorker = null;
  }
  if (ttsWorker) {
    try {
      ttsWorker.kill();
    } catch (_) {}
    ttsWorker = null;
  }
}

function handleDisplayChange() {
  const latest = loadDataFromDisk()?.settings || {};
  applyOverlayWindowSettings(latest);
  if (panelWindow && !panelWindow.isDestroyed()) {
    panelWindow.webContents.send('displays:changed', getFormattedDisplays());
  }
}

function syncGlobalShortcuts(settings = {}) {
  globalShortcut.unregisterAll();
  if (settings.globalShortcutsEnabled === false) return;
  try {
    globalShortcut.register('Control+Alt+B', () => {
      if (overlayWindow && !overlayWindow.isDestroyed()) {
        overlayWindow.webContents.send('command:receive', { type: 'stt:toggle' });
      }
    });
    globalShortcut.register('Control+Alt+H', () => toggleOverlay());
    globalShortcut.register('Control+Alt+K', () => toggleClickThrough());
  } catch (err) {
    console.warn('Global shortcut registration failed:', err);
  }
}

app.whenReady().then(async () => {
  overlayBoundsMod = await import('./shared/overlay-bounds.mjs');
  interventionMod = await import('./shared/intervention-engine.mjs');

  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    const allowed = permission === 'media' || permission === 'notifications';
    callback(allowed);
  });

  if (process.platform === 'darwin' && systemPreferences.askForMediaAccess) {
    try {
      await systemPreferences.askForMediaAccess('camera');
      await systemPreferences.askForMediaAccess('microphone');
    } catch (err) {
      console.warn('Media permission request error:', err);
    }
  }

  setupIpc();
  if (process.platform === 'darwin' && app.dock) {
    app.dock.setIcon(createAppIcon(128));
    app.dock.show();
  }
  const initialSettings = loadDataFromDisk()?.settings || {};
  setupAppMenu();
  createOverlayWindow(initialSettings);
  createPanelWindow();
  if (!process.argv.includes('--hidden')) {
    panelWindow.once('ready-to-show', () => openPanel());
  }
  createTray();

  screen.on('display-added', handleDisplayChange);
  screen.on('display-removed', handleDisplayChange);
  screen.on('display-metrics-changed', handleDisplayChange);

  // Pre-warm the local Qwen chat brain and Kokoro TTS in parallel workers
  const savedSettings = initialSettings;
  if ((savedSettings.aiProvider || 'builtin') === 'builtin') {
    setTimeout(() => runAiWorker('warmup_chat', { localModel: savedSettings.localModel }).catch(() => {}), 1500);
  }
  if ((savedSettings.ttsEngine || 'auto') !== 'say' && !savedSettings.voiceName) {
    setTimeout(() => runTtsWorker('warmup_tts', {}).catch(() => {}), 2500);
  }

  syncGlobalShortcuts(initialSettings);

  app.on('activate', () => {
    if (!isOverlayFocusable) {
      openPanel();
    }
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  screen.removeListener('display-added', handleDisplayChange);
  screen.removeListener('display-removed', handleDisplayChange);
  screen.removeListener('display-metrics-changed', handleDisplayChange);
});

app.on('before-quit', () => {
  app.isQuitting = true;
  stopMacSpeech();
  stopAiWorker();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
