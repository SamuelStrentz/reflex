import { store, agreger, cleLibelle } from './store.js';
import { CATEGORIES, LIEUX, VERSION_CATEGORIES, cat1, cat2, lieu, defaultsFor, emojiFor, poidsUnitaireFor, norm } from './categories.js';
import { migrerCat2, estSurgele } from './migration.js';
import { $, $$, esc, fmtQte, fmtPrix, fmtDate, joursAvant, parseNum, num, vibrate } from './util.js';
import { lookupOFF } from './off.js';
import { loadRef, searchRef, refAt, refByCode, refData } from './referentiel.js';
import { loadIcones, iconesPretes, trouverIcone, evaluerIcone, iconeCategorie, urlIcone, chercherIcones } from './icones.js';
import { lireTicket, interpreterTicket, preparerCandidats, trouverDenree, setAbreviations, nettoyerLibelle } from './ticket.js';
import { setDlcAuto, dlcAuto, regleDe, estOuvert } from './conservation.js';
import { setMarquesApprises, cleMarque, nombreMarquesBase, marqueBase, marqueIgnoree } from './marques.js';
import { scanner } from './scanner.js';
import { firebaseConfig } from './firebase-config.js';
import { resoudreFoyer, rejoindreFoyer, normCode } from './foyer.js';
import * as notifs from './notifs.js';

const VERSION = '12.0.0';
const FIREBASE_SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';

const loadJSON = (k, def) => { try { return { ...def, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return def; } };
const prefs = { dlcAuto: true, ...loadJSON('reflex.prefs', { relance: true, express: false }) };
setDlcAuto(prefs.dlcAuto);
const savePrefs = () => localStorage.setItem('reflex.prefs', JSON.stringify(prefs));
// Panier de l'entrée en cours : en mémoire uniquement (pas de brouillon)
let draft = { lignes: [] };
const saveDraft = () => {};
localStorage.removeItem('reflex.draft');

const ui = { tab: 'stock', sub: null, lieu: 'frigo', q: '', catQ: '', open: new Set(), src: '', sel: null };
const pk = { path: [], q: '', pendingEan: null, pendingNom: null };
let fbUser = null, signOutFn = null, firebaseErreur = '';
const fb = { fs: null, db: null, foyer: null, membres: [], config: null, etatNotif: null };
const ctxNotif = () => ({ fs: fb.fs, db: fb.db, foyer: fb.foyer, user: fbUser, config: fb.config });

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
let manquantsIds = new Set();
function renderView() {
  const manq = store.manquants();
  manquantsIds = new Set(manq.map((m) => m.id));
  const nDlc = store.alertesDlc(3).length + store.demandesEnAttente().length;
  $('#dot-dlc').hidden = !nDlc; $('#dot-dlc').textContent = nDlc;
  if (ui.ouvrirDemandes && store.pret()) { ui.ouvrirDemandes = false; setTimeout(demandesSheet, 50); }
  const nManq = manq.filter((m) => !store.estCoche(m.id)).length; // les manquants cochés ne comptent plus
  $('#dot-manq').hidden = !nManq; $('#dot-manq').textContent = nManq;
  if (store.pret() && [...store.courses.values()].some((c) => !c.coche || !manquantsIds.has(c.denreeId))) store.nettoyerCourses(manquantsIds);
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

const den = (lg) => {
  const d = (lg.denreeId ? store.denrees.get(lg.denreeId) : lg.nouvelleDenree) || { nom: '?', mode: 'poids' };
  return lg.changerMode ? { ...d, mode: lg.changerMode.mode, unite: lg.changerMode.mode === 'unite' ? undefined : lg.changerMode.unite } : d;
};
// Pictogrammes : icône de la banque si disponible, sinon émoji
const img = (f) => `<img class="ico" src="${urlIcone(f)}" alt="" loading="lazy" decoding="async">`;
const autoIcone = (nom, c2) => (iconesPretes() && nom ? trouverIcone(nom, cat2(c2)?.parent.id) : null);
const iconeDe = (d) => (d.icone && d.icone !== '-' ? d.icone : d.icone === undefined ? autoIcone(d.nom, d.cat2) : null);
const ICO_DOUTE = '<span class="ico ico-q" title="Icône à choisir">?</span>';
const emo = (d) => { if (d.iconeDoute) return ICO_DOUTE; const f = iconeDe(d); return f ? img(f) : (d.emoji || emojiFor(d.nom, d.cat2)); };
const picNom = (nom, c2, f) => { const x = f || autoIcone(nom, c2); return x ? img(x) : emojiFor(nom, c2); };
const picCat = (id, fam, emoji) => { const f = iconesPretes() && id ? iconeCategorie(id, fam) : null; return f ? img(f) : emoji; };
const emoLigne = (l) => { const d = store.denrees.get(l.denreeId); return d ? emo(d) : picNom(l.nom, l.cat2); };
// Fixe l'icône automatique d'une denrée (à la création ou au renommage)
// avecDoute : en cas d'hésitation entre plusieurs icônes, la denrée est marquée « ? » (à choisir)
function avecIcone(d, forcer, avecDoute) {
  if ((d.icone === undefined || forcer) && iconesPretes()) {
    if (avecDoute) {
      const r = evaluerIcone(d.nom, cat2(d.cat2)?.parent.id);
      d.icone = r.f || '-';
      if (r.doute || !r.f) d.iconeDoute = true; else delete d.iconeDoute;
    } else { d.icone = autoIcone(d.nom, d.cat2) || '-'; delete d.iconeDoute; }
    d.iconeAuto = true;
  }
  return d;
}
// Icône choisie à la main pour une denrée du catalogue
function fixerIcone(id, f) {
  const d = store.denrees.get(id); if (!d) return;
  const n = { ...d, icone: f, iconeAuto: false };
  delete n.iconeDoute;
  store.saveDenree(id, n);
}
// Une denrée correspond à une recherche par son nom ou par l'un de ses alias
const nomMarque = (cle) => cle.replace(/(^|\s)([a-z])/g, (_, a, b) => a + b.toUpperCase());
// « DLC 12 déc. » (saisie) ou « DLC ≈ 12 déc. » (automatique)
const fmtDlc = (iso) => fmtDate(iso, (new Date(iso) - Date.now()) / 864e5 > 300 ? { day: 'numeric', month: 'short', year: 'numeric' } : undefined);
const texteDlc = (x, court) => !x ? '' : `${x.type} ${x.manuel ? '' : '≈ '}${fmtDlc(x.date)}${x.manuel || court ? '' : ` <span class="auto">auto · ${x.etat}</span>`}`;
const correspondA = (d, nq) => norm(d.nom).includes(nq) || (d.alias || []).some((a) => a.includes(nq));
const GROUPES = [...new Set(CATEGORIES.map((c) => c.groupe))];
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
      <button class="alerte repas" id="st-dem" hidden></button>
      <button class="alerte" id="st-dlc" hidden></button>
      <div class="chips" id="st-lieux">${[['', 'Tout'], ...LIEUX.map((l) => [l.id, `${l.emoji} ${l.court}`])]
        .map(([id, t]) => `<button class="chip" data-lieu="${id}">${t}</button>`).join('')}</div>
      <div id="stock-list"></div>`,
    bind() {
      const q = $('#st-q'); q.value = ui.q;
      q.oninput = () => { ui.q = q.value; VIEWS.stock.update(); };
      $('#st-lieux').onclick = (e) => { const b = e.target.closest('[data-lieu]'); if (b) { ui.lieu = b.dataset.lieu; VIEWS.stock.update(); } };
      $('#stock-list').onclick = (e) => { const t = e.target.closest('[data-den]'); if (t) openStock(t.dataset.den); };
      $('#st-dlc').onclick = () => dlcSheet();
      $('#st-dem').onclick = () => demandesSheet();
    },
    update() {
      $('#sync').innerHTML = syncPill();
      $$('#st-lieux .chip').forEach((c) => c.classList.toggle('on', c.dataset.lieu === ui.lieu));
      const dems = store.demandesEnAttente();
      const nRepas = dems.reduce((n, x) => n + (x.repas?.length || 1), 0);
      $('#st-dem').hidden = !dems.length;
      $('#st-dem').innerHTML = `<span>🍽️</span><span>${nRepas} repas à sortir du stock${dems.length === 1 && dems[0].nomAuteur ? ` (${esc(dems[0].nomAuteur)})` : ''}</span><span>›</span>`;
      const al = store.alertesDlc(3);
      const nbP = al.filter((a) => a.jours < 0).length;
      $('#st-dlc').hidden = !al.length;
      $('#st-dlc').innerHTML = `<span>⚠️</span><span>${al.length} produit${al.length > 1 ? 's' : ''} à consommer vite${nbP ? ` dont ${nbP} périmé${nbP > 1 ? 's' : ''}` : ''}</span><span>›</span>`;
      const all = store.stock(ui.lieu);
      const q = norm(ui.q);
      const items = q ? all.filter((s) => correspondA(s.denree, q)) : all;
      $('#st-sub').textContent = `${all.length} denrée${all.length > 1 ? 's' : ''} en stock`;
      if (!items.length) {
        setHTML($('#stock-list'), all.length || q
          ? '<div class="empty">Rien ne correspond.</div>'
          : `<div class="empty"><b>${ui.lieu ? 'Rien ici pour le moment' : 'Le stock est vide'}</b>Appuie sur ＋ en bas pour rentrer tes courses : scan du code-barres ou choix par catégorie.</div>`);
        return;
      }
      const ordre = new Map(); CATEGORIES.forEach((c, i) => c.sous.forEach((s, j) => ordre.set(s.id, i * 100 + j)));
      items.sort((a, b) => (ordre.get(a.denree.cat2) ?? 9999) - (ordre.get(b.denree.cat2) ?? 9999) || a.denree.nom.localeCompare(b.denree.nom, 'fr'));
      let html = '';
      let groupe = null;
      for (const c of [...CATEGORIES, { id: null, nom: 'Sans catégorie', emoji: '📦', groupe: 'Autres' }]) {
        const sub = items.filter((s) => (cat2(s.denree.cat2)?.parent.id ?? null) === c.id);
        if (!sub.length) continue;
        if (c.groupe !== groupe) { groupe = c.groupe; html += `<div class="groupe-titre">${groupe}</div>`; }
        html += `<div class="section"><h3>${picCat(c.id, c.id, c.emoji)} ${c.nom}</h3><div class="grid">${sub.map(tileStock).join('')}</div></div>`;
      }
      setHTML($('#stock-list'), html);
    },
  },

  // ---------- Historique ----------
  historique: {
    shell: () => `<header class="top"><div><h1>Historique</h1><div class="sub" id="hi-sub"></div></div><span id="sync"></span></header>
      <div class="chips" id="hi-src">${[['', 'Toutes'], ['ticket', '🧾 Tickets'], ['manuel', '✋ Manuelles']].map(([k, t]) => `<button class="chip" data-src="${k}">${t}</button>`).join('')}</div>
      <div class="selbar" id="hi-sel" hidden></div>
      <div id="hi-list"></div>`,
    bind() {
      // appui long : mode sélection pour supprimer plusieurs entrées
      let timer = null, appuiLong = false, x0 = 0, y0 = 0;
      const list = $('#hi-list');
      list.addEventListener('pointerdown', (e) => {
        const h = e.target.closest('[data-hist]'); if (!h || ui.sel) return;
        appuiLong = false; x0 = e.clientX; y0 = e.clientY;
        timer = setTimeout(() => { appuiLong = true; vibrate(30); entrerSelection(h.dataset.hist); }, 550);
      });
      const annuler = (e) => { if (timer && (!e || e.type !== 'pointermove' || Math.hypot(e.clientX - x0, e.clientY - y0) > 10)) { clearTimeout(timer); timer = null; } };
      ['pointerup', 'pointercancel', 'pointerleave', 'pointermove'].forEach((t) => list.addEventListener(t, annuler));
      list.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-hist]')) e.preventDefault(); });
      list.onclick = async (e) => {
        if (appuiLong) { appuiLong = false; return; }
        const del = e.target.closest('[data-annuler]');
        if (del) {
          if (await askConfirm('Annuler cette entrée ? Ce qu\'il reste de ses articles sera retiré du stock.', 'Annuler l\'entrée', true)) store.annulerEntree(del.dataset.annuler);
          return;
        }
        const h = e.target.closest('[data-hist]');
        if (!h) return;
        const id = h.dataset.hist;
        if (ui.sel) { ui.sel.has(id) ? ui.sel.delete(id) : ui.sel.add(id); vibrate(10); }
        else ui.open.has(id) ? ui.open.delete(id) : ui.open.add(id);
        VIEWS.historique.update();
      };
      $('#hi-src').onclick = (e) => { const b = e.target.closest('[data-src]'); if (b) { ui.src = b.dataset.src; VIEWS.historique.update(); } };
      $('#hi-sel').onclick = (e) => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const vis = entreesVisibles().map((x) => x.id);
        if (b.dataset.act === 'quitter') sortirSelection();
        if (b.dataset.act === 'tout') { const tout = vis.every((id) => ui.sel.has(id)); vis.forEach((id) => (tout ? ui.sel.delete(id) : ui.sel.add(id))); VIEWS.historique.update(); }
        if (b.dataset.act === 'suppr' && ui.sel.size) supprimerSelection();
      };
    },
    update() {
      $('#sync').innerHTML = syncPill();
      $$('#hi-src .chip').forEach((c) => c.classList.toggle('on', c.dataset.src === (ui.src || '')));
      const toutes = store.entreesTriees();
      const es = entreesVisibles();
      $('#hi-sub').textContent = `${toutes.length} entrée${toutes.length > 1 ? 's' : ''} de stock`;
      const bar = $('#hi-sel');
      bar.hidden = !ui.sel;
      if (ui.sel) {
        const tout = es.length && es.every((x) => ui.sel.has(x.id));
        bar.innerHTML = `<button class="icon" data-act="quitter" aria-label="Quitter la sélection">✕</button><b>${ui.sel.size} sélectionnée${ui.sel.size > 1 ? 's' : ''}</b>
          <button class="link" data-act="tout">${tout ? 'Tout désélectionner' : 'Tout sélectionner'}</button><button class="btn danger" data-act="suppr" ${ui.sel.size ? '' : 'disabled'}>Supprimer</button>`;
      }
      if (!es.length) { setHTML($('#hi-list'), `<div class="empty"><b>Aucune entrée${ui.src ? ' de ce type' : ''}</b>Chaque passage en caisse validé apparaîtra ici, avec les quantités et les prix.</div>`); return; }
      let html = '', mois = '';
      for (const e of es) {
        const m = fmtDate(e.date, { month: 'long', year: 'numeric' });
        if (m !== mois) {
          mois = m;
          const tot = es.filter((x) => fmtDate(x.date, { month: 'long', year: 'numeric' }) === m).reduce((s, x) => s + (x.total || 0), 0);
          html += `<div class="month"><span>${m}</span><span>${tot ? fmtPrix(tot) : ''}</span></div>`;
        }
        const open = !ui.sel && ui.open.has(e.id);
        const src = sourceEntree(e);
        const coche = ui.sel?.has(e.id);
        html += `<div class="hist ${open ? 'open' : ''} ${coche ? 'coche' : ''}">
          <button data-hist="${e.id}">${ui.sel ? `<span class="ck2 ${coche ? 'on' : ''}">${coche ? '✓' : ''}</span>` : ''}<div class="d"><b>${cap(fmtDate(e.date, { weekday: 'long', day: 'numeric', month: 'long' }))}</b>
          <small><span class="src ${src}">${src === 'ticket' ? '🧾 Ticket' : '✋ Manuelle'}</span> ${fmtDate(e.date, { hour: '2-digit', minute: '2-digit' })} · ${e.lignes.length} article${e.lignes.length > 1 ? 's' : ''}${e.magasin?.enseigne ? ` · ${esc(e.magasin.enseigne)}${e.magasin.ville ? ' ' + esc(e.magasin.ville) : ''}` : ''}</small></div>
          <span class="tot">${e.total ? fmtPrix(e.total) : ''}</span>${ui.sel ? '' : '<span class="chev">›</span>'}</button>
          <div class="lines">${e.lignes.map((l) => `<div class="hl"><span class="e">${emoLigne(l)}</span>
            <span class="t">${esc(store.denrees.get(l.denreeId)?.nom || l.nom)}<small>${qteLigne(l)} · ${lieu(l.lieu).court}${l.dlc ? ' · DLC ' + fmtDate(l.dlc) : ''}</small></span>
            <span>${l.prix ? fmtPrix(l.prix) : ''}</span></div>`).join('')}
            <div class="hl"><span class="t"></span><button class="link" data-annuler="${e.id}">Annuler cette entrée</button></div></div></div>`;
      }
      setHTML($('#hi-list'), html);
    },
  },

  // ---------- Courses ----------
  // Uniquement les manquants (sous le seuil) : on les coche en magasin, l'entrée de stock retire la coche.
  courses: {
    shell: () => `<header class="top"><div><h1>Courses</h1><div class="sub" id="co-sub">Manquants du foyer</div></div><span id="sync"></span></header>
      <div id="co-list"></div>`,
    bind() {
      $('#co-list').onclick = (e) => {
        const c = e.target.closest('[data-ck]'); if (c) { store.cocher(c.dataset.ck); vibrate(15); return; }
        const st = e.target.closest('[data-stock]'); if (st) openStock(st.dataset.stock);
      };
    },
    update() {
      $('#sync').innerHTML = syncPill();
      const manq = store.manquants();
      const ligne = (m, coche) => {
        const u = store.uniteDe(m.denree);
        const reste = u === 'u' ? `${num(m.enStock, 1)} u` : `${num(m.enStock, 1)} contenant${m.enStock >= 2 ? 's' : ''}`;
        return `<div class="co-item ${coche ? 'done' : ''}"><button class="co-ck" data-ck="${m.id}" aria-label="${coche ? 'Décocher' : 'Cocher'}"><span class="box">${coche ? '✓' : ''}</span></button>
          <button class="co-t" data-stock="${m.id}"><span class="e">${emo(m.denree)}</span><span class="t"><b>${esc(m.denree.nom)}</b><small>Reste ${reste} · seuil ${num(m.denree.seuil, 1)}${m.manque > 1 ? ` · en prendre ${m.manque}` : ''}</small></span></button></div>`;
      };
      const aFaire = manq.filter((m) => !store.estCoche(m.id));
      const faits = manq.filter((m) => store.estCoche(m.id));
      $('#co-sub').textContent = manq.length ? `${aFaire.length} à acheter${faits.length ? ` · ${faits.length} dans le panier` : ''}` : 'Manquants du foyer';
      setHTML($('#co-list'), manq.length
        ? aFaire.map((m) => ligne(m, false)).join('')
          + (faits.length ? `<div class="month"><span>Dans le panier (${faits.length})</span></div>` + faits.map((m) => ligne(m, true)).join('') : '')
          + '<p class="hint" style="margin:10px 20px">Coche ce que tu prends. À l\'entrée de stock, les denrées rentrées sortent de la liste.</p>'
        : `<div class="empty"><b>Rien ne manque</b>${store.denrees.size ? 'Les denrées avec un stock minimum apparaissent ici dès qu\'elles passent sous leur seuil (fiche de la denrée → Stock minimum).' : 'Renseigne un stock minimum sur tes denrées : sous ce seuil, elles apparaissent ici.'}</div>`);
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
        if (a === 'dlcauto') { prefs.dlcAuto = !prefs.dlcAuto; savePrefs(); setDlcAuto(prefs.dlcAuto); render(); toast(prefs.dlcAuto ? 'Dates automatiques activées' : 'Dates automatiques désactivées'); }
        if (a === 'export') exporter();
        if (a === 'partager') partagerCode();
        if (a === 'rejoindre') rejoindreSheet();
        if (a === 'relais') configRelaisSheet();
        if (a === 'appris') apprentissageSheet();
        if (a === 'notif') basculerNotifs();
        if (a === 'notiftest') testerNotif();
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
      const enLigne = store.backend?.mode === 'firebase';
      const sw = (on) => `<span class="switch ${on ? 'on' : ''}"></span>`;
      setHTML($('#re-body'), `
        <div class="set-title">Compte et synchronisation</div>
        <div class="set">${enLigne
          ? `<div><span>☁️</span><span class="t">Synchronisé<small>${esc(fbUser?.email || '')} · projet ${esc(firebaseConfig?.projectId || '')}</small></span></div><button data-act="logout"><span>🚪</span><span class="t">Se déconnecter</span></button></div>
        <div class="set-title">Foyer</div>
        <div class="set">
          <div><span>🏠</span><span class="t">Code du foyer : <b style="letter-spacing:.06em">${esc(fb.foyer || '…')}</b><small>${fb.membres.length} membre${fb.membres.length > 1 ? 's' : ''} : ${esc(fb.membres.join(', '))}</small></span></div>
          <button data-act="partager"><span>📤</span><span class="t">Partager le code<small>L'autre membre le saisit dans « Rejoindre un foyer »</small></span></button>
          <button data-act="rejoindre"><span>🔑</span><span class="t">Rejoindre un foyer<small>Saisis le code reçu pour partager le même stock</small></span></button></div>
        <div class="set-title">Notifications</div>
        <div class="set">${htmlNotifs()}`
          : `<div><span>⚠️</span><span class="t">Mode local : pas de synchronisation<small>La version en ligne ne contient pas de configuration Firebase (js/firebase-config.js vaut null${firebaseErreur ? ' ou est invalide : ' + esc(firebaseErreur) : ''}). Les données restent sur ce téléphone.</small></span></div>`}</div>
        <div class="set-title">Catalogue</div>
        <div class="set"><button data-act="catalogue"><span>📚</span><span class="t">Denrées<small>${store.denrees.size} denrée${store.denrees.size > 1 ? 's' : ''} · ${store.eans.size} code${store.eans.size > 1 ? 's' : ''}-barres mémorisé${store.eans.size > 1 ? 's' : ''}</small></span><span>›</span></button></div>
        <div class="set-title">Apprentissage des tickets</div>
        <div class="set"><button data-act="appris"><span>🧠</span><span class="t">Alias, abréviations et marques<small>${[...store.denrees.values()].reduce((n, d) => n + (d.alias?.length || 0), 0)} alias · ${store.abreviations.size} abréviation${store.abreviations.size > 1 ? 's' : ''} · ${store.marques.size} marque${store.marques.size > 1 ? 's' : ''} apprise${store.marques.size > 1 ? 's' : ''}</small></span><span>›</span></button></div>
        <div class="set-title">Saisie</div>
        <div class="set">
          <button data-act="relance"><span class="t">Scan en rafale<small>Relance le scanner après chaque article scanné</small></span>${sw(prefs.relance)}</button>
          <button data-act="dlcauto"><span class="t">Dates automatiques<small>DLC, DDM ou DCR estimée selon la denrée, le lieu (frigo, congélateur, placard) et l'état (fermé, ouvert, décongelé). Une date saisie à la main prévaut toujours.</small></span>${sw(prefs.dlcAuto)}</button>
          <button data-act="express"><span class="t">Ajout express<small>Un produit déjà connu s'ajoute directement, sans fiche (prix et DLC modifiables dans le panier)</small></span>${sw(prefs.express)}</button>
        </div>
        <div class="set-title">Sauvegarde</div>
        <div class="set"><button data-act="export"><span>⬇️</span><span class="t">Exporter les données (JSON)</span></button><button data-act="import"><span>⬆️</span><span class="t">Importer une sauvegarde</span></button></div>
        <div class="set-title">À propos</div>
        <div class="set"><div><span class="t">Reflex ${VERSION} · lot 12<small>Produits : Open Food Facts, Open Beauty Facts, Open Products Facts (ODbL) · Denrées brutes : table Ciqual 2025 de l'Anses · Lecture des tickets : Tesseract · Pictogrammes : banque de Noémie</small></span></div></div>`);
    },
  },

  // ---------- Catalogue ----------
  catalogue: {
    shell: () => `<header class="back"><button class="icon" id="ca-back">‹</button><h1>Catalogue</h1></header>
      <div class="search"><input id="ca-q" type="search" placeholder="Chercher une denrée…" autocomplete="off"></div>
      <div style="padding:4px 16px 8px"><button class="btn block" id="ca-new">＋ Nouvelle denrée</button></div>
      <div class="chips" id="ca-filtre" style="padding-top:0"></div>
      <div id="ca-list" style="padding:0 16px"></div>`,
    bind() {
      $('#ca-back').onclick = () => { ui.sub = null; render(); };
      const q = $('#ca-q'); q.value = ui.catQ;
      q.oninput = () => { ui.catQ = q.value; VIEWS.catalogue.update(); };
      $('#ca-new').onclick = () => editDenree(null);
      $('#ca-list').onclick = (e) => {
        const ic = e.target.closest('[data-ico-den]');
        if (ic) { const id = ic.dataset.icoDen; const d = store.denrees.get(id); return choisirIcone(d.nom, (f) => fixerIcone(id, f)); }
        const t = e.target.closest('[data-den]'); if (t) editDenree(t.dataset.den);
      };
      $('#ca-filtre').onclick = (e) => { if (e.target.closest('[data-doute]')) { ui.catDoute = !ui.catDoute; VIEWS.catalogue.update(); } };
    },
    update() {
      const q = norm(ui.catQ);
      const nDoute = [...store.denrees.values()].filter((d) => d.iconeDoute).length;
      if (!nDoute) ui.catDoute = false;
      setHTML($('#ca-filtre'), nDoute ? `<button class="chip ${ui.catDoute ? 'on' : ''}" data-doute>❓ Icônes à choisir (${nDoute})</button>` : '');
      const ds = [...store.denrees.entries()].map(([id, d]) => ({ id, ...d })).filter((d) => (!q || correspondA(d, q)) && (!ui.catDoute || d.iconeDoute)).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
      if (!ds.length) { setHTML($('#ca-list'), '<div class="empty">Aucune denrée. Elles se créent toutes seules à la première entrée de stock.</div>'); return; }
      let html = '';
      for (const c of [...CATEGORIES, { id: null, nom: 'Sans catégorie' }]) {
        const sub = ds.filter((d) => (cat2(d.cat2)?.parent.id ?? null) === c.id);
        if (!sub.length) continue;
        html += `<div class="group-title">${c.nom}</div><div class="list">${sub.map((d) => {
          const lots = store.lotsDe(d.id).filter((l) => l.qte > 0);
          const tot = lots.length ? fmtQte(agreger(d, lots).total, store.uniteDe(d)) : '—';
          return `<button class="item" data-den="${d.id}"><span class="e" ${d.iconeDoute ? `data-ico-den="${d.id}"` : ''}>${emo(d)}</span><span class="t"><b>${esc(d.nom)}</b><small>${cat2(d.cat2)?.nom || ''} · ${d.mode === 'unite' ? `à l'unité (${d.poidsUnitaire || '?'} g)` : 'au contenant'}</small></span><span class="r">${tot}</span></button>`;
        }).join('')}</div>`;
      }
      setHTML($('#ca-list'), html);
    },
  },
};

// ---------- Historique : source et sélection ----------
const sourceEntree = (e) => e.source || (e.magasin?.enseigne || e.lignes?.some((l) => l.libelle) ? 'ticket' : 'manuel');
const entreesVisibles = () => store.entreesTriees().filter((e) => !ui.src || sourceEntree(e) === ui.src);
let selH = null;
function entrerSelection(id) {
  ui.sel = new Set([id]);
  selH = pushLayer(() => { selH = null; ui.sel = null; VIEWS.historique.update(); });
  VIEWS.historique.update();
}
function sortirSelection() {
  ui.sel = null; killLayer(selH); selH = null;
  if (mounted === 'historique') VIEWS.historique.update();
}
function supprimerSelection() {
  const ids = [...ui.sel];
  const n = ids.length;
  const lots = [...store.lots.values()].filter((l) => ids.includes(l.entreeId) && l.qte > 0).length;
  openSheet((s) => {
    s.el.innerHTML = `<div class="sheet-head"><span class="e">🗑️</span><div><h2>Supprimer ${n} entrée${n > 1 ? 's' : ''}</h2><small>de l'historique</small></div></div>
      ${lots ? `<div class="card"><p style="margin:0;font-size:15px;line-height:1.45">${lots} lot${lots > 1 ? 's' : ''} issu${lots > 1 ? 's' : ''} de ces entrées ${lots > 1 ? 'sont' : 'est'} encore en stock.</p></div>` : ''}
      <div class="list" style="gap:10px">
        ${lots ? '<button class="btn danger block" data-m="stock">Supprimer et retirer du stock</button>' : ''}
        <button class="btn ${lots ? '' : 'danger'} block" data-m="hist">${lots ? 'Supprimer l\'historique seulement' : 'Supprimer'}</button>
        <button class="btn block" data-m="non">Annuler</button></div>`;
    s.el.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => {
      const m = b.dataset.m;
      s.close();
      if (m === 'non') return;
      store.supprimerEntrees(ids, m === 'stock');
      sortirSelection();
      toast(`${n} entrée${n > 1 ? 's' : ''} supprimée${n > 1 ? 's' : ''}`);
    }; });
  });
}

function tileStock(s) {
  const d = s.denree;
  const pct = Math.round(s.jauge * 100);
  const badge = s.unite !== 'u' && s.nbContenants > 1 ? `×${s.nbContenants}` : '';
  const j = joursAvant(s.dlcMin);
  const ty = s.dlcType || 'DLC';
  const dlc = j !== null && j <= 3 ? `<span class="dlc">${j < 0 ? (ty === 'DLC' ? 'Périmé' : `${ty} passée`) : j === 0 ? `${ty} aujourd'hui` : `${ty} J-${j}`}</span>` : '';
  return `<button class="tile" data-den="${s.id}"><div class="jar"><div class="fill ${!s.total && s.entames ? 'unk' : s.jauge < 0.25 ? 'low' : ''}" style="height:${pct}%"></div>
    <span class="emo">${emo(d)}</span>${badge ? `<span class="badge">${badge}</span>` : ''}</div>
    <div class="nm">${esc(d.nom)}</div><div class="qt">${s.total ? fmtQte(s.total, s.unite) + (s.entames ? ' + entamé' : '') : 'Entamé'}</div>${dlc}${manquantsIds.has(s.id) ? '<span class="manq">Sous le seuil</span>' : ''}</button>`;
}

function qteLigne(l) {
  if (l.entame) return (l.mode === 'unite' ? `${num(l.nb, 1)} u` : `${l.nb} × ${fmtQte(l.contenance, l.unite)}`) + ' · entamé';
  if (l.mode === 'unite') return `${num(l.nb, 1)} u${l.poids ? ` · ${l.poidsPese ? '' : '≈ '}${fmtQte(l.poids, 'g')}` : ''}`;
  return `${l.nb} × ${fmtQte(l.contenance, l.unite)}`;
}

// =====================================================================
// Feuilles, confirmations, toasts, bouton retour Android
// =====================================================================
const sheets = [];
// Remplace le contenu seulement s'il a changé (évite les clignotements lors des synchronisations)
function setHTML(el, html) {
  if (el._html === html) return false;
  el.innerHTML = html; el._html = html;
  return true;
}
// Bouton retour Android : chaque couche ouverte par l'utilisateur (entrée de stock, niveau de catégorie,
// recherche, feuille, scanner) pousse sa propre entrée d'historique, au moment du geste. « Retour » ferme la couche
// du dessus. Une couche fermée autrement (bouton, languette, validation) est retirée de l'historique aussitôt.
const hist = [];
const enAttente = [];   // couches ouvertes pendant un retour programmé : poussées une fois celui-ci terminé
let retoursProgrammes = 0, nettoyagePrevu = false;
function pousser(h) { hist.push(h); history.pushState({ reflex: hist.length }, ''); }
function pushLayer(close) {
  const h = { close, alive: true };
  if (retoursProgrammes) enAttente.push(h); else pousser(h);
  return h;
}
// Retire du sommet de l'historique les entrées des couches déjà fermées
function nettoyer() {
  nettoyagePrevu = false;
  if (retoursProgrammes) { nettoyagePrevu = true; return; }
  let n = 0;
  while (n < hist.length && !hist[hist.length - 1 - n].alive) n++;
  if (n) { hist.splice(-n); retoursProgrammes++; history.go(-n); return; }
  enAttente.splice(0).forEach(pousser);
}
function killLayer(h) {
  if (!h || !h.alive) return;
  h.alive = false;
  const i = enAttente.indexOf(h);
  if (i >= 0) { enAttente.splice(i, 1); return; }
  if (!nettoyagePrevu) { nettoyagePrevu = true; queueMicrotask(nettoyer); }
}
window.addEventListener('popstate', (e) => {
  if (retoursProgrammes) { retoursProgrammes--; if (!retoursProgrammes) nettoyer(); return; }
  const d = e.state?.reflex || 0;
  if (d > hist.length) return;
  // on détache d'abord les couches dépilées : leur fermeture peut en ouvrir d'autres (confirmation)
  const fermees = hist.splice(d).reverse();
  for (const h of fermees) if (h.alive) { h.alive = false; h.close(); }
  nettoyer();
});

// Feuille : glisser la languette vers le bas, la toucher, toucher à côté ou faire « retour » la ferme complètement
function openSheet(build) {
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  const wrap = document.createElement('div');
  wrap.className = 'sheet';
  const grip = document.createElement('button');
  grip.className = 'grip';
  grip.setAttribute('aria-label', 'Fermer');
  const el = document.createElement('div');
  el.className = 'sheet-body';
  wrap.append(grip, el);
  bg.appendChild(wrap);
  $('#sheets').appendChild(bg);
  grip.onclick = () => s.close();
  let y0 = null, dy = 0;
  const start = (y) => { y0 = y; dy = 0; wrap.style.transition = 'none'; };
  const move = (y) => { if (y0 === null) return; dy = y - y0; if (dy > 0) wrap.style.transform = `translateY(${dy}px)`; };
  const end = () => {
    if (y0 === null) return;
    wrap.style.transition = '';
    if (dy > 70) { wrap.style.transform = 'translateY(100%)'; setTimeout(() => s.close(), 150); }
    else wrap.style.transform = '';
    y0 = null;
  };
  grip.addEventListener('touchstart', (e) => start(e.touches[0].clientY), { passive: true });
  grip.addEventListener('touchmove', (e) => move(e.touches[0].clientY), { passive: true });
  grip.addEventListener('touchend', end);
  const s = {
    el, refresh: null, onClose: null,
    close(fromPop) {
      if (!bg.isConnected) return;
      bg.remove(); sheets.splice(sheets.indexOf(s), 1);
      if (!fromPop) killLayer(s.h);
      s.onClose?.();
    },
  };
  bg.addEventListener('click', (e) => { if (e.target === bg) s.close(); });
  sheets.push(s);
  s.h = pushLayer(() => s.close(true));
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
      const lots = store.lotsDe(id).filter((l) => l.qte > 1e-6).map((l) => ({ ...l, dx: store.dlcLot(l) })).sort((a, b) => (a.dx?.date || '9').localeCompare(b.dx?.date || '9') || (a.dateEntree || '').localeCompare(b.dateEntree || ''));
      const a = agreger(d, lots);
      const u = a.unite;
      const base = a.contenance || lots[0]?.contenance || d.contenanceDefaut || 500;
      const chips = u === 'u'
        ? [[1, '−1'], [2, '−2'], [0.5, '−½'], [3, '−3']]
        : [[50, '−50 ' + u], [100, '−100 ' + u], [250, '−250 ' + u], [base / 2, `−½ (${fmtQte(base / 2, u)})`], [base, `−1 entier (${fmtQte(base, u)})`]];
      const vus = new Set();
      const chipsU = chips.reverse().filter(([q]) => q > 0 && q <= a.total + 1e-6 && !vus.has(q) && vus.add(q)).reverse();
      if (!setHTML(s.el, `
        <div class="sheet-head"><button class="e ico-btn" data-chico title="Changer l'icône">${emo(d)}</button><div><h2>${esc(d.nom)}</h2><small>${chemin(d.cat2)}${d.iconeDoute ? ' · <b style="color:var(--warn)">icône à choisir</b>' : ''}</small></div><button class="icon" data-edit title="Modifier la denrée">✎</button></div>
        <div class="card"><div class="big-total">${a.total || !a.entames ? fmtQte(a.total, u) : 'Entamé'}${a.total && a.entames ? ` <small style="font-size:15px;font-weight:600">+ ${a.entames} entamé${a.entames > 1 ? 's' : ''}</small>` : ''}</div>
          <small style="color:var(--mute)">${a.total ? (u === 'u' ? `${lots.filter((l) => !l.entame).length} lot${lots.length > 1 ? 's' : ''}` : `${a.nbContenants - a.entames} contenant${a.nbContenants - a.entames > 1 ? 's' : ''}${a.jauge < 1 ? ` · entamé à ${Math.round(a.jauge * 100)} %` : ''}`) : a.entames ? 'Quantité inconnue : à sortir du stock une fois terminé' : 'Épuisé'}</small></div>
        ${a.total || a.entames ? `<div class="card"><h4>Retirer du stock</h4>
          ${a.total ? `<div class="wrap">${chipsU.map(([q, t]) => `<button class="chip" data-out="${q}">${t}</button>`).join('')}</div>
          <div class="row" style="margin-top:10px"><div class="unit-in grow"><input id="out-q" inputmode="decimal" placeholder="Quantité"><span style="align-self:center;color:var(--mute)">${u}</span></div><button class="btn primary" data-out-custom>Retirer</button></div>` : ''}
          <button class="link" data-fini style="margin-top:10px">Tout est fini</button></div>
        <div class="card"><div class="row" style="margin-bottom:6px"><h4 class="grow" style="margin:0">Lots</h4><button class="link" data-move>Tout déplacer</button></div>${lots.map((l) => {
          if (l.entame) return `<div class="lot"><span class="mini-jar unk"><i style="height:50%"></i></span><span class="t">Entamé · quantité inconnue<small>${lieu(l.lieu).emoji} ${lieu(l.lieu).court}${l.dx ? ' · ' + texteDlc(l.dx) : ''} · entré le ${fmtDate(l.dateEntree)}</small></span><button class="chip small" data-finlot="${l.id}">Terminé</button></div>`;
          const pct = Math.round((u === 'u' ? l.qte / l.qteInit : ((l.qte % l.contenance) || l.contenance) / l.contenance) * 100);
          const j = joursAvant(l.dx?.date);
          const dlc = l.dx ? ` · ${texteDlc(l.dx)}${j !== null && j <= 3 ? ` <b style="color:var(--bad)">(${j < 0 ? 'dépassée' : 'J-' + j})</b>` : ''}` : '';
          const desc = u === 'u' ? `${fmtQte(l.qte, 'u')} sur ${num(l.qteInit, 1)}` : `${fmtQte(l.qte, u)} · ${Math.ceil(l.qte / l.contenance - 1e-6)} × ${fmtQte(l.contenance, u)}`;
          return `<button class="lot" data-lot="${l.id}"><span class="mini-jar"><i style="height:${pct}%"></i></span><span class="t">${desc}<small>${lieu(l.lieu).emoji} ${lieu(l.lieu).court}${dlc} · entré le ${fmtDate(l.dateEntree)}${l.prix ? ' · ' + fmtPrix(l.prix) : ''}</small></span><span>›</span></button>`;
        }).join('')}</div>` : ''}
        <div class="card"><div class="row"><span class="grow" style="font-size:14px">Stock minimum : <b>${d.seuil ? `${num(d.seuil, 1)} ${u === 'u' ? 'unité' + (d.seuil > 1 ? 's' : '') : 'contenant' + (d.seuil > 1 ? 's' : '')}` : 'aucun'}</b>
          ${manquantsIds.has(id) ? ' <span class="tag">Sous le seuil</span>' : ''}</span><button class="link" data-seuil>Modifier</button></div></div>
        <div class="actions"><button class="btn" data-fix>Corriger</button>${a.total ? '<button class="btn danger" data-perte>Perte…</button>' : a.entames ? '<button class="btn danger" data-perte>Perte…</button>' : ''}<button class="btn" data-close>Fermer</button></div>`)) return;
      s.el.querySelector('[data-close]').onclick = () => s.close();
      s.el.querySelector('[data-seuil]').onclick = () => editDenree(id);
      const bp = s.el.querySelector('[data-perte]'); if (bp) bp.onclick = () => perteSheet(id);
      s.el.querySelector('[data-edit]').onclick = () => editDenree(id);
      s.el.querySelector('[data-chico]').onclick = () => choisirIcone(d.nom, (f) => fixerIcone(id, f));
      s.el.querySelector('[data-fix]').onclick = () => corrigerSheet(id);
      s.el.querySelectorAll('[data-out]').forEach((b) => { b.onclick = () => doSortie(id, parseFloat(b.dataset.out)); });
      s.el.querySelector('[data-fini]')?.addEventListener('click', () => {
        const snap = store.lotsDe(id).filter((l) => l.qte > 1e-6);
        const q = store.terminer(id);
        vibrate(20);
        toast(`${d.nom} : sorti du stock`, 'Annuler', () => store.restaurer(snap, id, q));
      });
      s.el.querySelectorAll('[data-finlot]').forEach((b) => { b.onclick = () => {
        const l = store.lots.get(b.dataset.finlot);
        store.terminerLot(b.dataset.finlot); vibrate(20);
        if (l) toast(`${d.nom} entamé : terminé`, 'Annuler', () => store.restaurer([{ id: b.dataset.finlot, ...l }], id, l.qte));
      }; });
      const cust = s.el.querySelector('[data-out-custom]');
      if (cust) cust.onclick = () => { const q = parseNum($('#out-q').value); if (q > 0) doSortie(id, q); };
      s.el.querySelectorAll('[data-lot]').forEach((b) => { b.onclick = () => editLot(b.dataset.lot); });
      s.el.querySelector('[data-move]')?.addEventListener('click', () => deplacerSheet(id));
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

const MOTIFS = [['perime', 'Périmé'], ['abime', 'Abîmé'], ['jete', 'Jeté'], ['autre', 'Autre']];
function perteSheet(id, qteDefaut) {
  const d = store.denrees.get(id);
  const u = store.uniteDe(d);
  const lots = store.lotsDe(id).filter((l) => l.qte > 0);
  const a = agreger(d, lots);
  const f = { q: qteDefaut ?? a.total, motif: 'perime', tout: qteDefaut === undefined };
  openSheet((s) => {
    const draw = () => {
      const base = a.contenance || lots[0]?.contenance || 1;
      const chips = [[a.total, 'Tout', true], ...(u === 'u' ? [[1, '1'], [0.5, '½']] : [[base, `1 contenant (${fmtQte(base, u)})`], [base / 2, '½ contenant']])].filter(([q]) => q > 0 && q <= a.total + 1e-6);
      s.el.innerHTML = `<div class="sheet-head"><span class="e">${emo(d)}</span><div><h2>Déclarer une perte</h2><small>${esc(d.nom)} · ${fmtQte(a.total, u)} en stock</small></div></div>
        <div class="card"><div class="field"><span>Motif</span><div class="seg">${MOTIFS.map(([k, t]) => `<button type="button" data-motif="${k}" class="${k === f.motif ? 'on' : ''}">${t}</button>`).join('')}</div></div>
        <div class="field"><span>Quantité perdue (${u === 'u' ? 'unités' : u})</span><div class="wrap" style="margin-bottom:8px">${chips.map(([q, t, tout]) => `<button type="button" class="chip small ${(tout ? f.tout : !f.tout && Math.abs(q - f.q) < 1e-6) ? 'on' : ''}" data-q="${q}" ${tout ? 'data-tout' : ''}>${t}${tout && a.entames ? ' (entamés compris)' : ''}</button>`).join('')}</div>
        <input id="pe-q" inputmode="decimal" value="${num(f.q, 3).replace(/\s/g, '')}"></div>
        <p class="hint">Les pertes sont comptées à part : elles ne faussent pas les statistiques de consommation.</p></div>
        <div class="actions"><button class="btn" data-n>Retour</button><button class="btn danger" data-y>Retirer du stock</button></div>`;
      const keep = () => { const v = parseNum($('#pe-q').value) || 0; if (Math.abs(v - f.q) > 1e-6) f.tout = false; f.q = v; };
      s.el.querySelectorAll('[data-motif]').forEach((b) => { b.onclick = () => { keep(); f.motif = b.dataset.motif; draw(); }; });
      s.el.querySelectorAll('[data-q]').forEach((b) => { b.onclick = () => { f.q = +b.dataset.q; f.tout = b.hasAttribute('data-tout'); draw(); }; });
      s.el.querySelector('[data-n]').onclick = () => s.close();
      s.el.querySelector('[data-y]').onclick = () => {
        keep();
        if (!(f.q > 0) && !f.tout) return toast('Quantité invalide');
        const snap = store.lotsDe(id).filter((l) => l.qte > 1e-6);
        const pris = f.tout ? store.terminer(id, 'perte', f.motif) : store.sortie(id, f.q, 'perte', f.motif);
        s.close();
        toast(`Perte : −${fmtQte(pris, u)} · ${d.nom}`, 'Annuler', () => store.restaurer(snap, id, pris));
      };
    };
    draw();
  });
}

// Produits à consommer vite (DLC dépassée ou sous 3 jours, puis la semaine)
function dlcSheet() {
  openSheet((s) => {
    const draw = () => {
      const al = store.alertesDlc(7);
      if (!al.length) { s.el.innerHTML = '<div class="sheet-head"><span class="e">✅</span><div><h2>Rien ne presse</h2><small>Aucune date dans les 7 prochains jours</small></div></div>'; return; }
      const grp = [['Date dépassée', (j) => j < 0], ['Aujourd\'hui et demain', (j) => j >= 0 && j <= 1], ['Sous 3 jours', (j) => j > 1 && j <= 3], ['Cette semaine', (j) => j > 3]];
      s.el.innerHTML = `<div class="sheet-head"><span class="e">⏳</span><div><h2>À consommer vite</h2><small>${al.length} lot${al.length > 1 ? 's' : ''} concerné${al.length > 1 ? 's' : ''}</small></div></div>`
        + grp.map(([t, f]) => {
          const ls = al.filter((l) => f(l.jours));
          if (!ls.length) return '';
          return `<div class="group-title">${t}</div><div class="list">${ls.map((l) => {
            const d = store.denrees.get(l.denreeId); if (!d) return '';
            return `<div class="item"><span class="e">${emo(d)}</span><button class="t" data-den="${l.denreeId}" style="text-align:left"><b>${esc(d.nom)}</b><small>${fmtQte(l.qte, l.unite)} · ${lieu(l.lieu).court} · ${texteDlc(l.dlcInfo, true)}</small></button>
              ${l.jours < 0 ? `<button class="chip small" data-perte="${l.denreeId}" data-q="${l.qte}">Perte</button>` : `<span class="tag ${l.jours <= 1 ? 'bad' : ''}">${l.jours === 0 ? 'Aujourd\'hui' : 'J-' + l.jours}</span>`}</div>`;
          }).join('')}</div>`;
        }).join('');
      s.el.querySelectorAll('[data-den]').forEach((b) => { b.onclick = () => openStock(b.dataset.den); });
      s.el.querySelectorAll('[data-perte]').forEach((b) => { b.onclick = () => perteSheet(b.dataset.perte, +b.dataset.q); });
    };
    s.refresh = draw;
    draw();
  });
}

// ---------- Fusion de deux denrées ----------
function fusionSheet(src, apres) {
  const a = store.denrees.get(src);
  if (!a) return;
  openSheet((s) => {
    const premier = norm(a.nom).split(/\s+/).find((t) => t.length >= 3) || '';
    const draw = (q) => {
      const nq = norm(q);
      const proches = [...store.denrees.entries()].filter(([id, d]) => id !== src && (!nq || norm(d.nom).includes(nq) || (d.alias || []).some((x) => norm(x).includes(nq))))
        .sort((x, y) => (y[1].cat2 === a.cat2) - (x[1].cat2 === a.cat2) || x[1].nom.localeCompare(y[1].nom, 'fr')).slice(0, 30);
      s.el.querySelector('#fu-list').innerHTML = proches.length
        ? `<div class="list">${proches.map(([id, d]) => `<button class="item" data-d="${id}"><span class="e">${emo(d)}</span><span class="t"><b>${esc(d.nom)}</b><small>${chemin(d.cat2)}${d.seuil ? ' · seuil ' + num(d.seuil, 1) : ''}</small></span></button>`).join('')}</div>`
        : '<p class="hint" style="margin:12px 20px">Aucune denrée ne correspond.</p>';
      s.el.querySelectorAll('[data-d]').forEach((b) => { b.onclick = async () => {
        const dst = b.dataset.d, bd = store.denrees.get(dst);
        const nLots = store.lotsDe(src).filter((l) => l.qte > 0).length;
        const conv = store.uniteDe(a) !== store.uniteDe(bd);
        const msg = `Fusionner « ${a.nom} » dans « ${bd.nom} » ?${nLots ? ` ${nLots} lot${nLots > 1 ? 's' : ''} ${nLots > 1 ? 'passent' : 'passe'} sur « ${bd.nom} »${conv ? ` (${store.uniteDe(bd) === 'u' ? 'converti en unités' : 'converti au poids'})` : ''}.` : ''} « ${a.nom} » devient un alias de « ${bd.nom} ».`;
        if (!await askConfirm(msg, 'Fusionner')) return;
        const n = store.fusionner(src, dst);
        s.close(); apres?.();
        toast(`Fusionné dans « ${bd.nom} »${n ? ` · ${n} lot${n > 1 ? 's' : ''}` : ''}`);
        setTimeout(() => openStock(dst), 150);
      }; });
    };
    s.el.innerHTML = `<div class="sheet-head"><span class="e">🔗</span><div><h2>Fusionner « ${esc(a.nom)} »</h2><small>Dans quelle denrée ?</small></div></div>
      <div class="search" style="margin:0 0 8px"><input id="fu-q" type="search" placeholder="Chercher une denrée…" autocomplete="off" value="${esc(premier)}"></div><div id="fu-list"></div>`;
    const inp = s.el.querySelector('#fu-q');
    inp.oninput = () => draw(inp.value);
    draw(premier);
  });
}

// ---------- Repas envoyés par Macroc ----------
function demandesSheet() {
  const dems = store.demandesEnAttente();
  if (!dems.length) return toast('Aucun repas en attente');
  if (dems.length === 1) return demandeSheet(dems[0].id);
  openSheet((s) => {
    const draw = () => {
      const ds = store.demandesEnAttente();
      if (!ds.length) return s.close();
      s.el.innerHTML = `<div class="sheet-head"><span class="e">🍽️</span><div><h2>Repas à sortir du stock</h2><small>${ds.length} envoi${ds.length > 1 ? 's' : ''} depuis Macroc</small></div></div>
        <div class="list">${ds.map((x) => `<button class="item" data-dem="${x.id}"><span class="e">🍽️</span><span class="t"><b>${esc(nomsRepas(x))}</b><small>${esc(x.nomAuteur || 'Macroc')} · envoyé le ${fmtDate(x.date, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${(x.lignes || []).length} aliment${(x.lignes || []).length > 1 ? 's' : ''}</small></span><span class="chev">›</span></button>`).join('')}</div>`;
      s.el.querySelectorAll('[data-dem]').forEach((b) => { b.onclick = () => demandeSheet(b.dataset.dem); });
    };
    s.refresh = draw;
    draw();
  });
}
const nomsRepas = (x) => {
  const rs = x.repas || [];
  if (!rs.length) return 'Repas';
  const dates = [...new Set(rs.map((r) => r.date).filter(Boolean))];
  return dates.length <= 1 ? rs.map((r) => r.nom).join(', ') + (dates[0] ? ' · ' + fmtDate(dates[0]) : '') : rs.map((r) => `${r.nom} ${fmtDate(r.date)}`).join(', ');
};

function demandeSheet(id) {
  const dem = { id, ...store.demandes.get(id) };
  if (!dem.lignes) return;
  const props = store.proposerSorties(dem).map((p) => ({ ...p, inclus: !!p.denreeId && p.qte > 0 }));
  const via = { ciqual: 'Ciqual', ean: 'code-barres', nom: 'nom' };
  openSheet((s) => {
    const keep = () => s.el.querySelectorAll('[data-q]').forEach((inp) => { const p = props[+inp.dataset.q]; const v = parseNum(inp.value); if (v !== null) p.qte = v; });
    const draw = () => {
      const groupes = (dem.repas?.length ? dem.repas : [{ id: undefined, nom: 'Repas' }]).map((r) => [r, props.filter((p) => dem.repas?.length ? p.ligne.repasId === r.id : true)]);
      const orphelins = dem.repas?.length ? props.filter((p) => !dem.repas.some((r) => r.id === p.ligne.repasId)) : [];
      if (orphelins.length) groupes.push([{ nom: 'Autres' }, orphelins]);
      const n = props.filter((p) => p.inclus && p.denreeId && p.qte > 0).length;
      const ligne = (p) => {
        const d = p.denreeId && store.denrees.get(p.denreeId);
        const lg = p.ligne;
        const demande = `${num(lg.quantite, 1)} ${lg.unite === 'portion' ? 'portion' + (lg.quantite > 1 ? 's' : '') : lg.unite || 'g'}`;
        if (!d) return `<div class="dm-l off"><div class="dm-src"><b>${esc(lg.nom)}</b><small>${demande} · pas trouvé en stock</small></div><button class="chip small" data-choix="${p.i}">Choisir</button></div>`;
        const u = p.unite;
        return `<div class="dm-l ${p.inclus ? '' : 'off'}">
          <button class="co-ck" data-inc="${p.i}" aria-label="Inclure"><span class="box">${p.inclus ? '✓' : ''}</span></button>
          <div class="dm-src"><b>${esc(lg.nom)}</b><small>${demande} dans Macroc</small>
            <button class="dm-den" data-choix="${p.i}"><span class="e">${emo(d)}</span>${esc(d.nom)} <span class="src">${via[p.via] || 'choisi'}</span></button>
            <small>${p.cuit ? 'pesé cuit → sec ÷ 2,5 · ' : ''}${u === 'u' ? `${num(p.dispo, 1)} u` : fmtQte(p.dispo, u)} en stock${p.qte > p.dispo + 1e-6 ? ' · <b style="color:var(--bad)">pas assez</b>' : ''}</small></div>
          <label class="dm-q"><input data-q="${p.i}" inputmode="decimal" value="${num(p.qte, 2).replace(/\s/g, '')}"><span>${u === 'u' ? 'u' : u}</span></label></div>`;
      };
      s.el.innerHTML = `<div class="sheet-head"><span class="e">🍽️</span><div><h2>${esc(nomsRepas(dem))}</h2><small>Envoyé par ${esc(dem.nomAuteur || 'Macroc')} le ${fmtDate(dem.date, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</small></div></div>
        ${groupes.map(([r, ps]) => ps.length ? `<div class="group-title">${esc(r.nom)}${r.date ? ' · ' + fmtDate(r.date, { weekday: 'short', day: 'numeric', month: 'short' }) : ''}</div><div class="card dm">${ps.map(ligne).join('')}</div>` : '').join('')}
        <p class="hint" style="margin:6px 20px">Reflex propose la denrée en stock (code Ciqual, code-barres, puis nom) et convertit la quantité. Corrige ce qui ne va pas avant de valider.</p>
        <div class="actions"><button class="btn danger" data-ref>Refuser</button><button class="btn primary" data-ok ${n ? '' : 'disabled'}>Sortir ${n} aliment${n > 1 ? 's' : ''}</button></div>`;
      s.el.querySelectorAll('[data-inc]').forEach((b) => { b.onclick = () => { keep(); const p = props[+b.dataset.inc]; p.inclus = !p.inclus; draw(); }; });
      s.el.querySelectorAll('[data-q]').forEach((inp) => { inp.onchange = () => { keep(); draw(); }; });
      s.el.querySelectorAll('[data-choix]').forEach((b) => { b.onclick = () => { keep(); choisirEnStock(props[+b.dataset.choix].ligne.nom, (did) => {
        const p = props[+b.dataset.choix];
        const disp = store.lotsDe(did).filter((l) => !l.entame).reduce((t, l) => t + l.qte, 0);
        Object.assign(p, store.quantitePour(did, p.ligne, disp), { denreeId: did, via: 'choisi', dispo: disp, inclus: true });
        draw();
      }); }; });
      s.el.querySelector('[data-ref]').onclick = async () => {
        if (!await askConfirm('Refuser cet envoi ? Rien ne sortira du stock.', 'Refuser', true)) return;
        store.traiterDemande(id, [], 'refusee', prenomMoi()); s.close(); toast('Envoi refusé');
      };
      s.el.querySelector('[data-ok]').onclick = () => {
        keep();
        const sorties = props.filter((p) => p.inclus && p.denreeId && p.qte > 0).map((p) => ({ denreeId: p.denreeId, qte: p.qte, apprendre: p.via === 'choisi' ? p.ligne.nom : undefined }));
        const nb = store.traiterDemande(id, sorties, 'validee', prenomMoi());
        s.close(); vibrate(20); toast(`${nb} aliment${nb > 1 ? 's' : ''} sorti${nb > 1 ? 's' : ''} du stock`);
      };
    };
    // envoi traité sur un autre téléphone pendant la relecture
    s.refresh = () => { if (store.demandes.get(id)?.statut !== 'attente') { s.close(); toast('Envoi déjà traité'); } };
    draw();
  });
}
const prenomMoi = () => (fbUser?.displayName || fbUser?.email || '').split(/[ @]/)[0] || undefined;

// Choix d'une denrée présente en stock
function choisirEnStock(nom, cb) {
  openSheet((s) => {
    const premier = norm(nom).split(/\s+/).find((t) => t.length >= 3) || '';
    const draw = (q) => {
      const nq = norm(q);
      const ds = store.stock('').filter((a) => !nq || norm(a.denree.nom).includes(nq)).slice(0, 30);
      s.el.querySelector('#cs-list').innerHTML = ds.length
        ? `<div class="list">${ds.map((a) => `<button class="item" data-d="${a.id}"><span class="e">${emo(a.denree)}</span><span class="t"><b>${esc(a.denree.nom)}</b><small>${chemin(a.denree.cat2)}</small></span></button>`).join('')}</div>`
        : '<p class="hint" style="margin:12px 20px">Aucune denrée en stock ne correspond.</p>';
      s.el.querySelectorAll('[data-d]').forEach((b) => { b.onclick = () => { s.close(); cb(b.dataset.d); }; });
    };
    s.el.innerHTML = `<div class="sheet-head"><span class="e">🔎</span><div><h2>Quelle denrée ?</h2><small>Pour « ${esc(nom)} »</small></div></div>
      <div class="search" style="margin:0 0 8px"><input id="cs-q" type="search" placeholder="Chercher dans le stock…" autocomplete="off" value="${esc(premier)}"></div><div id="cs-list"></div>`;
    const inp = s.el.querySelector('#cs-q');
    inp.oninput = () => draw(inp.value);
    draw(premier);
  });
}

// Déplace tout le stock d'une denrée (et son lieu par défaut) vers un autre lieu
function deplacerSheet(id) {
  const d = store.denrees.get(id);
  openSheet((s) => {
    s.el.innerHTML = `<div class="sheet-head"><span class="e">${emo(d)}</span><div><h2>Tout déplacer</h2><small>${esc(d.nom)} : tous les lots et le lieu par défaut</small></div></div>
      <div class="list">${LIEUX.map((x) => `<button class="item" data-l="${x.id}"><span class="e">${x.emoji}</span><span class="t"><b>${x.nom}</b></span></button>`).join('')}</div>`;
    s.el.querySelectorAll('[data-l]').forEach((b) => { b.onclick = () => {
      const l = b.dataset.l;
      const n = store.deplacer(id, l);
      if (d.lieu !== l) store.saveDenree(id, { ...d, lieu: l });
      s.close();
      toast(`${d.nom} : ${n} lot${n > 1 ? 's' : ''} déplacé${n > 1 ? 's' : ''} vers ${lieu(l).nom}`);
    }; });
  });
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
  const f = { lieu: l.lieu, dlc: l.dlc || '', ouvert: estOuvert(l), qte: num(l.qte, 3).replace(/\s/g, '') };
  openSheet((s) => {
    const draw = () => {
      // date automatique telle qu'elle serait avec le lieu et l'état choisis
      const essai = { ...l, lieu: f.lieu, dlc: undefined };
      if (f.lieu !== l.lieu) { essai.lieuDepuis = new Date().toISOString(); essai.decongele = l.lieu === 'congel' && f.lieu !== 'congel' ? true : f.lieu === 'congel' ? undefined : l.decongele; }
      if (f.ouvert && !l.entame) essai.ouvertLe = l.ouvertLe || new Date().toISOString(); else if (!l.entame) delete essai.ouvertLe;
      const auto = prefs.dlcAuto ? dlcAuto(essai, d) : null;
      s.el.innerHTML = `<div class="sheet-head"><span class="e">${emo(d)}</span><div><h2>Lot de ${esc(d.nom)}</h2><small>Entré le ${fmtDate(l.dateEntree, { day: 'numeric', month: 'long', year: 'numeric' })}${l.prix ? ' · ' + fmtPrix(l.prix) : ''}</small></div></div>
        <div class="card"><label class="field"><span>Restant (${u === 'u' ? 'unités' : u})</span><input id="lo-q" inputmode="decimal" value="${esc(f.qte)}"></label>
        <div class="field"><span>Lieu</span>${segLieu(f.lieu)}</div>
        ${l.entame ? '' : `<div class="field"><span>État</span><div class="seg"><button type="button" data-ouv="0" class="${f.ouvert ? '' : 'on'}">Fermé</button><button type="button" data-ouv="1" class="${f.ouvert ? 'on' : ''}">Ouvert${l.ouvertLe && f.ouvert ? ' le ' + fmtDate(l.ouvertLe) : ''}</button></div></div>`}
        <label class="field"><span>Date saisie (DLC / DDM)</span><input id="lo-dlc" type="date" value="${f.dlc}"></label>
        ${regleDe(d) ? `<p class="hint">${!prefs.dlcAuto ? 'Dates automatiques désactivées (Réglages).' : auto ? `Automatique : <b>${texteDlc(auto)}</b>${f.dlc ? ' — la date saisie prévaut.' : ''}` : 'Pas de date limite pratique pour ce produit à cet endroit.'}</p>` : ''}</div>
        <div class="actions"><button class="btn danger" data-del>Supprimer</button><button class="btn primary" data-y>Enregistrer</button></div>`;
      const keep = () => { f.qte = $('#lo-q').value; f.dlc = $('#lo-dlc').value; };
      s.el.querySelectorAll('[data-lieu]').forEach((b) => { b.onclick = () => { keep(); f.lieu = b.dataset.lieu; draw(); }; });
      s.el.querySelectorAll('[data-ouv]').forEach((b) => { b.onclick = () => { keep(); f.ouvert = b.dataset.ouv === '1'; draw(); }; });
      $('#lo-dlc').onchange = () => { keep(); draw(); };
      s.el.querySelector('[data-del]').onclick = async () => { if (await askConfirm('Supprimer ce lot du stock ?', 'Supprimer', true)) { store.deleteLot(lotId); s.close(); } };
      s.el.querySelector('[data-y]').onclick = () => {
        keep();
        const q = parseNum(f.qte);
        if (q === null || q < 0) return toast('Quantité invalide');
        if (q === 0) { store.deleteLot(lotId); s.close(); return; }
        const data = { ...store.lots.get(lotId) || l };
        data.qte = q; data.qteInit = Math.max(l.qteInit, q); data.lieu = f.lieu;
        if (f.dlc) data.dlc = f.dlc; else delete data.dlc;
        if (!l.entame) { if (f.ouvert) data.ouvertLe ||= new Date().toISOString(); else delete data.ouvertLe; }
        store.setLot(lotId, data, { etatManuel: !l.entame }); s.close();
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
      s.el.innerHTML = `<div class="sheet-head"><span class="e">${f.iconeAuto !== false && (f.icone === undefined || f.iconeAuto) ? picNom(f.nom, f.cat2) : emo(f)}</span><div><h2>${ex ? 'Modifier la denrée' : 'Nouvelle denrée'}</h2><small>${f.cat2 ? chemin(f.cat2) : ''}</small></div></div>
        <div class="card">
          <label class="field"><span>Nom</span><input id="f-nom" value="${esc(f.nom)}" placeholder="ex. Spaghetti"></label>
          <div class="field"><span>Icône</span><div class="row"><span class="ico-prev">${f.iconeAuto === false ? emo(f) : picNom(f.nom, f.cat2)}</span>
            <span class="grow hint" style="margin:0">${f.iconeAuto === false ? 'Choisie à la main' : 'Automatique (selon le nom)'}</span>
            ${f.iconeAuto === false ? '<button type="button" class="link" data-icoauto>Auto</button>' : ''}<button type="button" class="btn" data-ico>Changer</button></div></div>
          <label class="field"><span>Catégorie</span>${catSelect(f.cat2)}</label>
          <div class="field"><span>Saisie</span><div class="seg" id="f-mode"><button type="button" data-m="poids" class="${f.mode === 'poids' ? 'on' : ''}">Au contenant</button><button type="button" data-m="unite" class="${f.mode === 'unite' ? 'on' : ''}">À l'unité</button></div>
          ${aDuStock && (f.mode !== ex.mode || (f.mode === 'poids' && (f.unite || 'g') !== (ex.unite || 'g'))) ? '<p class="hint">Le stock actuel sera converti à l\'enregistrement.</p>' : ''}</div>
          ${f.mode === 'unite'
            ? `<label class="field"><span>Poids moyen d'une unité (g)</span><input id="f-pu" inputmode="decimal" value="${f.poidsUnitaire ?? poidsUnitaireFor(f.nom, f.cat2)}"></label>`
            : `<div class="field"><span>Unité</span><div class="seg" id="f-unite"><button type="button" data-u="g" class="${f.unite !== 'ml' ? 'on' : ''}">Grammes</button><button type="button" data-u="ml" class="${f.unite === 'ml' ? 'on' : ''}">Millilitres</button></div></div>`}
          <div class="field"><span>Lieu par défaut</span>${segLieu(f.lieu || defaultsFor(f.cat2).lieu)}</div>
          <div class="field"><span>Alias (autres écritures sur les tickets)</span>
            <div class="wrap">${(f.alias || []).map((a, i) => `<span class="chip small alias">${esc(a)}<button type="button" data-delalias="${i}" aria-label="Retirer">✕</button></span>`).join('') || '<span class="hint" style="margin:0">Aucun pour l\'instant : ils s\'ajoutent à chaque ticket validé.</span>'}</div>
            <div class="row" style="margin-top:6px"><input id="f-alias" class="grow" placeholder="ex. PDT, POM TER…" autocomplete="off" autocapitalize="characters"><button type="button" class="btn" data-addalias>Ajouter</button></div></div>
          <label class="field"><span>Stock minimum (${f.mode === 'unite' ? 'unités' : 'contenants'}, optionnel)</span><input id="f-seuil" inputmode="decimal" value="${f.seuil ?? ''}" placeholder="ex. 2"></label>
          <p class="hint">Sous ce seuil, la denrée apparaît dans les manquants de l'onglet Courses.</p>
        </div>
        ${id ? `<div class="card"><h4>Marques</h4><div class="field" style="margin:0">
          <div class="wrap">${store.marquesDe(id).map((m) => `<span class="chip small alias">${esc(nomMarque(m))}<button type="button" data-delmarque="${esc(m)}" aria-label="Retirer">✕</button></span>`).join('') || '<span class="hint" style="margin:0">Aucune pour l\'instant : elles s\'ajoutent avec les tickets et les scans.</span>'}</div>
          <div class="row" style="margin-top:6px"><input id="f-marque" class="grow" placeholder="ex. Barilla, Badoit…" autocomplete="off"><button type="button" class="btn" data-addmarque>Ajouter</button></div></div>
          <p class="hint">Un ticket qui ne porte que la marque (« BADOIT 1L ») sera reconnu comme cette denrée.</p></div>` : ''}
        ${id ? `<div class="card"><h4>Codes-barres associés</h4>${eans.map(([e, m]) => `<div class="lot"><span class="t">${e}<small>${esc(m.nomProduit || '')}${m.contenance ? ' · ' + fmtQte(m.contenance, f.unite || 'g') : ''}${m.nb ? ' · ' + m.nb + ' u' : ''}</small></span><button class="icon" data-delean="${e}">✕</button></div>`).join('')}
          <button class="link" data-addean>📷 Associer un code-barres</button></div>` : ''}
        ${ex ? `<div class="card"><h4>Doublon ?</h4><button class="btn block" data-fusion>🔗 Fusionner avec une autre denrée…</button>
          <p class="hint">Les lots, codes-barres, alias, marques et l'historique de « ${esc(ex.nom)} » passent sur la denrée choisie, puis « ${esc(ex.nom)} » disparaît du catalogue.</p></div>` : ''}
        <div class="actions">${ex ? '<button class="btn danger" data-del>Supprimer</button>' : '<button class="btn" data-n>Annuler</button>'}<button class="btn primary" data-y>Enregistrer</button></div>`;
      s.el.querySelector('[data-fusion]')?.addEventListener('click', () => fusionSheet(id, () => s.close()));
      const keep = () => { f.nom = $('#f-nom').value; f.cat2 = $('#f-cat').value; const pu = $('#f-pu'); if (pu) f.poidsUnitaire = parseNum(pu.value); f.seuil = parseNum($('#f-seuil').value); };
      s.el.querySelector('[data-addean]')?.addEventListener('click', async () => {
        keep();
        const code = await scanAvecHistorique();
        if (!code) return;
        const deja = store.eans.get(code);
        if (deja && deja.denreeId !== id && !(await askConfirm(`Ce code est déjà associé à « ${store.denrees.get(deja.denreeId)?.nom || '?'} ». Le réassocier ?`, 'Réassocier'))) return;
        store.setEan(code, { denreeId: id, contenance: f.mode === 'unite' ? undefined : store.refContenance(id), nb: f.mode === 'unite' ? 1 : undefined });
        toast('Code-barres associé'); setTimeout(draw, 80);
      });
      s.el.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => { keep(); f.mode = b.dataset.m; draw(); }; });
      s.el.querySelectorAll('[data-u]').forEach((b) => { b.onclick = () => { keep(); f.unite = b.dataset.u; draw(); }; });
      s.el.querySelectorAll('[data-lieu]').forEach((b) => { b.onclick = () => { keep(); f.lieu = b.dataset.lieu; draw(); }; });
      $('#f-cat').onchange = () => { keep(); draw(); };
      s.el.querySelectorAll('[data-delean]').forEach((b) => { b.onclick = () => { store.delEan(b.dataset.delean); setTimeout(draw, 50); }; });
      s.el.querySelectorAll('[data-delmarque]').forEach((b) => { b.onclick = () => { keep(); store.delierMarque(b.dataset.delmarque, id); setTimeout(draw, 60); }; });
      s.el.querySelector('[data-addmarque]')?.addEventListener('click', () => {
        keep();
        const m = cleMarque($('#f-marque').value);
        if (m.length < 2) return toast('Marque vide');
        if (marqueIgnoree(m)) return toast(marqueBase(m)?.mdd ? 'Marque de distributeur : elle est ignorée sur les tickets' : 'Mot trop courant pour servir de marque');
        store.lierMarque(m, id); setTimeout(draw, 60);
      });
      s.el.querySelectorAll('[data-delalias]').forEach((b) => { b.onclick = () => { keep(); f.alias = (f.alias || []).filter((_, i) => i !== +b.dataset.delalias); draw(); }; });
      s.el.querySelector('[data-addalias]').onclick = () => {
        keep();
        const a = nettoyerLibelle($('#f-alias').value);
        if (!a) return toast('Alias vide');
        f.alias = [...new Set([...(f.alias || []), a])];
        draw();
      };
      s.el.querySelector('[data-ico]').onclick = () => { keep(); choisirIcone(f.nom, (ic) => { f.icone = ic; f.iconeAuto = false; delete f.iconeDoute; draw(); }); };
      s.el.querySelector('[data-icoauto]')?.addEventListener('click', () => { keep(); delete f.icone; delete f.iconeDoute; f.iconeAuto = true; draw(); });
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
        if (data.iconeAuto !== false) avecIcone(data, true);
        if (!(data.seuil > 0)) delete data.seuil;
        const aDeplacer = id ? store.lotsDe(id).filter((l) => l.qte > 0 && l.lieu !== data.lieu).length : 0;
        if (aDeplacer) {
          askConfirm(`${aDeplacer} lot${aDeplacer > 1 ? 's' : ''} de « ${f.nom} » ${aDeplacer > 1 ? 'sont' : 'est'} ailleurs qu'en ${lieu(data.lieu).nom}. Les y déplacer aussi ?`, 'Déplacer le stock')
            .then((ok) => { if (ok) { const n = store.deplacer(id, data.lieu); toast(`${n} lot${n > 1 ? 's' : ''} déplacé${n > 1 ? 's' : ''}`); } });
        }
        if (data.mode === 'unite') delete data.unite; else delete data.poidsUnitaire;
        // changement de mode avec du stock : les lots sont convertis (unités ↔ poids, g ↔ ml)
        if (ex && aDuStock && (data.mode !== ex.mode || (data.mode === 'poids' && (data.unite || 'g') !== (ex.unite || 'g')))) {
          const pu = data.poidsUnitaire;
          store.changerMode(id, data.mode, data.unite);
          if (pu) data.poidsUnitaire = pu;
        }
        store.saveDenree(id, data);
        s.close(); toast(ex ? 'Denrée mise à jour' : 'Denrée créée');
      };
    };
    draw();
  });
}

// Choix manuel d'une icône dans la banque
function choisirIcone(nomInit, cb) {
  loadIcones().then(() => openSheet((s) => {
    s.el.innerHTML = `<div class="sheet-head"><span class="e">🎨</span><div><h2>Choisir une icône</h2><small>Plus de 8 000 pictogrammes</small></div></div>
      <div class="field"><input id="ic-q" value="${esc(nomInit || '')}" placeholder="ex. terrine, lessive, pomme…" autocomplete="off"></div><div class="ico-grid" id="ic-list"></div>`;
    const draw = () => {
      const r = chercherIcones($('#ic-q').value, 90);
      $('#ic-list').innerHTML = r.length ? r.map((x) => `<button type="button" data-f="${esc(x.f)}" title="${esc(x.nom)}">${img(x.f)}<span>${esc(x.nom)}</span></button>`).join('')
        : '<p class="hint">Aucune icône ne correspond. Essaie un mot plus simple.</p>';
    };
    $('#ic-q').oninput = draw;
    $('#ic-list').onclick = (e) => { const b = e.target.closest('[data-f]'); if (b) { s.close(); cb(b.dataset.f); } };
    draw();
  })).catch(() => toast('Banque d\'icônes indisponible hors ligne'));
}

// =====================================================================
// Entrée de stock
// =====================================================================
let entreeH = null, rechercheH = null;
const cheminH = [];
function openEntree() {
  $('#entree').hidden = false;
  entreeH = pushLayer(() => closeEntree(true));
  pk.path = []; pk.q = ''; $('#pk-q').value = '';
  renderPicker();
  loadRef().then(() => { if (pk.q) renderPicker(); }).catch(() => {});
}

async function closeEntree(fromPop, force) {
  if (!force && draft.lignes.length) {
    const n = draft.lignes.length;
    if (!(await askConfirm(`Quitter l'entrée de stock ? Les ${n} article${n > 1 ? 's' : ''} du panier ne seront pas enregistrés.`, 'Quitter sans enregistrer', true))) {
      // retour annulé : on recrée l'entrée d'historique (le clic sur « Retour » est un geste)
      if (fromPop) entreeH = pushLayer(() => closeEntree(true));
      return;
    }
  }
  draft = { lignes: [] };
  $('#entree').hidden = true;
  pk.pendingEan = null; pk.pendingNom = null;
  killLayer(entreeH); killLayer(rechercheH); cheminH.splice(0).forEach(killLayer);
  entreeH = rechercheH = null;
}

// Navigation dans les catégories : chaque niveau descendu est une entrée d'historique
function descendre(path) {
  pk.path = path;
  cheminH.push(pushLayer(() => { cheminH.pop(); pk.path = pk.path.slice(0, -1); renderPicker(); $('#pk-body').scrollTop = 0; }));
  renderPicker(); $('#pk-body').scrollTop = 0;
}
function remonter(niveau) {
  while (cheminH.length > niveau) killLayer(cheminH.pop());
  pk.path = pk.path.slice(0, niveau);
  renderPicker();
}

// Retour à l'écran de base de l'entrée : catégories, recherche vide, clavier fermé
function resetPicker() {
  cheminH.splice(0).forEach(killLayer); killLayer(rechercheH); rechercheH = null;
  pk.path = []; pk.q = '';
  const q = $('#pk-q'); q.value = ''; q.blur();
  document.activeElement?.blur?.();
  $('#pk-body').scrollTop = 0;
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
  else if (!c1) html = GROUPES.map((g) => `<div class="group-title groupe">${g}</div><div class="grid big">${CATEGORIES.filter((c) => c.groupe === g).map((c) => `<button class="tile cat" data-c1="${c.id}"><div class="jar"><span class="emo">${picCat(c.id, c.id, c.emoji)}</span></div><div class="nm">${c.nom}</div></button>`).join('')}</div>`).join('');
  else if (!c2) html = `<div class="grid big">${cat1(c1).sous.map((s) => {
    const n = [...store.denrees.values()].filter((d) => d.cat2 === s.id).length;
    return `<button class="tile cat" data-c2="${s.id}"><div class="jar"><span class="emo">${picCat(s.id, c1, s.emoji)}</span></div><div><div class="nm">${s.nom}</div>${n ? `<div class="qt">${n} denrée${n > 1 ? 's' : ''}</div>` : ''}</div></button>`;
  }).join('')}</div>`;
  else {
    const ds = [...store.denrees.entries()].filter(([, d]) => d.cat2 === c2).sort((a, b) => a[1].nom.localeCompare(b[1].nom, 'fr'));
    html = `<div class="grid">${ds.map(([id, d]) => {
      const lots = store.lotsDe(id).filter((l) => l.qte > 0);
      return `<button class="tile" data-den="${id}"><div class="jar"><span class="emo">${emo(d)}</span></div><div class="nm">${esc(d.nom)}</div><div class="qt">${lots.length ? fmtQte(agreger(d, lots).total, store.uniteDe(d)) : '—'}</div></button>`;
    }).join('')}<button class="tile add" data-newin="${c2}"><div class="jar"><svg class="plus" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></div><div class="nm">Nouvelle denrée</div></button></div>`;
  }
  setHTML($('#pk-body'), html);

  // panier
  const n = draft.lignes.length;
  let shop = $('#en-shop');
  if (!shop) { shop = document.createElement('div'); shop.id = 'en-shop'; shop.className = 'shop'; $('#panier-bar').before(shop); }
  shop.hidden = !draft.magasin?.enseigne;
  if (draft.magasin?.enseigne) {
    shop.innerHTML = `<span>🏪 ${esc(draft.magasin.enseigne)}${draft.magasin.ville ? ' · ' + esc(draft.magasin.ville) : ''}</span><button data-noshop aria-label="Retirer le magasin">✕</button>`;
    shop.querySelector('[data-noshop]').onclick = () => { delete draft.magasin; saveDraft(); renderPicker(); };
  }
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
  const ds = [...store.denrees.entries()].filter(([, d]) => correspondA(d, nq)).slice(0, 20);
  const noms = new Set([...store.denrees.values()].map((d) => norm(d.nom)));
  const cq = searchRef(q, { limit: 25 }).filter(([, e]) => !noms.has(norm(e[1])));
  let html = '';
  if (ds.length) html += `<div class="group-title">Mon catalogue</div><div class="list">${ds.map(([id, d]) => `<button class="item" data-den="${id}"><span class="e">${emo(d)}</span><span class="t"><b>${esc(d.nom)}</b><small>${chemin(d.cat2)}</small></span></button>`).join('')}</div>`;
  html += `<div class="group-title">Nouvelle denrée</div><div class="list"><button class="item" data-free="${esc(q)}"><span class="e">＋</span><span class="t"><b>Créer « ${esc(q)} »</b><small>Tu choisiras la catégorie</small></span></button>
    ${cq.map(([i, e]) => `<button class="item" data-ref="${i}"><span class="e">${picNom(e[1], e[2], e[3])}</span><span class="t"><b>${esc(e[1])}</b><small>${chemin(e[2])}</small></span></button>`).join('')}</div>`;
  return html;
}

function bindEntree() {
  $('#en-close').onclick = () => closeEntree();
  $('#pk-q').oninput = (e) => {
    pk.q = e.target.value.trim();
    if (pk.q && !rechercheH) rechercheH = pushLayer(() => { rechercheH = null; pk.q = ''; $('#pk-q').value = ''; $('#pk-q').blur(); renderPicker(); });
    if (!pk.q && rechercheH) { killLayer(rechercheH); rechercheH = null; }
    renderPicker();
  };
  $('#pk-crumbs').onclick = (e) => { const b = e.target.closest('[data-crumb]'); if (b) remonter(+b.dataset.crumb); };
  $('#pk-banner').onclick = (e) => { if (e.target.closest('[data-unpend]')) { pk.pendingEan = null; pk.pendingNom = null; renderPicker(); } };
  $('#pk-body').onclick = (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.c1) descendre([t.dataset.c1]);
    else if (t.dataset.c2) descendre([pk.path[0], t.dataset.c2]);
    else if (t.dataset.den) ligneSheet({ denreeId: t.dataset.den, ...pendingOpts() });
    else if (t.dataset.newin) nouvelleDansCat(t.dataset.newin);
    else if (t.dataset.free !== undefined) ligneSheet({ nouvelle: makeNouvelle({ nom: cap(t.dataset.free), cat2: pk.path[1] || '' }), ...pendingOpts() });
    else if (t.dataset.ref) {
      const e2 = refAt(+t.dataset.ref);
      if (e2) ligneSheet({ nouvelle: makeNouvelle({ nom: e2[1], cat2: e2[2], ciqual: e2[0], icone: e2[3] }), ...pendingOpts() });
    }
  };
  $('#panier-bar').onclick = () => panierSheet();
  $('#en-scan').onclick = () => scanFlow();
  $('#en-ticket').onclick = () => $('#ticket-file').click();
  $('#ticket-file').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) ticketFlow(f); };
  $('#en-valider').onclick = valider;
}

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const pendingOpts = () => (pk.pendingEan ? { ean: pk.pendingEan, eanNom: pk.pendingNom, fromScan: true } : {});

function makeNouvelle({ nom, cat2: c2, ciqual, contenance, unite, nb, fromScan, icone }) {
  const df = defaultsFor(c2);
  let mode = df.mode;
  if (fromScan) mode = nb ? 'unite' : (contenance ? 'poids' : df.mode);
  return {
    nom, cat2: c2 || '', ciqual: ciqual || undefined, icone: icone || undefined, iconeAuto: icone ? true : undefined, mode, unite: unite || df.unite,
    poidsUnitaire: nb && contenance ? contenance : poidsUnitaireFor(nom, c2),
    puAuto: !(nb && contenance),
  };
}

// Nouvelle denrée dans une sous-catégorie : suggestions du référentiel + nom libre
function nouvelleDansCat(c2) {
  loadRef().then(() => {
    openSheet((s) => {
      const opts = pendingOpts();
      const draw = (q = '') => {
        const noms = new Set([...store.denrees.values()].map((d) => norm(d.nom)));
        const list = searchRef(q, { cat2: c2, limit: 80 }).filter(([, e]) => !noms.has(norm(e[1])));
        s.el.querySelector('#nc-list').innerHTML = (q ? `<button class="item" data-free><span class="e">＋</span><span class="t"><b>Créer « ${esc(q)} »</b></span></button>` : '')
          + list.map(([i, e]) => `<button class="item" data-ref="${i}"><span class="e">${picNom(e[1], e[2], e[3])}</span><span class="t"><b>${esc(e[1])}</b></span></button>`).join('');
      };
      s.el.innerHTML = `<div class="sheet-head"><span class="e">${picCat(c2, cat2(c2).parent.id, cat2(c2).emoji)}</span><div><h2>Nouvelle denrée</h2><small>${chemin(c2)}</small></div></div>
        <div class="field"><input id="nc-q" placeholder="Nom de la denrée (ex. carottes)" autocomplete="off"></div><div class="list" id="nc-list"></div>`;
      const inp = s.el.querySelector('#nc-q');
      inp.oninput = () => draw(inp.value.trim());
      s.el.querySelector('#nc-list').onclick = (e) => {
        const b = e.target.closest('button'); if (!b) return;
        let nv;
        if (b.dataset.free !== undefined) nv = makeNouvelle({ nom: cap(inp.value.trim()), cat2: c2 });
        else { const x = refAt(+b.dataset.ref); nv = makeNouvelle({ nom: x[1], cat2: x[2], ciqual: x[0], icone: x[3] }); }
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
        <div class="sheet-head"><span class="e">${nv ? picNom(d.nom, d.cat2, d.icone) : emo(d)}</span><div><h2>${nv ? (d.nom ? esc(d.nom) : 'Nouvelle denrée') : esc(d.nom)}</h2>
          <small>${nv ? 'Nouvelle denrée · ' : ''}${d.cat2 ? chemin(d.cat2) : ''}${f.eanNom ? `<br>📷 ${esc(f.eanNom)}` : (f.ean ? `<br>📷 ${f.ean}` : '')}</small></div></div>
        ${opts.info ? `<div class="banner" style="margin:0 0 10px">${esc(opts.info)}${opts.alternative && f.denreeId ? `<br><button class="link" data-altern style="padding:4px 0 0">Créer plutôt une denrée « ${esc(opts.alternative.nom)} »</button>` : ''}</div>` : ''}
        ${sugg.length ? `<div class="card"><h4>Déjà dans ton catalogue ?</h4><div class="wrap">${sugg.map((id) => { const x = store.denrees.get(id); return `<button class="chip" data-sugg="${id}">${emo(x)} ${esc(x.nom)}</button>`; }).join('')}</div></div>` : ''}
        ${nv ? `<div class="card"><h4>Nouvelle denrée</h4>
          <label class="field"><span>Nom (sans la marque)</span><input id="f-nom" value="${esc(d.nom)}" placeholder="ex. Spaghetti"></label>
          <label class="field"><span>Catégorie</span>${catSelect(d.cat2)}</label>
          <div class="field"><span>Saisie</span><div class="seg"><button type="button" data-m="poids" class="${d.mode === 'poids' ? 'on' : ''}">Au contenant</button><button type="button" data-m="unite" class="${d.mode === 'unite' ? 'on' : ''}">À l'unité</button></div></div>
          ${d.mode === 'unite' ? (defaultsFor(d.cat2).nonAlim ? '' : `<label class="field"><span>Poids moyen d'une unité (g)</span><input id="f-pu" inputmode="decimal" value="${pu}"></label>`)
            : `<div class="field"><span>Unité</span><div class="seg"><button type="button" data-u="g" class="${d.unite !== 'ml' ? 'on' : ''}">Grammes</button><button type="button" data-u="ml" class="${d.unite === 'ml' ? 'on' : ''}">Millilitres</button></div></div>`}
        </div>` : ''}
        <div class="card"><h4>Quantité</h4>
          <div class="field"><span>${d.mode === 'unite' ? 'Nombre d\'unités' : 'Nombre de contenants'}</span>
            <div class="stepper"><button type="button" data-step="-1">−</button><input id="f-nb" inputmode="decimal" value="${num(f.nb, 1).replace(/\s/g, '')}"><button type="button" data-step="1">＋</button></div></div>
          ${d.mode === 'unite' && defaultsFor(d.cat2).nonAlim ? ''
            : d.mode === 'unite'
            ? `<label class="field"><span>Poids total (optionnel, g)</span><input id="f-pt" inputmode="decimal" value="${f.poidsTotal ?? ''}" placeholder="≈ ${num(pu * f.nb, 0)} g estimés"></label>
               <p class="hint">Sans pesée, Reflex estime ${pu} g par unité.</p>`
            : `<div class="field"><span>Contenance d'un contenant</span><div class="unit-in"><input id="f-ct" inputmode="decimal" value="${f.contenance ?? ''}"><span style="align-self:center;color:var(--mute);min-width:24px">${u}</span></div>
               <div class="wrap" style="margin-top:6px">${chipsC.map((c) => `<button type="button" class="chip small ${c === f.contenance ? 'on' : ''}" data-ct="${c}">${fmtQte(c, u)}</button>`).join('')}</div></div>`}
          <button type="button" class="toggle-row" data-entame><span class="t">Déjà entamé<small>Quantité inconnue : il sortira du stock quand il sera terminé</small></span><span class="switch ${f.entame ? 'on' : ''}"></span></button>
        </div>
        <div class="card">
          <div class="field"><span>Lieu de stockage</span>${segLieu(f.lieu)}</div>
          ${(() => {
            const auto = prefs.dlcAuto && !f.dlc ? dlcAuto({ dateEntree: new Date().toISOString(), lieu: f.lieu, entame: f.entame, unite: u }, d) : null;
            const hint = auto ? `<p class="hint" style="margin-bottom:10px">Sans date saisie : <b>${texteDlc(auto)}</b></p>` : '';
            return perissable || showDlc
              ? `<label class="field"><span>DLC / DDM${perissable && !auto ? '' : ' (optionnelle)'}</span><input id="f-dlc" type="date" value="${f.dlc || ''}"></label>${hint}`
              : `<button class="link" data-showdlc>＋ Saisir une date${auto ? ` <span style="color:var(--mute);font-weight:500">(auto : ${texteDlc(auto, true)})</span>` : ''}</button>`;
          })()}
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
      const dlIn = $('#f-dlc'); if (dlIn) dlIn.onchange = () => { keep(); draw(); };
      q('[data-entame]', () => { f.entame = !f.entame; });
      q('[data-m]', (b) => { f.nouvelleDenree.mode = b.dataset.m; if (b.dataset.m === 'poids' && !f.contenance) f.contenance = 500; });
      q('[data-u]', (b) => { f.nouvelleDenree.unite = b.dataset.u; });
      q('[data-altern]', () => { f.denreeId = null; f.nouvelleDenree = opts.alternative; opts.alternative = null; const dd = den(f); f.lieu = dd.lieu || defaultsFor(dd.cat2).lieu; if (dd.mode !== 'unite' && !f.contenance) f.contenance = opts.contenance || 500; });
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
            if (!dd.icone || dd.iconeAuto) { delete dd.icone; avecIcone(dd); }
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
        if (!edit) resetPicker();
        doRender();
        if (!edit && opts.fromScan && prefs.relance) setTimeout(scanFlow, 300);
      };
    };
    draw();
    s.refresh = null;
  });
}

const cleLigne = (l) => [l.denreeId || 'new:' + norm(l.nouvelleDenree?.nom) + '|' + l.nouvelleDenree?.cat2, l.contenance || '', l.lieu, l.dlc || '', l.libelle || '', l.entame ? 'E' : ''].join('|');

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
  return `${q}${l.entame ? ' · entamé' : ''} · ${lieu(l.lieu).court}${l.prix ? ' · ' + fmtPrix(l.prix) : ''}`;
}

function panierSheet() {
  openSheet((s) => {
    const draw = () => {
      if (!draft.lignes.length) { s.close(); return; }
      const tot = draft.lignes.reduce((a, l) => a + (l.prix || 0), 0);
      if (!setHTML(s.el, `<div class="sheet-head"><span class="e">🧺</span><div><h2>Panier (${draft.lignes.length})</h2><small>${tot ? 'Total saisi : ' + fmtPrix(tot) : 'Aucun prix saisi'}</small></div></div>
        <div class="list">${draft.lignes.map((l, i) => { const d = den(l); return ` <div class="item"><span class="e">${l.denreeId ? emo(d) : picNom(d.nom, d.cat2, d.icone)}</span><button class="t" data-edit="${i}" style="text-align:left"><b>${esc(d.nom)}${l.nouvelleDenree && !l.denreeId ? ' <small>(nouvelle)</small>' : ''}</b><small>${resumeLigne(l)}${l.dlc ? ' · DLC ' + fmtDate(l.dlc) : ''}</small></button><button class="x" data-rm="${i}">✕</button></div>`; }).join('')}</div>
        <div class="actions"><button class="btn danger" data-clear>Tout vider</button><button class="btn primary" data-ok>Continuer</button></div>`)) return;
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
  const sansCat = draft.lignes.findIndex((l) => !l.denreeId && !l.nouvelleDenree?.cat2);
  if (sansCat >= 0) { toast('Une nouvelle denrée n\'a pas de catégorie'); return ligneSheet({ editIndex: sansCat }); }
  const n = draft.lignes.length;
  store.validerEntree(draft.lignes, draft.magasin, draft.viaTicket ? 'ticket' : 'manuel');
  // les denrées rentrées sortent de la liste de courses
  const ids = new Set(draft.lignes.map((l) => l.denreeId).filter(Boolean));
  const coches = store.cocherCourses(ids);
  notifierEntree(draft);
  draft = { lignes: [] };
  closeEntree(false, true);
  toast(`Entrée enregistrée : ${n} article${n > 1 ? 's' : ''}${coches ? ` · ${coches} retiré${coches > 1 ? 's' : ''} des courses` : ''}`);
}

// ---------- Scan ----------
async function scanAvecHistorique() {
  if (!$('#scan').hidden) return null;
  const h = pushLayer(() => $('#scan-close').click());
  const code = await scanner();
  killLayer(h);
  return code;
}

async function scanFlow() {
  const code = await scanAvecHistorique();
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
  const [off] = await Promise.all([lookupOFF(code), loadRef().catch(() => null)]);
  $('#toast').hidden = true;
  if (!off || off.erreur) return ficheEanSheet(code, { horsLigne: !!off?.erreur });
  const cq = refByCode(off.ciqual);
  const c2 = off.cat2 || cq?.[2] || '';
  // denrées existantes candidates : même code Ciqual, même nom, ou même sous-catégorie
  const all = [...store.denrees.entries()];
  const exact = all.find(([, d]) => (off.ciqual && d.ciqual === off.ciqual && norm(d.nom) === off.cle) || norm(d.nom) === off.cle);
  const base = { ean: code, eanNom: off.nomProduit, contenance: off.contenance, nb: off.nb, fromScan: true };
  if (exact) return ligneSheet({ ...base, denreeId: exact[0], info: `Reconnu : ${off.nomProduit}` });
  const sugg = all.filter(([, d]) => (off.ciqual && d.ciqual === off.ciqual) || (c2 && d.cat2 === c2)).map(([id]) => id).slice(0, 8);
  const nom = off.nom || cq?.[1] || '';
  const nouvelle = makeNouvelle({ nom, cat2: c2, ciqual: off.ciqual || cq?.[0], contenance: off.contenance, unite: off.unite, nb: off.nb, fromScan: true });
  // denrée du catalogue reconnue dans le nom du produit (« Beurre » pour « Beurre AOP doux ») : proposée d'abord
  const t = nom ? trouverDenree(nom, preparerCandidats(store.denrees, refData() || [])) : null;
  if (t?.type === 'denree' && store.denrees.get(t.id) && (!c2 || cat2(store.denrees.get(t.id).cat2)?.parent?.id === cat2(c2)?.parent?.id)) {
    return ligneSheet({ ...base, denreeId: t.id, info: `Reconnu : ${off.nomProduit}`, alternative: nouvelle });
  }
  ligneSheet({ ...base, nouvelle, suggestions: sugg });
}

// Fiche article d'un code-barres inconnu : créée tout de suite, le code sera reconnu au prochain scan
const attendre = (cond, max = 3000) => new Promise((ok) => { const t0 = Date.now(); const f = () => (cond() || Date.now() - t0 > max ? ok() : setTimeout(f, 50)); f(); });

function finaliserNouvelle(n) {
  const d = avecIcone({ ...n, emoji: emojiFor(n.nom, n.cat2), lieu: n.lieu || defaultsFor(n.cat2).lieu, creeLe: new Date().toISOString() });
  if (d.mode === 'unite') { delete d.unite; if (!(d.poidsUnitaire > 0)) d.poidsUnitaire = poidsUnitaireFor(d.nom, d.cat2); } else delete d.poidsUnitaire;
  delete d.puAuto;
  if (!d.ciqual) delete d.ciqual;
  return d;
}

function ficheEanSheet(code, { horsLigne } = {}) {
  const f = { nomProduit: '', cible: null, contenance: null, nb: 1 };
  openSheet((s) => {
    const draw = () => {
      const c = nomCible(f.cible);
      let mode = 'poids', u = 'g';
      if (f.cible?.type === 'denree') { const d = store.denrees.get(f.cible.id); mode = d.mode; u = store.uniteDe(d); }
      else if (f.cible) { const c2 = cibleCat2(f.cible); const n = f.cible.type === 'ref' ? makeNouvelle({ nom: refAt(f.cible.id)[1], cat2: c2 }) : f.cible.nouvelle; mode = n.mode; u = mode === 'unite' ? 'u' : (n.unite || 'g'); }
      s.el.innerHTML = `<div class="sheet-head"><span class="e">🏷️</span><div><h2>Code inconnu</h2><small>${code} · ${horsLigne ? 'pas de réseau pour le chercher' : 'absent des bases Open Food Facts'}</small></div></div>
        <div class="card"><h4>Créer la fiche de ce code</h4>
          <label class="field"><span>Nom du produit (optionnel, marque comprise)</span><input id="fe-nom" value="${esc(f.nomProduit)}" placeholder="ex. Pâtes Rummo n°3"></label>
          <div class="field"><span>Denrée</span><button type="button" class="item" data-choisir style="border:1px solid ${c ? 'var(--line)' : 'var(--bad)'}"><span class="e">${c ? c.emoji : '❓'}</span><span class="t"><b>${c ? esc(c.nom) : 'Choisir la denrée…'}</b><small>${f.cible ? chemin(cibleCat2(f.cible)) : 'Catalogue, référentiel ou nouvelle denrée'}</small></span><span>›</span></button></div>
          ${f.cible ? (mode === 'unite'
            ? `<label class="field"><span>Unités par paquet</span><input id="fe-nb" inputmode="numeric" value="${f.nb}"></label>`
            : `<label class="field"><span>Contenance d'un paquet (${u})</span><input id="fe-ct" inputmode="decimal" value="${f.contenance ?? ''}" placeholder="ex. 500"></label>`) : ''}
          <p class="hint">Au prochain scan de ce code, la fiche sera remplie directement.</p></div>
        <div class="actions"><button class="btn" data-plus-tard>Plus tard</button><button class="btn primary" data-y ${f.cible ? '' : 'disabled'}>Créer la fiche</button></div>`;
      const keep = () => {
        f.nomProduit = $('#fe-nom').value.trim();
        const ct = $('#fe-ct'); if (ct) f.contenance = parseNum(ct.value);
        const nb = $('#fe-nb'); if (nb) f.nb = parseNum(nb.value) || 1;
      };
      s.el.querySelector('[data-choisir]').onclick = () => { keep(); choisirDenree(`Code ${code}`, (cible) => { f.cible = cible; draw(); }, f.nomProduit.split(/\s+/)[0] || ''); };
      s.el.querySelector('[data-plus-tard]').onclick = () => {
        s.close();
        pk.pendingEan = code; pk.pendingNom = null; resetPicker(); renderPicker();
      };
      s.el.querySelector('[data-y]').onclick = () => {
        keep();
        if (!f.cible) return;
        let denreeId;
        if (f.cible.type === 'denree') denreeId = f.cible.id;
        else {
          const n = f.cible.type === 'ref' ? (() => { const e = refAt(f.cible.id); return makeNouvelle({ nom: e[1], cat2: e[2], ciqual: e[0], icone: e[3] }); })() : f.cible.nouvelle;
          const ex = [...store.denrees.entries()].find(([, d]) => norm(d.nom) === norm(n.nom));
          denreeId = ex ? ex[0] : store.saveDenree(null, finaliserNouvelle(n));
        }
        const d = store.denrees.get(denreeId);
        const unite = d ? d.mode === 'unite' : mode === 'unite';
        if (!unite && !(f.contenance > 0)) return toast('Indique la contenance du paquet');
        store.setEan(code, { denreeId, contenance: unite ? undefined : f.contenance, nb: unite ? f.nb : undefined, nomProduit: f.nomProduit || undefined });
        s.close();
        toast('Fiche créée : ce code sera reconnu au prochain scan');
        attendre(() => store.denrees.has(denreeId)).then(() => ligneSheet({ denreeId, ean: code, eanNom: f.nomProduit, contenance: unite ? null : f.contenance, nb: unite ? f.nb : 1, fromScan: true }));
      };
    };
    draw();
  });
}

// =====================================================================
// Ticket de caisse
// =====================================================================
async function ticketFlow(file) {
  let annule = false;
  const s = openSheet((s) => {
    s.el.innerHTML = `<div class="sheet-head"><span class="e">🧾</span><div><h2>Lecture du ticket</h2><small id="tk-etape">Préparation…</small></div></div>
      <div class="progress"><i id="tk-bar"></i></div><p class="hint">Tout se fait sur le téléphone. La première lecture charge le lecteur (≈ 9 Mo), les suivantes sont plus rapides.</p>`;
  });
  s.onClose = () => { annule = true; };
  try {
    const [texte] = await Promise.all([
      lireTicket(file, (t, p) => { const e = $('#tk-etape'), b = $('#tk-bar'); if (e) e.textContent = t; if (b) b.style.width = Math.round(p * 100) + '%'; }),
      loadRef(),
    ]);
    if (annule) return;
    s.close();
    const res = interpreterTicket(texte);
    res.texte = texte;
    if (!res.articles.length) {
      toast('Aucun article reconnu sur ce ticket. Essaie une photo plus nette, bien à plat.', null, null, 5000);
      return;
    }
    revueTicket(res);
  } catch (e) {
    console.error(e);
    if (!annule) { s.close(); toast('Lecture impossible : ' + e.message, null, null, 5000); }
  }
}

// Associe chaque ligne du ticket à une denrée : libellé appris > catalogue > référentiel
function associer(art, candidats) {
  const appris = store.libelles.get(cleLibelle(art.libelle));
  if (appris && store.denrees.has(appris.denreeId)) return { type: 'denree', id: appris.denreeId, appris: true };
  const t = trouverDenree(art.libelle, candidats);
  if (!t) return null;
  if (t.type === 'nouvelle') return { type: 'nouvelle', nouvelle: makeNouvelle({ nom: t.nom, cat2: t.cat2 }), marque: t.marque };
  return { type: t.type, id: t.id, appris: !!t.alias, marque: t.parMarque ? t.marque : null };
}

// Icône d'une nouvelle denrée de ticket : « ? » si le choix est douteux
function picDoute(nom, c2) {
  if (!iconesPretes()) return emojiFor(nom, c2);
  const r = evaluerIcone(nom, cat2(c2)?.parent.id);
  return r.doute || !r.f ? ICO_DOUTE : img(r.f);
}

function nomCible(c) {
  if (!c) return null;
  if (c.type === 'denree') { const d = store.denrees.get(c.id); return d ? { nom: d.nom, emoji: emo(d) } : null; }
  if (c.type === 'ref') { const e = refAt(c.id); return { nom: e[1], emoji: picDoute(e[1], e[2]), nouvelle: true }; }
  if (c.type === 'nouvelle') return { nom: c.nouvelle.nom, emoji: picDoute(c.nouvelle.nom, c.nouvelle.cat2), nouvelle: true };
  return null;
}

function revueTicket(res) {
  const candidats = preparerCandidats(store.denrees, refData());
  const arts = res.articles.map((a) => { const cible = associer(a, candidats); return { ...a, cible, on: !!cible }; });
  const mag = { enseigne: res.enseigne, ville: res.ville, cp: res.cp, adresse: res.adresse, dateTicket: res.date };
  openSheet((s) => {
    const draw = () => {
      const sel = arts.filter((a) => a.on && a.cible);
      const somme = sel.reduce((t, a) => t + a.prix, 0);
      const aIdentifier = arts.filter((a) => !a.cible).length;
      s.el.innerHTML = `<div class="sheet-head"><span class="e">🧾</span><div><h2>Ticket lu</h2><small>${arts.length} ligne${arts.length > 1 ? 's' : ''}${aIdentifier ? ` · <b style="color:var(--bad)">${aIdentifier} à identifier</b>` : ' · toutes identifiées'}${res.total ? ' · total ' + fmtPrix(res.total) : ''}</small></div></div>
        <div class="card"><h4>Magasin</h4>
          <div class="row"><label class="field grow"><span>Enseigne</span><input id="tk-ens" value="${esc(mag.enseigne)}"></label><label class="field grow"><span>Ville</span><input id="tk-ville" value="${esc(mag.ville)}"></label></div>
          ${mag.adresse || mag.dateTicket ? `<p class="hint">${esc(mag.adresse || '')}${mag.cp ? ' · ' + mag.cp : ''}${mag.dateTicket ? ' · ticket du ' + fmtDate(mag.dateTicket, { day: 'numeric', month: 'long', year: 'numeric' }) : ''}</p>` : ''}
        </div>
        <p class="hint" style="margin:0 4px 8px">Touche une ligne pour corriger le nom, la catégorie, la quantité ou le prix.</p>
        ${arts.map((a, i) => {
          const c = nomCible(a.cible);
          const prev = a.cible ? ligneDepuisTicket(a) : null;
          const c2 = a.cible ? cibleCat2(a.cible) : '';
          return `<div class="tk-card ${!a.cible ? 'todo' : a.on ? '' : 'off'}">
            <button class="ck2 ${a.on && a.cible ? 'on' : ''}" data-tog="${i}" aria-label="Inclure">${a.on && a.cible ? '✓' : ''}</button>
            <button class="tk-main" data-edit="${i}">
              <span class="tk-top"><span class="tk-e">${a.iconeChoisie ? img(a.iconeChoisie) : c ? c.emoji : '❓'}</span><b>${c ? esc(c.nom) : 'À identifier'}</b>${c?.nouvelle ? '<span class="tag">nouvelle</span>' : ''}${a.cible?.appris ? '<span class="tag appris">appris</span>' : ''}${a.cible?.marque ? `<span class="tag marque">${esc(nomMarque(a.cible.marque))}</span>` : ''}</span>
              ${c2 ? `<span class="tk-cat">${chemin(c2)}</span>` : ''}
              ${prev ? `<span class="tk-q">${resumeLigne(prev).split(' · ').slice(0, -1 - (prev.prix ? 1 : 0)).join(' · ') || resumeLigne(prev)}</span>` : ''}
              <code>${esc(a.libelle)}</code>
            </button>
            <span class="p">${fmtPrix(a.prix)}<small>✎</small></span></div>`;
        }).join('')}
        ${res.total && Math.abs(res.total - res.somme) > 0.05 ? `<p class="hint" style="margin:6px 4px 10px">⚠️ Somme lue ${fmtPrix(res.somme)} ≠ total ${fmtPrix(res.total)} : une ligne a pu être mal lue.</p>` : ''}
        <div class="actions"><button class="btn" data-n>Annuler</button><button class="btn primary" data-y ${sel.length ? '' : 'disabled'}>Ajouter ${sel.length} au panier${somme ? ' · ' + fmtPrix(somme) : ''}</button></div>`;
      const keep = () => { mag.enseigne = $('#tk-ens').value.trim(); mag.ville = $('#tk-ville').value.trim(); };
      s.el.querySelectorAll('[data-tog]').forEach((b) => { b.onclick = () => { keep(); const a = arts[+b.dataset.tog]; if (!a.cible) return editer(+b.dataset.tog); a.on = !a.on; draw(); }; });
      s.el.querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => { keep(); editer(+b.dataset.edit); }; });
      s.el.querySelector('[data-n]').onclick = () => s.close();
      s.el.querySelector('[data-y]').onclick = () => {
        keep();
        let n = 0;
        for (const a of arts.filter((x) => x.on && x.cible)) { ajouterLigne(ligneDepuisTicket(a)); n++; }
        draft.magasin = clean0(mag);
        draft.viaTicket = true;
        s.close(); resetPicker(); renderPicker();
        toast(`${n} article${n > 1 ? 's' : ''} du ticket ajouté${n > 1 ? 's' : ''} : vérifie le panier puis valide`);
      };
    };
    const editer = (i) => ticketLigneSheet(arts[i], () => draw());
    draw();
  });
}

function cibleCat2(c) {
  if (c.type === 'denree') return store.denrees.get(c.id)?.cat2 || '';
  if (c.type === 'ref') return refAt(c.id)?.[2] || '';
  return c.nouvelle?.cat2 || '';
}

// Correction d'une ligne de ticket : denrée, nom, catégorie, quantité, contenance, prix
function ticketLigneSheet(a, apres) {
  openSheet((s) => {
    const f = {};
    const init = () => {
      const c = nomCible(a.cible);
      const prev = a.cible ? ligneDepuisTicket(a) : null;
      Object.assign(f, {
        nom: c?.nom || cap(norm(a.libelle).replace(/[^a-z ]/g, ' ').split(/\s+/).filter((t) => t.length > 2).slice(0, 2).join(' ')),
        cat2: a.cible ? cibleCat2(a.cible) : '',
        nb: prev?.nb ?? a.qte ?? 1,
        contenance: prev?.contenance ?? a.contenance ?? null,
        prix: a.prix,
        modeEdit: a.modeEdit || null, // { mode, unite } choisi à la main
      });
    };
    init();
    const draw = () => {
      const existante = [...store.denrees.entries()].find(([, d]) => norm(d.nom) === norm(f.nom));
      const dx = existante ? existante[1] : null;
      const modeNat = dx ? dx.mode : defaultsFor(f.cat2).mode;
      const uNat = modeNat === 'unite' ? 'u' : (dx?.unite || a.unite || defaultsFor(f.cat2).unite || 'g');
      const mode = f.modeEdit?.mode || modeNat;
      const u = mode === 'unite' ? 'u' : (f.modeEdit?.unite || (uNat === 'u' ? 'g' : uNat));
      const change = dx && (mode !== modeNat || (mode === 'poids' && u !== uNat));
      const nLots = change ? store.lotsDe(existante[0]).filter((l) => l.qte > 0).length : 0;
      const segMode = `<div class="field"><span>Compté</span><div class="seg" id="tl-mode">
        <button type="button" data-tm="unite" class="${mode === 'unite' ? 'on' : ''}">À l'unité</button>
        <button type="button" data-tm="g" class="${mode === 'poids' && u === 'g' ? 'on' : ''}">Au poids (g)</button>
        <button type="button" data-tm="ml" class="${mode === 'poids' && u === 'ml' ? 'on' : ''}">Au volume (ml)</button></div>
        ${change ? `<p class="hint" style="margin:6px 0 0">« ${esc(dx.nom)} » sera désormais compté ${mode === 'unite' ? 'à l\'unité' : u === 'ml' ? 'au volume' : 'au poids'}${nLots ? ` ; ${nLots} lot${nLots > 1 ? 's' : ''} en stock converti${nLots > 1 ? 's' : ''}` : ''}.</p>` : ''}</div>`;
      s.el.innerHTML = `<div class="sheet-head"><span class="e">${picNom(f.nom, f.cat2)}</span><div><h2>Corriger la ligne</h2><small style="font-family:ui-monospace,monospace">${esc(a.libelle)}</small></div></div>
        <div class="card"><h4>Denrée</h4>
          <label class="field"><span>Nom</span><input id="tl-nom" value="${esc(f.nom)}" placeholder="ex. Spaghetti"></label>
          <p class="hint" id="tl-hint" style="margin:-4px 0 10px">${dx ? `✓ Denrée de ton catalogue${dx.cat2 !== f.cat2 && f.cat2 ? ' (sa catégorie sera mise à jour)' : ''}` : f.nom ? 'Nouvelle denrée, ajoutée au catalogue à la validation' : ''}</p>
          <label class="field"><span>Catégorie</span>${catSelect(f.cat2)}</label>
          <button class="link" data-chercher>🔎 Chercher dans le catalogue ou le référentiel</button>
          <div class="field" style="margin-top:10px"><span>Icône</span><div class="row"><span class="ico-prev" id="tl-ico">${a.iconeChoisie ? img(a.iconeChoisie) : a.cible?.type === 'denree' && store.denrees.get(a.cible.id) ? emo(store.denrees.get(a.cible.id)) : f.nom ? picDoute(f.nom, f.cat2) : ICO_DOUTE}</span>
            <span class="grow hint" style="margin:0">${a.iconeChoisie ? 'Choisie à la main' : '« ? » = icône à choisir'}</span><button type="button" class="btn" data-tlico>Changer</button></div></div>
        </div>
        <div class="card"><h4>Quantité et prix</h4>
          ${segMode}
          <div class="row">
            <label class="field grow"><span>${mode === 'unite' ? 'Unités' : 'Contenants'}</span><input id="tl-nb" inputmode="decimal" value="${num(f.nb, 1).replace(/\s/g, '')}"></label>
            ${mode === 'unite' ? '' : `<label class="field grow"><span>Contenance (${u})</span><input id="tl-ct" inputmode="decimal" value="${f.contenance ?? ''}"></label>`}
            <label class="field grow"><span>Prix (€)</span><input id="tl-prix" inputmode="decimal" value="${num(f.prix, 2).replace(/\s/g, '')}"></label>
          </div>
        </div>
        <div class="actions"><button class="btn" data-ign>${a.on && a.cible ? 'Ignorer la ligne' : 'Annuler'}</button><button class="btn primary" data-y>Valider la ligne</button></div>`;
      const keep = () => {
        f.nom = $('#tl-nom').value.trim(); f.cat2 = $('#f-cat').value;
        f.nb = parseNum($('#tl-nb').value); f.prix = parseNum($('#tl-prix').value);
        const ct = $('#tl-ct'); if (ct) f.contenance = parseNum(ct.value);
      };
      // changement de nom : mise à jour légère (sans redessiner, pour ne pas voler le focus)
      $('#tl-nom').onchange = () => {
        keep();
        const ex = [...store.denrees.values()].find((d) => norm(d.nom) === norm(f.nom));
        if (ex) { f.cat2 = ex.cat2; $('#f-cat').value = ex.cat2; }
        const modeAvant = mode, modeApres = ex ? ex.mode : defaultsFor(f.cat2).mode;
        const h = $('#tl-hint'); if (h) h.textContent = ex ? '✓ Denrée de ton catalogue' : f.nom ? 'Nouvelle denrée, ajoutée au catalogue à la validation' : '';
        if (modeAvant !== modeApres) { const act = document.activeElement?.id; draw(); if (act) $('#' + act)?.focus(); }
      };
      $('#f-cat').onchange = () => { keep(); draw(); };
      s.el.querySelectorAll('[data-tm]').forEach((b) => { b.onclick = () => {
        keep();
        const m = b.dataset.tm === 'unite' ? { mode: 'unite' } : { mode: 'poids', unite: b.dataset.tm };
        const etaitUnite = mode === 'unite';
        f.modeEdit = m;
        // passage à l'unité → au poids : 1 contenant du poids lu sur le ticket (ex. sac de 1,5 kg)
        if (etaitUnite && m.mode === 'poids') { f.contenance = f.contenance || a.poids || a.contenance || null; f.nb = 1; }
        if (!etaitUnite && m.mode === 'unite') f.nb = Math.max(1, Math.round(f.nb || 1));
        draw();
      }; });
      s.el.querySelector('[data-tlico]').onclick = () => { keep(); choisirIcone(f.nom || a.libelle, (ic) => { a.iconeChoisie = ic; if (a.cible?.type === 'denree') fixerIcone(a.cible.id, ic); draw(); }); };
      s.el.querySelector('[data-chercher]').onclick = () => { keep(); choisirDenree(a.libelle, (cible) => { a.cible = cible; init(); draw(); }, f.nom); };
      s.el.querySelector('[data-ign]').onclick = () => { if (a.on && a.cible) { a.on = false; apres(); } s.close(); };
      s.el.querySelector('[data-y]').onclick = () => {
        keep();
        if (!f.nom) return toast('Donne un nom à la denrée');
        if (!f.cat2) return toast('Choisis une catégorie');
        if (!(f.nb > 0)) return toast('Quantité invalide');
        const ex = [...store.denrees.entries()].find(([, d]) => norm(d.nom) === norm(f.nom));
        if (ex) {
          a.cible = { type: 'denree', id: ex[0] };
          if (ex[1].cat2 !== f.cat2) store.saveDenree(ex[0], avecIcone({ ...ex[1], cat2: f.cat2, emoji: emojiFor(ex[1].nom, f.cat2) }, ex[1].iconeAuto !== false));
        } else if (!(a.cible?.type === 'ref' && norm(refAt(a.cible.id)[1]) === norm(f.nom) && refAt(a.cible.id)[2] === f.cat2)) {
          const ref = a.cible?.type === 'ref' ? refAt(a.cible.id) : null;
          a.cible = { type: 'nouvelle', nouvelle: makeNouvelle({ nom: cap(f.nom), cat2: f.cat2, ciqual: ref && norm(ref[1]) === norm(f.nom) ? ref[0] : undefined }) };
        }
        if (mode === 'poids' && !(f.contenance > 0)) return toast(`Indique la contenance (${u})`);
        a.nbEdit = f.nb; a.contEdit = mode === 'poids' ? f.contenance : null; a.prix = f.prix ?? a.prix;
        const exAp = a.cible?.type === 'denree' ? store.denrees.get(a.cible.id) : null;
        const natAp = exAp ? exAp.mode : null;
        a.modeEdit = f.modeEdit && (!exAp || f.modeEdit.mode !== natAp || (f.modeEdit.mode === 'poids' && f.modeEdit.unite !== (exAp.unite || 'g'))) ? f.modeEdit : (exAp ? null : f.modeEdit);
        a.on = true;
        s.close(); apres();
      };
    };
    draw();
  });
}
const clean0 = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v));

// Transforme une ligne de ticket en ligne de panier
function ligneDepuisTicket(a) {
  let denreeId = null, nouvelle = null;
  if (a.cible.type === 'denree') denreeId = a.cible.id;
  else if (a.cible.type === 'ref') { const e = refAt(a.cible.id); nouvelle = makeNouvelle({ nom: e[1], cat2: e[2], ciqual: e[0], icone: e[3] }); }
  else nouvelle = a.cible.nouvelle;
  if (nouvelle) {
    nouvelle.emoji = emojiFor(nouvelle.nom, nouvelle.cat2);
    if (a.iconeChoisie) { nouvelle.icone = a.iconeChoisie; nouvelle.iconeAuto = false; delete nouvelle.iconeDoute; }
    else { delete nouvelle.icone; avecIcone(nouvelle, true, true); }
    if (nouvelle.mode === 'unite') delete nouvelle.unite; else delete nouvelle.poidsUnitaire;
    delete nouvelle.puAuto;
    if (a.unite && nouvelle.mode !== 'unite') nouvelle.unite = a.unite;
    if (a.modeEdit) {
      nouvelle.mode = a.modeEdit.mode;
      if (a.modeEdit.mode === 'unite') { delete nouvelle.unite; nouvelle.poidsUnitaire ||= poidsUnitaireFor(nouvelle.nom, nouvelle.cat2); }
      else { nouvelle.unite = a.modeEdit.unite; delete nouvelle.poidsUnitaire; }
    }
  }
  const dBase = denreeId ? store.denrees.get(denreeId) : nouvelle;
  const changerMode = denreeId && a.modeEdit ? a.modeEdit : null;
  const d = changerMode ? { ...dBase, mode: changerMode.mode, unite: changerMode.unite } : dBase;
  const l = { denreeId, nouvelleDenree: nouvelle, lieu: d.lieu || defaultsFor(d.cat2).lieu, prix: a.prix, libelle: a.libelle, poidsTotal: null, contenance: null, nb: a.qte || 1 };
  if (d.mode === 'unite') {
    if (a.nbParLot) l.nb = (a.qte || 1) * a.nbParLot;
    if (a.poids) {
      const pu = d.poidsUnitaire || poidsUnitaireFor(d.nom, d.cat2);
      l.nb = Math.max(1, Math.round(a.poids / pu));
      l.poidsTotal = a.poids;
    }
  } else {
    l.contenance = a.poids || a.contenance || (denreeId && derniereContenance(denreeId)) || (store.libelles.get(cleLibelle(a.libelle))?.contenance) || 500;
    if (a.nbParLot && a.contenance) { l.contenance = a.contenance; l.nb = (a.qte || 1) * a.nbParLot; }
    if (a.contEdit > 0) l.contenance = a.contEdit;
  }
  if (a.nbEdit > 0) l.nb = a.nbEdit;
  if (changerMode) l.changerMode = changerMode;
  return l;
}

// Choix d'une denrée pour un libellé : catalogue, référentiel ou création
function choisirDenree(libelle, cb, requete) {
  openSheet((s) => {
    const premier = requete || norm(libelle).replace(/[^a-z ]/g, ' ').split(/\s+/).find((t) => t.length >= 3) || '';
    let cat = '';
    const draw = (q) => {
      const nq = norm(q);
      const ds = [...store.denrees.entries()].filter(([, d]) => !nq || norm(d.nom).includes(nq)).slice(0, 15);
      const noms = new Set([...store.denrees.values()].map((d) => norm(d.nom)));
      const rs = q ? searchRef(q, { limit: 20 }).filter(([, e]) => !noms.has(norm(e[1]))) : [];
      s.el.querySelector('#ch-list').innerHTML =
        (ds.length ? `<div class="group-title">Mon catalogue</div><div class="list">${ds.map(([id, d]) => `<button class="item" data-den="${id}"><span class="e">${emo(d)}</span><span class="t"><b>${esc(d.nom)}</b><small>${chemin(d.cat2)}</small></span></button>`).join('')}</div>` : '')
        + (rs.length ? `<div class="group-title">Référentiel</div><div class="list">${rs.map(([i, e]) => `<button class="item" data-ref="${i}"><span class="e">${picNom(e[1], e[2], e[3])}</span><span class="t"><b>${esc(e[1])}</b><small>${chemin(e[2])}</small></span></button>`).join('')}</div>` : '')
        + (q ? `<div class="group-title">Créer « ${esc(cap(q))} »</div><div class="card"><label class="field"><span>Catégorie</span>${catSelect(cat)}</label><button class="btn primary block" data-creer>Créer cette denrée</button></div>` : '');
      const cs = s.el.querySelector('#f-cat'); if (cs) cs.onchange = () => { cat = cs.value; };
    };
    s.el.innerHTML = `<div class="sheet-head"><span class="e">🔎</span><div><h2>Quelle denrée ?</h2><small style="font-family:ui-monospace,monospace">${esc(libelle)}</small></div></div>
      <div class="field"><input id="ch-q" value="${esc(premier)}" placeholder="Nom de la denrée" autocomplete="off"></div><div id="ch-list"></div>
      <p class="hint">Reflex retiendra ce libellé pour les prochains tickets.</p>`;
    const inp = s.el.querySelector('#ch-q');
    inp.oninput = () => draw(inp.value.trim());
    s.el.querySelector('#ch-list').onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.den) { s.close(); cb({ type: 'denree', id: b.dataset.den }); }
      else if (b.dataset.ref) { s.close(); cb({ type: 'ref', id: +b.dataset.ref }); }
      else if (b.dataset.creer !== undefined) {
        const nom = cap(inp.value.trim());
        if (!cat) return toast('Choisis une catégorie');
        s.close(); cb({ type: 'nouvelle', nouvelle: makeNouvelle({ nom, cat2: cat }) });
      }
    };
    draw(premier);
  });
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
// Notifications entre membres du foyer
// =====================================================================
function majEtatNotif() {
  if (!fb.config || store.backend?.mode !== 'firebase') { fb.etatNotif = null; render(); return; }
  notifs.etatAbonnement().then((e) => { fb.etatNotif = e; render(); }).catch(() => {});
}

function htmlNotifs() {
  if (!fb.config) return `<button data-act="relais"><span>🔔</span><span class="t">Configurer les notifications<small>Être prévenu quand l'autre membre du foyer rentre des courses (relais gratuit, voir serveur/README.md)</small></span><span>›</span></button>`;
  const e = fb.etatNotif;
  const sw = (on) => `<span class="switch ${on ? 'on' : ''}"></span>`;
  const info = e === 'refuse' ? 'Bloquées dans les réglages du navigateur : autorise-les pour Reflex'
    : e === 'impossible' ? (notifs.estIOS() && !notifs.estInstallee() ? 'Sur iPhone, installe d\'abord Reflex sur l\'écran d\'accueil' : 'Non prises en charge par ce navigateur')
      : 'Une notification arrive quand l\'autre membre valide une entrée de stock';
  return `<button data-act="notif" ${e === 'impossible' || e === 'refuse' ? 'disabled' : ''}><span>🔔</span><span class="t">Entrées de stock sur ce téléphone<small>${info}</small></span>${sw(e === 'actif')}</button>
    ${e === 'actif' ? '<button data-act="notiftest"><span>🧪</span><span class="t">M\'envoyer une notification de test</span></button>' : ''}
    <button data-act="relais"><span>⚙️</span><span class="t">Relais<small>${esc(fb.config.relais)}</small></span><span>›</span></button>`;
}

async function basculerNotifs() {
  try {
    if (fb.etatNotif === 'actif') { await notifs.desactiver(ctxNotif()); toast('Notifications désactivées sur ce téléphone'); }
    else { await notifs.activer(ctxNotif()); toast('Notifications activées sur ce téléphone'); }
  } catch (e) { toast(e.message, null, null, 6000); }
  majEtatNotif();
}

async function testerNotif() {
  try {
    const r = await notifs.envoyer(ctxNotif(), { titre: '🔔 Reflex', corps: 'Les notifications fonctionnent sur ce téléphone.', versMoi: true });
    toast(r.envoyes ? 'Notification envoyée' : r.aucun ? 'Ce téléphone n\'est pas abonné' : 'Échec : ' + (r.erreurs || []).join(', '), null, null, 5000);
  } catch (e) { toast('Échec : ' + e.message, null, null, 6000); }
}

// Après une entrée validée : prévenir les autres téléphones du foyer
function notifierEntree(d) {
  if (!fb.config || store.backend?.mode !== 'firebase' || !navigator.onLine) return;
  const lignes = d.lignes.map((l) => den(l).nom);
  const n = lignes.length;
  const prenom = (fbUser?.displayName || fbUser?.email || 'Quelqu\'un').split(/[ @]/)[0];
  const total = d.lignes.reduce((t, l) => t + (l.prix || 0), 0);
  const corps = `${prenom} a rentré ${n} article${n > 1 ? 's' : ''}${d.magasin?.enseigne ? ' · ' + d.magasin.enseigne : ''}${total ? ' · ' + fmtPrix(total) : ''}\n${lignes.slice(0, 4).join(', ')}${n > 4 ? '…' : ''}`;
  notifs.envoyer(ctxNotif(), { titre: '📦 Entrée de stock', corps }).catch((e) => console.warn('Notification', e));
}

function configRelaisSheet() {
  openSheet((s) => {
    s.el.innerHTML = `<div class="sheet-head"><span class="e">🔔</span><div><h2>Relais de notifications</h2><small>Réglage commun à tout le foyer</small></div></div>
      <div class="card">
        <label class="field"><span>Adresse du relais Cloudflare</span><input id="rl-url" value="${esc(fb.config?.relais || '')}" placeholder="https://reflex-notifs.xxx.workers.dev" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" inputmode="url"></label>
        <label class="field"><span>Clé publique VAPID</span><input id="rl-cle" value="${esc(fb.config?.vapidPublic || '')}" placeholder="B… (87 caractères)" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></label>
        <p class="hint">Mise en place pas à pas dans serveur/README.md (offre gratuite de Cloudflare, sans carte bancaire).</p></div>
      <div class="actions"><button class="btn" data-n>Annuler</button><button class="btn primary" data-y>Tester et enregistrer</button></div>`;
    s.el.querySelector('[data-n]').onclick = () => s.close();
    s.el.querySelector('[data-y]').onclick = async () => {
      // tolérant : adresse sans https://, avec /cles, clé collée avec guillemets ou libellé
      let relais = $('#rl-url').value.trim().replace(/\s+/g, '').replace(/\/cles\/?$/, '').replace(/\/+$/, '');
      if (relais && !/^https?:\/\//.test(relais)) relais = 'https://' + relais;
      const vapidPublic = $('#rl-cle').value.replace(/VAPID_PUBLIC/g, '').replace(/[\s"':,{}]/g, '');
      if (!/^https:\/\/[^/]+\.[^/]+/.test(relais)) return toast('Adresse du relais invalide : elle doit ressembler à https://reflex-notifs.xxx.workers.dev', null, null, 6000);
      let octets = null;
      try { octets = Uint8Array.from(atob(vapidPublic.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((vapidPublic.length + 3) % 4)), (c) => c.charCodeAt(0)); } catch { /* rien */ }
      if (!octets || octets.length !== 65 || octets[0] !== 4) {
        return toast(vapidPublic.length > 30 && vapidPublic.length < 50 ? 'Ceci ressemble à la clé PRIVÉE : colle la clé VAPID_PUBLIC (87 caractères, commence par B)' : `Clé publique invalide (${vapidPublic.length} caractères au lieu de 87)`, null, null, 7000);
      }
      try {
        const r = await notifs.testerRelais(relais);
        if (!r.configure) return toast('Le relais répond, mais ses variables ne sont pas toutes renseignées', null, null, 6000);
        await fb.fs.updateDoc(fb.fs.doc(fb.db, 'reflex_foyers', fb.foyer), { notifs: { relais, vapidPublic } });
        s.close(); toast('Relais enregistré : active maintenant les notifications sur chaque téléphone', null, null, 5000);
      } catch (e) { toast('Relais injoignable : ' + e.message, null, null, 6000); }
    };
  });
}

// Alias et abréviations appris : consultation et nettoyage
function apprentissageSheet() {
  openSheet((s) => {
    const draw = () => {
      const abr = [...store.abreviations.entries()].sort((a, b) => a[0].localeCompare(b[0]));
      const ds = [...store.denrees.entries()].filter(([, d]) => d.alias?.length).sort((a, b) => a[1].nom.localeCompare(b[1].nom, 'fr'));
      const mq = [...store.marques.entries()].map(([k, m]) => [k, Object.keys(m.denrees || {}).map((i) => store.denrees.get(i)?.nom).filter(Boolean)]).filter(([, n]) => n.length).sort((a, b) => a[0].localeCompare(b[0]));
      s.el.innerHTML = `<div class="sheet-head"><span class="e">🧠</span><div><h2>Ce que Reflex a appris</h2><small>Chaque ticket validé enrichit ces listes, communes au foyer</small></div></div>
        <div class="card"><h4>Abréviations (${abr.length})</h4>${abr.length ? `<div class="wrap">${abr.map(([k, v]) => `<span class="chip small alias"><b>${esc(k.toUpperCase())}</b>&nbsp;→ ${esc(v.vers)}<button type="button" data-delabr="${esc(k)}" aria-label="Retirer">✕</button></span>`).join('')}</div>` : '<p class="hint" style="margin:0">Aucune pour l\'instant.</p>'}
          <p class="hint">Mots raccourcis repérés sur les tickets (initiales, consonnes) et réutilisés pour tous les produits.</p></div>
        <div class="card"><h4>Marques (${mq.length})</h4>${mq.length ? `<div class="wrap">${mq.map(([k, n]) => `<span class="chip small alias"><b>${esc(nomMarque(k))}</b>&nbsp;→ ${esc(n.join(', '))}<button type="button" data-delmq="${esc(k)}" aria-label="Retirer">✕</button></span>`).join('')}</div>` : '<p class="hint" style="margin:0">Aucune pour l\'instant.</p>'}
          <p class="hint">Marques vues sur les tickets et les scans, reliées à vos denrées. S'y ajoute une base commune de ${nombreMarquesBase()} marques courantes (Barilla → pâtes, Badoit → eau gazeuse…).</p></div>
        <div class="card"><h4>Alias par denrée (${ds.length})</h4>${ds.length ? ds.map(([id, d]) => `<button class="lot" data-den="${id}"><span class="e" style="width:30px">${emo(d)}</span><span class="t"><b>${esc(d.nom)}</b><small>${d.alias.map(esc).join(' · ')}</small></span><span>›</span></button>`).join('') : '<p class="hint" style="margin:0">Aucun pour l\'instant.</p>'}</div>`;
      s.el.querySelectorAll('[data-delabr]').forEach((b) => { b.onclick = () => { store.delAbreviation(b.dataset.delabr); setTimeout(draw, 60); }; });
      s.el.querySelectorAll('[data-delmq]').forEach((b) => { b.onclick = () => { store.delMarque(b.dataset.delmq); setTimeout(draw, 60); }; });
      s.el.querySelectorAll('[data-den]').forEach((b) => { b.onclick = () => editDenree(b.dataset.den); });
    };
    s.refresh = draw;
    draw();
  });
}

// =====================================================================
// Foyer partagé
// =====================================================================
async function partagerCode() {
  const txt = `Rejoins notre stock sur Reflex : Réglages → Rejoindre un foyer → code ${fb.foyer}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Reflex', text: txt });
    else { await navigator.clipboard.writeText(fb.foyer); toast('Code copié'); }
  } catch { /* partage annulé */ }
}

function rejoindreSheet() {
  openSheet((s) => {
    let fusion = true;
    const draw = () => {
      s.el.innerHTML = `<div class="sheet-head"><span class="e">🔑</span><div><h2>Rejoindre un foyer</h2><small>Vous partagerez le même stock, les mêmes courses et le même historique</small></div></div>
        <div class="card"><label class="field"><span>Code du foyer</span><input id="jf-code" placeholder="XXXXX-XXXXX" autocapitalize="characters" autocomplete="off" style="letter-spacing:.08em;font-size:18px"></label>
        <div class="field"><span>Ton stock actuel</span><div class="seg"><button type="button" data-f="1" class="${fusion ? 'on' : ''}">L'ajouter au foyer</button><button type="button" data-f="0" class="${fusion ? '' : 'on'}">Ne pas le reprendre</button></div></div>
        <p class="hint">${fusion ? 'Tes denrées, lots, historique et courses sont copiés dans le foyer. Les denrées de même nom sont regroupées.' : 'Tu repars du stock du foyer. Ton stock actuel reste dans ton ancien foyer.'}</p></div>
        <div class="actions"><button class="btn" data-n>Annuler</button><button class="btn primary" data-y>Rejoindre</button></div>`;
      s.el.querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => { const c = $('#jf-code').value; fusion = b.dataset.f === '1'; draw(); $('#jf-code').value = c; }; });
      s.el.querySelector('[data-n]').onclick = () => s.close();
      s.el.querySelector('[data-y]').onclick = async () => {
        const code = normCode($('#jf-code').value);
        if (!/^[A-Z0-9]{5}-[A-Z0-9]{5}$/.test(code)) return toast('Code invalide (10 caractères)');
        if (!navigator.onLine) return toast('Connexion internet nécessaire');
        const b = s.el.querySelector('[data-y]'); b.disabled = true; b.textContent = 'Connexion…';
        try {
          const r = await rejoindreFoyer(fb.fs, fb.db, fbUser, code, fb.foyer, fusion);
          toast(`Foyer rejoint${r.copies ? ` : ${r.copies} éléments ajoutés, ${r.regroupees} denrée${r.regroupees > 1 ? 's' : ''} regroupée${r.regroupees > 1 ? 's' : ''}` : ''}`, null, null, 4000);
          setTimeout(() => location.reload(), 1800);
        } catch (e) {
          console.error(e);
          b.disabled = false; b.textContent = 'Rejoindre';
          toast(e.code === 'permission-denied' ? 'Refusé : vérifie les règles Firestore' : e.message, null, null, 6000);
        }
      };
    };
    draw();
  });
}

// =====================================================================
// Démarrage
// =====================================================================
// Données saisies en mode local avant la connexion : proposer de les envoyer dans la base partagée
async function proposerMigration() {
  const loc = store.donneesLocales();
  if (!loc || localStorage.getItem('reflex.migration') === 'non') return;
  await new Promise((r) => setTimeout(r, 1500));
  const ok = await askConfirm(`Ce téléphone contient des données saisies hors synchro (${loc.nbDenrees} denrée${loc.nbDenrees > 1 ? 's' : ''}, ${loc.nbEntrees} entrée${loc.nbEntrees > 1 ? 's' : ''}). Les envoyer dans la base partagée ?`, 'Envoyer');
  if (ok) { const n = store.importer(loc.donnees); toast(`${n} éléments envoyés`); store.oublierLocal(); }
  else localStorage.setItem('reflex.migration', 'non');
}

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
    fb.fs = fs; fb.db = db;
    authM.onAuthStateChanged(auth, async (u) => {
      if (u) {
        $('#login').hidden = true;
        if (fbUser?.uid !== u.uid) {
          fbUser = u;
          try {
            const r = await resoudreFoyer(fs, db, u);
            fb.foyer = r.foyer;
            store.start(store.firebase(fs, db, ['reflex_foyers', r.foyer]));
            let premier = true;
            fs.onSnapshot(fs.doc(db, 'reflex_foyers', r.foyer), (d) => {
              const x = d.data() || {};
              fb.membres = (x.membres || []).map((id) => x.noms?.[id] || id);
              fb.config = x.notifs?.relais && x.notifs?.vapidPublic ? x.notifs : null;
              // adresse de Reflex : Macroc s'en sert pour ouvrir la bonne page depuis la notification
              const ici = location.origin + location.pathname;
              if (premier && x.appUrl !== ici) fs.updateDoc(fs.doc(db, 'reflex_foyers', r.foyer), { appUrl: ici }).catch(() => {});
              if (premier && fb.config) notifs.rafraichir(ctxNotif()).then(majEtatNotif);
              premier = false;
              majEtatNotif();
            }, () => {});
            if (r.cree) toast(r.reprises ? `Foyer créé, ${r.reprises} éléments repris` : 'Foyer créé : partage son code depuis Réglages', null, null, 5000);
            proposerMigration();
          } catch (e) {
            console.error(e);
            toast('Accès au foyer impossible : ' + (e.code === 'permission-denied' ? 'règles Firestore à mettre à jour' : e.message), null, null, 8000);
          }
        }
        render();
      } else { fbUser = null; $('#login').hidden = false; }
    });
  } catch (e) {
    console.error(e);
    $('#login').hidden = false;
    $('#login-btn').hidden = true;
    $('#login-err').textContent = 'Impossible de charger Firebase (pas de réseau ?). Relance l\'appli une fois connecté.';
  }
}

// Lot 4 : les denrées existantes reçoivent une fois pour toutes leur icône automatique
let iconesMigrees = false;
function migrerIcones() {
  if (iconesMigrees || !iconesPretes() || !store.denrees.size) return;
  iconesMigrees = true;
  for (const [id, d] of store.denrees) if (d.icone === undefined) store.saveDenree(id, avecIcone({ ...d }));
}

// Lot 3 : « Bœuf et veau » et « Volaille » sont scindées ; on range les denrées existantes une seule fois
let categoriesMigrees = false;
function migrerCategories() {
  if (categoriesMigrees || !store.denrees.size) return;
  categoriesMigrees = true;
  for (const [id, d] of store.denrees) {
    if ((d.catV || 0) >= VERSION_CATEGORIES) continue;
    const n = norm(d.nom);
    let c2 = d.cat2;
    // lot 3 (anciennes versions) : bœuf/veau et poulet/autres volailles
    if (c2 === 'boeuf' && /\bveau/.test(n)) c2 = 'veau';
    if (c2 === 'volaille' && /\b(poulet|chapon|poule)\b/.test(n)) c2 = 'poulet';
    // v8 : nouvelle arborescence (table de correspondance)
    c2 = migrerCat2(c2, d.nom) || c2;
    const nd = { ...d, cat2: c2, catV: VERSION_CATEGORIES, emoji: emojiFor(d.nom, c2) };
    if (estSurgele(d.nom)) nd.lieu = 'congel';
    if (nd.iconeAuto !== false && c2 !== d.cat2) { delete nd.iconeDoute; if (iconesPretes()) avecIcone(nd, true); else delete nd.icone; }
    store.saveDenree(id, nd);
  }
}

// Photo de ticket partagée depuis la galerie (menu « Partager » d'Android) : entrée de stock + lecture directe
async function lirePartage() {
  if (!new URLSearchParams(location.search).has('partage')) return;
  history.replaceState(history.state, '', location.pathname);
  try {
    const c = await caches.open('reflex-partage');
    const r = await c.match('./partage-ticket');
    if (!r) return toast('Aucune image reçue');
    await c.delete('./partage-ticket');
    const blob = await r.blob();
    const file = new File([blob], decodeURIComponent(r.headers.get('x-nom') || 'ticket.jpg'), { type: blob.type || 'image/jpeg' });
    // attendre la fin de la connexion et du chargement du stock (le ticket se rapproche du catalogue)
    await new Promise((ok) => { const t0 = Date.now(); const f = () => ((store.pret() && !$('#login:not([hidden])')) || Date.now() - t0 > 60000 ? ok() : setTimeout(f, 100)); f(); });
    openEntree();
    setTimeout(() => ticketFlow(file), 250);
  } catch (e) { console.error(e); toast('Impossible de lire l\'image partagée'); }
}

// Envois déjà traités depuis plus de 30 jours : retirés (Macroc a gardé sa propre trace)
let purgeFaite = false;
function purgerDemandes() {
  if (purgeFaite || !store.pret()) return;
  purgeFaite = true;
  const limite = new Date(Date.now() - 30 * 864e5).toISOString();
  const vieux = [...store.demandes].filter(([, x]) => x.statut !== 'attente' && (x.traiteLe || x.date || '') < limite).map(([id]) => ({ type: 'del', col: 'demandes', id }));
  if (vieux.length) store.backend.commit(vieux);
}

function init() {
  const lireHash = () => {
    if (location.hash === '#historique') { ui.tab = 'historique'; history.replaceState(history.state, '', location.pathname); render(); }
    if (location.hash === '#demandes') { ui.tab = 'stock'; ui.ouvrirDemandes = true; history.replaceState(history.state, '', location.pathname); render(); }
  };
  lireHash();
  window.addEventListener('hashchange', lireHash);
  lirePartage();
  $('#tabs').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'fab') return openEntree();
    if (ui.sel) sortirSelection();
    ui.tab = b.dataset.tab; ui.sub = null; render();
  };
  bindEntree();
  store.onChange((col) => {
    if (col === 'denrees') { migrerCategories(); migrerIcones(); }
    if (col === 'demandes') purgerDemandes();
    if (col === 'marques') setMarquesApprises(new Map([...store.marques].filter(([, m]) => Object.keys(m.denrees || {}).some((i) => store.denrees.has(i)))));
    if (col === 'abreviations') setAbreviations(Object.fromEntries([...store.abreviations].map(([k, v]) => [k, v.vers])));
    render();
  });
  loadIcones().then(() => { migrerIcones(); mounted = ''; render(); }).catch((e) => console.warn('Icônes', e));
  window.addEventListener('online', render);
  window.addEventListener('offline', render);
  if (firebaseConfig && typeof firebaseConfig === 'object' && firebaseConfig.apiKey && firebaseConfig.projectId) startFirebase();
  else {
    if (firebaseConfig) firebaseErreur = 'apiKey ou projectId manquant';
    store.start(store.local());
  }
  render();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(() => {});
}

init();
