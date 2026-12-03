import * as THREE from 'three';
import { HorrorAudio } from '../audio/horrorAudio';
import { PlayerPercept } from '../snake/snakeAI';
import {
  AABBCollider,
  DifficultyMode,
  DoorInteractable,
  FLOOR_HEIGHT,
  FloorId,
  NavNode,
} from '../types';
import { Floor2StalkerModel, StalkerAnimState } from './floor2StalkerModel';

export type Floor2StalkerState = 'patrol' | 'inspect' | 'investigate' | 'chase';

export interface Floor2StalkerUpdateResult {
  state: Floor2StalkerState;
  proximity: number;
  attackHit: { damage: number; knockDir: THREE.Vector3 } | null;
}

const FLOOR2_Y = FLOOR_HEIGHT; // 5.0m
const STALKER_RADIUS = 0.36;
const STALKER_EYE_OFFSET = 1.30;

const _rayDir = new THREE.Vector3();
const _toPlayer = new THREE.Vector3();
const _targetVec = new THREE.Vector3();
const _knockDir = new THREE.Vector3();

function rayIntersectsAABB(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  box: AABBCollider
): boolean {
  let tmin = 0;
  let tmax = maxDist;

  if (Math.abs(dx) < 1e-6) {
    if (ox < box.minX || ox > box.maxX) return false;
  } else {
    const inv = 1 / dx;
    let t1 = (box.minX - ox) * inv;
    let t2 = (box.maxX - ox) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  if (Math.abs(dy) < 1e-6) {
    if (oy < box.minY || oy > box.maxY) return false;
  } else {
    const inv = 1 / dy;
    let t1 = (box.minY - oy) * inv;
    let t2 = (box.maxY - oy) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  if (Math.abs(dz) < 1e-6) {
    if (oz < box.minZ || oz > box.maxZ) return false;
  } else {
    const inv = 1 / dz;
    let t1 = (box.minZ - oz) * inv;
    let t2 = (box.maxZ - oz) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  return tmin >= 0 && tmin <= maxDist;
}

function isExcludedFloor2StairNode(id: string): boolean {
  return (
    id.includes('_stair_') ||
    id === 'f2_w_landing' ||
    id === 'f2_e_landing'
  );
}

/**
 * Autonomous hunched stalker haunting strictly Floor 2 (y = 5.0).
 * Freely patrols every Floor 2 corridor, classroom, lab, library, and office,
 * opens unlocked doors, listens for Floor 2 sounds, chases on sight, and never
 * leaves Floor 2 or gets stuck on geometry.
 */
export class Floor2StalkerAI {
  public readonly position = new THREE.Vector3(35.5, FLOOR2_Y, 26.75);
  public yaw = Math.PI;
  public state: Floor2StalkerState = 'patrol';
  public currentMoveSpeed = 0;
  public difficultyMode: DifficultyMode = 'hard';
  public difficultyLevel = 0.25;

  private readonly floor2Nodes: NavNode[] = [];
  private readonly nodeIndexMap = new Map<string, number>();
  private readonly neighborsIdx: Int32Array[] = [];
  private readonly solidColliders: AABBCollider[] = [];
  private readonly sightColliders: AABBCollider[] = [];
  private readonly doors: DoorInteractable[];
  private readonly model: Floor2StalkerModel;
  private readonly audio: HorrorAudio;
  private isDoorPuzzleLocked: ((doorId: string) => boolean) | null = null;

  // A* reusable scratch typed arrays
  private astarStamp = 1;
  private readonly closedStamp: Int32Array;
  private readonly openStamp: Int32Array;
  private readonly cameFromIdx: Int32Array;
  private readonly gScoreArr: Float32Array;
  private readonly fScoreArr: Float32Array;
  private readonly heapIdx: Int32Array;
  private readonly heapPos: Int32Array;
  private readonly visitedTimesArr: Float64Array;
  private readonly blockedUntilArr: Float64Array;

  private path: NavNode[] = [];
  private pathIdx = 0;
  private currentGoalNodeIdx = -1;

  // Memory & detection
  private hasLastKnown = false;
  private lastKnownPos = new THREE.Vector3();
  private lastKnownDir = new THREE.Vector3();
  private lastSeenTime = -100;
  private currentlyVisible = false;
  private simElapsed = 0;
  private stopped = false;

  // Room peering / inspection
  private inspectTimer = 0;
  private inspectYawBase = 0;
  private inspectLookAngle = 0;

  // Anti-stuck & steering
  private progressCheckTimer = 0;
  private lastProgressPos = new THREE.Vector3();
  private directChaseBlocked = false;
  private directChaseCooldown = 0;
  private chaseReplanCooldown = 0;
  private lastNoisePlanAt = -10;
  private lastNoisePos = new THREE.Vector3(999, 999, 999);

  // Attack state
  private attackCooldown = 0;
  private attackWindup = 0;
  private attackAnimTimer = 0; // >0 plays full slash animation (0 -> 0.42s)
  private attackHitPending = false;

  // Audio pacing
  private footstepAccum = 0;
  private nextVocalAt = 6.0;
  private lastAlertVocalAt = -10;

  constructor(
    allNavNodes: Map<string, NavNode>,
    colliders: AABBCollider[],
    collidersByFloor: Map<FloorId, AABBCollider[]>,
    doors: DoorInteractable[],
    model: Floor2StalkerModel,
    audio: HorrorAudio
  ) {
    // Filter strictly to walkable Floor 2 deck nodes (exclude stair ramps & stairwell shafts)
    for (const node of allNavNodes.values()) {
      if (node.floor === 2 && !isExcludedFloor2StairNode(node.id)) {
        this.floor2Nodes.push(node);
      }
    }
    const nCount = this.floor2Nodes.length;
    for (let i = 0; i < nCount; i++) {
      this.nodeIndexMap.set(this.floor2Nodes[i].id, i);
    }
    this.neighborsIdx = this.floor2Nodes.map((node) => {
      const list: number[] = [];
      for (const nId of node.neighbors) {
        const ni = this.nodeIndexMap.get(nId);
        if (ni !== undefined) list.push(ni);
      }
      return new Int32Array(list);
    });

    this.closedStamp = new Int32Array(nCount);
    this.openStamp = new Int32Array(nCount);
    this.cameFromIdx = new Int32Array(nCount);
    this.gScoreArr = new Float32Array(nCount);
    this.fScoreArr = new Float32Array(nCount);
    this.heapIdx = new Int32Array(nCount);
    this.heapPos = new Int32Array(nCount);
    this.visitedTimesArr = new Float64Array(nCount);
    this.blockedUntilArr = new Float64Array(nCount);

    const f2Colliders = collidersByFloor.get(2) ?? colliders;
    for (let i = 0; i < f2Colliders.length; i++) {
      const c = f2Colliders[i];
      if (c.tag !== 'floor') {
        this.solidColliders.push(c);
      }
      if (c.blocksSight) {
        this.sightColliders.push(c);
      }
    }

    this.doors = doors.filter((d) => Math.abs(d.center.y - FLOOR2_Y) < 2.6);
    this.model = model;
    this.audio = audio;

    this.reset();
  }

  public setDifficultyMode(mode: DifficultyMode): void {
    this.difficultyMode = mode;
  }

  public setDifficulty(level: number): void {
    this.difficultyLevel = THREE.MathUtils.clamp(level, 0, 1);
  }

  public setDoorLockChecker(cb: ((doorId: string) => boolean) | null): void {
    this.isDoorPuzzleLocked = cb;
  }

  public stopHunting(): void {
    this.stopped = true;
    this.currentMoveSpeed = 0;
  }

  public reset(): void {
    // Spawn in 2F Study Wing Hallway (far from player's 1F Reception start)
    this.position.set(35.5, FLOOR2_Y, 26.75);
    this.yaw = Math.PI;
    this.state = 'patrol';
    this.currentMoveSpeed = 0;
    this.stopped = false;
    this.path = [];
    this.pathIdx = 0;
    this.currentGoalNodeIdx = -1;
    this.hasLastKnown = false;
    this.lastKnownDir.set(0, 0, 0);
    this.lastSeenTime = -100;
    this.currentlyVisible = false;
    this.simElapsed = 0;
    this.inspectTimer = 0;
    this.inspectLookAngle = 0;
    this.progressCheckTimer = 0;
    this.lastProgressPos.copy(this.position);
    this.directChaseBlocked = false;
    this.directChaseCooldown = 0;
    this.chaseReplanCooldown = 0;
    this.lastNoisePlanAt = -10;
    this.lastNoisePos.set(999, 999, 999);
    this.attackCooldown = 0;
    this.attackWindup = 0;
    this.attackAnimTimer = 0;
    this.attackHitPending = false;
    this.footstepAccum = 0;
    this.nextVocalAt = 4.5 + Math.random() * 5.0;
    this.lastAlertVocalAt = -10;

    this.visitedTimesArr.fill(-120);
    this.blockedUntilArr.fill(-1);

    this.pickNextPatrolTarget(0);
    this.model.updatePose(this.position, this.yaw, 0, 'patrol', 0.016, 0, 0, 0, 0);
  }

  public notifyNoise(origin: THREE.Vector3, radius: number): void {
    if (this.stopped) return;
    // Strictly Floor 2 / top-of-stairs noises
    if (Math.abs(origin.y - FLOOR2_Y) > 3.6) return;

    const hearMult = this.difficultyMode === 'nightmare' ? 1.25 : 1.08;
    const dist = Math.hypot(origin.x - this.position.x, origin.z - this.position.z);
    if (dist > radius * hearMult) return;

    if (this.state === 'chase' && this.currentlyVisible) return;

    if (
      this.simElapsed - this.lastNoisePlanAt < 1.15 &&
      Math.hypot(origin.x - this.lastNoisePos.x, origin.z - this.lastNoisePos.z) < 2.2
    ) {
      return;
    }

    this.lastNoisePlanAt = this.simElapsed;
    this.lastNoisePos.set(origin.x, FLOOR2_Y, origin.z);
    this.lastKnownPos.set(origin.x, FLOOR2_Y, origin.z);
    this.hasLastKnown = true;
    this.inspectTimer = 0;

    if (this.state !== 'chase') {
      this.state = 'investigate';
    }
    this.planPathToPosition(this.lastKnownPos, this.simElapsed);
  }

  private isNodeSealedByPuzzle(node: NavNode): boolean {
    if (!this.isDoorPuzzleLocked) return false;
    if (node.id === 'f2_fsw_sw') {
      return (
        this.isDoorPuzzleLocked('door_fsw_sw_f2') &&
        this.isDoorPuzzleLocked('door_fsw_div_f2')
      );
    }
    if (node.id === 'f2_fne_ne') {
      return (
        this.isDoorPuzzleLocked('door_fne_ne_f2') &&
        this.isDoorPuzzleLocked('door_fne_div_f2')
      );
    }
    return false;
  }

  private findClosestNodeIdx(pos: THREE.Vector3, preferUnsealed = true): number {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < this.floor2Nodes.length; i++) {
      const n = this.floor2Nodes[i];
      if (preferUnsealed && this.isNodeSealedByPuzzle(n)) continue;
      const dx = n.x - pos.x;
      const dz = n.z - pos.z;
      const d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  private computePathIdx(startIdx: number, goalIdx: number, elapsed: number): NavNode[] {
    const nCount = this.floor2Nodes.length;
    if (nCount === 0) return [];
    if (startIdx === goalIdx) return [this.floor2Nodes[goalIdx]];

    this.astarStamp++;
    if (this.astarStamp > 1_000_000_000) {
      this.closedStamp.fill(0);
      this.openStamp.fill(0);
      this.astarStamp = 1;
    }
    const stamp = this.astarStamp;
    const goal = this.floor2Nodes[goalIdx];

    let heapSize = 0;
    const pushHeap = (idx: number) => {
      let cur = heapSize++;
      this.heapIdx[cur] = idx;
      this.heapPos[idx] = cur;
      const f = this.fScoreArr[idx];
      while (cur > 0) {
        const parent = (cur - 1) >> 1;
        const pIdx = this.heapIdx[parent];
        if (f >= this.fScoreArr[pIdx]) break;
        this.heapIdx[cur] = pIdx;
        this.heapPos[pIdx] = cur;
        cur = parent;
      }
      this.heapIdx[cur] = idx;
      this.heapPos[idx] = cur;
    };

    const popHeap = (): number => {
      const top = this.heapIdx[0];
      heapSize--;
      if (heapSize > 0) {
        const last = this.heapIdx[heapSize];
        let cur = 0;
        const f = this.fScoreArr[last];
        while (true) {
          const left = cur * 2 + 1;
          if (left >= heapSize) break;
          let smallest = left;
          const right = left + 1;
          if (right < heapSize && this.fScoreArr[this.heapIdx[right]] < this.fScoreArr[this.heapIdx[left]]) {
            smallest = right;
          }
          const sIdx = this.heapIdx[smallest];
          if (f <= this.fScoreArr[sIdx]) break;
          this.heapIdx[cur] = sIdx;
          this.heapPos[sIdx] = cur;
          cur = smallest;
        }
        this.heapIdx[cur] = last;
        this.heapPos[last] = cur;
      }
      return top;
    };

    const siftUp = (idx: number) => {
      let cur = this.heapPos[idx];
      const f = this.fScoreArr[idx];
      while (cur > 0) {
        const parent = (cur - 1) >> 1;
        const pIdx = this.heapIdx[parent];
        if (f >= this.fScoreArr[pIdx]) break;
        this.heapIdx[cur] = pIdx;
        this.heapPos[pIdx] = cur;
        cur = parent;
      }
      this.heapIdx[cur] = idx;
      this.heapPos[idx] = cur;
    };

    this.openStamp[startIdx] = stamp;
    this.cameFromIdx[startIdx] = -1;
    this.gScoreArr[startIdx] = 0;
    this.fScoreArr[startIdx] = Math.hypot(
      this.floor2Nodes[startIdx].x - goal.x,
      this.floor2Nodes[startIdx].z - goal.z
    );
    pushHeap(startIdx);

    while (heapSize > 0) {
      const current = popHeap();
      if (current === goalIdx) {
        const result: NavNode[] = [];
        let trace = current;
        while (trace !== -1) {
          result.push(this.floor2Nodes[trace]);
          trace = this.cameFromIdx[trace];
        }
        result.reverse();
        return result;
      }
      this.closedStamp[current] = stamp;
      const curNode = this.floor2Nodes[current];
      const neighbors = this.neighborsIdx[current];

      for (let i = 0; i < neighbors.length; i++) {
        const ni = neighbors[i];
        if (this.closedStamp[ni] === stamp) continue;
        const nNode = this.floor2Nodes[ni];
        if (this.isNodeSealedByPuzzle(nNode)) continue;

        let penalty = 0;
        if (this.blockedUntilArr[ni] > elapsed) {
          penalty += 85;
        }
        const edgeDist = Math.hypot(nNode.x - curNode.x, nNode.z - curNode.z);
        const tentativeG = this.gScoreArr[current] + edgeDist + penalty;

        if (this.openStamp[ni] !== stamp) {
          this.openStamp[ni] = stamp;
          this.cameFromIdx[ni] = current;
          this.gScoreArr[ni] = tentativeG;
          this.fScoreArr[ni] = tentativeG + Math.hypot(nNode.x - goal.x, nNode.z - goal.z);
          pushHeap(ni);
        } else if (tentativeG < this.gScoreArr[ni]) {
          this.cameFromIdx[ni] = current;
          this.gScoreArr[ni] = tentativeG;
          this.fScoreArr[ni] = tentativeG + Math.hypot(nNode.x - goal.x, nNode.z - goal.z);
          siftUp(ni);
        }
      }
    }

    return [this.floor2Nodes[goalIdx]];
  }

  private planPathToPosition(target: THREE.Vector3, elapsed: number): void {
    const startIdx = this.findClosestNodeIdx(this.position, true);
    const goalIdx = this.findClosestNodeIdx(target, true);
    this.currentGoalNodeIdx = goalIdx;
    this.path = this.computePathIdx(startIdx, goalIdx, elapsed);
    this.pathIdx = this.path.length > 1 ? 1 : 0;
  }

  private pickNextPatrolTarget(elapsed: number): void {
    const startIdx = this.findClosestNodeIdx(this.position, true);
    let bestIdx = startIdx;
    let bestScore = -Infinity;

    for (let i = 0; i < this.floor2Nodes.length; i++) {
      if (i === startIdx) continue;
      const n = this.floor2Nodes[i];
      if (this.isNodeSealedByPuzzle(n)) continue;
      if (this.blockedUntilArr[i] > elapsed) continue;

      const neverVisited = this.visitedTimesArr[i] < 0;
      const timeSinceVisit = Math.min(240, elapsed - this.visitedTimesArr[i]);
      const dist = Math.hypot(n.x - this.position.x, n.z - this.position.z);
      // Strongly prefer unvisited rooms, sweeping neighboring wings smoothly before crossing building
      const roomBonus = n.isRoom ? (neverVisited ? 135 : 42) : 0;
      const proximityBias = Math.max(-18, 28 - dist * 0.42);
      const score = timeSinceVisit * 0.75 + roomBonus + proximityBias + Math.random() * 10;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    this.currentGoalNodeIdx = bestIdx;
    this.path = this.computePathIdx(startIdx, bestIdx, elapsed);
    this.pathIdx = this.path.length > 1 ? 1 : 0;
  }

  private isInsideFloor2Void(x: number, z: number): boolean {
    const r = STALKER_RADIUS;
    // Building perimeter guard
    if (x < -69.5 + r || x > 69.5 - r || z < -49.5 + r || z > 49.5 - r) return true;
    // Central Atrium void X[-9..9], Z[-8.5..8.5]
    if (x > -9.2 - r && x < 9.2 + r && z > -8.7 - r && z < 8.7 + r) return true;
    // Gym double-height void X[-50..-21], Z[-50..-20.5]
    if (x > -50.2 - r && x < -20.8 + r && z > -50.2 - r && z < -20.3 + r) return true;
    // Indoor courtyard open-sky void X[-15..15], Z[-50..-20.5]
    if (x > -15.2 - r && x < 15.2 + r && z > -50.2 - r && z < -20.3 + r) return true;
    // Elevator shaft X[-26.8..-23.2], Z[10.6..14.2]
    if (x > -27.0 - r && x < -23.0 + r && z > 10.4 - r && z < 14.4 + r) return true;
    return false;
  }

  private collidesAt(x: number, z: number): boolean {
    if (this.isInsideFloor2Void(x, z)) return true;

    const minY = FLOOR2_Y + 0.35;
    const maxY = FLOOR2_Y + 1.42;
    for (let i = 0; i < this.solidColliders.length; i++) {
      const c = this.solidColliders[i];
      if (!c.active) continue;
      if (maxY <= c.minY || minY >= c.maxY) continue;
      if (
        x + STALKER_RADIUS > c.minX &&
        x - STALKER_RADIUS < c.maxX &&
        z + STALKER_RADIUS > c.minZ &&
        z - STALKER_RADIUS < c.maxZ
      ) {
        return true;
      }
    }
    return false;
  }

  private hasDirectClearance(tx: number, tz: number, stepSize = 0.55): boolean {
    const dx = tx - this.position.x;
    const dz = tz - this.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) return true;
    const steps = Math.min(28, Math.ceil(dist / stepSize));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (this.collidesAt(this.position.x + dx * t, this.position.z + dz * t)) {
        return false;
      }
    }
    return true;
  }

  private hasLineOfSightTo(target: THREE.Vector3): boolean {
    const ox = this.position.x;
    const oy = FLOOR2_Y + STALKER_EYE_OFFSET;
    const oz = this.position.z;

    _rayDir.set(target.x - ox, target.y - oy, target.z - oz);
    const dist = _rayDir.length();
    if (dist < 0.15) return true;
    _rayDir.divideScalar(dist);

    for (let i = 0; i < this.sightColliders.length; i++) {
      const box = this.sightColliders[i];
      if (!box.active) continue;
      if (
        rayIntersectsAABB(
          ox,
          oy,
          oz,
          _rayDir.x,
          _rayDir.y,
          _rayDir.z,
          dist - 0.12,
          box
        )
      ) {
        return false;
      }
    }
    return true;
  }

  private canDetectPlayer(player: PlayerPercept, elapsed: number): boolean {
    // Only spot players who are on or at the immediate edge of Floor 2
    if (Math.abs(player.position.y - FLOOR2_Y) > 2.4) return false;

    const dx = player.position.x - this.position.x;
    const dz = player.position.z - this.position.z;
    const dist = Math.hypot(dx, dz);

    const nmBonus = this.difficultyMode === 'nightmare' ? 3.5 : 0;
    const baseRange = (player.flashlightOn ? 25.0 : 15.0) + nmBonus;
    const crouchScale = player.isCrouching ? 0.72 : 1.0;
    const maxSight = baseRange * crouchScale;
    if (dist > maxSight) return false;

    // Hidden inside a locker or under a desk: concealed unless seen entering or noisy right beside stalker
    if (player.isHidden) {
      const sawEnterRecently = elapsed - this.lastSeenTime < 2.6;
      const noisyInside =
        player.recentNoiseAt !== undefined &&
        elapsed - player.recentNoiseAt < 1.2 &&
        dist < 5.5;
      if (!sawEnterRecently && !noisyInside) return false;
    }

    // Wide forward cone + close-proximity 360° sense
    if (dist > 3.2) {
      _toPlayer.set(dx, 0, dz).normalize();
      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);
      const dot = fwdX * _toPlayer.x + fwdZ * _toPlayer.z;
      const minDot = player.flashlightOn ? -0.10 : 0.12;
      if (dot < minDot) return false;
    }

    return this.hasLineOfSightTo(player.eyePos);
  }

  private pushNearbyDoors(elapsed: number): boolean {
    let blockedByLockedDoor = false;
    for (let i = 0; i < this.doors.length; i++) {
      const door = this.doors[i];
      if (door.isExitDoor) continue;
      if (door.isSlidingSecretDoor && !door.isOpen) continue;
      if (this.isDoorPuzzleLocked && this.isDoorPuzzleLocked(door.id)) continue;

      const dist = Math.hypot(
        door.center.x - this.position.x,
        door.center.z - this.position.z
      );
      if (dist > 2.65) continue;

      if ((door.lockedUntil ?? 0) > elapsed) {
        blockedByLockedDoor = true;
        continue;
      }

      if (!door.isOpen) {
        door.isOpen = true;
        door.targetAngle = door.openAngle;
        door.collider.active = false;
        door.autoCloseAt = elapsed + 8.0;
        door.lastPassedAt = elapsed;
        if (this.state === 'chase') {
          this.audio.playDoorSlam(door.center, false);
        } else {
          this.audio.playDoor(true);
        }
      } else {
        door.autoCloseAt = Math.max(door.autoCloseAt ?? 0, elapsed + 5.5);
        door.lastPassedAt = elapsed;
      }
    }
    return blockedByLockedDoor;
  }

  private lerpAngle(a: number, b: number, t: number): number {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * THREE.MathUtils.clamp(t, 0, 1);
  }

  private steerToward(targetX: number, targetZ: number, speed: number, dt: number): boolean {
    const dx = targetX - this.position.x;
    const dz = targetZ - this.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.04) {
      this.currentMoveSpeed = 0;
      return false;
    }

    const dirX = dx / dist;
    const dirZ = dz / dist;
    const desiredYaw = Math.atan2(dirX, dirZ);
    this.yaw = this.lerpAngle(this.yaw, desiredYaw, Math.min(1, dt * 8.5));

    const step = Math.min(dist, speed * dt);
    const nx = this.position.x + dirX * step;
    const nz = this.position.z + dirZ * step;

    if (!this.collidesAt(nx, nz)) {
      this.position.set(nx, FLOOR2_Y, nz);
      this.currentMoveSpeed = step / Math.max(dt, 0.001);
      return true;
    }
    if (!this.collidesAt(nx, this.position.z)) {
      this.position.set(nx, FLOOR2_Y, this.position.z);
      this.currentMoveSpeed = Math.abs(dirX * step) / Math.max(dt, 0.001);
      return true;
    }
    if (!this.collidesAt(this.position.x, nz)) {
      this.position.set(this.position.x, FLOOR2_Y, nz);
      this.currentMoveSpeed = Math.abs(dirZ * step) / Math.max(dt, 0.001);
      return true;
    }

    // Tangential multi-angle escape slide around door frames, desks & corners
    const baseAng = Math.atan2(dirX, dirZ);
    const offsets = [0.55, -0.55, 1.05, -1.05, 1.48, -1.48];
    for (let i = 0; i < offsets.length; i++) {
      const ang = baseAng + offsets[i];
      const tx = this.position.x + Math.sin(ang) * step * 0.85;
      const tz = this.position.z + Math.cos(ang) * step * 0.85;
      if (!this.collidesAt(tx, tz)) {
        this.position.set(tx, FLOOR2_Y, tz);
        this.currentMoveSpeed = (step * 0.85) / Math.max(dt, 0.001);
        return true;
      }
    }

    this.currentMoveSpeed = 0;
    return false;
  }

  private recoverFromStall(elapsed: number): void {
    // Penalize currently aimed node so A* tries an alternate corridor/doorway
    const targetNode = this.path[this.pathIdx] ?? this.floor2Nodes[this.currentGoalNodeIdx];
    if (targetNode) {
      const idx = this.nodeIndexMap.get(targetNode.id);
      if (idx !== undefined && idx !== this.findClosestNodeIdx(this.position, false)) {
        this.blockedUntilArr[idx] = elapsed + 8.5;
      }
    }
    this.directChaseBlocked = true;
    this.directChaseCooldown = 1.6;
    this.inspectTimer = 0;

    if (this.state === 'chase' || this.state === 'investigate') {
      if (this.hasLastKnown) {
        this.planPathToPosition(this.lastKnownPos, elapsed);
        if (this.path.length > 0) return;
      }
      this.state = 'patrol';
    }
    this.pickNextPatrolTarget(elapsed);
  }

  public update(
    dt: number,
    elapsed: number,
    player: PlayerPercept
  ): Floor2StalkerUpdateResult {
    this.simElapsed = elapsed;
    if (this.stopped) {
      this.model.updatePose(this.position, this.yaw, 0, 'patrol', dt, elapsed, 0);
      return { state: this.state, proximity: 0, attackHit: null };
    }

    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.directChaseCooldown > 0) {
      this.directChaseCooldown = Math.max(0, this.directChaseCooldown - dt);
      if (this.directChaseCooldown <= 0) this.directChaseBlocked = false;
    }
    if (this.chaseReplanCooldown > 0) {
      this.chaseReplanCooldown = Math.max(0, this.chaseReplanCooldown - dt);
    }

    // Proximity factor (only intense when player is on or right near Floor 2)
    const verticalGap = Math.abs(player.position.y - FLOOR2_Y);
    const horizDist = Math.hypot(
      player.position.x - this.position.x,
      player.position.z - this.position.z
    );
    const proximity =
      verticalGap < 3.6
        ? THREE.MathUtils.clamp(1 - horizDist / 26, 0, 1) * (1 - verticalGap / 6.0)
        : 0;

    // Sight check
    const seesPlayer = this.canDetectPlayer(player, elapsed);
    this.currentlyVisible = seesPlayer;
    if (seesPlayer) {
      if (this.state !== 'chase' && elapsed - this.lastAlertVocalAt > 4.5) {
        this.lastAlertVocalAt = elapsed;
        this.audio.playStalkerVocal(this.position, 'alert');
      }
      if (this.hasLastKnown) {
        const dx = player.position.x - this.lastKnownPos.x;
        const dz = player.position.z - this.lastKnownPos.z;
        const l = Math.hypot(dx, dz);
        if (l > 0.08) this.lastKnownDir.set(dx / l, 0, dz / l);
      }
      this.lastKnownPos.set(player.position.x, FLOOR2_Y, player.position.z);
      this.hasLastKnown = true;
      this.lastSeenTime = elapsed;
      this.state = 'chase';
      this.inspectTimer = 0;
    }

    // Melee claw slash evaluation
    let attackHit: { damage: number; knockDir: THREE.Vector3 } | null = null;
    if (this.attackAnimTimer > 0) {
      this.attackAnimTimer += dt;
      if (this.attackHitPending && this.attackAnimTimer >= 0.16) {
        this.attackHitPending = false;
        if (
          !player.isHidden &&
          verticalGap < 1.9 &&
          horizDist <= 2.05 &&
          this.hasLineOfSightTo(player.eyePos)
        ) {
          _knockDir
            .set(player.position.x - this.position.x, 0, player.position.z - this.position.z)
            .normalize();
          attackHit = {
            damage: this.difficultyMode === 'nightmare' ? 36 : 28,
            knockDir: _knockDir.clone(),
          };
        }
      }
      if (this.attackAnimTimer >= 0.44) {
        this.attackAnimTimer = 0;
      }
    } else if (
      this.state === 'chase' &&
      !player.isHidden &&
      this.attackCooldown <= 0 &&
      verticalGap < 1.85 &&
      horizDist <= 1.68 &&
      this.hasLineOfSightTo(player.eyePos)
    ) {
      this.attackCooldown = this.difficultyMode === 'nightmare' ? 1.85 : 2.15;
      this.attackAnimTimer = 0.001;
      this.attackHitPending = true;
      this.audio.playStalkerVocal(this.position, 'attack');
    }

    // Open unlocked Floor 2 doors smoothly ahead
    const lockedDoorAhead = this.pushNearbyDoors(elapsed);
    if (lockedDoorAhead && this.progressCheckTimer > 0.4) {
      this.recoverFromStall(elapsed);
    }

    // Mark current Floor 2 node as visited
    const curNodeIdx = this.findClosestNodeIdx(this.position, false);
    const curNode = this.floor2Nodes[curNodeIdx];
    if (curNode && Math.hypot(curNode.x - this.position.x, curNode.z - this.position.z) < 2.1) {
      this.visitedTimesArr[curNodeIdx] = elapsed;
    }

    const nmSpeed = this.difficultyMode === 'nightmare' ? 0.35 : 0;
    const patrolSpeed = 2.05 + this.difficultyLevel * 0.25 + nmSpeed * 0.6;
    const investigateSpeed = 2.75 + this.difficultyLevel * 0.30 + nmSpeed * 0.7;
    const chaseSpeed = 3.65 + this.difficultyLevel * 0.32 + nmSpeed;

    let animState: StalkerAnimState = 'patrol';
    let inspectYawOffset = 0;
    let inspectTilt = 0;

    // -----------------------------------------------------------------------
    // STATE MACHINE
    // -----------------------------------------------------------------------
    if (this.state === 'chase') {
      animState = 'chase';
      if (verticalGap > 2.8 && !seesPlayer && elapsed - this.lastSeenTime > 3.5) {
        // Player left Floor 2 via stairs/elevator: hold briefly then resume Floor 2 patrol
        this.state = 'investigate';
      } else if (!seesPlayer && elapsed - this.lastSeenTime > 6.5) {
        this.state = 'investigate';
      }

      let holdingMeleeRange = false;
      if (this.state === 'chase') {
        const directClear =
          !this.directChaseBlocked &&
          verticalGap < 2.2 &&
          this.hasDirectClearance(player.position.x, player.position.z);

        const moveSpeed = this.attackAnimTimer > 0 ? chaseSpeed * 0.55 : chaseSpeed;
        if (seesPlayer && verticalGap < 2.2 && horizDist <= 1.22) {
          holdingMeleeRange = true;
          const desiredYaw = Math.atan2(
            player.position.x - this.position.x,
            player.position.z - this.position.z
          );
          this.yaw = this.lerpAngle(this.yaw, desiredYaw, Math.min(1, dt * 10.5));
          this.currentMoveSpeed = 0;
        } else if (seesPlayer && directClear) {
          this.steerToward(player.position.x, player.position.z, moveSpeed, dt);
        } else {
          if (this.chaseReplanCooldown <= 0 || this.pathIdx >= this.path.length) {
            this.chaseReplanCooldown = 0.28;
            _targetVec.set(
              seesPlayer ? player.position.x : this.lastKnownPos.x,
              FLOOR2_Y,
              seesPlayer ? player.position.z : this.lastKnownPos.z
            );
            this.planPathToPosition(_targetVec, elapsed);
          }
          const wp = this.path[this.pathIdx];
          if (wp) {
            this.steerToward(wp.x, wp.z, moveSpeed, dt);
            if (Math.hypot(wp.x - this.position.x, wp.z - this.position.z) < 1.05) {
              this.pathIdx++;
            }
          } else if (this.hasLastKnown) {
            this.steerToward(this.lastKnownPos.x, this.lastKnownPos.z, moveSpeed, dt);
          }
        }
      }

      if (holdingMeleeRange) {
        this.progressCheckTimer = 0;
        this.lastProgressPos.copy(this.position);
      }
    } else if (this.state === 'investigate') {
      animState = 'investigate';
      const wp = this.path[this.pathIdx];
      if (wp) {
        this.steerToward(wp.x, wp.z, investigateSpeed, dt);
        if (Math.hypot(wp.x - this.position.x, wp.z - this.position.z) < 1.05) {
          this.pathIdx++;
        }
      } else if (
        this.hasLastKnown &&
        Math.hypot(this.lastKnownPos.x - this.position.x, this.lastKnownPos.z - this.position.z) > 1.2 &&
        this.hasDirectClearance(this.lastKnownPos.x, this.lastKnownPos.z)
      ) {
        this.steerToward(this.lastKnownPos.x, this.lastKnownPos.z, investigateSpeed, dt);
      } else {
        // Reached noise/last-known spot -> look around briefly then return to patrol
        this.hasLastKnown = false;
        this.state = 'inspect';
        this.inspectTimer = 1.6;
        this.inspectYawBase = this.yaw;
      }
    } else if (this.state === 'inspect') {
      animState = 'inspect';
      this.currentMoveSpeed = 0;
      this.inspectTimer -= dt;
      const phase = (1.8 - Math.max(0, this.inspectTimer)) * 3.1;
      inspectYawOffset = Math.sin(phase) * 0.65;
      inspectTilt = Math.cos(phase * 1.4) * 0.7;
      this.yaw = this.lerpAngle(this.yaw, this.inspectYawBase + inspectYawOffset * 0.45, dt * 4.0);
      if (this.inspectTimer <= 0) {
        this.state = 'patrol';
        this.pickNextPatrolTarget(elapsed);
      }
    } else {
      // patrol
      animState = 'patrol';
      if (this.path.length === 0 || this.pathIdx >= this.path.length) {
        if (curNode?.isRoom && Math.random() < 0.72) {
          this.state = 'inspect';
          this.inspectTimer = 1.1 + Math.random() * 1.0;
          this.inspectYawBase = this.yaw;
          this.currentMoveSpeed = 0;
        } else {
          this.pickNextPatrolTarget(elapsed);
        }
      } else {
        const wp = this.path[this.pathIdx];
        this.steerToward(wp.x, wp.z, patrolSpeed, dt);
        if (Math.hypot(wp.x - this.position.x, wp.z - this.position.z) < 1.05) {
          this.pathIdx++;
        }
      }
    }

    // Stall watchdog: detects any geometry snag within ~1.15s and picks clear Floor 2 route
    const inActiveMeleeHold =
      this.state === 'chase' && seesPlayer && verticalGap < 2.2 && horizDist <= 1.25;
    if (this.state !== 'inspect' && !inActiveMeleeHold) {
      this.progressCheckTimer += dt;
      if (this.progressCheckTimer >= 1.15) {
        const moved = Math.hypot(
          this.position.x - this.lastProgressPos.x,
          this.position.z - this.lastProgressPos.z
        );
        this.lastProgressPos.copy(this.position);
        this.progressCheckTimer = 0;
        if (moved < 0.35) {
          this.recoverFromStall(elapsed);
        }
      }
    } else {
      this.progressCheckTimer = 0;
      this.lastProgressPos.copy(this.position);
    }

    // Footstep & vocal spatial audio pacing
    if (this.currentMoveSpeed > 0.35) {
      this.footstepAccum += this.currentMoveSpeed * dt;
      const stepDist = this.state === 'chase' ? 1.18 : 1.02;
      if (this.footstepAccum >= stepDist) {
        this.footstepAccum = 0;
        this.audio.playStalkerFootstep(this.position, this.state === 'chase');
      }
    }
    if (elapsed >= this.nextVocalAt) {
      if (this.state === 'chase') {
        this.nextVocalAt = elapsed + 2.6 + Math.random() * 2.2;
        this.audio.playStalkerVocal(this.position, Math.random() < 0.45 ? 'cackle' : 'alert');
      } else if (this.state === 'inspect' || this.state === 'investigate') {
        this.nextVocalAt = elapsed + 3.8 + Math.random() * 3.5;
        this.audio.playStalkerVocal(this.position, Math.random() < 0.5 ? 'cackle' : 'breath');
      } else {
        this.nextVocalAt = elapsed + 6.0 + Math.random() * 6.0;
        this.audio.playStalkerVocal(this.position, Math.random() < 0.3 ? 'cackle' : 'breath');
      }
    }

    const attackPhase = this.attackAnimTimer > 0 ? this.attackAnimTimer / 0.44 : 0;
    this.model.updatePose(
      this.position,
      this.yaw,
      this.currentMoveSpeed,
      attackPhase > 0 ? 'attack' : animState,
      dt,
      elapsed,
      attackPhase,
      inspectYawOffset,
      inspectTilt
    );

    return { state: this.state, proximity, attackHit };
  }
}
