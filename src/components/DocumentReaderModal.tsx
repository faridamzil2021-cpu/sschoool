import React, { useRef } from 'react';
import { BookOpenCheck, ScrollText, X } from 'lucide-react';
import { ReadableDocument } from '../game/types';

interface DocumentReaderModalProps {
  document: ReadableDocument;
  onTurnPage: () => void;
  onClose: () => void;
}

export const DocumentReaderModal: React.FC<DocumentReaderModalProps> = ({
  document,
  onTurnPage,
  onClose,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const arabicRef = useRef<HTMLDivElement | null>(null);
  const lastScrollSfxAt = useRef<number>(0);

  const handleScroll = () => {
    const now = performance.now();
    if (now - lastScrollSfxAt.current > 650) {
      lastScrollSfxAt.current = now;
      onTurnPage();
    }
  };

  const jumpToArabic = () => {
    onTurnPage();
    arabicRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const jumpToEnglish = () => {
    onTurnPage();
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const floorLabel = document.floor === 0 ? 'Basement (B)' : `Floor ${document.floor}`;
  const floorLabelAr =
    document.floor === 0 ? 'القبو السفلي' : `الطابق ${document.floor}`;

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#040608]/88 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={document.title}
    >
      <div
        className="relative flex max-h-full w-full max-w-2xl flex-col overflow-hidden rounded-sm border-2 border-[#463623] shadow-[0_28px_80px_rgba(0,0,0,0.92)]"
        style={{
          background:
            'linear-gradient(168deg, #eee4cc 0%, #e5d6b5 48%, #d7c39a 100%)',
          color: '#1e160e',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle Paper Crease & Aged Edge Shading */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            boxShadow: 'inset 0 0 42px rgba(72, 48, 22, 0.28)',
            backgroundImage:
              'linear-gradient(to bottom, transparent 49.6%, rgba(88,62,32,0.12) 50%, transparent 50.4%)',
          }}
        />

        {/* Top School Document Header Bar */}
        <div className="relative z-10 flex items-start justify-between gap-3 border-b border-[#5b452c]/30 bg-[#dfd0ae]/75 px-5 py-3.5 sm:px-7">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold tracking-[0.14em] text-[#5e3b1d] uppercase">
              <ScrollText className="h-3.5 w-3.5 shrink-0" />
              <span>Blackwood Academy · {document.stamp ?? 'Recovered Record'}</span>
              <span aria-hidden="true">·</span>
              <span>{floorLabel}</span>
            </div>
            <div className="mt-1 text-xs font-semibold text-[#4a3723]">
              {document.locationLabel}
              {document.dateLabel ? ` · ${document.dateLabel}` : ''}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Document"
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded border border-[#4a351e]/50 bg-[#231910] px-3.5 text-xs font-bold tracking-wider text-[#f3ead6] uppercase transition-colors hover:bg-[#3a2819]"
          >
            <X className="h-4 w-4" />
            <span>Close</span>
          </button>
        </div>

        {/* Language Jump / Reading Helper Bar */}
        <div className="relative z-10 flex items-center justify-between gap-2 border-b border-[#5b452c]/20 bg-[#e6d8b8]/60 px-5 py-2 text-xs sm:px-7">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={jumpToEnglish}
              className="min-h-[34px] rounded border border-[#4c3923]/30 bg-[#f6efe0]/80 px-2.5 py-1 text-[11px] font-bold tracking-wide text-[#2c1f12] hover:bg-[#fffaf0]"
            >
              English Original
            </button>
            <button
              type="button"
              onClick={jumpToArabic}
              dir="rtl"
              lang="ar"
              className="font-arabic-sans min-h-[34px] rounded border border-[#4c3923]/30 bg-[#f6efe0]/80 px-3 py-1 text-xs font-bold text-[#2c1f12] hover:bg-[#fffaf0]"
            >
              الترجمة العربية
            </button>
          </div>
          <span className="hidden text-[11px] font-medium text-[#5a452e] sm:inline">
            Game paused while reading · Press E or Esc to close
          </span>
        </div>

        {/* Scrollable Aged Paper Body (English Top + Arabic RTL Directly Underneath) */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="relative z-10 flex-1 overflow-y-auto px-5 py-5 sm:px-8 sm:py-6"
        >
          {/* ENGLISH SECTION */}
          <section aria-label="English Original Document">
            <div className="flex items-center justify-between gap-2">
              <span className="border border-[#5c4123]/40 bg-[#d8c49b]/55 px-2 py-0.5 text-[10px] font-bold tracking-[0.16em] text-[#4b3219] uppercase">
                English Text
              </span>
              {document.isDisturbing && (
                <span className="border border-[#7f1d1d]/55 bg-[#7f1d1d]/12 px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#7f1d1d] uppercase">
                  Disturbing Ink
                </span>
              )}
            </div>

            <h2 className="mt-2.5 font-display text-xl font-bold leading-snug text-[#1b120a] sm:text-2xl">
              {document.title}
            </h2>

            {document.author && (
              <div className="mt-1 text-xs font-semibold italic text-[#56412b]">
                Written by: {document.author}
              </div>
            )}

            <p
              className={`mt-3.5 text-[15px] leading-[1.72] font-medium whitespace-pre-line ${
                document.isDisturbing ? 'text-[#4c0d0d]' : 'text-[#23190f]'
              }`}
            >
              {document.bodyEn}
            </p>

            {document.clueHighlightEn && (
              <div className="mt-4 border-l-4 border-[#7c2d12] bg-[#d6c298]/65 px-3.5 py-2.5 text-xs font-semibold leading-relaxed text-[#3d1c0c]">
                Note: {document.clueHighlightEn}
              </div>
            )}
          </section>

          {/* Archival Divider */}
          <div className="my-6 flex items-center gap-3" aria-hidden="true">
            <div className="h-px flex-1 bg-[#5b442b]/35" />
            <BookOpenCheck className="h-4 w-4 text-[#6c4f31]" />
            <div className="h-px flex-1 bg-[#5b442b]/35" />
          </div>

          {/* ARABIC RTL SECTION */}
          <section
            ref={arabicRef}
            dir="rtl"
            lang="ar"
            aria-label="الترجمة العربية"
            className="text-right"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-arabic-sans border border-[#5c4123]/40 bg-[#d8c49b]/55 px-2.5 py-0.5 text-[11px] font-bold text-[#4b3219]">
                الترجمة العربية
              </span>
              <span className="font-arabic-sans text-xs font-semibold text-[#5a432b]">
                {floorLabelAr} · {document.locationLabelAr}
              </span>
            </div>

            <h3 className="font-arabic mt-3 text-2xl font-bold leading-relaxed text-[#181009] sm:text-[26px]">
              {document.titleAr}
            </h3>

            {document.authorAr && (
              <div className="font-arabic-sans mt-1 text-xs font-semibold text-[#56412b]">
                بقلم: {document.authorAr}
              </div>
            )}

            <p
              className={`font-arabic mt-3.5 text-[19px] leading-[2.0] whitespace-pre-line sm:text-[20px] ${
                document.isDisturbing ? 'text-[#4c0d0d]' : 'text-[#21160c]'
              }`}
            >
              {document.bodyAr}
            </p>

            {document.clueHighlightAr && (
              <div className="font-arabic-sans mt-4 border-r-4 border-[#7c2d12] bg-[#d6c298]/65 px-3.5 py-2.5 text-sm font-semibold leading-loose text-[#3d1c0c]">
                ملاحظة: {document.clueHighlightAr}
              </div>
            )}
          </section>
        </div>

        {/* Footer Close Action */}
        <div className="relative z-10 flex items-center justify-between gap-3 border-t border-[#5b452c]/30 bg-[#dfd0ae]/80 px-5 py-3 sm:px-7">
          <span className="font-arabic-sans text-xs font-semibold text-[#4a3723]" dir="rtl" lang="ar">
            اضغط على إغلاق أو مفتاح E / Esc للمتابعة
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded border border-[#4a351e]/55 bg-[#24190f] px-5 text-xs font-bold tracking-wider text-[#f5ecd8] uppercase transition-colors hover:bg-[#3d2917]"
          >
            Close Document (E / Esc)
          </button>
        </div>
      </div>
    </div>
  );
};
