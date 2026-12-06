import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { writeBinary } from './fs-utf8.mjs';

// Precomputed CRC32 table for valid PNG chunk checksums
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(typeStr, dataBuf) {
  const typeBuf = Buffer.from(typeStr, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(dataBuf.length, 0);
  const crcInput = Buffer.concat([typeBuf, dataBuf]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, dataBuf, crcBuf]);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Signed distance to a rounded rectangle centered at (0,0) with half-extents (hx, hy) and corner radius r
function sdRoundedBox(px, py, hx, hy, r) {
  const qx = Math.abs(px) - hx + r;
  const qy = Math.abs(py) - hy + r;
  const outDist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inDist = Math.min(Math.max(qx, qy), 0);
  return outDist + inDist - r;
}

// Signed distance to a line segment AB with thickness radius
function sdCapsule(px, py, ax, ay, bx, by, radius) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay), 0, 1);
  return Math.hypot(pax - bax * h, pay - bay * h) - radius;
}

/**
 * Evaluates normalized pixel color (u, v in [-1, 1]) for StrikingScout emblem:
 * Deep obsidian-navy rounded squircle shield + bold geometric crimson-amber boxing glove / "S" strike mark.
 */
function sampleLogoPixel(u, v, aaWidth) {
  // Outer rounded shield
  const dShield = sdRoundedBox(u, v, 0.88, 0.88, 0.22);
  const shieldAlpha = 1 - smoothstep(-aaWidth, aaWidth, dShield);
  if (shieldAlpha <= 0.001) return [0, 0, 0, 0];

  // Subtle dark slate radial gradient background (#0B1120 -> #1E293B)
  const rad = clamp(Math.hypot(u + 0.25, v + 0.25) / 1.4, 0, 1);
  let r = Math.round(22 - rad * 11);
  let g = Math.round(32 - rad * 15);
  let b = Math.round(52 - rad * 22);

  // Subtle inner rim border
  const dBorder = Math.abs(dShield + 0.055) - 0.012;
  const borderMix = (1 - smoothstep(-aaWidth, aaWidth, dBorder)) * 0.28;
  r = Math.round(r * (1 - borderMix) + 225 * borderMix);
  g = Math.round(g * (1 - borderMix) + 29 * borderMix);
  b = Math.round(b * (1 - borderMix) + 72 * borderMix);

  // Stylized geometric "S" / Striking Glove silhouette built from crisp capsules
  const strokeR = 0.115;
  const s1 = sdCapsule(u, v, 0.28, -0.44, -0.18, -0.44, strokeR);
  const s2 = sdCapsule(u, v, -0.18, -0.44, -0.32, -0.14, strokeR);
  const s3 = sdCapsule(u, v, -0.32, -0.14, 0.30, 0.12, strokeR);
  const s4 = sdCapsule(u, v, 0.30, 0.12, 0.18, 0.44, strokeR);
  const s5 = sdCapsule(u, v, 0.18, 0.44, -0.28, 0.44, strokeR);
  const dMark = Math.min(s1, s2, s3, s4, s5);

  const markMix = 1 - smoothstep(-aaWidth, aaWidth, dMark);
  if (markMix > 0) {
    // Fiery crimson (#E11D48) top-to-bottom into vibrant amber-red (#F97316)
    const grad = clamp((v + 0.55) / 1.1, 0, 1);
    const mr = Math.round(225 + (249 - 225) * grad);
    const mg = Math.round(29 + (115 - 29) * grad);
    const mb = Math.round(72 + (22 - 72) * grad);
    r = Math.round(r * (1 - markMix) + mr * markMix);
    g = Math.round(g * (1 - markMix) + mg * markMix);
    b = Math.round(b * (1 - markMix) + mb * markMix);
  }

  // Crisp white accent spark dot in top-right corner of the mark
  const dDot = Math.hypot(u - 0.42, v + 0.44) - 0.068;
  const dotMix = 1 - smoothstep(-aaWidth, aaWidth, dDot);
  if (dotMix > 0) {
    r = Math.round(r * (1 - dotMix) + 248 * dotMix);
    g = Math.round(g * (1 - dotMix) + 250 * dotMix);
    b = Math.round(b * (1 - dotMix) + 252 * dotMix);
  }

  return [r, g, b, Math.round(shieldAlpha * 255)];
}

export function renderLogoRgba(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const aaWidth = 2.2 / size;
  for (let y = 0; y < size; y++) {
    const v = ((y + 0.5) / size) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size) * 2 - 1;
      const [r, g, b, a] = sampleLogoPixel(u, v, aaWidth);
      const idx = (y * size + x) * 4;
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = a;
    }
  }
  return rgba;
}

/**
 * Renders a 100% opaque (`alpha = 255` everywhere) square avatar composited over `#0B1120`
 * for affiliate network profiles (Impact, Awin, Superfiliate, Shopify Collabs).
 */
export function renderOpaqueAvatarRgba(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const aaWidth = 2.2 / size;
  const bgR = 11;
  const bgG = 17;
  const bgB = 32;
  for (let y = 0; y < size; y++) {
    const v = ((y + 0.5) / size) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size) * 2 - 1;
      const [r, g, b, a] = sampleLogoPixel(u, v, aaWidth);
      const mix = a / 255;
      const idx = (y * size + x) * 4;
      rgba[idx] = Math.round(bgR * (1 - mix) + r * mix);
      rgba[idx + 1] = Math.round(bgG * (1 - mix) + g * mix);
      rgba[idx + 2] = Math.round(bgB * (1 - mix) + b * mix);
      rgba[idx + 3] = 255;
    }
  }
  return rgba;
}

export function encodePngRgba(width, height, rgbaBuf) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  // Raw scanlines with filter byte 0 per row
  const stride = width * 4;
  const rawScanlines = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    rawScanlines[rowStart] = 0;
    rgbaBuf.copy(rawScanlines, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(rawScanlines, { level: 9 });
  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0))
  ]);
}

/**
 * Encodes a valid 32x32 32-bit BGRA BMP DIB inside a standard `.ico` container.
 */
export function encodeFaviconIco32(rgba32) {
  const width = 32;
  const height = 32;
  const xorSize = width * height * 4;
  const andRowBytes = 4; // 32 bits = 4 bytes per row
  const andSize = andRowBytes * height;
  const bmpHeaderSize = 40;
  const imageByteSize = bmpHeaderSize + xorSize + andSize;

  const icoHeader = Buffer.alloc(6);
  icoHeader.writeUInt16LE(0, 0); // Reserved
  icoHeader.writeUInt16LE(1, 2); // Type 1 = ICO
  icoHeader.writeUInt16LE(1, 4); // 1 image

  const dirEntry = Buffer.alloc(16);
  dirEntry[0] = width;
  dirEntry[1] = height;
  dirEntry[2] = 0;
  dirEntry[3] = 0;
  dirEntry.writeUInt16LE(1, 4); // Color planes
  dirEntry.writeUInt16LE(32, 6); // 32 bpp
  dirEntry.writeUInt32LE(imageByteSize, 8);
  dirEntry.writeUInt32LE(6 + 16, 12); // Offset = 22

  const dibHeader = Buffer.alloc(bmpHeaderSize);
  dibHeader.writeUInt32LE(bmpHeaderSize, 0);
  dibHeader.writeInt32LE(width, 4);
  dibHeader.writeInt32LE(height * 2, 8); // Combined height of XOR + AND masks
  dibHeader.writeUInt16LE(1, 12);
  dibHeader.writeUInt16LE(32, 14);
  dibHeader.writeUInt32LE(0, 16); // BI_RGB
  dibHeader.writeUInt32LE(xorSize + andSize, 20);

  // Bottom-up BGRA pixel data
  const xorMask = Buffer.alloc(xorSize);
  const andMask = Buffer.alloc(andSize, 0);
  for (let y = 0; y < height; y++) {
    const srcY = height - 1 - y;
    for (let x = 0; x < width; x++) {
      const sIdx = (srcY * width + x) * 4;
      const dIdx = (y * width + x) * 4;
      xorMask[dIdx] = rgba32[sIdx + 2]; // B
      xorMask[dIdx + 1] = rgba32[sIdx + 1]; // G
      xorMask[dIdx + 2] = rgba32[sIdx]; // R
      xorMask[dIdx + 3] = rgba32[sIdx + 3]; // A
    }
  }

  return Buffer.concat([icoHeader, dirEntry, dibHeader, xorMask, andMask]);
}

/**
 * Generates `logo.png` (512x512), `avatar-512.png` (512x512 opaque), and `favicon.ico` (32x32) into `outDir`.
 */
export function generateBrandIcons(outDir) {
  const rgba512 = renderLogoRgba(512);
  const logoPng = encodePngRgba(512, 512, rgba512);
  writeBinary(path.join(outDir, 'logo.png'), logoPng);

  const avatarRgba512 = renderOpaqueAvatarRgba(512);
  const avatarPng = encodePngRgba(512, 512, avatarRgba512);
  writeBinary(path.join(outDir, 'avatar-512.png'), avatarPng);

  const siteRootCandidate = path.resolve(outDir, '..');
  const parentProjectDir = path.resolve(siteRootCandidate, '..');
  if (fs.existsSync(path.join(siteRootCandidate, 'site.config.json')) && fs.existsSync(parentProjectDir)) {
    writeBinary(path.join(parentProjectDir, 'strikingscout-avatar-512.png'), avatarPng);
  }

  const rgba32 = renderLogoRgba(32);
  const faviconIco = encodeFaviconIco32(rgba32);
  writeBinary(path.join(outDir, 'favicon.ico'), faviconIco);
}
