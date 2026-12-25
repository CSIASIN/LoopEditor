// Tests for text-to-SVG path extraction and draw/sketch animation (src/shared_text_svg.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import {
  findSystemFallbackFont,
  estimatePathLength,
  extractTextPaths,
  normalizeDrawOptions,
  computeDrawTotalDuration,
  renderDrawFrameSvg,
} from '../src/shared_text_svg.js';
import { prepare, createPlan, configureDebug } from '../src/index.js';

configureDebug({ enabled: false });

test('estimatePathLength calculates M/L/Q/C/Z path lengths', function () {
  const rectCommands = [
    { type: 'M', x: 0, y: 0 },
    { type: 'L', x: 100, y: 0 },
    { type: 'L', x: 100, y: 50 },
    { type: 'L', x: 0, y: 50 },
    { type: 'Z' },
  ];
  assert.equal(Math.round(estimatePathLength(rectCommands)), 300);

  const curveCommands = [
    { type: 'M', x: 0, y: 0 },
    { type: 'Q', x1: 50, y1: 50, x: 100, y: 0 },
    { type: 'C', x1: 120, y1: -30, x2: 180, y2: -30, x: 200, y: 0 },
  ];
  const curveLength = estimatePathLength(curveCommands);
  assert.ok(curveLength > 200);
});

test('extractTextPaths extracts glyphs and wraps with real font metrics', function () {
  const fontPath = findSystemFallbackFont();
  assert.ok(fontPath !== null, 'expected a system TTF font for testing');

  const layout = extractTextPaths(fontPath, 'Hello World from LoopEditor', {
    size: 64,
    maxWidth: 420,
    align: 'center',
  });
  assert.ok(layout.glyphs.length >= 20);
  assert.ok(layout.lineCount >= 2);
  assert.equal(layout.wordCount, 4);
  assert.ok(layout.glyphs[0].d.length > 0);
  assert.ok(layout.glyphs[0].pathLength > 0);
  assert.ok(layout.glyphs[0].bbox.x2 > layout.glyphs[0].bbox.x1);
});

test('renderDrawFrameSvg handles path-order, bottom-to-top, outline, fill-after and sketch', function () {
  const fontPath = findSystemFallbackFont();
  const layout = extractTextPaths(fontPath, 'AB', { size: 80, maxWidth: 400 });

  const pathOpts = normalizeDrawOptions({ mode: 'outline', direction: 'path-order', scope: 'all', duration: 1 }, 80);
  const startSvg = renderDrawFrameSvg(layout, pathOpts, 0, { fillColor: '#ffffff' });
  assert.equal(startSvg.includes('<path '), false);

  const midSvg = renderDrawFrameSvg(layout, pathOpts, 0.5, { fillColor: '#ffffff' });
  assert.match(midSvg, /stroke-dasharray="/);
  assert.match(midSvg, /stroke-dashoffset="/);
  assert.match(midSvg, /fill="none"/);

  const fillOpts = normalizeDrawOptions({ mode: 'fill-after', direction: 'path-order', scope: 'characters', duration: 0.5, stagger: 0.1 }, 80);
  const endSvg = renderDrawFrameSvg(layout, fillOpts, 2, { fillColor: '#ffaa00' });
  assert.match(endSvg, /fill="#ffaa00"/);
  assert.ok(computeDrawTotalDuration(layout, fillOpts) > 0.5);

  const bttOpts = normalizeDrawOptions({ mode: 'fill-after', direction: 'bottom-to-top', scope: 'all', duration: 1 }, 80);
  const bttSvg = renderDrawFrameSvg(layout, bttOpts, 0.5, { fillColor: '#ffffff' });
  assert.match(bttSvg, /<clipPath id="dc0">/);
  assert.match(bttSvg, /clip-path="url\(#dc0\)"/);

  const sketchOpts = normalizeDrawOptions({ mode: 'sketch', direction: 'left-to-right', scope: 'words', duration: 1, strokeColor: '#00ccff' }, 80);
  const sketchSvg = renderDrawFrameSvg(layout, sketchOpts, 0.9, { fillColor: '#ffffff' });
  assert.match(sketchSvg, /stroke="#00ccff"/);
  assert.match(sketchSvg, /transform="translate\(/);
});

test('draw validation rejects invalid mode, direction, scope and easing', function () {
  assert.throws(function () {
    prepare({
      schemaVersion: '1.0',
      composition: { width: 640, height: 360, fps: 30 },
      scenes: [{
        duration: 2,
        layers: [{
          type: 'text',
          text: 'Hi',
          draw: { mode: 'laser', direction: 'inside-out', scope: 'pixels', easing: 'wobbly' },
        }],
      }],
    }, { vars: {} });
  }, /outline \| fill-after \| sketch/);
});

test('createPlan compiles draw text into a frame sequence input with tpad hold', async function () {
  const ir = prepare({
    schemaVersion: '1.0',
    composition: { width: 640, height: 360, fps: 30 },
    scenes: [{
      duration: 3,
      layers: [{
        type: 'text',
        text: 'Hi',
        size: 80,
        draw: { mode: 'fill-after', direction: 'path-order', scope: 'characters', duration: 0.4, stagger: 0.05 },
      }],
    }],
  }, { vars: {} });

  const plan = await createPlan(ir, {
    dryRun: true,
    rasterizer: 'rsvg-convert',
    cacheDir: path.join(os.tmpdir(), 'le-draw-plan-test'),
  });
  const sceneStep = plan.steps.find(function (step) {
    return step.kind === 'scene';
  });
  assert.ok(sceneStep !== undefined);
  assert.match(sceneStep.command, /frame_%05d\.png/);
  assert.match(sceneStep.script, /tpad=stop_mode=clone/);
  assert.equal(sceneStep.jobs.length, 1);
});
