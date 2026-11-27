import React, { useEffect, useRef, useState } from 'react';
import { GameComponentProps, GameState } from '../types/game';
import { retroAudio } from '../utils/audio';
import { readStat } from '../utils/gameConfig';

const W = 480;
const H = 360;

interface Alien {
  x: number;
  y: number;
  w: number;
  h: number;
  row: number;
  alive: boolean;
}

interface Bullet {
  x: number;
  y: number;
  vy: number;
  fromPlayer: boolean;
}

interface ShieldPixel {
  x: number;
  y: number;
  alive: boolean;
}

export const SpaceInvadersGame: React.FC<GameComponentProps> = ({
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
  const [lives, setLives] = useState(() => readStat(gameConfig, 'space-invaders', 'startingLives', 3));
  const [wave, setWave] = useState(1);

  const keysRef = useRef<Record<string, boolean>>({});
  const virtualRef = useRef(virtualInput);
  virtualRef.current = virtualInput;
  const configRef = useRef(gameConfig);
  configRef.current = gameConfig;

  const stateRef = useRef({
    phase: 'TITLE_MENU' as GameState,
    score: 0,
    lives: 3,
    wave: 1,
    playerX: W / 2 - 14,
    playerCooldown: 0,
    aliens: [] as Alien[],
    alienDir: 1,
    alienMoveTimer: 0,
    alienAnimFrame: 0,
    bullets: [] as Bullet[],
    shields: [] as ShieldPixel[],
    ufo: { active: false, x: 0, dir: 1, timer: 450 },
    hitFlash: 0,
  });

  const buildWave = (waveNum: number, resetShields: boolean) => {
    const s = stateRef.current;
    const aliens: Alien[] = [];
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 11; c++) {
        aliens.push({
          x: 42 + c * 34,
          y: 44 + r * 24 + Math.min(40, (waveNum - 1) * 8),
          w: 22,
          h: 16,
          row: r,
          alive: true,
        });
      }
    }
    s.aliens = aliens;
    s.bullets = [];
    s.alienDir = 1;
    s.alienMoveTimer = 0;
    if (resetShields) {
      const shields: ShieldPixel[] = [];
      const shieldCenters = [85, 190, 290, 395];
      for (const cx of shieldCenters) {
        for (let py = 0; py < 5; py++) {
          for (let px = 0; px < 8; px++) {
            if (py === 0 && (px === 0 || px === 7)) continue;
            if (py === 4 && px >= 2 && px <= 5) continue;
            shields.push({ x: cx - 16 + px * 4, y: 274 + py * 4, alive: true });
          }
        }
      }
      s.shields = shields;
    }
  };

  const startGame = () => {
    const cfg = configRef.current;
    const initLives = readStat(cfg, 'space-invaders', 'startingLives', 3);
    const s = stateRef.current;
    s.phase = 'PLAYING';
    s.score = 0;
    s.lives = initLives;
    s.wave = 1;
    s.playerX = W / 2 - 14;
    s.ufo = { active: false, x: 0, dir: 1, timer: 420 };
    s.hitFlash = 0;
    buildWave(1, true);
    setPhase('PLAYING');
    setLives(initLives);
    setWave(1);
    onScoreChange(0);
    onStateChange?.('PLAYING');
    retroAudio.playStart();
  };

  useEffect(() => {
    if (restartSignal > 0) {
      startGame();
    }
  }, [restartSignal]);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
      if (
        ['ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) &&
        stateRef.current.phase === 'PLAYING'
      ) {
        e.preventDefault();
      }
      if ((e.code === 'Enter' || e.code === 'Space') && stateRef.current.phase !== 'PLAYING') {
        e.preventDefault();
        startGame();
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

    const drawAlienSprite = (x: number, y: number, row: number, frame: number) => {
      ctx.fillStyle = row === 0 ? '#F59E0B' : row <= 2 ? '#38BDF8' : '#34D399';
      // 11x8 bitmap scaled 2x
      const pattern =
        row === 0
          ? frame === 0
            ? [0x18, 0x3c, 0x7e, 0xdb, 0xff, 0x24, 0x5a, 0xa5]
            : [0x18, 0x3c, 0x7e, 0xdb, 0xff, 0x5a, 0x81, 0x42]
          : row <= 2
            ? frame === 0
              ? [0x42, 0x24, 0x7e, 0xdb, 0xff, 0xff, 0xa5, 0x24]
              : [0x42, 0xa5, 0xff, 0xdb, 0xff, 0x7e, 0x24, 0x42]
            : frame === 0
              ? [0x3c, 0x7e, 0xff, 0xdb, 0xff, 0x66, 0x3c, 0x42]
              : [0x3c, 0x7e, 0xff, 0xdb, 0xff, 0x5a, 0x81, 0x24];

      for (let py = 0; py < 8; py++) {
        for (let px = 0; px < 8; px++) {
          if (pattern[py] & (0x80 >> px)) {
            ctx.fillRect(x + px * 2.5, y + py * 2, 2.5, 2);
          }
        }
      }
    };

    const loop = () => {
      const s = stateRef.current;
      const v = virtualRef.current;
      const k = keysRef.current;

      if (s.phase === 'PLAYING' && !isPaused) {
        const cfg = configRef.current;
        const playerSpeed = readStat(cfg, 'space-invaders', 'playerSpeed', 1.0);
        const enemySpeed = readStat(cfg, 'space-invaders', 'enemySpeed', 1.0);
        const fireRate = readStat(cfg, 'space-invaders', 'fireRate', 1.0);
        const scoreMult = readStat(cfg, 'space-invaders', 'scoreMultiplier', 1.0);

        // Player movement
        const moveLeft = k['ArrowLeft'] || k['KeyA'] || v.LEFT;
        const moveRight = k['ArrowRight'] || k['KeyD'] || v.RIGHT;
        const shoot = k['Space'] || k['KeyX'] || k['KeyZ'] || v.A;

        if (moveLeft) s.playerX = Math.max(16, s.playerX - 3.4 * playerSpeed);
        if (moveRight) s.playerX = Math.min(W - 44, s.playerX + 3.4 * playerSpeed);

        if (s.playerCooldown > 0) s.playerCooldown--;
        const maxPlayerBullets = fireRate >= 1.5 ? 3 : 2;
        if (
          shoot &&
          s.playerCooldown === 0 &&
          s.bullets.filter((b) => b.fromPlayer).length < maxPlayerBullets
        ) {
          s.bullets.push({ x: s.playerX + 13, y: 318, vy: -6.5, fromPlayer: true });
          s.playerCooldown = Math.max(5, Math.round(14 / fireRate));
          retroAudio.playShoot();
        }

        // UFO logic
        if (!s.ufo.active) {
          s.ufo.timer--;
          if (s.ufo.timer <= 0) {
            s.ufo.active = true;
            s.ufo.dir = Math.random() < 0.5 ? 1 : -1;
            s.ufo.x = s.ufo.dir === 1 ? -32 : W + 4;
            s.ufo.timer = 650;
          }
        } else {
          s.ufo.x += s.ufo.dir * 2;
          if (s.ufo.x < -40 || s.ufo.x > W + 40) {
            s.ufo.active = false;
          }
        }

        // Alien marching tempo scales with remaining count and enemySpeed
        const aliveAliens = s.aliens.filter((a) => a.alive);
        const baseStep = Math.max(4, Math.floor(aliveAliens.length * 0.65) - (s.wave - 1) * 2);
        const stepInterval = Math.max(2, Math.round(baseStep / enemySpeed));
        s.alienMoveTimer++;

        if (s.alienMoveTimer >= stepInterval) {
          s.alienMoveTimer = 0;
          s.alienAnimFrame = 1 - s.alienAnimFrame;
          retroAudio.playTone(s.alienAnimFrame === 0 ? 110 : 92, 0.04, 'square', 0.1);

          let hitEdge = false;
          for (const a of aliveAliens) {
            const nx = a.x + s.alienDir * 7;
            if (nx <= 10 || nx + a.w >= W - 10) {
              hitEdge = true;
              break;
            }
          }
          if (hitEdge) {
            s.alienDir *= -1;
            for (const a of aliveAliens) {
              a.y += 12;
              if (a.y + a.h >= 274) {
                s.phase = 'GAME_OVER';
              }
            }
          } else {
            for (const a of aliveAliens) {
              a.x += s.alienDir * 7;
            }
          }

          // Random enemy shot from bottom-most aliens
          if (aliveAliens.length > 0 && Math.random() < (0.36 + s.wave * 0.05) * Math.min(1.4, enemySpeed)) {
            const shooter = aliveAliens[Math.floor(Math.random() * aliveAliens.length)];
            s.bullets.push({
              x: shooter.x + 10,
              y: shooter.y + 16,
              vy: (3.4 + s.wave * 0.25) * enemySpeed,
              fromPlayer: false,
            });
          }
        }

        // Update bullets & collisions
        const nextBullets: Bullet[] = [];
        for (const b of s.bullets) {
          b.y += b.vy;
          if (b.y < 10 || b.y > H - 10) continue;

          let consumed = false;

          // Check shields
          for (const sh of s.shields) {
            if (!sh.alive) continue;
            if (b.x >= sh.x && b.x <= sh.x + 4 && b.y >= sh.y && b.y <= sh.y + 4) {
              sh.alive = false;
              consumed = true;
              break;
            }
          }
          if (consumed) continue;

          if (b.fromPlayer) {
            // Check UFO
            if (
              s.ufo.active &&
              b.x >= s.ufo.x &&
              b.x <= s.ufo.x + 28 &&
              b.y >= 18 &&
              b.y <= 30
            ) {
              s.ufo.active = false;
              s.score += Math.round(150 * scoreMult);
              onScoreChange(s.score);
              retroAudio.playPowerUp();
              consumed = true;
            }
            // Check aliens
            if (!consumed) {
              for (const a of s.aliens) {
                if (!a.alive) continue;
                if (b.x >= a.x && b.x <= a.x + a.w && b.y >= a.y && b.y <= a.y + a.h) {
                  a.alive = false;
                  const pts = a.row === 0 ? 30 : a.row <= 2 ? 20 : 10;
                  s.score += Math.round(pts * scoreMult);
                  onScoreChange(s.score);
                  retroAudio.playHit();
                  consumed = true;
                  break;
                }
              }
            }
          } else {
            // Check player hit
            if (b.x >= s.playerX && b.x <= s.playerX + 28 && b.y >= 322 && b.y <= 336) {
              consumed = true;
              s.lives -= 1;
              s.hitFlash = 18;
              setLives(s.lives);
              retroAudio.playExplosion();
              if (s.lives <= 0) {
                s.phase = 'GAME_OVER';
              }
            }
          }

          if (!consumed) nextBullets.push(b);
        }
        s.bullets = nextBullets;

        // Next wave check
        if (s.phase === 'PLAYING' && s.aliens.every((a) => !a.alive)) {
          s.wave += 1;
          setWave(s.wave);
          s.score += Math.round(100 * scoreMult);
          onScoreChange(s.score);
          buildWave(s.wave, false);
          retroAudio.playPowerUp();
        }

        if (s.phase === 'GAME_OVER') {
          setPhase('GAME_OVER');
          onStateChange?.('GAME_OVER');
          onGameOver(s.score);
          retroAudio.playGameOver();
        }

        if (s.hitFlash > 0) s.hitFlash--;
      }

      // Render frame
      ctx.fillStyle = s.hitFlash > 0 && s.hitFlash % 4 < 2 ? '#2A0E0E' : '#090B0F';
      ctx.fillRect(0, 0, W, H);

      // Subtle starfield
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      for (let i = 0; i < 28; i++) {
        const sx = (i * 73 + 19) % W;
        const sy = (i * 47 + 31) % (H - 40);
        ctx.fillRect(sx, sy, 1.5, 1.5);
      }

      // UFO
      if (s.ufo.active) {
        ctx.fillStyle = '#E53935';
        ctx.fillRect(s.ufo.x + 6, 18, 16, 4);
        ctx.fillRect(s.ufo.x, 22, 28, 6);
        ctx.fillStyle = '#FCD34D';
        ctx.fillRect(s.ufo.x + 5, 24, 4, 2);
        ctx.fillRect(s.ufo.x + 12, 24, 4, 2);
        ctx.fillRect(s.ufo.x + 19, 24, 4, 2);
      }

      // Aliens
      for (const a of s.aliens) {
        if (a.alive) {
          drawAlienSprite(a.x, a.y, a.row, s.alienAnimFrame);
        }
      }

      // Shields
      ctx.fillStyle = '#22C55E';
      for (const sh of s.shields) {
        if (sh.alive) {
          ctx.fillRect(sh.x, sh.y, 4, 4);
        }
      }

      // Player cannon
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(s.playerX + 12, 318, 4, 6);
      ctx.fillRect(s.playerX + 4, 324, 20, 5);
      ctx.fillRect(s.playerX, 329, 28, 6);

      // Bullets
      for (const b of s.bullets) {
        ctx.fillStyle = b.fromPlayer ? '#FDE047' : '#F87171';
        ctx.fillRect(b.x - 1, b.y, 3, 8);
      }

      // Bottom ground line
      ctx.fillStyle = '#22C55E';
      ctx.fillRect(12, 344, W - 24, 2);

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isPaused, onGameOver, onScoreChange, onStateChange]);

  return (
    <div className="relative flex flex-col items-center justify-center w-full gap-2">
      <div className="flex items-center justify-between w-full max-w-[540px] text-xs text-zinc-400 px-1 font-mono-num">
        <span>WAVE {wave}</span>
        <span>LIVES: {'▲ '.repeat(Math.max(0, lives)).trim() || '0'}</span>
      </div>

      <div className="relative w-full max-w-[540px] aspect-[4/3] bg-[#090B0F] rounded-lg overflow-hidden border border-white/10">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className={`w-full h-full object-contain ${pixelCrisp ? 'pixelated' : ''}`}
        />

        {phase === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-6 text-center gap-4">
            <h3 className="text-2xl font-bold text-white tracking-tight">갤럭틱 인베이더 78</h3>
            <p className="text-sm text-zinc-300 max-w-sm">
              방어 벙커를 지키며 하강하는 외계 함대를 모두 격추하세요. 남은 적이 줄어들수록 함대의 이동 속도가 빨라집니다.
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
              최종 점수: {stateRef.current.score.toLocaleString()}점 · 도달 웨이브 {wave}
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
