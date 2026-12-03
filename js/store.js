// Couche de données : même API en mode local (localStorage) et en mode Firebase (Firestore, hors-ligne natif)
import { uid, clean } from './util.js';
import { defaultsFor, VERSION_CATEGORIES, norm as normTxt, poidsUnitaireFor } from './categories.js';
const SECS_CUITS = new Set(['pates', 'riz', 'cereales', 'legumineuses']);
import { aliasDe, abreviationsDe, preparerCandidats, trouverDenree } from './ticket.js';
import { dlcDe, suivreLot } from './conservation.js';
import { marquesDans, marqueDuProduit, marqueIgnoree } from './marques.js';

const COLS = ['denrees', 'lots', 'entrees', 'eans', 'courses', 'libelles', 'abreviations', 'marques', 'demandes'];
export const cleLibelle = (l) => l.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 120) || '_';

// ---------- Backends ----------
class LocalBackend {
  constructor() { this.mode = 'local'; this.subs = {}; }
  _read(col) { try { return JSON.parse(localStorage.getItem('reflex.' + col) || '{}'); } catch { return {}; } }
  _write(col, obj) { localStorage.setItem('reflex.' + col, JSON.stringify(obj)); }
  listen(col, cb) { this.subs[col] = cb; cb(new Map(Object.entries(this._read(col)))); }
  async commit(ops) {
    const touched = new Set();
    const cache = {};
    for (const op of ops) {
      cache[op.col] ??= this._read(op.col);
      if (op.type === 'set') cache[op.col][op.id] = op.data; else delete cache[op.col][op.id];
      touched.add(op.col);
    }
    for (const col of touched) {
      if (col === 'mouvements') {
        // on ne garde que les 5 000 derniers mouvements en local
        const e = Object.entries(cache[col]);
        if (e.length > 5000) cache[col] = Object.fromEntries(e.slice(-5000));
      }
      this._write(col, cache[col]);
      this.subs[col]?.(new Map(Object.entries(cache[col])));
    }
  }
}

class FirebaseBackend {
  constructor(fs, db, base) { this.mode = 'firebase'; this.fs = fs; this.db = db; this.base = base; this.unsubs = []; }
  listen(col, cb) {
    const { collection, onSnapshot } = this.fs;
    const un = onSnapshot(collection(this.db, ...this.base, col), (snap) => {
      const m = new Map();
      snap.forEach((d) => m.set(d.id, d.data()));
      this.pending = snap.metadata.hasPendingWrites;
      cb(m);
    }, (err) => console.error('Firestore', col, err));
    this.unsubs.push(un);
  }
  async commit(ops) {
    const { writeBatch, doc } = this.fs;
    // Firestore : 500 opérations max par batch. On n'attend pas le serveur (hors-ligne : la promesse reste en attente)
    for (let i = 0; i < ops.length; i += 450) {
      const b = writeBatch(this.db);
      for (const op of ops.slice(i, i + 450)) {
        const ref = doc(this.db, ...this.base, op.col, op.id);
        if (op.type === 'set') b.set(ref, op.data); else b.delete(ref);
      }
      b.commit().catch((e) => { console.error(e); window.dispatchEvent(new CustomEvent('reflex-error', { detail: e.message })); });
    }
  }
  stop() { this.unsubs.forEach((u) => u()); }
}

// ---------- Store ----------
export const store = {
  backend: null,
  denrees: new Map(), lots: new Map(), entrees: new Map(), eans: new Map(), courses: new Map(), libelles: new Map(), abreviations: new Map(), marques: new Map(), demandes: new Map(),
  _cbs: new Set(),
  onChange(cb) { this._cbs.add(cb); },
  _emit(col) { for (const cb of this._cbs) cb(col); },

  start(backend) {
    this.backend = backend;
    this._recus = new Set();
    for (const col of COLS) backend.listen(col, (m) => { this[col] = m; this._recus.add(col); this._emit(col); });
  },
  pret() { return COLS.every((c) => this._recus?.has(c)); },
  local() { return new LocalBackend(); },
  firebase(fs, db, base) { return new FirebaseBackend(fs, db, base); },

  // ----- Lecture -----
  uniteDe(d) { return d.mode === 'unite' ? 'u' : (d.unite || 'g'); },

  lotsDe(denreeId) {
    return [...this.lots.entries()].filter(([, l]) => l.denreeId === denreeId).map(([id, l]) => ({ id, ...l }));
  },

  // Vue agrégée du stock par denrée (optionnellement filtrée par lieu)
  stock(lieuFiltre) {
    const par = new Map();
    for (const [id, l] of this.lots) {
      if (l.qte <= 1e-6) continue;
      if (lieuFiltre && l.lieu !== lieuFiltre) continue;
      if (!par.has(l.denreeId)) par.set(l.denreeId, []);
      par.get(l.denreeId).push({ id, ...l });
    }
    const out = [];
    for (const [denreeId, lots] of par) {
      const d = this.denrees.get(denreeId);
      if (!d) continue;
      out.push({ id: denreeId, denree: d, lots, ...agreger(d, lots) });
    }
    return out;
  },

  entreesTriees() {
    return [...this.entrees.entries()].map(([id, e]) => ({ id, ...e })).sort((a, b) => b.date.localeCompare(a.date));
  },

  // ----- Écriture -----
  saveDenree(id, d) {
    id ||= uid();
    this.backend.commit([{ type: 'set', col: 'denrees', id, data: clean({ ...d, catV: d.catV ?? VERSION_CATEGORIES }) }]);
    return id;
  },

  deleteDenree(id) {
    const ops = [{ type: 'del', col: 'denrees', id }];
    for (const [ean, m] of this.eans) if (m.denreeId === id) ops.push({ type: 'del', col: 'eans', id: ean });
    for (const [lid, l] of this.lots) if (l.denreeId === id) ops.push({ type: 'del', col: 'lots', id: lid });
    this.backend.commit(ops);
  },

  setEan(ean, data) { this.backend.commit([{ type: 'set', col: 'eans', id: ean, data: clean(data) }]); },
  // ----- Courses : manquants cochés -----
  // Une coche = { denreeId, date }. L'entrée de stock de la denrée retire la coche.
  estCoche(denreeId) { for (const c of this.courses.values()) if (c.coche && c.denreeId === denreeId) return true; return false; },
  cocher(denreeId) {
    const ex = [...this.courses.entries()].filter(([, c]) => c.denreeId === denreeId);
    if (ex.some(([, c]) => c.coche)) this.backend.commit(ex.map(([id]) => ({ type: 'del', col: 'courses', id })));
    else this.backend.commit([{ type: 'set', col: 'courses', id: 'c-' + denreeId, data: { denreeId, coche: true, date: new Date().toISOString() } }]);
  },
  // Retire les coches des denrées rentrées en stock ; renvoie le nombre de coches retirées
  cocherCourses(denreeIds) {
    const ops = [];
    for (const [id, c] of this.courses) if (c.denreeId && denreeIds.has(c.denreeId)) ops.push({ type: 'del', col: 'courses', id });
    if (ops.length) this.backend.commit(ops);
    return ops.length;
  },
  // Nettoyage : anciennes lignes libres (avant le lot 9) et coches de denrées qui ne manquent plus
  nettoyerCourses(manquantsIds) {
    const ops = [];
    for (const [id, c] of this.courses) if (!c.coche || !manquantsIds.has(c.denreeId)) ops.push({ type: 'del', col: 'courses', id });
    if (ops.length) this.backend.commit(ops);
  },
  // ----- Repas envoyés par Macroc : sorties de stock à valider -----
  // reflex_foyers/{foyer}/demandes/{id} = { source, auteur, nomAuteur, date, statut: attente|validee|refusee,
  //   repas: [{ id, nom, date }], lignes: [{ repasId, nom, ciqual, ean, quantite, unite: g|ml|portion }] }
  demandesEnAttente() {
    return [...this.demandes.entries()].filter(([, x]) => x.statut === 'attente').map(([id, x]) => ({ id, ...x }))
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  },
  // Propose, pour chaque ligne du repas, la denrée en stock et la quantité à sortir (dans l'unité de la denrée)
  proposerSorties(dem) {
    const dispo = new Map(); // denrées présentes : id → quantité retirable (hors lots entamés)
    for (const l of this.lots.values()) {
      if (l.qte <= 1e-6 || !this.denrees.has(l.denreeId)) continue;
      dispo.set(l.denreeId, (dispo.get(l.denreeId) || 0) + (l.entame ? 0 : l.qte));
    }
    const enStock = new Map([...this.denrees].filter(([id]) => dispo.has(id)));
    const cands = preparerCandidats(enStock, []);
    return (dem.lignes || []).map((lg, i) => {
      let id = null, via = null;
      if (lg.ciqual != null && lg.ciqual !== '') {
        id = [...enStock].find(([, d]) => d.ciqual != null && String(d.ciqual) === String(lg.ciqual))?.[0] || null;
        if (id) via = 'ciqual';
      }
      if (!id && lg.ean) { const e = this.eans.get(String(lg.ean)); if (e && enStock.has(e.denreeId)) { id = e.denreeId; via = 'ean'; } }
      if (!id && lg.nom) { const t = trouverDenree(lg.nom, cands); if (t?.type === 'denree') { id = t.id; via = 'nom'; } }
      return { i, ligne: lg, ...this.quantitePour(id, lg, dispo.get(id) || 0), denreeId: id, via, dispo: id ? dispo.get(id) || 0 : 0 };
    });
  },
  // Quantité Macroc (g, ml ou portion) convertie dans l'unité de la denrée
  quantitePour(denreeId, lg, dispo) {
    const d = this.denrees.get(denreeId);
    if (!d) return { qte: 0, unite: null };
    const unite = this.uniteDe(d);
    const q = +lg.quantite || 0;
    let qte;
    if (unite === 'u') {
      if (lg.unite === 'portion') qte = q;
      else {
        const pus = this.lotsDe(denreeId).map((l) => l.poidsUnitaire).filter((x) => x > 0);
        const pu = pus.length ? pus.reduce((a, b) => a + b, 0) / pus.length : (d.poidsUnitaire || 100);
        qte = Math.max(0.5, Math.round((q / pu) * 2) / 2);
      }
    } else qte = lg.unite === 'portion' ? 0 : q;
    // Pâtes, riz, semoule, légumineuses pesés cuits dans Macroc : stockés secs (environ 2,5 fois moins lourds)
    let cuit = false;
    if (unite === 'g' && SECS_CUITS.has(d.cat2) && /\bcuit/.test(normTxt(lg.nom)) && !/\bcuit/.test(normTxt(d.nom))) { qte = Math.round(q / 2.5); cuit = true; }
    return { qte: Math.round(qte * 100) / 100, unite, cuit, manque: qte > dispo + 1e-6 };
  },
  // Validation : sorties effectuées puis demande close (statut, bilan)
  traiterDemande(id, sorties, statut, par) {
    const dem = this.demandes.get(id); if (!dem) return 0;
    let n = 0;
    const bilan = [];
    if (statut === 'validee') for (const s of sorties) {
      if (!s.denreeId || !(s.qte > 0)) continue;
      const pris = this.sortie(s.denreeId, s.qte, 'sortie', 'repas');
      // denrée choisie à la main : le nom Macroc devient un alias, reconnu la fois suivante
      if (s.apprendre) {
        const d = this.denrees.get(s.denreeId);
        const al = d?.alias || [];
        if (d && !al.some((a) => normTxt(a) === normTxt(s.apprendre))) this.setAlias(s.denreeId, [...al, s.apprendre]);
      }
      if (pris) { n++; bilan.push({ denreeId: s.denreeId, nom: this.denrees.get(s.denreeId)?.nom, qte: pris, unite: this.uniteDe(this.denrees.get(s.denreeId)) }); }
    }
    this.backend.commit([{ type: 'set', col: 'demandes', id, data: clean({ ...dem, statut, traiteLe: new Date().toISOString(), traitePar: par || undefined, bilan: bilan.length ? bilan : undefined }) }]);
    return n;
  },

  // Marques apprises : marque → denrées achetées sous cette marque
  lierMarque(cle, denreeId) {
    const m = this.marques.get(cle) || {};
    this.backend.commit([{ type: 'set', col: 'marques', id: cle, data: { ...m, denrees: { ...(m.denrees || {}), [denreeId]: ((m.denrees || {})[denreeId] || 0) + 1 }, maj: new Date().toISOString() } }]);
  },
  delierMarque(cle, denreeId) {
    const m = this.marques.get(cle); if (!m) return;
    const denrees = { ...(m.denrees || {}) }; delete denrees[denreeId];
    this.backend.commit([Object.keys(denrees).length ? { type: 'set', col: 'marques', id: cle, data: { ...m, denrees } } : { type: 'del', col: 'marques', id: cle }]);
  },
  delMarque(cle) { this.backend.commit([{ type: 'del', col: 'marques', id: cle }]); },
  marquesDe(denreeId) { return [...this.marques.entries()].filter(([, m]) => m.denrees?.[denreeId]).map(([cle]) => cle).sort(); },
  // Alias d'une denrée (ajout / retrait manuel depuis sa fiche)
  setAlias(id, alias) { const d = this.denrees.get(id); if (d) this.backend.commit([{ type: 'set', col: 'denrees', id, data: { ...d, alias } }]); },
  delAbreviation(abr) { this.backend.commit([{ type: 'del', col: 'abreviations', id: abr }]); },

  delEan(ean) { this.backend.commit([{ type: 'del', col: 'eans', id: ean }]); },

  // ----- Changement de mode (à l'unité ↔ au contenant, g ↔ ml) avec conversion des lots -----
  opsChangerMode(id, mode, unite) {
    const d0 = this.denrees.get(id);
    const d = { ...d0, mode };
    if (mode === 'unite') { delete d.unite; d.poidsUnitaire ||= poidsUnitaireFor(d.nom, d.cat2); } else { d.unite = unite || 'g'; }
    const vers = mode === 'unite' ? 'u' : d.unite;
    const pu = d.poidsUnitaire || poidsUnitaireFor(d.nom, d.cat2);
    const ops = [{ type: 'set', col: 'denrees', id, data: clean(d) }];
    for (const [lid, l] of this.lots) if (l.denreeId === id && l.unite !== vers) ops.push({ type: 'set', col: 'lots', id: lid, data: clean(convertirLot(l, vers, pu)) });
    return { ops, d };
  },
  changerMode(id, mode, unite) { const { ops } = this.opsChangerMode(id, mode, unite); this.backend.commit(ops); },

  // ----- Fusion de deux denrées : tout ce qui concerne src passe sur dst, puis src est supprimée -----
  fusionner(src, dst) {
    const a = this.denrees.get(src), b = this.denrees.get(dst);
    if (!a || !b || src === dst) return 0;
    const ops = [];
    const vers = this.uniteDe(b);
    const pu = b.poidsUnitaire || poidsUnitaireFor(b.nom, b.cat2);
    let n = 0;
    for (const [id, l] of this.lots) if (l.denreeId === src) { n++; ops.push({ type: 'set', col: 'lots', id, data: clean({ ...convertirLot(l, vers, pu), denreeId: dst }) }); }
    for (const [id, x] of this.eans) if (x.denreeId === src) ops.push({ type: 'set', col: 'eans', id, data: { ...x, denreeId: dst, contenance: vers === 'u' ? undefined : x.contenance, nb: vers === 'u' ? x.nb || 1 : undefined } });
    for (const [id, x] of this.libelles) if (x.denreeId === src) ops.push({ type: 'set', col: 'libelles', id, data: clean({ ...x, denreeId: dst, contenance: vers === 'u' ? undefined : x.contenance }) });
    for (const [id, e] of this.entrees) if ((e.lignes || []).some((lg) => lg.denreeId === src)) ops.push({ type: 'set', col: 'entrees', id, data: { ...e, lignes: e.lignes.map((lg) => lg.denreeId === src ? { ...lg, denreeId: dst } : lg) } });
    for (const [id, m] of this.marques) if (m.denrees?.[src]) {
      const denrees = { ...m.denrees, [dst]: (m.denrees[dst] || 0) + m.denrees[src] }; delete denrees[src];
      ops.push({ type: 'set', col: 'marques', id, data: { ...m, denrees } });
    }
    for (const [id, c] of this.courses) if (c.denreeId === src) ops.push({ type: 'del', col: 'courses', id });
    const alias = [...new Set([...(b.alias || []), ...(a.alias || []), a.nom.toUpperCase()])].filter((x) => normTxt(x) !== normTxt(b.nom));
    // fusions : anciens identifiants, pour relier les mouvements passés (statistiques)
    ops.push({ type: 'set', col: 'denrees', id: dst, data: clean({ ...b, alias, seuil: b.seuil ?? a.seuil, ciqual: b.ciqual ?? a.ciqual, fusions: [...new Set([...(b.fusions || []), src, ...(a.fusions || [])])] }) });
    ops.push({ type: 'del', col: 'denrees', id: src });
    this.backend.commit(ops);
    return n;
  },

  // lignes : [{ denreeId | nouvelleDenree:{...}, lieu, nb, contenance, poidsTotal, prix, dlc, ean, eanNom }]
  validerEntree(lignes, magasin, source) {
    const now = new Date().toISOString();
    const entreeId = uid();
    const ops = [];
    const snap = [];
    let total = 0;
    const crees = new Map(); // denrées créées dans cette entrée (évite les doublons)
    const convertis = new Set();
    const appris = [];
    for (const lg of lignes) {
      let denreeId = lg.denreeId;
      let d = denreeId ? (this.denrees.get(denreeId) || crees.get(denreeId)?.d) : null;
      // mode corrigé à la relecture du ticket (ex. pommes de terre à l'unité → au poids) : la denrée et ses lots suivent
      if (d && lg.changerMode && (d.mode !== lg.changerMode.mode || (lg.changerMode.mode === 'poids' && (d.unite || 'g') !== lg.changerMode.unite)) && !convertis.has(denreeId)) {
        convertis.add(denreeId);
        const r = this.opsChangerMode(denreeId, lg.changerMode.mode, lg.changerMode.unite);
        ops.push(...r.ops);
        d = r.d;
      }
      if (!d && lg.nouvelleDenree) {
        const cle = lg.nouvelleDenree.nom.toLowerCase() + '|' + lg.nouvelleDenree.cat2;
        if (crees.has(cle)) ({ id: denreeId, d } = crees.get(cle));
        else {
          denreeId = uid();
          d = clean({ ...lg.nouvelleDenree, lieu: lg.lieu, creeLe: now, catV: VERSION_CATEGORIES });
          crees.set(cle, { id: denreeId, d });
          ops.push({ type: 'set', col: 'denrees', id: denreeId, data: d });
        }
      } else if (d && d.lieu !== lg.lieu) {
        // le lieu choisi devient le lieu par défaut de la denrée
        ops.push({ type: 'set', col: 'denrees', id: denreeId, data: { ...d, lieu: lg.lieu } });
      }
      const unite = this.uniteDe(d);
      const lotId = uid();
      let lot;
      if (d.mode === 'unite') {
        const pu = lg.poidsTotal ? lg.poidsTotal / lg.nb : (d.poidsUnitaire || 100);
        lot = { denreeId, lieu: lg.lieu, unite, contenance: 1, qteInit: lg.nb, qte: lg.nb, poidsUnitaire: pu, poidsPese: !!lg.poidsTotal };
      } else {
        const q = lg.nb * lg.contenance;
        lot = { denreeId, lieu: lg.lieu, unite, contenance: lg.contenance, qteInit: q, qte: q };
      }
      Object.assign(lot, clean({ dlc: lg.dlc || undefined, prix: lg.prix ?? undefined, dateEntree: now, entreeId, entame: lg.entame || undefined }));
      ops.push({ type: 'set', col: 'lots', id: lotId, data: lot });
      ops.push({ type: 'set', col: 'mouvements', id: uid(), data: { type: 'entree', denreeId, qte: lot.qteInit, unite, date: now, lotId, entreeId } });
      if (lg.ean) {
        ops.push({ type: 'set', col: 'eans', id: lg.ean, data: clean({ denreeId, contenance: d.mode === 'unite' ? undefined : lg.contenance, nb: d.mode === 'unite' ? lg.nb : undefined, nomProduit: lg.eanNom || undefined }) });
      }
      if (lg.libelle) {
        appris.push({ denreeId, libelle: lg.libelle });
        ops.push({ type: 'set', col: 'libelles', id: cleLibelle(lg.libelle), data: clean({ libelle: lg.libelle, denreeId, contenance: d.mode === 'unite' ? undefined : lg.contenance, enseigne: magasin?.enseigne || undefined }) });
      }
      if (lg.prix) total += lg.prix;
      snap.push(clean({ denreeId, nom: d.nom, emoji: d.emoji, cat2: d.cat2, mode: d.mode, unite, nb: lg.nb, contenance: lot.contenance, qte: lot.qteInit,
        poids: d.mode === 'unite' ? Math.round(lot.poidsUnitaire * lg.nb) : undefined, poidsPese: lot.poidsPese || undefined,
        lieu: lg.lieu, prix: lg.prix ?? undefined, dlc: lg.dlc || undefined, ean: lg.ean || undefined, entame: lg.entame || undefined, lotId }));
    }
    ops.push({ type: 'set', col: 'entrees', id: entreeId, data: clean({ date: now, lignes: snap, total: total || undefined, magasin: magasin ? clean(magasin) : undefined, source: source || undefined }) });
    // Apprentissage : chaque libellé de ticket validé devient un alias de sa denrée, et ses abréviations sont retenues
    const derniere = (id) => { for (let i = ops.length - 1; i >= 0; i--) if (ops[i].col === 'denrees' && ops[i].id === id && ops[i].type === 'set') return ops[i].data; return this.denrees.get(id); };
    // Marques : celles lues sur le ticket et celle du produit scanné (Open Food Facts) sont reliées à la denrée
    const mq = new Map();
    const lier = (cle, denreeId) => {
      if (marqueIgnoree(cle)) return;
      const k = cle + '|' + denreeId;
      if (mq.has(k)) return;
      mq.set(k, { cle, denreeId });
    };
    for (const { denreeId, libelle } of appris) for (const m of marquesDans(libelle)) lier(m.cle, denreeId);
    for (const lg of lignes) if (lg.eanNom) {
      const id = lg.denreeId || [...crees.values()].find((c) => c.d.nom === lg.nouvelleDenree?.nom)?.id;
      if (id) lier(marqueDuProduit(lg.eanNom), id);
    }
    const parCle = new Map();
    for (const { cle, denreeId } of mq.values()) {
      const m = parCle.get(cle) || { ...(this.marques.get(cle) || {}), denrees: { ...(this.marques.get(cle)?.denrees || {}) } };
      m.denrees[denreeId] = (m.denrees[denreeId] || 0) + 1;
      m.maj = now;
      parCle.set(cle, m);
    }
    for (const [cle, data] of parCle) ops.push({ type: 'set', col: 'marques', id: cle, data });
    const vues = new Set();
    for (const { denreeId, libelle } of appris) {
      const d = derniere(denreeId);
      if (!d) continue;
      const a = aliasDe(libelle, d.nom);
      if (a && !(d.alias || []).includes(a)) ops.push({ type: 'set', col: 'denrees', id: denreeId, data: { ...d, alias: [...(d.alias || []), a].slice(-40) } });
      for (const [abr, vers] of abreviationsDe(libelle, d.nom)) {
        if (vues.has(abr)) continue;
        vues.add(abr);
        const ex = this.abreviations.get(abr);
        if (!ex || ex.vers === vers) ops.push({ type: 'set', col: 'abreviations', id: abr, data: { vers, n: (ex?.n || 0) + 1, maj: now } });
      }
    }
    this.backend.commit(ops);
    return entreeId;
  },

  // Sortie de stock : on puise d'abord dans le contenant entamé, puis par DLC, puis par ancienneté
  sortie(denreeId, qte, type = 'sortie', motif) {
    const dd = this.denrees.get(denreeId);
    const lots = this.lotsDe(denreeId).filter((l) => l.qte > 1e-6 && !l.entame).sort((a, b) => ordreConso(a, b, dd));
    let reste = qte;
    const ops = [];
    let pris = 0;
    for (const l of lots) {
      if (reste <= 1e-6) break;
      const p = Math.min(l.qte, reste);
      reste -= p; pris += p;
      const q = round(l.qte - p);
      if (q <= 1e-6) ops.push({ type: 'del', col: 'lots', id: l.id });
      else { const { id, ...data } = l; ops.push({ type: 'set', col: 'lots', id, data: suivreLot(data, { ...data, qte: q }) }); }
    }
    if (!pris) return 0;
    const d = this.denrees.get(denreeId);
    ops.push({ type: 'set', col: 'mouvements', id: uid(), data: clean({ type, motif, denreeId, qte: round(pris), unite: this.uniteDe(d), date: new Date().toISOString() }) });
    this.backend.commit(ops);
    return pris;
  },

  // « Tout est fini » : tous les lots de la denrée sortent, entamés compris
  terminer(denreeId, type = 'sortie', motif) {
    const lots = this.lotsDe(denreeId).filter((l) => l.qte > 1e-6);
    if (!lots.length) return 0;
    const d = this.denrees.get(denreeId);
    const ops = lots.map((l) => ({ type: 'del', col: 'lots', id: l.id }));
    const qte = round(lots.reduce((s, l) => s + l.qte, 0));
    ops.push({ type: 'set', col: 'mouvements', id: uid(), data: clean({ type, motif, denreeId, qte, unite: this.uniteDe(d), date: new Date().toISOString(), entames: lots.filter((l) => l.entame).length || undefined }) });
    this.backend.commit(ops);
    return qte;
  },

  // Lot entamé terminé
  terminerLot(lotId) {
    const l = this.lots.get(lotId); if (!l) return;
    this.backend.commit([{ type: 'del', col: 'lots', id: lotId },
      { type: 'set', col: 'mouvements', id: uid(), data: { type: 'sortie', denreeId: l.denreeId, qte: l.qte, unite: l.unite, date: new Date().toISOString(), entame: true } }]);
  },

  // Correction : on fixe le total restant de la denrée (hors lots entamés)
  corriger(denreeId, nouveauTotal) {
    const lots = this.lotsDe(denreeId).filter((l) => l.qte > 1e-6 && !l.entame);
    const actuel = lots.reduce((s, l) => s + l.qte, 0);
    const diff = round(nouveauTotal - actuel);
    if (Math.abs(diff) < 1e-6) return;
    if (diff < 0) return this.sortie(denreeId, -diff, 'correction');
    const d = this.denrees.get(denreeId);
    const ops = [];
    const cible = lots.sort((a, b) => (b.dateEntree || '').localeCompare(a.dateEntree || ''))[0];
    if (cible) {
      const { id, ...data } = cible;
      const q = round(data.qte + diff);
      ops.push({ type: 'set', col: 'lots', id, data: { ...data, qte: q, qteInit: Math.max(data.qteInit, q) } });
    } else {
      const unite = this.uniteDe(d);
      ops.push({ type: 'set', col: 'lots', id: uid(), data: clean({ denreeId, lieu: d.lieu || defaultsFor(d.cat2).lieu, unite,
        contenance: d.mode === 'unite' ? 1 : (d.contenanceDefaut || diff), qteInit: diff, qte: diff,
        poidsUnitaire: d.mode === 'unite' ? d.poidsUnitaire : undefined, dateEntree: new Date().toISOString() }) });
    }
    ops.push({ type: 'set', col: 'mouvements', id: uid(), data: { type: 'correction', denreeId, qte: diff, unite: this.uniteDe(d), date: new Date().toISOString() } });
    this.backend.commit(ops);
  },

  // Annulation d'une sortie : on remet les lots tels qu'ils étaient
  restaurer(snapshot, denreeId, qte) {
    const ops = snapshot.map(({ id, ...data }) => ({ type: 'set', col: 'lots', id, data }));
    const d = this.denrees.get(denreeId);
    ops.push({ type: 'set', col: 'mouvements', id: uid(), data: { type: 'correction', denreeId, qte, unite: this.uniteDe(d), date: new Date().toISOString() } });
    this.backend.commit(ops);
  },

  setLot(id, data, { etatManuel } = {}) {
    const l = suivreLot(this.lots.get(id), data);
    if (etatManuel) { if (data.ouvertLe) l.ouvertLe = data.ouvertLe; else delete l.ouvertLe; }
    this.backend.commit([{ type: 'set', col: 'lots', id, data: clean(l) }]);
  },
  // Ouvrir / refermer un lot à la main (état utilisé pour la date automatique)
  ouvrirLot(id, ouvert) {
    const l = this.lots.get(id); if (!l) return;
    const data = { ...l };
    if (ouvert) data.ouvertLe ||= new Date().toISOString(); else delete data.ouvertLe;
    this.backend.commit([{ type: 'set', col: 'lots', id, data }]);
  },
  dlcLot(l) { return dlcDe(l, this.denrees.get(l.denreeId)); },
  deleteLot(id) {
    const l = this.lots.get(id);
    const ops = [{ type: 'del', col: 'lots', id }];
    if (l) ops.push({ type: 'set', col: 'mouvements', id: uid(), data: { type: 'correction', denreeId: l.denreeId, qte: -l.qte, unite: l.unite, date: new Date().toISOString() } });
    this.backend.commit(ops);
  },

  // Suppression groupée depuis l'historique, avec ou sans retrait du stock restant
  supprimerEntrees(ids, avecStock) {
    const set = new Set(ids);
    const ops = ids.map((id) => ({ type: 'del', col: 'entrees', id }));
    if (avecStock) for (const [lid, l] of this.lots) if (set.has(l.entreeId)) ops.push({ type: 'del', col: 'lots', id: lid });
    this.backend.commit(ops);
  },

  // Déplace tous les lots d'une denrée vers un autre lieu
  deplacer(denreeId, lieu) {
    const ops = [];
    for (const [id, l] of this.lots) if (l.denreeId === denreeId && l.lieu !== lieu) ops.push({ type: 'set', col: 'lots', id, data: suivreLot(l, { ...l, lieu }) });
    if (ops.length) this.backend.commit(ops);
    return ops.length;
  },

  // Annule une entrée : supprime l'entrée et ce qu'il reste de ses lots
  annulerEntree(id) {
    const ops = [{ type: 'del', col: 'entrees', id }];
    for (const [lid, l] of this.lots) if (l.entreeId === id) ops.push({ type: 'del', col: 'lots', id: lid });
    this.backend.commit(ops);
  },

  // ----- Seuils et manquants -----
  // Seuil exprimé en contenants (mode « au contenant ») ou en unités
  refContenance(id) {
    const d = this.denrees.get(id);
    if (!d || d.mode === 'unite') return 1;
    const lots = this.lotsDe(id).sort((a, b) => (b.dateEntree || '').localeCompare(a.dateEntree || ''));
    if (lots[0]) return lots[0].contenance;
    for (const e of this.entreesTriees()) { const l = e.lignes.find((x) => x.denreeId === id); if (l?.contenance) return l.contenance; }
    return d.contenanceDefaut || 500;
  },
  manquants() {
    const out = [];
    for (const [id, d] of this.denrees) {
      if (!(d.seuil > 0)) continue;
      const lots = this.lotsDe(id);
      const ref = this.refContenance(id);
      const total = lots.filter((l) => !l.entame).reduce((s, l) => s + l.qte, 0);
      const enStock = total / ref + lots.filter((l) => l.entame).length * 0.5; // en contenants ou unités (entamé = ½)
      if (enStock < d.seuil - 1e-6) out.push({ id, denree: d, enStock, manque: Math.ceil(d.seuil - enStock - 1e-6), ref });
    }
    return out.sort((a, b) => a.enStock / a.denree.seuil - b.enStock / b.denree.seuil);
  },

  // ----- DLC -----
  alertesDlc(jours = 3) {
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const out = [];
    for (const [id, l] of this.lots) {
      if (l.qte <= 1e-6) continue;
      const x = this.dlcLot(l);
      if (!x) continue;
      const j = Math.round((new Date(x.date + 'T00:00:00') - t) / 86400000);
      if (j <= jours) out.push({ id, ...l, dlc: x.date, dlcInfo: x, jours: j });
    }
    return out.sort((a, b) => a.jours - b.jours);
  },

  // ----- Sauvegarde -----
  // Données restées en mode local sur ce téléphone (avant la connexion Firebase)
  donneesLocales() {
    const o = { app: 'reflex', version: 1 };
    let n = 0;
    for (const col of COLS) {
      try { o[col] = JSON.parse(localStorage.getItem('reflex.' + col) || '{}'); } catch { o[col] = {}; }
      n += Object.keys(o[col]).length;
    }
    return n ? { donnees: o, nbDenrees: Object.keys(o.denrees).length, nbEntrees: Object.keys(o.entrees).length } : null;
  },
  oublierLocal() { for (const col of [...COLS, 'mouvements']) localStorage.removeItem('reflex.' + col); },

  exporter() {
    const o = { app: 'reflex', version: 1, date: new Date().toISOString() };
    for (const col of COLS) o[col] = Object.fromEntries(this[col]);
    return o;
  },
  importer(o) {
    const ops = [];
    for (const col of COLS) for (const [id, data] of Object.entries(o[col] || {})) ops.push({ type: 'set', col, id, data });
    this.backend.commit(ops);
    return ops.length;
  },
};

const round = (x) => Math.round(x * 1000) / 1000;

function partiel(l) {
  if (l.unite === 'u') return l.qte < l.qteInit - 1e-6;
  return (l.qte % l.contenance) > 1e-6;
}

function ordreConso(a, b, d) {
  const pa = partiel(a) ? 0 : 1, pb = partiel(b) ? 0 : 1;
  if (pa !== pb) return pa - pb;
  const da = dlcDe(a, d)?.date, db = dlcDe(b, d)?.date;
  if (da && db && da !== db) return da.localeCompare(db);
  if (da && !db) return -1;
  if (!da && db) return 1;
  return (a.dateEntree || '').localeCompare(b.dateEntree || '');
}

export function agreger(d, tous) {
  const unite = d.mode === 'unite' ? 'u' : (d.unite || 'g');
  const entames = tous.filter((l) => l.entame).length;
  const lots = tous.filter((l) => !l.entame);
  const total = round(lots.reduce((s, l) => s + l.qte, 0));
  let nbContenants = 0, jauge = 0;
  if (unite === 'u') {
    const init = lots.reduce((s, l) => s + l.qteInit, 0);
    nbContenants = total;
    jauge = init ? total / init : 0;
  } else {
    let minFrac = null;
    for (const l of lots) {
      nbContenants += Math.ceil(l.qte / l.contenance - 1e-6);
      const r = l.qte % l.contenance;
      if (r > 1e-6) { const f = r / l.contenance; minFrac = minFrac === null ? f : Math.min(minFrac, f); }
    }
    jauge = minFrac ?? (total > 0 ? 1 : 0);
  }
  const contenances = [...new Set(lots.map((l) => l.contenance))];
  const dlcTous = tous.map((l) => dlcDe(l, d)).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date));
  if (!lots.length && entames) jauge = 0.5;
  return { unite, total, nbContenants: nbContenants + (unite === 'u' ? 0 : entames), entames, jauge: Math.max(0, Math.min(1, jauge)), dlcMin: dlcTous[0]?.date || null, dlcType: dlcTous[0]?.type || null, contenance: contenances.length === 1 ? contenances[0] : null };
}

// Conversion d'un lot vers une autre unité. Unité → poids : un contenant du poids du lot ; poids → unités : selon le poids unitaire.
export function convertirLot(l, vers, pu) {
  if (l.unite === vers) return { ...l };
  const n = { ...l, unite: vers };
  if (l.unite !== 'u' && vers !== 'u') return n; // g ↔ ml : même nombre
  if (l.unite === 'u') {
    const p = l.poidsUnitaire || pu || 100;
    n.qteInit = Math.round(l.qteInit * p); n.qte = Math.round(l.qte * p); n.contenance = n.qteInit || Math.round(p);
    delete n.poidsUnitaire; delete n.poidsPese;
    return n;
  }
  const p = pu || 100;
  n.contenance = 1; n.poidsUnitaire = p;
  n.qteInit = Math.max(1, Math.round(l.qteInit / p)); n.qte = Math.max(0.5, Math.round((l.qte / p) * 2) / 2);
  delete n.ouvertLe;
  return n;
}
