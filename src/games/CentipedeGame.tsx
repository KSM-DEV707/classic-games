import React, { useEffect, useRef, useState } from 'react';
import { GameComponentProps, GameState } from '../types/game';
import { retroAudio } from '../utils/audio';
import { readStat } from '../utils/gameConfig';

const COLS = 24;
const ROWS = 24;
const CELL = 16;
const W = COLS * CELL;
const H = ROWS * CELL;

interface Segment {
  x: number;
  y: number;
  dir: 1 | -1;
}

interface Spider {
  x: number;
  y: number;
  vx: number;
  vy: number;
  active: boolean;
  timer: number;
}

export const CentipedeGame: React.FC<GameComponentProps> = ({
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
  const [lives, setLives] = useState(() => readStat(gameConfig, 'centipede', 'startingLives', 3));
  const [wave, setWave] = useState(1);

  const keysRef = useRef<Record<string, boolean>>({});
  const virtualRef = useRef(virtualInput);
  virtualRef.current = virtualInput;
  const configRef = useRef(gameConfig);
  configRef.current = gameConfig;

  const stateRef = useRef({
    phase: 'TITLE_MENU' as GameState,
    px: W / 2,
    py: H - 24,
    lives: 3,
    wave: 1,
    score: 0,
    cooldown: 0,
    mushrooms: Array.from({ length: ROWS }, () => Array<number>(COLS).fill(0)),
    segments: [] as Segment[],
    bullets: [] as Array<{ x: number; y: number }>,
    spider: { x: 0, y: H - 80, vx: 2, vy: 1.5, active: false, timer: 240 } as Spider,
    moveAcc: 0,
  });

  const buildMushrooms = () => {
    const m = Array.from({ length: ROWS }, () => Array<number>(COLS).fill(0));
    for (let i = 0; i < 34; i++) {
      const r = 1 + Math.floor(Math.random() * (ROWS - 6));
      const c = Math.floor(Math.random() * COLS);
      m[r][c] = 3;
    }
    stateRef.current.mushrooms = m;
  };

  const spawnCentipede = (waveNum: number) => {
    const baseLen = readStat(configRef.current, 'centipede', 'centipedeLength', 12);
    const len = Math.min(22, baseLen + (waveNum - 1) * 2);
    const segs: Segment[] = [];
    for (let i = 0; i < len; i++) {
      segs.push({ x: Math.max(0, 12 - i), y: 0, dir: 1 });
    }
    stateRef.current.segments = segs;
  };

  const startGame = () => {
    const s = stateRef.current;
    const initLives = readStat(configRef.current, 'centipede', 'startingLives', 3);
    s.phase = 'PLAYING';
    s.px = W / 2;
    s.py = H - 24;
    s.lives = initLives;
    s.wave = 1;
    s.score = 0;
    s.bullets = [];
    s.spider = { x: 0, y: H - 80, vx: 2, vy: 1.5, active: false, timer: 220 };
    buildMushrooms();
    spawnCentipede(1);
    setPhase('PLAYING');
    setLives(initLives);
    setWave(1);
    onScoreChange(0);
    onStateChange?.('PLAYING');
    retroAudio.playStart();
  };

  useEffect(() => {
    if (restartSignal > 0) startGame();
  }, [restartSignal]);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
      if (stateRef.current.phase !== 'PLAYING' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        startGame();
      } else if (
        stateRef.current.phase === 'PLAYING' &&
        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)
      ) {
        e.preventDefault();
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
  }, []);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    const loseLife = () => {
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
        s.px = W / 2;
        s.py = H - 24;
        s.spider.active = false;
        s.spider.timer = 200;
        spawnCentipede(s.wave);
      }
    };

    const loop = (now: number) => {
      const dt = Math.min(50, now - lastTime);
      lastTime = now;
      const s = stateRef.current;
      const k = keysRef.current;
      const v = virtualRef.current;
      const cfg = configRef.current;

      const pSpeed = readStat(cfg, 'centipede', 'playerSpeed', 1.0);
      const eSpeed = readStat(cfg, 'centipede', 'enemySpeed', 1.0);
      const fireRate = readStat(cfg, 'centipede', 'fireRate', 1.0);
      const scoreMult = readStat(cfg, 'centipede', 'scoreMultiplier', 1.0);

      if (s.phase === 'PLAYING' && !isPaused) {
        if (k['ArrowLeft'] || k['KeyA'] || v.LEFT) s.px = Math.max(8, s.px - 3.3 * pSpeed);
        if (k['ArrowRight'] || k['KeyD'] || v.RIGHT) s.px = Math.min(W - 8, s.px + 3.3 * pSpeed);
        if (k['ArrowUp'] || k['KeyW'] || v.UP) s.py = Math.max(H - 96, s.py - 3 * pSpeed);
        if (k['ArrowDown'] || k['KeyS'] || v.DOWN) s.py = Math.min(H - 10, s.py + 3 * pSpeed);

        if (s.cooldown > 0) s.cooldown--;
        if ((k['Space'] || k['KeyX'] || v.A) && s.cooldown === 0 && s.bullets.length < 3) {
          s.bullets.push({ x: s.px, y: s.py - 8 });
          s.cooldown = Math.max(5, Math.round(12 / fireRate));
          retroAudio.playShoot();
        }

        // Bullets
        const nextBullets: Array<{ x: number; y: number }> = [];
        for (const b of s.bullets) {
          b.y -= 7;
          if (b.y < 0) continue;

          const gc = Math.floor(b.x / CELL);
          const gr = Math.floor(b.y / CELL);
          let hit = false;

          // Spider hit
          if (s.spider.active && Math.hypot(b.x - s.spider.x, b.y - s.spider.y) < 12) {
            s.spider.active = false;
            s.spider.timer = 260;
            s.score += Math.round(300 * scoreMult);
            onScoreChange(s.score);
            retroAudio.playPowerUp();
            hit = true;
          }

          // Centipede hit
          if (!hit) {
            for (let i = 0; i < s.segments.length; i++) {
              const seg = s.segments[i];
              if (seg.x === gc && seg.y === gr) {
                s.segments.splice(i, 1);
                if (gr >= 0 && gr < ROWS && gc >= 0 && gc < COLS) {
                  s.mushrooms[gr][gc] = 3;
                }
                s.score += Math.round(50 * scoreMult);
                onScoreChange(s.score);
                retroAudio.playHit();
                hit = true;
                break;
              }
            }
          }

          // Mushroom hit
          if (!hit && gr >= 0 && gr < ROWS && gc >= 0 && gc < COLS && s.mushrooms[gr][gc] > 0) {
            s.mushrooms[gr][gc]--;
            s.score += Math.round(5 * scoreMult);
            onScoreChange(s.score);
            hit = true;
          }

          if (!hit) nextBullets.push(b);
        }
        s.bullets = nextBullets;

        // Spider logic
        if (!s.spider.active) {
          s.spider.timer--;
          if (s.spider.timer <= 0) {
            s.spider.active = true;
            s.spider.x = Math.random() < 0.5 ? 0 : W;
            s.spider.vx = (s.spider.x === 0 ? 1 : -1) * 1.9 * eSpeed;
            s.spider.vy = 1.6 * eSpeed;
            s.spider.y = H - 88;
          }
        } else {
          s.spider.x += s.spider.vx;
          s.spider.y += s.spider.vy;
          if (s.spider.y < H - 110 || s.spider.y > H - 14) s.spider.vy *= -1;
          if (s.spider.x < -16 || s.spider.x > W + 16) {
            s.spider.active = false;
            s.spider.timer = 240;
          } else if (Math.hypot(s.spider.x - s.px, s.spider.y - s.py) < 13) {
            loseLife();
          }
        }

        // Centipede movement step
        const stepMs = Math.max(45, (105 - s.wave * 6) / eSpeed);
        s.moveAcc += dt;
        if (s.moveAcc >= stepMs) {
          s.moveAcc = 0;
          for (const seg of s.segments) {
            const nx = seg.x + seg.dir;
            const blocked =
              nx < 0 ||
              nx >= COLS ||
              (seg.y >= 0 && seg.y < ROWS && s.mushrooms[seg.y][nx] > 0);
            if (blocked) {
              seg.dir = seg.dir === 1 ? -1 : 1;
              seg.y = Math.min(ROWS - 1, seg.y + 1);
            } else {
              seg.x = nx;
            }
            if (Math.hypot(seg.x * CELL + 8 - s.px, seg.y * CELL + 8 - s.py) < 12) {
              loseLife();
              break;
            }
          }
        }

        if (s.phase === 'PLAYING' && s.segments.length === 0) {
          s.wave++;
          s.score += Math.round(200 * scoreMult);
          setWave(s.wave);
          onScoreChange(s.score);
          spawnCentipede(s.wave);
          retroAudio.playPowerUp();
        }
      }

      // Render
      ctx.fillStyle = '#090D0B';
      ctx.fillRect(0, 0, W, H);

      // Player zone divider
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.beginPath();
      ctx.moveTo(0, H - 98);
      ctx.lineTo(W, H - 98);
      ctx.stroke();

      // Mushrooms
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const hp = s.mushrooms[r][c];
          if (hp > 0) {
            ctx.fillStyle = hp === 3 ? '#22C55E' : hp === 2 ? '#84CC16' : '#F59E0B';
            ctx.fillRect(c * CELL + 3, r * CELL + 3, CELL - 6, CELL - 8);
            ctx.fillStyle = '#14532D';
            ctx.fillRect(c * CELL + 6, r * CELL + CELL - 6, CELL - 12, 4);
          }
        }
      }

      // Centipede
      s.segments.forEach((seg, idx) => {
        ctx.fillStyle = idx === 0 ? '#E53935' : '#FACC15';
        ctx.beginPath();
        ctx.arc(seg.x * CELL + CELL / 2, seg.y * CELL + CELL / 2, 6.5, 0, Math.PI * 2);
        ctx.fill();
      });

      // Spider
      if (s.spider.active) {
        ctx.fillStyle = '#A855F7';
        ctx.fillRect(s.spider.x - 7, s.spider.y - 5, 14, 10);
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(s.spider.x - 4, s.spider.y - 2, 2, 2);
        ctx.fillRect(s.spider.x + 2, s.spider.y - 2, 2, 2);
      }

      // Bullets
      ctx.fillStyle = '#F4F4F0';
      for (const b of s.bullets) {
        ctx.fillRect(b.x - 1.5, b.y - 4, 3, 8);
      }

      // Player
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.moveTo(s.px, s.py - 8);
      ctx.lineTo(s.px - 7, s.py + 7);
      ctx.lineTo(s.px + 7, s.py + 7);
      ctx.closePath();
      ctx.fill();

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isPaused, onGameOver, onScoreChange, onStateChange]);

  return (
    <div className="relative flex flex-col items-center justify-center w-full gap-2">
      <div className="flex items-center justify-between w-full max-w-[440px] text-xs text-zinc-400 px-1 font-mono-num">
        <span>WAVE {wave}</span>
        <span>LIVES: {'▲ '.repeat(Math.max(0, lives)).trim() || '0'}</span>
      </div>

      <div className="relative w-full max-w-[440px] aspect-square bg-[#090D0B] rounded-lg overflow-hidden border border-white/10">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className={`w-full h-full object-contain ${pixelCrisp ? 'pixelated' : ''}`}
        />

        {phase === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-6 text-center gap-4">
            <h3 className="text-2xl font-bold text-white">센티피드 가든 80</h3>
            <p className="text-sm text-zinc-300 max-w-xs">
              버섯밭 사이를 내려오는 지네와 보너스 거미를 격추하세요. 지네의 중간을 맞히면 두 갈래로 갈라집니다.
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
              최종 점수: {stateRef.current.score.toLocaleString()}점 · 웨이브 {wave}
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
