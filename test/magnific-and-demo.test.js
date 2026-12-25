// File: test/magnific-and-demo.test.js
// Tests .env parsing, private Magnific core-assets fetching (with mocked fetch),
// fallback manifest reading, effects showcase project building, and example.js effects CLI.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  Composition,
  loadDotEnv,
  getEnvValue,
  searchMagnific,
  fetchCoreAssetPack,
  readCoreAssetsManifest,
  selectPilotEffects,
  buildEffectsShowcaseProject,
  configureDebug,
} from '../src/index.js';
import { assumedCaps } from '../src/ffcaps.js';

configureDebug({ enabled: false });

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(THIS_DIR, '..');

test('loadDotEnv parses quotes and comments without overwriting process.env', function () {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'le-env-'));
  const envFile = path.join(tmpDir, '.env');
  fs.writeFileSync(
    envFile,
    [
      '# comment line',
      'TEST_MAG_KEY="secret-abc-123" # inline comment',
      "TEST_SINGLE='hello world'",
      'TEST_EXISTING=from-file',
      '',
    ].join('\n'),
    'utf8'
  );
  const prev = process.env.TEST_EXISTING;
  process.env.TEST_EXISTING = 'from-process';
  try {
    const loaded = loadDotEnv(envFile, { applyToProcess: true });
    assert.equal(loaded.loaded, true);
    assert.equal(loaded.keyCount, 3);
    assert.equal(loaded.values.TEST_MAG_KEY, 'secret-abc-123');
    assert.equal(loaded.values.TEST_SINGLE, 'hello world');
    assert.equal(process.env.TEST_EXISTING, 'from-process');
    assert.equal(getEnvValue(['MISSING_KEY', 'TEST_MAG_KEY'], { envPath: envFile }), 'secret-abc-123');
  } finally {
    if (prev === undefined) {
      delete process.env.TEST_EXISTING;
    } else {
      process.env.TEST_EXISTING = prev;
    }
    delete process.env.TEST_MAG_KEY;
    delete process.env.TEST_SINGLE;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('searchMagnific sends x-magnific-api-key header and rejects missing key', async function () {
  let seenHeader = '';
  let seenUrl = '';
  const mockFetch = async function (url, init) {
    seenUrl = url;
    seenHeader = init.headers['x-magnific-api-key'];
    return {
      ok: true,
      status: 200,
      json: async function () {
        return { data: [{ id: 101, title: 'City Night' }] };
      },
      text: async function () { return ''; },
    };
  };

  const items = await searchMagnific('videos', 'city night', {
    apiKey: 'demo-key-xyz',
    fetchFn: mockFetch,
    limit: 2,
  });
  assert.equal(items.length, 1);
  assert.equal(seenHeader, 'demo-key-xyz');
  assert.ok(seenUrl.includes('/v1/videos?'));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'le-noenv-'));
  const savedMag = process.env.MAGNIFIC_API_KEY;
  const savedFree = process.env.FREEPIK_API_KEY;
  delete process.env.MAGNIFIC_API_KEY;
  delete process.env.FREEPIK_API_KEY;
  try {
    await assert.rejects(
      async function () {
        await searchMagnific('videos', 'city', { envPath: path.join(tmpDir, '.env'), fetchFn: mockFetch });
      },
      /Missing Magnific API key/
    );
  } finally {
    if (savedMag !== undefined) {
      process.env.MAGNIFIC_API_KEY = savedMag;
    }
    if (savedFree !== undefined) {
      process.env.FREEPIK_API_KEY = savedFree;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('fetchCoreAssetPack downloads private commercial assets and writes manifest', async function () {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'le-core-'));
  const mockFetch = async function (url) {
    if (url.includes('/v1/videos?')) {
      return {
        ok: true,
        status: 200,
        json: async function () { return { data: [{ id: 501, title: 'Night Drive' }] }; },
      };
    } else if (url.includes('/v1/videos/501/download')) {
      return {
        ok: true,
        status: 200,
        json: async function () { return { data: { url: 'https://cdn.example.test/night-drive.mp4' } }; },
      };
    } else if (url.includes('/v1/resources?')) {
      return {
        ok: true,
        status: 200,
        json: async function () {
          return { data: [{ id: 601, title: 'Dark Studio', image: { source: { url: 'https://cdn.example.test/studio.jpg' } } }] };
        },
      };
    } else if (url.includes('/v1/resources/601/download')) {
      return {
        ok: true,
        status: 200,
        json: async function () { return { data: { url: 'https://cdn.example.test/package.zip' } }; },
      };
    } else if (url.includes('/v1/icons?')) {
      return {
        ok: true,
        status: 200,
        json: async function () { return { data: [{ id: 701, title: 'Rocket Icon' }] }; },
      };
    } else if (url.includes('/v1/icons/701/download')) {
      return {
        ok: true,
        status: 200,
        json: async function () { return { data: { url: 'https://cdn.example.test/rocket.png' } }; },
      };
    }
    // Direct media bytes download
    return {
      ok: true,
      status: 200,
      headers: { get: function () { return 'application/octet-stream'; } },
      arrayBuffer: async function () { return Buffer.from('mock-bytes').buffer; },
    };
  };

  try {
    const manifest = await fetchCoreAssetPack({
      apiKey: 'fake-key',
      fetchFn: mockFetch,
      outDir: path.join(tmpDir, 'library', 'core-assets'),
      videos: ['night drive'],
      images: ['dark studio'],
      icons: ['rocket'],
      limit: 1,
    });
    assert.equal(manifest.totalItems, 3);
    assert.equal(manifest.privateOnly, true);
    for (let i = 0; i < manifest.items.length; i = i + 1) {
      const entry = manifest.items[i];
      assert.equal(entry.license, 'magnific-commercial-local-only');
      assert.equal(entry.commercialUse, true);
      assert.equal(entry.publicAsset, false);
      assert.equal(entry.redistributable, false);
      assert.equal(fs.existsSync(entry.localPath), true);
    }
    const readBack = readCoreAssetsManifest(tmpDir);
    assert.equal(readBack.source, 'magnific');
    assert.equal(readBack.totalItems, 3);
    // Resource .zip fell back cleanly to direct preview .jpg
    assert.ok(readBack.items[1].filename.endsWith('.jpg'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('readCoreAssetsManifest falls back to built-in assets when core-assets missing', function () {
  const manifest = readCoreAssetsManifest(ROOT_DIR);
  assert.ok(manifest.totalItems > 0);
  assert.ok(manifest.source === 'magnific' || manifest.source === 'builtin-fallback');
});

test('selectPilotEffects and buildEffectsShowcaseProject plan cleanly', async function () {
  assert.equal(selectPilotEffects({}).length, 19);
  assert.equal(selectPilotEffects({ all: true }).length, 108);
  assert.equal(selectPilotEffects({ group: 'motion-templates' }).length, 36);
  assert.equal(selectPilotEffects({ pack: 'essential-typography' }).length, 6);
  assert.equal(selectPilotEffects({ ids: 'mh_00270,mh_04377,mh_08236' }).length, 3);

  const doc = buildEffectsShowcaseProject({
    rootDir: ROOT_DIR,
    pack: 'filmmakers-transitions',
    limit: 2,
    sceneDuration: 1.8,
  });
  const comp = Composition.fromJSON(doc, { baseDir: ROOT_DIR });
  const plan = await comp.plan({
    profile: 'draft-480p-fast',
    dryRun: true,
    assumeAssets: true,
    caps: assumedCaps(),
    rasterizer: 'resvg',
  });
  assert.equal(plan.strategy, 'chunked');
  assert.equal(plan.timeline.scenes.length, 3);
});

test('example.js effects --list and --dry-run CLI commands work', function () {
  const listOut = execFileSync('node', [path.join(ROOT_DIR, 'example.js'), 'effects', '--list'], {
    encoding: 'utf8',
    env: Object.assign({}, process.env, { LOOPEDITOR_DEBUG: '0' }),
  });
  assert.ok(listOut.includes('Pilot effects (108 items across 19 packs):'));
  assert.ok(listOut.includes('mh_04377'));

  const dryOut = execFileSync(
    'node',
    [path.join(ROOT_DIR, 'example.js'), 'effects', '--pack', 'essential-typography', '--limit', '2', '--dry-run'],
    {
      encoding: 'utf8',
      env: Object.assign({}, process.env, { LOOPEDITOR_DEBUG: '0' }),
    }
  );
  assert.ok(dryOut.includes('"strategy": "chunked"'));
});
