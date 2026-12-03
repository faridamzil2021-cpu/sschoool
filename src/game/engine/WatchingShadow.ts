import * as THREE from 'three';
import { HorrorAudio } from '../audio/horrorAudio';
import { AABBCollider, FLOOR_HEIGHT, FloorId } from '../types';

export type WatchingShadowMode = 'corridor_end' | 'behind_window' | 'turn_around';

interface WindowVantageSpot {
  floor: 1 | 2 | 3;
  x: number;
  y: number;
  z: number;
  lookAtX: number;
  lookAtZ: number;
}

const WINDOW_VANTAGES: ReadonlyArray<WindowVantageSpot> = [
  // Behind Courtyard window bays (looking into North Corridor & Atrium Balcony)
  { floor: 1, x: -7.5, y: 0, z: -24.2, lookAtX: -7.5, lookAtZ: -17.5 },
  { floor: 1, x: 7.5, y: 0, z: -24.2, lookAtX: 7.5, lookAtZ: -17.5 },
  { floor: 2, x: -7.5, y: 5, z: -23.5, lookAtX: -7.5, lookAtZ: -17.5 },
  { floor: 2, x: 7.5, y: 5, z: -23.5, lookAtX: 7.5, lookAtZ: -17.5 },
  { floor: 3, x: 0.0, y: 10, z: -23.5, lookAtX: 0.0, lookAtZ: -17.5 },
  // 2F Gym Mezzanine overlooks Gym & North Hall
  { floor: 2, x: -24.0, y: 5, z: -30.0, lookAtX: -18.0, lookAtZ: -30.0 },
  // Exterior perimeter windows watching south & east hallways
  { floor: 1, x: -35.5, y: 0, z: 52.2, lookAtX: -35.5, lookAtZ: 35.0 },
  { floor: 1, x: 35.5, y: 0, z: 52.2, lookAtX: 35.5, lookAtZ: 35.0 },
];

const _dir = new THREE.Vector3();
const _candPos = new THREE.Vector3();

/**
 * Feature 5: The Watching Shadow
 * Tall, silent humanoid shadow figure that stalks long corridor ends, peers behind windows,
 * vanishes when approached, and occasionally shifts closer behind the player when turning around.
 * Never attacks or kills.
 */
export class WatchingShadowSystem {
  public readonly root = new THREE.Group();
  public active = false;
  public mode: WatchingShadowMode = 'corridor_end';
  public readonly position = new THREE.Vector3();

  private bodyMat: THREE.MeshBasicMaterial;
  private rimMat: THREE.MeshBasicMaterial;
  private eyeMat: THREE.MeshBasicMaterial;
  private headGroup = new THREE.Group();
  private bodyGroup = new THREE.Group();
  private geos: THREE.BufferGeometry[] = [];

  private spawnAt = 0;
  private vanishAt = 0;
  private nextEventAt = 18.0;
  private turnAroundArmed = false;
  private turnAroundBaseYaw = 0;
  private cuePlayedForCurrent = false;
  private observedDuration = 0;
  private opacity = 0;

  constructor() {
    this.root.visible = false;

    this.bodyMat = new THREE.MeshBasicMaterial({
      color: 0x030407,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.rimMat = new THREE.MeshBasicMaterial({
      color: 0x161b26,
      transparent: true,
      opacity: 0,
      wireframe: false,
      depthWrite: false,
    });
    this.eyeMat = new THREE.MeshBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    const track = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geos.push(g);
      return g;
    };

    // Unnaturally tall slender humanoid silhouette (~2.28m)
    const legGeo = track(new THREE.CylinderGeometry(0.085, 0.065, 1.04, 10));
    const leftLeg = new THREE.Mesh(legGeo, this.bodyMat);
    leftLeg.position.set(-0.13, 0.52, 0);
    const rightLeg = new THREE.Mesh(legGeo, this.bodyMat);
    rightLeg.position.set(0.13, 0.52, 0);

    const torsoGeo = track(new THREE.CylinderGeometry(0.24, 0.16, 0.84, 12));
    const torso = new THREE.Mesh(torsoGeo, this.bodyMat);
    torso.position.set(0, 1.40, 0);

    const coatGeo = track(new THREE.ConeGeometry(0.32, 1.15, 12, 1, true));
    const coat = new THREE.Mesh(coatGeo, this.rimMat);
    coat.position.set(0, 1.12, 0);

    // Long slightly hanging arms
    const armGeo = track(new THREE.CylinderGeometry(0.055, 0.038, 0.96, 8));
    const leftArm = new THREE.Mesh(armGeo, this.bodyMat);
    leftArm.position.set(-0.29, 1.24, 0.04);
    leftArm.rotation.z = 0.08;
    const rightArm = new THREE.Mesh(armGeo, this.bodyMat);
    rightArm.position.set(0.29, 1.24, 0.04);
    rightArm.rotation.z = -0.08;

    // Slightly tilted head + faint hollow eye pinpoints
    const headGeo = track(new THREE.SphereGeometry(0.165, 14, 12));
    const head = new THREE.Mesh(headGeo, this.bodyMat);
    head.scale.set(0.88, 1.14, 0.94);

    const eyeGeo = track(new THREE.SphereGeometry(0.018, 8, 8));
    const eyeL = new THREE.Mesh(eyeGeo, this.eyeMat);
    eyeL.position.set(-0.055, 0.02, 0.145);
    const eyeR = new THREE.Mesh(eyeGeo, this.eyeMat);
    eyeR.position.set(0.055, 0.02, 0.145);

    this.headGroup.position.set(0, 1.98, 0.03);
    this.headGroup.rotation.z = 0.09; // subtle unsettling head tilt
    this.headGroup.add(head, eyeL, eyeR);

    this.bodyGroup.add(leftLeg, rightLeg, torso, coat, leftArm, rightArm, this.headGroup);
    this.root.add(this.bodyGroup);
  }

  public reset(): void {
    this.active = false;
    this.root.visible = false;
    this.opacity = 0;
    this.turnAroundArmed = false;
    this.observedDuration = 0;
    this.nextEventAt = 16.0 + Math.random() * 14.0;
    this.syncOpacity();
  }

  private syncOpacity(): void {
    this.bodyMat.opacity = this.opacity * 0.94;
    this.rimMat.opacity = this.opacity * 0.34;
    this.eyeMat.opacity = this.opacity * 0.58;
  }

  public forceSpawn(
    mode: WatchingShadowMode,
    playerPos: THREE.Vector3,
    playerYaw: number,
    playerFloor: FloorId,
    elapsed: number,
    collidersByFloor: Map<FloorId, AABBCollider[]>,
    audio?: HorrorAudio
  ): boolean {
    if (mode === 'behind_window') {
      for (let i = 0; i < WINDOW_VANTAGES.length; i++) {
        const wv = WINDOW_VANTAGES[i];
        if (wv.floor !== playerFloor) continue;
        const d = Math.hypot(wv.x - playerPos.x, wv.z - playerPos.z);
        if (d >= 13 && d <= 42) {
          this.showAt(new THREE.Vector3(wv.x, wv.y, wv.z), 'behind_window', elapsed, 9.5, playerPos);
          audio?.playWatchingShadowCue(this.position);
          return true;
        }
      }
    }

    const fwdX = Math.sin(playerYaw);
    const fwdZ = Math.cos(playerYaw);
    const floorCols = collidersByFloor.get(playerFloor) ?? [];
    const baseY = (playerFloor - 1) * FLOOR_HEIGHT;

    const tryAngles =
      mode === 'turn_around'
        ? [Math.PI, Math.PI + 0.25, Math.PI - 0.25]
        : [0, 0.14, -0.14, 0.28, -0.28];
    const tryDists = mode === 'turn_around' ? [11.5, 13.5, 9.5] : [30, 25, 36, 21];

    for (const aOff of tryAngles) {
      const ang = playerYaw + aOff;
      const sx = Math.sin(ang);
      const sz = Math.cos(ang);
      for (const dist of tryDists) {
        const cx = THREE.MathUtils.clamp(playerPos.x + sx * dist, -67, 67);
        const cz = THREE.MathUtils.clamp(playerPos.z + sz * dist, -47, 47);
        if (!this.isSpotClear(cx, baseY, cz, floorCols)) continue;
        if (!this.hasSightLine(playerPos.x, baseY + 1.6, playerPos.z, cx, baseY + 1.5, cz, floorCols)) {
          continue;
        }
        this.showAt(_candPos.set(cx, baseY, cz), mode, elapsed, mode === 'turn_around' ? 6.5 : 10.0, playerPos);
        if (mode !== 'turn_around') {
          audio?.playWatchingShadowCue(this.position);
        }
        return true;
      }
    }

    // Fallback: corridor axis alignment even if slightly angled
    const fallbackX = THREE.MathUtils.clamp(playerPos.x + fwdX * 22, -65, 65);
    const fallbackZ = THREE.MathUtils.clamp(playerPos.z + fwdZ * 22, -45, 45);
    if (this.isSpotClear(fallbackX, baseY, fallbackZ, floorCols)) {
      this.showAt(_candPos.set(fallbackX, baseY, fallbackZ), mode, elapsed, 7.5, playerPos);
      return true;
    }
    return false;
  }

  private showAt(
    pos: THREE.Vector3,
    mode: WatchingShadowMode,
    elapsed: number,
    duration: number,
    lookTarget: THREE.Vector3
  ): void {
    this.position.copy(pos);
    this.root.position.copy(pos);
    this.mode = mode;
    this.active = true;
    this.root.visible = true;
    this.spawnAt = elapsed;
    this.vanishAt = elapsed + duration;
    this.observedDuration = 0;
    this.cuePlayedForCurrent = false;
    this.opacity = 0.05;
    this.turnAroundArmed = false;

    const dx = lookTarget.x - pos.x;
    const dz = lookTarget.z - pos.z;
    this.root.rotation.y = Math.atan2(dx, dz);
    this.syncOpacity();
  }

  public hide(): void {
    this.active = false;
    this.root.visible = false;
    this.opacity = 0;
    this.syncOpacity();
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerYaw: number,
    playerFloor: FloorId,
    cameraForward: THREE.Vector3,
    collidersByFloor: Map<FloorId, AABBCollider[]>,
    audio: HorrorAudio,
    suppressSpawns = false
  ): void {
    const safeDt = Math.min(dt, 0.05);

    if (this.active) {
      // Face player quietly
      const dx = playerPos.x - this.position.x;
      const dz = playerPos.z - this.position.z;
      const horizDist = Math.hypot(dx, dz);
      this.root.rotation.y = Math.atan2(dx, dz);

      // Subtle eerie breathing sway & head tilt
      this.headGroup.rotation.z = 0.09 + Math.sin(elapsed * 1.4) * 0.04;
      this.bodyGroup.position.y = Math.sin(elapsed * 1.1) * 0.015;

      // Check if player is looking directly at the shadow
      _dir.set(dx, 0, dz).normalize();
      const lookDot = _dir.x * cameraForward.x + _dir.z * cameraForward.z;
      const lookedAt = lookDot > 0.72;
      if (lookedAt) {
        this.observedDuration += safeDt;
        if (!this.cuePlayedForCurrent && this.mode === 'turn_around') {
          this.cuePlayedForCurrent = true;
          audio.playWatchingShadowCue(this.position);
        }
      }

      // Vanish on close approach (< 12.2m), extended stare (> 3.0s), or timeout
      const approachThresh = this.mode === 'turn_around' ? 7.2 : 12.2;
      if (
        horizDist < approachThresh ||
        this.observedDuration > (this.mode === 'turn_around' ? 1.8 : 3.4) ||
        elapsed >= this.vanishAt ||
        suppressSpawns
      ) {
        this.opacity = Math.max(0, this.opacity - safeDt * 4.8);
        this.syncOpacity();
        if (this.opacity <= 0.02) {
          this.hide();
          this.nextEventAt = elapsed + 22 + Math.random() * 20;
        }
        return;
      }

      // Smooth fade-in
      const life = elapsed - this.spawnAt;
      const targetOp = Math.min(1, life * 1.8);
      this.opacity = THREE.MathUtils.damp(this.opacity, targetOp, 6.0, safeDt);
      this.syncOpacity();
      return;
    }

    if (suppressSpawns) return;

    // Turn-around surprise trigger: if armed and player turns ~135°+, appear behind/in front of new gaze
    if (this.turnAroundArmed) {
      let yawDelta = Math.abs(((playerYaw - this.turnAroundBaseYaw + Math.PI) % (Math.PI * 2)) - Math.PI);
      if (yawDelta > Math.PI) yawDelta = Math.PI * 2 - yawDelta;
      if (yawDelta > 2.0) {
        this.turnAroundArmed = false;
        const floorCols = collidersByFloor.get(playerFloor) ?? [];
        const baseY = (playerFloor - 1) * FLOOR_HEIGHT;
        const cx = THREE.MathUtils.clamp(playerPos.x + cameraForward.x * 11.5, -67, 67);
        const cz = THREE.MathUtils.clamp(playerPos.z + cameraForward.z * 11.5, -47, 47);
        if (
          this.isSpotClear(cx, baseY, cz, floorCols) &&
          this.hasSightLine(playerPos.x, baseY + 1.6, playerPos.z, cx, baseY + 1.5, cz, floorCols)
        ) {
          this.showAt(_candPos.set(cx, baseY, cz), 'turn_around', elapsed, 4.5, playerPos);
          audio.playWatchingShadowCue(this.position);
          return;
        }
      }
    }

    if (elapsed >= this.nextEventAt) {
      this.nextEventAt = elapsed + 24 + Math.random() * 22;
      const roll = Math.random();
      if (roll < 0.32) {
        if (!this.forceSpawn('behind_window', playerPos, playerYaw, playerFloor, elapsed, collidersByFloor, audio)) {
          this.forceSpawn('corridor_end', playerPos, playerYaw, playerFloor, elapsed, collidersByFloor, audio);
        }
      } else if (roll < 0.72) {
        this.forceSpawn('corridor_end', playerPos, playerYaw, playerFloor, elapsed, collidersByFloor, audio);
      } else {
        // Arm a turn-around apparition
        this.turnAroundArmed = true;
        this.turnAroundBaseYaw = playerYaw;
      }
    }
  }

  private isSpotClear(x: number, floorY: number, z: number, colliders: AABBCollider[]): boolean {
    if (Math.abs(x) > 68 || Math.abs(z) > 48) return false;
    const r = 0.45;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (!c.active || c.tag === 'floor') continue;
      if (
        x + r > c.minX &&
        x - r < c.maxX &&
        floorY + 2.1 > c.minY &&
        floorY + 0.25 < c.maxY &&
        z + r > c.minZ &&
        z - r < c.maxZ
      ) {
        return false;
      }
    }
    return true;
  }

  private hasSightLine(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    colliders: AABBCollider[]
  ): boolean {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dz = z1 - z0;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.2) return true;
    const invX = Math.abs(dx) > 1e-6 ? 1 / dx : 1e9;
    const invY = Math.abs(dy) > 1e-6 ? 1 / dy : 1e9;
    const invZ = Math.abs(dz) > 1e-6 ? 1 / dz : 1e9;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (!c.active || !c.blocksSight) continue;
      const t1 = (c.minX - x0) * invX;
      const t2 = (c.maxX - x0) * invX;
      const t3 = (c.minY - y0) * invY;
      const t4 = (c.maxY - y0) * invY;
      const t5 = (c.minZ - z0) * invZ;
      const t6 = (c.maxZ - z0) * invZ;
      const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4), Math.min(t5, t6));
      const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4), Math.max(t5, t6));
      if (tmax >= Math.max(0.05, tmin) && tmin <= 0.96) return false;
    }
    return true;
  }

  public dispose(): void {
    for (const g of this.geos) g.dispose();
    this.bodyMat.dispose();
    this.rimMat.dispose();
    this.eyeMat.dispose();
  }
}
