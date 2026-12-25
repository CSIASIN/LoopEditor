// File: effects/effects_1.js
// LoopEditor effects plugin loader & expander.
// Reads the canonical pilot catalog (catalog/pilot/pilot-effects.json) and expands
// declarative { type: 'effect', catalogId }, layer.effect, and scene.effectTransition
// into standard LoopEditor IR layers and transitions.
// Rule: NEVER write FFmpeg filter strings here.
//
// Called by: src/schema.js, src/index.js, catalog/scripts/audit_catalog_1.js, test/catalog.test.js
// Calls: effects/effects_1.a.js, effects/effects_1.b.js, effects/effects_1.c.js, src/shared_debug.js

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { effects_1_a_transition, effects_1_a_keyframes } from './effects_1.a.js';
import { effects_1_b } from './effects_1.b.js';
import { effects_1_c } from './effects_1.c.js';
import { getDebugger } from '../src/shared_debug.js';

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_PILOT_PATH = path.resolve(THIS_DIR, '..', 'catalog', 'pilot', 'pilot-effects.json');

let cachedCatalog = null;
let cachedIndex = null;

export function loadEffectCatalog(customPath) {
  const log = getDebugger('loadEffectCatalog');
  let targetPath = DEFAULT_PILOT_PATH;
  if (typeof customPath === 'string' && customPath !== '') {
    targetPath = customPath;
  }
  if (customPath === undefined && cachedCatalog !== null) {
    return cachedCatalog;
  }
  log.enter({ targetPath: targetPath });
  // Step 1: read pilot catalog JSON from disk.
  const raw = fs.readFileSync(targetPath, 'utf8');
  const parsed = JSON.parse(raw);
  const index = new Map();
  for (let i = 0; i < parsed.items.length; i = i + 1) {
    const item = parsed.items[i];
    index.set(item.catalog_id, item);
  }
  if (customPath === undefined) {
    cachedCatalog = parsed;
    cachedIndex = index;
  }
  log.exit({ itemCount: parsed.items.length });
  return parsed;
}

export function getEffectById(catalogId) {
  if (cachedIndex === null) {
    loadEffectCatalog();
  }
  const found = cachedIndex.get(catalogId);
  if (found === undefined) {
    return null;
  }
  return found;
}

export function listEffects(filters) {
  const catalog = loadEffectCatalog();
  if (filters === undefined || filters === null) {
    return catalog.items.slice();
  }
  const out = [];
  for (let i = 0; i < catalog.items.length; i = i + 1) {
    const item = catalog.items[i];
    if (filters.categoryGroup !== undefined && item.category_group !== filters.categoryGroup) {
      continue;
    }
    if (filters.packSlug !== undefined && item.pack_slug !== filters.packSlug) {
      continue;
    }
    out.push(item);
  }
  return out;
}

export function expandSceneEffectTransition(effectTransition, errFn) {
  const log = getDebugger('expandSceneEffectTransition');
  if (effectTransition === undefined || effectTransition === null) {
    return null;
  }
  const catalogId = effectTransition.catalogId;
  log.enter({ catalogId: catalogId });
  const spec = getEffectById(catalogId);
  if (spec === null) {
    if (typeof errFn === 'function') {
      errFn('effectTransition.catalogId', 'unknown effect catalogId "' + String(catalogId) + '"');
    }
    return null;
  }
  if (spec.pack_slug !== 'filmmakers-transitions' && spec.pack_slug !== '2d-special-effects' && spec.pack_slug !== 'hand-drawn-stuff') {
    if (typeof errFn === 'function') {
      errFn('effectTransition.catalogId', 'effect "' + catalogId + '" is not a transition pack');
    }
    return null;
  }
  if (spec.category_group === 'animation-presets') {
    const expanded = effects_1_a_transition(spec, effectTransition);
    log.exit(expanded);
    return expanded;
  }
  let duration = 0.7;
  if (typeof effectTransition.duration === 'number' && effectTransition.duration > 0) {
    duration = effectTransition.duration;
  }
  const fallback = { type: 'fade', duration: duration };
  log.exit(fallback);
  return fallback;
}

export function applyLayerEffectPreset(rawLayer, errFn) {
  const log = getDebugger('applyLayerEffectPreset');
  if (rawLayer.effect === undefined || rawLayer.effect === null) {
    return rawLayer;
  }
  const catalogId = rawLayer.effect.catalogId;
  log.enter({ catalogId: catalogId });
  const spec = getEffectById(catalogId);
  if (spec === null) {
    if (typeof errFn === 'function') {
      errFn('effect.catalogId', 'unknown effect catalogId "' + String(catalogId) + '"');
    }
    return rawLayer;
  }
  const copy = Object.assign({}, rawLayer);
  delete copy.effect;
  if (spec.category_group === 'animation-presets') {
  let duration = spec.default_duration;
  if (typeof rawLayer.effect.duration === 'number') {
    duration = rawLayer.effect.duration;
  }
    const generatedKeyframes = effects_1_a_keyframes(spec, duration);
    if (copy.keyframes === undefined) {
      copy.keyframes = generatedKeyframes;
    } else {
      copy.keyframes = Object.assign({}, generatedKeyframes, copy.keyframes);
    }
  }
  log.exit({ catalogId: catalogId });
  return copy;
}

export function expandEffectLayer(rawLayer, ctx, errFn) {
  const log = getDebugger('expandEffectLayer');
  const catalogId = rawLayer.catalogId;
  log.enter({ catalogId: catalogId });
  const spec = getEffectById(catalogId);
  if (spec === null) {
    if (typeof errFn === 'function') {
      errFn('catalogId', 'unknown effect catalogId "' + String(catalogId) + '"');
    }
    return [];
  }
  if (spec.category_group === 'motion-templates') {
    const layers = effects_1_b(spec, rawLayer, ctx);
    log.exit({ expandedCount: layers.length });
    return layers;
  } else if (spec.category_group === 'visual-assets') {
    const layers = effects_1_c(spec, rawLayer, ctx);
    log.exit({ expandedCount: layers.length });
    return layers;
  } else {
    // animation-presets placed as a standalone effect layer render a visual preview card with keyframes.
    let duration = spec.default_duration;
    if (typeof rawLayer.duration === 'number') {
      duration = rawLayer.duration;
    }
    let labelText = spec.display_name;
    if (typeof rawLayer.text === 'string') {
      labelText = rawLayer.text;
    }
    let textSize = 52;
    if (typeof rawLayer.size === 'number') {
      textSize = rawLayer.size;
    }
    let textColor = '#ffffff';
    if (typeof rawLayer.color === 'string') {
      textColor = rawLayer.color;
    }
    const textLayer = {
      type: 'text',
      text: labelText,
      size: textSize,
      color: textColor,
      duration: duration,
      keyframes: effects_1_a_keyframes(spec, duration),
    };
    if (rawLayer.id !== undefined) {
      textLayer.id = rawLayer.id;
    }
    if (rawLayer.x !== undefined) {
      textLayer.x = rawLayer.x;
    }
    if (rawLayer.y !== undefined) {
      textLayer.y = rawLayer.y;
    }
    if (rawLayer.start !== undefined) {
      textLayer.start = rawLayer.start;
    }
    log.exit({ expandedCount: 1 });
    return [textLayer];
  }
}
