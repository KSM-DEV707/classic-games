import React, { useCallback, useEffect, useState } from 'react';
import { Flag, RotateCcw } from 'lucide-react';
import { GameComponentProps } from '../types/game';
import { retroAudio } from '../utils/audio';
import { readStat } from '../utils/gameConfig';

interface Cell {
  mine: boolean;
  revealed: boolean;
  flagged: boolean;
  adj: number;
}

const NUM_COLORS: Record<number, string> = {
  1: 'text-sky-400',
  2: 'text-emerald-400',
  3: 'text-red-400',
  4: 'text-indigo-400',
  5: 'text-amber-400',
  6: 'text-cyan-400',
  7: 'text-zinc-200',
  8: 'text-zinc-400',
};

const GRID_COLS_CLASS: Record<number, string> = {
  8: 'grid-cols-8',
  9: 'grid-cols-9',
  10: 'grid-cols-10',
  11: 'grid-cols-11',
  12: 'grid-cols-12',
  13: 'grid-cols-13',
  14: 'grid-cols-14',
};

export const MinesweeperGame: React.FC<GameComponentProps> = ({
  onScoreChange,
  onGameOver,
  restartSignal,
  gameConfig,
}) => {
  const size = Math.max(8, Math.min(14, Math.round(readStat(gameConfig, 'minesweeper', 'boardSize', 10))));
  const rawMines = Math.round(readStat(gameConfig, 'minesweeper', 'mineCount', 14));
  const mineTotal = Math.max(5, Math.min(size * size - 9, rawMines));
  const scoreMult = readStat(gameConfig, 'minesweeper', 'scoreMultiplier', 1.0);
  const [board, setBoard] = useState<Cell[][]>([]);
  const [started, setStarted] = useState(false);
  const [status, setStatus] = useState<'ready' | 'playing' | 'won' | 'lost'>('ready');
  const [flagMode, setFlagMode] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const createEmpty = useCallback((): Cell[][] => {
    return Array.from({ length: size }, () =>
      Array.from({ length: size }, () => ({
        mine: false,
        revealed: false,
        flagged: false,
        adj: 0,
      }))
    );
  }, [size]);

  const resetBoard = useCallback(() => {
    setBoard(createEmpty());
    setStarted(false);
    setStatus('ready');
    setElapsed(0);
    onScoreChange(0);
  }, [createEmpty, onScoreChange]);

  useEffect(() => {
    resetBoard();
  }, [resetBoard, restartSignal]);

  useEffect(() => {
    if (status !== 'playing') return;
    const id = window.setInterval(() => setElapsed((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [status]);

  const plantMines = (grid: Cell[][], safeR: number, safeC: number) => {
    let placed = 0;
    while (placed < mineTotal) {
      const r = Math.floor(Math.random() * size);
      const c = Math.floor(Math.random() * size);
      if (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1) continue;
      if (!grid[r][c].mine) {
        grid[r][c].mine = true;
        placed++;
      }
    }
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r][c].mine) continue;
        let count = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < size && nc >= 0 && nc < size && grid[nr][nc].mine) {
              count++;
            }
          }
        }
        grid[r][c].adj = count;
      }
    }
  };

  const revealCell = (r: number, c: number) => {
    if (status === 'won' || status === 'lost') return;
    const next = board.map((row) => row.map((cell) => ({ ...cell })));
    if (next[r][c].revealed) return;

    if (flagMode) {
      next[r][c].flagged = !next[r][c].flagged;
      setBoard(next);
      retroAudio.playTone(320, 0.04, 'triangle', 0.14);
      return;
    }

    if (next[r][c].flagged) return;

    if (!started) {
      plantMines(next, r, c);
      setStarted(true);
      setStatus('playing');
      retroAudio.playStart();
    }

    if (next[r][c].mine) {
      for (let rr = 0; rr < size; rr++) {
        for (let cc = 0; cc < size; cc++) {
          if (next[rr][cc].mine) next[rr][cc].revealed = true;
        }
      }
      setBoard(next);
      setStatus('lost');
      retroAudio.playExplosion();
      onGameOver(0);
      return;
    }

    const queue: Array<[number, number]> = [[r, c]];
    while (queue.length > 0) {
      const [cr, cc] = queue.shift()!;
      if (next[cr][cc].revealed || next[cr][cc].flagged) continue;
      next[cr][cc].revealed = true;
      if (next[cr][cc].adj === 0) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = cr + dr;
            const nc = cc + dc;
            if (nr >= 0 && nr < size && nc >= 0 && nc < size && !next[nr][nc].revealed) {
              queue.push([nr, nc]);
            }
          }
        }
      }
    }

    let revealedSafe = 0;
    for (let rr = 0; rr < size; rr++) {
      for (let cc = 0; cc < size; cc++) {
        if (next[rr][cc].revealed && !next[rr][cc].mine) revealedSafe++;
      }
    }

    const score = Math.round(revealedSafe * 15 * scoreMult);
    onScoreChange(score);
    retroAudio.playTone(540, 0.03, 'triangle', 0.12);

    if (revealedSafe === size * size - mineTotal) {
      const bonus = Math.round(Math.max(100, 1000 - elapsed * 10) * scoreMult);
      const total = score + bonus;
      setStatus('won');
      onScoreChange(total);
      onGameOver(total);
      retroAudio.playPowerUp();
    }

    setBoard(next);
  };

  const toggleFlagRightClick = (e: React.MouseEvent, r: number, c: number) => {
    e.preventDefault();
    if (status === 'won' || status === 'lost') return;
    if (board[r]?.[c]?.revealed) return;
    const next = board.map((row) => row.map((cell) => ({ ...cell })));
    next[r][c].flagged = !next[r][c].flagged;
    setBoard(next);
    retroAudio.playTone(320, 0.04, 'triangle', 0.14);
  };

  const flagsUsed = board.flat().filter((c) => c.flagged).length;

  return (
    <div className="flex flex-col items-center justify-center w-full gap-3">
      <div className="flex items-center justify-between w-full max-w-[380px] px-3 py-2 bg-[#161A22] border border-white/10 rounded-lg text-xs font-mono-num">
        <span className="text-red-400">남은 지뢰: {Math.max(0, mineTotal - flagsUsed)}</span>
        <button
          type="button"
          onClick={() => setFlagMode((f) => !f)}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs cursor-pointer transition-colors ${
            flagMode ? 'bg-amber-500 text-black font-semibold' : 'bg-white/5 text-zinc-300 hover:bg-white/10'
          }`}
        >
          <Flag className="w-3 h-3" />
          <span>깃발 모드: {flagMode ? '켜짐' : '꺼짐'}</span>
        </button>
        <span className="text-zinc-300">{elapsed}초</span>
      </div>

      <div className={`grid ${GRID_COLS_CLASS[size] ?? 'grid-cols-10'} gap-1 p-2.5 bg-[#161A22] border border-white/10 rounded-lg`}>
        {board.map((row, r) =>
          row.map((cell, c) => (
            <button
              key={`${r}-${c}`}
              type="button"
              onClick={() => revealCell(r, c)}
              onContextMenu={(e) => toggleFlagRightClick(e, r, c)}
              className={`${
                size >= 12 ? 'w-7 h-7 sm:w-8 sm:h-8 text-xs' : 'w-8 h-8 sm:w-9 sm:h-9 text-sm'
              } rounded flex items-center justify-center font-bold font-mono-num transition-colors cursor-pointer select-none ${
                cell.revealed
                  ? cell.mine
                    ? 'bg-red-600/80 text-white'
                    : 'bg-[#0E1117] text-zinc-200 border border-white/5'
                  : 'bg-[#2A303D] hover:bg-[#343B4B] border border-white/15 text-amber-400'
              }`}
            >
              {cell.revealed ? (
                cell.mine ? (
                  '●'
                ) : cell.adj > 0 ? (
                  <span className={NUM_COLORS[cell.adj]}>{cell.adj}</span>
                ) : (
                  ''
                )
              ) : cell.flagged ? (
                '⚑'
              ) : (
                ''
              )}
            </button>
          ))
        )}
      </div>

      {(status === 'won' || status === 'lost') && (
        <div className="flex items-center gap-3 text-sm">
          <span className={status === 'won' ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>
            {status === 'won' ? '모든 지뢰를 완벽하게 찾았습니다!' : '지뢰가 폭발했습니다.'}
          </span>
          <button
            type="button"
            onClick={resetBoard}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#E53935] text-white rounded cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>새 판 시작</span>
          </button>
        </div>
      )}

      <p className="text-xs text-zinc-400">
        좌클릭으로 칸을 열고, 우클릭(또는 깃발 모드)으로 지뢰 위치를 표시하세요.
      </p>
    </div>
  );
};
