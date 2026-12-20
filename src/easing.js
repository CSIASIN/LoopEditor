import { n } from './util.js';

function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t) => ((ax * t + bx) * t + cx) * t;
  const sy = (t) => ((ay * t + by) * t + cy) * t;
  return (x) => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let lo = 0, hi = 1, t = x;
    for (let i = 0; i < 40; i++) { const v = sx(t); if (Math.abs(v - x) < 1e-7) break; v < x ? (lo = t) : (hi = t); t = (lo + hi) / 2; }
    return sy(t);
  };
}

const NAMED = {
  linear: (p) => p,
  'ease-in': (p) => p * p,
  'ease-out': (p) => 1 - (1 - p) ** 2,
  'ease-in-out': (p) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2),
  ease: bezier(0.25, 0.1, 0.25, 1),
};

export function parseEase(e = 'linear') {
  if (Array.isArray(e) && e.length === 4) return { name: 'cubic-bezier', fn: bezier(...e) };
  const m = typeof e === 'string' && /^cubic-bezier\(([^)]+)\)$/.exec(e);
  if (m) { const p = m[1].split(',').map(Number); if (p.length === 4 && p.every(Number.isFinite)) return { name: 'cubic-bezier', fn: bezier(...p) }; }
  if (typeof e === 'string' && NAMED[e]) return { name: e, fn: NAMED[e] };
  throw new Error(`Unknown easing "${e}" (linear, ease, ease-in, ease-out, ease-in-out, cubic-bezier(a,b,c,d))`);
}
export const easeValue = (e, p) => parseEase(e).fn(Math.min(1, Math.max(0, p)));

/** ffmpeg expression for eased progress. P = expression string yielding 0..1 */
export function easeExpr(e, P) {
  const { name, fn } = parseEase(e);
  switch (name) {
    case 'linear': return P;
    case 'ease-in': return `pow(${P},2)`;
    case 'ease-out': return `(1-pow(1-${P},2))`;
    case 'ease-in-out': return `if(lt(${P},0.5),2*pow(${P},2),1-pow(-2*${P}+2,2)/2)`;
    default: { // 'ease' / cubic-bezier: piecewise-linear approximation (8 segments)
      const N = 8; let expr = '1';
      for (let k = N; k >= 1; k--) {
        const y0 = fn((k - 1) / N), y1 = fn(k / N);
        expr = `if(lt(${P},${n(k / N)}),${n(y0)}+${n(y1 - y0)}*(${P}*${N}-${k - 1}),${expr})`;
      }
      return expr;
    }
  }
}

/** Sample keyframes [{t,v,ease}] at time t (JS side: tests / previews). */
export function sampleKeyframes(kfs, t) {
  if (t <= kfs[0].t) return kfs[0].v;
  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i], b = kfs[i + 1];
    if (t < b.t) return a.v + (b.v - a.v) * easeValue(a.ease, (t - a.t) / (b.t - a.t));
  }
  return kfs.at(-1).v;
}

/** Keyframes -> number (static) | ffmpeg expression over `timeVar`. Ease on a key applies to the segment STARTING at it. */
export function keyframeExpr(kfs, timeVar = 't') {
  if (kfs.every((k) => k.v === kfs[0].v)) return kfs[0].v;
  let expr = n(kfs.at(-1).v);
  for (let i = kfs.length - 2; i >= 0; i--) {
    const a = kfs[i], b = kfs[i + 1], dt = b.t - a.t;
    const seg = dt <= 0 ? n(b.v)
      : a.v === b.v ? n(a.v)
      : `(${n(a.v)}+${n(b.v - a.v)}*${easeExpr(a.ease, `((${timeVar}-${n(a.t)})/${n(dt)})`)})`;
    expr = `if(lt(${timeVar},${n(b.t)}),${seg},${expr})`;
  }
  return `if(lt(${timeVar},${n(kfs[0].t)}),${n(kfs[0].v)},${expr})`;
}
