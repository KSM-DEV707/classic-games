import React, { useEffect, useRef, useState } from 'react';
import { GameComponentProps, GameState } from '../types/game';
import { retroAudio } from '../utils/audio';
import { readStat } from '../utils/gameConfig';

const GRID = 20;
const CELL = 18;
const SIZE = GRID * CELL;

export const SnakeDxGame: React.FC<GameComponentProps> = ({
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
  const configWrap = readStat(gameConfig, 'snake-dx', 'wrapMode', 1) >= 0.5;
  const [wrapMode, setWrapMode] = useState(configWrap);
  const [length, setLength] = useState(4);

  const virtualRef = useRef(virtualInput);
  virtualRef.current = virtualInput;
  const configRef = useRef(gameConfig);
  configRef.current = gameConfig;

  useEffect(() => {
    setWrapMode(readStat(gameConfig, 'snake-dx', 'wrapMode', 1) >= 0.5);
  }, [gameConfig]);

  const stateRef = useRef({
    phase: 'TITLE_MENU' as GameState,
    snake: [
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
      { x: 7, y: 10 },
    ],
    dir: { x: 1, y: 0 },
    nextDir: { x: 1, y: 0 },
    food: { x: 15, y: 10 },
    bonus: null as { x: number; y: number; ttl: number } | null,
    score: 0,
    acc: 0,
    wrap: true,
  });

  stateRef.current.wrap = wrapMode;

  const spawnFood = () => {
    const s = stateRef.current;
    while (true) {
      const fx = Math.floor(Math.random() * GRID);
      const fy = Math.floor(Math.random() * GRID);
      if (!s.snake.some((seg) => seg.x === fx && seg.y === fy)) {
        s.food = { x: fx, y: fy };
        break;
      }
    }
  };

  const startGame = () => {
    const s = stateRef.current;
    s.phase = 'PLAYING';
    s.snake = [
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
      { x: 7, y: 10 },
    ];
    s.dir = { x: 1, y: 0 };
    s.nextDir = { x: 1, y: 0 };
    s.bonus = null;
    s.score = 0;
    s.acc = 0;
    spawnFood();
    setPhase('PLAYING');
    setLength(4);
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
        case 'ArrowUp':
        case 'KeyW':
          e.preventDefault();
          if (s.dir.y !== 1) s.nextDir = { x: 0, y: -1 };
          break;
        case 'ArrowDown':
        case 'KeyS':
          e.preventDefault();
          if (s.dir.y !== -1) s.nextDir = { x: 0, y: 1 };
          break;
        case 'ArrowLeft':
        case 'KeyA':
          e.preventDefault();
          if (s.dir.x !== 1) s.nextDir = { x: -1, y: 0 };
          break;
        case 'ArrowRight':
        case 'KeyD':
          e.preventDefault();
          if (s.dir.x !== -1) s.nextDir = { x: 1, y: 0 };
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

    const loop = (now: number) => {
      const dt = Math.min(60, now - lastTime);
      lastTime = now;
      const s = stateRef.current;
      const v = virtualRef.current;

      if (s.phase === 'PLAYING' && !isPaused) {
        const cfg = configRef.current;
        const speedMult = readStat(cfg, 'snake-dx', 'playerSpeed', 1.0);
        const scoreMult = readStat(cfg, 'snake-dx', 'scoreMultiplier', 1.0);

        if (v.UP && s.dir.y !== 1) s.nextDir = { x: 0, y: -1 };
        else if (v.DOWN && s.dir.y !== -1) s.nextDir = { x: 0, y: 1 };
        else if (v.LEFT && s.dir.x !== 1) s.nextDir = { x: -1, y: 0 };
        else if (v.RIGHT && s.dir.x !== -1) s.nextDir = { x: 1, y: 0 };

        const stepMs = Math.max(42, Math.round(Math.max(68, 128 - Math.floor(s.snake.length * 1.4)) / speedMult));
        s.acc += dt;
        if (s.acc >= stepMs) {
          s.acc = 0;
          s.dir = s.nextDir;
          let nx = s.snake[0].x + s.dir.x;
          let ny = s.snake[0].y + s.dir.y;

          if (s.wrap) {
            nx = (nx + GRID) % GRID;
            ny = (ny + GRID) % GRID;
          } else if (nx < 0 || nx >= GRID || ny < 0 || ny >= GRID) {
            s.phase = 'GAME_OVER';
          }

          if (s.phase === 'PLAYING' && s.snake.some((seg) => seg.x === nx && seg.y === ny)) {
            s.phase = 'GAME_OVER';
          }

          if (s.phase === 'GAME_OVER') {
            setPhase('GAME_OVER');
            onStateChange?.('GAME_OVER');
            onGameOver(s.score);
            retroAudio.playGameOver();
          } else {
            s.snake.unshift({ x: nx, y: ny });
            if (nx === s.food.x && ny === s.food.y) {
              s.score += Math.round(15 * scoreMult);
              setLength(s.snake.length);
              onScoreChange(s.score);
              retroAudio.playEat();
              spawnFood();
              if (!s.bonus && Math.random() < 0.25) {
                s.bonus = {
                  x: Math.floor(Math.random() * GRID),
                  y: Math.floor(Math.random() * GRID),
                  ttl: 45,
                };
              }
            } else if (s.bonus && nx === s.bonus.x && ny === s.bonus.y) {
              s.score += Math.round(60 * scoreMult);
              s.bonus = null;
              setLength(s.snake.length);
              onScoreChange(s.score);
              retroAudio.playPowerUp();
            } else {
              s.snake.pop();
            }

            if (s.bonus) {
              s.bonus.ttl--;
              if (s.bonus.ttl <= 0) s.bonus = null;
            }
          }
        }
      }

      // Classic LCD DMG-style olive-slate palette
      ctx.fillStyle = '#18241C';
      ctx.fillRect(0, 0, SIZE, SIZE);

      ctx.strokeStyle = 'rgba(163, 230, 53, 0.06)';
      for (let i = 1; i < GRID; i++) {
        ctx.beginPath();
        ctx.moveTo(i * CELL, 0);
        ctx.lineTo(i * CELL, SIZE);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * CELL);
        ctx.lineTo(SIZE, i * CELL);
        ctx.stroke();
      }

      // Food
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(s.food.x * CELL + 3, s.food.y * CELL + 3, CELL - 6, CELL - 6);

      if (s.bonus) {
        ctx.fillStyle = '#F43F5E';
        ctx.fillRect(s.bonus.x * CELL + 2, s.bonus.y * CELL + 2, CELL - 4, CELL - 4);
      }

      // Snake
      s.snake.forEach((seg, idx) => {
        ctx.fillStyle = idx === 0 ? '#BEF264' : '#84CC16';
        ctx.fillRect(seg.x * CELL + 1.5, seg.y * CELL + 1.5, CELL - 3, CELL - 3);
      });

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isPaused, onGameOver, onScoreChange, onStateChange]);

  return (
    <div className="relative flex flex-col items-center justify-center w-full gap-2">
      <div className="flex items-center justify-between w-full max-w-[400px] text-xs text-zinc-400 px-1 font-mono-num">
        <span>LENGTH: {length}</span>
        <button
          type="button"
          onClick={() => setWrapMode((w) => !w)}
          className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 text-zinc-300 cursor-pointer"
        >
          벽 통과: {wrapMode ? '켜짐' : '꺼짐'}
        </button>
      </div>

      <div className="relative w-full max-w-[400px] aspect-square bg-[#18241C] rounded-lg overflow-hidden border border-white/10">
        <canvas
          ref={canvasRef}
          width={SIZE}
          height={SIZE}
          className={`w-full h-full object-contain ${pixelCrisp ? 'pixelated' : ''}`}
        />

        {phase === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-6 text-center gap-4">
            <h3 className="text-2xl font-bold text-white">니블스 스네이크 97</h3>
            <p className="text-sm text-zinc-300 max-w-xs">
              먹이를 먹을수록 길어지고 빨라지는 스네이크를 조종해 자신과 부딪히지 않고 최고 길이에 도전하세요.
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
              최종 점수: {stateRef.current.score.toLocaleString()}점 · 길이 {length}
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
