import { marquesDans, sansMarques } from './marques.js';
import { cat2 as sousCat } from './categories.js';
// Lecture des tickets de caisse : OCR (Tesseract, hors ligne) puis interprétation
import { norm } from './categories.js';

// ---------------------------------------------------------------------
// OCR
// ---------------------------------------------------------------------
let worker = null;
const abs = (p) => new URL(p, location.href).href;

function loadScript(src) {
  return new Promise((ok, ko) => {
    if (window.Tesseract) return ok();
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = ko;
    document.head.appendChild(s);
  });
}

// Mise à l'échelle + niveaux de gris + contraste : améliore nettement la lecture des tickets thermiques
async function preparer(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file));
  const cible = 1700;
  const k = Math.min(2.5, cible / bmp.width);
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0, w, h);
  const im = g.getImageData(0, 0, w, h);
  const d = im.data;
  let min = 255, max = 0;
  const lum = new Uint8ClampedArray(w * h);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    lum[j] = v; if (v < min) min = v; if (v > max) max = v;
  }
  const span = Math.max(1, max - min);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    let v = ((lum[j] - min) / span) * 255;
    v = v < 128 ? v * 0.7 : Math.min(255, v * 1.15); // renforce le contraste
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  g.putImageData(im, 0, 0);
  return c;
}

export async function lireTicket(file, progression) {
  await loadScript('./js/vendor/tesseract/tesseract.min.js');
  progression?.('Préparation de l\'image', 0.05);
  const img = await preparer(file);
  if (!worker) {
    progression?.('Chargement du lecteur', 0.1);
    worker = await window.Tesseract.createWorker('fra', 1, {
      workerPath: abs('./js/vendor/tesseract/worker.min.js'),
      corePath: abs('./js/vendor/tesseract/core/'),
      langPath: abs('./js/vendor/tesseract/lang'),
      gzip: true,
      workerBlobURL: false,
      logger: (m) => { if (m.status === 'recognizing text') progression?.('Lecture du ticket', 0.15 + m.progress * 0.85); },
    });
    await worker.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
  }
  const { data } = await worker.recognize(img);
  return data.text;
}

// ---------------------------------------------------------------------
// Interprétation
// ---------------------------------------------------------------------
const ENSEIGNES = [
  ['Carrefour Market', /CARREFOUR\s*MARKET/], ['Carrefour City', /CARREFOUR\s*CITY/], ['Carrefour Contact', /CARREFOUR\s*CONTACT/],
  ['Carrefour Express', /CARREFOUR\s*EXPRESS/], ['Carrefour', /CARREFOUR/], ['E.Leclerc', /LECLERC/],
  ['Intermarché', /INTERMARCH/], ['Hyper U', /HYPER\s*U\b/], ['Super U', /SUPER\s*U\b/], ['U Express', /\bU\s*EXPRESS/],
  ['Utile', /\bUTILE\b/], ['Magasin U', /SYSTEME\s*U|MAGASINS?\s+U\b|\bCOOPERATIVE U\b/], ['Auchan', /AUCHAN/], ['Lidl', /\bLIDL\b/],
  ['Aldi', /\bALDI\b/], ['Netto', /\bNETTO\b/], ['Géant Casino', /GEANT/], ['Casino', /CASINO/], ['Spar', /\bSPAR\b/],
  ['Vival', /\bVIVAL\b/], ['Monoprix', /MONOPRIX/], ['Franprix', /FRANPRIX/], ['Grand Frais', /GRAND\s*FRAIS/],
  ['Biocoop', /BIOCOOP/], ['Leader Price', /LEADER\s*PRICE/], ['Cora', /\bCORA\b/], ['Match', /\bMATCH\b/],
  ['Picard', /PICARD/], ['Naturalia', /NATURALIA/], ['La Vie Claire', /VIE\s*CLAIRE/], ['Satoriz', /SATORIZ/],
  ['Bi1', /\bBI1\b/], ['Colruyt', /COLRUYT/], ['Coccinelle', /COCCINELLE/], ['Proxi', /\bPROXI\b/], ['Atac', /\bATAC\b/],
  ['Gamm Vert', /GAMM\s*VERT/], ['Point Vert', /POINT\s*VERT/], ['Action', /\bACTION\b/], ['Marcel & Fils', /MARCEL\s*(&|ET)\s*FILS/],
  ['Botanic', /BOTANIC/], ['Maxi Zoo', /MAXI\s*ZOO/], ['Jardiland', /JARDILAND/], ['Costco', /COSTCO/], ['Metro', /\bMETRO\b/],
];
// Mots-clés pour la correspondance approximative (erreurs de lecture)
const FLOUS = [['CARREFOUR', 'Carrefour'], ['LECLERC', 'E.Leclerc'], ['INTERMARCHE', 'Intermarché'], ['AUCHAN', 'Auchan'],
  ['MONOPRIX', 'Monoprix'], ['FRANPRIX', 'Franprix'], ['BIOCOOP', 'Biocoop'], ['CASINO', 'Casino'], ['COLRUYT', 'Colruyt'],
  ['NATURALIA', 'Naturalia'], ['SATORIZ', 'Satoriz'], ['PICARD', 'Picard'], ['COCCINELLE', 'Coccinelle']];

const SKIP = /\b(TVA|HT|TTC|CB|CARTE|ESPECES?|RENDU|RENDU MONNAIE|PAIEMENT|PAYE|MONTANT|NB\.? ?ART|ARTICLES?|TICKET|CAISSE|CAISSIER|CAISSIERE|HOTESSE|MERCI|CLIENT|FIDELITE|CAGNOTTE|SIRET|SIREN|TEL|TELEPHONE|POINTS?|AVOIR|EMV|SANS CONTACT|CONTACT|AID|TRANSACTION|AUTORISATION|DEBIT|CREDIT|VISA|MASTERCARD|CHEQUE|BIENVENUE|A BIENTOT|OUVERT|HORAIRES|NAF|RCS|TVA INTRA|ECONOMIES?|VOUS AVEZ|SOLDE|DUPLICATA|EXEMPLAIRE|N[°O] ?TICKET|WWW|HTTP|@)\b/;
const TOTAL = /^(\W*)(SOUS[ -]?TOTAL|S\/TOTAL|TOTAL|NET A PAYER|A PAYER|MONTANT DU|TOTAL TTC)\b/;
const REMISE = /\b(REMISE|REM\.?|REDUC|REDUCTION|BON ACHAT|COUPON|PROMO|AVANTAGE|OFFRE|IMMEDIATE|ANNUL)/;
const PRIX = /(-?\s?\d{1,4}\s?[.,]\s?\d{2})\s*(?:€|EUR|E)?\s*(?:[A-Z*]\d?|\d)?\s*$/;

const up = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
const prixNum = (s) => parseFloat(s.replace(/\s/g, '').replace(',', '.'));

function lev(a, b) {
  const m = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) m[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return m[a.length][b.length];
}

const titre = (s) => s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Du|Des|La|Le|Les|Sur|Sous|En|Et)\b/g, (x) => x.toLowerCase()).replace(/^./, (c) => c.toUpperCase());

export function interpreterTicket(texte) {
  const lignes = texte.split(/\r?\n/).map((l) => l.replace(/[|_]+/g, ' ').replace(/\s{2,}/g, '  ').trim()).filter((l) => l.length > 1);
  const res = { enseigne: '', ville: '', cp: '', adresse: '', date: '', articles: [], total: null };

  // ----- En-tête : enseigne, adresse, ville -----
  const tete = lignes.slice(0, 14);
  for (const l of tete) {
    const u = up(l);
    const v = u.replace(/0/g, 'O').replace(/5(?=[A-Z])/g, 'S');
    const hit = ENSEIGNES.find(([, re]) => re.test(u) || re.test(v));
    if (hit) { res.enseigne = hit[0]; break; }
  }
  if (!res.enseigne) {
    outer: for (const l of tete) for (const tok of up(l).replace(/0/g, 'O').split(/[^A-Z]+/)) {
      if (tok.length < 5) continue;
      for (const [k, nom] of FLOUS) if (lev(tok, k) <= (k.length > 7 ? 2 : 1)) { res.enseigne = nom; break outer; }
    }
  }
  if (!res.enseigne) {
    const l = tete.find((x) => /[A-Za-z]{3,}/.test(x) && !/\d{5}|TEL|SIRET/.test(up(x)));
    if (l) res.enseigne = titre(l.replace(/[^\p{L}\s&'.-]/gu, '').trim());
  }
  for (let i = 0; i < Math.min(lignes.length, 18); i++) {
    const m = up(lignes[i]).match(/\b(\d{5})\s+([A-Z][A-Z' -]{1,40})/);
    if (m && !/TEL|SIRET/.test(up(lignes[i]))) {
      res.cp = m[1];
      res.ville = titre(m[2].replace(/\bCEDEX\b.*$/, '').trim());
      const prev = lignes[i - 1];
      if (prev && /(\d|RUE|AV|AVENUE|BD|BOULEVARD|ROUTE|RTE|CHEMIN|PLACE|ZA|ZAC|ZI|CENTRE|QUAI|ALLEE|IMPASSE|RN|RD|LIEU)/.test(up(prev)) && !ENSEIGNES.some(([, re]) => re.test(up(prev)))) {
        res.adresse = titre(prev);
      }
      break;
    }
  }
  const dm = texte.match(/\b(\d{2})[\/.-](\d{2})[\/.-](\d{2}|\d{4})\b/);
  if (dm) {
    const an = dm[3].length === 2 ? '20' + dm[3] : dm[3];
    if (+dm[2] >= 1 && +dm[2] <= 12) res.date = `${an}-${dm[2]}-${dm[1]}`;
  }

  // ----- Articles -----
  let dernier = null, enAttente = null, libelleEnAttente = null, fini = false;
  const ajouter = (libelle, prix) => {
    const a = { libelle, prix, qte: 1 };
    if (enAttente) { Object.assign(a, enAttente); enAttente = null; }
    res.articles.push(a);
    dernier = a;
  };
  for (const brut of lignes) {
    if (fini) {
      if (res.total === null) { const m = up(brut).match(PRIX); if (m && TOTAL.test(up(brut))) res.total = prixNum(m[1]); }
      continue;
    }
    const u = up(brut);
    // total
    if (TOTAL.test(u) || /\bTOTAL\b/.test(u)) {
      const m = u.match(PRIX);
      if (!/SOUS|S\/T/.test(u) && res.articles.length) { if (m) res.total = prixNum(m[1]); fini = true; }
      continue;
    }
    // quantité : « 2 x 1,25 »
    const q = u.match(/^(\d{1,3})\s*[X*]\s*(\d{1,4}[.,]\d{2})\s*(?:€|EUR)?(?:\s+(\d{1,4}[.,]\d{2}))?\s*(?:[A-Z*]\d?)?\s*$/);
    if (q) {
      const info = { qte: +q[1], prixUnitaire: prixNum(q[2]) };
      const tot = q[3] ? prixNum(q[3]) : Math.round(info.qte * info.prixUnitaire * 100) / 100;
      if (dernier && !dernier.qteFixee && Math.abs(dernier.prix - tot) < 0.05) { Object.assign(dernier, info, { qteFixee: true }); }
      else if (dernier && !dernier.qteFixee && Math.abs(dernier.prix - info.prixUnitaire) < 0.02) { Object.assign(dernier, info, { qteFixee: true, prix: tot }); }
      else if (q[3]) { enAttente = info; if (libelleEnAttente) { ajouter(libelleEnAttente, prixNum(q[3])); libelleEnAttente = null; } }
      else enAttente = info;
      continue;
    }
    // poids : « 0,524 kg x 2,99 €/kg »
    const p = u.match(/(\d{1,3}[.,]\d{1,3})\s*KG\s*[X*@]?\s*(\d{1,4}[.,]\d{2})\s*(?:€|EUR|E)?\s*\/\s*KG/);
    if (p) {
      const info = { poids: Math.round(prixNum(p[1]) * 1000), prixKg: prixNum(p[2]) };
      if (dernier && !dernier.poids && Math.abs(dernier.prix - (info.poids / 1000) * info.prixKg) < 0.06) Object.assign(dernier, info);
      else enAttente = { ...(enAttente || {}), ...info };
      continue;
    }
    if (SKIP.test(u) && !/\d[.,]\d{2}\s*$/.test(u.replace(SKIP, ''))) continue;
    const m = u.match(PRIX);
    if (!m) {
      // libellé seul : le prix est peut-être sur la ligne suivante
      if ((u.match(/[A-Z]/g) || []).length >= 3 && !SKIP.test(u)) libelleEnAttente = brut;
      continue;
    }
    const prix = prixNum(m[1]);
    let libelle = brut.slice(0, brut.length - (u.length - m.index)).trim();
    libelle = libelle.replace(/^\d{4,}\s+/, '').replace(/^[^\p{L}\d]+|[^\p{L}\d%)]+$/gu, '').trim();
    const lettres = (libelle.match(/\p{L}/gu) || []).length;
    if (prix < 0 || REMISE.test(u)) { if (dernier) dernier.prix = Math.round((dernier.prix - Math.abs(prix)) * 100) / 100; continue; }
    if (lettres < 2) {
      if (libelleEnAttente) { ajouter(libelleEnAttente, prix); libelleEnAttente = null; }
      continue;
    }
    if (SKIP.test(up(libelle))) continue;
    libelleEnAttente = null;
    ajouter(libelle, prix);
  }
  for (const a of res.articles) Object.assign(a, contenanceLibelle(a.libelle));
  res.somme = Math.round(res.articles.reduce((s, a) => s + a.prix, 0) * 100) / 100;
  return res;
}

// Contenance lisible dans le libellé : « 500G », « 6X125G », « 1L », « X6 »
export function contenanceLibelle(lib) {
  const u = up(lib).replace(',', '.');
  const conv = (q, un) => {
    q = parseFloat(q);
    if (un === 'KG') return { contenance: q * 1000, unite: 'g' };
    if (un === 'L') return { contenance: q * 1000, unite: 'ml' };
    if (un === 'CL') return { contenance: q * 10, unite: 'ml' };
    if (un === 'ML') return { contenance: q, unite: 'ml' };
    return { contenance: q, unite: 'g' };
  };
  let m = u.match(/(\d{1,2})\s*X\s*(\d+(?:\.\d+)?)\s*(KG|GR?|L|CL|ML)\b/);
  if (m) return { nbParLot: +m[1], ...conv(m[2], m[3].replace('GR', 'G')) };
  m = u.match(/(\d+(?:\.\d+)?)\s*(KG|GR?|L|CL|ML)\b/);
  const r = m ? conv(m[1], m[2].replace('GR', 'G')) : {};
  const x = u.match(/\bX\s?(\d{1,2})\b|\b(\d{1,2})\s?X\b/);
  if (x) r.nbParLot = +(x[1] || x[2]);
  return r;
}

// ---------------------------------------------------------------------
// Correspondance libellé → denrée
// ---------------------------------------------------------------------
const ABBR = {
  yt: 'yaourt', yts: 'yaourt', yaou: 'yaourt', lt: 'lait', ecr: 'ecreme', pdt: 'pomme terre', pq: 'papier toilette',
  stk: 'steak', brr: 'beurre', hle: 'huile', plt: 'poulet', spag: 'spaghetti', spagh: 'spaghetti', crf: 'creme fraiche',
  cr: 'creme', ess: 'essuie', gd: 'gel douche', pt: 'petit', oeuf: 'oeufs', oe: 'oeufs', emment: 'emmental', mozza: 'mozzarella',
  javel: 'eau javel', sac: 'sacs', alu: 'aluminium', liq: 'liquide', vaiss: 'vaisselle', less: 'lessive', adouc: 'adoucissant',
  dentif: 'dentifrice', shp: 'shampooing', croq: 'croquettes', pat: 'pates', fr: 'frais', jb: 'jambon', jamb: 'jambon',
  tab: 'tablette', tabl: 'tablette', choc: 'chocolat', nois: 'noisette', nat: 'nature', demi: 'demi', ecreme: 'ecreme',
  conf: 'confiture', biscu: 'biscuit', bisc: 'biscuit', fromg: 'fromage', pdl: 'pomme', sauc: 'saucisse', chip: 'chips',
};
const STOP = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'a', 'au', 'aux', 'en', 'et', 'pour', 'd', 'l', 'avec', 'sans']);
const tokens = (s) => norm(s).replace(/['’]/g, ' ').split(/[^a-z]+/).filter((t) => t.length >= 2 && !STOP.has(t)).map((t) => t.replace(/(s|x)$/, ''));

// Abréviations apprises au fil des corrections (ex. « brr » → beurre, « pdt » → pomme terre), partagées par le foyer
let APPRISES = {};
export function setAbreviations(map) { APPRISES = map || {}; }

// Libellé nettoyé : minuscules, sans accents, sans quantités, prix ni codes
export function nettoyerLibelle(lib) {
  return norm(lib).replace(/['’.]/g, ' ').replace(/\d+([.,]\d+)?\s*(kg|gr?|l|cl|ml|x)\b/g, ' ').replace(/\bx\s?\d+\b/g, ' ')
    .replace(/[^a-z ]+/g, ' ').split(/\s+/).filter((t) => t.length >= 2).join(' ');
}

function tokensLibelle(lib) {
  const out = [];
  for (const t of nettoyerLibelle(lib).split(' ')) {
    if (!t) continue;
    const exp = ABBR[t] || APPRISES[t];
    if (exp) out.push(...exp.split(' ')); else if (t.length >= 2 && !STOP.has(t)) out.push(t);
  }
  return out.map((t) => t.replace(/(s|x)$/, ''));
}

// ---------------------------------------------------------------------
// Apprentissage : à partir d'un libellé confirmé pour une denrée
// ---------------------------------------------------------------------
const MOTS_COURANTS = new Set(['bio', 'nature', 'blanc', 'noir', 'rouge', 'vert', 'gros', 'petit', 'extra', 'fin', 'frais', 'sec', 'doux', 'mdd', 'lot', 'pack', 'promo', 'xl', 'maxi', 'mini']);
const sousSuite = (t, n) => { let i = 0; for (const c of n) if (c === t[i]) i++; return i === t.length; };

// Alias à mémoriser pour la denrée : le libellé nettoyé, s'il apporte quelque chose par rapport au nom
export function aliasDe(libelle, nomDenree) {
  const a = nettoyerLibelle(libelle);
  if (!a || a.replace(/ /g, '').length < 2) return null;
  const nt = tokens(nomDenree).join(' ');
  return tokensLibelle(a).join(' ') === nt ? null : a;
}

// Abréviations à apprendre : mots du libellé qui ne sont ni des mots du nom, ni des débuts de mots du nom,
// mais leurs initiales (« pdt » = Pomme De Terre) ou leur squelette (« brr » ⊂ beurre, « chcl » ⊂ chocolat)
export function abreviationsDe(libelle, nomDenree) {
  const mots = norm(nomDenree).replace(/['’]/g, ' ').split(/[^a-z]+/).filter(Boolean);
  const pleins = mots.filter((m) => m.length >= 2 && !STOP.has(m));
  if (!pleins.length) return [];
  const out = [];
  for (const t of nettoyerLibelle(libelle).split(' ')) {
    if (t.length < 2 || STOP.has(t) || ABBR[t] || MOTS_COURANTS.has(t)) continue;
    if (pleins.some((n) => n === t || n.replace(/(s|x)$/, '') === t.replace(/(s|x)$/, '') || (t.length >= 3 && n.startsWith(t)) || (n.length >= 3 && t.startsWith(n)))) continue;
    const initiales = mots.map((m) => m[0]).join(''), initialesPleines = pleins.map((m) => m[0]).join('');
    if (t.length >= 2 && (t === initiales || t === initialesPleines) && pleins.length >= 2) { out.push([t, pleins.join(' ')]); continue; }
    const cible = pleins.find((n) => n[0] === t[0] && t.length >= 2 && t.length < n.length && sousSuite(t, n));
    if (cible) out.push([t, cible]);
  }
  return out;
}

const correspond = (lt, ct) => lt === ct || (lt.length >= 3 && ct.startsWith(lt)) || (ct.length >= 3 && lt.startsWith(ct));

// candidats : [{ type: 'denree'|'ref', id, nom, toks, alias }]
// Chaque alias appris d'une denrée devient un candidat de plus, découpé comme un libellé de ticket
export function preparerCandidats(denrees, ref) {
  const c = [];
  for (const [id, d] of denrees) {
    c.push({ type: 'denree', id, nom: d.nom, cat2: d.cat2, toks: tokens(d.nom) });
    for (const a of d.alias || []) c.push({ type: 'denree', id, nom: d.nom, cat2: d.cat2, toks: tokensLibelle(a), alias: a });
  }
  ref.forEach((e, i) => c.push({ type: 'ref', id: i, nom: e[1], cat2: e[2], toks: tokens(e[1]) }));
  return c.filter((x) => x.toks.length);
}

// Similarité des lettres : coefficient de Dice sur les paires de lettres (bigrammes)
function bigrammes(str) {
  const m = new Map();
  for (const mot of str.split(' ')) {
    const w = ` ${mot} `;
    for (let i = 0; i < w.length - 1; i++) { const b = w.slice(i, i + 2); m.set(b, (m.get(b) || 0) + 1); }
  }
  return m;
}
function dice(a, b) {
  const A = bigrammes(a), B = bigrammes(b);
  let inter = 0, na = 0, nb = 0;
  for (const v of A.values()) na += v;
  for (const v of B.values()) nb += v;
  for (const [k, v] of A) inter += Math.min(v, B.get(k) || 0);
  return na + nb ? (2 * inter) / (na + nb) : 0;
}

// Score combiné : mots du candidat retrouvés, mots du libellé expliqués, et ressemblance des lettres.
// Un candidat court (« Lait ») n'explique qu'une partie de « TAB CHOC LAIT NOIS » : il perd face à « Chocolat au lait ».
function trouverBrut(libelle, candidats) {
  const lt = tokensLibelle(libelle);
  if (!lt.length) return null;
  const ltStr = lt.join(' ');
  let best = null, gen = null;
  for (const c of candidats) {
    if (!lt.some((t) => correspond(t, c.toks[0]))) continue; // le nom principal doit apparaître
    // hors premier mot, un début de 2 lettres suffit (« POMM DE TE » → pomme de terre)
    const ok = (ct, i) => lt.some((t) => correspond(t, ct) || (i > 0 && t.length === 2 && ct.length >= 4 && ct.startsWith(t)));
    const candCov = c.toks.filter(ok).length / c.toks.length;
    if (candCov < 0.5) continue;
    const labCov = lt.filter((t) => c.toks.some((ct, i) => correspond(t, ct) || (i > 0 && t.length === 2 && ct.length >= 4 && ct.startsWith(t)))).length / lt.length;
    const d = dice(ltStr, c.toks.join(' '));
    let score = 0.45 * candCov + 0.35 * labCov + 0.2 * d + (c.type === 'denree' ? 0.05 : 0) + (c.alias ? 0.05 : 0);
    if (candCov < 0.99) score -= 0.15;
    if (!best || score > best.score || (score === best.score && c.nom.length < best.nom.length)) best = { ...c, score, candCov };
    // denrée du catalogue entièrement présente dans le libellé (« Beurre » dans « BEURRE AOP DOUX »)
    if (c.type === 'denree' && candCov >= 0.99 && (!gen || score > gen.score)) gen = { ...c, score, candCov };
  }
  if (!best) return null;
  // Une entrée plus précise du référentiel ne doit pas créer un doublon d'une denrée existante de la même famille :
  // on garde la denrée (le seuil, les lots et l'historique restent au même endroit)
  if (best.type === 'ref' && gen && gen.toks.every((t) => best.toks.some((bt) => correspond(t, bt)))
    && sousCat(gen.cat2)?.parent?.id === sousCat(best.cat2)?.parent?.id) {
    return { ...gen, score: Math.max(gen.score, 0.6), generique: true };
  }
  const seuil = best.candCov >= 0.99 ? 0.55 : 0.6;
  return best.score >= seuil ? best : null;
}

// Lecture avec les marques : « BADOIT 1L » → Eau gazeuse, « BARILLA SPAGH N5 » → Spaghetti.
// 1) le libellé sans la marque est cherché comme d'habitude ; 2) la marque oriente vers sa catégorie
// et vers les denrées déjà achetées sous cette marque ; 3) à défaut, le produit typique de la marque.
export function trouverDenree(libelle, candidats) {
  const marques = marquesDans(libelle);
  const brut = trouverBrut(libelle, candidats);
  if (!marques.length) return brut;
  const reste = sansMarques(libelle, marques);
  const sans = reste ? trouverBrut(reste, candidats) : null;
  const cats = new Set(marques.map((m) => m.base?.cat2).filter(Boolean));
  const vues = {};
  for (const m of marques) for (const [id, n] of Object.entries(m.appris?.denrees || {})) vues[id] = (vues[id] || 0) + n;
  const note = (r) => !r ? -1 : r.score + (cats.has(r.cat2) ? 0.1 : 0) + (r.type === 'denree' && vues[r.id] ? 0.15 : 0);
  const marque = marques[0].cle;
  const best = note(sans) > note(brut) ? sans : brut;
  if (best) return { ...best, marque };
  // Denrée déjà achetée sous cette marque (la plus fréquente)
  const top = Object.entries(vues).sort((a, b) => b[1] - a[1]).map(([id]) => candidats.find((c) => c.type === 'denree' && c.id === id && !c.alias)).find(Boolean);
  if (top) return { ...top, score: 0.7, marque, parMarque: true };
  // Produit typique de la marque (base commune)
  const b = marques.find((m) => m.base?.produit)?.base;
  if (!b) return null;
  // seulement un nom équivalent (« Pâte à tartiner » ne doit pas devenir « Pâté »)
  const pt = tokens(b.produit);
  const egal = (c) => !c.alias && c.toks.length === pt.length && pt.every((t) => c.toks.some((ct) => correspond(t, ct))) && c.toks.every((ct) => pt.some((t) => correspond(t, ct)));
  const r = candidats.find((c) => c.type === 'denree' && egal(c)) || candidats.find((c) => c.type === 'ref' && egal(c));
  if (r) return { ...r, score: 0.7, marque, parMarque: true };
  return { type: 'nouvelle', nom: b.produit, cat2: b.cat2, score: 0.6, marque, parMarque: true };
}
