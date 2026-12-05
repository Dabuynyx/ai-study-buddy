export const DEFAULT_SETTINGS = {
  personality: 'funny', // 'friendly' | 'strict' | 'sarcastic' | 'funny' | 'drill_sergeant'
  mode: 'pomodoro', // 'pomodoro' | 'deep' | 'custom'
  studyMinutes: 25,
  breakMinutes: 5,
  dailyGoalMinutes: 120,

  volume: 0.85,
  intensity: 3, // 1..5 strictness / shouting intensity
  encouragement: 3, // 1..5 how often buddy praises focus
  checkInIntervalMin: 15, // minutes between proactive check-ins (0 = off)
  voiceName: '',
  voiceGender: 'auto', // 'auto' | 'female' | 'male'
  ttsEngine: 'auto', // 'auto' (Kokoro Neural + say fallback) | 'say'
  sttModel: 'base', // 'base' | 'tiny'
  speechRate: 1.05,
  muted: false,
  sfxEnabled: true,
  osNotifications: true,

  quietHoursEnabled: false,
  quietHoursStart: '22:00',
  quietHoursEnd: '07:00',

  cameraEnabled: true,
  cameraSensitivity: 3, // 1..5
  allowReadingDown: true,
  pauseTimerWhenAway: false,
  detectDistractingObjects: true,
  screenMonitorEnabled: true,
  customBlockedSites: '',
  customAllowedKeywords: '',
  deskCalibrated: false,
  centerYawDeg: 0,
  centerPitchDeg: 0,
  studyYawMinDeg: -38,
  studyYawMaxDeg: 38,
  tvZoneYawDeg: null,
  gracePeriodSec: 12,
  level1Sec: 15,
  level2Sec: 35,
  level3Sec: 60,
  level4Sec: 90,

  aiProvider: 'builtin', // 'builtin' | 'ollama' | 'gemini' | 'openai'
  localModel: 'onnx-community/Qwen2.5-0.5B-Instruct',
  aiApiKey: '',
  aiModel: 'gemini-2.5-flash',
  ollamaUrl: 'http://127.0.0.1:11434',

  floatingEnabled: true,
  overlayAlwaysOnTop: true,
  overlayAllSpaces: true,
  overlayClickThrough: false,
  overlayScale: 1.0,
  overlayOpacity: 1.0,
  overlayDisplayId: 'auto',
  overlayX: null,
  overlayY: null,
  overlayAnchor: 'bottom-right', // 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left'
  overlayCompact: false,
  toolbarVisible: true,
  toolbarPosition: 'bottom', // 'bottom' | 'top'
  toolbarCollapsed: false,
  theme: 'dark', // 'dark' | 'light' | 'system'
  globalShortcutsEnabled: true,

  selectedCharacterId: 'casual',
  avatarAppearance: null,
  characterPresets: [],
  selectedVoiceId: '',
  voicePitch: 1.0,
  characterVoices: {},
  customPersonalityPrompt: '',

  languageMode: 'auto', // 'auto' | 'ar' | 'en'
  arabicDialect: 'jordanian',
  arabicVoiceEngine: 'auto', // 'auto' (Neural + Majed fallback) | 'majed'
  introMuted: false,
  heardIntroductions: [],

  monitoringPaused: false,
  screenshotAnalysisEnabled: false,
  allowCloudScreenshotAnalysis: false,
  excludedApps: '1Password, Keychain Access, System Settings',
  excludedSites: 'bank, mail.google.com',
  interventionSensitivity: 3, // 1..5
  interventionCooldownSec: 180,

  activeDistractionControl: false, // Must default OFF
  interventionMode: 'notify', // 'notify' | 'ask' | 'countdown' | 'automatic' | 'strict'
  allowTabClose: false,
  allowWindowClose: false,
  allowMouseAutomation: false,
  allowAutoIntervention: false,
  interventionDelaySec: 180,
  interventionConfidenceThreshold: 0.75,
};

export function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createEmptyDayStats() {
  return {
    studiedSeconds: 0,
    sessionsCompleted: 0,
    focusSamples: 0,
    focusedSamples: 0,
    longestStreakSec: 0,
    goalCelebrated: false,
  };
}

export function mergeSettings(saved) {
  return { ...DEFAULT_SETTINGS, ...(saved || {}) };
}
