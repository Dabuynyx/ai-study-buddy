import test from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_SETTINGS, mergeSettings } from '../shared/defaults.mjs';
import { classifyScreenActivity } from '../shared/screen-monitor.mjs';
import { ProductivityTracker } from '../shared/productivity-tracker.mjs';
import {
  InterventionEngine,
  validateBrowserAction,
  isUnsavedWorkProtected,
} from '../shared/intervention-engine.mjs';
import { analyzeFeedbackAndPreferences } from '../shared/feedback-learner.mjs';

test('Screen monitor distinguishes Brave studying, PDFs, university, programming, and entertainment', () => {
  // Brave used for derivatives lecture -> productive, high goal relevance
  const calcVideo = classifyScreenActivity(
    {
      appName: 'Brave Browser',
      windowTitle: 'Derivatives and Chain Rule Lecture - YouTube',
      url: 'https://www.youtube.com/watch?v=abc123',
    },
    DEFAULT_SETTINGS,
    { timerPhase: 'study', studyGoal: 'calculus derivatives' }
  );
  assert.equal(calcVideo.category, 'productive');
  assert.equal(calcVideo.activityType, 'educational_video');
  assert.equal(calcVideo.goalRelevance, 'high');

  // Brave used for Canvas university portal -> productive university_platform
  const canvas = classifyScreenActivity(
    {
      appName: 'Brave Browser',
      windowTitle: 'MATH 201 Dashboard',
      url: 'https://canvas.university.edu/courses/101',
    },
    DEFAULT_SETTINGS
  );
  assert.equal(canvas.category, 'productive');
  assert.equal(canvas.activityType, 'university_platform');

  // PDF reader -> reading_pdf
  const pdf = classifyScreenActivity(
    { appName: 'Preview', windowTitle: 'Lecture4_Derivatives.pdf', url: '' },
    DEFAULT_SETTINGS,
    { studyGoal: 'calculus derivatives' }
  );
  assert.equal(pdf.category, 'productive');
  assert.equal(pdf.activityType, 'reading_pdf');
  assert.equal(pdf.goalRelevance, 'high');

  // Coding docs -> documentation
  const mdn = classifyScreenActivity(
    { appName: 'Brave Browser', windowTitle: 'Array.prototype.map - MDN', url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript' },
    DEFAULT_SETTINGS
  );
  assert.equal(mdn.category, 'productive');
  assert.equal(mdn.activityType, 'documentation');

  // Gaming -> gaming distraction
  const game = classifyScreenActivity({ appName: 'Steam', windowTitle: 'Counter-Strike', url: '' }, DEFAULT_SETTINGS);
  assert.equal(game.category, 'distracting');
  assert.equal(game.activityType, 'gaming');
});

test('Screen monitor detects short-form videos, legitimate breaks, brief social checks, and permission denial', () => {
  const reels = classifyScreenActivity(
    { appName: 'Brave Browser', windowTitle: 'Instagram Reels', url: 'https://www.instagram.com/reels/xyz' },
    DEFAULT_SETTINGS,
    { timerPhase: 'study', studyGoal: 'cybersecurity' }
  );
  assert.equal(reels.category, 'distracting');
  assert.equal(reels.activityType, 'short_form_video');
  assert.equal(reels.isShortForm, true);

  const tiktok = classifyScreenActivity(
    { appName: 'Brave Browser', windowTitle: 'For You', url: 'https://www.tiktok.com/@creator' },
    DEFAULT_SETTINGS
  );
  assert.equal(tiktok.isShortForm, true);
  assert.equal(tiktok.category, 'distracting');

  // Brief Instagram DM check (<90s) is neutral, not flagged distracting
  const briefDm = classifyScreenActivity(
    { appName: 'Brave Browser', windowTitle: 'Instagram Direct', url: 'https://www.instagram.com/direct/inbox/' },
    DEFAULT_SETTINGS,
    { timerPhase: 'study', briefSocialElapsedSec: 25 }
  );
  assert.equal(briefDm.category, 'neutral');
  assert.equal(briefDm.isBriefSocial, true);

  // Legitimate break never flags distraction
  const onBreak = classifyScreenActivity(
    { appName: 'Brave Browser', windowTitle: 'Netflix', url: 'https://www.netflix.com/' },
    DEFAULT_SETTINGS,
    { timerPhase: 'break' }
  );
  assert.equal(onBreak.category, 'break');

  // Missing macOS permissions (empty info) -> uncertain & unconfirmed
  const denied = classifyScreenActivity({ appName: '', windowTitle: '', url: '' }, DEFAULT_SETTINGS);
  assert.equal(denied.category, 'neutral');
  assert.equal(denied.uncertain, true);
  assert.equal(denied.confirmed, false);
});

test('Privacy exclusions & monitoring pause prevent tracking private windows', () => {
  const bank = classifyScreenActivity(
    { appName: 'Brave Browser', windowTitle: 'Online Banking Sign In', url: 'https://mybank.com/login' },
    DEFAULT_SETTINGS
  );
  assert.equal(bank.excluded, true);
  assert.equal(bank.category, 'neutral');

  const pwManager = classifyScreenActivity(
    { appName: '1Password', windowTitle: 'Vault', url: '' },
    DEFAULT_SETTINGS
  );
  assert.equal(pwManager.excluded, true);

  const paused = classifyScreenActivity(
    { appName: 'Brave Browser', windowTitle: 'Instagram Reels', url: 'https://www.instagram.com/reels/123' },
    { ...DEFAULT_SETTINGS, monitoringPaused: true }
  );
  assert.equal(paused.excluded, true);
});

test('ProductivityTracker computes confirmed vs estimated productivity, top app, and clear history', () => {
  const tracker = new ProductivityTracker();
  const prod = { category: 'productive', activityType: 'reading_pdf', appName: 'Preview', goalRelevance: 'high', confirmed: true, uncertain: false };
  const dist = { category: 'distracting', activityType: 'short_form_video', appName: 'Brave Browser', confirmed: true, uncertain: false };
  const est = { category: 'neutral', activityType: 'general', appName: 'Brave Browser', confirmed: false, uncertain: true };

  tracker.recordSample(prod, 600, { studyGoal: 'calculus' });
  tracker.recordSample(dist, 120, { studyGoal: 'calculus' });
  tracker.recordSample({ category: 'break', activityType: 'break', excluded: false, confirmed: true }, 300);
  tracker.recordSample(est, 180);
  tracker.recordSample({ category: 'neutral', excluded: true }, 60); // excluded ignored

  const sum = tracker.getSessionSummary();
  assert.equal(sum.goal, 'calculus');
  assert.equal(sum.productiveSec, 600);
  assert.equal(sum.distractionSec, 120);
  assert.equal(sum.breakSec, 300);
  assert.equal(sum.topProductiveApp, 'Preview');
  assert.equal(sum.mainActivity, 'reading_pdf');
  assert.equal(sum.confirmedPct, 85); // 1020 / 1200

  tracker.finalizeSession();
  assert.equal(tracker.sessionsHistory.length, 1);
  tracker.clearHistory();
  assert.equal(tracker.sessionsHistory.length, 0);
  assert.equal(tracker.getSessionSummary().totalSec, 0);
});

test('FeedbackLearner captures coursework allowances and distraction delay preferences', () => {
  const course = analyzeFeedbackAndPreferences(
    "I'm watching this because it's part of my cybersecurity course.",
    { activeHost: 'youtube.com', customAllowedKeywords: 'calculus' }
  );
  assert.equal(course.kind, 'feedback');
  assert.equal(course.memories[0].category, 'learning_habit');
  assert.match(course.settingUpdates.customAllowedKeywords, /youtube\.com/);

  const delay = analyzeFeedbackAndPreferences(
    "Don't remind me about distractions unless I've been away from studying for 15 minutes."
  );
  assert.equal(delay.kind, 'preference');
  assert.equal(delay.settingUpdates.interventionDelaySec, 900);
});

test('Active Distraction Control defaults OFF, enforces modes/cooldowns/overrides, and protects unsaved work', () => {
  // Default settings keep automation strictly OFF
  assert.equal(DEFAULT_SETTINGS.activeDistractionControl, false);
  assert.equal(DEFAULT_SETTINGS.allowTabClose, false);
  assert.equal(DEFAULT_SETTINGS.allowWindowClose, false);
  assert.equal(DEFAULT_SETTINGS.allowMouseAutomation, false);
  assert.equal(DEFAULT_SETTINGS.allowAutoIntervention, false);
  assert.equal(DEFAULT_SETTINGS.screenshotAnalysisEnabled, false);

  const engine = new InterventionEngine();
  const reels = {
    category: 'distracting',
    label: 'Instagram Reels',
    appName: 'Brave Browser',
    windowTitle: 'Instagram Reels',
    url: 'https://www.instagram.com/reels/123',
    confidence: 0.94,
  };

  // Below duration threshold -> none
  const s1 = mergeSettings({ interventionDelaySec: 120, interventionCooldownSec: 180 });
  assert.equal(engine.evaluate(reels, { timerPhase: 'study', nowMs: 0, settings: s1 }).action, 'none');

  // After duration with default activeDistractionControl=false -> gentle notify only
  const notifyOnly = engine.evaluate(reels, { timerPhase: 'study', studyGoal: 'calculus', nowMs: 130000, settings: s1 });
  assert.equal(notifyOnly.action, 'notify');
  assert.match(notifyOnly.message, /calculus/);

  // Cooldown suppresses immediate repeat
  assert.equal(engine.evaluate(reels, { timerPhase: 'study', nowMs: 140000, settings: s1 }).action, 'none');

  // Countdown mode after cooldown -> start_countdown
  const sCountdown = mergeSettings({
    activeDistractionControl: true,
    allowTabClose: true,
    interventionMode: 'countdown',
    interventionDelaySec: 30,
    interventionCooldownSec: 30,
  });
  engine.clearDistractionStreak();
  engine.evaluate(reels, { timerPhase: 'study', nowMs: 300000, settings: sCountdown });
  const cd = engine.evaluate(reels, { timerPhase: 'study', nowMs: 335000, settings: sCountdown });
  assert.equal(cd.action, 'start_countdown');

  // Manual override silences interventions for 15 minutes
  engine.setTemporaryOverride(15 * 60 * 1000, 340000);
  assert.equal(engine.evaluate(reels, { timerPhase: 'study', nowMs: 400000, settings: sCountdown }).action, 'none');

  // Unsaved work protection blocks closing compose/docs/unsaved tabs
  assert.equal(isUnsavedWorkProtected('• index.html — VS Code', ''), true);
  assert.equal(isUnsavedWorkProtected('Calculus Notes', 'https://docs.google.com/document/d/123'), true);
  assert.equal(isUnsavedWorkProtected('Instagram Reels', 'https://www.instagram.com/reels/123'), false);

  // Strict action validation blocks disabled settings, non-allowlisted browsers, and unsaved docs
  assert.equal(validateBrowserAction({ type: 'close_tab', appName: 'Brave Browser', url: 'https://instagram.com/reels/1' }, DEFAULT_SETTINGS).valid, false);
  assert.equal(validateBrowserAction({ type: 'close_tab', appName: 'UnknownBrowser', url: 'https://instagram.com/reels/1' }, sCountdown).valid, false);
  assert.equal(validateBrowserAction({ type: 'close_tab', appName: 'Brave Browser', url: 'https://docs.google.com/document/1', windowTitle: 'Draft' }, sCountdown).valid, false);
  assert.equal(validateBrowserAction({ type: 'close_tab', appName: 'Brave Browser', url: 'https://www.instagram.com/reels/1', windowTitle: 'Instagram Reels' }, sCountdown).valid, true);
});
