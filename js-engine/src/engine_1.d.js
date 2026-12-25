// File: js-engine/src/engine_1.d.js
// Child d of engine_1: 100% original MIT-licensed procedural SVG renderer for visual-assets:
//   2D special effects, shape elements, overlays, hand-drawn arrows/glyphs,
//   backgrounds, animated textures, vector icons, and edgy/outlined/colorful illustrations.
//
// Called by: engine_1.js, effects/effects_1.c.js
// Calls: engine_1.a.js, shared_debug.js

import { clamp01, round2, escapeXml, seededRandom } from './engine_1.a.js';
import { getDebugger } from './shared_debug.js';

function renderIllustrationSubject(subject, style, p, w, h, c1, c2, c3) {
  const cx = w / 2;
  const cy = h / 2;
  const bob = Math.sin(p * Math.PI * 2) * 8;
  let stroke = c2;
  let strokeW = 4;
  let fillMain = c1;
  let fillAlt = c3;
  let facet = false;

  if (style === 'outlined') {
    fillMain = 'none';
    fillAlt = 'none';
    stroke = c1;
    strokeW = 6;
  } else if (style === 'edgy') {
    stroke = c3;
    strokeW = 3;
    facet = true;
  } else if (style === 'colorful') {
    stroke = '#0f172a';
    strokeW = 3;
  }

  let g = '<g transform="translate(' + round2(cx) + ',' + round2(cy + bob) + ')">';
  if (subject === 'airport') {
    if (facet) {
      g = g + '<polygon points="-140,80 -60,-70 10,-70 10,80" fill="' + escapeXml(c2) + '" stroke="' + escapeXml(stroke) + '" stroke-width="' + strokeW + '"/>';
      g = g + '<polygon points="-40,80 10,-10 130,-10 150,80" fill="' + escapeXml(c1) + '" stroke="' + escapeXml(stroke) + '" stroke-width="' + strokeW + '"/>';
      g = g + '<polygon points="-90,-70 -50,-110 20,-110 10,-70" fill="' + escapeXml(c3) + '"/>';
    } else {
      g = g + '<rect x="-125" y="-50" width="90" height="130" rx="10" fill="' + escapeXml(fillMain) + '" stroke="' + escapeXml(stroke) + '" stroke-width="' + strokeW + '"/>';
      g = g + '<rect x="-25" y="0" width="160" height="80" rx="10" fill="' + escapeXml(fillAlt) + '" stroke="' + escapeXml(stroke) + '" stroke-width="' + strokeW + '"/>';
      g = g + '<rect x="-140" y="-85" width="120" height="35" rx="8" fill="' + escapeXml(fillAlt) + '" stroke="' + escapeXml(stroke) + '" stroke-width="' + strokeW + '"/>';
    }
    const planeX = -150 + p * 300;
    g = g + '<polygon points="' + round2(planeX) + ',-120 ' + round2(planeX + 46) + ',-112 ' + round2(planeX + 18) + ',-104" fill="' + escapeXml(c3) + '"/>';
  } else if (subject === 'smartphone') {
    if (facet) {
      g = g + '<polygon points="-76,-126 68,-118 82,118 -64,128" fill="' + escapeXml(c2) + '" stroke="' + escapeXml(c3) + '" stroke-width="4"/>';
      g = g + '<polygon points="-58,-96 54,-90 64,84 -48,92" fill="' + escapeXml(c1) + '"/>';
    } else {
      g = g + '<rect x="-74" y="-128" width="148" height="256" rx="26" fill="' + escapeXml(fillMain) + '" stroke="' + escapeXml(stroke) + '" stroke-width="' + strokeW + '"/>';
      g = g + '<rect x="-56" y="-96" width="112" height="186" rx="12" fill="' + escapeXml(fillAlt) + '" stroke="' + escapeXml(stroke) + '" stroke-width="' + Math.max(2, strokeW - 1) + '"/>';
    }
    g = g + '<rect x="-28" y="-114" width="56" height="8" rx="4" fill="' + escapeXml(stroke) + '"/>';
    g = g + '<circle cx="0" cy="108" r="10" fill="' + escapeXml(stroke) + '"/>';
  } else if (subject === 'coin') {
    const spinScale = Math.max(0.25, Math.abs(Math.cos(p * Math.PI * 2)));
    g = g + '<g transform="scale(' + round2(spinScale) + ',1)">';
    if (facet) {
      g = g + '<polygon points="0,-108 76,-76 108,0 76,76 0,108 -76,76 -108,0 -76,-76" fill="' + escapeXml(c1) + '" stroke="' + escapeXml(c3) + '" stroke-width="5"/>';
    } else {
      g = g + '<circle cx="0" cy="0" r="104" fill="' + escapeXml(fillMain) + '" stroke="' + escapeXml(stroke) + '" stroke-width="' + strokeW + '"/>';
      g = g + '<circle cx="0" cy="0" r="76" fill="' + escapeXml(fillAlt) + '" stroke="' + escapeXml(stroke) + '" stroke-width="' + Math.max(2, strokeW - 2) + '"/>';
    }
    g = g + '<text x="0" y="24" text-anchor="middle" font-family="Arial, sans-serif" font-weight="900" font-size="78" fill="' + escapeXml(stroke) + '">$</text>';
    g = g + '</g>';
  } else {
    if (facet) {
      g = g + '<polygon points="-96,-110 86,-126 106,96 -78,120" fill="' + escapeXml(c1) + '" stroke="' + escapeXml(c3) + '" stroke-width="4"/>';
      g = g + '<polygon points="-96,-110 -66,-114 -50,114 -78,120" fill="' + escapeXml(c2) + '"/>';
    } else {
      g = g + '<rect x="-92" y="-116" width="184" height="232" rx="14" fill="' + escapeXml(fillMain) + '" stroke="' + escapeXml(stroke) + '" stroke-width="' + strokeW + '"/>';
      g = g + '<rect x="-92" y="-116" width="34" height="232" rx="8" fill="' + escapeXml(fillAlt) + '" stroke="' + escapeXml(stroke) + '" stroke-width="' + strokeW + '"/>';
    }
    g = g + '<rect x="-36" y="-58" width="98" height="18" rx="6" fill="' + escapeXml(stroke) + '"/>';
    g = g + '<rect x="-36" y="-24" width="76" height="12" rx="6" fill="' + escapeXml(stroke) + '"/>';
  }
  g = g + '</g>';
  return g;
}

// engine_1_d: render any visual-assets pilot item into animated SVG markup.
export function engine_1_d(spec, rawProgress, options) {
  const log = getDebugger('engine_1_d');
  const p = clamp01(rawProgress);
  const as = spec.asset_spec;
  let opts = {};
  if (options !== undefined && options !== null) {
    opts = options;
  }
  let w = 640;
  if (typeof opts.width === 'number') {
    w = opts.width;
  }
  let h = 360;
  if (typeof opts.height === 'number') {
    h = opts.height;
  }
  const cx = w / 2;
  const cy = h / 2;
  const c1 = as.primary_color || '#38bdf8';
  const c2 = as.secondary_color || '#0f172a';
  const c3 = as.tertiary_color || '#f472b6';
  const seed = as.seed || spec.source_id || 1;
  const gen = as.generator;

  log.enter({ catalogId: spec.catalog_id, generator: gen, progress: round2(p) });

  let body = '';
  if (gen === 'fx-electric') {
    const bolts = as.bolt_count || 6;
    for (let i = 0; i < bolts; i = i + 1) {
      let d = 'M ' + round2((i / bolts) * w) + ' 0';
      for (let s = 1; s <= 6; s = s + 1) {
        const jx = (seededRandom(seed + Math.floor(p * 12), i * 10 + s) - 0.5) * (as.jaggedness || 24) * 2;
        d = d + ' L ' + round2((i / bolts) * w + jx) + ' ' + round2((s / 6) * h);
      }
      body = body + '<path d="' + d + '" fill="none" stroke="' + escapeXml(c1) + '" stroke-width="6" stroke-linecap="round"/>';
      body = body + '<path d="' + d + '" fill="none" stroke="' + escapeXml(c2) + '" stroke-width="2"/>';
    }
  } else if (gen === 'fx-energy') {
    const rings = as.ring_count || 5;
    for (let i = 0; i < rings; i = i + 1) {
      const r = 24 + ((p + i / rings) % 1) * Math.min(w, h) * 0.48;
      const op = 1 - ((p + i / rings) % 1);
      let ringColor = c2;
      if (i % 2 === 0) {
        ringColor = c1;
      }
      body = body + '<circle cx="' + round2(cx) + '" cy="' + round2(cy) + '" r="' + round2(r) + '" fill="none" stroke="' + escapeXml(ringColor) + '" stroke-width="8" opacity="' + round2(op) + '"/>';
    }
  } else if (gen === 'fx-fire') {
    const tongues = as.tongue_count || 8;
    for (let i = 0; i < tongues; i = i + 1) {
      const x = (i / (tongues - 1)) * w;
      const wave = Math.sin(p * Math.PI * 2 + i * 0.9) * 34;
      const flameH = h * (0.45 + 0.45 * seededRandom(seed, i)) * (0.4 + 0.6 * Math.sin(p * Math.PI));
      let flameColor = c2;
      if (i % 2 === 0) {
        flameColor = c1;
      }
      body = body + '<ellipse cx="' + round2(x) + '" cy="' + round2(h - flameH * 0.35 + wave * 0.4) + '" rx="' + round2(w / tongues) + '" ry="' + round2(Math.max(12, flameH)) + '" fill="' + escapeXml(flameColor) + '" opacity="0.82"/>';
    }
  } else if (gen === 'fx-slash') {
    const arcs = as.arc_count || 4;
    const sweep = p * w * 1.2 - w * 0.1;
    body = body + '<g transform="translate(' + round2(cx) + ',' + round2(cy) + ') rotate(' + (as.angle_deg || -30) + ') translate(' + round2(-cx) + ',' + round2(-cy) + ')">';
    for (let i = 0; i < arcs; i = i + 1) {
      const y = h * 0.25 + i * 56;
      let slashColor = c1;
      if (i === 0) {
        slashColor = c2;
      }
      body = body + '<path d="M ' + round2(sweep - 180) + ' ' + round2(y) + ' Q ' + round2(sweep) + ' ' + round2(y - 44) + ' ' + round2(sweep + 180) + ' ' + round2(y + 12) + '" fill="none" stroke="' + escapeXml(slashColor) + '" stroke-width="' + (16 - i * 3) + '" stroke-linecap="round"/>';
    }
    body = body + '</g>';
  } else if (gen === 'fx-smoke' || gen === 'shape-smoke-360') {
    const puffs = as.puff_count || 10;
    for (let i = 0; i < puffs; i = i + 1) {
      const angle = (i / puffs) * Math.PI * 2;
      const dist = p * Math.min(w, h) * 0.36;
      const px = cx + Math.cos(angle) * dist;
      const py = cy + Math.sin(angle) * dist;
      const rad = 22 + Math.sin(p * Math.PI) * 34;
      let puffColor = c2;
      if (i % 2 === 0) {
        puffColor = c1;
      }
      body = body + '<circle cx="' + round2(px) + '" cy="' + round2(py) + '" r="' + round2(Math.max(4, rad)) + '" fill="' + escapeXml(puffColor) + '" opacity="' + round2(1 - p * 0.7) + '"/>';
    }
  } else if (gen === 'fx-explosion' || gen === 'shape-impact-360') {
    const rays = as.ray_count || 14;
    const outerR = (0.2 + 0.8 * p) * Math.min(w, h) * 0.48;
    const innerR = outerR * 0.45;
    for (let i = 0; i < rays; i = i + 1) {
      const angle = (i / rays) * Math.PI * 2;
      let rayColor = c2;
      if (i % 2 === 0) {
        rayColor = c1;
      }
      body = body + '<line x1="' + round2(cx + Math.cos(angle) * innerR) + '" y1="' + round2(cy + Math.sin(angle) * innerR) + '" x2="' + round2(cx + Math.cos(angle) * outerR) + '" y2="' + round2(cy + Math.sin(angle) * outerR) + '" stroke="' + escapeXml(rayColor) + '" stroke-width="10" stroke-linecap="round" opacity="' + round2(1 - p * 0.55) + '"/>';
    }
    body = body + '<circle cx="' + round2(cx) + '" cy="' + round2(cy) + '" r="' + round2(Math.max(8, innerR * 0.55 * (1 - p * 0.4))) + '" fill="' + escapeXml(c2) + '" opacity="' + round2(1 - p * 0.5) + '"/>';
  } else if (gen === 'shape-glitter') {
    const count = as.spark_count || 16;
    for (let i = 0; i < count; i = i + 1) {
      const x = seededRandom(seed, i) * w;
      const y = seededRandom(seed + 7, i) * h;
      const sz = 6 + 18 * Math.abs(Math.sin(p * Math.PI * 2 + i));
      let sparkColor = c2;
      if (i % 2 === 0) {
        sparkColor = c1;
      }
      body = body + '<path d="M ' + round2(x) + ' ' + round2(y - sz) + ' L ' + round2(x + sz * 0.3) + ' ' + round2(y - sz * 0.3) + ' L ' + round2(x + sz) + ' ' + round2(y) + ' L ' + round2(x + sz * 0.3) + ' ' + round2(y + sz * 0.3) + ' L ' + round2(x) + ' ' + round2(y + sz) + ' L ' + round2(x - sz * 0.3) + ' ' + round2(y + sz * 0.3) + ' L ' + round2(x - sz) + ' ' + round2(y) + ' L ' + round2(x - sz * 0.3) + ' ' + round2(y - sz * 0.3) + ' Z" fill="' + escapeXml(sparkColor) + '"/>';
    }
  } else if (gen === 'shape-curves') {
    const count = as.curve_count || 5;
    for (let i = 0; i < count; i = i + 1) {
      const y = (i + 1) * (h / (count + 1));
      const amp = Math.sin(p * Math.PI * 2 + i) * 44;
      let curveColor = c2;
      if (i % 2 === 0) {
        curveColor = c1;
      }
      body = body + '<path d="M 40 ' + round2(y) + ' Q ' + round2(cx) + ' ' + round2(y + amp) + ' ' + round2(w - 40) + ' ' + round2(y) + '" fill="none" stroke="' + escapeXml(curveColor) + '" stroke-width="' + (as.stroke_width || 6) + '" stroke-linecap="round"/>';
    }
  } else if (gen === 'shape-star-pop') {
    const points = as.points || 5;
    const scale = 0.25 + 0.8 * Math.sin(p * Math.PI);
    const outer = 100 * Math.max(0.2, scale);
    const inner = outer * (as.inner_ratio || 0.45);
    let pts = '';
    for (let i = 0; i < points * 2; i = i + 1) {
      const angle = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2 + p * 1.4;
      let r = outer;
      if (i % 2 === 1) {
        r = inner;
      }
      pts = pts + round2(cx + Math.cos(angle) * r) + ',' + round2(cy + Math.sin(angle) * r) + ' ';
    }
    body = body + '<polygon points="' + pts.trim() + '" fill="' + escapeXml(c1) + '" stroke="' + escapeXml(c2) + '" stroke-width="6"/>';
  } else if (gen === 'shape-circle-stroke') {
    const r = 104;
    const rot = p * 360;
    body = body + '<g transform="translate(' + round2(cx) + ',' + round2(cy) + ') rotate(' + round2(rot) + ')">';
    body = body + '<circle cx="0" cy="0" r="' + r + '" fill="none" stroke="' + escapeXml(c1) + '" stroke-width="' + (as.stroke_width || 12) + '" stroke-dasharray="140 60" stroke-linecap="round"/>';
    body = body + '<circle cx="0" cy="0" r="' + round2(r - 24) + '" fill="none" stroke="' + escapeXml(c2) + '" stroke-width="6" stroke-dasharray="80 40"/>';
    body = body + '</g>';
  } else if (gen === 'overlay-glitch') {
    const slices = as.slice_count || 10;
    for (let i = 0; i < slices; i = i + 1) {
      const sy = Math.round((i / slices) * h);
      const sh = Math.round(h / slices) - 4;
      const shift = (seededRandom(seed + Math.floor(p * 16), i) - 0.5) * (as.jitter_px || 26) * 2;
      let sliceColor = c2;
      if (i % 2 === 0) {
        sliceColor = c1;
      }
      body = body + '<rect x="' + round2(shift + 40) + '" y="' + sy + '" width="' + round2(w - 80) + '" height="' + sh + '" fill="' + escapeXml(sliceColor) + '" opacity="0.32"/>';
    }
  } else if (gen === 'overlay-vhs') {
    const gap = as.scanline_gap || 10;
    for (let y = 0; y < h; y = y + gap) {
      body = body + '<rect x="0" y="' + y + '" width="' + w + '" height="2" fill="' + escapeXml(c1) + '" opacity="0.22"/>';
    }
    const bandY = (p * h) % h;
    body = body + '<rect x="0" y="' + round2(bandY) + '" width="' + w + '" height="' + (as.tracking_band_height || 40) + '" fill="' + escapeXml(c1) + '" opacity="0.18"/>';
    body = body + '<text x="32" y="42" font-family="monospace" font-size="22" font-weight="700" fill="' + escapeXml(c2) + '">● REC  PLAY</text>';
  } else if (gen === 'overlay-film-burn' || gen === 'overlay-light-leak') {
    const hx = (as.hotspot_x || 0.7) * w + Math.sin(p * Math.PI * 2) * 50;
    const hy = (as.hotspot_y || 0.35) * h + Math.cos(p * Math.PI * 2) * 24;
    const gradId = 'll-' + spec.catalog_id;
    body = body + '<defs><radialGradient id="' + gradId + '"><stop offset="0%" stop-color="' + escapeXml(c2) + '" stop-opacity="0.9"/><stop offset="55%" stop-color="' + escapeXml(c1) + '" stop-opacity="0.45"/><stop offset="100%" stop-color="' + escapeXml(c1) + '" stop-opacity="0"/></radialGradient></defs>';
    body = body + '<circle cx="' + round2(hx) + '" cy="' + round2(hy) + '" r="' + round2(w * 0.48) + '" fill="url(#' + gradId + ')"/>';
  } else if (gen === 'overlay-embers') {
    const count = as.ember_count || 24;
    for (let i = 0; i < count; i = i + 1) {
      const x = seededRandom(seed, i) * w + Math.sin(p * Math.PI * 2 + i) * 18;
      const y = h - (((p + seededRandom(seed + 3, i)) % 1) * h);
      const r = 3 + seededRandom(seed + 9, i) * 6;
      let emberColor = c2;
      if (i % 2 === 0) {
        emberColor = c1;
      }
      body = body + '<circle cx="' + round2(x) + '" cy="' + round2(y) + '" r="' + round2(r) + '" fill="' + escapeXml(emberColor) + '" opacity="0.88"/>';
    }
  } else if (gen === 'overlay-duotone') {
    const gradId = 'dt-' + spec.catalog_id;
    body = body + '<defs><linearGradient id="' + gradId + '" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="' + escapeXml(c1) + '" stop-opacity="' + (as.intensity || 0.55) + '"/><stop offset="100%" stop-color="' + escapeXml(c2) + '" stop-opacity="' + (as.intensity || 0.55) + '"/></linearGradient></defs>';
    body = body + '<rect x="0" y="0" width="' + w + '" height="' + h + '" fill="url(#' + gradId + ')"/>';
  } else if (gen === 'handdrawn-transition') {
    const count = as.stroke_count || 8;
    for (let i = 0; i < count; i = i + 1) {
      const x0 = -40;
      const x1 = w * p + 60;
      const y = (i / count) * h + 20;
      let bend = 18;
      if (i % 2 === 0) {
        bend = -18;
      }
      let strokeColor = c2;
      if (i % 2 === 0) {
        strokeColor = c1;
      }
      body = body + '<path d="M ' + x0 + ' ' + round2(y) + ' Q ' + round2((x0 + x1) / 2) + ' ' + round2(y + bend) + ' ' + round2(x1) + ' ' + round2(y) + '" fill="none" stroke="' + escapeXml(strokeColor) + '" stroke-width="46" stroke-linecap="round"/>';
    }
  } else if (gen === 'handdrawn-glyph') {
    body = body + '<text x="' + round2(cx) + '" y="' + round2(cy + 64) + '" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="180" font-weight="900" fill="none" stroke="' + escapeXml(c1) + '" stroke-width="10" opacity="' + round2(0.35 + 0.65 * p) + '">' + escapeXml(as.glyph_char || 'A') + '</text>';
    body = body + '<circle cx="' + round2(cx) + '" cy="' + round2(cy) + '" r="118" fill="none" stroke="' + escapeXml(c2) + '" stroke-width="6" stroke-dasharray="18 14"/>';
  } else if (gen === 'handdrawn-arrow') {
    const tipX = Math.round(w * (0.25 + 0.52 * Math.max(0.2, p)));
    const midY = Math.round(cy - (as.wobble || 8) * 3);
    body = body + '<path d="M ' + round2(w * 0.16) + ' ' + round2(cy + 34) + ' Q ' + round2(w * 0.44) + ' ' + midY + ' ' + tipX + ' ' + round2(cy - 18) + '" fill="none" stroke="' + escapeXml(c1) + '" stroke-width="' + (as.stroke_width || 10) + '" stroke-linecap="round"/>';
    body = body + '<path d="M ' + round2(tipX - 30) + ' ' + round2(cy - 34) + ' L ' + tipX + ' ' + round2(cy - 18) + ' L ' + round2(tipX - 18) + ' ' + round2(cy + 14) + '" fill="none" stroke="' + escapeXml(c1) + '" stroke-width="' + (as.stroke_width || 10) + '" stroke-linecap="round" stroke-linejoin="round"/>';
  } else if (gen === 'bg-flow') {
    body = body + '<rect x="0" y="0" width="' + w + '" height="' + h + '" fill="' + escapeXml(c1) + '"/>';
    const waves = as.wave_count || 5;
    for (let i = 0; i < waves; i = i + 1) {
      const yBase = (i / waves) * h + 40;
      const offset = Math.sin(p * Math.PI * 2 + i * 1.1) * 44;
      let waveColor = c3;
      if (i % 2 === 0) {
        waveColor = c2;
      }
      body = body + '<path d="M 0 ' + round2(yBase + offset) + ' Q ' + round2(w * 0.5) + ' ' + round2(yBase - offset) + ' ' + w + ' ' + round2(yBase + offset) + ' L ' + w + ' ' + h + ' L 0 ' + h + ' Z" fill="' + escapeXml(waveColor) + '" opacity="0.28"/>';
    }
  } else if (gen === 'bg-geometric') {
    body = body + '<rect x="0" y="0" width="' + w + '" height="' + h + '" fill="' + escapeXml(c1) + '"/>';
    const cols = 6;
    const rows = 4;
    const tw = w / cols;
    const th = h / rows;
    for (let r = 0; r < rows; r = r + 1) {
      for (let c = 0; c < cols; c = c + 1) {
        const ang = (p * 90 + (r + c) * 20);
        let geoColor = c3;
        if ((r + c) % 2 === 0) {
          geoColor = c2;
        }
        body = body + '<g transform="translate(' + round2(c * tw + tw / 2) + ',' + round2(r * th + th / 2) + ') rotate(' + round2(ang) + ')"><rect x="-26" y="-26" width="52" height="52" fill="none" stroke="' + escapeXml(geoColor) + '" stroke-width="4" opacity="0.65"/></g>';
      }
    }
  } else if (gen === 'bg-gradient') {
    const gradId = 'bg-' + spec.catalog_id;
    const shift = Math.round(Math.sin(p * Math.PI * 2) * 20);
    body = body + '<defs><linearGradient id="' + gradId + '" x1="' + (shift + 20) + '%" y1="0%" x2="' + (100 - shift) + '%" y2="100%"><stop offset="0%" stop-color="' + escapeXml(c1) + '"/><stop offset="52%" stop-color="' + escapeXml(c2) + '"/><stop offset="100%" stop-color="' + escapeXml(c3) + '"/></linearGradient></defs>';
    body = body + '<rect x="0" y="0" width="' + w + '" height="' + h + '" fill="url(#' + gradId + ')"/>';
  } else if (gen === 'bg-liquid') {
    body = body + '<rect x="0" y="0" width="' + w + '" height="' + h + '" fill="' + escapeXml(c1) + '"/>';
    const blobs = as.blob_count || 4;
    for (let i = 0; i < blobs; i = i + 1) {
      const bx = cx + Math.cos(p * Math.PI * 2 + i * 1.6) * (w * 0.24);
      const by = cy + Math.sin(p * Math.PI * 2 + i * 2.1) * (h * 0.22);
      let blobColor = c3;
      if (i % 2 === 0) {
        blobColor = c2;
      }
      body = body + '<circle cx="' + round2(bx) + '" cy="' + round2(by) + '" r="' + (105 + i * 18) + '" fill="' + escapeXml(blobColor) + '" opacity="0.52"/>';
    }
  } else if (gen === 'bg-pattern') {
    body = body + '<rect x="0" y="0" width="' + w + '" height="' + h + '" fill="' + escapeXml(c1) + '"/>';
    const step = as.grid_size || 48;
    const drift = p * step;
    for (let y = -step; y < h + step; y = y + step) {
      for (let x = -step; x < w + step; x = x + step) {
        body = body + '<circle cx="' + round2(x + drift) + '" cy="' + round2(y) + '" r="8" fill="' + escapeXml(c2) + '" opacity="0.7"/>';
      }
    }
  } else if (gen === 'bg-typography') {
    body = body + '<rect x="0" y="0" width="' + w + '" height="' + h + '" fill="' + escapeXml(c1) + '"/>';
    const rows = as.row_count || 6;
    const word = (as.word_text || 'LOOPEDITOR') + '  ';
    const repeated = word + word + word + word;
    for (let i = 0; i < rows; i = i + 1) {
      let dir = 1;
      if (i % 2 === 1) {
        dir = -1;
      }
      const x = -120 + dir * p * 120;
      let textRowColor = c2;
      if (i === 2) {
        textRowColor = c3;
      }
      body = body + '<text x="' + round2(x) + '" y="' + round2((i + 0.8) * (h / rows)) + '" font-family="Arial, sans-serif" font-weight="900" font-size="44" fill="' + escapeXml(textRowColor) + '" opacity="0.45">' + escapeXml(repeated) + '</text>';
    }
  } else if (gen === 'texture-material') {
    body = body + '<rect x="0" y="0" width="' + w + '" height="' + h + '" fill="' + escapeXml(c1) + '"/>';
    if (as.material_kind === 'graph-paper') {
      const step = as.grid_step || 36;
      for (let x = 0; x <= w; x = x + step) {
        body = body + '<line x1="' + x + '" y1="0" x2="' + x + '" y2="' + h + '" stroke="' + escapeXml(c2) + '" stroke-width="1" opacity="0.55"/>';
      }
      for (let y = 0; y <= h; y = y + step) {
        body = body + '<line x1="0" y1="' + y + '" x2="' + w + '" y2="' + y + '" stroke="' + escapeXml(c2) + '" stroke-width="1" opacity="0.55"/>';
      }
    } else if (as.material_kind === 'regular-wall') {
      const rows = as.brick_rows || 8;
      const bh = h / rows;
      const bw = w / 6;
      for (let r = 0; r < rows; r = r + 1) {
        const offset = (r % 2) * (bw / 2);
        for (let c = -1; c < 7; c = c + 1) {
          body = body + '<rect x="' + round2(c * bw + offset) + '" y="' + round2(r * bh) + '" width="' + round2(bw - 4) + '" height="' + round2(bh - 4) + '" fill="' + escapeXml(c2) + '" opacity="0.45"/>';
        }
      }
    } else if (as.material_kind === 'smooth-steel') {
      const lines = as.brush_lines || 18;
      for (let i = 0; i < lines; i = i + 1) {
        const y = (i / lines) * h;
        body = body + '<line x1="0" y1="' + round2(y) + '" x2="' + w + '" y2="' + round2(y) + '" stroke="' + escapeXml(c2) + '" stroke-width="3" opacity="0.35"/>';
      }
      body = body + '<rect x="' + round2(p * w - 80) + '" y="0" width="90" height="' + h + '" fill="#ffffff" opacity="0.22"/>';
    } else if (as.material_kind === 'soft-fabric') {
      const step = as.weave_step || 22;
      for (let x = 0; x <= w; x = x + step) {
        body = body + '<line x1="' + x + '" y1="0" x2="' + x + '" y2="' + h + '" stroke="' + escapeXml(c2) + '" stroke-width="2" opacity="0.26"/>';
      }
      for (let y = 0; y <= h; y = y + step) {
        body = body + '<line x1="0" y1="' + y + '" x2="' + w + '" y2="' + y + '" stroke="' + escapeXml(c2) + '" stroke-width="2" opacity="0.2"/>';
      }
    } else {
      const specks = as.speck_count || 40;
      for (let i = 0; i < specks; i = i + 1) {
        body = body + '<circle cx="' + round2(seededRandom(seed, i) * w) + '" cy="' + round2(seededRandom(seed + 5, i) * h) + '" r="3" fill="' + escapeXml(c2) + '" opacity="0.45"/>';
      }
    }
  } else if (gen === 'icon-vector') {
    const scale = 0.86 + 0.14 * Math.sin(p * Math.PI * 2);
    body = body + '<g transform="translate(' + round2(cx) + ',' + round2(cy) + ') scale(' + round2(scale) + ')">';
    if (as.icon_kind === 'bank') {
      body = body + '<polygon points="-84,-24 0,-84 84,-24" fill="none" stroke="' + escapeXml(c1) + '" stroke-width="10" stroke-linejoin="round"/>';
      body = body + '<line x1="-60" y1="-16" x2="-60" y2="56" stroke="' + escapeXml(c2) + '" stroke-width="12"/>';
      body = body + '<line x1="0" y1="-16" x2="0" y2="56" stroke="' + escapeXml(c2) + '" stroke-width="12"/>';
      body = body + '<line x1="60" y1="-16" x2="60" y2="56" stroke="' + escapeXml(c2) + '" stroke-width="12"/>';
      body = body + '<line x1="-88" y1="68" x2="88" y2="68" stroke="' + escapeXml(c1) + '" stroke-width="12" stroke-linecap="round"/>';
    } else if (as.icon_kind === 'bar-chart') {
      body = body + '<rect x="-72" y="10" width="32" height="58" rx="6" fill="' + escapeXml(c2) + '"/>';
      body = body + '<rect x="-16" y="-26" width="32" height="94" rx="6" fill="' + escapeXml(c1) + '"/>';
      body = body + '<rect x="40" y="-66" width="32" height="134" rx="6" fill="' + escapeXml(c1) + '"/>';
    } else if (as.icon_kind === 'apple') {
      body = body + '<circle cx="-18" cy="14" r="52" fill="' + escapeXml(c1) + '"/>';
      body = body + '<circle cx="18" cy="14" r="52" fill="' + escapeXml(c1) + '"/>';
      body = body + '<ellipse cx="18" cy="-58" rx="22" ry="12" transform="rotate(-24 18 -58)" fill="' + escapeXml(c2) + '"/>';
    } else if (as.icon_kind === 'coin-b') {
      body = body + '<circle cx="0" cy="0" r="82" fill="' + escapeXml(c1) + '" stroke="' + escapeXml(c2) + '" stroke-width="8"/>';
      body = body + '<text x="0" y="28" text-anchor="middle" font-family="Arial, sans-serif" font-size="84" font-weight="900" fill="' + escapeXml(c2) + '">₿</text>';
    } else {
      body = body + '<circle cx="0" cy="0" r="84" fill="none" stroke="' + escapeXml(c1) + '" stroke-width="12"/>';
      body = body + '<polygon points="0,-48 14,-14 50,-14 21,10 31,46 0,24 -31,46 -21,10 -50,-14 -14,-14" fill="' + escapeXml(c1) + '"/>';
    }
    body = body + '</g>';
  } else if (gen === 'illustration-subject') {
    body = body + renderIllustrationSubject(as.subject, as.style, p, w, h, c1, c2, c3);
  }

  const svgMarkup = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' + body + '</svg>';
  log.exit({ generator: gen, svgLength: svgMarkup.length });
  return {
    catalogId: spec.catalog_id,
    categoryGroup: spec.category_group,
    progress: round2(p),
    easedProgress: round2(p),
    transform: { x: 0, y: 0, z: 0, scaleX: 1, scaleY: 1, rotateX: 0, rotateY: 0, rotateZ: 0, skewX: 0, perspective: 0 },
    cssTransform: 'translate3d(0px, 0px, 0px) scale(1, 1)',
    transformStyle: 'flat',
    backfaceVisibility: 'visible',
    opacity: 1,
    filter: 'none',
    chromaOffsetPx: 0,
    letterSpacingEm: 0,
    decodedText: null,
    counterText: null,
    blendMode: as.blend_mode || 'normal',
    svgMarkup: svgMarkup,
  };
}
