import { store, agreger } from './store.js';
import { CATEGORIES, LIEUX, cat1, cat2, lieu, defaultsFor, emojiFor, poidsUnitaireFor, norm } from './categories.js';
import { $, $$, esc, fmtQte, fmtPrix, fmtDate, joursAvant, parseNum, num, vibrate } from './util.js';
import { lookupOFF } from './off.js';
import { loadCiqual, searchCiqual, ciqualByCode } from './ciqual.js';
import { scanner } from './scanner.js';
import { firebaseConfig } from './firebase-config.js';

const VERSION = '1.0.0';
const FIREBASE_SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';

const loadJSON = (k, def) => { try { return { ...def, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return def; } };
const prefs = loadJSON('reflex.prefs', { relance: true, express: false });
const savePrefs = () => localStorage.setItem('reflex.prefs', JSON.stringify(prefs));
let draft = loadJSON('reflex.draft', { lignes: [] });
const saveDraft = () => localStorage.setItem('reflex.draft', JSON.stringify(draft));

const ui = { tab: 'stock', sub: null, lieu: '', q: '', catQ: '', open: new Set() };
const pk = { path: [], q: '', pendingEan: null, pendingNom: null };
let fbUser = null, signOutFn = null;

// =====================================================================
// Rendu
// =====================================================================
let raf = 0;
function render() { cancelAnimationFrame(raf); raf = requestAnimationFrame(doRender); }
function doRender() {
  renderView();
  if (!$('#entree').hidden) renderPicker();
  sheets.forEach((s) => s.refresh?.());
}

let mounted = '';
function renderView() {
  const key = ui.sub || ui.tab;
  if (mounted !== key) {
    $('#view').innerHTML = VIEWS[key].shell();
    VIEWS[key].bind?.();
    mounted = key;
    window.scrollTo(0, 0);
  }
  VIEWS[key].update();
  $$('#tabs [data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === ui.tab));
}

const den = (lg) => (lg.denreeId ? store.denrees.get(lg.denreeId) : lg.nouvelleDenree) || { nom: '?', mode: 'poids' };
const emo = (d) => d.emoji || emojiFor(d.nom, d.cat2);
const chemin = (c2) => { const s = cat2(c2); return s ? `${s.parent.nom} › ${s.nom}` : 'Sans catégorie'; };

function syncPill() {
  if (!store.backend) return '';
  if (store.backend.mode === 'local') return '<span class="pill">Local</span>';
  if (!navigator.onLine) return '<span class="pill off">Hors ligne</span>';
  return '';
}

// =====================================================================
// Vues
// =====================================================================
const VIEWS = {
  // ---------- Stock ----------
  stock: {
    shell: () => `
      <header class="top"><div><h1>Reflex</h1><div class="sub" id="st-sub"></div></div><span id="sync"></span></header>
      <div class="search"><input id="st-q" type="search" placeholder="Chercher dans le stock…" autocomplete="off"></div>
      <div class="chips" id="st-lieux">${[['', 'Tout'], ...LIEUX.map((l) => [l.id, `${l.emoji} ${l.court}`])]
        .map(([id, t]) => `<button class="chip" data-lieu="${id}">${t}</button>`).join('')}</div>
      <div id="stock-list"></div>`,
    bind() {
      const q = $('#st-q'); q.value = ui.q;
      q.oninput = () => { ui.q = q.value; VIEWS.stock.update(); };
      $('#st-lieux').onclick = (e) => { const b = e.target.closest('[data-lieu]'); if (b) { ui.lieu = b.dataset.lieu; VIEWS.stock.update(); } };
      $('#stock-list').onclick = (e) => { const t = e.target.closest('[data-den]'); if (t) openStock(t.dataset.den); };
    },
    update() {
      $('#sync').innerHTML = syncPill();
      $$('#st-lieux .chip').forEach((c) => c.classList.toggle('on', c.dataset.lieu === ui.lieu));
      const all = store.stock(ui.lieu);
      const q = norm(ui.q);
      const items = q ? all.filter((s) => norm(s.denree.nom).includes(q)) : all;
      $('#st-sub').textContent = `${all.length} denrée${all.length > 1 ? 's' : ''} en stock`;
      if (!items.length) {
        $('#stock-list').innerHTML = all.length || q
          ? '<div class="empty">Rien ne correspond.</div>'
          : `<div class="empty"><b>${ui.lieu ? 'Rien ici pour le moment' : 'Le stock est vide'}</b>Appuie sur ＋ en bas pour rentrer tes courses : scan du code-barres ou choix par catégorie.</div>`;
        return;
      }
      const ordre = new Map(); CATEGORIES.forEach((c, i) => c.sous.forEach((s, j) => ordre.set(s.id, i * 100 + j)));
      items.sort((a, b) => (ordre.get(a.denree.cat2) ?? 9999) - (ordre.get(b.denree.cat2) ?? 9999) || a.denree.nom.localeCompare(b.denree.nom, 'fr'));
      let html = '';
      for (const c of [...CATEGORIES, { id: null, nom: 'Sans catégorie', emoji: '📦' }]) {
        const sub = items.filter((s) => (cat2(s.denree.cat2)?.parent.id ?? null) === c.id);
        if (!sub.length) continue;
        html += `<div class="section"><h3>${c.emoji} ${c.nom}</h3><div class="grid">${sub.map(tileStock).join('')}</div></div>`;
      }
      $('#stock-list').innerHTML = html;
    },
  },

  // ---------- Historique ----------
  historique: {
    shell: () => `<header class="top"><div><h1>Historique</h1><div class="sub" id="hi-sub"></div></div><span id="sync"></span></header><div id="hi-list"></div>`,
    bind() {
      $('#hi-list').onclick = async (e) => {
        const del = e.target.closest('[data-annuler]');
        if (del) {
          if (await askConfirm('Annuler cette entrée ? Ce qu\'il reste de ses articles sera retiré du stock.', 'Annuler l\'entrée', true)) store.annulerEntree(del.dataset.annuler);
          return;
        }
        const h = e.target.closest('[data-hist]');
        if (h) { const id = h.dataset.hist; ui.open.has(id) ? ui.open.delete(id) : ui.open.add(id); VIEWS.historique.update(); }
      };
    },
    update() {
      $('#sync').innerHTML = syncPill();
      const es = store.entreesTriees();
      $('#hi-sub').textContent = `${es.length} entrée${es.length > 1 ? 's' : ''} de stock`;
      if (!es.length) { $('#hi-list').innerHTML = '<div class="empty"><b>Aucune entrée</b>Chaque passage en caisse validé apparaîtra ici, avec les quantités et les prix.</div>'; return; }
      let html = '', mois = '';
      for (const e of es) {
        const m = fmtDate(e.date, { month: 'long', year: 'numeric' });
        if (m !== mois) {
          mois = m;
          const tot = es.filter((x) => fmtDate(x.date, { month: 'long', year: 'numeric' }) === m).reduce((s, x) => s + (x.total || 0), 0);
          html += `<div class="month"><span>${m}</span><span>${tot ? fmtPrix(tot) : ''}</span></div>`;
        }
        const open = ui.open.has(e.id);
        html += `<div class="hist ${open ? 'open' : ''}">
          <button data-hist="${e.id}"><div class="d"><b>${cap(fmtDate(e.date, { weekday: 'long', day: 'numeric', month: 'long' }))}</b>
          <small>${fmtDate(e.date, { hour: '2-digit', minute: '2-digit' })} · ${e.lignes.length} article${e.lignes.length > 1 ? 's' : ''}</small></div>
          <span class="tot">${e.total ? fmtPrix(e.total) : ''}</span><span class="chev">›</span></button>
          <div class="lines">${e.lignes.map((l) => `<div class="hl"><span class="e">${l.emoji || emojiFor(l.nom, l.cat2)}</span>
            <span class="t">${esc(store.denrees.get(l.denreeId)?.nom || l.nom)}<small>${qteLigne(l)} · ${lieu(l.lieu).court}${l.dlc ? ' · DLC ' + fmtDate(l.dlc) : ''}</small></span>
            <span>${l.prix ? fmtPrix(l.prix) : ''}</span></div>`).join('')}
            <div class="hl"><span class="t"></span><button class="link" data-annuler="${e.id}">Annuler cette entrée</button></div></div></div>`;
      }
      $('#hi-list').innerHTML = html;
    },
  },

  // ---------- Courses ----------
  courses: {
    shell: () => `<header class="top"><div><h1>Courses</h1><div class="sub">Liste partagée</div></div><span id="sync"></span></header>
      <form class="courses-add" id="co-form"><input id="co-in" placeholder="Ajouter un article…" autocomplete="off"><button class="btn primary">＋</button></form>
      <div id="co-list"></div>`,
    bind() {
      $('#co-form').onsubmit = (e) => { e.preventDefault(); const v = $('#co-in').value.trim(); if (v) { store.addCourse(v); $('#co-in').value = ''; } };
      $('#co-list').onclick = (e) => {
        const c = e.target.closest('[data-co]'); if (c) { store.toggleCourse(c.dataset.co); vibrate(15); }
        if (e.target.closest('#co-clear')) store.clearCourses();
      };
    },
    update() {
      $('#sync').innerHTML = syncPill();
      const cs = [...store.courses.entries()].map(([id, c]) => ({ id, ...c })).sort((a, b) => (a.fait - b.fait) || a.date.localeCompare(b.date));
      const faits = cs.filter((c) => c.fait).length;
      $('#co-list').innerHTML = (cs.length ? cs.map((c) => `<button class="ck ${c.fait ? 'done' : ''}" data-co="${c.id}"><span class="box">${c.fait ? '✓' : ''}</span>${esc(c.texte)}</button>`).join('')
        : '<div class="empty">La liste est vide.</div>')
        + (faits ? `<div style="padding:4px 16px"><button class="btn block" id="co-clear">Effacer les ${faits} article${faits > 1 ? 's' : ''} cochés</button></div>` : '')
        + '<div class="note">À venir (lot 2) : la liste des manquants calculée depuis vos seuils minimum, à ajouter ici d\'un appui.</div>';
    },
  },

  // ---------- Réglages ----------
  reglages: {
    shell: () => `<header class="top"><div><h1>Réglages</h1></div><span id="sync"></span></header><div id="re-body"></div>
      <input type="file" id="re-file" accept="application/json" hidden>`,
    bind() {
      $('#re-body').onclick = async (e) => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const a = b.dataset.act;
        if (a === 'catalogue') { ui.sub = 'catalogue'; ui.catQ = ''; render(); }
        if (a === 'relance' || a === 'express') { prefs[a] = !prefs[a]; savePrefs(); VIEWS.reglages.update(); }
        if (a === 'export') exporter();
        if (a === 'import') $('#re-file').click();
        if (a === 'logout' && await askConfirm('Se déconnecter de ce téléphone ?', 'Déconnexion')) signOutFn?.();
      };
      $('#re-file').onchange = async (e) => {
        const f = e.target.files[0]; if (!f) return;
        try {
          const o = JSON.parse(await f.text());
          if (o.app !== 'reflex') throw new Error('Fichier non reconnu');
          if (await askConfirm('Importer cette sauvegarde ? Les éléments existants avec le même identifiant seront remplacés.', 'Importer')) toast(`${store.importer(o)} éléments importés`);
        } catch (err) { toast('Import impossible : ' + err.message); }
        e.target.value = '';
      };
    },
    update() {
      $('#sync').innerHTML = syncPill();
      const fb = store.backend?.mode === 'firebase';
      const sw = (on) => `<span class="switch ${on ? 'on' : ''}"></span>`;
      $('#re-body').innerHTML = `
        <div class="set-title">Compte et synchronisation</div>
        <div class="set">${fb
          ? `<div><span>☁️</span><span class="t">Synchronisé<small>${esc(fbUser?.email || '')}</small></span></div><button data-act="logout"><span>🚪</span><span class="t">Se déconnecter</span></button>`
          : '<div><span>📱</span><span class="t">Mode local<small>Données sur ce téléphone uniquement. Renseigne js/firebase-config.js pour synchroniser vos deux téléphones.</small></span></div>'}</div>
        <div class="set-title">Catalogue</div>
        <div class="set"><button data-act="catalogue"><span>📚</span><span class="t">Denrées<small>${store.denrees.size} denrée${store.denrees.size > 1 ? 's' : ''} · ${store.eans.size} code${store.eans.size > 1 ? 's' : ''}-barres mémorisé${store.eans.size > 1 ? 's' : ''}</small></span><span>›</span></button></div>
        <div class="set-title">Saisie</div>
        <div class="set">
          <button data-act="relance"><span class="t">Scan en rafale<small>Relance le scanner après chaque article scanné</small></span>${sw(prefs.relance)}</button>
          <button data-act="express"><span class="t">Ajout express<small>Un produit déjà connu s'ajoute directement, sans fiche (prix et DLC modifiables dans le panier)</small></span>${sw(prefs.express)}</button>
        </div>
        <div class="set-title">Sauvegarde</div>
        <div class="set"><button data-act="export"><span>⬇️</span><span class="t">Exporter les données (JSON)</span></button><button data-act="import"><span>⬆️</span><span class="t">Importer une sauvegarde</span></button></div>
        <div class="set-title">À propos</div>
        <div class="set"><div><span class="t">Reflex ${VERSION} · lot 1<small>Produits : Open Food Facts (ODbL) · Denrées brutes : table Ciqual 2025 de l'Anses</small></span></div></div>`;
    },
  },

  // ---------- Catalogue ----------
  catalogue: {
    shell: () => `<header class="back"><button class="icon" id="ca-back">‹</button><h1>Catalogue</h1></header>
      <div class="search"><input id="ca-q" type="search" placeholder="Chercher une denrée…" autocomplete="off"></div>
      <div style="padding:4px 16px 8px"><button class="btn block" id="ca-new">＋ Nouvelle denrée</button></div>
      <div id="ca-list" style="padding:0 16px"></div>`,
    bind() {
      $('#ca-back').onclick = () => { ui.sub = null; render(); };
      const q = $('#ca-q'); q.value = ui.catQ;
      q.oninput = () => { ui.catQ = q.value; VIEWS.catalogue.update(); };
      $('#ca-new').onclick = () => editDenree(null);
      $('#ca-list').onclick = (e) => { const t = e.target.closest('[data-den]'); if (t) editDenree(t.dataset.den); };
    },
    update() {
      const q = norm(ui.catQ);
      const ds = [...store.denrees.entries()].map(([id, d]) => ({ id, ...d })).filter((d) => !q || norm(d.nom).includes(q)).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
      if (!ds.length) { $('#ca-list').innerHTML = '<div class="empty">Aucune denrée. Elles se créent toutes seules à la première entrée de stock.</div>'; return; }
      let html = '';
      for (const c of [...CATEGORIES, { id: null, nom: 'Sans catégorie' }]) {
        const sub = ds.filter((d) => (cat2(d.cat2)?.parent.id ?? null) === c.id);
        if (!sub.length) continue;
        html += `<div class="group-title">${c.nom}</div><div class="list">${sub.map((d) => {
          const lots = store.lotsDe(d.id).filter((l) => l.qte > 0);
          const tot = lots.length ? fmtQte(agreger(d, lots).total, store.uniteDe(d)) : '—';
          return `<button class="item" data-den="${d.id}"><span class="e">${emo(d)}</span><span class="t"><b>${esc(d.nom)}</b><small>${cat2(d.cat2)?.nom || ''} · ${d.mode === 'unite' ? `à l'unité (${d.poidsUnitaire || '?'} g)` : 'au contenant'}</small></span><span class="r">${tot}</span></button>`;
        }).join('')}</div>`;
      }
      $('#ca-list').innerHTML = html;
    },
  },
};

function tileStock(s) {
  const d = s.denree;
  const pct = Math.round(s.jauge * 100);
  const badge = s.unite !== 'u' && s.nbContenants > 1 ? `×${s.nbContenants}` : '';
  const j = joursAvant(s.dlcMin);
  const dlc = j !== null && j <= 3 ? `<span class="dlc">${j < 0 ? 'Périmé' : j === 0 ? 'DLC aujourd\'hui' : `DLC J-${j}`}</span>` : '';
  return `<button class="tile" data-den="${s.id}"><div class="jar"><div class="fill ${s.jauge < 0.25 ? 'low' : ''}" style="height:${pct}%"></div>
    <span class="emo">${emo(d)}</span>${badge ? `<span class="badge">${badge}</span>` : ''}</div>
    <div class="nm">${esc(d.nom)}</div><div class="qt">${fmtQte(s.total, s.unite)}</div>${dlc}</button>`;
}

function qteLigne(l) {
  if (l.mode === 'unite') return `${num(l.nb, 1)} u${l.poids ? ` · ${l.poidsPese ? '' : '≈ '}${fmtQte(l.poids, 'g')}` : ''}`;
  return `${l.nb} × ${fmtQte(l.contenance, l.unite)}`;
}

// =====================================================================
// Feuilles, confirmations, toasts, bouton retour Android
// =====================================================================
const sheets = [];
let skipPop = 0;
const pushLayer = () => history.pushState({ reflex: Date.now() }, '');
const popLayerUI = () => { skipPop++; history.back(); };
window.addEventListener('popstate', () => {
  if (skipPop) { skipPop--; return; }
  if (!$('#scan').hidden) { scanPopped = true; $('#scan-close').click(); return; }
  if (sheets.length) { sheets.at(-1).close(true); return; }
  if (!$('#entree').hidden) closeEntree(true);
});

function openSheet(build) {
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  const el = document.createElement('div');
  el.className = 'sheet';
  bg.appendChild(el);
  $('#sheets').appendChild(bg);
  const s = {
    el, refresh: null, onClose: null,
    close(fromPop) {
      if (!bg.isConnected) return;
      bg.remove(); sheets.splice(sheets.indexOf(s), 1);
      if (!fromPop) popLayerUI();
      s.onClose?.();
    },
  };
  bg.addEventListener('click', (e) => { if (e.target === bg) s.close(); });
  sheets.push(s);
  pushLayer();
  build(s);
  return s;
}

function askConfirm(texte, ok = 'Confirmer', danger = false) {
  return new Promise((resolve) => {
    let res = false;
    const s = openSheet((s) => {
      s.el.innerHTML = `<p style="font-size:16px;line-height:1.45;margin:4px 2px 16px">${esc(texte)}</p>
        <div class="actions"><button class="btn" data-n>Retour</button><button class="btn ${danger ? 'danger' : 'primary'}" data-y>${esc(ok)}</button></div>`;
      s.el.querySelector('[data-n]').onclick = () => s.close();
      s.el.querySelector('[data-y]').onclick = () => { res = true; s.close(); };
    });
    s.onClose = () => resolve(res);
  });
}

let toastT = 0;
function toast(msg, action, fn, ms = 3500) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
  t.hidden = false;
  if (action) t.querySelector('button').onclick = () => { t.hidden = true; fn(); };
  clearTimeout(toastT);
  toastT = setTimeout(() => { t.hidden = true; }, ms);
}
window.addEventListener('reflex-error', (e) => toast('Erreur de synchro : ' + e.detail));

// =====================================================================
// Fiche stock d'une denrée : sorties, correction, lots
// =====================================================================
function openStock(id) {
  openSheet((s) => {
    const draw = () => {
      const d = store.denrees.get(id);
      if (!d) return s.close();
      const lots = store.lotsDe(id).filter((l) => l.qte > 1e-6).sort((a, b) => (a.dlc || '9').localeCompare(b.dlc || '9') || (a.dateEntree || '').localeCompare(b.dateEntree || ''));
      const a = agreger(d, lots);
      const u = a.unite;
      const base = a.contenance || lots[0]?.contenance || d.contenanceDefaut || 500;
      const chips = u === 'u'
        ? [[1, '−1'], [2, '−2'], [0.5, '−½'], [3, '−3']]
        : [[50, '−50 ' + u], [100, '−100 ' + u], [250, '−250 ' + u], [base / 2, `−½ (${fmtQte(base / 2, u)})`], [base, `−1 entier (${fmtQte(base, u)})`]];
      const vus = new Set();
      const chipsU = chips.reverse().filter(([q]) => q > 0 && q <= a.total + 1e-6 && !vus.has(q) && vus.add(q)).reverse();
      s.el.innerHTML = `
        <div class="sheet-head"><span class="e">${emo(d)}</span><div><h2>${esc(d.nom)}</h2><small>${chemin(d.cat2)}</small></div><button class="icon" data-edit title="Modifier la denrée">✎</button></div>
        <div class="card"><div class="big-total">${fmtQte(a.total, u)}</div>
          <small style="color:var(--mute)">${a.total ? (u === 'u' ? `${lots.length} lot${lots.length > 1 ? 's' : ''}` : `${a.nbContenants} contenant${a.nbContenants > 1 ? 's' : ''}${a.jauge < 1 ? ` · entamé à ${Math.round(a.jauge * 100)} %` : ''}`) : 'Épuisé'}</small></div>
        ${a.total ? `<div class="card"><h4>Retirer du stock</h4>
          <div class="wrap">${chipsU.map(([q, t]) => `<button class="chip" data-out="${q}">${t}</button>`).join('')}</div>
          <div class="row" style="margin-top:10px"><div class="unit-in grow"><input id="out-q" inputmode="decimal" placeholder="Quantité"><span style="align-self:center;color:var(--mute)">${u}</span></div><button class="btn primary" data-out-custom>Retirer</button></div>
          <button class="link" data-out="${a.total}" style="margin-top:10px">Tout est fini</button></div>
        <div class="card"><h4>Lots</h4>${lots.map((l) => {
          const pct = Math.round((u === 'u' ? l.qte / l.qteInit : ((l.qte % l.contenance) || l.contenance) / l.contenance) * 100);
          const j = joursAvant(l.dlc);
          const dlc = l.dlc ? ` · DLC ${fmtDate(l.dlc)}${j !== null && j <= 3 ? ` <b style="color:var(--bad)">(${j < 0 ? 'périmé' : 'J-' + j})</b>` : ''}` : '';
          const desc = u === 'u' ? `${fmtQte(l.qte, 'u')} sur ${num(l.qteInit, 1)}` : `${fmtQte(l.qte, u)} · ${Math.ceil(l.qte / l.contenance - 1e-6)} × ${fmtQte(l.contenance, u)}`;
          return `<button class="lot" data-lot="${l.id}"><span class="mini-jar"><i style="height:${pct}%"></i></span><span class="t">${desc}<small>${lieu(l.lieu).emoji} ${lieu(l.lieu).court}${dlc} · entré le ${fmtDate(l.dateEntree)}${l.prix ? ' · ' + fmtPrix(l.prix) : ''}</small></span><span>›</span></button>`;
        }).join('')}</div>` : ''}
        <div class="actions"><button class="btn" data-fix>Corriger le stock</button><button class="btn" data-close>Fermer</button></div>`;
      s.el.querySelector('[data-close]').onclick = () => s.close();
      s.el.querySelector('[data-edit]').onclick = () => editDenree(id);
      s.el.querySelector('[data-fix]').onclick = () => corrigerSheet(id);
      s.el.querySelectorAll('[data-out]').forEach((b) => { b.onclick = () => doSortie(id, parseFloat(b.dataset.out)); });
      const cust = s.el.querySelector('[data-out-custom]');
      if (cust) cust.onclick = () => { const q = parseNum($('#out-q').value); if (q > 0) doSortie(id, q); };
      s.el.querySelectorAll('[data-lot]').forEach((b) => { b.onclick = () => editLot(b.dataset.lot); });
    };
    s.refresh = () => { const a = document.activeElement; if (!(s.el.contains(a) && a.tagName === 'INPUT')) draw(); };
    draw();
  });
}

function doSortie(id, q) {
  const d = store.denrees.get(id);
  const snap = store.lotsDe(id).filter((l) => l.qte > 1e-6);
  const pris = store.sortie(id, q);
  if (!pris) return;
  vibrate(20);
  toast(`−${fmtQte(pris, store.uniteDe(d))} · ${d.nom}`, 'Annuler', () => store.restaurer(snap, id, pris));
}

function corrigerSheet(id) {
  const d = store.denrees.get(id);
  const u = store.uniteDe(d);
  const tot = agreger(d, store.lotsDe(id).filter((l) => l.qte > 0)).total;
  openSheet((s) => {
    s.el.innerHTML = `<div class="sheet-head"><span class="e">${emo(d)}</span><div><h2>Corriger le stock</h2><small>${esc(d.nom)}</small></div></div>
      <div class="card"><label class="field"><span>Quantité réellement restante (${u === 'u' ? 'unités' : u})</span><input id="fx-q" inputmode="decimal" value="${num(tot, 3).replace(/\s/g, '')}"></label>
      <p class="hint">Reflex ajuste les lots en conséquence (le contenant entamé en premier).</p></div>
      <div class="actions"><button class="btn" data-n>Retour</button><button class="btn primary" data-y>Enregistrer</button></div>`;
    s.el.querySelector('[data-n]').onclick = () => s.close();
    s.el.querySelector('[data-y]').onclick = () => {
      const q = parseNum($('#fx-q').value);
      if (q === null || q < 0) return toast('Quantité invalide');
      store.corriger(id, q); s.close(); toast('Stock corrigé');
    };
    setTimeout(() => $('#fx-q').select(), 50);
  });
}

function editLot(lotId) {
  const l = store.lots.get(lotId);
  if (!l) return;
  const d = store.denrees.get(l.denreeId);
  const u = l.unite;
  const f = { lieu: l.lieu };
  openSheet((s) => {
    const draw = () => {
      s.el.innerHTML = `<div class="sheet-head"><span class="e">${emo(d)}</span><div><h2>Lot de ${esc(d.nom)}</h2><small>Entré le ${fmtDate(l.dateEntree, { day: 'numeric', month: 'long', year: 'numeric' })}${l.prix ? ' · ' + fmtPrix(l.prix) : ''}</small></div></div>
        <div class="card"><label class="field"><span>Restant (${u === 'u' ? 'unités' : u})</span><input id="lo-q" inputmode="decimal" value="${num(l.qte, 3).replace(/\s/g, '')}"></label>
        <div class="field"><span>Lieu</span>${segLieu(f.lieu)}</div>
        <label class="field"><span>DLC / DDM</span><input id="lo-dlc" type="date" value="${l.dlc || ''}"></label></div>
        <div class="actions"><button class="btn danger" data-del>Supprimer</button><button class="btn primary" data-y>Enregistrer</button></div>`;
      s.el.querySelectorAll('[data-lieu]').forEach((b) => { b.onclick = () => { f.lieu = b.dataset.lieu; draw(); }; });
      s.el.querySelector('[data-del]').onclick = async () => { if (await askConfirm('Supprimer ce lot du stock ?', 'Supprimer', true)) { store.deleteLot(lotId); s.close(); } };
      s.el.querySelector('[data-y]').onclick = () => {
        const q = parseNum($('#lo-q').value);
        if (q === null || q < 0) return toast('Quantité invalide');
        if (q === 0) { store.deleteLot(lotId); s.close(); return; }
        const { ...data } = l;
        data.qte = q; data.qteInit = Math.max(l.qteInit, q); data.lieu = f.lieu;
        const dlc = $('#lo-dlc').value; if (dlc) data.dlc = dlc; else delete data.dlc;
        store.setLot(lotId, data); s.close();
      };
    };
    draw();
  });
}

const segLieu = (cur) => `<div class="seg">${LIEUX.map((x) => `<button type="button" data-lieu="${x.id}" class="${x.id === cur ? 'on' : ''}">${x.emoji} ${x.court}</button>`).join('')}</div>`;

function catSelect(cur) {
  return `<select id="f-cat"><option value="">— Choisir —</option>${CATEGORIES.map((c) => `<optgroup label="${c.emoji} ${c.nom}">${c.sous.map((s) => `<option value="${s.id}" ${s.id === cur ? 'selected' : ''}>${s.nom}</option>`).join('')}</optgroup>`).join('')}</select>`;
}

// =====================================================================
// Édition d'une denrée du catalogue
// =====================================================================
function editDenree(id) {
  const ex = id ? store.denrees.get(id) : null;
  const f = ex ? { ...ex } : { nom: '', cat2: '', mode: 'poids', unite: 'g', poidsUnitaire: null };
  const aDuStock = id ? store.lotsDe(id).some((l) => l.qte > 0) : false;
  openSheet((s) => {
    const draw = () => {
      const eans = id ? [...store.eans.entries()].filter(([, m]) => m.denreeId === id) : [];
      s.el.innerHTML = `<div class="sheet-head"><span class="e">${emojiFor(f.nom, f.cat2)}</span><div><h2>${ex ? 'Modifier la denrée' : 'Nouvelle denrée'}</h2><small>${f.ciqual ? 'Ciqual ' + f.ciqual : ''}</small></div></div>
        <div class="card">
          <label class="field"><span>Nom</span><input id="f-nom" value="${esc(f.nom)}" placeholder="ex. Spaghetti"></label>
          <label class="field"><span>Catégorie</span>${catSelect(f.cat2)}</label>
          <div class="field"><span>Saisie</span><div class="seg" id="f-mode"><button type="button" data-m="poids" class="${f.mode === 'poids' ? 'on' : ''}" ${aDuStock ? 'disabled' : ''}>Au contenant</button><button type="button" data-m="unite" class="${f.mode === 'unite' ? 'on' : ''}" ${aDuStock ? 'disabled' : ''}>À l'unité</button></div>
          ${aDuStock ? '<p class="hint">Le mode de saisie se change quand la denrée n\'est plus en stock.</p>' : ''}</div>
          ${f.mode === 'unite'
            ? `<label class="field"><span>Poids moyen d'une unité (g)</span><input id="f-pu" inputmode="decimal" value="${f.poidsUnitaire ?? poidsUnitaireFor(f.nom, f.cat2)}"></label>`
            : `<div class="field"><span>Unité</span><div class="seg" id="f-unite"><button type="button" data-u="g" class="${f.unite !== 'ml' ? 'on' : ''}" ${aDuStock ? 'disabled' : ''}>Grammes</button><button type="button" data-u="ml" class="${f.unite === 'ml' ? 'on' : ''}" ${aDuStock ? 'disabled' : ''}>Millilitres</button></div></div>`}
          <div class="field"><span>Lieu par défaut</span>${segLieu(f.lieu || defaultsFor(f.cat2).lieu)}</div>
        </div>
        ${eans.length ? `<div class="card"><h4>Codes-barres associés</h4>${eans.map(([e, m]) => `<div class="lot"><span class="t">${e}<small>${esc(m.nomProduit || '')}${m.contenance ? ' · ' + fmtQte(m.contenance, f.unite || 'g') : ''}${m.nb ? ' · ' + m.nb + ' u' : ''}</small></span><button class="icon" data-delean="${e}">✕</button></div>`).join('')}</div>` : ''}
        <div class="actions">${ex ? '<button class="btn danger" data-del>Supprimer</button>' : '<button class="btn" data-n>Annuler</button>'}<button class="btn primary" data-y>Enregistrer</button></div>`;
      const keep = () => { f.nom = $('#f-nom').value; f.cat2 = $('#f-cat').value; const pu = $('#f-pu'); if (pu) f.poidsUnitaire = parseNum(pu.value); };
      s.el.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => { keep(); f.mode = b.dataset.m; draw(); }; });
      s.el.querySelectorAll('[data-u]').forEach((b) => { b.onclick = () => { keep(); f.unite = b.dataset.u; draw(); }; });
      s.el.querySelectorAll('[data-lieu]').forEach((b) => { b.onclick = () => { keep(); f.lieu = b.dataset.lieu; draw(); }; });
      $('#f-cat').onchange = () => { keep(); draw(); };
      s.el.querySelectorAll('[data-delean]').forEach((b) => { b.onclick = () => { store.delEan(b.dataset.delean); setTimeout(draw, 50); }; });
      s.el.querySelector('[data-n]')?.addEventListener('click', () => s.close());
      s.el.querySelector('[data-del]')?.addEventListener('click', async () => {
        if (await askConfirm(`Supprimer « ${f.nom} » du catalogue${aDuStock ? ' ainsi que son stock' : ''} ? L'historique est conservé.`, 'Supprimer', true)) { store.deleteDenree(id); s.close(); }
      });
      s.el.querySelector('[data-y]').onclick = () => {
        keep();
        f.nom = f.nom.trim();
        if (!f.nom) return toast('Donne un nom à la denrée');
        if (!f.cat2) return toast('Choisis une catégorie');
        if (f.mode === 'unite' && !(f.poidsUnitaire > 0)) f.poidsUnitaire = poidsUnitaireFor(f.nom, f.cat2);
        const doublon = [...store.denrees.entries()].find(([did, d]) => did !== id && norm(d.nom) === norm(f.nom));
        if (doublon) return toast('Une denrée porte déjà ce nom');
        const data = { ...f, emoji: emojiFor(f.nom, f.cat2), lieu: f.lieu || defaultsFor(f.cat2).lieu };
        if (data.mode === 'unite') delete data.unite; else delete data.poidsUnitaire;
        store.saveDenree(id, data);
        s.close(); toast(ex ? 'Denrée mise à jour' : 'Denrée créée');
      };
    };
    draw();
  });
}

// =====================================================================
// Entrée de stock
// =====================================================================
function openEntree() {
  $('#entree').hidden = false;
  pushLayer();
  pk.path = []; pk.q = ''; $('#pk-q').value = '';
  renderPicker();
  loadCiqual().then(() => { if (pk.q) renderPicker(); }).catch(() => {});
}

function closeEntree(fromPop) {
  $('#entree').hidden = true;
  pk.pendingEan = null;
  if (!fromPop) popLayerUI();
  if (draft.lignes.length) toast(`Brouillon conservé : ${draft.lignes.length} article${draft.lignes.length > 1 ? 's' : ''}`);
}

function renderPicker() {
  // fil d'Ariane
  const [c1, c2] = pk.path;
  $('#pk-crumbs').innerHTML = pk.q
    ? '<span>Résultats</span>'
    : `<button data-crumb="0">Catégories</button>${c1 ? ` › <button data-crumb="1">${cat1(c1).nom}</button>` : ''}${c2 ? ` › <span>${cat2(c2).nom}</span>` : ''}`;
  // bandeau code inconnu
  const bn = $('#pk-banner');
  bn.hidden = !pk.pendingEan;
  if (pk.pendingEan) bn.innerHTML = `<span>Code ${pk.pendingEan}${pk.pendingNom ? ` (${esc(pk.pendingNom)})` : ''} : choisis la denrée, Reflex retiendra ce code.</span><button data-unpend>✕</button>`;

  let html = '';
  if (pk.q) html = pickerSearch(pk.q);
  else if (!c1) html = `<div class="grid big">${CATEGORIES.map((c) => `<button class="tile cat" data-c1="${c.id}"><div class="jar"><span class="emo">${c.emoji}</span></div><div class="nm">${c.nom}</div></button>`).join('')}</div>`;
  else if (!c2) html = `<div class="grid big">${cat1(c1).sous.map((s) => {
    const n = [...store.denrees.values()].filter((d) => d.cat2 === s.id).length;
    return `<button class="tile cat" data-c2="${s.id}"><div class="jar"><span class="emo">${s.emoji}</span></div><div><div class="nm">${s.nom}</div>${n ? `<div class="qt">${n} denrée${n > 1 ? 's' : ''}</div>` : ''}</div></button>`;
  }).join('')}</div>`;
  else {
    const ds = [...store.denrees.entries()].filter(([, d]) => d.cat2 === c2).sort((a, b) => a[1].nom.localeCompare(b[1].nom, 'fr'));
    html = `<div class="grid">${ds.map(([id, d]) => {
      const lots = store.lotsDe(id).filter((l) => l.qte > 0);
      return `<button class="tile" data-den="${id}"><div class="jar"><span class="emo">${emo(d)}</span></div><div class="nm">${esc(d.nom)}</div><div class="qt">${lots.length ? fmtQte(agreger(d, lots).total, store.uniteDe(d)) : '—'}</div></button>`;
    }).join('')}<button class="tile add" data-newin="${c2}"><div class="jar"><span class="emo">＋</span></div><div class="nm">Nouvelle denrée</div></button></div>`;
  }
  $('#pk-body').innerHTML = html;

  // panier
  const n = draft.lignes.length;
  const bar = $('#panier-bar');
  bar.hidden = !n;
  if (n) {
    const tot = draft.lignes.reduce((s, l) => s + (l.prix || 0), 0);
    const last = draft.lignes.at(-1);
    bar.innerHTML = `<span class="n">${n}</span><span class="last">🧺 ${esc(den(last).nom)} · ${resumeLigne(last)}</span><span>${tot ? fmtPrix(tot) : ''} ▴</span>`;
  }
  const v = $('#en-valider');
  v.disabled = !n;
  v.textContent = n ? `Valider (${n})` : 'Valider';
}

function pickerSearch(q) {
  const nq = norm(q);
  const ds = [...store.denrees.entries()].filter(([, d]) => norm(d.nom).includes(nq)).slice(0, 20);
  const noms = new Set([...store.denrees.values()].map((d) => norm(d.nom)));
  const cq = searchCiqual(q, { limit: 25 }).filter((e) => !noms.has(norm(e[1])));
  let html = '';
  if (ds.length) html += `<div class="group-title">Mon catalogue</div><div class="list">${ds.map(([id, d]) => `<button class="item" data-den="${id}"><span class="e">${emo(d)}</span><span class="t"><b>${esc(d.nom)}</b><small>${chemin(d.cat2)}</small></span></button>`).join('')}</div>`;
  html += `<div class="group-title">Nouvelle denrée</div><div class="list"><button class="item" data-free="${esc(q)}"><span class="e">＋</span><span class="t"><b>Créer « ${esc(q)} »</b><small>Tu choisiras la catégorie</small></span></button>
    ${cq.map((e) => `<button class="item" data-ciq="${e[0]}"><span class="e">${emojiFor(e[1], e[3])}</span><span class="t"><b>${esc(e[1])}</b><small>${chemin(e[3])} · Ciqual</small></span></button>`).join('')}</div>`;
  return html;
}

function bindEntree() {
  $('#en-close').onclick = () => closeEntree();
  $('#pk-q').oninput = (e) => { pk.q = e.target.value.trim(); renderPicker(); };
  $('#pk-crumbs').onclick = (e) => { const b = e.target.closest('[data-crumb]'); if (b) { pk.path = pk.path.slice(0, +b.dataset.crumb); renderPicker(); } };
  $('#pk-banner').onclick = (e) => { if (e.target.closest('[data-unpend]')) { pk.pendingEan = null; pk.pendingNom = null; renderPicker(); } };
  $('#pk-body').onclick = (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.c1) { pk.path = [t.dataset.c1]; renderPicker(); $('#pk-body').scrollTop = 0; }
    else if (t.dataset.c2) { pk.path = [pk.path[0], t.dataset.c2]; renderPicker(); $('#pk-body').scrollTop = 0; }
    else if (t.dataset.den) ligneSheet({ denreeId: t.dataset.den, ...pendingOpts() });
    else if (t.dataset.newin) nouvelleDansCat(t.dataset.newin);
    else if (t.dataset.free !== undefined) ligneSheet({ nouvelle: makeNouvelle({ nom: cap(t.dataset.free), cat2: pk.path[1] || '' }), ...pendingOpts() });
    else if (t.dataset.ciq) {
      const e2 = ciqualByCode(+t.dataset.ciq);
      if (e2) ligneSheet({ nouvelle: makeNouvelle({ nom: e2[1], cat2: e2[3], ciqual: e2[0] }), ...pendingOpts() });
    }
  };
  $('#panier-bar').onclick = () => panierSheet();
  $('#en-scan').onclick = () => scanFlow();
  $('#en-valider').onclick = valider;
}

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const pendingOpts = () => (pk.pendingEan ? { ean: pk.pendingEan, eanNom: pk.pendingNom, fromScan: true } : {});

function makeNouvelle({ nom, cat2: c2, ciqual, contenance, unite, nb, fromScan }) {
  const df = defaultsFor(c2);
  let mode = df.mode;
  if (fromScan) mode = nb ? 'unite' : (contenance ? 'poids' : df.mode);
  return {
    nom, cat2: c2 || '', ciqual: ciqual || undefined, mode, unite: unite || 'g',
    poidsUnitaire: nb && contenance ? contenance : poidsUnitaireFor(nom, c2),
    puAuto: !(nb && contenance),
  };
}

// Nouvelle denrée dans une sous-catégorie : suggestions Ciqual + nom libre
function nouvelleDansCat(c2) {
  loadCiqual().then(() => {
    openSheet((s) => {
      const opts = pendingOpts();
      const draw = (q = '') => {
        const noms = new Set([...store.denrees.values()].map((d) => norm(d.nom)));
        const list = searchCiqual(q, { cat2: c2, limit: 60 }).filter((e) => !noms.has(norm(e[1])));
        s.el.querySelector('#nc-list').innerHTML = (q ? `<button class="item" data-free><span class="e">＋</span><span class="t"><b>Créer « ${esc(q)} »</b></span></button>` : '')
          + list.map((e) => `<button class="item" data-ciq="${e[0]}"><span class="e">${emojiFor(e[1], e[3])}</span><span class="t"><b>${esc(e[1])}</b><small>${esc(e[2])}</small></span></button>`).join('');
      };
      s.el.innerHTML = `<div class="sheet-head"><span class="e">${cat2(c2).emoji}</span><div><h2>Nouvelle denrée</h2><small>${chemin(c2)}</small></div></div>
        <div class="field"><input id="nc-q" placeholder="Nom de la denrée (ex. carottes)" autocomplete="off"></div><div class="list" id="nc-list"></div>`;
      const inp = s.el.querySelector('#nc-q');
      inp.oninput = () => draw(inp.value.trim());
      s.el.querySelector('#nc-list').onclick = (e) => {
        const b = e.target.closest('button'); if (!b) return;
        let nv;
        if (b.dataset.free !== undefined) nv = makeNouvelle({ nom: cap(inp.value.trim()), cat2: c2 });
        else { const x = ciqualByCode(+b.dataset.ciq); nv = makeNouvelle({ nom: x[1], cat2: x[3], ciqual: x[0] }); }
        s.close();
        setTimeout(() => ligneSheet({ nouvelle: nv, ...opts }), 30);
      };
      draw();
    });
  }).catch(() => ligneSheet({ nouvelle: makeNouvelle({ nom: '', cat2: c2 }), ...pendingOpts() }));
}

// Contenance la plus récente utilisée pour une denrée
function derniereContenance(denreeId) {
  for (const e of store.entreesTriees()) {
    const l = e.lignes.find((x) => x.denreeId === denreeId);
    if (l) return l.contenance;
  }
  return null;
}

// Fiche d'une ligne d'entrée (création ou modification)
// opts : { denreeId | nouvelle, ean, eanNom, contenance, nb, suggestions, editIndex, fromScan, info }
function ligneSheet(opts) {
  const edit = opts.editIndex !== undefined ? draft.lignes[opts.editIndex] : null;
  const f = edit ? JSON.parse(JSON.stringify(edit)) : {
    denreeId: opts.denreeId || null,
    nouvelleDenree: opts.nouvelle || null,
    nb: opts.nb || 1,
    contenance: opts.contenance || null,
    poidsTotal: null, prix: null, dlc: '', lieu: null,
    ean: opts.ean || null, eanNom: opts.eanNom || null,
  };
  const initDefaults = () => {
    const d = den(f);
    if (!f.lieu || !edit) f.lieu = d.lieu || defaultsFor(d.cat2).lieu;
    if (d.mode !== 'unite' && !f.contenance) f.contenance = (f.denreeId && derniereContenance(f.denreeId)) || d.contenanceDefaut || (d.unite === 'ml' ? 1000 : 500);
  };
  if (!edit) initDefaults();
  let showDlc = !!f.dlc;

  openSheet((s) => {
    const draw = () => {
      const d = den(f);
      const nv = f.nouvelleDenree && !f.denreeId;
      const u = d.mode === 'unite' ? 'u' : (d.unite || 'g');
      const perissable = defaultsFor(d.cat2).perissable;
      const connues = f.denreeId && u !== 'u' ? [...[...store.eans.values()].filter((m) => m.denreeId === f.denreeId).map((m) => m.contenance),
        ...store.lotsDe(f.denreeId).map((l) => l.contenance)].filter((c) => c > 0) : [];
      const chipsC = [...new Set([...connues, ...(u === 'ml' ? [250, 500, 1000, 1500] : [250, 500, 1000])])].sort((a, b) => a - b).slice(0, 6);
      const sugg = nv && opts.suggestions?.length ? opts.suggestions : [];
      const pu = d.mode === 'unite' ? (d.poidsUnitaire || poidsUnitaireFor(d.nom, d.cat2)) : 0;

      s.el.innerHTML = `
        <div class="sheet-head"><span class="e">${emojiFor(d.nom, d.cat2)}</span><div><h2>${nv ? (d.nom ? esc(d.nom) : 'Nouvelle denrée') : esc(d.nom)}</h2>
          <small>${nv ? 'Nouvelle denrée · ' : ''}${d.cat2 ? chemin(d.cat2) : ''}${f.eanNom ? `<br>📷 ${esc(f.eanNom)}` : (f.ean ? `<br>📷 ${f.ean}` : '')}</small></div></div>
        ${opts.info ? `<div class="banner" style="margin:0 0 10px">${esc(opts.info)}</div>` : ''}
        ${sugg.length ? `<div class="card"><h4>Déjà dans ton catalogue ?</h4><div class="wrap">${sugg.map((id) => { const x = store.denrees.get(id); return `<button class="chip" data-sugg="${id}">${emo(x)} ${esc(x.nom)}</button>`; }).join('')}</div></div>` : ''}
        ${nv ? `<div class="card"><h4>Nouvelle denrée</h4>
          <label class="field"><span>Nom (sans la marque)</span><input id="f-nom" value="${esc(d.nom)}" placeholder="ex. Spaghetti"></label>
          <label class="field"><span>Catégorie</span>${catSelect(d.cat2)}</label>
          <div class="field"><span>Saisie</span><div class="seg"><button type="button" data-m="poids" class="${d.mode === 'poids' ? 'on' : ''}">Au contenant</button><button type="button" data-m="unite" class="${d.mode === 'unite' ? 'on' : ''}">À l'unité</button></div></div>
          ${d.mode === 'unite' ? `<label class="field"><span>Poids moyen d'une unité (g)</span><input id="f-pu" inputmode="decimal" value="${pu}"></label>`
            : `<div class="field"><span>Unité</span><div class="seg"><button type="button" data-u="g" class="${d.unite !== 'ml' ? 'on' : ''}">Grammes</button><button type="button" data-u="ml" class="${d.unite === 'ml' ? 'on' : ''}">Millilitres</button></div></div>`}
        </div>` : ''}
        <div class="card"><h4>Quantité</h4>
          <div class="field"><span>${d.mode === 'unite' ? 'Nombre d\'unités' : 'Nombre de contenants'}</span>
            <div class="stepper"><button type="button" data-step="-1">−</button><input id="f-nb" inputmode="decimal" value="${num(f.nb, 1).replace(/\s/g, '')}"><button type="button" data-step="1">＋</button></div></div>
          ${d.mode === 'unite'
            ? `<label class="field"><span>Poids total (optionnel, g)</span><input id="f-pt" inputmode="decimal" value="${f.poidsTotal ?? ''}" placeholder="≈ ${num(pu * f.nb, 0)} g estimés"></label>
               <p class="hint">Sans pesée, Reflex estime ${pu} g par unité.</p>`
            : `<div class="field"><span>Contenance d'un contenant</span><div class="unit-in"><input id="f-ct" inputmode="decimal" value="${f.contenance ?? ''}"><span style="align-self:center;color:var(--mute);min-width:24px">${u}</span></div>
               <div class="wrap" style="margin-top:6px">${chipsC.map((c) => `<button type="button" class="chip small ${c === f.contenance ? 'on' : ''}" data-ct="${c}">${fmtQte(c, u)}</button>`).join('')}</div></div>`}
        </div>
        <div class="card">
          <div class="field"><span>Lieu de stockage</span>${segLieu(f.lieu)}</div>
          ${perissable || showDlc ? `<label class="field"><span>DLC / DDM${perissable ? '' : ' (optionnelle)'}</span><input id="f-dlc" type="date" value="${f.dlc || ''}"></label>` : '<button class="link" data-showdlc>＋ Ajouter une DLC</button>'}
          <label class="field" style="margin-top:8px"><span>Prix payé pour la ligne (optionnel, €)</span><input id="f-prix" inputmode="decimal" value="${f.prix ?? ''}" placeholder="ex. 1,89"></label>
        </div>
        <div class="actions">${edit ? '<button class="btn danger" data-del>Retirer</button>' : '<button class="btn" data-n>Annuler</button>'}<button class="btn primary" data-y>${edit ? 'Mettre à jour' : 'Ajouter'}</button></div>`;

      const keep = () => {
        f.nb = parseNum($('#f-nb').value) || 0;
        const ct = $('#f-ct'); if (ct) f.contenance = parseNum(ct.value);
        const pt = $('#f-pt'); if (pt) f.poidsTotal = parseNum(pt.value);
        f.prix = parseNum($('#f-prix').value);
        const dl = $('#f-dlc'); if (dl) f.dlc = dl.value;
        if (nv) {
          const n = f.nouvelleDenree;
          const nom = $('#f-nom').value.trim(), c2 = $('#f-cat').value;
          if (n.puAuto && (nom !== n.nom || c2 !== n.cat2)) n.poidsUnitaire = poidsUnitaireFor(nom, c2);
          n.nom = nom; n.cat2 = c2;
          const p = $('#f-pu'); if (p && parseNum(p.value) !== n.poidsUnitaire) { n.poidsUnitaire = parseNum(p.value); n.puAuto = false; }
        }
      };
      const q = (sel, fn) => s.el.querySelectorAll(sel).forEach((b) => { b.onclick = (e) => { keep(); fn(b, e); draw(); }; });
      q('[data-step]', (b) => { f.nb = Math.max(d.mode === 'unite' ? 0.5 : 1, (f.nb || 0) + +b.dataset.step); });
      q('[data-ct]', (b) => { f.contenance = +b.dataset.ct; });
      q('[data-lieu]', (b) => { f.lieu = b.dataset.lieu; });
      q('[data-showdlc]', () => { showDlc = true; });
      q('[data-m]', (b) => { f.nouvelleDenree.mode = b.dataset.m; if (b.dataset.m === 'poids' && !f.contenance) f.contenance = 500; });
      q('[data-u]', (b) => { f.nouvelleDenree.unite = b.dataset.u; });
      q('[data-sugg]', (b) => { f.denreeId = b.dataset.sugg; f.nouvelleDenree = null; opts.suggestions = []; const dd = den(f); f.lieu = dd.lieu || defaultsFor(dd.cat2).lieu; if (dd.mode === 'unite') f.nb = opts.nb || 1; });
      const cs = $('#f-cat');
      if (cs) cs.onchange = () => { keep(); const df = defaultsFor(f.nouvelleDenree.cat2); f.lieu = df.lieu; if (!opts.fromScan) { f.nouvelleDenree.mode = df.mode; if (df.mode === 'poids' && !f.contenance) f.contenance = 500; } draw(); };
      s.el.querySelector('[data-n]')?.addEventListener('click', () => s.close());
      s.el.querySelector('[data-del]')?.addEventListener('click', () => { draft.lignes.splice(opts.editIndex, 1); saveDraft(); s.close(); doRender(); });
      s.el.querySelector('[data-y]').onclick = () => {
        keep();
        const dd = den(f);
        if (nv) {
          if (!dd.nom) return toast('Donne un nom à la denrée');
          if (!dd.cat2) return toast('Choisis une catégorie');
          const meme = [...store.denrees.entries()].find(([, x]) => norm(x.nom) === norm(dd.nom));
          if (meme) { f.denreeId = meme[0]; f.nouvelleDenree = null; }
          else {
            dd.emoji = emojiFor(dd.nom, dd.cat2);
            if (dd.mode === 'unite') { delete dd.unite; if (!(dd.poidsUnitaire > 0)) dd.poidsUnitaire = poidsUnitaireFor(dd.nom, dd.cat2); } else delete dd.poidsUnitaire;
            delete dd.puAuto;
          }
        }
        if (!(f.nb > 0)) return toast('Quantité invalide');
        if (den(f).mode !== 'unite' && !(f.contenance > 0)) return toast('Indique la contenance');
        if (den(f).mode === 'unite') f.contenance = null;
        if (!f.dlc) delete f.dlc;
        const ligne = JSON.parse(JSON.stringify(f));
        if (edit) draft.lignes[opts.editIndex] = ligne; else ajouterLigne(ligne);
        saveDraft();
        pk.pendingEan = null; pk.pendingNom = null;
        s.close();
        vibrate(25);
        doRender();
        if (!edit && opts.fromScan && prefs.relance) setTimeout(scanFlow, 300);
      };
    };
    draw();
    s.refresh = null;
  });
}

const cleLigne = (l) => [l.denreeId || 'new:' + norm(l.nouvelleDenree?.nom) + '|' + l.nouvelleDenree?.cat2, l.contenance || '', l.lieu, l.dlc || ''].join('|');

function ajouterLigne(l) {
  const ex = draft.lignes.find((x) => cleLigne(x) === cleLigne(l));
  if (ex) {
    ex.nb += l.nb;
    if (l.prix) ex.prix = (ex.prix || 0) + l.prix;
    if (l.poidsTotal) ex.poidsTotal = (ex.poidsTotal || 0) + l.poidsTotal;
    if (l.ean && !ex.ean) { ex.ean = l.ean; ex.eanNom = l.eanNom; }
    toast(`${den(ex).nom} : ${resumeLigne(ex)}`);
  } else {
    draft.lignes.push(l);
  }
}

function resumeLigne(l) {
  const d = den(l);
  const q = d.mode === 'unite'
    ? `${num(l.nb, 1)} u${l.poidsTotal ? ' · ' + fmtQte(l.poidsTotal, 'g') : ''}`
    : `${l.nb} × ${fmtQte(l.contenance, d.unite || 'g')}`;
  return `${q} · ${lieu(l.lieu).court}${l.prix ? ' · ' + fmtPrix(l.prix) : ''}`;
}

function panierSheet() {
  openSheet((s) => {
    const draw = () => {
      if (!draft.lignes.length) { s.close(); return; }
      const tot = draft.lignes.reduce((a, l) => a + (l.prix || 0), 0);
      s.el.innerHTML = `<div class="sheet-head"><span class="e">🧺</span><div><h2>Panier (${draft.lignes.length})</h2><small>${tot ? 'Total saisi : ' + fmtPrix(tot) : 'Aucun prix saisi'}</small></div></div>
        <div class="list">${draft.lignes.map((l, i) => { const d = den(l); return `<div class="item"><span class="e">${emojiFor(d.nom, d.cat2)}</span><button class="t" data-edit="${i}" style="text-align:left"><b>${esc(d.nom)}${l.nouvelleDenree && !l.denreeId ? ' <small>(nouvelle)</small>' : ''}</b><small>${resumeLigne(l)}${l.dlc ? ' · DLC ' + fmtDate(l.dlc) : ''}</small></button><button class="x" data-rm="${i}">✕</button></div>`; }).join('')}</div>
        <div class="actions"><button class="btn danger" data-clear>Tout vider</button><button class="btn primary" data-ok>Continuer</button></div>`;
      s.el.querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => ligneSheet({ editIndex: +b.dataset.edit }); });
      s.el.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = () => { draft.lignes.splice(+b.dataset.rm, 1); saveDraft(); renderPicker(); draw(); }; });
      s.el.querySelector('[data-ok]').onclick = () => s.close();
      s.el.querySelector('[data-clear]').onclick = async () => { if (await askConfirm('Vider tout le panier ?', 'Vider', true)) { draft.lignes = []; saveDraft(); renderPicker(); s.close(); } };
    };
    s.refresh = draw;
    draw();
  });
}

function valider() {
  if (!draft.lignes.length) return;
  const n = draft.lignes.length;
  store.validerEntree(draft.lignes);
  draft = { lignes: [] }; saveDraft();
  closeEntree();
  toast(`Entrée enregistrée : ${n} article${n > 1 ? 's' : ''} ajouté${n > 1 ? 's' : ''} au stock`);
}

// ---------- Scan ----------
let scanPopped = false;
async function scanFlow() {
  if (!$('#scan').hidden) return;
  scanPopped = false;
  pushLayer();
  const code = await scanner();
  if (!scanPopped) popLayerUI();
  if (!code) return;
  vibrate(40);

  // 1. Déjà scanné dans ce panier
  const enCours = draft.lignes.find((l) => l.ean === code);
  if (enCours) {
    // même produit rescanné : on incrémente directement la ligne
    const l = { ...JSON.parse(JSON.stringify(enCours)), nb: den(enCours).mode === 'unite' ? (store.eans.get(code)?.nb || 1) : 1, prix: null, poidsTotal: null };
    ajouterLigne(l); saveDraft(); renderPicker();
    if (prefs.relance) setTimeout(scanFlow, 600);
    return;
  }
  // 2. Code connu
  const m = store.eans.get(code);
  if (m && store.denrees.has(m.denreeId)) {
    const d = store.denrees.get(m.denreeId);
    const opts = { denreeId: m.denreeId, ean: code, eanNom: m.nomProduit, contenance: m.contenance, nb: m.nb || 1, fromScan: true };
    if (prefs.express) {
      ajouterLigne({ denreeId: m.denreeId, nb: opts.nb, contenance: d.mode === 'unite' ? null : (m.contenance || derniereContenance(m.denreeId) || 500), lieu: d.lieu || defaultsFor(d.cat2).lieu, ean: code, eanNom: m.nomProduit, prix: null, poidsTotal: null });
      saveDraft(); renderPicker();
      toast(`＋ ${d.nom}`, 'Modifier', () => ligneSheet({ editIndex: draft.lignes.length - 1 }));
      if (prefs.relance) setTimeout(scanFlow, 600);
      return;
    }
    return ligneSheet(opts);
  }
  // 3. Open Food Facts
  toast('Recherche du produit…', null, null, 8000);
  const [off] = await Promise.all([lookupOFF(code), loadCiqual().catch(() => null)]);
  $('#toast').hidden = true;
  if (!off || off.erreur) {
    pk.pendingEan = code; pk.pendingNom = null; pk.q = ''; $('#pk-q').value = '';
    renderPicker();
    toast(off?.erreur ? 'Pas de réseau : choisis la denrée à la main' : 'Produit inconnu d\'Open Food Facts : choisis la denrée');
    return;
  }
  const cq = off.ciqual ? ciqualByCode(off.ciqual) : null;
  const c2 = off.cat2 || cq?.[3] || '';
  // denrées existantes candidates : même code Ciqual, même nom, ou même sous-catégorie
  const all = [...store.denrees.entries()];
  const exact = all.find(([, d]) => (off.ciqual && d.ciqual === off.ciqual && norm(d.nom) === off.cle) || norm(d.nom) === off.cle);
  const base = { ean: code, eanNom: off.nomProduit, contenance: off.contenance, nb: off.nb, fromScan: true };
  if (exact) return ligneSheet({ ...base, denreeId: exact[0], info: `Reconnu : ${off.nomProduit}` });
  const sugg = all.filter(([, d]) => (off.ciqual && d.ciqual === off.ciqual) || (c2 && d.cat2 === c2)).map(([id]) => id).slice(0, 8);
  const nom = off.nom || cq?.[1] || '';
  ligneSheet({ ...base, nouvelle: makeNouvelle({ nom, cat2: c2, ciqual: off.ciqual || cq?.[0], contenance: off.contenance, unite: off.unite, nb: off.nb, fromScan: true }), suggestions: sugg });
}

// =====================================================================
// Sauvegarde
// =====================================================================
function exporter() {
  const blob = new Blob([JSON.stringify(store.exporter(), null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `reflex-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// =====================================================================
// Démarrage
// =====================================================================
async function startFirebase() {
  try {
    const [appM, authM, fs] = await Promise.all([
      import(FIREBASE_SDK + 'firebase-app.js'), import(FIREBASE_SDK + 'firebase-auth.js'), import(FIREBASE_SDK + 'firebase-firestore.js'),
    ]);
    const app = appM.initializeApp(firebaseConfig);
    const db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }), ignoreUndefinedProperties: true });
    const auth = authM.getAuth(app);
    authM.getRedirectResult(auth).catch((e) => { $('#login-err').textContent = e.message; });
    $('#login-btn').onclick = async () => {
      const p = new authM.GoogleAuthProvider();
      p.setCustomParameters({ prompt: 'select_account' });
      try { await authM.signInWithPopup(auth, p); } catch (e) {
        if (/popup/.test(e.code || '')) authM.signInWithRedirect(auth, p); else $('#login-err').textContent = e.message;
      }
    };
    signOutFn = () => authM.signOut(auth).then(() => location.reload());
    authM.onAuthStateChanged(auth, (u) => {
      if (u) {
        if (fbUser?.uid !== u.uid) { fbUser = u; store.start(store.firebase(fs, db, u.uid)); }
        $('#login').hidden = true; render();
      } else { fbUser = null; $('#login').hidden = false; }
    });
  } catch (e) {
    console.error(e);
    $('#login').hidden = false;
    $('#login-btn').hidden = true;
    $('#login-err').textContent = 'Impossible de charger Firebase (pas de réseau ?). Relance l\'appli une fois connecté.';
  }
}

function init() {
  $('#tabs').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'fab') return openEntree();
    ui.tab = b.dataset.tab; ui.sub = null; render();
  };
  bindEntree();
  store.onChange(() => render());
  window.addEventListener('online', render);
  window.addEventListener('offline', render);
  if (firebaseConfig) startFirebase(); else store.start(store.local());
  render();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(() => {});
}

init();
