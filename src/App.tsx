import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  Lock,
  MapPin,
  Plus,
  Settings,
  Users,
} from 'lucide-react';
import { ArenasModal } from './components/ArenasModal';
import { BattlePassModal } from './components/BattlePassModal';
import { CauldronModal } from './components/CauldronModal';
import { ChestsModal } from './components/ChestsModal';
import { DeckModal } from './components/DeckModal';
import { SettingsModal } from './components/SettingsModal';
import { Arena1Stage } from './game/Arena1Stage';
import { ARENA1_ASSETS } from './game/assets';
import { arenaAudio } from './game/audio';
import { ArenaBattleSim } from './game/battleSim';
import { ARENAS, BATTLE_PASS_TIERS, CHEST_META, getArenaForTrophies } from './game/data';
import { loadTransparentSprite } from './game/spriteCutout';
import {
  applyBattleResult,
  brewCauldron,
  buyBattlePassPremium,
  buyChestWithDiamonds,
  claimArenaReward,
  claimPassReward,
  loadProfile,
  openChest,
  toggleDeckCard,
  upgradeCard,
} from './game/storage';
import { ArenaViewport } from './game/three/ArenaViewport';
import type { ActiveScreen, BattleSnapshot, ChestTier, PlayerProfile, RoundCardCategory } from './game/types';

const ROUND_CARD_THEME: Record<
  RoundCardCategory,
  {
    cardClass: string;
    chipClass: string;
  }
> = {
  dano: {
    cardClass:
      'border-[#EF4444]/90 hover:border-[#FCA5A5] shadow-[0_8px_22px_rgba(239,68,68,0.34)]',
    chipClass: 'border-[#EF4444]/80 bg-[#3B0D12]/95 text-[#FECACA]',
  },
  cura: {
    cardClass:
      'border-[#22C55E]/90 hover:border-[#86EFAC] shadow-[0_8px_22px_rgba(34,197,94,0.34)]',
    chipClass: 'border-[#22C55E]/80 bg-[#0B2E1A]/95 text-[#BBF7D0]',
  },
  especial: {
    cardClass:
      'border-[#A855F7]/90 hover:border-[#E9D5FF] shadow-[0_8px_26px_rgba(168,85,247,0.44)]',
    chipClass: 'border-[#A855F7]/85 bg-[#2B1045]/95 text-[#E9D5FF]',
  },
};

export default function App() {
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [screen, setScreen] = useState<ActiveScreen>('lobby');
  const [previewArenaId, setPreviewArenaId] = useState<number>(() =>
    getArenaForTrophies(loadProfile().trophies).id,
  );
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [audioSettings, setAudioSettings] = useState(() => arenaAudio.getSettings());
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [swordSprite, setSwordSprite] = useState<string>('');
  const [goldIcon, setGoldIcon] = useState<string>('');
  const [diamondIcon, setDiamondIcon] = useState<string>('');
  const [trophyIcon, setTrophyIcon] = useState<string>('');

  useEffect(() => {
    let active = true;
    loadTransparentSprite(ARENA1_ASSETS.icons.batalhar, {
      mode: 'flood',
      tolerance: 58,
      trim: true,
    }).then((url) => {
      if (active) setSwordSprite(url);
    });
    loadTransparentSprite(ARENA1_ASSETS.icons.ouro, {
      mode: 'flood',
      tolerance: 42,
      trim: true,
    }).then((url) => {
      if (active) setGoldIcon(url);
    });
    loadTransparentSprite(ARENA1_ASSETS.icons.diamante, {
      mode: 'flood',
      tolerance: 42,
      trim: true,
    }).then((url) => {
      if (active) setDiamondIcon(url);
    });
    loadTransparentSprite(ARENA1_ASSETS.icons.trofeu, {
      mode: 'flood',
      tolerance: 42,
      trim: true,
    }).then((url) => {
      if (active) setTrophyIcon(url);
    });
    return () => {
      active = false;
    };
  }, []);

  const simRef = useRef<ArenaBattleSim | null>(null);
  if (!simRef.current) {
    simRef.current = new ArenaBattleSim(profile);
  }
  const [battleSnap, setBattleSnap] = useState<BattleSnapshot>(() => simRef.current!.snapshot);
  const [showDraftCards, setShowDraftCards] = useState(false);
  const resultAppliedRef = useRef(false);

  const activeArena = ARENAS.find((a) => a.id === previewArenaId) ?? ARENAS[0];
  const currentRankArena = getArenaForTrophies(profile.trophies);
  const totalChests =
    (profile.chests.comum || 0) +
    (profile.chests.raro || 0) +
    (profile.chests.epico || 0) +
    (profile.chests.lendario || 0);

  const hasClaimablePass = BATTLE_PASS_TIERS.some(
    (t) =>
      profile.battlePassXp >= t.xpRequired &&
      (!profile.claimedFreeTiers.includes(t.tier) ||
        (profile.battlePassPremium && !profile.claimedPremiumTiers.includes(t.tier))),
  );

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2200);
  };

  const syncFromSim = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    const snap = sim.snapshot;
    setBattleSnap({ ...snap });

    if (
      (snap.phase === 'victory' || snap.phase === 'defeat') &&
      !resultAppliedRef.current
    ) {
      resultAppliedRef.current = true;
      setProfile((prev) =>
        applyBattleResult(
          prev,
          snap.phase === 'victory',
          snap.trophyDelta,
          snap.goldEarned,
          snap.chestEarned,
          snap.passXpEarned,
        ),
      );
    }
  }, []);

  useEffect(() => {
    if (screen === 'lobby' && simRef.current) {
      simRef.current.syncLobbyDeck(profile, previewArenaId);
      setBattleSnap({ ...simRef.current.snapshot });
    }
  }, [previewArenaId, profile, screen]);

  useEffect(() => {
    if (screen !== 'battle' || battleSnap.phase !== 'draft_card') {
      setShowDraftCards(false);
      return;
    }
    const isInitialSpin =
      battleSnap.matchRound === 1 && battleSnap.allyScore === 0 && battleSnap.enemyScore === 0;
    const delayMs = isInitialSpin ? 1350 : 120;
    const timer = window.setTimeout(() => setShowDraftCards(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [screen, battleSnap.phase, battleSnap.matchRound, battleSnap.allyScore, battleSnap.enemyScore]);

  const handleOpenSettings = () => {
    arenaAudio.unlock();
    arenaAudio.playOpenModal();
    arenaAudio.vibrate(12);
    setSettingsOpen(true);
  };

  const handleChangeMusic = (v: number) => {
    arenaAudio.setMusicVolume(v);
    setAudioSettings(arenaAudio.getSettings());
  };

  const handleChangeSfx = (v: number) => {
    arenaAudio.setSfxVolume(v);
    setAudioSettings(arenaAudio.getSettings());
  };

  const handleToggleVibration = (enabled: boolean) => {
    arenaAudio.setVibrationEnabled(enabled);
    setAudioSettings(arenaAudio.getSettings());
  };

  const handleStartBattle = () => {
    arenaAudio.unlock();
    arenaAudio.playClick();
    resultAppliedRef.current = false;
    setPreviewArenaId(currentRankArena.id);
    simRef.current?.startMatch(profile);
    setBattleSnap({ ...simRef.current!.snapshot });
    setScreen('battle');
  };

  const handleReturnLobby = () => {
    arenaAudio.playCloseModal();
    setScreen('lobby');
    simRef.current?.syncLobbyDeck(profile, previewArenaId);
    setBattleSnap({ ...simRef.current!.snapshot });
  };

  const handleUpgrade = (cardId: string) => {
    const next = upgradeCard(profile, cardId);
    if (next) {
      arenaAudio.playHeal();
      setProfile(next);
    }
  };

  const handleSwapSlot = (cardId: string, slotIndex: number) => {
    arenaAudio.playClick();
    const next = toggleDeckCard(profile, cardId, slotIndex);
    setProfile(next);
  };

  const handleBrew = () => {
    arenaAudio.unlock();
    arenaAudio.playPoison();
    const res = brewCauldron(profile);
    if (!res) return null;
    arenaAudio.playHeal();
    setProfile(res.profile);
    return { cardId: res.cardId, copies: res.copies, isNew: res.isNew };
  };

  const handleOpenChest = (tier: ChestTier) => {
    arenaAudio.unlock();
    const res = openChest(profile, tier);
    if (!res) return null;
    arenaAudio.playVictory(true);
    setProfile(res.profile);
    return res.reward;
  };

  const handleBuyChest = (tier: ChestTier) => {
    const next = buyChestWithDiamonds(profile, tier);
    if (next) {
      arenaAudio.playClick();
      setProfile(next);
    }
  };

  const handleUnlockPass = () => {
    const next = buyBattlePassPremium(profile);
    if (next) {
      arenaAudio.playVictory(true);
      setProfile(next);
    }
  };

  const handleClaimPass = (tierNum: number, track: 'free' | 'premium') => {
    const next = claimPassReward(profile, tierNum, track);
    if (next) {
      arenaAudio.playHeal();
      setProfile(next);
    }
  };

  const handleClaimArena = (arenaId: number) => {
    const next = claimArenaReward(profile, arenaId);
    if (next) {
      arenaAudio.playVictory(true);
      setProfile(next);
    }
  };

  const isFightingView = screen === 'battle';
  const showVictoryOrDefeat =
    isFightingView && (battleSnap.phase === 'victory' || battleSnap.phase === 'defeat');

  return (
    <div className="fixed inset-0 flex items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_center,#1b3158_0%,#0a1426_68%,#040912_100%)]">
      <div className="relative h-[100dvh] w-full overflow-hidden bg-[#0B1628] select-none sm:w-[min(430px,calc(100dvh*9/16))] sm:border-x-[3px] sm:border-[#EAB33E]/80 sm:shadow-[0_0_64px_rgba(0,0,0,0.92)]">
        {/* Arena 1 renders the exact faithful hand-painted stage with cutout hero sprites & smooth back-clearing tumbleweed!
            Arenas 2..10 keep the full 3D Three.js ArenaViewport. */}
        {previewArenaId === 1 ? (
          <Arena1Stage
            simRef={simRef as React.MutableRefObject<ArenaBattleSim>}
            isLobby={!isFightingView}
            onSnapshotTick={syncFromSim}
          />
        ) : (
          <ArenaViewport
            simRef={simRef as React.MutableRefObject<ArenaBattleSim>}
            arenaId={previewArenaId}
            isLobby={!isFightingView}
            onSnapshotTick={syncFromSim}
          />
        )}

        {/* Clash-style Royal Blue & Gold Top Header Bar */}
        <header className="absolute inset-x-0 top-0 z-20 border-b-[3px] border-[#EAB33E] bg-gradient-to-b from-[#1D4280]/97 via-[#142F5F]/96 to-[#0D2040]/96 shadow-[0_5px_16px_rgba(0,0,0,0.68)] safe-pt safe-px">
          <div className="mx-auto flex w-full items-center justify-between gap-1.5 pb-1.5 pt-0.5">
          {/* Left: Gold-rimmed Player Avatar + Title + Active Arena */}
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
            <div className="relative hidden h-10 w-10 shrink-0 rounded-full border-2 border-[#F6CA58] bg-[#1D3557] shadow-[0_3px_0_#0A162B] min-[390px]:flex sm:h-11 sm:w-11">
              <img
                src={ARENA1_ASSETS.heroes.orbela}
                alt="Perfil"
                draggable={false}
                className="h-full w-full rounded-full object-cover object-top"
              />
              <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-[#052E16] bg-gradient-to-b from-[#4ADE80] to-[#16A34A] text-[10px] font-black leading-none text-white">
                +
              </span>
            </div>
            <div className="min-w-0 leading-tight">
              <h1 className="font-display truncate text-[15px] font-extrabold tracking-tight text-[#FFE48A] drop-shadow-[0_2px_2px_rgba(0,0,0,0.95)] sm:text-xl">
                Arenas do Éter
              </h1>
              <div className="flex items-center gap-1 truncate text-[10px] font-bold text-[#E6D6B3] sm:text-xs">
                <MapPin className="h-3 w-3 shrink-0 text-[#F4C855]" />
                <span className="truncate">
                  Arena {activeArena.id} · {activeArena.name}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Beveled Resource Pills (Coins +, Diamonds +, Trophies) + Settings Gear */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            {/* Gold pill */}
            <div className="flex min-h-[34px] items-center gap-1 rounded-lg border-2 border-[#C99B3B] bg-[#081529] py-0.5 pl-1 pr-0.5 shadow-inner sm:min-h-[38px] sm:pl-1.5">
              {goldIcon && (
                <img src={goldIcon} alt="Ouro" draggable={false} className="h-4 w-4 shrink-0 object-contain sm:h-5 sm:w-5" />
              )}
              <span className="font-mono-num text-[11px] font-extrabold text-white sm:text-xs">
                {profile.gold.toLocaleString('pt-BR')}
              </span>
              <button
                type="button"
                onClick={() => {
                  arenaAudio.playOpenModal();
                  arenaAudio.vibrate(10);
                  setScreen('chests');
                }}
                aria-label="Obter ouro na loja"
                className="relative flex h-6 w-6 items-center justify-center rounded-md border border-[#14532D] bg-gradient-to-b from-[#4ADE80] to-[#16A34A] text-white shadow-[0_2px_0_#14532D] before:absolute before:-inset-2.5 before:content-[''] active:translate-y-[1px] sm:h-6 sm:w-6"
              >
                <Plus className="h-3.5 w-3.5 stroke-[3]" />
              </button>
            </div>

            {/* Diamonds pill */}
            <div className="flex min-h-[34px] items-center gap-1 rounded-lg border-2 border-[#C99B3B] bg-[#081529] py-0.5 pl-1 pr-0.5 shadow-inner sm:min-h-[38px] sm:pl-1.5">
              {diamondIcon && (
                <img
                  src={diamondIcon}
                  alt="Diamantes"
                  draggable={false}
                  className="h-4 w-4 shrink-0 object-contain sm:h-5 sm:w-5"
                />
              )}
              <span className="font-mono-num text-[11px] font-extrabold text-white sm:text-xs">
                {profile.diamonds}
              </span>
              <button
                type="button"
                onClick={() => {
                  arenaAudio.playOpenModal();
                  arenaAudio.vibrate(10);
                  setScreen('arenas');
                }}
                aria-label="Ganhar diamantes nas arenas"
                className="relative flex h-6 w-6 items-center justify-center rounded-md border border-[#14532D] bg-gradient-to-b from-[#4ADE80] to-[#16A34A] text-white shadow-[0_2px_0_#14532D] before:absolute before:-inset-2.5 before:content-[''] active:translate-y-[1px] sm:h-6 sm:w-6"
              >
                <Plus className="h-3.5 w-3.5 stroke-[3]" />
              </button>
            </div>

            {/* Trophy chip lives cleanly below the header inside portrait frame */}
            {/* Settings Gear Button (replaces standalone volume icon completely, >=44px touch target!) */}
            <button
              type="button"
              onClick={handleOpenSettings}
              aria-label="Abrir configurações"
              className="clash-btn-blue flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#FFE48A]"
            >
              <Settings className="h-5 w-5 drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)]" />
            </button>
          </div>
        </div>
      </header>

      {/* Secondary Trophy chip just below top bar */}
      {screen === 'lobby' && (
        <div
          className="pointer-events-none absolute right-2.5 z-20 flex items-center gap-1 rounded-lg border-2 border-[#C99B3B] bg-[#081529]/95 px-2 py-0.5 shadow-md"
          style={{ top: 'calc(max(0.375rem, env(safe-area-inset-top)) + 58px)' }}
        >
          {trophyIcon && (
            <img src={trophyIcon} alt="Troféus" draggable={false} className="h-4 w-4 object-contain" />
          )}
          <span className="font-mono-num text-[11px] font-extrabold text-white">{profile.trophies}</span>
        </div>
      )}

      {/* Floating Left Clash-style Square Buttons (Passe, Baús) */}
      {screen === 'lobby' && (
        <div
          className="absolute z-20 flex flex-col gap-2.5"
          style={{
            left: 'max(0.5rem, env(safe-area-inset-left))',
            top: 'calc(max(0.375rem, env(safe-area-inset-top)) + 64px)',
          }}
        >
          <button
            type="button"
            onClick={() => {
              arenaAudio.playOpenModal();
              arenaAudio.vibrate(12);
              setScreen('pass');
            }}
            className="clash-btn-blue relative flex min-h-[60px] w-[60px] flex-col items-center justify-center rounded-2xl p-1 [@media(max-height:460px)]:min-h-[54px] [@media(max-height:460px)]:w-[56px] sm:min-h-[76px] sm:w-[74px]"
          >
            {hasClaimablePass && (
              <span className="absolute -right-1.5 -top-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-[#E11D48] text-[11px] font-black text-white shadow">
                !
              </span>
            )}
            <img
              src={ARENA1_ASSETS.icons.passe}
              alt="Passe"
              draggable={false}
              className="h-9 w-9 rounded-lg object-cover [@media(max-height:460px)]:h-8 [@media(max-height:460px)]:w-8 sm:h-12 sm:w-12"
            />
            <span className="mt-0.5 text-[10.5px] font-extrabold leading-none text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.95)] sm:text-[11.5px]">
              Passe
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              arenaAudio.playOpenModal();
              arenaAudio.vibrate(12);
              setScreen('chests');
            }}
            className="clash-btn-blue relative flex min-h-[60px] w-[60px] flex-col items-center justify-center rounded-2xl p-1 [@media(max-height:460px)]:min-h-[54px] [@media(max-height:460px)]:w-[56px] sm:min-h-[76px] sm:w-[74px]"
          >
            {totalChests > 0 && (
              <span className="absolute -right-1.5 -top-1.5 z-10 flex h-5 min-w-[21px] items-center justify-center rounded-full border-2 border-white bg-[#0284C7] px-1 font-mono-num text-[10.5px] font-black text-white shadow">
                {totalChests}
              </span>
            )}
            <img
              src={ARENA1_ASSETS.icons.baus}
              alt="Baús"
              draggable={false}
              className="h-9 w-9 rounded-lg object-cover [@media(max-height:460px)]:h-8 [@media(max-height:460px)]:w-8 sm:h-12 sm:w-12"
            />
            <span className="mt-0.5 text-[10.5px] font-extrabold leading-none text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.95)] sm:text-[11.5px]">
              Baús
            </span>
          </button>
        </div>
      )}

      {/* Floating Right Clash-style Square Buttons (Loja, Arenas) */}
      {screen === 'lobby' && (
        <div
          className="absolute z-20 flex flex-col gap-2.5"
          style={{
            right: 'max(0.5rem, env(safe-area-inset-right))',
            top: 'calc(max(0.375rem, env(safe-area-inset-top)) + 90px)',
          }}
        >
          <button
            type="button"
            onClick={() => {
              arenaAudio.playOpenModal();
              arenaAudio.vibrate(12);
              setScreen('chests');
            }}
            className="clash-btn-blue flex min-h-[60px] w-[60px] flex-col items-center justify-center rounded-2xl p-1 [@media(max-height:460px)]:min-h-[54px] [@media(max-height:460px)]:w-[56px] sm:min-h-[76px] sm:w-[74px]"
          >
            <img
              src={ARENA1_ASSETS.icons.loja}
              alt="Loja"
              draggable={false}
              className="h-9 w-9 rounded-lg object-cover [@media(max-height:460px)]:h-8 [@media(max-height:460px)]:w-8 sm:h-12 sm:w-12"
            />
            <span className="mt-0.5 text-[10.5px] font-extrabold leading-none text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.95)] sm:text-[11.5px]">
              Loja
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              arenaAudio.playOpenModal();
              arenaAudio.vibrate(12);
              setScreen('arenas');
            }}
            className="clash-btn-blue flex min-h-[60px] w-[60px] flex-col items-center justify-center rounded-2xl p-1 [@media(max-height:460px)]:min-h-[54px] [@media(max-height:460px)]:w-[56px] sm:min-h-[76px] sm:w-[74px]"
          >
            <img
              src={ARENA1_ASSETS.icons.arenas}
              alt="Arenas"
              draggable={false}
              className="h-9 w-9 rounded-lg object-cover [@media(max-height:460px)]:h-8 [@media(max-height:460px)]:w-8 sm:h-12 sm:w-12"
            />
            <span className="mt-0.5 text-[10.5px] font-extrabold leading-none text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.95)] sm:text-[11.5px]">
              Arenas
            </span>
          </button>
        </div>
      )}

      {/* Subtle Floating Toast */}
      {toastMsg && (
        <div
          className="pointer-events-none absolute left-1/2 z-40 w-[min(90%,360px)] -translate-x-1/2 rounded-xl border-2 border-[#F4C855] bg-[#0D1E3B]/96 px-4 py-2 text-center text-xs font-extrabold text-[#FFE48A] shadow-xl"
          style={{ top: 'calc(max(0.375rem, env(safe-area-inset-top)) + 68px)' }}
        >
          {toastMsg}
        </div>
      )}

      {/* Active Battle Minimal Responsive HUD */}
      {isFightingView && (
        <>
          <div
            className="pointer-events-none absolute inset-x-0 z-20 flex flex-col items-center gap-1 safe-px"
            style={{ top: 'calc(max(0.375rem, env(safe-area-inset-top)) + 54px)' }}
          >
            <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-b-xl border-2 border-t-0 border-[#EAB33E] bg-[#0D1C34]/94 px-2.5 py-1.5 text-[11px] shadow-lg sm:gap-x-3 sm:px-4 sm:text-xs">
              <div className="flex items-center gap-1">
                <span className="font-mono-num font-extrabold text-[#38BDF8]">
                  Você ({battleSnap.allyAlive}/5)
                </span>
                <div className="flex items-center gap-0.5">
                  {[0, 1].map((i) => (
                    <span
                      key={i}
                      className={`h-2.5 w-2.5 rounded-full border ${
                        i < battleSnap.allyScore
                          ? 'border-[#BAE6FD] bg-[#38BDF8] shadow-[0_0_6px_rgba(56,189,248,0.85)]'
                          : 'border-[#475569] bg-[#1E293B]'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <span
                className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] font-extrabold tracking-wide ${
                  battleSnap.allyScore === 1 && battleSnap.enemyScore === 1
                    ? 'bg-[#FACC15] text-[#1E1304]'
                    : 'bg-[#1B3359] text-[#FDE68A]'
                }`}
              >
                {battleSnap.allyScore === 1 && battleSnap.enemyScore === 1
                  ? 'DESEMPATE'
                  : `MD3 · R${battleSnap.matchRound}`}
              </span>

              <div className="flex items-center gap-1">
                <div className="flex items-center gap-0.5">
                  {[0, 1].map((i) => (
                    <span
                      key={i}
                      className={`h-2.5 w-2.5 rounded-full border ${
                        i < battleSnap.enemyScore
                          ? 'border-[#FECACA] bg-[#F87171] shadow-[0_0_6px_rgba(248,113,113,0.85)]'
                          : 'border-[#475569] bg-[#1E293B]'
                      }`}
                    />
                  ))}
                </div>
                <span className="font-mono-num max-w-[110px] truncate font-extrabold text-[#F87171] sm:max-w-none">
                  {battleSnap.opponentName} ({battleSnap.enemyAlive}/5)
                </span>
              </div>

              <div className="flex items-center gap-1">
                {([1, 2, 3] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      arenaAudio.playClick();
                      arenaAudio.vibrate(8);
                      simRef.current?.setSpeed(m);
                      syncFromSim();
                    }}
                    className={`relative min-h-[34px] min-w-[34px] rounded-md px-2 font-mono-num text-[11px] font-extrabold before:absolute before:-inset-1.5 before:content-[''] transition-transform active:scale-95 ${
                      battleSnap.speedMult === m
                        ? 'border border-[#FFF3AD] bg-[#F5B041] text-[#12161E]'
                        : 'border border-[#33507F] bg-[#162949] text-[#CBD5E1] hover:text-white'
                    }`}
                  >
                    {m}x
                  </button>
                ))}
              </div>
              {(battleSnap.phase === 'fighting' ||
                battleSnap.phase === 'coin_flip' ||
                battleSnap.phase === 'round_over' ||
                battleSnap.phase === 'draft_card') && (
                <button
                  type="button"
                  onClick={() => {
                    arenaAudio.playCloseModal();
                    simRef.current?.forfeit();
                    syncFromSim();
                  }}
                  className="relative min-h-[34px] rounded-md border border-[#F87171]/50 bg-[#3B1219]/90 px-2.5 text-[11px] font-extrabold text-[#FCA5A5] before:absolute before:-inset-1.5 before:content-[''] active:scale-95"
                >
                  Sair
                </button>
              )}
            </div>

            {battleSnap.activeRoundCard &&
              (battleSnap.phase === 'fighting' ||
                battleSnap.phase === 'coin_flip' ||
                battleSnap.phase === 'round_over') && (
                <div
                  className={`flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[10.5px] font-bold shadow ${
                    ROUND_CARD_THEME[battleSnap.activeRoundCard.category].chipClass
                  }`}
                >
                  <img
                    src={battleSnap.activeRoundCard.imageUrl}
                    alt={battleSnap.activeRoundCard.name}
                    draggable={false}
                    className="h-5 w-3.5 shrink-0 rounded-[2px] object-cover"
                  />
                  <span className="truncate">{battleSnap.activeRoundCard.name}</span>
                  <span className="shrink-0 opacity-80">· só neste round</span>
                </div>
              )}
          </div>

          {battleSnap.phase === 'draft_card' &&
            showDraftCards &&
            battleSnap.roundCardOptions.length > 0 && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#060B14]/76 p-2 safe-pt safe-pb safe-px">
                <div className="clash-modal-shell flex max-h-[calc(100dvh-1rem)] w-full flex-col overflow-hidden rounded-2xl">
                  <div className="clash-modal-header px-3 py-2 text-center">
                    <div
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 font-mono-num text-[11px] font-extrabold tracking-wide ${
                        battleSnap.allyScore === 1 && battleSnap.enemyScore === 1
                          ? 'border-[#E9D5FF] bg-[#581C87] text-[#F3E8FF]'
                          : 'border-[#F4C855] bg-[#0B1D3B] text-[#FFE48A]'
                      }`}
                    >
                      {battleSnap.allyScore === 1 && battleSnap.enemyScore === 1
                        ? 'ROUND 3 — DESEMPATE! Especial'
                        : `Round ${battleSnap.matchRound} — Escolha 1 Carta`}
                    </div>
                    <p className="mt-0.5 text-[11px] font-semibold text-[#C7D7EE]">
                      Vale só neste round — não acumula!
                    </p>
                  </div>

                  <div className="flex-1 overflow-y-auto overscroll-contain p-2.5">
                    <div className="grid grid-cols-2 justify-items-center gap-2.5">
                      {battleSnap.roundCardOptions.map((card) => {
                        const theme = ROUND_CARD_THEME[card.category];
                        return (
                          <button
                            key={card.id}
                            type="button"
                            aria-label={`${card.name}: ${card.description}`}
                            title={`${card.name} — ${card.description}`}
                            onClick={() => {
                              arenaAudio.unlock();
                              arenaAudio.vibrate(14);
                              if (card.category === 'cura') arenaAudio.playHeal();
                              else if (card.category === 'especial') arenaAudio.playBattleSpin();
                              else arenaAudio.playClick();
                              simRef.current?.selectRoundCard(card.id);
                              syncFromSim();
                            }}
                            className={`group relative overflow-hidden rounded-xl border-2 bg-black p-0 transition-transform duration-150 hover:-translate-y-1 hover:scale-[1.03] active:scale-95 ${theme.cardClass}`}
                          >
                            <img
                              src={card.imageUrl}
                              alt={`${card.name} — ${card.description}`}
                              draggable={false}
                              className="block h-[min(34dvh,260px)] w-auto object-contain"
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

          {battleSnap.phase === 'coin_flip' && battleSnap.coinWinner && (
            <button
              type="button"
              onClick={() => {
                simRef.current?.skipCoinFlip();
                syncFromSim();
              }}
              aria-label="Toque para pular moeda"
              className="absolute inset-0 z-30 flex items-center justify-center bg-[#060B14]/72 px-4 safe-pt safe-pb"
            >
              <div className="clash-modal-shell flex w-full max-w-[330px] flex-col items-center rounded-2xl px-5 py-6 text-center shadow-[0_18px_48px_rgba(0,0,0,0.88)]">
                <div className="font-mono-num text-[11px] font-extrabold uppercase tracking-widest text-[#FFE48A]">
                  Cara ou Coroa · 50% / 50%
                </div>

                {/* Spinning 3D Gold Coin */}
                <div className="my-5 flex items-center justify-center">
                  <div
                    className={`animate-coin-toss flex h-24 w-24 flex-col items-center justify-center rounded-full border-[5px] shadow-[0_10px_28px_rgba(0,0,0,0.75)] ${
                      battleSnap.coinFlipRemaining > 1.15
                        ? 'border-[#FFF3B0] bg-[radial-gradient(circle_at_30%_25%,#fde68a_0%,#d97706_60%,#78350f_100%)] text-[#2b1402]'
                        : battleSnap.coinWinner === 'ally'
                          ? 'border-[#FFE48A] bg-[radial-gradient(circle_at_30%_25%,#7dd3fc_0%,#1d4ed8_58%,#0c235c_100%)] text-white'
                          : 'border-[#FFE48A] bg-[radial-gradient(circle_at_30%_25%,#fca5a5_0%,#b91c1c_58%,#4a0b0b_100%)] text-white'
                    }`}
                  >
                    {battleSnap.coinFlipRemaining > 1.15 ? (
                      <span className="font-display text-4xl font-extrabold leading-none">?</span>
                    ) : (
                      <>
                        <span className="font-display text-xl font-extrabold leading-none drop-shadow-[0_2px_2px_rgba(0,0,0,0.9)]">
                          {battleSnap.coinWinner === 'ally' ? 'VOCÊ' : 'RIVAL'}
                        </span>
                        <span className="mt-1 font-mono-num text-[10px] font-extrabold tracking-wide text-[#FFE48A]">
                          1º TURNO
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {battleSnap.coinFlipRemaining <= 1.15 ? (
                  <>
                    <div
                      className={`font-display text-2xl font-extrabold drop-shadow-[0_2px_2px_rgba(0,0,0,0.95)] ${
                        battleSnap.coinWinner === 'ally' ? 'text-[#7DD3FC]' : 'text-[#FCA5A5]'
                      }`}
                    >
                      {battleSnap.coinWinner === 'ally' ? 'Você começa!' : 'Inimigo começa!'}
                    </div>
                    <div className="mt-2.5 flex flex-col gap-1 text-xs font-extrabold">
                      <span className="rounded-lg border border-[#F59E0B]/60 bg-[#3B2106]/85 px-2.5 py-1 text-[#FDE68A]">
                        {battleSnap.coinWinner === 'ally'
                          ? '1º aliado: -15% de dano'
                          : '1º inimigo: -15% de dano'}
                      </span>
                      <span className="rounded-lg border border-[#4ADE80]/60 bg-[#0B2E1E]/85 px-2.5 py-1 text-[#86EFAC]">
                        {battleSnap.coinWinner === 'ally'
                          ? '1º inimigo: +15% de dano'
                          : '1º aliado: +15% de dano'}
                      </span>
                    </div>
                    <div className="mt-3 text-[10.5px] font-bold text-[#9DB7DB]">
                      Turnos alternados: 1 aliado · 1 inimigo
                    </div>
                  </>
                ) : (
                  <div className="font-display text-lg font-extrabold text-[#FFF5E1]">
                    Sorteando quem começa...
                  </div>
                )}
              </div>
            </button>
          )}

          {battleSnap.phase === 'round_over' && battleSnap.roundBanner && (
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center px-4">
              <div
                className={`rounded-2xl border-[3px] px-5 py-3.5 text-center shadow-[0_14px_38px_rgba(0,0,0,0.84)] ${
                  battleSnap.allyScore === 1 && battleSnap.enemyScore === 1
                    ? 'border-[#FACC15] bg-[#1E1608]/95'
                    : battleSnap.roundWinner === 'ally'
                    ? 'border-[#38BDF8] bg-[#0B1E2E]/95'
                    : battleSnap.roundWinner === 'enemy'
                    ? 'border-[#F87171] bg-[#280E12]/95'
                    : 'border-[#EAB33E] bg-[#141A23]/95'
                }`}
              >
                <div className="font-mono-num text-xs font-extrabold tracking-widest text-[#FDE68A]">
                  PLACAR MD3 · {battleSnap.allyScore} – {battleSnap.enemyScore}
                </div>
                <div className="mt-1 font-display text-xl font-extrabold text-white drop-shadow">
                  {battleSnap.roundBanner}
                </div>
              </div>
            </div>
          )}

          <div
            className="pointer-events-none absolute inset-x-0 z-20 flex justify-center safe-px"
            style={{ bottom: 'max(0.6rem, env(safe-area-inset-bottom))' }}
          >
            <div className="w-[min(94%,400px)] rounded-xl border-2 border-[#EAB33E]/90 bg-[#0B1A33]/94 px-3.5 py-1.5 text-center text-xs font-semibold text-[#FFEFCF] shadow-lg">
              {battleSnap.logLine}
            </div>
          </div>
        </>
      )}

      {/* Clash-style Bottom Navigation Dock */}
      {screen === 'lobby' && (
        <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col items-center">
          <button
            type="button"
            onClick={() => {
              arenaAudio.playClick();
              arenaAudio.vibrate(8);
              setDockCollapsed((v) => !v);
            }}
            className="clash-btn-blue relative mb-0.5 flex min-h-[36px] items-center gap-1 rounded-b-none rounded-t-xl border-b-0 px-4 py-1 text-[11px] font-extrabold text-[#FFE48A] shadow-none before:absolute before:-inset-y-2 before:inset-x-0 before:content-['']"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Menu</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>Ver Arena</span>
              </>
            )}
          </button>

          {!dockCollapsed && (
            <nav className="w-full border-t-[3px] border-[#EAB33E] bg-gradient-to-b from-[#173363] via-[#102448] to-[#08152C] px-1.5 pt-2 shadow-[0_-8px_28px_rgba(0,0,0,0.86)] safe-pb safe-px">
              <div className="mx-auto flex w-full max-w-[560px] items-end justify-between gap-1.5 sm:max-w-[640px] sm:gap-2">
                {/* Cartas */}
                <button
                  type="button"
                  onClick={() => {
                    arenaAudio.playOpenModal();
                    arenaAudio.vibrate(12);
                    setScreen('deck');
                  }}
                  className="clash-btn-blue flex min-h-[58px] min-w-[48px] flex-1 flex-col items-center justify-center overflow-hidden rounded-2xl p-1 [@media(max-height:460px)]:min-h-[50px] sm:min-h-[68px]"
                >
                  <img
                    src={ARENA1_ASSETS.icons.cartas}
                    alt="Cartas"
                    draggable={false}
                    className="h-8 w-8 rounded-md object-cover [@media(max-height:460px)]:h-7 [@media(max-height:460px)]:w-7 sm:h-10 sm:w-10"
                  />
                  <span className="mt-0.5 max-w-full truncate text-[10px] font-extrabold leading-none text-white drop-shadow sm:text-[11px]">
                    Cartas
                  </span>
                </button>

                {/* Caldeirão */}
                <button
                  type="button"
                  onClick={() => {
                    arenaAudio.playOpenModal();
                    arenaAudio.vibrate(12);
                    setScreen('cauldron');
                  }}
                  className="clash-btn-blue flex min-h-[58px] min-w-[48px] flex-1 flex-col items-center justify-center overflow-hidden rounded-2xl p-1 [@media(max-height:460px)]:min-h-[50px] sm:min-h-[68px]"
                >
                  <img
                    src={ARENA1_ASSETS.icons.caldeirao}
                    alt="Caldeirão"
                    draggable={false}
                    className="h-8 w-8 rounded-md object-cover [@media(max-height:460px)]:h-7 [@media(max-height:460px)]:w-7 sm:h-10 sm:w-10"
                  />
                  <span className="mt-0.5 max-w-full truncate text-[10px] font-extrabold leading-none text-white drop-shadow sm:text-[11px]">
                    Caldeirão
                  </span>
                </button>

                {/* Giant Raised Center Golden CTA: BATALHAR 5v5 */}
                <button
                  type="button"
                  onClick={() => {
                    arenaAudio.vibrate([16, 18, 22]);
                    handleStartBattle();
                  }}
                  className="clash-btn-gold relative -mt-3 flex min-h-[66px] min-w-[116px] flex-[1.9] items-center justify-center gap-1 rounded-2xl px-2 py-2 text-[#2B1402] [@media(max-height:460px)]:-mt-2 [@media(max-height:460px)]:min-h-[56px] sm:-mt-4 sm:min-h-[78px] sm:gap-2 sm:px-3"
                >
                  {swordSprite && (
                    <img
                      src={swordSprite}
                      alt=""
                      draggable={false}
                      className="h-8 w-8 shrink-0 object-contain drop-shadow-[0_2px_2px_rgba(60,24,0,0.45)] sm:h-11 sm:w-11"
                    />
                  )}
                  <div className="flex flex-col leading-none text-left">
                    <span className="font-display text-[13px] font-black tracking-tight text-[#2B1402] min-[390px]:text-[15px] sm:text-xl">
                      BATALHAR
                    </span>
                    <span className="font-mono-num text-[10.5px] font-black text-[#5C2900] sm:text-xs">
                      5v5
                    </span>
                  </div>
                </button>

                {/* Clã (Locked preview) */}
                <button
                  type="button"
                  onClick={() => {
                    arenaAudio.playLockedClick();
                    arenaAudio.vibrate(10);
                    showToast('Clã em breve na próxima temporada!');
                  }}
                  className="clash-btn-locked relative flex min-h-[58px] min-w-[48px] flex-1 flex-col items-center justify-center overflow-hidden rounded-2xl p-1 text-[#D7E6FF] [@media(max-height:460px)]:min-h-[50px] sm:min-h-[68px]"
                >
                  <Lock className="absolute right-1 top-1 h-3 w-3 text-[#FFE48A]" />
                  <Users className="h-7 w-7 opacity-90 sm:h-8 sm:w-8" />
                  <span className="mt-0.5 max-w-full truncate text-[10px] font-extrabold leading-none text-white sm:text-[11px]">
                    Clã
                  </span>
                </button>

                {/* Eventos (Locked preview) */}
                <button
                  type="button"
                  onClick={() => {
                    arenaAudio.playLockedClick();
                    arenaAudio.vibrate(10);
                    showToast('Eventos especiais chegam em breve!');
                  }}
                  className="clash-btn-locked relative flex min-h-[58px] min-w-[48px] flex-1 flex-col items-center justify-center overflow-hidden rounded-2xl p-1 text-[#D7E6FF] [@media(max-height:460px)]:min-h-[50px] sm:min-h-[68px]"
                >
                  <Lock className="absolute right-1 top-1 h-3 w-3 text-[#FFE48A]" />
                  <Calendar className="h-7 w-7 opacity-90 sm:h-8 sm:w-8" />
                  <span className="mt-0.5 max-w-full truncate text-[10px] font-extrabold leading-none text-white sm:text-[11px]">
                    Eventos
                  </span>
                </button>
              </div>
            </nav>
          )}
        </div>
      )}

      {/* Victory / Defeat Result Modal */}
      {showVictoryOrDefeat && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#060B14]/84 p-3 safe-pt safe-pb safe-px">
          <div className="clash-modal-shell max-h-[calc(100dvh-1.5rem)] w-full max-w-[390px] space-y-4 overflow-y-auto overscroll-contain rounded-2xl p-5 text-center">
            <h2
              className={`font-display text-3xl font-extrabold drop-shadow sm:text-4xl ${
                battleSnap.phase === 'victory' ? 'text-[#FFE48A]' : 'text-[#F87171]'
              }`}
            >
              {battleSnap.phase === 'victory' ? 'Vitória!' : 'Derrota'}
            </h2>
            <div className="font-mono-num text-sm font-extrabold tracking-wide text-[#FDE68A]">
              Melhor de 3 · {battleSnap.allyScore} – {battleSnap.enemyScore}
            </div>
            <p className="text-xs font-medium text-[#CBD5E1]">{battleSnap.logLine}</p>

            <div className="grid grid-cols-2 gap-3 rounded-xl border-2 border-[#2D5087] bg-[#0B182E] py-3.5">
              <div>
                <div className="text-[11px] font-bold text-[#9DB3D3]">Troféus</div>
                <div
                  className={`font-mono-num text-xl font-extrabold ${
                    battleSnap.trophyDelta >= 0 ? 'text-[#4ADE80]' : 'text-[#F87171]'
                  }`}
                >
                  {battleSnap.trophyDelta >= 0 ? `+${battleSnap.trophyDelta}` : battleSnap.trophyDelta}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-bold text-[#9DB3D3]">XP Passe</div>
                <div className="font-mono-num text-xl font-extrabold text-[#7DD3FC]">
                  +{battleSnap.passXpEarned}
                </div>
              </div>
            </div>

            {battleSnap.chestEarned && (
              <p className="text-xs font-extrabold text-[#FFE48A]">
                Você ganhou 1 {CHEST_META[battleSnap.chestEarned].label}!
              </p>
            )}

            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={handleReturnLobby}
                className="clash-btn-blue min-h-[46px] min-w-[110px] rounded-xl px-5 text-sm font-extrabold text-white"
              >
                Menu
              </button>
              <button
                type="button"
                onClick={handleStartBattle}
                className="clash-btn-gold min-h-[46px] min-w-[160px] rounded-xl px-6 text-sm font-extrabold text-[#2B1402]"
              >
                Batalhar de novo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Feature Modals */}
      {screen === 'deck' && (
        <DeckModal
          profile={profile}
          onUpgrade={handleUpgrade}
          onSwapSlot={handleSwapSlot}
          onClose={() => {
            arenaAudio.playCloseModal();
            setScreen('lobby');
          }}
        />
      )}

      {screen === 'cauldron' && (
        <CauldronModal
          profile={profile}
          onBrew={handleBrew}
          onClose={() => {
            arenaAudio.playCloseModal();
            setScreen('lobby');
          }}
        />
      )}

      {screen === 'chests' && (
        <ChestsModal
          profile={profile}
          onOpenChest={handleOpenChest}
          onBuyChest={handleBuyChest}
          onClose={() => {
            arenaAudio.playCloseModal();
            setScreen('lobby');
          }}
        />
      )}

      {screen === 'pass' && (
        <BattlePassModal
          profile={profile}
          onUnlockPremium={handleUnlockPass}
          onClaim={handleClaimPass}
          onClose={() => {
            arenaAudio.playCloseModal();
            setScreen('lobby');
          }}
        />
      )}

      {screen === 'arenas' && (
        <ArenasModal
          profile={profile}
          previewArenaId={previewArenaId}
          onPreviewArena={(id) => {
            arenaAudio.playClick();
            setPreviewArenaId(id);
            simRef.current?.syncLobbyDeck(profile, id);
          }}
          onClaimArena={handleClaimArena}
          onClose={() => {
            arenaAudio.playCloseModal();
            setScreen('lobby');
          }}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          musicVolume={audioSettings.musicVolume}
          sfxVolume={audioSettings.sfxVolume}
          vibrationEnabled={audioSettings.vibrationEnabled}
          onChangeMusic={handleChangeMusic}
          onChangeSfx={handleChangeSfx}
          onToggleVibration={handleToggleVibration}
          onClose={() => {
            arenaAudio.playCloseModal();
            setSettingsOpen(false);
          }}
        />
      )}
      </div>
    </div>
  );
}
