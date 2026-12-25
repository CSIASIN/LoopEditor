// File: js-engine/src/engine_1.a.js
// Child a of engine_1: easing curves, seeded pseudo-random helper, and XML escaping.
//
// Called by: engine_1.js, engine_1.b.js, engine_1.c.js, engine_1.d.js
// Calls: Math, String, shared_debug.js

import { getDebugger } from './shared_debug.js';

// clamp01: keep a number between 0 and 1.
export function clamp01(value) {
  const num = Number(value);
  if (Number.isNaN(num)) {
    return 0;
  }
  if (num < 0) {
    return 0;
  }
  if (num > 1) {
    return 1;
  }
  return num;
}

// lerp: straight-line blend from start to end by progress.
export function lerp(start, end, progress) {
  return start + (end - start) * progress;
}

// round2: format a number cleanly to 2 decimal places.
export function round2(value) {
  // Step 1: round to hundredths for compact transform and SVG numbers.
  return Math.round(value * 100) / 100;
}

// escapeXml: escape unsafe characters before placing text inside SVG markup.
export function escapeXml(rawText) {
  let text = String(rawText);
  // Step 1: replace special XML characters one by one.
  text = text.replace(/&/g, '&amp;');
  text = text.replace(/</g, '&lt;');
  text = text.replace(/>/g, '&gt;');
  text = text.replace(/"/g, '&quot;');
  text = text.replace(/'/g, '&apos;');
  return text;
}

// seededRandom: deterministic number in [0, 1) from a seed and index.
export function seededRandom(seed, index) {
  // Step 1: combine seed and index with a sine wave hash so previews never flicker randomly.
  const raw = Math.sin(seed * 12.9898 + index * 78.233) * 43758.5453;
  return raw - Math.floor(raw);
}

// solveCubicBezier: evaluate a CSS cubic-bezier(x1, y1, x2, y2) curve.
function solveCubicBezier(x1, y1, x2, y2, progress) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  function sampleX(t) {
    return ((ax * t + bx) * t + cx) * t;
  }
  function sampleY(t) {
    return ((ay * t + by) * t + cy) * t;
  }

  let low = 0;
  let high = 1;
  let guess = progress;
  for (let i = 0; i < 32; i = i + 1) {
    const currentX = sampleX(guess);
    // Step 1: stop early once the curve matches the input progress closely.
    if (Math.abs(currentX - progress) < 0.00001) {
      break;
    }
    if (currentX < progress) {
      low = guess;
    } else {
      high = guess;
    }
    guess = (low + high) / 2;
  }
  return sampleY(guess);
}

// engine_1_a: evaluate any named easing function used by LoopEditor v2 specs.
export function engine_1_a(easingName, rawProgress, params) {
  const log = getDebugger('engine_1_a');
  const p = clamp01(rawProgress);
  let name = 'ease-out';
  if (typeof easingName === 'string' && easingName !== '') {
    name = easingName;
  }
  let extra = {};
  if (params !== undefined && params !== null) {
    extra = params;
  }

  let result = p;
  if (name === 'linear') {
    result = p;
  } else if (name === 'ease-in') {
    result = p * p;
  } else if (name === 'ease-out') {
    result = 1 - (1 - p) * (1 - p);
  } else if (name === 'ease-in-out') {
    if (p < 0.5) {
      result = 2 * p * p;
    } else {
      result = 1 - Math.pow(-2 * p + 2, 2) / 2;
    }
  } else if (name === 'ease') {
    result = solveCubicBezier(0.25, 0.1, 0.25, 1.0, p);
  } else if (name === 'overshoot') {
    let overshoot = 1.70158;
    if (typeof extra.overshoot_amount === 'number') {
      overshoot = extra.overshoot_amount;
    }
    const c3 = overshoot + 1;
    // Step 2: compute back-out overshoot curve.
    result = 1 + c3 * Math.pow(p - 1, 3) + overshoot * Math.pow(p - 1, 2);
  } else if (name === 'bounce') {
    const n1 = 7.5625;
    const d1 = 2.75;
    if (p < 1 / d1) {
      result = n1 * p * p;
    } else if (p < 2 / d1) {
      const shifted = p - 1.5 / d1;
      result = n1 * shifted * shifted + 0.75;
    } else if (p < 2.5 / d1) {
      const shifted = p - 2.25 / d1;
      result = n1 * shifted * shifted + 0.9375;
    } else {
      const shifted = p - 2.625 / d1;
      result = n1 * shifted * shifted + 0.984375;
    }
  } else if (name === 'elastic') {
    if (p === 0) {
      result = 0;
    } else if (p === 1) {
      result = 1;
    } else {
      const c4 = (2 * Math.PI) / 3;
      result = Math.pow(2, -10 * p) * Math.sin((p * 10 - 0.75) * c4) + 1;
    }
  } else if (name === 'cosine-wave') {
    let freq = 1;
    if (typeof extra.frequency_hz === 'number') {
      freq = extra.frequency_hz;
    }
    result = 0.5 - 0.5 * Math.cos(p * Math.PI * 2 * freq);
  } else if (name === 'wiggle') {
    let freq = 3;
    if (typeof extra.frequency_hz === 'number') {
      freq = extra.frequency_hz;
    }
    let seed = 1;
    if (typeof extra.seed === 'number') {
      seed = extra.seed;
    }
    result = Math.sin(p * Math.PI * 2 * freq + seed * 0.13);
  } else if (name === 'flicker') {
    let steps = 8;
    if (typeof extra.flicker_steps === 'number') {
      steps = extra.flicker_steps;
    }
    let seed = 42;
    if (typeof extra.seed === 'number') {
      seed = extra.seed;
    }
    const bucket = Math.floor(p * steps);
    if (p >= 0.85) {
      result = 1;
    } else {
      result = 0.2 + 0.8 * seededRandom(seed, bucket);
    }
  } else if (name === 'step-decode') {
    result = p;
  } else if (name.startsWith('cubic-bezier(') && name.endsWith(')')) {
    // Step 3: cut out the four comma-separated numbers inside cubic-bezier(...).
    const inner = name.slice(13, name.length - 1);
    const parts = inner.split(',');
    if (parts.length === 4) {
      const x1 = Number(parts[0]);
      const y1 = Number(parts[1]);
      const x2 = Number(parts[2]);
      const y2 = Number(parts[3]);
      result = solveCubicBezier(x1, y1, x2, y2, p);
    }
  } else {
    log.warn('unknown easing fallback to linear', { easingName: name });
    result = p;
  }

  return result;
}
