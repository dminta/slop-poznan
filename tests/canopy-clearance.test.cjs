const assert = require('node:assert/strict');
const { join } = require('node:path');
const test = require('node:test');

test('tram decks clear tall furniture and support contact wires', async () => {
  const { data } = await import('../tools/audit-canopy-clearance.mjs');
  const hits = data.hits.filter((h) => data.targetCanopies.includes(h.index) &&
    ['led-lamp', 'gas-lamp', 'park-lamp', 'tree', 'tram-pole', 'tram-arm', 'tram-span'].includes(h.kind));
  assert.deepEqual(hits, []);
  assert.deepEqual(data.parkLampsUnderTransitDecks, [], 'park globes stay outside transit decks, even below the roof');
  assert.ok(data.targetCanopies.includes(10), 'the tram platform deck is selected');
  assert.ok(data.targetCanopies.includes(184), 'the low roof is selected');
  assert.ok(data.hangers.length > 8, 'deck hangers replace overhead supports');
  for (const canopy of [7, 8, 9, 10]) {
    assert.ok(data.hangers.some((h) => h.canopy === canopy), `canopy ${canopy} has wire hangers`);
  }
  assert.ok(data.hangers.every((h) => h.top > 5.8 && h.top <= 6.1));
  assert.deepEqual(data.missingSignalSupports, []);
  assert.equal(data.acceptedRoofOpeningCount, 36);
  assert.equal(data.acceptedRoofOpenings.length, 36);
  assert.ok([1, 6, 12, 18, 19, 29, 49, 81].every((index) =>
    data.acceptedRoofOpenings.some((h) => h.index === index)));
  assert.equal(data.acceptedRoofOpenings.filter((h) => h.index === 1).length, 11);
  assert.deepEqual(data.hits, []);
  const remainingRail = data.hits.filter((h) => h.kind === 'rail-mast');
  assert.deepEqual(remainingRail, []);
  const nearby = (p) => Math.hypot(p.x + 380, p.z - 229) < 5;
  const poles = data.tramPoles.filter(nearby);
  assert.equal(poles.length, 1, 'the low roof keeps one nearby traction pole');
  assert.ok(data.tramArms.some((a) => Math.hypot(a.ax - poles[0].x, a.az - poles[0].z) < 0.01),
    'that pole carries the contact wire on a cantilever');
});

test('overlapping decks choose the highest qualifying underside regardless of order', () => {
  const { readFileSync } = require('node:fs');
  const vm = require('node:vm');
  const source = readFileSync(join(__dirname, '../js/tram-infra.js'), 'utf8');
  const geometry = source.slice(source.indexOf('function makeObb('), source.indexOf('function shelterZones('));
  const keepout = source.slice(source.indexOf('function createCanopyKeepout('),
    source.indexOf('// Every layout caller'));
  const create = vm.runInNewContext(geometry + keepout + '\ncreateCanopyKeepout');
  const low = { cx: 0, cz: 0, w: 10, d: 10, ang: 0, clearance: 4.6 };
  const high = { ...low, clearance: 6.1 };
  for (const decks of [[low, high], [high, low]]) {
    const k = create(decks);
    assert.equal(k.at(0, 0, 0.001, 6.6).source, high);
    assert.equal(k.at(0, 0, 0.001, 5).source, low);
    assert.equal(k.at(20, 20), null);
  }
  const tapered = { cx: 0, cz: 0, w: 20, d: 10, ang: 0, clearance: 5,
    pts: [-10, -5, 10, -2, 10, 5, -10, 5] };
  const kt = create([tapered]);
  // At x = 8, the sloped edge sits at z = -2.30 (normal offset factor ~0.989).
  assert.equal(kt.at(8, -3, 0.001, 8.2), null, 'outside the tapered polygon inside the bounding rect');
  assert.equal(kt.isClear(8, -2.55, 0.2, 8.2), true, '0.25 m outside the sloped edge clears a 0.2 m mast');
  assert.equal(kt.isClear(8, -2.45, 0.2, 8.2), false, 'within 0.2 m of the sloped edge is caught');
  assert.equal(kt.at(8, 0, 0.001, 8.2).source, tapered, 'interior opening stays inside the polygon');
});

test('polygon deck audit checks pts instead of the overbuilt bounding rectangle', () => {
  const { readFileSync } = require('node:fs');
  const vm = require('node:vm');
  const source = readFileSync(join(__dirname, '../tools/audit-canopy-clearance.mjs'), 'utf8');
  const geom = source.slice(source.indexOf('function circleHits('), source.indexOf('// Match the generator'));
  const ctx = { Math };
  vm.runInNewContext(geom, ctx);
  const tapered = { cx: 0, cz: 0, w: 20, d: 10, ang: 0, pts: [-10, -5, 10, -2, 10, 5, -10, 5] };
  assert.equal(ctx.circleHits(tapered, 8, -3.5, 0.2), false, 'outside the tapered deck edge');
  assert.equal(ctx.circleHits(tapered, 8, -2.55, 0.2), false, '0.25 m outside the sloped edge clears r=0.2');
  assert.equal(ctx.circleHits(tapered, 8, -2.45, 0.2), true, 'grazing within r=0.2 hits');
  assert.equal(ctx.segmentHits(tapered, { ax: 5, az: -4, bx: 10, bz: -4 }), false, 'arm outside tapered deck');
  assert.equal(ctx.segmentHits(tapered, { ax: 5, az: -4, bx: 5, bz: 0 }), true, 'arm crossing tapered deck');
});

test('canopy bounds retain circles touching rotated and polygon decks', () => {
  const { readFileSync } = require('node:fs');
  const vm = require('node:vm');
  const source = readFileSync(join(__dirname, '../tools/audit-canopy-clearance.mjs'), 'utf8');
  const geom = source.slice(source.indexOf('function circleHits('), source.indexOf('// Match the generator'));
  const bounds = source.slice(source.indexOf('function canopyBounds('), source.indexOf('const hits = []'));
  const context = { Math };
  vm.runInNewContext(geom + bounds, context);
  const decks = [
    { cx: 0, cz: 0, w: 10, d: 4, ang: Math.PI / 4 },
    { cx: 0, cz: 0, w: 2, d: 2, ang: 0, pts: [-10, -5, 10, -2, 10, 5, -10, 5] }
  ];
  for (const c of decks) {
    const b = context.canopyBounds(c);
    for (const [x, z, r] of [[0, 0, 0.1], [b.maxX + 0.1, 0, 0.1], [30, 30, 0.2]]) {
      assert.ok(!context.circleHits(c, x, z, r) || context.circleMayHitBounds(b, x, z, r));
    }
    assert.ok(context.circleMayHitBounds(b, b.maxX + 0.1, 0, 0.1));
    assert.ok(!context.circleMayHitBounds(b, 30, 30, 0.2));
  }
  const [rotated] = decks;
  const x = (5 + 2) * Math.SQRT1_2 + 0.09, z = (5 - 2) * Math.SQRT1_2;
  assert.ok(context.circleHits(rotated, x, z, 0.1));
  assert.ok(context.circleMayHitBounds(context.canopyBounds(rotated), x, z, 0.1));
  assert.ok(context.circleMayHitBounds(context.canopyBounds(decks[1]), 9.9, 0, 0.2));
  assert.ok(context.circleHits(decks[1], 9.9, 0, 0.2));
});

test('railway opening acceptance respects source rings and the track-free fallback', () => {
  const { readFileSync } = require('node:fs');
  const vm = require('node:vm');
  const source = readFileSync(join(__dirname, '../tools/audit-canopy-clearance.mjs'), 'utf8');
  const segment = source.slice(source.indexOf('function segmentHits('), source.indexOf('// Match the generator'));
  const points = source.slice(source.indexOf('function pointInRing('), source.indexOf('const railSegments = []'));
  const accept = source.slice(source.indexOf('function acceptedRoofOpening('), source.indexOf('const objects = []'));
  const context = { Math, ring: null, railSegments: [], sourceRoofRing: () => context.ring };
  vm.runInNewContext(segment + points + accept, context);
  const deck = { cx: 0, cz: 0, w: 10, d: 10, ang: 0 };
  const mast = { x: 0, z: 0 };
  assert.equal(context.acceptedRoofOpening(0, deck, mast), true);
  context.railSegments = [{ ax: -6, az: 4, bx: 6, bz: 4 }];
  assert.equal(context.acceptedRoofOpening(0, deck, mast), false, 'a track crosses the deck');
  context.railSegments = [{ ax: 6, az: 0, bx: 6, bz: 1 }];
  assert.equal(context.acceptedRoofOpening(0, deck, { x: 4, z: 0 }), false, 'track clearance is below 2.5 m');
  context.ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  context.railSegments = [{ ax: -6, az: 0, bx: 6, bz: 0 }];
  assert.equal(context.acceptedRoofOpening(0, deck, mast), true, 'source ring takes precedence');
  assert.equal(context.acceptedRoofOpening(0, deck, { x: 4, z: 0 }), false, 'outside the source ring');
});

test('no placed prop, lamp, tree, pit, sign, pole or machine intrudes on any tram shelter or its open front', async () => {
  const { data, exitCode } = await import('../tools/audit-shelter-clearance.mjs');
  assert.equal(exitCode, 0);
  assert.equal(data.shelters, 224);
  assert.equal(data.affectedShelters, 0, JSON.stringify(data.hits));
  assert.equal(data.furnitureHits.length, 0, JSON.stringify(data.furnitureHits));
  assert.equal(data.strictAffectedShelters, 1);
  assert.deepEqual(data.strictPoleHits.map((p) => p.name), ['Rondo Rataje']);
  assert.deepEqual(data.byZone, { footprint: 0, margin: 0, access: 0 });
  assert.deepEqual(data.byKind, {});
});
