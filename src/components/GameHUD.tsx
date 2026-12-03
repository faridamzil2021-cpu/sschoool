import React, { useRef } from 'react';
import {
  ArrowUp,
  BatteryCharging,
  BookOpen,
  ChevronsUpDown,
  DoorClosed,
  DoorOpen,
  EyeOff,
  FileText,
  Flame,
  Flashlight,
  Hand,
  HeartPulse,
  KeyRound,
  LogOut,
  Map as MapIcon,
  Pause,
  PlusSquare,
  Smartphone,
  Terminal,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HudSnapshot, InteractActionKind } from '../game/types';
import {
  TOUCH_CONTROL_SIZES,
  TouchControlsConfig,
} from '../game/ui/controlsLayout';

const CrouchSilhouetteIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <circle cx="13" cy="5.5" r="2.2" />
    <path d="M12.5 8.5 9 12.5l4.5 2.5v5" />
    <path d="M9 12.5 5.5 16.5" />
    <path d="M12.5 10.5h4" />
  </svg>
);

function renderInteractIcon(kind: InteractActionKind): React.ReactNode {
  switch (kind) {
    case 'hide':
    case 'hide_spot':
      return <EyeOff className="h-4 w-4" />;
    case 'exit_locker':
      return <LogOut className="h-4 w-4" />;
    case 'keycard':
    case 'fake_keycard':
    case 'cursed_key':
      return <KeyRound className="h-4 w-4" />;
    case 'medkit':
      return <PlusSquare className="h-4 w-4" />;
    case 'battery':
      return <BatteryCharging className="h-4 w-4" />;
    case 'phone':
      return <Smartphone className="h-4 w-4" />;
    case 'lore_doc':
    case 'clue_note':
      return <FileText className="h-4 w-4" />;
    case 'cctv_console':
      return <Video className="h-4 w-4" />;
    case 'puzzle_terminal':
    case 'lab_device':
      return <Terminal className="h-4 w-4" />;
    case 'elevator_call':
    case 'elevator_panel':
      return <ChevronsUpDown className="h-4 w-4" />;
    case 'drawer_close':
    case 'cabinet_close':
      return <DoorClosed className="h-4 w-4" />;
    case 'door':
    case 'secret_bookcase':
    case 'basement_door':
    case 'drawer_open':
    case 'cabinet_open':
      return <DoorOpen className="h-4 w-4" />;
    case 'endless_clue':
      return <Flame className="h-4 w-4" />;
    default:
      return <Hand className="h-4 w-4" />;
  }
}

interface GameHUDProps {
  hud: HudSnapshot;
  touchControlsConfig: TouchControlsConfig;
  onPause: () => void;
  onOpenMap: () => void;
  onOpenClues: () => void;
  onOpenPhone: () => void;
  onReloadBattery: () => void;
  onUseMedkit: () => void;
  onToggleMute: () => void;
  onInteract: () => void;
  onJump: () => void;
  onToggleCrouch: () => void;
  onToggleFlashlight: () => void;
  onTouchMove: (x: number, y: number, sprint: boolean) => void;
  onTouchLook: (dx: number, dy: number) => void;
  onSelectElevatorFloor: (floor: 1 | 2 | 3) => void;
  onToggleElevatorDoors: () => void;
}

function formatTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  touchControlsConfig,
  onPause,
  onOpenMap,
  onOpenClues,
  onOpenPhone,
  onReloadBattery,
  onUseMedkit,
  onToggleMute,
  onInteract,
  onJump,
  onToggleCrouch,
  onToggleFlashlight,
  onTouchMove,
  onTouchLook,
  onSelectElevatorFloor,
  onToggleElevatorDoors,
}) => {
  const stickRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const lookPointerId = useRef<number | null>(null);
  const lastLookPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    stickPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateStick(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId) return;
    stickPointerId.current = null;
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
    }
    onTouchMove(0, 0, false);
  };

  const updateStick = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.45;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const nx = dist > 2 ? (dx / dist) * (clamped / maxR) : 0;
    const ny = dist > 2 ? (-dy / dist) * (clamped / maxR) : 0;
    if (knobRef.current) {
      const visualScale = rect.width / Math.max(1, el.offsetWidth);
      const localCap = (el.offsetWidth * 0.34);
      const kx = dist > 2 ? Math.max(-localCap, Math.min(localCap, (dx / dist) * (clamped / visualScale))) : 0;
      const ky = dist > 2 ? Math.max(-localCap, Math.min(localCap, (dy / dist) * (clamped / visualScale))) : 0;
      knobRef.current.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0px)`;
    }
    onTouchMove(nx, ny, dist > maxR * 0.85);
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    lookPointerId.current = e.pointerId;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const dx = e.clientX - lastLookPos.current.x;
    const dy = e.clientY - lastLookPos.current.y;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
    onTouchLook(dx, dy);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current === e.pointerId) {
      lookPointerId.current = null;
    }
  };

  const tensionOpacity = Math.min(
    0.65,
    hud.snakeProximity * 0.45 + (hud.snakeAlertState === 'chase' ? 0.22 : 0)
  );
  const isCinematicGrab = hud.capturePhase !== 'inactive';
  const touchOpacity = touchControlsConfig.opacity;
  const controlPos = touchControlsConfig.positions;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Danger Proximity Vignette */}
      {!isCinematicGrab && tensionOpacity > 0.04 && (
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-200"
          style={{
            opacity: tensionOpacity,
            background:
              'radial-gradient(circle at center, transparent 48%, rgba(153, 27, 27, 0.72) 100%)',
          }}
        />
      )}

      {/* Subtle Peripheral Locker Enclosure Shadow (leaves center open to see through 3D locker vents) */}
      {!isCinematicGrab && hud.isHiding && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at center, transparent 36%, rgba(5, 7, 10, 0.86) 82%)',
          }}
        />
      )}

      {/* Trap Stagger / Shock Edge Vignette */}
      {!isCinematicGrab && (hud.trapStunProgress ?? 0) > 0.05 && (
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-150"
          style={{
            opacity: Math.min(0.65, (hud.trapStunProgress ?? 0) * 0.65),
            background:
              'radial-gradient(circle at center, transparent 42%, rgba(217, 119, 6, 0.72) 100%)',
          }}
        />
      )}

      {/* Haunted Mirror Anomaly Scanline / Edge Distortion Vignette */}
      {!isCinematicGrab && (hud.mirrorGlitchIntensity ?? 0) > 0.08 && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            opacity: Math.min(0.55, (hud.mirrorGlitchIntensity ?? 0) * 0.55),
            background:
              'repeating-linear-gradient(0deg, rgba(148,163,184,0.08) 0px, rgba(148,163,184,0.08) 2px, transparent 2px, transparent 6px)',
          }}
        />
      )}

      {/* Surprise Attack Bite Flash & Severe Injury Pulse */}
      {!isCinematicGrab && (hud.surpriseAttackFlash ?? 0) > 0.02 && (
        <div
          className="pointer-events-none absolute inset-0 bg-[#7f0a12]"
          style={{ opacity: Math.min(0.62, (hud.surpriseAttackFlash ?? 0) * 0.62) }}
        />
      )}
      {!isCinematicGrab && (hud.injury?.health ?? 100) < 70 && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            opacity: Math.min(0.45, ((100 - (hud.injury?.health ?? 100)) / 100) * 0.52),
            background:
              'radial-gradient(circle at center, transparent 52%, rgba(127, 29, 29, 0.78) 100%)',
          }}
        />
      )}

      {/* Endless Corridor Spatial Distortion Vignette */}
      {!isCinematicGrab && hud.endlessCorridorActive && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at center, transparent 44%, rgba(69, 10, 18, 0.55) 100%)',
          }}
        />
      )}

      {/* 5-Phase Terrifying Cinematic Horror Capture Overlay */}
      {isCinematicGrab && (() => {
        const sp = hud.swallowProgress;
        const barBlend = Math.min(1, sp / 0.14);
        const bitePulse = hud.captureBiteFlash;
        const darkness = hud.captureDarkness;
        const barPx = `${(barBlend * 8.5).toFixed(2)}%`;
        const strobePulse = 0.25 + 0.75 * Math.abs(Math.sin(sp * 58));
        const jawClose =
          hud.capturePhase === 'phase3_attack'
            ? Math.min(1, Math.max(0, (sp - 0.50) / 0.16))
            : hud.capturePhase === 'phase4_swallow' || hud.capturePhase === 'phase5_ending'
            ? 1
            : 0;
        return (
          <>
            {/* Visceral Blood Vignette & Pulsing Strobe */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                opacity: Math.min(0.96, 0.38 + sp * 0.58 + bitePulse * 0.42),
                background:
                  'radial-gradient(circle at center, transparent 18%, rgba(122, 6, 14, 0.88) 72%, rgba(28, 0, 4, 0.98) 100%)',
              }}
            />

            {/* Arterial Blood Veins & Terror Vignette SVG */}
            <svg
              viewBox="0 0 1280 720"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full"
              style={{
                opacity: Math.min(0.95, (0.35 + sp * 0.65) * (0.72 + strobePulse * 0.28)),
              }}
            >
              <g stroke="#7f0912" strokeLinecap="round" fill="none" opacity="0.85">
                <path d="M0,45 Q140,85 260,185 T420,280" strokeWidth="5" />
                <path d="M85,0 Q135,120 195,210 T310,330" strokeWidth="3.5" />
                <path d="M1280,60 Q1120,105 995,205 T840,295" strokeWidth="5.5" />
                <path d="M1180,0 Q1120,130 1055,230 T945,345" strokeWidth="3.2" />
                <path d="M0,675 Q150,625 275,520 T440,440" strokeWidth="5.5" />
                <path d="M110,720 Q165,595 230,505 T335,410" strokeWidth="3.4" />
                <path d="M1280,665 Q1110,615 980,505 T830,425" strokeWidth="5" />
                <path d="M1175,720 Q1115,590 1045,495 T930,400" strokeWidth="3.5" />
              </g>
              <g stroke="#b91c1c" strokeLinecap="round" fill="none" opacity="0.55">
                <path d="M360,120 L485,295 M395,95 L520,275 M430,85 L550,255" strokeWidth="2.5" />
                <path d="M920,115 L790,295 M885,90 L760,270" strokeWidth="2.5" />
              </g>
            </svg>

            {/* Closing Giant Jaw Fang Silhouettes During Strike Lunge */}
            {jawClose > 0.02 && (
              <svg
                viewBox="0 0 1280 720"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full"
                style={{ opacity: Math.min(0.95, jawClose * 1.1) }}
              >
                <path
                  d={`M0,0 L1280,0 L1280,${110 * jawClose} L1120,${180 * jawClose} L1010,${95 * jawClose} L870,${280 * jawClose} L760,${115 * jawClose} L640,${215 * jawClose} L520,${115 * jawClose} L410,${280 * jawClose} L270,${95 * jawClose} L160,${180 * jawClose} L0,${110 * jawClose} Z`}
                  fill="#050002"
                />
                <path
                  d={`M0,720 L1280,720 L1280,${720 - 110 * jawClose} L1140,${720 - 190 * jawClose} L995,${720 - 95 * jawClose} L860,${720 - 255 * jawClose} L745,${720 - 110 * jawClose} L640,${720 - 210 * jawClose} L535,${720 - 110 * jawClose} L420,${720 - 255 * jawClose} L285,${720 - 95 * jawClose} L140,${720 - 190 * jawClose} L0,${720 - 110 * jawClose} Z`}
                  fill="#050002"
                />
              </svg>
            )}

            {/* Visceral Horror Crimson Strobe & Bite Flash */}
            {(hud.capturePhase === 'phase1_grab' || hud.capturePhase === 'phase2_closeup') && (
              <div
                className="pointer-events-none absolute inset-0 bg-[#6e040c]"
                style={{ opacity: strobePulse * 0.16 }}
              />
            )}
            {bitePulse > 0.02 && (
              <div
                className="pointer-events-none absolute inset-0 bg-[#7f050d]"
                style={{ opacity: Math.min(0.75, bitePulse * 0.78) }}
              />
            )}
            {darkness > 0.01 && (
              <div
                className="pointer-events-none absolute inset-0 bg-[#040001]"
                style={{ opacity: darkness }}
              />
            )}
            <div
              className="pointer-events-none absolute inset-x-0 top-0 bg-black"
              style={{ height: barPx }}
            />
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 bg-black"
              style={{ height: barPx }}
            />
          </>
        );
      })()}

      {/* Top Perimeter Cluster */}
      {!isCinematicGrab && (
      <div className="relative z-20 flex items-start justify-between p-3.5">
        {/* Floor, Zone & Timer Badge (No Pop-up Alerts) */}
        <div className="rounded-md border border-white/10 bg-[#090c10]/82 px-3 py-1.5 text-[11px] text-zinc-200">
          <div className="flex items-center gap-2 font-medium">
            <span className="text-amber-400">
              {hud.floor === 0 ? 'Floor B' : `Floor ${hud.floor}`}
            </span>
            <span aria-hidden="true" className="text-zinc-500">·</span>
            <span>{hud.zoneName}</span>
            <span aria-hidden="true" className="text-zinc-500">·</span>
            <span className="font-mono-num text-zinc-400">{formatTime(hud.elapsedSeconds)}</span>
            <span
              className={`rounded border px-1.5 py-0.5 text-[10px] font-bold tracking-wider uppercase ${
                hud.difficultyMode === 'nightmare'
                  ? 'border-red-500/60 bg-red-950/60 text-red-300'
                  : 'border-amber-500/35 bg-amber-950/35 text-amber-300'
              }`}
            >
              {hud.difficultyMode}
            </span>
          </div>
        </div>

        {/* Keycards & Icon-Only Clues/Map/Audio/Pause Actions */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <div className="flex h-8 items-center gap-2 rounded-md border border-white/10 bg-[#090c10]/85 px-2.5 text-[11px] font-medium text-zinc-100">
            <svg viewBox="0 0 20 14" className="h-3 w-4 text-sky-400" fill="none" aria-hidden="true">
              <rect x="1" y="1" width="18" height="12" rx="2" stroke="currentColor" strokeWidth="1.6" />
              <line x1="1" y1="5" x2="19" y2="5" stroke="currentColor" strokeWidth="1.6" />
            </svg>
            <span className="font-mono-num">
              {hud.keycardsCollected}/{hud.totalKeycards}
            </span>
            <span aria-hidden="true" className="text-zinc-600">|</span>
            <span className="flex items-center gap-1 text-[10px]">
              {([1, 2, 3] as const).map((fl) => {
                const got = hud.collectedKeycardFloors.includes(fl);
                return (
                  <span
                    key={fl}
                    className={got ? 'font-semibold text-sky-400' : 'text-zinc-500'}
                  >
                    {fl}F
                  </span>
                );
              })}
            </span>
          </div>

          {(hud.cursedKeysCollected ?? 0) > 0 && (
            <div
              title="Cursed Relics Collected"
              className="flex h-8 items-center gap-1 rounded-md border border-red-500/30 bg-[#15080b]/88 px-2 text-[11px] font-medium text-red-200"
            >
              <Flame className="h-3 w-3 text-red-400" />
              <span className="font-mono-num">
                {hud.cursedKeysCollected}/{hud.totalCursedKeys ?? 2}
              </span>
            </div>
          )}

          {hud.hasPhone && (
            <button
              type="button"
              onClick={onOpenPhone}
              aria-label="Open Smartphone"
              title="Smartphone (P)"
              className={`relative flex h-8 w-8 items-center justify-center rounded-md border transition-colors ${
                hud.phoneRinging
                  ? 'border-red-500/70 bg-[#1b0a0d] text-red-200'
                  : hud.phoneVibrating
                  ? 'border-amber-400/70 bg-[#1a130b] text-amber-200'
                  : 'border-white/10 bg-[#090c10]/85 text-zinc-200 hover:border-white/25 hover:text-white'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5 text-sky-400" />
              {(hud.unreadMessages ?? 0) > 0 && (
                <span className="font-mono-num absolute -top-1 -right-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-sky-500 px-0.5 text-[8px] font-bold text-zinc-950">
                  {hud.unreadMessages}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenClues}
            aria-label="Open Investigation Clues"
            title="Clues & Lore Files (J)"
            className="flex h-8 items-center justify-center gap-1 rounded-md border border-white/10 bg-[#090c10]/85 px-2 text-[11px] font-medium text-zinc-200 transition-colors hover:border-white/25 hover:text-white"
          >
            <BookOpen className="h-3.5 w-3.5 text-amber-400" />
            {!hud.touchMode && (
              <span className="font-mono-num">
                {hud.clues?.length ?? 0}/14
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenMap}
            aria-label="Open School Blueprint Map"
            title="School Map (M)"
            className="flex h-8 items-center justify-center gap-1 rounded-md border border-white/10 bg-[#090c10]/85 px-2 text-[11px] font-medium text-zinc-200 transition-colors hover:border-white/25 hover:text-white"
          >
            <MapIcon className="h-3.5 w-3.5" />
            {!hud.touchMode && <span>Map</span>}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={hud.muted ? 'Unmute Audio' : 'Mute Audio'}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-white/10 bg-[#090c10]/85 text-zinc-200 transition-colors hover:border-white/25 hover:text-white"
          >
            {hud.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={onPause}
            aria-label="Pause Game"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-white/10 bg-[#090c10]/85 text-zinc-200 transition-colors hover:border-white/25 hover:text-white"
          >
            <Pause className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      )}

      {/* Key 3 Final Escape Countdown */}
      {!isCinematicGrab && hud.escapeCountdownSeconds !== null && hud.escapeCountdownMax !== null && (
        <div className="pointer-events-none absolute top-3.5 left-1/2 flex w-full max-w-xs -translate-x-1/2 justify-center px-4">
          <div
            className={`w-full min-w-[210px] rounded-md border px-3.5 py-2 text-center shadow-2xl ${
              hud.escapeCountdownSeconds <= 15
                ? 'animate-pulse border-red-500/80 bg-[#1c0609]/92 text-red-100'
                : 'border-red-500/45 bg-[#12070a]/88 text-red-100'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-[10px] font-bold tracking-widest text-red-300 uppercase">
                Exit Countdown
              </span>
              <span
                className={`font-mono-num text-base font-bold ${
                  hud.escapeCountdownSeconds <= 15 ? 'text-red-400' : 'text-amber-300'
                }`}
              >
                {formatTime(hud.escapeCountdownSeconds)}
              </span>
            </div>
            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-black/50">
              <div
                className={`h-full transition-[width] duration-150 ${
                  hud.escapeCountdownSeconds <= 15 ? 'bg-red-500' : 'bg-amber-400'
                }`}
                style={{
                  width: `${Math.max(
                    0,
                    Math.min(100, (hud.escapeCountdownSeconds / Math.max(1, hud.escapeCountdownMax)) * 100)
                  )}%`,
                }}
              />
            </div>
            <div className="mt-1 text-[10px] font-medium text-red-200/85">
              Unlock 1F South Main Exit
            </div>
          </div>
        </div>
      )}

      {/* Center Crosshair & Interaction Prompt */}
      {hud.swallowProgress === 0 && !hud.activeDocument && hud.hidingPhase !== 'entering' && hud.hidingPhase !== 'exiting' && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <div className="h-1.5 w-1.5 rounded-full bg-white/75 shadow-[0_0_4px_rgba(0,0,0,0.9)]" />
          {!hud.touchMode && hud.promptText && (
            <div className="mt-5 rounded-md border border-white/15 bg-[#090c10]/88 px-3.5 py-1.5 text-xs font-medium text-zinc-100">
              {hud.promptText}
            </div>
          )}
        </div>
      )}

      {/* Touch Look Surface (Right Area of Screen when Touch Mode enabled) */}
      {!isCinematicGrab && hud.touchMode && (
        <div
          onPointerDown={handleLookDown}
          onPointerMove={handleLookMove}
          onPointerUp={handleLookUp}
          onPointerCancel={handleLookUp}
          className="pointer-events-auto absolute inset-y-12 right-0 left-1/3 z-0"
        />
      )}

      {/* Compact Status Readout: Top-Left under badge in Touch Mode so dragged buttons never collide */}
      {!isCinematicGrab && (
      <div
        className={`pointer-events-none absolute flex flex-col gap-1 ${
          hud.touchMode ? 'top-[50px] left-3.5 w-[166px]' : 'bottom-4 left-4'
        }`}
      >
        {hud.injury && (
          <div
            className={`rounded-md border border-white/10 bg-[#090c10]/86 text-zinc-200 ${
              hud.touchMode ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-[10px]">
              <span className="flex items-center gap-1 font-medium">
                <HeartPulse
                  className={`h-3 w-3 ${
                    hud.injury.health <= 35
                      ? 'text-red-400'
                      : hud.injury.health <= 70
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                  }`}
                />
                <span className="font-mono-num font-semibold">
                  {Math.ceil(hud.injury.health)}/100 HP
                </span>
                {hud.injury.severity !== 'none' && !hud.touchMode && (
                  <span className="text-[10px] font-semibold text-red-300 uppercase">
                    · {hud.injury.severity}
                  </span>
                )}
              </span>
              <span className="font-mono-num text-[10px] text-zinc-400">
                Kits:{hud.injury.medkitsCarried}/{hud.injury.maxMedkits}
              </span>
            </div>
            <div
              className={`mt-1 overflow-hidden rounded-sm bg-white/10 ${
                hud.touchMode ? 'h-1 w-full' : 'h-1.5 w-36'
              }`}
            >
              <div
                className={`h-full transition-[width] duration-150 ${
                  hud.injury.health <= 35
                    ? 'bg-red-500'
                    : hud.injury.health <= 70
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, hud.injury.health))}%` }}
              />
            </div>
            {!hud.touchMode && hud.injury.health < 100 && hud.injury.medkitsCarried > 0 && (
              <button
                type="button"
                onClick={onUseMedkit}
                className="pointer-events-auto mt-1.5 flex items-center gap-1 rounded border border-emerald-500/45 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
              >
                <PlusSquare className="h-3 w-3" />
                <span>Use Medkit (H)</span>
              </button>
            )}
          </div>
        )}

        <div
          className={`rounded-md border border-white/10 bg-[#090c10]/86 text-zinc-300 ${
            hud.touchMode ? 'px-2.5 py-1.5 text-[10px]' : 'px-3 py-2 text-xs'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5 text-[10px] text-zinc-300">
            <span className="truncate">
              {hud.isHiding
                ? 'Hidden'
                : hud.isCrouching
                ? 'Crouch'
                : hud.isSprinting
                ? 'Sprint'
                : 'Stand'}
              {' · '}
              {hud.flashlightOn ? 'Light' : 'Dark'}
            </span>
            <span
              className={`font-mono-num shrink-0 font-semibold ${
                (hud.batteryPct ?? 100) <= 20
                  ? 'text-red-400'
                  : (hud.batteryPct ?? 100) <= 45
                  ? 'text-amber-300'
                  : 'text-emerald-300'
              }`}
            >
              {Math.ceil(hud.batteryPct ?? 100)}%
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <div
              className={`overflow-hidden rounded-sm bg-white/10 ${
                hud.touchMode ? 'h-1 flex-1' : 'h-1.5 w-28'
              }`}
            >
              <div
                className={`h-full transition-[width] duration-150 ${
                  (hud.batteryPct ?? 100) <= 20
                    ? 'bg-red-500'
                    : (hud.batteryPct ?? 100) <= 45
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, hud.batteryPct ?? 100))}%` }}
              />
            </div>
            <span className="font-mono-num text-[9px] text-zinc-400">
              +{hud.spareBatteries ?? 0}
            </span>
          </div>
          {(hud.batteryPct ?? 100) <= 25 && (hud.spareBatteries ?? 0) > 0 && (
            <button
              type="button"
              onClick={onReloadBattery}
              className="pointer-events-auto mt-1 flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/25"
            >
              <BatteryCharging className="h-3 w-3" />
              <span>{hud.touchMode ? 'Reload' : 'Reload Battery (R)'}</span>
            </button>
          )}
        </div>
      </div>
      )}

      {/* Elevator Cabin Floor Panel */}
      {hud.elevator.insideCabin && !hud.isHiding && hud.swallowProgress === 0 && (
        <div
          className={`pointer-events-auto absolute z-20 rounded-lg border bg-[#090d14]/92 text-zinc-100 shadow-2xl ${
            hud.touchMode ? 'right-3.5 top-14 w-40 p-2.5' : 'right-4 bottom-5 w-44 p-3'
          } ${
            hud.elevator.stalled ? 'border-red-500/60' : 'border-sky-400/35'
          }`}
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5 text-[10px]">
            <span className="font-semibold tracking-wider text-zinc-400 uppercase">Elevator</span>
            <span
              className={`font-mono-num font-bold ${
                hud.elevator.stalled ? 'text-red-400' : 'text-sky-300'
              }`}
            >
              {hud.elevator.stalled
                ? `! ${hud.elevator.displayFloor}F`
                : hud.elevator.phase === 'moving'
                ? `${hud.elevator.targetFloor > hud.elevator.displayFloor ? '▲' : '▼'} ${hud.elevator.displayFloor}F`
                : `• ${hud.elevator.displayFloor}F`}
            </span>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-1">
            {([1, 2, 3] as const).map((fl) => {
              const isTarget =
                (hud.elevator.phase === 'moving' || hud.elevator.phase === 'closing') &&
                hud.elevator.targetFloor === fl;
              const isHere = hud.elevator.phase === 'idle' && hud.elevator.displayFloor === fl;
              return (
                <button
                  key={fl}
                  type="button"
                  onClick={() => onSelectElevatorFloor(fl)}
                  className={`flex min-h-[34px] items-center justify-center rounded border text-[11px] font-bold transition-colors active:scale-95 ${
                    isTarget
                      ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                      : isHere
                      ? 'border-sky-400/70 bg-sky-500/25 text-sky-200'
                      : 'border-white/15 bg-[#121824] text-zinc-200 hover:border-white/30'
                  }`}
                >
                  {fl}F
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onToggleElevatorDoors}
            disabled={hud.elevator.phase === 'moving'}
            className={`mt-1.5 flex min-h-[30px] w-full items-center justify-center rounded border bg-[#121824] text-[10px] font-medium transition-colors hover:border-white/30 hover:text-white disabled:opacity-75 ${
              hud.elevator.stalled
                ? 'border-red-500/40 text-red-300'
                : 'border-white/15 text-zinc-300'
            }`}
          >
            {hud.elevator.stalled
              ? 'Lift Stalled — Hold On'
              : hud.elevator.phase === 'moving'
              ? `En route to ${hud.elevator.targetFloor}F`
              : hud.elevator.doorsOpen
              ? 'Close Doors (E)'
              : 'Open Doors (E)'}
          </button>
        </div>
      )}

      {/* Subtle Desktop Mouse Aim Cue when Pointer Not Locked */}
      {!hud.touchMode && !hud.pointerLocked && !hud.isHiding && hud.swallowProgress === 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
          <div className="rounded-md border border-white/10 bg-[#090c10]/78 px-3 py-1.5 text-[11px] text-zinc-400">
            Click viewport to lock mouse aim · M Map · J Clues · H Medkit · R Battery · {hud.hasPhone ? 'P Phone · ' : ''}F Light · Esc Pause
          </div>
        </div>
      )}

      {/* Customizable, Icon-Only Mobile Touch Controls */}
      {!isCinematicGrab && hud.touchMode && (
        <>
          {/* Movable Virtual Thumbstick */}
          <div
            ref={stickRef}
            onPointerDown={handleStickDown}
            onPointerMove={handleStickMove}
            onPointerUp={handleStickUp}
            onPointerCancel={handleStickUp}
            style={{
              left: controlPos.stick.x,
              top: controlPos.stick.y,
              width: TOUCH_CONTROL_SIZES.stick.w,
              height: TOUCH_CONTROL_SIZES.stick.h,
              opacity: touchOpacity,
            }}
            className="pointer-events-auto absolute z-20 flex items-center justify-center rounded-full border border-white/25 bg-[#0b0e14]/70"
          >
            <div
              ref={knobRef}
              className="h-8 w-8 rounded-full border border-white/40 bg-zinc-200/35 transition-transform duration-75 will-change-transform"
            />
          </div>

          {/* Movable Icon-Only Interact Button */}
          <button
            type="button"
            onClick={onInteract}
            aria-label="Interact"
            style={{
              left: controlPos.interact.x,
              top: controlPos.interact.y,
              width: TOUCH_CONTROL_SIZES.interact.w,
              height: TOUCH_CONTROL_SIZES.interact.h,
              opacity: touchOpacity,
            }}
            className="pointer-events-auto absolute z-20 flex items-center justify-center rounded-full border border-amber-400/60 bg-amber-600/90 text-zinc-950 shadow-lg active:scale-95"
          >
            {renderInteractIcon(hud.interactKind)}
          </button>

          {/* Movable Icon-Only Jump Button */}
          <button
            type="button"
            onClick={onJump}
            aria-label="Jump"
            style={{
              left: controlPos.jump.x,
              top: controlPos.jump.y,
              width: TOUCH_CONTROL_SIZES.jump.w,
              height: TOUCH_CONTROL_SIZES.jump.h,
              opacity: touchOpacity,
            }}
            className="pointer-events-auto absolute z-20 flex items-center justify-center rounded-full border border-white/25 bg-[#0d1117]/88 text-zinc-100 shadow-lg active:scale-95"
          >
            <ArrowUp className="h-4 w-4" />
          </button>

          {/* Movable Icon-Only Crouch Button */}
          <button
            type="button"
            onClick={onToggleCrouch}
            aria-label="Toggle Crouch"
            style={{
              left: controlPos.crouch.x,
              top: controlPos.crouch.y,
              width: TOUCH_CONTROL_SIZES.crouch.w,
              height: TOUCH_CONTROL_SIZES.crouch.h,
              opacity: touchOpacity,
            }}
            className={`pointer-events-auto absolute z-20 flex items-center justify-center rounded-full border shadow-lg active:scale-95 ${
              hud.isCrouching
                ? 'border-amber-400 bg-amber-500/30 text-amber-200'
                : 'border-white/25 bg-[#0d1117]/88 text-zinc-100'
            }`}
          >
            <CrouchSilhouetteIcon className="h-4 w-4" />
          </button>

          {/* Movable Icon-Only Flashlight Button */}
          <button
            type="button"
            onClick={onToggleFlashlight}
            aria-label="Toggle Flashlight"
            style={{
              left: controlPos.flashlight.x,
              top: controlPos.flashlight.y,
              width: TOUCH_CONTROL_SIZES.flashlight.w,
              height: TOUCH_CONTROL_SIZES.flashlight.h,
              opacity: touchOpacity,
            }}
            className={`pointer-events-auto absolute z-20 flex items-center justify-center rounded-full border shadow-lg active:scale-95 ${
              hud.flashlightOn
                ? 'border-sky-400/60 bg-sky-500/25 text-sky-200'
                : 'border-white/25 bg-[#0d1117]/88 text-zinc-300'
            }`}
          >
            <Flashlight className="h-4 w-4" />
          </button>

          {/* Movable Icon-Only Smartphone Button */}
          {hud.hasPhone && (
            <button
              type="button"
              onClick={onOpenPhone}
              aria-label="Open Smartphone"
              style={{
                left: controlPos.phone.x,
                top: controlPos.phone.y,
                width: TOUCH_CONTROL_SIZES.phone.w,
                height: TOUCH_CONTROL_SIZES.phone.h,
                opacity: touchOpacity,
              }}
              className={`pointer-events-auto absolute z-20 flex items-center justify-center rounded-full border shadow-lg active:scale-95 ${
                hud.phoneRinging
                  ? 'border-red-500/75 bg-[#1b0a0d] text-red-200'
                  : hud.phoneVibrating
                  ? 'border-amber-400/75 bg-[#1a130b] text-amber-200'
                  : 'border-sky-400/45 bg-[#09121d]/90 text-sky-200'
              }`}
            >
              <Smartphone className="h-4 w-4" />
              {(hud.unreadMessages ?? 0) > 0 && (
                <span className="font-mono-num absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-sky-500 px-1 text-[9px] font-bold text-zinc-950">
                  {hud.unreadMessages}
                </span>
              )}
            </button>
          )}

          {/* Movable Icon-Only Medkit Button */}
          {hud.injury && hud.injury.health < 100 && hud.injury.medkitsCarried > 0 && (
            <button
              type="button"
              onClick={onUseMedkit}
              aria-label="Use Medkit"
              style={{
                left: controlPos.medkit.x,
                top: controlPos.medkit.y,
                width: TOUCH_CONTROL_SIZES.medkit.w,
                height: TOUCH_CONTROL_SIZES.medkit.h,
                opacity: touchOpacity,
              }}
              className="pointer-events-auto absolute z-20 flex items-center justify-center rounded-full border border-emerald-400/60 bg-emerald-600/90 text-zinc-950 shadow-lg active:scale-95"
            >
              <PlusSquare className="h-4 w-4" />
              <span className="font-mono-num absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-zinc-950 px-1 text-[9px] font-bold text-emerald-300 ring-1 ring-emerald-400/50">
                {hud.injury.medkitsCarried}
              </span>
            </button>
          )}
        </>
      )}
    </div>
  );
};
