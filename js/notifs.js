// Notifications d'entrée de stock entre les membres du foyer (Web Push via le relais Cloudflare, gratuit)
// Configuration partagée dans le document du foyer : notifs = { relais, vapidPublic }
// Abonnements : reflex_foyers/{foyer}/abonnements/{id} = { uid, endpoint, keys, appareil, maj }

const CLE_LOCALE = 'reflex.abonnement';
const deb64u = (s) => {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

export const pushPossible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const estInstallee = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
export const estIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
export const abonnementLocal = () => localStorage.getItem(CLE_LOCALE);

async function idAbonnement(endpoint) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)));
  return [...h.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function nomAppareil() {
  const ua = navigator.userAgent;
  const m = ua.match(/Android[^;)]*;\s*([^;)]+?)(?:\sBuild|\))/);
  if (m) return m[1].trim();
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  if (/Windows/.test(ua)) return 'PC Windows';
  if (/Mac/.test(ua)) return 'Mac';
  return 'Appareil';
}

export async function etatAbonnement() {
  if (!pushPossible()) return 'impossible';
  if (Notification.permission === 'denied') return 'refuse';
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  return sub && abonnementLocal() ? 'actif' : 'inactif';
}

// Active les notifications sur ce téléphone
export async function activer({ fs, db, foyer, user, config }) {
  if (!pushPossible()) throw new Error('Ce navigateur ne gère pas les notifications');
  if (estIOS() && !estInstallee()) throw new Error('Sur iPhone, installe d\'abord Reflex sur l\'écran d\'accueil (Partager → Sur l\'écran d\'accueil)');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Autorisation refusée dans le navigateur');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  // clé du relais changée : on se réabonne
  if (sub && sub.options?.applicationServerKey) {
    const actuelle = new Uint8Array(sub.options.applicationServerKey);
    const voulue = deb64u(config.vapidPublic);
    if (actuelle.length !== voulue.length || actuelle.some((b, i) => b !== voulue[i])) { await sub.unsubscribe(); sub = null; }
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deb64u(config.vapidPublic) });
  const j = sub.toJSON();
  const id = await idAbonnement(j.endpoint);
  await fs.setDoc(fs.doc(db, 'reflex_foyers', foyer, 'abonnements', id), {
    uid: user.uid, nom: (user.displayName || user.email || '').split(' ')[0], endpoint: j.endpoint, keys: j.keys, appareil: nomAppareil(), maj: new Date().toISOString(),
  });
  localStorage.setItem(CLE_LOCALE, id);
  return id;
}

export async function desactiver({ fs, db, foyer }) {
  const id = abonnementLocal();
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    await sub?.unsubscribe();
  } catch { /* rien */ }
  if (id) await fs.deleteDoc(fs.doc(db, 'reflex_foyers', foyer, 'abonnements', id)).catch(() => {});
  localStorage.removeItem(CLE_LOCALE);
}

// Rafraîchit l'abonnement de ce téléphone (l'adresse d'envoi peut changer avec le temps)
export async function rafraichir(ctx) {
  if (!abonnementLocal() || !pushPossible() || Notification.permission !== 'granted') return;
  try { await activer(ctx); } catch (e) { console.warn('Notifications', e); }
}

export async function listerAbonnements({ fs, db, foyer }) {
  const snap = await fs.getDocs(fs.collection(db, 'reflex_foyers', foyer, 'abonnements'));
  const out = [];
  snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
  return out;
}

// Envoie une notification aux autres téléphones du foyer (ou à celui-ci pour un test)
export async function envoyer({ fs, db, foyer, user, config }, { titre, corps, versMoi = false }) {
  const tous = await listerAbonnements({ fs, db, foyer });
  const moi = abonnementLocal();
  const cibles = tous.filter((a) => (versMoi ? a.id === moi : a.id !== moi)).map(({ id, endpoint, keys }) => ({ id, endpoint, keys }));
  if (!cibles.length) return { envoyes: 0, aucun: true };
  const token = await user.getIdToken();
  const r = await fetch(config.relais.replace(/\/$/, '') + '/envoyer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, titre, corps, url: location.origin + location.pathname + '#historique', abonnements: cibles }),
  });
  const res = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(res.erreur || 'relais injoignable (' + r.status + ')');
  // abonnements périmés (application désinstallée…) : on les retire
  for (const id of res.expires || []) fs.deleteDoc(fs.doc(db, 'reflex_foyers', foyer, 'abonnements', id)).catch(() => {});
  return res;
}

export async function testerRelais(url) {
  const r = await fetch(url.replace(/\/$/, '') + '/');
  const j = await r.json();
  if (!j.service) throw new Error('Ce n\'est pas un relais Reflex');
  return j;
}
