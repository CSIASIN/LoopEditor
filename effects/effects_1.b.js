// File: effects/effects_1.b.js
// Child b of effects_1: expand motion-templates into declarative LoopEditor SVG shape layers.
// Reuses js-engine/src/engine_1.c.js so visual styling matches web demos identically.
// NEVER writes FFmpeg filter strings.
//
// Called by: effects/effects_1.js
// Calls: js-engine/src/engine_1.c.js, src/shared_debug.js

import { engine_1_c } from '../js-engine/src/engine_1.c.js';
import { getDebugger } from '../src/shared_debug.js';

export function effects_1_b(spec, layerInput, ctx) {
  const log = getDebugger('effects_1_b');
  let opts = {};
  if (layerInput !== undefined && layerInput !== null) {
    opts = layerInput;
  }
  let width = 960;
  if (typeof opts.width === 'number') {
    width = opts.width;
  } else if (ctx && typeof ctx.width === 'number') {
    width = Math.round(ctx.width * 0.72);
  }
  let height = 540;
  if (typeof opts.height === 'number') {
    height = opts.height;
  } else if (ctx && typeof ctx.height === 'number') {
    height = Math.round(ctx.height * 0.46);
  }

  let sampleProgress = 0.85;
  if (typeof opts.sampleProgress === 'number') {
    sampleProgress = opts.sampleProgress;
  }
  if (spec.pack_slug === 'timers-counters' && typeof opts.sampleProgress !== 'number') {
    sampleProgress = 0.65;
  }

  const renderOpts = {
    width: width,
    height: height,
  };
  if (typeof opts.text === 'string' && opts.text !== '') {
    renderOpts.text = opts.text;
  }
  if (opts.params && typeof opts.params.text === 'string') {
    renderOpts.text = opts.params.text;
  }
  if (opts.params && typeof opts.params.primaryColor === 'string') {
    renderOpts.primaryColor = opts.params.primaryColor;
  }
  if (opts.params && typeof opts.params.accentColor === 'string') {
    renderOpts.accentColor = opts.params.accentColor;
  }

  log.enter({ catalogId: spec.catalog_id, width: width, height: height });
  const evaluated = engine_1_c(spec, sampleProgress, renderOpts);

  let posX = '50%';
  if (opts.x !== undefined) {
    posX = opts.x;
  }
  let posY = '50%';
  if (opts.y !== undefined) {
    posY = opts.y;
  }
  let anchor = spec.position || 'center';
  if (opts.anchor !== undefined) {
    anchor = opts.anchor;
  }
  let duration = spec.default_duration;
  if (opts.duration !== undefined) {
    duration = opts.duration;
  }
  let animation = { in: ['fade-in'], inDuration: 0.45 };
  if (opts.animation !== undefined) {
    animation = opts.animation;
  }

  const outLayer = {
    type: 'shape',
    shape: 'svg',
    svg: evaluated.svgMarkup,
    width: width,
    height: height,
    opacity: 1,
    fit: 'contain',
    x: posX,
    y: posY,
    anchor: anchor,
    start: opts.start,
    duration: duration,
    animation: animation,
  };
  if (opts.id !== undefined) {
    outLayer.id = opts.id;
  }
  if (opts.zIndex !== undefined) {
    outLayer.zIndex = opts.zIndex;
  }
  if (opts.position !== undefined) {
    outLayer.position = opts.position;
  }
  if (opts.margin !== undefined) {
    outLayer.margin = opts.margin;
  }

  log.exit({ svgLength: evaluated.svgMarkup.length });
  return [outLayer];
}
