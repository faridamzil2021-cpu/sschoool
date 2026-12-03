import * as THREE from 'three';
import { HorrorAudio } from '../audio/horrorAudio';
import { BuiltSchool } from './schoolBuilder';
import { AABBCollider, FLOOR_HEIGHT, FloorId } from '../types';

// ============================================================================
// FEATURE 8: CHANGING CORRIDORS & UNSTABLE SCHOOL LAYOUT
// ============================================================================
export interface ShiftingPartition {
  id: string;
  floor: 1 | 2 | 3;
  position: THREE.Vector3;
  rotY: number;
  width: number;
  mesh: THREE.Group;
  collider: AABBCollider;
  active: boolean;
  shiftAt: number;
}

export interface MutatingCorridorProp {
  floor: 1 | 2 | 3;
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  baseRotZ: number;
  mutated: boolean;
}

export class ChangingCorridorsSystem {
  public readonly root = new THREE.Group();
  public readonly partitions: ShiftingPartition[] = [];
  public readonly shiftingProps: MutatingCorridorProp[] = [];
  public readonly anomalyColliders: AABBCollider[] = [];

  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  private nextCycleAt = 24.0;

  constructor(colliders: AABBCollider[], collidersByFloor: Map<FloorId, AABBCollider[]>) {
    const trackG = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geos.push(g);
      return g;
    };
    const trackM = <T extends THREE.Material>(m: T): T => {
      this.mats.push(m);
      return m;
    };

    const gateMat = trackM(
      new THREE.MeshStandardMaterial({
        color: 0x202731,
        roughness: 0.65,
        metalness: 0.5,
      })
    );
    const hazardMat = trackM(
      new THREE.MeshStandardMaterial({
        color: 0x991b1b,
        emissive: new THREE.Color(0x450a0a),
        emissiveIntensity: 0.65,
        roughness: 0.45,
      })
    );

    // Strictly placed on redundant multi-path ring loops around Central Atrium (never softlocks any room/key/exit)
    const partitionSpecs: Array<{
      id: string;
      floor: 1 | 2 | 3;
      x: number;
      z: number;
      rotY: number;
      width: number;
    }> = [
      { id: 'shift_part_f1_nw', floor: 1, x: -7.5, z: -17.5, rotY: Math.PI / 2, width: 5.2 },
      { id: 'shift_part_f1_ec', floor: 1, x: 18.0, z: 3.5, rotY: 0, width: 5.2 },
      { id: 'shift_part_f2_ec', floor: 2, x: 18.0, z: 3.5, rotY: 0, width: 5.2 },
      { id: 'shift_part_f3_nw', floor: 3, x: -7.5, z: -17.5, rotY: Math.PI / 2, width: 5.2 },
    ];

    for (const s of partitionSpecs) {
      const fy = (s.floor - 1) * FLOOR_HEIGHT;
      const grp = new THREE.Group();
      grp.position.set(s.x, fy, s.z);
      grp.rotation.y = s.rotY;

      const slab = new THREE.Mesh(trackG(new THREE.BoxGeometry(s.width, 4.3, 0.36)), gateMat);
      slab.position.y = 2.15;
      const stripe = new THREE.Mesh(trackG(new THREE.BoxGeometry(s.width * 0.9, 0.24, 0.40)), hazardMat);
      stripe.position.y = 1.65;
      grp.add(slab, stripe);
      grp.visible = false;
      this.root.add(grp);

      const isXSpan = Math.abs(Math.cos(s.rotY)) > 0.5;
      const hw = isXSpan ? s.width * 0.5 : 0.24;
      const hd = isXSpan ? 0.24 : s.width * 0.5;
      const col: AABBCollider = {
        id: `col_${s.id}`,
        minX: s.x - hw,
        maxX: s.x + hw,
        minY: fy,
        maxY: fy + 4.3,
        minZ: s.z - hd,
        maxZ: s.z + hd,
        blocksSight: true,
        active: false,
        tag: 'wall',
      };
      colliders.push(col);
      collidersByFloor.get(s.floor)?.push(col);
      this.anomalyColliders.push(col);

      this.partitions.push({
        id: s.id,
        floor: s.floor,
        position: new THREE.Vector3(s.x, fy, s.z),
        rotY: s.rotY,
        width: s.width,
        mesh: grp,
        collider: col,
        active: false,
        shiftAt: 0,
      });
    }

    // Crooked corridor wall plaques / distorted frames that warp as school destabilizes
    const frameGeo = trackG(new THREE.BoxGeometry(1.15, 0.78, 0.08));
    const frameMat = trackM(
      new THREE.MeshStandardMaterial({ color: 0x2b241d, roughness: 0.72, metalness: 0.25 })
    );
    const plaqueSpots: Array<{ floor: 1 | 2 | 3; x: number; z: number; rotY: number }> = [
      { floor: 1, x: -3.5, z: 20.28, rotY: Math.PI },
      { floor: 1, x: -20.8, z: 2.0, rotY: Math.PI / 2 },
      { floor: 2, x: 4.5, z: 20.28, rotY: Math.PI },
      { floor: 2, x: 20.8, z: -2.0, rotY: -Math.PI / 2 },
      { floor: 3, x: 4.5, z: -20.28, rotY: 0 },
      { floor: 3, x: -20.8, z: 2.0, rotY: Math.PI / 2 },
    ];
    for (const p of plaqueSpots) {
      const fy = (p.floor - 1) * FLOOR_HEIGHT;
      const m = new THREE.Mesh(frameGeo, frameMat);
      m.position.set(p.x, fy + 2.05, p.z);
      m.rotation.y = p.rotY;
      this.root.add(m);
      this.shiftingProps.push({
        floor: p.floor,
        mesh: m,
        basePos: m.position.clone(),
        baseRotZ: 0,
        mutated: false,
      });
    }
  }

  public reset(): void {
    this.nextCycleAt = 24.0;
    for (const p of this.partitions) {
      p.active = false;
      p.mesh.visible = false;
      p.collider.active = false;
    }
    for (const pr of this.shiftingProps) {
      pr.mutated = false;
      pr.mesh.position.copy(pr.basePos);
      pr.mesh.rotation.z = pr.baseRotZ;
    }
  }

  public triggerLayoutShift(
    elapsed: number,
    playerPos: THREE.Vector3,
    snakePos: THREE.Vector3,
    school: BuiltSchool,
    audio: HorrorAudio,
    onBlockedArea?: (pos: THREE.Vector3, radius: number, duration: number) => void
  ): ShiftingPartition | null {
    // Only keep at most 1 partition active on a given floor so parallel paths always remain open
    const candidates = this.partitions.filter((p) => {
      const dPlayer = p.position.distanceTo(playerPos);
      const dSnake = p.position.distanceTo(snakePos);
      return dPlayer > 7.5 && dSnake > 5.5;
    });
    if (candidates.length === 0) return null;

    // Deactivate all old partitions cleanly before activating a fresh one so loops never stack
    for (const p of this.partitions) {
      p.active = false;
      p.mesh.visible = false;
      p.collider.active = false;
    }

    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    chosen.active = true;
    chosen.mesh.visible = true;
    chosen.collider.active = true;
    chosen.shiftAt = elapsed;

    // Mutate corridor lighting & skew hallway decor frames
    school.triggerLightEventAt(chosen.position, 'corridor_red', 10.0, elapsed);
    audio.playCorridorShiftCue(chosen.position);
    onBlockedArea?.(chosen.position, 4.2, 26.0);

    for (const pr of this.shiftingProps) {
      if (pr.floor === chosen.floor || Math.random() < 0.45) {
        pr.mutated = !pr.mutated;
        pr.mesh.rotation.z = pr.mutated ? (Math.random() < 0.5 ? 0.34 : -0.34) : 0;
        pr.mesh.position.y = pr.basePos.y + (pr.mutated ? -0.22 : 0);
      }
    }

    this.nextCycleAt = Math.max(this.nextCycleAt, elapsed + 32 + Math.random() * 18);
    return chosen;
  }

  public update(
    elapsed: number,
    playerPos: THREE.Vector3,
    snakePos: THREE.Vector3,
    school: BuiltSchool,
    audio: HorrorAudio,
    onBlockedArea?: (pos: THREE.Vector3, radius: number, duration: number) => void
  ): void {
    // Expire active partition after 28s so corridors subtly shift back & forth
    for (const p of this.partitions) {
      if (p.active && elapsed - p.shiftAt >= 28.0 && p.position.distanceTo(playerPos) > 6.5) {
        p.active = false;
        p.mesh.visible = false;
        p.collider.active = false;
      }
    }

    if (elapsed >= this.nextCycleAt) {
      this.nextCycleAt = elapsed + 32 + Math.random() * 20;
      this.triggerLayoutShift(elapsed, playerPos, snakePos, school, audio, onBlockedArea);
    }
  }

  public dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}

// ============================================================================
// FEATURE 11: CEILING COLLAPSE EVENTS
// ============================================================================
export type CollapsePhase = 'idle' | 'warning' | 'falling' | 'rubble';

export interface CeilingCollapseZone {
  id: string;
  floor: 1 | 2 | 3;
  position: THREE.Vector3;
  phase: CollapsePhase;
  phaseStartedAt: number;
  slabMesh: THREE.Mesh;
  rubbleGroup: THREE.Group;
  dustGroup: THREE.Group;
  collider: AABBCollider;
  hitPlayerThisCycle: boolean;
}

export class CeilingCollapseSystem {
  public readonly root = new THREE.Group();
  public readonly zones: CeilingCollapseZone[] = [];

  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  private nextCollapseAt = 34.0;

  constructor(colliders: AABBCollider[], collidersByFloor: Map<FloorId, AABBCollider[]>) {
    const trackG = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geos.push(g);
      return g;
    };
    const trackM = <T extends THREE.Material>(m: T): T => {
      this.mats.push(m);
      return m;
    };

    const slabGeo = trackG(new THREE.BoxGeometry(3.2, 0.34, 2.8));
    const chunkGeo = trackG(new THREE.DodecahedronGeometry(0.45, 0));
    const dustGeo = trackG(new THREE.SphereGeometry(0.16, 6, 6));

    const slabMat = trackM(
      new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.9, metalness: 0.1 })
    );
    const dustMat = trackM(
      new THREE.MeshBasicMaterial({ color: 0x9ca3af, transparent: true, opacity: 0.45 })
    );

    // Strictly placed on redundant ring loops so alternate hallways always stay navigable
    const specs: Array<{ id: string; floor: 1 | 2 | 3; x: number; z: number }> = [
      { id: 'collapse_f1_w', floor: 1, x: -18.0, z: -4.0 },
      { id: 'collapse_f1_n', floor: 1, x: 7.0, z: -17.5 },
      { id: 'collapse_f2_ne', floor: 2, x: 24.5, z: -17.5 },
      { id: 'collapse_f2_w', floor: 2, x: -18.0, z: -4.0 },
      { id: 'collapse_f3_ws', floor: 3, x: -38.0, z: 2.0 },
      { id: 'collapse_f3_s', floor: 3, x: -7.5, z: 17.5 },
    ];

    for (const s of specs) {
      const fy = (s.floor - 1) * FLOOR_HEIGHT;
      const slabMesh = new THREE.Mesh(slabGeo, slabMat);
      slabMesh.position.set(s.x, fy + 4.45, s.z);
      slabMesh.visible = false;
      this.root.add(slabMesh);

      const rubbleGroup = new THREE.Group();
      rubbleGroup.position.set(s.x, fy, s.z);
      for (let k = 0; k < 5; k++) {
        const chunk = new THREE.Mesh(chunkGeo, slabMat);
        const ang = (k / 5) * Math.PI * 2;
        chunk.position.set(Math.cos(ang) * 0.85, 0.25 + (k % 2) * 0.18, Math.sin(ang) * 0.72);
        chunk.rotation.set(k * 0.7, k * 1.1, k * 0.5);
        chunk.scale.set(1.1, 0.7, 0.9);
        rubbleGroup.add(chunk);
      }
      rubbleGroup.visible = false;
      this.root.add(rubbleGroup);

      const dustGroup = new THREE.Group();
      dustGroup.position.set(s.x, fy, s.z);
      for (let d = 0; d < 6; d++) {
        const dp = new THREE.Mesh(dustGeo, dustMat);
        dp.position.set(((d % 3) - 1) * 0.9, 1.5 + d * 0.4, (d < 3 ? -1 : 1) * 0.55);
        dustGroup.add(dp);
      }
      dustGroup.visible = false;
      this.root.add(dustGroup);

      const col: AABBCollider = {
        id: `col_${s.id}`,
        minX: s.x - 1.55,
        maxX: s.x + 1.55,
        minY: fy,
        maxY: fy + 2.1,
        minZ: s.z - 1.35,
        maxZ: s.z + 1.35,
        blocksSight: false,
        active: false,
        tag: 'prop',
      };
      colliders.push(col);
      collidersByFloor.get(s.floor)?.push(col);

      this.zones.push({
        id: s.id,
        floor: s.floor,
        position: new THREE.Vector3(s.x, fy, s.z),
        phase: 'idle',
        phaseStartedAt: 0,
        slabMesh,
        rubbleGroup,
        dustGroup,
        collider: col,
        hitPlayerThisCycle: false,
      });
    }
  }

  public reset(): void {
    this.nextCollapseAt = 32.0;
    for (const z of this.zones) {
      z.phase = 'idle';
      z.slabMesh.visible = false;
      z.rubbleGroup.visible = false;
      z.dustGroup.visible = false;
      z.collider.active = false;
      z.hitPlayerThisCycle = false;
    }
  }

  public triggerNearPlayer(
    playerPos: THREE.Vector3,
    playerFloor: FloorId,
    elapsed: number,
    audio: HorrorAudio,
    preferredId?: string
  ): CeilingCollapseZone | null {
    if (playerFloor === 0) return null;
    let best: CeilingCollapseZone | null = null;
    let bestDist = 26.0;
    for (const z of this.zones) {
      if (z.phase !== 'idle') continue;
      if (preferredId && z.id === preferredId) {
        best = z;
        break;
      }
      if (z.floor !== playerFloor) continue;
      const d = Math.hypot(z.position.x - playerPos.x, z.position.z - playerPos.z);
      if (d < bestDist && d > 2.4) {
        bestDist = d;
        best = z;
      }
    }
    if (!best) return null;

    best.phase = 'warning';
    best.phaseStartedAt = elapsed;
    best.hitPlayerThisCycle = false;
    best.slabMesh.visible = true;
    best.slabMesh.position.set(best.position.x, best.position.y + 4.45, best.position.z);
    best.slabMesh.rotation.set(0, 0, 0);
    best.dustGroup.visible = true;
    best.rubbleGroup.visible = false;
    best.collider.active = false;
    audio.playCeilingCrack(best.position);
    return best;
  }

  public update(
    elapsed: number,
    playerPos: THREE.Vector3,
    playerFloor: FloorId,
    audio: HorrorAudio,
    callbacks: {
      onPlayerHit: (zone: CeilingCollapseZone) => void;
      onCollapseImpact: (zone: CeilingCollapseZone) => void;
    }
  ): void {
    if (elapsed >= this.nextCollapseAt) {
      this.nextCollapseAt = elapsed + 38 + Math.random() * 24;
      this.triggerNearPlayer(playerPos, playerFloor, elapsed, audio);
    }

    for (const z of this.zones) {
      if (z.phase === 'idle') continue;
      const age = elapsed - z.phaseStartedAt;

      if (z.phase === 'warning') {
        // Pre-collapse plaster dust trickle & sagging slab jitter
        z.slabMesh.position.y = z.position.y + 4.42 - age * 0.14;
        z.slabMesh.rotation.z = Math.sin(elapsed * 32) * 0.05;
        for (let i = 0; i < z.dustGroup.children.length; i++) {
          const d = z.dustGroup.children[i];
          d.position.y = 4.2 - ((age * 2.4 + i * 0.65) % 4.0);
        }
        if (age >= 1.85) {
          z.phase = 'falling';
          z.phaseStartedAt = elapsed;
        }
      } else if (z.phase === 'falling') {
        const t = THREE.MathUtils.clamp(age / 0.42, 0, 1);
        z.slabMesh.position.y = THREE.MathUtils.lerp(z.position.y + 4.15, z.position.y + 0.18, t * t);
        z.slabMesh.rotation.z = THREE.MathUtils.lerp(0.05, 0.14, t);
        if (t >= 1) {
          z.phase = 'rubble';
          z.phaseStartedAt = elapsed;
          z.dustGroup.visible = false;
          z.rubbleGroup.visible = true;
          z.collider.active = true;
          audio.playCeilingCollapseImpact(z.position);
          callbacks.onCollapseImpact(z);

          // Check direct non-lethal hit against player (push back gently out of rubble collider too)
          const horiz = Math.hypot(playerPos.x - z.position.x, playerPos.z - z.position.z);
          if (Math.abs(playerPos.y - z.position.y) < 2.2 && horiz < 2.35 && !z.hitPlayerThisCycle) {
            z.hitPlayerThisCycle = true;
            callbacks.onPlayerHit(z);
          }
        }
      } else if (z.phase === 'rubble') {
        // Clear rubble after 24s so school loops reopen cleanly
        if (age >= 24.0 && Math.hypot(playerPos.x - z.position.x, playerPos.z - z.position.z) > 4.5) {
          z.phase = 'idle';
          z.slabMesh.visible = false;
          z.rubbleGroup.visible = false;
          z.collider.active = false;
        }
      }
    }
  }

  public dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}
