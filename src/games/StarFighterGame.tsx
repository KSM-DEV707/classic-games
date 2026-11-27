import React, { useEffect, useRef, useState } from 'react';
import { GameComponentProps, GameState } from '../types/game';
import { retroAudio } from '../utils/audio';
import { readStat } from '../utils/gameConfig';

const W = 400;
const H = 480;

interface Enemy {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  kind: 'scout' | 'dive' | 'boss';
}

interface Laser {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fromPlayer: boolean;
}

interface PowerUp {
  x: number;
  y: number;
  kind: 'twin' | 'shield';
}

export const StarFighterGame: React.FC<GameComponentProps> = ({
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
  const [stage, setStage] = useState(() => readStat(gameConfig, 'star-fighter', 'startingLevel', 1));
  const [lives, setLives] = useState(() => readStat(gameConfig, 'star-fighter', 'startingLives', 3));

  const keysRef = useRef<Record<string, boolean>>({});
  const virtualRef = useRef(virtualInput);
  virtualRef.current = virtualInput;
  const configRef = useRef(gameConfig);
  configRef.current = gameConfig;

  const stateRef = useRef({
    phase: 'TITLE_MENU' as GameState,
    px: W / 2,
    py: H - 52,
    lives: 3,
    stage: 1,
    score: 0,
    twinTimer: 0,
    shieldTimer: 0,
    cooldown: 0,
    enemies: [] as Enemy[],
    lasers: [] as Laser[],
    powerUps: [] as PowerUp[],
    stars: Array.from({ length: 48 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      speed: 0.7 + Math.random() * 2.2,
    })),
    frame: 0,
  });

  const spawnStage = (stageNum: number) => {
    const s = stateRef.current;
    const enemies: Enemy[] = [];
    if (stageNum % 3 === 0) {
      enemies.push({
        x: W / 2,
        y: 78,
        vx: 1.8,
        vy: 0,
        hp: 20 + stageNum * 4,
        maxHp: 20 + stageNum * 4,
        kind: 'boss',
      });
    } else {
      const cols = 6;
      const rows = Math.min(4, 2 + Math.floor(stageNum / 2));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          enemies.push({
            x: 56 + c * 56,
            y: 52 + r * 36,
            vx: (r % 2 === 0 ? 1 : -1) * (1.1 + stageNum * 0.12),
            vy: 0,
            hp: r === 0 ? 2 : 1,
            maxHp: r === 0 ? 2 : 1,
            kind: r === 0 ? 'dive' : 'scout',
          });
        }
      }
    }
    s.enemies = enemies;
    s.lasers = [];
  };

  const startGame = () => {
    const cfg = configRef.current;
    const initLives = readStat(cfg, 'star-fighter', 'startingLives', 3);
    const startStage = readStat(cfg, 'star-fighter', 'startingLevel', 1);
    const s = stateRef.current;
    s.phase = 'PLAYING';
    s.px = W / 2;
    s.py = H - 52;
    s.lives = initLives;
    s.stage = startStage;
    s.score = 0;
    s.twinTimer = 0;
    s.shieldTimer = 0;
    s.powerUps = [];
    spawnStage(startStage);
    setPhase('PLAYING');
    setLives(initLives);
    setStage(startStage);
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

    const damagePlayer = () => {
      const s = stateRef.current;
      if (s.shieldTimer > 0) {
        s.shieldTimer = 0;
        retroAudio.playHit();
        return;
      }
      s.lives--;
      setLives(s.lives);
      retroAudio.playExplosion();
      if (s.lives <= 0) {
        s.phase = 'GAME_OVER';
        setPhase('GAME_OVER');
        onStateChange?.('GAME_OVER');
        onGameOver(s.score);
        retroAudio.playGameOver();
      }
    };

    const loop = () => {
      const s = stateRef.current;
      const k = keysRef.current;
      const v = virtualRef.current;

      // Always animate stars
      for (const st of s.stars) {
        st.y += st.speed;
        if (st.y > H) {
          st.y = 0;
          st.x = Math.random() * W;
        }
      }

      if (s.phase === 'PLAYING' && !isPaused) {
        const cfg = configRef.current;
        const playerSpeed = readStat(cfg, 'star-fighter', 'playerSpeed', 1.0);
        const enemySpeed = readStat(cfg, 'star-fighter', 'enemySpeed', 1.0);
        const fireRateMult = readStat(cfg, 'star-fighter', 'fireRate', 1.0);
        const scoreMult = readStat(cfg, 'star-fighter', 'scoreMultiplier', 1.0);

        s.frame++;
        if (s.twinTimer > 0) s.twinTimer--;
        if (s.shieldTimer > 0) s.shieldTimer--;
        if (s.cooldown > 0) s.cooldown--;

        if (k['ArrowLeft'] || k['KeyA'] || v.LEFT) s.px = Math.max(20, s.px - 4 * playerSpeed);
        if (k['ArrowRight'] || k['KeyD'] || v.RIGHT) s.px = Math.min(W - 20, s.px + 4 * playerSpeed);
        if (k['ArrowUp'] || k['KeyW'] || v.UP) s.py = Math.max(120, s.py - 3.2 * playerSpeed);
        if (k['ArrowDown'] || k['KeyS'] || v.DOWN) s.py = Math.min(H - 28, s.py + 3.2 * playerSpeed);

        if ((k['Space'] || k['KeyX'] || k['KeyZ'] || v.A) && s.cooldown === 0) {
          if (s.twinTimer > 0) {
            s.lasers.push({ x: s.px - 8, y: s.py - 12, vx: 0, vy: -8, fromPlayer: true });
            s.lasers.push({ x: s.px + 8, y: s.py - 12, vx: 0, vy: -8, fromPlayer: true });
          } else {
            s.lasers.push({ x: s.px, y: s.py - 14, vx: 0, vy: -8, fromPlayer: true });
          }
          s.cooldown = Math.max(4, Math.round(10 / fireRateMult));
          retroAudio.playShoot();
        }

        // Enemies move & shoot
        for (const e of s.enemies) {
          e.x += e.vx * enemySpeed;
          e.y += e.vy * enemySpeed;
          const margin = e.kind === 'boss' ? 48 : 22;
          if (e.x < margin || e.x > W - margin) e.vx *= -1;

          const fireRate = (e.kind === 'boss' ? 0.045 : 0.008 + s.stage * 0.002) * enemySpeed;
          if (Math.random() < fireRate) {
            if (e.kind === 'boss') {
              s.lasers.push({ x: e.x - 16, y: e.y + 22, vx: -0.9 * enemySpeed, vy: 3.6 * enemySpeed, fromPlayer: false });
              s.lasers.push({ x: e.x, y: e.y + 24, vx: 0, vy: 4.1 * enemySpeed, fromPlayer: false });
              s.lasers.push({ x: e.x + 16, y: e.y + 22, vx: 0.9 * enemySpeed, vy: 3.6 * enemySpeed, fromPlayer: false });
            } else {
              s.lasers.push({ x: e.x, y: e.y + 12, vx: 0, vy: (3.5 + s.stage * 0.15) * enemySpeed, fromPlayer: false });
            }
          }
        }

        // Powerups
        s.powerUps = s.powerUps.filter((p) => {
          p.y += 2;
          if (Math.abs(p.x - s.px) < 20 && Math.abs(p.y - s.py) < 20) {
            if (p.kind === 'twin') s.twinTimer = 500;
            else s.shieldTimer = 600;
            retroAudio.playPowerUp();
            return false;
          }
          return p.y < H + 10;
        });

        // Lasers
        const nextLasers: Laser[] = [];
        for (const l of s.lasers) {
          l.x += l.vx;
          l.y += l.vy;
          if (l.y < -10 || l.y > H + 10) continue;

          let hit = false;
          if (l.fromPlayer) {
            for (let idx = s.enemies.length - 1; idx >= 0; idx--) {
              const e = s.enemies[idx];
              const rad = e.kind === 'boss' ? 32 : 14;
              if (Math.abs(l.x - e.x) < rad && Math.abs(l.y - e.y) < rad) {
                e.hp--;
                hit = true;
                if (e.hp <= 0) {
                  s.enemies.splice(idx, 1);
                  const pts = e.kind === 'boss' ? 500 : e.kind === 'dive' ? 60 : 30;
                  s.score += Math.round(pts * scoreMult);
                  onScoreChange(s.score);
                  retroAudio.playExplosion();
                  if (Math.random() < 0.18) {
                    s.powerUps.push({
                      x: e.x,
                      y: e.y,
                      kind: Math.random() < 0.65 ? 'twin' : 'shield',
                    });
                  }
                } else {
                  retroAudio.playHit();
                }
                break;
              }
            }
          } else {
            if (Math.abs(l.x - s.px) < 13 && Math.abs(l.y - s.py) < 14) {
              hit = true;
              damagePlayer();
            }
          }
          if (!hit) nextLasers.push(l);
        }
        s.lasers = nextLasers;

        if (s.phase === 'PLAYING' && s.enemies.length === 0) {
          s.stage += 1;
          setStage(s.stage);
          spawnStage(s.stage);
          retroAudio.playPowerUp();
        }
      }

      // Render
      ctx.fillStyle = '#07090F';
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      for (const st of s.stars) {
        ctx.fillRect(st.x, st.y, 1.5, 2.5);
      }

      // Powerups
      for (const p of s.powerUps) {
        ctx.fillStyle = p.kind === 'twin' ? '#F59E0B' : '#38BDF8';
        ctx.fillRect(p.x - 8, p.y - 8, 16, 16);
        ctx.fillStyle = '#07090F';
        ctx.font = '700 10px JetBrains Mono, monospace';
        ctx.fillText(p.kind === 'twin' ? 'W' : 'S', p.x - 3, p.y + 4);
      }

      // Enemies
      for (const e of s.enemies) {
        if (e.kind === 'boss') {
          ctx.fillStyle = '#E53935';
          ctx.fillRect(e.x - 34, e.y - 16, 68, 28);
          ctx.fillStyle = '#F59E0B';
          ctx.fillRect(e.x - 20, e.y - 24, 40, 10);
          ctx.fillStyle = '#1E293B';
          ctx.fillRect(e.x - 30, e.y - 32, 60, 4);
          ctx.fillStyle = '#22C55E';
          ctx.fillRect(e.x - 30, e.y - 32, (60 * e.hp) / e.maxHp, 4);
        } else {
          ctx.fillStyle = e.kind === 'dive' ? '#F59E0B' : '#A855F7';
          ctx.beginPath();
          ctx.moveTo(e.x, e.y + 12);
          ctx.lineTo(e.x - 13, e.y - 8);
          ctx.lineTo(e.x + 13, e.y - 8);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Lasers
      for (const l of s.lasers) {
        ctx.fillStyle = l.fromPlayer ? '#38BDF8' : '#FB7185';
        ctx.fillRect(l.x - 1.5, l.y - 5, 3, 10);
      }

      // Player Starfighter
      ctx.fillStyle = '#F4F4F0';
      ctx.beginPath();
      ctx.moveTo(s.px, s.py - 16);
      ctx.lineTo(s.px - 15, s.py + 12);
      ctx.lineTo(s.px + 15, s.py + 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#E53935';
      ctx.fillRect(s.px - 4, s.py - 4, 8, 12);

      if (s.shieldTimer > 0) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(s.px, s.py, 22, 0, Math.PI * 2);
        ctx.stroke();
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isPaused, onGameOver, onScoreChange, onStateChange]);

  return (
    <div className="relative flex flex-col items-center justify-center w-full gap-2">
      <div className="flex items-center justify-between w-full max-w-[420px] text-xs text-zinc-400 px-1 font-mono-num">
        <span>STAGE {stage}</span>
        <span>LIVES: {'🚀 '.repeat(Math.max(0, lives)).trim() || '0'}</span>
      </div>

      <div className="relative w-full max-w-[420px] aspect-[5/6] bg-[#07090F] rounded-lg overflow-hidden border border-white/10">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className={`w-full h-full object-contain ${pixelCrisp ? 'pixelated' : ''}`}
        />

        {phase === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-6 text-center gap-4">
            <h3 className="text-2xl font-bold text-white">스타 파이터 81</h3>
            <p className="text-sm text-zinc-300 max-w-xs">
              트윈 레이저(W)와 실드(S) 아이템을 획득하며 3스테이지마다 등장하는 거대 전함을 격파하세요.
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
