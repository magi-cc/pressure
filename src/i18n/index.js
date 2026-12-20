import ca from './ca.js';

const LANGS = { ca };
export let lang = 'ca';
let dict = LANGS[lang];

export function setLang(l) {
  if (LANGS[l]) {
    lang = l;
    dict = LANGS[l];
    document.documentElement.lang = l;
  }
}

export function t(key, vars = {}) {
  let v = key.split('.').reduce((o, k) => (o == null ? o : o[k]), dict);
  if (v == null) return key;
  if (typeof v === 'string') v = v.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  return v;
}

const recent = new Map();
/** Tria una frase d'una bossa, evitant repetir les darreres. Retorna {id, who, text, action}. */
export function pickLine(bag, filter) {
  const list = (dict.lines[bag] || []).map(([who, text, action], i) => ({
    id: `${bag}_${String(i).padStart(2, '0')}`,
    who,
    text,
    action: action || 'shout',
  }));
  let pool = filter ? list.filter(filter) : list;
  if (!pool.length) pool = list;
  const used = recent.get(bag) || [];
  const fresh = pool.filter((l) => !used.includes(l.id));
  const choice = (fresh.length ? fresh : pool)[Math.floor(Math.random() * (fresh.length ? fresh.length : pool.length))];
  used.push(choice.id);
  while (used.length > Math.max(1, Math.floor(list.length / 2))) used.shift();
  recent.set(bag, used);
  return choice;
}

export function pickQuote(kind) {
  const q = dict.quotes[kind] || [''];
  return q[Math.floor(Math.random() * q.length)];
}

export function allLines() {
  const out = [];
  for (const [bag, list] of Object.entries(dict.lines)) {
    list.forEach(([who, text], i) => out.push({ id: `${bag}_${String(i).padStart(2, '0')}`, bag, who, text }));
  }
  return out;
}
