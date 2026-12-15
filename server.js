// 웹앱 서버 + 10분 수집 스케줄러
//
//   npm start            (기본 포트 3000, PORT 환경변수로 변경)
//
// - 시작하자마자 한 번 수집하고, 그 뒤로는 매 10분 정각(…:00, :10, :20 …)마다 수집
// - public/ 폴더의 앱 화면과 public/data/news.json 을 그대로 내려준다
import http from 'node:http';
import { createReadStream } from 'node:fs';
import { stat, readFile } from 'node:fs/promises';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';
import { gzipSync } from 'node:zlib';
import { collect, PATHS, INTERVAL_MIN } from './src/collect.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(ROOT, 'public');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const STEP = INTERVAL_MIN * 60 * 1000;

// ── 스케줄러 ───────────────────────────────────────

const job = { running: null, lastRun: 0, lastOk: 0, lastError: null, nextRun: 0 };

async function runCollect(reason) {
  if (job.running) return job.running;
  job.running = (async () => {
    job.lastRun = Date.now();
    try {
      await collect();
      job.lastOk = Date.now();
      job.lastError = null;
    } catch (e) {
      job.lastError = String(e?.message || e);
      console.error(`[수집 실패:${reason}]`, e);
    } finally {
      job.running = null;
    }
  })();
  return job.running;
}

function scheduleNext() {
  const now = Date.now();
  job.nextRun = Math.ceil((now + 1000) / STEP) * STEP;
  setTimeout(async () => {
    await runCollect('schedule');
    scheduleNext();
  }, job.nextRun - now);
}

// ── 정적 파일 ──────────────────────────────────────

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};
const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.json', '.webmanifest', '.svg', '.txt']);
const gzCache = new Map(); // path → { etag, buf }

async function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = normalize(join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC)) return send(res, 403, 'Forbidden');

  let st;
  try {
    st = await stat(file);
    if (st.isDirectory()) return serveStatic(req, res, rel + '/');
  } catch {
    return send(res, 404, 'Not found');
  }

  const ext = extname(file).toLowerCase();
  const etag = `W/"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`;
  const headers = {
    'Content-Type': TYPES[ext] || 'application/octet-stream',
    ETag: etag,
    // 앱은 서비스워커가 캐시하므로, 서버는 매번 ETag 로 확인만 하게 한다
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  };
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, headers);
    return res.end();
  }

  if (COMPRESSIBLE.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    let hit = gzCache.get(file);
    if (!hit || hit.etag !== etag) {
      hit = { etag, buf: gzipSync(await readFile(file), { level: 6 }) };
      gzCache.set(file, hit);
    }
    res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', 'Content-Length': hit.buf.length, Vary: 'Accept-Encoding' });
    return res.end(req.method === 'HEAD' ? undefined : hit.buf);
  }
  res.writeHead(200, { ...headers, 'Content-Length': st.size });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).pipe(res);
}

function send(res, code, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
}

const json = (res, code, obj) => send(res, code, JSON.stringify(obj), 'application/json; charset=utf-8');

// ── 라우팅 ─────────────────────────────────────────

const server = http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://x');

    if (pathname === '/api/status') {
      return json(res, 200, {
        running: !!job.running,
        lastRun: job.lastRun,
        lastOk: job.lastOk,
        lastError: job.lastError,
        nextRun: job.nextRun,
        intervalMin: INTERVAL_MIN,
      });
    }

    // 앱의 새로고침 버튼: 마지막 수집 후 2분이 지났을 때만 바로 다시 수집
    if (pathname === '/api/refresh' && req.method === 'POST') {
      if (Date.now() - job.lastRun > 2 * 60 * 1000) await runCollect('manual');
      else if (job.running) await job.running;
      return json(res, 200, { ok: !job.lastError, lastOk: job.lastOk });
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    return await serveStatic(req, res, pathname);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 500, 'Server error');
    else res.end();
  }
});

server.listen(PORT, HOST, async () => {
  console.log(`\n  자본시장 타임라인 서버가 시작되었습니다 (수집 주기 ${INTERVAL_MIN}분)\n`);
  console.log(`  이 PC에서:   http://localhost:${PORT}`);
  for (const list of Object.values(networkInterfaces())) {
    for (const ni of list || []) {
      if (ni.family !== 'IPv4' || ni.internal) continue;
      const lan = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ni.address);
      console.log(`  ${lan ? '휴대폰에서:' : '공인 IP:   '}  http://${ni.address}:${PORT}   ${lan ? '(같은 Wi-Fi)' : '(방화벽에서 허용하면 외부에서도 접속됨)'}`);
    }
  }
  console.log('');

  // 직전 결과가 수집 주기보다 오래됐으면 바로 수집
  let fresh = false;
  try {
    fresh = Date.now() - (await stat(PATHS.output)).mtimeMs < STEP;
  } catch {}
  if (!fresh) await runCollect('startup');
  else console.log('  직전 수집 결과가 최신이라 다음 정각 주기에 수집합니다.');
  scheduleNext();
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1000).unref();
  });
}
