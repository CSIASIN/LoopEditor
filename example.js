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
import { Composition, PROFILES } from './src/index.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const tplDir = path.join(root, 'templates');
const templates = fs.readdirSync(tplDir).filter((f) => f.endsWith('.json')).sort();

const { values: o, positionals: [want] } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', short: 'o' }, profile: { type: 'string', short: 'p', default: 'final-1080p-hq' },
    var: { type: 'string', multiple: true }, ratio: { type: 'string' }, size: { type: 'string' },
    'dry-run': { type: 'boolean' }, list: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  },
});

if (o.list || o.help || !want) {
  console.log('Templates:\n' + templates.map((t) => `  ${t}`).join('\n'));
  console.log(`\nUsage: node example.js <01|name|path|all> [-o out.mp4] [-p ${Object.keys(PROFILES).join('|')}] [--ratio 9:16] [--var k=v] [--dry-run]`);
  process.exit(o.list || o.help ? 0 : 1);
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
