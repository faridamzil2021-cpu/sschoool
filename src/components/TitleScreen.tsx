import React, { useEffect } from 'react';
import { SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { DifficultyMode, GraphicsQuality } from '../game/types';

interface TitleScreenProps {
  quality: GraphicsQuality;
  difficultyMode: DifficultyMode;
  touchMode: boolean;
  muted: boolean;
  isEntering: boolean;
  bestEscapeSeconds: number | null;
  onStart: () => void;
  onChangeQuality: (q: GraphicsQuality) => void;
  onChangeDifficulty: (mode: DifficultyMode) => void;
  onToggleTouch: (enabled: boolean) => void;
  onToggleMute: () => void;
  onOpenControlsCustomizer: () => void;
}

function formatTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  quality,
  difficultyMode,
  touchMode,
  muted,
  isEntering,
  bestEscapeSeconds,
  onStart,
  onChangeQuality,
  onChangeDifficulty,
  onToggleTouch,
  onToggleMute,
  onOpenControlsCustomizer,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isEntering) return;
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isEntering, onStart]);

  return (
    <div className="pointer-events-auto fixed inset-0 z-20 flex flex-col justify-between overflow-y-auto bg-gradient-to-t from-[#05070a]/90 via-[#05070a]/55 to-[#05070a]/80 p-7">
      {/* Top Bar: Quiet Wordmark & Audio Toggle */}
      <div className="flex items-center justify-between">
        <span className="text-xs tracking-[0.22em] text-zinc-300">
          Blackwood Academy · Lockdown
        </span>
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
          className="flex h-11 w-11 items-center justify-center rounded-md border border-white/15 bg-[#0c1016]/85 text-zinc-200 transition-colors hover:border-white/30 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </button>
      </div>

      {/* Center-Left Focal Title Lockup leaving atrium live scene visible */}
      <div className="mx-auto flex w-full max-w-4xl flex-col items-center text-center">
        <svg
          viewBox="0 0 120 48"
          className="mb-4 h-12 w-28 text-amber-500/90"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 32 C26 12, 42 12, 56 26 C68 38, 86 38, 98 20 L108 16"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M108 16 L116 12 M108 16 L115 21"
            stroke="#dc2626"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="99" cy="18" r="2.2" fill="#f59e0b" />
        </svg>

        <h1 className="font-display text-5xl font-bold tracking-[0.14em] text-zinc-100 drop-shadow-md">
          SNAKE: THE SCHOOL
        </h1>
        <p className="mt-3 max-w-xl text-base leading-relaxed text-zinc-200">
          Three towering stories and a sealed underground sub-level of echoing corridors, hidden
          labs, and locked vaults. Recover all three security keycards and escape before the giant
          serpent corners you.
        </p>

        {/* Primary CTA */}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-4">
          <button
            type="button"
            disabled={isEntering}
            onClick={onStart}
            className="min-h-[48px] rounded-md bg-amber-600 px-8 py-3 text-sm font-semibold tracking-wider text-zinc-950 transition-transform duration-150 hover:bg-amber-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300"
          >
            {isEntering
              ? 'Entering School…'
              : difficultyMode === 'nightmare'
              ? 'Enter School (Nightmare)'
              : 'Enter School (Hard)'}
          </button>
        </div>

        {/* Difficulty, Graphics & Input Mode Selectors */}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-5 text-xs text-zinc-300">
          <div className="flex items-center gap-2">
            <span className="text-zinc-400">Difficulty</span>
            <div className="flex rounded-md border border-white/15 bg-[#0a0d12]/90 p-0.5">
              <button
                type="button"
                onClick={() => onChangeDifficulty('hard')}
                className={`min-h-[40px] rounded px-3.5 py-1 transition-colors ${
                  difficultyMode === 'hard'
                    ? 'bg-amber-500 font-semibold text-zinc-950'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                Hard
              </button>
              <button
                type="button"
                onClick={() => onChangeDifficulty('nightmare')}
                className={`min-h-[40px] rounded px-3.5 py-1 transition-colors ${
                  difficultyMode === 'nightmare'
                    ? 'bg-red-600 font-semibold text-white'
                    : 'text-zinc-300 hover:text-red-300'
                }`}
              >
                Nightmare
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-zinc-400">Graphics</span>
            <div className="flex rounded-md border border-white/15 bg-[#0a0d12]/90 p-0.5">
              {(['low', 'medium', 'high'] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onChangeQuality(q)}
                  className={`min-h-[40px] rounded px-3 py-1 capitalize transition-colors ${
                    quality === q
                      ? 'bg-zinc-100 font-semibold text-zinc-950'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-zinc-400">Controls</span>
            <div className="flex rounded-md border border-white/15 bg-[#0a0d12]/90 p-0.5">
              <button
                type="button"
                onClick={() => onToggleTouch(false)}
                className={`min-h-[40px] rounded px-3 py-1 transition-colors ${
                  !touchMode ? 'bg-zinc-100 font-semibold text-zinc-950' : 'text-zinc-300 hover:text-white'
                }`}
              >
                Desktop
              </button>
              <button
                type="button"
                onClick={() => onToggleTouch(true)}
                className={`min-h-[40px] rounded px-3 py-1 transition-colors ${
                  touchMode ? 'bg-zinc-100 font-semibold text-zinc-950' : 'text-zinc-300 hover:text-white'
                }`}
              >
                Touch
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenControlsCustomizer}
            className="flex min-h-[42px] items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/15 px-3.5 py-1 font-medium text-amber-200 transition-colors hover:border-amber-400/70 hover:bg-amber-500/25"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Controls Layout</span>
          </button>
        </div>

        <p className="mt-3 max-w-lg text-[11px] text-zinc-400">
          {difficultyMode === 'nightmare'
            ? 'Nightmare: Relentless serpent speed, sharper senses, frequent outages, 5-stage locks, and a 52s final escape.'
            : 'Hard (Default): Intelligent escape interception, lethal ambushes, complex locks, and balanced fair survival.'}
        </p>
      </div>

      {/* Single Flat Control-Hint Line */}
      <div className="flex flex-col items-center gap-1.5 text-center text-xs tracking-wide text-zinc-400">
        {bestEscapeSeconds !== null && (
          <div className="font-mono-num text-[11px] text-emerald-400/90">
            Personal Best Escape · {formatTime(bestEscapeSeconds)}
          </div>
        )}
        <div>
          {touchMode
            ? 'Left Pad Move · Drag Screen Look · Use Right Buttons to Crouch, Jump, Flashlight, Kit & Interact'
            : 'WASD Move · Shift Sprint · C Crouch · Space Jump · E Interact · H Medkit · F Light · M Map · Esc Pause'}
        </div>
      </div>
    </div>
  );
};
