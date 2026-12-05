import { extractDurationMinutes } from './command-interpreter.mjs';

/**
 * Distinguishes short-lived situational remarks from long-term preferences.
 */
export function isTemporaryInstruction(text) {
  const clean = String(text || '').toLowerCase();
  return /\b(?:just for now|only for now|for now|this time|just this time|only today|today only|just once|right now|for a second|temporarily)\b/.test(
    clean
  );
}

/**
 * Detects user feedback, complaints, corrections, study goals, and persistent
 * preferences from natural conversational input.
 */
export function analyzeFeedbackAndPreferences(rawText, context = {}) {
  const raw = String(rawText || '').trim();
  const clean = raw.toLowerCase().replace(/\s+/g, ' ');
  const temporary = isTemporaryInstruction(clean);

  const result = {
    kind: 'none', // 'correction' | 'feedback' | 'preference' | 'none'
    temporary,
    memories: [],
    settingUpdates: {},
    correctionTarget: null,
    acknowledgement: '',
    hasActionToo: false,
  };

  if (!clean) return result;

  // 1. User rule teaching / alias correction: "When I say restart, I mean restart the current session"
  const ruleMatch = clean.match(
    /\bwhen i say\s+["']?([a-z\s]{2,24}?)["']?\s*,?\s*i mean\s+(.+)$/i
  );
  if (ruleMatch) {
    const phrase = ruleMatch[1].trim();
    const meaning = ruleMatch[2].trim().replace(/[.!?]+$/, '');
    let mappedIntent = 'timer.restart';
    if (/\b(?:new session|fresh session|start a new)\b/.test(meaning)) mappedIntent = 'timer.start_new';
    else if (/\brestart\b/.test(meaning)) mappedIntent = 'timer.restart';
    else if (/\bpause\b/.test(meaning)) mappedIntent = 'timer.pause';
    else if (/\bbreak\b/.test(meaning)) mappedIntent = 'timer.start_break';
    else if (/\breset\b/.test(meaning)) mappedIntent = 'timer.reset';

    result.kind = 'correction';
    result.memories.push({
      category: 'correction_feedback',
      key: `alias_${phrase.replace(/\s+/g, '_')}`,
      value: mappedIntent,
      content: `When user says "${phrase}", interpret as "${meaning}" (${mappedIntent}).`,
      confidence: 0.96,
      source: 'user_correction',
      temporary,
    });
    result.acknowledgement = `Got it — I'll remember that when you say "${phrase}", you mean ${meaning}.`;
    return result;
  }

  // 2. Explicit negative correction: "No, that's not what I meant", "That's wrong", "Actually I meant..."
  const isNegativeCorrection =
    /^(?:no\b|nope\b|not what i meant|that'?s not what i meant|wrong\b|actually\b)/.test(clean) &&
    /\b(?:not what i meant|wrong|meant|misunderstood|didn'?t mean)\b/.test(clean);
  if (isNegativeCorrection) {
    result.kind = 'correction';
    result.correctionTarget = context.lastAction || null;
    result.memories.push({
      category: 'correction_feedback',
      key: context.lastAction?.intent ? `misunderstood_${context.lastAction.intent}` : 'recent_misunderstanding',
      value: clean.slice(0, 80),
      content: `Correction: "${raw.slice(0, 140)}"${context.lastAction?.intent ? ` (after ${context.lastAction.intent})` : ''}.`,
      confidence: 0.9,
      source: 'user_correction',
      temporary,
    });
    // Check if the same sentence also states a corrective action (e.g. "No, that's not what I meant, pause the timer")
    if (/\b(?:restart|pause|resume|break|minutes?|min)\b/.test(clean) && !/\bmeant to\b/.test(clean)) {
      result.hasActionToo = true;
    }
    const targetDesc = context.lastAction?.intent
      ? ` on "${context.lastAction.intent.replace('.', ' ')}"`
      : '';
    result.acknowledgement = `My bad — I misunderstood${targetDesc}. Tell me what you meant and I'll remember it!`;
    return result;
  }

  // 3. Interruption / concentration feedback: "You keep interrupting me", "Don't interrupt me while I'm concentrating"
  if (
    /\b(?:keep interrupting|stop interrupting|don'?t interrupt|do not interrupt|less interruptions?|too many check-?ins|leave me alone|quiet while i'?m studying|while i'?m concentrating)\b/.test(
      clean
    ) ||
    (/\b(?:don'?t|do not|stop|less|quiet)\b/.test(clean) &&
      /\b(?:interrupt(?:ing|s|ions?)?|bother(?:ing)?|disturb(?:ing)?|check-?ins?)\b/.test(clean))
  ) {
    result.kind = 'feedback';
    result.settingUpdates = {
      encouragement: 1,
      checkInIntervalMin: 0,
      gracePeriodSec: 20,
    };
    result.memories.push({
      category: 'communication_preference',
      key: 'interruption_level',
      value: 'low',
      content: 'User prefers minimal interruptions while concentrating (check-ins off, low chatter).',
      confidence: 0.95,
      source: 'user_feedback',
      temporary,
    });
    result.acknowledgement = temporary
      ? "Got it — I'll stay extra quiet while you concentrate right now."
      : "Understood — I've turned down check-ins and will stay quiet while you concentrate. Saved to memory!";
    return result;
  }

  // 4. Explicit preference statements ("I prefer ...", "I like ...", "Always ...")
  const prefCue = /\b(?:i prefer|i like|i usually do|my preference|always use|switch to)\b/.test(clean);
  const mins = extractDurationMinutes(clean);

  if (prefCue && mins && /\b(?:study|focus|session|sessions|pomodoro|block|blocks)\b/.test(clean)) {
    result.kind = 'preference';
    result.settingUpdates = { mode: 'custom', studyMinutes: mins };
    result.memories.push({
      category: 'user_preference',
      key: 'preferred_session_minutes',
      value: String(mins),
      content: `User prefers ${mins}-minute study sessions.`,
      confidence: 0.95,
      source: 'user_preference',
      temporary,
    });
    result.acknowledgement = temporary
      ? `Okay, setting study sessions to ${mins} minutes for now.`
      : `Got it — saved your preference for ${mins}-minute study sessions!`;
    return result;
  }

  if (prefCue && mins && /\b(?:break|breaks|rest)\b/.test(clean)) {
    result.kind = 'preference';
    result.settingUpdates = { mode: 'custom', breakMinutes: Math.min(60, mins) };
    result.memories.push({
      category: 'user_preference',
      key: 'preferred_break_minutes',
      value: String(Math.min(60, mins)),
      content: `User prefers ${Math.min(60, mins)}-minute breaks.`,
      confidence: 0.94,
      source: 'user_preference',
      temporary,
    });
    result.acknowledgement = `Noted — I'll remember ${Math.min(60, mins)}-minute breaks as your preference!`;
    return result;
  }

  if (/\b(?:female|woman|girl|feminine)\s+voice\b|\bvoice.*\bfemale\b/.test(clean)) {
    result.kind = 'preference';
    result.settingUpdates = { voiceGender: 'female', voiceName: '' };
    result.memories.push({
      category: 'communication_preference',
      key: 'voice_gender',
      value: 'female',
      content: 'User prefers a female voice.',
      confidence: 0.95,
      source: 'user_preference',
      temporary,
    });
    result.acknowledgement = "Done! Switching to a female voice and saving that preference.";
    return result;
  }

  if (/\b(?:male|man|guy|masculine)\s+voice\b|\bvoice.*\bmale\b/.test(clean)) {
    result.kind = 'preference';
    result.settingUpdates = { voiceGender: 'male', voiceName: '' };
    result.memories.push({
      category: 'communication_preference',
      key: 'voice_gender',
      value: 'male',
      content: 'User prefers a male voice.',
      confidence: 0.95,
      source: 'user_preference',
      temporary,
    });
    result.acknowledgement = "Done! Switching to a male voice and saving that preference.";
    return result;
  }

  if (/\b(?:shorter replies|be more concise|keep replies short|too wordy|brief replies)\b/.test(clean)) {
    result.kind = 'preference';
    result.memories.push({
      category: 'communication_preference',
      key: 'reply_style',
      value: 'concise',
      content: 'User prefers brief, concise replies.',
      confidence: 0.92,
      source: 'user_feedback',
      temporary,
    });
    result.acknowledgement = "Got it — I'll keep my replies short and punchy!";
    return result;
  }

  // 5. Current study subject & objectives: "I'm currently studying calculus", "My goal is ..."
  const subjMatch = raw.match(
    /\b(?:i'?m |i am )?(?:currently )?(?:studying|working on|learning|preparing for|revising)\s+([a-z0-9][a-z0-9\s+#.-]{1,45})/i
  );
  if (subjMatch && !/\b(?:for \d+|now|today|to understand|how|why)\b/i.test(subjMatch[1])) {
    const subject = subjMatch[1].trim().replace(/[.!?]+$/, '');
    if (subject.length >= 2 && subject.length <= 45) {
      result.kind = 'preference';
      result.memories.push({
        category: 'study_goal',
        key: 'current_subject',
        value: subject,
        content: `User is currently studying ${subject}.`,
        confidence: 0.92,
        source: 'conversation',
        temporary,
      });
      result.acknowledgement = `Nice — I'll remember you're studying ${subject}! Ready whenever you want to lock in.`;
      return result;
    }
  }

  const goalMatch = raw.match(/\bmy (?:study )?(?:goal|objective|target) (?:today )?is (?:to )?(.+)$/i);
  if (goalMatch) {
    const goal = goalMatch[1].trim().replace(/[.!?]+$/, '');
    if (goal.length >= 3) {
      result.kind = 'study_goal';
      result.memories.push({
        category: 'study_goal',
        key: 'current_objective',
        value: goal.slice(0, 100),
        content: `Current study objective: ${goal.slice(0, 140)}.`,
        confidence: 0.93,
        source: 'conversation',
        temporary,
      });
      result.acknowledgement = `Locked in your goal: ${goal.slice(0, 80)}. Let's crush it!`;
      return result;
    }
  }

  // 6. Phase 5 Educational / Coursework screen feedback
  const courseMatch = clean.match(/\b(?:part of|for) my ([a-z0-9\s]{2,35}) (?:course|class|coursework|assignment|project|study|studies)\b/i);
  if (courseMatch || /\b(?:this (?:website|video|tab|site|app) is for studying|part of my coursework|educational)\b/.test(clean)) {
    const topic = courseMatch ? courseMatch[1].trim() : '';
    const siteHint = context.activeHost || context.activeTabTitle || topic;
    result.kind = 'feedback';
    if (siteHint) {
      const existing = String(context.customAllowedKeywords || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const token = siteHint.toLowerCase().slice(0, 40);
      if (!existing.includes(token)) {
        result.settingUpdates.customAllowedKeywords = [...existing, token].join(', ');
      }
    }
    result.memories.push({
      category: 'learning_habit',
      key: topic ? `course_allow_${topic.replace(/\s+/g, '_')}` : 'course_allow_site',
      value: topic || siteHint || 'coursework',
      content: `Marked "${siteHint || topic || 'current content'}" as part of user's ${topic || 'study'} coursework.`,
      confidence: 0.94,
      source: 'user_feedback',
      temporary,
    });
    result.acknowledgement = `Got it — I've marked ${siteHint || 'that'} as coursework so I won't flag it again!`;
    return result;
  }

  // 7. Phase 5 Custom distraction delay threshold ("Don't remind me about distractions unless away for 15 minutes")
  const delayMatch = extractDurationMinutes(clean);
  if (
    delayMatch &&
    /\b(?:distraction|distractions|away from studying|remind me about)\b/.test(clean) &&
    /\b(?:unless|after|delay|wait)\b/.test(clean)
  ) {
    result.kind = 'preference';
    result.settingUpdates = { interventionDelaySec: delayMatch * 60 };
    result.memories.push({
      category: 'communication_preference',
      key: 'distraction_delay_minutes',
      value: String(delayMatch),
      content: `Only remind user about distractions after ${delayMatch} minutes away from studying.`,
      confidence: 0.95,
      source: 'user_feedback',
      temporary,
    });
    result.acknowledgement = `Understood — I'll wait ${delayMatch} minutes before reminding you about distractions.`;
    return result;
  }

  return result;
}
