import { gameAudio } from './audio';
import {
  ARENA_LEFT,
  ARENA_RIGHT,
  ActiveBossId,
  BOSS_GROUND_Y,
  BOSS_QUOTES,
  BossPhase,
  ChaunceyState,
  DIFFICULTY_CONFIGS,
  Difficulty,
  DirtMound,
  EnemyProjectile,
  FightResult,
  GROUND_Y,
  GameSettings,
  GradeLetter,
  HudSnapshot,
  InputState,
  OllieState,
  Particle,
  PlayerBullet,
  PlayerState,
  RadishState,
  SalState,
  VIRTUAL_H,
  VIRTUAL_W,
} from './types';

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onGameOver: (result: FightResult) => void;
  onVictory: (result: FightResult) => void;
}

const GRAVITY = 2380;
const PLAYER_SPEED = 420;
const JUMP_SPEED = -890;
const DASH_SPEED = 880;
const DASH_DURATION = 0.21;
const DASH_COOLDOWN = 0.28;

export class BotanicPanicEngine {
  public difficulty: Difficulty = 'regular';
  public phase: BossPhase = 'INTRO';
  public phaseTimer = 0;
  public elapsed = 0;
  public worldTime = 0;
  public hitstop = 0;
  public shakeMag = 0;
  public flashAlpha = 0;
  public flashColor = '#ffffff';
  public irisProgress = 0; // 0 = closed black, 1 = open full
  public irisTarget = 1;
  public bannerText: string | null = null;
  public bannerSub: string | null = null;
  public bannerTimer = 0;
  public paused = false;
  public finished = false;
  public nextId = 1;

  public player: PlayerState;
  public playerBullets: PlayerBullet[] = [];
  public enemyProjectiles: EnemyProjectile[] = [];
  public particles: Particle[] = [];
  public mounds: DirtMound[] = [];

  public sal: SalState;
  public ollie: OllieState;
  public chauncey: ChaunceyState;
  public radish: RadishState;

  public secretOllieSpared = false;
  public secretRadishBeaten = false;
  public killedBy: ActiveBossId | null = null;
  public playerDead = false;
  public deathTimer = 0;
  public settings: GameSettings = {
    muted: false,
    showBossHp: false,
    filmGrain: true,
  };

  private callbacks: EngineCallbacks;
  private hudEmitAccum = 0;
  private totalMaxHp = 1205;
  private bossDamageDealtTotal = 0;
  private pendingGameOver: FightResult | null = null;

  constructor(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
    this.player = this.createPlayer();
    this.sal = this.createSal(DIFFICULTY_CONFIGS.regular.salHp);
    this.ollie = this.createOllie(DIFFICULTY_CONFIGS.regular.ollieHp);
    this.chauncey = this.createChauncey(DIFFICULTY_CONFIGS.regular.chaunceyHp);
    this.radish = this.createRadish(DIFFICULTY_CONFIGS.regular.radishHp);
    this.mounds = this.createMounds();
  }

  private createMounds(): DirtMound[] {
    return [
      { x: 640, y: 560, width: 300, height: 48, rumble: 0, openAmount: 0 }, // Chauncey back mound
      { x: 1045, y: BOSS_GROUND_Y, width: 255, height: 46, rumble: 0, openAmount: 0 }, // Sal right
      { x: 640, y: BOSS_GROUND_Y + 6, width: 245, height: 44, rumble: 0, openAmount: 0 }, // Ollie center
    ];
  }

  private createPlayer(): PlayerState {
    return {
      x: 230,
      y: GROUND_Y,
      vx: 0,
      vy: 0,
      w: 44,
      h: 82,
      facing: 1,
      grounded: true,
      ducking: false,
      locked: false,
      aimX: 1,
      aimY: 0,
      hp: 3,
      maxHp: 3,
      invulnTimer: 0,
      hurtTimer: 0,
      shootCooldown: 0,
      weapon: 'peashooter',
      dashTimer: 0,
      dashCooldown: 0,
      airDashUsed: false,
      dashDir: 1,
      parryWindow: 0,
      parryCooldown: 0,
      parryFlash: 0,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      superMeter: 0,
      exCardsUsed: 0,
      parriesCount: 0,
      superBeamTimer: 0,
      exRecoilTimer: 0,
      animTime: 0,
      squashX: 1,
      squashY: 1,
      stepTimer: 0,
      muzzleFlashTimer: 0,
      muzzleAngle: 0,
    };
  }

  private createSal(hp: number): SalState {
    return {
      active: false,
      x: 1045,
      y: BOSS_GROUND_Y,
      baseY: BOSS_GROUND_Y,
      hp,
      maxHp: hp,
      action: 'emerge',
      timer: 0,
      spitCount: 0,
      volleyCount: 0,
      subTimer: 0,
      hitFlash: 0,
      emergeProgress: 0,
      squashX: 1,
      squashY: 1,
      mouthOpen: 0,
      animTime: 0,
    };
  }

  private createOllie(hp: number): OllieState {
    return {
      active: false,
      x: 640,
      y: BOSS_GROUND_Y + 6,
      baseY: BOSS_GROUND_Y + 6,
      hp,
      maxHp: hp,
      action: 'emerge',
      timer: 0,
      tearTimer: 0,
      hitFlash: 0,
      emergeProgress: 0,
      streamStrength: 0,
      squashX: 1,
      squashY: 1,
      animTime: 0,
      damagedDuringWait: false,
      secretTriggered: false,
      snotSize: 0,
    };
  }

  private createChauncey(hp: number): ChaunceyState {
    return {
      active: false,
      x: 640,
      y: 556,
      baseY: 556,
      hp,
      maxHp: hp,
      action: 'emerge',
      timer: 0,
      subTimer: 0,
      shotsFired: 0,
      hitFlash: 0,
      emergeProgress: 0,
      thirdEyeOpen: 0,
      eyeAngle: Math.PI * 0.5,
      targetX: 230,
      targetY: GROUND_Y - 50,
      handPhase: 0,
      animTime: 0,
      explosionTimer: 0,
      cycleCount: 0,
    };
  }

  private createRadish(hp: number): RadishState {
    return {
      active: false,
      x: 240,
      y: BOSS_GROUND_Y + 12,
      vx: 0,
      vy: 0,
      hp,
      maxHp: hp,
      facing: 1,
      emergeProgress: 0,
      action: 'emerge',
      timer: 0,
      hitFlash: 0,
      animTime: 0,
    };
  }

  public startFight(difficulty: Difficulty, weapon: 'peashooter' | 'spread' = 'peashooter') {
    this.difficulty = difficulty;
    const cfg = DIFFICULTY_CONFIGS[difficulty];
    this.phase = 'INTRO';
    this.phaseTimer = 2.05;
    this.elapsed = 0;
    this.hitstop = 0;
    this.shakeMag = 0;
    this.flashAlpha = 0;
    this.irisProgress = 0;
    this.irisTarget = 1;
    this.paused = false;
    this.finished = false;
    this.secretOllieSpared = false;
    this.secretRadishBeaten = false;
    this.killedBy = null;
    this.playerDead = false;
    this.deathTimer = 0;
    this.pendingGameOver = null;
    this.playerBullets = [];
    this.enemyProjectiles = [];
    this.particles = [];
    this.mounds = this.createMounds();

    this.player = this.createPlayer();
    this.player.weapon = weapon;
    this.sal = this.createSal(cfg.salHp);
    this.ollie = this.createOllie(cfg.ollieHp);
    this.chauncey = this.createChauncey(cfg.chaunceyHp);
    this.radish = this.createRadish(cfg.radishHp);
    this.totalMaxHp = cfg.salHp + cfg.ollieHp + (cfg.hasChauncey ? cfg.chaunceyHp : 0);
    this.bossDamageDealtTotal = 0;

    gameAudio.setShooting(false, weapon);
    this.showBanner('ГОТОВЫ?', 'Отличный замес начинается!', 1.25);
    gameAudio.playBell(false);
    gameAudio.setMusicMode('battle');
    this.emitHud();
  }

  public updateSettings(next: GameSettings) {
    this.settings = next;
    gameAudio.setMuted(next.muted);
    this.emitHud();
  }

  public setPaused(paused: boolean) {
    if (this.finished) return;
    this.paused = paused;
    gameAudio.setBattlePaused(paused);
    if (paused) {
      gameAudio.setShooting(false, this.player.weapon);
    }
  }

  private showBanner(text: string, sub: string | null, duration: number) {
    this.bannerText = text;
    this.bannerSub = sub;
    this.bannerTimer = duration;
    this.emitHud();
  }

  public update(rawDt: number, input: InputState) {
    if (this.paused) return;
    const dt = Math.min(rawDt, 0.05);
    this.worldTime += dt;

    // Smooth iris transition
    const irisSpeed = this.irisTarget > this.irisProgress ? 2.4 : 2.1;
    if (this.irisProgress < this.irisTarget) {
      this.irisProgress = Math.min(this.irisTarget, this.irisProgress + dt * irisSpeed);
    } else if (this.irisProgress > this.irisTarget) {
      this.irisProgress = Math.max(this.irisTarget, this.irisProgress - dt * irisSpeed);
    }

    // Banner countdown
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerText = null;
        this.bannerSub = null;
      }
    }

    // Decay screen flash & shake
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 3.8);
    this.shakeMag = Math.max(0, this.shakeMag - dt * 42);

    // Hitstop freeze frame (classic Cuphead crunch!)
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      this.updateParticles(dt * 0.25);
      return;
    }

    // Death ghost-soul rising sequence (authentic Cuphead timing before progress card!)
    if (this.playerDead) {
      gameAudio.setShooting(false, this.player.weapon);
      this.deathTimer -= dt;
      this.player.animTime += dt;
      this.updateParticles(dt * 0.7);
      if (this.deathTimer <= 0.45) {
        this.irisTarget = 0;
      }
      if (this.deathTimer <= 0 && !this.finished && this.pendingGameOver) {
        this.finished = true;
        this.callbacks.onGameOver(this.pendingGameOver);
        this.pendingGameOver = null;
      }
      return;
    }

    if (this.phase !== 'INTRO' && this.phase !== 'KNOCKOUT' && !this.finished) {
      this.elapsed += dt;
    }

    // Decay mound rumbles
    for (const m of this.mounds) {
      m.rumble = Math.max(0, m.rumble - dt * 3.5);
    }

    if (!this.finished && this.phase !== 'KNOCKOUT') {
      this.updatePlayer(dt, input);
    } else {
      gameAudio.setShooting(false, this.player.weapon);
      if (this.phase === 'KNOCKOUT') {
        // Allow player to celebrate gently on ground
        this.player.vx *= Math.pow(0.01, dt);
        if (!this.player.grounded) {
          this.player.vy += GRAVITY * dt;
          this.player.y = Math.min(GROUND_Y, this.player.y + this.player.vy * dt);
          if (this.player.y >= GROUND_Y) this.player.grounded = true;
        }
        this.player.animTime += dt;
      }
    }

    this.updatePhase(dt);
    this.updatePlayerBullets(dt);
    this.updateEnemyProjectiles(dt);
    this.updateParticles(dt);

    // Update boss flashes
    this.sal.hitFlash = Math.max(0, this.sal.hitFlash - dt * 10);
    this.ollie.hitFlash = Math.max(0, this.ollie.hitFlash - dt * 10);
    this.chauncey.hitFlash = Math.max(0, this.chauncey.hitFlash - dt * 10);
    this.radish.hitFlash = Math.max(0, this.radish.hitFlash - dt * 10);

    // Emit HUD at ~20Hz to keep React light
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updatePlayer(dt: number, input: InputState) {
    const p = this.player;
    p.animTime += dt;
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.hurtTimer = Math.max(0, p.hurtTimer - dt);
    p.shootCooldown = Math.max(0, p.shootCooldown - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.parryWindow = Math.max(0, p.parryWindow - dt);
    p.parryCooldown = Math.max(0, p.parryCooldown - dt);
    p.parryFlash = Math.max(0, p.parryFlash - dt);
    p.muzzleFlashTimer = Math.max(0, p.muzzleFlashTimer - dt);
    p.exRecoilTimer = Math.max(0, p.exRecoilTimer - dt);

    // Squash & stretch recovery
    p.squashX += (1 - p.squashX) * Math.min(1, dt * 16);
    p.squashY += (1 - p.squashY) * Math.min(1, dt * 16);

    // Weapon switch
    if (input.weaponSwitchJustPressed && p.superBeamTimer <= 0) {
      p.weapon = p.weapon === 'peashooter' ? 'spread' : 'peashooter';
      gameAudio.playWeaponSwitch();
      this.emitHud();
    }

    // Super Art I active beam!
    if (p.superBeamTimer > 0) {
      gameAudio.setShooting(false, p.weapon);
      p.superBeamTimer -= dt;
      p.vx = 0;
      p.vy = 0;
      p.invulnTimer = Math.max(p.invulnTimer, 0.15);
      this.shakeMag = Math.max(this.shakeMag, 9);
      this.applySuperBeamDamage(dt);
      if (Math.random() < 0.7) {
        const bx = p.x + p.facing * (120 + Math.random() * 520);
        const by = p.y - 46 + (Math.random() - 0.5) * 85;
        this.spawnParticle({
          x: bx, y: by,
          vx: p.facing * 260, vy: (Math.random() - 0.5) * 140,
          size: 16 + Math.random() * 14, sizeEnd: 0,
          life: 0.25, color: Math.random() < 0.5 ? '#e0f7ff' : '#fff5c2',
          gravity: 0, kind: 'spark',
        });
      }
      return;
    }

    // Determine facing & aim
    const moveX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const moveY = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    p.locked = input.lock && p.grounded && p.dashTimer <= 0;

    if (moveX !== 0 && p.dashTimer <= 0) {
      p.facing = moveX > 0 ? 1 : -1;
    }

    // Ducking (when grounded & pressing down & not locked shooting down)
    p.ducking = p.grounded && input.down && !p.locked && p.dashTimer <= 0;
    p.h = p.ducking ? 46 : 82;

    // Aim vector (true 8-direction Cuphead aiming!)
    if (p.ducking) {
      p.aimX = p.facing;
      p.aimY = 0;
    } else if (moveX === 0 && moveY === 0) {
      p.aimX = p.facing;
      p.aimY = 0;
    } else if (moveX === 0 && input.up) {
      p.aimX = 0;
      p.aimY = -1;
    } else if (moveX === 0 && input.down && !p.grounded) {
      p.aimX = 0;
      p.aimY = 1;
    } else if (moveX !== 0 && input.up) {
      p.aimX = moveX * 0.707;
      p.aimY = -0.707;
    } else if (moveX !== 0 && input.down && !p.grounded) {
      p.aimX = moveX * 0.707;
      p.aimY = 0.707;
    } else {
      p.aimX = p.facing;
      p.aimY = 0;
    }

    // EX / Super trigger
    if (input.exJustPressed && p.dashTimer <= 0 && p.superMeter >= 100) {
      this.triggerExOrSuper();
      return;
    }

    // Jump buffering & coyote time
    if (input.jumpJustPressed) {
      p.jumpBufferTimer = 0.11;
      // If airborne and not jumping via coyote, trigger PARRY!
      if (!p.grounded && p.coyoteTimer <= 0 && p.parryCooldown <= 0) {
        p.parryWindow = 0.18;
        p.parryCooldown = 0.25;
        p.parryFlash = 0.16;
      }
    } else {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    }

    if (p.grounded) {
      p.coyoteTimer = 0.085;
      p.airDashUsed = false;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    // Dash input (Smoke Bomb invulnerable dash!)
    if (input.dashJustPressed && p.dashCooldown <= 0 && p.dashTimer <= 0 && (p.grounded || !p.airDashUsed)) {
      p.dashTimer = DASH_DURATION;
      p.dashCooldown = DASH_COOLDOWN;
      p.dashDir = moveX !== 0 ? (moveX > 0 ? 1 : -1) : p.facing;
      p.facing = p.dashDir;
      p.vy = 0;
      p.ducking = false;
      p.squashX = 1.45;
      p.squashY = 0.68;
      if (!p.grounded) p.airDashUsed = true;
      gameAudio.playDash();
      for (let i = 0; i < 6; i++) {
        this.spawnParticle({
          x: p.x - p.dashDir * (6 + Math.random() * 14),
          y: p.y - 25 - Math.random() * 35,
          vx: -p.dashDir * (70 + Math.random() * 110),
          vy: (Math.random() - 0.5) * 60,
          size: 16 + Math.random() * 12,
          sizeEnd: 3,
          life: 0.28 + Math.random() * 0.1,
          color: '#f5ecd4',
          outline: '#3e3328',
          gravity: -40,
          kind: 'smoke',
        });
      }
    }

    // Execute dash or normal movement
    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.vx = p.dashDir * DASH_SPEED;
      p.vy = 0;
      if (Math.random() < 0.75) {
        this.spawnParticle({
          x: p.x,
          y: p.y - 36 + (Math.random() - 0.5) * 26,
          vx: -p.dashDir * 90,
          vy: (Math.random() - 0.5) * 40,
          size: 12,
          sizeEnd: 2,
          life: 0.2,
          color: '#e8dcc0',
          gravity: 0,
          kind: 'smoke',
        });
      }
    } else {
      if (p.exRecoilTimer <= 0) {
        if (p.locked || p.ducking) {
          p.vx = 0;
        } else {
          p.vx = moveX * PLAYER_SPEED;
        }
      }

      // Jump execute
      if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
        p.vy = JUMP_SPEED;
        p.grounded = false;
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
        p.ducking = false;
        p.squashX = 0.74;
        p.squashY = 1.32;
        gameAudio.playJump();
        this.spawnDustBurst(p.x, GROUND_Y, 5, '#c9ab78');
      }

      // Variable jump height cut
      if (!input.jump && p.vy < -280) {
        p.vy *= 0.86;
      }

      p.vy += GRAVITY * dt;
    }

    // Integrate
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Arena walls
    p.x = Math.max(ARENA_LEFT, Math.min(ARENA_RIGHT, p.x));

    // Ground collision
    if (p.y >= GROUND_Y) {
      if (!p.grounded && p.vy > 220) {
        p.squashX = 1.28;
        p.squashY = 0.74;
        this.spawnDustBurst(p.x, GROUND_Y, 4, '#b89664');
      }
      p.y = GROUND_Y;
      p.vy = 0;
      p.grounded = true;
    } else {
      p.grounded = false;
    }

    // Footstep dust puffs
    if (p.grounded && Math.abs(p.vx) > 60 && p.dashTimer <= 0) {
      p.stepTimer -= dt;
      if (p.stepTimer <= 0) {
        p.stepTimer = 0.16;
        this.spawnParticle({
          x: p.x - p.facing * 12,
          y: GROUND_Y - 4,
          vx: -p.facing * (35 + Math.random() * 35),
          vy: -25 - Math.random() * 30,
          size: 9 + Math.random() * 5,
          sizeEnd: 2,
          life: 0.25,
          color: '#d4be96',
          gravity: -15,
          kind: 'smoke',
        });
      }
    }

    // Strict sequential shooting audio (zero overlap; stops immediately on release!)
    const shootSoundWanted =
      input.shoot &&
      this.phase !== 'INTRO' &&
      this.phase !== 'KNOCKOUT' &&
      !this.playerDead &&
      !this.finished &&
      !this.paused;
    gameAudio.setShooting(shootSoundWanted, p.weapon);

    // Shooting projectiles
    if (input.shoot && p.dashTimer <= 0 && p.shootCooldown <= 0 && this.phase !== 'INTRO') {
      this.fireWeapon();
    }
  }

  private fireWeapon() {
    const p = this.player;
    const angle = Math.atan2(p.aimY, p.aimX);
    const muzzleDist = p.ducking ? 34 : 38;
    const ox = p.x + Math.cos(angle) * muzzleDist;
    const oy = p.y - (p.ducking ? 26 : 48) + Math.sin(angle) * (p.ducking ? 12 : 28);
    p.muzzleFlashTimer = 0.055;
    p.muzzleAngle = angle;

    if (p.weapon === 'peashooter') {
      p.shootCooldown = 0.125;
      const spreadJitter = (Math.random() - 0.5) * 0.04;
      const a = angle + spreadJitter;
      const spd = 1220;
      this.playerBullets.push({
        id: this.nextId++,
        kind: 'pea',
        x: ox,
        y: oy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        angle: a,
        damage: 4.1,
        radius: 11,
        life: 0,
        maxLife: 1.35,
        pierce: 0,
        hitIds: new Set(),
      });
    } else {
      // Spread weapon: crisp 5-way crimson triangle fan!
      p.shootCooldown = 0.14;
      const angles = [-0.42, -0.21, 0, 0.21, 0.42];
      const spd = 940;
      for (const offset of angles) {
        const a = angle + offset;
        this.playerBullets.push({
          id: this.nextId++,
          kind: 'spread',
          x: ox,
          y: oy,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          angle: a,
          damage: 1.75,
          radius: 9,
          life: 0,
          maxLife: 0.36, // short classic Spread range!
          pierce: 0,
          hitIds: new Set(),
        });
      }
    }
  }

  private triggerExOrSuper() {
    const p = this.player;
    const angle = Math.atan2(p.aimY, p.aimX);

    if (p.superMeter >= 500) {
      // SUPER ART I: Energy Beam!
      p.superMeter = 0;
      p.exCardsUsed += 5;
      p.superBeamTimer = 1.05;
      this.hitstop = 0.09;
      this.flashAlpha = 0.35;
      this.flashColor = '#dcf6ff';
      this.shakeMag = 14;
      gameAudio.playExBlast(true);
      this.emitHud();
      return;
    }

    // Regular 1-card EX Move
    p.superMeter = Math.max(0, p.superMeter - 100);
    p.exCardsUsed += 1;
    p.exRecoilTimer = 0.16;
    p.vx = -Math.cos(angle) * 260;
    if (Math.sin(angle) > 0.3 && !p.grounded) p.vy = -340;
    p.squashX = 0.72;
    p.squashY = 1.3;
    this.hitstop = 0.045;
    this.shakeMag = 9;
    gameAudio.playExBlast(false);

    const ox = p.x + Math.cos(angle) * 44;
    const oy = p.y - 46 + Math.sin(angle) * 26;

    if (p.weapon === 'peashooter') {
      this.playerBullets.push({
        id: this.nextId++,
        kind: 'ex_blast',
        x: ox,
        y: oy,
        vx: Math.cos(angle) * 690,
        vy: Math.sin(angle) * 690,
        angle,
        damage: 28,
        radius: 34,
        life: 0,
        maxLife: 1.8,
        pierce: 4,
        hitIds: new Set(),
      });
    } else {
      // Spread EX: Eight-Way Ring!
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8;
        this.playerBullets.push({
          id: this.nextId++,
          kind: 'ex_spread',
          x: p.x,
          y: p.y - 46,
          vx: Math.cos(a) * 620,
          vy: Math.sin(a) * 620,
          angle: a,
          damage: 7.5,
          radius: 17,
          life: 0,
          maxLife: 1.2,
          pierce: 1,
          hitIds: new Set(),
        });
      }
    }
    this.spawnRing(ox, oy, 18, 90, '#b5efff', 0.25);
    this.emitHud();
  }

  private applySuperBeamDamage(dt: number) {
    const p = this.player;
    const beamY = p.y - 46;
    const beamHalfH = 74;
    const minX = p.facing === 1 ? p.x + 20 : 0;
    const maxX = p.facing === 1 ? VIRTUAL_W : p.x - 20;
    const dps = 105 * dt;

    // Damage active bosses
    if (this.sal.active && this.sal.action !== 'die') {
      const box = this.getSalHitbox();
      if (box.x2 > minX && box.x1 < maxX && box.y2 > beamY - beamHalfH && box.y1 < beamY + beamHalfH) {
        this.damageSal(dps, false);
      }
    }
    if (this.ollie.active && this.ollie.action !== 'die' && this.ollie.action !== 'pacifist_exit') {
      const box = this.getOllieHitbox();
      if (box.x2 > minX && box.x1 < maxX && box.y2 > beamY - beamHalfH && box.y1 < beamY + beamHalfH) {
        this.damageOllie(dps, false);
      }
    }
    if (this.chauncey.active && this.chauncey.action !== 'die') {
      const box = this.getChaunceyHitbox();
      if (box.x2 > minX && box.x1 < maxX && box.y2 > beamY - beamHalfH && box.y1 < beamY + beamHalfH) {
        this.damageChauncey(dps, false);
      }
    }
    if (this.radish.active && this.radish.action !== 'die') {
      const rx = this.radish.x;
      const ry = this.radish.y - 34;
      if (rx + 36 > minX && rx - 36 < maxX && ry + 34 > beamY - beamHalfH && ry - 34 < beamY + beamHalfH) {
        this.damageRadish(dps, false);
      }
    }
    // Shred destructible homing carrots!
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const pr = this.enemyProjectiles[i];
      if (!pr.destructible) continue;
      if (pr.x + pr.radius > minX && pr.x - pr.radius < maxX && pr.y + pr.radius > beamY - beamHalfH && pr.y - pr.radius < beamY + beamHalfH) {
        pr.hp -= dps * 1.5;
        if (pr.hp <= 0) {
          this.spawnExplosion(pr.x, pr.y, 0.55);
          this.enemyProjectiles.splice(i, 1);
        }
      }
    }
  }

  private updatePhase(dt: number) {
    switch (this.phase) {
      case 'INTRO': {
        this.phaseTimer -= dt;
        // Rumble all mounds slightly
        if (this.phaseTimer < 1.2) {
          this.mounds[1].rumble = Math.max(this.mounds[1].rumble, 0.85);
          if (Math.random() < 0.25) {
            this.spawnDirtParticles(this.mounds[1].x + (Math.random() - 0.5) * 140, this.mounds[1].y, 1);
          }
        }
        if (this.phaseTimer < 0.72 && this.bannerText === 'ГОТОВЫ?') {
          this.showBanner('ПОЕХАЛИ!', null, 0.75);
          gameAudio.playBell(true);
        }
        if (this.phaseTimer <= 0) {
          this.phase = 'SAL';
          this.sal.active = true;
          this.sal.action = 'emerge';
          this.sal.timer = 0.65;
          gameAudio.playBossRumble();
          this.shakeMag = 8;
          this.spawnDirtParticles(this.sal.x, this.sal.baseY, 18);
          this.emitHud();
        }
        break;
      }

      case 'SAL':
        this.updateSal(dt);
        break;

      case 'TRANSITION_OLLIE': {
        this.phaseTimer -= dt;
        this.mounds[2].rumble = Math.max(this.mounds[2].rumble, 0.9);
        if (Math.random() < 0.3) {
          this.spawnDirtParticles(this.mounds[2].x + (Math.random() - 0.5) * 130, this.mounds[2].y, 1);
        }
        if (this.phaseTimer <= 0) {
          this.phase = 'OLLIE';
          this.ollie.active = true;
          this.ollie.action = 'emerge';
          this.ollie.timer = 0.65;
          gameAudio.playBossRumble();
          this.shakeMag = 7;
          this.spawnDirtParticles(this.ollie.x, this.ollie.baseY, 18);
          this.emitHud();
        }
        break;
      }

      case 'OLLIE':
        this.updateOllie(dt);
        break;

      case 'TRANSITION_CHAUNCEY': {
        this.phaseTimer -= dt;
        this.mounds[0].rumble = Math.max(this.mounds[0].rumble, 1.0);
        if (Math.random() < 0.35) {
          this.spawnDirtParticles(this.mounds[0].x + (Math.random() - 0.5) * 170, this.mounds[0].y, 2);
        }
        if (this.phaseTimer <= 0) {
          this.phase = 'CHAUNCEY';
          this.chauncey.active = true;
          this.chauncey.action = 'emerge';
          this.chauncey.timer = 0.85;
          gameAudio.setMusicMode('intense');
          gameAudio.playBossRumble();
          this.shakeMag = 11;
          this.spawnDirtParticles(this.chauncey.x, this.chauncey.baseY, 24);
          // Spawn secret Horace Radish if Ollie was spared!
          if (this.secretOllieSpared && DIFFICULTY_CONFIGS[this.difficulty].radishHp > 0) {
            this.radish.active = true;
            this.radish.action = 'emerge';
            this.radish.timer = 0.7;
            this.radish.x = 220;
            this.radish.facing = 1;
            this.showBanner('СЕКРЕТНЫЙ БОСС!', 'Редиска Хорас явился!', 1.5);
          }
          this.emitHud();
        }
        break;
      }

      case 'CHAUNCEY':
        this.updateChauncey(dt);
        if (this.radish.active) this.updateRadish(dt);
        break;

      case 'KNOCKOUT': {
        this.phaseTimer -= dt;
        // Dramatic explosions on dying final boss
        if (this.chauncey.active) {
          this.chauncey.animTime += dt;
          this.chauncey.explosionTimer -= dt;
          if (this.chauncey.explosionTimer <= 0) {
            this.chauncey.explosionTimer = 0.14;
            this.spawnExplosion(
              this.chauncey.x + (Math.random() - 0.5) * 200,
              this.chauncey.y - 180 + (Math.random() - 0.5) * 220,
              1.1
            );
            gameAudio.playExplosion(0.5);
          }
          this.chauncey.emergeProgress = Math.max(0.25, this.chauncey.emergeProgress - dt * 0.25);
        } else if (this.ollie.active) {
          this.ollie.animTime += dt;
          this.ollie.emergeProgress = Math.max(0.2, this.ollie.emergeProgress - dt * 0.3);
          if (Math.random() < 0.25) {
            this.spawnExplosion(this.ollie.x + (Math.random() - 0.5) * 140, this.ollie.y - 100 + (Math.random() - 0.5) * 100, 0.9);
          }
        }
        if (this.phaseTimer <= 0.85) {
          this.irisTarget = 0;
        }
        if (this.phaseTimer <= 0 && !this.finished) {
          this.finishVictory();
        }
        break;
      }
    }
  }

  // ==================== SAL SPUDDER ====================
  private updateSal(dt: number) {
    const s = this.sal;
    const cfg = DIFFICULTY_CONFIGS[this.difficulty];
    s.animTime += dt;
    s.squashX += (1 - s.squashX) * Math.min(1, dt * 10);
    s.squashY += (1 - s.squashY) * Math.min(1, dt * 10);
    s.mouthOpen = Math.max(0, s.mouthOpen - dt * 3.5);
    this.mounds[1].openAmount = s.emergeProgress;

    // Contact damage with player
    if (s.action !== 'die' && s.emergeProgress > 0.45) {
      this.checkPlayerContactBox(this.getSalHitbox(), 'sal');
    }

    switch (s.action) {
      case 'emerge': {
        s.timer -= dt;
        s.emergeProgress = Math.min(1, 1 - s.timer / 0.65);
        if (s.timer <= 0) {
          s.emergeProgress = 1;
          s.squashX = 1.22;
          s.squashY = 0.8;
          s.action = 'idle';
          s.timer = 0.7;
        }
        break;
      }
      case 'idle': {
        s.timer -= dt;
        if (s.timer <= 0) {
          s.action = 'windup';
          s.timer = 0.48;
          s.spitCount = 0;
          s.squashX = 1.18;
          s.squashY = 0.82;
        }
        break;
      }
      case 'windup': {
        s.timer -= dt;
        s.squashX = 1.15 + Math.sin(s.animTime * 22) * 0.05;
        s.squashY = 0.86 - Math.sin(s.animTime * 22) * 0.04;
        if (s.timer <= 0) {
          s.action = 'spit';
          s.subTimer = 0.05;
        }
        break;
      }
      case 'spit': {
        s.subTimer -= dt;
        if (s.subTimer <= 0) {
          const isWorm = s.spitCount === 3;
          const speed = cfg.salSpitSpeedBase + s.volleyCount * cfg.salSpitSpeedStep * 0.4 + s.spitCount * 22;
          s.mouthOpen = 1;
          s.squashX = 0.8;
          s.squashY = 1.22;
          gameAudio.playSalSpit();
          this.shakeMag = Math.max(this.shakeMag, 3.5);

          if (isWorm) {
            // Iconic PARRYABLE pink worm!
            this.enemyProjectiles.push({
              id: this.nextId++,
              kind: 'pink_worm',
              x: s.x - 102,
              y: GROUND_Y - 56,
              vx: -speed * 0.94,
              vy: 0,
              radius: 26,
              angle: 0,
              spin: 0,
              hp: 1,
              maxHp: 1,
              parryable: true,
              destructible: false,
              hitFlash: 0,
              age: 0,
              homing: false,
              beamPhase: 0,
            });
          } else {
            this.enemyProjectiles.push({
              id: this.nextId++,
              kind: 'dirt_ball',
              x: s.x - 100,
              y: GROUND_Y - 28,
              vx: -speed,
              vy: 0,
              radius: 25,
              angle: 0,
              spin: -9,
              hp: 1,
              maxHp: 1,
              parryable: false,
              destructible: false,
              hitFlash: 0,
              age: 0,
              homing: false,
              beamPhase: 0,
            });
          }
          this.spawnDirtParticles(s.x - 100, GROUND_Y - 28, 6);

          s.spitCount++;
          if (s.spitCount >= 4) {
            s.volleyCount++;
            s.action = 'recover';
            const hpRatio = s.hp / s.maxHp;
            s.timer = Math.max(0.65, cfg.salVolleyDelay * (0.72 + hpRatio * 0.28));
          } else {
            const hpRatio = s.hp / s.maxHp;
            s.subTimer = Math.max(0.36, 0.56 - (1 - hpRatio) * 0.14);
          }
        }
        break;
      }
      case 'recover': {
        s.timer -= dt;
        if (s.timer <= 0) {
          s.action = 'windup';
          s.timer = 0.44;
          s.spitCount = 0;
        }
        break;
      }
      case 'die': {
        s.timer -= dt;
        s.emergeProgress = Math.max(0, s.timer / 1.15);
        this.mounds[1].rumble = 1;
        if (Math.random() < 0.35) {
          this.spawnDirtParticles(s.x + (Math.random() - 0.5) * 140, s.baseY - 40, 2);
        }
        if (s.timer <= 0) {
          s.active = false;
          this.mounds[1].openAmount = 0;
          this.phase = 'TRANSITION_OLLIE';
          this.phaseTimer = 1.05;
          this.enemyProjectiles = this.enemyProjectiles.filter(pr => pr.kind !== 'dirt_ball');
          this.emitHud();
        }
        break;
      }
    }
  }

  // ==================== OLLIE BULB ====================
  private updateOllie(dt: number) {
    const o = this.ollie;
    const cfg = DIFFICULTY_CONFIGS[this.difficulty];
    o.animTime += dt;
    o.squashX += (1 - o.squashX) * Math.min(1, dt * 10);
    o.squashY += (1 - o.squashY) * Math.min(1, dt * 10);
    this.mounds[2].openAmount = o.emergeProgress;

    if (o.action !== 'die' && o.action !== 'pacifist_exit' && o.emergeProgress > 0.5) {
      this.checkPlayerContactBox(this.getOllieHitbox(), 'ollie');
    }

    switch (o.action) {
      case 'emerge': {
        o.timer -= dt;
        o.emergeProgress = Math.min(1, 1 - o.timer / 0.65);
        if (o.timer <= 0) {
          o.emergeProgress = 1;
          o.squashX = 1.2;
          o.squashY = 0.82;
          o.action = 'happy_wait';
          o.timer = 3.8; // Authentic Cuphead wait for secret Pacifist Radish!
        }
        break;
      }
      case 'happy_wait': {
        o.timer -= dt;
        // Player attacked Ollie? Burst into tears!
        if (o.damagedDuringWait) {
          o.action = 'sad_transition';
          o.timer = 0.5;
          o.squashX = 0.82;
          o.squashY = 1.2;
          gameAudio.playOllieCry();
        } else if (o.timer <= 0) {
          // SECRET TRIGGER: Ollie was spared!
          if (cfg.hasChauncey) {
            o.secretTriggered = true;
            this.secretOllieSpared = true;
            o.action = 'pacifist_exit';
            o.timer = 1.0;
            this.bossDamageDealtTotal += o.maxHp; // Credit full phase progress
            this.showBanner('ОЛЛИ СПАСЁН!', 'Секрет активирован', 1.4);
            gameAudio.playBell(true);
          } else {
            // Simple mode still cries so player beats him
            o.action = 'sad_transition';
            o.timer = 0.5;
            gameAudio.playOllieCry();
          }
        }
        break;
      }
      case 'sad_transition': {
        o.timer -= dt;
        o.streamStrength = Math.min(1, 1 - o.timer / 0.5);
        if (o.timer <= 0) {
          o.action = 'crying';
          o.streamStrength = 1;
          o.tearTimer = 0.25;
        }
        break;
      }
      case 'crying': {
        o.streamStrength = 1;
        o.snotSize = 14 + Math.abs(Math.sin(o.animTime * 4.5)) * 18;
        o.tearTimer -= dt;
        const hpRatio = o.hp / o.maxHp;
        if (o.tearTimer <= 0) {
          o.tearTimer = cfg.ollieTearInterval * (0.76 + hpRatio * 0.24);
          // Drop tear on left or right side (away from Ollie's direct crown so dodging feels fair)
          const side = Math.random() < 0.5 ? -1 : 1;
          const tx = side === -1
            ? ARENA_LEFT + 35 + Math.random() * 440
            : o.x + 115 + Math.random() * (ARENA_RIGHT - o.x - 145);
          const isPink = Math.random() < cfg.olliePinkChance;
          this.enemyProjectiles.push({
            id: this.nextId++,
            kind: isPink ? 'pink_tear' : 'tear',
            x: tx,
            y: -30,
            vx: 0,
            vy: cfg.ollieTearSpeed * (0.94 + Math.random() * 0.16),
            radius: isPink ? 20 : 16,
            angle: 0,
            spin: 0,
            hp: 1,
            maxHp: 1,
            parryable: isPink,
            destructible: false,
            hitFlash: 0,
            age: 0,
            homing: false,
            beamPhase: 0,
          });
        }
        // Splash particles at bottom of side tear streams
        if (Math.random() < 0.45) {
          const s = Math.random() < 0.5 ? -1 : 1;
          this.spawnParticle({
            x: o.x + s * (280 + Math.random() * 320),
            y: GROUND_Y - 4,
            vx: s * (30 + Math.random() * 80),
            vy: -120 - Math.random() * 140,
            size: 7 + Math.random() * 6,
            sizeEnd: 2,
            life: 0.35,
            color: '#93dbff',
            gravity: 650,
            kind: 'tear',
          });
        }
        break;
      }
      case 'pacifist_exit': {
        o.timer -= dt;
        o.emergeProgress = Math.max(0, o.timer / 1.0);
        if (o.timer <= 0) {
          o.active = false;
          this.mounds[2].openAmount = 0;
          this.phase = 'TRANSITION_CHAUNCEY';
          this.phaseTimer = 1.2;
          this.emitHud();
        }
        break;
      }
      case 'die': {
        o.timer -= dt;
        o.streamStrength = Math.max(0, o.timer / 0.8);
        o.emergeProgress = Math.max(0, o.timer / 1.15);
        this.mounds[2].rumble = 0.8;
        if (o.timer <= 0) {
          o.active = false;
          this.mounds[2].openAmount = 0;
          this.enemyProjectiles = this.enemyProjectiles.filter(pr => pr.kind !== 'tear' && pr.kind !== 'pink_tear');
          if (!cfg.hasChauncey) {
            this.triggerKnockout('ollie');
          } else {
            this.phase = 'TRANSITION_CHAUNCEY';
            this.phaseTimer = 1.25;
            this.emitHud();
          }
        }
        break;
      }
    }
  }

  // ==================== CHAUNCEY CHANTENAY ====================
  private updateChauncey(dt: number) {
    const c = this.chauncey;
    const cfg = DIFFICULTY_CONFIGS[this.difficulty];
    c.animTime += dt;
    c.handPhase += dt * 3.8;
    this.mounds[0].openAmount = c.emergeProgress;

    // Gentle hypnotic eye tracking player
    const desiredAngle = Math.atan2(this.player.y - 50 - (c.y - 255), this.player.x - c.x);
    c.eyeAngle = desiredAngle;

    switch (c.action) {
      case 'emerge': {
        c.timer -= dt;
        c.emergeProgress = Math.min(1, 1 - c.timer / 0.85);
        c.thirdEyeOpen = 0;
        if (c.timer <= 0) {
          c.emergeProgress = 1;
          c.action = 'carrots';
          c.timer = 1.0;
          c.subTimer = 0.45;
          c.shotsFired = 0;
        }
        break;
      }
      case 'idle': {
        c.timer -= dt;
        c.thirdEyeOpen = Math.max(0, c.thirdEyeOpen - dt * 3);
        if (c.timer <= 0) {
          if (c.cycleCount % 2 === 0) {
            c.action = 'carrots';
            c.subTimer = 0.35;
            c.shotsFired = 0;
          } else {
            c.action = 'beam_charge';
            c.timer = 0.95;
            c.shotsFired = 0;
            gameAudio.playBeamCharge();
          }
          c.cycleCount++;
        }
        break;
      }
      case 'carrots': {
        c.thirdEyeOpen = Math.max(0, c.thirdEyeOpen - dt * 3);
        c.subTimer -= dt;
        if (c.subTimer <= 0 && c.shotsFired < cfg.chaunceyCarrotCount) {
          const spawnX = 120 + Math.random() * (VIRTUAL_W - 240);
          this.enemyProjectiles.push({
            id: this.nextId++,
            kind: 'homing_carrot',
            x: spawnX,
            y: -45,
            vx: 0,
            vy: cfg.chaunceyCarrotSpeed,
            radius: 26,
            angle: Math.PI / 2,
            spin: 0,
            hp: cfg.chaunceyCarrotHp,
            maxHp: cfg.chaunceyCarrotHp,
            parryable: false,
            destructible: true,
            hitFlash: 0,
            age: 0,
            homing: true,
            beamPhase: 0,
          });
          c.shotsFired++;
          c.subTimer = this.difficulty === 'expert' ? 0.65 : 0.85;
        }
        // Wait until all carrots launched + brief breath
        if (c.shotsFired >= cfg.chaunceyCarrotCount && c.subTimer <= -1.25) {
          c.action = 'idle';
          c.timer = 0.45;
        }
        break;
      }
      case 'beam_charge': {
        c.timer -= dt;
        c.thirdEyeOpen = Math.min(1, 1 - c.timer / 0.95);
        c.targetX = this.player.x;
        c.targetY = this.player.y - 44;
        if (c.timer <= 0) {
          c.thirdEyeOpen = 1;
          c.action = 'beam_fire';
          c.subTimer = 0.08;
          c.shotsFired = 0;
        }
        break;
      }
      case 'beam_fire': {
        c.subTimer -= dt;
        c.thirdEyeOpen = 1;
        if (c.subTimer <= 0 && c.shotsFired < cfg.chaunceyBeamCount) {
          const eyeX = c.x;
          const eyeY = c.y - 318;
          const tx = this.player.x;
          const ty = this.player.y - 44;
          const a = Math.atan2(ty - eyeY, tx - eyeX);
          const spd = cfg.chaunceyBeamSpeed;

          // Fire triple concentric ring wave (signature Cuphead visual!)
          for (let r = 0; r < 3; r++) {
            this.enemyProjectiles.push({
              id: this.nextId++,
              kind: 'psychic_beam',
              x: eyeX - Math.cos(a) * r * 26,
              y: eyeY - Math.sin(a) * r * 26,
              vx: Math.cos(a) * spd,
              vy: Math.sin(a) * spd,
              radius: 22 - r * 3,
              angle: a,
              spin: 0,
              hp: 1,
              maxHp: 1,
              parryable: false,
              destructible: false,
              hitFlash: 0,
              age: r * 0.08,
              homing: false,
              beamPhase: r,
            });
          }
          gameAudio.playBeamFire();
          this.shakeMag = Math.max(this.shakeMag, 4.5);
          this.spawnRing(eyeX, eyeY, 16, 72, '#ff7ee6', 0.28);
          c.shotsFired++;
          c.subTimer = this.difficulty === 'expert' ? 0.62 : 0.82;
        }
        if (c.shotsFired >= cfg.chaunceyBeamCount && c.subTimer <= -0.75) {
          c.action = 'idle';
          c.timer = 0.7;
        }
        break;
      }
      case 'die':
        break;
    }
  }

  // ==================== SECRET: HORACE RADISH ====================
  private updateRadish(dt: number) {
    const r = this.radish;
    r.animTime += dt;
    switch (r.action) {
      case 'emerge': {
        r.timer -= dt;
        r.emergeProgress = Math.min(1, 1 - r.timer / 0.7);
        if (r.timer <= 0) {
          r.action = 'spin';
          r.facing = this.player.x > r.x ? 1 : -1;
          r.vx = r.facing * 320;
        }
        break;
      }
      case 'spin': {
        const targetDir = this.player.x > r.x + 20 ? 1 : this.player.x < r.x - 20 ? -1 : r.facing;
        const accel = 460;
        r.vx += targetDir * accel * dt;
        const maxSpd = this.difficulty === 'expert' ? 400 : 330;
        r.vx = Math.max(-maxSpd, Math.min(maxSpd, r.vx));
        r.x += r.vx * dt;
        r.facing = r.vx >= 0 ? 1 : -1;
        if (r.x < ARENA_LEFT + 35) { r.x = ARENA_LEFT + 35; r.vx = Math.abs(r.vx); }
        if (r.x > ARENA_RIGHT - 35) { r.x = ARENA_RIGHT - 35; r.vx = -Math.abs(r.vx); }
        this.checkPlayerContactBox({ x1: r.x - 28, y1: r.y - 68, x2: r.x + 28, y2: r.y }, 'radish');
        break;
      }
      case 'die': {
        r.timer -= dt;
        if (r.timer <= 0) r.active = false;
        break;
      }
    }
  }

  // ==================== BULLETS & COLLISIONS ====================
  private updatePlayerBullets(dt: number) {
    for (let i = this.playerBullets.length - 1; i >= 0; i--) {
      const b = this.playerBullets[i];
      b.life += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (b.life >= b.maxLife || b.x < -60 || b.x > VIRTUAL_W + 60 || b.y < -80 || b.y > VIRTUAL_H + 60) {
        if (b.kind === 'spread') {
          this.spawnParticle({
            x: b.x, y: b.y, vx: 0, vy: 0,
            size: 11, sizeEnd: 2, life: 0.11,
            color: '#ff9068', gravity: 0, kind: 'spark',
          });
        }
        this.playerBullets.splice(i, 1);
        continue;
      }

      let removed = false;

      // Hit destructible enemy projectiles (Homing Carrots!)
      for (let j = this.enemyProjectiles.length - 1; j >= 0; j--) {
        const pr = this.enemyProjectiles[j];
        if (!pr.destructible) continue;
        const dx = b.x - pr.x;
        const dy = b.y - pr.y;
        const dist = b.radius + pr.radius + 8;
        if (dx * dx + dy * dy <= dist * dist) {
          pr.hp -= b.damage;
          pr.hitFlash = 1;
          this.player.superMeter = Math.min(500, this.player.superMeter + b.damage * 1.15);
          this.spawnSpark(b.x, b.y, '#ffe696');
          if (pr.hp <= 0) {
            this.spawnExplosion(pr.x, pr.y, 0.72);
            gameAudio.playExplosion(0.32);
            this.enemyProjectiles.splice(j, 1);
          }
          if (b.pierce <= 0) {
            this.playerBullets.splice(i, 1);
            removed = true;
            break;
          } else {
            b.pierce--;
          }
        }
      }
      if (removed) continue;

      // Hit Sal Spudder
      if (this.sal.active && this.sal.action !== 'die' && !b.hitIds.has('sal')) {
        if (this.circleInBox(b.x, b.y, b.radius, this.getSalHitbox())) {
          b.hitIds.add('sal');
          this.damageSal(b.damage, b.kind !== 'ex_blast' && b.kind !== 'ex_spread');
          this.spawnSpark(b.x, b.y, b.kind === 'spread' ? '#ff9982' : '#d6f7ff');
          if (b.pierce <= 0) { this.playerBullets.splice(i, 1); continue; }
          b.pierce--;
        }
      }

      // Hit Ollie Bulb
      if (this.ollie.active && this.ollie.action !== 'die' && this.ollie.action !== 'pacifist_exit' && !b.hitIds.has('ollie')) {
        if (this.circleInBox(b.x, b.y, b.radius, this.getOllieHitbox())) {
          b.hitIds.add('ollie');
          this.damageOllie(b.damage, b.kind !== 'ex_blast' && b.kind !== 'ex_spread');
          this.spawnSpark(b.x, b.y, b.kind === 'spread' ? '#ff9982' : '#d6f7ff');
          if (b.pierce <= 0) { this.playerBullets.splice(i, 1); continue; }
          b.pierce--;
        }
      }

      // Hit Chauncey Chantenay
      if (this.chauncey.active && this.chauncey.action !== 'die' && !b.hitIds.has('chauncey')) {
        if (this.circleInBox(b.x, b.y, b.radius, this.getChaunceyHitbox())) {
          b.hitIds.add('chauncey');
          this.damageChauncey(b.damage, b.kind !== 'ex_blast' && b.kind !== 'ex_spread');
          this.spawnSpark(b.x, b.y, b.kind === 'spread' ? '#ff9982' : '#d6f7ff');
          if (b.pierce <= 0) { this.playerBullets.splice(i, 1); continue; }
          b.pierce--;
        }
      }

      // Hit Secret Horace Radish
      if (this.radish.active && this.radish.action !== 'die' && !b.hitIds.has('radish')) {
        const rbox = { x1: this.radish.x - 32, y1: this.radish.y - 72, x2: this.radish.x + 32, y2: this.radish.y };
        if (this.circleInBox(b.x, b.y, b.radius, rbox)) {
          b.hitIds.add('radish');
          this.damageRadish(b.damage, b.kind !== 'ex_blast' && b.kind !== 'ex_spread');
          this.spawnSpark(b.x, b.y, '#ff9cd6');
          if (b.pierce <= 0) { this.playerBullets.splice(i, 1); continue; }
          b.pierce--;
        }
      }
    }
  }

  private updateEnemyProjectiles(dt: number) {
    const p = this.player;
    const pCenterX = p.x;
    const pCenterY = p.y - p.h * 0.5;
    const pRadius = p.ducking ? 18 : 22;

    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const pr = this.enemyProjectiles[i];
      pr.age += dt;
      pr.hitFlash = Math.max(0, pr.hitFlash - dt * 10);

      if (pr.homing) {
        // Gentle homing steering toward Cuphead!
        const desiredAngle = Math.atan2(pCenterY - pr.y, pCenterX - pr.x);
        let diff = desiredAngle - pr.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        pr.angle += Math.max(-2.1 * dt, Math.min(2.1 * dt, diff));
        const spd = Math.hypot(pr.vx, pr.vy);
        pr.vx = Math.cos(pr.angle) * spd;
        pr.vy = Math.sin(pr.angle) * spd;
      }

      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.angle += pr.spin * dt;

      // Ground splash for tears
      if ((pr.kind === 'tear' || pr.kind === 'pink_tear') && pr.y >= GROUND_Y - 6) {
        for (let k = 0; k < 4; k++) {
          this.spawnParticle({
            x: pr.x, y: GROUND_Y - 4,
            vx: (Math.random() - 0.5) * 160,
            vy: -90 - Math.random() * 110,
            size: 6, sizeEnd: 1, life: 0.25,
            color: pr.parryable ? '#ff9ee0' : '#85d6ff',
            gravity: 650, kind: 'tear',
          });
        }
        this.enemyProjectiles.splice(i, 1);
        continue;
      }

      // Offscreen cleanup
      if (pr.x < -140 || pr.x > VIRTUAL_W + 140 || pr.y > VIRTUAL_H + 120 || pr.y < -220) {
        this.enemyProjectiles.splice(i, 1);
        continue;
      }

      // PARRY CHECK! (generous satisfying Cuphead radius)
      if (pr.parryable && p.parryWindow > 0 && !p.grounded) {
        const dx = pCenterX - pr.x;
        const dy = pCenterY - pr.y;
        const parryDist = pRadius + pr.radius + 32;
        if (dx * dx + dy * dy <= parryDist * parryDist) {
          this.executeParry(pr.x, pr.y);
          this.enemyProjectiles.splice(i, 1);
          continue;
        }
      }

      // Damage player check (ignore during Dash invulnerability or invulnTimer)
      if (p.dashTimer <= 0 && p.invulnTimer <= 0 && p.superBeamTimer <= 0 && !this.finished && this.phase !== 'KNOCKOUT') {
        const dx = pCenterX - pr.x;
        const dy = pCenterY - pr.y;
        const hitDist = pRadius + pr.radius - 7;
        if (dx * dx + dy * dy <= hitDist * hitDist) {
          const killer: ActiveBossId =
            pr.kind === 'dirt_ball' || pr.kind === 'pink_worm'
              ? 'sal'
              : pr.kind === 'tear' || pr.kind === 'pink_tear'
                ? 'ollie'
                : 'chauncey';
          this.hurtPlayer(killer);
          if (pr.kind !== 'psychic_beam') {
            this.enemyProjectiles.splice(i, 1);
          }
        }
      }
    }
  }

  private executeParry(x: number, y: number) {
    const p = this.player;
    p.vy = -760;
    p.airDashUsed = false;
    p.parryWindow = 0;
    p.parryCooldown = 0.08;
    p.parryFlash = 0.22;
    p.invulnTimer = Math.max(p.invulnTimer, 0.22);
    p.squashX = 0.72;
    p.squashY = 1.32;
    p.superMeter = Math.min(500, p.superMeter + 100);
    p.parriesCount++;
    this.hitstop = 0.085;
    this.flashAlpha = 0.25;
    this.flashColor = '#ff9ee0';
    this.shakeMag = Math.max(this.shakeMag, 6);
    gameAudio.playParry();

    this.spawnRing(x, y, 16, 105, '#ff4ec3', 0.32);
    for (let k = 0; k < 10; k++) {
      const a = (Math.PI * 2 * k) / 10;
      this.spawnParticle({
        x, y,
        vx: Math.cos(a) * (160 + Math.random() * 140),
        vy: Math.sin(a) * (160 + Math.random() * 140),
        size: 12, sizeEnd: 0, life: 0.32,
        color: k % 2 === 0 ? '#ffffff' : '#ff6ed1',
        gravity: 0, kind: 'star',
      });
    }
    this.emitHud();
  }

  private damageSal(amount: number, buildMeter: boolean) {
    if (this.sal.action === 'die') return;
    const prev = this.sal.hp;
    this.sal.hp = Math.max(0, this.sal.hp - amount);
    this.bossDamageDealtTotal += prev - this.sal.hp;
    this.sal.hitFlash = 1;
    if (buildMeter) this.player.superMeter = Math.min(500, this.player.superMeter + amount * 1.05);
    if (this.sal.hp <= 0) {
      this.sal.action = 'die';
      this.sal.timer = 1.15;
      this.hitstop = 0.08;
      this.shakeMag = 12;
      gameAudio.playExplosion(0.75);
      this.spawnExplosion(this.sal.x, this.sal.baseY - 120, 1.3);
      this.emitHud();
    }
  }

  private damageOllie(amount: number, buildMeter: boolean) {
    if (this.ollie.action === 'die' || this.ollie.action === 'pacifist_exit') return;
    if (this.ollie.action === 'happy_wait') {
      this.ollie.damagedDuringWait = true;
    }
    const prev = this.ollie.hp;
    this.ollie.hp = Math.max(0, this.ollie.hp - amount);
    this.bossDamageDealtTotal += prev - this.ollie.hp;
    this.ollie.hitFlash = 1;
    if (buildMeter) this.player.superMeter = Math.min(500, this.player.superMeter + amount * 1.05);
    if (this.ollie.hp <= 0) {
      this.ollie.action = 'die';
      this.ollie.timer = 1.15;
      this.hitstop = 0.08;
      this.shakeMag = 12;
      gameAudio.playExplosion(0.75);
      this.spawnExplosion(this.ollie.x, this.ollie.baseY - 120, 1.35);
      this.emitHud();
    }
  }

  private damageChauncey(amount: number, buildMeter: boolean) {
    if (this.chauncey.action === 'die') return;
    const prev = this.chauncey.hp;
    this.chauncey.hp = Math.max(0, this.chauncey.hp - amount);
    this.bossDamageDealtTotal += prev - this.chauncey.hp;
    this.chauncey.hitFlash = 1;
    if (buildMeter) this.player.superMeter = Math.min(500, this.player.superMeter + amount * 1.05);
    if (this.chauncey.hp <= 0) {
      this.triggerKnockout('chauncey');
    }
  }

  private damageRadish(amount: number, buildMeter: boolean) {
    if (this.radish.action === 'die') return;
    this.radish.hp = Math.max(0, this.radish.hp - amount);
    this.radish.hitFlash = 1;
    if (buildMeter) this.player.superMeter = Math.min(500, this.player.superMeter + amount * 0.9);
    if (this.radish.hp <= 0) {
      this.radish.action = 'die';
      this.radish.timer = 0.25;
      this.secretRadishBeaten = true;
      this.spawnExplosion(this.radish.x, this.radish.y - 38, 1.05);
      gameAudio.playExplosion(0.65);
    }
  }

  private triggerKnockout(boss: 'ollie' | 'chauncey') {
    this.phase = 'KNOCKOUT';
    this.phaseTimer = 2.65;
    if (boss === 'chauncey') {
      this.chauncey.action = 'die';
      this.chauncey.explosionTimer = 0.05;
    } else {
      this.ollie.action = 'die';
    }
    this.radish.active = false;
    this.enemyProjectiles = [];
    this.playerBullets = [];
    this.hitstop = 0.16;
    this.flashAlpha = 0.55;
    this.flashColor = '#fff9de';
    this.shakeMag = 18;
    this.showBanner('НОКАУТ!', null, 2.4);
    gameAudio.playKnockout();
    gameAudio.setMusicMode('none');
    this.emitHud();
  }

  private hurtPlayer(killer: ActiveBossId) {
    const p = this.player;
    if (p.invulnTimer > 0 || p.dashTimer > 0 || this.finished || this.playerDead) return;
    p.hp -= 1;
    p.invulnTimer = 1.65;
    p.hurtTimer = 0.28;
    p.vy = -420;
    p.grounded = false;
    p.squashX = 1.3;
    p.squashY = 0.72;
    this.hitstop = 0.09;
    this.flashAlpha = 0.38;
    this.flashColor = '#ff5a52';
    this.shakeMag = 12;
    this.emitHud();

    if (p.hp <= 0) {
      this.playerDead = true;
      this.deathTimer = 1.45;
      this.killedBy = killer;
      gameAudio.setShooting(false, p.weapon);
      gameAudio.setMusicMode('none');
      gameAudio.playPlayerDeath();
      const progress = Math.max(0.04, Math.min(0.96, this.bossDamageDealtTotal / Math.max(1, this.totalMaxHp)));
      const q = BOSS_QUOTES[killer];
      this.pendingGameOver = {
        victory: false,
        difficulty: this.difficulty,
        elapsed: this.elapsed,
        hpRemaining: 0,
        maxHp: p.maxHp,
        parries: p.parriesCount,
        exUsed: p.exCardsUsed,
        secretRadishBeaten: this.secretRadishBeaten,
        secretOllieSpared: this.secretOllieSpared,
        grade: 'D',
        score: Math.round(progress * 100),
        killedBy: killer,
        progressFraction: progress,
        bossQuote: q.quote,
        bossTitle: q.title,
        isNewBest: false,
      };
      this.spawnRing(p.x, p.y - 44, 14, 96, '#ffffff', 0.45);
      return;
    }

    gameAudio.playPlayerHit();
  }

  private finishVictory() {
    this.finished = true;
    const { grade, score } = this.computeGrade();
    this.callbacks.onVictory({
      victory: true,
      difficulty: this.difficulty,
      elapsed: this.elapsed,
      hpRemaining: this.player.hp,
      maxHp: this.player.maxHp,
      parries: this.player.parriesCount,
      exUsed: this.player.exCardsUsed,
      secretRadishBeaten: this.secretRadishBeaten,
      secretOllieSpared: this.secretOllieSpared,
      grade,
      score,
      killedBy: null,
      progressFraction: 1,
      bossQuote: '',
      bossTitle: '',
      isNewBest: false,
    });
  }

  private computeGrade(): { grade: GradeLetter; score: number } {
    const timeBonus = this.elapsed <= 125 ? 3 : this.elapsed <= 165 ? 2 : 1;
    const hpBonus = Math.min(3, this.player.hp);
    const parryBonus = Math.min(3, this.player.parriesCount);
    const exBonus = Math.min(3, Math.floor(this.player.exCardsUsed / 2) + (this.player.exCardsUsed >= 1 ? 1 : 0));
    const total = timeBonus + hpBonus + parryBonus + exBonus; // max 12

    if (this.difficulty === 'simple') {
      if (total >= 11) return { grade: 'B+', score: total * 100 };
      if (total >= 9) return { grade: 'B', score: total * 100 };
      if (total >= 7) return { grade: 'B-', score: total * 100 };
      return { grade: 'C+', score: total * 100 };
    }

    if (this.difficulty === 'expert' && this.elapsed <= 130 && hpBonus === 3 && parryBonus === 3 && this.player.exCardsUsed >= 6) {
      return { grade: 'S', score: 1500 };
    }
    if (total >= 12) return { grade: 'A+', score: 1200 + (this.difficulty === 'expert' ? 200 : 0) };
    if (total >= 11) return { grade: 'A', score: 1100 };
    if (total >= 10) return { grade: 'A-', score: 1000 };
    if (total >= 8) return { grade: 'B+', score: 850 };
    if (total >= 7) return { grade: 'B', score: 750 };
    if (total >= 6) return { grade: 'B-', score: 650 };
    if (total >= 5) return { grade: 'C+', score: 550 };
    return { grade: 'C', score: 450 };
  }

  // ==================== HITBOX HELPERS ====================
  public getSalHitbox() {
    const h = 235 * this.sal.emergeProgress;
    return {
      x1: this.sal.x - 86,
      y1: this.sal.baseY - h,
      x2: this.sal.x + 88,
      y2: this.sal.baseY,
    };
  }

  public getOllieHitbox() {
    const h = 230 * this.ollie.emergeProgress;
    return {
      x1: this.ollie.x - 88,
      y1: this.ollie.baseY - h,
      x2: this.ollie.x + 88,
      y2: this.ollie.baseY,
    };
  }

  public getChaunceyHitbox() {
    const h = 390 * this.chauncey.emergeProgress;
    return {
      x1: this.chauncey.x - 102,
      y1: this.chauncey.baseY - h,
      x2: this.chauncey.x + 102,
      y2: this.chauncey.baseY - 40,
    };
  }

  private circleInBox(cx: number, cy: number, r: number, box: { x1: number; y1: number; x2: number; y2: number }) {
    const nx = Math.max(box.x1, Math.min(cx, box.x2));
    const ny = Math.max(box.y1, Math.min(cy, box.y2));
    const dx = cx - nx;
    const dy = cy - ny;
    return dx * dx + dy * dy <= r * r;
  }

  private checkPlayerContactBox(box: { x1: number; y1: number; x2: number; y2: number }, killer: ActiveBossId) {
    const p = this.player;
    if (p.dashTimer > 0 || p.invulnTimer > 0 || p.superBeamTimer > 0 || this.finished) return;
    const px1 = p.x - p.w * 0.42;
    const px2 = p.x + p.w * 0.42;
    const py1 = p.y - p.h + 10;
    const py2 = p.y;
    if (px2 > box.x1 + 14 && px1 < box.x2 - 14 && py2 > box.y1 + 20 && py1 < box.y2) {
      this.hurtPlayer(killer);
    }
  }

  // ==================== PARTICLES ====================
  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rotation += pt.vRot * dt;
    }
  }

  private spawnParticle(cfg: {
    x: number; y: number; vx: number; vy: number;
    size: number; sizeEnd: number; life: number;
    color: string; outline?: string; gravity: number; kind: Particle['kind'];
  }) {
    this.particles.push({
      ...cfg,
      maxLife: cfg.life,
      life: 0,
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 6,
    });
  }

  private spawnDustBurst(x: number, y: number, count: number, color: string) {
    for (let i = 0; i < count; i++) {
      this.spawnParticle({
        x: x + (Math.random() - 0.5) * 24,
        y: y - 4,
        vx: (Math.random() - 0.5) * 140,
        vy: -30 - Math.random() * 80,
        size: 11 + Math.random() * 6,
        sizeEnd: 2,
        life: 0.28 + Math.random() * 0.14,
        color,
        gravity: -20,
        kind: 'smoke',
      });
    }
  }

  private spawnDirtParticles(x: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      this.spawnParticle({
        x: x + (Math.random() - 0.5) * 40,
        y: y - 6,
        vx: (Math.random() - 0.5) * 300,
        vy: -160 - Math.random() * 280,
        size: 9 + Math.random() * 10,
        sizeEnd: 5,
        life: 0.45 + Math.random() * 0.35,
        color: Math.random() < 0.5 ? '#5d3b20' : '#85552f',
        outline: '#1b1410',
        gravity: 980,
        kind: 'dirt',
      });
    }
  }

  private spawnSpark(x: number, y: number, color: string) {
    for (let i = 0; i < 3; i++) {
      this.spawnParticle({
        x, y,
        vx: (Math.random() - 0.5) * 220,
        vy: (Math.random() - 0.5) * 220,
        size: 8 + Math.random() * 6,
        sizeEnd: 0,
        life: 0.16,
        color,
        gravity: 0,
        kind: 'spark',
      });
    }
  }

  private spawnRing(x: number, y: number, start: number, end: number, color: string, life: number) {
    this.particles.push({
      x, y, vx: 0, vy: 0,
      size: start, sizeEnd: end,
      life: 0, maxLife: life,
      color, gravity: 0, kind: 'ring',
      rotation: 0, vRot: 0,
    });
  }

  private spawnExplosion(x: number, y: number, scale: number) {
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * Math.PI * 2;
      const dist = Math.random() * 34 * scale;
      this.spawnParticle({
        x: x + Math.cos(a) * dist,
        y: y + Math.sin(a) * dist,
        vx: Math.cos(a) * 60,
        vy: Math.sin(a) * 60 - 30,
        size: (28 + Math.random() * 18) * scale,
        sizeEnd: 6,
        life: 0.38 + Math.random() * 0.18,
        color: i % 2 === 0 ? '#fff5d1' : '#ffb84a',
        outline: '#1b1410',
        gravity: -40,
        kind: 'explosion',
      });
    }
  }

  public emitHud() {
    let bossHpRatio = 0;
    let bossName = 'Корнеплодная банда';
    let phaseLabel = 'Фаза 1 из 3';

    if (this.sal.active || this.phase === 'INTRO') {
      bossHpRatio = this.sal.hp / Math.max(1, this.sal.maxHp);
      bossName = 'Картофель Сэл';
      phaseLabel = DIFFICULTY_CONFIGS[this.difficulty].hasChauncey ? 'Фаза 1 из 3' : 'Фаза 1 из 2';
    } else if (this.ollie.active || this.phase === 'TRANSITION_OLLIE') {
      bossHpRatio = this.ollie.hp / Math.max(1, this.ollie.maxHp);
      bossName = 'Луковица Олли';
      phaseLabel = DIFFICULTY_CONFIGS[this.difficulty].hasChauncey ? 'Фаза 2 из 3' : 'Фаза 2 из 2';
    } else if (this.chauncey.active || this.phase === 'TRANSITION_CHAUNCEY' || this.phase === 'KNOCKOUT') {
      bossHpRatio = this.chauncey.hp / Math.max(1, this.chauncey.maxHp);
      bossName = 'Морковь Чонси';
      phaseLabel = 'Фаза 3 из 3';
    }

    this.callbacks.onHudUpdate({
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      superMeter: this.player.superMeter,
      weapon: this.player.weapon,
      phase: this.phase,
      phaseLabel,
      elapsed: this.elapsed,
      parries: this.player.parriesCount,
      exUsed: this.player.exCardsUsed,
      bossHpRatio,
      bossName,
      showBossHp: this.settings.showBossHp,
      radishActive: this.radish.active && this.radish.action !== 'die',
      secretHint: this.ollie.active && this.ollie.action === 'happy_wait' && DIFFICULTY_CONFIGS[this.difficulty].hasChauncey,
      bannerText: this.bannerText,
      bannerSub: this.bannerSub,
    });
  }
}
