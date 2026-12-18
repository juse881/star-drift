import { ArcadeAudio } from './audio';
import {
  CAMPAIGN_LIMITS,
  type CampaignSave,
  countCompletedLevels,
  countTotalStars,
  getLevelConfig,
  type LevelConfig,
  loadCampaignSave,
  type MilestoneReward,
  saveCampaignProgress,
  type ShipSkin,
} from './campaign';
import { getSprites, type SpriteBank } from './sprites';
import {
  type ActivePowerUpSummary,
  type Asteroid,
  type AsteroidSize,
  type BackgroundGalaxy,
  type BackgroundPlanet,
  type Bullet,
  type Enemy,
  type EnemyKind,
  type ExplosionRing,
  type FloatingText,
  GAME_CONSTANTS,
  type GamePhase,
  type HudSnapshot,
  type Particle,
  type PowerUp,
  type PowerUpType,
  type Star,
  type WarningMarker,
} from './types';

interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  fire: boolean;
  pointerActive: boolean;
  pointerTargetX: number;
}

interface PlayerState {
  x: number;
  y: number;
  vx: number;
  baseY: number;
  bank: -1 | 0 | 1;
  fireCooldown: number;
  recoil: number;
  muzzleFlash: number;
  invulnTimer: number;
  flashTimer: number;
  shieldActive: boolean;
  spreadTimer: number;
  rapidTimer: number;
  alive: boolean;
}

const STAR_COLORS = ['#ffffff', '#dce9ff', '#ffe8be', '#ffd0c4', '#b9f0ff', '#a8b5e8'];

// Baseline speeds before applying capped campaign multipliers
const BASE_ENEMY_SPEED = {
  scout: 28,
  wasp: 22,
  cruiser: 15,
  interceptor: 40,
} as const;

const BASE_ASTEROID_SPEED = {
  large: 20,
  medium: 27,
  small: 36,
} as const;

export class StarDriftEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sprites: SpriteBank;
  private audio: ArcadeAudio;
  private onHudChange: (snapshot: HudSnapshot) => void;

  private width: number = GAME_CONSTANTS.LOGICAL_WIDTH;
  private height: number = GAME_CONSTANTS.LOGICAL_HEIGHT;
  private playLeft = 10;
  private playRight: number = GAME_CONSTANTS.LOGICAL_WIDTH - 10;
  private autoFire = false;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private elapsed = 0;

  private phase: GamePhase = 'TITLE_MENU';
  private save: CampaignSave;
  private currentLevelConfig: LevelConfig;
  private currentLevel = 1;

  private score = 0;
  private levelScore = 0;
  private levelKills = 0;
  private isNewBest = false;
  private lives: number = GAME_CONSTANTS.MAX_LIVES;
  private enemiesDefeated = 0;
  private combo = 1;
  private comboTimer = 0;

  private earnedStars = 0;
  private creditsEarnedThisLevel = 0;
  private milestoneJustUnlocked: MilestoneReward | null = null;
  private completionTriggered = false;
  private bossPhase2Triggered = false;

  private spawnTimer = 0.8;
  private asteroidTimer = 1.6;
  private bossSpawned = false;
  private nextEntityId = 1;

  private hitstopTimer = 0;
  private shakeMag = 0;
  private screenFlashAlpha = 0;
  private screenFlashColor = '#fff6d1';
  private demoTimer = 0;

  private player: PlayerState;
  private input: InputState = {
    left: false,
    right: false,
    up: false,
    down: false,
    fire: false,
    pointerActive: false,
    pointerTargetX: 108,
  };

  private bullets: Bullet[] = [];
  private enemies: Enemy[] = [];
  private asteroids: Asteroid[] = [];
  private powerUps: PowerUp[] = [];
  private particles: Particle[] = [];
  private rings: ExplosionRing[] = [];
  private popups: FloatingText[] = [];
  private warnings: WarningMarker[] = [];

  private stars: Star[] = [];
  private planets: BackgroundPlanet[] = [];
  private galaxies: BackgroundGalaxy[] = [];
  private nebulaCanvas: HTMLCanvasElement | null = null;

  private lastHudSignature = '';

  constructor(canvas: HTMLCanvasElement, onHudChange: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not initialize 2D rendering context.');
    }
    this.ctx = context;
    this.ctx.imageSmoothingEnabled = false;
    this.sprites = getSprites();
    this.audio = new ArcadeAudio();
    this.onHudChange = onHudChange;

    this.save = loadCampaignSave();
    this.currentLevel = this.save.highestUnlockedLevel;
    this.currentLevelConfig = getLevelConfig(this.currentLevel);
    this.autoFire = this.readAutoFire();

    this.player = this.createInitialPlayer();
    this.resize();
    this.initBackdrop();
    this.seedAmbientAsteroids();
    this.bindEvents();
    this.emitHud(true);
  }

  private readAutoFire(): boolean {
    try {
      return localStorage.getItem(GAME_CONSTANTS.AUTO_FIRE_KEY) === '1';
    } catch {
      return false;
    }
  }

  public toggleAutoFire(): void {
    this.autoFire = !this.autoFire;
    try {
      localStorage.setItem(GAME_CONSTANTS.AUTO_FIRE_KEY, this.autoFire ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    this.emitHud(true);
  }

  public setShipSkin(skin: ShipSkin): void {
    if (skin === 'sovereign' && !this.save.unlockedRewards.includes('sovereign_ship')) return;
    if (skin === 'crimson' && !this.save.unlockedRewards.includes('crimson_wing')) return;
    this.save.activeShipSkin = skin;
    saveCampaignProgress(this.save);
    this.emitHud(true);
  }

  private hasReward(id: string): boolean {
    return this.save.unlockedRewards.includes(id);
  }

  private vibrate(pattern: number | number[]): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // ignore unsupported vibration API
    }
  }

  private createInitialPlayer(): PlayerState {
    const baseY = this.height - GAME_CONSTANTS.PLAYER_Y_MARGIN;
    return {
      x: this.width / 2,
      y: baseY,
      vx: 0,
      baseY,
      bank: 0,
      fireCooldown: 0,
      recoil: 0,
      muzzleFlash: 0,
      invulnTimer: 0,
      flashTimer: 0,
      shieldActive: false,
      spreadTimer: 0,
      rapidTimer: 0,
      alive: true,
    };
  }

  private initBackdrop(): void {
    this.stars = [];
    const counts: Array<{ layer: 0 | 1 | 2; n: number; minSp: number; maxSp: number }> = [
      { layer: 0, n: 54, minSp: 7, maxSp: 12 },
      { layer: 1, n: 36, minSp: 18, maxSp: 29 },
      { layer: 2, n: 20, minSp: 38, maxSp: 54 },
    ];
    for (const c of counts) {
      for (let i = 0; i < c.n; i++) {
        const roll = Math.random();
        const kind =
          c.layer === 2 && roll > 0.72
            ? 'cross'
            : c.layer >= 1 && roll > 0.65
              ? 'spark'
              : 'dot';
        this.stars.push({
          x: Math.random() * this.width,
          y: Math.random() * this.height,
          layer: c.layer,
          speed: c.minSp + Math.random() * (c.maxSp - c.minSp),
          color: STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)],
          twinklePhase: Math.random() * Math.PI * 2,
          twinkleRate: 1.2 + Math.random() * 2.8,
          kind,
        });
      }
    }

    this.galaxies = [
      { spriteKey: 'galaxyAmber', xRatio: 0.24, y: 66, speed: 2.2 },
      { spriteKey: 'galaxyIndigo', xRatio: 0.76, y: 206, speed: 1.6 },
      { spriteKey: 'galaxyTeal', xRatio: 0.34, y: 318, speed: 1.9 },
    ];

    this.planets = [
      { spriteKey: 'gasGiant', xRatio: 0.74, y: 92, speed: 4.8, scale: 1 },
      { spriteKey: 'iceMoon', xRatio: 0.18, y: 224, speed: 7.8, scale: 1 },
      { spriteKey: 'coralPlanet', xRatio: 0.32, y: -42, speed: 6.4, scale: 1 },
    ];

    this.buildNebulaLayer();
  }

  private buildNebulaLayer(): void {
    const c = document.createElement('canvas');
    c.width = this.width;
    c.height = this.height;
    const ctx = c.getContext('2d')!;

    const bandColors = ['#070816', '#0a0b1f', '#0f102c', '#141232', '#100e28', '#090a1b'];
    const bandH = c.height / bandColors.length;
    for (let y = 0; y < c.height; y++) {
      const f = y / bandH;
      const idx = Math.min(bandColors.length - 1, Math.floor(f));
      const nextIdx = Math.min(bandColors.length - 1, idx + 1);
      const frac = f - idx;
      for (let x = 0; x < c.width; x++) {
        const bayer = (((x & 1) * 2 + (y & 1)) + 0.5) / 4;
        ctx.fillStyle = frac > bayer ? bandColors[nextIdx] : bandColors[idx];
        ctx.fillRect(x, y, 1, 1);
      }
    }

    const clouds = [
      { cx: this.width * 0.28, cy: this.height * 0.26, rx: 68, ry: 54, col: 'rgba(116, 62, 108, 0.14)' },
      { cx: this.width * 0.78, cy: this.height * 0.44, rx: 72, ry: 60, col: 'rgba(54, 102, 130, 0.14)' },
      { cx: this.width * 0.36, cy: this.height * 0.68, rx: 82, ry: 58, col: 'rgba(72, 60, 128, 0.14)' },
      { cx: this.width * 0.74, cy: this.height * 0.84, rx: 64, ry: 48, col: 'rgba(138, 86, 98, 0.11)' },
    ];

    for (const cl of clouds) {
      for (let y = Math.max(0, Math.floor(cl.cy - cl.ry)); y < Math.min(c.height, Math.ceil(cl.cy + cl.ry)); y += 2) {
        for (let x = Math.max(0, Math.floor(cl.cx - cl.rx)); x < Math.min(c.width, Math.ceil(cl.cx + cl.rx)); x += 2) {
          const dx = (x - cl.cx) / cl.rx;
          const dy = (y - cl.cy) / cl.ry;
          const dist = dx * dx + dy * dy;
          if (dist < 1) {
            const noise = Math.sin(x * 0.08 + y * 0.05) * Math.cos(x * 0.04 - y * 0.07);
            const strength = (1 - dist) * (0.65 + noise * 0.35);
            if (strength > 0.36) {
              ctx.fillStyle = cl.col;
              ctx.fillRect(x, y, 2, 2);
            }
          }
        }
      }
    }

    this.nebulaCanvas = c;
  }

  private seedAmbientAsteroids(): void {
    this.asteroids = [];
    for (let i = 0; i < 4; i++) {
      const size: AsteroidSize = i % 2 === 0 ? 'large' : 'medium';
      const ast = this.makeAsteroid(
        size,
        this.playLeft + 22 + Math.random() * (this.playRight - this.playLeft - 44),
        42 + i * 74
      );
      this.asteroids.push(ast);
    }
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      this.update(dt);
      this.render();

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.unbindEvents();
  }

  // Navigation & Campaign Controls
  public openLevelSelect(): void {
    this.clearHeldInput();
    this.phase = 'LEVEL_SELECT';
    this.emitHud(true);
  }

  public returnToTitle(): void {
    this.clearHeldInput();
    this.phase = 'TITLE_MENU';
    this.enemies = [];
    this.bullets = [];
    this.powerUps = [];
    this.warnings = [];
    this.player = this.createInitialPlayer();
    this.seedAmbientAsteroids();
    this.emitHud(true);
  }

  public startGame(): void {
    this.startLevel(this.currentLevel || this.save.highestUnlockedLevel);
  }

  public retryLevel(): void {
    this.startLevel(this.currentLevel);
  }

  public nextLevel(): void {
    if (this.currentLevel < CAMPAIGN_LIMITS.TOTAL_LEVELS) {
      const target = this.currentLevel + 1;
      // Only allow advancing if unlocked
      if (target <= this.save.highestUnlockedLevel) {
        this.startLevel(target);
      }
    } else {
      this.openLevelSelect();
    }
  }

  public startLevel(levelNum: number): void {
    // Strictly block locked levels
    const clamped = Math.max(1, Math.min(CAMPAIGN_LIMITS.TOTAL_LEVELS, Math.floor(levelNum)));
    if (clamped > this.save.highestUnlockedLevel) return;

    this.audio.unlock();
    this.currentLevel = clamped;
    this.currentLevelConfig = getLevelConfig(clamped);

    this.phase = 'PLAYING';
    this.score = 0;
    this.levelScore = 0;
    this.levelKills = 0;
    this.isNewBest = false;
    this.lives = GAME_CONSTANTS.MAX_LIVES;
    this.enemiesDefeated = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.earnedStars = 0;
    this.creditsEarnedThisLevel = 0;
    this.milestoneJustUnlocked = null;
    this.completionTriggered = false;
    this.bossPhase2Triggered = false;
    this.bossSpawned = false;

    this.hitstopTimer = 0;
    this.shakeMag = 0;
    this.screenFlashAlpha = 0;

    this.bullets = [];
    this.enemies = [];
    this.asteroids = [];
    this.powerUps = [];
    this.particles = [];
    this.rings = [];
    this.popups = [];
    this.warnings = [];

    this.player = this.createInitialPlayer();
    this.player.invulnTimer = 1.4;

    // Apply earned permanent milestone perks!
    if (this.hasReward('nova_core') || this.hasReward('vanguard_master')) {
      this.player.shieldActive = true;
    }
    if (this.hasReward('tri_sync') || this.hasReward('vanguard_master')) {
      this.player.spreadTimer = 6;
    }
    if (this.hasReward('rapid_overclock')) {
      this.player.rapidTimer = 6;
    }

    const cfg = this.currentLevelConfig;
    this.spawnTimer = 0.08;
    this.asteroidTimer = cfg.isBoss ? cfg.asteroidInterval : 0.45;

    // Announce level start
    const bannerText = cfg.isFinalBoss
      ? 'FINAL BOSS'
      : cfg.isBoss
        ? `LVL ${cfg.level} · BOSS`
        : cfg.challengeLabel
          ? `LVL ${cfg.level} · CHALLENGE`
          : `LEVEL ${cfg.level}`;

    this.addFloatingText(
      this.width / 2,
      this.height * 0.34,
      bannerText,
      cfg.isFinalBoss ? '#ff6472' : cfg.isBoss || cfg.isChallenge ? '#ffd166' : '#ffe49c',
      2.0,
      true
    );

    if (cfg.isBoss) {
      this.spawnBoss();
      this.bossSpawned = true;
    }

    this.audio.playWaveClear();
    this.emitHud(true);
  }

  public togglePause(): void {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.clearHeldInput();
      this.emitHud(true);
    } else if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      this.lastTimestamp = performance.now();
      this.emitHud(true);
    }
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.emitHud(true);
  }

  public setTouchControl(control: 'left' | 'right' | 'fire', active: boolean): void {
    this.audio.unlock();
    if (control === 'left') this.input.left = active;
    if (control === 'right') this.input.right = active;
    if (control === 'fire') this.input.fire = active;
  }

  public clearHeldInput(): void {
    this.input.left = false;
    this.input.right = false;
    this.input.up = false;
    this.input.down = false;
    this.input.fire = false;
    this.input.pointerActive = false;
  }

  private handleResize = (): void => {
    this.resize();
  };

  private resize(): void {
    this.width = GAME_CONSTANTS.LOGICAL_WIDTH;
    this.height = GAME_CONSTANTS.LOGICAL_HEIGHT;
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.ctx.imageSmoothingEnabled = false;

    this.playLeft = 10;
    this.playRight = this.width - 10;

    if (this.player) {
      this.player.x = Math.max(this.playLeft + 10, Math.min(this.playRight - 10, this.player.x));
      this.player.baseY = this.height - GAME_CONSTANTS.PLAYER_Y_MARGIN;
      this.player.y = Math.min(this.player.y, this.player.baseY);
    }
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (this.phase === 'TITLE_MENU' || this.phase === 'GAME_OVER') {
      if ((code === 'Enter' || code === 'Space') && !e.repeat) {
        if (this.phase === 'GAME_OVER') this.retryLevel();
        else this.startGame();
      }
      return;
    }

    if (this.phase === 'LEVEL_COMPLETE') {
      if ((code === 'Enter' || code === 'Space') && !e.repeat) {
        this.nextLevel();
      }
      return;
    }

    if ((code === 'KeyP' || code === 'Escape') && !e.repeat) {
      this.togglePause();
      return;
    }

    if (code === 'KeyM' && !e.repeat) {
      this.toggleMute();
      return;
    }

    if (this.phase !== 'PLAYING') return;
    this.audio.unlock();

    if (code === 'ArrowLeft' || code === 'KeyA') this.input.left = true;
    if (code === 'ArrowRight' || code === 'KeyD') this.input.right = true;
    if (code === 'ArrowUp' || code === 'KeyW') this.input.up = true;
    if (code === 'ArrowDown' || code === 'KeyS') this.input.down = true;
    if (code === 'Space' || code === 'KeyZ' || code === 'Enter') this.input.fire = true;
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    const code = e.code;
    if (code === 'ArrowLeft' || code === 'KeyA') this.input.left = false;
    if (code === 'ArrowRight' || code === 'KeyD') this.input.right = false;
    if (code === 'ArrowUp' || code === 'KeyW') this.input.up = false;
    if (code === 'ArrowDown' || code === 'KeyS') this.input.down = false;
    if (code === 'Space' || code === 'KeyZ' || code === 'Enter') this.input.fire = false;
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'PLAYING') return;
    this.audio.unlock();
    const rect = this.canvas.getBoundingClientRect();
    const lx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * this.width;
    this.input.pointerActive = true;
    this.input.pointerTargetX = lx;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.input.pointerActive || this.phase !== 'PLAYING') return;
    const rect = this.canvas.getBoundingClientRect();
    const lx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * this.width;
    this.input.pointerTargetX = lx;
  };

  private handlePointerUp = (): void => {
    this.input.pointerActive = false;
  };

  private handleBlur = (): void => {
    this.clearHeldInput();
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
  }

  private update(dt: number): void {
    if (this.phase === 'PAUSED') return;

    this.elapsed += dt;
    this.updateBackdrop(dt, this.phase === 'PLAYING' ? 1.0 : 0.62);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.shakeMag = Math.max(0, this.shakeMag - dt * 16);
      return;
    }

    if (this.phase === 'TITLE_MENU' || this.phase === 'LEVEL_SELECT') {
      this.updateTitleDemo(dt);
      this.updateEffects(dt);
      return;
    }

    if (this.phase === 'LEVEL_COMPLETE' || this.phase === 'FINAL_VICTORY') {
      // Celebratory fireworks on Final Victory!
      if (this.phase === 'FINAL_VICTORY' && Math.random() < dt * 2.4) {
        const fx = 28 + Math.random() * (this.width - 56);
        const fy = 44 + Math.random() * 140;
        const colors = ['#ffd166', '#ff6472', '#53d8ff', '#57f2a5'];
        this.spawnExplosion(fx, fy, 'small', colors[Math.floor(Math.random() * colors.length)]);
      }
      this.updateEffects(dt);
      return;
    }

    if (this.phase === 'GAME_OVER') {
      this.updateEffects(dt);
      this.updateAsteroids(dt, false);
      return;
    }

    // Active PLAYING simulation
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
      }
    }

    this.updatePlayer(dt);
    this.updateDirector(dt);
    this.updateBullets(dt);
    this.updateEnemies(dt);
    this.updateAsteroids(dt, true);
    this.updatePowerUps(dt);
    this.checkCollisions();
    this.updateEffects(dt);
    this.checkLevelCompletion();
    this.emitHud(false);
  }

  private getObjectiveProgress(): number {
    const cfg = this.currentLevelConfig;
    if (cfg.objectiveType === 'kills') return Math.min(cfg.objectiveTarget, this.levelKills);
    if (cfg.objectiveType === 'score') return Math.min(cfg.objectiveTarget, this.levelScore);
    return this.bossSpawned && !this.enemies.some((e) => e.kind === 'boss' || e.kind === 'finalBoss')
      ? 1
      : 0;
  }

  private checkLevelCompletion(): void {
    if (this.completionTriggered || this.phase !== 'PLAYING') return;
    const cfg = this.currentLevelConfig;
    const progress = this.getObjectiveProgress();
    if (progress < cfg.objectiveTarget) return;

    this.completionTriggered = true;
    this.clearHeldInput();

    // Calculate stars (1..3 based on lives remaining)
    const stars = this.lives >= 3 ? 3 : this.lives === 2 ? 2 : 1;
    this.earnedStars = stars;

    // Save completed level & best stars
    const prevStars = this.save.completedLevels[cfg.level] || 0;
    if (stars > prevStars) {
      this.save.completedLevels[cfg.level] = stars;
    }

    // Strictly unlock next sequential level (never skip, cap at 100)
    if (cfg.level < CAMPAIGN_LIMITS.TOTAL_LEVELS && this.save.highestUnlockedLevel <= cfg.level) {
      this.save.highestUnlockedLevel = cfg.level + 1;
    }

    // Award credits
    const creditBonus = prevStars === 0 ? cfg.creditsReward : Math.round(cfg.creditsReward * 0.25);
    this.creditsEarnedThisLevel = creditBonus;
    this.save.totalCredits += creditBonus;

    // Unlock milestone reward if first time completing this milestone
    this.milestoneJustUnlocked = null;
    if (cfg.milestoneReward && !this.save.unlockedRewards.includes(cfg.milestoneReward.id)) {
      this.save.unlockedRewards.push(cfg.milestoneReward.id);
      this.milestoneJustUnlocked = cfg.milestoneReward;
      if (cfg.milestoneReward.skinUnlock) {
        this.save.activeShipSkin = cfg.milestoneReward.skinUnlock;
      }
    }

    // Persist high score & save immediately
    if (this.score > this.save.highScore) {
      this.save.highScore = this.score;
      this.isNewBest = true;
    }
    saveCampaignProgress(this.save);

    // Clear enemy projectiles cleanly on victory
    this.bullets = this.bullets.filter((b) => b.friendly);
    this.enemies = [];

    if (cfg.isFinalBoss) {
      this.phase = 'FINAL_VICTORY';
      this.screenFlashAlpha = 0.55;
      this.screenFlashColor = '#fff4c4';
      this.vibrate([40, 30, 50, 30, 100]);
      this.audio.playPowerUp('nova');
    } else {
      this.phase = 'LEVEL_COMPLETE';
      this.vibrate([25, 25, 40]);
      this.audio.playWaveClear();
    }

    this.emitHud(true);
  }

  private updateBackdrop(dt: number, speedScale: number): void {
    for (const s of this.stars) {
      s.y += s.speed * speedScale * dt;
      s.twinklePhase += s.twinkleRate * dt;
      if (s.y > this.height + 2) {
        s.y = -2;
        s.x = Math.random() * this.width;
      }
    }

    for (const g of this.galaxies) {
      g.y += g.speed * speedScale * dt;
      if (g.y > this.height + 40) {
        g.y = -40;
        g.xRatio = 0.12 + Math.random() * 0.76;
      }
    }

    for (const p of this.planets) {
      p.y += p.speed * speedScale * dt;
      if (p.y > this.height + 70) {
        p.y = -72;
        p.xRatio = 0.08 + Math.random() * 0.84;
      }
    }
  }

  private updateTitleDemo(dt: number): void {
    this.demoTimer += dt;
    const targetX = this.width / 2 + Math.sin(this.demoTimer * 0.95) * 60;
    const dx = targetX - this.player.x;
    this.player.x += dx * Math.min(1, dt * 4.2);
    this.player.bank = dx < -5 ? -1 : dx > 5 ? 1 : 0;
    this.player.y = this.height - 80 + Math.sin(this.demoTimer * 1.8) * 3;
    this.player.muzzleFlash = Math.max(0, this.player.muzzleFlash - dt);

    this.player.fireCooldown -= dt;
    if (this.player.fireCooldown <= 0) {
      this.player.fireCooldown = 0.95 + Math.random() * 0.45;
      this.player.muzzleFlash = 0.06;
      this.bullets.push({
        x: this.player.x,
        y: this.player.y - 10,
        vx: 0,
        vy: -215,
        w: 2,
        h: 7,
        damage: 1,
        friendly: true,
        color: '#4de1ff',
        core: '#e8fdff',
        pierce: 0,
        life: 1.5,
        trail: true,
      });
    }

    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.y < -12 || b.life <= 0) {
        this.bullets.splice(i, 1);
      }
    }

    this.updateAsteroids(dt, false);
    if (this.asteroids.length < 4 && Math.random() < dt * 0.9) {
      const size: AsteroidSize = Math.random() > 0.45 ? 'medium' : 'large';
      this.asteroids.push(
        this.makeAsteroid(
          size,
          this.playLeft + 24 + Math.random() * (this.playRight - this.playLeft - 48),
          -20
        )
      );
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.flashTimer = Math.max(0, p.flashTimer - dt);
    p.spreadTimer = Math.max(0, p.spreadTimer - dt);
    p.rapidTimer = Math.max(0, p.rapidTimer - dt);
    p.muzzleFlash = Math.max(0, p.muzzleFlash - dt);
    p.recoil = Math.max(0, p.recoil - dt * 14);
    p.fireCooldown = Math.max(0, p.fireCooldown - dt);

    const speedBonus = this.hasReward('star_engine') ? 1.15 : 1.0;
    const moveSpeed = GAME_CONSTANTS.PLAYER_SPEED * speedBonus;

    let dirX = 0;
    if (this.input.left) dirX -= 1;
    if (this.input.right) dirX += 1;

    if (this.input.pointerActive && dirX === 0) {
      const dx = this.input.pointerTargetX - p.x;
      if (Math.abs(dx) > 2.5) {
        const move = Math.sign(dx) * Math.min(Math.abs(dx), moveSpeed * 1.25 * dt);
        p.x += move;
        p.vx = move / Math.max(0.001, dt);
      } else {
        p.vx = 0;
      }
    } else {
      const targetVx = dirX * moveSpeed;
      p.vx += (targetVx - p.vx) * Math.min(1, dt * 18);
      p.x += p.vx * dt;
    }

    const minY = this.height - 148;
    const maxY = this.height - GAME_CONSTANTS.PLAYER_Y_MARGIN;
    if (this.input.up) p.y -= moveSpeed * 0.65 * dt;
    if (this.input.down) p.y += moveSpeed * 0.65 * dt;
    p.y = Math.max(minY, Math.min(maxY, p.y));

    const pad = 10;
    p.x = Math.max(this.playLeft + pad, Math.min(this.playRight - pad, p.x));
    p.bank = p.vx < -32 ? -1 : p.vx > 32 ? 1 : 0;

    const wantFire = this.autoFire || this.input.fire || this.input.pointerActive;
    if (wantFire && p.fireCooldown <= 0) {
      this.firePlayerLasers();
    }
  }

  private firePlayerLasers(): void {
    const p = this.player;
    const hasSpread = p.spreadTimer > 0;
    const hasRapid = p.rapidTimer > 0;
    const capBonus = this.hasReward('twin_cap') ? 0.88 : 1.0;
    const dmgBonus = this.hasReward('amber_blasters') ? 1.2 : 1.0;

    p.fireCooldown = (hasRapid ? 0.1 : 0.175) * capBonus;
    p.muzzleFlash = 0.055;
    p.recoil = hasSpread ? 2.2 : 1.4;

    const addBolt = (ox: number, oy: number, vx: number, vy: number, color: string, core: string) => {
      this.bullets.push({
        x: p.x + ox,
        y: p.y + oy,
        vx,
        vy,
        w: hasSpread && hasRapid ? 3 : 2,
        h: hasRapid ? 8 : 7,
        damage: dmgBonus,
        friendly: true,
        color,
        core,
        pierce: 0,
        life: 1.4,
        trail: true,
      });
    };

    if (hasSpread && hasRapid) {
      addBolt(0, -11, 0, -290, '#72ffbf', '#ffffff');
      addBolt(-5, -8, -42, -280, '#ffd166', '#fff9db');
      addBolt(5, -8, 42, -280, '#ffd166', '#fff9db');
      addBolt(-7, -6, -92, -260, '#ff9a52', '#fff3d6');
      addBolt(7, -6, 92, -260, '#ff9a52', '#fff3d6');
    } else if (hasSpread) {
      addBolt(0, -11, 0, -275, '#ffd166', '#fff9e0');
      addBolt(-6, -7, -56, -260, '#ff9b4a', '#fff0d1');
      addBolt(6, -7, 56, -260, '#ff9b4a', '#fff0d1');
    } else if (hasRapid) {
      addBolt(-4, -9, 0, -295, '#4ef2a6', '#e8fff5');
      addBolt(4, -9, 0, -295, '#4ef2a6', '#e8fff5');
    } else {
      const skinColor =
        this.save.activeShipSkin === 'sovereign'
          ? '#ffd76a'
          : this.save.activeShipSkin === 'crimson'
            ? '#ff7582'
            : '#45dcff';
      addBolt(0, -11, 0, -270, skinColor, '#ffffff');
    }

    this.audio.playLaser(hasSpread, hasRapid);
  }

  private updateDirector(dt: number): void {
    const cfg = this.currentLevelConfig;
    const bossAlive = this.enemies.some((e) => e.kind === 'boss' || e.kind === 'finalBoss');

    // Strictly capped simultaneous enemy spawning (never exceeds 8!)
    const maxEnemies = Math.min(CAMPAIGN_LIMITS.MAX_ENEMIES_ON_SCREEN, cfg.maxEnemiesOnScreen);
    if (!bossAlive && this.enemies.length < maxEnemies) {
      // Eliminate long empty gaps when the screen clears out
      if (this.enemies.length <= 1 && this.spawnTimer > 0.28) {
        this.spawnTimer = 0.28;
      }
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnLevelGroup(maxEnemies - this.enemies.length);
        this.spawnTimer = cfg.spawnInterval + Math.random() * 0.22;
      }
    }

    // Strictly capped simultaneous asteroid spawning (never exceeds 5!)
    const maxAst = Math.min(CAMPAIGN_LIMITS.MAX_ASTEROIDS_ON_SCREEN, cfg.maxAsteroidsOnScreen);
    if (this.asteroids.length < maxAst) {
      this.asteroidTimer -= dt;
      if (this.asteroidTimer <= 0) {
        const sizeRoll = Math.random();
        const size: AsteroidSize =
          sizeRoll > 0.6 ? 'large' : sizeRoll > 0.24 ? 'medium' : 'small';
        const x = this.playLeft + 20 + Math.random() * (this.playRight - this.playLeft - 40);
        this.asteroids.push(this.makeAsteroid(size, x, -22));
        this.asteroidTimer = cfg.asteroidInterval + Math.random() * 0.45;
      }
    }
  }

  private pickFairSpawnX(preferred: number, minGap = 24): number {
    const minX = this.playLeft + 22;
    const maxX = this.playRight - 22;
    let x = Math.max(minX, Math.min(maxX, preferred));
    const recent = this.enemies.filter((e) => e.y < 36);
    for (let attempt = 0; attempt < 5; attempt++) {
      const collides = recent.some((e) => Math.abs(e.x - x) < minGap);
      if (!collides) break;
      x = minX + Math.random() * (maxX - minX);
    }
    return x;
  }

  private spawnLevelGroup(availableSlots: number): void {
    if (availableSlots <= 0) return;
    const cfg = this.currentLevelConfig;
    const playW = this.playRight - this.playLeft;
    const allowed = cfg.allowedEnemies;

    // Mixed enemy combinations starting early (Levels 3+)
    if (availableSlots >= 3 && cfg.level >= 3 && Math.random() < 0.42) {
      const anchor = this.pickFairSpawnX(this.playLeft + 56 + Math.random() * (playW - 112), 28);
      if (allowed.includes('cruiser') && Math.random() < 0.42) {
        // Cruiser escorted by two flanking Scouts
        this.spawnEnemy('cruiser', anchor, -24, 0);
        this.spawnEnemy('scout', anchor - 30, -12, 1);
        this.spawnEnemy('scout', anchor + 30, -12, 1);
        return;
      }
      if (allowed.includes('wasp')) {
        // Wasp striker flanked by two agile Scouts
        this.spawnEnemy('wasp', anchor, -20, 0);
        this.spawnEnemy('scout', anchor - 26, -10, Math.random() > 0.5 ? 2 : 0);
        this.spawnEnemy('scout', anchor + 26, -10, Math.random() > 0.5 ? 2 : 0);
        return;
      }
    }

    // Choose primary enemy type respecting progressive level unlocks
    let pick: Exclude<EnemyKind, 'boss' | 'finalBoss'> = 'scout';
    if (cfg.challenge === 'blitz' && allowed.includes('interceptor') && Math.random() < 0.65) {
      pick = 'interceptor';
    } else if (allowed.length > 1) {
      const r = Math.random();
      if (allowed.includes('cruiser') && r > 0.74) pick = 'cruiser';
      else if (allowed.includes('interceptor') && r > 0.50) pick = 'interceptor';
      else if (allowed.includes('wasp') && r > 0.28) pick = 'wasp';
      else pick = 'scout';
    }

    if (pick === 'scout') {
      const count = Math.min(availableSlots, cfg.level === 1 ? 2 : 2 + (Math.random() > 0.35 ? 1 : 0));
      const pattern = (cfg.level === 1 ? Math.floor(Math.random() * 2) : Math.floor(Math.random() * 3));
      const margin = count >= 3 ? 44 : 30;
      const cx = this.pickFairSpawnX(this.playLeft + margin + Math.random() * Math.max(10, playW - margin * 2), 26);
      for (let i = 0; i < count; i++) {
        this.spawnEnemy('scout', cx + (i - (count - 1) / 2) * 24, -14 - i * 13, pattern);
      }
    } else if (pick === 'wasp') {
      const count = Math.min(availableSlots, cfg.level >= 8 && Math.random() > 0.45 ? 2 : 1);
      for (let i = 0; i < count; i++) {
        const x = this.pickFairSpawnX(
          this.playLeft + 28 + ((i + 0.5) / count) * (playW - 56) + (Math.random() - 0.5) * 20,
          28
        );
        this.spawnEnemy('wasp', x, -16 - i * 12, i % 2);
      }
    } else if (pick === 'interceptor') {
      const x = this.pickFairSpawnX(this.playLeft + 28 + Math.random() * (playW - 56), 24);
      this.spawnEnemy('interceptor', x, -18, 0);
      this.warnings.push({ x, life: 0.62, maxLife: 0.62, color: '#57f2a5' });
      if (availableSlots >= 2 && cfg.level >= 6 && Math.random() > 0.38) {
        const x2 = this.pickFairSpawnX(this.width - x, 28);
        this.spawnEnemy('interceptor', x2, -32, 1);
        this.warnings.push({ x: x2, life: 0.72, maxLife: 0.72, color: '#57f2a5' });
      }
    } else {
      const x = this.pickFairSpawnX(this.playLeft + 34 + Math.random() * (playW - 68), 32);
      this.spawnEnemy('cruiser', x, -24, 0);
    }
  }

  private spawnEnemy(
    kind: Exclude<EnemyKind, 'boss' | 'finalBoss'>,
    x: number,
    y: number,
    patternIndex = 0
  ): void {
    const cfg = this.currentLevelConfig;
    const clampedX = Math.max(this.playLeft + 18, Math.min(this.playRight - 18, x));
    const speedMult = Math.min(CAMPAIGN_LIMITS.MAX_ENEMY_SPEED_MULT, cfg.enemySpeedMult);
    const minFire = Math.max(CAMPAIGN_LIMITS.MIN_ENEMY_ATTACK_INTERVAL, cfg.minEnemyAttackInterval);

    const specMap: Record<Exclude<EnemyKind, 'boss' | 'finalBoss'>, { w: number; h: number; hp: number; score: number; vy: number; fire: number }> = {
      scout: { w: 13, h: 11, hp: 1 + (cfg.enemyHpBonus > 0 ? 1 : 0), score: 100, vy: BASE_ENEMY_SPEED.scout * speedMult, fire: 99 },
      wasp: { w: 17, h: 13, hp: 2 + cfg.enemyHpBonus, score: 200, vy: BASE_ENEMY_SPEED.wasp * speedMult, fire: minFire + 0.1 + Math.random() * 0.45 },
      cruiser: { w: 23, h: 18, hp: 5 + cfg.enemyHpBonus * 2, score: 450, vy: BASE_ENEMY_SPEED.cruiser * speedMult, fire: minFire + 0.25 + Math.random() * 0.4 },
      interceptor: { w: 15, h: 13, hp: 1 + (cfg.enemyHpBonus > 0 ? 1 : 0), score: 250, vy: BASE_ENEMY_SPEED.interceptor * speedMult, fire: 99 },
    };

    const spec = specMap[kind];
    this.enemies.push({
      id: this.nextEntityId++,
      kind,
      x: clampedX,
      y,
      vx: (patternIndex === 1 ? (clampedX < this.width / 2 ? 1 : -1) : 0) * 28 * Math.min(1.8, speedMult),
      vy: spec.vy,
      w: spec.w,
      h: spec.h,
      hp: spec.hp,
      maxHp: spec.hp,
      scoreValue: spec.score,
      age: 0,
      phaseOffset: Math.random() * Math.PI * 2,
      anchorX: clampedX,
      targetY: kind === 'wasp' ? 46 + Math.random() * 54 : 52 + Math.random() * 40,
      fireTimer: spec.fire,
      windupTimer: 0,
      flashTimer: 0,
      entered: false,
      patternIndex,
    });
  }

  private spawnBoss(): void {
    const cfg = this.currentLevelConfig;
    const isFinal = cfg.isFinalBoss;
    const hp = Math.min(CAMPAIGN_LIMITS.MAX_BOSS_HP, cfg.bossHp);

    this.enemies.push({
      id: this.nextEntityId++,
      kind: isFinal ? 'finalBoss' : 'boss',
      x: this.width / 2,
      y: isFinal ? -44 : -34,
      vx: 0,
      vy: isFinal ? 26 : 30,
      w: isFinal ? 67 : 49,
      h: isFinal ? 36 : 28,
      hp,
      maxHp: hp,
      scoreValue: isFinal ? 10000 : 1800 + cfg.sector * 300,
      age: 0,
      phaseOffset: 0,
      anchorX: this.width / 2,
      targetY: isFinal ? 72 : 64,
      fireTimer: Math.max(CAMPAIGN_LIMITS.MIN_ENEMY_ATTACK_INTERVAL, isFinal ? 1.25 : 1.55),
      windupTimer: 0,
      flashTimer: 0,
      entered: false,
      patternIndex: 0,
    });

    if (isFinal) {
      this.screenFlashAlpha = 0.35;
      this.screenFlashColor = '#ff6472';
      this.shakeMag = 5.5;
      this.addFloatingText(this.width / 2, 114, 'OMEGA SOVEREIGN', '#ffe49c', 1.9, false);
    } else {
      this.shakeMag = 3.5;
      this.addFloatingText(this.width / 2, 100, cfg.bossName || 'BOSS', '#ff9e96', 1.6, false);
    }
    this.emitHud(true);
  }

  private makeAsteroid(size: AsteroidSize, x: number, y: number): Asteroid {
    const speedMult = Math.min(CAMPAIGN_LIMITS.MAX_ASTEROID_SPEED_MULT, this.currentLevelConfig.asteroidSpeedMult);
    const specs: Record<AsteroidSize, { r: number; hp: number; score: number; vy: number }> = {
      large: { r: 12, hp: 3, score: 150, vy: BASE_ASTEROID_SPEED.large * speedMult },
      medium: { r: 8, hp: 2, score: 90, vy: BASE_ASTEROID_SPEED.medium * speedMult },
      small: { r: 5, hp: 1, score: 50, vy: BASE_ASTEROID_SPEED.small * speedMult },
    };
    const spec = specs[size];
    return {
      id: this.nextEntityId++,
      size,
      variant: Math.floor(Math.random() * 2),
      x,
      y,
      vx: (Math.random() - 0.5) * 16 * Math.min(1.5, speedMult),
      vy: spec.vy,
      radius: spec.r,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * (size === 'small' ? 2.4 : 1.25),
      hp: spec.hp,
      maxHp: spec.hp,
      flashTimer: 0,
      scoreValue: spec.score,
    };
  }

  private updateBullets(dt: number): void {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.y < -16 || b.y > this.height + 16 || b.x < -16 || b.x > this.width + 16 || b.life <= 0) {
        this.bullets.splice(i, 1);
      }
    }
  }

  private updateEnemies(dt: number): void {
    const cfg = this.currentLevelConfig;
    const minFire = Math.max(CAMPAIGN_LIMITS.MIN_ENEMY_ATTACK_INTERVAL, cfg.minEnemyAttackInterval);
    const playMargin = 18;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.age += dt;
      e.flashTimer = Math.max(0, e.flashTimer - dt);

      if (e.kind === 'scout') {
        if (e.patternIndex === 1) {
          // Pattern 1: Sweeping diagonal flanker
          e.y += e.vy * 1.06 * dt;
          e.x += e.vx * dt;
          if (e.x < this.playLeft + playMargin) {
            e.x = this.playLeft + playMargin;
            e.vx = Math.abs(e.vx);
          } else if (e.x > this.playRight - playMargin) {
            e.x = this.playRight - playMargin;
            e.vx = -Math.abs(e.vx);
          }
        } else if (e.patternIndex === 2) {
          // Pattern 2: Brisk dive-pause weave
          const weave = e.y > 70 && e.y < 165 ? 0.62 : 1.18;
          e.y += e.vy * weave * dt;
          e.x = e.anchorX + Math.sin(e.age * 3.4 + e.phaseOffset) * 28;
          e.x = Math.max(this.playLeft + playMargin, Math.min(this.playRight - playMargin, e.x));
        } else {
          // Pattern 0: Classic agile sine wave
          e.y += e.vy * dt;
          e.x = e.anchorX + Math.sin(e.age * 2.5 + e.phaseOffset) * 22;
          e.x = Math.max(this.playLeft + playMargin, Math.min(this.playRight - playMargin, e.x));
        }
      } else if (e.kind === 'wasp') {
        if (e.y < e.targetY) {
          e.y += e.vy * 1.45 * dt;
        } else {
          e.y += Math.min(24, 11 * cfg.enemySpeedMult) * dt;
          e.x = e.anchorX + Math.sin(e.age * 1.85 + e.phaseOffset) * 28;
          e.x = Math.max(this.playLeft + playMargin, Math.min(this.playRight - playMargin, e.x));
        }

        if (e.windupTimer > 0) {
          e.windupTimer -= dt;
          if (e.windupTimer <= 0) {
            const spd = Math.min(165, 100 * Math.sqrt(cfg.enemySpeedMult));
            if (cfg.level >= 6) {
              // Aim gently toward player from Level 6+
              const ang = Math.atan2(this.player.y - e.y, this.player.x - e.x);
              this.fireEnemyOrb(e.x, e.y + 8, Math.cos(ang) * spd, Math.sin(ang) * spd, '#ff756b', '#fff2cc');
            } else {
              this.fireEnemyOrb(e.x, e.y + 8, 0, spd, '#ff756b', '#fff2cc');
            }
            e.fireTimer = Math.max(minFire, minFire + 0.35);
          }
        } else {
          e.fireTimer -= dt;
          if (e.fireTimer <= 0 && e.y > 14 && e.y < this.height * 0.64) {
            e.windupTimer = 0.42;
          }
        }
      } else if (e.kind === 'cruiser') {
        e.y += e.vy * dt;
        e.x = e.anchorX + Math.sin(e.age * 1.05 + e.phaseOffset) * 18;

        if (e.windupTimer > 0) {
          e.windupTimer -= dt;
          if (e.windupTimer <= 0) {
            const ang = Math.atan2(this.player.y - e.y, this.player.x - e.x);
            const offsets = cfg.level >= 21 ? [-0.26, 0, 0.26] : [-0.2, 0.2];
            const spd = Math.min(162, 98 * Math.sqrt(cfg.enemySpeedMult));
            offsets.forEach((offset) => {
              this.fireEnemyOrb(
                e.x,
                e.y + 10,
                Math.cos(ang + offset) * spd,
                Math.sin(ang + offset) * spd,
                '#ff9248',
                '#fff8d6'
              );
            });
            e.fireTimer = Math.max(minFire, minFire + 0.55);
          }
        } else {
          e.fireTimer -= dt;
          if (e.fireTimer <= 0 && e.y > 12 && e.y < this.height * 0.58) {
            e.windupTimer = 0.46;
          }
        }
      } else if (e.kind === 'interceptor') {
        e.y += e.vy * dt;
        const dir = e.patternIndex % 2 === 0 ? 1 : -1;
        e.x += Math.sin(e.age * 5.2 + e.phaseOffset) * 64 * dir * dt;
        e.x = Math.max(this.playLeft + playMargin, Math.min(this.playRight - playMargin, e.x));
      } else if (e.kind === 'boss') {
        if (e.y < e.targetY) {
          e.y += e.vy * dt;
        } else {
          const roam = Math.max(40, (this.playRight - this.playLeft) * 0.3);
          e.x = this.width / 2 + Math.sin(e.age * 0.85) * roam;
          e.y = e.targetY + Math.sin(e.age * 1.9) * 5;
        }

        if (e.windupTimer > 0) {
          e.windupTimer -= dt;
          if (e.windupTimer <= 0) {
            if (e.patternIndex % 2 === 0) {
              const count = 5;
              for (let k = 0; k < count; k++) {
                const ang = Math.PI / 2 + (k - (count - 1) / 2) * 0.24;
                const spd = 92 + cfg.sector * 3;
                this.fireEnemyOrb(e.x, e.y + 14, Math.cos(ang) * spd, Math.sin(ang) * spd, '#ff6472', '#fff7d6');
              }
            } else {
              [-15, 15].forEach((ox) => {
                const ang = Math.atan2(this.player.y - (e.y + 10), this.player.x - (e.x + ox));
                this.fireEnemyOrb(e.x + ox, e.y + 10, Math.cos(ang) * 108, Math.sin(ang) * 108, '#ffae42', '#ffffff');
              });
            }
            e.patternIndex += 1;
            e.fireTimer = Math.max(CAMPAIGN_LIMITS.MIN_ENEMY_ATTACK_INTERVAL, 1.55 - cfg.sector * 0.05);
          }
        } else if (e.y >= e.targetY - 2) {
          e.fireTimer -= dt;
          if (e.fireTimer <= 0) {
            e.windupTimer = 0.45;
          }
        }
      } else if (e.kind === 'finalBoss') {
        const isPhase2 = e.hp <= e.maxHp * 0.5;
        if (isPhase2 && !this.bossPhase2Triggered) {
          this.bossPhase2Triggered = true;
          this.shakeMag = 6.5;
          this.screenFlashAlpha = 0.36;
          this.screenFlashColor = '#ff8066';
          this.rings.push({
            x: e.x,
            y: e.y,
            radius: 10,
            maxRadius: 96,
            life: 0.45,
            maxLife: 0.45,
            color: '#ffd166',
            thickness: 3,
          });
          this.addFloatingText(this.width / 2, e.y + 28, 'PHASE II', '#ffd166', 1.4, false);
        }

        if (e.y < e.targetY) {
          e.y += e.vy * dt;
        } else {
          const roam = 52;
          e.x = this.width / 2 + Math.sin(e.age * (isPhase2 ? 1.15 : 0.85)) * roam;
          e.y = e.targetY + Math.sin(e.age * 2.1) * 6;
        }

        if (e.windupTimer > 0) {
          e.windupTimer -= dt;
          if (e.windupTimer <= 0) {
            const p = e.patternIndex % 3;
            if (p === 0) {
              // Sweeping golden-crimson star fan
              const count = isPhase2 ? 7 : 5;
              for (let k = 0; k < count; k++) {
                const ang = Math.PI / 2 + (k - (count - 1) / 2) * (isPhase2 ? 0.2 : 0.24);
                this.fireEnemyOrb(e.x, e.y + 16, Math.cos(ang) * 102, Math.sin(ang) * 102, '#ff5c6c', '#fff7d6');
              }
            } else if (p === 1) {
              // Twin spire aimed bolts
              [-22, 0, 22].forEach((ox) => {
                const ang = Math.atan2(this.player.y - (e.y + 12), this.player.x - (e.x + ox));
                this.fireEnemyOrb(e.x + ox, e.y + 12, Math.cos(ang) * 116, Math.sin(ang) * 116, '#ffd166', '#ffffff');
              });
            } else {
              // Crossing crescent spread
              [-0.45, -0.15, 0.15, 0.45].forEach((off) => {
                const ang = Math.PI / 2 + off;
                this.fireEnemyOrb(e.x, e.y + 14, Math.cos(ang) * 96, Math.sin(ang) * 96, '#ff9a3d', '#ffffff');
              });
            }
            e.patternIndex += 1;
            // Strictly obey minimum 1.0s interval between enemy attacks!
            e.fireTimer = Math.max(CAMPAIGN_LIMITS.MIN_ENEMY_ATTACK_INTERVAL, isPhase2 ? 1.02 : 1.25);
          }
        } else if (e.y >= e.targetY - 2) {
          e.fireTimer -= dt;
          if (e.fireTimer <= 0) {
            e.windupTimer = 0.44;
          }
        }
      }

      if (e.kind !== 'boss' && e.kind !== 'finalBoss' && e.y > this.height + 32) {
        this.enemies.splice(i, 1);
      }
    }
  }

  private fireEnemyOrb(x: number, y: number, vx: number, vy: number, color: string, core: string): void {
    this.bullets.push({
      x,
      y,
      vx,
      vy,
      w: 5,
      h: 5,
      damage: 1,
      friendly: false,
      color,
      core,
      pierce: 0,
      life: 5,
      trail: false,
    });
  }

  private updateAsteroids(dt: number, removeOffscreen: boolean): void {
    for (let i = this.asteroids.length - 1; i >= 0; i--) {
      const a = this.asteroids[i];
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.angle += a.spin * dt;
      a.flashTimer = Math.max(0, a.flashTimer - dt);

      if (a.x < this.playLeft + 8) {
        a.x = this.playLeft + 8;
        a.vx = Math.abs(a.vx);
      } else if (a.x > this.playRight - 8) {
        a.x = this.playRight - 8;
        a.vx = -Math.abs(a.vx);
      }

      if (a.y > this.height + 32) {
        if (removeOffscreen) {
          this.asteroids.splice(i, 1);
        } else {
          a.y = -24;
          a.x = this.playLeft + 24 + Math.random() * (this.playRight - this.playLeft - 48);
        }
      }
    }
  }

  private updatePowerUps(dt: number): void {
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const pu = this.powerUps[i];
      pu.age += dt;
      pu.y += pu.vy * dt;
      if (pu.y > this.height + 20) {
        this.powerUps.splice(i, 1);
      }
    }
  }

  private checkCollisions(): void {
    const p = this.player;

    // 1. Friendly bullets vs Enemies & Asteroids
    for (let bi = this.bullets.length - 1; bi >= 0; bi--) {
      const b = this.bullets[bi];
      if (!b.friendly) continue;
      let consumed = false;

      for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
        const e = this.enemies[ei];
        if (
          Math.abs(b.x - e.x) < e.w * 0.52 + b.w * 0.5 &&
          Math.abs(b.y - e.y) < e.h * 0.5 + b.h * 0.5
        ) {
          e.hp -= b.damage;
          e.flashTimer = 0.08;
          this.spawnSparkBurst(b.x, b.y, b.color, 4);
          this.audio.playHit();
          consumed = true;
          if (e.hp <= 0) {
            this.destroyEnemy(e, ei);
          }
          break;
        }
      }

      if (consumed) {
        this.bullets.splice(bi, 1);
        continue;
      }

      for (let ai = this.asteroids.length - 1; ai >= 0; ai--) {
        const a = this.asteroids[ai];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (dx * dx + dy * dy <= (a.radius + 2.5) * (a.radius + 2.5)) {
          a.hp -= b.damage;
          a.flashTimer = 0.08;
          this.spawnSparkBurst(b.x, b.y, '#ffe0a3', 4);
          this.audio.playHit();
          consumed = true;
          if (a.hp <= 0) {
            this.destroyAsteroid(a, ai);
          }
          break;
        }
      }

      if (consumed) {
        this.bullets.splice(bi, 1);
      }
    }

    // 2. Player vs Power-Ups (wider with Magnetic Field perk!)
    const pickupSq = this.hasReward('mag_field') ? 440 : 250;
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const pu = this.powerUps[i];
      const dx = pu.x - p.x;
      const dy = pu.y - p.y;
      if (dx * dx + dy * dy <= pickupSq) {
        this.collectPowerUp(pu.type, pu.x, pu.y);
        this.powerUps.splice(i, 1);
      }
    }

    // 3. Player vs Enemy bullets / Enemies / Asteroids
    if (p.invulnTimer <= 0) {
      const hr = GAME_CONSTANTS.PLAYER_HITBOX_RADIUS;

      for (let bi = this.bullets.length - 1; bi >= 0; bi--) {
        const b = this.bullets[bi];
        if (b.friendly) continue;
        const dx = b.x - p.x;
        const dy = b.y - p.y;
        if (dx * dx + dy * dy <= (hr + 2.6) * (hr + 2.6)) {
          this.bullets.splice(bi, 1);
          this.damagePlayer();
          return;
        }
      }

      for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
        const e = this.enemies[ei];
        if (Math.abs(e.x - p.x) < e.w * 0.4 + hr && Math.abs(e.y - p.y) < e.h * 0.4 + hr) {
          if (e.kind !== 'boss' && e.kind !== 'finalBoss') {
            this.destroyEnemy(e, ei, false);
          }
          this.damagePlayer();
          return;
        }
      }

      for (let ai = this.asteroids.length - 1; ai >= 0; ai--) {
        const a = this.asteroids[ai];
        const dx = a.x - p.x;
        const dy = a.y - p.y;
        if (dx * dx + dy * dy <= (a.radius * 0.78 + hr) * (a.radius * 0.78 + hr)) {
          this.destroyAsteroid(a, ai, false);
          this.damagePlayer();
          return;
        }
      }
    }
  }

  private destroyEnemy(e: Enemy, index: number, grantLoot = true): void {
    this.enemies.splice(index, 1);
    this.enemiesDefeated += 1;
    this.levelKills += 1;

    const pts = e.scoreValue * this.combo;
    this.addScore(pts);
    this.comboTimer = GAME_CONSTANTS.COMBO_TIMEOUT;
    if (this.combo < GAME_CONSTANTS.MAX_COMBO && this.enemiesDefeated % 3 === 0) {
      this.combo += 1;
    }

    if (e.kind === 'finalBoss') {
      this.hitstopTimer = 0.095;
      this.shakeMag = 9;
      this.screenFlashAlpha = 0.55;
      this.screenFlashColor = '#fff7d6';
      this.audio.playExplosion('heavy');
      this.vibrate([50, 30, 60, 30, 120]);
      this.spawnExplosion(e.x, e.y, 'heavy', '#ffd166');
      this.spawnExplosion(e.x - 22, e.y + 6, 'heavy', '#ff5c6c');
      this.spawnExplosion(e.x + 22, e.y - 6, 'heavy', '#7ef0ff');
      this.bullets = this.bullets.filter((b) => b.friendly);
      this.addFloatingText(e.x, e.y, `+${pts}`, '#ffe49c', 2.0, true);
      return;
    }

    if (e.kind === 'boss') {
      this.hitstopTimer = 0.075;
      this.shakeMag = 7.5;
      this.screenFlashAlpha = 0.42;
      this.screenFlashColor = '#fff1c9';
      this.audio.playExplosion('heavy');
      this.vibrate([45, 30, 80]);
      this.spawnExplosion(e.x, e.y, 'heavy', '#ff9248');
      this.spawnExplosion(e.x - 16, e.y + 4, 'medium', '#ff6472');
      this.spawnExplosion(e.x + 16, e.y - 4, 'medium', '#ffd166');
      this.bullets = this.bullets.filter((b) => b.friendly);
      this.addFloatingText(e.x, e.y - 8, `+${pts}`, '#ffe49c', 1.7, true);
      return;
    }

    const weight = e.kind === 'cruiser' ? 'heavy' : e.kind === 'wasp' ? 'medium' : 'small';
    const color =
      e.kind === 'cruiser'
        ? '#4ae3d1'
        : e.kind === 'wasp'
          ? '#b47aff'
          : e.kind === 'interceptor'
            ? '#57f2a5'
            : '#ff756b';

    this.spawnExplosion(e.x, e.y, weight, color);
    this.audio.playExplosion(weight);
    this.vibrate(weight === 'heavy' ? 28 : weight === 'medium' ? 14 : 8);
    this.shakeMag = Math.max(this.shakeMag, weight === 'heavy' ? 4.0 : weight === 'medium' ? 2.0 : 1.0);
    if (weight === 'heavy') this.hitstopTimer = 0.036;

    this.addFloatingText(e.x, e.y - 6, `+${pts}`, this.combo > 1 ? '#ffe49c' : '#f4f7ff', 0.85);

    if (grantLoot) {
      const dropChance = e.kind === 'cruiser' ? 0.5 : e.kind === 'wasp' ? 0.24 : 0.14;
      if (Math.random() < dropChance) {
        this.spawnRandomPowerUp(e.x, e.y);
      }
    }
  }

  private destroyAsteroid(a: Asteroid, index: number, grantLoot = true): void {
    this.asteroids.splice(index, 1);
    this.addScore(a.scoreValue);
    const weight = a.size === 'large' ? 'medium' : 'small';
    this.spawnExplosion(a.x, a.y, weight, '#b8a9b8');
    this.audio.playExplosion(weight);
    this.shakeMag = Math.max(this.shakeMag, a.size === 'large' ? 2.2 : 1.0);
    this.addFloatingText(a.x, a.y - 4, `+${a.scoreValue}`, '#dfd5e3', 0.75);

    const maxAst = Math.min(CAMPAIGN_LIMITS.MAX_ASTEROIDS_ON_SCREEN, this.currentLevelConfig.maxAsteroidsOnScreen);
    if (a.size === 'large' && this.asteroids.length < maxAst - 1) {
      for (const side of [-1, 1]) {
        const frag = this.makeAsteroid('small', a.x + side * 7, a.y);
        frag.vx = side * (22 + Math.random() * 14);
        frag.vy = 26 + Math.random() * 14;
        this.asteroids.push(frag);
      }
    }

    if (grantLoot && a.size === 'large' && Math.random() < 0.28) {
      this.spawnRandomPowerUp(a.x, a.y);
    }
  }

  private spawnRandomPowerUp(x: number, y: number): void {
    const roll = Math.random();
    let type: PowerUpType;
    if (this.lives < GAME_CONSTANTS.MAX_LIVES && roll < 0.22) type = 'heal';
    else if (!this.player.shieldActive && roll < 0.42) type = 'shield';
    else if (roll < 0.65) type = 'spread';
    else if (roll < 0.87) type = 'rapid';
    else type = 'nova';
    this.spawnPowerUp(x, y, type);
  }

  private spawnPowerUp(x: number, y: number, type: PowerUpType): void {
    this.powerUps.push({
      id: this.nextEntityId++,
      type,
      x: Math.max(this.playLeft + 14, Math.min(this.playRight - 14, x)),
      y,
      vy: 34,
      age: 0,
      radius: 7,
    });
  }

  private collectPowerUp(type: PowerUpType, x: number, y: number): void {
    if (type === 'spread') {
      this.player.spreadTimer = GAME_CONSTANTS.SPREAD_DURATION;
      this.addFloatingText(x, y - 6, 'TRIPLE SHOT', '#ffd166', 1.1);
      this.audio.playPowerUp('good');
    } else if (type === 'rapid') {
      this.player.rapidTimer = GAME_CONSTANTS.RAPID_DURATION;
      this.addFloatingText(x, y - 6, 'RAPID FIRE', '#57f2a5', 1.1);
      this.audio.playPowerUp('good');
    } else if (type === 'shield') {
      this.player.shieldActive = true;
      this.addFloatingText(x, y - 6, 'SHIELD', '#53d8ff', 1.1);
      this.audio.playPowerUp('good');
    } else if (type === 'heal') {
      if (this.lives < GAME_CONSTANTS.MAX_LIVES) {
        this.lives += 1;
        this.addFloatingText(x, y - 6, '+1 LIFE', '#ff7582', 1.1);
      } else {
        this.addScore(500);
        this.addFloatingText(x, y - 6, '+500 BONUS', '#ff9aa2', 1.1);
      }
      this.audio.playPowerUp('good');
    } else if (type === 'nova') {
      this.triggerNovaPulse(x, y);
      this.audio.playPowerUp('nova');
    }
    this.spawnSparkBurst(x, y, '#fff4cc', 10);
    this.vibrate([14, 18, 22]);
    this.emitHud(true);
  }

  private triggerNovaPulse(cx: number, cy: number): void {
    this.hitstopTimer = 0.05;
    this.shakeMag = 6.0;
    this.screenFlashAlpha = 0.36;
    this.screenFlashColor = '#fff0b3';
    this.rings.push({
      x: cx,
      y: cy,
      radius: 6,
      maxRadius: Math.max(this.width, this.height) * 0.72,
      life: 0.45,
      maxLife: 0.45,
      color: '#ffd166',
      thickness: 3,
    });
    this.addFloatingText(this.player.x, this.player.y - 16, 'NOVA PULSE', '#ffe49c', 1.2);

    for (const b of this.bullets) {
      if (!b.friendly) this.spawnSparkBurst(b.x, b.y, '#ffd166', 3);
    }
    this.bullets = this.bullets.filter((b) => b.friendly);

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.hp -= e.kind === 'boss' || e.kind === 'finalBoss' ? 10 : 99;
      e.flashTimer = 0.14;
      if (e.hp <= 0) this.destroyEnemy(e, i, false);
    }

    for (let i = this.asteroids.length - 1; i >= 0; i--) {
      this.destroyAsteroid(this.asteroids[i], i, false);
    }
  }

  private damagePlayer(): void {
    const p = this.player;
    const invulnDuration = this.hasReward('aegis_hull') ? 2.6 : GAME_CONSTANTS.INVULN_DURATION;

    if (p.shieldActive) {
      p.shieldActive = false;
      p.invulnTimer = 1.2;
      this.shakeMag = 3.5;
      this.rings.push({
        x: p.x,
        y: p.y,
        radius: 8,
        maxRadius: 34,
        life: 0.3,
        maxLife: 0.3,
        color: '#53d8ff',
        thickness: 2,
      });
      this.spawnSparkBurst(p.x, p.y, '#53d8ff', 14);
      this.addFloatingText(p.x, p.y - 14, 'SHIELD BREAK', '#7ef0ff', 1.0);
      this.audio.playShieldDeflect();
      this.emitHud(true);
      return;
    }

    this.lives -= 1;
    this.combo = 1;
    this.comboTimer = 0;
    p.flashTimer = 0.25;
    p.invulnTimer = invulnDuration;
    this.hitstopTimer = 0.06;
    this.shakeMag = 6.2;
    this.screenFlashAlpha = 0.34;
    this.screenFlashColor = '#ff6b5e';

    this.spawnExplosion(p.x, p.y, 'medium', '#ff756b');
    this.audio.playPlayerHit();
    this.vibrate([50, 30, 70]);

    if (this.lives <= 0) {
      this.lives = 0;
      p.alive = false;
      this.spawnExplosion(p.x, p.y, 'heavy', '#ff9248');
      this.phase = 'GAME_OVER';
      this.clearHeldInput();
      if (this.score > this.save.highScore) {
        this.save.highScore = this.score;
        this.isNewBest = true;
        saveCampaignProgress(this.save);
      }
      this.audio.playGameOver();
    } else {
      this.bullets = this.bullets.filter(
        (b) => b.friendly || Math.hypot(b.x - p.x, b.y - p.y) > 58
      );
    }

    this.emitHud(true);
  }

  private addScore(points: number): void {
    this.score += points;
    this.levelScore += points;
    if (this.score > this.save.highScore) {
      this.save.highScore = this.score;
      this.isNewBest = true;
      saveCampaignProgress(this.save);
    }
  }

  private spawnExplosion(
    x: number,
    y: number,
    weight: 'small' | 'medium' | 'heavy',
    accentColor: string
  ): void {
    const count = weight === 'heavy' ? 28 : weight === 'medium' ? 16 : 9;
    const maxR = weight === 'heavy' ? 28 : weight === 'medium' ? 17 : 10;

    this.rings.push({
      x,
      y,
      radius: 2,
      maxRadius: maxR,
      life: weight === 'heavy' ? 0.32 : 0.22,
      maxLife: weight === 'heavy' ? 0.32 : 0.22,
      color: '#fff2c2',
      thickness: weight === 'heavy' ? 2 : 1,
    });

    const firePalette = ['#fffce0', '#ffd166', '#ff8c42', '#ff5454', accentColor, '#4e4259'];
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (weight === 'heavy' ? 26 : 18) + Math.random() * (weight === 'heavy' ? 85 : 58);
      const maxLife = 0.22 + Math.random() * (weight === 'heavy' ? 0.42 : 0.26);
      this.particles.push({
        x: x + (Math.random() - 0.5) * 4,
        y: y + (Math.random() - 0.5) * 4,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: weight === 'heavy' ? (Math.random() > 0.4 ? 3 : 2) : Math.random() > 0.55 ? 2 : 1,
        color: firePalette[Math.floor(Math.random() * firePalette.length)],
        life: maxLife,
        maxLife,
        gravity: 0,
        shrink: true,
      });
    }
  }

  private spawnSparkBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 24 + Math.random() * 52;
      const maxLife = 0.14 + Math.random() * 0.14;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: Math.random() > 0.65 ? 2 : 1,
        color: i % 2 === 0 ? '#ffffff' : color,
        life: maxLife,
        maxLife,
        gravity: 0,
        shrink: true,
      });
    }
  }

  private addFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    maxLife = 0.85,
    large = false
  ): void {
    this.popups.push({
      x,
      y,
      vy: large ? -10 : -22,
      text,
      color,
      life: maxLife,
      maxLife,
      large,
    });
  }

  private updateEffects(dt: number): void {
    this.shakeMag = Math.max(0, this.shakeMag - dt * 18);
    this.screenFlashAlpha = Math.max(0, this.screenFlashAlpha - dt * 1.4);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      const t = 1 - r.life / r.maxLife;
      r.radius = r.maxRadius * (1 - (1 - t) * (1 - t));
      if (r.life <= 0) this.rings.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const ft = this.popups[i];
      ft.y += ft.vy * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.popups.splice(i, 1);
    }

    for (let i = this.warnings.length - 1; i >= 0; i--) {
      const w = this.warnings[i];
      w.life -= dt;
      if (w.life <= 0) this.warnings.splice(i, 1);
    }
  }

  private emitHud(force: boolean): void {
    const boss = this.enemies.find((e) => e.kind === 'boss' || e.kind === 'finalBoss') || null;
    const cfg = this.currentLevelConfig;
    const objProgress = this.getObjectiveProgress();
    const activePowerUps: ActivePowerUpSummary[] = [];
    if (this.player.spreadTimer > 0) {
      activePowerUps.push({
        type: 'spread',
        remaining: Math.ceil(this.player.spreadTimer * 2) / 2,
        duration: GAME_CONSTANTS.SPREAD_DURATION,
      });
    }
    if (this.player.rapidTimer > 0) {
      activePowerUps.push({
        type: 'rapid',
        remaining: Math.ceil(this.player.rapidTimer * 2) / 2,
        duration: GAME_CONSTANTS.RAPID_DURATION,
      });
    }

    const completedCount = countCompletedLevels(this.save);
    const totalStars = countTotalStars(this.save);

    const sig = [
      this.phase,
      this.currentLevel,
      this.score,
      this.levelScore,
      this.save.highScore,
      this.lives,
      this.enemiesDefeated,
      objProgress,
      this.combo,
      this.player.shieldActive ? 1 : 0,
      this.audio.isMuted() ? 1 : 0,
      this.autoFire ? 1 : 0,
      this.save.highestUnlockedLevel,
      completedCount,
      totalStars,
      this.save.activeShipSkin,
      boss ? Math.round((boss.hp / boss.maxHp) * 100) : -1,
      activePowerUps.map((a) => `${a.type}:${Math.round(a.remaining * 2)}`).join(','),
    ].join('|');

    if (!force && sig === this.lastHudSignature) return;
    this.lastHudSignature = sig;

    this.onHudChange({
      phase: this.phase,
      score: this.score,
      levelScore: this.levelScore,
      highScore: this.save.highScore,
      isNewBest: this.isNewBest,
      lives: this.lives,
      maxLives: GAME_CONSTANTS.MAX_LIVES,
      level: this.currentLevel,
      levelTitle: cfg.title,
      challengeLabel: cfg.challengeLabel,
      isBossLevel: cfg.isBoss,
      isFinalBossLevel: cfg.isFinalBoss,
      objectiveType: cfg.objectiveType,
      objectiveProgress: objProgress,
      objectiveTarget: cfg.objectiveTarget,
      enemiesDefeated: this.enemiesDefeated,
      combo: this.combo,
      shieldActive: this.player.shieldActive,
      weaponLevel: (this.player.spreadTimer > 0 ? 1 : 0) + (this.player.rapidTimer > 0 ? 1 : 0),
      activePowerUps,
      muted: this.audio.isMuted(),
      autoFire: this.autoFire,
      bossName: boss ? (cfg.bossName || 'DREADNOUGHT').toUpperCase() : null,
      bossHpRatio: boss ? Math.max(0, boss.hp / boss.maxHp) : 0,
      earnedStars: this.earnedStars,
      creditsEarnedThisLevel: this.creditsEarnedThisLevel,
      milestoneJustUnlocked: this.milestoneJustUnlocked,
      highestUnlockedLevel: this.save.highestUnlockedLevel,
      completedCount,
      totalStars,
      totalCredits: this.save.totalCredits,
      completedLevels: { ...this.save.completedLevels },
      unlockedRewards: [...this.save.unlockedRewards],
      activeShipSkin: this.save.activeShipSkin,
      finalBossAura: cfg.isFinalBoss && this.phase === 'PLAYING',
    });
  }

  // ==================== PIXEL RENDERER ====================
  private render(): void {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    const shakeX = this.shakeMag > 0.1 ? Math.round((Math.random() - 0.5) * 2 * this.shakeMag) : 0;
    const shakeY = this.shakeMag > 0.1 ? Math.round((Math.random() - 0.5) * 2 * this.shakeMag) : 0;

    ctx.save();
    if (this.nebulaCanvas) {
      ctx.drawImage(this.nebulaCanvas, 0, 0);
    } else {
      ctx.fillStyle = '#090a1a';
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // Special crimson-gold cosmic tint for Level 100 Final Boss battle!
    if (this.currentLevelConfig.isFinalBoss && this.phase === 'PLAYING') {
      const pulse = 0.08 + 0.05 * Math.sin(this.elapsed * 2.2);
      ctx.fillStyle = `rgba(180, 42, 74, ${pulse})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    for (const g of this.galaxies) {
      const sprite = this.sprites.galaxies[g.spriteKey];
      ctx.globalAlpha = 0.72;
      ctx.drawImage(
        sprite,
        Math.round(g.xRatio * this.width - sprite.width / 2),
        Math.round(g.y - sprite.height / 2)
      );
    }
    ctx.globalAlpha = 1;

    this.renderStars(ctx, 0);

    for (const p of this.planets) {
      const sprite = this.sprites.planets[p.spriteKey];
      ctx.drawImage(
        sprite,
        Math.round(p.xRatio * this.width - sprite.width / 2),
        Math.round(p.y - sprite.height / 2)
      );
    }

    this.renderStars(ctx, 1);
    this.renderStars(ctx, 2);

    ctx.translate(shakeX, shakeY);

    // Top-edge interceptor warnings
    for (const w of this.warnings) {
      if (Math.floor(w.life * 16) % 2 === 0) {
        ctx.fillStyle = w.color;
        const wx = Math.round(w.x);
        ctx.fillRect(wx - 1, 8, 2, 5);
        ctx.fillRect(wx - 3, 10, 6, 1);
        ctx.fillRect(wx - 2, 11, 4, 1);
        ctx.fillRect(wx - 1, 12, 2, 1);
      }
    }

    // Asteroids
    for (const a of this.asteroids) {
      const sprites =
        a.flashTimer > 0 ? this.sprites.asteroidsFlash[a.size] : this.sprites.asteroids[a.size];
      const sprite = sprites[a.variant % sprites.length];
      ctx.save();
      ctx.translate(Math.round(a.x), Math.round(a.y));
      const steppedAngle = Math.round(a.angle / (Math.PI / 8)) * (Math.PI / 8);
      ctx.rotate(steppedAngle);
      ctx.drawImage(sprite, Math.round(-sprite.width / 2), Math.round(-sprite.height / 2));
      ctx.restore();
    }

    // Power-ups
    for (const pu of this.powerUps) {
      const bob = Math.round(Math.sin(pu.age * 5) * 1.5);
      const px = Math.round(pu.x);
      const py = Math.round(pu.y + bob);
      const sprite = this.sprites.powerUps[pu.type];
      if (Math.sin(pu.age * 9) > 0) {
        ctx.fillStyle =
          pu.type === 'spread'
            ? 'rgba(255, 209, 102, 0.25)'
            : pu.type === 'rapid'
              ? 'rgba(87, 242, 165, 0.25)'
              : pu.type === 'shield'
                ? 'rgba(83, 216, 255, 0.28)'
                : pu.type === 'heal'
                  ? 'rgba(255, 94, 108, 0.25)'
                  : 'rgba(255, 232, 125, 0.32)';
        ctx.fillRect(px - 8, py - 8, 16, 16);
      }
      ctx.drawImage(sprite, Math.round(px - sprite.width / 2), Math.round(py - sprite.height / 2));
    }

    // Bullets
    for (const b of this.bullets) {
      const bx = Math.round(b.x);
      const by = Math.round(b.y);
      if (b.friendly) {
        if (b.trail) {
          ctx.fillStyle = b.color;
          ctx.globalAlpha = 0.28;
          ctx.fillRect(bx - Math.floor(b.w / 2), by + Math.floor(b.h / 2), b.w, 6);
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = b.color;
        ctx.globalAlpha = 0.38;
        ctx.fillRect(bx - Math.floor(b.w / 2) - 1, by - Math.floor(b.h / 2) - 1, b.w + 2, b.h + 2);
        ctx.globalAlpha = 1;
        ctx.fillStyle = b.color;
        ctx.fillRect(bx - Math.floor(b.w / 2), by - Math.floor(b.h / 2), b.w, b.h);
        ctx.fillStyle = b.core;
        ctx.fillRect(bx - Math.max(0, Math.floor(b.w / 2) - 1), by - Math.floor(b.h / 2) + 1, Math.max(1, b.w - 1), b.h - 2);
      } else {
        const pulse = Math.sin(this.elapsed * 20 + bx) > 0;
        ctx.fillStyle = b.color;
        ctx.globalAlpha = 0.35;
        ctx.fillRect(bx - (pulse ? 4 : 3), by - (pulse ? 4 : 3), pulse ? 8 : 6, pulse ? 8 : 6);
        ctx.globalAlpha = 1;
        ctx.fillStyle = b.color;
        ctx.fillRect(bx - 2, by - 3, 4, 6);
        ctx.fillRect(bx - 3, by - 2, 6, 4);
        ctx.fillStyle = b.core;
        ctx.fillRect(bx - 1, by - 1, 2, 2);
      }
    }

    // Enemies
    for (const e of this.enemies) {
      // Special celestial aura & orbiting embers for Omega Sovereign (Level 100!)
      if (e.kind === 'finalBoss') {
        for (let k = 0; k < 6; k++) {
          const ang = this.elapsed * (e.hp <= e.maxHp * 0.5 ? 3.2 : 2.1) + (k * Math.PI) / 3;
          const ox = Math.round(e.x + Math.cos(ang) * 38);
          const oy = Math.round(e.y + Math.sin(ang) * 18);
          ctx.fillStyle = k % 2 === 0 ? '#ffd166' : '#ff6472';
          ctx.fillRect(ox - 1, oy - 1, 3, 3);
        }
      }

      const sprite =
        e.flashTimer > 0
          ? this.sprites.enemies[`${e.kind}Flash`]
          : this.sprites.enemies[e.kind];

      ctx.drawImage(sprite, Math.round(e.x - sprite.width / 2), Math.round(e.y - sprite.height / 2));

      if (e.kind === 'boss' || e.kind === 'finalBoss') {
        const fLen = 3 + (Math.floor(this.elapsed * 22) % 3);
        const off = e.kind === 'finalBoss' ? 20 : 16;
        const fy = Math.round(e.y) - (e.kind === 'finalBoss' ? 18 : 14) - fLen;
        ctx.fillStyle = e.kind === 'finalBoss' ? '#ffd166' : '#ff9248';
        ctx.fillRect(Math.round(e.x) - off, fy, 3, fLen);
        ctx.fillRect(Math.round(e.x) + off - 3, fy, 3, fLen);
      }

      if (e.windupTimer > 0) {
        const isBig = e.kind === 'boss' || e.kind === 'finalBoss';
        const chargeR = Math.max(2, Math.round((1 - e.windupTimer / 0.5) * (isBig ? 7 : 4)));
        const cy = Math.round(e.y + (e.kind === 'finalBoss' ? 17 : e.kind === 'boss' ? 13 : 7));
        ctx.fillStyle = '#fff5cc';
        ctx.fillRect(Math.round(e.x) - Math.floor(chargeR / 2), cy - Math.floor(chargeR / 2), chargeR, chargeR);
        ctx.fillStyle = '#ff756b';
        ctx.globalAlpha = 0.65;
        ctx.fillRect(Math.round(e.x) - chargeR, cy - 1, chargeR * 2, 2);
        ctx.fillRect(Math.round(e.x) - 1, cy - chargeR, 2, chargeR * 2);
        ctx.globalAlpha = 1;
      }

      if (e.kind === 'cruiser' && e.hp < e.maxHp) {
        const bw = 18;
        const bx = Math.round(e.x - bw / 2);
        const by = Math.round(e.y - e.h / 2 - 4);
        ctx.fillStyle = '#181c36';
        ctx.fillRect(bx, by, bw, 2);
        ctx.fillStyle = '#4ae3d1';
        ctx.fillRect(bx, by, Math.max(1, Math.round((e.hp / e.maxHp) * bw)), 2);
      }
    }

    // Player ship (with unlocked Crimson/Sovereign hull skins!)
    if (this.player.alive) {
      const p = this.player;
      const blinkSkip =
        p.invulnTimer > 0 && Math.floor(p.invulnTimer * 16) % 2 === 0 && this.phase === 'PLAYING';
      if (!blinkSkip) {
        const px = Math.round(p.x);
        const py = Math.round(p.y + p.recoil);

        const flicker = Math.floor(this.elapsed * 28) % 3;
        const flameH = 4 + flicker * 2;
        ctx.fillStyle = this.save.activeShipSkin === 'sovereign' ? '#ffd166' : '#45dcff';
        ctx.fillRect(px - 1, py + 7, 3, flameH);
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(px, py + 7, 1, Math.max(2, flameH - 2));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px, py + 7, 1, 2);

        const skinSet = this.sprites.playerSkins[this.save.activeShipSkin] || this.sprites.player;
        const sprite =
          p.flashTimer > 0
            ? skinSet.flash
            : p.bank < 0
              ? skinSet.left
              : p.bank > 0
                ? skinSet.right
                : skinSet.straight;

        ctx.drawImage(sprite, px - 8, py - 9);

        if (p.muzzleFlash > 0) {
          ctx.fillStyle = p.spreadTimer > 0 ? '#ffe078' : p.rapidTimer > 0 ? '#8affc6' : '#a8f4ff';
          ctx.fillRect(px - 2, py - 12, 5, 3);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px - 1, py - 13, 3, 4);
        }

        if (p.shieldActive) {
          const sr = 12 + (Math.sin(this.elapsed * 8) > 0 ? 1 : 0);
          ctx.strokeStyle = '#53d8ff';
          ctx.lineWidth = 1;
          ctx.globalAlpha = 0.78;
          ctx.beginPath();
          ctx.arc(px + 0.5, py + 0.5, sr, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 0.16;
          ctx.fillStyle = '#53d8ff';
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
    }

    // Shockwave rings
    for (const r of this.rings) {
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.thickness;
      ctx.beginPath();
      ctx.arc(Math.round(r.x), Math.round(r.y), Math.round(r.radius), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Particles
    for (const pt of this.particles) {
      const ratio = Math.max(0, pt.life / pt.maxLife);
      const sz = pt.shrink ? Math.max(1, Math.round(pt.size * Math.min(1, ratio * 1.4))) : pt.size;
      ctx.globalAlpha = Math.min(1, ratio * 1.35);
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x - sz / 2), Math.round(pt.y - sz / 2), sz, sz);
    }
    ctx.globalAlpha = 1;

    // Floating score & banner text
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ft of this.popups) {
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.6);
      ctx.globalAlpha = alpha;
      ctx.font = ft.large ? 'bold 9px Silkscreen, monospace' : 'bold 7px Silkscreen, monospace';
      const tx = Math.round(ft.x);
      const ty = Math.round(ft.y);
      ctx.fillStyle = '#0c0e24';
      ctx.fillText(ft.text, tx + 1, ty + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, tx, ty);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    if (this.screenFlashAlpha > 0.01) {
      ctx.fillStyle = this.screenFlashColor;
      ctx.globalAlpha = this.screenFlashAlpha;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.globalAlpha = 1;
    }
  }

  private renderStars(ctx: CanvasRenderingContext2D, layer: 0 | 1 | 2): void {
    for (const s of this.stars) {
      if (s.layer !== layer) continue;
      const twinkle = 0.65 + 0.35 * Math.sin(s.twinklePhase);
      const sx = Math.round(s.x);
      const sy = Math.round(s.y);
      ctx.globalAlpha = layer === 0 ? twinkle * 0.6 : layer === 1 ? twinkle * 0.85 : twinkle;
      ctx.fillStyle = s.color;
      if (s.kind === 'cross' && twinkle > 0.72) {
        ctx.fillRect(sx, sy - 1, 1, 3);
        ctx.fillRect(sx - 1, sy, 3, 1);
      } else if (s.kind === 'spark') {
        ctx.fillRect(sx, sy, 2, 1);
        ctx.fillRect(sx, sy + 1, 1, 1);
      } else {
        ctx.fillRect(sx, sy, 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }
}
