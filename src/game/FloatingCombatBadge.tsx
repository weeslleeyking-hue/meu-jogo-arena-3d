// High-impact Clash-style floating combat badges matching the user's authored reference sheets:
// - Normal Damage: BIG chunky extruded comic numbers with crisp dark outline
// - Heal (+ CURA): Spiky lime-emerald comic starburst, glowing '+' cross, glossy white 3D number, bold green CURA
// - Critical (CRÍTICO!): 8 signature themed burst styles (yellow comic, red fire, blue ice, purple lightning,
//   golden shield badge, green poison splat, orange starburst, dark red blood slash)

import type { CritStyle, FloatingCombatText } from './types';

interface CritPalette {
  titleFill: string;
  titleStroke: string;
  numFill: string;
  numStroke: string;
  extrude: string;
  burstOuter: string;
  burstInner: string;
  accent: string;
  subBg: string;
  subText: string;
}

const CRIT_PALETTES: Record<CritStyle, CritPalette> = {
  yellow: {
    titleFill: 'linear-gradient(180deg, #FFF799 0%, #FFC812 52%, #FF7A00 100%)',
    titleStroke: '#2D1200',
    numFill: 'linear-gradient(180deg, #FFFFFF 0%, #FFE46B 55%, #F59E0B 100%)',
    numStroke: '#2D1200',
    extrude: '#5C2600',
    burstOuter: '#FACC15',
    burstInner: '#FFFBEB',
    accent: '#EF4444',
    subBg: '#92400E',
    subText: '#FEF3C7',
  },
  fire: {
    titleFill: 'linear-gradient(180deg, #FFE047 0%, #FF6A00 48%, #B91C1C 100%)',
    titleStroke: '#290600',
    numFill: 'linear-gradient(180deg, #FEF08A 0%, #FB923C 58%, #DC2626 100%)',
    numStroke: '#2B0700',
    extrude: '#581200',
    burstOuter: '#EA580C',
    burstInner: '#FDE047',
    accent: '#DC2626',
    subBg: '#7F1D1D',
    subText: '#FFE4B5',
  },
  ice: {
    titleFill: 'linear-gradient(180deg, #E0F2FE 0%, #38BDF8 50%, #0369A1 100%)',
    titleStroke: '#082F49',
    numFill: 'linear-gradient(180deg, #FFFFFF 0%, #BAE6FD 55%, #0EA5E9 100%)',
    numStroke: '#082F49',
    extrude: '#0C4A6E',
    burstOuter: '#0EA5E9',
    burstInner: '#E0F2FE',
    accent: '#7DD3FC',
    subBg: '#0C4A6E',
    subText: '#E0F2FE',
  },
  lightning: {
    titleFill: 'linear-gradient(180deg, #F5D0FE 0%, #C026D3 50%, #6D28D9 100%)',
    titleStroke: '#2E1065',
    numFill: 'linear-gradient(180deg, #FFFFFF 0%, #E9D5FF 55%, #A855F7 100%)',
    numStroke: '#2E1065',
    extrude: '#4C1D95',
    burstOuter: '#9333EA',
    burstInner: '#F5D0FE',
    accent: '#E879F9',
    subBg: '#4C1D95',
    subText: '#F3E8FF',
  },
  gold: {
    titleFill: 'linear-gradient(180deg, #FEF9C3 0%, #FACC15 48%, #B45309 100%)',
    titleStroke: '#381B00',
    numFill: 'linear-gradient(180deg, #FFFFFF 0%, #FDE68A 55%, #D97706 100%)',
    numStroke: '#381B00',
    extrude: '#6B3400',
    burstOuter: '#D97706',
    burstInner: '#FEF08A',
    accent: '#FFFBEB',
    subBg: '#78350F',
    subText: '#FEF3C7',
  },
  poison: {
    titleFill: 'linear-gradient(180deg, #ECFCCB 0%, #84CC16 50%, #3F6212 100%)',
    titleStroke: '#142900',
    numFill: 'linear-gradient(180deg, #FFFFFF 0%, #BEF264 55%, #4D7C0F 100%)',
    numStroke: '#142900',
    extrude: '#274C04',
    burstOuter: '#65A30D',
    burstInner: '#D9F99D',
    accent: '#A3E635',
    subBg: '#365314',
    subText: '#ECFCCB',
  },
  orange: {
    titleFill: 'linear-gradient(180deg, #FFF3B0 0%, #FB923C 50%, #C2410C 100%)',
    titleStroke: '#320F00',
    numFill: 'linear-gradient(180deg, #FFFFFF 0%, #FED7AA 55%, #EA580C 100%)',
    numStroke: '#320F00',
    extrude: '#6C2200',
    burstOuter: '#F97316',
    burstInner: '#FEF08A',
    accent: '#FACC15',
    subBg: '#7C2D12',
    subText: '#FFEDD5',
  },
  blood: {
    titleFill: 'linear-gradient(180deg, #FCA5A5 0%, #DC2626 48%, #7F1D1D 100%)',
    titleStroke: '#220000',
    numFill: 'linear-gradient(180deg, #FFFFFF 0%, #FECACA 48%, #B91C1C 100%)',
    numStroke: '#260000',
    extrude: '#450A0A',
    burstOuter: '#991B1B',
    burstInner: '#EF4444',
    accent: '#7F1D1D',
    subBg: '#450A0A',
    subText: '#FECACA',
  },
};

function CritBackdropSvg({ style, p }: { style: CritStyle; p: CritPalette }) {
  if (style === 'fire') {
    return (
      <svg viewBox="0 0 180 120" className="pointer-events-none absolute -inset-x-6 -top-6 h-[112px] w-[176px]" aria-hidden="true">
        <path
          d="M22 88 C6 66 16 42 36 48 C30 22 52 10 66 34 C72 6 98 2 102 28 C118 8 142 18 134 44 C158 34 174 58 156 86 C168 104 134 114 90 110 C42 116 14 104 22 88 Z"
          fill={p.burstOuter}
          opacity="0.94"
        />
        <path
          d="M36 86 C26 68 38 52 50 56 C48 36 66 26 76 46 C84 22 104 20 106 42 C122 26 138 38 128 58 C144 50 152 68 138 86 C132 102 50 104 36 86 Z"
          fill={p.burstInner}
          opacity="0.88"
        />
        <circle cx="28" cy="22" r="4" fill="#FDE047" />
        <circle cx="152" cy="24" r="3.5" fill="#FB923C" />
        <circle cx="164" cy="64" r="3" fill="#FDE047" />
      </svg>
    );
  }
  if (style === 'blood') {
    return (
      <svg viewBox="0 0 180 120" className="pointer-events-none absolute -inset-x-6 -top-6 h-[112px] w-[176px]" aria-hidden="true">
        <path d="M10 100 L166 10 L172 22 L20 112 Z" fill={p.burstOuter} opacity="0.92" />
        <path d="M22 18 L160 104 L152 114 L14 30 Z" fill="#450A0A" opacity="0.88" />
        <path d="M40 12 L124 104 L112 108 L32 22 Z" fill={p.burstInner} opacity="0.72" />
        <circle cx="22" cy="62" r="6" fill={p.burstOuter} />
        <circle cx="158" cy="54" r="7" fill={p.burstOuter} />
        <circle cx="144" cy="96" r="5" fill="#DC2626" />
        <circle cx="48" cy="96" r="4.5" fill="#991B1B" />
        <path d="M90 100 L94 118 L86 118 Z" fill={p.burstOuter} />
        <path d="M118 96 L122 116 L114 116 Z" fill="#DC2626" />
      </svg>
    );
  }
  if (style === 'gold') {
    return (
      <svg viewBox="0 0 180 120" className="pointer-events-none absolute -inset-x-6 -top-6 h-[112px] w-[176px]" aria-hidden="true">
        <path
          d="M90 6 L142 22 L148 66 C148 88 122 106 90 114 C58 106 32 88 32 66 L38 22 Z"
          fill={p.burstOuter}
          stroke="#451A03"
          strokeWidth="4"
        />
        <path
          d="M90 16 L132 29 L137 64 C137 82 116 96 90 103 C64 96 43 82 43 64 L48 29 Z"
          fill={p.burstInner}
          opacity="0.9"
        />
        <path d="M140 16 L145 28 L158 31 L146 37 L142 50 L137 38 L124 34 L136 28 Z" fill="#FFFFFF" />
        <circle cx="24" cy="36" r="4" fill="#FEF08A" />
      </svg>
    );
  }
  if (style === 'poison') {
    return (
      <svg viewBox="0 0 180 120" className="pointer-events-none absolute -inset-x-6 -top-6 h-[112px] w-[176px]" aria-hidden="true">
        <path
          d="M34 40 C16 32 22 12 42 20 C52 2 78 6 76 26 C96 8 126 14 118 36 C142 20 162 40 146 60 C168 72 156 102 132 94 C122 116 94 114 90 96 C78 118 50 112 48 92 C22 102 10 74 30 62 C12 52 20 38 34 40 Z"
          fill={p.burstOuter}
          stroke="#1A2E05"
          strokeWidth="3"
        />
        <circle cx="26" cy="24" r="7" fill={p.burstInner} />
        <circle cx="152" cy="22" r="8" fill={p.burstInner} />
        <circle cx="156" cy="96" r="6" fill={p.burstInner} />
      </svg>
    );
  }
  // Sharp spiky comic starburst (yellow, orange, ice, lightning)
  return (
    <svg viewBox="0 0 180 120" className="pointer-events-none absolute -inset-x-6 -top-6 h-[112px] w-[176px]" aria-hidden="true">
      <polygon
        points="90,2 104,32 134,8 126,40 164,28 140,56 176,66 138,78 158,108 120,92 112,118 90,94 68,118 60,92 22,108 42,78 4,66 40,56 16,28 54,40 46,8 76,32"
        fill={p.burstOuter}
        stroke={p.titleStroke}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <polygon
        points="90,18 102,42 126,26 118,48 146,44 126,62 152,70 124,78 138,98 108,86 102,104 90,86 78,104 72,86 42,98 56,78 28,70 54,62 34,44 62,48 54,26 78,42"
        fill={p.burstInner}
        opacity="0.92"
      />
      <path d="M24 22 L28 30 L36 32 L28 36 L24 44 L20 36 L12 32 L20 30 Z" fill="#FFFFFF" />
      <path d="M156 14 L159 20 L165 22 L159 25 L156 31 L153 25 L147 22 L153 20 Z" fill="#FFFFFF" />
    </svg>
  );
}

export function FloatingCombatBadge({ ft }: { ft: FloatingCombatText }) {
  // 1. GREEN STARBURST "+ CURA" (matching user's exact attached heal reference image!)
  if (ft.isHeal) {
    return (
      <div
        className="animate-heal-burst pointer-events-none absolute z-20 whitespace-nowrap text-center"
        style={{ left: `${ft.x}px`, top: `${ft.y}px` }}
      >
        <div className="relative flex flex-col items-center">
          {/* Spiky lime-emerald comic starburst behind the + CURA badge */}
          <svg
            viewBox="0 0 210 130"
            className="pointer-events-none absolute -top-5 h-[112px] w-[178px] drop-shadow-[0_4px_6px_rgba(0,0,0,0.45)]"
            aria-hidden="true"
          >
            <polygon
              points="105,4 118,34 148,12 138,44 176,26 154,56 202,58 158,76 188,104 144,92 136,124 105,98 74,124 66,92 22,104 52,76 8,58 56,56 34,26 72,44 62,12 92,34"
              fill="#22C55E"
              stroke="#FFFFFF"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <polygon
              points="105,18 116,42 140,24 132,50 162,38 144,62 182,64 146,78 168,96 134,86 126,110 105,88 84,110 76,86 42,96 64,78 28,64 66,62 48,38 78,50 70,24 94,42"
              fill="#A3E635"
              opacity="0.95"
            />
            {/* Floating comic mini-stars & shards matching reference */}
            <path d="M18 22 L22 30 L30 32 L22 36 L18 44 L14 36 L6 32 L14 30 Z" fill="#84CC16" stroke="#14532D" strokeWidth="1.5" />
            <path d="M186 24 L189 31 L196 33 L189 36 L186 43 L183 36 L176 33 L183 31 Z" fill="#BEF264" stroke="#14532D" strokeWidth="1.5" />
            <polygon points="170,114 186,104 182,118" fill="#4ADE80" />
            <polygon points="34,110 20,98 28,118" fill="#84CC16" />
          </svg>

          {/* Row: Chunky green '+' emblem + HUGE glossy white extruded number */}
          <div className="relative flex items-center gap-0.5 leading-none">
            <span
              className="comic-font inline-flex h-[30px] w-[30px] items-center justify-center rounded-md border-[2.5px] border-[#052E16] bg-gradient-to-b from-[#A3E635] via-[#22C55E] to-[#15803D] text-[24px] leading-none text-[#FFFFFF] shadow-[0_3px_0_#052E16]"
              style={{
                WebkitTextStroke: '1.5px #052E16',
                transform: 'rotate(-6deg)',
              }}
            >
              +
            </span>
            <span
              className="comic-font text-[34px] leading-none text-[#FFFFFF]"
              style={{
                WebkitTextStroke: '3px #052E16',
                paintOrder: 'stroke fill',
                textShadow: '0 4px 0 #14532D, 0 7px 10px rgba(0,0,0,0.55)',
              }}
            >
              {ft.text.replace(/^\+/, '')}
            </span>
          </div>

          {/* Stacked glossy lime-green "CURA" word */}
          <span
            className="comic-font relative -mt-1 text-[22px] uppercase leading-none"
            style={{
              background: 'linear-gradient(180deg, #ECFCCB 0%, #84CC16 42%, #16A34A 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              WebkitTextStroke: '2.5px #052E16',
              paintOrder: 'stroke fill',
              filter: 'drop-shadow(0 3px 0 #052E16) drop-shadow(0 5px 6px rgba(0,0,0,0.5))',
            }}
          >
            {ft.subLabel ?? 'CURA'}
          </span>
        </div>
      </div>
    );
  }

  // 2. CHUNKY CLASH-STYLE "CRÍTICO!" BADGES (8 hero-matched styles from user's sheet!)
  if (ft.isCrit) {
    const style: CritStyle = ft.critStyle ?? 'orange';
    const p = CRIT_PALETTES[style];
    return (
      <div
        className="animate-crit-slash pointer-events-none absolute z-30 whitespace-nowrap text-center"
        style={{ left: `${ft.x}px`, top: `${ft.y}px` }}
      >
        <div className="relative flex flex-col items-center px-3 py-1">
          <CritBackdropSvg style={style} p={p} />
          <span
            className="comic-font relative text-[28px] uppercase leading-[0.95]"
            style={{
              background: p.titleFill,
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              WebkitTextStroke: `3px ${p.titleStroke}`,
              paintOrder: 'stroke fill',
              filter: `drop-shadow(0 3px 0 ${p.extrude}) drop-shadow(0 6px 8px rgba(0,0,0,0.65))`,
            }}
          >
            CRÍTICO!
          </span>
          <span
            className="comic-font relative -mt-0.5 text-[36px] leading-[0.92]"
            style={{
              background: p.numFill,
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              WebkitTextStroke: `3.2px ${p.numStroke}`,
              paintOrder: 'stroke fill',
              filter: `drop-shadow(0 4px 0 ${p.extrude}) drop-shadow(0 7px 10px rgba(0,0,0,0.72))`,
            }}
          >
            {ft.text}
          </span>
          {ft.subLabel && (
            <span
              className="relative mt-0.5 rounded px-1.5 py-0.5 text-[10px] font-black tracking-wide shadow"
              style={{ backgroundColor: p.subBg, color: p.subText }}
            >
              {ft.subLabel}
            </span>
          )}
        </div>
      </div>
    );
  }

  // 3. ENLARGED, HIGH-CONTRAST NORMAL DAMAGE NUMBERS
  return (
    <div
      className="animate-float-dmg pointer-events-none absolute z-10 whitespace-nowrap text-center"
      style={{ left: `${ft.x}px`, top: `${ft.y}px` }}
    >
      <div className="flex flex-col items-center">
        <span
          className="comic-font leading-none"
          style={{
            fontSize: ft.isCombo ? '30px' : '26px',
            color: ft.color === '#FFFFFF' ? '#FFF8DC' : ft.color,
            WebkitTextStroke: '3px #1F0D04',
            paintOrder: 'stroke fill',
            textShadow: '0 3px 0 #1F0D04, 0 5px 8px rgba(0,0,0,0.75)',
          }}
        >
          {ft.text}
        </span>
        {ft.subLabel && (
          <span
            className="comic-font -mt-0.5 rounded bg-black/75 px-1.5 py-px text-[10px] uppercase leading-tight tracking-wide shadow"
            style={{ color: ft.color }}
          >
            {ft.subLabel}
          </span>
        )}
      </div>
    </div>
  );
}
