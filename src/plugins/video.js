import { registerLayer } from './registry.js';
import { boxSize } from './common.js';
import { fitFilters } from '../fit.js';
import { OVERFLOW } from '../audio.js';
import { n } from '../util.js';

registerLayer({
  type: 'video',
  defaults: { fit: 'cover' },
  validate(L, err) {
    if (!L.src) err('src', 'required');
    if (L.overflow && !OVERFLOW.includes(L.overflow) || L.overflow === 'pad-silence') err('overflow', `one of trim, loop, freeze, fit-speed for video`);
  },
  assets: (L) => [L.src],
  naturalDuration: (L, ctx) => Math.max(0.04, ctx.probe(L.src).duration - (L.in ?? 0)),
  build(L, ctx, { inputIndex: i, out, uid, focalExpr }) {
    const { w, h } = boxSize(L, ctx), D = L.duration, m = ctx.probe(L.src);
    const S0 = Math.max(0.04, m.duration - (L.in ?? 0));
    const policy = L.overflow ?? 'freeze';
    const args = [];
    if (policy === 'loop' && S0 < D) args.push('-stream_loop', '-1');
    if (L.in) args.push('-ss', n(L.in));
    args.push('-t', n(policy === 'loop' ? D : policy === 'fit-speed' ? S0 : Math.min(D, S0)), '-i', L.src);
    // Probe & normalise: constant fps (kills VFR), reset timestamps, SAR fix; autorotate is ffmpeg's default.
    const c = [`fps=${ctx.fps}`, 'setpts=PTS-STARTPTS'];
    if (m.sarFix) c.push('scale=iw*sar:ih');
    if (policy === 'fit-speed' && Math.abs(S0 - D) > 0.02) c.push(`setpts=PTS*${n(D / S0, 6)}`);
    if (policy === 'freeze' && S0 < D - 0.02) c.push(`tpad=stop_mode=clone:stop_duration=${n(D - S0)}`);
    c.push(`trim=duration=${n(D)}`, 'setpts=PTS-STARTPTS');
    const filters = [`[${i}:v]${c.join(',')}[${uid}n]`, ...fitFilters({ inL: `${uid}n`, outL: out, id: uid, w, h, mode: L.fit, fill: L.fitColor, focal: L.focal, focalExpr, blur: L.blur })];
    const wantAudio = m.hasAudio && L.audio?.enabled !== false && !L.audio?.src;
    return {
      inputs: [{ args, path: L.src }], filters, size: { w, h },
      ownAudio: wantAudio ? { index: i, duration: S0, overflow: L.audio?.overflow ?? { loop: 'loop', 'fit-speed': 'fit-speed' }[policy] ?? 'pad-silence' } : null,
    };
  },
});
