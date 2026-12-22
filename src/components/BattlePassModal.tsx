import { Check, Diamond, Lock, X } from 'lucide-react';
import { BATTLE_PASS_DIAMOND_COST, BATTLE_PASS_TIERS } from '../game/data';
import type { PlayerProfile } from '../game/types';

interface BattlePassModalProps {
  profile: PlayerProfile;
  onUnlockPremium: () => void;
  onClaim: (tierNum: number, track: 'free' | 'premium') => void;
  onClose: () => void;
}

export function BattlePassModal({
  profile,
  onUnlockPremium,
  onClaim,
  onClose,
}: BattlePassModalProps) {
  const canAfford = profile.diamonds >= BATTLE_PASS_DIAMOND_COST;

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#060B14]/84 p-2.5 safe-pt safe-pb safe-px">
      <div className="clash-modal-shell flex max-h-[calc(100dvh-1.5rem)] w-full flex-col overflow-hidden rounded-2xl">
        <div className="clash-modal-header flex items-center justify-between gap-2 px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="min-w-0">
            <h2 className="font-display truncate text-xl font-extrabold tracking-tight text-[#FFE48A] drop-shadow-[0_2px_2px_rgba(0,0,0,0.9)] sm:text-2xl">
              Passe de Batalha
            </h2>
            <p className="truncate text-[11px] font-medium text-[#C5D8F5] sm:text-xs">
              XP atual: <span className="font-mono-num font-bold text-[#FFE48A]">{profile.battlePassXp}</span> · Ganhe Diamantes nas arenas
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
          {/* Premium unlock banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#F4C855] bg-[#163160] p-4 shadow-[0_4px_0_#0A1A36]">
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-[#FFE48A]">
                {profile.battlePassPremium ? 'Passe Premium Ativo' : 'Desbloquear Passe Premium'}
              </h3>
              <p className="mt-0.5 text-xs text-[#D0E0F7]">
                {profile.battlePassPremium
                  ? 'Todas as recompensas douradas estão liberadas conforme você acumula XP.'
                  : 'Use Diamantes conquistados nas arenas para liberar Baús Lendários e Diamantes extras.'}
              </p>
            </div>
            {!profile.battlePassPremium && (
              <button
                type="button"
                onClick={onUnlockPremium}
                disabled={!canAfford}
                className={`flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-5 text-xs font-extrabold transition-transform active:scale-95 ${
                  canAfford
                    ? 'clash-btn-gold text-[#2B1402]'
                    : 'border-2 border-[#355A96] bg-[#162C4F] text-[#9BB4D6]'
                }`}
              >
                <Diamond className="h-4 w-4 shrink-0" />
                <span className="font-mono-num">{BATTLE_PASS_DIAMOND_COST} Diamantes</span>
              </button>
            )}
          </div>

          {/* Tiers table */}
          <div className="space-y-2.5">
            {BATTLE_PASS_TIERS.map((tier) => {
              const unlocked = profile.battlePassXp >= tier.xpRequired;
              const freeClaimed = profile.claimedFreeTiers.includes(tier.tier);
              const premClaimed = profile.claimedPremiumTiers.includes(tier.tier);
              return (
                <div
                  key={tier.tier}
                  className="grid grid-cols-1 gap-2 rounded-xl border-2 border-[#355A96] bg-[#0D1E3B] p-3"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="font-mono-num text-sm font-extrabold text-[#FFE48A]">
                      Nível {tier.tier}
                    </div>
                    <div className="font-mono-num text-[11px] font-semibold text-[#A6BCDD]">
                      {tier.xpRequired} XP
                    </div>
                  </div>

                  {/* Free track */}
                  <button
                    type="button"
                    onClick={() => onClaim(tier.tier, 'free')}
                    disabled={!unlocked || freeClaimed}
                    className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border-2 px-3 py-2 text-left text-xs font-extrabold transition-transform active:scale-[0.98] ${
                      freeClaimed
                        ? 'border-[#4ADE80]/60 bg-[#0F2E22] text-[#86EFAC]'
                        : unlocked
                          ? 'clash-btn-blue text-[#FFF5E1]'
                          : 'border-[#27477D] bg-[#0B172C] text-[#7D95B8]'
                    }`}
                  >
                    <span className="min-w-0 truncate">{tier.freeReward.label}</span>
                    {freeClaimed ? (
                      <Check className="h-4 w-4 shrink-0" />
                    ) : (
                      <span className="shrink-0 text-[10px] uppercase tracking-wide">Grátis</span>
                    )}
                  </button>

                  {/* Premium track */}
                  <button
                    type="button"
                    onClick={() => onClaim(tier.tier, 'premium')}
                    disabled={!unlocked || !profile.battlePassPremium || premClaimed}
                    className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border-2 px-3 py-2 text-left text-xs font-extrabold transition-transform active:scale-[0.98] ${
                      premClaimed
                        ? 'border-[#4ADE80]/60 bg-[#0F2E22] text-[#86EFAC]'
                        : unlocked && profile.battlePassPremium
                          ? 'clash-btn-gold text-[#2B1402]'
                          : 'border-[#27477D] bg-[#0B172C] text-[#7D95B8]'
                    }`}
                  >
                    <span className="min-w-0 truncate">{tier.premiumReward.label}</span>
                    {premClaimed ? (
                      <Check className="h-4 w-4 shrink-0" />
                    ) : !profile.battlePassPremium ? (
                      <Lock className="h-4 w-4 shrink-0" />
                    ) : (
                      <span className="shrink-0 text-[10px] uppercase tracking-wide">Premium</span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
