import { getLayer } from './plugins/index.js';

const r3 = (v) => Math.round(v * 1000) / 1000;

/**
 * Resolve every layer's start/duration and every scene's position on the master timeline.
 *   Total = Σ scene durations − Σ transition overlaps
 *   start(scene i) = end(scene i-1) − overlap(i)
 */
export function resolveTimeline(ir, ctx) {
  const defDur = ir.composition.defaults.duration;
  const nat = (L) => {
    const p = getLayer(L.type);
    const a = L.audio?.src && p.kind !== 'audio' ? Math.max(0.04, ctx.probe(L.audio.src).duration - (L.audio.in ?? 0)) : null;
    return p.naturalDuration?.(L, ctx) ?? a;
  };

  let cursor = 0, prev = null;
  const scenes = ir.scenes.map((sc, i) => {
    const layers = sc.layers.map((l) => ({ ...l })), byId = {};
    // pass 1: starts + known durations ("after: id" chains make a track-like sequence inside a scene)
    for (const L of layers) {
      let start = L.start ?? 0;
      if (L.after) {
        const ref = byId[L.after];
        if (!ref) throw new Error(`layer "${L.id}": after:"${L.after}" must reference an EARLIER layer in the same scene`);
        if (ref.duration == null) throw new Error(`layer "${L.id}": after:"${L.after}" needs that layer to have a known duration`);
        start = ref.start + ref.duration + (L.gap ?? 0);
      }
      L.start = r3(start);
      L.duration = L.duration === undefined || L.duration === 'auto' ? nat(L) : L.duration;
      if (L.duration != null) L.duration = r3(L.duration);
      byId[L.id] = L;
    }
    const known = layers.filter((l) => l.duration != null).map((l) => l.start + l.duration);
    const dur = r3(sc.duration !== 'auto' ? sc.duration : known.length ? Math.max(...known) : defDur);
    for (const L of layers) { L.duration = r3(Math.min(L.duration ?? dur - L.start, dur - L.start)); if (L.duration <= 0) throw new Error(`layer "${L.id}" starts at/after the end of its scene (${dur}s)`); }

    const overlap = sc.transition && prev ? sc.transition.duration : 0;
    if (overlap && overlap >= Math.min(dur, prev.duration)) throw new Error(`scene "${sc.id}": transition (${overlap}s) must be shorter than both adjacent scenes (${prev.duration}s, ${dur}s)`);
    const start = r3(cursor - overlap);
    const out = { id: sc.id, index: i, start, duration: dur, end: r3(start + dur), background: sc.background, transitionIn: overlap ? sc.transition : null, layers };
    cursor = out.end; prev = out;
    return out;
  });
  scenes.forEach((s, i) => { const next = scenes[i + 1]?.transitionIn?.duration ?? 0, inn = s.transitionIn?.duration ?? 0;
    if (inn + next > s.duration + 1e-6) throw new Error(`scene "${s.id}" (${s.duration}s) is too short for its in/out transitions (${inn}s + ${next}s)`); });

  const total = scenes.at(-1).end;
  const globals = ir.global.map((l) => {
    const L = { ...l }; L.start = r3(L.start ?? 0);
    const natural = nat(L);
    L.duration = L.duration === 'end' || (L.duration === undefined && getLayer(L.type).kind === 'audio' && L.audio?.role === 'music') ? total - L.start
      : L.duration === undefined || L.duration === 'auto' ? natural ?? total - L.start : L.duration;
    L.duration = r3(Math.min(L.duration, total - L.start));
    return L;
  });
  return { scenes, globals, total: r3(total), overlapSum: r3(scenes.reduce((a, s) => a + (s.transitionIn?.duration ?? 0), 0)) };
}
