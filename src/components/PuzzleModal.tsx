import React, { useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  Delete,
  FileText,
  KeyRound,
  Lock,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  ActivePuzzleState,
  ClueEntry,
  LoreDocumentEntry,
  PuzzleSymbolId,
  ReadableDocument,
} from '../game/types';
import { clueEntryToReadable, loreEntryToReadable } from '../game/school/bilingualDocuments';

interface PuzzleModalProps {
  activePuzzle: ActivePuzzleState | null;
  clueLogOpen: boolean;
  clues: ClueEntry[];
  loreDocuments: LoreDocumentEntry[];
  totalLoreDocuments: number;
  drawerDocs?: ReadableDocument[];
  totalDrawerDocs?: number;
  cabinetDocs?: ReadableDocument[];
  puzzlesSolved: number;
  totalPuzzles: number;
  onSubmitAnswer: (puzzleId: string, answer: string) => { ok: boolean; msg: string };
  onOpenDocument?: (doc: ReadableDocument) => void;
  onClose: () => void;
}

const SYMBOLS: Array<{ id: PuzzleSymbolId; label: string }> = [
  { id: 'serpent', label: 'Serpent' },
  { id: 'eye', label: 'Eye' },
  { id: 'moon', label: 'Crescent' },
  { id: 'skull', label: 'Skull' },
  { id: 'crown', label: 'Crown' },
];

const LAB_TONES: Array<{ id: string; label: string; freq: string }> = [
  { id: 'alpha', label: 'ALPHA', freq: '18 Hz' },
  { id: 'beta', label: 'BETA', freq: '34 Hz' },
  { id: 'gamma', label: 'GAMMA', freq: '52 Hz' },
  { id: 'delta', label: 'DELTA', freq: '79 Hz' },
];

const SymbolIcon: React.FC<{ id: PuzzleSymbolId; className?: string }> = ({
  id,
  className = 'h-6 w-6',
}) => {
  switch (id) {
    case 'serpent':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          <path d="M5 18c2-4 7-2 8-6s-5-5-3-8c1.5-2.2 6-1.5 8 1" strokeLinecap="round" />
          <circle cx="18" cy="5.5" r="1.2" fill="currentColor" />
        </svg>
      );
    case 'eye':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          <path d="M2 12s3.8-6 10-6 10 6 10 6-3.8 6-10 6S2 12 2 12Z" />
          <circle cx="12" cy="12" r="2.8" />
        </svg>
      );
    case 'moon':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          <path d="M16.5 16.5A7.5 7.5 0 0 1 9 4.2a8 8 0 1 0 10.8 10.8 7.3 7.3 0 0 1-3.3 1.5Z" />
        </svg>
      );
    case 'skull':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          <path d="M12 3a7 7 0 0 0-7 7c0 2.5 1.3 4.3 3 5.4V19h8v-3.6c1.7-1.1 3-2.9 3-5.4a7 7 0 0 0-7-7Z" />
          <circle cx="9.2" cy="10.5" r="1.2" fill="currentColor" />
          <circle cx="14.8" cy="10.5" r="1.2" fill="currentColor" />
        </svg>
      );
    case 'crown':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          <path d="m3 18 2-10 4.5 4.5L12 6l2.5 6.5L19 8l2 10H3Z" strokeLinejoin="round" />
        </svg>
      );
  }
};

export const PuzzleModal: React.FC<PuzzleModalProps> = ({
  activePuzzle,
  clueLogOpen,
  clues,
  loreDocuments,
  totalLoreDocuments,
  drawerDocs = [],
  totalDrawerDocs = 15,
  cabinetDocs = [],
  puzzlesSolved,
  totalPuzzles,
  onSubmitAnswer,
  onOpenDocument,
  onClose,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [symbolSeq, setSymbolSeq] = useState<PuzzleSymbolId[]>([]);
  const [labSeq, setLabSeq] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showCluesTab, setShowCluesTab] = useState(false);
  const [notesTab, setNotesTab] = useState<'clues' | 'lore' | 'drawers' | 'cabinets'>('clues');

  useEffect(() => {
    setPinInput('');
    setSymbolSeq([]);
    setLabSeq([]);
    setFeedback(activePuzzle?.errorMsg ?? null);
    setShowCluesTab(false);
  }, [activePuzzle?.id, activePuzzle?.errorMsg]);

  useEffect(() => {
    if (!activePuzzle || activePuzzle.kind !== 'keypad') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        setPinInput((prev) =>
          prev.length < activePuzzle.expectedLength ? prev + e.key : prev
        );
      } else if (e.code === 'Backspace') {
        e.preventDefault();
        setPinInput((prev) => prev.slice(0, -1));
      } else if (e.code === 'Enter') {
        e.preventDefault();
        setPinInput((curr) => {
          if (curr.length === activePuzzle.expectedLength) {
            const res = onSubmitAnswer(activePuzzle.id, curr);
            if (!res.ok) setFeedback(res.msg);
          }
          return curr;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activePuzzle, onSubmitAnswer]);

  if (!activePuzzle && !clueLogOpen) return null;

  const relevantClues = activePuzzle
    ? clues.filter((c) => c.targetPuzzleId === activePuzzle.id)
    : clues;

  const handlePinDigit = (d: string) => {
    if (!activePuzzle) return;
    setFeedback(null);
    setPinInput((prev) => (prev.length < activePuzzle.expectedLength ? prev + d : prev));
  };

  const handleSubmit = () => {
    if (!activePuzzle) return;
    const answer =
      activePuzzle.kind === 'keypad'
        ? pinInput
        : activePuzzle.kind === 'lab_sequence'
        ? labSeq.join(',')
        : symbolSeq.join(',');
    const res = onSubmitAnswer(activePuzzle.id, answer);
    if (!res.ok) {
      setFeedback(res.msg);
    }
  };

  const renderClueList = (items: ClueEntry[], emptyMsg: string) => {
    if (items.length === 0) {
      return (
        <div className="rounded-md border border-white/10 bg-[#0b0f16] p-4 text-xs text-zinc-400">
          {emptyMsg}
        </div>
      );
    }
    return (
      <div className="space-y-2.5 max-h-[375px] overflow-y-auto pr-1">
        {items.map((c) => (
          <div
            key={c.id}
            className="rounded-md border border-amber-500/20 bg-[#0c1118] p-3 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-amber-300">{c.title}</span>
              <span className="text-[11px] text-zinc-400">
                {c.floor === 0 ? 'Floor B' : `${c.floor}F`} · {c.locationLabel}
              </span>
            </div>
            <p className="mt-1.5 leading-relaxed text-zinc-200">{c.body}</p>
            {onOpenDocument && (
              <button
                type="button"
                onClick={() => onOpenDocument(clueEntryToReadable(c))}
                className="mt-2 inline-flex min-h-[32px] items-center gap-1.5 rounded border border-amber-400/35 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/20"
              >
                Read Paper (EN / العربية)
              </button>
            )}
          </div>
        ))}
      </div>
    );
  };

  const renderLoreList = (items: LoreDocumentEntry[]) => {
    if (items.length === 0) {
      return (
        <div className="rounded-md border border-white/10 bg-[#0b0f16] p-4 text-xs text-zinc-400">
          No recovered lore documents yet. Search the Secret Basement, 2F Secret Library, Biology Containment Lab, and Haunted Classrooms.
        </div>
      );
    }
    return (
      <div className="space-y-2.5 max-h-[375px] overflow-y-auto pr-1">
        {items.map((doc) => (
          <div
            key={doc.id}
            className="rounded-md border border-sky-500/25 bg-[#0a1019] p-3 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-sky-300">{doc.title}</span>
              <span className="text-[11px] text-zinc-400 uppercase">
                {doc.floor === 0 ? 'Floor B' : `${doc.floor}F`} · {doc.locationLabel}
              </span>
            </div>
            <p className="mt-1.5 leading-relaxed text-zinc-200">{doc.body}</p>
            {doc.codeClue && (
              <div className="mt-1.5 rounded border border-amber-500/30 bg-amber-950/25 px-2.5 py-1 text-[11px] font-medium text-amber-200">
                Note: {doc.codeClue}
              </div>
            )}
            {onOpenDocument && (
              <button
                type="button"
                onClick={() => onOpenDocument(loreEntryToReadable(doc))}
                className="mt-2 inline-flex min-h-[32px] items-center gap-1.5 rounded border border-sky-400/35 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/20"
              >
                Read Paper (EN / العربية)
              </button>
            )}
          </div>
        ))}
      </div>
    );
  };

  const renderDrawerDocList = (items: ReadableDocument[], emptyMsg: string) => {
    if (items.length === 0) {
      return (
        <div className="rounded-md border border-white/10 bg-[#0b0f16] p-4 text-xs text-zinc-400">
          {emptyMsg}
        </div>
      );
    }
    return (
      <div className="space-y-2.5 max-h-[375px] overflow-y-auto pr-1">
        {items.map((doc) => (
          <div
            key={doc.id}
            className="rounded-md border border-emerald-500/25 bg-[#091210] p-3 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-emerald-300">{doc.title}</span>
              <span className="text-[11px] text-zinc-400 uppercase">
                {doc.floor === 0 ? 'Floor B' : `${doc.floor}F`} · {doc.locationLabel}
              </span>
            </div>
            <p className="mt-1.5 line-clamp-3 leading-relaxed text-zinc-200">{doc.bodyEn}</p>
            {onOpenDocument && (
              <button
                type="button"
                onClick={() => onOpenDocument(doc)}
                className="mt-2 inline-flex min-h-[32px] items-center gap-1.5 rounded border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20"
              >
                Read Paper (EN / العربية)
              </button>
            )}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#040608]/88 p-4"
      onClick={onClose}
    >
      <div
        className="max-h-full w-full max-w-lg overflow-y-auto rounded-lg border border-white/15 bg-[#090d14] p-5 text-zinc-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {activePuzzle ? (
          <>
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-amber-400 uppercase">
                  <Lock className="h-3.5 w-3.5" />
                  Security Override Terminal
                </div>
                <h2 className="mt-1 font-display text-lg font-bold text-zinc-100">
                  {activePuzzle.title}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-400">{activePuzzle.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Terminal"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-white/15 bg-[#111722] text-zinc-300 hover:border-white/30 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex gap-2 text-xs">
              <button
                type="button"
                onClick={() => setShowCluesTab(false)}
                className={`min-h-[36px] rounded px-3 py-1.5 font-medium transition-colors ${
                  !showCluesTab
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'border border-white/10 bg-[#0e141f] text-zinc-300 hover:text-white'
                }`}
              >
                Terminal Input
              </button>
              <button
                type="button"
                onClick={() => setShowCluesTab(true)}
                className={`flex min-h-[36px] items-center gap-1.5 rounded px-3 py-1.5 font-medium transition-colors ${
                  showCluesTab
                    ? 'bg-amber-400 text-zinc-950'
                    : 'border border-white/10 bg-[#0e141f] text-zinc-300 hover:text-white'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                Clues ({relevantClues.length})
              </button>
            </div>

            {showCluesTab ? (
              <div className="mt-4">
                {renderClueList(
                  relevantClues,
                  'No clues collected for this lock yet. Search desks, infirmary, library, lab, and basement rooms.'
                )}
              </div>
            ) : activePuzzle.kind === 'keypad' ? (
              <div className="mt-4">
                <div className="flex h-14 items-center justify-center gap-2.5 rounded-md border border-sky-500/30 bg-[#05080d] font-mono-num text-2xl font-bold tracking-[0.3em] text-sky-300">
                  {Array.from({ length: activePuzzle.expectedLength }).map((_, idx) => (
                    <span
                      key={idx}
                      className="flex h-10 w-10 items-center justify-center rounded border border-white/10 bg-[#0b111b]"
                    >
                      {pinInput[idx] ?? '•'}
                    </span>
                  ))}
                </div>

                {feedback && (
                  <div className="mt-2.5 flex items-center gap-2 rounded border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs font-medium text-red-300">
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    {feedback}
                  </div>
                )}

                <div className="mt-3.5 grid grid-cols-3 gap-2">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                    <button
                      key={digit}
                      type="button"
                      onClick={() => handlePinDigit(digit)}
                      className="flex h-12 items-center justify-center rounded-md border border-white/15 bg-[#121925] font-mono-num text-base font-semibold text-zinc-100 hover:border-sky-400/50 hover:bg-[#182233] active:scale-95"
                    >
                      {digit}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setFeedback(null);
                      setPinInput('');
                    }}
                    className="flex h-12 items-center justify-center rounded-md border border-white/15 bg-[#171219] text-xs font-semibold text-zinc-300 hover:text-white active:scale-95"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePinDigit('0')}
                    className="flex h-12 items-center justify-center rounded-md border border-white/15 bg-[#121925] font-mono-num text-base font-semibold text-zinc-100 hover:border-sky-400/50 hover:bg-[#182233] active:scale-95"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={() => setPinInput((p) => p.slice(0, -1))}
                    aria-label="Backspace"
                    className="flex h-12 items-center justify-center rounded-md border border-white/15 bg-[#121925] text-zinc-300 hover:text-white active:scale-95"
                  >
                    <Delete className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={pinInput.length < activePuzzle.expectedLength}
                  className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-md border border-amber-400/50 bg-amber-500 text-xs font-bold tracking-wider text-zinc-950 uppercase transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <KeyRound className="h-4 w-4" />
                  Submit Override Code
                </button>
              </div>
            ) : activePuzzle.kind === 'lab_sequence' ? (
              <div className="mt-4">
                <div
                  className={`grid gap-2 ${
                    activePuzzle.expectedLength >= 5 ? 'grid-cols-5' : 'grid-cols-4'
                  }`}
                >
                  {Array.from({ length: activePuzzle.expectedLength }).map((_, idx) => {
                    const toneId = labSeq[idx];
                    const toneMeta = LAB_TONES.find((t) => t.id === toneId);
                    return (
                      <div
                        key={idx}
                        className="flex h-16 flex-col items-center justify-center rounded-md border border-emerald-500/35 bg-[#050a0c] text-emerald-300"
                      >
                        {toneMeta ? (
                          <>
                            <Activity className="h-4 w-4" />
                            <span className="mt-1 font-mono-num text-[11px] font-bold">
                              {toneMeta.label}
                            </span>
                            <span className="text-[9px] text-emerald-400/75">{toneMeta.freq}</span>
                          </>
                        ) : (
                          <span className="font-mono-num text-xs text-zinc-600">#{idx + 1}</span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {feedback && (
                  <div className="mt-2.5 flex items-center gap-2 rounded border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs font-medium text-red-300">
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    {feedback}
                  </div>
                )}

                <div className="mt-3.5 grid grid-cols-2 gap-2">
                  {LAB_TONES.map((tone) => (
                    <button
                      key={tone.id}
                      type="button"
                      onClick={() => {
                        setFeedback(null);
                        setLabSeq((prev) =>
                          prev.length < activePuzzle.expectedLength ? [...prev, tone.id] : prev
                        );
                      }}
                      className="flex min-h-[48px] items-center justify-between rounded-md border border-white/15 bg-[#101822] px-3.5 py-2 text-left text-zinc-200 hover:border-emerald-400/60 hover:text-emerald-200 active:scale-95"
                    >
                      <span className="font-mono-num text-xs font-bold">{tone.label}</span>
                      <span className="font-mono-num text-[11px] text-zinc-400">{tone.freq}</span>
                    </button>
                  ))}
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFeedback(null);
                      setLabSeq([]);
                    }}
                    className="flex h-11 items-center justify-center rounded-md border border-white/15 bg-[#141820] text-xs font-medium text-zinc-300 hover:text-white"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={labSeq.length < activePuzzle.expectedLength}
                    className="col-span-2 flex h-11 items-center justify-center gap-2 rounded-md border border-emerald-400/50 bg-emerald-500 text-xs font-bold tracking-wider text-zinc-950 uppercase hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Activity className="h-4 w-4" />
                    Calibrate Bio-Containment
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4">
                <div
                  className={`grid gap-2 ${
                    activePuzzle.expectedLength >= 5 ? 'grid-cols-5' : 'grid-cols-4'
                  }`}
                >
                  {Array.from({ length: activePuzzle.expectedLength }).map((_, idx) => {
                    const sym = symbolSeq[idx];
                    return (
                      <div
                        key={idx}
                        className="flex h-16 flex-col items-center justify-center rounded-md border border-amber-500/30 bg-[#05080d] text-amber-300"
                      >
                        {sym ? (
                          <>
                            <SymbolIcon id={sym} className="h-6 w-6" />
                            <span className="mt-0.5 text-[10px] uppercase">{sym}</span>
                          </>
                        ) : (
                          <span className="text-xs text-zinc-600">#{idx + 1}</span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {feedback && (
                  <div className="mt-2.5 flex items-center gap-2 rounded border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs font-medium text-red-300">
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    {feedback}
                  </div>
                )}

                <div className="mt-3.5 grid grid-cols-5 gap-2">
                  {SYMBOLS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setFeedback(null);
                        setSymbolSeq((prev) =>
                          prev.length < activePuzzle.expectedLength ? [...prev, s.id] : prev
                        );
                      }}
                      className="flex flex-col items-center justify-center gap-1 rounded-md border border-white/15 bg-[#121925] py-2.5 text-zinc-200 hover:border-amber-400/60 hover:text-amber-200 active:scale-95"
                    >
                      <SymbolIcon id={s.id} className="h-5 w-5" />
                      <span className="text-[10px] font-medium">{s.label}</span>
                    </button>
                  ))}
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFeedback(null);
                      setSymbolSeq([]);
                    }}
                    className="flex h-11 items-center justify-center rounded-md border border-white/15 bg-[#141820] text-xs font-medium text-zinc-300 hover:text-white"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={symbolSeq.length < activePuzzle.expectedLength}
                    className="col-span-2 flex h-11 items-center justify-center gap-2 rounded-md border border-amber-400/50 bg-amber-500 text-xs font-bold tracking-wider text-zinc-950 uppercase hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <KeyRound className="h-4 w-4" />
                    Engage Ancient Seal
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-amber-400 uppercase">
                  <BookOpen className="h-3.5 w-3.5" />
                  Investigation Field Notes
                </div>
                <h2 className="mt-1 font-display text-lg font-bold text-zinc-100">
                  Clues & Recovered Research
                </h2>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Terminals Solved: {puzzlesSolved}/{totalPuzzles} · Press J or Esc to close
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Clues"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-white/15 bg-[#111722] text-zinc-300 hover:border-white/30 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                onClick={() => setNotesTab('clues')}
                className={`flex min-h-[36px] items-center gap-1.5 rounded px-3 py-1.5 font-medium transition-colors ${
                  notesTab === 'clues'
                    ? 'bg-amber-400 text-zinc-950'
                    : 'border border-white/10 bg-[#0e141f] text-zinc-300 hover:text-white'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                Clues ({clues.length})
              </button>
              <button
                type="button"
                onClick={() => setNotesTab('lore')}
                className={`flex min-h-[36px] items-center gap-1.5 rounded px-3 py-1.5 font-medium transition-colors ${
                  notesTab === 'lore'
                    ? 'bg-sky-400 text-zinc-950'
                    : 'border border-white/10 bg-[#0e141f] text-zinc-300 hover:text-white'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                Lore ({loreDocuments.length}/{totalLoreDocuments})
              </button>
              <button
                type="button"
                onClick={() => setNotesTab('drawers')}
                className={`flex min-h-[36px] items-center gap-1.5 rounded px-3 py-1.5 font-medium transition-colors ${
                  notesTab === 'drawers'
                    ? 'bg-emerald-400 text-zinc-950'
                    : 'border border-white/10 bg-[#0e141f] text-zinc-300 hover:text-white'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                Drawers ({drawerDocs.length}/{totalDrawerDocs})
              </button>
              <button
                type="button"
                onClick={() => setNotesTab('cabinets')}
                className={`flex min-h-[36px] items-center gap-1.5 rounded px-3 py-1.5 font-medium transition-colors ${
                  notesTab === 'cabinets'
                    ? 'bg-teal-400 text-zinc-950'
                    : 'border border-white/10 bg-[#0e141f] text-zinc-300 hover:text-white'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                Cabinets ({cabinetDocs.length})
              </button>
            </div>

            <div className="mt-4">
              {notesTab === 'clues'
                ? renderClueList(
                    clues,
                    'No clues discovered yet. Explore Reception, Infirmary, Library, Classrooms, Lab, Basement, and Security. Beware fake decoy keycards!'
                  )
                : notesTab === 'lore'
                ? renderLoreList(loreDocuments)
                : notesTab === 'drawers'
                ? renderDrawerDocList(
                    drawerDocs,
                    'No drawer documents collected yet. Open desks, office drawers, library tables, and lab workbenches across the school.'
                  )
                : renderDrawerDocList(
                    cabinetDocs,
                    'No cabinet documents collected yet. Open storage cabinets inside classrooms, offices, labs, and infirmaries.'
                  )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
