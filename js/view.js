/* Draws the world: sky, city, tower, rooms, people. Reads the game, never changes it. */
(function (root) {
  'use strict';
  const CT = root.CT, { UNITS } = CT, A = CT.Art, { CW, FH, GAP, top, hash } = A;
  const CROWD = { restaurant: 5, brewery: 5, foodhall: 8, finedining: 6, ballroom: 9, club: 5, spa: 3 }; // people drawn inside, on each floor
  const reach = type => UNITS[type].range || (UNITS[type].food ? CT.RULES.foodReach : 0); // floors up and down that a unit looks after
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), mix = (a, b, t) => { a = hex(a); b = hex(b); return '#' + a.map((v, i) => Math.round(lerp(v, b[i], t)).toString(16).padStart(2, '0')).join(''); };
  // hour, top of sky, horizon, far city, near city, night amount
  const SKY = [[0, '#060b1c', '#17264a', '#16233f', '#0d1730', 1], [5, '#0b1330', '#3a3560', '#232c4e', '#141d38', 0.95], [6.5, '#4a76b0', '#f3b98a', '#7f7f9c', '#4c5674', 0.35], [8.5, '#5aa3d9', '#cfe6ef', '#9dbacb', '#6f8ea3', 0], [16.5, '#5a9fd6', '#d9e6e4', '#9db6c5', '#6d899d', 0], [18.5, '#34508f', '#f0905e', '#77607f', '#40405f', 0.4], [20, '#111b3f', '#64406b', '#2e2b50', '#191c3a', 0.9], [22, '#060b1c', '#17264a', '#16233f', '#0d1730', 1], [24, '#060b1c', '#17264a', '#16233f', '#0d1730', 1]];
  function skyAt(h) { let i = 0; while (h >= SKY[i + 1][0]) i++; const a = SKY[i], b = SKY[i + 1], t = (h - a[0]) / (b[0] - a[0]); return { top: mix(a[1], b[1], t), low: mix(a[2], b[2], t), far: mix(a[3], b[3], t), near: mix(a[4], b[4], t), night: lerp(a[5], b[5], t) }; }
  const inHours = (h, a, b) => a < b ? h >= a && h < b : h >= a || h < b;

  class View {
    constructor(cv) { this.cv = cv; this.x = cv.getContext('2d'); this.cam = { x: 0, y: 0, z: 1 }; this.time = 0; this.clock = 9; this.far = A.strip(3, 940, 140, true); this.near = A.strip(8, 880, 84, false); this.tints = new Map(); this.mood = false; this.resize(); }
    resize() { const d = Math.min(2, root.devicePixelRatio || 1), b = this.cv.getBoundingClientRect(); this.d = d; this.W = this.cv.width = Math.max(1, Math.round(b.width * d)); this.H = this.cv.height = Math.max(1, Math.round(b.height * d)); }
    use(game) { this.g = game; this.T = game.T; }
    /* pad is space the panels cover, in CSS pixels */
    fit(pad) { const T = this.T, w = this.W / this.d - pad.l - pad.r, h = this.H / this.d - pad.t - pad.b, extra = T.id === 'tribune' ? 150 : 540, under = this.depth() + 14, tall = T.floors * FH + extra + under; this.pad = pad; this.minZ = Math.min(w / (T.width * CW + 60), h / tall); this.cam.z = this.minZ; this.cam.x = T.width * CW / 2 - (pad.l - pad.r) / 2 / this.cam.z; this.cam.y = -(tall / 2 - under) - (pad.t - pad.b) / 2 / this.cam.z; }
    depth() { return GAP + this.T.below * FH; }
    street(pad) { this.fit(pad); const w = this.W / this.d - pad.l - pad.r; let z = this.cam.z = clamp((w - 60) / (this.T.width * CW + 30), 0.7, 1.5); if (z * this.d >= 1) this.cam.z = Math.floor(z * this.d * 2) / 2 / this.d; z = this.cam.z; this.cam.x = this.T.width * CW / 2 - (pad.l - pad.r) / 2 / z; const h = this.H / this.d; this.cam.y = -(h / 2 - pad.b - clamp((this.depth() + 14) * z, 60, h * 0.27)) / z; }
    limit() { const c = this.cam, T = this.T; c.z = clamp(c.z, this.minZ * 0.8, 4); c.x = clamp(c.x, -260, T.width * CW + 260); c.y = clamp(c.y, -T.floors * FH - 560, this.depth() + 60); }
    world(px, py) { const c = this.cam; return [(px - this.W / this.d / 2) / c.z + c.x, (py - this.H / this.d / 2) / c.z + c.y]; }
    cell(px, py) { const [x, y] = this.world(px, py); return [Math.floor(x / CW), A.floorAt(y)]; }
    zoomAt(px, py, k) { const [a, b] = this.world(px, py); this.cam.z = clamp(this.cam.z * k, this.minZ * 0.8, 4); const [c, e] = this.world(px, py); this.cam.x += a - c; this.cam.y += b - e; this.limit(); }

    tint(s, col, key) { const id = key; let t = this.tints.get(id); if (!t || t.col !== col) { t = t || { c: A.canvas(s.w, s.h) }; const x = t.c.getContext('2d'); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, s.w, s.h); x.drawImage(s.m, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, s.w, s.h); x.globalCompositeOperation = 'source-over'; x.drawImage(s.sh, 0, 0); t.col = col; this.tints.set(id, t); } return t.c; }

    draw(dt, ghost, selected) {
      const x = this.x, { W, H, d, cam, g, T } = this; this.time += dt; if (!this.still) this.clock = (this.clock + dt * 24 / 90) % 24;
      const hour = this.clock, month = g.s.month % 12, winter = month === 11 || month < 2, t = this.time;
      const q = Math.floor(hour * 12); if (q !== this.skyQ) { this.skyQ = q; this.sky = skyAt(q / 12); } const sky = this.sky, night = sky.night;
      const jolt = this.egg ? CT.Eggs.jolt(this) : 0, Z = cam.z * d, ox = W / 2 - cam.x * Z + jolt * d, oy = H / 2 - cam.y * Z + Math.abs(jolt) * d, gy = oy; // gy: ground on screen
      x.setTransform(1, 0, 0, 1, 0, 0); x.imageSmoothingEnabled = false; const P = 2 * d, sh = Math.ceil(H / P); // sky pixels are two screen points wide
      if (this.skyFor !== q + ':' + sh) { this.skyFor = q + ':' + sh; this.skyTile = A.canvas(Math.ceil(W / P / 4) * 4, sh); const k = this.skyTile.getContext('2d'); k.fillStyle = k.createPattern(A.skyStrip(sh, [[0, sky.top], [0.6, mix(sky.top, sky.low, 0.55)], [1, sky.low]], 14), 'repeat'); k.fillRect(0, 0, this.skyTile.width, sh); }
      x.drawImage(this.skyTile, 0, 0, this.skyTile.width * P, sh * P); const snap = n => Math.round(n / P) * P;
      if (night > 0.4) { for (let i = 0; i < 110; i++) { x.fillStyle = hash(i * 17) > 0.7 ? '#ffd9a8' : hash(i * 17) > 0.4 ? '#a9c8ff' : '#fff'; x.globalAlpha = (night - 0.4) * 1.6 * (Math.sin(t * 1.3 + i * 2) > -0.6 ? 0.9 : 0.35); const a = snap(hash(i * 7) * W), b = snap(hash(i * 11) * H * 0.7); x.fillRect(a, b, P, P); if (hash(i) > 0.9) { x.fillRect(a - P, b, P * 3, P); x.fillRect(a, b - P, P, P * 3); } } x.globalAlpha = 1; }
      // sun and moon cross from the lake side
      const arc = (from, len, c) => { const k = ((hour - from + 24) % 24) / len; if (k > 1) return; x.drawImage(c, snap(W * (0.92 - k * 0.84) - c.width * P / 2), snap(H * (0.62 - Math.sin(k * Math.PI) * 0.48) - c.height * P / 2), c.width * P, c.height * P); };
      arc(6, 13, A.disc('sun', 11, '#fff8d8', '#ffd76a')); arc(19, 11, A.disc('moon', 8, '#ffffff', '#c3d0ec'));
      x.globalAlpha = 0.95 - night * 0.72; for (let i = 0; i < 6; i++) { const c = A.cloud(i), s = P * (hash(i * 5) > 0.5 ? 2 : 1), cx = ((hash(i * 9) * W * 1.4 + (this.still ? 0 : t) * (3 + i) * d) % (W * 1.4)) - W * 0.2; x.drawImage(c, snap(cx), snap(H * (0.06 + hash(i * 13) * 0.4)), c.width * s, c.height * s); } x.globalAlpha = 1;
      // city
      const base = gy <= H ? gy : H + (gy - H) * 0.06;
      const band = (s, col, key, k, sc, lift) => { const sw = s.w * sc * d, sh = s.h * sc * d, off = ((-cam.x * k * d) % sw + sw) % sw, by = base - lift * d; if (by - sh > H) return; x.imageSmoothingEnabled = false; for (let px = Math.round(off - sw); px < W; px += sw) { x.drawImage(this.tint(s, col, key), px, by - sh, sw, sh); if (night > 0.3) { x.globalAlpha = (night - 0.3) * 1.1; x.drawImage(s.l, px, by - sh, sw, sh); x.globalAlpha = 1; } } x.fillStyle = col; x.fillRect(0, by - 1, W, H - by + 2); };
      band(this.far, sky.far, 'far', 0.12, 2, 8); band(this.near, sky.near, 'near', 0.25, 2, 0);

      x.setTransform(Z, 0, 0, Z, ox, oy); x.imageSmoothingEnabled = Z < 1;
      const [l, tp] = [(-ox) / Z, (-oy) / Z], r = (W - ox) / Z, bt = (H - oy) / Z, R = (a, b, w, h, c) => { x.fillStyle = c; x.fillRect(a, b, w, h); }, TW = T.width * CW;
      if (bt > -90) this.back(R, l, r, t, night, winter); if (this.egg) CT.Eggs.draw(this, 'behind', night);
      // tower
      const f0 = clamp(Math.floor(-bt / FH), 1, T.floors), f1 = clamp(Math.ceil(-tp / FH) + 1, 1, T.floors);
      A.shell(x, T, f0, f1);
      const bare = (a, b) => { for (let f = a; f <= b; f++) { A.bareFloor(x, T, f); if (ghost && ghost.tool) { const [c0, z] = T.span(f); x.fillStyle = 'rgba(143,208,238,.2)'; for (let c = c0; c <= z; c++) x.fillRect(c * CW, top(f), 1, FH - 3); } } };
      bare(f0, f1);
      // rooms
      const lit = { hour, night, t, people: Z >= 0.8, building: !!(ghost && ghost.tool) }; this.nooks(x, f0, f1, lit); this.rooms(x, R, f0, f1, lit);
      for (const e of g.s.shafts) if (e.f1 >= f0 - 1 && e.f0 <= f1 + 1) this.shaft(e, x, R, f0, f1, t);
      A.braces(x, T, ghost && ghost.tool ? 0.1 : 0.3); A.crown(x, T, t, night);
      if (this.mood) this.moods(x, f0, f1);
      if (this.egg) CT.Eggs.draw(this, 'front', night);
      if (bt > -60) this.front(R, l, r, t, night, winter, month);
      if (bt > GAP) this.under(x, R, l, r, lit, bare);
      if (selected) { const s = selected, w = s.kind ? 2 : UNITS[s.type].w, hi = s.kind ? s.f1 : s.f + (UNITS[s.type].h || 1) - 1, bot = s.kind ? s.f0 : s.f; x.strokeStyle = '#fff'; x.lineWidth = 2 / Math.max(0.6, cam.z); x.strokeRect(s.c * CW, top(hi), w * CW, top(bot) + FH - top(hi)); const a = s.type && UNITS[s.type].range; if (a) this.range(x, s.f, a); }
      if (ghost && ghost.tool && this.needs) this.glow(x, this.needs, ghost.ok && ghost.boxes || []);
      if (ghost && ghost.boxes) { for (const b of ghost.boxes) { x.globalAlpha = 0.75; const hi = b.f1 || b.f + (b.type && UNITS[b.type].h || 1) - 1, y1 = top(hi); if (b.type) this.slices(x, A.room(b.type, this.look(b), 'day'), b); x.globalAlpha = 1; x.fillStyle = ghost.ok ? 'rgba(80,220,150,.28)' : 'rgba(235,60,60,.45)'; const w = (b.type ? UNITS[b.type].w : b.w || 2) * CW, h = top(b.f) + FH - y1; x.fillRect(b.c * CW, y1, w, h); x.strokeStyle = ghost.ok ? '#6ff0b4' : '#ff7a7a'; x.lineWidth = 1.5 / Math.min(1.5, cam.z); x.strokeRect(b.c * CW, y1, w, h); } const b = ghost.boxes[0]; if (b && b.type && reach(b.type)) this.range(x, b.f, reach(b.type)); }
      // floor numbers, then weather
      x.setTransform(1, 0, 0, 1, 0, 0); x.font = `600 ${11 * d}px Barlow, sans-serif`; x.textAlign = 'right'; x.textBaseline = 'middle'; const every = FH * cam.z > 18 ? 1 : FH * cam.z > 7 ? 5 : 10;
      for (let f = every < 10 && bt > GAP ? 1 - T.below : f0; f <= f1; f++) if (f < 1 || (f >= f0 && (f % every === 0 || f === 1))) { const lx = ox + (f < 1 ? T.span(1)[0] * CW - 8 : A.walls(T, f)[0]) * Z - 6 * d, ly = oy + (top(f) + FH / 2) * Z; if (f < 1 && every > 1 && f % 2) continue; x.fillStyle = 'rgba(8,14,26,.6)'; x.fillRect(lx - 22 * d, ly - 7 * d, 25 * d, 14 * d); x.fillStyle = '#e9f1f6'; x.fillText(CT.floorName(f), lx, ly + d * 0.5); }
      if (winter || g.s.effects.some(e => e.id === 'blizzard')) { const n = g.s.effects.some(e => e.id === 'blizzard') ? 420 : 110; x.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < n; i++) { const s = hash(i) > 0.6 ? P : P / 2, sp = 30 + hash(i * 3) * 50, y = (hash(i * 5) * H + (this.still ? 0 : t * sp * d)) % H; if (y < gy) x.fillRect(snap((hash(i * 7) * W + (this.still ? 0 : t * sp * 0.5 * d)) % W), snap(y), s, s); } }
    }
    /* Which version of a room to draw: a color scheme, the station's name, or a windowless pool. */
    look(u) { return u.type === 'cta' ? Object.keys(CT.TOWERS).indexOf(this.T.id) : u.type === 'pool' && u.f < 1 ? 4 : (u.id || 0) % 4; }
    /* Draws a room floor by floor, so a unit can straddle the street. */
    slices(x, art, u, lo = -99, hi = 999) { const n = UNITS[u.type].h || 1; for (let j = 0; j < n; j++) if (u.f + j >= lo && u.f + j <= hi) x.drawImage(art, 0, (n - 1 - j) * FH, art.width, FH, u.c * CW, top(u.f + j), art.width, FH); }
    /* Gaps too narrow to use are furnished. They fade while you build, since a stand or an elevator can still go there. */
    nooks(x, lo, hi, { hour, night, building }) {
      x.globalAlpha = building ? 0.3 : 1;
      for (let f = lo; f <= hi; f++) for (const s of this.g.strips(f)) { const h = hash(s.c * 31 + f * 7), state = night < 0.45 ? 'day' : f < 1 ? 'day' : this.g.reach(f) && inHours(hour, 6, 22.5 + h) ? 'lit' : 'dark'; x.drawImage(A.nook(s.by, s.w, f < 1 && s.by === 'landing' ? 4 : Math.floor(h * 4), state), s.c * CW, top(f)); }
      x.globalAlpha = 1;
    }
    rooms(x, R, lo, hi, { hour, night, t, people }) {
      for (const u of this.g.s.units) {
        const U = UNITS[u.type], n = U.h || 1; if (u.f + n - 1 < lo || u.f > hi) continue; const k = U.kind, w = U.w * CW, px = u.c * CW, h = hash(u.id);
        const up = k === 'homes' || k === 'hotel' ? inHours(hour, 6 + h, 8.5) || inHours(hour, 16 + h * 2, 22 + h * 2.5 > 24 ? h * 2.5 - 2 : 22 + h * 1.9) : k === 'office' ? inHours(hour, 7 + h * 1.5, 17.5 + h * 3) : u.type === 'blues' || u.type === 'brewery' || u.type === 'ballroom' ? inHours(hour, 16, 3) : u.type === 'finedining' || u.type === 'club' ? inHours(hour, 11, 1) : u.type === 'cta' || u.type === 'escalator' || u.type === 'pedway' || inHours(hour, 7, 22.5 + h);
        const state = !u.occ && k !== 'service' ? 'vacant' : night < 0.45 ? 'day' : up ? u.f < 1 ? 'day' : 'lit' : 'dark', open = this.g.open(u);
        this.slices(x, A.room(u.type, this.look(u), state), u, lo, hi);
        for (let j = 0; j < n; j++) { const f = u.f + j, y = top(f); if (f < lo || f > hi) continue;
          if (u.cond < 60 && state !== 'vacant') { x.fillStyle = `rgba(74,52,30,${(60 - u.cond) / 130})`; x.fillRect(px, y, w, 23); x.fillStyle = 'rgba(30,20,12,.6)'; for (let i = 0; i < 4; i++) x.fillRect(px + hash(u.id * 9 + i + j * 50) * (w - 5), y + 1 + hash(u.id * 5 + i + j * 50) * 12, 4, 1); }
          if (people && state !== 'vacant' && up && open) this.folk(u, U, px, y, w, t, j);
          if (!open && !j) { R(px + 2, y + 2, 9, 9, '#f2b632'); R(px + 6, y + 3, 2, 4, '#23283a'); R(px + 6, y + 8, 2, 2, '#23283a'); }
        }
      }
    }
    moods(x, lo, hi) { const g = this.g; for (const u of g.s.units) { const k = UNITS[u.type].kind, m = k === 'shop' ? g.trade(u) * 100 : u.sat, rated = u.occ && k !== 'service' && k !== 'deck'; x.fillStyle = rated ? `hsla(${clamp((m - 30) * 2.6, 0, 125)},75%,45%,.72)` : 'rgba(20,24,32,.72)'; for (let f = u.f; f < u.f + (UNITS[u.type].h || 1); f++) if (f >= lo && f <= hi) x.fillRect(u.c * CW + 1, top(f) + 1, UNITS[u.type].w * CW - 2, 22); } }
    /* Everything below the street: foundation, tunnels, rooms, elevators and the subway. */
    under(x, R, l, r, lit, bare) {
      const T = this.T, g = this.g, t = lit.t, lo = 1 - T.below, [a, z] = T.span(1), wl = a * CW - 8, wr = z * CW + 8, sub = g.s.units.find(u => u.type === 'cta'), ped = g.s.units.find(u => u.type === 'pedway');
      x.save(); x.beginPath(); x.rect(l, GAP, r - l, 2000); x.clip(); A.foundation(x, T);
      if (ped) { const c = A.pedTunnel(); for (let q = wl; q > l; q -= 64) x.drawImage(c, q - 64, GAP); if (lit.people) for (let i = 0; i < 9; i++) { const s = hash(i + 700), dir = i % 2 ? 1 : -1, q = ((s * 640 + dir * (this.still ? 0 : t) * (10 + s * 9)) % 640 + 640) % 640; A.person(x, wl - 8 - q, GAP + 21, s, !this.still && Math.floor(t * 5 + i) % 2); } }
      const rail = sub && top(sub.f) + FH; if (sub) { const c = A.subTunnel(); for (let q = wl; q > l; q -= 64) x.drawImage(c, q - 64, rail - 40); for (let q = wr; q < r; q += 64) x.drawImage(c, q, rail - 40); }
      bare(lo, 0); this.nooks(x, lo, 0, lit); this.rooms(x, R, lo, 0, lit); for (const e of g.s.shafts) if (e.f0 < 1) this.shaft(e, x, R, lo, 0, t);
      if (sub && this.g.open(sub) && !this.still) { // a train pulls in, waits and leaves
        const k = t % 16, len = 3 * 92 + 2, mid = sub.c * CW + 96 - len / 2, far = 900, q = k < 4 ? mid - far * Math.pow(1 - k / 4, 2) : k < 9 ? mid : k < 13 ? mid + far * 1.4 * Math.pow((k - 9) / 4, 2) : null;
        if (q !== null) { x.save(); x.beginPath(); x.rect(l, rail - 38, wl - l, 36); x.rect(wr, rail - 38, r - wr, 36); x.rect(sub.c * CW + 1, rail - 38, 190, 36); x.clip(); for (let i = 0; i < 3; i++) x.drawImage(A.train(true), Math.round(q + i * 92), rail - 35); x.restore(); }
      }
      if (this.mood) this.moods(x, lo, 0); x.restore();
    }
    /* Floors that need the service being placed: gold, or green where the chosen spot would reach them. Gold floors have bars at both ends too, so color isn't the only clue. */
    glow(x, needs, boxes) {
      let gold = 0, green = 0; const bar = 5 / Math.min(1.2, this.cam.z);
      for (const k in needs) { const f = +k, [a, z] = this.T.span(f), got = boxes.some(b => b.type && Math.abs(b.f - f) <= reach(b.type)), y = top(f), l = a * CW, w = (z - a) * CW; got ? green++ : gold++; x.fillStyle = got ? 'rgba(80,230,160,.26)' : `rgba(255,190,50,${needs[k] < 1 ? 0.2 : 0.42})`; x.fillRect(l, y, w, FH - 3); if (!got) { x.fillStyle = needs[k] < 1 ? 'rgba(255,200,80,.6)' : '#ffc53d'; x.fillRect(l - bar - 2, y, bar, FH - 3); x.fillRect(l + w + 2, y, bar, FH - 3); } }
      return [gold, green];
    }
    /* Brings a floor into view if it is off the screen. */
    show(f) { const y = -(f - 0.5) * FH, c = this.cam; if (Math.abs(y - c.y) > this.H / this.d / c.z / 2 - 110 / c.z) { c.y = y; this.limit(); } }
    range(x, f, n) { const lo = Math.max(1 - this.T.below, f - n), hi = Math.min(this.T.floors, f + n); x.strokeStyle = '#8fd0ee'; x.setLineDash([8, 6]); x.lineWidth = 2; x.strokeRect(-14, top(hi), this.T.width * CW + 28, top(lo) + FH - top(hi)); x.setLineDash([]); }
    folk(u, U, px, y, w, t, floor) {
      if (u.type === 'escalator') { const dir = u.id % 2 ? 1 : -1; for (let i = 0; i < 3; i++) { const k = (((this.still ? 0 : t) * 0.13 * dir + i / 3 + hash(u.id)) % 1 + 1) % 1, lift = k * 24; if ((lift > 21) === !!floor) A.person(this.x, px + 9 + k * 28, y + (floor ? 47 : 21) - lift, hash(u.id * 31 + i + Math.floor(t * 0.13 + i / 3) * 7), false); } return; }
      if (u.type === 'cta') { if (floor) return; for (let i = 0; i < 9; i++) { const s = hash(u.id * 31 + i * 7), walk = Math.sin(t * (0.2 + s * 0.3) + s * 40); A.person(this.x, px + 10 + (i + 0.5 + walk * 0.4) / 9 * (w - 22), y + 15, s, !this.still && Math.abs(Math.cos(t * (0.2 + s * 0.3) + s * 40)) > 0.5 && Math.floor(t * 5 + i) % 2); } return; }
      const n = u.type === 'mall' ? 8 : u.type === 'pedway' ? 5 : U.kind === 'office' ? Math.min(6, Math.ceil(U.pop * 0.5)) : U.kind === 'deck' ? 9 : u.type === 'blues' ? 6 : CROWD[u.type] ? CROWD[u.type] : u.type === 'pool' || u.type === 'skylobby' ? 3 : U.kind === 'service' ? 2 : U.kind === 'shop' ? 2 : 1 + (u.id % 2);
      for (let i = 0; i < n; i++) { const s = hash(u.id * 31 + i * 7 + floor * 400); if (u.type === 'mall' && floor && (i + 0.5) / n > 0.3 && (i + 0.5) / n < 0.7) continue; if (u.type === 'pool' && i) { const q = 18 + ((s * w + t * 6) % (w - 40)); this.x.fillStyle = '#d9a06f'; this.x.fillRect(px + q, y + 15, 4, 3); continue; }
        const desk = U.kind === 'office', walk = Math.sin(t * (0.25 + s * 0.3) + s * 40), at = desk ? 3 + ((i + 0.2) / n) * (w - 12) : 5 + (i + 0.5 + walk * 0.45) / n * (w - 14); const moving = !desk && Math.abs(Math.cos(t * (0.25 + s * 0.3) + s * 40)) > 0.35 && Math.floor(t * 5 + s * 9) % 2; A.person(this.x, px + at, y + (desk ? 20 : 23), s, moving, desk); }
    }
    shaft(e, x, R, f0, f1, t) {
      const px = e.c * CW, a = Math.max(e.f0, f0), b = Math.min(e.f1, f1), g = this.g, wait = g.shaftWait.get(e.id) || 0, col = wait < 34 ? '#46c98b' : wait < 52 ? '#f2b632' : '#ec4a4a';
      const tall = b >= a ? top(a) + FH - top(b) : 0; if (b >= a) { R(px, top(b), 32, tall, '#12132a'); R(px + 4, top(b), 3, tall, '#1c1e3a'); R(px + 19, top(b), 3, tall, '#1c1e3a'); R(px, top(b), 2, tall, e.kind === 'express' ? '#8fd0ee' : '#c9a56a'); R(px + 30, top(b), 2, tall, e.kind === 'express' ? '#8fd0ee' : '#c9a56a'); R(px + 15, top(b), 2, tall, '#2a303b'); R(px + 8, top(b), 1, tall, '#333b48'); R(px + 23, top(b), 1, tall, '#333b48');
        for (let f = a; f <= b; f++) { const s = g.stops(e, f); R(px + 2, top(f) + 23, 28, 3, s ? '#4a5260' : '#1e242e'); if (s && e.kind === 'express') R(px + 13, top(f) + 10, 6, 6, '#8fd0ee'); } }
      const span = e.f1 - e.f0, n = e.cars - (e.broken ? 1 : 0);
      for (let i = 0; i < n; i++) { const sp = (e.kind === 'express' ? 9 : 3.2) / Math.max(1, span), k = ((this.still ? 0 : t * sp) + hash(e.id * 17 + i) * 2 + i * 2 / e.cars) % 2, raw = (k < 1 ? k : 2 - k) * span, whole = Math.floor(raw), fr = raw - whole, pos = e.f0 + (e.kind === 'express' ? raw : whole + clamp(fr * 2 - 0.5, 0, 1)); if (pos < f0 - 1 || pos > f1 + 1) continue; const cy = (pos >= 1 ? -pos * FH : pos <= 0 ? GAP - pos * FH : GAP - pos * (GAP + FH)) + 4, cx = px + 2 + (i % 2) * 15; x.drawImage(A.sprite('cab', 13, 20, p => { p(0, 0, 13, 20, '#16131f'); p(1, 1, 11, 18, '#8d96ae'); p(1, 1, 11, 1, '#e3e9f6'); p(1, 1, 1, 18, '#c3cbdc'); p(2, 3, 9, 14, '#ffd98a'); p(2, 3, 9, 3, '#fff3c4'); p(2, 13, 9, 4, '#d99f56'); p(1, 17, 11, 2, '#5a6280'); }), cx, cy); if (hash(e.id + i + Math.floor(t / 7)) < clamp(wait / 60, 0.2, 1)) A.person(x, cx + 5, cy + 19, hash(i * 77 + e.id + Math.floor(t / 7))); }
      if (e.f1 !== b) return; const yt = top(e.f1); R(px + 2, yt + 1, 28, 4, col); if (e.broken) { R(px + 9, yt + 8, 14, 12, '#f2b632'); R(px + 15, yt + 10, 2, 5, '#111'); R(px + 15, yt + 17, 2, 2, '#111'); }
    }
    /* Behind the tower: elevated tracks and an L train. */
    back(R, l, r, t, night, winter) {
      const x = this.x, k = (t * 62) % 2600 - 700; if (!this.still) for (let i = 0; i < 4; i++) { const a = k + i * 92; if (a < r && a + 94 > l) x.drawImage(A.train(night > 0.4), Math.round(a), -91); }
      const c = A.sprite('track', 96, 62, (p, q) => { for (const [a, b] of [[30, 6]]) { p(a, 14, b, 48, '#5b4a58'); p(a, 14, 1, 48, '#93808a'); p(a + b - 1, 14, 1, 48, '#2a2136'); for (let j = 18; j < 60; j += 8) p(a + 2, j, 2, 4, '#3a2e44'); p(a - 3, 58, b + 6, 4, '#7d7480'); for (let j = 0; j < 9; j++) { p(a - 2 - j, 22 - j, 3, 2, '#4a3c4c'); p(a + b - 1 + j, 22 - j, 3, 2, '#4a3c4c'); } } p(0, 4, 96, 9, '#5b4a58'); p(0, 4, 96, 1, '#a8949c'); p(0, 12, 96, 1, '#2a2136'); for (let i = 0; i < 96; i += 8) { p(i, 5, 1, 7, '#3a2e44'); p(i + 4, 8, 1, 1, '#a8949c'); p(i, 1, 5, 3, '#6b4a3a'); } p(0, 0, 96, 1, '#c3cbdc'); dither96(q); });
      function dither96(q) { A.dither(q, 0, 8, 96, 4, '#3a2e44', 0.2, 0.7); } for (let a = Math.floor(l / 96) * 96; a < r; a += 96) x.drawImage(c, a, -61); if (winter) R(l, -62, r - l, 2, '#f4f8ff');
    }
    /* Street level: sidewalk, river, trees, walkers, traffic. */
    front(R, l, r, t, night, winter, month) {
      const TW = this.T.width * CW, x = this.x, rv = TW + 210, rw = 256, green = month === 2, still = this.still ? 0 : t;
      const road = A.sprite('road' + winter, 64, 120, (p, q) => { const w = winter ? '#e6edf8' : '#a9a7b0'; p(0, 0, 64, 6, w); p(0, 0, 64, 1, winter ? '#fff' : '#d6d3d8'); for (let i = 0; i < 64; i += 16) p(i, 1, 1, 5, winter ? '#c3d0e6' : '#7c7a8a'); p(0, 6, 64, 2, '#6d6b7c'); p(0, 8, 64, 18, '#3d3d52'); A.dither(q, 0, 8, 64, 18, '#2c2c42', 0.45, 0.1); p(4, 16, 18, 2, '#ecc04e'); p(36, 16, 18, 2, '#ecc04e'); p(4, 17, 18, 1, '#b8863a'); p(36, 17, 18, 1, '#b8863a'); p(0, 26, 64, 4, '#7c7a8a'); p(0, 26, 64, 1, '#b3b0bc'); p(0, 30, 64, 90, '#4a3436'); A.dither(q, 0, 30, 64, 90, '#2f2230', 0.15, 0.95); for (let i = 0; i < 12; i++) { const a = Math.floor(hash(i + 5) * 56), b = 38 + Math.floor(hash(i + 25) * 70); p(a, b, 6, 3, '#6d5350'); p(a, b, 6, 1, '#94766a'); } });
      for (let a = Math.floor(l / 64) * 64; a < r; a += 64) x.drawImage(road, a, 0); R(l, 120, r - l, 900, '#2f2230');
      // river
      const water = A.sprite('water' + green + (night > 0.5), 64, 64, (p, q) => { const C = green ? ['#3fc45c', '#1f8f49', '#c6f7b8'] : night > 0.5 ? ['#24406e', '#141f48', '#e8b56a'] : ['#3d93b8', '#235f92', '#bfeaf2']; p(0, 0, 64, 64, C[0]); A.dither(q, 0, 0, 64, 64, C[1], 0, 1); for (let i = 0; i < 26; i++) p(Math.floor(hash(i + 300) * 56), Math.floor(hash(i + 400) * 60), 3 + i % 6, 1, i % 3 ? A.tone(C[0], 1.25) : C[2]); });
      x.save(); x.beginPath(); x.rect(rv, 1, rw, 63); x.clip(); const drift = Math.floor(still * 6) % 64; for (let a = -64; a < rw; a += 64) { x.drawImage(water, 0, 0, 64, 20, rv + a + drift, 1, 64, 20); x.drawImage(water, 0, 20, 64, 44, rv + a + 64 - drift, 21, 64, 44); } x.restore();
      const wall = A.sprite('quay', 10, 74, p => { p(0, 0, 10, 74, '#8f8794'); p(0, 0, 10, 2, '#d6d3d8'); p(0, 0, 1, 74, '#c3bcc6'); p(9, 0, 1, 74, '#4a4258'); for (let j = 8; j < 74; j += 8) { p(0, j, 10, 1, '#5d5468'); p(j % 16 ? 3 : 6, j, 1, 8, '#5d5468'); } }); x.drawImage(wall, rv - 10, -8); x.drawImage(wall, rv + rw, -8);
      const boat = A.sprite('boat', 76, 34, p => { p(2, 18, 72, 5, '#f4f1e8'); p(2, 18, 72, 1, '#fff'); p(4, 23, 68, 4, '#24407a'); p(7, 27, 62, 3, '#c8322b'); p(4, 26, 68, 1, '#152450'); p(14, 9, 44, 9, '#f4f1e8'); p(14, 16, 44, 2, '#c3bcc6'); for (let i = 17; i < 55; i += 8) { p(i, 11, 6, 4, '#26355c'); p(i, 11, 6, 1, '#8fc6e8'); } p(12, 7, 48, 2, '#24407a'); p(12, 7, 48, 1, '#6fa4ea'); p(63, 6, 1, 12, '#6d6b7c'); p(64, 6, 7, 2, '#8fd0ee'); p(64, 8, 7, 1, '#e8303f'); }, '#16131f');
      const bx = Math.round(rv + 26 + (Math.sin(still * 0.08) + 1) * 70); for (let i = 0; i < 5; i++) A.person(x, bx + 17 + i * 8, -13, hash(i + 40)); x.drawImage(boat, bx, -21);
      const leaf = i => month >= 8 && month <= 10 ? ['#d9702c', '#e6a432', '#b8402e'][i % 3] : month === 2 ? '#9fb868' : '#4a9a48'; [-190, -130, -62, TW + 50, TW + 118, TW + 172].forEach((c, i) => x.drawImage(A.tree(winter ? '#5a3d2c' : leaf(i), winter), c - 16, -46));
      for (const c of [-98, -24, TW + 22, TW + 88]) { const on = night > 0.4; if (on) { x.fillStyle = 'rgba(255,214,120,.09)'; for (let j = 0; j < 4; j++) x.fillRect(c - 8 - j * 6, -34 + j * 9, 20 + j * 12, 9); } x.drawImage(A.sprite('lamp' + on, 12, 42, p => { p(5, 9, 2, 32, '#2b3a4c'); p(5, 9, 1, 32, '#6f86a0'); p(3, 38, 6, 3, '#2b3a4c'); p(2, 2, 8, 6, on ? '#ffe28a' : '#d6e2ee'); p(4, 3, 4, 3, on ? '#fffbe0' : '#fff'); p(3, 1, 6, 1, '#2b3a4c'); p(3, 8, 6, 1, '#2b3a4c'); }, '#16131f'), c - 5, -40); }
      for (let i = 0; i < 16; i++) { const s = hash(i + 200), dir = i % 2 ? 1 : -1, span = TW + 420, p = ((s * span + dir * still * (9 + s * 9)) % span + span) % span - 210; A.person(x, p, 4, s, !this.still && Math.floor(t * 5 + i) % 2); }
      for (let i = 0; i < 5; i++) { const s = hash(i + 60), dir = i % 2 ? 1 : -1, span = TW + 900, p = Math.round(((s * span + dir * still * (55 + s * 30)) % span + span) % span - 660), y = i % 2 ? 18 : 9; if (p > rv - 56) continue; x.drawImage(A.car(i === 0 ? '#f2bd35' : ['#c23a3a', '#3b6fc0', '#d9d9e6', '#2f7d62'][i - 1], dir, i === 0), p, y - 11); if (night > 0.4) { x.fillStyle = 'rgba(255,240,170,.2)'; for (let j = 0; j < 4; j++) x.fillRect(dir > 0 ? p + 42 + j * 7 : p - 5 - j * 7, y - 3 - j, 7, 3 + j * 2); } }
    }
    /* Small map of the whole tower. */
    map(cv) {
      const T = this.T, x = cv.getContext('2d'), h = cv.height, w = cv.width, s = h / (T.floors + T.below), k = w / T.width, C = { homes: '#6fb1d8', office: '#d9b45c', shop: '#d9604f', hotel: '#b58ad0', deck: '#fff', service: '#6fc79a' }; x.clearRect(0, 0, w, h);
      const row = f => (T.floors - f) * s, street = row(0);
      for (let f = 1 - T.below; f <= T.floors; f++) { const [a, z] = T.span(f); x.fillStyle = f < 1 ? '#4a3a40' : '#3a4350'; x.fillRect(a * k, row(f), (z - a) * k, Math.ceil(s)); }
      for (const u of this.g.s.units) { const n = UNITS[u.type].h || 1; x.fillStyle = C[UNITS[u.type].kind]; x.globalAlpha = u.occ || UNITS[u.type].kind === 'service' ? 1 : 0.4; x.fillRect(u.c * k, row(u.f + n - 1), UNITS[u.type].w * k, Math.max(1, s * n - 0.4)); } x.globalAlpha = 1;
      for (const e of this.g.s.shafts) { x.fillStyle = '#0c1119'; x.fillRect(e.c * k, row(e.f1), 2 * k, (e.f1 - e.f0 + 1) * s); }
      for (const f in this.needs || {}) { x.fillStyle = this.needs[f] < 1 ? '#b98f35' : '#ffc53d'; x.fillRect(0, row(+f), 5, Math.max(1, s)); x.fillRect(w - 5, row(+f), 5, Math.max(1, s)); }
      x.fillStyle = '#a5b8c8'; x.fillRect(0, street - 1, w, 2);
      const at = y => street + (y < 0 ? y : Math.max(0, y - GAP)) / FH * s, H = this.H / this.d / this.cam.z, hi = at(this.cam.y - H / 2), bot = at(this.cam.y + H / 2); x.strokeStyle = '#fff'; x.lineWidth = 2; x.strokeRect(1, Math.max(1, hi), w - 2, Math.min(h - 1, bot) - Math.max(1, hi));
    }
    /* The height in the world for a point on the map, 0 at its top to 1 at its foot. */
    mapY(k) { const f = this.T.floors - k * (this.T.floors + this.T.below); return f > 0 ? -f * FH : GAP - f * FH; }
    /* Starts an Easter egg. */
    play(kind) { if (!this.still || kind === 'dog') this.egg = CT.Eggs.start(this, kind); }
  }
  CT.View = View;
})(globalThis);
