export const VIRTUAL_W = 1280;
export const VIRTUAL_H = 720;
export const GROUND_Y = 632;
export const BOSS_GROUND_Y = 614;
export const ARENA_LEFT = 54;
export const ARENA_RIGHT = 1226;

export const BG_GARDEN_URL = '/src/assets/images/botanic_bg_garden_1798585574133.jpg';
export const BG_TITLE_URL = '/src/assets/images/botanic_title_card_1798585576323.jpg';

export type Difficulty = 'simple' | 'regular' | 'expert';
export type WeaponType = 'peashooter' | 'spread';
export type AppScreen = 'TITLE' | 'PLAYING' | 'PAUSED' | 'GAME_OVER' | 'VICTORY';
export type BossPhase = 'INTRO' | 'SAL' | 'TRANSITION_OLLIE' | 'OLLIE' | 'TRANSITION_CHAUNCEY' | 'CHAUNCEY' | 'KNOCKOUT';
export type ActiveBossId = 'sal' | 'ollie' | 'chauncey' | 'radish';

export type GradeLetter = 'S' | 'A+' | 'A' | 'A-' | 'B+' | 'B' | 'B-' | 'C+' | 'C' | 'D';

export interface DifficultyConfig {
  id: Difficulty;
  label: string;
  shortDesc: string;
  salHp: number;
  ollieHp: number;
  chaunceyHp: number;
  radishHp: number;
  hasChauncey: boolean;
  salSpitSpeedBase: number;
  salSpitSpeedStep: number;
  salVolleyDelay: number;
  ollieTearInterval: number;
  ollieTearSpeed: number;
  olliePinkChance: number;
  chaunceyCarrotCount: number;
  chaunceyCarrotSpeed: number;
  chaunceyBeamSpeed: number;
  chaunceyBeamCount: number;
  chaunceyCarrotHp: number;
}

export const DIFFICULTY_CONFIGS: Record<Difficulty, DifficultyConfig> = {
  simple: {
    id: 'simple',
    label: 'Простой',
    shortDesc: '2 фазы · медленнее',
    salHp: 260,
    ollieHp: 300,
    chaunceyHp: 0,
    radishHp: 0,
    hasChauncey: false,
    salSpitSpeedBase: 390,
    salSpitSpeedStep: 35,
    salVolleyDelay: 1.55,
    ollieTearInterval: 0.72,
    ollieTearSpeed: 310,
    olliePinkChance: 0.25,
    chaunceyCarrotCount: 3,
    chaunceyCarrotSpeed: 190,
    chaunceyBeamSpeed: 540,
    chaunceyBeamCount: 2,
    chaunceyCarrotHp: 14,
  },
  regular: {
    id: 'regular',
    label: 'Норма',
    shortDesc: '3 фазы · оригинал',
    salHp: 360,
    ollieHp: 360,
    chaunceyHp: 485,
    radishHp: 185,
    hasChauncey: true,
    salSpitSpeedBase: 470,
    salSpitSpeedStep: 52,
    salVolleyDelay: 1.2,
    ollieTearInterval: 0.5,
    ollieTearSpeed: 390,
    olliePinkChance: 0.22,
    chaunceyCarrotCount: 4,
    chaunceyCarrotSpeed: 235,
    chaunceyBeamSpeed: 680,
    chaunceyBeamCount: 3,
    chaunceyCarrotHp: 18,
  },
  expert: {
    id: 'expert',
    label: 'Эксперт',
    shortDesc: '3 фазы · максимум',
    salHp: 440,
    ollieHp: 440,
    chaunceyHp: 610,
    radishHp: 240,
    hasChauncey: true,
    salSpitSpeedBase: 550,
    salSpitSpeedStep: 68,
    salVolleyDelay: 0.92,
    ollieTearInterval: 0.36,
    ollieTearSpeed: 465,
    olliePinkChance: 0.2,
    chaunceyCarrotCount: 5,
    chaunceyCarrotSpeed: 275,
    chaunceyBeamSpeed: 790,
    chaunceyBeamCount: 4,
    chaunceyCarrotHp: 20,
  },
};

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  grounded: boolean;
  ducking: boolean;
  locked: boolean;
  aimX: number;
  aimY: number;
  hp: number;
  maxHp: number;
  invulnTimer: number;
  hurtTimer: number;
  shootCooldown: number;
  weapon: WeaponType;
  dashTimer: number;
  dashCooldown: number;
  airDashUsed: boolean;
  dashDir: 1 | -1;
  parryWindow: number;
  parryCooldown: number;
  parryFlash: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  superMeter: number; // 0..500 (5 cards)
  exCardsUsed: number;
  parriesCount: number;
  superBeamTimer: number;
  exRecoilTimer: number;
  animTime: number;
  squashX: number;
  squashY: number;
  stepTimer: number;
  muzzleFlashTimer: number;
  muzzleAngle: number;
}

export interface PlayerBullet {
  id: number;
  kind: 'pea' | 'spread' | 'ex_blast' | 'ex_spread';
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  damage: number;
  radius: number;
  life: number;
  maxLife: number;
  pierce: number;
  hitIds: Set<string>;
}

export interface EnemyProjectile {
  id: number;
  kind: 'dirt_ball' | 'pink_worm' | 'tear' | 'pink_tear' | 'homing_carrot' | 'psychic_beam';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  spin: number;
  hp: number;
  maxHp: number;
  parryable: boolean;
  destructible: boolean;
  hitFlash: number;
  age: number;
  homing: boolean;
  beamPhase: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  sizeEnd: number;
  life: number;
  maxLife: number;
  color: string;
  outline?: string;
  gravity: number;
  kind: 'smoke' | 'spark' | 'dirt' | 'tear' | 'ring' | 'leaf' | 'explosion' | 'parry_ring' | 'star' | 'bubble';
  rotation: number;
  vRot: number;
}

export interface DirtMound {
  x: number;
  y: number;
  width: number;
  height: number;
  rumble: number;
  openAmount: number;
}

export type SalAction = 'emerge' | 'idle' | 'windup' | 'spit' | 'recover' | 'die';
export interface SalState {
  active: boolean;
  x: number;
  y: number;
  baseY: number;
  hp: number;
  maxHp: number;
  action: SalAction;
  timer: number;
  spitCount: number;
  volleyCount: number;
  subTimer: number;
  hitFlash: number;
  emergeProgress: number; // 0 = hidden, 1 = full
  squashX: number;
  squashY: number;
  mouthOpen: number;
  animTime: number;
}

export type OllieAction = 'emerge' | 'happy_wait' | 'sad_transition' | 'crying' | 'pacifist_exit' | 'die';
export interface OllieState {
  active: boolean;
  x: number;
  y: number;
  baseY: number;
  hp: number;
  maxHp: number;
  action: OllieAction;
  timer: number;
  tearTimer: number;
  hitFlash: number;
  emergeProgress: number;
  streamStrength: number; // 0..1 waterfall tear arcs
  squashX: number;
  squashY: number;
  animTime: number;
  damagedDuringWait: boolean;
  secretTriggered: boolean;
  snotSize: number;
}

export type ChaunceyAction = 'emerge' | 'idle' | 'carrots' | 'beam_charge' | 'beam_fire' | 'recover' | 'die';
export interface ChaunceyState {
  active: boolean;
  x: number;
  y: number;
  baseY: number;
  hp: number;
  maxHp: number;
  action: ChaunceyAction;
  timer: number;
  subTimer: number;
  shotsFired: number;
  hitFlash: number;
  emergeProgress: number;
  thirdEyeOpen: number; // 0..1
  eyeAngle: number;
  targetX: number;
  targetY: number;
  handPhase: number;
  animTime: number;
  explosionTimer: number;
  cycleCount: number;
}

export interface RadishState {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  facing: 1 | -1;
  emergeProgress: number;
  action: 'emerge' | 'spin' | 'turn' | 'die';
  timer: number;
  hitFlash: number;
  animTime: number;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  superMeter: number;
  weapon: WeaponType;
  phase: BossPhase;
  phaseLabel: string;
  elapsed: number;
  parries: number;
  exUsed: number;
  bossHpRatio: number;
  bossName: string;
  showBossHp: boolean;
  radishActive: boolean;
  secretHint: boolean;
  bannerText: string | null;
  bannerSub: string | null;
}

export interface FightResult {
  victory: boolean;
  difficulty: Difficulty;
  elapsed: number;
  hpRemaining: number;
  maxHp: number;
  parries: number;
  exUsed: number;
  secretRadishBeaten: boolean;
  secretOllieSpared: boolean;
  grade: GradeLetter;
  score: number;
  killedBy: ActiveBossId | null;
  progressFraction: number; // 0..1 for Cuphead track map!
  bossQuote: string;
  bossTitle: string;
  isNewBest: boolean;
}

export interface BestRecord {
  grade: GradeLetter;
  time: number;
  score: number;
}

export type RecordsMap = Partial<Record<Difficulty, BestRecord>>;

export const BOSS_QUOTES: Record<ActiveBossId, { title: string; quote: string }> = {
  sal: {
    title: 'Картофель Сэл',
    quote: '«Похоже, ты слишком хрупкий для этой грядки, крошка-чашка!»',
  },
  ollie: {
    title: 'Луковица Олли',
    quote: '«Ох, не доводи меня до слёз — потом сам не уплывёшь!»',
  },
  chauncey: {
    title: 'Морковь Чонси',
    quote: '«Мой третий глаз видит тебя насквозь! Встретимся в салате!»',
  },
  radish: {
    title: 'Редиска Хорас',
    quote: '«Не стоило обижать моих друзей — получи острый поворот!»',
  },
};

export interface GameSettings {
  muted: boolean;
  showBossHp: boolean;
  filmGrain: boolean;
}

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
  jumpJustPressed: boolean;
  shoot: boolean;
  dashJustPressed: boolean;
  lock: boolean;
  exJustPressed: boolean;
  weaponSwitchJustPressed: boolean;
}
