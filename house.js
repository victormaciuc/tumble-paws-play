/* Tumble Paws: drawing tools, the house itself, its window and curtains. */
/* ---------- 3D building blocks ---------- */
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(28, 1, 10, 6000);
const renderer = new THREE.WebGLRenderer({antialias: true, alpha: true});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
game.appendChild(renderer.domElement);

const mats = {};
const mat = (color, rough = 0.85) => mats[color + rough] ||= new THREE.MeshStandardMaterial({color, roughness: rough});
function add(parent, geo, color, x = 0, y = 0, z = 0, rough) {
  const m = new THREE.Mesh(geo, typeof color === 'object' ? color : mat(color, rough));
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
}
// a box with soft, rounded edges
function soft(parent, w, h, d, color, x, y, z, r = 5) {
  r = Math.min(r, w / 2 - 0.5, h / 2 - 0.5, d / 2 - 0.5);
  const a = w / 2 - r, b = h / 2 - r, shape = new THREE.Shape();
  shape.absarc(a, b, r, 0, Math.PI / 2); shape.absarc(-a, b, r, Math.PI / 2, Math.PI);
  shape.absarc(-a, -b, r, Math.PI, Math.PI * 1.5); shape.absarc(a, -b, r, Math.PI * 1.5, Math.PI * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {depth: d - 2 * r, bevelThickness: r, bevelSize: r * 0.6, bevelOffset: -r * 0.6, bevelSegments: 4, curveSegments: 6});
  geo.center();
  return add(parent, geo, color, x, y, z);
}
function ball(parent, r, color, x, y, z, sx = 1, sy = 1, sz = 1, rough) {
  const m = add(parent, new THREE.SphereGeometry(r, 28, 20), color, x, y, z, rough);
  m.scale.set(sx, sy, sz); return m;
}
const tube = (parent, r1, r2, h, color, x, y, z) => add(parent, new THREE.CylinderGeometry(r1, r2, h, 24), color, x, y, z);
const ring = (parent, r, t, color, x, y, z, arc = Math.PI * 2) => add(parent, new THREE.TorusGeometry(r, t, 12, 48, arc), color, x, y, z);
function painted(w, h, paint) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'));
  return new THREE.MeshStandardMaterial({map: new THREE.CanvasTexture(c), roughness: 0.95});
}

// Joins the still things of a group that share a material, so a big house needs few drawing steps.
function joinStill(g, leave = []) {                                    // leave: groups inside it that stay as they are
  g.updateMatrixWorld(true); const back = new THREE.Matrix4().copy(g.matrixWorld).invert(), sets = new Map();
  const walk = (o, f) => { if (leave.includes(o)) return; f(o); o.children.forEach(c => walk(c, f)); };
  walk(g, m => { if (!m.isMesh || m.material.transparent || m.frustumCulled === false || m.material.side === THREE.DoubleSide) return; const key = m.material.uuid + m.castShadow; if (!sets.has(key)) sets.set(key, []); sets.get(key).push(m); });
  for (const list of sets.values()) {
    if (list.length < 2) continue; const parts = {position: [], normal: [], uv: []}; if (list[0].material.vertexColors) parts.color = [];
    for (const m of list) { const geo = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(new THREE.Matrix4().multiplyMatrices(back, m.matrixWorld)); for (const k in parts) parts[k].push(geo.attributes[k].array); geo.dispose(); m.geometry.dispose(); m.parent.remove(m); }
    const all = new THREE.BufferGeometry(); for (const k in parts) { const out = new Float32Array(parts[k].reduce((n, a) => n + a.length, 0)); let i = 0; for (const a of parts[k]) { out.set(a, i); i += a.length; } all.setAttribute(k, new THREE.BufferAttribute(out, k === 'uv' ? 2 : 3)); }
    const one = new THREE.Mesh(all, list[0].material); one.castShadow = list[0].castShadow; one.receiveShadow = true; g.add(one);
  }
}

/* ---------- what the house is made of ---------- */
const house = new THREE.Group(); scene.add(house);                     // everything that turns; `stage` is the part that belongs to one level
let stage = new THREE.Group(), builtLevel = -1, roomsNow = [], windowsNow = [];
// Wallpapers: base, stripe, flower or star, panelling, its lines, rail
const PAPERS = {
  living: {colors: ['#f7dcc0', '#f2cfae', '#e59a82', '#b9785a', '#96593f', '#fff0d8'], motif: 'flower'},
  bedroom: {colors: ['#d9d3ee', '#cfc6e8', '#f6e3a0', '#a98fc4', '#8a70a8', '#fff0f4'], motif: 'star'}
};
Object.assign(PAPERS, {
  kitchen: {colors: ['#d8ecd9', '#c9e3cc', '#f2a65a', '#7fae9a', '#5f8f7c', '#fff6e0'], motif: 'fruit'},
  bathroom: {colors: ['#d3e9f4', '#c3e0ef', '#ffffff', '#8ec4dc', '#6fa9c4', '#ffffff'], motif: 'tiles'},
  hallway: {colors: ['#f7e4ab', '#f2d994', '#d98f4a', '#c07a4a', '#9a5c36', '#fff4d8'], motif: 'dots'},
  playroom: {colors: ['#fbd3cf', '#f7c4c2', '#fff3e0', '#e88a7a', '#c46a5e', '#fff3e0'], motif: 'star'},
  study: {colors: ['#cdd9c0', '#c0cfb2', '#8a9e76', '#7a5a40', '#5e4430', '#f4ead0'], motif: 'flower'},
  attic: {colors: ['#d9a878', '#cf9b6a', '#b98050', '#a9744a', '#80543a', '#e8c49a'], motif: 'boards'}
});
const papersMade = {};
const paper = (look, tall = S) => papersMade[look + tall] ||= painted(512, Math.round(512 * tall / S), g => {
  const {colors: [base, stripe, motif, panel, lines, rail], motif: kind} = PAPERS[look], H = Math.round(512 * tall / S), low = H - 140;
  g.fillStyle = base; g.fillRect(0, 0, 512, H);
  g.fillStyle = stripe; for (let x = 0; x < 512; x += 64) g.fillRect(x, 0, 30, H);
  g.fillStyle = motif;
  for (let y = 24; y < low - 32; y += 56) for (let x = 15 + (y % 112 ? 32 : 0); x < 512; x += 64) {
    if (kind === 'tiles' || kind === 'boards') continue;
    if (kind === 'dots') { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); continue; }
    if (kind === 'fruit') { g.beginPath(); g.arc(x - 4, y + 3, 5, 0, 7); g.arc(x + 5, y + 4, 5, 0, 7); g.fill(); g.save(); g.strokeStyle = g.fillStyle = '#5f9e6e'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 4, y - 2); g.lineTo(x + 2, y - 11); g.lineTo(x + 5, y - 1); g.stroke(); g.restore(); continue; }
    if (kind === 'flower') for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(x + 5 * Math.cos(i * 1.257), y + 5 * Math.sin(i * 1.257), 3.4, 0, 7); g.fill(); }
    else { g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 3.6 : 8, a = i * Math.PI / 5 - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](x + r * Math.cos(a), y + r * Math.sin(a)); } g.closePath(); g.fill(); }
  }
  if (kind === 'tiles') { g.strokeStyle = motif; g.lineWidth = 3; for (let q = 0; q <= H; q += 36.571) { g.beginPath(); g.moveTo(q, 0); g.lineTo(q, low - 8); g.moveTo(0, q); g.lineTo(512, q); g.stroke(); } }
  if (kind === 'boards') { g.strokeStyle = motif; g.lineWidth = 3; for (let q = 0; q <= H; q += 42.667) { g.beginPath(); g.moveTo(0, q); g.lineTo(512, q); g.stroke(); } }
  g.fillStyle = panel; g.fillRect(0, low, 512, 140);                     // wood panelling
  g.strokeStyle = lines; g.lineWidth = 4; for (let x = 0; x < 512; x += 42) g.strokeRect(x, low, 42, 140);
  g.fillStyle = rail; g.fillRect(0, low - 8, 512, 14);
});
const planks = painted(512, 128, g => {
  for (let y = 0; y < 128; y += 32) { g.fillStyle = y % 64 ? '#c98a5a' : '#d89a68'; g.fillRect(0, y, 512, 32);
    g.fillStyle = '#9a623f'; g.fillRect(0, y, 512, 2); for (let x = (y * 3) % 160; x < 512; x += 160) g.fillRect(x, y, 2, 32); }
});
const night = painted(128, 128, g => {
  const sky = g.createLinearGradient(0, 0, 0, 128); sky.addColorStop(0, '#2e3a78'); sky.addColorStop(1, '#8f6fae');
  g.fillStyle = sky; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(92, 34, 14, 0, 7); g.fill();
  for (const [x, y] of [[20, 22], [44, 50], [28, 80], [70, 70], [108, 90], [60, 20]]) g.fillRect(x, y, 3, 3);
});
const glass = new THREE.MeshStandardMaterial({color: '#b9c8f2', transparent: true, opacity: 0.35, roughness: 0.1});
const cloth = new THREE.MeshStandardMaterial({color: '#8fbfa9', roughness: 0.95, side: THREE.DoubleSide});
const wz = -DEPTH / 2 + 3;                                              // things on the back wall

const tile = (g, color, x, y, z, sx, sy, sz) => { add(g, new THREE.SphereGeometry(17, 18, 11), color, x, y, z).scale.set(sx, sy, sz); };      // one round roof tile
// One function per part. g: the group to draw in. Sizes must match solidHouse() in rules.js.
const PARTS = {
  // the back wall and floor of a room
  room(g, r, holes) {
    const shape = new THREE.Shape([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new THREE.Vector2(x * r.w / 2, y * r.h / 2)));
    for (const o of holes) shape.holes.push(new THREE.Path([[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([x, y]) => new THREE.Vector2(o.x - r.x + x * o.w / 2, o.y - r.y + y * o.h / 2))));
    const geo = new THREE.ShapeGeometry(shape), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) / r.w + 0.5) * Math.max(0.5, Math.round(r.w / S * 2) / 2), uv.getY(i) / r.h + 0.5);
    const p = paper(r.look, r.h); p.map.wrapS = THREE.RepeatWrapping; add(g, geo, p, r.x, r.y, -DEPTH / 2);
  },
  floor(g, x, y, w) { add(g, new THREE.PlaneGeometry(w, DEPTH), planks, x, y + 0.5, 0).rotation.x = -Math.PI / 2; },
  // outer wall: a piece of the shell from a to b. side: bottom, top, left or right
  shell(g, {side, at, a, b, endA, endB}) {
    const s = side === 'left' || side === 'bottom' ? -1 : 1, flat = side === 'bottom' || side === 'top', from = a - (endA ? 22 : 0), to = b + (endB ? 22 : 0), mid = (from + to) / 2, long = to - from, rim = (a + b) / 2;
    if (flat) { soft(g, long, 22, DEPTH + 14, '#e8775a', mid, at + s * 11, 0, 5); soft(g, b - a + 6, 5, 8, '#fff0d8', rim, at + s, DEPTH / 2 + 5, 2); }
    else { soft(g, 22, long, DEPTH + 14, '#e8775a', at + s * 11, mid, 0, 5); soft(g, 5, b - a + 6, 8, '#fff0d8', at + s, rim, DEPTH / 2 + 5, 2); }
  },
  // wall between two rooms, from a to b, with a white frame where it ends at a doorway
  wall(g, {flat, at, a, b, doorA, doorB}) {
    const long = b - a, mid = (a + b) / 2;
    if (flat) soft(g, long, INNER, DEPTH + 8, '#e8775a', mid, at, 0, 4); else soft(g, INNER, long, DEPTH + 8, '#e8775a', at, mid, 0, 4);
    for (const [is, end, s] of [[doorA, a, 1], [doorB, b, -1]]) if (is) { if (flat) soft(g, 8, INNER + 5, DEPTH + 11, '#fff0d8', end + s * 3.5, at, 0, 3); else soft(g, INNER + 5, 8, DEPTH + 11, '#fff0d8', at, end + s * 3.5, 0, 3); }
  },
  // rows of tiles, a round window and a chimney, above the ceiling y
  roof(g, x, y, w, openA = true, openB = true) {
    const k = w / S;
    if (!openA || !openB) {                                              // a taller part of the house stands next to it: a low roof without overhang there
      for (let row = 0; row < 2; row++) {
        const a = x - w / 2 - (openA ? 36 - row * 24 : -24), b = x + w / 2 + (openB ? 36 - row * 24 : -24), h = y + 30 + row * 17, n = Math.max(2, Math.round((b - a - 32) / 31));
        for (let i = 0; i <= n; i++) tile(g, row % 2 ? '#b8485c' : '#cc5a68', a + 16 + (b - a - 32) * i / n, h, DEPTH / 2 - 6 - row * 3, 1, 0.8, 0.55);
        soft(g, b - a, 18, DEPTH - 8 - row * 4, '#9c3d52', (a + b) / 2, h + 2, -6, 5);
      }
      return;
    }
    soft(g, 32, 70, 34, '#a85a48', x + 108 * k, y + 72, -15, 4); soft(g, 42, 12, 44, '#7d3f37', x + 108 * k, y + 110, -15, 4);
    for (let row = 0; row < 5; row++) {
      const half = w / 2 + 45 - row * 45 * k, h = y + 30 + row * 17;
      for (let q = -half + 16; q <= half - 16 + 1; q += 31) tile(g, row % 2 ? '#b8485c' : '#cc5a68', x + q, h, DEPTH / 2 - 6 - row * 3, 1, 0.8, 0.55);
      soft(g, half * 2, 18, DEPTH - 8 - row * 4, '#9c3d52', x, h + 2, -6, 5);
    }
    ring(g, 17, 4, '#fff0d8', x, y + 56, DEPTH / 2 + 2); add(g, new THREE.CircleGeometry(16, 32), new THREE.MeshBasicMaterial({color: '#ffe08a'}), x, y + 56, DEPTH / 2 + 1);
  },
  // frame, panes and curtain rail; returns the two curtains (and the specks in the draft when it is open)
  window(g, {x, y, w, h, open}) {
    for (const s of [-1, 1]) { soft(g, 6, h + 8, 6, '#fff0d8', x + s * (w / 2 + 2), y, wz, 2); soft(g, w + 10, 6, 6, '#fff0d8', x, y + s * (h / 2 + 2), wz, 2); }
    let specks = [];
    if (!open) { add(g, new THREE.PlaneGeometry(w, h), night, x, y, -DEPTH / 2 + 1); soft(g, 6, h, 6, '#fff0d8', x, y, wz, 2); soft(g, w, 6, 6, '#fff0d8', x, y, wz, 2); }
    else {                                                               // both halves swung outwards
      for (const s of [-1, 1]) {
        const half = new THREE.Group(), q = w / 2; half.position.set(x + s * q, y, -DEPTH / 2 - 2); half.rotation.y = s * 1.9; g.add(half);
        for (const p of [2, q - 3]) soft(half, 4, h, 4, '#fff0d8', -s * p, 0, 0, 1.5); for (const p of [-h / 2 + 2, 0, h / 2 - 2]) soft(half, q - 1, 4, 4, '#fff0d8', -s * (q / 2 - 0.5), p, 0, 1.5);
        add(half, new THREE.PlaneGeometry(q - 4, h - 4), glass, -s * (q / 2 - 0.5), 0, 0).castShadow = false;
      }
      specks = Array.from({length: 12}, (_, i) => {                        // specks carried out by the draft show where it pulls
        const m = new THREE.Mesh(new THREE.SphereGeometry(1.5, 8, 6), new THREE.MeshBasicMaterial({color: '#fff3d0', transparent: true, depthWrite: false}));
        m.userData = {x: Math.sin(i * 2.4) * 70, y: Math.cos(i * 2.4) * 62, at: i / 12}; g.add(m); return m;
      });
    }
    tube(g, 2.5, 2.5, w + 46, '#8a5a3c', x, y + h / 2 + 12, wz + 5).rotation.z = Math.PI / 2;
    const curtains = [-1, 1].map(side => { const m = add(g, new THREE.PlaneGeometry(1, 1, COLS, ROWS), cloth); m.frustumCulled = false; return {side, m}; });
    return {x, y, w, h, open, curtains, specks};
  },
  picture(g, [x, y, w, h, c]) {
    soft(g, w, h, 5, '#a8653f', x, y, wz, 2); soft(g, w - 8, h - 8, 3, c, x, y, wz + 3, 1);
    ball(g, Math.min(w, h) / 6, '#f4a261', x, y - 4, wz + 5, 1, 0.9, 0.3);
    for (const s of [-1, 1]) add(g, new THREE.ConeGeometry(3, 8, 8), '#f4a261', x + s * 5, y + 5, wz + 5);
  },
  lamp(g, {x, y}) { tube(g, 1.2, 1.2, 42, '#6b4a3a', x, y - 21, LAMP_Z); tube(g, 10, 26, 24, '#f6c453', x, y - 52, LAMP_Z); ball(g, 9, new THREE.MeshBasicMaterial({color: '#fff6cf'}), x, y - 64, LAMP_Z); },
  bunting(g, {x, y}) {
    for (let i = 0; i < 7; i++) {
      const flag = add(g, new THREE.ConeGeometry(8, 17, 4), ['#e8775a', '#f6c453', '#7fae9a', '#9d7cc9'][i % 4], x + i * 23, y - 32 - Math.sin(i / 6 * Math.PI) * 14, wz);
      flag.rotation.z = Math.PI; flag.scale.z = 0.25;
    }
  },
  rug(g, {x, y}) { ball(g, 55, '#c7607a', x, y + 1, 4, 1.3, 0.04, 0.7); ball(g, 40, '#f4d0a0', x, y + 2, 4, 1.3, 0.04, 0.65); },
  plant(g, {x, y}) {
    tube(g, 15, 11, 26, '#c8684a', x, y + 13, PLANT_Z); ring(g, 15, 2.5, '#e08763', x, y + 26, PLANT_Z).rotation.x = Math.PI / 2;
    for (let i = 0; i < 9; i++) { const a = i * 2.4; ball(g, 9, i % 2 ? '#5f9e6e' : '#77b584', x + 11 * Math.cos(a), y + 34 + i * 3.6, PLANT_Z + 9 * Math.sin(a), 1.1, 1.4, 0.6).rotation.z = Math.cos(a) * 0.7; }
  },
  shelf(g, [x, y, w]) {
    soft(g, w, 16, DEPTH - 4, '#b9774c', x, y, -2, 4); soft(g, w - 4, 4, 4, '#e0a878', x, y + 4, DEPTH / 2 - 4, 1.5);
    for (const s of [-1, 1]) soft(g, 8, 24, 12, '#8a5236', x + s * (w / 2 - 16), y - 16, -DEPTH / 2 + 8, 3);
  },
  // the cat basket, hanging from the ceiling y
  bed(g, {x, y, side}) {
    const bed = new THREE.Group(); bed.position.set(x, y, 0); bed.rotation.z = BED_TURN[side || 'top']; g.add(bed);
    soft(bed, BED_WIDE, 12, DEPTH - 10, '#b07a46', 0, -6, 0, 5);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) soft(bed, 12, 8, DEPTH - 10, i % 2 ? '#c89058' : '#a56f3e', s * (BED_WIDE / 2 - 6), -12 - i * 7, 0, 3.5);
      ball(bed, 7, '#c89058', s * (BED_WIDE / 2 - 6), -30, 62);
    }
    soft(bed, BED_WIDE - 22, 9, DEPTH - 18, '#9d7cc9', 0, -15, 0, 4);
    ball(bed, 14, '#f6b8c0', -10, -20, -42, 1.3, 0.5, 0.95); ball(bed, 4, '#fff0d8', 0, -20, 50, 1.6, 0.6, 1);
  }
};
const ROWS = 14, COLS = 10, LONG = 96;                                   // curtains

/* ---------- simple toys, until the look session makes better ones ---------- */
function toyBall() { const g = new THREE.Group(); ball(g, 14.6, '#fff3df', 0, 0, 0); for (let i = 0; i < 3; i++) { const m = add(g, new THREE.SphereGeometry(15, 20, 20, i * 2.094, 1.047), ['#e2533c', '#f6c453', '#4b9ab0'][i], 0, 0, 0, 0.5); m.castShadow = false; } return g; }
function toyBlock() { const g = new THREE.Group(); soft(g, 26, 26, 26, '#f6c453', 0, 0, 0, 3); for (const [x, y, rx, ry, c] of [[0, 0, 0, 0, '#d84a30'], [0, 0, 0, Math.PI, '#4b9ab0'], [0, 0, 0, Math.PI / 2, '#7fae9a'], [0, 0, 0, -Math.PI / 2, '#9d7cc9']]) { const f = new THREE.Group(); f.rotation.set(rx, ry, 0); g.add(f); ball(f, 5, c, 0, -2, 12.6, 1.15, 0.9, 0.25); for (const s of [-1, 0, 1]) ball(f, 2.3, c, s * 5, 5.6 - Math.abs(s) * 1.6, 12.6, 1, 1, 0.4); } return g; }

/* ---------- dangers: simple stand-ins until the user has approved designs from the look session ---------- */
// Origin in the middle, y up, z to the viewer. Sizes of the solid shapes: PATROLS and KINDS in rules.js.
const eyes = (g, y, z, gap, r) => { for (const s of [-1, 1]) { ball(g, r, '#fffaf0', s * gap, y, z); ball(g, r * 0.55, '#4a2740', s * gap, y, z + r * 0.65); ball(g, r * 0.2, '#ffffff', s * gap + r * 0.2, y + r * 0.25, z + r * 1.15); } };
function spider() {                       // about 44 wide with its legs, 30 high; solid: a ball of radius 15
  const g = new THREE.Group(), legs = []; ball(g, 14, '#7a5fa8', 0, 0, 0, 1, 0.95, 0.95); eyes(g, 3, 11, 5, 4.2); ball(g, 1.6, '#f6b8c0', 0, -3, 13.4, 1.3, 0.8, 0.6);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const leg = new THREE.Group(); leg.position.set(s * 10, 2 - i * 2.5, 6 - i * 4); g.add(leg); const a = tube(leg, 1.3, 1.3, 12, '#5d4686', s * 5, 2, 0); a.rotation.z = -s * 1.1; const b = tube(leg, 1.2, 0.9, 12, '#5d4686', s * 11.5, -1.5, 0); b.rotation.z = s * 0.35; leg.userData = {i, s}; legs.push(leg); }
  g.userData.parts = {legs}; return g;
}
function robotVacuum() {                  // a flat round robot: 56 across, 18 high; it stands on the wall it drives along
  const g = new THREE.Group(); tube(g, 26, 28, 13, '#eef1f4', 0, 0.5, 0); tube(g, 28, 28, 5, '#56708f', 0, -4, 0); tube(g, 9, 10, 4, '#56b0a4', 0, 8, -4); eyes(g, 2.5, 25, 8, 4); const brush = new THREE.Group(); brush.position.set(0, -7.5, 18); g.add(brush);
  for (let i = 0; i < 3; i++) { const b = soft(brush, 16, 1.6, 2.4, '#f6c453', 0, 0, 0, 0.7); b.rotation.y = i * 1.047; } g.userData.parts = {brush}; return g;
}
function pottedCactus() {                 // 34 wide, 56 high
  const g = new THREE.Group(); tube(g, 13, 10, 20, '#d8794f', 0, -19, 0); ring(g, 13, 2, '#e89468', 0, -10, 0).rotation.x = Math.PI / 2; ball(g, 12, '#5fa869', 0, 3, 0, 1, 1.75, 1);
  for (const s of [-1, 1]) { ball(g, 5, '#6fb878', s * 13, 3 + s * 3, 0, 1, 1.4, 1); }
  for (let i = 0; i < 26; i++) { const a = i * 2.4, h = -0.8 + i / 26 * 1.6, r = Math.sqrt(1 - h * h * 0.9), t = add(g, new THREE.ConeGeometry(0.7, 3.4, 5), '#fff6dc', 12.4 * r * Math.cos(a), 3 + 20 * h, 12.4 * r * Math.sin(a)); t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.cos(a) * r, h, Math.sin(a) * r).normalize()); }
  for (let i = 0; i < 5; i++) ball(g, 3, '#f0789a', 3.6 * Math.cos(i * 1.257), 25, 3.6 * Math.sin(i * 1.257), 1, 0.6, 1); ball(g, 2.2, '#f6c453', 0, 26, 0); eyes(g, 6, 10.6, 4.4, 2.6); return g;
}
/* ---------- key, locked door and statues: simple stand-ins until the look session's designs are approved ---------- */
// Sizes and middle points are in REPORT.md. Replace the functions, like the dangers above.
function doorKey() {                      // 20 wide, 40 high, 6 deep; middle at 0, ring at the top, teeth to the right. The game turns it round its upright axis.
  const g = new THREE.Group(), gold = new THREE.MeshStandardMaterial({color: '#f2b632', roughness: 0.35, emissive: '#5a3500', emissiveIntensity: 0.35});
  ring(g, 8, 2.6, gold, 0, 10, 0); soft(g, 4.6, 24, 4.6, gold, 0, -8, 0, 1.8); soft(g, 8, 4, 4, gold, 5, -17, 0, 1.2); soft(g, 6, 4, 4, gold, 4, -10, 0, 1.2); return g;
}
function lockedDoor() {                   // stands upright in a side wall: 12 thick (x), 120 high (y), 150 deep (z); middle at 0. In a floor the game turns it by 90 degrees.
  const g = new THREE.Group(), half = s => { const h = new THREE.Group(); h.position.y = s * 60; g.add(h); soft(h, 12, 59, DEPTH, '#a8653f', 0, -s * 30, 0, 3); for (const z of [-50, 0, 50]) soft(h, 14, 47, 36, '#c98a5a', 0, -s * 30, z, 3); return h; };
  const upper = half(1), lower = half(-1), lock = new THREE.Group(); lock.position.set(0, 0, DEPTH / 2 + 8); g.add(lock); soft(lock, 30, 25, 11, '#f2b632', 0, -4, 0, 4); ring(lock, 9, 2.8, '#b9c0cc', 0, 8, 0, Math.PI); ball(lock, 3.4, '#4a2740', 0, -2, 5.5, 1, 1, 0.4); soft(lock, 3, 8, 2, '#4a2740', 0, -7, 5.4, 0.8);
  g.userData.parts = {upper, lower, lock}; return g;
}
// How the door looks while it opens. k: 0 shut, 1 wide open (the doorway must then be free). Both halves fold away into the wall, the lock drops off.
function openDoor(g, k) {
  const {upper, lower, lock} = g.userData.parts, e = k * k * (3 - 2 * k); upper.scale.y = lower.scale.y = Math.max(0.05, 1 - e); lock.scale.setScalar(Math.max(0.001, 1 - k * 1.6)); lock.rotation.z = k * 2.5; lock.visible = k < 0.62;
}
function statue(kind) {                   // 34 wide, 44 high, 34 deep; middle at 0, stands on a round foot. kind: 1 to 8, see STATUES in chapters.js
  const g = new THREE.Group(), stone = new THREE.MeshStandardMaterial({color: ['#e9c46a', '#8ecae6', '#f4a3b5', '#a7c957', '#cdb4db', '#f4a261', '#90be6d', '#e5989b'][kind - 1] || '#e9c46a', roughness: 0.4});
  tube(g, 14, 17, 7, '#8a7a94', 0, -18.5, 0); ball(g, 10, stone, 0, -6, 0, 1, 1.05, 0.9); ball(g, 8.5, stone, 0, 9, 2); for (const s of [-1, 1]) ball(g, 3.4, stone, s * 6, 17, 1, 1, 0.8 + kind % 4 * 0.35, 0.7); eyes(g, 10, 9, 3.2, 1.8); return g;
}
/* ---------- the surprise box: a stand-in until the look session's model (surpriseBox() and popBox() in furniture.js) ---------- */
// Middle of the box at 0, y up (away from the floor, wall or ceiling it stands on), face to the viewer. Box 30 x 25 x 30.
// Out: the head (ball, radius 13) has its middle 48 above the middle of the box; the hat reaches 74.
function surpriseBox() {
  const g = new THREE.Group(), mouse = new THREE.Group(), spring = new THREE.Group(); soft(g, 30, 25, 30, '#e8684f', 0, 0, 0, 3); soft(g, 18, 3, 2, '#f6c453', 0, 0, 15.5, 1);
  const lid = new THREE.Group(); lid.position.set(0, 12.5, -15); g.add(lid); soft(lid, 30, 3, 30, '#4b9ab0', 0, 1.5, 15, 1.5);
  g.add(spring); for (let i = 0; i < 7; i++) ring(spring, 4.5, 1.2, '#3f9a88', 0, 0, 0).rotation.x = Math.PI / 2;
  g.add(mouse); ball(mouse, 13, '#b9a2d0', 0, 0, 0); for (const s of [-1, 1]) { ball(mouse, 7, '#b9a2d0', s * 11, 9, -1, 1, 1, 0.5); ball(mouse, 4.5, '#f4a3b5', s * 11, 9, 2, 1, 1, 0.3); }
  eyes(mouse, 2, 11, 4.5, 2.6); ball(mouse, 2, '#e8684f', 0, -3, 13); add(mouse, new THREE.ConeGeometry(6, 13, 16), '#f6c453', 0, 18, 0); ball(mouse, 2.4, '#e8684f', 0, 25, 0);
  g.userData.parts = {mouse, spring, lid}; return g;
}
// k: 0 shut, 1 all out, from 0 to -0.1 the box shakes as a warning.
function popBox(g, k) {
  const {mouse, spring, lid} = g.userData.parts, out = Math.max(0, k), head = -10 + 58 * out;
  g.children[0].rotation.z = g.children[1].rotation.z = k < 0 ? Math.sin(k * 140) * 0.08 : 0; lid.rotation.x = -1.9 * Math.min(1, out * 3);
  mouse.visible = spring.visible = out > 0.02; mouse.position.y = head; spring.children.forEach((c, i) => { c.position.y = 12.5 + (head - 12.5 - 8) * i / 6; });
}
const patrolModels = [];
function patrolModel(kind, i) { let m = patrolModels.find(p => p.kind === kind && p.i === i); if (!m) { m = {kind, i, g: PATROLS[kind].make()}; patrolModels.push(m); house.add(m.g); } m.g.visible = true; return m.g; }

/* ---------- building the house of the current level ---------- */
const glow = new THREE.PointLight('#ffb45e', 0.55, 420, 1.5); house.add(glow);      // the warm light of the lamp in the kitten's room
// what the kitten shows where to go: a shine and a bouncing arrow at the bed
const beacon = new THREE.Group(); house.add(beacon);
const shineMap = painted(128, 128, g => { const f = g.createRadialGradient(64, 64, 6, 64, 64, 63); f.addColorStop(0, 'rgba(255,236,150,.95)'); f.addColorStop(0.4, 'rgba(255,206,96,.45)'); f.addColorStop(1, 'rgba(255,190,80,0)'); g.fillStyle = f; g.fillRect(0, 0, 128, 128); }).map;
const shine = new THREE.Sprite(new THREE.SpriteMaterial({map: shineMap, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending})); shine.position.set(0, -24, 40); shine.renderOrder = 7; beacon.add(shine);
const arrow = new THREE.Group(); beacon.add(arrow);
(function drawArrow() {
  const shape = k => { const s = new THREE.Shape(), p = [[0, 22], [20, 0], [8.5, 0], [8.5, -20], [-8.5, -20], [-8.5, 0], [-20, 0]]; p.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y)); s.closePath(); return new THREE.ExtrudeGeometry(s, {depth: 5, bevelThickness: 3, bevelSize: k, bevelSegments: 4}); };
  for (const [k, color, z] of [[5.5, '#fff6e4', -3], [1.5, '#d84a30', 3]]) { const m = new THREE.Mesh(shape(k), new THREE.MeshBasicMaterial({color, transparent: true, depthTest: false})); m.position.z = z; m.renderOrder = 8; arrow.add(m); }
})();
const nightfall = painted(128, 128, g => { const f = g.createRadialGradient(64, 60, 8, 64, 64, 92); f.addColorStop(0, '#2b2658'); f.addColorStop(1, '#17133a'); g.fillStyle = f; g.fillRect(0, 0, 128, 128); }).map;
function buildHouse() {
  if (builtLevel === level) return; builtLevel = level;
  house.remove(stage); stage.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.userData.own) o.material.dispose(); });
  const L = LEVELS[level], plan = floorPlan(L), many = L.rooms.length > 1; stage = new THREE.Group(); house.add(stage); windowsNow = [];
  roomsNow = L.rooms.map(r => { const g = new THREE.Group(); stage.add(g); return {...r, g, lit: 1, cover: null}; });
  const groupAt = (x, y) => (roomsNow[roomOf(L, x, y)] || roomsNow[0]).g;
  for (const r of roomsNow) PARTS.room(r.g, r, (L.windows || []).filter(w => w.open && inRoom(r, w.x, w.y)));
  for (const o of plan.shells) PARTS.shell(stage, o);
  for (const o of plan.outer) { if (o.side === 'bottom') PARTS.floor(roomsNow[o.room].g, (o.a + o.b) / 2, o.at, o.b - o.a); }
  for (const w of plan.inner) { PARTS.wall(stage, w); if (w.flat) PARTS.floor(stage, (w.a + w.b) / 2, w.at + INNER / 2, w.b - w.a); }
  for (const t of plan.roofs) PARTS.roof(stage, t.x, t.y, t.w, t.openA, t.openB);
  for (const w of L.windows || []) { const g = groupAt(w.x, w.y); windowsNow.push({...PARTS.window(g, w), g}); }
  for (const p of L.pictures || []) PARTS.picture(groupAt(p[0], p[1]), p);
  for (const p of L.lamps || []) PARTS.lamp(groupAt(p.x, p.y - 20), p);
  for (const p of L.bunting || []) PARTS.bunting(groupAt(p.x + 20, p.y - 20), p);
  for (const p of L.rugs || []) PARTS.rug(groupAt(p.x, p.y + 20), p);
  for (const p of L.plants || []) PARTS.plant(groupAt(p.x, p.y + 20), p);
  for (const p of L.shelves || []) PARTS.shelf(groupAt(p[0], p[1]), p);
  PARTS.bed(groupAt(...fromBed(L, 0, -24)), L.bed); beacon.position.set(L.bed.x, L.bed.y, 0); beacon.rotation.z = bedTurn(L);
  for (const r of roomsNow) joinStill(r.g); joinStill(stage, roomsNow.map(r => r.g));
  // a dark veil in front of every room that can still be discovered
  if (many) for (const r of roomsNow) {
    r.cover = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.h), new THREE.MeshBasicMaterial({map: nightfall, transparent: true, depthWrite: false})); r.cover.userData.own = true;
    r.cover.position.set(r.x, r.y, DEPTH / 2 + 3); r.cover.renderOrder = 6; stage.add(r.cover);
  }
}

/* ---------- curtains: cloth that hangs whichever way is down, and streams out when the window is open ---------- */
const hang = {top: 0, topSpeed: 0, low: 0, lowSpeed: 0};
function moveCurtains(time, s) {
  const toward = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from)), down = mode === 'tilt' ? target : angle;
  for (let n = 0; n < 3; n++) {
    const h = s / 3; hang.topSpeed += (toward(hang.top, down) * 70 - hang.topSpeed * 6) * h; hang.top += hang.topSpeed * h;
    hang.lowSpeed += (toward(hang.low, hang.top) * 45 - hang.lowSpeed * 4) * h; hang.low += hang.lowSpeed * h;
  }
  for (const {x: wx, y: wy, w: ww, h: wh, open, curtains, specks, g} of windowsNow) {
    if (!g.visible) continue;
    for (const {side, m} of curtains) {
      const pos = m.geometry.attributes.position; let x = wx + side * (ww / 2 + 11), y = wy + wh / 2 + 12;
      for (let j = 0; j <= ROWS; j++) {
        const t = j / ROWS, a = hang.top + toward(hang.top, hang.low) * t, c = Math.cos(a), n = Math.sin(a);
        if (j) { x += n * LONG / ROWS; y -= c * LONG / ROWS; }
        const wide = 34 * (1 - 0.18 * Math.sin(t * Math.PI)), flap = open ? Math.pow(t, 1.4) * (46 + 12 * Math.sin(time * 5 + side + t * 3)) : 0, inward = open ? -side * 26 * Math.pow(t, 1.2) : 0;
        for (let i = 0; i <= COLS; i++) {
          const u = i / COLS - 0.5, fold = Math.sin(u * 19 + side) * (2 + 1.6 * t) + (open ? Math.sin(time * 7 + u * 6 + t * 5) * 3 * t : Math.sin(time * 1.3 + t * 3) * 0.6);
          pos.setXYZ(j * (COLS + 1) + i, x + c * wide * u + inward * c, y + n * wide * u + inward * n, wz + 6 + fold - flap);
        }
      }
      pos.needsUpdate = true; m.geometry.computeVertexNormals();
    }
    for (const k of specks) {
      const q = (time * 0.4 + k.userData.at) % 1; k.position.set(wx + k.userData.x * (1 - q), wy + k.userData.y * (1 - q), 60 - 190 * q * q); k.material.opacity = 0.75 * Math.sin(q * Math.PI);
    }
  }
}
