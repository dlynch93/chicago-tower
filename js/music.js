/* The soundtrack: slow, hazy mall music and city noise, played live by the browser. No audio files. */
(function (root) {
  'use strict';
  const CT = root.CT, hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const LEVEL = 3; // music against the city noise; the instruments below are written quietly
  const BPM = 74, STEP = 60 / BPM / 4; // sixteenth notes
  // [bass, chord], one per bar
  const A = [[41, [57, 60, 64, 67]], [40, [55, 59, 62, 66]], [38, [57, 60, 64, 65]], [36, [58, 62, 63, 67]], [34, [57, 60, 62, 65]], [33, [55, 60, 64, 67]], [43, [58, 62, 65, 69]], [36, [58, 62, 64, 69]]];
  const B = [[34, [57, 60, 62, 65]], [36, [58, 62, 65, 67]], [33, [55, 60, 64, 67]], [38, [57, 60, 64, 65]], [43, [58, 62, 65, 69]], [36, [58, 62, 65, 67]], [41, [57, 60, 64, 67]], [41, [55, 60, 62, 69]]];
  const SAD = [[38, [57, 60, 64, 65]], [34, [57, 60, 62, 65]], [43, [58, 62, 65, 69]], [33, [55, 61, 64, 67]]]; // while the bank is circling
  const TUNE = [69, 72, 74, 76, 77, 79, 81, 84];

  /* Home screen: a slow night drive in C sharp minor. Its own tempo, chords, sounds and tune. */
  const HSTEP = 60 / 88 / 4;
  const HOME = [[37, [56, 59, 63, 64]], [33, [56, 59, 61, 64]], [40, [56, 59, 63, 66]], [35, [54, 59, 61, 66]], [33, [56, 61, 64, 68]], [35, [54, 59, 63, 66]], [32, [54, 59, 63, 66]], [37, [56, 61, 63, 64]]];
  const HOOK = [[[0, 80, 6], [6, 78, 4], [10, 76, 6]], [[0, 73, 10], [12, 71, 2], [14, 73, 2]], [[0, 75, 6], [6, 76, 4], [10, 71, 6]], [[0, 71, 6], [6, 73, 4], [10, 75, 6]], [[0, 76, 6], [6, 80, 4], [10, 83, 6]], [[0, 78, 10], [12, 76, 2], [14, 75, 2]], [[0, 75, 6], [6, 71, 4], [10, 78, 6]], [[0, 76, 14]]]; // [step, note, length]

  class Music {
    constructor() { this.ctx = null; this.step = 0; this.music = true; this.city = true; this.volume = 0.6; this.night = false; this.trouble = false; this.note = 4; this.nextTrain = 0; this.nextHorn = 0; this.song = 'game'; }
    /* Wires up the mixer. Takes any audio context, so a test can render it offline. */
    build(ctx) {
      this.ctx = ctx; const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, filt = (type, f, to) => { const q = ctx.createBiquadFilter(); q.type = type; q.frequency.value = f; if (to) q.connect(to); return q; };
      const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 5; lim.connect(gain(0.8, ctx.destination)); /* headroom, so full volume never clips */ this.master = gain(this.volume, lim);
      this.musicBus = gain(this.music ? LEVEL : 0, this.master); this.cityBus = gain(this.city ? 1 : 0, this.master);
      this.tone = filt('lowpass', 3000, this.musicBus); const thin = this.thin = filt('highpass', 55, this.tone);
      const n = Math.floor(ctx.sampleRate * 3.4), ir = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6); }
      const hall = ctx.createConvolver(); hall.buffer = ir; hall.connect(gain(0.5, thin)); this.hall = hall; this.desk(); // an empty atrium
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.42; this.wow = gain(9); lfo.connect(this.wow); lfo.start(); // worn tape
      const len = ctx.sampleRate * 4; this.noise = ctx.createBuffer(1, len, ctx.sampleRate); const w = this.noise.getChannelData(0); for (let i = 0; i < len; i++) w[i] = Math.random() * 2 - 1;
      const air = this.hiss(0, 0, filt('lowpass', 260, gain(0.32, this.cityBus))), swell = ctx.createOscillator(), depth = gain(0.12); swell.frequency.value = 0.07; swell.connect(depth); void air; // distant traffic
      const far = gain(0.02, this.cityBus); depth.connect(far.gain); swell.start(); this.hiss(0, 0, filt('bandpass', 700, far));
    }
    /* Each song gets its own pair of faders, so the last one can fade out under the next. */
    desk() { const g = (v, to) => { const n = this.ctx.createGain(); n.gain.value = v; n.connect(to); return n; }; this.dry = g(0.8, this.thin); this.wet = g(0.5, this.hall); }
    setSong(name) {
      if (name === this.song) return; this.song = name; this.step = 0; this.note = 4; if (!this.ctx) return;
      const t = this.ctx.currentTime, old = [this.dry, this.wet]; for (const n of old) n.gain.setTargetAtTime(0, t, 0.25); setTimeout(() => old.forEach(n => n.disconnect()), 2500); this.desk(); this.at = t + 0.7;
    }
    hiss(t, dur, to) { const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true; s.connect(to); s.start(t, Math.random() * 3); if (dur) s.stop(t + dur); return s; }
    env(t, a, peak, dur, to) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); g.connect(to || this.dry); return g; }
    osc(type, f, t, dur, to, cents) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = cents || 0; if (this.wow) this.wow.connect(o.detune); o.connect(to); o.start(t); o.stop(t + dur + 0.05); return o; }
    piano(t, m, dur, v) { // soft electric piano
      const g = this.env(t, 0.006, v, dur), f = hz(m); g.connect(this.wet); const car = this.osc('sine', f, t, dur, g), idx = this.ctx.createGain(); idx.gain.setValueAtTime(f * 1.5, t); idx.gain.exponentialRampToValueAtTime(f * 0.08, t + dur * 0.5); idx.connect(car.frequency); this.osc('sine', f, t, dur, idx); const tine = this.env(t, 0.002, v * 0.12, 0.25); this.osc('sine', f * 7, t, 0.25, tine);
    }
    pad(t, notes, dur) { const g = this.ctx.createGain(), q = this.ctx.createBiquadFilter(); q.type = 'lowpass'; q.frequency.setValueAtTime(420, t); q.frequency.linearRampToValueAtTime(this.night ? 650 : 950, t + dur * 0.5); q.frequency.linearRampToValueAtTime(420, t + dur * 1.2); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.03, t + dur * 0.35); g.gain.setValueAtTime(0.03, t + dur * 0.8); g.gain.linearRampToValueAtTime(0, t + dur * 1.25); q.connect(g); g.connect(this.dry); g.connect(this.wet); for (const m of notes) for (const c of [-9, 8]) this.osc('sawtooth', hz(m), t, dur * 1.25, q, c); }
    bell(t, m, v) { const g = this.env(t, 0.004, v, 1.7); g.connect(this.wet); this.osc('sine', hz(m), t, 1.7, g); this.osc('sine', hz(m) * 4, t, 0.4, this.env(t, 0.002, v * 0.18, 0.4)); }
    drum(t, kind) {
      if (kind === 'kick') { const o = this.osc('sine', 110, t, 0.28, this.env(t, 0.003, 0.34, 0.28)); o.frequency.setValueAtTime(115, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.12); return; }
      const q = this.ctx.createBiquadFilter(), hat = kind === 'hat', g = this.env(t, 0.002, hat ? 0.035 : 0.12, hat ? 0.05 : 0.2); q.type = hat ? 'highpass' : 'bandpass'; q.frequency.value = hat ? 6500 : 1700; q.connect(g); if (!hat) g.connect(this.wet); this.hiss(t, hat ? 0.06 : 0.22, q);
    }
    /* One sixteenth note of the arrangement. */
    play(step, at) {
      const s = step % 16, bar = Math.floor(step / 16), part = Math.floor(bar / 8) % 4, song = this.trouble ? SAD : part === 2 ? B : A, [bass, chord] = song[bar % song.length], t = at + (s % 2 ? STEP * 0.22 : 0), R = Math.random, dur = STEP * 16, sparse = this.night || this.trouble;
      if (s === 0) { this.pad(t, chord, dur); chord.forEach((m, i) => this.piano(t + i * 0.018, m, 2.6, 0.075)); }
      if (!sparse && (s === 6 || s === 11) && R() < 0.7) chord.slice(1).forEach((m, i) => this.piano(t + i * 0.01, m, 1.1, 0.045));
      if (sparse && s === 8) this.piano(t, chord[(bar * 2 + 1) % 4] + 12, 2.2, 0.05);
      if (s === 0 || s === 10 || (s === 7 && !sparse && R() < 0.4)) { const g = this.env(t, 0.012, 0.2, s ? 0.55 : 1.1); this.osc('triangle', hz(s === 7 ? bass + 7 : bass), t, 1.1, g); }
      if (!this.trouble) { if (s === 0 || (s === 10 && !this.night)) this.drum(t, 'kick'); if (s === 4 || s === 12) this.drum(t, 'snare'); if (s % 2 === 0 && !this.night) this.drum(t, 'hat'); }
      if (part % 2 === 1 || part === 2) if (s % 2 === 0 && R() < (sparse ? 0.12 : 0.26)) { this.note = Math.max(0, Math.min(TUNE.length - 1, this.note + Math.floor(R() * 5) - 2)); let m = TUNE[this.note]; if (s === 0) m = chord[1 + Math.floor(R() * 3)] + 12; this.bell(t, m, 0.05); }
    }
    pluck(t, m, v) { const q = this.ctx.createBiquadFilter(), g = this.env(t, 0.004, v, 0.42); g.connect(this.wet); q.type = 'lowpass'; q.frequency.setValueAtTime(2600, t); q.frequency.exponentialRampToValueAtTime(500, t + 0.3); q.connect(g); this.osc('sawtooth', hz(m), t, 0.42, q); }
    lead(t, m, dur) { const c = this.ctx, g = c.createGain(), q = c.createBiquadFilter(), v = 0.036; q.type = 'lowpass'; q.frequency.value = 1900; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.05); g.gain.setValueAtTime(v, t + dur * 0.75); g.gain.linearRampToValueAtTime(0, t + dur + 0.25); q.connect(g); g.connect(this.dry); g.connect(this.wet); for (const d of [-7, 7]) this.osc('sawtooth', hz(m), t, dur + 0.25, q, d); this.osc('square', hz(m - 12), t, dur + 0.25, q); }
    /* The home screen song: four bars of build, then the tune, then a quieter middle, and round again. */
    playHome(step, t) {
      const s = step % 16, bar = Math.floor(step / 16), intro = bar < 4, k = intro ? bar : (bar - 4) % 24, tune = !intro && (k < 8 || k >= 16), [bass, chord] = HOME[(intro ? bar : k) % 8];
      if (s === 0) this.pad(t, chord, HSTEP * 16);
      if (s % 2 === 0) this.pluck(t, chord[[0, 2, 1, 3, 2, 1, 3, 2][s / 2]] + (s % 8 === 6 ? 24 : 12), tune ? 0.026 : 0.04);
      if (bar >= 2 && s % 2 === 0) { const g = this.env(t, 0.008, s % 4 ? 0.11 : 0.17, 0.3); this.osc('triangle', hz(s % 8 === 6 ? bass + 12 : bass), t, 0.3, g); }
      if (tune) for (const [at, m, len] of HOOK[k % 8]) if (at === s) this.lead(t, m, len * HSTEP * 0.95);
      if (!intro) { if (s === 0 || s === 8) this.drum(t, 'kick'); if (tune && (s === 4 || s === 12)) this.drum(t, 'snare'); if (s % 4 === 2) this.drum(t, 'hat'); }
      if (!intro && !tune && (s === 0 || s === 6 || s === 12)) this.bell(t, chord[(k + s) % 4] + 24, 0.035);
    }
    train(t) { // an L train rattles by
      const g = this.ctx.createGain(), q = this.ctx.createBiquadFilter(), p = this.ctx.createStereoPanner(); q.type = 'lowpass'; q.frequency.value = 420; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3, t + 4); g.gain.linearRampToValueAtTime(0, t + 9); p.pan.setValueAtTime(-0.8, t); p.pan.linearRampToValueAtTime(0.8, t + 9); q.connect(g); g.connect(p); p.connect(this.cityBus); this.hiss(t, 9, q);
      for (let i = 1; i < 14; i++) for (const d of [0, 0.13]) { const v = 0.13 * Math.sin(i / 14 * Math.PI), e = this.env(t + i * 0.62 + d, 0.002, v, 0.09, p), b = this.ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = 900; b.connect(e); this.hiss(t + i * 0.62 + d, 0.1, b); }
    }
    horn(t) { const q = this.ctx.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = 750; const e = this.ctx.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.02, t + 0.03); e.gain.setValueAtTime(0.02, t + 0.26); e.gain.linearRampToValueAtTime(0, t + 0.34); q.connect(e); e.connect(this.cityBus); e.connect(this.wet); for (const f of [392, 494]) { const o = this.ctx.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(q); o.start(t); o.stop(t + 0.4); } }
    /* Sounds for the Easter eggs, on the city channel. */
    thud(t, v) { const o = this.osc('sine', 80, t, 0.5, this.env(t, 0.004, v, 0.5, this.cityBus)); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.35); const q = this.ctx.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = 500; q.connect(this.env(t, 0.003, v * 0.5, 0.3, this.cityBus)); this.hiss(t, 0.35, q); }
    chopper(t, len, v) { // blades beating the air, louder in the middle
      const c = this.ctx, g = c.createGain(), beat = c.createGain(), lfo = c.createOscillator(), depth = c.createGain(), q = c.createBiquadFilter(), pan = c.createStereoPanner(); q.type = 'lowpass'; q.frequency.value = 520; beat.gain.value = 0.5; lfo.type = 'sawtooth'; lfo.frequency.value = 13; depth.gain.value = -0.5; lfo.connect(depth); depth.connect(beat.gain); lfo.start(t); lfo.stop(t + len);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + len * 0.25); g.gain.setValueAtTime(v, t + len * 0.75); g.gain.linearRampToValueAtTime(0, t + len); pan.pan.setValueAtTime(-0.7, t); pan.pan.linearRampToValueAtTime(0.6, t + len * 0.3); pan.pan.linearRampToValueAtTime(-0.6, t + len * 0.65); pan.pan.linearRampToValueAtTime(0.8, t + len); q.connect(beat); beat.connect(g); g.connect(pan); pan.connect(this.cityBus); this.hiss(t, len, q); }
    roar(t) { const q = this.ctx.createBiquadFilter(), g = this.env(t, 0.12, 0.7, 1.9, this.cityBus); g.connect(this.wet); q.type = 'bandpass'; q.Q.value = 2; q.frequency.setValueAtTime(420, t); q.frequency.linearRampToValueAtTime(760, t + 0.4); q.frequency.linearRampToValueAtTime(260, t + 1.8); q.connect(g); for (const f of [72, 76, 109]) { const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.35, t + 0.4); o.frequency.linearRampToValueAtTime(f * 0.7, t + 1.8); o.connect(q); o.start(t); o.stop(t + 2); } this.hiss(t, 1.8, q); }
    egg(kind) { const t = this.ctx.currentTime + 0.05, E = CT.Eggs, B = E.beats; if (kind === 'heli') return this.chopper(t, E.lap, 1.7); for (const s of B.steps) this.thud(t + s, 0.22); for (const h of B.hits) this.thud(t + h, 0.5); this.roar(t + B.roar); this.chopper(t + 6, 17, 0.9); }
    fill(until) {
      while (this.at < until) { const home = this.song === 'home'; if (this.music) home ? this.playHome(this.step, this.at) : this.play(this.step, this.at); this.step++; this.at += home ? HSTEP : STEP; }
      if (this.city) { if (until > this.nextTrain) { this.train(until); this.nextTrain = until + 45 + Math.random() * 40; } if (until > this.nextHorn) { this.horn(until); this.nextHorn = until + 18 + Math.random() * 30; } }
    }
    /* Must first be called from a click or key press; browsers block sound before that. */
    start() {
      if (!this.music && !this.city) return this.stop(); const Ctx = root.AudioContext || root.webkitAudioContext; if (!Ctx) return;
      const phone = root.navigator && root.navigator.audioSession; if (phone) phone.type = 'playback'; // iPhones mute page sound in silent mode unless it counts as media
      try { if (!this.ctx) { this.build(new Ctx()); this.at = 0.15; this.nextTrain = 14; this.nextHorn = 8; } const c = this.ctx; c.resume(); clearInterval(this.timer); this.timer = setInterval(() => { if (c.state !== 'running') return; if (this.at < c.currentTime) this.at = c.currentTime + 0.05; this.fill(c.currentTime + 0.6); }, 120); } catch (e) { this.ctx = null; /* no sound on this device */ }
    }
    stop() { clearInterval(this.timer); if (this.ctx) this.ctx.suspend(); }
    apply() { if (!this.ctx) return; const t = this.ctx.currentTime, to = (g, v) => g.gain.setTargetAtTime(v, t, 0.08); to(this.master, this.volume); to(this.musicBus, this.music ? LEVEL : 0); to(this.cityBus, this.city ? 1 : 0); }
    setMood(night, trouble) { this.night = night; this.trouble = trouble; if (this.tone) this.tone.frequency.setTargetAtTime(this.song === 'home' ? 4200 : trouble ? 1300 : night ? 2200 : 3000, this.ctx.currentTime, 1.5); }
  }
  CT.Music = Music;
})(globalThis);
