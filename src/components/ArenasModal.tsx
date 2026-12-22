import { Check, Diamond, Eye, Lock, Trophy, X } from 'lucide-react';
import { ARENAS } from '../game/data';
import type { PlayerProfile } from '../game/types';

interface ArenasModalProps {
  profile: PlayerProfile;
  previewArenaId: number;
  onPreviewArena: (id: number) => void;
  onClaimArena: (id: number) => void;
  onClose: () => void;
}

export function ArenasModal({
  profile,
  previewArenaId,
  onPreviewArena,
  onClaimArena,
  onClose,
}: ArenasModalProps) {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#060B14]/84 p-2.5 safe-pt safe-pb safe-px">
      <div className="clash-modal-shell flex max-h-[calc(100dvh-1.5rem)] w-full flex-col overflow-hidden rounded-2xl">
        <div className="clash-modal-header flex items-center justify-between gap-2 px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="min-w-0">
            <h2 className="font-display truncate text-xl font-extrabold tracking-tight text-[#FFE48A] drop-shadow-[0_2px_2px_rgba(0,0,0,0.9)] sm:text-2xl">
              10 Arenas Competitivas
            </h2>
            <p className="truncate text-[11px] font-medium text-[#C5D8F5] sm:text-xs">
              +500 troféus por arena · Veja qualquer arena ao vivo em 3D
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

        <div className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-5">
          <div className="grid grid-cols-1 gap-3">
            {ARENAS.map((arena) => {
              const unlocked = profile.trophies >= arena.trophiesRequired;
              const claimed = profile.claimedArenaRewards.includes(arena.id);
              const isViewing = previewArenaId === arena.id;

              return (
                <div
                  key={arena.id}
                  className={`flex flex-col justify-between rounded-2xl border-2 p-4 shadow-[0_4px_0_#071226] ${
                    isViewing
                      ? 'border-[#FFE48A] bg-[#163160]'
                      : 'border-[#355A96] bg-[#0D1E3B]'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="font-mono-num text-xs font-extrabold"
                        style={{ color: arena.accentColor }}
                      >
                        Arena {arena.id}
                      </span>
                      <span className="font-mono-num flex items-center gap-1 text-xs font-semibold text-[#D0E0F7]">
                        {unlocked ? (
                          <Trophy className="h-3.5 w-3.5 text-[#FFE48A]" />
                        ) : (
                          <Lock className="h-3.5 w-3.5 text-[#8AA4CC]" />
                        )}
                        {arena.trophiesRequired} troféus
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold text-[#FFF5E1]">{arena.name}</h3>
                    <p className="text-xs leading-relaxed text-[#C2D6F2]">{arena.description}</p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t-2 border-[#27477D]/70 pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        onPreviewArena(arena.id);
                        onClose();
                      }}
                      className="clash-btn-blue flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold text-[#FFF5E1] transition-transform active:scale-95"
                    >
                      <Eye className="h-4 w-4 shrink-0" />
                      <span>Ver em 3D</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onClaimArena(arena.id)}
                      disabled={!unlocked || claimed}
                      className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold transition-transform active:scale-95 ${
                        claimed
                          ? 'border-2 border-[#4ADE80]/60 bg-[#0F2E22] text-[#86EFAC]'
                          : unlocked
                            ? 'clash-btn-gold text-[#2B1402]'
                            : 'border-2 border-[#27477D] bg-[#122442] text-[#7D95B8]'
                      }`}
                    >
                      {claimed ? (
                        <>
                          <Check className="h-4 w-4 shrink-0" />
                          <span>Coletado</span>
                        </>
                      ) : (
                        <>
                          <Diamond className="h-4 w-4 shrink-0" />
                          <span className="font-mono-num">+{arena.diamondReward}</span>
                        </>
                      )}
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
