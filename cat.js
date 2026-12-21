/* Tumble Paws: the kitten. Loads its look, its faces, and how it moves when it tumbles.
   Used by both the menu and the game. Loaded after the main script in index.html. */

/* ---------- reflections for shiny parts: a painted room with a window and a lamp ---------- */
function shinyRoom() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d'), glow = (x, y, r, color) => {
    const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, color); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.fillRect(0, 0, 512, 256);
  };
  const wall = g.createLinearGradient(0, 0, 0, 256); wall.addColorStop(0, '#5a4034'); wall.addColorStop(0.5, '#7a5440'); wall.addColorStop(1, '#4a2418');
  g.fillStyle = wall; g.fillRect(0, 0, 512, 256);
  glow(450, 110, 90, '#ffbf66'); glow(335, 80, 80, '#c9b6ff');
  g.fillStyle = '#f4eeff'; for (const [x, y] of [[312, 48], [340, 48], [312, 80], [340, 80]]) g.fillRect(x, y, 24, 28);   // window panes
  const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping;
  const maker = new THREE.PMREMGenerator(renderer), out = maker.fromEquirectangular(t).texture;
  maker.dispose(); t.dispose(); return out;
}

/* ---------- the tail: a soft chain that hangs, swings and trails behind ---------- */
const LINKS = 7;
const tailCurve = t => {                 // its shape at rest, matching the model
  const a = -0.2 + 2.5 * t;
  return new THREE.Vector3(-0.1 + 1.75 * Math.sin(a) * (1 - 0.12 * t), -0.05 + 1.9 * Math.pow(t, 1.5), -(0.75 - 0.55 * Math.cos(a) - 0.5 * t));
};
const tailRest = Array.from({length: LINKS}, (_, i) => tailCurve(i / (LINKS - 1)));
function makeTail(old) {
  const g = old.geometry.clone(), pos = g.attributes.position, v = new THREE.Vector3(), index = new Uint16Array(pos.count * 4), weight = new Float32Array(pos.count * 4);
  const line = Array.from({length: 73}, (_, i) => tailCurve(i / 72));
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i); let best = 0;
    line.forEach((p, k) => { if (p.distanceToSquared(v) < line[best].distanceToSquared(v)) best = k; });
    const at = best / 72 * (LINKS - 1), a = Math.min(LINKS - 2, Math.floor(at));
    index.set([a, a + 1], i * 4); weight.set([1 - (at - a), at - a], i * 4);
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  const m = old.material.clone(); m.onBeforeCompile = old.material.onBeforeCompile; m.skinning = true;
  const tail = new THREE.SkinnedMesh(g, m); tail.name = 'Tail'; tail.castShadow = tail.receiveShadow = true; tail.frustumCulled = false;
  const bones = tailRest.map(p => { const b = new THREE.Bone(); b.position.copy(p); tail.add(b); return b; });
  tail.bind(new THREE.Skeleton(bones));
  tail.position.copy(old.position); old.parent.add(tail); old.parent.remove(old);
  return tail;
}
const tailAt = new THREE.Matrix4(), tailBack = new THREE.Matrix4(), bodySpin = new THREE.Quaternion(), tv = new THREE.Vector3(), td = new THREE.Vector3(), tr = new THREE.Vector3();
// unit: metres per model unit. room: how far the tail may go, in metres.
function swingTail(model, act, place, body, time, s, unit, room, wag) {
  const tail = model.userData.parts.Tail, at = body.translation(), g = place.gravity;
  bodySpin.copy(body.rotation());
  tailAt.compose(tv.set(at.x, at.y, at.z), bodySpin, td.setScalar(unit)).multiply(tailBack.makeTranslation(...tail.position.toArray()));
  const rest = tailRest.map((p, i) => {
    const t = i / (LINKS - 1), swing = wag * t; return p.clone().add(tr.set(swing, 0, swing * 0.3)).applyMatrix4(tailAt);
  });
  if (!act.tail || act.tail[0].distanceTo(rest[0]) > 1) { act.tail = rest.map(p => p.clone()); act.tailWas = rest.map(p => p.clone()); }
  const q = act.tail, was = act.tailWas, steps = Math.max(1, Math.round(s * 120)), h = s / steps, center = new THREE.Vector3(0, -0.5, -0.5).multiplyScalar(unit).applyQuaternion(bodySpin).add(tv.set(at.x, at.y, at.z));
  const start = q[0].clone();
  for (let n = 1; n <= steps && s > 0; n++) {
    q[0].copy(start).lerp(rest[0], n / steps);
    for (let i = 1; i < LINKS; i++) {
      const t = i / (LINKS - 1), hold = 0.07 * Math.pow(1 - t, 2) + 0.007;              // firm at the body, loose at the tip
      td.copy(q[i]).sub(was[i]).multiplyScalar(0.965).clampLength(0, 0.06); was[i].copy(q[i]);
      q[i].add(td).add(tr.set(g.x, g.y, g.z).multiplyScalar(h * h)).lerp(rest[i], hold);
    }
    for (let k = 0; k < 3; k++) for (let i = 1; i < LINKS; i++) {
      const long = tailRest[i].distanceTo(tailRest[i - 1]) * unit;
      q[i].sub(q[i - 1]).setLength(long).add(q[i - 1]);
      if (i > 1) { td.copy(q[i]).sub(center); if (td.length() < 2.15 * unit) q[i].copy(center).add(td.setLength(2.15 * unit)); }   // not through the body
      const r = 0.42 * unit;
      q[i].set(Math.max(room.x[0] + r, Math.min(room.x[1] - r, q[i].x)), Math.max(room.y[0] + r, Math.min(room.y[1] - r, q[i].y)), Math.max(room.z[0] + r, Math.min(room.z[1] - r, q[i].z)));
    }
  }
  tailBack.copy(tailAt).invert();
  const local = q.map(p => p.clone().applyMatrix4(tailBack));
  tail.skeleton.bones.forEach((b, i) => {
    const a = Math.min(i, LINKS - 2), c = Math.max(0, i - 1), e = Math.min(LINKS - 1, i + 1);
    b.position.copy(local[i]);
    b.quaternion.setFromUnitVectors(td.copy(tailRest[i === LINKS - 1 ? i : e]).sub(tailRest[i === LINKS - 1 ? c : i === 0 ? a : c]).normalize(), tr.copy(local[i === LINKS - 1 ? i : e]).sub(local[i === LINKS - 1 ? c : i === 0 ? a : c]).normalize());
  });
}

/* ---------- ears: soft springs that trail behind a fall and flop on landing ---------- */
const EARS = [-1, 1].map(side => {
  const base = new THREE.Vector3(side * 1.12, 1.02, -0.04), tip = new THREE.Vector3(side * 1.44, 2.12, -0.05);
  return {base, axis: tip.clone().sub(base), up: tip.clone().sub(base).normalize()};
});
function makeEars(old) {
  const g = old.geometry.clone(), pos = g.attributes.position, v = new THREE.Vector3(), index = new Uint16Array(pos.count * 4), weight = new Float32Array(pos.count * 4);
  const ramp = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i); const e = v.x < 0 ? 0 : 1, ear = EARS[e]; v.sub(ear.base);
    const t = v.dot(ear.axis) / ear.axis.lengthSq(), away = v.addScaledVector(ear.axis, -t).length();
    const w = ramp(0.08, 0.5, t) * (1 - ramp(0.6, 0.85, away)), far = ramp(0.45, 0.95, t);
    index.set([0, 1 + e * 2, 2 + e * 2, 0], i * 4); weight.set([1 - w, w * (1 - far), w * far, 0], i * 4);
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  const m = old.material.clone(); m.onBeforeCompile = old.material.onBeforeCompile; m.skinning = true;
  const head = new THREE.SkinnedMesh(g, m); head.name = old.name; head.castShadow = head.receiveShadow = true; head.frustumCulled = false;
  const bones = [new THREE.Bone()]; head.add(bones[0]);
  for (const ear of EARS) {
    const low = new THREE.Bone(), high = new THREE.Bone(); low.position.copy(ear.base); high.position.copy(ear.axis).multiplyScalar(0.5);
    low.add(high); bones[0].add(low); bones.push(low, high);
  }
  head.bind(new THREE.Skeleton(bones)); head.position.copy(old.position); head.quaternion.copy(old.quaternion);
  old.parent.add(head); old.parent.remove(old); return head;
}
const earPush = new THREE.Vector3(), earTurn = new THREE.Vector3(), earBack = new THREE.Quaternion();
function swingEars(model, act, place, body, s) {
  if (s <= 0) return;
  const v = body.linvel(), g = place.gravity, bones = model.userData.parts.HeadSkin.skeleton.bones;
  act.ears = act.ears || EARS.map(() => ({at: new THREE.Vector3(), speed: new THREE.Vector3()})); act.was = act.was || {...v};
  const jolt = k => Math.max(-60, Math.min(60, (v[k] - act.was[k]) / s));
  earBack.copy(body.rotation()).invert();
  act.twitch = (act.twitch === undefined ? 2 : act.twitch) - s;
  EARS.forEach((ear, i) => {
    const e = act.ears[i], n = Math.max(1, Math.round(s * 120)), h = s / n;
    // air drag from moving, the jolt of a bump, and gravity, as felt by this ear
    earPush.set(-v.x * 1.1 - jolt('x') * 0.25 + g.x * 0.12, -v.y * 1.1 - jolt('y') * 0.25 + g.y * 0.12, -v.z * 1.1 - jolt('z') * 0.25 + g.z * 0.12).applyQuaternion(earBack).multiplyScalar(25);
    earPush.addScaledVector(ear.up, -earPush.dot(ear.up));
    for (let k = 0; k < n; k++) {
      e.speed.addScaledVector(earPush, h).addScaledVector(e.at, -160 * h).multiplyScalar(Math.exp(-11 * h)); e.at.addScaledVector(e.speed, h).clampLength(0, 0.95);
    }
    if (act.twitch < 0 && (Math.random() < 0.5 || i)) { e.speed.z -= 5; act.twitch = 2.5 + Math.random() * 4; }   // now and then one ear flicks
    const bend = e.at.length(); earTurn.crossVectors(ear.up, e.at); if (bend > 1e-4) earTurn.normalize(); else earTurn.set(1, 0, 0);
    bones[1 + i * 2].quaternion.setFromAxisAngle(earTurn, bend * 0.45); bones[2 + i * 2].quaternion.setFromAxisAngle(earTurn, bend * 0.65);
  });
  act.was = {x: v.x, y: v.y, z: v.z};
}

/* ---------- putting the kitten together ---------- */
// The game draws with plain screen colours, so turn the model's linear colours into those.
function tidyMaterials(root) {
  const done = new Set(), room = shinyRoom();
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    const c = o.geometry.attributes.color, m = o.material;
    if (c && !done.has(o.geometry)) {
      const max = c.normalized ? (c.array instanceof Uint8Array ? 255 : 65535) : 1, out = new Float32Array(c.count * 3), one = new THREE.Color();
      for (let i = 0; i < c.count; i++) one.setRGB(c.getX(i) / max, c.getY(i) / max, c.getZ(i) / max).convertLinearToSRGB().toArray(out, i * 3);
      o.geometry.setAttribute('color', new THREE.BufferAttribute(out, 3));
    }
    done.add(o.geometry);
    if (done.has(m)) return;
    done.add(m); m.metalness = 0;
    m.color.convertLinearToSRGB(); m.emissive.convertLinearToSRGB();
    if (m.map) {                        // painted skin, with a soft warm edge where light catches it
      m.map.encoding = THREE.LinearEncoding; m.map.anisotropy = 8; m.map.needsUpdate = true;
      m.onBeforeCompile = s => {
        s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = pow(diffuseColor.rgb, vec3(1.3));')   // deeper orange, white stays white
          .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.rgb += diffuseColor.rgb * vec3(1.0, 0.82, 0.62) * pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0) * 0.45;');
      };
    }
    else if (m.roughness < 0.45) { m.envMap = room; m.envMapIntensity = /Bell/.test(m.name) ? 0.9 : 0.45; if (/Bell/.test(m.name)) m.metalness = 0.55; }
  });
}
function makeCat(source) {
  const model = source.clone(), p = model.userData.parts = {};
  model.traverse(o => { p[o.name] = o; });
  for (const s of ['L', 'R']) {
    const eye = p['Eye' + s], brow = ball(p.Head, 0.17, '#b5652f', eye.position.x, 0, eye.position.z + 0.04, 1.15, 0.32, 0.5);
    brow.rotation.y = eye.rotation.y; p['Brow' + s] = brow;
  }
  p.Tail = makeTail(p.Tail); p.HeadSkin = makeEars(p.HeadSkin);
  model.userData.now = {open: 1, wide: 1, brow: 0, tilt: 0, mx: 0.4, my: 0, smile: 1, lookX: 0, lookY: 0, blink: 1.5, glance: 1, gx: 0, gy: 0, mew: 3};
  for (const s of ['L', 'R']) p['Eye' + s].userData.home = p['Eye' + s].position.clone();
  face(model, 'calm', 0, 0);
  return model;
}
// mood: calm, happy (closed smiling eyes, laughing), worried (raised brows, small mouth) or shock (wide eyes, round mouth).
// Everything glides from one shape to the next. look: where to look, x right and y up, from -1 to 1.
const MOODS = {
  calm: {open: 1, wide: 1, brow: 0, tilt: 0, mx: 0.4, my: 0, smile: 1},
  happy: {open: 0, wide: 1, brow: 0, tilt: 0, mx: 1, my: 1, smile: 1},
  worried: {open: 1, wide: 1.04, brow: 1, tilt: 0.4, mx: 0.42, my: 0.45, smile: 0.3},
  shock: {open: 1, wide: 1.12, brow: 1, tilt: 0.1, mx: 0.6, my: 0.8, smile: 0.3},
  sleep: {open: 0, wide: 1, brow: 0, tilt: 0, mx: 0.3, my: 0, smile: 0.85}
};
const BLINK = 0.12;                      // seconds for one whole blink
function face(model, mood, s, time, look = null) {
  const p = model.userData.parts, n = model.userData.now, to = MOODS[mood], quick = s ? 1 - Math.exp(-s * 28) : 1, soft = s ? 1 - Math.exp(-s * 14) : 1;
  // blinking: fast, at uneven moments, sometimes twice in a row
  n.blink -= s; if (n.blink < -BLINK) n.blink = Math.random() < 0.22 ? 0.1 : 1.4 + Math.random() * 2.8;
  const lid = n.blink < 0 ? 1 - Math.sin(Math.PI * Math.min(1, -n.blink / BLINK)) : 1;
  // glancing around when nothing else catches its eye
  n.glance -= s; if (n.glance < 0) { n.glance = 0.8 + Math.random() * 2.2; n.gx = Math.random() < 0.4 ? 0 : Math.random() * 2 - 1; n.gy = Math.random() * 0.9 - 0.4; }
  n.lookX += ((look ? look.x : n.gx) - n.lookX) * soft; n.lookY += ((look ? look.y : n.gy) - n.lookY) * soft;
  // a little mew from time to time
  if (s && mood === 'calm' && n.mew >= 0 && n.mew < s && model.userData.voice) n.say = Math.max(0.45, Sound.cat('ask', 0.6) * 0.8);
  n.mew -= s; if (n.mew < -(n.say || 0.45)) n.mew = 7 + Math.random() * 8;
  const mew = mood === 'calm' && n.mew < 0 ? Math.sin(Math.PI * Math.min(1, -n.mew / (n.say || 0.45))) : 0, laugh = mood === 'happy' ? 0.82 + 0.18 * Math.sin(time * 17) : 1;
  for (const k of ['wide', 'brow', 'tilt', 'smile']) n[k] += (to[k] - n[k]) * soft;
  n.open += (to.open - n.open) * quick; n.mx += (Math.max(to.mx, mew * 0.5) - n.mx) * soft; n.my += (Math.max(to.my * laugh, mew * 0.55) - n.my) * quick;
  for (const [side, dir] of [['L', -1], ['R', 1]]) {
    const eye = p['Eye' + side], brow = p['Brow' + side], smiling = (mood === 'happy' || mood === 'sleep') && n.open < 0.2, lids = p['Happy' + side];
    eye.visible = !smiling; lids.visible = smiling; lids.scale.y = mood === 'sleep' ? -1 : 1; lids.position.y = mood === 'sleep' ? 0.1 : 0;      // happy eyes curve up, sleeping eyes curve down
    eye.scale.set(n.wide * (1 + 0.08 * (1 - lid)), Math.max(0.07, n.open * lid) * n.wide, 1);
    eye.position.set(eye.userData.home.x + n.lookX * 0.035, eye.userData.home.y + n.lookY * 0.03, eye.userData.home.z);
    for (const [shine, k] of [['ShineA', 0.03], ['ShineB', 0.05]]) {   // the sparkle slides the other way, so the eye seems to turn
      const o = p[shine + side]; o.userData.home = o.userData.home || o.position.clone(); o.position.x = o.userData.home.x + n.lookX * k; o.position.y = o.userData.home.y + n.lookY * k;
    }
    brow.visible = n.brow > 0.25; brow.scale.setScalar(Math.max(0.05, n.brow)); brow.scale.x *= 1.15; brow.scale.y *= 0.32; brow.scale.z *= 0.5;
    brow.rotation.z = -dir * n.tilt; brow.position.y = eye.userData.home.y + 0.5 + 0.12 * n.brow + (n.wide - 1) * 0.6;
  }
  p.Mouth.visible = n.my > 0.04; p.Mouth.scale.set(n.mx, Math.max(0.04, n.my), 1);
  p.Smile.scale.x = n.smile;
}
/* ---------- moving ---------- */
// The kitten's solid shape, in game units (10 per model unit).
const catShapes = () => [
  orb(18.5, -2, -4.5, -5.5), orb(18.5, 2, -4.5, -5.5), orb(11, 0, -12.5, 5),                        // body
  orb(16, -3, 4.2, 8).setDensity(0.7), orb(16, 3, 4.2, 8).setDensity(0.7), orb(4.6, 0, -1.6, 20),   // head, muzzle
  ...[-1, 1].flatMap(s => [orb(8.5, s * 10.5, -14.5, -3.5), orb(3.5, s * 13.8, 22.5, 7.5),          // haunches, ears
    orb(5, s * 9.8, -19.1, 13).setDensity(4)])];                                                    // paws (the tail is soft)

const newAct = () => ({air: 0, grab: 0, power: 0, dir: new THREE.Vector3(), arm: 0, armSide: 0, hit: null});
// One physics step for everything that tumbles. A sudden change of speed that gravity can't explain means a bump:
// each thing is told how hard (power) and in which direction it hit.
function stepAndFeel(place, things, s) {
  const was = things.map(t => t.body.linvel()); place.step();
  const g = place.gravity;
  things.forEach((t, i) => {
    const a = was[i], b = t.body.linvel(), push = new THREE.Vector3(b.x - a.x - g.x * s, b.y - a.y - g.y * s, b.z - a.z - g.z * s), power = push.length();
    if (power > 0.7) t.bump(power, push.divideScalar(-power));
  });
}
const feelHit = act => (power, towards) => { if (!act.hit || power > act.hit.power) act.hit = {power, towards}; };

/* ---------- turning in the air ---------- */
const held = new THREE.Vector3(), down = new THREE.Vector3(), turnBy = new THREE.Vector3(), extra = new THREE.Vector3(), speed = new THREE.Vector3(), airQ = new THREE.Quaternion();
// Where is it being held up? (Slippery panes at the front and back don't count.)
function support(place, body) {
  let n = 0; held.set(0, 0, 0);
  for (let i = 0; i < body.numColliders(); i++) {
    const c = body.collider(i);
    place.contactPairsWith(c, other => { if (other.friction() > 0) place.contactPair(c, other, m => { for (let k = 0; k < m.numSolverContacts(); k++) { held.add(m.solverContactPoint(k)); n++; } }); });
  }
  if (n) held.divideScalar(n); return n > 0;
}
// How it leaves its place decides how it turns: it tips away from the side that was still held, keeps rolling the way it was
// moving, and its uneven shape catches the air on the way down. swing: how much the house itself just sped up or slowed.
function airTumble(place, t, s, swing = 0) {
  const body = t.body, p = body.translation();
  if (support(place, body)) { t.air = 0; t.off = t.off || new THREE.Vector3(); t.off.copy(held).sub(p); return; }
  t.air += s; const g = place.gravity; down.set(g.x, g.y, g.z); if (down.length() < 1) return; down.normalize();
  const v = body.linvel(), w = body.angvel(); speed.set(v.x, v.y, v.z); turnBy.set(w.x, w.y, w.z);
  if (t.off && t.air >= 0.03 && t.air - s < 0.03) {
    turnBy.add(extra.copy(down).cross(t.off).multiplyScalar(12));
    const along = speed.clone().addScaledVector(down, -speed.dot(down)); turnBy.add(along.cross(down).multiplyScalar(0.55 / t.size));
  }
  extra.set(...t.arm).applyQuaternion(airQ.copy(body.rotation())).cross(speed).multiplyScalar(-4 * speed.length() * s); turnBy.add(extra);
  turnBy.z += swing * 0.12;
  turnBy.clampLength(0, 9); body.setAngvel({x: turnBy.x, y: turnBy.y, z: turnBy.z}, true);
}function touching(place, body) {
  let yes = false;
  for (let i = 0; i < body.numColliders() && !yes; i++) {
    const c = body.collider(i);
    place.contactPairsWith(c, other => place.contactPair(c, other, m => { if (m.numContacts() > 0) yes = true; }));
  }
  return yes;
}
const turned = new THREE.Quaternion();
// Paws, tail, head and face for this frame. s: seconds since the last frame. size: model scale. rest: face when nothing happens.
function animateCat(model, act, place, body, time, s, size, unit, room, {won = false, rest = 'calm', fly = 'worried', asleep = false, lost = false} = {}) {
  const p = model.userData.parts, ease = 1 - Math.exp(-s * 16);
  act.air = touching(place, body) ? 0 : act.air + s;
  if (act.hit) {
    if (act.hit.power > act.power || act.grab <= 0) {
      act.power = act.hit.power; act.grab = 0.35 + Math.min(0.4, act.hit.power * 0.1);
      act.dir.copy(act.hit.towards).applyQuaternion(turned.copy(body.rotation()).invert());   // as the kitten sees it
    }
    if (act.hit.power > 1.2 && model.userData.voice && !won) {      // only in the game: the menu has music alone
      const side = body.translation().x * 0.4, hard = act.hit.power > 2.6;
      Sound.bump('paws', act.hit.power, side); if (hard || Math.random() < 0.5) Sound.cat(hard ? 'angry' : 'soft', 0.8, side);
    }    act.hit = null;
  }
  act.grab = Math.max(0, act.grab - s);
  if (model.userData.voice && !won && !lost && act.air >= 0.5 && act.air - s < 0.5) Sound.cat('worry', 0.8);      // a long fall
  act.sleepy = (act.sleepy || 0) + ((asleep ? 1 : 0) - (act.sleepy || 0)) * (1 - Math.exp(-s * 3));
  const falling = act.air > 0.12, grabbing = act.grab > 0 && !won, d = act.dir;
  let reach = 0, side = 0, paddle = 0;           // paws: reach for what was hit, paddle in the air, or rest
  if (grabbing) {
    reach = -Math.max(-0.5, Math.min(2.5, Math.atan2(d.z, -d.y))) - 0.2; side = d.x * 0.7; paddle = 0.22 * Math.sin(time * 34);
  } else if (falling && !won) { reach = -0.95; paddle = 0.65 * Math.sin(time * 15); }
  act.arm += (reach - act.arm) * ease; act.armSide += (side - act.armSide) * ease;
  p.ArmL.rotation.x = act.arm + paddle; p.ArmR.rotation.x = act.arm - paddle;
  const open = falling && !grabbing ? 0.4 : 0;
  p.ArmL.rotation.z += (act.armSide - open - p.ArmL.rotation.z) * ease; p.ArmR.rotation.z += (act.armSide + open - p.ArmR.rotation.z) * ease;
  // head looks at what it hit; tail waves faster in the air
  p.Head.rotation.y += ((grabbing ? d.x * 0.35 : 0) - p.Head.rotation.y) * ease;
  p.Head.rotation.x += ((grabbing ? -d.y * 0.18 : falling ? -0.1 : 0.03 * Math.sin(time * 2)) - p.Head.rotation.x) * ease;
  // asleep: head down on its paws, breathing slowly
  const nap = act.sleepy, breath = Math.sin(time * 1.9) * nap, home = p.Head.userData.home = p.Head.userData.home || p.Head.position.clone();
  p.Head.position.set(home.x, home.y - 0.34 * nap + 0.02 * breath, home.z + 0.14 * nap);
  if (nap > 0.01) { p.Head.rotation.x += (0.3 - p.Head.rotation.x) * nap * ease; p.Head.rotation.z = 0.1 * nap; p.ArmL.rotation.x = p.ArmR.rotation.x = -0.5 * nap; } else p.Head.rotation.z = 0;
  swingEars(model, act, place, body, s);
  swingTail(model, act, place, body, time, s, unit, room, (falling ? 0.5 : 0.75 * (1 - 0.7 * nap)) * Math.sin(time * (falling ? 9 : 2.4 - 1.4 * nap)));
  // a soft squash right after a bump
  const squash = grabbing ? Math.min(0.14, act.power * 0.04) * Math.max(0, Math.sin(act.grab * 16)) : 0;
  model.scale.set(size * (1 + squash * 0.5 + 0.04 * nap + 0.012 * breath), size * (1 - squash - 0.06 * nap + 0.022 * breath), size * (1 + squash * 0.5 + 0.02 * nap));
  face(model, asleep ? 'sleep' : won ? 'happy' : lost ? 'shock' : grabbing && act.power > 1.2 ? (act.power > 2.2 ? 'shock' : 'worried') : falling ? fly : rest, s, time, grabbing ? {x: d.x, y: d.y} : null);
}
