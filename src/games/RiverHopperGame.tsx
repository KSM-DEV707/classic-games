import React, { useEffect, useRef, useState } from 'react';
import { GameComponentProps, GameState } from '../types/game';
import { retroAudio } from '../utils/audio';
import { readStat } from '../utils/gameConfig';

const COLS = 13;
const ROWS = 13;
const CELL = 32;
const W = COLS * CELL;
const H = ROWS * CELL;

interface LaneObject {
  x: number;
  w: number;
  color: string;
}

interface Lane {
  row: number;
  type: 'log' | 'car';
  speed: number;
  items: LaneObject[];
}

export const RiverHopperGame: React.FC<GameComponentProps> = ({
  isPaused,
  onScoreChange,
  onGameOver,
  onStateChange,
  virtualInput,
  restartSignal,
  pixelCrisp,
  gameConfig,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<GameState>('TITLE_MENU');
  const [lives, setLives] = useState(() => readStat(gameConfig, 'river-hopper', 'startingLives', 3));
  const [stage, setStage] = useState(1);

  const virtualRef = useRef(virtualInput);
  virtualRef.current = virtualInput;
  const prevVirtualRef = useRef({ ...virtualInput });
  const configRef = useRef(gameConfig);
  configRef.current = gameConfig;

  const stateRef = useRef({
    phase: 'TITLE_MENU' as GameState,
    frogX: 6 * CELL,
    frogRow: 12,
    lives: 3,
    stage: 1,
    score: 0,
    maxRowReached: 12,
    homes: [false, false, false, false, false],
    lanes: [] as Lane[],
  });

  const buildLanes = (stageNum: number) => {
    const mult = 1 + (stageNum - 1) * 0.16;
    stateRef.current.lanes = [
      {
        row: 1,
        type: 'log',
        speed: 1.15 * mult,
        items: [
          { x: 20, w: 96, color: '#92400E' },
          { x: 200, w: 96, color: '#92400E' },
        ],
      },
      {
        row: 2,
        type: 'log',
        speed: -1.45 * mult,
        items: [
          { x: 0, w: 72, color: '#B45309' },
          { x: 145, w: 72, color: '#B45309' },
          { x: 290, w: 72, color: '#B45309' },
        ],
      },
      {
        row: 3,
        type: 'log',
        speed: 1.65 * mult,
        items: [
          { x: 40, w: 128, color: '#78350F' },
          { x: 240, w: 112, color: '#78350F' },
        ],
      },
      {
        row: 4,
        type: 'log',
        speed: -1.1 * mult,
        items: [
          { x: 10, w: 80, color: '#92400E' },
          { x: 150, w: 80, color: '#92400E' },
          { x: 290, w: 80, color: '#92400E' },
        ],
      },
      {
        row: 5,
        type: 'log',
        speed: 1.3 * mult,
        items: [
          { x: 60, w: 96, color: '#B45309' },
          { x: 250, w: 96, color: '#B45309' },
        ],
      },
      {
        row: 7,
        type: 'car',
        speed: -1.75 * mult,
        items: [
          { x: 40, w: 54, color: '#EF4444' },
          { x: 220, w: 54, color: '#EF4444' },
        ],
      },
      {
        row: 8,
        type: 'car',
        speed: 1.45 * mult,
        items: [
          { x: 10, w: 40, color: '#FACC15' },
          { x: 150, w: 40, color: '#FACC15' },
          { x: 290, w: 40, color: '#FACC15' },
        ],
      },
      {
        row: 9,
        type: 'car',
        speed: -2.0 * mult,
        items: [
          { x: 80, w: 68, color: '#38BDF8' },
          { x: 280, w: 68, color: '#38BDF8' },
        ],
      },
      {
        row: 10,
        type: 'car',
        speed: 1.25 * mult,
        items: [
          { x: 20, w: 42, color: '#A855F7' },
          { x: 170, w: 42, color: '#A855F7' },
          { x: 310, w: 42, color: '#A855F7' },
        ],
      },
      {
        row: 11,
        type: 'car',
        speed: -1.35 * mult,
        items: [
          { x: 0, w: 44, color: '#FB923C' },
          { x: 190, w: 44, color: '#FB923C' },
        ],
      },
    ];
  };

  const resetFrog = () => {
    const s = stateRef.current;
    s.frogX = 6 * CELL;
    s.frogRow = 12;
    s.maxRowReached = 12;
  };

  const startGame = () => {
    const initLives = readStat(configRef.current, 'river-hopper', 'startingLives', 3);
    const s = stateRef.current;
    s.score = 0;
    s.lives = initLives;
    s.stage = 1;
    s.homes = [false, false, false, false, false];
    s.phase = 'PLAYING';
    buildLanes(1);
    resetFrog();
    setLives(initLives);
    setStage(1);
    setPhase('PLAYING');
    onScoreChange(0);
    onStateChange?.('PLAYING');
    retroAudio.playStart();
  };

  useEffect(() => {
    if (restartSignal > 0) startGame();
  }, [restartSignal]);

  const hop = (dx: number, dr: number) => {
    const s = stateRef.current;
    if (s.phase !== 'PLAYING' || isPaused) return;
    const nx = Math.max(0, Math.min(W - CELL, s.frogX + dx * CELL));
    const nr = Math.max(0, Math.min(ROWS - 1, s.frogRow + dr));
    s.frogX = nx;
    s.frogRow = nr;
    retroAudio.playJump();

    const scoreMult = readStat(configRef.current, 'river-hopper', 'scoreMultiplier', 1.0);
    if (nr < s.maxRowReached) {
      s.maxRowReached = nr;
      s.score += Math.round(10 * scoreMult);
      onScoreChange(s.score);
    }

    // Check reaching home row 0
    if (nr === 0) {
      const homeCenters = [1, 3, 6, 9, 11];
      const col = Math.round(s.frogX / CELL);
      const homeIdx = homeCenters.findIndex((hc) => Math.abs(hc - col) <= 0);
      if (homeIdx !== -1 && !s.homes[homeIdx]) {
        s.homes[homeIdx] = true;
        s.score += Math.round(100 * scoreMult);
        onScoreChange(s.score);
        retroAudio.playPowerUp();
        resetFrog();
        if (s.homes.every(Boolean)) {
          s.stage += 1;
          s.score += Math.round(300 * scoreMult);
          s.homes = [false, false, false, false, false];
          setStage(s.stage);
          buildLanes(s.stage);
          onScoreChange(s.score);
        }
      } else {
        // Missed lily pad
        s.lives--;
        setLives(s.lives);
        retroAudio.playExplosion();
        if (s.lives <= 0) {
          s.phase = 'GAME_OVER';
          setPhase('GAME_OVER');
          onStateChange?.('GAME_OVER');
          onGameOver(s.score);
          retroAudio.playGameOver();
        } else {
          resetFrog();
        }
      }
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current.phase !== 'PLAYING') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          startGame();
        }
        return;
      }
      switch (e.code) {
        case 'ArrowUp':
        case 'KeyW':
          e.preventDefault();
          hop(0, -1);
          break;
        case 'ArrowDown':
        case 'KeyS':
          e.preventDefault();
          hop(0, 1);
          break;
        case 'ArrowLeft':
        case 'KeyA':
          e.preventDefault();
          hop(-1, 0);
          break;
        case 'ArrowRight':
        case 'KeyD':
          e.preventDefault();
          hop(1, 0);
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPaused]);

  useEffect(() => {
    let rafId = 0;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    const killFrog = () => {
      const s = stateRef.current;
      s.lives--;
      setLives(s.lives);
      retroAudio.playExplosion();
      if (s.lives <= 0) {
        s.phase = 'GAME_OVER';
        setPhase('GAME_OVER');
        onStateChange?.('GAME_OVER');
        onGameOver(s.score);
        retroAudio.playGameOver();
      } else {
        resetFrog();
      }
    };

    const loop = () => {
      const s = stateRef.current;
      const v = virtualRef.current;
      const pv = prevVirtualRef.current;

      if (s.phase === 'PLAYING' && !isPaused) {
        if (v.UP && !pv.UP) hop(0, -1);
        if (v.DOWN && !pv.DOWN) hop(0, 1);
        if (v.LEFT && !pv.LEFT) hop(-1, 0);
        if (v.RIGHT && !pv.RIGHT) hop(1, 0);

        const enemySpeed = readStat(configRef.current, 'river-hopper', 'enemySpeed', 1.0);
        for (const lane of s.lanes) {
          const vStep = lane.speed * enemySpeed;
          for (const item of lane.items) {
            item.x += vStep;
            if (vStep > 0 && item.x > W + 20) item.x = -item.w - 10;
            if (vStep < 0 && item.x + item.w < -20) item.x = W + 10;
          }
        }

        // Check active lane interaction
        const currentLane = s.lanes.find((l) => l.row === s.frogRow);
        if (currentLane) {
          const fLeft = s.frogX + 6;
          const fRight = s.frogX + CELL - 6;
          const hit = currentLane.items.find(
            (item) => fRight > item.x && fLeft < item.x + item.w
          );
          if (currentLane.type === 'car') {
            if (hit) killFrog();
          } else {
            if (hit) {
              s.frogX += currentLane.speed * enemySpeed;
              if (s.frogX < -8 || s.frogX > W - CELL + 8) {
                killFrog();
              }
            } else {
              killFrog();
            }
          }
        }
      }
      prevVirtualRef.current = { ...v };

      // Render rows
      // Row 0: Home bank
      ctx.fillStyle = '#064E3B';
      ctx.fillRect(0, 0, W, CELL);
      const homeCols = [1, 3, 6, 9, 11];
      homeCols.forEach((hc, idx) => {
        ctx.fillStyle = s.homes[idx] ? '#22C55E' : '#0EA5E9';
        ctx.fillRect(hc * CELL + 2, 2, CELL - 4, CELL - 4);
        if (s.homes[idx]) {
          ctx.fillStyle = '#DCFCE7';
          ctx.fillRect(hc * CELL + 10, 10, 12, 12);
        }
      });

      // Rows 1..5: River
      ctx.fillStyle = '#0369A1';
      ctx.fillRect(0, CELL, W, CELL * 5);

      // Row 6: Safe median
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, 6 * CELL, W, CELL);

      // Rows 7..11: Highway
      ctx.fillStyle = '#18181B';
      ctx.fillRect(0, 7 * CELL, W, CELL * 5);
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.setLineDash([12, 12]);
      for (let r = 8; r <= 11; r++) {
        ctx.beginPath();
        ctx.moveTo(0, r * CELL);
        ctx.lineTo(W, r * CELL);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Row 12: Start bank
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(0, 12 * CELL, W, CELL);

      // Draw logs & cars
      for (const lane of s.lanes) {
        const py = lane.row * CELL + 4;
        for (const item of lane.items) {
          ctx.fillStyle = item.color;
          ctx.fillRect(item.x, py, item.w, CELL - 8);
          if (lane.type === 'car') {
            ctx.fillStyle = '#0F172A';
            ctx.fillRect(item.x + 8, py + 4, item.w - 16, CELL - 16);
          }
        }
      }

      // Draw frog
      const fx = s.frogX;
      const fy = s.frogRow * CELL;
      ctx.fillStyle = '#4ADE80';
      ctx.fillRect(fx + 6, fy + 6, CELL - 12, CELL - 12);
      ctx.fillRect(fx + 3, fy + 8, 5, 6);
      ctx.fillRect(fx + CELL - 8, fy + 8, 5, 6);
      ctx.fillRect(fx + 3, fy + CELL - 12, 5, 6);
      ctx.fillRect(fx + CELL - 8, fy + CELL - 12, 5, 6);
      ctx.fillStyle = '#052E16';
      ctx.fillRect(fx + 9, fy + 8, 3, 3);
      ctx.fillRect(fx + CELL - 12, fy + 8, 3, 3);

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isPaused, onGameOver, onScoreChange, onStateChange]);

  return (
    <div className="relative flex flex-col items-center justify-center w-full gap-2">
      <div className="flex items-center justify-between w-full max-w-[440px] text-xs text-zinc-400 px-1 font-mono-num">
        <span>STAGE {stage}</span>
        <span>LIVES: {'🐸 '.repeat(Math.max(0, lives)).trim() || '0'}</span>
      </div>

      <div className="relative w-full max-w-[440px] aspect-square bg-[#090B0F] rounded-lg overflow-hidden border border-white/10">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className={`w-full h-full object-contain ${pixelCrisp ? 'pixelated' : ''}`}
        />

        {phase === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-6 text-center gap-4">
            <h3 className="text-2xl font-bold text-white">리버 호퍼 81</h3>
            <p className="text-sm text-zinc-300 max-w-xs">
              바쁜 고속도로 차량을 피하고 흐르는 강물 위 통나무를 밟아 5개의 연꽃 둥지에 모두 도착하세요.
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
              최종 점수: {stateRef.current.score.toLocaleString()}점 · 스테이지 {stage}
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
