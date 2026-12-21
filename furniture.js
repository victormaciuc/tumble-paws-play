/* Tumble Paws: the furniture and toys that tumble, and the dangers. The models load through parts.js. */
const armchair = () => loadModel('armchair');
const bookcase = () => loadModel('bookcase', 'wood');
const yarn = () => loadModel('yarn');

/* ---------- dangers: these take the place of the simple ones in house.js ---------- */
// Middle at 0, y up, face to the viewer. The game moves what is in userData.parts (movePatrols() in game.js).
// The blue spider with a hat: 45 wide, from 13 below its middle to 19 above. Its legs are two sets of four that step in turn.
spider = () => loadModel('spider', 'danger', (g, m) => {
  m.scale.multiplyScalar(1.25); const {spider_legs1: a, spider_legs2: b, spider_thread: thread} = g.userData.pieces;
  a.userData = {i: 0, s: 0}; b.userData = {i: Math.PI / 1.7, s: 0}; thread.visible = false; g.userData.parts = {legs: [a, b]};
});
// The red robot vacuum: 56 across, its underside 10 below its middle, its eyes 14 above. One brush is turned by the game, the other follows the opposite way.
robotVacuum = () => loadModel('vacuum', 'danger', (g, m) => {
  m.position.y = 0.9; const {vacuum_brush1: a, vacuum_brush2: b} = g.userData.pieces, turned = a.rotation._onChangeCallback;
  a.rotation._onChange(() => { turned(); b.rotation.y = -a.rotation.y; }); g.userData.parts = {brush: a};
  g.userData.pieces.vacuum_mouth.visible = g.userData.pieces.vacuum_tail.visible = false;
});
// A vacuum that has swallowed the kitten: its mouth stands open and the tail hangs out of it and wags. vacuum: from robotVacuum(), or null when nobody is swallowed.
let fullVacuum = null;
function showSwallowed(vacuum, time) {
  const open = (v, on) => { const {vacuum_mouth: mouth, vacuum_tail: tail} = v.userData.pieces || {}; if (tail) { mouth.visible = tail.visible = on; tail.rotation.set(0.07 * Math.sin(time * 5), 0.1 * Math.sin(time * 6.5), 0.1 * Math.sin(time * 8)); } };
  if (fullVacuum && fullVacuum !== vacuum) open(fullVacuum, false);
  fullVacuum = vacuum; if (vacuum) open(vacuum, true);
}
// The round cactus in its pot: 32 wide, from 29 below its middle to 22 above. It tumbles like furniture.
pottedCactus = () => loadModel('cactus', 'danger', (g, m) => { m.position.y = -2.5; });

// The surprise box: a toy mouse on a spring jumps out, waits and goes back in. 30 x 25 x 30, its middle at 0, standing on -12.5.
// Out, the head (radius 13) is 48 above the middle; with the hat it reaches 74. popBox() moves it.
surpriseBox = () => loadModel('surprise', 'danger', (g, m) => { const p = g.userData.pieces; g.userData.parts = {lid: p.surprise_lid, spring: p.surprise_spring, mouse: p.surprise_mouse, all: m}; popBox(g, 0); });
// k: 0 shut, 1 all the way out; from 0 down to -0.1 it shakes as a warning (or give shake 0 to 1 by itself). time in seconds, for the wobble.
function popBox(g, k, shake = 0, time = performance.now() / 1000) {
  const p = g.userData.parts; if (!p) return;                     // still loading
  if (k < 0) { shake = Math.min(1, -k * 10); k = 0; }
  const out = k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);     // a little past the top, then back
  p.lid.rotation.x = -1.9 * Math.min(1, k * 2.5);
  p.mouse.scale.setScalar(0.42 + 0.58 * Math.min(1, out)); p.mouse.position.set(0, 0.1 + 4.7 * out, 0);
  p.mouse.rotation.z = 0.14 * Math.sin(time * 6) * Math.min(1, out);
  p.spring.visible = out > 0.02; p.spring.scale.y = Math.max(0.02, p.mouse.position.y - 1.05 * p.mouse.scale.y - 1.2);
  p.all.rotation.z = 0.07 * shake * Math.sin(time * 38); p.all.position.y = 0.6 * shake * Math.abs(Math.sin(time * 19));
}

/* ---------- keys and locked doors: these take the place of the stand-ins in house.js ---------- */
// The gold paw key: 20 x 40 x 6, middle at 0, paw at the top, teeth to the right.
doorKey = () => loadModel('doorkey', 'danger');
// The wooden door with the heart lock: 12 thick (x), 120 high (y), 150 deep (z), middle at 0; the lock (30 x 25) sits at z 83 in front of the wall.
lockedDoor = () => loadModel('lockeddoor', 'wood', (g, m) => { const p = g.userData.pieces; g.userData.parts = {upper: p.door_upper, lower: p.door_lower, lock: p.door_lock}; openDoor(g, g.userData.open || 0); });
// k: 0 shut, 1 wide open. The two halves fold into the top and bottom of the doorway, the lock springs open and drops.
openDoor = (g, k) => {
  g.userData.open = k; const p = g.userData.parts; if (!p) return;      // still loading
  const e = k * k * (3 - 2 * k); p.upper.scale.y = p.lower.scale.y = Math.max(0.02, 1 - e);
  p.lock.position.y = -60 * Math.max(0, k - 0.25) ** 2 / 10; p.lock.rotation.z = 1.6 * k; p.lock.scale.setScalar(Math.max(0.001, 1 - Math.max(0, k - 0.45) * 1.8)); p.lock.visible = k < 0.99;
};
doorKey(); lockedDoor();

/* ---------- statues: the eight gold pets to collect; these take the place of the stand-in in house.js ---------- */
// 34 x 44 x 34, middle at 0, standing on a round cream and coral foot. kind 1 to 8, in this order:
const STATUE_ANIMALS = ['Puppy', 'Parrot', 'Goldfish', 'Bunny', 'Hamster', 'Turtle', 'Guinea pig', 'Canary'];
let statueShine;                                  // what the soft gold mirrors: the same painted room as the kitten's bell
statue = kind => loadModel('statues', 'cloth', (g, m) => {
  for (const [name, o] of Object.entries(g.userData.pieces)) {
    if (name !== 'statue_' + kind && name !== 'statue_foot') { o.parent.remove(o); continue; }
    if (name === 'statue_foot') continue;
    if (!statueShine && typeof shinyRoom === 'function') statueShine = shinyRoom();
    const old = o.material, gold = o.material = old.clone(); gold.onBeforeCompile = old.onBeforeCompile; gold.customProgramCacheKey = old.customProgramCacheKey;
    gold.metalness = 0.45; gold.roughness = 0.42; gold.envMap = statueShine || null; gold.envMapIntensity = 0.8; gold.color.setRGB(1.12, 1.02, 0.9);
  }
});
loadModel('statues');

/* ---------- toys: these take the place of the simple ones in house.js ---------- */
toyBall = () => loadModel('toyball');                                    // cloth ball, 30 across
toyBlock = () => loadModel('toyblock', 'wood', (g, m) => { m.scale.multiplyScalar(0.96); });      // painted block, 26 wide with its coloured sides
toyBall(); toyBlock();                                                   // ready before the first level that uses them

const catModel = new THREE.Group(), models = [catModel, armchair(), bookcase(), yarn()];   // the cat itself loads in menu.js
models.forEach(m => house.add(m));
