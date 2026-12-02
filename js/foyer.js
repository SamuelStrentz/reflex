// Foyer partagé : un stock commun pour plusieurs comptes Google
// Firestore : reflex_users/{uid} → { foyer } ; reflex_foyers/{code} → { membres, noms } + sous-collections du stock
import { norm } from './categories.js';

export const COLLECTIONS = ['denrees', 'lots', 'entrees', 'eans', 'courses', 'libelles', 'mouvements', 'abreviations', 'marques'];
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function genCode() {
  const r = crypto.getRandomValues(new Uint8Array(10));
  const s = [...r].map((x) => ALPHA[x % ALPHA.length]).join('');
  return s.slice(0, 5) + '-' + s.slice(5);
}
export const normCode = (c) => (c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^(.{5})(.{5})$/, '$1-$2');

// Lit toutes les collections d'un chemin depuis le serveur
export async function lireTout(fs, db, base) {
  const o = {};
  let n = 0;
  for (const col of COLLECTIONS) {
    const snap = await fs.getDocsFromServer(fs.collection(db, ...base, col));
    o[col] = {};
    snap.forEach((d) => { o[col][d.id] = d.data(); n++; });
  }
  return { donnees: o, n };
}

export async function ecrireTout(fs, db, base, o) {
  const ops = [];
  for (const col of COLLECTIONS) for (const [id, data] of Object.entries(o[col] || {})) ops.push([col, id, data]);
  for (let i = 0; i < ops.length; i += 400) {
    const b = fs.writeBatch(db);
    for (const [col, id, data] of ops.slice(i, i + 400)) b.set(fs.doc(db, ...base, col, id), data);
    await b.commit();
  }
  return ops.length;
}

// Fusion : les denrées de même nom sont regroupées, les références sont réécrites
export function fusionner(src, denreesCible) {
  const parNom = new Map(Object.entries(denreesCible).map(([id, d]) => [norm(d.nom), id]));
  const remap = {};
  const out = JSON.parse(JSON.stringify(src));
  for (const [id, d] of Object.entries(src.denrees || {})) {
    const cible = parNom.get(norm(d.nom));
    if (cible && cible !== id) { remap[id] = cible; delete out.denrees[id]; }
  }
  const r = (id) => remap[id] || id;
  for (const col of ['lots', 'eans', 'libelles', 'courses', 'mouvements']) for (const x of Object.values(out[col] || {})) if (x.denreeId) x.denreeId = r(x.denreeId);
  for (const m of Object.values(out.marques || {})) if (m.denrees) m.denrees = Object.fromEntries(Object.entries(m.denrees).map(([id, n]) => [r(id), n]));
  for (const e of Object.values(out.entrees || {})) for (const l of e.lignes || []) if (l.denreeId) l.denreeId = r(l.denreeId);
  return { donnees: out, regroupees: Object.keys(remap).length };
}

// Trouve (ou crée) le foyer de l'utilisateur. À la création, reprend les données de l'ancienne version (reflex/{uid}).
export async function resoudreFoyer(fs, db, user) {
  const cle = 'reflex.foyer.' + user.uid;
  const uref = fs.doc(db, 'reflex_users', user.uid);
  let snap;
  try { snap = await fs.getDoc(uref); } catch (e) {
    const cache = localStorage.getItem(cle);
    if (cache) return { foyer: cache };
    throw e;
  }
  if (snap.exists() && snap.data().foyer) {
    localStorage.setItem(cle, snap.data().foyer);
    return { foyer: snap.data().foyer };
  }
  const foyer = genCode();
  await fs.setDoc(fs.doc(db, 'reflex_foyers', foyer), { membres: [user.uid], noms: { [user.uid]: user.email || user.displayName || '' }, creeLe: new Date().toISOString() });
  let reprises = 0;
  try {
    const ancien = await lireTout(fs, db, ['reflex', user.uid]);
    if (ancien.n) reprises = await ecrireTout(fs, db, ['reflex_foyers', foyer], ancien.donnees);
  } catch (e) { console.warn('Reprise ancienne version', e); }
  await fs.setDoc(uref, { foyer });
  localStorage.setItem(cle, foyer);
  return { foyer, cree: true, reprises };
}

// Rejoint le foyer d'un autre membre, en y fusionnant éventuellement le stock actuel
export async function rejoindreFoyer(fs, db, user, code, foyerActuel, fusion) {
  code = normCode(code);
  if (code === foyerActuel) throw new Error('C\'est déjà ton foyer');
  const fref = fs.doc(db, 'reflex_foyers', code);
  const f = await fs.getDoc(fref).catch(() => null);
  if (!f || !f.exists()) throw new Error('Code de foyer introuvable');
  let a = null;
  if (fusion) a = await lireTout(fs, db, ['reflex_foyers', foyerActuel]);
  await fs.updateDoc(fref, { membres: fs.arrayUnion(user.uid), ['noms.' + user.uid]: user.email || user.displayName || '' });
  let bilan = { copies: 0, regroupees: 0 };
  if (a?.n) {
    const cible = await fs.getDocsFromServer(fs.collection(db, 'reflex_foyers', code, 'denrees'));
    const dc = {}; cible.forEach((d) => { dc[d.id] = d.data(); });
    const { donnees, regroupees } = fusionner(a.donnees, dc);
    bilan = { copies: await ecrireTout(fs, db, ['reflex_foyers', code], donnees), regroupees };
  }
  await fs.setDoc(fs.doc(db, 'reflex_users', user.uid), { foyer: code });
  localStorage.setItem('reflex.foyer.' + user.uid, code);
  return bilan;
}
