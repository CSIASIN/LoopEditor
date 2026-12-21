// File: shared_exports.js
// Called by: schema.js (validateExports, applyLayerOverrides), cli_1.js (selectExports, resolveExportOutputPath),
//            composition.js (renderExports), index.js (public exports).
// Calls: shared_watermark.js (computeAspectRatioLabel), units.js (SAFE_ZONES), util.js (isObj), shared_debug.js.
//
// Multi-target export helpers:
//   - validate "exports" array (name, ratio, size, safeZone, profile, out)
//   - select targets by name list or "all"
//   - apply per-layer "overrides" (orientation < computed ratio < explicit ratio < exportName)
//   - derive output filenames such as out/promo-portrait.mp4
// See docs/EXPORT_AND_WATERMARK.md for the full design.

import path from 'node:path';
import { computeAspectRatioLabel } from './shared_watermark.js';
import { SAFE_ZONES } from './units.js';
import { isObj } from './util.js';
import { getDebugger } from './shared_debug.js';

const NAME_PATTERN = /^[a-zA-Z0-9_-]+$/;
const RATIO_PATTERN = /^(\d+):(\d+)$/;
const SIZE_PATTERN = /^(\d+)x(\d+)$/;

// exports_a: check if a ratio string like "9:16" has two positive numbers.
function exports_a(ratioText) {
  if (typeof ratioText !== 'string') {
    return false;
  }
  const match = RATIO_PATTERN.exec(ratioText.trim());
  if (match === null) {
    return false;
  }
  const first = Number(match[1]);
  const second = Number(match[2]);
  if (first > 0 && second > 0) {
    return true;
  }
  return false;
}

// exports_b: check if a size string like "1080x1920" has two positive numbers.
function exports_b(sizeText) {
  if (typeof sizeText !== 'string') {
    return false;
  }
  const match = SIZE_PATTERN.exec(sizeText.trim());
  if (match === null) {
    return false;
  }
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (width > 0 && height > 0) {
    return true;
  }
  return false;
}

/**
 * Validate doc.exports. Reports every problem via err('exports[i].<field>', message).
 */
export function validateExports(rawExports, err) {
  const log = getDebugger('validateExports');
  if (Array.isArray(rawExports) === false) {
    err('exports', 'must be an array of export target objects');
    return;
  }
  const seenNames = new Set();
  for (let i = 0; i < rawExports.length; i = i + 1) {
    const target = rawExports[i];
    const prefix = 'exports[' + i + ']';
    if (isObj(target) === false) {
      err(prefix, 'must be an object');
      continue;
    }
    if (typeof target.name !== 'string' || target.name.trim() === '') {
      err(prefix + '.name', 'non-empty name required');
    } else if (NAME_PATTERN.test(target.name) === false) {
      err(prefix + '.name', 'only letters, digits, "-" and "_" allowed');
    } else if (seenNames.has(target.name) === true) {
      err(prefix + '.name', 'duplicate export name "' + target.name + '"');
    } else {
      // Step 1: record this export name so duplicates are caught.
      seenNames.add(target.name);
    }
    if (target.ratio !== undefined && exports_a(target.ratio) === false) {
      err(prefix + '.ratio', 'must look like "16:9" or "9:16" with positive numbers');
    }
    if (target.size !== undefined && exports_b(target.size) === false) {
      err(prefix + '.size', 'must look like "1920x1080" with positive numbers');
    }
    if (target.safeZone !== undefined) {
      if (typeof target.safeZone === 'string' && SAFE_ZONES[target.safeZone] === undefined) {
        // Step 2: list all valid safeZone names.
        err(prefix + '.safeZone', 'one of ' + Object.keys(SAFE_ZONES).join(', '));
      } else if (typeof target.safeZone !== 'string' && isObj(target.safeZone) === false) {
        err(prefix + '.safeZone', 'string name or { top, bottom, left, right } object');
      }
    }
  }
  log.exit({ count: rawExports.length });
}

/**
 * Select export target objects from doc.exports using "all" or a comma-separated name list (e.g. "youtube,shorts").
 */
export function selectExports(doc, exportSpec) {
  const log = getDebugger('selectExports');
  const allExports = doc.exports;
  if (Array.isArray(allExports) === false || allExports.length === 0) {
    throw new Error('Project has no "exports" list defined.');
  }
  const spec = String(exportSpec).trim();
  if (spec === '' || spec === 'all') {
    log.exit({ selected: allExports.length, spec: 'all' });
    return allExports.slice();
  }

  // Step 1: split comma-separated names and trim whitespace around each.
  const parts = spec.split(',');
  const wanted = [];
  for (let i = 0; i < parts.length; i = i + 1) {
    const clean = parts[i].trim();
    if (clean !== '') {
      wanted.push(clean);
    }
  }
  const availableNames = [];
  for (let i = 0; i < allExports.length; i = i + 1) {
    availableNames.push(allExports[i].name);
  }

  const chosen = [];
  for (let i = 0; i < wanted.length; i = i + 1) {
    const name = wanted[i];
    let found = null;
    for (let j = 0; j < allExports.length; j = j + 1) {
      if (allExports[j].name === name) {
        found = allExports[j];
        break;
      }
    }
    if (found === null) {
      throw new Error('Unknown export target "' + name + '". Available: ' + availableNames.join(', '));
    }
    chosen.push(found);
  }
  log.exit({ selected: chosen.length, spec: spec });
  return chosen;
}

/**
 * Apply matching layer.overrides entries onto a copy of rawLayer (never mutates rawLayer).
 * Specificity order (lowest -> highest): orientation ('portrait'|'landscape'|'square'),
 * computed W:H ratio, explicit context.ratio, context.exportName.
 */
export function applyLayerOverrides(rawLayer, context) {
  const log = getDebugger('applyLayerOverrides');
  if (isObj(rawLayer) === false) {
    return rawLayer;
  }
  // Step 1: shallow-copy the layer and remove "overrides" so downstream code stays clean.
  const merged = Object.assign({}, rawLayer);
  const overrides = rawLayer.overrides;
  delete merged.overrides;

  if (isObj(overrides) === false || context === undefined) {
    return merged;
  }

  const keysInOrder = [];
  if (context.width > 0 && context.height > 0) {
    let orientation = 'square';
    if (context.height > context.width) {
      orientation = 'portrait';
    } else if (context.width > context.height) {
      orientation = 'landscape';
    }
    keysInOrder.push(orientation);

    const computedRatio = computeAspectRatioLabel(context.width, context.height);
    if (keysInOrder.includes(computedRatio) === false) {
      keysInOrder.push(computedRatio);
    }
  }
  if (context.ratio && keysInOrder.includes(context.ratio) === false) {
    keysInOrder.push(context.ratio);
  }
  if (context.exportName && keysInOrder.includes(context.exportName) === false) {
    keysInOrder.push(context.exportName);
  }

  for (let i = 0; i < keysInOrder.length; i = i + 1) {
    const key = keysInOrder[i];
    if (isObj(overrides[key])) {
      log.trace('applying layer override', { key: key, layerType: rawLayer.type });
      // Step 2: layer matching override fields on top of merged (more specific keys run later and win).
      Object.assign(merged, overrides[key]);
    }
  }
  return merged;
}

/**
 * Derive the output path for an export target.
 * Uses exportTarget.out if set; otherwise inserts "-<name>" before the file extension.
 */
export function resolveExportOutputPath(baseOutPath, exportTarget) {
  if (exportTarget.out) {
    return exportTarget.out;
  }
  // Step 1: split base path into directory, stem, and extension.
  const parsed = path.parse(baseOutPath);
  let extension = parsed.ext;
  if (extension === '') {
    extension = '.mp4';
  }
  return path.join(parsed.dir, parsed.name + '-' + exportTarget.name + extension);
}
