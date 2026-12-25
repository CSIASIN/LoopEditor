// File: ae-plugin/src/ae_compiler_1.b.js
// Child b of ae_compiler_1: emit ExtendScript (.jsx) for motion-templates.
//
// Called by: ae_compiler_1.js
// Calls: shared_debug.js

import { getDebugger } from './shared_debug.js';

function quoteJsx(rawText) {
  return JSON.stringify(String(rawText));
}

export function ae_compiler_1_b(spec, durationSec) {
  const log = getDebugger('ae_compiler_1_b');
  const ts = spec.template_spec;
  log.enter({ catalogId: spec.catalog_id, kind: ts.template_kind });

  const lines = [];
  if (ts.template_kind === 'timer-counter') {
    lines.push('var labelLayer = comp.layers.addText(' + quoteJsx(ts.label || 'TIMER') + ');');
    lines.push('labelLayer.name = ' + quoteJsx(spec.catalog_id + ' Label') + ';');
    lines.push('var counterLayer = comp.layers.addText("00:00");');
    lines.push('counterLayer.name = ' + quoteJsx(spec.catalog_id + ' Counter') + ';');
    lines.push('var cText = counterLayer.property("Source Text");');
    lines.push('cText.expression = "var startVal = ' + String(ts.start_value) + '; var endVal = ' + String(ts.end_value) + '; var p = clamp(time / ' + String(durationSec) + ', 0, 1); var v = startVal + (endVal - startVal) * p; Math.round(v).toString();";');
  } else if (ts.template_kind === 'social-media') {
    lines.push('var badge = comp.layers.addShape();');
    lines.push('badge.name = ' + quoteJsx(spec.catalog_id + ' Badge') + ';');
    lines.push('var handleLayer = comp.layers.addText(' + quoteJsx(ts.handle || '@loopeditor') + ');');
    lines.push('handleLayer.name = ' + quoteJsx(spec.catalog_id + ' Handle') + ';');
    lines.push('var ctaLayer = comp.layers.addText(' + quoteJsx(ts.cta_label || 'FOLLOW') + ');');
    lines.push('ctaLayer.name = ' + quoteJsx(spec.catalog_id + ' CTA') + ';');
  } else {
    let headline = spec.display_name;
    if (Array.isArray(ts.lines) && ts.lines.length > 0) {
      headline = ts.lines.join('\r');
    }
    lines.push('var boxLayer = comp.layers.addShape();');
    lines.push('boxLayer.name = ' + quoteJsx(spec.catalog_id + ' Container') + ';');
    lines.push('var textLayer = comp.layers.addText(' + quoteJsx(headline) + ');');
    lines.push('textLayer.name = ' + quoteJsx(spec.catalog_id + ' Text') + ';');
    lines.push('var tr = textLayer.property("ADBE Transform Group");');
    lines.push('tr.property("Opacity").setValueAtTime(0, 0);');
    lines.push('tr.property("Opacity").setValueAtTime(' + String(Math.min(0.6, durationSec)) + ', 100);');
    if (ts.template_kind === 'scale-title') {
      lines.push('tr.property("Scale").setValueAtTime(0, [55, 55]);');
      lines.push('tr.property("Scale").setValueAtTime(' + String(durationSec * 0.5) + ', [100, 100]);');
    }
    if (spec.is_3d === true) {
      lines.push('textLayer.threeDLayer = true;');
      lines.push('boxLayer.threeDLayer = true;');
      lines.push('textLayer.property("ADBE Transform Group").property("ADBE Rotate X").setValueAtTime(0, -45);');
      lines.push('textLayer.property("ADBE Transform Group").property("ADBE Rotate X").setValueAtTime(' + String(durationSec * 0.6) + ', 0);');
      if (spec.has_backside_color !== true) {
        lines.push('// 3D backface culling rule (no backside color defined)');
        lines.push('textLayer.property("ADBE Transform Group").property("ADBE Opacity").expression = "if (toCompVec([0, 0, 1])[2] < 0) { 0; } else { value; }";');
      }
    }
  }

  log.exit({ lines: lines.length });
  return lines;
}
