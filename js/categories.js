// Arbre des catégories : niveau 1 (familles) → niveau 2 (sous-catégories)
// lieu = lieu de stockage proposé par défaut ; perissable = DLC affichée d'office ; mode = mode de saisie par défaut
export const CATEGORIES = [
  { id: 'fruits', nom: 'Fruits', emoji: '🍎', lieu: 'epicerie', mode: 'unite', sous: [
    { id: 'agrumes', nom: 'Agrumes', emoji: '🍊' },
    { id: 'pepins', nom: 'Pommes et poires', emoji: '🍐' },
    { id: 'noyau', nom: 'Fruits à noyau', emoji: '🍑' },
    { id: 'rouges', nom: 'Fruits rouges', emoji: '🍓' },
    { id: 'exotiques', nom: 'Fruits exotiques', emoji: '🍍' },
    { id: 'secs', nom: 'Fruits secs et à coque', emoji: '🥜', mode: 'poids' },
    { id: 'fruits-autres', nom: 'Autres fruits', emoji: '🍇' },
  ] },
  { id: 'legumes', nom: 'Légumes', emoji: '🥕', lieu: 'frigo', mode: 'unite', sous: [
    { id: 'racines', nom: 'Racines et tubercules', emoji: '🥔' },
    { id: 'feuilles', nom: 'Salades et feuilles', emoji: '🥬' },
    { id: 'choux', nom: 'Choux', emoji: '🥦' },
    { id: 'legfruits', nom: 'Légumes-fruits', emoji: '🍅' },
    { id: 'bulbes', nom: 'Oignons, ail, poireaux', emoji: '🧅' },
    { id: 'courges', nom: 'Courges', emoji: '🎃' },
    { id: 'champignons', nom: 'Champignons', emoji: '🍄' },
    { id: 'legumes-autres', nom: 'Autres légumes', emoji: '🫛' },
  ] },
  { id: 'viandes', nom: 'Viandes et poissons', emoji: '🥩', lieu: 'frigo', mode: 'unite', perissable: true, sous: [
    { id: 'boeuf', nom: 'Bœuf', emoji: '🥩' },
    { id: 'veau', nom: 'Veau', emoji: '🐄' },
    { id: 'porc', nom: 'Porc', emoji: '🐖' },
    { id: 'poulet', nom: 'Poulet', emoji: '🍗' },
    { id: 'volaille', nom: 'Autres volailles', emoji: '🦆' },
    { id: 'agneau', nom: 'Agneau et autres viandes', emoji: '🍖' },
    { id: 'charcuterie', nom: 'Charcuterie', emoji: '🥓', mode: 'poids' },
    { id: 'poisson', nom: 'Poissons', emoji: '🐟' },
    { id: 'mer', nom: 'Fruits de mer', emoji: '🦐', mode: 'poids' },
    { id: 'elabores', nom: 'Préparations', emoji: '🍔' },
  ] },
  { id: 'laitiers', nom: 'Œufs et laitiers', emoji: '🧀', lieu: 'frigo', mode: 'poids', perissable: true, sous: [
    { id: 'oeufs', nom: 'Œufs', emoji: '🥚', mode: 'unite' },
    { id: 'lait', nom: 'Lait', emoji: '🥛', unite: 'ml' },
    { id: 'fromages', nom: 'Fromages', emoji: '🧀' },
    { id: 'yaourts', nom: 'Yaourts et desserts', emoji: '🥣', mode: 'unite' },
    { id: 'creme', nom: 'Crème', emoji: '🍶', unite: 'ml' },
  ] },
  { id: 'feculents', nom: 'Féculents et céréales', emoji: '🍝', lieu: 'epicerie', mode: 'poids', sous: [
    { id: 'pates', nom: 'Pâtes', emoji: '🍝' },
    { id: 'riz', nom: 'Riz', emoji: '🍚' },
    { id: 'cereales', nom: 'Semoule et céréales', emoji: '🌾' },
    { id: 'farines', nom: 'Farines', emoji: '🫓' },
    { id: 'pain', nom: 'Pain et biscottes', emoji: '🥖' },
    { id: 'frais', nom: 'Pâtes fraîches et ravioles', emoji: '🥟', lieu: 'frigo', perissable: true },
    { id: 'petitdej', nom: 'Céréales du matin', emoji: '🥣' },
  ] },
  { id: 'legumineuses', nom: 'Légumineuses', emoji: '🫘', lieu: 'epicerie', mode: 'poids', sous: [
    { id: 'lentilles', nom: 'Lentilles', emoji: '🫘' },
    { id: 'poischiches', nom: 'Pois chiches', emoji: '🫘' },
    { id: 'haricots', nom: 'Haricots secs', emoji: '🫘' },
    { id: 'poiscasses', nom: 'Pois cassés', emoji: '🫛' },
    { id: 'legumineuses-autres', nom: 'Autres légumineuses', emoji: '🫘' },
  ] },
  { id: 'epicerie', nom: 'Épicerie', emoji: '🥫', lieu: 'epicerie', mode: 'poids', sous: [
    { id: 'conserves', nom: 'Conserves', emoji: '🥫' },
    { id: 'sauces', nom: 'Sauces et coulis', emoji: '🍅' },
    { id: 'sucre', nom: 'Sucre, miel, confitures', emoji: '🍯' },
    { id: 'chocolat', nom: 'Chocolat et confiseries', emoji: '🍫' },
    { id: 'biscuits', nom: 'Biscuits et gâteaux', emoji: '🍪' },
    { id: 'boissons', nom: 'Boissons', emoji: '🧃', unite: 'ml' },
    { id: 'cafe', nom: 'Café, thé, cacao', emoji: '☕' },
    { id: 'aides', nom: 'Aides culinaires', emoji: '🥄' },
  ] },
  { id: 'matieres', nom: 'Matières grasses et condiments', emoji: '🫒', lieu: 'epicerie', mode: 'poids', sous: [
    { id: 'beurre', nom: 'Beurre', emoji: '🧈', lieu: 'frigo' },
    { id: 'huiles', nom: 'Huiles', emoji: '🫒', unite: 'ml' },
    { id: 'vinaigres', nom: 'Vinaigres', emoji: '🍶', unite: 'ml' },
    { id: 'sel', nom: 'Sel et poivre', emoji: '🧂' },
    { id: 'epices', nom: 'Épices et herbes', emoji: '🌶️' },
    { id: 'condiments', nom: 'Moutarde et condiments', emoji: '🫙' },
  ] },
  // ----- Non alimentaire -----
  { id: 'maison', nom: 'Entretien', emoji: '🧴', lieu: 'reserve', mode: 'poids', nonAlim: true, sous: [
    { id: 'lessive', nom: 'Lessive et adoucissant', emoji: '🧺', unite: 'ml' },
    { id: 'vaisselle', nom: 'Vaisselle', emoji: '🍽️', unite: 'ml' },
    { id: 'nettoyants', nom: 'Nettoyants ménagers', emoji: '🧽', unite: 'ml' },
    { id: 'papier', nom: 'Papier et essuie-tout', emoji: '🧻', mode: 'unite' },
    { id: 'emballages', nom: 'Sacs et emballages', emoji: '🗑️', mode: 'unite' },
    { id: 'maison-autres', nom: 'Piles, ampoules et divers', emoji: '🔋', mode: 'unite' },
  ] },
  { id: 'hygiene', nom: 'Hygiène', emoji: '🧼', lieu: 'reserve', mode: 'poids', nonAlim: true, sous: [
    { id: 'corps', nom: 'Douche et savon', emoji: '🧼', unite: 'ml' },
    { id: 'cheveux', nom: 'Cheveux', emoji: '🧴', unite: 'ml' },
    { id: 'dents', nom: 'Dents', emoji: '🪥' },
    { id: 'soins', nom: 'Soins et rasage', emoji: '🪒' },
  ] },
  { id: 'animaux', nom: 'Animaux', emoji: '🐾', lieu: 'reserve', mode: 'poids', nonAlim: true, sous: [
    { id: 'chien', nom: 'Chien', emoji: '🐕' },
    { id: 'chat', nom: 'Chat', emoji: '🐈' },
    { id: 'animaux-soins', nom: 'Soins et accessoires', emoji: '🦴', mode: 'unite' },
  ] },
];

export const LIEUX = [
  { id: 'frigo', nom: 'Frigo', court: 'Frigo', emoji: '🧊' },
  { id: 'congel', nom: 'Congélateur', court: 'Congél.', emoji: '❄️' },
  { id: 'epicerie', nom: 'Épicerie sèche', court: 'Épicerie', emoji: '🗄️' },
  { id: 'reserve', nom: 'Réserve (non alimentaire)', court: 'Réserve', emoji: '🧺' },
];

const SOUS = new Map();
for (const c of CATEGORIES) for (const s of c.sous) SOUS.set(s.id, { ...s, parent: c });

export const cat1 = (id) => CATEGORIES.find((c) => c.id === id);
export const cat2 = (id) => SOUS.get(id);
export const lieu = (id) => LIEUX.find((l) => l.id === id) || LIEUX[2];

export function defaultsFor(cat2Id) {
  const s = SOUS.get(cat2Id);
  if (!s) return { lieu: 'epicerie', mode: 'poids', perissable: false, nonAlim: false, unite: 'g' };
  return {
    lieu: s.lieu || s.parent.lieu,
    mode: s.mode || s.parent.mode,
    perissable: !!(s.perissable ?? s.parent.perissable),
    nonAlim: !!s.parent.nonAlim,
    unite: s.unite || s.parent.unite || 'g',
  };
}

// Émoji plus précis selon le nom de la denrée (repli : émoji de la sous-catégorie)
const EMOJIS = [
  ['carotte', '🥕'], ['pomme de terre', '🥔'], ['patate', '🍠'], ['tomate', '🍅'], ['oignon', '🧅'], ['ail', '🧄'],
  ['poivron', '🫑'], ['piment', '🌶️'], ['champignon', '🍄'], ['brocoli', '🥦'], ['chou', '🥬'], ['salade', '🥬'],
  ['laitue', '🥬'], ['epinard', '🥬'], ['concombre', '🥒'], ['cornichon', '🥒'], ['courgette', '🥒'], ['aubergine', '🍆'],
  ['avocat', '🥑'], ['mais', '🌽'], ['petits pois', '🫛'], ['haricot vert', '🫛'], ['citron', '🍋'], ['orange', '🍊'],
  ['clementine', '🍊'], ['mandarine', '🍊'], ['pomme', '🍎'], ['poire', '🍐'], ['peche', '🍑'], ['abricot', '🍑'],
  ['cerise', '🍒'], ['fraise', '🍓'], ['framboise', '🍓'], ['myrtille', '🫐'], ['raisin', '🍇'], ['banane', '🍌'],
  ['ananas', '🍍'], ['mangue', '🥭'], ['kiwi', '🥝'], ['melon', '🍈'], ['pasteque', '🍉'], ['coco', '🥥'],
  ['chataigne', '🌰'], ['noix', '🌰'], ['cacahuete', '🥜'], ['amande', '🥜'], ['oeuf', '🥚'], ['œuf', '🥚'],
  ['lait', '🥛'], ['fromage', '🧀'], ['beurre', '🧈'], ['yaourt', '🥣'], ['pain', '🥖'], ['baguette', '🥖'],
  ['croissant', '🥐'], ['riz', '🍚'], ['spaghetti', '🍝'], ['pate', '🍝'], ['raviole', '🥟'], ['ravioli', '🥟'],
  ['poulet', '🍗'], ['dinde', '🍗'], ['canard', '🍗'], ['steak', '🥩'], ['boeuf', '🥩'], ['bœuf', '🥩'], ['jambon', '🍖'],
  ['lardon', '🥓'], ['bacon', '🥓'], ['saucisse', '🌭'], ['poisson', '🐟'], ['saumon', '🐟'], ['thon', '🐟'],
  ['crevette', '🦐'], ['moule', '🦪'], ['huitre', '🦪'], ['miel', '🍯'], ['chocolat', '🍫'], ['cafe', '☕'],
  ['the', '🍵'], ['sel', '🧂'], ['huile', '🫒'], ['olive', '🫒'], ['vin', '🍷'], ['biere', '🍺'], ['jus', '🧃'],
  ['lessive', '🧺'], ['adoucissant', '🧺'], ['vaisselle', '🍽️'], ['eponge', '🧽'], ['javel', '🧴'], ['vinaigre menager', '🧴'],
  ['papier toilette', '🧻'], ['essuie-tout', '🧻'], ['mouchoir', '🤧'], ['sacs poubelle', '🗑️'], ['aluminium', '🥡'],
  ['savon', '🧼'], ['gel douche', '🧼'], ['shampooing', '🧴'], ['dentifrice', '🪥'], ['brosse a dents', '🪥'], ['rasoir', '🪒'],
  ['piles', '🔋'], ['ampoule', '💡'], ['bougie', '🕯️'], ['croquettes', '🦴'], ['litiere', '🐈'],
  ['biscuit', '🍪'], ['cookie', '🍪'], ['gateau', '🍰'], ['farine', '🌾'], ['sucre', '🍬'], ['coulis', '🥫'],
];

export function emojiFor(nom, cat2Id) {
  const n = norm(nom);
  for (const [k, e] of EMOJIS) {
    if (new RegExp('(^|[^a-z])' + norm(k) + 's?($|[^a-z])').test(n)) return e;
  }
  return cat2(cat2Id)?.emoji || '📦';
}

// Poids moyen d'une unité (g), pour l'estimation quand on n'a pas pesé
const POIDS_UNITAIRES = [
  ['pomme de terre', 150], ['carotte', 100], ['oignon', 120], ['echalote', 30], ['ail', 50], ['tomate cerise', 15],
  ['tomate', 120], ['courgette', 250], ['aubergine', 300], ['poivron', 170], ['concombre', 300], ['avocat', 200],
  ['poireau', 200], ['chou-fleur', 800], ['brocoli', 400], ['chou', 1000], ['salade', 300], ['laitue', 300],
  ['potimarron', 1200], ['butternut', 1200], ['courge', 1500], ['citron', 100], ['orange', 200], ['clementine', 70],
  ['mandarine', 70], ['pamplemousse', 350], ['pomme', 150], ['poire', 170], ['peche', 150], ['nectarine', 150],
  ['abricot', 45], ['prune', 40], ['kiwi', 80], ['banane', 120], ['mangue', 350], ['ananas', 1000], ['melon', 1000],
  ['oeuf', 60], ['œuf', 60], ['yaourt', 125], ['steak', 125], ['escalope', 130], ['cuisse', 250], ['filet', 150],
  ['cordon', 100], ['saucisse', 100], ['cote', 250], ['côte', 250],
];

export function poidsUnitaireFor(nom, cat2Id) {
  const n = norm(nom);
  for (const [k, g] of POIDS_UNITAIRES) if (n.includes(norm(k))) return g;
  const c = cat2(cat2Id)?.parent?.id;
  if (c === 'viandes') return 150;
  if (c === 'fruits' || c === 'legumes') return 150;
  return 100;
}

export function norm(s) {
  return (s || '').toString().toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
}
