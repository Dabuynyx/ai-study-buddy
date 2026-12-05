export const INTERVENTION_MODES = ['notify', 'ask', 'countdown', 'automatic', 'strict'];
export const ALLOWED_BROWSER_APPS = ['Brave Browser', 'Google Chrome', 'Microsoft Edge', 'Arc', 'Safari'];
export const ALLOWED_BROWSER_ACTIONS = ['close_tab', 'close_window', 'focus_study_app'];

const UNSAVED_OR_SENSITIVE_MARKERS = [
  '•',
  'unsaved',
  'draft',
  'compose',
  'checkout',
  'payment',
  'billing',
  'bank',
  'docs.google.com',
  'overleaf.com',
  'figma.com',
  'notion.so',
  'mail.google.com',
];

/**
 * Protects unsaved forms, documents, compose windows, and financial pages
 * from automated closure.
 */
export function isUnsavedWorkProtected(windowTitle = '', url = '') {
  const combined = `${String(windowTitle || '')} ${String(url || '')}`.toLowerCase();
  if (/^\*\s|\s\*$/.test(String(windowTitle || ''))) return true;
  return UNSAVED_OR_SENSITIVE_MARKERS.some((marker) => combined.includes(marker));
}

/**
 * Strict validation gate for every browser/app control request.
 * Ensures default-OFF safety, browser allowlist, and unsaved-work protection.
 */
export function validateBrowserAction(action, settings = {}) {
  if (!action || typeof action !== 'object') {
    return { valid: false, reason: 'invalid_action' };
  }
  if (!ALLOWED_BROWSER_ACTIONS.includes(action.type)) {
    return { valid: false, reason: 'disallowed_action_type' };
  }
  if (settings.activeDistractionControl !== true) {
    return { valid: false, reason: 'active_control_disabled' };
  }

  if (action.type === 'focus_study_app') {
    const appName = String(action.appName || '').trim();
    if (!appName || !/^[A-Za-z0-9 ._-]{1,50}$/.test(appName)) {
      return { valid: false, reason: 'invalid_study_app' };
    }
    return { valid: true, action: { type: 'focus_study_app', appName } };
  }

  const browser = String(action.appName || '').trim();
  if (!ALLOWED_BROWSER_APPS.includes(browser)) {
    return { valid: false, reason: 'unsupported_browser' };
  }
  const url = String(action.url || '').trim();
  if (!url || !/^https?:\/\//i.test(url)) {
    return { valid: false, reason: 'missing_target_url' };
  }
  if (action.type === 'close_tab' && settings.allowTabClose !== true) {
    return { valid: false, reason: 'tab_close_disabled' };
  }
  if (action.type === 'close_window' && settings.allowWindowClose !== true) {
    return { valid: false, reason: 'window_close_disabled' };
  }
  if (isUnsavedWorkProtected(action.windowTitle, url)) {
    return { valid: false, reason: 'unsaved_work_protected' };
  }

  return {
    valid: true,
    action: {
      type: action.type,
      appName: browser,
      url,
      windowTitle: String(action.windowTitle || '').slice(0, 140),
    },
  };
}

/**
 * Decides when and how Study Buddy intervenes based on classification,
 * duration, confidence, cooldowns, overrides, and user intervention mode.
 */
export class InterventionEngine {
  constructor() {
    this.distractionStartMs = null;
    this.lastTargetKey = '';
    this.lastInterventionAtMs = 0;
    this.temporaryOverrideUntilMs = 0;
    this.lastProductiveApp = '';
    this.interventionLog = [];
  }

  setTemporaryOverride(durationMs = 15 * 60 * 1000, nowMs = Date.now()) {
    this.temporaryOverrideUntilMs = nowMs + Math.max(60000, durationMs);
    this.distractionStartMs = null;
  }

  clearDistractionStreak() {
    this.distractionStartMs = null;
    this.lastTargetKey = '';
  }

  logIntervention(entry) {
    this.interventionLog.unshift({
      timestamp: Date.now(),
      ...entry,
    });
    if (this.interventionLog.length > 50) {
      this.interventionLog.length = 50;
    }
  }

  getLog() {
    return this.interventionLog.slice();
  }

  evaluate(classification, { timerPhase = 'study', studyGoal = '', nowMs = Date.now(), settings = {}, inQuietHours = false } = {}) {
    if (!classification || classification.excluded || settings.monitoringPaused) {
      this.clearDistractionStreak();
      return { action: 'none', reason: 'excluded_or_paused' };
    }

    if (timerPhase === 'break' || classification.category === 'break') {
      this.clearDistractionStreak();
      return { action: 'none', reason: 'break' };
    }

    if (classification.category === 'productive') {
      if (classification.appName) this.lastProductiveApp = classification.appName;
      this.clearDistractionStreak();
      return { action: 'none', reason: 'productive' };
    }

    if (nowMs < this.temporaryOverrideUntilMs) {
      return { action: 'none', reason: 'manual_override' };
    }

    if (inQuietHours || timerPhase !== 'study') {
      return { action: 'none', reason: inQuietHours ? 'quiet_hours' : 'not_studying_phase' };
    }

    const cooldownMs = Math.max(30, Number(settings.interventionCooldownSec || 180)) * 1000;
    if (this.lastInterventionAtMs > 0 && nowMs - this.lastInterventionAtMs < cooldownMs) {
      return { action: 'none', reason: 'cooldown' };
    }

    // Uncertain classifications ask rather than accuse/close
    if (classification.uncertain) {
      return { action: 'none', reason: 'uncertain_skip' };
    }

    if (classification.category !== 'distracting') {
      this.clearDistractionStreak();
      return { action: 'none', reason: 'neutral' };
    }

    const targetKey = `${classification.appName}|${classification.url || classification.label}`;
    if (targetKey !== this.lastTargetKey || this.distractionStartMs === null) {
      this.distractionStartMs = nowMs;
      this.lastTargetKey = targetKey;
    }

    const sens = Math.max(1, Math.min(5, Number(settings.interventionSensitivity || 3)));
    const sensitivityFactor = sens >= 5 ? 0.5 : sens === 4 ? 0.75 : sens === 3 ? 1.0 : sens === 2 ? 1.35 : 1.75;
    const baseDelaySec = Number(settings.interventionDelaySec ?? 180);
    const requiredMs = Math.max(15, Math.round(baseDelaySec * sensitivityFactor)) * 1000;

    const elapsedMs = nowMs - this.distractionStartMs;
    if (elapsedMs < requiredMs) {
      return { action: 'none', reason: 'below_duration_threshold', elapsedMs, requiredMs };
    }

    const threshold = Number(settings.interventionConfidenceThreshold ?? 0.75);
    if (Number(classification.confidence || 0) < threshold) {
      this.lastInterventionAtMs = nowMs;
      return {
        action: 'ask_clarify',
        message: `Are you using ${classification.label} for your ${studyGoal || 'study'} work right now?`,
        target: classification,
      };
    }

    this.lastInterventionAtMs = nowMs;
    const goalText = studyGoal ? ` your ${studyGoal} session` : ' studying';
    const label = classification.label || classification.appName || 'distracting content';

    if (settings.activeDistractionControl !== true) {
      return {
        action: 'notify',
        message: `Hey, you've been on ${label} for a while. Want to get back to${goalText}?`,
        target: classification,
      };
    }

    const mode = INTERVENTION_MODES.includes(settings.interventionMode) ? settings.interventionMode : 'notify';
    const canCloseTab =
      settings.allowTabClose === true &&
      ALLOWED_BROWSER_APPS.includes(classification.appName) &&
      Boolean(classification.url) &&
      !isUnsavedWorkProtected(classification.windowTitle, classification.url);

    if (mode === 'notify' || !canCloseTab) {
      return {
        action: 'notify',
        message: `Hey, you've spent a while on ${label}. Ready to jump back to${goalText}?`,
        target: classification,
      };
    }

    if (mode === 'ask') {
      return {
        action: 'ask_close',
        message: `You're spending time on ${label}. Would you like me to close that tab?`,
        target: classification,
        studyApp: this.lastProductiveApp,
      };
    }

    if (mode === 'countdown') {
      return {
        action: 'start_countdown',
        countdownSec: 8,
        message: `Closing ${label} in 8s unless you cancel...`,
        target: classification,
        studyApp: this.lastProductiveApp,
      };
    }

    // 'automatic' (requires allowAutoIntervention) or 'strict'
    if (mode === 'automatic' && settings.allowAutoIntervention !== true) {
      return {
        action: 'ask_close',
        message: `You've been on ${label}. Want me to close it?`,
        target: classification,
        studyApp: this.lastProductiveApp,
      };
    }

    return {
      action: 'close_tab',
      message: `Closed distracting tab (${label}) to protect${goalText}.`,
      target: classification,
      studyApp: this.lastProductiveApp,
    };
  }
}
