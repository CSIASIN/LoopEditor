// File: runner_4.js
// Step 4 of the pipeline: run the plan (write files, make SVG/PNG images, run FFmpeg).
// Called by: composition.js (render), bin/vforge.js (through cli_1.js)
// Calls: nothing else in the project (children are the functions below, named runner_4_a ... runner_4_d).

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { getDebugger } from './shared_debug.js';

/**
 * Run every step of a plan. Cached scene chunks are skipped.
 * options.jobs        how many scene chunks run at the same time (default 2)
 * options.onProgress  function(stepId, fractionFrom0To1)
 * options.log         function(message) for the user-facing messages
 */
export async function runner_4(plan, options) {
  const log = getDebugger('runner_4');
  let jobs = 2;
  let onProgress = null;
  let showMessage = function () {};
  if (options !== undefined) {
    if (options.jobs !== undefined) {
      jobs = options.jobs;
    }
    if (options.onProgress !== undefined) {
      onProgress = options.onProgress;
    }
    if (options.log !== undefined) {
      showMessage = options.log;
    }
  }
  log.enter({ steps: plan.steps.length, jobs: jobs, output: plan.output });

  // Step 1: split the steps into scene chunks and everything else.
  const sceneSteps = plan.steps.filter(function (step) {
    return step.kind === 'scene';
  });
  const otherSteps = plan.steps.filter(function (step) {
    return step.kind !== 'scene';
  });
  log.decide('scene steps and other steps counted', { scenes: sceneSteps.length, others: otherSteps.length });

  // Step 2: start a few workers. Each worker takes the next scene step until none are left.
  let nextIndex = 0;
  let workerCount = jobs;
  if (sceneSteps.length < workerCount) {
    workerCount = sceneSteps.length;
  }
  if (workerCount < 1) {
    workerCount = 1;
  }
  const workers = [];
  for (let i = 0; i < workerCount; i = i + 1) {
    workers.push(
      (async function () {
        while (nextIndex < sceneSteps.length) {
          const step = sceneSteps[nextIndex];
          nextIndex = nextIndex + 1;
          await runner_4_d(plan, step, onProgress, showMessage);
        }
      })()
    );
  }
  // Step 3: wait until all workers are finished.
  await Promise.all(workers);

  // Step 4: run the final steps one after another (they need the scene chunks).
  for (let i = 0; i < otherSteps.length; i = i + 1) {
    await runner_4_d(plan, otherSteps[i], onProgress, showMessage);
  }

  log.exit({ ok: true, output: plan.output });
  return plan.output;
}

// Child a: write the small text files a step needs (filter script, concat lists).
function runner_4_a(step) {
  const log = getDebugger('runner_4_a');
  log.enter({ step: step.id, files: step.files.length });
  for (let i = 0; i < step.files.length; i = i + 1) {
    const file = step.files[i];
    // Step 1: make the folder of the file if it does not exist.
    fs.mkdirSync(path.dirname(file.path), { recursive: true });
    // Step 2: write the file text.
    fs.writeFileSync(file.path, file.content);
    log.trace('wrote file', { path: file.path });
  }
  if (step.script) {
    fs.mkdirSync(path.dirname(step.scriptPath), { recursive: true });
    fs.writeFileSync(step.scriptPath, step.script);
    log.trace('wrote filter script', { path: step.scriptPath });
  }
  log.exit({ ok: true });
}

// Child b: make the images (text, SVG) that the step needs, only when they are missing.
async function runner_4_b(step) {
  const log = getDebugger('runner_4_b');
  log.enter({ step: step.id, jobs: step.jobs.length });
  for (let i = 0; i < step.jobs.length; i = i + 1) {
    const job = step.jobs[i];
    // Step 1: check if the image is already there from an earlier run.
    const alreadyThere = fs.existsSync(job.path);
    if (alreadyThere === true) {
      log.decide('image already exists, skipping', { path: job.path });
    } else {
      log.decide('making image', { path: job.path });
      await job.produce();
    }
  }
  log.exit({ ok: true });
}

// Child c: start FFmpeg and wait for it to finish.
function runner_4_c(step, onProgress, totalSeconds) {
  const log = getDebugger('runner_4_c');
  log.enter({ step: step.id, bin: step.bin, argumentCount: step.args.length });
  return new Promise(function (resolve, reject) {
    // Step 1: start the FFmpeg program with the planned arguments.
    const child = spawn(step.bin, step.args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let errorText = '';
    child.stderr.on('data', function (chunk) {
      errorText = errorText + chunk;
    });
    child.stdout.on('data', function (chunk) {
      // Step 2: find "out_time_us=123" in the progress text.
      const match = /out_time_us=(\d+)/.exec(String(chunk));
      if (match !== null && onProgress !== null) {
        let fraction = Number(match[1]) / 1000000 / totalSeconds;
        if (fraction > 1) {
          fraction = 1;
        }
        onProgress(step.id, fraction);
      }
    });
    child.on('error', function (error) {
      log.failed('could not start ffmpeg', { message: error.message });
      reject(error);
    });
    child.on('close', function (code) {
      if (code === 0) {
        log.exit({ ok: true, step: step.id });
        resolve();
      } else {
        // Step 3: keep only the last 2000 characters of the FFmpeg error text.
        const lastPart = errorText.slice(-2000);
        log.failed('ffmpeg exited with an error', { step: step.id, code: code, lastPart: lastPart });
        reject(new Error('ffmpeg failed (' + step.id + ', exit ' + code + '):\n' + lastPart + '\n\nCommand:\n' + step.command));
      }
    });
  });
}

// Child d: run one step from start to end.
async function runner_4_d(plan, step, onProgress, showMessage) {
  const log = getDebugger('runner_4_d');
  log.enter({ step: step.id, kind: step.kind, cached: step.cached });

  if (step.cached === true && step.kind === 'scene') {
    showMessage('cached   ' + step.id);
    log.decide('scene chunk is cached, nothing to do');
    log.exit({ ok: true, skipped: true });
    return;
  }

  runner_4_a(step);
  await runner_4_b(step);

  // Step 1: make sure the folder for the output file exists.
  fs.mkdirSync(path.dirname(step.out), { recursive: true });
  showMessage('render   ' + step.id);

  // Step 2: find out how many seconds this step produces (used for the progress bar).
  let totalSeconds = Number(plan.timeline.total);
  if (totalSeconds > 0) {
    // keep the value
  } else {
    totalSeconds = 1;
  }
  if (step.kind === 'scene') {
    for (let i = 0; i < plan.timeline.scenes.length; i = i + 1) {
      const scene = plan.timeline.scenes[i];
      if ('scene:' + scene.id === step.id) {
        totalSeconds = scene.duration;
      }
    }
  }

  // Step 3: scene chunks are written to a temporary ".part.mp4" file first.
  // Reason: a crashed chunk must never be mistaken for a good cached chunk.
  let targetFile = step.out;
  if (step.kind === 'scene') {
    targetFile = step.out + '.part.mp4';
  }
  const newArgs = [];
  for (let i = 0; i < step.args.length; i = i + 1) {
    if (step.args[i] === step.out) {
      newArgs.push(targetFile);
    } else {
      newArgs.push(step.args[i]);
    }
  }
  const runStep = Object.assign({}, step, { args: newArgs });
  await runner_4_c(runStep, onProgress, totalSeconds);

  // Step 4: rename the finished file to its real name (one quick, safe operation).
  if (targetFile !== step.out) {
    fs.renameSync(targetFile, step.out);
  }
  log.exit({ ok: true, out: step.out });
}

/** Old public name, kept so existing code and templates keep working. */
export async function execute(plan, options) {
  return runner_4(plan, options);
}
