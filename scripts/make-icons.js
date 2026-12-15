// 앱 아이콘(SVG + PNG) 생성 — 외부 라이브러리 없이 직접 래스터화
//   node scripts/make-icons.js
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
mkdirSync(OUT, { recursive: true });

const BG = [47, 111, 237];
const BG2 = [24, 72, 190];

// 64×64 좌표계의 도형 (타임라인 선 + 점 3개 + 기사 막대 3개)
const SHAPES = [
  { kind: 'rrect', x: 17, y: 15, w: 2, h: 34, r: 1, a: 0.45 },
  { kind: 'circle', cx: 18, cy: 20, r: 3.6, a: 1 },
  { kind: 'circle', cx: 18, cy: 32, r: 3.6, a: 1 },
  { kind: 'circle', cx: 18, cy: 44, r: 3.6, a: 1 },
  { kind: 'rrect', x: 26, y: 17.5, w: 24, h: 5, r: 2.5, a: 1 },
  { kind: 'rrect', x: 26, y: 29.5, w: 17, h: 5, r: 2.5, a: 0.85 },
  { kind: 'rrect', x: 26, y: 41.5, w: 21, h: 5, r: 2.5, a: 0.7 },
];

function inRRect(x, y, rx, ry, rw, rh, r) {
  if (x < rx || x > rx + rw || y < ry || y > ry + rh) return false;
  const cx = Math.max(rx + r, Math.min(x, rx + rw - r));
  const cy = Math.max(ry + r, Math.min(y, ry + rh - r));
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

function render(size, { rounded = true, scale = 1 } = {}) {
  const px = Buffer.alloc(size * size * 4);
  const SS = 4;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sj = 0; sj < SS; sj++) {
        for (let si = 0; si < SS; si++) {
          const u = ((i + (si + 0.5) / SS) / size) * 64;
          const v = ((j + (sj + 0.5) / SS) / size) * 64;
          if (rounded && !inRRect(u, v, 0, 0, 64, 64, 14)) continue;
          const t = (u + v) / 128; // 대각선 그라디언트
          let cr = BG[0] + (BG2[0] - BG[0]) * t, cg = BG[1] + (BG2[1] - BG[1]) * t, cb = BG[2] + (BG2[2] - BG[2]) * t;
          const x = 32 + (u - 32) / scale, y = 32 + (v - 32) / scale;
          for (const s of SHAPES) {
            const hit = s.kind === 'circle' ? (x - s.cx) ** 2 + (y - s.cy) ** 2 <= s.r * s.r : inRRect(x, y, s.x, s.y, s.w, s.h, s.r);
            if (hit) {
              cr += (255 - cr) * s.a; cg += (255 - cg) * s.a; cb += (255 - cb) * s.a;
            }
          }
          r += cr; g += cg; b += cb; a += 1;
        }
      }
      const o = (j * size + i) * 4;
      const n = SS * SS;
      if (a) {
        px[o] = Math.round(r / a); px[o + 1] = Math.round(g / a); px[o + 2] = Math.round(b / a);
      }
      px[o + 3] = Math.round((a / n) * 255);
    }
  }
  return png(size, size, px);
}

// ── 최소 PNG 인코더 ──
const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(buf) {
  let c = -1;
  for (const byte of buf) c = CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const svgShapes = SHAPES.map((s) =>
  s.kind === 'circle'
    ? `<circle cx="${s.cx}" cy="${s.cy}" r="${s.r}" fill="#fff" fill-opacity="${s.a}"/>`
    : `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="${s.r}" fill="#fff" fill-opacity="${s.a}"/>`,
).join('');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="rgb(${BG})"/><stop offset="1" stop-color="rgb(${BG2})"/></linearGradient></defs><rect width="64" height="64" rx="14" fill="url(#g)"/>${svgShapes}</svg>\n`;

writeFileSync(join(OUT, 'icon.svg'), svg);
writeFileSync(join(OUT, 'icon-192.png'), render(192));
writeFileSync(join(OUT, 'icon-512.png'), render(512));
writeFileSync(join(OUT, 'icon-maskable-512.png'), render(512, { rounded: false, scale: 0.78 }));
writeFileSync(join(OUT, 'apple-touch-icon.png'), render(180, { rounded: false, scale: 0.9 }));
console.log('아이콘 생성 완료:', OUT);
