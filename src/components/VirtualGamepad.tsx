import React from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { VirtualButton } from '../types/game';

interface VirtualGamepadProps {
  pressed: Record<VirtualButton, boolean>;
  onButtonChange: (btn: VirtualButton, isDown: boolean) => void;
}

export const VirtualGamepad: React.FC<VirtualGamepadProps> = ({ pressed, onButtonChange }) => {
  const bindBtn = (btn: VirtualButton) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      onButtonChange(btn, true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      onButtonChange(btn, false);
    },
    onPointerLeave: () => onButtonChange(btn, false),
    onPointerCancel: () => onButtonChange(btn, false),
  });

  const dpadClass = (btn: VirtualButton) =>
    `w-12 h-12 rounded-lg flex items-center justify-center border transition-transform select-none touch-none cursor-pointer ${
      pressed[btn]
        ? 'bg-[#E53935] border-[#E53935] text-white scale-95'
        : 'bg-[#1F2430] border-white/15 text-zinc-200 hover:bg-[#2A303F]'
    }`;

  return (
    <div className="flex flex-wrap items-center justify-between gap-6 w-full px-4 py-3 bg-[#14171F] border border-white/10 rounded-xl select-none">
      {/* D-Pad */}
      <div className="grid grid-cols-3 gap-1.5 w-[156px]">
        <div />
        <button type="button" aria-label="위" className={dpadClass('UP')} {...bindBtn('UP')}>
          <ArrowUp className="w-5 h-5" />
        </button>
        <div />
        <button type="button" aria-label="왼쪽" className={dpadClass('LEFT')} {...bindBtn('LEFT')}>
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="w-12 h-12 rounded-lg bg-[#161922] border border-white/5" />
        <button type="button" aria-label="오른쪽" className={dpadClass('RIGHT')} {...bindBtn('RIGHT')}>
          <ArrowRight className="w-5 h-5" />
        </button>
        <div />
        <button type="button" aria-label="아래" className={dpadClass('DOWN')} {...bindBtn('DOWN')}>
          <ArrowDown className="w-5 h-5" />
        </button>
        <div />
      </div>

      {/* Select / Start */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          {...bindBtn('SELECT')}
          className={`px-3.5 py-2 text-xs font-mono-num font-semibold rounded-md border cursor-pointer touch-none ${
            pressed.SELECT
              ? 'bg-zinc-300 text-black border-zinc-300'
              : 'bg-[#1F2430] text-zinc-300 border-white/15 hover:bg-[#2A303F]'
          }`}
        >
          SELECT
        </button>
        <button
          type="button"
          {...bindBtn('START')}
          className={`px-3.5 py-2 text-xs font-mono-num font-semibold rounded-md border cursor-pointer touch-none ${
            pressed.START
              ? 'bg-zinc-300 text-black border-zinc-300'
              : 'bg-[#1F2430] text-zinc-300 border-white/15 hover:bg-[#2A303F]'
          }`}
        >
          START
        </button>
      </div>

      {/* Action B / A */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          {...bindBtn('B')}
          className={`w-14 h-14 rounded-full font-display font-bold text-base border transition-transform cursor-pointer touch-none ${
            pressed.B
              ? 'bg-amber-500 border-amber-400 text-black scale-95'
              : 'bg-[#252A36] border-white/20 text-zinc-100 hover:bg-[#313847]'
          }`}
        >
          B
        </button>
        <button
          type="button"
          {...bindBtn('A')}
          className={`w-14 h-14 rounded-full font-display font-bold text-base border transition-transform cursor-pointer touch-none -translate-y-2 ${
            pressed.A
              ? 'bg-[#EF4444] border-[#F87171] text-white scale-95'
              : 'bg-[#E53935] border-[#F87171]/40 text-white hover:bg-[#D32F2F]'
          }`}
        >
          A
        </button>
      </div>
    </div>
  );
};
