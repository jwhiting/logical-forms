// A small local server for the browser (GPU) version. It serves the repo's
// files, turning TypeScript into JavaScript on the way out, and accepts
// frames posted back from the page so they can be joined into a movie.
//
//   node web/serve.ts            then open http://localhost:8377/web/ (the playground)
//                                or http://localhost:8377/deck/ (the slide deck, with the playground live on its last slide)

import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.env.PORT ?? 8377);
const types: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.ts': 'text/javascript', '.png': 'image/png', '.mp4': 'video/mp4', '.webm': 'video/webm', '.json': 'application/json',
};

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  let path = normalize(decodeURIComponent(url.pathname));
  if (path.includes('..')) return void res.writeHead(400).end();
  if (req.method === 'POST' && path.startsWith('/out/')) {
    // A frame or a result, written under out/.
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const file = join(root, path);
      mkdirSync(join(file, '..'), { recursive: true });
      writeFileSync(file, Buffer.concat(chunks));
      res.writeHead(200).end('ok');
    });
    return;
  }
  if (path.endsWith('/')) path += 'index.html';
  try {
    let body: Buffer | string = readFileSync(join(root, path));
    if (path.endsWith('.ts')) body = stripTypeScriptTypes(body.toString('utf8'));
    const head = { 'content-type': types[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes' };
    // Browsers ask for movies in pieces.
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    if (range && typeof body !== 'string') {
      const start = range[1] ? Number(range[1]) : 0;
      const end = range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
      res.writeHead(206, { ...head, 'content-range': `bytes ${start}-${end}/${body.length}` }).end(body.subarray(start, end + 1));
    } else res.writeHead(200, head).end(body);
  } catch (e) {
    res.writeHead(404).end(String(e));
  }
}).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}/web/`));
