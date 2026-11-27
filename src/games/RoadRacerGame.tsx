import React, { useEffect, useRef, useState } from 'react';
import { GameComponentProps, GameState } from '../types/game';
import { retroAudio } from '../utils/audio';
import { readStat } from '../utils/gameConfig';

const W = 400;
const H = 460;
const ROAD_LEFT = 76;
const ROAD_RIGHT = 324;

interface TrafficCar {
  x: number;
  y: number;
  w: number;
  h: number;
  speed: number;
  color: string;
  isFuel?: boolean;
}

const CAR_COLORS = ['#38BDF8', '#FACC15', '#A855F7', '#FB923C'];

export const RoadRacerGame: React.FC<GameComponentProps> = ({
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
  const [fuel, setFuel] = useState(100);
  const [speedKmh, setSpeedKmh] = useState(120);

  const keysRef = useRef<Record<string, boolean>>({});
  const virtualRef = useRef(virtualInput);
  virtualRef.current = virtualInput;
  const configRef = useRef(gameConfig);
  configRef.current = gameConfig;

  const stateRef = useRef({
    phase: 'TITLE_MENU' as GameState,
    px: W / 2 - 14,
    py: H - 76,
    fuel: 100,
    speed: 4.5,
    roadOffset: 0,
    score: 0,
    invuln: 0,
    traffic: [] as TrafficCar[],
    spawnTimer: 0,
  });

  const startGame = () => {
    const cfg = configRef.current;
    const initFuel = readStat(cfg, 'road-racer', 'initialFuel', 100);
    const s = stateRef.current;
    s.phase = 'PLAYING';
    s.px = W / 2 - 14;
    s.py = H - 76;
    s.fuel = initFuel;
    s.speed = 4.6;
    s.score = 0;
    s.invuln = 30;
    s.traffic = [];
    s.spawnTimer = 25;
    setPhase('PLAYING');
    setFuel(initFuel);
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

      const pSpeed = readStat(cfg, 'road-racer', 'playerSpeed', 1.0);
      const eSpeed = readStat(cfg, 'road-racer', 'enemySpeed', 1.0);
      const scoreMult = readStat(cfg, 'road-racer', 'scoreMultiplier', 1.0);

      if (s.phase === 'PLAYING' && !isPaused) {
        if (s.invuln > 0) s.invuln--;

        const turbo = k['ArrowUp'] || k['KeyW'] || k['Space'] || v.UP || v.A;
        const brake = k['ArrowDown'] || k['KeyS'] || v.DOWN;
        const targetSpd = (turbo ? 7.6 : brake ? 3.0 : 5.0) * pSpeed;
        s.speed += (targetSpd - s.speed) * 0.08;
        setSpeedKmh(Math.round(s.speed * 32));

        if (k['ArrowLeft'] || k['KeyA'] || v.LEFT) {
          s.px = Math.max(ROAD_LEFT + 8, s.px - 4.2 * pSpeed);
        }
        if (k['ArrowRight'] || k['KeyD'] || v.RIGHT) {
          s.px = Math.min(ROAD_RIGHT - 36, s.px + 4.2 * pSpeed);
        }

        s.roadOffset = (s.roadOffset + s.speed * 1.6) % 44;
        s.fuel -= (0.048 + (turbo ? 0.02 : 0)) * eSpeed;
        setFuel(Math.max(0, Math.round(s.fuel)));

        s.score += Math.round(s.speed * 0.45 * scoreMult);
        onScoreChange(s.score);

        // Spawn traffic & fuel cans
        s.spawnTimer--;
        if (s.spawnTimer <= 0) {
          const lane = Math.floor(Math.random() * 4);
          const lx = ROAD_LEFT + 14 + lane * 58;
          const isFuel = Math.random() < 0.16;
          s.traffic.push({
            x: lx,
            y: -52,
            w: isFuel ? 22 : 28,
            h: isFuel ? 26 : 44,
            speed: isFuel ? 1.0 : (1.5 + Math.random() * 1.4) * eSpeed,
            color: isFuel ? '#22C55E' : CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)],
            isFuel,
          });
          s.spawnTimer = Math.max(18, Math.round(38 / eSpeed));
        }

        const nextTraffic: TrafficCar[] = [];
        for (const car of s.traffic) {
          car.y += s.speed * 1.25 - car.speed;
          if (car.y > H + 60) continue;

          const overlap =
            s.px < car.x + car.w - 3 &&
            s.px + 28 > car.x + 3 &&
            s.py < car.y + car.h - 3 &&
            s.py + 44 > car.y + 3;

          if (overlap) {
            if (car.isFuel) {
              s.fuel = Math.min(150, s.fuel + 28);
              s.score += Math.round(120 * scoreMult);
              onScoreChange(s.score);
              retroAudio.playPowerUp();
              continue;
            } else if (s.invuln === 0) {
              s.fuel -= 24;
              s.invuln = 55;
              s.speed = 2.4;
              retroAudio.playExplosion();
            }
          }
          nextTraffic.push(car);
        }
        s.traffic = nextTraffic;

        if (s.fuel <= 0) {
          s.phase = 'GAME_OVER';
          setPhase('GAME_OVER');
          onStateChange?.('GAME_OVER');
          onGameOver(s.score);
          retroAudio.playGameOver();
        }
      }

      // Render road
      ctx.fillStyle = '#0F1A14';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#1D2028';
      ctx.fillRect(ROAD_LEFT, 0, ROAD_RIGHT - ROAD_LEFT, H);

      // Shoulders
      ctx.fillStyle = '#E53935';
      for (let y = -44; y < H; y += 44) {
        const sy = y + s.roadOffset;
        ctx.fillStyle = Math.floor((y + 44) / 44) % 2 === 0 ? '#E53935' : '#F4F4F0';
        ctx.fillRect(ROAD_LEFT - 6, sy, 6, 22);
        ctx.fillRect(ROAD_RIGHT, sy, 6, 22);
      }

      // Lane stripes
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      for (let lane = 1; lane <= 3; lane++) {
        const lx = ROAD_LEFT + lane * 62;
        for (let y = -44; y < H; y += 44) {
          ctx.fillRect(lx - 1.5, y + s.roadOffset, 3, 20);
        }
      }

      // Traffic & fuel
      for (const car of s.traffic) {
        if (car.isFuel) {
          ctx.fillStyle = '#22C55E';
          ctx.fillRect(car.x, car.y, car.w, car.h);
          ctx.fillStyle = '#052E16';
          ctx.font = '700 11px JetBrains Mono, monospace';
          ctx.fillText('F', car.x + 7, car.y + 17);
        } else {
          ctx.fillStyle = car.color;
          ctx.fillRect(car.x, car.y, car.w, car.h);
          ctx.fillStyle = '#0F172A';
          ctx.fillRect(car.x + 4, car.y + 8, car.w - 8, 10);
          ctx.fillRect(car.x + 4, car.y + 28, car.w - 8, 8);
        }
      }

      // Player coupe
      if (s.invuln === 0 || Math.floor(s.invuln / 4) % 2 === 0) {
        ctx.fillStyle = '#E53935';
        ctx.fillRect(s.px, s.py, 28, 44);
        ctx.fillStyle = '#F4F4F0';
        ctx.fillRect(s.px + 11, s.py + 2, 6, 40);
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(s.px + 4, s.py + 10, 20, 10);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isPaused, onGameOver, onScoreChange, onStateChange]);

  return (
    <div className="relative flex flex-col items-center justify-center w-full gap-2">
      <div className="flex items-center justify-between w-full max-w-[420px] text-xs text-zinc-400 px-1 font-mono-num">
        <span>SPEED: {speedKmh} km/h</span>
        <span className={fuel <= 25 ? 'text-red-400 font-semibold' : 'text-emerald-400'}>
          FUEL: {fuel}%
        </span>
      </div>

      <div className="relative w-full max-w-[420px] aspect-[400/460] bg-[#0F1A14] rounded-lg overflow-hidden border border-white/10">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className={`w-full h-full object-contain ${pixelCrisp ? 'pixelated' : ''}`}
        />

        {phase === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-6 text-center gap-4">
            <h3 className="text-2xl font-bold text-white">랠리 스카이라인 84</h3>
            <p className="text-sm text-zinc-300 max-w-xs">
              고속도로 차량을 추월하며 녹색 연료통(F)을 보급하세요. ↑ 또는 Space 키로 가속할 수 있습니다.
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
            <h3 className="text-2xl font-bold text-white">주행 종료</h3>
            <p className="text-sm text-zinc-300 font-mono-num">
              주행 점수: {stateRef.current.score.toLocaleString()}점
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
