// Tests for the composition-level watermark option (src/shared_watermark.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import {
  WATERMARK_POSITIONS,
  computeAspectRatioLabel,
  resolveWatermarkIcon,
  Composition,
  prepare,
  createPlan,
  configureDebug,
} from '../src/index.js';

configureDebug({ enabled: false });

function baseProject(watermark) {
  return {
    schemaVersion: '1.0',
    composition: { width: 1920, height: 1080, fps: 30, watermark: watermark },
    scenes: [{ duration: 3, layers: [{ type: 'bg', color: '#101820' }] }],
  };
}

test('computeAspectRatioLabel reduces common sizes', function () {
  assert.equal(computeAspectRatioLabel(1920, 1080), '16:9');
  assert.equal(computeAspectRatioLabel(1080, 1920), '9:16');
  assert.equal(computeAspectRatioLabel(1080, 1080), '1:1');
});

test('all 4 watermark types expand into valid global layers and compile in dry-run', async function () {
  const cases = [
    { type: 'image', src: 'assets/logo.png', width: '12%', opacity: 0.7 },
    { type: 'text', text: '© LoopEditor', size: 32, color: '#ffffff', position: 'bottom-left' },
    { type: 'svg', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect width="200" height="100" fill="red"/></svg>', width: '10%' },
    { type: 'icon', icon: 'star', color: '#ffd200', width: '5%', position: 'top-right' },
  ];

  for (let i = 0; i < cases.length; i = i + 1) {
    const ir = prepare(baseProject(cases[i]), { vars: {} });
    assert.equal(ir.global.length, 1);
    const wm = ir.global[0];
    assert.equal(wm.id, '__watermark__');
    assert.equal(wm.zIndex, 9999);

    const plan = await createPlan(ir, {
      dryRun: true,
      rasterizer: 'rsvg-convert',
      cacheDir: path.join(os.tmpdir(), 'le-wm-test-' + i),
    });
    const finalStep = plan.steps.find(function (step) {
      return step.kind === 'final-pass';
    });
    assert.ok(finalStep !== undefined, 'expected final-pass for watermark type ' + cases[i].type);
  }
});

test('watermark position validation rejects invalid values and accepts middle-left/middle-right', function () {
  assert.throws(function () {
    prepare(baseProject({ type: 'text', text: 'Hi', position: 'top-bottom' }), { vars: {} });
  }, /top-left \| top-center \| top-right \| middle-left \| center \| middle-right \| bottom-left \| bottom-center \| bottom-right/);

  for (let i = 0; i < WATERMARK_POSITIONS.length; i = i + 1) {
    const ir = prepare(baseProject({ type: 'text', text: 'Hi', position: WATERMARK_POSITIONS[i] }), { vars: {} });
    assert.equal(ir.global[0].position, WATERMARK_POSITIONS[i]);
  }
});

test('watermark from/to sets timing and rejects to <= from', function () {
  const ir = prepare(baseProject({ type: 'text', text: 'Hi', from: 0.5, to: 2.5 }), { vars: {} });
  assert.equal(ir.global[0].start, 0.5);
  assert.equal(ir.global[0].duration, 2);

  assert.throws(function () {
    prepare(baseProject({ type: 'text', text: 'Hi', from: 2, to: 1 }), { vars: {} });
  }, /greater than "from"/);
});

test('watermark animation supports fade and none', function () {
  const faded = prepare(baseProject({ type: 'text', text: 'Hi', animation: 'fade' }), { vars: {} });
  assert.deepEqual(faded.global[0].animation, { in: ['fade-in'], out: ['fade-out'] });

  const none = prepare(baseProject({ type: 'text', text: 'Hi', animation: 'none' }), { vars: {} });
  assert.equal(none.global[0].animation, undefined);
});

test('watermark perExport applies overrides for 9:16', function () {
  const doc = baseProject({
    type: 'image',
    src: 'assets/logo.png',
    position: 'bottom-right',
    width: '12%',
    perExport: {
      '9:16': { position: 'top-right', width: '18%' },
    },
  });

  const landscape = prepare(doc, { vars: {} });
  assert.equal(landscape.global[0].position, 'bottom-right');
  assert.equal(landscape.global[0].width, '12%');

  const portrait = prepare(doc, { vars: {}, ratio: '9:16' });
  assert.equal(portrait.global[0].position, 'top-right');
  assert.equal(portrait.global[0].width, '18%');
});

test('Composition.watermark() round-trips into IR', function () {
  const comp = new Composition({ width: 1280, height: 720, fps: 30 });
  comp.layer('bg', { color: '#000000', duration: 2 });
  comp.watermark({ type: 'icon', icon: 'copyright', position: 'bottom-right', opacity: 0.6 });
  const ir = comp.ir();
  assert.equal(ir.global.length, 1);
  assert.equal(ir.global[0].id, '__watermark__');
  assert.equal(ir.global[0].opacity, 0.6);
});

test('icon watermark tints currentColor and rejects unknown icon id', function () {
  const svg = resolveWatermarkIcon('play', { color: '#00e5ff' });
  assert.ok(svg !== null);
  assert.match(svg, /fill="#00e5ff"/);
  assert.equal(svg.includes('currentColor'), false);

  assert.throws(function () {
    prepare(baseProject({ type: 'icon', icon: 'no-such-icon-xyz' }), { vars: {} });
  }, /unknown icon "no-such-icon-xyz"/);
});
