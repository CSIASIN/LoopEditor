// File: plugins/text.js
// The "text" layer plugin. Plugins are looked up by layer type from the registry (not called by a numbered parent),
// so the functions here are named text_a, text_b, ... in the order they are used.
//
// Called by: compiler_3.js (through registry.getLayer('text').build)  and schema.js (validate, defaults)
// Calls: shared_color.js (contrast check), shared_fonts.js (font library), units.js, util.js
//
// Two ways to draw text:
//   drawtext  fast, simple labels (FFmpeg draws it directly)
//   svg       rich styling: weight, italic, spacing, shadows, glow, gradient, underline, rounded box, rotation
// Full list of attributes and allowed values: docs/TEXT_AND_FONTS.md

import fs from 'node:fs';
import path from 'node:path';
import { registerLayer } from './registry.js';
import { len, anchorOf } from '../units.js';
import { ffColor, cssColor, fpath, q, sha1, n, xmlEscape } from '../util.js';
import { audioSrcDuration } from './common.js';
import { checkContrast, minimumRatioFor } from '../shared_color.js';
import { resolveFont } from '../shared_fonts.js';
import { parseEase } from '../easing.js';
import {
  DRAW_MODES,
  DRAW_DIRECTIONS,
  DRAW_SCOPES,
  findSystemFallbackFont,
  extractTextPaths,
  normalizeDrawOptions,
  computeDrawTotalDuration,
  renderDrawFrameSvg,
} from '../shared_text_svg.js';
import { getDebugger } from '../shared_debug.js';

const CASE_VALUES = ['none', 'upper', 'lower', 'title'];
const ALIGN_VALUES = ['left', 'center', 'right'];
const VERTICAL_ALIGN_VALUES = ['top', 'middle', 'bottom'];
const FONT_STYLE_VALUES = ['normal', 'italic', 'oblique'];
const DIRECTION_VALUES = ['ltr', 'rtl'];
const OVERFLOW_TEXT_VALUES = ['clip', 'ellipsis'];
const CONTRAST_VALUES = ['warn', 'auto-fix', 'off'];
const RENDERER_VALUES = ['auto', 'drawtext', 'svg'];

/**
 * Approximate word wrap. Without font measuring we guess about 0.52 em per character (0.58 em for bold).
 * (Exact wrapping comes later with the text-to-SVG-path step.)
 */
export function wrapText(text, maxPixels, size, bold) {
  let isBold = false;
  if (bold === true) {
    isBold = true;
  }
  let charWidth = 0.52;
  if (isBold) {
    charWidth = 0.58;
  }
  const maxChars = Math.max(4, Math.floor(maxPixels / (size * charWidth)));
  const lines = [];
  // Step 1: cut the text into paragraphs at every new line character.
  const paragraphs = String(text).split('\n');
  for (let p = 0; p < paragraphs.length; p = p + 1) {
    let line = '';
    // Step 2: cut the paragraph into words at spaces, and remove empty pieces.
    const words = paragraphs[p].split(/\s+/).filter(Boolean);
    for (let w = 0; w < words.length; w = w + 1) {
      const candidate = (line + ' ' + words[w]).trim();
      if (candidate.length > maxChars && line !== '') {
        lines.push(line);
        line = words[w];
      } else {
        line = candidate;
      }
    }
    lines.push(line);
  }
  return lines;
}

// text_a: apply the "case" option (and the old "uppercase" option).
export function text_a(rawText, layer) {
  let text = String(rawText);
  let caseMode = 'none';
  if (layer.case !== undefined) {
    caseMode = layer.case;
  } else if (layer.uppercase) {
    caseMode = 'upper';
  }
  if (caseMode === 'upper') {
    return text.toUpperCase();
  } else if (caseMode === 'lower') {
    return text.toLowerCase();
  } else if (caseMode === 'title') {
    // Title case: first letter of every word is a capital, the rest is small.
    let result = '';
    let startOfWord = true;
    for (let i = 0; i < text.length; i = i + 1) {
      const character = text[i];
      if (/\s/.test(character)) {
        startOfWord = true;
        result = result + character;
      } else if (startOfWord) {
        result = result + character.toUpperCase();
        startOfWord = false;
      } else {
        result = result + character.toLowerCase();
      }
    }
    return result;
  }
  return text;
}

// text_b: find the colours behind the text. Returns a list of colour texts (a gradient gives several).
export function text_b(layer, ctx) {
  const colors = [];
  if (layer.background && layer.background.color !== undefined) {
    const own = String(layer.background.color);
    // Only a mostly solid box counts as the backdrop. A faint box lets the video show through.
    const alphaMatch = /^#[0-9a-f]{8}$/i.exec(own);
    let boxAlpha = 1;
    if (alphaMatch !== null) {
      boxAlpha = parseInt(own.slice(7, 9), 16) / 255;
    }
    if (boxAlpha >= 0.5) {
      colors.push(own);
      return colors;
    }
  }

  // Look at the "bg" layers of the same scene that are below this text layer. The last one wins.
  let lastBackground = null;
  const siblings = ctx.currentLayers;
  if (siblings) {
    for (let i = 0; i < siblings.length; i = i + 1) {
      const other = siblings[i];
      if (other === layer) {
        break;
      }
      if (other.type === 'bg' && other.zIndex <= layer.zIndex) {
        lastBackground = other;
      }
      if ((other.type === 'image' || other.type === 'video') && other.zIndex <= layer.zIndex) {
        // A picture or video is behind the text. We cannot know its colours, so we skip the check.
        return [];
      }
    }
  }
  if (lastBackground !== null) {
    if (lastBackground.gradient && Array.isArray(lastBackground.gradient.colors)) {
      for (let i = 0; i < lastBackground.gradient.colors.length; i = i + 1) {
        colors.push(lastBackground.gradient.colors[i]);
      }
      return colors;
    }
    colors.push(lastBackground.color || '#000000');
    return colors;
  }
  if (ctx.sceneBackground) {
    colors.push(ctx.sceneBackground);
  } else {
    colors.push(ctx.comp.background || '#000000');
  }
  return colors;
}

// text_c: run the contrast check. Returns the colour to draw with (the same one, or the suggested one).
export function text_c(layer, ctx) {
  const log = getDebugger('text_c');
  let mode = 'warn';
  if (layer.contrast !== undefined) {
    mode = layer.contrast;
  }
  if (mode === 'off') {
    return layer.color;
  }
  const backdrop = text_b(layer, ctx);
  if (backdrop.length === 0) {
    log.trace('backdrop unknown (picture or video), contrast check skipped', { layer: layer.id });
    return layer.color;
  }
  let minimum = minimumRatioFor(layer.size, /bold|[6-9]00/.test(String(layer.weight || '')));
  if (layer.contrastMin !== undefined) {
    minimum = layer.contrastMin;
  }
  // A text with its own gradient fill: check the first colour only.
  let colorToCheck = layer.color;
  if (layer.gradient && Array.isArray(layer.gradient.colors) && layer.gradient.colors.length > 0) {
    colorToCheck = layer.gradient.colors[0];
  }
  const result = checkContrast(colorToCheck, backdrop, minimum);
  if (result === null || result.ok) {
    return layer.color;
  }
  log.decide('contrast too low', { layer: layer.id, ratio: result.ratio.toFixed(2), minimum: minimum, mode: mode });
  if (mode === 'auto-fix') {
    ctx.warn('text layer "' + layer.id + '": ' + result.message + ' Colour changed automatically (contrast: auto-fix).');
    return result.suggestion;
  }
  ctx.warn('text layer "' + layer.id + '": ' + result.message);
  return layer.color;
}

// text_d: does this layer need the rich (SVG) renderer?
function text_d(layer) {
  if (layer.weight && layer.weight !== 'normal') {
    return true;
  }
  if (layer.background && layer.background.radius) {
    return true;
  }
  if (layer.rotation || (layer.keyframes && layer.keyframes.rotation)) {
    return true;
  }
  if (layer.letterSpacing) {
    return true;
  }
  if (layer.shadow) {
    if (Array.isArray(layer.shadow)) {
      return true;
    }
    if (layer.shadow.blur) {
      return true;
    }
  }
  const richOptions = [
    'italic', 'fontStyle', 'wordSpacing', 'indent', 'padding', 'gradient', 'glow', 'underline', 'strikethrough', 'overline',
    'direction', 'verticalAlign', 'maxLines',
  ];
  for (let i = 0; i < richOptions.length; i = i + 1) {
    if (layer[richOptions[i]] !== undefined) {
      return true;
    }
  }
  return false;
}

// text_e: cut the lines to maxLines and add "..." when asked.
export function text_e(lines, layer) {
  if (layer.maxLines === undefined || layer.maxLines === 'none') {
    return lines;
  }
  if (lines.length <= layer.maxLines) {
    return lines;
  }
  // Step 1: keep only the first maxLines lines.
  const kept = lines.slice(0, layer.maxLines);
  if (layer.overflowText === 'ellipsis') {
    kept[kept.length - 1] = kept[kept.length - 1] + '…';
  }
  return kept;
}

// text_f: build the SVG picture of the text. Returns { svg, w, h }.
export function text_f(layer, ctx, lines, size, maxWidth, fillColor, resolvedFontFile) {
  let backgroundPadding = 0;
  if (layer.background && layer.background.padding !== undefined) {
    backgroundPadding = layer.background.padding;
  }
  let paddingValue = backgroundPadding;
  if (layer.padding !== undefined) {
    paddingValue = layer.padding;
  }
  const pad = paddingValue * ctx.S;
  const lineHeightPx = size * layer.lineHeight;
  const width = Math.round(maxWidth);
  let height = Math.round(lines.length * lineHeightPx + pad * 2 + size * 0.3);
  const naturalHeight = height;
  if (layer.height !== undefined && layer.height !== 'auto') {
    height = Math.round(len(layer.height, ctx.H, ctx.S));
  }

  // Where does the first line start? verticalAlign only matters when the box is taller than the text.
  let topOffset = 0;
  if (height > naturalHeight) {
    if (layer.verticalAlign === 'middle') {
      topOffset = (height - naturalHeight) / 2;
    } else if (layer.verticalAlign === 'bottom') {
      topOffset = height - naturalHeight;
    }
  }

  let textX = width / 2;
  let anchorName = 'middle';
  if (layer.align === 'left') {
    textX = pad;
    anchorName = 'start';
  } else if (layer.align === 'right') {
    textX = width - pad;
    anchorName = 'end';
  }

  let letterSpacing = 0;
  if (layer.letterSpacing) {
    letterSpacing = layer.letterSpacing;
  }
  let fontWeight = 'normal';
  if (layer.weight) {
    fontWeight = layer.weight;
  }
  let family = 'sans-serif';
  if (layer.font) {
    family = layer.font;
  }
  if (Array.isArray(layer.fallback) && layer.fallback.length > 0) {
    family = family + ', ' + layer.fallback.join(', ');
  }
  let style =
    'font-family="' + xmlEscape(family) + '" font-size="' + size + '" font-weight="' + fontWeight + '" text-anchor="' + anchorName +
    '" letter-spacing="' + letterSpacing * ctx.S + '"';
  let fontStyle = layer.fontStyle;
  if (fontStyle === undefined && layer.italic === true) {
    fontStyle = 'italic';
  }
  if (fontStyle !== undefined && fontStyle !== 'normal') {
    style = style + ' font-style="' + fontStyle + '"';
  }
  if (layer.wordSpacing !== undefined) {
    style = style + ' word-spacing="' + layer.wordSpacing * ctx.S + '"';
  }
  if (layer.direction === 'rtl') {
    style = style + ' direction="rtl" unicode-bidi="bidi-override"';
  }
  const decorations = [];
  if (layer.underline) {
    decorations.push('underline');
  }
  if (layer.strikethrough) {
    decorations.push('line-through');
  }
  if (layer.overline) {
    decorations.push('overline');
  }
  if (decorations.length > 0) {
    style = style + ' text-decoration="' + decorations.join(' ') + '"';
  }

  // Helper: the opening of every <text> tag, one per line, moved by dx and dy.
  function openTags(dx, dy) {
    const tags = [];
    for (let k = 0; k < lines.length; k = k + 1) {
      let lineX = textX + dx;
      if (k === 0 && layer.indent && layer.align === 'left') {
        lineX = lineX + layer.indent * ctx.S;
      }
      const lineY = pad + topOffset + size * 0.85 + k * lineHeightPx + dy;
      tags.push({ open: '<text x="' + lineX + '" y="' + lineY + '" ' + style, line: lines[k] });
    }
    return tags;
  }

  let body = '';
  if (resolvedFontFile) {
    // Declare the local font file so SVG-aware renderers can locate it directly.
    const fontFamilyName = xmlEscape(layer.font || 'sans-serif');
    const fileUrl = 'file://' + resolvedFontFile.replace(/\\/g, '/');
    body =
      body + '<defs><style>@font-face { font-family: "' + fontFamilyName + '"; src: url("' + xmlEscape(fileUrl) + '"); }</style></defs>';
  }
  if (layer.background) {
    let backgroundColor = '#00000099';
    if (layer.background.color !== undefined) {
      backgroundColor = layer.background.color;
    }
    let radius = 0;
    if (layer.background.radius !== undefined) {
      radius = layer.background.radius;
    }
    body = body + '<rect x="0" y="0" width="' + width + '" height="' + height + '" rx="' + radius * ctx.S + '" fill="' + cssColor(backgroundColor) + '"/>';
  }

  // Shadows: one object, or a list of objects. Each gets its own blur filter when it has "blur".
  let shadows = [];
  if (Array.isArray(layer.shadow)) {
    shadows = layer.shadow;
  } else if (layer.shadow) {
    shadows = [layer.shadow];
  }
  for (let s = 0; s < shadows.length; s = s + 1) {
    const shadow = shadows[s];
    let filterId = 'sh';
    if (s > 0) {
      filterId = 'sh' + s;
    }
    let filterAttribute = '';
    if (shadow.blur) {
      filterAttribute = ' filter="url(#' + filterId + ')"';
      body =
        body + '<defs><filter id="' + filterId + '" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="' +
        shadow.blur * ctx.S + '"/></filter></defs>';
    }
    let shadowX = 4;
    if (shadow.x !== undefined) {
      shadowX = shadow.x;
    }
    let shadowY = 4;
    if (shadow.y !== undefined) {
      shadowY = shadow.y;
    }
    let shadowColor = '#000000aa';
    if (shadow.color !== undefined) {
      shadowColor = shadow.color;
    }
    const tags = openTags(shadowX * ctx.S, shadowY * ctx.S);
    for (let k = 0; k < tags.length; k = k + 1) {
      body = body + tags[k].open + ' fill="' + cssColor(shadowColor) + '"' + filterAttribute + '>' + xmlEscape(tags[k].line) + '</text>';
    }
  }

  // Glow: a blurred copy of the text, drawn "strength" times so it gets brighter.
  if (layer.glow) {
    let glowColor = fillColor;
    if (layer.glow.color !== undefined) {
      glowColor = layer.glow.color;
    }
    let glowRadius = 8;
    if (layer.glow.radius !== undefined) {
      glowRadius = layer.glow.radius;
    }
    let glowStrength = 1;
    if (layer.glow.strength !== undefined) {
      glowStrength = layer.glow.strength;
    }
    body =
      body + '<defs><filter id="gl" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + glowRadius * ctx.S + '"/></filter></defs>';
    for (let pass = 0; pass < glowStrength; pass = pass + 1) {
      const tags = openTags(0, 0);
      for (let k = 0; k < tags.length; k = k + 1) {
        body = body + tags[k].open + ' fill="' + cssColor(glowColor) + '" filter="url(#gl)">' + xmlEscape(tags[k].line) + '</text>';
      }
    }
  }

  // The main text. A gradient fill replaces the plain colour.
  let fillValue = cssColor(fillColor);
  if (layer.gradient && Array.isArray(layer.gradient.colors) && layer.gradient.colors.length >= 2) {
    let angle = 180;
    if (layer.gradient.angle !== undefined) {
      angle = layer.gradient.angle;
    }
    // CSS angle 180 means top to bottom. Turn the angle into a start point and an end point on the box.
    const radians = (angle * Math.PI) / 180;
    const directionX = Math.sin(radians);
    const directionY = -Math.cos(radians);
    const x1 = 0.5 - directionX / 2;
    const y1 = 0.5 - directionY / 2;
    const x2 = 0.5 + directionX / 2;
    const y2 = 0.5 + directionY / 2;
    let stops = '';
    const colorList = layer.gradient.colors;
    for (let i = 0; i < colorList.length; i = i + 1) {
      const offset = (i / (colorList.length - 1)) * 100;
      stops = stops + '<stop offset="' + offset + '%" stop-color="' + cssColor(colorList[i]) + '"/>';
    }
    body =
      body + '<defs><linearGradient id="tg" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '">' + stops + '</linearGradient></defs>';
    fillValue = 'url(#tg)';
  }

  let strokeAttributes = '';
  if (layer.stroke) {
    let strokeWidth = 2;
    if (layer.stroke.width !== undefined) {
      strokeWidth = layer.stroke.width;
    }
    let strokeJoin = 'round';
    if (layer.stroke.join !== undefined) {
      strokeJoin = layer.stroke.join;
    }
    strokeAttributes =
      ' stroke="' + cssColor(layer.stroke.color) + '" stroke-width="' + strokeWidth * ctx.S * 2 + '" stroke-linejoin="' + strokeJoin + '" paint-order="stroke"';
  }
  const mainTags = openTags(0, 0);
  for (let k = 0; k < mainTags.length; k = k + 1) {
    body = body + mainTags[k].open + ' fill="' + fillValue + '"' + strokeAttributes + '>' + xmlEscape(mainTags[k].line) + '</text>';
  }

  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '">' + body + '</svg>';
  return { svg: svg, w: width, h: height };
}

registerLayer({
  type: 'text',
  // renderer: 'drawtext' (fast, simple labels) | 'svg' (rich styling) | 'auto' (drawtext unless a rich option is used)
  defaults: { size: 64, color: '#ffffff', align: 'center', lineHeight: 1.2, renderer: 'auto', maxWidth: '90%' },

  validate(layer, err) {
    if (layer.text === undefined || layer.text === '') {
      err('text', 'required');
    }
    if (ALIGN_VALUES.includes(layer.align) === false) {
      err('align', ALIGN_VALUES.join(' | '));
    }
    if (RENDERER_VALUES.includes(layer.renderer) === false) {
      err('renderer', RENDERER_VALUES.join(' | '));
    }
    if (layer.case !== undefined && CASE_VALUES.includes(layer.case) === false) {
      err('case', CASE_VALUES.join(' | '));
    }
    if (layer.verticalAlign !== undefined && VERTICAL_ALIGN_VALUES.includes(layer.verticalAlign) === false) {
      err('verticalAlign', VERTICAL_ALIGN_VALUES.join(' | '));
    }
    if (layer.fontStyle !== undefined && FONT_STYLE_VALUES.includes(layer.fontStyle) === false) {
      err('fontStyle', FONT_STYLE_VALUES.join(' | '));
    }
    if (layer.direction !== undefined && DIRECTION_VALUES.includes(layer.direction) === false) {
      err('direction', DIRECTION_VALUES.join(' | '));
    }
    if (layer.overflowText !== undefined && OVERFLOW_TEXT_VALUES.includes(layer.overflowText) === false) {
      err('overflowText', OVERFLOW_TEXT_VALUES.join(' | '));
    }
    if (layer.contrast !== undefined && CONTRAST_VALUES.includes(layer.contrast) === false) {
      err('contrast', CONTRAST_VALUES.join(' | '));
    }
    if (layer.contrastMin !== undefined && !(layer.contrastMin >= 1 && layer.contrastMin <= 21)) {
      err('contrastMin', 'number from 1 to 21');
    }
    if (layer.maxLines !== undefined && layer.maxLines !== 'none' && !(Number.isInteger(layer.maxLines) && layer.maxLines >= 1)) {
      err('maxLines', 'whole number 1 or more, or "none"');
    }
    if (layer.padding !== undefined && !(layer.padding >= 0)) {
      err('padding', 'number 0 or more (px)');
    }
    if (layer.gradient !== undefined && !(layer.gradient && Array.isArray(layer.gradient.colors) && layer.gradient.colors.length >= 2)) {
      err('gradient.colors', 'list of at least two colours');
    }
    if (layer.glow !== undefined && layer.glow !== null && typeof layer.glow !== 'object') {
      err('glow', '{ color, radius, strength }');
    }
    const decorationNames = ['underline', 'strikethrough', 'overline'];
    for (let i = 0; i < decorationNames.length; i = i + 1) {
      const value = layer[decorationNames[i]];
      if (value !== undefined && typeof value !== 'boolean') {
        err(decorationNames[i], 'true | false');
      }
    }
    if (layer.draw !== undefined && layer.draw !== false && layer.draw !== true) {
      if (layer.draw === null || typeof layer.draw !== 'object') {
        err('draw', 'true | false | { mode, direction, scope, duration, stagger, easing, strokeColor, strokeWidth }');
      } else {
        const draw = layer.draw;
        if (draw.mode !== undefined && DRAW_MODES.includes(draw.mode) === false) {
          err('draw.mode', DRAW_MODES.join(' | '));
        }
        if (draw.direction !== undefined && DRAW_DIRECTIONS.includes(draw.direction) === false) {
          err('draw.direction', DRAW_DIRECTIONS.join(' | '));
        }
        if (draw.scope !== undefined && DRAW_SCOPES.includes(draw.scope) === false) {
          err('draw.scope', DRAW_SCOPES.join(' | '));
        }
        if (draw.duration !== undefined && !(draw.duration > 0)) {
          err('draw.duration', 'number greater than 0 (seconds)');
        }
        if (draw.stagger !== undefined && !(draw.stagger >= 0)) {
          err('draw.stagger', 'number 0 or more (seconds)');
        }
        if (draw.strokeWidth !== undefined && !(draw.strokeWidth > 0)) {
          err('draw.strokeWidth', 'number greater than 0 (px)');
        }
        if (draw.easing !== undefined) {
          try {
            parseEase(draw.easing);
          } catch (error) {
            err('draw.easing', error.message);
          }
        }
      }
    }
  },

  naturalDuration: audioSrcDuration,

  build(layer, ctx, io) {
    const log = getDebugger('text_build');
    log.enter({ layer: layer.id, renderer: layer.renderer });
    const inputIndex = io.inputIndex;
    const out = io.out;
    const pos = io.pos;
    const duration = layer.duration;
    const size = Math.round(layer.size * ctx.S);
    const text = text_a(layer.text, layer);
    let widthInput = layer.maxWidth;
    if (layer.width !== undefined) {
      widthInput = layer.width;
    }
    const maxWidth = len(widthInput, ctx.W, ctx.S);
    const isBold = /bold|[6-9]00/.test(String(layer.weight || ''));
    const lines = text_e(wrapText(text, maxWidth, size, isBold), layer);
    const fillColor = text_c(layer, ctx);

    let renderer = layer.renderer;
    if (renderer === 'auto') {
      if (text_d(layer) && ctx.rasterizer) {
        renderer = 'svg';
      } else {
        renderer = 'drawtext';
      }
    }
    if (renderer === 'svg' && !ctx.rasterizer) {
      ctx.warn('text layer "' + layer.id + '": no SVG rasterizer found, falling back to drawtext (rich options are ignored)');
      renderer = 'drawtext';
    }
    log.decide('renderer chosen', { renderer: renderer });

    // Look up the font in the local library when fontFile was not explicitly set.
    let resolvedFont = null;
    let effectiveFontFile = layer.fontFile;
    if (!effectiveFontFile && layer.font) {
      resolvedFont = resolveFont(layer.font, {
        weight: layer.weight,
        style: layer.fontStyle,
        fontsDir: ctx.fontsDir,
      });
      if (resolvedFont !== null) {
        effectiveFontFile = resolvedFont.filePath;
        if (resolvedFont.personalOnly === true) {
          log.info('personal-only font used (do not bundle for sharing)', { layer: layer.id, font: layer.font });
        }
      }
    }

    // Text-to-SVG path draw/sketch animation path (uses opentype.js glyph outlines + frame sequence).
    if (layer.draw) {
      if (!ctx.rasterizer) {
        ctx.warn('text layer "' + layer.id + '": draw animation requires an SVG rasterizer, falling back to drawtext');
        renderer = 'drawtext';
      } else {
        let drawFontPath = effectiveFontFile;
        if (!drawFontPath) {
          drawFontPath = findSystemFallbackFont();
        }
        if (!drawFontPath) {
          throw new Error('text layer "' + layer.id + '": draw animation needs a .ttf or .otf font file (none found on system).');
        }
        let paddingValue = 0;
        if (layer.background && layer.background.padding !== undefined) {
          paddingValue = layer.background.padding;
        }
        if (layer.padding !== undefined) {
          paddingValue = layer.padding;
        }
        let fixedHeight = undefined;
        if (layer.height !== undefined && layer.height !== 'auto') {
          fixedHeight = len(layer.height, ctx.H, ctx.S);
        }
        let letterSpacingPx = 0;
        if (layer.letterSpacing !== undefined) {
          letterSpacingPx = layer.letterSpacing * ctx.S;
        }
        let wordSpacingPx = 0;
        if (layer.wordSpacing !== undefined) {
          wordSpacingPx = layer.wordSpacing * ctx.S;
        }
        let indentPx = 0;
        if (layer.indent !== undefined) {
          indentPx = layer.indent * ctx.S;
        }
        const layout = extractTextPaths(drawFontPath, text, {
          size: size,
          maxWidth: maxWidth,
          align: layer.align,
          lineHeight: layer.lineHeight,
          letterSpacing: letterSpacingPx,
          wordSpacing: wordSpacingPx,
          indent: indentPx,
          padding: paddingValue * ctx.S,
          maxLines: layer.maxLines,
          overflowText: layer.overflowText,
          height: fixedHeight,
          verticalAlign: layer.verticalAlign,
        });
        const drawOpts = normalizeDrawOptions(layer.draw, size);
        // Scale stroke width with the render profile scale.
        if (typeof layer.draw === 'object' && layer.draw.strokeWidth !== undefined) {
          drawOpts.strokeWidth = layer.draw.strokeWidth * ctx.S;
        }
        const animDuration = Math.min(duration, computeDrawTotalDuration(layout, drawOpts));
        const animFrames = Math.max(2, Math.ceil(animDuration * ctx.fps) + 1);
        const seqKey = sha1([drawFontPath, text, size, maxWidth, layer.align, fillColor, layer.background, drawOpts, ctx.fps, duration]);
        const assetsFolder = path.dirname(ctx.assetPath('placeholder', 'png'));
        const seqDir = path.join(assetsFolder, 'draw-' + seqKey);
        // Step 1: pad the final frame number to 5 digits (for example 00042).
        const lastFrameName = 'frame_' + String(animFrames).padStart(5, '0') + '.png';
        const lastFramePath = path.join(seqDir, lastFrameName);
        const patternPath = path.join(seqDir, 'frame_%05d.png');

        const styleOptions = {
          fillColor: fillColor,
          background: layer.background,
          scale: ctx.S,
        };

        async function produceDrawFrames() {
          // Step 2: create the frame sequence folder if missing.
          fs.mkdirSync(seqDir, { recursive: true });
          const batchSize = 4;
          for (let startIdx = 1; startIdx <= animFrames; startIdx = startIdx + batchSize) {
            const batch = [];
            for (let f = startIdx; f < startIdx + batchSize && f <= animFrames; f = f + 1) {
              const timeSec = (f - 1) / ctx.fps;
              const frameName = 'frame_' + String(f).padStart(5, '0') + '.png';
              const framePath = path.join(seqDir, frameName);
              const svg = renderDrawFrameSvg(layout, drawOpts, timeSec, styleOptions);
              batch.push(ctx.rasterize(svg, framePath));
            }
            // Step 3: rasterize up to 4 frames in parallel.
            await Promise.all(batch);
          }
        }

        const seqDuration = animFrames / ctx.fps;
        let filterText = '[' + inputIndex + ':v]format=rgba[' + out + ']';
        if (duration > seqDuration + 0.01) {
          const holdSeconds = duration - seqDuration;
          filterText = '[' + inputIndex + ':v]tpad=stop_mode=clone:stop_duration=' + n(holdSeconds) + ',format=rgba[' + out + ']';
        }
        log.exit({ renderer: 'svg-draw', frames: animFrames, w: layout.width, h: layout.height });
        return {
          inputs: [{ args: ['-framerate', String(ctx.fps), '-i', patternPath], path: lastFramePath }],
          size: { w: layout.width, h: layout.height },
          filters: [filterText],
          jobs: [{ path: lastFramePath, produce: produceDrawFrames }],
        };
      }
    }

    if (renderer === 'svg') {
      let resolvedFile = '';
      if (resolvedFont !== null) {
        resolvedFile = resolvedFont.filePath;
      }
      const picture = text_f(layer, ctx, lines, size, maxWidth, fillColor, resolvedFile);
      const png = ctx.assetPath(sha1(picture.svg), 'png');
      log.exit({ w: picture.w, h: picture.h });
      return {
        inputs: [{ args: ['-loop', '1', '-framerate', String(ctx.fps), '-t', n(duration), '-i', png], path: png }],
        size: { w: picture.w, h: picture.h },
        filters: ['[' + inputIndex + ':v]format=rgba[' + out + ']'],
        jobs: [{ path: png, produce: function () { return ctx.rasterize(picture.svg, png); } }],
      };
    }

    // drawtext fast path: draws on a transparent full-frame canvas, positioned by expressions.
    if (layer.rotation || (layer.keyframes && layer.keyframes.rotation)) {
      ctx.warn('text layer "' + layer.id + '": rotation needs renderer "svg"; ignored with drawtext');
    }
    const anchor = anchorOf(layer.anchor);
    const textFile = ctx.assetPath(sha1([text, maxWidth, size]), 'txt');
    const options = [
      'textfile=' + q(fpath(textFile)), 'reload=0', 'fontsize=' + size, 'fontcolor=' + ffColor(fillColor),
      "x='" + pos.x + '-text_w*' + n(anchor[0]) + "'", "y='" + pos.y + '-text_h*' + n(anchor[1]) + "'",
      'line_spacing=' + n(size * (layer.lineHeight - 1)),
    ];
    if (effectiveFontFile) {
      options.unshift('fontfile=' + q(fpath(effectiveFontFile)));
    } else if (layer.font) {
      options.unshift('font=' + q(layer.font));
    }
    if (ctx.caps.major >= 6) {
      let alignLetter = 'C';
      if (layer.align === 'left') {
        alignLetter = 'L';
      } else if (layer.align === 'right') {
        alignLetter = 'R';
      }
      options.push('text_align=' + alignLetter);
    }
    if (layer.stroke) {
      let strokeWidth = 2;
      if (layer.stroke.width !== undefined) {
        strokeWidth = layer.stroke.width;
      }
      options.push('borderw=' + n(strokeWidth * ctx.S), 'bordercolor=' + ffColor(layer.stroke.color));
    }
    if (layer.shadow) {
      const shadow = layer.shadow;
      let shadowX = 3;
      if (shadow.x !== undefined) {
        shadowX = shadow.x;
      }
      let shadowY = 3;
      if (shadow.y !== undefined) {
        shadowY = shadow.y;
      }
      let shadowColor = '#000000aa';
      if (shadow.color !== undefined) {
        shadowColor = shadow.color;
      }
      options.push('shadowx=' + n(shadowX * ctx.S), 'shadowy=' + n(shadowY * ctx.S), 'shadowcolor=' + ffColor(shadowColor));
    }
    if (layer.background) {
      let boxColor = '#00000099';
      if (layer.background.color !== undefined) {
        boxColor = layer.background.color;
      }
      let boxPadding = 12;
      if (layer.background.padding !== undefined) {
        boxPadding = layer.background.padding;
      }
      options.push('box=1', 'boxcolor=' + ffColor(boxColor), 'boxborderw=' + n(boxPadding * ctx.S));
    }
    log.exit({ renderer: 'drawtext' });
    return {
      inputs: [],
      size: { w: ctx.W, h: ctx.H },
      selfPositioned: true,
      files: [{ path: textFile, content: lines.join('\n') }],
      filters: ['color=c=black@0:s=' + ctx.W + 'x' + ctx.H + ':r=' + ctx.fps + ':d=' + n(duration) + ',format=rgba,drawtext=' + options.join(':') + '[' + out + ']'],
    };
  },
});
