import * as THREE from 'three';
import { HorrorAudio } from '../audio/horrorAudio';
import {
  AABBCollider,
  BASEMENT_Y,
  DifficultyMode,
  FloorId,
  ReadableDocument,
} from '../types';
import { DRAWER_DOCUMENT_SPECS, DrawerDocumentSpec } from './bilingualDocuments';
import { ReservedFurnitureBox } from './storageCabinets';

export type DrawerUnitKind =
  | 'office_desk'
  | 'classroom_desk'
  | 'filing_cabinet'
  | 'lab_cabinet'
  | 'infirmary_cabinet'
  | 'library_cabinet';

export type DrawerLootKind =
  | 'empty'
  | 'battery'
  | 'medkit'
  | 'document'
  | 'secret_code'
  | 'rare_tonic'
  | 'old_photo'
  | 'mysterious_object'
  | 'broken_supply';

export type DrawerHorrorKind = 'none' | 'slow_creak' | 'drop_clatter' | 'whisper_behind';

export interface DrawerSlot {
  id: string;
  unitId: string;
  unitLabel: string;
  unitLabelAr: string;
  floor: FloorId;
  drawerIndex: number; // 0 = top, 1 = mid, 2 = bottom
  group: THREE.Group;
  lootMesh: THREE.Group | null;
  handleWorldPos: THREE.Vector3;
  closedLocalZ: number;
  openLocalZ: number;
  openAmount: number; // 0..1 animated
  targetOpen: number; // 0 or 1
  isOpen: boolean;
  hasBeenSearched: boolean;
  lootKind: DrawerLootKind;
  lootCollected: boolean;
  lootLabel: string;
  lootBanner: string;
  documentData: ReadableDocument | null;
  horrorKind: DrawerHorrorKind;
  horrorTriggered: boolean;
  droppingPropTimer: number; // >0 while tumbling out onto floor
}

export interface DrawerUnit {
  id: string;
  kind: DrawerUnitKind;
  floor: FloorId;
  label: string;
  labelAr: string;
  root: THREE.Group;
  drawers: DrawerSlot[];
  collider: AABBCollider;
}

export interface DrawerPromptResult {
  drawer: DrawerSlot;
  kind: 'drawer_open' | 'drawer_close' | 'drawer_loot';
  promptText: string;
}

export interface DrawerInteractOutcome {
  handled: boolean;
  opened?: boolean;
  closed?: boolean;
  collectedBattery?: boolean;
  collectedMedkit?: boolean;
  collectedRareTonic?: { hpGain: number; batteryGain: number };
  openedDocument?: ReadableDocument;
  discoveredPhoto?: {
    id: string;
    title: string;
    caption: string;
    floor: FloorId;
    zone: string;
  };
  statusBanner?: string;
  horrorEvent?: {
    kind: DrawerHorrorKind;
    position: THREE.Vector3;
  };
}

interface DrawerUnitSpec {
  id: string;
  kind: DrawerUnitKind;
  floor: FloorId;
  label: string;
  labelAr: string;
  x: number;
  y: number;
  z: number;
  ry: number;
  drawerCount: 2 | 3;
}

const MYSTERIOUS_PROPS: Array<{ label: string; msg: string }> = [
  {
    label: 'Shed Obsidian Serpent Scale',
    msg: 'Found a cold, palm-sized black serpent scale tucked in the back corner.',
  },
  {
    label: 'Cracked Porcelain Doll Eye',
    msg: 'Found a glass doll eye staring up from velvet lining—someone hid it here.',
  },
  {
    label: 'Rusted Surgical Scalpel',
    msg: 'Found a stained 2003 Bio-Lab scalpel wrapped in torn gauze.',
  },
  {
    label: 'Carved Brass Serpent Fang',
    msg: 'Found an engraved brass talisman shaped like a serpent fang.',
  },
];

const BROKEN_SUPPLIES: Array<{ label: string; msg: string }> = [
  {
    label: 'Snapped Fountain Pen',
    msg: 'Only dried ink cartridges and a snapped fountain pen inside.',
  },
  {
    label: 'Shattered Reading Glasses',
    msg: 'Found cracked reading spectacles covered in chalk dust.',
  },
  {
    label: 'Tangled Cassette Tape',
    msg: 'Found a crushed audio tape labeled "SUB-LEVEL TEST #4" — ribbon torn.',
  },
  {
    label: 'Bent Brass Padlock',
    msg: 'Nothing usable here—just a sheared locker padlock and paperclips.',
  },
];

const OLD_PHOTOS: Array<{ label: string; msg: string }> = [
  {
    label: '1987 Excavation Polaroid',
    msg: 'Old photograph of workers peering into a flooded shaft beneath the gym.',
  },
  {
    label: 'Class 307 Group Photo',
    msg: 'Faded class portrait—three faces in the back row have been scratched out in black ink.',
  },
  {
    label: '2F Bio Lab Containment Snapshot',
    msg: 'Grainy Polaroid showing a cracked glass tank smeared with pale scales.',
  },
  {
    label: 'Night Corridor Security Still',
    msg: 'Surveillance print from 02:14 AM showing a massive silhouette coiling up the West Stairs.',
  },
];

const SECRET_CODE_HINTS: Array<{
  title: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
}> = [
  {
    title: 'Security Override Reminder Slip',
    titleAr: 'ورقة تذكير تجاوز الأمان',
    bodyEn:
      'Memo to Faculty: Never keep all Bio Lab PIN digits together. The first digit is pinned at 1F Reception, the second inside 1F Infirmary, and the rest across 2F Classrooms.',
    bodyAr:
      'مذكرة إلى هيئة التدريس: لا تضعوا أرقام رمز مختبر الأحياء معاً أبداً. الرقم الأول مثبّت في استقبال الطابق الأول، والثاني في عيادة الطابق الأول، وبقية الأرقام في فصول الطابق الثاني.',
  },
  {
    title: 'Archivist Cipher Card',
    titleAr: 'بطاقة شيفرة أمين الأرشيف',
    bodyEn:
      'To unseal the 3F Principal Vault holding Keycard III, inspect the four ancient crest engravings: 1F Indoor Courtyard, 2F Library Ledger, 3F Chemistry 301, and 3F Security Control.',
    bodyAr:
      'لفك ختم خزنة المدير في الطابق الثالث التي تحفظ البطاقة الأمنية الثالثة، افحص نقوش الشعارات الأربعة: الفناء الداخلي (١)، وسجل المكتبة (٢)، ومختبر الكيمياء ٣٠١ (٣)، وغرفة المراقبة (٣).',
  },
  {
    title: 'Boiler-to-Sump Route Tag',
    titleAr: 'بطاقة مسار الغلايات إلى القبو',
    bodyEn:
      'Maintenance Override Note: The stairwell hidden inside 1F Boiler Room drops straight to the Sub-Level Sump. Collect both Boiler Foreman and Flooded Sump logs before touching the Basement Vault keypad.',
    bodyAr:
      'ملاحظة صيانة: الدرج المخفي داخل غرفة الغلايات بالطابق الأول ينزل مباشرة إلى القبو السفلي. اجمع سجلي رئيس الغلايات وحوض الصرف قبل لمس لوحة قبو المنشأ.',
  },
];

const _tmpDir = new THREE.Vector3();

function buildDrawerUnitSpecs(): DrawerUnitSpec[] {
  return [
    // Floor 1: Offices, Reception, Infirmary, Classrooms (all flush against solid walls)
    {
      id: 'unit_f1_rec',
      kind: 'office_desk',
      floor: 1,
      label: '1F Reception Filing Desk',
      labelAr: 'مكتب ملفات الاستقبال — الطابق ١',
      x: -14.47,
      y: 0,
      z: 39.2,
      ry: Math.PI / 2,
      drawerCount: 3,
    },
    {
      id: 'unit_f1_admin',
      kind: 'filing_cabinet',
      floor: 1,
      label: '1F Admin Records Cabinet',
      labelAr: 'خزانة سجلات الإدارة — الطابق ١',
      x: 14.48,
      y: 0,
      z: 44.5,
      ry: -Math.PI / 2,
      drawerCount: 3,
    },
    {
      id: 'unit_f1_dean',
      kind: 'office_desk',
      floor: 1,
      label: "1F Dean's Side Desk",
      labelAr: 'مكتب العميد الجانبي — الطابق ١',
      x: 32.0,
      y: 0,
      z: 3.97,
      ry: Math.PI,
      drawerCount: 2,
    },
    {
      id: 'unit_f1_r103',
      kind: 'classroom_desk',
      floor: 1,
      label: '1F Classroom 103 Desk',
      labelAr: 'مكتب الفصل ١٠٣ — الطابق ١',
      x: -32.2,
      y: 0,
      z: -4.97,
      ry: 0,
      drawerCount: 2,
    },
    {
      id: 'unit_f1_infirmary',
      kind: 'infirmary_cabinet',
      floor: 1,
      label: "1F Nurse's Supply Cabinet",
      labelAr: 'خزانة مستلزمات العيادة — الطابق ١',
      x: 61.5,
      y: 0,
      z: -0.52,
      ry: Math.PI,
      drawerCount: 3,
    },
    {
      id: 'unit_f1_r101',
      kind: 'classroom_desk',
      floor: 1,
      label: '1F Room 101 Desk',
      labelAr: 'مكتب الفصل ١٠١ — الطابق ١',
      x: -56.53,
      y: 0,
      z: 2.6,
      ry: -Math.PI / 2,
      drawerCount: 2,
    },
    {
      id: 'unit_f1_r102',
      kind: 'classroom_desk',
      floor: 1,
      label: '1F Room 102 Desk',
      labelAr: 'مكتب الفصل ١٠٢ — الطابق ١',
      x: 56.53,
      y: 0,
      z: 2.6,
      ry: Math.PI / 2,
      drawerCount: 2,
    },

    // Floor 2: Teachers' Rooms, Counseling, Library, Bio Lab, Classrooms
    {
      id: 'unit_f2_facwork',
      kind: 'filing_cabinet',
      floor: 2,
      label: '2F Faculty Workroom Cabinet',
      labelAr: 'خزانة غرفة المعلمين — الطابق ٢',
      x: -63.0,
      y: 5,
      z: -0.52,
      ry: Math.PI,
      drawerCount: 3,
    },
    {
      id: 'unit_f2_facstudy',
      kind: 'office_desk',
      floor: 2,
      label: '2F Faculty Study Desk',
      labelAr: 'مكتب دراسة المعلمين — الطابق ٢',
      x: -32.2,
      y: 5,
      z: 1.67,
      ry: Math.PI,
      drawerCount: 2,
    },
    {
      id: 'unit_f2_counsel',
      kind: 'filing_cabinet',
      floor: 2,
      label: '2F Counseling Office Cabinet',
      labelAr: 'خزانة مكتب الإرشاد — الطابق ٢',
      x: 63.0,
      y: 5,
      z: -0.52,
      ry: Math.PI,
      drawerCount: 3,
    },
    {
      id: 'unit_f2_library',
      kind: 'library_cabinet',
      floor: 2,
      label: '2F Library Catalog Cabinet',
      labelAr: 'خزانة فهرس المكتبة — الطابق ٢',
      x: 21.52,
      y: 5,
      z: -24.5,
      ry: Math.PI / 2,
      drawerCount: 3,
    },
    {
      id: 'unit_f2_rare',
      kind: 'library_cabinet',
      floor: 2,
      label: '2F Rare Folios Desk',
      labelAr: 'مكتب المخطوطات النادرة — الطابق ٢',
      x: 50.52,
      y: 5,
      z: -44.5,
      ry: Math.PI / 2,
      drawerCount: 2,
    },
    {
      id: 'unit_f2_biolab',
      kind: 'lab_cabinet',
      floor: 2,
      label: '2F Biology Lab Cabinet',
      labelAr: 'خزانة مختبر الأحياء — الطابق ٢',
      x: -21.52,
      y: 5,
      z: 39.5,
      ry: -Math.PI / 2,
      drawerCount: 3,
    },
    {
      id: 'unit_f2_specprep',
      kind: 'lab_cabinet',
      floor: 2,
      label: '2F Specimen Prep Cabinet',
      labelAr: 'خزانة تحضير العينات — الطابق ٢',
      x: -66.5,
      y: 5,
      z: 21.02,
      ry: 0,
      drawerCount: 2,
    },
    {
      id: 'unit_f2_r203',
      kind: 'classroom_desk',
      floor: 2,
      label: '2F Room 203 Desk',
      labelAr: 'مكتب الفصل ٢٠٣ — الطابق ٢',
      x: -56.53,
      y: 5,
      z: 2.6,
      ry: -Math.PI / 2,
      drawerCount: 2,
    },
    {
      id: 'unit_f2_r204',
      kind: 'classroom_desk',
      floor: 2,
      label: '2F Room 204 Desk',
      labelAr: 'مكتب الفصل ٢٠٤ — الطابق ٢',
      x: 56.53,
      y: 5,
      z: 2.6,
      ry: Math.PI / 2,
      drawerCount: 2,
    },

    // Floor 3: Chemistry/Physics Labs, Archive, Security, Classrooms
    {
      id: 'unit_f3_chem',
      kind: 'lab_cabinet',
      floor: 3,
      label: '3F Chemistry 301 Cabinet',
      labelAr: 'خزانة مختبر الكيمياء ٣٠١ — الطابق ٣',
      x: -49.48,
      y: 10,
      z: 25.5,
      ry: Math.PI / 2,
      drawerCount: 2,
    },
    {
      id: 'unit_f3_phys',
      kind: 'lab_cabinet',
      floor: 3,
      label: '3F Physics 302 Cabinet',
      labelAr: 'خزانة مختبر الفيزياء ٣٠٢ — الطابق ٣',
      x: -49.48,
      y: 10,
      z: -30.5,
      ry: Math.PI / 2,
      drawerCount: 2,
    },
    {
      id: 'unit_f3_archive',
      kind: 'library_cabinet',
      floor: 3,
      label: "3F Principal's Archive Cabinet",
      labelAr: 'خزانة أرشيف المدير — الطابق ٣',
      x: 49.48,
      y: 10,
      z: -26.5,
      ry: -Math.PI / 2,
      drawerCount: 3,
    },
    {
      id: 'unit_f3_security',
      kind: 'filing_cabinet',
      floor: 3,
      label: '3F Security File Cabinet',
      labelAr: 'خزانة ملفات الأمن — الطابق ٣',
      x: 61.5,
      y: 10,
      z: -0.52,
      ry: Math.PI,
      drawerCount: 2,
    },
    {
      id: 'unit_f3_r307',
      kind: 'classroom_desk',
      floor: 3,
      label: '3F Classroom 307 Desk',
      labelAr: 'مكتب الفصل ٣٠٧ — الطابق ٣',
      x: 32.0,
      y: 10,
      z: -4.97,
      ry: 0,
      drawerCount: 2,
    },

    // Basement (Floor 0): Generator Utility Room
    {
      id: 'unit_b_gen',
      kind: 'filing_cabinet',
      floor: 0,
      label: 'Basement Generator Cabinet',
      labelAr: 'خزانة غرفة المولّد — القبو',
      x: -36.52,
      y: BASEMENT_Y,
      z: -29.0,
      ry: -Math.PI / 2,
      drawerCount: 3,
    },
  ];
}

export function getDrawerReservedBounds(): ReservedFurnitureBox[] {
  const out: ReservedFurnitureBox[] = [];
  for (const spec of buildDrawerUnitSpecs()) {
    const isDesk = spec.kind === 'office_desk' || spec.kind === 'classroom_desk';
    const w = isDesk ? 1.32 : 0.88;
    const d = 0.66;
    const rotSwap = Math.abs(Math.sin(spec.ry)) > 0.5;
    const halfX = (rotSwap ? d : w) * 0.5 + 0.08;
    const halfZ = (rotSwap ? w : d) * 0.5 + 0.08;
    const fx = Math.sin(spec.ry);
    const fz = Math.cos(spec.ry);
    // Reserve drawer slide (0.42m) + player standing clearance (+0.85m forward along local +Z)
    const minX = spec.x - halfX + (fx < -0.5 ? -0.85 : 0);
    const maxX = spec.x + halfX + (fx > 0.5 ? 0.85 : 0);
    const minZ = spec.z - halfZ + (fz < -0.5 ? -0.85 : 0);
    const maxZ = spec.z + halfZ + (fz > 0.5 ? 0.85 : 0);
    out.push({ floor: spec.floor, minX, maxX, minZ, maxZ });
  }
  return out;
}

export class SearchableDrawersSystem {
  public readonly root = new THREE.Group();
  public readonly units: DrawerUnit[] = [];
  public readonly allDrawers: DrawerSlot[] = [];

  private readonly disposables: Array<{ dispose: () => void }> = [];
  private sharedLootGeos: {
    batteryBody: THREE.CylinderGeometry;
    batteryCap: THREE.CylinderGeometry;
    medBox: THREE.BoxGeometry;
    medCross: THREE.BoxGeometry;
    paper: THREE.BoxGeometry;
    tonic: THREE.CylinderGeometry;
    photo: THREE.BoxGeometry;
    scale: THREE.ConeGeometry;
    broken: THREE.BoxGeometry;
  } | null = null;
  private sharedLootMats: {
    batteryDark: THREE.MeshStandardMaterial;
    batteryAmber: THREE.MeshStandardMaterial;
    medWhite: THREE.MeshStandardMaterial;
    medRed: THREE.MeshStandardMaterial;
    paperCream: THREE.MeshStandardMaterial;
    paperHorror: THREE.MeshStandardMaterial;
    tonicEmerald: THREE.MeshStandardMaterial;
    photoSepia: THREE.MeshStandardMaterial;
    scaleObsidian: THREE.MeshStandardMaterial;
    brokenSteel: THREE.MeshStandardMaterial;
  } | null = null;

  private lastHorrorEventAt = -30;

  constructor(
    private readonly colliders: AABBCollider[],
    private readonly collidersByFloor: Map<FloorId, AABBCollider[]>
  ) {
    this.root.name = 'SearchableDrawersSystem';
    this.initSharedAssets();
    this.buildUnits();
  }

  private track<T extends { dispose: () => void }>(d: T): T {
    this.disposables.push(d);
    return d;
  }

  private initSharedAssets(): void {
    this.sharedLootGeos = {
      batteryBody: this.track(new THREE.CylinderGeometry(0.032, 0.032, 0.11, 10)),
      batteryCap: this.track(new THREE.CylinderGeometry(0.015, 0.015, 0.018, 8)),
      medBox: this.track(new THREE.BoxGeometry(0.18, 0.075, 0.14)),
      medCross: this.track(new THREE.BoxGeometry(0.08, 0.012, 0.025)),
      paper: this.track(new THREE.BoxGeometry(0.21, 0.014, 0.27)),
      tonic: this.track(new THREE.CylinderGeometry(0.036, 0.036, 0.14, 10)),
      photo: this.track(new THREE.BoxGeometry(0.16, 0.008, 0.12)),
      scale: this.track(new THREE.ConeGeometry(0.055, 0.14, 6)),
      broken: this.track(new THREE.BoxGeometry(0.14, 0.024, 0.045)),
    };
    this.sharedLootMats = {
      batteryDark: this.track(
        new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.45, metalness: 0.5 })
      ),
      batteryAmber: this.track(
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xd97706,
          emissiveIntensity: 0.45,
          roughness: 0.3,
        })
      ),
      medWhite: this.track(
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 })
      ),
      medRed: this.track(
        new THREE.MeshStandardMaterial({
          color: 0xdc2626,
          emissive: 0xef4444,
          emissiveIntensity: 0.45,
          roughness: 0.35,
        })
      ),
      paperCream: this.track(
        new THREE.MeshStandardMaterial({
          color: 0xe6dcc2,
          emissive: 0x3b311b,
          emissiveIntensity: 0.22,
          roughness: 0.85,
        })
      ),
      paperHorror: this.track(
        new THREE.MeshStandardMaterial({
          color: 0xd9cdb2,
          emissive: 0x7f1d1d,
          emissiveIntensity: 0.3,
          roughness: 0.88,
        })
      ),
      tonicEmerald: this.track(
        new THREE.MeshStandardMaterial({
          color: 0x10b981,
          emissive: 0x34d399,
          emissiveIntensity: 0.65,
          roughness: 0.25,
        })
      ),
      photoSepia: this.track(
        new THREE.MeshStandardMaterial({ color: 0xb9ab8c, roughness: 0.78 })
      ),
      scaleObsidian: this.track(
        new THREE.MeshStandardMaterial({
          color: 0x1e1b24,
          emissive: 0x450a0a,
          emissiveIntensity: 0.28,
          roughness: 0.35,
          metalness: 0.55,
        })
      ),
      brokenSteel: this.track(
        new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6, metalness: 0.45 })
      ),
    };
  }

  private buildUnits(): void {
    const woodMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x4d3423, roughness: 0.82, metalness: 0.06 })
    );
    const darkWoodMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x362418, roughness: 0.86, metalness: 0.05 })
    );
    const metalMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x364152, roughness: 0.52, metalness: 0.58 })
    );
    const medCabMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.42, metalness: 0.25 })
    );
    const handleMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xb59a5b, roughness: 0.38, metalness: 0.78 })
    );
    const interiorMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x181310, roughness: 0.92 })
    );

    const specs = buildDrawerUnitSpecs();

    for (const s of specs) {
      const isDesk = s.kind === 'office_desk' || s.kind === 'classroom_desk';
      const w = isDesk ? 1.32 : 0.88;
      const h = isDesk ? 0.78 : s.drawerCount === 3 ? 1.18 : 0.92;
      const d = 0.66;

      const bodyMat =
        s.kind === 'infirmary_cabinet'
          ? medCabMat
          : s.kind === 'filing_cabinet' || s.kind === 'lab_cabinet'
          ? metalMat
          : s.kind === 'library_cabinet'
          ? darkWoodMat
          : woodMat;

      const unitGroup = new THREE.Group();
      unitGroup.position.set(s.x, s.y, s.z);
      unitGroup.rotation.y = s.ry;

      if (isDesk) {
        // Desk top surface + left leg frame + right drawer pedestal
        const topMesh = new THREE.Mesh(
          this.track(new THREE.BoxGeometry(w + 0.08, 0.06, d + 0.06)),
          bodyMat
        );
        topMesh.position.y = h - 0.03;

        const legLeft = new THREE.Mesh(
          this.track(new THREE.BoxGeometry(0.08, h - 0.06, d - 0.04)),
          darkWoodMat
        );
        legLeft.position.set(-w * 0.45, (h - 0.06) * 0.5, 0);

        const backPanel = new THREE.Mesh(
          this.track(new THREE.BoxGeometry(w - 0.08, h - 0.14, 0.05)),
          darkWoodMat
        );
        backPanel.position.set(0, (h - 0.06) * 0.5, -d * 0.45);

        const pedCarcass = new THREE.Mesh(
          this.track(new THREE.BoxGeometry(0.62, h - 0.06, d - 0.04)),
          bodyMat
        );
        pedCarcass.position.set(w * 0.24, (h - 0.06) * 0.5, -0.02);
        unitGroup.add(topMesh, legLeft, backPanel, pedCarcass);
      } else {
        // Cabinet outer frame (top, bottom, sides, back)
        const topP = new THREE.Mesh(
          this.track(new THREE.BoxGeometry(w + 0.04, 0.05, d + 0.04)),
          bodyMat
        );
        topP.position.y = h - 0.025;
        const botP = new THREE.Mesh(
          this.track(new THREE.BoxGeometry(w, 0.06, d)),
          bodyMat
        );
        botP.position.y = 0.03;
        const sideGeo = this.track(new THREE.BoxGeometry(0.05, h - 0.06, d));
        const leftS = new THREE.Mesh(sideGeo, bodyMat);
        leftS.position.set(-w * 0.5 + 0.025, h * 0.5, 0);
        const rightS = new THREE.Mesh(sideGeo, bodyMat);
        rightS.position.set(w * 0.5 - 0.025, h * 0.5, 0);
        const backS = new THREE.Mesh(
          this.track(new THREE.BoxGeometry(w - 0.04, h - 0.06, 0.05)),
          bodyMat
        );
        backS.position.set(0, h * 0.5, -d * 0.5 + 0.025);
        unitGroup.add(topP, botP, leftS, rightS, backS);
      }

      const drawers: DrawerSlot[] = [];
      const drawerW = isDesk ? 0.54 : w - 0.12;
      const drawerH = isDesk ? 0.23 : (h - 0.18) / s.drawerCount - 0.035;
      const drawerD = d - 0.08;
      const drawerCenterX = isDesk ? w * 0.24 : 0;
      const baseTopY = isDesk ? h - 0.1 : h - 0.12;

      const boxSideGeo = this.track(new THREE.BoxGeometry(0.026, drawerH - 0.02, drawerD));
      const boxFloorGeo = this.track(new THREE.BoxGeometry(drawerW - 0.04, 0.022, drawerD));
      const boxFrontGeo = this.track(new THREE.BoxGeometry(drawerW, drawerH, 0.035));
      const boxBackGeo = this.track(new THREE.BoxGeometry(drawerW - 0.04, drawerH - 0.02, 0.024));
      const handleBarGeo = this.track(new THREE.BoxGeometry(0.16, 0.024, 0.03));

      for (let i = 0; i < s.drawerCount; i++) {
        const dy = baseTopY - i * (drawerH + 0.035) - drawerH * 0.5;
        const dGroup = new THREE.Group();
        const closedZ = 0.02;
        dGroup.position.set(drawerCenterX, dy, closedZ);

        const frontMesh = new THREE.Mesh(boxFrontGeo, bodyMat);
        frontMesh.position.z = drawerD * 0.5;

        const handleMesh = new THREE.Mesh(handleBarGeo, handleMat);
        handleMesh.position.set(0, 0.01, drawerD * 0.5 + 0.026);

        const floorMesh = new THREE.Mesh(boxFloorGeo, interiorMat);
        floorMesh.position.y = -drawerH * 0.5 + 0.012;

        const leftWall = new THREE.Mesh(boxSideGeo, interiorMat);
        leftWall.position.set(-drawerW * 0.5 + 0.013, 0, 0);

        const rightWall = new THREE.Mesh(boxSideGeo, interiorMat);
        rightWall.position.set(drawerW * 0.5 - 0.013, 0, 0);

        const backWall = new THREE.Mesh(boxBackGeo, interiorMat);
        backWall.position.set(0, 0, -drawerD * 0.5 + 0.012);

        dGroup.add(frontMesh, handleMesh, floorMesh, leftWall, rightWall, backWall);
        unitGroup.add(dGroup);

        const handleWorldPos = new THREE.Vector3(
          drawerCenterX,
          dy,
          closedZ + drawerD * 0.5 + 0.04
        );
        handleWorldPos.applyAxisAngle(THREE.Object3D.DEFAULT_UP, s.ry);
        handleWorldPos.add(unitGroup.position);

        const slot: DrawerSlot = {
          id: `${s.id}_d${i}`,
          unitId: s.id,
          unitLabel: s.label,
          unitLabelAr: s.labelAr,
          floor: s.floor,
          drawerIndex: i,
          group: dGroup,
          lootMesh: null,
          handleWorldPos,
          closedLocalZ: closedZ,
          openLocalZ: closedZ + 0.42,
          openAmount: 0,
          targetOpen: 0,
          isOpen: false,
          hasBeenSearched: false,
          lootKind: 'empty',
          lootCollected: true,
          lootLabel: 'Empty Drawer',
          lootBanner: 'Nothing useful inside this drawer.',
          documentData: null,
          horrorKind: 'none',
          horrorTriggered: false,
          droppingPropTimer: 0,
        };
        drawers.push(slot);
        this.allDrawers.push(slot);
      }

      this.root.add(unitGroup);

      // Register world AABB collider for the cabinet/desk body
      const rotSwap = Math.abs(Math.sin(s.ry)) > 0.5;
      const sx = (rotSwap ? d : w) + 0.08;
      const sz = (rotSwap ? w : d) + 0.08;
      const collider: AABBCollider = {
        id: `col_${s.id}`,
        minX: s.x - sx * 0.5,
        maxX: s.x + sx * 0.5,
        minY: s.y,
        maxY: s.y + h + 0.1,
        minZ: s.z - sz * 0.5,
        maxZ: s.z + sz * 0.5,
        blocksSight: false,
        active: true,
        tag: 'prop',
      };
      this.colliders.push(collider);
      const floorList = this.collidersByFloor.get(s.floor);
      if (floorList) {
        floorList.push(collider);
      }

      this.units.push({
        id: s.id,
        kind: s.kind,
        floor: s.floor,
        label: s.label,
        labelAr: s.labelAr,
        root: unitGroup,
        drawers,
        collider,
      });
    }
  }

  private buildLootMesh(kind: DrawerLootKind, isDisturbing?: boolean): THREE.Group | null {
    if (!this.sharedLootGeos || !this.sharedLootMats || kind === 'empty') return null;
    const g = new THREE.Group();
    const geos = this.sharedLootGeos;
    const mats = this.sharedLootMats;

    switch (kind) {
      case 'battery': {
        const body = new THREE.Mesh(geos.batteryBody, mats.batteryDark);
        body.rotation.z = Math.PI / 2;
        const cap = new THREE.Mesh(geos.batteryCap, mats.batteryAmber);
        cap.rotation.z = Math.PI / 2;
        cap.position.x = 0.062;
        const band = new THREE.Mesh(geos.batteryCap, mats.batteryAmber);
        band.rotation.z = Math.PI / 2;
        band.scale.set(2.2, 2.2, 2.2);
        band.position.x = -0.025;
        g.add(body, cap, band);
        break;
      }
      case 'medkit': {
        const box = new THREE.Mesh(geos.medBox, mats.medWhite);
        const ch = new THREE.Mesh(geos.medCross, mats.medRed);
        ch.position.y = 0.041;
        const cv = new THREE.Mesh(geos.medCross, mats.medRed);
        cv.rotation.y = Math.PI / 2;
        cv.position.y = 0.041;
        g.add(box, ch, cv);
        break;
      }
      case 'document':
      case 'secret_code': {
        const page = new THREE.Mesh(
          geos.paper,
          isDisturbing ? mats.paperHorror : mats.paperCream
        );
        page.rotation.y = 0.14;
        g.add(page);
        break;
      }
      case 'rare_tonic': {
        const vial = new THREE.Mesh(geos.tonic, mats.tonicEmerald);
        vial.rotation.z = Math.PI / 2;
        g.add(vial);
        break;
      }
      case 'old_photo': {
        const photo = new THREE.Mesh(geos.photo, mats.photoSepia);
        photo.rotation.y = -0.22;
        g.add(photo);
        break;
      }
      case 'mysterious_object': {
        const scale = new THREE.Mesh(geos.scale, mats.scaleObsidian);
        scale.rotation.x = Math.PI / 2;
        g.add(scale);
        break;
      }
      case 'broken_supply': {
        const item = new THREE.Mesh(geos.broken, mats.brokenSteel);
        item.rotation.y = 0.35;
        g.add(item);
        break;
      }
    }
    return g;
  }

  private toReadableFromSpec(
    spec: DrawerDocumentSpec,
    slot: DrawerSlot
  ): ReadableDocument {
    return {
      id: spec.id,
      sourceKind: 'drawer_doc',
      floor: slot.floor,
      locationLabel: `${slot.unitLabel}`,
      locationLabelAr: `${slot.unitLabelAr}`,
      title: spec.title,
      titleAr: spec.titleAr,
      author: spec.author,
      authorAr: spec.authorAr,
      dateLabel: spec.dateLabel,
      stamp: spec.stamp,
      bodyEn: spec.bodyEn,
      bodyAr: spec.bodyAr,
      clueHighlightEn: spec.clueHighlightEn,
      clueHighlightAr: spec.clueHighlightAr,
      isDisturbing: spec.isDisturbing,
      collected: false,
    };
  }

  public reset(difficulty: DifficultyMode): void {
    this.lastHorrorEventAt = -30;

    // Clear existing loot meshes and reset animation/state
    for (const d of this.allDrawers) {
      if (d.lootMesh) {
        d.group.remove(d.lootMesh);
        d.lootMesh = null;
      }
      d.openAmount = 0;
      d.targetOpen = 0;
      d.isOpen = false;
      d.hasBeenSearched = false;
      d.group.position.z = d.closedLocalZ;
      d.lootKind = 'empty';
      d.lootCollected = true;
      d.lootLabel = 'Empty Drawer';
      d.lootBanner = 'Empty drawer — nothing usable inside.';
      d.documentData = null;
      d.horrorKind = 'none';
      d.horrorTriggered = false;
      d.droppingPropTimer = 0;
    }

    // Controlled randomized loot assignment across all drawers
    const shuffled = [...this.allDrawers];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = shuffled[i];
      shuffled[i] = shuffled[j];
      shuffled[j] = tmp;
    }

    const batteryCount = difficulty === 'nightmare' ? 5 : 7;
    const medkitCount = difficulty === 'nightmare' ? 3 : 5;
    const tonicCount = 2;
    const docPool = [...DRAWER_DOCUMENT_SPECS];
    const hintPool = [...SECRET_CODE_HINTS];

    let cursor = 0;
    const takeNext = (): DrawerSlot | null =>
      cursor < shuffled.length ? shuffled[cursor++] : null;

    // 1. Place all 12 Bilingual Documents
    for (const docSpec of docPool) {
      const slot = takeNext();
      if (!slot) break;
      slot.lootKind = 'document';
      slot.lootCollected = false;
      slot.lootLabel = docSpec.title;
      slot.documentData = this.toReadableFromSpec(docSpec, slot);
      slot.lootBanner = `Document recovered: ${docSpec.title}`;
      if (docSpec.isDisturbing) {
        slot.horrorKind = 'whisper_behind';
      }
    }

    // 2. Place Auxiliary Secret Code Hints (also open in Document Reader)
    for (let i = 0; i < hintPool.length; i++) {
      const slot = takeNext();
      if (!slot) break;
      const h = hintPool[i];
      slot.lootKind = 'secret_code';
      slot.lootCollected = false;
      slot.lootLabel = h.title;
      slot.documentData = {
        id: `drawer_hint_${i}`,
        sourceKind: 'drawer_doc',
        floor: slot.floor,
        locationLabel: slot.unitLabel,
        locationLabelAr: slot.unitLabelAr,
        title: h.title,
        titleAr: h.titleAr,
        author: 'Blackwood Security Memo',
        authorAr: 'مذكرة أمن أكاديمية بلاكوود',
        dateLabel: 'ARCHIVE SLIP',
        stamp: 'SECURITY CODE HINT',
        bodyEn: h.bodyEn,
        bodyAr: h.bodyAr,
        collected: false,
      };
      slot.lootBanner = `Recovered memo: ${h.title}`;
    }

    // 3. Place Flashlight Batteries
    for (let i = 0; i < batteryCount; i++) {
      const slot = takeNext();
      if (!slot) break;
      slot.lootKind = 'battery';
      slot.lootCollected = false;
      slot.lootLabel = 'Flashlight Battery Cell';
      slot.lootBanner = 'Found Flashlight Battery Cell inside drawer.';
    }

    // 4. Place First-Aid Supplies / Medkits
    for (let i = 0; i < medkitCount; i++) {
      const slot = takeNext();
      if (!slot) break;
      slot.lootKind = 'medkit';
      slot.lootCollected = false;
      slot.lootLabel = 'First-Aid Supplies';
      slot.lootBanner = 'Found First-Aid Medical Kit inside drawer.';
    }

    // 5. Place Rare Survival Tonics
    for (let i = 0; i < tonicCount; i++) {
      const slot = takeNext();
      if (!slot) break;
      slot.lootKind = 'rare_tonic';
      slot.lootCollected = false;
      slot.lootLabel = 'Emergency Recovery Kit';
      slot.lootBanner = 'Found Emergency Recovery Tonic & Cell (+40 HP, +45% Battery)!';
    }

    // 6. Old Photographs
    for (const ph of OLD_PHOTOS) {
      const slot = takeNext();
      if (!slot) break;
      slot.lootKind = 'old_photo';
      slot.lootCollected = false;
      slot.lootLabel = ph.label;
      slot.lootBanner = ph.msg;
    }

    // 7. Mysterious Objects
    for (const mo of MYSTERIOUS_PROPS) {
      const slot = takeNext();
      if (!slot) break;
      slot.lootKind = 'mysterious_object';
      slot.lootCollected = false;
      slot.lootLabel = mo.label;
      slot.lootBanner = mo.msg;
    }

    // 8. Broken School Supplies
    for (const br of BROKEN_SUPPLIES) {
      const slot = takeNext();
      if (!slot) break;
      slot.lootKind = 'broken_supply';
      slot.lootCollected = false;
      slot.lootLabel = br.label;
      slot.lootBanner = br.msg;
    }

    // Assign rare horror effects (~14% of drawers that don't already have one)
    for (const d of this.allDrawers) {
      if (d.horrorKind === 'none' && Math.random() < 0.14) {
        const r = Math.random();
        if (r < 0.4) {
          d.horrorKind = 'slow_creak';
        } else if (r < 0.72) {
          d.horrorKind = 'drop_clatter';
        } else {
          d.horrorKind = 'whisper_behind';
        }
      }
      if (d.lootKind !== 'empty') {
        const mesh = this.buildLootMesh(d.lootKind, d.documentData?.isDisturbing);
        if (mesh) {
          mesh.position.set(0, -0.065, 0.05);
          d.group.add(mesh);
          d.lootMesh = mesh;
        }
      }
    }
  }

  public update(dt: number): void {
    const safeDt = Math.min(dt, 0.05);
    for (let i = 0; i < this.allDrawers.length; i++) {
      const d = this.allDrawers[i];
      if (Math.abs(d.openAmount - d.targetOpen) > 0.001) {
        const dampSpeed = d.isOpen && d.horrorKind === 'slow_creak' ? 2.6 : 12.0;
        d.openAmount = THREE.MathUtils.damp(d.openAmount, d.targetOpen, dampSpeed, safeDt);
        d.group.position.z = THREE.MathUtils.lerp(d.closedLocalZ, d.openLocalZ, d.openAmount);
      } else if (d.openAmount !== d.targetOpen) {
        d.openAmount = d.targetOpen;
        d.group.position.z = d.targetOpen > 0.5 ? d.openLocalZ : d.closedLocalZ;
      }

      if (d.droppingPropTimer > 0 && d.lootMesh) {
        d.droppingPropTimer = Math.max(0, d.droppingPropTimer - safeDt);
        const t = 1 - d.droppingPropTimer / 0.42;
        d.lootMesh.position.z = THREE.MathUtils.lerp(0.05, 0.42, t);
        d.lootMesh.position.y = THREE.MathUtils.lerp(-0.065, -0.34, t * t);
        d.lootMesh.rotation.z = t * 1.1;
      }
    }
  }

  public findTargetDrawer(
    eyePos: THREE.Vector3,
    camForward: THREE.Vector3
  ): DrawerPromptResult | null {
    let best: DrawerSlot | null = null;
    let bestScore = -Infinity;

    for (let i = 0; i < this.allDrawers.length; i++) {
      const d = this.allDrawers[i];
      if (Math.abs(eyePos.y - (d.handleWorldPos.y + 0.5)) > 1.85) continue;
      const dist = eyePos.distanceTo(d.handleWorldPos);
      if (dist > 2.45) continue;

      _tmpDir.subVectors(d.handleWorldPos, eyePos).normalize();
      const align = camForward.dot(_tmpDir);
      if (align < 0.32) continue;

      // Perpendicular distance from the player's aim ray so aiming up/down picks upper/lower drawers cleanly
      const perpDist = dist * Math.sqrt(Math.max(0, 1 - align * align));
      const score = -perpDist * 4.5 - dist * 0.2;
      if (score > bestScore) {
        bestScore = score;
        best = d;
      }
    }

    if (!best) return null;

    if (!best.isOpen) {
      return {
        drawer: best,
        kind: 'drawer_open',
        promptText: best.hasBeenSearched
          ? 'Press E · Reopen Drawer'
          : 'Press E · Open Drawer',
      };
    }

    if (!best.lootCollected && best.lootKind !== 'empty') {
      const verb =
        best.lootKind === 'document' || best.lootKind === 'secret_code'
          ? 'Read'
          : best.lootKind === 'old_photo' ||
            best.lootKind === 'mysterious_object' ||
            best.lootKind === 'broken_supply'
          ? 'Inspect'
          : 'Take';
      return {
        drawer: best,
        kind: 'drawer_loot',
        promptText: `Press E · ${verb} ${best.lootLabel}`,
      };
    }

    return {
      drawer: best,
      kind: 'drawer_close',
      promptText: 'Press E · Close Drawer',
    };
  }

  public interactDrawer(
    slot: DrawerSlot,
    elapsed: number,
    audio: HorrorAudio
  ): DrawerInteractOutcome {
    // 1. Opening a closed drawer
    if (!slot.isOpen) {
      slot.isOpen = true;
      slot.targetOpen = 1;
      const firstSearch = !slot.hasBeenSearched;
      slot.hasBeenSearched = true;

      let horrorEvent: DrawerInteractOutcome['horrorEvent'] | undefined;
      if (
        firstSearch &&
        slot.horrorKind !== 'none' &&
        !slot.horrorTriggered &&
        elapsed - this.lastHorrorEventAt >= 24
      ) {
        slot.horrorTriggered = true;
        this.lastHorrorEventAt = elapsed;
        horrorEvent = {
          kind: slot.horrorKind,
          position: slot.handleWorldPos.clone(),
        };
        if (slot.horrorKind === 'drop_clatter' && slot.lootMesh) {
          slot.droppingPropTimer = 0.42;
          audio.playDrawerItemDrop(slot.handleWorldPos);
        }
      }

      const slowHorror = horrorEvent?.kind === 'slow_creak';
      audio.playDrawerSlide(true, slowHorror, slot.handleWorldPos);

      const banner =
        firstSearch && slot.lootKind === 'empty'
          ? 'Empty drawer — nothing inside.'
          : horrorEvent?.kind === 'whisper_behind'
          ? 'A cold breath brushes your neck as the drawer slides open…'
          : horrorEvent?.kind === 'slow_creak'
          ? 'The warped drawer groans open under rusted rails…'
          : undefined;

      return {
        handled: true,
        opened: true,
        statusBanner: banner,
        horrorEvent,
      };
    }

    // 2. Collecting or reading uncollected loot inside an open drawer
    if (!slot.lootCollected && slot.lootKind !== 'empty') {
      slot.lootCollected = true;
      if (slot.lootMesh) {
        slot.group.remove(slot.lootMesh);
        slot.lootMesh = null;
      }

      if (slot.lootKind === 'battery') {
        audio.playBatterySwap();
        return {
          handled: true,
          collectedBattery: true,
          statusBanner: slot.lootBanner,
        };
      }
      if (slot.lootKind === 'medkit') {
        audio.playPuzzleClick();
        return {
          handled: true,
          collectedMedkit: true,
          statusBanner: slot.lootBanner,
        };
      }
      if (slot.lootKind === 'rare_tonic') {
        audio.playMedkitHeal();
        return {
          handled: true,
          collectedRareTonic: { hpGain: 40, batteryGain: 45 },
          statusBanner: slot.lootBanner,
        };
      }
      if (
        (slot.lootKind === 'document' || slot.lootKind === 'secret_code') &&
        slot.documentData
      ) {
        slot.documentData.collected = true;
        audio.playPaperOpen();
        return {
          handled: true,
          openedDocument: slot.documentData,
          statusBanner: slot.lootBanner,
        };
      }

      if (slot.lootKind === 'old_photo') {
        audio.playPuzzleClick();
        return {
          handled: true,
          discoveredPhoto: {
            id: `photo_drawer_${slot.id}`,
            title: slot.lootLabel,
            caption: slot.lootBanner,
            floor: slot.floor,
            zone: slot.unitLabel,
          },
          statusBanner: `${slot.lootBanner} Saved to Phone Gallery.`,
        };
      }

      // Mysterious object / broken supply
      audio.playPuzzleClick();
      return {
        handled: true,
        statusBanner: slot.lootBanner,
      };
    }

    // 3. Closing an open searched/empty drawer
    slot.isOpen = false;
    slot.targetOpen = 0;
    audio.playDrawerSlide(false, false, slot.handleWorldPos);
    return {
      handled: true,
      closed: true,
    };
  }

  public getCollectedDocuments(): ReadableDocument[] {
    const out: ReadableDocument[] = [];
    for (const d of this.allDrawers) {
      if (d.documentData && d.documentData.collected) {
        out.push(d.documentData);
      }
    }
    return out;
  }

  public getTotalDocumentCount(): number {
    let count = 0;
    for (const d of this.allDrawers) {
      if (d.documentData) count++;
    }
    return count;
  }

  public getSearchedCount(): number {
    let count = 0;
    for (const d of this.allDrawers) {
      if (d.hasBeenSearched) count++;
    }
    return count;
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
