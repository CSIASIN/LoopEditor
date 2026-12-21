// File: shared_watermark.js
// Called by: schema.js (expands composition.watermark into a global layer), index.js (public exports).
// Calls: units.js, util.js, shared_debug.js (shared helper, no number in filename).
//
// Composition-level watermark option:
//   type:      text | svg | image | icon
//   position:  top-left | top-center | top-right | middle-left | center | middle-right | bottom-left | bottom-center | bottom-right
//   margin, width, height, opacity, safe, from, to, animation, perExport
// See docs/EXPORT_AND_WATERMARK.md for the full design.

import fs from 'node:fs';
import path from 'node:path';
import { len } from './units.js';
import { cssColor, isObj } from './util.js';
import { getDebugger } from './shared_debug.js';

export const WATERMARK_TYPES = ['text', 'svg', 'image', 'icon'];

export const WATERMARK_POSITIONS = [
  'top-left',
  'top-center',
  'top-right',
  'middle-left',
  'center',
  'middle-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
];

// Clean 24x24 built-in SVG icons using currentColor so the watermark "color" field tints them.
export const BUILTIN_ICONS = {
  play: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><polygon points="6,4 20,12 6,20" fill="currentColor"/></svg>',
  star: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><polygon points="12,2 15.1,8.3 22,9.3 17,14.1 18.2,21 12,17.7 5.8,21 7,14.1 2,9.3 8.9,8.3" fill="currentColor"/></svg>',
  heart: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" fill="currentColor"/></svg>',
  check: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  sparkles: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2L12 2z" fill="currentColor"/></svg>',
  camera: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 7h3l2-2h6l2 2h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zm8 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" fill="currentColor"/></svg>',
  music: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm12-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  film: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 4v16M17 4v16M2 8h5M2 12h20M2 16h5M17 8h5M17 16h5" stroke="currentColor" stroke-width="2"/></svg>',
  badge: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M8.5 12.5l2.5 2.5 4.5-5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  copyright: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M15 9.3a4 4 0 1 0 0 5.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
};

const TEXT_FORWARD_FIELDS = [
  'font',
  'fontFile',
  'weight',
  'fontStyle',
  'italic',
  'lineHeight',
  'letterSpacing',
  'wordSpacing',
  'padding',
  'stroke',
  'shadow',
  'glow',
  'background',
  'case',
  'uppercase',
  'contrast',
  'contrastMin',
  'renderer',
  'underline',
  'strikethrough',
  'overline',
  'draw',
  'gradient',
  'fallback',
];

// watermark_a: greatest common divisor for reducing width:height ratios.
function watermark_a(first, second) {
  let a = Math.abs(Math.round(first));
  let b = Math.abs(Math.round(second));
  while (b !== 0) {
    const temp = b;
    b = a % b;
    a = temp;
  }
  if (a === 0) {
    return 1;
  }
  return a;
}

/** Return a reduced aspect ratio string such as "16:9", "9:16", or "1:1". */
export function computeAspectRatioLabel(width, height) {
  const divisor = watermark_a(width, height);
  const w = Math.round(width / divisor);
  const h = Math.round(height / divisor);
  return w + ':' + h;
}

// watermark_b: read an SVG's viewBox (or width/height) to determine its natural aspect ratio (w / h).
function watermark_b(svgMarkup) {
  if (typeof svgMarkup !== 'string') {
    return 1;
  }
  // Step 1: look for a viewBox attribute with 4 numbers.
  const viewBoxMatch = /viewBox\s*=\s*["']\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)\s*["']/i.exec(svgMarkup);
  if (viewBoxMatch !== null) {
    const vbWidth = Number(viewBoxMatch[1]);
    const vbHeight = Number(viewBoxMatch[2]);
    if (vbWidth > 0 && vbHeight > 0) {
      return vbWidth / vbHeight;
    }
  }
  // Step 2: fall back to width and height attributes on the <svg> tag.
  const widthMatch = /\bwidth\s*=\s*["']([\d.]+)/i.exec(svgMarkup);
  const heightMatch = /\bheight\s*=\s*["']([\d.]+)/i.exec(svgMarkup);
  if (widthMatch !== null && heightMatch !== null) {
    const w = Number(widthMatch[1]);
    const h = Number(heightMatch[1]);
    if (w > 0 && h > 0) {
      return w / h;
    }
  }
  return 1;
}

// watermark_c: pick default horizontal text alignment matching the corner/edge position.
function watermark_c(position) {
  if (position.endsWith('-right')) {
    return 'right';
  }
  if (position.endsWith('-left')) {
    return 'left';
  }
  return 'center';
}

// watermark_d: resolve a relative path against baseDir without breaking URLs or absolute paths.
function watermark_d(filePath, baseDir) {
  if (typeof filePath !== 'string') {
    return filePath;
  }
  // Step 1: keep web URLs and absolute filesystem paths as they are.
  if (/^(https?:)?\/\//.test(filePath) || path.isAbsolute(filePath)) {
    return filePath;
  }
  return path.resolve(baseDir, filePath);
}

/**
 * Resolve an icon id to SVG markup.
 * Checks <iconsDir>/<iconId>.svg (default library/icons) first, then BUILTIN_ICONS.
 */
export function resolveWatermarkIcon(iconId, options) {
  const log = getDebugger('resolveWatermarkIcon');
  if (typeof iconId !== 'string' || iconId.trim() === '') {
    return null;
  }
  let settings = {};
  if (options !== undefined) {
    settings = options;
  }
  const cleanId = iconId.trim();
  let iconsDir = path.resolve('library/icons');
  if (settings.iconsDir) {
    iconsDir = path.resolve(settings.iconsDir);
  }
  let color = '#ffffff';
  if (settings.color !== undefined) {
    color = settings.color;
  }

  let rawSvg = null;
  const libraryPath = path.join(iconsDir, cleanId + '.svg');
  // Step 1: prefer a custom icon from the shared library folder when present.
  if (fs.existsSync(libraryPath) === true) {
    rawSvg = fs.readFileSync(libraryPath, 'utf8');
    log.trace('loaded watermark icon from shared library', { iconId: cleanId, path: libraryPath });
  } else if (Object.prototype.hasOwnProperty.call(BUILTIN_ICONS, cleanId)) {
    rawSvg = BUILTIN_ICONS[cleanId];
    log.trace('loaded built-in watermark icon', { iconId: cleanId });
  }

  if (rawSvg === null) {
    return null;
  }
  const css = cssColor(color);
  // Step 2: replace currentColor placeholders with the requested CSS colour.
  return rawSvg.replace(/currentColor/g, css);
}

/**
 * Apply any matching perExport overrides (explicit ratio, computed W:H ratio, or orientation)
 * without mutating the original watermark object.
 */
export function resolveWatermarkForExport(rawWatermark, exportContext) {
  const log = getDebugger('resolveWatermarkForExport');
  // Step 1: clone the base watermark object so the original is never changed.
  const merged = Object.assign({}, rawWatermark);
  delete merged.perExport;

  if (!rawWatermark.perExport || isObj(rawWatermark.perExport) === false) {
    return merged;
  }

  const perExport = rawWatermark.perExport;
  const candidateKeys = [];
  if (exportContext !== undefined) {
    if (exportContext.exportName) {
      candidateKeys.push(exportContext.exportName);
    }
    if (exportContext.ratio) {
      if (candidateKeys.includes(exportContext.ratio) === false) {
        candidateKeys.push(exportContext.ratio);
      }
    }
    if (exportContext.width > 0 && exportContext.height > 0) {
      const computedRatio = computeAspectRatioLabel(exportContext.width, exportContext.height);
      if (candidateKeys.includes(computedRatio) === false) {
        candidateKeys.push(computedRatio);
      }
      if (exportContext.height > exportContext.width) {
        candidateKeys.push('portrait');
      } else if (exportContext.width > exportContext.height) {
        candidateKeys.push('landscape');
      } else {
        candidateKeys.push('square');
      }
    }
  }

  for (let i = 0; i < candidateKeys.length; i = i + 1) {
    const key = candidateKeys[i];
    if (isObj(perExport[key])) {
      log.decide('applying watermark perExport override', { key: key });
      // Step 2: apply the first matching override key onto the merged object.
      Object.assign(merged, perExport[key]);
      break;
    }
  }
  return merged;
}

/**
 * Validate composition.watermark and expand it into a standard global layer object.
 * Reports all validation problems through options.err(path, message).
 * Returns null when validation fails.
 */
export function expandWatermarkToGlobalLayer(rawWatermark, options) {
  const log = getDebugger('expandWatermarkToGlobalLayer');
  let settings = {};
  if (options !== undefined) {
    settings = options;
  }
  const width = settings.width || 1920;
  const height = settings.height || 1080;
  const baseDir = settings.baseDir || process.cwd();
  const reportError = settings.err;
  let errorCount = 0;

  function addError(field, message) {
    errorCount = errorCount + 1;
    if (typeof reportError === 'function') {
      reportError('composition.watermark.' + field, message);
    }
  }

  if (isObj(rawWatermark) === false) {
    if (typeof reportError === 'function') {
      reportError('composition.watermark', 'must be an object');
    }
    return null;
  }

  const wm = resolveWatermarkForExport(rawWatermark, {
    width: width,
    height: height,
    ratio: settings.ratio,
  });
  log.enter({ type: wm.type, position: wm.position, width: width, height: height });

  // Validate common fields.
  if (WATERMARK_TYPES.includes(wm.type) === false) {
    addError('type', 'one of ' + WATERMARK_TYPES.join(' | '));
  }

  let position = 'bottom-right';
  if (wm.position !== undefined) {
    position = wm.position;
  }
  if (WATERMARK_POSITIONS.includes(position) === false) {
    addError('position', 'one of ' + WATERMARK_POSITIONS.join(' | '));
  }

  let margin = 24;
  if (wm.margin !== undefined) {
    margin = wm.margin;
  }
  if (typeof margin !== 'number' || margin < 0) {
    addError('margin', 'number 0 or more (px)');
  }

  let opacity = 0.7;
  if (wm.opacity !== undefined) {
    opacity = wm.opacity;
  }
  if (typeof opacity !== 'number' || opacity < 0 || opacity > 1) {
    addError('opacity', 'number from 0 to 1');
  }

  let safe = true;
  if (wm.safe !== undefined) {
    safe = wm.safe;
  }
  if (typeof safe !== 'boolean') {
    addError('safe', 'true | false');
  }

  let startTime = 0;
  if (wm.from !== undefined) {
    if (typeof wm.from !== 'number' || wm.from < 0) {
      addError('from', 'number 0 or more (seconds)');
    } else {
      startTime = wm.from;
    }
  }

  let duration = 'end';
  if (wm.to !== undefined) {
    if (typeof wm.to !== 'number' || wm.to <= startTime) {
      addError('to', 'number greater than "from" (' + startTime + 's)');
    } else {
      duration = wm.to - startTime;
    }
  }

  let animation = undefined;
  if (wm.animation !== undefined && wm.animation !== 'none') {
    if (wm.animation === 'fade') {
      animation = { in: ['fade-in'], out: ['fade-out'] };
    } else if (isObj(wm.animation)) {
      animation = wm.animation;
    } else {
      addError('animation', '"none" | "fade" | animation object');
    }
  }

  // Validate type-specific fields.
  let resolvedIconSvg = null;
  let resolvedSvgPath = null;
  let resolvedSvgMarkup = null;

  if (wm.type === 'image') {
    if (!wm.src || typeof wm.src !== 'string') {
      addError('src', 'image file path required for image watermark');
    }
  } else if (wm.type === 'svg') {
    if (!wm.src && !wm.svg) {
      addError('src', 'SVG file path (src) or inline markup (svg) required for svg watermark');
    } else {
      if (wm.svg) {
        resolvedSvgMarkup = wm.svg;
      } else {
        resolvedSvgPath = watermark_d(wm.src, baseDir);
        if (fs.existsSync(resolvedSvgPath) === true) {
          resolvedSvgMarkup = fs.readFileSync(resolvedSvgPath, 'utf8');
        }
      }
    }
  } else if (wm.type === 'icon') {
    if (!wm.icon || typeof wm.icon !== 'string') {
      addError('icon', 'icon id required for icon watermark');
    } else {
      resolvedIconSvg = resolveWatermarkIcon(wm.icon, {
        color: wm.color,
        iconsDir: settings.iconsDir,
      });
      if (resolvedIconSvg === null) {
        // Step 1: list all built-in icon names in the error message.
        const available = Object.keys(BUILTIN_ICONS).join(', ');
        addError('icon', 'unknown icon "' + wm.icon + '" (built-in: ' + available + ')');
      }
    }
  } else if (wm.type === 'text') {
    if (!wm.text || typeof wm.text !== 'string') {
      addError('text', 'non-empty text string required for text watermark');
    }
  }

  if (errorCount > 0) {
    log.decide('watermark validation failed', { errorCount: errorCount });
    return null;
  }

  const layerObj = {
    id: '__watermark__',
    zIndex: 9999,
    position: position,
    margin: margin,
    opacity: opacity,
    safe: safe,
    start: startTime,
    duration: duration,
  };
  if (animation !== undefined) {
    layerObj.animation = animation;
  }

  if (wm.type === 'image') {
    layerObj.type = 'image';
    layerObj.src = wm.src;
    layerObj.fit = 'contain';
    if (wm.width !== undefined) {
      layerObj.width = wm.width;
    } else {
      layerObj.width = '12%';
    }
    if (wm.height !== undefined) {
      layerObj.height = wm.height;
    } else {
      layerObj.height = 'auto';
    }
  } else if (wm.type === 'svg') {
    layerObj.type = 'shape';
    layerObj.shape = 'svg';
    if (wm.svg) {
      layerObj.svg = wm.svg;
    } else {
      layerObj.src = wm.src;
    }
    let widthSpec = '10%';
    if (wm.width !== undefined) {
      widthSpec = wm.width;
    }
    layerObj.width = widthSpec;
    if (wm.height !== undefined) {
      layerObj.height = wm.height;
    } else {
      // Compute matching height from SVG viewBox so the watermark keeps its proportions.
      const aspectRatio = watermark_b(resolvedSvgMarkup);
      const pixelWidth = len(widthSpec, width, 1);
      layerObj.height = Math.max(2, Math.round(pixelWidth / aspectRatio));
    }
  } else if (wm.type === 'icon') {
    layerObj.type = 'shape';
    layerObj.shape = 'svg';
    layerObj.svg = resolvedIconSvg;
    let widthSpec = '6%';
    if (wm.width !== undefined) {
      widthSpec = wm.width;
    }
    layerObj.width = widthSpec;
    if (wm.height !== undefined) {
      layerObj.height = wm.height;
    } else {
      const pixelWidth = len(widthSpec, width, 1);
      layerObj.height = Math.max(2, Math.round(pixelWidth));
    }
  } else if (wm.type === 'text') {
    layerObj.type = 'text';
    layerObj.text = wm.text;
    if (wm.size !== undefined) {
      layerObj.size = wm.size;
    } else {
      layerObj.size = 36;
    }
    if (wm.color !== undefined) {
      layerObj.color = wm.color;
    } else {
      layerObj.color = '#ffffff';
    }
    if (wm.align !== undefined) {
      layerObj.align = wm.align;
    } else {
      layerObj.align = watermark_c(position);
    }
    if (wm.width !== undefined) {
      layerObj.width = wm.width;
    }
    if (wm.maxWidth !== undefined) {
      layerObj.maxWidth = wm.maxWidth;
    } else if (wm.width === undefined) {
      layerObj.maxWidth = '45%';
    }
    for (let i = 0; i < TEXT_FORWARD_FIELDS.length; i = i + 1) {
      const field = TEXT_FORWARD_FIELDS[i];
      if (wm[field] !== undefined) {
        layerObj[field] = wm[field];
      }
    }
  }

  log.exit({ id: layerObj.id, type: layerObj.type, position: position, start: startTime, duration: duration });
  return layerObj;
}
