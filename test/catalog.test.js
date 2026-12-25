// File: test/catalog.test.js
// Tests canonical 19-pack base catalog integrity, LoopEditor effects/ expansion,
// validation errors for unknown catalogIds, and dry-run planning of templates/14-effects-pilot.json.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  Composition,
  loadEffectCatalog,
  getEffectById,
  listEffects,
  expandEffectLayer,
  expandSceneEffectTransition,
  configureDebug,
} from '../src/index.js';
import { assumedCaps } from '../src/ffcaps.js';

configureDebug({ enabled: false });

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(THIS_DIR, '..');

test('canonical base catalog has 19 packs and 11,127 unique catalog_ids', function () {
  const masterPath = path.join(ROOT_DIR, 'catalog', 'base', 'master-index.json');
  const master = JSON.parse(fs.readFileSync(masterPath, 'utf8'));
  assert.equal(master.totalPacks, 19);
  assert.equal(master.totalItems, 11127);

  const seen = new Set();
  for (let i = 0; i < master.packs.length; i = i + 1) {
    const packDoc = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'catalog', 'base', master.packs[i].fileName), 'utf8'));
    for (let j = 0; j < packDoc.items.length; j = j + 1) {
      const item = packDoc.items[j];
      assert.equal(seen.has(item.catalog_id), false, 'duplicate catalog_id ' + item.catalog_id);
      seen.add(item.catalog_id);
      assert.ok(item.display_name.length > 0);
    }
  }
  assert.equal(seen.size, 11127);
});

test('pilot catalog exposes 108 items across all 3 category groups', function () {
  const pilot = loadEffectCatalog();
  assert.equal(pilot.totalPilotItems, 108);
  assert.equal(listEffects({ categoryGroup: 'animation-presets' }).length, 21);
  assert.equal(listEffects({ categoryGroup: 'motion-templates' }).length, 36);
  assert.equal(listEffects({ categoryGroup: 'visual-assets' }).length, 51);
  assert.equal(getEffectById('mh_04377').pack_slug, 'essential-typography');
  assert.equal(getEffectById('mh_99999'), null);
});

test('effects/ expansion returns declarative LoopEditor objects with zero FFmpeg strings', function () {
  const errors = [];
  function errFn(f, m) { errors.push(f + ':' + m); }

  const tr = expandSceneEffectTransition({ catalogId: 'mh_00270', duration: 0.65 }, errFn);
  assert.equal(tr.type, 'zoomin');
  assert.equal(tr.duration, 0.65);

  const titleLayers = expandEffectLayer({ type: 'effect', catalogId: 'mh_04377' }, { width: 1280, height: 720 }, errFn);
  assert.equal(titleLayers.length, 1);
  assert.equal(titleLayers[0].type, 'shape');
  assert.equal(titleLayers[0].shape, 'svg');
  assert.ok(titleLayers[0].svg.startsWith('<svg '));

  const assetLayers = expandEffectLayer({ type: 'effect', catalogId: 'mh_10866' }, { width: 1280, height: 720 }, errFn);
  assert.equal(assetLayers.length, 1);
  assert.equal(assetLayers[0].shape, 'svg');
  assert.equal(errors.length, 0);

  // Unknown catalogId collects validation errors cleanly.
  const badErrors = [];
  expandEffectLayer({ type: 'effect', catalogId: 'mh_99999' }, { width: 1280, height: 720 }, function (f, m) {
    badErrors.push(f + ':' + m);
  });
  assert.ok(badErrors.length > 0);
});

test('templates/14-effects-pilot.json dry-run plans cleanly', async function () {
  const comp = Composition.fromFile(path.join(ROOT_DIR, 'templates', '14-effects-pilot.json'));
  const plan = await comp.plan({
    profile: 'draft-480p-fast',
    dryRun: true,
    assumeAssets: true,
    caps: assumedCaps(),
    rasterizer: 'resvg',
  });
  assert.equal(plan.strategy, 'chunked');
  assert.equal(plan.timeline.scenes.length, 3);
  assert.equal(plan.steps.length, 4);
});
