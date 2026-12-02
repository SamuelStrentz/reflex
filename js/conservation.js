// Dates de consommation automatiques (DLC / DDM / DCR) selon la denrée, le lieu et l'état (fermé, ouvert, décongelé).
// Durées indicatives en jours, d'après les recommandations courantes (ANSES, DGAL, fabricants).
// Une date saisie à la main prévaut toujours.
import { cat2 as sousCat, norm } from './categories.js';

// DLC : à consommer jusqu'au (périssable) · DDM : à consommer de préférence avant · DCR : date de consommation recommandée (produits bruts, maison)
// [type, frigo fermé, frigo ouvert, congélateur, placard fermé, placard ouvert, après décongélation (au frigo)]
// null = pas de limite pratique ; 0 = à consommer le jour même
const R = {
  // Fruits
  agrumes: ['DCR', 21, 5, 180, 10, 2, 2], pepins: ['DCR', 30, 3, 240, 10, 2, 2], noyau: ['DCR', 5, 2, 240, 3, 1, 2],
  rouges: ['DCR', 3, 1, 240, 1, 1, 1], exotiques: ['DCR', 7, 2, 180, 6, 2, 2], 'fruits-autres': ['DCR', 7, 2, 240, 5, 2, 2],
  // Légumes et herbes
  racines: ['DCR', 21, 5, 240, 21, 3, 2], bulbes: ['DCR', 21, 7, 180, 30, 7, 2], feuilles: ['DCR', 5, 2, 180, 1, 1, 1],
  choux: ['DCR', 10, 4, 240, 4, 2, 2], legfruits: ['DCR', 7, 3, 240, 4, 2, 2], courges: ['DCR', 30, 5, 240, 60, 5, 2],
  champignons: ['DCR', 5, 2, 240, 1, 1, 1], 'legumes-autres': ['DCR', 7, 3, 240, 3, 1, 2], herbes: ['DCR', 7, 3, 180, 2, 1, 1],
  // Viandes et charcuterie
  boeuf: ['DLC', 4, 2, 270, 0, 0, 1], veau: ['DLC', 4, 2, 240, 0, 0, 1], porc: ['DLC', 4, 2, 180, 0, 0, 1],
  poulet: ['DLC', 3, 2, 270, 0, 0, 1], volaille: ['DLC', 3, 2, 240, 0, 0, 1], agneau: ['DLC', 4, 2, 240, 0, 0, 1],
  charcuterie: ['DLC', 10, 4, 60, 0, 0, 2], terrines: ['DLC', 14, 4, 60, 0, 0, 2], elabores: ['DLC', 3, 2, 90, 0, 0, 1],
  // Poissons
  poisson: ['DLC', 2, 1, 180, 0, 0, 1], 'poisson-fume': ['DLC', 14, 3, 60, 0, 0, 1], mer: ['DLC', 2, 1, 120, 0, 0, 1],
  // Laitiers, œufs, frais
  lait: ['DDM', 90, 3, 90, 90, 1, 2], yaourts: ['DLC', 21, 3, 60, 1, 1, 2], 'desserts-lait': ['DLC', 21, 2, 60, 1, 1, 1],
  creme: ['DLC', 21, 4, 90, 1, 1, 2], fromages: ['DLC', 21, 10, 120, 2, 1, 3], oeufs: ['DCR', 28, 2, 240, 21, 1, 1],
  beurre: ['DLC', 60, 30, 180, 5, 5, 14], frais: ['DLC', 14, 3, 60, 1, 1, 2],
  // Plats
  restes: ['DCR', 3, 3, 90, 0, 0, 1], traiteur: ['DLC', 5, 2, 90, 0, 0, 1],
  // Placard salé
  pates: ['DDM', 730, 365, null, 730, 365, 2], riz: ['DDM', 730, 365, null, 730, 365, 2], cereales: ['DDM', 365, 180, null, 365, 180, 2],
  legumineuses: ['DDM', 730, 365, null, 730, 365, 2], conserves: ['DDM', 1095, 3, 90, 1095, 1, 2], sauces: ['DDM', 365, 5, 90, 365, 1, 2],
  condiments: ['DDM', 365, 60, null, 365, 30, 2], huiles: ['DDM', 540, 180, null, 540, 180, 30], vinaigres: ['DDM', null, null, null, null, null, null],
  epices: ['DDM', 730, 365, null, 730, 365, 30], sel: ['DDM', null, null, null, null, null, null], soupes: ['DDM', 365, 3, 90, 365, 1, 2],
  aides: ['DDM', 365, 180, null, 365, 180, 2], apero: ['DDM', 180, 7, null, 180, 7, 2],
  // Placard sucré
  'patisserie-maison': ['DDM', 730, 365, null, 730, 365, 30], farines: ['DDM', 365, 180, null, 365, 180, 30], chocolat: ['DDM', 365, 90, 365, 365, 90, 14],
  petitdej: ['DDM', 365, 90, null, 365, 90, 7], biscuits: ['DDM', 180, 14, 180, 180, 14, 7], secs: ['DDM', 365, 90, 365, 365, 90, 14],
  // Pain
  pain: ['DCR', 5, 3, 90, 3, 2, 2], viennoiseries: ['DCR', 3, 2, 60, 2, 1, 1], biscottes: ['DDM', 365, 30, null, 365, 30, 7],
  // Boissons
  eaux: ['DDM', 365, 3, null, 365, 2, 3], 'sodas-jus': ['DDM', 270, 4, 180, 270, 1, 3], sirops: ['DDM', 540, 90, null, 540, 60, 7],
  bieres: ['DDM', 270, 1, null, 270, 1, 1], vins: ['DDM', null, 5, null, null, 3, 3], spiritueux: ['DDM', null, null, null, null, null, null],
  // Surgelés (hors congélateur : à consommer vite)
  'surg-legumes': ['DDM', 2, 2, 365, 0, 0, 2], 'surg-fruits': ['DDM', 2, 2, 365, 0, 0, 2], 'surg-frites': ['DDM', 1, 1, 365, 0, 0, 1],
  'surg-pizzas': ['DDM', 1, 1, 365, 0, 0, 1], glaces: ['DDM', 0, 0, 365, 0, 0, 0],
};

// Cas particuliers selon le nom (le premier qui correspond l'emporte) : mêmes positions, undefined = valeur de la sous-catégorie
const NOMS = [
  [/\bhache/, [, 2, 1, 90, , , 1]],
  [/\buht\b|longue conservation|\bbrique\b/, [, 120, 3, , 120, 1]],
  [/\blait\b.*\b(frais|cru|microfiltre)/, ['DLC', 7, 2, , 0, 0]],
  [/\bcreme\b.*\bliquide/, [, 120, 3, , 120, 1]],
  [/\b(lardon|bacon)/, [, 14, 3]],
  [/\bjambon\b(?!.*cru)/, [, 7, 3]],
  [/\b(saucisson|chorizo|coppa|jambon cru|viande sechee)/, [, 60, 21, , 60, 14]],
  [/\brape\b/, [, 30, 5]],
  [/\b(parmesan|comte|beaufort|gruyere|emmental|mimolette|cantal)/, [, 60, 21]],
  [/\b(mozzarella|burrata|ricotta|fromage frais|chevre frais)/, [, 14, 3]],
  [/\bpain de mie\b|\bpain burger|\bwraps?\b|tortilla/, [, 14, 7, , 10, 5]],
  [/\bbaguette\b/, [, 2, 1, , 1, 1]],
  [/\bconfiture|pate a tartiner/, [, , 30, , , 60]],
  [/\bmiel\b|\bsucre\b|\bvinaigre\b/, ['DDM', null, null, null, null, null, null]],
  [/\bcafe\b/, [, , 30, , , 30]],
  [/\bpomme de terre|\bpatate/, [, 30, 3, , 30, 3]],
  [/\bbanane/, [, 5, 1, , 5, 1]],
  [/\bavocat/, [, 5, 1, , 4, 1]],
  [/\btomate\b(?!.*(coulis|concentre|pelee|conserve))/, [, 7, 3, , 5, 2]],
  [/\bail\b|\boignon|\becha?lote/, [, 30, 7, , 45, 7]],
  [/\bcitron/, [, 30, 7, , 14, 3]],
  [/\bpate brisee|pate feuilletee|pate sablee|pate a pizza/, ['DLC', 14, 1, 90, 0, 0, 1]],
];

let actif = true;
export const setDlcAuto = (on) => { actif = !!on; };
export const dlcAutoActif = () => actif;

const LIEU_SEC = new Set(['epicerie', 'reserve']);

// Règle de conservation d'une denrée : { type, frigo:[fermé, ouvert], congel, sec:[fermé, ouvert], decongele } ou null (non alimentaire)
export function regleDe(d) {
  if (!d) return null;
  const s = sousCat(d.cat2);
  if (!s || s.parent.nonAlim) return null;
  const base = R[d.cat2];
  if (!base) return null;
  const r = [...base];
  const n = norm(d.nom || '');
  for (const [re, v] of NOMS) {
    if (!re.test(n)) continue;
    v.forEach((x, i) => { if (x !== undefined) r[i] = x; });
    break;
  }
  return { type: r[0], frigo: [r[1], r[2]], congel: r[3], sec: [r[4], r[5]], decongele: r[6] };
}

const jour = (iso) => { const t = new Date(iso || Date.now()); t.setHours(0, 0, 0, 0); return t; };
const plus = (iso, j) => { const t = jour(iso); t.setDate(t.getDate() + j); return t; };
const ymd = (t) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;

// Le lot (ou un contenant du lot) est-il ouvert ?
export function estOuvert(l) {
  return !!(l.entame || l.ouvertLe);
}

// Date automatique d'un lot : { date 'AAAA-MM-JJ', type, etat: 'fermé' | 'ouvert' | 'congelé' | 'décongelé' } ou null
export function dlcAuto(l, d) {
  const r = regleDe(d);
  if (!r) return null;
  const depuis = l.lieuDepuis || l.dateEntree;
  if (l.lieu === 'congel') {
    if (r.congel == null) return null;
    return { date: ymd(plus(depuis, r.congel)), type: r.type, etat: 'congelé' };
  }
  const [ferme, ouvert] = LIEU_SEC.has(l.lieu) ? r.sec : r.frigo;
  let fin = null, etat = 'fermé';
  if (l.decongele) { fin = plus(depuis, r.decongele ?? 1); etat = 'décongelé'; }
  else if (ferme != null) fin = plus(l.dateEntree, ferme);
  if (estOuvert(l) && ouvert != null) {
    const o = plus(l.ouvertLe || l.dateEntree, ouvert);
    if (!fin || o < fin) { fin = o; etat = l.decongele ? 'décongelé' : 'ouvert'; }
  }
  return fin ? { date: ymd(fin), type: r.type, etat } : null;
}

// Date retenue pour un lot : la saisie manuelle d'abord, sinon l'automatique (si l'option est active)
export function dlcDe(l, d) {
  if (l.dlc) return { date: l.dlc, type: regleDe(d)?.type || 'DLC', manuel: true };
  return actif ? dlcAuto(l, d) : null;
}

// Mise à jour du suivi d'un lot quand il change (lieu, quantité) : date d'ouverture, de congélation, décongélation
export function suivreLot(avant, apres, now = new Date().toISOString()) {
  const l = { ...apres };
  if (avant && avant.lieu !== l.lieu) {
    l.lieuDepuis = now;
    if (avant.lieu === 'congel' && l.lieu !== 'congel') l.decongele = true;
    if (l.lieu === 'congel') delete l.decongele;
  }
  // Contenant entamé (mode « au contenant ») : ouvert à la première sortie partielle, refermé quand il ne reste que des contenants pleins
  if (l.unite !== 'u' && l.contenance > 0 && !l.entame) {
    const partiel = (l.qte % l.contenance) > 1e-6 && (l.qte % l.contenance) < l.contenance - 1e-6;
    if (partiel && !l.ouvertLe) l.ouvertLe = now;
    if (!partiel && l.ouvertLe && avant && Math.abs(avant.qte - l.qte) > 1e-6) delete l.ouvertLe;
  }
  return l;
}

// Libellé court : « DLC », « DDM », « DCR »
export const LIBELLES = { DLC: 'à consommer jusqu\'au', DDM: 'à consommer de préférence avant', DCR: 'à consommer de préférence avant' };
