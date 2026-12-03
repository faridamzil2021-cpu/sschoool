import React, { useEffect, useRef } from 'react';
import { Bell, Camera, DoorOpen, Lightbulb, Radio, ShieldAlert, X } from 'lucide-react';
import { SurveillanceHudState } from '../game/types';

interface SurveillanceModalProps {
  surveillance: SurveillanceHudState;
  getFeed: () => { width: number; height: number; pixels: Uint8Array } | null;
  onSelectCamera: (camId: string) => void;
  onTriggerDecoy: () => void;
  onToggleDoorOverride: () => void;
  onTriggerLightsSurge: () => void;
  onClose: () => void;
}

export const SurveillanceModal: React.FC<SurveillanceModalProps> = ({
  surveillance,
  getFeed,
  onSelectCamera,
  onTriggerDecoy,
  onToggleDoorOverride,
  onTriggerLightsSurge,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  useEffect(() => {
    let timerId = 0;
    let imgData: ImageData | null = null;

    const drawFeed = () => {
      const canvas = canvasRef.current;
      const feed = getFeed();
      if (!canvas || !feed) return;
      if (canvas.width !== feed.width || canvas.height !== feed.height) {
        canvas.width = feed.width;
        canvas.height = feed.height;
        imgData = null;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      if (!imgData) {
        imgData = ctx.createImageData(feed.width, feed.height);
      }

      const src = feed.pixels;
      const dst = imgData.data;
      const w = feed.width;
      const h = feed.height;

      // WebGL readRenderTargetPixels returns bottom-to-top rows; flip vertically and tint CRT night-vision phosphor
      for (let y = 0; y < h; y++) {
        const srcRow = (h - 1 - y) * w * 4;
        const dstRow = y * w * 4;
        const scanShade = y % 3 === 0 ? 0.86 : 1.0;
        for (let x = 0; x < w; x++) {
          const si = srcRow + x * 4;
          const di = dstRow + x * 4;
          const luma = src[si] * 0.299 + src[si + 1] * 0.587 + src[si + 2] * 0.114;
          const boosted = Math.min(255, luma * 1.48 * scanShade + 8);
          dst[di] = Math.min(255, boosted * 0.72);
          dst[di + 1] = Math.min(255, boosted * 1.04);
          dst[di + 2] = Math.min(255, boosted * 0.84);
          dst[di + 3] = 255;
        }
      }

      ctx.putImageData(imgData, 0, 0);
    };

    drawFeed();
    timerId = window.setInterval(drawFeed, 100);
    return () => window.clearInterval(timerId);
  }, [getFeed, surveillance.activeCamId]);

  const activeCam =
    surveillance.cams.find((c) => c.id === surveillance.activeCamId) ?? surveillance.cams[0];

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#040608]/90 p-4"
      onClick={onClose}
    >
      <div
        className="max-h-full w-full max-w-4xl overflow-y-auto rounded-lg border border-white/15 bg-[#080c12] p-5 text-zinc-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-3.5">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-emerald-400 uppercase">
              <Camera className="h-3.5 w-3.5" />
              3F Security Surveillance Console
            </div>
            <h2 className="mt-1 font-display text-lg font-bold tracking-wide text-zinc-100">
              Blackwood Campus CCTV Array
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Monitor serpent movement across all four levels and operate emergency facility relays.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Security Surveillance"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-white/15 bg-[#101620] text-zinc-300 transition-colors hover:border-white/30 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-[1.55fr_1fr] gap-4">
          {/* Live CCTV Feed Screen */}
          <div className="flex flex-col gap-3">
            <div className="relative overflow-hidden rounded-md border border-emerald-500/35 bg-[#030706]">
              <canvas
                ref={canvasRef}
                className="aspect-[16/10] w-full bg-[#030706] object-cover"
              />

              {/* Camera Metadata Overlay */}
              <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/80 to-transparent px-3 py-2 text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="font-mono-num font-bold text-emerald-300">
                    {activeCam.label}
                  </span>
                  <span className="rounded border border-white/15 bg-black/60 px-1.5 py-0.5 text-[10px] text-zinc-300">
                    {activeCam.floor === 0 ? 'Floor B' : `Floor ${activeCam.floor}`}
                  </span>
                </div>
                <span className="font-mono-num text-[10px] tracking-wider text-emerald-400 uppercase">
                  LIVE FEED
                </span>
              </div>

              {/* Serpent Motion Warning */}
              {activeCam.snakeVisible && (
                <div className="pointer-events-none absolute right-3 bottom-3 flex items-center gap-1.5 rounded border border-red-500/70 bg-[#230609]/92 px-2.5 py-1 text-[11px] font-bold tracking-wider text-red-300 uppercase">
                  <ShieldAlert className="h-3.5 w-3.5 text-red-400" />
                  Serpent Detected
                </div>
              )}
            </div>

            {/* Facility Control Relays */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={surveillance.decoyCooldownSec > 0}
                onClick={onTriggerDecoy}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-amber-500/40 bg-[#171209] px-3 py-2 text-xs font-semibold text-amber-200 transition-colors hover:border-amber-400 hover:bg-[#221a0c] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Bell className="h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  {surveillance.decoyCooldownSec > 0
                    ? `Decoy (${surveillance.decoyCooldownSec}s)`
                    : 'Trip Decoy Alarm'}
                </span>
              </button>

              <button
                type="button"
                onClick={onToggleDoorOverride}
                className={`flex min-h-[44px] items-center justify-center gap-2 rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${
                  surveillance.doorOverrideActive
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                    : 'border-white/15 bg-[#101620] text-zinc-200 hover:border-white/30'
                }`}
              >
                <DoorOpen className="h-4 w-4 shrink-0 text-sky-400" />
                <span>
                  {surveillance.doorOverrideActive ? 'Override Active' : 'Door Override'}
                </span>
              </button>

              <button
                type="button"
                disabled={surveillance.lightsBoostSec > 0}
                onClick={onTriggerLightsSurge}
                className={`flex min-h-[44px] items-center justify-center gap-2 rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${
                  surveillance.lightsBoostSec > 0
                    ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                    : 'border-white/15 bg-[#101620] text-zinc-200 hover:border-white/30'
                }`}
              >
                <Lightbulb className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  {surveillance.lightsBoostSec > 0
                    ? `Lights Surge (${surveillance.lightsBoostSec}s)`
                    : 'Lights Surge'}
                </span>
              </button>
            </div>
          </div>

          {/* 7-Camera Matrix Selector */}
          <div className="flex flex-col justify-between gap-3 rounded-md border border-white/10 bg-[#0c1118] p-3.5">
            <div>
              <div className="flex items-center justify-between border-b border-white/10 pb-2 text-xs">
                <span className="font-semibold tracking-wider text-zinc-300 uppercase">
                  Camera Channels
                </span>
                <span className="font-mono-num text-[11px] text-zinc-400">
                  {surveillance.cams.length} Online
                </span>
              </div>

              <div className="mt-2.5 space-y-1.5">
                {surveillance.cams.map((cam) => {
                  const selected = cam.id === surveillance.activeCamId;
                  return (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => onSelectCamera(cam.id)}
                      className={`flex min-h-[40px] w-full items-center justify-between gap-2 rounded border px-3 py-1.5 text-left text-xs transition-colors ${
                        selected
                          ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-100'
                          : 'border-white/10 bg-[#080c11] text-zinc-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      <span className="truncate font-medium">{cam.label}</span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        {cam.snakeVisible && (
                          <span className="rounded border border-red-500/60 bg-red-950/70 px-1.5 py-0.5 text-[10px] font-bold text-red-300 uppercase">
                            Motion
                          </span>
                        )}
                        <span className="font-mono-num text-[10px] text-zinc-400">
                          {cam.floor === 0 ? 'B' : `${cam.floor}F`}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded border border-white/10 bg-[#070a0f] px-3 py-2 text-[11px] text-zinc-400">
              <div className="flex items-center gap-1.5 font-medium text-zinc-300">
                <Radio className="h-3.5 w-3.5 text-emerald-400" />
                {surveillance.snakeDetectedCamId
                  ? `Motion tracked on ${
                      surveillance.cams.find((c) => c.id === surveillance.snakeDetectedCamId)
                        ?.label ?? surveillance.snakeDetectedCamId
                    }`
                  : 'No active serpent motion on camera sectors'}
              </div>
              <div className="mt-1 text-zinc-500">
                Decoy Alarm lures the serpent toward the selected camera sector.
              </div>
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between text-xs text-zinc-400">
          <span>Relay commands apply immediately across Blackwood Academy.</span>
          <span>Press Esc to exit console</span>
        </div>
      </div>
    </div>
  );
};
