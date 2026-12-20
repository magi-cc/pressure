// Campanya: un sorteig barreja totes les pistes i l'ordre fixa la dificultat (de fàcil a difícil).
// Superes una pista amb un tir encertat. Tens 3 vides: cada pista no superada en treu una.
// S'acaba quan superes totes les pistes (campió) o et quedes sense vides (eliminat). Es desa al navegador.
import { COURTS } from './courts.js';

const KEY = 'pressure.campaign';
export const LIVES = 3;

/** Superes una pista si en fiques almenys una i no demanes el canvi. */
export const passed = (data) => !data.fled && data.makes >= 1;

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const emptyStats = () => ({ shots: 0, makes: 0, airballs: 0, violations: 0, fled: 0, maxPressure: 0, timeAtLine: 0 });

export function newCampaign() {
  return { order: shuffle(COURTS.map((c) => c.id)), level: 0, grades: {}, lives: LIVES, stats: emptyStats(), done: false, over: false };
}

/** La campanya ha acabat (campió o eliminat): toca l'acta i un nou sorteig. */
export const finished = (c) => !!c && (c.done || c.over);

export function loadCampaign() {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!c || !Array.isArray(c.order)) return null;
    const ids = new Set(COURTS.map((x) => x.id));
    c.order = c.order.filter((id) => ids.has(id));
    // pistes noves afegides després del sorteig: van al final (les més difícils)
    for (const id of ids) if (!c.order.includes(id)) c.order.push(id);
    c.grades ||= {};
    c.stats = { ...emptyStats(), ...(c.stats || {}) };
    c.lives = Number.isFinite(c.lives) ? c.lives : LIVES;
    c.level = Math.max(0, Math.min(c.level | 0, c.order.length - 1));
    c.done = !!c.done;
    c.over = !!c.over;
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

/**
 * Apunta el resultat d'una pista a la campanya i diu què passa ara.
 * @returns {{ passed: boolean, done: boolean, over: boolean, lostLife: boolean }}
 */
export function record(c, data, gradeOrder) {
  const s = c.stats;
  s.shots += data.shots;
  s.makes += data.makes;
  s.airballs += data.airballs;
  s.violations += data.violations;
  s.fled += data.fled ? 1 : 0;
  s.maxPressure = Math.max(s.maxPressure, data.maxPressure);
  s.timeAtLine += data.timeAtLine;
  const ok = passed(data);
  const id = c.order[c.level];
  if (ok) {
    const prev = c.grades[id];
    if (!prev || gradeOrder.indexOf(data.grade) < gradeOrder.indexOf(prev)) c.grades[id] = data.grade;
    if (c.level === c.order.length - 1) c.done = true;
    else c.level++;
  } else {
    c.lives--;
    if (c.lives <= 0) c.over = true;
  }
  return { passed: ok, done: c.done, over: c.over, lostLife: !ok };
}

/** Pistes superades fins ara. */
export const cleared = (c) => c.order.filter((id) => c.grades[id]).length;

/** Nota de la campanya sencera: sobretot pistes superades, i un extra per vides i encert. */
export function campaignGrade(c) {
  const n = cleared(c);
  const total = c.order.length;
  const acc = c.stats.shots ? c.stats.makes / c.stats.shots : 0;
  if (c.done) return c.lives === LIVES && acc >= 0.85 ? 'S+' : 'A';
  const f = n / total;
  if (f >= 0.7) return 'B';
  if (f >= 0.45) return 'C';
  if (f >= 0.2) return 'D';
  if (n >= 1) return 'D-';
  return 'F';
}
