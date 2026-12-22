import { useState } from 'react';
import { ArrowUpCircle, Check, Lock, X } from 'lucide-react';
import {
  CARDS,
  CARD_BY_ID,
  CLASS_META,
  MAX_CARD_LEVEL,
  RARITY_META,
  getCardStatsAtLevel,
  getUpgradeCost,
} from '../game/data';
import type { PlayerProfile, UnitClass } from '../game/types';
import { GlbCardPortrait } from './GlbCardPortrait';

interface DeckModalProps {
  profile: PlayerProfile;
  onUpgrade: (cardId: string) => void;
  onSwapSlot: (cardId: string, slotIndex: number) => void;
  onClose: () => void;
}

const CLASS_FILTERS: Array<{ id: UnitClass | 'all'; label: string }> = [
  { id: 'all', label: 'Todas' },
  { id: 'fera', label: 'Fera' },
  { id: 'mutante', label: 'Mutante' },
  { id: 'mistica', label: 'Mística' },
  { id: 'forasteiro', label: 'Forasteiro' },
  { id: 'celestial', label: 'Celestial' },
];

export function DeckModal({ profile, onUpgrade, onSwapSlot, onClose }: DeckModalProps) {
  const [filterClass, setFilterClass] = useState<UnitClass | 'all'>('all');
  const [selectedSlot, setSelectedSlot] = useState<number>(0);

  const visibleCards = CARDS.filter(
    (c) => filterClass === 'all' || c.unitClass === filterClass,
  );

  // Detect active 5v5 combos in the player's current deck
  const deckCards = profile.deck.map((id) => CARD_BY_ID[id]).filter(Boolean);
  const hasPoison = deckCards.some((c) => c.specialKind === 'poison_all' || c.id === 'escorpiao');
  const hasCritExec = deckCards.some((c) => c.bonusVsPoisonCrit);
  const hasAlcohol = deckCards.some((c) => c.specialKind === 'alcohol_all');
  const hasFire = deckCards.some((c) => c.bonusVsAlcoholFire);
  const hasHeal = deckCards.some((c) => c.specialKind === 'heal_all' || c.specialKind === 'soul_drain_all');
  const hasReflect = deckCards.some((c) => c.specialKind === 'reflect_all');

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#060B14]/84 p-2.5 safe-pt safe-pb safe-px">
      <div className="clash-modal-shell flex max-h-[calc(100dvh-1.5rem)] w-full flex-col overflow-hidden rounded-2xl">
        {/* Header */}
        <div className="clash-modal-header flex items-center justify-between gap-2 px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="min-w-0">
            <h2 className="font-display truncate text-xl font-extrabold tracking-tight text-[#FFE48A] drop-shadow-[0_2px_2px_rgba(0,0,0,0.9)] sm:text-2xl">
              Cartas &amp; Time 5v5
            </h2>
            <p className="truncate text-[11px] font-medium text-[#C5D8F5] sm:text-xs">
              Evolua até Nv {MAX_CARD_LEVEL} · Ouro: {profile.gold.toLocaleString('pt-BR')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#F4C855] bg-[#C93B3B] text-white shadow-[0_3px_0_#6B1414] transition-transform active:translate-y-[2px] active:scale-95"
          >
            <X className="h-5 w-5 stroke-[3]" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-3 sm:space-y-5 sm:p-5">
          {/* Active 5v5 Deck Slots */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-extrabold text-[#FFE48A]">
                Seu Time Ativo (toque em um slot para trocar)
              </span>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-bold">
                {hasPoison && hasCritExec && (
                  <span className="text-[#A3E635]">Veneno + Crítico ativo</span>
                )}
                {hasAlcohol && hasFire && (
                  <span className="text-[#FB923C]">Álcool + Fogo ativo</span>
                )}
                {hasHeal && <span className="text-[#4ADE80]">Cura em Área</span>}
                {hasReflect && <span className="text-[#FDE047]">Reflexo 2T</span>}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {profile.deck.map((id, idx) => {
                const card = CARD_BY_ID[id];
                const owned = profile.cards[id];
                if (!card) return null;
                const stats = getCardStatsAtLevel(card, owned?.level ?? 1);
                const active = selectedSlot === idx;
                return (
                  <button
                    key={`${id}_${idx}`}
                    type="button"
                    onClick={() => setSelectedSlot(idx)}
                    className={`min-h-[60px] rounded-xl border-2 p-2.5 text-left transition-transform active:scale-[0.98] ${
                      active
                        ? 'border-[#FFE48A] bg-[#1E3F7A] shadow-[0_3px_0_#0A1C3C]'
                        : 'border-[#355A96] bg-[#0D1E3B] hover:border-[#F4C855]/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
                      <span className="truncate" style={{ color: RARITY_META[card.rarity].color }}>
                        {RARITY_META[card.rarity].label}
                      </span>
                      <span className="font-mono-num shrink-0 text-[#FFE48A]">
                        Nv {owned?.level ?? 1}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-xs font-extrabold text-[#FFF5E1]">
                      {card.name}
                    </div>
                    <div className="font-mono-num mt-0.5 text-[10px] text-[#B7CCE9]">
                      {stats.hp} HP ·{' '}
                      {stats.dmgMin === stats.dmgMax ? stats.dmgMin : `${stats.dmgMin}-${stats.dmgMax}`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Class Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border-2 border-[#355A96] bg-[#0B172C] p-1.5">
            {CLASS_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterClass(f.id)}
                className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-extrabold transition-transform active:scale-95 sm:min-h-[44px] ${
                  filterClass === f.id
                    ? 'clash-btn-gold text-[#2B1402]'
                    : 'border border-[#355A96]/80 bg-[#122647] text-[#CFE0FA] hover:border-[#F4C855]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Card Collection Grid */}
          <div className="grid grid-cols-1 gap-3">
            {visibleCards.map((card) => {
              const owned = profile.cards[card.id];
              const inDeck = profile.deck.includes(card.id);
              const lvl = owned?.level ?? 1;
              const stats = getCardStatsAtLevel(card, lvl);
              const upCost = getUpgradeCost(lvl);
              const canUpgrade =
                Boolean(owned) &&
                lvl < MAX_CARD_LEVEL &&
                owned.copies >= upCost.copies &&
                profile.gold >= upCost.gold;
              const rarMeta = RARITY_META[card.rarity];
              const clsMeta = CLASS_META[card.unitClass];

              return (
                <div
                  key={card.id}
                  className="flex flex-col justify-between rounded-xl border-2 p-3.5 shadow-[0_4px_0_rgba(5,12,26,0.85)] sm:p-4"
                  style={{
                    borderColor: owned ? rarMeta.border : 'rgba(148,179,224,0.22)',
                    backgroundColor: owned ? '#102447' : '#0B172C',
                    opacity: owned ? 1 : 0.78,
                  }}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2.5">
                        {card.id === 'anciao' ? (
                          <GlbCardPortrait
                            glbUrl="/models/anciao_orin.glb"
                            alt={card.name}
                            className="h-14 w-14 shrink-0 rounded-lg border-2 border-[#F4C855]/85 bg-[radial-gradient(circle_at_center,#2c446b_0%,#0d1b33_100%)] object-cover"
                          />
                        ) : (
                          card.portraitUrl && (
                            <img
                              src={card.portraitUrl}
                              alt={card.name}
                              referrerPolicy="no-referrer"
                              className="h-12 w-12 shrink-0 rounded-lg border-2 border-[#F4C855]/70 bg-[#F4EFE6] object-cover object-[14%_45%]"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                          )
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-bold">
                            <span style={{ color: rarMeta.color }}>{rarMeta.label}</span>
                            <span aria-hidden="true" className="text-[#9AB4D9]/50">
                              ·
                            </span>
                            <span style={{ color: clsMeta.color }}>{clsMeta.label}</span>
                            <span aria-hidden="true" className="text-[#9AB4D9]/50">
                              ·
                            </span>
                            <span className="text-[#B7CCE9]">Arena {card.arenaUnlock}</span>
                          </div>
                          <h3 className="mt-0.5 truncate text-base font-extrabold text-[#FFF5E1]">
                            {card.name}
                          </h3>
                        </div>
                      </div>
                      {owned ? (
                        <span className="font-mono-num shrink-0 rounded-md border border-[#F4C855]/60 bg-[#081224] px-2 py-0.5 text-xs font-extrabold text-[#FFE48A]">
                          Nv {lvl}/{MAX_CARD_LEVEL}
                        </span>
                      ) : (
                        <Lock className="h-4 w-4 shrink-0 text-[#7D95B8]" />
                      )}
                    </div>

                    <div className="font-mono-num flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-bold text-[#E6F0FF]">
                      <span>HP {stats.hp}</span>
                      <span aria-hidden="true" className="text-[#9AB4D9]/40">
                        ·
                      </span>
                      <span>
                        Dano{' '}
                        {stats.dmgMin === stats.dmgMax ? stats.dmgMin : `${stats.dmgMin}-${stats.dmgMax}`}
                      </span>
                      <span aria-hidden="true" className="text-[#9AB4D9]/40">
                        ·
                      </span>
                      <span className="text-[#FCA5A5]">Crit {Math.round(stats.critChance * 100)}%</span>
                    </div>

                    <p className="text-xs leading-relaxed text-[#D0E0F7]">
                      <strong className="text-[#FFE48A]">Especial (3T):</strong> {card.specialDesc}
                    </p>
                    {card.passiveName && card.passiveDesc && (
                      <p className="text-xs leading-relaxed text-[#BBF7D0]">
                        <strong className="text-[#4ADE80]">Passiva — {card.passiveName}:</strong>{' '}
                        {card.passiveDesc}
                      </p>
                    )}
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t-2 border-[#27477D]/70 pt-3">
                    {owned ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onUpgrade(card.id)}
                          disabled={!canUpgrade}
                          className={`flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition-transform active:scale-95 ${
                            lvl >= MAX_CARD_LEVEL
                              ? 'border-2 border-[#34D399]/50 bg-[#0F2F28] text-[#7CE0C3]'
                              : canUpgrade
                                ? 'clash-btn-gold text-[#2B1402]'
                                : 'border-2 border-[#355A96] bg-[#162C4F] text-[#9BB4D6]'
                          }`}
                        >
                          <ArrowUpCircle className="h-4 w-4 shrink-0" />
                          <span>
                            {lvl >= MAX_CARD_LEVEL
                              ? 'Nível Máx.'
                              : `Upar (${owned.copies}/${upCost.copies} · ${upCost.gold}o)`}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onSwapSlot(card.id, selectedSlot)}
                          disabled={inDeck}
                          className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold transition-transform active:scale-95 ${
                            inDeck
                              ? 'border-2 border-[#4ADE80]/60 bg-[#0F2E22] text-[#86EFAC]'
                              : 'clash-btn-blue text-[#FFF5E1]'
                          }`}
                        >
                          {inDeck ? (
                            <>
                              <Check className="h-4 w-4 shrink-0" />
                              <span>No Time</span>
                            </>
                          ) : (
                            <span>Usar Slot {selectedSlot + 1}</span>
                          )}
                        </button>
                      </>
                    ) : (
                      <span className="text-[11px] font-medium text-[#A6BCDD]">
                        Desbloqueie em Baús ou no Caldeirão Místico
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
