import * as THREE from 'three';
import { box, mat } from './scene.js';

const SKIN = ['#f1c9a5', '#e0b48f', '#c99169', '#a86f4c', '#7a4f35'];
const HAIR = ['#2b1d14', '#4a3222', '#7a5534', '#b8925c', '#9a9a9a', '#151515', '#8c3a1c'];
const PANTS = ['#2c3340', '#3d3a36', '#24292f', '#4b5563'];
const LOOK_AT = new THREE.Vector3(0, 1.5, 3.5);
const headGeo = new THREE.SphereGeometry(0.12, 12, 10);
const hairShort = new THREE.SphereGeometry(0.127, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
const hairLong = new THREE.CylinderGeometry(0.13, 0.12, 0.26, 12, 1, true);

const lerp = THREE.MathUtils.lerp;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

class Spectator {
  constructor(seat, color, accent, rng) {
    this.team = seat.team;
    this.zone = seat.zone;
    this.gender = rng() < 0.5 ? 'm' : 'f';
    this.threshold = rng();
    this.phase = rng() * 10;
    this.action = 'idle';
    this.actionT = 0;
    this.stand = 0;
    this.base = seat.pos.clone();
    const g = (this.group = new THREE.Group());
    g.position.copy(seat.pos);
    g.rotation.y = Math.atan2(LOOK_AT.x - seat.pos.x, LOOK_AT.z - seat.pos.z);

    const shirt = mat(color);
    const skin = mat(SKIN[Math.floor(rng() * SKIN.length)]);
    const pants = mat(PANTS[Math.floor(rng() * PANTS.length)]);
    const hairMat = mat(HAIR[Math.floor(rng() * HAIR.length)]);

    const legs = new THREE.Mesh(box(0.36, 0.13, 0.42), pants);
    legs.position.set(0, 0.07, 0.17);
    g.add(legs);
    const shins = new THREE.Mesh(box(0.34, 0.44, 0.13), pants);
    shins.position.set(0, -0.18, 0.36);
    g.add(shins);
    this.shins = shins;

    const torso = (this.torso = new THREE.Group());
    g.add(torso);
    const body = new THREE.Mesh(box(0.42, 0.54, 0.25), shirt);
    body.position.y = 0.3;
    torso.add(body);
    // bufanda o franja amb el color secundari de l'equip (grada bicolor)
    if (accent) {
      const acc = mat(accent);
      const scarf = new THREE.Mesh(box(0.3, 0.09, 0.28), acc);
      scarf.position.set(0, 0.6, 0.01);
      torso.add(scarf);
      if (rng() < 0.55) {
        const stripe = new THREE.Mesh(box(0.43, 0.08, 0.26), acc);
        stripe.position.y = 0.32;
        torso.add(stripe);
      }
      this.capAccent = rng() < 0.3 ? acc : null;
    }
    const head = (this.head = new THREE.Mesh(headGeo, skin));
    head.position.y = 0.72;
    torso.add(head);
    const hair = new THREE.Mesh(this.gender === 'f' && rng() < 0.75 ? hairLong : hairShort, hairMat);
    hair.position.set(0, this.gender === 'f' ? 0.69 : 0.735, -0.012);
    torso.add(hair);
    if (this.capAccent) {
      const cap = new THREE.Mesh(hairShort, this.capAccent);
      cap.scale.set(1.08, 0.9, 1.08);
      cap.position.set(0, 0.745, 0);
      torso.add(cap);
    }
    if (this.gender === 'f') {
      const top = new THREE.Mesh(hairShort, hairMat);
      top.position.set(0, 0.74, -0.005);
      torso.add(top);
    }

    this.arms = [];
    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(side * 0.26, 0.54, 0);
      const a = new THREE.Mesh(box(0.1, 0.5, 0.1), shirt);
      a.position.y = -0.24;
      arm.add(a);
      const hand = new THREE.Mesh(box(0.09, 0.09, 0.09), skin);
      hand.position.y = -0.52;
      arm.add(hand);
      torso.add(arm);
      this.arms.push(arm);
    }
    // mòbil a la mà dreta
    const phone = (this.phone = new THREE.Group());
    const ph = new THREE.Mesh(box(0.075, 0.14, 0.015), mat('#15171b'));
    const screen = new THREE.Mesh(box(0.065, 0.125, 0.002), new THREE.MeshBasicMaterial({ color: '#cfe6ff' }));
    screen.position.z = -0.009;
    phone.add(ph, screen);
    phone.position.set(0, -0.56, 0.04);
    phone.visible = false;
    this.arms[1].add(phone);
  }

  act(action, dur = 1.6) {
    this.action = action;
    this.actionT = dur;
  }

  update(dt, time, ctx) {
    if (this.actionT > 0) {
      this.actionT -= dt;
      if (this.actionT <= 0) this.action = 'idle';
    }
    let action = this.action;
    if (action === 'idle') {
      if (ctx.mode === 'watch') action = 'watch';
      else if (this.team === 'rival' && ctx.wobble * 1.15 > this.threshold + 0.1) action = this.zone === 'baseline' ? 'wave' : 'standwave';
      else if (this.team === 'own' && ctx.wobble > this.threshold + 0.35) action = 'nervous';
    }
    const t = time * 1 + this.phase;
    let stand = 0;
    let lx = 0.15, lz = 0.12, rx = 0.15, rz = -0.12;
    let bob = Math.sin(t * 1.3) * 0.01;
    let lean = 0;
    let headTilt = 0;
    let phone = false;
    switch (action) {
      case 'watch':
        stand = 1;
        lx = rx = 0.25;
        break;
      case 'wave':
      case 'standwave': {
        stand = 1;
        const w = Math.sin(t * 9);
        lx = rx = -0.2;
        lz = 2.6 + w * 0.5;
        rz = -2.6 + w * 0.5;
        bob = Math.abs(Math.sin(t * 4.5)) * 0.05;
        break;
      }
      case 'shout':
        stand = 1;
        rx = -1.3 + Math.sin(t * 12) * 0.25;
        rz = -0.15;
        lean = 0.18;
        bob = Math.abs(Math.sin(t * 8)) * 0.03;
        break;
      case 'phone':
        stand = 1;
        rx = -1.75;
        rz = 0.25;
        phone = true;
        break;
      case 'cheer':
        stand = 1;
        lz = 2.9 + Math.sin(t * 14) * 0.2;
        rz = -2.9 - Math.sin(t * 14) * 0.2;
        lx = rx = -0.1;
        bob = Math.abs(Math.sin(t * 7)) * 0.16;
        break;
      case 'facepalm':
        stand = 0.6;
        rx = -2.35;
        rz = 0.45;
        lean = 0.25;
        headTilt = 0.35;
        break;
      case 'nervous':
        stand = 0.5;
        lx = rx = -2.6;
        lz = 0.7;
        rz = -0.7;
        bob = Math.sin(t * 2) * 0.01;
        break;
    }
    this.stand = damp(this.stand, stand, 6, dt);
    const g = this.group;
    g.position.y = this.base.y + this.stand * 0.42 + bob;
    this.shins.position.z = lerp(0.36, 0.12, this.stand);
    this.shins.position.y = lerp(-0.18, -0.26, this.stand);
    this.torso.rotation.x = damp(this.torso.rotation.x, lean, 6, dt);
    this.head.rotation.x = damp(this.head.rotation.x, headTilt, 6, dt);
    const [L, R] = this.arms;
    L.rotation.x = damp(L.rotation.x, lx, 10, dt);
    L.rotation.z = damp(L.rotation.z, -lz, 10, dt);
    R.rotation.x = damp(R.rotation.x, rx, 10, dt);
    R.rotation.z = damp(R.rotation.z, -rz, 10, dt);
    this.phone.visible = phone;
  }
}

const _v = new THREE.Vector3();

export class Crowd {
  constructor(seats, court) {
    this.group = new THREE.Group();
    this.list = [];
    this.timers = new Set();
    this.camera = null;
    this.mode = 'idle';
    let seed = court.id.split('').reduce((a, c) => a + c.charCodeAt(0), 7);
    const rng = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (const s of seats) {
      const density = s.zone === 'baseline' ? Math.min(0.95, court.density + 0.2) : court.density;
      if (rng() > density) continue;
      const sp = new Spectator(s, s.team === "rival" ? court.rivalColor : court.ownColor, s.team === "rival" ? court.rivalAccent : court.ownAccent, rng);
      this.list.push(sp);
      this.group.add(sp.group);
    }
    // assegura que hi ha almenys un pare i una mare de cada equip
    for (const team of ['rival', 'own']) {
      for (const gender of ['m', 'f']) {
        if (!this.list.some((s) => s.team === team && s.gender === gender)) {
          const any = this.list.find((s) => s.team === team);
          if (any) any.gender = gender;
        }
      }
    }
  }

  setMode(mode) {
    this.mode = mode;
  }

  /** Tria qui parla segons qui és a la frase (rival_dad, own_mom...) */
  pick(who) {
    const [team, role] = who.split('_');
    if (team === 'ref') return null;
    const gender = role === 'mom' ? 'f' : 'm';
    let pool = this.list.filter((s) => s.team === team && s.gender === gender);
    if (!pool.length) pool = this.list.filter((s) => s.team === team);
    if (!pool.length) return null;
    // preferim els que surten a pantalla, lluny de les vores (la bafarada ha de cabre)
    let visible = pool.filter((s) => this.onScreen(s));
    if (!visible.length) visible = pool.filter((s) => s.zone === 'baseline' || s.base.z < 3);
    const from = visible.length ? visible : pool;
    return from[Math.floor(Math.random() * from.length)];
  }

  onScreen(s) {
    if (!this.camera || !s.head) return true;
    s.head.getWorldPosition(_v).project(this.camera);
    return _v.z < 1 && Math.abs(_v.x) < 0.62 && _v.y > -0.5 && _v.y < 0.5;
  }

  clearTimers() {
    for (const id of this.timers) clearTimeout(id);
    this.timers.clear();
  }

  react(kind) {
    for (const s of this.list) {
      const delay = Math.random() * 0.25;
      const mine = s.team === 'own';
      let a;
      if (kind === 'make' || kind === 'win') a = mine ? 'cheer' : Math.random() < 0.5 ? 'facepalm' : 'watch';
      else if (kind === 'airball') a = mine ? 'facepalm' : Math.random() < 0.6 ? 'cheer' : 'wave';
      else if (kind === 'miss') a = mine ? 'facepalm' : 'cheer';
      else if (kind === 'flee') a = mine ? 'facepalm' : 'wave';
      const id = setTimeout(() => {
        this.timers.delete(id);
        s.act(a, 1.8 + Math.random() * 0.8);
      }, delay * 1000);
      this.timers.add(id);
    }
  }

  update(dt, time, wobble) {
    const ctx = { mode: this.mode, wobble };
    for (const s of this.list) s.update(dt, time, ctx);
  }
}
