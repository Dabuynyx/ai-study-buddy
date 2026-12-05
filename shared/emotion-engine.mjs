/**
 * Continuous affective state engine giving the Study Buddy persistent feelings
 * that evolve smoothly over the study session and mirror user behavior.
 */
export class EmotionEngine {
  constructor() {
    this.reset();
  }

  reset() {
    this.pride = 0.25;       // grows with focus streaks, smiling, session wins
    this.frustration = 0.0;  // grows with repeated distractions/phone/overdue breaks
    this.concern = 0.0;      // grows with drowsiness, yawns, long uninterrupted study
    this.excitement = 0.3;   // grows with session start, chat, approaching goal
  }

  clamp(v) {
    return Math.max(0, Math.min(1, Number(v) || 0));
  }

  /**
   * Gentle natural decay toward calm baseline (called ~once per second).
   */
  tick(deltaSec, { studying = false, continuousStudySec = 0 } = {}) {
    const dt = Math.max(0, deltaSec);
    this.frustration = this.clamp(this.frustration - dt * 0.0025);
    this.excitement = this.clamp(this.excitement + (0.25 - this.excitement) * Math.min(1, dt * 0.004));
    this.concern = this.clamp(this.concern - dt * 0.0015);

    if (studying) {
      this.pride = this.clamp(this.pride + dt * 0.0012);
      this.frustration = this.clamp(this.frustration - dt * 0.004);
    }

    if (continuousStudySec >= 45 * 60) {
      this.concern = this.clamp(this.concern + dt * 0.002);
    }
  }

  onEvent(type, payload = {}) {
    switch (type) {
      case 'session_start':
        this.excitement = this.clamp(this.excitement + 0.35);
        this.frustration = this.clamp(this.frustration * 0.5);
        break;
      case 'session_complete':
        this.pride = this.clamp(this.pride + 0.35);
        this.excitement = this.clamp(this.excitement + 0.4);
        this.frustration = 0;
        break;
      case 'goal_complete':
        this.pride = 1.0;
        this.excitement = 1.0;
        this.frustration = 0;
        break;
      case 'break_start':
        this.concern = this.clamp(this.concern * 0.4);
        break;
      case 'user_smile':
        this.pride = this.clamp(this.pride + 0.12);
        this.excitement = this.clamp(this.excitement + 0.15);
        this.frustration = this.clamp(this.frustration - 0.15);
        break;
      case 'user_yawn':
      case 'drowsy':
        this.concern = this.clamp(this.concern + 0.35);
        break;
      case 'distraction': {
        const lvl = Number(payload.level || 1);
        this.frustration = this.clamp(this.frustration + lvl * 0.14);
        this.pride = this.clamp(this.pride - lvl * 0.05);
        break;
      }
      case 'refocused':
        this.frustration = this.clamp(this.frustration - 0.25);
        this.pride = this.clamp(this.pride + 0.1);
        break;
      case 'user_chat':
        this.excitement = this.clamp(this.excitement + 0.15);
        this.pride = this.clamp(this.pride + 0.05);
        break;
    }
  }

  getDominantFeeling() {
    if (this.frustration >= 0.6) return 'impatient';
    if (this.concern >= 0.55) return 'concerned';
    if (this.excitement >= 0.7) return 'excited';
    if (this.pride >= 0.65) return 'proud';
    if (this.pride >= 0.35) return 'warm';
    return 'calm';
  }

  getAmbientMood() {
    const f = this.getDominantFeeling();
    if (f === 'impatient') return 'annoyed';
    if (f === 'concerned') return 'nudge';
    if (f === 'excited') return 'happy';
    if (f === 'proud') return 'encouraging';
    return 'focused';
  }

  toJSON() {
    return {
      pride: Number(this.pride.toFixed(3)),
      frustration: Number(this.frustration.toFixed(3)),
      concern: Number(this.concern.toFixed(3)),
      excitement: Number(this.excitement.toFixed(3)),
      feeling: this.getDominantFeeling(),
    };
  }

  restore(saved) {
    if (!saved || typeof saved !== 'object') return;
    this.pride = this.clamp(saved.pride ?? 0.25);
    this.frustration = this.clamp(saved.frustration ?? 0);
    this.concern = this.clamp(saved.concern ?? 0);
    this.excitement = this.clamp(saved.excitement ?? 0.3);
  }
}
