// File: ae-plugin/test/ae_compiler.test.js
// Compiles all 108 pilot specs to ExtendScript (.jsx) and validates structure,
// 3D backface-culling expressions, and timer/counter sourceText expressions.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ae_compiler_1, configureDebug } from '../src/ae_compiler_1.js';

configureDebug({ enabled: false });

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const PILOT_PATH = path.resolve(THIS_DIR, '..', '..', 'catalog', 'pilot', 'pilot-effects.json');
const PILOT_DATA = JSON.parse(fs.readFileSync(PILOT_PATH, 'utf8'));

test('ae_compiler_1 compiles all 108 pilot specs with valid structure', function () {
  assert.equal(PILOT_DATA.items.length, 108);
  for (let i = 0; i < PILOT_DATA.items.length; i = i + 1) {
    const spec = PILOT_DATA.items[i];
    const out = ae_compiler_1(spec, {});
    assert.equal(out.catalogId, spec.catalog_id);
    assert.ok(out.script.includes('app.beginUndoGroup('), 'missing beginUndoGroup for ' + spec.catalog_id);
    assert.ok(out.script.includes('app.endUndoGroup();'), 'missing endUndoGroup for ' + spec.catalog_id);
    assert.ok(out.script.includes('catalog_id: ' + spec.catalog_id), 'missing catalog_id header for ' + spec.catalog_id);

    let openBraces = 0;
    let closeBraces = 0;
    for (let c = 0; c < out.script.length; c = c + 1) {
      if (out.script[c] === '{') {
        openBraces = openBraces + 1;
      } else if (out.script[c] === '}') {
        closeBraces = closeBraces + 1;
      }
    }
    assert.equal(openBraces, closeBraces, 'unmatched braces for ' + spec.catalog_id);

    if (spec.is_3d === true && spec.has_backside_color !== true) {
      assert.ok(out.script.includes('threeDLayer = true'), 'missing threeDLayer for ' + spec.catalog_id);
      assert.ok(out.script.includes('toCompVec([0, 0, 1])[2] < 0'), 'missing backface culling for ' + spec.catalog_id);
    }
    if (spec.pack_slug === 'timers-counters') {
      assert.ok(out.script.includes('Source Text'), 'missing Source Text expression for ' + spec.catalog_id);
    }
  }
});
