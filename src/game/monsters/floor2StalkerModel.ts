import * as THREE from 'three';
import { GraphicsQuality } from '../types';

export type StalkerAnimState = 'patrol' | 'inspect' | 'investigate' | 'chase' | 'attack';

function makeRng(seedStart: number): () => number {
  let s = seedStart >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Generates a linear tangent-space NormalMap DataTexture from a 2D grayscale height canvas
 * using a 3x3 Sobel filter so wrinkles, veins, pores, lesions, and cloth weave react crisply
 * to dynamic school lighting and the player's flashlight.
 */
function heightCanvasToNormalMap(
  heightCanvas: HTMLCanvasElement,
  strength = 2.6,
  wrapX = true
): THREE.DataTexture | null {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const ctx = heightCanvas.getContext('2d');
  if (!ctx) return null;
  const src = ctx.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h * 4);

  const sample = (x: number, y: number): number => {
    const sx = wrapX ? ((x % w) + w) % w : Math.max(0, Math.min(w - 1, x));
    const sy = Math.max(0, Math.min(h - 1, y));
    return src[(sy * w + sx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = dY * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      out[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  tex.wrapS = wrapX ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

interface SkinPbrMaps {
  map: THREE.CanvasTexture | null;
  normalMap: THREE.DataTexture | null;
  roughnessMap: THREE.CanvasTexture | null;
  clearcoatMap: THREE.CanvasTexture | null;
}

/**
 * Generates unified high-detail PBR skin maps for the continuous skinned body mesh.
 * UV layout matches the continuous body atlas:
 *   v in [0.58 .. 1.00]: Torso / Hump / Neck / Head (with face centered at u = 0.5, v ~ 0.83)
 *   v in [0.28 .. 0.56]: Arms & Forearms -> Blood-soaked Hands/Claws
 *   v in [0.00 .. 0.26]: Thighs -> Blood-splattered Shins -> Bare Bloody Feet
 */
function createUnifiedSkinPbrMaps(): SkinPbrMaps {
  if (typeof document === 'undefined') {
    return { map: null, normalMap: null, roughnessMap: null, clearcoatMap: null };
  }
  const w = 1024;
  const h = 1024;

  const albedoC = document.createElement('canvas');
  albedoC.width = w;
  albedoC.height = h;
  const ctx = albedoC.getContext('2d');

  const heightC = document.createElement('canvas');
  heightC.width = w;
  heightC.height = h;
  const hCtx = heightC.getContext('2d');

  const roughC = document.createElement('canvas');
  roughC.width = w;
  roughC.height = h;
  const rCtx = roughC.getContext('2d');

  const coatC = document.createElement('canvas');
  coatC.width = w;
  coatC.height = h;
  const cCtx = coatC.getContext('2d');

  if (!ctx || !hCtx || !rCtx || !cCtx) {
    return { map: null, normalMap: null, roughnessMap: null, clearcoatMap: null };
  }

  const rng = makeRng(904117);

  // Canvas Y = (1 - v) * h
  //   y in [0 .. 430]   -> v in [0.58 .. 1.00] : Head (y 0..240) + Neck & Torso/Hump (y 240..430)
  //   y in [450 .. 737] -> v in [0.28 .. 0.56] : Arms (proximal at y=450 -> wrist/claw at y=737)
  //   y in [757 .. 1024]-> v in [0.00 .. 0.26] : Legs (thigh at y=757 -> ankle/foot at y=1024)

  // Base necrotic flesh gradient
  ctx.fillStyle = '#8b7e71';
  ctx.fillRect(0, 0, w, h);

  // Head/scalp sickly olive-grey tint in upper head band (y 0..210)
  const headGrad = ctx.createLinearGradient(0, 0, 0, 240);
  headGrad.addColorStop(0.0, '#727865');
  headGrad.addColorStop(0.55, '#7e816e');
  headGrad.addColorStop(0.85, '#75685d');
  headGrad.addColorStop(1.0, '#85776a');
  ctx.fillStyle = headGrad;
  ctx.fillRect(0, 0, w, 245);

  hCtx.fillStyle = 'rgb(128,128,128)';
  hCtx.fillRect(0, 0, w, h);

  rCtx.fillStyle = 'rgb(198,198,198)'; // ~0.78 natural matte skin roughness
  rCtx.fillRect(0, 0, w, h);

  cCtx.fillStyle = 'rgb(18,18,18)'; // subtle skin oil, boosted to 235+ on wet blood
  cCtx.fillRect(0, 0, w, h);

  // Organic skin mottling, lividity bruises, pores & muscle striations across entire body
  for (let i = 0; i < 1800; i++) {
    const px = rng() * w;
    const py = rng() * h;
    const rx = 4 + rng() * 24;
    const ry = 3 + rng() * 18;
    const p = rng();
    ctx.fillStyle =
      p < 0.35
        ? `rgba(68, 56, 54, ${0.06 + rng() * 0.11})`
        : p < 0.72
        ? `rgba(116, 108, 92, ${0.06 + rng() * 0.11})`
        : `rgba(82, 86, 72, ${0.06 + rng() * 0.10})`;
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();

    // Micro skin grain height
    const hv = p < 0.5 ? 112 : 144;
    hCtx.fillStyle = `rgba(${hv},${hv},${hv},0.16)`;
    hCtx.beginPath();
    hCtx.ellipse(px, py, rx * 0.4, ry * 0.4, 0, 0, Math.PI * 2);
    hCtx.fill();
  }

  // Fine skin pores & subcutaneous branching veins
  for (let i = 0; i < 4200; i++) {
    const px = rng() * w;
    const py = rng() * h;
    const r = 0.8 + rng() * 1.6;
    hCtx.fillStyle = rng() < 0.5 ? 'rgba(92,92,92,0.22)' : 'rgba(154,154,154,0.18)';
    hCtx.fillRect(px, py, r, r);
  }
  ctx.strokeStyle = 'rgba(48, 54, 58, 0.25)';
  for (let v = 0; v < 95; v++) {
    let vx = rng() * w;
    let vy = rng() * h;
    ctx.lineWidth = 0.8 + rng() * 1.4;
    ctx.beginPath();
    ctx.moveTo(vx, vy);
    for (let s = 0; s < 6; s++) {
      vx += (rng() - 0.5) * 28;
      vy += (rng() - 0.25) * 22;
      ctx.lineTo(vx, vy);
    }
    ctx.stroke();
  }

  // -------------------------------------------------------------------------
  // HEAD & FACE DETAILS (v in [0.76 .. 1.00] => canvas y in [0 .. 245])
  // Face front (+Z) corresponds to u = 0.5 => x = 512!
  // -------------------------------------------------------------------------
  // Matted receding reddish-brown scalp hair patches on sides & back of skull
  const paintScalpHair = (cx: number, cy: number, rx: number, ry: number, count: number) => {
    for (let i = 0; i < count; i++) {
      const ang = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng());
      const sx = cx + Math.cos(ang) * rx * rad;
      const sy = cy + Math.sin(ang) * ry * rad;
      const len = 14 + rng() * 32;
      const dir = Math.PI * 0.5 + (rng() - 0.5) * 0.75;
      const tone = rng();
      ctx.strokeStyle =
        tone < 0.45
          ? 'rgba(74, 30, 18, 0.82)'
          : tone < 0.8
          ? 'rgba(102, 46, 26, 0.74)'
          : 'rgba(42, 18, 12, 0.88)';
      ctx.lineWidth = 2.0 + rng() * 2.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(dir) * len, sy + Math.sin(dir) * len);
      ctx.stroke();

      hCtx.strokeStyle = 'rgba(205,205,205,0.45)';
      hCtx.lineWidth = 2.2;
      hCtx.beginPath();
      hCtx.moveTo(sx, sy);
      hCtx.lineTo(sx + Math.cos(dir) * len, sy + Math.sin(dir) * len);
      hCtx.stroke();

      rCtx.strokeStyle = 'rgba(225,225,225,0.55)';
      rCtx.lineWidth = 3;
      rCtx.beginPath();
      rCtx.moveTo(sx, sy);
      rCtx.lineTo(sx + Math.cos(dir) * len, sy + Math.sin(dir) * len);
      rCtx.stroke();
    }
  };
  paintScalpHair(115, 118, 145, 78, 360);
  paintScalpHair(909, 118, 145, 78, 360);
  paintScalpHair(305, 108, 65, 52, 180);
  paintScalpHair(719, 108, 65, 52, 180);

  // Deep furrowed brow wrinkles across olive-grey forehead (x ~ 410..614, y ~ 78..118)
  for (let row = 0; row < 4; row++) {
    const wy = 82 + row * 9;
    ctx.strokeStyle = 'rgba(32, 30, 26, 0.58)';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(418, wy + 5);
    ctx.quadraticCurveTo(512, wy - 6, 606, wy + 5);
    ctx.stroke();

    hCtx.strokeStyle = 'rgba(42,42,42,0.85)';
    hCtx.lineWidth = 3.8;
    hCtx.beginPath();
    hCtx.moveTo(418, wy + 5);
    hCtx.quadraticCurveTo(512, wy - 6, 606, wy + 5);
    hCtx.stroke();
  }

  // Deep sunken blackened orbital shadow (x = 456 & 568, y = 128)
  for (const ex of [456, 568]) {
    const g = ctx.createRadialGradient(ex, 128, 8, ex, 128, 42);
    g.addColorStop(0.0, '#070506');
    g.addColorStop(0.55, 'rgba(24, 15, 15, 0.85)');
    g.addColorStop(1.0, 'rgba(84, 72, 65, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(ex, 128, 38, 25, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Scarred nose bridge + dark flared nostrils (x = 512, y = 144..160)
  ctx.fillStyle = 'rgba(92, 54, 48, 0.45)';
  ctx.beginPath();
  ctx.ellipse(512, 148, 20, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#120708';
  ctx.beginPath();
  ctx.ellipse(498, 158, 7, 4.5, -0.2, 0, Math.PI * 2);
  ctx.ellipse(526, 158, 7, 4.5, 0.2, 0, Math.PI * 2);
  ctx.fill();

  // Wide torn bloody mouth cavity, split cheeks & bloodied jaw/chin/throat (x ~ 410..614, y ~ 166..242)
  const mouthGore = ctx.createRadialGradient(512, 194, 24, 512, 202, 118);
  mouthGore.addColorStop(0.0, '#270204');
  mouthGore.addColorStop(0.45, '#59070c');
  mouthGore.addColorStop(0.78, '#3f070a');
  mouthGore.addColorStop(1.0, 'rgba(62, 14, 14, 0)');
  ctx.fillStyle = mouthGore;
  ctx.beginPath();
  ctx.ellipse(512, 198, 96, 54, 0, 0, Math.PI * 2);
  ctx.fill();

  // Torn cheek splits extending back toward jaw corners
  for (const dir of [-1, 1]) {
    ctx.strokeStyle = '#310204';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(512 + dir * 56, 178);
    ctx.quadraticCurveTo(512 + dir * 82, 186, 512 + dir * 98, 180);
    ctx.stroke();

    hCtx.strokeStyle = 'rgba(40,40,40,0.8)';
    hCtx.lineWidth = 6;
    hCtx.beginPath();
    hCtx.moveTo(512 + dir * 56, 178);
    hCtx.quadraticCurveTo(512 + dir * 82, 186, 512 + dir * 98, 180);
    hCtx.stroke();
  }

  // Wet blood drips down jaw & front neck -> glossy roughness + clearcoat
  for (let d = 0; d < 75; d++) {
    const dx = 418 + rng() * 188;
    const dy = 172 + rng() * 72;
    const rad = 5 + rng() * 16;
    ctx.fillStyle = rng() < 0.5 ? 'rgba(92, 6, 10, 0.72)' : 'rgba(50, 3, 6, 0.80)';
    ctx.beginPath();
    ctx.ellipse(dx, dy, rad * 0.6, rad * 1.25, 0, 0, Math.PI * 2);
    ctx.fill();

    rCtx.fillStyle = 'rgba(46, 46, 46, 0.88)';
    rCtx.beginPath();
    rCtx.ellipse(dx, dy, rad * 0.7, rad * 1.35, 0, 0, Math.PI * 2);
    rCtx.fill();

    cCtx.fillStyle = 'rgba(235, 235, 235, 0.90)';
    cCtx.beginPath();
    cCtx.ellipse(dx, dy, rad * 0.7, rad * 1.35, 0, 0, Math.PI * 2);
    cCtx.fill();
  }

  // -------------------------------------------------------------------------
  // LEFT FOREARM OPEN WOUND & ARM BLOOD GRADIENT (y in [450 .. 737])
  // -------------------------------------------------------------------------
  const armBloodGrad = ctx.createLinearGradient(0, 450, 0, 737);
  armBloodGrad.addColorStop(0.0, 'rgba(139, 126, 113, 0)');
  armBloodGrad.addColorStop(0.45, 'rgba(110, 42, 34, 0.18)');
  armBloodGrad.addColorStop(0.68, 'rgba(84, 10, 14, 0.78)');
  armBloodGrad.addColorStop(0.82, 'rgba(54, 4, 7, 0.94)');
  armBloodGrad.addColorStop(1.0, 'rgba(38, 3, 5, 0.98)');
  ctx.fillStyle = armBloodGrad;
  ctx.fillRect(0, 450, w, 288);

  // Distinct raw crimson lesion/scrape on left forearm (u around 0.25..0.75, y ~ 570)
  for (const wx of [256, 768]) {
    const lesion = ctx.createRadialGradient(wx, 578, 4, wx, 578, 28);
    lesion.addColorStop(0.0, 'rgba(98, 12, 14, 0.85)');
    lesion.addColorStop(0.6, 'rgba(128, 26, 22, 0.55)');
    lesion.addColorStop(1.0, 'rgba(120, 60, 50, 0)');
    ctx.fillStyle = lesion;
    ctx.beginPath();
    ctx.ellipse(wx, 578, 24, 34, 0.2, 0, Math.PI * 2);
    ctx.fill();
    rCtx.fillStyle = 'rgba(60,60,60,0.75)';
    rCtx.beginPath();
    rCtx.ellipse(wx, 578, 20, 30, 0.2, 0, Math.PI * 2);
    rCtx.fill();
    cCtx.fillStyle = 'rgba(210,210,210,0.85)';
    cCtx.beginPath();
    cCtx.ellipse(wx, 578, 20, 30, 0.2, 0, Math.PI * 2);
    cCtx.fill();
  }

  // Wet arm blood roughness & clearcoat from wrist down onto clawed hands
  const armWetGrad = rCtx.createLinearGradient(0, 450, 0, 737);
  armWetGrad.addColorStop(0.0, 'rgba(198,198,198,0)');
  armWetGrad.addColorStop(0.55, 'rgba(140,140,140,0.35)');
  armWetGrad.addColorStop(0.75, 'rgba(54,54,54,0.92)');
  armWetGrad.addColorStop(1.0, 'rgba(42,42,42,0.96)');
  rCtx.fillStyle = armWetGrad;
  rCtx.fillRect(0, 450, w, 288);

  const armCoatGrad = cCtx.createLinearGradient(0, 450, 0, 737);
  armCoatGrad.addColorStop(0.0, 'rgba(20,20,20,0)');
  armCoatGrad.addColorStop(0.58, 'rgba(90,90,90,0.4)');
  armCoatGrad.addColorStop(0.76, 'rgba(235,235,235,0.92)');
  armCoatGrad.addColorStop(1.0, 'rgba(245,245,245,0.96)');
  cCtx.fillStyle = armCoatGrad;
  cCtx.fillRect(0, 450, w, 288);

  // Upward splatter streaks along mid-forearm boundary
  for (let s = 0; s < 160; s++) {
    const sx = rng() * w;
    const sy = 560 + rng() * 95;
    const len = 16 + rng() * 44;
    const rad = 2 + rng() * 7;
    ctx.fillStyle = rng() < 0.5 ? 'rgba(58, 4, 7, 0.72)' : 'rgba(108, 10, 14, 0.65)';
    ctx.beginPath();
    ctx.ellipse(sx, sy, rad, len * 0.5, (rng() - 0.5) * 0.2, 0, Math.PI * 2);
    ctx.fill();
    cCtx.fillStyle = 'rgba(220,220,220,0.75)';
    cCtx.beginPath();
    cCtx.ellipse(sx, sy, rad, len * 0.5, 0, 0, Math.PI * 2);
    cCtx.fill();
  }

  // -------------------------------------------------------------------------
  // LEGS & BARE FEET BLOOD GRADIENT (y in [757 .. 1024])
  // -------------------------------------------------------------------------
  const legBloodGrad = ctx.createLinearGradient(0, 757, 0, 1024);
  legBloodGrad.addColorStop(0.0, 'rgba(130, 118, 108, 0)');
  legBloodGrad.addColorStop(0.45, 'rgba(90, 45, 42, 0.24)');
  legBloodGrad.addColorStop(0.72, 'rgba(68, 12, 14, 0.78)');
  legBloodGrad.addColorStop(1.0, 'rgba(38, 4, 6, 0.94)');
  ctx.fillStyle = legBloodGrad;
  ctx.fillRect(0, 757, w, 267);

  const legWetGrad = rCtx.createLinearGradient(0, 757, 0, 1024);
  legWetGrad.addColorStop(0.0, 'rgba(198,198,198,0)');
  legWetGrad.addColorStop(0.65, 'rgba(84,84,84,0.8)');
  legWetGrad.addColorStop(1.0, 'rgba(48,48,48,0.95)');
  rCtx.fillStyle = legWetGrad;
  rCtx.fillRect(0, 757, w, 267);

  const legCoatGrad = cCtx.createLinearGradient(0, 757, 0, 1024);
  legCoatGrad.addColorStop(0.0, 'rgba(20,20,20,0)');
  legCoatGrad.addColorStop(0.68, 'rgba(160,160,160,0.75)');
  legCoatGrad.addColorStop(1.0, 'rgba(230,230,230,0.95)');
  cCtx.fillStyle = legCoatGrad;
  cCtx.fillRect(0, 757, w, 267);

  const map = new THREE.CanvasTexture(albedoC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.needsUpdate = true;

  const normalMap = heightCanvasToNormalMap(heightC, 2.7, true);

  const roughnessMap = new THREE.CanvasTexture(roughC);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.needsUpdate = true;

  const clearcoatMap = new THREE.CanvasTexture(coatC);
  clearcoatMap.wrapS = THREE.RepeatWrapping;
  clearcoatMap.wrapT = THREE.ClampToEdgeWrapping;
  clearcoatMap.needsUpdate = true;

  return { map, normalMap, roughnessMap, clearcoatMap };
}

function createEyeballTextures(): {
  map: THREE.CanvasTexture | null;
  roughnessMap: THREE.CanvasTexture | null;
} {
  if (typeof document === 'undefined') return { map: null, roughnessMap: null };
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  if (!ctx) return { map: null, roughnessMap: null };

  const rng = makeRng(21077);

  // Bloodshot yellowish-grey sclera
  ctx.fillStyle = '#c4b8ad';
  ctx.fillRect(0, 0, s, s);

  // Radial capillaries fading into sclera
  for (let i = 0; i < 42; i++) {
    const ang = rng() * Math.PI * 2;
    ctx.strokeStyle = `rgba(142, 22, 24, ${0.35 + rng() * 0.45})`;
    ctx.lineWidth = 1.1 + rng() * 1.4;
    ctx.beginPath();
    let r = 46;
    ctx.moveTo(s * 0.5 + Math.cos(ang) * r, s * 0.5 + Math.sin(ang) * r);
    for (let k = 0; k < 4; k++) {
      r += 16;
      const a2 = ang + (rng() - 0.5) * 0.45;
      ctx.lineTo(s * 0.5 + Math.cos(a2) * r, s * 0.5 + Math.sin(a2) * r);
    }
    ctx.stroke();
  }

  // Soft limbal ring + cloudy pale-amber/hazel iris + sharp pupil centered at (128, 128)
  const limbal = ctx.createRadialGradient(128, 128, 12, 128, 128, 56);
  limbal.addColorStop(0.0, '#070505');
  limbal.addColorStop(0.32, '#120806');
  limbal.addColorStop(0.38, '#7a5233');
  limbal.addColorStop(0.68, '#9b7146');
  limbal.addColorStop(0.88, '#2d231b');
  limbal.addColorStop(1.0, 'rgba(180,150,140,0)');
  ctx.fillStyle = limbal;
  ctx.beginPath();
  ctx.arc(128, 128, 56, 0, Math.PI * 2);
  ctx.fill();

  // Radial iris fibers
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(210,165,110,0.28)' : 'rgba(42,24,14,0.32)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 20, 128 + Math.sin(a) * 20);
    ctx.lineTo(128 + Math.cos(a) * 46, 128 + Math.sin(a) * 46);
    ctx.stroke();
  }

  // Pupil
  ctx.fillStyle = '#050404';
  ctx.beginPath();
  ctx.arc(128, 128, 17, 0, Math.PI * 2);
  ctx.fill();

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;
  return { map, roughnessMap: null };
}

function createClothTextures(variant: 'shirt' | 'shorts'): {
  map: THREE.CanvasTexture | null;
  normalMap: THREE.DataTexture | null;
  alphaMap: THREE.CanvasTexture | null;
} {
  if (typeof document === 'undefined') {
    return { map: null, normalMap: null, alphaMap: null };
  }
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  const hc = document.createElement('canvas');
  hc.width = size;
  hc.height = size;
  const hCtx = hc.getContext('2d');

  const ac = document.createElement('canvas');
  ac.width = size;
  ac.height = size;
  const aCtx = ac.getContext('2d');

  if (!ctx || !hCtx || !aCtx) {
    return { map: null, normalMap: null, alphaMap: null };
  }

  const rng = makeRng(variant === 'shirt' ? 66123 : 77491);

  if (variant === 'shirt') {
    ctx.fillStyle = '#a8a093';
    ctx.fillRect(0, 0, size, size);
    hCtx.fillStyle = 'rgb(128,128,128)';
    hCtx.fillRect(0, 0, size, size);
    aCtx.fillStyle = '#ffffff';
    aCtx.fillRect(0, 0, size, size);

    // Fine ribbed cotton tank-top knit weave
    for (let x = 0; x < size; x += 4) {
      ctx.fillStyle = x % 8 === 0 ? 'rgba(65,58,50,0.16)' : 'rgba(225,220,208,0.12)';
      ctx.fillRect(x, 0, 2, size);
      hCtx.fillStyle = x % 8 === 0 ? 'rgb(96,96,96)' : 'rgb(164,164,164)';
      hCtx.fillRect(x, 0, 2, size);
    }

    // Sweat, dirt grime & blood stains
    for (let i = 0; i < 180; i++) {
      const px = rng() * size;
      const py = rng() * size;
      const rx = 8 + rng() * 38;
      const ry = 10 + rng() * 44;
      const isBlood = rng() < 0.32;
      ctx.fillStyle = isBlood
        ? `rgba(90, 12, 14, ${0.22 + rng() * 0.42})`
        : `rgba(68, 60, 48, ${0.14 + rng() * 0.28})`;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // Frayed tattered tears & holes along bottom/edges in alphaMap
    for (let t = 0; t < 24; t++) {
      const hx = rng() * size;
      const hy = size * (0.72 + rng() * 0.28);
      aCtx.fillStyle = '#000000';
      aCtx.beginPath();
      aCtx.ellipse(hx, hy, 5 + rng() * 16, 10 + rng() * 26, (rng() - 0.5) * 0.6, 0, Math.PI * 2);
      aCtx.fill();
    }
  } else {
    // Dark forest-green athletic shorts (#0f352b) + dirty striped elastic waistband at top
    ctx.fillStyle = '#0f352b';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#8b8374';
    ctx.fillRect(0, 0, size, 58);

    hCtx.fillStyle = 'rgb(128,128,128)';
    hCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = 'rgb(168,168,168)';
    hCtx.fillRect(0, 0, size, 58);

    aCtx.fillStyle = '#ffffff';
    aCtx.fillRect(0, 0, size, size);

    // Waistband gathered elastic pleats
    for (let x = 0; x < size; x += 8) {
      ctx.fillStyle = x % 16 === 0 ? 'rgba(28,28,26,0.42)' : 'rgba(180,174,162,0.22)';
      ctx.fillRect(x, 4, 4, 50);
      hCtx.fillStyle = x % 16 === 0 ? 'rgb(88,88,88)' : 'rgb(176,176,176)';
      hCtx.fillRect(x, 4, 4, 50);
    }

    // Fabric creases & grime
    for (let i = 0; i < 140; i++) {
      const px = rng() * size;
      const py = 54 + rng() * (size - 54);
      const rx = 8 + rng() * 28;
      const ry = 14 + rng() * 48;
      ctx.fillStyle =
        rng() < 0.22
          ? `rgba(60, 10, 12, ${0.22 + rng() * 0.30})`
          : `rgba(7, 22, 18, ${0.22 + rng() * 0.38})`;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, (rng() - 0.5) * 0.4, 0, Math.PI * 2);
      ctx.fill();

      hCtx.fillStyle = 'rgba(92,92,92,0.38)';
      hCtx.beginPath();
      hCtx.ellipse(px, py, rx * 0.7, ry, (rng() - 0.5) * 0.4, 0, Math.PI * 2);
      hCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.needsUpdate = true;

  const normalMap = heightCanvasToNormalMap(hc, 2.2, true);

  let alphaMap: THREE.CanvasTexture | null = null;
  if (variant === 'shirt') {
    alphaMap = new THREE.CanvasTexture(ac);
    alphaMap.wrapS = THREE.RepeatWrapping;
    alphaMap.wrapT = THREE.ClampToEdgeWrapping;
    alphaMap.needsUpdate = true;
  }

  return { map, normalMap, alphaMap };
}

function createHairCardTexture(): {
  map: THREE.CanvasTexture | null;
  alphaMap: THREE.CanvasTexture | null;
} {
  if (typeof document === 'undefined') return { map: null, alphaMap: null };
  const w = 128;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  const ac = document.createElement('canvas');
  ac.width = w;
  ac.height = h;
  const aCtx = ac.getContext('2d');
  if (!ctx || !aCtx) return { map: null, alphaMap: null };

  const rng = makeRng(45882);
  ctx.fillStyle = '#4e2214';
  ctx.fillRect(0, 0, w, h);
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, w, h);

  for (let i = 0; i < 85; i++) {
    const x = 10 + rng() * (w - 20);
    const len = 55 + rng() * 68;
    const tone = rng();
    ctx.strokeStyle =
      tone < 0.45 ? '#662f1c' : tone < 0.8 ? '#4a2013' : '#2c120a';
    ctx.lineWidth = 2 + rng() * 3;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.quadraticCurveTo(x + (rng() - 0.5) * 18, len * 0.55, x + (rng() - 0.5) * 26, len);
    ctx.stroke();

    aCtx.strokeStyle = '#ffffff';
    aCtx.lineWidth = 2.6 + rng() * 2.5;
    aCtx.beginPath();
    aCtx.moveTo(x, 0);
    aCtx.quadraticCurveTo(x + (rng() - 0.5) * 14, len * 0.55, x + (rng() - 0.5) * 20, len);
    aCtx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const alphaMap = new THREE.CanvasTexture(ac);
  alphaMap.needsUpdate = true;

  return { map, alphaMap };
}

// ---------------------------------------------------------------------------
// PROCEDURAL ANATOMICAL SKINNED MESH BUILDER
// ---------------------------------------------------------------------------
const BONE = {
  HIPS: 0,
  SPINE_LOWER: 1,
  SPINE_UPPER: 2,
  NECK: 3,
  HEAD: 4,
  JAW: 5,
  CLAVICLE_R: 6,
  UPPER_ARM_R: 7,
  FOREARM_R: 8,
  HAND_R: 9,
  FINGERS_R: 10,
  THUMB_R: 11,
  CLAVICLE_L: 12,
  UPPER_ARM_L: 13,
  FOREARM_L: 14,
  HAND_L: 15,
  FINGERS_L: 16,
  THUMB_L: 17,
  THIGH_R: 18,
  SHIN_R: 19,
  FOOT_R: 20,
  TOES_R: 21,
  THIGH_L: 22,
  SHIN_L: 23,
  FOOT_L: 24,
  TOES_L: 25,
} as const;

interface SkinnedVertexBuffer {
  positions: number[];
  uvs: number[];
  skinIndices: number[];
  skinWeights: number[];
  indices: number[];
}

function createBuffer(): SkinnedVertexBuffer {
  return {
    positions: [],
    uvs: [],
    skinIndices: [],
    skinWeights: [],
    indices: [],
  };
}

function finalizeSkinnedGeometry(buf: SkinnedVertexBuffer): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(buf.skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(buf.skinWeights, 4));
  geo.setIndex(buf.indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function pushVertex(
  buf: SkinnedVertexBuffer,
  x: number,
  y: number,
  z: number,
  u: number,
  v: number,
  b0: number,
  w0: number,
  b1 = 0,
  w1 = 0
): number {
  const idx = buf.positions.length / 3;
  const total = Math.max(1e-5, w0 + w1);
  buf.positions.push(x, y, z);
  buf.uvs.push(u, THREE.MathUtils.clamp(v, 0, 1));
  buf.skinIndices.push(b0, b1, 0, 0);
  buf.skinWeights.push(w0 / total, w1 / total, 0, 0);
  return idx;
}

function stitchRings(
  buf: SkinnedVertexBuffer,
  ringA: number[],
  ringB: number[],
  radSeg: number,
  flip = false
): void {
  for (let i = 0; i < radSeg; i++) {
    const a = ringA[i];
    const b = ringA[i + 1];
    const c = ringB[i];
    const d = ringB[i + 1];
    if (!flip) {
      buf.indices.push(a, c, b, b, c, d);
    } else {
      buf.indices.push(a, b, c, b, d, c);
    }
  }
}

function capRing(
  buf: SkinnedVertexBuffer,
  ring: number[],
  radSeg: number,
  cx: number,
  cy: number,
  cz: number,
  u: number,
  v: number,
  b0: number,
  w0: number,
  b1: number,
  w1: number,
  topCap: boolean
): void {
  const centerIdx = pushVertex(buf, cx, cy, cz, u, v, b0, w0, b1, w1);
  for (let i = 0; i < radSeg; i++) {
    if (topCap) {
      buf.indices.push(ring[i], centerIdx, ring[i + 1]);
    } else {
      buf.indices.push(ring[i], ring[i + 1], centerIdx);
    }
  }
}

/**
 * Builds the continuous high-detail anatomical body mesh in bind pose:
 *   1. Continuous Pelvis -> Abdomen -> Ribcage -> High Peaked Kyphotic Hump -> Neck -> Sculpted Cranium
 *   2. Seamlessly rooted Left & Right Arms -> Knotted Forearms -> Sculpted Broad Palms -> 5 Curved Digits
 *   3. Seamlessly rooted Left & Right Thighs -> Knees -> Calves -> Arched Bare Feet -> 5 Splayed Toes
 */
function buildUnifiedCreatureBodyGeometry(radTorso: number, radLimb: number): THREE.BufferGeometry {
  const buf = createBuffer();

  // -------------------------------------------------------------------------
  // 1. CONTINUOUS TORSO + HIGH PEAKING HUMP + FORWARD NECK + SCULPTED HEAD
  // -------------------------------------------------------------------------
  // Spine axial stations from pelvis bottom (t=0) up to skull crown (t=1)
  const torsoSlices = 42;
  const torsoRings: number[][] = [];

  for (let si = 0; si <= torsoSlices; si++) {
    const t = si / torsoSlices; // 0.00 = crotch/pelvis base, 0.56 = shoulder peak, 0.72 = neck, 1.00 = crown
    let cx = 0;
    let cy = 0.66;
    let cz = -0.04;
    let rx = 0.16;
    let rz = 0.12;
    let pitch = 0; // local cross-section tilt
    let b0: number = BONE.HIPS;
    let w0 = 1.0;
    let b1: number = BONE.HIPS;
    let w1 = 0.0;

    if (t <= 0.14) {
      // Pelvis & hips
      const k = t / 0.14;
      cy = THREE.MathUtils.lerp(0.64, 0.80, k);
      cz = THREE.MathUtils.lerp(-0.04, -0.02, k);
      rx = THREE.MathUtils.lerp(0.11, 0.165, smoothstep(0, 1, k));
      rz = THREE.MathUtils.lerp(0.09, 0.125, smoothstep(0, 1, k));
      pitch = 0.12 * k;
      b0 = BONE.HIPS;
      w0 = 1 - k * 0.3;
      b1 = BONE.SPINE_LOWER;
      w1 = k * 0.3;
    } else if (t <= 0.36) {
      // Narrow gaunt waist -> expanding hunched ribcage
      const k = (t - 0.14) / 0.22;
      cy = THREE.MathUtils.lerp(0.80, 1.08, k);
      cz = THREE.MathUtils.lerp(-0.02, 0.05, k);
      rx = THREE.MathUtils.lerp(0.165, 0.235, smoothstep(0.15, 1.0, k));
      rz = THREE.MathUtils.lerp(0.125, 0.185, k);
      pitch = THREE.MathUtils.lerp(0.12, 0.55, k);
      b0 = BONE.SPINE_LOWER;
      w0 = 1 - k;
      b1 = BONE.SPINE_UPPER;
      w1 = k;
    } else if (t <= 0.62) {
      // Massive hunched shoulder girdle & HIGH PEAKED KYPHOTIC HUMP (reaches y ~ 1.49m!)
      const k = (t - 0.36) / 0.26;
      cy = THREE.MathUtils.lerp(1.08, 1.38, Math.sin(k * Math.PI * 0.55));
      cz = THREE.MathUtils.lerp(0.05, 0.19, k);
      rx = THREE.MathUtils.lerp(0.235, 0.265, Math.sin(k * Math.PI * 0.72));
      if (k > 0.65) {
        rx = THREE.MathUtils.lerp(0.255, 0.105, (k - 0.65) / 0.35);
      }
      rz = THREE.MathUtils.lerp(0.185, 0.215, Math.sin(k * Math.PI * 0.65));
      if (k > 0.70) {
        rz = THREE.MathUtils.lerp(0.195, 0.095, (k - 0.70) / 0.30);
      }
      pitch = THREE.MathUtils.lerp(0.55, 0.96, k);
      b0 = BONE.SPINE_UPPER;
      w0 = k < 0.75 ? 1 : 1 - (k - 0.75) * 2.2;
      b1 = BONE.NECK;
      w1 = 1 - w0;
    } else if (t <= 0.72) {
      // Forward-jutting short thick neck nestled under the hump
      const k = (t - 0.62) / 0.10;
      cy = THREE.MathUtils.lerp(1.25, 1.19, k);
      cz = THREE.MathUtils.lerp(0.20, 0.32, k);
      rx = THREE.MathUtils.lerp(0.092, 0.082, k);
      rz = THREE.MathUtils.lerp(0.088, 0.085, k);
      pitch = THREE.MathUtils.lerp(0.85, 0.22, k);
      b0 = BONE.NECK;
      w0 = 1 - k * 0.5;
      b1 = BONE.HEAD;
      w1 = k * 0.5;
    } else {
      // Sculpted cranium: chin/jawline -> cheekbones/eyes -> forehead -> bald crown
      const k = (t - 0.72) / 0.28; // 0 = base of head/throat, 0.5 = eyes/brow, 1.0 = top of scalp
      cy = THREE.MathUtils.lerp(1.11, 1.38, k);
      cz = THREE.MathUtils.lerp(0.36, 0.34, k) + Math.sin(k * Math.PI) * 0.025;
      const profile = Math.sin(Math.pow(THREE.MathUtils.clamp(k, 0, 1), 0.78) * Math.PI);
      rx = 0.03 + 0.105 * profile;
      rz = 0.03 + 0.128 * profile;
      pitch = 0.08;
      b0 = BONE.HEAD;
      w0 = 1.0;
      b1 = BONE.NECK;
      w1 = 0.0;
    }

    const vCoord = THREE.MathUtils.lerp(0.58, 1.0, t);
    const ring: number[] = [];
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    for (let ri = 0; ri <= radTorso; ri++) {
      const u = ri / radTorso;
      // Rotate angle so u = 0.5 corresponds cleanly to +Z (front face/chest) and u = 0/1 to -Z (back/spine)!
      const ang = (u - 0.5) * Math.PI * 2;
      const sx = Math.sin(ang); // -1 right, 0 center, +1 left
      const sz = Math.cos(ang); // +1 front, -1 back

      let lx = sx * rx;
      let lz = sz * rz;
      let ly = 0;

      // Anatomical shaping along torso vs skull:
      if (t >= 0.26 && t <= 0.66) {
        // Dorsal kyphotic hump peak behind neck & spine furrow
        const humpT = smoothstep(0.28, 0.54, t) * (1 - smoothstep(0.56, 0.68, t));
        if (sz < 0) {
          lz -= humpT * Math.pow(-sz, 0.75) * 0.135;
          ly += humpT * Math.pow(-sz, 0.9) * 0.13; // lifts the hump silhouette above head!
          // Central vertebral groove
          if (Math.abs(sx) < 0.28) {
            lz += 0.012 * Math.cos((sx / 0.28) * Math.PI * 0.5) * humpT;
          }
        } else {
          // Sunken sternum hollow + collarbone ridge
          if (Math.abs(sx) < 0.45 && t > 0.34 && t < 0.58) {
            lz -= 0.022 * (1 - Math.abs(sx) / 0.45);
          }
        }
      } else if (t > 0.72) {
        // Cranial facial sculpting (u = 0.5 => sz = +1 is face!)
        const k = (t - 0.72) / 0.28;
        if (sz > 0.25) {
          // Protruding heavy brow ridge around k in [0.54 .. 0.74]
          const browMask = Math.exp(-Math.pow((k - 0.62) / 0.09, 2)) * Math.pow(sz, 1.3);
          lz += browMask * 0.030;
          lx *= 1 + browMask * 0.06;

          // Deep sunken orbital eye sockets right under brow ridge (k in [0.40 .. 0.58], |sx| ~ 0.34)
          const eyeMask =
            Math.exp(-Math.pow((k - 0.49) / 0.085, 2)) *
            Math.exp(-Math.pow((Math.abs(sx) - 0.35) / 0.22, 2));
          lz -= eyeMask * 0.036;

          // Nasal bridge & tip protruding at center face (|sx| < 0.18, k in [0.28 .. 0.50])
          const noseMask =
            Math.exp(-Math.pow((k - 0.35) / 0.09, 2)) *
            Math.exp(-Math.pow(sx / 0.16, 2));
          lz += noseMask * 0.026;

          // Hollowed gaunt cheeks on either side of mouth
          const cheekHollow =
            Math.exp(-Math.pow((k - 0.24) / 0.11, 2)) *
            Math.exp(-Math.pow((Math.abs(sx) - 0.62) / 0.20, 2));
          lx -= Math.sign(sx) * cheekHollow * 0.016;

          // Recessed oral mouth socket below nose so teeth/jaw sit naturally inside torn cheeks
          const mouthSocket =
            Math.exp(-Math.pow((k - 0.17) / 0.09, 2)) *
            Math.exp(-Math.pow(sx / 0.45, 2));
          lz -= mouthSocket * 0.024;
        }
      }

      // Tilt slice along hunch spine pitch
      const wx = cx + lx;
      const wy = cy + ly * cosP - lz * sinP;
      const wz = cz + ly * sinP + lz * cosP;

      ring.push(pushVertex(buf, wx, wy, wz, u, vCoord, b0, w0, b1, w1));
    }
    torsoRings.push(ring);
  }

  for (let si = 0; si < torsoSlices; si++) {
    stitchRings(buf, torsoRings[si], torsoRings[si + 1], radTorso, false);
  }
  capRing(buf, torsoRings[0], radTorso, 0, 0.62, -0.04, 0.5, 0.58, BONE.HIPS, 1, 0, 0, false);
  capRing(buf, torsoRings[torsoSlices], radTorso, 0, 1.39, 0.34, 0.5, 1.0, BONE.HEAD, 1, 0, 0, true);

  // -------------------------------------------------------------------------
  // 2. SEAMLESSLY SCULPTED ARMS, FOREARMS, BROAD PALMS & 5 CURVED FINGERS
  // -------------------------------------------------------------------------
  const buildArmAndHand = (sideSign: -1 | 1) => {
    // sideSign = -1 -> Right Arm (-X), +1 -> Left Arm (+X)
    const bClav = sideSign < 0 ? BONE.CLAVICLE_R : BONE.CLAVICLE_L;
    const bUp = sideSign < 0 ? BONE.UPPER_ARM_R : BONE.UPPER_ARM_L;
    const bFore = sideSign < 0 ? BONE.FOREARM_R : BONE.FOREARM_L;
    const bHand = sideSign < 0 ? BONE.HAND_R : BONE.HAND_L;
    const bFing = sideSign < 0 ? BONE.FINGERS_R : BONE.FINGERS_L;
    const bThumb = sideSign < 0 ? BONE.THUMB_R : BONE.THUMB_L;

    // Continuous loft from inner shoulder root (buried in torso pocket) down through palm end!
    const armStations: Array<{
      x: number;
      y: number;
      z: number;
      rx: number;
      rz: number;
      v: number;
      b0: number;
      w0: number;
      b1: number;
      w1: number;
    }> = [
      // Shoulder socket embedded seamlessly into upper chest/hump
      { x: sideSign * 0.16, y: 1.24, z: 0.14, rx: 0.095, rz: 0.105, v: 0.56, b0: BONE.SPINE_UPPER, w0: 0.55, b1: bClav, w1: 0.45 },
      { x: sideSign * 0.24, y: 1.24, z: 0.17, rx: 0.098, rz: 0.108, v: 0.55, b0: bClav, w0: 0.5, b1: bUp, w1: 0.5 },
      // Broad muscular deltoid cap
      { x: sideSign * 0.275, y: 1.18, z: 0.19, rx: 0.086, rz: 0.094, v: 0.53, b0: bUp, w0: 0.92, b1: bClav, w1: 0.08 },
      // Biceps / triceps
      { x: sideSign * 0.285, y: 1.07, z: 0.20, rx: 0.068, rz: 0.075, v: 0.50, b0: bUp, w0: 1.0, b1: bFore, w1: 0.0 },
      { x: sideSign * 0.285, y: 0.94, z: 0.21, rx: 0.060, rz: 0.066, v: 0.47, b0: bUp, w0: 0.85, b1: bFore, w1: 0.15 },
      // Anatomical elbow crease
      { x: sideSign * 0.282, y: 0.85, z: 0.215, rx: 0.056, rz: 0.060, v: 0.45, b0: bUp, w0: 0.45, b1: bFore, w1: 0.55 },
      // Knotted brachioradialis upper forearm bulge
      { x: sideSign * 0.280, y: 0.76, z: 0.235, rx: 0.064, rz: 0.072, v: 0.42, b0: bFore, w0: 0.92, b1: bUp, w1: 0.08 },
      { x: sideSign * 0.278, y: 0.62, z: 0.248, rx: 0.052, rz: 0.060, v: 0.39, b0: bFore, w0: 1.0, b1: bHand, w1: 0.0 },
      // Tapered bloody wrist
      { x: sideSign * 0.276, y: 0.46, z: 0.258, rx: 0.036, rz: 0.044, v: 0.35, b0: bFore, w0: 0.45, b1: bHand, w1: 0.55 },
      // Broad flattened ape-like bloody palm (rotates palm inward toward thighs!)
      { x: sideSign * 0.276, y: 0.41, z: 0.262, rx: 0.032, rz: 0.056, v: 0.33, b0: bHand, w0: 0.95, b1: bFore, w1: 0.05 },
      { x: sideSign * 0.274, y: 0.34, z: 0.264, rx: 0.026, rz: 0.062, v: 0.31, b0: bHand, w0: 1.0, b1: bFing, w1: 0.0 },
      { x: sideSign * 0.268, y: 0.28, z: 0.262, rx: 0.022, rz: 0.056, v: 0.295, b0: bHand, w0: 0.75, b1: bFing, w1: 0.25 },
    ];

    const armRings: number[][] = [];
    for (let si = 0; si < armStations.length; si++) {
      const st = armStations[si];
      const ring: number[] = [];
      for (let ri = 0; ri <= radLimb; ri++) {
        const u = ri / radLimb;
        const ang = u * Math.PI * 2;
        // Slight inward palm curl near hand
        const palmBias = si >= 9 ? -sideSign * 0.006 * Math.cos(ang) : 0;
        const vx = st.x + Math.cos(ang) * st.rx + palmBias;
        const vz = st.z + Math.sin(ang) * st.rz;
        ring.push(pushVertex(buf, vx, st.y, vz, u, st.v, st.b0, st.w0, st.b1, st.w1));
      }
      armRings.push(ring);
    }
    for (let si = 0; si < armRings.length - 1; si++) {
      stitchRings(buf, armRings[si], armRings[si + 1], radLimb, true);
    }
    const endSt = armStations[armStations.length - 1];
    capRing(
      buf,
      armRings[armRings.length - 1],
      radLimb,
      endSt.x,
      endSt.y - 0.01,
      endSt.z,
      0.5,
      endSt.v,
      endSt.b0,
      endSt.w0,
      endSt.b1,
      endSt.w1,
      false
    );

    // Sculpted organic curved digits emerging seamlessly from the palm
    const addDigit = (
      sx: number,
      sy: number,
      sz: number,
      dirX: number,
      dirY: number,
      dirZ: number,
      len: number,
      baseR: number,
      curlX: number,
      boneBase: number,
      boneTip: number
    ) => {
      const segs = 5;
      const dRad = 8;
      const dRings: number[][] = [];
      let cx = sx;
      let cy = sy;
      let cz = sz;
      let vx = dirX;
      let vy = dirY;
      let vz = dirZ;
      const vLen = Math.hypot(vx, vy, vz);
      vx /= vLen;
      vy /= vLen;
      vz /= vLen;

      for (let si = 0; si <= segs; si++) {
        const k = si / segs;
        const r = baseR * THREE.MathUtils.lerp(1.0, 0.36, Math.pow(k, 1.3));
        // Knuckle swells at k ~ 0.35 and 0.70
        const knuckle =
          1 +
          0.14 * Math.exp(-Math.pow((k - 0.35) / 0.12, 2)) +
          0.12 * Math.exp(-Math.pow((k - 0.72) / 0.12, 2));
        const rr = r * knuckle;

        // Tangent frame perpendicular to digit direction
        const ring: number[] = [];
        for (let ri = 0; ri <= dRad; ri++) {
          const u = ri / dRad;
          const a = u * Math.PI * 2;
          const px = cx + Math.cos(a) * rr;
          const pz = cz + Math.sin(a) * rr;
          ring.push(
            pushVertex(
              buf,
              px,
              cy,
              pz,
              u,
              THREE.MathUtils.lerp(0.295, 0.28, k),
              boneBase,
              1 - k,
              boneTip,
              k
            )
          );
        }
        dRings.push(ring);

        const step = len / segs;
        cx += vx * step;
        cy += vy * step;
        cz += vz * step;
        // Progressive inward hook curl like the gnarled hands in reference
        vx += curlX / segs;
        const nl = Math.hypot(vx, vy, vz);
        vx /= nl;
        vy /= nl;
        vz /= nl;
      }

      for (let si = 0; si < segs; si++) {
        stitchRings(buf, dRings[si], dRings[si + 1], dRad, true);
      }
      capRing(buf, dRings[segs], dRad, cx, cy, cz, 0.5, 0.28, boneTip, 1, 0, 0, false);
    };

    // Thick inward-splayed thumb (reaches forward/inward toward body like reference!)
    addDigit(
      sideSign * 0.258,
      0.385,
      0.302,
      -sideSign * 0.45,
      -0.68,
      0.56,
      0.115,
      0.017,
      -sideSign * 0.28,
      bHand,
      bThumb
    );
    // 4 gnarled elongated bloody fingers
    const fZ = [0.306, 0.281, 0.254, 0.228];
    const fLens = [0.142, 0.156, 0.146, 0.122];
    const fRadii = [0.0155, 0.0165, 0.0155, 0.0135];
    for (let fi = 0; fi < 4; fi++) {
      addDigit(
        sideSign * 0.268,
        0.292,
        fZ[fi],
        -sideSign * 0.16,
        -0.96,
        (1.5 - fi) * 0.06,
        fLens[fi],
        fRadii[fi],
        -sideSign * 0.48,
        bHand,
        bFing
      );
    }
  };

  buildArmAndHand(-1);
  buildArmAndHand(1);

  // -------------------------------------------------------------------------
  // 3. SEAMLESSLY ROOTED CROUCHED LEGS, CALVES & BARE 5-TOED FEET (y = 0!)
  // -------------------------------------------------------------------------
  const buildLegAndFoot = (sideSign: -1 | 1) => {
    const bThigh = sideSign < 0 ? BONE.THIGH_R : BONE.THIGH_L;
    const bShin = sideSign < 0 ? BONE.SHIN_R : BONE.SHIN_L;
    const bFoot = sideSign < 0 ? BONE.FOOT_R : BONE.FOOT_L;
    const bToes = sideSign < 0 ? BONE.TOES_R : BONE.TOES_L;

    const legStations: Array<{
      x: number;
      y: number;
      z: number;
      rx: number;
      rz: number;
      v: number;
      b0: number;
      w0: number;
      b1: number;
      w1: number;
    }> = [
      // Embedded into pelvis hip socket
      { x: sideSign * 0.095, y: 0.72, z: -0.04, rx: 0.090, rz: 0.092, v: 0.26, b0: BONE.HIPS, w0: 0.65, b1: bThigh, w1: 0.35 },
      { x: sideSign * 0.115, y: 0.64, z: -0.01, rx: 0.084, rz: 0.088, v: 0.24, b0: bThigh, w0: 0.90, b1: BONE.HIPS, w1: 0.10 },
      // Mid-thigh tapering forward toward crouched knee
      { x: sideSign * 0.120, y: 0.51, z: 0.06, rx: 0.072, rz: 0.076, v: 0.20, b0: bThigh, w0: 1.0, b1: bShin, w1: 0.0 },
      // Bent knee joint
      { x: sideSign * 0.125, y: 0.39, z: 0.12, rx: 0.060, rz: 0.064, v: 0.16, b0: bThigh, w0: 0.48, b1: bShin, w1: 0.52 },
      // Muscular calf / gastrocnemius bulge angling back down toward ankle
      { x: sideSign * 0.125, y: 0.27, z: 0.05, rx: 0.058, rz: 0.066, v: 0.12, b0: bShin, w0: 0.95, b1: bThigh, w1: 0.05 },
      { x: sideSign * 0.125, y: 0.15, z: 0.00, rx: 0.044, rz: 0.050, v: 0.08, b0: bShin, w0: 1.0, b1: bFoot, w1: 0.0 },
      // Ankle
      { x: sideSign * 0.125, y: 0.07, z: -0.02, rx: 0.038, rz: 0.046, v: 0.045, b0: bShin, w0: 0.38, b1: bFoot, w1: 0.62 },
    ];

    const legRings: number[][] = [];
    for (let si = 0; si < legStations.length; si++) {
      const st = legStations[si];
      const ring: number[] = [];
      for (let ri = 0; ri <= radLimb; ri++) {
        const u = ri / radLimb;
        const ang = u * Math.PI * 2;
        ring.push(
          pushVertex(
            buf,
            st.x + Math.cos(ang) * st.rx,
            st.y,
            st.z + Math.sin(ang) * st.rz,
            u,
            st.v,
            st.b0,
            st.w0,
            st.b1,
            st.w1
          )
        );
      }
      legRings.push(ring);
    }
    for (let si = 0; si < legRings.length - 1; si++) {
      stitchRings(buf, legRings[si], legRings[si + 1], radLimb, true);
    }

    // Organic arched bare foot lofting horizontally from heel (z = -0.06) to forefoot (z = +0.13)
    const footStations = [
      { z: -0.065, y: 0.036, rx: 0.038, ry: 0.034, b0: bFoot, w0: 1, b1: bToes, w1: 0, v: 0.035 },
      { z: -0.015, y: 0.044, rx: 0.042, ry: 0.040, b0: bFoot, w0: 1, b1: bToes, w1: 0, v: 0.028 },
      { z: 0.050, y: 0.034, rx: 0.046, ry: 0.030, b0: bFoot, w0: 0.85, b1: bToes, w1: 0.15, v: 0.020 },
      { z: 0.115, y: 0.024, rx: 0.050, ry: 0.021, b0: bFoot, w0: 0.55, b1: bToes, w1: 0.45, v: 0.012 },
    ];
    const footRings: number[][] = [];
    for (let si = 0; si < footStations.length; si++) {
      const st = footStations[si];
      const ring: number[] = [];
      for (let ri = 0; ri <= radLimb; ri++) {
        const u = ri / radLimb;
        const ang = u * Math.PI * 2;
        const px = sideSign * 0.125 + Math.cos(ang) * st.rx;
        // Flatten plantar sole cleanly at y >= 0.006 so foot plants flat on Floor 2!
        let py = st.y + Math.sin(ang) * st.ry;
        if (py < 0.006) py = 0.006;
        ring.push(pushVertex(buf, px, py, st.z, u, st.v, st.b0, st.w0, st.b1, st.w1));
      }
      footRings.push(ring);
    }
    for (let si = 0; si < footRings.length - 1; si++) {
      stitchRings(buf, footRings[si], footRings[si + 1], radLimb, true);
    }
    capRing(buf, footRings[0], radLimb, sideSign * 0.125, 0.028, -0.072, 0.5, 0.035, bFoot, 1, 0, 0, true);
    capRing(buf, footRings[footRings.length - 1], radLimb, sideSign * 0.125, 0.02, 0.125, 0.5, 0.01, bToes, 1, 0, 0, false);

    // 5 splayed bare toes (thick inward big toe + 4 outer toes touching y = 0.006)
    const toeOffsetsX = [-sideSign * 0.034, -sideSign * 0.013, sideSign * 0.007, sideSign * 0.025, sideSign * 0.041];
    const toeLens = [0.052, 0.048, 0.044, 0.039, 0.032];
    const toeR = [0.014, 0.010, 0.0095, 0.009, 0.008];
    for (let ti = 0; ti < 5; ti++) {
      const tSegs = 3;
      const tRad = 7;
      const tRings: number[][] = [];
      const tx = sideSign * 0.125 + toeOffsetsX[ti];
      for (let si = 0; si <= tSegs; si++) {
        const k = si / tSegs;
        const r = toeR[ti] * THREE.MathUtils.lerp(1.0, 0.65, k);
        const tz = 0.108 + k * toeLens[ti];
        const ring: number[] = [];
        for (let ri = 0; ri <= tRad; ri++) {
          const u = ri / tRad;
          const a = u * Math.PI * 2;
          const py = Math.max(0.006, 0.018 + Math.sin(a) * r * 0.85);
          ring.push(
            pushVertex(buf, tx + Math.cos(a) * r, py, tz, u, 0.008, bToes, 0.8, bFoot, 0.2)
          );
        }
        tRings.push(ring);
      }
      for (let si = 0; si < tSegs; si++) {
        stitchRings(buf, tRings[si], tRings[si + 1], tRad, false);
      }
      capRing(
        buf,
        tRings[tSegs],
        tRad,
        tx,
        0.015,
        0.108 + toeLens[ti] + 0.006,
        0.5,
        0.005,
        bToes,
        1,
        0,
        0,
        false
      );
    }
  };

  buildLegAndFoot(-1);
  buildLegAndFoot(1);

  return finalizeSkinnedGeometry(buf);
}

/**
 * Builds the asymmetrical torn pale tank top / undershirt skinned directly onto the same skeleton,
 * draping cleanly over the monster's left shoulder (+X) and high dorsal hump while leaving its right
 * shoulder & pectoral (-X) exposed, with a ragged hem over the shorts waistband.
 */
function buildSkinnedTornShirtGeometry(radSeg: number): THREE.BufferGeometry {
  const buf = createBuffer();
  const slices = 18;
  const rings: number[][] = [];

  for (let si = 0; si <= slices; si++) {
    const k = si / slices; // 0 = torn waist hem, 1 = shoulder/hump drape
    const t = THREE.MathUtils.lerp(0.14, 0.61, k);
    let cy = 0.80;
    let cz = -0.02;
    let rx = 0.175;
    let rz = 0.135;
    let pitch = 0.12;
    let b0: number = BONE.SPINE_LOWER;
    let w0 = 1.0;
    let b1: number = BONE.SPINE_UPPER;
    let w1 = 0.0;

    if (t <= 0.36) {
      const q = (t - 0.14) / 0.22;
      cy = THREE.MathUtils.lerp(0.80, 1.08, q);
      cz = THREE.MathUtils.lerp(-0.02, 0.05, q);
      rx = THREE.MathUtils.lerp(0.174, 0.246, smoothstep(0.15, 1.0, q));
      rz = THREE.MathUtils.lerp(0.134, 0.195, q);
      pitch = THREE.MathUtils.lerp(0.12, 0.55, q);
      b0 = BONE.SPINE_LOWER;
      w0 = 1 - q;
      b1 = BONE.SPINE_UPPER;
      w1 = q;
    } else {
      const q = (t - 0.36) / 0.26;
      cy = THREE.MathUtils.lerp(1.08, 1.38, Math.sin(q * Math.PI * 0.55));
      cz = THREE.MathUtils.lerp(0.05, 0.19, q);
      rx = THREE.MathUtils.lerp(0.246, 0.275, Math.sin(q * Math.PI * 0.72));
      if (q > 0.65) rx = THREE.MathUtils.lerp(0.265, 0.12, (q - 0.65) / 0.35);
      rz = THREE.MathUtils.lerp(0.195, 0.225, Math.sin(q * Math.PI * 0.65));
      if (q > 0.70) rz = THREE.MathUtils.lerp(0.205, 0.105, (q - 0.70) / 0.30);
      pitch = THREE.MathUtils.lerp(0.55, 0.96, q);
      b0 = BONE.SPINE_UPPER;
      w0 = 1.0;
      b1 = BONE.NECK;
      w1 = 0.0;
    }

    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);
    const ring: number[] = [];

    for (let ri = 0; ri <= radSeg; ri++) {
      const u = ri / radSeg;
      const ang = (u - 0.5) * Math.PI * 2;
      const sx = Math.sin(ang); // -1 right bare shoulder, +1 left strapped shoulder
      const sz = Math.cos(ang);

      let lx = sx * rx;
      let lz = sz * rz;
      let ly = 0;

      if (t >= 0.26) {
        const humpT = smoothstep(0.28, 0.54, t) * (1 - smoothstep(0.56, 0.68, t));
        if (sz < 0) {
          lz -= humpT * Math.pow(-sz, 0.75) * 0.138;
          ly += humpT * Math.pow(-sz, 0.9) * 0.135;
        } else if (Math.abs(sx) < 0.45 && t > 0.34 && t < 0.58) {
          lz -= 0.018 * (1 - Math.abs(sx) / 0.45);
        }
      }

      // Asymmetrical diagonal chest/shoulder tear: pulls neckline low on right side (sx < 0, sz > 0)
      // while draping cleanly up over the left shoulder (+X) and high dorsal hump (-Z)!
      if (k > 0.42 && sx < 0.25 && sz > -0.15) {
        const bareFactor = smoothstep(-0.6, 0.25, -sx) * smoothstep(-0.15, 0.65, sz);
        ly -= bareFactor * ((k - 0.42) / 0.58) * 0.24;
      }
      // Jagged frayed hem
      if (k < 0.20) {
        ly += (Math.sin(ang * 6.0) * 0.018 + Math.cos(ang * 11.0) * 0.010) * (1 - k / 0.20);
      }

      const wx = lx;
      const wy = cy + ly * cosP - lz * sinP;
      const wz = cz + ly * sinP + lz * cosP;
      ring.push(pushVertex(buf, wx, wy, wz, u, 1 - k, b0, w0, b1, w1));
    }
    rings.push(ring);
  }

  for (let si = 0; si < slices; si++) {
    stitchRings(buf, rings[si], rings[si + 1], radSeg, false);
  }
  return finalizeSkinnedGeometry(buf);
}

/**
 * Builds the dark forest-green shorts skinned seamlessly across Hips, ThighR, and ThighL
 * so the waistband and thigh cuffs flex naturally with every crouch and stride.
 */
function buildSkinnedShortsGeometry(radSeg: number): THREE.BufferGeometry {
  const buf = createBuffer();

  // Waistband + hip section
  const waistSlices = 7;
  const waistRings: number[][] = [];
  for (let si = 0; si <= waistSlices; si++) {
    const k = si / waistSlices; // 0 = hem of crotch/hips, 1 = elastic waistband top
    const cy = THREE.MathUtils.lerp(0.62, 0.80, k);
    const cz = THREE.MathUtils.lerp(-0.04, -0.02, k);
    const rx = THREE.MathUtils.lerp(0.185, 0.175, k);
    const rz = THREE.MathUtils.lerp(0.145, 0.138, k);
    const ring: number[] = [];
    for (let ri = 0; ri <= radSeg; ri++) {
      const u = ri / radSeg;
      const ang = (u - 0.5) * Math.PI * 2;
      const fold = 1 + Math.sin(ang * 7 + k * 4) * 0.025;
      ring.push(
        pushVertex(
          buf,
          Math.sin(ang) * rx * fold,
          cy,
          cz + Math.cos(ang) * rz * fold,
          u,
          THREE.MathUtils.lerp(0.45, 1.0, k),
          BONE.HIPS,
          1 - k * 0.18,
          BONE.SPINE_LOWER,
          k * 0.18
        )
      );
    }
    waistRings.push(ring);
  }
  for (let si = 0; si < waistSlices; si++) {
    stitchRings(buf, waistRings[si], waistRings[si + 1], radSeg, false);
  }

  // Left & Right loose short pant legs covering upper thighs
  for (const sideSign of [-1, 1] as const) {
    const bThigh = sideSign < 0 ? BONE.THIGH_R : BONE.THIGH_L;
    const legSlices = 5;
    const legRings: number[][] = [];
    for (let si = 0; si <= legSlices; si++) {
      const k = si / legSlices; // 0 = bottom cuff above knee, 1 = hip overlap
      const cx = sideSign * THREE.MathUtils.lerp(0.122, 0.102, k);
      const cy = THREE.MathUtils.lerp(0.49, 0.69, k);
      const cz = THREE.MathUtils.lerp(0.065, -0.02, k);
      const rx = THREE.MathUtils.lerp(0.096, 0.098, k);
      const rz = THREE.MathUtils.lerp(0.098, 0.102, k);
      const ring: number[] = [];
      for (let ri = 0; ri <= radSeg; ri++) {
        const u = ri / radSeg;
        const a = (u - 0.5) * Math.PI * 2;
        const fold = 1 + Math.sin(a * 5 + k * 2) * 0.03;
        ring.push(
          pushVertex(
            buf,
            cx + Math.sin(a) * rx * fold,
            cy,
            cz + Math.cos(a) * rz * fold,
            u,
            THREE.MathUtils.lerp(0.02, 0.55, k),
            bThigh,
            1 - k * 0.45,
            BONE.HIPS,
            k * 0.45
          )
        );
      }
      legRings.push(ring);
    }
    for (let si = 0; si < legSlices; si++) {
      stitchRings(buf, legRings[si], legRings[si + 1], radSeg, false);
    }
  }

  return finalizeSkinnedGeometry(buf);
}

/**
 * Builds the hinged bloody mandible + sculpted jaw/chin geometry bound to Head/Jaw bones.
 */
function buildSkinnedJawGeometry(radSeg: number): THREE.BufferGeometry {
  const buf = createBuffer();
  const rings: number[][] = [];
  const slices = 8;

  for (let si = 0; si <= slices; si++) {
    const k = si / slices; // 0 = lower chin point, 1 = jaw socket under ears
    const cy = THREE.MathUtils.lerp(1.095, 1.165, k);
    const cz = THREE.MathUtils.lerp(0.415, 0.385, k);
    const rx = THREE.MathUtils.lerp(0.042, 0.078, Math.sin(k * Math.PI * 0.6));
    const rz = THREE.MathUtils.lerp(0.054, 0.088, Math.sin(k * Math.PI * 0.6));
    const ring: number[] = [];
    for (let ri = 0; ri <= radSeg; ri++) {
      const u = ri / radSeg;
      const a = (u - 0.5) * Math.PI * 2;
      const lx = Math.sin(a) * rx;
      const lz = Math.cos(a) * rz;
      ring.push(
        pushVertex(
          buf,
          lx,
          cy,
          cz + lz,
          THREE.MathUtils.lerp(0.42, 0.58, u),
          THREE.MathUtils.lerp(0.77, 0.81, k),
          BONE.JAW,
          1 - k * 0.25,
          BONE.HEAD,
          k * 0.25
        )
      );
    }
    rings.push(ring);
  }
  for (let si = 0; si < slices; si++) {
    stitchRings(buf, rings[si], rings[si + 1], radSeg, false);
  }
  capRing(buf, rings[0], radSeg, 0, 1.09, 0.415, 0.5, 0.77, BONE.JAW, 1, 0, 0, false);
  return finalizeSkinnedGeometry(buf);
}

/**
 * Builds rounded anatomical teeth crowns (not pointy cartoon cones!) arranged along an arc.
 */
function buildRealisticTeethRow(
  toothMat: THREE.Material,
  upper: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const g = new THREE.Group();
  const baseCrownGeo = new THREE.CapsuleGeometry(0.0046, 0.011, 4, 7);
  disposables.push(baseCrownGeo);

  const count = 10;
  for (let i = 0; i < count; i++) {
    const frac = i / (count - 1) - 0.5; // -0.5 .. +0.5
    const ang = frac * Math.PI * 0.92;
    const isCanine = i === 2 || i === 7;
    const isIncisor = i >= 3 && i <= 6;
    const tooth = new THREE.Mesh(baseCrownGeo, toothMat);
    tooth.position.set(
      Math.sin(ang) * 0.044,
      upper ? -0.004 : 0.004,
      Math.cos(ang) * 0.046
    );
    tooth.rotation.z = (i - 4.5) * 0.03;
    tooth.rotation.x = upper ? 0.14 : -0.14;
    tooth.scale.set(
      isIncisor ? 1.15 : 0.95,
      isCanine ? 1.32 : isIncisor ? 1.02 : 0.90,
      0.85
    );
    g.add(tooth);
  }
  return g;
}

/**
 * Builds curved alpha-tested matted hair cards around the receding hairline & back of skull.
 */
function buildHairCardLayer(
  hairMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const group = new THREE.Group();
  const cardGeo = new THREE.PlaneGeometry(0.068, 0.088, 3, 4);
  const pos = cardGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    // Curve lock backward along skull contour
    pos.setZ(i, pos.getZ(i) - Math.pow((0.044 - y) / 0.088, 2) * 0.024);
  }
  pos.needsUpdate = true;
  cardGeo.computeVertexNormals();
  disposables.push(cardGeo);

  const rng = makeRng(30912);
  // Temple arcs, sideburns, upper receding fringe & rear nape
  const placements: Array<[number, number, number, number, number, number]> = [];
  for (let i = 0; i < 18; i++) {
    const a = ((i / 17) - 0.5) * Math.PI * 1.35 + Math.PI; // wraps around back & temples, leaves forehead bald!
    const radX = 0.106;
    const radZ = 0.128;
    const x = Math.sin(a) * radX;
    const z = Math.cos(a) * radZ;
    placements.push([
      x,
      0.065 + (rng() - 0.5) * 0.035,
      z,
      -0.35 + (rng() - 0.5) * 0.25,
      a,
      (rng() - 0.5) * 0.35,
    ]);
  }
  // Upper side wisps
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      placements.push([
        s * (0.085 - k * 0.014),
        0.115 + (k % 2) * 0.015,
        0.02 - k * 0.035,
        -0.55,
        s * (1.25 + k * 0.25),
        s * 0.22,
      ]);
    }
  }

  for (const [px, py, pz, rx, ry, rz] of placements) {
    const card = new THREE.Mesh(cardGeo, hairMat);
    card.position.set(px, py, pz);
    card.rotation.set(rx, ry, rz);
    card.scale.set(0.85 + rng() * 0.45, 0.8 + rng() * 0.45, 1);
    group.add(card);
  }
  return group;
}

export class Floor2StalkerModel {
  public readonly root = new THREE.Group();

  private readonly bones: THREE.Bone[] = [];
  private readonly bindPos: THREE.Vector3[] = [];
  private readonly bindRot: THREE.Euler[] = [];
  private readonly skeleton: THREE.Skeleton;
  private readonly skinnedMeshes: THREE.SkinnedMesh[] = [];
  private readonly meshesCastShadow: THREE.Mesh[] = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];

  private walkPhase = 0;
  private smoothedSpeed = 0;

  constructor(quality: GraphicsQuality, isSoftwareGl: boolean) {
    this.root.name = 'Floor2Stalker';

    const radTorso = quality === 'low' ? 22 : quality === 'medium' ? 28 : 34;
    const radLimb = quality === 'low' ? 12 : quality === 'medium' ? 16 : 20;

    // -----------------------------------------------------------------------
    // 1. HIERARCHICAL ANATOMICAL BONE RIG IN CROUCHED HUNCHED BIND POSE
    // -----------------------------------------------------------------------
    const specs: Array<{ parent: number; pos: [number, number, number]; rot?: [number, number, number] }> = [
      /* 0  HIPS */        { parent: -1, pos: [0, 0.74, -0.04] },
      /* 1  SPINE_LOW */   { parent: 0, pos: [0, 0.14, 0.03] },
      /* 2  SPINE_UP */    { parent: 1, pos: [0, 0.24, 0.10] },
      /* 3  NECK */        { parent: 2, pos: [0, 0.06, 0.17] },
      /* 4  HEAD */        { parent: 3, pos: [0, 0.04, 0.09] },
      /* 5  JAW */         { parent: 4, pos: [0, -0.04, 0.03] },

      /* 6  CLAVICLE_R */  { parent: 2, pos: [-0.10, 0.18, 0.05] },
      /* 7  UPPER_ARM_R */ { parent: 6, pos: [-0.17, -0.08, 0.06] },
      /* 8  FOREARM_R */   { parent: 7, pos: [-0.01, -0.37, 0.02] },
      /* 9  HAND_R */      { parent: 8, pos: [0.00, -0.42, 0.04] },
      /* 10 FINGERS_R */   { parent: 9, pos: [0.00, -0.14, 0.01] },
      /* 11 THUMB_R */     { parent: 9, pos: [0.02, -0.05, 0.04] },

      /* 12 CLAVICLE_L */  { parent: 2, pos: [0.10, 0.18, 0.05] },
      /* 13 UPPER_ARM_L */ { parent: 12, pos: [0.17, -0.08, 0.06] },
      /* 14 FOREARM_L */   { parent: 13, pos: [0.01, -0.37, 0.02] },
      /* 15 HAND_L */      { parent: 14, pos: [0.00, -0.42, 0.04] },
      /* 16 FINGERS_L */   { parent: 15, pos: [0.00, -0.14, 0.01] },
      /* 17 THUMB_L */     { parent: 15, pos: [-0.02, -0.05, 0.04] },

      /* 18 THIGH_R */     { parent: 0, pos: [-0.115, -0.04, 0.00] },
      /* 19 SHIN_R */      { parent: 18, pos: [-0.01, -0.32, 0.16] },
      /* 20 FOOT_R */      { parent: 19, pos: [0.00, -0.32, -0.14] },
      /* 21 TOES_R */      { parent: 20, pos: [0.00, -0.04, 0.13] },

      /* 22 THIGH_L */     { parent: 0, pos: [0.115, -0.04, 0.00] },
      /* 23 SHIN_L */      { parent: 22, pos: [0.01, -0.32, 0.16] },
      /* 24 FOOT_L */      { parent: 23, pos: [0.00, -0.32, -0.14] },
      /* 25 TOES_L */      { parent: 24, pos: [0.00, -0.04, 0.13] },
    ];

    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      const bone = new THREE.Bone();
      bone.position.set(sp.pos[0], sp.pos[1], sp.pos[2]);
      if (sp.rot) bone.rotation.set(sp.rot[0], sp.rot[1], sp.rot[2]);
      this.bones.push(bone);
      this.bindPos.push(bone.position.clone());
      this.bindRot.push(bone.rotation.clone());
      if (sp.parent >= 0) {
        this.bones[sp.parent].add(bone);
      } else {
        this.root.add(bone);
      }
    }
    this.root.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(this.bones);

    // -----------------------------------------------------------------------
    // 2. HIGH-FIDELITY PBR MATERIALS & NORMAL/ROUGHNESS/CLEARCOAT MAPS
    // -----------------------------------------------------------------------
    const skinPbr = createUnifiedSkinPbrMaps();
    const eyeTex = createEyeballTextures();
    const shirtTex = createClothTextures('shirt');
    const shortsTex = createClothTextures('shorts');
    const hairTex = createHairCardTexture();

    for (const tex of [
      skinPbr.map,
      skinPbr.normalMap,
      skinPbr.roughnessMap,
      skinPbr.clearcoatMap,
      eyeTex.map,
      shirtTex.map,
      shirtTex.normalMap,
      shirtTex.alphaMap,
      shortsTex.map,
      shortsTex.normalMap,
      hairTex.map,
      hairTex.alphaMap,
    ]) {
      if (tex) this.disposables.push(tex);
    }

    const skinMat = new THREE.MeshPhysicalMaterial({
      map: skinPbr.map,
      normalMap: skinPbr.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: skinPbr.roughnessMap,
      roughness: 0.86,
      metalness: 0.02,
      sheen: 0.24,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color(0x9a887c),
      clearcoat: 0.92,
      clearcoatMap: skinPbr.clearcoatMap,
      clearcoatRoughness: 0.14,
    });

    const shirtMat = new THREE.MeshPhysicalMaterial({
      map: shirtTex.map,
      normalMap: shirtTex.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      alphaMap: shirtTex.alphaMap,
      alphaTest: 0.35,
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.72,
      sheenRoughness: 0.85,
      sheenColor: new THREE.Color(0xb8b0a2),
      side: THREE.DoubleSide,
    });

    const shortsMat = new THREE.MeshPhysicalMaterial({
      map: shortsTex.map,
      normalMap: shortsTex.normalMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughness: 0.88,
      metalness: 0.0,
      sheen: 0.55,
      sheenRoughness: 0.82,
      sheenColor: new THREE.Color(0x214a3f),
      side: THREE.DoubleSide,
    });

    const hairMat = new THREE.MeshStandardMaterial({
      map: hairTex.map,
      alphaMap: hairTex.alphaMap,
      alphaTest: 0.28,
      roughness: 0.76,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });

    const eyeMat = new THREE.MeshPhysicalMaterial({
      map: eyeTex.map,
      roughness: 0.08,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });

    const gumMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b0407,
      roughness: 0.22,
      clearcoat: 0.9,
      clearcoatRoughness: 0.15,
    });

    const toothMat = new THREE.MeshPhysicalMaterial({
      color: 0xafa17d,
      roughness: 0.36,
      clearcoat: 0.55,
      clearcoatRoughness: 0.2,
    });

    this.disposables.push(skinMat, shirtMat, shortsMat, hairMat, eyeMat, gumMat, toothMat);

    // -----------------------------------------------------------------------
    // 3. SEAMLESS SKINNED BODY + CLOTHING + HEAD/EYES/TEETH/HAIR RIG
    // -----------------------------------------------------------------------
    const registerSkinned = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
      this.disposables.push(geo);
      const sm = new THREE.SkinnedMesh(geo, mat);
      sm.frustumCulled = false;
      sm.bind(this.skeleton);
      this.root.add(sm);
      this.skinnedMeshes.push(sm);
      this.meshesCastShadow.push(sm);
      return sm;
    };

    registerSkinned(buildUnifiedCreatureBodyGeometry(radTorso, radLimb), skinMat);
    registerSkinned(buildSkinnedJawGeometry(Math.max(10, radLimb)), skinMat);
    registerSkinned(buildSkinnedTornShirtGeometry(radTorso), shirtMat);
    registerSkinned(buildSkinnedShortsGeometry(Math.max(12, radLimb)), shortsMat);

    // Sculpted anatomical ears parented to HEAD bone
    const earGeo = new THREE.SphereGeometry(0.022, 10, 10);
    earGeo.scale(0.38, 1.22, 0.78);
    this.disposables.push(earGeo);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.position.set(s * 0.128, 0.016, 0.012);
      ear.rotation.y = s * 0.28;
      this.bones[BONE.HEAD].add(ear);
    }

    // Photorealistic bloodshot eyes nestled deep inside orbital sockets (+Z rotated forward!)
    const eyeGeo = new THREE.SphereGeometry(0.0155, 14, 12);
    eyeGeo.rotateY(-Math.PI * 0.5); // Iris texture sits at +Z!
    this.disposables.push(eyeGeo);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(s * 0.044, 0.014, 0.124);
      this.bones[BONE.HEAD].add(eye);
    }

    // Upper & lower gums + contoured stained teeth rows
    const gumArchGeo = new THREE.TorusGeometry(0.044, 0.014, 8, 16, Math.PI);
    gumArchGeo.rotateX(Math.PI * 0.5);
    this.disposables.push(gumArchGeo);

    const upperGums = new THREE.Mesh(gumArchGeo, gumMat);
    upperGums.position.set(0, -0.052, 0.095);
    this.bones[BONE.HEAD].add(upperGums);

    const upperTeeth = buildRealisticTeethRow(toothMat, true, this.disposables);
    upperTeeth.position.set(0, -0.054, 0.095);
    this.bones[BONE.HEAD].add(upperTeeth);

    const lowerGums = new THREE.Mesh(gumArchGeo, gumMat);
    lowerGums.position.set(0, -0.022, 0.068);
    this.bones[BONE.JAW].add(lowerGums);

    const lowerTeeth = buildRealisticTeethRow(toothMat, false, this.disposables);
    lowerTeeth.position.set(0, -0.020, 0.068);
    this.bones[BONE.JAW].add(lowerTeeth);

    // Matted reddish-brown receding hair cards attached to HEAD bone
    const hairLayer = buildHairCardLayer(hairMat, this.disposables);
    hairLayer.position.set(0, 0.025, 0.012);
    this.bones[BONE.HEAD].add(hairLayer);

    this.setQuality(quality, isSoftwareGl);
    this.updatePose(new THREE.Vector3(0, 5, 0), 0, 0, 'patrol', 0.016, 0, 0, 0, 0);
  }

  public setQuality(quality: GraphicsQuality, isSoftwareGl: boolean): void {
    const cast = !isSoftwareGl && quality !== 'low';
    for (const m of this.meshesCastShadow) {
      m.castShadow = cast;
      m.receiveShadow = cast;
    }
  }

  private resetBonesToBind(): void {
    for (let i = 0; i < this.bones.length; i++) {
      this.bones[i].position.copy(this.bindPos[i]);
      this.bones[i].rotation.copy(this.bindRot[i]);
    }
  }

  public updatePose(
    position: THREE.Vector3,
    yaw: number,
    moveSpeed: number,
    animState: StalkerAnimState,
    dt: number,
    elapsed: number,
    attackPhase: number,
    inspectYawOffset = 0,
    inspectTilt = 0
  ): void {
    this.root.position.copy(position);
    this.root.rotation.y = yaw;

    this.smoothedSpeed = THREE.MathUtils.damp(this.smoothedSpeed, moveSpeed, 11, dt);
    const isMoving = this.smoothedSpeed > 0.15;
    const strideRate = animState === 'chase' ? 3.05 : 2.25;
    if (isMoving) {
      this.walkPhase += Math.max(1.15, this.smoothedSpeed) * strideRate * dt;
    } else {
      this.walkPhase += dt * 1.65;
    }

    const s = Math.sin(this.walkPhase);
    const c = Math.cos(this.walkPhase);
    const moveBlend = THREE.MathUtils.clamp(this.smoothedSpeed / 2.2, 0, 1);
    const chaseBlend = animState === 'chase' ? 1 : 0;

    this.resetBonesToBind();

    // -----------------------------------------------------------------------
    // 1. HIPS & SPINE HUNCH BREATHING / WEIGHT SHIFT (RELATIVE TO BIND POSE!)
    // -----------------------------------------------------------------------
    const bob = isMoving
      ? Math.abs(s) * (0.042 + chaseBlend * 0.03) * moveBlend
      : Math.sin(elapsed * 2.8) * 0.010;
    const crouchDelta = animState === 'chase' ? -0.025 : animState === 'inspect' ? 0.02 : 0.0;
    this.bones[BONE.HIPS].position.y += bob + crouchDelta;
    this.bones[BONE.HIPS].rotation.z = isMoving
      ? s * 0.065 * moveBlend
      : Math.sin(elapsed * 1.4) * 0.02;
    this.bones[BONE.HIPS].rotation.y = isMoving ? c * 0.08 * moveBlend : 0;

    const breathHeave = Math.sin(elapsed * (3.6 + chaseBlend * 4.4)) * 0.028;
    const spinePitchAdd =
      (animState === 'chase' ? 0.14 : animState === 'inspect' ? -0.10 - inspectTilt * 0.08 : 0) +
      breathHeave +
      (isMoving ? c * 0.04 * moveBlend : 0);

    this.bones[BONE.SPINE_LOWER].rotation.x = spinePitchAdd * 0.45;
    this.bones[BONE.SPINE_UPPER].rotation.x = spinePitchAdd * 0.65;
    this.bones[BONE.SPINE_UPPER].rotation.y =
      (isMoving ? -s * 0.10 * moveBlend : 0) + inspectYawOffset * 0.25;

    // -----------------------------------------------------------------------
    // 2. NECK, HEAD TWITCHES & BLOODIED HINGED JAW
    // -----------------------------------------------------------------------
    const headRoll =
      animState === 'inspect'
        ? Math.sin(elapsed * 6.4) * 0.11 + inspectTilt * 0.16
        : Math.sin(elapsed * 3.5) * 0.055 + Math.sin(elapsed * 11.1) * 0.025;
    const headYaw =
      animState === 'inspect'
        ? inspectYawOffset * 0.72
        : animState === 'chase'
        ? Math.sin(elapsed * 8.6) * 0.06
        : Math.sin(elapsed * 1.8) * 0.18;

    this.bones[BONE.NECK].rotation.x = -spinePitchAdd * 0.65;
    this.bones[BONE.HEAD].rotation.set(
      animState === 'chase' ? -0.12 : 0.05,
      headYaw,
      headRoll
    );

    // Hinge mouth open aggressively during chase & slash!
    const jawOpen =
      attackPhase > 0
        ? 0.46
        : animState === 'chase'
        ? 0.34 + Math.sin(elapsed * 13.5) * 0.08
        : animState === 'inspect'
        ? 0.14 + Math.abs(Math.sin(elapsed * 5.0)) * 0.09
        : 0.06 + Math.max(0, Math.sin(elapsed * 3.2)) * 0.06;
    this.bones[BONE.JAW].rotation.x = jawOpen;

    // -----------------------------------------------------------------------
    // 3. FLUID LEGS & BARE FEET STRIDE
    // -----------------------------------------------------------------------
    const legStride = (0.42 + chaseBlend * 0.22) * moveBlend;
    const poseLeg = (
      bThigh: number,
      bShin: number,
      bFoot: number,
      bToes: number,
      swing: number,
      phaseOff: number
    ) => {
      const lift = Math.max(0, Math.sin(this.walkPhase + phaseOff)) * moveBlend;
      this.bones[bThigh].rotation.x = -swing * 0.85 - lift * 0.28;
      this.bones[bShin].rotation.x = swing * 0.48 + lift * 0.36;
      this.bones[bFoot].rotation.x = swing * 0.36 - lift * 0.12;
      this.bones[bToes].rotation.x = lift * 0.24;
    };
    poseLeg(BONE.THIGH_R, BONE.SHIN_R, BONE.FOOT_R, BONE.TOES_R, s * legStride, 0);
    poseLeg(BONE.THIGH_L, BONE.SHIN_L, BONE.FOOT_L, BONE.TOES_L, -s * legStride, Math.PI);

    // -----------------------------------------------------------------------
    // 4. ELONGATED ARMS, CLAWED HANDS & BRUTAL DOUBLE-SLASH ANIMATION
    // -----------------------------------------------------------------------
    let rShX = -spinePitchAdd * 0.85 + (isMoving ? -s * 0.30 * moveBlend : Math.sin(elapsed * 1.7) * 0.05);
    let lShX = -spinePitchAdd * 0.85 + (isMoving ? s * 0.30 * moveBlend : -Math.sin(elapsed * 1.7) * 0.05);
    let rShZ = -0.05 - chaseBlend * 0.10;
    let lShZ = 0.05 + chaseBlend * 0.10;
    let rElbX = -0.10 - chaseBlend * 0.34;
    let lElbX = -0.10 - chaseBlend * 0.34;
    let fingerCurl = chaseBlend * 0.22;

    if (animState === 'chase') {
      rShX -= 0.52;
      lShX -= 0.52;
    }

    if (attackPhase > 0) {
      if (attackPhase < 0.32) {
        const w = attackPhase / 0.32;
        rShX = THREE.MathUtils.lerp(rShX, -1.95, w);
        rShZ = THREE.MathUtils.lerp(rShZ, -0.28, w);
        rElbX = THREE.MathUtils.lerp(rElbX, -0.75, w);
        lShX = THREE.MathUtils.lerp(lShX, -1.55, w);
        fingerCurl = -0.18;
      } else {
        const sw = Math.sin(((attackPhase - 0.32) / 0.68) * Math.PI);
        rShX = -1.95 + sw * 1.85;
        rShZ = -0.28 + sw * 0.50;
        rElbX = -0.75 + sw * 0.62;
        lShX = -1.55 + sw * 1.45;
        lShZ = 0.26 - sw * 0.45;
        fingerCurl = 0.42 * sw;
        this.bones[BONE.SPINE_UPPER].rotation.x += sw * 0.22;
      }
    }

    this.bones[BONE.UPPER_ARM_R].rotation.set(rShX, 0, rShZ);
    this.bones[BONE.FOREARM_R].rotation.set(rElbX, 0, 0.05);
    this.bones[BONE.HAND_R].rotation.set(0.12, 0, -0.06);
    this.bones[BONE.FINGERS_R].rotation.z = -fingerCurl * 0.7;
    this.bones[BONE.THUMB_R].rotation.x = -fingerCurl * 0.45;

    this.bones[BONE.UPPER_ARM_L].rotation.set(lShX, 0, lShZ);
    this.bones[BONE.FOREARM_L].rotation.set(lElbX, 0, -0.05);
    this.bones[BONE.HAND_L].rotation.set(0.12, 0, 0.06);
    this.bones[BONE.FINGERS_L].rotation.z = fingerCurl * 0.7;
    this.bones[BONE.THUMB_L].rotation.x = -fingerCurl * 0.45;
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
  }
}
