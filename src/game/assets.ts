// Central static asset imports for Arena 1 Clash-of-Clans 3D CGI stage, heroes, tumbleweed, and UI icons.
import arenaWesternBg from '../assets/images/arena_western_clash_real_1797718827576.jpg';
import heroOrbela from '../assets/images/hero_orbela_3d_1797718847059.jpg';
import heroKrik from '../assets/images/hero_krik_3d_1797718846217.jpg';
import heroVelo from '../assets/images/hero_velo_3d_1797718846611.jpg';
import heroTartan from '../assets/images/hero_tartan_3d_1797718846023.jpg';
import heroAnciao from '../assets/images/hero_anciao_3d_1797718847282.jpg';
import heroOrbelaBack from '../assets/images/hero_orbela_back_1797721103574.jpg';
import heroKrikBack from '../assets/images/hero_krik_back_1797721102890.jpg';
import heroVeloBack from '../assets/images/hero_velo_back_1797721103677.jpg';
import heroTartanBack from '../assets/images/hero_tartan_back_1797721103959.jpg';
import heroAnciaoBack from '../assets/images/hero_anciao_back_1797721104829.jpg';
import propTumbleweed from '../assets/images/prop_tumbleweed_1797718299154.jpg';
import iconPasse from '../assets/images/icon_passe_1797718297023.jpg';
import iconBaus from '../assets/images/icon_baus_1797718297925.jpg';
import iconLoja from '../assets/images/icon_loja_1797718298521.jpg';
import iconCartas from '../assets/images/icon_cartas_1797718300850.jpg';
import iconCaldeirao from '../assets/images/icon_caldeirao_1797718298839.jpg';
import iconBatalhar from '../assets/images/icon_batalhar_1797718317429.jpg';
import iconArenas from '../assets/images/icon_arenas_1797718321554.jpg';
import iconOuro from '../assets/images/icon_ouro_1797718827832.jpg';
import iconDiamante from '../assets/images/icon_diamante_1797718828070.jpg';
import iconTrofeu from '../assets/images/icon_trofeu_1797718829493.jpg';

export const ARENA1_ASSETS = {
  bg: arenaWesternBg,
  tumbleweed: propTumbleweed,
  heroes: {
    orbela: heroOrbela,
    krik: heroKrik,
    velo: heroVelo,
    tartan: heroTartan,
    anciao: heroAnciao,
  } as Record<string, string>,
  heroesBack: {
    orbela: heroOrbelaBack,
    krik: heroKrikBack,
    velo: heroVeloBack,
    tartan: heroTartanBack,
    anciao: heroAnciaoBack,
  } as Record<string, string>,
  heroesTurnaround: {
    orbela: '/assets/aistudio/WhatsApp_Image_2026-12-19_at_18.21.23_2d13aa1b.jpg',
  } as Record<string, string>,
  icons: {
    passe: iconPasse,
    baus: iconBaus,
    loja: iconLoja,
    cartas: iconCartas,
    caldeirao: iconCaldeirao,
    batalhar: iconBatalhar,
    arenas: iconArenas,
    ouro: iconOuro,
    diamante: iconDiamante,
    trofeu: iconTrofeu,
  },
};
