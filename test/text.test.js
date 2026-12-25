// Tests for the colour/contrast helper and the text layer plugin.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseColor, contrastRatio, checkContrast, minimumRatioFor, toHex } from '../src/shared_color.js';
import { prepare, createPlan, configureDebug } from '../src/index.js';
import { text_a, text_e, wrapText } from '../src/plugins/text.js';

configureDebug({ enabled: false });

test('parseColor reads hex, rgb() and names', function () {
  assert.deepEqual(parseColor('#fff'), { r: 255, g: 255, b: 255, a: 1 });
  assert.deepEqual(parseColor('#00000080').a.toFixed(2), '0.50');
  assert.deepEqual(parseColor('rgb(10, 20, 30)'), { r: 10, g: 20, b: 30, a: 1 });
  assert.equal(parseColor('not a colour'), null);
  assert.equal(toHex({ r: 255, g: 136, b: 0 }), '#ff8800');
});

test('contrast ratio: black on white is 21, same colour is 1', function () {
  const white = parseColor('#ffffff');
  const black = parseColor('#000000');
  assert.equal(contrastRatio(white, black).toFixed(1), '21.0');
  assert.equal(contrastRatio(white, white).toFixed(1), '1.0');
});

test('checkContrast flags dark on dark and suggests white', function () {
  const result = checkContrast('#223344', ['#101820'], minimumRatioFor(40, false));
  assert.equal(result.ok, false);
  assert.equal(result.suggestion, '#ffffff');
  assert.match(result.message, /Suggested colour #ffffff/);
  const good = checkContrast('#ffffff', ['#101820'], 4.5);
  assert.equal(good.ok, true);
});

test('large text needs 3.0, normal text needs 4.5', function () {
  assert.equal(minimumRatioFor(24, false), 3);
  assert.equal(minimumRatioFor(19, true), 3);
  assert.equal(minimumRatioFor(18, false), 4.5);
});

test('case option and maxLines', function () {
  assert.equal(text_a('hELLO wORLD', { case: 'title' }), 'Hello World');
  assert.equal(text_a('Hello', { case: 'upper' }), 'HELLO');
  assert.equal(text_a('Hello', { uppercase: true }), 'HELLO');
  const lines = wrapText('one two three four five six seven eight', 100, 20, false);
  assert.ok(lines.length > 2);
  const cut = text_e(lines, { maxLines: 2, overflowText: 'ellipsis' });
  assert.equal(cut.length, 2);
  assert.ok(cut[1].endsWith('…'));
});

function planWith(layer, sceneBackground) {
  const scene = { duration: 2, layers: [{ type: 'bg', color: '#101820' }, layer] };
  if (sceneBackground) {
    scene.background = sceneBackground;
  }
  const ir = prepare({ schemaVersion: '1.0', composition: { width: 640, height: 360, fps: 30 }, scenes: [scene] }, { vars: {} });
  return createPlan(ir, { dryRun: true, rasterizer: 'rsvg-convert', cacheDir: '/tmp/loopeditor-test-cache' });
}

test('low contrast: warns by default, auto-fix changes the colour, off is silent', async function () {
  const warnPlan = await planWith({ type: 'text', text: 'Hi', color: '#223344' });
  assert.ok(warnPlan.warnings.some(function (w) { return /contrast/.test(w) && /Suggested colour/.test(w); }));

  const fixPlan = await planWith({ type: 'text', text: 'Hi', color: '#223344', contrast: 'auto-fix', underline: true });
  assert.ok(fixPlan.warnings.some(function (w) { return /Colour changed automatically/.test(w); }));

  const offPlan = await planWith({ type: 'text', text: 'Hi', color: '#223344', contrast: 'off' });
  assert.equal(offPlan.warnings.some(function (w) { return /contrast/.test(w); }), false);

  const goodPlan = await planWith({ type: 'text', text: 'Hi', color: '#ffffff' });
  assert.equal(goodPlan.warnings.some(function (w) { return /contrast/.test(w); }), false);
});

test('validation lists allowed values', function () {
  assert.throws(function () {
    prepare({ schemaVersion: '1.0', composition: { width: 640, height: 360, fps: 30 }, scenes: [{ duration: 2, layers: [{ type: 'text', text: 'x', case: 'shout', underline: 'yes' }] }] }, { vars: {} });
  }, /none \| upper \| lower \| title/);
});
