import { registerLayer } from './registry.js';
import { OVERFLOW } from '../audio.js';

/** Audio-only layer: voice-over, music, sfx. role: 'voice' | 'music' | 'sfx' (music is auto-ducked in the global pass). */
registerLayer({
  type: 'audio',
  kind: 'audio',
  validate(L, err) {
    if (!L.src) err('src', 'required');
    if (L.overflow && !OVERFLOW.includes(L.overflow)) err('overflow', OVERFLOW.join(' | '));
  },
  assets: (L) => [L.src],
  naturalDuration: (L, ctx) => Math.max(0.04, ctx.probe(L.src).duration - (L.in ?? 0)),
});
