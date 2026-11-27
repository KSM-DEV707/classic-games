import React, { useEffect, useRef, useState } from 'react';
import { GameComponentProps, GameState } from '../types/game';
import { retroAudio } from '../utils/audio';
import { readStat } from '../utils/gameConfig';

// 19x21 classic arcade maze (# = wall, . = dot, o = power pellet, ' ' = empty, G = ghost house)
const BASE_MAP = [
  '###################',
  '#........#........#',
  '#o##.###.#.###.##o#',
  '#.................#',
  '#.##.#.#####.#.##.#',
  '#....#...#...#....#',
  '####.### # ###.####',
  '   #.#       #.#   ',
  '####.# ##G## #.####',
  '    .  #GGG#  .    ',
  '####.# ##### #.####',
  '   #.#       #.#   ',
  '####.# ##### #.####',
  '#........#........#',
  '#.##.###.#.###.##.#',
  '#o.#..... .....#.o#',
  '##.#.#.#####.#.#.##',
  '#....#...#...#....#',
  '#.######.#.######.#',
  '#.................#',
  '###################',
];

const ROWS = BASE_MAP.length;
const COLS = BASE_MAP[0].length;
const TILE = 20;
const W = COLS * TILE;
const H = ROWS * TILE;

interface Ghost {
  x: number;
  y: number;
  dx: number;
  dy: number;
  color: string;
  scared: boolean;
}

const GHOST_COLORS = ['#EF4444', '#F472B6', '#38BDF8', '#FB923C'];

export const PacMazeGame: React.FC<GameComponentProps> = ({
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
  const [lives, setLives] = useState(() => readStat(gameConfig, 'pac-maze', 'startingLives', 3));
  const [stage, setStage] = useState(1);

  const virtualRef = useRef(virtualInput);
  virtualRef.current = virtualInput;
  const configRef = useRef(gameConfig);
  configRef.current = gameConfig;

  const stateRef = useRef({
    phase: 'TITLE_MENU' as GameState,
    grid: [] as string[][],
    dotsLeft: 0,
    score: 0,
    lives: 3,
    stage: 1,
    pac: { x: 9, y: 15, dx: 0, dy: 0, wantDx: -1, wantDy: 0, mouth: 0 },
    ghosts: [] as Ghost[],
    frightTimer: 0,
    stepTimer: 0,
    ghostTimer: 0,
  });

  const resetPositions = () => {
    const s = stateRef.current;
    s.pac = { x: 9, y: 15, dx: 0, dy: 0, wantDx: -1, wantDy: 0, mouth: 0 };
    s.ghosts = [
      { x: 9, y: 7, dx: 1, dy: 0, color: GHOST_COLORS[0], scared: false },
      { x: 8, y: 9, dx: 0, dy: -1, color: GHOST_COLORS[1], scared: false },
      { x: 9, y: 9, dx: 0, dy: -1, color: GHOST_COLORS[2], scared: false },
      { x: 10, y: 9, dx: -1, dy: 0, color: GHOST_COLORS[3], scared: false },
    ];
    s.frightTimer = 0;
  };

  const buildStage = (stageNum: number) => {
    const s = stateRef.current;
    let dots = 0;
    s.grid = BASE_MAP.map((row) =>
      row.split('').map((ch) => {
        if (ch === '.' || ch === 'o') dots++;
        return ch;
      })
    );
    s.dotsLeft = dots;
    s.stage = stageNum;
    setStage(stageNum);
    resetPositions();
  };

  const startGame = () => {
    const initLives = readStat(configRef.current, 'pac-maze', 'startingLives', 3);
    const s = stateRef.current;
    s.score = 0;
    s.lives = initLives;
    s.phase = 'PLAYING';
    buildStage(1);
    setLives(initLives);
    setPhase('PLAYING');
    onScoreChange(0);
    onStateChange?.('PLAYING');
    retroAudio.playStart();
  };

  useEffect(() => {
    if (restartSignal > 0) startGame();
  }, [restartSignal]);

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
      switch (e.code) {
        case 'ArrowLeft':
        case 'KeyA':
          e.preventDefault();
          s.pac.wantDx = -1;
          s.pac.wantDy = 0;
          break;
        case 'ArrowRight':
        case 'KeyD':
          e.preventDefault();
          s.pac.wantDx = 1;
          s.pac.wantDy = 0;
          break;
        case 'ArrowUp':
        case 'KeyW':
          e.preventDefault();
          s.pac.wantDx = 0;
          s.pac.wantDy = -1;
          break;
        case 'ArrowDown':
        case 'KeyS':
          e.preventDefault();
          s.pac.wantDx = 0;
          s.pac.wantDy = 1;
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    const isWalkable = (x: number, y: number, allowGhostDoor = false) => {
      const nx = (x + COLS) % COLS;
      if (y < 0 || y >= ROWS) return false;
      const cell = stateRef.current.grid[y][nx];
      if (cell === '#') return false;
      if (!allowGhostDoor && cell === 'G') return false;
      return true;
    };

    const loop = (now: number) => {
      const dt = Math.min(60, now - lastTime);
      lastTime = now;
      const s = stateRef.current;
      const v = virtualRef.current;

      if (s.phase === 'PLAYING' && !isPaused) {
        const cfg = configRef.current;
        const playerSpeed = readStat(cfg, 'pac-maze', 'playerSpeed', 1.0);
        const enemySpeed = readStat(cfg, 'pac-maze', 'enemySpeed', 1.0);
        const powerDurMs = readStat(cfg, 'pac-maze', 'powerDuration', 6) * 1000;
        const scoreMult = readStat(cfg, 'pac-maze', 'scoreMultiplier', 1.0);

        if (v.LEFT) {
          s.pac.wantDx = -1;
          s.pac.wantDy = 0;
        } else if (v.RIGHT) {
          s.pac.wantDx = 1;
          s.pac.wantDy = 0;
        } else if (v.UP) {
          s.pac.wantDx = 0;
          s.pac.wantDy = -1;
        } else if (v.DOWN) {
          s.pac.wantDx = 0;
          s.pac.wantDy = 1;
        }

        if (s.frightTimer > 0) {
          s.frightTimer -= dt;
          if (s.frightTimer <= 0) {
            s.ghosts.forEach((g) => (g.scared = false));
          }
        }

        s.stepTimer += dt;
        const pacInterval = Math.max(55, Math.round(Math.max(95, 135 - s.stage * 5) / playerSpeed));
        if (s.stepTimer >= pacInterval) {
          s.stepTimer = 0;
          s.pac.mouth = (s.pac.mouth + 1) % 4;

          if (isWalkable(s.pac.x + s.pac.wantDx, s.pac.y + s.pac.wantDy)) {
            s.pac.dx = s.pac.wantDx;
            s.pac.dy = s.pac.wantDy;
          }
          if (isWalkable(s.pac.x + s.pac.dx, s.pac.y + s.pac.dy)) {
            s.pac.x = (s.pac.x + s.pac.dx + COLS) % COLS;
            s.pac.y += s.pac.dy;
          }

          const cell = s.grid[s.pac.y][s.pac.x];
          if (cell === '.') {
            s.grid[s.pac.y][s.pac.x] = ' ';
            s.dotsLeft--;
            s.score += Math.round(10 * scoreMult);
            onScoreChange(s.score);
            retroAudio.playTone(460, 0.03, 'triangle', 0.1);
          } else if (cell === 'o') {
            s.grid[s.pac.y][s.pac.x] = ' ';
            s.dotsLeft--;
            s.score += Math.round(50 * scoreMult);
            s.frightTimer = powerDurMs;
            s.ghosts.forEach((g) => (g.scared = true));
            onScoreChange(s.score);
            retroAudio.playPowerUp();
          }

          if (s.dotsLeft <= 0) {
            s.score += Math.round(500 * scoreMult);
            onScoreChange(s.score);
            buildStage(s.stage + 1);
            retroAudio.playPowerUp();
          }
        }

        s.ghostTimer += dt;
        const ghostInterval = Math.max(70, Math.round(Math.max(115, 175 - s.stage * 8) / enemySpeed));
        if (s.ghostTimer >= ghostInterval) {
          s.ghostTimer = 0;
          for (const g of s.ghosts) {
            const dirs = [
              { dx: 1, dy: 0 },
              { dx: -1, dy: 0 },
              { dx: 0, dy: 1 },
              { dx: 0, dy: -1 },
            ].filter(
              (d) =>
                !(d.dx === -g.dx && d.dy === -g.dy) &&
                isWalkable(g.x + d.dx, g.y + d.dy, true)
            );
            const fallback = dirs.length
              ? dirs
              : [
                  { dx: 1, dy: 0 },
                  { dx: -1, dy: 0 },
                  { dx: 0, dy: 1 },
                  { dx: 0, dy: -1 },
                ].filter((d) => isWalkable(g.x + d.dx, g.y + d.dy, true));

            if (fallback.length > 0) {
              // Greedy chase or flee if scared
              fallback.sort((a, b) => {
                const da =
                  Math.abs(g.x + a.dx - s.pac.x) + Math.abs(g.y + a.dy - s.pac.y);
                const db =
                  Math.abs(g.x + b.dx - s.pac.x) + Math.abs(g.y + b.dy - s.pac.y);
                return g.scared ? db - da : da - db;
              });
              const pick =
                Math.random() < 0.72
                  ? fallback[0]
                  : fallback[Math.floor(Math.random() * fallback.length)];
              g.dx = pick.dx;
              g.dy = pick.dy;
              g.x = (g.x + g.dx + COLS) % COLS;
              g.y += g.dy;
            }
          }
        }

        // Check ghost collisions
        for (const g of s.ghosts) {
          if (g.x === s.pac.x && g.y === s.pac.y) {
            if (g.scared) {
              g.scared = false;
              g.x = 9;
              g.y = 9;
              s.score += Math.round(200 * scoreMult);
              onScoreChange(s.score);
              retroAudio.playEat();
            } else {
              s.lives -= 1;
              setLives(s.lives);
              retroAudio.playExplosion();
              if (s.lives <= 0) {
                s.phase = 'GAME_OVER';
                setPhase('GAME_OVER');
                onStateChange?.('GAME_OVER');
                onGameOver(s.score);
                retroAudio.playGameOver();
              } else {
                resetPositions();
              }
              break;
            }
          }
        }
      }

      // Render maze
      ctx.fillStyle = '#07090F';
      ctx.fillRect(0, 0, W, H);

      const grid = s.grid.length ? s.grid : BASE_MAP.map((r) => r.split(''));
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const ch = grid[r][c];
          const px = c * TILE;
          const py = r * TILE;
          if (ch === '#') {
            ctx.fillStyle = '#1D4ED8';
            ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
            ctx.fillStyle = '#0B132B';
            ctx.fillRect(px + 5, py + 5, TILE - 10, TILE - 10);
          } else if (ch === '.') {
            ctx.fillStyle = '#FDE68A';
            ctx.fillRect(px + TILE / 2 - 2, py + TILE / 2 - 2, 4, 4);
          } else if (ch === 'o') {
            ctx.fillStyle = '#FDE047';
            ctx.beginPath();
            ctx.arc(px + TILE / 2, py + TILE / 2, 5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Pacman
      const pcx = s.pac.x * TILE + TILE / 2;
      const pcy = s.pac.y * TILE + TILE / 2;
      const angleBase =
        s.pac.dx === 1
          ? 0
          : s.pac.dx === -1
            ? Math.PI
            : s.pac.dy === -1
              ? -Math.PI / 2
              : Math.PI / 2;
      const open = s.pac.mouth % 2 === 0 ? 0.55 : 0.15;
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(pcx, pcy);
      ctx.arc(pcx, pcy, 8, angleBase + open, angleBase + Math.PI * 2 - open);
      ctx.closePath();
      ctx.fill();

      // Ghosts
      for (const g of s.ghosts) {
        const gx = g.x * TILE + 2;
        const gy = g.y * TILE + 2;
        ctx.fillStyle = g.scared
          ? s.frightTimer < 1600 && Math.floor(s.frightTimer / 150) % 2 === 0
            ? '#F4F4F0'
            : '#2563EB'
          : g.color;
        ctx.beginPath();
        ctx.arc(gx + 8, gy + 7, 7, Math.PI, 0);
        ctx.lineTo(gx + 15, gy + 15);
        ctx.lineTo(gx + 1, gy + 15);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(gx + 4, gy + 5, 3, 3);
        ctx.fillRect(gx + 9, gy + 5, 3, 3);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isPaused, onGameOver, onScoreChange, onStateChange]);

  return (
    <div className="relative flex flex-col items-center justify-center w-full gap-2">
      <div className="flex items-center justify-between w-full max-w-[440px] text-xs text-zinc-400 px-1 font-mono-num">
        <span>STAGE {stage}</span>
        <span>LIVES: {'● '.repeat(Math.max(0, lives)).trim() || '0'}</span>
      </div>

      <div className="relative w-full max-w-[440px] aspect-[19/21] bg-[#07090F] rounded-lg overflow-hidden border border-white/10">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className={`w-full h-full object-contain ${pixelCrisp ? 'pixelated' : ''}`}
        />

        {phase === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-6 text-center gap-4">
            <h3 className="text-2xl font-bold text-white">촙 메이즈 80</h3>
            <p className="text-sm text-zinc-300 max-w-xs">
              4마리의 고스트를 피해 미로 속 모든 쿠키를 먹어치우세요. 큰 파워 쿠키를 먹으면 고스트를 역공할 수 있습니다.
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
