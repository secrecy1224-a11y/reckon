// Tiny static server for local and booth use. Run: npm start [port]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = normalize(fileURLToPath(new URL('..', import.meta.url)));
const DEFAULT_PORT = 4173;
const requested = Number(process.argv[2] ?? process.env.PORT ?? DEFAULT_PORT);
const validPort = Number.isInteger(requested) && requested > 0 && requested < 65536;
const port = validPort ? requested : DEFAULT_PORT;
if (!validPort) {
  console.warn(`RECKON: invalid port "${process.argv[2] ?? process.env.PORT}", using ${DEFAULT_PORT}`);
}
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json',
};

createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = normalize(join(root, path.endsWith('/') ? `${path}index.html` : path));
    if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) throw new Error('outside root');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not found');
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`RECKON: http://localhost:${port}/   leaderboard: http://localhost:${port}/board.html`);
});
