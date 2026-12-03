import React, { useMemo, useState } from 'react';
import {
  BatteryCharging,
  Camera,
  ChevronLeft,
  FileText,
  Flashlight,
  HeartPulse,
  Home,
  Image as ImageIcon,
  PhoneIncoming,
  ShieldAlert,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ClueEntry,
  FloorId,
  HudSnapshot,
  LoreDocumentEntry,
  PhoneAppId,
  PhonePhotoEntry,
  PhoneSettings,
  ReadableDocument,
} from '../game/types';
import { clueEntryToReadable, loreEntryToReadable } from '../game/school/bilingualDocuments';

interface PhoneModalProps {
  hud: HudSnapshot;
  onSelectApp: (app: PhoneAppId) => void;
  onTakePhoto: () => void;
  onToggleFlashlight: () => void;
  onReloadBattery: () => void;
  onUseMedkit?: () => void;
  onUpdateSettings: (patch: Partial<PhoneSettings>) => void;
  onOpenDocument: (doc: ReadableDocument) => void;
  onClose: () => void;
}

interface FogRoomSpec {
  floor: FloorId;
  name: string;
  shortLabel: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  secret?: boolean;
}

const FOG_ROOMS: FogRoomSpec[] = [
  // Secret Basement (Floor 0)
  { floor: 0, name: 'Sub-Level Boiler Tunnel (B)', shortLabel: 'BOILER TUN', minX: -69, maxX: -54, minZ: -34, maxZ: -1.8 },
  { floor: 0, name: 'Maintenance Sump (B)', shortLabel: 'SUMP', minX: -69, maxX: -54, minZ: -1.8, maxZ: 18 },
  { floor: 0, name: 'Old Generator Room (B)', shortLabel: 'GENERATOR', minX: -54, maxX: -36, minZ: -34, maxZ: -4 },
  { floor: 0, name: 'Flooded Utility Hall (B)', shortLabel: 'UTILITY', minX: -54, maxX: -36, minZ: -4, maxZ: 18 },
  { floor: 0, name: 'Sealed Origin Vault (B)', shortLabel: 'ORIGIN VAULT', minX: -36, maxX: -17, minZ: -34, maxZ: -4, secret: true },
  { floor: 0, name: 'Pump Control Room (B)', shortLabel: 'PUMP CTRL', minX: -36, maxX: -17, minZ: -4, maxZ: 18 },

  // Floor 1
  { floor: 1, name: 'Athletic Crates (1F)', shortLabel: 'CRATES', minX: -70, maxX: -60, minZ: -50, maxZ: -37.5 },
  { floor: 1, name: 'Gym Mats Storage (1F)', shortLabel: 'MATS', minX: -60, maxX: -50, minZ: -50, maxZ: -37.5 },
  { floor: 1, name: 'Locker Gear Room (1F)', shortLabel: 'GEAR', minX: -70, maxX: -62.5, minZ: -33, maxZ: -20.5 },
  { floor: 1, name: 'Coach Office (1F)', shortLabel: 'COACH', minX: -57.5, maxX: -50, minZ: -33, maxZ: -20.5 },
  { floor: 1, name: 'Grand Gymnasium', shortLabel: 'GYM', minX: -50, maxX: -21, minZ: -50, maxZ: -20.5 },
  { floor: 1, name: 'Indoor Courtyard', shortLabel: 'COURTYARD', minX: -15, maxX: 15, minZ: -50, maxZ: -20.5 },
  { floor: 1, name: 'Cafeteria', shortLabel: 'CAFETERIA', minX: 21, maxX: 50, minZ: -50, maxZ: -20.5 },
  { floor: 1, name: 'Kitchen Prep Room', shortLabel: 'KITCHEN', minX: 50, maxX: 60, minZ: -50, maxZ: -37.5 },
  { floor: 1, name: 'Cold Storage Pantry', shortLabel: 'COLD STR', minX: 60, maxX: 70, minZ: -50, maxZ: -37.5 },
  { floor: 1, name: 'Dishwashing Bay', shortLabel: 'DISH BAY', minX: 50, maxX: 57.5, minZ: -33, maxZ: -20.5 },
  { floor: 1, name: 'Dry Pantry', shortLabel: 'PANTRY', minX: 62.5, maxX: 70, minZ: -33, maxZ: -20.5 },
  { floor: 1, name: 'Boiler & Janitor Storage', shortLabel: 'BOILER', minX: -70, maxX: -56, minZ: -14.5, maxZ: 0 },
  { floor: 1, name: 'Classroom 101', shortLabel: 'RM 101', minX: -70, maxX: -56, minZ: 0, maxZ: 14.5 },
  { floor: 1, name: 'Classroom 103', shortLabel: 'RM 103', minX: -35, maxX: -21, minZ: -5.5, maxZ: 2.2 },
  { floor: 1, name: 'West Restrooms (1F)', shortLabel: 'WC W', minX: -35, maxX: -21, minZ: 2.2, maxZ: 9.8 },
  { floor: 1, name: "Dean's Office (1F)", shortLabel: 'DEAN', minX: 21, maxX: 35, minZ: -5.5, maxZ: 4.5 },
  { floor: 1, name: 'East Restrooms (1F)', shortLabel: 'WC E', minX: 21, maxX: 35, minZ: 4.5, maxZ: 14.5 },
  { floor: 1, name: "Nurse's Infirmary", shortLabel: 'INFIRM', minX: 56, maxX: 70, minZ: -14.5, maxZ: 0 },
  { floor: 1, name: 'Classroom 102', shortLabel: 'RM 102', minX: 56, maxX: 70, minZ: 0, maxZ: 14.5 },
  { floor: 1, name: 'Central Atrium', shortLabel: 'ATRIUM', minX: -15, maxX: 15, minZ: -14.5, maxZ: 14.5 },
  { floor: 1, name: 'Custodian Office', shortLabel: 'CUSTODIAN', minX: -70, maxX: -62.5, minZ: 20.5, maxZ: 33 },
  { floor: 1, name: 'Chemical Supply (1F)', shortLabel: 'CHEM SUP', minX: -57.5, maxX: -50, minZ: 20.5, maxZ: 33 },
  { floor: 1, name: 'Maintenance Bay', shortLabel: 'MAINT', minX: -70, maxX: -60, minZ: 37.5, maxZ: 50 },
  { floor: 1, name: 'Tools Storage (1F)', shortLabel: 'TOOLS', minX: -60, maxX: -50, minZ: 37.5, maxZ: 50 },
  { floor: 1, name: 'Locker Hall', shortLabel: 'LOCKER HALL', minX: -50, maxX: -21, minZ: 20.5, maxZ: 50 },
  { floor: 1, name: 'Reception & Main Foyer', shortLabel: 'RECEPTION', minX: -15, maxX: 0, minZ: 20.5, maxZ: 50 },
  { floor: 1, name: 'Admin Wing', shortLabel: 'ADMIN', minX: 0, maxX: 15, minZ: 20.5, maxZ: 50 },
  { floor: 1, name: 'Band & Auditorium', shortLabel: 'AUDITORIUM', minX: 21, maxX: 50, minZ: 20.5, maxZ: 50 },
  { floor: 1, name: 'Costume Closet (1F)', shortLabel: 'COSTUME', minX: 50, maxX: 57.5, minZ: 20.5, maxZ: 33 },
  { floor: 1, name: 'Prop Workshop', shortLabel: 'PROPS', minX: 50, maxX: 60, minZ: 37.5, maxZ: 50 },
  { floor: 1, name: 'Backstage Prop Storage', shortLabel: 'BACKSTAGE', minX: 60, maxX: 70, minZ: 37.5, maxZ: 50 },

  // Floor 2
  { floor: 2, name: 'West Gallery Catwalk (2F)', shortLabel: 'CATWALK', minX: -70, maxX: -60, minZ: -50, maxZ: -37.5 },
  { floor: 2, name: 'Scoreboard Control (2F)', shortLabel: 'SCOREBRD', minX: -60, maxX: -50, minZ: -50, maxZ: -37.5 },
  { floor: 2, name: 'Trophy & AV Annex (2F)', shortLabel: 'TROPHY', minX: -70, maxX: -50, minZ: -37.5, maxZ: -20.5 },
  { floor: 2, name: 'Gymnasium Mezzanine', shortLabel: 'MEZZ', minX: -21, maxX: -15, minZ: -50, maxZ: -20.5 },
  { floor: 2, name: 'Main Library', shortLabel: 'LIBRARY', minX: 21, maxX: 50, minZ: -50, maxZ: -20.5 },
  { floor: 2, name: 'Rare Folios Vault (2F)', shortLabel: 'FOLIOS', minX: 50, maxX: 60, minZ: -50, maxZ: -37.5, secret: true },
  { floor: 2, name: 'Restricted Stacks (2F)', shortLabel: 'SECRET LIB', minX: 60, maxX: 70, minZ: -50, maxZ: -37.5, secret: true },
  { floor: 2, name: 'Rare Books Annex (2F)', shortLabel: 'RARE BOOKS', minX: 50, maxX: 70, minZ: -37.5, maxZ: -20.5, secret: true },
  { floor: 2, name: 'Faculty Workroom', shortLabel: 'FACULTY', minX: -70, maxX: -56, minZ: -14.5, maxZ: 0 },
  { floor: 2, name: 'Classroom 203', shortLabel: 'RM 203', minX: -70, maxX: -56, minZ: 0, maxZ: 14.5 },
  { floor: 2, name: 'Faculty Study Office (2F)', shortLabel: 'STUDY', minX: -35, maxX: -21, minZ: -5.5, maxZ: 2.2 },
  { floor: 2, name: 'West Restrooms (2F)', shortLabel: 'WC W', minX: -35, maxX: -21, minZ: 2.2, maxZ: 9.8 },
  { floor: 2, name: 'Music Practice Room', shortLabel: 'MUSIC', minX: 21, maxX: 35, minZ: -5.5, maxZ: 4.5 },
  { floor: 2, name: 'Audio-Visual Studio (2F)', shortLabel: 'A/V', minX: 21, maxX: 35, minZ: 4.5, maxZ: 14.5 },
  { floor: 2, name: 'Counseling Office', shortLabel: 'COUNSEL', minX: 56, maxX: 70, minZ: -14.5, maxZ: 0 },
  { floor: 2, name: 'Classroom 204', shortLabel: 'RM 204', minX: 56, maxX: 70, minZ: 0, maxZ: 14.5 },
  { floor: 2, name: 'Atrium Balcony (2F)', shortLabel: '2F ATRIUM', minX: -15, maxX: 15, minZ: -14.5, maxZ: 14.5 },
  { floor: 2, name: 'Specimen Prep (2F)', shortLabel: 'SPECIMEN', minX: -70, maxX: -50, minZ: 20.5, maxZ: 33 },
  { floor: 2, name: 'Specimen Vault (2F)', shortLabel: 'SPEC VAULT', minX: -70, maxX: -50, minZ: 33, maxZ: 50, secret: true },
  { floor: 2, name: 'Biology & Containment Lab', shortLabel: 'BIO LAB', minX: -50, maxX: -21, minZ: 20.5, maxZ: 50 },
  { floor: 2, name: 'Classroom 201', shortLabel: 'RM 201', minX: -15, maxX: 0, minZ: 20.5, maxZ: 50 },
  { floor: 2, name: 'Classroom 202', shortLabel: 'RM 202', minX: 0, maxX: 15, minZ: 20.5, maxZ: 50 },
  { floor: 2, name: 'Classroom 205', shortLabel: 'RM 205', minX: 21, maxX: 32.8, minZ: 20.5, maxZ: 33 },
  { floor: 2, name: 'Classroom 206', shortLabel: 'RM 206', minX: 38.2, maxX: 50, minZ: 20.5, maxZ: 33 },
  { floor: 2, name: 'Seminar Room 2A', shortLabel: 'SEM 2A', minX: 21, maxX: 35.5, minZ: 37.5, maxZ: 50 },
  { floor: 2, name: 'Seminar Room 2B', shortLabel: 'SEM 2B', minX: 35.5, maxX: 50, minZ: 37.5, maxZ: 50 },
  { floor: 2, name: 'Staff Lounge (2F)', shortLabel: 'STAFF LNG', minX: 50, maxX: 70, minZ: 20.5, maxZ: 37.5 },
  { floor: 2, name: 'Faculty Lounge', shortLabel: 'FAC LOUNGE', minX: 50, maxX: 70, minZ: 37.5, maxZ: 50 },

  // Floor 3
  { floor: 3, name: 'Robotics Bench (3F)', shortLabel: 'ROBOTICS', minX: -70, maxX: -60, minZ: -50, maxZ: -37.5 },
  { floor: 3, name: 'Laser Prep Lab (3F)', shortLabel: 'LASER LAB', minX: -60, maxX: -50, minZ: -50, maxZ: -37.5 },
  { floor: 3, name: 'Physics Lab 302', shortLabel: 'PHYSICS 302', minX: -50, maxX: -21, minZ: -50, maxZ: -20.5 },
  { floor: 3, name: "Principal's Archive", shortLabel: 'ARCHIVE', minX: 21, maxX: 50, minZ: -50, maxZ: -20.5 },
  { floor: 3, name: 'Evidence Vault (3F)', shortLabel: 'EVIDENCE', minX: 50, maxX: 60, minZ: -50, maxZ: -37.5, secret: true },
  { floor: 3, name: "Dean's Safe Room (3F)", shortLabel: 'SAFE ROOM', minX: 60, maxX: 70, minZ: -50, maxZ: -37.5, secret: true },
  { floor: 3, name: 'Archive Document Vault', shortLabel: 'DOC VAULT', minX: 50, maxX: 70, minZ: -37.5, maxZ: -20.5, secret: true },
  { floor: 3, name: 'Chemical Darkroom (3F)', shortLabel: 'DARKROOM', minX: -70, maxX: -56, minZ: -14.5, maxZ: 0 },
  { floor: 3, name: 'Classroom 305', shortLabel: 'RM 305', minX: -70, maxX: -56, minZ: 0, maxZ: 14.5 },
  { floor: 3, name: 'Isolation Study (3F)', shortLabel: 'ISOLATION', minX: -35, maxX: -21, minZ: -5.5, maxZ: 2.2 },
  { floor: 3, name: 'West Restrooms (3F)', shortLabel: 'WC W', minX: -35, maxX: -21, minZ: 2.2, maxZ: 9.8 },
  { floor: 3, name: 'Detention Classroom 307', shortLabel: 'RM 307', minX: 21, maxX: 35, minZ: -5.5, maxZ: 4.5 },
  { floor: 3, name: 'East Restrooms (3F)', shortLabel: 'WC E', minX: 21, maxX: 35, minZ: 4.5, maxZ: 14.5 },
  { floor: 3, name: 'Security Control Room', shortLabel: 'CCTV CTRL', minX: 56, maxX: 70, minZ: -14.5, maxZ: 0 },
  { floor: 3, name: 'Classroom 306', shortLabel: 'RM 306', minX: 56, maxX: 70, minZ: 0, maxZ: 14.5 },
  { floor: 3, name: 'Atrium Balcony (3F)', shortLabel: '3F ATRIUM', minX: -15, maxX: 15, minZ: -14.5, maxZ: 14.5 },
  { floor: 3, name: 'Hazmat Bays (3F)', shortLabel: 'HAZMAT', minX: -70, maxX: -50, minZ: 20.5, maxZ: 33 },
  { floor: 3, name: 'Decon & Breaker Rooms (3F)', shortLabel: 'DECON', minX: -70, maxX: -50, minZ: 33, maxZ: 50 },
  { floor: 3, name: 'Chemistry Lab 301', shortLabel: 'CHEM 301', minX: -50, maxX: -21, minZ: 20.5, maxZ: 50 },
  { floor: 3, name: 'Art Studio (3F)', shortLabel: 'ART', minX: -15, maxX: 0, minZ: 20.5, maxZ: 50 },
  { floor: 3, name: 'Computer Lab 303', shortLabel: 'COMP 303', minX: 0, maxX: 15, minZ: 20.5, maxZ: 50 },
  { floor: 3, name: 'Classroom 308', shortLabel: 'RM 308', minX: 21, maxX: 32.8, minZ: 20.5, maxZ: 33 },
  { floor: 3, name: 'Classroom 309', shortLabel: 'RM 309', minX: 38.2, maxX: 50, minZ: 20.5, maxZ: 33 },
  { floor: 3, name: 'Lecture Hall 304A', shortLabel: 'LEC 304A', minX: 21, maxX: 35.5, minZ: 37.5, maxZ: 50 },
  { floor: 3, name: 'Lecture Hall 304B', shortLabel: 'LEC 304B', minX: 35.5, maxX: 50, minZ: 37.5, maxZ: 50 },
  { floor: 3, name: 'Electrical & HVAC (3F)', shortLabel: 'HVAC', minX: 50, maxX: 70, minZ: 20.5, maxZ: 37.5 },
  { floor: 3, name: 'Roof Utility Storage', shortLabel: 'UTILITY', minX: 50, maxX: 70, minZ: 37.5, maxZ: 50 },
];

function toSvgX(x: number): number {
  return (x + 70) * 4;
}

function toSvgY(z: number): number {
  return (z + 50) * 4;
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// ============================================================================
// REALISTIC SMARTPHONE APP SQUIRCLE ICONS (Visual-Only, Zero Text Labels)
// ============================================================================

const CameraAppIcon: React.FC = () => (
  <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
    <defs>
      <linearGradient id="cam_bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#475569" />
        <stop offset="100%" stopColor="#1e293b" />
      </linearGradient>
      <radialGradient id="cam_lens" cx="42%" cy="38%" r="58%">
        <stop offset="0%" stopColor="#38bdf8" />
        <stop offset="45%" stopColor="#1d4ed8" />
        <stop offset="85%" stopColor="#0f172a" />
        <stop offset="100%" stopColor="#020617" />
      </radialGradient>
    </defs>
    <rect width="64" height="64" rx="15" fill="url(#cam_bg)" />
    <path d="M12 22h10l3-5h14l3 5h10a4 4 0 0 1 4 4v21a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V26a4 4 0 0 1 4-4z" fill="#0f172a" stroke="#94a3b8" strokeWidth="1.5" />
    <circle cx="32" cy="36" r="11.5" fill="#1e293b" stroke="#cbd5e1" strokeWidth="1.6" />
    <circle cx="32" cy="36" r="8.2" fill="url(#cam_lens)" />
    <circle cx="29" cy="33" r="2.2" fill="#e0f2fe" opacity="0.85" />
    <circle cx="48" cy="27" r="2" fill="#f59e0b" />
  </svg>
);

const PhotosAppIcon: React.FC = () => (
  <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
    <defs>
      <linearGradient id="pho_bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="100%" stopColor="#e2e8f0" />
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="15" fill="url(#pho_bg)" />
    <g transform="translate(32 32)">
      <ellipse cx="0" cy="-12" rx="6.5" ry="11.5" fill="#fb7185" opacity="0.92" />
      <ellipse cx="0" cy="-12" rx="6.5" ry="11.5" fill="#fb923c" opacity="0.92" transform="rotate(60)" />
      <ellipse cx="0" cy="-12" rx="6.5" ry="11.5" fill="#facc15" opacity="0.92" transform="rotate(120)" />
      <ellipse cx="0" cy="-12" rx="6.5" ry="11.5" fill="#34d399" opacity="0.92" transform="rotate(180)" />
      <ellipse cx="0" cy="-12" rx="6.5" ry="11.5" fill="#38bdf8" opacity="0.92" transform="rotate(240)" />
      <ellipse cx="0" cy="-12" rx="6.5" ry="11.5" fill="#a78bfa" opacity="0.92" transform="rotate(300)" />
      <circle cx="0" cy="0" r="4.2" fill="#ffffff" />
    </g>
  </svg>
);

const MessagesAppIcon: React.FC = () => (
  <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
    <defs>
      <linearGradient id="msg_bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#4ade80" />
        <stop offset="100%" stopColor="#15803d" />
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="15" fill="url(#msg_bg)" />
    <path
      d="M32 15c-11.6 0-21 7.6-21 17 0 5.1 2.8 9.7 7.3 12.8-.6 3.1-2 6-3.7 7.9 4-.4 8.2-1.8 11.1-3.8 2 .5 4.1.8 6.3.8 11.6 0 21-7.6 21-17s-9.4-17-21-17z"
      fill="#ffffff"
    />
    <circle cx="24" cy="32" r="2.2" fill="#16a34a" />
    <circle cx="32" cy="32" r="2.2" fill="#16a34a" />
    <circle cx="40" cy="32" r="2.2" fill="#16a34a" />
  </svg>
);

const MapAppIcon: React.FC = () => (
  <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
    <rect width="64" height="64" rx="15" fill="#dcfce7" />
    <path d="M0 40L64 14v50H0z" fill="#bbf7d0" />
    <path d="M0 18L64 46" stroke="#fde047" strokeWidth="7" />
    <path d="M18 0L46 64" stroke="#ffffff" strokeWidth="6" />
    <path d="M40 0L22 64" stroke="#38bdf8" strokeWidth="4.5" opacity="0.8" />
    <path
      d="M38 14c-6.1 0-11 4.9-11 11 0 8.2 11 19 11 19s11-10.8 11-19c0-6.1-4.9-11-11-11z"
      fill="#ef4444"
      stroke="#ffffff"
      strokeWidth="2"
    />
    <circle cx="38" cy="25" r="4" fill="#ffffff" />
  </svg>
);

const NotesAppIcon: React.FC = () => (
  <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
    <defs>
      <linearGradient id="note_head" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fbbf24" />
        <stop offset="100%" stopColor="#d97706" />
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="15" fill="#fefce8" />
    <path d="M0 15C0 6.7 6.7 0 15 0h34c8.3 0 15 6.7 15 15v5H0v-5z" fill="url(#note_head)" />
    <line x1="10" y1="29" x2="54" y2="29" stroke="#cbd5e1" strokeWidth="2.2" strokeLinecap="round" />
    <line x1="10" y1="39" x2="54" y2="39" stroke="#cbd5e1" strokeWidth="2.2" strokeLinecap="round" />
    <line x1="10" y1="49" x2="40" y2="49" stroke="#cbd5e1" strokeWidth="2.2" strokeLinecap="round" />
    <rect x="44" y="18" width="5" height="10" rx="1.5" fill="#dc2626" />
  </svg>
);

const VitalsAppIcon: React.FC = () => (
  <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
    <defs>
      <linearGradient id="vit_bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="100%" stopColor="#f1f5f9" />
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="15" fill="url(#vit_bg)" />
    <path
      d="M32 50S13 38.6 13 24.5c0-6.1 4.8-10.8 10.6-10.8 3.6 0 6.8 1.9 8.4 4.7 1.6-2.8 4.8-4.7 8.4-4.7 5.8 0 10.6 4.7 10.6 10.8C51 38.6 32 50 32 50z"
      fill="#ef4444"
    />
    <path
      d="M17 31h7.5l3-6.5 4.2 12 3.3-7.5 2.5 2H47"
      fill="none"
      stroke="#ffffff"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const FlashlightAppIcon: React.FC<{ active: boolean }> = ({ active }) => (
  <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
    <defs>
      <linearGradient id="fl_bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={active ? '#f59e0b' : '#334155'} />
        <stop offset="100%" stopColor={active ? '#92400e' : '#0f172a'} />
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="15" fill="url(#fl_bg)" />
    {active && (
      <polygon points="21,18 43,18 50,7 14,7" fill="#fef08a" opacity="0.65" />
    )}
    <path d="M21 18h22l-3.5 9h-15z" fill="#e2e8f0" />
    <rect x="25.5" y="27" width="13" height="26" rx="3" fill="#94a3b8" />
    <rect x="28.5" y="34" width="7" height="9" rx="2.5" fill={active ? '#fef08a' : '#1e293b'} />
  </svg>
);

const SettingsAppIcon: React.FC = () => (
  <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
    <defs>
      <linearGradient id="set_bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#94a3b8" />
        <stop offset="100%" stopColor="#475569" />
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="15" fill="url(#set_bg)" />
    <g transform="translate(32 32)" fill="none" stroke="#f8fafc" strokeWidth="3.6">
      <circle r="11.5" />
      <circle r="5" fill="#1e293b" stroke="none" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
        <rect
          key={deg}
          x="-2.4"
          y="-18.5"
          width="4.8"
          height="6"
          rx="1.2"
          fill="#f8fafc"
          stroke="none"
          transform={`rotate(${deg})`}
        />
      ))}
    </g>
  </svg>
);

const TorchToggleIcon: React.FC<{ active: boolean }> = ({ active }) => (
  <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
    <defs>
      <radialGradient id="bulb_glow" cx="50%" cy="42%" r="55%">
        <stop offset="0%" stopColor={active ? '#fef08a' : '#334155'} />
        <stop offset="100%" stopColor={active ? '#d97706' : '#0f172a'} />
      </radialGradient>
    </defs>
    <rect width="64" height="64" rx="15" fill="url(#bulb_glow)" />
    <path
      d="M32 14a12 12 0 0 0-8 20.9c1.5 1.4 2.4 3.2 2.7 5.1h10.6c.3-1.9 1.2-3.7 2.7-5.1A12 12 0 0 0 32 14z"
      fill={active ? '#ffffff' : '#94a3b8'}
    />
    <rect x="26.5" y="42" width="11" height="4" rx="1.5" fill="#cbd5e1" />
    <rect x="28" y="47.5" width="8" height="3.5" rx="1.5" fill="#64748b" />
  </svg>
);

const BatteryAppIcon: React.FC<{ low: boolean; hasSpare: boolean }> = ({ low, hasSpare }) => (
  <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
    <defs>
      <linearGradient id="bat_bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={low && hasSpare ? '#f59e0b' : '#10b981'} />
        <stop offset="100%" stopColor={low && hasSpare ? '#b45309' : '#065f46'} />
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="15" fill="url(#bat_bg)" />
    <rect x="27" y="12" width="10" height="4.5" rx="1.5" fill="#e2e8f0" />
    <rect x="20" y="16.5" width="24" height="35" rx="4.5" fill="#064e3b" stroke="#ffffff" strokeWidth="2.4" />
    <path d="M33.5 22L26 35h6l-1.5 10L38 32h-6l1.5-10z" fill="#fde047" />
  </svg>
);

const SoundToggleIcon: React.FC<{ enabled: boolean }> = ({ enabled }) => (
  <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
    <defs>
      <linearGradient id="snd_bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={enabled ? '#38bdf8' : '#475569'} />
        <stop offset="100%" stopColor={enabled ? '#0369a1' : '#1e293b'} />
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="15" fill="url(#snd_bg)" />
    <path d="M16 26h8l10-8v28l-10-8h-8z" fill="#ffffff" />
    {enabled ? (
      <g fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round">
        <path d="M40 25a9 9 0 0 1 0 14" />
        <path d="M46 20a16 16 0 0 1 0 24" />
      </g>
    ) : (
      <line x1="16" y1="48" x2="48" y2="16" stroke="#ef4444" strokeWidth="4" strokeLinecap="round" />
    )}
  </svg>
);

const NightModeIcon: React.FC<{ enabled: boolean }> = ({ enabled }) => (
  <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
    <defs>
      <linearGradient id="ng_bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={enabled ? '#6366f1' : '#334155'} />
        <stop offset="100%" stopColor={enabled ? '#1e1b4b' : '#0f172a'} />
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="15" fill="url(#ng_bg)" />
    <path
      d="M39 17a15 15 0 1 0 10.5 25.6A13 13 0 0 1 39 17z"
      fill={enabled ? '#fef08a' : '#94a3b8'}
    />
    <circle cx="44" cy="21" r="2" fill={enabled ? '#ffffff' : '#64748b'} />
    <circle cx="49" cy="27" r="1.4" fill={enabled ? '#ffffff' : '#64748b'} />
  </svg>
);

export const PhoneModal: React.FC<PhoneModalProps> = ({
  hud,
  onSelectApp,
  onTakePhoto,
  onToggleFlashlight,
  onReloadBattery,
  onUseMedkit,
  onUpdateSettings,
  onOpenDocument,
  onClose,
}) => {
  const activeApp: PhoneAppId = hud.phoneActiveApp ?? 'home';
  const messages = hud.phoneMessages ?? [];
  const photos = hud.phonePhotos ?? [];
  const settings: PhoneSettings = hud.phoneSettings ?? {
    vibration: true,
    soundEnabled: true,
    brightness: 0.9,
    nightFilter: true,
    glitchEffects: true,
  };
  const discoveredZones = useMemo(
    () => new Set(hud.discoveredZones ?? ['Reception & Main Foyer']),
    [hud.discoveredZones]
  );

  const [mapFloor, setMapFloor] = useState<FloorId>(hud.floor);
  const [notesFilter, setNotesFilter] = useState<'all' | 'docs' | 'clues'>('all');
  const [selectedPhoto, setSelectedPhoto] = useState<PhonePhotoEntry | null>(null);

  const clues: ClueEntry[] = hud.clues ?? [];
  const loreDocs: LoreDocumentEntry[] = hud.loreDocuments ?? [];
  const drawerDocs: ReadableDocument[] = hud.drawerDocs ?? [];
  const cabinetDocs: ReadableDocument[] = hud.cabinetDocs ?? [];

  const allDocs: ReadableDocument[] = useMemo(() => {
    const map = new Map<string, ReadableDocument>();
    for (const d of cabinetDocs) map.set(d.id, d);
    for (const d of drawerDocs) map.set(d.id, d);
    for (const l of loreDocs) map.set(l.id, loreEntryToReadable(l));
    return Array.from(map.values());
  }, [cabinetDocs, drawerDocs, loreDocs]);

  const totalNotesCount = allDocs.length + clues.length;
  const unreadCount = hud.unreadMessages ?? 0;
  const glitchIntensity = hud.phoneGlitchIntensity ?? 0;
  const batteryPct = Math.round(hud.batteryPct ?? 100);
  const spareBatteries = hud.spareBatteries ?? 0;
  const healthPct = Math.round(hud.injury?.health ?? 100);
  const maxHealthPct = Math.round(hud.injury?.maxHealth ?? 100);
  const medkitsCarried = hud.injury?.medkitsCarried ?? 0;
  const maxMedkits = hud.injury?.maxMedkits ?? 3;

  const lastCameraPhoto = useMemo(
    () => photos.find((p) => p.source === 'camera') ?? null,
    [photos]
  );

  const px = toSvgX(hud.playerMapX);
  const py = toSvgY(hud.playerMapZ);
  const fwdX = Math.sin(hud.playerYaw);
  const fwdZ = Math.cos(hud.playerYaw);
  const arrowDeg = (Math.atan2(fwdX, -fwdZ) * 180) / Math.PI;

  const floorRooms = useMemo(
    () => FOG_ROOMS.filter((r) => r.floor === mapFloor),
    [mapFloor]
  );
  const floorDiscoveredCount = useMemo(
    () => floorRooms.filter((r) => discoveredZones.has(r.name)).length,
    [floorRooms, discoveredZones]
  );

  const appTitle =
    activeApp === 'messages'
      ? 'Messages'
      : activeApp === 'notes'
      ? 'Notes'
      : activeApp === 'camera'
      ? 'Camera'
      : activeApp === 'flashlight'
      ? 'Flashlight'
      : activeApp === 'map'
      ? 'Maps'
      : activeApp === 'gallery'
      ? 'Photos'
      : activeApp === 'vitals'
      ? 'Health & Vitals'
      : 'Settings';

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#030508]/88 p-3 sm:p-4"
      onClick={onClose}
    >
      {/* Realistic Smartphone Chassis with Side Hardware Buttons */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative flex max-h-[650px] w-full max-w-[374px] flex-col rounded-[42px] bg-[#161920] p-[9px] text-zinc-100 shadow-[0_28px_90px_rgba(0,0,0,0.95)] ring-1 transition-transform ${
          hud.phoneVibrating
            ? 'translate-x-[1px] -translate-y-[1px] ring-red-500/85'
            : hud.phoneRinging
            ? 'ring-red-500/75'
            : 'ring-zinc-500/45'
        }`}
        style={{
          filter: `brightness(${settings.brightness.toFixed(2)})`,
        }}
      >
        {/* Left Side Volume & Silent Toggle Hardware Keys */}
        <div aria-hidden="true" className="pointer-events-none absolute top-[92px] -left-[4px] h-6 w-[4px] rounded-l-sm bg-zinc-600" />
        <div aria-hidden="true" className="pointer-events-none absolute top-[128px] -left-[4px] h-11 w-[4px] rounded-l-sm bg-zinc-600" />
        <div aria-hidden="true" className="pointer-events-none absolute top-[180px] -left-[4px] h-11 w-[4px] rounded-l-sm bg-zinc-600" />
        {/* Right Side Power / Lock Key */}
        <div aria-hidden="true" className="pointer-events-none absolute top-[148px] -right-[4px] h-14 w-[4px] rounded-r-sm bg-zinc-600" />

        {/* Inner OLED Display Bezel */}
        <div className="relative flex flex-1 flex-col overflow-hidden rounded-[34px] border border-black bg-[#06090e]">
          {/* Realistic Top Smartphone Status Bar + Dynamic Island */}
          <div className="relative flex items-center justify-between bg-[#070b11]/95 px-5 pt-2.5 pb-2 text-[11px] font-semibold text-zinc-100">
            <span className="font-mono-num tracking-tight">{formatClock(hud.elapsedSeconds)}</span>

            {/* Dynamic Island Speaker & Front Camera Module */}
            <div
              aria-hidden="true"
              className={`flex h-5 w-24 items-center justify-between rounded-full border px-2.5 ${
                hud.phoneRinging
                  ? 'border-red-500/70 bg-[#1a080c]'
                  : 'border-white/10 bg-black'
              }`}
            >
              <span className="h-1 w-9 rounded-full bg-zinc-800" />
              <span className="h-2.5 w-2.5 rounded-full border border-zinc-700 bg-[#0b172a]" />
            </div>

            <div className="flex items-center gap-1.5">
              {/* Signal bars */}
              <svg viewBox="0 0 16 12" className="h-3 w-3.5 text-zinc-400" aria-hidden="true">
                <rect x="1" y="8" width="2.2" height="3" rx="0.6" fill="currentColor" opacity="0.9" />
                <rect x="4.5" y="6" width="2.2" height="5" rx="0.6" fill="currentColor" opacity="0.35" />
                <rect x="8" y="3.5" width="2.2" height="7.5" rx="0.6" fill="currentColor" opacity="0.25" />
                <rect x="11.5" y="1" width="2.2" height="10" rx="0.6" fill="currentColor" opacity="0.25" />
              </svg>
              {/* Battery Gauge */}
              <div className="flex items-center gap-0.5">
                <div className="relative flex h-3 w-5 items-center rounded-[3px] border border-zinc-400/70 p-[1.5px]">
                  <div
                    className={`h-full rounded-[1px] ${
                      batteryPct <= 20
                        ? 'bg-red-500'
                        : batteryPct <= 45
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                    }`}
                    style={{ width: `${Math.max(8, Math.min(100, batteryPct))}%` }}
                  />
                </div>
                <div className="h-1.5 w-[2px] rounded-r-sm bg-zinc-400/70" />
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Put Phone Away"
                title="Close Phone"
                className="ml-1 flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-zinc-300 transition-colors hover:bg-white/20 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Open App Header Bar (only shown inside opened apps, keeping Home Screen pure & authentic) */}
          {activeApp !== 'home' && (
            <div className="flex items-center justify-between border-b border-white/10 bg-[#0d131d] px-3.5 py-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPhoto(null);
                    onSelectApp('home');
                  }}
                  aria-label="Back to Phone Home"
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full border border-white/15 bg-[#121a27] text-zinc-200 hover:border-white/30 hover:text-white"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <div>
                  <h2 className="text-xs font-bold tracking-wider text-zinc-100 uppercase">
                    {appTitle}
                  </h2>
                  <p className="text-[10px] text-zinc-400">
                    {hud.floor === 0 ? 'Sub-Level B' : `Floor ${hud.floor}`} · {hud.zoneName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Phone"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full border border-white/15 bg-[#121824] text-zinc-300 hover:border-white/30 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Screen Body */}
          <div
            className={`relative flex-1 overflow-y-auto ${
              activeApp === 'home'
                ? settings.nightFilter
                  ? 'flex flex-col justify-between bg-[radial-gradient(circle_at_50%_18%,rgba(30,58,138,0.34),rgba(7,11,17,0.98)_65%)] px-4 pt-3 pb-3'
                  : 'flex flex-col justify-between bg-[radial-gradient(circle_at_50%_18%,rgba(51,65,85,0.4),rgba(9,13,20,0.98)_65%)] px-4 pt-3 pb-3'
                : settings.nightFilter
                ? 'bg-gradient-to-b from-[#070b10] via-[#091118] to-[#06090d] p-3.5'
                : 'bg-[#090d14] p-3.5'
            }`}
          >
            {/* Subtle Horror Glitch Scanline Overlay */}
            {settings.glitchEffects && glitchIntensity > 0.04 && (
              <div
                className="pointer-events-none absolute inset-0 z-20"
                style={{
                  opacity: Math.min(0.45, glitchIntensity * 0.45),
                  background:
                    'repeating-linear-gradient(0deg, rgba(220,38,38,0.18) 0px, rgba(220,38,38,0.18) 2px, rgba(56,189,248,0.12) 2px, transparent 5px)',
                }}
              />
            )}

            {/* 0. REALISTIC SMARTPHONE HOME SCREEN (Visual App Icons Only, No Text Labels) */}
            {activeApp === 'home' && (
              <>
                <div className="space-y-4">
                  {/* Minimal Wallpaper Time & Location Header */}
                  <div className="pt-2 text-center select-none">
                    <div className="font-mono-num text-4xl font-light tracking-tight text-zinc-100">
                      {formatClock(hud.elapsedSeconds)}
                    </div>
                    <div className="mt-0.5 text-[11px] font-medium text-zinc-400">
                      {hud.floor === 0 ? 'Basement' : `Floor ${hud.floor}`} · {hud.zoneName}
                    </div>
                  </div>

                  {/* Active Incoming Call Alert (only when ringing) */}
                  {hud.phoneRinging && (
                    <button
                      type="button"
                      onClick={() => onSelectApp('messages')}
                      aria-label="Open incoming call alert"
                      className="flex w-full items-center justify-between rounded-2xl border border-red-500/60 bg-[#220a10]/95 px-3.5 py-2.5 shadow-lg"
                    >
                      <PhoneIncoming className="h-5 w-5 animate-pulse text-red-400" />
                      <span className="h-2 w-20 rounded-full bg-red-400/35" />
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500 text-white">
                        <PhoneIncoming className="h-4 w-4" />
                      </span>
                    </button>
                  )}

                  {/* 4x2 Visual Squircle App Grid (Zero Text Labels / Zero App Names) */}
                  <div className="grid grid-cols-4 gap-3.5 pt-2">
                    <button
                      type="button"
                      onClick={() => onSelectApp('notes')}
                      aria-label="Notes"
                      title="Notes"
                      className="group relative mx-auto aspect-square w-full max-w-[64px] rounded-[15px] shadow-[0_6px_14px_rgba(0,0,0,0.45)] transition-transform hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
                    >
                      <NotesAppIcon />
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectApp('vitals')}
                      aria-label="Health & Vitals"
                      title="Health & Vitals"
                      className="group relative mx-auto aspect-square w-full max-w-[64px] rounded-[15px] shadow-[0_6px_14px_rgba(0,0,0,0.45)] transition-transform hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
                    >
                      <VitalsAppIcon />
                      {healthPct < 55 && (
                        <span className="absolute -top-1 -right-1 h-3 w-3 rounded-full border border-[#06090e] bg-red-500" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectApp('flashlight')}
                      aria-label="Flashlight App"
                      title="Flashlight"
                      className="group relative mx-auto aspect-square w-full max-w-[64px] rounded-[15px] shadow-[0_6px_14px_rgba(0,0,0,0.45)] transition-transform hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
                    >
                      <FlashlightAppIcon active={hud.flashlightOn} />
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectApp('settings')}
                      aria-label="Settings"
                      title="Settings"
                      className="group relative mx-auto aspect-square w-full max-w-[64px] rounded-[15px] shadow-[0_6px_14px_rgba(0,0,0,0.45)] transition-transform hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
                    >
                      <SettingsAppIcon />
                    </button>

                    <button
                      type="button"
                      onClick={onToggleFlashlight}
                      aria-label={hud.flashlightOn ? 'Turn Flashlight Off' : 'Turn Flashlight On'}
                      title={hud.flashlightOn ? 'Torch On (Tap to Toggle)' : 'Torch Off (Tap to Toggle)'}
                      className="group relative mx-auto aspect-square w-full max-w-[64px] rounded-[15px] shadow-[0_6px_14px_rgba(0,0,0,0.45)] transition-transform hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
                    >
                      <TorchToggleIcon active={hud.flashlightOn} />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (spareBatteries > 0 && batteryPct < 98) {
                          onReloadBattery();
                        } else {
                          onSelectApp('flashlight');
                        }
                      }}
                      aria-label="Battery Cell"
                      title="Battery Cell"
                      className="group relative mx-auto aspect-square w-full max-w-[64px] rounded-[15px] shadow-[0_6px_14px_rgba(0,0,0,0.45)] transition-transform hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
                    >
                      <BatteryAppIcon low={batteryPct <= 25} hasSpare={spareBatteries > 0} />
                      {spareBatteries > 0 && (
                        <span className="absolute -top-1 -right-1 flex h-5 min-w-[20px] items-center justify-center rounded-full border border-[#06090e] bg-amber-500 px-1 font-mono-num text-[10px] font-bold text-zinc-950">
                          {spareBatteries}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
                      aria-label={settings.soundEnabled ? 'Mute Phone Audio' : 'Unmute Phone Audio'}
                      title={settings.soundEnabled ? 'Sound On' : 'Sound Muted'}
                      className="group relative mx-auto aspect-square w-full max-w-[64px] rounded-[15px] shadow-[0_6px_14px_rgba(0,0,0,0.45)] transition-transform hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
                    >
                      <SoundToggleIcon enabled={settings.soundEnabled} />
                    </button>

                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ nightFilter: !settings.nightFilter })}
                      aria-label={settings.nightFilter ? 'Disable Night Filter' : 'Enable Night Filter'}
                      title={settings.nightFilter ? 'Night Filter On' : 'Night Filter Off'}
                      className="group relative mx-auto aspect-square w-full max-w-[64px] rounded-[15px] shadow-[0_6px_14px_rgba(0,0,0,0.45)] transition-transform hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
                    >
                      <NightModeIcon enabled={settings.nightFilter} />
                    </button>
                  </div>
                </div>

                {/* Bottom Frosted Glass Smartphone Dock (4 Pinned Visual-Only Icons) */}
                <div className="mt-6 rounded-[24px] border border-white/15 bg-white/[0.08] p-2.5 backdrop-blur-md">
                  <div className="grid grid-cols-4 gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectApp('messages')}
                      aria-label="Messages"
                      title="Messages"
                      className="relative mx-auto aspect-square w-full max-w-[60px] rounded-[15px] shadow-[0_6px_14px_rgba(0,0,0,0.45)] transition-transform hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
                    >
                      <MessagesAppIcon />
                      {unreadCount > 0 && (
                        <span className="absolute -top-1 -right-1 flex h-5 min-w-[20px] items-center justify-center rounded-full border border-[#06090e] bg-red-500 px-1 font-mono-num text-[10px] font-bold text-white">
                          {unreadCount}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectApp('camera')}
                      aria-label="Camera"
                      title="Camera"
                      className="mx-auto aspect-square w-full max-w-[60px] rounded-[15px] shadow-[0_6px_14px_rgba(0,0,0,0.45)] transition-transform hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
                    >
                      <CameraAppIcon />
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectApp('gallery')}
                      aria-label="Photos"
                      title="Photos"
                      className="mx-auto aspect-square w-full max-w-[60px] rounded-[15px] shadow-[0_6px_14px_rgba(0,0,0,0.45)] transition-transform hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
                    >
                      <PhotosAppIcon />
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectApp('map')}
                      aria-label="Map"
                      title="Map"
                      className="mx-auto aspect-square w-full max-w-[60px] rounded-[15px] shadow-[0_6px_14px_rgba(0,0,0,0.45)] transition-transform hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
                    >
                      <MapAppIcon />
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* 1. MESSAGES APP */}
            {activeApp === 'messages' && (
              <div className="space-y-2.5">
                {messages.length === 0 ? (
                  <div className="rounded-lg border border-white/10 bg-[#0d121a] p-4 text-center text-xs text-zinc-400">
                    No intercepted alerts yet.
                  </div>
                ) : (
                  messages.map((msg) => {
                    const toneBorder =
                      msg.kind === 'threat' || msg.kind === 'warning'
                        ? 'border-red-500/40 bg-[#170b0f]'
                        : msg.kind === 'predictive'
                        ? 'border-amber-500/40 bg-[#161009]'
                        : 'border-sky-500/35 bg-[#0b131d]';
                    const senderTone =
                      msg.kind === 'threat' || msg.kind === 'warning'
                        ? 'text-red-400'
                        : msg.kind === 'predictive'
                        ? 'text-amber-300'
                        : 'text-sky-300';
                    return (
                      <div key={msg.id} className={`rounded-lg border p-3 ${toneBorder}`}>
                        <div className="flex items-center justify-between text-[10px]">
                          <span className={`font-bold tracking-wider uppercase ${senderTone}`}>
                            {msg.sender}
                          </span>
                          <span className="font-mono-num text-zinc-500">
                            +{formatClock(msg.timestampSec)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-zinc-100">{msg.body}</p>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* 2. NOTES APP (Synced Docs & Clues with EN/AR Paper Reader) */}
            {activeApp === 'notes' && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setNotesFilter('all')}
                    className={`min-h-[38px] rounded border font-semibold ${
                      notesFilter === 'all'
                        ? 'border-amber-400 bg-amber-400 text-zinc-950'
                        : 'border-white/10 bg-[#101620] text-zinc-300'
                    }`}
                  >
                    All ({totalNotesCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotesFilter('docs')}
                    className={`min-h-[38px] rounded border font-semibold ${
                      notesFilter === 'docs'
                        ? 'border-emerald-400 bg-emerald-400 text-zinc-950'
                        : 'border-white/10 bg-[#101620] text-zinc-300'
                    }`}
                  >
                    Papers ({allDocs.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotesFilter('clues')}
                    className={`min-h-[38px] rounded border font-semibold ${
                      notesFilter === 'clues'
                        ? 'border-sky-400 bg-sky-400 text-zinc-950'
                        : 'border-white/10 bg-[#101620] text-zinc-300'
                    }`}
                  >
                    Clues ({clues.length})
                  </button>
                </div>

                {totalNotesCount === 0 ? (
                  <div className="rounded-lg border border-white/10 bg-[#0d121a] p-4 text-center text-xs text-zinc-400">
                    No documents or clues synced yet. Search storage cabinets, desk drawers, and classroom notes.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {(notesFilter === 'all' || notesFilter === 'docs') &&
                      allDocs.map((doc) => (
                        <div
                          key={doc.id}
                          className="rounded-lg border border-emerald-500/30 bg-[#0a1312] p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-emerald-300">{doc.title}</span>
                            <span className="text-[10px] text-zinc-400">
                              {doc.floor === 0 ? 'B' : `${doc.floor}F`}
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-[11px] text-zinc-300">
                            {doc.clueHighlightEn ?? doc.bodyEn}
                          </p>
                          <button
                            type="button"
                            onClick={() => onOpenDocument(doc)}
                            className="mt-2 inline-flex min-h-[38px] items-center gap-1.5 rounded border border-emerald-400/40 bg-emerald-500/15 px-3 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Open EN / العربية Paper
                          </button>
                        </div>
                      ))}

                    {(notesFilter === 'all' || notesFilter === 'clues') &&
                      clues.map((c) => (
                        <div
                          key={c.id}
                          className="rounded-lg border border-amber-500/30 bg-[#141009] p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-amber-300">{c.title}</span>
                            <span className="text-[10px] text-zinc-400">
                              {c.floor === 0 ? 'B' : `${c.floor}F`}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-zinc-200">{c.body}</p>
                          <button
                            type="button"
                            onClick={() => onOpenDocument(clueEntryToReadable(c))}
                            className="mt-2 inline-flex min-h-[38px] items-center gap-1.5 rounded border border-amber-400/40 bg-amber-500/15 px-3 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Open EN / العربية Paper
                          </button>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            )}

            {/* 3. CAMERA APP (Live Snapshot & Anomaly/Clue Scanner) */}
            {activeApp === 'camera' && (
              <div className="space-y-3">
                <div className="relative overflow-hidden rounded-lg border border-emerald-500/35 bg-[#04070a]">
                  {lastCameraPhoto?.dataUrl ? (
                    <img
                      src={lastCameraPhoto.dataUrl}
                      alt={lastCameraPhoto.title}
                      className="h-48 w-full object-cover opacity-90"
                    />
                  ) : (
                    <div className="flex h-48 flex-col items-center justify-center px-4 text-center">
                      <Camera className="h-7 w-7 text-emerald-400/70" />
                      <p className="mt-2 text-xs text-zinc-300">
                        Optical Sensor Ready · Aim toward corridors, wall writing, keycards, or threats
                      </p>
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-3 border border-emerald-400/30">
                    <div className="absolute top-1.5 left-2 font-mono-num text-[9px] font-bold text-emerald-300">
                      REC · {hud.floor === 0 ? 'B' : `${hud.floor}F`}
                    </div>
                    <div className="absolute top-1.5 right-2 font-mono-num text-[9px] text-zinc-300">
                      {hud.flashlightOn ? 'FLASH ON' : 'LOW LIGHT'}
                    </div>
                  </div>
                </div>

                {lastCameraPhoto?.clueAnalysis && (
                  <div className="rounded-lg border border-amber-500/40 bg-[#171108] p-2.5 text-xs text-amber-200">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-amber-400">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Sensor Analysis
                    </div>
                    <p className="mt-1">{lastCameraPhoto.clueAnalysis}</p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onTakePhoto}
                    className="flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-emerald-400/50 bg-emerald-500 text-xs font-bold text-zinc-950 hover:bg-emerald-400 active:scale-95"
                  >
                    <Camera className="h-4 w-4" />
                    Take Photo
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectApp('gallery')}
                    className="flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#101620] text-xs font-semibold text-zinc-200 hover:border-white/30"
                  >
                    <ImageIcon className="h-4 w-4" />
                    Photos ({photos.length})
                  </button>
                </div>
              </div>
            )}

            {/* 4. FLASHLIGHT APP */}
            {activeApp === 'flashlight' && (
              <div className="space-y-3">
                <div className="rounded-xl border border-white/10 bg-[#0b1119] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-300">Battery Charge</span>
                    <span
                      className={`font-mono-num text-lg font-bold ${
                        batteryPct <= 20
                          ? 'text-red-400'
                          : batteryPct <= 45
                          ? 'text-amber-300'
                          : 'text-emerald-300'
                      }`}
                    >
                      {batteryPct}%
                    </span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-sm bg-black/60">
                    <div
                      className={`h-full transition-[width] duration-150 ${
                        batteryPct <= 20
                          ? 'bg-red-500'
                          : batteryPct <= 45
                          ? 'bg-amber-400'
                          : 'bg-emerald-400'
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, batteryPct))}%` }}
                    />
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-xs text-zinc-400">
                    <span>Spare Battery Cells</span>
                    <span className="font-mono-num font-bold text-zinc-100">{spareBatteries}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onToggleFlashlight}
                  className={`flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl border text-sm font-bold tracking-wider uppercase active:scale-95 ${
                    hud.flashlightOn
                      ? 'border-amber-400/60 bg-amber-400 text-zinc-950'
                      : 'border-white/20 bg-[#121a26] text-zinc-100 hover:border-white/35'
                  }`}
                >
                  <Flashlight className="h-5 w-5" />
                  {hud.flashlightOn ? 'Turn Flashlight OFF' : 'Turn Flashlight ON'}
                </button>

                <button
                  type="button"
                  onClick={onReloadBattery}
                  disabled={spareBatteries <= 0 || batteryPct >= 98}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-sky-400/40 bg-sky-500/15 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <BatteryCharging className="h-4 w-4" />
                  Insert Spare Cell ({spareBatteries} left)
                </button>
              </div>
            )}

            {/* 5. FOG-OF-WAR MAP APP */}
            {activeApp === 'map' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex rounded-md border border-white/10 bg-[#080c12] p-0.5 text-xs">
                    {([0, 1, 2, 3] as const).map((fl) => (
                      <button
                        key={fl}
                        type="button"
                        onClick={() => setMapFloor(fl)}
                        className={`min-h-[38px] rounded px-3 font-semibold ${
                          mapFloor === fl
                            ? 'bg-cyan-400 text-zinc-950'
                            : 'text-zinc-300 hover:text-white'
                        }`}
                      >
                        {fl === 0 ? 'B' : `${fl}F`}
                      </button>
                    ))}
                  </div>
                  <span className="font-mono-num text-[11px] text-cyan-300">
                    {floorDiscoveredCount}/{floorRooms.length} Explored
                  </span>
                </div>

                <div className="overflow-hidden rounded-lg border border-cyan-500/25 bg-[#04070b]">
                  <svg viewBox="0 0 560 400" className="h-auto w-full select-none">
                    <rect x="0" y="0" width="560" height="400" fill="#04070b" />

                    <rect
                      x="2"
                      y="2"
                      width="556"
                      height="396"
                      fill="#070b11"
                      stroke="#1e293b"
                      strokeWidth="1.5"
                      strokeDasharray="6 4"
                    />

                    {(discoveredZones.has(
                      mapFloor === 0 ? 'Secret Basement Corridor' : `${mapFloor}F Corridor`
                    ) ||
                      floorDiscoveredCount > 0) &&
                      mapFloor !== 0 && (
                        <g fill="#0c1522" stroke="#1e3a5f" strokeWidth="1">
                          <rect x={toSvgX(-70)} y={toSvgY(-20.5)} width={560} height={24} />
                          <rect x={toSvgX(-70)} y={toSvgY(14.5)} width={560} height={24} />
                          <rect x={toSvgX(-21)} y={toSvgY(-20.5)} width={24} height={164} />
                          <rect x={toSvgX(15)} y={toSvgY(-20.5)} width={24} height={164} />
                        </g>
                      )}

                    {floorRooms.map((room) => {
                      const known = discoveredZones.has(room.name);
                      const rx = toSvgX(room.minX);
                      const ry = toSvgY(room.minZ);
                      const rw = (room.maxX - room.minX) * 4;
                      const rh = (room.maxZ - room.minZ) * 4;
                      if (!known) {
                        if (room.secret) return null;
                        return (
                          <rect
                            key={room.name}
                            x={rx}
                            y={ry}
                            width={rw}
                            height={rh}
                            fill="#05080d"
                            stroke="#111827"
                            strokeWidth="1"
                          />
                        );
                      }
                      const isHere = hud.floor === mapFloor && hud.zoneName === room.name;
                      return (
                        <g key={room.name}>
                          <rect
                            x={rx}
                            y={ry}
                            width={rw}
                            height={rh}
                            fill={isHere ? '#0f293d' : room.secret ? '#22101a' : '#112132'}
                            stroke={isHere ? '#38bdf8' : room.secret ? '#f43f5e' : '#38bdf8'}
                            strokeOpacity={isHere ? 1 : 0.45}
                            strokeWidth={isHere ? 2 : 1.1}
                          />
                          <text
                            x={rx + rw / 2}
                            y={ry + rh / 2 + 2}
                            textAnchor="middle"
                            fill={isHere ? '#bae6fd' : '#94a3b8'}
                            fontSize={rw < 44 ? '5.2' : '7'}
                            fontWeight="600"
                          >
                            {room.shortLabel}
                          </text>
                        </g>
                      );
                    })}

                    {mapFloor === hud.floor && (
                      <g transform={`translate(${px}, ${py}) rotate(${arrowDeg})`}>
                        <polygon
                          points="0,-10 7,7 0,3 -7,7"
                          fill="#fbbf24"
                          stroke="#05070b"
                          strokeWidth="1.5"
                        />
                      </g>
                    )}
                  </svg>
                </div>
                <p className="text-[11px] leading-relaxed text-zinc-400">
                  Fog-of-War active: Areas reveal automatically as you explore. Hidden vaults stay concealed until entered.
                </p>
              </div>
            )}

            {/* 6. GALLERY / PHOTOS APP */}
            {activeApp === 'gallery' && (
              <div className="space-y-3">
                {selectedPhoto ? (
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => setSelectedPhoto(null)}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded border border-white/15 bg-[#101622] px-3 text-xs font-medium text-zinc-200"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Back to Photos
                    </button>
                    <div className="overflow-hidden rounded-lg border border-white/15 bg-[#0c1119]">
                      {selectedPhoto.dataUrl ? (
                        <img
                          src={selectedPhoto.dataUrl}
                          alt={selectedPhoto.title}
                          className="h-52 w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-40 flex-col items-center justify-center bg-gradient-to-b from-[#171214] to-[#0a0b0f] p-4 text-center">
                          <ImageIcon className="h-7 w-7 text-amber-300/70" />
                          <span className="mt-2 text-xs font-bold tracking-wider text-amber-200 uppercase">
                            Recovered Evidence Print
                          </span>
                        </div>
                      )}
                      <div className="p-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-zinc-100">{selectedPhoto.title}</span>
                          <span className="font-mono-num text-[10px] text-zinc-400">
                            {selectedPhoto.floor === 0 ? 'B' : `${selectedPhoto.floor}F`}
                          </span>
                        </div>
                        <p className="mt-1 text-zinc-300">{selectedPhoto.caption}</p>
                        {selectedPhoto.clueAnalysis && (
                          <div className="mt-2 rounded border border-amber-500/35 bg-amber-950/30 p-2 text-[11px] text-amber-200">
                            {selectedPhoto.clueAnalysis}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : photos.length === 0 ? (
                  <div className="rounded-lg border border-white/10 bg-[#0d121a] p-4 text-center text-xs text-zinc-400">
                    Photos empty. Capture scenes with the Camera app or inspect old photographs inside drawers and cabinets.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    {photos.map((photo) => (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={() => setSelectedPhoto(photo)}
                        className="overflow-hidden rounded-lg border border-white/15 bg-[#0c111a] text-left hover:border-purple-400/60"
                      >
                        {photo.dataUrl ? (
                          <img
                            src={photo.dataUrl}
                            alt={photo.title}
                            className="h-24 w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-24 flex-col items-center justify-center bg-[#151113] p-2 text-center">
                            <ImageIcon className="h-5 w-5 text-amber-300/75" />
                            <span className="mt-1 text-[10px] font-semibold text-amber-200">
                              Found Photo
                            </span>
                          </div>
                        )}
                        <div className="p-2">
                          <div className="truncate text-[11px] font-semibold text-zinc-100">
                            {photo.title}
                          </div>
                          <div className="truncate text-[10px] text-zinc-400">{photo.zone}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 7. HEALTH & VITALS APP */}
            {activeApp === 'vitals' && (
              <div className="space-y-3">
                <div className="rounded-xl border border-white/10 bg-[#0b1119] p-4">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                      <HeartPulse className="h-4 w-4 text-red-400" />
                      Physical Condition
                    </span>
                    <span
                      className={`font-mono-num text-base font-bold ${
                        healthPct <= 35
                          ? 'text-red-400'
                          : healthPct <= 65
                          ? 'text-amber-300'
                          : 'text-emerald-300'
                      }`}
                    >
                      {healthPct}/{maxHealthPct} HP
                    </span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-sm bg-black/60">
                    <div
                      className={`h-full transition-[width] duration-150 ${
                        healthPct <= 35
                          ? 'bg-red-500'
                          : healthPct <= 65
                          ? 'bg-amber-400'
                          : 'bg-emerald-400'
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, (healthPct / maxHealthPct) * 100))}%` }}
                    />
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-xs text-zinc-400">
                    <span>First-Aid Kits</span>
                    <span className="font-mono-num font-bold text-zinc-100">
                      {medkitsCarried}/{maxMedkits}
                    </span>
                  </div>
                </div>

                {onUseMedkit && (
                  <button
                    type="button"
                    onClick={onUseMedkit}
                    disabled={medkitsCarried <= 0 || healthPct >= maxHealthPct}
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-red-400/50 bg-red-500/20 text-xs font-bold text-red-100 hover:bg-red-500/30 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <HeartPulse className="h-4 w-4" />
                    Use First-Aid Kit ({medkitsCarried} carried)
                  </button>
                )}

                <div className="space-y-2 rounded-xl border border-white/10 bg-[#0b1017] p-3.5 text-xs text-zinc-300">
                  <div className="flex items-center justify-between">
                    <span>Security Keycards</span>
                    <span className="font-mono-num font-bold text-sky-300">
                      {hud.keycardsCollected}/{hud.totalKeycards}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Cursed Relics</span>
                    <span className="font-mono-num font-bold text-red-300">
                      {hud.cursedKeysCollected ?? 0}/{hud.totalCursedKeys ?? 2}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Security Terminals</span>
                    <span className="font-mono-num font-bold text-amber-300">
                      {hud.puzzlesSolved ?? 0}/{hud.totalPuzzles ?? 5}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Cabinets Searched</span>
                    <span className="font-mono-num font-bold text-zinc-100">
                      {hud.cabinetsOpened ?? 0}/{hud.totalCabinets ?? 23}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Drawers Searched</span>
                    <span className="font-mono-num font-bold text-zinc-100">
                      {hud.drawersSearched ?? 0}/{hud.totalDrawers ?? 0}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* 8. SETTINGS APP */}
            {activeApp === 'settings' && (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
                  className="flex min-h-[48px] w-full items-center justify-between rounded-lg border border-white/15 bg-[#0d131d] px-3.5 text-xs"
                >
                  <span className="flex items-center gap-2 font-medium text-zinc-100">
                    {settings.soundEnabled ? (
                      <Volume2 className="h-4 w-4 text-sky-400" />
                    ) : (
                      <VolumeX className="h-4 w-4 text-zinc-500" />
                    )}
                    Handset Sound Effects
                  </span>
                  <span
                    className={`font-mono-num text-[11px] font-bold ${
                      settings.soundEnabled ? 'text-emerald-300' : 'text-zinc-500'
                    }`}
                  >
                    {settings.soundEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateSettings({ vibration: !settings.vibration })}
                  className="flex min-h-[48px] w-full items-center justify-between rounded-lg border border-white/15 bg-[#0d131d] px-3.5 text-xs"
                >
                  <span className="font-medium text-zinc-100">Proximity Vibration Alerts</span>
                  <span
                    className={`font-mono-num text-[11px] font-bold ${
                      settings.vibration ? 'text-emerald-300' : 'text-zinc-500'
                    }`}
                  >
                    {settings.vibration ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateSettings({ nightFilter: !settings.nightFilter })}
                  className="flex min-h-[48px] w-full items-center justify-between rounded-lg border border-white/15 bg-[#0d131d] px-3.5 text-xs"
                >
                  <span className="font-medium text-zinc-100">Night Display Filter</span>
                  <span
                    className={`font-mono-num text-[11px] font-bold ${
                      settings.nightFilter ? 'text-emerald-300' : 'text-zinc-500'
                    }`}
                  >
                    {settings.nightFilter ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateSettings({ glitchEffects: !settings.glitchEffects })}
                  className="flex min-h-[48px] w-full items-center justify-between rounded-lg border border-white/15 bg-[#0d131d] px-3.5 text-xs"
                >
                  <span className="font-medium text-zinc-100">Signal Distortion Effects</span>
                  <span
                    className={`font-mono-num text-[11px] font-bold ${
                      settings.glitchEffects ? 'text-emerald-300' : 'text-zinc-500'
                    }`}
                  >
                    {settings.glitchEffects ? 'ON' : 'OFF'}
                  </span>
                </button>

                <div className="rounded-lg border border-white/15 bg-[#0d131d] p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-zinc-100">Screen Brightness</span>
                    <span className="font-mono-num text-sky-300">
                      {Math.round(settings.brightness * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={100}
                    value={Math.round(settings.brightness * 100)}
                    onChange={(e) =>
                      onUpdateSettings({ brightness: Number(e.target.value) / 100 })
                    }
                    aria-label="Phone Brightness"
                    className="mt-2.5 w-full accent-sky-400"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Realistic Smartphone Bottom Navigation / Home Bar (Icons Only) */}
          <div className="flex items-center justify-around border-t border-white/10 bg-[#05080d] px-6 py-2">
            <button
              type="button"
              onClick={() => {
                if (selectedPhoto) {
                  setSelectedPhoto(null);
                } else if (activeApp !== 'home') {
                  onSelectApp('home');
                } else {
                  onClose();
                }
              }}
              aria-label="Back"
              title="Back"
              className="flex h-9 w-12 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/10 hover:text-zinc-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedPhoto(null);
                onSelectApp('home');
              }}
              aria-label="Home Screen"
              title="Home"
              className="flex h-9 w-16 items-center justify-center rounded-lg text-zinc-200 transition-colors hover:bg-white/10 hover:text-white"
            >
              <Home className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Put Phone Away"
              title="Close Phone"
              className="flex h-9 w-12 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/10 hover:text-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
