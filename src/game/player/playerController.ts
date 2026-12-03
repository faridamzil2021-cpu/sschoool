import * as THREE from 'three';
import { HorrorAudio } from '../audio/horrorAudio';
import { ELEVATOR_SHAFT, ElevatorSystem } from '../school/elevatorSystem';
import {
  BatteryPickup,
  CursedKeyInteractable,
  PsychCollectiblesSystem,
} from '../school/psychologicalProps';
import { ClueNoteInteractable, PuzzleSystem, PuzzleTerminalInteractable } from '../school/puzzleSystem';
import { SurfaceHazardSystem } from '../school/surfaceHazards';
import {
  EndlessCorridorSystem,
  InjuryAndMedkitSystem,
  LoreDocumentsSystem,
} from '../school/expansionSystems';
import { clueEntryToReadable, loreEntryToReadable } from '../school/bilingualDocuments';
import { DrawerHorrorKind, SearchableDrawersSystem } from '../school/searchableDrawers';
import { StorageCabinetsSystem } from '../school/storageCabinets';
import { RoomZone } from '../school/schoolLayout';
import { SnakeAIController } from '../snake/snakeAI';
import {
  AABBCollider,
  BASEMENT_Y,
  ClueEntry,
  DoorInteractable,
  FakeKeycardInteractable,
  FLOOR_HEIGHT,
  FloorId,
  HideSpotInteractable,
  HidingPhase,
  InteractActionKind,
  KeycardInteractable,
  LockerInteractable,
  LoreDocumentEntry,
  PLAYER_CROUCH_EYE,
  PLAYER_RADIUS,
  PLAYER_STAND_EYE,
  ReadableDocument,
  StairRamp,
  TouchInputState,
} from '../types';

export interface PlayerUpdateResult {
  floor: FloorId;
  zoneName: string;
  promptText: string | null;
  interactKind: InteractActionKind;
  statusBanner: string | null;
  escaped: boolean;
}

const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _camSide = new THREE.Vector3();
const _camEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _eyeScratch = new THREE.Vector3();
const _promptScratch: { text: string | null; kind: InteractActionKind } = {
  text: null,
  kind: 'none',
};
const _zoneScratch: { floor: FloorId; name: string } = { floor: 1, name: '' };
const _collectedFloorsScratch: Array<1 | 2 | 3> = [];
const PUSHBACK_ZONES: ReadonlyArray<readonly [number, number]> = [
  [1.76, 0.62],
  [1.00, 0.86],
  [0.22, 0.98],
  [-0.65, 0.84],
  [-1.50, 0.76],
];

export class PlayerController {
  public position = new THREE.Vector3(0, 0, 42); // Start near South Main Reception looking North into Atrium
  public velocity = new THREE.Vector3();
  public yaw = Math.PI; // Facing North (-Z) toward Atrium
  public pitch = 0;
  public flashlightOn = true;
  public isSprinting = false;
  public isCrouching = false;
  public isHiding = false;
  public hidingPhase: HidingPhase = 'none';
  public currentSpeed = 0;
  public keycardsCollected = 0;
  public pointerLocked = false;
  public batteryPct = 100;
  public spareBatteries = 1;
  public flashlightFlickering = false;
  public flashlightSputterFactor = 1.0;

  public readonly flashlight: THREE.SpotLight;
  public readonly flashlightTarget = new THREE.Object3D();

  private camera: THREE.PerspectiveCamera;
  private colliders: AABBCollider[];
  private collidersByFloor: Map<FloorId, AABBCollider[]>;
  private stairs: StairRamp[];
  private doors: DoorInteractable[];
  private lockers: LockerInteractable[];
  private keycards: KeycardInteractable[];
  private elevator: ElevatorSystem;
  private zones: RoomZone[];
  private audio: HorrorAudio;
  private snakeAI: SnakeAIController;

  private keys = new Set<string>();
  private jumpBufferTimer = 0;
  private coyoteTimer = 0;
  private grounded = true;
  private currentEyeHeight = PLAYER_STAND_EYE;
  private headBobPhase = 0;
  private footstepAccum = 0;
  public activeHidingSpotId: string | null = null;
  public lastLoudNoiseAt = -100;

  private activeLocker: LockerInteractable | null = null;
  private activeHideSpot: HideSpotInteractable | null = null;
  private hideSpots: HideSpotInteractable[] = [];
  private surfaceHazards: SurfaceHazardSystem | null = null;
  private puzzleSystem: PuzzleSystem | null = null;
  private onOpenPuzzle: ((term: PuzzleTerminalInteractable) => void) | null = null;
  private onClueCollected: ((clue: ClueEntry) => void) | null = null;
  private onFakeKeyTriggered: ((fk: FakeKeycardInteractable) => void) | null = null;
  private onClueLogTrigger: (() => void) | null = null;
  private psychCollectibles: PsychCollectiblesSystem | null = null;
  private onBatteryPickup: ((bat: BatteryPickup) => void) | null = null;
  private onPhonePickup: (() => void) | null = null;
  private onCursedKeyPickup: ((ck: CursedKeyInteractable) => void) | null = null;
  private onPhoneTrigger: (() => void) | null = null;
  private hasPhoneCheck: (() => boolean) | null = null;
  private injurySystem: InjuryAndMedkitSystem | null = null;
  private loreSystem: LoreDocumentsSystem | null = null;
  private drawersSystem: SearchableDrawersSystem | null = null;
  private cabinetsSystem: StorageCabinetsSystem | null = null;
  private endlessCorridorSystem: EndlessCorridorSystem | null = null;
  private cctvConsolePos: THREE.Vector3 | null = null;
  private onOpenCctv: (() => void) | null = null;
  private onLoreCollected: ((doc: LoreDocumentEntry) => void) | null = null;
  private onOpenDocument: ((doc: ReadableDocument) => void) | null = null;
  private onDrawerHorror: ((kind: DrawerHorrorKind, pos: THREE.Vector3) => void) | null = null;
  private onPhotoDiscovered: ((photo: {
    id: string;
    title: string;
    caption: string;
    floor: FloorId;
    zone: string;
  }) => void) | null = null;
  private onCabinetStateChanged: (() => void) | null = null;
  private onUseMedkitCallback: (() => void) | null = null;
  private noiseListeners: Array<(origin: THREE.Vector3, radius: number) => void> = [];
  public readonly discoveredZones = new Set<string>();
  private trapMoveScale = 1.0;
  private simElapsed = 0;

  private hidingTimer = 0;
  private hideCloseSfxPlayed = false;
  private hideAnimStartPos = new THREE.Vector3();
  private hideAnimStartYaw = 0;
  private hideAnimStartPitch = 0;
  private statusBanner: string | null = null;
  private statusBannerTimer = 0;
  private draggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  public touchInput: TouchInputState = {
    moveX: 0,
    moveY: 0,
    lookDeltaX: 0,
    lookDeltaY: 0,
    sprint: false,
  };

  private domElement: HTMLElement;
  private isPlayingCheck: () => boolean;
  private onPauseTrigger: () => void;
  private onMapTrigger: () => void;
  private onKeycardCollected: (
    collectedCount: number,
    playerPos: THREE.Vector3,
    floor: 1 | 2 | 3,
    label: string
  ) => void;
  private onEscapeTriggered: () => void;

  constructor(
    camera: THREE.PerspectiveCamera,
    scene: THREE.Scene,
    domElement: HTMLElement,
    colliders: AABBCollider[],
    collidersByFloor: Map<FloorId, AABBCollider[]>,
    stairs: StairRamp[],
    doors: DoorInteractable[],
    lockers: LockerInteractable[],
    keycards: KeycardInteractable[],
    elevator: ElevatorSystem,
    zones: RoomZone[],
    audio: HorrorAudio,
    snakeAI: SnakeAIController,
    isPlayingCheck: () => boolean,
    onPauseTrigger: () => void,
    onMapTrigger: () => void = () => {},
    onKeycardCollected: (
      collectedCount: number,
      playerPos: THREE.Vector3,
      floor: 1 | 2 | 3,
      label: string
    ) => void = () => {},
    onEscapeTriggered: () => void = () => {}
  ) {
    this.camera = camera;
    this.domElement = domElement;
    this.colliders = colliders;
    this.collidersByFloor = collidersByFloor;
    this.stairs = stairs;
    this.doors = doors;
    this.lockers = lockers;
    this.keycards = keycards;
    this.elevator = elevator;
    this.zones = zones;
    this.audio = audio;
    this.snakeAI = snakeAI;
    this.isPlayingCheck = isPlayingCheck;
    this.onPauseTrigger = onPauseTrigger;
    this.onMapTrigger = onMapTrigger;
    this.onKeycardCollected = onKeycardCollected;
    this.onEscapeTriggered = onEscapeTriggered;

    // Handheld tactical flashlight tuned for dark horror school corridors
    this.flashlight = new THREE.SpotLight(0xfff1d8, 27, 46, Math.PI / 4.4, 0.56, 1.22);
    this.flashlight.castShadow = false;
    scene.add(this.flashlight);
    scene.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    this.bindEvents();
    this.reset();
  }

  public reset(): void {
    this.position.set(0, 0, 42);
    this.velocity.set(0, 0, 0);
    this.yaw = Math.PI;
    this.pitch = 0.02;
    this.flashlightOn = true;
    this.flashlight.visible = true;
    this.isSprinting = false;
    this.isCrouching = false;
    this.isHiding = false;
    this.hidingPhase = 'none';
    this.hidingTimer = 0;
    this.hideCloseSfxPlayed = false;
    this.currentSpeed = 0;
    this.headBobPhase = 0;
    this.footstepAccum = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.keys.clear();
    this.touchInput.moveX = 0;
    this.touchInput.moveY = 0;
    this.touchInput.lookDeltaX = 0;
    this.touchInput.lookDeltaY = 0;
    this.touchInput.sprint = false;
    this.activeLocker = null;
    this.activeHideSpot = null;
    this.activeHidingSpotId = null;
    this.trapMoveScale = 1.0;
    this.lastLoudNoiseAt = -100;
    this.simElapsed = 0;
    this.keycardsCollected = 0;
    this.batteryPct = 100;
    this.spareBatteries = 1;
    this.flashlightFlickering = false;
    this.flashlightSputterFactor = 1.0;
    this.currentEyeHeight = PLAYER_STAND_EYE;
    this.grounded = true;
    this.statusBanner = 'Find 3 Security Keycards across the 3 floors to unlock the Main Exit.';
    this.statusBannerTimer = 6.5;

    for (const d of this.doors) {
      d.lockedUntil = undefined;
      d.autoCloseAt = undefined;
      d.lastPassedAt = undefined;
      d.neverLock =
        Boolean(d.isExitDoor) || d.id.startsWith('door_omw_') || d.id.startsWith('door_ome_');
    }

    for (const locker of this.lockers) {
      locker.doorAngle = 0;
      locker.targetDoorAngle = 0;
      locker.leftDoorPivot.rotation.y = 0;
      locker.rightDoorPivot.rotation.y = 0;
      locker.collider.active = true;
      locker.collider.blocksSight = true;
    }

    for (const kc of this.keycards) {
      kc.collected = false;
      kc.mesh.visible = true;
      kc.light.visible = true;
      kc.light.intensity = 3.6;
    }
    this.discoveredZones.clear();
    const startZone = this.getZoneInfo();
    if (startZone.name) {
      this.discoveredZones.add(startZone.name);
    }
    this.syncCamera(0);
  }

  public setSurfaceHazards(sh: SurfaceHazardSystem | null): void {
    this.surfaceHazards = sh;
  }

  public setPuzzleSystem(
    ps: PuzzleSystem | null,
    onOpenPuzzle?: (term: PuzzleTerminalInteractable) => void,
    onClueCollected?: (clue: ClueEntry) => void,
    onFakeKeyTriggered?: (fk: FakeKeycardInteractable) => void
  ): void {
    this.puzzleSystem = ps;
    this.onOpenPuzzle = onOpenPuzzle ?? null;
    this.onClueCollected = onClueCollected ?? null;
    this.onFakeKeyTriggered = onFakeKeyTriggered ?? null;
  }

  public setHideSpots(spots: HideSpotInteractable[]): void {
    this.hideSpots = spots;
  }

  public setOnClueLogTrigger(cb: () => void): void {
    this.onClueLogTrigger = cb;
  }

  public setPsychCollectibles(
    sys: PsychCollectiblesSystem | null,
    cbs: {
      onBatteryPickup?: (bat: BatteryPickup) => void;
      onPhonePickup?: () => void;
      onCursedKeyPickup?: (ck: CursedKeyInteractable) => void;
      onPhoneTrigger?: () => void;
      hasPhoneCheck?: () => boolean;
    } = {}
  ): void {
    this.psychCollectibles = sys;
    this.onBatteryPickup = cbs.onBatteryPickup ?? null;
    this.onPhonePickup = cbs.onPhonePickup ?? null;
    this.onCursedKeyPickup = cbs.onCursedKeyPickup ?? null;
    this.onPhoneTrigger = cbs.onPhoneTrigger ?? null;
    this.hasPhoneCheck = cbs.hasPhoneCheck ?? null;
  }

  public setExpansionSystems(opts: {
    injurySystem?: InjuryAndMedkitSystem | null;
    loreSystem?: LoreDocumentsSystem | null;
    drawersSystem?: SearchableDrawersSystem | null;
    cabinetsSystem?: StorageCabinetsSystem | null;
    endlessCorridorSystem?: EndlessCorridorSystem | null;
    cctvConsolePos?: THREE.Vector3 | null;
    onOpenCctv?: () => void;
    onLoreCollected?: (doc: LoreDocumentEntry) => void;
    onOpenDocument?: (doc: ReadableDocument) => void;
    onDrawerHorror?: (kind: DrawerHorrorKind, pos: THREE.Vector3) => void;
    onPhotoDiscovered?: (photo: {
      id: string;
      title: string;
      caption: string;
      floor: FloorId;
      zone: string;
    }) => void;
    onCabinetStateChanged?: () => void;
    onUseMedkit?: () => void;
  }): void {
    this.injurySystem = opts.injurySystem ?? null;
    this.loreSystem = opts.loreSystem ?? null;
    this.drawersSystem = opts.drawersSystem ?? null;
    this.cabinetsSystem = opts.cabinetsSystem ?? null;
    this.endlessCorridorSystem = opts.endlessCorridorSystem ?? null;
    this.cctvConsolePos = opts.cctvConsolePos ?? null;
    this.onOpenCctv = opts.onOpenCctv ?? null;
    this.onLoreCollected = opts.onLoreCollected ?? null;
    this.onOpenDocument = opts.onOpenDocument ?? null;
    this.onDrawerHorror = opts.onDrawerHorror ?? null;
    this.onPhotoDiscovered = opts.onPhotoDiscovered ?? null;
    this.onCabinetStateChanged = opts.onCabinetStateChanged ?? null;
    this.onUseMedkitCallback = opts.onUseMedkit ?? null;
  }

  public clearInputs(): void {
    this.keys.clear();
    this.draggingLook = false;
    this.touchInput.moveX = 0;
    this.touchInput.moveY = 0;
    this.touchInput.lookDeltaX = 0;
    this.touchInput.lookDeltaY = 0;
    this.touchInput.sprint = false;
  }

  public reloadBattery(): boolean {
    if (this.spareBatteries <= 0 || this.batteryPct >= 98) {
      if (this.spareBatteries <= 0 && this.batteryPct < 98) {
        this.setStatusBanner('No spare battery cells remaining!', 2.6);
      }
      return false;
    }
    this.spareBatteries--;
    this.batteryPct = 100;
    this.flashlightFlickering = false;
    this.flashlightSputterFactor = 1.0;
    this.flashlightOn = true;
    this.audio.playBatterySwap();
    this.setStatusBanner(`Replaced flashlight battery (${this.spareBatteries} spare left).`, 2.8);
    return true;
  }

  public setTrapMovementScale(scale: number): void {
    this.trapMoveScale = THREE.MathUtils.clamp(scale, 0.25, 1.0);
  }

  public setStatusBanner(msg: string, duration = 4.2): void {
    this.statusBanner = msg;
    this.statusBannerTimer = duration;
  }

  public forceExitHiding(reasonBanner = 'IT FOUND YOUR HIDING SPOT! RUN!'): void {
    if (this.activeLocker) {
      this.activeLocker.targetDoorAngle = 1.42;
      this.position.copy(this.activeLocker.exitPos);
      this.audio.playLockerDoor(true);
    } else if (this.activeHideSpot) {
      this.position.copy(this.activeHideSpot.exitPos);
    }
    this.activeLocker = null;
    this.activeHideSpot = null;
    this.activeHidingSpotId = null;
    this.isHiding = false;
    this.hidingPhase = 'none';
    this.hidingTimer = 0;
    this.statusBanner = reasonBanner;
    this.statusBannerTimer = 3.8;
  }

  public getCollectedKeycardFloors(): Array<1 | 2 | 3> {
    _collectedFloorsScratch.length = 0;
    for (let i = 0; i < this.keycards.length; i++) {
      if (this.keycards[i].collected) {
        _collectedFloorsScratch.push(this.keycards[i].floor);
      }
    }
    return _collectedFloorsScratch;
  }

  public getEyePosition(out = _eyeScratch): THREE.Vector3 {
    return out.set(this.position.x, this.position.y + this.currentEyeHeight, this.position.z);
  }

  public triggerJump(): void {
    if (this.hidingPhase !== 'none') return;
    this.jumpBufferTimer = 0.14;
  }

  public toggleCrouch(): void {
    if (this.hidingPhase !== 'none') return;
    this.isCrouching = !this.isCrouching;
  }

  public toggleFlashlight(): void {
    if (!this.flashlightOn && this.batteryPct <= 0.1) {
      if (this.spareBatteries > 0) {
        this.reloadBattery();
        return;
      }
      this.audio.playFlashlightClick();
      this.setStatusBanner('Flashlight battery dead — find battery cells!', 3.0);
      return;
    }
    this.flashlightOn = !this.flashlightOn;
    this.flashlight.visible = true;
    this.flashlight.intensity = this.flashlightOn ? 27 : 0;
    this.audio.playFlashlightClick();
  }

  public triggerInteract(): { escaped: boolean } {
    if (!this.isPlayingCheck()) return { escaped: false };
    if (this.hidingPhase === 'entering' || this.hidingPhase === 'exiting') {
      return { escaped: false };
    }

    // If inside under-desk / alcove hiding spot, stand & step out immediately
    if (this.hidingPhase === 'hidden' && this.activeHideSpot) {
      this.position.copy(this.activeHideSpot.exitPos);
      this.activeHideSpot = null;
      this.activeHidingSpotId = null;
      this.hidingPhase = 'none';
      this.isHiding = false;
      this.isCrouching = true;
      this.emitNoise(this.position, 4.5);
      return { escaped: false };
    }

    // If inside locker, begin smooth door-open + step-out exit animation
    if (this.hidingPhase === 'hidden' && this.activeLocker) {
      this.hidingPhase = 'exiting';
      this.hidingTimer = 0;
      this.hideCloseSfxPlayed = false;
      this.isHiding = false; // Opening doors exposes player if the snake is right outside
      this.activeHidingSpotId = null;
      this.hideAnimStartPos.copy(this.position);
      this.hideAnimStartYaw = this.yaw;
      this.hideAnimStartPitch = this.pitch;
      this.activeLocker.targetDoorAngle = 1.42;
      this.audio.playLockerDoor(true);
      this.emitNoise(this.activeLocker.exitPos, 9.5);
      return { escaped: false };
    }

    const eye = this.getEyePosition();

    // 1. Check nearby uncollected Real Keycard (respect puzzle lock gates on Keycards II & III)
    for (const kc of this.keycards) {
      if (kc.collected) continue;
      if (Math.abs(eye.y - kc.position.y) < 1.8 && eye.distanceTo(kc.position) < 2.6) {
        const lockedBy = this.puzzleSystem?.isKeycardLockedByPuzzle(kc.id) ?? null;
        if (lockedBy) {
          this.audio.playDoorLockClank(kc.position);
          this.statusBanner = `Security Seal Active — Solve ${lockedBy.title} nearby first!`;
          this.statusBannerTimer = 4.4;
          return { escaped: false };
        }
        kc.collected = true;
        kc.mesh.visible = false;
        kc.light.intensity = 0;
        this.keycardsCollected++;
        this.audio.playKeycardPickup();
        this.statusBanner =
          this.keycardsCollected >= this.keycards.length
            ? 'All 3 Keycards acquired! Escape via the 1F Main Exit Doors before time runs out!'
            : this.keycardsCollected === 1
            ? `Collected ${kc.label} (1/${this.keycards.length}) — It heard you!`
            : `Collected ${kc.label} (${this.keycardsCollected}/${this.keycards.length}) — The hunt intensifies!`;
        this.statusBannerTimer = 4.8;
        this.onKeycardCollected(this.keycardsCollected, this.position, kc.floor, kc.label);
        return { escaped: false };
      }
    }

    // 1a. Check Fake Decoy Keycards
    if (this.puzzleSystem) {
      for (const fk of this.puzzleSystem.fakeKeycards) {
        if (fk.triggered) continue;
        if (Math.abs(eye.y - fk.position.y) < 1.8 && eye.distanceTo(fk.position) < 2.6) {
          fk.triggered = true;
          fk.mesh.visible = false;
          this.emitNoise(fk.position, 52);
          this.lastLoudNoiseAt = this.simElapsed;
          this.statusBanner = 'DECOY KEYCARD! ALARM TRIPPED — IT HEARD YOU!';
          this.statusBannerTimer = 5.0;
          this.onFakeKeyTriggered?.(fk);
          return { escaped: false };
        }
      }

      // 1b. Check Clue Notes
      let bestNote: ClueNoteInteractable | null = null;
      let bestNoteDist = 2.65;
      for (const note of this.puzzleSystem.clueNotes) {
        if (Math.abs(eye.y - note.position.y) >= 1.8) continue;
        const d = eye.distanceTo(note.position);
        if (d < bestNoteDist) {
          bestNoteDist = d;
          bestNote = note;
        }
      }
      if (bestNote) {
        const entry = this.puzzleSystem.collectClue(bestNote);
        this.audio.playPaperOpen();
        this.statusBanner = `${entry.title}: ${entry.body}`;
        this.statusBannerTimer = 5.5;
        this.onClueCollected?.(entry);
        this.onOpenDocument?.(clueEntryToReadable(entry));
        return { escaped: false };
      }

      // 1c. Check Override Puzzle Terminals
      for (const term of this.puzzleSystem.terminals) {
        if (Math.abs(eye.y - (term.position.y + 1.0)) < 2.0 && eye.distanceTo(term.position) < 2.75) {
          if (term.solved) {
            this.statusBanner = `${term.title} — Override already disengaged.`;
            this.statusBannerTimer = 3.0;
          } else {
            this.audio.playPuzzleClick();
            this.onOpenPuzzle?.(term);
          }
          return { escaped: false };
        }
      }
    }

    // 1c2. Check Battery Pickups, Reception Phone, and Cursed Relic Keys
    if (this.psychCollectibles) {
      for (const ck of this.psychCollectibles.cursedKeys) {
        if (ck.collected || !ck.mesh.visible) continue;
        if (Math.abs(eye.y - ck.position.y) < 1.9 && eye.distanceTo(ck.position) < 2.65) {
          ck.collected = true;
          ck.mesh.visible = false;
          ck.light.intensity = 0;
          this.audio.playCursedKeyChant(ck.position);
          this.statusBanner = `${ck.label} taken — A DARK PRESENCE STIRS!`;
          this.statusBannerTimer = 4.6;
          this.onCursedKeyPickup?.(ck);
          return { escaped: false };
        }
      }

      const ph = this.psychCollectibles.phonePickup;
      if (!ph.collected && Math.abs(eye.y - ph.position.y) < 1.9 && eye.distanceTo(ph.position) < 2.6) {
        ph.collected = true;
        ph.mesh.visible = false;
        this.statusBanner = 'Picked up Old Mobile Phone — Press P to check messages.';
        this.statusBannerTimer = 4.8;
        this.onPhonePickup?.();
        return { escaped: false };
      }

      for (const bat of this.psychCollectibles.batteries) {
        if (bat.collected) continue;
        if (Math.abs(eye.y - bat.position.y) < 1.9 && eye.distanceTo(bat.position) < 2.55) {
          bat.collected = true;
          bat.mesh.visible = false;
          this.spareBatteries++;
          this.audio.playBatterySwap();
          if (this.batteryPct < 25) {
            this.reloadBattery();
          } else {
            this.setStatusBanner(`Collected Battery Cell (${this.spareBatteries} spare). Press R to reload.`, 3.2);
          }
          this.onBatteryPickup?.(bat);
          return { escaped: false };
        }
      }
    }

    // 1c3. Check Medkits, Lore Documents, Endless Corridor Exit Sigil, and 3F CCTV Console
    if (this.endlessCorridorSystem?.active && this.endlessCorridorSystem.exitClueAvailable) {
      if (
        Math.abs(eye.y - (this.endlessCorridorSystem.exitCluePos.y + 1.0)) < 2.2 &&
        eye.distanceTo(this.endlessCorridorSystem.exitCluePos) < 2.85
      ) {
        this.endlessCorridorSystem.breakLoop(this.audio, this.position);
        this.setStatusBanner('Illusion shattered — the corridor opens back up.', 3.8);
        return { escaped: false };
      }
    }

    if (this.injurySystem) {
      for (const kit of this.injurySystem.medkits) {
        if (kit.collected) continue;
        if (Math.abs(eye.y - kit.position.y) < 1.9 && eye.distanceTo(kit.position) < 2.65) {
          if (this.injurySystem.pickupMedkit(kit)) {
            this.audio.playPuzzleClick();
            this.setStatusBanner(
              `Picked up First-Aid Kit (${this.injurySystem.state.medkitsCarried}/${this.injurySystem.state.maxMedkits}). Press H to heal.`,
              3.8
            );
          } else {
            this.setStatusBanner('Medkit pouch full (3/3). Press H when injured.', 2.8);
          }
          return { escaped: false };
        }
      }
    }

    if (this.loreSystem) {
      for (const doc of this.loreSystem.docs) {
        if (Math.abs(eye.y - doc.position.y) < 1.9 && eye.distanceTo(doc.position) < 2.65) {
          const entry = this.loreSystem.collectDoc(doc);
          this.audio.playPaperOpen();
          this.setStatusBanner(`Archive File · ${entry.title}`, 4.5);
          this.onLoreCollected?.(entry);
          this.onOpenDocument?.(loreEntryToReadable(entry));
          return { escaped: false };
        }
      }
    }

    if (this.cabinetsSystem) {
      this.camera.getWorldDirection(_camDir);
      const cabTarget = this.cabinetsSystem.findTargetCabinet(eye, _camDir);
      if (cabTarget) {
        const outcome = this.cabinetsSystem.interact(cabTarget, this.audio);
        if (outcome.handled) {
          if (outcome.opened) {
            this.emitNoise(cabTarget.cabinet.centerWorld, 5.5);
          }
          if (outcome.collectedKind === 'battery') {
            this.spareBatteries++;
            if (this.batteryPct < 25) {
              this.reloadBattery();
            } else {
              this.setStatusBanner(
                `Found Battery Cell in cabinet (${this.spareBatteries} spare). Press R to reload.`,
                3.4
              );
            }
          } else if (outcome.collectedKind === 'medkit') {
            const medRes = this.injurySystem?.grantDrawerMedkit() ?? 'stored';
            if (medRes === 'stored') {
              this.setStatusBanner(
                `Found First-Aid Kit (${this.injurySystem?.state.medkitsCarried ?? 1}/${this.injurySystem?.state.maxMedkits ?? 3}). Press H to heal.`,
                3.8
              );
            } else if (medRes === 'applied') {
              this.setStatusBanner('Applied emergency cabinet bandages (+35 HP).', 3.4);
            } else {
              this.setStatusBanner('Medkit pouch full (3/3) — spare bandages tucked aside.', 2.8);
            }
          } else if (outcome.collectedKind === 'blood_container') {
            const bloodRes = this.injurySystem?.grantBloodContainer();
            this.setStatusBanner(
              bloodRes?.bonusKit
                ? `Transfusion Container stabilized (${bloodRes.health}/100 HP · +1 Medkit stored)!`
                : `Blood Container used (+45 HP -> ${bloodRes?.health ?? 100}/100 HP).`,
              3.8
            );
          } else if (outcome.collectedKind === 'healing_supply') {
            const healRes = this.injurySystem?.grantHealingSupply();
            this.setStatusBanner(
              healRes?.bonusKit
                ? `Antiseptic Supply applied (${healRes.health}/100 HP · +1 Medkit stored)!`
                : `Healing Supply applied (+28 HP -> ${healRes?.health ?? 100}/100 HP).`,
              3.6
            );
          } else if (outcome.collectedKind === 'cursed_key') {
            const ck =
              this.psychCollectibles?.cursedKeys.find((k) => k.id === outcome.cursedKeyId) ??
              this.psychCollectibles?.cursedKeys.find((k) => !k.collected);
            if (ck && !ck.collected) {
              ck.collected = true;
              this.onCursedKeyPickup?.(ck);
              this.setStatusBanner(`${ck.label} taken — A DARK PRESENCE STIRS!`, 4.6);
            } else if (outcome.statusBanner) {
              this.setStatusBanner(outcome.statusBanner, 3.8);
            }
          } else if (outcome.openedDocument) {
            this.setStatusBanner(outcome.statusBanner ?? outcome.openedDocument.title, 4.0);
            this.onOpenDocument?.(outcome.openedDocument);
          } else if (outcome.discoveredPhoto) {
            this.onPhotoDiscovered?.(outcome.discoveredPhoto);
            this.setStatusBanner(
              outcome.statusBanner ?? `Saved "${outcome.discoveredPhoto.title}" to Gallery.`,
              4.0
            );
          } else if (outcome.statusBanner) {
            this.setStatusBanner(outcome.statusBanner, 3.6);
          }
          this.onCabinetStateChanged?.();
          return { escaped: false };
        }
      }
    }

    if (this.drawersSystem) {
      this.camera.getWorldDirection(_camDir);
      const drawerTarget = this.drawersSystem.findTargetDrawer(eye, _camDir);
      if (drawerTarget) {
        const outcome = this.drawersSystem.interactDrawer(
          drawerTarget.drawer,
          this.simElapsed,
          this.audio
        );
        if (outcome.handled) {
          if (outcome.opened) {
            const noiseRad = outcome.horrorEvent?.kind === 'drop_clatter' ? 16 : 6.5;
            this.emitNoise(drawerTarget.drawer.handleWorldPos, noiseRad);
          }
          if (outcome.horrorEvent) {
            this.onDrawerHorror?.(outcome.horrorEvent.kind, outcome.horrorEvent.position);
          }
          if (outcome.collectedBattery) {
            this.spareBatteries++;
            if (this.batteryPct < 25) {
              this.reloadBattery();
            } else {
              this.setStatusBanner(
                `Found Battery Cell in drawer (${this.spareBatteries} spare). Press R to reload.`,
                3.4
              );
            }
          } else if (outcome.collectedMedkit) {
            const medRes = this.injurySystem?.grantDrawerMedkit() ?? 'stored';
            if (medRes === 'stored') {
              this.setStatusBanner(
                `Found First-Aid Kit (${this.injurySystem?.state.medkitsCarried ?? 1}/${this.injurySystem?.state.maxMedkits ?? 3}). Press H to heal.`,
                3.8
              );
            } else if (medRes === 'applied') {
              this.setStatusBanner('Applied emergency drawer bandages (+35 HP).', 3.4);
            } else {
              this.setStatusBanner('Medkit pouch full (3/3) — bandages left in drawer pouch.', 2.8);
            }
          } else if (outcome.collectedRareTonic) {
            const hp = this.injurySystem?.healAmount(outcome.collectedRareTonic.hpGain) ?? 100;
            this.batteryPct = Math.min(100, this.batteryPct + outcome.collectedRareTonic.batteryGain);
            this.flashlightFlickering = false;
            this.flashlightSputterFactor = 1.0;
            this.setStatusBanner(
              `Emergency Recovery Kit used (+${outcome.collectedRareTonic.hpGain} HP -> ${hp}, +${outcome.collectedRareTonic.batteryGain}% Light)!`,
              4.2
            );
          } else if (outcome.openedDocument) {
            this.setStatusBanner(outcome.statusBanner ?? outcome.openedDocument.title, 4.0);
            this.onOpenDocument?.(outcome.openedDocument);
          } else if (outcome.discoveredPhoto) {
            this.onPhotoDiscovered?.(outcome.discoveredPhoto);
            this.setStatusBanner(
              outcome.statusBanner ?? `Saved "${outcome.discoveredPhoto.title}" to Gallery.`,
              4.0
            );
          } else if (outcome.statusBanner) {
            this.setStatusBanner(outcome.statusBanner, 3.8);
          }
          return { escaped: false };
        }
      }
    }

    if (
      this.cctvConsolePos &&
      Math.abs(eye.y - this.cctvConsolePos.y) < 2.1 &&
      eye.distanceTo(this.cctvConsolePos) < 2.95
    ) {
      this.audio.playCctvSwitch();
      this.onOpenCctv?.();
      return { escaped: false };
    }

    // 1d. Check nearby Elevator Call Panel or Interior Floor Panel
    if (this.elevator.triggerInteractAt(eye, this.position)) {
      return { escaped: false };
    }

    // 2. Check nearby Hiding Locker (must be on front side & same floor) -> start realistic enter animation
    let bestLocker: LockerInteractable | null = null;
    let bestLockerDist = 2.75;
    for (const locker of this.lockers) {
      if (!this.isOnLockerFrontSide(eye, locker)) continue;
      const d = eye.distanceTo(locker.center);
      if (d < bestLockerDist) {
        bestLockerDist = d;
        bestLocker = locker;
      }
    }
    if (bestLocker) {
      this.activeLocker = bestLocker;
      this.activeHideSpot = null;
      this.activeHidingSpotId = bestLocker.id;
      this.snakeAI.recordHidingSpotUse(bestLocker.id);
      this.hidingPhase = 'entering';
      this.hidingTimer = 0;
      this.hideCloseSfxPlayed = false;
      this.isHiding = false;
      this.isCrouching = false;
      this.isSprinting = false;
      this.velocity.set(0, 0, 0);
      this.hideAnimStartPos.copy(this.position);
      this.hideAnimStartYaw = this.yaw;
      this.hideAnimStartPitch = this.pitch;
      bestLocker.targetDoorAngle = 1.42;
      this.audio.playLockerDoor(true);
      return { escaped: false };
    }

    // 2b. Check Under-Desk / Alcove Hiding Spots
    let bestSpot: HideSpotInteractable | null = null;
    let bestSpotDist = 2.55;
    for (const spot of this.hideSpots) {
      if (Math.abs(eye.y - (spot.center.y + 1.0)) >= 2.0) continue;
      const d = eye.distanceTo(spot.center);
      if (d < bestSpotDist) {
        bestSpotDist = d;
        bestSpot = spot;
      }
    }
    if (bestSpot) {
      this.activeHideSpot = bestSpot;
      this.activeLocker = null;
      this.activeHidingSpotId = bestSpot.id;
      this.snakeAI.recordHidingSpotUse(bestSpot.id);
      this.hidingPhase = 'hidden';
      this.isHiding = true;
      this.isCrouching = true;
      this.isSprinting = false;
      this.velocity.set(0, 0, 0);
      this.position.copy(bestSpot.hidePos);
      this.yaw = bestSpot.hideYaw;
      this.pitch = 0.04;
      this.audio.playPuzzleClick();
      return { escaped: false };
    }

    // 3. Check nearby Door
    let bestDoor: DoorInteractable | null = null;
    let bestDoorDist = 3.2;
    for (const door of this.doors) {
      if (Math.abs(eye.y - door.center.y) >= 2.0) continue;
      const d = eye.distanceTo(door.center);
      if (d < bestDoorDist) {
        bestDoorDist = d;
        bestDoor = door;
      }
    }
    if (bestDoor) {
      if (bestDoor.isExitDoor) {
        if (this.keycardsCollected < this.keycards.length) {
          this.statusBanner = `Main Exit Locked — ${this.keycardsCollected}/${this.keycards.length} Keycards collected.`;
          this.statusBannerTimer = 3.5;
          this.audio.playLockerClank();
          return { escaped: false };
        } else {
          bestDoor.isOpen = true;
          bestDoor.targetAngle = bestDoor.openAngle;
          bestDoor.collider.active = false;
          this.audio.playDoor(true);
          this.onEscapeTriggered();
          return { escaped: true };
        }
      }

      const puzzleLock = this.puzzleSystem?.isDoorLockedByPuzzle(bestDoor.id) ?? null;
      if (puzzleLock) {
        this.audio.playDoorLockClank(bestDoor.center);
        this.statusBanner = `Sealed — Disengage ${puzzleLock.title} first!`;
        this.statusBannerTimer = 4.0;
        return { escaped: false };
      }

      if ((bestDoor.lockedUntil ?? 0) > this.simElapsed) {
        this.audio.playDoorLockClank(bestDoor.center);
        this.statusBanner = 'Door Jammed & Temporarily Locked — Find Another Route!';
        this.statusBannerTimer = 3.0;
        return { escaped: false };
      }

      bestDoor.isOpen = !bestDoor.isOpen;
      bestDoor.targetAngle = bestDoor.isOpen ? bestDoor.openAngle : bestDoor.closedAngle;
      bestDoor.collider.active = !bestDoor.isOpen;
      if (bestDoor.isSlidingSecretDoor) {
        this.audio.playSecretDoorSlide(bestDoor.center);
        this.emitNoise(bestDoor.center, 14);
      } else {
        this.audio.playDoor(bestDoor.isOpen);
        this.emitNoise(bestDoor.center, 17);
      }
      this.lastLoudNoiseAt = this.simElapsed;
    }

    return { escaped: false };
  }

  public applyElevatorMove(deltaY: number): void {
    if (this.hidingPhase !== 'none') return;
    if (this.elevator.isPlayerOnCabinFloor(this.position.x, this.position.y, this.position.z)) {
      if (this.grounded && this.velocity.y <= 0) {
        this.position.y = this.elevator.cabinY;
        this.velocity.y = 0;
      } else {
        this.position.y = THREE.MathUtils.clamp(
          this.position.y + deltaY,
          this.elevator.cabinY,
          this.elevator.cabinY + 1.05
        );
      }
      this.syncCamera(0);
    }
  }

  public update(dt: number, elapsed?: number): PlayerUpdateResult {
    const safeDt = Math.min(dt, 0.05);
    this.simElapsed = elapsed !== undefined ? elapsed : this.simElapsed + safeDt;

    if (this.statusBannerTimer > 0) {
      this.statusBannerTimer -= safeDt;
      if (this.statusBannerTimer <= 0) {
        this.statusBanner = null;
      }
    }

    // Feature 6: Flashlight Battery Drain & Realistic Low-Battery Flicker
    if (this.flashlightOn && !this.isHiding) {
      this.batteryPct = Math.max(0, this.batteryPct - safeDt * 0.88);
      if (this.batteryPct <= 0) {
        this.batteryPct = 0;
        this.flashlightOn = false;
        this.flashlightFlickering = false;
        this.flashlightSputterFactor = 0;
        this.flashlight.intensity = 0;
        this.audio.playFlashlightClick();
        this.setStatusBanner(
          this.spareBatteries > 0
            ? 'Battery depleted! Press R to insert spare battery.'
            : 'Battery depleted! Search rooms for battery cells.',
          4.2
        );
      } else if (this.batteryPct < 20) {
        this.flashlightFlickering = true;
        const lowRatio = this.batteryPct / 20;
        const wave = Math.sin(this.simElapsed * 33) * Math.cos(this.simElapsed * 19.7);
        const cutout = wave > 0.35 + lowRatio * 0.45 ? 0.14 : 1.0;
        this.flashlightSputterFactor = (0.45 + 0.55 * lowRatio) * cutout;
      } else {
        this.flashlightFlickering = false;
        this.flashlightSputterFactor = 1.0;
      }
    } else {
      this.flashlightFlickering = false;
      this.flashlightSputterFactor = this.batteryPct > 0 ? 1.0 : 0;
    }

    // Animate doors (swinging & sliding secret bookcase doors) & double-door lockers smoothly
    for (let i = 0; i < this.doors.length; i++) {
      const door = this.doors[i];
      if (door.isSlidingSecretDoor && door.slideClosedPos && door.slideOpenPos) {
        const span = Math.max(0.001, Math.abs(door.openAngle - door.closedAngle));
        if (Math.abs(door.currentAngle - door.targetAngle) > 0.0004) {
          door.currentAngle = THREE.MathUtils.damp(door.currentAngle, door.targetAngle, 6.5, safeDt);
          const slideT = THREE.MathUtils.clamp((door.currentAngle - door.closedAngle) / (door.openAngle - door.closedAngle || span), 0, 1);
          door.pivot.position.lerpVectors(door.slideClosedPos, door.slideOpenPos, slideT);
        } else if (door.currentAngle !== door.targetAngle) {
          door.currentAngle = door.targetAngle;
          door.pivot.position.copy(door.isOpen ? door.slideOpenPos : door.slideClosedPos);
        }
      } else if (Math.abs(door.currentAngle - door.targetAngle) > 0.0004) {
        door.currentAngle = THREE.MathUtils.damp(door.currentAngle, door.targetAngle, 9.0, safeDt);
        door.pivot.rotation.y = door.currentAngle;
      } else if (door.pivot.rotation.y !== door.targetAngle) {
        door.currentAngle = door.targetAngle;
        door.pivot.rotation.y = door.targetAngle;
      }
    }
    for (const locker of this.lockers) {
      if (Math.abs(locker.doorAngle - locker.targetDoorAngle) > 0.001) {
        locker.doorAngle = THREE.MathUtils.damp(locker.doorAngle, locker.targetDoorAngle, 12.0, safeDt);
        locker.leftDoorPivot.rotation.y = -locker.doorAngle;
        locker.rightDoorPivot.rotation.y = locker.doorAngle;
      }
    }

    // Apply touch look deltas
    if (this.touchInput.lookDeltaX !== 0 || this.touchInput.lookDeltaY !== 0) {
      this.yaw -= this.touchInput.lookDeltaX * 0.0045;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch - this.touchInput.lookDeltaY * 0.0045,
        -1.35,
        1.35
      );
      this.touchInput.lookDeltaX = 0;
      this.touchInput.lookDeltaY = 0;
    }

    // Smooth Entering Locker Animation (0.88s: swing doors open -> step inside & turn -> shut doors)
    if (this.hidingPhase === 'entering' && this.activeLocker) {
      this.hidingTimer += safeDt;
      const lk = this.activeLocker;
      const dur = 0.88;
      const t = THREE.MathUtils.clamp(this.hidingTimer / dur, 0, 1);

      if (t < 0.35) {
        const s = THREE.MathUtils.smoothstep(t / 0.35, 0, 1);
        this.position.lerpVectors(this.hideAnimStartPos, lk.approachPos, s);
      } else if (t < 0.72) {
        const s = THREE.MathUtils.smoothstep((t - 0.35) / 0.37, 0, 1);
        this.position.lerpVectors(lk.approachPos, lk.hidePos, s);
        this.yaw = this.lerpAngle(this.hideAnimStartYaw, lk.hideYaw, s);
        this.pitch = THREE.MathUtils.lerp(this.hideAnimStartPitch, 0, s);
      } else {
        this.position.copy(lk.hidePos);
        this.yaw = lk.hideYaw;
        this.pitch = 0;
        lk.targetDoorAngle = 0;
        if (!this.hideCloseSfxPlayed && t >= 0.75) {
          this.hideCloseSfxPlayed = true;
          this.audio.playLockerDoor(false);
        }
        if (t >= 0.82) {
          this.isHiding = true;
        }
      }

      this.currentEyeHeight = THREE.MathUtils.damp(this.currentEyeHeight, PLAYER_STAND_EYE - 0.06, 10, safeDt);
      this.syncCamera(0);
      if (t >= 1) {
        this.hidingPhase = 'hidden';
        this.isHiding = true;
      }
      const info = this.getZoneInfo();
      return {
        floor: info.floor,
        zoneName: info.name,
        promptText: null,
        interactKind: 'none',
        statusBanner: this.statusBanner,
        escaped: false,
      };
    }

    // Smooth Exiting Locker Animation (0.78s: swing doors open -> step out front -> shut doors behind)
    if (this.hidingPhase === 'exiting' && this.activeLocker) {
      this.hidingTimer += safeDt;
      const lk = this.activeLocker;
      const dur = 0.78;
      const t = THREE.MathUtils.clamp(this.hidingTimer / dur, 0, 1);

      if (t < 0.32) {
        this.position.copy(lk.hidePos);
        this.yaw = this.lerpAngle(this.hideAnimStartYaw, lk.hideYaw, THREE.MathUtils.smoothstep(t / 0.32, 0, 1));
        this.pitch = THREE.MathUtils.lerp(this.hideAnimStartPitch, 0, THREE.MathUtils.smoothstep(t / 0.32, 0, 1));
      } else if (t < 0.72) {
        const s = THREE.MathUtils.smoothstep((t - 0.32) / 0.40, 0, 1);
        this.position.lerpVectors(lk.hidePos, lk.exitPos, s);
      } else {
        this.position.copy(lk.exitPos);
        lk.targetDoorAngle = 0;
        if (!this.hideCloseSfxPlayed && t >= 0.75) {
          this.hideCloseSfxPlayed = true;
          this.audio.playLockerDoor(false);
        }
      }

      this.currentEyeHeight = THREE.MathUtils.damp(this.currentEyeHeight, PLAYER_STAND_EYE, 10, safeDt);
      this.syncCamera(0);
      if (t >= 1) {
        this.hidingPhase = 'none';
        this.isHiding = false;
        this.activeLocker = null;
      }
      const info = this.getZoneInfo();
      return {
        floor: info.floor,
        zoneName: info.name,
        promptText: null,
        interactKind: 'none',
        statusBanner: this.statusBanner,
        escaped: false,
      };
    }

    if (this.hidingPhase === 'hidden' && this.activeLocker) {
      this.currentSpeed = 0;
      this.isSprinting = false;
      // Keep peek yaw/pitch cleanly clamped inside locker without clipping walls or doors
      let diff = ((this.yaw - this.activeLocker.hideYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      const clampedDiff = THREE.MathUtils.clamp(diff, -0.48, 0.48);
      this.yaw = this.activeLocker.hideYaw + clampedDiff;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -0.34, 0.34);
      this.currentEyeHeight = THREE.MathUtils.damp(this.currentEyeHeight, PLAYER_STAND_EYE - 0.06, 10, safeDt);
      if (Math.abs(this.camera.fov - 72) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 72, 8, safeDt);
        this.camera.updateProjectionMatrix();
      }
      this.syncCamera(0);
      const info = this.getZoneInfo();
      return {
        floor: info.floor,
        zoneName: info.name,
        promptText: 'Press E to Exit',
        interactKind: 'exit_locker',
        statusBanner: this.statusBanner,
        escaped: false,
      };
    }

    if (this.hidingPhase === 'hidden' && this.activeHideSpot) {
      this.currentSpeed = 0;
      this.isSprinting = false;
      this.isCrouching = true;
      let diff = ((this.yaw - this.activeHideSpot.hideYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      const clampedDiff = THREE.MathUtils.clamp(diff, -1.05, 1.05);
      this.yaw = this.activeHideSpot.hideYaw + clampedDiff;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -0.42, 0.42);
      this.currentEyeHeight = THREE.MathUtils.damp(this.currentEyeHeight, PLAYER_CROUCH_EYE - 0.14, 10, safeDt);
      if (Math.abs(this.camera.fov - 72) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 72, 8, safeDt);
        this.camera.updateProjectionMatrix();
      }
      this.syncCamera(0);
      const info = this.getZoneInfo();
      return {
        floor: info.floor,
        zoneName: info.name,
        promptText: 'Press E · Leave Hiding Spot',
        interactKind: 'exit_locker',
        statusBanner: this.statusBanner,
        escaped: false,
      };
    }

    // Movement input vector
    let inputX = 0;
    let inputZ = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputZ += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputZ -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputX += 1;

    inputX += this.touchInput.moveX;
    inputZ += this.touchInput.moveY;

    const inputMag = Math.hypot(inputX, inputZ);
    if (inputMag > 1) {
      inputX /= inputMag;
      inputZ /= inputMag;
    }

    const sprintKey =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchInput.sprint;
    const wantsSprint = sprintKey && !this.isCrouching && inputMag > 0.25;

    this.isSprinting = wantsSprint;
    const baseSpeed = this.isCrouching ? 2.25 : wantsSprint ? 7.45 : 4.45;
    const injuryScale = this.injurySystem ? Math.max(0.7, this.injurySystem.state.speedScale) : 1.0;
    const targetSpeed = baseSpeed * this.trapMoveScale * injuryScale;
    const targetFov = wantsSprint ? 77.5 : this.isCrouching ? 69 : 72;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, safeDt);
      this.camera.updateProjectionMatrix();
    }
    _fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    _right.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw));

    _move.set(0, 0, 0).addScaledVector(_fwd, inputZ).addScaledVector(_right, inputX);
    if (_move.lengthSq() > 1) _move.normalize();

    const targetVx = _move.x * targetSpeed;
    const targetVz = _move.z * targetSpeed;
    this.velocity.x = THREE.MathUtils.damp(this.velocity.x, targetVx, 14, safeDt);
    this.velocity.z = THREE.MathUtils.damp(this.velocity.z, targetVz, 14, safeDt);

    this.currentSpeed = Math.hypot(this.velocity.x, this.velocity.z);

    // Coyote time & buffered jump
    if (this.grounded) {
      this.coyoteTimer = 0.12;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - safeDt);
    }
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - safeDt);
      if (this.coyoteTimer > 0) {
        this.velocity.y = 5.4;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.isCrouching = false;
        this.emitNoise(this.position, 12);
      }
    }

    // Gravity
    this.velocity.y -= 16.5 * safeDt;

    // Horizontal move & AABB sliding collision
    const nextX = this.position.x + this.velocity.x * safeDt;
    if (!this.collidesAt(nextX, this.position.y, this.position.z)) {
      this.position.x = nextX;
    } else {
      this.velocity.x = 0;
    }

    const nextZ = this.position.z + this.velocity.z * safeDt;
    if (!this.collidesAt(this.position.x, this.position.y, nextZ)) {
      this.position.z = nextZ;
    } else {
      this.velocity.z = 0;
    }

    // Vertical resolution (floors + stair ramps with crisp downward stair snapping)
    const wasGrounded = this.grounded;
    const supportY = this.getSupportHeight(this.position.x, this.position.y, this.position.z);
    this.position.y += this.velocity.y * safeDt;
    if (this.position.y <= supportY) {
      this.position.y = supportY;
      this.velocity.y = 0;
      this.grounded = true;
    } else if (wasGrounded && this.velocity.y <= 0 && this.position.y - supportY <= 0.48) {
      // Snap smoothly down stair inclines so sprinting/walking downstairs never floats or bounces
      this.position.y = supportY;
      this.velocity.y = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    // Physical standoff against living snake skull, snout, and anterior neck so camera never clips inside head mesh
    if (this.snakeAI.state !== 'swallow' && !this.isHiding) {
      this.resolveSnakePushback();
    }

    // Bounds inside expanded 140m x 100m campus grounds (+ Basement depth safety floor)
    this.position.x = THREE.MathUtils.clamp(this.position.x, -69.2, 69.2);
    this.position.z = THREE.MathUtils.clamp(this.position.z, -49.2, 52.0);
    if (this.position.y < BASEMENT_Y - 0.5) {
      this.position.y = BASEMENT_Y;
      this.velocity.y = 0;
      this.grounded = true;
    }

    // Smooth crouch eye height & stride head-bob + footsteps + noise emission
    const targetEye = this.isCrouching ? PLAYER_CROUCH_EYE : PLAYER_STAND_EYE;
    this.currentEyeHeight = THREE.MathUtils.damp(this.currentEyeHeight, targetEye, 11, safeDt);

    let bobOffset = 0;
    if (this.grounded && this.currentSpeed > 0.45) {
      const strideRate = wantsSprint ? 13.5 : this.isCrouching ? 6.2 : 9.2;
      this.headBobPhase += safeDt * strideRate;
      bobOffset = Math.sin(this.headBobPhase) * (wantsSprint ? 0.065 : 0.036);

      this.footstepAccum += this.currentSpeed * safeDt;
      const stepDist = wantsSprint ? 2.1 : 1.75;
      if (this.footstepAccum >= stepDist) {
        this.footstepAccum = 0;
        this.audio.playFootstep(wantsSprint, this.isCrouching);
        let noiseRad = wantsSprint ? 25 : this.isCrouching ? 2.5 : 9.5;
        const surf = this.surfaceHazards?.getSurfaceAt(this.position, wantsSprint, this.isCrouching);
        if (surf && surf.kind !== 'normal') {
          this.audio.playSurfaceStep(surf.kind, this.position, wantsSprint, this.isCrouching);
          if (surf.noiseRadius > noiseRad) {
            noiseRad = surf.noiseRadius;
          }
        }
        this.emitNoise(this.position, noiseRad);
        if (noiseRad >= 15) {
          this.lastLoudNoiseAt = this.simElapsed;
        }
      }
    }

    // Auto-check escape if player walked out through open exit gate
    const escaped = this.position.z > 50.2 && this.keycardsCollected >= this.keycards.length;

    this.syncCamera(bobOffset);

    const promptInfo = this.findNearestPrompt();
    const info = this.getZoneInfo();
    if (info.name) {
      this.discoveredZones.add(info.name);
    }

    return {
      floor: info.floor,
      zoneName: info.name,
      promptText: promptInfo.text,
      interactKind: promptInfo.kind,
      statusBanner: this.statusBanner,
      escaped,
    };
  }

  private syncCamera(bobOffset: number): void {
    const limp = this.injurySystem?.state.limpIntensity ?? 0;
    const limpRoll =
      limp > 0.05 && this.currentSpeed > 0.45
        ? Math.sin(this.headBobPhase * 0.5) * 0.032 * limp
        : 0;
    this.camera.position.set(
      this.position.x,
      this.position.y + this.currentEyeHeight + bobOffset,
      this.position.z
    );
    _camEuler.set(this.pitch, this.yaw + Math.PI, limpRoll, 'YXZ');
    this.camera.quaternion.setFromEuler(_camEuler);

    // Aim flashlight slightly offset like a handheld torch (zero heap allocations)
    _camDir.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    _camSide.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    this.flashlight.position
      .copy(this.camera.position)
      .addScaledVector(_camSide, 0.16);
    this.flashlight.position.y -= 0.1;
    this.flashlightTarget.position.copy(this.camera.position).addScaledVector(_camDir, 10);
  }

  private collidesAt(x: number, y: number, z: number): boolean {
    const r = PLAYER_RADIUS;
    const minY = y + 0.35; // Allows stepping smoothly onto stair treads
    const maxY = y + (this.isCrouching ? 1.15 : 1.82);

    const floorKey: FloorId = y < -0.5 ? 0 : y >= 7.5 ? 3 : y >= 2.5 ? 2 : 1;
    const list = this.collidersByFloor.get(floorKey) ?? this.colliders;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c.active) continue;
      // Allow stepping cleanly from stair top onto upper floor slab without hitting its vertical lip
      if (c.tag === 'floor' && c.maxY - y <= 0.62) continue;
      if (
        x + r > c.minX &&
        x - r < c.maxX &&
        z + r > c.minZ &&
        z - r < c.maxZ &&
        maxY > c.minY &&
        minY < c.maxY
      ) {
        return true;
      }
    }
    return false;
  }

  private resolveSnakePushback(): void {
    const sy = this.snakeAI.position.y;
    const dy = this.position.y - sy;
    if (dy < -1.85 || dy > 2.45) return;

    const sx = this.snakeAI.position.x;
    const sz = this.snakeAI.position.z;
    const dxQuick = this.position.x - sx;
    const dzQuick = this.position.z - sz;
    if (dxQuick * dxQuick + dzQuick * dzQuick > 14.5) return;

    const fx = Math.sin(this.snakeAI.yaw);
    const fz = Math.cos(this.snakeAI.yaw);

    // Protruding snout, mid-jaw/eye skull, occiput, and anterior neck guard circles
    for (let i = 0; i < PUSHBACK_ZONES.length; i++) {
      const fwdOff = PUSHBACK_ZONES[i][0];
      const minRad = PUSHBACK_ZONES[i][1];
      const cx = sx + fx * fwdOff;
      const cz = sz + fz * fwdOff;
      const rx = this.position.x - cx;
      const rz = this.position.z - cz;
      const distSq = rx * rx + rz * rz;
      if (distSq >= minRad * minRad) continue;

      const dist = Math.sqrt(distSq);
      let nx = dist > 1e-4 ? rx / dist : fx;
      let nz = dist > 1e-4 ? rz / dist : fz;
      if (dist <= 1e-4 && fwdOff < 0) {
        nx = -fz;
        nz = fx;
      }
      const targetX = cx + nx * minRad;
      const targetZ = cz + nz * minRad;

      if (!this.collidesAt(targetX, this.position.y, targetZ)) {
        this.position.x = targetX;
        this.position.z = targetZ;
      } else if (!this.collidesAt(targetX, this.position.y, this.position.z)) {
        this.position.x = targetX;
      } else if (!this.collidesAt(this.position.x, this.position.y, targetZ)) {
        this.position.z = targetZ;
      }
    }
  }

  public addNoiseListener(listener: (origin: THREE.Vector3, radius: number) => void): void {
    this.noiseListeners.push(listener);
  }

  public emitNoise(origin: THREE.Vector3, radius: number): void {
    this.snakeAI.notifyNoise(origin, radius);
    for (let i = 0; i < this.noiseListeners.length; i++) {
      this.noiseListeners[i](origin, radius);
    }
  }

  private getSupportHeight(x: number, y: number, z: number): number {
    let bestY = -12;

    // Check moving elevator cabin floor deck (bridge landing threshold sill whenever docked & doors not shut)
    const nearestFloorY = Math.round(this.elevator.cabinY / FLOOR_HEIGHT) * FLOOR_HEIGHT;
    const isDockedAtFloor =
      this.elevator.phase !== 'moving' &&
      Math.abs(this.elevator.cabinY - nearestFloorY) < 0.14;
    const cabDockMaxZ =
      isDockedAtFloor && this.elevator.doorOpenRatio > 0.15
        ? ELEVATOR_SHAFT.frontZ + 0.14
        : ELEVATOR_SHAFT.cabinMaxZ;
    if (
      x >= ELEVATOR_SHAFT.cabinMinX &&
      x <= ELEVATOR_SHAFT.cabinMaxX &&
      z >= ELEVATOR_SHAFT.cabinMinZ &&
      z <= cabDockMaxZ &&
      y >= this.elevator.cabinY - 0.5 &&
      y <= this.elevator.cabinY + 1.35 &&
      this.elevator.cabinY > bestY
    ) {
      bestY = this.elevator.cabinY;
    }

    // Check Stair Ramps (with slight longitudinal seam overlap for smooth landing transitions)
    for (const st of this.stairs) {
      if (x >= st.minX && x <= st.maxX && z >= st.minZ - 0.18 && z <= st.maxZ + 0.18) {
        const t =
          st.axis === 'z-'
            ? (st.maxZ - z) / (st.maxZ - st.minZ)
            : (z - st.minZ) / (st.maxZ - st.minZ);
        const stairY = THREE.MathUtils.lerp(st.bottomY, st.topY, THREE.MathUtils.clamp(t, 0, 1));
        if (y >= stairY - 1.3 && y <= stairY + 1.25 && stairY > bestY) {
          bestY = stairY;
        }
      }
    }

    // Check Upper Floor Slabs
    for (const c of this.colliders) {
      if (c.tag !== 'floor') continue;
      if (x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ) {
        if (y >= c.maxY - 0.65 && c.maxY > bestY) {
          bestY = c.maxY;
        }
      }
    }

    return bestY;
  }

  private lerpAngle(a: number, b: number, t: number): number {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * THREE.MathUtils.clamp(t, 0, 1);
  }

  private isOnLockerFrontSide(eye: THREE.Vector3, locker: LockerInteractable): boolean {
    if (Math.abs(eye.y - locker.center.y) > 1.8) return false;
    const fx = locker.approachPos.x - locker.center.x;
    const fz = locker.approachPos.z - locker.center.z;
    const px = eye.x - locker.center.x;
    const pz = eye.z - locker.center.z;
    return fx * px + fz * pz > 0.35;
  }

  private findNearestPrompt(): { text: string | null; kind: InteractActionKind } {
    const eye = this.getEyePosition();

    for (const kc of this.keycards) {
      if (!kc.collected && Math.abs(eye.y - kc.position.y) < 1.8 && eye.distanceTo(kc.position) < 2.6) {
        const lockedBy = this.puzzleSystem?.isKeycardLockedByPuzzle(kc.id) ?? null;
        if (lockedBy) {
          _promptScratch.text = `Security Seal Active — Solve ${lockedBy.title} First`;
          _promptScratch.kind = 'door_locked';
          return _promptScratch;
        }
        _promptScratch.text = `Press E · Pick up ${kc.label}`;
        _promptScratch.kind = 'keycard';
        return _promptScratch;
      }
    }
    if (this.puzzleSystem) {
      for (const fk of this.puzzleSystem.fakeKeycards) {
        if (!fk.triggered && Math.abs(eye.y - fk.position.y) < 1.8 && eye.distanceTo(fk.position) < 2.6) {
          _promptScratch.text = `Press E · Pick up ${fk.label}`;
          _promptScratch.kind = 'fake_keycard';
          return _promptScratch;
        }
      }
      for (const note of this.puzzleSystem.clueNotes) {
        if (Math.abs(eye.y - note.position.y) < 1.8 && eye.distanceTo(note.position) < 2.65) {
          _promptScratch.text = note.collected
            ? `Press E · Re-read ${note.title}`
            : `Press E · Read ${note.title}`;
          _promptScratch.kind = 'clue_note';
          return _promptScratch;
        }
      }
      for (const term of this.puzzleSystem.terminals) {
        if (Math.abs(eye.y - (term.position.y + 1.0)) < 2.0 && eye.distanceTo(term.position) < 2.75) {
          _promptScratch.text = term.solved
            ? `${term.title} (Override Active)`
            : `Press E · Access ${term.title}`;
          _promptScratch.kind = 'puzzle_terminal';
          return _promptScratch;
        }
      }
    }
    if (this.psychCollectibles) {
      for (const ck of this.psychCollectibles.cursedKeys) {
        if (!ck.collected && ck.mesh.visible && Math.abs(eye.y - ck.position.y) < 1.9 && eye.distanceTo(ck.position) < 2.65) {
          _promptScratch.text = `Press E · Take ${ck.label}`;
          _promptScratch.kind = 'cursed_key';
          return _promptScratch;
        }
      }
      const ph = this.psychCollectibles.phonePickup;
      if (!ph.collected && Math.abs(eye.y - ph.position.y) < 1.9 && eye.distanceTo(ph.position) < 2.6) {
        _promptScratch.text = 'Press E · Pick up Old Mobile Phone';
        _promptScratch.kind = 'phone';
        return _promptScratch;
      }
      for (const bat of this.psychCollectibles.batteries) {
        if (!bat.collected && Math.abs(eye.y - bat.position.y) < 1.9 && eye.distanceTo(bat.position) < 2.55) {
          _promptScratch.text = 'Press E · Pick up Battery Cell';
          _promptScratch.kind = 'battery';
          return _promptScratch;
        }
      }
    }
    if (this.endlessCorridorSystem?.active && this.endlessCorridorSystem.exitClueAvailable) {
      if (
        Math.abs(eye.y - (this.endlessCorridorSystem.exitCluePos.y + 1.0)) < 2.2 &&
        eye.distanceTo(this.endlessCorridorSystem.exitCluePos) < 2.85
      ) {
        _promptScratch.text = 'Press E · Shatter Corridor Illusion';
        _promptScratch.kind = 'endless_clue';
        return _promptScratch;
      }
    }
    if (this.injurySystem) {
      for (const kit of this.injurySystem.medkits) {
        if (!kit.collected && Math.abs(eye.y - kit.position.y) < 1.9 && eye.distanceTo(kit.position) < 2.65) {
          _promptScratch.text = 'Press E · Pick up First-Aid Kit';
          _promptScratch.kind = 'medkit';
          return _promptScratch;
        }
      }
    }
    if (this.loreSystem) {
      for (const doc of this.loreSystem.docs) {
        if (Math.abs(eye.y - doc.position.y) < 1.9 && eye.distanceTo(doc.position) < 2.65) {
          _promptScratch.text = doc.entry.collected
            ? `Press E · Re-read ${doc.entry.title}`
            : `Press E · Read ${doc.entry.title}`;
          _promptScratch.kind = 'lore_doc';
          return _promptScratch;
        }
      }
    }
    if (this.cabinetsSystem) {
      this.camera.getWorldDirection(_camDir);
      const cabPrompt = this.cabinetsSystem.findTargetCabinet(eye, _camDir);
      if (cabPrompt) {
        _promptScratch.text = cabPrompt.promptText;
        _promptScratch.kind = cabPrompt.kind;
        return _promptScratch;
      }
    }
    if (this.drawersSystem) {
      this.camera.getWorldDirection(_camDir);
      const drawerPrompt = this.drawersSystem.findTargetDrawer(eye, _camDir);
      if (drawerPrompt) {
        _promptScratch.text = drawerPrompt.promptText;
        _promptScratch.kind = drawerPrompt.kind;
        return _promptScratch;
      }
    }
    if (
      this.cctvConsolePos &&
      Math.abs(eye.y - this.cctvConsolePos.y) < 2.1 &&
      eye.distanceTo(this.cctvConsolePos) < 2.95
    ) {
      _promptScratch.text = 'Press E · Access CCTV Security Terminal';
      _promptScratch.kind = 'cctv_console';
      return _promptScratch;
    }
    const elevPrompt = this.elevator.getNearbyInteract(eye, this.position);
    if (elevPrompt) {
      _promptScratch.text = elevPrompt.promptText;
      _promptScratch.kind = elevPrompt.kind;
      return _promptScratch;
    }
    for (const locker of this.lockers) {
      if (this.isOnLockerFrontSide(eye, locker) && eye.distanceTo(locker.center) < 2.75) {
        _promptScratch.text = 'Press E to Hide';
        _promptScratch.kind = 'hide';
        return _promptScratch;
      }
    }
    for (const spot of this.hideSpots) {
      if (Math.abs(eye.y - (spot.center.y + 1.0)) < 2.0 && eye.distanceTo(spot.center) < 2.55) {
        _promptScratch.text =
          spot.kind === 'desk' ? 'Press E · Hide Under Desk' : 'Press E · Hide in Alcove';
        _promptScratch.kind = 'hide_spot';
        return _promptScratch;
      }
    }
    for (const door of this.doors) {
      if (Math.abs(eye.y - door.center.y) < 2.0 && eye.distanceTo(door.center) < 3.2) {
        if (door.isExitDoor) {
          _promptScratch.text =
            this.keycardsCollected >= this.keycards.length
              ? 'Press E · Unlock Main Exit & Escape'
              : `Main Exit Locked (${this.keycardsCollected}/${this.keycards.length} Keycards)`;
          _promptScratch.kind = this.keycardsCollected >= this.keycards.length ? 'door' : 'exit_locked';
          return _promptScratch;
        }
        const puzzleLock = this.puzzleSystem?.isDoorLockedByPuzzle(door.id) ?? null;
        if (puzzleLock) {
          _promptScratch.text = `Sealed — Solve ${puzzleLock.title} First`;
          _promptScratch.kind = 'door_locked';
          return _promptScratch;
        }
        if ((door.lockedUntil ?? 0) > this.simElapsed) {
          const secs = Math.max(1, Math.ceil((door.lockedUntil ?? 0) - this.simElapsed));
          _promptScratch.text = `Locked (${secs}s) · Find Another Route`;
          _promptScratch.kind = 'door_locked';
          return _promptScratch;
        }
        _promptScratch.text = `Press E · ${door.isOpen ? 'Close' : 'Open'} ${door.label}`;
        _promptScratch.kind = 'door';
        return _promptScratch;
      }
    }
    _promptScratch.text = null;
    _promptScratch.kind = 'none';
    return _promptScratch;
  }

  private getZoneInfo(): { floor: FloorId; name: string } {
    const floor: FloorId =
      this.position.y < -2.2 ? 0 : this.position.y >= 8.5 ? 3 : this.position.y >= 3.8 ? 2 : 1;
    _zoneScratch.floor = floor;
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      if (
        z.floor === floor &&
        this.position.x >= z.minX &&
        this.position.x <= z.maxX &&
        this.position.z >= z.minZ &&
        this.position.z <= z.maxZ
      ) {
        _zoneScratch.name = z.name;
        return _zoneScratch;
      }
    }
    _zoneScratch.name = floor === 0 ? 'Secret Basement Corridor' : `${floor}F Corridor`;
    return _zoneScratch;
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.isPlayingCheck()) return;
    this.keys.add(e.code);

    if (e.code === 'Space') {
      e.preventDefault();
      this.triggerJump();
    } else if (e.code === 'KeyC' || e.code === 'ControlLeft') {
      this.toggleCrouch();
    } else if (e.code === 'KeyF') {
      this.toggleFlashlight();
    } else if (e.code === 'KeyE') {
      this.triggerInteract();
    } else if (
      this.hidingPhase === 'none' &&
      this.elevator.isPlayerOnCabinFloor(this.position.x, this.position.y, this.position.z)
    ) {
      if (e.code === 'Digit1' || e.code === 'Numpad1') {
        this.elevator.selectFloor(1);
        return;
      } else if (e.code === 'Digit2' || e.code === 'Numpad2') {
        this.elevator.selectFloor(2);
        return;
      } else if (e.code === 'Digit3' || e.code === 'Numpad3') {
        this.elevator.selectFloor(3);
        return;
      }
    }

    if (e.code === 'KeyR') {
      this.reloadBattery();
    } else if (e.code === 'KeyH') {
      this.onUseMedkitCallback?.();
    } else if (e.code === 'KeyT') {
      if (this.hasPhoneCheck?.()) {
        this.onPhoneTrigger?.();
      }
    } else if (e.code === 'KeyP') {
      if (this.hasPhoneCheck?.()) {
        this.onPhoneTrigger?.();
      } else {
        this.onPauseTrigger();
      }
    } else if (e.code === 'KeyM') {
      this.onMapTrigger();
    } else if (e.code === 'KeyJ') {
      this.onClueLogTrigger?.();
    }
  };

  public getZoneInfoPublic(): { floor: FloorId; name: string } {
    return this.getZoneInfo();
  }

  public getDiscoveredZones(): string[] {
    return Array.from(this.discoveredZones);
  }

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onBlur = () => {
    this.keys.clear();
    this.draggingLook = false;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.isPlayingCheck()) return;
    if (document.pointerLockElement === this.domElement) {
      this.yaw -= e.movementX * 0.0022;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.0022, -1.35, 1.35);
    } else if (this.draggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.yaw -= dx * 0.004;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.004, -1.35, 1.35);
    }
  };

  private onMouseDown = (e: MouseEvent) => {
    if (!this.isPlayingCheck()) return;
    if (e.target !== this.domElement) return;
    this.audio.init();
    this.draggingLook = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    if (document.pointerLockElement !== this.domElement && this.domElement.requestPointerLock) {
      try {
        const promise = this.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
        if (promise && typeof promise.catch === 'function') {
          promise.catch(() => {
            // Pointer lock may be declined in sandboxed iframes; drag-to-look remains active!
          });
        }
      } catch {
        // Fallback drag-to-look remains active
      }
    }
  };

  private onMouseUp = () => {
    this.draggingLook = false;
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.domElement;
    if (!this.pointerLocked && this.isPlayingCheck()) {
      // Do not force pause immediately if iframe rejects pointer lock; user can press Esc/Pause button
    }
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
  }
}

export { FLOOR_HEIGHT };
