import React, { useEffect, useState } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { Check, LogOut, Mail, RefreshCw, ShieldCheck, UploadCloud, User as UserIcon, X } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  PublicPlayerProfile,
  ensureUserProfile,
  sanitizeNickname,
  updateNickname,
} from '../services/firebaseRanking';

interface AuthModalProps {
  isOpen: boolean;
  user: User | null;
  profile: PublicPlayerProfile | null;
  localGamesWithScoreCount: number;
  onProfileUpdated: (next: PublicPlayerProfile | null) => void;
  onSyncLocalScores: () => Promise<void>;
  onClose: () => void;
}

type AuthMode = 'login' | 'signup';

function formatAuthError(error: unknown): { message: string; showProviderGuide: boolean } {
  const code = typeof error === 'object' && error && 'code' in error ? String((error as { code: string }).code) : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return {
        message:
          'Firebase 프로젝트에서 이메일/비밀번호 로그인 방식이 아직 활성화되지 않았습니다. 위의 Google 계정으로 계속하시거나 Firebase 콘솔에서 이메일/비밀번호 제공업체를 활성화해 주세요.',
        showProviderGuide: true,
      };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return { message: '이메일 또는 비밀번호가 일치하지 않습니다.', showProviderGuide: false };
    case 'auth/email-already-in-use':
      return { message: '이미 가입된 이메일 주소입니다. 로그인 탭에서 로그인해 주세요.', showProviderGuide: false };
    case 'auth/weak-password':
      return { message: '비밀번호는 최소 6자 이상으로 입력해 주세요.', showProviderGuide: false };
    case 'auth/invalid-email':
      return { message: '유효한 이메일 주소를 입력해 주세요.', showProviderGuide: false };
    case 'auth/popup-closed-by-user':
      return { message: '로그인 창이 닫혔습니다. 다시 시도해 주세요.', showProviderGuide: false };
    case 'auth/popup-blocked':
      return { message: '브라우저에서 팝업이 차단되었습니다. 팝업 차단을 해제한 뒤 다시 시도해 주세요.', showProviderGuide: false };
    case 'auth/too-many-requests':
      return { message: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.', showProviderGuide: false };
    default:
      return {
        message: error instanceof Error ? error.message : '인증 처리 중 오류가 발생했습니다.',
        showProviderGuide: false,
      };
  }
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  user,
  profile,
  localGamesWithScoreCount,
  onProfileUpdated,
  onSyncLocalScores,
  onClose,
}) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [editNick, setEditNick] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showProviderGuide, setShowProviderGuide] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null);
      setShowProviderGuide(false);
      setInfoMsg(null);
      if (profile?.nickname) {
        setEditNick(profile.nickname);
      } else if (user?.displayName || user?.email) {
        setEditNick(sanitizeNickname(user.displayName, user.email));
      }
    }
  }, [isOpen, profile?.nickname, user]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleGoogleAuth = async () => {
    setBusy(true);
    setErrorMsg(null);
    setShowProviderGuide(false);
    setInfoMsg(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const ensured = await ensureUserProfile(cred.user);
      onProfileUpdated(ensured);
      setInfoMsg('Google 계정으로 로그인되었습니다.');
    } catch (err) {
      const formatted = formatAuthError(err);
      setErrorMsg(formatted.message);
      setShowProviderGuide(formatted.showProviderGuide);
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setShowProviderGuide(false);
    setInfoMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMsg('이메일과 비밀번호를 모두 입력해 주세요.');
      setBusy(false);
      return;
    }

    try {
      if (mode === 'signup') {
        const cleanNick = sanitizeNickname(nickname, trimmedEmail);
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        await updateProfile(cred.user, { displayName: cleanNick });
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Non-fatal if verification email rate-limited
        }
        setInfoMsg(
          '회원가입이 완료되었습니다. 가입하신 이메일로 발송된 인증 링크를 확인하시면 글로벌 랭킹에 점수를 등록할 수 있습니다.'
        );
      } else {
        const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
        if (cred.user.emailVerified) {
          const ensured = await ensureUserProfile(cred.user);
          onProfileUpdated(ensured);
          setInfoMsg('로그인되었습니다.');
        } else {
          setInfoMsg('로그인되었습니다. 글로벌 랭킹 등록을 위해 이메일 인증을 완료해 주세요.');
        }
      }
      setPassword('');
    } catch (err) {
      const formatted = formatAuthError(err);
      setErrorMsg(formatted.message);
      setShowProviderGuide(formatted.showProviderGuide);
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    if (!auth.currentUser) return;
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await auth.currentUser.reload();
      if (auth.currentUser.emailVerified) {
        const ensured = await ensureUserProfile(auth.currentUser);
        onProfileUpdated(ensured);
        setInfoMsg('이메일 인증이 확인되었습니다! 이제 글로벌 랭킹에 점수가 자동 등록됩니다.');
      } else {
        setErrorMsg('아직 이메일 인증이 완료되지 않았습니다. 받은편지함 또는 스팸함을 확인해 주세요.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '인증 확인에 실패했습니다.');
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await sendEmailVerification(auth.currentUser);
      setInfoMsg('인증 메일을 다시 발송했습니다.');
    } catch (err) {
      setErrorMsg(formatAuthError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNickname = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const updated = await updateNickname(user, editNick);
      onProfileUpdated(
        profile
          ? { ...profile, nickname: updated }
          : {
              uid: user.uid,
              nickname: updated,
              totalScore: 0,
              gamesPlayed: 0,
              isPublic: true,
            }
      );
      setEditNick(updated);
      setInfoMsg(`닉네임이 '${updated}'(으)로 변경되었습니다.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '닉네임 변경에 실패했습니다.');
    } finally {
      setBusy(false);
    }
  };

  const handleSyncScores = async () => {
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await onSyncLocalScores();
      setInfoMsg('브라우저의 최고 기록을 글로벌 랭킹에 반영했습니다.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '기록 동기화에 실패했습니다.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await signOut(auth);
      onProfileUpdated(null);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '로그아웃에 실패했습니다.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="계정 로그인 및 회원가입"
    >
      <div className="w-full max-w-md bg-[#13161D] border border-white/12 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#181B24]">
          <div className="flex items-center gap-2.5">
            <UserIcon className="w-4 h-4 text-[#E53935]" />
            <h2 className="text-base font-bold text-[#F4F4F0]">
              {user ? '플레이어 계정 관리' : '레트로 아카이브 계정'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {errorMsg && (
            <div className="p-3.5 rounded-lg bg-red-500/12 border border-red-500/35 text-xs text-red-200 leading-relaxed space-y-2">
              <p>{errorMsg}</p>
              {showProviderGuide && (
                <a
                  href="https://console.firebase.google.com/project/optical-algebra-zfs6l/authentication/providers"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block underline text-amber-300 hover:text-amber-200"
                >
                  Firebase Authentication 제공업체 설정 열기
                </a>
              )}
            </div>
          )}

          {infoMsg && (
            <div className="p-3.5 rounded-lg bg-emerald-500/12 border border-emerald-500/35 text-xs text-emerald-200 leading-relaxed">
              {infoMsg}
            </div>
          )}

          {!user ? (
            <>
              <div className="grid grid-cols-2 p-1 bg-[#0E1015] border border-white/10 rounded-lg text-xs font-medium">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg(null);
                    setShowProviderGuide(false);
                  }}
                  className={`py-2 rounded-md transition-colors cursor-pointer ${
                    mode === 'login' ? 'bg-[#E53935] text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  로그인
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setErrorMsg(null);
                    setShowProviderGuide(false);
                  }}
                  className={`py-2 rounded-md transition-colors cursor-pointer ${
                    mode === 'signup' ? 'bg-[#E53935] text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  회원가입
                </button>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleAuth}
                className="w-full py-2.5 px-4 bg-white hover:bg-zinc-200 disabled:opacity-50 text-zinc-900 font-semibold text-sm rounded-lg transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>Google 계정으로 {mode === 'login' ? '로그인' : '빠른 가입'}</span>
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-1 border-t border-white/10" />
                <span className="px-3 text-[11px] text-zinc-500">또는 이메일 사용</span>
                <div className="flex-1 border-t border-white/10" />
              </div>

              <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                {mode === 'signup' && (
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1.5" htmlFor="auth-nickname">
                      랭킹 표시 닉네임
                    </label>
                    <input
                      id="auth-nickname"
                      type="text"
                      maxLength={24}
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      placeholder="최대 24자 (비워두면 이메일 아이디 사용)"
                      className="w-full px-3 py-2 text-sm bg-[#0E1015] border border-white/12 rounded-lg text-[#F4F4F0] placeholder:text-zinc-600 focus:outline-none focus:border-[#E53935]"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5" htmlFor="auth-email">
                    이메일
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="player@example.com"
                    className="w-full px-3 py-2 text-sm bg-[#0E1015] border border-white/12 rounded-lg text-[#F4F4F0] placeholder:text-zinc-600 focus:outline-none focus:border-[#E53935]"
                  />
                </div>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5" htmlFor="auth-password">
                    비밀번호
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="6자 이상 입력"
                    className="w-full px-3 py-2 text-sm bg-[#0E1015] border border-white/12 rounded-lg text-[#F4F4F0] placeholder:text-zinc-600 focus:outline-none focus:border-[#E53935]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 text-sm font-semibold bg-[#E53935] hover:bg-[#D32F2F] disabled:opacity-50 text-white rounded-lg transition-colors cursor-pointer"
                >
                  {busy
                    ? '처리 중...'
                    : mode === 'login'
                      ? '이메일로 로그인'
                      : '이메일로 회원가입'}
                </button>
              </form>

              <div className="pt-3 border-t border-white/10 flex flex-col gap-2 text-center">
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-2 text-xs font-medium text-zinc-300 hover:text-white bg-white/5 hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                >
                  로그인 없이 게스트로 계속 플레이
                </button>
                <p className="text-[11px] text-zinc-500">
                  게스트 모드에서도 모든 게임 플레이와 브라우저 내 기록 저장이 가능합니다.
                </p>
              </div>
            </>
          ) : (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-[#0E1015] border border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                  <span>계정 이메일</span>
                  <span className="font-mono-num text-zinc-200 truncate">{user.email}</span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                  <span>인증 상태</span>
                  {user.emailVerified ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      인증됨 (글로벌 랭킹 연동)
                    </span>
                  ) : (
                    <span className="text-amber-400 font-medium">이메일 인증 대기 중</span>
                  )}
                </div>
                {profile && (
                  <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                    <span>글로벌 종합 점수</span>
                    <span className="font-mono-num font-semibold text-amber-400">
                      {profile.totalScore.toLocaleString()}
                    </span>
                  </div>
                )}
              </div>

              {!user.emailVerified ? (
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-3">
                  <div className="flex items-start gap-2.5 text-xs text-amber-200 leading-relaxed">
                    <Mail className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                    <p>
                      글로벌 랭킹 보안을 위해 이메일 인증이 필요합니다. 메일함에서 인증 링크를 누른 뒤 아래 확인 버튼을 눌러주세요.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleCheckVerified}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-black rounded-md cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>인증 완료 확인</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleResendVerification}
                      className="px-3 py-1.5 text-xs font-medium bg-white/8 hover:bg-white/14 text-zinc-200 rounded-md cursor-pointer"
                    >
                      인증 메일 재발송
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <form onSubmit={handleSaveNickname} className="space-y-2">
                    <label className="block text-xs text-zinc-400" htmlFor="edit-nickname">
                      랭킹 닉네임 변경
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="edit-nickname"
                        type="text"
                        maxLength={24}
                        required
                        value={editNick}
                        onChange={(e) => setEditNick(e.target.value)}
                        className="flex-1 px-3 py-2 text-sm bg-[#0E1015] border border-white/12 rounded-lg text-[#F4F4F0] focus:outline-none focus:border-[#E53935]"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold bg-[#E53935] hover:bg-[#D32F2F] disabled:opacity-50 text-white rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>저장</span>
                      </button>
                    </div>
                  </form>

                  {localGamesWithScoreCount > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSyncScores}
                      className="w-full py-2.5 px-4 text-xs font-medium bg-white/8 hover:bg-white/14 disabled:opacity-50 text-zinc-100 rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <UploadCloud className="w-4 h-4 text-amber-400" />
                      <span>로컬 최고 기록 ({localGamesWithScoreCount}개 게임) 랭킹에 동기화</span>
                    </button>
                  )}
                </>
              )}

              <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium bg-white/8 hover:bg-white/14 text-zinc-200 rounded-lg cursor-pointer"
                >
                  계속 플레이
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-red-300 hover:text-red-200 bg-red-500/10 hover:bg-red-500/20 rounded-lg cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>로그아웃</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
