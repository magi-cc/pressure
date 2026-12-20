// Campanya: un sorteig barreja totes les pistes i l'ordre fixa la dificultat (de fàcil a difícil).
// Per acabar el joc s'han de superar totes, una darrere l'altra. Es desa al navegador.
import { COURTS } from './courts.js';

const KEY = 'pressure.campaign';

/** Superes una pista si fiques els dos tirs lliures (i no demanes el canvi). */
export const passed = (data) => !data.fled && data.makes === 2;

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function newCampaign() {
  return { order: shuffle(COURTS.map((c) => c.id)), level: 0, grades: {}, done: false };
}

export function loadCampaign() {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!c || !Array.isArray(c.order)) return null;
    const ids = new Set(COURTS.map((x) => x.id));
    c.order = c.order.filter((id) => ids.has(id));
    // pistes noves afegides després del sorteig: van al final (les més difícils)
    for (const id of ids) if (!c.order.includes(id)) c.order.push(id);
    c.grades ||= {};
    c.level = Math.max(0, Math.min(c.level | 0, c.order.length - 1));
    if (c.done && c.order.some((id) => !c.grades[id])) c.done = false;
    return c;
  } catch {
    return null;
  }
}

export function saveCampaign(c) {
  try {
    if (c) localStorage.setItem(KEY, JSON.stringify(c));
    else localStorage.removeItem(KEY);
  } catch {
    /* sense localStorage: la campanya dura la sessió */
  }
}
