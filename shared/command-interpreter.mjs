import { mergeSettings } from './defaults.mjs';

export const INTENTS = [
  'timer.restart',
  'timer.start_new',
  'timer.extend',
  'timer.set_duration',
  'timer.complete_session',
  'timer.start_break',
  'timer.pause',
  'timer.resume',
  'timer.reset',
  'timer.query_remaining',
  'audio.mute',
  'audio.unmute',
  'camera.enable',
  'camera.disable',
  'screen_monitor.enable',
  'screen_monitor.disable',
  'personality.set',
  'buddy.acknowledge',
  'window.open_panel',
  'chat',
];

const NUMBER_WORDS = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  ninety: 90,
};

function parseSpokenNumber(phrase) {
  const clean = String(phrase || '').trim().toLowerCase().replace(/-/g, ' ');
  if (/^\d+$/.test(clean)) return parseInt(clean, 10);
  if (NUMBER_WORDS[clean] !== undefined) return NUMBER_WORDS[clean];
  const parts = clean.split(/\s+/);
  if (parts.length === 2 && NUMBER_WORDS[parts[0]] >= 20 && NUMBER_WORDS[parts[1]] < 10) {
    return NUMBER_WORDS[parts[0]] + NUMBER_WORDS[parts[1]];
  }
  return null;
}

/**
 * Extracts explicit minute/hour durations from natural language (e.g. "50 minutes",
 * "half an hour", "twenty five mins", "2 hours"). Ignores idioms like "for a second".
 */
export function extractDurationMinutes(text) {
  const s = String(text || '').toLowerCase();
  if (/\bhalf\s+(?:an\s+)?hour\b/.test(s)) return 30;
  if (/\bquarter\s+(?:of\s+an\s+)?hour\b/.test(s)) return 15;
  if (/\b(?:an|one|1)\s+hour\b/.test(s)) return 60;

  const numUnit = s.match(
    /\b(\d{1,3}|(?:twenty|thirty|forty|fifty|sixty)[\s-](?:one|two|three|four|five|six|seven|eight|nine)|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|ninety)\s*(hours?|hrs?|hr|minutes?|mins?|min)\b/
  );
  if (!numUnit) return null;
  const val = parseSpokenNumber(numUnit[1]);
  if (!val || val <= 0) return null;
  const unit = numUnit[2];
  const mins = /^h/.test(unit) ? val * 60 : val;
  return Math.max(1, Math.min(180, mins));
}

export function formatDurationWords(totalSec) {
  const sec = Math.max(0, Math.round(Number(totalSec) || 0));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m > 0 && s === 0) return `${m} ${m === 1 ? 'minute' : 'minutes'}`;
  if (m > 0) return `${m} ${m === 1 ? 'minute' : 'minutes'} and ${s} ${s === 1 ? 'second' : 'seconds'}`;
  return `${s} ${s === 1 ? 'second' : 'seconds'}`;
}

function makeResult(intent, confidence, slots = {}, needsLlm = false) {
  return { intent, confidence, slots, needsLlm };
}

function detectPersonalitySlot(clean) {
  const map = [
    ['drill_sergeant', /\b(?:drill\s*sergeant|sergeant)\b/],
    ['friendly', /\bfriendly(?:\s+coach)?\b/],
    ['strict', /\bstrict(?:\s+mentor)?\b/],
    ['sarcastic', /\bsarcastic(?:\s+pal)?\b/],
    ['funny', /\bfunny(?:\s+sidekick)?\b/],
  ];
  for (const [id, regex] of map) {
    if (regex.test(clean)) return id;
  }
  return null;
}

const UNSAFE_EXEC_PATTERN =
  /\b(?:rm\s+-rf|sudo\s+|bash\s+-c|sh\s+-c|zsh\s+-c|powershell|curl\s+http|wget\s+http|eval\s*\(|exec\s*\(|spawn\s*\(|child_process)\b/i;

/**
 * Normalizes informal slang, abbreviations, and common voice/typing typos
 * before semantic classification.
 */
export function normalizeInformalText(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/[“”"']/g, "'")
    .replace(/[.,!?]+$/g, '')
    .replace(/\bgimme\b/g, 'give me')
    .replace(/\bwanna\b/g, 'want to')
    .replace(/\bgonna\b/g, 'going to')
    .replace(/\bplz\b|\bpls\b/g, 'please')
    .replace(/\bstuding\b|\bstudyng\b/g, 'studying')
    .replace(/\brestrt\b|\brestat\b/g, 'restart')
    .replace(/\bpaus\b/g, 'pause')
    .replace(/\bminuts\b|\bminuets\b/g, 'minutes')
    .replace(/\bsesh\b/g, 'session')
    .replace(/\s+/g, ' ');
}

/**
 * Strictly validates every action before execution: checks whitelisted intent,
 * clamps numeric slots, and blocks arbitrary shell/code strings.
 */
export function validateAction(classification) {
  if (!classification || typeof classification !== 'object') {
    return { valid: false, action: null, error: 'Invalid classification object' };
  }
  const { intent, slots = {} } = classification;
  if (!INTENTS.includes(intent)) {
    return { valid: false, action: null, error: `Unknown intent: ${intent}` };
  }
  if (slots.rawCommand && UNSAFE_EXEC_PATTERN.test(String(slots.rawCommand))) {
    return { valid: false, action: null, error: 'Blocked unsafe system command' };
  }
  const cleanSlots = {};
  if (slots.minutes !== undefined && slots.minutes !== null) {
    const mins = Number(slots.minutes);
    if (!Number.isFinite(mins) || mins <= 0) {
      return { valid: false, action: null, error: 'Invalid duration minutes' };
    }
    cleanSlots.minutes = Math.max(1, Math.min(180, Math.round(mins)));
  }
  if (slots.target === 'study' || slots.target === 'break' || slots.target === 'active') {
    cleanSlots.target = slots.target;
  }
  if (slots.personality && ['friendly', 'strict', 'sarcastic', 'funny', 'drill_sergeant'].includes(slots.personality)) {
    cleanSlots.personality = slots.personality;
  }
  return {
    valid: true,
    action: { intent, slots: cleanSlots },
    error: null,
  };
}

/**
 * High-level utterance discriminator: question, instruction/command,
 * correction, feedback/preference, or casual chat.
 */
export function classifyUtteranceType(rawText, context = {}) {
  const clean = normalizeInformalText(rawText);
  if (!clean) return 'chat';
  if (/^(?:no\b|nope\b|that'?s not what i meant|when i say\b)/.test(clean)) return 'correction';
  if (/\b(?:keep interrupting|stop interrupting|don'?t interrupt|i prefer|my goal is|currently studying)\b/.test(clean)) {
    return /\b(?:interrupt)\b/.test(clean) ? 'feedback' : 'preference';
  }
  const cls = classifyIntent(clean, context);
  if (cls.intent === 'timer.query_remaining') return 'question';
  if (cls.intent !== 'chat') return 'command';
  if (/^(?:what|why|how|when|where|who|can you|could you|explain)\b/.test(clean) || /\?$/.test(String(rawText || '').trim())) {
    return 'question';
  }
  return 'chat';
}

/**
 * Natural-language intent classifier combining semantic cues, learned aliases,
 * anaphora ("that", "it", "the previous session"), and conversation context.
 */
export function classifyIntent(rawText, context = {}) {
  if (UNSAFE_EXEC_PATTERN.test(String(rawText || ''))) {
    return makeResult('chat', 0);
  }
  const clean = normalizeInformalText(rawText);

  if (!clean) return makeResult('chat', 0);

  // 0. Check learned alias memories ("When I say restart, I mean restart the current session")
  const memories = Array.isArray(context.memories) ? context.memories : [];
  for (const m of memories) {
    if (m?.category === 'correction_feedback' && String(m.key || '').startsWith('alias_') && m.value) {
      const aliasPhrase = String(m.key).slice(6).replace(/_/g, ' ');
      if (aliasPhrase && (clean === aliasPhrase || clean.includes(aliasPhrase)) && INTENTS.includes(m.value)) {
        return makeResult(m.value, 0.95, { target: 'active' });
      }
    }
  }

  const timerSnap = context.timerSnapshot || {};
  const isRunning = timerSnap.status === 'running';
  const isPaused = timerSnap.status === 'paused';
  const wordCount = clean.split(' ').length;
  const minutes = extractDurationMinutes(clean);
  const targetBreak = /\bbreak\b/.test(clean) && !/\b(?:study|work)\b/.test(clean);
  const prevMinutes = Number(context.lastSessionSummary?.minutes || 0) || null;

  // 1. Contextual follow-ups & anaphora resolution ("change that to 40", "repeat the previous session", "do it again")
  const recent = Array.isArray(context.recentMessages) ? context.recentMessages : [];
  const lastBuddyMsg = [...recent].reverse().find((m) => m.sender === 'buddy');
  const isAffirmative =
    /^(?:(?:yes|yeah|yep|sure|ok|okay)(?:\s+(?:let'?s do it|sounds good|do it|go ahead|please))?|let'?s do it|sounds good|do it|go ahead)$/.test(
      clean
    );
  if (isAffirmative && lastBuddyMsg) {
    const lastText = String(lastBuddyMsg.text || '').toLowerCase();
    if (lastBuddyMsg.tag === 'check-in' && /\bbreak\b/.test(lastText)) {
      return makeResult('timer.start_break', 0.88, { minutes });
    }
  }

  if (/\b(?:actually\s+)?(?:make|switch|turn)\s+(?:that|it)\s+(?:a\s+|into\s+a\s+)?break\b/.test(clean)) {
    return makeResult('timer.start_break', 0.9, { minutes });
  }

  if (
    /\b(?:change|set|make|update|adjust)\s+(?:that|it|this)\s+(?:to\s+)?/.test(clean) &&
    minutes
  ) {
    const prevIntent = context.lastAction?.intent || '';
    if (prevIntent === 'timer.extend') {
      return makeResult('timer.extend', 0.89, { minutes });
    }
    const useBreak = prevIntent === 'timer.start_break' || context.lastAction?.slots?.target === 'break' || timerSnap.phase === 'break';
    return makeResult('timer.set_duration', 0.9, { minutes, target: useBreak ? 'break' : 'study' });
  }

  if (/\b(?:the |my )?(?:previous|last)\s+session\b/.test(clean) && /\b(?:repeat|redo|again|restart|same|do|run)\b/.test(clean)) {
    return makeResult('timer.start_new', 0.9, { minutes: prevMinutes });
  }

  if (/^(?:do it again|same thing|again|repeat that)$/.test(clean) && String(context.lastIntent || '').startsWith('timer.')) {
    return makeResult(context.lastIntent, 0.85, { ...(context.lastAction?.slots || {}) });
  }

  // 2. Personality switching
  const pId = detectPersonalitySlot(clean);
  if (pId && /\b(?:switch|change|set|use|mode|personality|be|act|turn into|sound like)\b/.test(clean)) {
    return makeResult('personality.set', 0.94, { personality: pId });
  }

  // 3. Mute / Unmute / Camera / Screen Monitor / Panel / Acknowledge
  if (/\b(?:unmute|turn on (?:the )?(?:sound|audio|voice|volume))\b/.test(clean)) {
    return makeResult('audio.unmute', 0.94);
  }
  if (/\b(?:mute|be quiet|shut up|turn off (?:the )?(?:sound|audio|voice|silence))\b/.test(clean)) {
    return makeResult('audio.mute', 0.94);
  }
  if (/\b(?:turn off|disable|stop|pause)\s+(?:the\s+|my\s+)?(?:camera|webcam|watching me)\b/.test(clean)) {
    return makeResult('camera.disable', 0.93);
  }
  if (/\b(?:turn on|enable|start|resume)\s+(?:the\s+|my\s+)?(?:camera|webcam)\b/.test(clean)) {
    return makeResult('camera.enable', 0.93);
  }
  if (/\b(?:turn off|disable|stop)\s+(?:the\s+)?screen\s*(?:monitoring|monitor|watching)?\b/.test(clean)) {
    return makeResult('screen_monitor.disable', 0.93);
  }
  if (/\b(?:turn on|enable|start)\s+(?:the\s+)?screen\s*(?:monitoring|monitor|watching)?\b/.test(clean)) {
    return makeResult('screen_monitor.enable', 0.93);
  }
  if (/\b(?:i'?m back|im back|back to work|back now|put (?:the )?phone (?:down|away)|putting (?:the )?phone (?:down|away))\b/.test(clean)) {
    return makeResult('buddy.acknowledge', 0.92);
  }
  if (/\b(?:open|show|bring up)\s+(?:the\s+|my\s+)?(?:settings|control panel|dashboard|panel)\b/.test(clean)) {
    return makeResult('window.open_panel', 0.93);
  }

  // 4. Query remaining time ("How much time do I have left?", "time remaining?", "when is my break?")
  if (
    /\b(?:how much time|how long(?: do i have| is)? left|time left|time remaining|minutes? left|seconds? left|what(?:'s| is) (?:left on )?(?:the |my )?timer|how long until (?:my |the )?break)\b/.test(
      clean
    )
  ) {
    return makeResult('timer.query_remaining', 0.95);
  }

  // 5. Extend / Add time ("Give me another 50 minutes", "add 15 mins", "50 more minutes", "extend by 10 minutes")
  if (
    minutes &&
    /\b(?:another|more|extra|add|extend|plus|push|bump|increase|keep going for)\b/.test(clean) &&
    !/\b(?:set|new session|new timer|switch|break)\b/.test(clean)
  ) {
    return makeResult('timer.extend', 0.93, { minutes });
  }

  // 6. Restart active timer ("Restart my timer", "Start over", "Begin again", "Redo the timer")
  if (
    /\b(?:restart|redo|re-run)\b/.test(clean) && (/\b(?:timer|session|clock|pomodoro|break|it)\b/.test(clean) || wordCount <= 3) ||
    /\b(?:start over|begin again|from the top|start (?:the |my |this )?(?:timer|session) over)\b/.test(clean) ||
    clean === 'restart'
  ) {
    return makeResult('timer.restart', 0.94, { target: targetBreak ? 'break' : 'active' });
  }

  // 7. Complete / Finish current session ("I've finished this session", "I'm done studying", "wrap up this session")
  if (
    /\b(?:i'?ve |i have |just |already |i'?m |i am )?(?:finished|completed|done with|wrapped up|wrap up|mark .* complete|finish(?:ed)?)\s+(?:this |the |my )?(?:study\s+)?(?:session|block|round|pomodoro|studying)\b/.test(
      clean
    ) ||
    /^(?:i'?m done|i am done|done studying|session complete|finished studying)$/.test(clean)
  ) {
    return makeResult('timer.complete_session', 0.92);
  }

  // 8. Break ("Let's take a break", "I need a 10 minute break", "break time", "switch to break")
  const hasBreakQuestion = /\b(?:should i|do you think|can i ask|why)\b/.test(clean);
  if (
    !hasBreakQuestion &&
    (/\b(?:take|start|have|need|want|go on|switch to|skip to|give me)\s+(?:a\s+|my\s+)?(?:\d+\s*(?:min|mins|minute|minutes)\s+)?break\b/.test(clean) ||
      /\b(?:break time|start break|skip phase|let'?s break)\b/.test(clean))
  ) {
    return makeResult('timer.start_break', 0.93, { minutes });
  }

  // 9. Start new session (explicitly fresh session or duration setup)
  if (
    /\b(?:start|begin|launch|kick off|create)\s+(?:a\s+)?(?:new|fresh|another)\s+(?:study\s+)?(?:session|timer|block|round)\b/.test(clean) ||
    clean === 'new session' ||
    clean === 'fresh session'
  ) {
    return makeResult('timer.start_new', 0.94, { minutes });
  }

  if (
    minutes &&
    (/\b(?:set|make|change)\s+(?:the\s+|my\s+)?(?:timer|session|break|clock)\b/.test(clean) ||
      /\b(?:study|focus|work)\s+for\s+/.test(clean) ||
      /\bsession\s+(?:for|of)\b/.test(clean) ||
      /\b(?:minute|min|mins|hour|hours)\s+(?:study\s+)?(?:session|timer|block|countdown)\b/.test(clean) ||
      (/\bgive me\b/.test(clean) && !/\banother\b|\bmore\b/.test(clean)))
  ) {
    return makeResult('timer.set_duration', 0.92, {
      minutes,
      target: targetBreak ? 'break' : 'study',
    });
  }

  // 10. Pause ("pause", "pause for a second", "freeze the timer", or contextual "hold on" while running)
  if (/\bpause\b/.test(clean) && !/\bunpause\b/.test(clean)) {
    return makeResult('timer.pause', 0.94);
  }
  if (/\b(?:freeze|halt)\s+(?:the\s+|my\s+)?(?:timer|session|clock)\b/.test(clean)) {
    return makeResult('timer.pause', 0.9);
  }
  if (isRunning && wordCount <= 5 && /^(?:hold on|wait|wait a sec|wait a second|hang on|one second|give me a sec)$/.test(clean)) {
    return makeResult('timer.pause', 0.84);
  }

  // 11. Resume ("resume", "unpause", "continue", "keep going", "pick back up")
  if (/\b(?:resume|unpause)\b/.test(clean) || (wordCount <= 4 && /\b(?:continue|keep going|pick back up|carry on)\b/.test(clean))) {
    return makeResult('timer.resume', 0.92);
  }

  // 12. Reset / Stop ("reset timer", "cancel the session", "stop the timer", "clear timer")
  if (
    /\b(?:reset|stop|cancel|clear|abort|end)\s+(?:the\s+|my\s+|this\s+)?(?:session|timer|clock|countdown)\b/.test(clean) ||
    clean === 'reset timer' ||
    clean === 'stop timer'
  ) {
    return makeResult('timer.reset', 0.92);
  }

  // 13. Start session ("start the session", "let's study", "start timer")
  if (
    /\b(?:start|begin|launch)\s+(?:the\s+|my\s+|a\s+)?(?:study\s+)?(?:session|timer|studying|clock)\b/.test(clean) ||
    /^(?:start|let'?s study|lets study|ready to study|lock in)$/.test(clean)
  ) {
    if (isPaused && /\b(?:timer|session)\b/.test(clean)) {
      return makeResult('timer.resume', 0.82);
    }
    return makeResult('timer.start_new', 0.9, { minutes });
  }

  // Ambiguous short utterance containing control/timer words -> ask local LLM classifier
  const hasControlCue = /\b(?:timer|pomodoro|countdown|stopwatch|alarm|clock)\b/.test(clean);
  if (hasControlCue && wordCount <= 12) {
    return makeResult('chat', 0.45, { minutes }, true);
  }

  return makeResult('chat', 0);
}

/**
 * Validates raw JSON text produced by the optional LLM intent disambiguator.
 */
export function validateLlmIntent(rawText) {
  const match = String(rawText || '').match(/\{[\s\S]*?\}/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]);
    if (!parsed || typeof parsed !== 'object') return null;
    if (!INTENTS.includes(parsed.intent)) return null;
    const slots = {};
    if (parsed.minutes !== undefined && parsed.minutes !== null) {
      const m = Number(parsed.minutes);
      if (Number.isFinite(m) && m >= 1 && m <= 180) {
        slots.minutes = Math.round(m);
      }
    }
    if (typeof parsed.personality === 'string') {
      const p = detectPersonalitySlot(parsed.personality.toLowerCase());
      if (p) slots.personality = p;
    }
    if (parsed.target === 'break' || parsed.target === 'study' || parsed.target === 'active') {
      slots.target = parsed.target;
    }
    return makeResult(parsed.intent, 0.78, slots, false);
  } catch (_) {
    return null;
  }
}

/**
 * Executes a classified intent against live TimerEngine/settings/controls and
 * always verifies the underlying outcome before producing a spoken response.
 */
export function executeStructuredIntent(classification, runtime) {
  const intent = classification?.intent || 'chat';
  const slots = classification?.slots || {};
  const {
    timer,
    settings,
    stats,
    attention,
    onSettingsUpdate,
    onCameraToggle,
    onStopSpeech,
    onAcknowledge,
    onOpenPanel,
  } = runtime;

  if (!intent || intent === 'chat') {
    return { handled: false, ok: false };
  }

  let res = null;
  let reply = '';
  let mood = 'happy';
  let sfxType = 'chime';
  let speak = true;

  switch (intent) {
    case 'timer.restart': {
      res = timer.execRestart(settings, { target: slots.target || 'active' });
      const snap = res.snapshot;
      if (res.ok) {
        const label = snap.phase === 'break' ? 'break' : 'study timer';
        reply = `Restarted your ${label} from ${formatDurationWords(snap.totalSec)}. Let's go!`;
        mood = snap.phase === 'break' ? 'break' : 'happy';
      } else {
        reply = "I couldn't restart the timer right now.";
        mood = 'thinking';
      }
      break;
    }

    case 'timer.start_new': {
      const mins = slots.minutes || null;
      if (mins && onSettingsUpdate) {
        onSettingsUpdate(mergeSettings({ ...settings, mode: 'custom', studyMinutes: mins }));
      }
      res = timer.execStartNewSession(settings, { minutes: mins });
      if (res.ok) {
        reply = `Started a fresh ${formatDurationWords(res.snapshot.totalSec)} study session. Eyes on the prize!`;
        mood = 'happy';
      } else {
        reply = "I couldn't start a new study session right now.";
        mood = 'thinking';
      }
      break;
    }

    case 'timer.extend': {
      const mins = slots.minutes;
      if (!mins) {
        return {
          handled: true,
          ok: false,
          reply: 'Tell me how many minutes to add, and I will update the timer!',
          mood: 'thinking',
          sfxType: 'nudge',
          speak: true,
          events: [],
          tag: 'voice-cmd',
        };
      }
      res = timer.execExtend(mins, settings);
      const snap = res.snapshot;
      if (res.ok && res.reason === 'session_started') {
        reply = `No timer was running, so I started a ${formatDurationWords(snap.totalSec)} study session for you!`;
      } else if (res.ok) {
        const label = snap.phase === 'break' ? 'break' : 'session';
        reply = `Added ${mins} ${mins === 1 ? 'minute' : 'minutes'} to your ${label}. You now have ${formatDurationWords(snap.remainingSec)} remaining!`;
      } else {
        reply = 'Please give me a valid number of minutes between 1 and 180.';
        mood = 'thinking';
      }
      break;
    }

    case 'timer.set_duration': {
      const mins = slots.minutes;
      const target = slots.target === 'break' ? 'break' : 'study';
      if (!mins) {
        return {
          handled: true,
          ok: false,
          reply: 'How many minutes should I set the timer to?',
          mood: 'thinking',
          sfxType: 'nudge',
          speak: true,
          events: [],
          tag: 'voice-cmd',
        };
      }
      if (target === 'study' && onSettingsUpdate) {
        onSettingsUpdate(mergeSettings({ ...settings, mode: 'custom', studyMinutes: mins }));
      } else if (target === 'break' && onSettingsUpdate) {
        onSettingsUpdate(mergeSettings({ ...settings, mode: 'custom', breakMinutes: Math.min(60, mins) }));
      }
      res = timer.execSetCustomDuration(mins, settings, { target, startNow: true });
      if (res.ok) {
        const kind = target === 'break' ? 'break timer' : 'study timer';
        reply = `Set your ${kind} to ${formatDurationWords(res.snapshot.totalSec)} and started it!`;
      } else {
        reply = "I couldn't update the timer duration.";
        mood = 'thinking';
      }
      break;
    }

    case 'timer.complete_session': {
      res = timer.execCompleteSession(settings, stats, { startBreak: false });
      if (res.ok) {
        reply = `Awesome work — session logged complete! You're at ${stats?.sessionsCompleted || 1} session${stats?.sessionsCompleted === 1 ? '' : 's'} today.`;
        mood = 'celebrating';
        sfxType = 'celebrate';
      } else {
        reply = "There's no active study session running right now to finish.";
        mood = 'thinking';
        sfxType = 'nudge';
      }
      break;
    }

    case 'timer.start_break': {
      const mins = slots.minutes || null;
      res = timer.execStartBreak(settings, { minutes: mins });
      if (res.ok) {
        const pausedNote =
          res.snapshot.study?.status === 'paused'
            ? ` (study timer paused cleanly at ${formatDurationWords(res.snapshot.study.remainingSec)})`
            : '';
        reply = `Break started for ${formatDurationWords(res.snapshot.totalSec)}${pausedNote}. Stretch and hydrate!`;
        mood = 'break';
        sfxType = 'break';
      } else {
        reply = "I couldn't start the break timer right now.";
        mood = 'thinking';
      }
      break;
    }

    case 'timer.pause': {
      res = timer.execPause();
      if (res.ok) {
        reply = `Paused at ${formatDurationWords(res.snapshot.remainingSec)} remaining. Say resume whenever you're ready!`;
        mood = 'idle';
      } else {
        reply =
          res.reason === 'already_paused'
            ? `Your timer is already paused with ${formatDurationWords(res.snapshot.remainingSec)} left.`
            : 'No timer is running right now, so there is nothing to pause.';
        mood = 'thinking';
        sfxType = 'nudge';
      }
      break;
    }

    case 'timer.resume': {
      res = timer.execResume();
      if (res.ok) {
        const label = res.snapshot.phase === 'break' ? 'break' : 'study session';
        reply = `Resumed your ${label} with ${formatDurationWords(res.snapshot.remainingSec)} remaining. Back to it!`;
        mood = res.snapshot.phase === 'break' ? 'break' : 'happy';
      } else {
        reply =
          res.reason === 'already_running'
            ? `Your timer is already running (${formatDurationWords(res.snapshot.remainingSec)} left).`
            : "There isn't a paused timer to resume — say 'start a new session' whenever you're ready!";
        mood = 'thinking';
        sfxType = 'nudge';
      }
      break;
    }

    case 'timer.reset': {
      res = timer.execReset(settings);
      attention?.reset?.();
      if (res.ok) {
        reply = `Timer reset to ${formatDurationWords(res.snapshot.totalSec)} and ready when you are.`;
        mood = 'idle';
      } else {
        reply = "Couldn't reset the timer right now.";
      }
      break;
    }

    case 'timer.query_remaining': {
      const snap = timer.getSnapshot();
      res = { ok: true, changed: false, events: [], snapshot: snap };
      if (snap.phase === 'idle' && snap.status === 'stopped') {
        reply = `No timer is active right now — your next study session is set to ${formatDurationWords(snap.totalSec)}.`;
        mood = 'idle';
      } else if (snap.phase === 'break') {
        if (snap.overdueBreakSec > 0) {
          reply = `Your break finished ${formatDurationWords(snap.overdueBreakSec)} ago — ready to jump back into studying?`;
          mood = 'nudge';
        } else {
          const studyHint = snap.study?.status === 'paused' ? `, with study paused at ${formatDurationWords(snap.study.remainingSec)}` : '';
          reply = `You have ${formatDurationWords(snap.remainingSec)} left on your ${snap.status === 'paused' ? 'paused ' : ''}break${studyHint}.`;
          mood = 'break';
        }
      } else {
        reply = `You have ${formatDurationWords(snap.remainingSec)} remaining in your ${snap.status === 'paused' ? 'paused ' : ''}study session.`;
        mood = 'encouraging';
      }
      break;
    }

    case 'audio.mute': {
      onSettingsUpdate?.(mergeSettings({ ...settings, muted: true }));
      onStopSpeech?.();
      return {
        handled: true,
        ok: true,
        reply: 'Muted! I will stay quiet until you unmute me.',
        mood: 'idle',
        sfxType: null,
        speak: false,
        events: [],
        tag: 'voice-cmd',
      };
    }

    case 'audio.unmute': {
      onSettingsUpdate?.(mergeSettings({ ...settings, muted: false }));
      return {
        handled: true,
        ok: true,
        reply: 'Voice and sound effects are back on!',
        mood: 'happy',
        sfxType: 'chime',
        speak: true,
        events: [],
        tag: 'voice-cmd',
      };
    }

    case 'camera.disable': {
      onSettingsUpdate?.(mergeSettings({ ...settings, cameraEnabled: false }));
      onCameraToggle?.(false);
      return {
        handled: true,
        ok: true,
        reply: 'Camera monitoring paused.',
        mood: 'idle',
        sfxType: 'chime',
        speak: true,
        events: [],
        tag: 'voice-cmd',
      };
    }

    case 'camera.enable': {
      onSettingsUpdate?.(mergeSettings({ ...settings, cameraEnabled: true }));
      onCameraToggle?.(true);
      return {
        handled: true,
        ok: true,
        reply: 'Camera monitoring enabled — I have got my eyes on your focus!',
        mood: 'happy',
        sfxType: 'chime',
        speak: true,
        events: [],
        tag: 'voice-cmd',
      };
    }

    case 'screen_monitor.disable': {
      onSettingsUpdate?.(mergeSettings({ ...settings, screenMonitorEnabled: false }));
      return {
        handled: true,
        ok: true,
        reply: 'Screen monitoring paused.',
        mood: 'idle',
        sfxType: 'chime',
        speak: true,
        events: [],
        tag: 'voice-cmd',
      };
    }

    case 'screen_monitor.enable': {
      onSettingsUpdate?.(mergeSettings({ ...settings, screenMonitorEnabled: true }));
      return {
        handled: true,
        ok: true,
        reply: 'Screen monitoring enabled — keeping an eye on active tabs!',
        mood: 'happy',
        sfxType: 'chime',
        speak: true,
        events: [],
        tag: 'voice-cmd',
      };
    }

    case 'personality.set': {
      const pId = slots.personality;
      if (!pId) {
        return {
          handled: true,
          ok: false,
          reply: 'Which personality do you want — Friendly Coach, Strict Mentor, Sarcastic Pal, Funny Sidekick, or Drill Sergeant?',
          mood: 'thinking',
          sfxType: 'nudge',
          speak: true,
          events: [],
          tag: 'voice-cmd',
        };
      }
      onSettingsUpdate?.(mergeSettings({ ...settings, personality: pId }));
      return {
        handled: true,
        ok: true,
        reply: `Switching to ${pId.replace('_', ' ')} mode!`,
        mood: 'happy',
        sfxType: 'chime',
        speak: true,
        events: [],
        tag: 'voice-cmd',
      };
    }

    case 'buddy.acknowledge': {
      onAcknowledge?.();
      return {
        handled: true,
        ok: true,
        reply: 'Good! Let us lock right back in!',
        mood: 'happy',
        sfxType: 'chime',
        speak: true,
        events: [],
        tag: 'voice-cmd',
      };
    }

    case 'window.open_panel': {
      onOpenPanel?.();
      return {
        handled: true,
        ok: true,
        reply: 'Opening your Control Panel!',
        mood: 'happy',
        sfxType: 'chime',
        speak: true,
        events: [],
        tag: 'voice-cmd',
      };
    }

    default:
      return { handled: false, ok: false };
  }

  return {
    handled: true,
    ok: Boolean(res?.ok),
    reply,
    mood,
    sfxType,
    speak,
    events: res?.events || [],
    snapshot: res?.snapshot || timer.getSnapshot(),
    tag: 'voice-cmd',
  };
}
