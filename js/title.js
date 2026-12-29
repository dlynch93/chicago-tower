/* The title screen: a 16-bit poster of the skyline at dusk, with a hand-drawn logo. */
(function (root) {
  'use strict';
  const CT = root.CT, A = CT.Art, { hash, canvas, dither, tone } = A, INK = '#120d1f';
  /* The logo is drawn in a 340-wide space. Each letter is centre lines on a 64 by 100 grid, traced with a slanted broad nib. */
  const C = [[53, 38], [53, 21], [43, 12], [22, 12], [12, 22], [12, 78], [22, 88], [43, 88], [53, 79]];
  const L = {
    C: [[[...C, [53, 62]]], 64], H: [[[[12, 0], [12, 100]], [[52, 0], [52, 100]], [[12, 52], [52, 52]]], 64], I: [null, 42], A: [[[[12, 100], [12, 25], [25, 12], [39, 12], [52, 25], [52, 100]], [[12, 64], [52, 64]]], 64],
    G: [[[...C, [53, 56], [34, 56]]], 64], O: [[[[32, 12], [42, 12], [52, 22], [52, 78], [42, 88], [22, 88], [12, 78], [12, 22], [22, 12], [33, 12]]], 64], T: [[[[0, 12], [64, 12]], [[32, 12], [32, 100]]], 64],
    W: [[[[12, 0], [12, 78], [22, 88], [33, 88], [42, 78], [42, 30]], [[42, 78], [51, 88], [62, 88], [72, 78], [72, 0]]], 84], E: [[[[54, 12], [12, 12], [12, 88], [54, 88]], [[12, 50], [47, 50]]], 58], R: [[[[12, 100], [12, 12], [43, 12], [52, 21], [52, 45], [43, 54], [12, 54]], [[32, 54], [54, 100]]], 66],
  };
  const NIB = [[-7, 3], [4, -5], [7, -3], [-4, 5]], SEARS = [[-3, 106], [-3, 52], [3, 52], [3, 24], [10, 24], [10, -6], [32, -6], [32, 32], [39, 32], [39, 52], [45, 52], [45, 106]];
  // letter sizes and drops are uneven on purpose: [scale x, scale y, drop]
  const WORDS = [['CHICAGO', 8, 39, [[1.36, 1.42, 12], [1, 1.02, -2], [1, 1.12, 2], [1, 0.98, 0], [1.04, 1.06, -5], [1, 1.04, 2], [1.2, 1.24, -8]], [32, 72]], ['TOWER', 60, 121, [[1.32, 1.22, 4], [1, 1, 4], [1.06, 1.12, 0], [1, 1, 2], [1.36, 1.42, 14]], [119, 76]]]; // last pair: where the gold fade starts, and its height
  function logo(width) {
    const W = Math.round(width), s = W / 340, H = Math.round(218 * s), k = 0.545, out = canvas(W, H), o = out.getContext('2d');
    const bend = (x, y) => [(x - (y - 101) * 0.14) * s, (y - (x - 170) * 0.1) * s];
    const solid = fn => { const c = canvas(W, H), x = c.getContext('2d'); x.fillStyle = '#fff'; fn(x); const d = x.getImageData(0, 0, W, H); for (let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] > 120 ? 255 : 0; x.putImageData(d, 0, 0); return c; };
    const poly = (x, pts) => { x.beginPath(); pts.forEach(p => x.lineTo(p[0], p[1])); x.fill(); };
    const trace = (x, line) => { for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2); for (let j = 0; j <= n; j++) poly(x, NIB.map(q => [a[0] + (b[0] - a[0]) * j / n + q[0] * s, a[1] + (b[1] - a[1]) * j / n + q[1] * s])); } };
    const dye = (m, col) => { const c = canvas(W, H), x = c.getContext('2d'); x.drawImage(m, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, W, H); return c; };
    const grow = (m, r) => { const c = canvas(W, H), x = c.getContext('2d'); for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.abs(i) + Math.abs(j) <= r * 1.5) x.drawImage(m, i, j); return c; };
    // cream above, gold to orange below, split along the slant of the word
    const gild = p => { const c = dye(p, '#fff6dc'), x = c.getContext('2d'), [top, h] = p.fade, n = Math.max(3, Math.round(h * 0.5 * s)), m = Math.max(2, Math.round(n * 0.45)); x.globalCompositeOperation = 'source-atop'; for (let i = 0; i < W; i += 4) { const y = Math.round((top + h * 0.5) * s - (i - 170 * s) * 0.1); dither(x, i, y, 4, n, '#ffc247', 0.3, 1.3); dither(x, i, y + n, 4, H, '#ffc247', 1, 1); dither(x, i, y + n - m, 4, m, '#f57a3a', 0.05, 0.8); dither(x, i, y + n, 4, H, '#f57a3a', 0.8, 0.8); } return c; };
    const parts = [];
    for (const [text, x0, y0, sizes, fade] of WORDS) { let a = 0; [...text].forEach((ch, n) => { const [sx, sy, dy] = sizes[n], [lines, w] = L[ch], at = ([u, v]) => bend(x0 + (a + u * sx) * k, y0 + (50 + dy + (v - 50) * sy) * k); parts.push(solid(x => { if (lines) return lines.forEach(l => trace(x, l.map(at))); poly(x, SEARS.map(at)); const t = Math.max(4, 1.7 / (s * k)); for (const m of [16, 26]) poly(x, [[m - t / 2, -36], [m + t / 2, -36], [m + t / 2, 0], [m - t / 2, 0]].map(at)); })); parts[parts.length - 1].fade = fade; a += w * sx + 15; }); }
    parts.push(solid(x => trace(x, [bend(66, 196), bend(222, 196)]))); // the slash underneath
    parts[parts.length - 1].fade = [186, 18];
    const big = Math.max(2, Math.round(4 * s)), small = Math.max(1, Math.round(2 * s)), depth = Math.max(3, Math.round(7 * s));
    for (let i = 0; i < 900 * s; i++) { const a = hash(i) * 6.28, r = Math.sqrt(hash(i + 2000)) * 1.1; o.fillStyle = i % 5 ? '#e8112d' : '#ff5a4a'; const z = hash(i + 4000) > 0.93 ? 3 : 1; o.fillRect(Math.round((170 + Math.cos(a) * r * 162) * s), Math.round((110 + Math.sin(a) * r * 84) * s), z, z); }
    const back = grow(solid(x => parts.forEach(p => x.drawImage(p, 0, 0))), big), red = dye(back, '#c20f2b'); for (let i = depth; i > 0; i--) o.drawImage(red, i, i); o.drawImage(dye(back, INK), 0, 0);
    for (const p of parts) { o.drawImage(dye(grow(p, small), INK), 0, 0); o.drawImage(gild(p), 0, 0); }
    // flag star, in the gap beside TOWER
    const R = 20 * s, [sx, sy] = [31 * s, 178 * s], star = solid(x => A.flagStar(x, sx, sy, R, '#fff')), edge = dye(grow(star, big), INK); for (let i = Math.ceil(depth / 2); i >= 0; i--) o.drawImage(edge, i, i); const face = dye(star, '#e8112d'), f = face.getContext('2d'); f.globalCompositeOperation = 'source-atop'; dither(f, Math.round(sx - R), Math.round(sy), Math.ceil(R * 2), Math.ceil(R), '#8f1033', 0.1, 0.9); o.drawImage(face, 0, 0);
    return out;
  }

  /* A finished tower at poster scale. One pixel is one pixel. */
  function tower(id, H) {
    const T = CT.TOWERS[id], wide = { tribune: 1.12, hancock: 1.22, sears: 1.42 }[id], k = H / (T.floors * 26), U = 16 * k * wide, ant = Math.round(id === 'tribune' ? H * 0.16 : H * 0.19), pad = 10, W = Math.ceil(T.width * U) + pad * 2, c = canvas(W, H + ant), x = c.getContext('2d'), lit = canvas(W, H + ant), l = lit.getContext('2d'), wins = [];
    const p = (a, b, d, e, col, q) => { (q || x).fillStyle = col; (q || x).fillRect(Math.round(a), Math.round(b), Math.max(1, Math.round(d)), Math.max(1, Math.round(e))); };
    const C = { sears: ['#1d1b33', '#34304f', '#100e20'], hancock: ['#251c2b', '#443445', '#130f1b'], tribune: ['#b89a80', '#ecd2a6', '#6a5069'] }[id];
    const edge = f => { if (id === 'hancock') { const q = f / 100 * 6.06; return [pad + q * U, pad + (30 - q) * U]; } const [a, z] = T.span(Math.min(T.floors, Math.max(1, Math.ceil(f)))); return [pad + a * U, pad + z * U]; };
    for (let y = 0; y < H; y++) { const f = (H - y) / H * T.floors, [a, z] = edge(f).map(Math.round), yy = y + ant, w = z - a; p(a, yy, w, 1, C[0]); p(a, yy, Math.max(1, w * 0.16), 1, C[1]); dither(x, a + Math.round(w * 0.16), yy, Math.round(w * 0.14), 1, C[1], 0.45, 0.45); p(z - w * 0.24, yy, w * 0.24, 1, C[2]); dither(x, z - Math.round(w * 0.42), yy, Math.round(w * 0.18), 1, C[2], 0.5, 0.5); p(a, yy, 1, 1, '#ff9d5c'); }
    const band = f => id === 'sears' ? (f > 28 && f < 33) || (f > 63 && f < 66.5) || (f > 87 && f < 90) || f > 104 : id === 'hancock' ? (f > 15 && f < 18) || (f > 41 && f < 44) || f > 95 : false;
    for (let y = 3; y < H - 3; y += 3) { const f = (H - y) / H * T.floors, [a, z] = edge(f).map(Math.round), yy = y + ant; if (band(f)) { p(a, yy, z - a, 2, C[2]); continue; }
      const mid = Math.round((a + z) / 2), n = Math.floor((z - a - 4) / 6); for (let i = -n; i <= n; i++) { const xx = mid + i * 3 - 1, r = hash(Math.round(y) * 97 + i * 13 + T.floors); if (xx < a + 2 || xx + 2 > z - 1) continue; p(xx, yy, 2, 1, id === 'tribune' ? '#5c4660' : tone(C[0], 0.6)); if (r < 0.46) { const col = r < 0.27 ? '#ffd166' : r < 0.37 ? '#ff9a4a' : r < 0.42 ? '#fff4cc' : '#8fd0ee'; p(xx, yy, 2, id === 'tribune' ? 2 : 1, col, l); wins.push([xx, yy, col]); } } }
    const top = ant;
    if (id === 'sears') { for (const c0 of [9.33, 18.66]) for (let y = 0; y < H; y++) { const f = (H - y) / H * T.floors, [a, z] = edge(f), q = pad + c0 * U; if (q > a + 3 && q < z - 3) p(q, y + ant, 1, 1, C[2]); } for (const f of [49.5, 65.5, 89.5, 110]) { const [a, z] = edge(f - 1), y = ant + H - f / 110 * H; p(a, y, z - a, 1, '#6a5f82'); }
      for (const q of [11, 17]) { const a = pad + q * U; p(a - 1, top - ant * 0.36, 3, ant * 0.36, '#cfc6dd'); p(a, top - ant + 2, 1, ant - 2, '#f3ecff'); p(a - 2, top - 3, 5, 3, '#34304f'); } }
    else if (id === 'hancock') { const X = (f, s) => { const [a, z] = edge(f); return s ? z - 1 : a; }, line = (x0, y0, x1, y1) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 0; i <= n; i++) { const a = x0 + (x1 - x0) * i / n, b = y0 + (y1 - y0) * i / n; p(a, b, 2, 1, '#7a6472'); l.clearRect(Math.round(a) - 1, Math.round(b), 4, 1); } }, Y = f => ant + H - 1 - f / 100 * H; for (const [a, b] of [[0, 18], [18, 36], [36, 54], [54, 72], [72, 90]]) { line(X(a, 0), Y(a), X(b, 1), Y(b)); line(X(a, 1), Y(a), X(b, 0), Y(b)); line(X(b, 0), Y(b), X(b, 1), Y(b)); }
      const [a, z] = edge(100); p(a, top, z - a, 1, '#8a7484'); p(a + 5, top - 4, z - a - 10, 4, '#2c2231'); for (const q of [a + (z - a) * 0.27, a + (z - a) * 0.7]) { for (let i = 0; i < ant - 5; i += 1) p(q, top - 5 - i, i < ant * 0.5 ? 2 : 1, 1, Math.floor(i / 5) % 2 ? '#fff4e4' : '#e0453c'); } }
    else { const X = q => pad + q * U, Y = f => ant + H - f / 36 * H, pin = (a, b, h) => { p(a - 1, b - h, 3, h, C[0]); p(a - 1, b - h, 1, h, C[1]); p(a, b - h - 3, 1, 3, C[1]); }; for (const q of [2, 6, 10, 14, 18]) p(X(q), Y(q === 2 || q === 18 ? 25 : 36), 1, H * (q === 2 || q === 18 ? 25 : 36) / 36, C[1]); for (const f of [5, 25, 31, 36]) { const [a, z] = edge(f - 1); p(a, Y(f), z - a, 1, '#fff0c8'); }
      for (const s of [0, 1]) { const o2 = X(s ? 18 : 2) - (s ? 2 : 0), i2 = X(s ? 15 : 5); pin(o2 + (s ? 0 : 1), Y(25), H * 0.07); pin(X(s ? 20 : 0) - (s ? 2 : -1), Y(5), H * 0.03); pin(X(s ? 15 : 5), Y(31), H * 0.05); for (const g of [0.03, 0.08]) for (let i = 0; i <= 14; i++) { const u = i / 14; p(o2 + (i2 - o2) * u, Y(25) - H * g - Math.sin(u * Math.PI / 2) * H * 0.06, 1, 2, C[1]); } } for (let q = 7; q <= 13; q += 1.5) pin(X(q), Y(36), H * 0.03); p(X(9.2), top - H * 0.06, U * 1.6, H * 0.06, C[0]); p(X(10), top - ant + 1, 1, ant, '#f3ecff'); }
    return { c: A.outline(c, INK), lit, wins, w: W, h: H + ant, ant, tips: id === 'sears' ? [11, 17].map(q => Math.round(pad + q * U)) : id === 'hancock' ? [0.27, 0.7].map(q => { const [a, z] = edge(100); return Math.round(a + (z - a) * q); }) : [] };
  }

  class Title {
    constructor(cv) { this.cv = cv; this.towers = new Map(); this.city = A.strip(8, 880, 84, false); this.cityFar = A.strip(3, 940, 140, false); }
    /* Sizes everything; returns how tall the logo is, in CSS pixels, so the page text can sit under it. */
    layout(opt) {
      const iw = opt.w || innerWidth, ih = opt.h || innerHeight, px = this.px = iw >= 1700 ? 3 : 2, W = this.W = Math.ceil(iw / px), H = this.H = Math.ceil(ih / px), narrow = iw <= 760, low = ih <= 560, bay = this.bay = low ? 14 : 30; this.cv.width = W; this.cv.height = H; this.g = Math.max(60, H - Math.round(opt.card / px) - bay); this.narrow = narrow;
      const g = this.g, lw = opt.logo || Math.round(Math.min(narrow ? W * 0.94 : W * 0.44, 620 / px * (px > 2 ? 1.2 : 1), narrow ? g * 0.62 : low ? g : (g * 0.64 - 23) / 0.641)); if (!this.logo || this.logo.width !== lw) this.logo = logo(lw);
      this.lx = narrow ? Math.round((W - lw) / 2) : Math.round(W * 0.022); this.ly = narrow ? 4 : 5; this.cx = (opt.cx || (narrow ? [0.17, 0.5, 0.83] : [0.22, 0.6, 0.85])).map(v => Math.round(v * W));
      const room = g - (narrow ? this.ly + this.logo.height * 0.93 + 22 : 8), sears = Math.min(Math.round(room / 1.19), narrow ? 999 : Math.round(W * 0.62)); this.hs = { sears, hancock: Math.round(sears * 0.8), tribune: Math.round(sears * 0.38) };
      const b = this.base = canvas(W, H), x = b.getContext('2d'), sky = A.skyStrip(g, [[0, '#120f38'], [0.32, '#3a1f6b'], [0.58, '#a5306f'], [0.78, '#f0593e'], [0.92, '#ffa63d'], [1, '#ffe07a']], 15); x.fillStyle = x.createPattern(sky, 'repeat'); x.fillRect(0, 0, W, g);
      for (let i = 0; i < 90; i++) { x.fillStyle = i % 3 ? '#cdb8ff' : '#fff'; x.fillRect(Math.floor(hash(i * 3) * W), Math.floor(hash(i * 5) * g * 0.42), 1, 1); }
      const sun = Math.round(Math.min(W * 0.13, g * 0.27)), sx = Math.round(W * (narrow ? 0.33 : 0.41)), sy = g - Math.round(sun * 0.86); for (let j = -sun - 14; j <= sun; j++) for (let i = -sun - 14; i <= sun + 14; i++) { const d = Math.hypot(i, j), X = sx + i, Y = sy + j; if (Y >= g || Y < 0) continue; const q = A.BAYER[(Y & 3) * 4 + (X & 3)] / 16; if (d <= sun) { x.fillStyle = (j / sun + 1) / 2 > q * 0.7 + 0.2 ? '#ffd75a' : '#fff4bd'; x.fillRect(X, Y, 1, 1); } else if (q < 0.55 * (1 - (d - sun) / 14)) { x.fillStyle = '#ffd75a'; x.fillRect(X, Y, 1, 1); } }
      // long flat dusk clouds
      for (let i = 0; i < 11; i++) { const y = Math.round(g * (0.3 + hash(i * 8) * 0.52)), w = 50 + hash(i * 6) * 110, a = Math.round(hash(i * 12) * (W + 60) - 60); for (let j = 0; j < 5; j++) { const ww = Math.round(w * [0.35, 0.7, 1, 0.8, 0.4][j]), xx = a + Math.round(hash(i * 4 + j) * w * 0.25); x.fillStyle = j < 2 ? '#ff8d5c' : y < g * 0.5 ? '#5b2673' : '#b03a68'; x.fillRect(xx, y + j, ww, 1); } }
      const tint = (s, col) => { const c = canvas(s.w, s.h), q = c.getContext('2d'); q.drawImage(s.m, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = col; q.fillRect(0, 0, s.w, s.h); q.globalCompositeOperation = 'source-over'; q.drawImage(s.sh, 0, 0); q.drawImage(s.l, 0, 0); return c; };
      const f = tint(this.cityFar, '#7d2f6c'), n = tint(this.city, '#3d2158'); for (let a = 0; a < W; a += f.width) x.drawImage(f, a, g - Math.round(Math.min(140, g * 0.42)), f.width, Math.round(Math.min(140, g * 0.42))); for (let a = -140; a < W; a += n.width) x.drawImage(n, a, g - 60);
      this.order = ['tribune', 'hancock', 'sears']; this.pickKey = ''; this.opt = opt; return { logoBottom: (this.ly + this.logo.height) * px, cols: narrow ? '1fr 1fr 1fr' : '41fr 34fr 25fr' };
    }
    draw(t, chosen) {
      if (!this.base) return; const x = this.cv.getContext('2d'), { W, H, g, bay } = this; x.imageSmoothingEnabled = false; x.drawImage(this.base, 0, 0);
      const i0 = this.order.indexOf(chosen), cx = this.cx[i0];
      // searchlights sweep from the chosen tower
      for (const s of [-1, 1]) { const a = s * (0.32 + 0.16 * Math.sin(t * 0.5 + s)), len = g * 1.1; x.save(); x.beginPath(); x.moveTo(cx + s * 26 - 2, g); x.lineTo(cx + s * 26 + Math.sin(a - 0.045) * len, g - Math.cos(a - 0.045) * len); x.lineTo(cx + s * 26 + Math.sin(a + 0.045) * len, g - Math.cos(a + 0.045) * len); x.lineTo(cx + s * 26 + 2, g); x.clip(); if (!this.beam) this.beam = A.sprite('beam', 4, 4, (p, q) => dither(q, 0, 0, 4, 4, '#fff1b8', 0.25, 0.25)); x.fillStyle = x.createPattern(this.beam, 'repeat'); x.fillRect(0, 0, W, g); x.restore(); }
      this.order.forEach((id, i) => { const key = id + this.hs[id]; let T = this.towers.get(key); if (!T) { T = tower(id, Math.max(20, this.hs[id])); this.towers.set(key, T); } const a = this.cx[i] - (T.w >> 1), b = g - T.h; x.drawImage(T.c, a, b); x.globalAlpha = id === chosen ? 1 : 0.62; x.drawImage(T.lit, a, b); x.globalAlpha = 1; const n = T.wins.length; for (let k = 0; k < 14; k++) { const q = T.wins[Math.floor(hash(k * 71 + Math.floor(t / 1.6 + k * 0.37) * 13 + i) * n)]; if (q) { x.fillStyle = k % 2 ? '#1d1b33' : '#fff4cc'; x.fillRect(a + q[0], b + q[1], 2, 1); } } if ((t + i * 0.5) % 1.8 < 0.9) for (const q of T.tips) { x.fillStyle = '#ff3b4e'; x.fillRect(a + q - 1, b + 1, 3, 2); x.fillStyle = '#ffd0c8'; x.fillRect(a + q, b + 1, 1, 1); } });
      // L tracks and train in front of the city
      const ty = g - 14; x.fillStyle = '#1f1430'; x.fillRect(0, ty, W, 3); x.fillStyle = '#ff9d5c'; x.fillRect(0, ty, W, 1); x.fillStyle = '#1f1430'; for (let a = 8; a < W; a += 26) { x.fillRect(a, ty, 3, 14); x.fillRect(a - 3, ty + 3, 9, 1); } const tr = Math.round((t * 46) % (W + 520)) - 260; for (let k = 0; k < 5; k++) { const a = tr + k * 41; x.fillStyle = INK; x.fillRect(a - 1, ty - 11, 41, 11); x.fillStyle = '#b9b3cf'; x.fillRect(a, ty - 10, 39, 8); x.fillStyle = '#f3ecff'; x.fillRect(a, ty - 10, 39, 1); x.fillStyle = '#2c63b8'; x.fillRect(a, ty - 4, 39, 2); x.fillStyle = '#ffe08a'; for (let j = 3; j < 36; j += 6) x.fillRect(a + j, ty - 8, 4, 3); }
      // river: the scene above, mirrored, squeezed and rippled
      x.fillStyle = INK; x.fillRect(0, g, W, H - g); for (let j = 0; j < bay; j++) { const src = g - 1 - Math.floor(j * 3.4), sh = Math.round(Math.sin(j * 0.9 + t * 2.2) * (1 + j * 0.09)); if (src >= 0) x.drawImage(this.cv, 0, src, W, 1, sh, g + j, W, 1); } x.fillStyle = 'rgba(26,16,64,.42)'; x.fillRect(0, g, W, bay); for (let i = 0; i < 40; i++) { const j = Math.floor(hash(i * 3) * bay), w = 3 + Math.floor(hash(i) * 9); x.fillStyle = i % 3 ? '#ff8d5c' : '#ffe08a'; if (Math.sin(t * 1.5 + i) > 0) x.fillRect(Math.floor((hash(i * 7) * W + t * (i % 5)) % W), g + j, w, 1); } x.fillStyle = '#ffb35c'; x.fillRect(0, g, W, 1);
      x.drawImage(this.logo, this.lx, this.ly);
    }
  }
  CT.Title = Title;
})(globalThis);
