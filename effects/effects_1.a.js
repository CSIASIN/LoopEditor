// File: effects/effects_1.a.js
// Child a of effects_1: expand animation-presets into declarative LoopEditor transitions,
// keyframes, or filter objects. NEVER writes FFmpeg filter strings.
//
// Called by: effects/effects_1.js
// Calls: src/shared_debug.js

import { getDebugger } from '../src/shared_debug.js';

function mapToLoopEditorEase(rawEase) {
  if (rawEase === 'linear' || rawEase === 'ease' || rawEase === 'ease-in' || rawEase === 'ease-out' || rawEase === 'ease-in-out') {
    return rawEase;
  }
  if (typeof rawEase === 'string' && rawEase.startsWith('cubic-bezier(')) {
    return rawEase;
  }
  if (rawEase === 'overshoot') {
    return 'cubic-bezier(0.34,1.56,0.64,1)';
  }
  if (rawEase === 'bounce') {
    return 'ease-out';
  }
  return 'ease-out';
}

export function effects_1_a_transition(spec, options) {
  const log = getDebugger('effects_1_a_transition');
  const mp = spec.math_parameters;
  let opts = {};
  if (options !== undefined && options !== null) {
    opts = options;
  }
  let duration = spec.default_duration || 0.7;
  if (typeof opts.duration === 'number' && opts.duration > 0) {
    duration = opts.duration;
  }
  log.enter({ catalogId: spec.catalog_id, duration: duration });

  let xfadeType = 'fade';
  if (mp && typeof mp.xfade_type === 'string' && mp.xfade_type !== '') {
    xfadeType = mp.xfade_type;
  }
  const result = {
    type: xfadeType,
    duration: duration,
  };
  log.exit(result);
  return result;
}

export function effects_1_a_keyframes(spec, durationSec) {
  const log = getDebugger('effects_1_a_keyframes');
  const mp = spec.math_parameters;
  const d = durationSec || spec.default_duration || 1.6;
  const ease = mapToLoopEditorEase(mp.easing);
  log.enter({ catalogId: spec.catalog_id, presetKind: mp.preset_kind });

  const keyframes = {};
  if (mp.preset_kind === 'motion' && mp.motion_mode === 'bounce-in') {
    keyframes.y = [
      { t: 0, v: '38%', ease: 'ease-out' },
      { t: Number((d * 0.45).toFixed(2)), v: '52%', ease: 'ease-in-out' },
      { t: Number((d * 0.7).toFixed(2)), v: '48%', ease: 'ease-out' },
      { t: d, v: '50%' },
    ];
    keyframes.scale = [
      { t: 0, v: 0.65, ease: 'ease-out' },
      { t: Number((d * 0.5).toFixed(2)), v: 1.06, ease: 'ease-in-out' },
      { t: d, v: 1.0 },
    ];
    keyframes.opacity = [
      { t: 0, v: 0, ease: 'ease-out' },
      { t: Number((d * 0.25).toFixed(2)), v: 1 },
    ];
  } else if (mp.motion_mode === 'overshoot-rotate-scale') {
    keyframes.rotation = [
      { t: 0, v: -28, ease: ease },
      { t: d, v: 0 },
    ];
    keyframes.scale = [
      { t: 0, v: 0.45, ease: ease },
      { t: d, v: 1.0 },
    ];
    keyframes.opacity = [
      { t: 0, v: 0, ease: 'ease-out' },
      { t: Number((d * 0.3).toFixed(2)), v: 1 },
    ];
  } else if (mp.motion_mode === 'cosine-position') {
    keyframes.x = [
      { t: 0, v: '46%', ease: 'ease-in-out' },
      { t: Number((d * 0.5).toFixed(2)), v: '54%', ease: 'ease-in-out' },
      { t: d, v: '46%' },
    ];
  } else if (mp.motion_mode === 'wiggle-scale-xy') {
    keyframes.scale = [
      { t: 0, v: 0.92, ease: 'ease-in-out' },
      { t: Number((d * 0.5).toFixed(2)), v: 1.12, ease: 'ease-in-out' },
      { t: d, v: 0.92 },
    ];
  } else if (mp.preset_kind === 'motion-3d' || mp.preset_kind === 'text-3d') {
    keyframes.scale = [
      { t: 0, v: 0.72, ease: ease },
      { t: d, v: 1.0 },
    ];
    keyframes.opacity = [
      { t: 0, v: 0, ease: 'ease-out' },
      { t: Number((d * 0.35).toFixed(2)), v: 1 },
    ];
  } else {
    keyframes.opacity = [
      { t: 0, v: 0.05, ease: ease },
      { t: Number((d * 0.45).toFixed(2)), v: 1.0 },
    ];
    keyframes.scale = [
      { t: 0, v: 0.9, ease: ease },
      { t: d, v: 1.0 },
    ];
  }

  log.exit({ propCount: Object.keys(keyframes).length });
  return keyframes;
}
