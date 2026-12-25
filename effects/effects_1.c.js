// File: effects/effects_1.c.js
// Child c of effects_1: expand visual-assets into declarative LoopEditor SVG shape layers.
// Reuses js-engine/src/engine_1.d.js so web demos and MP4 renders match cleanly.
// NEVER writes FFmpeg filter strings.
//
// Called by: effects/effects_1.js
// Calls: js-engine/src/engine_1.d.js, src/shared_debug.js

import { engine_1_d } from '../js-engine/src/engine_1.d.js';
import { getDebugger } from '../src/shared_debug.js';

function sanitizeBlendForLoopEditor(blendMode) {
  if (blendMode === 'screen' || blendMode === 'multiply' || blendMode === 'overlay' || blendMode === 'softlight' || blendMode === 'addition' || blendMode === 'lighten' || blendMode === 'darken') {
    return blendMode;
  }
  return 'normal';
}

export function effects_1_c(spec, layerInput, ctx) {
  const log = getDebugger('effects_1_c');
  let opts = {};
  if (layerInput !== undefined && layerInput !== null) {
    opts = layerInput;
  }

  let isFullFrame = false;
  if (spec.pack_slug === 'backgrounds-2' || spec.pack_slug === 'animated-textures' || spec.pack_slug === 'overlays') {
    isFullFrame = true;
  }

  let width = 420;
  let height = 420;
  if (isFullFrame) {
    width = 1280;
    height = 720;
    if (ctx && typeof ctx.width === 'number') {
      width = ctx.width;
    }
    if (ctx && typeof ctx.height === 'number') {
      height = ctx.height;
    }
  }
  if (typeof opts.width === 'number') {
    width = opts.width;
  }
  if (typeof opts.height === 'number') {
    height = opts.height;
  }

  let sampleProgress = 0.5;
  if (typeof opts.sampleProgress === 'number') {
    sampleProgress = opts.sampleProgress;
  }

  log.enter({ catalogId: spec.catalog_id, width: width, height: height, isFullFrame: isFullFrame });
  const evaluated = engine_1_d(spec, sampleProgress, { width: width, height: height });

  let blend = 'normal';
  if (spec.asset_spec && typeof spec.asset_spec.blend_mode === 'string') {
    blend = sanitizeBlendForLoopEditor(spec.asset_spec.blend_mode);
  }
  if (typeof opts.blend === 'string') {
    blend = sanitizeBlendForLoopEditor(opts.blend);
  }

  let opacity = 1;
  if (typeof opts.opacity === 'number') {
    opacity = opts.opacity;
  } else if (spec.pack_slug === 'overlays') {
    opacity = 0.55;
  }

  let fitMode = 'contain';
  if (isFullFrame) {
    fitMode = 'cover';
  }
  let posX = '50%';
  if (opts.x !== undefined) {
    posX = opts.x;
  }
  let posY = '50%';
  if (opts.y !== undefined) {
    posY = opts.y;
  }
  let anchor = 'center';
  if (opts.anchor !== undefined) {
    anchor = opts.anchor;
  }
  let duration = spec.default_duration;
  if (opts.duration !== undefined) {
    duration = opts.duration;
  }
  let animation = undefined;
  if (opts.animation !== undefined) {
    animation = opts.animation;
  }

  const outLayer = {
    type: 'shape',
    shape: 'svg',
    svg: evaluated.svgMarkup,
    width: width,
    height: height,
    fit: fitMode,
    blend: blend,
    opacity: opacity,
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
  if (opts.keyframes !== undefined) {
    outLayer.keyframes = opts.keyframes;
  }

  log.exit({ blend: blend, svgLength: evaluated.svgMarkup.length });
  return [outLayer];
}
