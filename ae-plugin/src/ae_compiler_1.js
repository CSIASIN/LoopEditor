// File: ae-plugin/src/ae_compiler_1.js
// Main entry point for the standalone After Effects ExtendScript (.jsx) compiler.
//
// Called by: ae-plugin/test/ae_compiler.test.js, catalog/scripts/audit_catalog_1.js
// Calls: ae_compiler_1.a.js, ae_compiler_1.b.js, ae_compiler_1.c.js, shared_debug.js

import { ae_compiler_1_a } from './ae_compiler_1.a.js';
import { ae_compiler_1_b } from './ae_compiler_1.b.js';
import { ae_compiler_1_c } from './ae_compiler_1.c.js';
import { getDebugger, configureDebug } from './shared_debug.js';

export { configureDebug };

export function ae_compiler_1(effectSpec, options) {
  const log = getDebugger('ae_compiler_1');
  if (effectSpec === undefined || effectSpec === null) {
    throw new Error('ae_compiler_1 requires an effectSpec object');
  }
  let opts = {};
  if (options !== undefined && options !== null) {
    opts = options;
  }
  let width = 1920;
  if (typeof opts.width === 'number') {
    width = opts.width;
  }
  let height = 1080;
  if (typeof opts.height === 'number') {
    height = opts.height;
  }
  let fps = 30;
  if (typeof opts.fps === 'number') {
    fps = opts.fps;
  }
  let durationSec = effectSpec.default_duration || 2.0;
  if (typeof opts.duration === 'number' && opts.duration > 0) {
    durationSec = opts.duration;
  }

  log.enter({ catalogId: effectSpec.catalog_id, group: effectSpec.category_group });

  let bodyLines = [];
  if (effectSpec.category_group === 'animation-presets') {
    bodyLines = ae_compiler_1_a(effectSpec, durationSec);
  } else if (effectSpec.category_group === 'motion-templates') {
    bodyLines = ae_compiler_1_b(effectSpec, durationSec);
  } else if (effectSpec.category_group === 'visual-assets') {
    bodyLines = ae_compiler_1_c(effectSpec, durationSec);
  } else {
    throw new Error('Unsupported category_group: ' + String(effectSpec.category_group));
  }

  const lines = [
    '// LoopEditor After Effects ExtendScript (.jsx)',
    '// catalog_id: ' + effectSpec.catalog_id,
    '// display_name: ' + effectSpec.display_name,
    '// category_group: ' + effectSpec.category_group,
    '// reference: ' + effectSpec.reference.url + ' (Tile #' + effectSpec.reference.serial + ')',
    '(function () {',
    '  app.beginUndoGroup(' + JSON.stringify('LoopEditor: ' + effectSpec.display_name) + ');',
    '  var comp = app.project.items.addComp(' + JSON.stringify(effectSpec.catalog_id) + ', ' + width + ', ' + height + ', 1, ' + durationSec + ', ' + fps + ');',
  ];
  for (let i = 0; i < bodyLines.length; i = i + 1) {
    lines.push('  ' + bodyLines[i]);
  }
  lines.push('  comp.openInViewer();');
  lines.push('  app.endUndoGroup();');
  lines.push('})();');

  const script = lines.join('\n') + '\n';
  log.exit({ catalogId: effectSpec.catalog_id, scriptLength: script.length });
  return {
    catalogId: effectSpec.catalog_id,
    fileName: effectSpec.catalog_id + '.jsx',
    script: script,
    summary: {
      categoryGroup: effectSpec.category_group,
      is3d: effectSpec.is_3d === true,
      lineCount: lines.length,
    },
  };
}
