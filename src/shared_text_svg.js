// File: shared_text_svg.js
// Called by: plugins/text.js (text-to-SVG path draw / sketch animation), index.js (public exports).
// Calls: easing.js, util.js, shared_debug.js (shared helper, no number in filename).
//
// Converts text to SVG glyph outline paths using opentype.js, gives exact glyph wrapping/bounds,
// and generates per-frame SVG strings for draw/sketch reveal animations:
//   mode:      outline | fill-after | sketch
//   direction: left-to-right | right-to-left | bottom-to-top | top-to-bottom | path-order
//   scope:     all | lines | words | characters
// See docs/TEXT_AND_FONTS.md for the full design.

import fs from 'node:fs';
import opentype from 'opentype.js';
import { easeValue } from './easing.js';
import { cssColor, n, clamp } from './util.js';
import { getDebugger } from './shared_debug.js';

export const DRAW_MODES = ['outline', 'fill-after', 'sketch'];
export const DRAW_DIRECTIONS = ['left-to-right', 'right-to-left', 'bottom-to-top', 'top-to-bottom', 'path-order'];
export const DRAW_SCOPES = ['all', 'lines', 'words', 'characters'];

const SYSTEM_FALLBACK_FONTS = [
  '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
  '/System/Library/Fonts/Supplemental/Arial.ttf',
  '/Library/Fonts/Arial.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
  'C:/Windows/Fonts/arial.ttf',
];

const fontCache = new Map();

/** Find the first existing common system TTF/OTF font for fallback when no font file is set. */
export function findSystemFallbackFont() {
  for (let i = 0; i < SYSTEM_FALLBACK_FONTS.length; i = i + 1) {
    const candidate = SYSTEM_FALLBACK_FONTS[i];
    // Step 1: check if this system font file exists on disk.
    if (fs.existsSync(candidate) === true) {
      return candidate;
    }
  }
  return null;
}

/** Load and cache an opentype.js Font object from a .ttf or .otf file path. */
export function loadFontSync(fontPath) {
  const log = getDebugger('loadFontSync');
  if (fontCache.has(fontPath) === true) {
    return fontCache.get(fontPath);
  }
  // Step 1: read the raw font binary from disk.
  const buffer = fs.readFileSync(fontPath);
  // Step 2: copy the Node Buffer slice into an exact ArrayBuffer for opentype.js.
  const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  // Step 3: parse the font tables with opentype.js.
  const font = opentype.parse(arrayBuffer);
  fontCache.set(fontPath, font);
  log.trace('loaded opentype font', { fontPath: fontPath, numGlyphs: font.numGlyphs });
  return font;
}

// text_svg_a: distance between two 2D points.
function text_svg_a(x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  // Step 1: compute the straight-line Euclidean distance.
  return Math.hypot(dx, dy);
}

// text_svg_b: approximate the arc length of a quadratic Bezier curve using 8 straight segments.
function text_svg_b(x0, y0, x1, y1, x2, y2) {
  let length = 0;
  let prevX = x0;
  let prevY = y0;
  const segments = 8;
  for (let i = 1; i <= segments; i = i + 1) {
    const t = i / segments;
    const inv = 1 - t;
    const px = inv * inv * x0 + 2 * inv * t * x1 + t * t * x2;
    const py = inv * inv * y0 + 2 * inv * t * y1 + t * t * y2;
    length = length + text_svg_a(prevX, prevY, px, py);
    prevX = px;
    prevY = py;
  }
  return length;
}

// text_svg_c: approximate the arc length of a cubic Bezier curve using 8 straight segments.
function text_svg_c(x0, y0, x1, y1, x2, y2, x3, y3) {
  let length = 0;
  let prevX = x0;
  let prevY = y0;
  const segments = 8;
  for (let i = 1; i <= segments; i = i + 1) {
    const t = i / segments;
    const inv = 1 - t;
    const px = inv * inv * inv * x0 + 3 * inv * inv * t * x1 + 3 * inv * t * t * x2 + t * t * t * x3;
    const py = inv * inv * inv * y0 + 3 * inv * inv * t * y1 + 3 * inv * t * t * y2 + t * t * t * y3;
    length = length + text_svg_a(prevX, prevY, px, py);
    prevX = px;
    prevY = py;
  }
  return length;
}

/**
 * Compute approximate total length of an opentype.js path commands array (M, L, Q, C, Z).
 */
export function estimatePathLength(commands) {
  let total = 0;
  let currentX = 0;
  let currentY = 0;
  let startX = 0;
  let startY = 0;

  for (let i = 0; i < commands.length; i = i + 1) {
    const cmd = commands[i];
    if (cmd.type === 'M') {
      currentX = cmd.x;
      currentY = cmd.y;
      startX = cmd.x;
      startY = cmd.y;
    } else if (cmd.type === 'L') {
      total = total + text_svg_a(currentX, currentY, cmd.x, cmd.y);
      currentX = cmd.x;
      currentY = cmd.y;
    } else if (cmd.type === 'Q') {
      total = total + text_svg_b(currentX, currentY, cmd.x1, cmd.y1, cmd.x, cmd.y);
      currentX = cmd.x;
      currentY = cmd.y;
    } else if (cmd.type === 'C') {
      total = total + text_svg_c(currentX, currentY, cmd.x1, cmd.y1, cmd.x2, cmd.y2, cmd.x, cmd.y);
      currentX = cmd.x;
      currentY = cmd.y;
    } else if (cmd.type === 'Z') {
      total = total + text_svg_a(currentX, currentY, startX, startY);
      currentX = startX;
      currentY = startY;
    }
  }
  return total;
}

// text_svg_d: measure exact pixel width of a text string using glyph advances + extra spacing.
function text_svg_d(font, text, size, letterSpacing, wordSpacing) {
  if (text.length === 0) {
    return 0;
  }
  // Step 1: measure the base advance width using opentype.js font metrics.
  let width = font.getAdvanceWidth(text, size);
  if (letterSpacing !== 0 && text.length > 1) {
    width = width + letterSpacing * (text.length - 1);
  }
  if (wordSpacing !== 0) {
    for (let i = 0; i < text.length; i = i + 1) {
      if (text[i] === ' ') {
        width = width + wordSpacing;
      }
    }
  }
  return width;
}

// text_svg_e: wrap text into lines using exact font advance widths.
function text_svg_e(font, text, maxInnerWidth, size, letterSpacing, wordSpacing, indent, align) {
  const lines = [];
  // Step 1: split text into paragraphs at newline characters.
  const paragraphs = String(text).split('\n');
  for (let p = 0; p < paragraphs.length; p = p + 1) {
    // Step 2: split each paragraph into words and drop empty pieces.
    const words = paragraphs[p].split(/\s+/).filter(Boolean);
    let currentLine = '';
    for (let w = 0; w < words.length; w = w + 1) {
      const word = words[w];
      let candidate = word;
      if (currentLine !== '') {
        candidate = currentLine + ' ' + word;
      }
      let availableWidth = maxInnerWidth;
      if (lines.length === 0 && indent > 0 && align === 'left') {
        availableWidth = Math.max(size, maxInnerWidth - indent);
      }
      const measured = text_svg_d(font, candidate, size, letterSpacing, wordSpacing);
      if (measured > availableWidth && currentLine !== '') {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = candidate;
      }
    }
    lines.push(currentLine);
  }
  return lines;
}

/**
 * Lay out text using real font metrics and extract per-glyph SVG path data and bounding boxes.
 * Returns { width, height, glyphs, lineCount, wordCount, charCount }.
 */
export function extractTextPaths(fontPath, text, options) {
  const log = getDebugger('extractTextPaths');
  let settings = {};
  if (options !== undefined) {
    settings = options;
  }
  let size = 64;
  if (settings.size !== undefined) {
    size = settings.size;
  }
  let align = 'center';
  if (settings.align !== undefined) {
    align = settings.align;
  }
  let lineHeight = 1.2;
  if (settings.lineHeight !== undefined) {
    lineHeight = settings.lineHeight;
  }
  let letterSpacing = 0;
  if (settings.letterSpacing !== undefined) {
    letterSpacing = settings.letterSpacing;
  }
  let wordSpacing = 0;
  if (settings.wordSpacing !== undefined) {
    wordSpacing = settings.wordSpacing;
  }
  let indent = 0;
  if (settings.indent !== undefined) {
    indent = settings.indent;
  }
  let padding = 0;
  if (settings.padding !== undefined) {
    padding = settings.padding;
  }
  let maxWidth = 1000;
  if (settings.maxWidth !== undefined) {
    maxWidth = settings.maxWidth;
  }

  log.enter({ fontPath: fontPath, size: size, maxWidth: maxWidth, align: align });
  const font = loadFontSync(fontPath);
  const innerWidth = Math.max(size, maxWidth - padding * 2);

  let lines = text_svg_e(font, text, innerWidth, size, letterSpacing, wordSpacing, indent, align);
  if (settings.maxLines !== undefined && settings.maxLines !== 'none' && lines.length > settings.maxLines) {
    // Step 1: trim lines to maxLines.
    lines = lines.slice(0, settings.maxLines);
    if (settings.overflowText === 'ellipsis' && lines.length > 0) {
      lines[lines.length - 1] = lines[lines.length - 1] + '…';
    }
  }

  const lineHeightPx = size * lineHeight;
  const width = Math.round(maxWidth);
  const naturalHeight = Math.round(lines.length * lineHeightPx + padding * 2 + size * 0.35);
  let height = naturalHeight;
  if (settings.height !== undefined && settings.height > 0) {
    height = Math.round(settings.height);
  }

  let topOffset = 0;
  if (height > naturalHeight) {
    if (settings.verticalAlign === 'middle') {
      topOffset = (height - naturalHeight) / 2;
    } else if (settings.verticalAlign === 'bottom') {
      topOffset = height - naturalHeight;
    }
  }

  const fontScale = size / font.unitsPerEm;
  const glyphs = [];
  let wordIndex = 0;
  let charIndex = 0;

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx = lineIdx + 1) {
    const lineText = lines[lineIdx];
    const lineWidth = text_svg_d(font, lineText, size, letterSpacing, wordSpacing);
    let cursorX = padding + (innerWidth - lineWidth) / 2;
    if (align === 'left') {
      cursorX = padding;
      if (lineIdx === 0 && indent > 0) {
        cursorX = cursorX + indent;
      }
    } else if (align === 'right') {
      cursorX = width - padding - lineWidth;
    }
    const baselineY = padding + topOffset + size * 0.85 + lineIdx * lineHeightPx;

    let inWord = false;
    let previousGlyph = null;
    for (let i = 0; i < lineText.length; i = i + 1) {
      const character = lineText[i];
      const glyph = font.charToGlyph(character);

      if (previousGlyph !== null) {
        // Step 2: add kerning adjustment between adjacent glyphs.
        const kerning = font.getKerningValue(previousGlyph, glyph);
        cursorX = cursorX + kerning * fontScale;
      }

      if (/\s/.test(character)) {
        if (inWord === true) {
          wordIndex = wordIndex + 1;
          inWord = false;
        }
        let advance = glyph.advanceWidth * fontScale;
        if (character === ' ') {
          advance = advance + wordSpacing;
        }
        cursorX = cursorX + advance + letterSpacing;
        previousGlyph = glyph;
        continue;
      }

      inWord = true;
      // Step 3: convert this glyph at (cursorX, baselineY) into an opentype Path.
      const glyphPath = glyph.getPath(cursorX, baselineY, size);
      // Step 4: serialize the path commands to an SVG path "d" attribute string.
      const pathData = glyphPath.toPathData(2);
      const bbox = glyphPath.getBoundingBox();
      const pathLength = estimatePathLength(glyphPath.commands);

      if (pathData !== '' && pathLength > 0) {
        glyphs.push({
          char: character,
          d: pathData,
          bbox: { x1: bbox.x1, y1: bbox.y1, x2: bbox.x2, y2: bbox.y2 },
          pathLength: pathLength,
          lineIndex: lineIdx,
          wordIndex: wordIndex,
          charIndex: charIndex,
        });
        charIndex = charIndex + 1;
      }

      cursorX = cursorX + glyph.advanceWidth * fontScale + letterSpacing;
      previousGlyph = glyph;
    }
    if (inWord === true) {
      wordIndex = wordIndex + 1;
    }
  }

  const layout = {
    width: width,
    height: height,
    glyphs: glyphs,
    lineCount: lines.length,
    wordCount: wordIndex,
    charCount: charIndex,
  };
  log.exit({ width: width, height: height, glyphs: glyphs.length, lines: lines.length, words: wordIndex });
  return layout;
}

/** Normalize raw layer.draw options (true or object) into full defaults. */
export function normalizeDrawOptions(rawDraw, size) {
  let raw = {};
  if (rawDraw !== null && typeof rawDraw === 'object') {
    raw = rawDraw;
  }
  let mode = 'fill-after';
  if (raw.mode !== undefined) {
    mode = raw.mode;
  }
  let direction = 'path-order';
  if (raw.direction !== undefined) {
    direction = raw.direction;
  }
  let scope = 'characters';
  if (raw.scope !== undefined) {
    scope = raw.scope;
  }
  let duration = 0.6;
  if (raw.duration !== undefined) {
    duration = raw.duration;
  }
  let stagger = 0;
  if (raw.stagger !== undefined) {
    stagger = raw.stagger;
  } else {
    if (scope === 'characters') {
      stagger = 0.06;
    } else if (scope === 'words') {
      stagger = 0.15;
    } else if (scope === 'lines') {
      stagger = 0.25;
    } else {
      stagger = 0;
    }
  }
  let easing = 'ease-out';
  if (raw.easing !== undefined) {
    easing = raw.easing;
  }
  let strokeWidth = Math.max(1.5, size * 0.04);
  if (raw.strokeWidth !== undefined) {
    strokeWidth = raw.strokeWidth;
  }
  let strokeColor = null;
  if (raw.strokeColor !== undefined) {
    strokeColor = raw.strokeColor;
  }
  return {
    mode: mode,
    direction: direction,
    scope: scope,
    duration: duration,
    stagger: stagger,
    easing: easing,
    strokeColor: strokeColor,
    strokeWidth: strokeWidth,
  };
}

// text_svg_f: count how many staggered items exist for the chosen scope.
function text_svg_f(layout, scope) {
  if (scope === 'lines') {
    return Math.max(1, layout.lineCount);
  } else if (scope === 'words') {
    return Math.max(1, layout.wordCount);
  } else if (scope === 'characters') {
    return Math.max(1, layout.charCount);
  }
  return 1;
}

/** Total animation duration in seconds (before any final hold frame). */
export function computeDrawTotalDuration(layout, drawOptions) {
  const itemCount = text_svg_f(layout, drawOptions.scope);
  return Math.max(0.1, (itemCount - 1) * drawOptions.stagger + drawOptions.duration);
}

// text_svg_g: compute the stagger group index for a glyph, honoring direction reversal.
function text_svg_g(glyph, layout, drawOptions) {
  const scope = drawOptions.scope;
  const direction = drawOptions.direction;
  let index = 0;
  let total = 1;
  if (scope === 'lines') {
    index = glyph.lineIndex;
    total = Math.max(1, layout.lineCount);
    if (direction === 'bottom-to-top') {
      index = total - 1 - index;
    }
  } else if (scope === 'words') {
    index = glyph.wordIndex;
    total = Math.max(1, layout.wordCount);
    if (direction === 'right-to-left') {
      index = total - 1 - index;
    }
  } else if (scope === 'characters') {
    index = glyph.charIndex;
    total = Math.max(1, layout.charCount);
    if (direction === 'right-to-left') {
      index = total - 1 - index;
    }
  } else {
    index = 0;
  }
  return index;
}

/**
 * Render one SVG animation frame for the given layout and timeSec.
 * styleOptions: { fillColor, background, scale }
 */
export function renderDrawFrameSvg(layout, drawOptions, timeSec, styleOptions) {
  let fillColor = '#ffffff';
  let background = null;
  let scale = 1;
  if (styleOptions !== undefined) {
    if (styleOptions.fillColor !== undefined) {
      fillColor = styleOptions.fillColor;
    }
    if (styleOptions.background !== undefined) {
      background = styleOptions.background;
    }
    if (styleOptions.scale !== undefined) {
      scale = styleOptions.scale;
    }
  }
  const fillCss = cssColor(fillColor);
  let strokeCss = fillCss;
  if (drawOptions.strokeColor !== null) {
    strokeCss = cssColor(drawOptions.strokeColor);
  }
  const strokeWidth = drawOptions.strokeWidth;
  const isPathOrder = drawOptions.direction === 'path-order';

  let defs = '';
  let body = '';

  if (background !== null && background !== undefined) {
    let bgColor = '#00000099';
    if (background.color !== undefined) {
      bgColor = background.color;
    }
    let radius = 0;
    if (background.radius !== undefined) {
      radius = background.radius;
    }
    body =
      body + '<rect x="0" y="0" width="' + layout.width + '" height="' + layout.height + '" rx="' + n(radius * scale, 2) +
      '" fill="' + cssColor(bgColor) + '"/>';
  }

  for (let i = 0; i < layout.glyphs.length; i = i + 1) {
    const glyph = layout.glyphs[i];
    const groupIndex = text_svg_g(glyph, layout, drawOptions);
    const startTime = groupIndex * drawOptions.stagger;
    const rawProgress = clamp((timeSec - startTime) / drawOptions.duration, 0, 1);
    const progress = easeValue(drawOptions.easing, rawProgress);

    if (progress <= 0) {
      continue;
    }

    if (isPathOrder === true) {
      // Reveal by animating stroke-dashoffset along the glyph outline length.
      if (drawOptions.mode === 'outline') {
        const dashOffset = glyph.pathLength * (1 - progress);
        body =
          body + '<path d="' + glyph.d + '" fill="none" stroke="' + strokeCss + '" stroke-width="' + n(strokeWidth, 2) +
          '" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="' + n(glyph.pathLength, 2) +
          '" stroke-dashoffset="' + n(dashOffset, 2) + '"/>';
      } else if (drawOptions.mode === 'sketch') {
        const strokeProgress = clamp(progress / 0.85, 0, 1);
        const dashOffset = glyph.pathLength * (1 - strokeProgress);
        const dashLen = Math.max(4, glyph.pathLength * 0.12);
        const gapLen = Math.max(1.5, strokeWidth * 0.8);
        const pattern = n(dashLen, 2) + ' ' + n(gapLen, 2);
        const offsetX = n(strokeWidth * 0.45, 2);
        const offsetY = n(strokeWidth * 0.35, 2);
        body =
          body + '<path d="' + glyph.d + '" fill="none" stroke="' + strokeCss + '" stroke-width="' + n(strokeWidth * 0.85, 2) +
          '" stroke-opacity="0.7" stroke-linecap="round" stroke-dasharray="' + n(glyph.pathLength, 2) +
          '" stroke-dashoffset="' + n(dashOffset, 2) + '" transform="translate(' + offsetX + ',' + offsetY + ')"/>';
        body =
          body + '<path d="' + glyph.d + '" fill="none" stroke="' + strokeCss + '" stroke-width="' + n(strokeWidth, 2) +
          '" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="' + pattern + ' ' + n(glyph.pathLength, 2) +
          '" stroke-dashoffset="' + n(dashOffset, 2) + '"/>';
        if (progress > 0.85) {
          const fillAlpha = clamp((progress - 0.85) / 0.15, 0, 1) * 0.35;
          body = body + '<path d="' + glyph.d + '" fill="' + fillCss + '" fill-opacity="' + n(fillAlpha, 3) + '"/>';
        }
      } else {
        // fill-after (default): draw outline from 0..0.75, then fade fill in from 0.75..1.0.
        const strokeProgress = clamp(progress / 0.75, 0, 1);
        const dashOffset = glyph.pathLength * (1 - strokeProgress);
        const strokeOpacity = clamp(1 - (progress - 0.75) / 0.25, 0, 1);
        if (progress > 0.75) {
          const fillOpacity = clamp((progress - 0.75) / 0.25, 0, 1);
          body = body + '<path d="' + glyph.d + '" fill="' + fillCss + '" fill-opacity="' + n(fillOpacity, 3) + '"/>';
        }
        if (strokeOpacity > 0.01) {
          body =
            body + '<path d="' + glyph.d + '" fill="none" stroke="' + strokeCss + '" stroke-width="' + n(strokeWidth, 2) +
            '" stroke-opacity="' + n(strokeOpacity, 3) + '" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="' +
            n(glyph.pathLength, 2) + '" stroke-dashoffset="' + n(dashOffset, 2) + '"/>';
        }
      }
    } else {
      // Directional clip reveal: clip rect grows from 0 to full glyph bbox in the requested direction.
      const pad = strokeWidth * 2 + 2;
      const bx = glyph.bbox.x1 - pad;
      const by = glyph.bbox.y1 - pad;
      const bw = Math.max(1, glyph.bbox.x2 - glyph.bbox.x1 + pad * 2);
      const bh = Math.max(1, glyph.bbox.y2 - glyph.bbox.y1 + pad * 2);

      let clipX = bx;
      let clipY = by;
      let clipW = bw;
      let clipH = bh;
      if (drawOptions.direction === 'bottom-to-top') {
        clipH = bh * progress;
        clipY = by + bh - clipH;
      } else if (drawOptions.direction === 'top-to-bottom') {
        clipH = bh * progress;
        clipY = by;
      } else if (drawOptions.direction === 'left-to-right') {
        clipW = bw * progress;
        clipX = bx;
      } else if (drawOptions.direction === 'right-to-left') {
        clipW = bw * progress;
        clipX = bx + bw - clipW;
      }

      const clipId = 'dc' + i;
      defs =
        defs + '<clipPath id="' + clipId + '"><rect x="' + n(clipX, 2) + '" y="' + n(clipY, 2) +
        '" width="' + n(clipW, 2) + '" height="' + n(clipH, 2) + '"/></clipPath>';

      if (drawOptions.mode === 'outline') {
        body =
          body + '<g clip-path="url(#' + clipId + ')"><path d="' + glyph.d + '" fill="none" stroke="' + strokeCss +
          '" stroke-width="' + n(strokeWidth, 2) + '" stroke-linejoin="round"/></g>';
      } else if (drawOptions.mode === 'sketch') {
        const offsetX = n(strokeWidth * 0.45, 2);
        const offsetY = n(strokeWidth * 0.35, 2);
        let fillTag = '';
        if (progress > 0.7) {
          const fillAlpha = clamp((progress - 0.7) / 0.3, 0, 1) * 0.35;
          fillTag = '<path d="' + glyph.d + '" fill="' + fillCss + '" fill-opacity="' + n(fillAlpha, 3) + '"/>';
        }
        body =
          body + '<g clip-path="url(#' + clipId + ')">' + fillTag +
          '<path d="' + glyph.d + '" fill="none" stroke="' + strokeCss + '" stroke-width="' + n(strokeWidth * 0.85, 2) +
          '" stroke-opacity="0.7" transform="translate(' + offsetX + ',' + offsetY + ')"/>' +
          '<path d="' + glyph.d + '" fill="none" stroke="' + strokeCss + '" stroke-width="' + n(strokeWidth, 2) +
          '" stroke-linejoin="round"/></g>';
      } else {
        // fill-after (default): clipped outline + solid fill fading in smoothly.
        const fillOpacity = clamp((progress - 0.25) / 0.75, 0, 1);
        const strokeOpacity = clamp(1 - (progress - 0.7) / 0.3, 0, 1);
        let inner = '<path d="' + glyph.d + '" fill="' + fillCss + '" fill-opacity="' + n(fillOpacity, 3) + '"/>';
        if (strokeOpacity > 0.01) {
          inner =
            inner + '<path d="' + glyph.d + '" fill="none" stroke="' + strokeCss + '" stroke-width="' + n(strokeWidth, 2) +
            '" stroke-opacity="' + n(strokeOpacity, 3) + '" stroke-linejoin="round"/>';
        }
        body = body + '<g clip-path="url(#' + clipId + ')">' + inner + '</g>';
      }
    }
  }

  let defsBlock = '';
  if (defs !== '') {
    defsBlock = '<defs>' + defs + '</defs>';
  }
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + layout.width + '" height="' + layout.height +
    '" viewBox="0 0 ' + layout.width + ' ' + layout.height + '">' + defsBlock + body + '</svg>'
  );
}
