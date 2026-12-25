// Tests for compiler_3.js (filter graph text).
import test from 'node:test';
import assert from 'node:assert/strict';
import { prepare, configureDebug } from '../src/index.js';
import { compileScene } from '../src/compiler_3.js';

configureDebug({ enabled: false });

function makeContext(composition) {
  return { S: 1, W: 640, H: 360, fps: 30, comp: composition, safe: null, probe: function () { return {}; }, loudnorm: null, caps: {}, warn: function () {} };
}

test('static scale, rotation and opacity produce the expected filters', function () {
  const project = {
    schemaVersion: '1.0',
    composition: { width: 640, height: 360, fps: 30 },
    scenes: [{ duration: 2, layers: [{ type: 'bg', color: '#223344', scale: 1.5, rotation: 10, opacity: 0.5 }] }],
  };
  const ir = prepare(project, { vars: {} });
  const layers = ir.scenes[0].layers.map(function (layer) {
    return Object.assign({}, layer, { start: 0, duration: 2 });
  });
  const compiled = compileScene({ id: 'x', duration: 2, start: 0, layers: layers }, makeContext(ir.composition));
  assert.match(compiled.script, /colorchannelmixer=aa=0\.5/);
  assert.match(compiled.script, /rotate=a=10\*PI\/180/);
  assert.match(compiled.script, /scale=w='max\(2,iw\*1\.5\)':h='max\(2,ih\*1\.5\)'/);
  assert.match(compiled.script, /\[sil\]anull\[aout\]/);
});
