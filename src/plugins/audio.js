import { registerLayer } from './registry.js';
import { OVERFLOW } from '../audio.js';
import { CROSSFADE_CURVES } from '../shared_audio_concat.js';

/** Audio-only layer: voice-over, music, sfx. role: 'voice' | 'music' | 'sfx' (music is auto-ducked in the global pass). */
registerLayer({
  type: 'audio',
  kind: 'audio',
  validate(L, err) {
    if (!L.src) err('src', 'required');
    if (L.overflow && !OVERFLOW.includes(L.overflow)) err('overflow', OVERFLOW.join(' | '));
    if (L.overlap !== undefined) {
      if (typeof L.overlap !== 'number' || L.overlap < 0) {
        err('overlap', 'number 0 or more (seconds)');
      } else if (L.overlap > 0 && !L.after) {
        err('overlap', 'requires "after" referencing an earlier audio layer');
      }
    }
    if (L.gap !== undefined && L.overlap !== undefined) {
      err('gap', 'cannot use "gap" and "overlap" together');
    }
    if (L.crossfade !== undefined && CROSSFADE_CURVES.includes(L.crossfade) === false) {
      err('crossfade', CROSSFADE_CURVES.join(' | '));
    }
  },
  assets: (L) => [L.src],
  naturalDuration: (L, ctx) => Math.max(0.04, ctx.probe(L.src).duration - (L.in ?? 0)),
});
