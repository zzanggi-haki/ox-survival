// 내 컴퓨터에서 시험할 때: node dev-server.mjs → http://localhost:4320/host
// Supabase 환경 변수가 없으면 "로컬 모드"(같은 브라우저 탭끼리만 연결)로 동작합니다.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./public/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.json': 'application/json' };

export function createServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) {
      const name = url.pathname.slice(5).replace(/[^a-z]/g, '');
      try { const mod = await import(`./api/${name}.js`); return mod.default(req, res); }
      catch { res.statusCode = 404; return res.end('{}'); }
    }
    let p = url.pathname === '/' ? '/index.html' : url.pathname === '/host' ? '/host.html' : url.pathname;
    const file = normalize(join(root, decodeURIComponent(p)));
    if (!file.startsWith(root)) { res.statusCode = 403; return res.end(); }
    try {
      const body = await readFile(file);
      res.setHeader('Content-Type', TYPES[extname(file)] || 'application/octet-stream');
      res.end(body);
    } catch { res.statusCode = 404; res.end('not found'); }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 4320;
  createServer().listen(port, () => console.log(`OX 서바이벌: http://localhost:${port}/host  (참가자: http://localhost:${port}/?r=방코드)`));
}
