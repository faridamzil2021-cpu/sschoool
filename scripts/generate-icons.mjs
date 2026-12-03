import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

// CRC32 lookup for valid PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePngRgba(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter type 0
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  const t = lenSq > 1e-8 ? Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq)) : 0;
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Renders the Snake: The School emblem at any square pixel resolution:
 * deep obsidian backdrop, crimson blood-moon glow, coiled golden-amber serpent silhouette,
 * glowing amber eye, and crimson forked tongue.
 */
function renderEmblemRgba(size, transparentOuter = false) {
  const buf = Buffer.alloc(size * size * 4);

  // Sample serpent spine points in normalized [-1, 1] coordinates
  const spine = [];
  const steps = 42;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = -0.58 + t * 1.12;
    const y = Math.sin(t * Math.PI * 2.1 - 0.5) * 0.24 - t * 0.08 + 0.08;
    const radius = 0.042 + smoothstep(0.0, 0.35, t) * 0.045 + smoothstep(0.75, 0.96, t) * 0.032 - smoothstep(0.95, 1.0, t) * 0.02;
    spine.push({ x, y, radius });
  }

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const nx = ((px + 0.5) / size) * 2 - 1;
      const ny = ((py + 0.5) / size) * 2 - 1;
      const r = Math.hypot(nx, ny);

      let alpha = 255;
      if (transparentOuter) {
        alpha = Math.round((1 - smoothstep(0.86, 0.96, r)) * 255);
      }

      // Base obsidian-slate gradient + crimson blood-moon halo
      const moonR = Math.hypot(nx - 0.05, ny + 0.08);
      const bloodHalo = Math.exp(-Math.pow((moonR - 0.52) / 0.16, 2)) * 0.55;
      const innerMoon = (1 - smoothstep(0.32, 0.58, moonR)) * 0.26;
      const vignette = 1 - smoothstep(0.45, 1.15, r) * 0.55;

      let cr = (8 + bloodHalo * 135 + innerMoon * 95) * vignette;
      let cg = (10 + bloodHalo * 16 + innerMoon * 12) * vignette;
      let cb = (14 + bloodHalo * 20 + innerMoon * 16) * vignette;

      // Subtle dark metallic border ring
      const borderMask = Math.exp(-Math.pow((r - 0.84) / 0.025, 2));
      cr = cr * (1 - borderMask * 0.45) + 120 * borderMask * 0.45;
      cg = cg * (1 - borderMask * 0.45) + 32 * borderMask * 0.45;
      cb = cb * (1 - borderMask * 0.45) + 28 * borderMask * 0.45;

      // Serpent coiled body distance
      let minSeg = Infinity;
      let bestT = 0;
      for (let i = 0; i < spine.length - 1; i++) {
        const a = spine[i];
        const b = spine[i + 1];
        const d = distToSegment(nx, ny, a.x, a.y, b.x, b.y) - (a.radius + b.radius) * 0.5;
        if (d < minSeg) {
          minSeg = d;
          bestT = i / spine.length;
        }
      }

      // Serpent head diamond at front (0.54, -0.09)
      const hx = nx - 0.53;
      const hy = ny + 0.09;
      const headDist = Math.hypot(hx * 0.85, hy * 1.25) - 0.115;
      minSeg = Math.min(minSeg, headDist);

      // Forked crimson tongue extending from serpent head
      const tStem = distToSegment(nx, ny, 0.62, -0.09, 0.74, -0.10) - 0.012;
      const tTop = distToSegment(nx, ny, 0.73, -0.10, 0.83, -0.16) - 0.009;
      const tBot = distToSegment(nx, ny, 0.73, -0.10, 0.83, -0.04) - 0.009;
      const tongueDist = Math.min(tStem, tTop, tBot);
      const tongueMask = 1 - smoothstep(-0.006, 0.010, tongueDist);
      if (tongueMask > 0) {
        cr = cr * (1 - tongueMask) + 225 * tongueMask;
        cg = cg * (1 - tongueMask) + 34 * tongueMask;
        cb = cb * (1 - tongueMask) + 38 * tongueMask;
      }

      // Golden-amber scaled serpent fill + rim highlight
      const bodyMask = 1 - smoothstep(-0.012, 0.012, minSeg);
      if (bodyMask > 0) {
        const scalePattern = 0.88 + 0.12 * Math.sin(nx * 44 + ny * 32) * Math.cos(ny * 44);
        const rim = smoothstep(-0.05, -0.004, minSeg);
        const bodyR = (212 + rim * 36) * scalePattern * (0.8 + bestT * 0.25);
        const bodyG = (124 + rim * 48) * scalePattern * (0.8 + bestT * 0.25);
        const bodyB = (22 + rim * 20) * scalePattern;
        cr = cr * (1 - bodyMask) + bodyR * bodyMask;
        cg = cg * (1 - bodyMask) + bodyG * bodyMask;
        cb = cb * (1 - bodyMask) + bodyB * bodyMask;
      }

      // Glowing amber eye in serpent head
      const eyeDist = Math.hypot(nx - 0.56, ny + 0.125);
      const eyeMask = 1 - smoothstep(0.018, 0.032, eyeDist);
      if (eyeMask > 0) {
        cr = cr * (1 - eyeMask) + 255 * eyeMask;
        cg = cg * (1 - eyeMask) + 215 * eyeMask;
        cb = cb * (1 - eyeMask) + 95 * eyeMask;
      }

      const idx = (py * size + px) * 4;
      buf[idx] = Math.max(0, Math.min(255, Math.round(cr)));
      buf[idx + 1] = Math.max(0, Math.min(255, Math.round(cg)));
      buf[idx + 2] = Math.max(0, Math.min(255, Math.round(cb)));
      buf[idx + 3] = alpha;
    }
  }
  return buf;
}

/**
 * Encodes multi-size PNG frames into a standard Windows .ico container.
 */
function encodeIcoFromPngs(frames) {
  const count = frames.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // ICO type
  header.writeUInt16LE(count, 4);

  const entries = [];
  let offset = 6 + count * 16;
  for (const { size, png } of frames) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([header, ...entries, ...frames.map((f) => f.png)]);
}

const buildDir = path.resolve('build');
const androidIconsDir = path.join(buildDir, 'android-icons');
fs.mkdirSync(androidIconsDir, { recursive: true });

// Desktop / Electron icons
const png512 = encodePngRgba(512, 512, renderEmblemRgba(512, false));
fs.writeFileSync(path.join(buildDir, 'icon.png'), png512);

const icoSizes = [16, 32, 48, 256];
const icoFrames = icoSizes.map((sz) => ({
  size: sz,
  png: encodePngRgba(sz, sz, renderEmblemRgba(sz, true)),
}));
fs.writeFileSync(path.join(buildDir, 'icon.ico'), encodeIcoFromPngs(icoFrames));

// Android mipmap launcher sizes
const mipmapSizes = [
  ['mdpi', 48],
  ['hdpi', 72],
  ['xhdpi', 96],
  ['xxhdpi', 144],
  ['xxxhdpi', 192],
  ['foreground', 432],
];
for (const [label, sz] of mipmapSizes) {
  const transparent = label === 'foreground';
  const png = encodePngRgba(sz, sz, renderEmblemRgba(sz, transparent));
  fs.writeFileSync(path.join(androidIconsDir, `${label}.png`), png);
}

console.log('Generated desktop & Android icons in build/ successfully.');
