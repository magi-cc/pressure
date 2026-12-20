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
          <div id="trail"></div>
          <div class="pressure">
            <div class="plabel"><span>${t('pressure')}</span><b id="p-val">0%</b></div>
            <div class="pbar"><i id="p-fill"></i></div>
          </div>
        </div>
        <div id="shotclock"><b>5</b><span>s</span></div>
        <div id="power" hidden><div class="sweet"></div><i></i></div>
        <div id="hint">${t('howto_touch')}</div>
        <div id="ghost" aria-hidden="true"><i></i><span>${t('ghost')}</span></div>
        <button id="breathe" type="button"><b>${t('breathe')}</b><span>${t('breathe_hint')}</span></button>
        <button id="mute" type="button" aria-label="${t('sound')}"></button>
      </div>
      <div id="toast"></div>
      <div id="title" class="screen"></div>
      <div id="step" class="screen" hidden></div>
      <div id="result" class="screen" hidden></div>
    `;
    this.hud = $('#hud', root);
    this.toastEl = $('#toast', root);
    this.bubbles = [];
    this.vignette = $('#vignette', root);
    this.shownAt = 0;
    // teclat: ESPAI o RETORN prem el botó principal de la pantalla que es veu (sense tocar el ratolí)
    const primary = () => {
      if (performance.now() - this.shownAt < 450) return null; // que l'espai del darrer tir no salti la pantalla
      for (const [screen, sel] of [['#step', '.go'], ['#result', '.new'], ['#title', '.play']]) {
        const s = $(screen, root);
        if (!s.hidden) return $(sel, s);
      }
      return null;
    };
    const onKey = (e) => {
      if ((e.code !== 'Space' && e.code !== 'Enter') || !this.hud.hidden) return;
      const btn = primary();
      if (!btn) return;
      e.preventDefault(); // ni scroll ni doble clic al botó que tingui el focus
      if (e.type === 'keydown' && !e.repeat && !btn.disabled) btn.click();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
  }

  // ---------- títol ----------
  showTitle({ courts, campaign, maxLives, autoDraw }, { onDraw, onDrawTick, onDrawEnd, onPlay, onReset }) {
    const el = $('#title', this.root);
    el.hidden = false;
    this.shownAt = performance.now();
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
    const ended = !!campaign && (campaign.done || campaign.over);
    const head = !campaign
      ? t('campaign.intro', { n: total })
      : campaign.done
        ? t('campaign.done', { n: total })
        : campaign.over
          ? t('campaign.over', { done: passedN, n: total })
          : `${t('campaign.progress', { done: passedN, n: total })} · ${hearts(campaign.lives, maxLives)}`;
    const cur = campaign && !ended ? byId[campaign.order[campaign.level]] : null;
    el.innerHTML = `
      <div class="panel">
        <h1>${t('title')}<span class="meter"><i></i></span></h1>
        <p class="sub">${t('subtitle')}</p>
        <p class="pitch">${t('pitch')}</p>
        <div class="camp-head"><h2>${t('campaign.title')}</h2><span class="prog">${head}</span></div>
        <ol class="draw">${Array.from({ length: total }, (_, i) => row(i)).join('')}</ol>
        ${
          !campaign || ended
            ? `<button class="play draw-btn" type="button">${t('campaign.draw')}</button>`
            : `<button class="play" type="button">${t('campaign.play', { n: campaign.level + 1, total, court: esc(cur.short) })}</button>`
        }
        ${campaign && !ended ? `<button class="reset" type="button">${t('campaign.redraw')}</button>` : ''}
        <p class="keys">${t('campaign.rule')}<br>${t('howto_touch')}<br>${t('howto_breathe')}<br><span class="desk">${t('howto_keys')}</span></p>
      </div>`;
    const list = $('.draw', el);
    const cur$ = $('.slot.current', el);
    if (cur$) list.scrollTo({ top: cur$.offsetTop - list.clientHeight / 2, behavior: 'instant' });
    $('.reset', el)?.addEventListener('click', () => {
      if (confirm(t('campaign.redraw_confirm'))) onReset();
    });
    const drawBtn = $('.draw-btn', el);
    const go = () => this.runDraw(el, onDraw(), byId, { onDrawTick, onDrawEnd, onPlay, maxLives });
    if (drawBtn) {
      drawBtn.addEventListener('click', go);
      if (autoDraw) go();
    } else $('.play', el).addEventListener('click', onPlay);
  }

  /** Animació del sorteig: totes les files tremolen i roden noms; s'aturen d'una en una, de fàcil a difícil. */
  runDraw(el, campaign, byId, { onDrawTick, onDrawEnd, onPlay, maxLives }) {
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
          $('.prog', el).innerHTML = `${t('campaign.progress', { done: 0, n: slots.length })} · ${hearts(campaign.lives, maxLives)}`;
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
  showHUD(court, campaign, maxLives) {
    this.hideTitle();
    $('#result', this.root).hidden = true;
    $('#step', this.root).hidden = true;
    this.hud.hidden = false;
    $('#court-name', this.root).textContent = court.total ? `${court.level + 1}/${court.total} · ${court.short}` : court.short;
    $('#hint', this.root).classList.remove('gone');
    // rastre discret: un punt per pista (superades, l'actual, les que falten) i les vides
    const trail = $('#trail', this.root);
    if (campaign) {
      const dots = campaign.order
        .map((id, i) => `<i class="${campaign.grades[id] ? 'ok' : i === court.level ? 'now' : ''}"></i>`)
        .join('');
      const left = campaign.order.length - court.level - 1;
      trail.innerHTML = `<span class="dots">${dots}</span><span class="left">${t('campaign.left', { n: left })}</span><span class="hearts">${hearts(campaign.lives, maxLives)}</span>`;
    } else trail.innerHTML = '';
  }

  /** Mà fantasma sobre la pilota: ensenya el gest (arrossegar avall i deixar anar). */
  showGhost(on) {
    $('#ghost', this.root).classList.toggle('on', on);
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
    this.showGhost(false);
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
  bubble(text, team, anchor, dur = 2.4, name = '') {
    const tag = name ? `<b class="who">${esc(name)}</b>` : '';
    const el = h(`<div class="bubble ${team}">${tag}<span>${esc(text)}</span></div>`);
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
  /** Entre pistes: només el resultat i què ve ara. L'acta surt al final de la campanya. */
  showStep(d, { onGo, onMenu }) {
    this.hideHUD();
    this.clearBubbles();
    this.vignette.style.opacity = 0;
    document.body.classList.remove('panic', 'breathing');
    const el = $('#step', this.root);
    el.hidden = false;
    this.shownAt = performance.now();
    const diff = t('difficulty.' + d.next.difficulty);
    el.innerHTML = `
      <div class="panel step ${d.passed ? 'ok' : 'ko'}">
        <p class="kicker">${d.level + 1}/${d.total} · ${esc(d.court.short)}</p>
        <h2>${t(d.passed ? 'campaign.passed' : 'campaign.failed')}</h2>
        <p class="score">${t('result.' + d.kind)} · ${d.makes}/2</p>
        <p class="hearts big ${d.lostLife ? 'lost' : ''}">${hearts(d.lives, d.maxLives)}</p>
        ${d.lostLife ? `<p class="note">${t('campaign.life_lost', { n: d.lives })}</p>` : ''}
        <p class="next-up">${t('campaign.next_up')}: <b>${d.next.level + 1}/${d.total} · ${esc(d.next.short)}</b> <em class="d-${d.next.difficulty}">${diff}</em></p>
        <div class="btns">
          <button class="primary go" type="button">${t(d.passed ? 'campaign.go' : 'campaign.again')}</button>
          <button class="menu" type="button">${t('btn.menu')}</button>
        </div>
        <p class="kbd-hint">${t('press_space')}</p>
      </div>`;
    $('.go', el).addEventListener('click', onGo);
    $('.menu', el).addEventListener('click', onMenu);
  }

  /** Acta de la campanya: quan ets campió o t'has quedat sense vides. */
  async showResult(data, { onNew, onMenu }) {
    this.hideHUD();
    this.clearBubbles();
    this.vignette.style.opacity = 0;
    document.body.classList.remove('panic', 'breathing');
    $('#step', this.root).hidden = true;
    const el = $('#result', this.root);
    el.hidden = false;
    this.shownAt = performance.now();
    const canvas = await drawCard(data);
    const url = canvas.toDataURL('image/png');
    const win = data.campaign.done;
    el.innerHTML = `
      <div class="panel result">
        <img class="card" alt="${t('campaign.card_title')}" src="${url}">
        <div class="btns">
          <button class="primary new" type="button">${t('campaign.new')}</button>
          <button class="share" type="button">${t('btn.share')}</button>
          <a class="download" download="pressure-acta.png" href="${url}">${t('btn.download')}</a>
          <button class="menu" type="button">${t('btn.menu')}</button>
        </div>
      </div>`;
    $('.new', el).addEventListener('click', onNew);
    $('.menu', el).addEventListener('click', onMenu);
    $('.share', el).addEventListener('click', async () => {
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
      const file = new File([blob], 'pressure-acta.png', { type: 'image/png' });
      const text = t(win ? 'campaign.share_text_win' : 'campaign.share_text_over', { n: data.total, done: data.cleared, grade: data.grade });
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
    $('#step', this.root).hidden = true;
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
  const win = d.campaign.done;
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
  fitText(g, t('campaign.card_title'), 60, 120, W - 120, F, 800, 96);
  g.fillStyle = '#ff7a3d';
  fitText(g, `${t('campaign.last')}: ${d.last.name} · ${d.last.town}`, 60, 178, W - 120, F, 600, 40);

  // resultat gran
  g.fillStyle = win ? '#1f8a4c' : '#b3261e';
  g.font = F(800, 150);
  g.fillText(t(win ? 'campaign.champion' : 'campaign.eliminated'), 60, 380);
  g.fillStyle = '#14161b';
  g.font = F(700, 64);
  g.fillText(`${d.cleared}/${d.total}`, 60, 460);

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
  g.fillText(t('card.grade').toUpperCase(), 0, 80);
  g.restore();

  // tira de pistes: un quadre per pista
  const n = d.total;
  const bw = (W - 120) / n;
  d.campaign.order.forEach((id, i) => {
    const ok = !!d.campaign.grades[id];
    g.fillStyle = ok ? '#1f8a4c' : i === d.campaign.level && !win ? '#b3261e' : '#ddd6c6';
    g.fillRect(60 + i * bw + 3, 500, bw - 6, 34);
  });

  // files
  const s = d.campaign.stats;
  const rows = [
    [t('campaign.cleared'), `${d.cleared}/${d.total}`],
    [t('campaign.lives_left'), `${Math.max(0, d.campaign.lives)}/${d.maxLives}`],
    [t('campaign.shots'), `${s.makes}/${s.shots}`],
    [t('card.maxp'), `${Math.round(s.maxPressure)}%`],
    [t('card.airballs'), String(s.airballs)],
    [t('card.violations'), String(s.violations)],
  ];
  let y = 630;
  for (const [k, v] of rows) {
    g.fillStyle = '#4a4f59';
    g.font = F(600, 48);
    g.textAlign = 'left';
    g.fillText(k, 60, y);
    g.fillStyle = '#14161b';
    g.font = F(800, 54);
    g.textAlign = 'right';
    g.fillText(v, W - 60, y);
    y += 80;
  }
  g.textAlign = 'left';

  // cita
  g.fillStyle = '#14161b';
  g.font = F('italic 700', 52);
  wrap(g, `“${d.quote}”`, 60, y + 50, W - 120, 62);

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

/** Vides com a cors: plens els que queden, buits els perduts. */
function hearts(n, max = 3) {
  const k = Math.max(0, Math.min(max, n));
  return `<span class="lives" aria-label="${t('campaign.lives')}: ${k}">${'♥'.repeat(k)}<s>${'♥'.repeat(max - k)}</s></span>`;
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
