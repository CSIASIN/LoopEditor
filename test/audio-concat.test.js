// Tests for audio concatenation, overlap crossfade, and audio-only profile (src/shared_audio_concat.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import {
  buildAudioSequenceFilters,
  buildAudioConcatProject,
  prepare,
  createPlan,
  configureDebug,
} from '../src/index.js';
import { audioEncodeArgs, getProfile } from '../src/profiles.js';

configureDebug({ enabled: false });

test('buildAudioSequenceFilters generates plain concat, acrossfade overlap, and silence gap', function () {
  const plain = buildAudioSequenceFilters(
    [{ label: 'a0' }, { label: 'a1' }, { label: 'a2' }],
    'outA',
    't1'
  );
  assert.deepEqual(plain, ['[a0][a1][a2]concat=n=3:v=0:a=1[outA]']);

  const overlap = buildAudioSequenceFilters(
    [{ label: 'a0' }, { label: 'a1', overlap: 1.5, crossfade: 'qsin' }],
    'outB',
    't2'
  );
  assert.deepEqual(overlap, ['[a0][a1]acrossfade=d=1.5:c1=qsin:c2=qsin[outB]']);

  const gapped = buildAudioSequenceFilters(
    [{ label: 'a0' }, { label: 'a1', gap: 0.5 }],
    'outC',
    't3'
  );
  assert.equal(gapped.length, 2);
  assert.match(gapped[0], /anullsrc=.*d=0\.5/);
  assert.match(gapped[1], /concat=n=3:v=0:a=1\[outC\]/);
});

test('audio validation rejects gap+overlap, overlap without after, and bad crossfade', function () {
  function runPrepare(globalLayers) {
    return prepare({
      schemaVersion: '1.0',
      composition: { width: 640, height: 360, fps: 30 },
      scenes: [{ duration: 2, layers: [{ type: 'bg', color: '#000000' }] }],
      global: globalLayers,
    }, { vars: {} });
  }

  assert.throws(function () {
    runPrepare([
      { type: 'audio', id: 'a1', src: 'assets/voice.mp3' },
      { type: 'audio', id: 'a2', src: 'assets/music.mp3', after: 'a1', gap: 0.5, overlap: 0.5 },
    ]);
  }, /cannot use "gap" and "overlap" together/);

  assert.throws(function () {
    runPrepare([
      { type: 'audio', id: 'a1', src: 'assets/voice.mp3', overlap: 1.0 },
    ]);
  }, /requires "after"/);

  assert.throws(function () {
    runPrepare([
      { type: 'audio', id: 'a1', src: 'assets/voice.mp3' },
      { type: 'audio', id: 'a2', src: 'assets/music.mp3', after: 'a1', overlap: 1, crossfade: 'zigzag' },
    ]);
  }, /tri \| qsin \| esin \| log/);
});

test('chained audio overlap computes total = sum - overlap and emits acrossfade', async function () {
  const doc = {
    schemaVersion: '1.0',
    composition: { width: 640, height: 360, fps: 30 },
    scenes: [{ id: 'main', duration: 'auto', layers: [{ type: 'bg', color: '#000000' }] }],
    global: [
      { type: 'audio', id: 'a1', src: 'assets/voice.mp3', role: 'voice' },
      { type: 'audio', id: 'a2', src: 'assets/music.mp3', role: 'music', after: 'a1', overlap: 1.5, crossfade: 'qsin' },
    ],
  };
  const ir = prepare(doc, { vars: {} });
  const fakeProbe = async function (file) {
    if (file.includes('voice.mp3')) {
      return { path: file, duration: 6, hasAudio: true, hasVideo: false, size: 100, mtimeMs: 1 };
    }
    return { path: file, duration: 8, hasAudio: true, hasVideo: false, size: 100, mtimeMs: 1 };
  };
  const plan = await createPlan(ir, {
    dryRun: true,
    rasterizer: null,
    probeFn: fakeProbe,
    cacheDir: path.join(os.tmpdir(), 'le-ac-test'),
  });
  assert.equal(plan.timeline.total, 12.5);
  const finalStep = plan.steps.find(function (s) { return s.kind === 'final-pass'; });
  assert.ok(finalStep !== undefined);
  assert.match(finalStep.script, /acrossfade=d=1\.5:c1=qsin:c2=qsin/);
});

test('overlap >= clip duration is rejected', async function () {
  const ir = prepare({
    schemaVersion: '1.0',
    composition: { width: 640, height: 360, fps: 30 },
    scenes: [{ id: 'main', duration: 'auto', layers: [{ type: 'bg', color: '#000000' }] }],
    global: [
      { type: 'audio', id: 'a1', src: 'assets/voice.mp3', role: 'voice' },
      { type: 'audio', id: 'a2', src: 'assets/music.mp3', role: 'voice', after: 'a1', overlap: 7 },
    ],
  }, { vars: {} });
  const fakeProbe = async function (file) {
    return { path: file, duration: 6, hasAudio: true, hasVideo: false, size: 100, mtimeMs: 1 };
  };
  await assert.rejects(async function () {
    await createPlan(ir, { dryRun: true, rasterizer: null, probeFn: fakeProbe, cacheDir: path.join(os.tmpdir(), 'le-ac-err') });
  }, /must be shorter than both clip durations/);
});

test('audio-only profile selects codec by extension and emits single audio-only step', async function () {
  const profile = getProfile('audio-only');
  assert.ok(audioEncodeArgs(profile, 'out.m4a').includes('aac'));
  assert.ok(audioEncodeArgs(profile, 'out.mp3').includes('libmp3lame'));
  assert.ok(audioEncodeArgs(profile, 'out.wav').includes('pcm_s16le'));
  assert.ok(audioEncodeArgs(profile, 'out.mp3').includes('-vn'));

  const doc = buildAudioConcatProject({ files: ['assets/voice.mp3', 'assets/music.mp3'], overlap: 1.5, crossfade: 'qsin', loudnorm: -14 });
  const ir = prepare(doc, { vars: {} });
  const fakeProbe = async function (file) {
    return { path: file, duration: 6, hasAudio: true, hasVideo: false, size: 100, mtimeMs: 1 };
  };
  const plan = await createPlan(ir, {
    out: 'out/test.m4a',
    profileName: 'audio-only',
    dryRun: true,
    rasterizer: null,
    probeFn: fakeProbe,
    cacheDir: path.join(os.tmpdir(), 'le-ao-test'),
  });
  assert.equal(plan.strategy, 'audio-only');
  assert.equal(plan.steps.length, 1);
  assert.equal(plan.steps[0].kind, 'audio-only');
  assert.equal(plan.timeline.total, 10.5);
  assert.ok(plan.steps[0].args.includes('-vn'));
  assert.match(plan.steps[0].script, /acrossfade=d=1\.5:c1=qsin:c2=qsin/);
});
