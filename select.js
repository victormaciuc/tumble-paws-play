/* Tumble Paws: choosing a level. One long road per chapter with 50 buttons, and the page with the 12 chapters. */
const Select = (() => {
  const el = id => document.getElementById(id), root = el('levels'), road = el('road'), land = el('land'), pins = el('pins'), sky = el('lv-sky');
  const svg = (inner, extra = '') => `<svg viewBox="0 0 24 24" ${extra}>${inner}</svg>`, LOCK = svg('<rect x="5" y="11" width="14" height="9.5" rx="2.6"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>');
  const PAW = svg('<ellipse cx="12" cy="16" rx="5" ry="4.2"/><ellipse cx="5.4" cy="11" rx="1.9" ry="2.6"/><ellipse cx="9.4" cy="6.6" rx="2" ry="2.8"/><ellipse cx="14.6" cy="6.6" rx="2" ry="2.8"/><ellipse cx="18.6" cy="11" rx="1.9" ry="2.6"/>', 'class="full"');
  const PICTURES_OF = [svg('<path d="M4 11l8-7 8 7M6 10v10h12V10M10 20v-5h4v5"/>'), PAW, svg('<path d="M6 12.5h12L16.4 20H7.6zM6 12.5a3.4 3.4 0 0 1 1.2-6.4 5 5 0 0 1 9.6 0A3.4 3.4 0 0 1 18 12.5"/>'),
    svg('<circle cx="12" cy="13" r="6.5"/><circle cx="6.6" cy="7" r="2.4"/><circle cx="17.4" cy="7" r="2.4"/><path d="M9.6 12h.01M14.4 12h.01M10.5 15.5q1.5 1.2 3 0"/>'),
    svg('<path d="M2.5 9.5L12 5l9.5 4.5L12 14zM6.5 11.5V16c3 2.4 8 2.4 11 0v-4.5M21.5 9.5V15"/>'), svg('<path d="M12 7c-2.5-2-6-2-8.5-1.2v12.4c2.5-.8 6-.8 8.5 1.2 2.5-2 6-2 8.5-1.2V5.8C18 5 14.5 5 12 7zM12 7v12"/>'),
    svg('<path d="M4 9l8-5 8 5zM6 9v8M10 9v8M14 9v8M18 9v8M4 20h16"/>'), svg('<rect x="6" y="3.5" width="12" height="13.5" rx="3"/><path d="M6 10.5h12M9 13.8h.01M15 13.8h.01M8.5 17L6.5 21M15.5 17l2 4"/>'),
    svg('<path d="M3.5 14h17L18 19.5H6zM12 14V3.5L18 11h-6"/>'), svg('<path d="M12 21v-8M12 17l3-2.5M8 14a4.8 4.8 0 0 1-1.3-9 5.6 5.6 0 0 1 10.6 0A4.8 4.8 0 0 1 16 14z"/>'),
    svg('<path d="M5 20V6h3v2.5h2.5V6h3v2.5H16V6h3v14zM10 20v-4a2 2 0 0 1 4 0v4"/>'), svg('<path d="M12 2.8c3.5 2.5 4.5 6 4.5 9.5l-2 4h-5l-2-4C7.5 8.8 8.5 5.3 12 2.8zM7.5 12.5l-3 3.5v3l4-2.5M16.5 12.5l3 3.5v3l-4-2.5M12 19v2.5"/><circle cx="12" cy="9.8" r="1.6"/>')];
  const lands = {}, stops = Road.stops(PER_CHAPTER), starText = n => '★'.repeat(n) + `<i>${'★'.repeat(3 - n)}</i>`;
  let chapter = 0, hint = 0;

  // the pictures of a chapter's road: drawn once, or ready-made ones
  function prepare(c) {
    const tall = Math.max(900, Math.min(1152, Math.round(innerHeight * (devicePixelRatio || 1)))), info = CHAPTERS[c];
    return lands[c] = lands[c] || (info.pictures ? Promise.all(info.pictures.map(url => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; }))) : Road.paint(info.road || VILLAGE, tall));
  }

  /* ---------- the road ---------- */
  function show(c = chapterOf(Math.min(Progress.next(), PER_CHAPTER * CHAPTERS.length - 1))) {
    chapter = c; closeChapters(); el('lv-sum').textContent = Progress.sum(c);
    prepare(c).then(list => { if (chapter === c && land.dataset.c !== String(c)) { land.replaceChildren(...list); land.dataset.c = c; } });
    const next = Progress.next(); pins.innerHTML = '';
    stops.forEach((p, i) => {
      const n = c * PER_CHAPTER + i, b = document.createElement('button'), won = Progress.stars(n), open = Progress.open(n), ready = open && !!LEVELS[n];
      b.className = 'pin ' + (n === next && ready ? 'now' : ready ? 'open' : 'off'); b.style.cssText = `left:${p.x.toFixed(2)}vh;bottom:${p.y.toFixed(2)}vh;--k:${(0.82 + 0.18 * p.k).toFixed(3)};z-index:${200 - Math.round(p.y)}`;
      b.innerHTML = (open ? `<b>${i + 1}</b>` : LOCK) + (won ? `<span class="stars">${starText(won)}</span>` : '') + (n === next && ready ? `<span class="here">${PAW}</span>` : '');
      b.setAttribute('aria-label', `Level ${i + 1}` + (won ? `, won with ${won} of 3 stars` : ready ? '' : open ? ', coming soon' : ', locked')); b.dataset.n = n; pins.append(b);
    });
    goTo(next, false);
  }
  const unit = () => road.clientHeight / 100, placeOf = n => stops[Math.max(0, Math.min(PER_CHAPTER - 1, n - chapter * PER_CHAPTER))].x * unit() - road.clientWidth / 2;
  function goTo(n, smooth = true) { glide = 0; road.scrollTo({left: placeOf(n), behavior: smooth ? 'smooth' : 'auto'}); moved(); }
  // the sky passes by more slowly than the land, and turns from evening to night to morning along the way
  function moved() {
    const far = Math.max(1, road.scrollWidth - road.clientWidth), q = Math.max(0, Math.min(1, road.scrollLeft / far)); sky.style.setProperty('--q', q.toFixed(4));
    sky.style.setProperty('--night', Math.max(0, Math.min(1, 1 - Math.abs(q - 0.52) / 0.34)).toFixed(3)); sky.style.setProperty('--dawn', Math.max(0, Math.min(1, (q - 0.66) / 0.3)).toFixed(3));
    const way = placeOf(Progress.next()) - road.scrollLeft, off = Math.abs(way) > road.clientWidth * 0.6; el('lv-here').hidden = !off || chapterOf(Progress.next()) !== chapter; el('lv-here').classList.toggle('left', way < 0);
  }
  road.addEventListener('scroll', moved, {passive: true}); addEventListener('resize', () => { if (screenNow === 'levels') moved(); });

  // fingers scroll by themselves; a mouse can drag the road and use its wheel
  let grab = null, glide = 0, dragged = false;
  road.addEventListener('pointerdown', e => { glide = 0; dragged = false; if (e.pointerType === 'mouse' && e.button === 0) grab = {x: e.clientX, from: road.scrollLeft, at: e.timeStamp, last: e.clientX, speed: 0}; });
  addEventListener('pointermove', e => {
    if (!grab) return; if (Math.abs(e.clientX - grab.x) > 6) dragged = true; if (!dragged) return;
    const t = Math.max(1, e.timeStamp - grab.at); grab.speed = grab.speed * 0.6 + (grab.last - e.clientX) / t * 0.4; grab.last = e.clientX; grab.at = e.timeStamp; road.scrollLeft = grab.from + grab.x - e.clientX;
  });
  addEventListener('pointerup', e => {
    if (!grab) return; glide = dragged && e.timeStamp - grab.at < 80 ? grab.speed : 0; grab = null; let was = performance.now();
    requestAnimationFrame(function roll(t) { const s = Math.min(50, t - was); was = t; if (Math.abs(glide) < 0.03) return; road.scrollLeft += glide * s; glide *= Math.exp(-s * 0.0035); requestAnimationFrame(roll); });
  });
  road.addEventListener('dragstart', e => e.preventDefault());
  road.addEventListener('wheel', e => { glide = 0; road.scrollLeft += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; e.preventDefault(); }, {passive: false});

  function say(text, at) {
    const note = el('lv-note'), r = at.getBoundingClientRect(); note.textContent = text; note.hidden = false; const half = note.offsetWidth / 2 + 10;
    note.style.left = Math.max(half, Math.min(innerWidth - half, r.left + r.width / 2)) + 'px'; note.style.top = r.top - 8 + 'px'; clearTimeout(hint); hint = setTimeout(() => { note.hidden = true; }, 1600);
    at.classList.remove('no'); void at.offsetWidth; at.classList.add('no');
  }
  road.addEventListener('scroll', () => { el('lv-note').hidden = true; }, {passive: true});
  pins.addEventListener('click', e => {
    const b = e.target.closest('.pin'); if (!b || dragged) return; const n = +b.dataset.n;
    if (b.classList.contains('off')) return say(Progress.open(n) ? 'Coming soon!' : `Win level ${numberIn(n - 1)} first`, b);
    level = n; showScreen('play');
  });

  /* ---------- the 12 chapters ---------- */
  function openChapters() {
    el('chapter-list').innerHTML = CHAPTERS.map((c, i) => {
      const open = Progress.open(i * PER_CHAPTER), sum = Progress.sum(i);
      return `<button class="chapter warm${open ? '' : ' shut'}" data-c="${i}" style="--c:${c.color}" aria-label="Chapter ${i + 1}, ${c.name}${open ? `, ${sum} of ${PER_CHAPTER * 3} stars` : ', locked'}"><span class="sign">${PICTURES_OF[i]}</span><span><small>Chapter ${i + 1}</small><b>${c.name}</b><em>${open ? `<u>★</u> ${sum} / ${PER_CHAPTER * 3}` : LOCK + 'Locked'}</em></span></button>`;
    }).join('');
    el('lv-chapter').textContent = 'Where to?'; el('lv-name').textContent = 'Chapters'; root.dataset.chapters = '1'; el('chapter-list').children[chapter].focus({preventScroll: true});
  }
  function title() { el('lv-chapter').textContent = 'Chapter ' + (chapter + 1); el('lv-name').textContent = CHAPTERS[chapter].name; }
  function closeChapters() { title(); delete root.dataset.chapters; el('lv-note').hidden = true; }
  el('chapter-list').addEventListener('click', e => {
    const b = e.target.closest('.chapter'); if (!b) return; const c = +b.dataset.c;
    if (!Progress.open(c * PER_CHAPTER)) return say(`Win chapter ${c} first`, b);
    show(c);
  });
  el('lv-home').onclick = () => { if (root.dataset.chapters) closeChapters(); else showScreen('menu'); };
  el('lv-all').onclick = openChapters; el('lv-here').onclick = () => goTo(Progress.next());
  addEventListener('keydown', e => { if (screenNow !== 'levels' || e.key !== 'Escape') return; if (root.dataset.chapters) closeChapters(); else showScreen('menu'); });

  // stars, moon and clouds
  (function heaven() {
    let s = '', seed = 9; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 130; i++) s += `<circle cx="${(rnd() * 400).toFixed(1)}" cy="${(rnd() ** 1.4 * 42).toFixed(1)}" r="${(0.1 + rnd() * 0.22).toFixed(2)}" fill="#fffbe8" opacity="${(0.4 + rnd() * 0.6).toFixed(2)}"/>`;
    el('lv-stars').innerHTML = `<svg viewBox="0 0 400 100">${s}<path d="M206 4a4.4 4.4 0 1 0 3.8 6.9 5.3 5.3 0 0 1-3.8-6.9z" fill="#fff8e2"/></svg>`;
    const cloud = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><ellipse cx="0" cy="0" rx="7" ry="3"/><ellipse cx="-5" cy="1.2" rx="5" ry="2.2"/><ellipse cx="6.5" cy="1" rx="5" ry="2.3"/><ellipse cx="1.5" cy="-2" rx="5" ry="3"/></g>`;
    el('lv-clouds').innerHTML = `<svg viewBox="0 0 400 100"><defs><linearGradient id="cloud" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffeef0"/><stop offset="1" stop-color="#f9c3c6"/></linearGradient></defs><g fill="url(#cloud)">${cloud(24, 20, 0.9)}${cloud(78, 13, 0.7)}${cloud(131, 25, 1)}${cloud(176, 15, 0.8)}${cloud(238, 24, 0.9)}${cloud(290, 14, 0.75)}${cloud(338, 23, 1)}${cloud(384, 15, 0.8)}</g></svg>`;
  })();
  return {show, prepare, goTo, openChapters, closeChapters, stops};
})();
