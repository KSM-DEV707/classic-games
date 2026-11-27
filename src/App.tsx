import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { Play, Search, SlidersHorizontal, Upload, User as UserIcon } from 'lucide-react';
import { auth } from './firebase';
import {
  PublicPlayerProfile,
  ensureUserProfile,
  sanitizeNickname,
  submitRankedScore,
  syncLocalScoresToCloud,
} from './services/firebaseRanking';
import { GAMES_CATALOG, HERO_IMAGE_PATH, PLATFORM_TABS } from './data/games';
import {
  DifficultyLevel,
  EmulatorSettings,
  GameConfigState,
  GameEntry,
  HighScoreRecord,
  PlatformCategory,
} from './types/game';
import { DIFFICULTY_LABELS, buildPresetStats } from './utils/gameConfig';
import {
  clearAllHighScores,
  getGameConfigOrDefault,
  loadAllGameConfigs,
  loadEmulatorSettings,
  loadHighScores,
  recordGameScore,
  saveEmulatorSettings,
  saveGameConfig,
} from './utils/storage';
import { AuthModal } from './components/AuthModal';
import { CartridgeArtFallback } from './components/CartridgeArtFallback';
import { EmulatorModal } from './components/EmulatorModal';
import { LeaderboardSection } from './components/LeaderboardSection';

type SortOption = 'featured' | 'year' | 'score';

export default function App() {
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [highScores, setHighScores] = useState<Record<string, HighScoreRecord>>(() =>
    loadHighScores()
  );
  const [settings, setSettings] = useState<EmulatorSettings>(() => loadEmulatorSettings());
  const [gameConfigs, setGameConfigs] = useState<Record<string, GameConfigState>>(() =>
    loadAllGameConfigs()
  );
  const [globalDifficulty, setGlobalDifficulty] = useState<Exclude<DifficultyLevel, 'custom'> | null>(
    null
  );

  const [activeGame, setActiveGame] = useState<GameEntry | null>(null);
  const [openWithAdvanced, setOpenWithAdvanced] = useState(false);
  const [externalRom, setExternalRom] = useState<{ buffer: Uint8Array; name: string } | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [isDraggingRom, setIsDraggingRom] = useState(false);
  const [romUploadError, setRomUploadError] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<PublicPlayerProfile | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);

  const romInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser && nextUser.emailVerified) {
        try {
          const ensured = await ensureUserProfile(nextUser);
          setProfile(ensured);
        } catch (err) {
          console.error('Failed to ensure player profile:', err);
        }
      } else {
        setProfile(null);
      }
    });
    return () => unsub();
  }, []);

  const handleUpdateSettings = useCallback((next: EmulatorSettings) => {
    setSettings(next);
    saveEmulatorSettings(next);
  }, []);

  const handleUpdateGameConfig = useCallback((gameId: string, next: GameConfigState) => {
    setGlobalDifficulty(null);
    setGameConfigs(saveGameConfig(gameId, next));
  }, []);

  const handleApplyGlobalDifficulty = useCallback(
    (level: Exclude<DifficultyLevel, 'custom'>) => {
      let updated = gameConfigs;
      for (const g of GAMES_CATALOG) {
        const curr = getGameConfigOrDefault(updated, g.id);
        updated = saveGameConfig(g.id, {
          ...curr,
          difficulty: level,
          stats: buildPresetStats(g.id, level),
        });
      }
      setGameConfigs(updated);
      setGlobalDifficulty(level);
    },
    [gameConfigs]
  );

  const handleRecordScore = useCallback((gameId: string, score: number) => {
    setHighScores(recordGameScore(gameId, score));
  }, []);

  const handleCloudSubmitScore = useCallback(
    async (gameId: string, finalScore: number, difficulty: DifficultyLevel) => {
      if (!user || !user.emailVerified || finalScore <= 0) return;
      const nickname =
        profile?.nickname || sanitizeNickname(user.displayName, user.email);
      try {
        await submitRankedScore({
          user,
          nickname,
          gameId,
          score: finalScore,
          difficulty,
        });
        const refreshed = await ensureUserProfile(user);
        if (refreshed) setProfile(refreshed);
      } catch (err) {
        console.error('Cloud ranking submission failed:', err);
      }
    },
    [profile?.nickname, user]
  );

  const handleSyncLocalScores = useCallback(async () => {
    if (!user || !user.emailVerified) return;
    const nickname =
      profile?.nickname || sanitizeNickname(user.displayName, user.email);
    await syncLocalScoresToCloud(user, nickname, highScores);
    const refreshed = await ensureUserProfile(user);
    if (refreshed) setProfile(refreshed);
  }, [highScores, profile?.nickname, user]);

  const launchGame = useCallback((game: GameEntry, withAdvanced = false) => {
    setExternalRom(null);
    setOpenWithAdvanced(withAdvanced);
    setActiveGame(game);
  }, []);

  const handleRomFile = useCallback(async (file: File) => {
    setRomUploadError(null);
    const lower = file.name.toLowerCase();
    const buf = new Uint8Array(await file.arrayBuffer());

    if (lower.endsWith('.nes')) {
      const nesEntry = GAMES_CATALOG.find((g) => g.id === 'nes-emulator');
      if (nesEntry) {
        setExternalRom({ buffer: buf, name: file.name });
        setActiveGame(nesEntry);
      }
      return;
    }

    if (lower.endsWith('.ch8') || lower.endsWith('.c8') || lower.endsWith('.rom')) {
      const chipEntry = GAMES_CATALOG.find((g) => g.id === 'chip8-collection');
      if (chipEntry) {
        setExternalRom({ buffer: buf, name: file.name });
        setActiveGame(chipEntry);
      }
      return;
    }

    setRomUploadError('지원되는 확장자는 .nes 또는 .ch8 입니다.');
  }, []);

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = GAMES_CATALOG.filter((g) => {
      if (selectedPlatform !== 'all' && g.platform !== selectedPlatform) return false;
      if (!q) return true;
      return (
        g.titleKo.toLowerCase().includes(q) ||
        g.titleEn.toLowerCase().includes(q) ||
        g.genre.toLowerCase().includes(q) ||
        g.platformLabel.toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    if (sortBy === 'year') {
      sorted.sort((a, b) => a.year - b.year);
    } else if (sortBy === 'score') {
      sorted.sort(
        (a, b) => (highScores[b.id]?.bestScore ?? 0) - (highScores[a.id]?.bestScore ?? 0)
      );
    } else {
      sorted.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
    }
    return sorted;
  }, [selectedPlatform, searchQuery, sortBy, highScores]);

  const featuredGame = GAMES_CATALOG[0];

  return (
    <div className="min-h-screen bg-[#0E1015] text-[#F4F4F0] flex flex-col">
      {/* Hidden global ROM file input */}
      <input
        ref={romInputRef}
        type="file"
        accept=".nes,.ch8,.c8,.rom"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleRomFile(file);
          e.target.value = '';
        }}
      />

      {/* Top Navigation Bar (Strict 3-zone contract) */}
      <header className="sticky top-0 z-30 bg-[#0E1015]/90 backdrop-blur-md border-b border-white/10">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-[#F4F4F0] whitespace-nowrap shrink-0"
          >
            레트로 아카이브
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-400">
            <a
              href="#games"
              className="hover:text-[#F4F4F0] transition-colors whitespace-nowrap shrink-0"
            >
              전체 게임
            </a>
            <a
              href="#emulator"
              className="hover:text-[#F4F4F0] transition-colors whitespace-nowrap shrink-0"
            >
              에뮬레이터
            </a>
            <a
              href="#controls"
              className="hover:text-[#F4F4F0] transition-colors whitespace-nowrap shrink-0"
            >
              조작 안내
            </a>
            <a
              href="#scores"
              className="hover:text-[#F4F4F0] transition-colors whitespace-nowrap shrink-0"
            >
              랭킹 · 기록실
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white/6 hover:bg-white/12 border border-white/10 text-zinc-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <UserIcon className="w-3.5 h-3.5 text-zinc-300" />
              <span>
                {user
                  ? profile?.nickname ?? sanitizeNickname(user.displayName, user.email)
                  : '로그인 / 가입'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => romInputRef.current?.click()}
              className="px-4 py-2 text-xs font-semibold bg-[#E53935] hover:bg-[#D32F2F] text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              ROM 파일 열기
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-10 pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center py-2">
              <p className="text-xs text-zinc-400 mb-3">
                아케이드 · 휴대용 콘솔 · NES 8-Bit · CHIP-8 아카이브
              </p>
              <h1
                className="font-display font-bold text-[#F4F4F0] tracking-tight leading-[1.15] mb-5"
                style={{ fontSize: 'clamp(2.1rem, 3.8vw, 3.35rem)', textWrap: 'balance' }}
              >
                한 화면에 담긴
                <br />
                시대의 고전 명작들
              </h1>
              <p className="text-[15px] sm:text-base text-zinc-300 leading-relaxed max-w-xl mb-7">
                별도의 설치 없이 16종의 클래식 아케이드·퍼즐·레이싱·스포츠 게임을 즉시 실행하고, 모든 게임의 난이도와 세부 스탯을 직접 커스터마이징해 플레이하세요.
              </p>

              <div className="flex flex-wrap items-center gap-3 mb-7">
                <button
                  type="button"
                  onClick={() => launchGame(featuredGame)}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold bg-[#E53935] hover:bg-[#D32F2F] text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>대표작 바로 실행</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nes = GAMES_CATALOG.find((g) => g.id === 'nes-emulator');
                    if (nes) launchGame(nes);
                  }}
                  className="px-5 py-3 text-sm font-medium bg-[#181B24] hover:bg-[#222632] border border-white/12 text-[#F4F4F0] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  NES 에뮬레이터 열기
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                <span>로그인 없이 즉시 플레이 16종</span>
                <span aria-hidden="true">·</span>
                <span>글로벌 랭킹 시스템</span>
                <span aria-hidden="true">·</span>
                <span>전 게임 난이도 · 고급 스탯 설정</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[260px] lg:min-h-[360px] rounded-2xl overflow-hidden border border-white/10 bg-[#171A21]">
                {!heroImgFailed ? (
                  <img
                    src={HERO_IMAGE_PATH}
                    alt="클래식 게임 카트리지와 휴대용 콘솔, 아케이드 조이스틱 스튜디오 아카이브"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-[#171A21] p-8">
                    <CartridgeArtFallback game={featuredGame} />
                  </div>
                )}

                <div className="absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-end justify-between gap-4">
                  <div>
                    <div className="text-xs text-zinc-300">추천 카트리지 · 1989</div>
                    <div className="text-lg font-bold text-white">{featuredGame.titleKo}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => launchGame(featuredGame)}
                    className="px-4 py-2 text-xs font-semibold bg-white text-black hover:bg-zinc-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    플레이
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Games Collection Grid */}
        <section id="games" className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 border-t border-white/10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F4F4F0]">
                고전 게임 라이브러리
              </h2>
              <p className="text-sm text-zinc-400 mt-1">
                플랫폼별 명작 카트리지를 선택하면 통합 에뮬레이터 콘솔이 즉시 실행됩니다.
              </p>
            </div>

            <div className="text-xs text-zinc-400 font-mono-num">
              총 {filteredGames.length}개 타이틀
            </div>
          </div>

          {/* Workspace Toolbar */}
          <div className="flex flex-col gap-4 mb-8">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#171A21] border border-white/10 rounded-lg">
                {PLATFORM_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedPlatform(tab.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      selectedPlatform === tab.id
                        ? 'bg-[#E53935] text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="게임 제목, 장르 검색"
                    aria-label="게임 검색"
                    className="w-full pl-9 pr-3 py-2 text-sm bg-[#171A21] border border-white/10 rounded-lg text-[#F4F4F0] placeholder:text-zinc-500 focus:outline-none focus:border-[#E53935]"
                  />
                </div>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label="정렬 기준"
                  className="px-3 py-2 text-sm bg-[#171A21] border border-white/10 rounded-lg text-zinc-200 focus:outline-none focus:border-[#E53935] cursor-pointer"
                >
                  <option value="featured">추천순</option>
                  <option value="year">출시 연도순</option>
                  <option value="score">내 최고기록순</option>
                </select>
              </div>
            </div>

            {/* Global Difficulty Preset Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#14171F] border border-white/10 rounded-lg text-xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-zinc-300 font-medium">전체 게임 난이도 일괄 설정</span>
                <div className="inline-flex items-center gap-1 p-0.5 bg-[#0E1015] border border-white/10 rounded-md">
                  {(['easy', 'normal', 'hard'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => handleApplyGlobalDifficulty(lvl)}
                      className={`px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        globalDifficulty === lvl
                          ? 'bg-[#E53935] text-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {DIFFICULTY_LABELS[lvl]}
                    </button>
                  ))}
                </div>
              </div>
              <span className="text-zinc-400">
                각 카드의 <span className="text-zinc-200 font-medium">스탯 설정</span> 버튼으로 목숨·속도·연사력·배율 등을 개별 조정할 수 있습니다.
              </span>
            </div>
          </div>

          {filteredGames.length === 0 ? (
            <div className="py-16 text-center bg-[#171A21] border border-white/10 rounded-xl">
              <p className="text-sm text-zinc-400 mb-3">검색 조건에 맞는 게임이 없습니다.</p>
              <button
                type="button"
                onClick={() => {
                  setSelectedPlatform('all');
                  setSearchQuery('');
                }}
                className="px-4 py-2 text-xs font-medium bg-white/10 hover:bg-white/15 text-white rounded-lg cursor-pointer"
              >
                필터 초기화
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredGames.map((game) => {
                const best = highScores[game.id]?.bestScore ?? 0;
                const useFallback = !game.coverImage || brokenImages[game.id];
                const cfg = getGameConfigOrDefault(gameConfigs, game.id);

                return (
                  <article
                    key={game.id}
                    className="group bg-[#171A21] border border-white/10 rounded-xl overflow-hidden flex flex-col transition-colors hover:border-white/25"
                  >
                    <button
                      type="button"
                      onClick={() => launchGame(game)}
                      className="relative aspect-[4/3] w-full overflow-hidden bg-[#101319] text-left cursor-pointer"
                    >
                      {!useFallback ? (
                        <img
                          src={game.coverImage}
                          alt={`${game.titleKo} 카트리지 아트워크`}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenImages((prev) => ({ ...prev, [game.id]: true }))
                          }
                          className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <CartridgeArtFallback game={game} />
                      )}
                    </button>

                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mb-1.5">
                          <span>{game.platformLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">{game.year}</span>
                          <span aria-hidden="true">·</span>
                          <span>{game.genre}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              cfg.difficulty === 'custom' ? 'text-amber-400 font-medium' : 'text-zinc-300'
                            }
                          >
                            {DIFFICULTY_LABELS[cfg.difficulty]}
                          </span>
                        </div>
                        <h3 className="text-lg font-bold text-[#F4F4F0] leading-snug mb-1.5">
                          {game.titleKo}
                        </h3>
                        <p className="text-sm text-zinc-400 line-clamp-2 leading-relaxed">
                          {game.description}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-white/8 flex items-center justify-between gap-2">
                        <div className="text-xs text-zinc-400">
                          최고기록{' '}
                          <span className="font-mono-num font-semibold text-zinc-200 ml-1">
                            {best.toLocaleString()}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => launchGame(game, true)}
                            title="고급 모드 스탯 설정"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white/5 hover:bg-white/12 text-zinc-300 hover:text-white rounded-md transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                            <span>스탯 설정</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => launchGame(game, false)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#222631] hover:bg-[#E53935] text-white rounded-md transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>플레이</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Integrated Hardware ROM Emulator & Controls Section */}
        <section
          id="emulator"
          className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12 border-t border-white/10"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 bg-[#171A21] border border-white/10 rounded-xl p-6 sm:p-8">
              <h2 className="font-display text-2xl font-bold text-[#F4F4F0] mb-2">
                하드웨어 ROM 에뮬레이터
              </h2>
              <p className="text-sm text-zinc-400 mb-6 leading-relaxed">
                사용자가 보유한 <span className="font-mono-num text-zinc-200">.nes</span> (패밀리 8비트) 또는{' '}
                <span className="font-mono-num text-zinc-200">.ch8</span> (CHIP-8) 롬 파일을 서버 전송 없이 브라우저 메모리에서 직접 구동합니다.
              </p>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingRom(true);
                }}
                onDragLeave={() => setIsDraggingRom(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingRom(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleRomFile(file);
                }}
                className={`border border-dashed rounded-xl p-8 text-center transition-colors ${
                  isDraggingRom
                    ? 'border-[#E53935] bg-[#E53935]/10'
                    : 'border-white/20 bg-[#12151C]'
                }`}
              >
                <Upload className="w-7 h-7 text-zinc-300 mx-auto mb-3" />
                <p className="text-sm font-medium text-[#F4F4F0] mb-1">
                  롬 파일을 이 영역에 끌어다 놓으세요
                </p>
                <p className="text-xs text-zinc-400 mb-5">
                  지원 형식: iNES (.nes) · CHIP-8 (.ch8, .c8, .rom)
                </p>

                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => romInputRef.current?.click()}
                    className="px-4 py-2 text-xs font-semibold bg-[#E53935] hover:bg-[#D32F2F] text-white rounded-lg transition-colors cursor-pointer"
                  >
                    내 PC에서 롬 선택
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nes = GAMES_CATALOG.find((g) => g.id === 'nes-emulator');
                      if (nes) launchGame(nes);
                    }}
                    className="px-4 py-2 text-xs font-medium bg-white/8 hover:bg-white/14 text-zinc-200 rounded-lg transition-colors cursor-pointer"
                  >
                    NES 내장 데모 실행
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const c8 = GAMES_CATALOG.find((g) => g.id === 'chip8-collection');
                      if (c8) launchGame(c8);
                    }}
                    className="px-4 py-2 text-xs font-medium bg-white/8 hover:bg-white/14 text-zinc-200 rounded-lg transition-colors cursor-pointer"
                  >
                    CHIP-8 내장 롬 실행
                  </button>
                </div>

                {romUploadError && (
                  <p className="mt-4 text-xs text-red-400">{romUploadError}</p>
                )}
              </div>
            </div>

            <div
              id="controls"
              className="lg:col-span-5 bg-[#171A21] border border-white/10 rounded-xl p-6 sm:p-8"
            >
              <h3 className="font-display text-lg font-bold text-[#F4F4F0] mb-4">
                공통 조작 및 단축키 안내
              </h3>
              <dl className="divide-y divide-white/8 text-sm">
                {[
                  ['방향키 / WASD', '십자 패드 이동'],
                  ['Space / X', 'A 버튼 (공격 · 회전 · 확인)'],
                  ['Z / C', 'B 버튼 (보조 · 블록 보관)'],
                  ['Enter / Shift', 'Start / Select'],
                  ['P', '에뮬레이터 일시정지 / 재개'],
                  ['R', '현재 카트리지 재시작'],
                  ['Esc', '에뮬레이터 창 닫기'],
                ].map(([keyLabel, desc]) => (
                  <div key={keyLabel} className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="font-mono-num text-xs px-2 py-0.5 rounded bg-white/8 text-zinc-200">
                      {keyLabel}
                    </dt>
                    <dd className="text-zinc-300 text-xs sm:text-sm">{desc}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        {/* Global Leaderboard & Local High Scores */}
        <LeaderboardSection
          user={user}
          profile={profile}
          authReady={authReady}
          highScores={highScores}
          gameConfigs={gameConfigs}
          onOpenAuthModal={() => setShowAuthModal(true)}
          onClearLocalScores={() => setHighScores(clearAllHighScores())}
          onLaunchGame={(g) => launchGame(g)}
        />
      </main>

      <footer className="border-t border-white/10 py-8">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <span>레트로 아카이브 · 브라우저 기반 클래식 게임 &amp; 에뮬레이터 컬렉션</span>
          <div className="flex items-center gap-5">
            <a href="#games" className="hover:text-zinc-300 transition-colors">
              전체 게임
            </a>
            <a href="#emulator" className="hover:text-zinc-300 transition-colors">
              ROM 에뮬레이터
            </a>
            <a href="#scores" className="hover:text-zinc-300 transition-colors">
              글로벌 랭킹
            </a>
          </div>
        </div>
      </footer>

      {activeGame && (
        <EmulatorModal
          game={activeGame}
          bestScore={highScores[activeGame.id]?.bestScore ?? 0}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          gameConfig={getGameConfigOrDefault(gameConfigs, activeGame.id)}
          onUpdateGameConfig={handleUpdateGameConfig}
          initialShowAdvanced={openWithAdvanced}
          isRankedUser={Boolean(user && user.emailVerified)}
          playerLabel={
            user && user.emailVerified
              ? `${profile?.nickname ?? sanitizeNickname(user.displayName, user.email)} (랭킹 연동)`
              : user
                ? '이메일 인증 대기 (로컬 저장)'
                : '게스트 (로컬 저장)'
          }
          onRecordScore={handleRecordScore}
          onCloudSubmitScore={handleCloudSubmitScore}
          onClose={() => {
            setActiveGame(null);
            setOpenWithAdvanced(false);
            setExternalRom(null);
          }}
          externalRom={externalRom}
        />
      )}

      <AuthModal
        isOpen={showAuthModal}
        user={user}
        profile={profile}
        localGamesWithScoreCount={
          Object.values(highScores).filter((r) => r.bestScore > 0).length
        }
        onProfileUpdated={setProfile}
        onSyncLocalScores={handleSyncLocalScores}
        onClose={() => setShowAuthModal(false)}
      />
    </div>
  );
}
