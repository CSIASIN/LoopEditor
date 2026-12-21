import { n, ffColor } from './util.js';

export const FIT_MODES = ['cover', 'contain', 'blur-fill', 'fill', 'none'];

/**
 * CSS-like fit of a media stream into a w×h box. Returns filtergraph statements
 * reading [inL] and writing [outL]. Output is always RGBA, exactly w×h (except fit "none").
 * focal: [fx, fy] 0..1 (0.5,0.5 = centre). Used for cover-crop and contain alignment.
 */
export function fitFilters({ inL, outL, id, w, h, mode = 'cover', fill = 'transparent', focal = [0.5, 0.5], focalExpr = null, blur = 24 }) {
  const fx = focal[0];
  const fy = focal[1];
  let fxExpr = n(fx);
  if (focalExpr !== null && focalExpr !== undefined && focalExpr.x !== null && focalExpr.x !== undefined) {
    fxExpr = '(' + focalExpr.x + ')';
  }
  let fyExpr = n(fy);
  if (focalExpr !== null && focalExpr !== undefined && focalExpr.y !== null && focalExpr.y !== undefined) {
    fyExpr = '(' + focalExpr.y + ')';
  }
  const base = `[${inL}]format=rgba,setsar=1`;
  switch (mode) {
    case 'cover':
      return [`${base},scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}:'(iw-ow)*${fxExpr}':'(ih-oh)*${fyExpr}'[${outL}]`];
    case 'contain':
      return [`${base},scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:'(ow-iw)*${n(fx)}':'(oh-ih)*${n(fy)}':color=${ffColor(fill)}[${outL}]`];
    case 'fill':
      return [`${base},scale=${w}:${h}[${outL}]`];
    case 'none':
      return [`${base}[${outL}]`];
    case 'blur-fill': {
      const sw = Math.max(2, Math.round(w / 4)), sh = Math.max(2, Math.round(h / 4));
      return [
        `${base},split=2[${id}s0][${id}s1]`,
        `[${id}s0]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},scale=${sw}:${sh},gblur=sigma=${n(blur / 4)}:steps=2,scale=${w}:${h},eq=brightness=-0.06[${id}bg]`,
        `[${id}s1]scale=${w}:${h}:force_original_aspect_ratio=decrease[${id}fg]`,
        `[${id}bg][${id}fg]overlay=x='(W-w)*${fxExpr}':y='(H-h)*${fyExpr}':format=auto,format=rgba[${outL}]`,
      ];
    }
    default: throw new Error(`Unknown fit "${mode}" (${FIT_MODES.join(', ')})`);
  }
}
