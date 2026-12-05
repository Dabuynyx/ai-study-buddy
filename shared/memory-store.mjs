export const MEMORY_CATEGORIES = [
  'user_preference',
  'study_goal',
  'learning_habit',
  'previous_session',
  'communication_preference',
  'correction_feedback',
  'conversation_context',
];

const CATEGORY_PRIORITY = {
  correction_feedback: 1.5,
  communication_preference: 1.35,
  user_preference: 1.3,
  study_goal: 1.25,
  learning_habit: 1.15,
  previous_session: 0.95,
  conversation_context: 0.85,
};

const MAX_MEMORIES = 250;

/**
 * Strips API keys, bearer tokens, and password/secret values before saving or prompting.
 */
export function redactSensitiveText(text) {
  return String(text || '')
    .replace(/\bsk-[A-Za-z0-9_-]{12,}\b/g, '[REDACTED_KEY]')
    .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_KEY]')
    .replace(/\bBearer\s+[A-Za-z0-9._-]{12,}\b/gi, 'Bearer [REDACTED]')
    .replace(/\b(api[_-]?key|secret|token|password)\s*[:=]\s*['"]?[^\s'"]{6,}['"]?/gi, '$1=[REDACTED]')
    .trim();
}

function tokenize(text) {
  return new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2)
  );
}

function jaccard(setA, setB) {
  if (!setA.size || !setB.size) return 0;
  let inter = 0;
  for (const t of setA) {
    if (setB.has(t)) inter += 1;
  }
  const union = setA.size + setB.size - inter;
  return union > 0 ? inter / union : 0;
}

function makeId() {
  return `mem-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Local persistent memory manager supporting duplicate merging,
 * contradiction resolution, prioritized retrieval, and privacy redaction.
 */
export class MemoryStore {
  constructor(initial = []) {
    this.entries = [];
    this.fromJSON(initial);
  }

  normalizeEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const category = MEMORY_CATEGORIES.includes(raw.category) ? raw.category : 'conversation_context';
    const content = redactSensitiveText(raw.content || '');
    if (!content) return null;
    const now = Date.now();
    return {
      id: String(raw.id || makeId()),
      category,
      key: raw.key ? redactSensitiveText(String(raw.key)).slice(0, 80) : '',
      value: raw.value !== undefined && raw.value !== null ? redactSensitiveText(String(raw.value)).slice(0, 120) : '',
      content: content.slice(0, 320),
      confidence: Math.max(0.1, Math.min(1, Number(raw.confidence ?? 0.85))),
      source: String(raw.source || 'conversation'),
      useCount: Math.max(1, Number(raw.useCount || 1)),
      createdAt: Number(raw.createdAt || now),
      updatedAt: Number(raw.updatedAt || now),
      lastUsedAt: Number(raw.lastUsedAt || raw.updatedAt || now),
      previousValue: raw.previousValue ? redactSensitiveText(String(raw.previousValue)) : undefined,
    };
  }

  fromJSON(data) {
    const arr = Array.isArray(data) ? data : Array.isArray(data?.entries) ? data.entries : [];
    this.entries = arr.map((item) => this.normalizeEntry(item)).filter(Boolean).slice(0, MAX_MEMORIES);
    return this.entries.length;
  }

  toJSON() {
    return this.entries.map((e) => ({ ...e }));
  }

  list(category = null) {
    const items = category ? this.entries.filter((e) => e.category === category) : this.entries;
    return items.slice().sort((a, b) => b.updatedAt - a.updatedAt);
  }

  getByKey(category, key) {
    const k = String(key || '').trim();
    if (!k) return null;
    return this.entries.find((e) => e.category === category && e.key === k) || null;
  }

  pruneIfNeeded() {
    if (this.entries.length <= MAX_MEMORIES) return;
    const rankKeep = (e) => {
      const base = (CATEGORY_PRIORITY[e.category] || 1) * 1000;
      return base + Math.min(500, e.useCount * 20) + e.lastUsedAt / 1e9;
    };
    this.entries.sort((a, b) => rankKeep(b) - rankKeep(a));
    this.entries.length = MAX_MEMORIES;
  }

  addOrUpdate({ category, key = '', value = '', content, confidence = 0.85, source = 'conversation', temporary = false } = {}) {
    if (temporary) {
      return { stored: false, status: 'temporary_skipped' };
    }
    const cleanContent = redactSensitiveText(content);
    if (!cleanContent) {
      return { stored: false, status: 'empty_ignored' };
    }
    const validCat = MEMORY_CATEGORIES.includes(category) ? category : 'conversation_context';
    const cleanKey = key ? redactSensitiveText(String(key)).slice(0, 80) : '';
    const cleanVal = value !== undefined && value !== null ? redactSensitiveText(String(value)).slice(0, 120) : '';
    const now = Date.now();

    // 1. Key-based contradiction / update detection
    if (cleanKey) {
      const existingByKey = this.entries.find((e) => e.category === validCat && e.key === cleanKey);
      if (existingByKey) {
        const sameValue =
          (cleanVal && existingByKey.value.toLowerCase() === cleanVal.toLowerCase()) ||
          existingByKey.content.toLowerCase() === cleanContent.toLowerCase();
        if (sameValue) {
          existingByKey.useCount += 1;
          existingByKey.updatedAt = now;
          existingByKey.lastUsedAt = now;
          existingByKey.confidence = Math.max(existingByKey.confidence, confidence);
          return { stored: true, status: 'duplicate_merged', entry: { ...existingByKey } };
        }
        const previousValue = existingByKey.value || existingByKey.content;
        existingByKey.previousValue = previousValue;
        existingByKey.value = cleanVal;
        existingByKey.content = cleanContent.slice(0, 320);
        existingByKey.confidence = Math.max(0.5, Math.min(1, Number(confidence)));
        existingByKey.updatedAt = now;
        existingByKey.lastUsedAt = now;
        existingByKey.source = source;
        return {
          stored: true,
          status: 'contradiction_updated',
          entry: { ...existingByKey },
          replaced: previousValue,
        };
      }
    }

    // 2. Semantic / exact duplicate check within same category
    const incomingTokens = tokenize(cleanContent);
    for (const existing of this.entries) {
      if (existing.category !== validCat) continue;
      if (existing.content.toLowerCase() === cleanContent.toLowerCase() || jaccard(incomingTokens, tokenize(existing.content)) >= 0.82) {
        existing.useCount += 1;
        existing.updatedAt = now;
        existing.lastUsedAt = now;
        existing.confidence = Math.max(existing.confidence, confidence);
        return { stored: true, status: 'duplicate_merged', entry: { ...existing } };
      }
    }

    // 3. Insert new entry
    const entry = this.normalizeEntry({
      id: makeId(),
      category: validCat,
      key: cleanKey,
      value: cleanVal,
      content: cleanContent,
      confidence,
      source,
      useCount: 1,
      createdAt: now,
      updatedAt: now,
      lastUsedAt: now,
    });
    this.entries.push(entry);
    this.pruneIfNeeded();
    return { stored: true, status: 'created', entry: { ...entry } };
  }

  retrieveRelevant(query = '', { limit = 6, categories = null } = {}) {
    const qTokens = tokenize(query);
    const now = Date.now();
    const candidates = categories ? this.entries.filter((e) => categories.includes(e.category)) : this.entries;

    const scored = candidates.map((e) => {
      const eTokens = tokenize(`${e.content} ${e.key} ${e.value}`);
      let overlap = 0;
      for (const t of qTokens) {
        if (eTokens.has(t)) overlap += 1;
      }
      const overlapRatio = qTokens.size > 0 ? overlap / Math.sqrt(qTokens.size * Math.max(1, eTokens.size)) : 0;
      const catWeight = CATEGORY_PRIORITY[e.category] || 1;
      const ageDays = Math.max(0, (now - e.updatedAt) / 86400000);
      const recency = 1 / (1 + ageDays * 0.15);
      const alwaysImportant =
        e.category === 'study_goal' || e.category === 'communication_preference' || e.category === 'correction_feedback'
          ? 0.35
          : 0;
      const score = overlapRatio * 2.2 + alwaysImportant + catWeight * 0.4 + recency * 0.35 + e.confidence * 0.25;
      return { entry: e, score };
    });

    scored.sort((a, b) => b.score - a.score);
    const chosen = scored.slice(0, Math.max(1, limit)).map((s) => {
      s.entry.lastUsedAt = now;
      return { ...s.entry };
    });
    return chosen;
  }

  updateById(id, patch = {}) {
    const idx = this.entries.findIndex((e) => e.id === id);
    if (idx === -1) return { ok: false, reason: 'not_found' };
    const current = this.entries[idx];
    const nextContent = patch.content !== undefined ? redactSensitiveText(patch.content) : current.content;
    if (!nextContent) return { ok: false, reason: 'empty_content' };
    const nextCat = patch.category && MEMORY_CATEGORIES.includes(patch.category) ? patch.category : current.category;
    this.entries[idx] = {
      ...current,
      category: nextCat,
      content: nextContent.slice(0, 320),
      key: patch.key !== undefined ? redactSensitiveText(patch.key).slice(0, 80) : current.key,
      value: patch.value !== undefined ? redactSensitiveText(patch.value).slice(0, 120) : current.value,
      updatedAt: Date.now(),
    };
    return { ok: true, entry: { ...this.entries[idx] } };
  }

  deleteById(id) {
    const before = this.entries.length;
    this.entries = this.entries.filter((e) => e.id !== id);
    return { ok: this.entries.length < before };
  }

  clearAll() {
    const count = this.entries.length;
    this.entries = [];
    return { ok: true, cleared: count };
  }

  formatForPrompt(entries) {
    if (!Array.isArray(entries) || entries.length === 0) return '';
    return entries.map((e) => `- [${e.category}] ${redactSensitiveText(e.content)}`).join('\n');
  }
}
