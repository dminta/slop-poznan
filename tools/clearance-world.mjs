// Shared furnished scene for the canopy and shelter clearance audits.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { loadModule } = require('../tests/helpers/module.cjs');
const source = (name) => readFileSync(join(root, 'js', name + '.js'), 'utf8');
const satellites = await import('../js/satellite-sites.js');

function inert() {
  const values = {};
  return new Proxy(function () {}, {
    get(_target, key) {
      if (key === Symbol.iterator) return function* () {};
      if (key === Symbol.toPrimitive) return () => 0;
      if (key === 'then') return undefined;
      return key in values ? values[key] : (values[key] = inert());
    },
    set(_target, key, value) { values[key] = value; return true; },
    apply: () => inert(),
    construct: () => inert()
  });
}

const globals = {
  console: { info() {}, log() {}, warn() {} },
  Math, Object, Array, Set, Map, Number, Infinity, JSON, Symbol,
  Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array, Float64Array,
  Promise, String, Error, document: inert(), performance: globalThis.performance
};

const config = await import('../js/city-config.js');
const { GEO } = await import('../js/geodata.js');
const tslStub = inert();

const { THREE: mockTHREE } = require('../tests/helpers/three-stub.cjs');
const { Group } = mockTHREE;

const threeStub = mockTHREE;
const inertThree = inert();
const materialsStub = new Proxy({
  createPreWarBuildingMaterial: () => ({}),
  createCurtainWallMaterial: () => ({}),
  createFacadeBoxes: () => new Group()
}, {
  get(target, prop) {
    if (prop in target) return target[prop];
    return () => ({});
  }
});

const road = loadModule(source('road-network'), {
  imports: { './city-config.js': config, './geodata.js': { GEO } },
  globals, filename: 'road-network.js'
});
const pedRoutesMod = loadModule(source('pedestrian-routes'), {
  imports: { './city-config.js': config, './road-network.js': road },
  globals, filename: 'pedestrian-routes.js'
});
const kit = loadModule(source('landmark-kit'), {
  imports: { 'three/webgpu': threeStub, 'three/addons/utils/BufferGeometryUtils.js': inert(),
    './city-config.js': config, './tsl-materials.js': materialsStub },
  globals, filename: 'landmark-kit.js'
});
const lmModules = {};
for (const name of ['landmarks-rynek', 'landmarks-heritage', 'landmarks-centrum', 'landmarks-dworzec',
  'landmarks-towers', 'landmarks-historic', 'landmarks-stadium', 'landmarks-piotrowo']) {
  lmModules['./' + name + '.js'] = loadModule(source(name), {
    imports: { 'three/webgpu': threeStub, 'three/tsl': tslStub, 'three/addons/utils/BufferGeometryUtils.js': inert(),
      './city-config.js': config, './geodata.js': { GEO }, './landmark-kit.js': kit,
      './tsl-materials.js': materialsStub,
      './city-clock.js': inert(), './baltyk-disco.js': inert() },
    globals, filename: name + '.js'
  });
}
const landmarksMod = loadModule(source('landmarks'), {
  imports: { 'three/webgpu': threeStub, './city-config.js': config, './landmark-kit.js': kit,
    './city-grid.js': inert(), ...lmModules },
  globals, filename: 'landmarks.js'
});
const buildingsMod = loadModule(source('buildings'), {
  imports: { 'three/webgpu': threeStub, 'three/tsl': tslStub, 'three/addons/utils/BufferGeometryUtils.js': inert(),
    './city-config.js': config, './geodata.js': { GEO }, './tsl-materials.js': materialsStub,
    './roofs.js': inert(), './balconies.js': inert(), './city-grid.js': inert() },
  globals, filename: 'buildings.js'
});
const gridSnapshot = '\nexport function snapshot() { return { ' +
  'pavedPlazaRects, parkTreeSites, parkLampSites, sidewalkBlocks }; }';
const gridMod = loadModule(source('city-grid') + gridSnapshot, {
  imports: { 'three/webgpu': inertThree, 'three/addons/utils/BufferGeometryUtils.js': inert(),
    './city-config.js': config, './geodata.js': { GEO }, './tsl-materials.js': tslStub },
  globals, filename: 'city-grid.js'
});
const canopiesMod = loadModule(source('canopies'), {
  imports: { 'three/webgpu': inertThree, 'three/tsl': tslStub, 'three/addons/utils/BufferGeometryUtils.js': inert(),
    './geodata.js': { GEO }, './tsl-materials.js': tslStub },
  globals, filename: 'canopies.js'
});
const bridgesMod = loadModule(source('bridges'), {
  imports: { 'three/webgpu': inertThree, 'three/tsl': tslStub, 'three/addons/utils/BufferGeometryUtils.js': inert(),
    './city-config.js': config, './geodata.js': { GEO }, './tsl-materials.js': tslStub },
  globals, filename: 'bridges.js'
});
const tramMod = loadModule(source('tram-infra') + '\nexport { SPAN_Y };', {
  imports: { 'three/webgpu': inertThree, 'three/tsl': tslStub, 'three/addons/utils/BufferGeometryUtils.js': inert(),
    './geodata.js': { GEO }, './city-config.js': config, './tsl-materials.js': tslStub },
  globals, filename: 'tram-infra.js'
});
const { SPAN_Y } = tramMod;

const landmarks = landmarksMod.buildLandmarks(new Group());
const cityBlocks = buildingsMod.buildCityBlocks(new Group());
const buildingColliders = [...landmarks.colliders, ...cityBlocks.colliders];
const grid = gridMod.buildCityGrid(new Group(), { buildingFootprints: cityBlocks.footprintsByBlock,
  buildingColliders });
const liveGrid = { ...gridMod, ...gridMod.snapshot() };
const canopies = canopiesMod.buildCanopies(new Group());
const bridges = bridgesMod.buildBridges(new Group(), { sidewalks: grid.sidewalks });
const allColliders = [...landmarks.colliders, ...cityBlocks.colliders, ...canopies.colliders,
  ...bridges.colliders, ...(grid.colliders || [])];

let capturedLamps = [];
globals.captureLamps = (items, footprints) => {
  capturedLamps = items.filter((p) => footprints[p.fpIdx]).map((p) => ({
    x: p.pole.x, z: p.pole.z, type: p.type, scale: p.scale || 1
  }));
};
const detailsSource = source('street-details').replace('    const compact = (arr) => {',
  '    captureLamps(placedLamps, footprints);\n    const compact = (arr) => {');
const detailsMod = loadModule(detailsSource, {
  imports: {
    'three/webgpu': inertThree, 'three/tsl': tslStub, 'three/addons/utils/BufferGeometryUtils.js': inert(),
    './city-config.js': config, './road-network.js': road, './tsl-materials.js': tslStub,
    './satellite-sites.js': satellites,
    './trees.js': { createTreeField: (_s, trees) => { capturedTrees = trees; return { group: inert() }; } },
    './city-grid.js': liveGrid
  },
  globals, filename: 'street-details.js'
});
let capturedTrees = [];
const details = detailsMod.buildStreetDetails(new Group(), {
  buildingColliders: allColliders,
  grid,
  layoutTramInfrastructure: tramMod.layoutTramInfrastructure
});
const network = road.buildRoadNetwork(grid.sidewalks, [
  ...grid.footprints,
  ...details.footprints,
  ...allColliders.filter((c) => !c.obb && (c.minY ?? 0) < 3.5)
]);
const pedRoutes = pedRoutesMod.createPedestrianRoutes(network, config.blockAt, gridMod.railClearance,
  buildingColliders, config.PEDESTRIAN_WAYS);
const tramLayout = details.tramLayout || tramMod.layoutTramInfrastructure(network, grid);
const railLayout = tramMod.layoutRailInfrastructure(network);
details.addRuntimeSignalHeads(network, pedRoutes, [...tramLayout.poles, ...railLayout.masts]);

export { GEO, SPAN_Y, tramMod, liveGrid, grid, details, capturedTrees, capturedLamps, tramLayout, railLayout };
