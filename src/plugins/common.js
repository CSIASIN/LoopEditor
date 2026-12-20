import { len } from '../units.js';

/**
 * Layer box in render pixels. Defaults to 100% of the composition (as specified), EXCEPT that when only one
 * of width/height is given (or one is "auto") on an image/video, the other follows the media's aspect ratio.
 */
export function boxSize(L, ctx) {
  const auto = (v) => v === 'auto';
  let w = auto(L.width) ? null : len(L.width, ctx.W, ctx.S), h = auto(L.height) ? null : len(L.height, ctx.H, ctx.S);
  let m = null; try { m = L.src ? ctx.probe(L.src) : null; } catch { /* not a probed asset */ }
  if (m?.width && m?.height && ((w == null) !== (h == null) || auto(L.width) || auto(L.height))) {
    if (w == null && h != null) w = (h * m.width) / m.height; else if (h == null && w != null) h = (w * m.height) / m.width;
  }
  return { w: Math.max(1, Math.round(w ?? ctx.W)), h: Math.max(1, Math.round(h ?? ctx.H)) };
}
export function audioSrcDuration(L, ctx) {
  return L.audio?.src ? Math.max(0, ctx.probe(L.audio.src).duration - (L.audio.in ?? 0)) : null;
}
