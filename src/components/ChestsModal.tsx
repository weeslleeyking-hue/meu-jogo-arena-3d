import { useState } from 'react';
import { Diamond, PackageOpen, X } from 'lucide-react';
import { CARD_BY_ID, CHEST_META, RARITY_META } from '../game/data';
import type { ChestReward, ChestTier, PlayerProfile } from '../game/types';

interface ChestsModalProps {
  profile: PlayerProfile;
  onOpenChest: (tier: ChestTier) => ChestReward | null;
  onBuyChest: (tier: ChestTier) => void;
  onClose: () => void;
}

const TIERS: ChestTier[] = ['comum', 'raro', 'epico', 'lendario'];

export function ChestsModal({ profile, onOpenChest, onBuyChest, onClose }: ChestsModalProps) {
  const [reward, setReward] = useState<ChestReward | null>(null);

  const handleOpen = (tier: ChestTier) => {
    const res = onOpenChest(tier);
    if (res) setReward(res);
  };

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#060B14]/84 p-2.5 safe-pt safe-pb safe-px">
      <div className="clash-modal-shell flex max-h-[calc(100dvh-1.5rem)] w-full flex-col overflow-hidden rounded-2xl">
        <div className="clash-modal-header flex items-center justify-between gap-2 px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="min-w-0">
            <h2 className="font-display truncate text-xl font-extrabold tracking-tight text-[#FFE48A] drop-shadow-[0_2px_2px_rgba(0,0,0,0.9)] sm:text-2xl">
              Baús &amp; Loja
            </h2>
            <p className="truncate text-[11px] font-medium text-[#C5D8F5] sm:text-xs">
              Baú Comum: 30–120 Ouro, 3 cartas, 2% carta nova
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
          {/* Opened reward showcase */}
          {reward && (
            <div className="space-y-3 rounded-2xl border-2 border-[#F4C855] bg-[#163160] p-4 shadow-[0_5px_0_#0A1A36]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-lg font-extrabold text-[#FFE48A] sm:text-xl">
                  {CHEST_META[reward.tier].label} aberto!
                </h3>
                <div className="font-mono-num flex flex-wrap items-center gap-3 text-sm font-extrabold">
                  <span className="text-[#FFE48A]">+{reward.gold} Ouro</span>
                  <span className="text-[#5EEAD4]">+{reward.essence} Essência</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {reward.cards.map((drop, i) => {
                  const card = CARD_BY_ID[drop.cardId];
                  if (!card) return null;
                  return (
                    <div
                      key={`${drop.cardId}_${i}`}
                      className="rounded-xl border-2 p-3 text-center"
                      style={{
                        borderColor: RARITY_META[card.rarity].border,
                        backgroundColor: '#0B172C',
                      }}
                    >
                      <div
                        className="text-[10px] font-extrabold"
                        style={{ color: RARITY_META[card.rarity].color }}
                      >
                        {drop.isNew ? 'NOVA!' : RARITY_META[card.rarity].label}
                      </div>
                      <div className="mt-0.5 truncate text-xs font-extrabold text-[#FFF5E1]">
                        {card.name}
                      </div>
                      <div className="font-mono-num mt-0.5 text-[11px] font-bold text-[#FFE48A]">
                        +{drop.copies} {drop.copies === 1 ? 'cópia' : 'cópias'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Chest Inventory Grid */}
          <div className="grid grid-cols-1 gap-3">
            {TIERS.map((tier) => {
              const meta = CHEST_META[tier];
              const count = profile.chests[tier] || 0;
              const canBuy = profile.diamonds >= meta.buyDiamonds;
              return (
                <div
                  key={tier}
                  className="flex flex-col justify-between rounded-2xl border-2 border-[#355A96] bg-[#0D1E3B] p-4 shadow-[0_4px_0_#071226]"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-extrabold" style={{ color: meta.color }}>
                        {meta.label}
                      </h3>
                      <span className="font-mono-num rounded-md border border-[#F4C855]/60 bg-[#081224] px-2.5 py-0.5 text-xs font-extrabold text-[#FFF5E1]">
                        x{count}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-[#D0E0F7]">
                      Ouro: <span className="font-mono-num font-bold">{meta.goldMin}–{meta.goldMax}</span> ·{' '}
                      <span className="font-mono-num font-bold">{meta.cardStacks}</span> cartas · Nova:{' '}
                      <span className="font-mono-num font-bold">{Math.round(meta.newCardChance * 100)}%</span>
                    </p>
                    <p className="text-[11px] text-[#9BB4D6]">
                      {meta.allowAncestral
                        ? 'Pode conter Míticas e Ancestrais'
                        : meta.allowMythic
                          ? 'Pode conter Míticas (sem Ancestrais)'
                          : 'Comum 90% · Raro 40% · Épico 18% · Lendária 3%'}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpen(tier)}
                      disabled={count <= 0}
                      className={`flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition-transform active:scale-95 ${
                        count > 0
                          ? 'clash-btn-gold text-[#2B1402]'
                          : 'border-2 border-[#355A96] bg-[#162C4F] text-[#9BB4D6]'
                      }`}
                    >
                      <PackageOpen className="h-4 w-4 shrink-0" />
                      <span>Abrir ({count})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onBuyChest(tier)}
                      disabled={!canBuy}
                      className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-xl px-3.5 text-xs font-extrabold transition-transform active:scale-95 ${
                        canBuy
                          ? 'clash-btn-blue text-[#BAE6FD]'
                          : 'border-2 border-[#27477D] bg-[#122442] text-[#7D95B8]'
                      }`}
                    >
                      <Diamond className="h-4 w-4 shrink-0" />
                      <span className="font-mono-num">{meta.buyDiamonds}</span>
                    </button>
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
