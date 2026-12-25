// Tests for multi-target exports, layer overrides, and focalX/focalY scroll keyframes (src/shared_exports.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import {
  validateExports,
  selectExports,
  applyLayerOverrides,
  resolveExportOutputPath,
  prepare,
  createPlan,
  configureDebug,
} from '../src/index.js';
import { cli_1 } from '../src/cli_1.js';

configureDebug({ enabled: false });

test('validateExports accepts valid list and reports duplicates, bad ratio and bad size', function () {
  const okErrors = [];
  validateExports([
    { name: 'youtube', ratio: '16:9', size: '1920x1080', safeZone: 'title-safe' },
    { name: 'shorts', ratio: '9:16', size: '1080x1920', safeZone: 'shorts' },
  ], function (p, m) { okErrors.push({ p: p, m: m }); });
  assert.equal(okErrors.length, 0);

  const badErrors = [];
  validateExports([
    { name: 'dup', ratio: 'bad', size: '100x0' },
    { name: 'dup', safeZone: 'mars' },
  ], function (p, m) { badErrors.push({ p: p, m: m }); });
  assert.ok(badErrors.some(function (e) { return /duplicate/.test(e.m); }));
  assert.ok(badErrors.some(function (e) { return e.p === 'exports[0].ratio'; }));
  assert.ok(badErrors.some(function (e) { return e.p === 'exports[0].size'; }));
  assert.ok(badErrors.some(function (e) { return e.p === 'exports[1].safeZone'; }));
});

test('selectExports handles all, comma list, and rejects unknown names', function () {
  const doc = { exports: [{ name: 'youtube' }, { name: 'shorts' }, { name: 'square' }] };
  assert.equal(selectExports(doc, 'all').length, 3);
  const picked = selectExports(doc, 'shorts, youtube');
  assert.deepEqual(picked.map(function (t) { return t.name; }), ['shorts', 'youtube']);
  assert.throws(function () {
    selectExports(doc, 'unknown');
  }, /Unknown export target "unknown"/);
});

test('applyLayerOverrides respects specificity: orientation < ratio < exportName', function () {
  const raw = {
    type: 'text',
    text: 'Base',
    size: 100,
    y: '50%',
    overrides: {
      portrait: { size: 70, y: '35%' },
      '9:16': { size: 64 },
      shorts: { text: 'Shorts!' },
    },
  };
  const out = applyLayerOverrides(raw, { exportName: 'shorts', ratio: '9:16', width: 1080, height: 1920 });
  assert.equal(out.overrides, undefined);
  assert.equal(out.y, '35%');
  assert.equal(out.size, 64);
  assert.equal(out.text, 'Shorts!');
});

test('resolveExportOutputPath inserts target name before extension', function () {
  assert.equal(resolveExportOutputPath('out/promo.mp4', { name: 'shorts' }), path.join('out', 'promo-shorts.mp4'));
  assert.equal(resolveExportOutputPath('out/promo.mp4', { name: 'shorts', out: 'custom/s.mp4' }), 'custom/s.mp4');
});

test('focalX keyframes generate an animated crop expression', async function () {
  const ir = prepare({
    schemaVersion: '1.0',
    composition: { width: 640, height: 360, fps: 30 },
    scenes: [{
      duration: 3,
      layers: [{
        type: 'image',
        src: 'assets/photo1.jpg',
        fit: 'cover',
        keyframes: { focalX: [{ t: 0, v: 0 }, { t: 3, v: 1 }] },
      }],
    }],
  }, { vars: {} });
  const plan = await createPlan(ir, { dryRun: true, rasterizer: null, cacheDir: path.join(os.tmpdir(), 'le-focal-test') });
  const sceneStep = plan.steps.find(function (s) { return s.kind === 'scene'; });
  assert.ok(sceneStep !== undefined);
  assert.match(sceneStep.script, /crop=640:360:'\(iw-ow\)\*\(/);
});

test('cli_1 plan --export all outputs both landscape and portrait plans with overrides', async function () {
  const originalLog = console.log;
  const chunks = [];
  console.log = function (line) {
    chunks.push(String(line));
  };
  try {
    const code = await cli_1(['plan', 'templates/12-multi-export.json', '--export', 'all', '--no-debug']);
    assert.equal(code, 0);
    const data = JSON.parse(chunks.join('\n'));
    assert.equal(data.exports.length, 2);
    assert.equal(data.exports[0].name, 'landscape');
    assert.equal(data.exports[0].plan.canvas.width, 1920);
    assert.equal(data.exports[0].plan.canvas.height, 1080);
    assert.equal(data.exports[1].name, 'portrait');
    assert.equal(data.exports[1].plan.canvas.width, 1080);
    assert.equal(data.exports[1].plan.canvas.height, 1920);
  } finally {
    console.log = originalLog;
  }
});
