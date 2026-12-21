export const ANCHORS = {
  'top-left': [0, 0], 'top-center': [0.5, 0], 'top-right': [1, 0],
  'center-left': [0, 0.5], 'middle-left': [0, 0.5], center: [0.5, 0.5], 'center-right': [1, 0.5], 'middle-right': [1, 0.5],
  'bottom-left': [0, 1], 'bottom-center': [0.5, 1], 'bottom-right': [1, 1],
};
export function anchorOf(a = 'center') {
  if (Array.isArray(a)) return a;
  if (ANCHORS[a]) return ANCHORS[a];
  throw new Error(`Unknown anchor "${a}" (use one of ${Object.keys(ANCHORS).join(', ')} or [fx, fy])`);
}

/**
 * Resolve a length to pixels.
 *  - number / "123px": design-space pixels, multiplied by render scale S
 *  - "50%": percentage of `base` (already in render pixels)
 */
export function len(v, base, S = 1) {
  if (v === undefined || v === null) return null;
  if (typeof v === 'number') return v * S;
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*(%|px)?\s*$/.exec(String(v));
  if (!m) throw new Error(`Bad length "${v}" (use 120, "120px" or "50%")`);
  const x = parseFloat(m[1]);
  return m[2] === '%' ? (base * x) / 100 : x * S;
}

/**
 * Safe zones = fractions of the frame that platform UI commonly covers.
 * These are APPROXIMATE, tune them to current platform specs.
 */
export const SAFE_ZONES = {
  none: { top: 0, bottom: 0, left: 0, right: 0 },
  'title-safe': { top: 0.05, bottom: 0.05, left: 0.05, right: 0.05 },
  shorts: { top: 0.1, bottom: 0.22, left: 0.04, right: 0.14 },
  reels: { top: 0.13, bottom: 0.25, left: 0.05, right: 0.12 },
  tiktok: { top: 0.12, bottom: 0.27, left: 0.05, right: 0.15 },
};
export function safeRect(zone, W, H) {
  const z = typeof zone === 'string' ? SAFE_ZONES[zone] : zone;
  if (!z) throw new Error(`Unknown safeZone "${zone}"`);
  return { l: z.left * W, r: W - z.right * W, t: z.top * H, b: H - z.bottom * H };
}
