import * as THREE from 'three';
import { HorrorAudio } from '../audio/horrorAudio';
import { FLOOR_HEIGHT } from '../types';

export type HallwayTrapKind = 'ceiling_debris' | 'electric_puddle' | 'snare_wire';

export interface HallwayTrap {
  id: string;
  kind: HallwayTrapKind;
  floor: 1 | 2 | 3;
  x: number;
  z: number;
  radius: number;
  active: boolean;
  cooldownUntil: number;
  telegraphMesh: THREE.Object3D;
  hazardMesh: THREE.Object3D;
  /** Used by electric puddles for pulsing hazard cycles */
  cycleOffset: number;
}

export interface TrapUpdateResult {
  movementScale: number;
  stunRemaining: number;
  cameraShake: number;
  screenFlash: number;
  triggeredBanner: string | null;
}

export class HallwayTrapSystem {
  public readonly root = new THREE.Group();
  public readonly traps: HallwayTrap[] = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];

  private stunRemaining = 0;
  private shockFlash = 0;
  private readonly tmpPos = new THREE.Vector3();

  constructor() {
    this.root.name = 'HallwayTraps';
    this.buildTraps();
    this.reset(0.2);
  }

  private buildTraps(): void {
    const wireMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.75,
      roughness: 0.4,
      metalness: 0.8,
    });
    const dustMat = new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      roughness: 0.95,
      transparent: true,
      opacity: 0.42,
    });
    const debrisMat = new THREE.MeshStandardMaterial({
      color: 0x4b5563,
      roughness: 0.9,
    });
    const snareMat = new THREE.MeshStandardMaterial({
      color: 0x92400e,
      emissive: 0x451a03,
      emissiveIntensity: 0.3,
      roughness: 0.7,
    });

    const wireGeo = new THREE.BoxGeometry(1.75, 0.04, 0.05);
    const puddleRingGeo = new THREE.RingGeometry(0.45, 0.92, 16);
    puddleRingGeo.rotateX(-Math.PI / 2);
    const dustGeo = new THREE.CylinderGeometry(0.42, 0.92, 0.04, 12);
    const blockGeo = new THREE.BoxGeometry(0.42, 0.24, 0.42);
    const tripGeo = new THREE.CylinderGeometry(0.015, 0.015, 2.2, 6);
    tripGeo.rotateZ(Math.PI / 2);

    this.disposables.push(
      wireMat,
      dustMat,
      debrisMat,
      snareMat,
      wireGeo,
      puddleRingGeo,
      dustGeo,
      blockGeo,
      tripGeo
    );

    const specs: Array<{
      id: string;
      kind: HallwayTrapKind;
      floor: 1 | 2 | 3;
      x: number;
      z: number;
    }> = [
      // Floor 1
      { id: 'trap_f1_elec_w', kind: 'electric_puddle', floor: 1, x: -18.0, z: 17.5 },
      { id: 'trap_f1_ce_n', kind: 'ceiling_debris', floor: 1, x: 18.0, z: -17.5 },
      { id: 'trap_f1_sn_e', kind: 'snare_wire', floor: 1, x: 38.0, z: 2.0 },
      { id: 'trap_f1_elec_ow', kind: 'electric_puddle', floor: 1, x: -53.0, z: -11.0 },
      // Floor 2
      { id: 'trap_f2_ce_n', kind: 'ceiling_debris', floor: 2, x: -18.0, z: -17.5 },
      { id: 'trap_f2_elec_s', kind: 'electric_puddle', floor: 2, x: -18.0, z: 17.5 },
      { id: 'trap_f2_sn_e', kind: 'snare_wire', floor: 2, x: 38.0, z: -10.0 },
      { id: 'trap_f2_ce_lib', kind: 'ceiling_debris', floor: 2, x: 35.5, z: -22.5 },
      // Floor 3
      { id: 'trap_f3_elec_w', kind: 'electric_puddle', floor: 3, x: -18.0, z: 8.0 },
      { id: 'trap_f3_ce_s', kind: 'ceiling_debris', floor: 3, x: 0.0, z: 17.5 },
      { id: 'trap_f3_sn_w', kind: 'snare_wire', floor: 3, x: -38.0, z: -10.0 },
      { id: 'trap_f3_elec_e', kind: 'electric_puddle', floor: 3, x: 18.0, z: -6.0 },
    ];

    specs.forEach((s, idx) => {
      const fy = (s.floor - 1) * FLOOR_HEIGHT;
      const group = new THREE.Group();
      group.position.set(s.x, fy, s.z);

      let telegraph: THREE.Object3D;
      let hazard: THREE.Object3D;
      if (s.kind === 'electric_puddle') {
        telegraph = new THREE.Mesh(wireGeo, wireMat);
        telegraph.position.y = 0.04;
        hazard = new THREE.Mesh(puddleRingGeo, wireMat);
        hazard.position.y = 0.03;
      } else if (s.kind === 'ceiling_debris') {
        telegraph = new THREE.Mesh(dustGeo, dustMat);
        telegraph.position.y = 0.03;
        hazard = new THREE.Mesh(blockGeo, debrisMat);
        hazard.position.y = 4.2;
        hazard.visible = false;
      } else {
        telegraph = new THREE.Mesh(tripGeo, snareMat);
        telegraph.position.y = 0.14;
        hazard = new THREE.Mesh(dustGeo, snareMat);
        hazard.position.y = 0.025;
      }

      group.add(telegraph, hazard);
      this.root.add(group);
      this.traps.push({
        id: s.id,
        kind: s.kind,
        floor: s.floor,
        x: s.x,
        z: s.z,
        radius: 1.25,
        active: true,
        cooldownUntil: 0,
        telegraphMesh: telegraph,
        hazardMesh: hazard,
        cycleOffset: idx * 1.37,
      });
    });
  }

  public reset(difficultyLevel = 0.2): void {
    this.stunRemaining = 0;
    this.shockFlash = 0;
    // Enable an unpredictable subset that grows with difficulty
    const enableChance = THREE.MathUtils.clamp(0.5 + difficultyLevel * 0.45, 0.5, 0.95);
    for (let i = 0; i < this.traps.length; i++) {
      const t = this.traps[i];
      t.active = Math.random() < enableChance || i < 4;
      t.cooldownUntil = 0;
      t.telegraphMesh.visible = t.active;
      t.hazardMesh.visible = t.active && t.kind !== 'ceiling_debris';
      if (t.kind === 'ceiling_debris') {
        t.hazardMesh.position.y = 4.2;
      }
    }
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    isHiding: boolean,
    isCrouching: boolean,
    difficultyLevel: number,
    audio: HorrorAudio,
    onNoise: (pos: THREE.Vector3, radius: number) => void
  ): TrapUpdateResult {
    this.stunRemaining = Math.max(0, this.stunRemaining - dt);
    this.shockFlash = Math.max(0, this.shockFlash - dt * 2.4);

    let cameraShake = 0;
    let triggeredBanner: string | null = null;
    const playerFloor: 1 | 2 | 3 = playerPos.y >= 7.5 ? 3 : playerPos.y >= 2.5 ? 2 : 1;

    for (let i = 0; i < this.traps.length; i++) {
      const trap = this.traps[i];
      if (!trap.active) continue;

      if (trap.kind === 'ceiling_debris' && trap.hazardMesh.visible && trap.hazardMesh.position.y > 0.14) {
        trap.hazardMesh.position.y = Math.max(0.14, trap.hazardMesh.position.y - dt * 13.5);
      }

      if (trap.kind === 'electric_puddle') {
        const pulse = Math.sin(elapsed * 3.1 + trap.cycleOffset);
        const live = pulse > -0.15;
        trap.hazardMesh.visible = live;
      }

      if (isHiding || elapsed < trap.cooldownUntil || trap.floor !== playerFloor) continue;

      const dx = playerPos.x - trap.x;
      const dz = playerPos.z - trap.z;
      if (dx * dx + dz * dz > trap.radius * trap.radius) continue;

      // Snare wire can be avoided safely when crouching carefully!
      if (trap.kind === 'snare_wire' && isCrouching) continue;
      // Electric puddle is safe during brief off-cycle
      if (trap.kind === 'electric_puddle' && !trap.hazardMesh.visible) continue;

      // Trigger non-lethal trap: temporary slow/stagger + loud noise alert
      trap.cooldownUntil = elapsed + THREE.MathUtils.lerp(24, 14, difficultyLevel);
      this.tmpPos.set(trap.x, (trap.floor - 1) * FLOOR_HEIGHT + 0.5, trap.z);

      if (trap.kind === 'electric_puddle') {
        this.stunRemaining = Math.max(this.stunRemaining, 1.05);
        this.shockFlash = 0.85;
        cameraShake = 0.22;
        audio.playTrapSparkShock(this.tmpPos);
        onNoise(this.tmpPos, 28);
        triggeredBanner = 'EXPOSED WIRE SHOCK — IT HEARD THE ARC!';
      } else if (trap.kind === 'ceiling_debris') {
        trap.hazardMesh.visible = true;
        trap.hazardMesh.position.y = 3.9;
        this.stunRemaining = Math.max(this.stunRemaining, 1.25);
        this.shockFlash = 0.45;
        cameraShake = 0.34;
        audio.playTrapCeilingCrash(this.tmpPos);
        onNoise(this.tmpPos, 34);
        triggeredBanner = 'COLLAPSING CEILING DEBRIS!';
      } else {
        this.stunRemaining = Math.max(this.stunRemaining, 1.35);
        this.shockFlash = 0.35;
        cameraShake = 0.26;
        audio.playTrapSnareSnap(this.tmpPos);
        onNoise(this.tmpPos, 30);
        triggeredBanner = 'TRIPWIRE SNARE — MOVEMENT SLOWED!';
      }
    }

    const movementScale = this.stunRemaining > 0 ? 0.42 : 1.0;
    return {
      movementScale,
      stunRemaining: this.stunRemaining,
      cameraShake,
      screenFlash: this.shockFlash,
      triggeredBanner,
    };
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
