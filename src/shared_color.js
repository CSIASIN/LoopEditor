// File: shared_color.js
// Called by: plugins/text.js (contrast check). Pure helper, no files, no FFmpeg.
// Calls: nothing.
//
// Colour maths for the contrast check (WCAG 2.1).
//   ratio = (L1 + 0.05) / (L2 + 0.05)   where L1 is the lighter relative luminance.
// Rules used by LoopEditor: normal text needs 4.5, large text needs 3.0.
// Large text = size 24 px or more, or size 19 px or more with bold weight.

import { getDebugger } from './shared_debug.js';

const NAMED_COLORS = {
  black: [0, 0, 0],
  white: [255, 255, 255],
  red: [255, 0, 0],
  green: [0, 128, 0],
  blue: [0, 0, 255],
  yellow: [255, 255, 0],
  gray: [128, 128, 128],
  grey: [128, 128, 128],
  orange: [255, 165, 0],
  purple: [128, 0, 128],
};

/**
 * Read a colour text and return { r, g, b, a } (r, g, b are 0..255, a is 0..1).
 * Allowed: #rgb, #rgba, #rrggbb, #rrggbbaa, rgb(r,g,b), rgba(r,g,b,a), 'transparent', and a few names.
 * Returns null when the text is not understood (for example an ffmpeg expression).
 */
export function parseColor(text) {
  if (typeof text !== 'string') {
    return null;
  }
  const value = text.trim().toLowerCase();
  if (value === 'transparent') {
    return { r: 0, g: 0, b: 0, a: 0 };
  }
  if (NAMED_COLORS[value] !== undefined) {
    const named = NAMED_COLORS[value];
    return { r: named[0], g: named[1], b: named[2], a: 1 };
  }

  // Step 1: test the text against the pattern "# followed by 3, 4, 6 or 8 hex digits".
  const hexMatch = /^#([0-9a-f]{3,8})$/.exec(value);
  if (hexMatch !== null) {
    let digits = hexMatch[1];
    if (digits.length === 3 || digits.length === 4) {
      // Short form: each digit is doubled, so "f80" means "ff8800".
      let longDigits = '';
      for (let i = 0; i < digits.length; i = i + 1) {
        longDigits = longDigits + digits[i] + digits[i];
      }
      digits = longDigits;
    }
    if (digits.length !== 6 && digits.length !== 8) {
      return null;
    }
    // Step 2: read each pair of hex digits as a base-16 number.
    const red = parseInt(digits.slice(0, 2), 16);
    const green = parseInt(digits.slice(2, 4), 16);
    const blue = parseInt(digits.slice(4, 6), 16);
    let alpha = 1;
    if (digits.length === 8) {
      alpha = parseInt(digits.slice(6, 8), 16) / 255;
    }
    return { r: red, g: green, b: blue, a: alpha };
  }

  const functionMatch = /^rgba?\(([^)]+)\)$/.exec(value);
  if (functionMatch !== null) {
    // Step 3: cut "10, 20, 30, 0.5" at every comma and read each piece as a number.
    const parts = functionMatch[1].split(',').map(function (piece) {
      return Number(piece.trim());
    });
    if (parts.length < 3) {
      return null;
    }
    let alpha = 1;
    if (parts.length >= 4) {
      alpha = parts[3];
    }
    return { r: parts[0], g: parts[1], b: parts[2], a: alpha };
  }
  return null;
}

/** Turn { r, g, b } (0..255) into "#rrggbb". */
export function toHex(color) {
  function twoDigits(channel) {
    // Step 1: round to a whole number, then write it in base 16.
    let text = Math.round(channel).toString(16);
    if (text.length < 2) {
      text = '0' + text;
    }
    return text;
  }
  return '#' + twoDigits(color.r) + twoDigits(color.g) + twoDigits(color.b);
}

/** Put a colour with alpha on top of an opaque background colour. Returns an opaque colour. */
export function flatten(color, background) {
  const alpha = color.a;
  return {
    r: color.r * alpha + background.r * (1 - alpha),
    g: color.g * alpha + background.g * (1 - alpha),
    b: color.b * alpha + background.b * (1 - alpha),
    a: 1,
  };
}

function channelToLinear(channel) {
  const fraction = channel / 255;
  if (fraction <= 0.03928) {
    return fraction / 12.92;
  }
  // Step 1: raise to the power 2.4 (the sRGB curve).
  return Math.pow((fraction + 0.055) / 1.055, 2.4);
}

/** Relative luminance, 0 (black) to 1 (white). */
export function relativeLuminance(color) {
  return 0.2126 * channelToLinear(color.r) + 0.7152 * channelToLinear(color.g) + 0.0722 * channelToLinear(color.b);
}

/** WCAG contrast ratio between two opaque colours, from 1 to 21. */
export function contrastRatio(first, second) {
  const firstLuminance = relativeLuminance(first);
  const secondLuminance = relativeLuminance(second);
  let lighter = firstLuminance;
  let darker = secondLuminance;
  if (secondLuminance > firstLuminance) {
    lighter = secondLuminance;
    darker = firstLuminance;
  }
  return (lighter + 0.05) / (darker + 0.05);
}

/** The minimum ratio for this text: 3.0 for large text, 4.5 for normal text. */
export function minimumRatioFor(sizePx, isBold) {
  if (sizePx >= 24) {
    return 3;
  }
  if (sizePx >= 19 && isBold === true) {
    return 3;
  }
  return 4.5;
}

/**
 * Check text colour against one or more possible background colours (a gradient has several).
 * The worst (lowest) ratio is used.
 * Returns { ok, ratio, minimum, suggestion, suggestionRatio, message } or null when a colour is not understood.
 */
export function checkContrast(textColorText, backgroundColorTexts, minimum) {
  const log = getDebugger('shared_color');
  const textColor = parseColor(textColorText);
  if (textColor === null) {
    log.trace('text colour not understood, contrast check skipped', { color: textColorText });
    return null;
  }
  const backgrounds = [];
  for (let i = 0; i < backgroundColorTexts.length; i = i + 1) {
    const parsed = parseColor(backgroundColorTexts[i]);
    if (parsed === null) {
      log.trace('background colour not understood, contrast check skipped', { color: backgroundColorTexts[i] });
      return null;
    }
    // A see-through background is shown over black (the default video background).
    backgrounds.push(flatten(parsed, { r: 0, g: 0, b: 0, a: 1 }));
  }
  if (backgrounds.length === 0) {
    return null;
  }

  function worstRatio(candidate) {
    let worst = 21;
    for (let i = 0; i < backgrounds.length; i = i + 1) {
      const solid = flatten(candidate, backgrounds[i]);
      const ratio = contrastRatio(solid, backgrounds[i]);
      if (ratio < worst) {
        worst = ratio;
      }
    }
    return worst;
  }

  const ratio = worstRatio(textColor);
  const white = { r: 255, g: 255, b: 255, a: 1 };
  const black = { r: 0, g: 0, b: 0, a: 1 };
  const whiteRatio = worstRatio(white);
  const blackRatio = worstRatio(black);
  let suggestion = '#ffffff';
  let suggestionRatio = whiteRatio;
  if (blackRatio > whiteRatio) {
    suggestion = '#000000';
    suggestionRatio = blackRatio;
  }

  const ok = ratio >= minimum;
  let message = '';
  if (ok === false) {
    message = 'contrast ' + ratio.toFixed(1) + ':1 (needs ' + minimum + ':1). Suggested colour ' + suggestion + ' gives ' + suggestionRatio.toFixed(1) + ':1.';
    if (suggestionRatio < minimum) {
      message = message + ' Neither black nor white is enough here: add a background box to the text.';
    }
  }
  return { ok: ok, ratio: ratio, minimum: minimum, suggestion: suggestion, suggestionRatio: suggestionRatio, message: message };
}
