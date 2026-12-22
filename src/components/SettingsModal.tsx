import { Music, Smartphone, Volume2, X } from 'lucide-react';
import { arenaAudio } from '../game/audio';

interface SettingsModalProps {
  musicVolume: number;
  sfxVolume: number;
  vibrationEnabled: boolean;
  onChangeMusic: (v: number) => void;
  onChangeSfx: (v: number) => void;
  onToggleVibration: (enabled: boolean) => void;
  onClose: () => void;
}

export function SettingsModal({
  musicVolume,
  sfxVolume,
  vibrationEnabled,
  onChangeMusic,
  onChangeSfx,
  onToggleVibration,
  onClose,
}: SettingsModalProps) {
  const musicPct = Math.round(musicVolume * 100);
  const sfxPct = Math.round(sfxVolume * 100);

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#060B14]/82 p-3 safe-pt safe-pb safe-px">
      <div className="clash-modal-shell flex max-h-[calc(100dvh-1.5rem)] w-full max-w-[400px] flex-col overflow-hidden rounded-2xl">
        {/* Header */}
        <div className="clash-modal-header flex items-center justify-between gap-2 px-4 py-3">
          <h2 className="font-display text-xl font-extrabold tracking-tight text-[#FFE48A] drop-shadow-[0_2px_2px_rgba(0,0,0,0.9)] sm:text-2xl">
            Configurações
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar configurações"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#F4C855] bg-[#C93B3B] text-white shadow-[0_3px_0_#6B1414] transition-transform active:translate-y-[2px] active:scale-95"
          >
            <X className="h-5 w-5 stroke-[3]" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {/* Music Volume */}
          <div className="rounded-xl border-2 border-[#355A96] bg-[#0D1E3B] p-3.5 shadow-inner">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <label
                htmlFor="settings-music"
                className="flex items-center gap-2 text-sm font-extrabold text-[#FFF5E1]"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#F4C855]/70 bg-[#1B4280] text-[#FFE48A]">
                  <Music className="h-4.5 w-4.5" />
                </span>
                Volume da música
              </label>
              <span className="font-mono-num min-w-[46px] rounded-md border border-[#F4C855]/60 bg-[#081224] px-2 py-0.5 text-center text-xs font-extrabold text-[#FFE48A]">
                {musicPct}%
              </span>
            </div>
            <input
              id="settings-music"
              type="range"
              min={0}
              max={100}
              step={1}
              value={musicPct}
              onChange={(e) => onChangeMusic(Number(e.target.value) / 100)}
              className="clash-slider w-full min-h-[28px]"
            />
          </div>

          {/* SFX Volume */}
          <div className="rounded-xl border-2 border-[#355A96] bg-[#0D1E3B] p-3.5 shadow-inner">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <label
                htmlFor="settings-sfx"
                className="flex items-center gap-2 text-sm font-extrabold text-[#FFF5E1]"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#F4C855]/70 bg-[#1B4280] text-[#7DD3FC]">
                  <Volume2 className="h-4.5 w-4.5" />
                </span>
                Efeitos sonoros
              </label>
              <span className="font-mono-num min-w-[46px] rounded-md border border-[#F4C855]/60 bg-[#081224] px-2 py-0.5 text-center text-xs font-extrabold text-[#7DD3FC]">
                {sfxPct}%
              </span>
            </div>
            <input
              id="settings-sfx"
              type="range"
              min={0}
              max={100}
              step={1}
              value={sfxPct}
              onChange={(e) => onChangeSfx(Number(e.target.value) / 100)}
              onPointerUp={() => arenaAudio.playClick()}
              className="clash-slider w-full min-h-[28px]"
            />
          </div>

          {/* Vibration toggle */}
          <div className="flex items-center justify-between gap-3 rounded-xl border-2 border-[#355A96] bg-[#0D1E3B] p-3.5 shadow-inner">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#F4C855]/70 bg-[#1B4280] text-[#4ADE80]">
                <Smartphone className="h-4.5 w-4.5" />
              </span>
              <div>
                <div className="text-sm font-extrabold text-[#FFF5E1]">Vibração</div>
                <div className="text-[11px] font-medium text-[#A6BCDD]">
                  Resposta tátil ao tocar
                </div>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={vibrationEnabled}
              onClick={() => onToggleVibration(!vibrationEnabled)}
              className={`min-h-[44px] min-w-[92px] shrink-0 rounded-xl border-2 px-3 text-xs font-extrabold uppercase tracking-wide transition-transform active:scale-95 ${
                vibrationEnabled
                  ? 'border-[#86EFAC] bg-gradient-to-b from-[#4ADE80] to-[#16A34A] text-[#052E16] shadow-[0_3px_0_#14532D]'
                  : 'border-[#64748B] bg-gradient-to-b from-[#475569] to-[#1E293B] text-[#E2E8F0] shadow-[0_3px_0_#0F172A]'
              }`}
            >
              {vibrationEnabled ? 'Ligada' : 'Desligada'}
            </button>
          </div>
        </div>

        {/* Footer close button */}
        <div className="border-t-2 border-[#27477D] bg-[#0B172C] px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="clash-btn-gold flex min-h-[48px] w-full items-center justify-center rounded-xl text-base font-extrabold text-[#2B1402]"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
