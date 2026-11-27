import React, { useEffect, useRef, useState } from 'react';
import { GameComponentProps, GameState } from '../types/game';
import { retroAudio } from '../utils/audio';
import { readStat } from '../utils/gameConfig';

const W = 480;
const H = 360;

interface Rock {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  tier: 3 | 2 | 1;
  offsets: number[];
}

interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

export const AsteroidsGame: React.FC<GameComponentProps> = ({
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
  const [lives, setLives] = useState(() => readStat(gameConfig, 'asteroids', 'startingLives', 3));
  const [wave, setWave] = useState(1);

  const keysRef = useRef<Record<string, boolean>>({});
  const virtualRef = useRef(virtualInput);
  virtualRef.current = virtualInput;
  const configRef = useRef(gameConfig);
  configRef.current = gameConfig;

  const stateRef = useRef({
    phase: 'TITLE_MENU' as GameState,
    ship: { x: W / 2, y: H / 2, vx: 0, vy: 0, angle: -Math.PI / 2, invuln: 0 },
    rocks: [] as Rock[],
    shots: [] as Shot[],
    score: 0,
    lives: 3,
    wave: 1,
    cooldown: 0,
  });

  const makeRock = (x: number, y: number, tier: 3 | 2 | 1, speedMult: number): Rock => {
    const radius = tier === 3 ? 28 : tier === 2 ? 16 : 9;
    const ang = Math.random() * Math.PI * 2;
    const spd = ((4 - tier) * 0.65 + Math.random() * 0.8) * speedMult;
    const offsets = Array.from({ length: 9 }, () => 0.75 + Math.random() * 0.45);
    return { x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, radius, tier, offsets };
  };

  const spawnWave = (waveNum: number) => {
    const cfg = configRef.current;
    const baseCount = readStat(cfg, 'asteroids', 'asteroidCount', 5);
    const enemySpeed = readStat(cfg, 'asteroids', 'enemySpeed', 1.0);
    const count = Math.min(12, baseCount + waveNum - 1);
    const rocks: Rock[] = [];
    for (let i = 0; i < count; i++) {
      let x = Math.random() * W;
      let y = Math.random() * H;
      if (Math.hypot(x - W / 2, y - H / 2) < 95) {
        x = (x + 180) % W;
        y = (y + 140) % H;
      }
      rocks.push(makeRock(x, y, 3, enemySpeed));
    }
    stateRef.current.rocks = rocks;
    stateRef.current.shots = [];
  };

  const startGame = () => {
    const cfg = configRef.current;
    const s = stateRef.current;
    const initLives = readStat(cfg, 'asteroids', 'startingLives', 3);
    s.phase = 'PLAYING';
    s.score = 0;
    s.lives = initLives;
    s.wave = 1;
    s.ship = { x: W / 2, y: H / 2, vx: 0, vy: 0, angle: -Math.PI / 2, invuln: 90 };
    s.cooldown = 0;
    spawnWave(1);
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
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    const loop = () => {
      const s = stateRef.current;
      const k = keysRef.current;
      const v = virtualRef.current;
      const cfg = configRef.current;

      const pSpeed = readStat(cfg, 'asteroids', 'playerSpeed', 1.0);
      const eSpeed = readStat(cfg, 'asteroids', 'enemySpeed', 1.0);
      const fireRate = readStat(cfg, 'asteroids', 'fireRate', 1.0);
      const scoreMult = readStat(cfg, 'asteroids', 'scoreMultiplier', 1.0);

      if (s.phase === 'PLAYING' && !isPaused) {
        const sh = s.ship;
        if (sh.invuln > 0) sh.invuln--;
        if (s.cooldown > 0) s.cooldown--;

        if (k['ArrowLeft'] || k['KeyA'] || v.LEFT) sh.angle -= 0.068 * pSpeed;
        if (k['ArrowRight'] || k['KeyD'] || v.RIGHT) sh.angle += 0.068 * pSpeed;

        const thrusting = k['ArrowUp'] || k['KeyW'] || v.UP;
        if (thrusting) {
          sh.vx += Math.cos(sh.angle) * 0.14 * pSpeed;
          sh.vy += Math.sin(sh.angle) * 0.14 * pSpeed;
        }
        sh.vx *= 0.985;
        sh.vy *= 0.985;
        sh.x = (sh.x + sh.vx + W) % W;
        sh.y = (sh.y + sh.vy + H) % H;

        // Hyperspace jump (B or Z or Shift)
        if ((k['KeyZ'] || v.B) && sh.invuln === 0) {
          sh.x = 40 + Math.random() * (W - 80);
          sh.y = 40 + Math.random() * (H - 80);
          sh.vx = 0;
          sh.vy = 0;
          sh.invuln = 45;
          retroAudio.playJump();
        }

        if ((k['Space'] || k['KeyX'] || v.A) && s.cooldown === 0 && s.shots.length < 6) {
          s.shots.push({
            x: sh.x + Math.cos(sh.angle) * 14,
            y: sh.y + Math.sin(sh.angle) * 14,
            vx: Math.cos(sh.angle) * 6.5 + sh.vx * 0.4,
            vy: Math.sin(sh.angle) * 6.5 + sh.vy * 0.4,
            life: 48,
          });
          s.cooldown = Math.max(5, Math.round(13 / fireRate));
          retroAudio.playShoot();
        }

        // Update shots
        const nextShots: Shot[] = [];
        for (const shot of s.shots) {
          shot.x = (shot.x + shot.vx + W) % W;
          shot.y = (shot.y + shot.vy + H) % H;
          shot.life--;
          if (shot.life <= 0) continue;

          let hit = false;
          for (let i = s.rocks.length - 1; i >= 0; i--) {
            const r = s.rocks[i];
            if (Math.hypot(shot.x - r.x, shot.y - r.y) < r.radius) {
              hit = true;
              s.rocks.splice(i, 1);
              const basePts = r.tier === 3 ? 20 : r.tier === 2 ? 50 : 100;
              s.score += Math.round(basePts * scoreMult);
              onScoreChange(s.score);
              retroAudio.playHit();
              if (r.tier > 1) {
                const nextTier = (r.tier - 1) as 2 | 1;
                s.rocks.push(makeRock(r.x, r.y, nextTier, eSpeed));
                s.rocks.push(makeRock(r.x, r.y, nextTier, eSpeed));
              }
              break;
            }
          }
          if (!hit) nextShots.push(shot);
        }
        s.shots = nextShots;

        // Move rocks & check ship collision
        for (const r of s.rocks) {
          r.x = (r.x + r.vx + W) % W;
          r.y = (r.y + r.vy + H) % H;
          if (sh.invuln === 0 && Math.hypot(sh.x - r.x, sh.y - r.y) < r.radius + 9) {
            s.lives--;
            setLives(s.lives);
            retroAudio.playExplosion();
            if (s.lives <= 0) {
              s.phase = 'GAME_OVER';
              setPhase('GAME_OVER');
              onStateChange?.('GAME_OVER');
              onGameOver(s.score);
              retroAudio.playGameOver();
              break;
            } else {
              sh.x = W / 2;
              sh.y = H / 2;
              sh.vx = 0;
              sh.vy = 0;
              sh.invuln = 110;
            }
          }
        }

        if (s.phase === 'PLAYING' && s.rocks.length === 0) {
          s.wave++;
          setWave(s.wave);
          spawnWave(s.wave);
          retroAudio.playPowerUp();
        }
      }

      // Render vector aesthetic
      ctx.fillStyle = '#07090E';
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.6;
      for (const r of s.rocks) {
        ctx.beginPath();
        for (let i = 0; i < r.offsets.length; i++) {
          const a = (i / r.offsets.length) * Math.PI * 2;
          const rad = r.radius * r.offsets[i];
          const rx = r.x + Math.cos(a) * rad;
          const ry = r.y + Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(rx, ry);
          else ctx.lineTo(rx, ry);
        }
        ctx.closePath();
        ctx.stroke();
      }

      // Shots
      ctx.fillStyle = '#FACC15';
      for (const shot of s.shots) {
        ctx.fillRect(shot.x - 1.5, shot.y - 1.5, 3, 3);
      }

      // Ship
      const sh = s.ship;
      if (sh.invuln === 0 || Math.floor(sh.invuln / 5) % 2 === 0) {
        ctx.save();
        ctx.translate(sh.x, sh.y);
        ctx.rotate(sh.angle);
        ctx.strokeStyle = '#F4F4F0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(13, 0);
        ctx.lineTo(-9, -8);
        ctx.lineTo(-5, 0);
        ctx.lineTo(-9, 8);
        ctx.closePath();
        ctx.stroke();

        if (keysRef.current['ArrowUp'] || keysRef.current['KeyW'] || virtualRef.current.UP) {
          ctx.strokeStyle = '#E53935';
          ctx.beginPath();
          ctx.moveTo(-6, -4);
          ctx.lineTo(-14, 0);
          ctx.lineTo(-6, 4);
          ctx.stroke();
        }
        ctx.restore();
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isPaused, onGameOver, onScoreChange, onStateChange]);

  return (
    <div className="relative flex flex-col items-center justify-center w-full gap-2">
      <div className="flex items-center justify-between w-full max-w-[540px] text-xs text-zinc-400 px-1 font-mono-num">
        <span>WAVE {wave}</span>
        <span>SHIPS: {'△ '.repeat(Math.max(0, lives)).trim() || '0'}</span>
      </div>

      <div className="relative w-full max-w-[540px] aspect-[4/3] bg-[#07090E] rounded-lg overflow-hidden border border-white/10">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className={`w-full h-full object-contain ${pixelCrisp ? 'pixelated' : ''}`}
        />

        {phase === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-6 text-center gap-4">
            <h3 className="text-2xl font-bold text-white">메테오 블래스터 79</h3>
            <p className="text-sm text-zinc-300 max-w-xs">
              무중력 우주에서 기체를 회전·추진하며 거대 소행성을 산산조각 내세요. Z 키로 긴급 워프가 가능합니다.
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
