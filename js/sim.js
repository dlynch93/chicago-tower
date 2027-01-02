/* The rules of the game. No drawing and no DOM, so it can be tested on its own. */
(function (root) {
  'use strict';
  const CT = root.CT, { TOWERS, UNITS, SHAFTS, RULES: R, EVENTS, EGGS, floorName } = CT;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const SEASON = { hotel: [0.5, 0.5, 0.7, 0.85, 1, 1.15, 1.2, 1.2, 1, 0.95, 0.7, 0.75], deck: [0.45, 0.5, 0.75, 0.9, 1, 1.2, 1.3, 1.3, 1, 0.9, 0.6, 0.7], ballroom: [0.6, 0.7, 0.8, 0.9, 1.1, 1.3, 1.1, 1.1, 1.2, 1.1, 0.9, 1.2] }; // weddings in June, parties in December
  const TENANT = { homes: 1, office: 1 }, NEVER = 1e9; // NEVER: a week no game reaches, and one a save can hold
  // Foot traffic: people on the sidewalk, and the share that walks on between floor f and f + 1 by stairs or by escalator.
  const SIDEWALK = 60, BY_STAIRS = { '-1': 0.5, 0: 0.5, 1: 2 / 3, 2: 0.55 }, BY_ESCALATOR = 0.85;
  const tall = u => UNITS[u.type].h || 1;
  const no = why => ({ ok: false, why });
  const annuity = (loan, rate, n) => Math.round(loan * (rate / 12) / (1 - Math.pow(1 + rate / 12, -n)));

  class Game {
    constructor(towerId, opt = {}) {
      this.news = []; this.undoStack = null;
      if (opt.state) this.s = opt.state;
      else {
        const T = TOWERS[towerId], b = !!opt.bankrupt;
        const loan = Math.round(T.loan * (b ? 0.45 : 1)), rate = b ? R.badRate : R.rate;
        this.s = {
          v: 1, tower: towerId, units: [], shafts: [], nextId: 1, rng: (opt.seed || Math.floor(Math.random() * 1e9)) >>> 0,
          month: 2, week: 0, start: 2, cash: Math.round(T.cash * (b ? 0.35 : 1)), loan, rate, pay: annuity(loan, rate, R.loanMonths),
          stars: 1, bankrupt: b, wasBankrupt: b, landmark: false, over: null, events: opt.events !== false, effects: [],
          distress: { stage: 'ok', neg: 0, left: 0 }, cur: { condo: 0, extra: 0, bills: 0, build: 0 }, ledger: null, history: [],
          totals: { condo: 0, earned: 0, peakPop: 0 },
        };
      }
      this.T = TOWERS[this.s.tower]; this.lo = 1 - this.T.below; // lowest level
      if (!this.s.eggs) this.hideEggs();
      const E = this.s.eggs; if (E.dogs === undefined) { E.dogs = EGGS.dogStars.filter(n => this.s.stars >= n).length; E.dog = E.dogs < EGGS.dogStars.length ? NEVER : this.later(EGGS.lateDog); }
      this.cells = 0; // floors above the street only, so digging down never raises the star goals
      for (let f = 1; f <= this.T.floors; f++) { const [a, z] = this.T.span(f); this.cells += z - a; }
      this.regrid();
      if (opt.bankrupt && !opt.state) this.runDown();
      this.refresh();
    }

    rand() { return this.roll(this.s); }
    roll(o) { // mulberry32, kept in the save so a reload cannot reroll luck
      let t = (o.rng = (o.rng + 0x6D2B79F5) >>> 0);
      t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    say(tone, text, title) { this.news.push({ tone, text, title, month: this.s.month }); }

    /* ---------- layout ---------- */
    inside(c, f) { if (f < this.lo || f > this.T.floors) return false; const [a, z] = this.T.span(f); return c >= a && c < z; }
    key(c, f) { return f * 64 + c; }
    at(c, f) { return this.grid.get(this.key(c, f)) || 0; }
    regrid() {
      this.grid = new Map(); this.byId = new Map();
      for (const u of this.s.units) this.regridOne(u);
      for (const e of this.s.shafts) { this.byId.set(e.id, e); for (let f = e.f0; f <= e.f1; f++) for (let i = 0; i < 2; i++) this.grid.set(this.key(e.c + i, f), e.id); }
    }
    free(c, f, w, h = 1) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!this.inside(c + i, f + j) || this.at(c + i, f + j)) return false; return true; }
    canPlace(type, c, f) {
      const U = UNITS[type];
      if (U.star > this.s.stars) return no(`Unlocks at ${U.star} stars`);
      if (U.top && f < Math.ceil(this.T.floors * U.top)) return no(`Floor ${Math.ceil(this.T.floors * U.top)} or higher only`);
      if (f < 1 && !U.below) return no('This can’t go below the street');
      if (U.only !== undefined && f !== U.only) return no(`Level ${floorName(U.only)} only`);
      if (U.max !== undefined && f > U.max) return no(`Level ${floorName(U.max)} or deeper only`);
      if (U.limit && this.s.units.filter(u => u.type === type).length >= U.limit) return no('One per tower');
      if (type === 'escalator' && this.s.units.some(u => u.type === type && u.f === f)) return no(`An escalator already links floors ${floorName(f)} and ${floorName(f + 1)}`);
      if (!this.free(c, f, U.w, U.h)) return no(U.h > 1 ? `Needs ${U.h} clear floors here` : 'Not enough room here');
      return { ok: true };
    }
    purse(cost) {
      if (this.s.over) return no('The tower has been sold');
      if (this.s.cash < 0) return no('No building while cash is below zero');
      if (cost > this.s.cash) return no('Not enough cash');
      return { ok: true };
    }
    /* Nudges a click so the unit fits near the pointer, then slides it flush if it would leave a strip too narrow to use. */
    snap(type, c, f) {
      const { w, h } = UNITS[type], start = c - Math.floor((w - 1) / 2);
      for (let d = 0; d < w; d++) for (const s of d ? [-d, d] : [0]) if (this.free(start + s, f, w, h)) return this.slide(start + s, f, w, h);
      return start;
    }
    slide(c, f, w, h = 1) {
      const rows = Array.from({ length: h }, (_, j) => { const y = f + j, lanes = this.lanes(y), lift = lanes.length || this.s.shafts.some(e => e.f0 <= y && e.f1 >= y); return { y, lift, lanes: lanes.filter(k => k + 1 < c || k >= c + w) }; });
      const clear = (k, r) => this.free(k, r.y, 1) && !r.lanes.some(l => k === l || k === l + 1);
      let best = c, low = Infinity;
      for (const s of [c, c - 1, c + 1, c - 2, c + 2]) {
        if (!rows.every(r => Array.from({ length: w }, (_, i) => s + i).every(k => clear(k, r)))) continue;
        let waste = 0, flush = false;
        for (const r of rows) for (const [from, step] of [[s - 1, -1], [s + w, 1]]) { let n = 0; while (n < 3 && clear(from + n * step, r)) n++; if (n === 1 || (n === 2 && r.lift)) waste++; if (!n) flush = true; } // two cells may be meant for an elevator, until the floor has one
        const score = waste * 10 + Math.abs(s - c) * 2 + (flush ? 0 : 1); if (score < low) { low = score; best = s; }
      }
      return best;
    }
    /* Shut-in gaps of one or two cells. They stay empty and buildable; the view furnishes them to match the room next door. */
    strips(f) {
      const [a, z] = this.T.span(f), out = [], kind = c => { const x = c >= a && c < z && this.byId.get(this.at(c, f)); return !x ? null : x.kind ? 'landing' : { homes: 'homes', office: 'office', hotel: 'hotel', shop: 'shop' }[UNITS[x.type].kind] || 'landing'; };
      for (let c = a; c < z;) {
        if (this.at(c, f)) { c++; continue; }
        let e = c; while (e < z && !this.at(e, f)) e++;
        const by = [kind(c - 1), kind(e)].filter(Boolean); if (e - c < 3 && by.length) out.push({ c, w: e - c, by: by.find(k => k !== 'landing') || 'landing' });
        c = e;
      }
      return out;
    }
    /* Columns where an elevator that stops short of this floor could still be extended to it. */
    lanes(f) {
      return this.s.shafts.filter(e => {
        if ((f >= e.f0 && f <= e.f1) || Math.max(e.f1, f) - Math.min(e.f0, f) + 1 > SHAFTS[e.kind].maxSpan) return false;
        for (let y = f > e.f1 ? e.f1 + 1 : f, end = f > e.f1 ? f : e.f0 - 1; y <= end; y++) if (!this.free(e.c, y, 2)) return false;
        return true;
      }).map(e => e.c);
    }
    /* Plans a block of units between two corners, packed from the first corner, stopping when cash runs out. */
    fill(type, c0, f0, c1, f1) {
      const U = UNITS[type], out = [], left = Math.min(c0, c1), right = Math.max(c0, c1), step = f1 >= f0 ? 1 : -1, dir = c1 < c0 ? -1 : 1, taken = new Set(), over = (c, f, fn) => { for (let j = 0; j < (U.h || 1); j++) for (let i = 0; i < U.w; i++) if (fn(this.key(c + i, f + j))) return true; return false; };
      let cash = this.s.cash;
      for (let f = f0; f !== f1 + step; f += step) for (let c = dir > 0 ? left : right - U.w + 1; c >= left && c + U.w - 1 <= right;) {
        if (type === 'escalator' && out.some(q => q[2] === f)) break; // one flight between any two floors
        if (this.canPlace(type, c, f).ok && !over(c, f, k => taken.has(k))) {
          if (cash < U.cost || (U.limit && out.length >= U.limit)) return out;
          cash -= U.cost; out.push([type, c, f]); if (U.h > 1) over(c, f, k => { taken.add(k); }); c += U.w * dir;
        } else c += dir;
      }
      return out;
    }
    build(type, c, f) { const r = this.canPlace(type, c, f); if (!r.ok) return r; const p = this.purse(UNITS[type].cost); if (!p.ok) return p; return this.buildMany([[type, c, f]]); }
    buildMany(list) {
      const ids = []; let spent = 0;
      for (const [type, c, f] of list) {
        const cost = UNITS[type].cost;
        if (!this.canPlace(type, c, f).ok || !this.purse(cost).ok) continue;
        const u = { id: this.s.nextId++, type, c, f, occ: false, sat: 60, cond: 100, sold: false, take: 0 };
        this.s.units.push(u); this.regridOne(u); this.s.cash -= cost; spent += cost; ids.push(u.id);
      }
      if (!ids.length) return no('Nothing could be built there');
      this.s.cur.build += spent; this.undoStack = { ids, spent }; this.refresh();
      return { ok: true, ids, spent };
    }
    regridOne(u) { this.byId.set(u.id, u); for (let j = 0; j < tall(u); j++) for (let i = 0; i < UNITS[u.type].w; i++) this.grid.set(this.key(u.c + i, u.f + j), u.id); }
    shaftCost(kind, floors, cars) { const S = SHAFTS[kind]; return S.perFloor * floors + S.car * cars; }
    canShaft(kind, c, a, b) {
      const S = SHAFTS[kind], f0 = Math.min(a, b), f1 = Math.max(a, b);
      if (f1 - f0 < 1) return no('Drag across at least two floors');
      if (f1 - f0 + 1 > S.maxSpan) return no(`${S.name}s reach ${S.maxSpan} floors at most`);
      for (let f = f0; f <= f1; f++) if (!this.free(c, f, 2)) return no(`Floor ${floorName(f)} is blocked`);
      return { ok: true };
    }
    buildShaft(kind, c, a, b) {
      const r = this.canShaft(kind, c, a, b); if (!r.ok) return r;
      const f0 = Math.min(a, b), f1 = Math.max(a, b), cost = this.shaftCost(kind, f1 - f0 + 1, 2), p = this.purse(cost); if (!p.ok) return p;
      const e = { id: this.s.nextId++, kind, c, f0, f1, cars: 2, broken: 0 };
      this.s.shafts.push(e); this.s.cash -= cost; this.s.cur.build += cost; this.regrid(); this.undoStack = { ids: [e.id], spent: cost }; this.refresh();
      return { ok: true, id: e.id, spent: cost };
    }
    extendShaft(id, dir, n) {
      const e = this.byId.get(id), S = SHAFTS[e.kind]; let done = 0;
      while (done < n) {
        const f = dir > 0 ? e.f1 + 1 : e.f0 - 1;
        if (e.f1 - e.f0 + 2 > S.maxSpan) { if (!done) return no(`Already ${S.maxSpan} floors tall`); break; }
        if (!this.free(e.c, f, 2)) { if (!done) return no(dir > 0 ? 'Blocked above' : 'Blocked below'); break; }
        const p = this.purse(S.perFloor); if (!p.ok) { if (!done) return p; break; }
        if (dir > 0) e.f1++; else e.f0--;
        this.s.cash -= S.perFloor; this.s.cur.build += S.perFloor; done++; this.regrid();
      }
      this.undoStack = null; this.refresh(); return { ok: true, floors: done };
    }
    addCar(id) {
      const e = this.byId.get(id), S = SHAFTS[e.kind];
      if (e.cars >= S.maxCars) return no(`${S.maxCars} cars at most`);
      const p = this.purse(S.car); if (!p.ok) return p;
      e.cars++; this.s.cash -= S.car; this.s.cur.build += S.car; this.undoStack = null; this.refresh(); return { ok: true };
    }
    worth(id) {
      const x = this.byId.get(id); if (!x) return 0;
      return Math.round((x.kind ? this.shaftCost(x.kind, x.f1 - x.f0 + 1, x.cars) : UNITS[x.type].cost) * R.saleRefund);
    }
    demolish(what, id) {
      const list = what === 'shaft' ? this.s.shafts : this.s.units, i = list.findIndex(x => x.id === id); if (i < 0) return no('Already gone');
      const back = list[i].sold ? 0 : this.worth(id); list.splice(i, 1); this.s.cash += back; this.s.cur.build -= back;
      this.undoStack = null; this.regrid(); this.refresh(); return { ok: true, back };
    }
    undo() {
      const x = this.undoStack; if (!x) return false; this.undoStack = null;
      const gone = new Set(x.ids); this.s.units = this.s.units.filter(u => !gone.has(u.id)); this.s.shafts = this.s.shafts.filter(u => !gone.has(u.id));
      this.s.cash += x.spent; this.s.cur.build -= x.spent; this.regrid(); this.refresh(); return true;
    }
    renovateCost(u) { return Math.round(UNITS[u.type].cost * R.renovate * (100 - u.cond) / 100); }
    renovate(ids) {
      let n = 0, spent = 0, last = null;
      for (const id of ids) { const u = this.byId.get(id), cost = this.renovateCost(u); last = this.purse(cost); if (!last.ok) break; this.s.cash -= cost; spent += cost; u.cond = 100; n++; }
      if (!n) return last || no('Nothing to renovate');
      this.s.cur.build += spent; this.undoStack = null; this.refresh(); return { ok: true, n, spent };
    }
    payLoan(amount) {
      const a = Math.min(amount, this.s.loan, Math.max(0, this.s.cash)); if (a <= 0) return no('Not enough cash');
      this.s.cash -= a; this.s.loan -= a; this.undoStack = null; if (!this.s.loan) this.say('good', 'The mortgage is paid off. Every dollar is yours now.', 'Mortgage paid'); return { ok: true, paid: a };
    }

    /* ---------- elevators ---------- */
    stops(e, f) {
      if (f < e.f0 || f > e.f1) return false;
      return e.kind === 'local' || f === 1 || this.lobbies.has(f) || this.decks.has(f);
    }
    capacity(e) { const span = e.f1 - e.f0 + 1, cars = Math.max(0.5, e.cars - (e.broken ? 1 : 0)); return cars * (e.kind === 'local' ? 60 / (0.6 + span / 50) : 140 / (0.7 + span / 150)); }
    routes() {
      const S = this.s, floors = this.T.floors;
      this.lobbies = new Set(S.units.filter(u => u.type === 'skylobby').map(u => u.f));
      this.decks = new Set(S.units.filter(u => u.type === 'observatory' || u.type === 'cta').map(u => u.f)); // where an express also stops
      this.links = new Map(S.units.filter(u => u.type === 'escalator' || u.type === 'mall').map(u => [u.f, u])); // floor f to f + 1
      const hubs = [1, ...this.lobbies].filter((v, i, a) => a.indexOf(v) === i), depth = new Map([[1, 0]]), queue = [1];
      while (queue.length) { const h = queue.shift(); for (const e of S.shafts) if (this.stops(e, h)) for (const k of hubs) if (!depth.has(k) && this.stops(e, k)) { depth.set(k, depth.get(h) + 1); queue.push(k); } }
      this.depth = depth;
      // For each shaft, the hub its riders come from.
      const entry = (e, f) => { let best = null; for (const [h, d] of depth) if (h !== f && this.stops(e, h) && (best === null || d < depth.get(best) || (d === depth.get(best) && Math.abs(h - f) < Math.abs(best - f)))) best = h; return best; };
      this.paths = {}; const lo = this.lo;
      for (let f = lo; f <= floors; f++) {
        if (f >= R.stairsDown && f <= R.stairs) { this.paths[f] = []; continue; }
        let best = Infinity, list = [];
        for (const e of S.shafts) if (this.stops(e, f)) { const h = entry(e, f); if (h === null) continue; const d = depth.get(h); if (d < best) { best = d; list = []; } if (d === best) list.push([e, h]); }
        this.paths[f] = list.length ? list : null;
      }
      // Escalators carry people on from any connected floor, a few flights at most.
      this.flights = {}; let edge = []; for (let f = lo; f <= floors; f++) if (this.paths[f]) edge.push(f);
      for (let n = 1; n <= R.flights; n++) { const next = []; for (const f of edge) for (const to of [f + 1, f - 1]) if (this.links.has(Math.min(f, to)) && this.paths[to] === null) { this.paths[to] = this.paths[f]; this.flights[to] = n; next.push(to); } edge = next; }
      // Send each floor's people down the shafts, farthest hubs first.
      const load = new Map(S.shafts.map(e => [e.id, 0])), hub = new Map(hubs.map(h => [h, 0]));
      const send = (f, people) => { const p = this.paths[f]; if (!p || !p.length || !people) return; let cap = 0; for (const [e] of p) cap += this.capacity(e); for (const [e, h] of p) { const part = people * this.capacity(e) / cap; load.set(e.id, load.get(e.id) + part); if (h !== 1) hub.set(h, hub.get(h) + part); } };
      for (let f = lo; f <= floors; f++) send(f, this.people[f]);
      const order = hubs.filter(h => h !== 1 && depth.has(h)).sort((a, b) => depth.get(b) - depth.get(a));
      for (const h of order) send(h, hub.get(h));
      this.load = load; this.hubLoad = hub;
      const wait = new Map(S.shafts.map(e => { const u = load.get(e.id) / this.capacity(e); return [e.id, 12 + 28 * u + 60 * Math.max(0, u - 1)]; }));
      this.shaftWait = wait; this.waits = {};
      const hubWait = new Map([[1, 0]]);
      const at = f => { const p = this.paths[f]; if (!p) return Infinity; if (!p.length) return 0; let cap = 0, sum = 0; for (const [e, h] of p) { const k = this.capacity(e); cap += k; sum += k * (wait.get(e.id) + (hubWait.get(h) || 0)); } return Math.min(400, sum / cap); };
      for (const h of order.slice().reverse()) hubWait.set(h, at(h));
      for (let f = lo; f <= floors; f++) this.waits[f] = at(f) + 8 * (this.flights[f] || 0);
    }
    reach(f) { return !!this.paths[f]; }
    /* People can get to some part of this unit. */
    open(u) { return this.reach(u.f) || (tall(u) > 1 && this.reach(u.f + 1)); }
    waitAt(f) { return this.waits[f]; }

    /* ---------- people, traffic and mood ---------- */
    refresh() {
      const S = this.s, F = this.T.floors, winter = S.month % 12 >= 10 || S.month % 12 < 3;
      this.people = {}; this.pop = 0; for (let f = this.lo; f <= F + 1; f++) this.people[f] = 0;
      const cells = { homes: 0, office: 0, hotel: 0 }; this.who = { homes: {}, office: {}, hotel: {} }; // who is on each floor
      for (const u of S.units) {
        const U = UNITS[u.type], n = u.occ ? U.pop * (U.kind === 'hotel' ? 0.8 : 1) : 0;
        this.people[u.f] += n + (u.occ && U.crowd || 0); this.pop += n; if (this.who[U.kind]) this.who[U.kind][u.f] = (this.who[U.kind][u.f] || 0) + n;
        if (u.occ && cells[U.kind] !== undefined) cells[U.kind] += U.w;
      }
      this.pop = Math.round(this.pop); S.totals.peakPop = Math.max(S.totals.peakPop, this.pop);
      this.routes();
      const near = (test, range) => { const a = {}; for (const u of S.units) if (test(u) && this.open(u)) for (let f = Math.max(this.lo, u.f - range); f <= Math.min(F, u.f + range); f++) a[f] = 1; return a; };
      this.near = {
        pool: near(u => u.type === 'pool', UNITS.pool.range), gym: near(u => u.type === 'gym', UNITS.gym.range), crew: near(u => u.type === 'maintenance', UNITS.maintenance.range),
        food: near(u => UNITS[u.type].food, R.foodReach), shop: near(u => u.type === 'shop' || u.type === 'mall' || u.type === 'boutique', 10),
      };
      // How many of each service reach a floor. They share its people between them.
      this.cover = {}; for (const u of S.units) { const U = UNITS[u.type]; if (!U.serves || !this.open(u)) continue; const m = this.cover[u.type] = this.cover[u.type] || {}; for (let f = Math.max(this.lo, u.f - U.range); f <= Math.min(F, u.f + U.range); f++) m[f] = (m[f] || 0) + 1; }
      // Crowds start on the sidewalk, in the pedway and on the platform, and thin out floor by floor.
      this.cta = S.units.find(u => u.type === 'cta' && this.open(u)); this.pedway = S.units.find(u => u.type === 'pedway' && this.open(u));
      this.flow = {}; for (let f = this.lo; f <= F; f++) this.flow[f] = 0;
      const on = f => Math.max(BY_STAIRS[f] || 0, this.links.has(f) ? BY_ESCALATOR : 0);
      const walk = (n, f) => { this.flow[f] += n; let k = n; for (let g = f; g < F && (k *= on(g)) >= 1; g++) this.flow[g + 1] += k; k = n; for (let g = f - 1; g >= this.lo && (k *= on(g)) >= 1; g--) this.flow[g] += k; };
      walk(SIDEWALK, 1); if (this.pedway) walk(UNITS.pedway[winter ? 'winter' : 'flow'], this.pedway.f); if (this.cta) { walk(UNITS.cta.flow, this.cta.f + 1); this.flow[this.cta.f] += UNITS.cta.flow * 0.5; }
      this.demand = {};
      for (const k in cells) {
        const cap = this.T.market[k] * this.cells * R.marketByStar[S.stars] * (k === 'office' ? this.effect('office') : 1) * (this.cta ? UNITS.cta.market : 1);
        this.demand[k] = clamp((cap - cells[k]) / (cap * 0.35), 0, 1); if (k === 'hotel') this.hotelFill = clamp(cap / Math.max(1, cells[k]), 0, 1);
      }
      let sum = 0, n = 0;
      for (const u of S.units) if (u.occ && (TENANT[UNITS[u.type].kind] || UNITS[u.type].kind === 'hotel')) { sum += u.sat; n++; }
      this.avgMood = n ? sum / n : 0;
    }
    effect(name) { return this.s.effects.reduce((m, x) => m * (EVENTS.find(e => e.id === x.id)[name] || 1), 1); }
    noiseAt(u) {
      const w = UNITS[u.type].w, seen = new Set(); let worst = 0;
      const look = (c, f, k) => { const id = this.at(c, f); if (!id || id === u.id || seen.has(id)) return; const x = this.byId.get(id); if (x.kind) return; const n = (UNITS[x.type].noise || 0) * k; if (n) { seen.add(id); worst += n; } };
      for (let d = 1; d <= 4; d++) { look(u.c - d, u.f, 1); look(u.c + w - 1 + d, u.f, 1); }
      for (let c = u.c - 2; c < u.c + w + 2; c++) { look(c, u.f + 1, 0.7); look(c, u.f - 1, 0.7); }
      return worst;
    }
    mood(u) {
      const U = UNITS[u.type], k = U.kind, why = [], add = (t, v) => { v = Math.round(v); if (v) why.push([t, v]); };
      if (k !== 'homes' && k !== 'office' && k !== 'hotel') return { target: 0, why };
      const f = u.f, base = k === 'hotel' ? 62 : 66, wait = this.waitAt(f);
      add('Noise', -Math.min(45, this.noiseAt(u) * (k === 'office' ? 4 : 9)));
      if (wait < Infinity) add('Elevator wait', -clamp((wait - 32) * (k === 'office' ? 0.6 : 0.5), 0, 45));
      if (u.cond < 65) add('Worn out', -(65 - u.cond) * 0.6);
      if (k !== 'office' && this.near.pool[f]) add('Pool nearby', k === 'hotel' ? 12 : 10);
      if (this.near.gym[f]) add('Gym nearby', k === 'office' ? 4 : 6);
      if (k === 'homes' && this.near.shop[f]) add('Shop nearby', 5);
      if (k !== 'homes' && this.near.food[f]) add('Food nearby', 7);
      if (k === 'office' && this.cover.club) add('Private club', UNITS.club.cheer);
      if (this.cta) add('Train downstairs', k === 'office' ? 8 : 5);
      if (this.pedway) add('Pedway', k === 'homes' ? 2 : 4);
      add('View', 6 * f / this.T.floors);
      for (const [what] of R.wants[k]) if (what !== 'food' && this.has(what, f)) add(`${R.wantNames[what]} nearby`, R.met);
      let room = Math.max(0, base + why.reduce((a, x) => a + x[1], 0) - R.least); // what missing services can still take off
      for (const [what, star] of R.wants[k]) if (this.s.stars >= star && !this.has(what, f)) { const v = Math.min(room, R.missed); room -= v; add(`No ${R.wantNames[what].toLowerCase()} nearby`, -v); }
      return { target: clamp(base + why.reduce((a, x) => a + x[1], 0), 0, 100), why, base };
    }
    traffic(u) {
      const passing = Math.max(this.flow[u.f], tall(u) > 1 ? this.flow[u.f + 1] : 0); let t = passing * (0.8 + 0.12 * this.s.stars), draw = 0;
      for (let d = -12; d <= 12; d++) t += (this.people[u.f + d] || 0) * (1 - Math.abs(d) / 13) * 0.42;
      if (this.lobbies.has(u.f)) t += 25 + (this.hubLoad.get(u.f) || 0) * 0.12;
      for (const x of this.s.units) if (x !== u && x.type === 'mall' && u.type !== 'mall' && x.occ && Math.abs(x.f - u.f) <= 3) draw = UNITS.mall.draw;
      return (t + draw) / this.rivals(u);
    }
    /* Shops within five floors split the passers-by. A boutique gains from different neighbors instead, and loses more to its own kind. */
    rivals(u) {
      let same = 0, other = 0; const kinds = new Set();
      for (const x of this.s.units) { const X = UNITS[x.type]; if (x === u || X.kind !== 'shop' || Math.abs(x.f - u.f) > 5) continue; if (x.type === u.type) same++; else { kinds.add(x.type); if (x.type !== 'mall' && !X.serves && !X.view) other++; } }
      return UNITS[u.type].company ? (1 + 0.6 * same) / (1 + 0.15 * Math.min(4, kinds.size)) : 1 + 0.3 * same + 0.1 * other;
    }
    /* A service that tenants look for is within reach of this floor. */
    has(what, f) { return !!(what === 'food' ? this.near.food[f] : this.cover[what] && this.cover[what][f]); }
    /* What tenants are missing, worst first. */
    missing() {
      const n = {}; for (const u of this.s.units) if (this.open(u)) for (const [what, star] of R.wants[UNITS[u.type].kind] || []) if (this.s.stars >= star && !this.has(what, u.f)) n[what] = (n[what] || 0) + 1;
      return Object.keys(n).map(what => ({ what, name: R.wantNames[what], units: n[what] })).sort((a, b) => b.units - a.units);
    }
    /* The ones worth bringing up: enough tenants share the complaint. */
    wanted() { const all = this.s.units.filter(u => R.wants[UNITS[u.type].kind] && this.open(u)).length; return this.missing().filter(m => m.units >= R.noticeUnits && m.units >= all * R.notice); }
    /* The floors a unit of this type would help: 1 where tenants miss it now, 0.5 where they will at the next star. */
    lacking(type) {
      const what = R.wantNames[type] ? type : UNITS[type] && UNITS[type].food ? 'food' : '', m = {}; if (!what) return m;
      for (const u of this.s.units) for (const [w, star] of R.wants[UNITS[u.type].kind] || []) if (w === what && star <= this.s.stars + 1 && this.open(u) && !this.has(what, u.f)) m[u.f] = Math.max(m[u.f] || 0, star <= this.s.stars ? 1 : 0.5);
      return m;
    }
    /* What tenants will start to expect at the next star, and how many units would miss it as things stand. */
    coming() {
      const next = this.s.stars + 1, n = {}; for (const u of this.s.units) for (const [what, star] of R.wants[UNITS[u.type].kind] || []) if (star === next && this.open(u)) n[what] = (n[what] || 0) + (this.has(what, u.f) ? 0 : 1);
      const old = new Set(Object.values(R.wants).flat().filter(w => w[1] < next).map(w => w[0])); return Object.keys(R.wantNames).filter(what => what in n && !old.has(what)).map(what => ({ what, name: R.wantNames[what], units: n[what] }));
    }
    /* The people a service can count on: those it serves on the floors it reaches, shared with others like it. */
    customers(u) { const U = UNITS[u.type], m = this.cover[u.type] || {}; let n = 0; for (const k of U.serves) for (const f in this.who[k]) if (Math.abs(f - u.f) <= U.range) n += this.who[k][f] / (m[f] || 1); return n; }
    /* How well a shop is doing, from 0 to 1. */
    trade(u) {
      const U = UNITS[u.type]; let t = Math.min(1, U.view ? u.f / this.T.floors : (U.serves ? this.customers(u) : this.traffic(u)) / U.need);
      if (U.base) t = U.base + (1 - U.base) * t; if (U.quiet) t *= 1 - Math.min(0.7, 0.15 * this.noiseAt(u)); if (U.view) t *= 1 - clamp((this.waitAt(u.f) - 35) / 70, 0, 0.6);
      return t;
    }
    /* What a fully happy unit of this type brings in each month on this floor. */
    income(type, f) { const U = UNITS[type]; if (U.take) return U.take; if (!U.rent) return 0; return Math.round(U.rent * (type === 'condo' ? 1 : 1 + 0.5 * f / this.T.floors)); }
    salePrice(u) { return Math.round(UNITS.condo.sale * (1 + 0.4 * u.f / this.T.floors)); }
    earns(u) {
      const U = UNITS[u.type]; if (!u.occ) return 0; const m = this.s.month % 12;
      if (U.kind === 'shop') return Math.round(U.take * this.trade(u) * (U.cellar && u.f < 1 ? U.cellar : 1) * (SEASON[u.type] ? SEASON[u.type][m] : 1) * (U.serves ? 1 : this.effect('shop'))); // people inside the tower come whatever the weather
      if (U.kind === 'hotel') return Math.round(U.take * clamp(this.hotelFill * SEASON.hotel[m] * u.sat / 72 * this.effect('hotel') * (this.cover.ballroom && this.cover.ballroom[u.f] ? UNITS.ballroom.fills : 1), 0, 1.4));
      if (U.kind === 'deck') return Math.round(U.take * SEASON.deck[m] * this.effect('deck'));
      return this.income(u.type, u.f);
    }

    /* ---------- time ---------- */
    week() {
      const S = this.s; if (S.over) return;
      for (const u of S.units) {
        const U = UNITS[u.type], up = this.open(u);
        if (!TENANT[U.kind]) { u.occ = up; if (U.kind === 'hotel' && up) u.sat += (this.mood(u).target - u.sat) * 0.25; continue; }
        if (!up) { u.occ = false; continue; }
        const target = this.mood(u).target;
        if (u.occ) { u.sat += (target - u.sat) * 0.25; if (u.sat < 34 && this.rand() < 0.2) { u.occ = false; this.left = (this.left || 0) + 1; } }
        else if (target >= 38 && this.rand() < 0.5 * this.demand[U.kind] * target / 70) {
          u.occ = true; u.sat = target;
          if (u.type === 'condo' && !u.sold) { u.sold = true; const p = this.salePrice(u); S.cash += p; S.cur.condo += p; S.totals.condo += p; }
        }
      }
      this.refresh();
      if (++S.week >= R.weeks) { S.week = 0; this.closeMonth(); }
      if (!S.over) this.surprise();
    }
    /* Easter eggs keep their own dice, so they never change the rest of the game's luck. */
    hideEggs() { const e = this.s.eggs = { rng: (this.s.rng ^ 0x9E3779B9) >>> 0, dog: NEVER, dogs: 0 }; e.heli = this.later(EGGS.heli); }
    later([a, b]) { const S = this.s; return S.month * R.weeks + S.week + Math.round((a + this.roll(S.eggs) * (b - a)) * R.weeks); } // counted in weeks
    surprise() {
      const S = this.s, E = S.eggs, now = S.month * R.weeks + S.week; if (!S.events) return;
      if (E.dog === NEVER && E.dogs < EGGS.dogStars.length && S.stars >= EGGS.dogStars[E.dogs]) E.dog = Math.max(this.later(EGGS.dog[E.dogs]), (E.last || -NEVER) + EGGS.dogGap * R.weeks);
      const kind = ['dog', 'heli'].find(k => now >= E[k]); if (!kind) return;
      const e = kind === 'dog' && EVENTS.find(x => x.id === 'bigdog');
      if (kind === 'dog') {
        E.dogs++; E.last = now; E.dog = E.dogs < EGGS.dogStars.length ? NEVER : this.later(EGGS.lateDog);
        for (let i = 0; i < 6 && S.units.length; i++) { const u = S.units[Math.floor(this.roll(E) * S.units.length)]; u.cond = Math.max(0, u.cond - 12); }
      } else E[kind] = this.later(EGGS[kind]);
      const k = kind === 'dog' ? 'heli' : 'dog'; E[k] = Math.max(E[k], now + 2 * R.weeks); // one at a time
      if (e) { S.effects.push({ id: e.id, left: e.len }); this.refresh(); }
      this.news.push({ tone: 'info', egg: kind, month: S.month, ...(e && { title: e.title, text: e.text }) });
    }
    forecast() { // the same sums as closeMonth, without changing anything
      const S = this.s, I = { homes: 0, office: 0, shop: 0, hotel: 0, deck: 0 }, O = { upkeep: 0, elevators: 0, overhead: Math.round(this.T.overhead * (1 + R.starOverhead * (S.stars - 1))), tax: 0, loan: 0, fees: 0 };
      for (const u of S.units) { const U = UNITS[u.type]; O.upkeep += U.upkeep; O.tax += U.cost * R.taxRate; const e = this.earns(u); u.take = e; if (I[U.kind] !== undefined) I[U.kind] += e; }
      for (const e of S.shafts) { O.elevators += SHAFTS[e.kind].carUpkeep * e.cars; O.tax += this.shaftCost(e.kind, e.f1 - e.f0 + 1, e.cars) * R.taxRate; }
      if (S.month % 12 < 2 || S.month % 12 === 11) O.overhead = Math.round(O.overhead * 1.25); // heating
      O.tax = Math.round(O.tax); O.loan = Math.min(S.pay, Math.round(S.loan * (1 + S.rate / 12)));
      if (S.cash < 0) O.fees = Math.round(-S.cash * 0.01);
      const add = o => Object.keys(o).reduce((a, k) => a + o[k], 0);
      return { in: I, out: O, net: add(I) - add(O) };
    }
    closeMonth() {
      const S = this.s, L = this.forecast(), interest = Math.round(S.loan * S.rate / 12);
      S.loan = Math.max(0, S.loan - (L.out.loan - interest)); S.cash += L.net;
      L.operating = L.net; L.in.condo = S.cur.condo; L.in.extra = S.cur.extra; L.out.bills = S.cur.bills; L.net += S.cur.condo + S.cur.extra - S.cur.bills; L.build = S.cur.build; L.month = S.month;
      S.cur = { condo: 0, extra: 0, bills: 0, build: 0 }; S.ledger = L; S.totals.earned += L.net; this.undoStack = null;
      for (const u of S.units) u.cond = Math.max(0, u.cond - (this.near.crew[u.f] ? R.wearCovered : R.wearBare));
      if (this.left) { this.say('bad', `${this.left} unhappy tenant${this.left > 1 ? 's' : ''} moved out. Select a unit to see what bothers it.`); this.left = 0; }
      S.history.push([S.cash, L.net, this.pop]); if (S.history.length > 120) S.history.shift();
      S.effects = S.effects.filter(x => --x.left > 0); for (const e of S.shafts) if (e.broken) e.broken--;
      this.distress(); if (S.over) return;
      this.rate(L); S.month++;
      if (S.month % 12 === 2) this.say('info', 'The river is dyed green for St. Patrick’s Day.');
      if (S.events && S.month - S.start > 6 && this.rand() < 0.15) this.happen();
      this.refresh();
    }
    distress() {
      const D = this.s.distress, S = this.s;
      if (S.cash >= 0) { if (D.stage !== 'ok') this.say('good', 'You’re back above zero. The bank has closed the case.', D.stage === 'late' ? 'Account settled' : 'Foreclosure stopped'); S.distress = { stage: 'ok', neg: 0, left: 0 }; return; }
      D.neg++;
      if (D.stage === 'foreclosure') {
        if (--D.left <= 0) return this.sell();
        this.say('bad', `${D.left} month${D.left > 1 ? 's' : ''} until the bank sells the tower.`, 'Foreclosure');
      } else if (D.neg > R.lateMonths) { D.stage = 'foreclosure'; D.left = R.foreclosureMonths; this.say('bad', `The bank has filed for foreclosure. Get cash above zero within ${D.left} months or the tower will be sold.`, 'Foreclosure'); }
      else if (D.stage === 'ok') { D.stage = 'late'; this.say('bad', 'You’re out of cash. Get back above zero within two months or the bank will file for foreclosure.', 'Late notice'); }
    }
    sell() {
      const S = this.s, price = Math.round((this.T.loan * 0.7 + S.units.reduce((a, u) => a + UNITS[u.type].cost, 0) * 0.35) / 1000) * 1000, owed = S.loan - S.cash;
      const buyers = ['Prairie State Holdings', 'Big Shoulders Development', 'Lake Effect Properties', 'Second City Land Co.'];
      S.over = { price, owed, short: Math.max(0, owed - price), buyer: buyers[Math.floor(this.rand() * buyers.length)], months: S.month - S.start + 1 };
    }
    goal() {
      const S = this.s, g = R.stars[S.stars + 1]; if (!g) return null;
      return { stars: S.stars + 1, pop: Math.ceil(g.pop * this.cells / 100), mood: g.mood };
    }
    rate(L) {
      const S = this.s, g = this.goal();
      if (g && S.told !== S.stars && this.pop >= g.pop * R.warnAt) { const c = this.coming().filter(x => x.units); if (c.length) { S.told = S.stars; this.say('info', `At ${S.stars + 1} stars, tenants will also look for ${c.map(x => (x.what === 'food' ? 'food' : 'a ' + x.name.toLowerCase())).join(' and ')} nearby. Leave some room.`, 'Plan ahead'); } }
      if (g && this.pop >= g.pop && this.avgMood >= g.mood && L.operating > 0) {
        S.stars++; const un = Object.values(UNITS).filter(u => u.star === S.stars).map(u => u.name.toLowerCase()), now = [...new Set(Object.values(R.wants).flat().filter(w => w[1] === S.stars).map(w => R.wantNames[w[0]].toLowerCase()))];
        this.say('star', (un.length ? 'Now available: ' + un.join(', ') + '. ' : '') + 'More tenants want to move in.' + (now.length ? ` They expect more too: look for ${now.join(' and ')} nearby.` : ''), `${S.stars}-star tower`);
        if (S.bankrupt && S.stars >= 3) { S.bankrupt = false; S.rate = R.rate; S.pay = annuity(S.loan, S.rate, R.loanMonths); this.say('good', 'Your credit is restored. The bank cut your loan rate to 6%.', 'Out of bankruptcy'); }
      }
      if (!S.landmark && S.stars === 5 && S.loan <= 0) { S.landmark = true; this.say('landmark', `${this.T.name} is an official Chicago Landmark.`, 'Chicago Landmark'); }
    }
    happen() {
      const S = this.s, m = S.month % 12, pool = EVENTS.filter(e => !e.rare && (!e.months || e.months.includes(m)) && !S.effects.some(x => x.id === e.id) && !(e.office && S.effects.some(x => x.id === 'recession' || x.id === 'hq')) && !(e.breakdown && !S.shafts.length) && !(e.wear && !S.units.length));
      let pick = this.rand() * pool.reduce((a, e) => a + e.w, 0), e = pool[0]; for (const x of pool) { pick -= x.w; if (pick <= 0) { e = x; break; } }
      S.effects.push({ id: e.id, left: e.len });
      let text = e.text;
      if (e.cash) { S.cash += e.cash; S.cur.extra += e.cash; text += ` You earn $${e.cash.toLocaleString('en-US')}.`; }
      if (e.bill) { const b = Math.round(this.T.overhead * e.bill / 100) * 100; S.cash -= b; S.cur.bills += b; text += ` It costs $${b.toLocaleString('en-US')}.`; }
      if (e.wear) for (const u of S.units) if (this.rand() < 0.2) u.cond = Math.max(0, u.cond - e.wear);
      if (e.breakdown) S.shafts[Math.floor(this.rand() * S.shafts.length)].broken = 1;
      this.say(e.cash || (e.shop || e.hotel || e.deck || e.office || 0) > 1 ? 'good' : 'bad', text, e.title);
    }

    /* A tower bought out of bankruptcy: tired units, one elevator, some tenants. */
    runDown() {
      const S = this.s, T = this.T, h = T.floors > 40 ? 16 : 10, [a, z] = T.span(T.floors), c = Math.floor((a + z) / 2) - 1;
      S.shafts.push({ id: S.nextId++, kind: 'local', c, f0: 1, f1: h, cars: 2, broken: 0 }); this.regrid();
      for (let f = 1; f <= h; f++) { const type = f === 1 ? 'hotdog' : f % 3 ? 'apartment' : 'office', w = UNITS[type].w, [l, r] = T.span(f);
        for (let x = l; x + w <= r; x += w) if (this.free(x, f, w) && this.rand() < (f === 1 ? 0.25 : 0.5)) { const u = { id: S.nextId++, type, c: x, f, occ: this.rand() < 0.75, sat: 50, cond: 25 + Math.floor(this.rand() * 30), sold: false, take: 0 }; S.units.push(u); this.regridOne(u); } }
    }

    save() { return JSON.stringify(this.s); }
    static load(text) {
      try {
        const s = JSON.parse(text), num = ['month', 'week', 'cash', 'loan', 'rate', 'pay', 'stars', 'nextId', 'rng'];
        if (!s || s.v !== 1 || !TOWERS[s.tower] || !num.every(k => Number.isFinite(s[k]))) return null;
        if (!s.units.every(u => UNITS[u.type] && Number.isFinite(u.c + u.f + u.sat + u.cond)) || !s.shafts.every(e => SHAFTS[e.kind] && Number.isFinite(e.c + e.f0 + e.f1 + e.cars))) return null;
        if (Array.isArray(s.effects)) s.effects = s.effects.filter(x => x.id !== 'dash'); // from a trial version, since taken out
        if (!s.distress || !s.cur || !s.totals || !Array.isArray(s.effects) || !s.effects.every(x => EVENTS.some(e => e.id === x.id)) || !Array.isArray(s.history)) return null;
        if (s.eggs && !['rng', 'heli', 'dog'].every(k => Number.isFinite(s.eggs[k]))) delete s.eggs; // saves from before the eggs get a fresh set
        return new Game(s.tower, { state: s });
      } catch (e) { return null; }
    }
  }
  CT.Game = Game;
})(typeof globalThis !== 'undefined' ? globalThis : this);
