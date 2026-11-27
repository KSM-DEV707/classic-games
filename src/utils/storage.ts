import { EmulatorSettings, GameConfigState, HighScoreRecord } from '../types/game';
import { getDefaultGameConfig } from './gameConfig';

const SCORES_KEY = 'retro_archive_high_scores_v1';
const SETTINGS_KEY = 'retro_archive_emu_settings_v1';
const SAVE_STATE_PREFIX = 'retro_archive_save_state_v1_';
const GAME_CONFIGS_KEY = 'retro_archive_game_configs_v1';

export const DEFAULT_SETTINGS: EmulatorSettings = {
  crtScanlines: true,
  pixelCrisp: true,
  soundEnabled: true,
  volume: 0.35,
  showVirtualPad: false,
};

export function loadAllGameConfigs(): Record<string, GameConfigState> {
  try {
    const raw = localStorage.getItem(GAME_CONFIGS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, GameConfigState>;
  } catch {
    return {};
  }
}

export function getGameConfigOrDefault(
  configs: Record<string, GameConfigState>,
  gameId: string
): GameConfigState {
  const saved = configs[gameId];
  if (!saved) return getDefaultGameConfig(gameId);
  return {
    difficulty: saved.difficulty ?? 'normal',
    advancedMode: Boolean(saved.advancedMode),
    stats: {
      ...getDefaultGameConfig(gameId).stats,
      ...(saved.stats ?? {}),
    },
  };
}

export function saveGameConfig(
  gameId: string,
  config: GameConfigState
): Record<string, GameConfigState> {
  const all = loadAllGameConfigs();
  all[gameId] = config;
  try {
    localStorage.setItem(GAME_CONFIGS_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors
  }
  return all;
}

export function loadHighScores(): Record<string, HighScoreRecord> {
  try {
    const raw = localStorage.getItem(SCORES_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, HighScoreRecord>;
  } catch {
    return {};
  }
}

export function recordGameScore(gameId: string, score: number): Record<string, HighScoreRecord> {
  const scores = loadHighScores();
  const prev = scores[gameId];
  const now = new Date().toISOString();
  scores[gameId] = {
    gameId,
    bestScore: Math.max(prev?.bestScore ?? 0, score),
    lastPlayedAt: now,
    playCount: (prev?.playCount ?? 0) + 1,
  };
  try {
    localStorage.setItem(SCORES_KEY, JSON.stringify(scores));
  } catch {
    // Ignore storage quota errors
  }
  return scores;
}

export function clearAllHighScores(): Record<string, HighScoreRecord> {
  try {
    localStorage.removeItem(SCORES_KEY);
  } catch {
    // Ignore
  }
  return {};
}

export function loadEmulatorSettings(): EmulatorSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<EmulatorSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveEmulatorSettings(settings: EmulatorSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export interface SavedStateEnvelope {
  savedAt: string;
  label: string;
  payload: unknown;
}

export function saveEmulatorState(slotId: string, label: string, payload: unknown): SavedStateEnvelope | null {
  const envelope: SavedStateEnvelope = {
    savedAt: new Date().toISOString(),
    label,
    payload,
  };
  try {
    localStorage.setItem(`${SAVE_STATE_PREFIX}${slotId}`, JSON.stringify(envelope));
    return envelope;
  } catch {
    return null;
  }
}

export function loadEmulatorState(slotId: string): SavedStateEnvelope | null {
  try {
    const raw = localStorage.getItem(`${SAVE_STATE_PREFIX}${slotId}`);
    if (!raw) return null;
    return JSON.parse(raw) as SavedStateEnvelope;
  } catch {
    return null;
  }
}

export function hasSavedState(slotId: string): boolean {
  try {
    return localStorage.getItem(`${SAVE_STATE_PREFIX}${slotId}`) !== null;
  } catch {
    return false;
  }
}
