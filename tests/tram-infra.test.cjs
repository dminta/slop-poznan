const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const { loadModule } = require('./helpers/module.cjs');
const { THREE } = require('./helpers/three-stub.cjs');

// Tram infrastructure placement (js/tram-infra.js layoutTramInfrastructure) on the real Poznań network, with the street
// furniture street-details.js stands along the curbs (three.js stubbed out, as in road-network.test.cjs). Nothing of
// it is handed to the road network in the app (it is built after it), but platforms and poles must still keep clear of
// the car lanes: fed to the network as obstacles, they must leave its largest strongly connected set almost whole
// (docs/world.md obstacle rule). Measured 2026-10-28: 4209 edges with the furniture, 4209 with the tram footprints added
// (27 lost when the poles kept off the straight lanes only and stood on turning paths); 129 stops (102 islands) from 142 stop nodes, 2300+ poles. The mainline railway's layout
// (layoutRailInfrastructure) is checked on the same network: 8453 pieces (66 km; 3009 outside the detail box, 29 over
// water, 282 at roads, 43 at tram tracks), 143 end walls, 1007 masts (827 cantilevers, 113 portals), and 29.3 km of
// corridor boundary in 266 runs (46 of them gap stubs; 25.9 km over a solid wall, 5.6 km round the Poznań Główny
// yard), and a player keep-out raster of 344k 1 m cells.
function inert() {
  const store = {};
  return new Proxy(function () {}, {
    get(_target, key) {
      if (key === Symbol.iterator) return function* () {};
      if (key === Symbol.toPrimitive) return () => 0;
      if (key === 'then') return undefined;
      if (key === 'length') return 0;
      return key in store ? store[key] : (store[key] = inert());
    },
    set(_target, key, value) { store[key] = value; return true; },
    apply: () => inert(),
    construct: () => inert()
  });
}

function createThreeStubs() {
  const meshes = [];
  const shaderAttrs = [];
  const three = inert();
  three.Object3D = THREE.Object3D;
  three.Group = function () {
    const g = inert();
    g.children = [];
    g.add = (mesh) => { if (mesh) { g.children.push(mesh); meshes.push(mesh); } };
    return g;
  };
  three.InstancedBufferAttribute = function (data, size) {
    const attr = inert();
    attr.data = data;
    attr.size = size;
    return attr;
  };
  three.InstancedMesh = function (geometry, material, count) {
    const mesh = inert();
    mesh.geometry = geometry;
    mesh.material = material;
    mesh.count = count;
    if (geometry.attributes.tie) {
      mesh.topY = new Float64Array(count);
      mesh.setMatrixAt = (i, matrix) => {
        mesh.topY[i] = matrix.elements[13] + matrix.elements[5] / 2;
      };
    }
    return mesh;
  };
  three.BoxGeometry = function (...args) {
    const b = inert();
    b.attributes = { position: inert() };
    b.setAttribute = (name, attr) => { b.attributes[name] = attr; };
    b.clone = () => {
      const c = three.BoxGeometry();
      c.attributes = { ...b.attributes };
      return c;
    };
    return b;
  };
  const tsl = inert();
  tsl.attribute = (name, type) => {
    shaderAttrs.push({ name, type });
    const node = inert();
    node._isAttribute = true;
    node._attrName = name;
    node._attrType = type;
    return node;
  };
  tsl.Fn = (fn) => () => fn();
  return { three, tsl, meshes, shaderAttrs };
}

test('tram stops, platforms, poles and railway masts keep clear of the car lanes', async () => {
  const config = await import('../js/city-config.js');
  const { GEO } = await import('../js/geodata.js');
  const logs = [];
  const { buildRoadNetwork, CROSSWALK, CROSSWALK_REACH, STOP_SETBACK } = loadModule(readFileSync(join(__dirname, '../js/road-network.js'), 'utf8'), {
    imports: { './city-config.js': config, './geodata.js': { GEO } },
    globals: { console: { info: (line) => logs.push(line) } },
    filename: 'road-network.js'
  });
  // street furniture keeps off the tram tracks through city-grid.js's track index (the module, not the built grid)
  const gridModule = loadModule(readFileSync(join(__dirname, '../js/city-grid.js'), 'utf8'), {
    imports: { 'three/webgpu': inert(), 'three/addons/utils/BufferGeometryUtils.js': inert(), './city-config.js': config,
      './geodata.js': { GEO }, './tsl-materials.js': inert() },
    filename: 'city-grid.js'
  });
  const { clearOfRails } = gridModule;
  const grid = gridModule.buildCityGrid(inert());
  const { buildStreetDetails } = loadModule(readFileSync(join(__dirname, '../js/street-details.js'), 'utf8'), {
    imports: {
      'three/webgpu': inert(), 'three/tsl': inert(), 'three/addons/utils/BufferGeometryUtils.js': inert(),
      './city-config.js': config, './road-network.js': { buildRoadNetwork, CROSSWALK, CROSSWALK_REACH, STOP_SETBACK }, './tsl-materials.js': inert(),
      './satellite-sites.js': { satelliteClearance: () => Infinity },
      './trees.js': { createTreeField: () => ({ group: inert() }) },
      './city-grid.js': { pavedPlazaRects: [], parkTreeSites: [], parkLampSites: [], clearOfRails }
    },
    globals: { console: { info() {}, log() {}, warn() {} }, Math, Object, Array, Set, Map, Number, Infinity, JSON, Symbol,
      Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array, Float64Array, Promise, String, Error,
      document: inert() },
    filename: 'street-details.js'
  });
  const { three, tsl, meshes, shaderAttrs } = createThreeStubs();
  const { layoutTramInfrastructure, layoutRailInfrastructure, buildTramInfrastructure, stopFurnitureColliders } =
    loadModule(readFileSync(join(__dirname, '../js/tram-infra.js'), 'utf8'), {
      imports: {
        'three/webgpu': three, 'three/tsl': tsl, 'three/addons/utils/BufferGeometryUtils.js': inert(),
        './geodata.js': { GEO }, './city-config.js': config, './tsl-materials.js': inert()
      },
      globals: { Math, Object, Array, Set, Map, Number, Infinity, JSON, Symbol, Float32Array, Float64Array, Promise,
        String, Error, document: inert(), console: { info() {}, warn() {}, log() {} } },
      filename: 'tram-infra.js'
    });
  const km = (net) => net.edges.reduce((sum, e) => sum + e.span, 0) / 1000;

  const { footprints } = buildStreetDetails(inert());
  const network = buildRoadNetwork([], footprints);
  const layout = layoutTramInfrastructure(network, grid);
  const rail = layoutRailInfrastructure(network);
  const { stops, poles, spans, arms, laneDist, tracks } = layout;

  assert.ok(stops.length >= 100, `${stops.length} stops`);
  assert.ok(stops.filter((s) => s.kind === 'island').length >= 80, 'most stops get a platform island');
  assert.ok(poles.length > 1500 && spans.length + arms.length > 1000, `${poles.length} poles`);
  for (const s of stops) {
    const rail = GEO.rail[s.railIndex];
    assert.equal(rail.kind, 'tram');
    const tr = tracks.find((t) => t.railIndex === s.railIndex);
    assert.ok(s.s >= 0 && s.s <= tr.len + 1e-6 && Number.isFinite(s.heading) && Math.abs(s.dir) === 1);
    if (rail.oneway) assert.equal(s.dir, 1, `${s.name} runs the one-way track's way`);
    // the platform (or sidewalk stop) is on the right of the travel direction
    assert.equal(s.side, s.dir, `${s.name} platform on the right`);
  }
  assert.ok(poles.every((q) => laneDist(q.x, q.z) >= 2), 'poles keep 2 m from every lane centreline');
  // The Ostrów Tumski line (closed for rebuilding in the OSM data, kept through its route=tram relations), Most
  // Teatralny and Fredry: their stops have track now
  for (const name of ['Katedra', 'Rondo Śródka', 'Fredry', 'Most Teatralny', 'Pl. Wielkopolski', 'Stare Zoo']) {
    assert.ok(stops.some((s) => s.name === name), `a stop named ${name}`);
  }

  // Behavioural check against the built scene: a point just behind a diagonal shelter's glass must be free, while the
  // glass plane and the inside stay blocked. Uses controllers.js's own broad and narrow phases, as the player does.
  {
    const infra = buildTramInfrastructure(inert(), network, { tram: layout, rail });
    const ballast = meshes.find((m) => m.name === 'RailBallast');
    const overlapping = rail.pieces.map((p, i) => ({ p, i })).filter(({ p }) =>
      Math.hypot((p.ax + p.bx) / 2 + 1686.14, (p.az + p.bz) / 2 - 1337.475) < 0.3);
    assert.equal(overlapping.length, 2, 'two ballast pieces overlap near the Łazarz sleeper flicker site');
    assert.notEqual(overlapping[0].p.railIndex, overlapping[1].p.railIndex);
    const [a, b] = overlapping.map(({ i }) => ballast.topY[i]);
    assert.ok(Math.abs(a - b) >= 0.004 - 1e-6, `overlapping ballast needs distinct top planes, got ${a} and ${b}`);
    const bufferBeamMesh = meshes.find((m) => m.name === 'TramBufferStops');
    const bufferFrameMesh = meshes.find((m) => m.name === 'TramBufferStopFrames');
    assert.equal(bufferBeamMesh?.count, layout.bufferStops.length, 'one striped beam per data-edge buffer stop');
    assert.equal(bufferFrameMesh?.count, layout.bufferStops.length, 'one steel frame per data-edge buffer stop');
    const src = readFileSync(join(__dirname, '../js/controllers.js'), 'utf8');
    const cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a)));
    const fnSrc = cut('function collisionBody(', '\n// The taxi');
    const nearSrc = cut('  nearColliders(x, z, r) {', '\n  resolveHorizontalCollision(');
    const { collisionBody, buildingContact, nearColliders } = new Function(
      `${fnSrc}\nconst nearColliders = function ${nearSrc.trim().replace(/^nearColliders/, '')};\n` +
      'return { collisionBody, buildingContact, nearColliders };')();
    const mgr = { colliders: infra.colliders, _colliderCells: null, nearColliders };
    const blocked = (mode, radius, x, y, z) => {
      const body = collisionBody(mode, radius, 0);
      for (const c of mgr.nearColliders(x, z, 8)) if (buildingContact(c, x, y + 0.01, z, body)) return true;
      return false;
    };
    let diagonal = 0;
    for (const st of stops) {
      if (!st.shelter) continue;
      const { x, y, z, yaw, len } = st.shelter;
      if (Math.abs(Math.sin(2 * yaw)) <= 0.5) continue; // only a diagonal shelter's AABB reaches past its glass
      diagonal++;
      const cs = Math.cos(yaw), sn = Math.sin(yaw);
      // local (lx, lz) -> world: x axis (cs, -sn), z axis (sn, cs)
      const W = (lx, lz) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs];
      for (const lx of [-1.5, -0.75, 0, 0.75, 1.5].map((v) => (v * len) / 4.4)) {
        const [bx, bz] = W(lx, -0.92);
        assert.ok(!blocked('person', 0.01, bx, y, bz), `${st.name}: 0.3 m behind the glass is free`);
        const [gx, gz] = W(lx, -0.62);
        assert.ok(blocked('person', 0.01, gx, y, gz), `${st.name}: the glass plane blocks`);
        const [fx, fz] = W(lx, 0.3);
        assert.ok(!blocked('person', 0.01, fx, y, fz), `${st.name}: the open front inside the shelter is free`);
      }
      const [benchX, benchZ] = W(0, -0.38);
      assert.ok(blocked('person', 0.01, benchX, y, benchZ), `${st.name}: the bench blocks`);
      const [openX, openZ] = W(0, 0.31);
      assert.ok(!blocked('person', 0.48, openX, y, openZ), `${st.name}: a walker can enter from the open front`);
      // A person's 0.48 m radius whose body edge is 0.3 m off the glass stays free.
      const [qx, qz] = W(0, -0.62 - 0.3 - 0.48);
      assert.ok(!blocked('person', 0.48, qx, y, qz), `${st.name}: a walker 0.3 m off the glass is free`);
      // The end panel / advert collider stops inside its face and frees a point 0.1 m beyond it.
      const [ex, ez] = W(len / 2 + 0.1, 0);
      assert.ok(!blocked('person', 0.01, ex, y, ez), `${st.name}: 0.1 m past the end panel is free`);
      const [px, pz] = W(len / 2 - 0.01, 0);
      assert.ok(blocked('person', 0.01, px, y, pz), `${st.name}: the end panel blocks`);
    }
    assert.ok(diagonal >= 100, `${diagonal} diagonal shelters probed`);
  }

  // No tram track bed remains: there is no TramBallast mesh, and every tram rail piece sits at ground level or on a
  // curb island's paving. The mainline railway keeps its own ballast and per-instance sleeper tie attribute.
  {
    assert.equal(meshes.find((m) => m.name === 'TramBallast'), undefined, 'no tram ballast mesh');
    assert.ok(layout.pieces.length > 0, `${layout.pieces.length} tram rail pieces`);
    assert.ok(layout.pieces.every((p) => p.ground === 0 || p.ground === 0.22),
      'tram rail pieces sit on the ground or a curb island');
    const railBallast = meshes.find((m) => m.name === 'RailBallast');
    assert.ok(railBallast && railBallast.count > 0, `${railBallast?.count} rail ballast instances`);
    assert.ok(railBallast.geometry.attributes.tie, 'RailBallast geometry carries tie attribute');
    assert.equal(railBallast.geometry.attributes.tie.size, 2, 'RailBallast tie attribute has size 2');
    assert.equal(railBallast.geometry.attributes.tie.data.length, railBallast.count * 2, 'RailBallast tie data covers all instances');
    const tieShaderAttrs = shaderAttrs.filter((a) => a.name === 'tie');
    assert.equal(tieShaderAttrs.length, 1, 'only mainline railway ballast material requests the tie attribute');
  }

  // Every tram track a route uses has rendered rails and an overhead line, also beyond the detail box: the OSM data keeps
  // 11.4 km of tram track outside it (Starołęka, Franowo, Junikowo, Górczyn, Dębiec, Miłostowo...), the routes run on it
  // and the trams drive there. layoutTrackRails used to drop that track as !isLand (the land raster ends at the box),
  // so trams ran past the last rail piece and wire at z 2846 (Starołęka). Rails and wires now continue over the
  // outskirts land.
  {
    const [bx0, bx1, bz0, bz1] = GEO.frame.detailBox;
    const outside = (x, z) => x <= bx0 || x >= bx1 || z <= bz0 || z >= bz1;
    const laid = new Map(); // railIndex -> metres of rail pieces
    for (const p of layout.pieces) laid.set(p.railIndex, (laid.get(p.railIndex) || 0) + Math.hypot(p.bx - p.ax, p.bz - p.az));
    let routedKm = 0;
    let outsideKm = 0;
    const bare = [];
    for (const tr of tracks) {
      if (!GEO.rail[tr.railIndex].routes.length) continue;
      routedKm += tr.len / 1000;
      const got = laid.get(tr.railIndex) || 0;
      // a chord is never longer than its arc: a routed track with every piece laid is within 0.5% of its length
      if (got < tr.len * 0.995) bare.push({ tr, got });
      for (let k = 0; k + 1 < tr.n; k++) {
        const mx = (tr.p[2 * k] + tr.p[2 * k + 2]) / 2, mz = (tr.p[2 * k + 1] + tr.p[2 * k + 3]) / 2;
        if (outside(mx, mz)) outsideKm += Math.hypot(tr.p[2 * k + 2] - tr.p[2 * k], tr.p[2 * k + 3] - tr.p[2 * k + 1]) / 1000;
      }
    }
    assert.ok(outsideKm > 11, `${outsideKm.toFixed(2)} km of routed tram track beyond the detail box`);
    assert.ok(routedKm > 120, `${routedKm.toFixed(1)} km of routed tram track`);
    // The Starołęka tracks (lines 7, 12 and 13) run on to z 3125 with rails
    assert.ok(layout.pieces.some((p) => Math.max(p.az, p.bz) > 3100 && p.ax > 600 && p.ax < 700), 'rails reach Starołęka z 3100');
    // The data-edge dead ends get a physical buffer stop. 24 tram endpoints lie outside the box on the 2026-11-17
    // data; rails 848 and 1013 meet at (4468.2, 2884.4), a switch the geodata cut in two, so 22 are dead ends (the
    // Starołęka pair 1200/1201 included, and the route-less 1013 fragment's far end). Interior depot stubs get none.
    assert.equal(layout.bufferStops.length, 22, `${layout.bufferStops.length} data-edge buffer stops`);
    {
      const endpoints = [];
      for (const tr of tracks) {
        const p = tr.p, n = tr.n;
        const sa = Math.hypot(p[2] - p[0], p[3] - p[1]) || 1;
        const sb = Math.hypot(p[2 * n - 2] - p[2 * n - 4], p[2 * n - 1] - p[2 * n - 3]) || 1;
        endpoints.push({ railIndex: tr.railIndex, x: p[0], z: p[1],
          dx: -(p[2] - p[0]) / sa, dz: -(p[3] - p[1]) / sa });
        endpoints.push({ railIndex: tr.railIndex, x: p[2 * n - 2], z: p[2 * n - 1],
          dx: (p[2 * n - 2] - p[2 * n - 4]) / sb, dz: (p[2 * n - 1] - p[2 * n - 3]) / sb });
      }
      for (const b of layout.bufferStops) {
        assert.ok(outside(b.x, b.z), `buffer stop ${b.x.toFixed(1)}, ${b.z.toFixed(1)} is outside the box`);
        // It stands 0.5 m beyond one chain end, facing outward, and that end is not a junction.
        const end = endpoints.find((e) => Math.hypot(e.x + e.dx * 0.5 - b.x, e.z + e.dz * 0.5 - b.z) < 1e-6 &&
          e.railIndex === b.railIndex);
        assert.ok(end, `buffer stop at ${b.x.toFixed(1)}, ${b.z.toFixed(1)} follows a track end`);
        assert.ok(!endpoints.some((o) => o !== end && o.railIndex !== end.railIndex &&
          Math.hypot(o.x - end.x, o.z - end.z) < 1.5), 'no buffer stop at a switch');
      }
      assert.ok(layout.bufferStops.some((b) => b.x > 600 && b.x < 700 && b.z > 3100 && b.z < 3130),
        'the Starołęka data edge gets a buffer stop');
      assert.ok(layout.bufferStops.some((b) => b.railIndex === 1013), 'the route-less fragment end is included');
      // The interior depot stubs keep their old look (they are not data-edge ends).
      assert.ok(!layout.bufferStops.some((b) => Math.abs(b.x + 2690) < 20 && Math.abs(b.z - 2266) < 20));
    }
    // A support (pole, arm or span end) within 45 m of every 10 m sample of routed track beyond the box, so the wire is
    // carried there too (a track with no side clear for a pole within 9 m would stay bare)
    const supports = [...poles.map((q) => [q.x, q.z]), ...layout.spans.flatMap((q) => [[q.ax, q.az], [q.bx, q.bz]]),
      ...layout.arms.map((q) => [q.ax, q.az])];
    const cells = new Map();
    for (const [x, z] of supports) {
      const key = Math.floor(x / 64) * 100003 + Math.floor(z / 64);
      (cells.get(key) || cells.set(key, []).get(key)).push([x, z]);
    }
    const near = (x, z, r) => {
      for (let ix = Math.floor((x - r) / 64); ix <= Math.floor((x + r) / 64); ix++) {
        for (let iz = Math.floor((z - r) / 64); iz <= Math.floor((z + r) / 64); iz++) {
          for (const [sx, sz] of cells.get(ix * 100003 + iz) || []) if (Math.hypot(sx - x, sz - z) <= r) return true;
        }
      }
      return false;
    };
    let samples = 0;
    const unsupported = [];
    for (const tr of tracks) {
      if (!GEO.rail[tr.railIndex].routes.length) continue;
      for (let s = 0; s <= tr.len; s += 10) {
        const P = (() => { let k = 0; while (k + 2 < tr.n && tr.cum[k + 1] < s) k++; const t = (s - tr.cum[k]) / ((tr.cum[k + 1] - tr.cum[k]) || 1);
          return { x: tr.p[2 * k] + (tr.p[2 * k + 2] - tr.p[2 * k]) * t, z: tr.p[2 * k + 1] + (tr.p[2 * k + 3] - tr.p[2 * k + 1]) * t }; })();
        if (!outside(P.x, P.z)) continue;
        samples++;
        if (!near(P.x, P.z, 45)) unsupported.push(`rail ${tr.railIndex} at ${P.x.toFixed(0)}, ${P.z.toFixed(0)}`);
      }
    }
    assert.ok(samples > 1000, `${samples} samples beyond the box`);
    assert.deepEqual(unsupported, [], 'the overhead line is carried along the routed track beyond the box');

    // Outside the box nothing stands off outskirts land: the Warta is the gap between two OUTSKIRTS rings at Most
    // Przemysła I (x 105-154, z 2964-2981; ways 52076600 and 73305565 are bridges with no deck in the data), where rail
    // pieces and poles used to be laid on open water (26+ pieces, 6 poles)
    const toPts = (r) => r.map((p) => (Array.isArray(p) ? { x: p[0], z: p[1] } : p));
    const rings = config.OUTSKIRTS.map(toPts);
    const holes = config.OUTSKIRTS_HOLES.map((h) => ({ outer: h.outer, ring: toPts(h.ring) }));
    const inRing = (ring, x, z) => {
      let c = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[i], b = ring[j];
        if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) c = !c;
      }
      return c;
    };
    const onOutskirts = (x, z) => rings.some((r, k) => inRing(r, x, z) && !holes.some((h) => h.outer === k && inRing(h.ring, x, z)));
    for (const b of layout.bufferStops) {
      assert.ok(onOutskirts(b.x, b.z), `buffer stop at (${b.x.toFixed(1)}, ${b.z.toFixed(1)}) stands on outskirts land`);
    }
    const wet = (layoutX) => {
      const bad = [];
      for (const p of layoutX.pieces) {
        const x = (p.ax + p.bx) / 2, z = (p.az + p.bz) / 2;
        if (outside(x, z) && !onOutskirts(x, z)) bad.push(`piece ${x.toFixed(0)}, ${z.toFixed(0)}`);
      }
      for (const q of layoutX.poles) if (outside(q.x, q.z) && !onOutskirts(q.x, q.z)) bad.push(`pole ${q.x.toFixed(0)}, ${q.z.toFixed(0)}`);
      for (const q of layoutX.spans) for (const [x, z] of [[q.ax, q.az], [q.bx, q.bz]]) if (outside(x, z) && !onOutskirts(x, z)) bad.push(`span ${x.toFixed(0)}, ${z.toFixed(0)}`);
      for (const q of layoutX.arms) if (outside(q.ax, q.az) && !onOutskirts(q.ax, q.az)) bad.push(`arm ${q.ax.toFixed(0)}, ${q.az.toFixed(0)}`);
      return bad;
    };
    assert.deepEqual(bare.map(({ tr, got }) => `rail ${tr.railIndex}: ${got.toFixed(0)} of ${tr.len.toFixed(0)} m`), [],
      'every routed tram track has rail pieces along its whole length (the Warta span on its deck)');
    // Rail pieces over the Warta are laid on an explicit deck span (the only pieces off outskirts land)
    assert.ok(layout.decks.length >= 10 && layout.decks.length < 60, `${layout.decks.length} deck pieces`);
    assert.ok(layout.decks.every((d) => outside(d.ax, d.az) && !onOutskirts((d.ax + d.bx) / 2, (d.az + d.bz) / 2)), 'deck pieces are over outside-box water');
    assert.ok(layout.decks.some((d) => d.ax > 100 && d.ax < 160 && d.az > 2960 && d.az < 2985), 'the Most Przemysła I span is bridged');
    const onDeck = (p) => layout.decks.some((d) => d.ax === p.ax && d.az === p.az);
    assert.deepEqual(wet({ ...layout, pieces: layout.pieces.filter((p) => !onDeck(p)) }), [], 'no rail piece, pole, span or arm outside the box stands off outskirts land except the deck span');
  }

  // Stop furniture colliders follow the turned shelter (an OBB), not its world AABB: the old AABB flattened the
  // shelter's local depth to hx + hz, reaching up to 2.28 m past the glass on the diagonal stops. Compare against the
  // rendered shelter: the end panel / advert at len / 2, glass back at local z = -0.62, roof front at +0.8.
  {
    const GLASS_BACK = -0.62;
    const ROOF_FRONT = 0.8;
    const cases = stops.map((s) => ({ ...s, tag: `${s.name} (${s.kind} ${s.shelter?.len ?? '-'})` }));
    // No curb shelter currently gets the 3.2 m setting, so cover all four kind/length pairs synthetically too.
    for (const kind of ['island', 'curb']) {
      for (const len of [3.2, 4.4]) {
        cases.push({
          tag: `synthetic ${kind} ${len}`,
          kind,
          shelter: { x: 10, y: kind === 'island' ? 0.25 : 0.22, z: 20, yaw: 0.72, len },
          sign: { x: 12, y: 0.25, z: 22, yaw: 1.1 },
          machine: { x: 11, y: 0.25, z: 21, yaw: 0.72 }
        });
      }
    }
    const one = (st, key) => stopFurnitureColliders([{ ...st, shelter: null, sign: null, machine: null, [key]: st[key] }])[0];
    for (const st of cases) {
      for (const c of stopFurnitureColliders([st])) {
        const ex = Math.abs(c.obb.cs) * c.obb.hx + Math.abs(c.obb.sn) * c.obb.hz;
        const ez = Math.abs(c.obb.sn) * c.obb.hx + Math.abs(c.obb.cs) * c.obb.hz;
        assert.ok(Math.abs(c.minX - (c.obb.cx - ex)) < 1e-9 && Math.abs(c.maxX - (c.obb.cx + ex)) < 1e-9 &&
          Math.abs(c.minZ - (c.obb.cz - ez)) < 1e-9 && Math.abs(c.maxZ - (c.obb.cz + ez)) < 1e-9,
        `${st.tag}: the collider's AABB is its OBB's world bounds`);
      }
      if (st.shelter) {
        const parts = stopFurnitureColliders([{ ...st, sign: null, machine: null }]);
        assert.equal(parts.length, 4, `${st.tag}: 4 OBBs (back, left, right, bench)`);
        const { x, y, z, yaw, len } = st.shelter;
        const s = len / 4.4;
        const cs = Math.cos(yaw), sn = Math.sin(yaw);
        const W = (lx, lz) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs];
        const expected = [
          { lx: 0, lz: -0.62, hx: 2.185 * s, hz: 0.035, maxY: y + 2.6 },
          { lx: -2.15 * s, lz: 0, hx: 0.035 * s, hz: 0.655, maxY: y + 2.6 },
          { lx: 2.15 * s, lz: 0, hx: 0.05 * s, hz: 0.655, maxY: y + 2.6 },
          { lx: 0, lz: -0.38, hx: 1.2 * s, hz: 0.2, maxY: y + 0.5 }
        ];
        parts.forEach((c, idx) => {
          const e = expected[idx];
          const [ex, ez] = W(e.lx, e.lz);
          assert.ok(Math.abs(c.obb.cx - ex) < 1e-9 && Math.abs(c.obb.cz - ez) < 1e-9, `${st.tag} part ${idx}: centre`);
          assert.ok(Math.abs(c.obb.cs - cs) < 1e-9 && Math.abs(c.obb.sn - sn) < 1e-9, `${st.tag} part ${idx}: yaw`);
          assert.ok(Math.abs(c.obb.hx - e.hx) < 1e-9 && Math.abs(c.obb.hz - e.hz) < 1e-9, `${st.tag} part ${idx}: half extents`);
          assert.ok(Math.abs(c.maxY - e.maxY) < 1e-9, `${st.tag} part ${idx}: maxY`);
        });
      }
      if (st.sign) {
        const c = one(st, 'sign');
        // The plate is 0.82 m wide at 2.65 m, above the players' 1.9 m top; the ground collider is the 0.08 m pole box.
        assert.ok(Math.abs(c.obb.hx - 0.08) < 1e-9 && Math.abs(c.obb.hz - 0.08) < 1e-9, `${st.tag}: sign pole`);
      }
      if (st.machine) {
        const c = one(st, 'machine');
        // Cabinet 0.55 x 0.4 m with a 0.62 x 0.48 m top cap: 0.31 x 0.24 m half extents.
        assert.ok(Math.abs(c.obb.hx - 0.31) < 1e-9 && Math.abs(c.obb.hz - 0.24) < 1e-9, `${st.tag}: ticket machine`);
      }
    }
  }

  // Mainline railway: pieces only on land, cut clear of every roadway and tram track with an end wall at each cut,
  // masts clear of roads, tram and rail tracks, portals reaching over neither, wires supported
  assert.ok(rail.tracks.length > 300 && rail.tracks.every((t) => GEO.rail[t.railIndex].kind === 'rail'));
  assert.ok(rail.pieces.length > 6000, `${rail.pieces.length} rail pieces`);
  const { dropped } = rail;
  assert.ok(dropped.water > 0 && dropped.road > 0 && dropped.tram > 0, JSON.stringify(dropped));
  const mid = (p) => [(p.ax + p.bx) / 2, (p.az + p.bz) / 2];
  let tooClose = 0;
  for (const p of rail.pieces) {
    assert.ok(Math.hypot(p.bx - p.ax, p.bz - p.az) <= 8.01, 'pieces are at most 8 m');
    assert.ok(config.isLand(...mid(p)), 'no piece over open water');
    for (let t = 0; t <= 1; t += 0.125) {
      const x = p.ax + (p.bx - p.ax) * t;
      const z = p.az + (p.bz - p.az) * t;
      if (rail.roadDist(x, z) < 3.5 || rail.tramDist(x, z) < 5) tooClose++;
    }
  }
  assert.equal(tooClose, 0, 'no bed within 3.5 m of a roadway (2.5 m half bed + 1 m) or 5 m of a tram track');
  const station = rail.pieces.filter((p) => {
    const [x, z] = mid(p);
    return x > -1700 && x < -900 && z > 300 && z < 1100;
  });
  assert.ok(station.length > 1000, `${station.length} pieces in the Poznań Główny yard`);
  // every cut against a road, tram line or water ends in a wall: count the kept pieces next to a gap on their track
  const byRail = new Map();
  for (const p of rail.pieces) {
    if (!byRail.has(p.railIndex)) byRail.set(p.railIndex, []);
    byRail.get(p.railIndex).push(p);
  }
  const wallAt = (x, z) => rail.ends.some((e) => Math.hypot(e.x - x, e.z - z) < 0.05);
  const corridor0 = rail.corridor;
  const viaductFrom = (railIndex, x, z) => (rail.viaducts || []).some((v) => v.railIndex === railIndex &&
    (Math.hypot(v.ax - x, v.az - z) < 0.1 || Math.hypot(v.bx - x, v.bz - z) < 0.1));
  let cuts = 0;
  let viaductGaps = 0;
  for (const tr of rail.tracks) {
    const list = byRail.get(tr.railIndex) || [];
    for (let k = 0; k + 1 < list.length; k++) {
      const a = list[k];
      const b = list[k + 1];
      if (Math.hypot(b.ax - a.bx, b.az - a.bz) < 0.05) continue;
      if (viaductFrom(tr.railIndex, a.bx, a.bz)) {
        viaductGaps++;
        assert.ok(wallAt(a.bx, a.bz) && wallAt(b.ax, b.az), `abutment walls at viaduct span at ${a.bx}, ${a.bz}`);
        continue;
      }
      // a gap between two kept pieces: both sides inside the detail box, so both get a wall
      cuts++;
      assert.ok(wallAt(a.bx, a.bz) && wallAt(b.ax, b.az), `end walls on both sides of the cut at ${a.bx}, ${a.bz}`);
    }
  }
  assert.ok(cuts + viaductGaps > 20 && rail.ends.length >= 2 * (cuts + viaductGaps), `${cuts} cuts, ${viaductGaps} viaduct gaps, ${rail.ends.length} end walls`);

  // Roadway rail crossings: all crossings over network roadways are elevated viaducts, zero flush ground rails
  assert.ok(rail.viaducts.length >= 80, `${rail.viaducts.length} elevated viaduct spans (expected >= 80)`);
  assert.equal(rail.level.length, 0, 'zero flush rails at ground level on roadways');
  const lx = GEO.levelCrossings;
  let onRoad = 0;
  for (let k = 0; k < lx.length; k += 2) {
    if (rail.roadDist(lx[k], lx[k + 1]) >= 0) continue;
    onRoad++;
    // The roadway over former crossings stays completely open
    assert.ok(!corridor0.has(lx[k], lx[k + 1]), `the road over former level crossing at ${lx[k]}, ${lx[k + 1]} stays open`);
  }
  assert.ok(onRoad >= 25, `${onRoad} crossing sites on a roadway`);

  // Hetmańska under the Górczyn line (a rail bridge; the street is mapped as an underpass): every mainline track over it
  // is cut with an end wall on both sides, and no bed, wall, fence or keep-out lies on its carriageways
  const HX = -1855;
  const HZ = 2482;
  const hetmanska = network.edges.filter((e) => {
    const mx = e.x0 + (e.dx * e.span) / 2;
    const mz = e.z0 + (e.dz * e.span) / 2;
    return Math.hypot(mx - HX, mz - HZ) < 50 && e.lanes.length >= 3;
  });
  assert.ok(hetmanska.length >= 2, `${hetmanska.length} Hetmańska edges under the railway`);
  const segDist = (x, z, p) => {
    const ex = p.bx - p.ax;
    const ez = p.bz - p.az;
    const t = Math.max(0, Math.min(1, ((x - p.ax) * ex + (z - p.az) * ez) / (ex * ex + ez * ez || 1)));
    return Math.hypot(p.ax + ex * t - x, p.az + ez * t - z);
  };
  const hetPieces = rail.pieces.filter((p) => Math.hypot(p.ax - HX, p.az - HZ) < 90);
  let hetSamples = 0;
  for (const e of hetmanska) {
    for (let d = 0; d <= e.span; d += 1) {
      for (const o of e.lanes) {
        const x = e.x0 + e.dx * d + e.rx * o;
        const z = e.z0 + e.dz * d + e.rz * o;
        hetSamples++;
        assert.ok(!corridor0.has(x, z), `Hetmańska lane at ${x.toFixed(1)}, ${z.toFixed(1)} is open`);
        assert.ok(hetPieces.every((p) => segDist(x, z, p) > 2.5 + 1.75), `no bed on Hetmańska at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      }
    }
  }
  assert.ok(hetSamples > 300, `${hetSamples} Hetmańska lane samples`);
  const hetEnds = rail.ends.filter((e) => Math.hypot(e.x - HX, e.z - HZ) < 40);
  assert.ok(hetEnds.length >= 6, `${hetEnds.length} end walls by Hetmańska`);
  for (const e of hetEnds) assert.ok(rail.roadDist(e.x, e.z) >= 3.5, 'the abutments stand off the carriageway');
  assert.ok(rail.masts.length > 500 && rail.arms.length > 400 && rail.portals.length > 20, `${rail.masts.length} masts`);
  for (const q of rail.masts) {
    assert.ok(rail.roadDist(q.x, q.z) >= 2 && rail.tramDist(q.x, q.z) >= 3, `mast at ${q.x}, ${q.z} clear of roads and trams`);
    assert.ok(rail.laneDist(q.x, q.z) >= 2, 'masts keep 2 m from every lane centreline');
  }
  for (const p of rail.portals) {
    const L = Math.hypot(p.bx - p.ax, p.bz - p.az);
    for (let d = 0; d <= L; d += 1) {
      const t = d / L;
      const x = p.ax + (p.bx - p.ax) * t;
      const z = p.az + (p.bz - p.az) * t;
      assert.ok(rail.roadDist(x, z) >= 0.5 && rail.tramDist(x, z) >= 1, 'portals reach over no road or tram track');
    }
  }
  // Corridor boundary: runs along the outer edges, the station yard fenced, clear of roads, tram tracks and every bed
  assert.ok(rail.runs.length > 50, `${rail.runs.length} boundary runs`);
  let fenceLen = 0;
  let yardFence = 0;
  let solidLen = 0;
  const fenceBad = { road: 0, tram: 0, bed: 0 };
  for (const r of rail.runs) {
    assert.equal(r.solid.length, r.pts.length - 1);
    for (let k = 0; k + 1 < r.pts.length; k++) {
      const a = r.pts[k];
      const b = r.pts[k + 1];
      const L = Math.hypot(b.x - a.x, b.z - a.z);
      fenceLen += L;
      if (r.solid[k]) solidLen += L;
      if (a.x > -1700 && a.x < -900 && a.z > 300 && a.z < 1100) yardFence += L;
      for (let d = 0; d <= L; d += 0.5) {
        const x = a.x + ((b.x - a.x) * d) / (L || 1);
        const z = a.z + ((b.z - a.z) * d) / (L || 1);
        if (rail.roadDist(x, z) < 0.75) fenceBad.road++;
        if (rail.tramDist(x, z) < 2.75) fenceBad.tram++;
        if (rail.railDist(x, z) < 2.5) fenceBad.bed++;
      }
    }
  }
  assert.deepEqual({ ...fenceBad }, { road: 0, tram: 0, bed: 0 }, 'the boundary keeps off roads, tram tracks and beds');
  assert.ok(fenceLen > 15000 && yardFence > 2000, `${fenceLen.toFixed(0)} m of boundary, ${yardFence.toFixed(0)} m at the yard`);
  assert.ok(solidLen > 0 && solidLen < fenceLen, `${solidLen.toFixed(0)} m of solid wall`);
  assert.ok(rail.masts.every((q) => rail.runs.every((r) => r.pts.every((p) => {
    const dx = p.x - q.x;
    const dz = p.z - q.z;
    // Keep Math.hypot's NaN and infinity behavior when either difference is NaN.
    if (Number.isNaN(dx) || Number.isNaN(dz)) return Math.hypot(dx, dz) > 0.3;
    return Math.abs(dx) > 0.3 || Math.abs(dz) > 0.3 || Math.hypot(dx, dz) > 0.3;
  }))), 'no mast stands on a boundary vertex');

  // Player keep-out: the whole bed of every kept piece, none of the roadway at the cuts, nothing just outside the fence
  const { corridor } = rail;
  assert.equal(rail.pieces.filter((p) => !corridor.has(...mid(p))).length, 0, 'every kept piece lies in the keep-out');
  assert.ok(rail.pieces.every((p) => {
    const len = Math.hypot(p.bx - p.ax, p.bz - p.az);
    const nx = -(p.bz - p.az) / len;
    const nz = (p.bx - p.ax) / len;
    const [x, z] = mid(p);
    return corridor.has(x + nx * 2.5, z + nz * 2.5) && corridor.has(x - nx * 2.5, z - nz * 2.5);
  }), 'the keep-out covers the bed to its foot');
  let roadSamples = 0;
  let roadBlocked = 0;
  for (const e of rail.ends) {
    for (let d = 0.5; d <= 20; d += 0.5) {
      const x = e.x + e.dx * d;
      const z = e.z + e.dz * d;
      if (rail.roadDist(x, z) >= 0) continue;
      roadSamples++;
      if (corridor.has(x, z)) roadBlocked++;
    }
  }
  assert.ok(roadSamples > 500 && roadBlocked === 0, `${roadBlocked} of ${roadSamples} roadway points at the cuts blocked`);
  // ...and nowhere else: no lane of any street (painted or driven) runs into the keep-out, nor a bed or wall over it
  let laneSamples = 0;
  const laneBlocked = [];
  for (const e of network.paintEdges || network.edges) {
    for (let d = 0; d <= e.span; d += 2) {
      for (const o of e.lanes) {
        const x = e.x0 + e.dx * d + e.rx * o;
        const z = e.z0 + e.dz * d + e.rz * o;
        if (!config.isLand(x, z) || rail.roadDist(x, z) === Infinity) continue;
        laneSamples++;
        if (corridor.has(x, z)) laneBlocked.push(`${x.toFixed(0)}, ${z.toFixed(0)}`);
      }
    }
  }
  assert.ok(laneSamples > 100000, `${laneSamples} lane samples`);
  assert.deepEqual(laneBlocked, [], 'no lane runs into the railway keep-out');
  for (const e of rail.ends) {
    assert.ok(rail.roadDist(e.x, e.z) >= 3.5 && rail.laneDist(e.x, e.z) >= 1.75 + 1, `end wall at ${e.x}, ${e.z} off the road`);
  }
  let outside = 0;
  let outsideBlocked = 0;
  for (const r of rail.runs) {
    for (let k = 0; k + 1 < r.pts.length; k++) {
      const a = r.pts[k];
      const b = r.pts[k + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const nx = -(b.z - a.z) / len;
      const nz = (b.x - a.x) / len;
      const x = (a.x + b.x) / 2;
      const z = (a.z + b.z) / 2;
      const sg = rail.railDist(x + nx, z + nz, 8) > rail.railDist(x - nx, z - nz, 8) ? 1 : -1;
      outside++;
      if (corridor.has(x + nx * sg * 0.8, z + nz * sg * 0.8)) outsideBlocked++;
    }
  }
  assert.ok(outsideBlocked <= outside * 0.01, `${outsideBlocked} of ${outside} points 0.8 m outside the fence blocked`);
  assert.ok(rail.runs.some((r) => r.stub), 'gaps between run ends are closed by stubs');

  const carried = [...rail.arms.map((a) => [a.bx, a.bz]), ...rail.droppers.map((d) => [d.x, d.z])];
  const near = (x, z, r) => carried.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < r);
  const loose = rail.pieces.filter((p) => !near(...mid(p), 45));
  // 209 of 12,867 (1.6 %) after the 50 railway building islands; the 1 % gate predates them.
  assert.ok(loose.length < rail.pieces.length * 0.02, `${loose.length} of ${rail.pieces.length} pieces with no support within 45 m`);
  const openEnds = rail.ends.filter((e) => !near(e.x, e.z, 10));
  assert.ok(openEnds.length <= rail.ends.length * 0.05, `${openEnds.length} of ${rail.ends.length} cut ends with no mast within 10 m`);

  logs.length = 0;
  const withTrams = buildRoadNetwork([], [...footprints, ...layout.footprints, ...rail.footprints]);
  assert.ok(withTrams.edges.length >= network.edges.length - 20, `${network.edges.length} -> ${withTrams.edges.length} edges`);
  assert.ok(km(withTrams) > 0.995 * km(network), `${km(network).toFixed(1)} -> ${km(withTrams).toFixed(1)} km`);
});

