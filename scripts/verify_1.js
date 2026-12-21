#!/usr/bin/env node
// File: scripts/verify_1.js
// Renders example templates to MP4 and stores every result with a version number, so changes can be checked by eye.
//
//   node scripts/verify_1.js 01 --note "what changed"      one template
//   node scripts/verify_1.js all --note "what changed"     every JSON template
//
// Output:  test-output/<template>/<NN>v<k>.mp4   (for example test-output/01-slideshow-kenburns/01v1.mp4, 01v2.mp4 ...)
// Index:   test-output/INDEX.md   (one table row per render: file, date, note, result)
// Called by: npm run verify
// Calls: src/index.js (Composition), src/shared_debug.js

import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { Composition, configureDebug } from '../src/index.js';
import { updateReadmeVideos } from '../src/shared_readme_videos.js';

const rootFolder = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const templateFolder = path.join(rootFolder, 'templates');
const outputFolder = path.join(rootFolder, 'test-output');

const parsed = parseArgs({
  allowPositionals: true,
  options: {
    note: { type: 'string', default: '' },
    profile: { type: 'string', short: 'p', default: 'draft-480p-fast' },
    debug: { type: 'boolean', default: false },
  },
});
const wanted = parsed.positionals[0];
if (wanted === undefined) {
  console.log('Usage: node scripts/verify_1.js <01|name|all> --note "what changed" [-p profile] [--debug]');
  process.exit(1);
}
// Quiet by default so the result table is easy to read. Use --debug to see the full log.
configureDebug({ enabled: parsed.values.debug });

// Step 1: list the JSON templates and sort the names A to Z.
const allTemplates = fs.readdirSync(templateFolder).filter(function (name) {
  return name.endsWith('.json');
}).sort();

let chosen = [];
if (wanted === 'all') {
  chosen = allTemplates;
} else {
  for (let i = 0; i < allTemplates.length; i = i + 1) {
    if (allTemplates[i].startsWith(wanted)) {
      chosen.push(allTemplates[i]);
    }
  }
}
if (chosen.length === 0) {
  console.error('No template matches "' + wanted + '"');
  process.exit(1);
}

function nextVersion(folder, prefix) {
  fs.mkdirSync(folder, { recursive: true });
  let highest = 0;
  const names = fs.readdirSync(folder);
  for (let i = 0; i < names.length; i = i + 1) {
    // Step 2: match names like 01v12.mp4 and read the number after the "v".
    const match = new RegExp('^' + prefix + 'v(\\d+)\\.mp4$').exec(names[i]);
    if (match !== null) {
      if (Number(match[1]) > highest) {
        highest = Number(match[1]);
      }
    }
  }
  return highest + 1;
}

function addIndexRow(fileLabel, note, result) {
  const indexPath = path.join(outputFolder, 'INDEX.md');
  if (fs.existsSync(indexPath) === false) {
    fs.writeFileSync(indexPath, '# Test output index\n\n| File | Date | Note | Result |\n|---|---|---|---|\n');
  }
  const date = new Date().toISOString().slice(0, 16).replace('T', ' ');
  fs.appendFileSync(indexPath, '| ' + fileLabel + ' | ' + date + ' | ' + note.replace(/\|/g, '/') + ' | ' + result + ' |\n');
}

let failedCount = 0;
let passedCount = 0;
for (let i = 0; i < chosen.length; i = i + 1) {
  const fileName = chosen[i];
  const baseName = path.basename(fileName, '.json');
  const prefix = baseName.slice(0, 2);
  const folder = path.join(outputFolder, baseName);
  const version = nextVersion(folder, prefix);
  const outputName = prefix + 'v' + version + '.mp4';
  const outputPath = path.join(folder, outputName);
  const label = baseName + '/' + outputName;
  try {
    const composition = Composition.fromFile(path.join(templateFolder, fileName));
    await composition.render({ out: outputPath, profile: parsed.values.profile });
    console.log('OK     ' + label);
    addIndexRow(label, parsed.values.note, 'ok');
    passedCount = passedCount + 1;
  } catch (error) {
    failedCount = failedCount + 1;
    const firstLine = error.message.split('\n')[0];
    console.log('FAILED ' + label + '  ' + firstLine);
    addIndexRow(label, parsed.values.note, 'FAILED: ' + firstLine);
  }
}

if (passedCount > 0) {
  const readmePath = path.join(rootFolder, 'README.md');
  const updated = updateReadmeVideos({ readmePath: readmePath, outputFolder: outputFolder });
  console.log('README updated with ' + updated.count + ' latest test video(s) (newest first).');
}

console.log('\nFolder: ' + outputFolder);
if (failedCount > 0) {
  process.exitCode = 1;
} else {
  process.exitCode = 0;
}
