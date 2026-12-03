import * as THREE from 'three';
import { HorrorAudio } from '../audio/horrorAudio';
import { AABBCollider, FLOOR_HEIGHT, FloorId } from '../types';

interface DollAnchor {
  floor: 1 | 2 | 3;
  x: number;
  z: number;
}

const DOLL_ANCHORS: DollAnchor[] = [
  // Floor 1
  { floor: 1, x: -18.0, z: -13.5 },
  { floor: 1, x: 18.0, z: -13.5 },
  { floor: 1, x: -38.0, z: 12.0 },
  { floor: 1, x: 38.0, z: 12.0 },
  { floor: 1, x: -7.5, z: 24.0 },
  { floor: 1, x: 61.0, z: 5.5 },
  // Floor 2
  { floor: 2, x: -12.0, z: -11.5 },
  { floor: 2, x: 12.0, z: 11.5 },
  { floor: 2, x: -18.0, z: 14.0 },
  { floor: 2, x: 35.5, z: -24.0 },
  { floor: 2, x: -61.0, z: -5.5 },
  // Floor 3
  { floor: 3, x: -18.0, z: -14.0 },
  { floor: 3, x: 18.0, z: 14.0 },
  { floor: 3, x: 38.0, z: -11.0 },
  { floor: 3, x: -38.0, z: -11.0 },
  { floor: 3, x: 0.0, z: -17.5 },
];

export class HauntedDollSystem {
  public readonly root = new THREE.Group();
  private readonly headPivot = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group();
  private readonly disposables: Array<{ dispose: () => void }> = [];

  private currentAnchorIdx = 0;
  private isVisibleInWorld = true;
  private unseenTimer = 0;
  private relocateCooldown = 8;
  private wasObservedLastFrame = false;

  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpFwd = new THREE.Vector3();
  private readonly tmpEye = new THREE.Vector3();
  private readonly tmpDollEye = new THREE.Vector3();
  private readonly rayStep = new THREE.Vector3();

  constructor() {
    this.root.name = 'HauntedPorcelainDoll';
    this.buildDollMesh();
    this.reset();
  }

  private buildDollMesh(): void {
    const porcelainMat = new THREE.MeshStandardMaterial({
      color: 0xd9d2c5,
      roughness: 0.36,
      metalness: 0.06,
    });
    const dressMat = new THREE.MeshStandardMaterial({
      color: 0x261d24,
      roughness: 0.92,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: 0x161210,
      roughness: 0.88,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0x050507,
      emissive: 0x220408,
      emissiveIntensity: 0.55,
      roughness: 0.12,
    });

    const skirtGeo = new THREE.ConeGeometry(0.24, 0.58, 12);
    const torsoGeo = new THREE.CylinderGeometry(0.10, 0.13, 0.32, 10);
    const headGeo = new THREE.SphereGeometry(0.145, 14, 12);
    const hairCapGeo = new THREE.SphereGeometry(0.152, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62);
    const eyeGeo = new THREE.SphereGeometry(0.023, 8, 8);
    const armGeo = new THREE.CylinderGeometry(0.032, 0.026, 0.34, 8);
    const shoeGeo = new THREE.BoxGeometry(0.08, 0.06, 0.14);

    this.disposables.push(
      porcelainMat,
      dressMat,
      hairMat,
      eyeMat,
      skirtGeo,
      torsoGeo,
      headGeo,
      hairCapGeo,
      eyeGeo,
      armGeo,
      shoeGeo
    );

    const skirt = new THREE.Mesh(skirtGeo, dressMat);
    skirt.position.y = 0.34;
    const torso = new THREE.Mesh(torsoGeo, dressMat);
    torso.position.y = 0.72;

    const shoeL = new THREE.Mesh(shoeGeo, hairMat);
    shoeL.position.set(-0.07, 0.03, 0.03);
    const shoeR = new THREE.Mesh(shoeGeo, hairMat);
    shoeR.position.set(0.07, 0.03, 0.03);

    this.headPivot.position.set(0, 0.90, 0);
    const head = new THREE.Mesh(headGeo, porcelainMat);
    head.position.y = 0.12;
    const hair = new THREE.Mesh(hairCapGeo, hairMat);
    hair.position.set(0, 0.13, -0.01);
    hair.rotation.x = -0.25;
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.052, 0.13, 0.128);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(0.052, 0.13, 0.128);
    this.headPivot.add(head, hair, eyeL, eyeR);

    this.leftArmPivot.position.set(-0.14, 0.84, 0);
    const armL = new THREE.Mesh(armGeo, porcelainMat);
    armL.position.y = -0.15;
    this.leftArmPivot.add(armL);
    this.leftArmPivot.rotation.z = 0.14;

    this.rightArmPivot.position.set(0.14, 0.84, 0);
    const armR = new THREE.Mesh(armGeo, porcelainMat);
    armR.position.y = -0.15;
    this.rightArmPivot.add(armR);
    this.rightArmPivot.rotation.z = -0.14;

    this.root.add(skirt, torso, shoeL, shoeR, this.headPivot, this.leftArmPivot, this.rightArmPivot);
  }

  public reset(): void {
    this.unseenTimer = 0;
    this.relocateCooldown = 6;
    this.wasObservedLastFrame = false;
    this.isVisibleInWorld = true;
    this.root.visible = true;
    this.placeAtAnchor(Math.floor(Math.random() * DOLL_ANCHORS.length), new THREE.Vector3(0, 1.65, 42));
  }

  private placeAtAnchor(idx: number, faceToward: THREE.Vector3): void {
    this.currentAnchorIdx = ((idx % DOLL_ANCHORS.length) + DOLL_ANCHORS.length) % DOLL_ANCHORS.length;
    const a = DOLL_ANCHORS[this.currentAnchorIdx];
    const fy = (a.floor - 1) * FLOOR_HEIGHT;
    this.root.position.set(a.x, fy, a.z);
    const yaw = Math.atan2(faceToward.x - a.x, faceToward.z - a.z);
    this.root.rotation.set(0, yaw, 0);
    this.headPivot.rotation.set(0.06, 0, (Math.random() - 0.5) * 0.45);
    this.rightArmPivot.rotation.x = Math.random() < 0.35 ? -0.95 : -0.15;
  }

  public isObservedByCamera(
    camera: THREE.Camera,
    collidersByFloor: Map<FloorId, AABBCollider[]>
  ): boolean {
    if (!this.isVisibleInWorld || !this.root.visible) return false;
    this.tmpDollEye.set(this.root.position.x, this.root.position.y + 0.96, this.root.position.z);
    camera.getWorldPosition(this.tmpEye);
    this.tmpDir.subVectors(this.tmpDollEye, this.tmpEye);
    const dist = this.tmpDir.length();
    if (dist > 34) return false;
    if (dist < 1.2) return true;

    camera.getWorldDirection(this.tmpFwd);
    this.tmpDir.divideScalar(dist);
    // Within ~60 deg half-cone of camera view
    if (this.tmpFwd.dot(this.tmpDir) < 0.48) return false;

    const floor: 1 | 2 | 3 =
      this.tmpEye.y >= 7.5 ? 3 : this.tmpEye.y >= 2.5 ? 2 : 1;
    const dollFloor = DOLL_ANCHORS[this.currentAnchorIdx].floor;
    if (Math.abs(floor - dollFloor) > 1) return false;

    // Simple sampled raycast against active wall/door colliders
    const cols = collidersByFloor.get(dollFloor);
    if (!cols) return true;
    const steps = Math.max(4, Math.min(24, Math.ceil(dist / 1.1)));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      this.rayStep.lerpVectors(this.tmpEye, this.tmpDollEye, t);
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (!c.active || !c.blocksSight) continue;
        if (
          this.rayStep.x >= c.minX &&
          this.rayStep.x <= c.maxX &&
          this.rayStep.y >= c.minY &&
          this.rayStep.y <= c.maxY &&
          this.rayStep.z >= c.minZ &&
          this.rayStep.z <= c.maxZ
        ) {
          return false;
        }
      }
    }
    return true;
  }

  public update(
    dt: number,
    camera: THREE.Camera,
    collidersByFloor: Map<FloorId, AABBCollider[]>,
    difficultyLevel: number,
    audio: HorrorAudio
  ): boolean {
    const observed = this.isObservedByCamera(camera, collidersByFloor);
    // Strict rule: completely motionless while directly visible to the player!
    if (observed) {
      this.unseenTimer = 0;
      this.wasObservedLastFrame = true;
      return true;
    }

    this.unseenTimer += dt;
    this.relocateCooldown -= dt;

    // Only relocate/reorient/vanish when player is NOT looking at the doll
    if (this.relocateCooldown <= 0 && this.unseenTimer > 1.35) {
      this.relocateCooldown = THREE.MathUtils.lerp(18, 8.5, difficultyLevel) + Math.random() * 5;
      this.unseenTimer = 0;

      camera.getWorldPosition(this.tmpEye);
      const playerFloor: 1 | 2 | 3 = this.tmpEye.y >= 7.5 ? 3 : this.tmpEye.y >= 2.5 ? 2 : 1;

      // Sometimes vanish briefly, otherwise move to another spot near player's floor
      if (this.isVisibleInWorld && Math.random() < 0.22) {
        this.isVisibleInWorld = false;
        this.root.visible = false;
        audio.playDollCue(this.root.position, 'scrape');
      } else {
        const candidates: number[] = [];
        for (let i = 0; i < DOLL_ANCHORS.length; i++) {
          if (i === this.currentAnchorIdx) continue;
          const a = DOLL_ANCHORS[i];
          const d = Math.hypot(a.x - this.tmpEye.x, a.z - this.tmpEye.z);
          if (a.floor === playerFloor && d >= 7.5 && d <= 36) {
            candidates.push(i);
          }
        }
        const chosen =
          candidates.length > 0
            ? candidates[Math.floor(Math.random() * candidates.length)]
            : Math.floor(Math.random() * DOLL_ANCHORS.length);
        this.isVisibleInWorld = true;
        this.root.visible = true;
        this.placeAtAnchor(chosen, this.tmpEye);

        // Ensure chosen spot isn't accidentally already in player's camera cone
        if (this.isObservedByCamera(camera, collidersByFloor)) {
          this.root.visible = false;
          this.isVisibleInWorld = false;
        } else {
          const cueRoll = Math.random();
          audio.playDollCue(
            this.root.position,
            cueRoll < 0.45 ? 'scrape' : cueRoll < 0.8 ? 'music_box' : 'giggle'
          );
        }
      }
    } else if (this.wasObservedLastFrame && this.unseenTimer > 0.35 && this.isVisibleInWorld) {
      // Subtle eerie head turn toward player's back while briefly unseen
      camera.getWorldPosition(this.tmpEye);
      const yaw = Math.atan2(
        this.tmpEye.x - this.root.position.x,
        this.tmpEye.z - this.root.position.z
      );
      this.root.rotation.y = yaw;
      this.headPivot.rotation.z = (Math.random() < 0.5 ? -1 : 1) * 0.38;
      this.wasObservedLastFrame = false;
    }

    return false;
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
