import * as THREE from 'three';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import './style.css';
import { COURTS, courtAt } from './courts.js';
import { loadCampaign, newCampaign, saveCampaign, record, cleared, campaignGrade, finished, LIVES } from './campaign.js';
import { t, pickLine, pickQuote } from './i18n/index.js';
import { createRenderer, buildArena, disposeGroup, RELEASE, FT_Z, HOOP } from './scene.js';
import { Ball, idealSpeed, launchVelocity, previewPoints } from './ball.js';
import { Input } from './input.js';
import { Pressure, computeGrade, GRADE_ORDER, SHOT_CLOCK, SPIKES } from './pressure.js';
import { Crowd } from './crowd.js';
import { AudioFX } from './audio.js';
import { UI, bestGrades, saveBest } from './ui.js';

const HOME0 = 48;
const AWAY0 = 49;
const CAM_BASE = new THREE.Vector3(0, 2.3, 8.7);
const CAM_LOOK = new THREE.Vector3(0, 2.55, 0);
const deg = THREE.MathUtils.degToRad;
const clamp = THREE.MathUtils.clamp;
const damp = (a, b, k, dt) => THREE.MathUtils.lerp(a, b, 1 - Math.exp(-k * dt));
const rand = ([a, b]) => a + Math.random() * (b - a);
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.15;
export const SWEET = 0.53;
const AIM_RANGE = 4; // graus màxims de desviació lateral
const speedFactor = (p) => 1 + court.power * (p - SWEET);

// ---------- món ----------
const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 80);
camera.position.copy(CAM_BASE);
const audio = new AudioFX();
const ui = new UI(document.getElementById('ui'));
const ball = new Ball();
scene.add(ball.mesh);

const dots = new THREE.Group();
const dotGeo = new THREE.SphereGeometry(0.024, 8, 6);
const dotMat = new THREE.MeshBasicMaterial({ color: '#ffd84a', transparent: true, opacity: 0.6, depthWrite: false });
const dotPts = [];
for (let i = 0; i < 8; i++) {
  const d = new THREE.Mesh(dotGeo, dotMat);
  d.scale.setScalar(1 - i * 0.08);
  dots.add(d);
  dotPts.push(d.position);
}
dots.visible = false;
scene.add(dots);

let arena = null;
let crowd = null;
let campaign = loadCampaign();
let court = courtAt(COURTS[0].id, 0, COURTS.length);
let courtKey = null;
let pressure = new Pressure(court);
let G = null; // estat de la ronda
let state = 'title';
let stateT = 0;
let time = 0;
const look = CAM_LOOK.clone();

// el teu jugador: dorsal triat a l'atzar la primera vegada i sempre el mateix (desat al navegador)
const DORSAL = (() => {
  try {
    let d = localStorage.getItem('pressure.dorsal');
    if (!d) {
      d = Math.random() < 0.04 ? '00' : String(Math.floor(Math.random() * 100));
      localStorage.setItem('pressure.dorsal', d);
    }
    return d;
  } catch {
    return '7';
  }
})();

function loadCourt(id, level) {
  courtKey = `${id}:${level}`;
  court = courtAt(id, level, COURTS.length);
  if (arena) {
    scene.remove(arena.group);
    scene.remove(crowd.group);
    disposeGroup(arena.group);
  }
  arena = buildArena(court, renderer, { dorsal: DORSAL });
  // a les pistes fàcils, la pista és teva; des del nivell Mitjà hi baixen l'àrbitre i els entrenadors
  arena.staff.group.visible = court.difficulty !== 'easy';
  scene.add(arena.group);
  crowd = new Crowd(arena.seats, court);
  crowd.camera = camera;
  scene.add(crowd.group);
  scene.background = new THREE.Color(court.background);
  renderer.toneMappingExposure = court.exposure ?? 1.05;
  document.documentElement.style.setProperty("--rival", court.rivalColor);
  ball.hold(new THREE.Vector3(0, 1.25, FT_Z + 0.2));
}

let learned = (() => {
  try {
    return localStorage.getItem('pressure.learned') === '1';
  } catch {
    return false;
  }
})();

// ---------- entrada ----------
const input = new Input(canvas, {
  onShoot: (p, a) => shoot(p, a),
  onBreathe: (on) => {
    ui.setBreathing(on);
  },
  onAnyInput: () => {
    audio.ensure();
    if (state === 'aim' && G && !G.clockStarted) G.clockStarted = true;
  },
  onPress: () => ui.hideHint(),
});
ui.bindControls({
  onBreathe: (on) => {
    audio.ensure();
    if (state === 'aim' && G && !G.clockStarted) G.clockStarted = true;
    input.setBreathing(on);
  },
  onMute: () => {
    audio.setMuted(!audio.muted);
    return audio.muted;
  },
  muted: audio.muted,
});

// ---------- temporitzadors (es cancel·len en reiniciar o tornar al menú) ----------
const timers = new Set();
function later(fn, ms) {
  const id = setTimeout(() => {
    timers.delete(id);
    fn();
  }, ms);
  timers.add(id);
}
function clearTimers() {
  for (const id of timers) clearTimeout(id);
  timers.clear();
  crowd?.clearTimers();
}

// ---------- flux ----------
/** Carrega (si cal) la pista que toca en aquesta posició de la campanya. */
function loadLevel(level) {
  const id = campaign.order[level];
  if (courtKey !== `${id}:${level}`) loadCourt(id, level);
}

function showTitle({ autoDraw = false } = {}) {
  clearTimers();
  ui.clearBubbles();
  state = 'title';
  if (campaign) loadLevel(campaign.level);
  ui.showTitle(
    { courts: COURTS, campaign, best: bestGrades(), maxLives: LIVES, autoDraw },
    {
      onDraw: () => {
        audio.ensure();
        campaign = newCampaign();
        saveCampaign(campaign);
        return campaign;
      },
      onDrawTick: () => audio.bounce(0.25),
      onDrawEnd: () => {
        audio.whistle(false);
        loadLevel(0);
      },
      onPlay: () => startGame(),
      onReset: () => {
        campaign = null;
        saveCampaign(null);
        showTitle();
      },
    },
  );
}

function startGame(level) {
  clearTimers();
  audio.ensure();
  if (!campaign || finished(campaign)) {
    campaign = newCampaign();
    saveCampaign(campaign);
  }
  loadLevel(level ?? campaign.level);
  pressure = new Pressure(court);
  G = {
    shot: 1,
    attempts: 0,
    makes: 0,
    airballs: 0,
    violations: 0,
    timeAtLine: 0,
    clock: SHOT_CLOCK,
    clockStarted: false,
    nextShout: 1.6,
    spikeCD: 0,
    outcome: null,
    wob: { aim: 0, power: 0 },
    heartT: 0,
    netT: 0,
    jump: 0,
    dip: 0,
  };
  ui.hideResult();
  ui.clearBubbles();
  ui.showHUD(court, campaign, LIVES);
  if (learned) ui.hideHint(); // el text llarg només la primera vegada; després, només la mà fantasma
  ui.setShot(1);
  ui.setScore(HOME0, AWAY0);
  ui.setPressure(pressure.value);
  ui.setClock(SHOT_CLOCK, false);
  ui.setBreatheEnabled(false);
  arena.shooter.root.position.set(0, 0, FT_Z + 0.42);
  arena.shooter.root.rotation.y = 0;
  ball.hold(new THREE.Vector3(0, 1.25, FT_Z + 0.2));
  crowd.setMode('idle');
  setState('intro');
  audio.whistle(true);
}

function setState(s) {
  state = s;
  stateT = 0;
  if (s === 'aim') {
    G.clock = SHOT_CLOCK;
    G.clockStarted = G.shot > 1;
    G.outcome = null;
    ball.hold(RELEASE);
    crowd.setMode('idle');
    input.setEnabled(true);
    ui.setBreatheEnabled(true);
  } else {
    input.setEnabled(false);
    ui.showGhost(false);
    ui.setBreatheEnabled(false);
    ui.setPower(false);
    dots.visible = false;
  }
  if (s === 'flight') crowd.setMode('watch');
}

function shoot(power, aim) {
  if (state !== 'aim') return;
  const w = pressure.wobble;
  const p = clamp(power + G.wob.power + gauss() * 0.012 * w, 0, 1);
  const yaw = -deg(aim * AIM_RANGE + G.wob.aim + gauss() * 0.5 * w);
  const v = idealSpeed(RELEASE) * speedFactor(p);
  ball.launch(RELEASE, launchVelocity(RELEASE, v, yaw));
  audio.squeak();
  ui.hideHint();
  if (!learned) {
    learned = true;
    try {
      localStorage.setItem('pressure.learned', '1');
    } catch {
      /* res */
    }
  }
  G.jump = 1;
  setState('flight');
}

function say(line) {
  const [a, b] = line.who.split('_');
  const team = a === 'coach' ? b : a;
  const person = arena?.staff.group.visible ? arena.staff[line.who] : null;
  const sp = person || a === 'ref' || a === 'coach' ? null : crowd.pick(line.who);
  if (sp) sp.act(line.action, 1.9);
  if (person) person.talk = 1.8;
  const long = line.text.length > 40;
  ui.bubble(line.text, team, person?.head || sp?.head || null, a === 'ref' && !person ? 1.6 : long ? 3.8 : 2.4, a === 'coach' ? t('staff.' + line.who) : '');
  audio.say(line.id);
  return line;
}

function refSay(i) {
  say(pickLine('ref', (l) => l.id === `ref_0${i}`));
}

function crowdShout() {
  // des del nivell Mitjà, de tant en tant parla l'àrbitre o un entrenador
  if (arena.staff.group.visible && Math.random() < 0.25) {
    const line = say(pickLine('staff'));
    if (G.spikeCD <= 0 && line.who !== 'ref') {
      pressure.add(line.who === 'coach_rival' ? SPIKES.shoutRival : SPIKES.shoutOwn);
      G.spikeCD = 1.2;
    }
    return;
  }
  const rival = Math.random() < court.rivalShare;
  const line = say(pickLine(rival ? 'idle_rival' : 'idle_own'));
  if (G.spikeCD <= 0) {
    pressure.add(line.action === 'phone' ? SPIKES.phone : rival ? SPIKES.shoutRival : SPIKES.shoutOwn);
    G.spikeCD = 1.2;
  }
}

function resolve(outcome) {
  G.outcome = outcome;
  G.attempts++;
  if (outcome === 'make' || outcome === 'swish') {
    G.makes++;
    ui.setScore(HOME0 + G.makes, AWAY0);
    ui.toast(t(outcome === 'swish' ? 'swish' : 'made'), 'good');
    pressure.add(SPIKES.make);
    crowd.react('make');
    audio.cheer(0.8);
    later(() => say(pickLine('make')), 250);
  } else if (outcome === 'miss') {
    pressure.add(SPIKES.rim);
    ui.toast(t('miss'), 'bad');
    crowd.react('miss');
    audio.groan();
    later(() => say(pickLine('miss_rim')), 250);
  } else if (outcome === 'airball') {
    G.airballs++;
    pressure.add(SPIKES.airball);
    ui.toast(t('airball'), 'bad');
    crowd.react('airball');
    audio.groan();
    audio.cheer(0.6);
    later(() => say(pickLine('airball')), 250);
  } else if (outcome === 'violation') {
    G.violations++;
    pressure.add(SPIKES.violation);
    audio.whistle(true);
    ui.toast(t('violation'), 'info', 1800);
    crowd.react('miss');
    say(pickLine('violation', (l) => l.who === 'ref'));
    later(() => say(pickLine('violation', (l) => l.who !== 'ref')), 1300);
  }
  setState('outcome');
}

function flee() {
  setState('fled');
  G.fled = true;
  ui.toast(t('fled'), 'bad', 2200);
  crowd.react('flee');
  audio.groan();
  audio.whistle(true);
  say(pickLine('subbed_out'));
}

function finish() {
  const fled = !!G.fled;
  const kind = fled ? 'fled' : G.makes === 2 ? 'win' : G.makes === 1 ? 'tie' : 'loss';
  if (kind === 'win') {
    crowd.react('win');
    audio.cheer(1.4);
    say(pickLine('win'));
  }
  const data = {
    court,
    kind,
    makes: G.makes,
    shots: G.attempts,
    maxPressure: pressure.max,
    timeAtLine: G.timeAtLine,
    airballs: G.airballs,
    violations: G.violations,
    fled,
  };
  data.grade = computeGrade(data);
  data.quote = pickQuote(kind);
  saveBest(court.id, data.grade);
  // progrés de la campanya: superar obre la següent pista; no superar treu una vida
  const lvl = court.level;
  const rec = record(campaign, data, GRADE_ORDER);
  saveCampaign(campaign);
  state = 'result';
  stateT = 0;
  later(() => {
    if (rec.done || rec.over) showFinal(lvl);
    else
      ui.showStep(
        { ...data, ...rec, level: lvl, total: court.total, lives: campaign.lives, maxLives: LIVES, next: courtAt(campaign.order[campaign.level], campaign.level, court.total) },
        { onGo: () => startGame(campaign.level), onMenu: () => showTitle() },
      );
  }, kind === 'win' ? 1700 : 1100);
}

/** Acta de la campanya: només quan has guanyat totes les pistes o t'has quedat sense vides. */
function showFinal(lastLevel) {
  const last = courtAt(campaign.order[lastLevel], lastLevel, campaign.order.length);
  ui.showResult(
    {
      campaign,
      cleared: cleared(campaign),
      total: campaign.order.length,
      grade: campaignGrade(campaign),
      quote: pickQuote(campaign.done ? 'win' : 'loss'),
      last,
      maxLives: LIVES,
    },
    {
      onNew: () => {
        campaign = null;
        saveCampaign(null);
        showTitle({ autoDraw: true });
      },
      onMenu: () => showTitle(),
    },
  );
}

// ---------- bucle ----------
function update(dt) {
  stateT += dt;
  input.update(dt);
  const w = pressure.wobble;

  if (state === 'intro') {
    if (stateT > 1.2) tickShouts(dt);
    if (stateT > 2.3) setState('aim');
  } else if (state === 'aim') {
    G.timeAtLine += dt;
    if (!G.clockStarted && G.shot === 1 && stateT > 3) G.clockStarted = true;
    if (G.clockStarted) G.clock -= dt;
    // ajuda subtil: la mà fantasma surt si encara no has tirat mai, o si portes una estona quiet
    ui.showGhost(!input.charging && !input.breathing && stateT > (learned ? 2.6 : 0.5));
    pressure.update(dt, { atLine: true, breathing: input.breathing });
    tickShouts(dt);
    G.wob.aim = w * (3.2 * Math.sin(time * 2.3) + 1.6 * Math.sin(time * 5.9 + 1.3));
    G.wob.power = w * (0.09 * Math.sin(time * 1.7 + 2) + 0.04 * Math.sin(time * 4.4));
    if (input.charging) {
      const p = clamp(input.power + G.wob.power, 0, 1);
      const yaw = -deg(input.aim * AIM_RANGE + G.wob.aim);
      const v = launchVelocity(RELEASE, idealSpeed(RELEASE) * speedFactor(p), yaw);
      previewPoints(RELEASE, v, dotPts.length, 0.2 + 0.25 * Math.min(1, input.power * 3), dotPts);
      dots.visible = true;
      ui.setPower(true, p, court.guide, SWEET);
      G.dip = input.power;
    } else {
      dots.visible = false;
      ui.setPower(false);
      G.dip = 0;
    }
    // batec
    if (pressure.value > 55) {
      G.heartT -= dt;
      if (G.heartT <= 0) {
        audio.heartbeat(w);
        G.heartT = 60 / (70 + pressure.value * 0.9);
      }
    }
    ui.setClock(G.clock, G.clockStarted);
    if (pressure.full) flee();
    else if (G.clock <= 0) resolve('violation');
  } else if (state === 'flight' || state === 'outcome') {
    for (const e of ball.update(dt)) {
      if (e.type === 'rim') audio.rim(e.strength);
      else if (e.type === 'board') audio.board(e.strength);
      else if (e.type === 'floor') audio.bounce(e.strength);
      else if (e.type === 'score') {
        audio.swish();
        G.netT = 0.7;
        if (state === 'flight') resolve(e.swish ? 'swish' : 'make');
      }
    }
    if (state === 'flight' && !G.outcome) {
      if (ball.floorHits > 0 || ball.t > 4) resolve(ball.touchedRim || ball.touchedBoard ? 'miss' : 'airball');
    }
    if (state === 'outcome' && stateT > 2.1) {
      if (pressure.full) flee();
      else if (G.shot === 1) {
        G.shot = 2;
        ui.setShot(2);
        audio.whistle();
        refSay(1);
        setState('aim');
      } else finish();
    }
  } else if (state === 'fled') {
    ball.update(dt);
    if (stateT > 2.4) finish();
  } else if (state === 'result') {
    ball.update(dt);
  }

  if (state !== 'title') ui.setPressure(pressure.value);
  const crowdLevel = state === 'aim' ? (input.breathing ? 0 : 0.2 + 0.6 * w) : state === 'title' ? 0 : 0.25;
  audio.setCrowd(crowdLevel);
  if (crowd) crowd.update(dt, time, state === 'aim' || state === 'intro' ? w : 0);
  animateShooter(dt);
  animateStaff(dt);
  animateNet(dt);
  updateCamera(dt, w);
  ui.updateBubbles(dt, camera);
}

function tickShouts(dt) {
  G.nextShout -= dt;
  G.spikeCD -= dt;
  if (G.nextShout <= 0) {
    crowdShout();
    G.nextShout = rand(court.shoutEvery) * (1 - 0.3 * pressure.wobble);
  }
}

/** Àrbitre i entrenadors: es balancegen i gesticulen mentre parlen. */
function animateStaff(dt) {
  if (!arena?.staff.group.visible) return;
  for (const who of ['ref', 'coach_own', 'coach_rival']) {
    const p = arena.staff[who];
    p.talk = Math.max(0, p.talk - dt);
    const k = Math.min(1, p.talk * 2);
    const ph = time * 7 + (who.length * 1.7);
    p.arms[1].rotation.x = damp(p.arms[1].rotation.x, -k * (1.6 + 0.5 * Math.sin(ph)), 10, dt);
    p.arms[0].rotation.z = damp(p.arms[0].rotation.z, who === 'ref' ? 0 : -0.25 - k * 0.3, 10, dt);
    p.root.position.y = Math.abs(Math.sin(ph * 0.5)) * 0.04 * k;
    p.head.rotation.y = Math.sin(time * 0.6 + who.length) * 0.3;
  }
}

const pose = { arm: 1.0, fore: 1.3, run: 0 };
function animateShooter(dt) {
  if (!arena) return;
  const s = arena.shooter;
  let arm = 1.0;
  let fore = 1.3;
  let run = 0;
  if (state === 'aim') {
    arm = 2.45 - G.dip * 0.25;
    fore = 0.9 + G.dip * 0.3;
  } else if (state === 'flight' || (state === 'outcome' && stateT < 0.8)) {
    arm = 2.95;
    fore = 0.1;
  } else if (state === 'fled') {
    run = 1;
  }
  pose.arm = damp(pose.arm, arm, 14, dt);
  pose.fore = damp(pose.fore, fore, 14, dt);
  pose.run = damp(pose.run, run, 8, dt);
  const sw = Math.sin(time * 16) * pose.run;
  s.arms.forEach((a, i) => {
    a.rotation.x = pose.arm * (1 - pose.run) + sw * (i ? 1 : -1) * 0.9;
    a.userData.fore.rotation.x = pose.fore * (1 - pose.run) + pose.run * 1.2;
  });
  s.legs.forEach((l, i) => (l.rotation.x = sw * (i ? -1 : 1) * 0.8));
  if (G) {
    G.jump = Math.max(0, G.jump - dt * 2.2);
    s.root.position.y = -G.dip * 0.07 + Math.sin(G.jump * Math.PI) * 0.12 * (G.jump > 0 ? 1 : 0);
  }
  if (state === 'fled') {
    s.root.rotation.y = damp(s.root.rotation.y, -Math.PI / 2 - 0.5, 6, dt);
    if (stateT > 0.3) {
      s.root.position.x += dt * 4.2;
      s.root.position.z += dt * 2.4;
    }
  }
  if (state === 'aim') ball.hold(RELEASE.clone().setY(RELEASE.y - G.dip * 0.22));
  if (state === 'intro' || state === 'title') ball.hold(new THREE.Vector3(0, 1.25 + Math.abs(Math.sin(time * 3)) * 0.0, FT_Z + 0.2));
}

function animateNet(dt) {
  if (!arena || !G) return;
  G.netT = Math.max(0, G.netT - dt);
  const k = G.netT / 0.7;
  arena.net.scale.set(1 - 0.15 * k, 1 + 0.35 * Math.sin(k * Math.PI), 1 - 0.15 * k);
  arena.net.rotation.y = Math.sin(time * 30) * 0.08 * k;
}

function updateCamera(dt, w) {
  if (state === 'title') {
    const a = time * 0.12;
    camera.position.set(Math.sin(a) * 6, 3.2 + Math.sin(time * 0.3) * 0.4, 5 + Math.cos(a) * 5);
    look.set(0, 2.2, 1.5);
    camera.lookAt(look);
    return;
  }
  const target = CAM_BASE.clone();
  if (state === 'intro') {
    const k = Math.min(1, stateT / 2.2);
    const e = 1 - Math.pow(1 - k, 3);
    target.lerpVectors(new THREE.Vector3(2.5, 3.6, 12.5), CAM_BASE, e);
  }
  const lookTarget = CAM_LOOK.clone();
  if (state === 'aim') {
    target.x += w * 0.06 * Math.sin(time * 1.1);
    target.y += w * 0.04 * Math.sin(time * 1.7);
    if (input.breathing) target.z -= 0.25;
  }
  if (state === 'flight' || state === 'outcome') {
    lookTarget.lerp(ball.pos, 0.25);
  }
  if (state === 'fled' || (state === 'result' && G?.fled)) {
    lookTarget.copy(arena.shooter.root.position).setY(1.3);
    target.set(1.5, 2.4, 10.5);
  }
  camera.position.lerp(target, 1 - Math.exp(-(state === 'intro' ? 30 : 4) * dt));
  look.lerp(lookTarget, 1 - Math.exp(-4 * dt));
  camera.lookAt(look);
}

function resize() {
  const W = window.innerWidth;
  const H = window.innerHeight;
  renderer.setSize(W, H);
  camera.aspect = W / H;
  const portrait = camera.aspect < 0.9;
  CAM_BASE.set(0, portrait ? 2.45 : 2.3, portrait ? 9.6 : 8.7);
  CAM_LOOK.set(0, portrait ? 2.1 : 2.55, 0);
  const v = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(deg(23)) / camera.aspect));
  camera.fov = clamp(v, 32, 62);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const timer = new THREE.Timer();
timer.connect(document);
renderer.setAnimationLoop((t) => {
  timer.update(t);
  const dt = Math.min(timer.getDelta(), 0.05);
  time += dt;
  update(dt);
  renderer.render(scene, camera);
});

// arrencada
audio.loadVoices();
Promise.all(["600", "700", "800"].map((w) => document.fonts?.load(`${w} 64px "Barlow Condensed"`))).catch(() => {}).then(() => {
  bootCourt();
  showTitle();
});
if (!document.fonts) {
  bootCourt();
  showTitle();
}
function bootCourt() {
  if (campaign) loadLevel(campaign.level);
  else loadCourt(COURTS[0].id, 0);
}
// per a proves des de la consola (només en desenvolupament)
if (import.meta.env.DEV) window.__pressure = { shoot, startGame,  get state() { return state; }, get pressure() { return pressure; }, get G() { return G; }, ball, HOOP, camera, get arena() { return arena; } };
