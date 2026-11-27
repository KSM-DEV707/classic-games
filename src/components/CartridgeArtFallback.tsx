import React from 'react';
import { GameEntry } from '../types/game';

interface CartridgeArtFallbackProps {
  game: GameEntry;
}

export const CartridgeArtFallback: React.FC<CartridgeArtFallbackProps> = ({ game }) => {
  const renderArtwork = () => {
    switch (game.id) {
      case 'nes-emulator':
        return (
          <svg viewBox="0 0 320 240" className="w-full h-full" aria-hidden="true">
            <rect width="320" height="240" fill="#14171F" />
            <rect x="64" y="28" width="192" height="184" rx="8" fill="#272B36" stroke="#3F4554" strokeWidth="2" />
            <rect x="76" y="42" width="38" height="156" fill="#1B1E26" />
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <rect key={i} x="76" y={52 + i * 18} width="38" height="6" fill="#12141A" />
            ))}
            <rect x="128" y="44" width="110" height="132" rx="4" fill="#181B24" stroke="#E53935" strokeWidth="2" />
            <rect x="142" y="64" width="82" height="10" rx="2" fill="#E53935" />
            <rect x="142" y="84" width="54" height="6" rx="2" fill="#9CA3AF" />
            <rect x="142" y="108" width="82" height="44" rx="2" fill="#0E1015" />
            <rect x="164" y="122" width="12" height="12" fill="#38BDF8" />
            <rect x="188" y="126" width="18" height="6" fill="#F59E0B" />
          </svg>
        );
      case 'brick-breaker':
        return (
          <svg viewBox="0 0 320 240" className="w-full h-full" aria-hidden="true">
            <rect width="320" height="240" fill="#11151E" />
            {[0, 1, 2, 3].map((row) =>
              [0, 1, 2, 3, 4, 5].map((col) => {
                const colors = ['#E53935', '#F59E0B', '#22C55E', '#38BDF8'];
                if (row === 2 && col === 4) return null;
                return (
                  <rect
                    key={`${row}-${col}`}
                    x={36 + col * 42}
                    y={38 + row * 20}
                    width="36"
                    height="13"
                    rx="2"
                    fill={colors[row]}
                  />
                );
              })
            )}
            <circle cx="192" cy="144" r="7" fill="#FACC15" />
            <rect x="122" y="194" width="84" height="12" rx="6" fill="#E53935" />
            <rect x="134" y="194" width="60" height="4" rx="2" fill="#F4F4F0" />
          </svg>
        );
      case 'snake-dx':
        return (
          <svg viewBox="0 0 320 240" className="w-full h-full" aria-hidden="true">
            <rect width="320" height="240" fill="#18241C" />
            <rect x="28" y="24" width="264" height="192" rx="6" fill="#121C15" stroke="#4D7C0F" strokeWidth="2" />
            {[
              [90, 120],
              [110, 120],
              [130, 120],
              [150, 120],
              [150, 100],
              [150, 80],
              [170, 80],
              [190, 80],
            ].map(([x, y], idx) => (
              <rect
                key={idx}
                x={x}
                y={y}
                width="18"
                height="18"
                rx="2"
                fill={idx === 7 ? '#BEF264' : '#84CC16'}
              />
            ))}
            <rect x="234" y="142" width="16" height="16" rx="2" fill="#F59E0B" />
          </svg>
        );
      case 'chip8-collection':
        return (
          <svg viewBox="0 0 320 240" className="w-full h-full" aria-hidden="true">
            <rect width="320" height="240" fill="#101216" />
            <rect x="32" y="34" width="256" height="128" rx="6" fill="#090B0E" stroke="#3F3F46" strokeWidth="2" />
            <rect x="52" y="68" width="8" height="42" fill="#F59E0B" />
            <rect x="260" y="92" width="8" height="42" fill="#F59E0B" />
            <rect x="156" y="42" width="4" height="112" fill="#F59E0B" opacity="0.25" />
            <rect x="176" y="88" width="8" height="8" fill="#F59E0B" />
            <rect x="76" y="182" width="168" height="24" rx="4" fill="#1C1F26" />
            <rect x="90" y="190" width="28" height="8" rx="2" fill="#F59E0B" />
            <rect x="130" y="190" width="52" height="8" rx="2" fill="#52525B" />
          </svg>
        );
      default:
        return (
          <svg viewBox="0 0 320 240" className="w-full h-full" aria-hidden="true">
            <rect width="320" height="240" fill="#141821" />
            <g transform="translate(76, 36)">
              {[0, 1, 2, 3].map((r) =>
                [0, 1, 2, 3].map((c) => {
                  const revealed = !(r === 0 && c === 3) && !(r === 2 && c === 1);
                  const isMine = r === 1 && c === 2;
                  return (
                    <g key={`${r}-${c}`} transform={`translate(${c * 42}, ${r * 42})`}>
                      <rect
                        width="38"
                        height="38"
                        rx="4"
                        fill={revealed ? (isMine ? '#E53935' : '#0E1117') : '#2A303D'}
                        stroke="#3F4756"
                        strokeWidth="1.5"
                      />
                      {revealed && !isMine && (r + c) % 2 === 1 && (
                        <text
                          x="19"
                          y="25"
                          textAnchor="middle"
                          fill="#38BDF8"
                          fontSize="18"
                          fontFamily="JetBrains Mono, monospace"
                          fontWeight="700"
                        >
                          {(r + c) % 3 + 1}
                        </text>
                      )}
                      {!revealed && (
                        <text x="19" y="25" textAnchor="middle" fill="#F59E0B" fontSize="16">
                          ⚑
                        </text>
                      )}
                    </g>
                  );
                })
              )}
            </g>
          </svg>
        );
    }
  };

  return <div className="w-full h-full bg-[#141821]">{renderArtwork()}</div>;
};
