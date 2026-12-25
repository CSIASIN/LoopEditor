// Tests for the font library (src/shared_fonts.js) and CLI integration.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  parseGoogleFontsCss,
  searchGoogleFonts,
  addGoogleFont,
  installUserFont,
  listFonts,
  removeFont,
  resolveFont,
  checkFontSharingWarnings,
} from '../src/shared_fonts.js';
import { prepare, createPlan, configureDebug } from '../src/index.js';
import { cli_1 } from '../src/cli_1.js';

configureDebug({ enabled: false });

function makeTempDir(prefix) {
  // Step 1: create an isolated temporary folder for each test.
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('parseGoogleFontsCss extracts family, weight, style and TTF URL', function () {
  const sampleCss = `
    @font-face {
      font-family: 'Poppins';
      font-style: normal;
      font-weight: 400;
      src: url(https://fonts.gstatic.com/s/poppins/v20/poppins-400.ttf) format('truetype');
    }
    @font-face {
      font-family: 'Poppins';
      font-style: italic;
      font-weight: 700;
      src: url('https://fonts.gstatic.com/s/poppins/v20/poppins-700i.ttf') format('truetype');
    }
  `;
  const faces = parseGoogleFontsCss(sampleCss);
  assert.equal(faces.length, 2);
  assert.deepEqual(faces[0], {
    family: 'Poppins',
    weight: 400,
    style: 'normal',
    url: 'https://fonts.gstatic.com/s/poppins/v20/poppins-400.ttf',
  });
  assert.deepEqual(faces[1], {
    family: 'Poppins',
    weight: 700,
    style: 'italic',
    url: 'https://fonts.gstatic.com/s/poppins/v20/poppins-700i.ttf',
  });
});

test('searchGoogleFonts finds matching families and returns empty array on no match', function () {
  const poppins = searchGoogleFonts('pop');
  assert.ok(poppins.some(function (item) {
    return item.family === 'Poppins';
  }));
  const mono = searchGoogleFonts('monospace');
  assert.ok(mono.length >= 2);
  const none = searchGoogleFonts('zzzz-does-not-exist-999');
  assert.deepEqual(none, []);
});

test('addGoogleFont downloads files, writes fonts.json, and reuses cache', async function () {
  const fontsDir = makeTempDir('le-fonts-g-');
  let fetchCount = 0;

  async function fakeFetch(url) {
    fetchCount = fetchCount + 1;
    if (url.includes('fonts.googleapis.com/css2')) {
      const css = `
        @font-face {
          font-family: 'Poppins';
          font-style: normal;
          font-weight: 400;
          src: url(https://example.test/poppins-400.ttf) format('truetype');
        }
        @font-face {
          font-family: 'Poppins';
          font-style: normal;
          font-weight: 700;
          src: url(https://example.test/poppins-700.ttf) format('truetype');
        }
      `;
      return {
        ok: true,
        status: 200,
        text: async function () { return css; },
      };
    }
    return {
      ok: true,
      status: 200,
      arrayBuffer: async function () {
        // Step 1: return a small dummy byte buffer representing the TTF file.
        return Buffer.from('DUMMY-TTF-' + url);
      },
    };
  }

  const first = await addGoogleFont('Poppins', { weights: [400, 700], fontsDir: fontsDir, fetchFn: fakeFetch });
  assert.equal(first.family, 'Poppins');
  assert.equal(first.source, 'google');
  assert.equal(first.personalOnly, false);
  assert.deepEqual(first.weights, [400, 700]);
  assert.equal(fetchCount, 3); // 1 CSS request + 2 font file requests

  const indexPath = path.join(fontsDir, 'fonts.json');
  assert.equal(fs.existsSync(indexPath), true);
  assert.equal(fs.existsSync(path.join(fontsDir, 'Poppins-400-normal.ttf')), true);
  assert.equal(fs.existsSync(path.join(fontsDir, 'Poppins-700-normal.ttf')), true);

  // Calling again with same weights must reuse cache without calling fetchFn.
  const second = await addGoogleFont('Poppins', { weights: [400, 700], fontsDir: fontsDir, fetchFn: fakeFetch });
  assert.equal(second.family, 'Poppins');
  assert.equal(fetchCount, 3);

  fs.rmSync(fontsDir, { recursive: true, force: true });
});

test('installUserFont copies .ttf, tracks license and personalOnly, rejects bad inputs', function () {
  const workDir = makeTempDir('le-fonts-u-');
  const fontsDir = path.join(workDir, 'library');
  const ttfSource = path.join(workDir, 'My-Display.ttf');
  const woffSource = path.join(workDir, 'WebFont.woff2');
  fs.writeFileSync(ttfSource, 'FAKE-TTF-DATA');
  fs.writeFileSync(woffSource, 'FAKE-WOFF2-DATA');

  const personal = installUserFont(ttfSource, { license: 'personal', fontsDir: fontsDir });
  assert.equal(personal.family, 'My Display');
  assert.equal(personal.source, 'user');
  assert.equal(personal.license, 'personal');
  assert.equal(personal.personalOnly, true);
  assert.equal(fs.existsSync(path.join(fontsDir, personal.files[0])), true);

  const commercial = installUserFont(ttfSource, {
    family: 'Brand Pro',
    weight: 'bold',
    license: 'commercial',
    fontsDir: fontsDir,
  });
  assert.equal(commercial.family, 'Brand Pro');
  assert.equal(commercial.personalOnly, false);
  assert.deepEqual(commercial.weights, [700]);

  assert.throws(function () {
    installUserFont(woffSource, { fontsDir: fontsDir });
  }, /Convert it to \.ttf or \.otf first/);

  assert.throws(function () {
    installUserFont(ttfSource, { license: 'pirated', fontsDir: fontsDir });
  }, /personal \| commercial \| unknown/);

  assert.throws(function () {
    installUserFont(path.join(workDir, 'missing.ttf'), { fontsDir: fontsDir });
  }, /Font file not found/);

  const listed = listFonts({ fontsDir: fontsDir, source: 'user' });
  assert.equal(listed.length, 2);

  fs.rmSync(workDir, { recursive: true, force: true });
});

test('resolveFont matches case-insensitively with closest weight; removeFont cleans up', function () {
  const workDir = makeTempDir('le-fonts-r-');
  const fontsDir = path.join(workDir, 'library');
  const ttfFile = path.join(workDir, 'TestFont.ttf');
  fs.writeFileSync(ttfFile, 'FAKE-TTF');

  installUserFont(ttfFile, { family: 'Cool Font', weight: 400, license: 'commercial', fontsDir: fontsDir });
  installUserFont(ttfFile, { family: 'Cool Font', weight: 700, license: 'commercial', fontsDir: fontsDir });

  const resolvedBold = resolveFont('cool font', { weight: 600, fontsDir: fontsDir });
  assert.ok(resolvedBold !== null);
  assert.equal(resolvedBold.variant.weight, 700);
  assert.equal(fs.existsSync(resolvedBold.filePath), true);

  const resolvedMissing = resolveFont('No Such Font', { fontsDir: fontsDir });
  assert.equal(resolvedMissing, null);

  const removed = removeFont('Cool Font', { fontsDir: fontsDir });
  assert.equal(removed, true);
  assert.equal(listFonts({ fontsDir: fontsDir }).length, 0);
  assert.equal(fs.existsSync(resolvedBold.filePath), false);
  assert.equal(removeFont('Cool Font', { fontsDir: fontsDir }), false);

  fs.rmSync(workDir, { recursive: true, force: true });
});

test('checkFontSharingWarnings warns for personal-only fonts', function () {
  const workDir = makeTempDir('le-fonts-w-');
  const fontsDir = path.join(workDir, 'library');
  const ttfFile = path.join(workDir, 'Dafont.ttf');
  fs.writeFileSync(ttfFile, 'FAKE-TTF');

  installUserFont(ttfFile, { family: 'PersonalScript', license: 'personal', fontsDir: fontsDir });

  const ir = prepare({
    schemaVersion: '1.0',
    composition: { width: 640, height: 360, fps: 30 },
    scenes: [{ duration: 2, layers: [{ type: 'text', id: 'headline', text: 'Hello', font: 'PersonalScript' }] }],
  }, { vars: {} });

  const warnings = checkFontSharingWarnings(ir, { fontsDir: fontsDir });
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /personal-only/);
  assert.match(warnings[0], /PersonalScript/);

  fs.rmSync(workDir, { recursive: true, force: true });
});

test('createPlan resolves library font into fontfile= for drawtext', async function () {
  const workDir = makeTempDir('le-fonts-p-');
  const fontsDir = path.join(workDir, 'library');
  const ttfFile = path.join(workDir, 'PlanFont.ttf');
  fs.writeFileSync(ttfFile, 'FAKE-TTF');

  installUserFont(ttfFile, { family: 'MyDrawtextFont', license: 'commercial', fontsDir: fontsDir });

  const ir = prepare({
    schemaVersion: '1.0',
    composition: { width: 640, height: 360, fps: 30 },
    scenes: [{ duration: 2, layers: [{ type: 'text', text: 'Hello', font: 'MyDrawtextFont', renderer: 'drawtext' }] }],
  }, { vars: {} });

  const plan = await createPlan(ir, {
    dryRun: true,
    rasterizer: null,
    fontsDir: fontsDir,
    cacheDir: path.join(workDir, 'cache'),
  });
  const sceneStep = plan.steps.find(function (step) {
    return step.kind === 'scene';
  });
  assert.ok(sceneStep !== undefined);
  assert.match(sceneStep.script, /fontfile='.*MyDrawtextFont-400-normal\.ttf'/);

  fs.rmSync(workDir, { recursive: true, force: true });
});

test('cli_1 handles fonts search and fonts list', async function () {
  const fontsDir = makeTempDir('le-fonts-cli-');
  const originalLog = console.log;
  const output = [];
  console.log = function (line) {
    output.push(String(line));
  };
  try {
    const searchCode = await cli_1(['fonts', 'search', 'Poppins', '--no-debug']);
    assert.equal(searchCode, 0);
    assert.ok(output.some(function (line) { return line.includes('Poppins'); }));

    output.length = 0;
    const listCode = await cli_1(['fonts', 'list', '--fonts-dir', fontsDir, '--no-debug']);
    assert.equal(listCode, 0);
    assert.ok(output.some(function (line) { return line.includes('No fonts installed'); }));
  } finally {
    console.log = originalLog;
    fs.rmSync(fontsDir, { recursive: true, force: true });
  }
});
