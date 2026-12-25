// File: js-engine/test/engine.test.js
// Verifies all 108 pilot specs evaluate cleanly across progress 0, 0.5, 1,
// enforces 3D backface-visibility: hidden, and checks SVG output validity.

import test from 'node:test';
import assert from 'node:assert/strict';
import { engine_1_evaluate, engine_1_render_svg, configureDebug } from '../src/engine_1.js';
import { PILOT_CATALOG } from '../demos/pilot-data.js';

configureDebug({ enabled: false });

test('all 108 pilot items evaluate cleanly at 0, 0.5, and 1', function () {
  assert.equal(PILOT_CATALOG.items.length, 108);
  for (let i = 0; i < PILOT_CATALOG.items.length; i = i + 1) {
    const spec = PILOT_CATALOG.items[i];
    const points = [0, 0.5, 1];
    for (let j = 0; j < points.length; j = j + 1) {
      const state = engine_1_evaluate(spec, points[j], { width: 640, height: 360 });
      assert.equal(state.catalogId, spec.catalog_id);
      assert.ok(state.svgMarkup.startsWith('<svg '), 'expected SVG for ' + spec.catalog_id);
      assert.ok(state.svgMarkup.endsWith('</svg>'), 'expected closing </svg> for ' + spec.catalog_id);
      assert.ok(state.opacity >= 0 && state.opacity <= 1, 'opacity out of range for ' + spec.catalog_id);
      if (spec.is_3d === true && spec.has_backside_color !== true) {
        assert.equal(state.backfaceVisibility, 'hidden', '3D item must hide backface: ' + spec.catalog_id);
        assert.equal(state.transformStyle, 'preserve-3d', '3D item must preserve-3d: ' + spec.catalog_id);
      }
    }
  }
});

test('decode text preset and timer/counter widgets produce live strings', function () {
  let decodeSpec = null;
  let timerSpec = null;
  for (let i = 0; i < PILOT_CATALOG.items.length; i = i + 1) {
    if (PILOT_CATALOG.items[i].catalog_id === 'mh_02961') {
      decodeSpec = PILOT_CATALOG.items[i];
    } else if (PILOT_CATALOG.items[i].catalog_id === 'mh_08421') {
      timerSpec = PILOT_CATALOG.items[i];
    }
  }
  const midDecode = engine_1_evaluate(decodeSpec, 0.4, {});
  const endDecode = engine_1_evaluate(decodeSpec, 1.0, {});
  assert.equal(typeof midDecode.decodedText, 'string');
  assert.equal(endDecode.decodedText, decodeSpec.math_parameters.sample_text);

  const startTimer = engine_1_evaluate(timerSpec, 0, {});
  const endTimer = engine_1_evaluate(timerSpec, 1, {});
  assert.equal(startTimer.counterText, '01:30');
  assert.equal(endTimer.counterText, '00:00');
});

test('engine_1_render_svg returns distinct SVG frames for different illustration styles', function () {
  let edgy = null;
  let outlined = null;
  let colorful = null;
  for (let i = 0; i < PILOT_CATALOG.items.length; i = i + 1) {
    const id = PILOT_CATALOG.items[i].catalog_id;
    if (id === 'mh_10173') {
      edgy = PILOT_CATALOG.items[i];
    } else if (id === 'mh_10514') {
      outlined = PILOT_CATALOG.items[i];
    } else if (id === 'mh_10866') {
      colorful = PILOT_CATALOG.items[i];
    }
  }
  const s1 = engine_1_render_svg(edgy, 0.5, {});
  const s2 = engine_1_render_svg(outlined, 0.5, {});
  const s3 = engine_1_render_svg(colorful, 0.5, {});
  assert.notEqual(s1, s2);
  assert.notEqual(s2, s3);
  assert.notEqual(s1, s3);
});
