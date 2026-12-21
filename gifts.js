/* Tumble Paws: the gift box that opens after every 50 stars, and the small gifts the kitten can wear.
   Load this after parts.js and cat.js. Models: models/giftbox.glb and models/gifts.glb (made in Blender: models/look.blend). */

// The gifts in the order they are given: the first box holds the first one, and so on.
const GIFTS = [
  {name: 'Blue collar with a bell', parts: ['collar_blue', 'charm_bell']},
  {name: 'Coral bow', parts: ['bow_coral']},
  {name: 'Coral collar with a star', parts: ['collar_coral', 'charm_star']},
  {name: 'Yellow bow with dots', parts: ['bow_dots']},
  {name: 'Purple collar with a fish', parts: ['collar_purple', 'charm_fish']},
  {name: 'Green bow', parts: ['bow_green']}
];
loadModel('gifts'); loadModel('giftbox');         // ready before the menu shows: modelsReady() waits for them
let giftShine;                                   // what the gold mirrors, the same room as for the kitten's own bell
function gildCharm(o) {
  giftShine ||= shinyRoom();
  const old = o.material, m = o.material = old.clone(); m.onBeforeCompile = old.onBeforeCompile; m.customProgramCacheKey = old.customProgramCacheKey;
  m.roughness = 0.28; m.metalness = 0.3; m.envMap = giftShine; m.envMapIntensity = 0.8; m.color.setScalar(1.15);
}
// One gift, about 28 wide (a bow 16), its middle at 0, its front to the viewer. number: its place in GIFTS.
const gift = number => loadModel('gifts', 'cloth', (g, m) => {
  const keep = GIFTS[number].parts;
  for (const [name, o] of Object.entries(g.userData.pieces)) if (!keep.includes(name)) o.parent.remove(o); else if (name.startsWith('charm')) gildCharm(o);
});
// Puts a gift on the kitten (a model from makeCat()). A collar takes the place of its own one with the bell, a bow only that of the bell.
// wearGift(model, -1) gives the kitten its own collar and bell back.
function wearGift(model, number) {
  const p = model.userData.parts, isBow = number >= 0 && GIFTS[number].parts[0].startsWith('bow');
  if (p.Gift) { p.Gift.parent.remove(p.Gift); p.Gift = null; }
  p.Bell.visible = number < 0; p.Collar.visible = number < 0 || isBow;
  if (number < 0) return;
  const g = p.Gift = gift(number); g.scale.setScalar(0.1);          // the kitten is measured in model units, gifts in game units
  g.position.set(0, -0.98, 0.5); if (isBow) { g.position.y -= 0.46; g.position.z += 1.6; g.rotation.x = -0.12; }
  p.Collar.parent.add(g); g.traverse(o => { o.layers.mask = p.Collar.layers.mask; });      // stays sharp after winning, like the kitten
}

// The box: 37 wide, 41 high with its ribbon, standing on 0.
const giftBox = () => loadModel('giftbox', 'cloth', (g, m) => { g.userData.parts = {box: g.userData.pieces.gift_box, lid: g.userData.pieces.gift_lid}; });
const GIFT_OPEN = 2.6;                           // seconds until the gift floats above the open box
// How box and gift look at t seconds: two little hops, the lid flies off and lies down beside the box, the gift rises and turns slowly.
// It can be called with any t, also backwards. present: from gift(), in the same parent as box.
function openGift(box, present, t) {
  const p = box.userData.parts; if (!p) return;                     // still loading
  const part = (a, b) => Math.max(0, Math.min(1, (t - a) / (b - a))), smooth = k => k * k * (3 - 2 * k);
  const hop = Math.abs(Math.sin(Math.PI * 2 * part(0.2, 1))) * (t < 1 ? 1 : 0), squash = 0.1 * Math.sin(Math.PI * part(1, 1.2));
  box.position.y = hop * 5; box.rotation.z = Math.sin(Math.PI * 4 * part(0.2, 1)) * 0.07; box.scale.set(1 + squash * 0.6, 1 - squash, 1 + squash * 0.6);
  const fly = part(1.15, 2.1), away = smooth(fly);                  // the lid, in model units
  p.lid.position.set(3.1 * away, 2.15 + 3.6 * Math.sin(Math.PI * Math.pow(fly, 0.8)) - 0.36 * away, 0.9 * away); p.lid.rotation.z = -1.12 * away; p.lid.rotation.y = 0.5 * away;
  const up = part(1.35, GIFT_OPEN), rise = 1 - Math.pow(1 - up, 3);
  present.visible = t > 1.25; present.scale.setScalar(0.75 + 0.35 * rise);
  present.position.set(box.position.x, 12 + 44 * rise + Math.sin(t * 2) * 1.2 * up, box.position.z); present.rotation.y = Math.sin((t - GIFT_OPEN) * 0.9) * 0.5 * up;
}
