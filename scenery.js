/* Tumble Paws: light, and the evening sky behind the house. */
/* ---------- light ---------- */
scene.add(new THREE.HemisphereLight('#fff6ea', '#a98a9a', 0.76));
const sun = new THREE.DirectionalLight('#ffe2bb', 0.36);
sun.position.set(-150, 230, 600); sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.002;
Object.assign(sun.shadow.camera, {left: -320, right: 320, top: 320, bottom: -320, near: 50, far: 1200});
scene.add(sun);

/* ---------- the sky: the house floats in a calm evening, with a moon, a few stars and a few clouds ---------- */
// Only `transform` and `opacity` change, so the phone's graphics chip can move things without drawing the sky again.
(function eveningSky() {
  const look = document.createElement('style'), g = document.createElement('div'); g.id = 'evening'; g.setAttribute('aria-hidden', 'true');
  look.textContent = `
#evening{position:fixed;inset:0;background:linear-gradient(#5b4d95,#8267ae 34%,#b083bb 64%,#dfa0b8 88%,#ecb3b4);overflow:hidden;pointer-events:none}
#evening>*{position:absolute}
#evening img{left:0;will-change:transform;animation:sail 90s linear infinite}
#evening svg{right:13%;top:15%;width:13vh;height:13vh;overflow:visible}
#evening i{width:.6vh;height:.6vh;border-radius:50%;background:#fff8e2;animation:twinkle 4s ease-in-out infinite alternate}
@keyframes sail{from{transform:translateX(-100%)}to{transform:translateX(100vw)}}
@keyframes twinkle{from{opacity:.25}to{opacity:.95}}
body[data-screen]:not([data-screen=play]) #evening{display:none}
@media (prefers-reduced-motion:reduce){#evening *{animation:none}#evening img{left:var(--x)}}`;
  // clouds sail from left to right. Each one that leaves on the right comes back from the left at a new height, lower ones bigger.
  const clouds = [['cloud1', 27, 75, 0.2], ['cloud2', 45, 85, 0.82], ['cloud2', 66, 62, 0.3], ['cloud1', 74, 70, 0.75], ['cloud1', 14, 95, 0.55]], wide = y => 13 + y * 0.42;
  const stars = [[5, 22], [12, 52], [17, 17], [24, 38], [27, 10], [72, 9], [77, 34], [84, 55], [93, 40], [69, 24]];
  g.innerHTML = '<svg viewBox="0 0 100 100"><defs><radialGradient id="moonlight"><stop offset="0" stop-color="#fff3d6" stop-opacity=".38"/><stop offset="1" stop-color="#fff3d6" stop-opacity="0"/></radialGradient></defs><circle cx="50" cy="50" r="95" fill="url(#moonlight)"/><path d="M62 8A44 44 0 1 1 8 62A36 36 0 0 0 62 8Z" fill="#fff6df" transform="rotate(-30 50 50)"/></svg>'
    + stars.map(([x, y], i) => `<i style="left:${x}%;top:${y}%;scale:${i % 3 ? 0.7 : 1};animation-duration:${3 + i % 4}s;animation-delay:${-i * 1.3}s"></i>`).join('')
    + clouds.map(([f, y, s, t]) => `<img src="art/${f}.png" alt="" style="--x:${t * 90}%;top:${y}%;width:${wide(y)}%;opacity:.8;animation-duration:${s}s;animation-delay:${-s * t}s">`).join('');
  const sky = [...g.querySelectorAll('img')], heights = clouds.map(c => c[1]);
  sky.forEach((m, i) => m.addEventListener('animationiteration', () => {      // out of sight now: a new height, not close to another cloud
    for (let n = 0; n < 12; n++) { heights[i] = 8 + Math.random() * 70; if (heights.every((h, k) => k === i || Math.abs(h - heights[i]) > 11)) break; }
    m.style.top = heights[i] + '%'; m.style.width = wide(heights[i]) + '%';
  }));
  document.head.append(look); document.getElementById('sky').after(g);
})();
