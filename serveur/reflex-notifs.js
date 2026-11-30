// Relais de notifications Reflex — Cloudflare Worker (offre gratuite)
// Reçoit une demande de l'appli (avec le jeton Firebase de l'expéditeur) et envoie une notification Web Push
// aux téléphones abonnés du foyer. Aucune dépendance : chiffrement RFC 8291 et signature VAPID (RFC 8292) en WebCrypto.
//
// Variables à définir dans Cloudflare (Settings → Variables and Secrets) :
//   FIREBASE_PROJECT_ID  ex. ostel-4172c
//   ALLOWED_ORIGIN       ex. https://mon-pseudo.github.io
//   VAPID_PUBLIC         clé publique (base64url)   } générées par GET /cles
//   VAPID_PRIVATE        clé privée (base64url)     } (secret)
//   CONTACT              ex. mailto:moi@exemple.fr

const enc = new TextEncoder();

// ---------- base64url ----------
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deb64u = (s) => {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};
const concat = (...arrs) => {
  const out = new Uint8Array(arrs.reduce((n, a) => n + a.length, 0));
  let o = 0;
  for (const a of arrs) { out.set(a, o); o += a.length; }
  return out;
};

// ---------- HKDF (HMAC-SHA-256) ----------
async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}
async function hkdf(salt, ikm, info, len) {
  const prk = await hmac(salt, ikm);
  return (await hmac(prk, concat(info, new Uint8Array([1])))).slice(0, len);
}

// ---------- Chiffrement du message (RFC 8291, aes128gcm) ----------
export async function chiffrer(payload, p256dh, auth) {
  const uaPublic = deb64u(p256dh);
  const authSecret = deb64u(auth);
  const eph = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(authSecret, ecdh, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const clair = concat(enc.encode(payload), new Uint8Array([2]));
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, clair));
  const rs = new Uint8Array([0, 0, 0x10, 0]); // taille d'enregistrement 4096
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, chiffre);
}

// ---------- Signature VAPID (JWT ES256) ----------
async function cleVapid(env) {
  const pub = deb64u(env.VAPID_PUBLIC);
  return crypto.subtle.importKey('jwk', {
    kty: 'EC', crv: 'P-256', d: env.VAPID_PRIVATE, x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), ext: true,
  }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
}
export async function enteteVapid(endpoint, env) {
  const aud = new URL(endpoint).origin;
  const h = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const p = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.CONTACT || 'mailto:reflex@example.com' })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await cleVapid(env), enc.encode(`${h}.${p}`));
  return `vapid t=${h}.${p}.${b64u(sig)}, k=${env.VAPID_PUBLIC}`;
}

export async function envoyerPush(abo, payload, env) {
  const corps = await chiffrer(payload, abo.keys.p256dh, abo.keys.auth);
  return fetch(abo.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await enteteVapid(abo.endpoint, env),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '86400',
      Urgency: 'normal',
    },
    body: corps,
  });
}

// ---------- Vérification du jeton Firebase de l'expéditeur ----------
const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let jwksCache = null, jwksExp = 0;
async function clesGoogle(fetchFn) {
  if (jwksCache && Date.now() < jwksExp) return jwksCache;
  const r = await fetchFn(JWKS_URL);
  jwksCache = (await r.json()).keys;
  jwksExp = Date.now() + 3600 * 1000;
  return jwksCache;
}
export async function verifierJeton(token, projectId, fetchFn = fetch) {
  const [h, p, s] = (token || '').split('.');
  if (!s) throw new Error('jeton absent');
  const head = JSON.parse(new TextDecoder().decode(deb64u(h)));
  const pay = JSON.parse(new TextDecoder().decode(deb64u(p)));
  const jwk = (await clesGoogle(fetchFn)).find((k) => k.kid === head.kid);
  if (!jwk || head.alg !== 'RS256') throw new Error('clé inconnue');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, deb64u(s), enc.encode(`${h}.${p}`));
  const now = Math.floor(Date.now() / 1000);
  if (!ok) throw new Error('signature invalide');
  if (pay.aud !== projectId || pay.iss !== `https://securetoken.google.com/${projectId}`) throw new Error('projet invalide');
  if (pay.exp < now - 60 || !pay.sub) throw new Error('jeton expiré');
  return pay;
}
export const _resetJwks = () => { jwksCache = null; };

// ---------- Point d'entrée ----------
export default {
  async fetch(req, env) {
    const cors = {
      'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
      'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };
    const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });

    // Génère une paire de clés VAPID (à copier dans les variables, une seule fois)
    if (req.method === 'GET' && url.pathname === '/cles') {
      if (env.VAPID_PRIVATE) return json({ message: 'Clés déjà configurées.' });
      const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
      const jwk = await crypto.subtle.exportKey('jwk', k.privateKey);
      const pub = new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey));
      return json({ VAPID_PUBLIC: b64u(pub), VAPID_PRIVATE: jwk.d });
    }
    if (req.method === 'GET') return json({ ok: true, service: 'Reflex notifications', configure: !!(env.VAPID_PRIVATE && env.FIREBASE_PROJECT_ID) });

    if (req.method !== 'POST' || url.pathname !== '/envoyer') return json({ erreur: 'introuvable' }, 404);
    if (env.ALLOWED_ORIGIN && req.headers.get('Origin') !== env.ALLOWED_ORIGIN) return json({ erreur: 'origine refusée' }, 403);
    let corps;
    try { corps = await req.json(); } catch { return json({ erreur: 'requête invalide' }, 400); }
    try { await verifierJeton(corps.token, env.FIREBASE_PROJECT_ID); } catch (e) { return json({ erreur: 'non autorisé : ' + e.message }, 401); }

    const payload = JSON.stringify({ titre: String(corps.titre || 'Reflex').slice(0, 120), corps: String(corps.corps || '').slice(0, 400), url: corps.url || '/' });
    const abos = (corps.abonnements || []).slice(0, 20);
    const expires = [], erreurs = [];
    await Promise.all(abos.map(async (a) => {
      try {
        const r = await envoyerPush(a, payload, env);
        if (r.status === 404 || r.status === 410) expires.push(a.id);
        else if (!r.ok) erreurs.push(`${a.id}: ${r.status}`);
      } catch (e) { erreurs.push(`${a.id}: ${e.message}`); }
    }));
    return json({ envoyes: abos.length - expires.length - erreurs.length, expires, erreurs });
  },
};
