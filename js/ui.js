/* Menus, panels, input and the main loop. */
(function (root) {
  'use strict';
  const CT = root.CT, { TOWERS, UNITS, SHAFTS, RULES, MONTHS, Game, View, floorName } = CT, A = CT.Art, $ = id => document.getElementById(id);
  const usd = n => (n < 0 ? '−$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
  const short = n => { const a = Math.abs(n), s = n < 0 ? '−$' : '$'; return a >= 1e6 ? s + (a / 1e6).toFixed(a >= 1e8 ? 0 : a >= 1e7 ? 1 : 2) + 'M' : a >= 1e4 ? s + Math.round(a / 1e3) + 'K' : s + Math.round(a).toLocaleString('en-US'); };
  const stars = n => [1, 2, 3, 4, 5].map(i => `<i class="star${i <= n ? ' on' : ''}"></i>`).join('');
  const when = m => `${MONTHS[m % 12]}, year ${Math.floor(m / 12) + 1}`;
  const SAVE = 'chicago-tower-save-v1', still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = { get() { try { return localStorage.getItem(SAVE); } catch (e) { return null; } }, set(v) { try { localStorage.setItem(SAVE, v); return true; } catch (e) { return false; } }, clear() { try { localStorage.removeItem(SAVE); } catch (e) { /* storage is off */ } } };
  const embedded = (() => { try { return root.self !== root.top; } catch (e) { return true; } })();

  const view = new View($('view')); view.still = still; CT.view = view;
  let g = null, speed = 1, tool = null, sel = null, acc = 0, drag = null, ghost = null, mouse = null, saveWarned = false, fc = null, chosen = 'tribune', bankrupt = false, infoKey = '';

  /* ---------- sound ---------- */
  const tunes = new CT.Music(), SOUND = 'chicago-tower-sound'; let muted = false;
  try { const p = JSON.parse(localStorage.getItem(SOUND)); if (p) { tunes.music = p.music !== false; tunes.city = p.city !== false; tunes.volume = Math.max(0, Math.min(1, Number.isFinite(p.volume) ? p.volume : 0.6)); muted = !!p.muted; } } catch (e) { /* use the defaults */ }
  function sound() { try { localStorage.setItem(SOUND, JSON.stringify({ music: tunes.music, city: tunes.city, volume: tunes.volume, muted })); } catch (e) { /* storage is off */ } $('sound').setAttribute('aria-pressed', !muted && tunes.volume > 0); tunes.setSong(g ? 'game' : 'home'); tunes.apply(); if (muted || document.hidden) tunes.stop(); else tunes.start(); if (!g) tunes.setMood(false, false); lamp(); if (tunes.ctx) tunes.ctx.onstatechange = lamp; }
  const playing = () => !muted && !!tunes.ctx && tunes.ctx.state === 'running', tuneOn = () => playing() && tunes.music && tunes.volume > 0, lamp = () => $('hSound').setAttribute('aria-pressed', tuneOn());
  const audible = () => { muted = false; if (!tunes.volume) tunes.volume = 0.6; }, mute = () => { if (muted || !tunes.volume) audible(); else muted = true; sound(); };
  $('hSound').onclick = () => { if (tuneOn()) muted = true; else { audible(); tunes.music = true; } sound(); };
  // browsers hold sound back until the first click, tap or key, so the home screen starts its music then
  const wake = e => { if (muted || playing()) return; if (e.target.closest && e.target.closest('#hSound')) return; sound(); }; addEventListener('click', wake); addEventListener('touchend', wake); /* iPhones may send no click for a tap on the picture */ addEventListener('keydown', wake);

  /* ---------- sharing ---------- */
  const LINK = document.querySelector('link[rel=canonical]').href;
  function share() {
    const s = g && g.s, words = s && s.totals.peakPop > 0 ? `I’m running the ${g.T.name}: ${s.stars} ${s.stars === 1 ? 'star' : 'stars'}, ${$('pop').textContent} people. Can you keep a Chicago landmark out of foreclosure?` : 'Can you keep a Chicago landmark out of foreclosure?', q = encodeURIComponent;
    dialog(`<h2>Share Chicago Tower</h2><img class="shot" src="share-card.png" width="1200" height="630" alt="Chicago Tower home screen: the Tribune, Hancock and Sears towers at dusk"><p>${words}</p><label class="link">Link <input id="sLink" readonly value="${LINK}"></label><div class="acts">${navigator.share ? '<button class="main" id="sSend">Share</button>' : ''}<button id="sCopy"${navigator.share ? '' : ' class="main"'}>Copy link</button><a class="btn" href="https://www.facebook.com/sharer/sharer.php?u=${q(LINK)}" target="_blank" rel="noopener">Facebook</a><a class="btn" href="https://x.com/intent/post?text=${q(words)}&url=${q(LINK)}" target="_blank" rel="noopener">X</a><a class="btn" href="share-card.png" download="chicago-tower.png">Save image</a></div><p id="sNote" role="status"></p>`);
    const note = t => { if ($('sNote')) $('sNote').textContent = t; }, box = $('sLink'); box.onfocus = () => box.select();
    const copy = async () => { let ok = false; try { await navigator.clipboard.writeText(LINK); ok = true; } catch (e) { box.focus(); box.select(); try { ok = document.execCommand('copy'); } catch (e2) { /* told below */ } } note(ok ? 'Link copied.' : 'Copying is blocked here. The link is selected, so you can copy it yourself.'); };
    $('sCopy').onclick = copy; if ($('sSend')) $('sSend').onclick = () => navigator.share({ title: 'Chicago Tower', text: words, url: LINK }).catch(e => { if (e.name !== 'AbortError') copy(); });
  }
  $('hShare').onclick = share;

  /* ---------- title screen ---------- */
  function title(asBankrupt) {
    bankrupt = !!asBankrupt; g = null; sound(); $('game').hidden = true; $('title').hidden = false; $('dlg').open && $('dlg').close();
    $('pitch').textContent = bankrupt ? 'Your credit is shot. Take over a worn-out tower and climb back.' : 'Fill an empty landmark. Keep the bank away.';
    $('pick').innerHTML = Object.values(TOWERS).map(T => `<button role="radio" data-t="${T.id}" aria-checked="${T.id === chosen}"><span>${T.name}</span></button>`).join('');
    card(); paintTitle();
  }
  function card() {
    const T = TOWERS[chosen], k = bankrupt, old = k ? null : Game.load(store.get());
    $('card').innerHTML = `<div><h2>${T.name}</h2><p>${k ? 'A run-down tower with little cash and an 11% loan. Reach three stars to restore your credit.' : T.blurb}</p></div>
      <dl><div><dt>Difficulty</dt><dd>${T.difficulty}</dd></div><div><dt>Floors</dt><dd>${T.floors}</dd></div><div><dt>Cash</dt><dd>${short(T.cash * (k ? 0.35 : 1))}</dd></div><div><dt>Mortgage</dt><dd>${short(T.loan * (k ? 0.45 : 1))}</dd></div></dl>
      <div class="go"><button class="main" id="start">${k ? 'Take over this tower' : 'Buy this tower'}</button>${old ? `<button id="resume">Continue ${old.T.short}${old.s.over ? '' : ', ' + when(old.s.month)}</button>` : ''}</div>`;
    $('start').onclick = () => { const go = () => begin(new Game(chosen, { bankrupt })); if (old && !old.s.over) ask('Replace your saved game?', `Buying this tower ends your game at the ${old.T.name}. This can’t be undone.`, 'Buy and replace', go); else go(); };
    if (old) $('resume').onclick = () => begin(old, true);
  }
  $('pick').onclick = e => { const b = e.target.closest('button'); if (!b) return; chosen = b.dataset.t; for (const x of $('pick').children) x.setAttribute('aria-checked', x === b); card(); paintTitle(); };
  let poster = null;
  function paintTitle() { if ($('title').hidden) return; poster = poster || new CT.Title($('sky')); const r = poster.layout({ card: innerHeight - $('card').getBoundingClientRect().top }); $('title').style.setProperty('--logo', r.logoBottom + 'px'); $('title').style.setProperty('--cols', r.cols); poster.draw(still ? 1 : clock, chosen); }
  let clock = 1, tick = 0;
  function animateTitle(dt) { clock += dt; tick += dt; if (tick < 0.07 || still || !poster) return; tick = 0; poster.draw(clock, chosen); }

  /* ---------- start and save ---------- */
  const pads = () => innerWidth <= 760 ? { l: 0, r: 58, t: 52, b: 108 } : { l: 226, r: innerWidth > 900 ? 366 : 62, t: 56, b: 10 };
  function begin(game, resumed) {
    g = game; root.CT.game = g; sound(); $('title').hidden = true; $('game').hidden = false; tool = null; sel = null; ghost = null; acc = 0; $('toasts').innerHTML = ''; $('goal').classList.remove('open');
    view.resize(); view.use(g); view.fit(pads()); view.street({ ...pads(), b: innerWidth <= 760 ? 210 : 100 }); setSpeed(resumed ? 0 : 1); palette(); hud(true); save(); $('info').hidden = true;
    if (g.s.over) return sold(); if (resumed) toast({ tone: 'info', title: 'Paused', text: 'Your tower is as you left it. Press 1× to continue.' });
    tell();
  }
  function save() { if (!g) return; if (!store.set(g.save()) && !saveWarned) { saveWarned = true; toast({ tone: 'bad', title: 'This game won’t be saved', text: embedded ? 'Your browser blocks saving inside this page. Open the game in its own tab from the menu to keep your progress.' : 'Your browser is blocking saved data for this site.' }); } }
  addEventListener('visibilitychange', () => { if (document.hidden) save(); sound(); }); addEventListener('pagehide', save);
  function setSpeed(s) { speed = s; for (const b of $('speed').children) { b.classList.toggle('on', +b.dataset.s === s); b.setAttribute('aria-pressed', +b.dataset.s === s); } }
  $('speed').onclick = e => { const b = e.target.closest('button'); if (b) setSpeed(+b.dataset.s); };

  /* ---------- build list ---------- */
  function palette() {
    const groups = { 'Getting around': ['local', 'express', 'skylobby', 'escalator'], Homes: [], Work: [], Shops: [], Visitors: [], Services: [], Underground: [] };
    for (const k in UNITS) if (UNITS[k].group !== 'Elevators') groups[UNITS[k].group].push(k);
    const nav = $('build'); nav.innerHTML = '';
    for (const name in groups) { const h = document.createElement('h2'); h.textContent = name; nav.append(h);
      for (const k of groups[name]) { const b = document.createElement('button'), S = SHAFTS[k], U = UNITS[k]; b.className = 'unit'; b.dataset.k = k; b.title = (S || U).tip; const c = A.canvas(S ? 58 : Math.min(116 * (U.h || 1), U.w * 16), 26 * (S ? 1 : U.h || 1)), x = c.getContext('2d');
        if (S) { x.fillStyle = '#12161e'; x.fillRect(16, 0, 26, 26); x.fillStyle = k === 'express' ? '#8fd0ee' : '#c9a56a'; x.fillRect(16, 0, 2, 26); x.fillRect(40, 0, 2, 26); x.fillStyle = '#ffeec2'; x.fillRect(22, 6, 14, 17); x.fillStyle = '#6d7885'; x.fillRect(28, 6, 2, 17); } else x.drawImage(A.room(k, view.look({ type: k, f: 1 }), 'day'), 0, 0);
        const n = document.createElement('b'), p = document.createElement('span'); n.textContent = (S || U).name; b.append(c, n, p); nav.append(b); } }
    prices();
  }
  function prices() { for (const b of $('build').querySelectorAll('.unit')) { const k = b.dataset.k, S = SHAFTS[k], U = UNITS[k], lock = U && U.star > g.s.stars, cost = S ? g.shaftCost(k, 10, 2) : U.cost; b.classList.toggle('locked', !!lock); b.classList.toggle('poor', !lock && g.s.cash < cost); b.classList.toggle('on', tool === k); b.setAttribute('aria-pressed', tool === k); b.lastChild.textContent = lock ? `Unlocks at ${U.star} stars` : S ? `${usd(S.perFloor)} a floor` : usd(cost); } }
  $('build').onclick = e => { const b = e.target.closest('.unit'); if (b) pickTool(b.dataset.k === tool ? null : b.dataset.k); };
  function lights() { view.needs = tool && UNITS[tool] ? g.lacking(tool) : null; } // floors that need the unit in hand
  /* Picks the unit tenants are asking for and shows the floors that need it. */
  function answer(what) { pickTool(what === 'food' ? 'hotdog' : what); $('goal').classList.remove('open'); const f = Object.keys(view.needs).map(Number).sort((a, b) => a - b); if (f.length) view.show(f[f.length >> 1]); }
  function pickTool(k) { tool = k; drag = null; ghost = k ? { tool: true } : null; $('tag').hidden = true; lights(); if (k) { sel = null; showTool(); } else info(); prices(); hint(); view.map($('map')); $('view').style.cursor = k ? 'crosshair' : 'grab'; }
  function showTool() {
    const S = SHAFTS[tool], U = UNITS[tool], box = $('info'), gold = view.needs && Object.keys(view.needs).length ? 'Gold floors need one. They turn green where your spot would reach them.' : '', r = (a, b) => `<div class="row"><span>${a}</span><span>${b}</span></div>`; infoKey = '';
    const T = g.T, range = t => g.income(t, 1) === g.income(t, T.floors) ? usd(g.income(t, 1)) : `${usd(g.income(t, Math.ceil(T.floors * (U.top || 0)) || 1))} to ${usd(g.income(t, T.floors))}`;
    box.innerHTML = `<button class="x plain" aria-label="Stop building">×</button><h2>${(S || U).name}</h2><p>${(S || U).tip}</p>${gold && `<p class="gold">${gold}</p>`}` + (S ? r('Shaft', usd(S.perFloor) + ' a floor') + r('Two cars', usd(S.car * 2)) + r('Upkeep', usd(S.carUpkeep) + ' a car each month') + '<p style="margin-top:8px">Drag up or down to size it, or click a floor to run it down as far as it can go.</p>'
      : r('Cost', usd(U.cost)) + (U.sale ? r('Sells for', `${usd(U.sale)} to ${usd(U.sale * 1.4)}`) + r('Monthly dues', usd(U.rent)) : U.rent ? r('Rent each month', range(tool)) : U.take ? r('Takings each month', 'up to ' + usd(U.take)) : '') + (U.serves ? r('Customers', folks(U)) : '') + (U.flow ? r('People passing by', U.winter ? `+${U.flow}, or +${U.winter} in the cold` : '+' + U.flow) : '') + r('Upkeep each month', usd(U.upkeep)) + (U.star > g.s.stars ? `<p class="warnbox" style="margin-top:8px">Unlocks when your tower has ${U.star} stars.</p>` : '<p style="margin-top:8px">Click to place one. Drag to fill a row or a block.</p>'));
    box.hidden = innerWidth <= 760 && !(U && U.star > g.s.stars) ? true : false; box.querySelector('.x').onclick = () => pickTool(null); if (innerWidth <= 760) toast({ tone: 'info', title: (S || U).name, text: gold ? 'Gold floors need one. Tap a spot near them.' : (S || U).tip }, 3500);
  }

  const WHO = { homes: 'residents', office: 'office workers', hotel: 'hotel guests' }, folks = U => { const t = U.serves.map(k => WHO[k]).join(' and '); return t[0].toUpperCase() + t.slice(1); };

  /* ---------- selected item ---------- */
  function why(u) {
    const U = UNITS[u.type]; if (!g.open(u)) return 'Nobody can get here. Connect this floor to the street by elevator or escalator.';
    if (u.occ || U.kind === 'service') return ''; const m = g.mood(u); if (m.target < 38) return 'Empty: conditions here are too poor to attract a tenant.';
    return g.demand[U.kind] <= 0.02 ? `Empty: no more ${U.kind === 'homes' ? 'residents' : 'companies'} want to move in right now. Earn another star to raise demand.` : 'Empty: looking for a tenant.';
  }
  function info() {
    const box = $('info'); if (tool) return; if (sel && !g.byId.get(sel)) sel = null; if (!sel) { box.hidden = true; infoKey = ''; return; }
    const o = g.byId.get(sel), r = (a, b, c) => `<div class="row"><span>${a}</span><span class="${c || ''}">${b}</span></div>`; let h = '<button class="x plain" aria-label="Close">×</button>';
    if (o.kind) {
      const S = SHAFTS[o.kind], w = g.shaftWait.get(o.id), use = Math.round(100 * g.load.get(o.id) / g.capacity(o)), dead = ![...g.depth.keys()].some(f => g.stops(o, f)), idle = o.kind === 'express' && ![...g.lobbies, ...g.decks].some(f => g.stops(o, f) && f !== 1);
      h += `<h2>${S.name}</h2>` + (dead ? '<p class="warnbox">Not connected. It needs to reach floor 1 or a sky lobby.</p>' : idle ? '<p class="warnbox">No stops yet. Build a sky lobby on a floor this elevator passes.</p>' : o.broken ? '<p class="warnbox">One car is out of service this month.</p>' : '') + r('Floors', `${floorName(o.f0)} to ${floorName(o.f1)}`) + r('Cars', `${o.cars} of ${S.maxCars}`) + r('Average wait', Math.round(w) + ' seconds', w > 52 ? 'neg' : w < 34 ? 'pos' : '') + r('Load', use + '%') + r('Upkeep each month', usd(S.carUpkeep * o.cars))
        + `<div class="acts"><button data-a="car" ${o.cars >= S.maxCars ? 'disabled' : ''}>Add car, ${short(S.car)}</button><button data-a="up1">Up 1</button><button data-a="up5">Up 5</button><button data-a="dn1">Down 1</button><button data-a="rmShaft" class="danger">Remove, get ${short(g.worth(o.id))}</button></div>`;
    } else {
      const U = UNITS[o.type], m = g.mood(o), w = why(o), rated = m.base; h += `<h2>${U.name}, floor ${floorName(o.f)}</h2>` + (w ? `<p class="warnbox">${w}</p>` : '');
      if (rated) { const v = Math.round(o.occ ? o.sat : m.target); h += r(o.occ ? 'Mood' : 'Appeal', v + ' of 100') + `<div class="meter"><i style="width:${v}%;background:${v > 60 ? 'var(--good)' : v > 42 ? 'var(--warn)' : 'var(--red)'}"></i></div>` + m.why.map(([t, n]) => r(t, (n > 0 ? '+' : '−') + Math.abs(n), n > 0 ? 'pos' : 'neg')).join(''); }
      if (U.kind === 'shop' && o.occ) {
        const p = Math.min(100, Math.round(100 * g.trade(o))), loud = U.quiet && g.noiseAt(o) >= 1, slow = U.view && g.waitAt(o.f) > 45;
        h += r(U.serves || U.view ? 'Business' : 'Foot traffic', p + '%') + `<div class="meter"><i style="width:${p}%"></i></div>` + (loud ? '<p>Noise next door is costing it customers.</p>' : '') + (slow ? '<p>Diners are tired of waiting for the elevator.</p>' : '')
          + (p < 45 && !loud && !slow ? U.serves ? `<p>Too few customers. It needs more ${U.serves.map(k => WHO[k]).join(' or ')} ${U.range < 100 ? `within ${U.range} floors` : 'in the tower'}, or fewer places like it.</p>` : '<p>Too few people pass by. More tenants nearby would help, or fewer competing shops.</p>' : '');
      }
      if (U.rent || U.take) h += r('Earns each month', usd(g.earns(o))); h += r('Upkeep each month', usd(U.upkeep)) + r('Condition', Math.round(o.cond) + '%', o.cond < 50 ? 'neg' : '') + (U.flow && g.open(o) ? r('People passing by', '+' + (U.winter && (g.s.month % 12 >= 10 || g.s.month % 12 < 3) ? U.winter : U.flow)) : '') + r('Elevator wait', g.open(o) ? Math.round(g.waitAt(g.reach(o.f) ? o.f : o.f + 1)) + ' seconds' : 'No elevator');
      const c = g.renovateCost(o); h += `<div class="acts">${o.cond < 95 ? `<button data-a="fix">Renovate, ${short(c)}</button>` : ''}<button data-a="rm" class="danger">Remove${o.sold ? '' : ', get ' + short(g.worth(o.id))}</button></div>`;
    }
    if (h !== infoKey) { infoKey = h; box.innerHTML = h; } box.hidden = false;
  }
  function act(r) { if (r && !r.ok) toast({ tone: 'bad', title: 'Can’t do that', text: r.why }, 2600); hud(true); return r && r.ok; }
  $('info').onclick = e => {
    const b = e.target.closest('button'); if (!b || tool) return; if (b.classList.contains('x')) { sel = null; return info(); }
    const id = sel, o = g.byId.get(id); ({ car: () => act(g.addCar(id)), up1: () => act(g.extendShaft(id, 1, 1)), up5: () => act(g.extendShaft(id, 1, 5)), dn1: () => act(g.extendShaft(id, -1, 1)), fix: () => act(g.renovate([id])), rm: () => { act(g.demolish('unit', id)); }, rmShaft: () => ask('Remove this elevator?', 'Tenants who can’t reach their floor another way will leave.', 'Remove elevator', () => act(g.demolish('shaft', id))) })[b.dataset.a](o);
  };

  /* ---------- numbers on screen ---------- */
  function hud(all) {
    if (!g) return; const s = g.s; fc = g.forecast(); const set = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; };
    set('tName', g.T.name); set('date', when(s.month) + (s.bankrupt ? ', bankrupt' : '')); set('cash', short(s.cash)); $('cash').className = s.cash < 0 ? 'neg' : ''; set('net', (fc.net > 0 ? '+' : '') + short(fc.net)); $('net').className = fc.net < 0 ? 'neg' : 'pos'; set('pop', g.pop.toLocaleString('en-US'));
    const st = stars(s.stars); if ($('stars').dataset.n != s.stars) { $('stars').innerHTML = st; $('stars').dataset.n = s.stars; }
    const D = s.distress, al = s.over ? '' : D.stage === 'foreclosure' ? `Foreclosure: the bank sells the tower in ${D.left} month${D.left === 1 ? '' : 's'} unless cash is above zero.` : D.stage === 'late' ? 'Late on your bills. Get cash above zero or the bank will foreclose.' : s.cash < 0 ? 'Cash is below zero. You can’t build until it recovers.' : ''; $('alarm').hidden = !al; $('game').classList.toggle('red', !!al); set('alarm', al);
    prices(); info(); goal(); hint(); lights(); view.map($('map')); if (tunes.ctx) tunes.setMood(view.clock > 20 || view.clock < 5.5, s.distress.stage === 'foreclosure');
  }
  function goal() {
    const s = g.s, n = g.goal(), bar = (v, t) => `<div class="row"><span>${t}</span><span>${v > 0.66 ? 'High' : v > 0.25 ? 'Some' : v > 0.02 ? 'Low' : 'None'}</span></div><div class="meter"><i style="width:${Math.max(3, v * 100)}%"></i></div>`, row = (ok, t, v) => `<div class="row${ok ? ' done' : ''}"><span>${t}</span><span>${v}</span></div>`; let h;
    if (n) h = `<h2>Next star</h2>` + row(g.pop >= n.pop, 'People', `${g.pop} of ${n.pop}`) + row(g.avgMood >= n.mood, 'Average mood', `${Math.round(g.avgMood)} of ${n.mood}`) + row(fc.net > 0, 'Monthly profit', fc.net > 0 ? 'Yes' : 'Not yet');
    else if (!s.landmark) h = `<h2>Become a Landmark</h2><p>Five stars. Now pay off the mortgage.</p>` + row(false, 'Mortgage left', short(s.loan)); else h = '<h2>Chicago Landmark</h2><p>You did it. Keep building for as long as you like.</p>';
    const ask = m => `<button class="row need" data-need="${m.what}"><span>${m.name}</span><span>${m.units ? `${m.units} unit${m.units === 1 ? '' : 's'}` : 'Covered'}</span></button>`, miss = g.wanted(), soon = g.coming();
    if (miss.length) h += '<div class="sub">Missing nearby</div>' + miss.slice(0, 4).map(ask).join(''); if (soon.length) h += `<div class="sub">Wanted at ${s.stars + 1} stars</div>` + soon.map(ask).join('');
    h += '<div class="sub">Who wants to move in</div>' + bar(g.demand.homes, 'Residents') + bar(g.demand.office, 'Companies') + bar(g.demand.hotel, 'Hotel guests'); if ($('goal').dataset.h !== h) { $('goal').dataset.h = h; $('goal').innerHTML = h; }
  }
  const hushed = new Set(); $('goal').onclick = e => { const b = e.target.closest('[data-need]'); if (b) answer(b.dataset.need); }; $('hint').onclick = e => { const b = e.target.closest('[data-need]'); if (b) return answer(b.dataset.need); if (e.target.closest('button')) { hushed.add($('hint').querySelector('b').textContent); hint(); } };
  function hint() {
    const s = g.s, u = s.units, has = k => u.some(x => UNITS[x.type].kind === k), top = Math.max(0, ...s.shafts.map(e => e.f1)); let h = null;
    if (!s.shafts.length) h = ['Start with an elevator', 'Choose Local elevator, then click about ten floors up. It runs down to the street. The shell is empty and floors above 3 need a ride.'];
    else if (u.filter(x => UNITS[x.type].kind === 'office').length < 4) h = ['Rent out some offices', 'Offices pay best early on. Choose Office, then drag across a few floors to fill them.'];
    else if (!has('homes')) h = ['Add apartments', 'Residents and companies are separate markets, so build for both. Higher floors earn more.'];
    else if (!has('shop')) h = ['Use the street', 'A hot dog stand or shop on floors 1 to 3 catches people walking by.'];
    else if (u.length > 14 && !u.some(x => x.type === 'maintenance')) h = ['Hire a maintenance crew', 'Units wear out without one. Each crew covers 15 floors up and down.'];
    else if (s.stars >= 2 && g.wanted().length) { const m = g.wanted()[0]; h = [m.what === 'food' ? 'They want somewhere to eat' : `They want a ${m.name.toLowerCase()}`, `${m.units} units have no ${m.name.toLowerCase()} within reach, and it hurts their mood. <br><button data-need="${m.what}">Show me where</button>`]; }
    else if (s.stars >= 2 && u.length > 18 && !u.some(x => x.f < 1)) h = ['Dig down', `There are ${g.T.below} levels under the street. Shops, clubs, gyms and pools can go there, and a Pedway or CTA connection brings them customers.`];
    else if (g.T.floors > 40 && top >= 24 && !s.shafts.some(e => e.kind === 'express')) h = ['Going higher', 'Local elevators stop at 30 floors. Run an express beside it, add a sky lobby at the top, and start a new local elevator from that floor.'];
    const t = h && !hushed.has(h[0]) ? `<button class="x plain" aria-label="Hide this tip">×</button><b>${h[0]}</b>${h[1]}` : ''; if ($('hint').dataset.h !== t) { $('hint').dataset.h = t; $('hint').innerHTML = t; } $('hint').hidden = !t || s.cash < 0 || (!!tool && t.includes('data-need')) || (innerWidth <= 760 && !$('info').hidden);
  }
  function toast(n, ms) { const d = document.createElement('div'); d.className = 'toast ' + n.tone; if (n.title) { const b = document.createElement('b'); b.textContent = n.title; d.append(b); } d.append(n.text); $('toasts').append(d); while ($('toasts').children.length > 4) $('toasts').firstChild.remove(); setTimeout(() => d.remove(), ms || 7000); }

  function tell() { for (const n of g.news.splice(0)) { if (n.egg) surprise(n.egg); if (n.text) toast(n); } }
  function surprise(kind) { if (view.egg) return; view.play(kind); if (view.egg && !view.still && playing()) tunes.egg(kind); }
  let typed = ''; // type a magic word to see one early; it changes nothing in the game

  /* ---------- dialogs ---------- */
  let wasSpeed = 1;
  function dialog(html, locked) { const d = $('dlg'); if (!d.open) { wasSpeed = speed; setSpeed(0); } d.innerHTML = (locked ? '' : '<button class="x plain" data-x aria-label="Close">×</button>') + html; d.dataset.locked = locked ? 1 : ''; if (!d.open) d.showModal(); d.scrollTop = 0; }
  function shut() { $('dlg').close(); }
  $('dlg').addEventListener('close', () => { if (g && !g.s.over) setSpeed(wasSpeed); }); $('dlg').addEventListener('cancel', e => { if ($('dlg').dataset.locked) e.preventDefault(); }); $('dlg').addEventListener('click', e => { if (e.target.closest('[data-x]') || (e.target === $('dlg') && !$('dlg').dataset.locked)) shut(); });
  function ask(t, p, yes, fn) { dialog(`<h2>${t}</h2><p>${p}</p><div class="acts"><button data-x>Cancel</button><button class="main" id="yes">${yes}</button></div>`); $('yes').onclick = () => { shut(); fn(); }; }
  const NAMES = { homes: 'Homes', office: 'Offices', shop: 'Shops', hotel: 'Hotel', deck: 'Observation deck', condo: 'Condo sales', extra: 'One-time income', upkeep: 'Unit upkeep', elevators: 'Elevators', overhead: 'Running the building', tax: 'Property tax', loan: 'Mortgage payment', fees: 'Overdraft fees', bills: 'Repair bills' };
  function money() {
    const s = g.s, L = s.ledger, F = g.forecast(), r = (a, b, c) => `<div class="row ${c || ''}"><span>${a}</span><span>${b}</span></div>`, part = o => Object.keys(o).filter(k => o[k]).map(k => r(NAMES[k], usd(o[k]))).join('') || r('Nothing yet', '$0');
    const H = s.history.slice(-60).map(h => h[0]); let chart = ''; if (H.length > 2) { const hi = Math.max(...H, 0), lo = Math.min(...H, 0), y = v => 66 - (v - lo) / (hi - lo || 1) * 62; chart = `<h3>Cash, last ${H.length} months</h3><svg viewBox="0 0 400 70" preserveAspectRatio="none" role="img" aria-label="Cash went from ${usd(H[0])} to ${usd(H[H.length - 1])}"><path d="M0 ${y(0)}H400" stroke="#47607d" vector-effect="non-scaling-stroke"/><path d="M${H.map((v, i) => `${i / (H.length - 1) * 400} ${y(v)}`).join('L')}" fill="none" stroke="#8fd0ee" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`; }
    const worn = s.units.filter(u => u.cond < 60), cost = worn.reduce((a, u) => a + g.renovateCost(u), 0);
    dialog(`<h2>Finances</h2>${r('Cash', usd(s.cash))}${r('Mortgage left', usd(s.loan))}${r('Loan rate', Math.round(s.rate * 100) + '% a year')}<h3>Money in, at today’s pace</h3>${part(F.in)}<h3>Money out</h3>${part(F.out)}${r('Each month', usd(F.net), 'total')}${L ? r(`Actual result, ${MONTHS[L.month % 12]}`, usd(L.net)) + (L.build ? r('Spent on building that month', usd(L.build)) : '') : ''}${chart}
      <div class="acts">${s.loan > 0 ? `<button id="pay1" ${s.cash < 100000 ? 'disabled' : ''}>Pay $100,000 off mortgage</button><button id="pay2" ${s.cash < s.loan ? 'disabled' : ''}>Pay it all off</button>` : ''}${worn.length ? `<button id="fixall">Renovate ${worn.length} worn unit${worn.length > 1 ? 's' : ''}, ${short(cost)}</button>` : ''}</div>`);
    const on = (id, f) => { const b = $(id); if (b) b.onclick = () => { act(f()); tell(); money(); }; }; on('pay1', () => g.payLoan(100000)); on('pay2', () => g.payLoan(s.loan)); on('fixall', () => g.renovate(worn.map(u => u.id)));
  }
  function menu() {
    dialog(`<h2>${g.T.name}</h2><p>${g.T.address} Opened ${g.T.opened}.</p><div class="acts" style="flex-direction:column"><button class="main" data-x>Keep playing</button><button id="mHelp">How to play</button><button id="mShare">Share</button><fieldset class="snd"><legend>Sound</legend><label><input type="checkbox" id="sMusic" ${tunes.music && !muted ? 'checked' : ''}> Music</label><label><input type="checkbox" id="sCity" ${tunes.city && !muted ? 'checked' : ''}> City sounds</label><label>Volume <input type="range" id="sVol" min="0" max="100" value="${Math.round(tunes.volume * 100)}"></label></fieldset>${embedded ? '<button id="mTab">Open in its own tab</button>' : ''}<button id="mFull">Full screen</button><button id="mQuit">Save and choose a tower</button></div>`);
    $('sMusic').onchange = $('sCity').onchange = () => { tunes.music = $('sMusic').checked; tunes.city = $('sCity').checked; muted = !tunes.music && !tunes.city; if (muted) tunes.music = tunes.city = true; sound(); }; $('sVol').oninput = e => { tunes.volume = e.target.value / 100; sound(); };
    $('mShare').onclick = share; $('mHelp').onclick = help; $('mQuit').onclick = () => { save(); shut(); title(false); }; if ($('mTab')) $('mTab').onclick = () => { save(); root.open(location.href, '_blank', 'noopener'); };
    $('mFull').onclick = () => { shut(); const el = document.documentElement, q = document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen ? el.requestFullscreen() : Promise.reject(); Promise.resolve(q).catch(() => toast({ tone: 'bad', title: 'Full screen isn’t available', text: 'This browser or page doesn’t allow it.' })); };
  }
  function help() {
    dialog(`<h2>How to play</h2><p>Fill the tower with things that earn more than they cost. Rents and prices are fixed, so where you build is what counts.</p><h3>Earning</h3><ul><li>Offices and homes pay rent every month. Higher floors pay more.</li><li>Condos pay once, then cost slightly more than their dues.</li><li>Shops live on foot traffic: the street, sky lobbies and busy floors. Services such as grocers and food halls live on the tenants around them.</li></ul><h3>Below the street</h3><ul><li>Shops, malls, clubs, gyms and pools can go underground, which saves the floors with a view.</li><li>A Pedway connection goes on B1 and a CTA connection on B3 or deeper. Both bring in shoppers and please tenants.</li><li>Escalators link two floors and carry shoppers between them. People walk to floors B2 through 3 and ride up to four escalators beyond that.</li></ul><h3>Keeping tenants</h3><ul><li>Long elevator waits, noise and worn-out rooms drive people away. Select any unit to see why it is happy or not.</li><li>Local elevators span 30 floors. To go higher, run an express to a sky lobby and start a new local there.</li><li>Pools, gyms, shops and food lift the mood of floors nearby.</li><li>Every star raises expectations. Residents come to expect a grocer, a dry cleaner and a dentist within reach, offices want food too, and hotel guests a spa. Pick a service to build and the floors that need it turn gold.</li></ul><h3>Losing the tower</h3><ul><li>If cash is below zero for three month-ends in a row, the bank forecloses. You then have six months before it sells the tower to a developer.</li></ul><h3>Controls</h3><ul><li>Scroll or drag to move. Pinch, or hold Ctrl and scroll, to zoom.</li><li>Click to build one, drag to build many. Undo with Ctrl+Z until the month ends.</li><li>Space pauses. Keys 1, 2 and 3 set the speed. Esc stops building. M turns sound on or off.</li></ul><div class="acts"><button class="main" data-x>Got it</button></div>`);
  }
  function sold() {
    const o = g.s.over, r = (a, b, c) => `<div class="row ${c || ''}"><span>${a}</span><span>${b}</span></div>`; save(); setSpeed(0);
    dialog(`<h2>${g.T.name} has been sold</h2><p>The bank foreclosed after ${o.months} months and sold the tower to ${o.buyer}, a developer.</p>${r('Sale price', usd(o.price))}${r('Owed to the bank', usd(o.owed))}${o.short ? r('Debt you couldn’t cover', usd(o.short), 'total') : r('The debt is cleared. You keep', '$0', 'total')}${r('Most people in the tower', g.s.totals.peakPop.toLocaleString('en-US'))}${r('Best rating', g.s.stars + (g.s.stars === 1 ? ' star' : ' stars'))}
      <p style="margin-top:14px">Carry on bankrupt and you take over a run-down tower with little cash and an 11% loan. Or start over with a clean slate.</p><div class="acts"><button id="oBroke">Carry on bankrupt</button><button class="main" id="oNew">Start over</button></div>`, true);
    $('oBroke').onclick = () => { shut(); title(true); }; $('oNew').onclick = () => { store.clear(); shut(); title(false); };
  }
  function landmark() { dialog(`<h2>Chicago Landmark</h2><p>${stars(5)}</p><p>${g.T.name} has five stars and no mortgage. The city has made it an official landmark, ${g.s.month - g.s.start} months after you bought it.</p><p>You can keep running it, or take on another tower from the menu.</p><div class="acts"><button class="main" data-x>Keep playing</button></div>`); }
  $('menuBtn').onclick = menu; $('moneyBtn').onclick = money; $('starBtn').onclick = () => $('goal').classList.toggle('open');

  /* ---------- pointer ---------- */
  const cv = $('view'), fingers = new Map(); let pinch = null, moved = false;
  function shaftAt(c, f, from) { // from: the floor a drag began on, or null for a single click
    const max = SHAFTS[tool].maxSpan; let a, b; if (from !== null && from !== f) { a = Math.min(from, f); b = Math.max(from, f); } else if (f < 1) { a = f; b = 1; } else { b = f < 2 ? 10 : f; if (tool === 'express' || b <= max) a = 1; else { const lob = [...g.lobbies].filter(l => l < b && b - l < max).sort((p, q) => q - p)[0]; a = lob || b - max + 1; } }
    return [a, Math.min(b, g.T.floors)];
  }
  function plan(px, py) {
    const [c, f0] = view.cell(px, py), f = Math.max(g.lo, Math.min(g.T.floors, f0)), tag = $('tag'); let boxes = [], text = '', ok = true, go = null;
    if (SHAFTS[tool]) { const col = drag ? drag.c : c - 1 < 0 ? 0 : c, [a, b] = shaftAt(col, f, drag && drag.f !== f ? drag.f : null), r = g.canShaft(tool, col, a, b), cost = g.shaftCost(tool, b - a + 1, 2), p = g.purse(cost); ok = r.ok && p.ok; boxes = [{ c: col, f: a, f1: b, w: 2 }]; text = ok ? `Floors ${floorName(a)} to ${floorName(b)}, ${usd(cost)}` : r.why || p.why; go = () => g.buildShaft(tool, col, a, b); }
    else {
      const U = UNITS[tool], start = drag ? drag.snap : g.snap(tool, c, f), dragging = drag && (Math.abs(c - drag.c) >= U.w || f !== drag.f);
      if (dragging) { const end = start + U.w - 1, list = c < drag.c ? g.fill(tool, end, drag.f, Math.min(c, start), f) : g.fill(tool, start, drag.f, Math.max(c, end), f); ok = list.length > 0 && g.purse(0).ok; boxes = ok ? list.map(q => ({ type: q[0], c: q[1], f: q[2] })) : [{ type: tool, c: start, f: drag.f }]; const why2 = g.canPlace(tool, start, drag.f), p = g.purse(U.cost); text = ok ? `${list.length} × ${U.name}, ${usd(list.length * U.cost)}` : !p.ok ? p.why : why2.why || 'No room here'; go = () => g.buildMany(list); }
      else { const ff = drag ? drag.f : f, r = g.canPlace(tool, start, ff), p = g.purse(U.cost); ok = r.ok && p.ok; boxes = [{ type: tool, c: start, f: ff }]; text = ok ? `Floor${U.h > 1 ? `s ${floorName(ff)} and ${floorName(ff + 1)}` : ' ' + floorName(ff)}, ${usd(U.cost)}${tool === 'escalator' ? g.reach(ff) || g.reach(ff + 1) ? '' : '. Not connected yet' : g.open({ type: tool, f: ff }) ? '' : '. No elevator here yet'}` : r.why || p.why; go = () => g.build(tool, start, ff); }
    }
    ghost = { tool: true, boxes, ok }; tag.hidden = false; tag.textContent = text; tag.className = ok ? '' : 'no'; const w = tag.offsetWidth; tag.style.left = Math.max(4, Math.min(innerWidth - w - 4, px + 16)) + 'px'; tag.style.top = Math.max(56, py - 40) + 'px'; return { ok, go, text };
  }
  cv.addEventListener('pointerdown', e => {
    cv.focus({ preventScroll: true }); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* pointer already gone */ } fingers.set(e.pointerId, [e.clientX, e.clientY]); moved = false;
    if (fingers.size === 2) { drag = null; const [a, b] = [...fingers.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; ghost = tool ? { tool: true } : null; $('tag').hidden = true; return; }
    if (tool && e.button === 0) { const [c, f0] = view.cell(e.clientX, e.clientY), f = Math.max(g.lo, Math.min(g.T.floors, f0)); drag = { c: SHAFTS[tool] ? Math.max(0, c) : c, f, snap: SHAFTS[tool] ? 0 : g.snap(tool, c, f) }; plan(e.clientX, e.clientY); } else drag = { pan: true, x: e.clientX, y: e.clientY };
  });
  cv.addEventListener('pointermove', e => {
    mouse = [e.clientX, e.clientY]; if (fingers.has(e.pointerId)) fingers.set(e.pointerId, mouse);
    if (pinch && fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; view.cam.x -= (x - pinch.x) / view.cam.z; view.cam.y -= (y - pinch.y) / view.cam.z; view.zoomAt(x, y, d / Math.max(1, pinch.d)); pinch = { d, x, y }; return; }
    if (drag && drag.pan) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (moved || Math.hypot(dx, dy) > 5) { moved = true; view.cam.x -= dx / view.cam.z; view.cam.y -= dy / view.cam.z; view.limit(); drag.x = e.clientX; drag.y = e.clientY; cv.style.cursor = 'grabbing'; } }
    else if (tool && !pinch && (drag || e.pointerType === 'mouse')) plan(e.clientX, e.clientY);
  });
  function up(e, cancel) {
    const had = fingers.delete(e.pointerId); if (pinch) { if (!fingers.size) pinch = null; drag = null; return; } if (!had || !drag) return;
    if (drag.pan) { drag = null; cv.style.cursor = tool ? 'crosshair' : 'grab'; if (!moved && !cancel && e.button === 0 && !tool) { const [c, f] = view.cell(e.clientX, e.clientY); sel = g.at(c, f) || null; info(); hint(); } return; }
    if (!cancel) { const p = plan(e.clientX, e.clientY); if (p.ok) { act(p.go()); } else toast({ tone: 'bad', title: 'Can’t build there', text: p.text }, 2600); } drag = null; ghost = tool ? { tool: true } : null; $('tag').hidden = true;
  }
  cv.addEventListener('pointerup', e => up(e)); cv.addEventListener('pointercancel', e => up(e, true)); cv.addEventListener('pointerleave', () => { if (!drag) { $('tag').hidden = true; if (ghost) ghost = { tool: true }; } }); cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('wheel', e => { e.preventDefault(); const k = e.deltaMode === 1 ? 24 : 1; if (e.ctrlKey || e.metaKey) view.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * k * 0.008)); else { view.cam.x += e.deltaX * k / view.cam.z; view.cam.y += e.deltaY * k / view.cam.z; view.limit(); } if (tool && !drag) plan(e.clientX, e.clientY); }, { passive: false });
  const mid = k => { const p = pads(); view.zoomAt((innerWidth + p.l - p.r) / 2, (innerHeight + p.t - p.b) / 2, k); }; $('zin').onclick = () => mid(1.35); $('zout').onclick = () => mid(1 / 1.35); $('fit').onclick = () => view.fit(pads());
  $('mood').onclick = () => { view.mood = !view.mood; $('mood').setAttribute('aria-pressed', view.mood); if (view.mood) toast({ tone: 'info', title: 'Mood view', text: 'Green is happy or busy, red is unhappy or quiet, gray has no rating.' }, 4000); };
  $('sound').onclick = mute;
  const jump = e => { const b = $('map').getBoundingClientRect(); view.cam.y = view.mapY((e.clientY - b.top) / b.height); view.limit(); }; $('map').onpointerdown = e => { $('map').setPointerCapture(e.pointerId); jump(e); }; $('map').onpointermove = e => { if (e.buttons) jump(e); };
  addEventListener('keydown', e => {
    const k = e.key.toLowerCase(); if (!g && k === 'm' && !$('dlg').open && !e.ctrlKey && !e.metaKey) return $('hSound').click(); if (!g || $('dlg').open || $('game').hidden) return;
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (g.undo()) { toast({ tone: 'info', title: 'Undone', text: 'You got the full cost back.' }, 2200); hud(true); } else toast({ tone: 'info', title: 'Nothing to undo', text: 'You can undo your last build until the month ends.' }, 2600); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return; if (k.length === 1) { typed = (typed + k).slice(-7); if (typed === 'ketchup') surprise('dog'); if (typed === 'chopper') surprise('heli'); } const step = 90 / view.cam.z;
    if (k === ' ' && e.target.tagName === 'BUTTON') return;
    const f = { m: mute, ' ': () => setSpeed(speed ? 0 : 1), 1: () => setSpeed(1), 2: () => setSpeed(2), 3: () => setSpeed(4), escape: () => { if (tool) pickTool(null); else { sel = null; info(); } }, arrowup: () => view.cam.y -= step, arrowdown: () => view.cam.y += step, arrowleft: () => view.cam.x -= step, arrowright: () => view.cam.x += step, '+': () => mid(1.25), '=': () => mid(1.25), '-': () => mid(0.8) }[k]; if (f) { e.preventDefault(); f(); view.limit(); }
  });
  addEventListener('resize', () => { if (g) { view.resize(); const c = { ...view.cam }; view.fit(pads()); if (c.z > view.minZ) view.cam = c; view.limit(); } paintTitle(); });

  /* ---------- loop ---------- */
  let last = 0, slow = 0;
  function frame(now) {
    requestAnimationFrame(frame); const real = (now - last) / 1000, dt = Math.min(0.1, real); last = now; if (!$('title').hidden) return animateTitle(dt); if (!g || $('game').hidden) return;
    acc += dt * speed; const wk = RULES.monthSeconds / RULES.weeks; let ticked = false;
    while (acc >= wk && !g.s.over) { acc -= wk; const m = g.s.month, had = g.s.landmark; g.week(); ticked = true; tell(); if (g.s.over) { hud(true); sold(); break; } if (g.s.month !== m) save(); if (g.s.landmark && !had) landmark(); }
    slow += real; if (ticked || slow > 0.5) { slow = 0; hud(); }
    view.draw(dt, ghost, sel ? g.byId.get(sel) : null);
  }
  title(false); requestAnimationFrame(frame); if (document.fonts) document.fonts.ready.then(paintTitle);
})(globalThis);
