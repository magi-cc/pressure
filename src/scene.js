import * as THREE from 'three';

// Unitats en metres. Centre de l'anella a (0, 3.05, 0). La pista va cap a +z.
export const HOOP = {
  center: new THREE.Vector3(0, 3.05, 0),
  R: 0.23,
  tube: 0.012,
  boardZ: -0.375, // cara frontal del tauler
  boardHalfW: 0.9,
  boardBottom: 2.9,
  boardTop: 3.95,
};
export const BALL_R = 0.118;
export const FT_Z = 4.225; // línia de tirs lliures (5,80 m de la línia de fons)
export const BASELINE_Z = -1.575;
export const RELEASE = new THREE.Vector3(0, 2.05, FT_Z + 0.2);
export const ROOM = { halfW: 14.5, zMin: -12.5, zMax: 20, h: 11 };

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  return renderer;
}

const geoCache = new Map();
export function box(w, h, d) {
  const k = `b${w},${h},${d}`;
  if (!geoCache.has(k)) geoCache.set(k, new THREE.BoxGeometry(w, h, d));
  return geoCache.get(k);
}
const matCache = new Map();
export function mat(color, opts = {}) {
  const k = `${color}|${JSON.stringify(opts)}`;
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...opts }));
  return matCache.get(k);
}

function mesh(geo, material, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  if (parent) parent.add(m);
  return m;
}

function floorTexture(court, renderer) {
  const S = 1024;
  const W = 22; // metres representats: x [-11,11], z [-6,16]
  const px = S / W;
  const X = (x) => (x + 11) * px;
  const Y = (z) => (z + 6) * px;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = court.apron;
  g.fillRect(0, 0, S, S);
  // superfície de joc
  g.fillStyle = court.floor;
  g.fillRect(X(-7.5), Y(BASELINE_Z), 15 * px, 14 * px);
  // taulons
  for (let x = X(-7.5); x < X(7.5); x += 7) {
    g.fillStyle = `rgba(0,0,0,${0.025 + Math.random() * 0.05})`;
    g.fillRect(x, Y(BASELINE_Z), 1, 14 * px);
    g.fillStyle = `rgba(255,255,255,${Math.random() * 0.04})`;
    g.fillRect(x + 1, Y(BASELINE_Z), 6, 14 * px);
  }
  // zona
  g.fillStyle = court.paint;
  g.globalAlpha = 0.85;
  g.fillRect(X(-2.45), Y(BASELINE_Z), 4.9 * px, (FT_Z - BASELINE_Z) * px);
  g.globalAlpha = 1;
  g.strokeStyle = '#f7f5ef';
  g.lineWidth = 0.06 * px;
  const line = (x1, z1, x2, z2) => {
    g.beginPath();
    g.moveTo(X(x1), Y(z1));
    g.lineTo(X(x2), Y(z2));
    g.stroke();
  };
  g.strokeRect(X(-7.5), Y(BASELINE_Z), 15 * px, 14 * px);
  g.strokeRect(X(-2.45), Y(BASELINE_Z), 4.9 * px, (FT_Z - BASELINE_Z) * px);
  g.beginPath();
  g.arc(X(0), Y(FT_Z), 1.8 * px, 0, Math.PI * 2);
  g.stroke();
  // triple
  const a = Math.atan2(1.414, 6.6);
  g.beginPath();
  g.arc(X(0), Y(0), 6.75 * px, a, Math.PI - a);
  g.stroke();
  line(6.6, BASELINE_Z, 6.6, 1.414);
  line(-6.6, BASELINE_Z, -6.6, 1.414);
  // mig camp
  g.beginPath();
  g.arc(X(0), Y(12.425), 1.8 * px, Math.PI, Math.PI * 2);
  g.stroke();
  // marques de rebot
  for (const z of [1.75, 2.6, 3.45]) {
    line(-2.45, z, -2.7, z);
    line(2.45, z, 2.7, z);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

function textTexture(text, { w = 1024, h = 160, bg = '#1b1d22', fg = '#ffffff', font = '800 96px "Barlow Condensed", sans-serif' } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = fg;
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = parseInt(font.match(/(\d+)px/)[1], 10);
  while (g.measureText(text).width > w * 0.92 && size > 20) {
    size -= 4;
    g.font = font.replace(/\d+px/, `${size}px`);
  }
  g.fillText(text, w / 2, h / 2 + 4);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildHoop(group) {
  const hoop = new THREE.Group();
  group.add(hoop);
  const padColor = mat('#1f2d4a');
  // pal i braç
  const pole = mesh(box(0.28, 3.6, 0.28), padColor, 0, 1.8, -2.75, hoop);
  pole.castShadow = true;
  mesh(box(0.9, 0.35, 1.3), padColor, 0, 0.18, -3.0, hoop).castShadow = true;
  mesh(box(0.14, 0.14, 2.3), mat('#2a2f38', { metalness: 0.5, roughness: 0.4 }), 0, 3.35, -1.6, hoop);
  // tauler
  const board = mesh(
    box(1.8, 1.05, 0.04),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.15, transparent: true, opacity: 0.55 }),
    0,
    (HOOP.boardBottom + HOOP.boardTop) / 2,
    HOOP.boardZ - 0.02,
    hoop,
  );
  board.castShadow = true;
  const black = mat('#111111');
  const z = HOOP.boardZ + 0.003;
  // marc exterior
  mesh(box(1.8, 0.05, 0.01), black, 0, HOOP.boardTop - 0.025, z, hoop);
  mesh(box(1.8, 0.05, 0.01), black, 0, HOOP.boardBottom + 0.025, z, hoop);
  mesh(box(0.05, 1.05, 0.01), black, -0.875, 3.425, z, hoop);
  mesh(box(0.05, 1.05, 0.01), black, 0.875, 3.425, z, hoop);
  // quadrat interior
  mesh(box(0.59, 0.05, 0.01), black, 0, 3.5, z, hoop);
  mesh(box(0.59, 0.05, 0.01), black, 0, 3.07, z, hoop);
  mesh(box(0.05, 0.45, 0.01), black, -0.27, 3.285, z, hoop);
  mesh(box(0.05, 0.45, 0.01), black, 0.27, 3.285, z, hoop);
  // anella
  const rimMat = mat('#e2531c', { metalness: 0.4, roughness: 0.35 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(HOOP.R, HOOP.tube, 10, 48), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.copy(HOOP.center);
  rim.castShadow = true;
  hoop.add(rim);
  mesh(box(0.12, 0.03, 0.16), rimMat, 0, HOOP.center.y - 0.01, HOOP.boardZ + 0.08, hoop);

  // xarxa
  const net = new THREE.Group();
  net.position.copy(HOOP.center);
  hoop.add(net);
  const N = 12;
  const rings = [
    { r: HOOP.R - 0.005, y: 0 },
    { r: 0.19, y: -0.15 },
    { r: 0.16, y: -0.29 },
    { r: 0.14, y: -0.42 },
  ];
  const pts = [];
  for (let k = 0; k < rings.length - 1; k++) {
    const a0 = rings[k];
    const a1 = rings[k + 1];
    for (let i = 0; i < N; i++) {
      const t0 = ((i + (k % 2) * 0.5) / N) * Math.PI * 2;
      const tA = ((i - 0.5 + (k % 2) * 0.5) / N) * Math.PI * 2;
      const tB = ((i + 0.5 + (k % 2) * 0.5) / N) * Math.PI * 2;
      const p0 = new THREE.Vector3(Math.cos(t0) * a0.r, a0.y, Math.sin(t0) * a0.r);
      pts.push(p0, new THREE.Vector3(Math.cos(tA) * a1.r, a1.y, Math.sin(tA) * a1.r));
      pts.push(p0, new THREE.Vector3(Math.cos(tB) * a1.r, a1.y, Math.sin(tB) * a1.r));
    }
  }
  const netGeo = new THREE.BufferGeometry().setFromPoints(pts);
  const netLines = new THREE.LineSegments(netGeo, new THREE.LineBasicMaterial({ color: '#f4f4f4', transparent: true, opacity: 0.9 }));
  net.add(netLines);
  return { hoop, net };
}

/** Jugador (vist d'esquena). Retorna group i referències per animar. */
function buildShooter(group, color) {
  const root = new THREE.Group();
  root.position.set(0, 0, FT_Z + 0.42);
  group.add(root);
  const skin = mat('#e0b48f');
  const jersey = mat(color);
  const shorts = mat(color);
  const shoes = mat('#f2f2f2');
  const legL = new THREE.Group();
  const legR = new THREE.Group();
  legL.position.set(-0.11, 0.78, 0);
  legR.position.set(0.11, 0.78, 0);
  root.add(legL, legR);
  for (const leg of [legL, legR]) {
    mesh(box(0.14, 0.36, 0.16), shorts, 0, -0.14, 0, leg);
    mesh(box(0.11, 0.42, 0.12), skin, 0, -0.5, 0, leg);
    mesh(box(0.13, 0.08, 0.26), shoes, 0, -0.74, -0.05, leg);
    leg.children.forEach((c) => (c.castShadow = true));
  }
  const torso = new THREE.Group();
  torso.position.set(0, 0.8, 0);
  root.add(torso);
  // samarreta amb número
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#fff';
  g.font = '800 84px "Barlow Condensed", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // dorsal a l'atzar (com a les lligues de formació: del 0 al 99, i algun 00)
  const dorsal = Math.random() < 0.04 ? '00' : String(Math.floor(Math.random() * 100));
  g.font = `800 ${dorsal.length > 1 ? 76 : 84}px "Barlow Condensed", sans-serif`;
  g.fillText(dorsal, 64, 70);
  const numTex = new THREE.CanvasTexture(c);
  numTex.colorSpace = THREE.SRGBColorSpace;
  const back = new THREE.MeshStandardMaterial({ map: numTex, roughness: 0.8 });
  const body = new THREE.Mesh(box(0.38, 0.5, 0.2), [jersey, jersey, jersey, jersey, back, jersey]);
  body.position.y = 0.26;
  body.castShadow = true;
  torso.add(body);
  const head = mesh(new THREE.SphereGeometry(0.11, 16, 12), skin, 0, 0.64, 0, torso);
  head.castShadow = true;
  const hair = mesh(new THREE.SphereGeometry(0.117, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), mat('#17110c'), 0, 0.655, 0.005, torso);
  hair.rotation.x = 0.25;
  const arms = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.24, 0.48, 0);
    torso.add(arm);
    mesh(box(0.09, 0.28, 0.09), jersey, 0, -0.12, 0, arm);
    const fore = new THREE.Group();
    fore.position.y = -0.26;
    arm.add(fore);
    mesh(box(0.08, 0.28, 0.08), skin, 0, -0.13, 0, fore);
    arm.userData.fore = fore;
    arms.push(arm);
  }
  return { root, torso, arms, legs: [legL, legR], head };
}

/** Persona de peu a la pista (àrbitre o entrenador). top: material o textura de la samarreta. */
function buildStanding(group, { top, legs, x, z, faceTo = new THREE.Vector3(0, 0, FT_Z), scale = 1, clipboard = false }) {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  root.scale.setScalar(scale);
  root.lookAt(faceTo.x, 0, faceTo.z);
  group.add(root);
  const skin = mat(['#e0b48f', '#c99470', '#8d5a3b', '#f0c9a5'][Math.floor(Math.random() * 4)]);
  for (const side of [-1, 1]) {
    mesh(box(0.13, 0.78, 0.14), legs, side * 0.1, 0.39, 0, root).castShadow = true;
    mesh(box(0.13, 0.07, 0.24), mat('#1b1b1b'), side * 0.1, 0.035, 0.04, root);
  }
  const body = mesh(box(0.4, 0.56, 0.22), top, 0, 1.06, 0, root);
  body.castShadow = true;
  const head = mesh(new THREE.SphereGeometry(0.11, 16, 12), skin, 0, 1.47, 0, root);
  mesh(new THREE.SphereGeometry(0.115, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.4), mat(Math.random() < 0.4 ? '#8c8c8c' : '#2a1d14'), 0, 1.485, -0.005, root);
  const arms = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.25, 1.3, 0);
    root.add(arm);
    mesh(box(0.09, 0.56, 0.09), top, 0, -0.27, 0, arm);
    arm.userData.side = side;
    arms.push(arm);
  }
  if (clipboard) {
    const cb = mesh(box(0.2, 0.28, 0.02), mat('#d9d4c4'), 0, -0.5, 0.08, arms[0]);
    cb.rotation.x = -0.4;
  }
  return { root, head, arms, talk: 0 };
}

/** Àrbitre (samarreta grisa amb ratlles) i els dos entrenadors (xandall de cada equip).
 *  Posicions triades perquè es vegin fins i tot amb el mòbil en vertical (la vista més estreta). */
function buildStaff(group, court) {
  const staff = new THREE.Group();
  group.add(staff);
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#b9bcc2';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#151515';
  for (let x = 0; x < 64; x += 16) g.fillRect(x, 0, 7, 64);
  const stripes = new THREE.CanvasTexture(c);
  stripes.colorSpace = THREE.SRGBColorSpace;
  const refTop = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.8 });
  const black = mat('#1d1d20');
  return {
    group: staff,
    ref: buildStanding(staff, { top: refTop, legs: black, x: 0.95, z: 2.7 }),
    coach_own: buildStanding(staff, { top: mat(court.ownColor), legs: mat(court.ownColor), x: -2.05, z: -1.4, clipboard: true }),
    coach_rival: buildStanding(staff, { top: mat(court.rivalColor), legs: mat(court.rivalAccent), x: 2.3, z: -1.6, clipboard: true }),
  };
}

function buildStands(group, court) {
  const seats = [];
  const wood = mat('#6b4a2e');
  const metal = mat('#5d636b', { metalness: 0.4, roughness: 0.5 });
  const rowsBase = 3;
  // fons (darrere la cistella): rival
  for (let r = 0; r < rowsBase; r++) {
    const z = -4.1 - r * 0.85;
    const y = 0.45 + r * 0.45;
    mesh(box(12.5, 0.06, 0.4), wood, 0, y, z, group).receiveShadow = true;
    mesh(box(12.5, y, 0.85), metal, 0, y / 2 - 0.03, z - 0.2, group);
    for (let x = -5.7; x <= 5.71; x += 0.72) {
      seats.push({ pos: new THREE.Vector3(x + (Math.random() - 0.5) * 0.12, y + 0.03, z), team: 'rival', zone: 'baseline', row: r });
    }
  }
  // laterals
  for (const side of [-1, 1]) {
    for (let r = 0; r < 3; r++) {
      const x = side * (8.6 + r * 0.85);
      const y = 0.45 + r * 0.45;
      mesh(box(0.4, 0.06, 11), wood, x, y, 1.8, group).receiveShadow = true;
      mesh(box(0.85, y, 11), metal, x + side * 0.2, y / 2 - 0.03, 1.8, group);
      for (let z = -3.4; z <= 7; z += 0.72) {
        seats.push({
          pos: new THREE.Vector3(x, y + 0.03, z + (Math.random() - 0.5) * 0.12),
          team: side < 0 ? 'rival' : 'own',
          zone: 'side',
          row: r,
        });
      }
    }
  }
  // repartiment final: alguns seients laterals de l'esquerra passen a ser del teu equip segons la pista
  seats.forEach((s) => {
    if (s.zone === 'side' && s.team === 'rival' && Math.random() > court.rivalShare + 0.15) s.team = 'own';
  });
  return seats;
}

export function buildArena(court, renderer) {
  const group = new THREE.Group();

  // terra
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 22),
    new THREE.MeshStandardMaterial({ map: floorTexture(court, renderer), roughness: 0.42, metalness: 0.05 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 5);
  floor.receiveShadow = true;
  group.add(floor);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.halfW * 2, ROOM.zMax - ROOM.zMin), mat(court.apron, { roughness: 0.9 }));
  outer.rotation.x = -Math.PI / 2;
  outer.position.set(0, -0.01, (ROOM.zMax + ROOM.zMin) / 2);
  outer.receiveShadow = true;
  group.add(outer);

  // sala
  const room = new THREE.Mesh(
    new THREE.BoxGeometry(ROOM.halfW * 2, ROOM.h, ROOM.zMax - ROOM.zMin),
    [mat(court.wall), mat(court.wall), mat(court.ceiling), mat(court.apron), mat(court.wall), mat(court.wall)].map((m) => {
      const c = m.clone();
      c.side = THREE.BackSide;
      return c;
    }),
  );
  room.position.set(0, ROOM.h / 2 - 0.02, (ROOM.zMax + ROOM.zMin) / 2);
  group.add(room);
  // sòcol fosc
  const plinth = mat('#2a2c31');
  mesh(box(ROOM.halfW * 2, 1.2, 0.05), plinth, 0, 0.6, ROOM.zMin + 0.03, group);
  mesh(box(0.05, 1.2, ROOM.zMax - ROOM.zMin), plinth, -ROOM.halfW + 0.03, 0.6, (ROOM.zMax + ROOM.zMin) / 2, group);
  mesh(box(0.05, 1.2, ROOM.zMax - ROOM.zMin), plinth, ROOM.halfW - 0.03, 0.6, (ROOM.zMax + ROOM.zMin) / 2, group);

  // finestres altes
  const glass = new THREE.MeshStandardMaterial({ color: '#a9c6dd', emissive: '#8fb4d6', emissiveIntensity: 0.55, roughness: 0.2 });
  for (let x = -12; x <= 12; x += 3) mesh(box(2.2, 1.4, 0.05), glass, x, 8.3, ROOM.zMin + 0.06, group);
  for (const side of [-1, 1]) for (let z = -10; z <= 18; z += 3.4) mesh(box(0.05, 1.4, 2.4), glass, side * (ROOM.halfW - 0.06), 8.3, z, group);

  // pancarta amb el nom de la pista
  // dues pancartes, una a cada costat del tauler (si n'hi ha una al mig, el tauler la tapa)
  const bannerFont = '800 120px "Barlow Condensed", sans-serif';
  const banners = [
    { text: court.name.toUpperCase(), bg: '#14161b', fg: '#ffffff', x: -6.6 },
    { text: court.town.toUpperCase(), bg: court.rivalColor, fg: court.rivalAccent, x: 6.6 },
  ];
  for (const b of banners) {
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(7.8, 1.2),
      new THREE.MeshBasicMaterial({ map: textTexture(b.text, { w: 1300, h: 200, bg: b.bg, fg: b.fg, font: bannerFont }) }),
    );
    banner.position.set(b.x, 5.6, ROOM.zMin + 0.08);
    group.add(banner);
  }
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 0.7),
    new THREE.MeshBasicMaterial({ map: textTexture('SILENCI EN ELS TIRS LLIURES, SI US PLAU', { w: 1024, h: 170, bg: '#f2efe6', fg: '#b3261e', font: '800 70px "Barlow Condensed", sans-serif' }) }),
  );
  sign.position.set(-6.2, 3.6, ROOM.zMin + 0.08);
  group.add(sign);
  const sign2 = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 0.7),
    new THREE.MeshBasicMaterial({ map: textTexture('BÀSQUET BASE · RESPECTE', { w: 1024, h: 200, bg: '#1d5fc2', fg: '#fff', font: '800 90px "Barlow Condensed", sans-serif' }) }),
  );
  sign2.position.set(6.4, 3.6, ROOM.zMin + 0.08);
  group.add(sign2);

  // franja amb la paleta de l'equip rival (sense escuts ni noms reals)
  const stripeW = 1.2;
  for (let i = 0, x = -ROOM.halfW + stripeW / 2; x < ROOM.halfW; i++, x += stripeW) {
    mesh(box(stripeW, 0.35, 0.02), mat(i % 2 ? court.rivalAccent : court.rivalColor), x, 4.75, ROOM.zMin + 0.07, group);
  }
  // pancartes genèriques de grada als laterals
  const flags = [
    { text: "DEFENSA!", bg: court.rivalColor, fg: court.rivalAccent, x: -(ROOM.halfW - 0.08), z: -1.5, ry: Math.PI / 2 },
    { text: "FORÇA!", bg: court.ownColor, fg: court.ownAccent, x: ROOM.halfW - 0.08, z: -1.5, ry: -Math.PI / 2 },
    { text: "AQUÍ NO ES REGALA RES", bg: court.rivalAccent, fg: court.rivalColor, x: -(ROOM.halfW - 0.08), z: 5.5, ry: Math.PI / 2 },
  ];
  for (const f of flags) {
    const p = new THREE.Mesh(
      new THREE.PlaneGeometry(5, 1.1),
      new THREE.MeshBasicMaterial({ map: textTexture(f.text, { w: 1024, h: 220, bg: f.bg, fg: f.fg, font: '800 150px "Barlow Condensed", sans-serif' }) }),
    );
    p.position.set(f.x, 3.4, f.z);
    p.rotation.y = f.ry;
    group.add(p);
  }

  // llums del sostre
  const lampMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: court.light, emissiveIntensity: 1.4 });
  for (let x = -9; x <= 9; x += 6) for (let z = -6; z <= 16; z += 5.5) mesh(box(1.6, 0.08, 0.5), lampMat, x, ROOM.h - 0.3, z, group);

  const hemi = new THREE.HemisphereLight(court.light, '#4a3b2d', 1.25);
  group.add(hemi);
  const sun = new THREE.DirectionalLight(court.light, 1.7);
  sun.position.set(3, 10, 6);
  sun.target.position.set(0, 1, 1.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -6;
  sun.shadow.camera.right = 6;
  sun.shadow.camera.top = 7;
  sun.shadow.camera.bottom = -4;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 25;
  sun.shadow.bias = -0.0005;
  group.add(sun, sun.target);
  const fill = new THREE.PointLight(court.light, 18, 18, 1.6);
  fill.position.set(0, 6, 9);
  group.add(fill);

  const { hoop, net } = buildHoop(group);
  const seats = buildStands(group, court);
  const shooter = buildShooter(group, court.ownColor);
  const staff = buildStaff(group, court);

  // banqueta (on fuges)
  mesh(box(0.45, 0.45, 3.2), mat('#2d3340'), 7.9, 0.23, 8.2, group);

  return { group, hoop, net, seats, shooter, staff };
}

export function disposeGroup(group) {
  const sharedGeo = new Set(geoCache.values());
  const sharedMat = new Set(matCache.values());
  group.traverse((o) => {
    if (o.geometry && !sharedGeo.has(o.geometry)) o.geometry.dispose();
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) {
      if (sharedMat.has(m)) continue;
      m.map?.dispose();
      m.dispose();
    }
  });
}
