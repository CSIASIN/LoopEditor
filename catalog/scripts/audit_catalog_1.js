// File: catalog/scripts/audit_catalog_1.js
// Layer 3 automated 5-gate CLI auditor for the trifurcated 19-pack effect catalog.
//   Gate 1: 100% ID accountability (1..11127, 19 packs, canonical .xlsx exists, 0 missing URLs)
//   Gate 2: Duplicate-math SHA-256 hash detector across all pilot specs
//   Gate 3: Schema & logical-value validator (positions, 3D backface rule, MIT license metadata)
//   Gate 4: Cross-target parity (js-engine, ae-plugin, LoopEditor effects/)
//   Gate 5: Generates catalog/COVERAGE.md
//
// Called by: npm run verify:catalog
// Calls: js-engine/src/engine_1.js, ae-plugin/src/ae_compiler_1.js, effects/effects_1.js

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { engine_1_evaluate, configureDebug as cfgJs } from '../../js-engine/src/engine_1.js';
import { ae_compiler_1, configureDebug as cfgAe } from '../../ae-plugin/src/ae_compiler_1.js';
import { loadEffectCatalog, expandEffectLayer, expandSceneEffectTransition } from '../../effects/effects_1.js';
import { configureDebug as cfgLoop } from '../../src/shared_debug.js';

cfgJs({ enabled: false });
cfgAe({ enabled: false });
cfgLoop({ enabled: false });

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const CATALOG_DIR = path.dirname(THIS_DIR);
const BASE_DIR = path.join(CATALOG_DIR, 'base');
const PILOT_PATH = path.join(CATALOG_DIR, 'pilot', 'pilot-effects.json');
const XLSX_PATH = path.join(CATALOG_DIR, 'misterhorse-catalog-canonical.xlsx');
const COVERAGE_PATH = path.join(CATALOG_DIR, 'COVERAGE.md');

const VALID_GROUPS = ['animation-presets', 'motion-templates', 'visual-assets'];
const VALID_POSITIONS = [
  'top-left', 'top-center', 'top-right',
  'middle-left', 'center', 'middle-right',
  'bottom-left', 'bottom-center', 'bottom-right',
];

function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    const parts = [];
    for (let i = 0; i < value.length; i = i + 1) {
      parts.push(canonicalStringify(value[i]));
    }
    return '[' + parts.join(',') + ']';
  }
  // Step 1: sort object keys alphabetically so hash order is stable.
  const keys = Object.keys(value).sort();
  const pairs = [];
  for (let i = 0; i < keys.length; i = i + 1) {
    const k = keys[i];
    pairs.push(JSON.stringify(k) + ':' + canonicalStringify(value[k]));
  }
  return '{' + pairs.join(',') + '}';
}

function sha256Hex(text) {
  // Step 1: hash the canonical JSON payload with SHA-256.
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function runAudit() {
  const errors = [];
  const gateResults = [];

  // ---- Gate 1: 100% ID Accountability ----
  const master = JSON.parse(fs.readFileSync(path.join(BASE_DIR, 'master-index.json'), 'utf8'));
  const seenSourceIds = new Set();
  const seenCatalogIds = new Set();
  let missingUrls = 0;
  let totalBaseItems = 0;

  if (fs.existsSync(XLSX_PATH) === false) {
    errors.push('Gate 1: canonical Excel file missing at ' + XLSX_PATH);
  }
  for (let i = 0; i < master.packs.length; i = i + 1) {
    const meta = master.packs[i];
    const packDoc = JSON.parse(fs.readFileSync(path.join(BASE_DIR, meta.fileName), 'utf8'));
    for (let j = 0; j < packDoc.items.length; j = j + 1) {
      const item = packDoc.items[j];
      totalBaseItems = totalBaseItems + 1;
      if (seenSourceIds.has(item.source_id)) {
        errors.push('Gate 1: duplicate source_id ' + String(item.source_id));
      }
      seenSourceIds.add(item.source_id);
      if (seenCatalogIds.has(item.catalog_id)) {
        errors.push('Gate 1: duplicate catalog_id ' + item.catalog_id);
      }
      seenCatalogIds.add(item.catalog_id);
      if (!item.reference || !item.reference.url || String(item.reference.url).trim() === '') {
        missingUrls = missingUrls + 1;
      }
    }
  }
  for (let expected = 1; expected <= 11127; expected = expected + 1) {
    if (seenSourceIds.has(expected) === false) {
      errors.push('Gate 1: missing source_id ' + String(expected));
    }
  }
  if (totalBaseItems !== 11127) {
    errors.push('Gate 1: expected 11127 total base items, got ' + String(totalBaseItems));
  }
  if (missingUrls > 0) {
    errors.push('Gate 1: found ' + String(missingUrls) + ' rows with empty reference.url');
  }
  const gate1Ok = errors.length === 0;
  gateResults.push({ name: '100% ID Accountability (1..11127)', ok: gate1Ok, detail: String(totalBaseItems) + '/11127 across ' + String(master.packs.length) + ' packs, 0 missing URLs' });

  // ---- Gate 2: Duplicate-Math Detector ----
  const errorsBeforeGate2 = errors.length;
  const pilotDoc = loadEffectCatalog(PILOT_PATH);
  const hashMap = new Map();
  let duplicateHashes = 0;
  for (let i = 0; i < pilotDoc.items.length; i = i + 1) {
    const spec = pilotDoc.items[i];
    let payload = null;
    if (spec.math_parameters !== undefined) {
      payload = spec.math_parameters;
    } else if (spec.template_spec !== undefined) {
      payload = spec.template_spec;
    } else if (spec.asset_spec !== undefined) {
      payload = spec.asset_spec;
    }
    const hash = sha256Hex(canonicalStringify(payload));
    if (hashMap.has(hash)) {
      duplicateHashes = duplicateHashes + 1;
      errors.push('Gate 2: duplicate spec payload hash between ' + hashMap.get(hash) + ' and ' + spec.catalog_id);
    } else {
      hashMap.set(hash, spec.catalog_id);
    }
  }
  const gate2Ok = errors.length === errorsBeforeGate2;
  gateResults.push({ name: 'Duplicate-Math SHA-256 Detector', ok: gate2Ok, detail: String(hashMap.size) + '/' + String(pilotDoc.items.length) + ' unique hashes (' + String(duplicateHashes) + ' collisions)' });

  // ---- Gate 3: Schema & Logical-Value Validator ----
  const errorsBeforeGate3 = errors.length;
  const pilotPackCounts = {};
  for (let i = 0; i < pilotDoc.items.length; i = i + 1) {
    const spec = pilotDoc.items[i];
    if (pilotPackCounts[spec.pack_slug] === undefined) {
      pilotPackCounts[spec.pack_slug] = 0;
    }
    pilotPackCounts[spec.pack_slug] = pilotPackCounts[spec.pack_slug] + 1;

    if (VALID_GROUPS.includes(spec.category_group) === false) {
      errors.push('Gate 3: invalid category_group on ' + spec.catalog_id);
    }
    if (VALID_POSITIONS.includes(spec.position) === false) {
      errors.push('Gate 3: invalid position "' + String(spec.position) + '" on ' + spec.catalog_id);
    }
    if (spec.is_3d === true && spec.has_backside_color !== true && spec.backface_visibility !== 'hidden') {
      errors.push('Gate 3: 3D effect ' + spec.catalog_id + ' must have backface_visibility="hidden"');
    }
    if (spec.category_group === 'visual-assets') {
      if (!spec.asset_meta || spec.asset_meta.license !== 'MIT' || spec.asset_meta.source !== 'own-reimplementation') {
        errors.push('Gate 3: visual-asset ' + spec.catalog_id + ' missing MIT own-reimplementation license metadata');
      }
    }
  }
  if (Object.keys(pilotPackCounts).length !== 19) {
    errors.push('Gate 3: pilot must cover all 19 packs, covered ' + String(Object.keys(pilotPackCounts).length));
  }
  const gate3Ok = errors.length === errorsBeforeGate3;
  gateResults.push({ name: 'Schema & Logical-Value Validator', ok: gate3Ok, detail: String(pilotDoc.items.length) + ' specs across ' + String(Object.keys(pilotPackCounts).length) + '/19 packs valid' });

  // ---- Gate 4: Cross-Target Parity Check ----
  const errorsBeforeGate4 = errors.length;
  let jsOk = 0;
  let aeOk = 0;
  let loopOk = 0;
  for (let i = 0; i < pilotDoc.items.length; i = i + 1) {
    const spec = pilotDoc.items[i];
    try {
      const jsState = engine_1_evaluate(spec, 0.5, { width: 640, height: 360 });
      if (jsState && jsState.svgMarkup && jsState.svgMarkup.startsWith('<svg ')) {
        jsOk = jsOk + 1;
      } else {
        errors.push('Gate 4 (JS): invalid output for ' + spec.catalog_id);
      }
    } catch (err) {
      errors.push('Gate 4 (JS): ' + spec.catalog_id + ' threw ' + err.message);
    }

    try {
      const aeOut = ae_compiler_1(spec, {});
      if (aeOut && aeOut.script.includes('app.beginUndoGroup(')) {
        aeOk = aeOk + 1;
      } else {
        errors.push('Gate 4 (AE): invalid script for ' + spec.catalog_id);
      }
    } catch (err) {
      errors.push('Gate 4 (AE): ' + spec.catalog_id + ' threw ' + err.message);
    }

    try {
      if (spec.pack_slug === 'filmmakers-transitions') {
        const tr = expandSceneEffectTransition({ catalogId: spec.catalog_id, duration: spec.default_duration }, function (f, m) {
          errors.push('Gate 4 (LoopEditor): ' + spec.catalog_id + ' ' + f + ': ' + m);
        });
        if (tr !== null && typeof tr.type === 'string') {
          loopOk = loopOk + 1;
        }
      } else {
        const layers = expandEffectLayer({ type: 'effect', catalogId: spec.catalog_id }, { width: 1280, height: 720 }, function (f, m) {
          errors.push('Gate 4 (LoopEditor): ' + spec.catalog_id + ' ' + f + ': ' + m);
        });
        if (Array.isArray(layers) && layers.length > 0) {
          loopOk = loopOk + 1;
        }
      }
    } catch (err) {
      errors.push('Gate 4 (LoopEditor): ' + spec.catalog_id + ' threw ' + err.message);
    }
  }
  const gate4Ok = errors.length === errorsBeforeGate4;
  gateResults.push({
    name: 'Cross-Target Parity (JS / AE / LoopEditor)',
    ok: gate4Ok,
    detail: 'js=' + jsOk + '/108, ae=' + aeOk + '/108, loopeditor=' + loopOk + '/108',
  });

  // ---- Gate 5: Generate catalog/COVERAGE.md ----
  const mdLines = [
    '# Effect Catalog Coverage Report',
    '',
    'Generated by `npm run verify:catalog` (`catalog/scripts/audit_catalog_1.js`).',
    '',
    '## Audit Gates',
    '',
    '| Gate | Status | Detail |',
    '|---|---|---|',
  ];
  for (let i = 0; i < gateResults.length; i = i + 1) {
    const g = gateResults[i];
    let st = 'PASS';
    if (g.ok === false) {
      st = 'FAIL';
    }
    mdLines.push('| ' + g.name + ' | ' + st + ' | ' + g.detail + ' |');
  }

  mdLines.push('');
  mdLines.push('## Category Group Summary');
  mdLines.push('');
  mdLines.push('| Category Group | Base Rows | Pilot Specs |');
  mdLines.push('|---|---|---|');
  for (let i = 0; i < VALID_GROUPS.length; i = i + 1) {
    const grp = VALID_GROUPS[i];
    mdLines.push('| `' + grp + '` | ' + String(master.groupCounts[grp]) + ' | ' + String(pilotDoc.groupCounts[grp]) + ' |');
  }

  mdLines.push('');
  mdLines.push('## Per-Pack Breakdown (All 19 Packs)');
  mdLines.push('');
  mdLines.push('| # | Pack Slug | Group | Base Rows | ID Range | Pilot Specs |');
  mdLines.push('|---|---|---|---|---|---|');
  for (let i = 0; i < master.packs.length; i = i + 1) {
    const p = master.packs[i];
    const pCount = pilotPackCounts[p.packSlug] || 0;
    mdLines.push(
      '| ' + String(p.packIndex).padStart(2, '0') +
      ' | `' + p.packSlug + '`' +
      ' | `' + p.categoryGroup + '`' +
      ' | ' + String(p.totalItems) +
      ' | `' + p.minCatalogId + '..' + p.maxCatalogId + '`' +
      ' | ' + String(pCount) + ' |'
    );
  }
  mdLines.push('');
  mdLines.push('Deferred packs (not yet scraped/planned): `animated-fonts/3314`, `essential-sound-effects/3263`.');
  mdLines.push('');

  fs.writeFileSync(COVERAGE_PATH, mdLines.join('\n'), 'utf8');

  console.log('=== LoopEditor Catalog Audit ===');
  for (let i = 0; i < gateResults.length; i = i + 1) {
    const g = gateResults[i];
    let prefix = 'PASS';
    if (g.ok === false) {
      prefix = 'FAIL';
    }
    console.log('[' + prefix + '] ' + g.name + ' — ' + g.detail);
  }
  console.log('[PASS] Coverage report written -> ' + COVERAGE_PATH);

  if (errors.length > 0) {
    console.error('\nAudit errors:');
    for (let i = 0; i < errors.length; i = i + 1) {
      console.error('  - ' + errors[i]);
    }
    process.exitCode = 1;
  }
}

runAudit();
