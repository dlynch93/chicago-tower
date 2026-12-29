/* Run from the project folder: jsc tests/sim.test.js   (or: node tests/sim.test.js) */
if (typeof require !== 'undefined') { require('../js/data.js'); require('../js/sim.js'); }
else { load('js/data.js'); load('js/sim.js'); }
var out = typeof print !== 'undefined' ? print : console.log, bad = 0, n = 0;
function test(name, fn) { n++; try { fn(); out('ok   ' + name); } catch (e) { bad++; out('FAIL ' + name + '\n     ' + e.message); } }
function is(a, b, m) { if (a !== b) throw Error((m || '') + ' expected ' + b + ', got ' + a); }
function ok(v, m) { if (!v) throw Error(m || 'not true'); }
var G = CT.Game, fresh = (t, o) => { var g = new G(t || 'tribune', Object.assign({ seed: 7, events: false }, o)); return g; };
var months = (g, k) => { for (var i = 0; i < k * 4; i++) g.week(); };

test('towers start empty with their own outline', () => {
  for (var id in CT.TOWERS) { var g = fresh(id); is(g.s.units.length + g.s.shafts.length, 0); }
  var s = fresh('sears'); ok(s.inside(0, 49)); ok(!s.inside(25, 50)); ok(!s.inside(4, 70)); ok(s.inside(19, 110)); ok(!s.inside(20, 110)); ok(!s.inside(10, 111)); ok(!s.inside(10, 0));
});
test('units cannot overlap or leave the outline', () => {
  var g = fresh(); ok(g.build('office', 2, 6).ok); ok(!g.build('office', 5, 6).ok); ok(!g.build('office', 16, 6).ok); ok(g.build('office', 6, 6).ok);
});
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
out((n - bad) + '/' + n + ' passed'); if (bad) throw Error(bad + ' failed');
