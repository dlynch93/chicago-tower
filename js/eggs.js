/* Easter eggs: a helicopter that buzzes the tower, and a giant hot dog with strong views on ketchup.
   The rules decide when they come (sim.js); this file only draws them. */
(function (root) {
  'use strict';
  const CT = root.CT, A = CT.Art, { CW, FH, hash, tone, BAYER } = A;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

  /* ---------- helicopter ---------- */
  const copter = (spin, night) => A.sprite('copter' + spin + night, 76, 36, p => {
    p(4, 13, 28, 4, '#dfe6f0'); p(4, 16, 28, 1, '#8f9ab4'); p(2, 6, 5, 10, '#58a9d8'); p(3, 6, 2, 10, '#8fd0ee'); p(spin ? 0 : 3, spin ? 9 : 4, spin ? 9 : 2, spin ? 2 : 11, '#b9c3d6');
    p(28, 10, 30, 15, '#eef3fa'); p(32, 8, 20, 2, '#eef3fa'); p(56, 13, 6, 11, '#eef3fa'); p(60, 17, 4, 6, '#dfe6f0'); p(28, 15, 30, 3, '#58a9d8'); p(28, 22, 34, 3, '#8f9ab4'); p(30, 25, 26, 1, '#6b7690'); p(28, 10, 30, 1, '#fff');
    p(50, 11, 9, 8, '#24407a'); p(51, 12, 7, 4, night ? '#ffd98a' : '#8fc6e8'); p(59, 14, 3, 6, '#24407a'); p(59, 15, 2, 3, night ? '#ffd98a' : '#8fc6e8'); p(36, 19, 1, 4, '#e8303f'); p(35, 20, 3, 2, '#e8303f'); p(44, 12, 1, 11, '#b9c3d6');
    p(33, 26, 2, 4, '#4a5068'); p(52, 26, 2, 4, '#4a5068'); p(27, 30, 34, 2, '#4a5068'); p(61, 29, 2, 2, '#4a5068'); p(41, 4, 4, 4, '#6b7690'); if (spin) p(8, 2, 68, 2, '#c7d0e0'); else p(27, 2, 30, 2, '#8f9ab4');
  }, '#16131f');
  function heli(v, x, y, dir, night, beam) {
    const c = v.x, t = v.time, art = copter(Math.floor(t * 16) % 2, night > 0.4); x = Math.round(x); y = Math.round(y);
    if (beam && night > 0.4) { c.fillStyle = 'rgba(255,240,180,.1)'; for (const w of [1, 0.6]) { c.beginPath(); c.moveTo(x + dir * 18, y + 14); c.lineTo(beam[0] - 44 * w, beam[1]); c.lineTo(beam[0] + 44 * w, beam[1]); c.fill(); } }
    c.save(); c.translate(x, y); if (dir < 0) c.scale(-1, 1); c.drawImage(art, -44, -18); c.restore();
    if (Math.floor(t * 2.5) % 2) { c.fillStyle = '#ff3a3a'; c.fillRect(x - 40 * dir - 1, y - 14, 3, 3); } else { c.fillStyle = '#7dff9a'; c.fillRect(x + 8 * dir, y + 8, 2, 2); }
  }
  /* In from the left, across the front, round the back, across the front again and away. */
  const LAP = [[0, 'L', 0, 1, 1], [4.2, 'E', 8, 1, 1], [5.2, 'E', 0, -1, 0], [9.4, 'W', -46, -1, 0], [10.4, 'W', -54, 1, 1], [15, 'R', -120, 1, 1]]; // time, place, height, facing, in front
  function lap(e, t) {
    let i = 0; while (i < LAP.length - 2 && t >= LAP[i + 1][0]) i++; const a = LAP[i], b = LAP[i + 1], k = ease((t - a[0]) / (b[0] - a[0])), at = q => ({ L: e.l, R: e.r, W: -120, E: e.w + 120 })[q];
    return { x: lerp(at(a[1]), at(b[1]), k), y: e.y + lerp(a[2], b[2], k) + Math.sin(t * 2.3) * 5, dir: b[1] === a[1] && k > 0.5 ? b[3] : a[3], front: i !== 2 && i !== 3 };
  }

  /* ---------- the hot dog ---------- */
  /* A shaded sausage of a shape between two points. */
  function tube(p, x0, y0, x1, y1, r, col) {
    const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy || 1;
    for (let y = Math.floor(Math.min(y0, y1) - r); y <= Math.max(y0, y1) + r; y++) for (let x = Math.floor(Math.min(x0, x1) - r); x <= Math.max(x0, x1) + r; x++) {
      const k = clamp(((x - x0) * dx + (y - y0) * dy) / L, 0, 1), a = (x - x0 - dx * k) / r, b = (y - y0 - dy * k) / r; if (a * a + b * b > 1) continue;
      const v = a * 0.75 + b * 0.55 + BAYER[(y & 3) * 4 + (x & 3)] / 40 - 0.2; p(x, y, 1, 1, v < -0.62 ? tone(col, 1.45) : v < -0.2 ? tone(col, 1.15) : v < 0.35 ? col : v < 0.7 ? tone(col, 0.76) : tone(col, 0.55));
    }
  }
  const DOG = '#c9492f', BUN = '#e6ad5e', GLOVE = '#f7f4ec', BOOT = '#2f62b8', X = 80;
  // hands and feet for each pose, then mouth: 0 grim, 1 roaring, 2 grinning
  const POSES = {
    walk0: [[34, 116], [124, 100], [62, 184], [104, 176], 0], walk1: [[38, 102], [120, 116], [56, 176], [98, 184], 0],
    climb0: [[42, 22], [118, 62], [56, 164], [102, 184], 0], climb1: [[42, 62], [118, 22], [56, 184], [102, 164], 0],
    wind: [[34, 96], [136, 22], [60, 180], [100, 180], 0], smash: [[34, 90], [140, 108], [60, 180], [100, 180], 1],
    roar: [[24, 22], [136, 22], [58, 182], [102, 182], 1], bye: [[36, 116], [130, 34], [62, 184], [100, 184], 2],
  };
  const dog = (pose, wink) => A.sprite('dog' + pose + wink, 160, 196, p => {
    const [L, R, F, G, mouth] = POSES[pose], arm = (sx, h) => { const ex = (sx + h[0]) / 2 + (sx < X ? -12 : 12), ey = (86 + h[1]) / 2 + 8; tube(p, sx, 86, ex, ey, 8, DOG); tube(p, ex, ey, h[0], h[1], 7, DOG); tube(p, h[0], h[1], h[0], h[1], 11, GLOVE); tube(p, h[0] + (sx < X ? 8 : -8), h[1] - 6, h[0] + (sx < X ? 9 : -9), h[1] - 9, 4, GLOVE); };
    for (const [sx, f] of [[68, F], [92, G]]) { tube(p, sx, 142, (sx + f[0]) / 2 + (sx < X ? -4 : 4), (142 + f[1]) / 2, 8, DOG); tube(p, (sx + f[0]) / 2 + (sx < X ? -4 : 4), (142 + f[1]) / 2, f[0], f[1] - 4, 7, DOG); tube(p, f[0] - 5, f[1], f[0] + 8, f[1], 9, BOOT); p(f[0] - 13, f[1] + 7, 28, 3, '#f2efe6'); }
    // sport peppers for a hairdo, then the bun and the dog in it
    tube(p, 72, 18, 58, 3, 5, '#6fae3a'); tube(p, 82, 16, 82, 1, 5, '#8cc84b'); tube(p, 90, 19, 104, 5, 5, '#6fae3a');
    tube(p, 62, 72, 62, 136, 20, BUN); tube(p, 98, 72, 98, 136, 20, BUN); tube(p, X, 34, X, 138, 21, DOG);
    for (let i = 0; i < 46; i++) { const s = i % 2 ? 1 : -1, y = 58 + Math.floor(hash(i + 11) * 88), x = X + s * (23 + Math.floor(hash(i + 71) * 13)); p(x, y, 2, 1, '#3a2418'); p(x, y - 1, 1, 1, '#fbe2ae'); }
    tube(p, 112, 84, 112, 132, 5, '#5f9a35'); for (let y = 84; y < 134; y += 6) p(110, y, 2, 2, '#b8dc7a'); // pickle spear
    for (const y of [84, 106, 128]) { tube(p, 57, y, 57, y, 8, '#dd3a2c'); p(54, y - 3, 2, 3, '#ffb09a'); p(58, y - 1, 2, 3, '#ffb09a'); } // tomato
    for (let i = 0; i < 30; i++) { const x = X + 13 + Math.floor(hash(i + 5) * 7), y = 76 + Math.floor(hash(i + 41) * 66); p(x, y, 3, 2, i % 3 ? '#35d36b' : '#8dffb0'); } // neon relish
    for (let y = 76; y < 146; y++) { const q = (y - 76) % 22, x = X - 9 + (q < 11 ? q : 22 - q) * 1.6; p(Math.round(x) - 2, y, 6, 2, '#f7cf2e'); p(Math.round(x) - 2, y, 2, 1, '#fff2a0'); p(Math.round(x) + 3, y + 1, 1, 1, '#c98f14'); } // mustard
    // face
    const eye = (x, shut) => { if (shut) { p(x - 7, 40, 14, 3, '#2a1420'); p(x - 5, 43, 10, 1, '#2a1420'); return; } for (let j = -8; j <= 8; j++) for (let i = -7; i <= 7; i++) { const d = i * i / 49 + j * j / 64; if (d <= 1) p(x + i, 40 + j, 1, 1, d > 0.78 ? '#c9d3e6' : '#fff'); } p(x - 1, 38, 5, 6, '#1a1622'); p(x, 39, 2, 2, '#fff'); };
    eye(71, 0); eye(90, wink); const mad = mouth !== 2; for (let i = 0; i < 13; i++) { p(64 + i, 27 + (mad ? Math.floor(i / 2.2) : 1), 2, 4, '#2a1420'); p(96 - i, 27 + (mad ? Math.floor(i / 2.2) : 1), 2, 4, '#2a1420'); }
    if (mouth === 1) { p(68, 53, 24, 16, '#2a0f18'); p(66, 55, 28, 12, '#2a0f18'); p(69, 53, 22, 4, '#fff'); p(71, 65, 18, 3, '#fff'); p(74, 60, 13, 5, '#e8606a'); } else if (mouth === 2) { p(66, 53, 28, 3, '#2a0f18'); p(68, 55, 24, 6, '#fff'); p(71, 61, 18, 2, '#2a0f18'); p(64, 50, 3, 4, '#2a0f18'); p(93, 50, 3, 4, '#2a0f18'); } else { p(69, 57, 22, 3, '#2a0f18'); p(67, 59, 3, 3, '#2a0f18'); p(90, 59, 3, 3, '#2a0f18'); }
    arm(50, L); arm(110, R);
  }, '#1a1220');
  const bubble = () => A.sprite('ketchup', 109, 34, p => { p(3, 0, 102, 22, '#fff'); p(1, 2, 106, 18, '#fff'); p(12, 22, 12, 4, '#fff'); p(12, 26, 7, 4, '#fff'); p(12, 30, 3, 3, '#fff'); A.letters(p, 'NO KETCHUP!', 10, 6, '#d8222f', 2); }, '#1a1220');
  const boom = i => A.sprite('boom' + i, 56, 56, p => { for (let y = 0; y < 56; y++) for (let x = 0; x < 56; x++) { const a = Math.atan2(y - 28, x - 28), d = Math.hypot(x - 28, y - 28), r = 17 + 9 * Math.cos(a * 8 + i * 1.2); if (d < r * 0.5) p(x, y, 1, 1, '#fff'); else if (d < r * 0.78) p(x, y, 1, 1, '#ffe45c'); else if (d < r) p(x, y, 1, 1, '#ff7a2c'); } });

  // The story in seconds: he walks up, climbs, roars, pounds, slides down and strolls off.
  const S = { walk: 5, climb: 9, roar: 11.5, pound: 18.5, slide: 21, wave: 23, end: 29 }, HIT = 1.4;
  const hits = [0, 1, 2, 3, 4].map(i => S.roar + i * HIT + 0.85), stepsAt = []; for (let t = 0.4; t < S.walk; t += 0.5) stepsAt.push(t); for (let t = S.wave + 0.4; t < S.end - 1; t += 0.5) stepsAt.push(t);

  CT.Eggs = {
    beats: { steps: stepsAt, hits, roar: S.climb + 0.1, slide: S.pound, length: S.end }, lap: 15,
    start(v, kind) {
      const T = v.T, w = T.width * CW, half = v.W / v.d / v.cam.z / 2, roof = -T.floors * FH, l = clamp(v.cam.x - half - 90, -900, -240), r = clamp(v.cam.x + half + 90, w + 240, w + 900), e = { kind, t0: v.time, w, l, r };
      if (kind === 'heli') e.y = clamp(v.cam.y - 10, roof - 20, -6 * FH);
      else { e.feet = clamp(v.cam.y + 80, roof + 210, -4 * FH); const f = clamp(Math.round((-e.feet + 90) / FH), 1, T.floors); e.x0 = A.walls(T, 1)[0] + 20; e.x1 = A.walls(T, f)[0] + 44; }
      return e;
    },
    /* How far the screen jumps, for footsteps and punches. */
    jolt(v) { const e = v.egg, t = v.time - e.t0; if (e.kind !== 'dog' || v.still) return 0; for (const h of hits) if (t >= h && t < h + 0.3) return Math.sin((t - h) * 60) * 5 * (1 - (t - h) / 0.3); for (const s of stepsAt) if (t >= s && t < s + 0.12) return (Math.floor((t - s) * 50) % 2 ? 1 : -1) * 1.2; return 0; },
    draw(v, layer, night) {
      const e = v.egg, t = v.time - e.t0, x = v.x;
      if (e.kind === 'heli') { if (t > 15) { if (layer === 'front') v.egg = null; return; } const q = lap(e, t); if (q.front === (layer === 'front')) heli(v, q.x, q.y, q.dir, night, q.front && [clamp(q.x + q.dir * 40, 30, e.w - 30), q.y + 150]); return; }
      const over = v.still ? t > 10 : t > S.end; if (over) { if (layer === 'front') v.egg = null; return; }
      const up = v.still ? 1 : t < S.climb ? ease((t - S.walk) / (S.climb - S.walk)) : 1 - ease((t - S.pound) / (S.slide - S.pound)); let px = lerp(e.x0, e.x1, up), feet = lerp(2, e.feet, up), pose = 'roar', wink = 0, back = false, hit = -1;
      if (!v.still) {
        if (t < S.walk) { px = lerp(e.l, e.x0, t / S.walk); pose = 'walk' + Math.floor(t * 2) % 2; feet -= Math.abs(Math.sin(t * Math.PI * 2)) * 5; }
        else if (t < S.climb) pose = 'climb' + Math.floor(t * 4) % 2;
        else if (t < S.roar) { pose = 'roar'; px += Math.sin(t * 40) * 1.5; }
        else if (t < S.pound) { const k = (t - S.roar) % HIT; pose = k < 0.85 ? 'wind' : 'smash'; if (k >= 0.85 && k < 1.2) hit = (k - 0.85) / 0.35; }
        else if (t < S.slide) pose = 'climb0'; else if (t < S.wave) { pose = 'bye'; wink = t > S.slide + 0.8 && t < S.slide + 1.5 ? 1 : 0; }
        else { back = true; px = lerp(e.x0, e.l - 60, (t - S.wave) / (S.end - S.wave)); pose = 'walk' + Math.floor(t * 2) % 2; feet -= Math.abs(Math.sin(t * Math.PI * 2)) * 5; }
      }
      // two news helicopters come to look
      if (!v.still && t > S.walk + 1 && t < S.wave) for (let i = 0; i < 2; i++) { const a = t * 0.9 + i * Math.PI, inn = 1 - ease((t - S.walk - 1) / 3), out = ease((t - S.slide) / 2), hx = px + Math.cos(a) * 190 + (i ? 1 : -1) * (inn + out) * 900, hy = lerp(-160, e.feet, up) - 130 - i * 36 + Math.sin(a) * 26 - out * 200; if (Math.sin(a) > 0 === (layer === 'front')) heli(v, hx, hy, Math.sin(a) > 0 ? -1 : 1, night, Math.sin(a) > 0 && [px, feet - 90]); }
      if (layer !== 'front') return;
      x.save(); x.translate(Math.round(px), Math.round(feet)); if (back) x.scale(-1, 1); x.drawImage(dog(pose, wink), -X, -194); x.restore();
      if (hit >= 0) { x.drawImage(boom(Math.floor(hit * 3)), Math.round(px) + 34, Math.round(feet) - 114); for (let i = 0; i < 12; i++) { const a = hash(i + 3) * 6.28, d = hit * (30 + hash(i) * 50); x.fillStyle = ['#8fd0ee', '#c3cbdc', '#6a6578'][i % 3]; x.fillRect(px + 60 + Math.cos(a) * d, feet - 86 + Math.sin(a) * d * 0.6 + hit * hit * 60, 3, 3); } }
      if (v.still || (t > S.climb + 0.3 && t < S.roar) || (t > S.roar + 2 * HIT && t < S.roar + 3.6 * HIT)) x.drawImage(bubble(), Math.round(px) + 34, Math.round(feet) - 226);
    },
  };
})(globalThis);
