#!/usr/bin/env node
// Render any templates/*.json through the Composition class.
//
//   node example.js --list
//   node example.js 01                       # match by prefix/name/path; writes ~/Downloads/<template>.mp4
//   node example.js 04 -p draft-480p-fast    # fast low-res preview
//   node example.js 05 --ratio 9:16 --var title="My Product" --var price='$49'
//   node example.js 02 -o ~/Desktop/test.mp4
//   node example.js 02 --dry-run             # print resolved timeline + ffmpeg commands/filtergraphs only
//   node example.js all -p draft-480p-fast   # render every JSON template (smoke test)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import {
  Composition,
  PROFILES,
  buildAudioConcatProject,
  loadEffectCatalog,
  buildEffectsShowcaseProject,
  fetchCoreAssetPack,
  getMagnificApiKey,
  DEFAULT_CORE_PRESET,
} from './src/index.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const tplDir = path.join(root, 'templates');
const templates = fs.readdirSync(tplDir).filter((f) => f.endsWith('.json')).sort();

const { values: o, positionals: [want] } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', short: 'o' }, profile: { type: 'string', short: 'p', default: 'final-1080p-hq' },
    var: { type: 'string', multiple: true }, ratio: { type: 'string' }, size: { type: 'string' },
    'dry-run': { type: 'boolean' }, list: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
    audio: { type: 'string', multiple: true }, overlap: { type: 'string' }, crossfade: { type: 'string' }, loudnorm: { type: 'string' },
    group: { type: 'string' }, pack: { type: 'string' }, ids: { type: 'string' }, all: { type: 'boolean' },
    limit: { type: 'string' }, offset: { type: 'string' }, 'scene-duration': { type: 'string' }, backdrop: { type: 'string' },
    videos: { type: 'string' }, images: { type: 'string' }, icons: { type: 'string' },
  },
});

if ((o.list && want !== 'effects') || o.help || !want) {
  console.log('Templates:\n' + templates.map((t) => `  ${t}`).join('\n'));
  console.log(`\nUsage: node example.js <01|name|path|all> [-o out.mp4] [-p ${Object.keys(PROFILES).join('|')}] [--ratio 9:16] [--var k=v] [--dry-run]`);
  console.log('       node example.js effects [--list] [--group animation-presets|motion-templates|visual-assets] [--pack slug] [--ids mh_00270,mh_04377] [--all] [--limit N] [--scene-duration 2.0] [--backdrop auto|none] [-p draft-480p-fast] [-o out.mp4]');
  console.log('       node example.js fetch-assets [--videos "q1,q2"] [--images "q1,q2"] [--icons "q1,q2"] [--limit 1] [--dry-run]');
  console.log('       node example.js audio-concat --audio a.mp3 --audio b.mp3 [--overlap 1.5] [--crossfade tri|qsin|esin|log] [--loudnorm -14] [-o out.m4a]');
  process.exit(o.list || o.help ? 0 : 1);
}

if (want === 'fetch-assets') {
  const limitNum = Math.max(1, Number(o.limit) || 1);
  let videoList = DEFAULT_CORE_PRESET.videos;
  if (typeof o.videos === 'string' && o.videos.trim() !== '') {
    videoList = o.videos.split(',').map((s) => s.trim()).filter(Boolean);
  }
  let imageList = DEFAULT_CORE_PRESET.images;
  if (typeof o.images === 'string' && o.images.trim() !== '') {
    imageList = o.images.split(',').map((s) => s.trim()).filter(Boolean);
  }
  let iconList = DEFAULT_CORE_PRESET.icons;
  if (typeof o.icons === 'string' && o.icons.trim() !== '') {
    iconList = o.icons.split(',').map((s) => s.trim()).filter(Boolean);
  }
  if (!o['dry-run'] && getMagnificApiKey() === '') {
    console.error('Missing MAGNIFIC_API_KEY in .env. Copy .env.example to .env, add your key, then re-run: node example.js fetch-assets');
    process.exit(1);
  }
  try {
    const manifest = await fetchCoreAssetPack({
      videos: videoList,
      images: imageList,
      icons: iconList,
      limit: limitNum,
      dryRun: o['dry-run'] === true,
    });
    if (o['dry-run']) {
      console.log(JSON.stringify(manifest, null, 2));
    } else {
      console.log('Downloaded ' + String(manifest.totalItems) + ' private Magnific core asset(s) -> ' + manifest.manifestPath);
    }
  } catch (e) {
    console.error('  FAILED: ' + e.message);
    process.exit(1);
  }
  process.exit(0);
}

if (want === 'effects') {
  if (o.list) {
    const catalog = loadEffectCatalog();
    console.log('Pilot effects (' + String(catalog.totalPilotItems) + ' items across 19 packs):');
    let currentPack = '';
    for (let i = 0; i < catalog.items.length; i = i + 1) {
      const item = catalog.items[i];
      if (item.pack_slug !== currentPack) {
        currentPack = item.pack_slug;
        console.log('\n  [' + currentPack + '] (' + item.category_group + ')');
      }
      console.log('    ' + item.catalog_id + '  ' + item.display_name);
    }
    process.exit(0);
  }
  const outPath = o.out ? path.resolve(o.out.replace(/^~/, os.homedir())) : path.join(os.homedir(), 'Downloads', 'effects-showcase.mp4');
  let limitVal = undefined;
  if (o.limit !== undefined) {
    limitVal = Number(o.limit);
  }
  let offsetVal = undefined;
  if (o.offset !== undefined) {
    offsetVal = Number(o.offset);
  }
  let sceneDur = undefined;
  if (o['scene-duration'] !== undefined) {
    sceneDur = Number(o['scene-duration']);
  }
  try {
    const doc = buildEffectsShowcaseProject({
      rootDir: root,
      group: o.group,
      pack: o.pack,
      ids: o.ids,
      all: o.all === true,
      limit: limitVal,
      offset: offsetVal,
      sceneDuration: sceneDur,
      backdrop: o.backdrop,
      ratio: o.ratio,
    });
    const comp = Composition.fromJSON(doc, { baseDir: root });
    console.log('\n=== effects-showcase  (' + comp.composition.width + 'x' + comp.composition.height + '@' + comp.composition.fps + ', ' + comp.scenes.length + ' scene(s), backdrop: ' + doc.meta.backdropSource + ')');
    const res = await comp.render({
      out: outPath,
      profile: o.profile,
      dryRun: o['dry-run'],
      log: function (m) { console.log('  ' + m); },
      onProgress: function (id, p) { process.stdout.write('  ' + id + ' ' + Math.floor(p * 100) + '%   \r'); },
    });
    if (o['dry-run']) {
      console.log(JSON.stringify(res.plan, null, 2));
    } else {
      console.log('\n  done -> ' + res.output);
    }
  } catch (e) {
    console.error('  FAILED: ' + e.message);
    process.exit(1);
  }
  process.exit(0);
}

if (want === 'audio-concat') {
  const audioFiles = o.audio || [];
  if (audioFiles.length === 0) {
    console.error('Missing audio files. Usage: node example.js audio-concat --audio a.mp3 --audio b.mp3 [--overlap 1.5] [-o out.m4a]');
    process.exit(1);
  }
  const defaultOut = path.join(os.homedir(), 'Downloads', 'audio-concat.m4a');
  let outPath = defaultOut;
  if (o.out) {
    outPath = path.resolve(o.out.replace(/^~/, os.homedir()));
  }
  const ext = path.extname(outPath).toLowerCase();
  let chosenProfile = o.profile;
  const profilePassed = process.argv.includes('-p') || process.argv.includes('--profile');
  if (profilePassed === false && (ext === '.m4a' || ext === '.mp3' || ext === '.wav')) {
    chosenProfile = 'audio-only';
  }
  const doc = buildAudioConcatProject({
    files: audioFiles,
    overlap: o.overlap,
    crossfade: o.crossfade,
    loudnorm: o.loudnorm,
  });
  const comp = Composition.fromJSON(doc, { baseDir: process.cwd() });
  console.log('\n=== audio-concat  (' + audioFiles.length + ' clip(s), profile: ' + chosenProfile + ')');
  try {
    const res = await comp.render({
      out: outPath,
      profile: chosenProfile,
      dryRun: o['dry-run'],
      log: function (m) { console.log('  ' + m); },
      onProgress: function (id, p) { process.stdout.write('  ' + id + ' ' + Math.floor(p * 100) + '%   \r'); },
    });
    if (o['dry-run']) {
      console.log(JSON.stringify(res.plan, null, 2));
    } else {
      console.log('\n  done -> ' + res.output);
    }
  } catch (e) {
    console.error('  FAILED: ' + e.message);
    process.exit(1);
  }
  process.exit(0);
}

// --var title="X" -> { title: "X" } (numeric strings become numbers)
const vars = {};
for (const kv of o.var ?? []) { const i = kv.indexOf('='); const v = kv.slice(i + 1); vars[kv.slice(0, i)] = v !== '' && !isNaN(v) ? Number(v) : v; }

function resolveTemplates(w) {
  if (w === 'all') return templates.map((t) => path.join(tplDir, t));
  if (fs.existsSync(w) && w.endsWith('.json')) return [path.resolve(w)];
  const hit = templates.filter((t) => t.startsWith(w) || t.replace(/\.json$/, '') === w);
  if (hit.length !== 1) { console.error(hit.length ? `"${w}" is ambiguous: ${hit.join(', ')}` : `No template matches "${w}". Try --list`); process.exit(1); }
  return [path.join(tplDir, hit[0])];
}

const files = resolveTemplates(want);
const outDir = path.join(os.homedir(), 'Downloads');
for (const file of files) {
  const base = path.basename(file, '.json');
  const out = o.out && files.length === 1 ? path.resolve(o.out.replace(/^~/, os.homedir())) : path.join(o.out ? path.resolve(o.out.replace(/^~/, os.homedir())) : outDir, `${base}.mp4`);

  // ---- the originally intended flow: JSON -> Composition -> render ----
  const comp = Composition.fromFile(file);
  console.log(`\n=== ${base}  (${comp.composition.width}x${comp.composition.height}@${comp.composition.fps}, ${comp.scenes.length} scene(s))`);
  try {
    const res = await comp.render({
      out, profile: o.profile, vars, ratio: o.ratio, size: o.size, dryRun: o['dry-run'],
      log: (m) => console.log('  ' + m),
      onProgress: (id, p) => process.stdout.write(`  ${id} ${(p * 100) | 0}%   \r`),
    });
    if (o['dry-run']) console.log(JSON.stringify(res.plan, null, 2));
    else console.log(`\n  done -> ${res.output}`);
  } catch (e) {
    console.error(`  FAILED: ${e.message}`);
    if (files.length === 1) process.exit(1);
  }
}
