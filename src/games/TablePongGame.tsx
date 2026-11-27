import React, { useEffect, useRef, useState } from 'react';
import { GameComponentProps, GameState } from '../types/game';
import { retroAudio } from '../utils/audio';
import { readStat } from '../utils/gameConfig';

const W = 480;
const H = 340;

export const TablePongGame: React.FC<GameComponentProps> = ({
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
  const [twoPlayer, setTwoPlayer] = useState(false);
  const [p1Score, setP1Score] = useState(0);
  const [p2Score, setP2Score] = useState(0);
  const [winner, setWinner] = useState<string>('');

  const keysRef = useRef<Record<string, boolean>>({});
  const virtualRef = useRef(virtualInput);
  virtualRef.current = virtualInput;
  const configRef = useRef(gameConfig);
  configRef.current = gameConfig;

  const stateRef = useRef({
    phase: 'TITLE_MENU' as GameState,
    p1Y: H / 2 - 35,
    p2Y: H / 2 - 35,
    bx: W / 2,
    by: H / 2,
    bvx: 4.0,
    bvy: 2.3,
    s1: 0,
    s2: 0,
    rallyScore: 0,
    twoP: false,
  });

  stateRef.current.twoP = twoPlayer;

  const resetBall = (serveDir: 1 | -1) => {
    const s = stateRef.current;
    const eSpeed = readStat(configRef.current, 'table-pong', 'enemySpeed', 1.0);
    s.bx = W / 2;
    s.by = H / 2;
    s.bvx = serveDir * 3.8 * eSpeed;
    s.bvy = (Math.random() < 0.5 ? -1 : 1) * (1.8 + Math.random() * 1.4) * eSpeed;
  };

  const startGame = () => {
    const s = stateRef.current;
    const paddleH = readStat(configRef.current, 'table-pong', 'paddleWidth', 70);
    s.phase = 'PLAYING';
    s.p1Y = H / 2 - paddleH / 2;
    s.p2Y = H / 2 - paddleH / 2;
    s.s1 = 0;
    s.s2 = 0;
    s.rallyScore = 0;
    resetBall(Math.random() < 0.5 ? 1 : -1);
    setPhase('PLAYING');
    setP1Score(0);
    setP2Score(0);
    setWinner('');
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
        ['ArrowUp', 'ArrowDown'].includes(e.code)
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

      const paddleH = readStat(cfg, 'table-pong', 'paddleWidth', 70);
      const pSpeed = readStat(cfg, 'table-pong', 'playerSpeed', 1.0);
      const eSpeed = readStat(cfg, 'table-pong', 'enemySpeed', 1.0);
      const targetScore = readStat(cfg, 'table-pong', 'targetScore', 7);
      const scoreMult = readStat(cfg, 'table-pong', 'scoreMultiplier', 1.0);

      if (s.phase === 'PLAYING' && !isPaused) {
        // Player 1 (W/S, or ArrowUp/Down in 1P mode, or virtual pad)
        const p1Up = s.twoP
          ? k['KeyW'] || v.UP
          : k['KeyW'] || k['ArrowUp'] || v.UP;
        const p1Down = s.twoP
          ? k['KeyS'] || v.DOWN
          : k['KeyS'] || k['ArrowDown'] || v.DOWN;

        if (p1Up) s.p1Y = Math.max(8, s.p1Y - 5.2 * pSpeed);
        if (p1Down) s.p1Y = Math.min(H - paddleH - 8, s.p1Y + 5.2 * pSpeed);

        if (s.twoP) {
          if (k['ArrowUp']) s.p2Y = Math.max(8, s.p2Y - 5.2 * pSpeed);
          if (k['ArrowDown']) s.p2Y = Math.min(H - paddleH - 8, s.p2Y + 5.2 * pSpeed);
        } else {
          const center = s.p2Y + paddleH / 2;
          const aiSpeed = 3.6 * eSpeed;
          if (s.by < center - 6) s.p2Y = Math.max(8, s.p2Y - aiSpeed);
          else if (s.by > center + 6) s.p2Y = Math.min(H - paddleH - 8, s.p2Y + aiSpeed);
        }

        s.bx += s.bvx;
        s.by += s.bvy;

        if (s.by <= 6) {
          s.by = 6;
          s.bvy = Math.abs(s.bvy);
          retroAudio.playTone(330, 0.03, 'square', 0.12);
        } else if (s.by >= H - 6) {
          s.by = H - 6;
          s.bvy = -Math.abs(s.bvy);
          retroAudio.playTone(330, 0.03, 'square', 0.12);
        }

        // Left paddle collision
        if (s.bvx < 0 && s.bx <= 28 && s.bx >= 14 && s.by >= s.p1Y - 4 && s.by <= s.p1Y + paddleH + 4) {
          const rel = (s.by - (s.p1Y + paddleH / 2)) / (paddleH / 2);
          s.bvx = Math.min(8.5, Math.abs(s.bvx) * 1.05);
          s.bvy = rel * 4.8 * eSpeed;
          s.bx = 29;
          s.rallyScore += Math.round(25 * scoreMult);
          onScoreChange(s.rallyScore);
          retroAudio.playTone(520, 0.04, 'square', 0.18);
        }

        // Right paddle collision
        if (
          s.bvx > 0 &&
          s.bx >= W - 28 &&
          s.bx <= W - 14 &&
          s.by >= s.p2Y - 4 &&
          s.by <= s.p2Y + paddleH + 4
        ) {
          const rel = (s.by - (s.p2Y + paddleH / 2)) / (paddleH / 2);
          s.bvx = -Math.min(8.5, Math.abs(s.bvx) * 1.05);
          s.bvy = rel * 4.8 * eSpeed;
          s.bx = W - 29;
          retroAudio.playTone(440, 0.04, 'square', 0.18);
        }

        // Goals
        if (s.bx < 0) {
          s.s2++;
          setP2Score(s.s2);
          retroAudio.playHit();
          if (s.s2 >= targetScore) {
            s.phase = 'GAME_OVER';
            setWinner(s.twoP ? '2P 승리!' : 'CPU 승리');
            setPhase('GAME_OVER');
            onStateChange?.('GAME_OVER');
            onGameOver(s.rallyScore);
            retroAudio.playGameOver();
          } else {
            resetBall(1);
          }
        } else if (s.bx > W) {
          s.s1++;
          s.rallyScore += Math.round(120 * scoreMult);
          setP1Score(s.s1);
          onScoreChange(s.rallyScore);
          retroAudio.playPowerUp();
          if (s.s1 >= targetScore) {
            s.phase = 'GAME_OVER';
            setWinner('1P 승리!');
            setPhase('GAME_OVER');
            onStateChange?.('GAME_OVER');
            onGameOver(s.rallyScore + Math.round(300 * scoreMult));
          } else {
            resetBall(-1);
          }
        }
      }

      // Render court
      ctx.fillStyle = '#080B0F';
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      for (let x = 24; x < W; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      for (let y = 24; y < H; y += 24) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }

      // Center net
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      for (let y = 8; y < H; y += 16) {
        ctx.fillRect(W / 2 - 1.5, y, 3, 8);
      }

      // Scores
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.font = '700 42px JetBrains Mono, monospace';
      ctx.fillText(String(s.s1), W / 2 - 64, 56);
      ctx.fillText(String(s.s2), W / 2 + 38, 56);

      // Paddles
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(16, s.p1Y, 10, paddleH);
      ctx.fillStyle = '#F4F4F0';
      ctx.fillRect(W - 26, s.p2Y, 10, paddleH);

      // Square classic ball
      ctx.fillStyle = '#FDE047';
      ctx.fillRect(s.bx - 5, s.by - 5, 10, 10);

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isPaused, onGameOver, onScoreChange, onStateChange]);

  return (
    <div className="relative flex flex-col items-center justify-center w-full gap-2">
      <div className="flex items-center justify-between w-full max-w-[540px] text-xs text-zinc-400 px-1 font-mono-num">
        <span>
          SCORE {p1Score} : {p2Score} (목표 {readStat(gameConfig, 'table-pong', 'targetScore', 7)}점)
        </span>
        <button
          type="button"
          onClick={() => setTwoPlayer((v) => !v)}
          className="px-2.5 py-0.5 rounded bg-white/5 hover:bg-white/10 text-zinc-200 cursor-pointer"
        >
          모드: {twoPlayer ? '2인 대전 (W/S vs ↑/↓)' : '1인 vs CPU'}
        </button>
      </div>

      <div className="relative w-full max-w-[540px] aspect-[480/340] bg-[#080B0F] rounded-lg overflow-hidden border border-white/10">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className={`w-full h-full object-contain ${pixelCrisp ? 'pixelated' : ''}`}
        />

        {phase === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-6 text-center gap-4">
            <h3 className="text-2xl font-bold text-white">테이블 퐁 72</h3>
            <p className="text-sm text-zinc-300 max-w-xs">
              비디오 게임 역사의 시작을 알린 클래식 탁구 경기입니다. 1인 AI 대전 또는 2인 로컬 대전으로 즐기세요.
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
            <h3 className="text-2xl font-bold text-white">{winner || '경기 종료'}</h3>
            <p className="text-sm text-zinc-300 font-mono-num">
              최종 세트 {p1Score} : {p2Score} · 랠리 점수 {stateRef.current.rallyScore.toLocaleString()}점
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
