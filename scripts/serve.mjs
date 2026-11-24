#!/usr/bin/env node
// Local preview of public/ with the same key headers as vercel.json (APK MIME type + CORS).
// Usage: npm run dev   → http://localhost:3000  (also reachable from your phone on the same Wi-Fi via your computer's LAN IP)
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const port = Number(process.env.PORT) || 3001;
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.apk': 'application/vnd.android.package-archive',
};

createServer((req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = normalize(join(root, urlPath));
  if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
  try {
    if (statSync(file).isDirectory()) file = join(file, 'index.html');
    const st = statSync(file);
    const headers = { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Content-Length': st.size };
    if (urlPath === '/version.json') Object.assign(headers, { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-cache, no-store, must-revalidate' });
    if (urlPath.startsWith('/downloads/')) Object.assign(headers, { 'Content-Type': types['.apk'], 'Content-Disposition': 'attachment', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-cache' });
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    createReadStream(file).pipe(res);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
  }
}).listen(port, () => console.log(`Serving public/ at http://localhost:${port}`));
