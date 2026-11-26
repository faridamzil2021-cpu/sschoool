import * as THREE from 'three';
import { HorrorAudio } from '../audio/horrorAudio';
import { FLOOR_HEIGHT, PhoneMessageEntry, SnakeAIState } from '../types';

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
    playerFloor: 1 | 2 | 3,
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

    // --- 8 Collectible Flashlight Battery Cells across F1..F3 ---
    const batBodyGeo = trackG(new THREE.CylinderGeometry(0.085, 0.085, 0.24, 12));
    const batCapGeo = trackG(new THREE.CylinderGeometry(0.04, 0.04, 0.035, 10));
    const batBodyMat = trackM(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: new THREE.Color(0x92400e),
        emissiveIntensity: 0.75,
        roughness: 0.35,
        metalness: 0.55,
      })
    );
    const batDarkMat = trackM(
      new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.4, metalness: 0.7 })
    );

    const batterySpecs: Array<{ id: string; floor: 1 | 2 | 3; zone: string; x: number; z: number }> = [
      { id: 'bat_f1_admin', floor: 1, zone: 'Admin Wing', x: 8.5, z: 29.0 },
      { id: 'bat_f1_west', floor: 1, zone: 'West Side Hall (1F)', x: -38.0, z: -4.0 },
      { id: 'bat_f1_infirm', floor: 1, zone: "Nurse's Infirmary", x: 62.5, z: -7.5 },
      { id: 'bat_f2_r201', floor: 2, zone: 'Classroom 201', x: -8.0, z: 30.0 },
      { id: 'bat_f2_lib', floor: 2, zone: 'Main Library', x: 32.0, z: -32.0 },
      { id: 'bat_f2_study', floor: 2, zone: 'Classroom 205', x: 27.5, z: 27.0 },
      { id: 'bat_f3_comp', floor: 3, zone: 'Computer Lab 303', x: 8.0, z: 30.0 },
      { id: 'bat_f3_sec', floor: 3, zone: 'Security Control Room', x: 63.0, z: -7.0 },
    ];

    for (const b of batterySpecs) {
      const fy = (b.floor - 1) * FLOOR_HEIGHT;
      const grp = new THREE.Group();
      grp.position.set(b.x, fy + 0.85, b.z);
      const cell = new THREE.Mesh(batBodyGeo, batBodyMat);
      const top = new THREE.Mesh(batCapGeo, batDarkMat);
      top.position.y = 0.135;
      grp.add(cell, top);
      this.root.add(grp);
      this.batteries.push({
        id: b.id,
        floor: b.floor,
        zone: b.zone,
        position: new THREE.Vector3(b.x, fy + 0.85, b.z),
        mesh: grp,
        collected: false,
      });
    }

    // --- Feature 7: Discoverable Old Mobile Phone in 1F Reception ---
    const phoneGrp = new THREE.Group();
    phoneGrp.position.set(-7.5, 0.92, 32.5);
    const phoneCase = new THREE.Mesh(
      trackG(new THREE.BoxGeometry(0.16, 0.03, 0.28)),
      trackM(new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.4, metalness: 0.6 }))
    );
    const phoneScreen = new THREE.Mesh(
      trackG(new THREE.PlaneGeometry(0.12, 0.18)),
      trackM(
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
        })
      )
    );
    phoneScreen.rotation.x = -Math.PI / 2;
    phoneScreen.position.y = 0.017;
    phoneGrp.add(phoneCase, phoneScreen);
    this.root.add(phoneGrp);
    this.phonePickup = {
      position: new THREE.Vector3(-7.5, 0.92, 32.5),
      mesh: phoneGrp,
      collected: false,
    };

    // --- Feature 10: 2 Cursed Obsidian-Crimson Relic Keys ---
    const ckCoreGeo = trackG(new THREE.OctahedronGeometry(0.18, 0));
    const ckHaloGeo = trackG(new THREE.TorusGeometry(0.28, 0.022, 8, 24));
    const ckMat = trackM(
      new THREE.MeshStandardMaterial({
        color: 0x1b050a,
        emissive: new THREE.Color(0xdc2626),
        emissiveIntensity: 1.65,
        roughness: 0.25,
        metalness: 0.8,
      })
    );
    const ckHaloMat = trackM(
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.78,
      })
    );

    const cursedSpecs: Array<{ id: string; label: string; floor: 1 | 2 | 3; zone: string; x: number; z: number }> = [
      {
        id: 'cursed_key_1',
        label: 'Cursed Key I · Crimson Sigil',
        floor: 1,
        zone: 'Classroom 103',
        x: -28.0,
        z: -1.65,
      },
      {
        id: 'cursed_key_2',
        label: 'Cursed Key II · Abyssal Relic',
        floor: 3,
        zone: 'Detention Classroom 307',
        x: 28.0,
        z: -0.5,
      },
    ];

    for (const ck of cursedSpecs) {
      const fy = (ck.floor - 1) * FLOOR_HEIGHT;
      const grp = new THREE.Group();
      grp.position.set(ck.x, fy + 1.05, ck.z);
      const core = new THREE.Mesh(ckCoreGeo, ckMat);
      const halo = new THREE.Mesh(ckHaloGeo, ckHaloMat);
      halo.rotation.x = Math.PI * 0.35;
      grp.add(core, halo);
      this.root.add(grp);

      const light = new THREE.PointLight(0xdc2626, 2.8, 9.5, 1.6);
      light.position.set(ck.x, fy + 1.35, ck.z);
      this.root.add(light);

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
    this.phonePickup.collected = false;
    this.phonePickup.mesh.visible = true;
    for (const ck of this.cursedKeys) {
      ck.collected = false;
      ck.mesh.visible = true;
      ck.light.intensity = 2.8;
    }
  }

  public update(elapsed: number): void {
    for (const b of this.batteries) {
      if (!b.collected) {
        b.mesh.rotation.y = elapsed * 1.4;
        b.mesh.position.y = b.position.y + Math.sin(elapsed * 2.6 + b.position.x) * 0.05;
      }
    }
    if (!this.phonePickup.collected) {
      // Subtle screen pulse / vibration buzz visually
      const buzz = Math.sin(elapsed * 26) * (Math.sin(elapsed * 1.3) > 0.7 ? 0.008 : 0);
      this.phonePickup.mesh.position.x = this.phonePickup.position.x + buzz;
    }
    for (const ck of this.cursedKeys) {
      if (!ck.collected) {
        ck.mesh.rotation.y = elapsed * 1.9;
        ck.mesh.rotation.z = Math.sin(elapsed * 1.4) * 0.25;
        ck.mesh.position.y = ck.position.y + Math.sin(elapsed * 2.4) * 0.08;
        ck.light.intensity = 2.4 + Math.sin(elapsed * 5.2) * 0.75;
      }
    }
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

export class MysteriousPhoneController {
  public hasPhone = false;
  public phoneOpen = false;
  public phoneRinging = false;
  public messages: PhoneMessageEntry[] = [];
  public latestToast: PhoneMessageEntry | null = null;
  public toastRemaining = 0;

  private nextMessageAt = 16.0;
  private nextRingAt = 48.0;
  private ringStopAt = -1;
  private msgCounter = 0;

  public reset(): void {
    this.hasPhone = false;
    this.phoneOpen = false;
    this.phoneRinging = false;
    this.messages = [];
    this.latestToast = null;
    this.toastRemaining = 0;
    this.nextMessageAt = 14.0;
    this.nextRingAt = 44.0;
    this.ringStopAt = -1;
    this.msgCounter = 0;
  }

  public pickupPhone(elapsed: number, audio: HorrorAudio): void {
    if (this.hasPhone) return;
    this.hasPhone = true;
    this.pushMessage(
      'UNKNOWN',
      'DO NOT GO TO THE SECOND FLOOR.',
      'warning',
      elapsed,
      audio
    );
  }

  public toggleOpen(): boolean {
    if (!this.hasPhone) return false;
    this.phoneOpen = !this.phoneOpen;
    if (this.phoneOpen) {
      this.phoneRinging = false;
      for (const m of this.messages) {
        m.read = true;
      }
    }
    return this.phoneOpen;
  }

  public close(): void {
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
      read: this.phoneOpen,
    };
    this.messages.unshift(entry);
    if (this.messages.length > 24) this.messages.length = 24;
    this.latestToast = entry;
    this.toastRemaining = 5.4;
    audio?.playPhoneNotification();
    return entry;
  }

  public update(
    dt: number,
    elapsed: number,
    playerFloor: 1 | 2 | 3,
    snakePos: THREE.Vector3,
    snakeState: SnakeAIState,
    keycardsCollected: number,
    audio: HorrorAudio
  ): void {
    if (this.toastRemaining > 0) {
      this.toastRemaining = Math.max(0, this.toastRemaining - dt);
      if (this.toastRemaining <= 0) {
        this.latestToast = null;
      }
    }

    if (!this.hasPhone) return;

    if (this.phoneRinging && elapsed >= this.ringStopAt) {
      this.phoneRinging = false;
    }

    if (!this.phoneRinging && elapsed >= this.nextRingAt) {
      this.nextRingAt = elapsed + 52 + Math.random() * 35;
      this.phoneRinging = true;
      this.ringStopAt = elapsed + 3.5;
      audio.playPhoneRing();
      this.pushMessage(
        'NO CALLER ID',
        '(Missed Call · Breathing detected on the line)',
        'threat',
        elapsed
      );
      return;
    }

    if (elapsed >= this.nextMessageAt) {
      this.nextMessageAt = elapsed + 22 + Math.random() * 18;
      const snakeFloor: 1 | 2 | 3 =
        snakePos.y >= 7.5 ? 3 : snakePos.y >= 2.5 ? 2 : 1;

      if (snakeState === 'chase' || snakeFloor === playerFloor) {
        this.pushMessage(
          'UNKNOWN',
          snakeState === 'chase'
            ? 'IT IS ON YOUR TRAIL — DO NOT STOP RUNNING!'
            : `IT IS ON FLOOR ${snakeFloor} WITH YOU.`,
          'predictive',
          elapsed,
          audio
        );
      } else if (keycardsCollected === 0 && Math.random() < 0.35) {
        this.pushMessage(
          'BLACKWOOD SECURITY',
          'Keycard I is inside the 1F Grand Gymnasium. Watch the decoy cards.',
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
