/* Tumble Paws: the 12 chapters, and what the player has won so far.
   Levels are counted through the whole game: number 0 to 49 is chapter 1, 50 to 99 is chapter 2, and so on. */
const PER_CHAPTER = 50;
// ?reset wipes everything the game saved on this device (stars, gifts, sound, controls, start messages), for testing a fresh start.
if (new URLSearchParams(location.search).has('reset')) { try { Object.keys(localStorage).filter(k => k.startsWith('tumble-paws-')).forEach(k => localStorage.removeItem(k)); history.replaceState(null, '', location.pathname); } catch (e) { /* nothing to wipe */ } }
// road: how the landscape behind the buttons looks (see road.js). A chapter without one uses the village.
// pictures: instead of road, a list of 5 ready-made 16:9 pictures that join into one long landscape.
const VILLAGE = {seed: 4711, grass: ['#7ea958', '#9dc16e'], hills: ['#95b878', '#b1ca8d'], road: ['#f6d2b4', '#eabf9e', '#cc9273'], leaf: ['#2a6146', '#6cac69'], bloom: ['#c9688a', '#f7bccb'], blades: ['#5f8f42', '#7fae52', '#96bd62'],
  flowers: ['#e8778a', '#f2a13c', '#a77fd0', '#fff3e0'], roofs: [['#e2533c', '#c23a2e'], ['#f08a3c', '#d86f26'], ['#c2456e', '#a03058']], sights: [[0.24, 'pond'], [0.45, 'windmill'], [0.7, 'pond']]};
const CHAPTERS = [
  {name: 'At home', color: '#e2533c', road: VILLAGE}, {name: 'Pet store', color: '#3f9a88'}, {name: 'Bakery', color: '#d88a3c'}, {name: 'Toy shop', color: '#c2456e'},
  {name: 'School', color: '#e0a526'}, {name: 'Library', color: '#8a5236'}, {name: 'Museum', color: '#7a86b8'}, {name: 'Train', color: '#4b8fb0'},
  {name: 'Ship', color: '#3a6ea8'}, {name: 'Treehouse', color: '#5f9e4e'}, {name: 'Castle', color: '#9d7cc9'}, {name: 'Space station', color: '#4a4f86'}
];
const chapterOf = n => Math.floor(n / PER_CHAPTER), numberIn = n => n % PER_CHAPTER + 1;

// The animal statues: the level each one is hidden in (counted through the whole game, from 0), its number for statue(kind) and its name.
// Home pets in soft gold, approved by the user with the look session on 2026-12-21 (kind 1 to 8, as statue(kind) in furniture.js).
const STATUES = [6, 11, 17, 23, 29, 35, 42, 48].map((n, i) => ({level: n - 1, kind: i + 1, name: ['Puppy', 'Parrot', 'Goldfish', 'Bunny', 'Hamster', 'Turtle', 'Guinea pig', 'Canary'][i]}));

// Best stars for each level that was won, kept after closing the game.
const Progress = (() => {
  const KEY = 'tumble-paws-progress', free = +new URLSearchParams(location.search).get('unlock') || 0;      // ?unlock=10 opens the first 10 levels, for testing
  let best = {}, kept = {};                                                // kept: the levels whose statue the player has
  try { const was = JSON.parse(localStorage.getItem(KEY) || '{}'); best = was.stars || {}; kept = was.statues || {}; } catch (e) { /* private browsing: just don't remember */ }
  const name = n => `${chapterOf(n) + 1}-${numberIn(n)}`;                 // "1-7" is chapter 1, level 7
  const stars = n => best[name(n)] || 0, open = n => n === 0 || n < free || stars(n - 1) > 0;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({stars: best, statues: kept})); if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* not remembered */ } };      // persist(): asks the phone not to clear it
  return {
    stars, open,
    statue: n => !!kept[name(n)], keepStatue(n) { kept[name(n)] = 1; save(); },
    win(n, count) { if (count > stars(n)) best[name(n)] = count; save(); },
    next() { let n = 0; while (n < PER_CHAPTER * CHAPTERS.length - 1 && stars(n)) n++; return n; },        // the first level not won yet
    total() { return Object.values(best).reduce((a, b) => a + b, 0); },      // all levels together, best result of each. Gifts later: one for every 50
    sum(chapter) { let s = 0; for (let i = 0; i < PER_CHAPTER; i++) s += stars(chapter * PER_CHAPTER + i); return s; }
  };
})();
