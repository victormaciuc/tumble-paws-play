/* Tumble Paws: the page with the collected animal statues, behind the Collectibles button in the menu. Load this after present.js.
   Which statue is hidden in which level: STATUES in chapters.js. How one looks: statue(kind) in house.js. */
const Statues = (() => {
  const el = id => document.getElementById(id), photos = {}, FOOT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 20.500h12l-1.400-4H7.400zM9 15.200h6l-.8-2.200H9.800z"/></svg>';
  function photo(kind) {                           // a small picture of a statue, taken once
    if (photos[kind]) return photos[kind];
    const w = 300, h = 260, place = new THREE.Scene(), eye = new THREE.PerspectiveCamera(24, w / h, 1, 500), o = statue(kind), sunny = new THREE.DirectionalLight('#ffe2bb', 0.45);
    sunny.position.set(-40, 90, 100); o.rotation.y = -0.35; place.add(new THREE.HemisphereLight('#fff6ea', '#a98a9a', 0.82), sunny, o); eye.position.set(0, 22, 122); eye.lookAt(0, 0, 0);
    const ratio = frontRenderer.getPixelRatio(), size = frontRenderer.getSize(new THREE.Vector2()), c = document.createElement('canvas'); c.width = w; c.height = h;
    frontRenderer.setPixelRatio(1); frontRenderer.setSize(w, h, false); frontRenderer.render(place, eye); c.getContext('2d').drawImage(frontRenderer.domElement, 0, 0);
    frontRenderer.setPixelRatio(ratio); frontRenderer.setSize(size.x, size.y); return photos[kind] = c.toDataURL();
  }
  // Called by showScreen() for every screen.
  function enter(name) {
    if (name !== 'statues') return; const have = STATUES.filter(s => Progress.statue(s.level)).length;
    el('statues-help').textContent = have === STATUES.length ? 'You found them all!' : `${have} of ${STATUES.length} statues found`;
    el('statue-cards').innerHTML = STATUES.map(s => Progress.statue(s.level) ? `<div class="statue-card warm" role="listitem"><img src="${photo(s.kind)}" alt=""><span>${s.name}</span></div>`
      : `<div class="statue-card warm none" role="listitem" aria-label="Not found yet">${FOOT}<b>?</b></div>`).join('');
    el('statues-home').focus({preventScroll: true});
  }
  el('statues-home').onclick = () => showScreen('menu');
  addEventListener('keydown', e => { if (e.key === 'Escape' && screenNow === 'statues') showScreen('menu'); });
  return {enter, photo};
})();
