export type PlatformCategory = 'all' | 'arcade' | 'handheld' | 'nes' | 'chip8' | 'pc';

export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type VirtualButton = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'A' | 'B' | 'START' | 'SELECT';

export type DifficultyLevel = 'easy' | 'normal' | 'hard' | 'custom';

export type GameStatKey =
  | 'startingLives'
  | 'startingLevel'
  | 'playerSpeed'
  | 'enemySpeed'
  | 'fireRate'
  | 'scoreMultiplier'
  | 'paddleWidth'
  | 'powerDuration'
  | 'mineCount'
  | 'boardSize'
  | 'emulationSpeed'
  | 'targetScore'
  | 'asteroidCount'
  | 'centipedeLength'
  | 'initialFuel'
  | 'ammoCount'
  | 'bubbleColors'
  | 'wrapMode'
  | 'ghostPiece';

export interface StatDefinition {
  key: GameStatKey;
  label: string;
  unit?: string;
  min: number;
  max: number;
  step: number;
  kind?: 'range' | 'toggle';
}

export interface GameConfigState {
  difficulty: DifficultyLevel;
  advancedMode: boolean;
  stats: Partial<Record<GameStatKey, number>>;
}

export interface ControlMapping {
  key: string;
  action: string;
}

export interface GameEntry {
  id: string;
  titleKo: string;
  titleEn: string;
  platform: Exclude<PlatformCategory, 'all'>;
  platformLabel: string;
  year: number;
  genre: string;
  players: string;
  description: string;
  coverImage?: string;
  accentHex: string;
  featured?: boolean;
  controls: ControlMapping[];
  defaultRomId?: string;
}

export interface HighScoreRecord {
  gameId: string;
  bestScore: number;
  lastPlayedAt: string;
  playCount: number;
}

export interface EmulatorSettings {
  crtScanlines: boolean;
  pixelCrisp: boolean;
  soundEnabled: boolean;
  volume: number;
  showVirtualPad: boolean;
}

export interface GameComponentProps {
  isPaused: boolean;
  onScoreChange: (score: number) => void;
  onGameOver: (finalScore: number) => void;
  onStateChange?: (state: GameState) => void;
  virtualInput: Record<VirtualButton, boolean>;
  restartSignal: number;
  pixelCrisp: boolean;
  gameConfig: GameConfigState;
  onRequestSaveRef?: (api: {
    getState: () => unknown;
    setState: (data: unknown) => void;
  }) => void;
}
