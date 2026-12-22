import { useState } from 'react';
import { Flame, Sparkles, X } from 'lucide-react';
import {
  CARD_BY_ID,
  CAULDRON_ESSENCE_COST,
  CAULDRON_GOLD_COST,
  CLASS_META,
  RARITY_META,
} from '../game/data';
import type { PlayerProfile } from '../game/types';

interface CauldronModalProps {
  profile: PlayerProfile;
  onBrew: () => { cardId: string; copies: number; isNew: boolean } | null;
  onClose: () => void;
}

export function CauldronModal({ profile, onBrew, onClose }: CauldronModalProps) {
  const [brewing, setBrewing] = useState(false);
  const [result, setResult] = useState<{ cardId: string; copies: number; isNew: boolean } | null>(null);

  const canBrew =
    profile.gold >= CAULDRON_GOLD_COST && profile.essence >= CAULDRON_ESSENCE_COST && !brewing;

  const handleBrewClick = () => {
    if (!canBrew) return;
    setBrewing(true);
    setResult(null);
    window.setTimeout(() => {
      const brewed = onBrew();
      setResult(brewed);
      setBrewing(false);
    }, 950);
  };

  const card = result ? CARD_BY_ID[result.cardId] : null;

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#060B14]/84 p-2.5 safe-pt safe-pb safe-px">
      <div className="clash-modal-shell flex max-h-[calc(100dvh-1.5rem)] w-full flex-col overflow-hidden rounded-2xl">
        <div className="clash-modal-header flex items-center justify-between gap-2 px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="min-w-0">
            <h2 className="font-display truncate text-xl font-extrabold tracking-tight text-[#FFE48A] drop-shadow-[0_2px_2px_rgba(0,0,0,0.9)] sm:text-2xl">
              Caldeirão Místico
            </h2>
            <p className="truncate text-[11px] font-medium text-[#C5D8F5] sm:text-xs">
              Invoque criaturas raras, épicas, lendárias, míticas e ancestrais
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

        <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 text-center sm:space-y-5 sm:p-6">
          {/* Animated Cauldron Illustration */}
          <div className="relative mx-auto flex h-32 w-32 items-center justify-center sm:h-44 sm:w-44">
            <div className="absolute inset-3 rounded-full bg-[#2DD4BF]/14" />
            {/* Bubbles rising */}
            <div
              className={`absolute left-8 top-10 h-2.5 w-2.5 rounded-full bg-[#4EE1B8] sm:left-12 sm:top-14 sm:h-3 sm:w-3 ${brewing ? 'animate-bubble' : 'opacity-65'}`}
            />
            <div
              className={`absolute right-8 top-12 h-3 w-3 rounded-full bg-[#F5B041] sm:right-12 sm:top-16 sm:h-4 sm:w-4 ${brewing ? 'animate-bubble' : 'opacity-55'}`}
              style={{ animationDelay: '0.35s' }}
            />
            <div
              className={`absolute left-14 top-8 h-2 w-2 rounded-full bg-[#A688FA] sm:left-20 sm:top-12 sm:h-2.5 sm:w-2.5 ${brewing ? 'animate-bubble' : 'opacity-55'}`}
              style={{ animationDelay: '0.7s' }}
            />

            <svg viewBox="0 0 120 120" className="relative h-28 w-28 sm:h-36 sm:w-36" aria-hidden="true">
              <ellipse cx="60" cy="40" rx="36" ry="12" fill="#1F2937" />
              <ellipse
                cx="60"
                cy="40"
                rx="30"
                ry="8"
                fill={brewing ? '#F5B041' : '#2DD4BF'}
              />
              <path
                d="M22 44 C20 82 36 102 60 102 C84 102 100 82 98 44 Z"
                fill="#111827"
                stroke="#4B5563"
                strokeWidth="3"
              />
              <circle cx="42" cy="102" r="6" fill="#1F2937" />
              <circle cx="78" cy="102" r="6" fill="#1F2937" />
              <path d="M36 62 Q60 76 84 62" stroke="#374151" strokeWidth="3" fill="none" />
            </svg>
          </div>

          {card && result && (
            <div
              className="mx-auto max-w-sm rounded-2xl border-2 p-4 text-center shadow-[0_4px_0_rgba(5,12,26,0.85)]"
              style={{
                borderColor: RARITY_META[card.rarity].border,
                backgroundColor: '#0D1E3B',
              }}
            >
              <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs font-extrabold">
                <span style={{ color: RARITY_META[card.rarity].color }}>
                  {RARITY_META[card.rarity].label}
                </span>
                <span aria-hidden="true" className="text-[#9AB4D9]/50">
                  ·
                </span>
                <span style={{ color: CLASS_META[card.unitClass].color }}>
                  {CLASS_META[card.unitClass].label}
                </span>
                {result.isNew && (
                  <span className="text-[#FFE48A]">· NOVA CARTA!</span>
                )}
              </div>
              <div className="font-display mt-1 text-2xl font-extrabold text-[#FFF5E1]">
                {card.name}
              </div>
              <div className="mt-1 text-xs font-medium text-[#D0E0F7]">
                {result.isNew ? 'Adicionada à sua coleção!' : `+${result.copies} cópias para evoluir`}
              </div>
            </div>
          )}

          {/* Resources + Brew CTA */}
          <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-semibold text-[#D0E0F7]">
            <span>
              Seu Ouro: <strong className="font-mono-num text-[#FFE48A]">{profile.gold}</strong>
            </span>
            <span aria-hidden="true" className="text-[#9AB4D9]/40">
              ·
            </span>
            <span>
              Sua Essência: <strong className="font-mono-num text-[#5EEAD4]">{profile.essence}</strong>
            </span>
          </div>

          <button
            type="button"
            onClick={handleBrewClick}
            disabled={!canBrew}
            className={`inline-flex min-h-[48px] w-full flex-wrap items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-extrabold transition-transform active:scale-95 ${
              canBrew
                ? 'clash-btn-gold text-[#2B1402]'
                : 'border-2 border-[#355A96] bg-[#162C4F] text-[#9BB4D6]'
            }`}
          >
            {brewing ? (
              <>
                <Flame className="h-4 w-4 shrink-0" />
                <span>Invocando...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>
                  Invocar ({CAULDRON_GOLD_COST} Ouro + {CAULDRON_ESSENCE_COST} Essência)
                </span>
              </>
            )}
          </button>

          {/* Transparent rarity odds */}
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t-2 border-[#27477D]/70 pt-3.5 text-[11px] font-bold text-[#A6BCDD]">
            <span>Chances:</span>
            {Object.values(RARITY_META).map((r) => (
              <span key={r.label} style={{ color: r.color }}>
                {r.label} {r.chanceLabel}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
