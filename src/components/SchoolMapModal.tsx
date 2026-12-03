import React, { useState } from 'react';
import { X } from 'lucide-react';
import { FloorId, HudSnapshot } from '../game/types';

interface SchoolMapModalProps {
  hud: HudSnapshot;
  onClose: () => void;
}

const KEYCARD_INFO: Partial<Record<FloorId, { x: number; z: number; room: string }>> = {
  1: { x: -36, z: -35, room: 'Grand Gymnasium' },
  2: { x: -36, z: 36, room: 'Biology & Containment Lab' },
  3: { x: 37, z: -35, room: "Principal's Archive" },
};

const LOCKERS_BY_FLOOR: Record<FloorId, Array<{ x: number; z: number }>> = {
  0: [
    { x: -67.5, z: -26.5 },
    { x: -37.0, z: 12.0 },
  ],
  1: [
    { x: -40.25, z: 6.0 },
    { x: -29.0, z: 19.75 },
    { x: 21.75, z: -25.0 },
    { x: -49.25, z: -25.0 },
    { x: -49.25, z: 27.0 },
    { x: -55.25, z: 12.0 },
    { x: 69.25, z: -42.0 },
  ],
  2: [
    { x: -11.0, z: -19.75 },
    { x: -49.25, z: 27.0 },
    { x: 26.5, z: -21.25 },
    { x: 40.25, z: 6.0 },
    { x: 55.25, z: 12.0 },
    { x: -69.25, z: 42.0 },
  ],
  3: [
    { x: 11.0, z: 19.75 },
    { x: -49.25, z: -42.0 },
    { x: 49.25, z: -42.0 },
    { x: -55.25, z: -12.0 },
    { x: 69.25, z: -2.0 },
  ],
};

// 140m x 100m school -> 560 x 400 SVG canvas (4 px per meter)
function toSvgX(x: number): number {
  return (x + 70) * 4;
}

function toSvgY(z: number): number {
  return (z + 50) * 4;
}

export const SchoolMapModal: React.FC<SchoolMapModalProps> = ({ hud, onClose }) => {
  const [selectedFloor, setSelectedFloor] = useState<FloorId>(hud.floor);

  const px = toSvgX(hud.playerMapX);
  const py = toSvgY(hud.playerMapZ);
  const fwdX = Math.sin(hud.playerYaw);
  const fwdZ = Math.cos(hud.playerYaw);
  const arrowDeg = (Math.atan2(fwdX, -fwdZ) * 180) / Math.PI;

  const keycardLoc = KEYCARD_INFO[selectedFloor];
  const keycardCollected =
    selectedFloor !== 0 && hud.collectedKeycardFloors.includes(selectedFloor);

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#040608]/88 p-4"
      onClick={onClose}
    >
      <div
        className="max-h-full w-full max-w-3xl overflow-y-auto rounded-lg border border-white/15 bg-[#0a0e14] p-5 text-zinc-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-3.5">
          <div>
            <h2 className="font-display text-lg font-bold tracking-wide text-zinc-100">
              Blackwood Academy · Architectural Blueprint
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              {hud.floor === 0 ? 'Floor B' : `Floor ${hud.floor}`} · {hud.zoneName} ·{' '}
              {hud.keycardsCollected}/{hud.totalKeycards} Keycards
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Map"
            className="flex h-10 w-10 items-center justify-center rounded-md border border-white/15 bg-[#11161f] text-zinc-300 transition-colors hover:border-white/30 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Floor Tabs */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex rounded-md border border-white/10 bg-[#070a0e] p-0.5 text-xs">
            {([0, 1, 2, 3] as const).map((fl) => {
              const hasCard = fl !== 0 && hud.collectedKeycardFloors.includes(fl);
              const label = fl === 0 ? 'B' : `${fl}F`;
              return (
                <button
                  key={fl}
                  type="button"
                  onClick={() => setSelectedFloor(fl)}
                  className={`min-h-[34px] rounded px-3.5 py-1 font-medium transition-colors whitespace-nowrap ${
                    selectedFloor === fl
                      ? 'bg-zinc-100 font-semibold text-zinc-950'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  {label} {hud.floor === fl ? '(You)' : ''} {hasCard ? '✓' : ''}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3.5 text-[11px] text-zinc-400">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-sky-400" />
              Keycard
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-cyan-300" />
              Elevator
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-amber-400" />
              Stairs
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-zinc-400" />
              Locker
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-400" />
              Exit
            </span>
          </div>
        </div>

        {/* Architectural SVG Blueprint (560 x 400 representing 140m x 100m) */}
        <div className="mt-4 overflow-hidden rounded-md border border-white/10 bg-[#06090e]">
          <svg viewBox="0 0 560 400" className="h-auto w-full select-none">
            {selectedFloor === 0 ? (
              <>
                {/* Secret Basement Footprint inside campus grid (X:-69..-17, Z:-34..18) */}
                <rect x="0" y="0" width="560" height="400" fill="#05070b" stroke="#1e293b" strokeWidth="2" />
                <text x="395" y="195" textAnchor="middle" fill="#1e293b" fontSize="14" fontWeight="700" letterSpacing="4">
                  UNEXCAVATED BEDROCK
                </text>

                {/* Basement Outer Shell */}
                <rect
                  x={toSvgX(-69)}
                  y={toSvgY(-34)}
                  width={52 * 4}
                  height={52 * 4}
                  fill="#0b1018"
                  stroke="#64748b"
                  strokeWidth="2"
                />

                {/* Sub-Tunnel North-South Spine (X:-60..-54, Z:-34..18) */}
                <rect
                  x={toSvgX(-60)}
                  y={toSvgY(-34)}
                  width={24}
                  height={52 * 4}
                  fill="#0f1724"
                  stroke="#475569"
                  strokeWidth="1.2"
                />

                {/* West Boiler Stairs Alcove (X:-69..-60, Z:-34..18) */}
                <rect
                  x={toSvgX(-69)}
                  y={toSvgY(-34)}
                  width={36}
                  height={52 * 4}
                  fill="#121b28"
                  stroke="#475569"
                  strokeWidth="1.2"
                />

                {/* Basement Generator Room (X:-54..-36, Z:-34..-8) */}
                <rect
                  x={toSvgX(-54)}
                  y={toSvgY(-34)}
                  width={72}
                  height={26 * 4}
                  fill="#141e2c"
                  stroke="#475569"
                  strokeWidth="1.2"
                />

                {/* Maintenance Sump (X:-54..-36, Z:0..18) */}
                <rect
                  x={toSvgX(-54)}
                  y={toSvgY(0)}
                  width={72}
                  height={18 * 4}
                  fill="#111a26"
                  stroke="#475569"
                  strokeWidth="1.2"
                />

                {/* Sealed Origin Vault (X:-36..-17, Z:-34..-8) */}
                <rect
                  x={toSvgX(-36)}
                  y={toSvgY(-34)}
                  width={76}
                  height={26 * 4}
                  fill="#1e1015"
                  stroke="#dc2626"
                  strokeWidth="1.6"
                />

                {/* Pump Control Room (X:-36..-17, Z:0..18) */}
                <rect
                  x={toSvgX(-36)}
                  y={toSvgY(0)}
                  width={76}
                  height={18 * 4}
                  fill="#131d2b"
                  stroke="#475569"
                  strokeWidth="1.2"
                />

                {/* Stairs Up to 1F Boiler */}
                <rect
                  x={toSvgX(-68.5)}
                  y={toSvgY(-13.5)}
                  width={26}
                  height={52}
                  fill="#422006"
                  stroke="#f59e0b"
                  strokeWidth="1.4"
                />
                <text
                  x={toSvgX(-65.2)}
                  y={toSvgY(-7.0)}
                  textAnchor="middle"
                  fill="#fbbf24"
                  fontSize="6.5"
                  fontWeight="700"
                >
                  UP 1F
                </text>

                <text x={toSvgX(-64.5)} y={toSvgY(-24)} textAnchor="middle" fill="#94a3b8" fontSize="6">
                  BOILER
                </text>
                <text x={toSvgX(-57)} y={toSvgY(-8)} textAnchor="middle" fill="#cbd5e1" fontSize="6" transform={`rotate(-90 ${toSvgX(-57)} ${toSvgY(-8)})`}>
                  SUB-TUNNEL
                </text>
                <text x={toSvgX(-45)} y={toSvgY(-21)} textAnchor="middle" fill="#cbd5e1" fontSize="7.5" fontWeight="600">
                  GENERATOR
                </text>
                <text x={toSvgX(-45)} y={toSvgY(9)} textAnchor="middle" fill="#94a3b8" fontSize="7.5">
                  SUMP
                </text>
                <text x={toSvgX(-26.5)} y={toSvgY(-21)} textAnchor="middle" fill="#fca5a5" fontSize="7.5" fontWeight="700">
                  ORIGIN VAULT
                </text>
                <text x={toSvgX(-26.5)} y={toSvgY(9)} textAnchor="middle" fill="#94a3b8" fontSize="7">
                  PUMP CTRL
                </text>
              </>
            ) : (
              <>
                {/* Outer Campus Footprint (140m x 100m) */}
                <rect x="0" y="0" width="560" height="400" fill="#0d131c" stroke="#334155" strokeWidth="2" />

                {/* North Wings (Z: -50..-20.5 => y: 0..118) */}
                <rect x="0" y="0" width="80" height="118" fill="#131c28" stroke="#475569" strokeWidth="1.2" />
                <rect x="80" y="0" width="116" height="118" fill={selectedFloor === 2 ? '#090d13' : '#16202e'} stroke="#475569" strokeWidth="1.5" />
                <rect x="220" y="0" width="120" height="118" fill={selectedFloor === 1 ? '#14241e' : '#080b10'} stroke="#475569" strokeWidth="1.5" />
                <rect x="364" y="0" width="116" height="118" fill="#16202e" stroke="#475569" strokeWidth="1.5" />
                <rect x="480" y="0" width="80" height="118" fill={selectedFloor === 2 ? '#1a1426' : '#131c28'} stroke="#475569" strokeWidth="1.2" />

                {/* Far Outer Side Classrooms / Offices (Z: -14.5..14.5 => y: 142..258) */}
                <rect x="0" y="142" width="56" height="58" fill="#131c28" stroke="#475569" strokeWidth="1.2" />
                <rect x="0" y="200" width="56" height="58" fill="#131c28" stroke="#475569" strokeWidth="1.2" />
                <rect x="504" y="142" width="56" height="58" fill={selectedFloor === 3 ? '#10241d' : '#131c28'} stroke="#475569" strokeWidth="1.2" />
                <rect x="504" y="200" width="56" height="58" fill="#131c28" stroke="#475569" strokeWidth="1.2" />

                {/* Central Atrium Void (X: -9..9 => 244..316, Z: -8.5..8.5 => 166..234) */}
                <rect
                  x="244"
                  y="166"
                  width="72"
                  height="68"
                  fill={selectedFloor === 1 ? '#1c2636' : '#080b10'}
                  stroke="#64748b"
                  strokeWidth="1.5"
                  strokeDasharray={selectedFloor > 1 ? '4 3' : undefined}
                />

                {/* South Rooms (Z: 20.5..50 => y: 282..400) */}
                <rect x="0" y="282" width="80" height="118" fill={selectedFloor === 2 ? '#1c1118' : '#131c28'} stroke="#475569" strokeWidth="1.2" />
                <rect x="80" y="282" width="116" height="118" fill="#16202e" stroke="#475569" strokeWidth="1.5" />
                <rect x="196" y="282" width="24" height="118" fill="#101824" stroke="#475569" strokeWidth="1" />
                <rect x="220" y="282" width="120" height="118" fill="#16202e" stroke="#475569" strokeWidth="1.5" />
                <rect x="340" y="282" width="24" height="118" fill="#101824" stroke="#475569" strokeWidth="1" />
                <rect x="364" y="282" width="116" height="118" fill="#16202e" stroke="#475569" strokeWidth="1.5" />
                <rect x="480" y="282" width="80" height="118" fill="#131c28" stroke="#475569" strokeWidth="1.2" />

                {/* Mid-West & Mid-East Corridors, Closets, Offices & Restrooms */}
                <g stroke="#334155" strokeWidth="1">
                  <rect x={toSvgX(-41)} y={toSvgY(-14.5)} width={24} height={116} fill="#0e1520" />
                  <rect x={toSvgX(-35)} y={toSvgY(-14.5)} width={56} height={16} fill="#131c28" />
                  <rect x={toSvgX(-35)} y={toSvgY(-10.5)} width={56} height={20} fill="#0e1520" />
                  <rect x={toSvgX(-35)} y={toSvgY(-5.5)} width={56} height={30.8} fill="#141e2c" />
                  <rect x={toSvgX(-35)} y={toSvgY(2.2)} width={56} height={30.4} fill="#121d2a" />

                  <rect x={toSvgX(35)} y={toSvgY(-14.5)} width={24} height={116} fill="#0e1520" />
                  <rect x={toSvgX(21)} y={toSvgY(-14.5)} width={56} height={16} fill="#131c28" />
                  <rect x={toSvgX(21)} y={toSvgY(-10.5)} width={56} height={20} fill="#0e1520" />
                  <rect x={toSvgX(21)} y={toSvgY(-5.5)} width={56} height={40} fill="#141e2c" />
                  <rect x={toSvgX(21)} y={toSvgY(4.5)} width={56} height={40} fill="#121d2a" />
                </g>

                {/* Far 4-Corner T-Corridors & Rooms */}
                <g stroke="#334155" strokeWidth="0.9">
                  <line x1="0" y1={toSvgY(-37.5)} x2="80" y2={toSvgY(-37.5)} />
                  <line x1="40" y1="0" x2="40" y2={toSvgY(-37.5)} />
                  <line x1="0" y1={toSvgY(-33)} x2={toSvgX(-62.5)} y2={toSvgY(-33)} />
                  <line x1={toSvgX(-57.5)} y1={toSvgY(-33)} x2="80" y2={toSvgY(-33)} />
                  <line x1={toSvgX(-62.5)} y1={toSvgY(-33)} x2={toSvgX(-62.5)} y2="118" />
                  <line x1={toSvgX(-57.5)} y1={toSvgY(-33)} x2={toSvgX(-57.5)} y2="118" />

                  <line x1="480" y1={toSvgY(-37.5)} x2="560" y2={toSvgY(-37.5)} />
                  <line x1="520" y1="0" x2="520" y2={toSvgY(-37.5)} />
                  <line x1="480" y1={toSvgY(-33)} x2={toSvgX(57.5)} y2={toSvgY(-33)} />
                  <line x1={toSvgX(62.5)} y1={toSvgY(-33)} x2="560" y2={toSvgY(-33)} />
                  <line x1={toSvgX(57.5)} y1={toSvgY(-33)} x2={toSvgX(57.5)} y2="118" />
                  <line x1={toSvgX(62.5)} y1={toSvgY(-33)} x2={toSvgX(62.5)} y2="118" />

                  <line x1="0" y1={toSvgY(33)} x2={toSvgX(-62.5)} y2={toSvgY(33)} />
                  <line x1={toSvgX(-57.5)} y1={toSvgY(33)} x2="80" y2={toSvgY(33)} />
                  <line x1={toSvgX(-62.5)} y1="282" x2={toSvgX(-62.5)} y2={toSvgY(33)} />
                  <line x1={toSvgX(-57.5)} y1="282" x2={toSvgX(-57.5)} y2={toSvgY(33)} />
                  <line x1="0" y1={toSvgY(37.5)} x2="80" y2={toSvgY(37.5)} />
                  <line x1="40" y1={toSvgY(37.5)} x2="40" y2="400" />

                  <line x1="480" y1={toSvgY(33)} x2={toSvgX(57.5)} y2={toSvgY(33)} />
                  <line x1={toSvgX(62.5)} y1={toSvgY(33)} x2="560" y2={toSvgY(33)} />
                  <line x1={toSvgX(57.5)} y1="282" x2={toSvgX(57.5)} y2={toSvgY(33)} />
                  <line x1={toSvgX(62.5)} y1="282" x2={toSvgX(62.5)} y2={toSvgY(33)} />
                  <line x1="480" y1={toSvgY(37.5)} x2="560" y2={toSvgY(37.5)} />
                  <line x1="520" y1={toSvgY(37.5)} x2="520" y2="400" />
                </g>

                {/* Center-South Divider & SE Subdivided Classrooms */}
                <g stroke="#475569" strokeWidth="1.2">
                  <line x1="280" y1="282" x2="280" y2={selectedFloor === 1 ? toSvgY(34.5) : 400} />
                  {selectedFloor > 1 && (
                    <>
                      <line x1={toSvgX(21)} y1={toSvgY(33)} x2={toSvgX(32.8)} y2={toSvgY(33)} />
                      <line x1={toSvgX(38.2)} y1={toSvgY(33)} x2={toSvgX(50)} y2={toSvgY(33)} />
                      <line x1={toSvgX(32.8)} y1="282" x2={toSvgX(32.8)} y2={toSvgY(33)} />
                      <line x1={toSvgX(38.2)} y1="282" x2={toSvgX(38.2)} y2={toSvgY(33)} />
                      <line x1={toSvgX(21)} y1={toSvgY(37.5)} x2={toSvgX(50)} y2={toSvgY(37.5)} />
                      <line x1={toSvgX(35.5)} y1={toSvgY(37.5)} x2={toSvgX(35.5)} y2="400" />
                    </>
                  )}
                </g>

                {/* Passenger Elevator Shaft */}
                <rect
                  x={toSvgX(-26.8)}
                  y={toSvgY(10.6)}
                  width={14.4}
                  height={14.4}
                  fill="#0c4a6e"
                  stroke="#38bdf8"
                  strokeWidth="1.4"
                />
                <text
                  x={toSvgX(-25.0)}
                  y={toSvgY(12.4) + 2.5}
                  textAnchor="middle"
                  fill="#7dd3fc"
                  fontSize="6"
                  fontWeight="700"
                >
                  ELEV
                </text>

                {/* Stairwells */}
                <rect x={toSvgX(-50)} y={toSvgY(-1.5)} width={36} height={51} fill="#422006" stroke="#f59e0b" strokeWidth="1.2" />
                <text x={toSvgX(-45.5)} y={toSvgY(5.2)} textAnchor="middle" fill="#fbbf24" fontSize="7.5" fontWeight="600">STAIRS</text>

                <rect x={toSvgX(41)} y={toSvgY(-1.5)} width={36} height={51} fill="#422006" stroke="#f59e0b" strokeWidth="1.2" />
                <text x={toSvgX(45.5)} y={toSvgY(5.2)} textAnchor="middle" fill="#fbbf24" fontSize="7.5" fontWeight="600">STAIRS</text>

                {selectedFloor === 1 && (
                  <>
                    <rect x={toSvgX(-68.5)} y={toSvgY(-13.5)} width={16} height={24} fill="#3b0764" stroke="#c084fc" strokeWidth="1.1" />
                    <text x={toSvgX(-66.5)} y={toSvgY(-9.8)} textAnchor="middle" fill="#e9d5ff" fontSize="4.8" fontWeight="700">
                      DOWN B
                    </text>
                  </>
                )}

                {selectedFloor <= 2 && (
                  <rect x={toSvgX(-2.6)} y={toSvgY(-8.5)} width={20.8} height={44} fill="#422006" stroke="#f59e0b" strokeWidth="1.2" />
                )}
                {selectedFloor >= 2 && (
                  <rect x={toSvgX(4.2)} y={toSvgY(-8.5)} width={16.8} height={68} fill="#422006" stroke="#f59e0b" strokeWidth="1.2" />
                )}

                {/* Room Labels */}
                <text x="40" y="62" textAnchor="middle" fill="#64748b" fontSize="7.5">
                  {selectedFloor === 1 ? 'ATHLETIC' : selectedFloor === 2 ? 'WEST MEZZ' : 'ROBOTICS'}
                </text>
                <text x="138" y="62" textAnchor="middle" fill="#94a3b8" fontSize="9.5">
                  {selectedFloor === 1 ? 'GYMNASIUM' : selectedFloor === 2 ? 'GYM VOID' : 'PHYSICS 302'}
                </text>
                <text x="280" y="62" textAnchor="middle" fill="#94a3b8" fontSize="9.5">
                  {selectedFloor === 1 ? 'COURTYARD' : 'OPEN SKY'}
                </text>
                <text x="422" y="62" textAnchor="middle" fill="#94a3b8" fontSize="9.5">
                  {selectedFloor === 1 ? 'CAFETERIA' : selectedFloor === 2 ? 'LIBRARY' : 'ARCHIVE'}
                </text>
                <text x="520" y="62" textAnchor="middle" fill={selectedFloor === 2 ? '#c4b5fd' : '#64748b'} fontSize="7.2">
                  {selectedFloor === 1 ? 'KITCHEN' : selectedFloor === 2 ? 'SECRET LIB' : 'VAULT'}
                </text>

                <text x="28" y="174" textAnchor="middle" fill="#64748b" fontSize="6.5">
                  {selectedFloor === 1 ? 'BOILER / B' : selectedFloor === 2 ? 'FACULTY' : 'DARKRM'}
                </text>
                <text x="28" y="232" textAnchor="middle" fill="#64748b" fontSize="6.5">
                  {selectedFloor === 1 ? 'RM 101' : selectedFloor === 2 ? 'RM 203' : 'RM 305'}
                </text>
                <text x="168" y="195" textAnchor="middle" fill="#64748b" fontSize="5.5">
                  {selectedFloor === 1 ? 'RM 103' : selectedFloor === 2 ? 'STUDY' : 'ISOL.'}
                </text>
                <text x="168" y="227" textAnchor="middle" fill="#64748b" fontSize="5.5">
                  WC
                </text>
                <text x="392" y="201" textAnchor="middle" fill="#64748b" fontSize="5.5">
                  {selectedFloor === 1 ? "DEAN'S" : selectedFloor === 2 ? 'MUSIC' : 'RM 307'}
                </text>
                <text x="392" y="241" textAnchor="middle" fill="#64748b" fontSize="5.5">
                  {selectedFloor === 2 ? 'A/V' : 'WC'}
                </text>
                <text x="532" y="174" textAnchor="middle" fill={selectedFloor === 3 ? '#6ee7b7' : '#64748b'} fontSize="6.2">
                  {selectedFloor === 1 ? 'INFIRM' : selectedFloor === 2 ? 'COUNSEL' : 'CCTV CTRL'}
                </text>
                <text x="532" y="232" textAnchor="middle" fill="#64748b" fontSize="6.5">
                  {selectedFloor === 1 ? 'RM 102' : selectedFloor === 2 ? 'RM 204' : 'RM 306'}
                </text>

                <text x="280" y="203" textAnchor="middle" fill="#cbd5e1" fontSize="9.5" fontWeight="600">
                  ATRIUM
                </text>

                <text x="40" y="344" textAnchor="middle" fill={selectedFloor === 2 ? '#fda4af' : '#64748b'} fontSize="7.2">
                  {selectedFloor === 1 ? 'MAINT' : selectedFloor === 2 ? 'CONTAIN.' : 'HAZMAT'}
                </text>
                <text x="138" y="344" textAnchor="middle" fill="#94a3b8" fontSize="9.5">
                  {selectedFloor === 1 ? 'LOCKER HALL' : selectedFloor === 2 ? 'BIO LAB' : 'CHEM 301'}
                </text>
                <text x="280" y="344" textAnchor="middle" fill="#94a3b8" fontSize="9">
                  {selectedFloor === 1 ? 'RECEPTION / ADMIN' : selectedFloor === 2 ? '201 | 202' : 'ART | TECH'}
                </text>
                <text x="422" y="344" textAnchor="middle" fill="#94a3b8" fontSize="8.5">
                  {selectedFloor === 1 ? 'AUDITORIUM' : selectedFloor === 2 ? '205-206 · 2A-2B' : '308-309 · 304'}
                </text>
                <text x="520" y="344" textAnchor="middle" fill="#64748b" fontSize="7.5">
                  {selectedFloor === 1 ? 'PROPS' : selectedFloor === 2 ? 'LOUNGE' : 'UTILITY'}
                </text>

                {/* Main Exit Marker on 1F */}
                {selectedFloor === 1 && (
                  <g transform={`translate(${toSvgX(0)}, ${toSvgY(48.8)})`}>
                    <rect x="-24" y="-7" width="48" height="13" rx="2" fill="#064e3b" stroke="#34d399" strokeWidth="1.2" />
                    <text x="0" y="2" textAnchor="middle" fill="#6ee7b7" fontSize="7.5" fontWeight="700">EXIT</text>
                  </g>
                )}
              </>
            )}

            {/* Hiding Lockers */}
            {LOCKERS_BY_FLOOR[selectedFloor].map((lk, idx) => (
              <rect
                key={idx}
                x={toSvgX(lk.x) - 3.5}
                y={toSvgY(lk.z) - 3.5}
                width="7"
                height="7"
                rx="1"
                fill="#94a3b8"
              />
            ))}

            {/* Floor Keycard Location */}
            {keycardLoc && !keycardCollected && (
              <g transform={`translate(${toSvgX(keycardLoc.x)}, ${toSvgY(keycardLoc.z)})`}>
                <circle r="8.5" fill="#0284c7" fillOpacity="0.28" stroke="#38bdf8" strokeWidth="1.5" />
                <rect x="-4.5" y="-3" width="9" height="6" rx="1" fill="#38bdf8" />
              </g>
            )}

            {/* Live Player Position & Heading (only on active floor) */}
            {selectedFloor === hud.floor && (
              <g transform={`translate(${px}, ${py}) rotate(${arrowDeg})`}>
                <polygon points="0,-9 6.5,6.5 0,2.5 -6.5,6.5" fill="#fbbf24" stroke="#090d13" strokeWidth="1.4" />
              </g>
            )}
          </svg>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
          <span>
            {selectedFloor === 0
              ? 'Secret Basement (Sub-Level B): Accessed via 1F Boiler Room stairs. Houses Generator & Sealed Origin Vault.'
              : keycardCollected
              ? `Floor ${selectedFloor} Keycard (${keycardLoc?.room ?? ''}) acquired.`
              : `Floor ${selectedFloor} Keycard located in ${keycardLoc?.room ?? ''}.`}
          </span>
          <span>Press M or Esc to close</span>
        </div>
      </div>
    </div>
  );
};
