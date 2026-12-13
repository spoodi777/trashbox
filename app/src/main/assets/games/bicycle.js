'use strict';
/* ================= WORLD BIKE =================
   Round-the-world bicycle ride. B&W, top-behind view.
   Pedals — two buttons in turns, brake — both at once.
   Save for this game only: localStorage. */

/* ---------- CONFIG ---------- */
const TEST_MINUTES = 10;          // test mode: world in ~10 minutes
const YEAR_MINUTES = 525600;      // real mode: a year
const UNITS_PER_MINUTE = 720;     // path units per minute of "clean" riding
const SAVE_KEY = 'worldbike_save_v1';
const MONEY_START = 30;
const CLOCK_SCALE_TEST = 720;     // test: 1 real sec = 12 game-min (day ≈ 2 min)
const DONATION_EVERY_SEC = 25;    // Twitch donations trickle while riding

// Full coastal round-the-world route, as drawn on the user's map.
// One continuous shoreline line, start = finish = England:
// southern Europe first (Iberia → Med → Balkans → Greece → Turkey → Levant),
// Egypt, ALL the way around Africa, back along the African Med to Egypt,
// Sinai → Arabia → Persian Gulf loop → Iran → India → SE Asia → China →
// Korea → Japan → Russian Pacific → ice → Alaska → around BOTH Americas →
// back across the strait → Russian Arctic westward → Scandinavia →
// the Baltics → Poland → Germany → Netherlands → home.
// w = relative leg length (rough coastal km).
const ROUTE = [
  // --- Out of England, down the Atlantic facade ---
  { id:'england',   name:'England',              w:2,   biome:'meadow', weather:'rain', tz:0 },
  { id:'tunnel',    name:'Channel Tunnel',       w:0.2, biome:'tunnel', weather:null,   tz:0 },
  { id:'france',    name:'France',               w:2,   biome:'meadow', weather:null,   tz:1 },
  { id:'spain',     name:'Spain',                w:2,   biome:'meadow', weather:null,   tz:1 },
  { id:'portugal',  name:'Portugal',             w:1,   biome:'palm',   weather:null,   tz:0 },
  { id:'spain2',    name:'Southern Spain',       w:1,   biome:'palm',   weather:null,   tz:1 },
  // --- Along the Mediterranean to the Balkans ---
  { id:'spain3',    name:'Spain — Mediterranean',w:1.5, biome:'palm',   weather:null,   tz:1 },
  { id:'france2',   name:'France — Riviera',     w:0.5, biome:'palm',   weather:null,   tz:1 },
  { id:'monaco',    name:'Monaco',               w:0.05,biome:'palm',   weather:null,   tz:1 },
  { id:'italy',     name:'Italy',                w:3,   biome:'palm',   weather:null,   tz:1 },
  { id:'slovenia',  name:'Slovenia',             w:0.05,biome:'meadow', weather:null,   tz:1 },
  { id:'croatia',   name:'Croatia',              w:1,   biome:'meadow', weather:null,   tz:1 },
  { id:'bosnia',    name:'Bosnia & Herzegovina', w:0.05,biome:'meadow', weather:null,   tz:1 },
  { id:'montenegro',name:'Montenegro',           w:0.2, biome:'meadow', weather:null,   tz:1 },
  { id:'albania',   name:'Albania',              w:0.3, biome:'palm',   weather:null,   tz:1 },
  { id:'greece',    name:'Greece',               w:3,   biome:'palm',   weather:null,   tz:2 },
  { id:'bulgaria',  name:'Bulgaria',             w:0.3, biome:'meadow', weather:null,   tz:2 },
  { id:'turkey',    name:'Turkey',               w:3,   biome:'palm',   weather:null,   tz:3 },
  { id:'cyprus',    name:'Cyprus',               w:0.2, biome:'palm',   weather:null,   tz:2 },
  { id:'syria',     name:'Syria',                w:0.2, biome:'desert', weather:null,   tz:3 },
  { id:'lebanon',   name:'Lebanon',              w:0.2, biome:'palm',   weather:null,   tz:3 },
  { id:'israel',    name:'Israel',               w:0.2, biome:'desert', weather:null,   tz:2 },
  { id:'egypt',     name:'Egypt',                w:1,   biome:'desert', weather:'sand', tz:2 },
  // --- Africa: down the Red Sea and the east coast ---
  { id:'sudan',     name:'Sudan',                w:2,   biome:'desert', weather:'sand', tz:2 },
  { id:'eritrea',   name:'Eritrea',              w:1,   biome:'desert', weather:'sand', tz:3 },
  { id:'djibouti',  name:'Djibouti',             w:0.2, biome:'desert', weather:null,   tz:3 },
  { id:'somalia',   name:'Somalia',              w:3,   biome:'savanna',weather:null,   tz:3 },
  { id:'kenya',     name:'Kenya',                w:1,   biome:'savanna',weather:null,   tz:3 },
  { id:'tanzania',  name:'Tanzania',             w:1.5, biome:'savanna',weather:null,   tz:3 },
  { id:'mozambique',name:'Mozambique',           w:2.5, biome:'savanna',weather:null,   tz:2 },
  { id:'safrica',   name:'South Africa',         w:2.5, biome:'savanna',weather:null,   tz:2 },
  // --- Africa: up the west coast ---
  { id:'namibia',   name:'Namibia',              w:2,   biome:'desert', weather:'sand', tz:2 },
  { id:'angola',    name:'Angola',               w:1.5, biome:'savanna',weather:null,   tz:1 },
  { id:'drc',       name:'DR Congo',             w:0.05,biome:'jungle', weather:null,   tz:1 },
  { id:'congo',     name:'Congo',                w:0.3, biome:'jungle', weather:null,   tz:1 },
  { id:'gabon',     name:'Gabon',                w:1,   biome:'jungle', weather:'rain', tz:1 },
  { id:'eqguinea',  name:'Equatorial Guinea',    w:0.2, biome:'jungle', weather:null,   tz:1 },
  { id:'cameroon',  name:'Cameroon',             w:0.5, biome:'jungle', weather:'rain', tz:1 },
  { id:'nigeria',   name:'Nigeria',              w:1,   biome:'jungle', weather:null,   tz:1 },
  { id:'benin',     name:'Benin',                w:0.1, biome:'jungle', weather:null,   tz:1 },
  { id:'togo',      name:'Togo',                 w:0.05,biome:'jungle', weather:null,   tz:0 },
  { id:'ghana',     name:'Ghana',                w:0.5, biome:'jungle', weather:null,   tz:0 },
  { id:'ivory',     name:"Côte d'Ivoire",        w:0.5, biome:'jungle', weather:null,   tz:0 },
  { id:'liberia',   name:'Liberia',              w:0.5, biome:'jungle', weather:'rain', tz:0 },
  { id:'sleone',    name:'Sierra Leone',         w:0.4, biome:'jungle', weather:'rain', tz:0 },
  { id:'guinea',    name:'Guinea',               w:0.3, biome:'jungle', weather:null,   tz:0 },
  { id:'gbissau',   name:'Guinea-Bissau',        w:0.3, biome:'jungle', weather:null,   tz:0 },
  { id:'senegal',   name:'Senegal',              w:0.3, biome:'savanna',weather:null,   tz:0 },
  { id:'gambia',    name:'The Gambia',           w:0.05,biome:'savanna',weather:null,   tz:0 },
  { id:'senegal2',  name:'Senegal (north)',      w:0.2, biome:'savanna',weather:null,   tz:0 },
  { id:'mauritania',name:'Mauritania',           w:1,   biome:'desert', weather:'sand', tz:0 },
  { id:'wsahara',   name:'Western Sahara',       w:1.5, biome:'desert', weather:'sand', tz:1 },
  { id:'morocco',   name:'Morocco',              w:2,   biome:'desert', weather:null,   tz:1 },
  // --- Back along the African Mediterranean ---
  { id:'algeria',   name:'Algeria',              w:2,   biome:'desert', weather:null,   tz:1 },
  { id:'tunisia',   name:'Tunisia',              w:1,   biome:'palm',   weather:null,   tz:1 },
  { id:'libya',     name:'Libya',                w:2,   biome:'desert', weather:'sand', tz:2 },
  { id:'egypt2',    name:'Egypt — Mediterranean',w:1,   biome:'desert', weather:null,   tz:2 },
  // --- Sinai, around Arabia, the Gulf loop ---
  { id:'jordan',    name:'Jordan',               w:0.05,biome:'desert', weather:null,   tz:3 },
  { id:'saudi',     name:'Saudi Arabia',         w:2.5, biome:'desert', weather:'sand', tz:3 },
  { id:'yemen',     name:'Yemen',                w:2,   biome:'desert', weather:'sand', tz:3 },
  { id:'oman',      name:'Oman',                 w:2,   biome:'desert', weather:'sand', tz:4 },
  { id:'uae',       name:'UAE',                  w:0.5, biome:'desert', weather:'sand', tz:4 },
  { id:'qatar',     name:'Qatar',                w:0.2, biome:'desert', weather:null,   tz:3 },
  { id:'bahrain',   name:'Bahrain',              w:0.05,biome:'desert', weather:null,   tz:3 },
  { id:'kuwait',    name:'Kuwait',               w:0.2, biome:'desert', weather:null,   tz:3 },
  { id:'iran',      name:'Iran',                 w:2.5, biome:'desert', weather:null,   tz:3.5 },
  { id:'pakistan',  name:'Pakistan',             w:1,   biome:'desert', weather:null,   tz:5 },
  // --- South Asia ---
  { id:'india',     name:'India',                w:7,   biome:'jungle', weather:null,   tz:5.5 },
  { id:'srilanka',  name:'Sri Lanka',            w:0.5, biome:'jungle', weather:'rain', tz:5.5 },
  { id:'bangladesh',name:'Bangladesh',           w:0.5, biome:'jungle', weather:'rain', tz:6 },
  { id:'myanmar',   name:'Myanmar',              w:2,   biome:'jungle', weather:'rain', tz:6.5 },
  // --- South-East Asia ---
  { id:'thailand',  name:'Thailand',             w:2,   biome:'jungle', weather:null,   tz:7 },
  { id:'malaysia',  name:'Malaysia',             w:1.5, biome:'jungle', weather:'rain', tz:8 },
  { id:'singapore', name:'Singapore',            w:0.05,biome:'jungle', weather:null,   tz:8 },
  { id:'indonesia', name:'Indonesia — Sumatra & Java', w:3, biome:'jungle', weather:'rain', tz:7 },
  { id:'indonesia2',name:'Indonesia — Borneo',   w:2,   biome:'jungle', weather:'rain', tz:8 },
  { id:'malaysia2', name:'Malaysia (east coast)',w:1,   biome:'jungle', weather:'rain', tz:8 },
  { id:'thailand2', name:'Thailand (Gulf coast)',w:1,   biome:'jungle', weather:null,   tz:7 },
  { id:'cambodia',  name:'Cambodia',             w:0.5, biome:'jungle', weather:null,   tz:7 },
  { id:'vietnam',   name:'Vietnam',              w:3,   biome:'jungle', weather:'rain', tz:7 },
  { id:'philippines',name:'Philippines',         w:1.5, biome:'jungle', weather:'rain', tz:8 },
  // --- East Asia ---
  { id:'china',     name:'China',                w:6,   biome:'meadow', weather:null,   tz:8 },
  { id:'skorea',    name:'South Korea',          w:1,   biome:'meadow', weather:null,   tz:9 },
  { id:'nkorea',    name:'North Korea',          w:1,   biome:'pine',   weather:null,   tz:9 },
  // --- Russian Pacific, up to the ice ---
  { id:'primorsky', name:'Russia — Vladivostok', w:2,   biome:'birch',  weather:'snow', tz:10 },
  { id:'japan',     name:'Japan (island loop)',  w:3,   biome:'pine',   weather:null,   tz:9 },
  { id:'sakhalin',  name:'Sakhalin',             w:1,   biome:'pine',   weather:'snow', tz:11 },
  { id:'okhotsk',   name:'Russia — Okhotsk Coast', w:4, biome:'birch',  weather:'snow', tz:11 },
  { id:'kamchatka', name:'Kamchatka',            w:2,   biome:'pine',   weather:'snow', tz:12 },
  { id:'chukotka',  name:'Chukotka',             w:2,   biome:'ice',    weather:'snow', tz:12 },
  { id:'bering',    name:'Bering Ice Crossing',  w:0.5, biome:'ice',    weather:'snow', tz:12 },
  // --- The Americas: down the Pacific ---
  { id:'alaska',    name:'Alaska',               w:3,   biome:'ice',    weather:'snow', tz:-9 },
  { id:'canadawest',name:'Canada — Pacific',     w:2,   biome:'pine',   weather:null,   tz:-8 },
  { id:'usawest',   name:'USA — West Coast',     w:5,   biome:'pine',   weather:null,   tz:-8 },
  { id:'mexico',    name:'Mexico — Pacific',     w:3,   biome:'desert', weather:null,   tz:-6 },
  { id:'guatemala', name:'Guatemala',            w:0.3, biome:'jungle', weather:null,   tz:-6 },
  { id:'salvador',  name:'El Salvador',          w:0.2, biome:'jungle', weather:null,   tz:-6 },
  { id:'honduras',  name:'Honduras',             w:0.5, biome:'jungle', weather:null,   tz:-6 },
  { id:'nicaragua', name:'Nicaragua',            w:0.5, biome:'jungle', weather:null,   tz:-6 },
  { id:'costarica', name:'Costa Rica',           w:0.3, biome:'jungle', weather:'rain', tz:-6 },
  { id:'panama',    name:'Panama',               w:0.5, biome:'jungle', weather:'rain', tz:-5 },
  { id:'colombia',  name:'Colombia',             w:1.5, biome:'jungle', weather:'rain', tz:-5 },
  { id:'ecuador',   name:'Ecuador',              w:1,   biome:'jungle', weather:null,   tz:-5 },
  { id:'peru',      name:'Peru',                 w:2.5, biome:'desert', weather:null,   tz:-5 },
  { id:'chile',     name:'Chile',                w:4,   biome:'desert', weather:null,   tz:-4 },
  { id:'patagonia', name:'Patagonia',            w:3,   biome:'pine',   weather:'snow', tz:-3 },
  { id:'ushuaia',   name:'Ushuaia — End of the World', w:0.2, biome:'ice', weather:'snow', tz:-3 },
  // --- The Americas: up the Atlantic ---
  { id:'patagonia2',name:'Patagonia (Atlantic)', w:2.5, biome:'savanna',weather:null,   tz:-3 },
  { id:'argentina', name:'Argentina',            w:2,   biome:'meadow', weather:null,   tz:-3 },
  { id:'uruguay',   name:'Uruguay',              w:0.5, biome:'meadow', weather:null,   tz:-3 },
  { id:'brazil',    name:'Brazil',               w:7,   biome:'palm',   weather:null,   tz:-3 },
  { id:'frguiana',  name:'French Guiana',        w:0.3, biome:'jungle', weather:'rain', tz:-3 },
  { id:'suriname',  name:'Suriname',             w:0.3, biome:'jungle', weather:'rain', tz:-3 },
  { id:'guyana',    name:'Guyana',               w:0.3, biome:'jungle', weather:'rain', tz:-4 },
  { id:'venezuela', name:'Venezuela',            w:2,   biome:'savanna',weather:null,   tz:-4 },
  // --- Caribbean island hop ---
  { id:'hispaniola',name:'Haiti & Dominican Rep.',w:0.5,biome:'palm',   weather:null,   tz:-4 },
  { id:'cuba',      name:'Cuba',                 w:1,   biome:'palm',   weather:null,   tz:-5 },
  { id:'jamaica',   name:'Jamaica',              w:0.2, biome:'palm',   weather:null,   tz:-5 },
  { id:'bahamas',   name:'Bahamas',              w:0.3, biome:'palm',   weather:null,   tz:-5 },
  // --- Gulf coast, up the US east, Canadian Arctic ---
  { id:'mexico2',   name:'Mexico — Gulf Coast',  w:2,   biome:'palm',   weather:null,   tz:-6 },
  { id:'usagulf',   name:'USA — Gulf Coast',     w:2,   biome:'palm',   weather:null,   tz:-6 },
  { id:'usaeast',   name:'USA — East Coast',     w:4,   biome:'meadow', weather:null,   tz:-5 },
  { id:'canadaeast',name:'Canada — Atlantic',    w:5,   biome:'pine',   weather:null,   tz:-3.5 },
  { id:'canadaarc', name:'Canada — Northwest Passage', w:8, biome:'ice', weather:'snow', tz:-6 },
  { id:'alaska2',   name:'Alaska — Arctic Coast',w:2,   biome:'ice',    weather:'snow', tz:-9 },
  { id:'bering2',   name:'Bering Strait — way back', w:0.5, biome:'ice', weather:'snow', tz:12 },
  // --- The Russian Arctic, all the way west ---
  { id:'chukotka2', name:'Chukotka (return)',    w:1,   biome:'ice',    weather:'snow', tz:12 },
  { id:'arcticeast',name:'Russia — High Arctic (East)', w:6, biome:'ice', weather:'snow', tz:9 },
  { id:'arcticwest',name:'Russia — High Arctic (West)', w:6, biome:'ice', weather:'snow', tz:5 },
  { id:'murmansk',  name:'Russia — Murmansk',    w:2,   biome:'birch',  weather:'snow', tz:3 },
  // --- Scandinavia & the Baltics: the way home ---
  { id:'norway',    name:'Norway',               w:3,   biome:'pine',   weather:'snow', tz:1 },
  { id:'denmark',   name:'Denmark',              w:0.5, biome:'meadow', weather:null,   tz:1 },
  { id:'sweden',    name:'Sweden',               w:2,   biome:'pine',   weather:null,   tz:1 },
  { id:'finland',   name:'Finland',              w:2,   biome:'pine',   weather:'snow', tz:2 },
  { id:'spb',       name:'Russia — St. Petersburg', w:0.5, biome:'birch', weather:'snow', tz:3 },
  { id:'estonia',   name:'Estonia',              w:0.3, biome:'meadow', weather:null,   tz:2 },
  { id:'latvia',    name:'Latvia',               w:0.3, biome:'meadow', weather:null,   tz:2 },
  { id:'lithuania', name:'Lithuania',            w:0.2, biome:'meadow', weather:null,   tz:2 },
  { id:'poland',    name:'Poland',               w:0.5, biome:'meadow', weather:null,   tz:1 },
  { id:'germany',   name:'Germany',              w:1,   biome:'meadow', weather:null,   tz:1 },
  { id:'netherlands',name:'Netherlands',         w:0.5, biome:'meadow', weather:'rain', tz:1 },
  { id:'home',      name:'England — HOME',       w:1,   biome:'meadow', weather:'rain', tz:0 },
];

const GOODS = {
  water: { icon:'💧', name:'Water',       price:2 },
  food:  { icon:'🍞', name:'Food',        price:3 },
  paste: { icon:'🪥', name:'Toothpaste',  price:4 },
  tent:  { icon:'⛺', name:'Tent',        price:25 },
};

/* ---------- STATE ---------- */
let S = null;       // game state
let totalU = 0;     // world length in units
let bounds = [];    // leg boundaries [start,end]

function totalUnits(minutes) { return Math.round(minutes * UNITS_PER_MINUTE); }

function legBoundaries() {
  let totalW = 0;
  for (const leg of ROUTE) totalW += leg.w;
  const out = [];
  let acc = 0;
  for (const leg of ROUTE) {
    // tiny countries still get a few units so shops/coins fit
    const len = Math.max(4, Math.round(leg.w / totalW * totalU));
    out.push({ start: acc, end: acc + len, leg });
    acc += len;
  }
  out[out.length - 1].end = totalU; // tail goes to the last leg
  return out;
}

function currentLegIndex(dist) {
  for (let i = 0; i < bounds.length; i++) {
    if (dist < bounds[i].end) return i;
  }
  return bounds.length - 1;
}

function newState(minutes) {
  totalU = totalUnits(minutes);
  bounds = legBoundaries();
  return {
    version: 1,
    mode: minutes === TEST_MINUTES ? 'test' : 'year',
    totalMinutes: minutes,
    dist: 0,                 // units travelled
    speed: 0,                // current speed
    money: MONEY_START,
    inv: { water: 2, food: 2, paste: 1, tent: 1 },
    tentHp: 100,             // tent condition
    needs: {                 // 0..100 (100 = great)
      food: 100, water: 100, energy: 100, teeth: 100, bladder: 0,
    },
    coinsTaken: {},          // collected coins: slotIndex -> 1
    startedAt: Date.now(),
    playSec: 0,              // total time in game (sec)
    donTimer: 0,             // seconds until next Twitch donation
    lastPedal: 0,
    pedalAnim: 0,            // -1 left / +1 right / 0 idle
    finished: false,
  };
}

/* ---------- СЕЙВ (только для этой игры) ---------- */
function saveGame() {
  if (!S || S.finished) return;
  try {
    // coinsTaken is an object in memory, a compact key array in the save
    const dump = Object.assign({}, S, { coinsTaken: Object.keys(S.coinsTaken) });
    localStorage.setItem(SAVE_KEY, JSON.stringify(dump));
  } catch (e) { /* место кончилось — не критично */ }
}

function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || s.version !== 1 || s.finished) return null;
    const taken = {};
    if (Array.isArray(s.coinsTaken)) {
      for (const k of s.coinsTaken) taken[k] = 1;
    }
    s.coinsTaken = taken;
    if (typeof s.donTimer !== 'number') s.donTimer = 0;
    totalU = totalUnits(s.totalMinutes);
    bounds = legBoundaries();
    return s;
  } catch (e) { return null; }
}

function clearSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
}

/* ---------- WORLD GEN (deterministic) ---------- */
function hash(n) {
  let h = (n * 2654435761) >>> 0;
  h ^= h >>> 13; h = (h * 1274126177) >>> 0; h ^= h >>> 16;
  return h / 4294967295;
}

const COIN_EVERY = 90;   // a coin roughly every N units
const OBJ_EVERY = 14;    // roadside object

// bigger countries get more shops
function shopsPerLeg(leg) { return leg.w >= 2 ? 3 : (leg.w >= 0.5 ? 2 : 1); }

function coinAt(i) {
  const r = hash(i * 91 + 11);
  if (r < 0.25) return null; // not every slot is taken
  return { d: i * COIN_EVERY, x: 0.25 + hash(i * 7 + 3) * 0.45 };
}

function shopsInLeg(legIdx) {
  const b = bounds[legIdx];
  const out = [];
  const n = shopsPerLeg(b.leg);
  for (let k = 0; k < n; k++) {
    const r = hash(legIdx * 131 + k * 17 + 5);
    out.push({ d: Math.round(b.start + (0.2 + 0.6 * r) * (b.end - b.start)) });
  }
  return out.sort((a, b2) => a.d - b2.d);
}

function nearestShop(maxDelta) {
  const legIdx = currentLegIndex(S.dist);
  let best = null;
  for (let i = Math.max(0, legIdx - 1); i <= Math.min(bounds.length - 1, legIdx + 1); i++) {
    for (const sh of shopsInLeg(i)) {
      const delta = Math.abs(sh.d - S.dist);
      if (delta <= maxDelta && (!best || delta < best.delta)) best = { shop: sh, delta, legIdx: i };
    }
  }
  return best;
}

/* ---------- PEDALS & BRAKE ---------- */
const PEDAL_IMPULSE = 1.15;
const PEDAL_WRONG = 0.15;     // repeating the same pedal — weak push
const BRAKE_POWER = 9.0;
const FRICTION = 1.6;

let pedalLHeld = false, pedalRHeld = false;
let pedalLDownAt = 0, pedalRDownAt = 0;
let lastPedalSide = 0;        // -1 left, +1 right
let lastPedalAt = 0;
const BRAKE_HOLD_MS = 200;    // other pedal must be HELD this long to brake

function pedalDown(which) {   // which: -1 left, +1 right
  const now = performance.now();
  const otherHeld = which < 0 ? pedalRHeld : pedalLHeld;
  const otherDownAt = which < 0 ? pedalRDownAt : pedalLDownAt;
  if (otherHeld && now - otherDownAt >= BRAKE_HOLD_MS) {
    // BRAKE: only when the other pedal is genuinely held down.
    // Quick alternating taps never trigger it.
    S.speed = Math.max(0, S.speed - BRAKE_POWER);
    toast('🛑 Brake!');
    lastPedalSide = 0;
    lastPedalAt = 0;
    return;
  }
  if (which === lastPedalSide && now - lastPedalAt < 1500) {
    S.speed = Math.min(S.speed + PEDAL_WRONG, maxSpeed()); // same pedal twice — missed
  } else {
    S.speed = Math.min(S.speed + PEDAL_IMPULSE, maxSpeed());
    S.pedalAnim = which;
    S.lastPedal = now;
  }
  lastPedalSide = which;
  lastPedalAt = now;
}

/* ---------- NEEDS ---------- */
// timings are in real MINUTES and scale with the mode
function needScale() { return S.totalMinutes / TEST_MINUTES; } // test=1, year=52560

function updateNeeds(dtMin) {
  const sc = needScale();
  const n = S.needs;
  n.food   = Math.max(0, n.food   - dtMin * 100 / (8 * sc));
  n.water  = Math.max(0, n.water  - dtMin * 100 / (5 * sc));
  n.teeth  = Math.max(0, n.teeth  - dtMin * 100 / (15 * sc));
  n.bladder = Math.min(100, n.bladder + dtMin * 100 / (6 * sc));
  // energy drops faster while pedalling
  const riding = S.speed > 0.5;
  n.energy = Math.max(0, n.energy - dtMin * 100 / ((riding ? 9 : 22) * sc));
}

function maxSpeed() {
  const n = S.needs;
  let v = 14; // units/s base
  if (n.food < 25) v *= 0.6;
  if (n.water < 25) v *= 0.6;
  if (n.energy < 20) v *= 0.5;
  if (n.bladder > 90) v *= 0.4;
  if (n.teeth < 10) v *= 0.9; // toothache is distracting
  return v;
}

/* ---------- ACTIONS ---------- */
function actEat() {
  if (S.inv.food <= 0) return toast('🍞 No food left — buy some at a shop!');
  S.inv.food--; S.needs.food = Math.min(100, S.needs.food + 40);
  toast('🍞 Yum. +40 food');
}
function actDrink() {
  if (S.inv.water <= 0) return toast('💧 No water left — buy some at a shop!');
  S.inv.water--; S.needs.water = Math.min(100, S.needs.water + 40);
  toast('💧 Gulp. +40 water');
}
function actTeeth() {
  if (S.speed > 1) return toast('🪥 Stop first to brush your teeth');
  if (S.inv.paste < 0.25) return toast('🪥 Out of toothpaste!');
  S.inv.paste = Math.round((S.inv.paste - 0.25) * 100) / 100;
  S.needs.teeth = 100;
  toast('🪥 Clean teeth!');
}
function actToilet() {
  if (S.speed > 1) return toast('🚽 Stop first');
  S.needs.bladder = 0;
  toast('🚽 Relief!');
}
function actTent() {
  if (S.speed > 1) return toast('⛺ Stop first to pitch the tent');
  if (S.inv.tent < 1) return toast('⛺ No tent!');
  if (S.tentHp <= 0) {
    S.inv.tent--; S.tentHp = 100;
    if (S.inv.tent < 1) return toast('⛺ The tent is torn — need a new one!');
  }
  S.tentHp = Math.max(0, S.tentHp - 15);
  S.needs.energy = 100;
  S.needs.food = Math.max(0, S.needs.food - 10); // sleeping is hungry work
  toast('⛺ Good sleep! Energy 100%');
}

/* ---------- TIME OF DAY & TIME ZONES ---------- */
// Game clock starts at 08:00 UTC on day 1 and advances with play time.
// Scale: year mode = real time; test mode = CLOCK_SCALE_TEST (day ≈ 2 min),
// so the whole day/night cycle is visible during the 10-minute test.
function clockScale() { return S.mode === 'test' ? CLOCK_SCALE_TEST : 1; }
function gameMinutes() { return 480 + (S.playSec / 60) * clockScale(); }
function dayNumber() { return Math.floor(gameMinutes() / 1440) + 1; }
function localMinutes(legIdx) {
  const tz = ROUTE[legIdx].tz;
  return ((gameMinutes() + tz * 60) % 1440 + 1440) % 1440;
}
function localHour(legIdx) { return localMinutes(legIdx) / 60; }

// 0 = full day, up to 0.55 = deep night, ramps at dawn/dusk
function darkness(legIdx) {
  const h = localHour(legIdx);
  if (h >= 7 && h < 19) return 0;
  if (h >= 19 && h < 21) return 0.55 * (h - 19) / 2;   // dusk
  if (h >= 5 && h < 7) return 0.55 * (7 - h) / 2;      // dawn
  return 0.55;                                          // night
}

function fmtClock(legIdx) {
  const m = Math.floor(localMinutes(legIdx));
  const hh = Math.floor(m / 60), mm = m % 60;
  const tz = ROUTE[legIdx].tz;
  const tzStr = 'UTC' + (tz >= 0 ? '+' : '−') + (Math.abs(tz) % 1 ? Math.abs(tz).toFixed(1) : Math.abs(tz));
  const icon = darkness(legIdx) > 0.2 ? '🌙' : '☀';
  return icon + ' ' + (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm + ' ' + tzStr;
}

/* ---------- РЕНДЕР ---------- */
const worldCv = document.getElementById('world');
const wctx = worldCv.getContext('2d');
const mapCv = document.getElementById('minimap');
const mctx = mapCv.getContext('2d');
let W = 0, H = 0, DPR = 1;

const PX_PER_UNIT = 6; // пикселей прокрутки на единицу пути

function resize() {
  DPR = window.devicePixelRatio || 1;
  const wrap = document.getElementById('world-wrap');
  W = wrap.clientWidth; H = wrap.clientHeight;
  worldCv.width = W * DPR; worldCv.height = H * DPR;
  wctx.setTransform(DPR, 0, 0, DPR, 0, 0);

  const sb = document.getElementById('sidebar');
  mapCv.width = Math.max(1, (sb.clientWidth - 8) * DPR);
  mapCv.height = Math.max(1, (sb.clientHeight - 12) * DPR);
  mctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener('resize', resize);

const BIOME_STYLE = {
  meadow:  { sky:0.16, road:0.28, veg:['tree','house'] },
  tunnel:  { sky:0.02, road:0.14, veg:['lamp'] },
  desert:  { sky:0.55, road:0.42, veg:['cactus','dune','camel'] },
  savanna: { sky:0.35, road:0.30, veg:['acacia','rock'] },
  jungle:  { sky:0.22, road:0.26, veg:['hut','tree','rickshaw'] },
  birch:   { sky:0.60, road:0.38, veg:['birch','izba'] },
  ice:     { sky:0.85, road:0.70, veg:['floe'] },
  pine:    { sky:0.18, road:0.25, veg:['pine','cactus','sign'] },
  palm:    { sky:0.28, road:0.27, veg:['palm','hut'] },
};

function grey(v) { return Math.round(v * 255); }

function roadRect() {
  const roadW = W * 0.72;
  return { x0: 0, x1: roadW, oceanX0: roadW, oceanX1: W };
}

function drawWorld(t) {
  const legIdx = currentLegIndex(S.dist);
  const leg = ROUTE[legIdx];
  const st = BIOME_STYLE[leg.biome];
  const R = roadRect();
  const roadW = R.x1 - R.x0;

  wctx.fillStyle = `rgb(${grey(st.sky)},${grey(st.sky)},${grey(st.sky)})`;
  wctx.fillRect(0, 0, W, H);
  const rg = grey(st.road);
  wctx.fillStyle = `rgb(${rg},${rg},${rg})`;
  wctx.fillRect(R.x0, 0, roadW, H);

  drawOcean(R, t, leg.biome === 'ice' || leg.biome === 'tunnel');

  const scroll = S.dist * PX_PER_UNIT;
  const edgeX = R.x1 - 8;
  wctx.strokeStyle = '#ddd';
  wctx.lineWidth = 2;
  wctx.beginPath();
  wctx.moveTo(edgeX, 0); wctx.lineTo(edgeX, H);
  wctx.stroke();

  wctx.strokeStyle = '#888';
  wctx.setLineDash([18, 26]);
  wctx.lineDashOffset = -(scroll % 44);
  wctx.lineWidth = 3;
  wctx.beginPath();
  wctx.moveTo(R.x0 + roadW * 0.45, 0);
  wctx.lineTo(R.x0 + roadW * 0.45, H);
  wctx.stroke();
  wctx.setLineDash([]);

  if (leg.biome === 'tunnel') drawTunnelLights(R, scroll);
  drawObjects(R, legIdx, scroll);
  drawCoins(R, scroll);
  drawShops(R, scroll);
  drawWeather(leg.weather, t);
  drawCyclist(R, t);
  drawDayNight(legIdx, t);
}

// Ночное затемнение поверх мира + звёзды; в тоннеле небо не видно
function drawDayNight(legIdx, t) {
  const dark = darkness(legIdx);
  if (dark <= 0.02) return;
  const isTunnel = ROUTE[legIdx].biome === 'tunnel';
  if (!isTunnel && dark > 0.2) {
    wctx.fillStyle = 'rgba(230,230,230,' + Math.min(0.9, dark) + ')';
    for (let i = 0; i < 40; i++) {
      const x = hash(i * 13 + 1) * W;
      const y = hash(i * 29 + 5) * H;
      if (((i + Math.floor(t / 700)) % 9) === 0) continue; // лёгкое мерцание
      wctx.fillRect(x, y, 1.5, 1.5);
    }
    // луна
    wctx.fillStyle = '#ddd';
    wctx.beginPath(); wctx.arc(W * 0.82, H * 0.14, 12, 0, 7); wctx.fill();
    wctx.fillStyle = '#000';
    wctx.beginPath(); wctx.arc(W * 0.82 - 5, H * 0.14 - 3, 10, 0, 7); wctx.fill();
  }
  wctx.fillStyle = 'rgba(0,0,0,' + dark + ')';
  wctx.fillRect(0, 0, W, H);
}

function drawOcean(R, t, calm) {
  const x0 = R.oceanX0;
  wctx.fillStyle = '#050505';
  wctx.fillRect(x0, 0, R.oceanX1 - x0, H);
  wctx.strokeStyle = calm ? '#333' : '#777';
  wctx.lineWidth = 1.5;
  const drift = calm ? 0 : Math.sin(t / 400) * 3;
  for (let y = -20; y < H + 20; y += 26) {
    const off = (t / 30 + y) % 26;
    wctx.beginPath();
    for (let x = x0 + 4; x < R.oceanX1 - 2; x += 8) {
      const yy = y + off + Math.sin((x + t / 8) / 18) * 3 + drift;
      if (x === x0 + 4) wctx.moveTo(x, yy); else wctx.lineTo(x, yy);
    }
    wctx.stroke();
  }
}

function drawTunnelLights(R, scroll) {
  wctx.fillStyle = '#999';
  for (let y = -40; y < H + 40; y += 90) {
    const yy = y + (scroll % 90);
    wctx.fillRect(R.x0 + 10, yy, 6, 6);
    wctx.fillRect(R.x1 - 24, yy, 6, 6);
  }
}

function objectX(R, frac) { return R.x0 + frac * (R.x1 - R.x0); }

function drawObjects(R, legIdx, scroll) {
  const st = BIOME_STYLE[ROUTE[legIdx].biome];
  const firstObj = Math.floor((S.dist - H / PX_PER_UNIT) / OBJ_EVERY);
  const count = Math.ceil(H / PX_PER_UNIT / OBJ_EVERY) + 4;
  for (let k = 0; k < count; k++) {
    const i = firstObj + k;
    if (i < 0) continue;
    const d = i * OBJ_EVERY;
    const y = H - (d * PX_PER_UNIT - scroll) - H * 0.35;
    if (y < -60 || y > H + 60) continue;
    const r = hash(i * 31 + 7);
    const frac = 0.06 + hash(i * 17) * 0.3;
    const x = objectX(R, frac);
    const kind = st.veg[Math.floor(r * st.veg.length) % st.veg.length];
    drawObject(kind, x, y, 0.8 + r * 0.5);
  }
}

function drawObject(kind, x, y, s) {
  const c = wctx;
  c.save(); c.translate(x, y); c.scale(s, s);
  c.fillStyle = '#0d0d0d'; c.strokeStyle = '#0d0d0d'; c.lineWidth = 2;
  switch (kind) {
    case 'tree':
      c.fillRect(-2, 0, 4, 10);
      c.beginPath(); c.arc(0, -6, 9, 0, 7); c.fill(); break;
    case 'pine':
      c.fillRect(-2, 0, 4, 8);
      for (let i = 0; i < 3; i++) {
        c.beginPath(); c.moveTo(0, -22 + i * 7); c.lineTo(-8 + i * 2, -6 + i * 7); c.lineTo(8 - i * 2, -6 + i * 7); c.fill();
      } break;
    case 'birch':
      c.strokeStyle = '#ddd'; c.lineWidth = 2.5;
      c.beginPath(); c.moveTo(0, 8); c.lineTo(0, -14); c.stroke();
      c.fillStyle = '#ddd'; c.beginPath(); c.arc(0, -18, 7, 0, 7); c.fill(); break;
    case 'cactus':
      c.lineWidth = 3; c.beginPath(); c.moveTo(0, 6); c.lineTo(0, -12);
      c.moveTo(0, -4); c.lineTo(-6, -4); c.lineTo(-6, -10);
      c.moveTo(0, 0); c.lineTo(6, 0); c.lineTo(6, -6); c.stroke(); break;
    case 'house': case 'izba': case 'hut':
      c.fillRect(-8, -6, 16, 12);
      c.beginPath(); c.moveTo(-10, -6); c.lineTo(0, -14); c.lineTo(10, -6); c.fill(); break;
    case 'acacia':
      c.fillRect(-1.5, 0, 3, 10);
      c.beginPath(); c.ellipse(0, -12, 12, 4, 0, 0, 7); c.fill(); break;
    case 'camel':
      c.beginPath(); c.ellipse(0, 0, 8, 5, 0, 0, 7); c.fill();
      c.beginPath(); c.arc(3, -6, 4, 0, 7); c.fill();
      c.fillRect(8, -8, 2.5, 10); c.fillRect(-6, 3, 2, 8); c.fillRect(4, 3, 2, 8); break;
    case 'rock': c.beginPath(); c.arc(0, 0, 5, 0, 7); c.fill(); break;
    case 'dune':
      c.strokeStyle = '#111'; c.beginPath(); c.moveTo(-14, 4); c.quadraticCurveTo(0, -8, 14, 4); c.stroke(); break;
    case 'rickshaw':
      c.fillRect(-7, -4, 14, 8);
      c.beginPath(); c.arc(-4, 6, 3.5, 0, 7); c.arc(5, 6, 3.5, 0, 7); c.fill(); break;
    case 'floe':
      c.fillStyle = '#eee'; c.beginPath(); c.moveTo(-8, 2); c.lineTo(-2, -5); c.lineTo(6, -3); c.lineTo(9, 3); c.fill(); break;
    case 'lamp':
      c.fillRect(-1, -16, 2, 20);
      c.fillStyle = '#bbb'; c.fillRect(-3, -19, 6, 4); break;
    case 'sign':
      c.fillRect(-1, -12, 2, 16);
      c.fillRect(-9, -20, 18, 9); break;
    case 'palm':
      c.fillRect(-1.5, 0, 3, 12);
      for (let a = 0; a < 5; a++) {
        const ang = -Math.PI / 2 + (a - 2) * 0.5;
        c.beginPath(); c.moveTo(0, -12);
        c.quadraticCurveTo(Math.cos(ang) * 10, -12 + Math.sin(ang) * 8, Math.cos(ang) * 13, -12 + Math.sin(ang) * 12 + 4);
        c.stroke();
      } break;
  }
  c.restore();
}

function drawCoins(R, scroll) {
  const first = Math.floor((S.dist - H / PX_PER_UNIT) / COIN_EVERY);
  const count = Math.ceil(H / PX_PER_UNIT / COIN_EVERY) + 3;
  for (let k = 0; k < count; k++) {
    const i = first + k;
    if (i < 0) continue;
    const coin = coinAt(i);
    if (!coin || S.coinsTaken[i]) continue;
    const y = H - (coin.d * PX_PER_UNIT - scroll) - H * 0.35;
    if (y < -20 || y > H + 20) continue;
    const x = objectX(R, coin.x);
    wctx.fillStyle = '#ddd';
    wctx.beginPath(); wctx.arc(x, y, 5, 0, 7); wctx.fill();
    wctx.fillStyle = '#666';
    wctx.beginPath(); wctx.arc(x, y, 2.5, 0, 7); wctx.fill();
  }
}

function drawShops(R, scroll) {
  const legIdx = currentLegIndex(S.dist);
  for (let i = Math.max(0, legIdx - 1); i <= Math.min(bounds.length - 1, legIdx + 1); i++) {
    for (const sh of shopsInLeg(i)) {
      const y = H - (sh.d * PX_PER_UNIT - scroll) - H * 0.35;
      if (y < -50 || y > H + 50) continue;
      const x = R.x1 - 26;
      wctx.fillStyle = '#ccc';
      wctx.beginPath(); wctx.moveTo(x - 12, y); wctx.lineTo(x, y - 12); wctx.lineTo(x + 12, y); wctx.fill();
      wctx.fillStyle = '#999';
      wctx.fillRect(x - 10, y, 20, 12);
      wctx.fillStyle = '#000';
      wctx.font = '9px monospace';
      wctx.fillText('SHOP', x - 12, y + 10);
    }
  }
}

function drawWeather(kind, t) {
  if (!kind) return;
  if (kind === 'rain') {
    wctx.strokeStyle = 'rgba(200,200,200,0.55)';
    wctx.lineWidth = 1;
    for (let i = 0; i < 40; i++) {
      const x = (hash(i * 3) * W + (t / 4)) % W;
      const y = (hash(i * 5) * H + (t / 1.5)) % H;
      wctx.beginPath(); wctx.moveTo(x, y); wctx.lineTo(x - 3, y + 9); wctx.stroke();
    }
  } else if (kind === 'snow') {
    wctx.fillStyle = 'rgba(230,230,230,0.5)';
    for (let i = 0; i < 35; i++) {
      const x = (hash(i * 3) * W + Math.sin(t / 900 + i) * 14 + W) % W;
      const y = (hash(i * 5) * H + (t / 6 + i * 40)) % H;
      wctx.fillRect(x, y, 2.5, 2.5);
    }
  } else if (kind === 'sand') {
    wctx.fillStyle = 'rgba(180,180,180,0.25)';
    for (let i = 0; i < 25; i++) {
      const x = (hash(i * 3) * W + (t / 2.2)) % W;
      const y = hash(i * 7) * H;
      wctx.fillRect(x, y, 8, 1.2);
    }
  }
}

function drawCyclist(R, t) {
  const x = R.x1 - 30;
  const y = H * 0.68;
  const c = wctx;
  const bounce = S.speed > 0.3 ? Math.sin(t / 90) * 1.5 : 0;
  c.save(); c.translate(x, y + bounce);
  c.strokeStyle = '#eee'; c.fillStyle = '#eee'; c.lineWidth = 2.5;
  c.beginPath(); c.arc(0, 12, 9, 0, 7); c.stroke();
  c.beginPath(); c.arc(0, -10, 9, 0, 7); c.stroke();
  c.beginPath(); c.moveTo(0, 12); c.lineTo(0, -12); c.stroke();
  c.beginPath(); c.arc(0, -18, 5, 0, 7); c.fill();
  c.fillRect(-6, -6, 12, 8);
  const legL = S.pedalAnim < 0 ? -4 : 2;
  const legR = S.pedalAnim > 0 ? 4 : -2;
  c.beginPath(); c.moveTo(-4, 2); c.lineTo(-7, 8 + legL); c.stroke();
  c.beginPath(); c.moveTo(4, 2); c.lineTo(7, 8 + legR); c.stroke();
  c.restore();
}

/* ---------- ХЕЛПЕРЫ ---------- */
function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

// Всплывающая подсказка (создаём элемент на лету)
let toastTimer = null;
function toast(text) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.style.cssText = 'position:fixed;left:50%;bottom:150px;transform:translateX(-50%);' +
      'background:rgba(20,20,20,0.95);border:1px solid #666;color:#eee;font-family:monospace;' +
      'font-size:14px;padding:8px 14px;border-radius:8px;z-index:30;pointer-events:none;' +
      'max-width:90%;text-align:center;transition:opacity .3s;';
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.style.opacity = '1';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.opacity = '0'; }, 1800);
}

function fmtTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return m + ':' + (s < 10 ? '0' : '') + s;
}

/* ---------- HUD (drawn on the world canvas) ---------- */
function drawHud() {
  const c = wctx;
  const legIdx = currentLegIndex(S.dist);
  const leg = ROUTE[legIdx];
  const n = S.needs;

  // region plate
  c.fillStyle = 'rgba(0,0,0,0.65)';
  c.fillRect(6, 6, Math.min(W - 80, 230), 40);
  c.fillStyle = '#eee';
  c.font = '12px monospace';
  c.fillText(leg.name, 12, 22);
  c.fillStyle = '#bbb';
  c.fillText('Day ' + dayNumber() + ' · ' + fmtClock(legIdx), 12, 38);

  // need bars
  const bars = [
    ['Food', n.food], ['Water', n.water], ['Sleep', n.energy],
    ['Teeth', n.teeth], ['Bladder', 100 - n.bladder],
  ];
  const bw = 44, bh = 5;
  let by = 52;
  c.font = '9px monospace';
  for (const [label, v] of bars) {
    c.fillStyle = '#aaa';
    c.fillText(label, 8, by + bh + 1);
    c.fillStyle = '#333';
    c.fillRect(50, by, bw, bh);
    c.fillStyle = v > 40 ? '#ccc' : (v > 15 ? '#999' : '#f66');
    c.fillRect(50, by, bw * clamp(v, 0, 100) / 100, bh);
    by += 13;
  }

  // speed and money
  c.fillStyle = '#ddd';
  c.font = '12px monospace';
  c.fillText('v=' + S.speed.toFixed(1), 8, by + 12);
  c.fillText('◉ ' + S.money, 8, by + 28);
  const pct = Math.floor(S.dist / totalU * 100);
  c.fillText(pct + '%  ' + fmtTime(S.playSec), 8, by + 44);

  // inventory
  c.fillStyle = '#888';
  c.font = '10px monospace';
  c.fillText('🍞' + S.inv.food + ' 💧' + S.inv.water + ' 🪥' + Math.floor(S.inv.paste * 100) + '% ⛺' + (S.inv.tent > 0 ? S.tentHp + '%' : '—'), 8, by + 60);
}

/* ---------- МИНИКАРТА ---------- */
function drawMinimap() {
  const c = mctx;
  const w = mapCv.width / DPR, h = mapCv.height / DPR;
  if (w < 2 || h < 2) return;
  c.fillStyle = '#000';
  c.fillRect(0, 0, w, h);

  // полосы регионов (старт внизу)
  for (let i = 0; i < bounds.length; i++) {
    const b = bounds[i];
    const st = BIOME_STYLE[b.leg.biome];
    const y0 = h - (b.end / totalU) * h;
    const y1 = h - (b.start / totalU) * h;
    const g = grey(st.road * 0.9 + 0.08);
    c.fillStyle = `rgb(${g},${g},${g})`;
    c.fillRect(w / 2 - 6, y0, 12, Math.max(2, y1 - y0));
  }

  // лавки
  c.fillStyle = '#fff';
  for (let i = 0; i < bounds.length; i++) {
    for (const sh of shopsInLeg(i)) {
      const y = h - (sh.d / totalU) * h;
      c.fillRect(w / 2 + 8, y - 1.5, 3, 3);
    }
  }

  // позиция
  const py = h - (S.dist / totalU) * h;
  c.fillStyle = '#fff';
  c.beginPath(); c.arc(w / 2, py, 3.5, 0, 7); c.fill();
  c.strokeStyle = '#fff';
  c.lineWidth = 1;
  c.beginPath(); c.moveTo(2, py); c.lineTo(w - 2, py); c.stroke();

  // финиш
  c.fillStyle = '#fff';
  c.fillRect(w / 2 - 6, 1, 12, 2);
}

/* ---------- SHOP ---------- */
const shopScreen = () => document.getElementById('shopScreen');
let shopCtx = null;      // {legIdx, lang}
let lastShopD = -1e9;    // don't reopen the same shop right away

function openShop(legIdx) {
  shopCtx = { legIdx };
  document.getElementById('shopGreet').textContent = 'Hello, traveller!';
  document.getElementById('shopGreetTr').textContent =
    'Roadside shop · ' + ROUTE[legIdx].name;
  document.getElementById('shopMoney').textContent = S.money;

  const box = document.getElementById('shopItems');
  box.innerHTML = '';
  for (const key of Object.keys(GOODS)) {
    const g = GOODS[key];
    const row = document.createElement('div');
    row.className = 'shopItem';
    row.innerHTML = '<span>' + g.icon + ' ' + g.name + '</span>' +
      '<span class="price">' + g.price + ' ◉</span>';
    row.addEventListener('click', () => buyItem(key));
    box.appendChild(row);
  }
  shopScreen().classList.remove('hidden');
}

function closeShop() {
  shopScreen().classList.add('hidden');
  shopCtx = null;
}

function buyItem(itemKey) {
  const price = GOODS[itemKey].price;
  if (S.money < price) {
    toast('◉ Not enough money (' + S.money + '/' + price + ') — wait for donations!');
    return;
  }
  S.money -= price;
  if (itemKey === 'tent') { S.inv.tent++; S.tentHp = 100; }
  else if (itemKey === 'paste') S.inv.paste = Math.min(1, S.inv.paste + 1);
  else S.inv[itemKey]++;
  document.getElementById('shopMoney').textContent = S.money;
  toast(GOODS[itemKey].icon + ' Bought ' + GOODS[itemKey].name + '!');
  saveGame();
}

/* ---------- MESSAGE ---------- */
function showMsg(title, text, statsHtml) {
  document.getElementById('msgTitle').textContent = title;
  document.getElementById('msgText').textContent = text;
  document.getElementById('msgStats').innerHTML = statsHtml || '';
  document.getElementById('msgScreen').classList.remove('hidden');
}

/* ---------- FINISH ---------- */
function finishGame() {
  S.finished = true;
  clearSave();
  showMsg(
    '🏁 ROUND-THE-WORLD COMPLETE!',
    'You rode around the whole world on a bicycle. The ocean was on your right the entire time.',
    'Time on the road: ' + fmtTime(S.playSec) + '<br>' +
    'Days passed: ' + dayNumber() + '<br>' +
    'Money left: ' + S.money + ' ◉<br>' +
    'Mode: ' + (S.mode === 'test' ? 'test' : 'year')
  );
}

/* ---------- INPUT ---------- */
let lastTouchAt = 0;

function bindHold(el, side) {
  const down = (e) => {
    e.preventDefault();
    if (!S || S.finished) return;
    const now = performance.now();
    // browsers fire a ghost mousedown right after touchstart — ignore it
    if (e.type === 'touchstart') lastTouchAt = now;
    if (e.type === 'mousedown' && now - lastTouchAt < 600) return;
    if (side < 0) { pedalLHeld = true; pedalLDownAt = now; }
    else { pedalRHeld = true; pedalRDownAt = now; }
    el.classList.add('hit');
    pedalDown(side);
  };
  const up = () => {
    if (side < 0) pedalLHeld = false; else pedalRHeld = false;
    el.classList.remove('hit');
  };
  el.addEventListener('touchstart', down, { passive: false });
  el.addEventListener('mousedown', down);
  el.addEventListener('touchend', up);
  el.addEventListener('touchcancel', up);
  el.addEventListener('mouseup', up);
  el.addEventListener('mouseleave', up);
}

bindHold(document.getElementById('pedalL'), -1);
bindHold(document.getElementById('pedalR'), +1);

// клавиатура для тестов на десктопе
document.addEventListener('keydown', (e) => {
  if (!S || S.finished) return;
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'ф') pedalDown(-1);
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'в') pedalDown(+1);
});

document.getElementById('actEat').addEventListener('click', () => S && actEat());
document.getElementById('actDrink').addEventListener('click', () => S && actDrink());
document.getElementById('actToilet').addEventListener('click', () => S && actToilet());
document.getElementById('actTeeth').addEventListener('click', () => S && actTeeth());
document.getElementById('actTent').addEventListener('click', () => S && actTent());
document.getElementById('shopClose').addEventListener('click', () => { closeShop(); lastShopD = S ? S.dist : -1e9; });
document.getElementById('msgOk').addEventListener('click', () => {
  document.getElementById('msgScreen').classList.add('hidden');
  if (S && S.finished) showTitle();
});

/* ---------- ГЛАВНЫЙ ЦИКЛ ---------- */
let running = false;
let lastFrame = 0;
let saveTimer = 0;

function loop(t) {
  if (!running) return;
  const dt = clamp((t - lastFrame) / 1000, 0, 0.1);
  lastFrame = t;

  if (!isOverlayOpen() && S && !S.finished) {
    S.playSec += dt;

    // трение и ограничение скорости
    S.speed = Math.max(0, S.speed - FRICTION * dt);
    S.speed = Math.min(S.speed, maxSpeed());

    // движение
    S.dist = Math.min(totalU, S.dist + S.speed * dt);

    // needs (dt in minutes)
    updateNeeds(dt / 60);

    // Twitch donations: the legend of our income — trickles in while riding
    if (S.speed > 1) {
      S.donTimer += dt;
      if (S.donTimer >= DONATION_EVERY_SEC) {
        S.donTimer = 0;
        const amount = 1 + Math.floor(Math.random() * 3);
        S.money += amount;
        toast('📺 Donation from the stream +' + amount + ' ◉');
      }
    }

    // legs back to idle when not pedalling
    if (t - lastPedalAt > 350) S.pedalAnim = 0;

    // collecting coins
    const slot = Math.round(S.dist / COIN_EVERY);
    for (let i = slot - 1; i <= slot + 1; i++) {
      if (i < 0 || S.coinsTaken[i]) continue;
      const coin = coinAt(i);
      if (coin && Math.abs(coin.d - S.dist) < 6) {
        S.coinsTaken[i] = 1;
        S.money++;
      }
    }

    // shop nearby and stopped — open it
    const near = nearestShop(7);
    if (near && S.speed < 1 && Math.abs(S.dist - lastShopD) > 25) {
      lastShopD = S.dist;
      openShop(near.legIdx);
    }

    // finish
    if (S.dist >= totalU) finishGame();

    // autosave every 5 seconds
    saveTimer += dt;
    if (saveTimer > 5) { saveTimer = 0; saveGame(); }
  }

  if (S) {
    drawWorld(t);
    drawHud();
    drawMinimap();
  }
  requestAnimationFrame(loop);
}

function isOverlayOpen() {
  return !document.getElementById('shopScreen').classList.contains('hidden') ||
         !document.getElementById('msgScreen').classList.contains('hidden') ||
         !document.getElementById('titleScreen').classList.contains('hidden');
}

// save when minimised / closed
document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); });
window.addEventListener('pagehide', saveGame);

/* ---------- TITLE SCREEN & START ---------- */
function showTitle() {
  running = false;
  const saved = loadGame();
  const btnC = document.getElementById('btnContinue');
  const info = document.getElementById('saveInfo');
  if (saved) {
    btnC.disabled = false;
    btnC.style.opacity = '1';
    const pct = Math.floor(saved.dist / totalUnits(saved.totalMinutes) * 100);
    info.textContent = 'Save: ' + pct + '% of the way, ' + fmtTime(saved.playSec) +
      ' played, mode "' + (saved.mode === 'test' ? 'test' : 'year') + '"';
  } else {
    btnC.disabled = true;
    btnC.style.opacity = '0.4';
    info.textContent = 'No saves yet.';
  }
  document.getElementById('titleScreen').classList.remove('hidden');
}

function startGame(state) {
  S = state;
  document.getElementById('titleScreen').classList.add('hidden');
  resize();
  running = true;
  lastFrame = performance.now();
  saveTimer = 0;
  requestAnimationFrame(loop);
}

document.getElementById('btnContinue').addEventListener('click', () => {
  const saved = loadGame();
  if (saved) startGame(saved);
});
document.getElementById('btnNewTest').addEventListener('click', () => {
  clearSave();
  startGame(newState(TEST_MINUTES));
});
document.getElementById('btnNewYear').addEventListener('click', () => {
  clearSave();
  startGame(newState(YEAR_MINUTES));
});

/* ---------- ТЕСТОВЫЙ АВТОПИЛОТ (?test=1) ---------- */
const AUTO_TEST = /[?&]test=1/.test(location.search);
if (AUTO_TEST) {
  clearSave();
  startGame(newState(TEST_MINUTES));
  if (/[?&]shop=1/.test(location.search)) {
    // teleport to the first shop and stop — check auto-open
    S.dist = shopsInLeg(0)[0].d - 2;
    S.speed = 0;
  }
  const mClock = location.search.match(/[?&]clock=(\d+)/);
  if (mClock) S.playSec = +mClock[1];      // wind the game clock forward
  const mDist = location.search.match(/[?&]dist=(\d+)/);
  if (mDist) S.dist = Math.min(totalU - 1, +mDist[1]); // teleport along the route
  let side = -1;
  setInterval(() => {
    if (S && !S.finished && !isOverlayOpen()) {
      pedalDown(side);
      side = -side;
    }
  }, 130);
  // автозакрытие лавки, чтобы не встать навсегда
  setInterval(() => {
    if (!shopScreen().classList.contains('hidden')) closeShop();
  }, 4000);
} else {
  showTitle();
}
resize();
