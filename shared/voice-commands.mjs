import { classifyIntent } from './command-interpreter.mjs';

/**
 * Backwards-compatible wrapper around the semantic command interpreter.
 * Returns { type, payload, confirmation } or null if the utterance is normal chat.
 */
export function parseVoiceCommand(rawText, context = {}) {
  const res = classifyIntent(rawText, context);
  if (!res || res.intent === 'chat') return null;

  switch (res.intent) {
    case 'timer.set_duration':
      return {
        type: 'timer:setCustom',
        payload: { minutes: res.slots.minutes || 25, target: res.slots.target || 'study' },
        confirmation: `Custom timer set to ${res.slots.minutes || 25} minutes!`,
      };
    case 'timer.extend':
      return {
        type: 'timer:extend',
        payload: { minutes: res.slots.minutes || 15 },
        confirmation: `Added ${res.slots.minutes || 15} minutes to your timer!`,
      };
    case 'timer.restart':
      return {
        type: 'timer:restart',
        payload: { target: res.slots.target || 'active' },
        confirmation: 'Timer restarted!',
      };
    case 'timer.start_new':
      return {
        type: 'timer:start',
        payload: { minutes: res.slots.minutes || null },
        confirmation: 'Session started! Eyes on the prize!',
      };
    case 'timer.pause':
      return { type: 'timer:pause', payload: {}, confirmation: 'Timer paused.' };
    case 'timer.resume':
      return { type: 'timer:resume', payload: {}, confirmation: 'Session resumed!' };
    case 'timer.reset':
      return { type: 'timer:reset', payload: {}, confirmation: 'Timer reset.' };
    case 'timer.start_break':
      return {
        type: 'timer:skip',
        payload: { minutes: res.slots.minutes || null },
        confirmation: 'Break started!',
      };
    case 'timer.complete_session':
      return { type: 'timer:completeSession', payload: {}, confirmation: 'Session marked complete!' };
    case 'timer.query_remaining':
      return { type: 'timer:queryRemaining', payload: {}, confirmation: '' };
    case 'audio.mute':
      return { type: 'audio:mute', payload: {}, confirmation: 'Muted!' };
    case 'audio.unmute':
      return { type: 'audio:unmute', payload: {}, confirmation: 'Unmuted!' };
    case 'camera.disable':
      return { type: 'camera:off', payload: {}, confirmation: 'Camera monitoring paused.' };
    case 'camera.enable':
      return { type: 'camera:on', payload: {}, confirmation: 'Camera monitoring enabled!' };
    case 'screen_monitor.disable':
      return { type: 'screen:off', payload: {}, confirmation: 'Screen monitoring paused.' };
    case 'screen_monitor.enable':
      return { type: 'screen:on', payload: {}, confirmation: 'Screen monitoring enabled!' };
    case 'personality.set':
      return {
        type: 'personality:set',
        payload: { personality: res.slots.personality },
        confirmation: `Switching to ${String(res.slots.personality || '').replace('_', ' ')} mode!`,
      };
    case 'buddy.acknowledge':
      return { type: 'buddy:acknowledge', payload: {}, confirmation: 'Good! Let us lock right back in!' };
    case 'window.open_panel':
      return { type: 'window:openPanel', payload: {}, confirmation: 'Opening Control Panel!' };
    default:
      return null;
  }
}
