import * as THREE from 'three';
import { FLOOR_HEIGHT, SurfaceHazardKind } from '../types';

export interface SurfacePatch {
  kind: Exclude<SurfaceHazardKind, 'normal'>;
  floor: 1 | 2 | 3;
  x: number;
  z: number;
  radius: number;
  walkNoise: number;
  sprintNoise: number;
  crouchNoise: number;
}

export interface SurfaceStepInfo {
  kind: SurfaceHazardKind;
  noiseRadius: number;
}

export class SurfaceHazardSystem {
  public readonly root = new THREE.Group();
  public readonly patches: SurfacePatch[] = [];
  private readonly patchesByFloor = new Map<1 | 2 | 3, SurfacePatch[]>();
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor() {
    this.root.name = 'SurfaceHazards';
    this.patchesByFloor.set(1, []);
    this.patchesByFloor.set(2, []);
    this.patchesByFloor.set(3, []);
    this.buildPatches();
    this.buildVisuals();
  }

  private addPatch(
    kind: Exclude<SurfaceHazardKind, 'normal'>,
    floor: 1 | 2 | 3,
    x: number,
    z: number,
    radius: number
  ): void {
    const noiseTable: Record<
      Exclude<SurfaceHazardKind, 'normal'>,
      { walk: number; sprint: number; crouch: number }
    > = {
      glass: { walk: 26, sprint: 40, crouch: 4.5 },
      wood: { walk: 20, sprint: 32, crouch: 4.0 },
      puddle: { walk: 16, sprint: 27, crouch: 3.5 },
      paper: { walk: 12, sprint: 23, crouch: 2.5 },
    };
    const cfg = noiseTable[kind];
    const p: SurfacePatch = {
      kind,
      floor,
      x,
      z,
      radius,
      walkNoise: cfg.walk,
      sprintNoise: cfg.sprint,
      crouchNoise: cfg.crouch,
    };
    this.patches.push(p);
    this.patchesByFloor.get(floor)!.push(p);
  }

  private buildPatches(): void {
    // Floor 1: corridors, cafeteria, classrooms, restrooms, outer halls
    this.addPatch('glass', 1, -18.0, -4.5, 2.3);
    this.addPatch('glass', 1, 29.0, -17.5, 2.2);
    this.addPatch('glass', 1, -61.5, 5.5, 2.1);
    this.addPatch('glass', 1, 35.5, -27.0, 2.4);
    this.addPatch('wood', 1, -38.0, 2.0, 2.4);
    this.addPatch('wood', 1, 18.0, 12.0, 2.2);
    this.addPatch('wood', 1, 53.0, -2.0, 2.1);
    this.addPatch('paper', 1, -7.5, 25.0, 2.2);
    this.addPatch('paper', 1, 7.5, 31.0, 2.2);
    this.addPatch('paper', 1, -29.0, 32.0, 2.2);
    this.addPatch('puddle', 1, -18.0, 17.5, 2.2);
    this.addPatch('puddle', 1, 61.5, -5.0, 2.1);
    this.addPatch('puddle', 1, -53.0, -11.0, 2.0);

    // Floor 2: upper corridors, library, classrooms, bio approach
    this.addPatch('glass', 2, -12.0, -11.5, 2.2);
    this.addPatch('glass', 2, 18.0, -17.5, 2.3);
    this.addPatch('glass', 2, -35.5, 25.5, 2.2);
    this.addPatch('wood', 2, 0.0, -17.5, 2.5);
    this.addPatch('wood', 2, -38.0, -5.0, 2.2);
    this.addPatch('wood', 2, 38.0, 4.0, 2.2);
    this.addPatch('paper', 2, 35.5, -28.0, 2.6);
    this.addPatch('paper', 2, -7.5, 30.0, 2.2);
    this.addPatch('paper', 2, 7.5, 30.0, 2.2);
    this.addPatch('puddle', 2, -18.0, 17.5, 2.2);
    this.addPatch('puddle', 2, 53.0, 6.0, 2.1);
    this.addPatch('puddle', 2, -53.0, 12.0, 2.0);

    // Floor 3: dark high-tension halls, physics/chem/archive approaches
    this.addPatch('glass', 3, -18.0, -17.5, 2.4);
    this.addPatch('glass', 3, 28.0, -17.5, 2.3);
    this.addPatch('glass', 3, -35.5, -26.0, 2.3);
    this.addPatch('glass', 3, 35.5, -26.0, 2.2);
    this.addPatch('wood', 3, 12.0, 11.5, 2.3);
    this.addPatch('wood', 3, -38.0, 4.0, 2.2);
    this.addPatch('wood', 3, 38.0, -4.0, 2.2);
    this.addPatch('paper', 3, -7.5, 30.0, 2.2);
    this.addPatch('paper', 3, 35.5, 26.75, 2.1);
    this.addPatch('paper', 3, 53.0, -10.0, 2.0);
    this.addPatch('puddle', 3, -18.0, 8.0, 2.2);
    this.addPatch('puddle', 3, 18.0, -6.0, 2.2);
    this.addPatch('puddle', 3, -53.0, -10.0, 2.0);
  }

  private buildVisuals(): void {
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xc2e6f5,
      roughness: 0.08,
      metalness: 0.65,
      transparent: true,
      opacity: 0.78,
    });
    const paperMat = new THREE.MeshStandardMaterial({
      color: 0xd8d2c2,
      roughness: 0.88,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x4b3220,
      roughness: 0.86,
      metalness: 0.04,
    });
    const puddleMat = new THREE.MeshStandardMaterial({
      color: 0x0b161c,
      roughness: 0.06,
      metalness: 0.75,
      transparent: true,
      opacity: 0.74,
    });

    const shardGeo = new THREE.ConeGeometry(0.11, 0.04, 3);
    shardGeo.rotateX(Math.PI * 0.5);
    const paperGeo = new THREE.PlaneGeometry(0.28, 0.36);
    paperGeo.rotateX(-Math.PI * 0.5);
    const plankGeo = new THREE.BoxGeometry(0.32, 0.028, 1.55);
    const puddleGeo = new THREE.CircleGeometry(1.0, 14);
    puddleGeo.rotateX(-Math.PI * 0.5);

    this.disposables.push(
      glassMat,
      paperMat,
      woodMat,
      puddleMat,
      shardGeo,
      paperGeo,
      plankGeo,
      puddleGeo
    );

    const glassCount = this.patches.filter((p) => p.kind === 'glass').length * 14;
    const paperCount = this.patches.filter((p) => p.kind === 'paper').length * 9;
    const woodCount = this.patches.filter((p) => p.kind === 'wood').length * 5;
    const puddleCount = this.patches.filter((p) => p.kind === 'puddle').length;

    const glassInst = new THREE.InstancedMesh(shardGeo, glassMat, Math.max(1, glassCount));
    const paperInst = new THREE.InstancedMesh(paperGeo, paperMat, Math.max(1, paperCount));
    const woodInst = new THREE.InstancedMesh(plankGeo, woodMat, Math.max(1, woodCount));
    const puddleInst = new THREE.InstancedMesh(puddleGeo, puddleMat, Math.max(1, puddleCount));

    const dummy = new THREE.Object3D();
    let gi = 0;
    let pi = 0;
    let wi = 0;
    let pui = 0;

    for (let idx = 0; idx < this.patches.length; idx++) {
      const p = this.patches[idx];
      const baseY = (p.floor - 1) * FLOOR_HEIGHT + 0.025;
      const seed = idx * 17.31;

      if (p.kind === 'glass') {
        for (let k = 0; k < 14; k++) {
          const ang = ((seed + k * 2.39) % (Math.PI * 2));
          const rad = (0.18 + ((k * 0.37) % 0.78)) * p.radius;
          dummy.position.set(p.x + Math.cos(ang) * rad, baseY + 0.008, p.z + Math.sin(ang) * rad);
          dummy.rotation.set(0.08 * Math.sin(k), ang * 1.7, 0.06 * Math.cos(k));
          const sc = 0.65 + ((k * 0.29) % 0.95);
          dummy.scale.set(sc, 1, sc * 1.35);
          dummy.updateMatrix();
          glassInst.setMatrixAt(gi++, dummy.matrix);
        }
      } else if (p.kind === 'paper') {
        for (let k = 0; k < 9; k++) {
          const ang = ((seed + k * 1.91) % (Math.PI * 2));
          const rad = (0.15 + ((k * 0.41) % 0.75)) * p.radius;
          dummy.position.set(p.x + Math.cos(ang) * rad, baseY + 0.006 + k * 0.001, p.z + Math.sin(ang) * rad);
          dummy.rotation.set(0, ang + k * 0.8, 0);
          dummy.scale.set(0.85 + (k % 3) * 0.14, 1, 0.85 + ((k + 1) % 3) * 0.14);
          dummy.updateMatrix();
          paperInst.setMatrixAt(pi++, dummy.matrix);
        }
      } else if (p.kind === 'wood') {
        for (let k = 0; k < 5; k++) {
          const off = (k - 2) * 0.46;
          dummy.position.set(p.x + off, baseY + 0.005 + (k % 2) * 0.004, p.z + Math.sin(seed + k) * 0.25);
          dummy.rotation.set((k % 2 === 0 ? 1 : -1) * 0.018, (k - 2) * 0.08, 0);
          dummy.scale.set(1, 1, 0.88 + (k % 2) * 0.28);
          dummy.updateMatrix();
          woodInst.setMatrixAt(wi++, dummy.matrix);
        }
      } else {
        dummy.position.set(p.x, baseY + 0.005, p.z);
        dummy.rotation.set(0, seed, 0);
        dummy.scale.set(p.radius * 0.95, 1, p.radius * 0.78);
        dummy.updateMatrix();
        puddleInst.setMatrixAt(pui++, dummy.matrix);
      }
    }

    glassInst.count = gi;
    paperInst.count = pi;
    woodInst.count = wi;
    puddleInst.count = pui;
    [glassInst, paperInst, woodInst, puddleInst].forEach((inst) => {
      inst.instanceMatrix.needsUpdate = true;
      inst.receiveShadow = true;
      this.root.add(inst);
    });
  }

  public getSurfaceAt(
    pos: THREE.Vector3,
    isSprinting: boolean,
    isCrouching: boolean
  ): SurfaceStepInfo {
    const floor: 1 | 2 | 3 = pos.y >= 7.5 ? 3 : pos.y >= 2.5 ? 2 : 1;
    const list = this.patchesByFloor.get(floor);
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        const dx = pos.x - p.x;
        const dz = pos.z - p.z;
        if (dx * dx + dz * dz <= p.radius * p.radius) {
          return {
            kind: p.kind,
            noiseRadius: isCrouching ? p.crouchNoise : isSprinting ? p.sprintNoise : p.walkNoise,
          };
        }
      }
    }
    return {
      kind: 'normal',
      noiseRadius: isCrouching ? 3.0 : isSprinting ? 24.0 : 12.0,
    };
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
