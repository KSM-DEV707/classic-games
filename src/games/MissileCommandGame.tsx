import React, { useEffect, useRef, useState } from 'react';
import { GameComponentProps, GameState } from '../types/game';
import { retroAudio } from '../utils/audio';
import { readStat } from '../utils/gameConfig';

const W = 480;
const H = 360;

interface IncomingMissile {
  sx: number;
  sy: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface Interceptor {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface Blast {
  x: number;
  y: number;
  r: number;
  maxR: number;
  growing: boolean;
}

const CITY_XS = [72, 130, 188, 292, 350, 408];

export const MissileCommandGame: React.FC<GameComponentProps> = ({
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
  const [wave, setWave] = useState(1);
  const [ammo, setAmmo] = useState(27);

  const keysRef = useRef<Record<string, boolean>>({});
  const virtualRef = useRef(virtualInput);
  virtualRef.current = virtualInput;
  const prevVirtualARef = useRef(false);
  const configRef = useRef(gameConfig);
  configRef.current = gameConfig;

  const stateRef = useRef({
    phase: 'TITLE_MENU' as GameState,
    cursorX: W / 2,
    cursorY: H / 2 - 40,
    cities: [true, true, true, true, true, true],
    incoming: [] as IncomingMissile[],
    interceptors: [] as Interceptor[],
    blasts: [] as Blast[],
    wave: 1,
    ammo: 27,
    toSpawn: 0,
    spawnTimer: 0,
    score: 0,
  });

  const startWave = (waveNum: number) => {
    const s = stateRef.current;
    const cfg = configRef.current;
    const baseAmmo = readStat(cfg, 'missile-command', 'ammoCount', 27);
    s.wave = waveNum;
    s.ammo = baseAmmo;
    s.toSpawn = 8 + waveNum * 4;
    s.spawnTimer = 20;
    s.incoming = [];
    s.interceptors = [];
    s.blasts = [];
    setWave(waveNum);
    setAmmo(baseAmmo);
  };

  const startGame = () => {
    const s = stateRef.current;
    s.phase = 'PLAYING';
    s.cities = [true, true, true, true, true, true];
    s.score = 0;
    s.cursorX = W / 2;
    s.cursorY = H / 2 - 40;
    startWave(1);
    setPhase('PLAYING');
    onScoreChange(0);
    onStateChange?.('PLAYING');
    retroAudio.playStart();
  };

  useEffect(() => {
    if (restartSignal > 0) startGame();
  }, [restartSignal]);

  const fireAt = (tx: number, ty: number) => {
    const s = stateRef.current;
    if (s.phase !== 'PLAYING' || isPaused || s.ammo <= 0) return;
    const clampedY = Math.min(H - 42, Math.max(20, ty));
    const bases = [36, W / 2, W - 36];
    const originX = bases.reduce((best, bx) =>
      Math.abs(bx - tx) < Math.abs(best - tx) ? bx : best
    );
    const originY = H - 24;
    const dx = tx - originX;
    const dy = clampedY - originY;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const spd = 7.5;
    s.interceptors.push({
      sx: originX,
      sy: originY,
      tx,
      ty: clampedY,
      x: originX,
      y: originY,
      vx: (dx / dist) * spd,
      vy: (dy / dist) * spd,
    });
    s.ammo--;
    setAmmo(s.ammo);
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
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
          e.preventDefault();
        }
        if (e.code === 'Space' || e.code === 'KeyX') {
          fireAt(stateRef.current.cursorX, stateRef.current.cursorY);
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

    const loop = () => {
      const s = stateRef.current;
      const k = keysRef.current;
      const v = virtualRef.current;
      const cfg = configRef.current;

      const eSpeed = readStat(cfg, 'missile-command', 'enemySpeed', 1.0);
      const radiusMult = readStat(cfg, 'missile-command', 'fireRate', 1.0);
      const scoreMult = readStat(cfg, 'missile-command', 'scoreMultiplier', 1.0);

      if (s.phase === 'PLAYING' && !isPaused) {
        if (k['ArrowLeft'] || k['KeyA'] || v.LEFT) s.cursorX = Math.max(12, s.cursorX - 4.8);
        if (k['ArrowRight'] || k['KeyD'] || v.RIGHT) s.cursorX = Math.min(W - 12, s.cursorX + 4.8);
        if (k['ArrowUp'] || k['KeyW'] || v.UP) s.cursorY = Math.max(20, s.cursorY - 4.8);
        if (k['ArrowDown'] || k['KeyS'] || v.DOWN) s.cursorY = Math.min(H - 42, s.cursorY + 4.8);

        if (v.A && !prevVirtualARef.current) {
          fireAt(s.cursorX, s.cursorY);
        }
        prevVirtualARef.current = v.A;

        // Spawn enemy missiles
        if (s.toSpawn > 0) {
          s.spawnTimer--;
          if (s.spawnTimer <= 0) {
            const activeCities = CITY_XS.filter((_, i) => s.cities[i]);
            const targetX =
              activeCities.length > 0
                ? activeCities[Math.floor(Math.random() * activeCities.length)]
                : Math.random() * W;
            const startX = 20 + Math.random() * (W - 40);
            const dx = targetX - startX;
            const dy = H - 20;
            const dist = Math.hypot(dx, dy);
            const spd = (0.85 + s.wave * 0.14) * eSpeed;
            s.incoming.push({
              sx: startX,
              sy: 0,
              x: startX,
              y: 0,
              vx: (dx / dist) * spd,
              vy: (dy / dist) * spd,
            });
            s.toSpawn--;
            s.spawnTimer = Math.max(18, Math.round((56 - s.wave * 4) / eSpeed));
          }
        }

        // Interceptors
        const nextInterceptors: Interceptor[] = [];
        for (const ic of s.interceptors) {
          ic.x += ic.vx;
          ic.y += ic.vy;
          if (Math.hypot(ic.tx - ic.x, ic.ty - ic.y) <= 8) {
            s.blasts.push({
              x: ic.tx,
              y: ic.ty,
              r: 4,
              maxR: 34 * radiusMult,
              growing: true,
            });
            retroAudio.playExplosion();
          } else {
            nextInterceptors.push(ic);
          }
        }
        s.interceptors = nextInterceptors;

        // Blasts
        const nextBlasts: Blast[] = [];
        for (const bl of s.blasts) {
          if (bl.growing) {
            bl.r += 1.6;
            if (bl.r >= bl.maxR) bl.growing = false;
          } else {
            bl.r -= 1.1;
          }
          if (bl.r > 1) nextBlasts.push(bl);
        }
        s.blasts = nextBlasts;

        // Incoming missiles
        const nextIncoming: IncomingMissile[] = [];
        for (const m of s.incoming) {
          m.x += m.vx;
          m.y += m.vy;

          const hitBlast = s.blasts.some((bl) => Math.hypot(m.x - bl.x, m.y - bl.y) <= bl.r);
          if (hitBlast) {
            s.score += Math.round(25 * scoreMult);
            onScoreChange(s.score);
            continue;
          }

          if (m.y >= H - 22) {
            CITY_XS.forEach((cx, idx) => {
              if (s.cities[idx] && Math.abs(m.x - cx) < 22) {
                s.cities[idx] = false;
                retroAudio.playExplosion();
              }
            });
            continue;
          }
          nextIncoming.push(m);
        }
        s.incoming = nextIncoming;

        if (s.cities.every((c) => !c)) {
          s.phase = 'GAME_OVER';
          setPhase('GAME_OVER');
          onStateChange?.('GAME_OVER');
          onGameOver(s.score);
          retroAudio.playGameOver();
        } else if (s.toSpawn === 0 && s.incoming.length === 0 && s.blasts.length === 0) {
          const surviving = s.cities.filter(Boolean).length;
          s.score += Math.round((surviving * 100 + s.ammo * 5) * scoreMult);
          onScoreChange(s.score);
          startWave(s.wave + 1);
          retroAudio.playPowerUp();
        }
      }

      // Render night sky
      ctx.fillStyle = '#070912';
      ctx.fillRect(0, 0, W, H);

      // Ground
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(0, H - 18, W, 18);

      // Cities
      CITY_XS.forEach((cx, idx) => {
        if (s.cities[idx]) {
          ctx.fillStyle = '#38BDF8';
          ctx.fillRect(cx - 12, H - 30, 6, 12);
          ctx.fillRect(cx - 4, H - 36, 8, 18);
          ctx.fillRect(cx + 6, H - 28, 6, 10);
        }
      });

      // Defense batteries
      for (const bx of [36, W / 2, W - 36]) {
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.moveTo(bx - 12, H - 18);
        ctx.lineTo(bx, H - 30);
        ctx.lineTo(bx + 12, H - 18);
        ctx.closePath();
        ctx.fill();
      }

      // Incoming trails
      for (const m of s.incoming) {
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(m.sx, m.sy);
        ctx.lineTo(m.x, m.y);
        ctx.stroke();
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(m.x - 2, m.y - 2, 4, 4);
      }

      // Interceptors
      for (const ic of s.interceptors) {
        ctx.strokeStyle = '#60A5FA';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(ic.sx, ic.sy);
        ctx.lineTo(ic.x, ic.y);
        ctx.stroke();
      }

      // Blasts
      for (const bl of s.blasts) {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.beginPath();
        ctx.arc(bl.x, bl.y, bl.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Crosshair
      ctx.strokeStyle = '#F4F4F0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(s.cursorX - 7, s.cursorY);
      ctx.lineTo(s.cursorX + 7, s.cursorY);
      ctx.moveTo(s.cursorX, s.cursorY - 7);
      ctx.lineTo(s.cursorX, s.cursorY + 7);
      ctx.stroke();

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isPaused, onGameOver, onScoreChange, onStateChange]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    stateRef.current.cursorX = x;
    stateRef.current.cursorY = y;
    fireAt(x, y);
  };

  return (
    <div className="relative flex flex-col items-center justify-center w-full gap-2">
      <div className="flex items-center justify-between w-full max-w-[540px] text-xs text-zinc-400 px-1 font-mono-num">
        <span>WAVE {wave}</span>
        <span>요격탄: {ammo}발</span>
      </div>

      <div className="relative w-full max-w-[540px] aspect-[4/3] bg-[#070912] rounded-lg overflow-hidden border border-white/10">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onClick={handleCanvasClick}
          className={`w-full h-full object-contain cursor-crosshair ${pixelCrisp ? 'pixelated' : ''}`}
        />

        {phase === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-6 text-center gap-4">
            <h3 className="text-2xl font-bold text-white">미사일 커맨드 80</h3>
            <p className="text-sm text-zinc-300 max-w-xs">
              화면 클릭 또는 방향키 조준 후 Space로 요격 미사일을 발사해 6개 도시를 지켜내세요.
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
            <h3 className="text-2xl font-bold text-white">방어선 붕괴</h3>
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
