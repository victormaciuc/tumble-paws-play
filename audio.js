/* Tumble Paws: music and sounds. Music and bumps are made by audio/make_audio.py;
   the cat's voice is made from
   recordings (CC0) by audio/make_voice.py; the user approved every sound.
   Phones and browsers stay silent until the first tap, so the music starts then. */
const Sound = (() => {
  const LOOPS = {'music-menu': 16 * 4 * 60 / 84, 'music-play': 24 * 4 * 60 / 104, purr1: 328460 / 44100, purr2: 328460 / 44100, purr3: 249325 / 44100};       // seconds; each file has 0.2 s extra on both ends
  // the kitten: soft (light bump), ask (now and then), angry (hard hit), worry (long fall), happy (in bed), fall (out of the window), sad (afterwards)
  const SETS = {soft: ['soft1', 'soft2', 'soft3'], ask: ['ask1', 'ask2', 'ask3', 'ask4', 'ask5'], angry: ['angry1', 'angry2', 'angry3', 'angry4'], worry: ['worry1', 'worry2', 'worry3'], happy: ['happy1', 'happy2', 'happy3'], fall: ['fall1', 'fall2', 'fall3'], sad: ['sad1', 'sad2', 'sad3'],
    armchair: ['thud1', 'thud2', 'thud3'], bookcase: ['wood1', 'wood2', 'wood3'], yarn: ['puff1', 'puff2'], ball: ['puff1', 'puff2'], block: ['wood1', 'wood2', 'wood3'], cactus: ['thud1', 'thud2', 'thud3'], paws: ['puff1', 'puff2'], pop: ['pop'], win: ['win'], oops: ['oops']};
  const PURRS = ['purr1', 'purr2', 'purr3'], OVER = {angry: ['soft', 'ask', 'worry'], happy: ['soft', 'ask', 'worry', 'angry'], fall: ['soft', 'ask', 'worry', 'angry']};      // which sounds each of these cuts off
  const SOFTEST = {yarn: 2, ball: 2, paws: 1.3};                                                           // weaker bumps than this stay silent (others: 1.1)
  const LEVEL = {music: 0.5, cat: 0.75, things: 0.3, ui: 0.5};
  const on = {music: true, sounds: true};                                                          // the switches in Settings
  try { Object.assign(on, JSON.parse(localStorage.getItem('tumble-paws-sound') || '{}')); } catch (e) { /* private browsing: just don't remember */ }
  const names = [...new Set([...Object.keys(LOOPS), ...Object.values(SETS).flat()])], bytes = {}, ready = {}, bus = {};
  for (const n of names) bytes[n] = fetch(`audio/${n}.m4a`).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).catch(() => null);   // a missing sound never stops the game
  let ctx = null, wanted = null, tune = null, purring = null, purrWanted = false, voiceFree = 0, bumpFree = 0, voice = null;                // voice: what the cat is saying now
  const last = {};                                                                                 // so it never says the same thing twice in a row

  function begin() {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    if (!ctx) {
      ctx = new AC(); const out = ctx.createDynamicsCompressor(); out.threshold.value = -10; out.ratio.value = 5; out.connect(ctx.destination);
      for (const k in LEVEL) { bus[k] = ctx.createGain(); bus[k].connect(out); }
      levels(0);
      for (const n of names) bytes[n].then(b => b && ctx.decodeAudioData(b)).then(a => { if (!a) return; ready[n] = a; if (n === wanted) startTune(); if (PURRS.includes(n) && purrWanted) purr(true); }).catch(() => {});
    }
    if (ctx.state !== 'running' && !document.hidden) ctx.resume();
  }
  function levels(time = 0.15) {
    if (!ctx) return; const open = {music: on.music, cat: on.sounds, things: on.sounds, ui: on.sounds};
    for (const k in LEVEL) bus[k].gain.setTargetAtTime(open[k] ? LEVEL[k] : 0, ctx.currentTime, time || 0.001);
  }
  function loop(name, into, fade) {
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = ready[name]; s.loop = true; s.loopStart = 0.1; s.loopEnd = 0.1 + LOOPS[name];
    g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(1, ctx.currentTime + fade); s.connect(g).connect(bus[into]); s.start(0, 0.1); return {name, s, g};
  }
  function fadeOut(l, time) { const t = ctx.currentTime; l.g.gain.cancelScheduledValues(t); l.g.gain.setValueAtTime(l.g.gain.value, t); l.g.gain.linearRampToValueAtTime(0, t + time); l.s.stop(t + time + 0.05); }
  function startTune() {
    if (tune && tune.name === wanted) return;
    if (tune) { fadeOut(tune, 0.9); tune = null; }
    if (wanted && ready[wanted]) tune = loop(wanted, 'music', 1.2);
  }
  function play(set, into, gain, {rate = 1, pan = 0} = {}) {
    if (!ctx || ctx.state !== 'running' || !SETS[set]) return false;      // something without a sound stays silent
    const some = SETS[set].filter(n => ready[n] && (into !== 'cat' || n !== last[set] || SETS[set].length === 1)), pick = some[Math.floor(Math.random() * some.length)]; if (!pick) return false;
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = ready[pick]; s.playbackRate.value = rate; g.gain.value = gain; s.connect(g);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-0.7, Math.min(0.7, pan)); g.connect(p).connect(bus[into]); } else g.connect(bus[into]);
    if (into === 'cat') { last[set] = pick; voice = {kind: set, name: pick, s, g}; }
    s.start(); return s.buffer.duration / rate;                      // how long it sounds
  }
  const api = {
    on, begin,
    played: {},                                                    // how often each kind has sounded, for testing
    music(name) { wanted = name; if (!ctx) return; startTune(); if (name === 'music-menu' && voice && ctx.currentTime < voiceFree) { fadeOut(voice, 0.15); voiceFree = 0; } },      // the menu has music only
    // the cat finishes one word before the next; only being hit hard, winning or falling out cuts it off
    cat(kind, loud = 1, pan = 0) {
      const talking = ctx && ctx.currentTime < voiceFree; if (!ctx || (talking && !(OVER[kind] && voice && OVER[kind].includes(voice.kind)))) return;
      const before = voice, long = play(kind, 'cat', loud, {rate: 0.98 + Math.random() * 0.06, pan});
      if (long && talking) fadeOut(before, 0.06);
      if (long) { voiceFree = ctx.currentTime + long + 0.25; api.played[kind] = (api.played[kind] || 0) + 1; }
      return long || 0;                                            // seconds, so the mouth can move as long as the sound lasts
    },
    // things bumping: always well below the kitten, and never a rattle
    bump(thing, power, pan = 0) {
      if (!ctx || power < (SOFTEST[thing] || 1.1) || ctx.currentTime < bumpFree) return;
      const loud = Math.min(1, (power - 0.8) / 5);
      if (play(thing, 'things', 0.25 + 0.75 * loud, {rate: 0.92 + Math.random() * 0.16, pan})) { bumpFree = ctx.currentTime + 0.11; api.played[thing] = (api.played[thing] || 0) + 1; }
    },
    ui(name, gain = 1) { if (play(name, 'ui', gain)) api.played[name] = (api.played[name] || 0) + 1; },
    set(key, value) { on[key] = value; levels(); try { localStorage.setItem('tumble-paws-sound', JSON.stringify(on)); } catch (e) { /* not remembered */ } },
    state: () => ({context: ctx ? ctx.state : 'waiting for a tap', tune: tune && tune.name, purring: purring ? purring.name : false, saying: voice && ctx.currentTime < voiceFree ? voice.name : null, loaded: Object.keys(ready).length, files: names.length})
  };
  function purr(yes) {
    purrWanted = yes; if (!ctx) return;
    const some = PURRS.filter(n => ready[n]);
    if (yes && !purring && some.length) purring = loop(some[Math.floor(Math.random() * some.length)], 'cat', 1.2); else if (!yes && purring) { fadeOut(purring, 0.4); purring = null; }
  }
  api.purr = purr;
  for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, begin, {capture: true, passive: true});
  document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });      // quiet when the app is put away
  return api;
})();
