import * as THREE from 'three';
import {
  ActivePuzzleState,
  ClueEntry,
  FakeKeycardInteractable,
  FLOOR_HEIGHT,
  PuzzleSymbolId,
} from '../types';

export interface ClueNoteInteractable {
  id: string;
  floor: 1 | 2 | 3;
  locationLabel: string;
  title: string;
  body: string;
  targetPuzzleId: string;
  position: THREE.Vector3;
  mesh: THREE.Group;
  collected: boolean;
}

export interface PuzzleTerminalInteractable {
  id: string;
  floor: 1 | 2 | 3;
  title: string;
  subtitle: string;
  kind: 'keypad' | 'symbol_lock';
  gatesKeycardId: 'keycard_f2' | 'keycard_f3';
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

export class PuzzleSystem {
  public readonly root = new THREE.Group();
  public readonly fakeKeycards: FakeKeycardInteractable[] = [];
  public readonly clueNotes: ClueNoteInteractable[] = [];
  public readonly terminals: PuzzleTerminalInteractable[] = [];
  public readonly collectedClues: ClueEntry[] = [];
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

  private createFakeKeyMesh(x: number, y: number, z: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const cardGeo = new THREE.BoxGeometry(0.42, 0.27, 0.03);
    const stripeGeo = new THREE.BoxGeometry(0.43, 0.06, 0.034);
    const pedGeo = new THREE.CylinderGeometry(0.32, 0.36, 0.82, 12);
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
    this.disposables.push(cardGeo, stripeGeo, pedGeo, ringGeo, stripeMat, pedMat);

    const card = new THREE.Mesh(cardGeo, this.fakeCardMat);
    card.position.y = 0.25;
    card.name = 'fakeCardMesh';
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.set(0, 0.05, 0);
    card.add(stripe);

    const ped = new THREE.Mesh(pedGeo, pedMat);
    ped.position.y = -0.49;

    const ring = new THREE.Mesh(ringGeo, this.fakeRingMat);
    ring.position.y = -0.06;

    g.add(card, ped, ring);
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
    // 4 Fake Decoy Keycards across all 3 floors (look indistinguishable until picked up!)
    const fakeSpecs: Array<{
      id: string;
      label: string;
      floor: 1 | 2 | 3;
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

    // 2 Multi-step Security Override Terminals right inside/adjacent to Keycard II & III zones
    const bioTerm = this.createTerminalMesh(-32.2, 5.0, 35.25, -Math.PI / 2, 0xd97706);
    this.terminals.push({
      id: 'puzzle_bio_2f',
      floor: 2,
      title: '2F Bio Containment Keypad',
      subtitle: 'Enter the 4-digit Containment Override Code from 1F & 2F notes.',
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

    const archTerm = this.createTerminalMesh(33.2, 10.0, -35.0, Math.PI / 2, 0xd97706);
    this.terminals.push({
      id: 'puzzle_arch_3f',
      floor: 3,
      title: "3F Principal's Seal Lock",
      subtitle: 'Align the 4 ancient school symbols found across 1F, 2F & 3F.',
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

    // 8 Readable Clue Notes scattered logically across Floors 1, 2, 3
    const noteCoords: Array<{
      id: string;
      floor: 1 | 2 | 3;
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
    ];

    for (const nc of noteCoords) {
      const mesh = this.createClueNoteMesh(nc.x, nc.y, nc.z);
      this.clueNotes.push({
        id: nc.id,
        floor: nc.floor,
        locationLabel: nc.locationLabel,
        title: `Clue · ${nc.locationLabel}`,
        body: '',
        targetPuzzleId: nc.targetPuzzleId,
        position: new THREE.Vector3(nc.x, nc.y, nc.z),
        mesh,
        collected: false,
      });
    }
  }

  private randomizePuzzleSolutions(): void {
    const d1 = 1 + Math.floor(Math.random() * 8);
    const d2 = Math.floor(Math.random() * 9);
    const d3 = 1 + Math.floor(Math.random() * 8);
    const d4 = Math.floor(Math.random() * 9);
    const pin = `${d1}${d2}${d3}${d4}`;

    // Shuffle symbols cleanly
    const pool = [...SYMBOL_LIST];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    const seq = pool.slice(0, 4);

    const bio = this.terminals.find((t) => t.id === 'puzzle_bio_2f');
    if (bio) bio.solution = pin;

    const arch = this.terminals.find((t) => t.id === 'puzzle_arch_3f');
    if (arch) arch.solution = seq.join(',');

    const bioText = [
      `Lab Memo #1: "Bio Containment PIN Digit I is ${d1}. Never write all four on one page."`,
      `Medical Log #2: "Specimen cage keypad Digit II is ${d2}. Do not trust unsealed keycards in Admin or Cafeteria."`,
      `Chalkboard Note #3: "Bio Override Digit III is ${d3}. Keep the doors shut behind you."`,
      `Lab Slip #4: "Final PIN Digit IV is ${d4}. Enter ${d1}-${d2}-${d3}-${d4} at the 2F Bio Lab terminal."`,
    ];
    const archText = [
      `Courtyard Engraving (Symbol I): The seal begins with ${SYMBOL_LABELS[seq[0]]}.`,
      `Archivist Ledger (Symbol II): Second mark carved in the Principal's vault is ${SYMBOL_LABELS[seq[1]]}.`,
      `Chem Lab Scratching (Symbol III): Third crest in the Archive sequence is ${SYMBOL_LABELS[seq[2]]}.`,
      `Security Memo (Symbol IV): Final Archive Seal glyph is ${SYMBOL_LABELS[seq[3]]}.`,
    ];

    let bioIdx = 0;
    let archIdx = 0;
    for (const n of this.clueNotes) {
      n.collected = false;
      n.mesh.visible = true;
      if (n.targetPuzzleId === 'puzzle_bio_2f') {
        n.title = `Bio PIN Clue ${bioIdx + 1}/4`;
        n.body = bioText[bioIdx++];
      } else {
        n.title = `Archive Seal Clue ${archIdx + 1}/4`;
        n.body = archText[archIdx++];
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
      term.screenMat.color.setHex(0xd97706);
      term.screenMat.emissive.setHex(0xd97706);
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
      title: note.title,
      body: note.body,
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

  public updateVisuals(elapsed: number): void {
    for (let i = 0; i < this.fakeKeycards.length; i++) {
      const fk = this.fakeKeycards[i];
      if (fk.triggered) continue;
      const card = fk.mesh.children[0];
      if (card) {
        card.rotation.y = elapsed * 1.6 + i;
        card.position.y = 0.25 + Math.sin(elapsed * 2.5 + i) * 0.05;
      }
    }
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
