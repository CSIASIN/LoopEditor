// File: js-engine/src/engine_1.b.js
// Child b of engine_1: evaluate animation-presets (transitions, 2D/3D motion, and line/word/char/decode text presets).
// Enforces backface-visibility: hidden on all 3D effects unless has_backside_color === true.
//
// Called by: engine_1.js
// Calls: engine_1.a.js, shared_debug.js

import { engine_1_a, clamp01, lerp, round2, escapeXml, seededRandom } from './engine_1.a.js';
import { getDebugger } from './shared_debug.js';

// computeDecodedText: scramble trailing characters while locking leading characters left to right.
function computeDecodedText(targetText, progress, charset, seed) {
  const safeText = String(targetText);
  const chars = safeText.split('');
  const lockedCount = Math.floor(clamp01(progress) * chars.length);
  const out = [];
  for (let i = 0; i < chars.length; i = i + 1) {
    const ch = chars[i];
    if (ch === ' ' || ch === '\n') {
      out.push(ch);
    } else if (i < lockedCount) {
      out.push(ch);
    } else {
      const pick = Math.floor(seededRandom(seed, i + Math.floor(progress * 24)) * charset.length);
      out.push(charset.charAt(pick));
    }
  }
  return out.join('');
}

// buildPresetSvg: generate a crisp SVG preview frame for animation-presets (works in Node & LoopEditor).
function buildPresetSvg(spec, state, width, height, customText) {
  const mp = spec.math_parameters;
  const cx = width / 2;
  const cy = height / 2;
  let accent = '#38bdf8';
  if (typeof mp.accent_color === 'string') {
    accent = mp.accent_color;
  } else if (typeof mp.flash_color === 'string') {
    accent = mp.flash_color;
  } else if (typeof mp.color_a === 'string') {
    accent = mp.color_a;
  }

  let body = '';
  if (mp.preset_kind === 'transition') {
    const splitA = mp.flash_color;
    let tint = accent;
    if (typeof splitA === 'string') {
      tint = splitA;
    }
    const barW = Math.max(40, width * 0.34);
    body = body + '<rect x="0" y="0" width="' + width + '" height="' + height + '" fill="#0f172a"/>';
    body = body + '<g transform="translate(' + round2(cx + state.transform.x) + ',' + round2(cy + state.transform.y) + ') rotate(' + round2(state.transform.rotateZ) + ') scale(' + round2(state.transform.scaleX) + ',' + round2(state.transform.scaleY) + ')">';
    body = body + '<rect x="' + round2(-barW) + '" y="' + round2(-height * 0.24) + '" width="' + round2(barW * 2) + '" height="' + round2(height * 0.48) + '" rx="24" fill="' + escapeXml(tint) + '" fill-opacity="' + round2(Math.max(0.25, state.opacity)) + '"/>';
    body = body + '<text x="0" y="14" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="38" fill="#ffffff">' + escapeXml(spec.display_name) + '</text>';
    body = body + '</g>';
  } else if (mp.preset_kind === 'text' || mp.preset_kind === 'text-3d') {
    let textValue = mp.sample_text;
    if (typeof customText === 'string' && customText !== '') {
      textValue = customText;
    }
    if (state.decodedText !== null) {
      textValue = state.decodedText;
    }
    // Step 1: split multi-line text so each line sits neatly inside the SVG.
    const lines = String(textValue).split('\n');
    const lineGap = 62;
    const startY = cy - ((lines.length - 1) * lineGap) / 2 + 16;
    body = body + '<g opacity="' + round2(state.opacity) + '" transform="translate(' + round2(state.transform.x) + ',' + round2(state.transform.y) + ') scale(' + round2(state.transform.scaleX) + ',' + round2(state.transform.scaleY) + ')">';
    for (let i = 0; i < lines.length; i = i + 1) {
      body = body + '<text x="' + round2(cx) + '" y="' + round2(startY + i * lineGap) + '" text-anchor="middle" font-family="Arial, sans-serif" font-weight="800" font-size="52" letter-spacing="' + round2(state.letterSpacingEm * 40) + '" fill="' + escapeXml(accent) + '">' + escapeXml(lines[i]) + '</text>';
    }
    body = body + '</g>';
  } else {
    const boxW = Math.round(width * 0.36);
    const boxH = Math.round(height * 0.36);
    body = body + '<g opacity="' + round2(state.opacity) + '" transform="translate(' + round2(cx + state.transform.x) + ',' + round2(cy + state.transform.y) + ') rotate(' + round2(state.transform.rotateZ) + ') scale(' + round2(state.transform.scaleX) + ',' + round2(state.transform.scaleY) + ')">';
    body = body + '<rect x="' + round2(-boxW / 2) + '" y="' + round2(-boxH / 2) + '" width="' + boxW + '" height="' + boxH + '" rx="24" fill="' + escapeXml(accent) + '" stroke="#ffffff" stroke-width="4"/>';
    body = body + '<text x="0" y="10" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="28" fill="#0f172a">' + escapeXml(spec.catalog_id) + '</text>';
    body = body + '</g>';
  }

  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '">' + body + '</svg>';
}

// engine_1_b: evaluate an animation-preset spec at progress in [0, 1].
export function engine_1_b(spec, rawProgress, options) {
  const log = getDebugger('engine_1_b');
  const p = clamp01(rawProgress);
  const mp = spec.math_parameters;
  let opts = {};
  if (options !== undefined && options !== null) {
    opts = options;
  }
  let width = 640;
  if (typeof opts.width === 'number') {
    width = opts.width;
  }
  let height = 360;
  if (typeof opts.height === 'number') {
    height = opts.height;
  }

  const eased = engine_1_a(mp.easing, p, mp);
  log.enter({ catalogId: spec.catalog_id, mode: mp.motion_mode || mp.transition_mode, progress: round2(p) });

  const transform = {
    x: 0,
    y: 0,
    z: 0,
    scaleX: 1,
    scaleY: 1,
    rotateX: 0,
    rotateY: 0,
    rotateZ: 0,
    skewX: 0,
    perspective: 0,
  };
  let opacity = 1;
  let blurPx = 0;
  let chromaPx = 0;
  let letterSpacingEm = 0;
  let decodedText = null;

  if (mp.preset_kind === 'transition') {
    if (mp.transition_mode === 'light-leak-organic') {
      const bell = Math.sin(p * Math.PI);
      transform.scaleX = lerp(mp.scale_from, mp.scale_to, eased);
      transform.scaleY = transform.scaleX;
      blurPx = mp.blur_peak * bell;
      opacity = bell * 0.92;
    } else if (mp.transition_mode === 'blur-chroma-split') {
      const bell = Math.sin(p * Math.PI);
      transform.scaleX = lerp(mp.scale_from, mp.scale_to, bell);
      transform.scaleY = transform.scaleX;
      blurPx = mp.blur_peak * bell;
      chromaPx = mp.chroma_offset_px * bell;
      opacity = 1 - 0.55 * bell;
    } else if (mp.transition_mode === 'camera-pan') {
      transform.x = lerp(mp.offset_x_from, mp.offset_x_to, eased);
      blurPx = mp.motion_blur * Math.sin(p * Math.PI);
    } else if (mp.transition_mode === 'camera-roll') {
      transform.rotateZ = lerp(mp.rotation_from, mp.rotation_to, eased);
      transform.scaleX = lerp(mp.scale_from, mp.scale_to, Math.sin(p * Math.PI));
      transform.scaleY = transform.scaleX;
      blurPx = mp.blur_peak * Math.sin(p * Math.PI);
    } else if (mp.transition_mode === 'split-horizontal') {
      transform.x = lerp(mp.offset_x_from, mp.offset_x_to, eased);
      opacity = lerp(0.45, 1.0, eased);
    } else if (mp.transition_mode === 'camera-zoom-in') {
      transform.scaleX = lerp(mp.scale_from, mp.scale_to, eased);
      transform.scaleY = transform.scaleX;
      blurPx = mp.blur_peak * Math.sin(p * Math.PI);
      chromaPx = mp.chroma_offset_px * Math.sin(p * Math.PI);
    }
  } else if (mp.preset_kind === 'motion') {
    if (mp.motion_mode === 'blur-wave-warp') {
      blurPx = mp.blur_peak * (1 - Math.sin(p * Math.PI));
      transform.skewX = Math.sin(p * Math.PI * 2 * mp.wave_frequency) * mp.skew_x_deg;
      opacity = lerp(mp.opacity_from, mp.opacity_to, Math.min(1, p * 2));
    } else if (mp.motion_mode === 'cosine-position') {
      const wave = Math.cos(p * Math.PI * 2 * mp.frequency_hz + mp.phase_offset_rad);
      transform.x = mp.amplitude_x_px * wave;
      transform.y = mp.amplitude_y_px * Math.sin(p * Math.PI * 2 * mp.frequency_hz);
    } else if (mp.motion_mode === 'wiggle-scale-xy') {
      transform.scaleX = 1 + mp.scale_x_amplitude * Math.sin(p * Math.PI * 2 * mp.frequency_hz);
      transform.scaleY = 1 + mp.scale_y_amplitude * Math.cos(p * Math.PI * 2 * mp.frequency_hz + 1.1);
    } else if (mp.motion_mode === 'chroma-split-2color') {
      chromaPx = mp.chroma_offset_px * Math.abs(Math.sin(p * Math.PI * 2 * mp.pulse_hz));
    } else if (mp.motion_mode === 'bounce-in') {
      transform.y = lerp(mp.offset_y_from, mp.offset_y_to, eased);
      transform.scaleX = lerp(mp.scale_from, mp.scale_to, eased);
      transform.scaleY = transform.scaleX;
      opacity = clamp01(lerp(mp.opacity_from, mp.opacity_to, p * 2.5));
    } else if (mp.motion_mode === 'overshoot-rotate-scale') {
      transform.rotateZ = lerp(mp.rotation_from, mp.rotation_to, eased);
      transform.scaleX = Math.max(0.05, lerp(mp.scale_from, mp.scale_to, eased));
      transform.scaleY = transform.scaleX;
      opacity = clamp01(p * 2.5);
    }
  } else if (mp.preset_kind === 'motion-3d') {
    transform.perspective = mp.perspective_px;
    if (mp.motion_mode === 'rotate-3d-distant-null') {
      transform.rotateX = lerp(mp.rotate_x_from, mp.rotate_x_to, eased);
      transform.rotateY = lerp(mp.rotate_y_from, mp.rotate_y_to, eased);
      transform.z = lerp(mp.translate_z_from, mp.translate_z_to, eased);
      opacity = clamp01(p * 2.4);
    } else if (mp.motion_mode === 'position-rotate-3d') {
      transform.x = lerp(mp.offset_x_from, mp.offset_x_to, eased);
      transform.rotateY = lerp(mp.rotate_y_from, mp.rotate_y_to, eased);
      transform.rotateZ = lerp(mp.rotate_z_from, mp.rotate_z_to, eased);
      transform.z = lerp(mp.translate_z_from, mp.translate_z_to, eased);
      opacity = clamp01(p * 2.4);
    }
  } else if (mp.preset_kind === 'text') {
    let baseText = mp.sample_text;
    if (typeof opts.text === 'string' && opts.text !== '') {
      baseText = opts.text;
    }
    if (mp.motion_mode === 'decode-stop') {
      decodedText = computeDecodedText(baseText, p, mp.charset, 2961);
    } else if (mp.motion_mode === 'flicker-fade') {
      opacity = Math.max(mp.opacity_floor, eased);
      decodedText = baseText;
    } else if (mp.motion_mode === 'line-overshoot-slide') {
      transform.y = lerp(mp.offset_y_from, mp.offset_y_to, eased);
      opacity = clamp01(p * 2.2);
      decodedText = baseText;
    } else if (mp.motion_mode === 'line-fade-scale-tracking') {
      transform.scaleX = lerp(mp.scale_from, mp.scale_to, eased);
      transform.scaleY = transform.scaleX;
      letterSpacingEm = lerp(mp.tracking_from_em, mp.tracking_to_em, eased);
      opacity = clamp01(p * 2.0);
      decodedText = baseText;
    } else if (mp.motion_mode === 'word-alternate-y') {
      transform.y = lerp(mp.offset_y_from, 0, eased);
      opacity = clamp01(p * 2.0);
      decodedText = baseText;
    } else if (mp.motion_mode === 'char-flicker-rise') {
      transform.y = lerp(mp.offset_y_from, mp.offset_y_to, p);
      opacity = clamp01(eased);
      decodedText = baseText;
    }
  } else if (mp.preset_kind === 'text-3d') {
    let baseText = mp.sample_text;
    if (typeof opts.text === 'string' && opts.text !== '') {
      baseText = opts.text;
    }
    transform.perspective = mp.perspective_px;
    transform.rotateY = lerp(mp.rotate_y_from, mp.rotate_y_to, eased);
    transform.scaleX = Math.max(0.05, lerp(mp.scale_from, mp.scale_to, eased));
    transform.scaleY = transform.scaleX;
    opacity = clamp01(p * 2.2);
    decodedText = baseText;
  }

  let backfaceVisibility = 'visible';
  let transformStyle = 'flat';
  if (spec.is_3d === true && spec.has_backside_color !== true) {
    backfaceVisibility = 'hidden';
    transformStyle = 'preserve-3d';
  }

  const cssParts = [];
  if (transform.perspective > 0) {
    cssParts.push('perspective(' + round2(transform.perspective) + 'px)');
  }
  cssParts.push('translate3d(' + round2(transform.x) + 'px, ' + round2(transform.y) + 'px, ' + round2(transform.z) + 'px)');
  if (transform.rotateX !== 0) {
    cssParts.push('rotateX(' + round2(transform.rotateX) + 'deg)');
  }
  if (transform.rotateY !== 0) {
    cssParts.push('rotateY(' + round2(transform.rotateY) + 'deg)');
  }
  if (transform.rotateZ !== 0) {
    cssParts.push('rotateZ(' + round2(transform.rotateZ) + 'deg)');
  }
  if (transform.skewX !== 0) {
    cssParts.push('skewX(' + round2(transform.skewX) + 'deg)');
  }
  cssParts.push('scale(' + round2(transform.scaleX) + ', ' + round2(transform.scaleY) + ')');

  let filterText = 'none';
  if (blurPx > 0.05) {
    filterText = 'blur(' + round2(blurPx) + 'px)';
  }

  const state = {
    catalogId: spec.catalog_id,
    categoryGroup: spec.category_group,
    progress: round2(p),
    easedProgress: round2(eased),
    transform: transform,
    cssTransform: cssParts.join(' '),
    transformStyle: transformStyle,
    backfaceVisibility: backfaceVisibility,
    opacity: round2(clamp01(opacity)),
    filter: filterText,
    chromaOffsetPx: round2(chromaPx),
    letterSpacingEm: round2(letterSpacingEm),
    decodedText: decodedText,
    counterText: null,
  };
  state.svgMarkup = buildPresetSvg(spec, state, width, height, opts.text);
  log.exit({ backfaceVisibility: backfaceVisibility, opacity: state.opacity });
  return state;
}
