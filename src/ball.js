import * as THREE from 'three';
import { HOOP, BALL_R, ROOM } from './scene.js';

export const G = 9.81;
export const LAUNCH_ANGLE = THREE.MathUtils.degToRad(52);
const STEP = 1 / 240;

/** Velocitat ideal per arribar al centre de l'anella des de `from` amb l'angle donat. */
export function idealSpeed(from, theta = LAUNCH_ANGLE) {
  const d = Math.hypot(HOOP.center.x - from.x, HOOP.center.z - from.z);
  const dh = HOOP.center.y - from.y;
  const c = Math.cos(theta);
  return Math.sqrt((G * d * d) / (2 * c * c * (d * Math.tan(theta) - dh)));
}

export function launchVelocity(from, speed, yawRad, theta = LAUNCH_ANGLE, out = new THREE.Vector3()) {
  const heading = Math.atan2(HOOP.center.x - from.x, HOOP.center.z - from.z) + yawRad;
  const h = Math.cos(theta) * speed;
  return out.set(Math.sin(heading) * h, Math.sin(theta) * speed, Math.cos(heading) * h);
}

// Pilota de competició: pell taronja-marró granulada, costures negres fines
// i retolació blava i groga (nom del joc + insígnia genèrica, sense marques reals).
// Textura equirectangular: u = 0.25 és la cara que mira la càmera quan la tens a les mans.
function ballTexture() {
  const W = 1024;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  // grà de la pell: fix per a cada partida
  const grain = Array.from({ length: 9000 }, () => [Math.random() * W, Math.random() * H, Math.random()]);
  const draw = () => {
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#cf7033');
    grad.addColorStop(0.5, '#c3632a');
    grad.addColorStop(1, '#b45823');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    for (const [x, y, k] of grain) {
      g.fillStyle = k > 0.5 ? `rgba(255,220,180,${(k - 0.5) * 0.12})` : `rgba(60,20,0,${k * 0.16})`;
      g.fillRect(x, y, 2, 2);
    }
    // costures
    g.strokeStyle = '#17110e';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(0, H / 2);
    g.lineTo(W, H / 2);
    for (const x of [0, W / 2, W]) {
      g.moveTo(x, 0);
      g.lineTo(x, H);
    }
    g.stroke();
    // arcs de dalt i de baix a cada meitat (es veuen com corbes sobre i sota la retolació)
    const A = 0.34 * (H / 2);
    for (const off of [0, W / 2]) {
      for (const dir of [1, -1]) {
        g.beginPath();
        for (let i = 0; i <= 64; i++) {
          const x = off + (i / 64) * (W / 2);
          const y = dir > 0 ? A * Math.sin((i / 64) * Math.PI) : H - A * Math.sin((i / 64) * Math.PI);
          if (i === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.stroke();
      }
    }
    // retolació a les dues cares
    for (const cx of [W / 4, (3 * W) / 4]) {
      // nom del joc en blau amb filet groc
      g.save();
      g.translate(cx, H * 0.36);
      g.scale(1, 1.15);
      g.font = 'italic 800 86px "Barlow Condensed", "Arial Black", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      g.lineWidth = 7;
      g.strokeStyle = '#f2c230';
      g.strokeText('PRESSURE', 0, 0);
      g.fillStyle = '#1f4fbf';
      g.fillText('PRESSURE', 0, 0);
      g.restore();
      // insígnia: cercle blau amb vora groga i una pilota estilitzada
      const y = H * 0.7;
      const rx = 52;
      const ry = 42;
      g.fillStyle = '#1f4fbf';
      g.strokeStyle = '#f2c230';
      g.lineWidth = 6;
      g.beginPath();
      g.ellipse(cx, y, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#f2c230';
      g.beginPath();
      g.ellipse(cx, y - 6, 20, 17, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#1f4fbf';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(cx - 20, y - 6);
      g.lineTo(cx + 20, y - 6);
      g.moveTo(cx, y - 23);
      g.lineTo(cx, y + 11);
      g.stroke();
      g.fillStyle = '#f2c230';
      g.font = '800 15px "Barlow Condensed", sans-serif';
      g.textAlign = 'center';
      g.fillText('BÀSQUET BASE', cx, y + 28);
    }
    tex.needsUpdate = true;
  };
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  draw();
  // quan arribi la font, la retolació es torna a pintar amb la tipografia bona
  document.fonts?.ready.then(draw);
  return tex;
}

export class Ball {
  constructor() {
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R, 32, 20),
      new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.7 }),
    );
    this.mesh.castShadow = true;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.spin = 0;
    this.free = false;
    this.reset();
  }

  reset() {
    this.touchedRim = false;
    this.touchedBoard = false;
    this.scored = false;
    this.floorHits = 0;
    this.t = 0;
  }

  hold(p) {
    this.free = false;
    this.pos.copy(p);
    this.mesh.position.copy(p);
  }

  launch(p, v) {
    this.reset();
    this.free = true;
    this.pos.copy(p);
    this.vel.copy(v);
    this.spin = -v.length() * 2.2; // efecte enrere
  }

  /** Avança la simulació i retorna esdeveniments: {type: rim|board|floor|score, strength} */
  update(dt) {
    if (!this.free) return [];
    const ev = [];
    const n = Math.max(1, Math.ceil(dt / STEP));
    const h = dt / n;
    for (let i = 0; i < n; i++) this.substep(h, ev);
    this.t += dt;
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.x += this.spin * dt;
    return ev;
  }

  substep(h, ev) {
    const p = this.pos;
    const v = this.vel;
    const C = HOOP.center;
    const prevY = p.y;
    v.y -= G * h;
    p.addScaledVector(v, h);

    // anella (tor): punt més proper del cercle
    let hx = p.x - C.x;
    let hz = p.z - C.z;
    let hl = Math.hypot(hx, hz);
    if (hl < 1e-6) {
      hx = 1;
      hz = 0;
      hl = 1;
    }
    const qx = C.x + (hx / hl) * HOOP.R;
    const qz = C.z + (hz / hl) * HOOP.R;
    let dx = p.x - qx;
    let dy = p.y - C.y;
    let dz = p.z - qz;
    const dist = Math.hypot(dx, dy, dz);
    const minD = BALL_R + HOOP.tube;
    if (dist < minD && dist > 1e-6) {
      dx /= dist;
      dy /= dist;
      dz /= dist;
      p.set(qx + dx * minD, C.y + dy * minD, qz + dz * minD);
      const vn = v.x * dx + v.y * dy + v.z * dz;
      if (vn < 0) {
        const e = 0.55;
        v.x -= (1 + e) * vn * dx;
        v.y -= (1 + e) * vn * dy;
        v.z -= (1 + e) * vn * dz;
        // fregament tangencial
        const vn2 = v.x * dx + v.y * dy + v.z * dz;
        v.x = (v.x - vn2 * dx) * 0.9 + vn2 * dx;
        v.y = (v.y - vn2 * dy) * 0.9 + vn2 * dy;
        v.z = (v.z - vn2 * dz) * 0.9 + vn2 * dz;
        this.spin *= 0.6;
        if (vn < -0.25) ev.push({ type: 'rim', strength: Math.min(1, -vn / 4) });
        this.touchedRim = true;
      }
    }

    // tauler
    const bz = HOOP.boardZ;
    if (
      p.z - BALL_R < bz &&
      p.z > bz - 0.06 &&
      Math.abs(p.x) < HOOP.boardHalfW + BALL_R * 0.5 &&
      p.y > HOOP.boardBottom - BALL_R * 0.5 &&
      p.y < HOOP.boardTop + BALL_R * 0.5
    ) {
      p.z = bz + BALL_R;
      if (v.z < 0) {
        if (v.z < -0.3) ev.push({ type: 'board', strength: Math.min(1, -v.z / 6) });
        v.z = -v.z * 0.8;
        // el tauler no és perfecte: una mica de desviació lateral fa que el tir fort no sigui una drecera
        v.x = v.x * 0.9 + (Math.random() - 0.5) * 0.9;
        v.y *= 0.95;
        this.touchedBoard = true;
      }
    }

    // cistella
    const hd = Math.hypot(p.x - C.x, p.z - C.z);
    if (!this.scored && prevY >= C.y && p.y < C.y && v.y < 0 && hd < HOOP.R - 0.015) {
      this.scored = true;
      ev.push({ type: 'score', swish: !this.touchedRim && !this.touchedBoard });
    }
    // xarxa: frena i centra la pilota
    if (this.scored && p.y < C.y && p.y > C.y - 0.45 && hd < HOOP.R) {
      v.multiplyScalar(0.982);
      v.x -= (p.x - C.x) * h * 40;
      v.z -= (p.z - C.z) * h * 40;
    }

    // terra
    if (p.y < BALL_R) {
      p.y = BALL_R;
      if (v.y < 0) {
        if (v.y < -0.6) ev.push({ type: 'floor', strength: Math.min(1, -v.y / 7) });
        v.y = -v.y * 0.66;
        v.x *= 0.86;
        v.z *= 0.86;
        this.floorHits++;
      }
    }
    // parets
    if (Math.abs(p.x) > ROOM.halfW - BALL_R) {
      p.x = Math.sign(p.x) * (ROOM.halfW - BALL_R);
      v.x *= -0.5;
    }
    if (p.z < ROOM.zMin + BALL_R) {
      p.z = ROOM.zMin + BALL_R;
      v.z *= -0.5;
    }
  }
}

/** Punts de la trajectòria prevista (sense col·lisions) per a la guia. */
export function previewPoints(from, vel, count, duration, out) {
  for (let i = 0; i < count; i++) {
    const t = ((i + 1) / count) * duration;
    out[i].set(from.x + vel.x * t, from.y + vel.y * t - 0.5 * G * t * t, from.z + vel.z * t);
  }
  return out;
}
