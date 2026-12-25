// File: js-engine/scripts/serve_1.js
// Tiny zero-dependency HTTP server to view js-engine demos and browse catalog/base/*.json without CORS blocks.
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
  if (filePath.endsWith('.html')) {
    return 'text/html; charset=utf-8';
  } else if (filePath.endsWith('.js')) {
    return 'text/javascript; charset=utf-8';
  } else if (filePath.endsWith('.css')) {
    return 'text/css; charset=utf-8';
  } else if (filePath.endsWith('.json')) {
    return 'application/json; charset=utf-8';
  } else if (filePath.endsWith('.svg')) {
    return 'image/svg+xml';
  } else if (filePath.endsWith('.png')) {
    return 'image/png';
  }
  return 'application/octet-stream';
}

const server = http.createServer(function (req, res) {
  let reqPath = String(req.url || '/');
  // Step 1: drop query string from requested path.
  const qIndex = reqPath.indexOf('?');
  if (qIndex >= 0) {
    reqPath = reqPath.slice(0, qIndex);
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
  if (fs.existsSync(fullPath) === false || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found: ' + reqPath);
    return;
  }
  res.writeHead(200, { 'Content-Type': mimeTypeFor(fullPath) });
  // Step 2: stream the file directly to the HTTP response.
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
