/* Tumble Paws: the long road behind the level buttons, built in 3D once and kept as a row of pictures.
   Everything is measured in hundredths of the screen height: x runs to the right, y runs up from the bottom edge.
   A chapter can use its own ready-made pictures instead: see `pictures` in chapters.js. */
const Road = (() => {
  const TILES = 5, TILE = 1600 / 9, LONG = TILES * TILE;                // five 16:9 screens next to each other
  const PITCH = 38 * Math.PI / 180, SIN = Math.sin(PITCH), COS = Math.cos(PITCH);
  const near = y => Math.max(0.5, 1.13 - 0.0105 * y);                   // things higher up are further away, so smaller
  const END = LONG - 48;

  /* ---------- the way the road winds ---------- */
  function bend(t) {
    const q = t / 101 * Math.PI * 2 + 2.2, calm = Math.max(0.15, Math.min(1, (END + 20 - t) / 60)), high = (13 + 2.5 * Math.sin(t / 61)) * calm;
    return {x: t + 4.6 * Math.sin(2 * q) * calm, y: 30 + high * Math.cos(q) + 1.5 * Math.sin(t / 37) * calm};      // wide, round bends
  }
  const line = []; let walked = 0;
  for (let t = -40; t <= END; t += 1) {
    const p = bend(t), last = line[line.length - 1]; if (last) walked += Math.hypot(p.x - last.x, p.y - last.y);
    p.at = walked; line.push(p);
  }
  function along(d) { let i = 1; while (i < line.length - 1 && line[i].at < d) i++; const a = line[i - 1], b = line[i], f = Math.max(0, Math.min(1, (d - a.at) / (b.at - a.at))); return {x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f}; }
  // where the buttons stand: evenly spread over the road
  function stops(n) {
    const from = line.find(p => p.x >= 20).at, to = walked - 12;
    return Array.from({length: n}, (_, i) => { const p = along(from + (to - from) * i / (n - 1)); return {...p, k: near(p.y)}; });
  }

  /* ---------- building it ---------- */
  function build(theme) {
    let seed = theme.seed; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = list => list[Math.floor(rnd() * list.length)];
    const land = new THREE.Scene(), ground = (x, y, h = 0) => new THREE.Vector3(x, h, -y / SIN), taken = [];
    const own = []; const keep = o => { own.push(o); return o; };
    const bump = (x, z, n = 0) => Math.sin(x * 1.7 + n) * Math.cos(z * 1.3 - n) * 0.5 + Math.sin(x * 4.1 - z * 3.3 + n * 2) * 0.3 + Math.sin(x * 9.3 + z * 8.1 + n) * 0.2;
    const group = (x, y, size = 1) => { const g = new THREE.Group(); g.position.copy(ground(x, y, hillAt(x, (y + 14) / 74, 0.82, 0))); g.scale.setScalar(near(y) * size); land.add(g); return g; };

    // light
    land.add(new THREE.HemisphereLight('#fff3e8', '#7d7a5c', 0.74));
    const light = new THREE.DirectionalLight('#ffe3bd', 0.5); light.castShadow = true; light.shadow.mapSize.set(4096, 2048); light.shadow.bias = -0.0015; light.shadow.radius = 4;
    Object.assign(light.shadow.camera, {left: -125, right: 125, top: 75, bottom: -75, near: 10, far: 420}); land.add(light, light.target);

    // grass: a flat meadow that rises into hills at the back, and paler hills behind it
    const grass = keep(painted(512, 512, g => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 9000; i++) {
        const x = rnd() * 512, y = rnd() * 512, l = 5 + rnd() * 13; g.strokeStyle = rnd() < 0.5 ? 'rgba(70,105,45,.07)' : 'rgba(255,255,205,.09)'; g.lineWidth = 1 + rnd() * 1.6;
        for (const [a, b] of [[0, 0], [x > 490 ? -512 : 0, y < 22 ? 512 : 0]]) { g.beginPath(); g.moveTo(x + a, y + b); g.quadraticCurveTo(x + a + 2, y + b - l / 2, x + a + (rnd() - 0.5) * 6, y + b - l); g.stroke(); }
      }
    }));
    grass.vertexColors = true; grass.map.wrapS = grass.map.wrapT = THREE.RepeatWrapping; grass.map.anisotropy = 8;
    const hillAt = (x, f, rise, n) => { const s = Math.max(0, (f - rise) / (1 - rise)); return s * s * (3 - 2 * s) * (9 + 6 * Math.sin(x / 47 + n) + 4 * Math.sin(x / 21 + n * 3)); };
    function meadow(y0, y1, rise, tone, n, far) {
      const cols = 260, rows = 46, geo = keep(new THREE.PlaneGeometry(1, 1, cols, rows)), pos = geo.attributes.position, uv = geo.attributes.uv, colors = new Float32Array(pos.count * 3), c = new THREE.Color(), d = new THREE.Color(tone[1]);
      for (let i = 0; i < pos.count; i++) {
        const x = -30 + (i % (cols + 1)) / cols * (LONG + 60), f = 1 - Math.floor(i / (cols + 1)) / rows, y = y0 + (y1 - y0) * f;
        const hill = hillAt(x, f, rise, n);
        pos.setXYZ(i, x, far + hill, -y / SIN); uv.setXY(i, x / 34, y / SIN / 34);
        c.set(tone[0]).lerp(d, Math.max(0, Math.min(1, 0.5 + 0.55 * bump(x / 24, y / 15, n) + (f - 0.5) * 0.3))); c.toArray(colors, i * 3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3)); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, grass); m.receiveShadow = true; land.add(m);
    }
    meadow(58, 74, 0, theme.hills, 2.4, -4); meadow(-14, 60, 0.82, theme.grass, 0, 0);

    // the road: a ribbon of stones with pebbles along both edges
    const stones = keep(painted(512, 512, g => {
      const N = 7, px = g.createImageData(512, 512), at = Array.from({length: N * N}, () => [rnd() * 0.8 + 0.1, rnd() * 0.8 + 0.1, rnd()]), joint = new THREE.Color(theme.road[2]), one = new THREE.Color(theme.road[0]), two = new THREE.Color(theme.road[1]), c = new THREE.Color();
      for (let j = 0; j < 512; j++) for (let i = 0; i < 512; i++) {
        const u = i / 512 * N, v = j / 512 * N; let a = 9, b = 9, tint = 0;
        for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) {
          const gx = Math.floor(u) + p, gy = Math.floor(v) + q, s = at[((gy + N) % N) * N + (gx + N) % N], d = Math.hypot(gx + s[0] - u, gy + s[1] - v);
          if (d < a) { b = a; a = d; tint = s[2]; } else if (d < b) b = d;
        }
        const e = Math.min(1, Math.max(0, (b - a - 0.04) / 0.12)), soft = Math.min(1, (b - a) / 0.55); c.copy(one).lerp(two, tint).multiplyScalar(0.9 + 0.1 * soft).lerp(joint, 1 - e);
        px.data.set([c.r * 255, c.g * 255, c.b * 255, 255], (j * 512 + i) * 4);
      }
      g.putImageData(px, 0, 0);
    }));
    stones.map.wrapS = stones.map.wrapT = THREE.RepeatWrapping; stones.map.anisotropy = 8;
    const at = [], uv = [], index = [], edge = [];
    line.forEach((p, i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], dx = b.x - a.x, dz = -(b.y - a.y) / SIN, l = Math.hypot(dx, dz), w = 9 * near(p.y), nx = -dz / l * w, nz = dx / l * w;
      for (const s of [-1, 1]) { const x = p.x + nx * s, z = -p.y / SIN + nz * s; at.push(x, 0.25, z); uv.push(x / 34, z / 34); edge.push([x, z, p]); }
      if (i) { const n = i * 2; index.push(n - 2, n - 1, n, n, n - 1, n + 1); }
    });
    const ribbon = keep(new THREE.BufferGeometry()); ribbon.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); ribbon.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); ribbon.setIndex(index); ribbon.computeVertexNormals();
    stones.side = THREE.DoubleSide; const way = new THREE.Mesh(ribbon, stones); way.receiveShadow = true; land.add(way);

    /* many small things at once */
    const dummy = new THREE.Object3D(), tint = new THREE.Color();
    function scatter(geo, color, list, shadow = true) {
      const m = new THREE.InstancedMesh(keep(geo), color.isMaterial ? color : keep(new THREE.MeshStandardMaterial({color: '#ffffff', roughness: 0.85})), list.length); m.castShadow = shadow; m.receiveShadow = true;
      list.forEach((o, i) => { dummy.position.set(o.x, o.h || 0, o.z); dummy.rotation.set(o.lean || 0, o.turn || 0, o.side || 0); dummy.scale.set(...o.size); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, tint.set(color.isMaterial ? '#ffffff' : o.color || color)); });
      m.frustumCulled = false; land.add(m);
    }
    scatter(new THREE.SphereGeometry(1, 14, 10), '#e0b48c', edge.filter((_, i) => i % 5 < 2 && rnd() < 0.85).map(([x, z, p]) => { const r = near(p.y) * (1.1 + rnd() * 1.1); return {x: x + rnd() - 0.5, z: z + rnd() - 0.5, h: r * 0.2, turn: rnd() * 6, size: [r * 1.25, r * 0.72, r], color: pick(['#dfb28a', '#e9c29c', '#cf9f7c', '#e3b79a'])}; }));

    // room for something w wide and h high with its foot at x, y? It may never hide the road or a button.
    function free(x, y, w, h, gap = 1) {
      const k = near(y), half = w / 2 * k, top = y + h * k * COS;
      for (const p of line) { const r = 8.5 * near(p.y); if (Math.abs(p.x - x) < half + r && p.y > y - r * 0.8 && p.y < top + 6) return false; }
      if (taken.some(o => (o.h || h > 22) && Math.abs(o.x - x) < (o.w + half) * 0.92 && y < o.y + (o.h || 10) * 0.8 && top > o.y - 4)) return false;      // never in front of a house, nor a house in front of anything
      return !taken.some(o => Math.abs(o.x - x) < (o.w + half) * gap && Math.abs(o.y - y) < 3 + (o.w + half) * 0.3 * gap);
    }
    const take = (x, y, w, h = 0) => taken.push({x, y, w: w / 2 * near(y), h: h > 22 ? h * near(y) * COS : 0});
    function place(count, w, h, [y0, y1], make, gap = 1) {
      for (let n = 0, tries = 0; n < count && tries < count * 60; tries++) {
        const x = -8 + rnd() * (LONG + 16), y = y0 + rnd() * (y1 - y0); if (!free(x, y, w, h, gap)) continue;
        take(x, y, w, h); make(group(x, y), x, y); n++;
      }
    }

    /* ---------- things in the landscape ---------- */
    const crowns = colors2 => [0, 1, 2].map(n => {
      const geo = keep(new THREE.SphereGeometry(1, 56, 40)), pos = geo.attributes.position, v = new THREE.Vector3(), colors = new Float32Array(pos.count * 3), c = new THREE.Color(), dark = new THREE.Color(colors2[0]), pale = new THREE.Color(colors2[1]);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).normalize(); const big = bump(v.x * 1.6 + v.z, v.y * 1.7, n * 5), small = Math.sin(v.x * 17 + n) * Math.sin(v.y * 19 + v.z * 7) * Math.cos(v.z * 18 - n), q = 1 + big * 0.13 + small * 0.07;
        pos.setXYZ(i, v.x * q, v.y * q, v.z * q); c.copy(dark).lerp(pale, Math.max(0, Math.min(1, 0.42 + v.y * 0.34 + small * 0.75))).toArray(colors, i * 3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3)); geo.computeVertexNormals(); return geo;
    });
    const leaves = crowns(theme.leaf), bloom = crowns(theme.bloom); let inBloom = false;
    const leaf = keep(new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.95}));
    const crown = (g, r, x, y, z, sy = 1) => { const m = add(g, pick(inBloom ? bloom : leaves), leaf, x, y, z); m.scale.set(r, r * sy, r); m.rotation.y = rnd() * 6; return m; };
    const bark = '#7a4630', round = o => { o.castShadow = o.receiveShadow = true; return o; };
    function tree(g) {
      const s = 0.85 + rnd() * 0.35; g.scale.multiplyScalar(s); inBloom = rnd() < 0.22; tube(g, 0.9, 1.3, 8, bark, 0, 4, 0);
      crown(g, 5.6, 0, 12.5, 0, 1.12); crown(g, 3.6, 3.2, 9.6, 1.6); crown(g, 3, -3.3, 10, 1.2); inBloom = false;
    }
    function bush(g) { crown(g, 3, 0, 1.6, 0, 0.82); crown(g, 2.1, 2.6, 1.1, 0.7, 0.85); if (rnd() < 0.5) crown(g, 1.8, -2.5, 1, 0.5, 0.85); if (rnd() < 0.5) for (let i = 0; i < 5; i++) ball(g, 0.45, theme.flowers[i % theme.flowers.length], -1.6 + i, 2 + Math.sin(i * 2) * 0.9, 2.5 + Math.cos(i) * 0.3); }
    const glowing = keep(new THREE.MeshBasicMaterial({color: '#fff2a8'})), halo = keep(new THREE.SpriteMaterial({transparent: true, depthWrite: false, opacity: 0.75, map: painted(64, 64, g => { const f = g.createRadialGradient(32, 32, 2, 32, 32, 31); f.addColorStop(0, 'rgba(255,226,130,.75)'); f.addColorStop(0.4, 'rgba(255,205,110,.25)'); f.addColorStop(1, 'rgba(255,200,100,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); }).map}));
    const shine = (g, r, x, y, z) => { const s = new THREE.Sprite(halo); s.position.set(x, y, z + 1.5); s.scale.setScalar(r); g.add(s); };
    function lamp(g) { tube(g, 0.4, 0.6, 12.5, '#8a3f28', 0, 6.2, 0); tube(g, 1, 1.2, 0.8, '#6d2f20', 0, 0.4, 0); tube(g, 1.1, 0.7, 0.7, '#6d2f20', 0, 12.6, 0); ball(g, 1.75, glowing, 0, 14.3, 0, 1, 1.12, 1).castShadow = false; tube(g, 0.5, 1, 0.6, '#6d2f20', 0, 16.4, 0); shine(g, 13, 0, 14.3, 0); }
    function cottage(g, roof, {w = 15, tall = 10, turn = null} = {}) {
      g.rotation.y = turn === null ? (rnd() - 0.5) * 0.5 : turn; const d = 12, wall = pick(['#f5dcbc', '#f7e6cf', '#f3d3b8']);
      soft(g, w, tall, d, wall, 0, tall / 2, 0, 1); soft(g, w + 0.6, 1.4, d + 0.6, '#c9a184', 0, 0.6, 0, 0.5);
      const h = w * 0.62, over = w / 2 + 1.6, gable = new THREE.Shape(); gable.moveTo(-over, 0); gable.quadraticCurveTo(-1.5, h + 0.2, 0, h); gable.quadraticCurveTo(1.5, h + 0.2, over, 0); gable.closePath();
      const geo = new THREE.ExtrudeGeometry(gable, {depth: d + 0.6, bevelThickness: 0.5, bevelSize: 0.5, bevelSegments: 3, curveSegments: 10}); geo.translate(0, tall - 0.4, -d / 2 - 0.3); add(g, geo, roof[1]);
      for (let row = 0; row < 5; row++) {                               // rows of round tiles on the gable
        const y = tall + 0.4 + row * h * 0.17, half = over * (1 - row * 0.185) - 0.6, n = Math.max(2, Math.round(half * 2 / 2)); for (let i = 0; i < n; i++) { const x = -half + i * half * 2 / (n - 1); if (row > 0 && row < 4 && Math.hypot(x, y - tall - h * 0.36) < 2.4) continue; ball(g, 1.2, row % 2 ? roof[1] : roof[0], x, y, d / 2 + 0.9, 1, 0.85, 0.55); }
      }
      ring(g, 1.75, 0.42, '#fff0d8', 0, tall + h * 0.36, d / 2 + 1.2); const eye = ball(g, 1.55, glowing, 0, tall + h * 0.36, d / 2 + 1, 1, 1, 0.2); eye.castShadow = false;
      const arch = (x, y, aw, ah, color, z, depth) => { const s = new THREE.Shape(); s.moveTo(-aw / 2, 0); s.lineTo(aw / 2, 0); s.lineTo(aw / 2, ah - aw / 2); s.absarc(0, ah - aw / 2, aw / 2, 0, Math.PI); s.closePath(); return add(g, new THREE.ExtrudeGeometry(s, {depth, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2}), color, x, y, z); };
      const dx = -w * 0.22, wx = w * 0.22; arch(dx, 0.4, 4.6, 7.4, '#fff0d8', d / 2, 0.15); arch(dx, 0.4, 3.8, 6.9, '#3f8a78', d / 2 + 0.2, 0.3); ball(g, 0.35, '#f6c453', dx + 1.2, 3.4, d / 2 + 0.75); soft(g, 5, 0.7, 2.4, '#e0b48c', dx, 0.35, d / 2 + 1.5, 0.3);
      arch(wx, 2.9, 4.6, 5.3, '#fff0d8', d / 2, 0.2); arch(wx, 3.2, 3.7, 4.6, glowing, d / 2 + 0.25, 0.12).castShadow = false; soft(g, 0.35, 4.4, 0.4, '#fff0d8', wx, 5.4, d / 2 + 0.65, 0.12); soft(g, 3.7, 0.35, 0.4, '#fff0d8', wx, 5.3, d / 2 + 0.65, 0.12);
      soft(g, 5.2, 1.1, 1.5, '#a85a3c', wx, 2.3, d / 2 + 0.9, 0.4); for (let i = 0; i < 6; i++) ball(g, 0.6, i % 2 ? theme.flowers[(i >> 1) % theme.flowers.length] : '#5f9e6e', wx - 2 + i * 0.8, 3.1, d / 2 + 1.1);
      soft(g, 2, 7, 2.2, '#a85a48', w * 0.27, tall + h * 0.62, -1, 0.4); soft(g, 2.7, 0.9, 2.9, '#7d3f37', w * 0.27, tall + h * 0.62 + 3.6, -1, 0.3);
      const smoke = mat('#fff6f2'); [0, 1, 2, 3].forEach(i => { const m = ball(g, 0.7 + i * 0.32, smoke, w * 0.27 + i * 1.6 + 0.3 * Math.sin(i * 3), tall + h * 0.62 + 5.6 + i * 2.4, -1, 1.15, 0.9, 0.9); m.castShadow = m.receiveShadow = false; });
    }
    function fence(g) { const n = 4; for (let i = 0; i < n; i++) { soft(g, 1.1, 5.4, 0.8, '#fff3df', i * 3 - 4.5, 2.7, 0, 0.35); } for (const y of [1.7, 3.8]) soft(g, 11.4, 0.8, 0.5, '#f5e3cb', 0, y, -0.4, 0.25); }
    function windmill(g) {
      add(g, new THREE.CylinderGeometry(4.2, 6, 19, 28), '#f7e6cf', 0, 9.5, 0); for (const y of [5, 11]) ring(g, 5.85 - y * 0.095, 0.35, '#e0a884', 0, y, 0).rotation.x = Math.PI / 2; ball(g, 4.6, '#cc5a68', 0, 19, 0, 1, 0.95, 1); ball(g, 0.9, '#f6c453', 0, 23.6, 0);
      soft(g, 3.6, 6.4, 1.2, '#3f8a78', 0, 3.2, 5.7, 0.5); ring(g, 1.3, 0.35, '#fff0d8', 0, 12, 4.9); ball(g, 1.2, glowing, 0, 12, 4.7, 1, 1, 0.25).castShadow = false;
      const hub = new THREE.Group(); hub.position.set(0, 18, 6); hub.rotation.z = 0.42; g.add(hub); ball(hub, 1.1, '#f6c453', 0, 0, 0.6);
      for (let i = 0; i < 4; i++) { const arm = new THREE.Group(); arm.rotation.z = i * Math.PI / 2; hub.add(arm); soft(arm, 0.7, 12.5, 0.5, '#8a5236', 0, 6.2, 0, 0.2); soft(arm, 3.6, 9, 0.25, '#fff3df', 1.8, 7.6, -0.1, 0.1); for (const y of [4.4, 7.6, 10.8]) soft(arm, 3.6, 0.35, 0.4, '#e0a884', 1.8, y, 0.1, 0.1); }
    }
    function pond(g) {
      const water = keep(new THREE.MeshStandardMaterial({color: '#7fc3d8', roughness: 0.18, emissive: '#2b5a78', emissiveIntensity: 0.25})); const oval = (r, c, h) => { const m = add(g, new THREE.CircleGeometry(r, 48), c, 0, h, 0); m.rotation.x = -Math.PI / 2; m.scale.y = 0.9; m.castShadow = false; return m; };
      oval(11.4, '#cdb58a', 0.1); oval(10.4, water, 0.22); oval(6.4, mat('#93d2e2', 0.2), 0.26).position.x = -1.2;
      for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, r = 0.8 + rnd() * 0.8; ball(g, r, pick(['#dfb28a', '#e9c29c', '#cf9f7c']), 11.2 * Math.cos(a), r * 0.2, 10.2 * Math.sin(a), 1.25, 0.65, 1); }
      for (const [x, z, r] of [[-4, 3, 1.7], [-1, 5.6, 1.3], [5, -3, 1.6], [2.6, -5, 1.1]]) { const m = add(g, new THREE.CylinderGeometry(r, r, 0.2, 24, 1, false, 0.4, 5.6), '#5f9e6e', x, 0.4, z); if (r > 1.4) ball(g, 0.65, '#f6b8c0', x, 0.9, z, 1, 0.8, 1); m.castShadow = false; }
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = s * 10 + i * 0.7 * -s, h = 4 + i % 2 * 1.6; tube(g, 0.14, 0.2, h, '#5f8a4a', x, h / 2, -4 - i * 0.8); tube(g, 0.42, 0.42, 1.5, '#8a5236', x, h, -4 - i * 0.8); }
      const duck = new THREE.Group(); duck.position.set(1.5, 0.5, 1); duck.rotation.y = -0.5; g.add(duck); ball(duck, 1.25, '#fff6e4', 0, 0.5, 0, 1.3, 0.8, 0.9); ball(duck, 0.75, '#fff6e4', 1.2, 1.7, 0); ball(duck, 0.35, '#f08a3c', 1.95, 1.6, 0, 1.3, 0.6, 1); for (const s of [-1, 1]) ball(duck, 0.12, '#3a2030', 1.6, 1.9, s * 0.5);
    }
    function pumpkins(g) { for (const [x, z, r] of [[0, 0, 2.1], [3.6, 1.2, 1.5], [-3.1, 1.6, 1.3]]) { for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; ball(g, r * 0.72, i % 2 ? '#ef8d36' : '#f39c48', x + r * 0.42 * Math.cos(a), r * 0.68, z + r * 0.42 * Math.sin(a), 0.8, 1, 0.8); } tube(g, 0.2, 0.32, r * 0.8, '#5f7a3e', x, r * 1.55, z).rotation.z = 0.25; } }
    function mushrooms(g) { for (const [x, z, r] of [[0, 0, 1.7], [2.5, 0.8, 1.1], [-2.1, 1, 0.9]]) { tube(g, r * 0.34, r * 0.46, r * 1.5, '#fff3df', x, r * 0.7, z); const cap = add(g, new THREE.SphereGeometry(r, 24, 12, 0, 6.3, 0, 1.6), '#d84a30', x, r * 1.25, z); cap.scale.y = 0.8; for (let i = 0; i < 5; i++) { const a = i * 1.3; ball(g, r * 0.16, '#fff3df', x + r * 0.72 * Math.cos(a), r * 1.75, z + r * 0.72 * Math.sin(a), 1, 0.6, 1); } } }
    function signpost(g) { tube(g, 0.4, 0.5, 8, '#8a5236', 0, 4, 0); soft(g, 7, 2.6, 0.7, '#e0a878', 0.8, 6.6, 0.5, 0.4); const paw = ball(g, 0.55, '#8a3f28', 0.6, 6.4, 0.95, 1.1, 0.8, 0.3); for (const s of [-1, 0, 1]) ball(g, 0.24, '#8a3f28', 0.6 + s * 0.55, 7.15 - Math.abs(s) * 0.15, 0.95, 1, 1, 0.4); return paw; }

    const roofs = theme.roofs, set = (x, y, w, make, h) => { take(x, y, w, h); make(group(x, y)); };
    // the end of the road: a home of its own, with a flag
    const last = line[line.length - 1], home = group(last.x + 15, last.y + 2, 1.75); taken.push({x: last.x + 15, y: last.y + 2, w: 19, h: 36}); cottage(home, roofs[0], {w: 18, tall: 11, turn: -0.12});
    tube(home, 0.22, 0.22, 9, '#8a5236', -6, 21.5, 0); const flag = new THREE.Shape(); flag.moveTo(0, 0); flag.quadraticCurveTo(2.5, 1.2, 5.6, -0.4); flag.lineTo(4.4, -1.7); flag.lineTo(5.6, -3.2); flag.quadraticCurveTo(2.5, -1.8, 0, -3); add(home, new THREE.ExtrudeGeometry(flag, {depth: 0.2, bevelEnabled: false}), '#f6c453', -5.8, 25.8, 0);
    for (const [f, w, h, make] of theme.sights.map(([f, kind]) => [f, ...{windmill: [16, 30, windmill], pond: [26, 4, pond]}[kind]])) {      // each big sight stands at the first free spot near its place
      search: for (let d = 0; d < 90; d += 3) for (const s of [1, -1]) for (let y = 8; y < 52; y += 2) { const x = f * LONG + s * d; if (free(x, y, w, h)) { set(x, y, w, make, h); break search; } }
    }
    place(5, 16, 28, [2, 9], g => cottage(g, pick(roofs)), 1.4); place(11, 16, 26, [30, 53], g => cottage(g, pick(roofs)), 1.3);
    for (let d = 58; d < walked - 40; d += 34) look: for (const more of [0, 5, -5, 10, -10]) for (const up of [8.5, 10, 11.5]) {      // lamps on the far side of the road
      const p = along(d + more), k = near(p.y), y = p.y + up * k; if (line.some(q => Math.abs(q.x - p.x) < 9 * near(q.y) && q.y > y - 6.5 * near(q.y) && q.y < y + 22 * k) || taken.some(o => Math.abs(o.x - p.x) < o.w + 2 && Math.abs(o.y - y) < 5)) continue;
      set(p.x, y, 3, lamp); break look;
    }
    place(16, 12, 20, [0, 14], tree, 1.1); place(60, 12, 20, [36, 56], tree); place(16, 12, 20, [14, 38], tree);
    place(12, 12, 7, [3, 50], fence); place(26, 7, 5, [1, 50], bush); place(9, 9, 5, [4, 46], pumpkins); place(9, 7, 4, [4, 46], mushrooms); place(3, 8, 9, [8, 44], signpost);

    // grass tufts and flowers
    const small = (n, h, make) => { for (let i = 0, t = 0; i < n && t < n * 9; t++) { const x = -10 + rnd() * (LONG + 20), y = rnd() * 46, k = near(y); if (line.some(p => Math.abs(p.x - x) < 10 * k && Math.abs(p.y - y) < 7.5 * k) || taken.some(o => Math.abs(o.x - x) < o.w * 0.8 && Math.abs(o.y - y) < 2)) continue; make(x, -y / SIN, k); i++; } };
    const blade = new THREE.ConeGeometry(0.16, 2.4, 4); blade.translate(0, 1.2, 0); const blades = [], petals = [], hearts = [];
    small(900, 2, (x, z, k) => { for (let i = 0; i < 4; i++) { const s = k * (0.6 + rnd() * 0.7); blades.push({x: x + (i - 1.5) * 0.4 * k, z: z + rnd() * 0.5, lean: (rnd() - 0.5) * 0.5, side: (1.5 - i) * 0.28, size: [s, s, s], color: pick(theme.blades)}); } });
    small(330, 2, (x, z, k) => { const c = pick(theme.flowers), s = k * (0.75 + rnd() * 0.5); for (let i = 0; i < 5; i++) { const a = i * 1.257; petals.push({x: x + 0.62 * s * Math.cos(a), z: z + 0.5 * s * Math.sin(a), h: 1.15 * s, size: [0.62 * s, 0.42 * s, 0.62 * s], color: c}); } hearts.push({x, z: z + 0.1, h: 1.4 * s, size: [0.42 * s, 0.36 * s, 0.42 * s], color: '#f6b23c'}); });
    scatter(blade, '#7fa650', blades, false); scatter(new THREE.SphereGeometry(1, 10, 8), '#ffffff', petals); scatter(new THREE.SphereGeometry(1, 10, 8), '#f6b23c', hearts);
    return {land, light, own};
  }

  // Draws the landscape once, as TILES pictures with a see-through sky.
  async function paint(theme, tall) {
    const wide = Math.round(tall * 16 / 9), {land, light, own} = build(theme), maker = new THREE.WebGLRenderer({antialias: true, alpha: true, preserveDrawingBuffer: true});
    maker.setPixelRatio(1); maker.setSize(wide, tall, false); maker.shadowMap.enabled = true; maker.shadowMap.type = THREE.PCFSoftShadowMap;
    const eye = new THREE.OrthographicCamera(-TILE / 2, TILE / 2, 50, -50, 10, 700), mid = -50 / SIN, out = []; eye.rotation.x = -PITCH;
    for (let i = 0; i < TILES; i++) {
      const x = (i + 0.5) * TILE; eye.position.set(x, 300 * SIN, mid + 300 * COS); light.target.position.set(x, 0, mid); light.position.set(x - 70, 170, mid + 110);
      maker.render(land, eye); const c = document.createElement('canvas'); c.width = wide; c.height = tall; c.getContext('2d').drawImage(maker.domElement, 0, 0); out.push(c);
      await new Promise(ok => setTimeout(ok, 0));                          // let the loading screen move on
    }
    land.traverse(o => { if (o.isMesh && o.geometry) o.geometry.dispose(); }); own.forEach(o => { if (o.map) o.map.dispose(); o.dispose(); }); maker.dispose(); maker.forceContextLoss();
    return out;
  }
  return {LONG, TILE, TILES, stops, paint, line};
})();
