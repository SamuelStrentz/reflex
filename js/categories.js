// Arbre des catégories (v8) : 3 grands groupes → familles (niveau 1) → sous-catégories (niveau 2)
// lieu = lieu de stockage proposé ; mode = saisie au contenant (poids) ou à l'unité ; perissable = DLC affichée d'office
// rayon = rayon de la banque d'icônes à privilégier
export const VERSION_CATEGORIES = 8;
export const CATEGORIES = [
  // ===== CUISINE =====
  { id: 'fruits', groupe: 'Cuisine', nom: 'Fruits', emoji: '🍎', lieu: 'epicerie', mode: 'unite', unite: 'g', sous: [
    { id: 'agrumes', nom: 'Agrumes', emoji: '🍊', rayon: 'Fruits & légumes' },
    { id: 'pepins', nom: 'Pommes et poires', emoji: '🍐', rayon: 'Fruits & légumes' },
    { id: 'noyau', nom: 'Fruits à noyau', emoji: '🍑', rayon: 'Fruits & légumes' },
    { id: 'rouges', nom: 'Fruits rouges', emoji: '🍓', rayon: 'Fruits & légumes' },
    { id: 'exotiques', nom: 'Fruits exotiques', emoji: '🍍', rayon: 'Fruits & légumes' },
    { id: 'fruits-autres', nom: 'Autres fruits', emoji: '🍇', rayon: 'Fruits & légumes' },
  ] },
  { id: 'legumes', groupe: 'Cuisine', nom: 'Légumes et herbes', emoji: '🥕', lieu: 'frigo', mode: 'unite', unite: 'g', sous: [
    { id: 'racines', nom: 'Racines et tubercules', emoji: '🥔', rayon: 'Fruits & légumes' },
    { id: 'bulbes', nom: 'Oignons, ail, poireaux', emoji: '🧅', rayon: 'Fruits & légumes' },
    { id: 'feuilles', nom: 'Salades et feuilles', emoji: '🥬', rayon: 'Fruits & légumes' },
    { id: 'choux', nom: 'Choux', emoji: '🥦', rayon: 'Fruits & légumes' },
    { id: 'legfruits', nom: 'Légumes-fruits', emoji: '🍅', rayon: 'Fruits & légumes' },
    { id: 'courges', nom: 'Courges', emoji: '🎃', rayon: 'Fruits & légumes' },
    { id: 'champignons', nom: 'Champignons', emoji: '🍄', rayon: 'Fruits & légumes' },
    { id: 'legumes-autres', nom: 'Autres légumes', emoji: '🫛', rayon: 'Fruits & légumes' },
    { id: 'herbes', nom: 'Herbes fraîches', emoji: '🌿', rayon: 'Fruits & légumes' },
  ] },
  { id: 'viandes', groupe: 'Cuisine', nom: 'Viandes et charcuterie', emoji: '🥩', lieu: 'frigo', mode: 'unite', unite: 'g', perissable: true, sous: [
    { id: 'boeuf', nom: 'Bœuf', emoji: '🥩', rayon: 'Viande' },
    { id: 'veau', nom: 'Veau', emoji: '🐄', rayon: 'Viande' },
    { id: 'porc', nom: 'Porc', emoji: '🐖', rayon: 'Viande' },
    { id: 'poulet', nom: 'Poulet', emoji: '🍗', rayon: 'Viande' },
    { id: 'volaille', nom: 'Autres volailles', emoji: '🦆', rayon: 'Viande' },
    { id: 'agneau', nom: 'Agneau et autres viandes', emoji: '🍖', rayon: 'Viande' },
    { id: 'charcuterie', nom: 'Charcuterie', emoji: '🥓', mode: 'poids', rayon: 'Viande' },
    { id: 'terrines', nom: 'Terrines, pâtés et rillettes', emoji: '🥫', mode: 'poids', rayon: 'Viande' },
    { id: 'elabores', nom: 'Préparations', emoji: '🍔', rayon: 'Viande' },
  ] },
  { id: 'poissons', groupe: 'Cuisine', nom: 'Poissons et fruits de mer', emoji: '🐟', lieu: 'frigo', mode: 'unite', unite: 'g', perissable: true, sous: [
    { id: 'poisson', nom: 'Poissons', emoji: '🐟', rayon: 'Poisson & fruits de mer' },
    { id: 'poisson-fume', nom: 'Poissons fumés et salés', emoji: '🐟', mode: 'poids', rayon: 'Poisson & fruits de mer' },
    { id: 'mer', nom: 'Fruits de mer', emoji: '🦐', mode: 'poids', rayon: 'Poisson & fruits de mer' },
  ] },
  { id: 'laitiers', groupe: 'Cuisine', nom: 'Laitiers, œufs et produits frais', emoji: '🧀', lieu: 'frigo', mode: 'poids', unite: 'g', perissable: true, sous: [
    { id: 'lait', nom: 'Lait', emoji: '🥛', unite: 'ml', rayon: 'Crèmerie & œufs' },
    { id: 'yaourts', nom: 'Yaourts et fromages blancs', emoji: '🥣', mode: 'unite', rayon: 'Crèmerie & œufs' },
    { id: 'desserts-lait', nom: 'Desserts lactés', emoji: '🍮', mode: 'unite', rayon: 'Crèmerie & œufs' },
    { id: 'creme', nom: 'Crème', emoji: '🍶', unite: 'ml', rayon: 'Crèmerie & œufs' },
    { id: 'fromages', nom: 'Fromages', emoji: '🧀', rayon: 'Fromages' },
    { id: 'oeufs', nom: 'Œufs', emoji: '🥚', mode: 'unite', rayon: 'Crèmerie & œufs' },
    { id: 'beurre', nom: 'Beurre et matières grasses', emoji: '🧈', rayon: 'Crèmerie & œufs' },
    { id: 'frais', nom: 'Pâtes fraîches et ravioles', emoji: '🥟', rayon: 'Crèmerie & œufs' },
  ] },
  { id: 'plats', groupe: 'Cuisine', nom: 'Plats cuisinés et restes', emoji: '🍲', lieu: 'frigo', mode: 'unite', unite: 'g', perissable: true, sous: [
    { id: 'restes', nom: 'Restes et plats maison', emoji: '🍱' },
    { id: 'traiteur', nom: 'Plats cuisinés du commerce', emoji: '🥡', mode: 'poids', rayon: 'Crèmerie & œufs' },
  ] },
  { id: 'epicerie', groupe: 'Cuisine', nom: 'Placard salé', emoji: '🥫', lieu: 'epicerie', mode: 'poids', unite: 'g', sous: [
    { id: 'pates', nom: 'Pâtes', emoji: '🍝', rayon: 'Pâtes & riz' },
    { id: 'riz', nom: 'Riz', emoji: '🍚', rayon: 'Pâtes & riz' },
    { id: 'cereales', nom: 'Semoule et céréales', emoji: '🌾', rayon: 'Pâtes & riz' },
    { id: 'legumineuses', nom: 'Légumineuses', emoji: '🫘', rayon: 'Épicerie salée' },
    { id: 'conserves', nom: 'Conserves', emoji: '🥫', rayon: 'Épicerie salée' },
    { id: 'sauces', nom: 'Sauces', emoji: '🍅', rayon: 'Épicerie salée' },
    { id: 'condiments', nom: 'Moutarde et condiments', emoji: '🫙', rayon: 'Épicerie salée' },
    { id: 'huiles', nom: 'Huiles', emoji: '🫒', unite: 'ml', rayon: 'Épicerie salée' },
    { id: 'vinaigres', nom: 'Vinaigres', emoji: '🍶', unite: 'ml', rayon: 'Épicerie salée' },
    { id: 'epices', nom: 'Épices et herbes séchées', emoji: '🌶️', rayon: 'Épicerie salée' },
    { id: 'sel', nom: 'Sel et poivre', emoji: '🧂', rayon: 'Épicerie salée' },
    { id: 'soupes', nom: 'Soupes et plats préparés', emoji: '🥣', unite: 'ml', rayon: 'Épicerie salée' },
    { id: 'aides', nom: 'Aides culinaires', emoji: '🥄', rayon: 'Épicerie salée' },
    { id: 'apero', nom: 'Apéro et snacks', emoji: '🥨', rayon: 'Épicerie salée' },
  ] },
  { id: 'epicerie-sucree', groupe: 'Cuisine', nom: 'Placard sucré et pâtisserie', emoji: '🍯', lieu: 'epicerie', mode: 'poids', unite: 'g', sous: [
    { id: 'patisserie-maison', nom: 'Pâtisserie (sucre, levure, arômes, décors)', emoji: '🧁', rayon: 'Épicerie sucrée' },
    { id: 'farines', nom: 'Farines', emoji: '🫓', rayon: 'Épicerie salée' },
    { id: 'chocolat', nom: 'Chocolat et cacao', emoji: '🍫', rayon: 'Épicerie sucrée' },
    { id: 'petitdej', nom: 'Petit-déj (céréales, confiture, pâte à tartiner, café, thé)', emoji: '🥣', rayon: 'Épicerie sucrée' },
    { id: 'biscuits', nom: 'Biscuits et gâteaux', emoji: '🍪', rayon: 'Épicerie sucrée' },
    { id: 'secs', nom: 'Fruits secs et graines', emoji: '🥜', rayon: 'Épicerie sucrée' },
  ] },
  { id: 'boulangerie', groupe: 'Cuisine', nom: 'Pain et viennoiseries', emoji: '🥖', lieu: 'epicerie', mode: 'unite', unite: 'g', sous: [
    { id: 'pain', nom: 'Pains', emoji: '🥖', rayon: 'Boulangerie & pâtisserie' },
    { id: 'viennoiseries', nom: 'Viennoiseries', emoji: '🥐', rayon: 'Boulangerie & pâtisserie' },
    { id: 'biscottes', nom: 'Biscottes et pains grillés', emoji: '🍞', mode: 'poids', rayon: 'Boulangerie & pâtisserie' },
  ] },
  { id: 'boissons-zone', groupe: 'Cuisine', nom: 'Boissons', emoji: '🥤', lieu: 'epicerie', mode: 'poids', unite: 'ml', sous: [
    { id: 'eaux', nom: 'Eau', emoji: '💧', rayon: 'Boissons sans alcool' },
    { id: 'sodas-jus', nom: 'Jus et sodas', emoji: '🧃', rayon: 'Boissons sans alcool' },
    { id: 'sirops', nom: 'Sirops', emoji: '🧉', rayon: 'Boissons sans alcool' },
    { id: 'bieres', nom: 'Alcools : bières et cidres', emoji: '🍺', rayon: 'Alcools' },
    { id: 'vins', nom: 'Alcools : vins', emoji: '🍷', rayon: 'Alcools' },
    { id: 'spiritueux', nom: 'Alcools : spiritueux et apéritifs', emoji: '🥃', rayon: 'Alcools' },
  ] },
  { id: 'surgeles', groupe: 'Cuisine', nom: 'Congélateur (produits surgelés)', emoji: '❄️', lieu: 'congel', mode: 'poids', unite: 'g', sous: [
    { id: 'surg-legumes', nom: 'Légumes surgelés', emoji: '🥦', rayon: 'Surgelés' },
    { id: 'surg-fruits', nom: 'Fruits surgelés', emoji: '🍓', rayon: 'Surgelés' },
    { id: 'surg-frites', nom: 'Frites et pommes de terre', emoji: '🍟', rayon: 'Surgelés' },
    { id: 'surg-pizzas', nom: 'Pizzas et snacks', emoji: '🍕', mode: 'unite', rayon: 'Surgelés' },
    { id: 'glaces', nom: 'Glaces et desserts', emoji: '🍦', unite: 'ml', rayon: 'Surgelés' },
  ] },
  // ===== MAISON =====
  { id: 'hygiene', groupe: 'Maison', nom: 'Salle de bain', emoji: '🧼', lieu: 'reserve', mode: 'poids', unite: 'g', nonAlim: true, sous: [
    { id: 'cheveux', nom: 'Cheveux', emoji: '🧴', unite: 'ml', rayon: 'Hygiène & beauté' },
    { id: 'corps', nom: 'Corps (gel douche, déodorant)', emoji: '🧼', unite: 'ml', rayon: 'Hygiène & beauté' },
    { id: 'dents', nom: 'Dentaire', emoji: '🪥', rayon: 'Hygiène & beauté' },
    { id: 'soins', nom: 'Visage et soins', emoji: '🧴', rayon: 'Hygiène & beauté' },
    { id: 'maquillage', nom: 'Maquillage', emoji: '💄', mode: 'unite', rayon: 'Hygiène & beauté' },
    { id: 'rasage', nom: 'Rasage et épilation', emoji: '🪒', mode: 'unite', rayon: 'Hygiène & beauté' },
    { id: 'feminine', nom: 'Hygiène féminine', emoji: '🌸', mode: 'unite', rayon: 'Hygiène & beauté' },
    { id: 'cotons', nom: 'Cotons et accessoires', emoji: '☁️', mode: 'unite', rayon: 'Hygiène & beauté' },
  ] },
  { id: 'maison', groupe: 'Maison', nom: 'Entretien et buanderie', emoji: '🧴', lieu: 'reserve', mode: 'poids', unite: 'g', nonAlim: true, sous: [
    { id: 'lessive', nom: 'Lessive et adoucissant', emoji: '🧺', unite: 'ml', rayon: 'Entretien & maison' },
    { id: 'vaisselle', nom: 'Vaisselle', emoji: '🍽️', unite: 'ml', rayon: 'Entretien & maison' },
    { id: 'nettoyants', nom: 'Nettoyants ménagers', emoji: '🧽', unite: 'ml', rayon: 'Entretien & maison' },
    { id: 'papier', nom: 'Papier (PQ, essuie-tout)', emoji: '🧻', mode: 'unite', rayon: 'Entretien & maison' },
    { id: 'emballages', nom: 'Sacs poubelle et emballages', emoji: '🗑️', mode: 'unite', rayon: 'Entretien & maison' },
    { id: 'eponges', nom: 'Éponges et chiffons', emoji: '🧽', mode: 'unite', rayon: 'Entretien & maison' },
  ] },
  { id: 'pharmacie', groupe: 'Maison', nom: 'Pharmacie', emoji: '💊', lieu: 'reserve', mode: 'unite', unite: 'g', perissable: true, nonAlim: true, sous: [
    { id: 'medicaments', nom: 'Médicaments courants', emoji: '💊', rayon: 'Hygiène & beauté' },
    { id: 'pansements', nom: 'Pansements et soins', emoji: '🩹', rayon: 'Hygiène & beauté' },
    { id: 'desinfection', nom: 'Désinfection et premiers secours', emoji: '🧴', mode: 'poids', unite: 'ml', rayon: 'Hygiène & beauté' },
    { id: 'materiel', nom: 'Matériel (thermomètre, compresses)', emoji: '🌡️', rayon: 'Hygiène & beauté' },
    { id: 'vitamines', nom: 'Vitamines et compléments', emoji: '💊', rayon: 'Hygiène & beauté' },
  ] },
  { id: 'bricolage', groupe: 'Maison', nom: 'Bricolage et dépannage', emoji: '🧰', lieu: 'reserve', mode: 'unite', unite: 'g', nonAlim: true, sous: [
    { id: 'piles', nom: 'Piles et ampoules', emoji: '🔋', rayon: 'Entretien & maison' },
    { id: 'colle', nom: 'Colle et scotch', emoji: '📎', rayon: 'Entretien & maison' },
    { id: 'outils', nom: 'Outils de base', emoji: '🔧', rayon: 'Entretien & maison' },
    { id: 'maison-autres', nom: 'Divers', emoji: '📦', rayon: 'Entretien & maison' },
  ] },
  // ===== ANIMAUX =====
  { id: 'animaux', groupe: 'Animaux', nom: 'Ross (animaux)', emoji: '🐾', lieu: 'reserve', mode: 'poids', unite: 'g', nonAlim: true, sous: [
    { id: 'chien', nom: 'Alimentation (croquettes, pâtée)', emoji: '🐕', rayon: 'Animaux' },
    { id: 'friandises', nom: 'Friandises', emoji: '🦴', rayon: 'Animaux' },
    { id: 'animaux-soins', nom: 'Soins et antiparasitaires', emoji: '🦴', mode: 'unite', rayon: 'Animaux' },
    { id: 'jouets', nom: 'Jouets et accessoires', emoji: '🎾', mode: 'unite', rayon: 'Animaux' },
    { id: 'chat', nom: 'Chat (si besoin)', emoji: '🐈', rayon: 'Animaux' },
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
  if (c === 'viandes' || c === 'poissons') return 150;
  if (c === 'fruits' || c === 'legumes') return 150;
  return 100;
}

export function norm(s) {
  return (s || '').toString().toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
}
