/** Serves the built app on http://localhost:4173 with no dependencies. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist/index.html');
const port = Number(process.env.PORT) || 4173;
const server = createServer(async (req, res) => {
  const url = (req.url ?? '/').split('?')[0];
  if (url !== '/' && url !== '/index.html') { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('Not found'); return; }
  try { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(await readFile(file)); }
  catch { res.writeHead(500, { 'content-type': 'text/plain' }); res.end('dist/index.html is missing. Run: npm run build'); }
});
server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is busy. Try: PORT=5000 npm start` : e.message); process.exit(1); });
server.listen(port, '127.0.0.1', () => console.log(`Universe Engine is running at http://localhost:${port}`));
