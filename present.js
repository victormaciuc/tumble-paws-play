/* Tumble Paws: the gift screen after every 25 stars, and the page with all gifts behind the star total in the menu.
   Load this after gifts.js. Both screens show a kitten on a small round floor in the evening sky, drawn on the front sheet.
   For testing: ?stars=25&show=gift, or ?stars=130&show=gifts. With ?stars nothing about gifts is saved. */
const Gifts = (() => {
  const KEY = 'tumble-paws-gifts', EACH = 25, pretend = new URLSearchParams(location.search).get('stars'), el = id => document.getElementById(id);
  let opened = 0, worn = -1;                       // how many boxes were opened, and which gift the kitten wears (-1: its own collar)
  if (pretend === null) try { const was = JSON.parse(localStorage.getItem(KEY) || '{}'); opened = Math.max(0, Math.min(GIFTS.length, was.opened | 0)); worn = Number.isInteger(was.worn) && was.worn >= 0 && was.worn < opened ? was.worn : -1; } catch (e) { /* not remembered */ }
  function save() { if (pretend === null) try { localStorage.setItem(KEY, JSON.stringify({opened, worn})); } catch (e) { /* not remembered */ } }
  const total = () => pretend === null ? Progress.total() : +pretend || 0, earned = () => Math.min(GIFTS.length, Math.floor(total() / EACH)), waiting = () => opened < earned();

  /* ---------- the little stage ---------- */
  const set = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 1, 2000), stand = new THREE.Group(); set.add(stand, new THREE.HemisphereLight('#fff6ea', '#a98a9a', 0.76));
  const light = new THREE.DirectionalLight('#ffe2bb', 0.45); light.position.set(-90, 160, 170); light.castShadow = true; light.shadow.mapSize.set(1024, 1024); light.shadow.radius = 4; light.shadow.bias = -0.0015;
  Object.assign(light.shadow.camera, {left: -120, right: 120, top: 120, bottom: -120, far: 600}); stand.add(light, light.target);
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(88, 82, 8, 96), new THREE.MeshStandardMaterial({color: '#f3d3a6', roughness: 0.9})); floor.position.y = -4; floor.receiveShadow = true; stand.add(floor);
  let source = null, kitten = null, box = null, present = null, t = -1, seen = 0, idle = 0, glad = 0, then = null, showing = 0;
  function use(cat) { source = cat; dress(); }
  function dress() { for (const c of [gameCat, menuCat, kitten]) if (c) wearGift(c, worn); }
  function build() {                               // made when it is first needed
    if (kitten) return; kitten = makeCat(source); kitten.scale.setScalar(10); stand.add(kitten); wearGift(kitten, worn); box = giftBox(); stand.add(box);
  }
  function fit() {                                 // the page with all gifts keeps its right side free for the cards
    const page = screenNow === 'gifts'; cam.aspect = innerWidth / innerHeight; cam.position.set(0, 70, 410); cam.lookAt(0, 30, 0); cam.updateProjectionMatrix();
    const half = Math.tan(cam.fov * Math.PI / 360) * 412 * cam.aspect; stand.position.x = page ? -half * 0.56 : 0; floor.scale.set(page ? 0.6 : 1, 1, page ? 0.6 : 1);
    box.visible = !page; if (present) present.visible = false; box.position.set(30, 0, 0); kitten.position.set(page ? 0 : -38, 24, 8); kitten.rotation.set(0, page ? 0.15 : 0.35, 0);
  }
  addEventListener('resize', () => { if (kitten && (screenNow === 'gift' || screenNow === 'gifts')) fit(); });

  // Called by showScreen() for every screen.
  function enter(name) {
    const mine = name === 'gift' || name === 'gifts'; frontRenderer.shadowMap.enabled = mine; if (!mine) return;
    frontRenderer.shadowMap.type = renderer.shadowMap.type; build(); seen = idle = glad = 0; fit();
    if (name === 'gifts') { cards(); return; }
    showing = opened; t = -1; if (present) stand.remove(present); present = gift(showing); stand.add(present);
    el('gift-title').textContent = `A gift for ${(showing + 1) * EACH} stars!`; el('gift-name').textContent = 'Tap the box to open it'; say('closed');
    el('gift-open').focus({preventScroll: true});
  }
  const say = step => { el('gift').dataset.step = step; };      // closed, opening, open, worn: which buttons are there
  function draw(ms) { const time = ms / 1000, s = seen ? Math.min(0.05, Math.max(0, time - seen)) : 0; seen = time; frame(s, time); }
  function frame(s, time) {
    idle += s; let mood = 'calm', look = {x: 0.1 * Math.sin(time * 0.7), y: 0};
    if (screenNow === 'gift') {
      look = {x: 0.7, y: t > 1.4 ? 0.5 : 0};
      if (t >= 0) {
        const was = t; t += s; if (t > 1.15) mood = 'happy';
        if (was < 1.15 && t >= 1.15) { Sound.ui('win'); Sound.cat('happy', 1); el('gift-name').textContent = GIFTS[showing].name; }
        if (was < GIFT_OPEN && t >= GIFT_OPEN) { say('open'); el('gift-wear').focus({preventScroll: true}); }
      }
      openGift(box, present, Math.max(0, t));
      if (t < 0) { const k = idle % 2; box.rotation.z = k < 0.7 ? 0.06 * Math.sin(k / 0.7 * Math.PI * 5) * (1 - k / 0.7) : 0; }      // it can hardly wait
      if (el('gift').dataset.step === 'worn') present.visible = false;
    }
    if (glad > 0) { glad -= s; mood = 'happy'; }
    kitten.position.y = 24 + (glad > 0 ? 7 * Math.abs(Math.sin(glad * 5.2)) : 0); face(kitten, mood, s, time, look); frontRenderer.render(set, cam);
  }
  // After winning: first the gift, if one waits, then where the player wanted to go.
  function first(go) { if (!waiting()) { go(); return; } then = go; showScreen('gift'); }
  function goOn() { const go = then || (() => showScreen('menu')); then = null; first(go); }
  function wear(n) { worn = n; save(); dress(); glad = 1.2; }
  el('gift-open').onclick = () => { if (t >= 0) return; t = 0; opened = showing + 1; save(); say('opening'); };
  el('gift-wear').onclick = () => { wear(showing); Sound.cat('happy', 0.9); say('worn'); el('gift-next').focus({preventScroll: true}); };
  el('gift-keep').onclick = el('gift-next').onclick = goOn;

  /* ---------- the page with all gifts ---------- */
  const LOCK = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9.5" rx="2.6"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>', TICK = '<svg class="tick" viewBox="0 0 24 24"><path d="M5 13l4.500 4.500L19 7.500"/></svg>', photos = {};
  function photo(what) {                           // a small picture of a gift, or of the closed box; taken once
    if (photos[what]) return photos[what];
    const w = 300, h = 220, place = new THREE.Scene(), eye = new THREE.PerspectiveCamera(24, w / h, 1, 500), o = what === 'box' ? giftBox() : gift(what), sunny = new THREE.DirectionalLight('#ffe2bb', 0.45), bow = what !== 'box' && GIFTS[what].parts[0].startsWith('bow');
    sunny.position.set(-40, 90, 100); place.add(new THREE.HemisphereLight('#fff6ea', '#a98a9a', 0.82), sunny, o); if (what === 'box') openGift(o, new THREE.Group(), 0);
    const y = what === 'box' ? 20 : bow ? 0 : -3; eye.position.set(0, y + (bow ? 4 : 26), what === 'box' ? 125 : bow ? 52 : 84); eye.lookAt(0, y, 0);
    const ratio = frontRenderer.getPixelRatio(), size = frontRenderer.getSize(new THREE.Vector2()), c = document.createElement('canvas'); c.width = w; c.height = h;
    frontRenderer.setPixelRatio(1); frontRenderer.setSize(w, h, false); frontRenderer.render(place, eye); c.getContext('2d').drawImage(frontRenderer.domElement, 0, 0);
    frontRenderer.setPixelRatio(ratio); frontRenderer.setSize(size.x, size.y); return photos[what] = c.toDataURL();
  }
  function cards() {
    el('gifts-sum').textContent = total();
    el('gift-cards').innerHTML = GIFTS.map((g, i) => {
      const mine = i < opened, ready = i === opened && waiting(), need = (i + 1) * EACH;
      return `<button class="gift-card warm${mine ? i === worn ? ' on' : '' : ready ? ' ready' : ' shut'}" data-n="${i}"${mine ? ` aria-pressed="${i === worn}"` : ''} aria-label="${mine ? g.name : ready ? 'Open your gift' : `Locked: ${need} stars`}">`
        + (mine || ready ? `<img src="${photo(mine ? i : 'box')}" alt="">` : LOCK) + `<span>${mine ? g.name : ready ? 'Open it!' : `${need} <u>★</u>`}</span>${i === worn ? TICK : ''}</button>`;
    }).join('');
    el('gifts-help').textContent = opened ? 'Tap a gift to put it on or take it off' : waiting() ? 'A gift is waiting for you!' : `Your first gift comes with ${EACH} stars`;
  }
  el('gift-cards').addEventListener('click', e => {
    const b = e.target.closest('.gift-card'); if (!b) return; const n = +b.dataset.n;
    if (n < opened) { wear(n === worn ? -1 : n); cards(); el('gift-cards').children[n].focus({preventScroll: true}); }
    else if (n === opened && waiting()) { then = () => showScreen('gifts'); showScreen('gift'); }
    else { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); }
  });
  el('gifts-home').onclick = () => showScreen('menu'); el('star-total').onclick = () => showScreen('gifts');
  addEventListener('keydown', e => { if (e.key === 'Escape' && screenNow === 'gifts') showScreen('menu'); });
  // Called once while the loading screen is still showing. Everything that the gift screen, the page with all gifts and the Collectibles page would otherwise make the first time
  // they open is made now: the kitten, the box, the shader programs, the small pictures. Measured on the PC, the first tap on the gifts page stalled for 137 ms and sent 12 new shader programs.
  let prepareMs = 0;
  async function prepare() {
    const began = performance.now(), pause = () => new Promise(ok => setTimeout(ok, 0));
    try {
      build(); fit(); await pause();
      const spares = [0, 1].map(n => gift(n)); spares.forEach(g => stand.add(g)); openGift(box, spares[0], GIFT_OPEN);      // a collar with its gold charm, and a bow
      frontRenderer.shadowMap.enabled = true; frontRenderer.shadowMap.type = renderer.shadowMap.type; frontRenderer.render(set, cam); frontRenderer.shadowMap.enabled = false;
      spares.forEach(g => stand.remove(g)); openGift(box, spares[0], 0); await pause();
      photo('box'); await pause(); for (const i of new Set([0, 1, ...Array.from({length: opened}, (_, k) => k)])) { photo(i); await pause(); }
      if (typeof Statues !== 'undefined') for (const s of STATUES) if (Progress.statue(s.level)) { Statues.photo(s.kind); await pause(); }
    } catch (e) { console.warn('Preparing the gift pages failed', e); }
    frontRenderer.shadowMap.enabled = false; prepareMs = performance.now() - began;
  }
  return {use, enter, draw, frame, first, total, waiting, prepare, state: () => ({prepareMs: Math.round(prepareMs), opened, worn, earned: earned(), t, step: el('gift').dataset.step})};
})();
