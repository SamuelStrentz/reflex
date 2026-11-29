// Table Ciqual (Anses 2025), filtrée sur les denrées brutes et rangée dans les catégories Reflex
// Format : [code, nomCourt, nomComplet, cat2]
import { norm } from './categories.js';

let data = null, index = null, loading = null;

export function loadCiqual() {
  if (data) return Promise.resolve(data);
  loading ??= fetch('./data/ciqual.json').then((r) => r.json()).then((d) => {
    data = d;
    index = d.map((e) => norm(e[2]));
    return d;
  }).catch((e) => { loading = null; throw e; });
  return loading;
}

export const ciqualByCode = (code) => data?.find((e) => e[0] === code) || null;

export function searchCiqual(q, { cat2, limit = 30 } = {}) {
  if (!data) return [];
  const toks = norm(q).split(/\s+/).filter(Boolean);
  const res = [];
  for (let i = 0; i < data.length; i++) {
    const e = data[i];
    if (cat2 && e[3] !== cat2) continue;
    const n = index[i];
    if (toks.length && !toks.every((t) => n.includes(t))) continue;
    // score : début de nom, nom court, mention « cru »
    let s = 0;
    if (toks[0] && n.startsWith(toks[0])) s -= 10;
    s += e[1].length / 20;
    if (/surgel|seche|deshydrat|appertis/.test(n)) s += 2;
    res.push([s, e]);
  }
  return res.sort((a, b) => a[0] - b[0]).slice(0, limit).map((r) => r[1]);
}
