/**
 * ThreadVault — Pure Node.js RGBA PNG Icon Generator
 * Zero external dependencies (uses node:zlib + CRC32).
 * Outputs 16, 32, 48, and 128 px PNG icons to extension/icons/.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ICONS_DIR = path.resolve(__dirname, '..', 'extension', 'icons');
const SIZES = [16, 32, 48, 128];

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter type 0
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, min = 0, max = 255) {
  return Math.max(min, Math.min(max, Math.round(v)));
}

function roundedBoxSdf(px, py, halfW, halfH, radius) {
  const qx = Math.abs(px) - halfW + radius;
  const qy = Math.abs(py) - halfH + radius;
  const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return out + inside - radius;
}

function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const half = size / 2;
  const pad = size * 0.04;
  const radius = size * 0.22;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5 - half;
      const py = y + 0.5 - half;
      const dist = roundedBoxSdf(px, py, half - pad, half - pad, radius);
      const idx = (y * size + x) * 4;

      if (dist > 0.7) {
        buf[idx + 3] = 0;
        continue;
      }

      // Smooth anti-aliased edge alpha
      const alpha = dist < -0.7 ? 1 : clamp((0.7 - dist) / 1.4 * 255) / 255;

      // Normalized coords [-1, 1]
      const nx = px / half;
      const ny = py / half;

      // Base obsidian gradient
      let r = 14 + (1 - (ny + 1) / 2) * 14;
      let g = 16 + (1 - (ny + 1) / 2) * 16;
      let b = 22 + (1 - (ny + 1) / 2) * 20;

      // Warm amber subtle top glow
      const glowDist = Math.hypot(nx - 0.1, ny + 0.55);
      const glow = Math.max(0, 1 - glowDist / 1.25) * 0.28;
      r += glow * 245;
      g += glow * 158;
      b += glow * 11;

      // Crisp border highlight
      if (dist > -size * 0.065) {
        r = r * 0.45 + 245 * 0.55;
        g = g * 0.45 + 158 * 0.55;
        b = b * 0.45 + 11 * 0.55;
      }

      // Geometric "vault / stacked thread" bars inside
      const inBar1 = Math.abs(nx) < 0.48 && ny > -0.44 && ny < -0.22;
      const inBar2 = nx > -0.48 && nx < 0.30 && ny > -0.10 && ny < 0.12;
      const inBar3 = nx > -0.48 && nx < 0.12 && ny > 0.24 && ny < 0.44;
      const inAccentDot = Math.hypot(nx - 0.34, ny - 0.34) < 0.13;

      if (inBar1) {
        r = 251; g = 191; b = 36; // #fbbf24
      } else if (inBar2) {
        r = 244; g = 244; b = 245; // #f4f4f5
      } else if (inBar3) {
        r = 161; g = 161; b = 170; // #a1a1aa
      } else if (inAccentDot) {
        r = 16; g = 185; b = 129; // #10b981
      }

      buf[idx] = clamp(r);
      buf[idx + 1] = clamp(g);
      buf[idx + 2] = clamp(b);
      buf[idx + 3] = clamp(alpha * 255);
    }
  }

  return encodePng(size, size, buf);
}

fs.mkdirSync(ICONS_DIR, { recursive: true });
for (const size of SIZES) {
  const png = renderIcon(size);
  const outPath = path.join(ICONS_DIR, `icon-${size}.png`);
  fs.writeFileSync(outPath, png);
  console.log(`[ThreadVault icons] Generated icon-${size}.png (${png.length} bytes)`);
}
