import React, { useEffect, useRef, useState } from 'react';
import { GameComponentProps, GameState } from '../types/game';
import { retroAudio } from '../utils/audio';
import { readStat } from '../utils/gameConfig';

const COLS = 10;
const ROWS = 13;
const R = 16;
const W = COLS * R * 2 + 16; // 336
const H = 440;

const BUBBLE_PALETTE = ['#EF4444', '#38BDF8', '#22C55E', '#FACC15', '#A855F7', '#FB923C'];

export const BubbleShooterGame: React.FC<GameComponentProps> = ({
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
  const [shotsCount, setShotsCount] = useState(0);

  const keysRef = useRef<Record<string, boolean>>({});
  const virtualRef = useRef(virtualInput);
  virtualRef.current = virtualInput;
  const prevVirtualARef = useRef(false);
  const configRef = useRef(gameConfig);
  configRef.current = gameConfig;

  const stateRef = useRef({
    phase: 'TITLE_MENU' as GameState,
    grid: Array.from({ length: ROWS }, () => Array<number>(COLS).fill(-1)),
    angle: -Math.PI / 2,
    currColor: 0,
    nextColor: 1,
    flying: null as { x: number; y: number; vx: number; vy: number; color: number } | null,
    shotsFired: 0,
    ceilingRows: 0,
    score: 0,
  });

  const cellCenter = (r: number, c: number) => {
    const offset = r % 2 === 1 ? R : 0;
    return { x: 16 + c * R * 2 + offset, y: 20 + r * (R * 1.75) + stateRef.current.ceilingRows * 14 };
  };

  const randomActiveColor = (grid: number[][], maxColors: number): number => {
    const present = new Set<number>();
    for (const row of grid) {
      for (const cell of row) {
        if (cell >= 0) present.add(cell);
      }
    }
    const arr = Array.from(present);
    if (arr.length > 0) return arr[Math.floor(Math.random() * arr.length)];
    return Math.floor(Math.random() * maxColors);
  };

  const startGame = () => {
    const maxColors = readStat(configRef.current, 'bubble-shooter', 'bubbleColors', 5);
    const s = stateRef.current;
    const grid = Array.from({ length: ROWS }, () => Array<number>(COLS).fill(-1));
    for (let r = 0; r < 5; r++) {
      const limit = r % 2 === 1 ? COLS - 1 : COLS;
      for (let c = 0; c < limit; c++) {
        grid[r][c] = Math.floor(Math.random() * maxColors);
      }
    }
    s.grid = grid;
    s.phase = 'PLAYING';
    s.angle = -Math.PI / 2;
    s.flying = null;
    s.shotsFired = 0;
    s.ceilingRows = 0;
    s.score = 0;
    s.currColor = randomActiveColor(grid, maxColors);
    s.nextColor = randomActiveColor(grid, maxColors);
    setPhase('PLAYING');
    setShotsCount(0);
    onScoreChange(0);
    onStateChange?.('PLAYING');
    retroAudio.playStart();
  };

  useEffect(() => {
    if (restartSignal > 0) startGame();
  }, [restartSignal]);

  const fireBubble = () => {
    const s = stateRef.current;
    if (s.phase !== 'PLAYING' || isPaused || s.flying) return;
    const pSpeed = readStat(configRef.current, 'bubble-shooter', 'playerSpeed', 1.0);
    const spd = 7.6 * pSpeed;
    s.flying = {
      x: W / 2,
      y: H - 36,
      vx: Math.cos(s.angle) * spd,
      vy: Math.sin(s.angle) * spd,
      color: s.currColor,
    };
    const maxColors = readStat(configRef.current, 'bubble-shooter', 'bubbleColors', 5);
    s.currColor = s.nextColor;
    s.nextColor = randomActiveColor(s.grid, maxColors);
    s.shotsFired++;
    setShotsCount(s.shotsFired);
    retroAudio.playShoot();
  };

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
      if (stateRef.current.phase !== 'PLAYING' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        startGame();
        return;
      }
      if (stateRef.current.phase === 'PLAYING') {
        if (['ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
        if (e.code === 'Space' || e.code === 'KeyX' || e.code === 'ArrowUp') {
          fireBubble();
        }
      }
    };
    const onUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [isPaused]);

  useEffect(() => {
    let rafId = 0;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    const getNeighbors = (r: number, c: number) => {
      const even = r % 2 === 0;
      const offsets = even
        ? [
            [0, -1],
            [0, 1],
            [-1, -1],
            [-1, 0],
            [1, -1],
            [1, 0],
          ]
        : [
            [0, -1],
            [0, 1],
            [-1, 0],
            [-1, 1],
            [1, 0],
            [1, 1],
          ];
      const list: Array<[number, number]> = [];
      for (const [dr, dc] of offsets) {
        const nr = r + dr;
        const nc = c + dc;
        const maxC = nr % 2 === 1 ? COLS - 1 : COLS;
        if (nr >= 0 && nr < ROWS && nc >= 0 && nc < maxC) {
          list.push([nr, nc]);
        }
      }
      return list;
    };

    const snapBubble = (fx: number, fy: number, color: number) => {
      const s = stateRef.current;
      const cfg = configRef.current;
      const scoreMult = readStat(cfg, 'bubble-shooter', 'scoreMultiplier', 1.0);
      const dropEvery = Math.max(4, Math.round(8 / readStat(cfg, 'bubble-shooter', 'enemySpeed', 1.0)));

      let bestR = 0;
      let bestC = 0;
      let bestD = Infinity;
      for (let r = 0; r < ROWS; r++) {
        const maxC = r % 2 === 1 ? COLS - 1 : COLS;
        for (let c = 0; c < maxC; c++) {
          if (s.grid[r][c] !== -1) continue;
          const pt = cellCenter(r, c);
          const d = Math.hypot(fx - pt.x, fy - pt.y);
          if (d < bestD) {
            bestD = d;
            bestR = r;
            bestC = c;
          }
        }
      }

      s.grid[bestR][bestC] = color;

      // Flood fill same-color match
      const visited = new Set<string>([`${bestR},${bestC}`]);
      const queue: Array<[number, number]> = [[bestR, bestC]];
      const cluster: Array<[number, number]> = [];
      while (queue.length > 0) {
        const [cr, cc] = queue.shift()!;
        cluster.push([cr, cc]);
        for (const [nr, nc] of getNeighbors(cr, cc)) {
          const key = `${nr},${nc}`;
          if (!visited.has(key) && s.grid[nr][nc] === color) {
            visited.add(key);
            queue.push([nr, nc]);
          }
        }
      }

      if (cluster.length >= 3) {
        for (const [cr, cc] of cluster) s.grid[cr][cc] = -1;
        // Remove disconnected floating bubbles
        const anchored = new Set<string>();
        const aq: Array<[number, number]> = [];
        for (let c = 0; c < COLS; c++) {
          if (s.grid[0][c] >= 0) {
            anchored.add(`0,${c}`);
            aq.push([0, c]);
          }
        }
        while (aq.length > 0) {
          const [ar, ac] = aq.shift()!;
          for (const [nr, nc] of getNeighbors(ar, ac)) {
            const key = `${nr},${nc}`;
            if (!anchored.has(key) && s.grid[nr][nc] >= 0) {
              anchored.add(key);
              aq.push([nr, nc]);
            }
          }
        }
        let dropped = 0;
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            if (s.grid[r][c] >= 0 && !anchored.has(`${r},${c}`)) {
              s.grid[r][c] = -1;
              dropped++;
            }
          }
        }
        s.score += Math.round((cluster.length * 30 + dropped * 50) * scoreMult);
        onScoreChange(s.score);
        retroAudio.playLineClear();
      } else {
        retroAudio.playHit();
      }

      // Check win -> replenish board & bonus
      const anyLeft = s.grid.some((row) => row.some((v) => v >= 0));
      if (!anyLeft) {
        const maxColors = readStat(cfg, 'bubble-shooter', 'bubbleColors', 5);
        s.score += Math.round(500 * scoreMult);
        s.ceilingRows = 0;
        for (let r = 0; r < 5; r++) {
          const limit = r % 2 === 1 ? COLS - 1 : COLS;
          for (let c = 0; c < limit; c++) {
            s.grid[r][c] = Math.floor(Math.random() * maxColors);
          }
        }
        onScoreChange(s.score);
        retroAudio.playPowerUp();
        return;
      }

      if (s.shotsFired % dropEvery === 0) {
        s.ceilingRows++;
      }

      // Check bottom danger line
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (s.grid[r][c] >= 0 && cellCenter(r, c).y >= H - 64) {
            s.phase = 'GAME_OVER';
            setPhase('GAME_OVER');
            onStateChange?.('GAME_OVER');
            onGameOver(s.score);
            retroAudio.playGameOver();
            return;
          }
        }
      }
    };

    const loop = () => {
      const s = stateRef.current;
      const k = keysRef.current;
      const v = virtualRef.current;
      const pSpeed = readStat(configRef.current, 'bubble-shooter', 'playerSpeed', 1.0);

      if (s.phase === 'PLAYING' && !isPaused) {
        if (k['ArrowLeft'] || k['KeyA'] || v.LEFT) {
          s.angle = Math.max(-Math.PI + 0.22, s.angle - 0.035 * pSpeed);
        }
        if (k['ArrowRight'] || k['KeyD'] || v.RIGHT) {
          s.angle = Math.min(-0.22, s.angle + 0.035 * pSpeed);
        }

        if (v.A && !prevVirtualARef.current) fireBubble();
        prevVirtualARef.current = v.A;

        if (s.flying) {
          const f = s.flying;
          f.x += f.vx;
          f.y += f.vy;

          if (f.x <= R) {
            f.x = R;
            f.vx = Math.abs(f.vx);
            retroAudio.playTone(300, 0.03, 'triangle', 0.1);
          } else if (f.x >= W - R) {
            f.x = W - R;
            f.vx = -Math.abs(f.vx);
            retroAudio.playTone(300, 0.03, 'triangle', 0.1);
          }

          let hit = f.y <= 20 + s.ceilingRows * 14;
          if (!hit) {
            for (let r = 0; r < ROWS && !hit; r++) {
              for (let c = 0; c < COLS; c++) {
                if (s.grid[r][c] >= 0) {
                  const pt = cellCenter(r, c);
                  if (Math.hypot(f.x - pt.x, f.y - pt.y) < R * 1.85) {
                    hit = true;
                    break;
                  }
                }
              }
            }
          }

          if (hit) {
            const { x, y, color } = f;
            s.flying = null;
            snapBubble(x, y, color);
          }
        }
      }

      // Render
      ctx.fillStyle = '#0D1017';
      ctx.fillRect(0, 0, W, H);

      // Ceiling bar
      ctx.fillStyle = '#1E2534';
      ctx.fillRect(0, 0, W, Math.max(4, 4 + s.ceilingRows * 14));

      // Danger line
      ctx.strokeStyle = 'rgba(229, 57, 53, 0.45)';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(0, H - 64);
      ctx.lineTo(W, H - 64);
      ctx.stroke();
      ctx.setLineDash([]);

      // Bubbles
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const colIdx = s.grid[r][c];
          if (colIdx >= 0) {
            const pt = cellCenter(r, c);
            ctx.fillStyle = BUBBLE_PALETTE[colIdx % BUBBLE_PALETTE.length];
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, R - 1.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.28)';
            ctx.beginPath();
            ctx.arc(pt.x - 4, pt.y - 4, 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Aim guide & launcher
      const lx = W / 2;
      const ly = H - 36;
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + Math.cos(s.angle) * 95, ly + Math.sin(s.angle) * 95);
      ctx.stroke();
      ctx.setLineDash([]);

      // Current & next bubble
      ctx.fillStyle = BUBBLE_PALETTE[s.currColor % BUBBLE_PALETTE.length];
      ctx.beginPath();
      ctx.arc(lx, ly, R - 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = BUBBLE_PALETTE[s.nextColor % BUBBLE_PALETTE.length];
      ctx.beginPath();
      ctx.arc(lx - 52, ly + 8, 10, 0, Math.PI * 2);
      ctx.fill();

      if (s.flying) {
        ctx.fillStyle = BUBBLE_PALETTE[s.flying.color % BUBBLE_PALETTE.length];
        ctx.beginPath();
        ctx.arc(s.flying.x, s.flying.y, R - 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isPaused, onGameOver, onScoreChange, onStateChange]);

  return (
    <div className="relative flex flex-col items-center justify-center w-full gap-2">
      <div className="flex items-center justify-between w-full max-w-[380px] text-xs text-zinc-400 px-1 font-mono-num">
        <span>발사 횟수: {shotsCount}</span>
        <span>색상 수: {readStat(gameConfig, 'bubble-shooter', 'bubbleColors', 5)}종</span>
      </div>

      <div className="relative w-full max-w-[380px] aspect-[336/440] bg-[#0D1017] rounded-lg overflow-hidden border border-white/10">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className={`w-full h-full object-contain ${pixelCrisp ? 'pixelated' : ''}`}
        />

        {phase === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-6 text-center gap-4">
            <h3 className="text-2xl font-bold text-white">버블 드래곤 94</h3>
            <p className="text-sm text-zinc-300 max-w-xs">
              ← / → 로 발사 각도를 맞추고 Space로 구슬을 쏘아 같은 색 3개 이상을 연결해 터뜨리세요.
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
              최종 점수: {stateRef.current.score.toLocaleString()}점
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
