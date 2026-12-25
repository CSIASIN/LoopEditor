import path from 'node:path';
import { SCHEMA_VERSION, ValidationError, deepMap, even, isObj } from './util.js';
import { getLayer, layerTypes } from './plugins/index.js';
import { ANCHORS, SAFE_ZONES } from './units.js';
import { FIT_MODES } from './fit.js';
import { parseEase } from './easing.js';
import { PRESETS_IN, PRESETS_OUT, CONTINUOUS } from './animation.js';
import { expandWatermarkToGlobalLayer } from './shared_watermark.js';
import { validateExports, applyLayerOverrides } from './shared_exports.js';
import { expandEffectLayer, applyLayerEffectPreset, expandSceneEffectTransition } from '../effects/effects_1.js';

export const XFADE = new Set(['fade', 'fadeblack', 'fadewhite', 'fadegrays', 'dissolve', 'wipeleft', 'wiperight', 'wipeup', 'wipedown',
  'slideleft', 'slideright', 'slideup', 'slidedown', 'smoothleft', 'smoothright', 'smoothup', 'smoothdown', 'circlecrop', 'rectcrop',
  'circleopen', 'circleclose', 'vertopen', 'vertclose', 'horzopen', 'horzclose', 'radial', 'pixelize', 'distance',
  'diagtl', 'diagtr', 'diagbl', 'diagbr', 'hlslice', 'hrslice', 'vuslice', 'vdslice', 'hblur', 'zoomin', 'squeezeh', 'squeezev']);
export const BLEND = ['normal', 'screen', 'multiply', 'overlay', 'softlight', 'addition', 'lighten', 'darken'];

/** Versioned migrations: key = version being migrated FROM. Old templates keep rendering on newer engines. */
export const MIGRATIONS = {
  // '0.9': (doc) => ({ ...doc, schemaVersion: '1.0', composition: { ...doc.composition, fps: doc.composition.framerate } }),
};
export function migrate(doc) {
  let v = doc.schemaVersion ?? SCHEMA_VERSION;
  while (v !== SCHEMA_VERSION) {
    const m = MIGRATIONS[v];
    if (!m) throw new Error(`Unsupported schemaVersion "${v}" (engine speaks ${SCHEMA_VERSION}, no migration registered)`);
    doc = m(doc); v = doc.schemaVersion;
  }
  return { ...doc, schemaVersion: SCHEMA_VERSION };
}

/** {{var}} / {{a.b}} substitution; a string that is exactly one placeholder keeps the variable's native type. */
export function interpolate(doc, vars = {}) {
  const missing = new Set();
  const get = (k) => k.split('.').reduce((o, p) => o?.[p], vars);
  const out = deepMap(doc, (v) => {
    if (typeof v !== 'string' || !v.includes('{{')) return v;
    const whole = /^\s*\{\{\s*([\w.]+)\s*\}\}\s*$/.exec(v);
    if (whole) { const r = get(whole[1]); if (r === undefined) missing.add(whole[1]); return r ?? v; }
    return v.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, k) => { const r = get(k); if (r === undefined) missing.add(k); return r ?? ''; });
  });
  if (missing.size) throw new ValidationError([...missing].map((k) => ({ path: 'variables', message: `unknown variable {{${k}}}` })));
  return out;
}

const COMMON_PATH_KEYS = ['src', 'fontFile'];
const resolveP = (p, dir) => (typeof p !== 'string' || /^(https?:)?\/\//.test(p) || path.isAbsolute(p) ? p : path.resolve(dir, p));

export function normalize(input, { baseDir = process.cwd(), ratio, exportName, safeZone } = {}) {
  const errors = [];
  const err = (p, m) => errors.push({ path: p, message: m });
  const doc = migrate(structuredClone(input));
  const ids = new Set();

  // ---- composition ----
  const c = { width: 1920, height: 1080, fps: 30, background: '#000000', safeZone: 'none', debugSafeZone: false,
    defaults: { duration: 3 }, audio: { loudnorm: null, duck: { threshold: 0.03, ratio: 10, attack: 20, release: 500 } }, ...(doc.composition ?? {}) };
  if (safeZone !== undefined) {
    c.safeZone = safeZone;
  }
  c.audio = { loudnorm: null, ...c.audio, duck: { threshold: 0.03, ratio: 10, attack: 20, release: 500, ...(c.audio?.duck ?? {}) } };
  for (const k of ['width', 'height']) if (!(c[k] > 0)) err(`composition.${k}`, 'must be a positive number');
  if (!(c.fps >= 1 && c.fps <= 120)) err('composition.fps', 'must be 1..120');
  if (typeof c.safeZone === 'string' && !SAFE_ZONES[c.safeZone]) err('composition.safeZone', `one of ${Object.keys(SAFE_ZONES).join(', ')}`);
  c.width = even(c.width); c.height = even(c.height); // libx264/yuv420p need even sizes

  // ---- layers ----
  function layer(raw, p, scope) {
    if (!isObj(raw)) { err(p, 'layer must be an object'); return null; }
    const overridden = applyLayerOverrides(raw, { exportName: exportName, ratio: ratio, width: c.width, height: c.height });
    const plugin = getLayer(overridden.type);
    if (!plugin) { err(`${p}.type`, `unknown layer type "${overridden.type}" (registered: ${layerTypes().join(', ')})`); return null; }
    const L = { opacity: 1, scale: 1, rotation: 0, anchor: 'center', zIndex: 0, blend: 'normal', ...plugin.defaults, ...overridden };
    L.id ??= `${scope}-${overridden.type}-${ids.size}`;
    if (ids.has(L.id)) err(`${p}.id`, `duplicate id "${L.id}"`); ids.add(L.id);
    for (const k of COMMON_PATH_KEYS) if (L[k]) L[k] = resolveP(L[k], baseDir);
    if (L.filters?.lut) L.filters = { ...L.filters, lut: resolveP(L.filters.lut, baseDir) };

    // position shorthand ('bottom-center' + margin) is resolved numerically by the compiler
    if (L.position) { if (!ANCHORS[L.position]) err(`${p}.position`, `one of ${Object.keys(ANCHORS).join(', ')}`); else L.anchor = L.position; }
    L.x ??= '50%'; L.y ??= '50%';
    try { for (const a of [L.anchor]) if (!Array.isArray(a) && !ANCHORS[a]) throw new Error(`unknown anchor "${a}"`); } catch (e) { err(`${p}.anchor`, e.message); }
    if (!(L.opacity >= 0 && L.opacity <= 1)) err(`${p}.opacity`, '0..1');
    if (!BLEND.includes(L.blend)) err(`${p}.blend`, BLEND.join(' | '));
    if (plugin.kind === 'visual' && !FIT_MODES.includes(L.fit ?? 'cover')) err(`${p}.fit`, FIT_MODES.join(' | '));
    if (L.start !== undefined && !(L.start >= 0)) err(`${p}.start`, '>= 0');
    if (L.duration !== undefined && L.duration !== 'end' && L.duration !== 'auto' && !(L.duration > 0)) err(`${p}.duration`, 'positive seconds, "auto" or "end"');
    try { // animation names + easing are validated early
      const a = typeof L.animation === 'string' ? { in: [L.animation] } : L.animation ?? {};
      for (const x of [].concat(a.in ?? [])) if (!PRESETS_IN.includes(x)) throw new Error(`animation.in "${x}" (${PRESETS_IN.join(', ')})`);
      for (const x of [].concat(a.out ?? [])) if (!PRESETS_OUT.includes(x)) throw new Error(`animation.out "${x}" (${PRESETS_OUT.join(', ')})`);
      for (const x of [].concat(a.during ?? [])) if (!CONTINUOUS.includes(x)) throw new Error(`animation.during "${x}" (${CONTINUOUS.join(', ')})`);
      if (a.easing) parseEase(a.easing);
      for (const [prop, kfs] of Object.entries(L.keyframes ?? {})) { if (!['x', 'y', 'scale', 'rotation', 'opacity', 'focalX', 'focalY'].includes(prop)) throw new Error(`keyframes.${prop} unsupported`); kfs.forEach((k) => parseEase(k.ease ?? 'linear')); }
    } catch (e) { err(`${p}`, e.message); }

    // audio normalisation (every layer may carry its own audio)
    if (plugin.kind === 'audio') {
      L.audio = { src: L.src, volume: L.volume, fadeIn: L.fadeIn, fadeOut: L.fadeOut, overflow: L.overflow, role: L.role ?? 'sfx', duck: L.duck, in: L.in, delay: L.delay };
    } else if (typeof L.audio === 'string') L.audio = { src: L.audio };
    if (L.audio) {
      L.audio = { ...L.audio }; if (L.audio.src) L.audio.src = resolveP(L.audio.src, baseDir);
      L.audio.role ??= 'sfx';
      if (L.audio.role === 'music') L.audio.overflow ??= 'loop';
      const d = L.audio.duck ?? (L.audio.role === 'music');
      L.audio.duck = d === false ? null : { ...c.audio.duck, ...(isObj(d) ? d : {}) };
      for (const k of Object.keys(L.audio)) if (L.audio[k] === undefined) delete L.audio[k];
    }
    plugin.validate(L, (f, m) => err(`${p}.${f}`, m));
    return L;
  }

  // ---- scenes ----
  let scenes = [];
  if (!Array.isArray(doc.scenes) || !doc.scenes.length) err('scenes', 'at least one scene required');
  else scenes = doc.scenes.map((s, i) => {
    const p = `scenes[${i}]`, sc = { id: s.id ?? `scene-${i + 1}`, duration: s.duration ?? 'auto', background: s.background, transition: s.transition ?? null, layers: [] };
    if (ids.has(sc.id)) err(`${p}.id`, 'duplicate id'); ids.add(sc.id);
    if (sc.duration !== 'auto' && !(sc.duration > 0)) err(`${p}.duration`, 'positive seconds or "auto"');
    if (s.effectTransition !== undefined && s.effectTransition !== null) {
      const expandedTrans = expandSceneEffectTransition(s.effectTransition, function (f, m) { err(p + '.' + f, m); });
      if (expandedTrans !== null) {
        sc.transition = expandedTrans;
      }
    }
    if (sc.transition) {
      const t = typeof sc.transition === 'string' ? { type: sc.transition } : sc.transition;
      sc.transition = t.type === 'none' || t.type === 'cut' ? null : { type: t.type, duration: t.duration ?? 0.5 };
      if (sc.transition && !XFADE.has(sc.transition.type)) err(`${p}.transition.type`, `unknown xfade transition "${t.type}"`);
      if (sc.transition && !(sc.transition.duration > 0)) err(`${p}.transition.duration`, '> 0');
      if (sc.transition && i === 0) sc.transition = null; // nothing to transition from
    }
    (s.layers ?? []).forEach((l, j) => {
      if (isObj(l) && l.type === 'effect') {
        const expandedLayers = expandEffectLayer(l, { width: c.width, height: c.height }, function (f, m) { err(p + '.layers[' + j + '].' + f, m); });
        for (let eIdx = 0; eIdx < expandedLayers.length; eIdx = eIdx + 1) {
          let candidate = expandedLayers[eIdx];
          if (l.effect !== undefined && l.effect !== null) {
            const withEffect = Object.assign({}, candidate, { effect: l.effect });
            candidate = applyLayerEffectPreset(withEffect, function (f, m) { err(p + '.layers[' + j + '].' + f, m); });
          }
          const L = layer(candidate, `${p}.layers[${j}]`, sc.id);
          if (L) sc.layers.push(L);
        }
      } else {
        let withPreset = l;
        if (isObj(l)) {
          withPreset = applyLayerEffectPreset(l, function (f, m) { err(p + '.layers[' + j + '].' + f, m); });
        }
        const L = layer(withPreset, `${p}.layers[${j}]`, sc.id);
        if (L) sc.layers.push(L);
      }
    });
    if (!sc.layers.length) err(`${p}.layers`, 'scene needs at least one layer');
    return sc;
  });
  const globalLayers = (doc.global ?? []).map((l, j) => layer(l, `global[${j}]`, 'g')).filter(Boolean);

  if (doc.exports !== undefined) {
    validateExports(doc.exports, err);
  }

  if (c.watermark !== undefined && c.watermark !== null && c.watermark !== false) {
    const wmRaw = expandWatermarkToGlobalLayer(c.watermark, { width: c.width, height: c.height, ratio: ratio, exportName: exportName, baseDir: baseDir, err: err });
    if (wmRaw !== null) {
      const wmLayer = layer(wmRaw, 'composition.watermark', 'g');
      if (wmLayer) {
        globalLayers.push(wmLayer);
      }
    }
  }

  if (errors.length) throw new ValidationError(errors);
  const resultIr = { schemaVersion: SCHEMA_VERSION, meta: doc.meta ?? {}, composition: c, scenes, global: globalLayers };
  if (Array.isArray(doc.exports) && doc.exports.length > 0) {
    resultIr.exports = doc.exports;
  }
  return resultIr;
}
