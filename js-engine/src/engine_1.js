// File: js-engine/src/engine_1.js
// Main entry point for the standalone zero-dependency LoopEditor JS Animation Engine.
// Supports all 3 category groups: animation-presets, motion-templates, visual-assets.
//
// Called by: js-engine/demos/*.html, js-engine/test/engine.test.js, catalog/scripts/audit_catalog_1.js, effects/effects_1.b.js, effects/effects_1.c.js
// Calls: engine_1.a.js, engine_1.b.js, engine_1.c.js, engine_1.d.js, shared_debug.js

import { engine_1_a, clamp01 } from './engine_1.a.js';
import { engine_1_b } from './engine_1.b.js';
import { engine_1_c } from './engine_1.c.js';
import { engine_1_d } from './engine_1.d.js';
import { getDebugger, configureDebug } from './shared_debug.js';

export { configureDebug, engine_1_a };

// engine_1_evaluate: evaluate any canonical effect spec at progress in [0, 1].
export function engine_1_evaluate(effectSpec, rawProgress, options) {
  const log = getDebugger('engine_1_evaluate');
  if (effectSpec === undefined || effectSpec === null) {
    throw new Error('engine_1_evaluate requires an effectSpec object');
  }
  const p = clamp01(rawProgress);
  log.enter({ catalogId: effectSpec.catalog_id, group: effectSpec.category_group, progress: p });

  let result = null;
  if (effectSpec.category_group === 'animation-presets') {
    result = engine_1_b(effectSpec, p, options);
  } else if (effectSpec.category_group === 'motion-templates') {
    result = engine_1_c(effectSpec, p, options);
  } else if (effectSpec.category_group === 'visual-assets') {
    result = engine_1_d(effectSpec, p, options);
  } else {
    throw new Error('Unsupported category_group: ' + String(effectSpec.category_group));
  }

  // Hard 3D backface visibility guarantee across all groups.
  if (effectSpec.is_3d === true && effectSpec.has_backside_color !== true) {
    result.backfaceVisibility = 'hidden';
    result.transformStyle = 'preserve-3d';
  }

  log.exit({ catalogId: effectSpec.catalog_id, backfaceVisibility: result.backfaceVisibility });
  return result;
}

// engine_1_render_svg: convenience helper returning only the SVG markup string.
export function engine_1_render_svg(effectSpec, rawProgress, options) {
  const state = engine_1_evaluate(effectSpec, rawProgress, options);
  return state.svgMarkup;
}

// engine_1_mount: mount and animate any canonical effect spec inside a browser DOM element.
export function engine_1_mount(containerElement, effectSpec, options) {
  const log = getDebugger('engine_1_mount');
  if (containerElement === undefined || containerElement === null) {
    throw new Error('engine_1_mount requires a DOM container element');
  }
  let opts = {};
  if (options !== undefined && options !== null) {
    opts = options;
  }
  let durationSec = effectSpec.default_duration || 2.0;
  if (typeof opts.duration === 'number' && opts.duration > 0) {
    durationSec = opts.duration;
  }
  let loop = true;
  if (typeof opts.loop === 'boolean') {
    loop = opts.loop;
  }
  let playing = true;
  if (typeof opts.autoPlay === 'boolean') {
    playing = opts.autoPlay;
  }
  let progress = 0;
  if (typeof opts.initialProgress === 'number') {
    progress = clamp01(opts.initialProgress);
  }

  log.enter({ catalogId: effectSpec.catalog_id, durationSec: durationSec, loop: loop });

  const inner = containerElement.ownerDocument.createElement('div');
  inner.style.width = '100%';
  inner.style.height = '100%';
  inner.style.display = 'flex';
  inner.style.alignItems = 'center';
  inner.style.justifyContent = 'center';
  containerElement.innerHTML = '';
  containerElement.appendChild(inner);

  function renderFrame(p) {
    const state = engine_1_evaluate(effectSpec, p, opts);
    inner.innerHTML = state.svgMarkup;
    const svg = inner.querySelector('svg');
    if (svg !== null) {
      svg.style.maxWidth = '100%';
      svg.style.maxHeight = '100%';
      svg.style.display = 'block';
    }
    if (effectSpec.category_group === 'animation-presets' || effectSpec.is_3d === true) {
      inner.style.transform = state.cssTransform;
      inner.style.transformStyle = state.transformStyle;
      inner.style.backfaceVisibility = state.backfaceVisibility;
      inner.style.webkitBackfaceVisibility = state.backfaceVisibility;
      inner.style.opacity = String(state.opacity);
      inner.style.filter = state.filter;
    } else {
      inner.style.transform = 'none';
      inner.style.opacity = '1';
      inner.style.filter = 'none';
    }
    if (typeof opts.onFrame === 'function') {
      opts.onFrame(state);
    }
    return state;
  }

  let rafId = null;
  let lastTs = null;
  let destroyed = false;

  function tick(ts) {
    if (destroyed === true || playing === false) {
      return;
    }
    if (lastTs === null) {
      lastTs = ts;
    }
    const deltaSec = (ts - lastTs) / 1000;
    lastTs = ts;
    progress = progress + deltaSec / durationSec;
    if (progress >= 1) {
      if (loop === true) {
        progress = progress % 1;
      } else {
        progress = 1;
        playing = false;
      }
    }
    renderFrame(progress);
    if (playing === true) {
      rafId = requestAnimationFrame(tick);
    }
  }

  renderFrame(progress);
  if (playing === true && typeof requestAnimationFrame === 'function') {
    rafId = requestAnimationFrame(tick);
  }

  log.exit({ mounted: true });
  return {
    setProgress: function (value) {
      progress = clamp01(value);
      return renderFrame(progress);
    },
    play: function () {
      if (playing === false) {
        playing = true;
        lastTs = null;
        if (typeof requestAnimationFrame === 'function') {
          rafId = requestAnimationFrame(tick);
        }
      }
    },
    pause: function () {
      playing = false;
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    },
    destroy: function () {
      destroyed = true;
      playing = false;
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      containerElement.innerHTML = '';
    },
  };
}
