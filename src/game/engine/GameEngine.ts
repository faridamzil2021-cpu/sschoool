import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { HorrorAudio } from '../audio/horrorAudio';
import { createMaterialLibrary, MaterialLibrary } from '../materials/materialLibrary';
import { createProceduralTextures, ProceduralTextureSet } from '../materials/textures';
import { PlayerCharacterModel } from '../player/playerAvatar';
import { PlayerController } from '../player/playerController';
import { buildSchoolWorld, BuiltSchool } from '../school/schoolBuilder';
import { buildSchoolBlueprint, SchoolBlueprint } from '../school/schoolLayout';
import { HallwayTrapSystem } from '../school/hallwayTraps';
import {
  ChangingWallMessagesSystem,
  CursedKeyInteractable,
  HauntedMirrorSystem,
  MysteriousPhoneController,
  PsychCollectiblesSystem,
} from '../school/psychologicalProps';
import { PuzzleSystem, PuzzleTerminalInteractable } from '../school/puzzleSystem';
import { CeilingCollapseSystem, ChangingCorridorsSystem } from '../school/schoolAnomalies';
import { SurfaceHazardSystem } from '../school/surfaceHazards';
import { SnakeAIController } from '../snake/snakeAI';
import { GiantSnakeModel } from '../snake/snakeModel';
import {
  CaptureDeathVariant,
  FakeKeycardInteractable,
  GamePhase,
  GraphicsQuality,
  HideSpotInteractable,
  HudSnapshot,
  InteractActionKind,
  ProtectedKeyRoom,
} from '../types';
import { HauntedDollSystem } from './HauntedDoll';
import { HorrorDirector } from './HorrorDirector';
import { ShadowWatcher } from './ShadowWatcher';
import { SnakeCaptureCinematic } from './SnakeCaptureCinematic';
import { WatchingShadowSystem } from './WatchingShadow';

const BEST_TIME_KEY = 'snake_school_best_escape_s';
const QUALITY_STORAGE_KEY = 'snake_school_quality_v1';

export function readSavedQuality(fallback: GraphicsQuality): GraphicsQuality {
  try {
    const raw = window.localStorage.getItem(QUALITY_STORAGE_KEY);
    if (raw === 'low' || raw === 'medium' || raw === 'high') {
      return raw;
    }
  } catch {
    // Ignore storage access errors
  }
  return fallback;
}

export function saveQuality(q: GraphicsQuality): void {
  try {
    window.localStorage.setItem(QUALITY_STORAGE_KEY, q);
  } catch {
    // Ignore storage access errors
  }
}

function readBestTime(): number | null {
  try {
    const raw = window.localStorage.getItem(BEST_TIME_KEY);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
  } catch {
    return null;
  }
}

function saveBestTime(seconds: number): number {
  const clean = Math.max(1, Math.floor(seconds));
  try {
    const prev = readBestTime();
    if (prev === null || clean < prev) {
      window.localStorage.setItem(BEST_TIME_KEY, String(clean));
      return clean;
    }
    return prev;
  } catch {
    return clean;
  }
}

const _eyePos = new THREE.Vector3();
const _camForwardVec = new THREE.Vector3();
const _camRightVec = new THREE.Vector3();
const _toSnakeVec = new THREE.Vector3();
const _titleDummyPos = new THREE.Vector3(999, 999, 999);

function detectSoftwareGl(): boolean {
  const probeCanvas = document.createElement('canvas');
  const gl = probeCanvas.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param) || '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

export class GameEngine {
  public readonly isSoftwareGl: boolean;
  public readonly audio = new HorrorAudio();

  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private captureCinematic: SnakeCaptureCinematic | null = null;
  private textures: ProceduralTextureSet | null = null;
  private materials: MaterialLibrary | null = null;
  private blueprint: SchoolBlueprint | null = null;
  private school: BuiltSchool | null = null;
  private snakeModel: GiantSnakeModel | null = null;
  private snakeAI: SnakeAIController | null = null;
  private player: PlayerController | null = null;
  private playerAvatar: PlayerCharacterModel | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private shadowWatcher: ShadowWatcher | null = null;
  private horrorDirector = new HorrorDirector();
  private surfaceHazards: SurfaceHazardSystem | null = null;
  private puzzleSystem: PuzzleSystem | null = null;
  private hallwayTraps: HallwayTrapSystem | null = null;
  private hauntedDoll: HauntedDollSystem | null = null;
  private watchingShadow: WatchingShadowSystem | null = null;
  private hauntedMirrors: HauntedMirrorSystem | null = null;
  private changingWallMessages: ChangingWallMessagesSystem | null = null;
  private psychCollectibles: PsychCollectiblesSystem | null = null;
  private phoneController = new MysteriousPhoneController();
  private changingCorridors: ChangingCorridorsSystem | null = null;
  private ceilingCollapses: CeilingCollapseSystem | null = null;
  private cursedKeysCollected = 0;
  private lastDeathVariant: CaptureDeathVariant | null = null;
  private hideSpots: HideSpotInteractable[] = [];
  private fogMistGroup: THREE.Group | null = null;
  private fogMistMeshes: THREE.Mesh[] = [];
  private fogMistMat: THREE.MeshBasicMaterial | null = null;
  private fogMistGeo: THREE.PlaneGeometry | null = null;
  private fogMistTex: THREE.CanvasTexture | null = null;
  private activePuzzle: PuzzleTerminalInteractable | null = null;
  private difficultyLevel = 0.15;
  private currentFogIntensity = 0;
  private trapStunProgress = 0;
  private baseFogDensity = 0.0175;

  private phase: GamePhase = 'loading';
  private loadingProgress = 0;
  private loadingStage = 'Initializing renderer…';
  private isEntering = false;
  private ready = false;

  private quality: GraphicsQuality;
  private baseEnvIntensity = 0.20;
  private isApplyingQuality = false;
  private qualityApplySeq = 0;
  private touchMode: boolean;
  private elapsed = 0;
  private runTime = 0;
  private lastTimestamp = 0;
  private frameId = 0;
  private disposed = false;
  private lastHudPush = 0;
  private contextLost = false;
  private progressionTier: 0 | 1 | 2 | 3 = 0;
  private triggeredProgressionTiers = new Set<number>();
  private escapeCountdownRemaining: number | null = null;
  private readonly escapeCountdownMax = 65;
  private showcaseMode:
    | 'front'
    | 'face'
    | 'side'
    | 'full'
    | 'school'
    | 'corridor'
    | 'player_stairs'
    | 'snake_stairs'
    | null = null;

  private bestEscapeSeconds: number | null = readBestTime();
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onContextIssue: (lost: boolean) => void;
  private onMapToggle: () => void;
  private onClueLogToggle: () => void;

  constructor(
    container: HTMLElement,
    initialQuality: GraphicsQuality,
    initialTouchMode: boolean,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onContextIssue: (lost: boolean) => void,
    onMapToggle: () => void = () => {},
    onClueLogToggle: () => void = () => {}
  ) {
    this.container = container;
    this.quality = initialQuality;
    this.touchMode = initialTouchMode;
    this.onHudUpdate = onHudUpdate;
    this.onContextIssue = onContextIssue;
    this.onMapToggle = onMapToggle;
    this.onClueLogToggle = onClueLogToggle;
    this.isSoftwareGl = detectSoftwareGl();

    // Lightweight renderer initialization only (heavy build work happens asynchronously in stages)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && initialQuality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.renderer.setPixelRatio(this.computePixelRatio());
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && initialQuality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.baseEnvIntensity =
      initialQuality === 'low' ? 0.16 : initialQuality === 'medium' ? 0.20 : 0.24;

    // Deep nocturnal horror atmosphere & oppressive depth fog (keeps doors, stairs & lockers readable)
    this.baseFogDensity =
      initialQuality === 'low' ? 0.021 : initialQuality === 'medium' ? 0.0175 : 0.0155;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x03050a);
    this.scene.fog = new THREE.FogExp2(0x04070c, this.baseFogDensity);

    const aspect =
      (container.clientWidth || window.innerWidth) /
      Math.max(1, container.clientHeight || window.innerHeight);
    const farDist = initialQuality === 'low' ? 110 : initialQuality === 'medium' ? 130 : 145;
    this.camera = new THREE.PerspectiveCamera(72, aspect, 0.07, farDist);
    this.captureCinematic = new SnakeCaptureCinematic(
      this.scene,
      aspect,
      farDist,
      initialQuality,
      this.isSoftwareGl
    );

    this.bindEvents();
    this.pushHud(true);
    void this.initializeAsync();
  }

  private async initializeAsync(): Promise<void> {
    try {
      this.setLoadStage(12, 'Preparing studio environment reflections…');
      await yieldToBrowser();
      if (this.disposed) return;

      const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      this.envRT = pmremGenerator.fromScene(roomEnv, 0.04);
      this.scene.environment = this.envRT.texture;
      this.scene.environmentIntensity = this.baseEnvIntensity;
      roomEnv.dispose();
      pmremGenerator.dispose();

      this.setLoadStage(34, 'Generating school & creature textures…');
      await yieldToBrowser();
      if (this.disposed) return;

      const capAniso = this.quality === 'low' ? 2 : this.quality === 'medium' ? 4 : 8;
      const maxAniso = Math.min(capAniso, this.renderer.capabilities.getMaxAnisotropy());
      this.textures = createProceduralTextures(maxAniso, this.quality === 'high');
      this.materials = createMaterialLibrary(this.textures, this.isSoftwareGl);

      this.setLoadStage(58, 'Building 3-story 140m horror school, elevator & navmesh…');
      await yieldToBrowser();
      if (this.disposed) return;

      this.blueprint = buildSchoolBlueprint();
      this.school = buildSchoolWorld(
        this.blueprint,
        this.materials,
        this.quality,
        this.isSoftwareGl,
        this.audio,
        (pos, radius) => {
          this.snakeAI?.notifyNoise(pos, radius);
        }
      );
      this.scene.add(this.school.root);

      this.setLoadStage(78, 'Assembling giant serpent & 3-floor hunting AI…');
      await yieldToBrowser();
      if (this.disposed) return;

      this.snakeModel = new GiantSnakeModel(this.materials, this.quality, this.isSoftwareGl);
      this.scene.add(this.snakeModel.root);

      this.snakeAI = new SnakeAIController(
        this.blueprint.navNodes,
        this.school.colliders,
        this.school.collidersByFloor,
        this.blueprint.stairs,
        this.school.doors,
        this.snakeModel,
        this.audio,
        this.school.lockers
      );

      const key1Room: ProtectedKeyRoom = {
        floor: 1,
        roomNodeId: 'f1_gym',
        minX: -50,
        maxX: -21,
        minZ: -50,
        maxZ: -20.5,
        doorPoints: [
          { x: -35.5, z: -20.5 },
          { x: -21, z: -35.25 },
        ],
        isCollected: () =>
          this.school?.keycards.find((k) => k.floor === 1)?.collected ?? false,
      };
      const key2Room: ProtectedKeyRoom = {
        floor: 2,
        roomNodeId: 'f2_bio',
        minX: -50,
        maxX: -21,
        minZ: 20.5,
        maxZ: 50,
        doorPoints: [
          { x: -35.5, z: 20.5 },
          { x: -21, z: 35.25 },
          { x: -50, z: 35.25 },
        ],
        isCollected: () =>
          this.school?.keycards.find((k) => k.floor === 2)?.collected ?? false,
      };
      const key3Room: ProtectedKeyRoom = {
        floor: 3,
        roomNodeId: 'f3_arch',
        minX: 21,
        maxX: 50,
        minZ: -50,
        maxZ: -20.5,
        doorPoints: [
          { x: 35.5, z: -20.5 },
          { x: 21, z: -35.25 },
          { x: 50, z: -35.25 },
        ],
        isCollected: () =>
          this.school?.keycards.find((k) => k.floor === 3)?.collected ?? false,
      };
      this.snakeAI.setKeyRoomsProtection([key1Room, key2Room, key3Room]);

      this.player = new PlayerController(
        this.camera,
        this.scene,
        this.renderer.domElement,
        this.school.colliders,
        this.school.collidersByFloor,
        this.blueprint.stairs,
        this.school.doors,
        this.school.lockers,
        this.school.keycards,
        this.school.elevator,
        this.blueprint.zones,
        this.audio,
        this.snakeAI,
        () =>
          this.phase === 'playing' &&
          this.activePuzzle === null &&
          !this.phoneController.phoneOpen &&
          !(this.captureCinematic?.isActive() ?? false) &&
          this.snakeAI !== null &&
          this.snakeAI.state !== 'swallow',
        () => this.pauseGame(),
        () => this.onMapToggle(),
        (collectedCount, playerPos, floor) =>
          this.handleKeycardProgression(collectedCount, playerPos, floor),
        () => this.handleEscaped()
      );

      // Extreme Horror Update modules: Surface Hazards, Fake Keys & Puzzles, Hallway Traps, Haunted Doll, Hide Spots & Mist Planes
      this.surfaceHazards = new SurfaceHazardSystem();
      this.scene.add(this.surfaceHazards.root);

      this.puzzleSystem = new PuzzleSystem();
      this.scene.add(this.puzzleSystem.root);

      this.hallwayTraps = new HallwayTrapSystem();
      this.scene.add(this.hallwayTraps.root);

      this.hauntedDoll = new HauntedDollSystem();
      this.scene.add(this.hauntedDoll.root);

      // Extreme Psychological Horror Update modules
      this.watchingShadow = new WatchingShadowSystem();
      this.scene.add(this.watchingShadow.root);

      this.hauntedMirrors = new HauntedMirrorSystem();
      this.scene.add(this.hauntedMirrors.root);

      this.changingWallMessages = new ChangingWallMessagesSystem();
      this.scene.add(this.changingWallMessages.root);

      this.psychCollectibles = new PsychCollectiblesSystem();
      this.scene.add(this.psychCollectibles.root);

      this.changingCorridors = new ChangingCorridorsSystem(
        this.school.colliders,
        this.school.collidersByFloor
      );
      this.scene.add(this.changingCorridors.root);

      this.ceilingCollapses = new CeilingCollapseSystem(
        this.school.colliders,
        this.school.collidersByFloor
      );
      this.scene.add(this.ceilingCollapses.root);

      this.hideSpots = this.createUnderDeskAndAlcoveHideSpots();
      this.buildCorridorFogMistPlanes();

      this.snakeAI.setHideSpots(this.hideSpots);
      this.snakeAI.setOnHiddenPlayerFound(() => {
        this.player?.forceExitHiding('THE SERPENT FOUND YOUR HIDING SPOT — RUN!');
        this.pushHud(true);
      });

      this.player.setSurfaceHazards(this.surfaceHazards);
      this.player.setHideSpots(this.hideSpots);
      this.player.setPuzzleSystem(
        this.puzzleSystem,
        (term) => this.openPuzzleTerminal(term),
        () => this.pushHud(true),
        (fk) => this.handleFakeKeyTriggered(fk)
      );
      this.player.setPsychCollectibles(this.psychCollectibles, {
        onBatteryPickup: () => this.pushHud(true),
        onPhonePickup: () => {
          this.phoneController.pickupPhone(this.elapsed, this.audio);
          this.pushHud(true);
        },
        onCursedKeyPickup: (ck) => this.handleCursedKeyPickup(ck),
        onPhoneTrigger: () => this.togglePhone(),
        hasPhoneCheck: () => this.phoneController.hasPhone,
      });
      this.player.setOnClueLogTrigger(() => this.onClueLogToggle());

      this.playerAvatar = new PlayerCharacterModel();
      this.scene.add(this.playerAvatar.root);

      this.shadowWatcher = new ShadowWatcher(this.quality === 'high' && !this.isSoftwareGl);
      this.shadowWatcher.setQuality(this.quality, this.isSoftwareGl);
      this.scene.add(this.shadowWatcher.root);

      this.setLoadStage(92, 'Pre-compiling GPU shaders…');
      await yieldToBrowser();
      if (this.disposed) return;

      if (!this.isSoftwareGl) {
        if (typeof this.renderer.compileAsync === 'function') {
          await this.renderer.compileAsync(this.scene, this.camera);
        } else {
          this.renderer.compile(this.scene, this.camera);
        }
      }
      if (this.disposed) return;

      const params = new URLSearchParams(window.location.search);
      const sc = params.get('showcase');
      if (
        sc === 'front' ||
        sc === 'face' ||
        sc === 'side' ||
        sc === 'full' ||
        sc === 'school' ||
        sc === 'corridor' ||
        sc === 'player_stairs' ||
        sc === 'snake_stairs'
      ) {
        this.showcaseMode = sc;
        this.applyShowcasePose();
        this.phase = 'playing';
      } else {
        // Render one warm-up frame before showing Title Screen
        this.camera.position.set(0, 7.2, 10.5);
        this.camera.lookAt(0, 2.2, 0);
        this.school.updateDynamicLights(this.camera.position);
        this.renderer.render(this.scene, this.camera);
        this.phase = 'title';
      }

      this.ready = true;
      this.loadingProgress = 100;
      this.loadingStage = 'Ready';
      this.pushHud(true);

      this.lastTimestamp = performance.now();
      this.scheduleNextFrame();
    } catch {
      this.loadingStage = 'Graphics initialization failed. Reload page to retry.';
      this.pushHud(true);
    }
  }

  private setLoadStage(progress: number, stage: string): void {
    this.loadingProgress = progress;
    this.loadingStage = stage;
    this.pushHud(true);
  }

  public startNewGame(): void {
    if (!this.ready || this.isEntering || !this.school || !this.player || !this.snakeAI) {
      return;
    }
    this.isEntering = true;
    void this.enterSchoolAsync();
  }

  private async enterSchoolAsync(): Promise<void> {
    if (!this.school || !this.player || !this.snakeAI) {
      this.isEntering = false;
      return;
    }

    this.phase = 'loading';
    this.setLoadStage(20, 'Initializing audio & resetting school doors…');
    await yieldToBrowser();
    if (this.disposed) return;

    this.audio.init();
    this.audio.setPausedState(false);
    this.runTime = 0;
    this.progressionTier = 0;
    this.triggeredProgressionTiers.clear();
    this.escapeCountdownRemaining = null;
    this.camera.fov = 72;
    this.camera.updateProjectionMatrix();

    for (const d of this.school.doors) {
      const startsOpen =
        d.id === 'door_cs_w_f1' || d.id === 'door_gym_f1' || d.id === 'door_en_f1';
      d.isOpen = startsOpen;
      d.targetAngle = startsOpen ? d.openAngle : d.closedAngle;
      d.currentAngle = d.targetAngle;
      d.pivot.rotation.y = d.currentAngle;
      d.collider.active = !startsOpen;
    }

    this.setLoadStage(60, 'Positioning player & activating school-wide hunt…');
    await yieldToBrowser();
    if (this.disposed) return;

    this.player.reset();
    this.player.flashlight.visible = true;
    this.player.flashlight.intensity = 27;
    this.captureCinematic?.reset();
    this.school.elevator.reset();
    this.horrorDirector.reset();
    this.difficultyLevel = 0.12;
    this.currentFogIntensity = 0;
    this.trapStunProgress = 0;
    this.activePuzzle = null;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = this.baseFogDensity;
    }
    this.puzzleSystem?.reset();
    this.hallwayTraps?.reset(0.15);
    this.hauntedDoll?.reset();
    this.watchingShadow?.reset();
    this.hauntedMirrors?.reset();
    this.changingWallMessages?.reset();
    this.psychCollectibles?.reset();
    this.phoneController.reset();
    this.changingCorridors?.reset();
    this.ceilingCollapses?.reset();
    this.cursedKeysCollected = 0;
    this.lastDeathVariant = null;
    this.shadowWatcher?.hide();
    this.scene.environmentIntensity = this.baseEnvIntensity;
    this.school.elevator.setHorrorMode(true, () => {
      if (!this.school || !this.snakeAI) return;
      this.horrorDirector.playStallSilenceCue(
        this.school.elevator.cabinY,
        this.snakeAI.position,
        this.audio
      );
    });
    this.playerAvatar?.setHidden();
    this.snakeAI.reset();
    this.snakeAI.setDifficulty(this.difficultyLevel);
    this.school.updateDynamicLights(this.camera.position);

    this.setLoadStage(90, 'Warming first-person frame…');
    await yieldToBrowser();
    if (this.disposed) return;

    if (!this.contextLost) {
      this.renderer.render(this.scene, this.camera);
    }

    this.loadingProgress = 100;
    this.loadingStage = 'Ready';
    this.phase = 'playing';
    this.isEntering = false;
    this.lastTimestamp = performance.now();
    this.pushHud(true);
  }

  public resumeGame(): void {
    if (this.phase === 'paused') {
      this.audio.init();
      this.audio.setPausedState(false);
      this.phase = 'playing';
      this.lastTimestamp = performance.now();
      this.pushHud(true);
    }
  }

  public pauseGame(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.horrorDirector.clearVibrations();
      this.audio.setPausedState(true);
      this.audio.updateElevatorMotor(false, 0, false, false);
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
      this.pushHud(true);
    }
  }

  public returnToTitle(): void {
    if (this.isEntering) return;
    this.phase = 'title';
    this.progressionTier = 0;
    this.triggeredProgressionTiers.clear();
    this.escapeCountdownRemaining = null;
    this.captureCinematic?.reset();
    this.horrorDirector.reset();
    this.watchingShadow?.reset();
    this.phoneController.reset();
    this.changingCorridors?.reset();
    this.ceilingCollapses?.reset();
    this.cursedKeysCollected = 0;
    this.lastDeathVariant = null;
    this.shadowWatcher?.hide();
    this.scene.environmentIntensity = this.baseEnvIntensity;
    if (this.player) {
      this.player.flashlight.visible = true;
      this.player.flashlight.intensity = 0;
    }
    this.school?.elevator.setBlackoutDim(0);
    this.audio.setPausedState(true);
    this.audio.updateElevatorMotor(false, 0, false, false);
    this.playerAvatar?.setHidden();
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.camera.fov = 72;
    this.camera.updateProjectionMatrix();
    this.pushHud(true);
  }

  public setQuality(q: GraphicsQuality): void {
    saveQuality(q);
    if (this.quality === q && !this.isApplyingQuality) {
      this.pushHud(true);
      return;
    }
    this.quality = q;
    this.pushHud(true);
    const seq = ++this.qualityApplySeq;
    void this.applyQualityAsync(q, seq);
  }

  private async applyQualityAsync(q: GraphicsQuality, seq: number): Promise<void> {
    // Yield once before mutating WebGL shadow/pixelRatio state so Title/Pause UI repaints immediately
    await yieldToBrowser();
    if (this.disposed || seq !== this.qualityApplySeq) return;

    this.isApplyingQuality = true;
    try {
      const w = this.container.clientWidth || window.innerWidth;
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      this.renderer.setPixelRatio(this.computePixelRatio());
      this.renderer.setSize(w, h, false);

      const shadowsOn = !this.isSoftwareGl && q !== 'low';
      this.renderer.shadowMap.enabled = shadowsOn;
      this.renderer.shadowMap.needsUpdate = true;

      const farDist = q === 'low' ? 110 : q === 'medium' ? 130 : 145;
      this.camera.far = farDist;
      this.camera.updateProjectionMatrix();
      this.captureCinematic?.setQuality(q, this.isSoftwareGl);
      this.captureCinematic?.onResize(this.camera.aspect, farDist);

      this.baseFogDensity = q === 'low' ? 0.021 : q === 'medium' ? 0.0175 : 0.0155;
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.density = this.baseFogDensity;
      }

      this.baseEnvIntensity = q === 'low' ? 0.16 : q === 'medium' ? 0.20 : 0.24;
      const bf = this.horrorDirector.getBlackoutFactor();
      this.scene.environmentIntensity = this.baseEnvIntensity * (1 - 0.84 * bf);

      this.school?.applyQuality(q);
      this.snakeModel?.setQuality(q, this.isSoftwareGl);
      this.shadowWatcher?.setQuality(q, this.isSoftwareGl);

      await yieldToBrowser();
      if (this.disposed || seq !== this.qualityApplySeq) return;

      if (
        !this.isSoftwareGl &&
        !this.contextLost &&
        typeof this.renderer.compileAsync === 'function'
      ) {
        await this.renderer.compileAsync(this.scene, this.camera);
      }
    } finally {
      if (seq === this.qualityApplySeq) {
        this.isApplyingQuality = false;
      }
    }
  }

  public setTouchMode(enabled: boolean): void {
    this.touchMode = enabled;
    this.pushHud(true);
  }

  public toggleMute(): void {
    this.audio.toggleMute();
    this.pushHud(true);
  }

  public setTouchMove(x: number, y: number, sprint: boolean): void {
    if (!this.player) return;
    this.player.touchInput.moveX = x;
    this.player.touchInput.moveY = y;
    this.player.touchInput.sprint = sprint;
  }

  public addTouchLook(dx: number, dy: number): void {
    if (!this.player) return;
    this.player.touchInput.lookDeltaX += dx;
    this.player.touchInput.lookDeltaY += dy;
  }

  public triggerInteract(): void {
    if (!this.player) return;
    const res = this.player.triggerInteract();
    if (res.escaped) {
      this.handleEscaped();
    }
  }

  private handleKeycardProgression(
    collectedCount: number,
    playerPos: THREE.Vector3,
    _floor: 1 | 2 | 3
  ): void {
    if (this.phase !== 'playing' || !this.snakeAI || !this.player || !this.school) return;
    const tier = Math.min(3, Math.max(0, collectedCount)) as 0 | 1 | 2 | 3;
    if (tier === 0 || this.triggeredProgressionTiers.has(tier)) return;
    this.triggeredProgressionTiers.add(tier);

    this.progressionTier = tier;
    this.snakeAI.setProgressionTier(tier);
    this.snakeAI.revealPlayerPosition(playerPos, this.elapsed, tier >= 2);
    this.changingWallMessages?.onKeyCollected(tier);
    this.changingCorridors?.triggerLayoutShift(
      this.elapsed,
      playerPos,
      this.snakeAI.position,
      this.school,
      this.audio,
      (pos, radius, dur) => this.snakeAI?.markAreaTemporarilyBlocked(pos, radius, dur, this.elapsed)
    );
    if (this.phoneController.hasPhone) {
      this.phoneController.pushMessage(
        'UNKNOWN',
        tier >= 3
          ? 'ALL SEALS BROKEN. IT IS CHARGING NOW — GET TO THE EXIT!'
          : `IT FELT KEYCARD ${tier}. SPEED AND SENSES INCREASED.`,
        'predictive',
        this.elapsed,
        this.audio
      );
    }

    if (tier === 3 && this.escapeCountdownRemaining === null) {
      this.escapeCountdownRemaining = this.escapeCountdownMax;
    }

    const eye = this.player.getEyePosition(_eyePos);
    _camForwardVec.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const zoneFloor = this.player.getZoneInfoPublic().floor;

    this.horrorDirector.triggerKeyProgressionEvent(tier as 1 | 2 | 3, this.elapsed, {
      playerPos: this.player.position,
      playerYaw: this.player.yaw,
      playerFloor: zoneFloor,
      playerEyePos: eye,
      cameraForward: _camForwardVec,
      shadowWatcher: this.shadowWatcher ?? undefined,
      snakePos: this.snakeAI.position,
      snakeState: this.snakeAI.state,
      snakeSpeed: this.snakeAI.currentMoveSpeed,
      progressionTier: this.progressionTier,
      escapeCountdownUrgency:
        this.escapeCountdownRemaining !== null
          ? 1 - this.escapeCountdownRemaining / this.escapeCountdownMax
          : 0,
      isHiding: this.player.isHiding,
      insideElevator: this.school.elevator.insideCabin,
      elevatorCabinVib: this.school.elevator.getCabinVibrationLevel(),
      elevatorMoving: this.school.elevator.phase === 'moving',
      elevatorStalled: this.school.elevator.isStalled,
      school: this.school,
      audio: this.audio,
      onBellAggressionSpike: (dur, boost) =>
        this.snakeAI?.triggerTemporaryAggression(dur, boost, this.elapsed),
    });

    this.pushHud(true);
  }

  private handleEscaped(): void {
    if (this.phase === 'escaped') return;
    this.phase = 'escaped';
    this.escapeCountdownRemaining = null;
    this.horrorDirector.stopFinalEscapePhase();
    this.horrorDirector.clearVibrations();
    this.snakeAI?.stopHunting();
    this.audio.stopActiveChaseAudio();
    this.audio.setPausedState(true);
    this.audio.updateElevatorMotor(false, 0, false, false);
    this.bestEscapeSeconds = saveBestTime(this.runTime);
    this.audio.playEscapeVictory();
    if (document.pointerLockElement) document.exitPointerLock();
    this.pushHud(true);
  }

  public triggerJump(): void {
    this.player?.triggerJump();
  }

  public toggleCrouch(): void {
    if (!this.player) return;
    this.player.toggleCrouch();
    this.pushHud(true);
  }

  public toggleFlashlight(): void {
    if (!this.player) return;
    this.player.toggleFlashlight();
    this.pushHud(true);
  }

  public selectElevatorFloor(floor: 1 | 2 | 3): void {
    if (this.phase !== 'playing' || !this.school || !this.player) return;
    this.audio.init();
    if (
      this.school.elevator.isPlayerOnCabinFloor(
        this.player.position.x,
        this.player.position.y,
        this.player.position.z
      )
    ) {
      this.school.elevator.selectFloor(floor);
      this.pushHud(true);
    }
  }

  public toggleElevatorDoors(): void {
    if (this.phase !== 'playing' || !this.school || !this.player) return;
    this.audio.init();
    if (
      this.school.elevator.isPlayerOnCabinFloor(
        this.player.position.x,
        this.player.position.y,
        this.player.position.z
      )
    ) {
      this.school.elevator.toggleDoors();
      this.pushHud(true);
    }
  }

  private openPuzzleTerminal(term: PuzzleTerminalInteractable): void {
    this.activePuzzle = term;
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.pushHud(true);
  }

  public submitPuzzleAnswer(puzzleId: string, answer: string): { ok: boolean; msg: string } {
    if (!this.puzzleSystem) return { ok: false, msg: 'System unavailable' };
    const res = this.puzzleSystem.submitAnswer(puzzleId, answer);
    if (res.ok) {
      this.audio.playPuzzleUnlock();
      this.player?.setStatusBanner('Security Seal Disengaged — Keycard Accessible!', 4.5);
      this.activePuzzle = null;
    } else {
      this.audio.playPuzzleError();
      if (this.player) {
        this.snakeAI?.notifyNoise(this.player.position, 20);
      }
    }
    this.pushHud(true);
    return res;
  }

  public closePuzzleModal(): void {
    this.activePuzzle = null;
    this.pushHud(true);
  }

  public togglePhone(): void {
    if (!this.phoneController.hasPhone || this.phase !== 'playing') return;
    const opened = this.phoneController.toggleOpen();
    if (opened && document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.pushHud(true);
  }

  public closePhoneModal(): void {
    this.phoneController.close();
    this.pushHud(true);
  }

  public reloadBattery(): void {
    if (!this.player || this.phase !== 'playing') return;
    this.player.reloadBattery();
    this.pushHud(true);
  }

  private handleCursedKeyPickup(ck: CursedKeyInteractable): void {
    this.cursedKeysCollected++;
    this.horrorDirector.addVibrationImpulse(0.75, 2.2);
    this.school?.triggerLightEventAt(ck.position, 'corridor_red', 6.5, this.elapsed);
    this.snakeAI?.triggerTemporaryAggression(12.0, 1.13, this.elapsed);
    this.snakeAI?.notifyNoise(ck.position, 44);
    // Relic side-effect: unjams locked interior doors across the floor
    if (this.school) {
      for (const d of this.school.doors) {
        if (!d.isExitDoor) {
          d.lockedUntil = undefined;
        }
      }
    }
    if (this.phoneController.hasPhone) {
      this.phoneController.pushMessage(
        'UNKNOWN',
        'YOU SHOULD NOT HAVE TOUCHED THAT RELIC. IT IS RAGING.',
        'threat',
        this.elapsed,
        this.audio
      );
    }
    this.pushHud(true);
  }

  private handleFakeKeyTriggered(fk: FakeKeycardInteractable): void {
    this.audio.playFakeKeyTrapSting();
    this.audio.playSnakeHiss(1.05);
    this.horrorDirector.addVibrationImpulse(0.68, 1.3);
    this.school?.triggerLightEventAt(fk.position, 'corridor_red', 4.5, this.elapsed);
    this.snakeAI?.notifyNoise(fk.position, 55);
    this.pushHud(true);
  }

  private createUnderDeskAndAlcoveHideSpots(): HideSpotInteractable[] {
    return [
      {
        id: 'spot_f1_rec_desk',
        label: '1F Reception Desk',
        kind: 'desk',
        floor: 1,
        center: new THREE.Vector3(-6.5, 0, 29.0),
        hidePos: new THREE.Vector3(-6.5, 0, 29.0),
        exitPos: new THREE.Vector3(-6.5, 0, 27.6),
        hideYaw: Math.PI,
      },
      {
        id: 'spot_f1_caf_table',
        label: '1F Cafeteria Booth',
        kind: 'desk',
        floor: 1,
        center: new THREE.Vector3(31.0, 0, -33.0),
        hidePos: new THREE.Vector3(31.0, 0, -33.0),
        exitPos: new THREE.Vector3(31.0, 0, -31.6),
        hideYaw: 0,
      },
      {
        id: 'spot_f1_rm101_alc',
        label: '1F Room 101 Alcove',
        kind: 'alcove',
        floor: 1,
        center: new THREE.Vector3(-63.5, 0, 8.0),
        hidePos: new THREE.Vector3(-63.5, 0, 8.0),
        exitPos: new THREE.Vector3(-62.0, 0, 8.0),
        hideYaw: Math.PI / 2,
      },
      {
        id: 'spot_f2_rm201_desk',
        label: '2F Room 201 Desk',
        kind: 'desk',
        floor: 2,
        center: new THREE.Vector3(-8.0, 5, 31.0),
        hidePos: new THREE.Vector3(-8.0, 5, 31.0),
        exitPos: new THREE.Vector3(-8.0, 5, 29.6),
        hideYaw: Math.PI,
      },
      {
        id: 'spot_f2_lib_alc',
        label: '2F Library Alcove',
        kind: 'alcove',
        floor: 2,
        center: new THREE.Vector3(41.0, 5, -34.0),
        hidePos: new THREE.Vector3(41.0, 5, -34.0),
        exitPos: new THREE.Vector3(39.6, 5, -34.0),
        hideYaw: -Math.PI / 2,
      },
      {
        id: 'spot_f2_rm204_desk',
        label: '2F Room 204 Desk',
        kind: 'desk',
        floor: 2,
        center: new THREE.Vector3(63.5, 5, 8.0),
        hidePos: new THREE.Vector3(63.5, 5, 8.0),
        exitPos: new THREE.Vector3(62.0, 5, 8.0),
        hideYaw: -Math.PI / 2,
      },
      {
        id: 'spot_f3_phys_bench',
        label: '3F Physics Bench',
        kind: 'desk',
        floor: 3,
        center: new THREE.Vector3(-39.0, 10, -34.0),
        hidePos: new THREE.Vector3(-39.0, 10, -34.0),
        exitPos: new THREE.Vector3(-37.6, 10, -34.0),
        hideYaw: Math.PI / 2,
      },
      {
        id: 'spot_f3_art_alc',
        label: '3F Art Studio Alcove',
        kind: 'alcove',
        floor: 3,
        center: new THREE.Vector3(-8.0, 10, 34.0),
        hidePos: new THREE.Vector3(-8.0, 10, 34.0),
        exitPos: new THREE.Vector3(-8.0, 10, 32.6),
        hideYaw: Math.PI,
      },
      {
        id: 'spot_f3_arch_alc',
        label: '3F Archive Alcove',
        kind: 'alcove',
        floor: 3,
        center: new THREE.Vector3(41.0, 10, -32.0),
        hidePos: new THREE.Vector3(41.0, 10, -32.0),
        exitPos: new THREE.Vector3(39.6, 10, -32.0),
        hideYaw: -Math.PI / 2,
      },
    ];
  }

  private buildCorridorFogMistPlanes(): void {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
      grad.addColorStop(0, 'rgba(180, 200, 215, 0.42)');
      grad.addColorStop(0.55, 'rgba(130, 152, 170, 0.16)');
      grad.addColorStop(1, 'rgba(90, 110, 128, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    }
    this.fogMistTex = new THREE.CanvasTexture(canvas);
    this.fogMistMat = new THREE.MeshBasicMaterial({
      map: this.fogMistTex,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.fogMistGeo = new THREE.PlaneGeometry(7.2, 3.6);
    this.fogMistGroup = new THREE.Group();
    this.fogMistGroup.name = 'DynamicFogMistPlanes';

    const mistSpots: Array<[number, number, number]> = [
      [-38.0, 1.5, -2.0],
      [-35.5, 1.5, 18.0],
      [0.0, 1.5, -24.5],
      [0.0, 6.5, -17.5],
      [35.5, 6.5, -18.0],
      [-35.5, 6.5, 18.0],
      [-35.5, 11.5, -18.0],
      [35.5, 11.5, -18.0],
      [0.0, 11.5, 17.5],
    ];
    for (let i = 0; i < mistSpots.length; i++) {
      const [x, y, z] = mistSpots[i];
      const m = new THREE.Mesh(this.fogMistGeo, this.fogMistMat);
      m.position.set(x, y, z);
      m.userData.baseX = x;
      m.userData.baseZ = z;
      m.userData.phase = i * 1.1;
      this.fogMistGroup.add(m);
      this.fogMistMeshes.push(m);
    }
    this.scene.add(this.fogMistGroup);
  }

  private computePixelRatio(): number {
    if (this.isSoftwareGl) return 1;
    if (this.quality === 'low') return Math.min(window.devicePixelRatio, 1.0);
    if (this.quality === 'medium') return Math.min(window.devicePixelRatio, 1.35);
    return Math.min(window.devicePixelRatio, 2.0);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTimestamp) / 1000);
    this.lastTimestamp = now;
    const dt = Math.min(rawDt, 0.05);

    if (!this.contextLost && this.ready && this.phase !== 'loading' && !this.isApplyingQuality) {
      this.stepSimulation(dt, now);
      const inCapture = this.captureCinematic?.isActive() ?? false;
      const activeCam = inCapture && this.captureCinematic ? this.captureCinematic.camera : this.camera;
      if (this.phase === 'playing' && !this.showcaseMode && this.school && !inCapture) {
        this.horrorDirector.applyRenderShake(
          activeCam,
          this.elapsed,
          this.school.elevator.insideCabin,
          this.school.elevator.getCabinVibrationLevel(),
          this.school.elevator.isStalled,
          false
        );
      }
      try {
        this.renderer.render(this.scene, activeCam);
      } finally {
        if (!inCapture) {
          this.horrorDirector.restoreRenderShake(activeCam);
        }
      }
    }

    this.scheduleNextFrame();
  };

  private stepSimulation(dt: number, nowMs: number): void {
    if (!this.school || !this.player || !this.snakeAI || !this.snakeModel) return;

    this.elapsed += dt;

    // Spin uncollected keycards gently
    for (const kc of this.school.keycards) {
      if (!kc.collected) {
        kc.mesh.rotation.y = this.elapsed * 1.6;
        kc.mesh.position.y = kc.position.y + Math.sin(this.elapsed * 2.4) * 0.08;
      }
    }

    if (this.phase === 'title') {
      const angle = this.elapsed * 0.14;
      this.camera.position.set(
        Math.sin(angle) * 11.5,
        7.2 + Math.sin(this.elapsed * 0.3) * 1.1,
        Math.cos(angle) * 10.5
      );
      this.camera.lookAt(0, 2.2, 0);
      this.player.flashlight.visible = true;
      this.player.flashlight.intensity = 0;
      this.school.updateDynamicLights(this.camera.position, this.elapsed, undefined, 0, dt);

      this.snakeAI.update(dt, this.elapsed, {
        position: _titleDummyPos,
        eyePos: _titleDummyPos,
        speed: 0,
        isHidden: true,
        flashlightOn: false,
      });
      return;
    }

    if (this.showcaseMode) {
      this.applyShowcasePose();
      return;
    }

    if (this.phase !== 'playing') return;

    this.runTime += dt;

    if (this.captureCinematic?.isActive()) {
      this.captureCinematic.update(dt, this.elapsed);
      this.school.updateDynamicLights(this.captureCinematic.camera.position, this.elapsed, undefined, 0, dt);
      if (nowMs - this.lastHudPush > 40) {
        this.lastHudPush = nowMs;
        this.pushHudSnapshot(
          this.player.getZoneInfoPublic().floor,
          'Jaws of the Serpent',
          null,
          'none',
          null,
          1.0
        );
      }
      return;
    }

    this.puzzleSystem?.updateVisuals(this.elapsed);

    const rawDiff =
      0.10 +
      this.player.keycardsCollected * 0.22 +
      (this.puzzleSystem?.getSolvedCount() ?? 0) * 0.08 +
      Math.min(0.24, this.runTime / 420);
    this.difficultyLevel =
      this.progressionTier >= 3 ? 1.0 : THREE.MathUtils.clamp(rawDiff, 0.1, 1.0);
    this.snakeAI.setDifficulty(this.difficultyLevel);

    this.player.flashlight.visible = true;
    const elevStep = this.school.elevator.update(dt, this.player.position);
    if (Math.abs(elevStep.deltaY) > 1e-5) {
      this.player.applyElevatorMove(elevStep.deltaY);
    }
    const elevImpulse = this.school.elevator.consumeShakeImpulse();
    if (elevImpulse > 0.005) {
      this.horrorDirector.addVibrationImpulse(elevImpulse, 0.7);
    }

    if (this.hallwayTraps) {
      const trapRes = this.hallwayTraps.update(
        dt,
        this.elapsed,
        this.player.position,
        this.player.isHiding,
        this.player.isCrouching,
        this.difficultyLevel,
        this.audio,
        (pos, radius) => this.snakeAI?.notifyNoise(pos, radius)
      );
      this.player.setTrapMovementScale(trapRes.movementScale);
      this.trapStunProgress = THREE.MathUtils.clamp(trapRes.stunRemaining / 1.4, 0, 1);
      if (trapRes.cameraShake > 0.01) {
        this.horrorDirector.addVibrationImpulse(trapRes.cameraShake, 0.5);
      }
      if (trapRes.triggeredBanner) {
        this.player.setStatusBanner(trapRes.triggeredBanner, 3.2);
      }
    }

    this.hauntedDoll?.update(
      dt,
      this.camera,
      this.school.collidersByFloor,
      this.difficultyLevel,
      this.audio
    );

    const playerResult = this.player.update(dt, this.elapsed);
    if (playerResult.escaped) {
      this.handleEscaped();
      return;
    }

    if (this.escapeCountdownRemaining !== null) {
      this.escapeCountdownRemaining = Math.max(0, this.escapeCountdownRemaining - dt);
      if (this.escapeCountdownRemaining <= 0) {
        this.beginCaptureCinematic();
        return;
      }
    }

    const eye = this.player.getEyePosition(_eyePos);
    _camForwardVec.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    _camRightVec.set(1, 0, 0).applyQuaternion(this.camera.quaternion).normalize();

    this.audio.updateListener(
      this.camera.position.x,
      this.camera.position.y,
      this.camera.position.z,
      _camForwardVec.x,
      _camForwardVec.y,
      _camForwardVec.z,
      _camRightVec.x,
      _camRightVec.y,
      _camRightVec.z
    );

    this.psychCollectibles?.update(this.elapsed);
    this.hauntedMirrors?.update(
      dt,
      this.elapsed,
      this.player.position,
      this.player.yaw,
      _camForwardVec,
      this.player.flashlightOn,
      this.audio
    );
    this.changingWallMessages?.update(
      dt,
      this.player.position,
      playerResult.floor,
      _camForwardVec,
      playerResult.zoneName
    );
    this.watchingShadow?.update(
      dt,
      this.elapsed,
      this.player.position,
      this.player.yaw,
      playerResult.floor,
      _camForwardVec,
      this.school.collidersByFloor,
      this.audio,
      this.horrorDirector.isSupernaturalBlackoutActive() || this.player.isHiding
    );
    this.changingCorridors?.update(
      this.elapsed,
      this.player.position,
      this.snakeAI.position,
      this.school,
      this.audio,
      (pos, radius, dur) => this.snakeAI?.markAreaTemporarilyBlocked(pos, radius, dur, this.elapsed)
    );
    this.ceilingCollapses?.update(
      this.elapsed,
      this.player.position,
      playerResult.floor,
      this.audio,
      {
        onPlayerHit: (zone) => {
          this.horrorDirector.addVibrationImpulse(0.65, 1.1);
          this.player?.setTrapMovementScale(0.45);
          this.player?.setStatusBanner(
            `Ceiling collapsed in ${zone.floor}F corridor — detour around rubble!`,
            4.0
          );
          const dx = this.player!.position.x - zone.position.x;
          const dz = this.player!.position.z - zone.position.z;
          const len = Math.max(0.01, Math.hypot(dx, dz));
          this.player!.position.x += (dx / len) * 1.8;
          this.player!.position.z += (dz / len) * 1.8;
        },
        onCollapseImpact: (zone) => {
          this.horrorDirector.addVibrationImpulse(0.32, 0.7);
          this.snakeAI?.markAreaTemporarilyBlocked(zone.position, 2.8, 24.0, this.elapsed);
          this.snakeAI?.notifyNoise(zone.position, 28);
        },
      }
    );
    this.phoneController.update(
      dt,
      this.elapsed,
      playerResult.floor,
      this.snakeAI.position,
      this.snakeAI.state,
      this.player.keycardsCollected,
      this.audio
    );

    this.horrorDirector.update(dt, this.elapsed, {
      playerPos: this.player.position,
      playerYaw: this.player.yaw,
      playerFloor: playerResult.floor,
      playerEyePos: eye,
      cameraForward: _camForwardVec,
      shadowWatcher: this.shadowWatcher ?? undefined,
      snakePos: this.snakeAI.position,
      snakeState: this.snakeAI.state,
      snakeSpeed: this.snakeAI.currentMoveSpeed,
      progressionTier: this.progressionTier,
      escapeCountdownUrgency:
        this.escapeCountdownRemaining !== null
          ? 1 - this.escapeCountdownRemaining / this.escapeCountdownMax
          : 0,
      isHiding: this.player.isHiding,
      insideElevator: elevStep.insideCabin,
      elevatorCabinVib: this.school.elevator.getCabinVibrationLevel(),
      elevatorMoving: this.school.elevator.phase === 'moving',
      elevatorStalled: this.school.elevator.isStalled,
      school: this.school,
      audio: this.audio,
      difficultyLevel: this.difficultyLevel,
      onBellAggressionSpike: (dur, boost) =>
        this.snakeAI?.triggerTemporaryAggression(dur, boost, this.elapsed),
    });
    this.audio.updateFinalChaseAudio(dt, this.elapsed, this.progressionTier >= 3);

    const fogMult = this.horrorDirector.getFogMultiplier(
      this.player.position,
      this.elapsed,
      this.difficultyLevel
    );
    this.currentFogIntensity = THREE.MathUtils.clamp((fogMult - 1.0) / 1.45, 0, 1);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = THREE.MathUtils.damp(
        this.scene.fog.density,
        this.baseFogDensity * fogMult,
        2.5,
        dt
      );
    }
    if (this.fogMistMat) {
      this.fogMistMat.opacity = 0.08 + this.currentFogIntensity * 0.14;
      for (let i = 0; i < this.fogMistMeshes.length; i++) {
        const m = this.fogMistMeshes[i];
        const ph = (m.userData.phase as number) ?? i;
        m.position.x = (m.userData.baseX as number) + Math.sin(this.elapsed * 0.35 + ph) * 1.1;
        m.position.z = (m.userData.baseZ as number) + Math.cos(this.elapsed * 0.28 + ph) * 1.1;
        m.rotation.y = this.player.yaw;
      }
    }

    const blackoutFactor = this.horrorDirector.getBlackoutFactor();
    const violentFlicker = this.horrorDirector.getViolentFlickerFactor();
    this.scene.environmentIntensity = this.baseEnvIntensity * (1 - 0.84 * blackoutFactor);
    if (this.player.flashlightOn) {
      const minBeam = this.progressionTier >= 3 ? 11.5 : 9.5;
      const baseBeam = THREE.MathUtils.lerp(27, minBeam, blackoutFactor);
      const sputter =
        violentFlicker > 0.1
          ? 0.65 + Math.abs(Math.sin(this.elapsed * 49)) * 0.42
          : blackoutFactor > 0.2
          ? 0.92 + Math.sin(this.elapsed * 37) * 0.08
          : 1.0;
      this.player.flashlight.intensity =
        baseBeam * sputter * this.player.flashlightSputterFactor;
    } else {
      this.player.flashlight.intensity = 0;
    }
    this.school.elevator.setBlackoutDim(blackoutFactor);

    const playerPercept = {
      position: this.player.position,
      eyePos: eye,
      speed: this.player.currentSpeed,
      isHidden: this.player.isHiding,
      isCrouching: this.player.isCrouching,
      flashlightOn: this.player.flashlightOn,
      cameraForward: _camForwardVec,
      cameraFovDeg: this.camera.fov,
      hidingSpotId: this.player.activeHidingSpotId,
      recentNoiseAt: this.player.lastLoudNoiseAt,
    };

    const snakeRes = this.snakeAI.update(dt, this.elapsed, playerPercept);
    if (snakeRes.caught) {
      this.beginCaptureCinematic();
      return;
    }

    const structuralVib = this.horrorDirector.getStructuralVibration(
      elevStep.insideCabin,
      this.school.elevator.getCabinVibrationLevel(),
      snakeRes.proximity
    );
    this.school.updateDynamicLights(
      this.camera.position,
      this.elapsed,
      this.snakeAI.position,
      structuralVib,
      dt,
      blackoutFactor,
      violentFlicker,
      this.progressionTier >= 3
    );

    _toSnakeVec.subVectors(this.snakeAI.position, this.camera.position);
    _toSnakeVec.y = 0;
    let pan = 0;
    if (_toSnakeVec.lengthSq() > 0.04) {
      _toSnakeVec.normalize();
      pan = THREE.MathUtils.clamp(_camRightVec.dot(_toSnakeVec), -1, 1);
    }
    this.audio.updateProximity(
      snakeRes.proximity,
      this.snakeAI.state === 'chase' && !snakeRes.observed,
      nowMs,
      this.player.isHiding,
      pan
    );

    if (nowMs - this.lastHudPush > 65) {
      this.lastHudPush = nowMs;
      this.pushHudSnapshot(
        playerResult.floor,
        playerResult.zoneName,
        playerResult.promptText,
        playerResult.interactKind,
        playerResult.statusBanner,
        snakeRes.proximity
      );
    }
  }

  private beginCaptureCinematic(): void {
    if (!this.captureCinematic || !this.snakeAI || !this.snakeModel || !this.player || !this.school) {
      return;
    }
    this.escapeCountdownRemaining = null;
    this.horrorDirector.stopFinalEscapePhase();
    this.horrorDirector.clearVibrations();
    this.audio.stopActiveChaseAudio();
    this.audio.updateElevatorMotor(false, 0, false, false);
    this.shadowWatcher?.hide();
    this.watchingShadow?.hide();
    this.phoneController.close();
    this.scene.environmentIntensity = this.baseEnvIntensity * 0.72;
    this.school.elevator.setBlackoutDim(0);
    this.playerAvatar?.setHidden();
    this.player.isHiding = false;
    this.player.hidingPhase = 'none';
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }

    this.captureCinematic.start({
      snakeAI: this.snakeAI,
      snakeModel: this.snakeModel,
      playerCamera: this.camera,
      playerPos: this.player.position,
      playerFloorY: this.player.position.y,
      flashlight: this.player.flashlight,
      flashlightTarget: this.player.flashlightTarget,
      colliders: this.school.colliders,
      stairs: this.blueprint?.stairs ?? [],
      audio: this.audio,
      onComplete: () => {
        if (this.phase === 'playing') {
          this.phase = 'swallowed';
          this.escapeCountdownRemaining = null;
          this.horrorDirector.stopFinalEscapePhase();
          this.horrorDirector.clearVibrations();
          this.audio.stopActiveChaseAudio();
          this.audio.setPausedState(true);
          this.audio.updateElevatorMotor(false, 0, false, false);
          if (this.player) this.player.flashlight.intensity = 0;
          this.playerAvatar?.setHidden();
          if (document.pointerLockElement) document.exitPointerLock();
          this.pushHud(true);
        }
      },
    });
    this.lastDeathVariant = this.captureCinematic.getVariant();
    this.pushHud(true);
  }

  private applyShowcasePose(): void {
    if (!this.snakeModel || !this.school || !this.player) return;
    this.player.flashlight.visible = true;
    this.player.flashlight.intensity = 0;

    const mode = this.showcaseMode;
    if (mode === 'corridor') {
      // Bright 1F South Corridor: giant serpent stalking straight down sunlit school hallway
      const curvePoint = (u: number) =>
        new THREE.Vector3(
          THREE.MathUtils.lerp(-14.0, 2.2, u),
          0,
          17.5 + Math.sin(u * Math.PI * 2.2) * 1.15 * (1 - u * 0.4)
        );
      this.snakeModel.resetSpine(curvePoint(0), Math.PI * 0.5);
      for (let s = 1; s <= 95; s++) {
        const u = s / 95;
        const p = curvePoint(u);
        const prev = curvePoint(Math.max(0, u - 0.02));
        const yaw = Math.atan2(p.x - prev.x, p.z - prev.z);
        this.snakeModel.updatePose(p, yaw, 4.4, 1.32, 0.72, 0.033, 1.0 + s * 0.033, 4.0);
      }
      this.snakeModel.updatePose(curvePoint(1), Math.PI * 0.44, 0.0, 1.48, 0.82, 0.033, 4.5, 5.0);

      this.camera.position.set(5.4, 1.62, 17.6);
      this.camera.lookAt(-0.2, 1.38, 17.4);
      this.school.updateDynamicLights(this.camera.position);
      return;
    }

    if (mode === 'player_stairs') {
      // First-person player climbing 1F -> 2F Atrium Grand Staircase (mid-flight view)
      this.snakeModel.resetSpine(new THREE.Vector3(0, 0, 62), 0);
      const stairZ = -2.2;
      const stairY = ((2.5 - stairZ) / 11.0) * 5.0; // exact ramp height ~2.14m
      this.camera.position.set(0.0, stairY + 1.65, stairZ);
      this.camera.lookAt(0.0, 5.65, -10.5);
      this.school.updateDynamicLights(this.camera.position);
      return;
    }

    if (mode === 'snake_stairs') {
      // Giant snake climbing 1F -> 2F Atrium Grand Staircase with full-body step alignment
      const rampSlope = -Math.atan2(5.0, 11.0); // climbing along -Z
      const pathPt = (u: number) => {
        const z = THREE.MathUtils.lerp(6.5, -5.8, u);
        const t = THREE.MathUtils.clamp((2.5 - z) / 11.0, 0, 1);
        const y = t * 5.0;
        const x = Math.sin(u * Math.PI * 1.4) * 0.35;
        return { p: new THREE.Vector3(x, y, z), onRamp: z <= 2.5 };
      };
      this.snakeModel.resetSpine(pathPt(0).p, Math.PI);
      for (let s = 1; s <= 95; s++) {
        const u = s / 95;
        const cur = pathPt(u);
        const prev = pathPt(Math.max(0, u - 0.02));
        const yaw = Math.atan2(cur.p.x - prev.p.x, cur.p.z - prev.p.z);
        this.snakeModel.updatePose(
          cur.p,
          yaw,
          4.8,
          1.25,
          0.72,
          0.033,
          1.0 + s * 0.033,
          5.0,
          cur.onRamp ? rampSlope : 0
        );
      }
      const head = pathPt(1);
      this.snakeModel.updatePose(head.p, Math.PI - 0.08, 0.0, 1.35, 0.78, 0.033, 4.5, 5.0, rampSlope);

      // Clear unobstructed three-quarter side angle inside the sunlit Central Atrium
      this.camera.position.set(-5.6, 3.85, -3.4);
      this.camera.lookAt(0.0, 2.35, -1.8);
      this.school.updateDynamicLights(this.camera.position);
      return;
    }

    if (mode === 'school') {
      // Inside Central Atrium of the 3-story school on open marble floor clear in front of & beside the stairs
      const curvePoint = (u: number) =>
        new THREE.Vector3(
          THREE.MathUtils.lerp(-3.8, 1.4, u) + Math.sin(u * Math.PI * 1.6) * 2.2 * (1 - u),
          0,
          THREE.MathUtils.lerp(4.0, 9.2, u)
        );
      this.snakeModel.resetSpine(curvePoint(0), 0.45);
      for (let s = 1; s <= 95; s++) {
        const u = s / 95;
        const p = curvePoint(u);
        const prev = curvePoint(Math.max(0, u - 0.02));
        const yaw = Math.atan2(p.x - prev.x, p.z - prev.z);
        this.snakeModel.updatePose(p, yaw, 4.0, 2.55, 0.86, 0.033, 1.2 + s * 0.033, 4.0);
      }
      this.snakeModel.updatePose(curvePoint(1), -0.25, 0.0, 2.75, 0.90, 0.033, 4.5, 5.5);

      this.camera.position.set(-1.2, 1.75, 14.5);
      this.camera.lookAt(0.4, 1.85, 8.2);
      this.school.updateDynamicLights(this.camera.position);
      return;
    }

    // Studio outdoor plaza S-coil showcase for unobstructed Front, Face, Side, and Full-Body views
    const baseZ = 66;
    const headBase = new THREE.Vector3(0, 0, baseZ);
    if (mode === 'front' || mode === 'face') {
      // Symmetrical S-curve converging dead straight toward +Z camera
      this.snakeModel.resetSpine(new THREE.Vector3(0, 0, baseZ - 14), 0.0);
      for (let s = 1; s <= 90; s++) {
        const u = s / 90;
        const tailSway = Math.sin(u * Math.PI * 2.0) * 2.4 * Math.pow(1 - u, 1.25);
        const p = new THREE.Vector3(tailSway, 0, THREE.MathUtils.lerp(baseZ - 14, baseZ, u));
        this.snakeModel.updatePose(p, 0.0, 3.8, 2.55, 0.86, 0.033, 1.0 + s * 0.033, 4.0);
      }
      this.snakeModel.updatePose(headBase, 0.0, 0.0, 2.7, 0.90, 0.033, 5.0, 4.0);
      if (mode === 'face') {
        // Dramatic three-quarter close-up showcasing textured scales, horns, slit eyes & glowing maw
        this.camera.position.set(1.38, 2.58, baseZ + 3.05);
        this.camera.lookAt(0.0, 2.38, baseZ + 0.15);
      } else {
        this.camera.position.set(0.0, 2.5, baseZ + 4.3);
        this.camera.lookAt(0.0, 2.3, baseZ + 0.1);
      }
    } else {
      const curvePoint = (u: number) =>
        new THREE.Vector3(
          Math.sin(u * Math.PI * 2.1) * 3.1 * (1 - u),
          0,
          THREE.MathUtils.lerp(baseZ - 15.5, baseZ, u)
        );
      this.snakeModel.resetSpine(curvePoint(0), 0.2);
      for (let s = 1; s <= 95; s++) {
        const u = s / 95;
        const p = curvePoint(u);
        const prev = curvePoint(Math.max(0, u - 0.02));
        const yaw = Math.atan2(p.x - prev.x, p.z - prev.z);
        this.snakeModel.updatePose(p, yaw, 4.0, 2.75, 0.84, 0.033, 1.0 + s * 0.033, 4.0);
      }
      this.snakeModel.updatePose(headBase, 0.08, 0.0, 2.95, 0.90, 0.033, 5.0, 4.0);

      if (mode === 'side') {
        this.camera.position.set(4.8, 2.45, baseZ - 1.1);
        this.camera.lookAt(0, 2.15, baseZ - 0.5);
      } else {
        // 'full' body three-quarter elevated view capturing towering S-arch, chest chevrons, and full coiled body
        this.camera.position.set(6.8, 3.3, baseZ + 4.8);
        this.camera.lookAt(-0.2, 1.45, baseZ - 4.4);
      }
    }
    this.school.updateDynamicLights(this.camera.position);
  }

  private pushHud(force: boolean): void {
    if (force) {
      this.lastHudPush = performance.now();
    }
    const zoneInfo = this.player?.getZoneInfoPublic() ?? { floor: 1 as const, name: 'Reception & Main Exit' };
    const banner =
      this.phase === 'playing' && this.runTime < 6.5
        ? 'Find 3 Security Keycards across the 3 floors to unlock the Main Exit.'
        : null;
    this.pushHudSnapshot(zoneInfo.floor, zoneInfo.name, null, 'none', banner, 0);
  }

  private pushHudSnapshot(
    floor: 1 | 2 | 3,
    zoneName: string,
    promptText: string | null,
    interactKind: InteractActionKind,
    statusBanner: string | null,
    snakeProximity: number
  ): void {
    const capHud = this.captureCinematic?.getHudState();

    this.onHudUpdate({
      phase: this.phase,
      loadingProgress: this.loadingProgress,
      loadingStage: this.loadingStage,
      isEntering: this.isEntering,
      floor,
      zoneName,
      flashlightOn: this.player?.flashlightOn ?? true,
      isSprinting: this.player?.isSprinting ?? false,
      isCrouching: this.player?.isCrouching ?? false,
      isHiding: this.player?.isHiding ?? false,
      hidingPhase: this.player?.hidingPhase ?? 'none',
      interactKind,
      keycardsCollected: this.player?.keycardsCollected ?? 0,
      totalKeycards: this.school?.keycards.length ?? 3,
      collectedKeycardFloors: this.player?.getCollectedKeycardFloors() ?? [],
      promptText,
      snakeAlertState: this.snakeAI?.state ?? 'search',
      snakeObserved: this.snakeAI?.isObservedByPlayer ?? false,
      snakeProximity,
      progressionTier: this.progressionTier,
      escapeCountdownSeconds:
        this.escapeCountdownRemaining !== null ? Math.ceil(this.escapeCountdownRemaining) : null,
      escapeCountdownMax:
        this.escapeCountdownRemaining !== null ? this.escapeCountdownMax : null,
      swallowProgress: capHud?.progress ?? 0,
      capturePhase: capHud?.phase ?? 'inactive',
      captureDarkness: capHud?.darkness ?? 0,
      captureBiteFlash: capHud?.biteFlash ?? 0,
      elapsedSeconds: Math.floor(this.runTime),
      bestEscapeSeconds: this.bestEscapeSeconds,
      playerMapX: this.player?.position.x ?? 0,
      playerMapZ: this.player?.position.z ?? 42,
      playerYaw: this.player?.yaw ?? Math.PI,
      pointerLocked: this.player?.pointerLocked ?? false,
      statusBanner,
      elevator: this.school?.elevator.getHudState() ?? {
        insideCabin: false,
        currentFloor: 1,
        displayFloor: 1,
        targetFloor: 1,
        phase: 'idle',
        doorsOpen: true,
      },
      touchMode: this.touchMode,
      quality: this.quality,
      muted: this.audio.isMuted(),
      clues: [...(this.puzzleSystem?.collectedClues ?? [])],
      activePuzzle: this.puzzleSystem?.toActivePuzzleState(this.activePuzzle) ?? null,
      puzzlesSolved: this.puzzleSystem?.getSolvedCount() ?? 0,
      totalPuzzles: this.puzzleSystem?.terminals.length ?? 2,
      difficultyLevel: this.difficultyLevel,
      trapStunProgress: this.trapStunProgress,
      powerOutageActive: this.horrorDirector.isPowerOutageActive(),
      fogIntensity: this.currentFogIntensity,
      hidingSuspicion: this.player?.isHiding
        ? this.snakeAI?.getHidingSpotSuspicion(this.player.activeHidingSpotId) ?? 0
        : 0,
      batteryPct: this.player?.batteryPct ?? 100,
      spareBatteries: this.player?.spareBatteries ?? 0,
      flashlightFlickering: this.player?.flashlightFlickering ?? false,
      hasPhone: this.phoneController.hasPhone,
      phoneOpen: this.phoneController.phoneOpen,
      phoneRinging: this.phoneController.phoneRinging,
      unreadMessages: this.phoneController.getUnreadCount(),
      phoneMessages: [...this.phoneController.messages],
      latestPhoneToast: this.phoneController.latestToast,
      cursedKeysCollected: this.cursedKeysCollected,
      totalCursedKeys: this.psychCollectibles?.cursedKeys.length ?? 2,
      bellEventActive: this.horrorDirector.isBellEventActive(),
      silentHuntActive: this.snakeAI?.isSilentHunting() ?? false,
      mirrorGlitchIntensity: this.hauntedMirrors?.activeGlitchIntensity ?? 0,
      deathVariant: capHud?.phase !== 'inactive' ? capHud?.variant : this.lastDeathVariant,
    });
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    let polls = 0;
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED && polls < 40) {
        polls++;
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.captureCinematic?.onResize(this.camera.aspect, this.camera.far);
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.computePixelRatio());
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.phase === 'playing' && this.phoneController.phoneOpen) {
      if (e.code === 'Escape' || e.code === 'KeyP' || e.code === 'KeyT') {
        e.preventDefault();
        this.closePhoneModal();
        return;
      }
    }
    if (e.code === 'Escape') {
      if (this.phase === 'playing') {
        if (this.activePuzzle) {
          this.closePuzzleModal();
        } else {
          this.pauseGame();
        }
      } else if (this.phase === 'paused') {
        this.resumeGame();
      }
    }
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.onContextIssue(true);
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
    this.onContextIssue(false);
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.player?.dispose();
    this.playerAvatar?.dispose();
    this.captureCinematic?.dispose();
    this.shadowWatcher?.dispose();
    this.watchingShadow?.dispose();
    this.hauntedMirrors?.dispose();
    this.changingWallMessages?.dispose();
    this.psychCollectibles?.dispose();
    this.changingCorridors?.dispose();
    this.ceilingCollapses?.dispose();
    this.surfaceHazards?.dispose();
    this.puzzleSystem?.dispose();
    this.hallwayTraps?.dispose();
    this.hauntedDoll?.dispose();
    this.fogMistGeo?.dispose();
    this.fogMistMat?.dispose();
    this.fogMistTex?.dispose();
    this.snakeModel?.dispose();
    this.school?.dispose();
    this.materials?.dispose();
    this.textures?.dispose();
    this.envRT?.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
