import * as THREE from 'three';
import {
  ActivePuzzleState,
  BASEMENT_Y,
  ClueEntry,
  DifficultyMode,
  FakeKeycardInteractable,
  FloorId,
  PuzzleSymbolId,
} from '../types';

import {
  CLUE_LOCATION_AR,
  translateArchiveClueToArabic,
  translateBasementClueToArabic,
  translateBioClueToArabic,
  translateLabResonanceClueToArabic,
  translateLibraryClueToArabic,
} from './bilingualDocuments';

export interface ClueNoteInteractable {
  id: string;
  floor: FloorId;
  locationLabel: string;
  locationLabelAr: string;
  title: string;
  titleAr: string;
  body: string;
  bodyAr: string;
  targetPuzzleId: string;
  position: THREE.Vector3;
  mesh: THREE.Group;
  collected: boolean;
}

export interface PuzzleTerminalInteractable {
  id: string;
  floor: FloorId;
  title: string;
  subtitle: string;
  kind: 'keypad' | 'symbol_lock' | 'lab_sequence';
  gatesKeycardId?: 'keycard_f2' | 'keycard_f3';
  gatesDoorIds?: string[];
  position: THREE.Vector3;
  mesh: THREE.Group;
  screenMat: THREE.MeshStandardMaterial;
  solution: string;
  expectedLength: number;
  solved: boolean;
  errorMsg: string | null;
}

const SYMBOL_LIST: PuzzleSymbolId[] = ['serpent', 'eye', 'moon', 'skull', 'crown'];
const SYMBOL_LABELS: Record<PuzzleSymbolId, string> = {
  serpent: 'SERPENT',
  eye: 'EYE',
  moon: 'CRESCENT',
  skull: 'SKULL',
  crown: 'CROWN',
};

const LAB_TONES = ['alpha', 'beta', 'gamma', 'delta'] as const;
const LAB_TONE_LABELS: Record<(typeof LAB_TONES)[number], string> = {
  alpha: 'ALPHA (18Hz)',
  beta: 'BETA (34Hz)',
  gamma: 'GAMMA (52Hz)',
  delta: 'DELTA (79Hz)',
};

export class PuzzleSystem {
  public readonly root = new THREE.Group();
  public readonly fakeKeycards: FakeKeycardInteractable[] = [];
  public readonly clueNotes: ClueNoteInteractable[] = [];
  public readonly terminals: PuzzleTerminalInteractable[] = [];
  public readonly collectedClues: ClueEntry[] = [];
  public difficultyMode: DifficultyMode = 'hard';
  private readonly disposables: Array<{ dispose: () => void }> = [];

  // Shared geometries & materials
  private readonly fakeCardMat: THREE.MeshStandardMaterial;
  private readonly fakeRingMat: THREE.MeshStandardMaterial;
  private readonly noteMat: THREE.MeshStandardMaterial;
  private readonly noteGlowMat: THREE.MeshStandardMaterial;
  private readonly terminalBodyMat: THREE.MeshStandardMaterial;

  constructor() {
    this.root.name = 'PuzzleAndFakeKeySystem';
    this.fakeCardMat = new THREE.MeshStandardMaterial({
      color: 0xe6e9ef,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.72,
      roughness: 0.25,
      metalness: 0.6,
    });
    this.fakeRingMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
    });
    this.noteMat = new THREE.MeshStandardMaterial({
      color: 0xe7dec6,
      emissive: 0x453b24,
      emissiveIntensity: 0.35,
      roughness: 0.85,
    });
    this.noteGlowMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    this.terminalBodyMat = new THREE.MeshStandardMaterial({
      color: 0x1e2530,
      roughness: 0.45,
      metalness: 0.72,
    });
    this.disposables.push(
      this.fakeCardMat,
      this.fakeRingMat,
      this.noteMat,
      this.noteGlowMat,
      this.terminalBodyMat
    );

    this.buildWorldObjects();
    this.randomizePuzzleSolutions();
  }

  public setDifficultyMode(mode: DifficultyMode): void {
    if (this.difficultyMode === mode) return;
    this.difficultyMode = mode;
    this.randomizePuzzleSolutions();
  }

  private createFakeKeyMesh(x: number, y: number, z: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const cardGeo = new THREE.BoxGeometry(0.42, 0.27, 0.03);
    const stripeGeo = new THREE.BoxGeometry(0.43, 0.06, 0.034);
    const pedGeo = new THREE.CylinderGeometry(0.32, 0.36, 0.82, 12);
    const cradleGeo = new THREE.BoxGeometry(0.46, 0.06, 0.22);
    const ringGeo = new THREE.RingGeometry(0.28, 0.38, 20);
    ringGeo.rotateX(-Math.PI / 2);

    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.4,
      metalness: 0.8,
    });
    const pedMat = new THREE.MeshStandardMaterial({
      color: 0x1a1f28,
      roughness: 0.75,
      metalness: 0.25,
    });
    this.disposables.push(cardGeo, stripeGeo, pedGeo, cradleGeo, ringGeo, stripeMat, pedMat);

    const ped = new THREE.Mesh(pedGeo, pedMat);
    ped.position.y = -0.49;
    const cradle = new THREE.Mesh(cradleGeo, stripeMat);
    cradle.position.y = -0.06;

    const card = new THREE.Mesh(cardGeo, this.fakeCardMat);
    card.position.set(0, 0.03, 0);
    card.rotation.x = -0.45;
    card.name = 'fakeCardMesh';
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.set(0, 0.05, 0);
    card.add(stripe);

    const ring = new THREE.Mesh(ringGeo, this.fakeRingMat);
    ring.position.y = -0.075;

    g.add(card, ped, cradle, ring);
    this.root.add(g);
    return g;
  }

  private createClueNoteMesh(x: number, y: number, z: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const standGeo = new THREE.BoxGeometry(0.56, 0.74, 0.48);
    const paperGeo = new THREE.BoxGeometry(0.36, 0.025, 0.46);
    const markerGeo = new THREE.RingGeometry(0.18, 0.25, 16);
    markerGeo.rotateX(-Math.PI / 2);
    const standMat = new THREE.MeshStandardMaterial({
      color: 0x2e251d,
      roughness: 0.85,
    });
    this.disposables.push(standGeo, paperGeo, markerGeo, standMat);

    const stand = new THREE.Mesh(standGeo, standMat);
    stand.position.y = -0.37;
    const paper = new THREE.Mesh(paperGeo, this.noteMat);
    paper.position.y = 0.02;
    paper.rotation.y = 0.18;
    const ring = new THREE.Mesh(markerGeo, this.noteGlowMat);
    ring.position.y = 0.04;

    g.add(stand, paper, ring);
    this.root.add(g);
    return g;
  }

  private createTerminalMesh(
    x: number,
    y: number,
    z: number,
    rotY: number,
    accentHex: number
  ): { group: THREE.Group; screenMat: THREE.MeshStandardMaterial } {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    const colGeo = new THREE.BoxGeometry(0.56, 1.38, 0.34);
    const scrGeo = new THREE.PlaneGeometry(0.42, 0.32);
    const screenMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 1.05,
      roughness: 0.25,
    });
    this.disposables.push(colGeo, scrGeo, screenMat);

    const col = new THREE.Mesh(colGeo, this.terminalBodyMat);
    col.position.y = 0.69;
    const scr = new THREE.Mesh(scrGeo, screenMat);
    scr.position.set(0, 1.12, 0.175);

    g.add(col, scr);
    this.root.add(g);
    return { group: g, screenMat };
  }

  private buildWorldObjects(): void {
    // 5 Fake Decoy Keycards across floors (look indistinguishable until picked up!)
    const fakeSpecs: Array<{
      id: string;
      label: string;
      floor: FloorId;
      zone: string;
      x: number;
      y: number;
      z: number;
    }> = [
      {
        id: 'fake_key_f1_admin',
        label: 'Security Keycard · Admin Desk',
        floor: 1,
        zone: 'Admin Wing',
        x: 7.5,
        y: 0.9,
        z: 36.0,
      },
      {
        id: 'fake_key_f1_caf',
        label: 'Security Keycard · Cafeteria Counter',
        floor: 1,
        zone: 'Cafeteria',
        x: 36.0,
        y: 0.9,
        z: -35.5,
      },
      {
        id: 'fake_key_f2_lib',
        label: 'Security Keycard · Library Reading Table',
        floor: 2,
        zone: 'Main Library',
        x: 35.5,
        y: 5.9,
        z: -35.5,
      },
      {
        id: 'fake_key_f3_phys',
        label: 'Security Keycard · Physics Bench',
        floor: 3,
        zone: 'Physics Lab 302',
        x: -35.5,
        y: 10.9,
        z: -35.5,
      },
      {
        id: 'fake_key_b_gen',
        label: 'Tarnished Keycard · Generator Table',
        floor: 0,
        zone: 'Old Generator Room (B)',
        x: -44.0,
        y: BASEMENT_Y + 0.9,
        z: -24.5,
      },
    ];
    for (const s of fakeSpecs) {
      const mesh = this.createFakeKeyMesh(s.x, s.y, s.z);
      this.fakeKeycards.push({
        id: s.id,
        label: s.label,
        floor: s.floor,
        zone: s.zone,
        mesh,
        position: new THREE.Vector3(s.x, s.y, s.z),
        triggered: false,
      });
    }

    // 1. Original 2F Bio Containment Keypad (gates Keycard II)
    const bioTerm = this.createTerminalMesh(-32.2, 5.0, 35.25, -Math.PI / 2, 0xd97706);
    this.terminals.push({
      id: 'puzzle_bio_2f',
      floor: 2,
      title: '2F Bio Containment Keypad',
      subtitle: 'Enter the Containment Override Code from 1F & 2F notes.',
      kind: 'keypad',
      gatesKeycardId: 'keycard_f2',
      position: new THREE.Vector3(-32.2, 5.0, 35.25),
      mesh: bioTerm.group,
      screenMat: bioTerm.screenMat,
      solution: '4827',
      expectedLength: 4,
      solved: false,
      errorMsg: null,
    });

    // 2. Original 3F Principal's Seal Lock (gates Keycard III)
    const archTerm = this.createTerminalMesh(33.2, 10.0, -35.0, Math.PI / 2, 0xd97706);
    this.terminals.push({
      id: 'puzzle_arch_3f',
      floor: 3,
      title: "3F Principal's Seal Lock",
      subtitle: 'Align the ancient school symbols found across 1F, 2F & 3F.',
      kind: 'symbol_lock',
      gatesKeycardId: 'keycard_f3',
      position: new THREE.Vector3(33.2, 10.0, -35.0),
      mesh: archTerm.group,
      screenMat: archTerm.screenMat,
      solution: 'serpent,eye,moon,crown',
      expectedLength: 4,
      solved: false,
      errorMsg: null,
    });

    // 3. Secret Library Bookcase Lock (gates Secret Library 2F doors)
    const libTerm = this.createTerminalMesh(59.2, 5.0, -35.2, -Math.PI / 2, 0xb45309);
    this.terminals.push({
      id: 'puzzle_library_2f',
      floor: 2,
      title: '2F Restricted Stacks Cipher',
      subtitle: 'Align the occult crests to retract the Secret Bookcase Door.',
      kind: 'symbol_lock',
      gatesDoorIds: ['door_fne_ne_f2', 'door_fne_div_f2'],
      position: new THREE.Vector3(59.2, 5.0, -35.2),
      mesh: libTerm.group,
      screenMat: libTerm.screenMat,
      solution: 'moon,serpent,skull,eye',
      expectedLength: 4,
      solved: false,
      errorMsg: null,
    });

    // 4. Abandoned Experimental Lab Calibration Terminal (gates 2F Specimen Containment Vault)
    const labTerm = this.createTerminalMesh(-54.8, 5.0, 31.0, Math.PI / 2, 0x0ea5e9);
    this.terminals.push({
      id: 'puzzle_lab_2f',
      floor: 2,
      title: '2F Bio-Resonance Calibration Lock',
      subtitle: 'Input the 4-stage resonance frequency sequence from Lab logs.',
      kind: 'lab_sequence',
      gatesDoorIds: ['door_fsw_sw_f2', 'door_fsw_div_f2'],
      position: new THREE.Vector3(-54.8, 5.0, 31.0),
      mesh: labTerm.group,
      screenMat: labTerm.screenMat,
      solution: 'alpha,gamma,beta,delta',
      expectedLength: 4,
      solved: false,
      errorMsg: null,
    });

    // 5. Secret Basement Origin Vault Lock (gates door_basement_vault)
    const vaultTerm = this.createTerminalMesh(-38.0, BASEMENT_Y, -21.0, Math.PI / 2, 0xdc2626);
    this.terminals.push({
      id: 'puzzle_basement_vault',
      floor: 0,
      title: 'Basement Sealed Origin Vault Lock',
      subtitle: 'Enter the 1987 Basement Lockdown PIN found in Boiler & Sump logs.',
      kind: 'keypad',
      gatesDoorIds: ['door_basement_vault'],
      position: new THREE.Vector3(-38.0, BASEMENT_Y, -21.0),
      mesh: vaultTerm.group,
      screenMat: vaultTerm.screenMat,
      solution: '1987',
      expectedLength: 4,
      solved: false,
      errorMsg: null,
    });

    // 14 Readable Clue Notes scattered logically across Basement + Floors 1, 2, 3
    const noteCoords: Array<{
      id: string;
      floor: FloorId;
      locationLabel: string;
      x: number;
      y: number;
      z: number;
      targetPuzzleId: string;
    }> = [
      // Bio Keypad Clues (F1 & F2)
      {
        id: 'clue_bio_1',
        floor: 1,
        locationLabel: '1F Reception Desk',
        x: -7.5,
        y: 0.74,
        z: 27.5,
        targetPuzzleId: 'puzzle_bio_2f',
      },
      {
        id: 'clue_bio_2',
        floor: 1,
        locationLabel: "1F Nurse's Infirmary",
        x: 63.0,
        y: 0.74,
        z: -7.25,
        targetPuzzleId: 'puzzle_bio_2f',
      },
      {
        id: 'clue_bio_3',
        floor: 2,
        locationLabel: '2F Classroom 201',
        x: -7.5,
        y: 5.74,
        z: 35.25,
        targetPuzzleId: 'puzzle_bio_2f',
      },
      {
        id: 'clue_bio_4',
        floor: 2,
        locationLabel: '2F Study Seminar 2A',
        x: 28.25,
        y: 5.74,
        z: 43.75,
        targetPuzzleId: 'puzzle_bio_2f',
      },
      // Archive Symbol Lock Clues (F1, F2, F3)
      {
        id: 'clue_arch_1',
        floor: 1,
        locationLabel: '1F Indoor Courtyard Pedestal',
        x: 0.0,
        y: 0.74,
        z: -24.5,
        targetPuzzleId: 'puzzle_arch_3f',
      },
      {
        id: 'clue_arch_2',
        floor: 2,
        locationLabel: '2F Main Library Ledger',
        x: 32.0,
        y: 5.74,
        z: -31.0,
        targetPuzzleId: 'puzzle_arch_3f',
      },
      {
        id: 'clue_arch_3',
        floor: 3,
        locationLabel: '3F Chemistry Lab 301',
        x: -35.5,
        y: 10.74,
        z: 35.25,
        targetPuzzleId: 'puzzle_arch_3f',
      },
      {
        id: 'clue_arch_4',
        floor: 3,
        locationLabel: '3F Security Control Room',
        x: 63.0,
        y: 10.74,
        z: -7.25,
        targetPuzzleId: 'puzzle_arch_3f',
      },
      // Secret Library Bookcase Clues (2F)
      {
        id: 'clue_lib_1',
        floor: 2,
        locationLabel: '2F Rare Books Annex',
        x: 54.0,
        y: 5.74,
        z: -26.75,
        targetPuzzleId: 'puzzle_library_2f',
      },
      {
        id: 'clue_lib_2',
        floor: 2,
        locationLabel: '2F Counseling Office',
        x: 63.0,
        y: 5.74,
        z: -7.25,
        targetPuzzleId: 'puzzle_library_2f',
      },
      // Experimental Lab Calibration Clues (2F)
      {
        id: 'clue_lab_1',
        floor: 2,
        locationLabel: '2F Specimen Prep A',
        x: -66.0,
        y: 5.74,
        z: 26.75,
        targetPuzzleId: 'puzzle_lab_2f',
      },
      {
        id: 'clue_lab_2',
        floor: 2,
        locationLabel: '2F Biology Lab Bench',
        x: -25.0,
        y: 5.74,
        z: 30.0,
        targetPuzzleId: 'puzzle_lab_2f',
      },
      // Secret Basement Origin Vault Clues (1F Boiler & Basement Sump)
      {
        id: 'clue_vault_1',
        floor: 1,
        locationLabel: '1F Boiler Storage Desk',
        x: -60.5,
        y: 0.74,
        z: -10.5,
        targetPuzzleId: 'puzzle_basement_vault',
      },
      {
        id: 'clue_vault_2',
        floor: 0,
        locationLabel: 'Basement Maintenance Sump',
        x: -61.5,
        y: BASEMENT_Y + 0.74,
        z: 5.0,
        targetPuzzleId: 'puzzle_basement_vault',
      },
    ];

    for (const nc of noteCoords) {
      const mesh = this.createClueNoteMesh(nc.x, nc.y, nc.z);
      this.clueNotes.push({
        id: nc.id,
        floor: nc.floor,
        locationLabel: nc.locationLabel,
        locationLabelAr: CLUE_LOCATION_AR[nc.locationLabel] ?? nc.locationLabel,
        title: `Clue · ${nc.locationLabel}`,
        titleAr: `دليل · ${CLUE_LOCATION_AR[nc.locationLabel] ?? nc.locationLabel}`,
        body: '',
        bodyAr: '',
        targetPuzzleId: nc.targetPuzzleId,
        position: new THREE.Vector3(nc.x, nc.y, nc.z),
        mesh,
        collected: false,
      });
    }
  }

  private shuffleArray<T>(arr: readonly T[]): T[] {
    const pool = [...arr];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    return pool;
  }

  private randomizePuzzleSolutions(): void {
    const isNightmare = this.difficultyMode === 'nightmare';
    const pinLen = isNightmare ? 5 : 4;
    const symLen = isNightmare ? 5 : 4;

    const makePin = (len: number): string => {
      let s = `${1 + Math.floor(Math.random() * 8)}`;
      for (let i = 1; i < len; i++) {
        s += `${Math.floor(Math.random() * 9)}`;
      }
      return s;
    };

    const bioPin = makePin(pinLen);
    const vaultPin = makePin(pinLen);
    const archSeq = this.shuffleArray(SYMBOL_LIST).slice(0, symLen);
    const libSeq = this.shuffleArray(SYMBOL_LIST).slice(0, symLen);
    const labSeq = this.shuffleArray(LAB_TONES);

    const bio = this.terminals.find((t) => t.id === 'puzzle_bio_2f');
    if (bio) {
      bio.solution = bioPin;
      bio.expectedLength = pinLen;
      bio.subtitle = `Enter the ${pinLen}-digit Containment Override Code from 1F & 2F notes.`;
    }

    const arch = this.terminals.find((t) => t.id === 'puzzle_arch_3f');
    if (arch) {
      arch.solution = archSeq.join(',');
      arch.expectedLength = symLen;
      arch.subtitle = `Align the ${symLen} ancient school symbols found across 1F, 2F & 3F.`;
    }

    const lib = this.terminals.find((t) => t.id === 'puzzle_library_2f');
    if (lib) {
      lib.solution = libSeq.join(',');
      lib.expectedLength = symLen;
      lib.subtitle = `Align ${symLen} Restricted Stacks crests to retract the Secret Bookcase.`;
    }

    const lab = this.terminals.find((t) => t.id === 'puzzle_lab_2f');
    if (lab) {
      lab.solution = labSeq.join(',');
      lab.expectedLength = 4;
    }

    const vault = this.terminals.find((t) => t.id === 'puzzle_basement_vault');
    if (vault) {
      vault.solution = vaultPin;
      vault.expectedLength = pinLen;
      vault.subtitle = `Enter the ${pinLen}-digit 1987 Lockdown PIN from Boiler & Basement notes.`;
    }

    const bioText = [
      `Lab Memo #1: "Bio Containment PIN Digit I is ${bioPin[0]}. Never write all ${pinLen} on one page."`,
      `Medical Log #2: "Specimen cage keypad Digit II is ${bioPin[1]}. Ignore unsealed keycards in Admin or Cafeteria."`,
      `Chalkboard Note #3: "Bio Override Digit III is ${bioPin[2]}. Keep the classroom doors shut behind you."`,
      isNightmare
        ? `Nightmare Override #4: "Final two Bio PIN digits are ${bioPin[3]} and ${bioPin[4]}. Full code: ${bioPin}."`
        : `Lab Slip #4: "Final PIN Digit IV is ${bioPin[3]}. Enter ${bioPin} at the 2F Bio Lab terminal."`,
    ];

    const archText = [
      `Courtyard Engraving (Symbol I): The seal begins with ${SYMBOL_LABELS[archSeq[0]]}.`,
      `Archivist Ledger (Symbol II): Second mark carved in the Principal's vault is ${SYMBOL_LABELS[archSeq[1]]}.`,
      `Chem Lab Scratching (Symbol III): Third crest in the Archive sequence is ${SYMBOL_LABELS[archSeq[2]]}.`,
      isNightmare
        ? `Security Memo (Symbols IV–V): Finish the Archive Seal with ${SYMBOL_LABELS[archSeq[3]]}, then ${SYMBOL_LABELS[archSeq[4]]}.`
        : `Security Memo (Symbol IV): Final Archive Seal glyph is ${SYMBOL_LABELS[archSeq[3]]}.`,
    ];

    const libHalf = libSeq.slice(0, 2).map((s) => SYMBOL_LABELS[s]).join(' -> ');
    const libRest = libSeq.slice(2).map((s) => SYMBOL_LABELS[s]).join(' -> ');
    const libText = [
      `Rare Folios Slip 1/2: "Behind the false oak shelf, turn ${libHalf} first."`,
      `Counselor's Torn Folio 2/2: "Complete the Restricted Bookcase cipher with ${libRest}."`,
    ];

    const labText = [
      `Specimen Prep Log 1/2: "Calibrate containment tones in order: 1. ${LAB_TONE_LABELS[labSeq[0]]}, 2. ${LAB_TONE_LABELS[labSeq[1]]}."`,
      `Oscilloscope Note 2/2: "Finish Bio-Resonance lockout: 3. ${LAB_TONE_LABELS[labSeq[2]]}, 4. ${LAB_TONE_LABELS[labSeq[3]]}."`,
    ];

    const vaultHalf = vaultPin.slice(0, 2);
    const vaultRest = vaultPin.slice(2);
    const vaultText = [
      `Boiler Foreman Log 1/2: "Sub-level lockdown code starts with ${vaultHalf}__ — stairs below Boiler Room lead to the Sump."`,
      `Flooded Sump Tag 2/2: "Origin Vault remaining digits: __${vaultRest}. Full PIN: ${vaultPin}. Do NOT wake what coiled down here."`,
    ];

    let bioIdx = 0;
    let archIdx = 0;
    let libIdx = 0;
    let labIdx = 0;
    let vaultIdx = 0;

    for (const n of this.clueNotes) {
      n.collected = false;
      n.mesh.visible = true;
      const ring = n.mesh.children[2];
      if (ring) ring.visible = true;

      if (n.targetPuzzleId === 'puzzle_bio_2f') {
        const idx = bioIdx++;
        const tr = translateBioClueToArabic(idx, bioPin, pinLen, isNightmare);
        n.title = `Bio PIN Clue ${idx + 1}/4`;
        n.body = bioText[idx];
        n.titleAr = tr.titleAr;
        n.bodyAr = tr.bodyAr;
      } else if (n.targetPuzzleId === 'puzzle_arch_3f') {
        const idx = archIdx++;
        const tr = translateArchiveClueToArabic(idx, archSeq, isNightmare);
        n.title = `Archive Seal Clue ${idx + 1}/4`;
        n.body = archText[idx];
        n.titleAr = tr.titleAr;
        n.bodyAr = tr.bodyAr;
      } else if (n.targetPuzzleId === 'puzzle_library_2f') {
        const idx = libIdx++;
        const tr = translateLibraryClueToArabic(idx, libSeq);
        n.title = `Secret Library Clue ${idx + 1}/2`;
        n.body = libText[idx];
        n.titleAr = tr.titleAr;
        n.bodyAr = tr.bodyAr;
      } else if (n.targetPuzzleId === 'puzzle_lab_2f') {
        const idx = labIdx++;
        const tr = translateLabResonanceClueToArabic(idx, labSeq);
        n.title = `Bio-Resonance Clue ${idx + 1}/2`;
        n.body = labText[idx];
        n.titleAr = tr.titleAr;
        n.bodyAr = tr.bodyAr;
      } else {
        const idx = vaultIdx++;
        const tr = translateBasementClueToArabic(idx, vaultPin);
        n.title = `Basement Vault Clue ${idx + 1}/2`;
        n.body = vaultText[idx];
        n.titleAr = tr.titleAr;
        n.bodyAr = tr.bodyAr;
      }
    }
  }

  public reset(): void {
    this.collectedClues.length = 0;
    for (const fk of this.fakeKeycards) {
      fk.triggered = false;
      fk.mesh.visible = true;
    }
    for (const term of this.terminals) {
      term.solved = false;
      term.errorMsg = null;
      const baseHex =
        term.id === 'puzzle_lab_2f'
          ? 0x0ea5e9
          : term.id === 'puzzle_basement_vault'
          ? 0xdc2626
          : 0xd97706;
      term.screenMat.color.setHex(baseHex);
      term.screenMat.emissive.setHex(baseHex);
    }
    this.randomizePuzzleSolutions();
  }

  public isKeycardLockedByPuzzle(keycardId: string): PuzzleTerminalInteractable | null {
    for (const term of this.terminals) {
      if (term.gatesKeycardId === keycardId && !term.solved) {
        return term;
      }
    }
    return null;
  }

  public isDoorLockedByPuzzle(doorId: string): PuzzleTerminalInteractable | null {
    for (const term of this.terminals) {
      if (term.gatesDoorIds?.includes(doorId) && !term.solved) {
        return term;
      }
    }
    return null;
  }

  public collectClue(note: ClueNoteInteractable): ClueEntry {
    note.collected = true;
    const ring = note.mesh.children[2];
    if (ring) ring.visible = false;
    const existing = this.collectedClues.find((c) => c.id === note.id);
    if (existing) return existing;
    const entry: ClueEntry = {
      id: note.id,
      floor: note.floor,
      locationLabel: note.locationLabel,
      locationLabelAr: note.locationLabelAr,
      title: note.title,
      titleAr: note.titleAr,
      body: note.body,
      bodyAr: note.bodyAr,
      targetPuzzleId: note.targetPuzzleId,
    };
    this.collectedClues.push(entry);
    return entry;
  }

  public submitAnswer(puzzleId: string, answer: string): { ok: boolean; msg: string } {
    const term = this.terminals.find((t) => t.id === puzzleId);
    if (!term) return { ok: false, msg: 'Unknown terminal.' };
    if (term.solved) return { ok: true, msg: 'Already unlocked.' };

    const normalized = answer.trim().toLowerCase();
    if (normalized === term.solution.toLowerCase()) {
      term.solved = true;
      term.errorMsg = null;
      term.screenMat.color.setHex(0x22c55e);
      term.screenMat.emissive.setHex(0x22c55e);
      return { ok: true, msg: 'Security Seal Disengaged!' };
    }
    term.errorMsg = 'INVALID SEQUENCE — CHECK FLOOR CLUES';
    return { ok: false, msg: term.errorMsg };
  }

  public toActivePuzzleState(term: PuzzleTerminalInteractable | null): ActivePuzzleState | null {
    if (!term) return null;
    return {
      id: term.id,
      title: term.title,
      subtitle: term.subtitle,
      kind: term.kind,
      expectedLength: term.expectedLength,
      solved: term.solved,
      errorMsg: term.errorMsg,
    };
  }

  public getSolvedCount(): number {
    let count = 0;
    for (const t of this.terminals) {
      if (t.solved) count++;
    }
    return count;
  }

  public updateVisuals(_elapsed: number): void {
    // Decoy keycards remain physically seated inside their pedestals without air bobbing.
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}

