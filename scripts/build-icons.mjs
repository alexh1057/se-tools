#!/usr/bin/env node
// Generates 192px and 512px PNG home-screen icons for each app, with no external
// dependencies: a themed background plus the app's letter in a 5x7 bitmap font.
// Reads icon spec from each app's app.config.json: { "icon": { "letter": "C",
// "bg": "#1f6feb", "fg": "#ffffff" } }.  Run BEFORE sync-core.mjs so the icons
// are picked up into the precache.

import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APPS = path.join(ROOT, 'apps');

// 5x7 bitmap glyphs (rows top->bottom).
const FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
};

function hexToRgb(h) {
  const n = parseInt(h.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Build an RGB pixel buffer (size x size) for a glyph icon.
function renderIcon(size, letter, bgHex, fgHex) {
  const bg = hexToRgb(bgHex);
  const fg = hexToRgb(fgHex);
  const buf = Buffer.alloc(size * size * 3);
  for (let i = 0; i < size * size; i++) buf.set(bg, i * 3);

  const glyph = FONT[letter] || FONT.C;
  const cols = 5, rows = 7;
  const cell = Math.floor((size * 0.62) / rows); // pixel size per font cell
  const gw = cols * cell, gh = rows * cell;
  const ox = Math.floor((size - gw) / 2), oy = Math.floor((size - gh) / 2);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (glyph[r][c] !== '1') continue;
      for (let y = 0; y < cell; y++) {
        for (let x = 0; x < cell; x++) {
          const px = ox + c * cell + x, py = oy + r * cell + y;
          const idx = (py * size + px) * 3;
          buf.set(fg, idx);
        }
      }
    }
  }
  return buf;
}

// Minimal PNG encoder (RGB, 8-bit, color type 2).
function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (~c) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}
function encodePng(size, rgb) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 2;  // color type RGB
  // 10,11,12 = compression, filter, interlace = 0
  const stride = size * 3;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0; // filter type 0
    rgb.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

async function buildApp(appDir) {
  const name = path.basename(appDir);
  const config = JSON.parse(await fs.readFile(path.join(appDir, 'app.config.json'), 'utf8'));
  const ic = config.icon || { letter: name[0].toUpperCase(), bg: '#1f6feb', fg: '#ffffff' };
  const dir = path.join(appDir, 'icons');
  await fs.mkdir(dir, { recursive: true });
  for (const size of [192, 512]) {
    const png = encodePng(size, renderIcon(size, ic.letter, ic.bg, ic.fg));
    await fs.writeFile(path.join(dir, `icon-${size}.png`), png);
  }
  console.log(`  icons for ${name}: letter ${ic.letter}, bg ${ic.bg}`);
}

async function main() {
  const apps = (await fs.readdir(APPS, { withFileTypes: true })).filter((e) => e.isDirectory());
  for (const app of apps) await buildApp(path.join(APPS, app.name));
  console.log('Icons done.');
}

main().catch((e) => { console.error(e); process.exit(1); });
