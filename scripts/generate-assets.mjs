/**
 * generate-assets.mjs
 * Generates solid-color PNG files for Expo app icons and splash screens.
 * Uses only Node.js built-ins: fs, zlib, path.
 *
 * Outputs:
 *   apps/worker-mobile/assets/icon.png   — 1024x1024 lime #c9ff4a
 *   apps/worker-mobile/assets/splash.png — 1284x2778 dark #0b0d0c
 *   apps/business-mobile/assets/icon.png  — 1024x1024 white #ffffff
 *   apps/business-mobile/assets/splash.png — 1284x2778 blue #3158c8
 */
import { createWriteStream, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

// ─── PNG encoder ─────────────────────────────────────────────────────────────

function uint32BE(n) {
  const b = Buffer.allocUnsafe(4);
  b.writeUInt32BE(n, 0);
  return b;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (const byte of buf) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBytes = Buffer.from(type, 'ascii');
  const len = uint32BE(data.length);
  const crcInput = Buffer.concat([typeBytes, data]);
  const crcBytes = uint32BE(crc32(crcInput));
  return Buffer.concat([len, typeBytes, data, crcBytes]);
}

function makePNG(width, height, r, g, b) {
  // PNG signature
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR: width, height, bit depth 8, color type 2 (RGB), compression 0, filter 0, interlace 0
  const ihdrData = Buffer.allocUnsafe(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8;  // bit depth
  ihdrData[9] = 2;  // color type RGB
  ihdrData[10] = 0; // compression
  ihdrData[11] = 0; // filter
  ihdrData[12] = 0; // interlace
  const ihdr = chunk('IHDR', ihdrData);

  // Build raw image data: for each row, prepend filter byte 0 (None)
  // Each pixel is 3 bytes (R, G, B). We build a single row and repeat.
  const rowBytes = Buffer.allocUnsafe(1 + width * 3);
  rowBytes[0] = 0; // filter type None
  for (let x = 0; x < width; x++) {
    rowBytes[1 + x * 3] = r;
    rowBytes[2 + x * 3] = g;
    rowBytes[3 + x * 3] = b;
  }

  // Build full raw data for all rows
  const rawData = Buffer.allocUnsafe(height * rowBytes.length);
  for (let y = 0; y < height; y++) {
    rowBytes.copy(rawData, y * rowBytes.length);
  }

  // Compress with zlib (produces proper zlib-wrapped deflate stream, as PNG requires)
  const idatData = deflateSync(rawData, { level: 6 });
  const idat = chunk('IDAT', idatData);

  const iend = chunk('IEND', Buffer.alloc(0));

  return Buffer.concat([sig, ihdr, idat, iend]);
}

// ─── Asset definitions ────────────────────────────────────────────────────────

const assets = [
  { path: 'apps/worker-mobile/assets/icon.png',    w: 1024, h: 1024, r: 201, g: 255, b: 74  },
  { path: 'apps/worker-mobile/assets/splash.png',  w: 1284, h: 2778, r: 11,  g: 13,  b: 12  },
  { path: 'apps/business-mobile/assets/icon.png',  w: 1024, h: 1024, r: 255, g: 255, b: 255 },
  { path: 'apps/business-mobile/assets/splash.png',w: 1284, h: 2778, r: 49,  g: 88,  b: 200 },
];

for (const { path: relPath, w, h, r, g, b } of assets) {
  const absPath = resolve(root, relPath);
  mkdirSync(dirname(absPath), { recursive: true });
  const png = makePNG(w, h, r, g, b);
  const stream = createWriteStream(absPath);
  stream.write(png);
  stream.end();
  console.log(`Generated ${relPath} (${w}x${h}, rgb(${r},${g},${b}))`);
}

console.log('Done.');
