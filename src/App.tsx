/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ControlsCustomizerModal } from './components/ControlsCustomizerModal';
import { DocumentReaderModal } from './components/DocumentReaderModal';
import { GameHUD } from './components/GameHUD';
import { LoadingScreen } from './components/LoadingScreen';
import { PauseModal } from './components/PauseModal';
import { PhoneModal } from './components/PhoneModal';
import { PuzzleModal } from './components/PuzzleModal';
import { SchoolMapModal } from './components/SchoolMapModal';
import { SurveillanceModal } from './components/SurveillanceModal';
import { TitleScreen } from './components/TitleScreen';
import {
  GameEngine,
  readSavedDifficulty,
  readSavedQuality,
} from './game/engine/GameEngine';
import {
  DifficultyMode,
  GraphicsQuality,
  HudSnapshot,
  PhoneAppId,
  PhoneSettings,
  ReadableDocument,
} from './game/types';
import {
  loadTouchControlsConfig,
  resetTouchControlsConfig,
  saveTouchControlsConfig,
  TouchControlsConfig,
} from './game/ui/controlsLayout';

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

const DEFAULT_QUALITY: GraphicsQuality = detectTouchDevice() ? 'low' : 'medium';

function getInitialQuality(): GraphicsQuality {
  if (typeof window !== 'undefined') {
    const qParam = new URLSearchParams(window.location.search).get('quality');
    if (qParam === 'low' || qParam === 'medium' || qParam === 'high') {
      return qParam;
    }
  }
  return readSavedQuality(DEFAULT_QUALITY);
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'loading',
  loadingProgress: 0,
  loadingStage: 'Initializing renderer…',
  isEntering: false,
  difficultyMode: readSavedDifficulty(),
  floor: 1,
  zoneName: 'Reception & Main Exit',
  flashlightOn: true,
  isSprinting: false,
  isCrouching: false,
  isHiding: false,
  hidingPhase: 'none',
  interactKind: 'none',
  keycardsCollected: 0,
  totalKeycards: 3,
  collectedKeycardFloors: [],
  progressionTier: 0,
  escapeCountdownSeconds: null,
  escapeCountdownMax: null,
  promptText: null,
  snakeAlertState: 'search',
  snakeObserved: false,
  snakeProximity: 0,
  swallowProgress: 0,
  capturePhase: 'inactive',
  captureDarkness: 0,
  captureBiteFlash: 0,
  elapsedSeconds: 0,
  bestEscapeSeconds: null,
  playerMapX: 0,
  playerMapZ: 42,
  playerYaw: Math.PI,
  pointerLocked: false,
  statusBanner: null,
  elevator: {
    insideCabin: false,
    currentFloor: 1,
    displayFloor: 1,
    targetFloor: 1,
    phase: 'idle',
    doorsOpen: true,
  },
  touchMode: detectTouchDevice(),
  quality: getInitialQuality(),
  muted: false,
  clues: [],
  activePuzzle: null,
  puzzlesSolved: 0,
  totalPuzzles: 5,
  difficultyLevel: 0.18,
  trapStunProgress: 0,
  powerOutageActive: false,
  fogIntensity: 0,
  hidingSuspicion: 0,
  batteryPct: 100,
  spareBatteries: 1,
  flashlightFlickering: false,
  hasPhone: true,
  phoneOpen: false,
  phoneRinging: false,
  unreadMessages: 0,
  phoneMessages: [],
  latestPhoneToast: null,
  cursedKeysCollected: 0,
  totalCursedKeys: 2,
  bellEventActive: false,
  silentHuntActive: false,
  mirrorGlitchIntensity: 0,
  deathVariant: null,
  killedBy: 'serpent',
  injury: {
    health: 100,
    maxHealth: 100,
    severity: 'none',
    speedScale: 1,
    limpIntensity: 0,
    medkitsCarried: 1,
    maxMedkits: 3,
    lastHitAt: -999,
  },
  loreDocuments: [],
  totalLoreDocuments: 10,
  surpriseAttackFlash: 0,
  endlessCorridorActive: false,
  surveillance: {
    open: false,
    activeCamId: 'cam_atr_1',
    cams: [],
    decoyCooldownSec: 0,
    doorOverrideActive: false,
    lightsBoostSec: 0,
    snakeDetectedCamId: null,
  },
  activeDocument: null,
  drawerDocs: [],
  totalDrawerDocs: 15,
  drawersSearched: 0,
  totalDrawers: 0,
  cabinetDocs: [],
  cabinetItemsCollected: 0,
  cabinetsOpened: 0,
  totalCabinets: 21,
  phoneActiveApp: 'home',
  phonePhotos: [],
  phoneSettings: {
    vibration: true,
    soundEnabled: true,
    brightness: 0.9,
    nightFilter: true,
    glitchEffects: true,
  },
  phoneVibrating: false,
  phoneGlitchIntensity: 0,
  discoveredZones: ['Reception & Main Foyer'],
};

export default function App() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [uiScale, setUiScale] = useState(1);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [contextLost, setContextLost] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [clueLogOpen, setClueLogOpen] = useState(false);
  const [controlsEditorOpen, setControlsEditorOpen] = useState(false);
  const [touchControlsConfig, setTouchControlsConfig] = useState<TouchControlsConfig>(() =>
    loadTouchControlsConfig()
  );

  const handleSaveControlsConfig = useCallback((next: TouchControlsConfig) => {
    const saved = saveTouchControlsConfig(next);
    setTouchControlsConfig(saved);
  }, []);

  const handleResetControlsConfig = useCallback(() => {
    const reset = resetTouchControlsConfig();
    setTouchControlsConfig(reset);
    return reset;
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const updateScale = () => {
      const w = stage.clientWidth;
      if (w > 0) {
        setUiScale(w / 1280);
      }
    };
    updateScale();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScale) : null;
    ro?.observe(stage);
    window.addEventListener('resize', updateScale);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateScale);
    };
  }, []);

  const handleToggleMap = useCallback(() => {
    setMapOpen((prev) => {
      const next = !prev;
      if (next) {
        setClueLogOpen(false);
        if (document.pointerLockElement) {
          document.exitPointerLock();
        }
      }
      return next;
    });
  }, []);

  const handleToggleClueLog = useCallback(() => {
    setClueLogOpen((prev) => {
      const next = !prev;
      if (next) {
        setMapOpen(false);
        if (document.pointerLockElement) {
          document.exitPointerLock();
        }
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (hud.phase !== 'playing') {
      setMapOpen(false);
      setClueLogOpen(false);
    }
  }, [hud.phase]);

  useEffect(() => {
    if (!mapOpen && !clueLogOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setMapOpen(false);
        setClueLogOpen(false);
      }
    };
    window.addEventListener('keydown', onEsc, true);
    return () => window.removeEventListener('keydown', onEsc, true);
  }, [mapOpen, clueLogOpen]);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const startQuality = getInitialQuality();

    const engine = new GameEngine(
      mount,
      startQuality,
      INITIAL_HUD.touchMode,
      (snapshot) => setHud(snapshot),
      (lost) => setContextLost(lost),
      () => handleToggleMap(),
      () => handleToggleClueLog()
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleToggleMap, handleToggleClueLog]);

  const showcaseParam =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('showcase') : null;
  const hideHudForStudioShowcase =
    showcaseParam === 'front' ||
    showcaseParam === 'face' ||
    showcaseParam === 'side' ||
    showcaseParam === 'full' ||
    showcaseParam === 'school' ||
    showcaseParam === 'corridor' ||
    showcaseParam === 'player_stairs' ||
    showcaseParam === 'snake_stairs';

  const handleStart = useCallback(() => {
    setMapOpen(false);
    setClueLogOpen(false);
    engineRef.current?.startNewGame();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.resumeGame();
  }, []);

  const handlePause = useCallback(() => {
    setMapOpen(false);
    setClueLogOpen(false);
    engineRef.current?.pauseGame();
  }, []);

  const handleReturnTitle = useCallback(() => {
    setMapOpen(false);
    setClueLogOpen(false);
    engineRef.current?.returnToTitle();
  }, []);

  const handleSubmitPuzzle = useCallback((puzzleId: string, answer: string) => {
    if (!engineRef.current) return { ok: false, msg: 'System unavailable' };
    return engineRef.current.submitPuzzleAnswer(puzzleId, answer);
  }, []);

  const handleClosePuzzle = useCallback(() => {
    setClueLogOpen(false);
    engineRef.current?.closePuzzleModal();
  }, []);

  const handleChangeQuality = useCallback((q: GraphicsQuality) => {
    engineRef.current?.setQuality(q);
  }, []);

  const handleChangeDifficulty = useCallback((mode: DifficultyMode) => {
    engineRef.current?.setDifficultyMode(mode);
  }, []);

  const handleToggleTouch = useCallback((enabled: boolean) => {
    engineRef.current?.setTouchMode(enabled);
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleInteract = useCallback(() => {
    engineRef.current?.triggerInteract();
  }, []);

  const handleJump = useCallback(() => {
    engineRef.current?.triggerJump();
  }, []);

  const handleToggleCrouch = useCallback(() => {
    engineRef.current?.toggleCrouch();
  }, []);

  const handleToggleFlashlight = useCallback(() => {
    engineRef.current?.toggleFlashlight();
  }, []);

  const handleTouchMove = useCallback((x: number, y: number, sprint: boolean) => {
    engineRef.current?.setTouchMove(x, y, sprint);
  }, []);

  const handleTouchLook = useCallback((dx: number, dy: number) => {
    engineRef.current?.addTouchLook(dx, dy);
  }, []);

  const handleSelectElevatorFloor = useCallback((floor: 1 | 2 | 3) => {
    engineRef.current?.selectElevatorFloor(floor);
  }, []);

  const handleToggleElevatorDoors = useCallback(() => {
    engineRef.current?.toggleElevatorDoors();
  }, []);

  const handleOpenPhone = useCallback(() => {
    setMapOpen(false);
    setClueLogOpen(false);
    engineRef.current?.togglePhone();
  }, []);

  const handleClosePhone = useCallback(() => {
    engineRef.current?.closePhoneModal();
  }, []);

  const handleSelectPhoneApp = useCallback((app: PhoneAppId) => {
    engineRef.current?.setPhoneApp(app);
  }, []);

  const handleTakePhonePhoto = useCallback(() => {
    engineRef.current?.takePhonePhoto();
  }, []);

  const handleTogglePhoneFlashlight = useCallback(() => {
    engineRef.current?.toggleFlashlightFromPhone();
  }, []);

  const handleUpdatePhoneSettings = useCallback((patch: Partial<PhoneSettings>) => {
    engineRef.current?.updatePhoneSettings(patch);
  }, []);

  const handleReloadBattery = useCallback(() => {
    engineRef.current?.reloadBattery();
  }, []);

  const handleUseMedkit = useCallback(() => {
    engineRef.current?.useMedkit();
  }, []);

  const handleCloseSurveillance = useCallback(() => {
    engineRef.current?.closeSurveillance();
  }, []);

  const handleSelectCctvCamera = useCallback((camId: string) => {
    engineRef.current?.selectCctvCamera(camId);
  }, []);

  const handleTriggerSecurityDecoy = useCallback(() => {
    engineRef.current?.triggerSecurityDecoy();
  }, []);

  const handleToggleSecurityDoorOverride = useCallback(() => {
    engineRef.current?.toggleSecurityDoorOverride();
  }, []);

  const handleTriggerSecurityLightsSurge = useCallback(() => {
    engineRef.current?.triggerSecurityLightsSurge();
  }, []);

  const getSurveillanceFeed = useCallback(() => {
    return engineRef.current?.getSurveillanceFeed() ?? null;
  }, []);

  const handleCloseDocument = useCallback(() => {
    engineRef.current?.closeDocumentModal();
  }, []);

  const handleTurnDocumentPage = useCallback(() => {
    engineRef.current?.playDocumentTurnSound();
  }, []);

  const handleOpenReadableDoc = useCallback((doc: ReadableDocument) => {
    setClueLogOpen(false);
    engineRef.current?.closePhoneModal();
    engineRef.current?.closePuzzleModal();
    engineRef.current?.openDocument(doc);
  }, []);

  return (
    <div ref={stageRef} className="game-stage-16x9 shadow-2xl">
      {/* Isolated WebGL Canvas Container (Strict 16:9 Full HD frame) */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {/* Uniformly Scaled 16:9 UI Stage (identical layout across every phone) */}
      <div
        className="game-ui-stage-16x9"
        style={{ transform: `scale(${uiScale})` }}
      >
        {contextLost && (
          <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#07090b]/95 p-6 text-center">
            <div className="max-w-sm rounded-lg border border-white/15 bg-[#0c1016] p-6">
              <h2 className="font-display text-xl font-bold text-zinc-100">
                Graphics Context Interrupted
              </h2>
              <p className="mt-2 text-sm text-zinc-400">
                Waiting for WebGL graphics context recovery.
              </p>
            </div>
          </div>
        )}

      {hud.phase === 'loading' && (
        <LoadingScreen
          progress={hud.loadingProgress}
          stage={hud.loadingStage}
          isEntering={hud.isEntering}
        />
      )}

      {hud.phase === 'title' && (
        <TitleScreen
          quality={hud.quality}
          difficultyMode={hud.difficultyMode}
          touchMode={hud.touchMode}
          muted={hud.muted}
          isEntering={hud.isEntering}
          bestEscapeSeconds={hud.bestEscapeSeconds}
          onStart={handleStart}
          onChangeQuality={handleChangeQuality}
          onChangeDifficulty={handleChangeDifficulty}
          onToggleTouch={handleToggleTouch}
          onToggleMute={handleToggleMute}
          onOpenControlsCustomizer={() => setControlsEditorOpen(true)}
        />
      )}

      {hud.phase === 'playing' && !hideHudForStudioShowcase && (
        <GameHUD
          hud={hud}
          touchControlsConfig={touchControlsConfig}
          onPause={handlePause}
          onOpenMap={handleToggleMap}
          onOpenClues={handleToggleClueLog}
          onOpenPhone={handleOpenPhone}
          onReloadBattery={handleReloadBattery}
          onUseMedkit={handleUseMedkit}
          onToggleMute={handleToggleMute}
          onInteract={handleInteract}
          onJump={handleJump}
          onToggleCrouch={handleToggleCrouch}
          onToggleFlashlight={handleToggleFlashlight}
          onTouchMove={handleTouchMove}
          onTouchLook={handleTouchLook}
          onSelectElevatorFloor={handleSelectElevatorFloor}
          onToggleElevatorDoors={handleToggleElevatorDoors}
        />
      )}

      {hud.phase === 'playing' && mapOpen && (
        <SchoolMapModal hud={hud} onClose={() => setMapOpen(false)} />
      )}

      {hud.phase === 'playing' && hud.phoneOpen && (
        <PhoneModal
          hud={hud}
          onSelectApp={handleSelectPhoneApp}
          onTakePhoto={handleTakePhonePhoto}
          onToggleFlashlight={handleTogglePhoneFlashlight}
          onReloadBattery={handleReloadBattery}
          onUseMedkit={handleUseMedkit}
          onUpdateSettings={handleUpdatePhoneSettings}
          onOpenDocument={handleOpenReadableDoc}
          onClose={handleClosePhone}
        />
      )}

      {hud.phase === 'playing' && hud.surveillance?.open && (
        <SurveillanceModal
          surveillance={hud.surveillance}
          getFeed={getSurveillanceFeed}
          onSelectCamera={handleSelectCctvCamera}
          onTriggerDecoy={handleTriggerSecurityDecoy}
          onToggleDoorOverride={handleToggleSecurityDoorOverride}
          onTriggerLightsSurge={handleTriggerSecurityLightsSurge}
          onClose={handleCloseSurveillance}
        />
      )}

      {hud.phase === 'playing' && (hud.activePuzzle || clueLogOpen) && !hud.activeDocument && (
        <PuzzleModal
          activePuzzle={hud.activePuzzle ?? null}
          clueLogOpen={clueLogOpen}
          clues={hud.clues ?? []}
          loreDocuments={hud.loreDocuments ?? []}
          totalLoreDocuments={hud.totalLoreDocuments ?? 10}
          drawerDocs={hud.drawerDocs ?? []}
          totalDrawerDocs={hud.totalDrawerDocs ?? 15}
          cabinetDocs={hud.cabinetDocs ?? []}
          puzzlesSolved={hud.puzzlesSolved ?? 0}
          totalPuzzles={hud.totalPuzzles ?? 5}
          onSubmitAnswer={handleSubmitPuzzle}
          onOpenDocument={handleOpenReadableDoc}
          onClose={handleClosePuzzle}
        />
      )}

      {hud.phase === 'playing' && hud.activeDocument && (
        <DocumentReaderModal
          document={hud.activeDocument}
          onTurnPage={handleTurnDocumentPage}
          onClose={handleCloseDocument}
        />
      )}

      {(hud.phase === 'paused' || hud.phase === 'swallowed' || hud.phase === 'escaped') && (
        <PauseModal
          hud={hud}
          onResume={handleResume}
          onRestart={handleStart}
          onReturnTitle={handleReturnTitle}
          onChangeQuality={handleChangeQuality}
          onToggleTouch={handleToggleTouch}
          onToggleMute={handleToggleMute}
          onOpenControlsCustomizer={() => setControlsEditorOpen(true)}
        />
      )}

      {controlsEditorOpen && (
        <ControlsCustomizerModal
          config={touchControlsConfig}
          onSave={handleSaveControlsConfig}
          onReset={handleResetControlsConfig}
          onClose={() => setControlsEditorOpen(false)}
        />
      )}
      </div>
    </div>
  );
}
