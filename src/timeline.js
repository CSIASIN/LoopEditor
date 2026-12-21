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

  let total = scenes.at(-1).end;
  const globalById = {};
  const referencedByAfter = new Set();
  for (let i = 0; i < ir.global.length; i = i + 1) {
    if (ir.global[i].after) {
      referencedByAfter.add(ir.global[i].after);
    }
  }

  const globals = [];
  let maxChainedEnd = 0;
  let hasChainedGlobal = false;

  for (let i = 0; i < ir.global.length; i = i + 1) {
    const L = Object.assign({}, ir.global[i]);
    const isChained = Boolean(L.after) || referencedByAfter.has(L.id);
    const natural = nat(L);

    if (L.duration === 'end') {
      L.duration = total - r3(L.start ?? 0);
    } else if (L.duration === undefined && getLayer(L.type).kind === 'audio' && L.audio && L.audio.role === 'music' && isChained === false) {
      L.duration = total - r3(L.start ?? 0);
    } else if (L.duration === undefined || L.duration === 'auto') {
      if (natural !== null && natural !== undefined) {
        L.duration = natural;
      } else {
        L.duration = total - r3(L.start ?? 0);
      }
    }
    L.duration = r3(L.duration);

    let start = L.start ?? 0;
    if (L.after) {
      hasChainedGlobal = true;
      const ref = globalById[L.after];
      if (!ref) {
        throw new Error('global layer "' + L.id + '": after:"' + L.after + '" must reference an EARLIER global layer');
      }
      if (ref.duration == null) {
        throw new Error('global layer "' + L.id + '": after:"' + L.after + '" needs that layer to have a known duration');
      }
      if (L.overlap && L.overlap > 0) {
        const minLen = Math.min(ref.duration, L.duration);
        if (L.overlap >= minLen) {
          throw new Error('global layer "' + L.id + '": overlap (' + L.overlap + 's) must be shorter than both clip durations (' + ref.duration + 's, ' + L.duration + 's)');
        }
        start = ref.start + ref.duration - L.overlap;
      } else {
        start = ref.start + ref.duration + (L.gap ?? 0);
      }
    }
    L.start = r3(start);
    if (isChained === true) {
      const end = r3(L.start + L.duration);
      if (end > maxChainedEnd) {
        maxChainedEnd = end;
      }
    }
    globalById[L.id] = L;
    globals.push(L);
  }

  // When a single auto-duration scene carries chained global audio (e.g. audio-concat), expand the scene and total length to fit the full audio chain.
  if (hasChainedGlobal === true && maxChainedEnd > total && ir.scenes.length === 1 && ir.scenes[0].duration === 'auto') {
    const oldDur = scenes[0].duration;
    scenes[0].duration = r3(maxChainedEnd);
    scenes[0].end = r3(scenes[0].start + scenes[0].duration);
    for (let i = 0; i < scenes[0].layers.length; i = i + 1) {
      const sl = scenes[0].layers[i];
      if (sl.duration === oldDur) {
        sl.duration = scenes[0].duration;
      }
    }
    total = scenes[0].end;
  }

  for (let i = 0; i < globals.length; i = i + 1) {
    const L = globals[i];
    const remaining = r3(total - L.start);
    if (L.duration > remaining) {
      L.duration = remaining;
    }
  }
  return { scenes, globals, total: r3(total), overlapSum: r3(scenes.reduce((a, s) => a + (s.transitionIn?.duration ?? 0), 0)) };
}
