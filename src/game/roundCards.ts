import type { RoundCardDef } from './types';

// 12 balanced tactical round cards (4 Red Dano, 4 Green Cura, 4 Purple Especial).
// Player picks 1 of 4 random cards BEFORE each round; effects last strictly for that round (zero stacking).
export const ROUND_CARDS: RoundCardDef[] = [
  // --- DANO (4 cartas vermelhas) ---
  {
    id: 'furia_arena',
    name: 'Fúria da Arena',
    category: 'dano',
    description: '+8% de dano pro time todo no round.',
    imageUrl: '/assets/aistudio/Captura_de_tela_2026-12-20_160603_9ca143f7.png',
  },
  {
    id: 'primeiro_golpe',
    name: 'Primeiro Golpe',
    category: 'dano',
    description: 'O primeiro ataque de cada personagem dá +30% de dano.',
    imageUrl: '/assets/aistudio/Captura_de_tela_2026-12-20_160609_5f7ab30f.png',
  },
  {
    id: 'olho_certeiro',
    name: 'Olho Certeiro',
    category: 'dano',
    description: '+12% de chance de crítico e o crítico dá o dobro.',
    imageUrl: '/assets/aistudio/Captura_de_tela_2026-12-20_160619_827bb559.png',
  },
  {
    id: 'ultimo_suspiro',
    name: 'Último Suspiro',
    category: 'dano',
    description: 'Personagem com menos de 40% de vida dá +20% de dano.',
    imageUrl: '/assets/aistudio/Captura_de_tela_2026-12-20_160628_cf4e3e49.png',
  },

  // --- CURA (4 cartas verdes) ---
  {
    id: 'fonte_vida',
    name: 'Fonte da Vida',
    category: 'cura',
    description: 'Cura 12% da vida de todo o time no começo do round.',
    imageUrl: '/assets/aistudio/Captura_de_tela_2026-12-20_160635_07837ed4.png',
  },
  {
    id: 'casco_protetor',
    name: 'Casco Protetor',
    category: 'cura',
    description: 'Todo o time começa com escudo de 10% da vida.',
    imageUrl: '/assets/aistudio/Captura_de_tela_2026-12-20_160640_58e1e958.png',
  },
  {
    id: 'regeneracao',
    name: 'Regeneração',
    category: 'cura',
    description: 'Cura 2% da vida a cada turno, até o round acabar.',
    imageUrl: '/assets/aistudio/Captura_de_tela_2026-12-20_160648_c46485e3.png',
  },
  {
    id: 'nao_cai_nao',
    name: 'Não Cai Não',
    category: 'cura',
    description: 'O primeiro personagem que ia morrer fica com 1 de vida e cura 10%.',
    imageUrl: '/assets/aistudio/Captura_de_tela_2026-12-20_160655_290a57e1.png',
  },

  // --- ESPECIAL (4 cartas roxas) ---
  {
    id: 'comeco_acelerado',
    name: 'Começo Acelerado',
    category: 'especial',
    description: 'Todo o time começa com 25% da barrinha cheia.',
    imageUrl: '/assets/aistudio/Captura_de_tela_2026-12-20_160702_0a9258e4.png',
  },
  {
    id: 'cristal_carregado',
    name: 'Cristal Carregado',
    category: 'especial',
    description: 'A barrinha enche 30% mais rápido no round.',
    imageUrl: '/assets/aistudio/Captura_de_tela_2026-12-20_160710_d7ab1206.png',
  },
  {
    id: 'especial_brutal',
    name: 'Especial Brutal',
    category: 'especial',
    description: 'O especial dá +20% de dano ou cura.',
    imageUrl: '/assets/aistudio/Captura_de_tela_2026-12-20_160716_6bf625df.png',
  },
  {
    id: 'eco_poder',
    name: 'Eco do Poder',
    category: 'especial',
    description: 'Depois de usar o especial, a barrinha já volta com 30%.',
    imageUrl: '/assets/aistudio/Captura_de_tela_2026-12-20_160725_69cc67bb.png',
  },
];

export function pickRandomRoundCards(matchRound: number, count = 4): RoundCardDef[] {
  // Round 3 (Desempate 1–1): ALWAYS show all 4 Purple Especial cards!
  if (matchRound >= 3) {
    return ROUND_CARDS.filter((c) => c.category === 'especial');
  }
  // Round 1 & Round 2: ONLY Red (dano) & Green (cura) cards!
  const pool = ROUND_CARDS.filter((c) => c.category === 'dano' || c.category === 'cura');
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}
