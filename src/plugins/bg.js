import { registerLayer } from './registry.js';
import { boxSize, audioSrcDuration } from './common.js';
import { ffColor, n } from '../util.js';

registerLayer({
  type: 'bg',
  naturalDuration: audioSrcDuration,
  validate(L, err) { if (L.gradient && !(Array.isArray(L.gradient.colors) && L.gradient.colors.length === 2)) err('gradient.colors', 'exactly two colours'); },
  build(L, ctx, { out }) {
    const { w, h } = boxSize(L, ctx), D = L.duration;
    if (L.gradient) {
      const a = ((L.gradient.angle ?? 180) * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a);
      let Ln = Math.abs(w * dx) + Math.abs(h * dy);
      // ffmpeg's gradients filter rejects endpoints outside the frame: shrink the gradient line to fit
      const fitK = Math.min(1, dx ? w / (Math.abs(dx) * Ln) : 1, dy ? h / (Math.abs(dy) * Ln) : 1); Ln *= fitK;
      const x0 = w / 2 - (dx * Ln) / 2, y0 = h / 2 - (dy * Ln) / 2, x1 = w / 2 + (dx * Ln) / 2, y1 = h / 2 + (dy * Ln) / 2;
      const [c0, c1] = L.gradient.colors.map(ffColor);
      return { inputs: [], size: { w, h }, filters: [`gradients=s=${w}x${h}:c0=${c0}:c1=${c1}:x0=${n(x0, 1)}:y0=${n(y0, 1)}:x1=${n(x1, 1)}:y1=${n(y1, 1)}:speed=0.00001:r=${ctx.fps}:d=${n(D)},format=rgba[${out}]`] };
    }
    return { inputs: [], size: { w, h }, filters: [`color=c=${ffColor(L.color ?? '#000000')}:s=${w}x${h}:r=${ctx.fps}:d=${n(D)},format=rgba[${out}]`] };
  },
});
