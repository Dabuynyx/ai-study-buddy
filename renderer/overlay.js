import { mergeSettings, todayKey, createEmptyDayStats } from '../shared/defaults.mjs';
import { computeOverlayDimensions, OVERLAY_ANCHORS } from '../shared/overlay-bounds.mjs';
import { getPersonality, pickLine, generateBuiltinReply, buildSystemPrompt } from '../shared/personality.mjs';
import { mergeAvatarAppearance, getDefaultCharacter, getCharacterIntroduction } from '../shared/avatar-catalog.mjs';
import {
  detectLanguage,
  resolveResponseLanguage,
  normalizeArabiziForChat,
  buildDrNabeelSystemHint,
} from '../shared/arabic-dialect.mjs';
import { AttentionEngine, isQuietHours, evaluatePresenceTimerAction } from '../shared/attention-engine.mjs';
import { TimerEngine } from '../shared/timer-engine.mjs';
import { EmotionEngine } from '../shared/emotion-engine.mjs';
import { classifyIntent, validateLlmIntent, validateAction, executeStructuredIntent } from '../shared/command-interpreter.mjs';
import { MemoryStore } from '../shared/memory-store.mjs';
import { analyzeFeedbackAndPreferences } from '../shared/feedback-learner.mjs';
import { classifyScreenActivity } from '../shared/screen-monitor.mjs';
import { ProductivityTracker } from '../shared/productivity-tracker.mjs';
import { InterventionEngine } from '../shared/intervention-engine.mjs';
import { CharacterSVG } from './character-svg.js';
import { AudioSfx, SpeechManager } from './audio-sfx.js';
import { CameraTracker } from './camera-tracker.js';
import { MicRecorder } from './mic-recorder.js';

const appRootEl = document.getElementById('app');
const characterStageEl = document.getElementById('character-stage');
const mountEl = document.getElementById('character-mount');
const bubbleEl = document.getElementById('speech-bubble');
const badgeEl = document.getElementById('speech-badge');
const speechTextEl = document.getElementById('speech-text');
const imBackBtn = document.getElementById('btn-im-back');
const intActionsEl = document.getElementById('intervention-actions');
const intCloseBtn = document.getElementById('btn-int-close');
const intCancelBtn = document.getElementById('btn-int-cancel');
const intOverrideBtn = document.getElementById('btn-int-override');
const attentionDotEl = document.getElementById('attention-dot');

const miniBarEl = document.getElementById('mini-bar');
const miniTimeEl = document.getElementById('mini-time');
const miniPhaseEl = document.getElementById('mini-phase');
const timerToggleBtn = document.getElementById('btn-timer-toggle');
const micToggleBtn = document.getElementById('btn-mic-toggle');
const quickChatBtn = document.getElementById('btn-quick-chat');
const quickActionsBtn = document.getElementById('btn-quick-actions');
const quickActionsMenu = document.getElementById('quick-actions-menu');
const qaRestartBtn = document.getElementById('btn-qa-restart');
const qaBreakBtn = document.getElementById('btn-qa-break');
const qaCompactBtn = document.getElementById('btn-qa-compact');
const qaSnapBtn = document.getElementById('btn-qa-snap');
const clickThroughBadgeEl = document.getElementById('click-through-badge');
const clickThroughBtn = document.getElementById('btn-click-through');
const hideOverlayBtn = document.getElementById('btn-hide-overlay');
const toolbarCollapseBtn = document.getElementById('btn-toolbar-collapse');
const camToggleBtn = document.getElementById('btn-cam-toggle');
const muteToggleBtn = document.getElementById('btn-mute-toggle');
const openPanelBtn = document.getElementById('btn-open-panel');
const quickChatForm = document.getElementById('quick-chat-form');
const quickChatInput = document.getElementById('quick-chat-input');

const character = new CharacterSVG(mountEl);
const sfx = new AudioSfx();
const speech = new SpeechManager({
  onSpeakStart: () => {
    character.setSpeaking(true);
    broadcastState();
  },
  onSpeakEnd: () => {
    character.setSpeaking(false);
    broadcastState();
  },
  onMouthLevel: (lvl, shape) => character.setMouthLevel(lvl, shape),
});

let settings = mergeSettings({});
let statsByDate = {};
let timer = new TimerEngine(settings);
const attention = new AttentionEngine();
const emotion = new EmotionEngine();

let lastObservation = { facePresent: false, yawRatio: 0, pitchRatio: 0, yawDeg: 0, pitchDeg: 0, eyesClosed: false };
let lastScreenActivity = { category: 'neutral', label: '', appName: '', windowTitle: '', url: '' };
let lastSystemIdleSec = 0;
let smileSinceMs = null;
let lastSmileReactMs = 0;
let yawnSinceMs = null;
let lastYawnReactMs = 0;
let cameraStatus = 'stopped';
let cameraError = '';
let previewRequested = false;
let bubbleHideTimeout = null;
let lastSpokenLine = '';
let continuousFocusForPraiseSec = 0;
let currentMood = 'idle';
let isListening = false;
let isThinking = false;
let lastIntent = null;
let lastAction = null;
let lastSessionSummary = null;
const memoryStore = new MemoryStore();
const productivityTracker = new ProductivityTracker();
const interventionEngine = new InterventionEngine();
let briefSocialStartMs = null;
let activeCountdownTimer = null;
let pendingIntervention = null;
const chatHistory = []; // { id, sender: 'user'|'buddy', text, timestamp, tag }

function persistMemories() {
  window.studyBuddy.saveMemory?.(memoryStore.toJSON());
}

function persistProductivity() {
  window.studyBuddy.saveProductivity?.(productivityTracker.toJSON());
}

function clearPendingIntervention() {
  if (activeCountdownTimer) {
    clearInterval(activeCountdownTimer);
    activeCountdownTimer = null;
  }
  pendingIntervention = null;
  intActionsEl?.classList.add('hidden');
}

async function performVerifiedBrowserClose(target, studyApp, { dryRun = false } = {}) {
  const action = {
    type: 'close_tab',
    appName: target?.appName,
    url: target?.url,
    windowTitle: target?.windowTitle,
  };
  if (dryRun) {
    interventionEngine.logIntervention({ mode: 'test', label: target?.label || 'Test Tab', result: 'Simulated only (dry run)' });
    return { ok: true, dryRun: true };
  }
  const res = await window.studyBuddy.controlBrowser?.(action);
  interventionEngine.logIntervention({
    mode: settings.interventionMode,
    label: target?.label || target?.appName || 'Tab',
    url: target?.url || '',
    result: res?.ok ? 'Tab closed' : `Skipped (${res?.reason || res?.status || 'denied'})`,
  });
  if (res?.ok && studyApp && settings.allowMouseAutomation) {
    await window.studyBuddy.controlBrowser?.({ type: 'focus_study_app', appName: studyApp });
  }
  broadcastState();
  return res;
}

function getTodayStats() {
  const key = todayKey();
  if (!statsByDate[key]) {
    statsByDate[key] = createEmptyDayStats();
  }
  return statsByDate[key];
}

function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function pushMessage(sender, text, tag = '') {
  chatHistory.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    sender,
    text,
    tag,
    timestamp: new Date().toISOString(),
  });
  if (chatHistory.length > 80) {
    chatHistory.shift();
  }
}

function renderSyncedWords(words, activeIdx) {
  speechTextEl.dir = 'auto';
  speechTextEl.textContent = '';
  words.forEach((w, idx) => {
    const span = document.createElement('span');
    span.className = idx === activeIdx ? 'speech-word active' : idx < activeIdx ? 'speech-word spoken' : 'speech-word';
    span.textContent = idx < words.length - 1 ? `${w} ` : w;
    speechTextEl.appendChild(span);
  });
}

function showSpeech(text, { mood = 'encouraging', level = 0, sfxType = null, speak = true, persistMs = 7000, tag = '' } = {}) {
  if (!text) return;
  lastSpokenLine = text;
  currentMood = mood;
  character.setMood(mood);

  speechTextEl.dir = 'auto';
  speechTextEl.textContent = text;
  bubbleEl.className = `speech-bubble level-${level}`;
  if (level >= 1) {
    badgeEl.textContent = level >= 4 ? 'INTERVENTION L4' : level === 3 ? 'SHOUT L3' : `REMINDER L${level}`;
    badgeEl.classList.remove('hidden');
  } else {
    badgeEl.classList.add('hidden');
  }

  if (level >= 3) {
    imBackBtn.classList.remove('hidden');
  } else {
    imBackBtn.classList.add('hidden');
  }

  if (bubbleHideTimeout) clearTimeout(bubbleHideTimeout);
  const scheduleHide = (delayMs) => {
    if (level >= 3) return;
    if (bubbleHideTimeout) clearTimeout(bubbleHideTimeout);
    bubbleHideTimeout = setTimeout(() => {
      bubbleEl.classList.add('hidden');
      restoreAmbientMood();
    }, delayMs);
  };

  if (sfxType) {
    sfx.play(sfxType, settings);
  }

  const willSpeak = speak && !settings.muted && !isQuietHours(new Date(), settings);
  if (willSpeak) {
    speech.speak(text, settings, {
      level,
      onWordSync: (sync) => {
        if (lastSpokenLine !== text) return;
        if (sync.done) {
          speechTextEl.dir = 'auto';
  speechTextEl.textContent = text;
        } else if (Array.isArray(sync.words) && sync.words.length > 0) {
          renderSyncedWords(sync.words, sync.wordIndex);
        }
      },
      onDone: () => {
        if (lastSpokenLine === text) {
          speechTextEl.dir = 'auto';
  speechTextEl.textContent = text;
          scheduleHide(2400);
        }
      },
    });
  } else {
    scheduleHide(persistMs);
  }

  if (settings.osNotifications && !isQuietHours(new Date(), settings) && (level >= 2 || tag === 'timer')) {
    window.studyBuddy.notifyOS({
      title: getPersonality(settings.personality).name,
      body: text,
      silent: level < 3,
    });
  }

  pushMessage('buddy', text, tag);
  broadcastState();
}

function persistSession() {
  window.studyBuddy.saveSession?.({
    timerState: timer.toJSON(),
    emotionState: emotion.toJSON(),
    chatHistory: chatHistory.slice(-30),
  });
}

function restoreAmbientMood() {
  character.setFeeling(emotion.getDominantFeeling());
  if (timer.phase === 'break' && timer.status === 'running') {
    currentMood = 'break';
  } else if (timer.phase === 'study' && timer.status === 'running') {
    if (attention.state === 'drowsy') currentMood = 'drowsy';
    else if (attention.escalationLevel >= 4) currentMood = 'dramatic';
    else if (attention.escalationLevel === 3) currentMood = 'shouting';
    else if (attention.escalationLevel === 2) currentMood = 'annoyed';
    else if (attention.escalationLevel === 1) currentMood = 'nudge';
    else if (attention.state === 'thinking') currentMood = 'thinking';
    else currentMood = emotion.getAmbientMood();
  } else {
    currentMood = emotion.getDominantFeeling() === 'proud' ? 'encouraging' : 'idle';
  }
  character.setMood(currentMood);
}

function handleTimerEvents(events) {
  for (const ev of events) {
    emotion.onEvent(ev.type);
    switch (ev.type) {
      case 'session_start':
        showSpeech(pickLine(settings.personality, 'sessionStart', lastSpokenLine), {
          mood: 'happy',
          sfxType: 'chime',
          tag: 'timer',
        });
        break;
      case 'welcome_back':
        showSpeech(pickLine(settings.personality, 'welcomeBack', lastSpokenLine), {
          mood: 'encouraging',
          sfxType: 'chime',
          tag: 'timer',
        });
        break;
      case 'check_in':
        showSpeech(pickLine(settings.personality, 'checkIn', lastSpokenLine), {
          mood: 'thinking',
          sfxType: 'nudge',
          persistMs: 9000,
          tag: 'check-in',
        });
        break;
      case 'five_min_left':
        showSpeech(pickLine(settings.personality, 'fiveMinLeft', lastSpokenLine), {
          mood: 'notification',
          sfxType: 'reminder',
          tag: 'timer',
        });
        break;
      case 'long_study_suggest_break':
        showSpeech(pickLine(settings.personality, 'longStudyBreak', lastSpokenLine), {
          mood: 'nudge',
          sfxType: 'nudge',
          persistMs: 9000,
          tag: 'check-in',
        });
        break;
      case 'session_complete': {
        const subject = memoryStore.getByKey('study_goal', 'current_subject')?.value || '';
        const durMins = Math.max(1, Math.round((timer.totalSec || settings.studyMinutes * 60) / 60));
        lastSessionSummary = { minutes: durMins, subject, completedAt: Date.now() };
        productivityTracker.finalizeSession();
        persistProductivity();
        memoryStore.addOrUpdate({
          category: 'previous_session',
          key: 'last_completed_session',
          value: `${durMins}m${subject ? ` (${subject})` : ''}`,
          content: `Completed a ${durMins}-minute study session${subject ? ` on ${subject}` : ''}.`,
          source: 'timer',
        });
        persistMemories();
        showSpeech(pickLine(settings.personality, 'sessionComplete', lastSpokenLine), {
          mood: 'celebrating',
          sfxType: 'celebrate',
          persistMs: 9000,
          tag: 'timer',
        });
        break;
      }
      case 'break_start':
        setTimeout(() => {
          if (timer.phase === 'break') {
            showSpeech(pickLine(settings.personality, 'breakStart', lastSpokenLine), {
              mood: 'break',
              sfxType: 'break',
              tag: 'timer',
            });
          }
        }, 3500);
        break;
      case 'break_complete':
        showSpeech(pickLine(settings.personality, 'breakOverdue', lastSpokenLine), {
          mood: 'encouraging',
          sfxType: 'chime',
          persistMs: 10000,
          tag: 'timer',
        });
        break;
      case 'break_overdue':
        showSpeech(pickLine(settings.personality, 'breakOverdue', lastSpokenLine), {
          mood: 'annoyed',
          level: 2,
          sfxType: 'reminder',
          persistMs: 9000,
          tag: 'timer',
        });
        break;
      case 'goal_complete':
        showSpeech(pickLine(settings.personality, 'goalComplete', lastSpokenLine), {
          mood: 'celebrating',
          sfxType: 'celebrate',
          persistMs: 11000,
          tag: 'goal',
        });
        break;
    }
  }
}

function handleAttentionEvents(events) {
  const intensity = Number(settings.intensity || 3);
  for (const ev of events) {
    if (ev.type === 'drowsy') {
      emotion.onEvent('drowsy');
      showSpeech(pickLine(settings.personality, 'drowsy', lastSpokenLine), {
        mood: 'drowsy',
        level: 2,
        sfxType: 'reminder',
        persistMs: 8500,
        tag: 'attention',
      });
    } else if (ev.type === 'refocused') {
      emotion.onEvent('refocused');
      bubbleEl.classList.add('hidden');
      showSpeech(pickLine(settings.personality, 'welcomeBack', lastSpokenLine), {
        mood: 'happy',
        sfxType: 'chime',
        persistMs: 4500,
        tag: 'attention',
      });
    } else if (ev.type === 'distraction_escalation') {
      emotion.onEvent('distraction', { level: ev.level });
      // Scale intensity: if intensity === 1 (chill), cap shouts at L2; if intensity === 5, go full out
      const effectiveLevel = intensity <= 1 ? Math.min(2, ev.level) : ev.level;
      const isObj = ev.reason === 'phone' || ev.reason === 'object';
      const isScreen = ev.reason === 'screen';
      const formatScreen = (line) => line.replace(/\{site\}/g, ev.screenLabel || 'that distracting tab');

      if (effectiveLevel === 1) {
        showSpeech(pickLine(settings.personality, 'distractedL1', lastSpokenLine), {
          mood: 'nudge',
          level: 1,
          sfxType: 'nudge',
          speak: intensity >= 3,
          persistMs: 6500,
          tag: 'attention',
        });
      } else if (effectiveLevel === 2) {
        const cat = isObj ? 'phoneDetectedL2' : isScreen ? 'screenDetectedL2' : 'distractedL2';
        const line = pickLine(settings.personality, cat, lastSpokenLine);
        showSpeech(isScreen ? formatScreen(line) : line, {
          mood: 'annoyed',
          level: 2,
          sfxType: 'reminder',
          speak: true,
          persistMs: 8000,
          tag: isObj ? 'phone' : isScreen ? 'screen' : 'attention',
        });
      } else if (effectiveLevel === 3) {
        const cat = isObj ? 'phoneDetectedL3' : isScreen ? 'screenDetectedL3' : 'distractedL3';
        const line = pickLine(settings.personality, cat, lastSpokenLine);
        showSpeech(isScreen ? formatScreen(line) : line, {
          mood: 'shouting',
          level: 3,
          sfxType: 'shout',
          speak: true,
          tag: isObj ? 'phone' : isScreen ? 'screen' : 'shout',
        });
      } else if (effectiveLevel >= 4) {
        const cat = isObj ? 'phoneDetectedL4' : isScreen ? 'screenDetectedL4' : 'distractedL4';
        const line = pickLine(settings.personality, cat, lastSpokenLine);
        showSpeech(isScreen ? formatScreen(line) : line, {
          mood: 'dramatic',
          level: 4,
          sfxType: 'dramatic',
          speak: true,
          tag: isObj ? 'phone' : isScreen ? 'screen' : 'intervention',
        });
      }
    }
  }
}

let unpresentFrames = 0;
let presentFrames = 0;
let autoPausedByAway = false;

function clearAwayAutoPause() {
  unpresentFrames = 0;
  presentFrames = 0;
  autoPausedByAway = false;
}

const tracker = new CameraTracker({
  onObservation: (obs) => {
    const now = Date.now();
    lastObservation = {
      ...obs,
      screenActivity: lastScreenActivity,
      systemIdleSec: lastSystemIdleSec,
    };
    if (obs.facePresent) {
      character.setGaze(-obs.yawRatio * 4, obs.pitchRatio * 3);
    } else {
      character.setGaze(0, 0);
    }

    // Camera emotional mirroring: smile & yawn reactions
    if (obs.facePresent && obs.smiling) {
      if (smileSinceMs === null) smileSinceMs = now;
      if (now - smileSinceMs >= 1400 && now - lastSmileReactMs >= 180000) {
        lastSmileReactMs = now;
        emotion.onEvent('user_smile');
        character.setFeeling(emotion.getDominantFeeling());
        if (bubbleEl.classList.contains('hidden')) {
          showSpeech(pickLine(settings.personality, 'smileMirror', lastSpokenLine), {
            mood: 'happy',
            sfxType: 'chime',
            persistMs: 5500,
            tag: 'emotion',
          });
        }
      }
    } else {
      smileSinceMs = null;
    }

    if (obs.facePresent && obs.yawning) {
      if (yawnSinceMs === null) yawnSinceMs = now;
      if (now - yawnSinceMs >= 900 && now - lastYawnReactMs >= 180000) {
        lastYawnReactMs = now;
        emotion.onEvent('user_yawn');
        character.setFeeling(emotion.getDominantFeeling());
        showSpeech(pickLine(settings.personality, 'yawnConcern', lastSpokenLine), {
          mood: 'drowsy',
          sfxType: 'nudge',
          persistMs: 7500,
          tag: 'emotion',
        });
      }
    } else {
      yawnSinceMs = null;
    }

    const isPresentInFrame = Boolean(obs.facePresent) || Boolean(settings.allowReadingDown && obs.personAtDesk && obs.bookPresent);
    const presenceStep = evaluatePresenceTimerAction({
      enabled: Boolean(settings.pauseTimerWhenAway),
      phase: timer.phase,
      status: timer.status,
      isPresent: isPresentInFrame,
      unpresentFrames,
      presentFrames,
      autoPausedByAway,
    });
    unpresentFrames = presenceStep.unpresentFrames;
    presentFrames = presenceStep.presentFrames;
    autoPausedByAway = presenceStep.autoPausedByAway;

    if (presenceStep.action === 'pause') {
      attention.acknowledge();
      lastTimerWallMs = now;
      handleTimerEvents(timer.pause());
      persistSession();
      attentionDotEl.className = 'attention-dot state-away';
      updateMiniControls();
      broadcastState();
      showSpeech('⏸ Left camera view — focus timer paused until you return!', {
        mood: 'idle',
        speak: false,
        persistMs: 10000,
        tag: 'away-pause',
      });
      imBackBtn.classList.remove('hidden');
      return;
    }

    if (presenceStep.action === 'resume') {
      attention.acknowledge();
      lastTimerWallMs = now;
      handleTimerEvents(timer.resume());
      persistSession();
      imBackBtn.classList.add('hidden');
      updateMiniControls();
      broadcastState();
      showSpeech(pickLine(settings.personality, 'welcomeBack', lastSpokenLine), {
        mood: 'happy',
        sfxType: 'chime',
        persistMs: 4000,
        tag: 'away-resume',
      });
    }

    const sessionActive = timer.phase === 'study' && timer.status === 'running';
    const res = attention.update(lastObservation, now, settings, sessionActive);

    if (res.focusSample !== null) {
      const today = getTodayStats();
      today.focusSamples += 1;
      if (res.focusSample) today.focusedSamples += 1;
    }

    attentionDotEl.className = `attention-dot state-${res.state}`;
    handleAttentionEvents(res.events);
  },
  onStatusChange: (status, errMsg) => {
    cameraStatus = status;
    cameraError = errMsg || '';
    updateMiniControls();
    broadcastState();
  },
  onPreviewFrame: (dataUrl) => {
    if (previewRequested && dataUrl) {
      window.studyBuddy.sendPreviewFrame?.(dataUrl);
    }
  },
});

async function handleUserChat(userText, { source = 'chat' } = {}) {
  const clean = String(userText || '').trim();
  if (!clean) return;
  emotion.onEvent('user_chat');
  pushMessage('user', clean, source === 'voice' ? 'voice-cmd' : 'chat');
  isThinking = true;
  if (bubbleHideTimeout) clearTimeout(bubbleHideTimeout);
  character.setMood('thinking');
  speechTextEl.textContent = '💭 Thinking...';
  badgeEl.classList.add('hidden');
  imBackBtn.classList.add('hidden');
  bubbleEl.className = 'speech-bubble level-1';
  broadcastState();

  const today = getTodayStats();
  const snap = timer.getSnapshot();
  const recentMessages = chatHistory.slice(-5, -1);

  // 1. Feedback, corrections & preference learning
  let activeHost = '';
  try {
    if (lastScreenActivity.url) activeHost = new URL(lastScreenActivity.url).hostname.replace(/^www\./, '');
  } catch (_) {}
  const learned = analyzeFeedbackAndPreferences(clean, {
    lastAction,
    recentMessages,
    activeHost,
    activeTabTitle: lastScreenActivity.windowTitle || lastScreenActivity.appName,
    customAllowedKeywords: settings.customAllowedKeywords,
  });
  let memoryUpdated = false;
  for (const m of learned.memories) {
    const savedMem = memoryStore.addOrUpdate(m);
    if (savedMem.stored) memoryUpdated = true;
  }
  if (memoryUpdated) {
    persistMemories();
  }
  if (Object.keys(learned.settingUpdates).length > 0) {
    settings = mergeSettings({ ...settings, ...learned.settingUpdates });
    timer.applySettings(settings);
    await window.studyBuddy.saveSettings(settings);
    updateMiniControls();
  }

  // 2. Natural-language & contextual command classification + strict action validation
  let classification = classifyIntent(clean, {
    timerSnapshot: snap,
    recentMessages,
    lastIntent,
    lastAction,
    lastSessionSummary,
    memories: memoryStore.list(),
  });

  if (learned.kind !== 'none' && classification.intent === 'chat' && !learned.hasActionToo) {
    isThinking = false;
    showSpeech(learned.acknowledgement, {
      mood: learned.kind === 'correction' ? 'thinking' : 'happy',
      sfxType: 'chime',
      persistMs: 7000,
      tag: 'memory',
    });
    return;
  }

  if (classification.needsLlm && window.studyBuddy?.aiClassifyIntent) {
    try {
      const llmCls = await window.studyBuddy.aiClassifyIntent({
        text: clean,
        timerSnapshot: snap,
        localModel: settings.localModel,
      });
      const validatedLlm = llmCls?.ok ? validateLlmIntent(llmCls.raw) : null;
      if (validatedLlm && validatedLlm.intent !== 'chat') {
        classification = validatedLlm;
      }
    } catch (_) {}
  }

  const validation = validateAction(classification);
  if (validation.valid && validation.action.intent !== 'chat') {
    if (String(validation.action.intent || '').startsWith('timer_')) {
      clearAwayAutoPause();
    }
    let settingsDirty = false;
    const execRes = executeStructuredIntent(validation.action, {
      timer,
      settings,
      stats: today,
      attention,
      onSettingsUpdate: (nextSettings) => {
        settings = nextSettings;
        timer.applySettings(settings);
        settingsDirty = true;
      },
      onCameraToggle: async (enabled) => {
        if (enabled) await tracker.start();
        else tracker.stop();
      },
      onStopSpeech: () => speech.stop(),
      onAcknowledge: () => attention.acknowledge(),
      onOpenPanel: () => window.studyBuddy.openPanel(),
    });

    if (execRes.handled) {
      isThinking = false;
      lastIntent = validation.action.intent;
      lastAction = { intent: validation.action.intent, slots: validation.action.slots, ok: execRes.ok, timestamp: Date.now() };
      if (execRes.ok) {
        lastTimerWallMs = Date.now();
        for (const ev of execRes.events || []) {
          emotion.onEvent(ev.type);
        }
      }
      if (settingsDirty) {
        await window.studyBuddy.saveSettings(settings);
      }
      persistSession();
      window.studyBuddy.saveStats(statsByDate);
      updateMiniControls();
      showSpeech(execRes.reply, {
        mood: execRes.mood || 'happy',
        sfxType: execRes.sfxType,
        speak: execRes.speak !== false,
        persistMs: 6500,
        tag: execRes.tag || 'voice-cmd',
      });
      return;
    }
  }

  const relevantMemories = memoryStore.retrieveRelevant(clean, { limit: 5 });
  const memoryPrompt = memoryStore.formatForPrompt(relevantMemories);
  const currentSubject = memoryStore.getByKey('study_goal', 'current_subject')?.value || '';
  if (relevantMemories.length > 0) {
    persistMemories();
  }

  const userLang = detectLanguage(clean);
  const responseLang = resolveResponseLanguage(clean, settings.languageMode || 'auto');
  const isDrNabeel = settings.selectedCharacterId === 'dr_nabeel' || settings.personality === 'dr_nabeel';
  const bilingualHint =
    isDrNabeel || userLang !== 'en' || settings.languageMode === 'ar'
      ? buildDrNabeelSystemHint({
          dialectId: settings.arabicDialect || 'jordanian',
          responseLang,
          userLang,
        })
      : '';

  const emotionJson = emotion.toJSON();
  const context = {
    phase: snap.phase,
    status: snap.status,
    remainingSec: snap.remainingSec,
    currentSubject,
    memoryPrompt,
    bilingualHint,
    customPersonalityPrompt: settings.customPersonalityPrompt,
    attentionState: attention.state,
    focusConfidence: Math.round(attention.focusConfidence),
    studiedSeconds: today.studiedSeconds,
    sessionsCompleted: today.sessionsCompleted,
    dailyGoalMinutes: settings.dailyGoalMinutes,
    activeApp: lastScreenActivity.appName,
    activeTabTitle: lastScreenActivity.windowTitle || lastScreenActivity.label,
    feeling: emotionJson.feeling,
    emotion: emotionJson,
  };

  const systemPrompt = buildSystemPrompt(settings.personality, context);
  let reply = '';

  const canUseExternal =
    settings.aiProvider === 'ollama' ||
    settings.aiProvider === 'lmstudio' ||
    (settings.aiProvider !== 'builtin' && settings.aiApiKey);

  let llmUserText = clean
    .replace(/\bhru\b/gi, 'how are you')
    .replace(/\bwyd\b/gi, 'what are you doing')
    .replace(/\bwbu\b/gi, 'what about you')
    .replace(/\bidk\b/gi, "I don't know");
  if (userLang === 'arabizi' || userLang === 'mixed') {
    llmUserText = normalizeArabiziForChat(llmUserText);
  }

  if (canUseExternal) {
    const aiRes = await window.studyBuddy.aiChat({
      provider: settings.aiProvider,
      apiKey: settings.aiApiKey,
      model: settings.aiModel,
      ollamaUrl: settings.ollamaUrl,
      systemPrompt,
      history: chatHistory.slice(-8),
      userMessage: llmUserText,
    });
    if (aiRes && aiRes.text) {
      reply = aiRes.text;
    }
  } else if (window.studyBuddy?.aiLocalChat) {
    const messages = [
      { role: 'system', content: systemPrompt },
      ...chatHistory.slice(-5, -1).map((m) => ({
        role: m.sender === 'user' ? 'user' : 'assistant',
        content: m.text,
      })),
      { role: 'user', content: llmUserText },
    ];
    const localRes = await window.studyBuddy.aiLocalChat({
      messages,
      maxNewTokens: 90,
      localModel: settings.localModel,
    });
    if (localRes && localRes.ok && localRes.text) {
      reply = localRes.text;
    }
  }

  isThinking = false;

  if (!reply) {
    reply = generateBuiltinReply(clean, context, settings.personality);
  }

  showSpeech(reply, {
    mood: 'encouraging',
    sfxType: 'chime',
    persistMs: 9000,
    tag: 'chat',
  });
}

if (window.studyBuddy?.onChatStatus) {
  window.studyBuddy.onChatStatus((state) => {
    if (state === 'loading_llm' && isThinking) {
      speechTextEl.textContent = '🧠 Waking up local AI brain (one-time)...';
    }
  });
}

if (window.studyBuddy?.onChatStream) {
  window.studyBuddy.onChatStream((ev) => {
    if (isThinking && ev?.text) {
      speechTextEl.textContent = ev.text;
    }
  });
}

let lastAppearanceSig = '';
let lastPassThrough = null;
let isDraggingStage = false;
const lightThemeMq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;

function isPointOverInteractiveOverlay(target) {
  if (!target || !(target instanceof Element)) return false;
  if (target.closest('#character-stage')) return true;
  if (target.closest('#mini-bar') && !miniBarEl?.classList.contains('toolbar-hidden')) return true;
  if (target.closest('#quick-actions-menu') && !quickActionsMenu?.classList.contains('hidden')) return true;
  if (target.closest('#quick-chat-form') && !quickChatForm?.classList.contains('hidden')) return true;
  if (target.closest('#speech-bubble button') && !bubbleEl?.classList.contains('hidden')) return true;
  return false;
}

function updateDynamicPassThrough(target = null) {
  const passThrough = Boolean(settings.overlayClickThrough) || (!isDraggingStage && !isPointOverInteractiveOverlay(target));
  if (passThrough !== lastPassThrough) {
    lastPassThrough = passThrough;
    window.studyBuddy?.setOverlayPassThrough?.(passThrough);
  }
}

lightThemeMq?.addEventListener?.('change', () => applyOverlayVisuals());

function applyOverlayVisuals() {
  const appearance = mergeAvatarAppearance(settings.selectedCharacterId, settings.avatarAppearance);
  const sig = JSON.stringify(appearance);
  if (sig !== lastAppearanceSig) {
    lastAppearanceSig = sig;
    character.setAppearance(appearance);
  }
  const dims = computeOverlayDimensions(settings.overlayScale, Boolean(settings.overlayCompact));
  character.setScale(dims.effectiveScale);
  if (characterStageEl) {
    characterStageEl.style.width = `${dims.charWidth}px`;
    characterStageEl.style.height = `${dims.charHeight}px`;
  }
  const useLight = settings.theme === 'light' || (settings.theme === 'system' && Boolean(lightThemeMq?.matches));
  if (appRootEl) {
    appRootEl.classList.toggle('toolbar-top', settings.toolbarPosition === 'top');
    appRootEl.classList.toggle('click-through', Boolean(settings.overlayClickThrough));
    appRootEl.classList.toggle('compact', Boolean(settings.overlayCompact));
    appRootEl.classList.toggle('theme-light', useLight);
  }
  clickThroughBadgeEl?.classList.toggle('hidden', !settings.overlayClickThrough);
  clickThroughBtn?.classList.toggle('primary', Boolean(settings.overlayClickThrough));
  if (clickThroughBtn) {
    clickThroughBtn.title = settings.overlayClickThrough
      ? 'Click-Through Active (⌃⌥K to restore)'
      : 'Enable Click-Through Mode (⌃⌥K to restore)';
  }
  if (miniBarEl) {
    miniBarEl.classList.toggle('toolbar-hidden', settings.toolbarVisible === false);
    miniBarEl.classList.toggle('collapsed', Boolean(settings.toolbarCollapsed));
  }
  if (toolbarCollapseBtn) {
    toolbarCollapseBtn.title = settings.toolbarCollapsed ? 'Expand toolbar' : 'Collapse toolbar';
  }
  if (qaCompactBtn) {
    qaCompactBtn.textContent = settings.overlayCompact ? '◫ Normal Size' : '◫ Compact';
  }
  if ((settings.toolbarVisible === false || settings.toolbarCollapsed) && quickActionsMenu) {
    quickActionsMenu.classList.add('hidden');
  }
  if (settings.overlayClickThrough && lastPassThrough !== true) {
    lastPassThrough = true;
    window.studyBuddy?.setOverlayPassThrough?.(true);
  }
}

function updateMiniControls() {
  miniTimeEl.textContent = formatClock(timer.remainingSec);
  miniPhaseEl.className = `dot-phase ${timer.status === 'running' ? (timer.phase === 'break' ? 'break' : 'running') : ''}`;

  camToggleBtn.classList.toggle('off', !settings.cameraEnabled);
  camToggleBtn.textContent = settings.cameraEnabled ? '📷' : '🚫';

  muteToggleBtn.classList.toggle('off', settings.muted);
  muteToggleBtn.textContent = settings.muted ? '🔇' : '🔊';

  const charDef = getDefaultCharacter(settings.selectedCharacterId);
  const p = getPersonality(settings.personality);
  character.setAccent(charDef?.accentColor || p.accentColor);
  applyOverlayVisuals();
}

function broadcastState() {
  const today = getTodayStats();
  window.studyBuddy.broadcastState({
    settings,
    todayStats: today,
    timer: timer.getSnapshot(),
    attention: {
      state: attention.state,
      escalationLevel: attention.escalationLevel,
      focusConfidence: Math.round(attention.focusConfidence),
      observation: lastObservation,
      detectedObject: lastObservation.distractingObject || null,
      screenActivity: lastScreenActivity,
      cameraStatus,
      cameraError,
    },
    emotion: emotion.toJSON(),
    mood: currentMood,
    isThinking,
    isSpeaking: speech.isSpeaking,
    chatHistory,
    memories: memoryStore.list(),
    productivity: productivityTracker.getSessionSummary(),
    interventionLog: interventionEngine.getLog(),
    monitoringActive: settings.screenMonitorEnabled !== false && !settings.monitoringPaused,
  });
}

// Wall-clock synchronized timer tick (eliminates background drift & paused-time bleed)
let saveCounter = 0;
let lastTimerWallMs = Date.now();
setInterval(() => {
  const nowMs = Date.now();
  const today = getTodayStats();
  if (timer.status === 'running') {
    const deltaSec = Math.min(5, Math.max(0, Math.floor((nowMs - lastTimerWallMs) / 1000)));
    if (deltaSec > 0) {
      lastTimerWallMs += deltaSec * 1000;
      const events = timer.tick(deltaSec, settings, today);
      handleTimerEvents(events);
    }
  } else {
    lastTimerWallMs = nowMs;
  }

  // Praise sustained focus occasionally based on encouragement slider (1..5)
  if (timer.phase === 'study' && timer.status === 'running') {
    if (attention.state === 'focused' || attention.state === 'reading_writing') {
      continuousFocusForPraiseSec += 1;
      const enc = Number(settings.encouragement || 3);
      const praiseEverySec = enc >= 5 ? 360 : enc === 4 ? 480 : enc === 3 ? 660 : enc === 2 ? 900 : Infinity;
      if (continuousFocusForPraiseSec >= praiseEverySec) {
        continuousFocusForPraiseSec = 0;
        if (bubbleEl.classList.contains('hidden')) {
          showSpeech(pickLine(settings.personality, 'focusedPraise', lastSpokenLine), {
            mood: 'happy',
            sfxType: 'chime',
            persistMs: 6000,
            tag: 'praise',
          });
        }
      }
    } else {
      continuousFocusForPraiseSec = 0;
    }
  } else {
    continuousFocusForPraiseSec = 0;
  }

  // Poll system keyboard/mouse idle time every 2s
  if (saveCounter % 2 === 0 && window.studyBuddy?.getSystemIdle) {
    window.studyBuddy.getSystemIdle().then((sec) => {
      lastSystemIdleSec = Number(sec || 0);
    }).catch(() => {});
  }

  // Update continuous EmotionEngine
  const isStudyingNow =
    timer.phase === 'study' &&
    timer.status === 'running' &&
    (attention.state === 'focused' || attention.state === 'reading_writing');
  emotion.tick(1, { studying: isStudyingNow, continuousStudySec: timer.continuousStudySec });
  character.setFeeling(emotion.getDominantFeeling());

  // Poll active screen/tab every 4 seconds when screenMonitorEnabled & not paused
  if (saveCounter % 4 === 0 && settings.screenMonitorEnabled !== false && !settings.monitoringPaused && window.studyBuddy?.getActiveScreen) {
    window.studyBuddy.getActiveScreen().then(async (info) => {
      const studyGoal = memoryStore.getByKey('study_goal', 'current_subject')?.value || '';
      const tempTask = memoryStore.getByKey('study_goal', 'current_objective')?.value || '';
      const rawUrl = String(info?.url || '').toLowerCase();
      const rawApp = String(info?.appName || '').toLowerCase();
      const looksMessaging = /direct|whatsapp|messages|discord|telegram/.test(`${rawApp} ${rawUrl}`);
      if (looksMessaging) {
        if (briefSocialStartMs === null) briefSocialStartMs = nowMs;
      } else {
        briefSocialStartMs = null;
      }
      const briefElapsed = briefSocialStartMs ? (nowMs - briefSocialStartMs) / 1000 : 0;

      lastScreenActivity = classifyScreenActivity(info, settings, {
        timerPhase: timer.phase,
        studyGoal,
        temporaryTask: tempTask,
        memories: memoryStore.list(),
        briefSocialElapsedSec: briefElapsed,
      });

      productivityTracker.recordSample(lastScreenActivity, 4, { studyGoal });

      const decision = interventionEngine.evaluate(lastScreenActivity, {
        timerPhase: timer.phase,
        studyGoal,
        nowMs,
        settings,
        inQuietHours: isQuietHours(new Date(), settings),
      });

      if (decision.action === 'notify' || decision.action === 'ask_clarify') {
        showSpeech(decision.message, { mood: 'notification', sfxType: 'nudge', persistMs: 7500, tag: 'screen-aware' });
      } else if (decision.action === 'ask_close') {
        clearPendingIntervention();
        pendingIntervention = decision;
        intActionsEl?.classList.remove('hidden');
        intCloseBtn?.classList.remove('hidden');
        showSpeech(decision.message, { mood: 'nudge', sfxType: 'reminder', persistMs: 12000, tag: 'screen-aware' });
      } else if (decision.action === 'start_countdown') {
        clearPendingIntervention();
        pendingIntervention = decision;
        let left = decision.countdownSec || 8;
        intActionsEl?.classList.remove('hidden');
        intCloseBtn?.classList.remove('hidden');
        showSpeech(`Closing ${decision.target?.label || 'tab'} in ${left}s unless you cancel...`, {
          mood: 'nudge',
          sfxType: 'reminder',
          speak: false,
          persistMs: (left + 3) * 1000,
          tag: 'intervention',
        });
        activeCountdownTimer = setInterval(async () => {
          left -= 1;
          if (!pendingIntervention) {
            clearPendingIntervention();
            return;
          }
          if (left <= 0) {
            const toClose = pendingIntervention;
            clearPendingIntervention();
            const closeRes = await performVerifiedBrowserClose(toClose.target, toClose.studyApp);
            showSpeech(
              closeRes?.ok
                ? `Closed ${toClose.target?.label || 'tab'} so you can focus.`
                : `Couldn't close ${toClose.target?.label || 'tab'} (${closeRes?.reason || 'unavailable'}).`,
              { mood: closeRes?.ok ? 'encouraging' : 'thinking', speak: false, persistMs: 5000, tag: 'intervention' }
            );
          } else {
            speechTextEl.textContent = `Closing ${pendingIntervention.target?.label || 'tab'} in ${left}s unless you cancel...`;
          }
        }, 1000);
      } else if (decision.action === 'close_tab') {
        const closeRes = await performVerifiedBrowserClose(decision.target, decision.studyApp);
        showSpeech(
          closeRes?.ok
            ? decision.message
            : `Heads up: tried to close ${decision.target?.label || 'tab'}, but ${closeRes?.reason || 'could not access browser'}.`,
          { mood: closeRes?.ok ? 'encouraging' : 'nudge', sfxType: 'reminder', persistMs: 6500, tag: 'intervention' }
        );
      }
    }).catch(() => {});
  } else if (settings.monitoringPaused || settings.screenMonitorEnabled === false) {
    lastScreenActivity = {
      category: 'neutral',
      activityType: 'excluded',
      label: settings.monitoringPaused ? 'Monitoring Paused' : 'Screen Monitoring Off',
      excluded: true,
    };
  }

  // If camera is off, still run screen monitoring inside AttentionEngine
  if (!settings.cameraEnabled) {
    const sessionActive = timer.phase === 'study' && timer.status === 'running';
    const res = attention.update(
      { screenActivity: lastScreenActivity, systemIdleSec: lastSystemIdleSec },
      Date.now(),
      settings,
      sessionActive
    );
    attentionDotEl.className = res.state === 'screen_distracted' ? 'attention-dot state-screen_distracted' : 'attention-dot';
    handleAttentionEvents(res.events);
  }

  updateMiniControls();
  broadcastState();

  saveCounter += 1;
  if (saveCounter % 5 === 0) {
    persistSession();
  }
  if (saveCounter >= 10) {
    saveCounter = 0;
    persistProductivity();
    window.studyBuddy.saveStats(statsByDate);
  }
}, 1000);

// UI handlers inside overlay
timerToggleBtn.addEventListener('click', () => {
  lastTimerWallMs = Date.now();
  clearAwayAutoPause();
  if (timer.status === 'running') handleTimerEvents(timer.pause());
  else if (timer.status === 'paused') handleTimerEvents(timer.resume());
  else handleTimerEvents(timer.start(settings));
  updateMiniControls();
  broadcastState();
});

openPanelBtn.addEventListener('click', () => window.studyBuddy.openPanel());

camToggleBtn.addEventListener('click', async () => {
  settings.cameraEnabled = !settings.cameraEnabled;
  await window.studyBuddy.saveSettings(settings);
  if (settings.cameraEnabled) await tracker.start();
  else tracker.stop();
  updateMiniControls();
  broadcastState();
});

muteToggleBtn.addEventListener('click', async () => {
  settings.muted = !settings.muted;
  if (settings.muted) speech.stop();
  await window.studyBuddy.saveSettings(settings);
  updateMiniControls();
  broadcastState();
});

imBackBtn.addEventListener('click', () => {
  attention.acknowledge();
  if (autoPausedByAway && timer.phase === 'study' && timer.status === 'paused') {
    clearAwayAutoPause();
    lastTimerWallMs = Date.now();
    handleTimerEvents(timer.resume());
    persistSession();
    updateMiniControls();
    broadcastState();
  }
  bubbleEl.classList.add('hidden');
  showSpeech(pickLine(settings.personality, 'welcomeBack', lastSpokenLine), {
    mood: 'happy',
    sfxType: 'chime',
    persistMs: 4500,
    tag: 'attention',
  });
});

const recorder = new MicRecorder();

let micAlwaysOn = false;

function toggleVoiceListening() {
  micAlwaysOn = !micAlwaysOn;
  micToggleBtn.classList.toggle('mic-on', micAlwaysOn);
  if (!micAlwaysOn) {
    if (recorder.recording) recorder.stop();
    return;
  }
  micLoop();
}

// Keeps listening until the user clicks the mic again; waits for the buddy to finish talking so it doesn't hear itself.
async function micLoop() {
  while (micAlwaysOn) {
    while (speech.isSpeaking && micAlwaysOn) await new Promise((r) => setTimeout(r, 200));
    if (!micAlwaysOn) break;
    await listenOnce();
    if (!micAlwaysOn) break;
    await new Promise((r) => setTimeout(r, 300));
  }
}

async function listenOnce() {
  if (isListening) return;

  isListening = true;
  speech.stop();
  micToggleBtn.classList.add('listening');
  if (bubbleHideTimeout) clearTimeout(bubbleHideTimeout);
  character.setMood('listening');
  speechTextEl.textContent = '🎤 Listening... speak now!';
  badgeEl.classList.add('hidden');
  imBackBtn.classList.add('hidden');
  bubbleEl.className = 'speech-bubble level-1';
  window.studyBuddy.sttBroadcast({ type: 'status', state: 'listening' });

  try {
    const samples = await recorder.start();
    micToggleBtn.classList.remove('listening');

    if (!samples || samples.length < 1600) {
      isListening = false;
      bubbleEl.classList.add('hidden');
      restoreAmbientMood();
      window.studyBuddy.sttBroadcast({ type: 'stopped' });
      return;
    }

    speechTextEl.textContent = '🎤 Hearing you...';
    window.studyBuddy.sttBroadcast({ type: 'status', state: 'transcribing' });

    const res = await window.studyBuddy.sttTranscribe(samples, settings.sttModel || 'base');
    isListening = false;

    if (!res?.ok) {
      window.studyBuddy.sttBroadcast({ type: 'error', message: res?.error || 'Transcription failed' });
      showSpeech(res?.error || 'Could not transcribe audio.', { mood: 'error', speak: false, persistMs: 6000 });
      return;
    }

    if (res.text) {
      window.studyBuddy.sttBroadcast({ type: 'final', text: res.text });
      await handleUserChat(res.text, { source: 'voice' });
    } else {
      window.studyBuddy.sttBroadcast({ type: 'stopped' });
      bubbleEl.classList.add('hidden');
      restoreAmbientMood();
    }
  } catch (err) {
    isListening = false;
    micAlwaysOn = false;
    micToggleBtn.classList.remove('listening', 'mic-on');
    const msg = err?.message || 'Microphone permission denied or unavailable.';
    window.studyBuddy.sttBroadcast({ type: 'error', message: msg });
    showSpeech(msg, { mood: 'error', speak: false, persistMs: 6500 });
  }
}

micToggleBtn.addEventListener('click', toggleVoiceListening);

window.studyBuddy.onSttEvent((ev) => {
  if (ev?.type === 'status' && ev.state === 'loading_model') {
    speechTextEl.textContent = '🎤 Loading local speech model (first time)...';
  }
});

let quickChatOpenedAt = 0;

function closeQuickChat() {
  quickChatForm.classList.add('hidden');
  window.studyBuddy?.setOverlayFocusable?.(false);
}

quickChatBtn.addEventListener('click', () => {
  quickActionsMenu?.classList.add('hidden');
  const opening = quickChatForm.classList.contains('hidden');
  if (opening) {
    quickChatOpenedAt = Date.now();
    quickChatForm.classList.remove('hidden');
    window.studyBuddy?.setOverlayFocusable?.(true);
    quickChatInput.focus();
    setTimeout(() => {
      if (!quickChatForm.classList.contains('hidden')) quickChatInput.focus();
    }, 60);
  } else {
    closeQuickChat();
  }
});

quickChatInput?.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    e.preventDefault();
    closeQuickChat();
  }
});

quickChatInput?.addEventListener('blur', () => {
  setTimeout(() => {
    if (Date.now() - quickChatOpenedAt < 250) return;
    if (document.activeElement !== quickChatInput && !quickChatForm.classList.contains('hidden')) {
      closeQuickChat();
    }
  }, 120);
});

quickActionsBtn?.addEventListener('click', () => {
  closeQuickChat();
  quickActionsMenu?.classList.toggle('hidden');
});

clickThroughBtn?.addEventListener('click', () => {
  quickActionsMenu?.classList.add('hidden');
  const next = !settings.overlayClickThrough;
  window.studyBuddy?.setClickThrough?.(next);
});

hideOverlayBtn?.addEventListener('click', () => {
  quickActionsMenu?.classList.add('hidden');
  closeQuickChat();
  window.studyBuddy?.toggleOverlay?.();
});

toolbarCollapseBtn?.addEventListener('click', async () => {
  settings = mergeSettings({ ...settings, toolbarCollapsed: !settings.toolbarCollapsed });
  await window.studyBuddy.saveSettings(settings);
  updateMiniControls();
  broadcastState();
});

qaCompactBtn?.addEventListener('click', async () => {
  quickActionsMenu?.classList.add('hidden');
  settings = mergeSettings({ ...settings, overlayCompact: !settings.overlayCompact });
  await window.studyBuddy.saveSettings(settings);
  updateMiniControls();
  broadcastState();
});

qaSnapBtn?.addEventListener('click', () => {
  quickActionsMenu?.classList.add('hidden');
  const idx = OVERLAY_ANCHORS.indexOf(settings.overlayAnchor || 'bottom-right');
  const nextAnchor = OVERLAY_ANCHORS[(idx + 1) % OVERLAY_ANCHORS.length];
  window.studyBuddy?.snapOverlayAnchor?.(nextAnchor);
});

qaRestartBtn?.addEventListener('click', () => {
  quickActionsMenu?.classList.add('hidden');
  clearAwayAutoPause();
  lastTimerWallMs = Date.now();
  handleTimerEvents(timer.execRestart(settings).events);
  persistSession();
  updateMiniControls();
  broadcastState();
});

qaBreakBtn?.addEventListener('click', () => {
  quickActionsMenu?.classList.add('hidden');
  clearAwayAutoPause();
  lastTimerWallMs = Date.now();
  handleTimerEvents(timer.execStartBreak(settings).events);
  persistSession();
  updateMiniControls();
  broadcastState();
});

quickChatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const val = quickChatInput.value;
  quickChatInput.value = '';
  closeQuickChat();
  handleUserChat(val);
});

// Dynamic pass-through for empty overlay canvas & OS-coordinate window dragging
function endStageDrag(ev = null) {
  if (!isDraggingStage) return;
  isDraggingStage = false;
  window.studyBuddy?.dragOverlay?.('end');
  const underCursor =
    ev && Number.isFinite(ev.clientX) && Number.isFinite(ev.clientY)
      ? document.elementFromPoint(ev.clientX, ev.clientY)
      : characterStageEl;
  updateDynamicPassThrough(underCursor);
}

characterStageEl?.addEventListener('pointerdown', (e) => {
  if (settings.overlayClickThrough || e.button !== 0) return;
  isDraggingStage = true;
  try {
    characterStageEl.setPointerCapture?.(e.pointerId);
  } catch (_) {}
  window.studyBuddy?.dragOverlay?.('start');
  updateDynamicPassThrough(characterStageEl);
});
window.addEventListener('pointerup', (e) => endStageDrag(e));
window.addEventListener('mouseup', (e) => endStageDrag(e));
window.addEventListener('pointercancel', (e) => endStageDrag(e));
window.addEventListener('blur', () => endStageDrag(null));
document.addEventListener(
  'mousemove',
  (ev) => {
    if (isDraggingStage) {
      if ((ev.buttons & 1) === 0) endStageDrag(ev);
      return;
    }
    const hit =
      Number.isFinite(ev.clientX) && Number.isFinite(ev.clientY)
        ? document.elementFromPoint(ev.clientX, ev.clientY) || ev.target
        : ev.target;
    updateDynamicPassThrough(hit);
  },
  { passive: true }
);
document.addEventListener('mouseleave', () => {
  if (!isDraggingStage) updateDynamicPassThrough(null);
});
document.documentElement.addEventListener('pointerleave', () => {
  if (!isDraggingStage) updateDynamicPassThrough(null);
});

// IPC commands from Control Panel & Tray
window.studyBuddy.onCommand(async (cmd) => {
  if (!cmd || !cmd.type) return;
  if (cmd.type.startsWith('timer:')) {
    clearAwayAutoPause();
  }
  switch (cmd.type) {
    case 'state:request':
      broadcastState();
      break;
    case 'timer:start':
      lastTimerWallMs = Date.now();
      handleTimerEvents(timer.start(settings));
      persistSession();
      break;
    case 'timer:restart':
      lastTimerWallMs = Date.now();
      handleTimerEvents(timer.execRestart(settings, { target: cmd.target || 'active' }).events);
      persistSession();
      break;
    case 'timer:newSession':
      lastTimerWallMs = Date.now();
      handleTimerEvents(timer.execStartNewSession(settings, { minutes: cmd.minutes || null }).events);
      persistSession();
      break;
    case 'timer:startBreak':
      lastTimerWallMs = Date.now();
      handleTimerEvents(timer.execStartBreak(settings, { minutes: cmd.minutes || null }).events);
      persistSession();
      break;
    case 'timer:completeSession':
      lastTimerWallMs = Date.now();
      handleTimerEvents(timer.execCompleteSession(settings, getTodayStats(), { startBreak: false }).events);
      persistSession();
      window.studyBuddy.saveStats(statsByDate);
      break;
    case 'timer:extend':
      lastTimerWallMs = Date.now();
      handleTimerEvents(timer.execExtend(cmd.minutes, settings).events);
      persistSession();
      break;
    case 'timer:pause':
      handleTimerEvents(timer.pause());
      lastTimerWallMs = Date.now();
      persistSession();
      break;
    case 'timer:resume':
      lastTimerWallMs = Date.now();
      handleTimerEvents(timer.resume());
      persistSession();
      break;
    case 'timer:reset':
      handleTimerEvents(timer.reset(settings));
      lastTimerWallMs = Date.now();
      attention.reset();
      bubbleEl.classList.add('hidden');
      restoreAmbientMood();
      persistSession();
      break;
    case 'timer:skip':
      lastTimerWallMs = Date.now();
      handleTimerEvents(timer.skipPhase(settings));
      persistSession();
      break;
    case 'timer:toggle':
      lastTimerWallMs = Date.now();
      if (timer.status === 'running') handleTimerEvents(timer.pause());
      else if (timer.status === 'paused') handleTimerEvents(timer.resume());
      else handleTimerEvents(timer.start(settings));
      persistSession();
      break;
    case 'desk:calibrateStep': {
      const step = cmd.step;
      if (step !== 'reset' && !lastObservation.facePresent) {
        showSpeech("I can't see your face yet — look at the camera and try again!", {
          mood: 'thinking',
          speak: false,
          persistMs: 4500,
          tag: 'calibration',
        });
        break;
      }
      const yaw = Number(lastObservation.yawDeg || 0);
      const pitch = Number(lastObservation.pitchDeg || 0);
      if (step === 'reset') {
        settings = mergeSettings({
          ...settings,
          deskCalibrated: false,
          centerYawDeg: 0,
          centerPitchDeg: 0,
          studyYawMinDeg: -38,
          studyYawMaxDeg: 38,
          tvZoneYawDeg: null,
        });
      } else if (step === 'center') {
        settings = mergeSettings({ ...settings, centerYawDeg: yaw, centerPitchDeg: pitch, deskCalibrated: true });
      } else if (step === 'left') {
        const min = Math.min(yaw, Number(settings.studyYawMaxDeg ?? yaw));
        const max = Math.max(yaw, Number(settings.studyYawMaxDeg ?? yaw));
        settings = mergeSettings({ ...settings, studyYawMinDeg: min, studyYawMaxDeg: max, deskCalibrated: true });
      } else if (step === 'right') {
        const min = Math.min(Number(settings.studyYawMinDeg ?? yaw), yaw);
        const max = Math.max(Number(settings.studyYawMinDeg ?? yaw), yaw);
        settings = mergeSettings({ ...settings, studyYawMinDeg: min, studyYawMaxDeg: max, deskCalibrated: true });
      } else if (step === 'tv') {
        settings = mergeSettings({ ...settings, tvZoneYawDeg: yaw, deskCalibrated: true });
      }
      await window.studyBuddy.saveSettings(settings);
      break;
    }
    case 'overlay:positionSynced':
      settings = mergeSettings({
        ...settings,
        overlayX: cmd.x,
        overlayY: cmd.y,
        ...(cmd.anchor ? { overlayAnchor: cmd.anchor } : {}),
        ...(cmd.floatingEnabled !== undefined ? { floatingEnabled: cmd.floatingEnabled } : {}),
      });
      break;
    case 'overlay:passThroughReset':
      lastPassThrough = true;
      break;
    case 'settings:update': {
      const prevCam = settings.cameraEnabled;
      settings = mergeSettings({ ...settings, ...(cmd.settings || {}) });
      timer.applySettings(settings);
      await window.studyBuddy.saveSettings(settings);
      if (settings.muted) speech.stop();
      if (settings.cameraEnabled !== prevCam) {
        if (settings.cameraEnabled) await tracker.start();
        else tracker.stop();
      }
      break;
    }
    case 'camera:toggle':
      settings.cameraEnabled = !settings.cameraEnabled;
      await window.studyBuddy.saveSettings(settings);
      if (settings.cameraEnabled) await tracker.start();
      else tracker.stop();
      break;
    case 'camera:preview':
      previewRequested = Boolean(cmd.enabled);
      tracker.setPreviewEnabled(previewRequested);
      break;
    case 'audio:toggleMute':
      settings.muted = !settings.muted;
      if (settings.muted) speech.stop();
      await window.studyBuddy.saveSettings(settings);
      break;
    case 'chat:userMessage':
      await handleUserChat(cmd.text);
      return;
    case 'stt:toggle':
      await toggleVoiceListening();
      return;
    case 'buddy:acknowledge':
      attention.acknowledge();
      bubbleEl.classList.add('hidden');
      restoreAmbientMood();
      break;
    case 'memory:update':
      memoryStore.updateById(cmd.id, { content: cmd.content });
      persistMemories();
      break;
    case 'memory:delete':
      memoryStore.deleteById(cmd.id);
      persistMemories();
      break;
    case 'memory:clear':
      memoryStore.clearAll();
      persistMemories();
      break;
    case 'voice:preview':
      speech.previewVoice(cmd.voiceId, {
        speed: cmd.speed,
        pitch: cmd.pitch,
        settings,
      });
      return;
    case 'character:introduce': {
      const charId = cmd.characterId || settings.selectedCharacterId || 'casual';
      const charDef = getDefaultCharacter(charId);
      const introText = getCharacterIntroduction(charId, {
        languageMode: settings.languageMode || 'auto',
        arabicDialect: settings.arabicDialect || 'jordanian',
      });
      if (!introText) return;
      speech.stop();
      if (bubbleHideTimeout) clearTimeout(bubbleHideTimeout);
      lastSpokenLine = introText;
      const greetingMood = charDef.greetingMood || 'happy';
      currentMood = greetingMood;
      character.setMood(greetingMood);
      speechTextEl.dir = 'auto';
      speechTextEl.textContent = introText;
      bubbleEl.className = 'speech-bubble level-0';
      badgeEl.classList.add('hidden');
      imBackBtn.classList.add('hidden');
      intActionsEl?.classList.add('hidden');
      broadcastState();

      if (settings.introMuted || settings.muted) {
        bubbleHideTimeout = setTimeout(() => {
          if (lastSpokenLine === introText) {
            bubbleEl.classList.add('hidden');
            restoreAmbientMood();
            broadcastState();
          }
        }, 4200);
        return;
      }

      speech.introduceCharacter(
        charId,
        {
          ...settings,
          selectedCharacterId: charId,
          selectedVoiceId: settings.characterVoices?.[charId] ? settings.selectedVoiceId : '',
        },
        {
          onWordSync: (sync) => {
            if (lastSpokenLine !== introText) return;
            if (sync.done) {
              speechTextEl.dir = 'auto';
      speechTextEl.textContent = introText;
            } else if (Array.isArray(sync.words) && sync.words.length > 0) {
              renderSyncedWords(sync.words, sync.wordIndex);
            }
          },
          onDone: () => {
            if (lastSpokenLine !== introText) return;
            speechTextEl.dir = 'auto';
      speechTextEl.textContent = introText;
            bubbleHideTimeout = setTimeout(() => {
              if (lastSpokenLine === introText) {
                bubbleEl.classList.add('hidden');
                restoreAmbientMood();
                broadcastState();
              }
            }, 2200);
          },
        }
      );
      return;
    }
    case 'character:stopIntro':
      lastSpokenLine = '';
      speech.stop();
      if (bubbleHideTimeout) clearTimeout(bubbleHideTimeout);
      bubbleEl.classList.add('hidden');
      restoreAmbientMood();
      broadcastState();
      return;
    case 'productivity:clear':
      productivityTracker.clearHistory();
      persistProductivity();
      break;
    case 'intervention:override':
      clearPendingIntervention();
      interventionEngine.setTemporaryOverride(15 * 60 * 1000);
      showSpeech('Distraction interventions paused for 15 minutes.', { mood: 'idle', speak: false, persistMs: 4500 });
      break;
    case 'intervention:test': {
      clearPendingIntervention();
      let left = 5;
      pendingIntervention = { dryRun: true, target: { label: 'Sample Distraction (Dry Run)' } };
      intActionsEl?.classList.remove('hidden');
      intCloseBtn?.classList.add('hidden');
      showSpeech(`Test countdown (${settings.interventionMode}): Cancel anytime (${left}s)...`, {
        mood: 'notification',
        sfxType: 'nudge',
        speak: false,
        persistMs: 7000,
        tag: 'intervention',
      });
      activeCountdownTimer = setInterval(() => {
        left -= 1;
        if (!pendingIntervention) {
          clearPendingIntervention();
          return;
        }
        if (left <= 0) {
          clearPendingIntervention();
          performVerifiedBrowserClose({ label: 'Sample Tab' }, '', { dryRun: true });
          showSpeech('Dry-run intervention test completed safely (no tabs closed).', { mood: 'happy', speak: false, persistMs: 4500 });
        } else {
          speechTextEl.textContent = `Test countdown (${settings.interventionMode}): Cancel anytime (${left}s)...`;
        }
      }, 1000);
      return;
    }
    case 'demo:reaction': {
      const kind = cmd.kind;
      if (kind === 'praise') {
        showSpeech(pickLine(settings.personality, 'focusedPraise', lastSpokenLine), { mood: 'happy', sfxType: 'chime' });
      } else if (kind === 'checkin') {
        showSpeech(pickLine(settings.personality, 'checkIn', lastSpokenLine), { mood: 'thinking', sfxType: 'nudge' });
      } else if (kind === 'shout') {
        showSpeech(pickLine(settings.personality, 'distractedL3', lastSpokenLine), { mood: 'shouting', level: 3, sfxType: 'shout' });
      } else if (kind === 'dramatic') {
        showSpeech(pickLine(settings.personality, 'distractedL4', lastSpokenLine), { mood: 'dramatic', level: 4, sfxType: 'dramatic' });
      } else if (kind === 'celebrate') {
        showSpeech(pickLine(settings.personality, 'goalComplete', lastSpokenLine), { mood: 'celebrating', sfxType: 'celebrate' });
      }
      return;
    }
  }
  updateMiniControls();
  broadcastState();
});

async function init() {
  const saved = await window.studyBuddy.loadData();
  const savedMemories = await window.studyBuddy.loadMemory?.();
  if (Array.isArray(savedMemories)) {
    memoryStore.fromJSON(savedMemories);
  }
  const savedProd = await window.studyBuddy.loadProductivity?.();
  if (savedProd) {
    productivityTracker.fromJSON(savedProd);
  }
  settings = mergeSettings(saved.settings);
  // Repair degenerate narrow calibration (< 15° span) or bogus center tvZoneYawDeg === 0
  if (settings.deskCalibrated) {
    const span = Math.abs(Number(settings.studyYawMaxDeg ?? 0) - Number(settings.studyYawMinDeg ?? 0));
    const badTv = settings.tvZoneYawDeg !== null && Math.abs(Number(settings.tvZoneYawDeg) - Number(settings.centerYawDeg || 0)) < 25;
    if (span < 15 || badTv) {
      const cy = Number(settings.centerYawDeg || 0);
      settings = mergeSettings({
        ...settings,
        ...(span < 15 ? { studyYawMinDeg: Math.round(cy - 34), studyYawMaxDeg: Math.round(cy + 34) } : {}),
        ...(badTv ? { tvZoneYawDeg: null } : {}),
      });
      window.studyBuddy.saveSettings(settings);
    }
  }
  statsByDate = saved.statsByDate || {};
  timer = new TimerEngine(settings);

  if (saved.emotionState) {
    emotion.restore(saved.emotionState);
  }
  if (Array.isArray(saved.chatHistory) && saved.chatHistory.length > 0) {
    chatHistory.push(...saved.chatHistory.slice(-30));
  }

  const restoreInfo = timer.restore(saved.timerState, Date.now(), settings);
  updateMiniControls();
  restoreAmbientMood();
  updateDynamicPassThrough(null);

  if (settings.cameraEnabled) {
    tracker.start();
  }

  setTimeout(() => {
    if (restoreInfo.restored) {
      const clock = formatClock(timer.remainingSec);
      const msg = restoreInfo.wasRunning
        ? `Welcome back! Resumed your ${timer.phase} session (${clock} remaining).`
        : `Session restored (${clock} paused). Hit Resume whenever you're ready!`;
      showSpeech(msg, { mood: 'encouraging', sfxType: 'chime', speak: true, persistMs: 6500, tag: 'greeting' });
    } else {
      showSpeech(
        `Hey! I'm your ${getPersonality(settings.personality).name}. Hit Start whenever you're ready to study!`,
        { mood: 'happy', sfxType: 'chime', speak: true, persistMs: 6500, tag: 'greeting' }
      );
    }
  }, 500);
}

intCloseBtn?.addEventListener('click', async () => {
  const act = pendingIntervention;
  clearPendingIntervention();
  if (act && !act.dryRun) {
    const res = await performVerifiedBrowserClose(act.target, act.studyApp);
    showSpeech(res?.ok ? 'Closed that tab — back to focus!' : `Could not close tab (${res?.reason || 'denied'}).`, {
      mood: res?.ok ? 'happy' : 'thinking',
      speak: false,
      persistMs: 4500,
    });
  }
});

intCancelBtn?.addEventListener('click', () => {
  clearPendingIntervention();
  interventionEngine.logIntervention({ mode: 'cancelled', label: 'User cancelled', result: 'Cancelled cleanly' });
  bubbleEl.classList.add('hidden');
  restoreAmbientMood();
  broadcastState();
});

intOverrideBtn?.addEventListener('click', () => {
  clearPendingIntervention();
  interventionEngine.setTemporaryOverride(15 * 60 * 1000);
  interventionEngine.logIntervention({ mode: 'override', label: 'Paused 15m', result: 'User override' });
  showSpeech('Paused interventions for 15 minutes.', { mood: 'idle', speak: false, persistMs: 4000 });
});

window.addEventListener('beforeunload', () => {
  clearPendingIntervention();
  persistProductivity();
  character.destroy();
  tracker.stop();
});

init();
