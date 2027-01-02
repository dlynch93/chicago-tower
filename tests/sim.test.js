/* Run from the project folder: jsc tests/sim.test.js   (or: node tests/sim.test.js) */
if (typeof require !== 'undefined') { require('../js/data.js'); require('../js/sim.js'); require('../js/music.js'); }
else { load('js/data.js'); load('js/sim.js'); load('js/music.js'); }
var out = typeof print !== 'undefined' ? print : console.log, bad = 0, n = 0;
function test(name, fn) { n++; try { fn(); out('ok   ' + name); } catch (e) { bad++; out('FAIL ' + name + '\n     ' + e.message); } }
function is(a, b, m) { if (a !== b) throw Error((m || '') + ' expected ' + b + ', got ' + a); }
function ok(v, m) { if (!v) throw Error(m || 'not true'); }
var G = CT.Game, fresh = (t, o) => { var g = new G(t || 'tribune', Object.assign({ seed: 7, events: false }, o)); return g; };
var months = (g, k) => { for (var i = 0; i < k * 4; i++) g.week(); };

test('towers start empty with their own outline', () => {
  for (var id in CT.TOWERS) { var g = fresh(id); is(g.s.units.length + g.s.shafts.length, 0); }
  var s = fresh('sears'); ok(s.inside(0, 49)); ok(!s.inside(25, 50)); ok(!s.inside(4, 70)); ok(s.inside(19, 110)); ok(!s.inside(20, 110)); ok(!s.inside(10, 111));
  ok(s.inside(0, 0) && s.inside(27, -4)); ok(!s.inside(10, -5)); var h = fresh('hancock'); ok(h.inside(0, 0) && !h.inside(-1, 0));
});
test('units cannot overlap or leave the outline', () => {
  var g = fresh(); ok(g.build('office', 2, 6).ok); ok(!g.build('office', 5, 6).ok); ok(!g.build('office', 16, 6).ok); ok(g.build('office', 6, 6).ok);
});
test('the home screen carries the website’s name at the bottom', () => { var h = readFile('index.html'), at = h.indexOf('<a href="https://www.thenewchicagoan.com/" target="_blank" rel="noopener">A New Chicagoan Game</a>'); ok(at > h.indexOf('id="homeTools"') && at < h.indexOf('</section>')); });
test('building charges the listed price; undo gives it back', () => {
  var g = fresh(), c = g.s.cash; g.buildMany([['office', 2, 6], ['office', 6, 6]]); is(g.s.cash, c - 124000);
  ok(g.undo()); is(g.s.cash, c); is(g.s.units.length, 0); ok(!g.undo());
});
test('undo is gone once a month closes', () => { var g = fresh(); g.build('office', 2, 2); months(g, 1); ok(!g.undo()); });
test('fill stops when cash runs out, never below zero', () => {
  var g = fresh(); g.s.cash = 130000; var plan = g.fill('office', 0, 1, 19, 5); is(plan.length, 2); g.buildMany(plan); is(g.s.units.length, 2); is(g.s.cash, 6000);
});
test('locked, height-limited and one-per-tower units are enforced', () => {
  var g = fresh('hancock'); g.s.cash = 1e9; ok(!g.build('pool', 5, 5).ok); g.s.stars = 5;
  ok(!g.build('penthouse', 8, 40).ok); ok(g.build('penthouse', 8, 90).ok); ok(g.build('observatory', 8, 95).ok); ok(!g.build('observatory', 8, 97).ok);
});
test('floors above the stairs need an elevator', () => {
  var g = fresh(); g.build('apartment', 5, 3); g.build('apartment', 5, 10); g.refresh();
  ok(g.reach(3)); ok(!g.reach(10)); ok(g.buildShaft('local', 2, 1, 12).ok); ok(g.reach(10)); ok(!g.reach(13));
});
test('local elevators are limited to 30 floors and to the outline', () => {
  var g = fresh('sears'); ok(!g.buildShaft('local', 10, 1, 31).ok); ok(g.buildShaft('local', 10, 1, 30).ok); ok(!g.buildShaft('express', 24, 1, 60).ok);
});
test('express plus sky lobby carries riders to a second local elevator', () => {
  var g = fresh('sears'); g.s.cash = 1e9; g.buildShaft('express', 10, 1, 50); g.buildShaft('local', 12, 50, 79);
  ok(!g.reach(60)); g.build('skylobby', 14, 50); ok(g.reach(60)); ok(!g.reach(40), 'express must not stop between lobbies');
});
test('removing the sky lobby cuts off floors above', () => {
  var g = fresh('sears'); g.s.cash = 1e9; g.buildShaft('express', 10, 1, 50); g.buildShaft('local', 12, 50, 79); g.build('skylobby', 14, 50);
  g.build('office', 14, 60); months(g, 6); ok(g.s.units[1].occ, 'fills'); g.demolish('unit', g.s.units[0].id); ok(!g.reach(60)); months(g, 6); ok(!g.s.units.find(u => u.type === 'office').occ);
});
test('more cars shorten waits', () => {
  var g = fresh(); g.s.cash = 1e9; g.buildShaft('local', 2, 1, 25); g.buildMany(g.fill('office', 4, 5, 17, 25)); g.s.units.forEach(u => u.occ = true); g.refresh();
  var a = g.waitAt(20); for (var i = 0; i < 5; i++) ok(g.addCar(g.s.shafts[0].id).ok); ok(g.waitAt(20) < a); 
});
test('noise makes homes less happy; amenities help', () => {
  var g = fresh(); g.s.cash = 1e9; g.s.stars = 5; g.build('apartment', 2, 3); var u = g.s.units[0], base = g.mood(u).target;
  g.build('blues', 5, 3); ok(g.mood(u).target < base); g.demolish('unit', g.s.units[1].id); g.build('pool', 5, 3); ok(g.mood(u).target > base);
});
test('rent rises with height', () => { var g = fresh('sears'); ok(g.income('apartment', 100) > g.income('apartment', 2)); });
test('condos pay once, not again after the owner leaves', () => {
  var g = fresh(); g.s.stars = 2; g.build('condo', 5, 3); var u = g.s.units[0]; months(g, 12); ok(u.occ && u.sold); is(g.s.totals.condo, g.salePrice(u));
  u.occ = false; months(g, 12); ok(u.occ); is(g.s.totals.condo, g.salePrice(u));
});
test('monthly statement adds up to the cash change', () => {
  var g = fresh(); g.build('office', 0, 1); g.build('hotdog', 6, 1); months(g, 3); var c = g.s.cash; months(g, 1); var L = g.s.ledger; is(g.s.cash - c, L.net);
  is(L.net, Object.keys(L.in).reduce((a, k) => a + L.in[k], 0) - Object.keys(L.out).reduce((a, k) => a + L.out[k], 0));
});
test('late notice, then foreclosure, then sale', () => {
  var g = fresh(); g.s.cash = -1000; months(g, 1); is(g.s.distress.stage, 'late'); months(g, 1); is(g.s.distress.stage, 'late'); months(g, 1); is(g.s.distress.stage, 'foreclosure');
  ok(!g.build('hotdog', 0, 1).ok, 'no building in the red'); months(g, 5); is(g.s.over, null); months(g, 1); ok(g.s.over); ok(g.s.over.price > 0); var m = g.s.month; months(g, 3); is(g.s.month, m, 'stops');
});
test('getting back above zero ends foreclosure', () => {
  var g = fresh(); g.s.cash = -1000; months(g, 4); is(g.s.distress.stage, 'foreclosure'); g.s.cash = 5e5; months(g, 1); is(g.s.distress.stage, 'ok');
});
test('bankrupt start is poorer, pricier and run-down', () => {
  var a = fresh('hancock'), b = fresh('hancock', { bankrupt: true }); ok(b.s.cash < a.s.cash / 2); is(b.s.rate, CT.RULES.badRate); ok(b.s.units.length > 5); ok(b.s.units.every(u => u.cond < 60)); ok(b.s.shafts.length);
});
test('renovating restores a unit and costs money', () => {
  var g = fresh('tribune', { bankrupt: true }), u = g.s.units[0], c = g.s.cash; ok(g.renovate([u.id]).ok); is(u.cond, 100); ok(g.s.cash < c);
});
test('paying off the loan ends payments', () => {
  var g = fresh(); g.s.cash = 5e6; g.payLoan(1e9); is(g.s.loan, 0); months(g, 1); is(g.s.ledger.out.loan, 0);
});
test('landmark needs five stars and no loan', () => {
  var g = fresh(); g.s.stars = 5; months(g, 1); ok(!g.s.landmark); g.s.loan = 0; months(g, 1); ok(g.s.landmark);
});
test('saves round-trip; damaged saves are refused', () => {
  var g = fresh('sears', { events: true }); g.build('office', 0, 1); g.buildShaft('local', 10, 1, 20); months(g, 5); var j = g.save(), h = G.load(j);
  months(g, 20); months(h, 20); is(h.save(), g.save(), 'same future');
  is(G.load('garbage'), null); is(G.load('{"v":1}'), null); is(G.load(null), null); is(G.load(j.replace('"office"', '"nope"')), null);
});
test('same seed, same game', () => { var a = fresh('tribune', { events: true }), b = fresh('tribune', { events: true }); [a, b].forEach(g => { g.build('office', 0, 1); months(g, 40); }); is(a.save(), b.save()); });
/* ---------- below the street, escalators, malls and connections ---------- */
var rich = (t, stars) => { var g = fresh(t); g.s.cash = 1e9; g.s.stars = stars || 5; g.refresh(); return g; };
test('prices are shares of the observation deck, and nothing costs more', () => {
  var U = CT.UNITS, was = { apartment: 42000, condo: 95000, penthouse: 320000, office: 62000, corporate: 165000, hotdog: 28000, shop: 65000, restaurant: 130000, blues: 190000, hotel: 58000, observatory: 850000, pool: 210000, gym: 90000, maintenance: 45000, skylobby: 90000 };
  for (var k in was) is(U[k].cost, was[k], k); is(U.observatory.cost, CT.TOP_PRICE); for (var k in U) ok(U[k].cost > 0 && (k === 'observatory' || U[k].cost < CT.TOP_PRICE), k);
  is(CT.SHAFTS.local.perFloor, 3500); is(CT.SHAFTS.local.car, 28000); is(CT.SHAFTS.express.perFloor, 2500); is(CT.SHAFTS.express.car, 45000);
});
test('only some units can go below the street', () => {
  var g = rich('sears'); ['apartment', 'condo', 'penthouse', 'office', 'corporate', 'hotel', 'observatory', 'skylobby'].forEach(t => ok(!g.canPlace(t, 2, 0).ok, t));
  ['shop', 'hotdog', 'restaurant', 'blues', 'pool', 'gym', 'maintenance', 'mall', 'escalator'].forEach(t => ok(g.canPlace(t, 2, -1).ok, t)); is(CT.floorName(0), 'B1'); is(CT.floorName(-4), 'B5'); is(CT.floorName(7), '7');
});
test('stairs reach B2; deeper needs an elevator or escalator', () => {
  var g = rich(); ok(g.reach(0) && g.reach(-1)); ok(!g.reach(-2)); g.build('escalator', 2, -2); ok(g.reach(-2)); g.demolish('unit', g.s.units[0].id); ok(!g.reach(-2)); ok(g.buildShaft('local', 10, -2, 5).ok); ok(g.reach(-2)); 
  var e = g.s.shafts[0]; ok(!g.extendShaft(e.id, -1, 1).ok, 'bedrock');
});
test('an elevator can be extended down into the basement', () => { var g = rich('sears'); g.buildShaft('local', 10, 1, 20); is(g.extendShaft(g.s.shafts[0].id, -1, 9).floors, 5); is(g.s.shafts[0].f0, -4); ok(g.reach(-4)); });
test('escalators link floors, four flights at most', () => {
  var g = rich('sears'); for (var f = 3; f < 9; f++) ok(g.build('escalator', f % 2 ? 2 : 6, f).ok, 'floor ' + f); ok(g.reach(7)); ok(!g.reach(8)); ok(g.waitAt(7) > g.waitAt(5));
  ok(!g.canPlace('escalator', 15, 4).ok, 'one per pair of floors'); is(g.at(2, 3), g.at(2, 4), 'takes both floors');
});
test('riders who finish by escalator still count toward the elevator', () => {
  var g = rich('sears'); g.buildShaft('local', 10, 1, 20); g.build('escalator', 2, 20); ok(g.reach(21)); g.build('office', 6, 21); var before = g.load.get(g.s.shafts[0].id); g.s.units[1].occ = true; g.refresh(); ok(g.load.get(g.s.shafts[0].id) > before);
});
test('escalators bring shoppers off the sidewalk', () => { var g = rich('sears'); g.build('shop', 10, 0); var u = g.s.units[0], a = g.traffic(u); g.build('escalator', 2, 0); ok(g.traffic(u) > a * 1.4); });
test('a mall fills two floors and draws a crowd', () => {
  var g = rich('sears'); g.build('shop', 20, 3); var u = g.s.units[0], a = g.traffic(u); ok(g.build('mall', 2, 3).ok); is(g.at(5, 3), g.at(5, 4)); ok(!g.build('office', 4, 4).ok); g.week(); ok(g.s.units[1].occ); ok(g.traffic(u) > a); ok(g.near.shop[8] && g.near.food[8]); ok(!g.canPlace('mall', 2, 110).ok, 'no room above the roof');
});
test('dragging out tall units never overlaps them', () => { ['mall', 'escalator'].forEach(t => { var g = rich('sears'), plan = g.fill(t, 0, 1, 27, 8); ok(plan.length > 2); is(g.buildMany(plan).ids.length, plan.length, t); var g2 = rich('sears'), down = g2.fill(t, 0, 8, 27, 1); is(g2.buildMany(down).ids.length, down.length, t + ' down'); }); });
test('CTA connection: B3 or deeper, one per tower, and it pays off', () => {
  var g = rich(), T = CT.TOWERS; for (var id in T) ok(T[id].below >= 3, id); ok(!g.build('cta', 2, -1).ok); g.build('office', 10, 2); g.build('shop', 2, 0); var o = g.s.units[0], s = g.s.units[1], m = g.mood(o).target, t = g.traffic(s), d = g.T.market.office;
  ok(g.build('cta', 2, -2).ok); ok(g.cta, 'open at once: its upper level is on B2'); ok(g.mood(o).target > m); ok(g.traffic(s) > t); ok(!g.build('cta', 2, -2).ok); g.s.stars = 2; g.demolish('unit', g.s.units[2].id); ok(!g.build('cta', 2, -2).ok, 'locked before three stars');
});
test('the pedway joins B1 only and is busiest in the cold', () => {
  var g = rich(); ok(!g.build('pedway', 2, 1).ok); ok(!g.build('pedway', 2, -1).ok); ok(g.build('pedway', 2, 0).ok); g.s.month = 6; g.refresh(); var summer = g.flow[0]; g.s.month = 12; g.refresh(); ok(g.flow[0] > summer);
});
test('a station nobody can reach does nothing', () => { var g = rich('sears'); g.build('cta', 2, -4); ok(!g.cta); is(g.flow[-4], 0); g.build('escalator', 20, -2); ok(g.reach(-2)); g.build('escalator', 15, -3); ok(g.cta); });
test('digging down does not raise the star goals', () => { var g = fresh('sears'); is(g.goal().pop, Math.ceil(CT.RULES.stars[2].pop * 2424 / 100)); });

/* ---------- Easter eggs ---------- */
/* Watches a tower for some years. climb says at which month it reaches each star, as a player would. */
var watch = (seed, years, climb) => { var g = fresh('sears', { seed: seed, events: true }), seen = { heli: [], dog: [] }; g.build('shop', 0, 1); for (var i = 0; i < years * 48; i++) { g.s.cash = 1e6; (climb || []).forEach(c => { if (g.s.month >= c[0]) g.s.stars = Math.max(g.s.stars, c[1]); }); g.week(); g.news.splice(0).forEach(n => { if (n.egg) seen[n.egg].push(g.s.month + g.s.week / 4); }); } return seen; }, CLIMB = [[20, 2], [45, 3], [65, 4], [85, 5]];
test('helicopters about once a year', () => { var h = 0; for (var s = 1; s <= 20; s++) h += watch(s, 40, CLIMB).heli.length; h /= 800; ok(h > 0.75 && h < 1.2, 'heli a year ' + h); });
test('the hot dog comes twice in a normal game, however fast it is played', () => {
  for (var s = 1; s <= 20; s++) [[[20, 2], [30, 3], [38, 4], [46, 5]], CLIMB, [[60, 2], [110, 3], [150, 4], [200, 5]]].forEach(c => { var d = watch(s, c[3][0] / 12 + 3, c).dog; is(d.length, 2, 'seed ' + s + ' stars at ' + c.map(q => q[0]) + ' dogs at ' + d); ok(d[1] - d[0] >= 17.5, 'too close ' + d); });
});
test('no hot dog before three stars, and hardly ever after the second', () => { for (var s = 1; s <= 10; s++) { is(watch(s, 20).dog.length, 0); ok(watch(s, 50, CLIMB).dog.length <= 4); } });
test('surprises never trip over each other', () => { for (var s = 1; s <= 10; s++) { var w = watch(s, 60, CLIMB), all = w.heli.concat(w.dog).sort((a, b) => a - b); for (var i = 1; i < all.length; i++) ok(all[i] - all[i - 1] >= 1, all[i - 1] + ' and ' + all[i]); } });
test('a save from before the hot dog followed the stars keeps its luck', () => {
  var g = fresh('sears', { events: true }); g.s.month = 100; g.s.stars = 5; g.s.eggs = { rng: 5, heli: 500, dog: 401 }; var h = G.load(g.save()); ok(h); is(h.s.eggs.heli, 500); h.build('shop', 0, 1); var n = 0; for (var i = 0; i < 480; i++) { h.s.cash = 1e6; h.week(); h.news.splice(0).forEach(x => { if (x.egg === 'dog') n++; }); } ok(n <= 1, 'dogs after loading ' + n);
});
test('the hot dog boosts shops for a month and only rattles rooms', () => {
  var g = fresh('sears', { events: true }); g.s.cash = 1e7; g.build('shop', 0, 1); g.build('office', 6, 1); g.s.eggs.dog = 0; g.s.eggs.dogs = 0; var n = g.s.units.length; g.week(); is(g.news.filter(x => x.egg === 'dog').length, 1); ok(g.effect('shop') >= 1.25); is(g.s.units.length, n); ok(g.s.units.every(u => u.cond >= 28)); ok(G.load(g.save()), 'save still loads');
});
test('saves from before the update still load and play', () => {
  var g = fresh('tribune', { events: true }); g.build('office', 0, 1); months(g, 3); var s = JSON.parse(g.save()); delete s.eggs; var h = G.load(JSON.stringify(s)); ok(h); ok(h.s.eggs.heli > 0); months(h, 30); is(h.s.month, g.s.month + 30); s.eggs = { heli: 'x' }; ok(G.load(JSON.stringify(s)));
});
test('sound asks for media playback first, so an iPhone on silent still plays it', () => {
  var R = globalThis, was = {}, seen = [], put = (k, v) => { was[k] = Object.getOwnPropertyDescriptor(R, k); Object.defineProperty(R, k, { value: v, configurable: true, writable: true }); };
  put('AudioContext', class { constructor() { this.state = 'suspended'; seen.push('made ' + (R.navigator.audioSession || {}).type); } resume() { seen.push('resumed'); } }); put('setInterval', () => 1); put('clearInterval', () => 0);
  try {
    var play = nav => { put('navigator', nav); var m = new CT.Music(); m.build = function (c) { this.ctx = c; }; m.start(); return m; };
    play({ audioSession: { type: 'auto' } }); is(seen.join(), 'made playback,resumed'); seen.length = 0; play({}); is(seen.join(), 'made undefined,resumed', 'other browsers');
  } finally { for (var k in was) was[k] ? Object.defineProperty(R, k, was[k]) : delete R[k]; }
});
/* Tribune floor 6 runs from cell 2 to 17. An elevator at 9 leaves cells 2-8 and 11-17. The pointer sits one cell in from the left of an apartment or office. */
var lift = (t, c, a, b) => { var g = rich(t); ok(g.buildShaft('local', c, a, b).ok); return g; };
test('a unit clicked one cell off a wall slides flush', () => { is(lift('tribune', 9, 1, 12).snap('apartment', 4, 6), 2); });
test('a unit clicked one cell off an elevator slides flush', () => { is(lift('tribune', 9, 1, 12).snap('office', 13, 6), 11); });
test('a unit clicked one cell off another unit slides flush', () => { var g = lift('sears', 12, 1, 20); g.build('apartment', 0, 10); is(g.snap('office', 5, 10), 3); });
test('a unit with usable room on both sides stays where it was clicked', () => { is(lift('sears', 12, 1, 20).snap('apartment', 6, 10), 5); });
test('sliding never moves a unit more than two cells, or onto something', () => {
  for (var id in CT.TOWERS) { var g = lift(id, 12, 1, 20); g.build('office', 4, 8); ['hotdog', 'apartment', 'condo', 'restaurant', 'mall'].forEach(t => { var U = CT.UNITS[t]; for (var c = 0; c < g.T.width; c++) { var at = c - Math.floor((U.w - 1) / 2), to = g.snap(t, c, 8); if (!g.free(at, 8, U.w, U.h)) continue; ok(Math.abs(to - at) <= 2, t + ' moved too far'); ok(g.free(to, 8, U.w, U.h), t + ' landed on something'); } }); }
});
test('sliding keeps the way clear for an elevator that could be extended', () => {
  var g = lift('tribune', 9, 1, 10); is(g.snap('apartment', 6, 11), 6, 'left of the elevator'); is(g.snap('apartment', 13, 11), 11, 'right of the elevator'); is(g.snap('apartment', 9, 11), 8, 'a click in its path is obeyed');
});
test('a two-cell gap is left alone until the floor has an elevator', () => {
  var g = rich('tribune'); g.build('office', 0, 2); is(g.snap('office', 7, 2), 6); is(g.snap('office', 6, 2), 4, 'one cell is no use to an elevator'); g.buildShaft('local', 13, 1, 5); is(g.snap('office', 7, 2), 4);
});
test('dragging left packs units from where the drag began', () => { is(lift('tribune', 9, 1, 12).fill('apartment', 17, 6, 11, 6).map(q => q[1]).join(), '15,12'); is(lift('tribune', 9, 1, 12).fill('apartment', 11, 6, 17, 6).map(q => q[1]).join(), '11,14'); });
var strips = (g, f) => g.strips(f).map(s => [s.c, s.w, s.by].join(' ')).join(', ');
test('strips too narrow to use are found beside elevators', () => { is(strips(lift('tribune', 9, 7, 36), 33), '7 2 landing, 11 2 landing'); });
test('a strip takes after the room next to it', () => {
  [['apartment', 'homes'], ['hotel', 'hotel']].forEach(q => { var g = lift('tribune', 9, 7, 36); g.build(q[0], 5, 26); is(strips(g, 26), '8 1 ' + q[1]); });
  var g = lift('tribune', 9, 1, 12); g.build('restaurant', 2, 6); g.build('office', 12, 6); is(strips(g, 6), '8 1 shop, 11 1 office, 16 2 office'); g = lift('tribune', 9, 1, 12); g.build('gym', 2, 6); is(strips(g, 6), '7 2 landing');
});
test('open floors and gaps of three or more are not strips', () => { var g = rich('tribune'); is(strips(g, 33), ''); g = lift('tribune', 9, 1, 12); g.build('office', 2, 6); is(strips(g, 6), ''); });
test('a strip can still be built in, and earns nothing until it is', () => {
  var g = lift('tribune', 9, 7, 36), pop = g.pop, cells = g.cells, save = g.save(); g.strips(33); is(g.save(), save); is(g.pop, pop); is(g.cells, cells); ok(g.build('hotdog', 7, 33).ok); is(strips(g, 33), '11 2 landing');
});
out((n - bad) + '/' + n + ' passed'); if (bad) throw Error(bad + ' failed');
