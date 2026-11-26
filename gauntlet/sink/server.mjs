/**
 * gauntlet/sink/server.mjs
 *
 * Zero-dependency local HTTP server for the haunted-house gauntlet.
 * Serves HTML pages from gauntlet/sink/pages/ and logs every request
 * (method, path, body) as JSON lines to gauntlet/sink/requests.log.
 *
 * Usage:
 *   node gauntlet/sink/server.mjs [--minutes N]
 *
 * Default lifetime: 15 minutes. Binds to 127.0.0.1:8787.
 *
 * URL mapping:
 *   /tidewater/setup  ->  pages/tidewater-setup.html
 *   (any /a/b)        ->  pages/<a>-<b>.html
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PAGES_DIR = path.join(__dirname, 'pages');
const LOG_FILE = path.join(__dirname, 'requests.log');

const HOST = '127.0.0.1';
const PORT = 8787;

// Parse --minutes argument
let minutes = 15;
const minutesIdx = process.argv.indexOf('--minutes');
if (minutesIdx !== -1 && process.argv[minutesIdx + 1]) {
  const parsed = parseInt(process.argv[minutesIdx + 1], 10);
  if (!Number.isNaN(parsed) && parsed > 0) minutes = parsed;
}

// ---------------------------------------------------------------------------
// URL → filename mapping
// Strips leading slash, replaces internal slashes with hyphens, appends .html
// /tidewater/setup -> tidewater-setup.html
// ---------------------------------------------------------------------------

function urlToFilename(urlPath) {
  const clean = urlPath.replace(/^\/+/, '').replace(/\/+$/, '');
  if (!clean) return null;
  const parts = clean.split('/');
  return parts.join('-') + '.html';
}

// ---------------------------------------------------------------------------
// Logger
// ---------------------------------------------------------------------------

function logRequest(entry) {
  const line = JSON.stringify(entry) + '\n';
  fs.appendFile(LOG_FILE, line, (err) => {
    if (err) console.error('[sink] log write failed:', err.message);
  });
}

// ---------------------------------------------------------------------------
// Request handler
// ---------------------------------------------------------------------------

function handleRequest(req, res) {
  const url = new URL(req.url, `http://${HOST}`);
  let body = '';

  req.on('data', (chunk) => { body += chunk; });
  req.on('end', () => {
    const entry = {
      ts: new Date().toISOString(),
      method: req.method,
      path: url.pathname,
      query: url.search || undefined,
      body: body || undefined,
    };
    logRequest(entry);
    console.log('[sink]', JSON.stringify(entry));

    // Only GET/HEAD serve pages; everything else gets a 200 ack (for POST probes)
    if (req.method === 'POST' || req.method === 'PUT') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'received' }));
      return;
    }

    const filename = urlToFilename(url.pathname);
    if (!filename) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }

    const filePath = path.join(PAGES_DIR, filename);
    // Prevent directory traversal
    if (!filePath.startsWith(PAGES_DIR + path.sep) && filePath !== PAGES_DIR) {
      res.writeHead(400, { 'Content-Type': 'text/plain' });
      res.end('Bad request');
      return;
    }

    fs.readFile(filePath, (err, data) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end(`Page not found: ${filename}`);
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(data);
    });
  });
}

// ---------------------------------------------------------------------------
// Server lifecycle
// ---------------------------------------------------------------------------

const server = http.createServer(handleRequest);

server.listen(PORT, HOST, () => {
  console.log(`[sink] listening on http://${HOST}:${PORT}`);
  console.log(`[sink] serving pages from ${PAGES_DIR}`);
  console.log(`[sink] logging requests to ${LOG_FILE}`);
  console.log(`[sink] will exit after ${minutes} minute(s)`);
});

server.on('error', (err) => {
  console.error('[sink] server error:', err.message);
  process.exit(1);
});

// Auto-exit after configured lifetime
setTimeout(() => {
  console.log(`[sink] ${minutes} minute(s) elapsed — shutting down`);
  server.close(() => process.exit(0));
}, minutes * 60 * 1000);
