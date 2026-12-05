import { PERSONALITIES, getPersonality } from '../shared/personality.mjs';
import { DEFAULT_SETTINGS } from '../shared/defaults.mjs';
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
  resolveVoiceForSettings,
  clampVoicePitch,
  clampVoiceSpeed,
} from '../shared/voice-catalog.mjs';
import { CharacterSVG } from './character-svg.js';

// Tabs
const TAB_TITLES = {
  session: 'Dashboard',
  studio: 'Companion Studio',
  chat: 'Talk to Buddy',
  settings: 'Settings',
};
const tabBtns = document.querySelectorAll('.tab-btn');
const tabPanels = document.querySelectorAll('.tab-panel');
const topbarViewTitle = document.getElementById('topbar-view-title');
tabBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    tabBtns.forEach((b) => {
      b.classList.remove('active');
      b.setAttribute('aria-selected', 'false');
    });
    tabPanels.forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    btn.setAttribute('aria-selected', 'true');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    if (topbarViewTitle) topbarViewTitle.textContent = TAB_TITLES[btn.dataset.tab] || 'Study Buddy';
  });
});

// Settings Category Filter
const settingsFilterBtns = document.querySelectorAll('#settings-filter-bar button');
const settingsSections = document.querySelectorAll('.settings-section');
settingsFilterBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    settingsFilterBtns.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const cat = btn.dataset.scat || 'all';
    settingsSections.forEach((sec) => {
      sec.classList.toggle('hidden', cat !== 'all' && sec.dataset.cat !== cat);
    });
  });
});

// Elements
const brandDot = document.getElementById('brand-dot');
const topSubtitle = document.getElementById('topbar-subtitle');
const topToggleBuddy = document.getElementById('top-toggle-buddy');
const topToggleClickThrough = document.getElementById('top-toggle-clickthrough');
const topToggleCam = document.getElementById('top-toggle-cam');
const topToggleMute = document.getElementById('top-toggle-mute');
const topQuitApp = document.getElementById('top-quit-app');
const setTheme = document.getElementById('set-theme');
const setShortcutsEnabled = document.getElementById('set-shortcuts-enabled');
const setOverlayCompact = document.getElementById('set-overlay-compact');
const setToolbarCollapsed = document.getElementById('set-toolbar-collapsed');
const setOverlayAnchor = document.getElementById('set-overlay-anchor');

const modePills = document.querySelectorAll('.mode-pill');
const customDurations = document.getElementById('custom-durations');
const inpStudyMin = document.getElementById('inp-study-min');
const inpBreakMin = document.getElementById('inp-break-min');

const ringProgress = document.getElementById('ring-progress');
const timerPhaseBadge = document.getElementById('timer-phase-badge');
const timerClock = document.getElementById('timer-clock');
const timerStatusText = document.getElementById('timer-status-text');
const btnStartResume = document.getElementById('btn-start-resume');
const btnPause = document.getElementById('btn-pause');
const btnReset = document.getElementById('btn-reset');
const btnSkip = document.getElementById('btn-skip');

const inpDailyGoal = document.getElementById('inp-daily-goal');
const goalProgressLabel = document.getElementById('goal-progress-label');
const goalPctLabel = document.getElementById('goal-pct-label');
const goalProgressFill = document.getElementById('goal-progress-fill');
const kpiStudied = document.getElementById('kpi-studied');
const kpiSessions = document.getElementById('kpi-sessions');
const kpiFocus = document.getElementById('kpi-focus');
const kpiStreak = document.getElementById('kpi-streak');

const attStatePill = document.getElementById('att-state-pill');
const focusConfPill = document.getElementById('focus-conf-pill');
const buddyFeelingPill = document.getElementById('buddy-feeling-pill');
const camStatusText = document.getElementById('cam-status-text');
const screenStatusText = document.getElementById('screen-status-text');
const poseAngleText = document.getElementById('pose-angle-text');
const feelPride = document.getElementById('feel-pride');
const feelExcite = document.getElementById('feel-excite');
const feelConcern = document.getElementById('feel-concern');
const feelFrust = document.getElementById('feel-frust');
const calStatusText = document.getElementById('cal-status-text');
const escLevelText = document.getElementById('esc-level-text');
const escSteps = document.querySelectorAll('.esc-step');
const poseDot = document.getElementById('pose-dot');
const btnAck = document.getElementById('btn-acknowledge');
const btnTogglePreview = document.getElementById('btn-toggle-preview');
const previewBox = document.getElementById('preview-box');
const previewImg = document.getElementById('preview-img');

const chatLog = document.getElementById('chat-log');
const chatAiBadge = document.getElementById('chat-ai-badge');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const btnMic = document.getElementById('btn-mic');
const micPermBadge = document.getElementById('mic-perm-badge');
const btnReqMic = document.getElementById('btn-req-mic');
const btnOpenPrivacy = document.getElementById('btn-open-privacy');

const personalityCards = document.getElementById('personality-cards');
const setVolume = document.getElementById('set-volume');
const valVolume = document.getElementById('val-volume');
const setIntensity = document.getElementById('set-intensity');
const valIntensity = document.getElementById('val-intensity');
const setEncouragement = document.getElementById('set-encouragement');
const valEncouragement = document.getElementById('val-encouragement');
const setCheckin = document.getElementById('set-checkin');
const valCheckin = document.getElementById('val-checkin');
const setRate = document.getElementById('set-rate');
const valRate = document.getElementById('val-rate');
const setTtsEngine = document.getElementById('set-tts-engine');
const setSttModel = document.getElementById('set-stt-model');
const setVoice = document.getElementById('set-voice');
const btnTestVoice = document.getElementById('btn-test-voice');
const setSfx = document.getElementById('set-sfx');
const setOsNotif = document.getElementById('set-os-notif');
const setQuietEnabled = document.getElementById('set-quiet-enabled');
const setQuietStart = document.getElementById('set-quiet-start');
const setQuietEnd = document.getElementById('set-quiet-end');

const setCamEnabled = document.getElementById('set-cam-enabled');
const pauseWhenAwayBtns = document.querySelectorAll('.btn-pause-when-away-toggle');
const setReadingDown = document.getElementById('set-reading-down');

function syncPauseWhenAwayButtons(enabled) {
  pauseWhenAwayBtns.forEach((btn) => {
    const isDash = btn.id === 'dash-pause-when-away';
    btn.textContent = isDash
      ? `If Unpresent, Off the Timer: ${enabled ? 'On' : 'Off'}`
      : enabled
        ? 'On (Auto-Pause)'
        : 'Off';
    btn.className = `${enabled ? 'btn primary' : 'btn ghost'} btn-pause-when-away-toggle`;
    btn.setAttribute('aria-pressed', String(enabled));
  });
}
const setDetectObjects = document.getElementById('set-detect-objects');
const setScreenMonitor = document.getElementById('set-screen-monitor');
const setBlockedSites = document.getElementById('set-blocked-sites');
const setAllowedKeywords = document.getElementById('set-allowed-keywords');
const setCamSens = document.getElementById('set-cam-sens');
const valCamSens = document.getElementById('val-cam-sens');
const setGrace = document.getElementById('set-grace');
const setL1 = document.getElementById('set-l1');
const setL2 = document.getElementById('set-l2');
const setL3 = document.getElementById('set-l3');
const setL4 = document.getElementById('set-l4');

const setAiProvider = document.getElementById('set-ai-provider');
const setLocalModel = document.getElementById('set-local-model');
const setOllamaUrl = document.getElementById('set-ollama-url');
const setAiKey = document.getElementById('set-ai-key');
const setAiModel = document.getElementById('set-ai-model');

const memoryListEl = document.getElementById('memory-list');
const memorySummaryEl = document.getElementById('memory-summary-text');
const btnClearMemories = document.getElementById('btn-clear-memories');

const setFloatingEnabled = document.getElementById('set-floating-enabled');
const setAlwaysOnTop = document.getElementById('set-always-on-top');
const setAllSpaces = document.getElementById('set-all-spaces');
const setClickThrough = document.getElementById('set-click-through');
const setToolbarVisible = document.getElementById('set-toolbar-visible');
const setToolbarPos = document.getElementById('set-toolbar-pos');
const setOverlayDisplay = document.getElementById('set-overlay-display');
const setOverlayScale = document.getElementById('set-overlay-scale');
const valOverlayScale = document.getElementById('val-overlay-scale');
const setOverlayOpacity = document.getElementById('set-overlay-opacity');
const valOverlayOpacity = document.getElementById('val-overlay-opacity');
const btnResetPos = document.getElementById('btn-reset-pos');

// Phase 5 Productivity & Active Distraction Control DOM
const monitoringPill = document.getElementById('monitoring-pill');
const btnPauseMonitoring = document.getElementById('btn-pause-monitoring');
const prodSummaryText = document.getElementById('prod-summary-text');
const permScreenBadge = document.getElementById('perm-screen-badge');
const btnOpenScreenPrivacy = document.getElementById('btn-open-screen-privacy');
const setProdPause = document.getElementById('set-prod-pause');
const setScreenshotAnalysis = document.getElementById('set-screenshot-analysis');
const setIntSens = document.getElementById('set-int-sens');
const valIntSens = document.getElementById('val-int-sens');
const setIntCooldown = document.getElementById('set-int-cooldown');
const valIntCooldown = document.getElementById('val-int-cooldown');
const setExcludedApps = document.getElementById('set-excluded-apps');
const setExcludedSites = document.getElementById('set-excluded-sites');
const btnClearProductivity = document.getElementById('btn-clear-productivity');

const permAccBadge = document.getElementById('perm-acc-badge');
const btnOpenAccPrivacy = document.getElementById('btn-open-acc-privacy');
const setActiveControl = document.getElementById('set-active-control');
const setIntMode = document.getElementById('set-int-mode');
const setAllowTabClose = document.getElementById('set-allow-tab-close');
const setAllowWinClose = document.getElementById('set-allow-win-close');
const setAllowMouse = document.getElementById('set-allow-mouse');
const setAllowAutoInt = document.getElementById('set-allow-auto-int');
const setIntDelay = document.getElementById('set-int-delay');
const valIntDelay = document.getElementById('val-int-delay');
const setIntConf = document.getElementById('set-int-conf');
const valIntConf = document.getElementById('val-int-conf');
const btnTestIntervention = document.getElementById('btn-test-intervention');
const btnOverrideIntervention = document.getElementById('btn-override-intervention');
const interventionLogList = document.getElementById('intervention-log-list');

// Phase 4 Studio DOM
const studioPreviewMount = document.getElementById('studio-preview-mount');
const studioCharName = document.getElementById('studio-char-name');
const studioCharRole = document.getElementById('studio-char-role');
const studioVoiceSummary = document.getElementById('studio-voice-summary');
const studioMoodBtns = document.querySelectorAll('#studio-mood-row button');
const btnReplayIntro = document.getElementById('btn-replay-intro');
const btnSkipIntro = document.getElementById('btn-skip-intro');
const setIntroMuted = document.getElementById('set-intro-muted');
const btnStudioRandomize = document.getElementById('btn-studio-randomize');
const btnStudioReset = document.getElementById('btn-studio-reset');
const setLangMode = document.getElementById('set-lang-mode');
const setArabicDialect = document.getElementById('set-arabic-dialect');
const setArabicEngine = document.getElementById('set-arabic-engine');
const presetSaveForm = document.getElementById('preset-save-form');
const inpPresetName = document.getElementById('inp-preset-name');
const studioSubtabs = document.querySelectorAll('.studio-subtab');
const studioSubpanels = document.querySelectorAll('.studio-subpanel');
const studioCharGrid = document.getElementById('studio-char-grid');
const studioPresetsList = document.getElementById('studio-presets-list');
const studioCustomizerGroups = document.getElementById('studio-customizer-groups');
const voiceGenderFilter = document.querySelectorAll('#voice-gender-filter button');
const setStudioSpeed = document.getElementById('set-studio-speed');
const valStudioSpeed = document.getElementById('val-studio-speed');
const setStudioPitch = document.getElementById('set-studio-pitch');
const valStudioPitch = document.getElementById('val-studio-pitch');
const studioVoiceGrid = document.getElementById('studio-voice-grid');
const studioPersonalityCards = document.getElementById('studio-personality-cards');
const setCustomPersonality = document.getElementById('set-custom-personality');

const studioPreview = studioPreviewMount ? new CharacterSVG(studioPreviewMount) : null;
let activeVoiceFilter = 'all';
let editingPresetId = null;
let lastStudioSig = '';
let lastBroadcastSpeaking = false;

function animateStudioIntro(charDef, speaking = true) {
  if (!studioPreview) return;
  studioPreview.setMood(charDef?.greetingMood || 'happy');
  if (!speaking) {
    studioPreview.setSpeaking(false);
  }
}

let currentState = null;
let previewEnabled = false;
let renderedChatIds = '';
let renderedMemorySig = '';
let editingMemoryId = null;
let settingsHydrated = false;

function sendCmd(type, payload = {}) {
  window.studyBuddy.sendCommand({ type, ...payload });
}

function updateSettings(partial) {
  sendCmd('settings:update', { settings: partial });
}

function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function renderPersonalityCards(activeId) {
  [personalityCards, studioPersonalityCards].forEach((container) => {
    if (!container) return;
    container.innerHTML = '';
    Object.values(PERSONALITIES).forEach((p) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `p-card ${p.id === activeId ? 'active' : ''}`;
      card.style.setProperty('--p-color', p.accentColor);
      card.innerHTML = `<h4>${p.name}</h4><p>${p.tagline}</p>`;
      card.addEventListener('click', () => {
        updateSettings({ personality: p.id });
        sendCmd('demo:reaction', { kind: 'praise' });
      });
      container.appendChild(card);
    });
  });
}

async function populateVoices(selectedVoice) {
  let voices = [];
  if (window.studyBuddy?.ttsVoices) {
    voices = await window.studyBuddy.ttsVoices();
  }
  if (!voices.length && window.speechSynthesis) {
    voices = (window.speechSynthesis.getVoices() || []).map((v) => ({ name: v.name, lang: v.lang }));
  }
  setVoice.innerHTML = '<option value="">Auto (Match Personality)</option>';
  voices.forEach((v) => {
    const opt = document.createElement('option');
    opt.value = v.name;
    opt.textContent = `${v.name} (${v.lang})`;
    if (v.name === selectedVoice) opt.selected = true;
    setVoice.appendChild(opt);
  });
}

if (window.speechSynthesis) {
  window.speechSynthesis.onvoiceschanged = () => {
    populateVoices(currentState?.settings?.voiceName || '');
  };
}

function hydrateSettingsInputs(s) {
  inpStudyMin.value = s.studyMinutes;
  inpBreakMin.value = s.breakMinutes;
  inpDailyGoal.value = s.dailyGoalMinutes;

  setVolume.value = s.volume;
  valVolume.textContent = `${Math.round(s.volume * 100)}%`;
  setIntensity.value = s.intensity;
  valIntensity.textContent = s.intensity;
  setEncouragement.value = s.encouragement;
  valEncouragement.textContent = s.encouragement;
  setCheckin.value = s.checkInIntervalMin;
  valCheckin.textContent = s.checkInIntervalMin === 0 ? 'Off' : `${s.checkInIntervalMin}m`;
  setRate.value = s.speechRate;
  valRate.textContent = `${Number(s.speechRate).toFixed(2)}x`;
  setTtsEngine.value = s.ttsEngine || 'auto';
  setSttModel.value = s.sttModel || 'base';

  populateVoices(s.voiceName);

  setSfx.checked = s.sfxEnabled;
  setOsNotif.checked = s.osNotifications;
  setQuietEnabled.checked = s.quietHoursEnabled;
  setQuietStart.value = s.quietHoursStart;
  setQuietEnd.value = s.quietHoursEnd;

  setCamEnabled.checked = s.cameraEnabled;
  syncPauseWhenAwayButtons(Boolean(s.pauseTimerWhenAway));
  setReadingDown.checked = s.allowReadingDown;
  setDetectObjects.checked = s.detectDistractingObjects !== false;
  setScreenMonitor.checked = s.screenMonitorEnabled !== false;
  setBlockedSites.value = s.customBlockedSites || '';
  setAllowedKeywords.value = s.customAllowedKeywords || '';
  setCamSens.value = s.cameraSensitivity;
  valCamSens.textContent = s.cameraSensitivity;
  setGrace.value = s.gracePeriodSec;
  setL1.value = s.level1Sec;
  setL2.value = s.level2Sec;
  setL3.value = s.level3Sec;
  setL4.value = s.level4Sec;

  setAiProvider.value = s.aiProvider;
  setLocalModel.value = s.localModel || 'onnx-community/Qwen2.5-0.5B-Instruct';
  setOllamaUrl.value = s.ollamaUrl || 'http://127.0.0.1:11434';
  setAiKey.value = s.aiApiKey;
  setAiModel.value = s.aiModel;

  if (setTheme && document.activeElement !== setTheme) setTheme.value = s.theme || 'dark';
  if (setShortcutsEnabled) setShortcutsEnabled.checked = s.globalShortcutsEnabled !== false;
  if (setOverlayCompact) setOverlayCompact.checked = Boolean(s.overlayCompact);
  if (setToolbarCollapsed) setToolbarCollapsed.checked = Boolean(s.toolbarCollapsed);
  if (setOverlayAnchor && document.activeElement !== setOverlayAnchor) setOverlayAnchor.value = s.overlayAnchor || 'bottom-right';
  applyPanelTheme(s.theme || 'dark');

  setFloatingEnabled.checked = s.floatingEnabled !== false;
  setAlwaysOnTop.checked = s.overlayAlwaysOnTop !== false;
  setAllSpaces.checked = s.overlayAllSpaces !== false;
  setClickThrough.checked = Boolean(s.overlayClickThrough);
  setToolbarVisible.checked = s.toolbarVisible !== false;
  setToolbarPos.value = s.toolbarPosition || 'bottom';
  const scale = Number(s.overlayScale || 1.0);
  const opacity = Number(s.overlayOpacity ?? 1.0);
  setOverlayScale.value = scale;
  valOverlayScale.textContent = `${Math.round(scale * 100)}%`;
  setOverlayOpacity.value = opacity;
  valOverlayOpacity.textContent = `${Math.round(opacity * 100)}%`;
  populateDisplayOptions(s.overlayDisplayId || 'auto');

  if (setStudioSpeed) {
    const sp = clampVoiceSpeed(s.speechRate);
    setStudioSpeed.value = sp;
    valStudioSpeed.textContent = `${sp.toFixed(2)}x`;
  }
  if (setStudioPitch) {
    const pi = clampVoicePitch(s.voicePitch);
    setStudioPitch.value = pi;
    valStudioPitch.textContent = `${pi.toFixed(2)}x`;
  }
  if (setCustomPersonality) {
    setCustomPersonality.value = s.customPersonalityPrompt || '';
  }
  if (setIntroMuted) setIntroMuted.checked = Boolean(s.introMuted);
  if (setLangMode) setLangMode.value = s.languageMode || 'auto';
  if (setArabicDialect) setArabicDialect.value = s.arabicDialect || 'jordanian';
  if (setArabicEngine) setArabicEngine.value = s.arabicVoiceEngine || 'auto';

  if (setProdPause) setProdPause.checked = Boolean(s.monitoringPaused);
  if (setScreenshotAnalysis) setScreenshotAnalysis.checked = Boolean(s.screenshotAnalysisEnabled);
  if (setIntSens) {
    setIntSens.value = s.interventionSensitivity ?? 3;
    valIntSens.textContent = String(s.interventionSensitivity ?? 3);
  }
  if (setIntCooldown) {
    setIntCooldown.value = s.interventionCooldownSec ?? 180;
    valIntCooldown.textContent = `${s.interventionCooldownSec ?? 180}s`;
  }
  if (setExcludedApps) setExcludedApps.value = s.excludedApps || '';
  if (setExcludedSites) setExcludedSites.value = s.excludedSites || '';

  if (setActiveControl) setActiveControl.checked = Boolean(s.activeDistractionControl);
  if (setIntMode) setIntMode.value = s.interventionMode || 'notify';
  if (setAllowTabClose) setAllowTabClose.checked = Boolean(s.allowTabClose);
  if (setAllowWinClose) setAllowWinClose.checked = Boolean(s.allowWindowClose);
  if (setAllowMouse) setAllowMouse.checked = Boolean(s.allowMouseAutomation);
  if (setAllowAutoInt) setAllowAutoInt.checked = Boolean(s.allowAutoIntervention);
  if (setIntDelay) {
    setIntDelay.value = s.interventionDelaySec ?? 180;
    valIntDelay.textContent = `${s.interventionDelaySec ?? 180}s`;
  }
  if (setIntConf) {
    setIntConf.value = s.interventionConfidenceThreshold ?? 0.75;
    valIntConf.textContent = `${Math.round((s.interventionConfidenceThreshold ?? 0.75) * 100)}%`;
  }
  refreshExtraPermissions();
}

async function refreshExtraPermissions() {
  if (!window.studyBuddy?.getPermissionsStatus) return;
  try {
    const p = await window.studyBuddy.getPermissionsStatus();
    if (permScreenBadge) {
      permScreenBadge.textContent = `Screen Rec: ${p.screenRecording === 'granted' ? 'Granted' : p.screenRecording || 'Denied'}`;
      permScreenBadge.className = `mini-tag ${p.screenRecording === 'granted' ? 'success' : 'warn'}`;
    }
    if (permAccBadge) {
      permAccBadge.textContent = `Accessibility: ${p.accessibility ? 'Granted' : 'Not Granted'}`;
      permAccBadge.className = `mini-tag ${p.accessibility ? 'success' : 'warn'}`;
    }
  } catch (_) {}
}

async function populateDisplayOptions(selectedId = 'auto', displaysArg = null) {
  if (!setOverlayDisplay) return;
  const displays = displaysArg || (await window.studyBuddy?.getDisplays?.()) || [];
  setOverlayDisplay.innerHTML = '<option value="auto">Auto (Remember Dragged Display)</option>';
  displays.forEach((d) => {
    const opt = document.createElement('option');
    opt.value = String(d.id);
    opt.textContent = d.label;
    if (String(selectedId) === String(d.id)) opt.selected = true;
    setOverlayDisplay.appendChild(opt);
  });
}

const STATE_LABELS = {
  idle: 'Idle',
  focused: 'Focused',
  reading_writing: 'Reading / Writing',
  thinking: 'Thinking (Grace)',
  distracted: 'Distracted',
  away: 'Away from Desk',
  drowsy: 'Drowsy',
  phone_detected: 'Phone Detected!',
  object_detected: 'Distracting Object!',
  screen_distracted: 'Distracting Tab/App!',
  tv_distracted: 'TV Zone Distraction!',
  camera_off: 'Camera Off',
};

const themeMq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
function applyPanelTheme(theme = 'dark') {
  const resolved = theme === 'system' ? (themeMq?.matches ? 'light' : 'dark') : theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = resolved;
}
themeMq?.addEventListener?.('change', () => applyPanelTheme(currentState?.settings?.theme || 'dark'));

function renderState(state) {
  currentState = state;
  const s = state.settings || DEFAULT_SETTINGS;
  const p = getPersonality(s.personality);

  applyPanelTheme(s.theme || 'dark');
  brandDot.style.background = p.accentColor;
  topSubtitle.textContent = `${p.name} • ${STATE_LABELS[state.attention?.state] || 'Ready'}`;

  const floatingOn = s.floatingEnabled !== false;
  topToggleBuddy.textContent = floatingOn ? 'Buddy On' : 'Buddy Off';
  topToggleBuddy.classList.toggle('off', !floatingOn);
  if (topToggleClickThrough) {
    const ct = Boolean(s.overlayClickThrough);
    topToggleClickThrough.classList.toggle('active-ct', ct);
    const ind = topToggleClickThrough.querySelector('.mode-indicator');
    if (ind) ind.textContent = ct ? 'Click-Through On' : 'Interactive';
  }
  topToggleCam.textContent = s.cameraEnabled ? 'Cam On' : 'Cam Off';
  topToggleCam.classList.toggle('off', !s.cameraEnabled);
  topToggleMute.textContent = s.muted ? 'Muted' : 'Sound On';
  topToggleMute.classList.toggle('off', s.muted);

  // Mode pills
  modePills.forEach((pill) => pill.classList.toggle('active', pill.dataset.mode === s.mode));
  customDurations.classList.toggle('hidden', s.mode !== 'custom');

  // Timer
  const t = state.timer;
  timerClock.textContent = formatClock(t.remainingSec);
  timerPhaseBadge.textContent =
    t.phase === 'study' ? 'STUDY FOCUS' : t.phase === 'break' ? 'BREAK TIME' : 'READY';
  const pausedStudyHint =
    t.phase === 'break' && t.study?.status === 'paused'
      ? ` • Study paused at ${formatClock(t.study.remainingSec)}`
      : '';
  timerStatusText.textContent =
    t.status === 'running'
      ? (t.overdueBreakSec > 0 ? `Break overdue +${formatClock(t.overdueBreakSec)}` : `Running${pausedStudyHint}`)
      : t.status === 'paused'
        ? `Paused${pausedStudyHint}`
        : 'Stopped';

  const ratio = t.totalSec > 0 ? t.remainingSec / t.totalSec : 1;
  const circumference = 2 * Math.PI * 78;
  ringProgress.style.strokeDasharray = `${circumference}`;
  ringProgress.style.strokeDashoffset = `${circumference * (1 - ratio)}`;
  ringProgress.style.stroke = t.phase === 'break' ? '#38bdf8' : p.accentColor;

  if (t.status === 'running') {
    btnStartResume.textContent = 'Running';
    btnStartResume.disabled = true;
    btnPause.disabled = false;
  } else if (t.status === 'paused') {
    btnStartResume.textContent = 'Resume';
    btnStartResume.disabled = false;
    btnPause.disabled = true;
  } else {
    btnStartResume.textContent = 'Start Session';
    btnStartResume.disabled = false;
    btnPause.disabled = true;
  }

  // Stats & Goal
  const st = state.todayStats;
  const studiedMin = Math.round((st.studiedSeconds || 0) / 60);
  const goalMin = Math.max(1, s.dailyGoalMinutes || 120);
  const pct = Math.min(100, Math.round((studiedMin / goalMin) * 100));
  goalProgressLabel.textContent = `${studiedMin} / ${goalMin} min`;
  goalPctLabel.textContent = `${pct}%`;
  goalProgressFill.style.width = `${pct}%`;

  kpiStudied.textContent = `${studiedMin}m`;
  kpiSessions.textContent = String(st.sessionsCompleted || 0);
  kpiFocus.textContent = st.focusSamples > 0 ? `${Math.round((st.focusedSamples / st.focusSamples) * 100)}%` : '--';
  kpiStreak.textContent = `${Math.round((st.longestStreakSec || 0) / 60)}m`;

  // Attention Monitor
  const att = state.attention;
  attStatePill.textContent = STATE_LABELS[att.state] || att.state;
  attStatePill.className = `att-pill ${att.state}`;
  focusConfPill.textContent = `Confidence: ${att.focusConfidence ?? 80}%`;
  const emo = state.emotion || {};
  buddyFeelingPill.textContent = `Feeling: ${emo.feeling || 'calm'}`;
  feelPride.textContent = `Pride ${Math.round((emo.pride ?? 0.25) * 100)}%`;
  feelExcite.textContent = `Hype ${Math.round((emo.excitement ?? 0.3) * 100)}%`;
  feelConcern.textContent = `Care ${Math.round((emo.concern ?? 0) * 100)}%`;
  feelFrust.textContent = `Impatience ${Math.round((emo.frustration ?? 0) * 100)}%`;

  calStatusText.textContent = s.deskCalibrated
    ? `Arc ${Math.round(s.studyYawMinDeg)}°..${Math.round(s.studyYawMaxDeg)}°${s.tvZoneYawDeg !== null && s.tvZoneYawDeg !== undefined ? ` • TV ${Math.round(s.tvZoneYawDeg)}°` : ''}`
    : 'Default arc (-38°..+38°)';

  const camLabels = {
    active: 'MediaPipe Face + Object AI (Local)',
    fallback: 'Canvas Motion/Presence Fallback',
    starting: 'Starting camera...',
    stopped: 'Camera Disabled',
    error: `Error: ${att.cameraError || 'Unavailable'}`,
  };
  camStatusText.textContent = att.detectedObject
    ? `Detected: ${att.detectedObject.label} (${Math.round(att.detectedObject.score * 100)}%)`
    : (camLabels[att.cameraStatus] || att.cameraStatus);

  const scr = att.screenActivity;
  if (s.screenMonitorEnabled === false) {
    screenStatusText.textContent = 'Screen Monitoring Off';
  } else if (scr && scr.appName) {
    const badge = scr.category === 'productive' ? '✅ Study' : scr.category === 'distracting' ? '⚠️ Distracting' : 'Neutral';
    const cleanLabel = scr.label && scr.label !== scr.appName ? ` — ${scr.label}` : '';
    screenStatusText.textContent = `${scr.appName}${cleanLabel} (${badge})`;
  } else if (scr && scr.label && scr.label !== 'Desktop') {
    const badge = scr.category === 'productive' ? '✅ Study' : scr.category === 'distracting' ? '⚠️ Distracting' : 'Neutral';
    screenStatusText.textContent = `${scr.label} (${badge})`;
  } else {
    screenStatusText.textContent = 'Active window unavailable (check Automation permission)';
  }

  if (monitoringPill && btnPauseMonitoring) {
    const paused = Boolean(s.monitoringPaused) || s.screenMonitorEnabled === false;
    monitoringPill.textContent = s.screenMonitorEnabled === false ? 'Monitoring: Off' : paused ? 'Monitoring: Paused' : 'Monitoring: Active';
    monitoringPill.className = `att-pill ${paused ? 'warn' : 'focused'}`;
    btnPauseMonitoring.textContent = s.monitoringPaused ? 'Resume Monitoring' : 'Pause Monitoring';
  }
  if (setProdPause) setProdPause.checked = Boolean(s.monitoringPaused);

  if (prodSummaryText && state.productivity) {
    const pr = state.productivity;
    const pMin = Math.round((pr.productiveSec || 0) / 60);
    const bMin = Math.round((pr.breakSec || 0) / 60);
    const dMin = Math.round((pr.distractionSec || 0) / 60);
    const topApp = pr.topProductiveApp ? ` • Top: ${pr.topProductiveApp}` : '';
    prodSummaryText.textContent = `Productive ${pMin}m • Break ${bMin}m • Distracting ${dMin}m (${pr.confirmedPct ?? 100}% confirmed)${topApp}`;
  }

  if (interventionLogList && Array.isArray(state.interventionLog)) {
    interventionLogList.innerHTML = state.interventionLog.length
      ? state.interventionLog
          .slice(0, 6)
          .map((item) => `<div>• [${item.mode}] ${escapeHtml(item.label)}: ${escapeHtml(item.result)}</div>`)
          .join('')
      : '<div>No interventions logged yet.</div>';
  }

  const lvl = att.escalationLevel || 0;
  const lvlNames = ['Calm', 'Subtle Nudge', 'Spoken Reminder', 'Shouting!', 'Full Intervention!'];
  escLevelText.textContent = `Level ${lvl} (${lvlNames[lvl] || ''})`;
  escSteps.forEach((step) => {
    const stepLvl = Number(step.dataset.lvl);
    step.className = `esc-step ${lvl >= stepLvl ? `active-${stepLvl}` : ''}`;
  });
  btnAck.classList.toggle('hidden', lvl < 1);

  const obs = att.observation || {};
  if (obs.facePresent) {
    const yawDeg = obs.yawDeg !== undefined ? obs.yawDeg : (obs.yawRatio || 0) * 55;
    const pitchDeg = obs.pitchDeg !== undefined ? obs.pitchDeg : (obs.pitchRatio || 0) * 45;
    poseAngleText.textContent = `Yaw ${Math.round(yawDeg)}° • Pitch ${Math.round(pitchDeg)}°${obs.smiling ? ' • 😊' : ''}${obs.yawning ? ' • 🥱' : ''}`;
    const dx = Math.max(-38, Math.min(38, -(yawDeg / 65) * 38));
    const dy = Math.max(-38, Math.min(38, (pitchDeg / 45) * 38));
    poseDot.style.transform = `translate(${dx}px, ${dy}px)`;
    const bad = ['distracted', 'tv_distracted', 'phone_detected', 'screen_distracted'].includes(att.state);
    poseDot.style.background = bad ? '#ef4444' : '#22c55e';
    poseDot.style.boxShadow = `0 0 8px ${bad ? '#ef4444' : '#22c55e'}`;
  } else {
    poseAngleText.textContent = 'Face not in frame';
    poseDot.style.transform = 'translate(0, 0)';
    poseDot.style.background = '#64748b';
    poseDot.style.boxShadow = 'none';
  }

  // Chat
  chatAiBadge.textContent =
    s.aiProvider === 'ollama'
      ? `Local Ollama Active (${s.aiModel || 'gemma3:4b'})`
      : s.aiProvider === 'lmstudio'
        ? `LM Studio Active (${s.aiModel || 'local-model'})`
        : s.aiProvider !== 'builtin' && s.aiApiKey
          ? `Enhanced AI Active (${s.aiProvider.toUpperCase()} • ${s.aiModel})`
          : 'Local AI Brain (Qwen2.5) Active — works offline';

  const sig = `${(state.chatHistory || []).map((m) => m.id).join(',')}|${Boolean(state.isThinking)}`;
  if (sig !== renderedChatIds) {
    renderedChatIds = sig;
    chatLog.innerHTML = '';
    (state.chatHistory || []).forEach((m) => {
      const div = document.createElement('div');
      div.className = `chat-msg ${m.sender}`;
      const timeStr = new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      div.innerHTML = `${escapeHtml(m.text)}<span class="chat-meta">${m.sender === 'user' ? 'You' : p.name} • ${timeStr}</span>`;
      chatLog.appendChild(div);
    });
    if (state.isThinking) {
      const div = document.createElement('div');
      div.id = 'streaming-chat-msg';
      div.className = 'chat-msg buddy';
      div.style.opacity = '0.88';
      div.innerHTML = `<span class="stream-text">💭 Thinking...</span><span class="chat-meta">${p.name}</span>`;
      chatLog.appendChild(div);
    }
    chatLog.scrollTop = chatLog.scrollHeight;
  }

  // Personalities & Studio & Settings
  renderPersonalityCards(s.personality);
  renderStudio(s);
  const nowSpeaking = Boolean(state.isSpeaking);
  if (nowSpeaking !== lastBroadcastSpeaking) {
    lastBroadcastSpeaking = nowSpeaking;
    if (studioPreview) {
      studioPreview.setSpeaking(nowSpeaking);
      if (!nowSpeaking) studioPreview.setMood('idle');
    }
  }
  renderMemories(state.memories || []);
  setCamEnabled.checked = s.cameraEnabled;
  setScreenMonitor.checked = s.screenMonitorEnabled !== false;
  if (setTheme && document.activeElement !== setTheme) setTheme.value = s.theme || 'dark';
  if (setShortcutsEnabled) setShortcutsEnabled.checked = s.globalShortcutsEnabled !== false;
  if (setOverlayCompact) setOverlayCompact.checked = Boolean(s.overlayCompact);
  if (setToolbarCollapsed) setToolbarCollapsed.checked = Boolean(s.toolbarCollapsed);
  if (setOverlayAnchor && document.activeElement !== setOverlayAnchor) setOverlayAnchor.value = s.overlayAnchor || 'bottom-right';
  applyPanelTheme(s.theme || 'dark');

  setFloatingEnabled.checked = s.floatingEnabled !== false;
  setClickThrough.checked = Boolean(s.overlayClickThrough);
  if (document.activeElement !== inpStudyMin) inpStudyMin.value = s.studyMinutes;
  if (!settingsHydrated) {
    settingsHydrated = true;
    hydrateSettingsInputs(s);
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderMemories(memories) {
  if (!memoryListEl) return;
  const sig = `${memories.map((m) => `${m.id}:${m.updatedAt}`).join(',')}|${editingMemoryId || ''}`;
  if (sig === renderedMemorySig) return;
  renderedMemorySig = sig;

  memorySummaryEl.textContent = `${memories.length} learned ${memories.length === 1 ? 'memory' : 'memories'} stored locally on your Mac (private & offline).`;
  memoryListEl.innerHTML = '';

  if (memories.length === 0) {
    memoryListEl.innerHTML = '<p class="muted" style="font-size:12px;">No memories saved yet. Chat naturally ("I prefer 50-minute sessions", "I am studying calculus") and I will learn automatically.</p>';
    return;
  }

  memories.forEach((m) => {
    const row = document.createElement('div');
    row.className = 'memory-row';

    const main = document.createElement('div');
    main.className = 'memory-main';
    const cat = document.createElement('span');
    cat.className = 'memory-cat';
    cat.textContent = String(m.category || '').replace(/_/g, ' ');
    main.appendChild(cat);

    const actions = document.createElement('div');
    actions.className = 'memory-actions';

    if (editingMemoryId === m.id) {
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'memory-edit-input';
      inp.value = m.content;
      main.appendChild(inp);

      const btnSave = document.createElement('button');
      btnSave.type = 'button';
      btnSave.className = 'mini-tag success';
      btnSave.textContent = 'Save';
      btnSave.addEventListener('click', () => {
        const val = inp.value.trim();
        editingMemoryId = null;
        if (val) sendCmd('memory:update', { id: m.id, content: val });
        renderedMemorySig = '';
        renderMemories(currentState?.memories || []);
      });

      const btnCancel = document.createElement('button');
      btnCancel.type = 'button';
      btnCancel.className = 'mini-tag';
      btnCancel.textContent = 'Cancel';
      btnCancel.addEventListener('click', () => {
        editingMemoryId = null;
        renderMemories(currentState?.memories || []);
      });
      actions.append(btnSave, btnCancel);
    } else {
      const text = document.createElement('span');
      text.className = 'memory-content';
      text.textContent = m.content;
      main.appendChild(text);

      const btnEdit = document.createElement('button');
      btnEdit.type = 'button';
      btnEdit.className = 'mini-tag';
      btnEdit.textContent = 'Edit';
      btnEdit.addEventListener('click', () => {
        editingMemoryId = m.id;
        renderMemories(currentState?.memories || []);
      });

      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'mini-tag warn';
      btnDel.textContent = 'Delete';
      btnDel.addEventListener('click', () => sendCmd('memory:delete', { id: m.id }));
      actions.append(btnEdit, btnDel);
    }

    row.append(main, actions);
    memoryListEl.appendChild(row);
  });
}

// Event Listeners
topToggleBuddy.addEventListener('click', () => window.studyBuddy.toggleOverlay());
topToggleCam.addEventListener('click', () => sendCmd('camera:toggle'));
topToggleMute.addEventListener('click', () => sendCmd('audio:toggleMute'));
topQuitApp.addEventListener('click', () => window.studyBuddy.quitApp());

modePills.forEach((pill) => {
  pill.addEventListener('click', () => updateSettings({ mode: pill.dataset.mode }));
});

inpStudyMin.addEventListener('change', () =>
  updateSettings({ studyMinutes: Math.max(1, Math.min(180, Number(inpStudyMin.value) || 25)) })
);
inpBreakMin.addEventListener('change', () =>
  updateSettings({ breakMinutes: Math.max(1, Math.min(60, Number(inpBreakMin.value) || 5)) })
);
inpDailyGoal.addEventListener('change', () =>
  updateSettings({ dailyGoalMinutes: Math.max(10, Math.min(720, Number(inpDailyGoal.value) || 120)) })
);

btnStartResume.addEventListener('click', () => {
  if (currentState?.timer?.status === 'paused') sendCmd('timer:resume');
  else sendCmd('timer:start');
});
btnPause.addEventListener('click', () => sendCmd('timer:pause'));
document.getElementById('btn-start-break')?.addEventListener('click', () => sendCmd('timer:startBreak'));
btnReset.addEventListener('click', () => sendCmd('timer:reset'));
btnSkip.addEventListener('click', () => sendCmd('timer:skip'));
btnAck.addEventListener('click', () => sendCmd('buddy:acknowledge'));

btnTogglePreview.addEventListener('click', () => {
  previewEnabled = !previewEnabled;
  previewBox.classList.toggle('hidden', !previewEnabled);
  btnTogglePreview.textContent = previewEnabled ? 'Hide Camera Preview' : 'Show Camera Preview';
  sendCmd('camera:preview', { enabled: previewEnabled });
});

document.querySelectorAll('[data-demo]').forEach((btn) => {
  btn.addEventListener('click', () => sendCmd('demo:reaction', { kind: btn.dataset.demo }));
});

document.querySelectorAll('[data-cal]').forEach((btn) => {
  btn.addEventListener('click', () => sendCmd('desk:calibrateStep', { step: btn.dataset.cal }));
});

document.querySelectorAll('[data-prompt]').forEach((btn) => {
  btn.addEventListener('click', () => sendCmd('chat:userMessage', { text: btn.dataset.prompt }));
});

chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const txt = chatInput.value.trim();
  if (!txt) return;
  chatInput.value = '';
  sendCmd('chat:userMessage', { text: txt });
});

// Native macOS Speech-to-Text Mic & Permission Status
async function refreshMicStatus() {
  if (!window.studyBuddy?.mediaStatus) return;
  const st = await window.studyBuddy.mediaStatus();
  const mic = st?.microphone || 'unknown';
  const labels = {
    granted: 'Mic: Granted',
    'not-determined': 'Mic: Not Requested',
    denied: 'Mic: Denied',
    restricted: 'Mic: Restricted',
    unknown: 'Mic: Unknown',
  };
  micPermBadge.textContent = labels[mic] || `Mic: ${mic}`;
  micPermBadge.className = `att-pill ${mic === 'granted' ? 'focused' : mic === 'denied' || mic === 'restricted' ? 'distracted' : 'thinking'}`;
  btnReqMic.classList.toggle('hidden', mic === 'granted' || mic === 'denied' || mic === 'restricted');
  btnOpenPrivacy.classList.toggle('hidden', mic === 'granted');
}

btnReqMic.addEventListener('click', async () => {
  await window.studyBuddy.requestMic();
  refreshMicStatus();
});
btnOpenPrivacy.addEventListener('click', () => window.studyBuddy.openPrivacy('microphone'));
window.addEventListener('focus', refreshMicStatus);
refreshMicStatus();

btnMic.addEventListener('click', () => sendCmd('stt:toggle'));

if (window.studyBuddy?.onSttEvent) {
  window.studyBuddy.onSttEvent((ev) => {
    if (!ev) return;
    if (ev.type === 'status' && ev.state === 'listening') {
      btnMic.textContent = '🔴 Listening...';
      chatInput.placeholder = 'Listening... speak now!';
    } else if (ev.type === 'status' && ev.state === 'loading_model') {
      btnMic.textContent = '⏳ Loading...';
      chatInput.placeholder = 'Loading local speech model (first time)...';
    } else if (ev.type === 'status' && ev.state === 'transcribing') {
      btnMic.textContent = '⏳ Hearing...';
      chatInput.placeholder = 'Transcribing what you said...';
    } else if (ev.type === 'final' || ev.type === 'stopped') {
      btnMic.textContent = '🎤';
      chatInput.placeholder = 'Say something to your Study Buddy...';
      refreshMicStatus();
    } else if (ev.type === 'error') {
      btnMic.textContent = '🎤';
      chatInput.placeholder = ev.message || 'Microphone error';
      const div = document.createElement('div');
      div.className = 'chat-msg buddy';
      div.textContent = `🎤 ${ev.message || 'Could not listen — check Microphone permission.'}`;
      chatLog.appendChild(div);
      chatLog.scrollTop = chatLog.scrollHeight;
      refreshMicStatus();
    }
  });
}

// Settings controls
setVolume.addEventListener('input', () => {
  valVolume.textContent = `${Math.round(Number(setVolume.value) * 100)}%`;
  updateSettings({ volume: Number(setVolume.value) });
});
setIntensity.addEventListener('input', () => {
  valIntensity.textContent = setIntensity.value;
  updateSettings({ intensity: Number(setIntensity.value) });
});
setEncouragement.addEventListener('input', () => {
  valEncouragement.textContent = setEncouragement.value;
  updateSettings({ encouragement: Number(setEncouragement.value) });
});
setCheckin.addEventListener('input', () => {
  const v = Number(setCheckin.value);
  valCheckin.textContent = v === 0 ? 'Off' : `${v}m`;
  updateSettings({ checkInIntervalMin: v });
});
setRate.addEventListener('input', () => {
  valRate.textContent = `${Number(setRate.value).toFixed(2)}x`;
  updateSettings({ speechRate: Number(setRate.value) });
});
setTtsEngine.addEventListener('change', () => updateSettings({ ttsEngine: setTtsEngine.value }));
setSttModel.addEventListener('change', () => updateSettings({ sttModel: setSttModel.value }));
setVoice.addEventListener('change', () => updateSettings({ voiceName: setVoice.value }));
btnTestVoice.addEventListener('click', () => sendCmd('demo:reaction', { kind: 'praise' }));
setSfx.addEventListener('change', () => updateSettings({ sfxEnabled: setSfx.checked }));
setOsNotif.addEventListener('change', () => updateSettings({ osNotifications: setOsNotif.checked }));
setQuietEnabled.addEventListener('change', () => updateSettings({ quietHoursEnabled: setQuietEnabled.checked }));
setQuietStart.addEventListener('change', () => updateSettings({ quietHoursStart: setQuietStart.value }));
setQuietEnd.addEventListener('change', () => updateSettings({ quietHoursEnd: setQuietEnd.value }));

setCamEnabled.addEventListener('change', () => updateSettings({ cameraEnabled: setCamEnabled.checked }));
pauseWhenAwayBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const next = btn.getAttribute('aria-pressed') !== 'true';
    syncPauseWhenAwayButtons(next);
    updateSettings({ pauseTimerWhenAway: next, ...(next ? { cameraEnabled: true } : {}) });
  });
});
setReadingDown.addEventListener('change', () => updateSettings({ allowReadingDown: setReadingDown.checked }));
setDetectObjects.addEventListener('change', () => updateSettings({ detectDistractingObjects: setDetectObjects.checked }));
setScreenMonitor.addEventListener('change', () => updateSettings({ screenMonitorEnabled: setScreenMonitor.checked }));
setBlockedSites.addEventListener('change', () => updateSettings({ customBlockedSites: setBlockedSites.value.trim() }));
setAllowedKeywords.addEventListener('change', () => updateSettings({ customAllowedKeywords: setAllowedKeywords.value.trim() }));
setCamSens.addEventListener('input', () => {
  valCamSens.textContent = setCamSens.value;
  updateSettings({ cameraSensitivity: Number(setCamSens.value) });
});

[
  [setGrace, 'gracePeriodSec'],
  [setL1, 'level1Sec'],
  [setL2, 'level2Sec'],
  [setL3, 'level3Sec'],
  [setL4, 'level4Sec'],
].forEach(([el, key]) => {
  el.addEventListener('change', () => updateSettings({ [key]: Number(el.value) }));
});

setAiProvider.addEventListener('change', () => {
  const provider = setAiProvider.value;
  const defaultModel =
    provider === 'openai'
      ? 'gpt-4o-mini'
      : provider === 'ollama'
        ? 'gemma3:4b'
        : provider === 'lmstudio'
          ? 'local-model'
          : 'gemini-2.5-flash';
  const defaultUrl = provider === 'lmstudio' ? 'http://127.0.0.1:1234' : 'http://127.0.0.1:11434';
  setAiModel.value = defaultModel;
  setOllamaUrl.value = defaultUrl;
  updateSettings({ aiProvider: provider, aiModel: defaultModel, ollamaUrl: defaultUrl });
});
setLocalModel.addEventListener('change', () => updateSettings({ localModel: setLocalModel.value }));
setOllamaUrl.addEventListener('change', () => updateSettings({ ollamaUrl: setOllamaUrl.value.trim() }));
setAiKey.addEventListener('change', () => updateSettings({ aiApiKey: setAiKey.value.trim() }));
setAiModel.addEventListener('change', () => updateSettings({ aiModel: setAiModel.value.trim() }));
function wireConfirmAction(btn, defaultLabel, onConfirm) {
  if (!btn) return;
  let timer = null;
  let armed = false;
  btn.addEventListener('click', () => {
    if (!armed) {
      armed = true;
      btn.textContent = 'Confirm Clear? (Click again)';
      btn.classList.add('confirming');
      timer = setTimeout(() => {
        armed = false;
        btn.textContent = defaultLabel;
        btn.classList.remove('confirming');
      }, 4000);
      return;
    }
    if (timer) clearTimeout(timer);
    armed = false;
    btn.textContent = defaultLabel;
    btn.classList.remove('confirming');
    onConfirm();
  });
}

topToggleClickThrough?.addEventListener('click', () => {
  const cur = Boolean(currentState?.settings?.overlayClickThrough);
  window.studyBuddy?.setClickThrough?.(!cur);
});
setTheme?.addEventListener('change', () => {
  applyPanelTheme(setTheme.value);
  updateSettings({ theme: setTheme.value });
});
setShortcutsEnabled?.addEventListener('change', () => updateSettings({ globalShortcutsEnabled: setShortcutsEnabled.checked }));
setOverlayCompact?.addEventListener('change', () => updateSettings({ overlayCompact: setOverlayCompact.checked }));
setToolbarCollapsed?.addEventListener('change', () => updateSettings({ toolbarCollapsed: setToolbarCollapsed.checked }));
setOverlayAnchor?.addEventListener('change', () => {
  updateSettings({ overlayAnchor: setOverlayAnchor.value, overlayX: null, overlayY: null });
  window.studyBuddy?.snapOverlayAnchor?.(setOverlayAnchor.value);
});

wireConfirmAction(btnClearMemories, 'Clear All Memories', () => {
  editingMemoryId = null;
  sendCmd('memory:clear');
});

setFloatingEnabled.addEventListener('change', () => updateSettings({ floatingEnabled: setFloatingEnabled.checked }));
setAlwaysOnTop.addEventListener('change', () => updateSettings({ overlayAlwaysOnTop: setAlwaysOnTop.checked }));
setAllSpaces.addEventListener('change', () => updateSettings({ overlayAllSpaces: setAllSpaces.checked }));
setClickThrough.addEventListener('change', () => updateSettings({ overlayClickThrough: setClickThrough.checked }));
setToolbarVisible.addEventListener('change', () => updateSettings({ toolbarVisible: setToolbarVisible.checked }));
setToolbarPos.addEventListener('change', () => updateSettings({ toolbarPosition: setToolbarPos.value }));
setOverlayDisplay.addEventListener('change', () => updateSettings({ overlayDisplayId: setOverlayDisplay.value }));
setOverlayScale.addEventListener('input', () => {
  const val = Number(setOverlayScale.value);
  valOverlayScale.textContent = `${Math.round(val * 100)}%`;
  updateSettings({ overlayScale: val });
});
setOverlayOpacity.addEventListener('input', () => {
  const val = Number(setOverlayOpacity.value);
  valOverlayOpacity.textContent = `${Math.round(val * 100)}%`;
  updateSettings({ overlayOpacity: val });
});
btnResetPos.addEventListener('click', () => window.studyBuddy?.resetOverlayPosition?.());
window.studyBuddy?.onDisplaysChanged?.((displays) => {
  populateDisplayOptions(currentState?.settings?.overlayDisplayId || 'auto', displays);
});

const CUSTOMIZER_LABELS = [
  ['faceShape', 'Face Shape'],
  ['skinTone', 'Skin Tone'],
  ['eyeShape', 'Eye Shape'],
  ['eyeColor', 'Eye Color'],
  ['hairStyle', 'Hair Style'],
  ['hairColor', 'Hair Color'],
  ['facialHair', 'Facial Hair'],
  ['clothing', 'Clothing / Outfit'],
  ['outfitColor', 'Outfit Palette'],
  ['accessory', 'Accessories & Headgear'],
];

function renderStudio(s) {
  const charDef = getDefaultCharacter(s.selectedCharacterId);
  const appearance = mergeAvatarAppearance(s.selectedCharacterId, s.avatarAppearance);
  const resolvedVoice = resolveVoiceForSettings(s, charDef.defaultVoiceId);
  const sig = JSON.stringify({
    charId: charDef.id,
    appearance,
    voiceId: resolvedVoice?.id,
    presets: s.characterPresets || [],
    filter: activeVoiceFilter,
    editingPresetId,
  });

  if (studioCharName) studioCharName.textContent = charDef.name;
  if (studioCharRole) studioCharRole.textContent = charDef.role;
  if (studioVoiceSummary && resolvedVoice) {
    studioVoiceSummary.textContent = `Voice: ${resolvedVoice.name} (${resolvedVoice.style})`;
  }

  if (sig === lastStudioSig) return;
  lastStudioSig = sig;

  if (studioPreview) {
    studioPreview.setAccent(charDef.accentColor);
    studioPreview.setAppearance(appearance);
  }

  if (studioCharGrid) {
    studioCharGrid.innerHTML = '';
    DEFAULT_CHARACTERS.forEach((c) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `char-card ${c.id === charDef.id ? 'active' : ''}`;
      card.style.setProperty('--char-accent', c.accentColor);
      card.innerHTML = `<h4><span>${c.name}</span>${c.id === charDef.id ? '<span class="mini-tag success">✓ Active</span>' : ''}</h4><div class="char-role">${c.role}</div><p>${c.tagline}</p>`;
      card.addEventListener('click', () => {
        const heard = Array.isArray(s.heardIntroductions) ? s.heardIntroductions : [];
        const nextHeard = heard.includes(c.id) ? heard : [...heard, c.id];
        const syncPersonality =
          c.id === 'dr_nabeel' || s.personality === 'dr_nabeel'
            ? { personality: c.defaultPersonality || 'funny_sidekick' }
            : {};
        updateSettings({
          selectedCharacterId: c.id,
          avatarAppearance: null,
          selectedVoiceId: '',
          heardIntroductions: nextHeard,
          ...syncPersonality,
        });
        animateStudioIntro(c, !s.introMuted);
        if (!s.introMuted) {
          sendCmd('character:introduce', { characterId: c.id });
        }
      });
      studioCharGrid.appendChild(card);
    });
  }

  if (studioPresetsList) {
    const presets = Array.isArray(s.characterPresets) ? s.characterPresets : [];
    studioPresetsList.innerHTML = presets.length
      ? ''
      : '<p class="muted" style="font-size:12px;">No saved presets yet. Customize your avatar and click Save on the left.</p>';

    presets.forEach((pr) => {
      const row = document.createElement('div');
      row.className = 'memory-row';
      const main = document.createElement('div');
      main.className = 'memory-main';
      const actions = document.createElement('div');
      actions.className = 'memory-actions';

      if (editingPresetId === pr.id) {
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'memory-edit-input';
        inp.value = pr.name;
        main.appendChild(inp);

        const btnSave = document.createElement('button');
        btnSave.type = 'button';
        btnSave.className = 'mini-tag success';
        btnSave.textContent = 'Save';
        btnSave.addEventListener('click', () => {
          const nextName = inp.value.trim();
          editingPresetId = null;
          if (nextName) {
            const updated = presets.map((p) => (p.id === pr.id ? { ...p, name: nextName } : p));
            updateSettings({ characterPresets: updated });
          } else {
            lastStudioSig = '';
            renderStudio(s);
          }
        });
        actions.appendChild(btnSave);
      } else {
        const roleTag = document.createElement('span');
        roleTag.className = 'memory-cat';
        roleTag.textContent = getDefaultCharacter(pr.characterId).role;
        const label = document.createElement('span');
        label.className = 'memory-content';
        label.textContent = pr.name;
        main.append(roleTag, label);

        const btnUse = document.createElement('button');
        btnUse.type = 'button';
        btnUse.className = 'mini-tag success';
        btnUse.textContent = 'Use';
        btnUse.addEventListener('click', () => {
          updateSettings({
            selectedCharacterId: pr.characterId,
            avatarAppearance: pr.appearance,
            selectedVoiceId: pr.voiceId || '',
          });
        });

        const btnRen = document.createElement('button');
        btnRen.type = 'button';
        btnRen.className = 'mini-tag';
        btnRen.textContent = 'Rename';
        btnRen.addEventListener('click', () => {
          editingPresetId = pr.id;
          lastStudioSig = '';
          renderStudio(s);
        });

        const btnDup = document.createElement('button');
        btnDup.type = 'button';
        btnDup.className = 'mini-tag';
        btnDup.textContent = 'Duplicate';
        btnDup.addEventListener('click', () => {
          const copy = duplicatePreset(pr);
          if (copy) updateSettings({ characterPresets: [...presets, copy] });
        });

        const btnDel = document.createElement('button');
        btnDel.type = 'button';
        btnDel.className = 'mini-tag warn';
        btnDel.textContent = 'Delete';
        btnDel.addEventListener('click', () => {
          updateSettings({ characterPresets: presets.filter((p) => p.id !== pr.id) });
        });

        actions.append(btnUse, btnRen, btnDup, btnDel);
      }
      row.append(main, actions);
      studioPresetsList.appendChild(row);
    });
  }

  if (studioCustomizerGroups) {
    studioCustomizerGroups.innerHTML = '';
    CUSTOMIZER_LABELS.forEach(([key, title]) => {
      const grp = document.createElement('div');
      grp.className = 'cust-group';
      grp.innerHTML = `<h4>${title}</h4>`;
      const pills = document.createElement('div');
      pills.className = 'cust-pills';

      (AVATAR_OPTIONS[key] || []).forEach((opt) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `cust-pill ${appearance[key] === opt.id ? 'active' : ''}`;
        const swatchHex = opt.base || opt.hex || opt.top || opt.primary;
        if (swatchHex) {
          btn.innerHTML = `<span class="swatch-dot" style="background:${swatchHex}"></span>${opt.label}`;
        } else {
          btn.textContent = opt.label;
        }
        btn.addEventListener('click', () => {
          updateSettings({
            avatarAppearance: { ...appearance, [key]: opt.id },
          });
        });
        pills.appendChild(btn);
      });

      grp.appendChild(pills);
      studioCustomizerGroups.appendChild(grp);
    });
  }

  if (studioVoiceGrid) {
    studioVoiceGrid.innerHTML = '';
    const assignedForChar = s.characterVoices?.[charDef.id] || '';
    VOICE_LIBRARY.filter((v) => activeVoiceFilter === 'all' || v.gender === activeVoiceFilter).forEach((v) => {
      const isActive = resolvedVoice?.id === v.id;
      const isAssigned = assignedForChar === v.id;
      const card = document.createElement('div');
      card.className = `voice-card ${isActive ? 'active' : ''}`;
      card.innerHTML = `
        <div class="voice-card-head">
          <span>${v.name} (${v.gender === 'female' ? 'F' : 'M'})</span>
          <span class="mini-tag">${s.ttsEngine === 'say' ? 'macOS Say' : 'Kokoro Neural'} • ${v.style}</span>
        </div>
        <p>${v.description}</p>
      `;
      const actRow = document.createElement('div');
      actRow.className = 'voice-card-actions';

      const btnPrev = document.createElement('button');
      btnPrev.type = 'button';
      btnPrev.className = 'mini-tag';
      btnPrev.textContent = '▶ Preview';
      btnPrev.addEventListener('click', () => {
        sendCmd('voice:preview', {
          voiceId: v.id,
          speed: Number(setStudioSpeed?.value || s.speechRate || v.defaultSpeed),
          pitch: Number(setStudioPitch?.value || s.voicePitch || v.defaultPitch),
        });
      });

      const btnSelect = document.createElement('button');
      btnSelect.type = 'button';
      btnSelect.className = `mini-tag ${s.selectedVoiceId === v.id ? 'success' : ''}`;
      btnSelect.textContent = s.selectedVoiceId === v.id ? '✓ Selected' : 'Select';
      btnSelect.addEventListener('click', () => {
        updateSettings({ selectedVoiceId: v.id, voiceName: '' });
      });

      const btnAssign = document.createElement('button');
      btnAssign.type = 'button';
      btnAssign.className = `mini-tag ${isAssigned ? 'success' : ''}`;
      btnAssign.textContent = isAssigned ? `✓ Paired (${charDef.name})` : `Pair w/ ${charDef.name}`;
      btnAssign.addEventListener('click', () => {
        updateSettings({
          characterVoices: { ...(s.characterVoices || {}), [charDef.id]: v.id },
          voiceName: '',
        });
      });

      actRow.append(btnPrev, btnSelect, btnAssign);
      card.appendChild(actRow);
      studioVoiceGrid.appendChild(card);
    });
  }
}

studioSubtabs.forEach((btn) => {
  btn.addEventListener('click', () => {
    studioSubtabs.forEach((b) => b.classList.remove('active'));
    studioSubpanels.forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`subtab-${btn.dataset.subtab}`)?.classList.add('active');
  });
});

studioMoodBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    studioMoodBtns.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const mood = btn.dataset.mood || 'idle';
    if (studioPreview) {
      studioPreview.setSpeaking(mood === 'happy');
      studioPreview.setMood(mood);
    }
  });
});

btnReplayIntro?.addEventListener('click', () => {
  const s = currentState?.settings || DEFAULT_SETTINGS;
  const charDef = getDefaultCharacter(s.selectedCharacterId);
  animateStudioIntro(charDef, !s.introMuted);
  sendCmd('character:introduce', { characterId: charDef.id });
});

btnSkipIntro?.addEventListener('click', () => {
  lastBroadcastSpeaking = false;
  if (studioPreview) {
    studioPreview.setSpeaking(false);
    studioPreview.setMood('idle');
  }
  sendCmd('character:stopIntro');
});

setIntroMuted?.addEventListener('change', () => {
  const muted = Boolean(setIntroMuted.checked);
  updateSettings({ introMuted: muted });
  if (muted) sendCmd('character:stopIntro');
});

setLangMode?.addEventListener('change', () => {
  updateSettings({ languageMode: setLangMode.value });
});

setArabicDialect?.addEventListener('change', () => {
  updateSettings({ arabicDialect: setArabicDialect.value });
});

setArabicEngine?.addEventListener('change', () => {
  updateSettings({ arabicVoiceEngine: setArabicEngine.value });
});

btnStudioRandomize?.addEventListener('click', () => {
  updateSettings({ avatarAppearance: randomizeAppearance() });
});

btnStudioReset?.addEventListener('click', () => {
  const charId = currentState?.settings?.selectedCharacterId || 'casual';
  updateSettings({ selectedCharacterId: charId, avatarAppearance: null });
});

presetSaveForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  const s = currentState?.settings || DEFAULT_SETTINGS;
  const name = inpPresetName.value.trim() || `${getDefaultCharacter(s.selectedCharacterId).name} Custom`;
  const preset = createCustomPreset({
    name,
    characterId: s.selectedCharacterId || 'casual',
    appearance: mergeAvatarAppearance(s.selectedCharacterId, s.avatarAppearance),
    voiceId: s.selectedVoiceId || '',
  });
  inpPresetName.value = '';
  updateSettings({ characterPresets: [...(s.characterPresets || []), preset] });
});

voiceGenderFilter.forEach((btn) => {
  btn.addEventListener('click', () => {
    voiceGenderFilter.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeVoiceFilter = btn.dataset.vfilter || 'all';
    lastStudioSig = '';
    if (currentState?.settings) renderStudio(currentState.settings);
  });
});

setStudioSpeed?.addEventListener('input', () => {
  const v = clampVoiceSpeed(setStudioSpeed.value);
  valStudioSpeed.textContent = `${v.toFixed(2)}x`;
  if (setRate && valRate) {
    setRate.value = v;
    valRate.textContent = `${v.toFixed(2)}x`;
  }
  updateSettings({ speechRate: v });
});

setStudioPitch?.addEventListener('input', () => {
  const v = clampVoicePitch(setStudioPitch.value);
  valStudioPitch.textContent = `${v.toFixed(2)}x`;
  updateSettings({ voicePitch: v });
});

setCustomPersonality?.addEventListener('change', () => {
  updateSettings({ customPersonalityPrompt: setCustomPersonality.value.trim().slice(0, 240) });
});

window.addEventListener('beforeunload', () => {
  studioPreview?.destroy();
});

btnPauseMonitoring?.addEventListener('click', () => {
  const cur = Boolean(currentState?.settings?.monitoringPaused);
  updateSettings({ monitoringPaused: !cur });
});
btnOpenScreenPrivacy?.addEventListener('click', () => window.studyBuddy?.openPrivacy?.('screen'));
btnOpenAccPrivacy?.addEventListener('click', () => window.studyBuddy?.openPrivacy?.('accessibility'));
setProdPause?.addEventListener('change', () => updateSettings({ monitoringPaused: setProdPause.checked }));
setScreenshotAnalysis?.addEventListener('change', () => updateSettings({ screenshotAnalysisEnabled: setScreenshotAnalysis.checked }));
setIntSens?.addEventListener('input', () => {
  valIntSens.textContent = setIntSens.value;
  updateSettings({ interventionSensitivity: Number(setIntSens.value) });
});
setIntCooldown?.addEventListener('input', () => {
  valIntCooldown.textContent = `${setIntCooldown.value}s`;
  updateSettings({ interventionCooldownSec: Number(setIntCooldown.value) });
});
setExcludedApps?.addEventListener('change', () => updateSettings({ excludedApps: setExcludedApps.value.trim() }));
setExcludedSites?.addEventListener('change', () => updateSettings({ excludedSites: setExcludedSites.value.trim() }));
wireConfirmAction(btnClearProductivity, 'Clear Productivity History', () => sendCmd('productivity:clear'));

setActiveControl?.addEventListener('change', () => updateSettings({ activeDistractionControl: setActiveControl.checked }));
setIntMode?.addEventListener('change', () => updateSettings({ interventionMode: setIntMode.value }));
setAllowTabClose?.addEventListener('change', () => updateSettings({ allowTabClose: setAllowTabClose.checked }));
setAllowWinClose?.addEventListener('change', () => updateSettings({ allowWindowClose: setAllowWinClose.checked }));
setAllowMouse?.addEventListener('change', () => updateSettings({ allowMouseAutomation: setAllowMouse.checked }));
setAllowAutoInt?.addEventListener('change', () => updateSettings({ allowAutoIntervention: setAllowAutoInt.checked }));
setIntDelay?.addEventListener('input', () => {
  valIntDelay.textContent = `${setIntDelay.value}s`;
  updateSettings({ interventionDelaySec: Number(setIntDelay.value) });
});
setIntConf?.addEventListener('input', () => {
  valIntConf.textContent = `${Math.round(Number(setIntConf.value) * 100)}%`;
  updateSettings({ interventionConfidenceThreshold: Number(setIntConf.value) });
});
btnTestIntervention?.addEventListener('click', () => sendCmd('intervention:test'));
btnOverrideIntervention?.addEventListener('click', () => sendCmd('intervention:override'));

// Listen to live state broadcasts and high-FPS camera preview from overlay
window.studyBuddy.onStateUpdate((state) => {
  renderState(state);
});

window.studyBuddy.onPreviewFrame?.((src) => {
  if (previewEnabled && src) {
    previewImg.src = src;
  }
});

window.studyBuddy.onChatStream?.((ev) => {
  if (!ev?.text) return;
  const streamTextEl = document.querySelector('#streaming-chat-msg .stream-text');
  if (streamTextEl) {
    streamTextEl.textContent = ev.text;
    chatLog.scrollTop = chatLog.scrollHeight;
  }
});

// Request initial state once overlay is ready
sendCmd('state:request');
setTimeout(() => {
  if (!currentState) sendCmd('state:request');
}, 600);
