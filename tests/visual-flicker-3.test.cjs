// Coplanar-layer and shimmer fixes from docs/observations/visual-flicker-3-2026-12-01.md.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const { loadModule } = require('./helpers/module.cjs');
const { THREE } = require('./helpers/three-stub.cjs');
const baltykDiscoStub = require('./helpers/baltyk-disco-stub.cjs');

const cityConfig = require('../js/city-config.js');
const { GEO } = require('../js/geodata.js');
const { LANDMARK_SITES } = cityConfig;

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

function source(name) {
  return readFileSync(join(__dirname, '../js', `${name}.js`), 'utf8');
}

const globals = {
  document: inert(),
  console: { info() {}, warn() {}, log() {} },
  performance,
  Math,
  Map,
  Set,
  WeakMap,
  Object,
  Array,
  Number,
  JSON,
  Infinity,
  NaN,
  Symbol,
  Float32Array,
  Uint8Array,
  Uint16Array,
  Uint32Array,
  Int32Array,
  Int8Array,
  Int16Array,
  Float64Array,
  Uint8ClampedArray,
  Promise,
  String,
  Error,
  Boolean,
  Date,
  RegExp,
  TypeError,
  isFinite,
  parseFloat,
  parseInt,
  Reflect,
  Proxy
};

function createLandmarkContext() {
  const nodeStub = inert();
  const tslStub = {
    cityUniforms: { uInteriorGlow: { value: 0.24 } },
    createPreWarBuildingMaterial: (o) => ({ ...o }),
    createCurtainWallMaterial: (o) => ({ ...o }),
    createFacadeBoxes: () => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), {}),
    createLitWindowMaterial: ({ greenhouse, ...opts } = {}) => Object.assign(
      new THREE.MeshStandardNodeMaterial({ color: 0x1c2a36, ...opts }),
      { isLitWindow: true, userData: { isLitWindow: true } }
    ),
    createWaterMaterial: () => new THREE.MeshStandardNodeMaterial({ color: 0x24321f }),
    createPoolWaterMaterial: () => Object.assign(
      new THREE.MeshStandardNodeMaterial({ color: 0x7fd6d8 }),
      { name: 'PoolWater', isPoolWater: true }
    )
  };
  const kit = loadModule(source('landmark-kit'), {
    imports: { 'three/webgpu': THREE, './city-config.js': cityConfig, './tsl-materials.js': tslStub },
    globals: { Math, console },
    filename: 'landmark-kit.js'
  });
  return { kit, tslStub, nodeStub, M: kit.createLandmarkMaterials() };
}

function findBySite(group, siteName) {
  const site = LANDMARK_SITES[siteName];
  assert.ok(site, `Site '${siteName}' exists`);
  let best = null;
  let bestDist = 25;
  for (const child of group.children) {
    const box = new THREE.Box3().setFromObject(child);
    const cx = (box.min.x + box.max.x) / 2;
    const cz = (box.min.z + box.max.z) / 2;
    const d = Math.hypot(cx - site.x, cz - site.z);
    if (d < bestDist) {
      bestDist = d;
      best = child;
    }
  }
  assert.ok(best, `Found landmark matching site '${siteName}'`);
  return best;
}

test('park lamp light pools stand at least 1.5 cm above the 0.41 m planter bed top', () => {
  const poolYs = [];
  const three = inert();
  three.Matrix4 = THREE.Matrix4;
  three.InstancedMesh = class {
    constructor(_geom, material, count) {
      this.material = material;
      this.count = count;
      this.instanceMatrix = { needsUpdate: false };
      this.instanceColor = { needsUpdate: false };
    }
    setColorAt() {}
    computeBoundingSphere() {}
    setMatrixAt(i, m) {
      if (this.material && this.material.tag === 'parkLampPool') {
        poolYs[i] = m.elements[13];
      }
    }
  };
  const tslStub = new Proxy({}, {
    get: (_t, key) => (key === 'createParkLampPoolMaterial' ? () => ({ tag: 'parkLampPool' }) : inert())
  });
  const mod = loadModule(source('city-grid'), {
    imports: {
      'three/webgpu': three,
      'three/addons/utils/BufferGeometryUtils.js': inert(),
      './city-config.js': cityConfig,
      './geodata.js': { GEO },
      './tsl-materials.js': tslStub,
      './trees.js': { SPECIES_CROWN_R: cityConfig.SPECIES_CROWN_R }
    },
    globals,
    filename: 'city-grid.js'
  });
  mod.buildCityGrid(inert(), { buildingFootprints: new Map(), buildingColliders: [] });
  assert.ok(poolYs.length > 500, `expected > 500 park/plaza lamp pools (got ${poolYs.length})`);
  const minY = Math.min(...poolYs);
  assert.ok(minY >= 0.41 + 0.015, `lowest lamp pool y=${minY.toFixed(3)} m must clear BED_Y 0.41 m`);
});

test('BUS lane glyph strokes decompose into 13 disjoint rectangles without corner self-overlap', () => {
  let geometry = null;
  class BufferGeometry {
    constructor() { this.a = {}; geometry = this; }
    setAttribute(k, v) { this.a[k] = v.array; }
    setIndex() {}
  }
  class Attribute { constructor(array) { this.array = array; } }
  const three = {
    Color: THREE.Color,
    Object3D: THREE.Object3D,
    Matrix4: THREE.Matrix4,
    BufferGeometry,
    Float32BufferAttribute: Attribute,
    BufferAttribute: Attribute,
    Mesh: class {},
    InstancedMesh: class {
      constructor() { this.instanceMatrix = { needsUpdate: false }; }
      setMatrixAt() {}
      computeBoundingSphere() {}
    }
  };
  const { buildBusMarkings } = loadModule(source('road-paint') + '\nexport { buildBusMarkings };', {
    imports: {
      'three/webgpu': three,
      './road-network.js': { CROSSWALK: 4.3, STOP_SETBACK: 1.75, laneShiftAt: () => 0 },
      './tsl-materials.js': { createRoadPaintMaterial: () => ({}), createBusPaintMaterial: () => ({}) }
    },
    globals: { Math, Float32Array, Uint16Array, Uint32Array },
    filename: 'road-paint.js'
  });
  buildBusMarkings({ add() {} }, [{ x: 0, z: 0, angle: 0 }]);
  const pos = geometry.a.position;
  assert.equal(pos.length, 13 * 6 * 3, 'expected 13 disjoint quads (6 vertices each) for B (5) + U (3) + S (5)');
  const rects = [];
  for (let q = 0; q < 13; q++) {
    const base = q * 18;
    const xs = [pos[base], pos[base + 3], pos[base + 6], pos[base + 9], pos[base + 12], pos[base + 15]];
    const zs = [pos[base + 2], pos[base + 5], pos[base + 8], pos[base + 11], pos[base + 14], pos[base + 17]];
    rects.push({ minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) });
  }
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i], b = rects[j];
      const ox = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
      const oz = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
      assert.ok(ox <= 1e-5 || oz <= 1e-5, `glyph quads ${i} and ${j} overlap by ${ox.toFixed(4)}x${oz.toFixed(4)} m`);
    }
  }
});

test('landuse farmland, meadow/allotments, garages and construction sit on distinct ground heights', () => {
  const groundMeshes = [];
  class BufferGeometry {
    constructor() { this.attributes = {}; this.index = null; }
    setAttribute(k, v) { this.attributes[k] = v; }
    setIndex(idx) { this.index = idx; }
    dispose() {}
    translate(x, y, z) {
      const p = this.attributes.position;
      if (!p || !p.array) return this;
      for (let i = 0; i < p.array.length; i += 3) {
        p.array[i] += x;
        p.array[i + 1] += y;
        p.array[i + 2] += z;
      }
      return this;
    }
  }
  class Mesh {
    constructor(geom, mat) { this.geometry = geom; this.material = mat; this.name = ''; }
  }
  class Group {
    constructor() { this.children = []; this.name = ''; }
    add(obj) { this.children.push(obj); groundMeshes.push(obj); }
  }
  function mergeGeometries(list) {
    let total = 0;
    for (const g of list) total += g.attributes.position.array.length;
    const out = new Float32Array(total);
    let off = 0;
    for (const g of list) {
      const a = g.attributes.position.array;
      out.set(a, off);
      off += a.length;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', { array: out, itemSize: 3 });
    return g;
  }

  const three = inert();
  three.BufferGeometry = BufferGeometry;
  three.Shape = THREE.Shape;
  three.ShapeGeometry = class extends BufferGeometry {
    constructor(shape) {
      super();
      const pts = shape.points || [];
      const arr = new Float32Array(pts.length * 3);
      for (let i = 0; i < pts.length; i++) {
        arr[i * 3] = pts[i].x;
        arr[i * 3 + 1] = pts[i].y;
      }
      this.setAttribute('position', { array: arr, itemSize: 3 });
    }
    rotateX(rad) {
      const c = Math.cos(rad), s = Math.sin(rad);
      const a = this.attributes.position.array;
      for (let i = 0; i < a.length; i += 3) {
        const y = a[i + 1], z = a[i + 2];
        a[i + 1] = y * c - z * s;
        a[i + 2] = y * s + z * c;
      }
      return this;
    }
  };
  three.Float32BufferAttribute = class { constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; } };
  three.BufferAttribute = three.Float32BufferAttribute;
  three.Mesh = Mesh;
  three.Group = Group;
  three.Matrix4 = THREE.Matrix4;
  three.Vector3 = THREE.Vector3;
  three.Object3D = THREE.Object3D;

  const { buildLandUse } = loadModule(source('landuse'), {
    imports: {
      'three/webgpu': three,
      'three/addons/utils/BufferGeometryUtils.js': { mergeGeometries },
      './geodata.js': { GEO },
      './city-config.js': cityConfig,
      './tsl-materials.js': inert()
    },
    globals,
    filename: 'landuse.js'
  });

  buildLandUse({
    footprints: new Map(),
    colliders: [],
    treeSites: [],
    propColliders: [],
    clearOfRails: () => true,
    railRectClear: () => true,
    isClearOfWalls: () => true
  });

  const lawnByCell = new Map();
  const groundByCell = new Map();
  const allGroundHeights = new Set();
  for (const m of groundMeshes) {
    const pos = m.geometry && m.geometry.attributes && m.geometry.attributes.position;
    if (!pos || !pos.array || !m.name) continue;
    let map = null;
    let cell = '';
    if (m.name.startsWith('LandUseLawn')) {
      map = lawnByCell;
      cell = m.name.slice('LandUseLawn'.length);
    } else if (m.name.startsWith('LandUseGround')) {
      map = groundByCell;
      cell = m.name.slice('LandUseGround'.length);
    }
    if (!map) continue;
    if (!map.has(cell)) map.set(cell, new Set());
    const ys = map.get(cell);
    for (let i = 1; i < pos.array.length; i += 3) {
      const y = Math.round(pos.array[i] * 1000) / 1000;
      ys.add(y);
      if (map === groundByCell) allGroundHeights.add(y);
    }
  }
  assert.ok(lawnByCell.size > 0, 'LandUseLawn vertices recorded');
  assert.ok(allGroundHeights.size >= 3, `expected >= 3 LandUseGround strata (got ${[...allGroundHeights].join(', ')})`);
  for (const [cell, lys] of lawnByCell) {
    const gys = groundByCell.get(cell);
    if (!gys) continue;
    for (const ly of lys) {
      for (const gy of gys) {
        assert.ok(Math.abs(ly - gy) >= 0.005, `cell ${cell} LandUseLawn y=${ly} collides with LandUseGround y=${gy}`);
      }
    }
  }
});

test('mainline rail bridge end walls match -0.01 m deck top and rails attach fwidth anti-shimmer roughness', () => {
  const instanced = [];
  const fwidthCalls = [];
  const stdMats = [];
  const three = inert();
  three.Object3D = THREE.Object3D;
  three.Matrix4 = THREE.Matrix4;
  three.Vector3 = THREE.Vector3;
  three.Group = function () {
    const g = inert();
    g.children = [];
    g.add = (m) => { if (m) g.children.push(m); };
    return g;
  };
  three.InstancedMesh = function (_geom, _mat, count) {
    const mesh = inert();
    mesh.name = '';
    mesh.count = count;
    mesh.instanceMatrix = { needsUpdate: false };
    mesh._matrices = [];
    mesh.setMatrixAt = (i, matrix) => {
      mesh._matrices[i] = matrix.elements.slice();
    };
    instanced.push(mesh);
    return mesh;
  };
  three.MeshStandardNodeMaterial = function (opts = {}) {
    const m = { roughnessNode: null, ...opts };
    stdMats.push(m);
    return m;
  };

  const tsl = inert();
  const fwidthNode = Object.assign(inert(), { isFwidthDerived: true });
  tsl.fwidth = (arg) => {
    fwidthCalls.push(arg);
    return fwidthNode;
  };
  tsl.max = () => fwidthNode;
  tsl.smoothstep = () => fwidthNode;
  tsl.mix = () => fwidthNode;

  const mod = loadModule(source('tram-infra'), {
    imports: {
      'three/webgpu': three,
      'three/tsl': tsl,
      'three/addons/utils/BufferGeometryUtils.js': inert(),
      './city-config.js': cityConfig,
      './geodata.js': { GEO },
      './traffic.js': { tramCrossings: () => [] },
      './road-network.js': { RAIL_CLEARANCE: 2.2 },
      './tsl-materials.js': inert()
    },
    globals,
    filename: 'tram-infra.js'
  });

  mod.buildTramInfrastructure(inert(), new THREE.Group(), []);
  const endWalls = instanced.find((m) => m.name === 'RailEndWalls');
  assert.ok(endWalls, 'found RailEndWalls instanced mesh');
  const endWallTops = [];
  for (const e of endWalls._matrices) {
    if (!e) continue;
    const sx = Math.hypot(e[0], e[1], e[2]);
    const sy = Math.hypot(e[4], e[5], e[6]);
    if (sx > 2.5 && sy <= 0.36 && Math.abs(e[13]) < 1.0) endWallTops.push(e[13] + sy * 0.5);
  }
  assert.ok(endWallTops.length >= 10, `expected river bridge end-wall slabs (got ${endWallTops.length})`);
  for (const topY of endWallTops) {
    assert.ok(Math.abs(topY - (-0.01)) < 0.002, `bridge end-wall slab top ${topY.toFixed(4)} m should match DECK_Y (-0.01 m)`);
  }
  assert.ok(fwidthCalls.length >= 1, 'railMat should sample fwidth for sub-pixel specular broadening');
  const railMat = stdMats.find((m) => m.roughnessNode && m.roughnessNode.isFwidthDerived);
  assert.ok(railMat, 'rail material attaches fwidth-derived roughnessNode');
});

test('AND2 crown glass core stays below the 116.0 m steel cap', () => {
  const { M, kit } = createLandmarkContext();
  const towers = loadModule(source('landmarks-towers'), {
    imports: { 'three/webgpu': THREE, './baltyk-disco.js': baltykDiscoStub, './landmark-kit.js': kit },
    globals: { Math, console },
    filename: 'landmarks-towers.js'
  });
  const group = new THREE.Group();
  towers.buildTowerLandmarks({ group, colliders: [], M });

  const and2 = findBySite(group, 'AND2');
  and2.updateMatrixWorld(true);
  const capTops = [];
  const crownGlassTops = [];
  and2.traverse((node) => {
    if (!node.isMesh) return;
    const b = new THREE.Box3().setFromObject(node);
    if (node.material === M.steel && b.max.y > 115.5) capTops.push(b.max.y);
    if (node.material === M.facade.glassBlue && b.max.y > 110) crownGlassTops.push(b.max.y);
  });
  assert.ok(capTops.length > 0 && crownGlassTops.length > 0, 'found AND2 steel cap and crown glass');
  const maxCap = Math.max(...capTops);
  const maxGlass = Math.max(...crownGlassTops);
  assert.ok(maxGlass <= maxCap - 0.04, `AND2 crown glass top ${maxGlass.toFixed(3)} m must clear cap ${maxCap.toFixed(3)} m`);
});

test('Bałtyk overhanging glazing starts above the 0.6 m darkMetal soffit band', () => {
  const { M, kit } = createLandmarkContext();
  const towers = loadModule(source('landmarks-towers'), {
    imports: { 'three/webgpu': THREE, './baltyk-disco.js': baltykDiscoStub, './landmark-kit.js': kit },
    globals: { Math, console },
    filename: 'landmarks-towers.js'
  });
  const group = new THREE.Group();
  towers.buildTowerLandmarks({ group, colliders: [], M });

  const baltyk = findBySite(group, 'Bałtyk');
  baltyk.updateMatrixWorld(true);
  const soffitBoxes = [];
  const overhangGlassBoxes = [];
  baltyk.traverse((node) => {
    if (!node.isMesh) return;
    const b = new THREE.Box3().setFromObject(node);
    if (node.material === M.darkMetal && Math.abs((b.max.y - b.min.y) - 0.6) < 0.02 && b.min.y > 1) {
      soffitBoxes.push(b);
    }
    if (node.material === M.facade.glassDark && b.min.y > 1) {
      overhangGlassBoxes.push(b);
    }
  });
  assert.ok(soffitBoxes.length > 0 && overhangGlassBoxes.length > 0, 'found Bałtyk overhang soffits and glazing');
  for (const gb of overhangGlassBoxes) {
    const tiedSoffit = soffitBoxes.find((sb) => Math.abs(gb.min.y - sb.min.y) < 0.05);
    assert.equal(tiedSoffit, undefined, `overhang glass min.y=${gb.min.y.toFixed(2)} shares soffit base`);
  }
});

test('Zamek Królewski main pitched roof recesses inside north gable', () => {
  const { M, nodeStub, tslStub, kit } = createLandmarkContext();
  const heritage = loadModule(source('landmarks-heritage'), {
    imports: {
      'three/webgpu': THREE,
      './landmark-kit.js': kit,
      'three/tsl': { color: nodeStub, normalWorld: nodeStub, smoothstep: nodeStub, vec3: nodeStub },
      './tsl-materials.js': tslStub,
      './city-config.js': cityConfig
    },
    globals: { Math, console },
    filename: 'landmarks-heritage.js'
  });
  const group = new THREE.Group();
  heritage.buildHeritageLandmarks({ group, colliders: [], M });

  const zamek = findBySite(group, 'Zamek Królewski');
  zamek.updateMatrixWorld(true);
  let mainRoof = null;
  let northGable = null;
  zamek.traverse((node) => {
    if (!node.isMesh) return;
    const b = new THREE.Box3().setFromObject(node);
    if (node.material === M.tileRed && b.max.y > 18 && b.max.z - b.min.z > 15) mainRoof = b;
    if (node.material === M.plasterWhite && node.geometry?.type === 'ExtrudeGeometry' && b.min.z < -20) northGable = b;
  });
  assert.ok(mainRoof && northGable, 'found Zamek Królewski main roof and north gable');
  assert.ok(
    mainRoof.min.z >= northGable.min.z + 0.1,
    `roof min.z=${mainRoof.min.z.toFixed(2)} must stay recessed inside gable outer face ${northGable.min.z.toFixed(2)}`
  );
});

test('Domki Budnicze gable parapets stand proud of pitched roofs on slopes and depth ends', () => {
  const { M, kit } = createLandmarkContext();
  const rynek = loadModule(source('landmarks-rynek'), {
    imports: {
      'three/webgpu': THREE,
      './landmark-kit.js': kit,
      './city-config.js': cityConfig,
      './city-clock.js': inert()
    },
    globals: { Math, console },
    filename: 'landmarks-rynek.js'
  });
  const group = new THREE.Group();
  const dynamic = new THREE.Group();
  rynek.buildRynekLandmarks({ group, colliders: [], M, dynamic });

  const domki = findBySite(group, 'Domki Budnicze');
  domki.updateMatrixWorld(true);
  const roofs = [];
  const gables = [];
  domki.traverse((node) => {
    if (!node.isMesh || !node.geometry) return;
    const b = new THREE.Box3().setFromObject(node);
    if (node.material === M.tileRed) roofs.push(b);
    else if (node.geometry.type === 'ExtrudeGeometry' && b.min.y > 6 && b.max.y > 9) gables.push(b);
  });
  assert.ok(roofs.length === 11 && gables.length === 22, 'found all 11 Domki Budnicze roofs and 22 gable parapets');
  for (const r of roofs) {
    const rCz = (r.min.z + r.max.z) * 0.5;
    const localGables = gables.filter((g) => Math.abs((g.min.z + g.max.z) * 0.5 - rCz) < 0.8);
    assert.equal(localGables.length, 2, `roof at z=[${r.min.z.toFixed(1)}, ${r.max.z.toFixed(1)}] has 2 flanking gables`);
    for (const g of localGables) {
      assert.ok(g.max.y - r.max.y >= 0.025, `gable top (${g.max.y.toFixed(3)}) must clear roof (${r.max.y.toFixed(3)})`);
    }
    const maxGableX = Math.max(...localGables.map((g) => g.max.x));
    const minGableX = Math.min(...localGables.map((g) => g.min.x));
    assert.ok(r.min.x > minGableX + 0.15 && r.max.x < maxGableX - 0.15, 'roof recesses inside parapet faces');
  }
});
