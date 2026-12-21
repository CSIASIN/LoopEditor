import { len } from './units.js';

const SLIDE = { 'slide-up': [0, -1], 'slide-down': [0, 1], 'slide-left': [-1, 0], 'slide-right': [1, 0] };
export const PRESETS_IN = ['fade-in', 'pop', ...Object.keys(SLIDE)];
export const PRESETS_OUT = ['fade-out', ...Object.keys(SLIDE)];
export const CONTINUOUS = ['zoom-in', 'zoom-out'];
const list = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);

/** Normalise `animation: "fade-in"` | {in, out, inDuration, outDuration, easing} */
export function normalizeAnimation(a) {
  if (!a) return {};
  if (typeof a === 'string') return { in: [a] };
  return { ...a, in: list(a.in), out: list(a.out), during: list(a.during) };
}

/**
 * Expand presets + user keyframes into per-property tracks (layer-local seconds).
 * base: {x,y,scale,rotation,opacity} in render px / units.
 * Returns { tracks: {prop: [{t,v,ease}]}, fades: {in, out} }
 */
export function resolveAnimation(L, base, { W, H, S }, D) {
  const a = normalizeAnimation(L.animation);
  const dIn = a.inDuration ?? 0.6, dOut = a.outDuration ?? 0.6, ease = a.easing ?? 'ease-out';
  const parts = { x: [], y: [], scale: [], rotation: [], opacity: [], focalX: [], focalY: [] };
  const fades = {};
  const userOpacity = L.keyframes?.opacity;

  for (const p of a.in || []) {
    if (p === 'fade-in') {
      if (!userOpacity && base.opacity === 1) fades.in = dIn;
      else parts.opacity.push({ t: 0, v: 0, ease }, { t: dIn, v: base.opacity });
    } else if (p === 'pop') parts.scale.push({ t: 0, v: base.scale * 0.8, ease: 'ease-out' }, { t: Math.min(dIn, 0.35), v: base.scale });
    else if (SLIDE[p]) {
      const [dx, dy] = SLIDE[p], off = 0.12;
      if (dx) parts.x.push({ t: 0, v: base.x - dx * off * W, ease }, { t: dIn, v: base.x });
      if (dy) parts.y.push({ t: 0, v: base.y - dy * off * H, ease }, { t: dIn, v: base.y });
    } else throw new Error(`Unknown "in" preset "${p}" (${PRESETS_IN.join(', ')})`);
  }
  for (const p of a.out || []) {
    const t0 = Math.max(0, D - dOut);
    if (p === 'fade-out') {
      if (!userOpacity && base.opacity === 1) fades.out = dOut;
      else parts.opacity.push({ t: t0, v: base.opacity, ease: 'ease-in' }, { t: D, v: 0 });
    } else if (SLIDE[p]) {
      const [dx, dy] = SLIDE[p], off = 0.12;
      if (dx) parts.x.push({ t: t0, v: base.x, ease: 'ease-in' }, { t: D, v: base.x + dx * off * W });
      if (dy) parts.y.push({ t: t0, v: base.y, ease: 'ease-in' }, { t: D, v: base.y + dy * off * H });
    } else throw new Error(`Unknown "out" preset "${p}" (${PRESETS_OUT.join(', ')})`);
  }
  for (const p of a.during || []) {
    if (p === 'zoom-in') parts.scale.push({ t: 0, v: base.scale, ease: 'linear' }, { t: D, v: base.scale * 1.12 });
    else if (p === 'zoom-out') parts.scale.push({ t: 0, v: base.scale * 1.12, ease: 'linear' }, { t: D, v: base.scale });
    else throw new Error(`Unknown "during" preset "${p}" (${CONTINUOUS.join(', ')})`);
  }

  const tracks = {};
  for (const prop of Object.keys(parts)) {
    let kfs = parts[prop];
    const user = L.keyframes?.[prop];
    if (user) kfs = user.map((k) => ({ t: parseTime(k.t, D), v: conv(prop, k.v, { W, H, S }), ease: k.ease ?? 'linear' }));
    // presets that target the same property are not blended: sort by time, later definition wins on equal t
    kfs = [...new Map([...kfs].sort((p, q) => p.t - q.t).map((k) => [k.t, k])).values()];
    if (kfs.length >= 2 && kfs.some((k) => k.v !== kfs[0].v)) tracks[prop] = kfs;
  }
  return { tracks, fades };
}

function parseTime(t, D) {
  if (typeof t === 'string' && t.endsWith('%')) return (parseFloat(t) / 100) * D;
  return Number(t);
}
function conv(prop, v, { W, H, S }) {
  if (prop === 'x') return len(v, W, S);
  if (prop === 'y') return len(v, H, S);
  return Number(v);
}
