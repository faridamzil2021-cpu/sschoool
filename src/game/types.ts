import * as THREE from 'three';

export type GamePhase = 'loading' | 'title' | 'playing' | 'paused' | 'swallowed' | 'escaped';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type DifficultyMode = 'hard' | 'nightmare';

/** 0 = Secret Basement (B), 1 = 1F, 2 = 2F, 3 = 3F */
export type FloorId = 0 | 1 | 2 | 3;

export type InjurySeverity = 'none' | 'minor' | 'moderate' | 'severe';

export interface InjuryState {
  health: number; // 0..100
  maxHealth: number;
  severity: InjurySeverity;
  speedScale: number; // Always >= 0.70 so player is never immobilized
  limpIntensity: number; // 0..1 camera/bob sway factor
  medkitsCarried: number;
  maxMedkits: number;
  lastHitAt: number;
}

export type LoreCategory = 'basement' | 'library' | 'lab' | 'security' | 'classroom';

export interface LoreDocumentEntry {
  id: string;
  floor: FloorId;
  locationLabel: string;
  locationLabelAr?: string;
  title: string;
  titleAr?: string;
  category: LoreCategory;
  body: string;
  bodyAr?: string;
  codeClue?: string;
  codeClueAr?: string;
  collected: boolean;
}

export type DocumentSourceKind = 'clue_note' | 'lore_doc' | 'drawer_doc' | 'cabinet_doc';

export interface ReadableDocument {
  id: string;
  sourceKind: DocumentSourceKind;
  floor: FloorId;
  locationLabel: string;
  locationLabelAr: string;
  title: string;
  titleAr: string;
  author?: string;
  authorAr?: string;
  dateLabel?: string;
  stamp?: string;
  bodyEn: string;
  bodyAr: string;
  clueHighlightEn?: string;
  clueHighlightAr?: string;
  isDisturbing?: boolean;
  collected: boolean;
}

export interface CctvCameraSpec {
  id: string;
  label: string;
  floor: FloorId;
  pos: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
  snakeVisible?: boolean;
  interference?: number;
}

export interface SurveillanceHudState {
  open: boolean;
  activeCamId: string;
  cams: CctvCameraSpec[];
  decoyCooldownSec: number;
  doorOverrideActive: boolean;
  lightsBoostSec: number;
  snakeDetectedCamId: string | null;
}

export type SnakeAIState =
  | 'search'
  | 'investigate'
  | 'chase'
  | 'swallow';

export interface AABBCollider {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  blocksSight: boolean;
  /** Optional dynamic reference (e.g., an open door stops blocking) */
  active: boolean;
  tag?: 'wall' | 'door' | 'locker' | 'prop' | 'floor' | 'railing';
}

export interface StairRamp {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Direction along which height increases: 'z+' | 'z-' | 'x+' | 'x-' */
  axis: 'z+' | 'z-' | 'x+' | 'x-';
  bottomY: number;
  topY: number;
}

export interface NavNode {
  id: string;
  x: number;
  y: number;
  z: number;
  floor: FloorId;
  zone: string;
  neighbors: string[];
  /** Search priority in nearby rooms */
  isRoom?: boolean;
}

export interface DoorInteractable {
  id: string;
  label: string;
  pivot: THREE.Group;
  collider: AABBCollider;
  /** World center for interaction distance & snake proximity push */
  center: THREE.Vector3;
  closedAngle: number;
  openAngle: number;
  currentAngle: number;
  targetAngle: number;
  isOpen: boolean;
  isExitDoor?: boolean;
  /** Optional dynamic door system state */
  lockedUntil?: number;
  autoCloseAt?: number;
  neverLock?: boolean;
  lastPassedAt?: number;
  /** Optional puzzle gate (e.g., Secret Library bookcase / Lab containment / Basement vault) */
  lockedByPuzzleId?: string;
  isSlidingSecretDoor?: boolean;
  slideClosedPos?: THREE.Vector3;
  slideOpenPos?: THREE.Vector3;
}

export interface LockerInteractable {
  id: string;
  label: string;
  group: THREE.Group;
  leftDoorPivot: THREE.Group;
  rightDoorPivot: THREE.Group;
  doorAngle: number;
  targetDoorAngle: number;
  collider: AABBCollider;
  /** Standing position inside the locker */
  hidePos: THREE.Vector3;
  /** Facing angle (radians around Y) looking out through locker viewing gap & slits */
  hideYaw: number;
  /** Position right outside open doors before stepping inside */
  approachPos: THREE.Vector3;
  /** Position right in front of the locker when exiting */
  exitPos: THREE.Vector3;
  /** Center of locker for proximity checks */
  center: THREE.Vector3;
}

export interface HideSpotInteractable {
  id: string;
  label: string;
  kind: 'desk' | 'alcove';
  floor: FloorId;
  center: THREE.Vector3;
  hidePos: THREE.Vector3;
  exitPos: THREE.Vector3;
  hideYaw: number;
  collider?: AABBCollider;
}

export interface KeycardInteractable {
  id: string;
  label: string;
  floor: 1 | 2 | 3;
  zone: string;
  mesh: THREE.Group;
  light: THREE.PointLight;
  position: THREE.Vector3;
  collected: boolean;
}

export interface FakeKeycardInteractable {
  id: string;
  label: string;
  floor: FloorId;
  zone: string;
  mesh: THREE.Group;
  position: THREE.Vector3;
  triggered: boolean;
}

export type PuzzleSymbolId = 'serpent' | 'eye' | 'moon' | 'skull' | 'crown';

export interface ClueEntry {
  id: string;
  floor: FloorId;
  locationLabel: string;
  locationLabelAr?: string;
  title: string;
  titleAr?: string;
  body: string;
  bodyAr?: string;
  targetPuzzleId: string;
}

export interface ActivePuzzleState {
  id: string;
  title: string;
  subtitle: string;
  kind: 'keypad' | 'symbol_lock' | 'lab_sequence';
  expectedLength: number;
  solved: boolean;
  errorMsg?: string | null;
}

export type SurfaceHazardKind = 'normal' | 'glass' | 'paper' | 'wood' | 'puddle';

export interface TouchInputState {
  moveX: number;
  moveY: number;
  lookDeltaX: number;
  lookDeltaY: number;
  sprint: boolean;
}

export type CaptureDeathVariant = 'frontal_maul' | 'ambush_behind' | 'drag_and_strike';

export interface PhoneMessageEntry {
  id: string;
  sender: string;
  body: string;
  timestampSec: number;
  kind: 'warning' | 'clue' | 'threat' | 'predictive';
  read: boolean;
}

export type PhoneAppId =
  | 'home'
  | 'messages'
  | 'notes'
  | 'camera'
  | 'flashlight'
  | 'map'
  | 'gallery'
  | 'vitals'
  | 'settings';

export interface PhonePhotoEntry {
  id: string;
  title: string;
  caption: string;
  dataUrl: string | null;
  timestampSec: number;
  floor: FloorId;
  zone: string;
  source: 'camera' | 'discovered';
  clueAnalysis?: string | null;
  detectedTargetId?: string | null;
}

export interface PhoneSettings {
  vibration: boolean;
  soundEnabled: boolean;
  brightness: number;
  nightFilter: boolean;
  glitchEffects: boolean;
}

export type CabinetItemKind =
  | 'battery'
  | 'medkit'
  | 'blood_container'
  | 'healing_supply'
  | 'document'
  | 'clue_slip'
  | 'puzzle_item'
  | 'cursed_key'
  | 'harmless_prop';

export interface StorageCabinetSaveState {
  openedIds: string[];
  collectedItemIds: string[];
}

export type HidingPhase = 'none' | 'entering' | 'hidden' | 'exiting';
export type InteractActionKind =
  | 'none'
  | 'keycard'
  | 'fake_keycard'
  | 'cursed_key'
  | 'battery'
  | 'phone'
  | 'clue_note'
  | 'puzzle_terminal'
  | 'medkit'
  | 'cctv_console'
  | 'lore_doc'
  | 'lab_device'
  | 'secret_bookcase'
  | 'basement_door'
  | 'endless_clue'
  | 'hide'
  | 'hide_spot'
  | 'exit_locker'
  | 'door'
  | 'door_locked'
  | 'exit_locked'
  | 'elevator_call'
  | 'elevator_panel'
  | 'drawer_open'
  | 'drawer_close'
  | 'drawer_loot'
  | 'cabinet_open'
  | 'cabinet_close'
  | 'cabinet_item';

export type ElevatorPhase = 'idle' | 'closing' | 'moving' | 'opening';

export interface ElevatorHudState {
  insideCabin: boolean;
  currentFloor: 1 | 2 | 3;
  displayFloor: 1 | 2 | 3;
  targetFloor: 1 | 2 | 3;
  phase: ElevatorPhase;
  doorsOpen: boolean;
  stalled?: boolean;
}

export type CaptureCinematicPhase =
  | 'inactive'
  | 'phase1_grab'
  | 'phase2_closeup'
  | 'phase3_attack'
  | 'phase4_swallow'
  | 'phase5_ending';

export interface ProtectedKeyRoom {
  floor: FloorId;
  roomNodeId: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  doorPoints: Array<{ x: number; z: number }>;
  isCollected: () => boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  loadingProgress: number;
  loadingStage: string;
  isEntering: boolean;
  difficultyMode: DifficultyMode;
  floor: FloorId;
  zoneName: string;
  flashlightOn: boolean;
  isSprinting: boolean;
  isCrouching: boolean;
  isHiding: boolean;
  hidingPhase: HidingPhase;
  interactKind: InteractActionKind;
  keycardsCollected: number;
  totalKeycards: number;
  collectedKeycardFloors: Array<1 | 2 | 3>;
  progressionTier: 0 | 1 | 2 | 3;
  escapeCountdownSeconds: number | null;
  escapeCountdownMax: number | null;
  promptText: string | null;
  snakeAlertState: SnakeAIState;
  snakeObserved: boolean;
  snakeProximity: number; // 0..1 tension factor
  swallowProgress: number; // 0..1 cinematic capture progress
  capturePhase: CaptureCinematicPhase;
  captureDarkness: number; // 0..1 smooth transition into darkness
  captureBiteFlash: number; // 0..1 visceral impact pulse during attack
  elapsedSeconds: number;
  bestEscapeSeconds: number | null;
  playerMapX: number;
  playerMapZ: number;
  playerYaw: number;
  pointerLocked: boolean;
  statusBanner: string | null;
  elevator: ElevatorHudState;
  touchMode: boolean;
  quality: GraphicsQuality;
  muted: boolean;
  /** Optional extended horror/puzzle/hazard fields */
  clues?: ClueEntry[];
  activePuzzle?: ActivePuzzleState | null;
  puzzlesSolved?: number;
  totalPuzzles?: number;
  difficultyLevel?: number;
  trapStunProgress?: number;
  powerOutageActive?: boolean;
  fogIntensity?: number;
  hidingSuspicion?: number;
  /** Extreme Psychological Horror Update fields */
  batteryPct?: number;
  spareBatteries?: number;
  flashlightFlickering?: boolean;
  hasPhone?: boolean;
  phoneOpen?: boolean;
  phoneRinging?: boolean;
  unreadMessages?: number;
  phoneMessages?: PhoneMessageEntry[];
  latestPhoneToast?: PhoneMessageEntry | null;
  cursedKeysCollected?: number;
  totalCursedKeys?: number;
  bellEventActive?: boolean;
  silentHuntActive?: boolean;
  mirrorGlitchIntensity?: number;
  deathVariant?: CaptureDeathVariant | null;
  killedBy?: 'serpent' | 'stalker';
  /** Hard Mode & 13-Feature Expansion fields */
  injury?: InjuryState;
  loreDocuments?: LoreDocumentEntry[];
  totalLoreDocuments?: number;
  surpriseAttackFlash?: number;
  endlessCorridorActive?: boolean;
  surveillance?: SurveillanceHudState;
  /** Interactive Bilingual Documents & Searchable Drawers */
  activeDocument?: ReadableDocument | null;
  drawerDocs?: ReadableDocument[];
  totalDrawerDocs?: number;
  drawersSearched?: number;
  totalDrawers?: number;
  /** Realistic Storage Cabinets & Always-Owned 7-App Smartphone */
  cabinetDocs?: ReadableDocument[];
  cabinetItemsCollected?: number;
  cabinetsOpened?: number;
  totalCabinets?: number;
  phoneActiveApp?: PhoneAppId;
  phonePhotos?: PhonePhotoEntry[];
  phoneSettings?: PhoneSettings;
  phoneVibrating?: boolean;
  phoneGlitchIntensity?: number;
  discoveredZones?: string[];
}

export const FLOOR_HEIGHT = 5.0; // 4.6m clear ceiling + 0.4m slab
export const BASEMENT_Y = -5.0;
export const PLAYER_STAND_EYE = 1.65;
export const PLAYER_CROUCH_EYE = 0.95;
export const PLAYER_RADIUS = 0.42;
