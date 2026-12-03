import React, { useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  Flashlight,
  Hand,
  Move,
  PlusSquare,
  RotateCcw,
  Smartphone,
  X,
} from 'lucide-react';
import {
  clampControlPosition,
  cloneDefaultTouchControlsConfig,
  TOUCH_CONTROL_SIZES,
  TouchControlId,
  TouchControlsConfig,
} from '../game/ui/controlsLayout';

interface ControlsCustomizerModalProps {
  config: TouchControlsConfig;
  onSave: (next: TouchControlsConfig) => void;
  onReset: () => TouchControlsConfig;
  onClose: () => void;
}

const CrouchSilhouetteIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <circle cx="13" cy="5.5" r="2.2" />
    <path d="M12.5 8.5 9 12.5l4.5 2.5v5" />
    <path d="M9 12.5 5.5 16.5" />
    <path d="M12.5 10.5h4" />
  </svg>
);

export const ControlsCustomizerModal: React.FC<ControlsCustomizerModalProps> = ({
  config,
  onSave,
  onReset,
  onClose,
}) => {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const [draft, setDraft] = useState<TouchControlsConfig>(() => ({
    opacity: config.opacity,
    positions: {
      stick: { ...config.positions.stick },
      interact: { ...config.positions.interact },
      jump: { ...config.positions.jump },
      crouch: { ...config.positions.crouch },
      flashlight: { ...config.positions.flashlight },
      phone: { ...config.positions.phone },
      medkit: { ...config.positions.medkit },
    },
  }));
  const [activeId, setActiveId] = useState<TouchControlId | null>(null);
  const dragState = useRef<{
    id: TouchControlId;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    scale: number;
  } | null>(null);

  const startDrag = (id: TouchControlId, e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const overlayW = overlayRef.current?.getBoundingClientRect().width || 1280;
    const scale = overlayW / 1280;
    const orig = draft.positions[id];
    setActiveId(id);
    dragState.current = {
      id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: orig.x,
      origY: orig.y,
      scale,
    };
  };

  const moveDrag = (id: TouchControlId, e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragState.current;
    if (!st || st.id !== id || st.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const dx = (e.clientX - st.startClientX) / Math.max(0.1, st.scale);
    const dy = (e.clientY - st.startClientY) / Math.max(0.1, st.scale);
    const clamped = clampControlPosition(id, {
      x: st.origX + dx,
      y: st.origY + dy,
    });
    setDraft((prev) => ({
      ...prev,
      positions: {
        ...prev.positions,
        [id]: clamped,
      },
    }));
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragState.current?.pointerId === e.pointerId) {
      dragState.current = null;
      setActiveId(null);
    }
  };

  const handleReset = () => {
    const fresh = onReset();
    setDraft(fresh ?? cloneDefaultTouchControlsConfig());
  };

  const handleSave = () => {
    onSave(draft);
    onClose();
  };

  const opacityPct = Math.round(draft.opacity * 100);

  const controlSpecs: Array<{
    id: TouchControlId;
    label: string;
    circle?: boolean;
    accentClass: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'interact',
      label: 'Interact',
      circle: true,
      accentClass: 'border-amber-400/75 bg-amber-600/85 text-zinc-950',
      icon: <Hand className="h-4 w-4" />,
    },
    {
      id: 'jump',
      label: 'Jump',
      circle: true,
      accentClass: 'border-white/30 bg-[#0d1117]/88 text-zinc-100',
      icon: <ArrowUp className="h-4 w-4" />,
    },
    {
      id: 'crouch',
      label: 'Crouch',
      circle: true,
      accentClass: 'border-white/30 bg-[#0d1117]/88 text-zinc-100',
      icon: <CrouchSilhouetteIcon className="h-4 w-4" />,
    },
    {
      id: 'flashlight',
      label: 'Light',
      circle: true,
      accentClass: 'border-sky-400/60 bg-sky-500/25 text-sky-200',
      icon: <Flashlight className="h-4 w-4" />,
    },
    {
      id: 'medkit',
      label: 'Medkit',
      circle: true,
      accentClass: 'border-emerald-400/60 bg-emerald-600/80 text-zinc-950',
      icon: <PlusSquare className="h-4 w-4" />,
    },
    {
      id: 'phone',
      label: 'Phone',
      circle: true,
      accentClass: 'border-sky-400/50 bg-[#09121d]/90 text-sky-200',
      icon: <Smartphone className="h-4 w-4" />,
    },
  ];

  return (
    <div
      ref={overlayRef}
      className="pointer-events-auto fixed inset-0 z-50 overflow-hidden bg-[#04060a]/82 backdrop-blur-[2px]"
    >
      {/* Subtle layout alignment grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
      />

      {/* Top Settings Toolbar: Transparency, Reset, Save, Cancel */}
      <div className="relative z-20 mx-auto mt-3 flex w-fit max-w-[1160px] flex-wrap items-center justify-center gap-3 rounded-lg border border-white/15 bg-[#0b0f16]/95 px-4 py-2 text-xs text-zinc-100 shadow-2xl">
        <div className="flex items-center gap-1.5 text-amber-300 font-semibold">
          <Move className="h-3.5 w-3.5" />
          <span>Drag Buttons to Move</span>
        </div>

        <div className="h-4 w-px bg-white/15" />

        <label className="flex items-center gap-2.5 text-zinc-300">
          <span className="font-medium">Opacity</span>
          <input
            type="range"
            min={25}
            max={100}
            step={5}
            value={opacityPct}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                opacity: Number(e.target.value) / 100,
              }))
            }
            className="h-1.5 w-32 accent-amber-500 cursor-pointer"
          />
          <span className="font-mono-num w-9 text-right text-amber-300 font-semibold">
            {opacityPct}%
          </span>
        </label>

        <div className="h-4 w-px bg-white/15" />

        <button
          type="button"
          onClick={handleReset}
          className="flex h-8 items-center gap-1.5 rounded border border-white/15 bg-[#131924] px-3 font-medium text-zinc-200 transition-colors hover:border-white/30 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset</span>
        </button>

        <button
          type="button"
          onClick={handleSave}
          className="flex h-8 items-center gap-1.5 rounded bg-amber-600 px-3.5 font-semibold text-zinc-950 transition-colors hover:bg-amber-500"
        >
          <Check className="h-3.5 w-3.5" />
          <span>Save</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cancel Controls Editing"
          className="flex h-8 w-8 items-center justify-center rounded border border-white/15 bg-[#131924] text-zinc-300 transition-colors hover:border-white/30 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Draggable Virtual Thumbstick Preview */}
      <div
        onPointerDown={(e) => startDrag('stick', e)}
        onPointerMove={(e) => moveDrag('stick', e)}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        style={{
          left: draft.positions.stick.x,
          top: draft.positions.stick.y,
          width: TOUCH_CONTROL_SIZES.stick.w,
          height: TOUCH_CONTROL_SIZES.stick.h,
          opacity: draft.opacity,
        }}
        className={`absolute z-10 flex cursor-grab touch-none items-center justify-center rounded-full border-2 border-dashed bg-[#0b0e14]/75 active:cursor-grabbing ${
          activeId === 'stick' ? 'border-amber-400 ring-2 ring-amber-400/40' : 'border-white/40'
        }`}
      >
        <div className="h-8 w-8 rounded-full border border-white/40 bg-zinc-200/35" />
        <span className="pointer-events-none absolute -top-5 rounded bg-black/80 px-1.5 py-0.5 text-[9px] font-semibold text-zinc-200">
          Move
        </span>
      </div>

      {/* Draggable Icon Gameplay Buttons Preview */}
      {controlSpecs.map((spec) => {
        const pos = draft.positions[spec.id];
        const size = TOUCH_CONTROL_SIZES[spec.id];
        const isActive = activeId === spec.id;
        return (
          <div
            key={spec.id}
            onPointerDown={(e) => startDrag(spec.id, e)}
            onPointerMove={(e) => moveDrag(spec.id, e)}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            style={{
              left: pos.x,
              top: pos.y,
              width: size.w,
              height: size.h,
              opacity: draft.opacity,
            }}
            className={`absolute z-10 flex cursor-grab touch-none items-center justify-center rounded-full border active:cursor-grabbing ${
              spec.accentClass
            } ${isActive ? 'ring-2 ring-amber-400 border-amber-300' : 'border-dashed'}`}
          >
            {spec.icon}
            <span className="pointer-events-none absolute -top-5 rounded bg-black/85 px-1.5 py-0.5 text-[9px] font-semibold whitespace-nowrap text-zinc-200">
              {spec.label}
            </span>
          </div>
        );
      })}
    </div>
  );
};
