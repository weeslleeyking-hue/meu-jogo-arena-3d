import type { CSSProperties } from 'react';
import type { HeroRigParts } from './heroRigSlicer';

interface ArticulatedHeroSpriteProps {
  cardId: string;
  rig: HeroRigParts | null;
  fallbackSrc: string;
  elapsedSec: number;
  slotIndex: number;
  isTaunting: boolean;
  /** 0..1 progress of current taunt */
  tauntP: number;
  /** Optional battle override states */
  battleHitFlash?: number;
  isEnemy?: boolean;
  isBattle?: boolean;
  isBackView?: boolean;
  battleAnimState?: 'idle' | 'lunge' | 'special' | 'leap' | 'burrow' | 'spin' | 'hit' | 'dead';
  battleAnimP?: number;
}

function pulseBump(p: number, center: number, halfWidth: number): number {
  const d = Math.abs(p - center);
  if (d >= halfWidth) return 0;
  return Math.cos((d / halfWidth) * (Math.PI / 2));
}

function smoothEnvelope(p: number, edge = 0.08): number {
  if (p < edge) return Math.sin((p / edge) * (Math.PI / 2));
  if (p > 1 - edge) return Math.sin(((1 - p) / edge) * (Math.PI / 2));
  return 1;
}

export function ArticulatedHeroSprite({
  cardId,
  rig,
  fallbackSrc,
  elapsedSec,
  slotIndex,
  isTaunting,
  tauntP,
  battleHitFlash = 0,
  isEnemy = false,
  isBattle = false,
  isBackView = false,
  battleAnimState = 'idle',
  battleAnimP = 0,
}: ArticulatedHeroSpriteProps) {
  const p = isTaunting ? Math.max(0, Math.min(1, tauntP)) : 0;
  const env = isTaunting ? smoothEnvelope(p, 0.08) : 0;

  // Natural continuous looping idle breathing (unique phase per hero, zero snapping!)
  const b = Math.sin(elapsedSec * 2.3 + slotIndex * 1.32);
  const bSlow = Math.sin(elapsedSec * 1.2 + slotIndex * 1.9);

  let rootTransform = `translate3d(0, ${-Math.max(0, b) * 1.25}%, 0) scale(${1 - b * 0.014}, ${1 + b * 0.022})`;
  const baseTransform = `rotate(${bSlow * 0.9}deg)`;
  const partTransforms: Record<string, string> = {};

  // Overlay FX intensities
  let orbelaImpact = 0;
  let orbelaCrystalGlow = 0;
  let krikBeckonAlpha = 0;
  let veloTrailAlpha = 0;
  let veloPointAlpha = 0;
  let tartanBiteAlpha = 0;
  let tartanThumpAlpha = 0;
  let anciaoLaughAlpha = 0;

  // Fireball state (always alive for Ancião Orin in front view; hovers over his left palm in back view!)
  const fireballVisible = cardId === 'anciao';
  let fbLeftPct = isBackView ? 14 : 86;
  let fbTopPct = (isBackView ? 31 : 28) + Math.sin(elapsedSec * 4.0) * 3.0;
  let fbScale = 1 + Math.sin(elapsedSec * 6.0) * 0.07;
  let fbTrailDir = 0;

  if (isTaunting && !isBackView) {
    if (cardId === 'orbela') {
      // Slams BOTH real stone fists together twice + amber crystal dome flares bright!
      const slam1 = pulseBump(p, 0.34, 0.14);
      const slam2 = pulseBump(p, 0.7, 0.14);
      const windup = pulseBump(p, 0.15, 0.11) + pulseBump(p, 0.52, 0.1);
      const slam = Math.max(slam1, slam2);
      orbelaImpact = Math.max(pulseBump(p, 0.34, 0.09), pulseBump(p, 0.7, 0.09)) * env;
      orbelaCrystalGlow = Math.max(slam, pulseBump(p, 0.74, 0.22)) * env;

      const armSwing = (slam * 1.0 - windup * 0.32) * env;
      partTransforms.leftArm = `translate3d(${armSwing * 46}%, ${(-slam * 18 - windup * 6) * env}%, 16px) rotate(${-armSwing * 50}deg)`;
      partTransforms.rightArm = `translate3d(${-armSwing * 46}%, ${(-slam * 18 - windup * 6) * env}%, 16px) rotate(${armSwing * 50}deg)`;

      const crouch = slam * 4.2 * env;
      const quake = orbelaImpact * Math.sin(p * Math.PI * 30) * 2.0;
      rootTransform = `translate3d(${quake}%, ${crouch - windup * 2.8 * env}%, 0) scale(${1 + slam * 0.055 * env}, ${1 - slam * 0.045 * env})`;
    } else if (cardId === 'krik') {
      // Hops alternating left/right legs smoothly, then lifts right hand waving "VEM CÁ!"
      if (p < 0.54) {
        const hopPhase = p / 0.54;
        const s = Math.sin(hopPhase * Math.PI * 4);
        const side = Math.sin(hopPhase * Math.PI * 2) * env;
        const lift = Math.abs(s) * env;
        const leftUp = Math.max(0, side);
        const rightUp = Math.max(0, -side);
        partTransforms.leftLeg = `translate3d(0, ${-leftUp * 16}%, 0) rotate(${leftUp * 16}deg)`;
        partTransforms.rightLeg = `translate3d(0, ${-rightUp * 16}%, 0) rotate(${-rightUp * 16}deg)`;
        partTransforms.leftArm = `rotate(${side * 22}deg)`;
        partTransforms.rightArm = `rotate(${-side * 24}deg)`;
        rootTransform = `translate3d(${side * 8}%, ${-lift * 19}%, 0) rotate(${side * 6}deg) scale(${1 - lift * 0.04}, ${1 + lift * 0.07})`;
      } else {
        const q = (p - 0.54) / 0.46;
        const liftArm = Math.sin(Math.min(1, q) * Math.PI) * env;
        const wave = Math.sin(q * Math.PI * 6) * 24 * liftArm;
        partTransforms.rightArm = `translate3d(${-liftArm * 7}%, ${-liftArm * 16}%, 12px) rotate(${-liftArm * 112 + wave}deg)`;
        partTransforms.leftArm = `rotate(${liftArm * 14}deg)`;
        partTransforms.leftLeg = `translate3d(0, ${-Math.max(0, Math.sin(q * Math.PI * 4)) * 6 * env}%, 0)`;
        partTransforms.rightLeg = `translate3d(0, ${-Math.max(0, -Math.sin(q * Math.PI * 4)) * 6 * env}%, 0)`;
        rootTransform = `translate3d(0, ${-Math.abs(Math.sin(q * Math.PI * 2)) * 4.5 * env}%, 0) rotate(${-liftArm * 3.5}deg)`;
        krikBeckonAlpha = Math.max(0, Math.sin(q * Math.PI)) * env;
      }
    } else if (cardId === 'velo') {
      // Spins both swords smoothly 360° × 2, then thrusts right blade pointing straight at camera!
      if (p < 0.54) {
        const q = p / 0.54;
        const eased = q < 0.5 ? 2 * q * q : 1 - Math.pow(-2 * q + 2, 2) / 2;
        const spinDeg = eased * 720;
        partTransforms.leftSword = `rotate(${-spinDeg}deg) scale(${1 + 0.08 * Math.sin(q * Math.PI)})`;
        partTransforms.rightSword = `rotate(${spinDeg}deg) scale(${1 + 0.08 * Math.sin(q * Math.PI)})`;
        veloTrailAlpha = Math.sin(q * Math.PI) * env;
        rootTransform = `translate3d(0, ${-Math.sin(q * Math.PI) * 8 * env}%, 0) scale(${1 + Math.sin(q * Math.PI) * 0.04 * env})`;
      } else {
        const q = (p - 0.54) / 0.46;
        const thrust = Math.sin(q * Math.PI) * env;
        partTransforms.rightSword = `translate3d(${-thrust * 20}%, ${-thrust * 50}%, 46px) rotate(${-thrust * 92}deg) scale(${1 + thrust * 0.62})`;
        partTransforms.leftSword = `translate3d(${-thrust * 5}%, ${thrust * 5}%, 0) rotate(${thrust * 24}deg)`;
        veloPointAlpha = thrust;
        rootTransform = `translate3d(0, ${-thrust * 4.5}%, 0) rotate(${-thrust * 3.5}deg) scale(${1 + thrust * 0.065})`;
      }
    } else if (cardId === 'tartan') {
      // Crystal-clear, ZERO-ghosting cohesive turtle animation:
      // Phase 1: lunges forward twice snapping the air with clean bite-chomp arcs!
      // Phase 2: hops and thumps spiky shell down twice with emerald-gold shockwave rings!
      if (p < 0.48) {
        const q = p / 0.48;
        const snap1 = pulseBump(q, 0.28, 0.18) * env;
        const snap2 = pulseBump(q, 0.72, 0.18) * env;
        const snap = Math.max(snap1, snap2);
        rootTransform = `translate3d(${snap * 7}%, ${-snap * 6}%, 14px) rotate(${snap * 9}deg) scale(${1 + snap * 0.1}, ${1 + snap * 0.06})`;
        tartanBiteAlpha = snap;
      } else {
        const q = (p - 0.48) / 0.52;
        const hop1 = pulseBump(q, 0.22, 0.16) * env;
        const slam1 = pulseBump(q, 0.36, 0.11) * env;
        const hop2 = pulseBump(q, 0.64, 0.16) * env;
        const slam2 = pulseBump(q, 0.78, 0.11) * env;
        const lift = Math.max(hop1, hop2);
        const slam = Math.max(slam1, slam2);
        rootTransform = `translate3d(0, ${-lift * 16 + slam * 5}%, 0) rotate(${(hop1 - hop2) * 5}deg) scale(${1 - lift * 0.05 + slam * 0.12}, ${1 + lift * 0.08 - slam * 0.1})`;
        tartanThumpAlpha = slam;
      }
    } else if (cardId === 'anciao') {
      // Smooth joyful laugh bounce (NO double beard!) + parabolic fireball toss hand to hand!
      const laughBounce = Math.abs(Math.sin(p * Math.PI * 7)) * env;
      const sway = Math.sin(p * Math.PI * 3) * 4.2 * env;
      anciaoLaughAlpha = Math.sin(p * Math.PI) * env;

      const throws = 3;
      const u = p * throws;
      const seg = Math.floor(Math.min(throws - 0.001, u));
      const frac = u - seg;
      const goingLeft = seg % 2 === 0;
      const xStart = goingLeft ? 86 : 18;
      const xEnd = goingLeft ? 18 : 86;
      fbLeftPct = xStart + (xEnd - xStart) * frac;
      const arcLift = Math.sin(frac * Math.PI);
      fbTopPct = 35 - arcLift * 44;
      fbScale = 0.92 + arcLift * 0.4;
      fbTrailDir = goingLeft ? 1 : -1;

      const rightFlick = (goingLeft ? pulseBump(frac, 0.08, 0.14) : pulseBump(frac, 0.92, 0.14)) * env;
      const leftFlick = (goingLeft ? pulseBump(frac, 0.92, 0.14) : pulseBump(frac, 0.08, 0.14)) * env;
      partTransforms.openHand = `translate3d(0, ${-rightFlick * 24}%, 8px) rotate(${-rightFlick * 22}deg)`;
      partTransforms.staffSide = `translate3d(0, ${-leftFlick * 10}%, 8px) rotate(${leftFlick * 10}deg)`;
      rootTransform = `translate3d(0, ${-laughBounce * 5.5}%, 0) rotate(${sway}deg) scale(${1 + laughBounce * 0.035}, ${1 + laughBounce * 0.045})`;
    }
  } else if (isBattle) {
    if (battleAnimState === 'lunge') {
      const punch = Math.sin(battleAnimP * Math.PI);
      rootTransform = `translate3d(0, ${isEnemy ? punch * 14 : -punch * 14}%, 0) scale(${1 + punch * 0.09})`;
      if (!isBackView) {
        if (cardId === 'orbela') {
          partTransforms.leftArm = `translate3d(${punch * 36}%, ${-punch * 18}%, 12px) rotate(${-punch * 45}deg)`;
          partTransforms.rightArm = `translate3d(${-punch * 36}%, ${-punch * 18}%, 12px) rotate(${punch * 45}deg)`;
        } else if (cardId === 'velo') {
          partTransforms.leftSword = `rotate(${-punch * 110}deg) scale(1.15)`;
          partTransforms.rightSword = `rotate(${punch * 110}deg) scale(1.15)`;
        }
      }
    } else if (battleAnimState === 'special') {
      const surge = Math.sin(battleAnimP * Math.PI);
      if (cardId === 'orbela') {
        orbelaCrystalGlow = surge;
        if (!isBackView) {
          partTransforms.leftArm = `translate3d(${surge * 42}%, ${surge * 12}%, 14px) rotate(${-surge * 40}deg)`;
          partTransforms.rightArm = `translate3d(${-surge * 42}%, ${surge * 12}%, 14px) rotate(${surge * 40}deg)`;
        }
      } else if (cardId === 'anciao') {
        fbTopPct = 10 - surge * 26;
        fbLeftPct = 50;
        fbScale = 1.45 + surge * 0.65;
      }
      rootTransform = `translate3d(0, ${-surge * 12}%, 0) scale(${1 + surge * 0.14})`;
    } else if (battleAnimState === 'leap') {
      const lift = Math.sin(battleAnimP * Math.PI);
      rootTransform = `translate3d(0, ${-lift * 92}%, 0) scale(${0.86 + lift * 0.3})`;
    } else if (battleAnimState === 'spin') {
      rootTransform = `translate3d(0, ${-Math.sin(battleAnimP * Math.PI) * 10}%, 0) rotate(${battleAnimP * 1080}deg)`;
    } else if (battleAnimState === 'hit') {
      const shake = Math.sin(battleAnimP * Math.PI * 6) * (1 - battleAnimP);
      rootTransform = `translate3d(${shake * 8}%, 0, 0) scale(${1 - (1 - battleAnimP) * 0.05})`;
    }
  } else {
    // Gentle continuous idle micro-motion when standing in Lobby
    if (cardId === 'orbela') {
      orbelaCrystalGlow = (Math.sin(elapsedSec * 2.8) * 0.5 + 0.5) * 0.28;
    } else if (cardId === 'krik') {
      partTransforms.leftLeg = `rotate(${Math.sin(elapsedSec * 2.2) * 2.8}deg)`;
      partTransforms.rightLeg = `rotate(${-Math.sin(elapsedSec * 2.2) * 2.8}deg)`;
    } else if (cardId === 'velo') {
      partTransforms.leftSword = `rotate(${Math.sin(elapsedSec * 2.0) * 4.5}deg)`;
      partTransforms.rightSword = `rotate(${-Math.sin(elapsedSec * 2.0) * 4.5}deg)`;
    }
  }

  const globalFilter =
    battleHitFlash > 0.08
      ? 'brightness(1.9) saturate(1.2) drop-shadow(0 0 8px #FF5555)'
      : isEnemy
        ? 'drop-shadow(0 3px 4px rgba(35,16,4,0.58)) contrast(1.04) hue-rotate(-10deg)'
        : isBackView
          ? 'drop-shadow(0 3px 5px rgba(25,12,3,0.62)) contrast(1.05) brightness(0.97)'
          : 'drop-shadow(0 3px 4px rgba(35,16,4,0.55)) contrast(1.04) saturate(1.05)';

  // Use cohesive full back-view sprite for allied battle heroes (after the 180° camera spin!)
  // or when a hero has zero sliced overlays (like Tartan!)
  const useSingleSprite = isBackView || !rig || !rig.parts.base || Object.keys(rig.parts).length <= 1;

  return (
    <div
      className="relative h-full w-full"
      style={{
        transformOrigin: 'center bottom',
        transform: rootTransform,
        transformStyle: 'preserve-3d',
        filter: globalFilter,
      }}
    >
      {useSingleSprite ? (
        <img
          src={isBackView ? fallbackSrc : rig?.fullSrc ?? fallbackSrc}
          alt=""
          draggable={false}
          className="pointer-events-none h-full w-full object-contain object-bottom select-none"
        />
      ) : (
        Object.values(rig.parts)
          .sort((a, bPart) => a.zIndex - bPart.zIndex)
          .map((part) => {
            const extraStyle: CSSProperties = {
              left: `${part.leftPct}%`,
              top: `${part.topPct}%`,
              width: `${part.widthPct}%`,
              height: `${part.heightPct}%`,
              transformOrigin: part.origin,
              zIndex: part.zIndex,
              transform: part.id === 'base' ? baseTransform : partTransforms[part.id] || 'none',
            };
            return (
              <img
                key={part.id}
                src={part.src}
                alt=""
                draggable={false}
                className="pointer-events-none absolute object-fill select-none"
                style={extraStyle}
              />
            );
          })
      )}

      {/* ORBELA: Additive Amber Crystal Dome Glow (ZERO double dome!) */}
      {cardId === 'orbela' && orbelaCrystalGlow > 0.02 && (
        <div
          className="pointer-events-none absolute left-1/2 top-[16%] z-20 h-[36%] w-[44%] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(255,248,185,0.95) 0%, rgba(255,155,15,0.65) 48%, transparent 76%)',
            opacity: orbelaCrystalGlow,
            mixBlendMode: 'screen',
            transform: `translate(-50%, -50%) scale(${0.92 + orbelaCrystalGlow * 0.45})`,
          }}
        />
      )}

      {/* ORBELA: Fiery Slam Sparks between colliding stone fists */}
      {orbelaImpact > 0.08 && (
        <div
          className="pointer-events-none absolute left-1/2 top-[50%] z-20 -translate-x-1/2 -translate-y-1/2"
          style={{ width: '58%', aspectRatio: '1 / 1', opacity: orbelaImpact }}
        >
          <div
            className="h-full w-full rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(255,250,190,0.95) 0%, rgba(255,155,20,0.7) 42%, transparent 74%)',
              transform: `scale(${0.65 + orbelaImpact * 0.9})`,
            }}
          />
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <div
              key={deg}
              className="absolute left-1/2 top-1/2 h-1.5 w-3.5 rounded-full bg-[#FFF59D]"
              style={{
                transform: `translate(-50%, -50%) rotate(${deg}deg) translateX(${12 + orbelaImpact * 18}px)`,
                boxShadow: '0 0 6px #FF9800',
              }}
            />
          ))}
        </div>
      )}

      {/* KRIK: Beckoning "Vem cá!" motion arcs next to his raised waving hand */}
      {krikBeckonAlpha > 0.05 && (
        <svg
          viewBox="0 0 40 40"
          className="pointer-events-none absolute right-[-22%] top-[2%] z-20 h-9 w-9"
          style={{ opacity: krikBeckonAlpha }}
        >
          <path
            d="M8 22 Q18 6 32 14"
            fill="none"
            stroke="#D9F99D"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M12 30 Q22 18 34 24"
            fill="none"
            stroke="#BEF264"
            strokeWidth="2.5"
            strokeLinecap="round"
            opacity="0.8"
          />
        </svg>
      )}

      {/* VELO: Dual Circular Silver Blade Spin Trails */}
      {veloTrailAlpha > 0.05 && (
        <>
          <svg
            viewBox="0 0 50 50"
            className="pointer-events-none absolute left-[-18%] top-[44%] z-20 h-[44%] w-[44%]"
            style={{ opacity: veloTrailAlpha, transform: `rotate(${p * 720}deg)` }}
          >
            <circle
              cx="25"
              cy="25"
              r="18"
              fill="none"
              stroke="#E0F2FE"
              strokeWidth="4"
              strokeDasharray="48 64"
              strokeLinecap="round"
            />
          </svg>
          <svg
            viewBox="0 0 50 50"
            className="pointer-events-none absolute right-[-18%] top-[44%] z-20 h-[44%] w-[44%]"
            style={{ opacity: veloTrailAlpha, transform: `rotate(${-p * 720}deg)` }}
          >
            <circle
              cx="25"
              cy="25"
              r="18"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="4"
              strokeDasharray="48 64"
              strokeLinecap="round"
            />
          </svg>
        </>
      )}

      {/* VELO: Heroic Star Glint on Sword Pointing at Camera */}
      {veloPointAlpha > 0.08 && (
        <svg
          viewBox="0 0 40 40"
          className="pointer-events-none absolute left-[42%] top-[18%] z-30 h-9 w-9"
          style={{
            opacity: veloPointAlpha,
            transform: `translate(-50%, -50%) scale(${0.6 + veloPointAlpha * 0.8})`,
          }}
        >
          <path
            d="M20 1 L23 17 L39 20 L23 23 L20 39 L17 23 L1 20 L17 17 Z"
            fill="#FFFFFF"
            filter="drop-shadow(0 0 6px #7DD3FC)"
          />
        </svg>
      )}

      {/* TARTAN: Crisp White Jaw-Snap Bite Arcs in front of his beak */}
      {tartanBiteAlpha > 0.08 && (
        <svg
          viewBox="0 0 60 40"
          className="pointer-events-none absolute right-[-12%] top-[10%] z-20 h-9 w-11"
          style={{ opacity: tartanBiteAlpha }}
        >
          <path
            d="M8 14 Q30 2 52 14 M10 26 Q30 38 50 26"
            fill="none"
            stroke="#FFFBEB"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
        </svg>
      )}

      {/* TARTAN: Ground Shell-Thump Shockwave Ring */}
      {tartanThumpAlpha > 0.06 && (
        <div
          className="pointer-events-none absolute bottom-[-10%] left-1/2 z-20 h-[34%] w-[135%] -translate-x-1/2 rounded-[50%] border-[3px] border-[#86EFAC]"
          style={{
            transform: `translate(-50%, 0) scale(${0.65 + (1 - tartanThumpAlpha) * 0.9})`,
            opacity: tartanThumpAlpha,
          }}
        />
      )}

      {/* ANCIÃO ORIN: Cheerful Laugh Text */}
      {anciaoLaughAlpha > 0.08 && (
        <svg
          viewBox="0 0 60 24"
          className="pointer-events-none absolute left-1/2 top-[-18%] z-20 h-5 w-12 -translate-x-1/2"
          style={{ opacity: anciaoLaughAlpha }}
        >
          <text
            x="30"
            y="18"
            textAnchor="middle"
            fill="#FFE08A"
            fontSize="14"
            fontWeight="800"
            stroke="#5A2804"
            strokeWidth="2.5"
            paintOrder="stroke"
          >
            HA! HA!
          </text>
        </svg>
      )}

      {/* ANCIÃO ORIN: Independent Glowing 3D Fireball (arcs hand-to-hand in Lobby taunt!) */}
      {fireballVisible && (
        <div
          className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${fbLeftPct}%`,
            top: `${fbTopPct}%`,
            width: '23%',
            aspectRatio: '1 / 1',
            transform: `translate(-50%, -50%) scale(${fbScale})`,
          }}
        >
          {fbTrailDir !== 0 && (
            <div
              className="absolute top-1/2 h-[55%] w-[95%] -translate-y-1/2 rounded-full opacity-65 blur-[2px]"
              style={{
                left: fbTrailDir > 0 ? '42%' : '-38%',
                background: 'linear-gradient(90deg, rgba(255,140,0,0.85), transparent)',
                transform: `translateY(-50%) scaleX(${fbTrailDir})`,
              }}
            />
          )}
          <div
            className="h-full w-full rounded-full"
            style={{
              background:
                'radial-gradient(circle at 38% 36%, #FFFCE0 0%, #FFD166 36%, #FF7A00 68%, #D62828 100%)',
              boxShadow: '0 0 14px rgba(255,145,20,0.98), 0 0 24px rgba(255,80,0,0.65)',
            }}
          />
        </div>
      )}
    </div>
  );
}
