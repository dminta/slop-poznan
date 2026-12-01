// Coplanar-layer fixes from docs/observations/visual-flicker-2026-12-01.md. The scene's depth buffer (reversed float32)
// separates surfaces that are 0.2 mm apart at 300 m, but two upward faces at exactly the same height still fight, so
// each fix keeps its layers apart by a margin far above that.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const { loadModule } = require('./helpers/module.cjs');
const { THREE } = require('./helpers/three-stub.cjs');

function inert() {
  const values = {};
  return new Proxy(function () {}, {
    get(_target, key) {
      if (key === Symbol.iterator) return function* () {};
      if (key === Symbol.toPrimitive) return () => 0;
      if (key === 'then') return undefined;
      if (key === 'length') return 0;
      return key in values ? values[key] : (values[key] = inert());
    },
    set(_target, key, value) { values[key] = value; return true; },
    apply: () => inert(),
    construct: () => inert()
  });
}

// city-grid.js SW_TOP: the raised sidewalk top that the overpass balustrade stands beside and over.
const SIDEWALK_TOP = 0.22;

test('overpass balustrade arch sills stay clear of the 0.22 m sidewalk top', () => {
  const config = require('../js/city-config.js');
  const { GEO } = require('../js/geodata.js');
  const extrusions = [];
  class RecordingExtrude extends THREE.ExtrudeGeometry {
    constructor(shape, opts) { super(shape, opts); extrusions.push({ shape, opts }); }
  }
  const mod = loadModule(readFileSync(join(__dirname, '../js/bridges.js'), 'utf8'), {
    imports: {
      'three/webgpu': { ...THREE, ExtrudeGeometry: RecordingExtrude },
      'three/tsl': inert(),
      './tsl-materials.js': inert(),
      './city-config.js': config,
      './geodata.js': { GEO },
      'three/addons/utils/BufferGeometryUtils.js': { mergeGeometries: () => null }
    },
    globals: { console: { info() {}, log() {}, warn() {} }, performance, Float32Array, Math, Object, Array, Map, Set },
    filename: 'bridges.js'
  });
  mod.buildBridges(new THREE.Group());
  const panels = extrusions.filter((e) => e.shape.holes.length === 1 && e.opts.depth === 0.25);
  assert.equal(panels.length, 1, 'one shared balustrade panel geometry');
  const sill = Math.min(...panels[0].shape.holes[0].points.map((p) => p.y));
  // Before: the opening's floor was at 0.22 m, the same height as the grid sidewalk that runs under the balustrade
  // (Krzywoustego, Dworcowy, Dolna Wilda, Panny Marii: ~1,500 coplanar triangle pairs), so the deck and sidewalk
  // materials flickered in every arch.
  assert.ok(sill >= SIDEWALK_TOP + 0.03, `arch sill ${sill} m is at least 3 cm above the sidewalk top`);
});

test('sidewalk and partial-park lawns sit 1 cm above the 0.26 m park walks they can overlap', async () => {
  const config = await import('../js/city-config.js');
  const { GEO } = await import('../js/geodata.js');
  const records = [];
  // Record every polygon city-grid extrudes, with the material factory that produced its material
  const source = readFileSync(join(__dirname, '../js/city-grid.js'), 'utf8').replace(
    'function createExtrudedPolygonMesh(pts, bottomY, height, material, receiveShadow = true, castShadow = false, ' +
      'holes = []) {',
    'function createExtrudedPolygonMesh(pts, bottomY, height, material, receiveShadow = true, castShadow = false, ' +
      'holes = []) {\n  recordExtrusion(material, bottomY, height);'
  );
  const tagged = new Proxy({}, { get: (_t, name) => () => ({ tag: String(name) }) });
  loadModule(source, {
    imports: {
      'three/webgpu': inert(), 'three/addons/utils/BufferGeometryUtils.js': inert(),
      './city-config.js': config, './geodata.js': { GEO }, './tsl-materials.js': tagged
    },
    globals: {
      console: { info() {}, warn() {}, log() {} },
      recordExtrusion: (material, bottom, height) =>
        records.push({ tag: material && material.tag, bottom, top: bottom + height })
    },
    filename: 'city-grid.js'
  }).buildCityGrid(inert());
  const PARK_Y = 0.26;
  const lawns = records.filter((r) => r.tag === 'createParkLawnMaterial' && Math.abs(r.bottom - 0.2) < 1e-9);
  assert.ok(lawns.length > 1000, `the sidewalk lawn pieces are recorded (${lawns.length})`);
  // Before: all of them topped out at exactly 0.26 m, coplanar with the park paving (32 triangles overlapped at the
  // Zamek park, (418, 92)), and the 0.2 mm that the depth buffer can separate was not there.
  for (const r of lawns) assert.ok(r.top >= PARK_Y + 0.009 && r.top < 0.3, `lawn top ${r.top} m`);
});

function buildAirportGroup(GEO) {
  class Geometry extends THREE.BufferGeometry {
    setIndex(index) { this.index = index; return this; }
    computeBoundingSphere() {}
  }
  const mod = loadModule(readFileSync(join(__dirname, '../js/airport.js'), 'utf8'), {
    imports: {
      'three/webgpu': {
        ...THREE,
        BufferGeometry: Geometry,
        OctahedronGeometry: class extends THREE.BoxGeometry {},
        SphereGeometry: THREE.SphereGeometry,
        Quaternion: class extends THREE.Quaternion { identity() { return this; } }
      },
      './geodata.js': { GEO },
      './tsl-materials.js': inert()
    },
    globals: { console: { info() {}, log() {}, warn() {} }, Math, Object, Array, Map, Set, Float32Array },
    filename: 'airport.js'
  });
  return mod.buildAirport(new THREE.Group()).group;
}

function levels(group, name) {
  const mesh = group.children.find((c) => c.name === name);
  assert.ok(mesh, `${name} is built`);
  const ys = new Set();
  for (const v of mesh.geometry.vertices) ys.add(+v.y.toFixed(5));
  return [...ys];
}

test('airport yellow paint lies above the white paint it crosses', async () => {
  const { GEO } = await import('../js/geodata.js');
  const group = buildAirportGroup(GEO);
  const white = levels(group, 'AirportMarkingsWhite');
  const yellow = levels(group, 'AirportMarkingsYellow');
  // Before: both at 0.055 m. The depth buffer separates 0.2 mm; require 3 mm.
  for (const w of white) for (const y of yellow) assert.ok(Math.abs(w - y) >= 0.003, `white ${w} / yellow ${y}`);
});

test('airport taxiway tarmac lies below the runway concrete it overlaps', async () => {
  const { GEO } = await import('../js/geodata.js');
  const group = buildAirportGroup(GEO);
  const concrete = levels(group, 'AirportRunway');
  const tarmac = levels(group, 'AirportTarmac');
  const white = levels(group, 'AirportMarkingsWhite');
  // Before: both at 0.035 m, so the ~10,500 m² where the taxiway rings overlap the runway ring (e.g. (-8710, -1801))
  // z-fought. The tarmac must be at least 3 mm lower, still above the y = 0 land deck and under the paint.
  for (const c of concrete) {
    for (const t of tarmac) assert.ok(c - t >= 0.003, `concrete ${c} / tarmac ${t}`);
  }
  for (const t of tarmac) {
    assert.ok(t > 0.01, `tarmac ${t} stays above the land deck`);
    for (const w of white) assert.ok(w - t >= 0.003, `white ${w} / tarmac ${t}`);
  }
});
