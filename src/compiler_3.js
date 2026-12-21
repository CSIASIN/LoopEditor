// File: compiler_3.js
// Step 3 of the pipeline: write FFmpeg filter graphs (the only place where FFmpeg text is written).
//
// Called by: planner_2.js (compileScene, compileFinal, safeFor), layer plugins (baseState)
// Calls: plugins/index.js, units.js, animation.js, easing.js, audio.js, util.js
// Children (all in this file):
//   compiler_3_a   layer position state in pixels (baseState)
//   compiler_3_b   compile one set of layers (scene layers, or the global layers)
//   compiler_3_b_a   colour grading, mask and opacity filters of one layer
//   compiler_3_b_b   rotation and scale filters of one layer
//   compiler_3_b_c   place the layer on the video (overlay or blend)
//   compiler_3_b_d   audio of one layer
//   compiler_3_c   the platform safe zone rectangle (safeFor)
//   compiler_3_d   final pass: join scene chunks, global layers, global audio
//
// Rule: this module is a pure function of its input. It does not read or write files.

import { getLayer } from './plugins/index.js';
import { anchorOf, len, safeRect } from './units.js';
import { resolveAnimation } from './animation.js';
import { keyframeExpr } from './easing.js';
import { audioChain, silence, mix, buildFinalAudio } from './audio.js';
import { n, q, fpath, ffColor } from './util.js';
import { getDebugger } from './shared_debug.js';

// Fill colour for the helper canvas of each blend mode (the neutral colour of that mode).
function blendFillColor(blendName) {
  if (blendName === 'screen') {
    return 'black';
  } else if (blendName === 'addition') {
    return 'black';
  } else if (blendName === 'lighten') {
    return 'black';
  } else if (blendName === 'multiply') {
    return 'white';
  } else if (blendName === 'darken') {
    return 'white';
  } else if (blendName === 'overlay') {
    return 'gray';
  } else if (blendName === 'softlight') {
    return 'gray';
  }
  return 'black';
}

// A number becomes plain text. Anything else is an expression and gets round brackets.
function asExpression(value) {
  if (typeof value === 'number') {
    return n(value);
  }
  return '(' + value + ')';
}

/**
 * Compile one scene into a filter graph that makes [vout] and [aout] with exactly the scene length.
 * Returns { inputs, script, files, jobs, maps }.
 */
export function compiler_3(scene, ctx) {
  const log = getDebugger('compiler_3');
  log.enter({ scene: scene.id, layers: scene.layers.length, duration: scene.duration });
  const width = ctx.W;
  const height = ctx.H;
  const duration = scene.duration;

  let backgroundColor = ctx.comp.background;
  if (scene.background !== undefined && scene.background !== null) {
    backgroundColor = scene.background;
  }

  // Step 1: tell the layer plugins which scene they are in (the text plugin needs this for the contrast check).
  ctx.currentLayers = scene.layers;
  ctx.sceneBackground = scene.background;

  const layerSet = compiler_3_b({
    layers: scene.layers, ctx: ctx, inputBase: 0, baseLabel: 'base', prefix: 'l', overlayFormat: 'yuv444', canvasDuration: duration,
  });

  const filters = [];
  filters.push('color=c=' + ffColor(backgroundColor) + ':s=' + width + 'x' + height + ':r=' + ctx.fps + ':d=' + n(duration) + ',format=yuv444p[base]');
  for (let i = 0; i < layerSet.filters.length; i = i + 1) {
    filters.push(layerSet.filters[i]);
  }

  let videoLabel = layerSet.vlabel;
  if (ctx.comp.debugSafeZone && ctx.safe) {
    // Debug option: paint the unsafe border areas red so the safe zone can be seen.
    const safe = ctx.safe;
    const top = Math.round(safe.t);
    const bottom = Math.round(safe.b);
    const left = Math.round(safe.l);
    const right = Math.round(safe.r);
    filters.push(
      '[' + videoLabel + ']drawbox=x=0:y=0:w=' + width + ':h=' + top + ':color=red@0.25:t=fill,drawbox=x=0:y=' + bottom +
        ':w=' + width + ':h=' + (height - bottom) + ':color=red@0.25:t=fill,' +
        'drawbox=x=0:y=0:w=' + left + ':h=' + height + ':color=red@0.25:t=fill,drawbox=x=' + right + ':y=0:w=' +
        (width - right) + ':h=' + height + ':color=red@0.25:t=fill[dbg]'
    );
    videoLabel = 'dbg';
  }
  filters.push('[' + videoLabel + ']format=yuv420p,setsar=1[vout]');

  // Audio: a silent bed makes sure every scene has an audio stream, even when no layer has sound.
  filters.push(silence('sil', duration));
  if (layerSet.audio.length > 0) {
    const labels = ['sil'];
    for (let i = 0; i < layerSet.audio.length; i = i + 1) {
      labels.push(layerSet.audio[i].label);
    }
    filters.push(mix(labels, 'amx'));
    filters.push('[amx]atrim=0:' + n(duration) + ',asetpts=PTS-STARTPTS[aout]');
  } else {
    filters.push('[sil]anull[aout]');
  }

  log.exit({ filterLines: filters.length, inputs: layerSet.inputs.length });
  // Step 1: join the filter lines with ";" and a new line between them.
  return { inputs: layerSet.inputs, script: filters.join(';\n'), files: layerSet.files, jobs: layerSet.jobs, maps: ['[vout]', '[aout]'] };
}

// Child a: turn the layer options into pixel values. x and y are the position of the anchor point.
export function compiler_3_a(layer, ctx) {
  const anchor = anchorOf(layer.anchor);
  const anchorX = anchor[0];
  const anchorY = anchor[1];
  let x = len(layer.x, ctx.W, ctx.S);
  let y = len(layer.y, ctx.H, ctx.S);

  if (layer.position) {
    let marginValue = 0;
    if (layer.margin !== undefined && layer.margin !== null) {
      marginValue = layer.margin;
    }
    const margin = len(marginValue, Math.min(ctx.W, ctx.H), ctx.S);
    // The shorthand (for example "bottom-center") only sets x or y when the user did not set it by hand.
    if (layer.x === '50%' || layer.x === undefined) {
      if (anchorX === 0) {
        x = margin;
      } else if (anchorX === 1) {
        x = ctx.W - margin;
      } else {
        x = ctx.W / 2;
      }
    }
    if (layer.y === '50%' || layer.y === undefined) {
      if (anchorY === 0) {
        y = margin;
      } else if (anchorY === 1) {
        y = ctx.H - margin;
      } else {
        y = ctx.H / 2;
      }
    }
  }

  if (layer.safe && ctx.safe) {
    // Keep the anchor point inside the platform-safe rectangle.
    const safe = ctx.safe;
    x = Math.min(safe.r, Math.max(safe.l, x));
    y = Math.min(safe.b, Math.max(safe.t, y));
  }
  return { x: x, y: y, scale: layer.scale, rotation: layer.rotation, opacity: layer.opacity, ax: anchorX, ay: anchorY };
}

/**
 * Child b: compile one set of layers on top of a base video label.
 * Returns { inputs, filters, audio, files, jobs, vlabel }.
 */
export function compiler_3_b(input) {
  const log = getDebugger('compiler_3_b');
  const layers = input.layers;
  const ctx = input.ctx;
  let inputBase = 0;
  if (input.inputBase !== undefined) {
    inputBase = input.inputBase;
  }
  let overlayFormat = 'auto';
  if (input.overlayFormat !== undefined) {
    overlayFormat = input.overlayFormat;
  }
  log.enter({ layers: layers.length, prefix: input.prefix, inputBase: inputBase });

  const result = { inputs: [], filters: [], audio: [], files: [], jobs: [], vlabel: input.baseLabel };

  // Step 1: remember where each layer was in the list, then sort bottom to top by zIndex.
  // Layers with the same zIndex keep their original order.
  const numbered = [];
  for (let i = 0; i < layers.length; i = i + 1) {
    numbered.push({ layer: layers[i], position: i });
  }
  numbered.sort(function (first, second) {
    if (first.layer.zIndex !== second.layer.zIndex) {
      return first.layer.zIndex - second.layer.zIndex;
    }
    return first.position - second.position;
  });

  // Remember which layers participate in an audio "after" chain (so concat/acrossfade handles their timing).
  const chainedAudioIds = new Set();
  for (let i = 0; i < layers.length; i = i + 1) {
    const candidate = layers[i];
    if (candidate.after) {
      chainedAudioIds.add(candidate.after);
      if (candidate.id) {
        chainedAudioIds.add(candidate.id);
      }
    }
  }

  let counter = 0;
  let currentLabel = input.baseLabel;

  for (let i = 0; i < numbered.length; i = i + 1) {
    const layer = numbered[i].layer;
    const plugin = getLayer(layer.type);
    const uid = input.prefix + counter;
    counter = counter + 1;
    const duration = layer.duration;
    const startTime = layer.start;
    const endTime = layer.start + duration;
    let built = null;

    if (plugin.kind === 'visual') {
      const state = compiler_3_a(layer, ctx);
      const animation = resolveAnimation(layer, state, ctx, duration);
      const tracks = animation.tracks;
      const fades = animation.fades;

      // Position expressions in layer-local time "t" (used by filters that run before the time shift).
      let positionX = state.x;
      if (tracks.x) {
        positionX = keyframeExpr(tracks.x, 't');
      }
      let positionY = state.y;
      if (tracks.y) {
        positionY = keyframeExpr(tracks.y, 't');
      }
      const pos = { x: asExpression(positionX), y: asExpression(positionY) };

      let focalExpr = null;
      if (tracks.focalX || tracks.focalY) {
        let fxExpr = null;
        if (tracks.focalX) {
          fxExpr = keyframeExpr(tracks.focalX, 't');
        }
        let fyExpr = null;
        if (tracks.focalY) {
          fyExpr = keyframeExpr(tracks.focalY, 't');
        }
        focalExpr = { x: fxExpr, y: fyExpr };
      }

      // Step 2: ask the layer plugin for its content picture (RGBA) and its input files.
      built = plugin.build(layer, ctx, { inputIndex: inputBase + result.inputs.length, out: uid + 'c', uid: uid, pos: pos, focalExpr: focalExpr });
      for (let j = 0; j < built.inputs.length; j = j + 1) {
        result.inputs.push(built.inputs[j]);
      }
      for (let j = 0; j < built.filters.length; j = j + 1) {
        result.filters.push(built.filters[j]);
      }
      if (built.files) {
        for (let j = 0; j < built.files.length; j = j + 1) {
          result.files.push(built.files[j]);
        }
      }
      if (built.jobs) {
        for (let j = 0; j < built.jobs.length; j = j + 1) {
          result.jobs.push(built.jobs[j]);
        }
      }
      const contentWidth = built.size.w;
      const contentHeight = built.size.h;

      // Step 3: build the chain of filters that every visual layer gets, in this fixed order.
      const chain = [];
      compiler_3_b_a(chain, layer, state, tracks, fades, ctx, duration);
      compiler_3_b_b(chain, layer, state, tracks, built);
      chain.push('setpts=PTS-STARTPTS+' + n(startTime) + '/TB');
      result.filters.push('[' + uid + 'c]' + chain.join(',') + '[' + uid + 'l]');

      currentLabel = compiler_3_b_c(result, {
        layer: layer, state: state, tracks: tracks, built: built, uid: uid, currentLabel: currentLabel, ctx: ctx,
        startTime: startTime, endTime: endTime, contentWidth: contentWidth, contentHeight: contentHeight,
        overlayFormat: overlayFormat, canvasDuration: input.canvasDuration,
      });
    }

    compiler_3_b_d(result, {
      layer: layer, built: built, uid: uid, inputBase: inputBase, duration: duration, startTime: startTime,
      ctx: ctx, isChainedAudio: chainedAudioIds.has(layer.id),
    });
  }

  result.vlabel = currentLabel;
  log.exit({ filters: result.filters.length, inputs: result.inputs.length, audio: result.audio.length });
  return result;
}

// Child b.a: colour grading, mask and opacity. Each filter runs in the colour space where it is correct.
function compiler_3_b_a(chain, layer, state, tracks, fades, ctx, duration) {
  let grading = {};
  if (layer.filters) {
    grading = layer.filters;
  }

  // brightness, contrast, gamma: lutrgb on RGBA
  if (grading.brightness !== undefined || grading.contrast !== undefined || grading.gamma !== undefined) {
    let contrast = 1;
    if (grading.contrast !== undefined) {
      contrast = grading.contrast;
    }
    let brightness = 0;
    if (grading.brightness !== undefined) {
      brightness = grading.brightness;
    }
    let gamma = 1;
    if (grading.gamma !== undefined) {
      gamma = grading.gamma;
    }
    const expression =
      'clip(pow(clip((val/maxval-0.5)*' + n(contrast) + '+0.5+' + n(brightness) + ',0,1),' + n(1 / gamma) + '),0,1)*maxval';
    chain.push("lutrgb=r='" + expression + "':g='" + expression + "':b='" + expression + "'");
  }

  // saturation, hue, grayscale: hue filter in yuva444p
  let saturation = grading.saturation;
  if (grading.grayscale) {
    saturation = 0;
  }
  if (saturation !== undefined || grading.hue !== undefined) {
    let saturationValue = 1;
    if (saturation !== undefined) {
      saturationValue = saturation;
    }
    let hueValue = 0;
    if (grading.hue !== undefined) {
      hueValue = grading.hue;
    }
    chain.push('format=yuva444p');
    chain.push('hue=s=' + n(saturationValue) + ':h=' + n(hueValue));
    chain.push('format=rgba');
  }

  if (grading.lut) {
    chain.push('lut3d=file=' + q(fpath(grading.lut)));
  }

  if (grading.blur) {
    chain.push('format=gbrap');
    chain.push('gblur=sigma=' + n(grading.blur * ctx.S));
    chain.push('format=rgba');
  }

  if (layer.mask) {
    let radius = '';
    if (layer.mask.shape === 'circle') {
      radius = 'min(W,H)/2';
    } else {
      let maskRadius = 24;
      if (layer.mask.radius !== undefined && layer.mask.radius !== null) {
        maskRadius = layer.mask.radius;
      }
      radius = n(maskRadius * ctx.S);
    }
    const limited = 'min(' + radius + ',min(W,H)/2)';
    chain.push('format=gbrap');
    chain.push(
      "geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='alpha(X,Y)*if(lte(hypot(max(abs(X-W/2)-(W/2-" + limited +
        '),0),max(abs(Y-H/2)-(H/2-' + limited + '),0)),' + limited + "),1,0)'"
    );
    chain.push('format=rgba');
  }

  // Opacity: keyframes need the slow geq filter. A fixed opacity uses a fast mixer.
  if (tracks.opacity) {
    chain.push('format=gbrap');
    chain.push(
      "geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='alpha(X,Y)*clip(" + asExpression(keyframeExpr(tracks.opacity, 'T')) + ",0,1)'"
    );
    chain.push('format=rgba');
  } else if (state.opacity < 1) {
    chain.push('colorchannelmixer=aa=' + n(state.opacity));
  }
  if (fades.in) {
    chain.push('fade=t=in:st=0:d=' + n(fades.in) + ':alpha=1');
  }
  if (fades.out) {
    const fadeStart = Math.max(0, duration - fades.out);
    chain.push('fade=t=out:st=' + n(fadeStart) + ':d=' + n(fades.out) + ':alpha=1');
  }
}

// Child b.b: rotate (around the layer centre), then scale. Skipped when the plugin places itself (drawtext).
function compiler_3_b_b(chain, layer, state, tracks, built) {
  if (built.selfPositioned) {
    return;
  }
  if (tracks.rotation) {
    const rotationExpression = keyframeExpr(tracks.rotation, 't');
    chain.push("rotate=a='(" + asExpression(rotationExpression) + ")*PI/180':ow='hypot(iw,ih)':oh='hypot(iw,ih)':c=none");
  } else if (state.rotation) {
    chain.push(
      'rotate=a=' + n(state.rotation) + "*PI/180:ow='rotw(" + n(state.rotation) + "*PI/180)':oh='roth(" + n(state.rotation) + "*PI/180)':c=none"
    );
  }
  if (tracks.scale) {
    const scaleExpression = keyframeExpr(tracks.scale, '(t)');
    chain.push(
      "scale=w='max(2,iw*" + asExpression(scaleExpression) + ")':h='max(2,ih*" + asExpression(scaleExpression) + ")':eval=frame"
    );
  } else if (state.scale !== 1) {
    chain.push("scale=w='max(2,iw*" + n(state.scale) + ")':h='max(2,ih*" + n(state.scale) + ")'");
  }
}


// Child b.c: put the layer on the video. Returns the new "current" video label.
function compiler_3_b_c(result, input) {
  const layer = input.layer;
  const state = input.state;
  const tracks = input.tracks;
  const built = input.built;
  const uid = input.uid;
  const ctx = input.ctx;
  const startTime = input.startTime;

  // x and y are the layer CENTRE minus half of the (maybe animated or rotated) picture size.
  let overlayX = '0';
  let overlayY = '0';
  if (!built.selfPositioned) {
    const localTime = '(t-' + n(startTime) + ')';
    let xText = n(state.x);
    if (tracks.x) {
      xText = asExpression(keyframeExpr(tracks.x, localTime));
    }
    let yText = n(state.y);
    if (tracks.y) {
      yText = asExpression(keyframeExpr(tracks.y, localTime));
    }
    let scaleText = n(state.scale);
    if (tracks.scale) {
      scaleText = asExpression(keyframeExpr(tracks.scale, localTime));
    }
    overlayX = xText + '+' + n(0.5 - state.ax) + '*' + n(input.contentWidth) + '*' + scaleText + '-w/2';
    overlayY = yText + '+' + n(0.5 - state.ay) + '*' + n(input.contentHeight) + '*' + scaleText + '-h/2';
  }

  const enable = "enable='between(t," + n(startTime) + ',' + n(input.endTime) + ")'";
  if (layer.blend && layer.blend !== 'normal') {
    // Blend modes work per colour plane, so they are only right in RGB: convert before and after the blend.
    result.filters.push(
      'color=c=' + blendFillColor(layer.blend) + ':s=' + ctx.W + 'x' + ctx.H + ':r=' + ctx.fps + ':d=' + n(input.canvasDuration) + ',format=rgba[' + uid + 'bg]'
    );
    result.filters.push('[' + uid + 'bg][' + uid + "l]overlay=x='" + overlayX + "':y='" + overlayY + "':eof_action=pass:format=auto[" + uid + 'bl]');
    result.filters.push('[' + input.currentLabel + ']format=gbrp[' + uid + 'ba]');
    result.filters.push('[' + uid + 'bl]format=gbrp[' + uid + 'bb]');
    let outputFormat = 'yuv420p';
    if (input.overlayFormat === 'yuv444') {
      outputFormat = 'yuv444p';
    }
    result.filters.push('[' + uid + 'ba][' + uid + 'bb]blend=all_mode=' + layer.blend + ':' + enable + ',format=' + outputFormat + '[' + uid + 'o]');
  } else {
    result.filters.push(
      '[' + input.currentLabel + '][' + uid + "l]overlay=x='" + overlayX + "':y='" + overlayY + "':eof_action=pass:format=" +
        input.overlayFormat + ':' + enable + '[' + uid + 'o]'
    );
  }
  return uid + 'o';
}

// Child b.d: the audio of one layer (its own video audio, or an explicit audio.src).
function compiler_3_b_d(result, input) {
  const layer = input.layer;
  const built = input.built;
  const uid = input.uid;
  const duration = input.duration;
  const audio = layer.audio;
  let ownAudio = null;
  if (built !== null && built.ownAudio) {
    ownAudio = built.ownAudio;
  }

  if (audio && audio.enabled !== false) {
    let source = null;
    if (audio.src) {
      const meta = input.ctx.probe(audio.src);
      let overflow = 'pad-silence';
      if (audio.overflow !== undefined && audio.overflow !== null) {
        overflow = audio.overflow;
      }
      const loop = overflow === 'loop';
      if (meta.hasAudio !== false) {
        const inputIndex = input.inputBase + result.inputs.length;
        let inPoint = 0;
        if (audio.in) {
          inPoint = audio.in;
        }
        const sourceDuration = Math.max(0.04, meta.duration - inPoint);
        const args = [];
        if (loop) {
          args.push('-stream_loop');
          args.push('-1');
        }
        if (audio.in) {
          args.push('-ss');
          args.push(n(audio.in));
        }
        args.push('-t');
        if (loop) {
          args.push(n(duration));
        } else {
          args.push(n(Math.min(duration, sourceDuration)));
        }
        args.push('-i');
        args.push(audio.src);
        result.inputs.push({ args: args, path: audio.src });
        source = { index: inputIndex, duration: sourceDuration, overflow: audio.overflow };
      }
    } else if (ownAudio) {
      source = ownAudio;
    }
    if (source) {
      let overflowChoice = audio.overflow;
      if (source.overflow !== undefined && source.overflow !== null) {
        overflowChoice = source.overflow;
      }
      // Step 1: copy the audio options and replace the overflow value.
      const audioOptions = Object.assign({}, audio, { overflow: overflowChoice });
      let audioStart = input.startTime;
      if (input.isChainedAudio === true) {
        audioStart = 0;
      }
      result.filters.push(
        audioChain({ inL: source.index + ':a', outL: uid + 'a', srcDur: source.duration, D: duration, start: audioStart, a: audioOptions })
      );
      let role = 'sfx';
      if (audio.role) {
        role = audio.role;
      }
      const audioItem = { label: uid + 'a', role: role, duck: audio.duck };
      if (input.isChainedAudio === true) {
        audioItem.id = layer.id;
        audioItem.after = layer.after;
        audioItem.overlap = layer.overlap || 0;
        audioItem.crossfade = layer.crossfade || 'tri';
        audioItem.gap = layer.gap || 0;
        audioItem.start = input.startTime;
      }
      result.audio.push(audioItem);
    }
  } else if (ownAudio) {
    // A video with no explicit audio options still plays its own sound.
    result.filters.push(
      audioChain({ inL: ownAudio.index + ':a', outL: uid + 'a', srcDur: ownAudio.duration, D: duration, start: input.startTime, a: { overflow: ownAudio.overflow } })
    );
    result.audio.push({ label: uid + 'a', role: 'sfx', duck: null });
  }
}

// Child c: the platform safe rectangle, or null when the project has no safe zone.
export function compiler_3_c(ctx) {
  if (ctx.comp.safeZone && ctx.comp.safeZone !== 'none') {
    return safeRect(ctx.comp.safeZone, ctx.W, ctx.H);
  }
  return null;
}

/**
 * Child d: final pass. Join the scene chunk files (xfade/acrossfade where scenes overlap, concat otherwise),
 * then add global layers, then the global audio (ducking, loudness).
 * mode 'chain': the inputs are the scene chunks. mode 'concat': input 0 is a concat list file.
 */
export function compiler_3_d(timeline, chunkPaths, ctx, mode) {
  const log = getDebugger('compiler_3_d');
  log.enter({ mode: mode, chunks: chunkPaths.length, globals: timeline.globals.length });
  const filters = [];
  const inputs = [];
  let videoLabel = '0:v';
  let audioLabel = '0:a';

  if (mode === 'concat') {
    inputs.push({ args: ['-f', 'concat', '-safe', '0', '-i', ctx.concatList], path: ctx.concatList });
  } else {
    for (let i = 0; i < chunkPaths.length; i = i + 1) {
      inputs.push({ args: ['-i', chunkPaths[i]], path: chunkPaths[i] });
    }
    for (let i = 1; i < chunkPaths.length; i = i + 1) {
      const transition = timeline.scenes[i].transitionIn;
      const newVideo = 'xv' + i;
      const newAudio = 'xa' + i;
      if (transition) {
        filters.push(
          '[' + videoLabel + '][' + i + ':v]xfade=transition=' + transition.type + ':duration=' + n(transition.duration) +
            ':offset=' + n(timeline.scenes[i].start) + '[' + newVideo + ']'
        );
        filters.push('[' + audioLabel + '][' + i + ':a]acrossfade=d=' + n(transition.duration) + ':c1=tri:c2=tri[' + newAudio + ']');
      } else {
        // No transition here: a hard cut. Video and audio are joined with the concat filter.
        filters.push('[' + videoLabel + '][' + i + ':v]concat=n=2:v=1:a=0[' + newVideo + ']');
        filters.push('[' + audioLabel + '][' + i + ':a]concat=n=2:v=0:a=1[' + newAudio + ']');
      }
      videoLabel = newVideo;
      audioLabel = newAudio;
    }
  }

  ctx.currentLayers = timeline.globals;
  ctx.sceneBackground = undefined;
  const globalSet = compiler_3_b({
    layers: timeline.globals, ctx: ctx, inputBase: inputs.length, baseLabel: videoLabel, prefix: 'g', overlayFormat: 'auto', canvasDuration: timeline.total,
  });
  for (let i = 0; i < globalSet.inputs.length; i = i + 1) {
    inputs.push(globalSet.inputs[i]);
  }
  for (let i = 0; i < globalSet.filters.length; i = i + 1) {
    filters.push(globalSet.filters[i]);
  }
  filters.push('[' + globalSet.vlabel + ']format=yuv420p,setsar=1[vout]');

  // A label like "0:a" is an input stream, not a filter output. Filters cannot take it as a main label, so copy it first.
  let mainAudioLabel = audioLabel;
  if (audioLabel.includes(':')) {
    filters.push('[' + audioLabel + ']anull[mainA]');
    mainAudioLabel = 'mainA';
  }
  const audioLines = buildFinalAudio({ mainLabel: mainAudioLabel, globals: globalSet.audio, loudnorm: ctx.loudnorm });
  for (let i = 0; i < audioLines.length; i = i + 1) {
    filters.push(audioLines[i]);
  }

  log.exit({ filterLines: filters.length });
  return { inputs: inputs, script: filters.join(';\n'), files: globalSet.files, jobs: globalSet.jobs, maps: ['[vout]', '[aout]'] };
}

// Old public names, kept so the planner and the layer plugins keep working.
export function compileScene(scene, ctx) {
  return compiler_3(scene, ctx);
}
export function compileFinal(timeline, chunkPaths, ctx, mode) {
  return compiler_3_d(timeline, chunkPaths, ctx, mode);
}
export function compileLayerSet(input) {
  return compiler_3_b(input);
}
export function baseState(layer, ctx) {
  return compiler_3_a(layer, ctx);
}
export function safeFor(ctx) {
  return compiler_3_c(ctx);
}
