export const ARABIC_DIALECTS = {
  jordanian: {
    id: 'jordanian',
    label: 'Jordanian (أردني)',
    edgeVoice: 'ar-JO-TaimNeural',
    macFallback: 'Majed',
    voiceSupport: 'neural_verified',
    intro: 'السلام عليكم يا غالي! أنا الدكتور نبيل. يلا نشد حيلنا وننجز!',
    styleNote: 'Use warm Jordanian Arabic phrases (e.g. "يا غالي", "يلا", "شو وضعك", "تمام التمام", "عشان", "هسه").',
  },
  saudi: {
    id: 'saudi',
    label: 'Saudi Arabian (سعودي)',
    edgeVoice: 'ar-SA-HamedNeural',
    macFallback: 'Majed',
    voiceSupport: 'neural_verified',
    intro: 'السلام عليكم يا بطل! معك الدكتور نبيل. خلنا نشد الهمة ونخلص شغلنا!',
    styleNote: 'Use warm Saudi Gulf Arabic phrases (e.g. "يا بطل", "وش أخبارك", "خلنا", "أبشر", "الحين", "ما شاء الله عليك").',
  },
  palestinian: {
    id: 'palestinian',
    label: 'Palestinian (فلسطيني)',
    edgeVoice: 'ar-JO-TaimNeural',
    macFallback: 'Majed',
    voiceSupport: 'neural_shared_levant',
    supportLabel: 'Usable (Shared Levantine ar-JO-TaimNeural + Majed fallback)',
    intro: 'أهلاً وسهلاً يا صاحبي! أنا الدكتور نبيل. يلا نبلش دراسة ونركز سوا!',
    styleNote: 'Use natural Palestinian Levantine phrasing (e.g. "يا صاحبي", "شو الأخبار", "يلا نبلش", "هيك", "عشان"). Uses Levant male neural voice.',
  },
  emirati: {
    id: 'emirati',
    label: 'Emirati (إماراتي)',
    edgeVoice: 'ar-AE-HamdanNeural',
    macFallback: 'Majed',
    voiceSupport: 'neural_verified',
    supportLabel: 'Fully Supported Natural Voice (ar-AE-HamdanNeural)',
    intro: 'حياك الله يا الغالي! أنا الدكتور نبيل. يلا نبدأ وبالتوفيق فدراستك!',
    styleNote: 'Use warm Emirati Khaleeji phrasing (e.g. "حياك الله", "شحالك", "الحين", "فالك الطيب", "وايد زين").',
  },
  egyptian: {
    id: 'egyptian',
    label: 'Egyptian (مصري)',
    edgeVoice: 'ar-EG-ShakirNeural',
    macFallback: 'Majed',
    voiceSupport: 'fallback_majed',
    supportLabel: 'Usable (Offline Majed fallback — Edge ar-EG-ShakirNeural unavailable)',
    intro: 'أهلاً بيك يا باشا! أنا الدكتور نبيل. يلا بينا نذاكر ونكسر الدنيا!',
    styleNote: 'Use warm, humorous Egyptian Arabic phrasing (e.g. "يا باشا", "إزيك", "يلا بينا", "عشان", "دلوقتي", "زي الفل").',
  },
  lebanese: {
    id: 'lebanese',
    label: 'Lebanese (لبناني)',
    edgeVoice: 'ar-LB-RamiNeural',
    macFallback: 'Majed',
    voiceSupport: 'neural_verified',
    intro: 'أهلين حبيب القلب! أنا الدكتور نبيل. يلا نركز سوا ونعمل أحلى إنجاز!',
    styleNote: 'Use friendly Lebanese Arabic phrasing (e.g. "أهلين", "كيفك", "هلأ", "منيح", "يلا نبلش").',
  },
  msa: {
    id: 'msa',
    label: 'Modern Standard Arabic (فصحى)',
    edgeVoice: 'ar-SA-HamedNeural',
    macFallback: 'Majed',
    voiceSupport: 'neural_verified',
    intro: 'السلام عليكم ورحمة الله! أنا الدكتور نبيل، رفيقك في الدراسة. هيا نبدأ بعزم وتركيز!',
    styleNote: 'Use clear, eloquent, natural Modern Standard Arabic (الفصحى السلسة).',
  },
};

export function getArabicDialect(id) {
  return ARABIC_DIALECTS[id] || ARABIC_DIALECTS.jordanian;
}

export function containsArabicScript(text) {
  return /[\u0600-\u06FF]/.test(String(text || ''));
}

const ARABIZI_PATTERN =
  /\b(?:salam|marhaba|mar7aba|ahlan|keefak|kifak|shlonak|shu|shoo|ya3ni|yaani|habibi|7abibi|yalla|khallas|5allas|inshallah|mashallah|tamam|wallah|3shan|ashan|mashi|shu akhbarak|kif el 7al|hru)\b|[a-z]*[235789][a-z]+|[a-z]+[235789][a-z]*/i;

/**
 * Detects 'ar' (Arabic script), 'mixed' (code-switching), 'arabizi', or 'en'.
 */
export function detectLanguage(text) {
  const s = String(text || '').trim();
  if (!s) return 'en';
  const hasAr = containsArabicScript(s);
  const hasLatin = /[A-Za-z]{2,}/.test(s);
  if (hasAr && hasLatin) return 'mixed';
  if (hasAr) return 'ar';
  if (ARABIZI_PATTERN.test(s) && /\b(?:salam|marhaba|keefak|kifak|shlonak|habibi|7abibi|yalla|wallah|tamam|shu|3shan|7al|5allas|ya3ni)\b/i.test(s)) {
    return 'arabizi';
  }
  return 'en';
}

export function normalizeArabiziForChat(text) {
  return String(text || '')
    .replace(/\b(?:salam|asalamu alaykum|salam alaykum)\b/gi, 'السلام عليكم')
    .replace(/\b(?:marhaba|mar7aba|ahlan)\b/gi, 'أهلاً')
    .replace(/\b(?:keefak|kifak|kif el 7al|keef al 7al|shu akhbarak|shlonak)\b/gi, 'كيف حالك')
    .replace(/\byalla\b/gi, 'يلا')
    .replace(/\btamam\b/gi, 'تمام')
    .replace(/\bhabibi|7abibi\b/gi, 'حبيبي')
    .replace(/\binshallah\b/gi, 'إن شاء الله')
    .replace(/\bmashallah\b/gi, 'ما شاء الله');
}

export function resolveResponseLanguage(userText, languageMode = 'auto') {
  if (languageMode === 'ar') return 'ar';
  if (languageMode === 'en') return 'en';
  const detected = detectLanguage(userText);
  return detected === 'ar' || detected === 'arabizi' || detected === 'mixed' ? 'ar' : 'en';
}

export function buildDrNabeelSystemHint({ dialectId = 'jordanian', responseLang = 'en', userLang = 'en' } = {}) {
  const dialect = getArabicDialect(dialectId);
  if (responseLang === 'ar') {
    return [
      `Persona: You are Dr. Nabeel (د. نبيل), a charismatic, wise, lightly humorous bilingual study mentor.`,
      `Language rule: Respond in ${dialect.label}. ${dialect.styleNote}`,
      userLang === 'mixed' ? `Code-switching is natural — keep key technical terms in English when helpful.` : '',
      userLang === 'arabizi' ? `The user wrote in Arabizi; reply in clear natural Arabic script.` : '',
    ]
      .filter(Boolean)
      .join(' ');
  }
  return `Persona: You are Dr. Nabeel (د. نبيل), a charismatic, wise, warm, lightly humorous mentor. Respond in expressive English with your distinctive mentor voice (you may drop an occasional warm Arabic greeting like "Yalla!" when fitting).`;
}
