import type { LevelObjectiveType, MilestoneReward, ShipSkin } from './campaign';

export type GamePhase =
  | 'TITLE_MENU'
  | 'LEVEL_SELECT'
  | 'PLAYING'
  | 'PAUSED'
  | 'LEVEL_COMPLETE'
  | 'FINAL_VICTORY'
  | 'GAME_OVER';

export type PowerUpType = 'spread' | 'rapid' | 'shield' | 'heal' | 'nova';

export type EnemyKind = 'scout' | 'wasp' | 'cruiser' | 'interceptor' | 'boss' | 'finalBoss';

export type AsteroidSize = 'large' | 'medium' | 'small';

export interface ActivePowerUpSummary {
  type: 'spread' | 'rapid';
  remaining: number;
  duration: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  score: number;
  levelScore: number;
  highScore: number;
  isNewBest: boolean;
  lives: number;
  maxLives: number;
  level: number;
  levelTitle: string;
  challengeLabel: string | null;
  isBossLevel: boolean;
  isFinalBossLevel: boolean;
  objectiveType: LevelObjectiveType;
  objectiveProgress: number;
  objectiveTarget: number;
  enemiesDefeated: number;
  combo: number;
  shieldActive: boolean;
  weaponLevel: number;
  activePowerUps: ActivePowerUpSummary[];
  muted: boolean;
  autoFire: boolean;
  bossName: string | null;
  bossHpRatio: number;
  // Rewards & campaign meta
  earnedStars: number;
  creditsEarnedThisLevel: number;
  milestoneJustUnlocked: MilestoneReward | null;
  highestUnlockedLevel: number;
  completedCount: number;
  totalStars: number;
  totalCredits: number;
  completedLevels: Record<number, number>;
  unlockedRewards: string[];
  activeShipSkin: ShipSkin;
  finalBossAura: boolean;
}

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  damage: number;
  friendly: boolean;
  color: string;
  core: string;
  pierce: number;
  life: number;
  trail: boolean;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  scoreValue: number;
  age: number;
  phaseOffset: number;
  anchorX: number;
  targetY: number;
  fireTimer: number;
  windupTimer: number;
  flashTimer: number;
  entered: boolean;
  patternIndex: number;
}

export interface Asteroid {
  id: number;
  size: AsteroidSize;
  variant: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  spin: number;
  hp: number;
  maxHp: number;
  flashTimer: number;
  scoreValue: number;
}

export interface PowerUp {
  id: number;
  type: PowerUpType;
  x: number;
  y: number;
  vy: number;
  age: number;
  radius: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  shrink: boolean;
}

export interface ExplosionRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  thickness: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  large?: boolean;
}

export interface Star {
  x: number;
  y: number;
  layer: 0 | 1 | 2;
  speed: number;
  color: string;
  twinklePhase: number;
  twinkleRate: number;
  kind: 'dot' | 'spark' | 'cross';
}

export interface BackgroundPlanet {
  spriteKey: 'gasGiant' | 'iceMoon' | 'coralPlanet';
  xRatio: number;
  y: number;
  speed: number;
  scale: number;
}

export interface BackgroundGalaxy {
  spriteKey: 'galaxyAmber' | 'galaxyIndigo' | 'galaxyTeal';
  xRatio: number;
  y: number;
  speed: number;
}

export interface WarningMarker {
  x: number;
  life: number;
  maxLife: number;
  color: string;
}

export const GAME_CONSTANTS = {
  LOGICAL_WIDTH: 216,
  LOGICAL_HEIGHT: 384,
  MAX_LIVES: 3,
  PLAYER_SPEED: 132,
  PLAYER_Y_MARGIN: 86,
  PLAYER_HITBOX_RADIUS: 4.0,
  INVULN_DURATION: 1.9,
  SPREAD_DURATION: 12,
  RAPID_DURATION: 10,
  COMBO_TIMEOUT: 3.4,
  MAX_COMBO: 8,
  HIGH_SCORE_KEY: 'star_drift_high_score_v1',
  MUTE_KEY: 'star_drift_muted_v1',
  AUTO_FIRE_KEY: 'star_drift_auto_fire_v1',
} as const;
