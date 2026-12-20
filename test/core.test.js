import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Composition, prepare, createPlan, serializePlan, resolveTimeline, migrate } from '../src/index.js';
import { configureDebug } from '../src/index.js';
configureDebug({ enabled: false }); // keep test output quiet
import { keyframeExpr, sampleKeyframes, easeValue } from '../src/easing.js';
import { interpolate } from '../src/schema.js';
import { assumedCaps } from '../src/ffcaps.js';

const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vf-'));
const plan = (comp, o = {}) => createPlan(comp.ir(o.irOpts), { dryRun: true, cacheDir, caps: assumedCaps(), rasterizer: null, ...o });
const img = (i, extra = {}) => ({ type: 'image', src: `/x/${i}.jpg`, duration: 2, ...extra });

test('easing: endpoints + monotone cubic-bezier', () => {
  for (const e of ['linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out', 'cubic-bezier(0.2,0.8,0.2,1)']) {
    assert.equal(easeValue(e, 0), 0); assert.ok(Math.abs(easeValue(e, 1) - 1) < 1e-6);
  }
  assert.ok(easeValue('ease-out', 0.5) > 0.5 && easeValue('ease-in', 0.5) < 0.5);
});

test('keyframes: static collapses to a number; animated yields an expression', () => {
  assert.equal(keyframeExpr([{ t: 0, v: 5 }, { t: 1, v: 5 }]), 5);
  const kf = [{ t: 0, v: 0, ease: 'linear' }, { t: 2, v: 100 }];
  assert.match(keyframeExpr(kf), /if\(lt\(t,/);
  assert.equal(sampleKeyframes(kf, 1), 50);
});

test('interpolation: native types preserved, unknown vars rejected', () => {
  assert.deepEqual(interpolate({ a: '{{n}}', b: 'x {{s}}' }, { n: 3, s: 'y' }), { a: 3, b: 'x y' });
  assert.throws(() => interpolate({ a: '{{nope}}' }, {}), /unknown variable/);
});

test('schema: collects ALL errors with paths; even dimensions enforced', () => {
  const c = new Composition({ width: 1081, height: 1921 });
  c.scene({}, [{ type: 'nope' }, { type: 'text', text: '', id: 'a' }, { type: 'text', text: 'ok', id: 'a', opacity: 3 }]);
  try { c.ir(); assert.fail('should throw'); } catch (e) {
    assert.equal(e.name, 'ValidationError');
    const paths = e.errors.map((x) => x.path).join('|');
    assert.match(paths, /layers\[0\]\.type/); assert.match(paths, /layers\[1\]\.text/); assert.match(paths, /opacity/); assert.match(paths, /duplicate id|\.id/);
  }
  const ok = new Composition({ width: 1081, height: 1921 }).layer('image', img(1)).ir();
  assert.deepEqual([ok.composition.width % 2, ok.composition.height % 2], [0, 0]);
});

test('colours: CSS shorthand hex is expanded for ffmpeg', async () => {
  const { ffColor } = await import('../src/util.js');
  assert.equal(ffColor('#222'), '#222222'); assert.equal(ffColor('#f008'), '0xff0000@0.533'); assert.equal(ffColor('transparent'), 'black@0');
});

test('migrations: unknown schema versions fail loudly', () => assert.throws(() => migrate({ schemaVersion: '0.1' }), /Unsupported schemaVersion/));

test('timeline: total = Σ durations − Σ overlaps', async () => {
  const c = new Composition({ width: 1280, height: 720 });
  c.layer('image', img(1, { duration: 3 }));
  c.layer('image', img(2, { duration: 3, transition: { type: 'fade', duration: 0.5 } }));
  c.layer('image', img(3, { duration: 3, transition: { type: 'wipeleft', duration: 1 } }));
  const p = await plan(c);
  assert.equal(p.timeline.total, 9 - 1.5);
  assert.deepEqual(p.timeline.scenes.map((s) => s.start), [0, 2.5, 4.5]);
});

test('timeline: oversized transitions are rejected', async () => {
  const c = new Composition({}).layer('image', img(1, { duration: 1 })).layer('image', img(2, { duration: 1, transition: { type: 'fade', duration: 1 } }));
  await assert.rejects(plan(c), /must be shorter/);
});

test('layers: after:id chains inside a scene; scene duration auto-derived', async () => {
  const c = new Composition({}).scene({}, [{ type: 'bg', color: '#000', id: 'a', duration: 2 }, { type: 'text', text: 'b', id: 'b', after: 'a', duration: 1.5 }]);
  const p = await plan(c);
  assert.equal(p.timeline.scenes[0].duration, 3.5);
  assert.equal(p.timeline.scenes[0].layers[1].start, 2);
});

test('planner: strategy selection', async () => {
  const seq = new Composition({}); for (let i = 0; i < 100; i++) seq.layer('image', img(i % 3, { duration: 0.5 }));
  const a = await plan(seq); assert.equal(a.strategy, 'pure-sequence'); assert.equal(a.steps.length, 1);

  const mixed = new Composition({}).layer('image', img(1)).layer('text', { text: 'hi', duration: 2 });
  const b = await plan(mixed); assert.equal(b.strategy, 'chunked'); assert.equal(b.steps.at(-1).kind, 'copy-concat'); assert.match(b.steps.at(-1).command, /-c copy/);

  const trans = new Composition({}).layer('image', img(1)).layer('image', img(2, { transition: 'fade' }));
  const c = await plan(trans); assert.equal(c.steps.at(-1).kind, 'final-pass'); assert.match(c.steps.at(-1).script, /xfade=transition=fade:duration=0\.5:offset=1\.5/); assert.match(c.steps.at(-1).script, /acrossfade/);

  const glob = new Composition({}).layer('image', img(1)).global({ type: 'audio', src: '/x/m.mp3', role: 'music' });
  const d = await plan(glob); assert.match(d.steps.at(-1).script, /sidechaincompress/);
});

test('planner: filtergraphs go through -filter_complex_script, silent audio is always injected', async () => {
  const c = new Composition({}).layer('image', img(1)).layer('text', { text: 'hi', duration: 2 });
  const p = await plan(c);
  for (const s of p.steps.filter((x) => x.kind === 'scene')) { assert.ok(s.args.includes('-filter_complex_script')); assert.match(s.script, /anullsrc/); }
});

test('segment cache: editing one scene changes exactly one chunk hash', async () => {
  const build = (txt) => { const c = new Composition({}); for (let i = 0; i < 5; i++) c.scene({ id: `s${i}`, duration: 2 }, [{ type: 'bg', color: '#123' }, { type: 'text', text: i === 3 ? txt : 'same' }]); return c; };
  const h = async (t) => (await plan(build(t))).steps.filter((s) => s.kind === 'scene').map((s) => s.hash);
  const [a, b, a2] = [await h('v1'), await h('v2'), await h('v1')];
  assert.deepEqual(a, a2, 'hashes are deterministic');
  assert.deepEqual(a.map((x, i) => x !== b[i]), [false, false, false, true, false]);
});

test('responsive: one template, two aspect ratios, no hard-coded pixels', async () => {
  const doc = new Composition({ width: 1920, height: 1080 }).scene({ duration: 2 }, [{ type: 'bg', color: '#000' }, { type: 'text', text: 'T', position: 'bottom-center', margin: '10%' }]).toJSON();
  const wide = await createPlan(prepare(doc), { dryRun: true, cacheDir, caps: assumedCaps(), rasterizer: null });
  const tall = await createPlan(prepare(doc, { ratio: '9:16' }), { dryRun: true, cacheDir, caps: assumedCaps(), rasterizer: null });
  assert.deepEqual([wide.canvas.width, wide.canvas.height], [1920, 1080]);
  assert.deepEqual([tall.canvas.width, tall.canvas.height], [1080, 1920]);
  assert.notEqual(wide.steps[0].script, tall.steps[0].script);
});

test('render profiles scale the whole composition (px and % alike)', async () => {
  const c = new Composition({ width: 1920, height: 1080 }).layer('image', img(1));
  const p = await plan(c, { profileName: 'draft-480p-fast' });
  assert.deepEqual([p.canvas.width, p.canvas.height], [854, 480]);
});

test('--dry-run output is JSON-serialisable and stable (snapshot-friendly)', async () => {
  const c = new Composition({}).layer('image', img(1)).layer('text', { text: 'x', duration: 1 });
  const s1 = JSON.stringify(serializePlan(await plan(c), { relativeTo: cacheDir })), s2 = JSON.stringify(serializePlan(await plan(c), { relativeTo: cacheDir }));
  assert.equal(s1, s2);
});

const hasFF = (() => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } })();
test('integration: renders a real mp4 with the planned duration', { skip: !hasFF }, async () => {
  const out = path.join(cacheDir, 'smoke.mp4');
  const c = new Composition({ width: 320, height: 180, fps: 25 })
    .scene({ duration: 1 }, [{ type: 'bg', color: '#ff0000' }, { type: 'text', text: 'A', size: 40 }])
    .scene({ duration: 1, transition: { type: 'fade', duration: 0.25 } }, [{ type: 'bg', color: '#0000ff' }]);
  await c.render({ out, cacheDir, profile: 'draft-480p-fast' });
  const d = parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out], { encoding: 'utf8' }));
  assert.ok(Math.abs(d - 1.75) < 0.1, `duration ${d}`);
});

test('Composition.fromJSON round-trips and renders the same IR as prepare()', async () => {
  const doc = JSON.parse(fs.readFileSync(new URL('../templates/02-text-bg-image.json', import.meta.url), 'utf8'));
  const c = Composition.fromJSON(doc, { baseDir: path.resolve('templates') });
  assert.equal(c.toJSON().scenes.length, doc.scenes.length);
  const p = await createPlan(c.ir(), { dryRun: true, cacheDir, caps: assumedCaps(), rasterizer: null });
  assert.equal(p.timeline.scenes.length, doc.scenes.length);
});
