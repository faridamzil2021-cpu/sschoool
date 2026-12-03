import * as THREE from 'three';
import { HorrorAudio } from '../audio/horrorAudio';
import {
  FLOOR_HEIGHT,
  FloorId,
  PhoneAppId,
  PhoneMessageEntry,
  PhonePhotoEntry,
  PhoneSettings,
  SnakeAIState,
} from '../types';

// ============================================================================
// FEATURE 2: THE HAUNTED MIRROR
// ============================================================================
export type MirrorAnomalyKind =
  | 'normal'
  | 'independent_move'
  | 'snake_behind'
  | 'head_snap'
  | 'vanish';

export interface HauntedMirrorInstance {
  id: string;
  floor: 1 | 2 | 3;
  zone: string;
  position: THREE.Vector3;
  normal: THREE.Vector3;
  rotY: number;
  glassMesh: THREE.Mesh;
  canvas: HTMLCanvasElement | null;
  ctx: CanvasRenderingContext2D | null;
  texture: THREE.CanvasTexture | null;
  anomaly: MirrorAnomalyKind;
  anomalyUntil: number;
  lastRedrawAt: number;
  triggeredCount: number;
}

export class HauntedMirrorSystem {
  public readonly root = new THREE.Group();
  public readonly mirrors: HauntedMirrorInstance[] = [];
  public activeGlitchIntensity = 0;

  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  private nextAnomalyAt = 22.0;

  constructor() {
    const specs: Array<{ id: string; floor: 1 | 2 | 3; zone: string; x: number; z: number; rotY: number }> = [
      { id: 'mirror_f1_west_rest', floor: 1, zone: 'West Restrooms (1F)', x: -28.0, z: 9.56, rotY: Math.PI },
      { id: 'mirror_f1_dean_hall', floor: 1, zone: "Dean's Office (1F)", x: 21.24, z: -0.5, rotY: Math.PI / 2 },
      { id: 'mirror_f2_west_rest', floor: 2, zone: 'West Restrooms (2F)', x: -28.0, z: 9.56, rotY: Math.PI },
      { id: 'mirror_f2_faculty', floor: 2, zone: 'Faculty Study Office (2F)', x: -21.24, z: -1.65, rotY: -Math.PI / 2 },
      { id: 'mirror_f3_west_rest', floor: 3, zone: 'West Restrooms (3F)', x: -28.0, z: 9.56, rotY: Math.PI },
      { id: 'mirror_f3_detention', floor: 3, zone: 'Detention Classroom 307', x: 21.24, z: -0.5, rotY: Math.PI / 2 },
    ];

    const frameGeo = new THREE.BoxGeometry(2.04, 1.56, 0.08);
    const glassGeo = new THREE.PlaneGeometry(1.84, 1.36);
    const shelfGeo = new THREE.BoxGeometry(2.04, 0.06, 0.22);
    this.geos.push(frameGeo, glassGeo, shelfGeo);

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x1d232b,
      roughness: 0.42,
      metalness: 0.72,
    });
    this.mats.push(frameMat);

    for (const spec of specs) {
      const floorY = (spec.floor - 1) * FLOOR_HEIGHT;
      const grp = new THREE.Group();
      grp.position.set(spec.x, floorY + 1.72, spec.z);
      grp.rotation.y = spec.rotY;

      const frame = new THREE.Mesh(frameGeo, frameMat);
      frame.position.z = -0.02;
      const shelf = new THREE.Mesh(shelfGeo, frameMat);
      shelf.position.set(0, -0.80, 0.08);

      let canvas: HTMLCanvasElement | null = null;
      let ctx: CanvasRenderingContext2D | null = null;
      let tex: THREE.CanvasTexture | null = null;
      if (typeof document !== 'undefined') {
        canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 192;
        ctx = canvas.getContext('2d');
        tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
      }

      const glassMat = new THREE.MeshStandardMaterial({
        color: 0x9cb3c9,
        map: tex,
        emissive: new THREE.Color(0x1e2c3a),
        emissiveMap: tex,
        emissiveIntensity: 0.52,
        roughness: 0.14,
        metalness: 0.65,
      });
      this.mats.push(glassMat);

      const glassMesh = new THREE.Mesh(glassGeo, glassMat);
      glassMesh.position.z = 0.03;

      grp.add(frame, shelf, glassMesh);
      this.root.add(grp);

      const normal = new THREE.Vector3(Math.sin(spec.rotY), 0, Math.cos(spec.rotY));
      const inst: HauntedMirrorInstance = {
        id: spec.id,
        floor: spec.floor,
        zone: spec.zone,
        position: new THREE.Vector3(spec.x, floorY + 1.72, spec.z),
        normal,
        rotY: spec.rotY,
        glassMesh,
        canvas,
        ctx,
        texture: tex,
        anomaly: 'normal',
        anomalyUntil: -1,
        lastRedrawAt: -10,
        triggeredCount: 0,
      };
      this.redrawMirrorCanvas(inst, 0, 0, 0, true, 0);
      this.mirrors.push(inst);
    }
  }

  public reset(): void {
    this.activeGlitchIntensity = 0;
    this.nextAnomalyAt = 20.0;
    for (const m of this.mirrors) {
      m.anomaly = 'normal';
      m.anomalyUntil = -1;
      m.lastRedrawAt = -10;
      m.triggeredCount = 0;
      this.redrawMirrorCanvas(m, 0, 0, 0, true, 0);
    }
  }

  public triggerAnomalyOnNearest(
    playerPos: THREE.Vector3,
    elapsed: number,
    kind?: MirrorAnomalyKind,
    audio?: HorrorAudio
  ): HauntedMirrorInstance | null {
    let best: HauntedMirrorInstance | null = null;
    let bestD = 999;
    for (const m of this.mirrors) {
      if (Math.abs(m.position.y - (playerPos.y + 1.65)) > 2.5) continue;
      const d = m.position.distanceTo(playerPos);
      if (d < bestD) {
        bestD = d;
        best = m;
      }
    }
    if (!best) return null;
    const pool: MirrorAnomalyKind[] = ['independent_move', 'snake_behind', 'head_snap', 'vanish'];
    best.anomaly = kind ?? pool[Math.floor(Math.random() * pool.length)];
    best.anomalyUntil = elapsed + (best.anomaly === 'snake_behind' ? 4.8 : 3.6);
    best.triggeredCount++;
    this.activeGlitchIntensity = 0.85;
    audio?.playMirrorGlitchCue(best.position);
    return best;
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerYaw: number,
    cameraForward: THREE.Vector3,
    flashlightOn: boolean,
    audio: HorrorAudio
  ): void {
    this.activeGlitchIntensity = Math.max(0, this.activeGlitchIntensity - dt * 0.65);

    let closestMirror: HauntedMirrorInstance | null = null;
    let closestDist = 14.0;
    for (const m of this.mirrors) {
      if (m.anomaly !== 'normal' && elapsed >= m.anomalyUntil) {
        m.anomaly = 'normal';
      }
      if (Math.abs(m.position.y - (playerPos.y + 1.65)) > 2.6) continue;
      const d = Math.hypot(m.position.x - playerPos.x, m.position.z - playerPos.z);
      if (d < closestDist) {
        closestDist = d;
        closestMirror = m;
      }
    }

    if (!closestMirror) return;

    // Check if player is facing the mirror face
    const toMX = closestMirror.position.x - playerPos.x;
    const toMZ = closestMirror.position.z - playerPos.z;
    const mLen = Math.max(0.01, Math.hypot(toMX, toMZ));
    const lookDot = (toMX / mLen) * cameraForward.x + (toMZ / mLen) * cameraForward.z;
    const frontDot = (-toMX / mLen) * closestMirror.normal.x + (-toMZ / mLen) * closestMirror.normal.z;
    const playerViewingMirror = lookDot > 0.45 && frontDot > 0.25 && closestDist < 9.5;

    if (playerViewingMirror && closestMirror.anomaly === 'normal' && elapsed >= this.nextAnomalyAt) {
      this.nextAnomalyAt = elapsed + 28 + Math.random() * 24;
      if (Math.random() < 0.72) {
        const pool: MirrorAnomalyKind[] = ['snake_behind', 'independent_move', 'head_snap', 'vanish'];
        closestMirror.anomaly = pool[Math.floor(Math.random() * pool.length)];
        closestMirror.anomalyUntil = elapsed + (closestMirror.anomaly === 'snake_behind' ? 4.6 : 3.4);
        closestMirror.triggeredCount++;
        this.activeGlitchIntensity = 0.85;
        audio.playMirrorGlitchCue(closestMirror.position);
      }
    }

    if (closestMirror.anomaly !== 'normal') {
      this.activeGlitchIntensity = Math.max(this.activeGlitchIntensity, 0.42);
    }

    // Throttle live Canvas2D mirror redraws (~20Hz) for crisp performance
    if (elapsed - closestMirror.lastRedrawAt >= 0.05) {
      closestMirror.lastRedrawAt = elapsed;
      const lateralOffset = THREE.MathUtils.clamp(
        ((playerPos.x - closestMirror.position.x) * Math.cos(closestMirror.rotY) -
          (playerPos.z - closestMirror.position.z) * Math.sin(closestMirror.rotY)) /
          3.2,
        -0.75,
        0.75
      );
      const yawRel = ((playerYaw - closestMirror.rotY + Math.PI) % (Math.PI * 2)) - Math.PI;
      this.redrawMirrorCanvas(
        closestMirror,
        lateralOffset,
        yawRel,
        THREE.MathUtils.clamp(1 - closestDist / 10, 0.15, 1),
        flashlightOn,
        elapsed
      );
    }
  }

  private redrawMirrorCanvas(
    m: HauntedMirrorInstance,
    latNorm: number,
    yawRel: number,
    closeness: number,
    flashlightOn: boolean,
    elapsed: number
  ): void {
    const ctx = m.ctx;
    if (!ctx || !m.texture) return;
    const W = 256;
    const H = 192;

    // Dark mottled aged-mirror glass backdrop
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, m.anomaly === 'snake_behind' ? '#0f1721' : '#131d28');
    grad.addColorStop(0.55, '#0c131c');
    grad.addColorStop(1, '#060a0f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle tile corridor reflection lines in background
    ctx.strokeStyle = 'rgba(130, 165, 200, 0.12)';
    ctx.lineWidth = 1;
    for (let x = 24; x < W; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 20);
      ctx.lineTo(x + (x - W * 0.5) * 0.25, H - 18);
      ctx.stroke();
    }

    // Serpent looming behind reflection during 'snake_behind' anomaly
    if (m.anomaly === 'snake_behind') {
      const rise = 0.85 + Math.sin(elapsed * 5.2) * 0.08;
      const sx = W * 0.5 + Math.sin(elapsed * 2.2) * 14;
      const sy = H * 0.34;
      ctx.save();
      ctx.fillStyle = 'rgba(18, 6, 10, 0.92)';
      ctx.beginPath();
      ctx.ellipse(sx, sy + 42, 44 * rise, 66 * rise, 0, 0, Math.PI * 2);
      ctx.fill();
      // Horned serpent head silhouette
      ctx.beginPath();
      ctx.ellipse(sx, sy, 28, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(sx - 16, sy - 14);
      ctx.lineTo(sx - 28, sy - 38);
      ctx.lineTo(sx - 6, sy - 18);
      ctx.moveTo(sx + 16, sy - 14);
      ctx.lineTo(sx + 28, sy - 38);
      ctx.lineTo(sx + 6, sy - 18);
      ctx.fill();
      // Glowing amber-crimson eyes in mirror
      ctx.fillStyle = '#ff3b30';
      ctx.beginPath();
      ctx.arc(sx - 10, sy - 2, 3.8, 0, Math.PI * 2);
      ctx.arc(sx + 10, sy - 2, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Player silhouette reflection (unless vanished!)
    if (m.anomaly !== 'vanish') {
      let rx = W * 0.5 + latNorm * 58;
      let headTilt = Math.sin(yawRel) * 7;
      let armRaise = 0;

      if (m.anomaly === 'independent_move') {
        rx += Math.sin(elapsed * 2.6) * 28;
        armRaise = 22 + Math.sin(elapsed * 4.5) * 8;
      } else if (m.anomaly === 'head_snap') {
        headTilt = (Math.sin(elapsed * 18) > 0 ? 1 : -1) * 18;
      }

      const scale = 0.62 + closeness * 0.48;
      const bodyTop = H - 104 * scale;

      // Flashlight glow reflection
      if (flashlightOn) {
        const rg = ctx.createRadialGradient(rx + 14 * scale, bodyTop + 26 * scale, 2, rx, bodyTop + 26 * scale, 54 * scale);
        rg.addColorStop(0, 'rgba(215, 232, 255, 0.34)');
        rg.addColorStop(1, 'rgba(215, 232, 255, 0)');
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, W, H);
      }

      // Shoulders & torso
      ctx.fillStyle = m.anomaly === 'independent_move' ? 'rgba(12, 16, 22, 0.96)' : 'rgba(28, 38, 52, 0.9)';
      ctx.beginPath();
      ctx.roundRect(rx - 22 * scale, bodyTop + 18 * scale, 44 * scale, 86 * scale, 10);
      ctx.fill();

      if (armRaise > 0) {
        ctx.strokeStyle = 'rgba(20, 26, 34, 0.95)';
        ctx.lineWidth = 8 * scale;
        ctx.beginPath();
        ctx.moveTo(rx + 18 * scale, bodyTop + 26 * scale);
        ctx.lineTo(rx + 36 * scale, bodyTop - armRaise * scale);
        ctx.stroke();
      }

      // Head
      ctx.beginPath();
      ctx.arc(rx + headTilt * 0.35, bodyTop + 4 * scale, 15 * scale, 0, Math.PI * 2);
      ctx.fill();

      // Head-snap creepy glowing pinpoint stare
      if (m.anomaly === 'head_snap') {
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(rx - 5 * scale, bodyTop + 2 * scale, 2.3, 0, Math.PI * 2);
        ctx.arc(rx + 5 * scale, bodyTop + 2 * scale, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Vanished reflection: blood smudge & hairline cracks
      ctx.strokeStyle = 'rgba(145, 28, 36, 0.55)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(W * 0.45, H * 0.42);
      ctx.lineTo(W * 0.54, H * 0.68);
      ctx.stroke();
    }

    // Cracks & aged silvering vignette + subtle horizontal distortion during glitch
    if (m.anomaly !== 'normal') {
      ctx.fillStyle = 'rgba(220, 38, 38, 0.08)';
      for (let y = 0; y < H; y += 6) {
        if ((y + Math.floor(elapsed * 30)) % 12 === 0) {
          ctx.fillRect(0, y, W, 2);
        }
      }
    }
    ctx.strokeStyle = 'rgba(180, 200, 220, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(14, 16);
    ctx.lineTo(46, 52);
    ctx.lineTo(62, 46);
    ctx.moveTo(W - 20, H - 18);
    ctx.lineTo(W - 58, H - 48);
    ctx.stroke();

    m.texture.needsUpdate = true;
  }

  public dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    for (const mr of this.mirrors) mr.texture?.dispose();
  }
}

// ============================================================================
// FEATURE 4: CHANGING WALL & BLACKBOARD MESSAGES
// ============================================================================
export interface DynamicWallMessage {
  id: string;
  floor: 1 | 2 | 3;
  zone: string;
  position: THREE.Vector3;
  normal: THREE.Vector3;
  mesh: THREE.Mesh;
  canvas: HTMLCanvasElement | null;
  ctx: CanvasRenderingContext2D | null;
  texture: THREE.CanvasTexture | null;
  text: string;
  stage: number;
  wasObserved: boolean;
  lookAwayAccum: number;
  playerInsideLast: boolean;
  revisitCount: number;
}

const WALL_MESSAGE_POOL = [
  'IT IS BEHIND YOU',
  "DON'T TRUST THE VOICES",
  'YOU ARE NOT ALONE',
  'IT KNOWS WHERE YOU ARE',
  'RUN BEFORE IT FINDS YOU',
  'DO NOT LOOK AWAY',
  'THE WALLS ARE WATCHING',
  'NO EXIT ON THIS FLOOR',
];

const INITIAL_WALL_MESSAGES = [
  'STAY QUIET IN THE HALLS',
  'ALL EXITS SEALED',
  'CHECK THE LOCKERS CAREFULLY',
  'LOCKDOWN PROTOCOL ACTIVE',
];

export class ChangingWallMessagesSystem {
  public readonly root = new THREE.Group();
  public readonly messages: DynamicWallMessage[] = [];

  private geo: THREE.PlaneGeometry;
  private mats: THREE.Material[] = [];

  constructor() {
    this.geo = new THREE.PlaneGeometry(2.35, 1.05);

    const specs: Array<{
      id: string;
      floor: 1 | 2 | 3;
      zone: string;
      x: number;
      yOff: number;
      z: number;
      rotY: number;
    }> = [
      { id: 'wmsg_f1_rec', floor: 1, zone: 'Reception & Main Foyer', x: -14.78, yOff: 1.85, z: 28.0, rotY: Math.PI / 2 },
      { id: 'wmsg_f1_west', floor: 1, zone: 'West Side Hall (1F)', x: -40.78, yOff: 1.9, z: 2.0, rotY: Math.PI / 2 },
      { id: 'wmsg_f1_r101', floor: 1, zone: 'Classroom 101', x: -63.0, yOff: 1.85, z: 0.22, rotY: 0 },
      { id: 'wmsg_f1_lock', floor: 1, zone: 'Locker Hall', x: -21.22, yOff: 1.9, z: 30.0, rotY: -Math.PI / 2 },
      { id: 'wmsg_f2_north', floor: 2, zone: '2F North Corridor', x: 0.0, yOff: 1.85, z: -20.28, rotY: 0 },
      { id: 'wmsg_f2_r201', floor: 2, zone: 'Classroom 201', x: -0.22, yOff: 1.85, z: 32.0, rotY: -Math.PI / 2 },
      { id: 'wmsg_f2_bio', floor: 2, zone: 'Biology & Containment Lab', x: -21.22, yOff: 1.9, z: 28.0, rotY: -Math.PI / 2 },
      { id: 'wmsg_f2_lib', floor: 2, zone: 'Main Library', x: 49.78, yOff: 1.85, z: -28.0, rotY: -Math.PI / 2 },
      { id: 'wmsg_f3_south', floor: 3, zone: '3F South Corridor', x: -12.0, yOff: 1.85, z: 20.28, rotY: Math.PI },
      { id: 'wmsg_f3_art', floor: 3, zone: 'Art Studio (3F)', x: -0.22, yOff: 1.85, z: 34.0, rotY: -Math.PI / 2 },
      { id: 'wmsg_f3_phys', floor: 3, zone: 'Physics Lab 302', x: -21.22, yOff: 1.85, z: -30.0, rotY: -Math.PI / 2 },
      { id: 'wmsg_f3_307', floor: 3, zone: 'Detention Classroom 307', x: 21.22, yOff: 1.85, z: -1.0, rotY: Math.PI / 2 },
    ];

    specs.forEach((s, idx) => {
      const floorY = (s.floor - 1) * FLOOR_HEIGHT;
      let canvas: HTMLCanvasElement | null = null;
      let ctx: CanvasRenderingContext2D | null = null;
      let tex: THREE.CanvasTexture | null = null;
      if (typeof document !== 'undefined') {
        canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 224;
        ctx = canvas.getContext('2d');
        tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
      }

      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      this.mats.push(mat);

      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.position.set(s.x, floorY + s.yOff, s.z);
      mesh.rotation.y = s.rotY;
      this.root.add(mesh);

      const initialText = INITIAL_WALL_MESSAGES[idx % INITIAL_WALL_MESSAGES.length];
      const msg: DynamicWallMessage = {
        id: s.id,
        floor: s.floor,
        zone: s.zone,
        position: new THREE.Vector3(s.x, floorY + s.yOff, s.z),
        normal: new THREE.Vector3(Math.sin(s.rotY), 0, Math.cos(s.rotY)),
        mesh,
        canvas,
        ctx,
        texture: tex,
        text: initialText,
        stage: 0,
        wasObserved: false,
        lookAwayAccum: 0,
        playerInsideLast: false,
        revisitCount: 0,
      };
      this.paintMessage(msg, false);
      this.messages.push(msg);
    });
  }

  public reset(): void {
    this.messages.forEach((m, idx) => {
      m.stage = 0;
      m.wasObserved = false;
      m.lookAwayAccum = 0;
      m.playerInsideLast = false;
      m.revisitCount = 0;
      m.text = INITIAL_WALL_MESSAGES[idx % INITIAL_WALL_MESSAGES.length];
      m.mesh.visible = true;
      this.paintMessage(m, false);
    });
  }

  public onKeyCollected(keyCount: number): void {
    for (let i = 0; i < this.messages.length; i++) {
      const m = this.messages[i];
      if (keyCount > m.stage) {
        m.stage = keyCount;
        m.text = WALL_MESSAGE_POOL[(i + keyCount * 2) % WALL_MESSAGE_POOL.length];
        m.mesh.visible = true;
        this.paintMessage(m, keyCount >= 2);
      }
    }
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    playerFloor: FloorId,
    cameraForward: THREE.Vector3,
    zoneName: string
  ): void {
    for (let i = 0; i < this.messages.length; i++) {
      const m = this.messages[i];
      if (m.floor !== playerFloor) {
        m.playerInsideLast = false;
        continue;
      }

      // Trigger message change when revisiting a room/zone
      const insideZone = zoneName === m.zone;
      if (insideZone && !m.playerInsideLast) {
        m.revisitCount++;
        if (m.revisitCount >= 2) {
          this.mutateMessage(m, true);
        }
      }
      m.playerInsideLast = insideZone;

      const dx = m.position.x - playerPos.x;
      const dz = m.position.z - playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 16) continue;

      const dot = (dx / Math.max(0.01, dist)) * cameraForward.x + (dz / Math.max(0.01, dist)) * cameraForward.z;
      const observed = dist < 11.5 && dot > 0.62;
      if (observed) {
        m.wasObserved = true;
        m.lookAwayAccum = 0;
      } else if (m.wasObserved && dot < 0.05) {
        // Looked away after seeing the wall writing
        m.lookAwayAccum += dt;
        if (m.lookAwayAccum > 1.6) {
          m.wasObserved = false;
          m.lookAwayAccum = 0;
          if (Math.random() < 0.65) {
            this.mutateMessage(m, true);
          } else {
            // Briefly vanish leaving blank dread
            m.text = '...';
            this.paintMessage(m, true);
          }
        }
      }
    }
  }

  public mutateMessage(m: DynamicWallMessage, intense = true): void {
    const idx = (WALL_MESSAGE_POOL.indexOf(m.text) + 1 + Math.floor(Math.random() * 3)) % WALL_MESSAGE_POOL.length;
    m.text = WALL_MESSAGE_POOL[Math.max(0, idx)];
    m.stage = Math.max(m.stage, 1);
    this.paintMessage(m, intense);
  }

  private paintMessage(m: DynamicWallMessage, intense: boolean): void {
    const ctx = m.ctx;
    if (!ctx || !m.texture) return;
    const W = 512;
    const H = 224;
    ctx.clearRect(0, 0, W, H);

    // Scratch marks & ominous coiled serpent eye symbol
    ctx.strokeStyle = intense ? 'rgba(185, 28, 28, 0.72)' : 'rgba(180, 185, 195, 0.45)';
    ctx.lineWidth = 3;
    for (let s = 0; s < 4; s++) {
      const sx = 34 + s * 11;
      ctx.beginPath();
      ctx.moveTo(sx, 28);
      ctx.lineTo(sx + 16, 108);
      ctx.stroke();
    }

    // Eye symbol on right
    ctx.beginPath();
    ctx.ellipse(W - 64, 58, 28, 13, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = intense ? '#dc2626' : '#cbd5e1';
    ctx.beginPath();
    ctx.ellipse(W - 64, 58, 4, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Handwritten jagged lettering
    ctx.font = 'bold 34px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = intense ? '#b91c1c' : '#d4d4d8';

    const words = m.text.split(' ');
    if (words.length <= 3) {
      ctx.fillText(m.text, W * 0.5, H * 0.56);
    } else {
      const mid = Math.ceil(words.length / 2);
      ctx.fillText(words.slice(0, mid).join(' '), W * 0.5, H * 0.44);
      ctx.fillText(words.slice(mid).join(' '), W * 0.5, H * 0.68);
    }

    m.texture.needsUpdate = true;
  }

  public dispose(): void {
    this.geo.dispose();
    for (const mat of this.mats) mat.dispose();
    for (const m of this.messages) m.texture?.dispose();
  }
}

// ============================================================================
// FEATURES 6, 7 & 10: BATTERIES, PHONE & CURSED KEYS COLLECTIBLES
// ============================================================================
export interface BatteryPickup {
  id: string;
  floor: 1 | 2 | 3;
  zone: string;
  position: THREE.Vector3;
  mesh: THREE.Group;
  collected: boolean;
}

export interface PhonePickup {
  position: THREE.Vector3;
  mesh: THREE.Group;
  collected: boolean;
}

export interface CursedKeyInteractable {
  id: string;
  label: string;
  floor: 1 | 2 | 3;
  zone: string;
  position: THREE.Vector3;
  mesh: THREE.Group;
  light: THREE.PointLight;
  collected: boolean;
}

export class PsychCollectiblesSystem {
  public readonly root = new THREE.Group();
  public readonly batteries: BatteryPickup[] = [];
  public readonly phonePickup: PhonePickup;
  public readonly cursedKeys: CursedKeyInteractable[] = [];

  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];

  constructor() {
    const trackG = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geos.push(g);
      return g;
    };
    const trackM = <T extends THREE.Material>(m: T): T => {
      this.mats.push(m);
      return m;
    };

    // Player starts owning the Smartphone; batteries & medkits are housed inside physical Storage Cabinets & Drawers.
    // Keep legacy phonePickup holder disabled & unmounted so zero floating items exist in the school.
    const emptyPhoneGrp = new THREE.Group();
    emptyPhoneGrp.visible = false;
    this.phonePickup = {
      position: new THREE.Vector3(0, -999, 0),
      mesh: emptyPhoneGrp,
      collected: true,
    };

    // Cursed Relic Keys are stored physically inside Storage Cabinets (1F Room 103 & 3F Detention 307).
    // Keep metadata entries unmounted & hidden here so HUD totalCursedKeys (2) and pickup callbacks remain preserved
    // without spawning any mid-room stone pedestals or floating lights.
    const cursedSpecs: Array<{ id: string; label: string; floor: 1 | 2 | 3; zone: string; x: number; z: number }> = [
      {
        id: 'cursed_key_1',
        label: 'Cursed Key I · Crimson Sigil',
        floor: 1,
        zone: 'Classroom 103',
        x: -32.2,
        z: 1.78,
      },
      {
        id: 'cursed_key_2',
        label: 'Cursed Key II · Abyssal Relic',
        floor: 3,
        zone: 'Detention Classroom 307',
        x: 24.0,
        z: 4.08,
      },
    ];

    for (const ck of cursedSpecs) {
      const fy = (ck.floor - 1) * FLOOR_HEIGHT;
      const grp = new THREE.Group();
      grp.visible = false;
      const light = new THREE.PointLight(0xdc2626, 0, 9.0, 1.6);
      light.position.set(ck.x, fy + 1.32, ck.z);

      this.cursedKeys.push({
        id: ck.id,
        label: ck.label,
        floor: ck.floor,
        zone: ck.zone,
        position: new THREE.Vector3(ck.x, fy + 1.05, ck.z),
        mesh: grp,
        light,
        collected: false,
      });
    }
  }

  public reset(): void {
    for (const b of this.batteries) {
      b.collected = false;
      b.mesh.visible = true;
    }
    this.phonePickup.collected = true;
    this.phonePickup.mesh.visible = false;
    for (const ck of this.cursedKeys) {
      ck.collected = false;
      ck.mesh.visible = false;
      ck.light.intensity = 0;
    }
  }

  public update(_elapsed: number): void {
    // Cursed keys now reside physically inside locked/closed storage cabinets
  }

  public dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}

// ============================================================================
// FEATURE 7: MYSTERIOUS PHONE & MESSAGES CONTROLLER
// ============================================================================
const UNKNOWN_THREATS = [
  'I CAN SEE YOU.',
  'DO NOT TURN AROUND.',
  'THE KEY IS NOT WHERE YOU THINK.',
  'IT IS WAITING NEAR THE STAIRS.',
  'STOP SHINING THAT LIGHT.',
  'IT REMEMBERED WHERE YOU HID.',
  'WHY DID YOU PICK THIS UP?',
];

const PHONE_SETTINGS_KEY = 'snake_school_phone_settings_v1';

const DEFAULT_PHONE_SETTINGS: PhoneSettings = {
  vibration: true,
  soundEnabled: true,
  brightness: 0.9,
  nightFilter: true,
  glitchEffects: true,
};

function loadPhoneSettings(): PhoneSettings {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(PHONE_SETTINGS_KEY) : null;
    if (!raw) return { ...DEFAULT_PHONE_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<PhoneSettings>;
    return {
      vibration: parsed.vibration ?? DEFAULT_PHONE_SETTINGS.vibration,
      soundEnabled: parsed.soundEnabled ?? DEFAULT_PHONE_SETTINGS.soundEnabled,
      brightness:
        typeof parsed.brightness === 'number'
          ? Math.max(0.45, Math.min(1, parsed.brightness))
          : DEFAULT_PHONE_SETTINGS.brightness,
      nightFilter: parsed.nightFilter ?? DEFAULT_PHONE_SETTINGS.nightFilter,
      glitchEffects: parsed.glitchEffects ?? DEFAULT_PHONE_SETTINGS.glitchEffects,
    };
  } catch {
    return { ...DEFAULT_PHONE_SETTINGS };
  }
}

export class MysteriousPhoneController {
  public hasPhone = true;
  public phoneOpen = false;
  public phoneRinging = false;
  public phoneVibrating = false;
  public glitchIntensity = 0;
  public activeApp: PhoneAppId = 'home';
  public messages: PhoneMessageEntry[] = [];
  public photos: PhonePhotoEntry[] = [];
  public settings: PhoneSettings = loadPhoneSettings();
  public latestToast: PhoneMessageEntry | null = null;
  public toastRemaining = 0;

  private nextMessageAt = 18.0;
  private nextRingAt = 52.0;
  private ringStopAt = -1;
  private vibrateStopAt = -1;
  private nextProximityVibrateAt = 0;
  private nextGlitchAt = 34.0;
  private msgCounter = 0;
  private photoCounter = 0;

  public reset(): void {
    this.hasPhone = true;
    this.phoneOpen = false;
    this.phoneRinging = false;
    this.phoneVibrating = false;
    this.glitchIntensity = 0;
    this.activeApp = 'home';
    this.messages = [
      {
        id: 'sms_boot_1',
        sender: 'BLACKWOOD ALERT',
        body: 'Signal lost inside Blackwood Academy. Map, Camera, Flashlight & Notes remain active offline.',
        timestampSec: 0,
        kind: 'clue',
        read: false,
      },
    ];
    this.photos = [];
    this.latestToast = null;
    this.toastRemaining = 0;
    this.nextMessageAt = 18.0;
    this.nextRingAt = 52.0;
    this.ringStopAt = -1;
    this.vibrateStopAt = -1;
    this.nextProximityVibrateAt = 4.0;
    this.nextGlitchAt = 34.0;
    this.msgCounter = 1;
    this.photoCounter = 0;
  }

  public pickupPhone(elapsed: number, audio: HorrorAudio): void {
    this.hasPhone = true;
    if (this.messages.length <= 1) {
      this.pushMessage(
        'UNKNOWN',
        'DO NOT GO TO THE SECOND FLOOR.',
        'warning',
        elapsed,
        audio
      );
    }
  }

  public setActiveApp(app: PhoneAppId, audio?: HorrorAudio): void {
    this.activeApp = app;
    if (app === 'messages') {
      for (const m of this.messages) {
        m.read = true;
      }
    }
    if (this.settings.soundEnabled) {
      audio?.playPhoneTap();
    }
  }

  public updateSettings(patch: Partial<PhoneSettings>): void {
    this.settings = { ...this.settings, ...patch };
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(PHONE_SETTINGS_KEY, JSON.stringify(this.settings));
      }
    } catch {
      // ignore storage quota errors
    }
  }

  public addCameraPhoto(entry: Omit<PhonePhotoEntry, 'id' | 'source'>): PhonePhotoEntry {
    this.photoCounter++;
    const item: PhonePhotoEntry = {
      ...entry,
      id: `photo_cam_${this.photoCounter}`,
      source: 'camera',
    };
    this.photos.unshift(item);
    if (this.photos.length > 24) this.photos.length = 24;
    return item;
  }

  public addDiscoveredPhoto(photo: {
    id: string;
    title: string;
    caption: string;
    floor: FloorId;
    zone: string;
    timestampSec: number;
  }): PhonePhotoEntry {
    const existing = this.photos.find((p) => p.id === photo.id);
    if (existing) return existing;
    const item: PhonePhotoEntry = {
      id: photo.id,
      title: photo.title,
      caption: photo.caption,
      dataUrl: null,
      timestampSec: Math.floor(photo.timestampSec),
      floor: photo.floor,
      zone: photo.zone,
      source: 'discovered',
      clueAnalysis: 'Recovered physical evidence photograph.',
    };
    this.photos.unshift(item);
    return item;
  }

  public toggleOpen(audio?: HorrorAudio): boolean {
    if (!this.hasPhone) return false;
    this.phoneOpen = !this.phoneOpen;
    if (this.phoneOpen) {
      this.phoneRinging = false;
      if (this.activeApp === 'messages') {
        for (const m of this.messages) {
          m.read = true;
        }
      }
      if (this.settings.soundEnabled) {
        audio?.playPhoneOpen();
      }
    } else if (this.settings.soundEnabled) {
      audio?.playPhoneClose();
    }
    return this.phoneOpen;
  }

  public close(audio?: HorrorAudio): void {
    if (this.phoneOpen && this.settings.soundEnabled) {
      audio?.playPhoneClose();
    }
    this.phoneOpen = false;
  }

  public getUnreadCount(): number {
    let n = 0;
    for (const m of this.messages) {
      if (!m.read) n++;
    }
    return n;
  }

  public pushMessage(
    sender: string,
    body: string,
    kind: PhoneMessageEntry['kind'],
    elapsed: number,
    audio?: HorrorAudio
  ): PhoneMessageEntry {
    this.msgCounter++;
    const entry: PhoneMessageEntry = {
      id: `sms_${this.msgCounter}`,
      sender,
      body,
      timestampSec: Math.floor(elapsed),
      kind,
      read: this.phoneOpen && this.activeApp === 'messages',
    };
    this.messages.unshift(entry);
    if (this.messages.length > 28) this.messages.length = 28;
    this.latestToast = entry;
    this.toastRemaining = 5.4;
    if (this.settings.soundEnabled) {
      audio?.playPhoneNotification();
    }
    return entry;
  }

  public triggerGlitchPulse(intensity = 0.72, audio?: HorrorAudio): void {
    if (!this.settings.glitchEffects) return;
    this.glitchIntensity = Math.max(this.glitchIntensity, intensity);
    if (this.settings.soundEnabled) {
      audio?.playPhoneGlitch();
    }
  }

  public update(
    dt: number,
    elapsed: number,
    playerFloor: FloorId,
    snakePos: THREE.Vector3,
    snakeState: SnakeAIState,
    keycardsCollected: number,
    audio: HorrorAudio,
    snakeProximity = 0
  ): void {
    if (this.toastRemaining > 0) {
      this.toastRemaining = Math.max(0, this.toastRemaining - dt);
      if (this.toastRemaining <= 0) {
        this.latestToast = null;
      }
    }

    if (this.glitchIntensity > 0) {
      this.glitchIntensity = Math.max(0, this.glitchIntensity - dt * 1.85);
    }

    if (this.phoneVibrating && elapsed >= this.vibrateStopAt) {
      this.phoneVibrating = false;
    }

    if (!this.hasPhone) return;

    // Proximity vibration when serpent closes in
    if (
      this.settings.vibration &&
      snakeProximity >= 0.62 &&
      elapsed >= this.nextProximityVibrateAt
    ) {
      this.nextProximityVibrateAt = elapsed + (snakeProximity > 0.82 ? 3.8 : 6.2);
      this.phoneVibrating = true;
      this.vibrateStopAt = elapsed + 0.45;
      if (this.settings.soundEnabled) {
        audio.playPhoneVibratePulse();
      }
    }

    // Occasional brief glitch distortion (never blocks screen)
    if (
      this.settings.glitchEffects &&
      elapsed >= this.nextGlitchAt &&
      (snakeProximity > 0.48 || this.phoneOpen)
    ) {
      this.nextGlitchAt = elapsed + 28 + Math.random() * 26;
      this.triggerGlitchPulse(0.65, audio);
    }

    if (this.phoneRinging && elapsed >= this.ringStopAt) {
      this.phoneRinging = false;
    }

    if (!this.phoneRinging && elapsed >= this.nextRingAt) {
      this.nextRingAt = elapsed + 54 + Math.random() * 36;
      this.phoneRinging = true;
      this.ringStopAt = elapsed + 3.8;
      if (this.settings.soundEnabled) {
        audio.playPhoneRing();
        audio.playPhoneBreathingCall();
      }
      this.pushMessage(
        'NO CALLER ID',
        '(Incoming Call · Heavy breathing echoed on the line)',
        'threat',
        elapsed
      );
      return;
    }

    if (elapsed >= this.nextMessageAt) {
      this.nextMessageAt = elapsed + 24 + Math.random() * 18;
      const snakeFloor: FloorId =
        snakePos.y < -2.2 ? 0 : snakePos.y >= 7.5 ? 3 : snakePos.y >= 2.5 ? 2 : 1;

      if (snakeState === 'chase' || snakeFloor === playerFloor) {
        this.pushMessage(
          'UNKNOWN',
          snakeState === 'chase'
            ? 'IT IS ON YOUR TRAIL — DO NOT STOP RUNNING!'
            : snakeFloor === 0
            ? 'SOMETHING IS SLITHERING IN THE BASEMENT.'
            : `IT IS ON FLOOR ${snakeFloor} WITH YOU.`,
          'predictive',
          elapsed,
          audio
        );
      } else if (keycardsCollected === 0 && Math.random() < 0.35) {
        this.pushMessage(
          'BLACKWOOD SECURITY',
          'Keycard I is inside the 1F Grand Gymnasium. Check storage cabinets for batteries.',
          'clue',
          elapsed,
          audio
        );
      } else if (keycardsCollected === 1 && Math.random() < 0.4) {
        this.pushMessage(
          'UNKNOWN',
          'Bio Containment Seal on 2F requires the Lab Terminal override.',
          'clue',
          elapsed,
          audio
        );
      } else {
        const body = UNKNOWN_THREATS[Math.floor(Math.random() * UNKNOWN_THREATS.length)];
        this.pushMessage('UNKNOWN', body, 'threat', elapsed, audio);
      }
    }
  }
}
