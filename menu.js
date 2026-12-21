/* Tumble Paws: the 3D start menu, and the Settings / How to play cards. The kitten itself is in cat.js.
   Loaded after the main script in index.html and shares its names (THREE, renderer, reset, setMode...). */

// Pictures behind each screen. won is not used.
const ART = {start: 'art/start.jpg', settings: 'art/settings.jpg', how: 'art/how.jpg', won: 'art/won.jpg', retry: 'art/retry.jpg'};
const FONT_FILE = 'https://cdn.jsdelivr.net/npm/@fontsource/nunito@5.0.0/files/nunito-latin-900-normal.woff';

/* ---------- menu scene: the screen is 100 units high ---------- */
const menuScene = new THREE.Scene();
const menuCamera = new THREE.PerspectiveCamera(30, 1, 10, 1000);
menuCamera.position.z = 50 / Math.tan(Math.PI / 12);
menuScene.add(new THREE.HemisphereLight('#fff6ea', '#c08a76', 0.86));
const menuSun = new THREE.DirectionalLight('#ffedd2', 0.5);
menuSun.position.set(-50, 90, 110); menuSun.castShadow = true;
menuSun.shadow.mapSize.set(2048, 1024); menuSun.shadow.bias = -0.002;
Object.assign(menuSun.shadow.camera, {left: -130, right: 130, top: 80, bottom: -80, near: 10, far: 320});
menuScene.add(menuSun);
// the painted room's own light: the lamp on the right, and the evening sky from the window behind
const lampLight = new THREE.PointLight('#ffab4d', 0.75, 190, 1.4); lampLight.position.set(88, -8, -2); menuScene.add(lampLight);
const skyLight = new THREE.DirectionalLight('#c3a6ff', 0.4); skyLight.position.set(10, 50, -90); menuScene.add(skyLight);
// The title and buttons are drawn on their own sheet in front, so the room and the kitten behind can be blurred (see style).
const frontScene = new THREE.Scene(), frontRenderer = new THREE.WebGLRenderer({antialias: true, alpha: true});
document.getElementById('front').append(frontRenderer.domElement);
frontScene.add(new THREE.HemisphereLight('#fff6ea', '#c08a76', 0.86));
const frontSun = new THREE.DirectionalLight('#ffedd2', 0.5); frontSun.position.set(-50, 90, 110); frontScene.add(frontSun);
const menuFit = new THREE.Group(); frontScene.add(menuFit);     // shrinks together on narrow screens

// The kitten's space: behind the title and buttons, in front of the painted wall.
const FLOOR = -45, TOP = 56, BACK = -37, FRONT = -8, MU = 0.025, CAT_SIZE = 5;
let menuCat, catShade, menuWorld, menuBody, menuAct, menuThing, menuRoom, flipping = 0, restFor = 1.2, idle = 0, faceWay = 0, seen = 0, menuSteps = 0;
const pull = new THREE.Vector2(0, -1), pullGoal = new THREE.Vector2(0, -1), keys = {};   // which way is down on the screen
const titleLetters = [], menuButtons = [];
// invisible wall and floor that only show shadows, so the kitten sits inside the painted room
for (const [h, y, z, lying, opacity] of [[130, 18, BACK - 1, 0, 0.3], [60, FLOOR, BACK + 29, -Math.PI / 2, 0.4]]) {
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(330, h), new THREE.ShadowMaterial({opacity, color: '#3a1420', transparent: true}));
  catcher.position.set(0, y, z); catcher.rotation.x = lying; catcher.receiveShadow = true; menuScene.add(catcher);
}
let dot = null;
function softDot() {                     // a round shadow that fades out
  return dot = dot || painted(128, 128, g => {
    const f = g.createRadialGradient(64, 64, 4, 64, 64, 62); f.addColorStop(0, '#4a1610'); f.addColorStop(0.45, 'rgba(74,22,16,.75)'); f.addColorStop(1, 'rgba(74,22,16,0)');
    g.fillStyle = f; g.fillRect(0, 0, 128, 128);
  }).map;
}
function roundedSlab(parent, w, h, d, r, color, x, y, z) {
  const b = Math.min(1.2, d / 2.5), a = w / 2 - b, c = h / 2 - b, s = new THREE.Shape(); r -= b;
  s.absarc(a - r, c - r, r, 0, Math.PI / 2); s.absarc(-a + r, c - r, r, Math.PI / 2, Math.PI);
  s.absarc(-a + r, -c + r, r, Math.PI, Math.PI * 1.5); s.absarc(a - r, -c + r, r, Math.PI * 1.5, Math.PI * 2);
  const geo = new THREE.ExtrudeGeometry(s, {depth: d - 2 * b, bevelThickness: b, bevelSize: b, bevelSegments: 5, curveSegments: 10});
  geo.center(); return add(parent, geo, color, x, y, z, 0.45);
}
// The name sits on a rounded chip. Nothing here casts or catches shadows, so the letters stay clean.
function buildTitle(font) {
  const chip = new THREE.Group(), size = 11.2, text = 'Tumble Paws', k = size / font.data.resolution;
  chip.position.set(0, 21, 4); menuFit.add(chip);
  roundedSlab(chip, 126, 30, 6, 14.5, '#e09a55', 0, 0, -3.2); roundedSlab(chip, 120, 24, 5, 11.8, '#fff7e8', 0, 0, 0);
  const wide = [...text].reduce((sum, ch) => sum + font.data.glyphs[ch].ha * k + 0.8, 0);
  let x = -wide / 2;
  [...text].forEach((ch, i) => {
    const step = font.data.glyphs[ch].ha * k + 0.8;
    if (ch !== ' ') {
      const geo = new THREE.TextGeometry(ch, {font, size, height: 2.2, curveSegments: 6, bevelEnabled: true, bevelSize: 0.3, bevelThickness: 0.7, bevelSegments: 4});
      geo.translate(-step / 2 + 0.4, -size * 0.5, 0);
      const colors = i < 6 ? ['#d23c26', '#a82a1a'] : ['#e0651a', '#b04808'], letter = add(chip, geo, colors.map(c => mat(c, 0.4)), x + step / 2, 0, 3);
      letter.userData.i = i; titleLetters.push(letter);
    }
    x += step;
  });
  chip.traverse(o => { o.castShadow = o.receiveShadow = false; });
}function buildButton(font, id, label, icon, x, w, h, top, side, ink, y = -10) {
  const g = new THREE.Group(), cap = new THREE.Group(); g.position.set(x, y, 4); g.add(cap); menuFit.add(g);
  roundedSlab(g, w, h, 5, h * 0.42, side, 0, -1.5, -3.4);
  roundedSlab(cap, w, h, 5, h * 0.42, top, 0, 0, 0);
  const size = h * 0.285, words = new THREE.TextGeometry(label, {font, size, height: 1, curveSegments: 5, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.2, bevelSegments: 2});
  words.computeBoundingBox();
  const textWide = words.boundingBox.max.x - words.boundingBox.min.x, gap = size * 0.65, all = textWide + gap + size * 1.35;
  words.translate(-all / 2 + size * 1.35 + gap - words.boundingBox.min.x, -size * 0.5, 2.4); add(cap, words, ink, 0, 0, 0, 0.5);
  const pic = new THREE.ExtrudeGeometry(icon(size * 0.68), {depth: 1, bevelSize: 0.12, bevelThickness: 0.25, bevelSegments: 2, curveSegments: 8});
  add(cap, pic, ink, -all / 2 + size * 0.68, 0, 2.4, 0.5);
  // a soft shadow of its own, instead of one thrown across the room
  g.traverse(o => { o.castShadow = o.receiveShadow = false; });
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.2, h * 1.75), new THREE.MeshBasicMaterial({map: softDot(), transparent: true, opacity: 0.5, depthWrite: false}));
  shade.position.set(0.8, -h * 0.22, -6.2); g.add(shade);
  const hit = document.createElement('button');
  hit.className = 'hit'; hit.type = 'button'; hit.textContent = label; hit.dataset.id = id;
  for (const [on, off] of [['pointerdown', 'pointerup'], ['', 'pointerleave'], ['', 'pointercancel']]) {
    if (on) hit.addEventListener(on, () => { hit.held = true; });
    hit.addEventListener(off, () => { hit.held = false; });
  }
  document.getElementById('menu').append(hit);
  menuButtons.push({g, cap, w, h, hit, down: 0});
}
const ICONS = {
  play(r) { const s = new THREE.Shape(); s.moveTo(-r * 0.7, -r); s.lineTo(r, 0); s.lineTo(-r * 0.7, r); s.closePath(); return s; },
  gear(r) {
    const s = new THREE.Shape();
    for (let i = 0; i < 32; i++) {
      const a = i / 32 * Math.PI * 2, d = i % 4 < 2 ? r * 1.08 : r * 0.78;
      s[i ? 'lineTo' : 'moveTo'](d * Math.cos(a), d * Math.sin(a));
    }
    s.closePath(); const hole = new THREE.Path(); hole.absarc(0, 0, r * 0.36, 0, Math.PI * 2, true); s.holes.push(hole); return s;
  },
  statue(r) {                            // an animal's head on a foot
    const s = new THREE.Shape(); [[-0.75, -1], [0.75, -1], [0.75, -0.65], [0.35, -0.5], [0.35, -0.2], [0.72, 0.1], [0.72, 1], [0.3, 0.65], [-0.3, 0.65], [-0.72, 1], [-0.72, 0.1], [-0.35, -0.2], [-0.35, -0.5], [-0.75, -0.65]].forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x * r, y * r)); s.closePath(); return s;
  },
  paw(r) {
    const spot = (x, y, a, b, turn = 0) => { const s = new THREE.Shape(); s.absellipse(x * r, y * r, a * r, b * r, 0, Math.PI * 2, false, turn); return s; };
    return [spot(0, -0.38, 0.6, 0.48), spot(-0.75, 0.2, 0.22, 0.3, 0.4), spot(-0.28, 0.65, 0.23, 0.32, 0.1), spot(0.28, 0.65, 0.23, 0.32, -0.1), spot(0.75, 0.2, 0.22, 0.3, -0.4)];
  }
};

function buildMenu(font, catSource) {
  buildTitle(font);
  buildButton(font, 'settings', 'Settings', ICONS.gear, -52, 48, 13, '#fff6e6', '#c98f66', '#4a2740');
  buildButton(font, 'start', 'Start', ICONS.play, 0, 46, 16, '#d84a30', '#8c2a28', '#fffaf0');
  buildButton(font, 'how', 'How to play', ICONS.paw, 52, 48, 13, '#fff6e6', '#c98f66', '#4a2740');
  buildButton(font, 'statues', 'Collectibles', ICONS.statue, 0, 46, 12, '#fff6e6', '#c98f66', '#4a2740', -28);      // simple, until the look session's design
  menuCat = makeCat(catSource); menuScene.add(menuCat);
  catShade = new THREE.Mesh(new THREE.PlaneGeometry(34, 32), new THREE.MeshBasicMaterial({map: softDot(), transparent: true, depthWrite: false}));
  catShade.rotation.x = -Math.PI / 2; menuScene.add(catShade);
  resizeMenu();
}
// Walls at the edges of this screen, so the kitten always stays in view.
function buildMenuRoom() {
  const at0 = menuBody ? menuBody.translation() : null, T = 60, box = (w, h, d, x, y, z) =>
    R.ColliderDesc.cuboid(w / 2 * MU, h / 2 * MU, d / 2 * MU).setTranslation(x * MU, y * MU, z * MU).setFriction(0.25).setRestitution(0.35);
  if (menuWorld) menuWorld.free();
  menuWorld = new R.World({x: 0, y: -10, z: 0}); menuWorld.timestep = DT / 1000;
  const side = (menuCamera.position.z - (BACK + FRONT) / 2) * Math.tan(Math.PI / 12) * menuCamera.aspect, high = TOP - FLOOR, mid = (TOP + FLOOR) / 2, deep = FRONT - BACK, midZ = (FRONT + BACK) / 2;
  const shell = menuWorld.createRigidBody(R.RigidBodyDesc.fixed());
  for (const b of [[side * 2 + 200, T, deep + 100, 0, FLOOR - T / 2, midZ], [side * 2 + 200, T, deep + 100, 0, TOP + T / 2, midZ],
    [T, high + 100, deep + 100, -side - T / 2, mid, midZ], [T, high + 100, deep + 100, side + T / 2, mid, midZ],
    [side * 2 + 200, high + 100, T, 0, mid, BACK - T / 2], [side * 2 + 200, high + 100, T, 0, mid, FRONT + T / 2]]) {
    const wall = box(...b); if (b[2] === T) wall.setFriction(0).setFrictionCombineRule(R.CoefficientCombineRule.Min);     // front and back are slippery
    menuWorld.createCollider(wall, shell);
  }
  menuBody = menuWorld.createRigidBody(R.RigidBodyDesc.dynamic().setLinearDamping(0.3).setAngularDamping(0.6).setCanSleep(false).setCcdEnabled(true)
    .setTranslation(at0 ? Math.max(-side + 16, Math.min(side - 16, at0.x / MU)) * MU : -0.6, at0 ? at0.y : (FLOOR + 12) * MU, midZ * MU));
  const k = CAT_SIZE * MU / (10 * U);            // the same shape as in the game, at this size
  for (const c of catShapes()) {
    const p = c.translation; menuWorld.createCollider(c.setTranslation(p.x * k, p.y * k, p.z * k).setFriction(0.2).setRestitution(0.35), menuBody).setRadius(c.shape.radius * k);
  }
  menuAct = newAct(); menuThing = {body: menuBody, arm: [0.03, 0.07, -0.09], size: 0.27, air: 0, off: null, bump: feelHit(menuAct)}; flipping = 0;
  menuRoom = {x: [-side * MU, side * MU], y: [FLOOR * MU, TOP * MU], z: [BACK * MU, FRONT * MU]};
}
function resizeMenu() {
  menuCamera.aspect = innerWidth / innerHeight; menuCamera.updateProjectionMatrix();
  frontRenderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); frontRenderer.setSize(innerWidth, innerHeight);
  const k = Math.min(1, menuCamera.aspect / 1.66);
  menuFit.scale.setScalar(k);
  const px = innerHeight / 100 * k * 1.03;                       // the buttons stand slightly in front
  for (const {g, w, h, hit} of menuButtons) {
    Object.assign(hit.style, {width: w * px + 'px', height: (h + 3) * px + 'px',
      left: innerWidth / 2 + (g.position.x - w / 2) * px + 'px', top: innerHeight / 2 - (g.position.y + h / 2) * px + 'px'});
  }
  if (R && menuCat) buildMenuRoom();
}addEventListener('resize', resizeMenu);

/* ---------- tilting the menu ---------- */
// x, y: where the sensor says "up" is on the screen. A phone lying flat pulls only gently.
function tiltMenu(x, y) {
  pullGoal.set(-x, -y).multiplyScalar(1.4 / 9.8);
  if (Math.hypot(x, y) < 2.5) pullGoal.y -= 0.3;
  pullGoal.clampLength(0, 1.2);
}
// On a PC, the arrow keys stand in for tilting.
for (const type of ['keydown', 'keyup']) addEventListener(type, e => {
  if (screenNow !== 'menu' || !e.key.startsWith('Arrow')) return;
  keys[e.key] = type === 'keydown';
  const a = (keys.ArrowRight ? 1.1 : 0) - (keys.ArrowLeft ? 1.1 : 0) + (keys.ArrowUp ? Math.PI : 0); pullGoal.set(Math.sin(a), -Math.cos(a));
});
const aim = new THREE.Quaternion(), now = new THREE.Quaternion(), spinZ = new THREE.Quaternion(), AXIS_Y = new THREE.Vector3(0, 1, 0), AXIS_Z = new THREE.Vector3(0, 0, 1);
function stepMenu(s) {
  pull.lerp(pullGoal, 1 - Math.exp(-s * 8));
  menuWorld.gravity = {x: 10 * pull.x, y: 10 * pull.y, z: 0};
  const v = menuBody.linvel(), w = menuBody.angvel(), fast = Math.hypot(v.x, v.y, v.z), up = pull.length() > 0.2 ? Math.atan2(pull.x, -pull.y) : 0;
  // find its feet again: strongly when slow, loosely while it tumbles
  aim.copy(spinZ.setFromAxisAngle(AXIS_Z, up)).multiply(now.setFromAxisAngle(AXIS_Y, faceWay));
  aim.multiply(now.copy(menuBody.rotation()).invert()); if (aim.w < 0) aim.set(-aim.x, -aim.y, -aim.z, -aim.w);
  flipping = flipping > 0 && (flipping > 0.5 || menuThing.air > 0) ? flipping - s : 0;
  const flying = menuThing.air > 0.05, strong = flipping ? 0 : flying ? 2.5 : fast < 0.9 ? 90 : 9, calm = flipping ? 0 : flying ? 0.3 : fast < 0.9 ? 9 : 0.6;
  menuBody.setAngvel({x: w.x + (aim.x * 2 * strong - w.x * calm) * s, y: w.y + (aim.y * 2 * strong - w.y * calm) * s, z: w.z + (aim.z * 2 * strong - w.z * calm) * s}, true);
  // after a short rest it hops along the floor by itself
  idle = fast < 0.25 && menuAct.air < 0.1 ? idle + s : 0;
  if (idle > restFor) {
    idle = 0; restFor = 1 + Math.random() * 2.4; const x = menuBody.translation().x / MU, way = Math.abs(x) > 45 ? -Math.sign(x) : Math.random() < 0.5 ? -1 : 1, go = 0.5 + Math.random() * 0.9, high = 2 + Math.random() * 0.8;
    const c = Math.cos(up), n = Math.sin(up); faceWay = way * 0.7;
    const flip = Math.random() < 0.3, jump = flip ? 3.1 : high;                                   // now and then a whole somersault
    menuBody.setLinvel({x: way * go * c - jump * n, y: way * go * n + jump * c, z: 0}, true);
    if (flip) { flipping = 0.62; const q = now.copy(menuBody.rotation()), axis = new THREE.Vector3(-12, 0, 0).applyQuaternion(q); menuBody.setAngvel({x: axis.x, y: axis.y, z: axis.z}, true); }
  }
  stepAndFeel(menuWorld, [menuThing], s);
  if (!flipping) airTumble(menuWorld, menuThing, s); else support(menuWorld, menuBody) ? menuThing.air = 0 : menuThing.air += s;
}
function drawMenu(ms) {
  const time = ms / 1000, s = Math.min(0.05, Math.max(0, time - seen)); seen = time;
  for (menuSteps += s; menuSteps >= DT / 1000; menuSteps -= DT / 1000) stepMenu(DT / 1000);
  menuCat.position.copy(menuBody.translation()).divideScalar(MU); menuCat.quaternion.copy(menuBody.rotation());
  animateCat(menuCat, menuAct, menuWorld, menuBody, time, s, CAT_SIZE, CAT_SIZE * MU, menuRoom, {fly: 'happy'});
  const lift = Math.max(0, Math.min(1, (menuCat.position.y - FLOOR - 11) / 45));
  catShade.position.set(menuCat.position.x, FLOOR + 0.2, menuCat.position.z); catShade.scale.setScalar(1 - 0.4 * lift); catShade.material.opacity = 0.9 * (1 - lift);
  for (const l of titleLetters) l.position.y = Math.max(0, Math.sin(time * 1.8 - l.userData.i * 0.4)) ** 8 * 1.3;
  for (const b of menuButtons) {
    b.down += ((b.hit.held ? 1 : 0) - b.down) * 0.35;
    b.cap.position.set(0, -1.3 * b.down, -2.4 * b.down);
    const over = b.hit.matches(':hover, :focus-visible') ? 1.04 : 1, beat = b.hit.dataset.id === 'start' ? 1 + 0.018 * Math.sin(time * 3) : 1;
    b.g.scale.setScalar(b.g.scale.x + (over * beat - b.g.scale.x) * 0.2);
  }
  renderer.render(menuScene, menuCamera); frontRenderer.render(frontScene, menuCamera);
}
/* ---------- moving between screens ---------- */
const firstLevel = Math.max(0, Math.min(LEVELS.length, +new URLSearchParams(location.search).get('level') || 1) - 1);      // ?level=2 starts there, for testing
// Funny excuses, one for each way to lose (chosen by the user)
const EXCUSES = {
  window: ['Just checking the weather!', 'Soft landing. The kitten is fine.'], spider: ['Eight legs? No, thank you!', 'The kitten only wanted to say hello.'], cactus: ['That was not a cushion!', 'Ouch. Tiny ouch.'],
  vacuum: ['Free ride, bad driver!', 'The kitten is dusty, but fine.'], box: ['Surprise! Not funny.', 'The mouse said boo first.'], late: ['Fashionably late!', 'The bed fell asleep without you.']
};
let openCard = null, cardCameFrom = null, askedForTilt = false;
function askForTilt() {
  if (askedForTilt || !window.DeviceMotionEvent || !DeviceMotionEvent.requestPermission) return;
  askedForTilt = true; DeviceMotionEvent.requestPermission().catch(() => {});
}
// Every way to lose has its own picture; the window has the first one.
const retryPicture = reason => reason && reason !== 'window' ? `art/retry-${reason}.jpg` : ART.retry;
function showScreen(name) {
  screenNow = name; document.body.dataset.screen = name; delete document.body.dataset.done; delete document.body.dataset.intro;
  Sound.purr(false); Sound.music(name === 'play' ? 'music-play' : 'music-menu');
  if (name === 'play') { reset(); welcome(); }
  Gifts.enter(name); Statues.enter(name);
  if (name === 'levels') Select.show();
  if (name === 'menu') document.getElementById('all-stars').textContent = Gifts.total();
  if (name === 'retry') {
    const [title, small] = EXCUSES[why] || EXCUSES.window; document.getElementById('retry-title').textContent = title; document.getElementById('retry-small').textContent = small; document.body.dataset.why = why || 'window'; document.getElementById('retry-art').style.backgroundImage = `url("${retryPicture(why)}")`; Sound.ui('oops'); setTimeout(() => { if (screenNow === 'retry') Sound.cat('sad', 0.9); }, 900); document.getElementById('again').focus({preventScroll: true}); }
}
// The level is won: chip, stars and the three symbol buttons.
function showWin() {
  const last = !LEVELS[level + 1], s = document.getElementById('won-stars');
  s.innerHTML = '★'.repeat(stars) + '<i>' + '★'.repeat(3 - stars) + '</i>'; s.setAttribute('aria-label', stars + ' of 3 stars');
  document.getElementById('won-time').textContent = elapsed.toFixed(1) + ' seconds' + (statueTaken ? '. New statue!' : '') + (last ? '. More levels soon!' : '');
  document.getElementById('won-next').disabled = last; document.body.dataset.done = '1';
  document.getElementById(last ? 'won-again' : 'won-next').focus({preventScroll: true});
}
// a gift that waits comes first (present.js)
document.getElementById('won-again').onclick = () => Gifts.first(() => showScreen('play'));
document.getElementById('won-home').onclick = () => Gifts.first(() => showScreen('menu'));
document.getElementById('won-next').onclick = () => Gifts.first(() => { level++; showScreen('play'); });
document.getElementById('again').onclick = () => showScreen('play');
document.getElementById('retry-home').onclick = () => showScreen('menu');
// the sound switches in Settings
document.querySelectorAll('[data-sound]').forEach(b => {
  const key = b.dataset.sound, show = () => b.setAttribute('aria-checked', Sound.on[key]); show();
  b.onclick = () => { Sound.set(key, !Sound.on[key]); show(); };
});
addEventListener('click', e => { if (screenNow !== 'menu' && screenNow !== 'levels' && !paused && e.target.closest('button')) Sound.ui('pop', 0.6); }, true);      // the menu and the level select have music only
function showCard(id) {
  cardCameFrom = document.activeElement; openCard = document.getElementById(id); openCard.hidden = false; paused = true;
  openCard.querySelector('.close').focus({preventScroll: true});
}
function closeCard() {
  if (!openCard) return;
  openCard.hidden = true; openCard = null; paused = false;
  if (cardCameFrom) cardCameFrom.focus({preventScroll: true});
}
document.getElementById('menu').addEventListener('click', e => {
  const id = e.target.dataset.id;
  askForTilt();                                                  // iPhones only allow this after a tap
  if (id === 'start') { if (firstLevel) { level = firstLevel; showScreen('play'); } else showScreen('levels'); }
  if (id === 'settings') showCard('settings');
  if (id === 'how') showCard('how');
  if (id === 'statues') showScreen('statues');
});
document.getElementById('gear').onclick = () => showCard('settings');
document.getElementById('home').onclick = () => showScreen('menu');
document.querySelectorAll('.card').forEach(c => c.addEventListener('click', e => { if (e.target === c || e.target.closest('.close')) closeCard(); }));
addEventListener('keydown', e => { if (e.key === 'Escape') closeCard(); });
for (const [id, art] of [['art', ART.start], ['settings', ART.settings], ['how', ART.how], ['retry-art', ART.retry]]) document.getElementById(id).style.backgroundImage = `url("${art}")`;

// Loading screen: each part that arrives moves the bar along by its share.
let loaded = 0.2;                        // the page's own scripts are already here
const moveBar = () => { document.getElementById('fill').style.transform = `scaleX(${Math.min(1, loaded)})`; };
const part = (share, promise) => promise.then(x => { loaded += share; moveBar(); return x; });
const picture = url => new Promise(ok => { const i = new Image(); i.onload = i.onerror = ok; i.src = url; });   // a missing picture never blocks the game
async function loadEverything() {
  moveBar();
  const physics = import(RAPIER_URL).then(async lib => { await lib.default.init(); return lib.default; });
  const letters = fetch(FONT_FILE).then(r => { if (!r.ok) throw new Error('font'); return r.arrayBuffer(); });
  const model = new Promise((ok, no) => new THREE.GLTFLoader().load('models/cat.glb', ok, undefined, no));
  const [lib, fontBytes, glb] = await Promise.all([part(0.25, physics), part(0.05, letters), part(0.2, model),
    part(0.1, picture(ART.start)), part(0.05, picture(ART.settings)), part(0.05, picture(ART.how))]);
  const source = glb.scene.getObjectByName('Cat');
  tidyMaterials(source);
  R = lib; buildMenu(new THREE.Font(new THREE.TTFLoader().parse(fontBytes)), source);
  gameCat = makeCat(source); gameCat.scale.setScalar(10); catModel.add(gameCat); gameCat.userData.voice = true;
  gameCat.traverse(o => o.layers.enable(1)); scene.traverse(o => { if (o.isLight) o.layers.enable(1); });      // layer 1: what stays sharp after winning
  await part(0.1, Select.prepare(chapterOf(Progress.next())));
  await modelsReady(); Gifts.use(source); drawMenu(performance.now()); await Gifts.prepare();                                                           // the slow first drawing happens behind the loading screen
  const bar = document.getElementById('fill'), full = () => new DOMMatrix(getComputedStyle(bar).transform).a > 0.99, limit = performance.now() + 3000;
  while ((!full() || performance.now() < 1500) && performance.now() < limit) await new Promise(ok => setTimeout(ok, 50));   // let the bar fill and the shadow turn
  setMode(savedMode()); why = new URLSearchParams(location.search).get('why') || why; const show = new URLSearchParams(location.search).get('show'); showScreen(show === 'retry' || show === 'gifts' || show === 'gift' && Gifts.waiting() ? show : 'menu');   // ?show=retry&why=spider: look at that screen without losing
  for (const reason in EXCUSES) new Image().src = retryPicture(reason);      // fetched now, so that losing shows no empty picture
}
loadEverything().catch(err => { console.error(err); document.getElementById('wait-text').textContent = 'Could not load. Check your internet.'; });
