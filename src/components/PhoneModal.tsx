import React from 'react';
import { PhoneIncoming, Smartphone, X } from 'lucide-react';
import { PhoneMessageEntry } from '../game/types';

interface PhoneModalProps {
  messages: PhoneMessageEntry[];
  ringing: boolean;
  onClose: () => void;
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const PhoneModal: React.FC<PhoneModalProps> = ({ messages, ringing, onClose }) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#040608]/84 p-4">
      <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-white/15 bg-[#090d14] text-zinc-100 shadow-2xl">
        {/* Handset Top Speaker & Status Bar */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#0d121c] px-4 py-3">
          <div className="flex items-center gap-2">
            {ringing ? (
              <PhoneIncoming className="h-4 w-4 text-red-400" />
            ) : (
              <Smartphone className="h-4 w-4 text-sky-400" />
            )}
            <div>
              <h2 className="text-xs font-bold tracking-wider text-zinc-100 uppercase">
                {ringing ? 'Incoming Call · No Caller ID' : 'Recovered Mobile'}
              </h2>
              <p className="font-mono-num text-[10px] text-zinc-400">
                NO SERVICE · {messages.length} LOGGED
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Phone"
            className="flex h-8 w-8 items-center justify-center rounded border border-white/10 bg-[#121824] text-zinc-300 transition-colors hover:border-white/25 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Message Thread */}
        <div className="max-h-80 space-y-2.5 overflow-y-auto p-4">
          {messages.length === 0 ? (
            <div className="rounded-lg border border-white/10 bg-[#0d121a] p-4 text-center text-xs text-zinc-400">
              No messages stored on handset yet.
            </div>
          ) : (
            messages.map((msg) => {
              const toneBorder =
                msg.kind === 'threat' || msg.kind === 'warning'
                  ? 'border-red-500/35 bg-[#160b0f]'
                  : msg.kind === 'predictive'
                  ? 'border-amber-500/35 bg-[#151009]'
                  : 'border-sky-500/30 bg-[#0b131d]';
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

        <div className="border-t border-white/10 bg-[#0b1018] px-4 py-2.5 text-center text-[11px] text-zinc-400">
          Press P, T, or Esc to put phone away
        </div>
      </div>
    </div>
  );
};
