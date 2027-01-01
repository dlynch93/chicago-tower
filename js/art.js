/* Pixel art, all drawn in code. World units: one cell is 16 wide, one floor is 26 tall, y goes up as negative. */
(function (root) {
  'use strict';
  const CT = root.CT, CW = 16, FH = 26, GAP = 32; // GAP: the street, between floor 1 and level B1
  /* Top edge of a floor in world units, and the floor at a height. */
  const top = f => f > 0 ? -f * FH : GAP - f * FH, floorAt = y => y < 0 ? Math.floor(-y / FH) + 1 : y < GAP ? (y < GAP / 2 ? 1 : 0) : -Math.floor((y - GAP) / FH);
  const hash = n => { n = Math.imul(n ^ 0x5bd1e995, 0x27d4eb2d); n ^= n >>> 15; n = Math.imul(n, 0x85ebca6b); return ((n ^ (n >>> 13)) >>> 0) / 4294967296; };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };
  const SHIRT = ['#c8483c', '#3d6fa8', '#e0b04a', '#4d8f6a', '#8a5a9c', '#d9d4c7', '#2f3b52', '#d77a4a'], SKIN = ['#f1c9a5', '#d9a06f', '#a86f45', '#70482f'], HAIR = ['#2b1d16', '#5a3820', '#1a1a1e', '#a9793f', '#8d8d92'];

  /* ---------- 16-bit helpers: color ramps, ordered dither, outlines ---------- */
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], ramps = new Map();
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  /* k below 1 darkens toward cool blue, above 1 lightens toward warm white */
  function tone(h, k) { if (h.length === 4) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3]; const id = h + k; let c = ramps.get(id); if (c) return c; const to = k < 1 ? [20, 16, 44] : [255, 244, 214], t = k < 1 ? 1 - k : k - 1; c = '#' + rgb(h).map((v, i) => Math.round(v + (to[i] - v) * t).toString(16).padStart(2, '0')).join(''); ramps.set(id, c); return c; }
  /* Fills with b over a; amount runs from t0 at the top to t1 at the bottom. */
  function dither(x, X, Y, w, h, col, t0, t1) { x.fillStyle = col; for (let j = 0; j < h; j++) { const t = (t0 + (t1 - t0) * (h > 1 ? j / (h - 1) : 0)) * 16; if (t <= 0) continue; for (let i = 0; i < w; i++) if (BAYER[((Y + j) & 3) * 4 + ((X + i) & 3)] < t) x.fillRect(X + i, Y + j, 1, 1); } }
  /* A four-pixel-wide strip of dithered sky, tiled sideways when drawn. */
  function skyStrip(h, stops, steps) {
    const c = canvas(4, h), x = c.getContext('2d'), im = x.createImageData(4, h), at = t => { let i = 0; while (i < stops.length - 2 && t > stops[i + 1][0]) i++; const [p, a] = stops[i], [q, b] = stops[i + 1], k = Math.max(0, Math.min(1, (t - p) / (q - p))), A1 = rgb(a), B = rgb(b); return A1.map((v, n) => v + (B[n] - v) * k); };
    const bands = Array.from({ length: steps + 1 }, (_, i) => at(i / steps));
    for (let j = 0; j < h; j++) { const v = j / h * steps, n = Math.floor(v), f = (v - n) * 16; for (let i = 0; i < 4; i++) { const q = bands[Math.min(steps, n + (BAYER[(j & 3) * 4 + i] < f ? 1 : 0))], o = (j * 4 + i) * 4; im.data[o] = q[0]; im.data[o + 1] = q[1]; im.data[o + 2] = q[2]; im.data[o + 3] = 255; } }
    x.putImageData(im, 0, 0); return c;
  }
  /* Adds a one-pixel dark edge around whatever is drawn. */
  function outline(c, col) { const x = c.getContext('2d'), w = c.width, h = c.height, d = x.getImageData(0, 0, w, h).data, on = (i, j) => i >= 0 && j >= 0 && i < w && j < h && d[(j * w + i) * 4 + 3] > 100; x.fillStyle = col; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!on(i, j) && (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1))) x.fillRect(i, j, 1, 1); return c; }
  const sprites = new Map(), sprite = (key, w, h, draw, edge) => { let c = sprites.get(key); if (!c) { c = canvas(w, h); const x = c.getContext('2d'); draw((a, b, d, e, col) => { x.fillStyle = col; x.fillRect(a, b, d, e); }, x); if (edge) outline(c, edge); sprites.set(key, c); } return c; };

  function person(x, px, fy, seed, step, sit) {
    const s = Math.floor(seed * 997), key = 'p' + s % 4 + s % 8 + s % 5 + s % 3 + (sit ? 's' : step ? 'w' : 'i');
    const c = sprite(key, 10, 18, p => {
      const skin = SKIN[s % 4], shirt = SHIRT[s % 8], hair = HAIR[s % 5], leg = ['#2b3352', '#4a3b34', '#3a4a5c'][s % 3], y = sit ? 3 : 1;
      p(3, y, 4, 1, tone(hair, 1.25)); p(2, y + 1, 5, 2, hair); p(3, y + 2, 4, 3, skin); p(3, y + 2, 1, 2, hair); p(6, y + 3, 1, 1, '#1a1622'); p(3, y + 4, 4, 1, tone(skin, 0.78)); if (s % 3 === 1) p(2, y + 2, 1, 4, hair);
      p(2, y + 5, 6, 5, shirt); p(3, y + 5, 3, 1, tone(shirt, 1.35)); p(2, y + 8, 6, 2, tone(shirt, 0.75)); p(7, y + 5, 1, 4, tone(shirt, 0.65)); p(2, y + 9, 1, 1, skin); p(7, y + 9, 1, 1, skin);
      if (sit) { p(3, y + 10, 5, 2, leg); return; }
      if (step) { p(2, y + 10, 2, 4, leg); p(6, y + 10, 2, 4, tone(leg, 0.7)); p(1, y + 14, 3, 1, '#1a1622'); p(6, y + 14, 3, 1, '#1a1622'); } else { p(3, y + 10, 2, 5, leg); p(5, y + 10, 2, 5, tone(leg, 0.7)); p(3, y + 15, 2, 1, '#1a1622'); p(5, y + 15, 3, 1, '#1a1622'); }
    }, '#1a1622');
    x.drawImage(c, Math.round(px) - 3, Math.round(fy) - 17);
  }

  /* Tiny capital letters, three by five; each digit is a row of pixels. */
  const FONT = { A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', J: '11152', K: '55655', L: '44447',  O: '25552', P: '65644', Q: '25573', R: '65655', S: '34216', T: '72222', U: '55557', V: '55552', X: '55255', Y: '55222', Z: '71247', '!': '22202' }, WIDE = { M: [5, 17, 27, 21, 17, 17], N: [4, 9, 13, 11, 9, 9], W: [5, 17, 17, 21, 27, 17] }; // wide ones: width, then rows
  const textWidth = text => [...text].reduce((a, ch) => a + (WIDE[ch] ? WIDE[ch][0] : 3) + 1, -1);
  function letters(p, text, x, y, col, k = 1) { for (const ch of text) { const w = WIDE[ch], n = w ? w[0] : 3, g = w ? w.slice(1) : FONT[ch] || '00000'; for (let j = 0; j < 5; j++) for (let i = 0; i < n; i++) if (g[j] >> (n - 1 - i) & 1) p(x + i * k, y + j * k, k, k, col); x += (n + 1) * k; } }

  /* ---------- rooms ---------- */
  /* An escalator rising to the right from (x, y), n units tall. */
  function steps(p, x, y, n) { for (let i = 0; i <= n; i++) { const a = Math.round(x + i * 1.15), b = y - i; p(a, b - 8, 3, 7, '#a9d3e6'); p(a, b - 1, 6, 3, '#4a5068'); p(a, b + 2, 6, 1, '#23263a'); if (i % 3 === 0) p(a, b - 1, 5, 1, '#d5dbe8'); } for (let i = 0; i <= n; i++) { const a = Math.round(x + i * 1.15), b = y - i; p(a, b - 10, 3, 2, '#d8344a'); } }
  const ROOMS = {
    apartment(p, w, v) {
      const wall = ['#d8c3a0', '#a9c0b6', '#c9a7a0', '#b5b9cf'][v]; p(0, 0, w, 23, wall); p(0, 20, w, 3, '#7a5236');
      window_(p, 17, 5, 11, 9); p(16, 4, 2, 13, ['#a8433a', '#3f6b7d', '#d9a441', '#5c4f86'][v]); p(27, 4, 2, 13, ['#a8433a', '#3f6b7d', '#d9a441', '#5c4f86'][v]);
      p(3, 14, 13, 5, ['#4c6c8c', '#9a4c3f', '#4f7a5b', '#6b5a48'][v]); p(3, 11, 13, 4, ['#5d80a3', '#b35d4e', '#62916f', '#7f6b56'][v]); p(2, 13, 2, 6, '#3a3f4a'); p(4, 19, 1, 1, '#222'); p(14, 19, 1, 1, '#222');
      p(6, 4, 7, 5, '#4a3a2c'); p(7, 5, 5, 3, ['#e8d9a8', '#7fb3c8', '#d8765a', '#a7c48c'][v]);
      p(34, 13, 10, 7, '#5b4030'); p(35, 6, 8, 6, '#1c2230'); p(36, 7, 6, 4, '#5c8fae'); p(45, 5, 1, 15, '#c9b27a'); p(43, 4, 5, 3, '#ffe7a3');
    },
    condo(p, w, v) {
      const wall = ['#e6dccb', '#c4d0d6', '#dccbd0', '#cfd6c4'][v]; p(0, 0, w, 23, wall); p(0, 20, w, 3, '#a07850');
      window_(p, 26, 4, 24, 12); p(37, 4, 1, 12, '#eee');
      p(5, 12, 18, 7, '#eceff2'); p(3, 9, 2, 10, '#6b4a35'); p(6, 11, 5, 3, '#fff'); p(11, 13, 12, 6, ['#6b88b0', '#c1694f', '#6fa08a', '#8d79ad'][v]);
      p(28, 14, 16, 5, '#d1c4ae'); p(28, 12, 16, 3, '#e0d5c1'); p(56, 10, 20, 10, '#f4f4f0'); p(56, 10, 20, 2, '#3b3b42'); p(58, 3, 7, 5, '#8c6a4c'); p(68, 3, 7, 5, '#8c6a4c'); p(60, 7, 3, 3, '#c94f3d'); p(66, 14, 1, 4, '#888'); p(52, 1, 1, 5, '#333'); p(50, 5, 5, 2, '#ffe7a3');
    },
    penthouse(p, w, v) {
      p(0, 0, w, 23, '#2d3346'); p(0, 20, w, 3, '#c9a56a'); window_(p, 6, 3, 58, 15); for (let i = 20; i < 64; i += 15) p(i, 3, 1, 15, '#c9a56a');
      p(12, 14, 26, 5, '#f2ece0'); p(12, 11, 26, 4, '#fffaf0'); p(11, 13, 2, 6, '#d8cfbd'); p(37, 13, 2, 6, '#d8cfbd');
      p(70, 9, 18, 9, '#121318'); p(68, 12, 20, 3, '#121318'); p(70, 15, 1, 5, '#121318'); p(86, 15, 1, 5, '#121318'); p(71, 13, 12, 1, '#fff');
      p(95, 6, 1, 14, '#c9a56a'); p(92, 4, 7, 4, '#ffedb5'); p(101, 5, 9, 11, '#c9a56a'); p(102, 6, 7, 9, ['#c94f3d', '#3f7fa8', '#d9a441', '#6a9d74'][v]); p(48, 0, 1, 4, '#c9a56a'); p(44, 3, 9, 2, '#ffedb5');
    },
    office(p, w, v) {
      p(0, 0, w, 23, ['#c5ccd2', '#cfc8ba', '#b9c6c4', '#c9c5d0'][v]); p(0, 20, w, 3, '#5b6673'); for (let i = 6; i < w; i += 22) p(i, 1, 12, 1, '#fffbe6');
      window_(p, 4, 4, 18, 8); window_(p, 40, 4, 18, 8);
      for (let i = 0; i < 3; i++) { const x = 4 + i * 20; p(x, 14, 15, 2, '#8a6a4b'); p(x + 1, 16, 1, 4, '#4a3a2c'); p(x + 13, 16, 1, 4, '#4a3a2c'); p(x + 8, 9, 6, 4, '#20262f'); p(x + 9, 10, 4, 2, '#7cc4e0'); p(x + 10, 13, 2, 1, '#20262f'); }
      p(26, 3, 9, 8, '#f7f7f2'); p(27, 5, 6, 1, '#c94f3d'); p(27, 7, 4, 1, '#3d6fa8');
    },
    corporate(p, w, v) {
      const a = ['#24466b', '#6b2f2f', '#2f5b4c', '#4a3f6b'][v]; p(0, 0, w, 23, '#dfe3e6'); p(0, 20, w, 3, a); for (let i = 8; i < w; i += 24) p(i, 1, 14, 1, '#fffbe6');
      window_(p, 40, 4, 48, 9); for (let i = 52; i < 88; i += 12) p(i, 4, 1, 9, '#99a'); p(3, 3, 30, 12, a); p(7, 6, 5, 5, '#fff'); p(15, 6, 13, 2, '#fff'); p(15, 9, 9, 1, '#fff'); p(5, 15, 24, 5, '#8a6a4b'); p(5, 15, 24, 1, '#b08a63');
      p(42, 14, 40, 2, '#6e4b33'); p(46, 16, 2, 4, '#40302a'); p(76, 16, 2, 4, '#40302a'); for (let i = 45; i < 80; i += 9) p(i, 12, 3, 2, '#f2f2f2');
      p(94, 2, 1, 18, '#8fa7b5'); p(98, 14, 24, 2, '#6e4b33'); p(100, 16, 1, 4, '#40302a'); p(120, 16, 1, 4, '#40302a'); p(108, 9, 8, 5, '#20262f'); p(109, 10, 6, 3, '#7cc4e0'); p(98, 3, 24, 5, '#8c6a4c'); for (let i = 99; i < 121; i += 3) p(i, 4, 2, 4, SHIRT[(i + v) % 8]);
    },
    hotdog(p, w) {
      p(0, 0, w, 23, '#f0c33c'); p(0, 20, w, 3, '#7c2a22'); for (let i = 0; i < w; i += 8) p(i, 3, 4, 3, '#c8322b'), p(i + 4, 3, 4, 3, '#fff');
      p(2, 13, 28, 7, '#c8322b'); p(2, 13, 28, 1, '#fff'); p(6, 7, 14, 4, '#d9a05a'); p(5, 8, 16, 2, '#a8432e'); p(7, 8, 2, 1, '#f7d53b'); p(11, 8, 2, 1, '#f7d53b'); p(15, 8, 2, 1, '#4d8f3a'); p(24, 9, 2, 4, '#f7d53b'); p(27, 9, 2, 4, '#4d8f3a');
    },
    shop(p, w, v) {
      const a = ['#2f7f86', '#b5475e', '#8a6bb0', '#cf7f35'][v]; p(0, 0, w, 23, '#f3ead9'); p(0, 20, w, 3, '#9b8a72'); p(0, 0, w, 4, a); for (let i = 0; i < w; i += 6) p(i, 4, 3, 2, a);
      for (let r = 0; r < 2; r++) { p(4, 11 + r * 5, 24, 1, '#8a6a4b'); for (let i = 0; i < 6; i++) p(5 + i * 4, 8 + r * 5, 3, 3, SHIRT[(i * 3 + r + v) % 8]); }
      p(34, 9, 1, 11, '#777'); p(48, 9, 1, 11, '#777'); p(34, 9, 15, 1, '#777'); for (let i = 0; i < 4; i++) p(35 + i * 3, 10, 2, 7, SHIRT[(i * 5 + v) % 8]); p(52, 14, 10, 6, a); p(54, 11, 5, 3, '#2a2f38');
    },
    restaurant(p, w) {
      p(0, 0, w, 23, '#7d2e27'); p(0, 20, w, 3, '#3c2a22'); for (let y = 1; y < 12; y += 3) for (let i = (y % 2) * 4; i < 34; i += 8) p(i, y, 6, 2, '#8f3b31');
      p(4, 5, 22, 13, '#4a4f57'); p(7, 9, 12, 7, '#1c1412'); p(8, 12, 10, 4, '#ff8a2a'); p(10, 13, 6, 3, '#ffd34d'); p(2, 18, 28, 2, '#8a8f97');
      p(36, 2, 56, 11, '#2f4a3a'); p(38, 4, 14, 1, '#f3ead9'); p(38, 6, 10, 1, '#f3ead9'); p(38, 8, 12, 1, '#f3ead9'); p(70, 3, 16, 9, '#e8b13c'); p(72, 5, 12, 5, '#c8322b'); p(74, 6, 2, 1, '#fff2c4'); p(79, 7, 2, 1, '#fff2c4');
      for (let i = 0; i < 3; i++) { const x = 38 + i * 19; p(x, 14, 14, 2, '#fff'); for (let k = 0; k < 14; k += 4) p(x + k, 14, 2, 2, '#c8322b'); p(x + 6, 16, 2, 4, '#222'); p(x + 5, 12, 5, 2, '#e8b13c'); p(x + 7, 1, 1, 6, '#222'); p(x + 5, 6, 5, 2, '#ffd98a'); }
    },
    blues(p, w) {
      p(0, 0, w, 23, '#191a3a'); p(0, 20, w, 3, '#0d0d1c'); p(4, 3, 26, 8, '#0d0d1c'); p(5, 4, 24, 1, '#38b6ff'); p(5, 9, 24, 1, '#38b6ff'); p(7, 6, 2, 2, '#ff4d8d'); p(11, 6, 2, 2, '#ff4d8d'); p(15, 6, 4, 2, '#ff4d8d'); p(21, 6, 2, 2, '#ff4d8d'); p(25, 6, 2, 2, '#ff4d8d');
      p(2, 14, 30, 6, '#5b3423'); p(2, 14, 30, 1, '#a8693f'); for (let i = 5; i < 30; i += 5) p(i, 11, 2, 3, ['#4d8f3a', '#c9a23c', '#a83c2e'][i % 3]);
      p(66, 17, 44, 3, '#6e4b33'); p(66, 2, 3, 15, '#8d1f2d'); p(107, 2, 3, 15, '#8d1f2d'); p(66, 1, 44, 2, '#8d1f2d'); p(88, 10, 7, 7, '#c8322b'); p(89, 11, 5, 5, '#f3ead9'); p(97, 9, 5, 1, '#e8c33c'); p(74, 6, 1, 11, '#999'); p(73, 5, 3, 2, '#333');
      p(78, 0, 4, 1, '#ffe98a'); for (let i = 0; i < 2; i++) { p(40 + i * 13, 15, 8, 1, '#a8693f'); p(43 + i * 13, 16, 2, 4, '#333'); p(43 + i * 13, 13, 2, 2, '#ffb84d'); }
    },
    cleaner(p, w, v) { // a rail of finished clothes over the counter, and the press
      const a = ['#2f8f9a', '#4f6fb5', '#7a5cc0', '#2f7f66'][v]; p(0, 0, w, 23, '#e6f1f0'); p(0, 20, w, 3, '#7f98a0'); p(0, 0, w, 3, a); p(3, 4, w - 6, 1, '#6d7885');
      for (let i = 0; i < 6; i++) { const x = 5 + i * 4; p(x + 1, 5, 1, 1, '#6d7885'); p(x, 6, 3, 7, SHIRT[(i * 3 + v) % 8]); if (i % 2) p(x, 6, 3, 8, '#dcebf5'); }
      p(3, 15, 20, 5, a); p(3, 15, 20, 1, '#fff'); p(6, 13, 4, 2, '#fff'); p(30, 14, 13, 2, '#c9d3dc'); p(31, 16, 11, 4, '#8f9ab4'); p(31, 10, 12, 3, '#aeb8c2'); p(41, 7, 2, 6, '#6d7885'); p(33, 7, 2, 2, '#fff'); p(36, 5, 2, 2, '#fff');
    },
    grocer(p, w, v) { // crates of fruit under a striped awning
      const a = ['#3f8f4f', '#c8322b', '#d9823a', '#3f8f4f'][v]; p(0, 0, w, 23, '#f2e4c4'); p(0, 20, w, 3, '#8a6a4b'); for (let i = 0; i < w; i += 8) { p(i, 0, 4, 5, a); p(i + 4, 0, 4, 5, '#fff'); }
      for (let r = 0; r < 2; r++) { p(3, 9 + r * 4, 26, 1, '#8a6a4b'); for (let i = 0; i < 8; i++) p(4 + i * 3, 7 + r * 4, 2, 2, ['#d9a441', '#c8322b', '#4d6f9a', '#f7f4ec'][(i + r + v) % 4]); }
      const fruit = ['#e0432f', '#f2a52e', '#6fae3a', '#f2d64b']; for (let c = 0; c < 4; c++) { p(3 + c * 11, 16, 10, 4, '#a5703a'); for (let i = 0; i < 4; i++) p(4 + c * 11 + i * 2, 14 + i % 2, 2, 2, fruit[(c + v) % 4]); }
      p(52, 11, 24, 9, '#5b7f52'); p(52, 11, 24, 1, '#cfe0b8'); p(55, 7, 8, 4, '#2a303b'); p(56, 8, 5, 2, '#6ff0b4'); p(67, 8, 5, 3, '#c9955c'); p(68, 6, 3, 2, '#6fae3a'); p(34, 6, 15, 7, '#1f4d33'); letters(p, 'EGG', 36, 7, '#fff');
    },
    boutique(p, w, v) { // one good window: two mannequins, a mirror and a chandelier
      const a = ['#1f1f2a', '#5a2140', '#1f4a4a', '#4a3a1f'][v], b = ['#e0568f', '#f2c14b', '#d8344a', '#58a9d8'][v]; p(0, 0, w, 23, '#f7e6ea'); p(0, 20, w, 3, '#cbb7a5'); p(0, 0, w, 3, a); p(4, 1, 22, 1, '#f5cf6e');
      for (const x of [8, 20]) { const q = x === 8 ? b : a; p(x + 2, 5, 2, 2, '#e9d3bf'); p(x + 1, 7, 4, 4, q); p(x, 11, 6, 6, q); p(x + 2, 17, 2, 3, '#a58f7a'); }
      p(31, 4, 8, 14, '#c9a56a'); p(32, 5, 6, 12, '#cfe6ee'); p(33, 6, 2, 6, '#fff'); p(44, 3, 1, 3, '#c9a56a'); p(41, 6, 7, 1, '#f5cf6e'); for (let i = 0; i < 3; i++) p(42 + i * 2, 7, 1, 2, '#fff'); p(46, 14, 15, 6, a); p(46, 14, 15, 1, '#f5cf6e'); p(49, 11, 4, 3, b); p(56, 12, 4, 2, '#fff');
    },
    brewery(p, w) { // copper tanks upstairs, the taproom below
      p(0, 0, w, 49, '#a8513a'); for (let y = 2; y < 48; y += 4) for (let i = (y % 8 ? 0 : 5); i < w; i += 10) p(i, y, 8, 2, '#b8604a'); p(0, 49, w, 3, '#4a3028'); p(0, 23, w, 3, '#5a5f70');
      for (let i = 0; i < 4; i++) { const x = 6 + i * 21; p(x + 5, 2, 4, 3, '#8a8f97'); p(x, 5, 14, 14, i % 2 ? '#d98a4a' : '#c3cbd6'); p(x + 1, 4, 12, 1, i % 2 ? '#f2b878' : '#eef2f7'); p(x + 5, 10, 4, 4, '#2a303b'); p(x + 6, 11, 2, 2, '#ffd34d'); p(x + 1, 19, 2, 4, '#4a5068'); p(x + 11, 19, 2, 4, '#4a5068'); if (i < 3) p(x + 14, 8, 7, 1, '#e8b13c'); }
      p(94, 3, 28, 17, '#3a2418'); letters(p, 'ON TAP', 97, 5, '#ffd34d'); p(98, 13, 9, 1, '#f3ead9'); p(98, 16, 14, 1, '#f3ead9'); p(113, 11, 5, 6, '#ffb84d'); p(113, 10, 5, 2, '#fff');
      p(4, 28, 52, 10, '#2f3a4a'); for (let i = 0; i < 8; i++) { p(8 + i * 6, 31, 1, 4, '#d5dbe8'); p(7 + i * 6, 29, 3, 2, ['#c8322b', '#e8b13c', '#4d8f6a', '#58a9d8'][i % 4]); } p(2, 40, 56, 9, '#6e3f28'); p(2, 40, 56, 1, '#d98a4a'); for (let i = 0; i < 5; i++) { p(8 + i * 10, 37, 3, 3, '#ffb84d'); p(8 + i * 10, 36, 3, 1, '#fff'); }
      for (let i = 0; i < 2; i++) { const x = 66 + i * 30; p(x, 42, 22, 2, '#8a5a3c'); p(x + 3, 44, 2, 5, '#3a2418'); p(x + 17, 44, 2, 5, '#3a2418'); p(x + 5, 39, 3, 3, '#ffb84d'); p(x + 13, 39, 3, 3, '#ffb84d'); p(x + 10, 26, 1, 5, '#222'); p(x + 8, 31, 5, 2, '#ffe08a'); }
    },
    dentist(p, w, v) { // the chair, the lamp and a very large tooth
      p(0, 0, w, 23, ['#d3ecea', '#dbe6f4', '#e4f0dc', '#f0e6ee'][v]); p(0, 20, w, 3, '#8fa7b5'); p(4, 3, 13, 12, '#3f8fb0'); p(6, 5, 9, 5, '#fff'); p(6, 10, 3, 3, '#fff'); p(12, 10, 3, 3, '#fff'); window_(p, 45, 4, 14, 8);
      p(22, 14, 15, 3, '#58a9d8'); p(35, 8, 4, 7, '#58a9d8'); p(20, 12, 4, 3, '#58a9d8'); p(28, 17, 3, 3, '#8f9ab4'); p(25, 2, 1, 5, '#8f9ab4'); p(25, 6, 5, 1, '#8f9ab4'); p(29, 6, 5, 3, '#ffedb5'); p(46, 15, 14, 5, '#f7f9fb'); p(46, 15, 14, 1, '#b9c3d6'); p(49, 13, 2, 2, '#58a9d8'); p(54, 12, 3, 3, '#d5dbe8');
    },
    spa(p, w, v) { // warm wood, a massage table, candles and a hot tub
      p(0, 0, w, 23, '#e9d8bd'); p(0, 20, w, 3, '#6f5238'); for (let i = 40; i < 74; i += 4) p(i, 2, 2, 18, '#c9a77a'); p(5, 13, 26, 3, '#fff'); p(5, 13, 6, 2, '#d6e8dc'); p(7, 16, 2, 4, '#8a6a4b'); p(27, 16, 2, 4, '#8a6a4b'); p(4, 3, 13, 7, ['#6fa08a', '#d98f8f', '#7fb3c8', '#c9a56a'][v]); p(8, 5, 5, 3, '#f7f4ec');
      for (let i = 0; i < 4; i++) { p(22 + i * 4, 8, 2, 3, '#f7f4ec'); p(22 + i * 4, 6, 1, 2, '#ffb84d'); } p(21, 11, 16, 1, '#8a6a4b'); p(44, 5, 26, 8, '#d6e8dc'); letters(p, 'AHH', 51, 6, '#5a8f78');
      p(77, 13, 32, 7, '#8a5a3c'); p(79, 12, 28, 3, '#58bccb'); for (let i = 0; i < 6; i++) p(81 + i * 4, 11 + i % 2, 2, 1, '#e6fbff'); for (let i = 0; i < 3; i++) p(84 + i * 7, 5 + i % 2 * 2, 1, 4, '#fff'); p(104, 5, 2, 7, '#4d8f4a'); p(101, 4, 8, 3, '#6fae5a');
    },
    foodhall(p, w) { // four counters under one roof, and shared tables
      p(0, 0, w, 23, '#2f3547'); p(0, 20, w, 3, '#8c7a60'); [['TACOS', '#d9772e'], ['NOODLE', '#c8322b'], ['BBQ', '#7a3b2a'], ['SALAD', '#3f8f4f']].forEach(([name, a], i) => { const x = 3 + i * 47; p(x, 1, 44, 7, a); letters(p, name, x + 22 - (textWidth(name) >> 1), 2, '#fff'); p(x, 8, 44, 6, '#1a1c28'); p(x + 3, 9, 9, 3, '#ffcf7a'); p(x + 15, 9, 6, 3, '#e6edf5'); p(x + 24, 9, 9, 3, '#ffcf7a'); p(x + 36, 9, 5, 4, '#aeb8c2'); });
      for (let i = 0; i < 6; i++) { const x = 5 + i * 31; p(x, 15, 23, 2, '#c9955c'); p(x + 3, 17, 1, 3, '#443'); p(x + 19, 17, 1, 3, '#443'); p(x + 5, 13, 4, 2, ['#fff', '#d8344a', '#f2c62e'][i % 3]); p(x + 14, 13, 4, 2, ['#6fae3a', '#fff', '#d9772e'][i % 3]); }
    },
    finedining(p, w, v) { // white linen, candles and the whole city outside
      p(0, 0, w, 23, '#3a1f33'); p(0, 20, w, 3, '#c9a56a'); window_(p, 5, 3, 84, 12); for (const i of [25, 46, 67]) p(i, 3, 1, 12, '#c9a56a'); p(0, 1, 5, 19, '#7a2438'); p(89, 1, 5, 19, '#7a2438');
      for (let i = 0; i < 3; i++) { const x = 11 + i * 27; p(x, 14, 17, 6, '#fffaf0'); p(x, 14, 17, 1, '#fff'); p(x + 8, 10, 1, 4, '#f7f4ec'); p(x + 8, 9, 1, 1, '#ffb84d'); p(x + 3, 12, 3, 2, '#8d1f2d'); p(x + 12, 12, 3, 2, '#d5dbe8'); }
      p(98, 3, 26, 17, '#4a2c1c'); for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) p(100 + i * 4, 5 + r * 4, 2, 2, ['#8d1f2d', '#3f6b3f', '#c9a23c'][(i + r + v) % 3]); p(46, 0, 1, 2, '#c9a56a'); p(41, 2, 11, 1, '#ffedb5');
    },
    ballroom(p, w, v) { // chandeliers over a parquet floor, a band and a very tall cake
      const a = ['#7a2438', '#24466b', '#4a3f6b', '#2f5b4c'][v]; p(0, 0, w, 49, '#f0e2cc'); p(0, 49, w, 3, '#8a5a3c'); for (let i = 0; i < w; i += 32) { p(i, 2, 5, 47, '#d9c39a'); p(i, 2, 5, 2, '#c9a56a'); }
      for (const x of [14, 78, 142]) { window_(p, x, 8, 18, 24); p(x - 4, 5, 5, 34, a); p(x + 17, 5, 5, 34, a); p(x - 4, 5, 26, 3, a); } for (const x of [54, 118]) { p(x, 0, 1, 7, '#c9a56a'); p(x - 9, 9, 19, 2, '#f5cf6e'); p(x - 5, 6, 11, 2, '#f5cf6e'); for (let i = 0; i < 6; i++) p(x - 9 + i * 4 - (i > 3 ? 1 : 0), 7 - i % 2, 1, 3, '#fff6cf'); for (let i = 0; i < 5; i++) p(x - 8 + i * 4, 11, 1, 3, '#dff3fa'); }
      p(3, 43, 40, 6, '#6e3f28'); p(3, 43, 40, 1, '#d98a4a'); p(8, 34, 12, 8, '#1a1b26'); p(6, 37, 15, 2, '#1a1b26'); p(28, 36, 8, 7, '#d8344a'); p(29, 37, 6, 5, '#f7f4ec'); p(38, 34, 3, 1, '#e8c33c');
      for (let i = 0; i < 2; i++) { const x = 130 + i * 26; p(x, 41, 18, 8, '#fff'); p(x, 41, 18, 1, a); p(x + 7, 36, 3, 5, '#d8344a'); p(x + 5, 35, 7, 2, '#6fae5a'); } p(104, 43, 14, 6, '#fff'); p(106, 38, 10, 5, '#fbe9ee'); p(108, 34, 6, 4, '#fff'); p(110, 31, 2, 3, '#d8344a'); for (let i = 50; i < 100; i += 6) p(i, 47, 3, 2, '#c98f5a');
    },
    club(p, w, v) { // dark panels, leather chairs, a fire and somebody's portrait
      p(0, 0, w, 23, '#3f2a22'); p(0, 20, w, 3, '#7a2438'); for (let i = 3; i < w; i += 20) p(i, 2, 16, 15, '#4f362b'); p(6, 3, 26, 14, '#5b3a28'); for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) p(7 + i * 3, 4 + r * 4 + (i + r) % 2, 2, 3, ['#8d1f2d', '#2f5b4c', '#c9a23c', '#24466b'][(i + r * 3 + v) % 4]);
      p(70, 9, 22, 11, '#b9a48c'); p(74, 12, 14, 8, '#1c1412'); p(77, 15, 8, 5, '#ff8a2a'); p(79, 16, 4, 3, '#ffd34d'); p(68, 8, 26, 1, '#e6d8c2'); p(75, 1, 12, 7, '#c9a56a'); p(76, 2, 10, 5, '#24466b'); p(80, 3, 3, 3, '#e9c3a0');
      for (const x of [42, 100]) { p(x, 11, 4, 9, '#7a3326'); p(x + 3, 14, 11, 5, '#94402f'); p(x + 13, 12, 3, 8, '#7a3326'); } p(120, 12, 32, 8, '#5b3423'); p(120, 12, 32, 1, '#c9a56a'); for (let i = 0; i < 6; i++) p(123 + i * 5, 5 + i % 2, 2, 5, ['#c9a23c', '#4d8f3a', '#a83c2e'][i % 3]); p(121, 10, 30, 1, '#c9a56a'); p(62, 13, 1, 7, '#c9a56a'); p(60, 10, 5, 3, '#ffe7a3');
    },
    mall(p, w, v) { // two floors around an open atrium
      p(0, 0, w, 49, '#f1dfcf'); p(0, 49, w, 3, '#b8705a'); p(62, 0, 68, 49, '#d6ecec'); for (let i = 62; i < 130; i += 17) p(i, 8, 2, 41, '#f7f3ea');
      const store = (x, y, a, b, name) => { p(x, y, 27, 20, '#efe6d8'); p(x, y, 27, 6, a); letters(p, name, x + 14 - (textWidth(name) >> 1), y + 1, '#fff'); p(x + 2, y + 8, 14, 10, '#2b2f48'); for (let i = 0; i < 3; i++) { p(x + 3 + i * 4, y + 11 + i % 2, 3, 6, b[i]); } p(x + 18, y + 8, 7, 12, '#4b5270'); p(x + 23, y + 13, 1, 2, '#ffe08a'); };
      store(3, 3, '#e0568f', SHIRT, 'SHOES'); store(33, 3, '#2f9aa8', SHIRT.slice(3), 'TOYS'); store(132, 3, '#7a5cc0', SHIRT.slice(2), 'MUSIC'); store(162, 3, '#d9772e', SHIRT.slice(4), 'CARDS');
      store(3, 29, '#2f7f86', SHIRT.slice(1), 'BOOKS'); store(33, 29, '#c8322b', SHIRT.slice(4), 'FOOD'); store(132, 29, '#d9a020', SHIRT, 'ARCADE'); store(162, 29, '#e0568f', SHIRT.slice(3), 'HATS');
      p(0, 23, 63, 3, '#b8705a'); p(129, 23, w - 129, 3, '#b8705a'); for (const [a, b] of [[0, 62], [130, w]]) { p(a, 17, b - a, 1, '#ff7eb6'); for (let i = a + 3; i < b; i += 7) p(i, 18, 1, 5, '#ffc2dc'); }
      p(64, 1, 64, 5, '#8fd8ea'); for (let i = 64; i < 128; i += 8) p(i, 1, 1, 5, '#fff'); p(78, 9, 36, 12, '#20264a'); letters(p, 'MALL', 80, 10, '#ff7eb6', 2); p(80, 21, 32, 1, '#5be0e6');
      p(68, 34, 2, 13, '#8a5a3c'); for (const [a, b, c] of [[63, 32, 6], [69, 32, 7], [65, 29, 4], [70, 30, 4]]) p(a, b, c, 2, '#3f9a52'); p(65, 45, 8, 4, '#c96b46');
      p(76, 45, 24, 4, '#e8dfd2'); p(78, 44, 20, 2, '#3fb4d6'); p(87, 35, 2, 10, '#bfeef8'); p(84, 37, 2, 5, '#bfeef8'); p(90, 37, 2, 5, '#bfeef8'); p(82, 41, 2, 3, '#e6fbff'); p(92, 41, 2, 3, '#e6fbff');
      steps(p, 101, 47, 22);
    },
    escalator(p, w) {
      p(0, 0, w, 49, '#b9c2d2'); for (let j = 6; j < 49; j += 6) p(0, j, w, 1, '#a4aec1'); p(0, 49, w, 3, '#59617a'); p(0, 23, 30, 3, '#59617a'); p(30, 23, w - 30, 3, '#59617a'); p(6, 20, 18, 7, '#1d2136'); p(4, 5, 14, 9, '#24407a'); for (const [a, b] of [[10, 7], [9, 8], [8, 9]]) p(a, b, 21 - a * 2 + 2, 1, '#fff'); p(10, 10, 3, 3, '#fff'); p(34, 32, 9, 13, '#f0e2b8'); p(35, 33, 7, 8, '#e0568f'); p(36, 42, 5, 1, '#8a6a4b');
      steps(p, 6, 47, 24);
    },
    pedway(p, w) {
      p(0, 0, w, 23, '#dfe7ea'); for (let j = 9; j < 20; j += 4) p(0, j, w, 1, '#c1ccd3'); p(0, 20, w, 3, '#7c6a8a'); for (let i = 3; i < w; i += 12) p(i, 20, 6, 3, '#9c89ab'); p(4, 1, 20, 1, '#fffbe6'); p(56, 1, 20, 1, '#fffbe6');
      p(0, 6, 14, 14, '#1b2136'); p(1, 7, 6, 13, '#8fc6e8'); p(8, 7, 5, 13, '#8fc6e8'); p(20, 3, 38, 8, '#1f5fa8'); letters(p, 'PEDWAY', 23, 5, '#fff'); p(50, 5, 5, 4, '#fff'); p(51, 6, 3, 2, '#e8303f');
      p(23, 13, 10, 6, '#f7f4ec'); p(24, 14, 8, 1, '#e8303f'); p(26, 14, 1, 4, '#3d6fa8'); p(29, 15, 1, 3, '#4d8f3a'); p(40, 17, 13, 2, '#8a6a4b'); p(41, 19, 1, 1, '#443'); p(51, 19, 1, 1, '#443'); p(63, 11, 7, 6, '#4d8f4a'); p(64, 17, 5, 3, '#a5632f'); p(73, 9, 5, 11, '#c8322b'); p(74, 10, 3, 4, '#fff');
    },
    cta(p, w, v) { // the platform; trains are drawn over it by the view. v picks the station
      const st = Object.values(CT.TOWERS)[v].station, a = st.line === 'Blue Line' ? '#1f7fd0' : '#c8202f', name = st.name.toUpperCase(); p(0, 0, w, 49, '#dcd6c6'); for (let j = 24; j < 38; j += 4) p(0, j, w, 1, '#c3bca9'); p(0, 0, w, 5, '#5b5f72'); for (let i = 6; i < w; i += 32) p(i, 4, 20, 2, '#fffbe6');
      p(0, 12, w, 9, a); for (const i of [8, 60, 128, 180]) { p(i, 5, 4, 34, a); p(i - 1, 5, 6, 2, tone(a, 0.7)); }
      const tw = textWidth(name); for (const m of [36, 156]) { p(m - (tw >> 1) - 3, 13, tw + 6, 7, '#fff'); letters(p, name, m - (tw >> 1), 14, '#1b2136'); } p(76, 7, 40, 14, '#1b2136'); letters(p, 'CTA', 80, 9, '#fff', 2); p(105, 10, 8, 8, a);
      for (const q of [26, 104, 150]) { p(q, 33, 16, 2, '#8a6a4b'); p(q + 2, 35, 1, 4, '#443'); p(q + 13, 35, 1, 4, '#443'); } p(60, 26, 9, 12, '#f7f4ec'); p(61, 27, 7, 8, '#e0b04a');
      p(0, 38, w, 5, '#a8a29a'); p(0, 41, w, 2, '#f2c62e'); p(0, 43, w, 6, '#1a1826'); p(0, 47, w, 1, '#9aa2b8'); for (let i = 4; i < w; i += 9) p(i, 48, 5, 1, '#4b3a34');
    },
    hotel(p, w, v) {
      p(0, 0, w, 23, ['#c8b48f', '#a5b5c4', '#c2a0a0', '#a9b89a'][v]); p(0, 20, w, 3, '#6d2f38'); window_(p, 30, 4, 13, 10); p(28, 3, 3, 13, '#8d3b46'); p(42, 3, 3, 13, '#8d3b46');
      p(2, 8, 3, 12, '#5b3a28'); p(4, 14, 22, 5, '#f7f4ec'); p(5, 12, 6, 3, '#fff'); p(12, 14, 14, 5, '#8d3b46'); p(7, 3, 10, 6, '#5b3a28'); p(8, 4, 8, 4, ['#7fb3c8', '#e3bd6b', '#6fa08a', '#c97b5e'][v]); p(21, 6, 4, 3, '#ffe7a3'); p(22, 9, 1, 4, '#5b3a28');
    },
    observatory(p, w) {
      p(0, 0, w, 23, '#1c2c40'); p(0, 20, w, 3, '#38475a'); window_(p, 4, 2, w - 8, 15); for (let i = 24; i < w - 6; i += 20) p(i, 2, 1, 15, '#38475a'); p(4, 17, w - 8, 1, '#d5dde5'); for (let i = 6; i < w - 6; i += 8) p(i, 17, 1, 3, '#d5dde5');
      for (let i = 0; i < 4; i++) { const x = 18 + i * 36; p(x, 12, 6, 3, '#aeb8c2'); p(x + 2, 15, 2, 5, '#77828e'); }
    },
    pool(p, w) {
      p(0, 0, w, 23, '#cfeaf0'); window_(p, 6, 3, w - 12, 8); for (let i = 26; i < w - 8; i += 20) p(i, 3, 1, 8, '#fff'); p(0, 15, w, 8, '#e9f6f8'); p(14, 16, w - 28, 7, '#2aa5c9'); p(14, 16, w - 28, 1, '#a6e6f5'); for (let i = 18; i < w - 18; i += 12) p(i, 19, 6, 1, '#6fd0e6');
      p(3, 11, 9, 2, '#e8b13c'); p(3, 13, 1, 2, '#888'); p(11, 13, 1, 2, '#888'); p(w - 10, 9, 1, 7, '#99a'); p(w - 6, 9, 1, 7, '#99a'); p(w - 10, 11, 5, 1, '#99a'); p(w - 10, 13, 5, 1, '#99a');
    },
    gym(p, w) {
      p(0, 0, w, 23, '#39404c'); p(0, 20, w, 3, '#1d2127'); p(4, 3, w - 8, 9, '#8fa7b5'); p(6, 4, 14, 7, '#a9c0cc'); p(0, 13, w, 1, '#e8112d');
      for (let i = 0; i < 2; i++) { const x = 5 + i * 20; p(x, 18, 14, 2, '#111'); p(x + 12, 9, 2, 10, '#777'); p(x + 9, 9, 5, 2, '#c8483c'); }
      p(48, 17, 26, 1, '#aaa'); p(48, 14, 3, 6, '#111'); p(71, 14, 3, 6, '#111'); p(54, 18, 14, 2, '#c8483c');
    },
    maintenance(p, w) {
      p(0, 0, w, 23, '#8b8f86'); p(0, 20, w, 3, '#55584f'); p(2, 3, 18, 10, '#6d5a41'); p(4, 5, 2, 6, '#c8483c'); p(8, 5, 1, 6, '#ddd'); p(7, 5, 3, 2, '#ddd'); p(13, 5, 4, 2, '#e8b13c'); p(14, 7, 2, 4, '#8a6a4b'); p(2, 15, 18, 2, '#8a6a4b'); p(4, 17, 1, 3, '#443'); p(17, 17, 1, 3, '#443');
      p(26, 6, 11, 14, '#4d6a7d'); p(28, 9, 3, 3, '#ddd'); p(33, 9, 2, 2, '#e8112d'); p(30, 0, 3, 6, '#a5632f'); p(40, 1, 3, 19, '#a5632f'); p(38, 9, 7, 2, '#c97b3e');
    },
    skylobby(p, w) {
      p(0, 0, w, 23, '#e7dcc6'); p(0, 20, w, 3, '#8c7a60'); for (let i = 2; i < w; i += 25) { p(i, 2, 4, 18, '#c6b18a'); p(i, 2, 4, 1, '#8c7a60'); } window_(p, 10, 4, 13, 9); window_(p, 57, 4, 13, 9);
      p(33, 4, 16, 6, '#1c3f5e'); star(p, 40, 6); p(31, 15, 18, 5, '#7a5236'); p(31, 15, 18, 1, '#c6b18a'); p(12, 16, 9, 2, '#a8433a'); p(13, 18, 1, 2, '#333'); p(19, 18, 1, 2, '#333'); p(60, 12, 5, 5, '#4d8f4a'); p(61, 17, 3, 3, '#a5632f');
    },
  };
  function star(p, x, y) { p(x, y - 1, 1, 4, '#ff3b4e'); p(x - 1, y, 3, 2, '#ff3b4e'); }
  function window_(p, x, y, w, h) { p(x - 1, y - 1, w + 2, h + 2, '#f1efe8'); p(x, y, w, h, 'GLASS'); }

  /* Built-in extras for gaps of one or two cells, by what is next door. */
  const NOOKS = {
    homes(p, w, v) {
      p(0, 0, w, 23, ['#d8c3a0', '#a9c0b6', '#c9a7a0', '#b5b9cf'][v]); p(0, 20, w, 3, '#7a5236'); p(3, 5, 10, 8, '#c9973f'); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) p(4 + i * 3, 6 + j * 3, 2, 2, '#6b4a20');
      p(5, 17, 6, 3, '#a0522d'); p(4, 14, 8, 3, '#3f8f4f'); if (w < 20) return;
      const bike = ['#c8322b', '#2f6fb0', '#d9a441', '#3f8f4f'][v]; for (const a of [16, 24]) { p(a, 14, 5, 1, '#23263a'); p(a, 19, 5, 1, '#23263a'); p(a - 1, 15, 1, 4, '#23263a'); p(a + 5, 15, 1, 4, '#23263a'); } p(18, 11, 8, 1, bike); p(19, 12, 1, 5, bike); p(22, 12, 1, 4, bike); p(25, 9, 1, 7, bike); p(24, 9, 4, 1, '#23263a'); p(17, 10, 4, 1, '#23263a');
    },
    office(p, w, v) {
      p(0, 0, w, 23, ['#cdd6df', '#d9d3c6', '#c6d3cd', '#d3ccd9'][v]); p(0, 20, w, 3, '#5a6072'); p(5, 5, 6, 6, '#6fb8e6'); p(6, 4, 4, 1, '#d6f0f7'); p(4, 11, 8, 9, '#eef1f5'); p(6, 13, 1, 2, '#c8322b'); p(9, 13, 1, 2, '#2f6fb0'); if (w < 20) return;
      p(16, 12, 12, 8, '#e6e8ec'); p(16, 10, 12, 2, '#4a5068'); p(18, 14, 8, 1, '#8d93a8'); p(24, 11, 2, 1, '#6ff0b4'); p(17, 4, 9, 4, '#f4f4f0'); p(18, 5, 5, 1, ['#c8322b', '#2f6fb0', '#3f8f4f', '#d9a441'][v]);
    },
    hotel(p, w, v) {
      p(0, 0, w, 23, ['#8f4f5a', '#4f6a86', '#7a6a4a', '#5f5488'][v]); p(0, 20, w, 3, '#c9973f'); p(3, 4, 10, 16, ['#c8322b', '#2f7f86', '#c8322b', '#d9823a'][v]); p(4, 6, 6, 9, '#ffe7a3'); for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) p(5 + i * 3, 7 + j * 3, 1, 2, ['#c8322b', '#3f8f4f', '#2f6fb0'][j]); p(11, 8, 1, 3, '#f4f4f0'); p(5, 17, 5, 2, '#1c2230'); if (w < 20) return;
      p(19, 4, 8, 1, '#f5cf6e'); p(18, 5, 1, 1, '#f5cf6e'); p(27, 5, 1, 1, '#f5cf6e'); p(17, 6, 1, 11, '#f5cf6e'); p(28, 6, 1, 11, '#f5cf6e'); p(18, 12, 10, 5, '#7a4a2a'); p(19, 8, 7, 4, ['#3f6b7d', '#a8433a', '#4f7a5b', '#5c4f86'][v]); p(16, 17, 14, 2, '#d9a441'); p(18, 19, 2, 1, '#222'); p(26, 19, 2, 1, '#222');
    },
    shop(p, w, v) {
      p(0, 0, w, 23, '#8d8478'); p(0, 20, w, 3, '#5b5148');
      for (let a = 2; a + 11 < w; a += 14) { p(a, 4, 1, 16, '#4a4f68'); p(a + 11, 4, 1, 16, '#4a4f68'); for (const y of [9, 14, 19]) { p(a, y, 12, 1, '#4a4f68'); p(a + 1, y - 4, 5, 4, ['#c9955c', '#b57f48', '#d8ab74', '#a8733f'][(v + y) % 4]); p(a + 7, y - 3, 4, 3, ['#7fb3c8', '#c94f3d', '#c9955c', '#3f8f4f'][(v + y + a) % 4]); } }
    },
    landing(p, w, v) {
      const pot = (a, h) => { p(a, 16, 5, 4, '#a0522d'); p(a - 1, 16 - h, 7, h, h > 4 ? '#3f8f4f' : '#5fa05a'); }; p(0, 0, w, 23, ['#b9a888', '#a8aeb8', '#b8a295', '#a3b0a0', '#8f97a8'][v]); p(0, 20, w, 3, '#6b3f3a');
      if (w < 20) { if (v % 2) { p(3, 5, 10, 7, '#6b4a20'); p(4, 6, 8, 5, v === 1 ? '#7fb3c8' : '#d9a441'); } else p(3, 4, 10, 8, 'GLASS'); pot(5, v % 3 ? 3 : 5); return; }
      p(6, 4, 20, 9, 'GLASS'); p(15, 4, 1, 9, '#f6eed8'); p(9, 16, 13, 2, ['#7a4a2a', '#3f6b7d', '#8f4f5a', '#7a4a2a', '#5a6072'][v]); p(10, 18, 1, 2, '#3a2418'); p(20, 18, 1, 2, '#3a2418'); if (v !== 1) pot(25, v % 2 ? 7 : 5); if (v !== 2) pot(2, v % 2 ? 3 : 6);
    },
  };
  const cache = new Map();
  /* state: day, lit (evening), dark (nobody up), vacant */
  const room = (type, v, state) => interior(type, CT.UNITS[type].w * CW, FH * (CT.UNITS[type].h || 1), v, state, ROOMS[type]);
  const nook = (by, cells, v, state) => interior('nook ' + by + cells, cells * CW, FH, v, state, NOOKS[by]);
  function interior(name, w, H, v, state, furnish) {
    const k = name + v + state; let c = cache.get(k); if (c) return c;
    const B = H - 3; c = canvas(w, H); const x = c.getContext('2d');
    const glass = { day: '#7fc4ec', lit: '#1b2850', dark: '#1d2b52', vacant: '#6f8794' }[state], day = state === 'day';
    // Every shape gets a light top edge, a dark lower edge and dithered shade, as if lit from above.
    const p = (a, b, d, e, col) => {
      const R = (i, j, k, l, c1) => { x.fillStyle = c1; x.fillRect(i, j, k, l); }; a = Math.round(a);
      if (col === 'GLASS' && v === 4) { for (let j = 0; j < e; j++) for (let i = 0; i < d; i++) R(a + i, b + j, 1, 1, (i + 1) % 4 && (j + 1) % 4 ? ['#2f8fa8', '#3fa6bd', '#58bccb'][Math.floor(hash((i >> 2) * 7 + (j >> 2) * 31) * 3)] : '#d8eef0'); return; } // tiles: no windows below the street
      if (col === 'GLASS') {
        R(a, b, d, e, glass); dither(x, a, b, d, e, day ? '#d6f0f7' : '#4a3a6e', 0, 0.85);
        if (e >= 8) for (let i = 0; i < d;) { const n = 2 + Math.floor(hash(i + a * 7 + v) * 3), t = 1 + Math.floor(hash(i * 3 + a + v) * (e / 3)); R(a + i, b + e - t, Math.min(n, d - i), t, day ? '#6f9dbb' : '#141b3a'); if (!day && t > 1) R(a + i, b + e - t + 1, 1, 1, '#ffd48a'); i += n; }
        if (day) for (let i = 0; i < Math.min(e, d) - 2; i++) { R(a + 1 + i, b + e - 3 - i > b ? b + e - 3 - i : b, 1, 1, '#eefaff'); } R(a, b, d, 1, day ? '#5b9cc4' : '#0f1734'); return;
      }
      if (d >= w - 1 && e >= 15) { R(a, b, d, e, col); for (let i = 2; i < d; i += 6) R(a + i, b, 1, e, tone(col, 1.12)); dither(x, a, b, d, 7, tone(col, 0.74), 0.7, 0); R(a, b + 1, d, 1, tone(col, 0.62)); dither(x, a, b + e - 8, d, 8, tone(col, 0.86), 0, 0.5); return; }
      R(a, b, d, e, col); if (d >= w - 1) { R(a, b, d, 1, tone(col, 1.35)); if (e > 1) R(a, b + e - 1, d, 1, tone(col, 0.6)); if (e === 3) for (let i = 5; i < d; i += 11) R(a + i, b + 1, 1, 2, tone(col, 0.6)); return; }
      if (d >= 3 && e >= 3) { if (e >= 5 && d >= 5) dither(x, a, b + (e >> 1), d, e - (e >> 1), tone(col, 0.68), 0.15, 0.7); R(a, b, d, 1, tone(col, 1.4)); R(a, b + 1, 1, e - 1, tone(col, 1.15)); R(a + d - 1, b + 1, 1, e - 1, tone(col, 0.62)); R(a, b + e - 1, d, 1, tone(col, 0.48)); if (d >= 5) { x.fillStyle = 'rgba(16,12,36,.32)'; x.fillRect(a + 1, b + e, d, 1); x.fillRect(a + d, b + 1, 1, e); } }
      else if (d >= 5 && e <= 2) { if (e === 2) R(a, b + 1, d, 1, tone(col, 0.6)); x.fillStyle = 'rgba(16,12,36,.32)'; x.fillRect(a + 1, b + e, d - 1, 1); }
      else if (e >= 6 && d === 2) R(a + 1, b, 1, e, tone(col, 0.6));
    };
    if (state === 'vacant') {
      for (let o = 0; o < H; o += FH) { p(0, o, w, 23, '#5d5a55'); p(0, o + 20, w, 3, '#45423e'); for (let i = 8; i < w; i += 14) p(i, o, 1, 20, '#69655f'); } p(w / 2 - 8, 6, 16, 9, '#e9dfc7'); p(w / 2 - 6, 8, 12, 1, '#c8322b'); p(w / 2 - 6, 10, 12, 1, '#6b665d'); p(w / 2 - 4, 12, 8, 1, '#6b665d');
    } else {
      furnish(p, w, v);
      if (state === 'lit') { x.fillStyle = 'rgba(255,176,70,.12)'; x.fillRect(0, 0, w, B); for (let o = 0; o < H; o += FH) for (let i = 14; i < w; i += 34) { x.fillStyle = 'rgba(255,226,140,.14)'; for (let j = 0; j < 20; j += 2) x.fillRect(i - 3 - (j >> 1), o + j, 7 + j, 2); } }
      if (state === 'dark') { x.fillStyle = 'rgba(14,18,52,.62)'; x.fillRect(0, 0, w, B); }
    }
    x.fillStyle = '#191628'; x.fillRect(0, 0, w, 1); x.fillRect(0, 0, 1, B); x.fillRect(w - 1, 0, 1, B);
    x.fillStyle = '#3b3f55'; x.fillRect(0, B, w, 3); x.fillStyle = '#7f86a0'; x.fillRect(0, B, w, 1); x.fillStyle = '#191628'; x.fillRect(0, H - 1, w, 1); for (let i = 3; i < w; i += 8) x.fillRect(i, B + 1, 1, 1);
    cache.set(k, c); return c;
  }

  /* ---------- towers ---------- */
  const SKIN_OF = {
    sears: { wall: '#15171c', edge: '#33373f', slab: '#22252c' },
    hancock: { wall: '#1b1a1a', edge: '#3d3a37', slab: '#262423' },
    tribune: { wall: '#b8ab8f', edge: '#d9cfb6', slab: '#8d826b' },
  };
  const M = 8; // wall thickness
  /* Left and right outer wall of a floor, in world x. */
  function walls(T, f, top) {
    if (T.id === 'hancock') { const k = (f - (top ? 0 : 1)) / 100 * 97; return [k - 18, T.width * CW - k + 18]; }
    const [a, z] = T.span(f); return [a * CW - M, z * CW + M];
  }
  function shell(x, T, f0, f1) {
    const S = SKIN_OF[T.id];
    for (let f = f0; f <= f1; f++) {
      const y = -f * FH; x.fillStyle = S.wall;
      if (T.id === 'hancock') { const [a, z] = walls(T, f), [b, y2] = walls(T, f, true); x.beginPath(); x.moveTo(a, y + FH + 0.5); x.lineTo(b, y); x.lineTo(y2, y); x.lineTo(z, y + FH + 0.5); x.fill(); x.fillStyle = '#6b625c'; x.fillRect(b + 1, y, 2, FH); x.fillStyle = '#3d3836'; x.fillRect(b + 4, y + FH - 4, 14, 2); x.fillRect(y2 - 18, y + FH - 4, 14, 2); x.fillStyle = '#0b0a0f'; x.fillRect(y2 - 3, y, 2, FH); }
      else {
        const [a, z] = walls(T, f), side = sprite('wall' + T.id, M, FH, (p, c) => {
          if (T.id === 'tribune') { p(0, 0, M, FH, '#c4b592'); for (let j = 0; j < FH; j += 7) { p(0, j, M, 1, '#8a7a5e'); p(0, j + 1, M, 1, '#e8ddbd'); p(j % 2 ? 5 : 2, j, 1, 7, '#9c8c6e'); } dither(c, 4, 0, 4, FH, '#8f7f66', 0.35, 0.35); p(0, 0, 1, FH, '#efe6c9'); p(M - 1, 0, 1, FH, '#6f614c'); }
          else { p(0, 0, M, FH, '#1b1d2a'); p(0, 0, 1, FH, '#5a6078'); p(1, 0, 1, FH, '#343950'); p(M - 1, 0, 1, FH, '#08080f'); p(1, 19, M - 2, 1, '#3f455e'); p(1, 20, M - 2, 4, '#10111b'); p(3, 3, 2, 14, '#262a3c'); }
        });
        x.drawImage(side, a, y); x.drawImage(side, z - M, y);
      }
    }
  }
  /* The empty shell inside: concrete, steel columns and beams. */
  function bareFloor(x, T, f) {
    const [a, z] = T.span(f), c = sprite('bare', 32 * CW, FH, (p, q) => {
      p(0, 0, 512, FH, '#363a50'); dither(q, 0, 3, 512, 20, '#262940', 0.75, 0.1); dither(q, 0, 14, 512, 9, '#454a63', 0, 0.4); p(0, 0, 512, 3, '#1d1f31'); p(0, 3, 512, 1, '#14152a');
      for (let i = 0; i < 512; i += 64) { p(i, 1, 5, 22, '#4f556f'); p(i, 1, 1, 22, '#7f86a0'); p(i + 4, 1, 1, 22, '#20223a'); for (let j = 4; j < 22; j += 5) p(i + 2, j, 1, 1, '#a3aac0'); p(i + 5, 3, 3, 1, '#4f556f'); p(i + 5, 4, 2, 1, '#4f556f'); }
      for (let i = 0; i < 40; i++) p(Math.floor(hash(i) * 508), 6 + Math.floor(hash(i + 90) * 14), 2, 1, i % 2 ? '#2c2f46' : '#474c66'); p(0, 23, 512, 3, '#4a4f68'); p(0, 23, 512, 1, '#7f86a0'); p(0, 25, 512, 1, '#14152a');
    });
    x.drawImage(c, (a % 4) * CW, 0, (z - a) * CW, FH, a * CW, top(f), (z - a) * CW, FH); if (f < 1) { x.fillStyle = 'rgba(10,8,24,.34)'; x.fillRect(a * CW, top(f), (z - a) * CW, FH); }
  }
  /* The foundation: walls, a thick slab and the caissons that carry the tower down to bedrock. */
  function foundation(x, T) {
    const [a, z] = T.span(1), L = a * CW - M, W = (z - a) * CW + 2 * M, bot = GAP + T.below * FH, side = sprite('retain', M, FH, (p, c) => { p(0, 0, M, FH, '#7b7788'); dither(c, 0, 0, M, FH, '#565266', 0.2, 0.7); p(0, 0, 1, FH, '#a29eb0'); p(M - 1, 0, 1, FH, '#2a2538'); p(0, 12, M, 1, '#4b465a'); });
    const pile = sprite('pile', 18, 150, (p, c) => { p(0, 0, 18, 150, '#7b7788'); dither(c, 9, 0, 9, 150, '#4b465a', 0.6, 0.9); p(0, 0, 1, 150, '#a29eb0'); p(17, 0, 1, 150, '#2a2538'); for (let j = 18; j < 150; j += 22) p(0, j, 18, 1, '#565266'); });
    for (let c = L + 14; c < L + W - 20; c += 92) x.drawImage(pile, Math.round(c), bot + 6); x.fillStyle = '#6a6578'; x.fillRect(L - 4, bot, W + 8, 9); x.fillStyle = '#a29eb0'; x.fillRect(L - 4, bot, W + 8, 1); x.fillStyle = '#2a2538'; x.fillRect(L - 4, bot + 8, W + 8, 1);
    for (let f = 0; f > -T.below; f--) { x.drawImage(side, L, top(f)); x.drawImage(side, L + W - M, top(f)); }
  }
  const pedTunnel = () => sprite('pedTunnel', 64, FH, (p, c) => { p(0, 0, 64, FH, '#6a6578'); p(0, 2, 64, 18, '#cfd9de'); for (let j = 6; j < 18; j += 4) p(0, j, 64, 1, '#b3bfc7'); for (let i = 7; i < 64; i += 16) p(i, 2, 1, 16, '#b3bfc7'); p(0, 9, 64, 2, '#1f5fa8'); p(10, 2, 20, 1, '#fffbe6'); p(42, 2, 20, 1, '#fffbe6'); dither(c, 0, 14, 64, 5, '#8f9fae', 0, 0.5); p(0, 19, 64, 4, '#7c6a8a'); p(0, 19, 64, 1, '#a996b8'); p(0, 25, 64, 1, '#2a2538'); });
  const subTunnel = () => sprite('subTunnel', 64, 42, (p, c) => { p(0, 0, 64, 42, '#5b566a'); p(0, 0, 64, 1, '#8d889c'); p(0, 4, 64, 33, '#1d1a2a'); dither(c, 0, 4, 64, 20, '#0f0d18', 0.8, 0.1); p(12, 4, 4, 33, '#35314a'); p(12, 4, 1, 33, '#565173'); p(44, 4, 4, 33, '#35314a'); p(44, 4, 1, 33, '#565173'); p(29, 10, 4, 2, '#ffd98a'); p(28, 12, 6, 1, '#7a5c3a'); p(0, 35, 64, 1, '#9aa2b8'); for (let i = 2; i < 64; i += 9) p(i, 36, 5, 1, '#4b3a34'); p(0, 41, 64, 1, '#2a2538'); });
  /* Everything above and around the shell that makes each tower itself. */
  function crown(x, T, time, night) {
    const top = -T.floors * FH, S = SKIN_OF[T.id], r = (a, b, c, d, col) => { x.fillStyle = col; x.fillRect(a, b, c, d); };
    const beacon = (a, b) => { const on = time % 2 < 1; r(a - 1, b, 4, 4, on ? '#ff3a3a' : '#7a1c1c'); if (on && night > 0.3) { x.fillStyle = 'rgba(255,60,60,.22)'; x.beginPath(); x.arc(a + 1, b + 2, 12, 0, 7); x.fill(); } };
    const ledge = (f, a, z) => r(a, -f * FH - 5, z - a, 6, S.edge);
    if (T.id === 'sears') {
      ledge(49, 23 * CW + M, 28 * CW + M); ledge(65, -M, 5 * CW - M); ledge(89, 5 * CW - M, 8 * CW - M); ledge(89, 20 * CW + M, 23 * CW + M); ledge(110, 8 * CW - M, 20 * CW + M);
      for (const c of [10.5, 17]) { const a = c * CW; r(a - 7, top - 34, 14, 30, '#2a2d34'); r(a - 4, top - 210, 8, 176, '#e8e8ea'); r(a - 2, top - 400, 5, 190, '#d5d7db'); r(a, top - 500, 2, 100, '#e8e8ea'); for (let i = 60; i < 390; i += 40) r(a - 4, top - i, 8, 2, '#8b9099'); beacon(a, top - 504); beacon(a, top - 212); }
    } else if (T.id === 'hancock') {
      const [a, z] = walls(T, 100, true); r(a, top - 6, z - a, 7, S.edge); r(a + 30, top - 34, z - a - 60, 28, '#201f1f'); for (let i = a + 36; i < z - 36; i += 8) r(i, top - 28, 3, 20, '#36322f');
      for (const c of [a + 80, z - 84]) { r(c - 6, top - 70, 14, 36, '#4a4643'); for (let i = 0; i < 9; i++) r(c - (i < 5 ? 3 : 1), top - 110 - i * 42, i < 5 ? 8 : 4, 42, i % 2 ? '#efeeea' : '#c23a31'); r(c, top - 520, 2, 74, '#ddd'); beacon(c, top - 524); beacon(c, top - 282); }
    } else {
      const pin = (px, py, h) => { r(px - 4, py - h, 8, h, '#c9bda2'); r(px - 3, py - h - 8, 6, 8, '#b8ab8f'); r(px - 1, py - h - 16, 2, 8, '#d9cfb6'); };
      const y5 = -5 * FH, y25 = -25 * FH, y31 = -31 * FH;
      ledge(5, -M, 2 * CW - M); ledge(5, 18 * CW + M, 20 * CW + M); pin(-2, y5, 14); pin(20 * CW + 2, y5, 14); ledge(25, 2 * CW - M, 5 * CW - M); ledge(25, 15 * CW + M, 18 * CW + M);
      // flying buttresses
      for (const s of [-1, 1]) { const o = s < 0 ? 2 * CW - 2 : 18 * CW + 2, i = s < 0 ? 5 * CW - M : 15 * CW + M; pin(o, y25, 52); x.strokeStyle = '#cbbfa4'; x.lineWidth = 6; for (const k of [40, 88]) { x.beginPath(); x.moveTo(o, y25 - k + 22); x.quadraticCurveTo((o + i) / 2, y25 - k - 34, i, y25 - k - 38); x.stroke(); } const o2 = s < 0 ? 5 * CW - 2 : 15 * CW + 2; ledge(31, s < 0 ? 5 * CW - M : 13 * CW + M, s < 0 ? 7 * CW - M : 15 * CW + M); pin(o2, y31, 34); x.lineWidth = 5; x.beginPath(); x.moveTo(o2, y31 - 16); x.quadraticCurveTo((o2 + (s < 0 ? 7 * CW : 13 * CW)) / 2, y31 - 62, s < 0 ? 7 * CW - M : 13 * CW + M, y31 - 66); x.stroke(); }
      ledge(36, 7 * CW - M, 13 * CW + M); for (let c = 0; c < 7; c++) pin((7 + c) * CW, top - 4, c % 3 ? 10 : 24); r(9 * CW, top - 34, 2 * CW, 30, '#b8ab8f'); r(9 * CW + 6, top - 28, 5, 20, '#5a4f3d'); r(9 * CW + 20, top - 28, 5, 20, '#5a4f3d');
      r(10 * CW - 1, top - 120, 2, 88, '#ddd'); const w = Math.sin(time * 4) * 2; r(10 * CW + 1, top - 119, 30, 5, '#8fd0ee'); r(10 * CW + 1, top - 114 + w * 0.3, 30, 5, '#fff'); r(10 * CW + 1, top - 109, 30, 5, '#8fd0ee'); for (let i = 0; i < 4; i++) r(10 * CW + 5 + i * 7, top - 113 + w * 0.3, 3, 3, '#e8112d');
    }
  }
  /* The Hancock's X braces. */
  function braces(x, T, alpha, col) {
    if (T.id !== 'hancock') return; x.save(); x.globalAlpha = alpha; x.strokeStyle = col || '#0e0d0d'; x.lineWidth = 9;
    for (const [a, b] of [[0, 18], [18, 36], [36, 54], [54, 72], [72, 90], [90, 100]]) {
      const L = f => f / 100 * 97 - 12, R_ = f => T.width * CW - f / 100 * 97 + 12;
      x.beginPath(); if (b === 100) { x.moveTo(L(a), -a * FH); x.lineTo((L(100) + R_(100)) / 2, -b * FH); x.lineTo(R_(a), -a * FH); } else { x.moveTo(L(a), -a * FH); x.lineTo(R_(b), -b * FH); x.moveTo(R_(a), -a * FH); x.lineTo(L(b), -b * FH); }
      x.moveTo(L(a), -a * FH); x.lineTo(R_(a), -a * FH); x.stroke();
    } x.restore();
  }
  /* Six-pointed Chicago flag star. */
  function flagStar(x, cx, cy, r, col) { x.fillStyle = col; x.beginPath(); for (let i = 0; i < 12; i++) { const a = -Math.PI / 2 + i * Math.PI / 6, q = i % 2 ? r * 0.42 : r; x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.fill(); }

  /* ---------- skyline: a mask to tint, shading to lay over it, and lit windows ---------- */
  function strip(seed, w, h, landmarks) {
    const m = canvas(w, h), l = canvas(w, h), sh = canvas(w, h), a = m.getContext('2d'), b = l.getContext('2d'), s = sh.getContext('2d'); a.fillStyle = '#fff'; let n = 0;
    const HI = 'rgba(255,240,215,.3)', LO = 'rgba(16,14,48,.34)', WN = 'rgba(16,18,56,.26)';
    const bld = (X, top, ww) => {
      X = Math.round(X); top = Math.round(top); ww = Math.round(ww); a.fillRect(X, top, ww, h - top); s.clearRect(X, top, ww, h); b.clearRect(X, top, ww, h);
      s.fillStyle = HI; s.fillRect(X, top, 1, h); s.fillRect(X, top, ww, 1); s.fillStyle = LO; const dk = Math.max(2, Math.floor(ww * 0.3)); s.fillRect(X + ww - dk, top + 1, dk, h); dither(s, X + ww - dk * 2, top + 1, dk, h - top, 'rgba(16,14,48,.3)', 0.5, 0.5);
      const kind = n % 3; for (let y = top + 3; y < h - 2; y += 3) for (let i = X + 2; i < X + ww - 2; i += kind === 1 ? 2 : 3) { s.fillStyle = WN; s.fillRect(i, y, kind === 2 ? 2 : 1, kind === 1 ? 2 : 1); if (hash(++n + seed * 999) < 0.32) { b.fillStyle = hash(n) < 0.7 ? '#ffd27a' : hash(n) < 0.85 ? '#ff9d5c' : '#d4ecff'; b.fillRect(i, y, 1, 1); } }
    };
    for (let x = -6; x < w;) { const r = hash(seed * 77 + x), ww = 11 + Math.floor(r * 20), top = h * (1 - 0.2 - 0.36 * hash(seed * 31 + x * 3)); n = Math.floor(r * 90);
      if (r > 0.72) { a.fillRect(x + (ww >> 1), top - 11, 1, 12); } else if (r < 0.3) bld(x + 3, top - 5, ww - 6); else if (r < 0.48) { a.fillRect(x + 4, top - 6, 6, 4); a.fillRect(x + 5, top - 7, 4, 1); a.fillRect(x + 4, top - 2, 1, 3); a.fillRect(x + 9, top - 2, 1, 3); s.fillStyle = LO; s.fillRect(x + 8, top - 6, 2, 4); } bld(x, top, ww); x += ww + Math.floor(r * 3); }
    if (landmarks) {
      let X = Math.round(w * 0.14); for (let y = Math.round(h * 0.28); y < h; y++) { const k = Math.floor((y - h * 0.28) / h * 7); a.fillRect(X + 5 - k, y, 18 + 2 * k, 1); s.clearRect(X + 5 - k, y, 18 + 2 * k, 1); b.clearRect(X + 5 - k, y, 18 + 2 * k, 1); s.fillStyle = HI; s.fillRect(X + 5 - k, y, 1, 1); s.fillStyle = LO; s.fillRect(X + 17 + k, y, 6, 1); if (y % 3 === 0) for (let i = X + 6; i < X + 20; i += 2) if (hash(y * 40 + i) < 0.3) { b.fillStyle = '#ffd27a'; b.fillRect(i, y, 1, 1); } } a.fillRect(X + 9, h * 0.08, 1, h * 0.2); a.fillRect(X + 18, h * 0.08, 1, h * 0.2);
      X = Math.round(w * 0.79); bld(X, h * 0.52, 34); bld(X, h * 0.4, 28); bld(X + 6, h * 0.25, 22); bld(X + 9, h * 0.14, 15); a.fillRect(X + 12, 0, 1, h * 0.2); a.fillRect(X + 20, 0, 1, h * 0.2); bld(w * 0.6, h * 0.26, 17); bld(w * 0.35, h * 0.36, 19);
    }
    return { m, l, sh, w, h };
  }
  /* Three-tone cloud built from overlapping puffs. */
  const cloud = i => sprite('cloud' + i, 64, 24, p => { const puffs = Array.from({ length: 7 }, (_, k) => [8 + k * 8 + hash(i * 50 + k) * 4, 15 - Math.sin((k + 0.5) / 7 * Math.PI) * 6 * (0.6 + hash(i + k * 9)), 4 + hash(i * 7 + k) * 4 + Math.sin((k + 0.5) / 7 * Math.PI) * 2]); for (let y = 0; y < 21; y++) for (let x = 0; x < 64; x++) { let d = 9; for (const [a, b, r] of puffs) { const q = Math.hypot(x - a, (y - b) * 1.25) / r; if (q < 1) d = Math.min(d, (y - b) / r); } if (d < 9) { const v = d * 9 + BAYER[(y & 3) * 4 + (x & 3)] / 4 - 2; p(x, y, 1, 1, v < -2 ? '#ffffff' : v < 3 ? '#e6eef8' : '#b4c6e2'); } } });
  const disc = (key, r, a, b) => sprite('disc' + key, r * 2 + 13, r * 2 + 13, (p, x) => { const c = r + 6; for (let j = 0; j < r * 2 + 13; j++) for (let i = 0; i < r * 2 + 13; i++) { const d = Math.hypot(i - c, j - c), k = BAYER[(j & 3) * 4 + (i & 3)] / 16; if (d <= r) p(i, j, 1, 1, (j - c) / r * 0.5 + 0.5 > k * 0.6 + 0.35 ? b : a); else if (d < r + 6 && k < 0.5 * (1 - (d - r) / 6)) p(i, j, 1, 1, b); } });
  const tree = (col, winter) => sprite('tree' + col + winter, 34, 48, p => {
    p(15, 26, 4, 21, '#5a3d2c'); p(15, 26, 1, 21, '#8a6242'); p(18, 26, 1, 21, '#33211f'); if (winter) { for (const [a, b, n] of [[14, 27, -1], [19, 23, 1], [14, 20, -1], [19, 32, 1]]) for (let i = 0; i < 8; i++) { p(a + n * i, b - i, 2, 2, '#5a3d2c'); if (i % 2) p(a + n * i, b - i - 1, 2, 1, '#eef4fa'); } p(15, 14, 3, 13, '#5a3d2c'); return; }
    for (const [cx, cy, r] of [[10, 24, 8], [23, 24, 9], [16, 14, 11], [8, 17, 6], [26, 16, 6]]) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.hypot(i, j) < r - hash(i * 31 + j * 17 + cx) * 1.6) { const v = (i + j * 1.4) / r + BAYER[((cy + j) & 3) * 4 + ((cx + i) & 3)] / 14 - 0.5; p(cx + i, cy + j, 1, 1, tone(col, v < -0.75 ? 1.4 : v < -0.05 ? 1.12 : v < 0.7 ? 0.85 : 0.6)); }
  }, '#1c1a2c');
  const car = (col, dir, taxi) => sprite('car' + col + dir, 44, 20, (p, x) => {
    if (dir < 0) { x.translate(44, 0); x.scale(-1, 1); }
    p(3, 8, 38, 7, col); p(3, 8, 38, 1, tone(col, 1.5)); p(3, 12, 38, 3, tone(col, 0.7)); p(11, 2, 19, 6, col); p(12, 2, 17, 1, tone(col, 1.5)); p(9, 5, 2, 3, col); p(30, 5, 3, 3, col); p(12, 4, 8, 4, '#26355c'); p(21, 4, 8, 4, '#26355c'); p(12, 4, 4, 1, '#8fc6e8'); p(21, 4, 4, 1, '#8fc6e8'); p(20, 9, 1, 5, tone(col, 0.55)); p(22, 10, 3, 1, tone(col, 0.5)); p(39, 9, 2, 2, '#fff3b8'); p(3, 9, 2, 2, '#e8303f'); p(2, 13, 40, 1, '#aab2c4');
    if (taxi) { p(17, 0, 7, 2, '#fff3b8'); for (let i = 5; i < 38; i += 4) p(i, 11, 2, 1, '#1a1622'); } for (const q of [8, 29]) { p(q, 12, 7, 6, '#16131f'); p(q + 1, 11, 5, 8, '#16131f'); p(q + 2, 13, 3, 3, '#aab2c4'); }
  }, '#16131f');
  const train = (lit) => sprite('train' + lit, 94, 32, p => {
    p(2, 4, 90, 24, '#c3cbdc'); p(3, 3, 88, 1, '#8b94ab'); p(2, 4, 90, 2, '#f4f7ff'); for (let j = 8; j < 22; j += 3) p(2, j, 90, 1, '#a4adc3'); p(2, 21, 90, 3, '#2c63b8'); p(2, 21, 90, 1, '#6fa4ea'); p(2, 24, 90, 1, '#d23446'); p(2, 25, 90, 3, '#6b748c'); for (let j = 0; j < 5; j++) { const q = 7 + j * 17; const door = j === 1 || j === 3; p(q, 8, 12, door ? 18 : 9, '#1c2340'); p(q + 1, 9, 10, door ? 16 : 7, lit ? '#ffe08a' : '#5a86ad'); p(q + 1, 9, 10, 2, lit ? '#fff6cf' : '#a5d4ee'); if (door) p(q + 6, 9, 1, 16, '#1c2340'); else p(q + 4, 12, 3, 4, '#3a3350'); } for (const q of [8, 70]) { p(q, 28, 16, 3, '#20202e'); p(q + 2, 28, 3, 3, '#6b748c'); p(q + 11, 28, 3, 3, '#6b748c'); }
  }, '#16131f');

  CT.Art = { CW, FH, GAP, top, floorAt, letters, textWidth, foundation, pedTunnel, subTunnel, hash, canvas, person, room, nook, shell, walls, crown, braces, bareFloor, flagStar, strip, SKIN_OF, tone, dither, skyStrip, outline, sprite, cloud, disc, tree, car, train, BAYER };
})(globalThis);
