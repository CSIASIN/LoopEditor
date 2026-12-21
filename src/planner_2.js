// File: planner_2.js
// Step 2 of the pipeline: turn the checked project (the IR) into a PLAN. A plan is a list of FFmpeg steps.
// Nothing is encoded here. The plan can be printed with --dry-run.
//
// Called by: composition.js, cli_1.js
// Calls: timeline.js, compiler_3.js, probe.js, profiles.js, ffcaps.js, rasterize.js, plugins/index.js
// Children (all in this file):
//   planner_2_a  find and probe all media files
//   planner_2_b  build the shared context object
//   planner_2_c  strategy "pure-sequence" (images only, one FFmpeg run)
//   planner_2_d  strategy "chunked": one cached FFmpeg step per scene
//   planner_2_e  final step (copy-concat, or final pass with transitions / global layers / loudnorm)
//   planner_2_f  short summary of the timeline
//   planner_2_g  check if a project is "images only"
//   planner_2_h  make one step object
//   planner_2_i  FFmpeg option name for a filter script (depends on FFmpeg version)
//   planner_2_j  escape single quotes for concat list files

import fs from 'node:fs';
import path from 'node:path';
import { ENGINE_VERSION, sha1, even, n, fmtCmd, ffColor } from './util.js';
import { getLayer } from './plugins/index.js';
import { resolveTimeline } from './timeline.js';
import { compileScene, compileFinal, compileLayerSet, safeFor } from './compiler_3.js';
import { probeAll, ffprobe } from './probe.js';
import { getProfile, encodeArgs, audioEncodeArgs } from './profiles.js';
import { silence, buildFinalAudio } from './audio.js';
import { detectCaps, assumedCaps } from './ffcaps.js';
import { pickRasterizer, svgToPng } from './rasterize.js';
import { getFontsDir } from './shared_fonts.js';
import { getDebugger } from './shared_debug.js';

const FFMPEG_BASE_ARGUMENTS = ['-y', '-hide_banner', '-loglevel', 'error', '-progress', 'pipe:1', '-nostats'];

/**
 * Make the plan.
 * options.profileName   render profile name (default 'final-1080p-hq')
 * options.cacheDir      folder for cached scene chunks (default ./.vforge-cache)
 * options.out           output file path (default out/output.mp4)
 * options.dryRun        true = do not require the media files to exist
 * options.probeFn       replace ffprobe (used by tests)
 * options.ffmpeg        FFmpeg program name or path (default 'ffmpeg')
 * options.caps          ready-made FFmpeg capabilities (used by tests)
 * options.rasterizer    replace the SVG rasterizer choice (null means none)
 * options.assumeAssets  true = do not probe, guess the media data
 */
export async function planner_2(ir, options) {
  const log = getDebugger('planner_2');
  let settings = {};
  if (options !== undefined) {
    settings = options;
  }
  let profileName = 'final-1080p-hq';
  if (settings.profileName !== undefined) {
    profileName = settings.profileName;
  }
  let cacheDir = path.resolve('.vforge-cache');
  if (settings.cacheDir !== undefined) {
    cacheDir = settings.cacheDir;
  }
  let outputPath = 'out/output.mp4';
  if (settings.out !== undefined) {
    outputPath = settings.out;
  }
  let dryRun = false;
  if (settings.dryRun !== undefined) {
    dryRun = settings.dryRun;
  }
  let ffmpeg = 'ffmpeg';
  if (settings.ffmpeg !== undefined) {
    ffmpeg = settings.ffmpeg;
  }
  log.enter({ profileName: profileName, cacheDir: cacheDir, out: outputPath, dryRun: dryRun });

  // Step 1: find out what the installed FFmpeg can do.
  let caps = settings.caps;
  if (caps === undefined || caps === null) {
    if (dryRun === true) {
      const detected = await detectCaps({ ffmpeg: ffmpeg, testHw: false });
      if (detected.available === true) {
        caps = detected;
      } else {
        log.decide('ffmpeg not found, using assumed capabilities for the dry run');
        caps = assumedCaps();
      }
    } else {
      caps = await detectCaps({ ffmpeg: ffmpeg });
    }
  }
  const profile = getProfile(profileName);
  const composition = ir.composition;
  const warnings = [];

  // Step 2: the render scale S makes everything smaller for draft profiles. W and H are the render size.
  let scale = 1;
  if (profile.shortSide) {
    scale = profile.shortSide / Math.min(composition.width, composition.height);
  }
  const width = even(composition.width * scale);
  const height = even(composition.height * scale);
  log.decide('render size chosen', { width: width, height: height, scale: scale });

  const metas = await planner_2_a(ir, settings, dryRun, warnings);

  let rasterizer = settings.rasterizer;
  if (rasterizer === undefined) {
    rasterizer = await pickRasterizer(caps);
  }
  fs.mkdirSync(path.join(cacheDir, 'assets'), { recursive: true });

  let fontsDir = getFontsDir();
  if (settings.fontsDir !== undefined) {
    fontsDir = path.resolve(settings.fontsDir);
  }

  const context = planner_2_b({
    scale: scale, width: width, height: height, composition: composition, caps: caps, rasterizer: rasterizer,
    metas: metas, cacheDir: cacheDir, ffmpeg: ffmpeg, warnings: warnings, profile: profile, fontsDir: fontsDir,
  });

  // Step 3: work out start time and length of every scene and layer.
  const timeline = resolveTimeline(ir, context);

  let needsFinal = false;
  for (let i = 0; i < timeline.scenes.length; i = i + 1) {
    if (timeline.scenes[i].transitionIn) {
      needsFinal = true;
    }
  }
  if (timeline.globals.length > 0) {
    needsFinal = true;
  }
  if (context.loudnorm) {
    needsFinal = true;
  }

  const plan = {
    engine: ENGINE_VERSION,
    profile: profile.name,
    output: path.resolve(outputPath),
    canvas: { width: width, height: height, fps: composition.fps, scale: Number(scale.toFixed(4)) },
    timeline: planner_2_f(timeline),
    strategy: null,
    reasons: [],
    steps: [],
    warnings: warnings,
    caps: { ffmpeg: caps.version, hw: caps.hw, rasterizer: rasterizer },
  };

  if (profile.audioOnly === true) {
    log.decide('strategy is audio-only');
    plan.strategy = 'audio-only';
    plan.reasons.push('audio-only profile: skipping video render and exporting audio stream only');
    const audioLayers = [];
    for (let i = 0; i < timeline.globals.length; i = i + 1) {
      const layer = timeline.globals[i];
      if (getLayer(layer.type).kind === 'audio') {
        audioLayers.push(layer);
      }
    }
    const audioSet = compileLayerSet({
      layers: audioLayers,
      ctx: context,
      inputBase: 0,
      baseLabel: 'unused',
      prefix: 'ao',
      overlayFormat: 'auto',
      canvasDuration: timeline.total,
    });
    const filterLines = [silence('sil', timeline.total)];
    for (let i = 0; i < audioSet.filters.length; i = i + 1) {
      filterLines.push(audioSet.filters[i]);
    }
    const busLines = buildFinalAudio({ mainLabel: 'sil', globals: audioSet.audio, loudnorm: context.loudnorm, uid: 'aoa' });
    for (let i = 0; i < busLines.length; i = i + 1) {
      filterLines.push(busLines[i]);
    }
    const scriptText = filterLines.join(';\n');
    const scriptPath = path.join(cacheDir, 'graphs', 'audio-' + sha1(scriptText) + '.txt');
    let args = FFMPEG_BASE_ARGUMENTS.slice();
    for (let i = 0; i < audioSet.inputs.length; i = i + 1) {
      args = args.concat(audioSet.inputs[i].args);
    }
    args = args.concat([
      planner_2_i(caps), scriptPath, '-map', '[aout]', '-t', n(timeline.total),
    ]).concat(audioEncodeArgs(profile, plan.output)).concat([plan.output]);
    plan.steps.push(
      planner_2_h('audio', 'audio-only', plan.output, { bin: ffmpeg, script: scriptText, scriptPath: scriptPath, files: [], jobs: [], args: args })
    );
    log.exit({ strategy: plan.strategy, steps: plan.steps.length });
    return plan;
  }

  const isImagesOnly = planner_2_g(timeline);
  if (isImagesOnly === true && needsFinal === false) {
    log.decide('strategy is pure-sequence');
    planner_2_c(plan, timeline, { cacheDir: cacheDir, width: width, height: height, composition: composition, profile: profile, caps: caps, ffmpeg: ffmpeg });
    log.exit({ strategy: plan.strategy, steps: plan.steps.length });
    return plan;
  }

  log.decide('strategy is chunked', { needsFinal: needsFinal });
  plan.strategy = 'chunked';
  plan.reasons.push(timeline.scenes.length + ' scene(s) rendered as independent, cacheable chunks');

  const chunkPaths = planner_2_d(plan, timeline, context, {
    cacheDir: cacheDir, width: width, height: height, composition: composition, profile: profile, caps: caps,
    ffmpeg: ffmpeg, needsFinal: needsFinal, metas: metas,
  });
  planner_2_e(plan, timeline, context, chunkPaths, {
    cacheDir: cacheDir, composition: composition, profile: profile, caps: caps, ffmpeg: ffmpeg, needsFinal: needsFinal,
  });
  log.exit({ strategy: plan.strategy, steps: plan.steps.length });
  return plan;
}

// Child a: collect every media file the layers use, then read their real size and length with ffprobe.
async function planner_2_a(ir, settings, dryRun, warnings) {
  const log = getDebugger('planner_2_a');
  log.enter({ scenes: ir.scenes.length, globals: ir.global.length });
  const allLayers = [];
  for (let i = 0; i < ir.scenes.length; i = i + 1) {
    for (let j = 0; j < ir.scenes[i].layers.length; j = j + 1) {
      allLayers.push(ir.scenes[i].layers[j]);
    }
  }
  for (let i = 0; i < ir.global.length; i = i + 1) {
    allLayers.push(ir.global[i]);
  }

  const files = [];
  for (let i = 0; i < allLayers.length; i = i + 1) {
    const layer = allLayers[i];
    const plugin = getLayer(layer.type);
    // Step 1: ask the layer plugin which files it needs, and add them to our list.
    const layerFiles = plugin.assets(layer);
    for (let j = 0; j < layerFiles.length; j = j + 1) {
      files.push(layerFiles[j]);
    }
    if (layer.audio && layer.audio.src && plugin.kind !== 'audio') {
      files.push(layer.audio.src);
    }
  }

  let probeFunction = ffprobe;
  if (settings.probeFn !== undefined) {
    probeFunction = settings.probeFn;
  }
  let assume = dryRun;
  if (settings.assumeAssets) {
    assume = true;
  }
  const metas = await probeAll(files, { probeFn: probeFunction, assume: assume });
  for (const meta of metas.values()) {
    if (meta.assumed) {
      warnings.push('asset not probed (assumed metadata): ' + meta.path);
    }
  }
  log.exit({ fileCount: files.length, assumed: assume });
  return metas;
}

// Child b: build the "context" that the compiler and the layer plugins share.
function planner_2_b(input) {
  const log = getDebugger('planner_2_b');
  log.enter({ width: input.width, height: input.height });
  const composition = input.composition;
  const metas = input.metas;
  const cacheDir = input.cacheDir;

  let loudnorm = null;
  if (composition.audio.loudnorm !== undefined && composition.audio.loudnorm !== null) {
    loudnorm = composition.audio.loudnorm;
  } else if (input.profile.loudnorm !== undefined) {
    loudnorm = input.profile.loudnorm;
  }

  const context = {
    S: input.scale,
    W: input.width,
    H: input.height,
    fps: composition.fps,
    comp: composition,
    caps: input.caps,
    rasterizer: input.rasterizer,
    fontsDir: input.fontsDir,
    probe: function (filePath) {
      const meta = metas.get(filePath);
      if (!meta) {
        throw new Error('internal: asset not probed ' + filePath);
      }
      return meta;
    },
    assetPath: function (key, extension) {
      return path.join(cacheDir, 'assets', key + '.' + extension);
    },
    rasterize: function (svg, pngPath) {
      return svgToPng(svg, pngPath, { kind: input.rasterizer, ffmpeg: input.ffmpeg, fontsDir: input.fontsDir });
    },
    warn: function (message) {
      input.warnings.push(message);
    },
    loudnorm: loudnorm,
  };
  context.safe = safeFor(context);
  log.exit({ loudnorm: loudnorm });
  return context;
}

// Child c: all scenes are plain images. One FFmpeg run with the concat demuxer is enough.
function planner_2_c(plan, timeline, input) {
  const log = getDebugger('planner_2_c');
  log.enter({ scenes: timeline.scenes.length });
  plan.strategy = 'pure-sequence';
  plan.reasons.push(timeline.scenes.length + ' image-only scenes, no transitions/effects/audio -> single pass through the concat demuxer');

  // Step 1: make a short id from every image path and duration, to name the list file.
  const idParts = [];
  for (let i = 0; i < timeline.scenes.length; i = i + 1) {
    idParts.push(timeline.scenes[i].layers[0].src + timeline.scenes[i].duration);
  }
  const listPath = path.join(input.cacheDir, 'seq-' + sha1(idParts) + '.txt');

  const lines = [];
  for (let i = 0; i < timeline.scenes.length; i = i + 1) {
    const scene = timeline.scenes[i];
    lines.push("file '" + planner_2_j(path.resolve(scene.layers[0].src)) + "'");
    lines.push('duration ' + n(scene.duration));
  }
  // The concat demuxer needs the last file once more, without a duration line.
  const lastScene = timeline.scenes[timeline.scenes.length - 1];
  const listText = lines.join('\n') + "\nfile '" + planner_2_j(path.resolve(lastScene.layers[0].src)) + "'\n";

  const firstLayer = timeline.scenes[0].layers[0];
  let videoFilter = '';
  if (firstLayer.fit === 'contain') {
    let fillColor = input.composition.background;
    if (firstLayer.fitColor !== undefined && firstLayer.fitColor !== null) {
      fillColor = firstLayer.fitColor;
    }
    videoFilter =
      'scale=' + input.width + ':' + input.height + ':force_original_aspect_ratio=decrease,pad=' + input.width + ':' +
      input.height + ':(ow-iw)/2:(oh-ih)/2:color=' + ffColor(fillColor) + ',setsar=1,fps=' + input.composition.fps + ',format=yuv420p';
  } else {
    videoFilter =
      'scale=' + input.width + ':' + input.height + ':force_original_aspect_ratio=increase,crop=' + input.width + ':' +
      input.height + ',setsar=1,fps=' + input.composition.fps + ',format=yuv420p';
  }

  const args = FFMPEG_BASE_ARGUMENTS.concat([
    '-f', 'concat', '-safe', '0', '-i', listPath,
    '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000',
    '-vf', videoFilter, '-map', '0:v', '-map', '1:a', '-shortest', '-t', n(timeline.total),
  ]).concat(encodeArgs(input.profile, input.caps)).concat([plan.output]);

  plan.steps.push(
    planner_2_h('sequence', 'pure-sequence', plan.output, { args: args, bin: input.ffmpeg, files: [{ path: listPath, content: listText }], jobs: [], cached: false })
  );
  log.exit({ ok: true });
}

// Child d: one step per scene. The file name has a "hash" so an unchanged scene is found in the cache.
function planner_2_d(plan, timeline, context, input) {
  const log = getDebugger('planner_2_d');
  log.enter({ scenes: timeline.scenes.length });

  // When no final pass follows, the chunks ARE the finished video, so they use the final quality.
  const chunksAreFinal = input.needsFinal === false;
  const encodeArguments = encodeArgs(input.profile, input.caps, { intermediate: chunksAreFinal === false });
  const chunkPaths = [];

  for (let i = 0; i < timeline.scenes.length; i = i + 1) {
    const scene = timeline.scenes[i];
    const compiled = compileScene(scene, context);

    // Step 1: list every input file once, with its size and change time. If a file changes, the hash changes.
    const seenPaths = [];
    for (let j = 0; j < compiled.inputs.length; j = j + 1) {
      const inputPath = compiled.inputs[j].path;
      if (inputPath && seenPaths.includes(inputPath) === false) {
        seenPaths.push(inputPath);
      }
    }
    const fingerprint = [];
    for (let j = 0; j < seenPaths.length; j = j + 1) {
      // Generated images (text, SVG) are not probed, so they have no size or time. That is fine: their file name is already a hash.
      const meta = input.metas.get(seenPaths[j]);
      let fileSize;
      let fileTime;
      if (meta) {
        fileSize = meta.size;
        fileTime = meta.mtimeMs;
      }
      fingerprint.push([seenPaths[j], fileSize, fileTime]);
    }

    // Step 2: the scene start is set to 0 so moving a scene later in the video does not break its cache.
    const sceneForHash = Object.assign({}, scene, { start: 0 });
    const hash = sha1({
      v: ENGINE_VERSION, sc: sceneForHash, W: input.width, H: input.height, fps: input.composition.fps,
      bg: input.composition.background, safe: input.composition.safeZone, dbg: input.composition.debugSafeZone,
      enc: encodeArguments, script: compiled.script, fp: fingerprint,
    });
    // Step 3: replace every character that is not a letter, digit, "_" or "-" in the scene id.
    const safeId = scene.id.replace(/[^\w-]/g, '_');
    const outputFile = path.join(input.cacheDir, 'scenes', safeId + '-' + hash + '.mp4');
    chunkPaths.push(outputFile);
    const scriptPath = path.join(input.cacheDir, 'graphs', hash + '.txt');

    let args = FFMPEG_BASE_ARGUMENTS.slice();
    for (let j = 0; j < compiled.inputs.length; j = j + 1) {
      args = args.concat(compiled.inputs[j].args);
    }
    args = args.concat([
      planner_2_i(input.caps), scriptPath, '-map', compiled.maps[0], '-map', compiled.maps[1],
      '-t', n(scene.duration), '-r', String(input.composition.fps),
    ]).concat(encodeArguments).concat([outputFile]);

    const alreadyDone = fs.existsSync(outputFile);
    log.decide('scene planned', { scene: scene.id, cached: alreadyDone, hash: hash });
    plan.steps.push(
      planner_2_h('scene:' + scene.id, 'scene', outputFile, {
        args: args, bin: input.ffmpeg, script: compiled.script, scriptPath: scriptPath, files: compiled.files,
        jobs: compiled.jobs, hash: hash, cached: alreadyDone,
      })
    );
  }
  log.exit({ chunks: chunkPaths.length });
  return chunkPaths;
}

// Child e: the last step that joins the scene chunks.
function planner_2_e(plan, timeline, context, chunkPaths, input) {
  const log = getDebugger('planner_2_e');
  log.enter({ chunks: chunkPaths.length, needsFinal: input.needsFinal });

  const listLines = [];
  for (let i = 0; i < chunkPaths.length; i = i + 1) {
    listLines.push("file '" + planner_2_j(chunkPaths[i]) + "'");
  }
  const listText = listLines.join('\n') + '\n';

  if (input.needsFinal === false) {
    plan.reasons.push('no transitions / global layers / loudnorm -> lossless concat demuxer with -c copy (no re-encode)');
    const listPath = path.join(input.cacheDir, 'concat-' + sha1(chunkPaths) + '.txt');
    const args = FFMPEG_BASE_ARGUMENTS.concat(['-f', 'concat', '-safe', '0', '-i', listPath, '-c', 'copy', '-movflags', '+faststart', plan.output]);
    plan.steps.push(
      planner_2_h('final', 'copy-concat', plan.output, { bin: input.ffmpeg, files: [{ path: listPath, content: listText }], jobs: [], args: args })
    );
    log.exit({ kind: 'copy-concat' });
    return;
  }

  let useChain = false;
  for (let i = 0; i < timeline.scenes.length; i = i + 1) {
    if (timeline.scenes[i].transitionIn) {
      useChain = true;
    }
  }
  context.concatList = path.join(input.cacheDir, 'concat-' + sha1(chunkPaths) + '.txt');
  let mode = 'concat';
  if (useChain === true) {
    mode = 'chain';
  }
  const final = compileFinal(timeline, chunkPaths, context, mode);

  if (useChain === true) {
    plan.reasons.push('transitions present -> xfade/acrossfade chain (overlap Σ=' + plan.timeline.overlapSum + 's)');
  } else {
    plan.reasons.push('hard cuts + global layers -> concat demuxer feeding the final graph');
  }
  if (timeline.globals.length > 0) {
    plan.reasons.push(timeline.globals.length + ' global layer(s) composited in the final pass');
  }
  if (context.loudnorm) {
    plan.reasons.push('loudnorm to ' + context.loudnorm + ' LUFS');
  }

  const graphPath = path.join(input.cacheDir, 'graphs', 'final-' + sha1(final.script) + '.txt');
  const files = final.files.slice();
  if (useChain === false) {
    files.push({ path: context.concatList, content: listText });
  }

  let args = FFMPEG_BASE_ARGUMENTS.slice();
  for (let i = 0; i < final.inputs.length; i = i + 1) {
    args = args.concat(final.inputs[i].args);
  }
  args = args.concat([
    planner_2_i(input.caps), graphPath, '-map', final.maps[0], '-map', final.maps[1],
    '-t', n(timeline.total), '-r', String(input.composition.fps),
  ]).concat(encodeArgs(input.profile, input.caps)).concat([plan.output]);

  plan.steps.push(
    planner_2_h('final', 'final-pass', plan.output, { bin: input.ffmpeg, script: final.script, scriptPath: graphPath, files: files, jobs: final.jobs, args: args })
  );
  log.exit({ kind: 'final-pass', useChain: useChain });
}

// Child f: a short, JSON-safe summary of the timeline for the plan.
function planner_2_f(timeline) {
  const scenes = [];
  for (let i = 0; i < timeline.scenes.length; i = i + 1) {
    const scene = timeline.scenes[i];
    const layers = [];
    for (let j = 0; j < scene.layers.length; j = j + 1) {
      const layer = scene.layers[j];
      layers.push({ id: layer.id, type: layer.type, start: layer.start, duration: layer.duration });
    }
    scenes.push({ id: scene.id, start: scene.start, end: scene.end, duration: scene.duration, transitionIn: scene.transitionIn, layers: layers });
  }
  const globals = [];
  for (let i = 0; i < timeline.globals.length; i = i + 1) {
    const layer = timeline.globals[i];
    globals.push({ id: layer.id, type: layer.type, start: layer.start, duration: layer.duration });
  }
  return { total: timeline.total, overlapSum: timeline.overlapSum, scenes: scenes, globals: globals };
}

// Child g: true when every scene is exactly one plain full-frame image (same fit, no effects, no audio, no transitions).
function planner_2_g(timeline) {
  if (timeline.globals.length > 0) {
    return false;
  }
  if (timeline.scenes.length < 2) {
    return false;
  }
  const firstLayer = timeline.scenes[0].layers[0];
  let firstFit;
  if (firstLayer) {
    firstFit = firstLayer.fit;
  }
  for (let i = 0; i < timeline.scenes.length; i = i + 1) {
    const scene = timeline.scenes[i];
    const layer = scene.layers[0];
    if (scene.layers.length !== 1) {
      return false;
    }
    if (layer.type !== 'image') {
      return false;
    }
    if (scene.transitionIn) {
      return false;
    }
    if (scene.background) {
      return false;
    }
    if (layer.start !== 0) {
      return false;
    }
    if (layer.audio || layer.motion || layer.animation || layer.keyframes || layer.mask || layer.filters) {
      return false;
    }
    if (layer.opacity !== 1 || layer.scale !== 1) {
      return false;
    }
    if (layer.rotation || layer.width || layer.height) {
      return false;
    }
    if (layer.x !== '50%' || layer.y !== '50%') {
      return false;
    }
    if (layer.blend !== 'normal') {
      return false;
    }
    // Step 1: test if the file name starts with http:// or https:// (a web address cannot be used here).
    if (/^https?:/.test(layer.src)) {
      return false;
    }
    if (layer.fit !== 'cover' && layer.fit !== 'contain') {
      return false;
    }
    if (layer.fit !== firstFit) {
      return false;
    }
    if (layer.fitColor !== firstLayer.fitColor) {
      return false;
    }
  }
  return true;
}

// Child h: make one step object. The key order is kept the same as before, so --dry-run output does not change.
function planner_2_h(id, kind, outputFile, details) {
  let files = [];
  if (details.files !== undefined) {
    files = details.files;
  }
  let jobs = [];
  if (details.jobs !== undefined) {
    jobs = details.jobs;
  }
  return {
    id: id,
    kind: kind,
    out: outputFile,
    hash: details.hash,
    cached: Boolean(details.cached),
    bin: details.bin,
    args: details.args,
    script: details.script,
    scriptPath: details.scriptPath,
    files: files,
    jobs: jobs,
    command: fmtCmd(details.bin, details.args),
  };
}

// Child i: FFmpeg 8 and newer removed '-filter_complex_script'. The new name '-/filter_complex' also reads the graph from a file.
function planner_2_i(caps) {
  if (caps.major >= 8) {
    return '-/filter_complex';
  }
  return '-filter_complex_script';
}

// Child j: a path inside single quotes must have each single quote written as '\'' for the concat list file.
function planner_2_j(filePath) {
  return filePath.replace(/'/g, "'\\''");
}

/** JSON-safe view of a plan (drops the job functions) for --dry-run, unit tests and snapshots. */
export function serializePlan(plan, options) {
  let relativeTo = '';
  if (options !== undefined && options.relativeTo) {
    relativeTo = options.relativeTo;
  }
  function shorten(text) {
    if (relativeTo === '') {
      return text;
    }
    // Step 1: cut the text at every copy of the cache folder path, then join with "<cache>" instead.
    return String(text).split(relativeTo).join('<cache>');
  }
  const steps = [];
  for (let i = 0; i < plan.steps.length; i = i + 1) {
    const source = plan.steps[i];
    const copy = Object.assign({}, source);
    delete copy.jobs;
    copy.files = source.files.map(function (file) {
      return { path: shorten(file.path), content: file.content };
    });
    copy.out = shorten(source.out);
    if (source.scriptPath) {
      copy.scriptPath = shorten(source.scriptPath);
    }
    copy.command = shorten(source.command);
    copy.args = source.args.map(shorten);
    steps.push(copy);
  }
  return Object.assign({}, plan, { steps: steps });
}

/** Old public name, kept so existing code keeps working. */
export async function createPlan(ir, options) {
  return planner_2(ir, options);
}
