/* Tumble Paws: how the house and its things look. Load this directly after house.js: it replaces the simple drawings in PARTS
   (same names, same arguments, same outer sizes) and gives furniture.js its loader. Models are made in Blender: models/look.blend. */

/* ---------- models ---------- */
// 1 unit in Blender is 10 units here. The returned group is empty until its file has arrived, and full at once after that.
// `modelsReady()` waits for all files.
const modelFiles = {}, modelsHere = {};
// edge: how much warm light the outline catches. glow: shines by itself.
const SURFACES = {cloth: {edge: 0.3, glow: 0}, wood: {edge: 0.08, glow: 0}, lamp: {edge: 0.1, glow: 0.55}, danger: {edge: 0.25, glow: 0.2}};
function loadModel(file, kind = 'cloth', ready) {      // ready(group, model): called once the model is there
  const g = new THREE.Group();
  modelFiles[file] ||= new Promise((ok, no) => new THREE.GLTFLoader().load('models/' + file + '.glb', ok, undefined, no)).then(glb => {
    glb.scene.traverse(o => { if (o.isMesh) tidyModel(o.material, SURFACES[kind]); }); return modelsHere[file] = glb.scene;
  });
  const fill = source => { const m = source.clone(); m.scale.setScalar(10); m.traverse(o => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = kind !== 'lamp'; } }); g.add(m);
    const named = {}; m.traverse(o => { if (o.isMesh) named[o.name] = o; }); g.userData.pieces = named; if (ready) ready(g, m);      // pieces: what can move on its own
  };
  if (modelsHere[file]) fill(modelsHere[file]); else modelFiles[file].then(fill).catch(err => console.error('Model missing: ' + file, err));
  return g;
}
for (const [file, kind] of [['lamp', 'lamp'], ['bed'], ['plant'], ['cactus', 'danger'], ['spider', 'danger'], ['vacuum', 'danger']]) loadModel(file, kind);      // ready before the first level is built
const modelsReady = () => Promise.all(Object.values(modelFiles));
// The game draws with plain screen colours, so the pictures are used as they are.
function tidyModel(m, {edge, glow: shines}) {
  m.metalness = 0; m.map.encoding = THREE.LinearEncoding; m.map.anisotropy = 8; m.map.needsUpdate = true;
  if (shines) { m.emissive.setScalar(shines); m.emissiveMap = m.map; }
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.rgb += diffuseColor.rgb * vec3(1.0, 0.9, 0.78) * pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0) * ' + edge.toFixed(2) + ';');
  };
  m.customProgramCacheKey = () => 'model' + edge;
}

/* ---------- surfaces that everything fixed shares ---------- */
// Two nearly white pictures that repeat without a seam. The colour comes from the shape, so one material serves many colours.
const surface = file => {
  const map = new THREE.TextureLoader().load('models/' + file + '.jpg'); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 4;
  return new THREE.MeshStandardMaterial({map, vertexColors: true, roughness: 0.9});
};
const grainy = surface('grain'), chalky = surface('plaster');                  // wood and painted wood; plaster, clay, brick and cloth
const TINT = {honey: '#d8985c', dark: '#a5683f', cream: '#fbeed6', sage: '#a3b787', plaster: '#f3c19b', ceiling: '#f8e8cf', brick: '#cf7355', mortar: '#e6c4a4', tiles: ['#d1605a', '#c65350', '#dc6f62', '#bd4b4c', '#d4685a']};
let luck = 1; const chance = () => { luck = luck * 16807 % 2147483647; return luck / 2147483647; };      // the same "random" every time
const someTint = new THREE.Color();
function tinted(geo, color, vary = 0) {
  someTint.set(color).offsetHSL(0, 0, (chance() - 0.5) * vary); const n = geo.attributes.position.count, out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) someTint.toArray(out, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(out, 3)); return geo;
}
// A box whose edges look rounded, with only 44 triangles. The grain runs along its longest side.
function block(w, h, d, r, color, vary = 0) {
  const half = [w / 2, h / 2, d / 2], pos = [], nor = [], uv = [], index = [], id = (s, axis) => ((s[0] > 0) * 4 + (s[1] > 0) * 2 + (s[2] > 0)) * 3 + axis;
  const long = w >= h && w >= d ? 0 : h >= d ? 1 : 2, u0 = chance() * 5, v0 = chance() * 5;
  for (let c = 0; c < 8; c++) for (let axis = 0; axis < 3; axis++) {
    const s = [c & 4 ? 1 : -1, c & 2 ? 1 : -1, c & 1 ? 1 : -1], p = s.map((q, k) => q * (half[k] - (k === axis ? 0 : r)));
    pos.push(...p); nor.push(...s.map((q, k) => k === axis ? q : 0)); uv.push(u0 + p[long] / 110, v0 + (p[(long + 1) % 3] + p[(long + 2) % 3]) / 70);
  }
  const face = list => {                                                    // turn every face outwards
    const [a, b, c] = list.map(i => new THREE.Vector3().fromArray(pos, i * 3)), out = b.clone().sub(a).cross(c.clone().sub(a)).dot(a.clone().add(b).add(c)) > 0;
    for (let i = 1; i + 1 < list.length; i++) index.push(list[0], list[out ? i : i + 1], list[out ? i + 1 : i]);
  };
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3, c = (a + 2) % 3, at = (sa, sb, sc) => { const s = []; s[a] = sa; s[b] = sb; s[c] = sc; return s; };
    for (const s of [-1, 1]) {
      face([id(at(s, -1, -1), a), id(at(s, 1, -1), a), id(at(s, 1, 1), a), id(at(s, -1, 1), a)]);
      for (const t of [-1, 1]) face([id(at(s, t, -1), a), id(at(s, t, 1), a), id(at(s, t, 1), b), id(at(s, t, -1), b)]);
    }
  }
  for (let c = 0; c < 8; c++) face([c * 3, c * 3 + 1, c * 3 + 2]);
  const geo = new THREE.BufferGeometry(); for (const [k, list, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]]) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(list), n));
  geo.setIndex(index); return tinted(geo, color, vary);
}
const wooden = (g, w, h, d, r, color, x, y, z, vary) => add(g, block(w, h, d, r, color, vary), grainy, x, y, z);
const chalk = (g, w, h, d, r, color, x, y, z, vary) => add(g, block(w, h, d, r, color, vary), chalky, x, y, z);

/* ---------- pictures painted here ---------- */
// One repeat of wallpaper is 90 units wide and high: fine stripes and pale motifs, so the kitten and the toys stand out.
const PATTERNS = {
  living: {motif: 'flower', base: '#f8e6cb', line: '#edd3ae', main: '#eebba2', heart: '#f7dcb8', leaf: '#cfcda4'},
  bedroom: {motif: 'star', base: '#e9e3f5', line: '#d6cbeb', main: '#f1dfa8'},
  kitchen: {motif: 'fruit', base: '#e8f0dc', line: '#d5e4c8', main: '#efb997', leaf: '#b3cda0'},
  bathroom: {motif: 'tiles', base: '#d9eaf0', line: '#f4fafb'},
  hallway: {motif: 'dots', base: '#f9ebc6', line: '#f0dba9', main: '#ebc794'},
  playroom: {motif: 'star', base: '#fbe0d8', line: '#f5cec6', main: '#fdf3de'},
  study: {motif: 'flower', base: '#dfe7d1', line: '#cfdabd', main: '#b9c9a3', heart: '#eceacb', leaf: '#c3cfac'},
  attic: {motif: 'boards', base: '#e2bd92', line: '#cfa478'}
};
const papered = {}, PAPER = 90;
function wallpaper(look) {
  return papered[look] ||= (() => {
    const c = PATTERNS[look] || PATTERNS.living, m = painted(256, 256, g => {
      const dot = (x, y, a, b, color, turn = 0) => { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, a, b, turn, 0, 7); g.fill(); };
      g.fillStyle = c.base; g.fillRect(0, 0, 256, 256); g.fillStyle = c.line;
      if (c.motif === 'tiles') { for (const q of [0, 64, 128, 192]) { g.fillRect(q, 0, 4, 256); g.fillRect(0, q, 256, 4); } return; }
      if (c.motif === 'boards') { for (const q of [0, 64, 128, 192]) { g.fillRect(0, q, 256, 4); g.fillRect((q * 1.7 + 30) % 256, q, 4, 64); } return; }
      for (const x of [0, 128]) for (const [q, w] of [[2, 2], [8, 5], [16, 2]]) g.fillRect(x + q, 0, w, 256);
      for (const [x, y] of [[77, 59], [205, 187]]) {
        if (c.motif === 'flower') { for (const s of [-1, 1]) dot(x + s * 6.5, y + 19, 7, 3.2, c.leaf, -s * 0.7); g.fillRect(x - 1, y + 6, 2, 20); for (let i = 0; i < 5; i++) { const a = i * 1.2566 - 1.5708; dot(x + 7.2 * Math.cos(a), y + 7.2 * Math.sin(a), 6.1, 5, c.main, a); } dot(x, y, 3.6, 3.6, c.heart); }
        if (c.motif === 'star') { g.fillStyle = c.main; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 6 : 13, a = i * Math.PI / 5 - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](x + r * Math.cos(a), y + r * Math.sin(a)); } g.closePath(); g.fill(); }
        if (c.motif === 'dots') dot(x, y, 9, 9, c.main);
        if (c.motif === 'fruit') { dot(x - 7, y + 6, 8, 8, c.main); dot(x + 8, y + 8, 8, 8, c.main); dot(x + 8, y - 12, 8, 3.6, c.leaf, -0.5); g.strokeStyle = c.leaf; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x - 7, y - 1); g.quadraticCurveTo(x - 3, y - 11, x + 2, y - 13); g.quadraticCurveTo(x + 7, y - 8, x + 8, y); g.stroke(); }
      }
    });
    m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping; m.map.anisotropy = 4; return m;
  })();
}
// The window's evening view: the start picture's sky, a moon, clouds and a sleeping village.
const evening = painted(256, 256, g => {
  const sky = g.createLinearGradient(0, 0, 0, 256); for (const [at, c] of [[0, '#5a4f9c'], [0.45, '#9a75b8'], [0.75, '#e79bab'], [1, '#f8c79a']]) sky.addColorStop(at, c); g.fillStyle = sky; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#fff8dc'; g.beginPath(); g.arc(186, 58, 22, 0.35, 4.36); g.bezierCurveTo(172, 66, 186, 78, 206.7, 65.5); g.fill();
  for (const [x, y, r] of [[40, 34, 2], [84, 62, 1.6], [112, 26, 2.2], [222, 108, 1.7], [60, 98, 1.6], [146, 92, 2]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  g.fillStyle = '#f3b9c4'; for (const [x, y, k] of [[58, 138, 1], [196, 152, 0.8]]) for (const [dx, dy, r] of [[-26, 4, 9], [-10, -2, 13], [10, -4, 15], [28, 4, 10]]) { g.beginPath(); g.ellipse(x + dx * k, y + dy * k, r * 1.5 * k, r * 0.75 * k, 0, 0, 7); g.fill(); }
  g.fillStyle = '#8a6a9c'; g.beginPath(); g.moveTo(0, 214); g.quadraticCurveTo(70, 186, 140, 208); g.quadraticCurveTo(200, 188, 256, 206); g.lineTo(256, 256); g.lineTo(0, 256); g.fill();
  for (const [x, w, h] of [[40, 40, 26], [196, 46, 30]]) { g.fillStyle = '#6a4f80'; g.fillRect(x - w / 2, 236 - h, w, 40); g.beginPath(); g.moveTo(x - w / 2 - 6, 238 - h); g.lineTo(x, 214 - h); g.lineTo(x + w / 2 + 6, 238 - h); g.fill(); g.fillStyle = '#ffd98a'; g.fillRect(x - 5, 222, 10, 12); }
  g.fillStyle = '#5c5580'; for (const [x, r] of [[88, 20], [112, 15], [150, 18]]) { g.beginPath(); g.arc(x, 232, r, 0, 7); g.fill(); }
});
// Four little portraits of the kitten in one picture, so all frames share it.
const PORTRAITS = ['#bcd9e6', '#f6cfcf', '#d3e2b4', '#f8dfa4'], COATS = ['#9ec9e2', '#f6b8c0', '#c5dca0', '#f6c453'];
const portraits = painted(512, 512, g => {
  PORTRAITS.forEach((back, i) => {
    g.save(); g.beginPath(); g.rect(i % 2 * 256, (i >> 1) * 256, 256, 256); g.clip(); g.translate(i % 2 * 256 + 128, (i >> 1) * 256 + 128); g.fillStyle = back; g.fillRect(-128, -128, 256, 256);
    const oval = (x, y, a, b, c, turn = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, turn, 0, 7); g.fill(); }, fur = '#ec9448', stripe = '#cf7030', white = '#fff3e0';
    g.strokeStyle = fur; g.lineWidth = 15; g.lineCap = 'round'; g.beginPath(); g.moveTo(30, 78); g.quadraticCurveTo(78, 80, 66, 34); g.stroke();
    oval(0, 56, 40, 46, fur); oval(0, 66, 22, 32, white); oval(-18, 98, 14, 9, white); oval(18, 98, 14, 9, white);
    for (const s of [-1, 1]) { g.fillStyle = fur; g.beginPath(); g.moveTo(s * 45, -22); g.lineTo(s * 42, -74); g.lineTo(s * 8, -48); g.fill(); g.fillStyle = '#f6b8a8'; g.beginPath(); g.moveTo(s * 37, -34); g.lineTo(s * 37, -60); g.lineTo(s * 19, -46); g.fill(); }
    oval(0, -14, 48, 40, fur); oval(0, 4, 24, 18, white); g.strokeStyle = stripe; g.lineWidth = 6; for (const [x, h] of [[-13, 12], [0, 17], [13, 12]]) { g.beginPath(); g.moveTo(x, -48); g.lineTo(x * 0.85, -48 + h); g.stroke(); }
    for (const s of [-1, 1]) { oval(s * 20, -14, 6, 7.5, '#4a2c22'); oval(s * 20 + 2, -17, 2, 2.4, '#ffffff'); oval(s * 31, 2, 6, 4, '#f3a08c'); }
    oval(0, -2, 4.5, 3.2, '#d9677a'); g.strokeStyle = '#7a4a38'; g.lineWidth = 2.5; g.beginPath(); g.arc(-6, 2, 6, 0.2, 2.8); g.stroke(); g.beginPath(); g.arc(6, 2, 6, 0.35, 2.95); g.stroke(); g.restore();
  });
});
const rugCloth = painted(512, 256, g => {
  const oval = (k, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(256, 128, 256 * k, 128 * k, 0, 0, 7); g.fill(); };
  g.fillStyle = '#df7467'; g.fillRect(0, 0, 512, 256); oval(0.88, '#fbe9cb'); oval(0.66, '#e88a7b'); oval(0.61, '#fbe9cb'); oval(0.57, '#e5796b');
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, x = 256 + 197 * Math.cos(a), y = 128 + 98 * Math.sin(a); g.fillStyle = '#e5796b'; for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(x + 8 * Math.cos(k * 1.2566), y + 4 * Math.sin(k * 1.2566), 6, 3.2, 0, 0, 7); g.fill(); } }
});

/* ---------- shapes used many times: one drawing step for all ---------- */
const placed = new THREE.Object3D();
function many(g, geo, places, colors, shadow = false) {
  const m = new THREE.InstancedMesh(geo, chalky, places.length); m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true;      // not culled: joinStill() then leaves it alone too
  places.forEach(([x, y, z, rx, ry, rz, s], i) => { placed.position.set(x, y, z); placed.rotation.set(rx, ry, rz, 'ZXY'); placed.scale.setScalar(s); placed.updateMatrix(); m.setMatrixAt(i, placed.matrix); m.setColorAt(i, someTint.set(colors[i % colors.length])); });
  g.add(m); return m;
}
// a sheet given by rows of [x, y, z, light]; light is darker where another piece lies over it
function sheet(rows, uvScale) {
  const pos = [], uv = [], col = [], index = [], n = rows[0].length;
  for (const row of rows) for (const [x, y, z, light] of row) { pos.push(x, y, z); uv.push(x * uvScale, y * uvScale); col.push(light, light, light); }
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i + 1 < n; i++) { const a = j * n + i; index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3)); geo.setIndex(index); geo.computeVertexNormals(); return geo;
}
// A clay tile: arched, with a round end and a thick edge. It hangs from 0 down to -34.
const tileShape = (() => {
  const W = 15.5, N = 8, rows = [], at = (i, t, sink) => { const u = i / N * 2 - 1, end = -34 + 11 * (1 - Math.sqrt(1 - Math.min(1, u * u) * 0.98)), y = end * t; return [u * W, y, 5 * Math.sqrt(1 - u * u * 0.85) - sink, 0]; };
  for (const [t, light] of [[0, 0.5], [0.35, 0.62], [0.6, 0.95], [0.97, 1.06]]) rows.push(Array.from({length: N + 1}, (_, i) => { const p = at(i, t, 0); p[3] = light; return p; }));
  rows.push(Array.from({length: N + 1}, (_, i) => { const p = at(i, 1, 1); p[3] = 1; return p; })); rows.push(Array.from({length: N + 1}, (_, i) => { const p = at(i, 1, 5); p[3] = 0.6; return p; }));
  return sheet(rows, 1 / 60);
})();
// An ivy leaf with five points, folded along its middle.
const ivyShape = (() => {
  const edge = [[0, -5], [4.6, -6], [5.2, -1.6], [8.4, 1], [4.4, 3.4], [3, 6], [0, 10.5]], pos = [], uv = [], col = [], index = [];
  const point = (x, y, z, l) => { pos.push(x, y, z); uv.push(x / 60, y / 60); col.push(l, l, l); return pos.length / 3 - 1; };
  for (const s of [-1, 1]) { const mid = point(0, -1, 0.4, 1.25), ids = edge.map(([x, y]) => point(s * x, y, x * 0.22 - Math.max(0, y) * 0.16, x ? 0.92 : 1.15)); for (let i = 0; i + 1 < ids.length; i++) index.push(mid, ...(s > 0 ? [ids[i], ids[i + 1]] : [ids[i + 1], ids[i]])); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3)); geo.setIndex(index); geo.computeVertexNormals(); return geo;
})();
const GREENS = ['#79b56c', '#92c67c', '#6aa764', '#a3d088', '#83bb70'];

/* ---------- the parts ---------- */
const ROOM_FRONT = DEPTH / 2;
// Paper or ceiling paint on the inside of a wall. s: the side the room is on (-1: left of or below the wall).
function lining(g, flat, at, s, a, b) {
  for (const r of roomsNow) {
    const [edge, mid, half] = flat ? [r.y - s * r.h / 2, r.x, r.w / 2] : [r.x - s * r.w / 2, r.y, r.h / 2]; if (Math.abs(edge - at) > INNER) continue;
    const p = Math.max(a, mid - half), q = Math.min(b, mid + half), long = q - p, inside = at + s * 0.5; if (long < 1) continue;
    if (flat) { if (s < 0) add(g, tinted(new THREE.PlaneGeometry(long, DEPTH + 6), TINT.ceiling), chalky, (p + q) / 2, inside, 3).rotation.x = Math.PI / 2; continue; }
    const geo = new THREE.PlaneGeometry(DEPTH + 6, long), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (DEPTH + 6) / PAPER, (uv.getY(i) * long + p) / PAPER);
    add(g, geo, wallpaper(r.look), inside, (p + q) / 2, 3).rotation.y = s * Math.PI / 2;
    if (p < r.y - r.h / 2 + INNER) wooden(g, 2.5, 12, DEPTH, 0.8, TINT.cream, inside + s * 1.2, p + 6, 0);
  }
}
Object.assign(PARTS, {
  room(g, r, holes) {
    const around = (x, y, w, h, order) => order.map(([a, b]) => new THREE.Vector2(x + a * w / 2, y + b * h / 2)), shape = new THREE.Shape(around(0, 0, r.w, r.h, [[-1, -1], [1, -1], [1, 1], [-1, 1]]));
    for (const o of holes) shape.holes.push(new THREE.Path(around(o.x - r.x, o.y - r.y, o.w, o.h, [[-1, -1], [-1, 1], [1, 1], [1, -1]])));
    const geo = new THREE.ShapeGeometry(shape), {position, uv} = geo.attributes; for (let i = 0; i < uv.count; i++) uv.setXY(i, (position.getX(i) + r.x) / PAPER, (position.getY(i) + r.y) / PAPER);
    add(g, geo, wallpaper(r.look), r.x, r.y, -ROOM_FRONT).castShadow = false;
    wooden(g, r.w, 12, 2.5, 0.8, TINT.cream, r.x, r.y - r.h / 2 + 6, -ROOM_FRONT + 1.5); wooden(g, r.w, 7, 3.5, 1.2, TINT.cream, r.x, r.y + r.h / 2 - 3.5, -ROOM_FRONT + 1.7);
  },
  floor(g, x, y, w) { const n = Math.max(1, Math.round(w / 26)), b = w / n; for (let i = 0; i < n; i++) wooden(g, b - 0.5, 3, DEPTH + 8, 0.9, TINT.honey, x - w / 2 + b * (i + 0.5), y - 0.9, 4, 0.07); },
  shell(g, {side, at, a, b, endA, endB}) {
    const s = side === 'left' || side === 'bottom' ? -1 : 1, flat = side === 'bottom' || side === 'top', from = a - (endA ? 22 : 0), to = b + (endB ? 22 : 0), mid = (from + to) / 2, long = to - from, rim = (a + b) / 2, z = ROOM_FRONT + 7;
    const here = (along, across) => flat ? [along, at + s * across] : [at + s * across, along];
    if (flat) { chalk(g, long, 22, DEPTH + 14, 3, TINT.plaster, mid, at + s * 11, 0); wooden(g, b - a + 5, 5, 9, 1.4, TINT.cream, rim, at + s, ROOM_FRONT + 4.5); }
    else { chalk(g, 22, long, DEPTH + 14, 3, TINT.plaster, at + s * 11, mid, 0); wooden(g, 5, b - a + 5, 9, 1.4, TINT.cream, at + s, rim, ROOM_FRONT + 4.5); }
    lining(g, flat, at, -s, a, b);
    // a few bricks show where the plaster has come off
    luck = 1 + Math.abs(Math.round(at * 7 + a * 3 + b)) % 9999;
    for (let i = 0, n = Math.max(1, Math.round(long / 210)); i < n; i++) {
      const c = from + long * (i + 0.25 + 0.5 * chance()) / n;
      for (const [u, v] of [[-8, 7.5], [8, 7.5], [0, 14.5], [16, 14.5]].slice(0, 2 + Math.round(chance() * 2))) { const [x, y] = flat ? here(c + u, v) : [at + s * (11 + (u > 4 ? 3 : -3)), c + (v - 11) * 1.05 + (u > 12 ? 7.4 : 0)]; chalk(g, 13.5, 6, 2, 0.8, TINT.brick, x, y, z + 0.1, 0.1); }
    }
    // ivy grows up the left side and hangs down at the top right
    if (!flat) {
      const up = side === 'left', length = Math.min(long * (up ? 0.72 : 0.36), up ? 300 : 150), n = Math.round(length / 3.1), places = [];
      for (let i = 0; i < n; i++) {
        const t = Math.pow(i / n, 1.15), wave = Math.sin(t * 9 + at) * 3 * t, spread = (up ? 11 : 9) * (1 - 0.55 * t), across = 14 + wave + (chance() * 2 - 1) * spread * 0.8;
        places.push([at + s * Math.max(7, across), up ? from + 4 + t * length : to - 2 - t * length, z + 1.5 + chance() * 4, -0.25 + (chance() - 0.5) * 0.7, (chance() - 0.5) * 1.1, Math.PI + (chance() - 0.5) * 1.5, (0.95 - 0.3 * t) * (0.8 + chance() * 0.4)]);
      }
      many(g, ivyShape, places, GREENS);
    }
  },
  wall(g, {flat, at, a, b, doorA, doorB}) {
    const long = b - a, mid = (a + b) / 2;
    if (flat) chalk(g, long, INNER, DEPTH + 8, 2, TINT.ceiling, mid, at, 0); else chalk(g, INNER, long, DEPTH + 8, 2, TINT.ceiling, at, mid, 0);
    for (const s of [-1, 1]) lining(g, flat, at + s * INNER / 2, s, a, b);
    for (const [is, end, s] of [[doorA, a, 1], [doorB, b, -1]]) if (is) { if (flat) wooden(g, 7, INNER + 5, DEPTH + 11, 1.8, TINT.sage, end + s * 3, at, 0); else wooden(g, INNER + 5, 7, DEPTH + 11, 1.8, TINT.sage, at, end + s * 3, 0); }
  },
  // Rows of clay tiles on a slope that leans back, with rounded tiles along its edges, a round window and a chimney.
  // openA, openB: is that end free? If not, a taller part of the house stands there: then the roof is low and ends straight.
  roof(g, x, y, w, openA = true, openB = true) {
    const tall = openA && openB, k = w / S, low = y + 20, high = tall ? 92 : 38, zLow = ROOM_FRONT + 15, deep = tall ? 82 : 60, wide = w / 2 + 42, top = Math.min(wide - 60, 45 * k), slope = Math.hypot(high, deep), tilt = -Math.atan2(deep, high);
    const end = (s, t) => { const free = s < 0 ? openA : openB; return x + s * (tall ? wide + (top - wide) * t : free ? wide - 34 * t : w / 2 - 2); };      // where the roof ends on side s, at height t (0 to 1)
    luck = 77 + Math.round(w);
    const spot = t => [low + high * t, zLow - deep * t], body = new THREE.BufferGeometry(), [a0, b0, a1, b1] = [end(-1, 0), end(1, 0), end(-1, 1), end(1, 1)], B = [[a0, low, zLow], [b0, low, zLow], [b1, low + high, zLow - deep], [a1, low + high, zLow - deep], [a0, low, -ROOM_FRONT], [b0, low, -ROOM_FRONT], [a0, low - 8, zLow], [b0, low - 8, zLow], [a0, low - 8, -ROOM_FRONT], [b0, low - 8, -ROOM_FRONT]], list = [];
    for (const [a, b, c, d] of [[0, 1, 2, 3], [1, 5, 2, 2], [4, 0, 3, 3], [6, 7, 1, 0], [7, 9, 5, 1], [8, 6, 0, 4], [8, 9, 7, 6], ...(tall ? [] : [[3, 2, 5, 4]])]) for (const i of [a, b, c, a, c, d]) list.push(...B[i]);
    body.setAttribute('position', new THREE.BufferAttribute(new Float32Array(list), 3)); body.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(list.length / 3 * 2), 2)); body.computeVertexNormals(); add(g, tinted(body, '#8f3d3c'), chalky);
    wooden(g, b0 - a0 + 4, 9, 5, 1.6, TINT.cream, (a0 + b0) / 2, low - 3, zLow + 1);
    const tiles = [], rows = tall ? 6 : 3, step = (slope - 4) / rows;
    for (let row = 0; row < rows; row++) {
      const t = (row * step - 6) / slope, at = Math.max(0, (row + 0.3) / rows), from = end(-1, at) + (openA ? 8 : 14), to = end(1, at) - (openB ? 8 : 14), n = Math.max(1, Math.round((to - from) / 30.5)), gap = (to - from) / n;
      for (let i = 0; i <= n; i++) { if (row % 2 && i === n) continue; const [h, z] = spot(t + 34 / slope); tiles.push([from + gap * (i + (row % 2 ? 0.5 : 0)), h, z + 1.5, tilt + 0.1, 0, (chance() - 0.5) * 0.05, 1]); }
    }
    const order = tiles.map(() => TINT.tiles[Math.floor(chance() * TINT.tiles.length)]); many(g, tileShape, tiles, order);
    // edges: rounded tiles that overlap from the eaves to the top, then along the top
    const caps = [];
    for (const s of [-1, 1]) if (s < 0 ? openA : openB) for (let i = 0, n = tall ? 9 : 5; i < n; i++) { const t = (i + 1.5) / n, [h, z] = spot(Math.min(1.04, t)); caps.push([end(s, Math.min(1, t)) - s * 3, h, z + 3 + i * 0.1, tilt, 0, s * Math.atan2(Math.abs(end(s, 0) - end(s, 1)), slope), 0.66]); }
    for (let i = 0, n = Math.max(2, Math.round((b1 - a1) / 13)); i <= n; i++) caps.push([Math.min(b1 + (openB ? 12 : -23), a1 + (b1 - a1) * i / n + (openB ? 12 : 0)), low + high + 3, zLow - deep + 8 - i * 0.02, -0.25, 0, Math.PI / 2, 0.62]);
    many(g, tileShape, caps, ['#c85853', '#d4675c', '#be4d4d']);
    if (!tall) return;
    // chimney
    const cx = x + 108 * k, cy = y + 74, cz = -22; chalk(g, 32, 76, 32, 2, TINT.mortar, cx, cy, cz);
    for (let row = 0; row < 7; row++) for (let i = 0; i < 3; i++) { const bw = row % 2 ? [14, 14, 0][i] : [7, 14, 7][i], bx = row % 2 ? [-8, 8, 0][i] : [-12, 0, 12][i]; if (bw) chalk(g, bw, 6.4, 2.4, 0.8, TINT.brick, cx + bx, y + 60 + row * 7.6, cz + 16.2, 0.12); }
    chalk(g, 40, 8, 40, 2, TINT.mortar, cx, y + 113, cz); const pot = add(g, tinted(new THREE.CylinderGeometry(8, 9.5, 13, 16), '#c96a4c'), chalky, cx, y + 122, cz); pot.castShadow = false;
    // round window with its own little roof
    const wy = y + 58, wz2 = zLow - 8; add(g, tinted(new THREE.CylinderGeometry(22, 22, 52, 28, 1, true), TINT.plaster), chalky, x, wy, wz2 - 24).rotation.x = Math.PI / 2;
    const hood = add(g, tinted(new THREE.CylinderGeometry(27, 27, 58, 24, 1, true, -Math.PI * 0.55, Math.PI * 1.1), '#c85853'), chalky, x, wy + 1, wz2 - 26); hood.rotation.x = Math.PI / 2; hood.rotation.y = Math.PI;
    add(g, tinted(new THREE.TorusGeometry(19, 3.6, 8, 32), TINT.cream), grainy, x, wy, wz2 + 3); add(g, tinted(new THREE.TorusGeometry(25.5, 2.6, 6, 28, Math.PI * 1.1), '#d4675c'), chalky, x, wy + 1, wz2 + 2).rotation.z = -Math.PI * 0.05; add(g, new THREE.CircleGeometry(18, 28), lit, x, wy, wz2 + 1).castShadow = false;
    wooden(g, 3, 36, 3, 0.8, TINT.cream, x, wy, wz2 + 3); wooden(g, 36, 3, 3, 0.8, TINT.cream, x, wy, wz2 + 3);
  },
  window(g, {x, y, w, h, open}) {
    for (const s of [-1, 1]) wooden(g, 7, h + 8, 6, 1.6, TINT.sage, x + s * (w / 2 + 2), y, wz);
    wooden(g, w + 18, 8, 7.5, 1.8, TINT.sage, x, y + h / 2 + 3, wz + 0.8); wooden(g, w + 20, 6.5, 10, 1.8, TINT.sage, x, y - h / 2 - 3, wz + 2);
    let specks = [];
    if (!open) { add(g, new THREE.PlaneGeometry(w, h), evening, x, y, -ROOM_FRONT + 1).castShadow = false; wooden(g, 5, h, 5, 1.2, TINT.sage, x, y, wz); wooden(g, w, 5, 5, 1.2, TINT.sage, x, y, wz); }
    else {                                                               // both halves swung outwards
      add(g, new THREE.PlaneGeometry(w, h), dusk, x, y, -ROOM_FRONT - 1).castShadow = false;      // darker than the wall, so the opening is easy to see
      for (const s of [-1, 1]) {
        const half = new THREE.Group(), q = w / 2; half.position.set(x + s * q, y, -ROOM_FRONT - 2); half.rotation.y = s * 1.9; g.add(half);
        for (const p of [2, q - 3]) wooden(half, 4, h, 4, 1, TINT.sage, -s * p, 0, 0); for (const p of [-h / 2 + 2, 0, h / 2 - 2]) wooden(half, q - 1, 4, 4, 1, TINT.sage, -s * (q / 2 - 0.5), p, 0);
        add(half, new THREE.PlaneGeometry(q - 4, h - 4), glass, -s * (q / 2 - 0.5), 0, 0).castShadow = false;
      }
      specks = Array.from({length: 12}, (_, i) => {                        // specks carried out by the draft show where it pulls
        const m = new THREE.Mesh(new THREE.SphereGeometry(1.5, 8, 6), new THREE.MeshBasicMaterial({color: '#fff3d0', transparent: true, depthWrite: false}));
        m.userData = {x: Math.sin(i * 2.4) * 70, y: Math.cos(i * 2.4) * 62, at: i / 12}; g.add(m); return m;
      });
    }
    add(g, tinted(new THREE.CylinderGeometry(2.2, 2.2, w + 46, 10), TINT.dark), grainy, x, y + h / 2 + 13, wz + 5).rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) add(g, tinted(new THREE.SphereGeometry(4, 12, 8), TINT.dark), grainy, x + s * (w / 2 + 25), y + h / 2 + 13, wz + 5);
    const curtains = [-1, 1].map(side => { const m = add(g, new THREE.PlaneGeometry(1, 1, COLS, ROWS), cloth); m.frustumCulled = false; return {side, m}; });
    return {x, y, w, h, open, curtains, specks};
  },
  picture(g, [x, y, w, h, c]) {
    for (const s of [-1, 1]) { wooden(g, 5, h, 5, 1.2, TINT.honey, x + s * (w / 2 - 2.5), y, wz); wooden(g, w - 8, 5, 4.6, 1.2, TINT.honey, x, y + s * (h / 2 - 2.5), wz); }
    const cell = Math.max(0, COATS.indexOf(c)), geo = new THREE.PlaneGeometry(w - 8, h - 8), uv = geo.attributes.uv, big = Math.max(w, h) - 8, fx = (w - 8) / big, fy = (h - 8) / big;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (cell % 2 + 0.5 + (uv.getX(i) - 0.5) * fx * 0.98) / 2, 1 - ((cell >> 1) + 0.5 - (uv.getY(i) - 0.5) * fy * 0.98) / 2);
    add(g, geo, portraits, x, y, wz + 0.6).castShadow = false;
  },
  lamp(g, {x, y}) { const m = loadModel('lamp', 'lamp'); m.position.set(x, y, LAMP_Z); g.add(m); },
  // cloth flags on a cord
  bunting(g, {x, y}) {
    const hangs = t => y - 22 - Math.sin(t * Math.PI) * 14, path = new THREE.CatmullRomCurve3(Array.from({length: 9}, (_, i) => new THREE.Vector3(x - 14 + 166 * i / 8, hangs(i / 8), wz + 1)));
    add(g, tinted(new THREE.TubeGeometry(path, 24, 0.9, 5), '#b98a5c'), chalky);
    for (let i = 0; i < 7; i++) {
      const t = (14 + i * 23) / 166, slant = -Math.cos(t * Math.PI) * 0.22, color = ['#e2766a', '#93b98f', '#8f76b5', '#f5e2bd', '#f0bf55'][i % 5];
      const flag = new THREE.CylinderGeometry(9.5, 9.5, 1.6, 3); flag.rotateX(Math.PI / 2); flag.scale(1, 1.25, 1); add(g, tinted(flag, color), chalky, x + i * 23, hangs(t) - 6.5, wz + 1).rotation.z = slant;
      const hem = block(17, 2.6, 2.4, 0.7, color); add(g, hem, chalky, x + i * 23, hangs(t) - 0.5, wz + 1).rotation.z = slant;
    }
  },
  // an oval rug with a scalloped edge
  rug(g, {x, y}) {
    const N = 96, shape = new THREE.Shape(); for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, k = 0.955 + 0.045 * Math.sqrt(Math.abs(Math.sin(a * 12))); shape[i ? 'lineTo' : 'moveTo'](70 * k * Math.cos(a), 38 * k * Math.sin(a)); }
    const geo = new THREE.ShapeGeometry(shape), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 140 + 0.5, uv.getY(i) / 76 + 0.5);
    const m = add(g, geo, rugCloth, x, y + 1.3, 8); m.rotation.x = -Math.PI / 2; m.castShadow = false;
  },
  plant(g, {x, y}) { const m = loadModel('plant'); m.position.set(x, y, PLANT_Z); g.add(m); },
  shelf(g, [x, y, w]) {
    wooden(g, w, 13, DEPTH - 4, 2.6, TINT.honey, x, y + 1.5, -2); wooden(g, w - 10, 4, DEPTH - 14, 1.2, TINT.dark, x, y - 6, -5);
    for (const s of [-1, 1]) { const bx = x + s * (w / 2 - 16); wooden(g, 7, 20, 5, 1.5, TINT.dark, bx, y - 17, -ROOM_FRONT + 4); wooden(g, 6, 5, 24, 1.5, TINT.dark, bx, y - 10, -ROOM_FRONT + 14); const brace = wooden(g, 5, 4.5, 22, 1.3, TINT.dark, bx, y - 16, -ROOM_FRONT + 11); brace.rotation.x = -0.75; }
  },
  // the cushion bed is fixed to the ceiling, or to the wall or floor that `side` names. It is modelled standing up, so it is turned over here.
  bed(g, {x, y, side}) { const m = loadModel('bed'); m.position.set(x, y, 0); m.rotation.z = Math.PI + BED_TURN[side || 'top']; g.add(m); }
});
const lit = new THREE.MeshBasicMaterial({color: '#ffe3a0'});
const dusk = new THREE.MeshBasicMaterial({color: '#3d2f70', transparent: true, opacity: 0.62, depthWrite: false});
cloth.color.set('#a9cbb2');
