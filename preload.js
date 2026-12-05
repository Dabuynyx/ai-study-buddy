const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('studyBuddy', {
  loadData: () => ipcRenderer.invoke('data:load'),
  saveSettings: (settings) => ipcRenderer.invoke('data:saveSettings', settings),
  saveStats: (statsByDate) => ipcRenderer.invoke('data:saveStats', statsByDate),
  saveSession: (session) => ipcRenderer.invoke('data:saveSession', session),
  loadMemory: () => ipcRenderer.invoke('memory:load'),
  saveMemory: (entries) => ipcRenderer.invoke('memory:save', entries),
  loadProductivity: () => ipcRenderer.invoke('productivity:load'),
  saveProductivity: (payload) => ipcRenderer.invoke('productivity:save', payload),

  broadcastState: (state) => ipcRenderer.send('state:broadcast', state),
  onStateUpdate: (callback) => {
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('state:update', handler);
    return () => ipcRenderer.removeListener('state:update', handler);
  },

  sendPreviewFrame: (dataUrl) => ipcRenderer.send('camera:previewFrame', dataUrl),
  onPreviewFrame: (callback) => {
    const handler = (_event, dataUrl) => callback(dataUrl);
    ipcRenderer.on('camera:previewFrame', handler);
    return () => ipcRenderer.removeListener('camera:previewFrame', handler);
  },

  sendCommand: (command) => ipcRenderer.send('command:send', command),
  onCommand: (callback) => {
    const handler = (_event, command) => callback(command);
    ipcRenderer.on('command:receive', handler);
    return () => ipcRenderer.removeListener('command:receive', handler);
  },

  openPanel: () => ipcRenderer.send('window:openPanel'),
  toggleOverlay: () => ipcRenderer.send('window:toggleOverlay'),
  resetOverlayPosition: () => ipcRenderer.send('window:resetOverlayPosition'),
  snapOverlayAnchor: (anchor) => ipcRenderer.send('window:snapOverlayAnchor', anchor),
  setClickThrough: (enabled) => ipcRenderer.send('window:setClickThrough', enabled),
  setOverlayPassThrough: (ignore) => ipcRenderer.send('overlay:setPassThrough', Boolean(ignore)),
  setOverlayFocusable: (focusable) => ipcRenderer.send('overlay:setFocusable', Boolean(focusable)),
  moveOverlay: (x, y, persist = false) => ipcRenderer.send('window:moveOverlay', { x, y, persist }),
  dragOverlay: (phase) => ipcRenderer.send('window:dragOverlay', phase),
  getDisplays: () => ipcRenderer.invoke('displays:list'),
  onDisplaysChanged: (callback) => {
    const handler = (_event, displays) => callback(displays);
    ipcRenderer.on('displays:changed', handler);
    return () => ipcRenderer.removeListener('displays:changed', handler);
  },
  quitApp: () => ipcRenderer.send('app:quit'),
  notifyOS: (payload) => ipcRenderer.send('notify:os', payload),
  aiChat: (payload) => ipcRenderer.invoke('ai:chat', payload),
  aiLocalChat: (payload) => ipcRenderer.invoke('ai:localChat', payload),
  aiClassifyIntent: (payload) => ipcRenderer.invoke('ai:classifyIntent', payload),
  onChatStatus: (callback) => {
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('chat:status', handler);
    return () => ipcRenderer.removeListener('chat:status', handler);
  },
  onChatStream: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('chat:stream', handler);
    return () => ipcRenderer.removeListener('chat:stream', handler);
  },

  ttsVoices: () => ipcRenderer.invoke('tts:voices'),
  ttsSynthesize: (payload) => ipcRenderer.invoke('tts:synthesize', payload),
  ttsSynthesizeArabic: (payload) => ipcRenderer.invoke('tts:synthesizeArabic', payload),
  ttsSynthesizeMac: (payload) => ipcRenderer.invoke('tts:synthesizeMac', payload),
  ttsSpeak: (payload) => ipcRenderer.invoke('tts:speak', payload),
  ttsStop: () => ipcRenderer.send('tts:stop'),
  onTtsSpeaking: (callback) => {
    const handler = (_event, isSpeaking) => callback(isSpeaking);
    ipcRenderer.on('tts:speaking', handler);
    return () => ipcRenderer.removeListener('tts:speaking', handler);
  },

  sttTranscribe: (samples, model) => ipcRenderer.invoke('stt:transcribe', { samples, model }),
  sttBroadcast: (ev) => ipcRenderer.send('stt:broadcast', ev),
  onSttEvent: (callback) => {
    const handler = (_event, ev) => callback(ev);
    ipcRenderer.on('stt:event', handler);
    return () => ipcRenderer.removeListener('stt:event', handler);
  },

  getSystemIdle: () => ipcRenderer.invoke('system:idleTime'),
  getActiveScreen: () => ipcRenderer.invoke('screen:active'),
  captureScreenMeta: () => ipcRenderer.invoke('screen:captureMeta'),
  getPermissionsStatus: () => ipcRenderer.invoke('permissions:status'),
  controlBrowser: (action) => ipcRenderer.invoke('browser:control', action),
  mediaStatus: () => ipcRenderer.invoke('media:status'),
  requestMic: () => ipcRenderer.invoke('media:requestMic'),
  openPrivacy: (kind) => ipcRenderer.send('media:openPrivacy', kind),
});
