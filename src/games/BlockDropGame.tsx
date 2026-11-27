import React, { useEffect, useRef, useState } from 'react';
import { GameComponentProps, GameState } from '../types/game';
import { retroAudio } from '../utils/audio';
import { readStat } from '../utils/gameConfig';

const COLS = 10;
const ROWS = 20;
const CELL = 18;
const W = COLS * CELL + 150;
const H = ROWS * CELL + 24;

type PieceKey = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';

const SHAPES: Record<PieceKey, number[][]> = {
  I: [[1, 1, 1, 1]],
  O: [
    [1, 1],
    [1, 1],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
  ],
};

const COLORS: Record<PieceKey, string> = {
  I: '#38BDF8',
  O: '#FACC15',
  T: '#A855F7',
  S: '#4ADE80',
  Z: '#F87171',
  J: '#60A5FA',
  L: '#FB923C',
};

const PIECE_KEYS: PieceKey[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

function rotateMatrix(mat: number[][]): number[][] {
  const rows = mat.length;
  const cols = mat[0].length;
  const out: number[][] = Array.from({ length: cols }, () => Array(rows).fill(0));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out[c][rows - 1 - r] = mat[r][c];
    }
  }
  return out;
}

export const BlockDropGame: React.FC<GameComponentProps> = ({
  isPaused,
  onScoreChange,
  onGameOver,
  onStateChange,
  virtualInput,
  restartSignal,
  pixelCrisp,
  gameConfig,
  onRequestSaveRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<GameState>('TITLE_MENU');
  const [lines, setLines] = useState(0);
  const [level, setLevel] = useState(() => readStat(gameConfig, 'block-drop', 'startingLevel', 1));

  const stateRef = useRef({
    phase: 'TITLE_MENU' as GameState,
    board: Array.from({ length: ROWS }, () => Array<string | null>(COLS).fill(null)),
    bag: [] as PieceKey[],
    active: { key: 'T' as PieceKey, matrix: SHAPES.T, x: 3, y: 0 },
    nextKey: 'I' as PieceKey,
    holdKey: null as PieceKey | null,
    canHold: true,
    score: 0,
    lines: 0,
    level: 1,
    baseLevel: 1,
    dropAcc: 0,
  });

  const virtualRef = useRef(virtualInput);
  virtualRef.current = virtualInput;
  const prevVirtualRef = useRef({ ...virtualInput });
  const configRef = useRef(gameConfig);
  configRef.current = gameConfig;

  const pullBag = (): PieceKey => {
    const s = stateRef.current;
    if (s.bag.length === 0) {
      const next = [...PIECE_KEYS];
      for (let i = next.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [next[i], next[j]] = [next[j], next[i]];
      }
      s.bag = next;
    }
    return s.bag.pop()!;
  };

  const collides = (board: (string | null)[][], mat: number[][], x: number, y: number) => {
    for (let r = 0; r < mat.length; r++) {
      for (let c = 0; c < mat[r].length; c++) {
        if (!mat[r][c]) continue;
        const bx = x + c;
        const by = y + r;
        if (bx < 0 || bx >= COLS || by >= ROWS) return true;
        if (by >= 0 && board[by][bx] !== null) return true;
      }
    }
    return false;
  };

  const spawnPiece = (forcedKey?: PieceKey) => {
    const s = stateRef.current;
    const key = forcedKey ?? s.nextKey;
    if (!forcedKey) {
      s.nextKey = pullBag();
    }
    const matrix = SHAPES[key].map((r) => [...r]);
    const x = Math.floor((COLS - matrix[0].length) / 2);
    const y = 0;
    s.active = { key, matrix, x, y };
    s.canHold = !forcedKey;

    if (collides(s.board, matrix, x, y)) {
      s.phase = 'GAME_OVER';
      setPhase('GAME_OVER');
      onStateChange?.('GAME_OVER');
      onGameOver(s.score);
      retroAudio.playGameOver();
    }
  };

  const startGame = () => {
    const cfg = configRef.current;
    const startLv = readStat(cfg, 'block-drop', 'startingLevel', 1);
    const s = stateRef.current;
    s.board = Array.from({ length: ROWS }, () => Array<string | null>(COLS).fill(null));
    s.bag = [];
    s.holdKey = null;
    s.canHold = true;
    s.score = 0;
    s.lines = 0;
    s.baseLevel = startLv;
    s.level = startLv;
    s.dropAcc = 0;
    s.nextKey = pullBag();
    s.phase = 'PLAYING';
    spawnPiece();
    setPhase('PLAYING');
    setLines(0);
    setLevel(startLv);
    onScoreChange(0);
    onStateChange?.('PLAYING');
    retroAudio.playStart();
  };

  useEffect(() => {
    onRequestSaveRef?.({
      getState: () => ({
        board: stateRef.current.board,
        active: stateRef.current.active,
        nextKey: stateRef.current.nextKey,
        holdKey: stateRef.current.holdKey,
        score: stateRef.current.score,
        lines: stateRef.current.lines,
        level: stateRef.current.level,
      }),
      setState: (data: unknown) => {
        const d = data as typeof stateRef.current | null;
        if (!d?.board) return;
        Object.assign(stateRef.current, d);
        stateRef.current.phase = 'PLAYING';
        setPhase('PLAYING');
        setLines(d.lines);
        setLevel(d.level);
        onScoreChange(d.score);
      },
    });
  }, [onRequestSaveRef, onScoreChange]);

  useEffect(() => {
    if (restartSignal > 0) startGame();
  }, [restartSignal]);

  const lockPiece = () => {
    const s = stateRef.current;
    const { matrix, x, y, key } = s.active;
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (matrix[r][c] && y + r >= 0 && y + r < ROWS) {
          s.board[y + r][x + c] = COLORS[key];
        }
      }
    }

    let cleared = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (s.board[r].every((cell) => cell !== null)) {
        s.board.splice(r, 1);
        s.board.unshift(Array<string | null>(COLS).fill(null));
        cleared++;
        r++;
      }
    }

    if (cleared > 0) {
      const scoreMult = readStat(configRef.current, 'block-drop', 'scoreMultiplier', 1.0);
      const pts = [0, 100, 300, 500, 800][cleared] ?? 800;
      s.score += Math.round(pts * s.level * scoreMult);
      s.lines += cleared;
      s.level = (s.baseLevel || 1) + Math.floor(s.lines / 10);
      setLines(s.lines);
      setLevel(s.level);
      onScoreChange(s.score);
      retroAudio.playLineClear();
    } else {
      retroAudio.playHit();
    }

    spawnPiece();
  };

  const move = (dx: number, dy: number): boolean => {
    const s = stateRef.current;
    if (!collides(s.board, s.active.matrix, s.active.x + dx, s.active.y + dy)) {
      s.active.x += dx;
      s.active.y += dy;
      return true;
    }
    return false;
  };

  const rotateActive = () => {
    const s = stateRef.current;
    const rotated = rotateMatrix(s.active.matrix);
    const kicks = [0, -1, 1, -2, 2];
    for (const kick of kicks) {
      if (!collides(s.board, rotated, s.active.x + kick, s.active.y)) {
        s.active.matrix = rotated;
        s.active.x += kick;
        retroAudio.playTone(420, 0.04, 'triangle', 0.14);
        return;
      }
    }
  };

  const hardDrop = () => {
    const s = stateRef.current;
    let dropped = 0;
    while (move(0, 1)) dropped++;
    s.score += dropped * 2;
    onScoreChange(s.score);
    lockPiece();
  };

  const holdActive = () => {
    const s = stateRef.current;
    if (!s.canHold) return;
    const prevHold = s.holdKey;
    s.holdKey = s.active.key;
    if (prevHold) {
      spawnPiece(prevHold);
    } else {
      spawnPiece();
    }
    s.canHold = false;
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const s = stateRef.current;
      if (s.phase !== 'PLAYING') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          startGame();
        }
        return;
      }
      if (isPaused) return;

      switch (e.code) {
        case 'ArrowLeft':
        case 'KeyA':
          e.preventDefault();
          move(-1, 0);
          break;
        case 'ArrowRight':
        case 'KeyD':
          e.preventDefault();
          move(1, 0);
          break;
        case 'ArrowDown':
        case 'KeyS':
          e.preventDefault();
          if (move(0, 1)) {
            s.score += 1;
            onScoreChange(s.score);
          }
          break;
        case 'ArrowUp':
        case 'KeyW':
        case 'KeyX':
          e.preventDefault();
          rotateActive();
          break;
        case 'Space':
          e.preventDefault();
          hardDrop();
          break;
        case 'KeyC':
        case 'KeyZ':
          e.preventDefault();
          holdActive();
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPaused]);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    const drawMiniPiece = (key: PieceKey | null, ox: number, oy: number) => {
      if (!key) return;
      const mat = SHAPES[key];
      ctx.fillStyle = COLORS[key];
      for (let r = 0; r < mat.length; r++) {
        for (let c = 0; c < mat[r].length; c++) {
          if (mat[r][c]) {
            ctx.fillRect(ox + c * 14, oy + r * 14, 13, 13);
          }
        }
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(80, now - lastTime);
      lastTime = now;
      const s = stateRef.current;

      // Edge-triggered virtual gamepad
      const v = virtualRef.current;
      const pv = prevVirtualRef.current;
      if (s.phase === 'PLAYING' && !isPaused) {
        const dropMult = readStat(configRef.current, 'block-drop', 'enemySpeed', 1.0);
        if (v.LEFT && !pv.LEFT) move(-1, 0);
        if (v.RIGHT && !pv.RIGHT) move(1, 0);
        if (v.DOWN) move(0, 1);
        if (v.UP && !pv.UP) rotateActive();
        if (v.A && !pv.A) hardDrop();
        if (v.B && !pv.B) holdActive();

        const interval = Math.max(70, Math.round(Math.max(95, 700 - (s.level - 1) * 65) / dropMult));
        s.dropAcc += dt;
        if (s.dropAcc >= interval) {
          s.dropAcc = 0;
          if (!move(0, 1)) {
            lockPiece();
          }
        }
      }
      prevVirtualRef.current = { ...v };

      // Render
      ctx.fillStyle = '#0D1017';
      ctx.fillRect(0, 0, W, H);

      const boardX = 14;
      const boardY = 12;

      // Board background & grid
      ctx.fillStyle = '#131722';
      ctx.fillRect(boardX, boardY, COLS * CELL, ROWS * CELL);
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.lineWidth = 1;
      for (let c = 1; c < COLS; c++) {
        ctx.beginPath();
        ctx.moveTo(boardX + c * CELL, boardY);
        ctx.lineTo(boardX + c * CELL, boardY + ROWS * CELL);
        ctx.stroke();
      }
      for (let r = 1; r < ROWS; r++) {
        ctx.beginPath();
        ctx.moveTo(boardX, boardY + r * CELL);
        ctx.lineTo(boardX + COLS * CELL, boardY + r * CELL);
        ctx.stroke();
      }

      // Placed blocks
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const color = s.board[r][c];
          if (color) {
            ctx.fillStyle = color;
            ctx.fillRect(boardX + c * CELL + 1, boardY + r * CELL + 1, CELL - 2, CELL - 2);
          }
        }
      }

      if (s.phase === 'PLAYING') {
        const showGhost = readStat(configRef.current, 'block-drop', 'ghostPiece', 1) >= 0.5;
        if (showGhost) {
          // Ghost piece
          let ghostY = s.active.y;
          while (!collides(s.board, s.active.matrix, s.active.x, ghostY + 1)) {
            ghostY++;
          }
          ctx.strokeStyle = 'rgba(255,255,255,0.28)';
          for (let r = 0; r < s.active.matrix.length; r++) {
            for (let c = 0; c < s.active.matrix[r].length; c++) {
              if (s.active.matrix[r][c]) {
                ctx.strokeRect(
                  boardX + (s.active.x + c) * CELL + 1.5,
                  boardY + (ghostY + r) * CELL + 1.5,
                  CELL - 3,
                  CELL - 3
                );
              }
            }
          }
        }

        // Active piece
        ctx.fillStyle = COLORS[s.active.key];
        for (let r = 0; r < s.active.matrix.length; r++) {
          for (let c = 0; c < s.active.matrix[r].length; c++) {
            if (s.active.matrix[r][c]) {
              ctx.fillRect(
                boardX + (s.active.x + c) * CELL + 1,
                boardY + (s.active.y + r) * CELL + 1,
                CELL - 2,
                CELL - 2
              );
            }
          }
        }
      }

      // Side HUD panel
      const panelX = boardX + COLS * CELL + 16;
      ctx.fillStyle = '#9CA3AF';
      ctx.font = '600 11px JetBrains Mono, monospace';
      ctx.fillText('NEXT', panelX, 28);
      ctx.fillStyle = '#161B26';
      ctx.fillRect(panelX, 36, 98, 62);
      drawMiniPiece(s.nextKey, panelX + 18, 52);

      ctx.fillStyle = '#9CA3AF';
      ctx.fillText('HOLD (C/Z)', panelX, 122);
      ctx.fillStyle = '#161B26';
      ctx.fillRect(panelX, 130, 98, 62);
      drawMiniPiece(s.holdKey, panelX + 18, 146);

      ctx.fillStyle = '#9CA3AF';
      ctx.fillText('LINES', panelX, 224);
      ctx.fillStyle = '#F4F4F0';
      ctx.font = '700 18px JetBrains Mono, monospace';
      ctx.fillText(String(s.lines), panelX, 246);

      ctx.fillStyle = '#9CA3AF';
      ctx.font = '600 11px JetBrains Mono, monospace';
      ctx.fillText('LEVEL', panelX, 282);
      ctx.fillStyle = '#F59E0B';
      ctx.font = '700 18px JetBrains Mono, monospace';
      ctx.fillText(String(s.level), panelX, 304);

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPaused, onGameOver, onScoreChange, onStateChange]);

  return (
    <div className="relative flex flex-col items-center justify-center w-full gap-2">
      <div className="flex items-center justify-between w-full max-w-[460px] text-xs text-zinc-400 px-1 font-mono-num">
        <span>LEVEL {level}</span>
        <span>LINES: {lines}</span>
      </div>

      <div className="relative w-full max-w-[460px] aspect-[330/384] bg-[#0D1017] rounded-lg overflow-hidden border border-white/10">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className={`w-full h-full object-contain ${pixelCrisp ? 'pixelated' : ''}`}
        />

        {phase === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-6 text-center gap-4">
            <h3 className="text-2xl font-bold text-white">블록 드롭 89</h3>
            <p className="text-sm text-zinc-300 max-w-xs">
              떨어지는 테트로미노를 회전하고 줄을 맞춰 지우세요. Space 키로 즉시 낙하, C/Z 키로 블록을 보관할 수 있습니다.
            </p>
            <button
              type="button"
              onClick={startGame}
              className="px-6 py-2.5 text-sm font-semibold bg-[#E53935] hover:bg-[#D32F2F] text-white rounded-lg transition-colors cursor-pointer"
            >
              게임 시작
            </button>
          </div>
        )}

        {phase === 'GAME_OVER' && (
          <div className="absolute inset-0 bg-black/85 flex flex-col items-center justify-center p-6 text-center gap-4">
            <h3 className="text-2xl font-bold text-white">게임 오버</h3>
            <p className="text-sm text-zinc-300 font-mono-num">
              최종 점수: {stateRef.current.score.toLocaleString()}점 · {lines}줄 클리어
            </p>
            <button
              type="button"
              onClick={startGame}
              className="px-6 py-2.5 text-sm font-semibold bg-[#E53935] hover:bg-[#D32F2F] text-white rounded-lg transition-colors cursor-pointer"
            >
              다시하기
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
