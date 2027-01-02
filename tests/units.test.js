/* The ten newer units, what tenants expect as a tower earns stars, and what missing it costs. Run from the project folder: jsc tests/units.test.js */
load('js/data.js'); load('js/sim.js');
var out = print, bad = 0, n = 0;
function test(name, fn) { n++; try { fn(); out('ok   ' + name); } catch (e) { bad++; out('FAIL ' + name + '\n     ' + e.message); } }
function is(a, b, m) { if (a !== b) throw Error((m || '') + ' expected ' + b + ', got ' + a); }
function ok(v, m) { if (!v) throw Error(m || 'not true'); }
var G = CT.Game, U = CT.UNITS, NEW = { cleaner: 1, grocer: 1, boutique: 2, brewery: 2, dentist: 2, spa: 3, foodhall: 3, finedining: 4, ballroom: 4, club: 5 };
/* A Sears Tower with money, an elevator up the middle, and any units asked for: [type, column, floor]. */
function tower(stars, list, top) {
  var g = new G('sears', { seed: 7, events: false }); g.s.cash = 1e9; g.s.stars = 5; g.s.month = 5; ok(g.buildShaft('local', 14, 1, top || 28).ok, 'shaft');
  (list || []).forEach(x => { var r = g.build(x[0], x[1], x[2]); ok(r.ok, x + ': ' + r.why); }); g.s.units.forEach(u => { u.occ = true; }); g.s.stars = stars; g.refresh(); return g;
}
var unit = (g, type) => g.s.units.find(u => u.type === type), per = type => Math.floor(14 / U[type].w), line = (type, f, count) => Array.from({ length: count }, (_, i) => [type, (i % per(type)) * U[type].w, f + Math.floor(i / per(type))]), reason = (g, u, words) => (g.mood(u).why.find(w => w[0] === words) || [0, 0])[1];

test('ten new units, spread over every star level', () => {
  for (var k in NEW) { ok(U[k], k + ' is missing'); is(U[k].star, NEW[k], k); ok(U[k].tip && U[k].name, k); ok(U[k].cost > 0 && U[k].cost < CT.TOP_PRICE, k + ' price'); }
  [1, 2, 3, 4, 5].forEach(s => ok(Object.values(NEW).includes(s), 'nothing new at ' + s));
});
test('a dry cleaner lives on the people upstairs, not on passers-by', () => {
  var street = tower(1, [['cleaner', 0, 1]]); is(street.earns(unit(street, 'cleaner')), 0);
  var busy = tower(1, [['cleaner', 0, 10]].concat(line('office', 11, 24))); ok(busy.earns(unit(busy, 'cleaner')) > U.cleaner.take * 0.7, busy.earns(unit(busy, 'cleaner')));
});
test('a grocer needs residents; office workers do not count', () => {
  var a = tower(1, [['grocer', 0, 10]].concat(line('office', 11, 24))), b = tower(1, [['grocer', 0, 10]].concat(line('apartment', 11, 32))); is(a.earns(unit(a, 'grocer')), 0); ok(b.earns(unit(b, 'grocer')) > U.grocer.take * 0.6);
});
test('two of the same service on the same floors split their customers', () => {
  var homes = line('apartment', 11, 12), one = tower(1, [['grocer', 0, 10]].concat(homes)), two = tower(1, [['grocer', 0, 10], ['grocer', 5, 10]].concat(homes)), a = one.earns(unit(one, 'grocer')), b = two.earns(unit(two, 'grocer')); ok(Math.abs(b * 2 - a) <= 2, a + ' and ' + b);
});
test('snow empties the shops but not the services inside the tower', () => {
  var g = tower(3, [['shop', 0, 1], ['cleaner', 0, 10]].concat(line('office', 11, 24))), s = unit(g, 'shop'), c = unit(g, 'cleaner'), a = g.earns(s), b = g.earns(c); g.s.effects.push({ id: 'blizzard', left: 1 }); ok(g.earns(s) < a * 0.7); is(g.earns(c), b);
});
test('a boutique does better among different shops and worse beside another boutique', () => {
  var t = list => { var g = tower(5, [['boutique', 0, 1]].concat(list)); return g.traffic(unit(g, 'boutique')); }, alone = t([]); ok(t([['shop', 4, 1], ['restaurant', 8, 1]]) > alone * 1.1); ok(t([['boutique', 4, 1]]) < alone * 0.8);
});
test('a brewery earns more below the street, and it is loud', () => {
  var up = tower(5, [['brewery', 0, 1]]), down = tower(5, [['brewery', 0, -1]]), a = unit(up, 'brewery'), b = unit(down, 'brewery'); up.traffic = down.traffic = () => 1e4; ok(down.earns(b) > up.earns(a) * 1.2); ok(U.brewery.noise >= 4 && U.brewery.h === 2);
});
test('dentists and spas lose business next to noise', () => {
  ['dentist', 'spa'].forEach(k => { var people = line('apartment', 12, 32).concat(line('hotel', 20, 24)), quiet = tower(5, [[k, 0, 10]].concat(people)), loud = tower(5, [[k, 0, 10], ['blues', U[k].w, 10]].concat(people)); ok(quiet.earns(unit(quiet, k)) > 0, k); ok(loud.earns(unit(loud, k)) < quiet.earns(unit(quiet, k)) * 0.6, k); });
});
test('a food hall is for office workers', () => {
  var a = tower(3, [['foodhall', 0, 10]].concat(line('office', 11, 40))), b = tower(3, [['foodhall', 0, 10]].concat(line('apartment', 11, 40))); ok(a.earns(unit(a, 'foodhall')) > U.foodhall.take * 0.7); is(b.earns(unit(b, 'foodhall')), 0);
});
test('fine dining goes high up, one per tower, and wants quiet and quick elevators', () => {
  var g = tower(5); ok(!g.build('finedining', 0, 20).ok); var top = f => { var t = new G('sears', { seed: 7, events: false }); t.s.cash = 1e9; t.s.stars = 5; t.buildShaft('express', 14, 1, f); ok(t.build('skylobby', 16, f).ok); var r = t.build('finedining', 5, f); ok(r.ok, r.why); ok(!t.canPlace('finedining', 5, f - 1).ok, 'a second one'); t.week(); return t; };
  var a = top(66), b = top(88), u = unit(b, 'finedining'), was = b.earns(u); ok(was > a.earns(unit(a, 'finedining')) * 1.2); var wait = b.waitAt; b.waitAt = () => 90; ok(b.earns(u) < was * 0.7); b.waitAt = wait; b.noiseAt = () => 4; ok(b.earns(u) < was * 0.6);
});
test('a ballroom fills hotel rooms nearby and crowds the elevators', () => {
  var rooms = line('hotel', 12, 24), a = tower(4, rooms), b = tower(4, [['ballroom', 0, 9]].concat(rooms)); ok(b.earns(unit(b, 'hotel')) > a.earns(unit(a, 'hotel')) * 1.1); var e = b.s.shafts[0]; ok(b.load.get(e.id) > a.load.get(e.id) + 40); ok(b.pop < a.pop + 20, 'guests are not residents');
});
test('a private club is for a tower full of companies, one per tower, and they like it', () => {
  var list = line('office', 2, 60), g = tower(5, list); g.s.units.forEach(u => 0); var before = g.mood(unit(g, 'office')).target; var tall = new G('sears', { seed: 7, events: false }); ok(U.club.limit === 1 && U.club.top >= 0.4);
  var h = tower(5, list), real = U.club.top; U.club.top = 0; try { ok(h.build('club', 0, 25).ok); } finally { U.club.top = real; } var c = unit(h, 'club'); c.occ = true; h.refresh(); ok(h.earns(c) > U.club.take * 0.5); ok(h.mood(unit(h, 'office')).target > before);
});

/* ---------- what tenants expect ---------- */
test('a one-star tower is not expected to have much', () => { var g = tower(1, [['apartment', 0, 10], ['office', 3, 10]]); is(g.mood(unit(g, 'apartment')).why.filter(w => /^No /.test(w[0])).length, 0); is(g.mood(unit(g, 'office')).why.filter(w => /^No /.test(w[0])).length, 0); });
test('expectations grow with every star', () => {
  var miss = s => { var g = tower(s, [['apartment', 0, 10], ['office', 3, 10], ['hotel', 7, 10]]); return g.s.units.reduce((a, u) => a + g.mood(u).why.filter(w => /^No/.test(w[0]) && w[1] < 0).length, 0); }, m = [1, 2, 3, 4].map(miss); ok(m[0] < m[1] && m[1] < m[2] && m[2] < m[3], m.join());
});
test('a service nearby turns a complaint into a compliment', () => {
  var a = tower(2, [['apartment', 0, 10]]), b = tower(2, [['apartment', 0, 10], ['grocer', 0, 14]]), far = tower(2, [['apartment', 0, 3], ['grocer', 0, 25]]); ok(reason(a, unit(a, 'apartment'), 'No grocer nearby') < 0); ok(reason(b, unit(b, 'apartment'), 'Grocer nearby') > 0); ok(reason(far, unit(far, 'apartment'), 'No grocer nearby') < 0);
});
test('a service nobody can reach helps nobody', () => { var g = tower(2, [['apartment', 0, 10], ['grocer', 0, 14]], 12); ok(reason(g, unit(g, 'apartment'), 'No grocer nearby') < 0); });
test('the old pattern of homes, offices and rooms alone cannot please a four-star tower', () => {
  var plain = line('apartment', 5, 24).concat(line('office', 11, 24), line('hotel', 19, 16)), rich = plain.concat([['grocer', 16, 8], ['cleaner', 16, 11], ['dentist', 19, 11], ['foodhall', 16, 14], ['spa', 16, 17]]), avg = g => { var e = g.s.shafts[0]; e.cars = 8; g.regrid(); g.waitAt = () => 30; for (var i = 0; i < 80; i++) { g.s.units.forEach(u => { u.cond = 100; }); g.week(); } return g.avgMood; };
  var a = avg(tower(4, plain)), b = avg(tower(4, rich)); ok(a < CT.RULES.stars[5].mood, 'plain ' + a); ok(b > CT.RULES.stars[5].mood, 'varied ' + b);
});
test('the game can say what is missing and how many tenants miss it', () => {
  var g = tower(3, line('apartment', 5, 8).concat(line('office', 8, 4))), list = g.missing(); is(list[0].units, 12); ok(list.some(m => m.name === 'Dry cleaner')); ok(list.some(m => m.name === 'Grocer' && m.units === 8)); g.s.stars = 1; is(g.missing().length, 0);
});
test('empty units count as missing something too, so a new floor nobody wants explains itself', () => { var g = tower(3, line('office', 20, 6)); g.s.units.forEach(u => { u.occ = false; }); g.refresh(); is((g.missing().find(m => m.what === 'food') || {}).units, 6); });
test('one service looks after a good stretch of floors, and its tip says how many', () => {
  var reach = { grocer: 15, cleaner: 18, dentist: 23, spa: 23 }; for (var k in reach) { is(U[k].range, reach[k], k); ok(U[k].tip.includes('within ' + reach[k] + ' floors'), k + ' tip'); }
  var g = tower(3, [['apartment', 0, 25], ['grocer', 0, 10], ['cleaner', 5, 10]]); is(reason(g, unit(g, 'apartment'), 'No grocer nearby'), 0); is(reason(g, unit(g, 'apartment'), 'No dry cleaner nearby'), 0);
});
test('a need is only brought up once a quarter of the tenants share it', () => {
  var few = tower(2, line('apartment', 5, 8).concat(line('office', 8, 40), [['hotdog', 0, 1], ['hotdog', 16, 15]])); few.s.units.forEach(u => { u.occ = true; }); few.refresh(); ok(few.missing().some(m => m.what === 'grocer'), 'still counted'); ok(!few.wanted().some(m => m.what === 'grocer'), 'too few to mention');
  var many = tower(2, line('apartment', 5, 40).concat(line('office', 16, 8))); ok(many.wanted().some(m => m.what === 'grocer'), 'worth mentioning');
  var tiny = tower(2, line('apartment', 5, 3)); is(tiny.wanted().length, 0, 'a handful of units');
});
test('the game knows which floors a service would help', () => {
  var g = tower(3, [['apartment', 0, 5], ['apartment', 0, 22], ['grocer', 4, 3], ['office', 4, 22]]), m = g.lacking('grocer'); is(Object.keys(m).join(), '22'); is(m[22], 1);
  is(Object.keys(g.lacking('office')).length, 0); is(Object.keys(g.lacking('gym')).length, 0); is(g.lacking('hotdog')[22], 1, 'any food will do'); is(g.lacking('foodhall')[22], 1); ok(!g.lacking('hotdog')[5], 'residents do not ask for food');
});
test('floors that will want a service at the next star show too, more faintly', () => { var g = tower(2, [['apartment', 0, 9]]); is(g.lacking('cleaner')[9], 0.5); is(g.lacking('grocer')[9], 1); is(g.lacking('dentist')[9], undefined); });
test('the game says ahead of time what the next star will bring', () => {
  var names = (s, list) => tower(s, list).coming().map(c => c.name + ' ' + c.units).join(), both = [['apartment', 0, 9], ['office', 3, 9]]; is(names(1, both), 'Grocer 1,Food 1'); is(names(2, both), 'Dry cleaner 2'); is(names(3, both), 'Dentist 2', 'nobody here wants a spa'); is(names(4, both), ''); is(names(5, both), '');
  is(names(2, both.concat([['cleaner', 7, 9]])), 'Dry cleaner 0', 'already looked after');
});
test('it gives one warning on the way to a star, and none if you are ready', () => {
  var warned = list => { var g = tower(2, line('office', 5, 60).concat(line('apartment', 25, 8), list)), n = 0; g.s.stars = 2; for (var i = 0; i < 40; i++) { g.s.cash = 1e6; g.s.stars = 2; g.s.units.forEach(u => { u.occ = true; u.sat = 40; }); g.week(); g.news.splice(0).forEach(x => { if (x.title === 'Plan ahead') { n++; ok(/3 stars/.test(x.text) && /dry cleaner/.test(x.text), x.text); } }); } return n; };
  CT.RULES.stars[3].mood = 99; try { is(warned([]), 1); is(warned([['cleaner', 16, 15]]), 0); } finally { CT.RULES.stars[3].mood = 54; }
});
test('a new star says what tenants now expect', () => { var g = tower(1, line('apartment', 5, 24).concat(line('office', 11, 24), [['shop', 0, 1]])); g.s.units.forEach(u => { u.sat = 90; }); g.goal = () => ({ stars: 2, pop: 0, mood: 0 }); for (var i = 0; i < 4; i++) g.week(); var x = g.news.find(q => q.tone === 'star'); ok(x, 'no star'); ok(/grocer/i.test(x.text), x.text); });
test('saves with the new units load, and a save from before them plays on', () => {
  var g = tower(5, [['cleaner', 0, 10], ['brewery', 0, -1], ['ballroom', 16, 10]]), h = G.load(g.save()); ok(h); is(h.save(), g.save()); for (var i = 0; i < 40; i++) h.week(); is(h.s.units.length, 3);
});
test('the month’s sums still agree with the forecast', () => { var g = tower(4, [['cleaner', 0, 10], ['grocer', 3, 10], ['ballroom', 16, 10]].concat(line('hotel', 12, 12), line('apartment', 15, 12))); for (var i = 0; i < 12; i++) g.week(); var c = g.s.cash; for (i = 0; i < 4; i++) g.week(); is(g.s.cash - c, g.s.ledger.net); });
/* ---------- kind to new towers ---------- */
function small(star, floors) { var g = new G('tribune', { seed: 3 }); g.s.events = false; g.s.cash = 1e8; g.s.stars = star; g.buildShaft('local', 9, 1, floors + 1); g.s.shafts[0].cars = 6; g.build('hotdog', 0, 1); g.build('shop', 3, 1); for (var f = 3; f <= floors; f++) { var s = g.T.span(f); g.buildMany(g.fill(f % 4 ? 'office' : 'apartment', s[0], f, s[1] - 1, f)); } g.s.units.forEach(u => { u.occ = true; u.sat = 60; }); g.refresh(); return g; }
test('the services tenants ask for pay their way from the start', () => {
  for (var [k, star, floors] of [['grocer', 1, 6], ['cleaner', 1, 6], ['dentist', 2, 10], ['spa', 3, 16]]) { var g = small(star, floors), was = g.forecast().net; ok(g.build(k, 12, 2).ok, k); g.s.units.forEach(u => { u.occ = true; }); g.refresh(); var adds = g.forecast().net - was; ok(adds > U[k].cost / 60, k + ' adds only ' + adds + ' a month'); }
});
test('missing services never drive a tenant out by themselves', () => {
  var least = CT.RULES.least, wants = CT.RULES.wants, g = small(4, 16), u = g.s.units.find(x => x.type === 'office' && x.f === 15), at = (cond, on) => { u.cond = cond; CT.RULES.wants = on ? wants : { homes: [], office: [], hotel: [] }; var t = g.mood(u).target; CT.RULES.wants = wants; return t; };
  ok(at(100, true) < at(100, false) - 5, 'they still mind'); ok(least > 38, 'content enough to move in'); for (var c of [100, 60, 40, 20, 0]) ok(at(c, true) >= Math.min(at(c, false), least), 'condition ' + c + ': ' + at(c, true) + ' against ' + at(c, false));
});
out(n - bad + ' of ' + n + ' passed');
