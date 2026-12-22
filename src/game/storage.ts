import {
  ARENAS,
  BATTLE_PASS_TIERS,
  BATTLE_PASS_DIAMOND_COST,
  CARDS,
  CARD_BY_ID,
  CAULDRON_ESSENCE_COST,
  CAULDRON_GOLD_COST,
  CHEST_META,
  MAX_CARD_LEVEL,
  RARITY_META,
  getArenaForTrophies,
  getUpgradeCost,
} from './data';
import type { ChestReward, ChestTier, OwnedCard, PlayerProfile, Rarity } from './types';

const STORAGE_KEY = 'arenas_do_eter_profile_v1';

export function createInitialProfile(): PlayerProfile {
  const starterDeck = ['orbela', 'krik', 'velo', 'tartan', 'anciao'];
  const extraOwned = ['pistoleiro', 'escorpiao', 'topeira', 'barman', 'coiote'];
  const cards: Record<string, OwnedCard> = {};
  for (const id of [...starterDeck, ...extraOwned]) {
    cards[id] = { cardId: id, level: 1, copies: 1 };
  }
  return {
    playerName: 'Você',
    trophies: 8,
    highestArena: 1,
    gold: 260,
    diamonds: 65,
    essence: 35,
    battlePassPremium: false,
    battlePassXp: 15,
    claimedFreeTiers: [],
    claimedPremiumTiers: [],
    claimedArenaRewards: [1],
    deck: starterDeck,
    cards,
    chests: {
      comum: 2,
      raro: 1,
      epico: 0,
      lendario: 0,
    },
    wins: 0,
    losses: 0,
  };
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialProfile();
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const base = createInitialProfile();
    const cards =
      parsed.cards && Object.keys(parsed.cards).length >= 5
        ? { ...parsed.cards }
        : { ...base.cards };

    // Ensure the 5 signature Arena 1 heroes (Orbela, Krik, Velo, Tartan, Ancião) are unlocked
    const heroIds = ['orbela', 'krik', 'velo', 'tartan', 'anciao'];
    let hadAllHeroes = true;
    for (const id of heroIds) {
      if (!cards[id]) {
        hadAllHeroes = false;
        cards[id] = { cardId: id, level: 1, copies: 1 };
      }
    }

    const deck =
      hadAllHeroes && Array.isArray(parsed.deck) && parsed.deck.length === 5
        ? [...parsed.deck]
        : [...heroIds];

    return {
      ...base,
      ...parsed,
      cards,
      deck,
      chests: {
        ...base.chests,
        ...(parsed.chests ?? {}),
      },
      claimedFreeTiers: Array.isArray(parsed.claimedFreeTiers) ? parsed.claimedFreeTiers : [],
      claimedPremiumTiers: Array.isArray(parsed.claimedPremiumTiers) ? parsed.claimedPremiumTiers : [],
      claimedArenaRewards: Array.isArray(parsed.claimedArenaRewards) ? parsed.claimedArenaRewards : [1],
    };
  } catch {
    return createInitialProfile();
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage errors
  }
}

function pickWeightedRarity(weights: Record<Rarity, number>): Rarity {
  const entries = (Object.entries(weights) as Array<[Rarity, number]>).filter(([, w]) => w > 0);
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  let r = Math.random() * total;
  for (const [rarity, weight] of entries) {
    r -= weight;
    if (r <= 0) return rarity;
  }
  return entries[0]?.[0] ?? 'comum';
}

function randInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

export function openChest(
  profile: PlayerProfile,
  tier: ChestTier,
): { profile: PlayerProfile; reward: ChestReward } | null {
  if ((profile.chests[tier] || 0) <= 0) return null;
  const meta = CHEST_META[tier];
  const next: PlayerProfile = {
    ...profile,
    cards: { ...profile.cards },
    chests: { ...profile.chests, [tier]: profile.chests[tier] - 1 },
  };

  const gold = randInt(meta.goldMin, meta.goldMax);
  const essence = randInt(meta.essenceMin, meta.essenceMax);
  next.gold += gold;
  next.essence += essence;

  const ownedIds = Object.keys(next.cards);
  const unownedPool = CARDS.filter((c) => {
    if (next.cards[c.id]) return false;
    if (!meta.allowMythic && c.rarity === 'mitica') return false;
    if (!meta.allowAncestral && c.rarity === 'ancestral') return false;
    return true;
  });

  const dropped: ChestReward['cards'] = [];

  for (let i = 0; i < meta.cardStacks; i++) {
    const canDropNew = unownedPool.length > 0 && Math.random() < meta.newCardChance;
    if (canDropNew) {
      const targetRarity = pickWeightedRarity(meta.weights);
      const matchingNew = unownedPool.filter((c) => c.rarity === targetRarity);
      const pick =
        matchingNew.length > 0
          ? matchingNew[Math.floor(Math.random() * matchingNew.length)]
          : unownedPool[Math.floor(Math.random() * unownedPool.length)];
      const idx = unownedPool.indexOf(pick);
      if (idx !== -1) unownedPool.splice(idx, 1);

      next.cards[pick.id] = { cardId: pick.id, level: 1, copies: 0 };
      ownedIds.push(pick.id);
      dropped.push({ cardId: pick.id, copies: 1, isNew: true });
    } else {
      const targetRarity = pickWeightedRarity(meta.weights);
      const ownedOfRarity = ownedIds
        .map((id) => CARD_BY_ID[id])
        .filter((c) => c && c.rarity === targetRarity);
      const pool = ownedOfRarity.length > 0 ? ownedOfRarity : ownedIds.map((id) => CARD_BY_ID[id]).filter(Boolean);
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      const copies = tier === 'comum' ? 1 : tier === 'raro' ? randInt(1, 2) : randInt(2, 3);
      const current = next.cards[chosen.id] ?? { cardId: chosen.id, level: 1, copies: 0 };
      next.cards[chosen.id] = { ...current, copies: current.copies + copies };
      dropped.push({ cardId: chosen.id, copies, isNew: false });
    }
  }

  saveProfile(next);
  return { profile: next, reward: { tier, gold, essence, cards: dropped } };
}

export function buyChestWithDiamonds(profile: PlayerProfile, tier: ChestTier): PlayerProfile | null {
  const cost = CHEST_META[tier].buyDiamonds;
  if (profile.diamonds < cost) return null;
  const next: PlayerProfile = {
    ...profile,
    diamonds: profile.diamonds - cost,
    chests: { ...profile.chests, [tier]: (profile.chests[tier] || 0) + 1 },
  };
  saveProfile(next);
  return next;
}

export function brewCauldron(
  profile: PlayerProfile,
): { profile: PlayerProfile; cardId: string; copies: number; isNew: boolean } | null {
  if (profile.gold < CAULDRON_GOLD_COST || profile.essence < CAULDRON_ESSENCE_COST) {
    return null;
  }

  const weights: Record<Rarity, number> = {
    comum: RARITY_META.comum.dropWeight * 0.55,
    raro: RARITY_META.raro.dropWeight * 0.9,
    epico: RARITY_META.epico.dropWeight * 1.15,
    lendaria: RARITY_META.lendaria.dropWeight * 2.2,
    mitica: RARITY_META.mitica.dropWeight * 3.5,
    ancestral: RARITY_META.ancestral.dropWeight * 3.0,
  };

  const targetRarity = pickWeightedRarity(weights);
  const candidates = CARDS.filter((c) => c.rarity === targetRarity);
  // Strongly prefer unowned cards inside chosen rarity for fun discovery!
  const unowned = candidates.filter((c) => !profile.cards[c.id]);
  const pool = unowned.length > 0 && Math.random() < 0.72 ? unowned : candidates;
  const chosen = pool[Math.floor(Math.random() * pool.length)] ?? CARDS[0];

  const isNew = !profile.cards[chosen.id];
  const copies = isNew ? 1 : chosen.rarity === 'comum' ? 3 : chosen.rarity === 'raro' ? 2 : 1;

  const next: PlayerProfile = {
    ...profile,
    gold: profile.gold - CAULDRON_GOLD_COST,
    essence: profile.essence - CAULDRON_ESSENCE_COST,
    cards: { ...profile.cards },
  };

  if (isNew) {
    next.cards[chosen.id] = { cardId: chosen.id, level: 1, copies: 0 };
  } else {
    const existing = next.cards[chosen.id];
    next.cards[chosen.id] = { ...existing, copies: existing.copies + copies };
  }

  saveProfile(next);
  return { profile: next, cardId: chosen.id, copies, isNew };
}

export function upgradeCard(profile: PlayerProfile, cardId: string): PlayerProfile | null {
  const owned = profile.cards[cardId];
  if (!owned || owned.level >= MAX_CARD_LEVEL) return null;
  const cost = getUpgradeCost(owned.level);
  if (owned.copies < cost.copies || profile.gold < cost.gold) return null;

  const next: PlayerProfile = {
    ...profile,
    gold: profile.gold - cost.gold,
    cards: {
      ...profile.cards,
      [cardId]: {
        ...owned,
        level: owned.level + 1,
        copies: owned.copies - cost.copies,
      },
    },
  };
  saveProfile(next);
  return next;
}

export function toggleDeckCard(profile: PlayerProfile, cardId: string, replaceSlot?: number): PlayerProfile {
  if (!profile.cards[cardId]) return profile;
  if (profile.deck.includes(cardId)) return profile;
  const nextDeck = [...profile.deck];
  const idx = replaceSlot !== undefined && replaceSlot >= 0 && replaceSlot < 5 ? replaceSlot : 4;
  nextDeck[idx] = cardId;
  const next = { ...profile, deck: nextDeck };
  saveProfile(next);
  return next;
}

export function buyBattlePassPremium(profile: PlayerProfile): PlayerProfile | null {
  if (profile.battlePassPremium || profile.diamonds < BATTLE_PASS_DIAMOND_COST) return null;
  const next: PlayerProfile = {
    ...profile,
    diamonds: profile.diamonds - BATTLE_PASS_DIAMOND_COST,
    battlePassPremium: true,
  };
  saveProfile(next);
  return next;
}

export function claimPassReward(
  profile: PlayerProfile,
  tierNum: number,
  track: 'free' | 'premium',
): PlayerProfile | null {
  const tier = BATTLE_PASS_TIERS.find((t) => t.tier === tierNum);
  if (!tier || profile.battlePassXp < tier.xpRequired) return null;
  if (track === 'premium' && !profile.battlePassPremium) return null;

  const claimedList = track === 'free' ? profile.claimedFreeTiers : profile.claimedPremiumTiers;
  if (claimedList.includes(tierNum)) return null;

  const reward = track === 'free' ? tier.freeReward : tier.premiumReward;
  const next: PlayerProfile = {
    ...profile,
    chests: { ...profile.chests },
    claimedFreeTiers: track === 'free' ? [...profile.claimedFreeTiers, tierNum] : profile.claimedFreeTiers,
    claimedPremiumTiers: track === 'premium' ? [...profile.claimedPremiumTiers, tierNum] : profile.claimedPremiumTiers,
  };

  if (reward.kind === 'gold') next.gold += reward.amount;
  if (reward.kind === 'diamonds') next.diamonds += reward.amount;
  if (reward.kind === 'essence') next.essence += reward.amount;
  if (reward.kind === 'chest' && reward.chestTier) {
    next.chests[reward.chestTier] = (next.chests[reward.chestTier] || 0) + reward.amount;
  }

  saveProfile(next);
  return next;
}

export function claimArenaReward(profile: PlayerProfile, arenaId: number): PlayerProfile | null {
  const arena = ARENAS.find((a) => a.id === arenaId);
  if (!arena) return null;
  if (profile.trophies < arena.trophiesRequired) return null;
  if (profile.claimedArenaRewards.includes(arenaId)) return null;

  const next: PlayerProfile = {
    ...profile,
    diamonds: profile.diamonds + arena.diamondReward,
    claimedArenaRewards: [...profile.claimedArenaRewards, arenaId],
  };
  saveProfile(next);
  return next;
}

export function applyBattleResult(
  profile: PlayerProfile,
  won: boolean,
  trophyDelta: number,
  goldEarned: number,
  chestEarned: ChestTier | null,
  passXpEarned: number,
): PlayerProfile {
  const newTrophies = Math.max(0, profile.trophies + trophyDelta);
  const currentArena = getArenaForTrophies(newTrophies);
  const next: PlayerProfile = {
    ...profile,
    trophies: newTrophies,
    highestArena: Math.max(profile.highestArena, currentArena.id),
    gold: profile.gold + goldEarned,
    essence: profile.essence + (won ? 8 : 3),
    battlePassXp: profile.battlePassXp + passXpEarned,
    wins: profile.wins + (won ? 1 : 0),
    losses: profile.losses + (won ? 0 : 1),
    chests: { ...profile.chests },
  };
  if (chestEarned) {
    next.chests[chestEarned] = (next.chests[chestEarned] || 0) + 1;
  }
  saveProfile(next);
  return next;
}
