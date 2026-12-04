const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = readFileSync(join(__dirname, '../js/traffic.js'), 'utf8');

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} should equal ${expected}`);
}

function trafficFunction(name, context) {
  const match = source.match(new RegExp(`  function ${name}\\([^]*?\\n  \\}`));
  assert.ok(match, `${name} is present`);
  return vm.runInNewContext(`(${match[0].trim()})`, context);
}

const turnCrossingSource = source.match(/  const turnCrossingOccupied = [^]*?;\n/)[0];
const turnCrossingOccupied = vm.runInNewContext(`${turnCrossingSource}turnCrossingOccupied`);

function intersectionHarness() {
  const n = { signal: true, in: [] };
  const exit = { lanes: [0], outSide: 1, setbackFrom: 1.75 };
  const edge = { to: n, axisIndex: 0, occ: [[]], opposite: null, inSide: 0, len: 100, setbackTo: 1.75 };
  const car = { edge, move: { to: exit, out: [0], turn: 'S' }, lane: 0, s: 80, speed: 4,
    driver: { b: 3 }, half: 2.25, wait: 0, commit: null, isPolice: false };
  const state = { phase: 'red', occupied: false, pedestrians: false, space: true, conflict: false, tram: false,
    nextTram: false, shortLink: false, stoppable: true, zebra: false };
  const context = {
    clock: 0,
    LOOKAHEAD: 70,
    CROSSWALK: 4.3,
    shortOfZebra: (f) => f.setbackFrom + 4.3 + 0.5,
    phaseOf: () => state.phase,
    canStopBefore: () => state.stoppable,
    stopAt: () => -3,
    boxBusy: () => state.occupied,
    ahead: () => null,
    connector: () => ({ len: 20 }),
    yieldToCrossTraffic: () => state.conflict,
    pedestrianOn: () => state.pedestrians,
    turnCrossingOccupied,
    laneCoord: () => 0,
    timeTo: () => 1,
    room: () => state.space,
    shortLinkLane: (v, e, f, m, j) => j,
    alongside: () => false,
    mergingAhead: () => null,
    tramBlocks: () => state.tram,
    shortLinkTramBlocked: () => state.shortLink,
    reservationRefused: () => false,
    tramRefusedClose: () => state.nextTram,
    zebraBeyond: () => state.zebra,
    refuse: (v, why) => { v.held = why; return false; },
    PED_COURTESY: 5, SHORT_SIGNAL_LINK: 12, BOX_WAIT_EXIT: 17.5
  };
  return { car, state, context, mayEnter: trafficFunction('mayEnter', context), signalAhead: trafficFunction('signalAhead', context) };
}

test('a turned Jeżyce car releases a disjoint approach before its distant exit stop line', () => {
  const roadSource = readFileSync(join(__dirname, '../js/road-network.js'), 'utf8');
  const curvePoint = vm.runInNewContext(`(${roadSource.match(/^function curvePoint\([^]*?\n\}/m)[0]})`);
  // The two actual connectors in the car 52 -> tram 18 -> car 51 wait cycle (seed 4242, t=300 s).
  const candidate = {
    x0: -2006.5141968646772, z0: -444.83928839663344, x1: -2020.2024314739708, z1: -447.76114619278775,
    x2: -2033.0030894386184, z2: -453.8944170390878, x3: -2046.1926269820087, z3: -458.5785518675815,
    len: 42.033203515292605, curv: 0.011318223190769574,
    lut: [0, 2.62238765, 5.24252939, 7.86227703, 10.48296356, 13.10546303, 15.73024178, 18.35742188,
      20.98683739, 23.61808968, 26.25061226, 28.88372231, 31.51667595, 34.14872742, 36.77919388, 39.40748596, 42.03320313]
  };
  const curve = {
    x0: -2038.9326693778683, z0: -438.6485354828496, x1: -2036.0473278029735, z1: -445.9832355610863,
    x2: -2019.5374819713206, z2: -446.9538398140908, x3: -2002.080334932214, z3: -440.8150628333061,
    len: 39.43346032690097, curv: 0.16106215152412098,
    lut: [0, 1.47576737, 2.99882746, 4.62286711, 6.38378143, 8.30244827, 10.38873577, 12.64495659,
      15.06837654, 17.65290833, 20.39025497, 23.27067947, 26.28353119, 29.41763878, 32.66158676, 36.00394440, 39.43346024]
  };
  const holder = { edge: { axisIndex: 0 }, conn: curve, cs: 36.88202741072315, half: 2.34, halfWidth: 0.88 };
  const v = { edge: {}, lane: 0, move: { to: {}, out: [0] }, half: 2.23, halfWidth: 0.895 };
  const n = { box: [1, 0], boxVehicles: [holder] };
  let entering = candidate;
  let samples = 0;
  const context = { curvePoint: (...args) => { samples++; return curvePoint(...args); }, boxSample: {}, connector: () => entering };
  context.boxSamples = trafficFunction('boxSamples', context);
  context.boxConflictEnd = trafficFunction('boxConflictEnd', context);
  const boxBusy = trafficFunction('boxBusy', context);
  assert.equal(boxBusy(n, 1, v), false, 'car 51 can clear the tram instead of waiting for the far exit line');
  assert.equal(context.boxConflictEnd(candidate, curve, v.halfWidth + holder.halfWidth), -Infinity,
    'the two opposing lane paths stay disjoint even while the right turn completes');
  const initialSamples = samples;
  for (let i = 0; i < 100; i++) assert.equal(boxBusy(n, 1, v), false);
  assert.equal(samples, initialSamples, 'cached pairs require no further curve sampling');
  holder.half = 6;
  assert.equal(boxBusy(n, 1, v), true, 'a long rigid body on the tight turn still sweeps the opposing lane');
  holder.half = 2.34;
  const line = (x0, z0, x3, z3) => ({ x0, z0, x3, z3, x1: x0 + (x3 - x0) / 3, z1: z0 + (z3 - z0) / 3,
    x2: x0 + 2 * (x3 - x0) / 3, z2: z0 + 2 * (z3 - z0) / 3,
    len: 20, lut: Array.from({ length: 17 }, (_, k) => k * 20 / 16) });
  entering = line(0, -10, 0, 10);
  holder.conn = line(-10, 0, 10, 0);
  const last = context.boxConflictEnd(entering, holder.conn, v.halfWidth + holder.halfWidth);
  assert.ok(Number.isFinite(last) && last > 10, 'a perpendicular crossing retains a physical conflict');
  holder.cs = last + holder.half - 0.01;
  assert.equal(boxBusy(n, 1, v), true, 'the tail still across the conflicting path holds its box');
  holder.cs = last + holder.half + 0.01;
  assert.equal(boxBusy(n, 1, v), false);
  holder.yielding = true;
  assert.equal(boxBusy(n, 1, v), true, 'a car waiting inside to turn retains its claim');
  assert.deepEqual(n.box, [1, 0], 'clearance does not alter the occupancy or crossing counters');
});

test('a straight car on a short link between signals waits before a long exit link\'s zebra', () => {
  // Centrum (-1136, 127) -> (-1117, 132): the 9.4 m link's cars were held at the downstream line while the exit zebra
  // was crossed, so the upstream approach never got the room. Not on a short exit (Kaponiera's 10 m links: box cycles).
  const { car, state, mayEnter } = intersectionHarness();
  state.phase = 'green';
  car.s = 4;
  car.edge.len = 9.4;
  car.edge.from = { signal: true };
  car.move.to.len = 18;
  assert.equal(mayEnter(car, 5), true);
  assert.equal(car.yielding, true, 'it pulls into the box to wait short of the exit zebra');
  car.yielding = false;
  car.commit = null;
  car.move.to.len = 10;
  assert.equal(mayEnter(car, 5), true);
  assert.equal(car.yielding, false, 'a short exit link keeps the straight car behind the line');
});

test('merge room uses a transitive approach order, so three cars cannot reserve an empty exit against each other', () => {
  const n = { signal: true, in: [] };
  const a = { id: 2, to: n, occ: [], phase: 'green' };
  const b = { id: 3, to: n, occ: [], phase: 'red' };
  const exit = { len: 10.415, occ: [[]], from: n };
  const car = (edge, s, wait) => ({ edge, lane: 0, s, wait, half: 2.2, driver: { s0: 2 }, move: { to: exit, out: [0] } });
  // Kaponiera #7 waits longest, #46 is a little farther forward in its neighbouring lane, and #80 on the other
  // approach has waited longer than #46. Mixing individual wait with same-road front order creates a cycle.
  const oldest = car(a, 7, 62), front = car(a, 7.2, 24), other = car(b, 7, 27);
  front.lane = 1;
  front.move.out.push(0);
  a.occ = [[{ v: oldest, s: oldest.s }], [{ v: front, s: front.s }]];
  b.occ = [[{ v: other, s: other.s }]];
  n.in = [a, b];
  const context = {
    leadOf: (list) => list.at(-1), precedence: (v, s) => s + v.half, phaseOf: (e) => e.phase
  };
  context.mergeFirst = trafficFunction('mergeFirst', context);
  const room = trafficFunction('room', context);
  assert.equal(room(exit, 0, front), true, 'a red approach cannot reserve the green approach\'s empty exit');
  assert.equal(room(exit, 0, oldest), false, 'the nearer front in the same approach still merges first');
  n.signal = false;
  assert.equal(room(exit, 0, front), true, 'the oldest waiting approach wins; its front car goes first');
  assert.equal(room(exit, 0, other), false, 'cross-approach priority agrees with same-approach order');
  a.occ[0][0].s = front.s;
  oldest.s = front.s;
  assert.equal(room(exit, 0, oldest), true, 'equal fronts have a stable lane order');
  assert.equal(room(exit, 0, front), false, 'equal fronts cannot both claim a one-car exit');
  a.occ[0][0].s = oldest.s = 7;
  oldest.mergeArrival = 38;
  front.mergeArrival = 151;
  other.mergeArrival = 80;
  assert.equal(room(exit, 0, oldest), true, 'arrival at the line outranks centimetres of stopping position');
  assert.equal(room(exit, 0, front), false, 'the newer lane queue waits for its predecessor');
  exit.occ[0].push({ v: other, s: 4 });
  assert.equal(room(exit, 0, front), false, 'a committed vehicle already in the exit still reserves physical room');
});

test('a newcomer stopping centimetres farther forward cannot repeatedly pass an older merge queue', () => {
  const exit = { lanes: [0] };
  const edge = { len: 10, lanes: [0, 1], occ: [] };
  const old = { edge, lane: 0, s: 6.5843, half: 2.8, mergeArrival: 38, move: { to: exit, out: [0] } };
  const newcomer = { edge, lane: 1, s: 7.2, half: 2.3, mergeArrival: 151, move: { to: exit, out: [-1, 0] } };
  edge.occ = [[{ v: old, s: old.s }], [{ v: newcomer, s: newcomer.s }]];
  const context = { merger: {}, connector: () => ({ len: 30 }), besideTail: () => false, leadOf: (list) => list.at(-1),
    ahead: (list, s, v) => { for (const o of list) if (o.s > s && o.v !== v) return o; return null; },
    precedence: (v, s) => s + v.half };
  context.mergeFirst = trafficFunction('mergeFirst', context);
  const mergingAhead = trafficFunction('mergingAhead', context);
  assert.equal(mergingAhead(old, exit, 0), null, 'the older queue keeps its turn through acceleration');
  assert.equal(mergingAhead(newcomer, exit, 0).v, old, 'the newcomer follows its predecessor');
});

test('a long-held follower can close up behind its own lane lead at a short merge', () => {
  const exit = { len: 9.43, lanes: [0], to: { signal: true } };
  const edge = { len: 25, lanes: [0, 1], occ: [], to: { signal: true } };
  const car = (lane, s, wait, reason) => ({ edge, lane, s, wait, waitReason: reason, half: 2.2,
    move: { to: exit, out: [0, 0] } });
  const follower = car(0, 10, 16, 'merge');
  const lead = car(0, 22, 0, '');
  const rival = car(1, 23, 0, '');
  edge.occ = [[{ v: follower, s: follower.s }, { v: lead, s: lead.s }], [{ v: rival, s: rival.s }]];
  const context = { merger: {}, connector: () => ({ len: 20 }), besideTail: () => false,
    leadOf: (list) => list.at(-1),
    ahead: (list, s, v) => { for (const o of list) if (o.s > s && o.v !== v) return o; return null; },
    precedence: (v, s) => s + v.half };
  context.mergeFirst = trafficFunction('mergeFirst', context);
  const mergingAhead = trafficFunction('mergingAhead', context);
  assert.equal(mergingAhead(follower, exit, 0), null, 'the car follows its own leader up to the line');
  follower.wait = 15;
  assert.equal(mergingAhead(follower, exit, 0).v, rival, 'normal merge braking applies before the long wait');
  follower.wait = 16;
  edge.occ[0].pop();
  assert.equal(mergingAhead(follower, exit, 0).v, rival, 'a lane lead still yields to the older merging car');
  edge.occ[0].push({ v: lead, s: lead.s });
  exit.len = 30;
  assert.equal(mergingAhead(follower, exit, 0).v, rival, 'normal merge braking applies at a longer exit');
  exit.len = 9.43;
  exit.to.signal = false;
  assert.equal(mergingAhead(follower, exit, 0), null, 'an unsignalised short link also lets the follower close up');
});

test('a long-held follower closes up at an unsignalised short link before the stop line', () => {
  // Kaponiera's 10 m give-way exit at (-1497, 198) merges 3 lanes into 2 and starved the minor approach for 148 s:
  // the follower sat behind its own moving lead, yielding to the other lane's endless stream. The exemption used to
  // require signals at both ends of the short link, so it never fired at an unsignalised give-way.
  const exit = { len: 10, lanes: [0], to: { signal: true } };
  const edge = { len: 20.7, lanes: [0, 1, 2], occ: [], to: { signal: false } };
  const car = (lane, s, wait, reason) => ({ edge, lane, s, wait, waitReason: reason, half: 2.2,
    move: { to: exit, out: [0, 0, 0] } });
  const follower = car(1, 12, 16, 'merge');
  const lead = car(1, 18, 0, '');
  const rival = car(2, 19, 0, '');
  edge.occ = [[], [{ v: follower, s: follower.s }, { v: lead, s: lead.s }], [{ v: rival, s: rival.s }]];
  const context = { merger: {}, connector: () => ({ len: 10 }), besideTail: () => false,
    leadOf: (list) => list.at(-1),
    ahead: (list, s, v) => { for (const o of list) if (o.s > s && o.v !== v) return o; return null; },
    precedence: (v, s) => s + v.half };
  context.mergeFirst = trafficFunction('mergeFirst', context);
  const mergingAhead = trafficFunction('mergingAhead', context);
  assert.equal(mergingAhead(follower, exit, 0), null, 'the follower follows its own lead through the give-way');
  follower.wait = 15;
  assert.equal(mergingAhead(follower, exit, 0).v, rival, 'normal merge braking applies before the long wait');
});

test('a queue head counts its lead in the connector as a lead at a short link', () => {
  // leadOf skips a predecessor still in the connector unless its s is negative, so a queue head whose lead had
  // entered the connector counted as having no lead and kept yielding to the merging lane. ahead counts it.
  const exit = { len: 9.43, lanes: [0], to: { signal: true } };
  const edge = { len: 25, lanes: [0, 1], occ: [], to: { signal: true } };
  const car = (lane, s, wait, reason, conn = null) => ({ edge, lane, s, wait, waitReason: reason, half: 2.2,
    conn, move: { to: exit, out: [0, 0] } });
  const follower = car(0, 10, 16, 'merge');
  const lead = car(0, 30, 0, '', {}); // its centre is past the edge end, in the connector
  const rival = car(1, 23, 0, '');
  edge.occ = [[{ v: follower, s: follower.s }, { v: lead, s: lead.s }], [{ v: rival, s: rival.s }]];
  const leadOf = (list) => {
    for (let k = list.length - 1; k >= 0; k--) if (!list[k].v.conn || list[k].s < 0) return list[k];
    return null;
  };
  const context = { merger: {}, connector: () => ({ len: 10 }), besideTail: () => false, leadOf,
    ahead: (list, s, v) => { for (const o of list) if (o.s > s && o.v !== v) return o; return null; },
    precedence: (v, s) => s + v.half };
  context.mergeFirst = trafficFunction('mergeFirst', context);
  const mergingAhead = trafficFunction('mergingAhead', context);
  assert.equal(leadOf(edge.occ[0]).v, follower, 'leadOf skips the connector lead');
  assert.equal(context.ahead(edge.occ[0], follower.s, follower).v, lead, 'ahead finds the connector lead');
  assert.equal(mergingAhead(follower, exit, 0), null, 'the connector lead counts, so the follower closes up');
  follower.wait = 15;
  assert.equal(mergingAhead(follower, exit, 0).v, rival, 'normal merge braking applies before the long wait');
});

test('a long-waiting red approach can reserve the next opening in a short exit', () => {
  const n = { signal: true, in: [] };
  const a = { id: 1, to: n, occ: [], phase: 'red' };
  const b = { id: 2, to: n, occ: [], phase: 'green' };
  const exit = { len: 9.43, occ: [[]], from: n };
  let downstreamBlocked = false;
  const car = (edge, wait, arrival) => ({ edge, lane: 0, s: 9, wait, mergeArrival: arrival, half: 2.2,
    driver: { s0: 2 }, move: { to: exit, out: [0] } });
  const old = car(a, 70, 10), newer = car(b, 5, 75);
  a.occ = [[{ v: old, s: old.s }]];
  b.occ = [[{ v: newer, s: newer.s }]];
  n.in = [a, b];
  const context = { leadOf: (list) => list.at(-1), precedence: (v, s) => s + v.half, phaseOf: (e) => e.phase,
    downstreamStops: () => downstreamBlocked };
  context.mergeFirst = trafficFunction('mergeFirst', context);
  const room = trafficFunction('room', context);
  assert.equal(room(exit, 0, newer), true, 'green traffic can use an empty exit it can clear');
  downstreamBlocked = true;
  assert.equal(room(exit, 0, newer), false, 'the old approach gets an opening on its next green');
  old.wait = 10;
  assert.equal(room(exit, 0, newer), true, 'ordinary red queues do not block green traffic');
  old.wait = 70;
  exit.len = 30;
  assert.equal(room(exit, 0, newer), true, 'long exits retain normal signal priority');
});

test('a physically blocked lead does not reserve a short exit lane', () => {
  // At the 9.4 m Św. Marcin link, a police car on the south approach sat on a red, held by a tram, and its exit
  // reservation still kept the link's only usable lane empty through the cross green (seed 99: 184 s hold).
  const n = { signal: true, in: [] };
  const a = { id: 1, to: n, occ: [], phase: 'green' };
  const b = { id: 2, to: n, occ: [], phase: 'green' };
  const exit = { len: 9.43, occ: [[]], from: n };
  const car = (edge, wait, arrival) => ({ edge, lane: 0, s: 9, wait, mergeArrival: arrival, half: 2.2, speed: 0,
    driver: { s0: 2 }, move: { to: exit, out: [0] } });
  const old = car(a, 70, 10), newer = car(b, 5, 75);
  a.occ = [[{ v: old, s: old.s }]];
  b.occ = [[{ v: newer, s: newer.s }]];
  n.in = [a, b];
  const context = { leadOf: (list) => list.at(-1), precedence: (v, s) => s + v.half, phaseOf: (e) => e.phase };
  context.mergeFirst = trafficFunction('mergeFirst', context);
  const room = trafficFunction('room', context);
  assert.equal(room(exit, 0, newer), false, 'a stopped lead at the line holds its turn');
  old.held = 'tram';
  assert.equal(room(exit, 0, newer), true, 'a lead held by a tram cannot reserve the empty short link');
  old.held = 'signal';
  assert.equal(room(exit, 0, newer), false, 'a lead waiting only for its own green still keeps its slot');
  old.held = 'tram';
  exit.len = 12.2;
  assert.equal(room(exit, 0, newer), false, 'an exit at least 12 m still counts the blocked lead');
  n.signal = false;
  exit.len = 9.43;
  assert.equal(room(exit, 0, newer), false, 'a give-way short exit keeps its reservation');
  n.signal = true;
  old.speed = 1;
  assert.equal(room(exit, 0, newer), false, 'a lead that is moving reserves normally');
});

test('a long feeder keeps the upstream box clear when its short exit is full', () => {
  const road = { len: 9.4, from: { signal: true }, to: { signal: true } };
  const n = { signal: true, in: [] };
  const lead = { s: 3.5, v: { half: 2.2, driver: { s0: 2 }, speed: 0 } };
  const exit = { len: 25.1, occ: [[lead]], from: n, to: { out: [road] } };
  const car = { half: 2.2, driver: { s0: 2 } };
  const room = trafficFunction('room', {});
  assert.equal(room(exit, 0, car, true), false, 'the space behind the rearmost car is too small');
  assert.equal(room(exit, 0, car, false), true, 'a stoppable car keeps the total-gap estimate');
  road.from.signal = false;
  assert.equal(room(exit, 0, car, true), false, 'a give-way short exit also scopes a committed car');
  assert.equal(room(exit, 0, car, false), false, 'and a stoppable car behind a stopped queue');
  lead.v.speed = 2;
  assert.equal(room(exit, 0, car, false), true, 'a moving rear car leaves room to follow it');
});

test('a left turn on a short link falls back to a straight move from the same lane', () => {
  const straightFallback = trafficFunction('straightFallback', {});
  const L = { turn: 'L', out: [0] };
  const S = { turn: 'S', out: [0] };
  const R = { turn: 'R', out: [0] };
  assert.equal(straightFallback({ edge: { moves: [L, S, R] }, lane: 0 }), S, 'prefers a straight move');
  assert.equal(straightFallback({ edge: { moves: [L, R] }, lane: 0 }), R, 'takes another non-left move');
  assert.equal(straightFallback({ edge: { moves: [L] }, lane: 0 }), null, 'keeps the left turn when nothing else exists');
  assert.equal(straightFallback({ edge: { moves: [S] }, lane: 0 }), S, 'a non-left move is returned unchanged');
});

test('the downstream forecast matches signal plans without changing their current state', async () => {
  const { updateSignal } = await import('../js/city-config.js');
  const root = { cycle: 60, green0: 25, start1: 30, offset: 2, mainUx: 1, mainUz: 0,
    disabled: false, pedestrian: false, start: 20, duration: 22 };
  const alias = { alias: root, mainUx: 0, mainUz: 1 };
  const edge = { to: { signal: true, signalTiming: root }, len: 9.43, axisIndex: 0 };
  const car = { edge: { len: 20 }, s: 10, half: 2, lane: 0 };
  let when = 0;
  const forecast = trafficFunction('downstreamStops', {
    clock: 5, timeTo: () => when - 5, connector: () => ({ len: 15 }), updateSignal, signalForecast: {}
  });
  for (const plan of [root, alias]) {
    edge.to.signalTiming = plan;
    for (const pedestrian of [false, true]) {
      root.pedestrian = pedestrian;
      for (const group of [0, 1]) {
        edge.axisIndex = group;
        for (when = 0; when <= 80; when++) {
          const before = JSON.stringify([root, alias]);
          const actual = forecast(edge, 0, car);
          assert.equal(JSON.stringify([root, alias]), before, 'forecast must not alter the live plans');
          const copy = plan === root ? { ...root } : { ...alias, alias: { ...root } };
          const expected = updateSignal(when, copy);
          assert.equal(actual, (group === 0 ? expected.phase0 : expected.phase1) !== 'green',
            `time ${when}, group ${group}, pedestrian ${pedestrian}, alias ${plan === alias}`);
        }
      }
    }
  }
  root.disabled = true;
  assert.equal(forecast(edge, 0, car), false, 'a disabled signal does not cause a reservation');
  edge.to.signal = false;
  assert.equal(forecast(edge, 0, car), false, 'an unsignalised exit does not cause a reservation');
});

test('traffic reads each junction timing once per frame, independently of vehicle count', () => {
  const nodes = [
    { signalTiming: { phase0: 'green', phase1: 'red' } },
    { signalTiming: { phase0: 'red', phase1: 'green' } }
  ];
  let calculations = 0;
  const updateSignals = trafficFunction('updateSignals', {
    signalNodes: nodes,
    updateSignal(time, node) {
      assert.equal(time, 17);
      assert.ok(nodes.includes(node));
      calculations++;
    }
  });
  const phase = source.match(/const phaseOf = ([^;]+);/);
  assert.ok(phase);
  const phaseOf = vm.runInNewContext(`(${phase[1]})`);
  const green = intersectionHarness();
  const red = intersectionHarness();
  green.car.edge.to.signalTiming = nodes[0].signalTiming;
  red.car.edge.to.signalTiming = nodes[1].signalTiming;
  updateSignals(17);
  for (let i = 0; i < 200; i++) {
    assert.equal(phaseOf(green.car.edge), 'green');
    assert.equal(phaseOf(red.car.edge), 'red');
    assert.equal(phaseOf({ to: nodes[1], axisIndex: 1 }), 'green');
  }
  assert.equal(calculations, 2, 'phase computation scales with junctions, not cars');
});

test('two-arm signals use actual crossing width and disappear when no walking route remains', () => {
  const nodes = [
    { signal: true, sideCount: 2, signalTiming: {} },
    { signal: true, sideCount: 2, signalTiming: {} },
    { signal: true, sideCount: 4, signalTiming: {} }
  ];
  const signalNodes = [];
  const configured = [];
  const configureSignals = trafficFunction('configureSignals', {
    nodes, signalNodes, KERB: 1.6,
    configureSignalClearance: () => {},
    pedRoutes: { across: (n) => n === nodes[0] ? [{ len: 13.2, span: 150 }, { len: 15.2, span: 150 }] : [] },
    configurePedestrianSignal(n, crossing, width) {
      configured.push({ n, crossing, width });
      if (!crossing) n.signal = false;
    }
  });
  configureSignals();
  assert.equal(configured.length, 2);
  assert.equal(configured[0].crossing, true);
  close(configured[0].width, 12, 'clearance covers the walk between the waiting curbs');
  assert.equal(nodes[1].signal, false);
  assert.deepEqual(signalNodes, [nodes[0], nodes[2]]);
});

test('pedestrians request a two-arm crossing and wait for its cached WALK', () => {
  const node = { signal: true, signalTiming: { pedestrian: true, walk0: true, walk1: false }, crossing: [0], approach: [null] };
  const pedestrian = { node, side: 0, group: 1 };
  const requests = [];
  const context = { clock: 18, requestWalkSignal: (time, n) => requests.push([time, n]) };
  context.walkOn = trafficFunction('walkOn', context);
  const mayCross = trafficFunction('mayCross', context);
  assert.equal(mayCross(pedestrian), false, 'parallel road green does not release pedestrians');
  assert.equal(requests.length, 1);
  assert.equal(requests[0][0], 18);
  assert.equal(requests[0][1], node);
  node.signalTiming.walk1 = true;
  assert.equal(mayCross(pedestrian), true);
  assert.equal(requests.length, 1, 'no new request during WALK');
  node.crossing[0] = 1;
  assert.equal(mayCross(pedestrian), false, 'a vehicle already crossing still has to clear');
});

test('ordinary crossing WALK comes from its own junction and opposing road group', () => {
  const walkOn = trafficFunction('walkOn', {});
  const a = { signal: true, signalTiming: { walk0: true, walk1: false } };
  const b = { signal: true, signalTiming: { walk0: false, walk1: true } };
  assert.equal(walkOn({ node: a, group: 0 }), false);
  assert.equal(walkOn({ node: a, group: 1 }), true);
  assert.equal(walkOn({ node: b, group: 0 }), true);
  assert.equal(walkOn({ node: b, group: 1 }), false);
  assert.equal(walkOn({ node: { signal: false }, group: 0 }), true);
});

test('a compound crossing waits for vehicles on every peer approach', () => {
  const lead = { speed: 12 };
  const peer = { occ: [[{ v: lead, s: 90 }]] };
  const node = { crossing: [0, 0], approach: [null, peer] };
  const sides = [{ side: 0, clx: 1, clz: 0 }, { side: 1, clx: 0.6, clz: 0.8 }];
  let stoppable = false;
  const context = {
    walkOn: () => true,
    leadOf: (list) => list[0] || null,
    canStop: (vehicle, edge, crossing) => {
      assert.equal(vehicle.v, lead);
      assert.equal(edge, peer);
      assert.equal(crossing, true);
      return stoppable;
    }
  };
  const mayCross = trafficFunction('mayCross', context);
  for (const p of [{ node, side: 0, sides }, { node, side: 0, route: { sides } }]) {
    assert.equal(mayCross(p), false, 'the peer approach lead cannot stop');
    stoppable = true;
    assert.equal(mayCross(p), true, 'both approaches are clear or can stop');
    node.crossing[1] = 1;
    assert.equal(mayCross(p), false, 'a committed peer vehicle still owns the shared crossing');
    node.crossing[1] = 0;
    stoppable = false;
  }
});

test('peer approaches wait for the whole shared crossing while its owner uses the walking horizon', () => {
  const sides = [{ side: 0, clx: 0.6, clz: 0.8 }, { side: 1, clx: 1, clz: 0 }, { side: 2, clx: -1, clz: 0 }];
  const p = { side: 0, sides, x: 0, z: 0, ux: 0.6, uz: 0.8, coord: 0, dir: 1, speed: 2, waiting: false };
  const node = { walkers: [p] };
  const pedestrianOn = trafficFunction('pedestrianOn', {});
  for (const side of [1, 2]) {
    for (const coord of [-100, 100]) {
      assert.equal(pedestrianOn(node, side, coord, 20, 21), true,
        'a turning peer can sweep across the walker away from its stop-line lane coordinate');
    }
  }
  assert.equal(pedestrianOn(node, 3, 0, 0, 4), false, 'unrelated approaches are not reserved');
  assert.equal(pedestrianOn(node, 0, 6, 0, 2), true, 'the owner predicts when the walker reaches its lane');
  assert.equal(pedestrianOn(node, 0, 6, 0, 1), false, 'the owner can pass before the walker reaches its lane');
  assert.equal(pedestrianOn(node, 0, -6, 0, 4), false, 'a lane already behind the walker is clear for its owner');
  p.waiting = true;
  assert.equal(pedestrianOn(node, 1, 6, 0, 4), true, 'a peer driver yields to someone waiting to cross');
  assert.equal(pedestrianOn(node, 1, 6, 0, 4, true), false, 'a vehicle holding the crossing lets curb queues wait');
  p.waiting = false;
  p.route = { sides };
  p.sides = null;
  p.dir = -1;
  assert.equal(pedestrianOn(node, 1, 100, 20, 21), true, 'route metadata also reserves the peer for a reversed walker');
  assert.equal(pedestrianOn(node, 0, -6, 0, 2), true, 'the owner also predicts a reversed walker');
});

test('a bus keeps an incoming compound crossing reserved until its tail clears the connector span', () => {
  const node = { box: [0], boxVehicles: [], crossing: [0, 0] };
  const exit = { outSide: 1, occ: [[]] };
  const edge = { to: node, inSide: 0, axisIndex: 0, setbackTo: 2 };
  const bus = { edge, move: { to: exit, turn: 'S' }, conn: { len: 40, crosswalkEnd: 25 }, cs: 20, half: 9, out: 0 };
  const context = { CROSSWALK: 4.3, touchNode: (n) => n, touchEdge: (e) => e, cross: () => {}, occupy: () => {} };
  const claim = trafficFunction('claim', context);
  claim(bus);
  assert.equal(node.crossing[0], 1, 'the front cleared the nominal zebra while the bus tail still covers its peer');
  bus.claimed = false;
  bus.cs = 35;
  node.crossing[0] = 0;
  claim(bus);
  assert.equal(node.crossing[0], 0, 'the reservation ends once the tail clears the whole crossing');
});

test('outgoing occupancy hands a compound crossing reservation to a bus tail beyond the connector', () => {
  const node = { box: [0], boxVehicles: [], crossing: [0, 0, 0], touched: false };
  const edge = { from: node, to: {}, len: 20, occ: [[]], outSide: 0, setbackFrom: 2,
    crosswalkTails: [{ node, side: 2, end: -2 }] };
  const bus = { edge, lane: 0, s: 5, half: 9, conn: null, commit: null };
  const context = {
    filled: [], poolUsed: 0, touchedNodes: [], touchedEdges: [], vehicles: [bus], tramFrame: 0,
    PED_COURTESY: 5, occupy: () => {}, straddle: () => 0, occupyTrams: () => {}, claim: () => {},
    touchNode: (n) => {
      if (!n.touched) { n.touched = true; context.touchedNodes.push(n); }
      return n;
    }
  };
  const buildOccupancy = trafficFunction('buildOccupancy', context);
  buildOccupancy();
  assert.equal(node.crossing[2], 1, 'the bus is on its outgoing edge but its tail still crosses the peer zebra');
  bus.s = 8;
  buildOccupancy();
  assert.equal(node.crossing[2], 0, 'the peer crossing releases after the bus tail passes its end');
  edge.len = 4;
  bus.conn = { len: 20 };
  bus.cs = 1;
  buildOccupancy();
  assert.equal(node.crossing[2], 1, 'on a short edge the tail still owns the previous crossing inside the next connector');
  assert.equal(node.crossing[0], 1, 'the edge it is leaving keeps its outSide zebra reserved from the connector');
  bus.cs = 4;
  buildOccupancy();
  assert.equal(node.crossing[2], 0, 'the next connector releases the previous crossing once the tail clears');
  assert.equal(node.crossing[0], 0, 'the outSide zebra releases at the same tail station');
});

test('a marked articulated bus holds the previous zebra until its trailer clears after leave', () => {
  const node = { crossing: [0], box: [], boxVehicles: [], touched: false };
  const crossing = { node, side: 0, dx: 1, dz: 0, limit: 0 };
  const edge = { from: {}, to: {}, len: 9.54, occ: [[]], outSide: 0, setbackFrom: 0 };
  const bus = { edge, lane: 0, s: 0, half: 9, conn: { len: 1.37 }, cs: 0,
    _busTailCrossing: crossing, trailer: { x: 3, z: 0, yaw: Math.PI / 2, placed: true } };
  const context = {
    filled: [], poolUsed: 0, touchedNodes: [], touchedEdges: [], vehicles: [bus], tramFrame: 0,
    PED_COURTESY: 5, occupy: () => {}, straddle: () => 0, occupyTrams: () => {}, claim: () => {},
    touchNode: (n) => {
      if (!n.touched) { n.touched = true; context.touchedNodes.push(n); }
      return n;
    }
  };
  const buildOccupancy = trafficFunction('buildOccupancy', context);
  buildOccupancy();
  assert.equal(node.crossing[0], 1, 'the trailer still overlaps the zebra');
  bus.edge = { from: { crossing: [0] }, to: {}, occ: [[]], outSide: 0, setbackFrom: 0 };
  bus.conn = null;
  bus.s = 10;
  buildOccupancy();
  assert.equal(node.crossing[0], 1, 'the claim survives the next edge handoff');
  bus.trailer.x = 3.41;
  buildOccupancy();
  assert.equal(node.crossing[0], 0, 'the claim ends when the trailer clears the paint');
  assert.equal(bus._busTailCrossing, null);
});

test('only an articulated bus entering the marked connector acquires the tail claim, and recycling clears it', () => {
  const marker = {};
  const edge = { len: 10, busTailCrossing: marker, occ: [[]] };
  const exit = { lanes: [0] };
  const context = { mayEnter: () => true, connector: () => ({ len: 2 }), claim: () => {},
    desiredOn: () => 10, locate: (v) => { v.x = v.z = 0; v.tx = 0; v.tz = 1; },
    chooseMove: () => null, occupy: () => {} };
  const enter = trafficFunction('enter', context), place = trafficFunction('place', context);
  for (const articulated of [false, true]) {
    const v = { edge, move: { to: exit }, lane: 0, out: 0, s: 2, articulated };
    enter(v);
    assert.equal(v._busTailCrossing, articulated ? marker : undefined);
    place(v, edge, 0, 5);
    assert.equal(v._busTailCrossing, null);
  }
  const v = { edge: { len: 10 }, move: { to: exit }, lane: 0, out: 0, s: 2, articulated: true };
  enter(v);
  assert.equal(v._busTailCrossing, undefined, 'an unmarked approach does not acquire a claim');
});

test('entry checks pedestrians for the whole incoming compound crossing span', () => {
  const h = intersectionHarness();
  h.state.phase = 'green';
  h.car.edge.crosswalkEnd = 25;
  const calls = [];
  h.context.timeTo = (v, distance) => distance;
  h.context.pedestrianOn = (...args) => { calls.push(args); return false; };
  assert.equal(h.mayEnter(h.car, 18), true);
  assert.equal(calls[0][4], 18 + 25 + 2 * h.car.half, 'a peer walker arriving after the nominal zebra still conflicts');
});

test('the Jezyce turn holds its incoming zebra while the rear corners still sweep the walking line', () => {
  const roadSource = readFileSync(join(__dirname, '../js/road-network.js'), 'utf8');
  const configureJezyceTurnCrossing = vm.runInNewContext(
    `(${roadSource.match(/^function configureJezyceTurnCrossing\([^]*?\n\}/m)[0]})`, { CROSSWALK: 4.3 });
  const outgoing = { from: { x: -2029.15, z: -541.55 }, to: { x: -2009.8, z: -530.3 } };
  const incoming = { from: { x: -2053.4, z: -517.2 }, to: { x: -2029.15, z: -541.55 }, setbackTo: 1.75,
    lanes: [0], moves: [{ to: outgoing, turn: 'R', out: [0] }, { to: outgoing, turn: 'S', out: [-1] }] };
  const node = { x: -2029.15, z: -541.55, arms: [{ side: 1, in: incoming }] };
  // A turn running 1.2 m beside the walking line: its centre never crosses the paint, but the body's side does, so the
  // release has to wait for the rear corner rather than the nominal crosswalk depth (the Jeżyce 5001 -> 4697 turn).
  const crossing = { node, side: 1, ax: -2036.79, az: -543.88, bx: -2027.94, bz: -531.39, h: 2,
    tracks: [{ ax: -8, az: 0, ux: 1, uz: 0, len: 16 }] };
  const curve = { len: 40 };
  const network = {
    connector: () => curve,
    curvePoint: (_curve, s, out) => Object.assign(out, { x: s - 20, z: -1.2, dx: 1, dz: 0 })
  };
  configureJezyceTurnCrossing(network, [crossing]);
  // Walking line ends at x = 8; the body's rear leaves at centre x = 8 + 2.8 + 0.3 (plus the walker allowance).
  assert.ok(curve.crosswalkEnd > 28.4 && curve.crosswalkEnd < 28.5, `${curve.crosswalkEnd}`);
  const straight = { len: 40 };
  network.connector = () => straight;
  incoming.moves = [{ to: outgoing, turn: 'S', out: [0] }];
  configureJezyceTurnCrossing(network, [crossing]);
  assert.equal(straight.crosswalkEnd, undefined, 'a straight move keeps the nominal crosswalk depth');
  const elsewhere = { ...crossing, node: { ...node, x: node.x + 5 } };
  const other = { len: 40 };
  network.connector = () => other;
  incoming.moves = [{ to: outgoing, turn: 'R', out: [0] }];
  configureJezyceTurnCrossing(network, [elsewhere]);
  assert.equal(other.crosswalkEnd, undefined, 'only this junction gets the wider sweep');
});

let crossingWorld;
async function buildCrossingWorld() {
  const { buildWorld } = await import('../tools/bench-world.mjs');
  return crossingWorld ??= buildWorld({ noPeds: true, noTrams: true });
}

test('the Stare Miasto straight connector reserves the third-arm zebra it sweeps', async () => {
  const { network, traffic } = await buildCrossingWorld();
  const node = network.nodes.find((n) => Math.hypot(n.x + 53.07, n.z + 294.87) < 0.1);
  const crossing = traffic.crosswalks.find((c) => c.node === node && c.side === 0);
  assert.ok(crossing, 'node 1270 has a side-0 zebra');
  const edge = node.arms.find((arm) => arm.side === 1).in;
  const move = edge.moves.find((m) => m.turn === 'S');
  assert.equal(move.crossing.node, node, 'the move is linked to the third arm\'s crossing');
  assert.equal(move.crossing.side, 0, 'entry now asks the side the straight connector sweeps');
  assert.equal(edge.moves.find((m) => m.turn === 'R').crossing, undefined, 'the right turn is not linked');
  // The 18.18 m connector's body leaves the side-0 tracks at 15.25 m, less a van's 2.8 m half length.
  const curve = network.connector(edge, 0, move.to, move.out[0]);
  assert.ok(Math.abs(curve.crosswalkEnd - 12.7) < 0.01, `${curve.crosswalkEnd}`);
});

test('only the Jezyce turn connector is widened in the reduced benchmark network', async () => {
  const { loadModule } = require('./helpers/module.cjs');
  const { configureCompoundCrossings, configureJezyceTurnCrossing } = loadModule(
    readFileSync(join(__dirname, '../js/road-network.js'), 'utf8'),
    { imports: { './city-config.js': {}, './geodata.js': { GEO: {} } } });
  const { network, traffic } = await buildCrossingWorld();
  // The before-control reconfigures the graph in place. Drop the cache before running it.
  crossingWorld = undefined;
  const connectors = [];
  for (const edge of network.edges) {
    for (const move of edge.moves) {
      for (let lane = 0; lane < edge.lanes.length; lane++) {
        const out = move.out[lane];
        if (out < 0) continue;
        const curve = network.connector(edge, lane, move.to, out);
        if (curve) connectors.push({ edge, move, lane, curve });
      }
    }
  }
  // The world as built through network.configureCrosswalks: dropping the Jezyce call there must fail this test.
  const live = new Map(connectors.map((c) => [c, c.curve.crosswalkEnd]));
  // Rebuild the crossing configuration from scratch so the narrow pass's effect can be isolated: the compound pass
  // gives the base state for every connector, then the Jezyce pass may change exactly one of them.
  for (const { curve } of connectors) curve.crosswalkEnd = undefined;
  configureCompoundCrossings(network, traffic.crosswalks);
  const before = new Map(connectors.map((c) => [c, c.curve.crosswalkEnd]));
  configureJezyceTurnCrossing(network, traffic.crosswalks);
  const changed = connectors.filter((c) => c.curve.crosswalkEnd !== before.get(c));
  assert.equal(changed.length, 1, 'the narrow pass changes one connector');
  const [turn] = changed;
  assert.equal(turn.lane, 0);
  assert.equal(turn.move.turn, 'R');
  assert.ok(Math.hypot(turn.edge.from.x + 2053.4, turn.edge.from.z + 517.2) < 0.1, '5001 is the incoming end');
  assert.ok(Math.hypot(turn.move.to.to.x + 2009.8, turn.move.to.to.z + 530.3) < 0.1, '4703 is the outgoing end');
  // The last body touch is at 17.75 m of the 23.34 m connector; the stored limit is 2.8 m (a van's half length) less.
  assert.ok(turn.curve.crosswalkEnd > 14.9 && turn.curve.crosswalkEnd < 15, `${turn.curve.crosswalkEnd}`);
  assert.equal(live.get(turn), turn.curve.crosswalkEnd, 'configureCrosswalks applies the narrow pass');
});

test('a turn yields to the zebra it crosses at another junction', () => {
  const { car, state, mayEnter } = intersectionHarness();
  car.edge.to.signal = false;
  state.phase = 'green';
  const walker = { side: 0, waiting: true };
  const otherJunction = { walkers: [{ side: 1, waiting: false }, walker] };
  car.move.crossing = { node: otherJunction, side: 0 };
  assert.equal(mayEnter(car, 6), false);
  assert.equal(car.held, 'pedestrian');
  car.pedWait = 6;
  assert.equal(mayEnter(car, 6), true, 'courtesy allows the turn while the walker is still at the curb');
  walker.waiting = false;
  assert.equal(mayEnter(car, 6), false, 'courtesy cannot take priority over a walker already crossing');
  otherJunction.walkers.pop();
  assert.equal(mayEnter(car, 6), true, 'a walker on the other side of the junction does not hold the turn');
});

// Poznań Główny node 4751 (seed 4242, 71 s): an 18 m bus left the signal at (-1580, 532) at 9 m/s onto the 10 m link whose
// end is the zebra of the give-way junction 4751. Its centre became the link's vehicle only with its nose at that line,
// too late to stop, while the walkers on the zebra had stepped off because the bus could still stop 15 m before.
test('a vehicle longer than the link yields to the zebra at its end before it enters the link', () => {
  const next = { walkers: [{}], signal: false };
  const link = { to: next, len: 10, inSide: 0, setbackTo: 0, inArm: 0 };
  const calls = [];
  const context = {
    CROSSWALK: 4.3, laneCoord: () => 7, timeTo: (v, d) => d,
    // the stopping test of the real canStopBefore: needs v^2 / (2 b) metres
    canStopBefore: (v, d) => d > (v.speed * v.speed) / (2 * v.driver.b),
    pedestrianOn: (...args) => { calls.push(args); return true; }
  };
  const zebraBeyond = trafficFunction('zebraBeyond', context);
  const bus = { half: 9, speed: 9, driver: { b: 1.5 } };
  assert.equal(zebraBeyond(bus, link, 0, 40), true, 'an 18 m bus on a 10 m link cannot stop for the zebra later');
  assert.equal(calls[0][0], next);
  assert.equal(calls[0][1], 0);
  assert.equal(calls[0][2], 7);
  assert.equal(calls[0][3], 0);
  assert.equal(calls[0][4], 40 + 4.3 + 18, 'until its tail has left the crossing');
  assert.equal(calls[0][5], true, 'people waiting at the curb do not hold it');
  const car = { half: 2.2, speed: 9, driver: { b: 3 } };
  link.len = 40;
  assert.equal(zebraBeyond(car, link, 0, 70), false, 'a car on a long link stops for the zebra when it gets there');
  link.len = 10;
  assert.equal(zebraBeyond({ ...car, speed: 3 }, link, 0, 40), false, 'a slow car can stop short of the zebra after the link starts');
  assert.equal(zebraBeyond(car, link, 0, 40), true, 'a fast car on the same 10 m link cannot');
  next.walkers.length = 0;
  assert.equal(zebraBeyond(car, link, 0, 40), false, 'nobody on the crosswalks of the next junction');
});

test('entry refuses a bus for walkers on the zebra at the end of a link shorter than its body', () => {
  const h = intersectionHarness();
  h.state.phase = 'green';
  h.car.half = 9;
  h.context.pedestrianOn = (n) => n === h.car.move.to.to;
  // it can stop at the line of the signal, but not for the zebra beyond the 10 m link
  h.context.zebraBeyond = trafficFunction('zebraBeyond', { ...h.context, canStopBefore: () => false });
  h.car.move.to.to = { walkers: [{}], signal: false };
  h.car.move.to.len = 10;
  h.car.move.to.inSide = 0;
  h.car.move.to.setbackTo = 0;
  assert.equal(h.mayEnter(h.car, 18), false);
  assert.equal(h.car.held, 'pedestrian');
  h.car.move.to.to.walkers.length = 0;
  assert.equal(h.mayEnter(h.car, 18), true, 'a clear zebra beyond lets it in');
});

test('police pass red and amber signals while ordinary cars stop', () => {
  const { car, state, mayEnter, signalAhead } = intersectionHarness();
  for (const phase of ['red', 'amber']) {
    state.phase = phase;
    car.isPolice = false;
    assert.equal(mayEnter(car, 18), false);
    assert.equal(signalAhead(car, car.edge, 18), -3);
    car.isPolice = true;
    assert.equal(mayEnter(car, 18), true);
    assert.equal(signalAhead(car, car.edge, 18), 0);
  }
});

test('red and amber together still holds ordinary cars, but not police', () => {
  const { car, state, mayEnter, signalAhead } = intersectionHarness();
  state.phase = 'redAmber';
  assert.equal(mayEnter(car, 18), false);
  assert.equal(mayEnter(car, 0), false, 'not even waiting at the line');
  assert.equal(signalAhead(car, car.edge, 18), -3);
  car.isPolice = true;
  assert.equal(mayEnter(car, 18), true);
  assert.equal(signalAhead(car, car.edge, 18), 0);
});

test('police still wait for crossing traffic, pedestrians, a tram and a blocked exit', () => {
  const { car, state, mayEnter } = intersectionHarness();
  car.isPolice = true;
  for (const [key, blocked] of [['occupied', true], ['pedestrians', true], ['space', false], ['conflict', true], ['tram', true]]) {
    const initial = state[key];
    state[key] = blocked;
    assert.equal(mayEnter(car, 18), false, key);
    state[key] = initial;
  }
  assert.equal(mayEnter(car, 18), true);
});

test('police running a red yield to fast cross traffic regardless of how long they waited', () => {
  const car = { edge: { axisIndex: 0 }, wait: 20 };
  const lead = { s: 85, v: { speed: 10 } };
  const side = { axisIndex: 1, occ: [[lead]], len: 100 };
  const node = { signal: true, in: [{ axisIndex: 0, occ: [[lead]] }, side] };
  const context = {
    leadOf: (list) => list.at(-1),
    canStopBefore: () => true
  };
  lead.v.half = 2.25;
  context.canStop = trafficFunction('canStop', context);
  const yieldToCrossTraffic = trafficFunction('yieldToCrossTraffic', context);
  assert.equal(yieldToCrossTraffic(car, node), true);
  lead.v.speed = 0;
  assert.equal(yieldToCrossTraffic(car, node), false);
  lead.v.speed = 10;
  lead.s = 10;
  assert.equal(yieldToCrossTraffic(car, node), false);
});

test('left turns account for oncoming police even when their signal is red', () => {
  const edge = { to: { signal: true }, through: 0, len: 100, occ: [] };
  const car = { edge, move: { turn: 'S', out: [0] }, lane: 0, speed: 10, half: 2.25, isPolice: false };
  edge.occ.push([{ v: car, s: 85 }]);
  const context = { phaseOf: () => 'red', leadOf: (list) => list.at(-1) };
  context.canStop = trafficFunction('canStop', context);
  const yieldOncoming = trafficFunction('yieldOncoming', context);
  assert.equal(yieldOncoming(edge, false), false);
  car.isPolice = true;
  assert.equal(yieldOncoming(edge, false), true);
  car.speed = 0;
  assert.equal(yieldOncoming(edge, false), false);
  // red and amber together holds oncoming traffic like red
  context.phaseOf = () => 'redAmber';
  car.speed = 10;
  car.isPolice = false;
  assert.equal(yieldOncoming(edge, false), false);
  context.phaseOf = () => 'green';
  assert.equal(yieldOncoming(edge, false), true);
});

function populationContext() {
  const context = {
    Math: Object.assign(Object.create(Math), { random: () => 0.5 }),
    clamp: (x, lo, hi) => Math.max(lo, Math.min(hi, x)),
    hasView: true, camX: 0, camY: 10, camZ: 0, visible: () => true,
    focusX: 0, focusZ: 0, player: { active: false },
    clock: 0,
    VEHICLE_SPAWN_DISTANCE: 250, PED_SPAWN_DISTANCE: 150, NEAR_RADIUS: 350,
    VEHICLE_DENSITY: 20, MIN_VEHICLES: 30, vehicles: new Array(212), buses: [{ half: 6 }],
    vehicleDensity: 20, minVehicles: 30,
    pedRoutes: { waysNear: () => [] },
    nearLanes: 0, nearTarget: 0, nearBusTarget: 0,
    nearEdges: [], nearCrossings: [], nearWalks: [], track: {}, KERB: 1.6, QUEUE_GAP: 0.62,
    atCurb: () => {}, laneClear: () => true, nearTram: () => false,
    laneAt: (e, i) => e.lanes[i],
    place: (v, e, lane, s) => Object.assign(v, { edge: e, lane, s })
  };
  context.nearView = trafficFunction('nearView', context);
  return context;
}

function straightEdge(z, len = 20) {
  return { sx: 0, sz: z, dx: 0, dz: 1, rx: -1, rz: 0, len, lanes: [0], occ: [[]] };
}

test('cars replenish the road ahead while nearby visible spawning stays blocked', () => {
  const context = populationContext();
  const edge = straightEdge(140);
  context.nearEdges.push(edge);
  const spawnVehicle = trafficFunction('spawnVehicle', context);
  const car = { half: 2.25 };
  assert.equal(spawnVehicle(car, 100, 350, true), false);
  edge.sz = 290;
  assert.equal(spawnVehicle(car, 100, 350, true), true);
  assert.equal(edge.sz + car.s, 300);
  edge.sz = 140;
  context.visible = () => false;
  assert.equal(spawnVehicle(car, 100, 350, true), true);
});

test('buses spawn only on major roads', () => {
  const context = populationContext();
  const edge = straightEdge(250, 100);
  context.nearEdges.push(edge);
  const spawnVehicle = trafficFunction('spawnVehicle', context);
  const bus = { bus: true, half: 6 };
  assert.equal(spawnVehicle(bus, 100, 350, false), false);
  edge.major = true;
  assert.equal(spawnVehicle(bus, 100, 350, false), true);
  assert.equal(bus.edge, edge);
});

test('pedestrians replenish visible sidewalks ahead without appearing nearby', () => {
  const context = populationContext();
  context.nearEdges.push(straightEdge(0));
  let z = 100;
  context.sidewalkTrack = () => {
    Object.assign(context.track, { ax: 0, az: z - 10, ux: 0, uz: 1, len: 20, node: null });
    return true;
  };
  const spawnPed = trafficFunction('spawnPed', context);
  const ped = { crossesStreets: false, speed: 1.4, rig: {} };
  assert.equal(spawnPed(ped, 60, 280, true), false);
  z = 220;
  assert.equal(spawnPed(ped, 60, 280, true), true);
  assert.equal(ped.z, 220);
  assert.equal(ped.v, ped.speed);
});

test('long roads are available near their ends and spawn only in the local section', () => {
  const context = populationContext();
  const edge = straightEdge(100, 2000);
  Object.assign(context, { edges: [edge, straightEdge(2000)], crossingNodes: [], nearX: Infinity, nearZ: Infinity });
  trafficFunction('refreshNear', context)();
  assert.deepEqual(context.nearEdges, [edge]);
  const car = { half: 2.25 };
  assert.equal(trafficFunction('spawnVehicle', context)(car, 0, 350, false), true);
  assert.ok(edge.sz + car.s <= 350);
  assert.ok(car.s >= car.half + 5);
});

test('as many vehicles drive as the lanes within reach carry at VEHICLE_DENSITY, within the pool', () => {
  const context = populationContext();
  // 2 km of road from z = -1000: 700 m of it inside the 350 m circle; two lanes, then four
  const edge = Object.assign(straightEdge(-1000, 2000), { lanes: [0, 3.5] });
  Object.assign(context, { edges: [edge], crossingNodes: [], nearX: Infinity, nearZ: Infinity });
  trafficFunction('refreshNear', context)();
  assert.ok(Math.abs(context.nearLanes - 1400) < 1e-6);
  assert.equal(context.nearTarget, 30, 'never below MIN_VEHICLES');
  edge.lanes = [0, 3.5, 7, 10.5, 14, 17.5];
  Object.assign(context, { nearX: Infinity, nearZ: Infinity });
  trafficFunction('refreshNear', context)();
  assert.equal(context.nearTarget, 84);
  context.edges = Array.from({ length: 4 }, () => edge);
  Object.assign(context, { nearX: Infinity, nearZ: Infinity });
  trafficFunction('refreshNear', context)();
  assert.equal(context.nearTarget, 212, 'never above the pool');
});

test('crossing pedestrians start at nearby zebras whether signalised or not', () => {
  const context = populationContext();
  const signalised = { x: 50, z: 0, signal: true }, unsignalised = { x: 0, z: 120, signal: false };
  const far = { x: 0, z: 900, signal: false };
  Object.assign(context, { edges: [], crossingNodes: [signalised, unsignalised, far], nearX: Infinity, nearZ: Infinity });
  trafficFunction('refreshNear', context)();
  assert.deepEqual(context.nearCrossings.slice(), [signalised, unsignalised]);
  const started = [];
  context.crosswalkTrack = (n) => {
    started.push(n);
    Object.assign(context.track, { ax: n.x - 10, az: n.z, ux: 1, uz: 0, len: 20, node: { curb: [] } });
    return true;
  };
  context.Math = Object.assign(Object.create(Math), { random: () => 0.75 }); // the second node, the far end's curb
  const ped = { crossesStreets: true, speed: 1.4, rig: {} };
  assert.equal(trafficFunction('spawnPed', context)(ped, 60, 280, false), true);
  assert.deepEqual(started, [unsignalised]);
  assert.equal(ped.v, 0, 'waiting at the curb');
});

test('crossing pedestrians fall back to a sidewalk when nearby crosswalks are unusable', () => {
  const context = populationContext();
  context.nearCrossings.push({});
  context.nearEdges.push(straightEdge(200));
  let crossings = 0;
  context.crosswalkTrack = () => { crossings++; return false; };
  context.sidewalkTrack = () => {
    Object.assign(context.track, { ax: 0, az: 200, ux: 0, uz: 1, len: 20, node: null });
    return true;
  };
  const ped = { crossesStreets: true, speed: 1.4, rig: {} };
  assert.equal(trafficFunction('spawnPed', context)(ped, 60, 280, true), true);
  assert.equal(crossings, 5);
  assert.equal(ped.node, null);
  assert.equal(ped.z, 210);
});

// ---------------------------------------------------------------------------------------------------------------------
// Trams (docs/actors.md "Trams"): cars yield, pedestrians wait, the player bumps into them
// ---------------------------------------------------------------------------------------------------------------------
// A tram whose front is at u on a one-edge path (te: 300 m of track)
function tramOn(te, u, speed = 5) {
  return {
    length: 31.8, speed, v0: 13, waitReason: '', obstacle: null,
    path: { n: 1, edges: [te], start: [0], u, indexAt: () => 0 }
  };
}

function tramLaneContext(trams) {
  for (const t of trams) for (const edge of t.path.edges) for (const conflict of edge.junctions || []) {
    conflict.e ||= { len: 20 };
    conflict.node ||= { signal: false };
  }
  const context = {
    trams, tramFrame: 7, tramProxies: [], tramProxiesUsed: 0, TRAM_REACH: 70, ARRIVING_WAIT: 20, RELEASE_TRAM_SPEED: 1, TRAM_PROXY_DRIVER: { a: 1.15, b: 1.4, T: 1.6, s0: 3 },
    Math, Infinity,
    occupy(list, v, s) {
      list.push({ v, s });
      list.sort((a, b) => a.s - b.s);
    }
  };
  context.occupyTrams = trafficFunction('occupyTrams', context);
  return context;
}

test('a tram goes into the car lanes under it as a leader, reaching a little ahead but never over a car', () => {
  const road = { occ: [[], []] };
  const te = {
    len: 300,
    // lane 0 runs along the track for 200 m, its way; lane 1 crosses it at lane position 50 (track s 120)
    lanes: [
      { edge: road, lane: 0, s0: 0, s1: 200, l0: 0, l1: 200, dir: 1, pad: 0.5 },
      { edge: road, lane: 1, s0: 118, s1: 122, l0: 50, l1: 50, dir: 0, pad: 1.7 }
    ],
    junctions: [{ s0: 120, s1: 125, held: -1, by: null }, { s0: 150, s1: 160, held: -1, by: null }]
  };
  const t = tramOn(te, 100);
  const context = tramLaneContext([t]);
  context.occupyTrams();
  const [entry] = road.occ[0];
  assert.equal(road.occ[0].length, 1);
  assert.equal(entry.v.tram, t);
  // body [68.2, 100] and 4 m + 1 s at its speed ahead, widened by the pad
  assert.ok(Math.abs(entry.s - entry.v.half - 67.7) < 1e-9 && Math.abs(entry.s + entry.v.half - 109.5) < 1e-9);
  assert.equal(entry.v.speed, 5, 'running the lane\'s way: a moving leader');
  assert.ok(entry.v.driver.s0 > 0 && entry.v.claimed === true && entry.v.move === null, 'skipped where cars look for the claims and moves of others');
  // the crossing lane: the tram reaches it within its hold (8 m + 6 s at 5 m/s ahead): held, as a stopped obstacle
  assert.equal(road.occ[1].length, 1);
  assert.equal(road.occ[1][0].v.speed, 0);
  assert.ok(road.occ[1][0].s - road.occ[1][0].v.half < 50 && road.occ[1][0].s + road.occ[1][0].v.half > 50);
  assert.equal(te.junctions[0].held, 7);
  assert.equal(te.junctions[0].by, t);
  assert.equal(te.junctions[1].held, -1, 'beyond the hold');

  // A car already ahead of the front in the stretch: the stretch ends short of it; one on the crossing keeps it
  for (const list of road.occ) list.length = 0;
  const car = { half: 2.25 };
  road.occ[0].push({ v: car, s: 106 });
  road.occ[1].push({ v: car, s: 50 });
  context.tramFrame++;
  context.occupyTrams();
  const proxy = road.occ[0].find((o) => o.v.tram);
  assert.ok(Math.abs(proxy.s + proxy.v.half - (106 - 2.25 - 0.3)) < 1e-9);
  assert.equal(road.occ[1].filter((o) => o.v.tram).length, 0, 'a car on the crossing keeps its place: the tram brakes for it');
  assert.equal(context.tramProxiesUsed, 1, 'pooled');
  // While the tram waits for a car it holds only what its body is over
  t.waitReason = 'car';
  context.tramFrame++;
  context.occupyTrams();
  assert.equal(te.junctions[0].held, context.tramFrame - 1);
});

test('tram reservations end at a clearance gate but always include the body', () => {
  const short = { len: 9 };
  const node = { signal: true };
  const te = { len: 300, lanes: [], junctions: [
    { e: short, node, s0: 98, s1: 102, held: -1 }, { e: short, node, s0: 110, s1: 115, held: -1 },
    { e: short, node, s0: 120, s1: 125, held: -1 }, { e: { len: 20 }, node, s0: 120, s1: 125, held: -1 }
  ] };
  const tram = tramOn(te, 100);
  tram.clearance = 15;
  const context = tramLaneContext([tram]);
  context.occupyTrams();
  assert.equal(te.junctions[0].held, 7, 'body');
  assert.equal(te.junctions[1].held, 7, 'before the gate');
  assert.equal(te.junctions[2].held, -1, 'beyond the gate');
  assert.equal(te.junctions[3].held, 7, 'longer approaches keep their existing reservation');
  tram.speed = 2;
  tram.clearance = 5;
  context.tramFrame++;
  context.occupyTrams();
  assert.equal(te.junctions[0].held, 8, 'body remains reserved');
  assert.equal(te.junctions[1].held, 7, 'the old forecast is released');
  tram.speed = 10.7;
  tram.clearance = 1;
  context.tramFrame++;
  context.occupyTrams();
  assert.equal(te.junctions[2].held, 9, 'tram cannot stop before gate, so retains its forecast');
  tram.speed = 5;
  tram.clearance = Infinity;
  context.tramFrame++;
  context.occupyTrams();
  assert.equal(te.junctions[2].held, 10, 'forecast resumes after gate release');
});

test('cars leave a junction curve held by a tram alone, unless they are ahead of it or it waits for them', () => {
  const lane = { lanes: [] };
  const te = { lanes: [{ edge: lane, lane: 0, dir: 1 }] };
  const t = tramOn(te, 100);
  t.frontX = 0;
  t.frontZ = 0;
  t.sections = [{ heading: 0, halfWidth: 1.2 }]; // heading +z
  const e = {};
  const other = {};
  const f = {};
  const conflict = { e, i: 0, f, j: 0, held: 3, by: t };
  const n = { tramConflicts: [conflict] };
  const context = { tramFrame: 3, TRAM_REACH: 70, TRAM_ONCOMING_REACH: 8, Math, tramClose: () => true,
    tramStandsAt: () => false };
  context.inTramLane = trafficFunction('inTramLane', context);
  context.heldByTram = trafficFunction('heldByTram', context);
  const tramBlocks = trafficFunction('tramBlocks', context);
  const car = { edge: e, lane: 0, x: 10, z: 20, halfWidth: 0.9, tx: 0, tz: 1 };
  assert.equal(tramBlocks(car, n, f, 0), true, 'a car across the tram\'s way waits');
  assert.equal(tramBlocks(car, n, f, 1), false, 'another curve');
  assert.equal(tramBlocks(car, { }, f, 0), false, 'a junction without track');
  context.tramFrame = 4;
  assert.equal(tramBlocks(car, n, f, 0), false, 'held last frame only');
  context.tramFrame = 3;
  t.obstacle = car;
  assert.equal(tramBlocks(car, n, f, 0), false, 'the tram waits for it: it goes');
  t.obstacle = null;
  Object.assign(car, { x: 0.5, z: 15 });
  assert.equal(tramBlocks(car, n, f, 0), false, 'right in front of the tram: it leads');
  Object.assign(car, { tx: 0, tz: -1 });
  assert.equal(tramBlocks(car, n, f, 0), true, 'a car facing the tram is ignored by it, so it must wait');
  context.tramClose = () => false;
  assert.equal(tramBlocks(car, n, f, 0), false, 'a distant tram still lets an oncoming car go');
  context.tramClose = () => true;
  Object.assign(car, { tx: 0, tz: 1 });
  Object.assign(car, { x: 6, z: 15, edge: lane });
  conflict.e = lane;
  assert.equal(tramBlocks(car, n, f, 0), false, 'ahead in a lane the tram runs along');
  te.lanes[0].dir = -1;
  assert.equal(tramBlocks(car, n, f, 0), true);
  Object.assign(car, { x: 0.5, z: -40 });
  assert.equal(tramBlocks(car, n, f, 0), true, 'behind the tram');
  assert.equal(tramBlocks({ ...car, edge: other }, n, f, 0), false);
});

test('the short-link guard counts only a tram on or near the next curve', () => {
  const conflict = { s0: 5, s1: 8, held: 3, by: null, e: {}, i: 0, f: {}, j: 0 };
  const te = { junctions: [conflict] };
  const path = { n: 2, edges: [{ junctions: [] }, te], start: [0, 20], u: 10, indexAt: (u) => (u >= 20 ? 1 : 0) };
  const tram = {
    length: 30, path, obstacle: null, frontX: 0, frontZ: 0,
    sections: [{ heading: 0, halfWidth: 1.2 }]
  };
  conflict.by = tram;
  const n = { tramConflicts: [conflict] };
  const context = { tramFrame: 3, Math, inTramLane: () => false };
  context.heldByTram = trafficFunction('heldByTram', context);
  context.tramClose = trafficFunction('tramClose', context);
  const tramHoldsClose = trafficFunction('tramHoldsClose', context);
  const v = { edge: {}, lane: 1, x: 10, z: 20, halfWidth: 0.9 };
  const source = [conflict.e, conflict.i];
  assert.equal(tramHoldsClose(v, n, conflict.f, conflict.j, source[0], source[1], 16), true,
    '15 m before the conflict is close');
  assert.equal(tramHoldsClose(v, n, conflict.f, conflict.j, source[0], source[1], 12), false,
    'outside a 12 m reach');
  assert.equal(tramHoldsClose(v, n, conflict.f, conflict.j, source[0], 1, 16), false,
    'another source lane');
  context.tramFrame = 4;
  assert.equal(tramHoldsClose(v, n, conflict.f, conflict.j, source[0], source[1], 16), false,
    'held last frame only');
  context.tramFrame = 3;
  path.u = 24;
  assert.equal(tramHoldsClose(v, n, conflict.f, conflict.j, source[0], source[1], 0), false,
    '1 m before the conflict is not yet on it');
  path.u = 26;
  assert.equal(tramHoldsClose(v, n, conflict.f, conflict.j, source[0], source[1], 0), true,
    'the body is over the conflict');
});

test('a stopped tram at a curve nose holds a car that cannot stand on a short link', () => {
  const conflict = { s0: 5, s1: 8 };
  const te = { junctions: [conflict] };
  const path = { n: 1, edges: [te], start: [0], u: 0, indexAt: () => 0 };
  const tram = { active: true, length: 30, speed: 0, atStop: false, obstacle: null, waitReason: 'room', path };
  const context = { trams: [tram], TRAM_STAND_REACH: 8, Math };
  context.tramConflictGap = trafficFunction('tramConflictGap', context);
  const stands = trafficFunction('tramStandsAt', context);
  const v = {};
  assert.equal(stands(conflict, v), true, 'a tram stopped 5 m before the nose can pull away');
  tram.waitReason = 'signal';
  assert.equal(stands(conflict, v), false, 'a tram held by a red certainly cannot');
  tram.waitReason = 'stop';
  assert.equal(stands(conflict, v), false, 'a tram dwelling at a stop cannot');
  tram.waitReason = 'room';
  tram.atStop = true;
  assert.equal(stands(conflict, v), false, 'boarding dwell');
  tram.atStop = false;
  tram.obstacle = v;
  assert.equal(stands(conflict, v), false, 'the tram waits for this car, so the car goes');
  tram.obstacle = null;
  tram.speed = 1.5;
  assert.equal(stands(conflict, v), false, 'a moving tram is the held-curve forecast\'s job');
  tram.speed = 0;
  conflict.s0 = 9;
  assert.equal(stands(conflict, v), false, '9 m before the nose is outside the stand reach');
  conflict.s0 = -5;
  assert.equal(stands(conflict, v), true, 'its body over the curve still counts');
  conflict.s0 = -40;
  assert.equal(stands(conflict, v), false, 'a tram that has cleared it does not');
});

test('a car that cannot stand on a short link waits for a tram at its exit curve', () => {
  const h = intersectionHarness();
  h.state.phase = 'green';
  h.state.stoppable = true;
  h.state.shortLink = true;
  assert.equal(h.mayEnter(h.car, 5), false, 'the link offers no place to wait short of the curve');
  assert.equal(h.car.held, 'tram');
});

test('a committed bus on a link shorter than its body yields to a tram at the next curve', () => {
  const h = intersectionHarness();
  h.state.phase = 'green';
  h.state.stoppable = false;
  h.car.bus = true;
  h.car.half = 9;
  h.car.speed = 1.2;
  h.car.commit = h.car.edge.to;
  h.car.move = { to: { lanes: [0], len: 10, outSide: 0, setbackFrom: 1.75 }, out: [0], turn: 'S' };
  h.state.nextTram = true;
  assert.equal(h.mayEnter(h.car, 0.5), false, 'the committed bus waits at the upstream line');
  assert.equal(h.car.held, 'tram');
  h.state.nextTram = false;
  assert.equal(h.mayEnter(h.car, 0.5), true, 'it goes once no tram is close');
});

test('a tram section pushes the player out of its body (SAT) and knocks a car back like a bus', () => {
  const reports = [];
  const sparks = [];
  const context = {
    Math, clamp: (x, lo, hi) => Math.max(lo, Math.min(hi, x)),
    satHit: { nx: 0, nz: 0, pen: 0, localX: 0, localZ: 0, pSin: 0, pCos: 1 },
    reportCollision: (...args) => reports.push(args),
    spawnCollisionSparks: (...args) => sparks.push(args)
  };
  context.overlapWithPlayer = trafficFunction('overlapWithPlayer', context);
  const pe = { type: 'car', position: { x: 1.9, y: 0, z: 2, copy() {} }, heading: 0.2, speed: 0, vx: -6, vz: 0 };
  context.player = { entity: pe, halfW: 0.86, halfL: 2.18 };
  const collideWithTram = trafficFunction('collideWithTram', context);
  const tram = { speed: 0, sections: [{ x: 0, z: 0, heading: 0, halfLength: 6, halfWidth: 1.2 }, { x: 0, z: 30, heading: 0, halfLength: 6, halfWidth: 1.2 }] };
  assert.ok(context.overlapWithPlayer(pe.position.x, pe.position.z, 0, 1.2, 6, pe.heading, 0.86, 2.18), 'overlapping to begin with');
  collideWithTram(tram);
  assert.equal(context.overlapWithPlayer(pe.position.x, pe.position.z, 0, 1.2, 6, pe.heading, 0.86, 2.18), null, 'pushed clear');
  assert.ok(pe.position.x > 1.9, 'out the side it came from, the tram unmoved');
  assert.ok(pe.vx > -6, 'knocked back');
  assert.equal(reports.length, 1);
  assert.equal(reports[0][1], tram);
  assert.equal(sparks.length, 1);
  // A pedestrian is pushed aside without a crash sound
  const walker = { type: 'person', position: { x: -1.3, y: 0, z: 31, copy() {} }, heading: 0, speed: 1.4 };
  context.player = { entity: walker, halfW: 0.32, halfL: 0.32 };
  trafficFunction('collideWithTram', context)(tram);
  assert.ok(walker.position.x <= -1.52 + 1e-9);
  assert.equal(reports.length, 1);
});

test('pedestrians stop short of a tram track while a tram is over it or coming', () => {
  // a tram edge along x, and a crosswalk across it at x = 50 (z -10..10)
  const te = { pts: new Float64Array([0, 0, 100, 0]), cum: new Float64Array([0, 100]), len: 100, box: [0, 100, 0, 0], flip: false, reverse: null };
  const route = { ax: 50, az: -10, ux: 0, uz: 1, len: 20 };
  const t = tramOn(te, 30, 10);
  const context = { trams: [t], tramGraph: { edges: [te] }, PED_TRAM_TIME: 6, PED_TRAM_HOLD: { over: false, moving: false }, Math, Infinity };
  context.tramCrossings = trafficFunction('tramCrossings', context);
  context.tramNear = trafficFunction('tramNear', context);
  const tramRoom = trafficFunction('tramRoom', context);
  const p = { route, t: 2, dir: 1 };
  assert.ok(Math.abs(tramRoom(p) - 6.0) < 1e-9, 'stops 2 m before the rails (10 m along)');
  assert.equal(route.tramCrossings.length, 1, 'worked out once and kept on the track');
  t.path.u = -100;
  assert.equal(tramRoom(p), Infinity, 'tram far off');
  t.path.u = 60;
  assert.ok(tramRoom(p) < 7, 'its body over the crossing');
  t.path.u = 90;
  assert.equal(tramRoom(p), Infinity, 'gone by');
  t.path.u = 30;
  assert.equal(tramRoom({ route, t: 9.5, dir: 1 }), Infinity, 'already on the rails: walks on');
  assert.ok(Math.abs(tramRoom({ route, t: 18, dir: -1 }) - 6.0) < 1e-9, 'from the other side');
  t.path.edges[0] = { reverse: te };
  te.reverse = t.path.edges[0];
  t.path.edges[0].len = 100;
  t.path.u = 30; // on the reverse edge, its front at 30 = x 70: heading for x 50
  assert.ok(tramRoom(p) < 7, 'a tram the other way on the same track');
});

// Gridlock regressions (Phase 15.6, tools/bench-traffic.mjs): each pattern below once held cars or trams 90-260 s
test('a tram standing short of a crosswalk for the people on it lets them cross; its body over it never does', () => {
  // the deadlock: someone stopped 1.8 m off the rails for a tram 2 m short of the crosswalk, which waited for them
  const te = { pts: new Float64Array([0, 0, 100, 0]), cum: new Float64Array([0, 100]), len: 100, box: [0, 100, 0, 0], flip: false, reverse: null };
  const route = { ax: 50, az: -10, ux: 0, uz: 1, len: 20 };
  const t = tramOn(te, 48, 0);
  const context = { trams: [t], tramGraph: { edges: [te] }, PED_TRAM_TIME: 6, PED_TRAM_HOLD: { over: false, moving: false }, Math, Infinity };
  context.tramCrossings = trafficFunction('tramCrossings', context);
  context.tramNear = trafficFunction('tramNear', context);
  const tramRoom = trafficFunction('tramRoom', context);
  const p = { route, t: 7, dir: 1 };
  t.waitReason = 'signal';
  assert.ok(tramRoom(p) < 2, 'a tram 2 m off held by its signal: wait for it');
  t.waitReason = 'pedestrian';
  assert.equal(tramRoom(p), Infinity, 'it waits for the people in its way: they cross');
  t.speed = 2;
  assert.ok(tramRoom(p) < 2, 'unless it is moving');
  t.speed = 0;
  t.path.u = 70;
  assert.ok(tramRoom(p) < 2, 'its body over the crossing: wait, whatever it waits for');
});

test('a walker at the tram clearance edge finishes crossing a tram standing short of it', () => {
  // The trap: before = 0 plus a tram standing 2 m short left the walker with zero room for as long as the tram stood.
  const te = { pts: new Float64Array([0, 0, 100, 0]), cum: new Float64Array([0, 100]), len: 100, box: [0, 100, 0, 0], flip: false, reverse: null };
  const route = { ax: 50, az: -10, ux: 0, uz: 1, len: 20 };
  const t = tramOn(te, 48, 0);
  const context = { trams: [t], tramGraph: { edges: [te] }, PED_TRAM_TIME: 6, PED_TRAM_HOLD: { over: false, moving: false }, Math, Infinity };
  context.tramCrossings = trafficFunction('tramCrossings', context);
  context.tramNear = trafficFunction('tramNear', context);
  const tramRoom = trafficFunction('tramRoom', context);
  const atEdge = { route, t: 8, dir: 1 }; // before = (10 - 8) - 2 = 0
  const inside = { route, t: 8.2, dir: 1 }; // before = -0.2, within the old -0.3 dead band
  t.waitReason = 'signal';
  assert.equal(tramRoom(atEdge), Infinity, 'a tram standing short of the crossing no longer pins the walker');
  assert.equal(tramRoom(inside), Infinity, 'nor one just inside the clearance band');
  assert.ok(tramRoom({ route, t: 7.5, dir: 1 }) < 0.6, 'the lookahead still stops the walker on the approach');
  t.speed = 2;
  assert.equal(tramRoom(atEdge), 0, 'a moving tram keeps its lookahead at the edge');
  assert.equal(tramRoom(inside), 0, 'and just inside it');
  t.speed = 0;
  t.path.u = 60;
  assert.equal(tramRoom(atEdge), 0, 'a body over the crossing holds the walker, whatever it waits for');
  assert.equal(tramRoom(inside), 0);
});

test('a tram held at a stop, a red or behind another tram holds only the junction curves under its body', () => {
  const road = { occ: [[]] };
  const te = {
    len: 300, lanes: [],
    // a junction curve 6 m ahead of the front (at 100)
    junctions: [{ s0: 106, s1: 110, held: -1, by: null }]
  };
  const t = tramOn(te, 100, 0);
  const context = tramLaneContext([t]);
  for (const [reason, atStop, held] of [['', false, true], ['curve', false, true], ['signal', false, false], ['tram', false, false],
    ['switch', false, false], ['', true, false]]) {
    t.waitReason = reason;
    t.atStop = atStop;
    context.tramFrame++;
    context.occupyTrams();
    assert.equal(te.junctions[0].held === context.tramFrame, held, `${reason || 'free'}${atStop ? ' at a stop' : ''}`);
  }
  assert.equal(road.occ[0].length, 0);
});

test('a stopped tram before a protected crossing leaves it free while its body and approaching trams still hold it', () => {
  // Measured at Św. Marcin / aleja Niepodległości: the tram stops 0.432 m before a protected car curve. The former
  // 2 m reservation ahead of its nose held the green approach for 139 s across successive waiting trams.
  const te = {
    len: 300, lanes: [],
    junctions: [{ s0: 219.291781584148, s1: 222.52674903824297, held: -1, by: null }]
  };
  const t = tramOn(te, 218.8595495175313, 0);
  const context = tramLaneContext([t]);
  for (const reason of ['signal', 'switch', 'tram', 'car']) {
    t.waitReason = reason;
    context.tramFrame++;
    context.occupyTrams();
    assert.notEqual(te.junctions[0].held, context.tramFrame, `${reason}: stopped short of the protected crossing`);
  }
  t.speed = 2;
  t.waitReason = 'signal';
  context.tramFrame++;
  context.occupyTrams();
  assert.equal(te.junctions[0].held, context.tramFrame, 'an approaching tram retains its lookahead');
  t.waitReason = 'car';
  context.tramFrame++;
  context.occupyTrams();
  assert.equal(te.junctions[0].held, context.tramFrame, 'a tram still braking for a car retains its lookahead');
  t.speed = 0;
  t.path.u = 220;
  context.tramFrame++;
  context.occupyTrams();
  assert.equal(te.junctions[0].held, context.tramFrame, 'a stopped body over the crossing still blocks it');
});

test('a driver kept waiting at an unsignalised zebra gets its turn: people still at the curb no longer hold it', () => {
  const { car } = intersectionHarness();
  car.edge.to.signal = false;
  // pedestrianOn stand-in: someone waiting at the curb, who counts unless the car's turn has come (onIt)
  const match = source.match(/  function mayEnter\([^]*?\n  \}/)[0];
  const calls = [];
  const enter = vm.runInNewContext(`(${match.trim()})`, {
    clock: 0,
    LOOKAHEAD: 70, CROSSWALK: 4.3, PED_COURTESY: 5, SHORT_SIGNAL_LINK: 12, BOX_WAIT_EXIT: 17.5,
    shortOfZebra: () => 6.55, phaseOf: () => 'green', canStopBefore: () => true,
    stopAt: () => -3, boxBusy: () => false, ahead: () => null, connector: () => ({ len: 20 }), yieldToCrossTraffic: () => false,
    pedestrianOn: (n, side, coord, t0, t1, onIt) => (calls.push(onIt), !onIt), turnCrossingOccupied,
    laneCoord: () => 0, timeTo: () => 1, room: () => true,
    alongside: () => false, mergingAhead: () => null, tramBlocks: () => false, shortLinkTramBlocked: () => false, reservationRefused: () => false,
    zebraBeyond: () => false, refuse: (v, why) => ((v.held = why), false)
  });
  car.speed = 0;
  car.pedWait = 3;
  assert.equal(enter(car, 0), false);
  assert.equal(car.held, 'pedestrian');
  car.pedWait = 6;
  assert.equal(enter(car, 0), true, 'after PED_COURTESY seconds it goes once the zebra is clear');
  car.edge.to.signal = true;
  car.commit = null;
  assert.equal(enter(car, 0), false, 'at a signal the WALK decides, not courtesy');
  assert.deepEqual(calls.slice(0, 2), [false, true], 'the turn is passed on as onIt');
  const courtesy = source.match(/  function courtesy\([^]*?\n  \}/);
  assert.ok(courtesy, 'courtesy() marks the crosswalks it passes as crossed, so people at the curb wait');
  const n = { signal: false, crossing: [0, 0, 0] };
  const touched = [];
  const mark = vm.runInNewContext(`(${courtesy[0].trim()})`, { touchNode: (node) => touched.push(node) });
  mark({ edge: { to: n, inSide: 0 }, move: { to: { outSide: 2 } }, conn: null });
  assert.deepEqual(n.crossing.slice(), [1, 0, 1]);
  assert.equal(touched[0], n);
});

test('drivers aim at their pace times the posted limit, within the vehicle top speed', () => {
  const line = source.match(/  const desiredOn = [^\n]*;/)?.[0];
  assert.ok(line, 'desiredOn is present');
  const desiredOn = vm.runInNewContext(`${line.trim()} desiredOn`, { URBAN_LIMIT: 50 / 3.6, Math });
  const car = { pace: 1.1, vmax: 80 / 3.6 };
  close(desiredOn(car, { limit: 30 / 3.6 }), 33 / 3.6);
  close(desiredOn(car, {}), 55 / 3.6); // no limit on the edge: the built-up 50 km/h
  close(desiredOn({ pace: 0.8, vmax: 50 / 3.6 }, { limit: 70 / 3.6 }), 50 / 3.6); // a bus on a 70 km/h artery
});

test('a pedestrian waiting before a diagonal track stays outside the tram safety envelope', () => {
  const h = Math.SQRT1_2;
  const te = { pts: new Float64Array([0, 0, 100, 100]), cum: new Float64Array([0, Math.SQRT2 * 100]),
    len: Math.SQRT2 * 100, box: [0, 100, 0, 100], flip: false, reverse: null };
  const route = { ax: 50 + 10 * h, az: 50 - 10 * h, ux: -h, uz: h, len: 20 };
  const t = { path: { edges: [te], start: [0], n: 1, u: 60 }, length: 32, speed: 2, waitReason: '' };
  const context = { trams: [t], tramGraph: { edges: [te] }, PED_TRAM_TIME: 6, PED_TRAM_HOLD: { over: false, moving: false }, Math, Infinity };
  context.tramCrossings = trafficFunction('tramCrossings', context);
  context.tramNear = trafficFunction('tramNear', context);
  const room = trafficFunction('tramRoom', context);
  const tramSource = readFileSync(join(__dirname, '../js/trams.js'), 'utf8');
  const number = (name) => Number(tramSource.match(new RegExp(`const ${name} = ([0-9.]+);`))[1]);
  const reach = number('PED_REACH');
  const gap = vm.runInNewContext(`(${tramSource.match(/  function obstacleGap\([^]*?\n  \}/)[0].trim()})`, {
    Math, Infinity, TRAM_HALF_WIDTH: number('TRAM_HALF_WIDTH'), SWEEP_STEP: number('SWEEP_STEP'),
    sweepN: 3, sx0: 50 - 2 * h, sx1: 50 + 2 * h, sz0: 50 - 2 * h, sz1: 50 + 2 * h,
    sweepX: [50 - 2 * h, 50, 50 + 2 * h], sweepZ: [50 - 2 * h, 50, 50 + 2 * h],
    sweepTX: [h, h, h], sweepTZ: [h, h, h], _obsV: 0
  });
  for (const dir of [1, -1]) {
    const p = { route, t: dir > 0 ? 2 : 18, dir };
    const stop = p.t + dir * room(p);
    assert.equal(gap(route.ax + route.ux * stop, route.az + route.uz * stop, 0, reach, reach, 0, 0, true), Infinity,
      'a walker holding for the other track must not stop this tram and create a two-track wait cycle');
  }
});

test('straight traffic passes after the rear of an oncoming left turn clears its path, before the far exit line', () => {
  const h = intersectionHarness();
  h.state.phase = 'green';
  h.car.halfWidth = 0.9;
  const line = (x0, z0, x3, z3) => ({ x0, z0, x3, z3, x1: x0 + (x3 - x0) / 3, z1: z0 + (z3 - z0) / 3,
    x2: x0 + 2 * (x3 - x0) / 3, z2: z0 + 2 * (z3 - z0) / 3,
    len: 20, curv: 0, lut: Array.from({ length: 17 }, (_, k) => k * 20 / 16) });
  const candidate = line(0, -10, 0, 10);
  const opposite = { axisIndex: 0, lefts: 1 };
  const holder = { edge: opposite, move: { turn: 'L' }, conn: line(-10, 0, 10, 0), cs: 12, half: 2.3, halfWidth: 0.9 };
  h.car.edge.opposite = opposite;
  Object.assign(h.car.edge.to, { box: [1, 0], boxVehicles: [holder] });
  const roads = readFileSync(join(__dirname, '../js/road-network.js'), 'utf8');
  h.context.curvePoint = vm.runInNewContext(`(${roads.match(/^function curvePoint\([^]*?\n\}/m)[0]})`);
  h.context.boxSample = {};
  h.context.connector = () => candidate;
  h.context.boxSamples = trafficFunction('boxSamples', h.context);
  h.context.boxConflictEnd = trafficFunction('boxConflictEnd', h.context);
  h.context.boxBusy = trafficFunction('boxBusy', h.context);
  assert.equal(h.mayEnter(h.car, 0), false, 'the turning tail still sweeps the straight path');
  holder.cs = 19;
  assert.equal(h.mayEnter(h.car, 0), true, 'the left-turn counter alone cannot reserve the disjoint distant exit');
  assert.equal(opposite.lefts, 1, 'the existing turn/exit occupancy remains claimed');
});

test('a following straight vehicle passes a waiting left-turner once clear of its connector', () => {
  const h = intersectionHarness();
  h.state.phase = 'green';
  h.car.halfWidth = 0.9;
  h.car.half = 2.25;
  const line = (x0, z0, x3, z3) => ({ x0, z0, x3, z3, x1: x0 + (x3 - x0) / 3, z1: z0 + (z3 - z0) / 3,
    x2: x0 + 2 * (x3 - x0) / 3, z2: z0 + 2 * (z3 - z0) / 3,
    len: 20, curv: 0, lut: Array.from({ length: 17 }, (_, k) => k * 20 / 16) });
  const straightConn = line(0, -10, 0, 10);
  const leftConn = line(0, -10, -10, 0);
  const turner = { edge: h.car.edge, move: { turn: 'L' }, conn: leftConn, cs: 5, half: 2.25, halfWidth: 0.9, yielding: true };
  h.context.ahead = () => ({ v: turner, s: 100 + turner.cs });
  h.context.connector = () => straightConn;
  const roads = readFileSync(join(__dirname, '../js/road-network.js'), 'utf8');
  h.context.curvePoint = vm.runInNewContext(`(${roads.match(/^function curvePoint\([^]*?\n\}/m)[0]})`);
  h.context.boxSample = {};
  h.context.boxSamples = trafficFunction('boxSamples', h.context);
  h.context.boxConflictEnd = trafficFunction('boxConflictEnd', h.context);

  assert.equal(h.mayEnter(h.car, 0), false, 'straight vehicle waits while turner has not cleared the connector');
  assert.equal(h.car.held, 'turner');

  turner.cs = 16;
  assert.equal(h.mayEnter(h.car, 0), true, 'straight vehicle enters once turner has cleared the straight path');
});

test('a straight vehicle passing a waiting left-turner on the right on a single-lane approach does not brake longitudinally', () => {
  const matchClears = source.match(/  function clearsTurn\([^]*?\n  \}/)[0];
  const clearsTurn = vm.runInNewContext(`(${matchClears.trim()})`, {});
  const edge = { lanes: [1.8], half: 3.75 };
  const lead = { edge, move: { turn: 'L' }, speed: 0, dl: -0.85, halfWidth: 0.8, conn: null };
  const follower = { edge, move: { turn: 'S' }, speed: 4, dl: 0.85, halfWidth: 0.8, conn: null };
  assert.equal(clearsTurn(follower, lead), true, 'laterally separated passing vehicle clears the waiting left-turner');

  follower.dl = 0; // not shifted right yet
  assert.equal(clearsTurn(follower, lead), false, 'follower directly behind must still brake');
});

test('articulated bus pusher trailer follows front section with lag and accurate hitch kinematics', () => {
  const match = source.match(/  function updateBusTrailer\([^]*?\n  \}/)[0];
  const updateBusTrailer = vm.runInNewContext(`(${match.trim()})`, {
    Math,
    BUS_SPEC: { wheelRadius: 0.48 }
  });

  const bus = {
    x: 0,
    z: 10,
    yaw: 0,
    yawOffset: 0,
    wheelSpin: 0,
    trailer: null
  };

  // First call initializes trailer behind front section
  // Section A half-length is 5.2 m. Hitch point J is at z = 10 - 5.2 = 4.8.
  // Trailer center is at 4.8 - 3.4 = 1.4. Trailer axle is at 4.8 - 4.3 = 0.5.
  const trailer = updateBusTrailer(bus, 0);
  assert.ok(trailer, 'trailer is initialized');
  assert.equal(trailer.yaw, 0);
  assert.ok(Math.abs(trailer.x) < 1e-6);
  assert.ok(Math.abs(trailer.z - 1.4) < 1e-4);
  assert.ok(Math.abs(trailer.axleZ - 0.5) < 1e-4);

  // Advance bus along a gentle curve for several steps (each step < 16 m^2 jump threshold)
  for (let step = 0; step < 10; step++) {
    bus.yaw += 0.04;
    bus.x += Math.sin(bus.yaw) * 0.8;
    bus.z += Math.cos(bus.yaw) * 0.8;
    updateBusTrailer(bus, bus.yaw);
  }

  // Trailer articulates and follows the turn with lag (yaw is non-zero, trailing the front cab)
  assert.ok(trailer.yaw > 0 && trailer.yaw < bus.yaw, 'trailer articulates progressively towards hitch with lag');
});

test('player collides with both front cab and rear trailer of articulated bus', () => {
  const reports = [];
  const sparks = [];
  // Player driving forward at z = -2.2, penetrating rear of trailer (trailer center at z = 1.4, halfL = 3.4)
  const pe = { type: 'car', position: { x: 0, y: 0, z: -2.2, copy() {} }, heading: 0, speed: 10, vx: 0, vz: 10 };
  const context = {
    Math,
    clamp: (x, lo, hi) => Math.max(lo, Math.min(hi, x)),
    satHit: { nx: 0, nz: 0, pen: 0, localX: 0, localZ: 0, pSin: 0, pCos: 1 },
    player: { active: true, entity: pe, halfW: 0.86, halfL: 2.18, push: 0.5 },
    reportCollision: (...args) => reports.push(args),
    spawnCollisionSparks: (...args) => sparks.push(args),
    shove: () => {}
  };
  context.overlapWithPlayer = trafficFunction('overlapWithPlayer', context);
  const matchCollide = source.match(/  function collideWithPlayer\([^]*?\n  \}/)[0];
  const collideWithPlayer = vm.runInNewContext(`(${matchCollide.trim()})`, context);

  const bus = {
    x: 0, z: 10, bus: true, articulated: true, speed: 0, vx: 0, vz: 0, tx: 0, tz: 1,
    trailer: { x: 0, z: 1.4, yaw: 0 }
  };

  // Player collides with trailer section B (half-length 3.4 m)
  collideWithPlayer(bus, bus.trailer.yaw, 1.30, 3.4, bus.trailer.x, bus.trailer.z);
  assert.ok(reports.length > 0, 'collision with trailer section was detected and reported');
  assert.equal(reports[0][1], bus, 'bus entity was identified as collider');
});

test('articulated bus places exactly three wheel instances per bus without duplicate front pairs', () => {
  const matchAxle = source.match(/  function placeAxle\([^]*?\n  \}/)[0];
  const dummy = {
    position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
    rotation: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
    scale: { set() {} },
    matrix: {},
    updateMatrix() {}
  };
  const leftWrites = [];
  const rightWrites = [];
  const leftInst = { setMatrixAt: (slot, m) => leftWrites.push({ slot, pos: { ...dummy.position } }) };
  const rightInst = { setMatrixAt: (slot, m) => rightWrites.push({ slot, pos: { ...dummy.position } }) };

  const placeAxle = vm.runInNewContext(`(${matchAxle.trim()})`, {
    Math, dummy
  });

  const bus = { x: 0, z: 10, wheelSpin: 0, steer: 0.1 };
  const trailer = { x: 0, z: 4.8, wheelSpin: 0 };

  // Place 3 axles for bus 0 (slots 0, 1, 2)
  placeAxle(bus, 0, 0, 0, 0.48, 1.22, 2.45, bus.steer, leftInst, rightInst, 0.48, 0);
  placeAxle(bus, 1, 0, 0, 0.48, 1.22, -3.45, 0, leftInst, rightInst, 0.48, 0.55);
  placeAxle(trailer, 2, 0, 0, 0.48, 1.22, -0.85, 0, leftInst, rightInst, 0.48, 1.10);

  assert.equal(leftWrites.length, 3, 'exactly 3 axles placed per articulated bus');
  assert.equal(rightWrites.length, 3);
  assert.equal(leftWrites[0].slot, 0);
  assert.equal(leftWrites[1].slot, 1);
  assert.equal(leftWrites[2].slot, 2);

  // Front axle at z = 10 + 2.45 = 12.45
  assert.ok(Math.abs(leftWrites[0].pos.z - 12.45) < 1e-4);
  // Mid axle at z = 10 - 3.45 = 6.55
  assert.ok(Math.abs(leftWrites[1].pos.z - 6.55) < 1e-4);
  // Trailer axle at z = 4.8 - 0.85 = 3.95
  assert.ok(Math.abs(leftWrites[2].pos.z - 3.95) < 1e-4);
});

test('left-turner lateral shift stays clear of a tram track on its left', () => {
  const matchSetTrams = source.match(/  function setTrams\([^]*?\n  \}/)[0];
  const matchDrive = source.match(/  function drive\([^]*?\n  \}/)[0];
  const edge = {
    sx: 0, sz: 0, dx: 0, dz: 1, rx: -1, rz: 0, len: 20, lanes: [3.25], half: 4.9,
    opposite: {}, occ: [[]], to: { signal: null }
  };
  const ctx = {
    Math, Map, Infinity,
    trams: [], tramGraph: null, edges: [edge],
    laneAt: (e, i, s) => e.lanes[i],
    changeLanes() {}, accelerate() {}, enter() {}, leave() {},
    ahead: () => null,
    clamp: (x, lo, hi) => Math.max(lo, Math.min(hi, x))
  };
  const { setTrams, drive } = vm.runInNewContext(`${matchSetTrams.trim()}\n${matchDrive.trim()}\n({ setTrams, drive })`, ctx);
  // Opposing track 2.7 m to the left of lane 0 (at x = -3.25 + 2.7 = -0.55), plus a same-lane track directly under x = -3.25
  setTrams({
    trams: [],
    pool: [],
    graph: {
      edges: [
        { pts: new Float64Array([-0.55, 25, -0.55, -5]) },
        { pts: new Float64Array([-3.25, -5, -3.25, 25]) }
      ]
    }
  });
  assert.ok(Math.abs(edge._tramLeftGap - 2.7) < 1e-6, `expected 2.7 m left-side gap, got ${edge._tramLeftGap}`);
  const car = {
    edge, lane: 0, s: 16, conn: null, move: { turn: 'L' },
    half: 2.3, halfWidth: 0.88, axle: 1.35, speed: 0, acc: 0, gap: 10, leaderSpeed: 0,
    wait: 0, pedWait: 0, waitReason: 'tram', laneTimer: 1, dl: 0, dlv: 0
  };
  for (let i = 0; i < 60; i++) drive(car, 1 / 15);
  // Max safe leftward shift: 2.7 - 0.88 - 1.3 = 0.52 m (never -0.85 m into the tram sweep)
  assert.ok(car.dl >= -0.521 && car.dl < -0.2, `expected clamped leftward shift in [-0.52, -0.2), got ${car.dl}`);
});

test('a car enters a tram-swept short link only with the whole body path reserved', () => {
  const run = { te: { id: 'te' }, r: { s0: 0.9, s1: 10, pad: 1 } };
  const g = { occ: [[]] };
  const f = {
    len: 10, axisIndex: 1, to: { signal: false, in: [] }, occ: [[]],
    moves: [{ to: g, out: [0] }], _rsvRuns: [[run]]
  };
  const car = { half: 2.8, speed: 0, wait: 0 };
  const tram = {
    active: true, obstacle: null, speed: 0, length: 30,
    path: { u: 0, n: 1, start: [-80], edges: [run.te], indexAt: () => 0 }
  };
  const state = { room: true, box: false, stops: false, trams: [tram] };
  const context = {
    Math, Number, RSV_SCAN_MARGIN: 10, RSV_TRAM_SPEED: 3, RSV_CLEAR: 2,
    room: () => state.room, timeTo: () => 5, boxBusy: () => state.box, downstreamStops: () => state.stops,
    leadOf: (list) => list[list.length - 1] || null,
    get trams() { return state.trams; }
  };
  const refused = trafficFunction('reservationRefused', context);
  const c = { len: 25.97 };
  assert.equal(refused(car, f, 0, c, 0), false, 'a tram already past the run does not hold the car back');
  tram.path.start = [0];
  tram.path.u = 70; // the tram's rear (u - length = 40) is past the run's end at 10 + 1
  assert.equal(refused(car, f, 0, c, 0), false);
  tram.path.u = -10; // its nose 10 m before the run: 6 s of travel at the 3 m/s start-up speed is 18 m
  assert.equal(refused(car, f, 0, c, 0), true, 'a tram that reaches the run before the rear clears it holds the car');
  tram.obstacle = car;
  assert.equal(refused(car, f, 0, c, 0), false, 'the tram waiting for this very car never holds it');
  tram.obstacle = null;
  tram.path.u = -400;
  assert.equal(refused(car, f, 0, c, 0), false, 'a distant tram is not a forecast');
  f.occ[0].push({ v: { half: 2.5, tram: null }, s: 4 });
  assert.equal(refused(car, f, 0, c, 0), true, 'another body between the line and the far end holds the car');
  f.occ[0][0].s = 14; // rear at 11.5: past the far line
  assert.equal(refused(car, f, 0, c, 0), false);
  state.room = false;
  assert.equal(refused(car, f, 0, c, 0), true, 'an exit lane without room for its length holds the car');
  state.room = true;
  state.box = true;
  assert.equal(refused(car, f, 0, c, 0), true, 'a busy far junction holds the car');
  assert.equal(trafficFunction('reservationRefused', context)(car, { ...f, _rsvRuns: [[]] }, 0, c, 0), false, 'only marked lanes');
});

test('a tram\'s obstacle car stood 20 s on a connector keeps the tram\'s body band, not its forecast, while released', () => {
  const road = { id: 1, occ: [[]], len: 200 };
  const te = {
    len: 300, junctions: [],
    lanes: [{ edge: road, lane: 0, s0: 0, s1: 200, l0: 0, l1: 200, dir: 1, pad: 0.5 }]
  };
  const t = tramOn(te, 100, 0);
  t.v0 = 13;
  const context = tramLaneContext([t]);
  context.protectTramFollower = () => {};
  const car = { half: 2.2, halfWidth: 0.9, speed: 0, wait: 5, conn: {}, released: null, tram: null };
  t.obstacle = car;
  // the proxy lane entry's [rear, front] after a frame, or null
  const frame = () => {
    road.occ[0] = [{ v: car, s: 62 }]; // 2.5 m short of where the proxy starts, still on the connector
    context.tramProxiesUsed = 0;
    context.occupyTrams();
    const p = road.occ[0].find((o) => o.v.tram);
    return p ? [p.s - p.v.half, p.s + p.v.half] : null;
  };
  const full = frame();
  assert.ok(full && full[1] > 100.9, `a car that has waited only 5 s still has the whole proxy ahead of it, got ${full}`);
  car.wait = 20;
  const band = frame();
  assert.ok(band && Math.abs(band[0] - full[0]) < 1e-9 && band[1] < 100.7, `released: only the body band remains, got ${band}`);
  car.speed = 0.6;
  car.wait = 0; // it moved, which resets its wait
  assert.deepEqual(frame(), band, 'the release stays latched while it creeps');
  t.speed = 3; // the tram moves off: it no longer waits for the car
  const moving = frame();
  assert.ok(moving[1] > 100.9, 'a moving tram brings its proxy back');
  assert.equal(car.released, null);
  t.speed = 0;
  car.speed = 0;
  car.wait = 20;
  frame();
  assert.equal(car.released, t);
  t.obstacle = null; // the tram waits for someone else
  assert.deepEqual(frame(), full, 'a tram that no longer waits for the car brings its proxy back');
  assert.equal(car.released, null);
});

test('box curvature samples of a connector with a shifted stop line follow the Bezier, not the straight stub', () => {
  const roads = readFileSync(join(__dirname, '../js/road-network.js'), 'utf8');
  const curvePoint = vm.runInNewContext(`(${roads.match(/^function curvePoint\([^]*?\n\}/m)[0]})`);
  const curve = {
    x0: -2038.93, z0: -438.65, x1: -2036.05, z1: -445.98, x2: -2019.54, z2: -446.95, x3: -2002.08, z3: -440.82,
    len: 39.43346, curv: 0.16106,
    lut: [0, 1.47576737, 2.99882746, 4.62286711, 6.38378143, 8.30244827, 10.38873577, 12.64495659,
      15.06837654, 17.65290833, 20.39025497, 23.27067947, 26.28353119, 29.41763878, 32.66158676, 36.00394440, 39.43346024]
  };
  const lead = 6, tx = curve.x1 - curve.x0, tz = curve.z1 - curve.z0, tl = Math.hypot(tx, tz);
  const led = { ...curve, lead, ux: tx / tl, uz: tz / tl, len: curve.len + lead };
  const context = { curvePoint, boxSample: {} };
  const boxSamples = trafficFunction('boxSamples', context);
  boxSamples(curve);
  boxSamples(led);
  const peak = (c) => {
    let k = 0;
    for (let i = 1; i < c.boxBends.length; i++) if (c.boxBends[i] > c.boxBends[k]) k = i;
    return { s: c.len * k / (c.boxBends.length - 1), bend: c.boxBends[k] };
  };
  const a = peak(curve), b = peak(led);
  assert.ok(Math.abs(b.s - (a.s + lead)) < 0.6, `sharpest bend at ${b.s}, expected ${a.s + lead}`);
  assert.ok(Math.abs(b.bend - a.bend) / a.bend < 0.02);
  for (let i = 0; i < led.boxBends.length; i++) {
    if (led.len * i / (led.boxBends.length - 1) <= lead) assert.equal(led.boxBends[i], 0, 'no curvature on the stub');
  }
});
