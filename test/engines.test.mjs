import test from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_SETTINGS, createEmptyDayStats } from '../shared/defaults.mjs';
import { AttentionEngine, isQuietHours, evaluatePresenceTimerAction } from '../shared/attention-engine.mjs';
import { TimerEngine } from '../shared/timer-engine.mjs';
import { PERSONALITIES, pickLine, generateBuiltinReply } from '../shared/personality.mjs';
import { parseVoiceCommand } from '../shared/voice-commands.mjs';
import { classifyScreenActivity } from '../shared/screen-monitor.mjs';
import { EmotionEngine } from '../shared/emotion-engine.mjs';
import { splitSentences, computeWordTimings, getActiveWordIndex } from '../shared/speech-sync.mjs';
import { classifyIntent, validateLlmIntent, executeStructuredIntent, extractDurationMinutes } from '../shared/command-interpreter.mjs';

test('AttentionEngine allows looking down to read/write notes without flagging distraction', () => {
  const engine = new AttentionEngine();
  const settings = { ...DEFAULT_SETTINGS, allowReadingDown: true };

  const res = engine.update(
    { facePresent: true, yawRatio: 0.05, pitchRatio: 0.3, eyesClosed: false },
    1000,
    settings,
    true
  );

  assert.equal(res.state, 'reading_writing');
  assert.equal(res.escalationLevel, 0);
  assert.equal(res.events.length, 0);

  // Steep notebook reading with collapsed calibration + bogus tvZoneYawDeg: 0 + lowered eyelids + head bowed out of face crop
  const narrowCalSettings = {
    ...DEFAULT_SETTINGS,
    allowReadingDown: true,
    deskCalibrated: true,
    centerYawDeg: 4.2,
    centerPitchDeg: 2.2,
    studyYawMinDeg: 3.1,
    studyYawMaxDeg: 4.0,
    tvZoneYawDeg: 0,
  };
  const steepDown = engine.update(
    { facePresent: true, yawDeg: -18, pitchDeg: 46, eyesClosed: true, systemIdleSec: 25 },
    8000,
    narrowCalSettings,
    true
  );
  assert.equal(steepDown.state, 'reading_writing');
  assert.equal(steepDown.escalationLevel, 0);

  const bowedNotebook = engine.update(
    { facePresent: false, personAtDesk: true, bookPresent: true, systemIdleSec: 30 },
    15000,
    narrowCalSettings,
    true
  );
  assert.equal(bowedNotebook.state, 'reading_writing');
  assert.equal(bowedNotebook.escalationLevel, 0);

  // Leaving desk completely (no face, no person, no book) still marks away
  const leftDesk = engine.update(
    { facePresent: false, personAtDesk: false, bookPresent: false, systemIdleSec: 30 },
    20000,
    narrowCalSettings,
    true
  );
  assert.equal(leftDesk.state, 'away');

  // Auto-pause on leaving frame & auto-resume on returning apply ONLY to 'study' focus sessions, never breaks or manual pauses
  let s = { unpresentFrames: 0, presentFrames: 0, autoPausedByAway: false };
  s = evaluatePresenceTimerAction({ enabled: true, phase: 'study', status: 'running', isPresent: false, ...s });
  assert.equal(s.action, null);
  s = evaluatePresenceTimerAction({ enabled: true, phase: 'study', status: 'running', isPresent: false, ...s });
  assert.equal(s.action, 'pause');
  assert.equal(s.autoPausedByAway, true);

  s = evaluatePresenceTimerAction({ enabled: true, phase: 'study', status: 'paused', isPresent: true, ...s });
  assert.equal(s.action, null);
  s = evaluatePresenceTimerAction({ enabled: true, phase: 'study', status: 'paused', isPresent: true, ...s });
  assert.equal(s.action, 'resume');
  assert.equal(s.autoPausedByAway, false);

  // Break phase never pauses on leaving and never resumes on returning
  let b = evaluatePresenceTimerAction({ enabled: true, phase: 'break', status: 'running', isPresent: false, unpresentFrames: 5 });
  assert.equal(b.action, null);
  b = evaluatePresenceTimerAction({ enabled: true, phase: 'break', status: 'paused', isPresent: true, presentFrames: 5, autoPausedByAway: true });
  assert.equal(b.action, null);

  // Manual study pause (autoPausedByAway: false) does not auto-resume when walking in front of camera
  const manual = evaluatePresenceTimerAction({ enabled: true, phase: 'study', status: 'paused', isPresent: true, presentFrames: 5, autoPausedByAway: false });
  assert.equal(manual.action, null);
});

test('AttentionEngine treats brief look-away (< gracePeriodSec) as thinking without escalating', () => {
  const engine = new AttentionEngine();
  const settings = { ...DEFAULT_SETTINGS, gracePeriodSec: 12, level1Sec: 15 };

  // Distracted off-desk at t=0, t=8000ms (8s < 12s grace)
  engine.update({ facePresent: true, yawRatio: 0.9, pitchRatio: 0, eyesClosed: false }, 0, settings, true);
  const res = engine.update(
    { facePresent: true, yawRatio: 0.9, pitchRatio: 0, eyesClosed: false },
    8000,
    settings,
    true
  );

  assert.equal(res.state, 'thinking');
  assert.equal(res.escalationLevel, 0);
  assert.equal(res.events.length, 0);
});

test('AttentionEngine escalates L1 -> L2 -> L3 -> L4 and resets cleanly on sustained refocus', () => {
  const engine = new AttentionEngine();
  const settings = {
    ...DEFAULT_SETTINGS,
    gracePeriodSec: 12,
    level1Sec: 15,
    level2Sec: 35,
    level3Sec: 60,
    level4Sec: 90,
  };

  const awayObs = { facePresent: true, yawRatio: 0.85, pitchRatio: 0, eyesClosed: false };
  const focusedObs = { facePresent: true, yawRatio: 0.02, pitchRatio: 0.02, eyesClosed: false };

  engine.update(awayObs, 0, settings, true);

  const l1 = engine.update(awayObs, 16000, settings, true);
  assert.equal(l1.escalationLevel, 1);
  assert.equal(l1.events[0]?.type, 'distraction_escalation');
  assert.equal(l1.events[0]?.level, 1);

  const l2 = engine.update(awayObs, 36000, settings, true);
  assert.equal(l2.escalationLevel, 2);
  assert.equal(l2.events[0]?.level, 2);

  const l3 = engine.update(awayObs, 62000, settings, true);
  assert.equal(l3.escalationLevel, 3);
  assert.equal(l3.events[0]?.level, 3);

  const l4 = engine.update(awayObs, 91000, settings, true);
  assert.equal(l4.escalationLevel, 4);
  assert.equal(l4.events[0]?.level, 4);

  // Brief 1s look back does not immediately clear escalation
  const briefRefocus = engine.update(focusedObs, 92000, settings, true);
  assert.equal(briefRefocus.escalationLevel, 4);

  // >= 2.5s continuous focus clears escalation and emits refocused
  const fullRefocus = engine.update(focusedObs, 95000, settings, true);
  assert.equal(fullRefocus.escalationLevel, 0);
  assert.equal(fullRefocus.events[0]?.type, 'refocused');
});

test('isQuietHours handles both daytime and overnight wraparound windows', () => {
  const overnight = { quietHoursEnabled: true, quietHoursStart: '22:00', quietHoursEnd: '07:00' };
  assert.equal(isQuietHours(new Date('2026-12-02T23:30:00'), overnight), true);
  assert.equal(isQuietHours(new Date('2026-12-02T06:15:00'), overnight), true);
  assert.equal(isQuietHours(new Date('2026-12-02T14:00:00'), overnight), false);
});

test('TimerEngine fires check-ins, 5-min warning, session completion, break overdue, and daily goal', () => {
  const settings = {
    ...DEFAULT_SETTINGS,
    mode: 'custom',
    studyMinutes: 20,
    breakMinutes: 5,
    checkInIntervalMin: 10,
    dailyGoalMinutes: 20,
  };
  const stats = createEmptyDayStats();
  const timer = new TimerEngine(settings);

  const startEv = timer.start(settings);
  assert.equal(startEv[0].type, 'session_start');

  // Advance 10 minutes -> check_in
  let seen = [];
  for (let i = 0; i < 600; i++) {
    seen.push(...timer.tick(1, settings, stats).map((e) => e.type));
  }
  assert.ok(seen.includes('check_in'));

  // Advance another 5 minutes (15m elapsed, 5m left) -> five_min_left
  seen = [];
  for (let i = 0; i < 300; i++) {
    seen.push(...timer.tick(1, settings, stats).map((e) => e.type));
  }
  assert.ok(seen.includes('five_min_left'));

  // Advance final 5 minutes -> goal_complete, session_complete, break_start
  seen = [];
  for (let i = 0; i < 300; i++) {
    seen.push(...timer.tick(1, settings, stats).map((e) => e.type));
  }
  assert.ok(seen.includes('goal_complete'));
  assert.ok(seen.includes('session_complete'));
  assert.ok(seen.includes('break_start'));
  assert.equal(stats.sessionsCompleted, 1);

  // Advance break (5m) + 65s overdue -> break_complete and break_overdue
  seen = [];
  for (let i = 0; i < 365; i++) {
    seen.push(...timer.tick(1, settings, stats).map((e) => e.type));
  }
  assert.ok(seen.includes('break_complete'));
  assert.ok(seen.includes('break_overdue'));
});

test('All 5 personalities have complete line banks and offline conversational replies', () => {
  const requiredCategories = [
    'sessionStart',
    'focusedPraise',
    'checkIn',
    'fiveMinLeft',
    'longStudyBreak',
    'sessionComplete',
    'breakStart',
    'welcomeBack',
    'breakOverdue',
    'goalComplete',
    'drowsy',
    'distractedL1',
    'distractedL2',
    'distractedL3',
    'distractedL4',
    'phoneDetectedL2',
    'phoneDetectedL3',
    'phoneDetectedL4',
    'screenDetectedL2',
    'screenDetectedL3',
    'screenDetectedL4',
    'smileMirror',
    'yawnConcern',
  ];

  for (const [id, p] of Object.entries(PERSONALITIES)) {
    for (const cat of requiredCategories) {
      assert.ok(Array.isArray(p.lines[cat]) && p.lines[cat].length > 0, `${id} missing ${cat}`);
      for (const line of p.lines[cat]) {
        assert.ok(!/\bps+t\b/i.test(line), `${id}.${cat} should not contain psst: ${line}`);
      }
    }
    const line = pickLine(id, 'distractedL3');
    assert.ok(line.length > 0);
    const reply = generateBuiltinReply('How am I doing today?', { studiedSeconds: 1800, dailyGoalMinutes: 60 }, id);
    assert.ok(reply.includes('30'));
  }

  const hruReply = generateBuiltinReply('hru', { feeling: 'proud' }, 'funny');
  assert.ok(hruReply.length > 0 && !/hit start session/i.test(hruReply));

  const howReply = generateBuiltinReply('how are you?', {}, 'friendly');
  assert.ok(howReply.length > 0 && !/hit start session/i.test(howReply));

  const mathReply = generateBuiltinReply('what is 25 * 4?', {}, 'friendly');
  assert.ok(mathReply.includes('100'));

  const f1 = generateBuiltinReply('random topic alpha', {}, 'funny');
  const f2 = generateBuiltinReply('random topic beta', {}, 'funny');
  assert.notEqual(f1, f2);
});

test('AttentionEngine detects sustained phone holding, escalates L2->L3->L4, and clears on put down', () => {
  const engine = new AttentionEngine();
  const settings = { ...DEFAULT_SETTINGS, detectDistractingObjects: true };

  const phoneObs = {
    facePresent: true,
    yawRatio: 0.05,
    pitchRatio: 0.05,
    eyesClosed: false,
    distractingObject: { label: 'cell phone', score: 0.72 },
  };
  const cleanObs = {
    facePresent: true,
    yawRatio: 0.02,
    pitchRatio: 0.02,
    eyesClosed: false,
    distractingObject: null,
  };

  // < 2.5s glimpse should not trigger
  engine.update(phoneObs, 0, settings, true);
  const brief = engine.update(phoneObs, 1500, settings, true);
  assert.equal(brief.escalationLevel, 0);

  // >= 3s -> Level 2 phone_detected
  const l2 = engine.update(phoneObs, 3500, settings, true);
  assert.equal(l2.state, 'phone_detected');
  assert.equal(l2.escalationLevel, 2);
  assert.equal(l2.events[0]?.reason, 'phone');

  // >= 12s -> Level 3
  const l3 = engine.update(phoneObs, 13000, settings, true);
  assert.equal(l3.escalationLevel, 3);

  // >= 25s -> Level 4
  const l4 = engine.update(phoneObs, 26000, settings, true);
  assert.equal(l4.escalationLevel, 4);

  // Put phone down and refocus for >= 2.5s
  engine.update(cleanObs, 27000, settings, true);
  const refocused = engine.update(cleanObs, 30000, settings, true);
  assert.equal(refocused.state, 'focused');
  assert.equal(refocused.escalationLevel, 0);
  assert.equal(refocused.events[0]?.type, 'refocused');
});

test('parseVoiceCommand parses control commands and leaves normal chat as null', () => {
  assert.equal(parseVoiceCommand('Start the session please.')?.type, 'timer:start');
  assert.equal(parseVoiceCommand('pause session')?.type, 'timer:pause');
  assert.equal(parseVoiceCommand('resume studying')?.type, 'timer:resume');
  assert.equal(parseVoiceCommand('reset timer')?.type, 'timer:reset');
  assert.equal(parseVoiceCommand('take a break')?.type, 'timer:skip');

  const custom = parseVoiceCommand('set timer to 45 minutes');
  assert.equal(custom?.type, 'timer:setCustom');
  assert.equal(custom?.payload?.minutes, 45);

  assert.equal(parseVoiceCommand('mute')?.type, 'audio:mute');
  assert.equal(parseVoiceCommand('unmute')?.type, 'audio:unmute');
  assert.equal(parseVoiceCommand('turn off camera')?.type, 'camera:off');
  assert.equal(parseVoiceCommand('turn on camera')?.type, 'camera:on');

  const pers = parseVoiceCommand('switch to drill sergeant mode');
  assert.equal(pers?.type, 'personality:set');
  assert.equal(pers?.payload?.personality, 'drill_sergeant');

  assert.equal(parseVoiceCommand("I'm back")?.type, 'buddy:acknowledge');
  assert.equal(parseVoiceCommand('open settings')?.type, 'window:openPanel');

  // Normal conversational sentences should go to chat
  assert.equal(parseVoiceCommand('How am I doing today?'), null);
  assert.equal(parseVoiceCommand('I am feeling tired and stuck on calculus'), null);
  assert.equal(parseVoiceCommand('turn off screen monitoring')?.type, 'screen:off');
  assert.equal(parseVoiceCommand('enable screen monitoring')?.type, 'screen:on');
});

test('classifyScreenActivity distinguishes study videos from distracting sites/apps', () => {
  const eduYt = classifyScreenActivity({
    appName: 'Brave Browser',
    windowTitle: 'Learn HTML in 1 hour - YouTube',
    url: 'https://www.youtube.com/watch?v=HD13eq_Pmp8',
  });
  assert.equal(eduYt.category, 'productive');

  const shorts = classifyScreenActivity({
    appName: 'Brave Browser',
    windowTitle: 'Funny clip',
    url: 'https://www.youtube.com/shorts/abc123',
  });
  assert.equal(shorts.category, 'distracting');

  const insta = classifyScreenActivity({
    appName: 'Google Chrome',
    windowTitle: 'Instagram',
    url: 'https://www.instagram.com/',
  });
  assert.equal(insta.category, 'distracting');

  const code = classifyScreenActivity({
    appName: 'Visual Studio Code',
    windowTitle: 'index.html',
    url: '',
  });
  assert.equal(code.category, 'productive');

  const customBlocked = classifyScreenActivity(
    { appName: 'Safari', windowTitle: 'Chess', url: 'https://www.chess.com/play' },
    { customBlockedSites: 'chess.com' }
  );
  assert.equal(customBlocked.category, 'distracting');
});

test('AttentionEngine escalates sustained distracting screen tabs and clears on return', () => {
  const engine = new AttentionEngine();
  const settings = { ...DEFAULT_SETTINGS, cameraEnabled: false, screenMonitorEnabled: true };

  const badObs = { screenActivity: { category: 'distracting', label: 'Instagram' } };
  const goodObs = { screenActivity: { category: 'productive', label: 'Study Video (YouTube)' } };

  // < 8s grace -> no escalation
  engine.update(badObs, 0, settings, true);
  const grace = engine.update(badObs, 5000, settings, true);
  assert.equal(grace.escalationLevel, 0);

  // >= 10s -> L2
  const l2 = engine.update(badObs, 11000, settings, true);
  assert.equal(l2.state, 'screen_distracted');
  assert.equal(l2.escalationLevel, 2);
  assert.equal(l2.events[0]?.reason, 'screen');
  assert.equal(l2.events[0]?.screenLabel, 'Instagram');

  // >= 28s -> L3
  const l3 = engine.update(badObs, 29000, settings, true);
  assert.equal(l3.escalationLevel, 3);

  // >= 50s -> L4
  const l4 = engine.update(badObs, 52000, settings, true);
  assert.equal(l4.escalationLevel, 4);

  // Return to study tab -> refocused
  const back = engine.update(goodObs, 54000, settings, true);
  assert.equal(back.escalationLevel, 0);
  assert.equal(back.events[0]?.type, 'refocused');
});

test('AttentionEngine supports 3-screen calibration, input fusion, and TV zone detection', () => {
  const engine = new AttentionEngine();
  const settings = {
    ...DEFAULT_SETTINGS,
    deskCalibrated: true,
    centerYawDeg: 0,
    studyYawMinDeg: -42,
    studyYawMaxDeg: 40,
    tvZoneYawDeg: 68,
  };

  // Looking at left/right study monitors stays focused (no false alarm!)
  const leftScreen = engine.update({ facePresent: true, yawDeg: -38, pitchDeg: 4, systemIdleSec: 15 }, 1000, settings, true);
  assert.equal(leftScreen.state, 'focused');
  assert.equal(leftScreen.escalationLevel, 0);

  // Actively typing suppresses even slightly wider turns
  const activeTyping = engine.update({ facePresent: true, yawDeg: 48, pitchDeg: 5, systemIdleSec: 1 }, 2000, settings, true);
  assert.equal(activeTyping.state, 'focused');

  // Turning full-on right toward calibrated TV zone while idle escalates
  const tvObs = { facePresent: true, yawDeg: 70, pitchDeg: 0, systemIdleSec: 20 };
  engine.update(tvObs, 10000, settings, true);
  const tvL2 = engine.update(tvObs, 22000, settings, true);
  assert.equal(tvL2.state, 'tv_distracted');
  assert.equal(tvL2.escalationLevel, 2);
  assert.equal(tvL2.events[0]?.reason, 'tv');
});

test('EmotionEngine evolves feelings and serializes/restores cleanly', () => {
  const emo = new EmotionEngine();
  emo.onEvent('session_start');
  assert.ok(emo.excitement > 0.5);

  emo.onEvent('user_smile');
  const prevPride = emo.pride;
  emo.tick(60, { studying: true, continuousStudySec: 60 });
  assert.ok(emo.pride > prevPride);

  emo.onEvent('distraction', { level: 4 });
  assert.ok(emo.frustration > 0.4);

  const json = emo.toJSON();
  const restored = new EmotionEngine();
  restored.restore(json);
  assert.equal(restored.toJSON().pride, json.pride);
  assert.equal(restored.toJSON().frustration, json.frustration);
});

test('TimerEngine persists and restores paused, brief-offline, and long-offline sessions', () => {
  const timer = new TimerEngine(DEFAULT_SETTINGS);
  timer.start(DEFAULT_SETTINGS);
  timer.tick(300, DEFAULT_SETTINGS, createEmptyDayStats()); // 20:00 remaining
  const saved = timer.toJSON(100000);

  // Brief restart (< 120s offline) keeps running and subtracts offline elapsed
  const tBrief = new TimerEngine(DEFAULT_SETTINGS);
  const rBrief = tBrief.restore(saved, 125000, DEFAULT_SETTINGS); // 25s offline
  assert.equal(rBrief.restored, true);
  assert.equal(rBrief.wasRunning, true);
  assert.equal(tBrief.status, 'running');
  assert.equal(tBrief.remainingSec, 1175);

  // Long offline (>= 120s) restores paused without eating session time
  const tLong = new TimerEngine(DEFAULT_SETTINGS);
  const rLong = tLong.restore(saved, 500000, DEFAULT_SETTINGS); // 400s offline
  assert.equal(rLong.restored, true);
  assert.equal(rLong.autoPaused, true);
  assert.equal(tLong.status, 'paused');
  assert.equal(tLong.remainingSec, 1200);
});

test('speech-sync splits natural sentences, computes exact word timings, and tracks active word index', () => {
  const sentences = splitSentences('Great job on 2.5 chapters, Dr. Smith! Wait. Keep going with the next section.');
  assert.equal(sentences.length, 2);
  assert.ok(sentences[0].includes('2.5'));
  assert.ok(sentences[0].includes('Dr. Smith!'));

  const timings = computeWordTimings('Stay focused, we got this!', 2.0);
  assert.equal(timings.length, 5);
  assert.equal(timings[0].startSec, 0);
  assert.ok(Math.abs(timings[timings.length - 1].endSec - 2.0) < 1e-6);

  // Monotonic non-overlapping intervals
  for (let i = 1; i < timings.length; i++) {
    assert.ok(timings[i].startSec >= timings[i - 1].endSec - 1e-6);
  }

  assert.equal(getActiveWordIndex(timings, 0), 0);
  assert.equal(getActiveWordIndex(timings, 1.99), 4);
  assert.equal(getActiveWordIndex([], 0.5), -1);
});

test('TimerEngine keeps study & break timers independent and handles restart, new session, pause, resume, extend, complete', () => {
  const settings = { ...DEFAULT_SETTINGS, mode: 'pomodoro' }; // 25m study, 5m break
  const stats = createEmptyDayStats();
  const timer = new TimerEngine(settings);

  // Start study session and advance 10 minutes (remaining = 900s)
  timer.execStartNewSession(settings);
  timer.tick(600, settings, stats);
  assert.equal(timer.phase, 'study');
  assert.equal(timer.remainingSec, 900);

  // Start a break: study timer must remain paused at 900s independently of break timer
  const brk = timer.execStartBreak(settings, { minutes: 10 });
  assert.equal(brk.ok, true);
  assert.equal(timer.phase, 'break');
  assert.equal(timer.remainingSec, 600);
  assert.equal(timer.getSnapshot().study.status, 'paused');
  assert.equal(timer.getSnapshot().study.remainingSec, 900);

  // Pause & resume break preserves exact remaining seconds
  timer.tick(120, settings, stats);
  assert.equal(timer.execPause().ok, true);
  assert.equal(timer.remainingSec, 480);
  assert.equal(timer.execPause().ok, false); // cannot pause twice
  assert.equal(timer.execResume().ok, true);
  assert.equal(timer.remainingSec, 480);

  // Restart while on break restarts break from original 10m without clobbering paused study remaining
  const rstBrk = timer.execRestart(settings);
  assert.equal(rstBrk.ok, true);
  assert.equal(timer.remainingSec, 600);
  assert.equal(timer.getSnapshot().study.remainingSec, 900);

  // Extend adds 50 minutes to active timer
  const ext = timer.execExtend(50, settings);
  assert.equal(ext.ok, true);
  assert.equal(timer.remainingSec, 3600);

  // Start a fresh session resets counters and study elapsed cleanly
  const fresh = timer.execStartNewSession(settings);
  assert.equal(fresh.ok, true);
  assert.equal(timer.phase, 'study');
  assert.equal(timer.remainingSec, 1500);
  assert.equal(timer.elapsedInSessionSec, 0);

  // Restart study timer restores original custom duration after elapsed work
  timer.execSetCustomDuration(40, settings);
  timer.tick(300, settings, stats);
  assert.equal(timer.remainingSec, 2100);
  timer.execRestart(settings);
  assert.equal(timer.remainingSec, 2400);
  assert.equal(timer.elapsedInSessionSec, 0);

  // Complete session logs completion and prevents completing again when idle
  const comp = timer.execCompleteSession(settings, stats);
  assert.equal(comp.ok, true);
  assert.equal(stats.sessionsCompleted, 1);
  assert.equal(timer.phase, 'idle');
  assert.equal(timer.execCompleteSession(settings, stats).ok, false);
});

test('command-interpreter understands natural paraphrases, context, and never claims false success', () => {
  assert.equal(extractDurationMinutes('give me another fifty minutes'), 50);
  assert.equal(extractDurationMinutes('pause for a second'), null);

  assert.equal(classifyIntent('Restart my timer.').intent, 'timer.restart');
  assert.equal(classifyIntent('Start over.').intent, 'timer.restart');
  assert.equal(classifyIntent('Start a new session.').intent, 'timer.start_new');

  const ext = classifyIntent('Give me another 50 minutes.');
  assert.equal(ext.intent, 'timer.extend');
  assert.equal(ext.slots.minutes, 50);

  assert.equal(classifyIntent("I've finished this session.").intent, 'timer.complete_session');
  assert.equal(classifyIntent("Let's take a break.").intent, 'timer.start_break');
  assert.equal(classifyIntent('Pause for a second.').intent, 'timer.pause');
  assert.equal(classifyIntent('How much time do I have left?').intent, 'timer.query_remaining');

  // Contextual follow-ups
  assert.equal(
    classifyIntent('hold on', { timerSnapshot: { status: 'running' } }).intent,
    'timer.pause'
  );
  assert.equal(
    classifyIntent('I had to wait for the bus yesterday', { timerSnapshot: { status: 'running' } }).intent,
    'chat'
  );
  assert.equal(
    classifyIntent('yeah sounds good', {
      recentMessages: [{ sender: 'buddy', tag: 'check-in', text: 'Want to take a 5-minute break soon?' }],
    }).intent,
    'timer.start_break'
  );
  assert.equal(validateLlmIntent('{"intent":"timer.extend","minutes":20}')?.slots?.minutes, 20);

  // Verified execution: never claim paused/completed when idle
  const timer = new TimerEngine(DEFAULT_SETTINGS);
  const stats = createEmptyDayStats();
  const pauseWhenStopped = executeStructuredIntent(classifyIntent('Pause for a second.'), {
    timer,
    settings: DEFAULT_SETTINGS,
    stats,
  });
  assert.equal(pauseWhenStopped.ok, false);
  assert.match(pauseWhenStopped.reply, /nothing to pause|no timer/i);

  const completeWhenIdle = executeStructuredIntent(classifyIntent("I've finished this session."), {
    timer,
    settings: DEFAULT_SETTINGS,
    stats,
  });
  assert.equal(completeWhenIdle.ok, false);
  assert.equal(stats.sessionsCompleted, 0);

  // Real execution updates underlying timer and reflects exact remaining time
  executeStructuredIntent(classifyIntent('Start a new session.'), { timer, settings: DEFAULT_SETTINGS, stats });
  timer.tick(300, DEFAULT_SETTINGS, stats); // 20 minutes remaining
  const query = executeStructuredIntent(classifyIntent('How much time do I have left?'), {
    timer,
    settings: DEFAULT_SETTINGS,
    stats,
  });
  assert.equal(query.ok, true);
  assert.match(query.reply, /20 minutes/);

  const extExec = executeStructuredIntent(classifyIntent('Give me another 50 minutes.'), {
    timer,
    settings: DEFAULT_SETTINGS,
    stats,
  });
  assert.equal(extExec.ok, true);
  assert.equal(timer.remainingSec, 4200);
  assert.match(extExec.reply, /70 minutes/);
});
