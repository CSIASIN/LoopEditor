// File: js-engine/src/engine_1.c.js
// Child c of engine_1: compose motion-templates (essential typography, 3D titles, social media,
// cinematic titles, timers & counters, scale titles) into crisp time-parameterized SVG markup.
//
// Called by: engine_1.js, effects/effects_1.b.js
// Calls: engine_1.a.js, shared_debug.js

import { engine_1_a, clamp01, lerp, round2, escapeXml } from './engine_1.a.js';
import { getDebugger } from './shared_debug.js';

function padTwo(numberValue) {
  const n = Math.floor(Math.max(0, numberValue));
  if (n < 10) {
    return '0' + String(n);
  }
  return String(n);
}

function formatTimerValue(ts, progress) {
  const current = lerp(ts.start_value, ts.end_value, progress);
  if (ts.format === 'hh:mm:ss') {
    const hrs = Math.floor(current / 3600);
    const mins = Math.floor((current % 3600) / 60);
    const secs = Math.floor(current % 60);
    return padTwo(hrs) + ':' + padTwo(mins) + ':' + padTwo(secs);
  } else if (ts.format === 'mm:ss') {
    const mins = Math.floor(current / 60);
    const secs = Math.floor(current % 60);
    return padTwo(mins) + ':' + padTwo(secs);
  } else if (ts.format === 'percent') {
    return String(Math.round(current)) + '%';
  } else if (ts.format === 'MMM DD') {
    return ts.month_label + ' ' + padTwo(current);
  } else if (ts.format === 'rating') {
    return current.toFixed(1) + ' / ' + String(ts.max_stars);
  } else if (ts.format === 'number-plus') {
    // Step 1: format integer with commas for readability.
    return Math.round(current).toLocaleString('en-US') + '+';
  }
  return String(Math.round(current));
}

// engine_1_c: evaluate and render a motion-template spec at progress in [0, 1].
export function engine_1_c(spec, rawProgress, options) {
  const log = getDebugger('engine_1_c');
  const p = clamp01(rawProgress);
  const ts = spec.template_spec;
  let opts = {};
  if (options !== undefined && options !== null) {
    opts = options;
  }
  let width = 800;
  if (typeof opts.width === 'number') {
    width = opts.width;
  }
  let height = 450;
  if (typeof opts.height === 'number') {
    height = opts.height;
  }
  const cx = width / 2;
  const cy = height / 2;
  const eased = engine_1_a('ease-out', p, {});
  const primary = opts.primaryColor || ts.primary_color || '#ffffff';
  const accent = opts.accentColor || ts.accent_color || '#38bdf8';

  log.enter({ catalogId: spec.catalog_id, kind: ts.template_kind, progress: round2(p) });

  let lines = [];
  if (Array.isArray(ts.lines)) {
    lines = ts.lines.slice();
  }
  if (typeof opts.text === 'string' && opts.text !== '') {
    lines = opts.text.split('\n');
  }

  let body = '';
  let counterText = null;
  let rotateX = 0;
  let rotateY = 0;
  let scale = 1;
  let shiftY = 0;
  let perspective = 0;

  if (ts.template_kind === 'essential-typography') {
    const boxW = Math.round(width * 0.72);
    const boxH = Math.round(Math.max(110, lines.length * 64 + 46));
    const bx = Math.round(cx - boxW / 2);
    const by = Math.round(cy - boxH / 2);
    const revealW = Math.round(boxW * eased);
    const bgFill = ts.background_color || 'none';
    const radius = ts.corner_radius || 0;
    const strokeW = ts.border_width || 0;

    if (ts.box_style === 'underline-rule') {
      const ruleY = Math.round(cy + 36);
      body = body + '<rect x="' + bx + '" y="' + ruleY + '" width="' + revealW + '" height="' + Math.max(4, strokeW) + '" fill="' + escapeXml(accent) + '"/>';
    } else if (ts.box_style === 'outline-callout') {
      body = body + '<line x1="' + round2(bx - 56) + '" y1="' + round2(by + boxH + 40) + '" x2="' + bx + '" y2="' + round2(by + boxH / 2) + '" stroke="' + escapeXml(accent) + '" stroke-width="4"/>';
      body = body + '<circle cx="' + round2(bx - 56) + '" cy="' + round2(by + boxH + 40) + '" r="8" fill="' + escapeXml(accent) + '"/>';
      body = body + '<rect x="' + bx + '" y="' + by + '" width="' + boxW + '" height="' + boxH + '" rx="' + radius + '" fill="' + escapeXml(bgFill) + '" stroke="' + escapeXml(accent) + '" stroke-width="' + strokeW + '" opacity="' + round2(eased) + '"/>';
    } else if (ts.box_style === 'outline-rounded-quote') {
      body = body + '<rect x="' + bx + '" y="' + by + '" width="' + boxW + '" height="' + boxH + '" rx="' + radius + '" fill="' + escapeXml(bgFill) + '" stroke="' + escapeXml(accent) + '" stroke-width="' + strokeW + '" opacity="' + round2(eased) + '"/>';
      body = body + '<text x="' + round2(bx + 26) + '" y="' + round2(by + 58) + '" font-family="Georgia, serif" font-size="84" font-weight="700" fill="' + escapeXml(accent) + '">“</text>';
    } else {
      body = body + '<rect x="' + bx + '" y="' + by + '" width="' + boxW + '" height="' + boxH + '" rx="' + radius + '" fill="' + escapeXml(bgFill) + '" stroke="' + escapeXml(accent) + '" stroke-width="' + strokeW + '" opacity="' + round2(eased) + '"/>';
      if (ts.box_style === 'outline-lower-third') {
        body = body + '<rect x="' + bx + '" y="' + by + '" width="12" height="' + boxH + '" fill="' + escapeXml(accent) + '"/>';
      }
    }

    const textStartY = cy - ((lines.length - 1) * 48) / 2 + 12;
    for (let i = 0; i < lines.length; i = i + 1) {
      let fontSize = 40;
      if (i > 0) {
        fontSize = 26;
      }
      body = body + '<text x="' + round2(cx) + '" y="' + round2(textStartY + i * 48 + (1 - eased) * 18) + '" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="' + fontSize + '" fill="' + escapeXml(primary) + '" opacity="' + round2(eased) + '">' + escapeXml(lines[i]) + '</text>';
    }
  } else if (ts.template_kind === '3d-title') {
    perspective = ts.perspective_px || 900;
    rotateX = lerp(ts.rotate_x_from || 0, 0, eased);
    rotateY = lerp(ts.rotate_y_from || 0, 0, eased);
    scale = lerp(ts.zoom_from || 1.2, 1.0, eased);
    const extrude = ts.extrude_color || '#0f172a';
    const lineGap = 62;
    const startY = cy - ((lines.length - 1) * lineGap) / 2 + 18;
    for (let i = 0; i < lines.length; i = i + 1) {
      let size = 56;
      if (lines.length >= 3) {
        size = 48;
      }
      let letterSpacing = 2;
      if (typeof ts.kerning_from_em === 'number') {
        letterSpacing = lerp(ts.kerning_from_em * 30, 3, eased);
      }
      const lineY = startY + i * lineGap;
      // Draw crisp multi-step extruded shadow to represent 3D depth in flat SVG.
      for (let d = 6; d >= 1; d = d - 1) {
        body = body + '<text x="' + round2(cx + d * 1.4) + '" y="' + round2(lineY + d * 1.4) + '" text-anchor="middle" font-family="Arial, sans-serif" font-weight="900" font-size="' + size + '" letter-spacing="' + round2(letterSpacing) + '" fill="' + escapeXml(extrude) + '">' + escapeXml(lines[i]) + '</text>';
      }
      let lineFill = primary;
      if (i === 1) {
        lineFill = accent;
      }
      body = body + '<text x="' + round2(cx) + '" y="' + round2(lineY) + '" text-anchor="middle" font-family="Arial, sans-serif" font-weight="900" font-size="' + size + '" letter-spacing="' + round2(letterSpacing) + '" fill="' + escapeXml(lineFill) + '">' + escapeXml(lines[i]) + '</text>';
    }
  } else if (ts.template_kind === 'cinematic-title') {
    const glow = ts.glow_radius || 0;
    const lineGap = 58;
    const startY = cy - ((lines.length - 1) * lineGap) / 2 + 14;
    if (glow > 0) {
      body = body + '<defs><filter id="cg-' + spec.catalog_id + '"><feGaussianBlur stdDeviation="' + Math.round(glow * 0.45) + '" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>';
    }
    const barW = Math.round(width * 0.54 * eased);
    body = body + '<rect x="' + round2(cx - barW / 2) + '" y="' + round2(startY - 56) + '" width="' + barW + '" height="3" fill="' + escapeXml(accent) + '"/>';
    body = body + '<rect x="' + round2(cx - barW / 2) + '" y="' + round2(startY + (lines.length - 1) * lineGap + 24) + '" width="' + barW + '" height="3" fill="' + escapeXml(accent) + '"/>';
    for (let i = 0; i < lines.length; i = i + 1) {
      let spacing = 6;
      if (ts.fx_style === 'wide-kerning') {
        spacing = lerp(28, 12, eased);
      }
      let filterAttr = '';
      if (glow > 0) {
        filterAttr = ' filter="url(#cg-' + spec.catalog_id + ')"';
      }
      let fillColor = primary;
      if (ts.fx_style === 'neon' && i === 1) {
        fillColor = accent;
      }
      body = body + '<text x="' + round2(cx) + '" y="' + round2(startY + i * lineGap) + '" text-anchor="middle" font-family="Arial, sans-serif" font-weight="800" font-size="44" letter-spacing="' + round2(spacing) + '" fill="' + escapeXml(fillColor) + '" opacity="' + round2(eased) + '"' + filterAttr + '>' + escapeXml(lines[i]) + '</text>';
    }
  } else if (ts.template_kind === 'social-media') {
    const cardW = Math.round(width * 0.74);
    const cardH = 112;
    const x0 = Math.round(cx - cardW / 2);
    const y0 = Math.round(cy - cardH / 2 + (1 - eased) * 28);
    body = body + '<rect x="' + x0 + '" y="' + y0 + '" width="' + cardW + '" height="' + cardH + '" rx="22" fill="#0f172a" fill-opacity="0.92" stroke="' + escapeXml(accent) + '" stroke-width="3" opacity="' + round2(eased) + '"/>';
    body = body + '<circle cx="' + round2(x0 + 58) + '" cy="' + round2(y0 + cardH / 2) + '" r="34" fill="' + escapeXml(accent) + '"/>';
    let glyph = '★';
    if (ts.platform === 'youtube') {
      glyph = '▶';
    } else if (ts.platform === 'x') {
      glyph = '𝕏';
    } else if (ts.platform === 'instagram') {
      glyph = '◎';
    } else if (ts.platform === 'tiktok') {
      glyph = '♪';
    } else if (ts.variant === 'dislike-icon-pop') {
      glyph = '↓';
    }
    body = body + '<text x="' + round2(x0 + 58) + '" y="' + round2(y0 + cardH / 2 + 11) + '" text-anchor="middle" font-family="Arial, sans-serif" font-size="30" font-weight="700" fill="#ffffff">' + escapeXml(glyph) + '</text>';
    body = body + '<text x="' + round2(x0 + 112) + '" y="' + round2(y0 + 48) + '" font-family="Arial, sans-serif" font-size="28" font-weight="800" fill="' + escapeXml(primary) + '">' + escapeXml(ts.handle) + '</text>';
    body = body + '<text x="' + round2(x0 + 112) + '" y="' + round2(y0 + 78) + '" font-family="Arial, sans-serif" font-size="18" fill="#cbd5e1">' + escapeXml(ts.subtitle) + '</text>';
    const pillW = 142;
    const pillX = x0 + cardW - pillW - 22;
    body = body + '<rect x="' + pillX + '" y="' + round2(y0 + 32) + '" width="' + pillW + '" height="48" rx="24" fill="' + escapeXml(accent) + '"/>';
    body = body + '<text x="' + round2(pillX + pillW / 2) + '" y="' + round2(y0 + 62) + '" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" font-weight="800" fill="#ffffff">' + escapeXml(ts.cta_label) + '</text>';
  } else if (ts.template_kind === 'timer-counter') {
    counterText = formatTimerValue(ts, p);
    const bgColor = ts.background_color || '#0f172a';
    if (ts.widget_style === 'circle-dashes') {
      const r = 104;
      const dashes = ts.dash_count || 24;
      const activeDashes = Math.round(dashes * p);
      for (let i = 0; i < dashes; i = i + 1) {
        const angle = (i / dashes) * Math.PI * 2 - Math.PI / 2;
        const x1 = cx + Math.cos(angle) * (r - 16);
        const y1 = cy + Math.sin(angle) * (r - 16);
        const x2 = cx + Math.cos(angle) * r;
        const y2 = cy + Math.sin(angle) * r;
        let stroke = '#334155';
        if (i <= activeDashes) {
          stroke = accent;
        }
        body = body + '<line x1="' + round2(x1) + '" y1="' + round2(y1) + '" x2="' + round2(x2) + '" y2="' + round2(y2) + '" stroke="' + escapeXml(stroke) + '" stroke-width="8" stroke-linecap="round"/>';
      }
      body = body + '<text x="' + round2(cx) + '" y="' + round2(cy + 14) + '" text-anchor="middle" font-family="monospace" font-size="46" font-weight="700" fill="' + escapeXml(primary) + '">' + escapeXml(counterText) + '</text>';
      body = body + '<text x="' + round2(cx) + '" y="' + round2(cy + 42) + '" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" letter-spacing="2" fill="' + escapeXml(accent) + '">' + escapeXml(ts.label) + '</text>';
    } else if (ts.widget_style === 'rect-progress') {
      const barW = Math.round(width * 0.66);
      const barX = Math.round(cx - barW / 2);
      const barY = Math.round(cy - 14);
      body = body + '<rect x="' + barX + '" y="' + barY + '" width="' + barW + '" height="34" rx="17" fill="' + escapeXml(bgColor) + '"/>';
      body = body + '<rect x="' + barX + '" y="' + barY + '" width="' + round2(barW * p) + '" height="34" rx="17" fill="' + escapeXml(accent) + '"/>';
      body = body + '<text x="' + round2(cx) + '" y="' + round2(barY - 22) + '" text-anchor="middle" font-family="Arial, sans-serif" font-size="22" font-weight="700" fill="#ffffff">' + escapeXml(ts.label + ' — ' + counterText) + '</text>';
    } else {
      const cardW = Math.round(width * 0.56);
      const cardH = 148;
      const x0 = Math.round(cx - cardW / 2);
      const y0 = Math.round(cy - cardH / 2);
      body = body + '<rect x="' + x0 + '" y="' + y0 + '" width="' + cardW + '" height="' + cardH + '" rx="22" fill="' + escapeXml(bgColor) + '" stroke="' + escapeXml(accent) + '" stroke-width="3"/>';
      body = body + '<text x="' + round2(cx) + '" y="' + round2(y0 + 42) + '" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" font-weight="700" letter-spacing="3" fill="' + escapeXml(accent) + '">' + escapeXml(ts.label) + '</text>';
      body = body + '<text x="' + round2(cx) + '" y="' + round2(y0 + 106) + '" text-anchor="middle" font-family="monospace" font-size="52" font-weight="800" fill="' + escapeXml(primary) + '">' + escapeXml(counterText) + '</text>';
    }
  } else if (ts.template_kind === 'scale-title') {
    const easeVal = engine_1_a(ts.easing || 'linear', p, { overshoot_amount: 1.5 });
    scale = lerp(0.55, 1.0, easeVal);
    if (ts.entry_style === 'drop') {
      shiftY = lerp(-90, 0, easeVal);
    }
    const cardW = Math.round(width * 0.64);
    const cardH = Math.round(Math.max(106, lines.length * 52 + 44));
    const bx = Math.round(cx - cardW / 2);
    const by = Math.round(cy - cardH / 2);
    let rx = 14;
    if (ts.entry_style === 'bubble') {
      rx = 44;
    }
    body = body + '<g transform="translate(' + round2(cx) + ',' + round2(cy + shiftY) + ') scale(' + round2(Math.max(0.1, scale)) + ') translate(' + round2(-cx) + ',' + round2(-cy) + ')">';
    body = body + '<rect x="' + bx + '" y="' + by + '" width="' + cardW + '" height="' + cardH + '" rx="' + rx + '" fill="' + escapeXml(ts.background_color || '#1e293b') + '" stroke="' + escapeXml(accent) + '" stroke-width="4"/>';
    if (ts.entry_style === 'bubble') {
      body = body + '<polygon points="' + round2(cx - 20) + ',' + round2(by + cardH) + ' ' + round2(cx + 18) + ',' + round2(by + cardH) + ' ' + round2(cx - 8) + ',' + round2(by + cardH + 28) + '" fill="' + escapeXml(ts.background_color || '#fef3c7') + '"/>';
    }
    const textStartY = cy - ((lines.length - 1) * 44) / 2 + 12;
    for (let i = 0; i < lines.length; i = i + 1) {
      body = body + '<text x="' + round2(cx) + '" y="' + round2(textStartY + i * 44) + '" text-anchor="middle" font-family="Arial, sans-serif" font-weight="800" font-size="38" fill="' + escapeXml(primary) + '">' + escapeXml(lines[i]) + '</text>';
    }
    body = body + '</g>';
  }

  let backfaceVisibility = 'visible';
  let transformStyle = 'flat';
  if (spec.is_3d === true && spec.has_backside_color !== true) {
    backfaceVisibility = 'hidden';
    transformStyle = 'preserve-3d';
  }

  const cssParts = [];
  if (perspective > 0) {
    cssParts.push('perspective(' + round2(perspective) + 'px)');
  }
  cssParts.push('translate3d(0px, ' + round2(shiftY) + 'px, 0px)');
  if (rotateX !== 0) {
    cssParts.push('rotateX(' + round2(rotateX) + 'deg)');
  }
  if (rotateY !== 0) {
    cssParts.push('rotateY(' + round2(rotateY) + 'deg)');
  }
  cssParts.push('scale(' + round2(Math.max(0.05, scale)) + ')');

  const svgMarkup = '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '">' + body + '</svg>';
  log.exit({ kind: ts.template_kind, backfaceVisibility: backfaceVisibility });
  return {
    catalogId: spec.catalog_id,
    categoryGroup: spec.category_group,
    progress: round2(p),
    easedProgress: round2(eased),
    transform: { x: 0, y: shiftY, z: 0, scaleX: scale, scaleY: scale, rotateX: rotateX, rotateY: rotateY, rotateZ: 0, skewX: 0, perspective: perspective },
    cssTransform: cssParts.join(' '),
    transformStyle: transformStyle,
    backfaceVisibility: backfaceVisibility,
    opacity: 1,
    filter: 'none',
    chromaOffsetPx: 0,
    letterSpacingEm: 0,
    decodedText: null,
    counterText: counterText,
    svgMarkup: svgMarkup,
  };
}
