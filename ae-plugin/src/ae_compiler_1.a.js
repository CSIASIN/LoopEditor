// File: ae-plugin/src/ae_compiler_1.a.js
// Child a of ae_compiler_1: emit ExtendScript (.jsx) for animation-presets.
//
// Called by: ae_compiler_1.js
// Calls: shared_debug.js

import { getDebugger } from './shared_debug.js';

function quoteJsx(rawText) {
  // Step 1: encode text safely as a JSON/ExtendScript string literal.
  return JSON.stringify(String(rawText));
}

export function ae_compiler_1_a(spec, durationSec) {
  const log = getDebugger('ae_compiler_1_a');
  const mp = spec.math_parameters;
  log.enter({ catalogId: spec.catalog_id, kind: mp.preset_kind });

  const lines = [];
  if (mp.preset_kind === 'text' || mp.preset_kind === 'text-3d') {
    const textValue = mp.sample_text || spec.display_name;
    lines.push('var targetLayer = comp.layers.addText(' + quoteJsx(textValue) + ');');
    lines.push('targetLayer.name = ' + quoteJsx(spec.catalog_id + ' ' + spec.display_name) + ';');
    lines.push('var anim = targetLayer.property("ADBE Text Properties").property("ADBE Text Animators").addProperty("ADBE Text Animator");');
    lines.push('anim.name = ' + quoteJsx('LoopEditor_' + mp.motion_mode) + ';');
    lines.push('var selector = anim.property("ADBE Text Selectors").addProperty("ADBE Text Selector");');
    lines.push('var startProp = selector.property("ADBE Text Percent Start");');
    lines.push('startProp.setValueAtTime(0, 0);');
    lines.push('startProp.setValueAtTime(' + String(durationSec) + ', 100);');
    if (mp.motion_mode === 'decode-stop') {
      lines.push('var srcText = targetLayer.property("Source Text");');
      lines.push('srcText.expression = "var target = value; var p = clamp(time / ' + String(durationSec) + ', 0, 1); target.slice(0, Math.floor(p * target.length));";');
    }
  } else if (mp.preset_kind === 'transition') {
    lines.push('var targetLayer = comp.layers.addAdjustmentLayer();');
    lines.push('targetLayer.name = ' + quoteJsx(spec.catalog_id + ' ' + spec.display_name) + ';');
    lines.push('targetLayer.inPoint = 0;');
    lines.push('targetLayer.outPoint = ' + String(durationSec) + ';');
    lines.push('var tr = targetLayer.property("ADBE Transform Group");');
    if (mp.transition_mode === 'camera-pan') {
      lines.push('tr.property("Position").setValueAtTime(0, [comp.width / 2, comp.height / 2]);');
      lines.push('tr.property("Position").setValueAtTime(' + String(durationSec) + ', [comp.width * -0.5, comp.height / 2]);');
    } else if (mp.transition_mode === 'camera-zoom-in') {
      lines.push('tr.property("Scale").setValueAtTime(0, [100, 100]);');
      lines.push('tr.property("Scale").setValueAtTime(' + String(durationSec) + ', [235, 235]);');
    } else if (mp.transition_mode === 'camera-roll') {
      lines.push('tr.property("Rotation").setValueAtTime(0, 0);');
      lines.push('tr.property("Rotation").setValueAtTime(' + String(durationSec) + ', 180);');
    } else {
      lines.push('tr.property("Opacity").setValueAtTime(0, 0);');
      lines.push('tr.property("Opacity").setValueAtTime(' + String(durationSec / 2) + ', 100);');
      lines.push('tr.property("Opacity").setValueAtTime(' + String(durationSec) + ', 0);');
    }
  } else {
    lines.push('var targetLayer = comp.layers.addSolid([0.22, 0.74, 0.97], ' + quoteJsx(spec.catalog_id + ' ' + spec.display_name) + ', 480, 270, 1);');
    lines.push('var tr = targetLayer.property("ADBE Transform Group");');
    lines.push('tr.property("Opacity").setValueAtTime(0, 0);');
    lines.push('tr.property("Opacity").setValueAtTime(' + String(durationSec * 0.4) + ', 100);');
    if (mp.easing === 'bounce') {
      lines.push('tr.property("Position").expression = "var amp = 0.08; var freq = 3.0; var decay = 5.0; value + [0, Math.sin(time * freq * Math.PI * 2) * 80 / Math.exp(decay * time)];";');
    } else if (mp.easing === 'overshoot') {
      lines.push('tr.property("Scale").setValueAtTime(0, [35, 35]);');
      lines.push('tr.property("Scale").setValueAtTime(' + String(durationSec) + ', [100, 100]);');
    } else if (mp.easing === 'cosine-wave') {
      lines.push('tr.property("Position").expression = "value + [Math.cos(time * 2 * Math.PI) * 48, Math.sin(time * 2 * Math.PI) * 26];";');
    } else if (mp.easing === 'wiggle') {
      lines.push('tr.property("Scale").expression = "wiggle(3.1, 18);";');
    } else {
      lines.push('tr.property("Rotation").setValueAtTime(0, -12);');
      lines.push('tr.property("Rotation").setValueAtTime(' + String(durationSec) + ', 0);');
    }
  }

  if (spec.is_3d === true) {
    lines.push('targetLayer.threeDLayer = true;');
    lines.push('targetLayer.property("ADBE Transform Group").property("ADBE Rotate Y").setValueAtTime(0, -90);');
    lines.push('targetLayer.property("ADBE Transform Group").property("ADBE Rotate Y").setValueAtTime(' + String(durationSec) + ', 0);');
    if (spec.has_backside_color !== true) {
      lines.push('// 3D backface culling rule (no backside color defined)');
      lines.push('targetLayer.property("ADBE Transform Group").property("ADBE Opacity").expression = "if (toCompVec([0, 0, 1])[2] < 0) { 0; } else { value; }";');
    }
  }

  log.exit({ lines: lines.length });
  return lines;
}
