import React from 'react';
import { GraphicsQuality, HudSnapshot } from '../game/types';

interface PauseModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onChangeQuality: (q: GraphicsQuality) => void;
  onToggleTouch: (enabled: boolean) => void;
  onToggleMute: () => void;
  onOpenControlsCustomizer: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  hud,
  onResume,
  onRestart,
  onReturnTitle,
  onChangeQuality,
  onToggleTouch,
  onToggleMute,
  onOpenControlsCustomizer,
}) => {
  const isEndState = hud.phase === 'swallowed' || hud.phase === 'escaped';

  const title =
    hud.phase === 'swallowed'
      ? hud.killedBy === 'stalker'
        ? 'Mauled on the Second Floor'
        : 'Devoured by the Serpent'
      : hud.phase === 'escaped'
      ? 'Escaped Blackwood Academy'
      : 'Paused';

  const deathFlavor =
    hud.killedBy === 'stalker'
      ? 'Torn apart in the second-floor halls by the hunched stalker.'
      : hud.deathVariant === 'ambush_behind'
      ? 'Ambushed from behind in the dark — you never heard it coming.'
      : hud.deathVariant === 'drag_and_strike'
      ? 'Knocked to the floor and dragged into the serpent’s jaws.'
      : 'Cornered face-to-face and devoured by the giant serpent.';

  const subtitle =
    hud.phase === 'swallowed'
      ? `${deathFlavor} (${hud.elapsedSeconds}s · ${hud.keycardsCollected}/${hud.totalKeycards} keycards)`
      : hud.phase === 'escaped'
      ? `You recovered all 3 security keycards and escaped in ${hud.elapsedSeconds} seconds.${
          hud.bestEscapeSeconds !== null ? ` Best escape: ${hud.bestEscapeSeconds}s.` : ''
        }`
      : 'Adjust graphics, touch controls, or audio settings.';

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#040608]/88 p-4">
      <div className="max-h-full w-full max-w-md overflow-y-auto rounded-lg border border-white/15 bg-[#0c1016] p-6 text-zinc-100 shadow-2xl">
        <h2
          className={`font-display text-2xl font-bold tracking-wide ${
            hud.phase === 'swallowed'
              ? 'text-red-400'
              : hud.phase === 'escaped'
              ? 'text-emerald-400'
              : 'text-zinc-100'
          }`}
        >
          {title}
        </h2>
        <p className="mt-2 text-sm text-zinc-300">{subtitle}</p>

        {/* Run Status Summary */}
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-md border border-white/10 bg-[#080c11] p-2.5 text-center text-xs">
          <div>
            <div className="text-[10px] tracking-wider text-zinc-400 uppercase">Difficulty</div>
            <div
              className={`mt-0.5 font-semibold uppercase ${
                hud.difficultyMode === 'nightmare' ? 'text-red-400' : 'text-amber-300'
              }`}
            >
              {hud.difficultyMode}
            </div>
          </div>
          <div>
            <div className="text-[10px] tracking-wider text-zinc-400 uppercase">Health</div>
            <div className="font-mono-num mt-0.5 font-semibold text-zinc-100">
              {Math.ceil(hud.injury?.health ?? 100)}/100 HP
            </div>
          </div>
          <div>
            <div className="text-[10px] tracking-wider text-zinc-400 uppercase">Lore Files</div>
            <div className="font-mono-num mt-0.5 font-semibold text-sky-300">
              {hud.loreDocuments?.length ?? 0}/{hud.totalLoreDocuments ?? 10}
            </div>
          </div>
        </div>

        {/* Settings */}
        <div className="mt-6 space-y-4 border-t border-white/10 pt-5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-zinc-400">Graphics Quality</span>
            <div className="flex rounded-md border border-white/10 bg-[#070a0e] p-0.5">
              {(['low', 'medium', 'high'] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onChangeQuality(q)}
                  className={`min-h-[34px] rounded px-3 capitalize transition-colors ${
                    hud.quality === q
                      ? 'bg-zinc-100 font-semibold text-zinc-950'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-zinc-400">Touch Controls</span>
            <button
              type="button"
              onClick={() => onToggleTouch(!hud.touchMode)}
              className="min-h-[36px] rounded-md border border-white/15 bg-[#11161f] px-3.5 font-medium text-zinc-200 hover:border-white/30"
            >
              {hud.touchMode ? 'Enabled' : 'Disabled'}
            </button>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-zinc-400">Controls Layout & Opacity</span>
            <button
              type="button"
              onClick={onOpenControlsCustomizer}
              className="min-h-[36px] rounded-md border border-amber-500/40 bg-amber-500/15 px-3.5 font-medium text-amber-200 hover:border-amber-400/70 hover:bg-amber-500/25"
            >
              Customize
            </button>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-zinc-400">Sound Effects & Ambience</span>
            <button
              type="button"
              onClick={onToggleMute}
              className="min-h-[36px] rounded-md border border-white/15 bg-[#11161f] px-3.5 font-medium text-zinc-200 hover:border-white/30"
            >
              {hud.muted ? 'Muted' : 'Active'}
            </button>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-col gap-2.5">
          {!isEndState && (
            <button
              type="button"
              onClick={onResume}
              className="min-h-[44px] w-full rounded-md bg-amber-600 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-500"
            >
              Resume
            </button>
          )}
          <button
            type="button"
            onClick={onRestart}
            className={`min-h-[44px] w-full rounded-md px-4 py-2.5 text-sm font-semibold transition-colors ${
              isEndState
                ? 'bg-amber-600 text-zinc-950 hover:bg-amber-500'
                : 'border border-white/15 bg-[#121822] text-zinc-100 hover:border-white/30'
            }`}
          >
            {isEndState ? 'Play Again' : 'Restart Run'}
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="min-h-[44px] w-full rounded-md border border-white/10 bg-transparent px-4 py-2 text-sm text-zinc-300 transition-colors hover:border-white/25 hover:text-white"
          >
            Main Title
          </button>
        </div>
      </div>
    </div>
  );
};
