#!/usr/bin/env node
// File: scripts/fetch_magnific_assets_1.js
// Downloads private commercial testing media (videos, photos, icons) from the Magnific API
// using MAGNIFIC_API_KEY (or FREEPIK_API_KEY) stored in your local .env file.
// Saved into gitignored library/core-assets/ so paid assets are never committed publicly.
//
// Called by: npm run assets:magnific
// Calls: src/shared_magnific.js, src/shared_debug.js

import { parseArgs } from 'node:util';
import { fetchCoreAssetPack, getMagnificApiKey, DEFAULT_CORE_PRESET } from '../src/shared_magnific.js';
import { configureDebug } from '../src/shared_debug.js';

function splitList(rawValue) {
  if (typeof rawValue !== 'string' || rawValue.trim() === '') {
    return null;
  }
  const parts = rawValue.split(',');
  const out = [];
  for (let i = 0; i < parts.length; i = i + 1) {
    const cleaned = parts[i].trim();
    if (cleaned !== '') {
      out.push(cleaned);
    }
  }
  return out;
}

const parsed = parseArgs({
  allowPositionals: true,
  options: {
    videos: { type: 'string' },
    images: { type: 'string' },
    icons: { type: 'string' },
    limit: { type: 'string', default: '1' },
    'out-dir': { type: 'string' },
    'env-path': { type: 'string' },
    'dry-run': { type: 'boolean', default: false },
    debug: { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
});

if (parsed.values.help === true) {
  console.log('Usage: node scripts/fetch_magnific_assets_1.js [options]');
  console.log('');
  console.log('Options:');
  console.log('  --videos "q1,q2"   Comma-separated video search queries');
  console.log('  --images "q1,q2"   Comma-separated image search queries');
  console.log('  --icons "q1,q2"    Comma-separated icon search queries');
  console.log('  --limit <n>        Max items downloaded per query (default: 1)');
  console.log('  --out-dir <path>   Custom destination (default: library/core-assets)');
  console.log('  --dry-run          Print planned queries without calling the API');
  console.log('  --debug            Enable full debug trace logging');
  process.exit(0);
}

configureDebug({ enabled: parsed.values.debug === true });

const limitNum = Math.max(1, Number(parsed.values.limit) || 1);
const videos = splitList(parsed.values.videos);
const images = splitList(parsed.values.images);
const icons = splitList(parsed.values.icons);

let chosenVideos = DEFAULT_CORE_PRESET.videos;
if (videos !== null) {
  chosenVideos = videos;
}
let chosenImages = DEFAULT_CORE_PRESET.images;
if (images !== null) {
  chosenImages = images;
}
let chosenIcons = DEFAULT_CORE_PRESET.icons;
if (icons !== null) {
  chosenIcons = icons;
}
const options = {
  videos: chosenVideos,
  images: chosenImages,
  icons: chosenIcons,
  limit: limitNum,
  outDir: parsed.values['out-dir'],
  envPath: parsed.values['env-path'],
  dryRun: parsed.values['dry-run'] === true,
};

if (options.dryRun === false) {
  const apiKey = getMagnificApiKey({ envPath: options.envPath });
  if (apiKey === '') {
    console.error('Missing Magnific API key.');
    console.error('');
    console.error('Setup steps:');
    console.error('  1. cp .env.example .env');
    console.error('  2. Edit .env and set MAGNIFIC_API_KEY=<your-magnific-api-key>');
    console.error('  3. Re-run: npm run assets:magnific');
    console.error('');
    console.error('Note: .env and library/core-assets/ are gitignored and stay private.');
    process.exit(1);
  }
}

try {
  const manifest = await fetchCoreAssetPack(options);
  if (options.dryRun === true) {
    console.log(JSON.stringify(manifest, null, 2));
  } else {
    console.log('Downloaded ' + String(manifest.totalItems) + ' private Magnific core asset(s).');
    console.log('Manifest: ' + manifest.manifestPath);
    if (manifest.skipped.length > 0) {
      console.log('Skipped: ' + String(manifest.skipped.length));
      for (let i = 0; i < manifest.skipped.length; i = i + 1) {
        const s = manifest.skipped[i];
        console.log('  - ' + s.kind + ' "' + s.query + '" (id ' + String(s.resourceId) + '): ' + s.reason);
      }
    }
  }
} catch (error) {
  console.error('FAILED: ' + error.message);
  process.exit(1);
}
