import { registerLayer } from './registry.js';
import { boxSize, audioSrcDuration } from './common.js';
import { fitFilters } from '../fit.js';
import { n } from '../util.js';

registerLayer({
  type: 'image',
  defaults: { fit: 'cover' },
  validate(L, err) { if (!L.src) err('src', 'required'); },
  assets: (L) => [L.src],
  naturalDuration: audioSrcDuration,
  build(L, ctx, { inputIndex: i, out, uid, focalExpr }) {
    const { w, h } = boxSize(L, ctx), D = L.duration;
    const inputs = [{ args: ['-loop', '1', '-framerate', String(ctx.fps), '-t', n(D), '-i', L.src], path: L.src }];
    const kb = L.motion === 'ken-burns' ? {} : L.motion?.type === 'ken-burns' ? L.motion : null;
    if (kb) {
      const zoom = kb.zoom ?? 1.2, ss = kb.supersample ?? 2, frames = Math.max(1, Math.round(D * ctx.fps));
      const p = `(on/${frames})`;
      const z = (kb.direction ?? 'in') === 'in' ? `1+${n(zoom - 1)}*${p}` : `${n(zoom)}-${n(zoom - 1)}*${p}`;
      const ax = { left: `(1-${p})`, right: p }[kb.pan] ?? '0.5', ay = { up: `(1-${p})`, down: p }[kb.pan] ?? '0.5';
      return {
        inputs, size: { w, h },
        filters: [`[${i}:v]format=yuv444p,scale=${w * ss}:${h * ss}:force_original_aspect_ratio=increase,crop=${w * ss}:${h * ss},setsar=1,` +
          `zoompan=z='${z}':x='(iw-iw/zoom)*${ax}':y='(ih-ih/zoom)*${ay}':d=1:s=${w}x${h}:fps=${ctx.fps},format=rgba[${out}]`],
      };
    }
    return { inputs, size: { w, h }, filters: fitFilters({ inL: `${i}:v`, outL: out, id: uid, w, h, mode: L.fit, fill: L.fitColor, focal: L.focal, focalExpr, blur: L.blur }) };
  },
});
