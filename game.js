/* Tumble Paws: camera, rooms lighting up, drawing each frame, swiping, tilting and the main loop. */
// The drawn furniture is kept and used again. The first of each kind was made by furniture.js, in this order:
const spare = {armchair: [models[1]], bookcase: [models[2]], yarn: [models[3]]};
function modelFor(kind, n) { if (kind === 'cat') return catModel; const list = spare[kind] ||= []; if (!list[n]) { list[n] = KINDS[kind].make(); house.add(list[n]); } return list[n]; }

/* ---------- what the camera looks at ---------- */
// The house turns around `focus` (in house units). In one room that is simply its middle; in a big house it trails after the kitten.
const focus = new THREE.Vector2(), focusGoal = new THREE.Vector2(); let introAge = 0, atLamp = null, found = 99;      // found: seconds since the bed's room was discovered, 0 before that
function keepInside(v) {                  // never look far past the edge of the house
  const L = LEVELS[level], box = L.rooms.map(r => [r.x - r.w / 2, r.x + r.w / 2, r.y - r.h / 2, r.y + r.h / 2]).reduce((m, n) => [Math.min(m[0], n[0]), Math.max(m[1], n[1]), Math.min(m[2], n[2]), Math.max(m[3], n[3])]);
  const hold = (x, a, b, edge) => b - a < edge * 2 ? (a + b) / 2 : Math.max(a + edge, Math.min(b - edge, x));
  const near = Math.min(1, zoomOut(innerWidth, innerHeight));      // a closer camera may come closer to the walls
  return v.set(hold(v.x, box[0], box[1], 170 * near), hold(v.y, box[2], box[3], 165 * near));
}
function follow(s) {
  const L = LEVELS[level]; if (L.rooms.length < 2 && zoomOut(innerWidth, innerHeight) >= 0.95) { focus.set(L.rooms[0].x, L.rooms[0].y); return; }      // one room is seen whole, unless the camera is close: then it follows the kitten too
  if (won || lost) return;
  const p = models[0].position, showBed = intro && !L.find && introAge < 2.2; keepInside(focusGoal.set(showBed ? L.bed.x : p.x, showBed ? L.bed.y : p.y));
  const far = focusGoal.distanceTo(focus), slack = intro ? 0 : 35; if (far <= slack) return;       // small moves leave the picture still
  focus.lerp(focusGoal, (far - slack) / far * (1 - Math.exp(-s * (intro ? 2.6 : 3 + Math.max(0, far - 120) / 25))));
}
/* ---------- rooms: dark until the kitten comes near ---------- */
function startRooms() {
  const L = LEVELS[level], [x, y] = L.start; roomsNow.forEach(r => { r.on = inRoom(r, x, y); r.since = r.on ? 9 : 0; }); atLamp = null;
  introAge = 0; found = L.find ? 0 : 99; const far = intro && !L.find; focus.set(far ? L.bed.x : x, far ? L.bed.y : y); if (L.rooms.length < 2) follow(0); else keepInside(focus);
  const wide = L.rooms.length > 1 ? 640 : 320; if (sun.shadow.camera.right !== wide) { Object.assign(sun.shadow.camera, {left: -wide, right: wide, top: wide, bottom: -wide}); sun.shadow.mapSize.set(wide > 400 ? 2048 : 1024, wide > 400 ? 2048 : 1024); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } sun.shadow.camera.updateProjectionMatrix(); }
  resize(); warmUp();
}
/* ---------- no stall when a room comes into view ---------- */
// The first time something is drawn, its shapes and pictures are sent to the graphics chip and its shaders are made. On a phone that stalls for a moment, and it used to happen
// when the kitten found a new room. So the whole level is drawn once, into a tiny hidden picture, when it starts, with everything switched on and nothing left out.
let warmedFor = -1, warmTarget = null, frontWarm = false, warmMs = 0;
function warmUp() {
  if (warmedFor === builtLevel || !stage) return; warmedFor = builtLevel; const began = performance.now(), saved = [];
  scene.traverse(o => { saved.push([o, o.visible, o.frustumCulled]); if (!o.isLight) o.visible = true; o.frustumCulled = false; });
  try { warmTarget ||= new THREE.WebGLRenderTarget(16, 16); renderer.compile(scene, camera); renderer.setRenderTarget(warmTarget); renderer.render(scene, camera); }
  catch (e) { console.warn('Warm-up failed', e); }
  renderer.setRenderTarget(null);
  for (const [o, v, f] of saved) { o.visible = v; o.frustumCulled = f; }
  if (!frontWarm) { frontWarm = true; try { camera.layers.set(1); frontRenderer.render(scene, camera); } catch (e) { /* the win scene then warms up itself */ } camera.layers.set(0); }      // the second sheet (the sharp kitten after winning) is another graphics context
  warmMs = performance.now() - began;
}
function lightRooms(s) {
  const L = LEVELS[level], p = models[0].position, doors = L.doors || [];
  if (found) found += s;
  for (const r of roomsNow) {
    if (!r.on && !intro && (inRoom(r, p.x, p.y) || doors.some(d => !isShut(d) && inRoom(r, d.x, d.y, 12) && Math.hypot(d.x - p.x, d.y - p.y) < 130))) r.on = true;
    if (r.on && !found && inRoom(r, ...fromBed(L, 0, -24))) { found = 0.001; msg.textContent = timed() ? 'There is the bed!' : 'Level ' + numberIn(level) + ': There is the bed!'; }
    if (r.on) r.since += s; const t = r.since;
    r.lit = !r.on ? 0 : t < 0.09 ? 0.55 : t < 0.2 ? 0.12 : Math.min(1, 0.4 + (t - 0.2) * 1.6);        // the lamp blinks once and comes on
    if (r.cover) { r.cover.material.opacity = (L.find ? 1 : 0.8) * (1 - r.lit); r.cover.visible = r.lit < 0.995; }
    r.g.visible = (r.on || !L.find) && Math.hypot(Math.max(0, Math.abs(r.x - focus.x) - r.w / 2), Math.max(0, Math.abs(r.y - focus.y) - r.h / 2)) < 800;      // far or undiscovered rooms need no drawing
  }
  if (L.find) for (const m of movers) if (m.model !== catModel) { const q = m.model.position, r = roomsNow[roomOf(L, q.x, q.y)]; m.model.visible = !r || r.on; }
  // one warm light that moves from lamp to lamp
  const here = roomOf(L, p.x, p.y), lamps = L.lamps || [], near = lamps.find(l => here >= 0 && inRoom(L.rooms[here], l.x, l.y - 10)) || atLamp || lamps[0];
  if (!atLamp) { atLamp = near; glow.intensity = 0.55; }
  if (near !== atLamp) { glow.intensity -= s * 2.5; if (glow.intensity <= 0) { glow.intensity = 0; atLamp = near; } } else glow.intensity = Math.min(0.55, glow.intensity + s * 1.2);
  if (atLamp) glow.position.set(atLamp.x, atLamp.y - 90, 30);
}
// The tail stays in the room, but may hang through a doorway.
const tailRoom = {x: [0, 0], y: [0, 0], z: [-DEPTH / 2 * U, DEPTH / 2 * U]};
function roomForTail() {
  const L = LEVELS[level], p = models[0].position, r = L.rooms[Math.max(0, roomOf(L, p.x, p.y))], many = L.rooms.length > 1, wall = many ? 4 : 0;
  let [x0, x1, y0, y1] = [r.x - r.w / 2 + wall, r.x + r.w / 2 - wall, r.y - r.h / 2 + wall, r.y + r.h / 2 - wall];
  for (const d of L.doors || []) {
    if (isShut(d)) continue;
    if (Math.abs(Math.abs(d.x - r.x) - r.w / 2) < 1 && Math.abs(p.y - d.y) < d.size / 2 - 10 && Math.abs(p.x - d.x) < 90) { if (d.x > r.x) x1 += 90; else x0 -= 90; }
    if (Math.abs(Math.abs(d.y - r.y) - r.h / 2) < 1 && Math.abs(p.x - d.x) < d.size / 2 - 10 && Math.abs(p.y - d.y) < 90) { if (d.y > r.y) y1 += 90; else y0 -= 90; }
  }
  tailRoom.x[0] = x0 * U; tailRoom.x[1] = x1 * U; tailRoom.y[0] = y0 * U; tailRoom.y[1] = y1 * U; return tailRoom;
}
/* ---------- dangers on their way ---------- */
let swallowed = false;
function movePatrols(mix, time) {
  for (const m of patrolModels) if (!patrols.some(p => p.model === m.g)) m.g.visible = false;
  for (const p of patrols) {
    const q = patrolPlace(p.d, Math.max(0, patrolAge - (1 - mix) * DT / 1000)), g = p.model, r = roomsNow[roomOf(LEVELS[level], q.x, q.y)], {legs, brush} = g.userData.parts || {};
    g.position.set(q.x, q.y, q.z); g.rotation.set(0, 0, q.turn + Math.PI); g.visible = !r || r.on || !LEVELS[level].find;
    if (legs) { legs.forEach(l => { l.rotation.z = 0.28 * Math.sin(time * 11 + l.userData.i * 1.7 + l.userData.s); }); g.position.y += 1.2 * Math.sin(time * 9); }
    if (brush) brush.rotation.y = time * 9;
  }
  // the vacuum has swallowed the kitten: the kitten is hidden, and the vacuum shows a tail of its own in its open mouth
  const inside = why === 'vacuum' && lost > 0 ? patrols.find(p => p.d.kind === 'vacuum' && p.body.handle === swallower) : null;
  if (gameCat && !!inside !== swallowed) { swallowed = !!inside; const show = o => { if (!o.isMesh) return; if (swallowed) o.layers.disableAll(); else { o.layers.enable(0); o.layers.enable(1); } }, all = gameCat.userData.parts; for (const k in all) if (k === 'Gift') { if (all.Gift) all.Gift.traverse(show); } else show(all[k]); }
  if (inside) { models[0].position.copy(inside.model.position); models[0].quaternion.copy(inside.model.quaternion); }
  showSwallowed(inside ? inside.model : null, time);
}
/* ---------- surprise boxes ---------- */
const popperModels = [];
function drawPoppers() {
  const L = LEVELS[level]; poppers.forEach((p, i) => {
    const m = popperModels[i] ||= house.add(surpriseBox()) && house.children[house.children.length - 1], q = popperPlace(L, p.d, 0), r = roomsNow[roomOf(L, p.d.from[0], p.d.from[1])] || roomsNow[roomOf(L, q.x, q.y)];
    m.position.set(q.x, q.y, q.z); m.rotation.set(0, 0, q.turn + Math.PI); m.visible = !r || r.on || !L.find; popBox(m, p.k);
  });
  for (let i = poppers.length; i < popperModels.length; i++) popperModels[i].visible = false;
}
/* ---------- keys, locked doors and statues ---------- */
const keyModels = [], doorModels = [], statueModels = {}, doorsOpen = [], halos = [], keyBox = document.getElementById('keys'); let keysWere = '', toldLocked = -99;
const KEY_PICTURE = '<svg class="key" viewBox="0 0 24 24"><circle cx="12" cy="6.500" r="3.800"/><path d="M12 10.300V21M12 20.500h4M12 16.500h3"/></svg>', STATUE_PICTURE = '<svg class="statue" viewBox="0 0 24 24"><path d="M7 21h10M8.500 18.500h7M9 18.500c-1.500-4 0-6 3-6s4.500 2 3 6M8.500 4.500l1.500 1.700h4l1.500-1.700v5a3.500 3.500 0 0 1-7 0z"/></svg>';
const statueOf = n => STATUES.find(s => s.level === n);
function halo(i, x, y, size, on) {          // a soft shine behind things the kitten can take
  let h = halos[i]; if (!h) { h = halos[i] = new THREE.Sprite(new THREE.SpriteMaterial({map: shineMap, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending})); house.add(h); }
  h.visible = on; h.position.set(x, y, -14); h.scale.set(size, size, 1); h.material.opacity = 0.5;
}
function moveTreasures(time, s) {
  const L = LEVELS[level], seenAt = (x, y) => { const r = roomsNow[roomOf(L, x, y)]; return !r || r.on || !L.find; }; let n = 0;
  (L.keys || []).forEach(([x, y], i) => {
    const m = keyModels[i] ||= house.add(doorKey()) && house.children[house.children.length - 1], on = !keysTaken[i] && seenAt(x, y), beat = 2.5 * Math.sin(time * 2.2 + i);
    m.visible = on; m.position.set(x, y + beat, 0); m.rotation.y = time * 1.5 + i; halo(n++, x, y, 105 + 8 * Math.sin(time * 4), on);
  });
  for (let i = (L.keys || []).length; i < keyModels.length; i++) keyModels[i].visible = false;
  const which = statueHere && statueOf(level); for (const k in statueModels) statueModels[k].visible = false;
  if (which) {
    const m = statueModels[which.kind] ||= house.add(statue(which.kind)) && house.children[house.children.length - 1], {x, y} = L.statue, on = !statueTaken && seenAt(x, y);
    m.visible = on; m.position.set(x, y + 2 * Math.sin(time * 1.8), 0); m.rotation.y = 0.6 * Math.sin(time * 0.9); halo(n++, x, y, 125 + 10 * Math.sin(time * 3), on);
  }
  for (; n < halos.length; n++) halos[n].visible = false;
  locks.forEach((k, i) => {
    const m = doorModels[i] ||= house.add(lockedDoor()) && house.children[house.children.length - 1], {x, y} = k.d;
    doorsOpen[i] = k.open ? Math.min(1, (doorsOpen[i] || 0) + s * 2.6) : 0; m.position.set(x, y, 0); m.rotation.z = k.flat ? Math.PI / 2 : 0; openDoor(m, doorsOpen[i]);
    m.visible = doorsOpen[i] < 1 && (!L.find || roomsNow.some(r => r.on && inRoom(r, x, y, 12)));
  });
  for (let i = locks.length; i < doorModels.length; i++) doorModels[i].visible = false;
  showKeys();
}
// In the corner: one place for every door that is still locked, golden when a key for it is in hand; and the statue, if the kitten has it.
function showKeys() {
  const left = locks.filter(k => !k.open).length, have = keysHeld(), now = statueHere || left ? left + ':' + have + ':' + statueTaken : ''; if (now === keysWere) return; keysWere = now;
  keyBox.hidden = !left && !statueTaken; keyBox.innerHTML = Array.from({length: left}, (_, i) => KEY_PICTURE.replace('"key"', i < have ? '"key have"' : '"key"')).join('') + (statueTaken ? STATUE_PICTURE : '');
  keyBox.setAttribute('aria-label', [left ? `${have} of ${left} keys` : '', statueTaken ? 'statue found' : ''].filter(Boolean).join(', '));
}
const flyAt = new THREE.Vector3();
function flyToCorner(picture, x, y) {       // the thing that was taken flies from its place in the house to the corner
  showKeys(); const to = keyBox.getBoundingClientRect(), e = document.createElement('div'); house.localToWorld(flyAt.set(x, y, 0)).project(camera); const x0 = (flyAt.x + 1) / 2 * innerWidth, y0 = (1 - flyAt.y) / 2 * innerHeight;
  e.className = 'flying'; e.innerHTML = picture; document.body.append(e); keyBox.classList.remove('got'); const done = () => { e.remove(); keyBox.classList.add('got'); };
  e.animate([{transform: `translate(${x0}px,${y0}px) scale(1.6)`}, {transform: `translate(${(x0 + to.left) / 2}px,${Math.min(y0, to.top) + 20}px) scale(2)`, offset: 0.45}, {transform: `translate(${to.left + to.width / 2}px,${to.top + to.height / 2}px) scale(.8)`}], {duration: 650, easing: 'ease-in-out'}).finished.then(done, done);
}
onTreasure = (what, i) => {
  const L = LEVELS[level];
  if (what === 'key') { flyToCorner(KEY_PICTURE.replace('"key"', '"key have"'), ...L.keys[i]); msg.textContent = 'You have a key!'; Sound.ui('pop'); }
  if (what === 'statue') { flyToCorner(STATUE_PICTURE, L.statue.x, L.statue.y); msg.textContent = 'A statue! Bring it to bed'; Sound.ui('pop'); }
  if (what === 'open') { msg.textContent = 'The door is open!'; Sound.bump('bookcase', 4); }
  if (what === 'locked' && elapsed - toldLocked > 3) { toldLocked = elapsed; msg.textContent = 'Locked! Find a key'; Sound.bump('bookcase', 2.5); keyBox.classList.remove('no'); void keyBox.offsetWidth; keyBox.classList.add('no'); }
  if (toldLocked > elapsed) toldLocked = -99;
};
/* ---------- the countdown for the stars ---------- */
const countBox = document.getElementById('count'), countStars = [...countBox.querySelectorAll('i')], countText = countBox.querySelector('b'); let countWas = '';
function showCountdown() {
  const t = LEVELS[level].times, on = timed() && !won, left = t.findIndex(v => elapsed < v), n = left < 0 ? 0 : Math.ceil(t[left] - elapsed), now = on ? left + ':' + n : ''; if (now === countWas) return; countWas = now;
  countBox.hidden = !on; if (!on) return; countStars.forEach((s, i) => s.classList.toggle('out', left < 0 || i >= 3 - left)); countText.textContent = n; countBox.classList.toggle('soon', left >= 0 && n <= 5); countBox.classList.toggle('over', left < 0);
}
/* ---------- showing where the bed is ---------- */
const toBed = document.getElementById('to-bed'), bedAt = new THREE.Vector3();
function showBed(time) {
  const L = LEVELS[level], k = L.find ? (found ? Math.max(0, Math.min(1, 4.5 - found)) : 0) : intro ? 1 : Math.max(0, Math.min(1, 3.5 - begun)); beacon.visible = k > 0 && !won && !lost;
  if (beacon.visible) {
    const beat = 0.5 + 0.5 * Math.sin(time * 4); shine.scale.set(230 + 40 * beat, 150 + 30 * beat, 1); shine.material.opacity = k * (0.34 + 0.2 * beat);
    arrow.position.set(0, -78 - 10 * beat, 60); for (const m of arrow.children) m.material.opacity = k;
  }
  // in a big house a small sign at the edge of the screen points to a bed that is out of sight
  house.localToWorld(bedAt.set(...fromBed(L, 0, -30), 0)).project(camera); const out = Math.max(Math.abs(bedAt.x), Math.abs(bedAt.y)), far = (L.rooms.length > 1 || zoomOut(innerWidth, innerHeight) < 0.95) && found && out > 1.02 && !intro && !won && !lost && screenNow !== 'menu';
  toBed.hidden = !far; if (!far) return;
  const q = 1 / Math.max(Math.abs(bedAt.x) / 0.9, Math.abs(bedAt.y) / 0.8); toBed.style.transform = `translate(${(bedAt.x * q + 1) / 2 * innerWidth}px,${(1 - bedAt.y * q) / 2 * innerHeight}px)`;
  toBed.style.setProperty('--turn', Math.atan2(-bedAt.y * innerHeight, bedAt.x * innerWidth) + 'rad');
}
// The message at the start of a level; seen once, trying again goes straight on.
// Start messages already read are kept on the device, by their title, so a new start of the game does not show them again.
const TOLD_KEY = 'tumble-paws-told', told = new Set(); try { JSON.parse(localStorage.getItem(TOLD_KEY) || '[]').forEach(t => told.add(t)); } catch (e) { /* private browsing: just don't remember */ }
function welcome() {
  const L = LEVELS[level]; begun = 0; if (!L.say || told.has(L.say[0])) { startRooms(); return; }
  told.add(L.say[0]); try { localStorage.setItem(TOLD_KEY, JSON.stringify([...told])); } catch (e) { /* not remembered */ } intro = true; document.getElementById('say-title').textContent = L.say[0]; document.getElementById('say-text').textContent = L.say[1]; document.getElementById('say-level').textContent = 'Level ' + numberIn(level);
  document.getElementById('say-go').textContent = mode === 'tilt' ? 'Tap to start' : 'Swipe to start'; document.body.dataset.intro = mode; startRooms();
}

const camHome = new THREE.Vector3(), camGoal = new THREE.Vector3(), OUTSIDE = {x: [-99, 99], y: [-99, 99], z: [-99, 99]};
const ASLEEP = 2.2, SHOW = 3.4;      // seconds after winning: the kitten falls asleep; the chip and buttons appear
function aimCamera(s) {
  let quick = 8; camGoal.copy(camHome);
  if (won) { catModel.getWorldPosition(camGoal); camGoal.y += 4; camGoal.z += 250; quick = 2.4; }
  else if (lost && lostAt) { camGoal.set(lostAt.x, lostAt.y, -DEPTH / 2); house.localToWorld(camGoal); camGoal.z = 560; quick = 4; }
  else if (lost) { catModel.getWorldPosition(camGoal); camGoal.z += 430; quick = 4; }
  camera.position.lerp(camGoal, 1 - Math.exp(-s * quick));
}
// little Zs that drift up from the sleeping kitten
const zzz = [0, 1, 2].map(i => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.font = '900 52px Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = '#6a4c8c'; g.strokeText('z', 32, 30); g.fillStyle = '#fff6e4'; g.fillText('z', 32, 30);
  const z = new THREE.Sprite(new THREE.SpriteMaterial({map: new THREE.CanvasTexture(c), transparent: true, depthTest: false})); z.visible = false; z.renderOrder = 9; z.layers.enable(1); z.userData.i = i; scene.add(z); return z;
});
function drift() {
  const on = won && winAge > ASLEEP + 0.4, at = catModel.getWorldPosition(camGoal);
  for (const z of zzz) {
    z.visible = on; if (!on) continue;
    const q = (winAge * 0.38 + z.userData.i / 3) % 1; z.position.set(at.x + 20 + 16 * q + 3 * Math.sin(q * 9), at.y + 20 + 34 * q, at.z + 30); z.scale.setScalar(9 + 9 * q); z.material.opacity = Math.sin(q * Math.PI);
  }
}

const ZOOM_OUT = 1.25, ZOOM_PHONE = 0.7;      // how much more of the house is seen than the level's `view` asks for. Bigger on a computer, smaller on a phone screen (changed by the user's wish, 2026-12-20)
const zoomTest = +new URLSearchParams(location.search).get('zoom');      // ?zoom=1.0 tries another value, for testing on a phone
const zoomOut = (w, h) => zoomTest >= 0.4 && zoomTest <= 2 ? zoomTest : Math.min(w, h) < 600 ? ZOOM_PHONE : ZOOM_OUT;
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(w, h);
  camera.aspect = w / h;
  // far enough back that the turning house fits the narrower side of the screen
  const radius = (LEVELS[level].view || 265) * zoomOut(w, h), half = Math.tan(camera.fov * Math.PI / 360);
  camera.position.set(0, 0, DEPTH / 2 + radius / (half * Math.min(1, w / h * 1.02, 0.92)));
  camera.updateProjectionMatrix(); camHome.copy(camera.position);
}
addEventListener('resize', resize);

const oldTurning = new URLSearchParams(location.search).get('feel') === 'old';      // ?feel=old draws the house as before, to compare
const goal = new THREE.Quaternion();
let winTurn = 0;
function draw(mix, time) {
  // when tilting, the phone itself is the turn, so the house stays put on screen
  const s = Math.min(0.05, Math.max(0, (time - lastFrame) / 1000)); lastFrame = time;
  movers.forEach(m => {                    // blend between the last two physics steps
    m.model.position.copy(m.pos).lerp(m.body.translation(), mix).divideScalar(U);
    m.model.quaternion.copy(m.rot).slerp(goal.copy(m.body.rotation()), mix);
  });
  movePatrols(mix, time / 1000);
  moveTreasures(time / 1000, s); drawPoppers();
  if (!paused) { introAge += s; follow(s); lightRooms(s); }
  const smooth = oldTurning ? 1 : mix, turnNow = prevAngle + (angle - prevAngle) * smooth, nodNow = prevLean + (lean - prevLean) * smooth;      // smooth between the last two steps, also on a fast screen
  house.rotation.set(nodNow, 0, mode === 'tilt' ? 0 : -turnNow); house.position.set(-focus.x, -focus.y, 0).applyEuler(house.rotation); house.updateMatrixWorld();
  winTurn = won ? winTurn + (1 - winTurn) * 0.07 : 0;      // in bed, the cat turns to show you its happy face
  if (winTurn) models[0].quaternion.slerp(goal.copy(house.quaternion).invert(), winTurn);
  if (gameCat && world && !paused) animateCat(gameCat, act, world, cat, time / 1000, s, 10, 10 * U, lostAt ? OUTSIDE : roomForTail(), {won, lost: lost > 0, asleep: won && winAge > ASLEEP});
  if (!paused) moveCurtains(time / 1000, s);
  if (won && !paused) {
    const before = winAge; winAge += s;
    if (before <= ASLEEP && winAge > ASLEEP) Sound.purr(true);
    if (before <= SHOW && winAge > SHOW) showWin();
  }
  aimCamera(s); drift(); showBed(time / 1000); showCountdown();
  renderer.render(scene, camera);
  if (document.body.dataset.done) { camera.layers.set(1); frontRenderer.render(scene, camera); camera.layers.set(0); }     // the kitten alone, sharp, over the blurred room
}

/* ---------- controls ---------- */
const radiansFor = px => px / Math.min(innerWidth, 600) * 3.6;
game.addEventListener('pointerdown', e => {
  if (screenNow === 'play' && mode === 'tilt' && !paused) begin();
  if (mode !== 'swipe' || screenNow !== 'play' || paused || won || lost) return;
  game.setPointerCapture(e.pointerId); begin();
  spin = 0; target = angle;              // a new touch catches the house
  finger = {id: e.pointerId, x: e.clientX, trail: [[e.timeStamp, target]]};
});
game.addEventListener('pointermove', e => {
  if (!finger || e.pointerId !== finger.id) return;
  target += radiansFor(e.clientX - finger.x);
  finger.x = e.clientX;
  finger.trail.push([e.timeStamp, target]);
  while (finger.trail.length > 2 && e.timeStamp - finger.trail[0][0] > 100) finger.trail.shift();
});
function release(e) {
  if (!finger || e.pointerId !== finger.id) return;
  const [t0, a0] = finger.trail[0], span = e.timeStamp - t0;
  // a harder swipe means a faster flick; a finger that stopped before lifting gives none
  if (span > 0 && span < 160) spin = Math.max(-7, Math.min(7, (target - a0) / span * 1000));
  finger = null;
}
game.addEventListener('pointerup', release);
game.addEventListener('pointercancel', release);
game.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  if (mode !== 'swipe' || e.repeat || screenNow !== 'play' || paused || won || lost) return;
  if (e.key === 'ArrowLeft') spin -= 2.5;
  if (e.key === 'ArrowRight') spin += 2.5;
});

// Phone tilt: find which way real "down" points on the screen. iPhones report the opposite sign to Android.
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function onMotion(e) {
  const g = e.accelerationIncludingGravity;
  if (!g || g.x === null) return;
  const held = (screen.orientation ? screen.orientation.angle : window.orientation || 0) * Math.PI / 180, sign = IOS ? -1 : 1;
  const x = sign * (g.x * Math.cos(held) - g.y * Math.sin(held)), y = sign * (g.x * Math.sin(held) + g.y * Math.cos(held));
  if (screenNow === 'menu') tiltMenu(x, y);
  if (mode !== 'tilt' || won || lost || intro || Math.hypot(g.x, g.y) < 3) return;       // ignore a phone lying flat
  tiltSeen = true;
  const a = Math.atan2(-x, y);
  target += Math.atan2(Math.sin(a - target), Math.cos(a - target));
}
addEventListener('devicemotion', onMotion);

// Swipe or tilt is kept on the device. An iPhone only asks for the sensor after a tap, so tilt is asked for again at the first tap in the menu.
const savedMode = () => { try { return localStorage.getItem('tumble-paws-mode') === 'tilt' ? 'tilt' : 'swipe'; } catch (e) { return 'swipe'; } };
async function setMode(next) {
  mode = next; tiltSeen = false; try { localStorage.setItem('tumble-paws-mode', mode); } catch (e) { /* not remembered */ }
  document.querySelectorAll('#modes button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
  reset();
  if (mode !== 'tilt') return;
  if (window.DeviceMotionEvent && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission().catch(() => {});
  setTimeout(() => { if (mode === 'tilt' && !tiltSeen) msg.textContent = 'No tilt sensor detected here'; }, 1500);
}
document.getElementById('restart').onclick = () => { reset(); begun = 0; };
document.querySelectorAll('#modes button').forEach(b => b.onclick = () => setMode(b.dataset.mode));

let prev = performance.now(), acc = 0;
function loop(t) {
  acc += Math.min(t - prev, 100); prev = t;
  if (screenNow !== 'play' || paused) acc = 0;
  while (acc >= DT) { step(DT); acc -= DT; }
  if (screenNow === 'play') draw(acc / DT, t); else if (screenNow === 'menu') drawMenu(t); else if (screenNow === 'gift' || screenNow === 'gifts') Gifts.draw(t);
  requestAnimationFrame(loop);
}
resize(); requestAnimationFrame(loop);
