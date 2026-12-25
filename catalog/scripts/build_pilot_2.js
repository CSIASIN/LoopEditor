// File: catalog/scripts/build_pilot_2.js
// Step 2 of the catalog build pipeline:
// Reads catalog/base/*.json and produces the curated 108-item horizontal-slice pilot across all 19 packs:
//   1. catalog/pilot/pilot-effects.json
//   2. catalog/verification-ledger.json
//   3. js-engine/demos/pilot-data.js
//
// Called by: npm run build:catalog
// Calls: node:fs, node:path, node:url, ../../src/shared_debug.js

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDebugger, configureDebug } from '../../src/shared_debug.js';

const THIS_FILE = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(THIS_FILE);
const CATALOG_DIR = path.dirname(SCRIPT_DIR);
const BASE_DIR = path.join(CATALOG_DIR, 'base');
const PILOT_DIR = path.join(CATALOG_DIR, 'pilot');
const ROOT_DIR = path.dirname(CATALOG_DIR);
const DEMO_DATA_PATH = path.join(ROOT_DIR, 'js-engine', 'demos', 'pilot-data.js');

const PILOT_IDS = [
  // Sheet 01: filmmakers-transitions (6)
  'mh_00001', 'mh_00092', 'mh_00110', 'mh_00200', 'mh_00252', 'mh_00270',
  // Sheet 02: motion-presets-for-after-effect (8)
  'mh_00870', 'mh_00873', 'mh_00925', 'mh_00987', 'mh_01067', 'mh_01821', 'mh_02231', 'mh_02541',
  // Sheet 03: text-presets-for-after-effects (7)
  'mh_02961', 'mh_02978', 'mh_03218', 'mh_03336', 'mh_03471', 'mh_03815', 'mh_04086',
  // Sheet 04: essential-typography (6)
  'mh_04377', 'mh_04421', 'mh_04468', 'mh_04533', 'mh_04747', 'mh_04881',
  // Sheet 05: 3d-titles (6)
  'mh_05223', 'mh_05247', 'mh_05274', 'mh_05298', 'mh_05322', 'mh_05427',
  // Sheet 06: 2d-special-effects (6)
  'mh_05583', 'mh_05584', 'mh_05602', 'mh_05618', 'mh_05619', 'mh_05748',
  // Sheet 07: shape-elements (6)
  'mh_06083', 'mh_06148', 'mh_06233', 'mh_06327', 'mh_06380', 'mh_06653',
  // Sheet 08: overlays (6)
  'mh_07005', 'mh_07031', 'mh_07034', 'mh_07097', 'mh_07103', 'mh_07184',
  // Sheet 09: social-media (6)
  'mh_07268', 'mh_07280', 'mh_07301', 'mh_07333', 'mh_07345', 'mh_07361',
  // Sheet 10: hand-drawn-stuff (5)
  'mh_07425', 'mh_07444', 'mh_07446', 'mh_07451', 'mh_07598',
  // Sheet 11: cinematic-titles (6)
  'mh_08236', 'mh_08255', 'mh_08283', 'mh_08304', 'mh_08326', 'mh_08385',
  // Sheet 12: timers-counters (6)
  'mh_08405', 'mh_08421', 'mh_08435', 'mh_08439', 'mh_08469', 'mh_08473',
  // Sheet 13: scale-titles (6)
  'mh_08491', 'mh_08495', 'mh_08535', 'mh_08559', 'mh_08567', 'mh_08583',
  // Sheet 14: backgrounds-2 (6)
  'mh_08675', 'mh_08723', 'mh_08768', 'mh_08789', 'mh_08838', 'mh_08966',
  // Sheet 15: animated-textures (5)
  'mh_08988', 'mh_09018', 'mh_09167', 'mh_09236', 'mh_09324',
  // Sheet 16: icons (5)
  'mh_09708', 'mh_09716', 'mh_09761', 'mh_09807', 'mh_09831',
  // Sheet 17: edgy-style-illustrations (4)
  'mh_10065', 'mh_10173', 'mh_10234', 'mh_10298',
  // Sheet 18: outlined-style-illustrations (4)
  'mh_10398', 'mh_10514', 'mh_10566', 'mh_10636',
  // Sheet 19: colorful-style-illustrations (4)
  'mh_10744', 'mh_10866', 'mh_10932', 'mh_11018',
];

// build_pilot_2_a: load all 19 base pack JSON files and index items by catalog_id.
function build_pilot_2_a() {
  const log = getDebugger('build_pilot_2_a');
  log.enter({ baseDir: BASE_DIR });
  // Step 1: read the master index file as UTF-8 text and parse it as JSON.
  const masterRaw = fs.readFileSync(path.join(BASE_DIR, 'master-index.json'), 'utf8');
  const masterIndex = JSON.parse(masterRaw);
  const byId = new Map();
  for (let i = 0; i < masterIndex.packs.length; i = i + 1) {
    const packMeta = masterIndex.packs[i];
    const packPath = path.join(BASE_DIR, packMeta.fileName);
    // Step 2: read each normalized pack JSON file.
    const packRaw = fs.readFileSync(packPath, 'utf8');
    const packData = JSON.parse(packRaw);
    for (let j = 0; j < packData.items.length; j = j + 1) {
      const item = packData.items[j];
      item.pack_index = packData.packIndex;
      byId.set(item.catalog_id, item);
    }
  }
  log.exit({ indexed: byId.size, packs: masterIndex.packs.length });
  return { masterIndex: masterIndex, byId: byId };
}

// build_pilot_2_b: build the unique pilot specification payload for a single catalog_id.
function build_pilot_2_b(item) {
  const id = item.catalog_id;
  let is3d = false;
  let defaultDuration = 2.0;
  let position = 'center';
  let tags = [item.category_group, item.pack_slug];
  let mathParameters = null;
  let templateSpec = null;
  let assetSpec = null;
  let assetMeta = null;

  // --- Sheet 01: filmmakers-transitions ---
  if (id === 'mh_00001') {
    defaultDuration = 0.9;
    tags.push('transition', 'light-leak', 'organic');
    mathParameters = {
      preset_kind: 'transition',
      transition_mode: 'light-leak-organic',
      xfade_type: 'fadewhite',
      easing: 'ease-in-out',
      peak_exposure: 1.85,
      flash_color: '#ff9e44',
      secondary_color: '#ff3b6b',
      scale_from: 1.0,
      scale_to: 1.08,
      blur_peak: 10,
      opacity_curve: [0.0, 0.92, 0.0],
    };
  } else if (id === 'mh_00092') {
    defaultDuration = 0.75;
    tags.push('transition', 'blur', 'chroma-split');
    mathParameters = {
      preset_kind: 'transition',
      transition_mode: 'blur-chroma-split',
      xfade_type: 'hblur',
      easing: 'ease-in-out',
      blur_peak: 28,
      chroma_offset_px: 22,
      chroma_angle_deg: 12,
      scale_from: 1.0,
      scale_to: 1.05,
      opacity_curve: [1.0, 0.35, 1.0],
    };
  } else if (id === 'mh_00110') {
    defaultDuration = 0.6;
    tags.push('transition', 'camera', 'pan');
    mathParameters = {
      preset_kind: 'transition',
      transition_mode: 'camera-pan',
      xfade_type: 'smoothleft',
      easing: 'cubic-bezier(0.76,0,0.24,1)',
      offset_x_from: 0,
      offset_x_to: -100,
      offset_y_from: 0,
      offset_y_to: 0,
      motion_blur: 14,
      overshoot_amount: 0.04,
    };
  } else if (id === 'mh_00200') {
    defaultDuration = 0.85;
    tags.push('transition', 'camera', 'roll', 'rotate');
    mathParameters = {
      preset_kind: 'transition',
      transition_mode: 'camera-roll',
      xfade_type: 'radial',
      easing: 'ease-in-out',
      rotation_from: 0,
      rotation_to: 180,
      scale_from: 1.0,
      scale_to: 1.32,
      blur_peak: 18,
      vignette_strength: 0.4,
    };
  } else if (id === 'mh_00252') {
    defaultDuration = 0.8;
    tags.push('transition', 'camera', 'split');
    mathParameters = {
      preset_kind: 'transition',
      transition_mode: 'split-horizontal',
      xfade_type: 'horzopen',
      easing: 'cubic-bezier(0.65,0,0.35,1)',
      strip_count: 3,
      stagger_ratio: 0.14,
      offset_x_from: -110,
      offset_x_to: 0,
      seam_color: '#38bdf8',
    };
  } else if (id === 'mh_00270') {
    defaultDuration = 0.7;
    tags.push('transition', 'camera', 'zoom');
    mathParameters = {
      preset_kind: 'transition',
      transition_mode: 'camera-zoom-in',
      xfade_type: 'zoomin',
      easing: 'cubic-bezier(0.7,0,0.3,1)',
      scale_from: 1.0,
      scale_to: 2.35,
      barrel_distortion: 0.28,
      blur_peak: 16,
      chroma_offset_px: 10,
    };
  // --- Sheet 02: motion-presets-for-after-effect ---
  } else if (id === 'mh_00870') {
    defaultDuration = 1.8;
    tags.push('motion', 'blur', 'wave-warp');
    mathParameters = {
      preset_kind: 'motion',
      motion_mode: 'blur-wave-warp',
      easing: 'ease-in-out',
      blur_peak: 14,
      wave_amplitude_px: 18,
      wave_frequency: 2.4,
      skew_x_deg: 6,
      opacity_from: 0.2,
      opacity_to: 1.0,
      loop_continuous: true,
    };
  } else if (id === 'mh_00873') {
    defaultDuration = 2.4;
    tags.push('motion', 'cosine', 'position', 'loop');
    mathParameters = {
      preset_kind: 'motion',
      motion_mode: 'cosine-position',
      easing: 'cosine-wave',
      amplitude_x_px: 48,
      amplitude_y_px: 26,
      frequency_hz: 1.25,
      phase_offset_rad: 0.785,
      loop_continuous: true,
    };
  } else if (id === 'mh_00925') {
    defaultDuration = 2.2;
    tags.push('motion', 'wiggle', 'scale', 'loop');
    mathParameters = {
      preset_kind: 'motion',
      motion_mode: 'wiggle-scale-xy',
      easing: 'wiggle',
      scale_x_amplitude: 0.18,
      scale_y_amplitude: 0.26,
      frequency_hz: 3.1,
      seed: 925,
      loop_continuous: true,
    };
  } else if (id === 'mh_00987') {
    defaultDuration = 1.6;
    tags.push('motion', 'color', 'chroma-split');
    mathParameters = {
      preset_kind: 'motion',
      motion_mode: 'chroma-split-2color',
      easing: 'ease-out',
      color_a: '#ff2e63',
      color_b: '#08d9d6',
      chroma_offset_px: 16,
      pulse_hz: 2.0,
      loop_continuous: true,
    };
  } else if (id === 'mh_01067') {
    defaultDuration = 1.1;
    tags.push('motion', '2d-transition', 'bounce');
    mathParameters = {
      preset_kind: 'motion',
      motion_mode: 'bounce-in',
      easing: 'bounce',
      offset_y_from: -140,
      offset_y_to: 0,
      scale_from: 0.55,
      scale_to: 1.0,
      opacity_from: 0.0,
      opacity_to: 1.0,
      bounce_stiffness: 1.35,
      bounce_damping: 0.62,
    };
  } else if (id === 'mh_01821') {
    defaultDuration = 1.0;
    tags.push('motion', '2d-transition', 'overshoot');
    mathParameters = {
      preset_kind: 'motion',
      motion_mode: 'overshoot-rotate-scale',
      easing: 'overshoot',
      rotation_from: -38,
      rotation_to: 0,
      scale_from: 0.35,
      scale_to: 1.0,
      overshoot_amount: 1.70158,
      opacity_from: 0.0,
      opacity_to: 1.0,
    };
  } else if (id === 'mh_02231') {
    is3d = true;
    defaultDuration = 1.25;
    tags.push('motion', '3d-transition', 'rotate', 'backface-hidden');
    mathParameters = {
      preset_kind: 'motion-3d',
      motion_mode: 'rotate-3d-distant-null',
      easing: 'cubic-bezier(0.22,1,0.36,1)',
      perspective_px: 950,
      rotate_x_from: -78,
      rotate_x_to: 0,
      rotate_y_from: 24,
      rotate_y_to: 0,
      translate_z_from: -180,
      translate_z_to: 0,
      opacity_from: 0.0,
      opacity_to: 1.0,
    };
  } else if (id === 'mh_02541') {
    is3d = true;
    defaultDuration = 1.3;
    tags.push('motion', '3d-transition', 'position', 'rotate', 'backface-hidden');
    mathParameters = {
      preset_kind: 'motion-3d',
      motion_mode: 'position-rotate-3d',
      easing: 'cubic-bezier(0.16,1,0.3,1)',
      perspective_px: 1100,
      offset_x_from: -160,
      offset_x_to: 0,
      rotate_y_from: -95,
      rotate_y_to: 0,
      rotate_z_from: -14,
      rotate_z_to: 0,
      translate_z_from: -220,
      translate_z_to: 0,
      opacity_from: 0.0,
      opacity_to: 1.0,
    };
  // --- Sheet 03: text-presets-for-after-effects ---
  } else if (id === 'mh_02961') {
    defaultDuration = 1.8;
    tags.push('text', 'decode', 'scramble');
    mathParameters = {
      preset_kind: 'text',
      text_scope: 'characters',
      motion_mode: 'decode-stop',
      easing: 'step-decode',
      charset: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*',
      stagger_ms: 45,
      sample_text: 'DECODE SIGNAL READY',
      accent_color: '#22d3ee',
    };
  } else if (id === 'mh_02978') {
    defaultDuration = 1.4;
    tags.push('text', 'fade', 'flicker');
    mathParameters = {
      preset_kind: 'text',
      text_scope: 'all',
      motion_mode: 'flicker-fade',
      easing: 'flicker',
      flicker_steps: 9,
      seed: 2978,
      sample_text: 'FLICKER REVEAL',
      opacity_floor: 0.12,
      accent_color: '#fbbf24',
    };
  } else if (id === 'mh_03218') {
    defaultDuration = 1.5;
    tags.push('text', 'lines', 'overshoot', 'position');
    mathParameters = {
      preset_kind: 'text',
      text_scope: 'lines',
      motion_mode: 'line-overshoot-slide',
      easing: 'overshoot',
      offset_y_from: 64,
      offset_y_to: 0,
      stagger_ms: 140,
      overshoot_amount: 1.55,
      sample_text: 'FIRST LINE MOTION\nSECOND LINE RISE',
      accent_color: '#a78bfa',
    };
  } else if (id === 'mh_03336') {
    defaultDuration = 1.7;
    tags.push('text', 'lines', 'scale', 'tracking');
    mathParameters = {
      preset_kind: 'text',
      text_scope: 'lines',
      motion_mode: 'line-fade-scale-tracking',
      easing: 'ease-out',
      scale_from: 0.84,
      scale_to: 1.0,
      tracking_from_em: 0.36,
      tracking_to_em: 0.04,
      stagger_ms: 170,
      sample_text: 'CINEMATIC TYPE\nEXPANSION STUDY',
      accent_color: '#34d399',
    };
  } else if (id === 'mh_03471') {
    defaultDuration = 1.6;
    tags.push('text', 'words', 'fade', 'position');
    mathParameters = {
      preset_kind: 'text',
      text_scope: 'words',
      motion_mode: 'word-alternate-y',
      easing: 'cubic-bezier(0.25,1,0.5,1)',
      offset_y_from: 56,
      alternate_direction: true,
      stagger_ms: 110,
      sample_text: 'BUILD FASTER MOTION TODAY',
      accent_color: '#f472b6',
    };
  } else if (id === 'mh_03815') {
    defaultDuration = 1.8;
    tags.push('text', 'characters', 'flicker', 'position');
    mathParameters = {
      preset_kind: 'text',
      text_scope: 'characters',
      motion_mode: 'char-flicker-rise',
      easing: 'flicker',
      offset_y_from: 34,
      offset_y_to: 0,
      stagger_ms: 38,
      seed: 3815,
      sample_text: 'NEURAL TYPE',
      accent_color: '#60a5fa',
    };
  } else if (id === 'mh_04086') {
    is3d = true;
    defaultDuration = 1.9;
    tags.push('text', 'characters', '3d', 'overshoot', 'backface-hidden');
    mathParameters = {
      preset_kind: 'text-3d',
      text_scope: 'characters',
      motion_mode: 'char-3d-rotate-scale',
      easing: 'overshoot',
      perspective_px: 800,
      rotate_y_from: -115,
      rotate_y_to: 0,
      scale_from: 0.45,
      scale_to: 1.0,
      stagger_ms: 48,
      overshoot_amount: 1.45,
      sample_text: 'DEPTH MATRIX',
      accent_color: '#fb923c',
    };
  // --- Sheet 04: essential-typography ---
  } else if (id === 'mh_04377') {
    defaultDuration = 2.8;
    tags.push('typography', 'outline-box', '1-line');
    templateSpec = {
      template_kind: 'essential-typography',
      box_style: 'outline',
      layout: '1-line',
      lines: ['LOOPEDITOR STUDIO'],
      primary_color: '#ffffff',
      accent_color: '#38bdf8',
      background_color: 'rgba(15,23,42,0.72)',
      border_width: 4,
      corner_radius: 0,
      motion_mode: 'wipe-box-then-text',
    };
  } else if (id === 'mh_04421') {
    defaultDuration = 2.8;
    position = 'bottom-left';
    tags.push('typography', 'outline-box', 'callout');
    templateSpec = {
      template_kind: 'essential-typography',
      box_style: 'outline-callout',
      layout: 'callout-left-bottom',
      lines: ['FOCUS DETAIL', 'Vector path precision'],
      primary_color: '#f8fafc',
      accent_color: '#f59e0b',
      background_color: 'rgba(17,24,39,0.78)',
      border_width: 3,
      corner_radius: 4,
      motion_mode: 'draw-leader-then-box',
    };
  } else if (id === 'mh_04468') {
    defaultDuration = 3.0;
    position = 'bottom-center';
    tags.push('typography', 'outline-box', 'lower-third');
    templateSpec = {
      template_kind: 'essential-typography',
      box_style: 'outline-lower-third',
      layout: 'lower-third-center',
      lines: ['AARAV MEHTA', 'Motion Systems Lead'],
      primary_color: '#ffffff',
      accent_color: '#10b981',
      background_color: 'rgba(6,78,59,0.75)',
      border_width: 3,
      corner_radius: 0,
      motion_mode: 'split-center-expand',
    };
  } else if (id === 'mh_04533') {
    defaultDuration = 2.8;
    tags.push('typography', 'fill-rounded', '2-line');
    templateSpec = {
      template_kind: 'essential-typography',
      box_style: 'fill-rounded',
      layout: '2-line',
      lines: ['DESIGN ONCE', 'RENDER EVERYWHERE'],
      primary_color: '#0f172a',
      accent_color: '#fbbf24',
      background_color: '#fef3c7',
      border_width: 0,
      corner_radius: 22,
      motion_mode: 'scale-pill-in',
    };
  } else if (id === 'mh_04747') {
    defaultDuration = 3.2;
    position = 'middle-left';
    tags.push('typography', 'outline-rounded', 'quote');
    templateSpec = {
      template_kind: 'essential-typography',
      box_style: 'outline-rounded-quote',
      layout: 'quote-left',
      lines: ['Clear structure beats clever tricks.', '— LoopEditor Principles'],
      primary_color: '#f1f5f9',
      accent_color: '#f472b6',
      background_color: 'rgba(30,27,75,0.76)',
      border_width: 3,
      corner_radius: 18,
      motion_mode: 'quote-mark-drop',
    };
  } else if (id === 'mh_04881') {
    defaultDuration = 2.5;
    tags.push('typography', 'text-and-line', '1-line');
    templateSpec = {
      template_kind: 'essential-typography',
      box_style: 'underline-rule',
      layout: '1-line',
      lines: ['OPEN SOURCE MOTION'],
      primary_color: '#ffffff',
      accent_color: '#22d3ee',
      background_color: 'transparent',
      border_width: 6,
      corner_radius: 0,
      motion_mode: 'rule-sweep-left',
    };
  // --- Sheet 05: 3d-titles ---
  } else if (id === 'mh_05223') {
    is3d = true;
    defaultDuration = 2.6;
    tags.push('title', '3d', 'zoom', '3-line');
    templateSpec = {
      template_kind: '3d-title',
      layout: '3-line',
      lines: ['NEXT', 'GENERATION', 'PIPELINE'],
      primary_color: '#ffffff',
      accent_color: '#38bdf8',
      extrude_color: '#0369a1',
      perspective_px: 900,
      rotate_x_from: -42,
      rotate_y_from: -18,
      zoom_from: 1.9,
      motion_mode: '3d-zoom-depth',
    };
  } else if (id === 'mh_05247') {
    is3d = true;
    defaultDuration = 2.8;
    tags.push('title', '3d', 'scale-character', '3-line');
    templateSpec = {
      template_kind: '3d-title',
      layout: '3-line',
      lines: ['BUILD', 'SHARED', 'EFFECTS'],
      primary_color: '#fef08a',
      accent_color: '#f97316',
      extrude_color: '#9a3412',
      perspective_px: 850,
      rotate_x_from: 18,
      rotate_y_from: -75,
      zoom_from: 0.72,
      motion_mode: '3d-char-pop',
    };
  } else if (id === 'mh_05274') {
    is3d = true;
    defaultDuration = 2.6;
    tags.push('title', '3d', 'rotation', '2-line');
    templateSpec = {
      template_kind: '3d-title',
      layout: '2-line',
      lines: ['ROTATE IN', 'TRUE SPACE'],
      primary_color: '#e0f2fe',
      accent_color: '#818cf8',
      extrude_color: '#3730a3',
      perspective_px: 780,
      rotate_x_from: -82,
      rotate_y_from: 34,
      zoom_from: 0.9,
      motion_mode: '3d-hinge-rotate',
    };
  } else if (id === 'mh_05298') {
    is3d = true;
    defaultDuration = 2.7;
    tags.push('title', '3d', 'kerning', '2-line');
    templateSpec = {
      template_kind: '3d-title',
      layout: '2-line',
      lines: ['SPATIAL', 'TYPOGRAPHY'],
      primary_color: '#dcfce7',
      accent_color: '#10b981',
      extrude_color: '#065f46',
      perspective_px: 1000,
      rotate_x_from: 12,
      rotate_y_from: 22,
      kerning_from_em: 0.48,
      zoom_from: 1.0,
      motion_mode: '3d-kerning-converge',
    };
  } else if (id === 'mh_05322') {
    is3d = true;
    defaultDuration = 2.9;
    position = 'bottom-left';
    tags.push('title', '3d', 'lower-third', 'scale-character');
    templateSpec = {
      template_kind: '3d-title',
      layout: 'lower-third',
      lines: ['MAYA KAPOOR', '3D Graphics Director'],
      primary_color: '#ffffff',
      accent_color: '#f43f5e',
      extrude_color: '#881337',
      perspective_px: 920,
      rotate_x_from: 0,
      rotate_y_from: -60,
      zoom_from: 0.85,
      motion_mode: '3d-lower-third-flip',
    };
  } else if (id === 'mh_05427') {
    is3d = true;
    defaultDuration = 2.3;
    tags.push('title', '3d', 'slide', '1-line');
    templateSpec = {
      template_kind: '3d-title',
      layout: '1-line',
      lines: ['SLIDE PERSPECTIVE'],
      primary_color: '#f8fafc',
      accent_color: '#06b6d4',
      extrude_color: '#155e75',
      perspective_px: 1100,
      rotate_x_from: 8,
      rotate_y_from: 40,
      offset_x_from: -180,
      zoom_from: 1.0,
      motion_mode: '3d-angled-slide',
    };
  // --- Sheet 06: 2d-special-effects ---
  } else if (id === 'mh_05583') {
    defaultDuration = 1.2;
    tags.push('fx-2d', 'transition', 'electric');
    assetSpec = {
      generator: 'fx-electric',
      blend_mode: 'screen',
      primary_color: '#38bdf8',
      secondary_color: '#e0f2fe',
      bolt_count: 7,
      jaggedness: 28,
      seed: 5583,
    };
  } else if (id === 'mh_05584') {
    defaultDuration = 1.3;
    tags.push('fx-2d', 'transition', 'energy', 'v2');
    assetSpec = {
      generator: 'fx-energy',
      blend_mode: 'screen',
      primary_color: '#a855f7',
      secondary_color: '#f0abfc',
      ring_count: 5,
      swirl_deg: 210,
      seed: 5584,
    };
  } else if (id === 'mh_05602') {
    defaultDuration = 1.4;
    tags.push('fx-2d', 'transition', 'fire', 'v2');
    assetSpec = {
      generator: 'fx-fire',
      blend_mode: 'screen',
      primary_color: '#f97316',
      secondary_color: '#fde047',
      tongue_count: 9,
      rise_height: 0.92,
      seed: 5602,
    };
  } else if (id === 'mh_05618') {
    defaultDuration = 0.95;
    tags.push('fx-2d', 'transition', 'slash');
    assetSpec = {
      generator: 'fx-slash',
      blend_mode: 'screen',
      primary_color: '#f43f5e',
      secondary_color: '#ffe4e6',
      arc_count: 4,
      angle_deg: -32,
      seed: 5618,
    };
  } else if (id === 'mh_05619') {
    defaultDuration = 1.5;
    tags.push('fx-2d', 'transition', 'smoke', 'v2');
    assetSpec = {
      generator: 'fx-smoke',
      blend_mode: 'normal',
      primary_color: '#94a3b8',
      secondary_color: '#e2e8f0',
      puff_count: 10,
      spread_ratio: 0.85,
      seed: 5619,
    };
  } else if (id === 'mh_05748') {
    defaultDuration = 1.2;
    tags.push('fx-2d', 'explosion', 'component');
    assetSpec = {
      generator: 'fx-explosion',
      blend_mode: 'screen',
      primary_color: '#fb923c',
      secondary_color: '#fef08a',
      ray_count: 14,
      core_radius: 56,
      seed: 5748,
    };
  // --- Sheet 07: shape-elements ---
  } else if (id === 'mh_06083') {
    defaultDuration = 1.8;
    tags.push('shape-element', 'glitter', 'sparkle');
    assetSpec = {
      generator: 'shape-glitter',
      blend_mode: 'screen',
      primary_color: '#fde047',
      secondary_color: '#ffffff',
      spark_count: 16,
      seed: 6083,
    };
  } else if (id === 'mh_06148') {
    defaultDuration = 1.4;
    tags.push('shape-element', 'lines', 'curved');
    assetSpec = {
      generator: 'shape-curves',
      blend_mode: 'normal',
      primary_color: '#22d3ee',
      secondary_color: '#818cf8',
      curve_count: 5,
      stroke_width: 6,
      seed: 6148,
    };
  } else if (id === 'mh_06233') {
    defaultDuration = 1.2;
    tags.push('shape-element', 'pop', 'star');
    assetSpec = {
      generator: 'shape-star-pop',
      blend_mode: 'normal',
      primary_color: '#facc15',
      secondary_color: '#f97316',
      points: 5,
      inner_ratio: 0.46,
      seed: 6233,
    };
  } else if (id === 'mh_06327') {
    defaultDuration = 1.5;
    tags.push('shape-element', 'smoke-puff', 'radial');
    assetSpec = {
      generator: 'shape-smoke-360',
      blend_mode: 'normal',
      primary_color: '#cbd5e1',
      secondary_color: '#64748b',
      puff_count: 12,
      seed: 6327,
    };
  } else if (id === 'mh_06380') {
    defaultDuration = 1.1;
    tags.push('shape-element', 'impact', '360-degrees');
    assetSpec = {
      generator: 'shape-impact-360',
      blend_mode: 'screen',
      primary_color: '#38bdf8',
      secondary_color: '#f472b6',
      ray_count: 16,
      ring_radius: 130,
      seed: 6380,
    };
  } else if (id === 'mh_06653') {
    defaultDuration = 1.8;
    tags.push('shape-element', 'circle-stroke', 'loop');
    assetSpec = {
      generator: 'shape-circle-stroke',
      blend_mode: 'normal',
      primary_color: '#10b981',
      secondary_color: '#34d399',
      stroke_width: 12,
      dash_count: 3,
      seed: 6653,
    };
  // --- Sheet 08: overlays ---
  } else if (id === 'mh_07005') {
    defaultDuration = 2.0;
    tags.push('overlay', 'glitch', 'vhs');
    assetSpec = {
      generator: 'overlay-glitch',
      blend_mode: 'screen',
      primary_color: '#ff2e63',
      secondary_color: '#08d9d6',
      slice_count: 11,
      jitter_px: 26,
      seed: 7005,
    };
  } else if (id === 'mh_07031') {
    defaultDuration = 2.4;
    tags.push('overlay', 'vhs', 'scanlines');
    assetSpec = {
      generator: 'overlay-vhs',
      blend_mode: 'screen',
      primary_color: '#e2e8f0',
      secondary_color: '#ef4444',
      scanline_gap: 10,
      tracking_band_height: 44,
      seed: 7031,
    };
  } else if (id === 'mh_07034') {
    defaultDuration = 2.0;
    tags.push('overlay', 'film-burn', 'warm');
    assetSpec = {
      generator: 'overlay-film-burn',
      blend_mode: 'screen',
      primary_color: '#ff5f00',
      secondary_color: '#ffe066',
      hotspot_x: 0.72,
      hotspot_y: 0.34,
      seed: 7034,
    };
  } else if (id === 'mh_07097') {
    defaultDuration = 2.8;
    tags.push('overlay', 'particles', 'embers');
    assetSpec = {
      generator: 'overlay-embers',
      blend_mode: 'screen',
      primary_color: '#fb923c',
      secondary_color: '#fef08a',
      ember_count: 26,
      drift_x: 36,
      seed: 7097,
    };
  } else if (id === 'mh_07103') {
    defaultDuration = 2.5;
    tags.push('overlay', 'light-leak', 'flare');
    assetSpec = {
      generator: 'overlay-light-leak',
      blend_mode: 'screen',
      primary_color: '#fb7185',
      secondary_color: '#fcd34d',
      angle_deg: 28,
      softness: 0.82,
      seed: 7103,
    };
  } else if (id === 'mh_07184') {
    defaultDuration = 2.2;
    tags.push('overlay', 'color', 'duotone');
    assetSpec = {
      generator: 'overlay-duotone',
      blend_mode: 'overlay',
      primary_color: '#10b981',
      secondary_color: '#064e3b',
      intensity: 0.55,
      seed: 7184,
    };
  // --- Sheet 09: social-media ---
  } else if (id === 'mh_07268') {
    defaultDuration = 3.0;
    position = 'bottom-left';
    tags.push('social-media', 'lower-third', 'x');
    templateSpec = {
      template_kind: 'social-media',
      platform: 'x',
      variant: 'lower-third',
      handle: '@loopeditor',
      subtitle: 'Follow for motion releases',
      cta_label: 'FOLLOW',
      primary_color: '#ffffff',
      accent_color: '#1e293b',
      badge_color: '#0f172a',
    };
  } else if (id === 'mh_07280') {
    defaultDuration = 3.0;
    position = 'bottom-center';
    tags.push('social-media', 'lower-third', 'youtube', 'subscribe');
    templateSpec = {
      template_kind: 'social-media',
      platform: 'youtube',
      variant: 'subscribe-pill',
      handle: 'LoopEditor Channel',
      subtitle: 'Tutorials & open packs',
      cta_label: 'SUBSCRIBE',
      primary_color: '#ffffff',
      accent_color: '#ef4444',
      badge_color: '#b91c1c',
    };
  } else if (id === 'mh_07301') {
    defaultDuration = 3.0;
    position = 'bottom-left';
    tags.push('social-media', 'lower-third', 'universal');
    templateSpec = {
      template_kind: 'social-media',
      platform: 'universal',
      variant: 'placeholder-card',
      handle: '@yourhandle',
      subtitle: 'Custom social profile',
      cta_label: 'CONNECT',
      primary_color: '#f8fafc',
      accent_color: '#6366f1',
      badge_color: '#312e81',
    };
  } else if (id === 'mh_07333') {
    defaultDuration = 3.0;
    position = 'bottom-right';
    tags.push('social-media', 'lower-third', 'instagram');
    templateSpec = {
      template_kind: 'social-media',
      platform: 'instagram',
      variant: 'gradient-badge',
      handle: '@loopeditor.dev',
      subtitle: 'Daily motion reels',
      cta_label: 'FOLLOW',
      primary_color: '#ffffff',
      accent_color: '#ec4899',
      badge_color: '#f59e0b',
    };
  } else if (id === 'mh_07345') {
    defaultDuration = 3.0;
    position = 'bottom-center';
    tags.push('social-media', 'lower-third', 'tiktok');
    templateSpec = {
      template_kind: 'social-media',
      platform: 'tiktok',
      variant: 'follow-icon',
      handle: '@loopeditor',
      subtitle: 'Quick FFmpeg tricks',
      cta_label: 'FOLLOW',
      primary_color: '#ffffff',
      accent_color: '#25f4ee',
      badge_color: '#fe2c55',
    };
  } else if (id === 'mh_07361') {
    defaultDuration = 1.6;
    tags.push('social-media', 'icon', 'reaction');
    templateSpec = {
      template_kind: 'social-media',
      platform: 'universal',
      variant: 'dislike-icon-pop',
      handle: 'Reaction',
      subtitle: 'Feedback badge',
      cta_label: 'THUMBS',
      primary_color: '#f8fafc',
      accent_color: '#f43f5e',
      badge_color: '#334155',
    };
  // --- Sheet 10: hand-drawn-stuff ---
  } else if (id === 'mh_07425') {
    defaultDuration = 1.3;
    tags.push('hand-drawn', 'transition', 'sketch');
    assetSpec = {
      generator: 'handdrawn-transition',
      blend_mode: 'normal',
      primary_color: '#fef08a',
      secondary_color: '#38bdf8',
      stroke_count: 8,
      wobble: 14,
      seed: 7425,
    };
  } else if (id === 'mh_07444') {
    defaultDuration = 1.8;
    tags.push('hand-drawn', 'glyph', 'angblock');
    assetSpec = {
      generator: 'handdrawn-glyph',
      glyph_style: 'angblock',
      glyph_char: 'A',
      blend_mode: 'normal',
      primary_color: '#f8fafc',
      secondary_color: '#fb923c',
      stroke_width: 14,
      seed: 7444,
    };
  } else if (id === 'mh_07446') {
    defaultDuration = 1.8;
    tags.push('hand-drawn', 'glyph', 'brushmaster');
    assetSpec = {
      generator: 'handdrawn-glyph',
      glyph_style: 'brushmaster',
      glyph_char: 'B',
      blend_mode: 'normal',
      primary_color: '#fef3c7',
      secondary_color: '#f43f5e',
      stroke_width: 18,
      seed: 7446,
    };
  } else if (id === 'mh_07451') {
    defaultDuration = 1.5;
    tags.push('hand-drawn', 'marker', 'arrow');
    assetSpec = {
      generator: 'handdrawn-arrow',
      arrow_style: 'marker-curved',
      blend_mode: 'normal',
      primary_color: '#facc15',
      secondary_color: '#ffffff',
      stroke_width: 11,
      wobble: 9,
      seed: 7451,
    };
  } else if (id === 'mh_07598') {
    defaultDuration = 1.5;
    tags.push('hand-drawn', 'vector', 'arrow');
    assetSpec = {
      generator: 'handdrawn-arrow',
      arrow_style: 'vector-double',
      blend_mode: 'normal',
      primary_color: '#34d399',
      secondary_color: '#a7f3d0',
      stroke_width: 9,
      wobble: 3,
      seed: 7598,
    };
  // --- Sheet 11: cinematic-titles ---
  } else if (id === 'mh_08236') {
    defaultDuration = 3.0;
    tags.push('cinematic-title', 'neon', '3-line');
    templateSpec = {
      template_kind: 'cinematic-title',
      fx_style: 'neon',
      layout: '3-line',
      lines: ['ELECTRIC', 'MIDNIGHT', 'CINEMA'],
      primary_color: '#f0f9ff',
      accent_color: '#22d3ee',
      secondary_color: '#ec4899',
      glow_radius: 18,
    };
  } else if (id === 'mh_08255') {
    defaultDuration = 2.8;
    tags.push('cinematic-title', 'position', '3-line');
    templateSpec = {
      template_kind: 'cinematic-title',
      fx_style: 'position-split',
      layout: '3-line',
      lines: ['CHAPTER ONE', 'THE SILENT', 'HORIZON'],
      primary_color: '#f8fafc',
      accent_color: '#f59e0b',
      secondary_color: '#94a3b8',
      glow_radius: 0,
    };
  } else if (id === 'mh_08283') {
    defaultDuration = 2.7;
    tags.push('cinematic-title', 'blur', '2-line');
    templateSpec = {
      template_kind: 'cinematic-title',
      fx_style: 'blur-focus',
      layout: '2-line',
      lines: ['OUT OF FOCUS', 'INTO STORY'],
      primary_color: '#e2e8f0',
      accent_color: '#60a5fa',
      secondary_color: '#1e3a8a',
      glow_radius: 8,
    };
  } else if (id === 'mh_08304') {
    defaultDuration = 2.9;
    position = 'bottom-left';
    tags.push('cinematic-title', 'fractal', 'lower-third');
    templateSpec = {
      template_kind: 'cinematic-title',
      fx_style: 'fractal-shimmer',
      layout: 'lower-third',
      lines: ['DIRECTOR CUT', 'Scene 04 — Dawn Ridge'],
      primary_color: '#fefce8',
      accent_color: '#eab308',
      secondary_color: '#713f12',
      glow_radius: 10,
    };
  } else if (id === 'mh_08326') {
    defaultDuration = 2.8;
    tags.push('cinematic-title', 'kerning', '1-line');
    templateSpec = {
      template_kind: 'cinematic-title',
      fx_style: 'wide-kerning',
      layout: '1-line',
      lines: ['ODYSSEY'],
      primary_color: '#ffffff',
      accent_color: '#cbd5e1',
      secondary_color: '#0f172a',
      glow_radius: 4,
    };
  } else if (id === 'mh_08385') {
    defaultDuration = 2.9;
    tags.push('cinematic-title', 'light-mask', '2-line');
    templateSpec = {
      template_kind: 'cinematic-title',
      fx_style: 'light-mask-sweep',
      layout: '2-line',
      lines: ['GOLDEN HOUR', 'PRODUCTION'],
      primary_color: '#fff7ed',
      accent_color: '#fb923c',
      secondary_color: '#fef08a',
      glow_radius: 12,
    };
  // --- Sheet 12: timers-counters ---
  } else if (id === 'mh_08405') {
    defaultDuration = 3.5;
    tags.push('timer', 'simple', 'hh-mm-ss');
    templateSpec = {
      template_kind: 'timer-counter',
      widget_style: 'simple-clock',
      format: 'hh:mm:ss',
      start_value: 3600,
      end_value: 3695,
      label: 'SESSION TIME',
      primary_color: '#f8fafc',
      accent_color: '#38bdf8',
      background_color: 'rgba(15,23,42,0.82)',
    };
  } else if (id === 'mh_08421') {
    defaultDuration = 3.5;
    tags.push('timer', 'circle-dashes', 'progress');
    templateSpec = {
      template_kind: 'timer-counter',
      widget_style: 'circle-dashes',
      format: 'mm:ss',
      start_value: 90,
      end_value: 0,
      label: 'COUNTDOWN',
      dash_count: 24,
      primary_color: '#ffffff',
      accent_color: '#22d3ee',
      background_color: 'rgba(15,23,42,0.8)',
    };
  } else if (id === 'mh_08435') {
    defaultDuration = 3.0;
    tags.push('timer', 'rectangle-progress', 'solid');
    templateSpec = {
      template_kind: 'timer-counter',
      widget_style: 'rect-progress',
      format: 'percent',
      start_value: 0,
      end_value: 100,
      label: 'RENDER PROGRESS',
      primary_color: '#0f172a',
      accent_color: '#10b981',
      background_color: '#e2e8f0',
    };
  } else if (id === 'mh_08439') {
    defaultDuration = 2.8;
    tags.push('counter', 'date-time', 'month-day');
    templateSpec = {
      template_kind: 'timer-counter',
      widget_style: 'date-card',
      format: 'MMM DD',
      start_value: 1,
      end_value: 25,
      month_label: 'DEC',
      label: 'RELEASE DATE',
      primary_color: '#ffffff',
      accent_color: '#f43f5e',
      background_color: '#1e293b',
    };
  } else if (id === 'mh_08469') {
    defaultDuration = 2.8;
    tags.push('counter', 'rating', 'stars');
    templateSpec = {
      template_kind: 'timer-counter',
      widget_style: 'rating-stars',
      format: 'rating',
      start_value: 1.0,
      end_value: 4.9,
      max_stars: 5,
      label: 'USER RATING',
      primary_color: '#fef3c7',
      accent_color: '#f59e0b',
      background_color: 'rgba(15,23,42,0.84)',
    };
  } else if (id === 'mh_08473') {
    defaultDuration = 3.0;
    tags.push('counter', 'universal', 'icon-box');
    templateSpec = {
      template_kind: 'timer-counter',
      widget_style: 'counter-icon-box',
      format: 'number-plus',
      start_value: 0,
      end_value: 11127,
      label: 'EFFECTS INDEXED',
      primary_color: '#ffffff',
      accent_color: '#8b5cf6',
      background_color: 'rgba(30,27,75,0.85)',
    };
  // --- Sheet 13: scale-titles ---
  } else if (id === 'mh_08491') {
    defaultDuration = 2.2;
    tags.push('scale-title', 'push', '1-line', 'linear');
    templateSpec = {
      template_kind: 'scale-title',
      entry_style: 'push',
      layout: '1-line',
      easing: 'linear',
      lines: ['FAST SCALE TITLE'],
      primary_color: '#0f172a',
      accent_color: '#38bdf8',
      background_color: '#e0f2fe',
    };
  } else if (id === 'mh_08495') {
    defaultDuration = 2.4;
    tags.push('scale-title', 'push', '2-line', 'linear');
    templateSpec = {
      template_kind: 'scale-title',
      entry_style: 'push',
      layout: '2-line',
      easing: 'linear',
      lines: ['MODULAR', 'TYPOGRAPHY'],
      primary_color: '#ffffff',
      accent_color: '#6366f1',
      background_color: '#312e81',
    };
  } else if (id === 'mh_08535') {
    defaultDuration = 2.4;
    tags.push('scale-title', 'push', 'placeholder', 'overshoot');
    templateSpec = {
      template_kind: 'scale-title',
      entry_style: 'push-icon',
      layout: 'icon-1-line',
      easing: 'overshoot',
      lines: ['VERIFIED PACK'],
      primary_color: '#ecfdf5',
      accent_color: '#10b981',
      background_color: '#064e3b',
    };
  } else if (id === 'mh_08559') {
    defaultDuration = 2.2;
    tags.push('scale-title', 'push', 'bubble', 'linear');
    templateSpec = {
      template_kind: 'scale-title',
      entry_style: 'bubble',
      layout: 'speech-bubble',
      easing: 'linear',
      lines: ['FRESH DROP!'],
      primary_color: '#451a03',
      accent_color: '#f59e0b',
      background_color: '#fef3c7',
    };
  } else if (id === 'mh_08567') {
    defaultDuration = 2.4;
    position = 'top-right';
    tags.push('scale-title', 'push', 'callout', 'linear');
    templateSpec = {
      template_kind: 'scale-title',
      entry_style: 'callout',
      layout: 'callout-pin',
      easing: 'linear',
      lines: ['LIVE METRIC', '108 Pilot Specs'],
      primary_color: '#ffffff',
      accent_color: '#f43f5e',
      background_color: '#1e293b',
    };
  } else if (id === 'mh_08583') {
    defaultDuration = 2.2;
    tags.push('scale-title', 'drop', '1-line', 'linear');
    templateSpec = {
      template_kind: 'scale-title',
      entry_style: 'drop',
      layout: '1-line',
      easing: 'linear',
      lines: ['DROP IN HEADLINE'],
      primary_color: '#f8fafc',
      accent_color: '#ec4899',
      background_color: '#500724',
    };
  // --- Sheet 14: backgrounds-2 ---
  } else if (id === 'mh_08675') {
    defaultDuration = 4.0;
    tags.push('background', 'flow', 'animated');
    assetSpec = {
      generator: 'bg-flow',
      blend_mode: 'normal',
      primary_color: '#0f172a',
      secondary_color: '#0284c7',
      tertiary_color: '#38bdf8',
      wave_count: 5,
      seed: 8675,
    };
  } else if (id === 'mh_08723') {
    defaultDuration = 4.0;
    tags.push('background', 'geometric', 'animated');
    assetSpec = {
      generator: 'bg-geometric',
      blend_mode: 'normal',
      primary_color: '#1e1b4b',
      secondary_color: '#6366f1',
      tertiary_color: '#f472b6',
      tile_count: 10,
      seed: 8723,
    };
  } else if (id === 'mh_08768') {
    defaultDuration = 4.0;
    tags.push('background', 'gradient', 'animated');
    assetSpec = {
      generator: 'bg-gradient',
      blend_mode: 'normal',
      primary_color: '#0f172a',
      secondary_color: '#1d4ed8',
      tertiary_color: '#06b6d4',
      angle_deg: 132,
      seed: 8768,
    };
  } else if (id === 'mh_08789') {
    defaultDuration = 4.0;
    tags.push('background', 'liquid', 'animated');
    assetSpec = {
      generator: 'bg-liquid',
      blend_mode: 'normal',
      primary_color: '#2e1065',
      secondary_color: '#9333ea',
      tertiary_color: '#f43f5e',
      blob_count: 4,
      seed: 8789,
    };
  } else if (id === 'mh_08838') {
    defaultDuration = 4.0;
    tags.push('background', 'pattern', 'animated');
    assetSpec = {
      generator: 'bg-pattern',
      blend_mode: 'normal',
      primary_color: '#064e3b',
      secondary_color: '#10b981',
      tertiary_color: '#a7f3d0',
      grid_size: 48,
      seed: 8838,
    };
  } else if (id === 'mh_08966') {
    defaultDuration = 4.0;
    tags.push('background', 'typography', 'animated');
    assetSpec = {
      generator: 'bg-typography',
      blend_mode: 'normal',
      primary_color: '#111827',
      secondary_color: '#374151',
      tertiary_color: '#f59e0b',
      word_text: 'LOOPEDITOR',
      row_count: 6,
      seed: 8966,
    };
  // --- Sheet 15: animated-textures ---
  } else if (id === 'mh_08988') {
    defaultDuration = 3.6;
    tags.push('texture', 'graph-paper', 'animated');
    assetSpec = {
      generator: 'texture-material',
      material_kind: 'graph-paper',
      motion_mode: 'animated-fade',
      blend_mode: 'normal',
      primary_color: '#e7dec8',
      secondary_color: '#8c7a5b',
      grid_step: 36,
      seed: 8988,
    };
  } else if (id === 'mh_09018') {
    defaultDuration = 3.0;
    tags.push('texture', 'plain-paper', 'static');
    assetSpec = {
      generator: 'texture-material',
      material_kind: 'plain-paper',
      motion_mode: 'static',
      blend_mode: 'normal',
      primary_color: '#ede0c8',
      secondary_color: '#bfa988',
      speck_count: 42,
      seed: 9018,
    };
  } else if (id === 'mh_09167') {
    defaultDuration = 3.6;
    tags.push('texture', 'wall', 'animated');
    assetSpec = {
      generator: 'texture-material',
      material_kind: 'regular-wall',
      motion_mode: 'animated-fade',
      blend_mode: 'normal',
      primary_color: '#64748b',
      secondary_color: '#334155',
      brick_rows: 8,
      seed: 9167,
    };
  } else if (id === 'mh_09236') {
    defaultDuration = 3.6;
    tags.push('texture', 'steel', 'animated');
    assetSpec = {
      generator: 'texture-material',
      material_kind: 'smooth-steel',
      motion_mode: 'animated-sheen',
      blend_mode: 'normal',
      primary_color: '#94a3b8',
      secondary_color: '#e2e8f0',
      brush_lines: 18,
      seed: 9236,
    };
  } else if (id === 'mh_09324') {
    defaultDuration = 3.6;
    tags.push('texture', 'fabric', 'animated');
    assetSpec = {
      generator: 'texture-material',
      material_kind: 'soft-fabric',
      motion_mode: 'animated-weave',
      blend_mode: 'normal',
      primary_color: '#475569',
      secondary_color: '#cbd5e1',
      weave_step: 22,
      seed: 9324,
    };
  // --- Sheet 16: icons ---
  } else if (id === 'mh_09708') {
    defaultDuration = 1.8;
    tags.push('icon', 'custom-circle', 'animated');
    assetSpec = {
      generator: 'icon-vector',
      icon_kind: 'star-badge',
      blend_mode: 'normal',
      primary_color: '#38bdf8',
      secondary_color: '#0f172a',
      stroke_width: 10,
      seed: 9708,
    };
  } else if (id === 'mh_09716') {
    defaultDuration = 1.8;
    tags.push('icon', 'buildings', 'bank');
    assetSpec = {
      generator: 'icon-vector',
      icon_kind: 'bank',
      blend_mode: 'normal',
      primary_color: '#e2e8f0',
      secondary_color: '#0ea5e9',
      stroke_width: 8,
      seed: 9716,
    };
  } else if (id === 'mh_09761') {
    defaultDuration = 1.8;
    tags.push('icon', 'charts', 'analytics');
    assetSpec = {
      generator: 'icon-vector',
      icon_kind: 'bar-chart',
      blend_mode: 'normal',
      primary_color: '#10b981',
      secondary_color: '#a7f3d0',
      stroke_width: 8,
      seed: 9761,
    };
  } else if (id === 'mh_09807') {
    defaultDuration = 1.8;
    tags.push('icon', 'food', 'apple');
    assetSpec = {
      generator: 'icon-vector',
      icon_kind: 'apple',
      blend_mode: 'normal',
      primary_color: '#ef4444',
      secondary_color: '#22c55e',
      stroke_width: 8,
      seed: 9807,
    };
  } else if (id === 'mh_09831') {
    defaultDuration = 1.8;
    tags.push('icon', 'financials', 'bitcoin');
    assetSpec = {
      generator: 'icon-vector',
      icon_kind: 'coin-b',
      blend_mode: 'normal',
      primary_color: '#f59e0b',
      secondary_color: '#fef08a',
      stroke_width: 8,
      seed: 9831,
    };
  // --- Sheet 17: edgy-style-illustrations ---
  } else if (id === 'mh_10065') {
    defaultDuration = 2.4;
    tags.push('illustration', 'edgy', 'buildings', 'airport');
    assetSpec = {
      generator: 'illustration-subject',
      subject: 'airport',
      style: 'edgy',
      blend_mode: 'normal',
      primary_color: '#f97316',
      secondary_color: '#1e293b',
      tertiary_color: '#f8fafc',
      seed: 10065,
    };
  } else if (id === 'mh_10173') {
    defaultDuration = 2.4;
    tags.push('illustration', 'edgy', 'devices', 'smartphone');
    assetSpec = {
      generator: 'illustration-subject',
      subject: 'smartphone',
      style: 'edgy',
      blend_mode: 'normal',
      primary_color: '#ec4899',
      secondary_color: '#111827',
      tertiary_color: '#22d3ee',
      seed: 10173,
    };
  } else if (id === 'mh_10234') {
    defaultDuration = 2.4;
    tags.push('illustration', 'edgy', 'financials', 'coin');
    assetSpec = {
      generator: 'illustration-subject',
      subject: 'coin',
      style: 'edgy',
      blend_mode: 'normal',
      primary_color: '#eab308',
      secondary_color: '#1f2937',
      tertiary_color: '#fde047',
      seed: 10234,
    };
  } else if (id === 'mh_10298') {
    defaultDuration = 2.4;
    tags.push('illustration', 'edgy', 'office', 'book');
    assetSpec = {
      generator: 'illustration-subject',
      subject: 'book',
      style: 'edgy',
      blend_mode: 'normal',
      primary_color: '#8b5cf6',
      secondary_color: '#0f172a',
      tertiary_color: '#e0e7ff',
      seed: 10298,
    };
  // --- Sheet 18: outlined-style-illustrations ---
  } else if (id === 'mh_10398') {
    defaultDuration = 2.4;
    tags.push('illustration', 'outlined', 'buildings', 'airport');
    assetSpec = {
      generator: 'illustration-subject',
      subject: 'airport',
      style: 'outlined',
      blend_mode: 'normal',
      primary_color: '#e2e8f0',
      secondary_color: '#38bdf8',
      tertiary_color: '#0f172a',
      seed: 10398,
    };
  } else if (id === 'mh_10514') {
    defaultDuration = 2.4;
    tags.push('illustration', 'outlined', 'devices', 'smartphone');
    assetSpec = {
      generator: 'illustration-subject',
      subject: 'smartphone',
      style: 'outlined',
      blend_mode: 'normal',
      primary_color: '#f8fafc',
      secondary_color: '#a78bfa',
      tertiary_color: '#0f172a',
      seed: 10514,
    };
  } else if (id === 'mh_10566') {
    defaultDuration = 2.4;
    tags.push('illustration', 'outlined', 'financials', 'coin');
    assetSpec = {
      generator: 'illustration-subject',
      subject: 'coin',
      style: 'outlined',
      blend_mode: 'normal',
      primary_color: '#fde047',
      secondary_color: '#f59e0b',
      tertiary_color: '#0f172a',
      seed: 10566,
    };
  } else if (id === 'mh_10636') {
    defaultDuration = 2.4;
    tags.push('illustration', 'outlined', 'office', 'book');
    assetSpec = {
      generator: 'illustration-subject',
      subject: 'book',
      style: 'outlined',
      blend_mode: 'normal',
      primary_color: '#a7f3d0',
      secondary_color: '#10b981',
      tertiary_color: '#0f172a',
      seed: 10636,
    };
  // --- Sheet 19: colorful-style-illustrations ---
  } else if (id === 'mh_10744') {
    defaultDuration = 2.4;
    tags.push('illustration', 'colorful', 'buildings', 'airport');
    assetSpec = {
      generator: 'illustration-subject',
      subject: 'airport',
      style: 'colorful',
      blend_mode: 'normal',
      primary_color: '#38bdf8',
      secondary_color: '#f59e0b',
      tertiary_color: '#fb7185',
      seed: 10744,
    };
  } else if (id === 'mh_10866') {
    defaultDuration = 2.4;
    tags.push('illustration', 'colorful', 'devices', 'smartphone');
    assetSpec = {
      generator: 'illustration-subject',
      subject: 'smartphone',
      style: 'colorful',
      blend_mode: 'normal',
      primary_color: '#6366f1',
      secondary_color: '#22d3ee',
      tertiary_color: '#f472b6',
      seed: 10866,
    };
  } else if (id === 'mh_10932') {
    defaultDuration = 2.4;
    tags.push('illustration', 'colorful', 'financials', 'coin');
    assetSpec = {
      generator: 'illustration-subject',
      subject: 'coin',
      style: 'colorful',
      blend_mode: 'normal',
      primary_color: '#facc15',
      secondary_color: '#f97316',
      tertiary_color: '#fde68a',
      seed: 10932,
    };
  } else if (id === 'mh_11018') {
    defaultDuration = 2.4;
    tags.push('illustration', 'colorful', 'office', 'book');
    assetSpec = {
      generator: 'illustration-subject',
      subject: 'book',
      style: 'colorful',
      blend_mode: 'normal',
      primary_color: '#10b981',
      secondary_color: '#38bdf8',
      tertiary_color: '#fbbf24',
      seed: 11018,
    };
  } else {
    throw new Error('No pilot spec authored for catalog_id: ' + id);
  }

  if (item.category_group === 'visual-assets') {
    let kind = 'shape-element';
    if (item.pack_index === 6) {
      kind = 'effect-overlay';
    } else if (item.pack_index === 7) {
      kind = 'shape-element';
    } else if (item.pack_index === 8) {
      kind = 'effect-overlay';
    } else if (item.pack_index === 10) {
      kind = 'hand-drawn';
    } else if (item.pack_index === 14) {
      kind = 'background';
    } else if (item.pack_index === 15) {
      kind = 'texture';
    } else if (item.pack_index === 16) {
      kind = 'icon';
    } else if (item.pack_index >= 17) {
      kind = 'illustration';
    }
    assetMeta = {
      id: 'asset_' + item.catalog_id,
      catalog_id: item.catalog_id,
      kind: kind,
      format: 'svg-procedural',
      license: 'MIT',
      source: 'own-reimplementation',
      personalOnly: false,
    };
  }

  const spec = {
    schemaVersion: '2.0',
    catalog_id: item.catalog_id,
    source_id: item.source_id,
    pack_slug: item.pack_slug,
    pack_index: item.pack_index,
    category_group: item.category_group,
    effect_name: item.effect_name,
    display_name: item.display_name,
    variant_tag: item.variant_tag,
    hierarchy: item.hierarchy,
    easing_hint: item.easing_hint,
    reference: item.reference,
    status: 'in-review',
    is_3d: is3d,
    backface_visibility: 'hidden',
    has_backside_color: false,
    default_duration: defaultDuration,
    position: position,
    tags: tags,
    targets: {
      js: true,
      ae: true,
      loopeditor: true,
    },
  };

  if (mathParameters !== null) {
    spec.math_parameters = mathParameters;
  }
  if (templateSpec !== null) {
    spec.template_spec = templateSpec;
  }
  if (assetSpec !== null) {
    spec.asset_spec = assetSpec;
  }
  if (assetMeta !== null) {
    spec.asset_meta = assetMeta;
  }

  return spec;
}

// build_pilot_2: main entry point.
export function build_pilot_2() {
  configureDebug({ enabled: false });
  const log = getDebugger('build_pilot_2');
  log.enter({ pilotCount: PILOT_IDS.length });

  const loaded = build_pilot_2_a();
  const pilotItems = [];
  const ledgerEntries = {};
  const packCounts = {};
  const groupCounts = {
    'animation-presets': 0,
    'motion-templates': 0,
    'visual-assets': 0,
  };

  for (let i = 0; i < PILOT_IDS.length; i = i + 1) {
    const cid = PILOT_IDS[i];
    const baseItem = loaded.byId.get(cid);
    if (baseItem === undefined) {
      throw new Error('Pilot ID not found in base catalog: ' + cid);
    }
    const spec = build_pilot_2_b(baseItem);
    pilotItems.push(spec);

    if (packCounts[spec.pack_slug] === undefined) {
      packCounts[spec.pack_slug] = 0;
    }
    packCounts[spec.pack_slug] = packCounts[spec.pack_slug] + 1;
    groupCounts[spec.category_group] = groupCounts[spec.category_group] + 1;

    ledgerEntries[cid] = {
      catalog_id: cid,
      pack_slug: spec.pack_slug,
      display_name: spec.display_name,
      variant_tag: spec.variant_tag,
      reference_url: spec.reference.url,
      serial: spec.reference.serial,
      status: 'in-review',
      verified_targets: {
        js: false,
        ae: false,
        loopeditor: false,
      },
      notes: '',
      updated_at: null,
    };
  }

  // Step 1: ensure output directories exist.
  fs.mkdirSync(PILOT_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(DEMO_DATA_PATH), { recursive: true });

  const pilotDoc = {
    schemaVersion: '2.0',
    title: 'LoopEditor 108-Item Horizontal-Slice Pilot Catalog',
    description: 'Representative real catalog items spanning all 19 scraped Mister Horse sheets with 100% original MIT procedural implementations.',
    totalPilotItems: pilotItems.length,
    groupCounts: groupCounts,
    packCounts: packCounts,
    items: pilotItems,
  };

  const pilotPath = path.join(PILOT_DIR, 'pilot-effects.json');
  // Step 2: write pilot-effects.json.
  fs.writeFileSync(pilotPath, JSON.stringify(pilotDoc, null, 2), 'utf8');

  const ledgerDoc = {
    schemaVersion: '2.0',
    totalCatalogItems: loaded.masterIndex.totalItems,
    totalPilotItems: pilotItems.length,
    summary: {
      verified: 0,
      'in-review': pilotItems.length,
      'needs-fix': 0,
      unverified: loaded.masterIndex.totalItems - pilotItems.length,
    },
    entries: ledgerEntries,
  };
  const ledgerPath = path.join(CATALOG_DIR, 'verification-ledger.json');
  // Step 3: write verification-ledger.json.
  fs.writeFileSync(ledgerPath, JSON.stringify(ledgerDoc, null, 2), 'utf8');

  // Step 4: write ES module data bundle for browser demos (works over both http:// and file://).
  const demoLines = [
    '// File: js-engine/demos/pilot-data.js',
    '// Auto-generated by catalog/scripts/build_pilot_2.js. Do not hand-edit.',
    '// Exports PILOT_CATALOG and MASTER_INDEX for offline and HTTP demo pages.',
    '',
    'export const MASTER_INDEX = ' + JSON.stringify(loaded.masterIndex, null, 2) + ';',
    '',
    'export const PILOT_CATALOG = ' + JSON.stringify(pilotDoc, null, 2) + ';',
    '',
  ];
  fs.writeFileSync(DEMO_DATA_PATH, demoLines.join('\n'), 'utf8');

  console.log('Wrote ' + pilotPath + ' (' + pilotItems.length + ' items)');
  console.log('Wrote ' + ledgerPath);
  console.log('Wrote ' + DEMO_DATA_PATH);
  console.log('Group counts:', JSON.stringify(groupCounts));
  log.exit({ count: pilotItems.length });
  return pilotDoc;
}

if (process.argv[1] === THIS_FILE) {
  build_pilot_2();
}
