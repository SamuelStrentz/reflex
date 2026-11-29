export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

export function esc(s) {
  return (s ?? '').toString().replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const nf = (max = 2) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: max });
export const num = (n, max = 2) => nf(max).format(n);

// Quantité lisible : g / kg, ml / L, unités
export function fmtQte(q, unite) {
  if (unite === 'u') return `${num(q, 1)} u`;
  if (unite === 'ml') return q >= 1000 ? `${num(q / 1000)} L` : `${num(q, 0)} ml`;
  return q >= 1000 ? `${num(q / 1000)} kg` : `${num(q, 0)} g`;
}

export const fmtPrix = (p) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(p);

export function fmtDate(iso, opts = { day: 'numeric', month: 'short' }) {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso);
  return new Intl.DateTimeFormat('fr-FR', opts).format(d);
}

export function joursAvant(isoDate) {
  if (!isoDate) return null;
  const d = new Date(isoDate + 'T00:00:00');
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((d - t) / 86400000);
}

export const today = () => new Date().toISOString().slice(0, 10);

export function parseNum(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = parseFloat(v.toString().replace(',', '.').replace(/\s/g, ''));
  return Number.isFinite(n) ? n : null;
}

export function clean(o) {
  const r = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined) r[k] = v;
  return r;
}

export function vibrate(ms = 30) { try { navigator.vibrate?.(ms); } catch { /* rien */ } }
