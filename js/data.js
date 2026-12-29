/* Every number that shapes the game lives here. Money is in dollars, time in months. */
(function (root) {
  'use strict';
  const CT = (root.CT = root.CT || {});

  // Each profile gives the usable cells [left, right) for a 1-based floor. Levels below the street are 0 (B1), -1 (B2) and so on,
  // as wide as the ground floor. station is the closest subway stop.
  const TOWERS = {
    tribune: {
      id: 'tribune', name: 'Tribune Tower', short: 'Tribune', floors: 36, below: 3, width: 20, station: { name: 'Grand', line: 'Red Line' },
      address: '435 N. Michigan Ave.', opened: 1925, difficulty: 'Easy',
      blurb: 'A neo-Gothic crown on a compact tower. Low costs and a short climb.',
      cash: 900000, loan: 1300000, overhead: 7000,
      market: { homes: 0.5, office: 0.5, hotel: 0.25 },
      span: f => f <= 5 ? [0, 20] : f <= 25 ? [2, 18] : f <= 31 ? [5, 15] : [7, 13],
    },
    hancock: {
      id: 'hancock', name: 'John Hancock Center', short: 'Hancock', floors: 100, below: 4, width: 30, station: { name: 'Chicago', line: 'Red Line' },
      address: '875 N. Michigan Ave.', opened: 1969, difficulty: 'Medium',
      blurb: 'A tapered giant famous for living high up. Homes do best; space shrinks as you climb.',
      cash: 1300000, loan: 3200000, overhead: 17000,
      market: { homes: 0.6, office: 0.35, hotel: 0.25 },
      span: f => { const i = Math.max(0, Math.floor((f - 1) / 99 * 6.01)); return [i, 30 - i]; },
    },
    sears: {
      id: 'sears', name: 'Sears Tower', short: 'Sears', floors: 110, below: 5, width: 28, station: { name: 'Jackson', line: 'Blue Line' },
      address: '233 S. Wacker Dr.', opened: 1973, difficulty: 'Hard',
      blurb: 'Bundled tubes, 110 floors and a heavy mortgage. Offices love it. Banks watch it.',
      cash: 1900000, loan: 4700000, overhead: 23000,
      market: { homes: 0.35, office: 0.65, hotel: 0.25 },
      span: f => f <= 49 ? [0, 28] : f <= 65 ? [0, 23] : f <= 89 ? [5, 23] : [8, 20],
    },
  };

  // The most expensive thing you can build. Every other price is a share of it, so changing this one number moves the whole list.
  const TOP_PRICE = 850000;
  const price = (share, step = 1000) => Math.round(TOP_PRICE * share / step) * step;

  // w = cells wide, h = floors tall (1 if left out), below = may go under the street, need = foot traffic for full takings, noise = how loud it is to neighbors.
  const UNITS = {
    apartment:   { name: 'Apartment', group: 'Homes', kind: 'homes', w: 3, cost: price(0.0494), rent: 2700, upkeep: 550, pop: 2, star: 1, tip: 'Steady rent. Dislikes noise and long elevator waits.' },
    condo:       { name: 'Condo', group: 'Homes', kind: 'homes', w: 5, cost: price(0.1118), sale: 150000, rent: 500, upkeep: 850, pop: 3, star: 2, tip: 'Sells once for quick cash, then costs a little more than its dues every month.' },
    penthouse:   { name: 'Penthouse', group: 'Homes', kind: 'homes', w: 7, cost: price(0.3765), rent: 17000, upkeep: 3200, pop: 3, star: 4, top: 0.8, tip: 'Top fifth of the tower only.' },
    office:      { name: 'Office', group: 'Work', kind: 'office', w: 4, cost: price(0.0729), rent: 4600, upkeep: 1100, pop: 6, star: 1, tip: 'Good rent, but office workers fill elevators.' },
    corporate:   { name: 'Corporate suite', group: 'Work', kind: 'office', w: 8, cost: price(0.1941), rent: 12600, upkeep: 2700, pop: 14, star: 3, tip: 'One big tenant. Rents high floors for a premium.' },
    hotdog:      { name: 'Hot dog stand', group: 'Shops', kind: 'shop', w: 2, below: true, cost: price(0.0329), take: 3600, upkeep: 700, pop: 1, need: 40, noise: 1, star: 1, tip: 'No ketchup. Best near the street or a sky lobby.' },
    shop:        { name: 'Shop', group: 'Shops', kind: 'shop', w: 4, below: true, cost: price(0.0765), take: 7800, upkeep: 1600, pop: 2, need: 75, noise: 1, star: 1, tip: 'Earns from foot traffic. Homes nearby like having one.' },
    restaurant:  { name: 'Deep-dish restaurant', group: 'Shops', kind: 'shop', w: 6, below: true, cost: price(0.1529), take: 16500, upkeep: 3600, pop: 5, need: 110, noise: 2, star: 2, tip: 'Offices and hotel guests like one nearby.' },
    blues:       { name: 'Blues club', group: 'Shops', kind: 'shop', w: 7, below: true, cost: price(0.2235), take: 25000, upkeep: 5200, pop: 6, need: 140, noise: 4, star: 3, tip: 'Big takings, very loud. Keep it away from homes.' },
    mall:        { name: 'Indoor mall', group: 'Shops', kind: 'shop', w: 12, h: 2, below: true, cost: price(0.42), take: 47000, upkeep: 10000, pop: 14, need: 170, noise: 2, star: 3, draw: 20, tip: 'Two floors, with escalators inside. Brings a crowd to other shops within 3 floors.' },
    hotel:       { name: 'Hotel room', group: 'Visitors', kind: 'hotel', w: 3, cost: price(0.0682), take: 5400, upkeep: 1100, pop: 2, star: 2, tip: 'Busy in summer, quiet in winter.' },
    observatory: { name: 'Observation deck', group: 'Visitors', kind: 'deck', w: 10, cost: price(1), take: 62000, upkeep: 12000, pop: 40, star: 4, top: 0.88, limit: 1, tip: 'Tickets to the view. Near the top, one per tower. Express elevators stop here.' },
    pool:        { name: 'Pool', group: 'Services', kind: 'service', w: 8, below: true, cost: price(0.2471), upkeep: 3800, pop: 0, star: 2, range: 12, tip: 'Homes and hotel rooms within 12 floors love it.' },
    gym:         { name: 'Gym', group: 'Services', kind: 'service', w: 5, below: true, cost: price(0.1059), upkeep: 1900, pop: 0, star: 2, range: 12, tip: 'Lifts homes and offices within 12 floors.' },
    maintenance: { name: 'Maintenance crew', group: 'Services', kind: 'service', w: 3, below: true, cost: price(0.0529), upkeep: 1700, pop: 1, star: 1, range: 15, tip: 'Slows wear within 15 floors. Without it, units run down.' },
    skylobby:    { name: 'Sky lobby', group: 'Elevators', kind: 'service', w: 5, cost: price(0.1059), upkeep: 1200, pop: 0, star: 1, tip: 'Where riders switch elevators. Shops on this floor get extra traffic.' },
    escalator:   { name: 'Escalator', group: 'Elevators', kind: 'service', w: 3, h: 2, below: true, cost: price(0.06), upkeep: 700, pop: 0, star: 1, tip: 'Links two floors without an elevator and carries shoppers between them. Chain up to four in a row.' },
    pedway:      { name: 'Pedway connection', group: 'Underground', kind: 'service', w: 5, below: true, only: 0, limit: 1, cost: price(0.2), upkeep: 2400, pop: 0, star: 2, flow: 30, winter: 60, tip: 'Level B1 only. Joins the downtown tunnels, which are busiest in the cold. Offices and hotels like it.' },
    cta:         { name: 'CTA connection', group: 'Underground', kind: 'service', w: 12, h: 2, below: true, max: -2, limit: 1, cost: price(0.8), upkeep: 5000, pop: 0, star: 3, flow: 150, market: 1.15, tip: 'A subway stop on B3 or deeper. Everyone likes living and working on top of the train, and riders become shoppers.' },
  };

  const SHAFTS = {
    local:   { name: 'Local elevator', w: 2, perFloor: price(0.0041, 100), car: price(0.0329), carUpkeep: 550, maxSpan: 30, maxCars: 8, tip: 'Stops at every floor. Up to 30 floors tall.' },
    express: { name: 'Express elevator', w: 2, perFloor: price(0.0029, 100), car: price(0.0529), carUpkeep: 850, maxSpan: 110, maxCars: 8, tip: 'Any height, but stops only at the street, sky lobbies and the observation deck.' },
  };

  const RULES = {
    weeks: 4, monthSeconds: 16, stairs: 3, stairsDown: -1, flights: 4, // how far people walk, and how many escalators in a row they put up with
    rate: 0.06, badRate: 0.11, loanMonths: 180, taxRate: 0.003, starOverhead: 0.45,
    lateMonths: 2, foreclosureMonths: 6,
    saleRefund: 0.25, renovate: 0.3, wearCovered: 0.25, wearBare: 1.6,
    // pop is people per 100 cells; mood is the average needed. A star also needs a profitable month.
    stars: [null, null, { pop: 7, mood: 50 }, { pop: 20, mood: 54 }, { pop: 38, mood: 57 }, { pop: 55, mood: 60 }],
    marketByStar: [0, 0.3, 0.48, 0.68, 0.86, 1],
  };

  // month is 0 = January.
  const EVENTS = [
    { id: 'blizzard', months: [0, 1, 11], w: 3, len: 1, title: 'Blizzard', text: 'Snow shuts the city down. Shops and hotels are quiet this month.', shop: 0.55, hotel: 0.5 },
    { id: 'vortex', months: [0, 1], w: 2, len: 1, title: 'Polar vortex', text: 'Pipes burst and wear down some of your units.', wear: 25 },
    { id: 'convention', months: [2, 3, 4, 5, 8, 9, 10], w: 3, len: 2, title: 'Convention in town', text: 'Hotels and restaurants are packed for two months.', shop: 1.2, hotel: 1.5 },
    { id: 'parade', months: [5, 9, 10], w: 1, len: 1, title: 'Championship parade', text: 'The whole city is downtown. Shops are busy.', shop: 1.6 },
    { id: 'airshow', months: [7], w: 3, len: 1, title: 'Air show weekend', text: 'Crowds want a view of the lakefront.', deck: 1.6, hotel: 1.3 },
    { id: 'film', w: 2, len: 1, title: 'Film shoot', text: 'A crew rents your lobby for a chase scene.', cash: 25000 },
    { id: 'recession', w: 1, len: 8, title: 'Office slump', text: 'Companies are cutting space. Offices will be hard to fill for eight months.', office: 0.6 },
    { id: 'hq', w: 1.5, len: 6, title: 'Companies moving downtown', text: 'Demand for offices is up for six months.', office: 1.35 },
    { id: 'breakdown', w: 2, len: 1, title: 'Elevator breakdown', text: 'One elevator is down a car this month.', breakdown: true },
    { id: 'boiler', months: [0, 1, 2, 10, 11], w: 2, len: 1, title: 'Boiler repair', text: 'The boiler quit. The repair bill is due now.', bill: 0.6 },
    // rare events are never drawn by chance; the game schedules them itself
    { id: 'bigdog', rare: true, len: 1, title: 'Giant hot dog attack', text: 'Somebody in the tower put ketchup on a hot dog, and a very large one took it personally. A few rooms got rattled, but crowds came to look.', shop: 1.25 },
  ];
  // Surprises, in months: [soonest, latest] until the next one.
  const EGGS = { heli: [8, 16], dog: [48, 96], firstDog: [36, 72] };
  const floorName = f => f > 0 ? String(f) : 'B' + (1 - f);
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  Object.assign(CT, { TOWERS, UNITS, SHAFTS, RULES, EVENTS, EGGS, MONTHS, TOP_PRICE, floorName });
})(typeof globalThis !== 'undefined' ? globalThis : this);
