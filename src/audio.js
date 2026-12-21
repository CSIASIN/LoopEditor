import { n } from './util.js';
import { stitchAudioChains } from './shared_audio_concat.js';

export const OVERFLOW = ['trim', 'loop', 'freeze', 'pad-silence', 'fit-speed'];
export const SR = 48000;

/** atempo only accepts 0.5..2 per stage, chain stages for other factors. */
export function atempoChain(f) {
  const out = [];
  while (f > 2) { out.push('atempo=2'); f /= 2; }
  while (f < 0.5) { out.push('atempo=0.5'); f /= 0.5; }
  out.push(`atempo=${n(f, 6)}`);
  return out;
}

/**
 * One audio layer -> one filter chain statement.
 *  srcDur: probed source length (after any -ss), D: target duration, start: placement on timeline
 *  a: { volume, fadeIn, fadeOut, overflow, duration }
 * `loop` expects the INPUT to carry -stream_loop -1 (the compiler does this).
 */
export function audioChain({ inL, outL, srcDur, D, start, a }) {
  const T = Math.min(a.duration ?? D, D);
  const c = [`aformat=sample_rates=${SR}:channel_layouts=stereo`, 'asetpts=PTS-STARTPTS'];
  const policy = a.overflow ?? 'pad-silence';
  if (policy === 'fit-speed' && srcDur > 0 && Math.abs(srcDur - T) > 0.01) c.push(...atempoChain(srcDur / T));
  if (policy === 'pad-silence' || policy === 'freeze') c.push(`apad=whole_dur=${n(T)}`);
  c.push(`atrim=0:${n(T)}`, 'asetpts=PTS-STARTPTS');
  if (a.volume !== undefined && a.volume !== 1) c.push(`volume=${typeof a.volume === 'number' ? n(a.volume) : a.volume}`);
  if (a.fadeIn) c.push(`afade=t=in:st=0:d=${n(a.fadeIn)}`);
  if (a.fadeOut) c.push(`afade=t=out:st=${n(Math.max(0, T - a.fadeOut))}:d=${n(a.fadeOut)}`);
  if (start > 0) c.push(`adelay=${Math.round(start * 1000)}:all=1`);
  return `[${inL}]${c.join(',')}[${outL}]`;
}

/** Silent bed so a scene always has an audio stream of exactly D seconds. */
export const silence = (outL, D) => `anullsrc=channel_layout=stereo:sample_rate=${SR}:d=${n(D)}[${outL}]`;

export function mix(labels, outL, { first = true } = {}) {
  if (labels.length === 1) return `[${labels[0]}]anull[${outL}]`;
  return `${labels.map((l) => `[${l}]`).join('')}amix=inputs=${labels.length}:duration=${first ? 'first' : 'longest'}:normalize=0:dropout_transition=0[${outL}]`;
}

/**
 * Global audio bus: scene audio + voice layers, ducked music, loudness normalisation.
 * globals: [{label, role, duck}]
 */
export function buildFinalAudio({ mainLabel, globals, loudnorm, uid = 'fa' }) {
  const st = [];
  const stitched = stitchAudioChains(globals, uid + 'ch');
  for (let i = 0; i < stitched.filters.length; i = i + 1) {
    st.push(stitched.filters[i]);
  }
  const activeGlobals = stitched.entries;
  const voices = activeGlobals.filter((g) => g.role !== 'music');
  const music = activeGlobals.filter((g) => g.role === 'music');
  let main = mainLabel;
  if (voices.length) { st.push(mix([main, ...voices.map((v) => v.label)], `${uid}main`)); main = `${uid}main`; }
  let bus = main;
  if (music.length) {
    const ducked = music.filter((m) => m.duck);
    const keys = ducked.map((_, i) => `${uid}key${i}`);
    if (ducked.length) { st.push(`[${main}]asplit=${1 + ducked.length}[${uid}m0]${keys.map((k) => `[${k}]`).join('')}`); main = `${uid}m0`; }
    const outs = music.map((m, i) => {
      const k = ducked.indexOf(m);
      if (k < 0) return m.label;
      const d = m.duck;
      st.push(`[${m.label}][${keys[k]}]sidechaincompress=threshold=${n(d.threshold)}:ratio=${n(d.ratio)}:attack=${n(d.attack)}:release=${n(d.release)}:makeup=1[${uid}d${i}]`);
      return `${uid}d${i}`;
    });
    st.push(mix([main, ...outs], `${uid}mix`));
    bus = `${uid}mix`;
  }
  if (loudnorm) st.push(`[${bus}]loudnorm=I=${n(loudnorm)}:TP=-1.5:LRA=11,aresample=${SR},aformat=sample_fmts=fltp:channel_layouts=stereo[aout]`);
  else st.push(`[${bus}]alimiter=limit=0.97[aout]`);
  return st;
}
