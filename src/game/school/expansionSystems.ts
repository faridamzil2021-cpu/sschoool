import * as THREE from 'three';
import { HorrorAudio } from '../audio/horrorAudio';
import {
  BASEMENT_Y,
  CctvCameraSpec,
  DifficultyMode,
  DoorInteractable,
  FLOOR_HEIGHT,
  FloorId,
  InjurySeverity,
  InjuryState,
  LoreCategory,
  LoreDocumentEntry,
  StairRamp,
  SurveillanceHudState,
} from '../types';
import { BuiltSchool } from './schoolBuilder';
import { LORE_TRANSLATIONS_AR } from './bilingualDocuments';

// ---------------------------------------------------------------------------
// 13. PLAYER INJURY SYSTEM & FIRST-AID MEDKITS
// ---------------------------------------------------------------------------
export interface MedkitPickup {
  id: string;
  floor: FloorId;
  locationLabel: string;
  position: THREE.Vector3;
  mesh: THREE.Group;
  collected: boolean;
}

export class InjuryAndMedkitSystem {
  public readonly root = new THREE.Group();
  public readonly medkits: MedkitPickup[] = [];
  public state: InjuryState = {
    health: 100,
    maxHealth: 100,
    severity: 'none',
    speedScale: 1.0,
    limpIntensity: 0,
    medkitsCarried: 1, // Start with 1 emergency field kit in Hard/Nightmare
    maxMedkits: 3,
    lastHitAt: -999,
  };

  private heartbeatTimer = 0;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor() {
    this.root.name = 'MedkitSystem';
    // All medical kits, blood containers, and healing supplies now spawn physically inside Storage Cabinets & Drawers.
  }

  public reset(difficulty: DifficultyMode): void {
    this.state = {
      health: 100,
      maxHealth: 100,
      severity: 'none',
      speedScale: 1.0,
      limpIntensity: 0,
      medkitsCarried: difficulty === 'nightmare' ? 0 : 1,
      maxMedkits: 3,
      lastHitAt: -999,
    };
    this.heartbeatTimer = 0;
    for (const m of this.medkits) {
      m.collected = false;
      m.mesh.visible = true;
    }
  }

  private recomputeSeverity(): void {
    const hp = this.state.health;
    let severity: InjurySeverity = 'none';
    let speedScale = 1.0;
    let limpIntensity = 0;

    if (hp <= 30) {
      severity = 'severe';
      speedScale = 0.72; // Strict >= 0.70 floor: player is never immobilized
      limpIntensity = 1.0;
    } else if (hp <= 60) {
      severity = 'moderate';
      speedScale = 0.82;
      limpIntensity = 0.58;
    } else if (hp <= 88) {
      severity = 'minor';
      speedScale = 0.92;
      limpIntensity = 0.24;
    }

    this.state.severity = severity;
    this.state.speedScale = Math.max(0.7, speedScale);
    this.state.limpIntensity = limpIntensity;
  }

  public applyDamage(amount: number, elapsed: number): { fatal: boolean; health: number } {
    this.state.health = Math.max(0, Math.round(this.state.health - amount));
    this.state.lastHitAt = elapsed;
    this.recomputeSeverity();
    return {
      fatal: this.state.health <= 0,
      health: this.state.health,
    };
  }

  public pickupMedkit(kit: MedkitPickup): boolean {
    if (kit.collected || this.state.medkitsCarried >= this.state.maxMedkits) return false;
    kit.collected = true;
    kit.mesh.visible = false;
    this.state.medkitsCarried++;
    return true;
  }

  public grantDrawerMedkit(): 'stored' | 'applied' | 'full' {
    if (this.state.medkitsCarried < this.state.maxMedkits) {
      this.state.medkitsCarried++;
      return 'stored';
    }
    if (this.state.health < this.state.maxHealth) {
      this.state.health = Math.min(this.state.maxHealth, this.state.health + 35);
      this.recomputeSeverity();
      return 'applied';
    }
    return 'full';
  }

  public grantBloodContainer(): { health: number; bonusKit: boolean } {
    const prev = this.state.health;
    this.state.health = Math.min(this.state.maxHealth, Math.round(this.state.health + 45));
    this.recomputeSeverity();
    let bonusKit = false;
    if (prev >= 95 && this.state.medkitsCarried < this.state.maxMedkits) {
      this.state.medkitsCarried++;
      bonusKit = true;
    }
    return { health: this.state.health, bonusKit };
  }

  public grantHealingSupply(): { health: number; bonusKit: boolean } {
    const prev = this.state.health;
    this.state.health = Math.min(this.state.maxHealth, Math.round(this.state.health + 28));
    this.recomputeSeverity();
    let bonusKit = false;
    if (prev >= 95 && this.state.medkitsCarried < this.state.maxMedkits) {
      this.state.medkitsCarried++;
      bonusKit = true;
    }
    return { health: this.state.health, bonusKit };
  }

  public healAmount(amount: number): number {
    this.state.health = Math.min(this.state.maxHealth, Math.round(this.state.health + amount));
    this.recomputeSeverity();
    return this.state.health;
  }

  public useMedkit(audio: HorrorAudio): { healed: boolean; reason?: string } {
    if (this.state.medkitsCarried <= 0) {
      return { healed: false, reason: 'No First-Aid Kits carried.' };
    }
    if (this.state.health >= this.state.maxHealth) {
      return { healed: false, reason: 'Health is already full.' };
    }
    this.state.medkitsCarried--;
    this.state.health = Math.min(this.state.maxHealth, this.state.health + 55);
    this.recomputeSeverity();
    audio.playMedkitHeal();
    return { healed: true };
  }

  public update(dt: number, _elapsed: number, audio: HorrorAudio): void {
    if (this.state.severity === 'moderate' || this.state.severity === 'severe') {
      const interval = this.state.severity === 'severe' ? 0.95 : 1.55;
      this.heartbeatTimer += dt;
      if (this.heartbeatTimer >= interval) {
        this.heartbeatTimer = 0;
        audio.playInjuredHeartbeat(this.state.severity === 'severe' ? 1.0 : 0.55);
      }
    } else {
      this.heartbeatTimer = 0;
    }
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}

// ---------------------------------------------------------------------------
// 5, 11, 12. LORE DOCUMENTS SYSTEM (Basement, Secret Library, Bio Lab, Security)
// ---------------------------------------------------------------------------
export interface LoreWorldObject {
  entry: LoreDocumentEntry;
  position: THREE.Vector3;
  mesh: THREE.Group;
}

export class LoreDocumentsSystem {
  public readonly root = new THREE.Group();
  public readonly docs: LoreWorldObject[] = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor() {
    this.root.name = 'LoreDocumentsSystem';
    this.buildDocs();
  }

  private buildDocs(): void {
    const specs: Array<{
      id: string;
      floor: FloorId;
      locationLabel: string;
      title: string;
      category: LoreCategory;
      body: string;
      x: number;
      y: number;
      z: number;
    }> = [
      {
        id: 'lore_b_origin_1',
        floor: 0,
        locationLabel: 'Sub-Level Boiler Tunnel (B)',
        title: '1987 Excavation Ledger',
        category: 'basement',
        body: 'Digging the boiler sub-cellar cracked a limestone sinkhole beneath the gym. Something cold and scaled crawled out before the concrete cured.',
        x: -60.5,
        y: BASEMENT_Y + 0.74,
        z: -24.0,
      },
      {
        id: 'lore_b_vault_1',
        floor: 0,
        locationLabel: 'Sealed Origin Vault (B)',
        title: 'Founding Pact · Exhibit Zero',
        category: 'basement',
        body: 'Blackwood Academy was never built to teach—its three wings form a containment sigil over the Serpent Vault. Every keycard weakens the threshold.',
        x: -26.5,
        y: BASEMENT_Y + 0.74,
        z: -22.0,
      },
      {
        id: 'lore_b_pump_1',
        floor: 0,
        locationLabel: 'Pump Control Room (B)',
        title: 'Night Sump Incident',
        category: 'basement',
        body: 'Water in the sump runs red whenever it sheds a skin below the Boiler Room. Do not descend without a working flashlight.',
        x: -24.5,
        y: BASEMENT_Y + 0.74,
        z: 12.5,
      },
      {
        id: 'lore_lib_secret_1',
        floor: 2,
        locationLabel: '2F Secret Bookcase Sanctum',
        title: 'The Blackwood Serpent Chronicle',
        category: 'library',
        body: 'It mimics crying students and shadows along stairwells, learning every corridor shortcut to cut off prey running for the South Exit.',
        x: 65.5,
        y: 5.74,
        z: -43.5,
      },
      {
        id: 'lore_lib_secret_2',
        floor: 2,
        locationLabel: '2F Rare Folios Vault',
        title: 'Architect Blueprint Addendum',
        category: 'library',
        body: 'Hidden behind the Library stacks lies the 1954 Ritual Registry. Keep an ear on the stairs; it hunts vertically across every floor.',
        x: 55.0,
        y: 5.74,
        z: -44.5,
      },
      {
        id: 'lore_lab_vault_1',
        floor: 2,
        locationLabel: '2F Specimen Containment Vault',
        title: 'Project Ophidian · Autopsy IV',
        category: 'lab',
        body: 'Venom trials failed. Subject grows rapidly in darkness, senses sprint vibrations through concrete slabs, and strikes in sudden lunges.',
        x: -65.0,
        y: 5.74,
        z: 43.5,
      },
      {
        id: 'lore_lab_bio_2',
        floor: 2,
        locationLabel: '2F Bio Cold Room',
        title: 'Oscilloscope Containment Warning',
        category: 'lab',
        body: 'Electromagnetic arcs disrupt its heat-pits briefly, yet high-voltage faults along 2F Bio floors stun anyone careless enough to step in them.',
        x: -55.0,
        y: 5.74,
        z: 44.0,
      },
      {
        id: 'lore_sec_log_1',
        floor: 3,
        locationLabel: '3F Security Control Room',
        title: 'CCTV Night Shift Tape #14',
        category: 'security',
        body: '02:14 AM — Cam 03 caught it slithering straight past the gym mezzanine toward the stairwells. Use the Decoy Alarm to pull it off your exit.',
        x: 66.5,
        y: 10.74,
        z: -11.5,
      },
      {
        id: 'lore_class_101',
        floor: 1,
        locationLabel: 'Classroom 101',
        title: 'Detention Chalkboard Margin',
        category: 'classroom',
        body: 'The desks move when nobody sits in them. If a door shuts behind you inside Room 101, Room 203, or 307, check the handle immediately.',
        x: -64.0,
        y: 0.74,
        z: 7.5,
      },
      {
        id: 'lore_class_307',
        floor: 3,
        locationLabel: 'Detention Classroom 307',
        title: 'Lost Student Notebook',
        category: 'classroom',
        body: 'On the upper North Hallway the doors keep repeating like an endless loop. Watch for the glowing white tally mark to break the illusion.',
        x: 28.0,
        y: 10.74,
        z: -1.5,
      },
    ];

    const standGeo = new THREE.BoxGeometry(0.46, 0.72, 0.38);
    const folderGeo = new THREE.BoxGeometry(0.32, 0.03, 0.42);
    const ringGeo = new THREE.RingGeometry(0.18, 0.24, 14);
    ringGeo.rotateX(-Math.PI / 2);

    const standMat = new THREE.MeshStandardMaterial({ color: 0x26201a, roughness: 0.85 });
    const folderMat = new THREE.MeshStandardMaterial({
      color: 0x7c2d12,
      emissive: 0x9a3412,
      emissiveIntensity: 0.35,
      roughness: 0.75,
    });
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xf97316,
      emissiveIntensity: 0.85,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    this.disposables.push(standGeo, folderGeo, ringGeo, standMat, folderMat, ringMat);

    for (const s of specs) {
      const g = new THREE.Group();
      g.position.set(s.x, s.y, s.z);
      const stand = new THREE.Mesh(standGeo, standMat);
      stand.position.y = -0.36;
      const folder = new THREE.Mesh(folderGeo, folderMat);
      folder.position.y = 0.02;
      folder.rotation.y = -0.22;
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.045;
      g.add(stand, folder, ring);
      this.root.add(g);

      const tr = LORE_TRANSLATIONS_AR[s.id];
      this.docs.push({
        entry: {
          id: s.id,
          floor: s.floor,
          locationLabel: s.locationLabel,
          locationLabelAr: tr?.locationLabelAr ?? s.locationLabel,
          title: s.title,
          titleAr: tr?.titleAr ?? s.title,
          category: s.category,
          body: s.body,
          bodyAr: tr?.bodyAr ?? s.body,
          collected: false,
        },
        position: new THREE.Vector3(s.x, s.y, s.z),
        mesh: g,
      });
    }
  }

  public reset(): void {
    for (const d of this.docs) {
      d.entry.collected = false;
      const ring = d.mesh.children[2];
      if (ring) ring.visible = true;
    }
  }

  public collectDoc(doc: LoreWorldObject): LoreDocumentEntry {
    doc.entry.collected = true;
    const ring = doc.mesh.children[2];
    if (ring) ring.visible = false;
    return doc.entry;
  }

  public getCollectedEntries(): LoreDocumentEntry[] {
    return this.docs.filter((d) => d.entry.collected).map((d) => d.entry);
  }

  public getCollectedCount(): number {
    let c = 0;
    for (const d of this.docs) if (d.entry.collected) c++;
    return c;
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}

// ---------------------------------------------------------------------------
// 3. THE ENDLESS CORRIDOR (Controlled spatial horror loop with guaranteed exit)
// ---------------------------------------------------------------------------
export class EndlessCorridorSystem {
  public readonly root = new THREE.Group();
  public active = false;
  public loopCount = 0;
  public activeDuration = 0;
  public exitCluePos = new THREE.Vector3(0, 5.2, -17.5);
  public exitClueAvailable = false;

  private cooldownUntil = 35;
  private triggerCount = 0;
  private loopAxisDir: 1 | -1 = 1;
  private activeFloorY = 5.0;
  private exitClueMesh: THREE.Group;
  private exitGlyphMat: THREE.MeshStandardMaterial;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor() {
    this.root.name = 'EndlessCorridorSystem';
    this.exitGlyphMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.3,
      roughness: 0.2,
    });
    const pedGeo = new THREE.BoxGeometry(0.45, 0.85, 0.45);
    const orbGeo = new THREE.OctahedronGeometry(0.24, 0);
    const pedMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    this.disposables.push(this.exitGlyphMat, pedGeo, orbGeo, pedMat);

    this.exitClueMesh = new THREE.Group();
    const ped = new THREE.Mesh(pedGeo, pedMat);
    ped.position.y = 0.42;
    const orb = new THREE.Mesh(orbGeo, this.exitGlyphMat);
    orb.position.y = 1.05;
    this.exitClueMesh.add(ped, orb);
    this.exitClueMesh.visible = false;
    this.root.add(this.exitClueMesh);
  }

  public reset(difficulty: DifficultyMode): void {
    this.active = false;
    this.loopCount = 0;
    this.activeDuration = 0;
    this.exitClueAvailable = false;
    this.exitClueMesh.visible = false;
    this.triggerCount = 0;
    this.cooldownUntil = difficulty === 'nightmare' ? 28 : 42;
  }

  public breakLoop(audio: HorrorAudio, playerPos: THREE.Vector3): void {
    if (!this.active) return;
    this.active = false;
    this.exitClueAvailable = false;
    this.exitClueMesh.visible = false;
    this.activeDuration = 0;
    this.loopCount = 0;
    audio.playElectricalPowerRestore(playerPos);
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerSpeed: number,
    snakePos: THREE.Vector3,
    progressionTier: number,
    isHiding: boolean,
    difficulty: DifficultyMode,
    school: BuiltSchool,
    audio: HorrorAudio,
    onBanner: (msg: string) => void
  ): void {
    if (this.active) {
      this.activeDuration += dt;
      const orb = this.exitClueMesh.children[1];
      if (orb && this.exitClueMesh.visible) {
        orb.rotation.y += dt * 2.2;
      }

      // Check strict failsafes: max 4 loops, max 19s duration, or leaving North Corridor Z bounds
      if (
        this.loopCount >= 4 ||
        this.activeDuration >= 19.0 ||
        playerPos.z < -21.0 ||
        playerPos.z > -13.5 ||
        playerPos.y < 2.0 ||
        playerPos.distanceTo(snakePos) < 10.0
      ) {
        this.breakLoop(audio, playerPos);
        onBanner('The corridor snaps back to reality.');
        return;
      }

      // Seamless spatial wrap inside North Corridor X[-11..11]
      if (this.loopAxisDir > 0 && playerPos.x > 10.5) {
        playerPos.x -= 15.0;
        this.loopCount++;
        audio.playEndlessCorridorCue(
          { x: playerPos.x - 9, y: playerPos.y + 1.2, z: playerPos.z },
          this.loopCount
        );
        school.triggerLightEventAt(playerPos, 'corridor_red', 3.4, elapsed);
        if (this.loopCount >= 2 && !this.exitClueAvailable) {
          this.spawnExitClue(playerPos);
        }
      } else if (this.loopAxisDir < 0 && playerPos.x < -10.5) {
        playerPos.x += 15.0;
        this.loopCount++;
        audio.playEndlessCorridorCue(
          { x: playerPos.x + 9, y: playerPos.y + 1.2, z: playerPos.z },
          this.loopCount
        );
        school.triggerLightEventAt(playerPos, 'corridor_red', 3.4, elapsed);
        if (this.loopCount >= 2 && !this.exitClueAvailable) {
          this.spawnExitClue(playerPos);
        }
      }
      return;
    }

    // Activation gate: controlled horror event only in 2F/3F North Corridor when safe
    const maxEvents = difficulty === 'nightmare' ? 3 : 2;
    if (
      this.triggerCount >= maxEvents ||
      elapsed < this.cooldownUntil ||
      progressionTier >= 3 ||
      isHiding ||
      playerSpeed < 1.2
    ) {
      return;
    }

    const onNorthCorridor =
      playerPos.y > 4.2 &&
      playerPos.z >= -19.2 &&
      playerPos.z <= -15.6 &&
      Math.abs(playerPos.x) <= 5.5;

    if (!onNorthCorridor) return;
    if (playerPos.distanceTo(snakePos) < 15.5) return;

    // Trigger controlled Endless Corridor loop
    this.active = true;
    this.triggerCount++;
    this.loopCount = 1;
    this.activeDuration = 0;
    this.activeFloorY = playerPos.y >= 8.5 ? 10.0 : 5.0;
    this.loopAxisDir = playerPos.x >= 0 ? 1 : -1;
    this.exitClueAvailable = false;
    this.exitClueMesh.visible = false;
    this.cooldownUntil = elapsed + (difficulty === 'nightmare' ? 68 : 95);

    audio.playEndlessCorridorCue(
      { x: playerPos.x - this.loopAxisDir * 8, y: playerPos.y + 1.2, z: playerPos.z },
      1
    );
    school.triggerLightEventAt(playerPos, 'corridor_red', 4.0, elapsed);
    onBanner('The hallway stretches endlessly... Find the pale sigil or keep pushing through.');
  }

  private spawnExitClue(playerPos: THREE.Vector3): void {
    this.exitClueAvailable = true;
    const clueX = THREE.MathUtils.clamp(playerPos.x + this.loopAxisDir * 6.5, -10.0, 10.0);
    this.exitCluePos.set(clueX, this.activeFloorY + 0.05, -17.5);
    this.exitClueMesh.position.copy(this.exitCluePos);
    this.exitClueMesh.visible = true;
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}

// ---------------------------------------------------------------------------
// 9. SNAKE WATCHING THROUGH WINDOWS (Exterior silhouette, taps glass & vanishes)
// ---------------------------------------------------------------------------
export class WindowWatcherSystem {
  public readonly root = new THREE.Group();
  private headGroup: THREE.Group;
  private leftEyeMat: THREE.MeshStandardMaterial;
  private active = false;
  private currentSpotIdx = 0;
  private stareTimer = 0;
  private activeUntil = 0;
  private nextSpawnAt = 16;
  private tappedThisSpot = false;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  private readonly spots: Array<{
    floor: FloorId;
    pos: THREE.Vector3;
    lookTarget: THREE.Vector3;
  }> = [
    { floor: 1, pos: new THREE.Vector3(0, 1.85, -52.1), lookTarget: new THREE.Vector3(0, 1.6, -42.0) },
    { floor: 1, pos: new THREE.Vector3(-72.1, 1.85, 7.25), lookTarget: new THREE.Vector3(-64.0, 1.6, 7.25) },
    { floor: 2, pos: new THREE.Vector3(-72.1, 6.85, 7.25), lookTarget: new THREE.Vector3(-64.0, 6.6, 7.25) },
    { floor: 2, pos: new THREE.Vector3(72.1, 6.85, -7.25), lookTarget: new THREE.Vector3(64.0, 6.6, -7.25) },
    { floor: 3, pos: new THREE.Vector3(72.1, 11.85, -7.25), lookTarget: new THREE.Vector3(64.0, 11.6, -7.25) },
    { floor: 3, pos: new THREE.Vector3(0, 11.85, -52.1), lookTarget: new THREE.Vector3(0, 11.6, -42.0) },
  ];

  constructor() {
    this.root.name = 'WindowWatcherSystem';
    this.headGroup = new THREE.Group();
    const scaleMat = new THREE.MeshStandardMaterial({
      color: 0x0b1015,
      roughness: 0.42,
      metalness: 0.25,
    });
    this.leftEyeMat = new THREE.MeshStandardMaterial({
      color: 0xff2b38,
      emissive: 0xff1e2a,
      emissiveIntensity: 2.6,
    });
    const neckGeo = new THREE.CylinderGeometry(0.32, 0.42, 2.2, 8);
    const skullGeo = new THREE.ConeGeometry(0.48, 1.15, 7);
    skullGeo.rotateX(Math.PI / 2);
    const eyeGeo = new THREE.SphereGeometry(0.085, 8, 8);
    this.disposables.push(scaleMat, this.leftEyeMat, neckGeo, skullGeo, eyeGeo);

    const neck = new THREE.Mesh(neckGeo, scaleMat);
    neck.position.set(0, -0.95, -0.2);
    const skull = new THREE.Mesh(skullGeo, scaleMat);
    skull.position.set(0, 0.15, 0.25);
    const eyeL = new THREE.Mesh(eyeGeo, this.leftEyeMat);
    eyeL.position.set(-0.2, 0.26, 0.48);
    const eyeR = new THREE.Mesh(eyeGeo, this.leftEyeMat);
    eyeR.position.set(0.2, 0.26, 0.48);

    this.headGroup.add(neck, skull, eyeL, eyeR);
    this.headGroup.visible = false;
    this.root.add(this.headGroup);
  }

  public reset(difficulty: DifficultyMode): void {
    this.active = false;
    this.headGroup.visible = false;
    this.stareTimer = 0;
    this.tappedThisSpot = false;
    this.nextSpawnAt = difficulty === 'nightmare' ? 12 : 18;
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    camFwd: THREE.Vector3,
    playerFloor: FloorId,
    difficulty: DifficultyMode,
    audio: HorrorAudio
  ): void {
    if (playerFloor === 0) {
      if (this.active) {
        this.active = false;
        this.headGroup.visible = false;
      }
      return;
    }

    if (!this.active) {
      if (elapsed < this.nextSpawnAt) return;
      const candidates = this.spots
        .map((s, idx) => ({ s, idx }))
        .filter((x) => x.s.floor === playerFloor);
      if (candidates.length === 0) return;
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      this.currentSpotIdx = chosen.idx;
      this.active = true;
      this.stareTimer = 0;
      this.tappedThisSpot = false;
      this.activeUntil = elapsed + 16.0;
      this.headGroup.position.copy(chosen.s.pos);
      this.headGroup.lookAt(chosen.s.lookTarget);
      this.headGroup.visible = true;
      return;
    }

    const spot = this.spots[this.currentSpotIdx];
    const dx = spot.pos.x - playerPos.x;
    const dy = spot.pos.y - (playerPos.y + 1.5);
    const dz = spot.pos.z - playerPos.z;
    const dist = Math.hypot(dx, dy, dz);

    // Subtle sinister sway outside window
    this.headGroup.position.y = spot.pos.y + Math.sin(elapsed * 1.9) * 0.12;

    if (dist < 24 && !this.tappedThisSpot) {
      this.tappedThisSpot = true;
      audio.playWindowTapAndBreath(spot.pos);
    }

    if (dist < 28 && dist > 1) {
      const dot = (dx * camFwd.x + dy * camFwd.y + dz * camFwd.z) / dist;
      if (dot > 0.86) {
        this.stareTimer += dt;
      } else {
        this.stareTimer = Math.max(0, this.stareTimer - dt * 0.5);
      }
    }

    if (this.stareTimer >= 0.65 || elapsed >= this.activeUntil) {
      this.active = false;
      this.headGroup.visible = false;
      this.nextSpawnAt = elapsed + (difficulty === 'nightmare' ? 16 : 24) + Math.random() * 10;
    }
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}

// ---------------------------------------------------------------------------
// 6. SECURITY SURVEILLANCE ROOM SYSTEM (Live WebGL CCTV Feeds + Controls)
// ---------------------------------------------------------------------------
export const CCTV_CAMERAS: CctvCameraSpec[] = [
  { id: 'cam_atr_1', label: 'CAM 01 · Central Atrium', floor: 1, pos: [11.5, 4.1, -11.5], lookAt: [0, 0.8, 2.0], fov: 62 },
  { id: 'cam_exit_1', label: 'CAM 02 · Main Exit Foyer', floor: 1, pos: [-9.5, 4.1, 36.5], lookAt: [0, 1.2, 48.0], fov: 60 },
  { id: 'cam_lib_2', label: 'CAM 03 · 2F Main Library', floor: 2, pos: [23.5, 9.1, -23.0], lookAt: [35.5, 5.8, -36.0], fov: 62 },
  { id: 'cam_lab_2', label: 'CAM 04 · 2F Biology Lab', floor: 2, pos: [-47.5, 9.1, 22.5], lookAt: [-35.0, 5.8, 36.0], fov: 62 },
  { id: 'cam_stair_w', label: 'CAM 05 · West Stairwell', floor: 2, pos: [-48.2, 8.9, 13.5], lookAt: [-45.0, 4.6, -1.0], fov: 66 },
  { id: 'cam_cor_3', label: 'CAM 06 · 3F North Corridor', floor: 3, pos: [-16.0, 14.0, -17.5], lookAt: [12.0, 10.8, -17.5], fov: 62 },
  { id: 'cam_base_0', label: 'CAM 07 · Secret Basement Boiler', floor: 0, pos: [-66.5, -1.1, -29.5], lookAt: [-52.0, -4.4, -18.0], fov: 66 },
];

export class SurveillanceSystem {
  public open = false;
  public activeCamId = CCTV_CAMERAS[0].id;
  public decoyCooldownUntil = 0;
  public doorOverrideActive = false;
  public lightsBoostUntil = 0;
  public snakeDetectedCamId: string | null = null;

  public readonly width: number;
  public readonly height: number;
  public readonly pixelBuffer: Uint8Array;
  private renderTarget: THREE.WebGLRenderTarget;
  private cctvCamera: THREE.PerspectiveCamera;
  private lastRenderAt = -1;

  constructor(isSoftwareGl: boolean) {
    this.width = isSoftwareGl ? 224 : 320;
    this.height = isSoftwareGl ? 140 : 200;
    this.pixelBuffer = new Uint8Array(this.width * this.height * 4);
    this.renderTarget = new THREE.WebGLRenderTarget(this.width, this.height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
    });
    this.cctvCamera = new THREE.PerspectiveCamera(62, this.width / this.height, 0.25, 85);
  }

  public reset(): void {
    this.open = false;
    this.activeCamId = CCTV_CAMERAS[0].id;
    this.decoyCooldownUntil = 0;
    this.doorOverrideActive = false;
    this.lightsBoostUntil = 0;
    this.snakeDetectedCamId = null;
    this.lastRenderAt = -1;
  }

  public selectCamera(camId: string, audio: HorrorAudio): void {
    if (!CCTV_CAMERAS.some((c) => c.id === camId)) return;
    this.activeCamId = camId;
    this.lastRenderAt = -1;
    audio.playCctvSwitch();
  }

  public getActiveCamSpec(): CctvCameraSpec {
    return CCTV_CAMERAS.find((c) => c.id === this.activeCamId) ?? CCTV_CAMERAS[0];
  }

  public detectSnakeCamera(snakePos: THREE.Vector3): string | null {
    const sFloor: FloorId =
      snakePos.y < -2.2 ? 0 : snakePos.y >= 7.5 ? 3 : snakePos.y >= 2.5 ? 2 : 1;
    let bestId: string | null = null;
    let bestDist = 20.0;
    for (const cam of CCTV_CAMERAS) {
      if (cam.floor !== sFloor) continue;
      const d = Math.hypot(snakePos.x - cam.lookAt[0], snakePos.z - cam.lookAt[2]);
      if (d < bestDist) {
        bestDist = d;
        bestId = cam.id;
      }
    }
    this.snakeDetectedCamId = bestId;
    return bestId;
  }

  public renderActiveFeedIfOpen(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    elapsed: number,
    snakePos: THREE.Vector3
  ): boolean {
    this.detectSnakeCamera(snakePos);
    if (!this.open) return false;
    if (elapsed - this.lastRenderAt < 0.095) return false;
    this.lastRenderAt = elapsed;

    const spec = this.getActiveCamSpec();
    this.cctvCamera.fov = spec.fov;
    this.cctvCamera.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    this.cctvCamera.lookAt(spec.lookAt[0], spec.lookAt[1], spec.lookAt[2]);
    this.cctvCamera.updateProjectionMatrix();

    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(this.renderTarget);
    renderer.clear();
    renderer.render(scene, this.cctvCamera);
    renderer.readRenderTargetPixels(this.renderTarget, 0, 0, this.width, this.height, this.pixelBuffer);
    renderer.setRenderTarget(prevTarget);
    return true;
  }

  public getHudState(elapsed: number): SurveillanceHudState {
    return {
      open: this.open,
      activeCamId: this.activeCamId,
      cams: CCTV_CAMERAS.map((c) => ({
        ...c,
        snakeVisible: c.id === this.snakeDetectedCamId,
      })),
      decoyCooldownSec: Math.max(0, Math.ceil(this.decoyCooldownUntil - elapsed)),
      doorOverrideActive: this.doorOverrideActive,
      lightsBoostSec: Math.max(0, Math.ceil(this.lightsBoostUntil - elapsed)),
      snakeDetectedCamId: this.snakeDetectedCamId,
    };
  }

  public dispose(): void {
    this.renderTarget.dispose();
  }
}

// ---------------------------------------------------------------------------
// 7 & 8. HAUNTED CLASSROOMS & TERRIFYING STAIRCASE EVENTS
// ---------------------------------------------------------------------------
interface HauntedRoomTrigger {
  id: string;
  floor: FloorId;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  doorId: string;
  deskPos: THREE.Vector3;
  triggeredAt: number;
}

export class HauntedClassroomAndStairSystem {
  public readonly root = new THREE.Group();
  private hauntedDeskGroup: THREE.Group;
  private stairApparition: THREE.Group;
  private apparitionHideAt = -1;
  private deskSlideFrom = new THREE.Vector3();
  private deskSlideTo = new THREE.Vector3();
  private deskSlidingProgress = 1;
  private stairEventCooldownUntil = 18;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  private readonly rooms: HauntedRoomTrigger[] = [
    {
      id: 'haunt_r101',
      floor: 1,
      minX: -69,
      maxX: -57,
      minZ: 1.5,
      maxZ: 13.5,
      doorId: 'door_omw_s_f1',
      deskPos: new THREE.Vector3(-64.5, 0, 8.2),
      triggeredAt: -999,
    },
    {
      id: 'haunt_r203',
      floor: 2,
      minX: -69,
      maxX: -57,
      minZ: 1.5,
      maxZ: 13.5,
      doorId: 'door_omw_s_f2',
      deskPos: new THREE.Vector3(-64.5, 5.0, 8.2),
      triggeredAt: -999,
    },
    {
      id: 'haunt_r307',
      floor: 3,
      minX: 22,
      maxX: 34,
      minZ: -4.5,
      maxZ: 3.5,
      doorId: 'door_me_rm_n_f3',
      deskPos: new THREE.Vector3(27.5, 10.0, -0.5),
      triggeredAt: -999,
    },
  ];

  constructor() {
    this.root.name = 'HauntedClassroomAndStairSystem';

    const deskTopGeo = new THREE.BoxGeometry(1.15, 0.08, 0.72);
    const legGeo = new THREE.BoxGeometry(0.08, 0.74, 0.08);
    const deskMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.8 });
    this.disposables.push(deskTopGeo, legGeo, deskMat);

    this.hauntedDeskGroup = new THREE.Group();
    const top = new THREE.Mesh(deskTopGeo, deskMat);
    top.position.y = 0.74;
    this.hauntedDeskGroup.add(top);
    for (const [lx, lz] of [
      [-0.5, -0.3],
      [0.5, -0.3],
      [-0.5, 0.3],
      [0.5, 0.3],
    ]) {
      const leg = new THREE.Mesh(legGeo, deskMat);
      leg.position.set(lx, 0.37, lz);
      this.hauntedDeskGroup.add(leg);
    }
    this.hauntedDeskGroup.visible = false;
    this.root.add(this.hauntedDeskGroup);

    // Tall stairwell phantom silhouette vanishing when approached
    const bodyGeo = new THREE.CylinderGeometry(0.22, 0.34, 1.85, 8);
    const headGeo = new THREE.SphereGeometry(0.22, 8, 8);
    const eyeGeo = new THREE.SphereGeometry(0.036, 6, 6);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x050608,
      emissive: 0x090b10,
      roughness: 0.9,
      transparent: true,
      opacity: 0.86,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xf87171,
      emissive: 0xef4444,
      emissiveIntensity: 2.2,
    });
    this.disposables.push(bodyGeo, headGeo, eyeGeo, bodyMat, eyeMat);

    this.stairApparition = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.92;
    const head = new THREE.Mesh(headGeo, bodyMat);
    head.position.y = 1.98;
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.08, 2.0, 0.19);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(0.08, 2.0, 0.19);
    this.stairApparition.add(body, head, eyeL, eyeR);
    this.stairApparition.visible = false;
    this.root.add(this.stairApparition);
  }

  public reset(difficulty: DifficultyMode): void {
    this.hauntedDeskGroup.visible = false;
    this.stairApparition.visible = false;
    this.apparitionHideAt = -1;
    this.deskSlidingProgress = 1;
    this.stairEventCooldownUntil = difficulty === 'nightmare' ? 14 : 22;
    for (const r of this.rooms) r.triggeredAt = -999;
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerFloor: FloorId,
    difficulty: DifficultyMode,
    stairs: StairRamp[],
    doors: DoorInteractable[],
    school: BuiltSchool,
    audio: HorrorAudio,
    onBanner: (msg: string) => void
  ): void {
    // 1. Animate sliding desk in Haunted Classroom
    if (this.deskSlidingProgress < 1) {
      this.deskSlidingProgress = Math.min(1, this.deskSlidingProgress + dt * 1.45);
      const ease = 1 - Math.pow(1 - this.deskSlidingProgress, 3);
      this.hauntedDeskGroup.position.lerpVectors(this.deskSlideFrom, this.deskSlideTo, ease);
      this.hauntedDeskGroup.rotation.y = Math.sin(ease * Math.PI) * 0.22;
    }

    // 2. Haunted Classroom Room Triggers (gentle behind-door shut, never locks)
    for (const r of this.rooms) {
      if (r.floor !== playerFloor) continue;
      if (elapsed - r.triggeredAt < 55) continue;
      if (
        playerPos.x >= r.minX &&
        playerPos.x <= r.maxX &&
        playerPos.z >= r.minZ &&
        playerPos.z <= r.maxZ
      ) {
        r.triggeredAt = elapsed;
        this.deskSlideFrom.copy(r.deskPos);
        this.deskSlideTo.set(r.deskPos.x + 1.9, r.deskPos.y, r.deskPos.z - 0.8);
        this.hauntedDeskGroup.position.copy(this.deskSlideFrom);
        this.hauntedDeskGroup.visible = true;
        this.deskSlidingProgress = 0;

        audio.playHauntedClassroomEvent(r.deskPos);
        audio.playCorridorWhisper({ x: r.deskPos.x, y: r.deskPos.y + 1.4, z: r.deskPos.z });
        school.triggerLightEventAt(r.deskPos, 'flicker', 3.2, elapsed);

        // Close door softly behind player without locking (never traps!)
        const door = doors.find((d) => d.id === r.doorId);
        if (door && door.isOpen && door.center.distanceTo(playerPos) > 1.8) {
          door.isOpen = false;
          door.targetAngle = door.closedAngle;
          door.collider.active = true;
          audio.playDoorSlam(door.center, false);
        }
        onBanner('A heavy wooden desk scrapes across the empty classroom...');
        break;
      }
    }

    // 3. Stairwell Apparition Vanish on Approach or Expiry
    if (this.stairApparition.visible) {
      const dist = playerPos.distanceTo(this.stairApparition.position);
      if (dist < 4.5 || elapsed >= this.apparitionHideAt) {
        this.stairApparition.visible = false;
      }
    }

    // 4. Terrifying Staircase Events while player climbs/descends
    if (elapsed >= this.stairEventCooldownUntil) {
      for (const s of stairs) {
        if (
          playerPos.x >= s.minX - 0.6 &&
          playerPos.x <= s.maxX + 0.6 &&
          playerPos.z >= s.minZ - 0.6 &&
          playerPos.z <= s.maxZ + 0.6 &&
          playerPos.y >= s.bottomY - 0.5 &&
          playerPos.y <= s.topY + 0.5
        ) {
          this.stairEventCooldownUntil = elapsed + (difficulty === 'nightmare' ? 24 : 36);
          const cx = (s.minX + s.maxX) * 0.5;
          const goingUp = playerPos.y < (s.bottomY + s.topY) * 0.5;
          const appZ = goingUp ? (s.axis === 'z+' ? s.maxZ - 0.8 : s.minZ + 0.8) : (s.axis === 'z+' ? s.minZ + 0.8 : s.maxZ - 0.8);
          const appY = goingUp ? s.topY : s.bottomY;

          this.stairApparition.position.set(cx, appY, appZ);
          this.stairApparition.lookAt(playerPos.x, appY + 1.5, playerPos.z);
          this.stairApparition.visible = true;
          this.apparitionHideAt = elapsed + 3.2;

          audio.playDistantFootsteps({ x: cx, y: appY, z: appZ }, 6);
          audio.playCorridorWhisper({ x: cx, y: appY + 1.5, z: appZ });
          school.triggerLightEventAt(playerPos, 'flicker', 2.4, elapsed);
          break;
        }
      }
    }
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
