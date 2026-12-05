export function getModeDurations(settings = {}) {
  if (settings.mode === 'pomodoro') {
    return { studySec: 25 * 60, breakSec: 5 * 60 };
  }
  if (settings.mode === 'deep') {
    return { studySec: 50 * 60, breakSec: 10 * 60 };
  }
  const studyMin = Math.max(1, Math.min(180, Number(settings.studyMinutes || 25)));
  const breakMin = Math.max(1, Math.min(60, Number(settings.breakMinutes || 5)));
  return { studySec: studyMin * 60, breakSec: breakMin * 60 };
}

function clampMinutes(min, max = 180) {
  return Math.max(1, Math.min(max, Math.round(Number(min))));
}

/**
 * Reliable study/break timer engine maintaining independent study & break
 * timers with deterministic wall-clock delta stepping and structured actions.
 */
export class TimerEngine {
  constructor(settings = {}) {
    const { studySec, breakSec } = getModeDurations(settings);
    this.phase = 'idle'; // 'idle' | 'study' | 'break'
    this.studyTimer = {
      status: 'stopped', // 'stopped' | 'running' | 'paused'
      totalSec: studySec,
      remainingSec: studySec,
      elapsedSec: 0,
    };
    this.breakTimer = {
      status: 'stopped', // 'stopped' | 'running' | 'paused'
      totalSec: breakSec,
      remainingSec: breakSec,
      overdueSec: 0,
    };

    this.continuousStudySec = 0;
    this.nextCheckInAtSec = 0;
    this.nextLongBreakPromptAtSec = 45 * 60;
    this.fiveMinSent = false;
    this.nextOverduePromptAtSec = 60;
    this.wasReturningFromBreak = false;

    this.syncActiveFields();
  }

  syncActiveFields() {
    if (this.phase === 'break') {
      this.status = this.breakTimer.status;
      this.totalSec = this.breakTimer.totalSec;
      this.remainingSec = this.breakTimer.remainingSec;
      this.elapsedInSessionSec = this.studyTimer.elapsedSec;
      this.overdueBreakSec = this.breakTimer.overdueSec;
    } else {
      this.status = this.studyTimer.status;
      this.totalSec = this.studyTimer.totalSec;
      this.remainingSec = this.studyTimer.remainingSec;
      this.elapsedInSessionSec = this.studyTimer.elapsedSec;
      this.overdueBreakSec = 0;
    }
  }

  getSnapshot() {
    this.syncActiveFields();
    return {
      phase: this.phase,
      status: this.status,
      totalSec: this.totalSec,
      remainingSec: this.remainingSec,
      elapsedInSessionSec: this.elapsedInSessionSec,
      continuousStudySec: this.continuousStudySec,
      overdueBreakSec: this.overdueBreakSec,
      study: { ...this.studyTimer },
      break: { ...this.breakTimer },
    };
  }

  result(ok, changed, reason, events = []) {
    return {
      ok,
      changed,
      reason,
      events,
      snapshot: this.getSnapshot(),
    };
  }

  applySettings(settings = {}) {
    const { studySec, breakSec } = getModeDurations(settings);
    if (this.studyTimer.status === 'stopped') {
      this.studyTimer.totalSec = studySec;
      this.studyTimer.remainingSec = studySec;
    }
    if (this.breakTimer.status === 'stopped') {
      this.breakTimer.totalSec = breakSec;
      this.breakTimer.remainingSec = breakSec;
    }
    this.syncActiveFields();
  }

  start(settings = {}) {
    return this.execStartNewSession(settings).events;
  }

  startBreak(settings = {}) {
    return this.execStartBreak(settings).events;
  }

  pause() {
    return this.execPause().events;
  }

  resume() {
    return this.execResume().events;
  }

  reset(settings = {}) {
    return this.execReset(settings).events;
  }

  skipPhase(settings = {}) {
    if (this.phase === 'study') {
      return this.execStartBreak(settings).events;
    }
    return this.execStartNewSession(settings).events;
  }

  execStartNewSession(settings = {}, { minutes = null } = {}) {
    const { studySec, breakSec } = getModeDurations(settings);
    const targetSec = minutes !== null && Number(minutes) > 0 ? clampMinutes(minutes, 180) * 60 : studySec;
    const returningFromBreak = this.wasReturningFromBreak;

    this.phase = 'study';
    this.studyTimer = {
      status: 'running',
      totalSec: targetSec,
      remainingSec: targetSec,
      elapsedSec: 0,
    };
    this.breakTimer = {
      status: 'stopped',
      totalSec: breakSec,
      remainingSec: breakSec,
      overdueSec: 0,
    };
    this.continuousStudySec = returningFromBreak ? this.continuousStudySec : 0;
    this.fiveMinSent = false;
    this.nextLongBreakPromptAtSec = Math.max(45 * 60, this.continuousStudySec + 25 * 60);
    this.nextOverduePromptAtSec = 60;
    const intervalMin = Number(settings.checkInIntervalMin ?? 15);
    this.nextCheckInAtSec = intervalMin > 0 ? intervalMin * 60 : Infinity;

    const events = [];
    if (returningFromBreak) {
      this.wasReturningFromBreak = false;
      events.push({ type: 'welcome_back' });
    } else {
      events.push({ type: 'session_start' });
    }
    this.syncActiveFields();
    return this.result(true, true, 'session_started', events);
  }

  execRestart(settings = {}, { target = 'active' } = {}) {
    const useBreak = target === 'break' || (target === 'active' && this.phase === 'break');
    if (useBreak) {
      const { breakSec } = getModeDurations(settings);
      const origTotal = this.breakTimer.totalSec > 0 ? this.breakTimer.totalSec : breakSec;
      this.phase = 'break';
      this.breakTimer = {
        status: 'running',
        totalSec: origTotal,
        remainingSec: origTotal,
        overdueSec: 0,
      };
      this.nextOverduePromptAtSec = 60;
      this.syncActiveFields();
      return this.result(true, true, 'break_restarted', [{ type: 'break_start' }]);
    }

    const { studySec } = getModeDurations(settings);
    const origTotal =
      this.studyTimer.totalSec > 0 && this.phase !== 'idle' ? this.studyTimer.totalSec : studySec;
    this.phase = 'study';
    this.studyTimer = {
      status: 'running',
      totalSec: origTotal,
      remainingSec: origTotal,
      elapsedSec: 0,
    };
    this.fiveMinSent = false;
    const intervalMin = Number(settings.checkInIntervalMin ?? 15);
    this.nextCheckInAtSec = intervalMin > 0 ? intervalMin * 60 : Infinity;
    this.syncActiveFields();
    return this.result(true, true, 'session_restarted', [{ type: 'session_start' }]);
  }

  execStartBreak(settings = {}, { minutes = null } = {}) {
    const { breakSec } = getModeDurations(settings);
    const targetSec = minutes !== null && Number(minutes) > 0 ? clampMinutes(minutes, 60) * 60 : breakSec;

    // Pause study timer independently without discarding its remaining progress
    if (this.studyTimer.status === 'running') {
      this.studyTimer.status = 'paused';
    }
    this.phase = 'break';
    this.breakTimer = {
      status: 'running',
      totalSec: targetSec,
      remainingSec: targetSec,
      overdueSec: 0,
    };
    this.nextOverduePromptAtSec = 60;
    this.wasReturningFromBreak = true;
    this.syncActiveFields();
    return this.result(true, true, 'break_started', [{ type: 'break_start' }]);
  }

  execPause() {
    if (this.phase === 'study' && this.studyTimer.status === 'running') {
      this.studyTimer.status = 'paused';
      this.syncActiveFields();
      return this.result(true, true, 'paused', [{ type: 'paused' }]);
    }
    if (this.phase === 'break' && this.breakTimer.status === 'running') {
      this.breakTimer.status = 'paused';
      this.syncActiveFields();
      return this.result(true, true, 'paused', [{ type: 'paused' }]);
    }
    this.syncActiveFields();
    const reason = this.status === 'paused' ? 'already_paused' : 'not_running';
    return this.result(false, false, reason, []);
  }

  execResume() {
    if (this.phase === 'break' && this.breakTimer.status === 'paused') {
      this.breakTimer.status = 'running';
      this.syncActiveFields();
      return this.result(true, true, 'resumed', [{ type: 'resumed' }]);
    }
    if (this.phase === 'study' && this.studyTimer.status === 'paused') {
      this.studyTimer.status = 'running';
      this.syncActiveFields();
      return this.result(true, true, 'resumed', [{ type: 'resumed' }]);
    }
    if (this.phase === 'idle' && this.studyTimer.status === 'paused') {
      this.phase = 'study';
      this.studyTimer.status = 'running';
      this.syncActiveFields();
      return this.result(true, true, 'resumed', [{ type: 'resumed' }]);
    }
    this.syncActiveFields();
    const reason = this.status === 'running' ? 'already_running' : 'not_paused';
    return this.result(false, false, reason, []);
  }

  execReset(settings = {}) {
    const { studySec, breakSec } = getModeDurations(settings);
    this.phase = 'idle';
    this.studyTimer = {
      status: 'stopped',
      totalSec: studySec,
      remainingSec: studySec,
      elapsedSec: 0,
    };
    this.breakTimer = {
      status: 'stopped',
      totalSec: breakSec,
      remainingSec: breakSec,
      overdueSec: 0,
    };
    this.continuousStudySec = 0;
    this.fiveMinSent = false;
    this.nextOverduePromptAtSec = 60;
    this.wasReturningFromBreak = false;
    this.syncActiveFields();
    return this.result(true, true, 'reset', [{ type: 'reset' }]);
  }

  execExtend(minutes, settings = {}) {
    const mins = Number(minutes);
    if (!Number.isFinite(mins) || mins <= 0) {
      return this.result(false, false, 'invalid_minutes', []);
    }
    const addSec = clampMinutes(mins, 180) * 60;
    if (this.phase === 'break' && this.breakTimer.status !== 'stopped') {
      this.breakTimer.totalSec += addSec;
      this.breakTimer.remainingSec += addSec;
      this.breakTimer.overdueSec = 0;
      this.syncActiveFields();
      return this.result(true, true, 'break_extended', []);
    }
    if (this.phase === 'study' && this.studyTimer.status !== 'stopped') {
      this.studyTimer.totalSec += addSec;
      this.studyTimer.remainingSec += addSec;
      if (this.studyTimer.remainingSec > 300) {
        this.fiveMinSent = false;
      }
      this.syncActiveFields();
      return this.result(true, true, 'study_extended', []);
    }
    // Idle: start a fresh study session of the requested length
    return this.execStartNewSession(settings, { minutes: clampMinutes(mins, 180) });
  }

  execSetCustomDuration(minutes, settings = {}, { target = 'study', startNow = true } = {}) {
    const mins = Number(minutes);
    if (!Number.isFinite(mins) || mins <= 0) {
      return this.result(false, false, 'invalid_minutes', []);
    }
    if (target === 'break') {
      return this.execStartBreak(settings, { minutes: clampMinutes(mins, 60) });
    }
    if (startNow) {
      return this.execStartNewSession(settings, { minutes: clampMinutes(mins, 180) });
    }
    const sec = clampMinutes(mins, 180) * 60;
    this.studyTimer.totalSec = sec;
    this.studyTimer.remainingSec = sec;
    this.syncActiveFields();
    return this.result(true, true, 'duration_updated', []);
  }

  execCompleteSession(settings = {}, dailyStats = null, { startBreak = false } = {}) {
    if (this.studyTimer.status === 'stopped') {
      return this.result(false, false, 'no_active_session', []);
    }
    if (dailyStats) {
      dailyStats.sessionsCompleted = Number(dailyStats.sessionsCompleted || 0) + 1;
    }
    const { studySec } = getModeDurations(settings);
    this.studyTimer = {
      status: 'stopped',
      totalSec: studySec,
      remainingSec: studySec,
      elapsedSec: 0,
    };
    this.fiveMinSent = false;

    const events = [{ type: 'session_complete' }];
    if (startBreak) {
      const br = this.execStartBreak(settings);
      events.push(...br.events);
    } else {
      this.phase = 'idle';
      this.continuousStudySec = 0;
      this.syncActiveFields();
    }
    return this.result(true, true, 'session_completed', events);
  }

  /**
   * Advances active timer by deltaSec. Mutates dailyStats counters for study time & goals.
   */
  tick(deltaSec, settings = {}, dailyStats = null) {
    const events = [];
    const step = Math.max(0, Number(deltaSec) || 0);
    if (step === 0 || this.status !== 'running') {
      return events;
    }

    if (this.phase === 'study' && this.studyTimer.status === 'running') {
      this.studyTimer.remainingSec = Math.max(0, this.studyTimer.remainingSec - step);
      this.studyTimer.elapsedSec += step;
      this.continuousStudySec += step;

      if (dailyStats) {
        dailyStats.studiedSeconds += step;
        if (this.continuousStudySec > (dailyStats.longestStreakSec || 0)) {
          dailyStats.longestStreakSec = this.continuousStudySec;
        }
        const goalSec = Math.max(1, Number(settings.dailyGoalMinutes || 120)) * 60;
        if (!dailyStats.goalCelebrated && dailyStats.studiedSeconds >= goalSec) {
          dailyStats.goalCelebrated = true;
          events.push({ type: 'goal_complete' });
        }
      }

      if (!this.fiveMinSent && this.studyTimer.totalSec > 420 && this.studyTimer.remainingSec <= 300 && this.studyTimer.remainingSec > 0) {
        this.fiveMinSent = true;
        events.push({ type: 'five_min_left' });
      }

      const intervalMin = Number(settings.checkInIntervalMin ?? 15);
      if (intervalMin > 0 && this.studyTimer.elapsedSec >= this.nextCheckInAtSec && this.studyTimer.remainingSec > 60) {
        this.nextCheckInAtSec += intervalMin * 60;
        events.push({ type: 'check_in' });
      }

      if (this.continuousStudySec >= this.nextLongBreakPromptAtSec) {
        this.nextLongBreakPromptAtSec += 25 * 60;
        events.push({ type: 'long_study_suggest_break' });
      }

      if (this.studyTimer.remainingSec === 0) {
        const completed = this.execCompleteSession(settings, dailyStats, { startBreak: true });
        events.push(...completed.events);
        return events;
      }
    } else if (this.phase === 'break' && this.breakTimer.status === 'running') {
      if (this.breakTimer.remainingSec > 0) {
        this.breakTimer.remainingSec = Math.max(0, this.breakTimer.remainingSec - step);
        if (this.breakTimer.remainingSec === 0) {
          this.continuousStudySec = 0;
          this.nextLongBreakPromptAtSec = 45 * 60;
          events.push({ type: 'break_complete' });
        }
      } else {
        this.breakTimer.overdueSec += step;
        if (this.breakTimer.overdueSec >= this.nextOverduePromptAtSec) {
          this.nextOverduePromptAtSec += 60;
          events.push({ type: 'break_overdue', overdueSec: this.breakTimer.overdueSec });
        }
      }
    }

    this.syncActiveFields();
    return events;
  }

  toJSON(nowMs = Date.now()) {
    this.syncActiveFields();
    return {
      phase: this.phase,
      status: this.status,
      totalSec: this.totalSec,
      remainingSec: this.remainingSec,
      elapsedInSessionSec: this.elapsedInSessionSec,
      studyTimer: { ...this.studyTimer },
      breakTimer: { ...this.breakTimer },
      continuousStudySec: this.continuousStudySec,
      nextCheckInAtSec: Number.isFinite(this.nextCheckInAtSec) ? this.nextCheckInAtSec : null,
      nextLongBreakPromptAtSec: this.nextLongBreakPromptAtSec,
      fiveMinSent: this.fiveMinSent,
      overdueBreakSec: this.overdueBreakSec,
      nextOverduePromptAtSec: this.nextOverduePromptAtSec,
      wasReturningFromBreak: this.wasReturningFromBreak,
      savedAtMs: nowMs,
    };
  }

  restore(saved, nowMs = Date.now(), settings = {}) {
    if (!saved || !saved.phase || saved.phase === 'idle' || saved.status === 'stopped') {
      this.syncActiveFields();
      return { restored: false, wasRunning: false };
    }

    const { studySec, breakSec } = getModeDurations(settings);
    this.phase = saved.phase;

    if (saved.studyTimer && saved.breakTimer) {
      this.studyTimer = {
        status: saved.studyTimer.status || 'stopped',
        totalSec: Math.max(1, Number(saved.studyTimer.totalSec || studySec)),
        remainingSec: Math.max(0, Number(saved.studyTimer.remainingSec ?? studySec)),
        elapsedSec: Math.max(0, Number(saved.studyTimer.elapsedSec || 0)),
      };
      this.breakTimer = {
        status: saved.breakTimer.status || 'stopped',
        totalSec: Math.max(1, Number(saved.breakTimer.totalSec || breakSec)),
        remainingSec: Math.max(0, Number(saved.breakTimer.remainingSec ?? breakSec)),
        overdueSec: Math.max(0, Number(saved.breakTimer.overdueSec || 0)),
      };
    } else {
      // Backwards-compatible migration from legacy flat saved format
      const savedTotal = Math.max(1, Number(saved.totalSec || 1500));
      const savedRem = Math.max(0, Number(saved.remainingSec ?? savedTotal));
      if (saved.phase === 'break') {
        this.studyTimer = { status: 'stopped', totalSec: studySec, remainingSec: studySec, elapsedSec: 0 };
        this.breakTimer = {
          status: saved.status || 'paused',
          totalSec: savedTotal,
          remainingSec: savedRem,
          overdueSec: Math.max(0, Number(saved.overdueBreakSec || 0)),
        };
      } else {
        this.studyTimer = {
          status: saved.status || 'paused',
          totalSec: savedTotal,
          remainingSec: savedRem,
          elapsedSec: Math.max(0, Number(saved.elapsedInSessionSec || 0)),
        };
        this.breakTimer = { status: 'stopped', totalSec: breakSec, remainingSec: breakSec, overdueSec: 0 };
      }
    }

    this.continuousStudySec = Math.max(0, Number(saved.continuousStudySec || 0));
    const intervalMin = Number(settings.checkInIntervalMin ?? 15);
    this.nextCheckInAtSec = saved.nextCheckInAtSec ?? (intervalMin > 0 ? intervalMin * 60 : Infinity);
    this.nextLongBreakPromptAtSec = Number(saved.nextLongBreakPromptAtSec || 45 * 60);
    this.fiveMinSent = Boolean(saved.fiveMinSent);
    this.nextOverduePromptAtSec = Number(saved.nextOverduePromptAtSec || 60);
    this.wasReturningFromBreak = Boolean(saved.wasReturningFromBreak);

    const activeTimer = this.phase === 'break' ? this.breakTimer : this.studyTimer;

    if (saved.status === 'paused' || activeTimer.status === 'paused') {
      activeTimer.status = 'paused';
      this.syncActiveFields();
      return { restored: true, wasRunning: false, autoPaused: false };
    }

    if (saved.status === 'running' || activeTimer.status === 'running') {
      const offlineSec = Math.max(0, Math.floor((nowMs - Number(saved.savedAtMs || nowMs)) / 1000));
      if (offlineSec < 120) {
        activeTimer.remainingSec = Math.max(0, activeTimer.remainingSec - offlineSec);
        if (this.phase === 'study') {
          activeTimer.elapsedSec += offlineSec;
        }
        activeTimer.status = 'running';
        this.syncActiveFields();
        return { restored: true, wasRunning: true, autoPaused: false, offlineSec };
      }
      activeTimer.status = 'paused';
      this.syncActiveFields();
      return { restored: true, wasRunning: false, autoPaused: true, offlineSec };
    }

    activeTimer.status = 'stopped';
    this.phase = 'idle';
    this.syncActiveFields();
    return { restored: false, wasRunning: false };
  }
}
