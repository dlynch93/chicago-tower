/* Bots that play whole games, to check that each tower is winnable and losable. jsc tests/balance.js */
if (typeof require !== 'undefined') { require('../js/data.js'); require('../js/sim.js'); } else { load('js/data.js'); load('js/sim.js'); }
var out = typeof print !== 'undefined' ? print : console.log, U = CT.UNITS;
var core = g => { var p = g.T.span(g.T.floors), w = g.T.floors > 40 ? 10 : 2, m = Math.floor((p[0] + p[1]) / 2) - w / 2; return [m, m + w]; };
function place(g, type, lo, hi) { // first free slot scanning floors, leaving the elevator core clear
  var r = core(g), w = U[type].w;
  for (var f = lo; f <= hi; f++) if (g.reach(f)) { var s = g.T.span(f); for (var c = s[0]; c + w <= s[1]; c++) if ((c + w <= r[0] || c >= r[1]) && g.canPlace(type, c, f).ok) return g.build(type, c, f).ok; }
  return false;
}
function smart(g, k) { // a careful but unremarkable player
  var s = g.s, T = g.T, reserve = (T.overhead + s.pay) * 3, r = core(g), Z = 25;
  if (!k.zone) { k.zone = 0; if (!s.shafts.length) g.buildShaft('local', r[0], 1, 12); }
  var worn = s.units.filter(u => u.cond < 55).map(u => u.id); if (worn.length && s.cash > reserve) g.renovate(worn);
  for (var n = 0; n < 16; n++) {
    if (s.cash < reserve) break;
    var tall = 1; s.shafts.forEach(e => { if (e.kind === 'local') tall = Math.max(tall, e.f1); });
    var busy = s.shafts.find(e => g.shaftWait.get(e.id) > 36 && e.cars < 8); if (busy) { if (!g.addCar(busy.id).ok) break; continue; }
    var jam = s.shafts.find(e => e.cars >= 8 && g.shaftWait.get(e.id) > 42);
    if (jam && !k['j' + jam.id]) { k['j' + jam.id] = 1; for (var c = r[1] - 2; c >= r[0]; c--) if (g.buildShaft(jam.kind, c, jam.f0, jam.f1).ok) break; continue; }
    var crew = 0; for (var f = 5; f <= tall; f += 25) if (!g.near.crew[f] && s.units.length > 10 && place(g, 'maintenance', f, Math.min(tall, f + 12))) crew = 1; if (crew) continue;
    var count = t => s.units.filter(u => u.type === t).length;
    if (count('hotdog') < 2 && place(g, 'hotdog', 1, 3)) continue;
    if (count('shop') < s.stars * 2 && s.units.length > 25 * count('shop') && place(g, 'shop', 1, tall)) continue;
    if (s.stars >= 2 && count('restaurant') < s.stars - 1 && place(g, 'restaurant', 1, tall)) continue;
    if (k.dig && dig(g, k, reserve)) continue;
    var am = 0; if (s.stars >= 3) for (var f = 8; f <= tall; f += 22) for (var t of ['gym', 'pool']) if (!am && !g.near[t][f] && s.cash > reserve * 1.5 && place(g, t, f, Math.min(tall, f + 11))) am = 1; if (am) continue;
    if (s.stars >= 4 && !count('observatory') && s.cash > 1.3e6 && place(g, 'observatory', 1, T.floors)) continue;
    if (s.units.filter(u => !u.occ).length > 10) break;
    var type = s.stars >= 3 && g.demand.office > 0.2 && s.cash > 4e5 ? 'corporate' : g.demand.office >= g.demand.homes && g.demand.office > 0.12 ? 'office' : g.demand.homes > 0.12 ? 'apartment' : s.stars >= 2 && count('hotel') < s.stars * 10 && g.demand.hotel > 0.1 ? 'hotel' : null;
    if (type && place(g, type, 2, tall)) continue; if (type === 'corporate' && place(g, 'office', 2, tall)) continue; if (!type) break;
    var e = s.shafts.filter(e => e.kind === 'local').sort((a, b) => b.f1 - a.f1)[0]; // out of room: go higher
    if (e.f1 >= T.floors) break;
    if (e.f1 - e.f0 < Z && g.extendShaft(e.id, 1, 5).ok) continue;
    var base = e.f1, x = s.shafts.find(q => q.kind === 'express');
    if (s.cash < reserve + 90000 + g.shaftCost('express', base, 2) + g.shaftCost('local', 8, 2)) break;
    if (!x) g.buildShaft('express', r[0] + 4, 1, base); else s.shafts.filter(q => q.kind === 'express').forEach(q => g.extendShaft(q.id, 1, base - q.f1));
    for (var c = 0, sp = T.span(base); c + 5 <= sp[1]; c++) { if (c + 5 > r[0] && c < r[1]) continue; for (var i = 0; i < 5; i++) { var q = g.byId.get(g.at(c + i, base)); if (q && !q.kind) g.demolish('unit', q.id); } if (g.build('skylobby', c, base).ok) break; }
    if (!g.buildShaft('local', e.c === r[0] ? r[0] + 2 : r[0], base, Math.min(T.floors, base + 7)).ok) { k.stuck = 'local ' + base; break; }
  }
  if (s.stars === 5 && s.cash > reserve * 4) g.payLoan(s.cash - reserve * 3);
}
function dig(g, k, reserve) { // spends spare cash below the street and on malls
  var s = g.s, has = t => s.units.filter(u => u.type === t).length, spare = t => s.cash > U[t].cost + reserve, B = g.lo;
  if (s.units.length < 20) return false;
  if (has('escalator') < 1 && spare('escalator') && place(g, 'escalator', 0, 0)) return true;
  if (s.stars >= 2 && !has('pedway') && spare('pedway') && place(g, 'pedway', 0, 0)) return true;
  if (s.stars >= 2 && has('pedway') && has('shop') + has('restaurant') < s.stars * 4 && place(g, has('shop') > has('restaurant') * 2 ? 'restaurant' : 'shop', 0, 0)) return true;
  if (s.stars >= 3 && !has('cta')) return spare('cta') && g.build('cta', g.T.span(1)[0], -2).ok;
  if (s.stars >= 3 && has('cta') && has('mall') < s.stars - 2 && spare('mall') && place(g, 'mall', -1, 12)) return true;
  return false;
}
function idle() {}
function reckless(g, k) { // spends everything, ignores elevators and noise
  var t = ['apartment', 'office', 'shop', 'hotdog', 'restaurant', 'hotel', 'blues']; for (var i = 0; i < 20 && g.s.cash > 0; i++) { var ty = t[Math.floor(g.rand() * t.length)], f = 1 + Math.floor(g.rand() * Math.min(40, g.T.floors)); g.build(ty, Math.floor(g.rand() * 28), f); } if (!k.a) { k.a = 1; } if (g.s.month === 6) g.buildShaft('local', 10, 1, 20); }
function run(t, bot, seed, opt) {
  var g = new CT.Game(t, Object.assign({ seed: seed }, opt)), k = { dig: !!(opt && opt.dig) }, at = {}, low = 1e9;
  for (var m = 0; m < 600 && !g.s.over && !g.s.landmark; m++) { bot(g, k); for (var w = 0; w < 4; w++) g.week(); at[g.s.stars] = at[g.s.stars] || m; low = Math.min(low, g.s.cash); }
  return (g.s.over ? 'SOLD' : g.s.landmark ? 'LANDMARK' : 'open') + ' m' + m + ' stars@' + JSON.stringify(at) + ' pop ' + g.pop + '/' + g.cells + ' mood ' + g.avgMood.toFixed(0) + ' net ' + (g.s.ledger ? g.s.ledger.operating : 0) + ' cash ' + g.s.cash + ' low ' + low + (k.stuck ? ' stuck ' + k.stuck : '') + (k.dig ? ' built ' + ['escalator', 'pedway', 'cta', 'mall'].map(t => t + ' ' + g.s.units.filter(u => u.type === t).length).join(', ') : '');
}
Object.keys(CT.TOWERS).forEach(t => { for (var s = 1; s <= 3; s++) out(t + ' smart ' + run(t, smart, s)); for (var s = 1; s <= 3; s++) out(t + ' digger ' + run(t, smart, s, { dig: true })); out(t + ' bankrupt ' + run(t, smart, 5, { bankrupt: true })); out(t + ' idle ' + run(t, idle, 1)); out(t + ' reckless ' + run(t, reckless, 1)); out(t + ' reckless ' + run(t, reckless, 2)); });

/* What one more unit adds, measured on two copies of the same tower: one with it, one without. */
[[3, 12], [4, 26]].forEach(size => {
  var g = new CT.Game('sears', { seed: 3, events: false }); g.s.cash = 1e12; g.s.stars = size[0]; g.refresh(); [12, 14].forEach(c => { g.buildShaft('local', c, 1, 30); for (var i = 0; i < 6; i++) g.addCar(g.s.shafts[g.s.shafts.length - 1].id); });
  g.build('escalator', 25, 0); g.build('escalator', 22, 1); g.buildMany(g.fill('office', 0, 6, 11, size[1])); g.buildMany(g.fill('apartment', 16, 6, 27, size[1])); g.build('gym', 0, 5); g.build('shop', 20, 5); g.build('restaurant', 0, 1);
  var fresh = x => x.s.units.forEach(u => { u.cond = 100; }); for (var i = 0; i < 80; i++) { fresh(g); g.week(); } var save = g.save();
  var net = list => { var x = CT.Game.load(save), t = 0; (list || []).forEach(q => { var r = x.build(q[0], q[1], q[2]); if (!r.ok) throw Error(q[0] + ': ' + r.why); }); for (var i = 0; i < 144; i++) { fresh(x); x.week(); if (i >= 48 && x.s.week === 0) t += x.s.ledger.operating; } return t / 24; }, base = net();
  out('\nadded to a ' + size[0] + '-star tower with ' + g.pop + ' people'); [['shop', 6, 1], ['shop', 6, 0], ['restaurant', 6, 2], ['blues', 0, 0], ['mall', 0, 2], ['mall', 0, -1], ['pedway', 0, 0], ['cta', 0, -2], ['escalator', 16, 2]].forEach(q => { var gain = net([q]) - base; out('  ' + q[0] + ' on ' + CT.floorName(q[2]) + ': $' + U[q[0]].cost + ', adds $' + Math.round(gain) + ' a month, ' + (gain > 0 ? 'back in ' + (U[q[0]].cost / gain).toFixed(0) + ' months' : 'not worth it alone')); });
  // a connection earns its keep through the shops around it
  var under = [['shop', 0, 0], ['shop', 4, 0], ['restaurant', 8, 0], ['shop', 14, 0]], more = [['office', 6, 1], ['office', 6, 2], ['office', 6, 3], ['office', 6, 4], ['office', 0, 3], ['office', 0, 4]], pay = (t, list, b) => { var d = net(b.concat(list)) - net(b), c = list.reduce((a, q) => a + U[q[0]].cost, 0); out('  ' + t + ': $' + c + ', adds $' + Math.round(d) + ' a month' + (d > 0 ? ', back in ' + (c / d).toFixed(0) + ' months' : '')); };
  pay('four basement shops', under, []); pay('pedway beside them', [['pedway', 18, 0]], under); pay('cta beside them', [['cta', 0, -2]], under); pay('six more offices', more, []); pay('cta and six more offices', more.concat([['cta', 0, -2]]), []);
});
