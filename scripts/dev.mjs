import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { Readable } from 'node:stream';
import { createPasswordGate, privateHeaders } from '../server/auth.mjs';

try { process.loadEnvFile('.env.local'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const root = await realpath(resolve(import.meta.dirname, '../dist'));
const protect = createPasswordGate();
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.wasm': 'application/wasm',
  '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
};

createServer(async (incoming, outgoing) => {
  try {
    const origin = `http://${incoming.headers.host}`;
    const url = new URL(incoming.url, origin);
    const request = new Request(url, {
      method: incoming.method,
      headers: incoming.headers,
      ...(!['GET', 'HEAD'].includes(incoming.method) ? { body: Readable.toWeb(incoming), duplex: 'half' } : {}),
    });
    const denied = await protect(request);
    if (denied) {
      outgoing.writeHead(denied.status, Object.fromEntries(denied.headers));
      outgoing.end(incoming.method === 'HEAD' ? undefined : Buffer.from(await denied.arrayBuffer()));
      return;
    }
    if (!['GET', 'HEAD'].includes(incoming.method)) {
      outgoing.writeHead(405, { ...privateHeaders, Allow: 'GET, HEAD' }).end();
      return;
    }
    let file = resolve(root, '.' + decodeURIComponent(url.pathname));
    if ((await stat(file)).isDirectory()) file = resolve(file, 'index.html');
    file = await realpath(file);
    if (!file.startsWith(root + sep)) throw new Error('Outside static directory');
    const { size } = await stat(file);
    let start = 0;
    let end = size - 1;
    let status = 200;
    const headers = { ...privateHeaders, 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Accept-Ranges': 'bytes' };
    const range = incoming.headers.range;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match || (!match[1] && !match[2])) { outgoing.writeHead(416, { ...headers, 'Content-Range': `bytes */${size}` }).end(); return; }
      if (!match[1]) start = Math.max(0, size - Number(match[2]));
      else { start = Number(match[1]); if (match[2]) end = Math.min(end, Number(match[2])); }
      if (start > end || start >= size) { outgoing.writeHead(416, { ...headers, 'Content-Range': `bytes */${size}` }).end(); return; }
      headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
      status = 206;
    }
    headers['Content-Length'] = Math.max(0, end - start + 1);
    outgoing.writeHead(status, headers);
    if (incoming.method === 'HEAD' || size === 0) outgoing.end();
    else createReadStream(file, { start, end }).pipe(outgoing);
  } catch (error) {
    if (!outgoing.headersSent) outgoing.writeHead(error.code === 'ENOENT' ? 404 : 500, privateHeaders);
    outgoing.end('Unable to open this page.');
  }
}).listen(Number(process.env.GAME_HUB_PORT || 8766), '127.0.0.1', () => {
  console.log(`Protected Game Hub: http://127.0.0.1:${process.env.GAME_HUB_PORT || 8766}`);
});
