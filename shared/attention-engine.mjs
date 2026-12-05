export function parseTimeToMinutes(hhmm) {
  const [h, m] = String(hhmm || '00:00').split(':').map((n) => parseInt(n, 10) || 0);
  return h * 60 + m;
}

export function isQuietHours(nowDate, settings) {
  if (!settings?.quietHoursEnabled) return false;
  const current = nowDate.getHours() * 60 + nowDate.getMinutes();
  const start = parseTimeToMinutes(settings.quietHoursStart);
  const end = parseTimeToMinutes(settings.quietHoursEnd);
  if (start === end) return false;
  if (start < end) {
    return current >= start && current < end;
  }
  return current >= start || current < end;
}

/**
 * Pure frame-level presence state machine for auto-pausing & auto-resuming
 * strictly during focus ('study') sessions — never during breaks or manual pauses.
 */
export function evaluatePresenceTimerAction({
  enabled = false,
  phase = 'idle',
  status = 'stopped',
  isPresent = false,
  unpresentFrames = 0,
  presentFrames = 0,
  autoPausedByAway = false,
} = {}) {
  if (!enabled || phase !== 'study') {
    return { action: null, unpresentFrames: 0, presentFrames: 0, autoPausedByAway: false };
  }

  if (status === 'running') {
    const nextUnpresent = isPresent ? 0 : unpresentFrames + 1;
    if (nextUnpresent >= 2) {
      return { action: 'pause', unpresentFrames: 0, presentFrames: 0, autoPausedByAway: true };
    }
    return { action: null, unpresentFrames: nextUnpresent, presentFrames: 0, autoPausedByAway: false };
  }

  if (status === 'paused' && autoPausedByAway) {
    const nextPresent = isPresent ? presentFrames + 1 : 0;
    if (nextPresent >= 2) {
      return { action: 'resume', unpresentFrames: 0, presentFrames: 0, autoPausedByAway: false };
    }
    return { action: null, unpresentFrames: 0, presentFrames: nextPresent, autoPausedByAway: true };
  }

  return { action: null, unpresentFrames: 0, presentFrames: 0, autoPausedByAway: false };
}

/**
 * Pure multi-signal attention engine.
 * Combines calibrated 3D head angles (supporting multi-monitor setups + side TV zone),
 * system keyboard/mouse idle time, active screen/tab context, and smoothed phone detection.
 */
export class AttentionEngine {
  constructor() {
    this.reset();
  }

  reset() {
    this.state = 'idle'; // 'idle' | 'focused' | 'reading_writing' | 'thinking' | 'distracted' | 'away' | 'drowsy' | 'phone_detected' | 'object_detected' | 'screen_distracted' | 'tv_distracted' | 'camera_off'
    this.escalationLevel = 0; // 0..4
    this.focusConfidence = 80; // 0..100 smoothed EMA
    this.distractedSinceMs = null;
    this.focusedSinceMs = null;
    this.eyesClosedSinceMs = null;
    this.objectSinceMs = null;
    this.detectedObjectLabel = null;
    this.screenDistractedSinceMs = null;
    this.screenLabel = null;
    this.tvZoneSinceMs = null;
    this.lastL4ReminderMs = 0;
    this.lastDrowsyAlertMs = 0;
    this.lastFocusSampleMs = 0;
  }

  /**
   * Computes 3D yaw/pitch study zone in degrees, accommodating 3-monitor setups.
   */
  getZonesDeg(settings) {
    const sens = Math.min(5, Math.max(1, Number(settings.cameraSensitivity || 3)));
    const margin = Math.max(2, 10 - sens * 1.5); // sens 1 -> 8.5°, sens 3 -> 5.5°, sens 5 -> 2.5°

    const centerYaw = Number(settings.centerYawDeg || 0);
    const centerPitch = Number(settings.centerPitchDeg || 0);

    // Default wide arc (-38°..+38°) covers typical multi-monitor desks; enforce at least ±26° around center so single-point calibration never collapses
    const rawMin = settings.deskCalibrated ? Number(settings.studyYawMinDeg ?? -38) : -38;
    const rawMax = settings.deskCalibrated ? Number(settings.studyYawMaxDeg ?? 38) : 38;
    const yawMinDeg = Math.min(rawMin, rawMax, centerYaw - 26) - margin;
    const yawMaxDeg = Math.max(rawMin, rawMax, centerYaw + 26) + margin;

    const pitchUpLimitDeg = centerPitch - (26 - sens * 2);
    const pitchDownLimitDeg = centerPitch + (settings.allowReadingDown ? 55 : 20);
    const rawTv = settings.tvZoneYawDeg !== null && settings.tvZoneYawDeg !== undefined && settings.tvZoneYawDeg !== ''
      ? Number(settings.tvZoneYawDeg)
      : null;
    const tvZoneYawDeg = rawTv !== null && Number.isFinite(rawTv) && Math.abs(rawTv - centerYaw) >= 25
      ? rawTv
      : null;

    return { centerYaw, centerPitch, yawMinDeg, yawMaxDeg, pitchUpLimitDeg, pitchDownLimitDeg, tvZoneYawDeg };
  }

  isInTvZone(yawDeg, zones) {
    if (zones.tvZoneYawDeg === null) return false;
    // TV on the right side (positive yaw) or left side (negative yaw)
    if (zones.tvZoneYawDeg >= 0) {
      return yawDeg >= Math.max(zones.yawMaxDeg + 6, zones.tvZoneYawDeg - 14);
    }
    return yawDeg <= Math.min(zones.yawMinDeg - 6, zones.tvZoneYawDeg + 14);
  }

  /**
   * @param {object} observation { facePresent, yawDeg, pitchDeg, yawRatio, pitchRatio, eyesClosed, distractingObject, screenActivity, systemIdleSec }
   */
  update(observation, nowMs, settings, sessionActive) {
    const events = [];
    const obs = observation || {};

    const screenEnabled = settings.screenMonitorEnabled !== false;
    const screenAct = screenEnabled ? obs.screenActivity : null;
    let screenSec = 0;
    if (screenAct && screenAct.category === 'distracting') {
      if (this.screenDistractedSinceMs === null) this.screenDistractedSinceMs = nowMs;
      this.screenLabel = screenAct.label || 'Distracting site';
      screenSec = (nowMs - this.screenDistractedSinceMs) / 1000;
    } else {
      this.screenDistractedSinceMs = null;
      this.screenLabel = null;
    }
    const sustainedScreen = screenSec >= 8;

    const idleSec = obs.systemIdleSec !== undefined && obs.systemIdleSec !== null ? Number(obs.systemIdleSec) : null;
    const activeInput = idleSec !== null && idleSec < 8;

    if (!settings.cameraEnabled) {
      this.distractedSinceMs = null;
      this.eyesClosedSinceMs = null;
      this.objectSinceMs = null;
      this.detectedObjectLabel = null;
      this.tvZoneSinceMs = null;

      if (sessionActive && sustainedScreen) {
        this.updateConfidence(20);
        return this.escalateScreen(nowMs, screenSec, events, null);
      }

      if (this.escalationLevel > 0 && !sustainedScreen && sessionActive) {
        const prevLevel = this.escalationLevel;
        this.escalationLevel = 0;
        this.lastL4ReminderMs = 0;
        events.push({ type: 'refocused', previousLevel: prevLevel });
      } else if (!sessionActive) {
        this.escalationLevel = 0;
      }

      this.updateConfidence(activeInput ? 90 : 75);
      this.state = 'camera_off';
      return {
        state: this.state,
        escalationLevel: this.escalationLevel,
        distractedSec: 0,
        focusConfidence: Math.round(this.focusConfidence),
        events,
        focusSample: null,
      };
    }

    const zones = this.getZonesDeg(settings);
    // Support either 3D degrees (yawDeg/pitchDeg) or legacy normalized ratios
    const yawDeg = obs.yawDeg !== undefined ? Number(obs.yawDeg) : Number(obs.yawRatio || 0) * 55;
    const pitchDeg = obs.pitchDeg !== undefined ? Number(obs.pitchDeg) : Number(obs.pitchRatio || 0) * 45;

    // Phone/object detection gated by input idle or downward glance (avoids desk-clutter false alarms)
    const obj = settings.detectDistractingObjects !== false ? obs.distractingObject : null;
    const phoneGatePassed = idleSec === null || idleSec >= 3 || pitchDeg > zones.centerPitch + 12;
    let objectSec = 0;
    if (obj && obj.label && phoneGatePassed) {
      if (this.objectSinceMs === null) this.objectSinceMs = nowMs;
      this.detectedObjectLabel = obj.label;
      objectSec = (nowMs - this.objectSinceMs) / 1000;
    } else {
      this.objectSinceMs = null;
      this.detectedObjectLabel = null;
    }
    const sustainedObject = objectSec >= 2.5;

    // Check calibrated TV distraction zone
    const inTvZone = obs.facePresent && this.isInTvZone(yawDeg, zones) && !activeInput;
    let tvSec = 0;
    if (inTvZone) {
      if (this.tvZoneSinceMs === null) this.tvZoneSinceMs = nowMs;
      tvSec = (nowMs - this.tvZoneSinceMs) / 1000;
    } else {
      this.tvZoneSinceMs = null;
    }
    const sustainedTv = tvSec >= 6;

    let rawStudying = false;
    let rawSubState = 'away';

    if (sustainedObject) {
      rawStudying = false;
      rawSubState = this.detectedObjectLabel === 'cell phone' ? 'phone_detected' : 'object_detected';
    } else if (sustainedScreen) {
      rawStudying = false;
      rawSubState = 'screen_distracted';
    } else if (sustainedTv) {
      rawStudying = false;
      rawSubState = 'tv_distracted';
    } else if (obs.facePresent) {
      const isLookingDown =
        Boolean(settings.allowReadingDown) &&
        pitchDeg > zones.centerPitch + 8 &&
        pitchDeg <= zones.pitchDownLimitDeg;

      if (obs.eyesClosed && !isLookingDown) {
        if (this.eyesClosedSinceMs === null) this.eyesClosedSinceMs = nowMs;
      } else {
        this.eyesClosedSinceMs = null;
      }
      const drowsyMs = this.eyesClosedSinceMs !== null ? nowMs - this.eyesClosedSinceMs : 0;

      const effYawMin = isLookingDown ? zones.yawMinDeg - 14 : zones.yawMinDeg;
      const effYawMax = isLookingDown ? zones.yawMaxDeg + 14 : zones.yawMaxDeg;
      const inYawArc = yawDeg >= effYawMin && yawDeg <= effYawMax;
      const inPitchArc = pitchDeg >= zones.pitchUpLimitDeg && pitchDeg <= zones.pitchDownLimitDeg;

      if (drowsyMs >= 5000) {
        rawSubState = 'drowsy';
        rawStudying = false;
      } else if (activeInput && !inTvZone) {
        // Multi-signal fusion: actively typing/clicking on a non-distracting screen = studying!
        rawStudying = true;
        rawSubState = isLookingDown ? 'reading_writing' : 'focused';
      } else if (inYawArc && inPitchArc) {
        rawStudying = true;
        rawSubState = isLookingDown || obs.bookPresent ? 'reading_writing' : 'focused';
      } else {
        rawStudying = false;
        rawSubState = 'looking_away';
      }
    } else {
      this.eyesClosedSinceMs = null;
      if (activeInput) {
        // Face temporarily out of webcam crop while typing actively
        rawStudying = true;
        rawSubState = 'focused';
      } else if (settings.allowReadingDown && obs.personAtDesk && obs.bookPresent) {
        // Head bowed steeply over physical notebook while both person and notebook remain visible at desk
        rawStudying = true;
        rawSubState = 'reading_writing';
      } else {
        rawStudying = false;
        rawSubState = 'away';
      }
    }

    // Update Focus Confidence Score (EMA)
    const targetConf = rawStudying ? (activeInput ? 98 : 88) : rawSubState === 'looking_away' ? 35 : 15;
    this.updateConfidence(targetConf);

    let focusSample = null;
    if (sessionActive && nowMs - this.lastFocusSampleMs >= 1000) {
      this.lastFocusSampleMs = nowMs;
      focusSample = rawStudying;
    }

    if (rawStudying) {
      this.distractedSinceMs = null;
      if (this.focusedSinceMs === null) this.focusedSinceMs = nowMs;
      const focusedMs = nowMs - this.focusedSinceMs;
      this.state = rawSubState;

      if (this.escalationLevel > 0 && focusedMs >= 2500) {
        const prevLevel = this.escalationLevel;
        this.escalationLevel = 0;
        this.lastL4ReminderMs = 0;
        if (sessionActive) {
          events.push({ type: 'refocused', previousLevel: prevLevel });
        }
      }

      return {
        state: this.state,
        escalationLevel: this.escalationLevel,
        distractedSec: 0,
        focusConfidence: Math.round(this.focusConfidence),
        events,
        focusSample,
      };
    }

    this.focusedSinceMs = null;
    if (this.distractedSinceMs === null) this.distractedSinceMs = nowMs;
    const distractedSec = (nowMs - this.distractedSinceMs) / 1000;

    if (!sessionActive) {
      this.state = rawSubState === 'away' ? 'away' : 'thinking';
      this.escalationLevel = 0;
      return {
        state: this.state,
        escalationLevel: 0,
        distractedSec,
        focusConfidence: Math.round(this.focusConfidence),
        events,
        focusSample,
      };
    }

    if (sustainedObject) {
      return this.escalateTimed(nowMs, objectSec, events, focusSample, rawSubState, {
        reason: rawSubState === 'phone_detected' ? 'phone' : 'object',
        objectLabel: this.detectedObjectLabel,
        l2: 3,
        l3: 12,
        l4: 25,
        repeatMs: 25000,
      });
    }

    if (sustainedScreen) {
      return this.escalateScreen(nowMs, screenSec, events, focusSample);
    }

    if (sustainedTv) {
      return this.escalateTimed(nowMs, tvSec, events, focusSample, 'tv_distracted', {
        reason: 'tv',
        l2: 10,
        l3: 24,
        l4: 45,
        repeatMs: 30000,
      });
    }

    if (rawSubState === 'drowsy') {
      this.state = 'drowsy';
      if (nowMs - this.lastDrowsyAlertMs >= 45000) {
        this.lastDrowsyAlertMs = nowMs;
        events.push({ type: 'drowsy' });
      }
      return {
        state: this.state,
        escalationLevel: this.escalationLevel,
        distractedSec,
        focusConfidence: Math.round(this.focusConfidence),
        events,
        focusSample,
      };
    }

    const graceSec = Math.max(3, Number(settings.gracePeriodSec ?? 12));
    const l1 = Math.max(graceSec, Number(settings.level1Sec ?? 15));
    const l2 = Math.max(l1 + 5, Number(settings.level2Sec ?? 35));
    const l3 = Math.max(l2 + 5, Number(settings.level3Sec ?? 60));
    const l4 = Math.max(l3 + 5, Number(settings.level4Sec ?? 90));

    if (distractedSec < graceSec) {
      this.state = rawSubState === 'away' ? 'away' : 'thinking';
      return {
        state: this.state,
        escalationLevel: this.escalationLevel,
        distractedSec,
        focusConfidence: Math.round(this.focusConfidence),
        events,
        focusSample,
      };
    }

    this.state = rawSubState === 'away' ? 'away' : 'distracted';
    let targetLevel = 0;
    if (distractedSec >= l4) targetLevel = 4;
    else if (distractedSec >= l3) targetLevel = 3;
    else if (distractedSec >= l2) targetLevel = 2;
    else if (distractedSec >= l1) targetLevel = 1;

    if (targetLevel > this.escalationLevel) {
      this.escalationLevel = targetLevel;
      if (targetLevel === 4) this.lastL4ReminderMs = nowMs;
      events.push({
        type: 'distraction_escalation',
        level: targetLevel,
        distractedSec: Math.round(distractedSec),
        reason: rawSubState,
      });
    } else if (this.escalationLevel === 4 && nowMs - this.lastL4ReminderMs >= 30000) {
      this.lastL4ReminderMs = nowMs;
      events.push({
        type: 'distraction_escalation',
        level: 4,
        distractedSec: Math.round(distractedSec),
        reason: rawSubState,
        repeat: true,
      });
    }

    return {
      state: this.state,
      escalationLevel: this.escalationLevel,
      distractedSec,
      focusConfidence: Math.round(this.focusConfidence),
      events,
      focusSample,
    };
  }

  updateConfidence(target) {
    this.focusConfidence = this.focusConfidence * 0.8 + target * 0.2;
  }

  escalateScreen(nowMs, screenSec, events, focusSample) {
    return this.escalateTimed(nowMs, screenSec, events, focusSample, 'screen_distracted', {
      reason: 'screen',
      screenLabel: this.screenLabel,
      l2: 10,
      l3: 28,
      l4: 50,
      repeatMs: 30000,
    });
  }

  escalateTimed(nowMs, sec, events, focusSample, stateName, cfg) {
    this.state = stateName;
    let targetLevel = 0;
    if (sec >= cfg.l4) targetLevel = 4;
    else if (sec >= cfg.l3) targetLevel = 3;
    else if (sec >= cfg.l2) targetLevel = 2;

    if (targetLevel > this.escalationLevel) {
      this.escalationLevel = targetLevel;
      if (targetLevel === 4) this.lastL4ReminderMs = nowMs;
      events.push({
        type: 'distraction_escalation',
        level: targetLevel,
        distractedSec: Math.round(sec),
        reason: cfg.reason,
        objectLabel: cfg.objectLabel,
        screenLabel: cfg.screenLabel,
      });
    } else if (this.escalationLevel === 4 && nowMs - this.lastL4ReminderMs >= cfg.repeatMs) {
      this.lastL4ReminderMs = nowMs;
      events.push({
        type: 'distraction_escalation',
        level: 4,
        distractedSec: Math.round(sec),
        reason: cfg.reason,
        objectLabel: cfg.objectLabel,
        screenLabel: cfg.screenLabel,
        repeat: true,
      });
    }

    return {
      state: this.state,
      escalationLevel: this.escalationLevel,
      distractedSec: sec,
      focusConfidence: Math.round(this.focusConfidence),
      events,
      focusSample,
    };
  }

  acknowledge() {
    this.escalationLevel = 0;
    this.distractedSinceMs = null;
    this.objectSinceMs = null;
    this.detectedObjectLabel = null;
    this.screenDistractedSinceMs = null;
    this.screenLabel = null;
    this.tvZoneSinceMs = null;
    this.lastL4ReminderMs = 0;
  }
}
