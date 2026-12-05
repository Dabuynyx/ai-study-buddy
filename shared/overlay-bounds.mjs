export const MIN_OVERLAY_SCALE = 0.65;
export const MAX_OVERLAY_SCALE = 1.5;
export const MIN_OVERLAY_OPACITY = 0.2;
export const MAX_OVERLAY_OPACITY = 1.0;

export const OVERLAY_ANCHORS = ['bottom-right', 'bottom-left', 'top-right', 'top-left'];

export const CHARACTER_MOODS = [
  'idle',
  'listening',
  'thinking',
  'speaking',
  'focused',
  'break',
  'notification',
  'error',
  'happy',
  'encouraging',
  'celebrating',
  'nudge',
  'annoyed',
  'shouting',
  'dramatic',
  'drowsy',
  'sleeping',
];

export function clampScale(scale) {
  const num = Number(scale);
  if (!Number.isFinite(num)) return 1.0;
  return Math.max(MIN_OVERLAY_SCALE, Math.min(MAX_OVERLAY_SCALE, Math.round(num * 100) / 100));
}

export function clampOpacity(opacity) {
  const num = Number(opacity);
  if (!Number.isFinite(num)) return 1.0;
  return Math.max(MIN_OVERLAY_OPACITY, Math.min(MAX_OVERLAY_OPACITY, Math.round(num * 100) / 100));
}

/**
 * Computes window & SVG dimensions for the given scale and compact mode while
 * keeping room for the speech bubble and slim floating toolbar.
 */
export function computeOverlayDimensions(scale = 1.0, compact = false) {
  const s = clampScale(scale);
  const effScale = compact ? Math.max(0.54, Math.round(s * 0.74 * 100) / 100) : s;
  const charWidth = Math.round(210 * effScale);
  const charHeight = Math.round(220 * effScale);
  const padW = compact ? 104 : 130;
  const padH = compact ? 156 : 210;
  const width = Math.max(compact ? 276 : 312, Math.round(charWidth + padW));
  const height = Math.max(compact ? 284 : 340, Math.round(charHeight + padH));
  return { width, height, charWidth, charHeight, scale: s, effectiveScale: effScale, compact: Boolean(compact) };
}

function pointInRect(px, py, rect) {
  return px >= rect.x && px < rect.x + rect.width && py >= rect.y && py < rect.y + rect.height;
}

/**
 * Computes an unobtrusive edge/corner position inside `workArea` (which already
 * excludes the macOS menu bar & Dock), adding extra top clearance for top corners
 * so browser tabs, address bars, and window toolbars remain unobstructed.
 */
export function computeAnchorPosition({ width, height, workArea, anchor = 'bottom-right' } = {}) {
  const wa = workArea || { x: 0, y: 0, width: 1440, height: 900 };
  const margin = 18;
  const topBrowserClearance = 84;
  const safeAnchor = OVERLAY_ANCHORS.includes(anchor) ? anchor : 'bottom-right';
  const maxX = Math.max(wa.x, wa.x + wa.width - width - margin);
  const minX = Math.min(maxX, wa.x + margin);
  const maxY = Math.max(wa.y, wa.y + wa.height - height - margin);
  const minYTop = Math.min(maxY, wa.y + topBrowserClearance);

  switch (safeAnchor) {
    case 'bottom-left':
      return { x: Math.round(minX), y: Math.round(maxY) };
    case 'top-right':
      return { x: Math.round(maxX), y: Math.round(minYTop) };
    case 'top-left':
      return { x: Math.round(minX), y: Math.round(minYTop) };
    case 'bottom-right':
    default:
      return { x: Math.round(maxX), y: Math.round(maxY) };
  }
}

/**
 * Resolves a safe on-screen (x, y) inside the chosen or matching display's workArea,
 * handling multi-monitor shifts, disconnected displays, and resolution changes.
 */
export function clampOverlayPosition({
  x,
  y,
  width,
  height,
  displays = [],
  preferredDisplayId = 'auto',
  anchor = 'bottom-right',
  forceDefault = false,
} = {}) {
  const validDisplays =
    Array.isArray(displays) && displays.length > 0
      ? displays
      : [{ id: 0, workArea: { x: 0, y: 0, width: 1440, height: 900 } }];

  const hasSavedCoords = !forceDefault && Number.isFinite(Number(x)) && Number.isFinite(Number(y));
  const cx = hasSavedCoords ? Number(x) + width / 2 : 0;
  const cy = hasSavedCoords ? Number(y) + height / 2 : 0;

  let target = null;
  let explicitDisplayRequested = false;

  if (preferredDisplayId !== undefined && preferredDisplayId !== null && preferredDisplayId !== 'auto') {
    const match = validDisplays.find((d) => String(d.id) === String(preferredDisplayId));
    if (match) {
      target = match;
      explicitDisplayRequested = true;
    }
  }

  if (!target && hasSavedCoords) {
    target = validDisplays.find((d) => pointInRect(cx, cy, d.workArea || d.bounds)) || null;
  }

  if (!target) {
    target = validDisplays[0];
  }

  const wa = target.workArea || target.bounds || { x: 0, y: 0, width: 1440, height: 900 };
  const maxX = Math.max(wa.x, wa.x + wa.width - width);
  const maxY = Math.max(wa.y, wa.y + wa.height - height);

  const savedOutsideExplicit = explicitDisplayRequested && hasSavedCoords && !pointInRect(cx, cy, wa);

  if (!hasSavedCoords || savedOutsideExplicit) {
    const anchored = computeAnchorPosition({ width, height, workArea: wa, anchor });
    return {
      x: anchored.x,
      y: anchored.y,
      displayId: target.id,
    };
  }

  return {
    x: Math.round(Math.max(wa.x, Math.min(maxX, Number(x)))),
    y: Math.round(Math.max(wa.y, Math.min(maxY, Number(y)))),
    displayId: target.id,
  };
}
