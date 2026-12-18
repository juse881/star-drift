import type { EnemyKind } from './types';

export type LevelObjectiveType = 'kills' | 'score' | 'boss';

export type ChallengeKind = 'none' | 'meteor' | 'swift' | 'armored' | 'blitz';

export type ShipSkin = 'default' | 'crimson' | 'sovereign';

export interface MilestoneReward {
  level: number;
  id: string;
  name: string;
  description: string;
  special?: boolean;
  skinUnlock?: ShipSkin;
}

export type DifficultyTier =
  | 'Easy'
  | 'Moderate'
  | 'Challenging'
  | 'Hard'
  | 'Very Hard'
  | 'Expert'
  | 'Extreme'
  | 'Ultimate';

export interface LevelConfig {
  level: number;
  title: string;
  difficultyTier: DifficultyTier;
  sector: number;
  isBoss: boolean;
  isFinalBoss: boolean;
  isChallenge: boolean;
  challenge: ChallengeKind;
  challengeLabel: string | null;
  objectiveType: LevelObjectiveType;
  objectiveTarget: number;
  // Strictly capped difficulty parameters
  maxEnemiesOnScreen: number; // <= 8
  maxAsteroidsOnScreen: number; // <= 5
  enemySpeedMult: number; // <= 2.5
  asteroidSpeedMult: number; // <= 2.0
  minEnemyAttackInterval: number; // >= 1.0 seconds
  bossHp: number; // <= 150 (3 * initial boss hp of 50)
  bossName: string | null;
  spawnInterval: number;
  asteroidInterval: number;
  allowedEnemies: Array<Exclude<EnemyKind, 'boss' | 'finalBoss'>>;
  enemyHpBonus: number;
  creditsReward: number;
  milestoneReward: MilestoneReward | null;
}

export interface CampaignSave {
  highestUnlockedLevel: number; // 1..100
  completedLevels: Record<number, number>; // level -> best stars (1..3)
  unlockedRewards: string[];
  activeShipSkin: ShipSkin;
  totalCredits: number;
  highScore: number;
}

export const CAMPAIGN_LIMITS = {
  TOTAL_LEVELS: 100,
  BASE_BOSS_HP: 50,
  MAX_BOSS_HP: 150, // exact 3x cap
  MAX_ENEMIES_ON_SCREEN: 8,
  MAX_ASTEROIDS_ON_SCREEN: 5,
  MAX_ENEMY_SPEED_MULT: 2.5,
  MAX_ASTEROID_SPEED_MULT: 2.0,
  MIN_ENEMY_ATTACK_INTERVAL: 1.0,
  SAVE_KEY: 'star_drift_campaign_v1',
} as const;

export const MILESTONE_REWARDS: MilestoneReward[] = [
  { level: 5, id: 'twin_cap', name: 'Twin Capacitor', description: '+12% faster fire rate permanently.' },
  { level: 10, id: 'nova_core', name: 'Nova Core', description: 'Start every level with an Energy Shield.', special: true },
  { level: 20, id: 'amber_blasters', name: 'Amber Blasters', description: 'Heavy shots deal +20% bonus damage.', special: true },
  { level: 30, id: 'aegis_hull', name: 'Aegis Hull', description: 'Extended protection window after hits.', special: true },
  { level: 40, id: 'tri_sync', name: 'Tri-Spread Sync', description: 'Start every level with 6s Triple Shot.', special: true },
  { level: 50, id: 'star_engine', name: 'Starlight Engine', description: '+15% ship maneuvering speed.', special: true },
  { level: 60, id: 'rapid_overclock', name: 'Rapid Overclock', description: 'Start every level with 6s Rapid Fire.', special: true },
  { level: 70, id: 'mag_field', name: 'Magnetic Field', description: 'Wider power-up pickup range.', special: true },
  { level: 80, id: 'crimson_wing', name: 'Crimson Wing', description: 'Unlocks the Crimson Ace ship hull.', special: true, skinUnlock: 'crimson' },
  { level: 90, id: 'vanguard_master', name: 'Vanguard Master', description: 'Start every level with Shield + Triple Shot.', special: true },
  { level: 100, id: 'sovereign_ship', name: 'Sovereign Starship', description: 'Exclusive Golden Sovereign hull & Grand Crown.', special: true, skinUnlock: 'sovereign' },
];

const SECTOR_NAMES = [
  'Dawn Belt',
  'Amber Veil',
  'Cobalt Drift',
  'Coral Nebula',
  'Indigo Reach',
  'Silver Rift',
  'Emerald Shoal',
  'Obsidian Gate',
  'Solar Spire',
  'Omega Throne',
];

const BOSS_NAMES = [
  'Iron Warden',
  'Vortex Carrier',
  'Crimson Bastion',
  'Nebula Tyrant',
  'Cobalt Colossus',
  'Solar Reaper',
  'Emerald Dread',
  'Void Sentinel',
  'Starbreaker',
  'Omega Sovereign',
];

const MILESTONE_BY_LEVEL = new Map<number, MilestoneReward>(
  MILESTONE_REWARDS.map((r) => [r.level, r])
);

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

// Piecewise strictly monotonic curve across all 8 difficulty tiers
function computeTierStats(level: number): {
  difficultyTier: DifficultyTier;
  enemySpeed: number;
  asteroidSpeed: number;
  maxEnemies: number;
  maxAsteroids: number;
  spawnInterval: number;
  asteroidInterval: number;
  minAttackInterval: number;
} {
  if (level <= 5) {
    // Levels 1-5: Easy, but requires real attention & skill right from Level 1
    const t = (level - 1) / 4;
    return {
      difficultyTier: 'Easy',
      enemySpeed: lerp(1.22, 1.38, t),
      asteroidSpeed: lerp(1.12, 1.24, t),
      maxEnemies: Math.round(lerp(4, 5, t)),
      maxAsteroids: Math.round(lerp(2, 3, t)),
      spawnInterval: lerp(1.38, 1.15, t),
      asteroidInterval: lerp(2.4, 2.0, t),
      minAttackInterval: lerp(1.95, 1.72, t),
    };
  }
  if (level <= 10) {
    // Levels 6-10: Moderate difficulty
    const t = (level - 6) / 4;
    return {
      difficultyTier: 'Moderate',
      enemySpeed: lerp(1.42, 1.58, t),
      asteroidSpeed: lerp(1.28, 1.40, t),
      maxEnemies: Math.round(lerp(5, 6, t)),
      maxAsteroids: Math.round(lerp(3, 4, t)),
      spawnInterval: lerp(1.12, 0.96, t),
      asteroidInterval: lerp(1.95, 1.70, t),
      minAttackInterval: lerp(1.68, 1.52, t),
    };
  }
  if (level <= 20) {
    // Levels 11-20: Moderately challenging
    const t = (level - 11) / 9;
    return {
      difficultyTier: 'Challenging',
      enemySpeed: lerp(1.61, 1.80, t),
      asteroidSpeed: lerp(1.42, 1.55, t),
      maxEnemies: Math.round(lerp(6, 7, t)),
      maxAsteroids: 4,
      spawnInterval: lerp(0.94, 0.80, t),
      asteroidInterval: lerp(1.66, 1.42, t),
      minAttackInterval: lerp(1.49, 1.32, t),
    };
  }
  if (level <= 40) {
    // Levels 21-40: Hard
    const t = (level - 21) / 19;
    return {
      difficultyTier: 'Hard',
      enemySpeed: lerp(1.82, 2.02, t),
      asteroidSpeed: lerp(1.56, 1.70, t),
      maxEnemies: 7,
      maxAsteroids: Math.round(lerp(4, 5, t)),
      spawnInterval: lerp(0.78, 0.66, t),
      asteroidInterval: lerp(1.40, 1.24, t),
      minAttackInterval: lerp(1.30, 1.18, t),
    };
  }
  if (level <= 60) {
    // Levels 41-60: Very hard
    const t = (level - 41) / 19;
    return {
      difficultyTier: 'Very Hard',
      enemySpeed: lerp(2.04, 2.22, t),
      asteroidSpeed: lerp(1.72, 1.82, t),
      maxEnemies: 8,
      maxAsteroids: 5,
      spawnInterval: lerp(0.65, 0.56, t),
      asteroidInterval: lerp(1.22, 1.12, t),
      minAttackInterval: lerp(1.17, 1.08, t),
    };
  }
  if (level <= 80) {
    // Levels 61-80: Expert difficulty
    const t = (level - 61) / 19;
    return {
      difficultyTier: 'Expert',
      enemySpeed: lerp(2.24, 2.38, t),
      asteroidSpeed: lerp(1.84, 1.92, t),
      maxEnemies: 8,
      maxAsteroids: 5,
      spawnInterval: lerp(0.55, 0.48, t),
      asteroidInterval: lerp(1.10, 1.02, t),
      minAttackInterval: lerp(1.07, 1.02, t),
    };
  }
  if (level <= 99) {
    // Levels 81-99: Extremely challenging
    const t = (level - 81) / 18;
    return {
      difficultyTier: 'Extreme',
      enemySpeed: lerp(2.39, 2.49, t),
      asteroidSpeed: lerp(1.93, 1.99, t),
      maxEnemies: 8,
      maxAsteroids: 5,
      spawnInterval: lerp(0.47, 0.42, t),
      asteroidInterval: lerp(1.00, 0.94, t),
      minAttackInterval: lerp(1.015, 1.00, t),
    };
  }
  // Level 100: Ultimate difficulty with Omega Sovereign final boss
  return {
    difficultyTier: 'Ultimate',
    enemySpeed: 2.5,
    asteroidSpeed: 2.0,
    maxEnemies: 8,
    maxAsteroids: 5,
    spawnInterval: 0.42,
    asteroidInterval: 0.92,
    minAttackInterval: 1.0,
  };
}

export function getLevelConfig(levelInput: number): LevelConfig {
  const level = clamp(Math.floor(levelInput), 1, CAMPAIGN_LIMITS.TOTAL_LEVELS);
  const sector = Math.ceil(level / 10);
  const isFinalBoss = level === 100;
  const isBoss = level % 10 === 0;
  const isChallenge = !isBoss && level % 5 === 0;

  const stats = computeTierStats(level);

  // Challenge modifiers every 5 levels (non-boss)
  let challenge: ChallengeKind = 'none';
  let challengeLabel: string | null = null;
  if (isChallenge) {
    const cycle: ChallengeKind[] = ['meteor', 'swift', 'armored', 'blitz'];
    challenge = cycle[Math.floor((level / 5) - 1) % cycle.length];
    challengeLabel =
      challenge === 'meteor'
        ? 'Meteor Shower'
        : challenge === 'swift'
          ? 'Swift Squad'
          : challenge === 'armored'
            ? 'Armored Wave'
            : 'Interceptor Blitz';
  }

  // Introduce enemy variety much earlier for engaging early gameplay!
  const allowedEnemies: Array<Exclude<EnemyKind, 'boss' | 'finalBoss'>> = ['scout'];
  if (level >= 2) allowedEnemies.push('wasp');
  if (level >= 4) allowedEnemies.push('interceptor');
  if (level >= 7) allowedEnemies.push('cruiser');

  // Strictly enforce hard difficulty caps
  const enemySpeedMult = Number(
    clamp(
      stats.enemySpeed + (challenge === 'swift' || challenge === 'blitz' ? 0.08 : 0),
      1.0,
      CAMPAIGN_LIMITS.MAX_ENEMY_SPEED_MULT
    ).toFixed(3)
  );

  const asteroidSpeedMult = Number(
    clamp(
      stats.asteroidSpeed + (challenge === 'meteor' ? 0.08 : 0),
      1.0,
      CAMPAIGN_LIMITS.MAX_ASTEROID_SPEED_MULT
    ).toFixed(3)
  );

  const maxEnemiesOnScreen = Math.round(
    clamp(
      isBoss ? 2 : stats.maxEnemies + (challenge === 'blitz' ? 1 : 0),
      2,
      CAMPAIGN_LIMITS.MAX_ENEMIES_ON_SCREEN
    )
  );

  const maxAsteroidsOnScreen = Math.round(
    clamp(
      isBoss ? (level >= 40 ? 3 : 2) : stats.maxAsteroids + (challenge === 'meteor' ? 1 : 0),
      1,
      CAMPAIGN_LIMITS.MAX_ASTEROIDS_ON_SCREEN
    )
  );

  const minEnemyAttackInterval = Number(
    clamp(stats.minAttackInterval, CAMPAIGN_LIMITS.MIN_ENEMY_ATTACK_INTERVAL, 3.0).toFixed(3)
  );

  // Boss HP scales linearly from 50 (Level 10) to 150 (Level 100 = exact 3x cap)
  const bossIndex = Math.max(0, Math.floor(level / 10) - 1);
  const bossHp = isBoss
    ? Math.round(
        clamp(
          CAMPAIGN_LIMITS.BASE_BOSS_HP +
            (bossIndex / 9) * (CAMPAIGN_LIMITS.MAX_BOSS_HP - CAMPAIGN_LIMITS.BASE_BOSS_HP),
          CAMPAIGN_LIMITS.BASE_BOSS_HP,
          CAMPAIGN_LIMITS.MAX_BOSS_HP
        )
      )
    : 0;

  // Engaging objectives scaled cleanly with each level
  let objectiveType: LevelObjectiveType;
  let objectiveTarget: number;
  if (isBoss) {
    objectiveType = 'boss';
    objectiveTarget = 1;
  } else if (level % 2 === 0 && !isChallenge) {
    objectiveType = 'score';
    objectiveTarget = Math.round(1100 + level * 95);
  } else {
    objectiveType = 'kills';
    objectiveTarget = Math.min(42, 9 + Math.floor(level * 0.34) + (isChallenge ? 3 : 0));
  }

  const spawnInterval = Number(
    clamp(
      stats.spawnInterval - (challenge === 'blitz' ? 0.06 : 0),
      0.42,
      2.0
    ).toFixed(3)
  );

  const asteroidInterval = Number(
    clamp(
      stats.asteroidInterval - (challenge === 'meteor' ? 0.25 : 0),
      0.9,
      2.6
    ).toFixed(3)
  );

  const enemyHpBonus = challenge === 'armored' ? 1 : level >= 45 ? 1 : 0;

  const sectorTitle = SECTOR_NAMES[sector - 1] || 'Deep Space';
  const bossName = isBoss ? BOSS_NAMES[bossIndex] || 'Dreadnought' : null;

  const creditsReward = isFinalBoss
    ? 2500
    : isBoss
      ? 200 + bossIndex * 75
      : isChallenge
        ? 85 + level * 3
        : 40 + level * 2;

  return {
    level,
    title: isBoss ? `${bossName}` : `${sectorTitle} ${((level - 1) % 10) + 1}`,
    difficultyTier: stats.difficultyTier,
    sector,
    isBoss,
    isFinalBoss,
    isChallenge,
    challenge,
    challengeLabel,
    objectiveType,
    objectiveTarget,
    maxEnemiesOnScreen,
    maxAsteroidsOnScreen,
    enemySpeedMult,
    asteroidSpeedMult,
    minEnemyAttackInterval,
    bossHp,
    bossName,
    spawnInterval,
    asteroidInterval,
    allowedEnemies,
    enemyHpBonus,
    creditsReward,
    milestoneReward: MILESTONE_BY_LEVEL.get(level) || null,
  };
}

export function createDefaultSave(): CampaignSave {
  return {
    highestUnlockedLevel: 1,
    completedLevels: {},
    unlockedRewards: [],
    activeShipSkin: 'default',
    totalCredits: 0,
    highScore: 0,
  };
}

export function loadCampaignSave(): CampaignSave {
  try {
    const raw = localStorage.getItem(CAMPAIGN_LIMITS.SAVE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<CampaignSave>;
    const highest = clamp(
      typeof parsed.highestUnlockedLevel === 'number' ? Math.floor(parsed.highestUnlockedLevel) : 1,
      1,
      CAMPAIGN_LIMITS.TOTAL_LEVELS
    );
    const completed: Record<number, number> = {};
    if (parsed.completedLevels && typeof parsed.completedLevels === 'object') {
      for (const [k, v] of Object.entries(parsed.completedLevels)) {
        const lvl = Number(k);
        const stars = Number(v);
        if (lvl >= 1 && lvl <= CAMPAIGN_LIMITS.TOTAL_LEVELS && stars >= 1 && stars <= 3) {
          completed[lvl] = Math.floor(stars);
        }
      }
    }
    const unlockedRewards = Array.isArray(parsed.unlockedRewards)
      ? parsed.unlockedRewards.filter((x): x is string => typeof x === 'string')
      : [];
    const skin: ShipSkin =
      parsed.activeShipSkin === 'sovereign' && unlockedRewards.includes('sovereign_ship')
        ? 'sovereign'
        : parsed.activeShipSkin === 'crimson' && unlockedRewards.includes('crimson_wing')
          ? 'crimson'
          : 'default';
    return {
      highestUnlockedLevel: highest,
      completedLevels: completed,
      unlockedRewards,
      activeShipSkin: skin,
      totalCredits: typeof parsed.totalCredits === 'number' && parsed.totalCredits > 0 ? Math.floor(parsed.totalCredits) : 0,
      highScore: typeof parsed.highScore === 'number' && parsed.highScore > 0 ? Math.floor(parsed.highScore) : 0,
    };
  } catch {
    return createDefaultSave();
  }
}

export function saveCampaignProgress(save: CampaignSave): void {
  try {
    localStorage.setItem(CAMPAIGN_LIMITS.SAVE_KEY, JSON.stringify(save));
  } catch {
    // ignore storage quota errors
  }
}

export function countCompletedLevels(save: CampaignSave): number {
  return Object.keys(save.completedLevels).length;
}

export function countTotalStars(save: CampaignSave): number {
  let sum = 0;
  for (const s of Object.values(save.completedLevels)) {
    sum += s;
  }
  return sum;
}
