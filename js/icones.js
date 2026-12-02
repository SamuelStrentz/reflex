// Banque d'icônes : plus de 8 000 pictogrammes, associés aux denrées par leur nom
// icones/index.json : { rayons: [...], i: [[nom, indiceRayon, categorie, sousCategorie, fichier], ...] }

const STOP = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'd', 'l', 'a', 'au', 'aux', 'en', 'et', 'un', 'une', 'avec', 'sans', 'pour', 'sur', 'x']);
const SYN = { pq: 'papier toilette', oeuf: 'oeufs', yaourts: 'yaourt', pates: 'pate', mdd: '', bio: '' };

const plat = (s) => (s || '').toString().toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[̀-ͯ]/g, '');
const stem = (t) => (t.length > 4 && t.endsWith('eaux') ? t.slice(0, -1) : t.length > 3 && /[sx]$/.test(t) ? t.slice(0, -1) : t);
export function toks(s) {
  const out = [];
  for (let t of plat(s).split(/[^a-z0-9]+/)) {
    if (!t || STOP.has(t) || /^\d/.test(t)) continue;
    if (SYN[t] !== undefined) { for (const u of SYN[t].split(' ')) if (u) out.push(stem(u)); continue; }
    out.push(stem(t));
  }
  return out;
}

// Rayons de la banque à privilégier selon nos familles
export const RAYONS_PAR_FAMILLE = {
  fruits: ['Fruits & légumes', 'Épicerie sucrée'],
  legumes: ['Fruits & légumes'],
  viandes: ['Viande'],
  poissons: ['Poisson & fruits de mer'],
  laitiers: ['Crèmerie & œufs', 'Fromages'],
  plats: ['Crèmerie & œufs', 'Épicerie salée', 'Viande'],
  epicerie: ['Épicerie salée', 'Pâtes & riz', 'Poisson & fruits de mer'],
  'epicerie-sucree': ['Épicerie sucrée', 'Épicerie salée'],
  boulangerie: ['Boulangerie & pâtisserie', 'Épicerie sucrée'],
  'boissons-zone': ['Boissons sans alcool', 'Alcools', 'Crèmerie & œufs'],
  surgeles: ['Surgelés'],
  hygiene: ['Hygiène & beauté'],
  maison: ['Entretien & maison'],
  pharmacie: ['Hygiène & beauté'],
  bricolage: ['Entretien & maison'],
  animaux: ['Animaux'],
};

// Choix imposés pour des denrées courantes (sinon la correspondance automatique prend une variante)
const IMPOSES = {
  'cordon bleu': 'Cordons bleus de poulet', 'cordons bleus': 'Cordons bleus de poulet', 'oeuf': 'Œufs plein air', 'oeufs': 'Œufs plein air',
  'papier toilette': 'Papier toilette blanc', 'terrine': 'Terrine de campagne', 'miel': 'Miel de fleurs', 'essuie-tout': 'Essuie-tout (rouleau)',
  'riz': 'Riz blanc', 'riz long': 'Riz blanc', 'lait': 'Lait demi-écrémé', 'beurre': 'Beurre doux', 'pain': 'Pain de campagne',
  'steak hache': 'Steaks hachés pur bœuf', 'boeuf hache': 'Steaks hachés pur bœuf', 'poulet': 'Poulet entier', 'lessive liquide': 'Lessive liquide (bidon)',
  'biere': 'Bière blonde (générique)', 'sucre': 'Sucre en poudre (semoule)', 'farine': 'Farine de blé T55', 'huile': 'Huile de tournesol',
  "huile d'olive": "Huile d'olive vierge extra", 'sel': 'Sel fin', 'semoule': 'Semoule de blé', 'couscous': 'Couscous moyen', 'crevette': 'Crevettes roses', 'cafe': 'Café moulu', 'the': 'Thé noir',
};

// Icônes des catégories (nom d'une icône de la banque)
export const ICONES_CATEGORIES = {
  // familles
  fruits: 'Pomme Gala', legumes: 'Carotte', viandes: 'Entrecôte', poissons: 'Filet de cabillaud', laitiers: 'Camembert', plats: 'Lasagnes',
  epicerie: 'Spaghetti', 'epicerie-sucree': 'Miel de fleurs', boulangerie: 'Baguette', 'boissons-zone': "Jus d'orange", surgeles: 'Petits pois surgelés',
  hygiene: 'Gel douche', maison: 'Lessive liquide (bidon)', pharmacie: 'Paracétamol', bricolage: 'Piles', animaux: 'Croquettes chien adulte',
  // sous-catégories
  agrumes: 'Orange navel', pepins: 'Poire Williams', noyau: 'Pêche jaune', rouges: 'Fraise', exotiques: 'Ananas', 'fruits-autres': 'Raisin blanc',
  racines: 'Pomme de terre', bulbes: 'Oignon jaune', feuilles: 'Laitue', choux: 'Brocoli', legfruits: 'Tomate Roma', courges: 'Citrouille',
  champignons: 'Champignon de Paris', 'legumes-autres': 'Petits pois', herbes: 'Persil plat',
  boeuf: 'Entrecôte', veau: 'Carré de veau', porc: 'Côte de porc', poulet: 'Poulet entier', volaille: 'Cuisse de dinde', agneau: "Gigot d'agneau",
  charcuterie: 'Jambon blanc', terrines: 'Terrine de campagne', elabores: 'Cordons bleus de poulet',
  poisson: 'Filet de cabillaud', 'poisson-fume': 'Saumon fumé', mer: 'Crevettes roses',
  lait: 'Lait demi-écrémé', yaourts: 'Yaourt nature', 'desserts-lait': 'Crème dessert chocolat', creme: 'Crème fraîche épaisse', fromages: 'Camembert',
  oeufs: 'Œufs plein air', beurre: 'Beurre doux', frais: 'Ravioles du Dauphiné',
  restes: 'Boîte de conservation', traiteur: 'Lasagnes',
  pates: 'Spaghetti', riz: 'Riz blanc', cereales: 'Semoule de blé', legumineuses: 'Lentilles vertes', conserves: 'Petits pois carottes',
  sauces: 'Coulis de tomates', condiments: 'Moutarde de Dijon', huiles: "Huile d'olive vierge extra", vinaigres: 'Vinaigre de vin rouge',
  epices: 'Poivre noir', sel: 'Sel fin', soupes: 'Velouté de légumes', aides: 'Bouillon de volaille', apero: 'Chips nature',
  'patisserie-maison': 'Sucre en poudre (semoule)', farines: 'Farine de blé T55', chocolat: 'Chocolat noir', petitdej: 'Muesli',
  biscuits: 'Petits beurre', secs: 'Noix',
  pain: 'Baguette', viennoiseries: 'Croissant', biscottes: 'Biscottes',
  eaux: 'Eau plate', 'sodas-jus': "Jus d'orange", sirops: 'Sirop de grenadine', bieres: 'Bière blonde (générique)', vins: 'Vin rouge', spiritueux: 'Whisky',
  'surg-legumes': 'Petits pois surgelés', 'surg-fruits': 'Framboises surgelées', 'surg-frites': 'Frites surgelées', 'surg-pizzas': 'Pizza margherita',
  glaces: 'Glace vanille',
  cheveux: 'Shampooing', corps: 'Gel douche', dents: 'Dentifrice', soins: 'Crème hydratante', maquillage: 'Mascara', rasage: 'Rasoir',
  feminine: 'Serviettes hygiéniques', cotons: 'Cotons démaquillants',
  lessive: 'Lessive liquide (bidon)', vaisselle: 'Liquide vaisselle', nettoyants: 'Nettoyant multi-usages', papier: 'Papier toilette blanc',
  emballages: 'Sacs poubelle', eponges: 'Éponge',
  medicaments: 'Paracétamol', pansements: 'Pansements', desinfection: 'Désinfectant', materiel: 'Thermomètre', vitamines: 'Vitamine C',
  piles: 'Piles', colle: 'Colle', outils: 'Tournevis', 'maison-autres': 'Ampoule',
  chien: 'Croquettes chien adulte', friandises: 'Friandises chien', 'animaux-soins': 'Antiparasitaire', jouets: 'Balle pour chien', chat: 'Croquettes chat adulte',
};

let data = null, prep = null, loading = null, parNom = null;
const memo = new Map();
const SEUIL_DOUTE = 0.8, ECART_DOUTE = 0.02;

export function preparer(json) {
  data = json;
  prep = json.i.map(([nom, r, cat, sc, f], i) => {
    const sansParenth = nom.replace(/\([^)]*\)/g, ' ');
    return {
      i, nom, r: json.rayons[r], f,
      nt: [...new Set(toks(sansParenth))],
      tous: new Set(toks(`${nom} ${cat} ${sc}`)),
      variante: /\(/.test(nom),
      surgele: json.rayons[r] === 'Surgelés',
    };
  }).filter((x) => x.nt.length);
  parNom = new Map();
  for (const [nom, , , , f] of json.i) if (!parNom.has(plat(nom))) parNom.set(plat(nom), f);
  memo.clear();
  return prep;
}

export function loadIcones() {
  if (prep) return Promise.resolve(prep);
  loading ??= fetch('./icones/index.json').then((r) => r.json()).then(preparer).catch((e) => { loading = null; throw e; });
  return loading;
}
export const iconesPretes = () => !!prep;
export const urlIcone = (f) => './icones/' + f;

const egal = (a, b) => a === b || (a.length >= 5 && b.length >= 5 && (a.startsWith(b) || b.startsWith(a)));

// Meilleure icône pour un nom de denrée (famille = id de catégorie de niveau 1, optionnelle)
// Icône par son nom exact dans la banque
export const iconeParNom = (nom) => parNom?.get(plat(nom)) || null;

// Icône d'une catégorie (niveau 1 ou 2)
export function iconeCategorie(id, famille) {
  const nom = ICONES_CATEGORIES[id];
  if (!nom || !prep) return null;
  return iconeParNom(nom) || trouverIcone(nom, famille);
}

export function trouverIcone(nom, famille) {
  if (!prep) return null;
  const cle = plat(nom).trim() + '|' + (famille || '');
  if (memo.has(cle)) return memo.get(cle);
  const r = calculerIcone(nom, famille);
  memo.set(cle, r);
  return r;
}

// Comme trouverIcone, mais indique aussi si le choix est douteux (plusieurs icônes différentes à égalité, ou score faible)
export function evaluerIcone(nom, famille) {
  if (!prep) return { f: null, doute: false };
  const r = calculerIcone(nom, famille, true);
  return r || { f: null, doute: false };
}

function calculerIcone(nom, famille, detail) {
  const sur = (f) => (detail ? { f, doute: false, s1: 9, s2: 0 } : f);
  const impose = IMPOSES[plat(nom).trim().replace(/s$/, '')] || IMPOSES[plat(nom).trim()];
  if (impose && parNom.get(plat(impose))) return sur(parNom.get(plat(impose)));
  const exact = parNom.get(plat(nom).trim());
  if (exact) return sur(exact);
  const q = [...new Set(toks(nom))];
  if (!q.length) return null;
  const pref = RAYONS_PAR_FAMILLE[famille] || null;
  const veutSurgele = q.some((t) => /^surg|^congel/.test(t)) || !!pref?.includes('Surgelés');
  // 1er passage sans le rayon Surgelés (sauf demande explicite), 2e passage avec, faute de mieux
  for (const avecSurgeles of veutSurgele ? [true] : [false, true]) {
    let best = null, second = null;
    for (const x of prep) {
      if (x.surgele && !avecSurgeles) continue;
      let hit = 0;
      for (const t of x.nt) if (q.some((u) => egal(t, u))) hit++;
      if (!hit) continue;
      let qhit = 0;
      for (const u of q) if (x.tous.has(u) || x.nt.some((t) => egal(t, u))) qhit++;
      let s = (hit / x.nt.length) * 0.6 + (qhit / q.length) * 0.4;
      if (hit === x.nt.length) s += 0.15;
      // le nom principal de la denrée (premier mot) doit figurer dans le nom de l'icône
      s += x.nt.some((t) => egal(t, q[0])) ? 0.1 : -0.3;
      s -= 0.03 * Math.max(0, x.nt.length - q.length);
      if (x.variante) s -= 0.03;
      if (pref) s += pref.includes(x.r) ? 0.15 : -0.3;
      s += hit * 0.01; // à score égal, l'icône qui reprend le plus de mots du nom
      if (!best || s > best.s || (s === best.s && x.nom.length < best.x.nom.length)) { second = best; best = { s, x }; }
      else if (!second || s > second.s) second = { s, x };
    }
    if (best && best.s >= 0.62) {
      if (!detail) return best.x.f;
      // doute : une autre icône d'un autre produit fait presque aussi bien, ou la correspondance est faible
      const autre = second && second.x.nt[0] !== best.x.nt[0] ? second.s : 0;
      return { f: best.x.f, s1: best.s, s2: autre, doute: best.s < SEUIL_DOUTE || (best.s < 1 && best.s - autre < ECART_DOUTE) };
    }
    second = null;
  }
  return null;
}

// Recherche pour le choix manuel d'une icône
export function chercherIcones(q, limit = 60) {
  if (!prep) return [];
  const qt = toks(q);
  if (!qt.length) return [];
  const res = [];
  for (const x of prep) {
    let ok = 0;
    for (const u of qt) if (x.tous.has(u) || x.nt.some((t) => t.startsWith(u))) ok++;
    if (ok === qt.length) res.push([x.nt.length + (x.variante ? 1 : 0), x]);
  }
  return res.sort((a, b) => a[0] - b[0]).slice(0, limit).map(([, x]) => ({ nom: x.nom, f: x.f, rayon: x.r }));
}
