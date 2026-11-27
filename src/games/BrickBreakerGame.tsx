import React, { useEffect, useRef, useState } from 'react';
import { GameComponentProps, GameState } from '../types/game';
import { retroAudio } from '../utils/audio';
import { readStat } from '../utils/gameConfig';

const W = 480;
const H = 360;

interface Brick {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  color: string;
}

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface Capsule {
  x: number;
  y: number;
  kind: 'wide' | 'multi';
}

const ROW_COLORS = ['#EF4444', '#F59E0B', '#22C55E', '#38BDF8', '#A855F7'];

export const BrickBreakerGame: React.FC<GameComponentProps> = ({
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
  const [lives, setLives] = useState(() => readStat(gameConfig, 'brick-breaker', 'startingLives', 3));
  const [stage, setStage] = useState(1);

  const keysRef = useRef<Record<string, boolean>>({});
  const virtualRef = useRef(virtualInput);
  virtualRef.current = virtualInput;
  const configRef = useRef(gameConfig);
  configRef.current = gameConfig;

  const stateRef = useRef({
    phase: 'TITLE_MENU' as GameState,
    paddleX: W / 2 - 42,
    paddleW: 84,
    wideTimer: 0,
    balls: [{ x: W / 2, y: H - 46, vx: 3.1, vy: -3.5 }] as Ball[],
    bricks: [] as Brick[],
    capsules: [] as Capsule[],
    lives: 3,
    stage: 1,
    score: 0,
  });

  const buildBricks = (stageNum: number) => {
    const bricks: Brick[] = [];
    const cols = 9;
    const rows = 5;
    const bw = 46;
    const bh = 16;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (stageNum % 2 === 0 && (r + c) % 5 === 0) continue;
        bricks.push({
          x: 20 + c * (bw + 3),
          y: 44 + r * (bh + 4),
          w: bw,
          h: bh,
          hp: r === 0 ? 2 : 1,
          color: ROW_COLORS[r],
        });
      }
    }
    stateRef.current.bricks = bricks;
    stateRef.current.capsules = [];
  };

  const resetBall = () => {
    const cfg = configRef.current;
    const ballMult = readStat(cfg, 'brick-breaker', 'enemySpeed', 1.0);
    const s = stateRef.current;
    s.paddleX = W / 2 - s.paddleW / 2;
    s.balls = [
      {
        x: W / 2,
        y: H - 46,
        vx: (Math.random() < 0.5 ? -1 : 1) * 3.1 * ballMult,
        vy: -3.6 * ballMult,
      },
    ];
  };

  const startGame = () => {
    const cfg = configRef.current;
    const initLives = readStat(cfg, 'brick-breaker', 'startingLives', 3);
    const basePaddleW = readStat(cfg, 'brick-breaker', 'paddleWidth', 84);
    const s = stateRef.current;
    s.phase = 'PLAYING';
    s.lives = initLives;
    s.stage = 1;
    s.score = 0;
    s.paddleW = basePaddleW;
    s.wideTimer = 0;
    buildBricks(1);
    resetBall();
    setPhase('PLAYING');
    setLives(initLives);
    setStage(1);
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
      } else if (stateRef.current.phase === 'PLAYING' && ['ArrowLeft', 'ArrowRight'].includes(e.code)) {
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

      if (s.phase === 'PLAYING' && !isPaused) {
        const cfg = configRef.current;
        const basePaddleW = readStat(cfg, 'brick-breaker', 'paddleWidth', 84);
        const paddleSpeed = readStat(cfg, 'brick-breaker', 'playerSpeed', 1.0);
        const ballMult = readStat(cfg, 'brick-breaker', 'enemySpeed', 1.0);
        const scoreMult = readStat(cfg, 'brick-breaker', 'scoreMultiplier', 1.0);

        if (s.wideTimer > 0) {
          s.wideTimer--;
          if (s.wideTimer === 0) s.paddleW = basePaddleW;
        } else if (s.paddleW !== basePaddleW) {
          s.paddleW = basePaddleW;
        }

        if (k['ArrowLeft'] || k['KeyA'] || v.LEFT) {
          s.paddleX = Math.max(8, s.paddleX - 5.8 * paddleSpeed);
        }
        if (k['ArrowRight'] || k['KeyD'] || v.RIGHT) {
          s.paddleX = Math.min(W - s.paddleW - 8, s.paddleX + 5.8 * paddleSpeed);
        }

        // Capsules
        s.capsules = s.capsules.filter((c) => {
          c.y += 2.2;
          if (
            c.x >= s.paddleX &&
            c.x <= s.paddleX + s.paddleW &&
            c.y >= H - 30 &&
            c.y <= H - 16
          ) {
            if (c.kind === 'wide') {
              s.paddleW = Math.min(180, Math.round(basePaddleW * 1.45));
              s.wideTimer = 600;
            } else if (s.balls.length < 4 && s.balls[0]) {
              const b = s.balls[0];
              s.balls.push({ x: b.x, y: b.y, vx: -b.vx, vy: b.vy });
              s.balls.push({ x: b.x, y: b.y, vx: b.vx * 0.6, vy: -Math.abs(b.vy) });
            }
            retroAudio.playPowerUp();
            return false;
          }
          return c.y < H + 10;
        });

        // Balls physics
        const survivingBalls: Ball[] = [];
        for (const b of s.balls) {
          b.x += b.vx;
          b.y += b.vy;

          if (b.x <= 6) {
            b.x = 6;
            b.vx = Math.abs(b.vx);
            retroAudio.playTone(300, 0.03, 'square', 0.1);
          } else if (b.x >= W - 6) {
            b.x = W - 6;
            b.vx = -Math.abs(b.vx);
            retroAudio.playTone(300, 0.03, 'square', 0.1);
          }
          if (b.y <= 6) {
            b.y = 6;
            b.vy = Math.abs(b.vy);
            retroAudio.playTone(340, 0.03, 'square', 0.1);
          }

          // Paddle bounce
          if (
            b.vy > 0 &&
            b.y >= H - 30 &&
            b.y <= H - 16 &&
            b.x >= s.paddleX - 4 &&
            b.x <= s.paddleX + s.paddleW + 4
          ) {
            const hitRatio = (b.x - (s.paddleX + s.paddleW / 2)) / (s.paddleW / 2);
            b.vx = hitRatio * 4.6 * ballMult;
            b.vy = -Math.max(3.2 * ballMult, Math.abs(b.vy));
            b.y = H - 31;
            retroAudio.playTone(480, 0.04, 'triangle', 0.18);
          }

          // Brick hit
          for (let i = s.bricks.length - 1; i >= 0; i--) {
            const br = s.bricks[i];
            if (b.x >= br.x - 4 && b.x <= br.x + br.w + 4 && b.y >= br.y - 4 && b.y <= br.y + br.h + 4) {
              b.vy *= -1;
              br.hp--;
              if (br.hp <= 0) {
                s.bricks.splice(i, 1);
                s.score += Math.round(25 * scoreMult);
                onScoreChange(s.score);
                retroAudio.playHit();
                if (Math.random() < 0.14) {
                  s.capsules.push({
                    x: br.x + br.w / 2,
                    y: br.y + br.h / 2,
                    kind: Math.random() < 0.55 ? 'wide' : 'multi',
                  });
                }
              } else {
                retroAudio.playTone(620, 0.04, 'square', 0.12);
              }
              break;
            }
          }

          if (b.y < H + 8) survivingBalls.push(b);
        }
        s.balls = survivingBalls;

        if (s.balls.length === 0) {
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
            resetBall();
          }
        } else if (s.bricks.length === 0) {
          s.stage++;
          s.score += Math.round(250 * scoreMult);
          setStage(s.stage);
          onScoreChange(s.score);
          buildBricks(s.stage);
          resetBall();
          retroAudio.playPowerUp();
        }
      }

      // Render
      ctx.fillStyle = '#0B0E14';
      ctx.fillRect(0, 0, W, H);

      for (const br of s.bricks) {
        ctx.fillStyle = br.hp === 2 ? '#CBD5E1' : br.color;
        ctx.fillRect(br.x, br.y, br.w, br.h);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(br.x, br.y, br.w, 3);
      }

      for (const c of s.capsules) {
        ctx.fillStyle = c.kind === 'wide' ? '#38BDF8' : '#F59E0B';
        ctx.fillRect(c.x - 10, c.y - 6, 20, 12);
        ctx.fillStyle = '#090B0F';
        ctx.font = '700 9px JetBrains Mono, monospace';
        ctx.fillText(c.kind === 'wide' ? 'EX' : 'M3', c.x - 6, c.y + 3);
      }

      ctx.fillStyle = '#E53935';
      ctx.fillRect(s.paddleX, H - 24, s.paddleW, 10);
      ctx.fillStyle = '#F4F4F0';
      ctx.fillRect(s.paddleX + 6, H - 24, s.paddleW - 12, 3);

      ctx.fillStyle = '#FACC15';
      for (const b of s.balls) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isPaused, onGameOver, onScoreChange, onStateChange]);

  return (
    <div className="relative flex flex-col items-center justify-center w-full gap-2">
      <div className="flex items-center justify-between w-full max-w-[540px] text-xs text-zinc-400 px-1 font-mono-num">
        <span>STAGE {stage}</span>
        <span>BALLS: {'● '.repeat(Math.max(0, lives)).trim() || '0'}</span>
      </div>

      <div className="relative w-full max-w-[540px] aspect-[4/3] bg-[#0B0E14] rounded-lg overflow-hidden border border-white/10">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className={`w-full h-full object-contain ${pixelCrisp ? 'pixelated' : ''}`}
        />

        {phase === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-6 text-center gap-4">
            <h3 className="text-2xl font-bold text-white">브릭 브레이커 86</h3>
            <p className="text-sm text-zinc-300 max-w-xs">
              좌우 패들을 움직여 공을 튕기고 모든 벽돌을 부수세요. 확장(EX)과 멀티볼(M3) 캡슐을 놓치지 마세요.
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
