import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { DifficultyLevel, HighScoreRecord } from '../types/game';

export interface PublicPlayerProfile {
  uid: string;
  nickname: string;
  totalScore: number;
  gamesPlayed: number;
  isPublic: boolean;
}

export interface RankingEntryRecord {
  id: string;
  userId: string;
  nickname: string;
  gameId: string;
  score: number;
  difficulty: DifficultyLevel;
}

export function sanitizeNickname(raw: string | null | undefined, fallbackEmail?: string | null): string {
  const fromEmail = fallbackEmail ? fallbackEmail.split('@')[0] : '';
  const candidate = (raw || fromEmail || '아케이드 플레이어').trim();
  const clamped = candidate.slice(0, 24).trim();
  return clamped.length >= 1 ? clamped : '플레이어';
}

export function sanitizeGameId(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40) || 'unknown';
}

export function sanitizeScore(raw: number): number {
  if (!Number.isFinite(raw) || raw < 0) return 0;
  return Math.min(999999999, Math.round(raw));
}

const inFlightProfileEnsure = new Map<string, Promise<PublicPlayerProfile | null>>();

export async function ensureUserProfile(
  user: User,
  preferredNickname?: string
): Promise<PublicPlayerProfile | null> {
  if (!user || !user.emailVerified) return null;

  const existingInFlight = inFlightProfileEnsure.get(user.uid);
  if (existingInFlight && !preferredNickname) {
    return existingInFlight;
  }

  const run = async (): Promise<PublicPlayerProfile | null> => {
    const userPath = `users/${user.uid}`;
    const privatePath = `users/${user.uid}/private/info`;
    const userRef = doc(db, 'users', user.uid);
    const privateRef = doc(db, 'users', user.uid, 'private', 'info');

    let existingSnap;
    try {
      existingSnap = await getDoc(userRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, userPath);
    }

    if (existingSnap && existingSnap.exists()) {
      const data = existingSnap.data() as PublicPlayerProfile;
      if (
        preferredNickname &&
        preferredNickname.trim() &&
        preferredNickname.trim() !== data.nickname
      ) {
        const nextNick = sanitizeNickname(preferredNickname, user.email);
        try {
          await updateDoc(userRef, {
            nickname: nextNick,
            updatedAt: serverTimestamp(),
          });
          return { ...data, nickname: nextNick };
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, userPath);
        }
      }
      return data;
    }

    const nickname = sanitizeNickname(preferredNickname || user.displayName, user.email);
    const email = (user.email || `${user.uid}@retro.local`).slice(0, 160);

    const batch = writeBatch(db);
    batch.set(userRef, {
      uid: user.uid,
      nickname,
      totalScore: 0,
      gamesPlayed: 0,
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(privateRef, {
      uid: user.uid,
      email,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (error) {
      // If a concurrent login write created the doc first, re-read before failing
      try {
        const retrySnap = await getDoc(userRef);
        if (retrySnap.exists()) {
          return retrySnap.data() as PublicPlayerProfile;
        }
      } catch {
        // Fall through to structured error handler
      }
      handleFirestoreError(error, OperationType.WRITE, `${userPath} + ${privatePath}`);
    }

    return {
      uid: user.uid,
      nickname,
      totalScore: 0,
      gamesPlayed: 0,
      isPublic: true,
    };
  };

  const promise = run().finally(() => {
    if (inFlightProfileEnsure.get(user.uid) === promise) {
      inFlightProfileEnsure.delete(user.uid);
    }
  });
  inFlightProfileEnsure.set(user.uid, promise);
  return promise;
}

export async function updateNickname(user: User, nextNickname: string): Promise<string> {
  if (!user || !user.emailVerified) {
    throw new Error('이메일 인증 완료 후 닉네임을 변경할 수 있습니다.');
  }
  const clean = sanitizeNickname(nextNickname, user.email);
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);

  try {
    await updateDoc(userRef, {
      nickname: clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }

  // Also refresh nickname on user's existing ranking entries
  const q = query(
    collection(db, 'rankings'),
    where('isPublic', '==', true),
    where('userId', '==', user.uid)
  );
  try {
    const snap = await getDocs(q);
    if (!snap.empty) {
      const batch = writeBatch(db);
      snap.forEach((d) => {
        batch.update(d.ref, {
          nickname: clean,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'rankings');
  }

  return clean;
}

export async function submitRankedScore(params: {
  user: User;
  nickname: string;
  gameId: string;
  score: number;
  difficulty: DifficultyLevel;
}): Promise<void> {
  const { user, nickname, difficulty } = params;
  if (!user || !user.emailVerified) return;

  const cleanGameId = sanitizeGameId(params.gameId);
  const cleanScore = sanitizeScore(params.score);
  const cleanNick = sanitizeNickname(nickname, user.email);
  const entryId = `${cleanGameId}_${user.uid}`;
  const entryPath = `rankings/${entryId}`;
  const entryRef = doc(db, 'rankings', entryId);
  const userRef = doc(db, 'users', user.uid);

  // Ensure profile exists first (required by rankings create rule)
  const profile = await ensureUserProfile(user, cleanNick);
  if (!profile) return;

  let existingSnap;
  try {
    existingSnap = await getDoc(entryRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, entryPath);
  }

  if (!existingSnap || !existingSnap.exists()) {
    try {
      const batch = writeBatch(db);
      batch.set(entryRef, {
        userId: user.uid,
        nickname: cleanNick,
        gameId: cleanGameId,
        score: cleanScore,
        difficulty,
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, entryPath);
    }
  } else {
    const prevScore = Number(existingSnap.data()?.score ?? 0);
    if (cleanScore > prevScore) {
      try {
        await updateDoc(entryRef, {
          nickname: cleanNick,
          score: cleanScore,
          difficulty,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, entryPath);
      }
    }
  }

  // Recompute aggregate totalScore from user's verified ranking records
  const userRankQuery = query(
    collection(db, 'rankings'),
    where('isPublic', '==', true),
    where('userId', '==', user.uid)
  );
  let totalScore = cleanScore;
  try {
    const snap = await getDocs(userRankQuery);
    totalScore = snap.docs.reduce((sum, d) => sum + Number(d.data()?.score ?? 0), 0);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'rankings');
  }

  try {
    await updateDoc(userRef, {
      nickname: cleanNick,
      totalScore: Math.min(9999999999, totalScore),
      gamesPlayed: Math.min(1000000, (profile.gamesPlayed ?? 0) + 1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
  }
}

export async function syncLocalScoresToCloud(
  user: User,
  nickname: string,
  localScores: Record<string, HighScoreRecord>
): Promise<void> {
  if (!user || !user.emailVerified) return;
  const entries = Object.values(localScores).filter((r) => r.bestScore > 0);
  for (const rec of entries) {
    await submitRankedScore({
      user,
      nickname,
      gameId: rec.gameId,
      score: rec.bestScore,
      difficulty: 'normal',
    });
  }
}

export function subscribeOverallLeaderboard(
  onData: (players: PublicPlayerProfile[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'users'), where('isPublic', '==', true), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => d.data() as PublicPlayerProfile);
      rows.sort((a, b) => (b.totalScore ?? 0) - (a.totalScore ?? 0));
      onData(rows.slice(0, 30));
    },
    (error) => {
      console.error('Firestore Error (LIST users):', error);
      if (onError) onError(error);
    }
  );
}

export function subscribeGameLeaderboard(
  gameId: string,
  onData: (entries: RankingEntryRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const cleanGameId = sanitizeGameId(gameId);
  const q = query(
    collection(db, 'rankings'),
    where('isPublic', '==', true),
    where('gameId', '==', cleanGameId),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<RankingEntryRecord, 'id'>),
      }));
      rows.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
      onData(rows.slice(0, 30));
    },
    (error) => {
      console.error('Firestore Error (LIST rankings):', error);
      if (onError) onError(error);
    }
  );
}
