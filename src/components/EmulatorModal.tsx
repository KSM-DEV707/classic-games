import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  FolderOpen,
  Gamepad2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Tv,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DifficultyLevel,
  EmulatorSettings,
  GameComponentProps,
  GameConfigState,
  GameEntry,
  GameStatKey,
  VirtualButton,
} from '../types/game';
import { retroAudio } from '../utils/audio';
import {
  DIFFICULTY_LABELS,
  buildPresetStats,
  getDefaultGameConfig,
  getStatDefinitionsForGame,
} from '../utils/gameConfig';
import { hasSavedState, loadEmulatorState, saveEmulatorState } from '../utils/storage';
import { SpaceInvadersGame } from '../games/SpaceInvadersGame';
import { BlockDropGame } from '../games/BlockDropGame';
import { PacMazeGame } from '../games/PacMazeGame';
import { RiverHopperGame } from '../games/RiverHopperGame';
import { StarFighterGame } from '../games/StarFighterGame';
import { BrickBreakerGame } from '../games/BrickBreakerGame';
import { SnakeDxGame } from '../games/SnakeDxGame';
import { MinesweeperGame } from '../games/MinesweeperGame';
import { AsteroidsGame } from '../games/AsteroidsGame';
import { CentipedeGame } from '../games/CentipedeGame';
import { RoadRacerGame } from '../games/RoadRacerGame';
import { TablePongGame } from '../games/TablePongGame';
import { MissileCommandGame } from '../games/MissileCommandGame';
import { BubbleShooterGame } from '../games/BubbleShooterGame';
import { NesEmulatorView } from './NesEmulatorView';
import { Chip8EmulatorView } from './Chip8EmulatorView';
import { VirtualGamepad } from './VirtualGamepad';

interface EmulatorModalProps {
  game: GameEntry;
  bestScore: number;
  settings: EmulatorSettings;
  onUpdateSettings: (next: EmulatorSettings) => void;
  gameConfig: GameConfigState;
  onUpdateGameConfig: (gameId: string, next: GameConfigState) => void;
  initialShowAdvanced?: boolean;
  isRankedUser?: boolean;
  playerLabel?: string;
  onRecordScore: (gameId: string, score: number) => void;
  onCloudSubmitScore?: (gameId: string, finalScore: number, difficulty: DifficultyLevel) => void;
  onClose: () => void;
  externalRom?: { buffer: Uint8Array; name: string } | null;
}

const INITIAL_VIRTUAL: Record<VirtualButton, boolean> = {
  UP: false,
  DOWN: false,
  LEFT: false,
  RIGHT: false,
  A: false,
  B: false,
  START: false,
  SELECT: false,
};

const PRESET_LEVELS: Array<Exclude<DifficultyLevel, 'custom'>> = ['easy', 'normal', 'hard'];

export const EmulatorModal: React.FC<EmulatorModalProps> = ({
  game,
  bestScore,
  settings,
  onUpdateSettings,
  gameConfig,
  onUpdateGameConfig,
  initialShowAdvanced = false,
  isRankedUser = false,
  playerLabel = '게스트 (로컬 저장)',
  onRecordScore,
  onCloudSubmitScore,
  onClose,
  externalRom,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const saveApiRef = useRef<{
    getState: () => unknown;
    setState: (data: unknown) => void;
  } | null>(null);
  const latestScoreRef = useRef(0);
  const lastCloudSubmittedRef = useRef(0);

  const [isPaused, setIsPaused] = useState(false);
  const [score, setScore] = useState(0);
  const [restartSignal, setRestartSignal] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [virtualInput, setVirtualInput] = useState<Record<VirtualButton, boolean>>(INITIAL_VIRTUAL);
  const [stateNotice, setStateNotice] = useState<string | null>(null);
  const [hasSlot, setHasSlot] = useState(() => hasSavedState(game.id));
  const [showAdvancedPanel, setShowAdvancedPanel] = useState<boolean>(
    initialShowAdvanced || gameConfig.advancedMode
  );

  const statDefs = getStatDefinitionsForGame(game.id);
  const supportsSaveState =
    game.id === 'nes-emulator' || game.id === 'chip8-collection' || game.id === 'block-drop';

  useEffect(() => {
    retroAudio.setEnabled(settings.soundEnabled);
    retroAudio.setVolume(settings.volume);
  }, [settings.soundEnabled, settings.volume]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const showNotice = (msg: string) => {
    setStateNotice(msg);
    window.setTimeout(() => {
      setStateNotice((curr) => (curr === msg ? null : curr));
    }, 2400);
  };

  const handleSelectDifficulty = (level: Exclude<DifficultyLevel, 'custom'>) => {
    onUpdateGameConfig(game.id, {
      ...gameConfig,
      difficulty: level,
      stats: buildPresetStats(game.id, level),
    });
    showNotice(`난이도가 '${DIFFICULTY_LABELS[level]}' 프리셋으로 변경되었습니다`);
  };

  const handleToggleAdvanced = () => {
    const nextOpen = !showAdvancedPanel;
    setShowAdvancedPanel(nextOpen);
    onUpdateGameConfig(game.id, {
      ...gameConfig,
      advancedMode: nextOpen,
    });
  };

  const handleStatChange = (key: GameStatKey, value: number) => {
    onUpdateGameConfig(game.id, {
      ...gameConfig,
      difficulty: 'custom',
      advancedMode: true,
      stats: {
        ...gameConfig.stats,
        [key]: value,
      },
    });
  };

  const handleResetConfig = () => {
    const def = getDefaultGameConfig(game.id);
    onUpdateGameConfig(game.id, {
      ...def,
      advancedMode: showAdvancedPanel,
    });
    showNotice('모든 스탯을 기본값으로 복원했습니다');
  };

  const handleApplyAndRestart = () => {
    setRestartSignal((s) => s + 1);
    setIsPaused(false);
    showNotice('설정된 스탯으로 게임을 다시 시작했습니다');
  };

  const handleSaveState = useCallback(() => {
    if (!saveApiRef.current) return;
    const data = saveApiRef.current.getState();
    if (!data) return;
    const saved = saveEmulatorState(game.id, game.titleKo, data);
    if (saved) {
      setHasSlot(true);
      showNotice('현재 상태가 저장되었습니다');
    }
  }, [game.id, game.titleKo]);

  const handleLoadState = useCallback(() => {
    if (!saveApiRef.current) return;
    const envelope = loadEmulatorState(game.id);
    if (!envelope) {
      showNotice('저장된 상태가 없습니다');
      return;
    }
    saveApiRef.current.setState(envelope.payload);
    setIsPaused(false);
    showNotice('저장된 상태를 불러왔습니다');
  }, [game.id]);

  const flushCloudScore = useCallback(
    (candidateScore: number) => {
      if (!onCloudSubmitScore || !isRankedUser) return;
      if (candidateScore <= 0 || candidateScore <= lastCloudSubmittedRef.current) return;
      lastCloudSubmittedRef.current = candidateScore;
      onCloudSubmitScore(game.id, candidateScore, gameConfig.difficulty);
    },
    [game.id, gameConfig.difficulty, isRankedUser, onCloudSubmitScore]
  );

  const handleCloseModal = useCallback(() => {
    flushCloudScore(latestScoreRef.current);
    onClose();
  }, [flushCloudScore, onClose]);

  const handleTriggerRestart = useCallback(() => {
    flushCloudScore(latestScoreRef.current);
    latestScoreRef.current = 0;
    lastCloudSubmittedRef.current = 0;
    setScore(0);
    setRestartSignal((s) => s + 1);
    setIsPaused(false);
  }, [flushCloudScore]);

  // Global emulator shortcuts (P = pause, R = restart, Esc = close)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        if (document.fullscreenElement) return;
        handleCloseModal();
      } else if (e.code === 'KeyP') {
        setIsPaused((p) => !p);
      } else if (e.code === 'KeyR' && !e.metaKey && !e.ctrlKey) {
        handleTriggerRestart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleCloseModal, handleTriggerRestart]);

  const handleScoreChange = useCallback(
    (nextScore: number) => {
      latestScoreRef.current = nextScore;
      setScore(nextScore);
      if (nextScore > bestScore) {
        onRecordScore(game.id, nextScore);
      }
    },
    [bestScore, game.id, onRecordScore]
  );

  const handleGameOver = useCallback(
    (finalScore: number) => {
      latestScoreRef.current = finalScore;
      onRecordScore(game.id, finalScore);
      if (isRankedUser && finalScore > lastCloudSubmittedRef.current) {
        flushCloudScore(finalScore);
        showNotice('글로벌 랭킹에 점수가 반영되었습니다');
      }
    },
    [flushCloudScore, game.id, isRankedUser, onRecordScore]
  );

  const handleScreenshot = () => {
    const canvas = viewportRef.current?.querySelector('canvas');
    if (!canvas) {
      showNotice('캡처할 화면 캔버스가 없습니다');
      return;
    }
    try {
      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `${game.id}-screenshot.png`;
      a.click();
      showNotice('스크린샷을 저장했습니다');
    } catch {
      showNotice('스크린샷 저장에 실패했습니다');
    }
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleVirtualButton = useCallback((btn: VirtualButton, isDown: boolean) => {
    setVirtualInput((prev) => (prev[btn] === isDown ? prev : { ...prev, [btn]: isDown }));
  }, []);

  const sharedProps: GameComponentProps = {
    isPaused,
    onScoreChange: handleScoreChange,
    onGameOver: handleGameOver,
    virtualInput,
    restartSignal,
    pixelCrisp: settings.pixelCrisp,
    gameConfig,
    onRequestSaveRef: (api) => {
      saveApiRef.current = api;
    },
  };

  const renderGameEngine = () => {
    switch (game.id) {
      case 'space-invaders':
        return <SpaceInvadersGame {...sharedProps} />;
      case 'block-drop':
        return <BlockDropGame {...sharedProps} />;
      case 'pac-maze':
        return <PacMazeGame {...sharedProps} />;
      case 'river-hopper':
        return <RiverHopperGame {...sharedProps} />;
      case 'star-fighter':
        return <StarFighterGame {...sharedProps} />;
      case 'brick-breaker':
        return <BrickBreakerGame {...sharedProps} />;
      case 'snake-dx':
        return <SnakeDxGame {...sharedProps} />;
      case 'minesweeper':
        return <MinesweeperGame {...sharedProps} />;
      case 'asteroids':
        return <AsteroidsGame {...sharedProps} />;
      case 'centipede':
        return <CentipedeGame {...sharedProps} />;
      case 'road-racer':
        return <RoadRacerGame {...sharedProps} />;
      case 'table-pong':
        return <TablePongGame {...sharedProps} />;
      case 'missile-command':
        return <MissileCommandGame {...sharedProps} />;
      case 'bubble-shooter':
        return <BubbleShooterGame {...sharedProps} />;
      case 'nes-emulator':
        return (
          <NesEmulatorView
            {...sharedProps}
            externalRomBuffer={externalRom?.buffer ?? null}
            externalRomName={externalRom?.name ?? null}
          />
        );
      case 'chip8-collection':
        return (
          <Chip8EmulatorView
            {...sharedProps}
            externalRomBuffer={externalRom?.buffer ?? null}
            externalRomName={externalRom?.name ?? null}
          />
        );
      default:
        return null;
    }
  };

  const liveBest = Math.max(bestScore, score);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`${game.titleKo} 에뮬레이터`}
    >
      <div
        ref={containerRef}
        className="w-full max-w-5xl bg-[#13161D] border border-white/12 rounded-2xl overflow-hidden flex flex-col max-h-[95vh]"
      >
        {/* Top Console Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-b border-white/10 bg-[#181B24]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <span>{game.platformLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{game.year}</span>
              <span aria-hidden="true">·</span>
              <span>{game.genre}</span>
              <span aria-hidden="true">·</span>
              <span className="text-zinc-200">
                난이도: {DIFFICULTY_LABELS[gameConfig.difficulty]}
              </span>
              <span aria-hidden="true">·</span>
              <span className={isRankedUser ? 'text-emerald-300' : 'text-zinc-400'}>
                {playerLabel}
              </span>
            </div>
            <h2 className="text-lg font-bold text-[#F4F4F0] truncate">{game.titleKo}</h2>
          </div>

          <div className="flex items-center gap-6">
            <div className="flex items-center gap-5 text-right">
              <div>
                <div className="text-[11px] text-zinc-400">현재 점수</div>
                <div className="text-base font-bold font-mono-num text-[#F4F4F0]">
                  {score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-400">최고 기록</div>
                <div className="text-base font-bold font-mono-num text-amber-400">
                  {liveBest.toLocaleString()}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCloseModal}
              aria-label="에뮬레이터 닫기"
              className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Hardware Control Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 border-b border-white/10 bg-[#141720] text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/8 hover:bg-white/14 text-zinc-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span>{isPaused ? '재개 (P)' : '일시정지 (P)'}</span>
            </button>

            <button
              type="button"
              onClick={handleTriggerRestart}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/5 hover:bg-white/12 text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>다시하기 (R)</span>
            </button>

            {supportsSaveState && (
              <>
                <button
                  type="button"
                  onClick={handleSaveState}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/5 hover:bg-white/12 text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>상태 저장</span>
                </button>
                <button
                  type="button"
                  onClick={handleLoadState}
                  disabled={!hasSlot}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/5 hover:bg-white/12 disabled:opacity-40 text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>불러오기</span>
                </button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ ...settings, crtScanlines: !settings.crtScanlines })
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                settings.crtScanlines
                  ? 'bg-[#E53935]/20 text-[#FCA5A5] border border-[#E53935]/40'
                  : 'bg-white/5 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Tv className="w-3.5 h-3.5" />
              <span>CRT 주사선</span>
            </button>

            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, pixelCrisp: !settings.pixelCrisp })}
              className={`px-2.5 py-1.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                settings.pixelCrisp
                  ? 'bg-white/12 text-white'
                  : 'bg-white/5 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              픽셀 선명도
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ ...settings, showVirtualPad: !settings.showVirtualPad })
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                settings.showVirtualPad
                  ? 'bg-white/15 text-white'
                  : 'bg-white/5 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>가상 패드</span>
            </button>

            <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-white/5">
              <button
                type="button"
                aria-label={settings.soundEnabled ? '음소거' : '소리 켜기'}
                onClick={() =>
                  onUpdateSettings({ ...settings, soundEnabled: !settings.soundEnabled })
                }
                className="text-zinc-300 hover:text-white cursor-pointer"
              >
                {settings.soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-zinc-500" />
                )}
              </button>
              <input
                type="range"
                aria-label="음량 조절"
                min={0}
                max={1}
                step={0.05}
                value={settings.soundEnabled ? settings.volume : 0}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    soundEnabled: Number(e.target.value) > 0,
                    volume: Number(e.target.value),
                  })
                }
                className="w-16 accent-[#E53935] cursor-pointer"
              />
            </div>

            <button
              type="button"
              onClick={handleScreenshot}
              aria-label="스크린샷 저장"
              className="p-1.5 rounded-md bg-white/5 hover:bg-white/12 text-zinc-300 hover:text-white cursor-pointer"
            >
              <Camera className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? '전체화면 종료' : '전체화면'}
              className="p-1.5 rounded-md bg-white/5 hover:bg-white/12 text-zinc-300 hover:text-white cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Difficulty & Advanced Stat Tuning Bar */}
        <div className="px-5 py-2.5 border-b border-white/10 bg-[#11141C] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-zinc-400 font-medium">난이도 설정</span>
            <div className="inline-flex items-center gap-1 p-0.5 bg-[#0B0D12] border border-white/10 rounded-md">
              {PRESET_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => handleSelectDifficulty(lvl)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    gameConfig.difficulty === lvl
                      ? 'bg-[#E53935] text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {DIFFICULTY_LABELS[lvl]}
                </button>
              ))}
            </div>
            {gameConfig.difficulty === 'custom' && (
              <span className="text-amber-400 font-medium">사용자 지정 적용 중</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleAdvanced}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                showAdvancedPanel
                  ? 'bg-[#E53935]/15 border-[#E53935]/50 text-white'
                  : 'bg-white/5 border-white/10 text-zinc-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>고급 모드 (스탯 설정)</span>
            </button>
          </div>
        </div>

        {/* Expandable Advanced Stat Editor */}
        {showAdvancedPanel && (
          <div className="px-5 py-4 border-b border-white/10 bg-[#0F1219] flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-zinc-300">
                모든 스탯을 직접 미세 조정할 수 있습니다. 속도·배율 항목은 실시간 반영되며, 초기 목숨·레벨·격자 크기는 재시작 시 적용됩니다.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetConfig}
                  className="px-2.5 py-1 text-xs text-zinc-300 hover:text-white bg-white/5 hover:bg-white/10 rounded transition-colors cursor-pointer whitespace-nowrap"
                >
                  기본값 복원
                </button>
                <button
                  type="button"
                  onClick={handleApplyAndRestart}
                  className="px-3 py-1 text-xs font-semibold bg-[#E53935] hover:bg-[#D32F2F] text-white rounded transition-colors cursor-pointer whitespace-nowrap"
                >
                  적용 및 재시작
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {statDefs.map((def) => {
                const rawVal = gameConfig.stats[def.key] ?? def.min;
                if (def.kind === 'toggle') {
                  const enabled = rawVal >= 0.5;
                  return (
                    <div
                      key={def.key}
                      className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-[#161A23] border border-white/8"
                    >
                      <span className="text-xs text-zinc-200 font-medium">{def.label}</span>
                      <button
                        type="button"
                        onClick={() => handleStatChange(def.key, enabled ? 0 : 1)}
                        className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                          enabled
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-white/5 text-zinc-400 border border-white/10'
                        }`}
                      >
                        {enabled ? '켜짐' : '꺼짐'}
                      </button>
                    </div>
                  );
                }

                const displayVal = Number.isInteger(def.step)
                  ? String(Math.round(rawVal))
                  : rawVal.toFixed(1);

                return (
                  <div
                    key={def.key}
                    className="flex flex-col gap-1.5 px-3 py-2.5 rounded-lg bg-[#161A23] border border-white/8"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-200 font-medium">{def.label}</span>
                      <span className="font-mono-num font-semibold text-amber-400">
                        {displayVal}
                        {def.unit ?? ''}
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label={def.label}
                      min={def.min}
                      max={def.max}
                      step={def.step}
                      value={rawVal}
                      onChange={(e) => handleStatChange(def.key, Number(e.target.value))}
                      className="w-full accent-[#E53935] cursor-pointer"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Main CRT Screen Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#0B0D12] flex flex-col items-center gap-4">
          {stateNotice && (
            <div className="px-3.5 py-1.5 rounded-md bg-[#1F2430] border border-white/15 text-xs text-zinc-100">
              {stateNotice}
            </div>
          )}

          <div ref={viewportRef} className="relative w-full flex flex-col items-center justify-center">
            {renderGameEngine()}

            {settings.crtScanlines && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 crt-scanlines crt-vignette rounded-lg"
              />
            )}

            {isPaused && (
              <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center gap-3 rounded-lg z-10">
                <p className="text-xl font-bold text-white">일시정지됨</p>
                <button
                  type="button"
                  onClick={() => setIsPaused(false)}
                  className="px-5 py-2 text-sm font-semibold bg-[#E53935] hover:bg-[#D32F2F] text-white rounded-lg cursor-pointer"
                >
                  계속하기
                </button>
              </div>
            )}
          </div>

          {settings.showVirtualPad && (
            <div className="w-full max-w-xl">
              <VirtualGamepad pressed={virtualInput} onButtonChange={handleVirtualButton} />
            </div>
          )}

          {/* Controls Legend Footer */}
          <div className="w-full max-w-2xl pt-2 border-t border-white/8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-zinc-400">
            {game.controls.map((c) => (
              <div key={c.key} className="flex items-center gap-1.5">
                <kbd className="px-1.5 py-0.5 rounded bg-white/8 border border-white/12 font-mono-num text-[11px] text-zinc-200">
                  {c.key}
                </kbd>
                <span>{c.action}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
