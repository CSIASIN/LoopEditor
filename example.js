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
import { Composition, PROFILES, buildAudioConcatProject } from './src/index.js';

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
  },
});

if (o.list || o.help || !want) {
  console.log('Templates:\n' + templates.map((t) => `  ${t}`).join('\n'));
  console.log(`\nUsage: node example.js <01|name|path|all> [-o out.mp4] [-p ${Object.keys(PROFILES).join('|')}] [--ratio 9:16] [--var k=v] [--dry-run]`);
  console.log('       node example.js audio-concat --audio a.mp3 --audio b.mp3 [--overlap 1.5] [--crossfade tri|qsin|esin|log] [--loudnorm -14] [-o out.m4a]');
  process.exit(o.list || o.help ? 0 : 1);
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
