// File: ae-plugin/src/ae_compiler_1.c.js
// Child c of ae_compiler_1: emit ExtendScript (.jsx) for visual-assets.
//
// Called by: ae_compiler_1.js
// Calls: shared_debug.js

import { getDebugger } from './shared_debug.js';

function quoteJsx(rawText) {
  return JSON.stringify(String(rawText));
}

function aeBlendEnum(blendMode) {
  if (blendMode === 'screen') {
    return 'BlendingMode.SCREEN';
  } else if (blendMode === 'multiply') {
    return 'BlendingMode.MULTIPLY';
  } else if (blendMode === 'overlay') {
    return 'BlendingMode.OVERLAY';
  } else if (blendMode === 'addition') {
    return 'BlendingMode.ADD';
  }
  return 'BlendingMode.NORMAL';
}

export function ae_compiler_1_c(spec, durationSec) {
  const log = getDebugger('ae_compiler_1_c');
  const as = spec.asset_spec;
  const meta = spec.asset_meta;
  log.enter({ catalogId: spec.catalog_id, generator: as.generator });

  const lines = [
    '// Asset license: ' + meta.license + ' | source: ' + meta.source + ' | kind: ' + meta.kind,
    'var assetLayer = comp.layers.addShape();',
    'assetLayer.name = ' + quoteJsx(spec.catalog_id + ' ' + spec.display_name) + ';',
    'assetLayer.blendingMode = ' + aeBlendEnum(as.blend_mode || 'normal') + ';',
    'assetLayer.inPoint = 0;',
    'assetLayer.outPoint = ' + String(durationSec) + ';',
    'var group = assetLayer.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");',
    'group.name = ' + quoteJsx('Generator_' + as.generator) + ';',
    'var shapeTransform = assetLayer.property("ADBE Transform Group");',
    'shapeTransform.property("Opacity").setValueAtTime(0, 100);',
  ];

  log.exit({ lines: lines.length });
  return lines;
}
