export type UnitClass =
  | 'fera'
  | 'mutante'
  | 'mistica'
  | 'forasteiro'
  | 'celestial';

export type Rarity =
  | 'comum'
  | 'raro'
  | 'epico'
  | 'lendaria'
  | 'mitica'
  | 'ancestral';

export type StatusEffectType =
  | 'veneno'
  | 'alcool'
  | 'fogo'
  | 'reflexo'
  | 'vulneravel'
  | 'escudo'
  | 'sangramento'
  | 'atordoado'
  | 'defesa'
  | 'cansado';

export type ModelArchetype =
  | 'gunslinger'
  | 'scorpion'
  | 'mole'
  | 'coyote'
  | 'barkeep'
  | 'grasshopper'
  | 'griffin'
  | 'dragon'
  | 'bear'
  | 'frog'
  | 'owl'
  | 'boar'
  | 'mantis'
  | 'ghost'
  | 'soul'
  | 'scarecrow'
  | 'werewolf'
  | 'phoenix'
  | 'seraph'
  | 'amber_golem'
  | 'krik_hopper'
  | 'velo_rogue'
  | 'tartan_turtle'
  | 'elder_mage';

export interface CardDef {
  id: string;
  name: string;
  unitClass: UnitClass;
  rarity: Rarity;
  arenaUnlock: number; // 1..10
  archetype: ModelArchetype;
  portraitUrl?: string;
  primaryColor: string;
  accentColor: string;
  baseHp: number;
  baseDmgMin: number;
  baseDmgMax: number;
  baseCritChance: number; // e.g. 0.16 (16%)
  speed: number; // initiative order
  basicDesc: string;
  specialName: string;
  specialDesc: string;
  passiveName?: string;
  passiveDesc?: string;
  specialKind:
    | 'poison_all'
    | 'alcohol_all'
    | 'fire_all'
    | 'reflect_all'
    | 'heal_all'
    | 'burrow_strike'
    | 'crit_poison_exec'
    | 'shield_all'
    | 'dragon_breath'
    | 'soul_drain_all'
    | 'thunder_charge'
    | 'celestial_smite'
    | 'orbela_eruption'
    | 'krik_leap'
    | 'velo_blade_dance'
    | 'tartan_shell_spin'
    | 'elder_meteors';
  isRanged: boolean;
  bonusVsPoisonCrit?: number; // extra crit chance vs poisoned targets
  bonusVsAlcoholFire?: number; // extra fire dmg multiplier vs alcohol targets
}

export interface OwnedCard {
  cardId: string;
  level: number; // 1..13
  copies: number;
}

export type ArenaTheme =
  | 'western'
  | 'forest'
  | 'haunted'
  | 'volcano'
  | 'tundra'
  | 'desert'
  | 'cavern'
  | 'sky'
  | 'celestial'
  | 'ancestral';

export interface ArenaDef {
  id: number; // 1..10
  name: string;
  theme: ArenaTheme;
  trophiesRequired: number; // 0, 500, 1000, ... 4500
  diamondReward: number;
  description: string;
  skyColor: string;
  fogColor: string;
  accentColor: string;
  groundPrimary: string;
  groundSecondary: string;
}

export type ChestTier = 'comum' | 'raro' | 'epico' | 'lendario';

export interface ChestReward {
  tier: ChestTier;
  gold: number;
  cards: Array<{ cardId: string; copies: number; isNew: boolean }>;
  essence: number;
}

export interface StatusInstance {
  type: StatusEffectType;
  turns: number;
  power: number;
}

export interface BattleUnit {
  uid: string;
  team: 'ally' | 'enemy';
  slotIndex: number; // 0..4
  cardId: string;
  level: number;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  hp: number;
  maxHp: number;
  dmgMin: number;
  dmgMax: number;
  critChance: number;
  speed: number;
  turnCharge: number; // 0..2, at 3 triggers special and resets to 0
  alive: boolean;
  statuses: StatusInstance[];
  shield: number;
  emberShield?: number;
  emberShieldMax?: number;
  // Animation kinematics
  animState: 'idle' | 'lunge' | 'special' | 'burrow' | 'leap' | 'spin' | 'hit' | 'dead';
  animTimer: number;
  animDuration: number;
  targetX: number;
  targetZ: number;
  burrowY: number;
  spinAngle: number;
  knockOffsetZ: number;
  hitFlash: number;
  screenX: number;
  screenY: number;
  visibleOnScreen: boolean;
  facingYaw?: number;
}

export type CritStyle =
  | 'yellow'
  | 'fire'
  | 'ice'
  | 'lightning'
  | 'gold'
  | 'poison'
  | 'orange'
  | 'blood';

export interface FloatingCombatText {
  id: number;
  uid: string;
  x: number;
  y: number;
  text: string;
  isCrit: boolean;
  isHeal: boolean;
  isCombo: boolean;
  subLabel?: string;
  color: string;
  critStyle?: CritStyle;
  createdAt: number;
}

export interface BattleVfxEvent {
  id: number;
  kind:
    | 'slash'
    | 'fire_blast'
    | 'poison_cloud'
    | 'alcohol_splash'
    | 'heal_ring'
    | 'reflect_wave'
    | 'burrow_burst'
    | 'combo_boom'
    | 'smite'
    | 'meteor'
    | 'crystal_eruption'
    | 'blade_tornado'
    | 'leap_impact'
    | 'ember_activate'
    | 'ember_reflect'
    | 'orb_fireball'
    | 'ember_shatter';
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  color: string;
  timestamp: number;
}

export type RoundCardCategory = 'dano' | 'cura' | 'especial';

export interface RoundCardDef {
  id:
    | 'furia_arena'
    | 'primeiro_golpe'
    | 'olho_certeiro'
    | 'ultimo_suspiro'
    | 'fonte_vida'
    | 'casco_protetor'
    | 'regeneracao'
    | 'nao_cai_nao'
    | 'comeco_acelerado'
    | 'cristal_carregado'
    | 'especial_brutal'
    | 'eco_poder';
  name: string;
  category: RoundCardCategory;
  description: string;
  imageUrl: string;
}

export interface BattleSnapshot {
  phase: 'idle_lobby' | 'draft_card' | 'coin_flip' | 'fighting' | 'round_over' | 'victory' | 'defeat';
  opponentName: string;
  opponentTrophies: number;
  arenaId: number;
  round: number;
  matchRound: number; // Best-of-3 round number (1, 2, or 3)
  allyScore: number;  // Rounds won by player (0..2)
  enemyScore: number; // Rounds won by opponent (0..2)
  roundBanner: string;
  roundWinner: 'ally' | 'enemy' | 'draw' | null;
  coinWinner: 'ally' | 'enemy' | null;
  coinFlipRemaining: number;
  roundCardOptions: RoundCardDef[];
  activeRoundCard: RoundCardDef | null;
  hitStopTimer: number;
  critShakeTimer: number;
  turnCount: number;
  speedMult: 1 | 2 | 3;
  allyAdvantage: number; // -1 (enemy winning) .. +1 (ally winning)
  allyAlive: number;
  enemyAlive: number;
  units: BattleUnit[];
  logLine: string;
  lastComboTag: string;
  trophyDelta: number;
  goldEarned: number;
  chestEarned: ChestTier | null;
  passXpEarned: number;
  skyFlashTimer: number;
}

export interface BattlePassTier {
  tier: number;
  xpRequired: number;
  freeReward: { kind: 'gold' | 'chest' | 'essence' | 'diamonds'; amount: number; chestTier?: ChestTier; label: string };
  premiumReward: { kind: 'gold' | 'chest' | 'essence' | 'diamonds'; amount: number; chestTier?: ChestTier; label: string };
}

export interface PlayerProfile {
  playerName: string;
  trophies: number;
  highestArena: number;
  gold: number;
  diamonds: number;
  essence: number;
  battlePassPremium: boolean;
  battlePassXp: number;
  claimedFreeTiers: number[];
  claimedPremiumTiers: number[];
  claimedArenaRewards: number[];
  deck: string[]; // exactly 5 card IDs
  cards: Record<string, OwnedCard>;
  chests: Record<ChestTier, number>;
  wins: number;
  losses: number;
}

export type ActiveScreen =
  | 'lobby'
  | 'battle'
  | 'deck'
  | 'cauldron'
  | 'chests'
  | 'pass'
  | 'arenas';
