// Référentiel de denrées : table Ciqual 2025 (Anses) simplifiée + denrées courantes et non alimentaires
// Format : [codeCiqual | null, nom, cat2]
import { norm } from './categories.js';

let data = null, index = null, loading = null;

export function loadRef() {
  if (data) return Promise.resolve(data);
  loading ??= fetch('./data/referentiel.json').then((r) => r.json()).then((d) => {
    data = d;
    index = d.map((e) => norm(e[1]));
    return d;
  }).catch((e) => { loading = null; throw e; });
  return loading;
}

export const refData = () => data || [];
export const refAt = (i) => data?.[i] || null;
export const refByCode = (code) => (code && data?.find((e) => e[0] === code)) || null;

// Renvoie des couples [indice, entrée]
export function searchRef(q, { cat2, limit = 30 } = {}) {
  if (!data) return [];
  const toks = norm(q).split(/\s+/).filter(Boolean);
  const res = [];
  for (let i = 0; i < data.length; i++) {
    const e = data[i];
    if (cat2 && e[2] !== cat2) continue;
    const n = index[i];
    if (toks.length && !toks.every((t) => n.includes(t))) continue;
    let s = n.length / 20;
    if (toks[0] && n.startsWith(toks[0])) s -= 10;
    res.push([s, i, e]);
  }
  return res.sort((a, b) => a[0] - b[0]).slice(0, limit).map((r) => [r[1], r[2]]);
}
