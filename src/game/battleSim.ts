import { arenaAudio } from './audio';
import { CARDS, CARD_BY_ID, OPPONENT_NAMES, getArenaForTrophies, getCardStatsAtLevel } from './data';
import { pickRandomRoundCards } from './roundCards';
import {
  TARTAN_IMPACT_SEC,
  TARTAN_RETURN_END,
  TARTAN_SPINUP_END,
  TARTAN_TOTAL_SEC,
} from './three/tartanShell';
import type {
  BattleSnapshot,
  BattleUnit,
  BattleVfxEvent,
  ChestTier,
  CritStyle,
  FloatingCombatText,
  PlayerProfile,
  StatusEffectType,
} from './types';

export type HeroAnimActionKey = 'idle' | 'basic' | 'special' | 'taunt' | 'hit' | 'dying';

export interface HeroAnimatorController {
  playAttack: (kind: 'basic' | 'special', timeScale: number) => { impactProgress: number };
  playTaunt: (timeScale: number) => void;
  playHit: (timeScale: number) => void;
  playDying: (timeScale: number) => void;
  playIdle: () => void;
  resetForRound: () => void;
  isPlayingOneShot: () => boolean;
  getCurrentActionKey: () => HeroAnimActionKey;
  getCurrentProgress: () => number;
  getLastFinishedSeq: () => number;
  getLastFinishedKey: () => HeroAnimActionKey | null;
}

// Wide open V formation using the full arena width so zero heroes ever touch or overlap!
// ENEMY_SLOTS are slightly wider on X to compensate for camera perspective depth, giving
// BOTH teams identical visual spacing on screen in the vertical mobile portrait frame!
// Slots 0 & 3 = FRONTLINE TANKS (highest HP); Slots 1, 2, 4 = BACKLINE (spread wide)
export const ALLY_SLOTS: Array<[number, number]> = [
  [-1.55, 6.20], // 0: FRENTE (Tanque esquerda-centro)
  [-2.75, 9.60], // 1: ATRÁS (extremo esquerda)
  [0.0, 10.30],  // 2: ATRÁS (centro — próximo do relatório de batalha)
  [1.55, 6.20],  // 3: FRENTE (Tanque direita-centro)
  [2.75, 9.60],  // 4: ATRÁS (extremo direita)
];

export const ENEMY_SLOTS: Array<[number, number]> = [
  [-2.15, -2.04], // 0: FRENTE (compensado pela perspectiva para mesma distância visual)
  [-4.40, -3.52], // 1: ATRÁS (extremo esquerda)
  [0.0, -3.74],   // 2: ATRÁS (centro)
  [2.15, -2.04],  // 3: FRENTE (compensado pela perspectiva)
  [4.40, -3.52],  // 4: ATRÁS (extremo direita)
];

function assignStaggeredPositions(teamUnits: BattleUnit[], team: 'ally' | 'enemy'): void {
  const slots = team === 'ally' ? ALLY_SLOTS : ENEMY_SLOTS;
  // Sort by maxHp descending so the 2 tankiest units always take frontline slots 0 and 3!
  const sorted = [...teamUnits].sort((a, b) => b.maxHp - a.maxHp || a.slotIndex - b.slotIndex);
  const slotOrder = [0, 3, 1, 2, 4];
  sorted.forEach((u, rank) => {
    const slotIdx = slotOrder[rank] ?? rank;
    const [hx, hz] = slots[slotIdx];
    u.slotIndex = slotIdx;
    u.x = hx;
    u.z = hz;
    u.homeX = hx;
    u.homeZ = hz;
    u.targetX = hx;
    u.targetZ = hz;
  });
}

function createBattleUnit(
  team: 'ally' | 'enemy',
  slotIndex: number,
  cardId: string,
  level: number,
): BattleUnit {
  const card = CARD_BY_ID[cardId] ?? CARDS[0];
  const stats = getCardStatsAtLevel(card, level);
  const [hx, hz] = team === 'ally' ? ALLY_SLOTS[slotIndex] : ENEMY_SLOTS[slotIndex];
  return {
    uid: `${team}_${slotIndex}_${cardId}`,
    team,
    slotIndex,
    cardId: card.id,
    level,
    x: hx,
    z: hz,
    homeX: hx,
    homeZ: hz,
    hp: stats.hp,
    maxHp: stats.hp,
    dmgMin: stats.dmgMin,
    dmgMax: stats.dmgMax,
    critChance: stats.critChance,
    speed: card.speed,
    turnCharge: 0,
    alive: true,
    statuses: [],
    shield: 0,
    emberShield: 0,
    emberShieldMax: 600,
    animState: 'idle',
    animTimer: 0,
    animDuration: 0.4,
    targetX: hx,
    targetZ: hz,
    burrowY: 0,
    spinAngle: 0,
    knockOffsetZ: 0,
    hitFlash: 0,
    screenX: 0,
    screenY: 0,
    visibleOnScreen: true,
  };
}

function addStatus(unit: BattleUnit, type: StatusEffectType, turns: number, power = 1): void {
  const existing = unit.statuses.find((s) => s.type === type);
  if (existing) {
    existing.turns = Math.max(existing.turns, turns);
    existing.power = Math.max(existing.power, power);
  } else {
    unit.statuses.push({ type, turns, power });
  }
}

function hasStatus(unit: BattleUnit, type: StatusEffectType): boolean {
  return unit.statuses.some((s) => s.type === type && s.turns > 0);
}

function randRange(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

export class ArenaBattleSim {
  public snapshot: BattleSnapshot;
  public floatTexts: FloatingCombatText[] = [];
  public vfxQueue: BattleVfxEvent[] = [];

  private nextTextId = 1;
  private nextVfxId = 1;
  private allyQueue: string[] = [];
  private enemyQueue: string[] = [];
  private nextTurnTeam: 'ally' | 'enemy' = 'ally';
  private firstTeamOpened = new Set<'ally' | 'enemy'>();
  private pairTurnCounter = 0;
  private actionCooldown = 0.65;
  private activeActorUid: string | null = null;
  private activeActorElapsed = 0;
  private actionResolved = false;
  private playerTrophiesAtStart = 0;
  private roundTransitionTimer = 0;
  private currentMatchAllies: Array<{ cardId: string; level: number }> = [];
  private currentMatchEnemies: Array<{ cardId: string; level: number }> = [];
  private firstAttackUsed = new Set<string>();
  private fonteVidaPending = new Set<string>();
  private naoCaiNaoUsed = false;
  private emberShieldUsed = new Set<string>();
  private emberActivatePause = 0;

  // Per-unit AnimationMixer hooks for rigged GLB heroes (e.g. Orbela)
  private animators = new Map<string, HeroAnimatorController>();
  private animPhase = new Map<string, 'walk_in' | 'attack_clip' | 'walk_back' | 'taunt'>();
  private animWalkTimer = new Map<string, number>();
  private animWaitSeq = new Map<string, number>();
  private animImpactProgress = new Map<string, number>();
  private animPendingTaunt = new Set<string>();
  private animOrbLaunched = new Set<string>();

  constructor(profile: PlayerProfile) {
    this.playerTrophiesAtStart = profile.trophies;
    this.snapshot = this.createIdleSnapshot(profile);
  }

  registerHeroAnimator(uid: string, ctrl: HeroAnimatorController): void {
    this.animators.set(uid, ctrl);
  }

  unregisterHeroAnimator(uid: string): void {
    this.animators.delete(uid);
    this.animPhase.delete(uid);
    this.animWalkTimer.delete(uid);
    this.animWaitSeq.delete(uid);
    this.animImpactProgress.delete(uid);
    this.animPendingTaunt.delete(uid);
    // If the active actor's animator was just disposed/replaced, never leave the turn stuck!
    if (this.activeActorUid === uid) {
      const unit = this.snapshot.units.find((u) => u.uid === uid);
      if (unit && !this.actionResolved && unit.alive) {
        this.actionResolved = true;
        this.resolveTurnAction(unit);
      }
      if (unit) {
        unit.x = unit.homeX;
        unit.z = unit.homeZ;
        unit.facingYaw = undefined;
        unit.animState = unit.alive ? 'idle' : 'dead';
      }
      this.activeActorUid = null;
      this.activeActorElapsed = 0;
    }
  }

  private resetAnimatorStates(): void {
    this.animPhase.clear();
    this.animWalkTimer.clear();
    this.animWaitSeq.clear();
    this.animImpactProgress.clear();
    this.animPendingTaunt.clear();
    for (const ctrl of this.animators.values()) {
      ctrl.resetForRound();
    }
  }

  private createIdleSnapshot(profile: PlayerProfile): BattleSnapshot {
    const arena = getArenaForTrophies(profile.trophies);
    const allies = profile.deck.map((id, i) => {
      const owned = profile.cards[id];
      return createBattleUnit('ally', i, id, owned?.level ?? 1);
    });
    const enemyIds = this.pickEnemyDeck(arena.id, 1);
    const avgLvl = Math.max(
      1,
      Math.round(
        profile.deck.reduce((sum, id) => sum + (profile.cards[id]?.level ?? 1), 0) /
          Math.max(1, profile.deck.length),
      ),
    );
    const enemies = enemyIds.map((id, i) => createBattleUnit('enemy', i, id, avgLvl));
    assignStaggeredPositions(allies, 'ally');
    assignStaggeredPositions(enemies, 'enemy');

    return {
      phase: 'idle_lobby',
      opponentName: OPPONENT_NAMES[Math.floor(Math.random() * OPPONENT_NAMES.length)],
      opponentTrophies: Math.max(0, profile.trophies + randRange(-60, 80)),
      arenaId: arena.id,
      round: 1,
      matchRound: 1,
      allyScore: 0,
      enemyScore: 0,
      roundBanner: '',
      roundWinner: null,
      coinWinner: null,
      coinFlipRemaining: 0,
      roundCardOptions: [],
      activeRoundCard: null,
      hitStopTimer: 0,
      critShakeTimer: 0,
      turnCount: 0,
      speedMult: 1,
      allyAdvantage: 0,
      allyAlive: 5,
      enemyAlive: 5,
      units: [...allies, ...enemies],
      logLine: 'Toque em Batalhar 5v5 para iniciar o duelo MD3!',
      lastComboTag: '',
      trophyDelta: 0,
      goldEarned: 0,
      chestEarned: null,
      passXpEarned: 0,
      skyFlashTimer: 0,
    };
  }

  syncLobbyDeck(profile: PlayerProfile, previewArenaId?: number): void {
    const arenaId = previewArenaId ?? getArenaForTrophies(profile.trophies).id;
    const allies = profile.deck.map((id, i) => {
      const owned = profile.cards[id];
      return createBattleUnit('ally', i, id, owned?.level ?? 1);
    });
    const enemyIds = this.pickEnemyDeck(arenaId, 1);
    const avgLvl = Math.max(
      1,
      Math.round(
        profile.deck.reduce((sum, id) => sum + (profile.cards[id]?.level ?? 1), 0) /
          Math.max(1, profile.deck.length),
      ),
    );
    const enemies = enemyIds.map((id, i) => createBattleUnit('enemy', i, id, avgLvl));
    assignStaggeredPositions(allies, 'ally');
    assignStaggeredPositions(enemies, 'enemy');

    this.snapshot = {
      ...this.snapshot,
      phase: 'idle_lobby',
      arenaId,
      matchRound: 1,
      allyScore: 0,
      enemyScore: 0,
      roundBanner: '',
      roundWinner: null,
      coinWinner: null,
      coinFlipRemaining: 0,
      roundCardOptions: [],
      activeRoundCard: null,
      hitStopTimer: 0,
      critShakeTimer: 0,
      units: [...allies, ...enemies],
      allyAlive: 5,
      enemyAlive: 5,
      allyAdvantage: 0,
      lastComboTag: '',
    };
    this.roundTransitionTimer = 0;
    this.firstAttackUsed.clear();
    this.fonteVidaPending.clear();
    this.naoCaiNaoUsed = false;
    this.emberShieldUsed.clear();
    this.emberActivatePause = 0;
    this.resetAnimatorStates();
    this.floatTexts = [];
    this.vfxQueue = [];
  }

  startMatch(profile: PlayerProfile): void {
    const arena = getArenaForTrophies(profile.trophies);
    const allies = profile.deck.map((id, i) => {
      const owned = profile.cards[id];
      return createBattleUnit('ally', i, id, owned?.level ?? 1);
    });

    const avgLvl = Math.max(
      1,
      Math.round(
        profile.deck.reduce((sum, id) => sum + (profile.cards[id]?.level ?? 1), 0) /
          Math.max(1, profile.deck.length),
      ),
    );
    const enemyIds = this.pickEnemyDeck(arena.id, Math.random());
    const enemies = enemyIds.map((id, i) =>
      createBattleUnit('enemy', i, id, Math.max(1, Math.min(13, avgLvl + (Math.random() < 0.25 ? 1 : 0)))),
    );
    assignStaggeredPositions(allies, 'ally');
    assignStaggeredPositions(enemies, 'enemy');

    const opponentName = OPPONENT_NAMES[Math.floor(Math.random() * OPPONENT_NAMES.length)];
    this.playerTrophiesAtStart = profile.trophies;
    this.currentMatchAllies = allies.map((u) => ({ cardId: u.cardId, level: u.level }));
    this.currentMatchEnemies = enemies.map((u) => ({ cardId: u.cardId, level: u.level }));
    this.roundTransitionTimer = 0;
    this.firstAttackUsed.clear();
    this.fonteVidaPending.clear();
    this.naoCaiNaoUsed = false;
    this.emberShieldUsed.clear();
    this.emberActivatePause = 0;

    this.snapshot = {
      phase: 'draft_card',
      opponentName,
      opponentTrophies: Math.max(0, profile.trophies + randRange(-55, 75)),
      arenaId: arena.id,
      round: 1,
      matchRound: 1,
      allyScore: 0,
      enemyScore: 0,
      roundBanner: '',
      roundWinner: null,
      coinWinner: null,
      coinFlipRemaining: 0,
      roundCardOptions: pickRandomRoundCards(1),
      activeRoundCard: null,
      hitStopTimer: 0,
      critShakeTimer: 0,
      turnCount: 0,
      speedMult: this.snapshot.speedMult,
      allyAdvantage: 0,
      allyAlive: 5,
      enemyAlive: 5,
      units: [...allies, ...enemies],
      logLine: `Escolha 1 carta para o Round 1 contra ${opponentName}!`,
      lastComboTag: '',
      trophyDelta: 0,
      goldEarned: 0,
      chestEarned: null,
      passXpEarned: 0,
      skyFlashTimer: 0,
    };
    this.floatTexts = [];
    this.vfxQueue = [];
    this.allyQueue = [];
    this.enemyQueue = [];
    this.firstTeamOpened.clear();
    this.pairTurnCounter = 0;
    this.activeActorUid = null;
    this.activeActorElapsed = 0;
    this.actionResolved = false;
    this.actionCooldown = 0.36;
    this.resetAnimatorStates();
  }

  skipCoinFlip(): void {
    if (this.snapshot.phase !== 'coin_flip') return;
    this.snapshot.coinFlipRemaining = 0;
    this.snapshot.phase = 'fighting';
    this.actionCooldown = 0.16;
  }

  selectRoundCard(cardId: string): void {
    if (this.snapshot.phase !== 'draft_card') return;
    const chosen = this.snapshot.roundCardOptions.find((c) => c.id === cardId);
    if (!chosen) return;

    this.firstAttackUsed.clear();
    this.fonteVidaPending.clear();
    this.naoCaiNaoUsed = false;
    this.emberShieldUsed.clear();
    this.emberActivatePause = 0;
    this.firstTeamOpened.clear();
    this.allyQueue = [];
    this.enemyQueue = [];
    this.pairTurnCounter = 0;
    // Fair 50/50 coin toss to decide which team attacks first this round!
    const coinWinner: 'ally' | 'enemy' = Math.random() < 0.5 ? 'ally' : 'enemy';
    this.nextTurnTeam = coinWinner;
    this.snapshot.coinWinner = coinWinner;
    this.snapshot.coinFlipRemaining = 2.25;
    this.snapshot.activeRoundCard = chosen;
    this.snapshot.roundCardOptions = [];
    this.snapshot.phase = 'coin_flip';
    this.actionCooldown = 0.2;

    const allies = this.snapshot.units.filter((u) => u.team === 'ally' && u.alive);
    if (chosen.id === 'fonte_vida') {
      for (const a of allies) {
        if (a.hp < a.maxHp) {
          const heal = Math.round(a.maxHp * 0.12);
          a.hp = Math.min(a.maxHp, a.hp + heal);
          this.pushText(a, `+${heal}`, false, true, false, '#34D399', 'FONTE DA VIDA');
          this.emitVfx('heal_ring', a.x, a.z, a.x, a.z, '#4ADE80');
        } else {
          // Wait until ally takes damage so picking Fonte da Vida at full HP is never wasted!
          this.fonteVidaPending.add(a.uid);
        }
      }
    } else if (chosen.id === 'casco_protetor') {
      for (const a of allies) {
        const sh = Math.round(a.maxHp * 0.1);
        a.shield += sh;
        addStatus(a, 'escudo', 2, sh);
        this.pushText(a, `+${sh} ESC`, false, false, false, '#4ADE80', 'CASCO PROTETOR');
        this.emitVfx('heal_ring', a.x, a.z, a.x, a.z, '#4ADE80');
      }
    } else if (chosen.id === 'comeco_acelerado') {
      for (const a of allies) {
        a.turnCharge = Math.min(2, a.turnCharge + 0.5); // 25% of 2.0 full bar
        this.pushText(a, '+25% ESP', false, false, false, '#C084FC', 'ACELERADO');
      }
    }

    const isDecider = this.snapshot.allyScore === 1 && this.snapshot.enemyScore === 1;
    const starterLabel = coinWinner === 'ally' ? 'Você começa!' : 'Inimigo começa!';
    this.snapshot.logLine = isDecider
      ? `ROUND 3 — Moeda: ${starterLabel} (1º -15% / 2º +15%)`
      : `Round ${this.snapshot.matchRound} — Moeda: ${starterLabel} (1º -15% / 2º +15%)`;
    arenaAudio.playCoinFlip();
  }

  private startNextRound(isReplayDraw: boolean): void {
    const nextMatchRound = isReplayDraw ? this.snapshot.matchRound : this.snapshot.matchRound + 1;
    const allies = this.currentMatchAllies.map((def, i) =>
      createBattleUnit('ally', i, def.cardId, def.level),
    );
    const enemies = this.currentMatchEnemies.map((def, i) =>
      createBattleUnit('enemy', i, def.cardId, def.level),
    );
    assignStaggeredPositions(allies, 'ally');
    assignStaggeredPositions(enemies, 'enemy');

    this.firstAttackUsed.clear();
    this.fonteVidaPending.clear();
    this.naoCaiNaoUsed = false;
    this.emberShieldUsed.clear();
    this.emberActivatePause = 0;

    const isDecider = this.snapshot.allyScore === 1 && this.snapshot.enemyScore === 1;
    this.snapshot = {
      ...this.snapshot,
      phase: 'draft_card',
      round: 1,
      matchRound: nextMatchRound,
      roundBanner: '',
      roundWinner: null,
      coinWinner: null,
      coinFlipRemaining: 0,
      roundCardOptions: pickRandomRoundCards(isDecider ? 3 : nextMatchRound),
      activeRoundCard: null,
      hitStopTimer: 0,
      critShakeTimer: 0,
      turnCount: 0,
      allyAdvantage: 0,
      allyAlive: 5,
      enemyAlive: 5,
      units: [...allies, ...enemies],
      logLine: isDecider
        ? `ROUND 3 — DESEMPATE! Escolha 1 Carta Roxa de Especial!`
        : `Round ${nextMatchRound}: escolha 1 carta para o round!`,
      lastComboTag: '',
      skyFlashTimer: 0,
    };
    this.floatTexts = [];
    this.vfxQueue = [];
    this.allyQueue = [];
    this.enemyQueue = [];
    this.firstTeamOpened.clear();
    this.pairTurnCounter = 0;
    this.activeActorUid = null;
    this.activeActorElapsed = 0;
    this.actionResolved = false;
    this.actionCooldown = 0.36;
    this.resetAnimatorStates();
  }

  setSpeed(mult: 1 | 2 | 3): void {
    this.snapshot.speedMult = mult;
    arenaAudio.playClick();
  }

  forfeit(): void {
    if (
      this.snapshot.phase !== 'fighting' &&
      this.snapshot.phase !== 'coin_flip' &&
      this.snapshot.phase !== 'round_over' &&
      this.snapshot.phase !== 'draft_card'
    ) {
      return;
    }
    this.roundTransitionTimer = 0;
    this.finishMatch(false);
  }

  private pickEnemyDeck(arenaId: number, seed: number): string[] {
    // In Arena 1, ALWAYS use the exact 5 existing Arena 1 heroes with zero duplicates!
    if (arenaId === 1) {
      const coreFive = ['orbela', 'tartan', 'krik', 'velo', 'anciao'];
      // Deterministic-feeling shuffle that keeps 1 copy of each unique hero
      const scored = coreFive.map((id, i) => ({
        id,
        score: Math.sin((i + 1) * 19.37 + seed * 91.73),
      }));
      scored.sort((a, b) => a.score - b.score);
      return scored.map((s) => s.id);
    }

    const eligible = CARDS.filter((c) => c.arenaUnlock <= Math.max(2, arenaId + 1));
    const uniqueById = Array.from(new Map(eligible.map((c) => [c.id, c])).values());
    const shuffled = [...uniqueById].sort((a, b) => {
      const ha = Math.sin(a.name.length * 12.9898 + seed * 78.233);
      const hb = Math.sin(b.name.length * 12.9898 + seed * 78.233);
      return (ha - Math.floor(ha)) - (hb - Math.floor(hb));
    });
    const picked: string[] = [];
    for (const c of shuffled) {
      if (!picked.includes(c.id)) picked.push(c.id);
      if (picked.length === 5) break;
    }
    if (picked.length < 5) {
      for (const c of CARDS) {
        if (!picked.includes(c.id)) picked.push(c.id);
        if (picked.length === 5) break;
      }
    }
    return picked;
  }

  step(rawDt: number): void {
    // Expire floating texts
    const now = performance.now();
    if (this.floatTexts.length > 0) {
      this.floatTexts = this.floatTexts.filter((t) => now - t.createdAt < (t.isCrit ? 1280 : 980));
    }

    // Decay screen impact shake & sky flash in real time
    this.snapshot.skyFlashTimer = Math.max(0, this.snapshot.skyFlashTimer - rawDt);
    this.snapshot.critShakeTimer = Math.max(0, this.snapshot.critShakeTimer - rawDt);

    // CRITICAL HIT FREEZE-FRAME ("ataque travado"): holds unit motion for a dramatic punch!
    if (this.snapshot.hitStopTimer > 0) {
      this.snapshot.hitStopTimer = Math.max(0, this.snapshot.hitStopTimer - Math.min(rawDt, 0.05));
      return;
    }

    const dt = Math.min(rawDt, 0.05) * (this.snapshot.phase === 'fighting' ? this.snapshot.speedMult : 1);

    // Animate units (walk to target -> pause & strike -> walk back!)
    for (const u of this.snapshot.units) {
      u.hitFlash = Math.max(0, u.hitFlash - rawDt * 3.8);
      u.knockOffsetZ += (0 - u.knockOffsetZ) * Math.min(1, rawDt * 4.6);

      const ctrl = this.animators.get(u.uid);
      const phase = this.animPhase.get(u.uid);

      // Animated rigged GLB hero state machine driven strictly by AnimationMixer 'finished' events!
      if (ctrl && phase === 'taunt') {
        u.x += (u.homeX - u.x) * Math.min(1, rawDt * 8);
        u.z += (u.homeZ - u.z) * Math.min(1, rawDt * 8);
        u.burrowY = 0;
        u.facingYaw = undefined;
        const savedSeq = this.animWaitSeq.get(u.uid) ?? 0;
        if (!u.alive || ctrl.getLastFinishedSeq() > savedSeq) {
          this.animPhase.delete(u.uid);
          if (u.uid === this.activeActorUid) this.activeActorUid = null;
        }
        continue;
      }

      if (ctrl && (u.animState === 'lunge' || u.animState === 'special')) {
        if (!u.alive) {
          this.animPhase.delete(u.uid);
          this.animOrbLaunched.delete(u.uid);
          u.facingYaw = undefined;
          u.animState = 'dead';
          if (u.uid === this.activeActorUid) this.activeActorUid = null;
          continue;
        }
        const actorCard = CARD_BY_ID[u.cardId];
        const stayInPlace = Boolean(actorCard?.isRanged);
        const dx = u.targetX - u.homeX;
        const dz = u.targetZ - u.homeZ;
        const dist = Math.hypot(dx, dz) || 1;
        const stopFrac = stayInPlace ? 0 : Math.max(0.45, Math.min(0.92, (dist - 1.12) / dist));
        const endX = stayInPlace ? u.homeX : u.homeX + dx * stopFrac;
        const endZ = stayInPlace ? u.homeZ : u.homeZ + dz * stopFrac;
        const targetYaw = Math.atan2(dx, dz);
        const walkDur = stayInPlace ? 0.14 : 0.34;
        const isSpecialClip = u.animState === 'special';

        const curPhase = phase ?? 'walk_in';
        if (curPhase === 'walk_in') {
          const wt = (this.animWalkTimer.get(u.uid) ?? 0) + dt;
          this.animWalkTimer.set(u.uid, wt);
          const wp = Math.min(1, wt / walkDur);
          const ease = wp * wp * (3 - 2 * wp);
          u.x = stayInPlace ? u.homeX : u.homeX + (endX - u.homeX) * ease;
          u.z = stayInPlace ? u.homeZ : u.homeZ + (endZ - u.homeZ) * ease;
          u.burrowY = 0;
          u.facingYaw = targetYaw;
          if (wp >= 1) {
            u.animTimer = 0;
            this.animOrbLaunched.delete(u.uid);
            this.animWaitSeq.set(u.uid, ctrl.getLastFinishedSeq());
            const { impactProgress } = ctrl.playAttack(
              isSpecialClip ? 'special' : 'basic',
              this.snapshot.speedMult,
            );
            this.animImpactProgress.set(u.uid, impactProgress);
            this.animPhase.set(u.uid, 'attack_clip');
          }
        } else if (curPhase === 'attack_clip') {
          u.animTimer += dt;
          u.x = endX;
          u.z = endZ;
          u.burrowY = 0;
          u.facingYaw = targetYaw;
          const impactP = this.animImpactProgress.get(u.uid) ?? 0.5;
          const savedSeq = this.animWaitSeq.get(u.uid) ?? 0;
          const clipProgress = ctrl.getCurrentProgress();
          const clipFinished = ctrl.getLastFinishedSeq() > savedSeq;

          // Ancião Orin ORIN_OrbAttack (1.40s, 30fps): launch fireball at exact frame 24 (0.80s)
          if (
            u.cardId === 'anciao' &&
            !isSpecialClip &&
            !this.animOrbLaunched.has(u.uid) &&
            clipProgress >= 0.80 / 1.40
          ) {
            this.animOrbLaunched.add(u.uid);
            this.emitVfx('orb_fireball', u.homeX, u.homeZ, u.targetX, u.targetZ, '#FF9D2E');
            arenaAudio.playFireball();
          }

          // Trim dead post-slam recovery tail & enforce a hard safety timeout so battle NEVER stalls!
          const exitProgress = u.cardId === 'anciao' ? (isSpecialClip ? 0.92 : 0.97) : isSpecialClip ? 0.86 : 0.94;
          const maxClipSec = u.cardId === 'anciao' ? (isSpecialClip ? 2.8 : 2.5) : isSpecialClip ? 2.4 : 2.1;
          const shouldFinish =
            clipFinished ||
            (this.actionResolved && clipProgress >= exitProgress) ||
            u.animTimer >= maxClipSec;

          if (
            u.uid === this.activeActorUid &&
            !this.actionResolved &&
            (clipProgress >= impactP || clipFinished || u.animTimer >= maxClipSec * 0.65)
          ) {
            this.actionResolved = true;
            this.resolveTurnAction(u);
          }

          if (shouldFinish) {
            if (!clipFinished) ctrl.playIdle();
            this.animOrbLaunched.delete(u.uid);
            if (stayInPlace) {
              u.x = u.homeX;
              u.z = u.homeZ;
              u.facingYaw = undefined;
              u.animTimer = 0;
              u.animState = u.alive ? 'idle' : 'dead';
              this.animPhase.delete(u.uid);
              this.animWalkTimer.delete(u.uid);
              if (u.uid === this.activeActorUid) {
                this.activeActorUid = null;
                this.activeActorElapsed = 0;
              }
            } else {
              this.animPhase.set(u.uid, 'walk_back');
              this.animWalkTimer.set(u.uid, 0);
            }
          }
        } else {
          // 'walk_back': return smoothly to home slot & face forward again
          const wt = (this.animWalkTimer.get(u.uid) ?? 0) + dt;
          this.animWalkTimer.set(u.uid, wt);
          const wp = Math.min(1, wt / walkDur);
          const ease = wp * wp * (3 - 2 * wp);
          u.x = endX + (u.homeX - endX) * ease;
          u.z = endZ + (u.homeZ - endZ) * ease;
          u.burrowY = 0;
          u.facingYaw = Math.atan2(u.homeX - endX, u.homeZ - endZ);
          if (wp >= 1) {
            u.x = u.homeX;
            u.z = u.homeZ;
            u.facingYaw = undefined;
            u.animTimer = 0;
            u.animState = u.alive ? 'idle' : 'dead';
            this.animPhase.delete(u.uid);
            this.animWalkTimer.delete(u.uid);
            if (u.uid === this.activeActorUid) {
              this.activeActorUid = null;
              this.activeActorElapsed = 0;
            }
          }
        }
        continue;
      }

      if (u.animState === 'lunge' || u.animState === 'special') {
        u.animTimer += dt;
        const p = Math.min(1, u.animTimer / u.animDuration);
        const card = CARD_BY_ID[u.cardId];
        const dx = u.targetX - u.homeX;
        const dz = u.targetZ - u.homeZ;
        const dist = Math.hypot(dx, dz) || 1;
        const stopFrac = card?.isRanged ? 1 : Math.max(0.45, Math.min(0.92, (dist - 1.05) / dist));
        const endX = u.homeX + dx * stopFrac;
        const endZ = u.homeZ + dz * stopFrac;

        if (p < 0.36) {
          // Walk smoothly forward toward target with gentle footsteps
          const w = p / 0.36;
          const ease = w * w * (3 - 2 * w);
          u.x = u.homeX + (endX - u.homeX) * ease;
          u.z = u.homeZ + (endZ - u.homeZ) * ease;
          u.burrowY = card?.isRanged ? 0 : Math.abs(Math.sin(w * Math.PI * 3)) * 0.16;
        } else if (p < 0.66) {
          // Plant feet, deliver attack & hold brief dramatic follow-through right beside target
          u.x = endX;
          u.z = endZ;
          u.burrowY = 0;
          if (p >= 0.46 && u.uid === this.activeActorUid && !this.actionResolved) {
            this.actionResolved = true;
            this.resolveTurnAction(u);
          }
        } else {
          // Walk calmly back to formation slot
          const r = (p - 0.66) / 0.34;
          const ease = r * r * (3 - 2 * r);
          u.x = endX + (u.homeX - endX) * ease;
          u.z = endZ + (u.homeZ - endZ) * ease;
          u.burrowY = card?.isRanged ? 0 : Math.abs(Math.sin(r * Math.PI * 3)) * 0.14;
        }
        u.spinAngle = 0;

        if (p >= 1) {
          u.x = u.homeX;
          u.z = u.homeZ;
          u.burrowY = 0;
          u.animState = u.alive ? 'idle' : 'dead';
          if (u.uid === this.activeActorUid) {
            this.activeActorUid = null;
          }
        }
      } else if (u.animState === 'leap') {
        // Krik: jumps high off-screen, crashes onto backline enemy, hops back!
        u.animTimer += dt;
        const p = Math.min(1, u.animTimer / u.animDuration);
        if (p < 0.36) {
          const jp = p / 0.36;
          u.burrowY = Math.sin(jp * Math.PI * 0.5) * 14.5;
          u.x = u.homeX + (u.targetX - u.homeX) * jp * 0.4;
          u.z = u.homeZ + (u.targetZ - u.homeZ) * jp * 0.4;
        } else if (p < 0.6) {
          const cp = (p - 0.36) / 0.24;
          u.burrowY = 14.5 * (1 - cp * cp);
          u.x = u.homeX + (u.targetX - u.homeX) * (0.4 + 0.6 * cp);
          u.z = u.homeZ + (u.targetZ - u.homeZ) * (0.4 + 0.6 * cp);
          if (cp >= 0.9 && u.uid === this.activeActorUid && !this.actionResolved) {
            this.actionResolved = true;
            this.resolveTurnAction(u);
          }
        } else {
          const rp = (p - 0.6) / 0.4;
          u.burrowY = Math.sin(rp * Math.PI) * 2.2;
          u.x = u.targetX + (u.homeX - u.targetX) * rp;
          u.z = u.targetZ + (u.homeZ - u.targetZ) * rp;
        }
        if (p >= 1) {
          u.x = u.homeX;
          u.z = u.homeZ;
          u.burrowY = 0;
          u.animState = u.alive ? 'idle' : 'dead';
          if (u.uid === this.activeActorUid) this.activeActorUid = null;
        }
      } else if (u.animState === 'spin' && u.cardId === 'tartan') {
        // Tartan sequential 5-step Casco Giratório:
        // 1. Encolher (0..0.30s) -> 2. Girar (0.30..1.02s) -> 3. Avançar (1.02..1.52s)
        // -> Impacto (1.52s) -> 4. Voltar (1.52..2.20s) -> 5. Desencolher (2.20..2.50s)
        u.animTimer += dt;
        const t = u.animTimer;
        const dx = u.targetX - u.homeX;
        const dz = u.targetZ - u.homeZ;
        const dist = Math.hypot(dx, dz) || 1;
        const stopFrac = Math.max(0.42, Math.min(0.94, (dist - 1.05) / dist));
        const endX = u.homeX + dx * stopFrac;
        const endZ = u.homeZ + dz * stopFrac;

        if (t < TARTAN_SPINUP_END) {
          // Steps 1 & 2: stay in place shrinking into shell & accelerating spin
          u.x = u.homeX;
          u.z = u.homeZ;
        } else if (t < TARTAN_IMPACT_SEC) {
          // Step 3: charge straight into target enemy while spinning
          const pAdv = (t - TARTAN_SPINUP_END) / (TARTAN_IMPACT_SEC - TARTAN_SPINUP_END);
          const ease = pAdv * pAdv * (3 - 2 * pAdv);
          u.x = u.homeX + (endX - u.homeX) * ease;
          u.z = u.homeZ + (endZ - u.homeZ) * ease;
        } else if (t < TARTAN_RETURN_END) {
          // Trigger damage right at impact moment when shell strikes enemy!
          if (u.uid === this.activeActorUid && !this.actionResolved) {
            this.actionResolved = true;
            this.resolveTurnAction(u);
          }
          // Step 4: return spinning smoothly & decelerate to front-facing stop
          const pRet = (t - TARTAN_IMPACT_SEC) / (TARTAN_RETURN_END - TARTAN_IMPACT_SEC);
          const ease = pRet * pRet * (3 - 2 * pRet);
          u.x = endX + (u.homeX - endX) * ease;
          u.z = endZ + (u.homeZ - endZ) * ease;
        } else {
          // Step 5: stay in place unshrinking arms, legs & head back out
          u.x = u.homeX;
          u.z = u.homeZ;
        }
        u.burrowY = 0;
        u.spinAngle = 0;

        // Next turn ONLY begins after Tartan finishes unshrinking completely!
        if (t >= TARTAN_TOTAL_SEC) {
          if (u.uid === this.activeActorUid && !this.actionResolved) {
            this.actionResolved = true;
            this.resolveTurnAction(u);
          }
          u.x = u.homeX;
          u.z = u.homeZ;
          u.animTimer = 0;
          u.spinAngle = 0;
          u.animState = u.alive ? 'idle' : 'dead';
          if (u.uid === this.activeActorUid) this.activeActorUid = null;
        }
      } else if (u.animState === 'spin') {
        // Velo tornado rolling through enemies!
        u.animTimer += dt;
        const p = Math.min(1, u.animTimer / u.animDuration);
        const arc = Math.sin(p * Math.PI);
        u.x = u.homeX + (u.targetX - u.homeX) * arc * 0.8;
        u.z = u.homeZ + (u.targetZ - u.homeZ) * arc * 0.8;
        u.burrowY = 0;
        u.spinAngle = p * Math.PI * 10;

        if (p >= 0.48 && u.uid === this.activeActorUid && !this.actionResolved) {
          this.actionResolved = true;
          this.resolveTurnAction(u);
        }
        if (p >= 1) {
          u.x = u.homeX;
          u.z = u.homeZ;
          u.spinAngle = 0;
          u.animState = u.alive ? 'idle' : 'dead';
          if (u.uid === this.activeActorUid) this.activeActorUid = null;
        }
      } else if (u.animState === 'burrow') {
        u.animTimer += dt;
        const p = Math.min(1, u.animTimer / u.animDuration);
        if (p < 0.35) {
          u.burrowY = -Math.sin((p / 0.35) * Math.PI * 0.5) * 1.9;
        } else if (p < 0.65) {
          const mp = (p - 0.35) / 0.3;
          u.x = u.homeX + (u.targetX - u.homeX) * mp;
          u.z = u.homeZ + (u.targetZ - u.homeZ) * mp;
          u.burrowY = -1.9;
        } else {
          const ep = (p - 0.65) / 0.35;
          u.burrowY = -1.9 * (1 - Math.min(1, ep * 1.8));
          if (ep >= 0.15 && u.uid === this.activeActorUid && !this.actionResolved) {
            this.actionResolved = true;
            this.resolveTurnAction(u);
          }
        }
        if (p >= 1) {
          u.x = u.homeX;
          u.z = u.homeZ;
          u.burrowY = 0;
          u.animState = u.alive ? 'idle' : 'dead';
          if (u.uid === this.activeActorUid) {
            this.activeActorUid = null;
          }
        }
      } else {
        u.x += (u.homeX - u.x) * Math.min(1, rawDt * 8);
        u.z += (u.homeZ - u.z) * Math.min(1, rawDt * 8);
        u.burrowY = 0;
        u.spinAngle = 0;
      }
    }

    if (this.snapshot.phase === 'round_over') {
      this.roundTransitionTimer -= Math.min(rawDt, 0.05);
      if (this.roundTransitionTimer <= 0) {
        const isDraw = this.snapshot.roundWinner === 'draw';
        this.startNextRound(isDraw);
      }
      return;
    }

    if (this.snapshot.phase === 'coin_flip') {
      this.snapshot.coinFlipRemaining = Math.max(
        0,
        this.snapshot.coinFlipRemaining - Math.min(rawDt, 0.05),
      );
      if (this.snapshot.coinFlipRemaining <= 0) {
        this.snapshot.phase = 'fighting';
        this.actionCooldown = 0.16;
        arenaAudio.playCrowdCheer();
      }
      return;
    }

    if (this.snapshot.phase !== 'fighting') return;

    if (this.activeActorUid) {
      this.activeActorElapsed += dt;
      const actor = this.snapshot.units.find((u) => u.uid === this.activeActorUid);
      // Hard global watchdog: no turn can ever stall permanently regardless of animation or framerate!
      if (!actor || !actor.alive || actor.animState === 'idle' || actor.animState === 'dead' || this.activeActorElapsed >= 4.2) {
        if (actor) {
          if (!this.actionResolved && actor.alive) {
            this.actionResolved = true;
            this.resolveTurnAction(actor);
          }
          actor.x = actor.homeX;
          actor.z = actor.homeZ;
          actor.burrowY = 0;
          actor.spinAngle = 0;
          actor.facingYaw = undefined;
          actor.animTimer = 0;
          actor.animState = actor.alive ? 'idle' : 'dead';
          this.animPhase.delete(actor.uid);
          this.animWalkTimer.delete(actor.uid);
          if (actor.alive) this.animators.get(actor.uid)?.playIdle();
        }
        this.activeActorUid = null;
        this.activeActorElapsed = 0;
      } else {
        return;
      }
    }

    // Hold next turn until Escudo de Brasas rising flames finish!
    if (this.emberActivatePause > 0) {
      this.emberActivatePause = Math.max(0, this.emberActivatePause - Math.min(rawDt, 0.05));
      return;
    }

    this.actionCooldown -= dt;
    if (this.actionCooldown > 0) return;

    // Check round victory / defeat / simultaneous draw
    const alliesAlive = this.snapshot.units.filter((u) => u.team === 'ally' && u.alive);
    const enemiesAlive = this.snapshot.units.filter((u) => u.team === 'enemy' && u.alive);
    if (alliesAlive.length === 0 && enemiesAlive.length === 0) {
      this.finishRound('draw');
      return;
    }
    if (enemiesAlive.length === 0) {
      this.finishRound('ally');
      return;
    }
    if (alliesAlive.length === 0) {
      this.finishRound('enemy');
      return;
    }

    // Play Orbela's in-place "taunt" when her special becomes ready,
    // without blocking activeActorUid / freezing the whole battle for the 13s clip!
    if (this.animPendingTaunt.size > 0) {
      for (const uid of Array.from(this.animPendingTaunt)) {
        const unit = this.snapshot.units.find((u) => u.uid === uid && u.alive);
        const ctrl = this.animators.get(uid);
        this.animPendingTaunt.delete(uid);
        if (unit && ctrl && unit.turnCharge >= 2) {
          unit.facingYaw = undefined;
          ctrl.playTaunt(this.snapshot.speedMult);
          this.snapshot.logLine = `${CARD_BY_ID[unit.cardId].name} provocou! Especial pronto!`;
          arenaAudio.playFistClang();
        }
      }
    }

    // Strict alternating team turns: 1 Ally -> 1 Enemy -> 1 Ally -> 1 Enemy...
    const pickFromTeam = (team: 'ally' | 'enemy'): BattleUnit | null => {
      const queue = team === 'ally' ? this.allyQueue : this.enemyQueue;
      const tryPopAlive = (): BattleUnit | null => {
        while (queue.length > 0) {
          const uid = queue.shift()!;
          const found = this.snapshot.units.find((u) => u.uid === uid && u.alive);
          if (found) return found;
        }
        return null;
      };
      let picked = tryPopAlive();
      if (!picked) {
        const living = this.snapshot.units
          .filter((u) => u.team === team && u.alive)
          .sort((a, b) => b.speed - a.speed + (Math.random() - 0.5) * 4);
        if (living.length === 0) return null;
        for (const u of living) queue.push(u.uid);
        picked = tryPopAlive();
      }
      return picked;
    };

    let actor = pickFromTeam(this.nextTurnTeam);
    if (!actor) {
      const otherTeam: 'ally' | 'enemy' = this.nextTurnTeam === 'ally' ? 'enemy' : 'ally';
      actor = pickFromTeam(otherTeam);
      this.nextTurnTeam = this.nextTurnTeam;
    } else {
      this.nextTurnTeam = this.nextTurnTeam === 'ally' ? 'enemy' : 'ally';
    }

    if (actor) {
      this.pairTurnCounter += 1;
      if (this.pairTurnCounter % 2 === 1) {
        this.snapshot.round += 1;
      }
      this.beginUnitTurn(actor);
    }
  }

  private beginUnitTurn(actor: BattleUnit): void {
    // Apply periodic burn / poison / bleed tick at start of turn
    const burn = actor.statuses.find((s) => s.type === 'fogo');
    if (burn && burn.turns > 0) {
      const burnPct = burn.power >= 1.3 ? 0.09 : 0.055;
      const burnDmg = Math.round(actor.maxHp * burnPct);
      this.applyDamage(
        actor,
        burnDmg,
        false,
        burn.power >= 1.3 ? 'FOGO ANTIGO' : 'QUEIMADURA',
        '#F97316',
        null,
      );
      if (!actor.alive) {
        this.updateAdvantage();
        this.actionCooldown = 0.25;
        return;
      }
    }
    const poison = actor.statuses.find((s) => s.type === 'veneno');
    if (poison && poison.turns > 0) {
      const poisonDmg = Math.round(actor.maxHp * 0.045);
      this.applyDamage(actor, poisonDmg, false, 'VENENO', '#84CC16', null);
      if (!actor.alive) {
        this.updateAdvantage();
        this.actionCooldown = 0.25;
        return;
      }
    }
    const bleed = actor.statuses.find((s) => s.type === 'sangramento');
    if (bleed && bleed.turns > 0) {
      const bleedDmg = Math.round(actor.maxHp * 0.06);
      this.applyDamage(actor, bleedDmg, false, 'SANGRAMENTO', '#E11D48', null);
      if (!actor.alive) {
        this.updateAdvantage();
        this.actionCooldown = 0.25;
        return;
      }
    }

    // Passiva Tartan — Casco Vivo: moderate self-heal (halved in Frenzy mode to stop infinite duels!)
    if (actor.cardId === 'tartan' && actor.alive && actor.hp < actor.maxHp) {
      const healScale = this.snapshot.round >= 14 ? 0.5 : 1;
      const regen = Math.max(8, Math.round(actor.maxHp * 0.035 * healScale));
      actor.hp = Math.min(actor.maxHp, actor.hp + regen);
      this.pushText(actor, `+${regen}`, false, true, false, '#34D399', 'CURA');
      this.emitVfx('heal_ring', actor.x, actor.z, actor.x, actor.z, '#4ADE80');
    }

    // Carta Verde — Regeneração: heals 2% maxHp at start of every ally turn!
    if (
      actor.team === 'ally' &&
      this.snapshot.activeRoundCard?.id === 'regeneracao' &&
      actor.alive &&
      actor.hp < actor.maxHp
    ) {
      const rHeal = Math.max(6, Math.round(actor.maxHp * 0.02));
      actor.hp = Math.min(actor.maxHp, actor.hp + rHeal);
      this.pushText(actor, `+${rHeal}`, false, true, false, '#34D399', 'REGEN');
    }

    const isStunned = hasStatus(actor, 'atordoado');
    const isFatigued = hasStatus(actor, 'cansado');

    // Decay status durations
    actor.statuses = actor.statuses
      .map((s) => ({ ...s, turns: s.turns - 1 }))
      .filter((s) => s.turns > 0);

    const card = CARD_BY_ID[actor.cardId];

    // Stunned (Orbela Erupção do Cristal) or Fatigued (Ancião Chuva de Meteoros) skips this turn!
    if (isStunned) {
      this.pushText(actor, 'ATORDOADO', false, false, false, '#FBBF24');
      this.snapshot.logLine = `${card.name} está atordoado e perdeu o turno!`;
      this.actionCooldown = 0.36;
      return;
    }
    if (isFatigued) {
      this.pushText(actor, 'CANSADO', false, false, false, '#94A3B8');
      this.snapshot.logLine = `${card.name} está descansando após a Chuva de Meteoros!`;
      this.actionCooldown = 0.36;
      return;
    }

    const foes = this.snapshot.units.filter((u) => u.team !== actor.team && u.alive);
    if (foes.length === 0) return;

    const isSpecialReady = actor.turnCharge >= 2; // 3rd turn triggers special!
    let target = foes[Math.floor(Math.random() * foes.length)];

    // Krik's Salto do Gafanhoto prioritizes backline/ranged mage!
    if (isSpecialReady && card.specialKind === 'krik_leap') {
      const backline = foes.filter((f) => CARD_BY_ID[f.cardId]?.isRanged || f.slotIndex === 1 || f.slotIndex === 3 || f.slotIndex === 4);
      const pool = backline.length > 0 ? backline : foes;
      target = [...pool].sort((a, b) => a.hp - b.hp)[0];
    }

    this.activeActorUid = actor.uid;
    this.activeActorElapsed = 0;
    this.actionResolved = false;
    actor.targetX = card.isRanged && card.id !== 'anciao' ? actor.homeX : target.homeX;
    actor.targetZ =
      card.isRanged && card.id !== 'anciao'
        ? actor.homeZ + (actor.team === 'ally' ? -1.4 : 1.4)
        : target.homeZ;
    actor.animTimer = 0;

    if (isSpecialReady && card.specialKind === 'burrow_strike') {
      actor.animState = 'burrow';
      actor.animDuration = 1.32;
      this.snapshot.logLine = `${card.name} mergulhou por baixo da terra!`;
    } else if (isSpecialReady && card.specialKind === 'krik_leap') {
      actor.animState = 'leap';
      actor.animDuration = 1.38;
      this.snapshot.logLine = `${card.name} saltou bem alto para atacar ${CARD_BY_ID[target.cardId].name}!`;
    } else if (isSpecialReady && card.specialKind === 'tartan_shell_spin') {
      actor.animState = 'spin';
      actor.animDuration = TARTAN_TOTAL_SEC;
      actor.targetX = target.homeX;
      actor.targetZ = target.homeZ;
      this.snapshot.logLine = `${card.name} ativou ${card.specialName}!`;
    } else if (isSpecialReady && card.specialKind === 'velo_blade_dance') {
      actor.animState = 'spin';
      actor.animDuration = 1.24;
      actor.targetX = 0;
      actor.targetZ = actor.team === 'ally' ? -2.8 : 2.8;
      this.snapshot.logLine = `${card.name} ativou ${card.specialName}!`;
    } else if (isSpecialReady) {
      actor.animState = 'special';
      actor.animDuration = card.isRanged ? 1.38 : 1.48;
    } else {
      actor.animState = 'lunge';
      actor.animDuration = card.isRanged ? 1.05 : 1.28;
    }

    if (this.animators.has(actor.uid) && (actor.animState === 'lunge' || actor.animState === 'special')) {
      this.animPhase.set(actor.uid, 'walk_in');
      this.animWalkTimer.set(actor.uid, 0);
      actor.facingYaw = Math.atan2(actor.targetX - actor.homeX, actor.targetZ - actor.homeZ);
    }

    this.snapshot.turnCount += 1;
    this.actionCooldown = 0.36;
  }

  private resolveTurnAction(actor: BattleUnit): void {
    const card = CARD_BY_ID[actor.cardId];
    const foes = this.snapshot.units.filter((u) => u.team !== actor.team && u.alive);
    const allies = this.snapshot.units.filter((u) => u.team === actor.team && u.alive);
    if (foes.length === 0) return;

    const isAlly = actor.team === 'ally';
    const roundCardId = isAlly ? this.snapshot.activeRoundCard?.id : undefined;

    const isSpecial = actor.turnCharge >= 2;
    if (isSpecial) {
      // Carta Roxa — Eco do Poder: returns 30% bar (0.6 out of 2.0) after using special!
      actor.turnCharge = roundCardId === 'eco_poder' ? 0.6 : 0;
      this.executeSpecial(actor, card, foes, allies);
    } else {
      // Carta Roxa — Cristal Carregado: bar fills 30% faster!
      const prevCharge = actor.turnCharge;
      const chargeStep = roundCardId === 'cristal_carregado' ? 1.3 : 1;
      actor.turnCharge = Math.min(2, actor.turnCharge + chargeStep);
      if (actor.cardId === 'orbela' && prevCharge < 2 && actor.turnCharge >= 2 && this.animators.has(actor.uid)) {
        this.animPendingTaunt.add(actor.uid);
      }
      const target =
        foes.find((f) => f.homeX === actor.targetX && f.homeZ === actor.targetZ) ??
        foes[Math.floor(Math.random() * foes.length)];
      this.executeBasic(actor, card, target);
    }

    this.firstAttackUsed.add(actor.uid);
    this.firstTeamOpened.add(actor.team);
    this.updateAdvantage();
  }

  private getOpeningStrikeMod(actor: BattleUnit): { mult: number; tag: string } {
    if (!this.snapshot.coinWinner || this.firstTeamOpened.has(actor.team)) {
      return { mult: 1, tag: '' };
    }
    if (actor.team === this.snapshot.coinWinner) {
      return { mult: 0.85, tag: '1º ATAQUE -15%' };
    }
    return { mult: 1.15, tag: 'RESPOSTA +15%' };
  }

  private executeBasic(actor: BattleUnit, card: typeof CARDS[number], target: BattleUnit): void {
    let baseDmg = randRange(actor.dmgMin, actor.dmgMax);
    let critChance = actor.critChance;
    let comboTag = '';

    // Passiva Velo — Fúria das Lâminas: deals more damage the lower his HP is (up to +95%)!
    if (actor.cardId === 'velo') {
      const missingRatio = Math.max(0, Math.min(1, 1 - actor.hp / Math.max(1, actor.maxHp)));
      if (missingRatio > 0.05) {
        baseDmg = Math.round(baseDmg * (1 + missingRatio * 0.95));
        if (missingRatio >= 0.3) comboTag = 'FÚRIA DAS LÂMINAS!';
      }
    }

    // Synergy 1: Poison makes targets vulnerable to critical hits!
    if (hasStatus(target, 'veneno')) {
      critChance += 0.25 + (card.bonusVsPoisonCrit ?? 0);
      baseDmg = Math.round(baseDmg * 1.18);
      comboTag = 'Veneno + Crítico!';
    }

    // Synergy 2: Alcohol + Fire massive bonus!
    const isFireBasic =
      card.id === 'anciao' ||
      card.id === 'coiote' ||
      card.id === 'dragao_brasa' ||
      card.id === 'fenix_solar';
    if (isFireBasic && hasStatus(target, 'alcool')) {
      baseDmg = Math.round(baseDmg * (card.bonusVsAlcoholFire ?? 1.85));
      comboTag = 'EXPLOSÃO ÁLCOOL + FOGO!';
      this.emitVfx('combo_boom', actor.x, actor.z, target.x, target.z, '#FF7A2F');
      arenaAudio.playFireExplosion();
    }

    const roundCardId = actor.team === 'ally' ? this.snapshot.activeRoundCard?.id : undefined;

    // Cartas Vermelhas — Dano modifiers
    if (roundCardId === 'furia_arena') {
      baseDmg = Math.round(baseDmg * 1.08);
    } else if (roundCardId === 'primeiro_golpe' && !this.firstAttackUsed.has(actor.uid)) {
      baseDmg = Math.round(baseDmg * 1.3);
      comboTag = comboTag || 'PRIMEIRO GOLPE!';
    } else if (roundCardId === 'olho_certeiro') {
      critChance += 0.12;
    } else if (roundCardId === 'ultimo_suspiro' && actor.hp < actor.maxHp * 0.4) {
      baseDmg = Math.round(baseDmg * 1.2);
      comboTag = comboTag || 'ÚLTIMO SUSPIRO!';
    }

    const openingMod = this.getOpeningStrikeMod(actor);
    if (openingMod.mult !== 1) {
      baseDmg = Math.round(baseDmg * openingMod.mult);
      comboTag = comboTag || openingMod.tag;
    }

    const isCrit = Math.random() < Math.min(0.95, critChance);
    const critMult = roundCardId === 'olho_certeiro' ? 2.0 : 1.75;
    const finalDmg = isCrit ? Math.round(baseDmg * critMult) : baseDmg;

    this.applyDamage(target, finalDmg, isCrit, comboTag || undefined, isCrit ? '#EF4444' : '#F8FAFC', actor);
    this.emitVfx(isFireBasic ? 'fire_blast' : 'slash', actor.x, actor.z, target.x, target.z, card.accentColor);

    // Distinct per-hero basic attack SFX!
    if (card.id === 'orbela') arenaAudio.playStonePunch();
    else if (card.id === 'krik') arenaAudio.playGrasshopperHop();
    else if (card.id === 'velo') arenaAudio.playBladeSlash();
    else if (card.id === 'tartan') arenaAudio.playTurtleBite();
    else if (card.id === 'anciao') arenaAudio.playFireExplosion();
    else arenaAudio.playHit(isCrit);

    // Arena 1 Hero Basic Signature Effects!
    if (card.id === 'orbela') {
      // Soco de Pedra: pushes target back slightly!
      target.knockOffsetZ += target.team === 'enemy' ? -1.15 : 1.15;
    } else if (card.id === 'velo') {
      // Corte Duplo: applies Sangramento (Bleed) DoT!
      addStatus(target, 'sangramento', 2, 1);
      comboTag = comboTag || 'SANGRAMENTO';
    } else if (card.id === 'tartan') {
      // Mordida da Tartaruga: modest self-heal (halved in Frenzy mode)
      const healScale = this.snapshot.round >= 14 ? 0.5 : 1;
      const heal = Math.round(actor.maxHp * 0.04 * healScale);
      actor.hp = Math.min(actor.maxHp, actor.hp + heal);
      this.pushText(actor, `+${heal}`, false, true, false, '#34D399', 'CURA');
    } else if (card.id === 'escorpiao' || card.id === 'sapo_alquimico') {
      addStatus(target, 'veneno', 2, 1);
    } else if (card.id === 'barman' || card.id === 'espantalho_fogo') {
      addStatus(target, 'alcool', 2, 1);
    }

    this.snapshot.logLine = isCrit
      ? `${card.name} acertou CRÍTICO de ${finalDmg} em ${CARD_BY_ID[target.cardId].name}!`
      : `${card.name} atacou ${CARD_BY_ID[target.cardId].name} (${finalDmg}).`;
    if (comboTag) this.snapshot.lastComboTag = comboTag;
  }

  private executeSpecial(
    actor: BattleUnit,
    card: typeof CARDS[number],
    foes: BattleUnit[],
    allies: BattleUnit[],
  ): void {
    const roundCardId = actor.team === 'ally' ? this.snapshot.activeRoundCard?.id : undefined;
    let base = randRange(actor.dmgMin, actor.dmgMax);
    if (roundCardId === 'furia_arena') base = Math.round(base * 1.08);
    if (roundCardId === 'primeiro_golpe' && !this.firstAttackUsed.has(actor.uid)) base = Math.round(base * 1.3);
    if (roundCardId === 'ultimo_suspiro' && actor.hp < actor.maxHp * 0.4) base = Math.round(base * 1.2);
    if (roundCardId === 'especial_brutal') base = Math.round(base * 1.2);
    const openingMod = this.getOpeningStrikeMod(actor);
    if (openingMod.mult !== 1) base = Math.round(base * openingMod.mult);
    const spSupportMult = roundCardId === 'especial_brutal' ? 1.2 : 1;
    const spCritBonus = roundCardId === 'olho_certeiro' ? 0.12 : 0;
    const spCritOverride = roundCardId === 'olho_certeiro' ? 2.0 : null;
    this.snapshot.lastComboTag = openingMod.tag || card.specialName;

    switch (card.specialKind) {
      case 'poison_all': {
        arenaAudio.playPoison();
        for (const f of foes) {
          addStatus(f, 'veneno', 2, 1);
          this.applyDamage(f, Math.round(base * 0.72), false, 'VENENO', '#84CC16', actor);
          this.emitVfx('poison_cloud', actor.x, actor.z, f.x, f.z, '#84CC16');
        }
        this.snapshot.logLine = `${card.name} lançou ${card.specialName} em TODOS os inimigos!`;
        break;
      }
      case 'alcohol_all': {
        arenaAudio.playPoison();
        for (const f of foes) {
          addStatus(f, 'alcool', 2, 1);
          this.applyDamage(f, Math.round(base * 0.65), false, 'ÁLCOOL', '#F59E0B', actor);
          this.emitVfx('alcohol_splash', actor.x, actor.z, f.x, f.z, '#F59E0B');
        }
        this.snapshot.logLine = `${card.name} encharcou TODOS os inimigos com ÁLCOOL!`;
        break;
      }
      case 'fire_all':
      case 'dragon_breath': {
        arenaAudio.playFireExplosion();
        let triggeredAlcohol = false;
        for (const f of foes) {
          const soaked = hasStatus(f, 'alcool');
          if (soaked) triggeredAlcohol = true;
          const mult = soaked ? 1.85 : 0.85;
          const critChance = actor.critChance + spCritBonus + (hasStatus(f, 'veneno') ? 0.3 : 0);
          const isCrit = soaked || Math.random() < critChance;
          const dmg = Math.round(base * mult * (isCrit ? (spCritOverride ?? 1.45) : 1));
          addStatus(f, 'fogo', 2, 1);
          this.applyDamage(
            f,
            dmg,
            isCrit,
            soaked ? 'ÁLCOOL + FOGO!' : 'FOGO',
            '#FF6B35',
            actor,
          );
          this.emitVfx(soaked ? 'combo_boom' : 'fire_blast', actor.x, actor.z, f.x, f.z, '#FF6B35');
        }
        if (card.id === 'fenix_solar') {
          for (const a of allies) {
            const heal = Math.round(a.maxHp * 0.15 * spSupportMult);
            a.hp = Math.min(a.maxHp, a.hp + heal);
            this.pushText(a, `+${heal}`, false, true, false, '#34D399', 'RENASCER');
          }
        }
        this.snapshot.lastComboTag = triggeredAlcohol
          ? 'EXPLOSÃO ÁLCOOL + FOGO!'
          : card.specialName;
        this.snapshot.logLine = triggeredAlcohol
          ? `${card.name} detonou ÁLCOOL + FOGO em massa!`
          : `${card.name} incendiou toda a equipe rival!`;
        break;
      }
      case 'reflect_all': {
        arenaAudio.playInstrument();
        for (const f of foes) {
          addStatus(f, 'reflexo', 2, 0.35);
          this.applyDamage(f, Math.round(base * 0.9), false, 'REFLEXO 2T', '#F5C451', actor);
          this.emitVfx('reflect_wave', actor.x, actor.z, f.x, f.z, '#F5C451');
        }
        for (const a of allies) {
          addStatus(a, 'reflexo', 2, 0.3);
        }
        this.snapshot.logLine = `${card.name} tocou ${card.specialName}! Reflexo de dano por 2 turnos.`;
        break;
      }
      case 'heal_all': {
        arenaAudio.playHeal();
        for (const a of allies) {
          const heal = Math.round(a.maxHp * 0.24 * spSupportMult);
          a.hp = Math.min(a.maxHp, a.hp + heal);
          this.pushText(a, `+${heal}`, false, true, false, '#34D399', 'CURA');
          this.emitVfx('heal_ring', actor.x, actor.z, a.x, a.z, '#34D399');
        }
        if (card.id === 'alma_floresta') {
          for (const f of foes) addStatus(f, 'veneno', 2, 1);
        }
        this.snapshot.logLine = `${card.name} curou TODOS os aliados com ${card.specialName}!`;
        break;
      }
      case 'burrow_strike': {
        arenaAudio.playFireExplosion();
        const weakest = [...foes].sort((a, b) => a.hp - b.hp)[0];
        const critChance = actor.critChance + spCritBonus + (hasStatus(weakest, 'veneno') ? 0.35 : 0.15);
        const isCrit = Math.random() < critChance;
        const dmg = Math.round(base * 1.68 * (isCrit ? (spCritOverride ?? 1.65) : 1));
        this.applyDamage(weakest, dmg, isCrit, 'SUBTERRÂNEO!', '#E09F5A', actor);
        this.emitVfx('burrow_burst', weakest.x, weakest.z, weakest.x, weakest.z, '#D9A760');
        this.snapshot.logLine = `${card.name} emergiu sob ${CARD_BY_ID[weakest.cardId].name} (${dmg})!`;
        break;
      }
      case 'crit_poison_exec': {
        const poisoned = foes.find((f) => hasStatus(f, 'veneno')) ?? foes[0];
        const bonus = hasStatus(poisoned, 'veneno') ? (card.bonusVsPoisonCrit ?? 0.4) : 0;
        const isCrit = Math.random() < Math.min(0.98, actor.critChance + spCritBonus + bonus + 0.2);
        const dmg = Math.round(base * 1.55 * (isCrit ? (spCritOverride ?? 1.9) : 1));
        this.applyDamage(
          poisoned,
          dmg,
          isCrit,
          hasStatus(poisoned, 'veneno') ? 'EXECUÇÃO + VENENO!' : card.specialName,
          '#EF4444',
          actor,
        );
        this.emitVfx('slash', actor.x, actor.z, poisoned.x, poisoned.z, '#EF4444');
        arenaAudio.playHit(isCrit);
        this.snapshot.logLine = `${card.name} usou ${card.specialName} em ${CARD_BY_ID[poisoned.cardId].name} (${dmg})!`;
        break;
      }
      case 'shield_all': {
        arenaAudio.playHeal();
        for (const a of allies) {
          const sh = Math.round(a.maxHp * 0.2 * spSupportMult);
          a.shield += sh;
          addStatus(a, 'escudo', 2, sh);
          this.pushText(a, `+${sh} ESC`, false, false, false, '#60A5FA');
          this.emitVfx('heal_ring', actor.x, actor.z, a.x, a.z, '#60A5FA');
        }
        const t = foes[0];
        this.applyDamage(t, Math.round(base * 1.25), false, card.specialName, '#60A5FA', actor);
        this.snapshot.logLine = `${card.name} protegeu o time inteiro com escudos!`;
        break;
      }
      case 'soul_drain_all': {
        arenaAudio.playPoison();
        let total = 0;
        for (const f of foes) {
          const dmg = Math.round(base * 0.85);
          total += dmg;
          this.applyDamage(f, dmg, Math.random() < actor.critChance + spCritBonus, 'DRENO', '#5EEAD4', actor);
          this.emitVfx('poison_cloud', f.x, f.z, actor.x, actor.z, '#5EEAD4');
        }
        const healEach = Math.round(((total * 0.35) / Math.max(1, allies.length)) * spSupportMult);
        for (const a of allies) {
          a.hp = Math.min(a.maxHp, a.hp + healEach);
          this.pushText(a, `+${healEach}`, false, true, false, '#5EEAD4');
        }
        this.snapshot.logLine = `${card.name} drenou as almas inimigas para curar aliados!`;
        break;
      }
      case 'thunder_charge': {
        arenaAudio.playFireExplosion();
        const front = foes.slice(0, 3);
        for (const f of front) {
          const isCrit = Math.random() < actor.critChance + spCritBonus + (hasStatus(f, 'veneno') ? 0.3 : 0.1);
          this.applyDamage(f, Math.round(base * 1.18 * (isCrit ? (spCritOverride ?? 1.65) : 1)), isCrit, 'TROVÃO!', '#60A5FA', actor);
          this.emitVfx('slash', actor.x, actor.z, f.x, f.z, '#60A5FA');
        }
        this.snapshot.logLine = `${card.name} atropelou a linha de frente!`;
        break;
      }
      case 'celestial_smite': {
        arenaAudio.playHeal();
        for (const f of foes) {
          const isCrit = Math.random() < actor.critChance + spCritBonus + 0.18;
          this.applyDamage(f, Math.round(base * 1.05 * (isCrit ? (spCritOverride ?? 1.7) : 1)), isCrit, 'CELESTIAL', '#2DD4BF', actor);
          this.emitVfx('smite', f.x, f.z, f.x, f.z, '#2DD4BF');
        }
        for (const a of allies) {
          a.shield += Math.round(a.maxHp * 0.16 * spSupportMult);
          addStatus(a, 'escudo', 2, 1);
        }
        this.snapshot.logLine = `${card.name} invocou o Julgamento do Éter!`;
        break;
      }
      case 'orbela_eruption': {
        arenaAudio.playCrystalEruption();
        const shieldScale = this.snapshot.round >= 14 ? 0.5 : 1;
        const sh = Math.round(actor.maxHp * 0.15 * shieldScale * spSupportMult);
        actor.shield += sh;
        addStatus(actor, 'escudo', 2, sh);
        this.pushText(actor, `+${sh} ESC`, false, false, false, '#60A5FA', 'ESCUDO DE PEDRA');
        this.emitVfx('crystal_eruption', actor.x, actor.z, 0, actor.team === 'ally' ? -3.4 : 3.4, '#FF9E2C');
        for (const f of foes) {
          const isCrit = Math.random() < actor.critChance + spCritBonus + 0.12;
          const dmg = Math.round(base * 1.28 * (isCrit ? (spCritOverride ?? 1.55) : 1));
          addStatus(f, 'atordoado', 1, 1);
          this.applyDamage(f, dmg, isCrit, 'ATORDOADO!', '#FF9E2C', actor);
          this.emitVfx('crystal_eruption', actor.x, actor.z, f.x, f.z, '#FF7A2F');
        }
        this.snapshot.logLine = 'Orbela usou Erupção do Cristal! Todos os inimigos ficaram atordoados!';
        break;
      }
      case 'krik_leap': {
        arenaAudio.playGrasshopperLeap();
        const target =
          foes.find((f) => Math.abs(f.homeX - actor.targetX) < 0.4 && Math.abs(f.homeZ - actor.targetZ) < 0.4) ??
          [...foes].sort((a, b) => a.hp - b.hp)[0];
        const isCrit = Math.random() < actor.critChance + spCritBonus + (hasStatus(target, 'veneno') ? 0.3 : 0.25);
        const dmg = Math.round(base * 2.45 * (isCrit ? (spCritOverride ?? 1.7) : 1));
        this.applyDamage(target, dmg, isCrit, 'CHUTE DO GAFANHOTO!', '#84CC16', actor);
        this.emitVfx('leap_impact', target.x, target.z, target.x, target.z, '#A3E635');
        this.snapshot.logLine = `Krik caiu com Salto do Gafanhoto em ${CARD_BY_ID[target.cardId].name} (${dmg})!`;
        break;
      }
      case 'velo_blade_dance': {
        arenaAudio.playBladeDance();
        const missingRatio = Math.max(0, Math.min(1, 1 - actor.hp / Math.max(1, actor.maxHp)));
        const furyMult = 1 + missingRatio * 0.95;
        this.emitVfx('blade_tornado', actor.x, actor.z, 0, actor.team === 'ally' ? -2.8 : 2.8, '#BAE6FD');
        for (const f of foes) {
          const isCrit = Math.random() < actor.critChance + spCritBonus + (hasStatus(f, 'sangramento') ? 0.28 : 0.14);
          const dmg = Math.round(base * 1.35 * furyMult * (isCrit ? (spCritOverride ?? 1.7) : 1));
          addStatus(f, 'sangramento', 2, 1);
          this.applyDamage(
            f,
            dmg,
            isCrit,
            missingRatio >= 0.3 ? 'FÚRIA!' : 'DANÇA DAS LÂMINAS',
            '#38BDF8',
            actor,
          );
        }
        this.snapshot.logLine = 'Velo girou na Dança das Lâminas e cortou todos os inimigos!';
        break;
      }
      case 'tartan_shell_spin': {
        arenaAudio.playShellSpin();
        this.emitVfx('reflect_wave', actor.x, actor.z, 0, actor.team === 'ally' ? -2.6 : 2.6, '#4ADE80');
        for (const f of foes) {
          const dmg = Math.round(base * 1.12);
          this.applyDamage(f, dmg, Math.random() < actor.critChance + spCritBonus, 'CASCO!', '#4ADE80', actor);
        }
        const shieldScale = this.snapshot.round >= 14 ? 0.5 : 1;
        const sh = Math.round(actor.maxHp * 0.18 * shieldScale * spSupportMult);
        actor.shield += sh;
        addStatus(actor, 'defesa', 1, 1);
        this.pushText(actor, 'DEFESA', false, false, false, '#4ADE80');
        this.snapshot.logLine = 'Tartan usou Casco Giratório e levantou sua guarda!';
        break;
      }
      case 'elder_meteors': {
        arenaAudio.playMeteorRain();
        this.snapshot.skyFlashTimer = 1.65;
        for (const f of foes) {
          const soaked = hasStatus(f, 'alcool');
          const dmg = Math.round(base * (soaked ? 2.55 : 1.85));
          const isCrit = soaked || Math.random() < actor.critChance + spCritBonus + 0.22;
          addStatus(f, 'fogo', 3, 1.4);
          this.applyDamage(f, isCrit ? Math.round(dmg * (spCritOverride ?? 1.4)) : dmg, isCrit, 'FOGO ANTIGO!', '#FF6B1A', actor);
          this.emitVfx('meteor', f.x, f.z, f.x, f.z, '#FF7A2F');
        }
        addStatus(actor, 'cansado', 1, 1);
        this.snapshot.logLine = 'Ancião Orin invocou Chuva de Meteoros! O céu pegou fogo!';
        break;
      }
    }
  }

  private applyDamage(
    target: BattleUnit,
    amount: number,
    isCrit: boolean,
    subLabel: string | undefined,
    color: string,
    attacker: BattleUnit | null,
    isCounter = false,
    isReflected = false,
  ): void {
    if (!target.alive) return;

    // Passiva Krik — Pé Ligeiro: 28% chance to DODGE direct hits & immediately counter-attack!
    if (
      !isCounter &&
      attacker &&
      attacker.alive &&
      attacker.uid !== target.uid &&
      target.cardId === 'krik' &&
      !hasStatus(target, 'atordoado') &&
      Math.random() < 0.32
    ) {
      arenaAudio.playGrasshopperHop();
      target.animState = 'leap';
      target.animTimer = 0;
      target.animDuration = 0.42;
      this.pushText(target, 'DESVIO!', false, false, true, '#A3E635', 'PÉ LIGEIRO');
      const counterDmg = Math.max(32, Math.round(randRange(target.dmgMin, target.dmgMax) * 0.95));
      this.emitVfx('slash', target.x, target.z, attacker.x, attacker.z, '#B5E84D');
      this.applyDamage(attacker, counterDmg, false, 'CONTRA-ATAQUE!', '#B5E84D', target, true);
      return;
    }

    // Overtime Frenzy ramp starting at turn cycle 14 so tank duels can never stall forever!
    const frenzyMult = this.snapshot.round >= 14 ? 1 + (this.snapshot.round - 13) * 0.12 : 1;
    let remaining = Math.max(1, Math.round(amount * frenzyMult));
    // Passiva Orbela — Pele de Pedra: takes 18% less damage & 50% chance to gain crystal charge
    let orbelaTag: string | undefined;
    if (target.cardId === 'orbela') {
      remaining = Math.max(1, Math.round(remaining * 0.82));
      if (attacker && attacker.uid !== target.uid && target.turnCharge < 2 && Math.random() < 0.5) {
        const prevCharge = target.turnCharge;
        const targetCardId = target.team === 'ally' ? this.snapshot.activeRoundCard?.id : undefined;
        const chargeStep = targetCardId === 'cristal_carregado' ? 1.3 : 1;
        target.turnCharge = Math.min(2, target.turnCharge + chargeStep);
        if (prevCharge < 2 && target.turnCharge >= 2 && this.animators.has(target.uid)) {
          this.animPendingTaunt.add(target.uid);
        }
        orbelaTag = 'CARGA +1';
      }
    }
    // Tartan's Casco Giratório defense reduces incoming damage by 40%
    if (hasStatus(target, 'defesa')) {
      remaining = Math.max(1, Math.round(remaining * 0.6));
    }
    const displayedDmg = Math.max(1, remaining);

    // Passiva Ancião Orin — Escudo de Brasas absorbs damage BEFORE normal shield/HP
    // and reflects 30% of absorbed damage (cannot be reflected back!).
    if (!isReflected && (target.emberShield ?? 0) > 0) {
      const emberAbsorbed = Math.min(target.emberShield!, remaining);
      target.emberShield = Math.max(0, target.emberShield! - emberAbsorbed);
      remaining -= emberAbsorbed;

      if (target.emberShield === 0) {
        this.emitVfx('ember_shatter', target.x, target.z, target.x, target.z, '#FF451A');
        this.pushText(target, 'QUEBROU!', false, false, false, '#FF6B35', 'ESCUDO DE BRASAS');
      }

      if (emberAbsorbed > 0 && attacker && attacker.alive && attacker.uid !== target.uid) {
        const refDmg = Math.max(1, Math.round(emberAbsorbed * 0.3));
        this.emitVfx('ember_reflect', target.x, target.z, attacker.x, attacker.z, '#FF3B1A');
        this.applyDamage(attacker, refDmg, false, 'REFLETIDO', '#EF4444', target, true, true);
      }
    }

    if (target.shield > 0) {
      const absorbed = Math.min(target.shield, remaining);
      target.shield -= absorbed;
      remaining -= absorbed;
    }
    target.hp = Math.max(0, target.hp - remaining);
    target.hitFlash = isCrit ? 1.35 : 1;

    // Passiva Ancião Orin — Escudo de Brasas activation (first time below 60% HP, only if alive!)
    if (
      target.cardId === 'anciao' &&
      target.hp > 0 &&
      target.hp < target.maxHp * 0.6 &&
      !this.emberShieldUsed.has(target.uid)
    ) {
      this.emberShieldUsed.add(target.uid);
      target.emberShield = 600;
      target.emberShieldMax = 600;
      this.emberActivatePause = 0.95;
      this.emitVfx('ember_activate', target.x, target.z, target.x, target.z, '#FF451A');
      this.pushText(target, '+600 ESC', false, false, true, '#FF6B35', 'ESCUDO DE BRASAS');
      arenaAudio.playFireExplosion();
      this.snapshot.logLine = 'Ancião Orin ativou Escudo de Brasas! (+600 escudo, reflete 30%)';
    }

    // Dramatic freeze-frame ("ataque travado") & micro camera shake on CRITICAL hits!
    if (isCrit && displayedDmg > 0) {
      this.snapshot.hitStopTimer = Math.max(this.snapshot.hitStopTimer, 0.18);
      this.snapshot.critShakeTimer = Math.max(this.snapshot.critShakeTimer, 0.22);
    }

    // Carta Verde — Fonte da Vida (delayed auto-trigger if full HP at round start)
    if (
      target.alive &&
      target.hp > 0 &&
      target.team === 'ally' &&
      this.fonteVidaPending.has(target.uid) &&
      target.hp <= target.maxHp * 0.88
    ) {
      this.fonteVidaPending.delete(target.uid);
      const heal = Math.round(target.maxHp * 0.12);
      target.hp = Math.min(target.maxHp, target.hp + heal);
      this.pushText(target, `+${heal}`, false, true, false, '#34D399', 'FONTE DA VIDA');
      this.emitVfx('heal_ring', target.x, target.z, target.x, target.z, '#4ADE80');
    }

    if (orbelaTag) {
      this.pushText(target, 'CARGA +1', false, false, false, '#FFB020', 'PELE DE PEDRA');
    }

    const critStyle: CritStyle | undefined = isCrit
      ? attacker?.cardId === 'anciao'
        ? 'fire'
        : attacker?.cardId === 'velo'
          ? 'blood'
          : attacker?.cardId === 'orbela'
            ? 'orange'
            : attacker?.cardId === 'tartan'
              ? 'gold'
              : attacker?.cardId === 'krik'
                ? 'yellow'
                : subLabel && /VEN|ALC/i.test(subLabel)
                  ? 'poison'
                  : 'yellow'
      : undefined;

    this.pushText(
      target,
      `-${displayedDmg}`,
      isCrit,
      false,
      Boolean(subLabel && subLabel.includes('!')),
      isCrit ? '#EF4444' : color,
      subLabel,
      critStyle,
    );

    // Damage reflect mechanic (Gafanhoto Guerreiro!) — reflected damage cannot reflect back
    if (
      !isReflected &&
      attacker &&
      attacker.alive &&
      attacker.uid !== target.uid &&
      hasStatus(target, 'reflexo')
    ) {
      const reflected = Math.round(amount * 0.28);
      if (reflected > 0) {
        attacker.hp = Math.max(0, attacker.hp - reflected);
        attacker.hitFlash = 0.7;
        this.pushText(attacker, `-${reflected}`, false, false, false, '#F5C451', 'REFLEXO');
        if (attacker.hp <= 0) {
          attacker.alive = false;
          attacker.animState = 'dead';
          this.animPendingTaunt.delete(attacker.uid);
          this.animators.get(attacker.uid)?.playDying(this.snapshot.speedMult);
        }
      }
    }

    if (target.hp <= 0) {
      // Carta Verde — Não Cai Não: first ally that would die survives at 1 HP + heals 10%!
      if (
        target.team === 'ally' &&
        this.snapshot.activeRoundCard?.id === 'nao_cai_nao' &&
        !this.naoCaiNaoUsed
      ) {
        this.naoCaiNaoUsed = true;
        const rescueHeal = Math.max(1, Math.round(target.maxHp * 0.1));
        target.hp = Math.min(target.maxHp, 1 + rescueHeal);
        target.alive = true;
        this.fonteVidaPending.delete(target.uid);
        this.pushText(target, `+${rescueHeal}`, false, true, true, '#34D399', 'NÃO CAI NÃO!');
        this.emitVfx('heal_ring', target.x, target.z, target.x, target.z, '#4ADE80');
        arenaAudio.playHeal();
        return;
      }
      target.alive = false;
      target.animState = 'dead';
      this.animPendingTaunt.delete(target.uid);
      this.animators.get(target.uid)?.playDying(this.snapshot.speedMult);
      arenaAudio.playCrowdCheer();
    } else if (displayedDmg > 0) {
      const targetCtrl = this.animators.get(target.uid);
      const tPhase = this.animPhase.get(target.uid);
      if (
        targetCtrl &&
        target.animState !== 'lunge' &&
        target.animState !== 'special' &&
        tPhase !== 'taunt'
      ) {
        targetCtrl.playHit(this.snapshot.speedMult);
      }
    }
  }

  private pushText(
    unit: BattleUnit,
    text: string,
    isCrit: boolean,
    isHeal: boolean,
    isCombo: boolean,
    color: string,
    subLabel?: string,
    critStyle?: CritStyle,
  ): void {
    this.floatTexts.push({
      id: this.nextTextId++,
      uid: unit.uid,
      x: unit.screenX + (Math.random() - 0.5) * 26,
      y: unit.screenY - (isCrit ? 42 : isHeal ? 34 : 26),
      text,
      isCrit,
      isHeal,
      isCombo,
      subLabel,
      color,
      critStyle,
      createdAt: performance.now(),
    });
  }

  private emitVfx(
    kind: BattleVfxEvent['kind'],
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number,
    color: string,
  ): void {
    this.vfxQueue.push({
      id: this.nextVfxId++,
      kind,
      fromX,
      fromZ,
      toX,
      toZ,
      color,
      timestamp: performance.now(),
    });
    if (this.vfxQueue.length > 24) {
      this.vfxQueue.splice(0, this.vfxQueue.length - 24);
    }
  }

  private updateAdvantage(): void {
    const allies = this.snapshot.units.filter((u) => u.team === 'ally');
    const enemies = this.snapshot.units.filter((u) => u.team === 'enemy');
    const allyRatio =
      allies.reduce((s, u) => s + u.hp, 0) / Math.max(1, allies.reduce((s, u) => s + u.maxHp, 0));
    const enemyRatio =
      enemies.reduce((s, u) => s + u.hp, 0) / Math.max(1, enemies.reduce((s, u) => s + u.maxHp, 0));

    this.snapshot.allyAlive = allies.filter((u) => u.alive).length;
    this.snapshot.enemyAlive = enemies.filter((u) => u.alive).length;
    this.snapshot.allyAdvantage = Math.max(-1, Math.min(1, (allyRatio - enemyRatio) * 2.2));
  }

  private finishRound(winner: 'ally' | 'enemy' | 'draw'): void {
    const prevRound = this.snapshot.matchRound;
    if (winner === 'ally') this.snapshot.allyScore += 1;
    else if (winner === 'enemy') this.snapshot.enemyScore += 1;

    this.snapshot.roundWinner = winner;

    // First team to 2 round wins takes the Best-of-3 match!
    if (this.snapshot.allyScore >= 2) {
      this.finishMatch(true);
      return;
    }
    if (this.snapshot.enemyScore >= 2) {
      this.finishMatch(false);
      return;
    }

    // Otherwise pause briefly and display round banner before next round (or Round 3 DESEMPATE!)
    this.snapshot.phase = 'round_over';
    this.roundTransitionTimer = 2.15;

    const a = this.snapshot.allyScore;
    const e = this.snapshot.enemyScore;
    if (winner === 'draw') {
      this.snapshot.roundBanner = `EMPATE NO ROUND ${prevRound}! REPETINDO...`;
      this.snapshot.logLine = `Empate duplo! Placar continua ${a} a ${e}.`;
    } else if (a === 1 && e === 1) {
      this.snapshot.roundBanner = `1 a 1! ROUND 3 — DESEMPATE!`;
      this.snapshot.logLine = `Tudo empatado em 1 a 1! O 3º round decide o vencedor!`;
    } else if (winner === 'ally') {
      this.snapshot.roundBanner = `ROUND ${prevRound} — VITÓRIA! (${a} a ${e})`;
      this.snapshot.logLine = `Você venceu o Round ${prevRound}! Preparando o Round ${prevRound + 1}...`;
    } else {
      this.snapshot.roundBanner = `ROUND ${prevRound} — DERROTA! (${a} a ${e})`;
      this.snapshot.logLine = `${this.snapshot.opponentName} venceu o Round ${prevRound}! Preparando o Round ${prevRound + 1}...`;
    }

    arenaAudio.playVictory(winner === 'ally');
    arenaAudio.playCrowdCheer();
  }

  private finishMatch(won: boolean): void {
    this.snapshot.phase = won ? 'victory' : 'defeat';
    this.snapshot.roundBanner = '';

    // Exact requested competitive trophy economics!
    // Reference baseline assumes current match delta compares opponentTrophies vs player trophies.
    const diff = this.playerTrophiesAtStart - this.snapshot.opponentTrophies; // >0 means opponent has FEWER trophies!
    if (won) {
      if (diff > 15) {
        // Opponent has fewer trophies: 19..26 scaled modestly
        this.snapshot.trophyDelta = randRange(19, 26);
      } else {
        // Equal or stronger opponent: 20..25 trophies
        this.snapshot.trophyDelta = randRange(20, 25);
      }
    } else {
      if (diff > 15) {
        // Lost to a lower-trophy opponent: harsher penalty 33..42 scaled by how many fewer trophies!
        const extra = Math.min(1, diff / 65);
        const minLoss = Math.round(33 + extra * 5);
        const maxLoss = Math.round(38 + extra * 4);
        this.snapshot.trophyDelta = -randRange(Math.min(42, minLoss), Math.min(42, maxLoss));
      } else {
        // Normal loss: -29 to -32 trophies
        this.snapshot.trophyDelta = -randRange(29, 32);
      }
    }

    // No free gold every match — gold comes from Baús / Passe / Loja!
    this.snapshot.goldEarned = 0;
    this.snapshot.passXpEarned = won ? 22 : 8;

    let chestEarned: ChestTier | null = null;
    if (won) {
      const r = Math.random();
      if (r < 0.06) chestEarned = 'lendario';
      else if (r < 0.22) chestEarned = 'epico';
      else if (r < 0.5) chestEarned = 'raro';
      else chestEarned = 'comum';
    }
    this.snapshot.chestEarned = chestEarned;
    const scoreTag = `${this.snapshot.allyScore}–${this.snapshot.enemyScore}`;
    this.snapshot.logLine = won
      ? `Vitória na Melhor de 3 (${scoreTag})! A plateia vai à loucura!`
      : `Derrota na Melhor de 3 (${scoreTag}). Evolua suas cartas e tente de novo!`;
    arenaAudio.playVictory(won);
    arenaAudio.playCrowdCheer();
  }
}
