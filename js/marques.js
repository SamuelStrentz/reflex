// Base de marques courantes (France) : marque → produit typique et sous-catégorie.
// Sert à lire les libellés de tickets qui ne portent que la marque (« PERRIER 1L », « BARILLA N5 »).
// Les marques de distributeur (produit vide) sont simplement retirées du libellé.
import { norm } from './categories.js';

const BASE = [
  // ----- Marques de distributeur (retirées du libellé) -----
  ['carrefour', '', ''], ['carrefour bio', '', ''], ['carrefour classic', '', ''], ['reflets de france', '', ''], ['simpl', '', ''], ['auchan', '', ''],
  ['marque repere', '', ''], ['eco plus', '', ''], ['monoprix', '', ''], ['casino', '', ''], ['top budget', '', ''], ['leader price', '', ''],
  ['netto', '', ''], ['saveurs de nos regions', '', ''], ['nos regions ont du talent', '', ''], ['paturages', '', ''], ['chabrior', '', ''],
  ['u bio', '', ''], ['produits u', '', ''], ['bien vu', '', ''], ['cmi', '', ''], ['delisse', '', ''], ['lidl', '', ''],
  ['milbona', '', ''], ['cien', '', ''], ['w5', '', ''], ['mdd', '', ''], ['premier prix', '', ''], ['bio village', '', ''], 
  // ----- Pâtes, riz, céréales -----
  ['barilla', 'Spaghetti', 'pates'], ['panzani', 'Pâtes', 'pates'], ['lustucru', 'Pâtes', 'pates'], ['rummo', 'Pâtes', 'pates'], ['de cecco', 'Pâtes', 'pates'],
  ['garofalo', 'Pâtes', 'pates'], ['la molisana', 'Pâtes', 'pates'], ['rivoire et carret', 'Pâtes', 'pates'], ['giovanni rana', 'Raviolis', 'frais'],
  ['rana', 'Raviolis', 'frais'], ['saint jean', 'Ravioles', 'frais'], ['taureau aile', 'Riz', 'riz'], ['bens original', 'Riz', 'riz'], ['uncle bens', 'Riz', 'riz'],
  ['tipiak', 'Semoule', 'cereales'], ['ferrero', 'Pâte à tartiner', 'petitdej'], ['quaker', "Flocons d'avoine", 'petitdej'], ['jordans', 'Muesli', 'petitdej'],
  ['kelloggs', 'Céréales', 'petitdej'], ['special k', 'Céréales', 'petitdej'], ['chocapic', 'Céréales', 'petitdej'], ['tresor', 'Céréales', 'petitdej'],
  ['cheerios', 'Céréales', 'petitdej'], ['vivien paille', 'Lentilles', 'legumineuses'],
  ['sabarot', 'Lentilles', 'legumineuses'], ['francine', 'Farine', 'farines'], ['gruau dor', 'Farine', 'farines'],
  // ----- Épicerie salée -----
  ['bonduelle', 'Légumes en conserve', 'conserves'], ['daucy', 'Légumes en conserve', 'conserves'], ['geant vert', 'Maïs', 'conserves'], ['cassegrain', 'Légumes en conserve', 'conserves'],
  ['william saurin', 'Plat cuisiné', 'traiteur'], ['raynal et roquelaure', 'Plat cuisiné', 'traiteur'], ['zapetti', 'Plat cuisiné', 'traiteur'], ['garbit', 'Plat cuisiné', 'traiteur'],
  ['heinz', 'Ketchup', 'condiments'], ['amora', 'Moutarde', 'condiments'], ['maille', 'Moutarde', 'condiments'], ['benedicta', 'Mayonnaise', 'condiments'],
  ['lesieur', 'Huile de tournesol', 'huiles'], ['puget', "Huile d'olive", 'huiles'], ['isio', 'Huile', 'huiles'], ['carapelli', "Huile d'olive", 'huiles'],
  ['knorr', 'Bouillon', 'aides'], ['maggi', 'Bouillon', 'aides'], ['kub or', 'Bouillon', 'aides'], ['liebig', 'Soupe', 'soupes'], ['royco', 'Soupe', 'soupes'],
  ['ducros', 'Épices', 'epices'], ['la baleine', 'Sel', 'sel'], ['cerebos', 'Sel', 'sel'], ['mutti', 'Coulis de tomate', 'sauces'], ['cirio', 'Coulis de tomate', 'sauces'],
  ['buitoni', 'Pizza', 'traiteur'], ['sodebo', 'Pizza', 'traiteur'], ['old el paso', 'Tortillas', 'aides'], ['tabasco', 'Sauce piquante', 'sauces'],
  ['petit navire', 'Thon en conserve', 'conserves'], ['saupiquet', 'Thon en conserve', 'conserves'], ['connetable', 'Sardines en conserve', 'conserves'],
  ['la belle iloise', 'Sardines en conserve', 'conserves'], ['parmentier', 'Sardines en conserve', 'conserves'],
  ['lays', 'Chips', 'apero'], ['vico', 'Chips', 'apero'], ['pringles', 'Chips', 'apero'], ['belin', 'Biscuit apéritif', 'apero'], ['curly', 'Biscuit apéritif', 'apero'],
  ['benenuts', 'Cacahuète', 'apero'], ['tuc', 'Crackers', 'apero'], ['apericube', 'Fromage', 'fromages'], ['bret s', 'Chips', 'apero'], ['brets', 'Chips', 'apero'],
  // ----- Épicerie sucrée, petit-déjeuner -----
  ['nutella', 'Pâte à tartiner', 'petitdej'], ['bonne maman', 'Confiture', 'petitdej'], ['st dalfour', 'Confiture', 'petitdej'], ['andros', 'Confiture', 'petitdej'],
  ['materne', 'Compote', 'conserves'], ['pom potes', 'Compote', 'conserves'], ['nesquik', 'Chocolat en poudre', 'petitdej'], ['banania', 'Chocolat en poudre', 'petitdej'],
  ['ricore', 'Chicorée', 'petitdej'], ['nescafe', 'Café soluble', 'petitdej'], ['carte noire', 'Café moulu', 'petitdej'], ['lor', 'Café', 'petitdej'],
  ['jacques vabre', 'Café moulu', 'petitdej'], ['grand mere', 'Café moulu', 'petitdej'], ['malongo', 'Café', 'petitdej'], ['lavazza', 'Café', 'petitdej'],
  ['nespresso', 'Café', 'petitdej'], ['tassimo', 'Café', 'petitdej'], ['senseo', 'Café', 'petitdej'], ['lipton', 'Thé', 'petitdej'], ['elephant', 'Tisane', 'petitdej'],
  ['twinings', 'Thé', 'petitdej'], ['kusmi', 'Thé', 'petitdej'], ['lu', 'Biscuits', 'biscuits'], ['bn', 'Biscuits', 'biscuits'], ['prince', 'Biscuits', 'biscuits'],
  ['oreo', 'Biscuits', 'biscuits'], ['st michel', 'Biscuits', 'biscuits'], ['gerble', 'Biscuits', 'biscuits'], ['belvita', 'Biscuits', 'biscuits'], ['pepito', 'Biscuits', 'biscuits'],
  ['granola', 'Biscuits', 'biscuits'], ['mcvities', 'Biscuits', 'biscuits'], ['bonne maman biscuits', 'Biscuits', 'biscuits'], ['delacre', 'Biscuits', 'biscuits'],
  ['milka', 'Chocolat au lait', 'chocolat'], ['lindt', 'Chocolat noir', 'chocolat'], ['cote dor', 'Chocolat', 'chocolat'], ['poulain', 'Chocolat', 'chocolat'],
  ['nestle dessert', 'Chocolat noir', 'chocolat'], ['kinder', 'Chocolat', 'chocolat'], ['ferrero rocher', 'Chocolat', 'chocolat'], ['mms', 'Chocolat', 'chocolat'],
  ['twix', 'Chocolat', 'chocolat'], ['mars', 'Chocolat', 'chocolat'], ['snickers', 'Chocolat', 'chocolat'], ['haribo', 'Bonbons', 'chocolat'], ['lutti', 'Bonbons', 'chocolat'],
  ['vahine', 'Levure chimique', 'patisserie-maison'], ['alsa', 'Levure chimique', 'patisserie-maison'], ['ancel', 'Levure chimique', 'patisserie-maison'],
  ['beghin say', 'Sucre', 'patisserie-maison'], ['daddy', 'Sucre', 'patisserie-maison'], ['la perruche', 'Sucre roux', 'patisserie-maison'], ['canderel', 'Édulcorant', 'patisserie-maison'],
  // ----- Pain, viennoiseries -----
  ['harrys', 'Pain de mie', 'pain'], ['jacquet', 'Pain de mie', 'pain'], ['pasquier', 'Brioche', 'viennoiseries'], ['brioche pasquier', 'Brioche', 'viennoiseries'],
  ['la boulangere', 'Brioche', 'viennoiseries'], ['heudebert', 'Biscottes', 'biscottes'], ['krisprolls', 'Pain grillé', 'biscottes'], ['wasa', 'Pain suédois', 'biscottes'],
  // ----- Laitiers, œufs -----
  ['lactel', 'Lait demi-écrémé', 'lait'], ['candia', 'Lait demi-écrémé', 'lait'], ['bjorg', 'Boisson végétale', 'lait'], ['alpro', 'Boisson au soja', 'lait'],
  ['president', 'Beurre', 'beurre'], ['paysan breton', 'Beurre', 'beurre'], ['lescure', 'Beurre', 'beurre'], ['elle et vire', 'Crème fraîche', 'creme'],
  ['bridelice', 'Crème fraîche', 'creme'], ['danone', 'Yaourt', 'yaourts'], ['activia', 'Yaourt', 'yaourts'], ['actimel', 'Yaourt à boire', 'yaourts'],
  ['yoplait', 'Yaourt', 'yaourts'], ['les 2 vaches', 'Yaourt', 'yaourts'], ['la laitiere', 'Dessert lacté', 'desserts-lait'], ['danette', 'Crème dessert', 'desserts-lait'],
  ['mont blanc', 'Crème dessert', 'desserts-lait'], ['gervais', 'Fromage blanc', 'yaourts'], ['petit filou', 'Yaourt', 'yaourts'], ['st moret', 'Fromage frais', 'fromages'],
  ['saint moret', 'Fromage frais', 'fromages'], ['philadelphia', 'Fromage frais', 'fromages'], ['kiri', 'Fromage frais', 'fromages'], ['la vache qui rit', 'Fromage fondu', 'fromages'],
  ['babybel', 'Fromage', 'fromages'], ['caprice des dieux', 'Fromage', 'fromages'], ['galbani', 'Mozzarella', 'fromages'], ['entremont', 'Emmental', 'fromages'],
  ['coeur de lion', 'Camembert', 'fromages'], ['societe', 'Roquefort', 'fromages'], ['salakis', 'Feta', 'fromages'], ['boursin', 'Fromage frais', 'fromages'],
  ['loue', 'Œufs', 'oeufs'], ['matines', 'Œufs', 'oeufs'], ['cocorette', 'Œufs', 'oeufs'],
  // ----- Viandes, charcuterie, poissons -----
  ['herta', 'Jambon', 'charcuterie'], ['fleury michon', 'Jambon', 'charcuterie'], ['madrange', 'Jambon', 'charcuterie'], ['aoste', 'Jambon cru', 'charcuterie'],
  ['justin bridou', 'Saucisson', 'charcuterie'], ['cochonou', 'Saucisson', 'charcuterie'], ['pere dodu', 'Cordon bleu', 'elabores'], ['le gaulois', 'Poulet', 'poulet'],
  ['maitre coq', 'Poulet', 'poulet'], ['charal', 'Steak haché', 'boeuf'], ['bigard', 'Steak haché', 'boeuf'], ['jean roze', 'Steak haché', 'boeuf'],
  ['labeyrie', 'Saumon fumé', 'poisson-fume'], ['delpeyrat', 'Foie gras', 'terrines'], ['guyader', 'Saumon fumé', 'poisson-fume'], ['petit navire thon', 'Thon en conserve', 'conserves'],
  ['capitaine igloo', 'Poisson pané', 'elabores'], ['findus', 'Légumes surgelés', 'surg-legumes'], ['mccain', 'Frites', 'surg-frites'], ['picard', '', ''],
  ['dr oetker', 'Pizza', 'surg-pizzas'], ['carte dor', 'Glace', 'glaces'], ['magnum', 'Glace', 'glaces'], ['ben jerrys', 'Glace', 'glaces'], ['haagen dazs', 'Glace', 'glaces'],
  ['miko', 'Glace', 'glaces'], ['tipiak surgele', 'Plat cuisiné', 'surg-legumes'],
  // ----- Boissons -----
  ['perrier', 'Eau gazeuse', 'eaux'], ['badoit', 'Eau gazeuse', 'eaux'], ['san pellegrino', 'Eau gazeuse', 'eaux'], ['salvetat', 'Eau gazeuse', 'eaux'],
  ['quezac', 'Eau gazeuse', 'eaux'], ['vichy celestins', 'Eau gazeuse', 'eaux'], ['st yorre', 'Eau gazeuse', 'eaux'], ['saint yorre', 'Eau gazeuse', 'eaux'],
  ['evian', 'Eau minérale', 'eaux'], ['volvic', 'Eau minérale', 'eaux'], ['vittel', 'Eau minérale', 'eaux'], ['contrex', 'Eau minérale', 'eaux'], ['hepar', 'Eau minérale', 'eaux'],
  ['cristaline', 'Eau de source', 'eaux'], ['mont roucous', 'Eau minérale', 'eaux'], ['thonon', 'Eau minérale', 'eaux'], ['courmayeur', 'Eau minérale', 'eaux'],
  ['coca cola', 'Soda cola', 'sodas-jus'], ['coca', 'Soda cola', 'sodas-jus'], ['pepsi', 'Soda cola', 'sodas-jus'], ['orangina', 'Soda', 'sodas-jus'], ['schweppes', 'Soda', 'sodas-jus'],
  ['fanta', 'Soda', 'sodas-jus'], ['sprite', 'Soda', 'sodas-jus'], ['oasis', 'Boisson aux fruits', 'sodas-jus'], ['ice tea', 'Thé glacé', 'sodas-jus'], ['tropicana', "Jus d'orange", 'sodas-jus'],
  ['joker', 'Jus de fruits', 'sodas-jus'], ['pago', 'Jus de fruits', 'sodas-jus'], ['innocent', 'Jus de fruits', 'sodas-jus'], ['capri sun', 'Jus de fruits', 'sodas-jus'],
  ['red bull', 'Boisson énergisante', 'sodas-jus'], ['monster', 'Boisson énergisante', 'sodas-jus'], ['teisseire', 'Sirop', 'sirops'], ['moulin de valdonne', 'Sirop', 'sirops'],
  ['pulco', 'Jus de citron', 'sodas-jus'],
  ['heineken', 'Bière blonde', 'bieres'], ['kronenbourg', 'Bière blonde', 'bieres'], ['1664', 'Bière blonde', 'bieres'], ['leffe', 'Bière', 'bieres'], ['grimbergen', 'Bière', 'bieres'],
  ['affligem', 'Bière', 'bieres'], ['desperados', 'Bière', 'bieres'], ['pelforth', 'Bière', 'bieres'], ['jupiler', 'Bière blonde', 'bieres'], ['stella artois', 'Bière blonde', 'bieres'],
  ['corona', 'Bière blonde', 'bieres'], ['carlsberg', 'Bière blonde', 'bieres'], ['chouffe', 'Bière', 'bieres'], ['hoegaarden', 'Bière blanche', 'bieres'], ['goudale', 'Bière', 'bieres'],
  ['loic raison', 'Cidre', 'bieres'], ['ecusson', 'Cidre', 'bieres'],
  ['ricard', 'Pastis', 'spiritueux'], ['pastis 51', 'Pastis', 'spiritueux'], ['martini', 'Apéritif', 'spiritueux'], ['get 27', 'Liqueur', 'spiritueux'], ['baileys', 'Liqueur', 'spiritueux'],
  ['jack daniels', 'Whisky', 'spiritueux'], ['label 5', 'Whisky', 'spiritueux'], ['william peel', 'Whisky', 'spiritueux'], ['clan campbell', 'Whisky', 'spiritueux'],
  ['bacardi', 'Rhum', 'spiritueux'], ['havana club', 'Rhum', 'spiritueux'], ['absolut', 'Vodka', 'spiritueux'], ['smirnoff', 'Vodka', 'spiritueux'], ['eristoff', 'Vodka', 'spiritueux'],
  ['cointreau', 'Liqueur', 'spiritueux'], ['suze', 'Apéritif', 'spiritueux'], ['lillet', 'Apéritif', 'spiritueux'], ['moet', 'Champagne', 'vins'], ['mumm', 'Champagne', 'vins'],
  // ----- Hygiène, beauté -----
  ['dove', 'Gel douche', 'corps'], ['le petit marseillais', 'Gel douche', 'corps'], ['tahiti', 'Gel douche', 'corps'], ['sanex', 'Gel douche', 'corps'], ['axe', 'Déodorant', 'corps'],
  ['rexona', 'Déodorant', 'corps'], ['narta', 'Déodorant', 'corps'], ['mixa', 'Crème hydratante', 'soins'], ['nivea', 'Crème hydratante', 'soins'], ['garnier', 'Shampooing', 'cheveux'],
  ['elseve', 'Shampooing', 'cheveux'], ['head shoulders', 'Shampooing', 'cheveux'], ['dop', 'Shampooing', 'cheveux'], ['timotei', 'Shampooing', 'cheveux'], ['ultra doux', 'Shampooing', 'cheveux'],
  ['colgate', 'Dentifrice', 'dents'], ['signal', 'Dentifrice', 'dents'], ['sensodyne', 'Dentifrice', 'dents'], ['elmex', 'Dentifrice', 'dents'], ['fluocaril', 'Dentifrice', 'dents'],
  ['oral b', 'Brosse à dents', 'dents'], ['gillette', 'Rasoirs', 'rasage'], ['bic', 'Rasoirs', 'rasage'], ['wilkinson', 'Rasoirs', 'rasage'], ['always', 'Protections hygiéniques', 'feminine'],
  ['tampax', 'Tampons', 'feminine'], ['nana', 'Protections hygiéniques', 'feminine'], ['vania', 'Protections hygiéniques', 'feminine'], ['demak up', 'Cotons', 'cotons'],
  // ----- Entretien -----
  ['ariel', 'Lessive liquide', 'lessive'], ['skip', 'Lessive liquide', 'lessive'], ['le chat', 'Lessive liquide', 'lessive'], 
  ['x tra', 'Lessive liquide', 'lessive'], ['mir', 'Lessive liquide', 'lessive'], ['lenor', 'Adoucissant', 'lessive'], ['soupline', 'Adoucissant', 'lessive'], ['vernel', 'Adoucissant', 'lessive'],
  ['sun', 'Tablettes lave-vaisselle', 'vaisselle'], ['finish', 'Tablettes lave-vaisselle', 'vaisselle'], ['fairy', 'Liquide vaisselle', 'vaisselle'], ['paic', 'Liquide vaisselle', 'vaisselle'],
  ['ajax', 'Nettoyant multi-usage', 'nettoyants'], ['mr propre', 'Nettoyant multi-usage', 'nettoyants'], ['cif', 'Nettoyant multi-usage', 'nettoyants'], ['harpic', 'Nettoyant WC', 'nettoyants'],
  ['st marc', 'Nettoyant sol', 'nettoyants'], ['briochin', 'Savon noir', 'nettoyants'],
  ['spontex', 'Éponges', 'eponges'], ['scotch brite', 'Éponges', 'eponges'], ['lotus', 'Papier toilette', 'papier'], ['okay', 'Essuie-tout', 'papier'], ['moltonel', 'Papier toilette', 'papier'],
  ['le trefle', 'Papier toilette', 'papier'], ['tempo', 'Mouchoirs', 'papier'], ['kleenex', 'Mouchoirs', 'papier'], ['sopalin', 'Essuie-tout', 'papier'], ['albal', 'Papier aluminium', 'emballages'],
  ['handy bag', 'Sacs poubelle', 'emballages'], ['duracell', 'Piles', 'piles'], ['energizer', 'Piles', 'piles'], ['varta', 'Piles', 'piles'],
  // ----- Pharmacie -----
  ['doliprane', 'Paracétamol', 'medicaments'], ['dafalgan', 'Paracétamol', 'medicaments'], ['efferalgan', 'Paracétamol', 'medicaments'], ['advil', 'Ibuprofène', 'medicaments'],
  ['nurofen', 'Ibuprofène', 'medicaments'], ['spasfon', 'Médicament', 'medicaments'], ['smecta', 'Médicament', 'medicaments'], ['gaviscon', 'Médicament', 'medicaments'],
  ['strepsils', 'Pastilles pour la gorge', 'medicaments'], ['hansaplast', 'Pansements', 'pansements'], ['urgo', 'Pansements', 'pansements'], ['biseptine', 'Désinfectant', 'desinfection'],
  ['betadine', 'Désinfectant', 'desinfection'], ['mercurochrome', 'Pansements', 'pansements'],
  // ----- Animaux -----
  ['pedigree', 'Croquettes pour chien', 'chien'], ['purina', 'Croquettes pour chien', 'chien'], ['royal canin', 'Croquettes pour chien', 'chien'], ['ultima', 'Croquettes pour chien', 'chien'],
  ['canigou', 'Pâtée pour chien', 'chien'], ['frolic', 'Croquettes pour chien', 'chien'], ['dentastix', 'Friandises pour chien', 'friandises'],
  ['friskies', 'Croquettes pour chat', 'chat'], ['whiskas', 'Croquettes pour chat', 'chat'], ['felix', 'Pâtée pour chat', 'chat'], ['sheba', 'Pâtée pour chat', 'chat'], 
];

const plat = (s) => norm(s).replace(/['’&.-]/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

// Index : marque normalisée → { nom, produit, cat2, mdd }
const INDEX = new Map();
for (const [m, p, c] of BASE) INDEX.set(plat(m), { nom: m, produit: p, cat2: c, mdd: !p });

// Mots trop courants pour servir de marque (marques Open Food Facts génériques)
const STOP = new Set(['bio', 'sans marque', 'maison', 'france', 'nature', 'fermier', 'tradition', 'origine', 'gourmand', 'frais', 'extra', 'classic', 'nc', 'n a', 'na', 'aucune', 'inconnue', 'generique', 'vrac']);
export const marqueIgnoree = (cle) => !cle || cle.length < 2 || STOP.has(cle) || !!INDEX.get(cle)?.mdd;

// Marques apprises (scans, tickets validés, ajouts manuels) : clé → { denrees: { id: nombre } }
let APPRISES = new Map();
export function setMarquesApprises(map) { APPRISES = map || new Map(); }
export const marqueBase = (cle) => INDEX.get(cle) || null;
export const nombreMarquesBase = () => INDEX.size;
export const cleMarque = (m) => plat(m);

// Marques présentes dans un libellé (mots entiers, marques de plusieurs mots comprises), la plus longue d'abord
export function marquesDans(libelle) {
  const l = ' ' + plat(libelle) + ' ';
  const out = [];
  const cles = new Set([...INDEX.keys(), ...APPRISES.keys()]);
  for (const k of [...cles].sort((a, b) => b.length - a.length)) {
    if (k.length < 2 || (STOP.has(k) && !INDEX.has(k))) continue;
    if (!l.includes(' ' + k + ' ')) continue;
    if (out.some((o) => o.cle.includes(k))) continue; // « bonne maman biscuits » prime sur « bonne maman »
    out.push({ cle: k, base: INDEX.get(k) || null, appris: APPRISES.get(k) || null });
  }
  return out;
}

// Retire les marques d'un libellé (le reste sert à reconnaître le produit)
export function sansMarques(libelle, marques) {
  let l = ' ' + plat(libelle) + ' ';
  for (const m of marques) l = l.split(' ' + m.cle + ' ').join(' ');
  return l.trim();
}

// Marque d'un nom de produit Open Food Facts (« Barilla · Spaghetti n°5 »)
export function marqueDuProduit(nomProduit) {
  const m = (nomProduit || '').split(' · ');
  return m.length > 1 && m[0].trim() ? plat(m[0]) : null;
}
