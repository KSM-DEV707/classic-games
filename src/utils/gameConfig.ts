import { DifficultyLevel, GameConfigState, GameStatKey, StatDefinition } from '../types/game';

export const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  easy: '쉬움',
  normal: '보통',
  hard: '어려움',
  custom: '사용자 지정',
};

const STAT_DEFS: Record<string, StatDefinition[]> = {
  'block-drop': [
    { key: 'startingLevel', label: '시작 레벨', unit: 'Lv', min: 1, max: 10, step: 1 },
    { key: 'enemySpeed', label: '낙하 속도 배율', unit: 'x', min: 0.5, max: 2.2, step: 0.1 },
    { key: 'scoreMultiplier', label: '점수 배율', unit: 'x', min: 0.5, max: 3.0, step: 0.5 },
    { key: 'ghostPiece', label: '고스트 블록 안내', min: 0, max: 1, step: 1, kind: 'toggle' },
  ],
  'space-invaders': [
    { key: 'startingLives', label: '초기 목숨', unit: '기', min: 1, max: 9, step: 1 },
    { key: 'playerSpeed', label: '포대 이동 속도', unit: 'x', min: 0.6, max: 2.0, step: 0.1 },
    { key: 'enemySpeed', label: '외계 함대 속도', unit: 'x', min: 0.5, max: 2.0, step: 0.1 },
    { key: 'fireRate', label: '레이저 연사 속도', unit: 'x', min: 0.6, max: 2.2, step: 0.1 },
    { key: 'scoreMultiplier', label: '점수 배율', unit: 'x', min: 0.5, max: 3.0, step: 0.5 },
  ],
  'pac-maze': [
    { key: 'startingLives', label: '초기 목숨', unit: '개', min: 1, max: 9, step: 1 },
    { key: 'playerSpeed', label: '이동 속도', unit: 'x', min: 0.7, max: 1.8, step: 0.1 },
    { key: 'enemySpeed', label: '고스트 속도', unit: 'x', min: 0.6, max: 1.8, step: 0.1 },
    { key: 'powerDuration', label: '파워 쿠키 지속시간', unit: '초', min: 3, max: 14, step: 1 },
    { key: 'scoreMultiplier', label: '점수 배율', unit: 'x', min: 0.5, max: 3.0, step: 0.5 },
  ],
  'star-fighter': [
    { key: 'startingLives', label: '초기 기체 수', unit: '기', min: 1, max: 9, step: 1 },
    { key: 'startingLevel', label: '시작 스테이지', unit: '탄', min: 1, max: 9, step: 1 },
    { key: 'playerSpeed', label: '전투기 기동성', unit: 'x', min: 0.7, max: 2.0, step: 0.1 },
    { key: 'enemySpeed', label: '적 탄막 · 이동 속도', unit: 'x', min: 0.5, max: 2.0, step: 0.1 },
    { key: 'fireRate', label: '연사 속도', unit: 'x', min: 0.6, max: 2.2, step: 0.1 },
    { key: 'scoreMultiplier', label: '점수 배율', unit: 'x', min: 0.5, max: 3.0, step: 0.5 },
  ],
  'river-hopper': [
    { key: 'startingLives', label: '초기 목숨', unit: '회', min: 1, max: 9, step: 1 },
    { key: 'enemySpeed', label: '차량 · 통나무 유속', unit: 'x', min: 0.5, max: 2.0, step: 0.1 },
    { key: 'scoreMultiplier', label: '점수 배율', unit: 'x', min: 0.5, max: 3.0, step: 0.5 },
  ],
  'brick-breaker': [
    { key: 'startingLives', label: '초기 볼 개수', unit: '개', min: 1, max: 9, step: 1 },
    { key: 'paddleWidth', label: '패들 너비', unit: 'px', min: 52, max: 140, step: 4 },
    { key: 'playerSpeed', label: '패들 속도', unit: 'x', min: 0.7, max: 2.0, step: 0.1 },
    { key: 'enemySpeed', label: '공 속도 배율', unit: 'x', min: 0.6, max: 1.9, step: 0.1 },
    { key: 'scoreMultiplier', label: '점수 배율', unit: 'x', min: 0.5, max: 3.0, step: 0.5 },
  ],
  'snake-dx': [
    { key: 'playerSpeed', label: '기본 진행 속도', unit: 'x', min: 0.6, max: 2.2, step: 0.1 },
    { key: 'scoreMultiplier', label: '점수 배율', unit: 'x', min: 0.5, max: 3.0, step: 0.5 },
    { key: 'wrapMode', label: '벽 통과 허용', min: 0, max: 1, step: 1, kind: 'toggle' },
  ],
  minesweeper: [
    { key: 'boardSize', label: '격자 크기', unit: '칸', min: 8, max: 14, step: 1 },
    { key: 'mineCount', label: '지뢰 매설 수', unit: '개', min: 5, max: 36, step: 1 },
    { key: 'scoreMultiplier', label: '점수 배율', unit: 'x', min: 0.5, max: 3.0, step: 0.5 },
  ],
  'nes-emulator': [
    { key: 'emulationSpeed', label: 'CPU 클럭 속도', unit: 'x', min: 0.5, max: 2.0, step: 0.1 },
  ],
  'chip8-collection': [
    { key: 'emulationSpeed', label: 'VM 실행 클럭', unit: 'x', min: 0.5, max: 2.0, step: 0.1 },
  ],
  asteroids: [
    { key: 'startingLives', label: '초기 우주선', unit: '기', min: 1, max: 9, step: 1 },
    { key: 'asteroidCount', label: '초기 소행성 수', unit: '개', min: 3, max: 10, step: 1 },
    { key: 'playerSpeed', label: '추진 · 선회 속도', unit: 'x', min: 0.7, max: 1.8, step: 0.1 },
    { key: 'enemySpeed', label: '소행성 표류 속도', unit: 'x', min: 0.5, max: 2.0, step: 0.1 },
    { key: 'fireRate', label: '연사 속도', unit: 'x', min: 0.6, max: 2.2, step: 0.1 },
    { key: 'scoreMultiplier', label: '점수 배율', unit: 'x', min: 0.5, max: 3.0, step: 0.5 },
  ],
  centipede: [
    { key: 'startingLives', label: '초기 목숨', unit: '기', min: 1, max: 9, step: 1 },
    { key: 'centipedeLength', label: '지네 마디 길이', unit: '마디', min: 6, max: 20, step: 1 },
    { key: 'playerSpeed', label: '이동 속도', unit: 'x', min: 0.7, max: 1.8, step: 0.1 },
    { key: 'enemySpeed', label: '지네 · 거미 속도', unit: 'x', min: 0.5, max: 2.0, step: 0.1 },
    { key: 'fireRate', label: '발사 연사 속도', unit: 'x', min: 0.6, max: 2.2, step: 0.1 },
    { key: 'scoreMultiplier', label: '점수 배율', unit: 'x', min: 0.5, max: 3.0, step: 0.5 },
  ],
  'road-racer': [
    { key: 'initialFuel', label: '초기 연료량', unit: '%', min: 50, max: 150, step: 10 },
    { key: 'playerSpeed', label: '차량 주행 속도', unit: 'x', min: 0.7, max: 1.8, step: 0.1 },
    { key: 'enemySpeed', label: '교통량 · 도로 속도', unit: 'x', min: 0.6, max: 2.0, step: 0.1 },
    { key: 'scoreMultiplier', label: '점수 배율', unit: 'x', min: 0.5, max: 3.0, step: 0.5 },
  ],
  'table-pong': [
    { key: 'targetScore', label: '목표 승리 점수', unit: '점', min: 3, max: 15, step: 1 },
    { key: 'paddleWidth', label: '패들 길이', unit: 'px', min: 40, max: 110, step: 6 },
    { key: 'playerSpeed', label: '패들 반응 속도', unit: 'x', min: 0.7, max: 1.8, step: 0.1 },
    { key: 'enemySpeed', label: '공 속도 · AI 난이도', unit: 'x', min: 0.6, max: 1.9, step: 0.1 },
    { key: 'scoreMultiplier', label: '점수 배율', unit: 'x', min: 0.5, max: 3.0, step: 0.5 },
  ],
  'missile-command': [
    { key: 'ammoCount', label: '웨이브당 요격탄', unit: '발', min: 12, max: 45, step: 3 },
    { key: 'enemySpeed', label: '미사일 낙하 속도', unit: 'x', min: 0.5, max: 2.0, step: 0.1 },
    { key: 'fireRate', label: '폭발 반경 배율', unit: 'x', min: 0.7, max: 1.8, step: 0.1 },
    { key: 'scoreMultiplier', label: '점수 배율', unit: 'x', min: 0.5, max: 3.0, step: 0.5 },
  ],
  'bubble-shooter': [
    { key: 'bubbleColors', label: '구슬 색상 종류', unit: '색', min: 3, max: 6, step: 1 },
    { key: 'enemySpeed', label: '천장 하강 압박', unit: 'x', min: 0.5, max: 2.0, step: 0.1 },
    { key: 'playerSpeed', label: '발사 각속도 · 탄속', unit: 'x', min: 0.7, max: 1.8, step: 0.1 },
    { key: 'scoreMultiplier', label: '점수 배율', unit: 'x', min: 0.5, max: 3.0, step: 0.5 },
  ],
};

export function getStatDefinitionsForGame(gameId: string): StatDefinition[] {
  return STAT_DEFS[gameId] ?? [
    { key: 'playerSpeed', label: '플레이 속도', unit: 'x', min: 0.6, max: 2.0, step: 0.1 },
  ];
}

export function buildPresetStats(
  gameId: string,
  level: Exclude<DifficultyLevel, 'custom'>
): Partial<Record<GameStatKey, number>> {
  const defs = getStatDefinitionsForGame(gameId);
  const out: Partial<Record<GameStatKey, number>> = {};

  for (const def of defs) {
    switch (def.key) {
      case 'startingLives':
        out[def.key] = level === 'easy' ? 5 : level === 'normal' ? 3 : 2;
        break;
      case 'startingLevel':
        out[def.key] = level === 'easy' ? 1 : level === 'normal' ? 1 : 4;
        break;
      case 'playerSpeed':
        out[def.key] = level === 'easy' ? 1.1 : level === 'normal' ? 1.0 : 1.0;
        break;
      case 'enemySpeed':
        out[def.key] = level === 'easy' ? 0.75 : level === 'normal' ? 1.0 : 1.4;
        break;
      case 'fireRate':
        out[def.key] = level === 'easy' ? 1.25 : level === 'normal' ? 1.0 : 0.9;
        break;
      case 'scoreMultiplier':
        out[def.key] = level === 'easy' ? 1.0 : level === 'normal' ? 1.0 : 1.5;
        break;
      case 'paddleWidth':
        out[def.key] =
          gameId === 'table-pong'
            ? level === 'easy'
              ? 88
              : level === 'normal'
                ? 70
                : 52
            : level === 'easy'
              ? 108
              : level === 'normal'
                ? 84
                : 64;
        break;
      case 'powerDuration':
        out[def.key] = level === 'easy' ? 9 : level === 'normal' ? 6 : 4;
        break;
      case 'boardSize':
        out[def.key] = level === 'easy' ? 9 : level === 'normal' ? 10 : 12;
        break;
      case 'mineCount':
        out[def.key] = level === 'easy' ? 8 : level === 'normal' ? 14 : 24;
        break;
      case 'emulationSpeed':
        out[def.key] = level === 'easy' ? 0.8 : level === 'normal' ? 1.0 : 1.25;
        break;
      case 'targetScore':
        out[def.key] = level === 'easy' ? 5 : level === 'normal' ? 7 : 11;
        break;
      case 'asteroidCount':
        out[def.key] = level === 'easy' ? 4 : level === 'normal' ? 5 : 8;
        break;
      case 'centipedeLength':
        out[def.key] = level === 'easy' ? 8 : level === 'normal' ? 12 : 16;
        break;
      case 'initialFuel':
        out[def.key] = level === 'easy' ? 120 : level === 'normal' ? 100 : 80;
        break;
      case 'ammoCount':
        out[def.key] = level === 'easy' ? 36 : level === 'normal' ? 27 : 18;
        break;
      case 'bubbleColors':
        out[def.key] = level === 'easy' ? 4 : level === 'normal' ? 5 : 6;
        break;
      case 'wrapMode':
        out[def.key] = level === 'hard' ? 0 : 1;
        break;
      case 'ghostPiece':
        out[def.key] = 1;
        break;
    }
  }

  return out;
}

export function getDefaultGameConfig(gameId: string): GameConfigState {
  return {
    difficulty: 'normal',
    advancedMode: false,
    stats: buildPresetStats(gameId, 'normal'),
  };
}

export function readStat(
  config: GameConfigState | undefined,
  gameId: string,
  key: GameStatKey,
  fallback: number
): number {
  const val = config?.stats?.[key];
  if (typeof val === 'number' && !Number.isNaN(val)) return val;
  const preset = buildPresetStats(gameId, 'normal')[key];
  return typeof preset === 'number' ? preset : fallback;
}
