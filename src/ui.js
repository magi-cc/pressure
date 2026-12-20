import * as THREE from 'three';
import { difficultyFor } from './courts.js';
import { t } from './i18n/index.js';
import { GRADE_ORDER } from './pressure.js';

const $ = (sel, root = document) => root.querySelector(sel);
const h = (html) => {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstElementChild;
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export class UI {
  constructor(root) {
    this.root = root;
    root.innerHTML = `
      <div id="vignette"></div>
      <div id="bubbles"></div>
      <div id="hud" hidden>
        <div class="top">
          <div class="board">
            <span class="team home">${t('home')}</span>
            <span class="score" id="sc-home">48</span>
            <span class="clock">0.0</span>
            <span class="score" id="sc-away">49</span>
            <span class="team away">${t('away')}</span>
          </div>
          <div class="meta"><span id="court-name"></span> · <span id="shot-n"></span></div>
          <div class="pressure">
            <div class="plabel"><span>${t('pressure')}</span><b id="p-val">0%</b></div>
            <div class="pbar"><i id="p-fill"></i></div>
          </div>
        </div>
        <div id="shotclock"><b>5</b><span>s</span></div>
        <div id="power" hidden><div class="sweet"></div><i></i></div>
        <div id="hint">${t('howto_touch')}</div>
        <button id="breathe" type="button"><b>${t('breathe')}</b><span>${t('breathe_hint')}</span></button>
        <button id="mute" type="button" aria-label="${t('sound')}"></button>
      </div>
      <div id="toast"></div>
      <div id="title" class="screen"></div>
      <div id="result" class="screen" hidden></div>
    `;
    this.hud = $('#hud', root);
    this.toastEl = $('#toast', root);
    this.bubbles = [];
    this.vignette = $('#vignette', root);
  }

  // ---------- títol ----------
  showTitle({ courts, campaign, best }, { onDraw, onDrawTick, onDrawEnd, onPlay, onReset }) {
    const el = $('#title', this.root);
    el.hidden = false;
    this.hud.hidden = true;
    $('#result', this.root).hidden = true;
    clearInterval(this.drawTimer);
    const total = courts.length;
    const byId = Object.fromEntries(courts.map((c) => [c.id, c]));
    const passedN = campaign ? campaign.order.filter((id) => campaign.grades[id]).length : 0;
    const row = (i) => {
      const d = difficultyFor(i, total).difficulty;
      const id = campaign?.order[i];
      const c = id && byId[id];
      const st = !campaign ? 'hidden' : campaign.grades[id] ? 'done' : i === campaign.level ? 'current' : 'locked';
      return `<li class="slot ${st}" data-i="${i}">
          <span class="num">${String(i + 1).padStart(2, '0')}</span>
          <span class="cname">${c ? esc(c.short) : '? ? ?'}</span>
          <span class="ctown">${c ? esc(c.town) : ''}</span>
          <em class="d-${d}">${t('difficulty.' + d)}</em>
          <em class="grade">${c && campaign.grades[id] ? esc(campaign.grades[id]) : ''}</em>
        </li>`;
    };
    const head = !campaign
      ? t('campaign.intro', { n: total })
      : campaign.done
        ? t('campaign.done', { n: total })
        : t('campaign.progress', { done: passedN, n: total });
    const cur = campaign && !campaign.done ? byId[campaign.order[campaign.level]] : null;
    el.innerHTML = `
      <div class="panel">
        <h1>${t('title')}<span class="meter"><i></i></span></h1>
        <p class="sub">${t('subtitle')}</p>
        <p class="pitch">${t('pitch')}</p>
        <div class="camp-head"><h2>${t('campaign.title')}</h2><span class="prog">${head}</span></div>
        <ol class="draw">${Array.from({ length: total }, (_, i) => row(i)).join('')}</ol>
        ${
          !campaign || campaign.done
            ? `<button class="play draw-btn" type="button">${t('campaign.draw')}</button>`
            : `<button class="play" type="button">${t('campaign.play', { n: campaign.level + 1, total, court: esc(cur.short) })}</button>`
        }
        ${campaign && !campaign.done ? `<button class="reset" type="button">${t('campaign.redraw')}</button>` : ''}
        <p class="keys">${t('campaign.rule')}<br>${t('howto_touch')}<br>${t('howto_breathe')}<br><span class="desk">${t('howto_keys')}</span></p>
      </div>`;
    const list = $('.draw', el);
    const cur$ = $('.slot.current', el);
    if (cur$) list.scrollTo({ top: cur$.offsetTop - list.clientHeight / 2, behavior: 'instant' });
    $('.reset', el)?.addEventListener('click', () => {
      if (confirm(t('campaign.redraw_confirm'))) onReset();
    });
    const drawBtn = $('.draw-btn', el);
    if (drawBtn) drawBtn.addEventListener('click', () => this.runDraw(el, onDraw(), byId, { onDrawTick, onDrawEnd, onPlay }));
    else $('.play', el).addEventListener('click', onPlay);
  }

  /** Animació del sorteig: totes les files tremolen i roden noms; s'aturen d'una en una, de fàcil a difícil. */
  runDraw(el, campaign, byId, { onDrawTick, onDrawEnd, onPlay }) {
    const ids = Object.keys(byId);
    const slots = [...el.querySelectorAll('.slot')];
    const list = $('.draw', el);
    const btn = $('.draw-btn', el);
    btn.disabled = true;
    btn.textContent = t('campaign.drawing');
    $('.prog', el).textContent = t('campaign.drawing');
    slots.forEach((s) => {
      s.className = 'slot rolling';
      $('.grade', s).textContent = '';
    });
    let landed = 0;
    let tick = 0;
    clearInterval(this.drawTimer);
    this.drawTimer = setInterval(() => {
      tick++;
      // les que encara roden canvien de nom
      for (let i = landed; i < slots.length; i++) {
        const c = byId[ids[(Math.random() * ids.length) | 0]];
        $('.cname', slots[i]).textContent = c.short;
        $('.ctown', slots[i]).textContent = c.town;
      }
      // cada 3 tocs se n'atura una
      if (tick > 10 && tick % 3 === 0) {
        const s = slots[landed];
        const c = byId[campaign.order[landed]];
        $('.cname', s).textContent = c.short;
        $('.ctown', s).textContent = c.town;
        s.className = `slot landed ${landed === 0 ? 'current' : 'locked'}`;
        list.scrollTop = s.offsetTop - list.clientHeight / 2;
        onDrawTick?.();
        landed++;
        if (landed === slots.length) {
          clearInterval(this.drawTimer);
          list.scrollTo({ top: 0, behavior: 'instant' });
          onDrawEnd?.();
          const first = byId[campaign.order[0]];
          $('.prog', el).textContent = t('campaign.progress', { done: 0, n: slots.length });
          btn.disabled = false;
          btn.classList.remove('draw-btn');
          btn.textContent = t('campaign.play', { n: 1, total: slots.length, court: first.short });
          btn.replaceWith(btn.cloneNode(true));
          $('.play', el).addEventListener('click', onPlay);
        }
      }
    }, 70);
  }

  hideTitle() {
    $('#title', this.root).hidden = true;
  }

  // ---------- HUD ----------
  showHUD(court) {
    this.hideTitle();
    $('#result', this.root).hidden = true;
    this.hud.hidden = false;
    $('#court-name', this.root).textContent = court.total ? `${court.level + 1}/${court.total} · ${court.short}` : court.short;
    $('#hint', this.root).classList.remove('gone');
  }

  hideHUD() {
    this.hud.hidden = true;
  }

  bindControls({ onBreathe, onMute, muted }) {
    const b = $('#breathe', this.root);
    const on = (e) => {
      e.preventDefault();
      b.setPointerCapture?.(e.pointerId);
      onBreathe(true);
    };
    const off = () => onBreathe(false);
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off);
    b.addEventListener('pointercancel', off);
    b.addEventListener('lostpointercapture', off);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    const m = $('#mute', this.root);
    const paint = (v) => (m.textContent = v ? '🔇' : '🔊');
    paint(muted);
    m.addEventListener('click', () => paint(onMute()));
  }

  setBreathing(on) {
    $('#breathe', this.root).classList.toggle('on', on);
    document.body.classList.toggle('breathing', on);
  }

  setBreatheEnabled(on) {
    $('#breathe', this.root).disabled = !on;
  }

  setPressure(v) {
    const p = Math.round(v);
    $('#p-val', this.root).textContent = `${p}%`;
    const fill = $('#p-fill', this.root);
    fill.style.width = `${v}%`;
    const hue = 120 - Math.min(120, v * 1.2);
    fill.style.background = `hsl(${hue} 85% 50%)`;
    this.vignette.style.opacity = Math.max(0, (v - 35) / 65).toFixed(3);
    document.body.classList.toggle('panic', v > 75);
  }

  setClock(s, active) {
    const el = $('#shotclock', this.root);
    el.classList.toggle('active', active);
    el.classList.toggle('low', active && s < 2);
    $('b', el).textContent = Math.max(0, Math.ceil(s));
  }

  setShot(n) {
    $('#shot-n', this.root).textContent = t('shot_of', { n });
  }

  setScore(home, away) {
    $('#sc-home', this.root).textContent = home;
    $('#sc-away', this.root).textContent = away;
  }

  setPower(visible, power, guide, center = 0.5) {
    const el = $('#power', this.root);
    el.hidden = !visible;
    if (!visible) return;
    $('i', el).style.height = `${power * 100}%`;
    const sweet = $('.sweet', el);
    sweet.hidden = !guide;
    if (guide) {
      sweet.style.bottom = `${(center - guide) * 100}%`;
      sweet.style.height = `${guide * 200}%`;
    }
  }

  hideHint() {
    $('#hint', this.root).classList.add('gone');
  }

  toast(text, kind = '', dur = 1400) {
    const el = this.toastEl;
    el.className = '';
    el.textContent = text;
    void el.offsetWidth;
    el.className = `show ${kind}`;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => (el.className = ''), dur);
  }

  // ---------- bafarades ----------
  bubble(text, team, anchor, dur = 2.4) {
    const el = h(`<div class="bubble ${team}"><span>${esc(text)}</span></div>`);
    $('#bubbles', this.root).appendChild(el);
    const b = { el, anchor, ttl: dur };
    this.bubbles.push(b);
    if (this.bubbles.length > 3) this.removeBubble(this.bubbles[0]);
    return b;
  }

  removeBubble(b) {
    b.el.remove();
    this.bubbles = this.bubbles.filter((x) => x !== b);
  }

  clearBubbles() {
    [...this.bubbles].forEach((b) => this.removeBubble(b));
  }

  updateBubbles(dt, camera) {
    const v = new THREE.Vector3();
    const W = window.innerWidth;
    const H = window.innerHeight;
    for (const b of [...this.bubbles]) {
      b.ttl -= dt;
      if (b.ttl <= 0) {
        this.removeBubble(b);
        continue;
      }
      let x = W / 2;
      let y = H * 0.32;
      if (b.anchor) {
        b.anchor.getWorldPosition(v);
        v.y += 0.25;
        v.project(camera);
        if (v.z < 1) {
          x = (v.x * 0.5 + 0.5) * W;
          y = (-v.y * 0.5 + 0.5) * H;
        }
      }
      // la bafarada sencera ha de cabre a la pantalla (mesurem l'amplada real)
      const half = (b.w ||= b.el.offsetWidth) / 2 + 8;
      x = Math.max(half, Math.min(W - half, x));
      y = Math.max(150, Math.min(H - 180, y));
      b.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      b.el.style.opacity = Math.min(1, b.ttl * 3);
    }
  }

  // ---------- resultat ----------
  async showResult(data, { onRetry, onNext, onMenu, hasNext }) {
    this.hideHUD();
    this.clearBubbles();
    this.vignette.style.opacity = 0;
    document.body.classList.remove("panic", "breathing");
    const el = $('#result', this.root);
    el.hidden = false;
    const canvas = await drawCard(data);
    const url = canvas.toDataURL('image/png');
    el.innerHTML = `
      <div class="panel result">
        <img class="card" alt="${t('card.title')}" src="${url}">
        ${data.total ? `<p class="verdict ${data.passed ? 'ok' : 'ko'}">${t(data.campaignDone ? 'campaign.complete' : data.passed ? 'campaign.passed' : 'campaign.failed')}</p>` : ''}
        <div class="btns">
          <button class="primary retry" type="button">${t('btn.retry')}</button>
          ${hasNext ? `<button class="next" type="button">${t('btn.next')}</button>` : ''}
          <button class="share" type="button">${t('btn.share')}</button>
          <a class="download" download="pressure-acta-${data.court.id}.png" href="${url}">${t('btn.download')}</a>
          <button class="menu" type="button">${t('btn.menu')}</button>
        </div>
      </div>`;
    $('.retry', el).addEventListener('click', onRetry);
    $('.menu', el).addEventListener('click', onMenu);
    if (hasNext) $('.next', el).addEventListener('click', onNext);
    const shareBtn = $('.share', el);
    shareBtn.addEventListener('click', async () => {
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
      const file = new File([blob], `pressure-acta-${data.court.id}.png`, { type: 'image/png' });
      const text = t('share_text', { grade: data.grade, court: data.court.short });
      try {
        if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text });
        else if (navigator.share) await navigator.share({ text, url: location.href });
        else $('.download', el).click();
      } catch {
        /* cancel·lat */
      }
    });
  }

  hideResult() {
    $('#result', this.root).hidden = true;
  }
}

export function bestGrades() {
  try {
    return JSON.parse(localStorage.getItem('pressure.best') || '{}');
  } catch {
    return {};
  }
}

export function saveBest(courtId, grade) {
  const b = bestGrades();
  if (!b[courtId] || GRADE_ORDER.indexOf(grade) < GRADE_ORDER.indexOf(b[courtId])) {
    b[courtId] = grade;
    localStorage.setItem('pressure.best', JSON.stringify(b));
  }
}

// ---------- acta en PNG ----------
async function drawCard(d) {
  await document.fonts?.ready;
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const F = (w, s) => `${w} ${s}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  g.fillStyle = '#f3efe4';
  g.fillRect(0, 0, W, H);
  // ratlles de paper
  g.strokeStyle = 'rgba(30,40,60,0.07)';
  g.lineWidth = 2;
  for (let y = 300; y < H - 120; y += 56) {
    g.beginPath();
    g.moveTo(60, y);
    g.lineTo(W - 60, y);
    g.stroke();
  }
  // capçalera
  g.fillStyle = '#14161b';
  g.fillRect(0, 0, W, 210);
  g.fillStyle = '#ffffff';
  g.font = F(800, 96);
  g.textBaseline = 'alphabetic';
  g.fillText(t('card.title'), 60, 120);
  g.font = F(600, 40);
  g.fillStyle = '#ff7a3d';
  fitText(g, `${d.total ? t('card.level', { n: d.level + 1, total: d.total }) + ' · ' : ''}${d.court.name} · ${d.court.town}`, 60, 178, W - 120, F, 600, 40);

  // resultat gran
  const res = t('result.' + d.kind);
  g.fillStyle = d.kind === 'win' ? '#1f8a4c' : d.kind === 'tie' ? '#c78a12' : '#b3261e';
  g.font = F(800, 120);
  fitText(g, res.toUpperCase(), 60, 360, W - 440, F, 800, 120);
  g.fillStyle = '#14161b';
  g.font = F(700, 64);
  g.fillText(`${t('home')} ${d.home} – ${d.away} ${t('away')}`, 60, 440);

  // nota
  g.save();
  g.translate(W - 185, 385);
  g.rotate(-0.12);
  g.strokeStyle = '#b3261e';
  g.lineWidth = 10;
  g.beginPath();
  g.arc(0, 0, 108, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#b3261e';
  g.font = F(800, d.grade.length > 1 ? 112 : 142);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(d.grade, 0, 8);
  g.font = F(700, 30);
  g.fillText(t("card.grade").toUpperCase(), 0, 80);
  g.restore();

  // files
  const rows = [
    [t('card.shots'), `${d.makes}/2`],
    [t('card.maxp'), `${Math.round(d.maxPressure)}%`],
    [t('card.time'), `${d.timeAtLine.toFixed(1)} s`],
    [t('card.airballs'), String(d.airballs)],
    [t('card.violations'), String(d.violations)],
  ];
  let y = 560;
  for (const [k, v] of rows) {
    g.fillStyle = '#4a4f59';
    g.font = F(600, 50);
    g.textAlign = 'left';
    g.fillText(k, 60, y);
    g.fillStyle = '#14161b';
    g.font = F(800, 56);
    g.textAlign = 'right';
    g.fillText(v, W - 60, y);
    y += 92;
  }
  g.textAlign = 'left';
  // barra de pressió
  g.fillStyle = '#ddd6c6';
  g.fillRect(60, y - 20, W - 120, 26);
  g.fillStyle = `hsl(${120 - Math.min(120, d.maxPressure * 1.2)} 80% 45%)`;
  g.fillRect(60, y - 20, ((W - 120) * d.maxPressure) / 100, 26);

  // cita
  g.fillStyle = '#14161b';
  g.font = F('italic 700', 54);
  wrap(g, `“${d.quote}”`, 60, y + 110, W - 120, 64);

  // peu
  g.fillStyle = '#14161b';
  g.fillRect(0, H - 100, W, 100);
  g.fillStyle = '#ffffff';
  g.font = F(700, 38);
  g.fillText(t('card.footer'), 60, H - 38);
  g.textAlign = 'right';
  g.fillStyle = '#9aa3b2';
  g.fillText(new Date().toLocaleDateString('ca-ES'), W - 60, H - 38);
  return c;
}

function fitText(g, text, x, y, maxW, F, w, size) {
  while (g.measureText(text).width > maxW && size > 20) {
    size -= 2;
    g.font = F(w, size);
  }
  g.fillText(text, x, y);
}

function wrap(g, text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > maxW && line) {
      g.fillText(line, x, y);
      line = w;
      y += lh;
    } else line = test;
  }
  g.fillText(line, x, y);
}
