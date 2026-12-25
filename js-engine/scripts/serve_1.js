// File: js-engine/scripts/serve_1.js
// Zero-dependency HTTP server for js-engine demos with HTTP Range (206 Partial Content) support
// so looping <video> backdrops from library/core-assets/ or assets/ seek and play smoothly.
//
// Called by: npm --prefix js-engine run serve
// Calls: node:http, node:fs, node:path, node:url

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const ENGINE_ROOT = path.dirname(THIS_DIR);
const WORKSPACE_ROOT = path.dirname(ENGINE_ROOT);
const PORT = Number(process.env.PORT || 4173);

function mimeTypeFor(filePath) {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.html')) {
    return 'text/html; charset=utf-8';
  } else if (lower.endsWith('.js')) {
    return 'text/javascript; charset=utf-8';
  } else if (lower.endsWith('.css')) {
    return 'text/css; charset=utf-8';
  } else if (lower.endsWith('.json')) {
    return 'application/json; charset=utf-8';
  } else if (lower.endsWith('.svg')) {
    return 'image/svg+xml';
  } else if (lower.endsWith('.png')) {
    return 'image/png';
  } else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
    return 'image/jpeg';
  } else if (lower.endsWith('.webp')) {
    return 'image/webp';
  } else if (lower.endsWith('.gif')) {
    return 'image/gif';
  } else if (lower.endsWith('.mp4')) {
    return 'video/mp4';
  } else if (lower.endsWith('.webm')) {
    return 'video/webm';
  }
  return 'application/octet-stream';
}

const server = http.createServer(function (req, res) {
  let reqPath = String(req.url || '/');
  // Step 1: strip query string before resolving the file path.
  const qIndex = reqPath.indexOf('?');
  if (qIndex >= 0) {
    reqPath = reqPath.slice(0, qIndex);
  }
  // Step 2: decode percent-encoded characters safely.
  try {
    reqPath = decodeURIComponent(reqPath);
  } catch (ignoreErr) {
    res.writeHead(400);
    res.end('Bad request');
    return;
  }
  if (reqPath === '/') {
    reqPath = '/js-engine/demos/index.html';
  }
  const safeRel = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(WORKSPACE_ROOT, safeRel);
  if (fullPath.startsWith(WORKSPACE_ROOT) === false) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  if (fs.existsSync(fullPath) === false) {
    res.writeHead(404);
    res.end('Not found: ' + reqPath);
    return;
  }
  const stat = fs.statSync(fullPath);
  if (stat.isDirectory()) {
    res.writeHead(404);
    res.end('Not found: ' + reqPath);
    return;
  }

  const contentType = mimeTypeFor(fullPath);
  const rangeHeader = req.headers.range;
  if (typeof rangeHeader === 'string' && rangeHeader.startsWith('bytes=')) {
    // Step 3: serve byte-range slice for smooth HTML5 <video> playback and looping.
    const rangeParts = rangeHeader.slice(6).split('-');
    const totalSize = stat.size;
    let start = parseInt(rangeParts[0], 10);
    let end = totalSize - 1;
    if (rangeParts.length > 1 && rangeParts[1] !== '') {
      end = parseInt(rangeParts[1], 10);
    }
    if (Number.isNaN(start) || start < 0) {
      start = 0;
    }
    if (Number.isNaN(end) || end >= totalSize) {
      end = totalSize - 1;
    }
    if (start > end) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + String(totalSize) });
      res.end();
      return;
    }
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': 'bytes ' + String(start) + '-' + String(end) + '/' + String(totalSize),
      'Accept-Ranges': 'bytes',
      'Content-Length': String(chunkSize),
      'Content-Type': contentType,
    });
    fs.createReadStream(fullPath, { start: start, end: end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': String(stat.size),
    'Accept-Ranges': 'bytes',
  });
  fs.createReadStream(fullPath).pipe(res);
});

server.listen(PORT, '127.0.0.1', function () {
  console.log('LoopEditor js-engine demos running at:');
  console.log('  http://127.0.0.1:' + PORT + '/js-engine/demos/index.html');
  console.log('  http://127.0.0.1:' + PORT + '/js-engine/demos/verification-workbench.html');
  console.log('  http://127.0.0.1:' + PORT + '/js-engine/demos/hero-animations.html');
  console.log('  http://127.0.0.1:' + PORT + '/js-engine/demos/page-animations.html');
  console.log('  http://127.0.0.1:' + PORT + '/js-engine/demos/web-ui-animations.html');
});
