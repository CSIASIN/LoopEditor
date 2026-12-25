// File: src/shared_magnific.js
// Magnific API (formerly Freepik API) client and private core testing asset manager.
// Downloads licensed videos, photos, and icons into gitignored library/core-assets/
// and writes library/core-assets/manifest.json with commercial local-only license flags.
// Falls back cleanly to built-in assets/ when no core assets have been fetched yet.
//
// Called by: scripts/fetch_magnific_assets_1.js, src/shared_effects_demo.js, example.js, src/index.js
// Calls: node:fs, node:path, node:url, src/shared_env.js, src/shared_debug.js

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getEnvValue } from './shared_env.js';
import { getDebugger } from './shared_debug.js';

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT_DIR = path.resolve(THIS_DIR, '..');

export const DEFAULT_MAGNIFIC_BASE_URL = 'https://api.magnific.com';
export const CORE_ASSETS_MANIFEST_VERSION = '1.0';

export const DEFAULT_CORE_PRESET = {
  videos: [
    'cinematic city night',
    'abstract motion background',
    'ocean waves aerial',
    'vertical lifestyle coffee',
  ],
  images: [
    'minimalist dark studio',
    'mountain sunrise landscape',
    'modern product desk',
  ],
  icons: [
    'play button',
    'rocket',
  ],
};

export function getCoreAssetsDir(rootDir) {
  let base = DEFAULT_ROOT_DIR;
  if (typeof rootDir === 'string' && rootDir !== '') {
    base = path.resolve(rootDir);
  }
  return path.join(base, 'library', 'core-assets');
}

export function getMagnificApiKey(options) {
  const log = getDebugger('getMagnificApiKey');
  let opts = {};
  if (options !== undefined && options !== null) {
    opts = options;
  }
  if (typeof opts.apiKey === 'string' && opts.apiKey.trim() !== '') {
    log.exit({ found: true, source: 'option' });
    return opts.apiKey.trim();
  }
  const key = getEnvValue(['MAGNIFIC_API_KEY', 'FREEPIK_API_KEY'], { envPath: opts.envPath });
  log.exit({ found: key !== '' });
  return key;
}

function getMagnificBaseUrl(options) {
  if (options && typeof options.baseUrl === 'string' && options.baseUrl.trim() !== '') {
    return options.baseUrl.trim().replace(/\/+$/, '');
  }
  let envPathOpt = undefined;
  if (options && options.envPath !== undefined) {
    envPathOpt = options.envPath;
  }
  const fromEnv = getEnvValue(['MAGNIFIC_API_BASE_URL'], { envPath: envPathOpt });
  if (fromEnv !== '') {
    return fromEnv.replace(/\/+$/, '');
  }
  return DEFAULT_MAGNIFIC_BASE_URL;
}

function safeSlug(rawText) {
  let text = String(rawText || 'asset').toLowerCase();
  // Step 1: replace spaces and unsafe symbols with single hyphens.
  text = text.replace(/[^a-z0-9]+/g, '-');
  text = text.replace(/^-+|-+$/g, '');
  if (text.length > 48) {
    text = text.slice(0, 48);
  }
  if (text === '') {
    return 'asset';
  }
  return text;
}

function guessExtension(urlText, kind, contentType) {
  const lowerUrl = String(urlText || '').toLowerCase();
  const cleanUrl = lowerUrl.split('?')[0];
  if (cleanUrl.endsWith('.mp4')) {
    return '.mp4';
  } else if (cleanUrl.endsWith('.webm')) {
    return '.webm';
  } else if (cleanUrl.endsWith('.mov')) {
    return '.mov';
  } else if (cleanUrl.endsWith('.png')) {
    return '.png';
  } else if (cleanUrl.endsWith('.svg')) {
    return '.svg';
  } else if (cleanUrl.endsWith('.webp')) {
    return '.webp';
  } else if (cleanUrl.endsWith('.jpeg') || cleanUrl.endsWith('.jpg')) {
    return '.jpg';
  } else if (cleanUrl.endsWith('.zip')) {
    return '.zip';
  }

  const lowerType = String(contentType || '').toLowerCase();
  if (lowerType.includes('video/mp4')) {
    return '.mp4';
  } else if (lowerType.includes('video/webm')) {
    return '.webm';
  } else if (lowerType.includes('image/png')) {
    return '.png';
  } else if (lowerType.includes('image/svg')) {
    return '.svg';
  } else if (lowerType.includes('image/webp')) {
    return '.webp';
  } else if (lowerType.includes('image/jpeg')) {
    return '.jpg';
  }

  if (kind === 'videos') {
    return '.mp4';
  } else if (kind === 'icons') {
    return '.png';
  }
  return '.jpg';
}

function mimeTypeFromExtension(ext) {
  const lower = String(ext || '').toLowerCase();
  if (lower === '.mp4') {
    return 'video/mp4';
  } else if (lower === '.webm') {
    return 'video/webm';
  } else if (lower === '.mov') {
    return 'video/quicktime';
  } else if (lower === '.png') {
    return 'image/png';
  } else if (lower === '.svg') {
    return 'image/svg+xml';
  } else if (lower === '.webp') {
    return 'image/webp';
  }
  return 'image/jpeg';
}

function extractPreviewUrl(item) {
  if (item === undefined || item === null) {
    return '';
  }
  if (item.image && item.image.source && typeof item.image.source.url === 'string') {
    return item.image.source.url;
  }
  if (item.preview && typeof item.preview.url === 'string') {
    return item.preview.url;
  }
  if (Array.isArray(item.thumbnails) && item.thumbnails.length > 0 && typeof item.thumbnails[0].url === 'string') {
    return item.thumbnails[0].url;
  }
  if (typeof item.thumbnail === 'string') {
    return item.thumbnail;
  }
  if (typeof item.url === 'string' && (item.url.includes('.jpg') || item.url.includes('.png') || item.url.includes('.mp4'))) {
    return item.url;
  }
  return '';
}

function detectOrientation(item, query) {
  const lowerQuery = String(query || '').toLowerCase();
  if (lowerQuery.includes('vertical') || lowerQuery.includes('portrait') || lowerQuery.includes('9:16')) {
    return 'portrait';
  }
  if (item && item.image && item.image.source && typeof item.image.source.size === 'string') {
    const parts = item.image.source.size.toLowerCase().split('x');
    if (parts.length === 2) {
      const w = Number(parts[0]);
      const h = Number(parts[1]);
      if (w > 0 && h > 0 && h > w) {
        return 'portrait';
      }
    }
  }
  if (item && typeof item.orientation === 'string') {
    if (item.orientation.toLowerCase().includes('vertical') || item.orientation.toLowerCase().includes('portrait')) {
      return 'portrait';
    }
  }
  return 'landscape';
}

function requireApiKey(options) {
  const apiKey = getMagnificApiKey(options);
  if (apiKey === '') {
    throw new Error(
      'Missing Magnific API key. Copy .env.example to .env and set MAGNIFIC_API_KEY=<your-key> (or pass --api-key).'
    );
  }
  return apiKey;
}

function pickFetch(options) {
  if (options && typeof options.fetchFn === 'function') {
    return options.fetchFn;
  }
  if (typeof globalThis.fetch === 'function') {
    return globalThis.fetch;
  }
  throw new Error('Global fetch is unavailable in this Node.js version (requires Node 18.3+).');
}

export async function searchMagnific(kind, query, options) {
  const log = getDebugger('searchMagnific');
  let opts = {};
  if (options !== undefined && options !== null) {
    opts = options;
  }
  if (kind !== 'videos' && kind !== 'resources' && kind !== 'icons') {
    throw new Error('Unsupported Magnific resource kind "' + String(kind) + '". Expected: videos | resources | icons.');
  }
  const apiKey = requireApiKey(opts);
  const baseUrl = getMagnificBaseUrl(opts);
  const fetchFn = pickFetch(opts);
  let limit = 3;
  if (typeof opts.limit === 'number' && opts.limit > 0) {
    limit = Math.floor(opts.limit);
  }

  log.enter({ kind: kind, query: query, limit: limit, baseUrl: baseUrl });
  const params = new URLSearchParams();
  params.set('term', String(query || ''));
  params.set('limit', String(limit));
  params.set('order', 'relevance');
  if (kind === 'resources') {
    params.set('filters[content_type][photo]', '1');
  }

  const endpoint = baseUrl + '/v1/' + kind + '?' + params.toString();
  // Step 1: call the Magnific v1 search endpoint with the API key header.
  const response = await fetchFn(endpoint, {
    method: 'GET',
    headers: {
      'x-magnific-api-key': apiKey,
      'Accept': 'application/json',
    },
  });
  if (response.ok === false) {
    const errText = await response.text();
    throw new Error('Magnific search failed (' + kind + ', HTTP ' + String(response.status) + '): ' + errText.slice(0, 200));
  }
  // Step 2: parse the JSON payload returned by Magnific.
  const body = await response.json();
  let items = [];
  if (Array.isArray(body.data)) {
    items = body.data;
  } else if (Array.isArray(body.items)) {
    items = body.items;
  }
  log.exit({ kind: kind, count: items.length });
  return items;
}

export async function resolveMagnificDownloadUrl(kind, resourceItem, options) {
  const log = getDebugger('resolveMagnificDownloadUrl');
  let opts = {};
  if (options !== undefined && options !== null) {
    opts = options;
  }
  let preferDirectMedia = true;
  if (opts.preferDirectMedia === false) {
    preferDirectMedia = false;
  }
  const apiKey = requireApiKey(opts);
  const baseUrl = getMagnificBaseUrl(opts);
  const fetchFn = pickFetch(opts);
  const resourceId = resourceItem.id;
  log.enter({ kind: kind, resourceId: resourceId });

  const headers = {
    'x-magnific-api-key': apiKey,
    'Accept': 'application/json',
  };

  let downloadUrl = '';
  let directEndpoint = baseUrl + '/v1/' + kind + '/' + String(resourceId) + '/download';
  const dlResponse = await fetchFn(directEndpoint, { method: 'GET', headers: headers });
  if (dlResponse.ok === true) {
    const dlBody = await dlResponse.json();
    if (dlBody.data && typeof dlBody.data.url === 'string') {
      downloadUrl = dlBody.data.url;
    } else if (typeof dlBody.url === 'string') {
      downloadUrl = dlBody.url;
    }
  } else if (kind === 'videos') {
    // Some video assets require selecting an option ID before calling download.
    const detailRes = await fetchFn(baseUrl + '/v1/videos/' + String(resourceId), { method: 'GET', headers: headers });
    if (detailRes.ok === true) {
      const detailBody = await detailRes.json();
      const dataObj = detailBody.data || detailBody;
      if (Array.isArray(dataObj.options) && dataObj.options.length > 0) {
        const chosenOption = dataObj.options[0];
        const optEndpoint = baseUrl + '/v1/videos/' + String(resourceId) + '/options/' + String(chosenOption.id) + '/download';
        const optRes = await fetchFn(optEndpoint, { method: 'GET', headers: headers });
        if (optRes.ok === true) {
          const optBody = await optRes.json();
          if (optBody.data && typeof optBody.data.url === 'string') {
            downloadUrl = optBody.data.url;
          } else if (typeof optBody.url === 'string') {
            downloadUrl = optBody.url;
          }
        }
      }
    }
  }

  // If a stock resource download returns a .zip package and caller prefers direct media, fall back to preview image URL.
  if (preferDirectMedia === true && (downloadUrl === '' || downloadUrl.toLowerCase().split('?')[0].endsWith('.zip'))) {
    const previewUrl = extractPreviewUrl(resourceItem);
    if (previewUrl !== '') {
      log.decide('using direct preview media URL instead of zip or missing download URL');
      downloadUrl = previewUrl;
    }
  }

  log.exit({ hasUrl: downloadUrl !== '' });
  return downloadUrl;
}

export async function fetchCoreAssetPack(options) {
  const log = getDebugger('fetchCoreAssetPack');
  let opts = {};
  if (options !== undefined && options !== null) {
    opts = options;
  }
  const rootDir = opts.rootDir || DEFAULT_ROOT_DIR;
  let outDir = getCoreAssetsDir(rootDir);
  if (opts.outDir) {
    outDir = path.resolve(opts.outDir);
  }
  const dryRun = opts.dryRun === true;
  let limitPerQuery = 1;
  if (typeof opts.limit === 'number' && opts.limit > 0) {
    limitPerQuery = Math.floor(opts.limit);
  }
  const fetchFn = pickFetch(opts);

  let videoQueries = DEFAULT_CORE_PRESET.videos;
  if (Array.isArray(opts.videos)) {
    videoQueries = opts.videos;
  }
  let imageQueries = DEFAULT_CORE_PRESET.images;
  if (Array.isArray(opts.images)) {
    imageQueries = opts.images;
  }
  let iconQueries = DEFAULT_CORE_PRESET.icons;
  if (Array.isArray(opts.icons)) {
    iconQueries = opts.icons;
  }

  log.enter({ outDir: outDir, dryRun: dryRun, limitPerQuery: limitPerQuery });

  const planGroups = [
    { kind: 'videos', folder: 'videos', queries: videoQueries },
    { kind: 'resources', folder: 'images', queries: imageQueries },
    { kind: 'icons', folder: 'icons', queries: iconQueries },
  ];

  const manifestItems = [];
  const skipped = [];

  if (dryRun === false) {
    requireApiKey(opts);
    // Step 1: create private local storage folders inside library/core-assets/.
    fs.mkdirSync(path.join(outDir, 'videos'), { recursive: true });
    fs.mkdirSync(path.join(outDir, 'images'), { recursive: true });
    fs.mkdirSync(path.join(outDir, 'icons'), { recursive: true });
  }

  for (let g = 0; g < planGroups.length; g = g + 1) {
    const group = planGroups[g];
    for (let q = 0; q < group.queries.length; q = q + 1) {
      const query = String(group.queries[q]).trim();
      if (query === '') {
        continue;
      }
      if (dryRun === true) {
        manifestItems.push({
          id: 'magnific-' + group.folder + '-' + safeSlug(query),
          provider: 'magnific',
          kind: group.folder,
          query: query,
          dryRun: true,
          license: 'magnific-commercial-local-only',
          commercialUse: true,
          publicAsset: false,
          redistributable: false,
        });
        continue;
      }

      const found = await searchMagnific(group.kind, query, {
        apiKey: opts.apiKey,
        baseUrl: opts.baseUrl,
        envPath: opts.envPath,
        fetchFn: fetchFn,
        limit: limitPerQuery,
      });

      let taken = 0;
      for (let i = 0; i < found.length && taken < limitPerQuery; i = i + 1) {
        const resourceItem = found[i];
        const resourceId = resourceItem.id;
        const title = resourceItem.title || resourceItem.name || query;
        const dlUrl = await resolveMagnificDownloadUrl(group.kind, resourceItem, {
          apiKey: opts.apiKey,
          baseUrl: opts.baseUrl,
          envPath: opts.envPath,
          fetchFn: fetchFn,
          preferDirectMedia: true,
        });
        if (dlUrl === '') {
          skipped.push({ kind: group.kind, query: query, resourceId: resourceId, reason: 'no downloadable media URL' });
          continue;
        }
        const mediaRes = await fetchFn(dlUrl, { method: 'GET' });
        if (mediaRes.ok === false) {
          skipped.push({ kind: group.kind, query: query, resourceId: resourceId, reason: 'HTTP ' + String(mediaRes.status) });
          continue;
        }
        let contentType = '';
        if (mediaRes.headers && typeof mediaRes.headers.get === 'function') {
          contentType = mediaRes.headers.get('content-type') || '';
        }
        const ext = guessExtension(dlUrl, group.kind, contentType);
        const filename = safeSlug(query) + '-' + String(resourceId) + ext;
        const absFilePath = path.join(outDir, group.folder, filename);
        // Step 2: write binary response bytes to the private local asset folder.
        const arrayBuf = await mediaRes.arrayBuffer();
        const bytes = Buffer.from(arrayBuf);
        fs.writeFileSync(absFilePath, bytes);

        const webPath = '/library/core-assets/' + group.folder + '/' + filename;
        manifestItems.push({
          id: 'magnific-' + String(resourceId),
          provider: 'magnific',
          resourceId: resourceId,
          kind: group.folder,
          title: title,
          query: query,
          filename: filename,
          localPath: absFilePath,
          webPath: webPath,
          mimeType: mimeTypeFromExtension(ext),
          orientation: detectOrientation(resourceItem, query),
          bytes: bytes.length,
          license: 'magnific-commercial-local-only',
          commercialUse: true,
          publicAsset: false,
          redistributable: false,
          fetchedAt: new Date().toISOString(),
        });
        taken = taken + 1;
      }
    }
  }

  const manifest = {
    schemaVersion: CORE_ASSETS_MANIFEST_VERSION,
    source: 'magnific',
    privateOnly: true,
    notice: 'Commercial Magnific core assets for local testing and development. Gitignored; do not redistribute publicly.',
    updatedAt: new Date().toISOString(),
    totalItems: manifestItems.length,
    items: manifestItems,
    skipped: skipped,
  };

  if (dryRun === false) {
    const manifestPath = path.join(outDir, 'manifest.json');
    // Step 3: write manifest.json describing every downloaded private asset.
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
    manifest.manifestPath = manifestPath;
  }

  log.exit({ totalItems: manifestItems.length, skippedCount: skipped.length, dryRun: dryRun });
  return manifest;
}

export function readCoreAssetsManifest(rootDir) {
  const log = getDebugger('readCoreAssetsManifest');
  let base = DEFAULT_ROOT_DIR;
  if (typeof rootDir === 'string' && rootDir !== '') {
    base = path.resolve(rootDir);
  }
  const coreDir = getCoreAssetsDir(base);
  const manifestPath = path.join(coreDir, 'manifest.json');
  log.enter({ manifestPath: manifestPath });

  if (fs.existsSync(manifestPath)) {
    // Step 1: read and parse the local Magnific core assets manifest.
    const raw = fs.readFileSync(manifestPath, 'utf8');
    const parsed = JSON.parse(raw);
    const existingItems = [];
    if (Array.isArray(parsed.items)) {
      for (let i = 0; i < parsed.items.length; i = i + 1) {
        const entry = parsed.items[i];
        if (entry.localPath && fs.existsSync(entry.localPath)) {
          existingItems.push(entry);
        }
      }
    }
    if (existingItems.length > 0) {
      log.exit({ source: 'magnific', count: existingItems.length });
      return {
        schemaVersion: parsed.schemaVersion || CORE_ASSETS_MANIFEST_VERSION,
        source: 'magnific',
        privateOnly: true,
        totalItems: existingItems.length,
        items: existingItems,
      };
    }
  }

  // Fallback to LoopEditor's built-in sample assets so demos always work out of the box.
  const builtinDir = path.join(base, 'assets');
  const candidates = [
    { id: 'builtin-clip-landscape', kind: 'videos', title: 'Built-in Landscape Test Video', filename: 'clip_landscape.mp4', mimeType: 'video/mp4', orientation: 'landscape' },
    { id: 'builtin-clip-portrait', kind: 'videos', title: 'Built-in Portrait Test Video', filename: 'clip_portrait_silent.mp4', mimeType: 'video/mp4', orientation: 'portrait' },
    { id: 'builtin-photo-1', kind: 'images', title: 'Built-in Photo 1 (Blue)', filename: 'photo1.jpg', mimeType: 'image/jpeg', orientation: 'landscape' },
    { id: 'builtin-photo-2', kind: 'images', title: 'Built-in Photo 2 (Red Portrait)', filename: 'photo2.jpg', mimeType: 'image/jpeg', orientation: 'portrait' },
    { id: 'builtin-photo-3', kind: 'images', title: 'Built-in Photo 3 (Green)', filename: 'photo3.jpg', mimeType: 'image/jpeg', orientation: 'landscape' },
  ];
  const fallbackItems = [];
  for (let i = 0; i < candidates.length; i = i + 1) {
    const c = candidates[i];
    const abs = path.join(builtinDir, c.filename);
    if (fs.existsSync(abs)) {
      fallbackItems.push({
        id: c.id,
        provider: 'builtin',
        kind: c.kind,
        title: c.title,
        filename: c.filename,
        localPath: abs,
        webPath: '/assets/' + c.filename,
        mimeType: c.mimeType,
        orientation: c.orientation,
        license: 'MIT',
        commercialUse: true,
        publicAsset: true,
        redistributable: true,
      });
    }
  }

  log.exit({ source: 'builtin-fallback', count: fallbackItems.length });
  return {
    schemaVersion: CORE_ASSETS_MANIFEST_VERSION,
    source: 'builtin-fallback',
    privateOnly: false,
    totalItems: fallbackItems.length,
    items: fallbackItems,
  };
}
