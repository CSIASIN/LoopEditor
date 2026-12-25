// File: src/shared_effects_demo.js
// Builds declarative LoopEditor showcase projects for the 108 pilot effects,
// composited over real video/photo backdrops from library/core-assets/ (Magnific)
// or built-in assets/ fallback media.
// Rule: NEVER write FFmpeg filter strings here.
//
// Called by: example.js, src/index.js, test/magnific-and-demo.test.js
// Calls: effects/effects_1.js, src/shared_magnific.js, src/shared_debug.js

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEffectCatalog } from '../effects/effects_1.js';
import { readCoreAssetsManifest } from './shared_magnific.js';
import { getDebugger } from './shared_debug.js';

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT_DIR = path.resolve(THIS_DIR, '..');

export function selectPilotEffects(options) {
  const log = getDebugger('selectPilotEffects');
  let opts = {};
  if (options !== undefined && options !== null) {
    opts = options;
  }
  const catalog = loadEffectCatalog();
  const allItems = catalog.items;
  log.enter({ totalAvailable: allItems.length, mode: opts.mode || 'auto' });

  let selected = [];
  if (typeof opts.ids === 'string' && opts.ids.trim() !== '') {
    const rawIds = opts.ids.split(',');
    const wanted = [];
    for (let i = 0; i < rawIds.length; i = i + 1) {
      const cleaned = rawIds[i].trim();
      if (cleaned !== '') {
        wanted.push(cleaned);
      }
    }
    for (let i = 0; i < wanted.length; i = i + 1) {
      const targetId = wanted[i];
      for (let j = 0; j < allItems.length; j = j + 1) {
        if (allItems[j].catalog_id === targetId) {
          selected.push(allItems[j]);
        }
      }
    }
  } else if (typeof opts.pack === 'string' && opts.pack.trim() !== '') {
    const wantedPack = opts.pack.trim().toLowerCase();
    for (let i = 0; i < allItems.length; i = i + 1) {
      if (allItems[i].pack_slug.toLowerCase() === wantedPack) {
        selected.push(allItems[i]);
      }
    }
  } else if (typeof opts.group === 'string' && opts.group.trim() !== '') {
    const wantedGroup = opts.group.trim().toLowerCase();
    for (let i = 0; i < allItems.length; i = i + 1) {
      if (allItems[i].category_group.toLowerCase() === wantedGroup) {
        selected.push(allItems[i]);
      }
    }
  } else if (opts.all === true) {
    selected = allItems.slice();
  } else {
    // Default highlight mode: pick 1 representative effect from each of the 19 packs.
    const seenPacks = new Set();
    for (let i = 0; i < allItems.length; i = i + 1) {
      const item = allItems[i];
      if (seenPacks.has(item.pack_slug) === false) {
        seenPacks.add(item.pack_slug);
        selected.push(item);
      }
    }
  }

  let offset = 0;
  if (typeof opts.offset === 'number' && opts.offset > 0) {
    offset = Math.floor(opts.offset);
  }
  if (offset > 0) {
    selected = selected.slice(offset);
  }
  if (typeof opts.limit === 'number' && opts.limit > 0) {
    selected = selected.slice(0, Math.floor(opts.limit));
  }

  log.exit({ selectedCount: selected.length });
  return selected;
}

function pickBackdropLayer(backdrops, index, durationSec, width, height) {
  if (backdrops.length === 0) {
    return null;
  }
  const chosen = backdrops[index % backdrops.length];
  if (chosen.kind === 'videos') {
    return {
      type: 'video',
      src: chosen.localPath,
      fit: 'cover',
      duration: durationSec,
      volume: 0,
      zIndex: 0,
    };
  }
  return {
    type: 'image',
    src: chosen.localPath,
    fit: 'cover',
    width: width,
    height: height,
    duration: durationSec,
    zIndex: 0,
  };
}

function collectVisualBackdrops(manifest, width, height) {
  const portraitMode = height > width;
  const preferred = [];
  const secondary = [];
  for (let i = 0; i < manifest.items.length; i = i + 1) {
    const entry = manifest.items[i];
    if (entry.kind !== 'videos' && entry.kind !== 'images') {
      continue;
    }
    const wantsPortrait = portraitMode && entry.orientation === 'portrait';
    const wantsLandscape = !portraitMode && entry.orientation === 'landscape';
    if (wantsPortrait || wantsLandscape) {
      preferred.push(entry);
    } else {
      secondary.push(entry);
    }
  }
  if (preferred.length > 0) {
    return preferred;
  }
  return secondary;
}

export function buildEffectsShowcaseProject(options) {
  const log = getDebugger('buildEffectsShowcaseProject');
  let opts = {};
  if (options !== undefined && options !== null) {
    opts = options;
  }
  const rootDir = opts.rootDir || DEFAULT_ROOT_DIR;
  let width = 1280;
  let height = 720;
  if (opts.ratio === '9:16') {
    width = 1080;
    height = 1920;
  } else if (opts.ratio === '1:1') {
    width = 1080;
    height = 1080;
  }
  let fps = 30;
  if (typeof opts.fps === 'number' && opts.fps >= 1) {
    fps = opts.fps;
  }
  let sceneDuration = 2.0;
  if (typeof opts.sceneDuration === 'number' && opts.sceneDuration > 0.3) {
    sceneDuration = opts.sceneDuration;
  }
  let useBackdrop = true;
  if (opts.backdrop === 'none' || opts.backdrop === false) {
    useBackdrop = false;
  }

  const effects = selectPilotEffects(opts);
  if (effects.length === 0) {
    throw new Error('No pilot effects matched the given filter. Try: node example.js effects --list');
  }

  const manifest = readCoreAssetsManifest(rootDir);
  const backdrops = collectVisualBackdrops(manifest, width, height);
  log.enter({ effectCount: effects.length, backdropSource: manifest.source, backdropCount: backdrops.length, useBackdrop: useBackdrop });

  const scenes = [];
  for (let i = 0; i < effects.length; i = i + 1) {
    const spec = effects[i];
    const sceneId = 'fx-' + String(i + 1).padStart(3, '0') + '-' + spec.catalog_id;
    const layers = [];

    let isFullFrameEffect = false;
    if (spec.pack_slug === 'backgrounds-2' || spec.pack_slug === 'animated-textures') {
      isFullFrameEffect = true;
    }

    let sceneObj = {
      id: sceneId,
      duration: sceneDuration,
      layers: layers,
    };

    if (spec.pack_slug === 'filmmakers-transitions') {
      // For transition packs, transition directly from the previous backdrop into a new backdrop clip/photo.
      if (i === 0) {
        const leadBg = pickBackdropLayer(backdrops, 0, Math.min(1.4, sceneDuration), width, height);
        const leadLayers = [];
        if (leadBg !== null) {
          leadLayers.push(leadBg);
        }
        leadLayers.push({
          type: 'text',
          text: 'TRANSITIONS REEL',
          size: Math.round(height * 0.08),
          color: '#ffffff',
          position: 'center',
          zIndex: 4,
          background: { color: '#0b1120aa', padding: 18, radius: 12 },
        });
        scenes.push({
          id: 'fx-000-intro',
          duration: Math.min(1.4, sceneDuration),
          layers: leadLayers,
        });
      }
      sceneObj.effectTransition = {
        catalogId: spec.catalog_id,
        duration: Math.min(0.75, sceneDuration * 0.45),
      };
      if (useBackdrop === true) {
        const bgLayer = pickBackdropLayer(backdrops, i + 1, sceneDuration, width, height);
        if (bgLayer !== null) {
          layers.push(bgLayer);
        }
      }
    } else {
      if (useBackdrop === true && isFullFrameEffect === false) {
        const bgLayer = pickBackdropLayer(backdrops, i, sceneDuration, width, height);
        if (bgLayer !== null) {
          layers.push(bgLayer);
        }
      }
      let effectLayer = {
        type: 'effect',
        catalogId: spec.catalog_id,
        duration: sceneDuration,
        zIndex: 2,
      };
      if (spec.pack_slug === 'icons' || spec.pack_slug === 'hand-drawn-stuff' || spec.pack_slug === 'shape-elements') {
        effectLayer.width = Math.round(Math.min(width, height) * 0.62);
        effectLayer.height = Math.round(Math.min(width, height) * 0.62);
      } else if (spec.category_group === 'motion-templates') {
        effectLayer.width = Math.round(width * 0.78);
        effectLayer.height = Math.round(height * 0.56);
      } else if (spec.pack_slug.includes('illustrations')) {
        effectLayer.width = Math.round(Math.min(width, height) * 0.68);
        effectLayer.height = Math.round(Math.min(width, height) * 0.68);
      }
      layers.push(effectLayer);
    }

    // Crisp self-documenting caption badge at bottom-left on every scene.
    let caption = spec.catalog_id + ' · ' + spec.display_name + ' [' + spec.pack_slug + ']';
    if (caption.length > 68) {
      caption = caption.slice(0, 65) + '...';
    }
    layers.push({
      type: 'text',
      text: caption,
      size: Math.max(20, Math.round(height * 0.032)),
      color: '#f8fafc',
      position: 'bottom-left',
      margin: '4%',
      zIndex: 10,
      background: { color: '#090e1acc', padding: 12, radius: 8 },
    });

    scenes.push(sceneObj);
  }

  const projectDoc = {
    schemaVersion: '1.0',
    meta: {
      name: 'effects-showcase',
      backdropSource: manifest.source,
      effectCount: effects.length,
    },
    composition: {
      width: width,
      height: height,
      fps: fps,
      background: '#0b1120',
    },
    scenes: scenes,
  };

  log.exit({ sceneCount: scenes.length, backdropSource: manifest.source });
  return projectDoc;
}
