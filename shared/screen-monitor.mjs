const SHORT_FORM_PATTERNS = [
  ['instagram.com/reel', 'Instagram Reels'],
  ['instagram.com/reels', 'Instagram Reels'],
  ['tiktok.com', 'TikTok'],
  ['youtube.com/shorts', 'YouTube Shorts'],
  ['snapchat.com/spotlight', 'Snapchat Spotlight'],
  ['facebook.com/reel', 'Facebook Reels'],
];

const DISTRACTING_SITES = [
  ['instagram.com', 'Instagram'],
  ['x.com', 'X / Twitter'],
  ['twitter.com', 'Twitter'],
  ['reddit.com', 'Reddit'],
  ['netflix.com', 'Netflix'],
  ['twitch.tv', 'Twitch'],
  ['facebook.com', 'Facebook'],
  ['snapchat.com', 'Snapchat'],
  ['pinterest.com', 'Pinterest'],
  ['9gag.com', '9GAG'],
  ['hulu.com', 'Hulu'],
  ['disneyplus.com', 'Disney+'],
  ['primevideo.com', 'Prime Video'],
];

const BRIEF_SOCIAL_SITES = ['instagram.com/direct', 'web.whatsapp.com', 'discord.com/channels', 'messages.google.com'];

const GAMING_APPS = ['steam', 'roblox', 'minecraft', 'epic games', 'battle.net', 'league of legends'];
const MESSAGING_APPS = ['discord', 'messages', 'whatsapp', 'telegram', 'slack'];
const MEDIA_APPS = ['tv', 'music', 'spotify', 'vlc'];
const PDF_READER_APPS = ['preview', 'goodnotes', 'adobe acrobat', 'skim', 'books', 'pdf expert'];
const CODING_APPS = ['visual studio code', 'code', 'cursor', 'xcode', 'terminal', 'iterm2', 'antigravity', 'pycharm', 'intellij'];
const STUDY_APPS = ['notion', 'obsidian', 'pages', 'keynote', 'anki', 'microsoft word', 'microsoft onenote', 'electron'];

const UNIVERSITY_DOMAINS = ['canvas', 'blackboard', 'moodle', 'coursera.org', 'edx.org', 'khanacademy.org', '.edu', 'classroom.google.com'];
const DOCS_DOMAINS = ['developer.mozilla.org', 'docs.', 'readthedocs', 'devdocs.io', 'w3schools.com', 'nodejs.org', 'react.dev', 'python.org'];
const RESEARCH_DOMAINS = ['scholar.google.com', 'arxiv.org', 'wikipedia.org', 'chatgpt.com', 'claude.ai', 'gemini.google.com', 'perplexity.ai', 'pubmed'];
const CODING_DOMAINS = ['github.com', 'gitlab.com', 'stackoverflow.com', 'leetcode.com', 'hackerrank.com'];

const SENSITIVE_KEYWORDS = ['1password', 'keychain', 'bitwarden', 'lastpass', 'dashlane', 'bank', 'checkout', 'sign in', 'login', 'password'];

const EDU_YOUTUBE_KEYWORDS = [
  'tutorial', 'course', 'learn', 'lecture', 'lesson', 'class', 'guide', 'explained',
  'crash course', 'how to', 'html', 'css', 'javascript', 'python', 'math', 'physics',
  'chemistry', 'biology', 'history', 'calculus', 'derivatives', 'integral', 'algebra',
  'coding', 'programming', 'cybersecurity', 'networking', 'security', 'study', 'exam',
  'review', 'chapter', 'university', 'khan', 'cs50', 'bro code', 'freecodecamp',
  'documentation', 'algorithm', 'web dev', 'mit ', 'stanford',
];

function parseCsvList(raw) {
  return String(raw || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function extractGoalTokens(context = {}) {
  const raw = `${context.temporaryTask || ''} ${context.studyGoal || ''}`.toLowerCase();
  const memKeywords = Array.isArray(context.memories)
    ? context.memories
        .filter((m) => m.category === 'study_goal' || m.category === 'learning_habit')
        .map((m) => String(m.value || '').toLowerCase())
        .join(' ')
    : '';
  return [...new Set(`${raw} ${memKeywords}`.split(/[^a-z0-9]+/).filter((w) => w.length >= 3))];
}

function matchesAnyToken(text, tokens) {
  return tokens.some((tok) => text.includes(tok));
}

function makeResult(fields) {
  return {
    category: 'neutral',
    activityType: 'general',
    label: 'Desktop',
    appName: '',
    windowTitle: '',
    url: '',
    confidence: 0.7,
    goalRelevance: 'low',
    isShortForm: false,
    isBriefSocial: false,
    excluded: false,
    uncertain: false,
    confirmed: true,
    ...fields,
  };
}

/**
 * Classifies active desktop app, browser tab, goals, short-form videos,
 * privacy exclusions, and uncertainty cleanly.
 */
export function classifyScreenActivity(info, settings = {}, context = {}) {
  const appName = String(info?.appName || '').trim();
  const windowTitle = String(info?.windowTitle || '').trim();
  const url = String(info?.url || '').trim();

  const appLower = appName.toLowerCase();
  const titleLower = windowTitle.toLowerCase();
  const urlLower = url.toLowerCase();
  const combined = `${appLower} ${titleLower} ${urlLower}`;

  // 1. Privacy / Pause / Exclusion gate (never record sensitive forms, banks, or excluded tools)
  if (settings.monitoringPaused) {
    return makeResult({
      category: 'neutral',
      activityType: 'excluded',
      label: 'Monitoring Paused',
      excluded: true,
      confidence: 1,
    });
  }

  const excludedApps = parseCsvList(settings.excludedApps);
  const excludedSites = parseCsvList(settings.excludedSites);
  if (
    excludedApps.some((a) => appLower && appLower.includes(a)) ||
    excludedSites.some((s) => (urlLower && urlLower.includes(s)) || (titleLower && titleLower.includes(s))) ||
    SENSITIVE_KEYWORDS.some((kw) => combined.includes(kw))
  ) {
    return makeResult({
      category: 'neutral',
      activityType: 'excluded',
      label: 'Private / Excluded',
      excluded: true,
      confidence: 1,
    });
  }

  // 2. Scheduled break protection
  if (context.timerPhase === 'break') {
    return makeResult({
      category: 'break',
      activityType: 'break',
      label: 'Scheduled Break',
      appName,
      windowTitle,
      url,
      confidence: 1,
      goalRelevance: 'none',
    });
  }

  // Missing desktop details (e.g. macOS Automation permission denied) -> uncertain, never fabricate
  if (!appName && !windowTitle && !url) {
    return makeResult({
      category: 'neutral',
      activityType: 'general',
      label: 'Active window unavailable',
      confidence: 0.2,
      uncertain: true,
      confirmed: false,
    });
  }

  const goalTokens = extractGoalTokens(context);
  const matchesGoal = goalTokens.length > 0 && matchesAnyToken(combined, goalTokens);

  // 3. Learned/custom allowed keywords take priority for productive classification
  for (const kw of parseCsvList(settings.customAllowedKeywords)) {
    if (combined.includes(kw)) {
      return makeResult({
        category: 'productive',
        activityType: urlLower.includes('youtube') ? 'educational_video' : 'studying',
        label: windowTitle || appName || kw,
        appName,
        windowTitle,
        url,
        confidence: 0.94,
        goalRelevance: matchesGoal ? 'high' : 'medium',
      });
    }
  }

  // 4. Custom blocked sites/apps
  for (const blk of parseCsvList(settings.customBlockedSites)) {
    if (combined.includes(blk)) {
      return makeResult({
        category: 'distracting',
        activityType: 'entertainment',
        label: blk,
        appName,
        windowTitle,
        url,
        confidence: 0.93,
      });
    }
  }

  // 5. Short-form video detection (Instagram Reels, TikTok, YouTube Shorts, Spotlight)
  for (const [pattern, shortLabel] of SHORT_FORM_PATTERNS) {
    if (urlLower.includes(pattern) || titleLower.includes(shortLabel.toLowerCase())) {
      if (matchesGoal && EDU_YOUTUBE_KEYWORDS.some((kw) => titleLower.includes(kw))) {
        return makeResult({
          category: 'productive',
          activityType: 'educational_video',
          label: `${shortLabel} (Study Related)`,
          appName,
          windowTitle,
          url,
          confidence: 0.85,
          goalRelevance: 'high',
        });
      }
      return makeResult({
        category: 'distracting',
        activityType: 'short_form_video',
        label: shortLabel,
        appName,
        windowTitle,
        url,
        isShortForm: true,
        confidence: 0.94,
      });
    }
  }

  // 6. PDF reading & lecture slides
  if (PDF_READER_APPS.some((a) => appLower.includes(a)) || /\.pdf\b/.test(urlLower) || /\.pdf\b/.test(titleLower)) {
    return makeResult({
      category: 'productive',
      activityType: 'reading_pdf',
      label: windowTitle || appName || 'PDF Reader',
      appName,
      windowTitle,
      url,
      confidence: 0.92,
      goalRelevance: matchesGoal ? 'high' : 'medium',
    });
  }

  // 7. Programming / Documentation / University / Research
  if (CODING_APPS.some((a) => appLower === a || appLower.includes(a)) || CODING_DOMAINS.some((d) => urlLower.includes(d))) {
    return makeResult({
      category: 'productive',
      activityType: 'programming',
      label: windowTitle || appName || 'Coding',
      appName,
      windowTitle,
      url,
      confidence: 0.94,
      goalRelevance: matchesGoal ? 'high' : 'medium',
    });
  }

  if (UNIVERSITY_DOMAINS.some((d) => urlLower.includes(d))) {
    return makeResult({
      category: 'productive',
      activityType: 'university_platform',
      label: windowTitle || 'University Platform',
      appName,
      windowTitle,
      url,
      confidence: 0.93,
      goalRelevance: 'high',
    });
  }

  if (DOCS_DOMAINS.some((d) => urlLower.includes(d))) {
    return makeResult({
      category: 'productive',
      activityType: 'documentation',
      label: windowTitle || 'Documentation',
      appName,
      windowTitle,
      url,
      confidence: 0.92,
      goalRelevance: matchesGoal ? 'high' : 'medium',
    });
  }

  if (RESEARCH_DOMAINS.some((d) => urlLower.includes(d))) {
    return makeResult({
      category: 'productive',
      activityType: 'researching',
      label: windowTitle || 'Research',
      appName,
      windowTitle,
      url,
      confidence: 0.88,
      goalRelevance: matchesGoal ? 'high' : 'medium',
    });
  }

  // 8. Smart YouTube classification (distinguishes educational / goal-relevant vs entertainment)
  if (urlLower.includes('youtube.com') || urlLower.includes('youtu.be')) {
    const isEdu = matchesGoal || EDU_YOUTUBE_KEYWORDS.some((kw) => titleLower.includes(kw));
    if (isEdu) {
      return makeResult({
        category: 'productive',
        activityType: 'educational_video',
        label: 'Study Video (YouTube)',
        appName,
        windowTitle,
        url,
        confidence: matchesGoal ? 0.95 : 0.88,
        goalRelevance: matchesGoal ? 'high' : 'medium',
      });
    }
    return makeResult({
      category: 'distracting',
      activityType: 'entertainment',
      label: 'YouTube',
      appName,
      windowTitle,
      url,
      confidence: titleLower ? 0.82 : 0.55,
      uncertain: !titleLower,
    });
  }

  // 9. Brief messaging check vs sustained social/distraction
  const briefElapsed = Number(context.briefSocialElapsedSec || 0);
  const isMessaging =
    BRIEF_SOCIAL_SITES.some((s) => urlLower.includes(s)) ||
    MESSAGING_APPS.some((a) => appLower === a || appLower.includes(a));
  if (isMessaging) {
    if (briefElapsed < 90) {
      return makeResult({
        category: 'neutral',
        activityType: 'social_media',
        label: `${appName || 'Messaging'} (Brief check)`,
        appName,
        windowTitle,
        url,
        isBriefSocial: true,
        confidence: 0.65,
      });
    }
    return makeResult({
      category: 'distracting',
      activityType: 'social_media',
      label: appName || 'Messaging',
      appName,
      windowTitle,
      url,
      confidence: 0.85,
    });
  }

  // 10. Known distracting websites
  for (const [domain, label] of DISTRACTING_SITES) {
    if (urlLower.includes(domain)) {
      if (matchesGoal && /lecture|course|tutorial|study/.test(titleLower)) {
        return makeResult({
          category: 'productive',
          activityType: 'researching',
          label: `${label} (Study Related)`,
          appName,
          windowTitle,
          url,
          confidence: 0.8,
          goalRelevance: 'high',
        });
      }
      const isStream = ['netflix.com', 'twitch.tv', 'hulu.com', 'disneyplus.com', 'primevideo.com'].includes(domain);
      return makeResult({
        category: 'distracting',
        activityType: isStream ? 'entertainment' : 'social_media',
        label,
        appName,
        windowTitle,
        url,
        confidence: 0.9,
      });
    }
  }

  // 11. Gaming & Media apps
  if (GAMING_APPS.some((a) => appLower.includes(a))) {
    return makeResult({
      category: 'distracting',
      activityType: 'gaming',
      label: appName,
      appName,
      windowTitle,
      url,
      confidence: 0.95,
    });
  }
  if (MEDIA_APPS.some((a) => appLower === a || appLower.includes(a))) {
    return makeResult({
      category: 'distracting',
      activityType: 'entertainment',
      label: appName,
      appName,
      windowTitle,
      url,
      confidence: 0.85,
    });
  }

  // 12. Known productive study apps or direct goal match in any window
  if (STUDY_APPS.some((a) => appLower === a || appLower.includes(a)) || matchesGoal) {
    return makeResult({
      category: 'productive',
      activityType: 'studying',
      label: windowTitle || appName,
      appName,
      windowTitle,
      url,
      confidence: matchesGoal ? 0.9 : 0.86,
      goalRelevance: matchesGoal ? 'high' : 'medium',
    });
  }

  // 13. Browser with empty URL & ambiguous title -> uncertain estimate
  const isBrowser = ['brave browser', 'google chrome', 'safari', 'arc', 'microsoft edge'].includes(appLower);
  if (isBrowser && !url) {
    return makeResult({
      category: 'neutral',
      activityType: 'general',
      label: windowTitle || appName,
      appName,
      windowTitle,
      url,
      confidence: 0.4,
      uncertain: true,
      confirmed: false,
    });
  }

  return makeResult({
    category: 'neutral',
    activityType: 'general',
    label: windowTitle || appName || 'Desktop',
    appName,
    windowTitle,
    url,
    confidence: 0.6,
    confirmed: Boolean(appName),
  });
}
