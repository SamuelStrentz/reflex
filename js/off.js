// Open Food Facts : identification d'un produit par son code EAN
import { norm } from './categories.js';

const FIELDS = 'code,product_name,product_name_fr,generic_name_fr,brands,quantity,product_quantity,product_quantity_unit,categories_tags,categories_properties';

// Correspondance catégories OFF → sous-catégories Reflex (on part du tag le plus précis)
const TAGS = {
  'en:spaghetti': 'pates', 'en:pastas': 'pates', 'en:dry-pastas': 'pates', 'en:noodles': 'pates',
  'en:fresh-pastas': 'frais', 'en:ravioli': 'frais', 'en:stuffed-pastas': 'frais', 'en:gnocchi': 'frais', 'en:pie-dough': 'frais',
  'en:rices': 'riz', 'en:couscous': 'cereales', 'en:semolinas': 'cereales', 'en:quinoa': 'cereales', 'en:bulgur': 'cereales', 'en:polenta': 'cereales',
  'en:flours': 'farines', 'en:breakfast-cereals': 'petitdej', 'en:mueslis': 'petitdej', 'en:rolled-oats': 'petitdej',
  'en:breads': 'pain', 'en:rusks': 'biscottes', 'en:sandwich-breads': 'pain',
  'en:lentils': 'legumineuses', 'en:chickpeas': 'legumineuses', 'en:dried-beans': 'legumineuses', 'en:split-peas': 'legumineuses', 'en:legumes': 'legumineuses',
  'en:eggs': 'oeufs', 'en:milks': 'lait', 'en:cheeses': 'fromages', 'en:yogurts': 'yaourts', 'en:dairy-desserts': 'desserts-lait', 'en:fromages-blancs': 'yaourts', 'en:creams': 'creme',
  'en:butters': 'beurre', 'en:margarines': 'beurre', 'en:olive-oils': 'huiles', 'en:vegetable-oils': 'huiles', 'en:oils': 'huiles',
  'en:vinegars': 'vinaigres', 'en:salts': 'sel', 'en:peppers': 'sel', 'en:spices': 'epices', 'en:herbs': 'epices', 'en:condiments': 'condiments', 'en:mustards': 'condiments', 'en:pickles': 'condiments',
  'en:tomato-sauces': 'sauces', 'en:sauces': 'sauces', 'en:pesto': 'sauces', 'en:tomato-pastes': 'sauces',
  'en:canned-vegetables': 'conserves', 'en:canned-fishes': 'conserves', 'en:canned-foods': 'conserves', 'en:canned-legumes': 'conserves', 'en:canned-fruits': 'conserves',
  'en:honeys': 'petitdej', 'en:sugars': 'patisserie-maison', 'en:jams': 'petitdej', 'en:spreads': 'petitdej',
  'en:chocolates': 'chocolat', 'en:confectioneries': 'chocolat', 'en:candies': 'chocolat',
  'en:biscuits': 'biscuits', 'en:cakes': 'biscuits', 'en:crackers': 'apero', 'en:chips-and-fries': 'apero', 'en:appetizers': 'apero',
  'en:coffees': 'petitdej', 'en:teas': 'petitdej', 'en:cocoa-and-its-products': 'petitdej', 'en:herbal-teas': 'petitdej',
  'en:beverages': 'sodas-jus', 'en:waters': 'eaux', 'en:juices': 'sodas-jus', 'en:wines': 'vins', 'en:beers': 'bieres',
  'en:hams': 'charcuterie', 'en:sausages': 'charcuterie', 'en:bacon': 'charcuterie', 'en:prepared-meats': 'charcuterie',
  'en:breaded-products': 'elabores', 'en:cordons-bleus': 'elabores', 'en:nuggets': 'elabores',
  'en:fishes': 'poisson', 'en:smoked-fishes': 'poisson-fume', 'en:seafood': 'mer', 'en:shrimps': 'mer', 'en:mussels': 'mer',
  'en:poultries': 'volaille', 'en:chickens': 'poulet', 'en:chicken-breasts': 'poulet', 'en:turkeys': 'volaille', 'en:ducks': 'volaille', 'en:veal': 'veau', 'en:beef': 'boeuf', 'en:ground-beef': 'boeuf', 'en:pork': 'porc', 'en:lamb': 'agneau',
  'en:dried-fruits': 'secs', 'en:nuts': 'secs', 'en:frozen-vegetables': 'surg-legumes', 'en:mushrooms': 'champignons',
  'en:potatoes': 'racines',
  // non alimentaire (Open Beauty Facts / Open Products Facts)
  'en:laundry-detergents': 'lessive', 'en:fabric-softeners': 'lessive', 'en:laundry': 'lessive',
  'en:dishwashing-liquids': 'vaisselle', 'en:dishwasher-tablets': 'vaisselle', 'en:dishwasher-products': 'vaisselle', 'en:sponges': 'eponges',
  'en:cleaning-products': 'nettoyants', 'en:household-cleaners': 'nettoyants', 'en:bleach': 'nettoyants', 'en:multi-purpose-cleaners': 'nettoyants',
  'en:toilet-paper': 'papier', 'en:paper-towels': 'papier', 'en:tissues': 'papier', 'en:trash-bags': 'emballages', 'en:aluminium-foils': 'emballages',
  'en:shower-gels': 'corps', 'en:soaps': 'corps', 'en:shampoos': 'cheveux', 'en:hair-conditioners': 'cheveux',
  'en:toothpastes': 'dents', 'en:toothbrushes': 'dents', 'en:deodorants': 'corps', 'en:sunscreens': 'soins', 'en:razors': 'rasage', 'en:moisturizers': 'soins',
  'en:dog-food': 'chien', 'en:dry-dog-food': 'chien', 'en:dog-treats': 'friandises', 'en:cat-food': 'chat', 'en:cat-litters': 'chat', 'en:pet-food': 'chien', 'en:fruits': 'fruits-autres', 'en:vegetables': 'legumes-autres',
  // v8 : nouvelles sous-catégories
  'en:plant-based-milks': 'lait', 'en:plant-milks': 'lait', 'en:soy-milks': 'lait', 'en:syrups': 'sirops', 'en:sodas': 'sodas-jus', 'en:fruit-juices': 'sodas-jus',
  'en:ciders': 'bieres', 'en:spirits': 'spiritueux', 'en:liqueurs': 'spiritueux', 'en:aperitif': 'spiritueux',
  'en:pates': 'terrines', 'en:terrines': 'terrines', 'en:rillettes': 'terrines', 'en:foies-gras': 'terrines', 'en:smoked-salmons': 'poisson-fume',
  'en:soups': 'soupes', 'en:prepared-meals': 'traiteur', 'en:meals': 'traiteur', 'en:pizzas': 'traiteur',
  'en:frozen-fruits': 'surg-fruits', 'en:frozen-fried-potatoes': 'surg-frites', 'en:french-fries': 'surg-frites', 'en:frozen-pizzas': 'surg-pizzas',
  'en:ice-creams': 'glaces', 'en:ice-creams-and-sorbets': 'glaces', 'en:sorbets': 'glaces',
  'en:viennoiseries': 'viennoiseries', 'en:croissants': 'viennoiseries', 'en:brioches': 'viennoiseries',
  'en:coffees': 'petitdej', 'en:teas': 'petitdej', 'en:fresh-herbs': 'herbes', 'en:baking-decorations': 'patisserie-maison', 'en:yeasts': 'patisserie-maison',
  'en:makeup': 'maquillage', 'en:sanitary-pads': 'feminine', 'en:tampons': 'feminine', 'en:cotton-pads': 'cotons', 'en:dog-toys': 'jouets',
};

// Open Food Facts, puis Open Beauty Facts et Open Products Facts pour le non alimentaire
const BASES = ['world.openfoodfacts.org', 'world.openbeautyfacts.org', 'world.openproductsfacts.org'];

async function interroger(host, ean) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 7000);
  try {
    const r = await fetch(`https://${host}/api/v2/product/${encodeURIComponent(ean)}?fields=${FIELDS}&lc=fr`, { signal: ctrl.signal });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    return j.status === 1 && j.product ? j.product : null;
  } finally { clearTimeout(t); }
}

export async function lookupOFF(ean) {
  let erreurs = 0;
  for (const host of BASES) {
    try {
      const p = await interroger(host, ean);
      if (p) return parse(p);
    } catch (e) { console.warn(host, e); erreurs++; }
  }
  return erreurs === BASES.length ? { erreur: true } : null;
}

export function parse(p) {
  const brands = (p.brands || '').split(',').map((b) => b.trim()).filter(Boolean);
  const nomBrut = (p.generic_name_fr && p.generic_name_fr.length < 40 ? p.generic_name_fr : '') || p.product_name_fr || p.product_name || '';
  let nom = nomBrut;
  for (const b of brands) nom = nom.replace(new RegExp(b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), '');
  nom = nom.replace(/\b\d+(?:[.,]\d+)?\s*(?:g|kg|ml|cl|l)\b/ig, '').replace(/\bn°\s*\d+\b/ig, '').replace(/\s{2,}/g, ' ').replace(/^[\s\-–,]+|[\s\-–,]+$/g, '');
  nom = nom ? nom[0].toUpperCase() + nom.slice(1) : '';

  // Contenance
  let contenance = null, unite = 'g', nb = null;
  const qs = (p.quantity || '').toLowerCase();
  const multi = qs.match(/(\d+)\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*(g|kg|ml|cl|l)\b/);
  if (multi) {
    nb = parseInt(multi[1], 10);
    ({ q: contenance, u: unite } = conv(parseFloat(multi[2].replace(',', '.')), multi[3]));
  } else if (p.product_quantity) {
    ({ q: contenance, u: unite } = conv(parseFloat(p.product_quantity), (p.product_quantity_unit || 'g').toLowerCase()));
  } else {
    const m = qs.match(/(\d+(?:[.,]\d+)?)\s*(g|kg|ml|cl|l)\b/);
    if (m) ({ q: contenance, u: unite } = conv(parseFloat(m[1].replace(',', '.')), m[2]));
  }
  const eggs = qs.match(/(\d+)\s*(?:oeufs|œufs|eggs|pi[eè]ces?|u\b)/);
  if (!nb && eggs) nb = parseInt(eggs[1], 10);

  // Catégorie
  const props = p.categories_properties || {};
  const ciqual = parseInt(props['ciqual_food_code:en'] || props['agribalyse_food_code:en'] || props['agribalyse_proxy_food_code:en'], 10) || null;
  let cat2 = null;
  const tags = (p.categories_tags || []).slice().reverse();
  for (const t of tags) if (TAGS[t]) { cat2 = TAGS[t]; break; }

  return { nom, nomProduit: [brands[0], nomBrut].filter(Boolean).join(' · '), contenance, unite, nb, ciqual, cat2, cle: norm(nom) };
}

function conv(q, u) {
  if (u === 'kg') return { q: q * 1000, u: 'g' };
  if (u === 'cl') return { q: q * 10, u: 'ml' };
  if (u === 'l') return { q: q * 1000, u: 'ml' };
  if (u === 'ml') return { q, u: 'ml' };
  return { q, u: 'g' };
}
