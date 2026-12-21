/* Tumble Paws: the rules. Sizes, levels, physics, winning and losing. */
const RAPIER_URL = 'https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.14.0/rapier.es.js';
const S = 360;                       // inner size of a normal room
const DEPTH = 150;                   // how deep the rooms are, front to back
const DT = 1000 / 120;               // small physics steps keep the rolling smooth
const U = 0.01;                      // drawing units to physics metres
const GRAVITY = 10;
const FRICTION = 3;                  // how fast a flick dies down (higher = stops sooner)
const HINTS = {swipe: 'Swipe left or right to turn', tilt: 'Turn your whole phone'};
const INNER = 16, LAMP_Z = -38, PLANT_Z = -DEPTH / 2 + 22;      // thickness of the walls between rooms; how deep lamps and plants stand
const DRAFT = 50;                    // how strongly the open window pulls at a kitten near it
const WINDOW_MIDDLE = 0.75;          // the middle of an open window, as a part of its half size: a kitten whose middle gets in here is caught and goes out, however fast it was. Near the edge the pull is gentle and a kitten can slip by
const WINDOW_SUCK = 80;              // how hard a caught kitten is pulled out (metres per second, each second)
let sucked = null;                   // the open window that has caught the kitten
const msg = document.getElementById('msg'), game = document.getElementById('game');
let R, world, cat, movers = [], restTime, won, elapsed;
let prevAngle = 0, prevLean = 0;      // how the house stood one step ago: it is drawn between that and now, like everything inside it (the physics itself does not use them)
let mode = 'swipe', angle = 0, target = 0, spin = 0, lean = 0, turnRate = 0, tiltSeen = false;
let finger = null;                   // {id, x, trail} while a finger is down
let screenNow = 'loading', paused = false, gameCat = null, act = null, lastFrame = 0;
// screens: loading, menu, levels, play, retry. lost: seconds since the kitten went out of the window, lostAt.
// intro: the message is shown and the clock waits for the first touch. begun: seconds since that.
// why: how the level was lost: window, spider, vacuum, cactus or late. landed: when the kitten came to lie in its bed.
let swallower = -1, patrols = [], patrolAge = 0, why = null, landed = 0;
// keysTaken: which keys of this level the kitten has touched. locks: its locked doors. statueHere: a statue waits in this level; statueTaken: the kitten has it.
let poppers = [];                    // surprise boxes: {d, box, head, spring}, see `popOut()`
let keysTaken = [], locks = [], statueHere = false, statueTaken = false;
let level = 0, lost = 0, lostAt = null, winAge = 0, stars = 0, intro = false, begun = 99;

/* ---------- physics (real 3D, same x/y/z as the drawing) ---------- */
const turn = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
function at(shape, x, y, z, rx = 0, ry = 0, rz = 0) {
  return shape.setTranslation(x * U, y * U, z * U).setRotation(turn(rx, ry, rz));
}
function boxy(w, h, d, x, y, z, rz = 0, r = 2) {
  r = Math.min(r, w / 4, h / 4, d / 4);
  return at(R.ColliderDesc.roundCuboid((w / 2 - r) * U, (h / 2 - r) * U, (d / 2 - r) * U, r * U), x, y, z, 0, 0, rz);
}
const orb = (r, x, y, z) => at(R.ColliderDesc.ball(r * U), x, y, z);
const can = (r, h, x, y, z) => at(R.ColliderDesc.cylinder(h / 2 * U, r * U), x, y, z);

/* ---------- the plan of a house, worked out from its rooms and doors (see levels.js) ---------- */
// A bed can be fixed to the ceiling (top), the floor (bottom) or a side wall. Its own drawing always hangs from a ceiling and is turned by this much.
const BED_TURN = {top: 0, left: Math.PI / 2, bottom: Math.PI, right: -Math.PI / 2}, bedTurn = L => BED_TURN[L.bed.side || 'top'];
// a place seen from the bed: right, up (towards its wall), and back again
const fromBed = (L, x, y) => { const t = bedTurn(L), c = Math.cos(t), s = Math.sin(t); return [L.bed.x + x * c - y * s, L.bed.y + x * s + y * c]; };
const toBedPlace = (L, x, y) => { const t = bedTurn(L), c = Math.cos(t), s = Math.sin(t), a = x - L.bed.x, b = y - L.bed.y; return [a * c + b * s, -a * s + b * c]; };
const inRoom = (r, x, y, more = 0) => Math.abs(x - r.x) < r.w / 2 + more && Math.abs(y - r.y) < r.h / 2 + more;
const roomOf = (L, x, y) => L.rooms.findIndex(r => inRoom(r, x, y));
// outer: walls of the shell; inner: walls between rooms, with the doorways left out; roofs: where the house ends at the top
function floorPlan(L) {
  const outer = [], inner = [], roofs = [], cut = (list, a, b) => list.flatMap(([p, q]) => q <= a || p >= b ? [[p, q]] : [[p, a], [b, q]].filter(([m, n]) => n - m > 0.5));
  L.rooms.forEach((r, room) => {
    const [x0, x1, y0, y1] = [r.x - r.w / 2, r.x + r.w / 2, r.y - r.h / 2, r.y + r.h / 2], open = (x, y) => roomOf(L, x, y) < 0;
    for (const [side, at, a, b] of [['bottom', y0, x0, x1], ['top', y1, x0, x1], ['left', x0, y0, y1], ['right', x1, y0, y1]]) {
      const flat = side === 'bottom' || side === 'top', out = side === 'bottom' || side === 'left' ? -1 : 1, spot = (p, off) => flat ? [p, at + off] : [at + off, p];
      let free = [[a, b]];
      for (const o of L.rooms) {                                          // where another room touches this side
        if (o === r || Math.abs((flat ? o.y - out * o.h / 2 : o.x - out * o.w / 2) - at) > 1) continue;
        const [m, half] = flat ? [o.x, o.w / 2] : [o.y, o.h / 2], p = Math.max(a, m - half), q = Math.min(b, m + half); if (q - p < 1) continue;
        free = cut(free, p, q); if (out < 0) continue;                        // each shared wall once
        let pieces = [[p, q]]; const doors = (L.doors || []).filter(d => Math.abs((flat ? d.y : d.x) - at) < 1);
        for (const d of doors) { const c = flat ? d.x : d.y; pieces = cut(pieces, c - d.size / 2, c + d.size / 2); }
        for (const [m, n] of pieces) inner.push({flat, at, a: m, b: n, doorA: m > p + 1, doorB: n < q - 1});
      }
      for (const [p, q] of free) {
        // a corner is filled only where no other room begins behind it
        outer.push({room, side, at, a: p, b: q, endA: p === a && open(...spot(p - 5, out * 5)) && open(...spot(p - 5, -out * 5)), endB: q === b && open(...spot(q + 5, out * 5)) && open(...spot(q + 5, -out * 5))});
        if (side === 'top') { const last = roofs.find(t => t.y === at && Math.abs(t.x + t.w / 2 - p) < 1); const [openA, openB] = [open(p - 5, at + 5), open(q + 5, at + 5)]; if (last) { last.x += (q - p) / 2; last.w += q - p; last.openB = openB; } else roofs.push({x: (p + q) / 2, y: at, w: q - p, openA, openB}); }
      }
    }
  });
  // for drawing: pieces that carry on in a straight line become one
  const shells = []; for (const o of [...outer].sort((m, n) => m.a - n.a)) { const last = shells.find(t => t.side === o.side && t.at === o.at && Math.abs(t.b - o.a) < 1); if (last) { last.b = o.b; last.endB = o.endB; } else shells.push({...o}); }
  return {outer, shells, inner, roofs};
}
// Everything that is part of the house. Sizes match what is drawn in house.js.
function solidHouse(L) {
  const many = L.rooms.length > 1, T = many ? 60 : 100, back = -DEPTH / 2, behind = -(DEPTH / 2 + 50), list = [], plan = floorPlan(L);      // thick walls so nothing slips through
  for (const {side, at, a, b, endA, endB} of plan.outer) {
    const s = side === 'left' || side === 'bottom' ? -1 : 1, from = a - (endA ? T : 0), to = b + (endB ? T : 0), mid = (from + to) / 2, long = to - from;
    list.push(side === 'bottom' || side === 'top' ? boxy(long, T, DEPTH + 200, mid, at + s * T / 2, 0) : boxy(T, long, DEPTH + 200, at + s * T / 2, mid, 0));
  }
  for (const {flat, at, a, b} of plan.inner) list.push(flat ? boxy(b - a, INNER, DEPTH + 60, (a + b) / 2, at, 0, 0, 4) : boxy(INNER, b - a, DEPTH + 60, at, (a + b) / 2, 0, 0, 4));
  // an invisible pane of glass in front, and the back wall: both slippery so nothing sticks to them
  const slick = c => c.setFriction(0).setFrictionCombineRule(R.CoefficientCombineRule.Min), box = L.rooms.map(r => [r.x - r.w / 2, r.x + r.w / 2, r.y - r.h / 2, r.y + r.h / 2]).reduce((m, n) => [Math.min(m[0], n[0]), Math.max(m[1], n[1]), Math.min(m[2], n[2]), Math.max(m[3], n[3])]);
  list.push(slick(boxy(box[1] - box[0] + 200, box[3] - box[2] + 200, 100, (box[0] + box[1]) / 2, (box[2] + box[3]) / 2, -behind)));
  L.rooms.forEach(r => {
    const more = many ? 10 : 100, holes = (L.windows || []).filter(w => w.open && inRoom(r, w.x, w.y));
    // the wall is cut into pieces around each opening
    const around = (x0, x1, y0, y1, left) => {
      const i = left.findIndex(o => o.x > x0 && o.x < x1 && o.y > y0 && o.y < y1); if (i < 0) { list.push(slick(boxy(x1 - x0, y1 - y0, 100, (x0 + x1) / 2, (y0 + y1) / 2, behind))); return; }
      const o = left[i], rest = left.filter((_, k) => k !== i), [l, rr, low, high] = [o.x - o.w / 2, o.x + o.w / 2, o.y - o.h / 2, o.y + o.h / 2];
      around(x0, x1, high, y1, rest); around(x0, x1, y0, low, rest); around(x0, l, low, high, rest); around(rr, x1, low, high, rest);
    };
    around(r.x - r.w / 2 - more, r.x + r.w / 2 + more, r.y - r.h / 2 - more, r.y + r.h / 2 + more, holes);
  });
  for (const {x, y, w, h, open} of L.windows || []) {
    if (!open) { list.push(boxy(w + 10, h + 10, 6, x, y, back + 3)); continue; }
    list.push(slick(boxy(w, h, 20, x, y, back - 10)).setCollisionGroups(0x0002FFFE));      // only the kitten fits through: everything else meets this pane
    for (const s of [-1, 1]) list.push(boxy(6, h + 8, 6, x + s * (w / 2 + 2), y, back + 3)); for (const s of [-1, 1]) list.push(boxy(w + 10, 6, 6, x, y + s * (h / 2 + 2), back + 3));
  }
  for (const [x, y, w] of L.shelves || []) {
    list.push(boxy(w, 16, DEPTH, x, y, 0));
    for (const s of [-1, 1]) list.push(boxy(8, 24, 12, x + s * (w / 2 - 16), y - 16, back + 8));
  }
  // cat basket
  const half = BED_WIDE / 2 - 6, tilt = bedTurn(L), part = (w, h, d, x, y, z, r) => boxy(w, h, d, ...fromBed(L, x, y), z, tilt, r);
  list.push(part(BED_WIDE, 12, DEPTH - 10, 0, -6, 0), part(BED_WIDE - 22, 9, DEPTH - 18, 0, -15, 0), part(36, 14, 26, -10, -20, -42, 6));
  for (const s of [-1, 1]) list.push(part(12, 30, DEPTH - 10, s * half, -15, 0, 3), orb(7, ...fromBed(L, s * half, -30), 62));
  // lamps: cord, shade and bulb
  for (const {x, y} of L.lamps || []) list.push(can(1.5, 42, x, y - 21, LAMP_Z), at(R.ColliderDesc.cone(19 * U, 26 * U), x, y - 45, LAMP_Z), orb(9, x, y - 64, LAMP_Z));
  // potted plants
  for (const {x, y} of L.plants || []) list.push(can(15, 28, x, y + 14, PLANT_Z), orb(16, x, y + 40, PLANT_Z), orb(15, x, y + 58, PLANT_Z));
  // pictures (the curtains are soft cloth)
  for (const [x, y, w, h] of L.pictures || []) list.push(boxy(w, h, 7, x, y, back + 3.5));
  return list;
}

// Everything that tumbles. arm: which side catches the air when it falls (metres from its middle). size: roughly its radius in metres.
const KINDS = {
  cat: {arm: [0.03, 0.06, -0.08], size: 0.24, friction: 0.1, bounce: 0.12, drag: 0.45, shapes: () => catShapes()},
  armchair: {make: () => armchair(), arm: [0.02, 0.1, -0.09], size: 0.33, friction: 0.35, bounce: 0.08, drag: 0.3, shapes: () => [
    boxy(62, 30, 44, 0, -10.5, -2, 0, 4), boxy(54, 32, 14, 0, 8, -20, 0, 5), boxy(40, 12, 36, 0, 7, 4, 0, 4),
    boxy(14, 30, 46, -27, 0, -1, 0, 5), boxy(14, 30, 46, 27, 0, -1, 0, 5), boxy(20, 18, 9, -8, 17, -4, 0.2, 3).setDensity(0.3)]},
  bookcase: {make: () => bookcase(), arm: [0.03, 0.15, 0.03], size: 0.35, friction: 0.35, bounce: 0.08, drag: 0.3, shapes: () => [boxy(34, 70, 34, 0, 0, -4)]},
  ball: {make: () => toyBall(), arm: [0, 0, 0], size: 0.15, friction: 0.3, bounce: 0.75, drag: 0.25, shapes: () => [orb(15, 0, 0, 0).setDensity(0.25)]},
  block: {make: () => toyBlock(), arm: [0.01, 0.02, 0.01], size: 0.16, friction: 0.35, bounce: 0.15, drag: 0.3, shapes: () => [boxy(26, 26, 26, 0, 0, 0, 0, 3).setDensity(0.5)]},
  // danger: touching it loses the level. stays: fixed to the floor where the level puts it, however the house turns
  cactus: {danger: true, stays: true, make: () => pottedCactus(), arm: [0.02, 0.08, 0.02], size: 0.26, friction: 0.35, bounce: 0.1, drag: 0.3, shapes: () => [can(13, 22, 0, -18, 0), orb(12, 0, 1, 0).setDensity(0.5), orb(11, 0, 14, 0).setDensity(0.5)]},
  yarn: {make: () => yarn(), arm: [0, 0, 0], size: 0.16, friction: 0.3, bounce: 0.6, drag: 0.3, shapes: () => [orb(16, 0, 0, 0).setDensity(0.4)]}
};

// Dangers that go from one place to another and back. The turning house does not move them, and nothing can stop them.
// off: how far the middle is from the place given in the level (the vacuum's place is on the wall it drives along).
const PATROLS = {
  spider: {make: () => spider(), off: 0, speed: 55, shapes: () => [orb(15, 0, 0, 0)]},
  vacuum: {make: () => robotVacuum(), off: 10, speed: 75, shapes: () => [at(R.ColliderDesc.cylinder(9 * U, 28 * U), 0, 0, 0)]}
};
// Walls between two rooms are INNER thick, around the line the level gives: there a vacuum drives half of that further into the room.
function wallDepth(L, d) {
  if (!d.on) return 0; const flat = d.on === 'top' || d.on === 'bottom', k = flat ? 0 : 1, at = d.from[1 - k], lo = Math.min(d.from[k], d.to[k]), hi = Math.max(d.from[k], d.to[k]);
  return floorPlan(L).inner.some(w => w.flat === flat && Math.abs(w.at - at) < 1 && w.a < hi && w.b > lo) ? INNER / 2 : 0;
}
function patrolPlace(d, t) {
  const [x0, y0] = d.from, [x1, y1] = d.to, long = Math.hypot(x1 - x0, y1 - y0), q = (t * (d.speed || PATROLS[d.kind].speed) / long) % 2, k = q < 1 ? q : 2 - q, turn = BED_TURN[d.on || 'bottom'], off = PATROLS[d.kind].off + (d.deep || 0);
  return {x: x0 + (x1 - x0) * k + Math.sin(turn) * off, y: y0 + (y1 - y0) * k - Math.cos(turn) * off, z: d.z || 0, way: q < 1 ? 1 : -1, turn};
}
// Does the kitten touch something dangerous?
function touchesCat(body) {
  let yes = false;
  for (let i = 0; i < body.numColliders() && !yes; i++) {
    const c = body.collider(i);
    world.contactPairsWith(c, o => { const p = o.parent(); if (!yes && p && p.handle === cat.handle) world.contactPair(c, o, m => { for (let k = 0; k < m.numContacts(); k++) if (m.contactDist(k) < 0.004) yes = true; }); });
  }
  return yes;
}
/* ---------- the surprise box: a toy mouse on a spring jumps out, waits and goes back in ---------- */
// It stands on a floor, wall or ceiling (`on`, as the vacuum) and keeps a fixed rhythm of 4 s; `phase` shifts it. The box is always solid and harmless;
// the mouse's head and spring lose the level, but only while they are out. Chosen by the user on 2026-12-20; rhythm and sizes suggested by the look session.
const POP = {rhythm: 4, shut: 2, shake: 0.5, up: 0.15, down: 0.3, box: [30, 25, 30], head: 13, high: 48, spring: 4};
function popOut(d, t) {                   // how far the mouse is out: 0 inside, 1 all out; below 0 while the box shakes as a warning
  const q = ((t + (d.phase || 0)) % POP.rhythm + POP.rhythm) % POP.rhythm, smooth = k => k * k * (3 - 2 * k), a = POP.shut + POP.shake;
  if (q < POP.shut) return 0; if (q < a) return -0.1 * Math.abs(Math.sin((q - POP.shut) * 31));
  if (q < a + POP.up) return smooth((q - a) / POP.up); const end = POP.rhythm - POP.down; return q < end ? 1 : smooth((POP.rhythm - q) / POP.down);
}
function popperPlace(L, d, k) {           // the middle of the box, which way is up from it, and where the head and the spring's middle are
  const turn = BED_TURN[d.on || 'bottom'], ux = Math.sin(turn), uy = -Math.cos(turn), off = POP.box[1] / 2 + wallDepth(L, d), x = d.from[0] + ux * off, y = d.from[1] + uy * off, head = -10 + (POP.high + 10) * Math.max(0, k);
  return {x, y, z: d.z || 0, turn, head: [x + ux * head, y + uy * head], spring: [x + ux * (head - 24), y + uy * (head - 24)]};
}
function setPoppers(L) {
  poppers = (L.dangers || []).filter(d => d.kind === 'box').map(d => {
    const p = popperPlace(L, d, 0), box = world.createRigidBody(R.RigidBodyDesc.fixed()), [w, h, dd] = POP.box; world.createCollider(boxy(w, h, dd, p.x, p.y, p.z, p.turn, 3).setFriction(0.35), box);
    const head = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0, -10)), spring = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0, -10).setRotation(turn(0, 0, p.turn)));
    world.createCollider(orb(POP.head, 0, 0, 0), head); world.createCollider(at(R.ColliderDesc.cylinder(24 * U, POP.spring * U), 0, 0, 0), spring); return {d, box, head, spring, k: 0};
  });
}
function movePoppers(L) {                 // inside the box, the mouse is put far away, so nothing can touch it there
  for (const p of poppers) { p.k = popOut(p.d, patrolAge); const q = popperPlace(L, p.d, p.k), away = p.k <= 0.02; p.head.setNextKinematicTranslation({x: q.head[0] * U, y: q.head[1] * U, z: away ? -10 : q.z * U}); p.spring.setNextKinematicTranslation({x: q.spring[0] * U, y: q.spring[1] * U, z: away ? -10 : q.z * U}); }
}
/* ---------- keys, locked doors and statues ---------- */
// Any key opens any door. The kitten takes a key or a statue by coming near it, in the same room; they hang still and nothing bumps into them.
// After losing, everything is back in its place. A statue is kept for good only when the kitten reaches the bed with it.
const REACH = {key: 46, statue: 48, door: 44}, LOCKED = 120;              // how near (middle to middle); LOCKED: every locked doorway is this wide
let onTreasure = () => {};                                                 // game.js shows it: ('key', i), ('statue'), ('open', i), ('locked', i: touched without a key)
const keysHeld = () => keysTaken.filter(Boolean).length - locks.filter(k => k.open).length;
const isShut = d => !!d.locked && locks.some(k => k.d === d && !k.open);
const isFlat = (L, d) => L.rooms.some(r => Math.abs(Math.abs(d.y - r.y) - r.h / 2) < 1 && Math.abs(d.x - r.x) < r.w / 2);      // a doorway in a floor, not in a side wall
function setTreasures(L) {
  keysTaken = (L.keys || []).map(() => false); statueTaken = false; statueHere = !!L.statue && !Progress.statue(level);
  locks = (L.doors || []).filter(d => d.locked).map(d => {
    const flat = isFlat(L, d), body = world.createRigidBody(R.RigidBodyDesc.fixed()); world.createCollider(boxy(flat ? d.size + 4 : 12, flat ? 12 : d.size + 4, DEPTH + 40, d.x, d.y, 0).setFriction(0.3), body); return {d, flat, body, open: false};
  });
}
function takeTreasures(L) {
  if (!keysTaken.length && !statueHere) return; const p = cat.translation(), x = p.x / U, y = p.y / U, here = roomOf(L, x, y), near = (a, b, far) => Math.hypot(a - x, b - y) < far && roomOf(L, a, b) === here;
  (L.keys || []).forEach(([a, b], i) => { if (!keysTaken[i] && near(a, b, REACH.key)) { keysTaken[i] = true; onTreasure('key', i); } });
  if (statueHere && !statueTaken && near(L.statue.x, L.statue.y, REACH.statue)) { statueTaken = true; onTreasure('statue', 0); }
  locks.forEach((k, i) => {
    if (k.open) return; const a = Math.abs(x - k.d.x), b = Math.abs(y - k.d.y); if ((k.flat ? b : a) > REACH.door || (k.flat ? a : b) > k.d.size / 2) return;
    if (keysHeld() > 0) { k.open = true; world.removeRigidBody(k.body); onTreasure('open', i); } else onTreasure('locked', i);
  });
}
function lose(reason) {
  if (lost || won) return; why = reason; lost = 0.001; spin = 0; target = angle; finger = null; Sound.cat(reason === 'late' ? 'sad' : 'worry', 1);
}

function reset() {
  angle = target = spin = lean = turnRate = prevAngle = prevLean = 0; restTime = 0; elapsed = 0; won = false; finger = null; lost = winAge = 0; lostAt = null; sucked = null; why = null; landed = 0; patrolAge = 0; intro = false; begun = 99;
  delete document.body.dataset.done; delete document.body.dataset.intro;
  if (!R) return;                        // physics library still loading
  const L = LEVELS[level]; msg.textContent = 'Level ' + numberIn(level) + (timed() ? '' : ': ' + (L.hint || HINTS[mode])); buildHouse();
  if (world) world.free();
  world = new R.World({x: 0, y: -GRAVITY, z: 0});
  world.timestep = DT / 1000;
  const shell = world.createRigidBody(R.RigidBodyDesc.fixed());
  solidHouse(L).forEach(c => world.createCollider(c, shell));
  for (const k in spare) for (const m of spare[k]) if (m) m.visible = false;
  const used = {};
  movers = [['cat', ...L.start], ...L.things].map(([name, ...from]) => {
    const t = KINDS[name], model = modelFor(name, used[name] = (used[name] ?? -1) + 1); model.visible = true;
    const body = world.createRigidBody((t.stays ? R.RigidBodyDesc.fixed() : R.RigidBodyDesc.dynamic()).setTranslation(...from.map(v => v * U))
      .setLinearDamping(t.drag).setAngularDamping(0.5).setCanSleep(false).setCcdEnabled(true));
    t.shapes().forEach(c => world.createCollider(c.setFriction(t.friction).setRestitution(t.bounce).setCollisionGroups(name === 'cat' ? 0x0001FFFF : 0xFFFFFFFF), body));
    return {name, model, body, arm: t.arm, size: t.size, air: 0, off: null, pos: new THREE.Vector3(), rot: new THREE.Quaternion(),
      bump: power => Sound.bump(name, power, (body.translation().x - focus.x * U) * 0.35)};
  });
  patrols = (L.dangers || []).filter(d => d.kind !== 'box').map((d, i) => {
    d.deep = wallDepth(L, d);
    const p = patrolPlace(d, 0), body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x * U, p.y * U, p.z * U).setRotation(turn(0, 0, p.turn)));
    PATROLS[d.kind].shapes().forEach(c => world.createCollider(c.setFriction(0.1), body)); return {d, body, model: patrolModel(d.kind, i)};
  });
  setTreasures(L); setPoppers(L);
  cat = movers[0].body; act = newAct(); movers[0].bump = feelHit(act); Sound.purr(false);
  movers.forEach(remember); startRooms();
}
function remember(m) { m.pos.copy(m.body.translation()); m.rot.copy(m.body.rotation()); }

// Instead of moving the walls, turn gravity the opposite way to the drawing.
function step(dt) {
  if (!world) return;
  const s = dt / 1000, was = angle; prevAngle = angle; prevLean = lean;
  if (mode === 'swipe' && !finger) {      // the flick carries on and slows down
    target += spin * s;
    spin *= Math.exp(-FRICTION * s);
  }
  if (intro && (Math.abs(target - angle) > 0.002 || spin)) begin();
  angle += (target - angle) * Math.min(1, s * (won ? 2.5 : 14));
  // the house nods a little towards or away from you as it turns, so things also roll front to back
  const nod = mode === 'swipe' ? Math.max(-0.16, Math.min(0.16, (angle - was) / s * 0.045)) : 0;
  lean += (nod - lean) * Math.min(1, s * 5);
  const flat = GRAVITY * Math.cos(lean);
  world.gravity = {x: flat * Math.sin(angle), y: -flat * Math.cos(angle), z: GRAVITY * Math.sin(lean)};
  movers.forEach(remember);
  const L = LEVELS[level];
  for (const o of L.windows || []) if (o.open && !won && !lost) {                   // the draft pulls a kitten that comes near an open window
    const p = cat.translation(), v = cat.linvel(), dx = (p.x / U - o.x) / (o.w / 2), dy = (p.y / U - o.y) / (o.h / 2), off = Math.max(Math.abs(dx), Math.abs(dy));      // 0 in the middle of the window, 1 at its edge
    if (sucked !== o && off > 1.45) continue;
    if (sucked !== o && off < WINDOW_MIDDLE) sucked = o;                           // the middle of the window: there is no way back
    if (sucked === o) {                                                             // pulled out through the middle: towards the back, and to the window's centre so it fits
      const k = Math.min(1, 10 * s);
      cat.setLinvel({x: v.x + (-dx * o.w / 2 * U * 12 - v.x) * k, y: v.y + (-dy * o.h / 2 * U * 12 - v.y) * k, z: Math.min(v.z, 0) - WINDOW_SUCK * s}, true);
    } else if (off < 1.095) cat.setLinvel({x: v.x, y: v.y, z: v.z - DRAFT * Math.max(0, Math.min(1, (70 - p.z / U) / 90)) * s}, true);      // near the edge: only the gentle pull
    if (p.z / U < -DEPTH / 2 - 14) { lostAt = o; flyOut(); }
  }
  if (!intro) patrolAge += s;
  for (const p of patrols) { const q = patrolPlace(p.d, patrolAge); p.body.setNextKinematicTranslation({x: q.x * U, y: q.y * U, z: q.z * U}); }
  movePoppers(L);
  stepAndFeel(world, movers, s);
  if (!won && !lost && !intro) {
    for (const p of patrols) if (!lost && touchesCat(p.body)) { swallower = p.body.handle; lose(p.d.kind); }
    for (const m of movers) if (KINDS[m.name].danger && touchesCat(m.body)) lose(m.name);
    for (const p of poppers) if (!lost && p.k > 0.02 && (touchesCat(p.head) || touchesCat(p.spring))) lose('box');
  }
  if (!won && !lost && !intro) takeTreasures(L);
  const rate = (angle - was) / s, swing = rate - turnRate; turnRate = rate;
  for (const m of movers) if (!KINDS[m.name].stays) airTumble(world, m, s, swing);
  if (lost) { lost += s; if (lost > 1.5 && screenNow === 'play') showScreen('retry'); }
  if (won || lost) return;
  begun += s; if (intro) return;
  elapsed += s;
  const p = cat.translation(), v = cat.linvel();
  const [bx, by] = toBedPlace(L, p.x / U, p.y / U), inBed = Math.abs(bx) < 30 && by > -54 && by < 0;
  const level0 = Math.PI + bedTurn(L), bedIsDown = Math.cos(angle - level0) > 0.6;      // level0: the turn at which the bed stands upright
  if (!(inBed && bedIsDown)) landed = 0; else if (!landed) landed = elapsed;                  // the clock counts until the landing, not until it lies still
  restTime = inBed && bedIsDown && Math.hypot(v.x, v.y, v.z) < 0.3 ? restTime + dt : 0;
  if (restTime > 600) {
    if (timed() && landed > L.times[2]) { lose('late'); return; }
    won = true; winAge = 0; spin = 0; finger = null;
    if (mode === 'swipe') target = level0 + 2 * Math.PI * Math.round((angle - level0) / (2 * Math.PI));      // the house turns on gently until the bed is level
    elapsed = landed; stars = landed <= L.times[0] ? 3 : landed <= L.times[1] ? 2 : 1; Progress.win(level, stars); if (statueTaken) Progress.keepStatue(level);
    Sound.ui('win'); Sound.cat('happy', 1);
  }
}
// Out of the window: the kitten sails off into the evening, then the try again screen follows.
function flyOut() {
  lost = 0.001; why = 'window'; spin = 0; target = angle; finger = null;
  for (let i = 0; i < cat.numColliders(); i++) cat.collider(i).setCollisionGroups(0);
  const up = {x: -Math.sin(angle), y: Math.cos(angle)};
  cat.setGravityScale(0.3, true); cat.setLinvel({x: up.x * 1.7, y: up.y * 1.7, z: -4.5}, true); cat.setAngvel({x: 5, y: 2, z: 3}, true);
  Sound.cat('fall', 1);
}
// The first three levels are a calm tutorial: no countdown, and never too late.
const timed = () => level > 2;
// The first touch: the message goes, the clock starts, the bed glows a little longer.
function begin() { if (!intro) return; intro = false; begun = 0; delete document.body.dataset.intro; }
