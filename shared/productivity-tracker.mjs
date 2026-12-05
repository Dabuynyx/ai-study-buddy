/**
 * Tracks confirmed vs. estimated productive time, breaks, distraction time,
 * per-app usage, goal relevance, and session summaries.
 */
export class ProductivityTracker {
  constructor(saved = null) {
    this.resetCurrent();
    this.sessionsHistory = [];
    if (saved) {
      this.fromJSON(saved);
    }
  }

  resetCurrent(goal = '') {
    this.current = {
      goal: String(goal || '').trim(),
      startedAt: Date.now(),
      productiveSec: 0,
      breakSec: 0,
      distractionSec: 0,
      neutralSec: 0,
      goalRelevantSec: 0,
      confirmedSec: 0,
      estimatedSec: 0,
      appUsageSec: {}, // appName -> { productiveSec, distractionSec, neutralSec }
      activityUsageSec: {}, // activityType -> seconds
    };
  }

  recordSample(classification, deltaSec = 1, { studyGoal = '' } = {}) {
    const dt = Math.max(0, Number(deltaSec) || 0);
    if (!dt || !classification || classification.excluded) return;

    if (studyGoal && !this.current.goal) {
      this.current.goal = String(studyGoal).trim();
    }

    const cat = classification.category || 'neutral';
    if (cat === 'productive') this.current.productiveSec += dt;
    else if (cat === 'break') this.current.breakSec += dt;
    else if (cat === 'distracting') this.current.distractionSec += dt;
    else this.current.neutralSec += dt;

    if (classification.goalRelevance === 'high') {
      this.current.goalRelevantSec += dt;
    }

    if (classification.confirmed !== false && !classification.uncertain) {
      this.current.confirmedSec += dt;
    } else {
      this.current.estimatedSec += dt;
    }

    const appKey = String(classification.appName || classification.label || '').trim();
    if (appKey && !classification.uncertain) {
      if (!this.current.appUsageSec[appKey]) {
        this.current.appUsageSec[appKey] = { productiveSec: 0, distractionSec: 0, neutralSec: 0 };
      }
      if (cat === 'productive') this.current.appUsageSec[appKey].productiveSec += dt;
      else if (cat === 'distracting') this.current.appUsageSec[appKey].distractionSec += dt;
      else this.current.appUsageSec[appKey].neutralSec += dt;
    }

    const actKey = classification.activityType || 'general';
    this.current.activityUsageSec[actKey] = (this.current.activityUsageSec[actKey] || 0) + dt;
  }

  getSessionSummary() {
    const c = this.current;
    const totalSec = c.productiveSec + c.breakSec + c.distractionSec + c.neutralSec;
    const trackedTotal = c.confirmedSec + c.estimatedSec;
    const confirmedPct = trackedTotal > 0 ? Math.round((c.confirmedSec / trackedTotal) * 100) : 100;

    let topProductiveApp = '';
    let maxProd = 0;
    for (const [app, counts] of Object.entries(c.appUsageSec)) {
      if (counts.productiveSec > maxProd) {
        maxProd = counts.productiveSec;
        topProductiveApp = app;
      }
    }

    let mainActivity = '';
    let maxAct = 0;
    for (const [act, sec] of Object.entries(c.activityUsageSec)) {
      if (act !== 'general' && act !== 'excluded' && sec > maxAct) {
        maxAct = sec;
        mainActivity = act;
      }
    }

    return {
      goal: c.goal,
      totalSec,
      productiveSec: c.productiveSec,
      breakSec: c.breakSec,
      distractionSec: c.distractionSec,
      neutralSec: c.neutralSec,
      goalRelevantSec: c.goalRelevantSec,
      confirmedPct,
      topProductiveApp,
      mainActivity,
      sessionsHistoryCount: this.sessionsHistory.length,
    };
  }

  finalizeSession() {
    const summary = this.getSessionSummary();
    if (summary.totalSec > 0) {
      this.sessionsHistory.unshift({
        ...summary,
        endedAt: Date.now(),
      });
      if (this.sessionsHistory.length > 30) {
        this.sessionsHistory.length = 30;
      }
    }
    this.resetCurrent(this.current.goal);
    return summary;
  }

  clearHistory() {
    this.resetCurrent(this.current.goal);
    this.sessionsHistory = [];
  }

  toJSON() {
    return {
      current: this.current,
      sessionsHistory: this.sessionsHistory,
    };
  }

  fromJSON(data) {
    if (!data || typeof data !== 'object') return;
    if (data.current && typeof data.current === 'object') {
      this.current = {
        ...this.current,
        ...data.current,
        appUsageSec: data.current.appUsageSec || {},
        activityUsageSec: data.current.activityUsageSec || {},
      };
    }
    if (Array.isArray(data.sessionsHistory)) {
      this.sessionsHistory = data.sessionsHistory.slice(0, 30);
    }
  }
}
