import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { Award, Play, Trash2, Trophy, UserCheck, Users } from 'lucide-react';
import { GAMES_CATALOG } from '../data/games';
import {
  PublicPlayerProfile,
  RankingEntryRecord,
  subscribeGameLeaderboard,
  subscribeOverallLeaderboard,
} from '../services/firebaseRanking';
import { GameConfigState, GameEntry, HighScoreRecord } from '../types/game';
import { DIFFICULTY_LABELS } from '../utils/gameConfig';
import { getGameConfigOrDefault } from '../utils/storage';

interface LeaderboardSectionProps {
  user: User | null;
  profile: PublicPlayerProfile | null;
  authReady: boolean;
  highScores: Record<string, HighScoreRecord>;
  gameConfigs: Record<string, GameConfigState>;
  onOpenAuthModal: () => void;
  onClearLocalScores: () => void;
  onLaunchGame: (game: GameEntry) => void;
}

type LeaderboardTab = 'overall' | 'per-game' | 'local';

export const LeaderboardSection: React.FC<LeaderboardSectionProps> = ({
  user,
  profile,
  authReady,
  highScores,
  gameConfigs,
  onOpenAuthModal,
  onClearLocalScores,
  onLaunchGame,
}) => {
  const [activeTab, setActiveTab] = useState<LeaderboardTab>('overall');
  const [selectedGameId, setSelectedGameId] = useState<string>(GAMES_CATALOG[0].id);
  const [overallPlayers, setOverallPlayers] = useState<PublicPlayerProfile[]>([]);
  const [gameEntries, setGameEntries] = useState<RankingEntryRecord[]>([]);
  const [loadingOverall, setLoadingOverall] = useState(true);
  const [loadingGame, setLoadingGame] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    if (!authReady) return;
    setLoadingOverall(true);
    setSyncError(null);
    const unsub = subscribeOverallLeaderboard(
      (players) => {
        setOverallPlayers(players);
        setLoadingOverall(false);
      },
      () => {
        setLoadingOverall(false);
        setSyncError('실시간 랭킹 서버 연결에 일시적인 문제가 발생했습니다.');
      }
    );
    return () => unsub();
  }, [authReady]);

  useEffect(() => {
    if (!authReady || activeTab !== 'per-game') return;
    setLoadingGame(true);
    setSyncError(null);
    const unsub = subscribeGameLeaderboard(
      selectedGameId,
      (entries) => {
        setGameEntries(entries);
        setLoadingGame(false);
      },
      () => {
        setLoadingGame(false);
        setSyncError('게임별 랭킹 데이터를 불러오지 못했습니다.');
      }
    );
    return () => unsub();
  }, [authReady, activeTab, selectedGameId]);

  const selectedGame = GAMES_CATALOG.find((g) => g.id === selectedGameId) ?? GAMES_CATALOG[0];

  return (
    <section
      id="scores"
      className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12 border-t border-white/10"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F4F4F0]">
            명예의 전당 · 글로벌 랭킹
          </h2>
          <p className="text-sm text-zinc-400 mt-1">
            전 세계 플레이어의 실시간 최고 기록과 내 로컬 기록을 한곳에서 확인하세요.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['overall', 'per-game', 'local'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === tab
                  ? 'bg-[#E53935] border-[#E53935] text-white'
                  : 'bg-[#171A21] border-white/10 text-zinc-300 hover:text-white hover:border-white/25'
              }`}
            >
              {tab === 'overall' ? '종합 랭킹' : tab === 'per-game' ? '게임별 랭킹' : '내 로컬 기록'}
            </button>
          ))}
        </div>
      </div>

      {/* Auth / Guest Mode Status Bar */}
      <div className="mb-6 px-4 py-3.5 rounded-xl bg-[#14171F] border border-white/10 flex flex-wrap items-center justify-between gap-3">
        {!user ? (
          <>
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-zinc-300">
              <Users className="w-4 h-4 text-zinc-400 shrink-0" />
              <span>
                현재 <strong className="text-white">게스트 모드</strong>로 이용 중입니다. 로그인 없이 모든 게임을 플레이할 수 있으며, 로그인하면 글로벌 랭킹에 기록이 등록됩니다.
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="px-3.5 py-1.5 text-xs font-semibold bg-[#E53935] hover:bg-[#D32F2F] text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              로그인 / 회원가입
            </button>
          </>
        ) : !user.emailVerified ? (
          <>
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-amber-200">
              <Award className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                이메일 인증 대기 중입니다. 메일 인증을 완료하면 글로벌 랭킹에 내 점수가 반영됩니다.
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="px-3.5 py-1.5 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-black rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              인증 확인하기
            </button>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-zinc-200">
              <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                <strong className="text-white">{profile?.nickname ?? user.displayName ?? '플레이어'}</strong>님으로 글로벌 랭킹 연동 중 · 종합 점수{' '}
                <span className="font-mono-num font-bold text-amber-400">
                  {(profile?.totalScore ?? 0).toLocaleString()}
                </span>
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="px-3.5 py-1.5 text-xs font-medium bg-white/8 hover:bg-white/14 text-zinc-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              닉네임 · 기록 동기화
            </button>
          </>
        )}
      </div>

      {syncError && (
        <div className="mb-4 px-4 py-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-200">
          {syncError}
        </div>
      )}

      {activeTab === 'overall' && (
        <div className="bg-[#171A21] border border-white/10 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs text-zinc-400">
                <th className="py-3.5 px-5 font-medium w-20">순위</th>
                <th className="py-3.5 px-4 font-medium">플레이어</th>
                <th className="py-3.5 px-4 font-medium text-right">랭킹 등록 수</th>
                <th className="py-3.5 px-5 font-medium text-right">종합 최고 점수</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8">
              {loadingOverall ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-xs text-zinc-400">
                    글로벌 랭킹을 불러오는 중...
                  </td>
                </tr>
              ) : overallPlayers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-xs text-zinc-400">
                    아직 등록된 글로벌 랭커가 없습니다. 로그인 후 게임을 플레이해 첫 1위에 도전하세요!
                  </td>
                </tr>
              ) : (
                overallPlayers.map((player, idx) => {
                  const isMe = user?.uid === player.uid;
                  return (
                    <tr
                      key={player.uid}
                      className={isMe ? 'bg-[#E53935]/10' : 'hover:bg-white/[0.02]'}
                    >
                      <td className="py-3.5 px-5 font-mono-num font-bold">
                        <span
                          className={
                            idx === 0
                              ? 'text-amber-400'
                              : idx === 1
                                ? 'text-zinc-200'
                                : idx === 2
                                  ? 'text-amber-600'
                                  : 'text-zinc-400'
                          }
                        >
                          {idx + 1}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-[#F4F4F0]">
                        <span className="inline-flex items-center gap-2">
                          {idx === 0 && <Trophy className="w-3.5 h-3.5 text-amber-400" />}
                          <span>{player.nickname}</span>
                          {isMe && <span className="text-xs text-[#FCA5A5]">(나)</span>}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-zinc-300">
                        {player.gamesPlayed.toLocaleString()}회
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono-num font-bold text-amber-400">
                        {player.totalScore.toLocaleString()}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'per-game' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <label htmlFor="ranking-game-select" className="text-xs text-zinc-400">
                게임 선택
              </label>
              <select
                id="ranking-game-select"
                value={selectedGameId}
                onChange={(e) => setSelectedGameId(e.target.value)}
                className="px-3 py-2 text-sm bg-[#171A21] border border-white/10 rounded-lg text-[#F4F4F0] focus:outline-none focus:border-[#E53935] cursor-pointer"
              >
                {GAMES_CATALOG.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.titleKo} ({g.platformLabel})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => onLaunchGame(selectedGame)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#222631] hover:bg-[#E53935] text-white rounded-lg transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{selectedGame.titleKo} 플레이</span>
            </button>
          </div>

          <div className="bg-[#171A21] border border-white/10 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs text-zinc-400">
                  <th className="py-3.5 px-5 font-medium w-20">순위</th>
                  <th className="py-3.5 px-4 font-medium">플레이어</th>
                  <th className="py-3.5 px-4 font-medium">난이도</th>
                  <th className="py-3.5 px-5 font-medium text-right">최고 점수</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {loadingGame ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-xs text-zinc-400">
                      게임별 랭킹을 불러오는 중...
                    </td>
                  </tr>
                ) : gameEntries.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-xs text-zinc-400">
                      아직 이 게임에 등록된 랭킹 기록이 없습니다. 첫 기록을 세워보세요!
                    </td>
                  </tr>
                ) : (
                  gameEntries.map((entry, idx) => {
                    const isMe = user?.uid === entry.userId;
                    return (
                      <tr
                        key={entry.id}
                        className={isMe ? 'bg-[#E53935]/10' : 'hover:bg-white/[0.02]'}
                      >
                        <td className="py-3.5 px-5 font-mono-num font-bold text-zinc-300">
                          {idx + 1}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-[#F4F4F0]">
                          {entry.nickname}
                          {isMe && <span className="ml-2 text-xs text-[#FCA5A5]">(나)</span>}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-zinc-300">
                          {DIFFICULTY_LABELS[entry.difficulty] ?? entry.difficulty}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono-num font-bold text-amber-400">
                          {entry.score.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'local' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-zinc-400">
              현재 브라우저에 저장된 개인 최고 기록입니다 (로그인 여부와 무관하게 저장됨).
            </p>
            <button
              type="button"
              onClick={onClearLocalScores}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-zinc-400 hover:text-red-400 bg-[#171A21] border border-white/10 rounded-lg transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>로컬 기록 초기화</span>
            </button>
          </div>

          <div className="bg-[#171A21] border border-white/10 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs text-zinc-400">
                  <th className="py-3.5 px-5 font-medium">게임명</th>
                  <th className="py-3.5 px-4 font-medium">플랫폼</th>
                  <th className="py-3.5 px-4 font-medium">난이도</th>
                  <th className="py-3.5 px-4 font-medium text-right">최고 기록</th>
                  <th className="py-3.5 px-4 font-medium text-right">플레이 횟수</th>
                  <th className="py-3.5 px-5 font-medium text-right">실행</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {GAMES_CATALOG.map((game) => {
                  const rec = highScores[game.id];
                  const cfg = getGameConfigOrDefault(gameConfigs, game.id);
                  return (
                    <tr key={game.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-5 font-medium text-[#F4F4F0]">{game.titleKo}</td>
                      <td className="py-3 px-4 text-zinc-400 text-xs">{game.platformLabel}</td>
                      <td className="py-3 px-4 text-xs text-zinc-300">
                        {DIFFICULTY_LABELS[cfg.difficulty]}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-semibold text-amber-400">
                        {(rec?.bestScore ?? 0).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-zinc-300">
                        {rec?.playCount ?? 0}회
                      </td>
                      <td className="py-3 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => onLaunchGame(game)}
                          className="px-3 py-1 text-xs font-medium text-zinc-200 hover:text-white bg-white/8 hover:bg-[#E53935] rounded transition-colors cursor-pointer whitespace-nowrap"
                        >
                          실행
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
};
