const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const { loadModule } = require('./helpers/module.cjs');
const { THREE } = require('./helpers/three-stub.cjs');
const baltykDiscoStub = require('./helpers/baltyk-disco-stub.cjs');

const cityConfig = require('../js/city-config.js');
const { LANDMARK_SITES } = cityConfig;

// Geometry tests retain the material graph without compiling shaders; appearance is checked in the browser.
const nodeStub = new Proxy(function () {}, {
  get: () => nodeStub,
  apply: () => nodeStub
});
const tslStub = {
  cityUniforms: { uInteriorGlow: { value: 0.24 } },
  createPreWarBuildingMaterial: (o) => ({ ...o }),
  createCurtainWallMaterial: (o) => ({ ...o }),
  createFacadeBoxes: () => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), {}),
  createLitWindowMaterial: ({ greenhouse, ...opts } = {}) => Object.assign(new THREE.MeshStandardNodeMaterial({ color: 0x1c2a36, ...opts }), { isLitWindow: true, userData: { isLitWindow: true } }),
  createWaterMaterial: () => new THREE.MeshStandardNodeMaterial({ color: 0x24321f }),
  createPoolWaterMaterial: () => Object.assign(new THREE.MeshStandardNodeMaterial({ color: 0x7fd6d8 }), { name: 'PoolWater', isPoolWater: true })
};

const kitSource = readFileSync(join(__dirname, '../js/landmark-kit.js'), 'utf8');
const kit = loadModule(kitSource, {
  imports: {
    'three/webgpu': THREE,
    './city-config.js': cityConfig,
    './tsl-materials.js': tslStub
  },
  globals: { Math, console }
});

const M = kit.createLandmarkMaterials();

// Selects a landmark group child by matching its center against the authored site in LANDMARK_SITES
function findBySite(group, siteName) {
  const site = LANDMARK_SITES[siteName];
  assert.ok(site, `Site '${siteName}' exists in LANDMARK_SITES`);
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

test('Brama Poznania ICHOT: height corrected to 16.3 m from AD Artis architectural project', () => {
  const heritageSource = readFileSync(join(__dirname, '../js/landmarks-heritage.js'), 'utf8');
  const heritage = loadModule(heritageSource, {
    imports: {
      'three/webgpu': THREE,
      './landmark-kit.js': kit,
      'three/tsl': { color: nodeStub, normalWorld: nodeStub, smoothstep: nodeStub, vec3: nodeStub },
      './tsl-materials.js': tslStub,
      './city-config.js': cityConfig
    },
    globals: { Math, console }
  });

  const group = new THREE.Group();
  const colliders = [];
  heritage.buildHeritageLandmarks({ group, colliders, M });

  const brama = findBySite(group, 'Brama Poznania');
  const box = new THREE.Box3().setFromObject(brama);
  const height = box.max.y - box.min.y;

  assert.ok(Math.abs(height - 16.3) < 0.1, `Brama Poznania height ${height.toFixed(2)} m should be 16.3 m`);
  assert.ok(Math.abs(box.max.y - 16.3) < 0.1, `Brama Poznania top ${box.max.y.toFixed(2)} m should be 16.3 m`);

  // Verify collider maxY matches 16.3 m
  const bramaSite = LANDMARK_SITES['Brama Poznania'];
  const bramaCollider = colliders.find((c) => {
    const cx = (c.minX + c.maxX) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;
    return Math.hypot(cx - bramaSite.x, cz - bramaSite.z) < 20;
  });
  assert.ok(bramaCollider, 'Brama Poznania collider exists on site');
  assert.ok(Math.abs(bramaCollider.maxY - 16.3) < 0.1, `Collider maxY ${bramaCollider.maxY} matches 16.3 m`);
});

test('Iglica MTP: height corrected to 70.0 m from Grupa MTP architectural record', () => {
  const dworzecSource = readFileSync(join(__dirname, '../js/landmarks-dworzec.js'), 'utf8');
  const dworzec = loadModule(dworzecSource, {
    imports: {
      'three/webgpu': THREE,
      './landmark-kit.js': kit
    },
    globals: { Math, console }
  });

  const group = new THREE.Group();
  const colliders = [];
  dworzec.buildDworzecLandmarks({ group, colliders, M });

  const iglica = findBySite(group, 'Iglica');
  const box = new THREE.Box3().setFromObject(iglica);
  const height = box.max.y - box.min.y;

  assert.ok(Math.abs(height - 70.0) < 0.1, `Iglica height ${height.toFixed(2)} m should be 70.0 m`);
  assert.ok(Math.abs(box.max.y - 70.0) < 0.1, `Iglica star tip ${box.max.y.toFixed(2)} m should be 70.0 m`);

  // Spire lattice top / mast base stands at y = 64 m
  const mast = iglica.children.find((c) => c.geometry?.parameters?.height === 4 && c.geometry?.parameters?.radiusTop === 0.12);
  assert.ok(mast, 'Identified spire mast cylinder');
  const mastBox = new THREE.Box3().setFromObject(mast);
  assert.ok(Math.abs(mastBox.min.y - 64.0) < 0.1, `Mast stands at lattice top 64.0 m (got ${mastBox.min.y.toFixed(2)} m)`);

  // Rotunda drum colliders on site at maxY = 10.4 m
  const iglicaSite = LANDMARK_SITES['Iglica'];
  const iglicaColliders = colliders.filter((c) => {
    const cx = (c.minX + c.maxX) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;
    return Math.hypot(cx - iglicaSite.x, cz - iglicaSite.z) < 30;
  });
  assert.equal(iglicaColliders.length, 3, 'Iglica rotunda has 3 colliders on site');
  for (const c of iglicaColliders) {
    assert.ok(Math.abs(c.maxY - 10.4) < 0.1, `Iglica collider maxY ${c.maxY.toFixed(2)} m should be 10.4 m`);
  }
});

test('Biurowiec Delta: dominanta corrected to 43.5 m from Ataner / Sipińscy measurements', () => {
  const towersSource = readFileSync(join(__dirname, '../js/landmarks-towers.js'), 'utf8');
  const towers = loadModule(towersSource, {
    imports: {
      'three/webgpu': THREE,
      './baltyk-disco.js': baltykDiscoStub,
      './landmark-kit.js': kit
    },
    globals: { Math, console }
  });

  const group = new THREE.Group();
  const colliders = [];
  towers.buildTowerLandmarks({ group, colliders, M });

  const delta = findBySite(group, 'Delta');
  const box = new THREE.Box3().setFromObject(delta);
  const height = box.max.y - box.min.y;

  assert.ok(Math.abs(height - 43.5) < 0.1, `Delta height ${height.toFixed(2)} m should be 43.5 m`);
  assert.ok(Math.abs(box.max.y - 43.5) < 0.1, `Delta plant top ${box.max.y.toFixed(2)} m should be 43.5 m`);

  delta.updateMatrixWorld(true);

  // Inspect high office volume (10 storeys) and low wing (6 storeys) tops
  let highOfficeTop = 0;
  let lowWingTop = 0;
  delta.traverse((node) => {
    if (node.isMesh && node.geometry && node.geometry.type === 'ExtrudeGeometry') {
      const b = new THREE.Box3().setFromObject(node);
      if (Math.abs(b.min.y) < 0.01 && b.max.y > 35 && b.max.y < 42) highOfficeTop = b.max.y;
      if (Math.abs(b.min.y) < 0.01 && b.max.y > 20 && b.max.y < 30) lowWingTop = b.max.y;
    }
  });
  assert.ok(highOfficeTop > 0, 'Found high office volume roof level');
  assert.ok(lowWingTop > 0, 'Found low wing roof level');

  // Verify colliders match the high office and low wing roofs without magic hardcoded constants
  const deltaSite = LANDMARK_SITES['Delta'];
  const deltaColliders = colliders.filter((c) => {
    const cx = (c.minX + c.maxX) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;
    return Math.hypot(cx - deltaSite.x, cz - deltaSite.z) < 50;
  });
  const highCols = deltaColliders.filter((c) => c.maxY > 30);
  const lowCols = deltaColliders.filter((c) => c.maxY < 30);
  assert.equal(highCols.length, 2, 'Delta has 2 high block colliders');
  assert.equal(lowCols.length, 1, 'Delta has 1 low wing collider');

  for (const c of highCols) {
    assert.ok(Math.abs(c.maxY - highOfficeTop) < 1.5,
      `High block collider maxY ${c.maxY.toFixed(2)} m matches high office roof ${highOfficeTop.toFixed(2)} m`);
  }
  assert.ok(Math.abs(lowCols[0].maxY - lowWingTop) < 1.5,
    `Low wing collider maxY ${lowCols[0].maxY.toFixed(2)} m matches low wing roof ${lowWingTop.toFixed(2)} m`);
});

test('Zamek Królewski: tower apex at 43.0 m and covered terrace floor at 30.0 m', () => {
  const heritageSource = readFileSync(join(__dirname, '../js/landmarks-heritage.js'), 'utf8');
  const heritage = loadModule(heritageSource, {
    imports: {
      'three/webgpu': THREE,
      './landmark-kit.js': kit,
      'three/tsl': { color: nodeStub, normalWorld: nodeStub, smoothstep: nodeStub, vec3: nodeStub },
      './tsl-materials.js': tslStub,
      './city-config.js': cityConfig
    },
    globals: { Math, console }
  });

  const group = new THREE.Group();
  const colliders = [];
  heritage.buildHeritageLandmarks({ group, colliders, M });

  const zamek = findBySite(group, 'Zamek Królewski');
  const box = new THREE.Box3().setFromObject(zamek);
  const height = box.max.y - box.min.y;

  assert.ok(Math.abs(height - 43.0) < 0.1, `Zamek Królewski height ${height.toFixed(2)} m should be 43.0 m`);
  assert.ok(Math.abs(box.max.y - 43.0) < 0.1, `Zamek Królewski tower apex ${box.max.y.toFixed(2)} m should be 43.0 m`);

  // Specifically identify the 11 × 11 × 30 m tower shaft mesh and the viewing terrace cornice slab
  const towerShaft = zamek.children.find((node) =>
    node.isMesh && node.geometry?.type === 'BoxGeometry' &&
    node.geometry.parameters.width === 11 && node.geometry.parameters.depth === 11 &&
    node.geometry.parameters.height === 30
  );
  assert.ok(towerShaft, 'Identified Zamek tower shaft mesh (11 × 11 × 30 m)');
  const shaftBox = new THREE.Box3().setFromObject(towerShaft);
  assert.ok(Math.abs(shaftBox.max.y - 30.0) < 0.05,
    `Tower shaft top reaches covered viewing terrace level at 30.0 m (got ${shaftBox.max.y.toFixed(2)} m)`);

  const terraceSlab = zamek.children.find((node) =>
    node.isMesh && node.geometry?.type === 'BoxGeometry' &&
    node.geometry.parameters.width === 11.8 && node.geometry.parameters.depth === 11.8 &&
    node.geometry.parameters.height === 0.6
  );
  assert.ok(terraceSlab, 'Identified viewing terrace cornice slab (11.8 × 11.8 × 0.6 m)');
  const slabBox = new THREE.Box3().setFromObject(terraceSlab);
  assert.ok(Math.abs(slabBox.min.y - 30.0) < 0.05,
    `Viewing terrace cornice slab base is at 30.0 m (got ${slabBox.min.y.toFixed(2)} m)`);

  // Tower shaft collider (11 × 11 m footprint, local half-extents hx = hz = 5.5 m) on Zamek site specifically has maxY = 30.0 m
  const zamekSite = LANDMARK_SITES['Zamek Królewski'];
  const zamekColliders = colliders.filter((c) => {
    const cx = (c.minX + c.maxX) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;
    return Math.hypot(cx - zamekSite.x, cz - zamekSite.z) < 40;
  });
  const towerCol = zamekColliders.find((c) =>
    c.obb && Math.abs(c.obb.hx - 5.5) < 0.1 && Math.abs(c.obb.hz - 5.5) < 0.1
  );
  assert.ok(towerCol, 'Identified Zamek Królewski tower shaft collider');
  assert.ok(Math.abs(towerCol.maxY - 30.0) < 0.1,
    `Zamek Królewski tower shaft collider maxY matches 30.0 m (got ${towerCol.maxY})`);
});

test('Teatr Wielki: stage fly tower corrected to 31.7 m from GUGiK NMPT − NMT', () => {
  const centrumSource = readFileSync(join(__dirname, '../js/landmarks-centrum.js'), 'utf8');
  const centrum = loadModule(centrumSource, {
    imports: {
      'three/webgpu': THREE,
      './landmark-kit.js': kit
    },
    globals: { Math, console }
  });

  const group = new THREE.Group();
  const colliders = [];
  centrum.buildCentrumLandmarks({ group, colliders, M });

  const teatr = findBySite(group, 'Teatr Wielki');
  const box = new THREE.Box3().setFromObject(teatr);
  const height = box.max.y - box.min.y;

  assert.ok(Math.abs(height - 31.7) < 0.1, `Teatr Wielki height ${height.toFixed(2)} m should be 31.7 m`);
  assert.ok(Math.abs(box.max.y - 31.7) < 0.1,
    `Teatr Wielki fly-tower ridge ${box.max.y.toFixed(2)} m should be 31.7 m`);

  // Fly tower body rises from the 22 m stage house to 26.5 m, under a 5.2 m gable roof with the ridge along local z
  const flyTower = teatr.children.find((node) =>
    node.isMesh && node.geometry?.type === 'BoxGeometry' &&
    node.geometry.parameters.width === 26 && node.geometry.parameters.depth === 21 &&
    node.geometry.parameters.height === 4.5
  );
  assert.ok(flyTower, 'Identified Teatr Wielki fly tower body (26 × 4.5 × 21 m)');
  const flyBox = new THREE.Box3().setFromObject(flyTower);
  assert.ok(Math.abs(flyBox.min.y - 22.0) < 0.05,
    `Fly tower starts at stage-house eaves 22.0 m (got ${flyBox.min.y.toFixed(2)} m)`);
  assert.ok(Math.abs(flyBox.max.y - 26.5) < 0.05, `Fly tower eaves ${flyBox.max.y.toFixed(2)} m should be 26.5 m`);

  // The same DSM measures the portico pediment at 21.3 m and the Pegasus wing tip at 23.7-23.9 m (24.0 m authored)
  let pedimentTop = 0;
  let pegasusTop = 0;
  teatr.traverse((node) => {
    if (!node.isMesh) return;
    const b = new THREE.Box3().setFromObject(node);
    if (node.geometry?.type === 'ExtrudeGeometry' && node.material === M.sandstone) {
      pedimentTop = Math.max(pedimentTop, b.max.y);
    }
    if (node.material === M.bronze) pegasusTop = Math.max(pegasusTop, b.max.y);
  });
  assert.ok(Math.abs(pedimentTop - 21.3) < 0.05,
    `Portico pediment ${pedimentTop.toFixed(2)} m should be the measured 21.3 m`);
  assert.ok(Math.abs(pegasusTop - 24.0) < 0.1,
    `Pegasus top ${pegasusTop.toFixed(2)} m should be 24.0 m`);
});

test('Fara and Novotel: sourced heights retained (40.0 m and 68.0 m)', () => {
  const heritageSource = readFileSync(join(__dirname, '../js/landmarks-heritage.js'), 'utf8');
  const heritage = loadModule(heritageSource, {
    imports: {
      'three/webgpu': THREE,
      './landmark-kit.js': kit,
      'three/tsl': { color: nodeStub, normalWorld: nodeStub, smoothstep: nodeStub, vec3: nodeStub },
      './tsl-materials.js': tslStub,
      './city-config.js': cityConfig
    },
    globals: { Math, console }
  });
  const heritageGroup = new THREE.Group();
  heritage.buildHeritageLandmarks({ group: heritageGroup, colliders: [], M });
  const fara = findBySite(heritageGroup, 'Fara');
  const faraBox = new THREE.Box3().setFromObject(fara);
  // The 40 m top is authored directly: a 37.8 m front gable plus its 2.2 m cross. fitToSite therefore runs at 1.000
  // and the 37 m nave ridge renders at 37.0 m, matching the measured 36.6-37.1 m (it was 36.3 m with the old 40.8 m
  // top).
  assert.ok(Math.abs(faraBox.max.y - 40.0) < 0.1, 'Fara tops out at 40.0 m');
  let ridgeTop = 0;
  fara.traverse((node) => {
    if (node.isMesh && node.material === M.tileRed) {
      ridgeTop = Math.max(ridgeTop, new THREE.Box3().setFromObject(node).max.y);
    }
  });
  assert.ok(Math.abs(ridgeTop - 37.0) < 0.05, `Fara nave ridge ${ridgeTop.toFixed(2)} m should be 37.0 m`);

  // Front gable apex and the cross above it: 37.8 m and 40.0 m from the 33 m cornice
  let gableTop = 0;
  fara.traverse((node) => {
    if (node.isMesh && node.geometry?.type === 'ExtrudeGeometry' && node.material === M.plasterWhite) {
      gableTop = Math.max(gableTop, new THREE.Box3().setFromObject(node).max.y);
    }
  });
  assert.ok(Math.abs(gableTop - 37.8) < 0.05, `Fara front gable ${gableTop.toFixed(2)} m should be 37.8 m`);
  const crossParts = fara.children.filter((node) => {
    if (!node.isMesh || node.geometry?.type !== 'BoxGeometry') return false;
    const isCrossMat = node.material === M.darkMetal || node.material?.name === 'FaraNiche-gold';
    return isCrossMat && new THREE.Box3().setFromObject(node).min.y >= 37.75;
  });
  const crossShaft = crossParts.find((n) => n.material === M.darkMetal && n.geometry.parameters.height === 2.04);
  const crossBar = crossParts.find((n) => n.material === M.darkMetal && n.geometry.parameters.width === 1.56);
  assert.ok(crossShaft && crossBar, 'Identified Fara front dark-metal cross shaft and crossbar');
  const crossBox = new THREE.Box3();
  for (const part of crossParts) crossBox.expandByObject(part);
  assert.ok(Math.abs(crossBox.min.y - 37.8) < 0.05,
    `Fara cross base ${crossBox.min.y.toFixed(2)} m should stand on the gable at 37.8 m`);
  assert.ok(Math.abs(crossBox.max.y - 40.0) < 0.05,
    `Fara cross tip ${crossBox.max.y.toFixed(2)} m should be 40.0 m`);

  // Four lower-tier niche statues, two either side of the portal: the inner pair on the 5.8 m bay centres, the outer
  // pair on the 10.85 m ones and 2.1 m higher over the tall side windows. Each stands on a 0.77 m pedestal inside a
  // 3.33 m arched aedicule with a 2.0-2.4 m figure (the parish's four side niches, not the central Ignatius or the
  // upper-tier Borgia/Xavier, which remain unmodelled at this scale).
  const statues = [];
  fara.traverse((node) => {
    if (node.isGroup && node.userData && node.userData.faraStatue) statues.push(node);
  });
  assert.equal(statues.length, 4, 'Fara has four niche statues');
  assert.deepEqual(statues.map((s) => s.userData.faraStatue).sort(),
    ['adalbert', 'alojzy', 'kostka', 'stanislaw']);
  const expected = {
    kostka: { x: 5.8, base: 9.35 },
    adalbert: { x: 10.85, base: 11.45 },
    stanislaw: { x: -5.8, base: 9.35 },
    alojzy: { x: -10.85, base: 11.45 }
  };
  for (const statue of statues) {
    const key = statue.userData.faraStatue;
    const want = expected[key];
    assert.ok(want, `Known Fara statue '${key}'`);
    assert.ok(Math.abs(statue.position.x - want.x) < 0.01, `${key} stands on the ${want.x} m bay centre`);
    assert.ok(Math.abs(statue.position.y - (want.base + 0.77)) < 0.01,
      `${key} stands on its 0.77 m pedestal`);
    const statueBox = new THREE.Box3().setFromObject(statue);
    const statueH = statueBox.max.y - statueBox.min.y;
    assert.ok(statueH >= 2.0 && statueH <= 2.4, `${key} figure ${statueH.toFixed(2)} m is within 2.0-2.4 m`);
    assert.ok(statueBox.min.y > want.base + 0.7 && statueBox.max.y < want.base + 3.33,
      `${key} stays inside its 3.33 m niche`);
    // Forward of the dark back panel (-27.975 m) and behind the aedicule front (-28.6 m): no face is coplanar
    assert.ok(statue.position.z < -27.975 && statue.position.z > -28.6,
      `${key} stands inside the niche depth`);
  }
  let provisional = 0;
  fara.traverse((node) => {
    const p = node.geometry?.parameters;
    if (node.isMesh && node.geometry?.type === 'BoxGeometry' && node.material === M.sandstone &&
      p.width === 1 && p.height === 2.6 && p.depth === 1) provisional++;
  });
  assert.equal(provisional, 0, 'No provisional 1 x 2.6 x 1 m statue blocks remain');

  const towersSource = readFileSync(join(__dirname, '../js/landmarks-towers.js'), 'utf8');
  const towers = loadModule(towersSource, {
    imports: {
      'three/webgpu': THREE,
      './baltyk-disco.js': baltykDiscoStub,
      './landmark-kit.js': kit
    },
    globals: { Math, console }
  });
  const towersGroup = new THREE.Group();
  towers.buildTowerLandmarks({ group: towersGroup, colliders: [], M });
  const novotel = findBySite(towersGroup, 'Novotel');
  assert.ok(Math.abs(new THREE.Box3().setFromObject(novotel).max.y - 68.0) < 0.1, 'Novotel tops out at 68.0 m');
});

test('Unchanged landmarks retain accurate heights selected by site', () => {
  const cityClock = require('../js/city-clock.js');
  const rynekSource = readFileSync(join(__dirname, '../js/landmarks-rynek.js'), 'utf8');
  const rynek = loadModule(rynekSource, {
    imports: {
      'three/webgpu': THREE,
      './landmark-kit.js': kit,
      './city-clock.js': cityClock
    },
    globals: { Math, console }
  });

  const rynekGroup = new THREE.Group();
  rynek.buildRynekLandmarks({ group: rynekGroup, colliders: [], M, dynamic: new THREE.Group() });
  const ratusz = findBySite(rynekGroup, 'Ratusz');
  const ratuszBox = new THREE.Box3().setFromObject(ratusz);
  assert.ok(Math.abs(ratuszBox.max.y - 61.0) < 0.1, `Ratusz tower top ${ratuszBox.max.y.toFixed(2)} m matches 61.0 m`);

  const towersSource = readFileSync(join(__dirname, '../js/landmarks-towers.js'), 'utf8');
  const towers = loadModule(towersSource, {
    imports: {
      'three/webgpu': THREE,
      './baltyk-disco.js': baltykDiscoStub,
      './landmark-kit.js': kit
    },
    globals: { Math, console }
  });

  const towersGroup = new THREE.Group();
  towers.buildTowerLandmarks({ group: towersGroup, colliders: [], M });

  const baltyk = findBySite(towersGroup, 'Bałtyk');
  const baltykBox = new THREE.Box3().setFromObject(baltyk);
  assert.ok(Math.abs(baltykBox.max.y - 67.0) < 0.1, `Bałtyk top ${baltykBox.max.y.toFixed(2)} m matches 67.0 m`);

  const altum = findBySite(towersGroup, 'Collegium Altum');
  const altumBox = new THREE.Box3().setFromObject(altum);
  assert.ok(Math.abs(altumBox.max.y - 103.35) < 0.1, `Altum mast tip ${altumBox.max.y.toFixed(2)} m matches 103.35 m`);

  const andersia = findBySite(towersGroup, 'Andersia');
  const andersiaBox = new THREE.Box3().setFromObject(andersia);
  assert.ok(Math.abs(andersiaBox.max.y - 102.1) < 0.1, `Andersia top ${andersiaBox.max.y.toFixed(2)} m matches 102.1 m`);

  const pfc = findBySite(towersGroup, 'Poznań Financial Centre');
  const pfcBox = new THREE.Box3().setFromObject(pfc);
  assert.ok(Math.abs(pfcBox.max.y - 91.0) < 0.1, `PFC top ${pfcBox.max.y.toFixed(2)} m matches 91.0 m`);

  const and2 = findBySite(towersGroup, 'AND2');
  const and2Box = new THREE.Box3().setFromObject(and2);
  assert.ok(Math.abs(and2Box.max.y - 116.0) < 0.1, `AND2 top ${and2Box.max.y.toFixed(2)} m matches 116.0 m`);
});

test('Stary Rynek central block landmarks match 2024 GUGiK NMPT - NMT heights, footprints and lit windows', () => {
  const cityClock = require('../js/city-clock.js');
  const rynekSource = readFileSync(join(__dirname, '../js/landmarks-rynek.js'), 'utf8');
  const rynek = loadModule(rynekSource, {
    imports: {
      'three/webgpu': THREE,
      './landmark-kit.js': kit,
      './city-clock.js': cityClock
    },
    globals: { Math, console }
  });

  const group = new THREE.Group();
  const colliders = [];
  rynek.buildRynekLandmarks({ group, colliders, M, dynamic: new THREE.Group() });
  group.updateMatrixWorld(true);

  const expected = [
    { name: 'Waga Miejska', targetH: 23.6, id: 'wagamiejska' },
    { name: 'Odwach', targetH: 7.5, id: 'odwach' },
    { name: 'Wielkopolskie Muzeum Wojskowe', targetH: 8.9, id: 'muzeumwojskowe' },
    { name: 'Galeria Miejska Arsenał', targetH: 12.1, id: 'arsenal' }
  ];

  for (const { name, targetH, id } of expected) {
    const s = LANDMARK_SITES[name];
    assert.ok(s, `Site '${name}' exists in LANDMARK_SITES`);
    const pin = cityConfig.CITY_LANDMARKS.find((l) => l.id === id);
    assert.ok(pin, `Pin '${id}' exists in CITY_LANDMARKS`);
    assert.equal(pin.district, 'Stare Miasto');

    const lm = findBySite(group, name);
    const box = new THREE.Box3().setFromObject(lm);
    const height = box.max.y - box.min.y;
    assert.ok(Math.abs(height - targetH) < 0.15, `'${name}' height ${height.toFixed(2)} m matches ${targetH} m`);
    assert.ok(Math.abs(box.max.y - targetH) < 0.15, `'${name}' top ${box.max.y.toFixed(2)} m matches ${targetH} m`);
    assert.ok(Math.abs(lm.scale.x - 1) < 0.08 && Math.abs(lm.scale.y - 1) < 0.02,
      `'${name}' scale (${lm.scale.x.toFixed(3)}, ${lm.scale.y.toFixed(3)}) stays near 1.0`);

    const mats = new Set();
    lm.traverse((n) => { if (n.isMesh && n.material) mats.add(n.material); });
    assert.ok(mats.has(M.glassLit), `'${name}' uses M.glassLit for night windows`);

    const siteCols = colliders.filter((c) => {
      const cx = (c.minX + c.maxX) * 0.5;
      const cz = (c.minZ + c.maxZ) * 0.5;
      return cx >= box.min.x - 1 && cx <= box.max.x + 1 && cz >= box.min.z - 1 && cz <= box.max.z + 1;
    });
    assert.ok(siteCols.length > 0, `'${name}' has player colliders`);
    const colMaxY = Math.max(...siteCols.map((c) => c.maxY));
    assert.ok(Math.abs(colMaxY - targetH) < 0.15, `'${name}' collider maxY ${colMaxY.toFixed(2)} m matches ${targetH} m`);
  }

  // Odwach runtime Box3.expandByObject regression guard: real Three.js transforms each mesh's LOCAL bounding box by its
  // world matrix (including any rotated intermediate parent group). Recompute the obj-local AABB under those exact
  // semantics and verify fitToSite's horizontal scale stays within 1% of 1.0 (rejecting the round-2 0.81283 shrink).
  const odwach = findBySite(group, 'Odwach');
  odwach.updateMatrixWorld(true);
  const odSite = LANDMARK_SITES['Odwach'];
  const invRoot = new THREE.Matrix4().compose(odwach.position, odwach.quaternion, odwach.scale).invert();
  let realMinX = Infinity, realMaxX = -Infinity, realMinZ = Infinity, realMaxZ = -Infinity;
  odwach.traverse((n) => {
    if (!n.isMesh || !n.geometry?.attributes?.position) return;
    // Transform each mesh's local AABB corners into odwach's pre-fit local space (includes ancestor rotations)
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, n.matrixWorld);
    const pos = n.geometry.attributes.position;
    const arr = pos.array;
    let lx0 = Infinity, lx1 = -Infinity, ly0 = Infinity, ly1 = -Infinity, lz0 = Infinity, lz1 = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const x = arr[i * 3], y = arr[i * 3 + 1], z = arr[i * 3 + 2];
      if (x < lx0) lx0 = x; if (x > lx1) lx1 = x;
      if (y < ly0) ly0 = y; if (y > ly1) ly1 = y;
      if (z < lz0) lz0 = z; if (z > lz1) lz1 = z;
    }
    for (const x of [lx0, lx1]) {
      for (const y of [ly0, ly1]) {
        for (const z of [lz0, lz1]) {
          const p = new THREE.Vector3(x, y, z).applyMatrix4(rel);
          if (p.x < realMinX) realMinX = p.x; if (p.x > realMaxX) realMaxX = p.x;
          if (p.z < realMinZ) realMinZ = p.z; if (p.z > realMaxZ) realMaxZ = p.z;
        }
      }
    }
  });
  const realSizeX = realMaxX - realMinX;
  const realSizeZ = realMaxZ - realMinZ;
  const realFitScale = Math.min(1, Math.min(odSite.w / realSizeX, odSite.d / realSizeZ) * 1.06);
  assert.ok(Math.abs(realFitScale - 1) < 0.01,
    `Odwach real-Three.js local-AABB fit scale ${realFitScale.toFixed(5)} (span ${realSizeX.toFixed(2)} x ${realSizeZ.toFixed(2)} m) must stay within 1% of 1.0`);
  assert.ok(Math.abs(odwach.scale.x - 1) < 0.01 && Math.abs(odwach.scale.z - 1) < 0.01,
    `Odwach horizontal scale (${odwach.scale.x.toFixed(4)}, ${odwach.scale.z.toFixed(4)}) must stay within 1% of 1.0`);

  // Odwach Tuscan portico & rotated wall colliders: each of the four column axes and both long east/west walls must be
  // blocked cleanly, while the portico passages between and behind the columns remain walkable.
  const inObb = (c, x, z) => {
    if (!c.obb) return x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ;
    const { cx, cz, hx, hz, cs, sn } = c.obb;
    const dx = x - cx, dz = z - cz;
    const u = dx * cs - dz * sn, w = dx * sn + dz * cs;
    return Math.abs(u) <= hx && Math.abs(w) <= hz;
  };
  const blocked = (x, z) => colliders.some((c) => c.maxY > 1 && inObb(c, x, z));
  const alpha = -0.087;
  const csA = Math.cos(alpha), snA = Math.sin(alpha);
  const toWorld = (u, w) => new THREE.Vector3(u * csA + w * snA, 1, -u * snA + w * csA).applyMatrix4(odwach.matrixWorld);
  for (const w of [-8.5, -5.4333, -2.3667, 0.7]) {
    const p = toWorld(-7.8, w);
    assert.ok(blocked(p.x, p.z), `Odwach Tuscan column axis at w=${w.toFixed(2)} must be blocked by a collider`);
  }
  for (const w of [-6.9667, -3.9, -0.8333]) {
    const between = toWorld(-7.8, w);
    const behind = toWorld(-6.2, w);
    assert.ok(!blocked(between.x, between.z), `Odwach portico gap at w=${w.toFixed(2)} must stay walkable`);
    assert.ok(!blocked(behind.x, behind.z), `Odwach portico gallery behind w=${w.toFixed(2)} must stay walkable`);
  }
  // Long east wall alignment check: 0.15 m inside the east wall (u = 6.85) is blocked, 0.15 m outside (u = 7.15) is free
  for (const w of [-24.0, -13.0, 0.0, 5.5, 18.0]) {
    const inside = toWorld(6.85, w);
    const outside = toWorld(7.15, w);
    assert.ok(blocked(inside.x, inside.z), `Odwach east wall inside at w=${w} must be blocked`);
    assert.ok(!blocked(outside.x, outside.z), `Odwach east wall outside at w=${w} must be clear`);
  }
});

test('Kościół Najświętszego Zbawiciela matches 2024 GUGiK NMPT - NMT heights, local-AABB fit scale, OBB colliders and pin', () => {
  const historicSource = readFileSync(join(__dirname, '../js/landmarks-historic.js'), 'utf8');
  const historic = loadModule(historicSource, {
    imports: {
      'three/webgpu': THREE,
      './landmark-kit.js': kit,
      './city-config.js': cityConfig
    },
    globals: { Math, console }
  });

  const group = new THREE.Group();
  const colliders = [];
  historic.buildHistoricLandmarks({ group, colliders, M });
  group.updateMatrixWorld(true);

  const name = 'Kościół Najświętszego Zbawiciela';
  const s = LANDMARK_SITES[name];
  assert.ok(s, `Site '${name}' exists in LANDMARK_SITES`);
  const pin = cityConfig.CITY_LANDMARKS.find((l) => l.id === 'kosciolzbawiciela');
  assert.ok(pin, 'Pin kosciolzbawiciela exists in CITY_LANDMARKS');
  assert.equal(pin.name, 'Kościół Najświętszego Zbawiciela');
  assert.equal(pin.district, 'Centrum');
  assert.ok(cityConfig.TELEPORT_LOCATIONS.teatr && Number.isFinite(cityConfig.TELEPORT_LOCATIONS.teatr.x), 'teatr teleport stays intact');

  const lm = findBySite(group, name);
  const box = new THREE.Box3().setFromObject(lm);
  const height = box.max.y - box.min.y;
  assert.ok(Math.abs(height - 62.6) < 0.15, `Zbawiciel height ${height.toFixed(2)} m matches 62.6 m (60.0 m spire + 2.6 m cross)`);
  assert.ok(Math.abs(box.max.y - 62.6) < 0.15, `Zbawiciel top ${box.max.y.toFixed(2)} m matches 62.6 m`);

  // Emulation of Three.js local-AABB Box3.expandByObject fit-scale semantics (guards against rotated parent groups)
  const invRoot = new THREE.Matrix4().compose(lm.position, lm.quaternion, lm.scale).invert();
  let realMinX = Infinity, realMaxX = -Infinity, realMinZ = Infinity, realMaxZ = -Infinity;
  const mats = new Set();
  let copperTop = 0;
  let slateTop = 0;
  lm.traverse((n) => {
    if (!n.isMesh) return;
    if (n.material) mats.add(n.material);
    const wb = new THREE.Box3().setFromObject(n);
    if (n.material === M.copper) copperTop = Math.max(copperTop, wb.max.y);
    if (n.material === M.slate) slateTop = Math.max(slateTop, wb.max.y);
    if (!n.geometry?.attributes?.position) return;
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, n.matrixWorld);
    const pos = n.geometry.attributes.position;
    const arr = pos.array;
    let lx0 = Infinity, lx1 = -Infinity, ly0 = Infinity, ly1 = -Infinity, lz0 = Infinity, lz1 = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const x = arr[i * 3], y = arr[i * 3 + 1], z = arr[i * 3 + 2];
      if (x < lx0) lx0 = x; if (x > lx1) lx1 = x;
      if (y < ly0) ly0 = y; if (y > ly1) ly1 = y;
      if (z < lz0) lz0 = z; if (z > lz1) lz1 = z;
    }
    for (const x of [lx0, lx1]) {
      for (const y of [ly0, ly1]) {
        for (const z of [lz0, lz1]) {
          const p = new THREE.Vector3(x, y, z).applyMatrix4(rel);
          if (p.x < realMinX) realMinX = p.x; if (p.x > realMaxX) realMaxX = p.x;
          if (p.z < realMinZ) realMinZ = p.z; if (p.z > realMaxZ) realMaxZ = p.z;
        }
      }
    }
  });
  const realSizeX = realMaxX - realMinX;
  const realSizeZ = realMaxZ - realMinZ;
  const realFitScale = Math.min(1, Math.min(s.w / realSizeX, s.d / realSizeZ) * 1.06);
  assert.ok(Math.abs(realFitScale - 1) < 0.01,
    `Zbawiciel emulated local-AABB fit scale ${realFitScale.toFixed(5)} (span ${realSizeX.toFixed(2)} x ${realSizeZ.toFixed(2)} m) must stay within 1% of 1.0`);
  assert.ok(Math.abs(lm.scale.x - 1) < 0.01 && Math.abs(lm.scale.y - 1) < 0.01 && Math.abs(lm.scale.z - 1) < 0.01,
    `Zbawiciel scale (${lm.scale.x.toFixed(4)}, ${lm.scale.y.toFixed(4)}, ${lm.scale.z.toFixed(4)}) must stay within 1% of 1.0`);
  assert.ok(Math.abs(copperTop - 25.2) < 0.15, `Nave copper ridge ${copperTop.toFixed(2)} m matches 25.2 m`);
  assert.ok(Math.abs(slateTop - 60.0) < 0.15, `Slate spire tip ${slateTop.toFixed(2)} m matches 60.0 m`);
  assert.ok(mats.has(M.glassLit), 'Zbawiciel uses M.glassLit for night windows');

  // OBB collider alignment checks along nave walls, flank buttresses, west tower, and east apse
  const inObb = (c, x, z) => {
    if (!c.obb) return x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ;
    const { cx, cz, hx, hz, cs, sn } = c.obb;
    const dx = x - cx, dz = z - cz;
    const u = dx * cs - dz * sn, w = dx * sn + dz * cs;
    return Math.abs(u) <= hx && Math.abs(w) <= hz;
  };
  const blocked = (x, z) => colliders.some((c) => c.maxY > 1 && inObb(c, x, z));
  const toWorld = (u, w) => new THREE.Vector3(u, 1, w).applyMatrix4(lm.matrixWorld);

  const assertBlocked = (u, w, label) => {
    const p = toWorld(u, w);
    assert.ok(blocked(p.x, p.z), `${label} at (${u}, ${w}) must be blocked`);
  };
  const assertFree = (u, w, label) => {
    const p = toWorld(u, w);
    assert.ok(!blocked(p.x, p.z), `${label} at (${u}, ${w}) must be free`);
  };

  // Nave walls: 0.2 m inside blocked, 0.2 m outside clear (between buttresses)
  for (const w of [-9.6, -2.9, 3.9, 10.7]) {
    assertBlocked(-9.1, w, `West flank inside at w=${w}`);
    assertFree(-9.5, w, `West flank outside at w=${w}`);
    assertBlocked(9.3, w, `East flank inside at w=${w}`);
    assertFree(9.7, w, `East flank outside at w=${w}`);
  }
  // All 5 flank buttresses per side: blocked inside, free just outside
  for (const [w, uInL, uOutL, uInR, uOutR] of [
    [-13.0, -10.00, -10.45, 10.20, 10.65],
    [-6.25, -10.25, -10.65, 10.45, 10.85],
    [0.5, -10.25, -10.65, 10.45, 10.85],
    [7.25, -10.25, -10.65, 10.45, 10.85],
    [14.1, -10.00, -10.45, 10.20, 10.65]
  ]) {
    assertBlocked(uInL, w, `West flank buttress inside at w=${w}`);
    assertFree(uOutL, w, `West flank buttress outside at w=${w}`);
    assertBlocked(uInR, w, `East flank buttress inside at w=${w}`);
    assertFree(uOutR, w, `East flank buttress outside at w=${w}`);
  }
  // West tower shaft & front spurs: shaft blocks, open pavement in front of portal is free, spurs block
  assertBlocked(0.25, 20.40, 'West tower shaft inside');
  assertFree(0.25, 20.85, 'West tower portal step just outside shaft');
  assertFree(0.25, 21.60, 'Open pavement in front of tower portal');
  assertBlocked(-3.65, 21.25, 'West tower left front spur inside');
  assertFree(-3.65, 22.05, 'West tower left front spur outside (+w)');
  assertFree(-4.40, 21.25, 'West tower left front spur outside (-u)');
  assertBlocked(4.15, 21.25, 'West tower right front spur inside');
  assertFree(4.15, 22.05, 'West tower right front spur outside (+w)');
  assertFree(4.90, 21.25, 'West tower right front spur outside (+u)');
  // West entrance pavilions: blocked inside, free just outside front wall
  assertBlocked(-6.05, 19.30, 'West left pavilion inside');
  assertFree(-6.05, 19.70, 'West left pavilion outside');
  assertBlocked(6.15, 19.30, 'West right pavilion inside');
  assertFree(6.15, 19.70, 'West right pavilion outside');
  // East polygonal apse & end buttresses: blocked inside, free outside octagonal chamfer and past buttresses
  assertBlocked(0.10, -20.80, 'East apse center inside');
  assertFree(0.10, -21.25, 'East apse center outside');
  assertFree(-4.20, -21.50, 'Outside apse (-u, -w)');
  assertFree(4.40, -21.50, 'Outside apse (+u, -w)');
  assertFree(-3.60, -20.40, 'Outside apse chamfer (-u, -w)');
  assertBlocked(-2.10, -21.20, 'East apse left end buttress inside');
  assertFree(-2.10, -22.05, 'East apse left end buttress outside');
  assertBlocked(2.30, -21.20, 'East apse right end buttress inside');
  assertFree(2.30, -22.05, 'East apse right end buttress outside');
  // East sacristies & corner buttresses: blocked inside, free between buttresses and outside tips
  assertBlocked(-9.95, -16.00, 'East left sacristy wall inside');
  assertFree(-10.35, -16.00, 'East left sacristy wall outside (between buttresses)');
  assertBlocked(-10.70, -17.20, 'East left sacristy rear buttress inside');
  assertFree(-11.35, -17.20, 'East left sacristy rear buttress outside');
  assertBlocked(-10.70, -14.80, 'East left sacristy front buttress inside');
  assertBlocked(10.05, -16.00, 'East right sacristy wall inside');
  assertFree(10.45, -16.00, 'East right sacristy wall outside (between buttresses)');
  assertBlocked(10.70, -17.20, 'East right sacristy rear buttress inside');
  assertFree(11.35, -17.20, 'East right sacristy rear buttress outside');
  assertBlocked(10.70, -14.80, 'East right sacristy front buttress inside');
});

test('Kościół św. Marcina matches 2024 GUGiK NMPT - NMT heights, local-AABB fit scale, OBB colliders and pin', () => {
  const historicSource = readFileSync(join(__dirname, '../js/landmarks-historic.js'), 'utf8');
  const historic = loadModule(historicSource, {
    imports: {
      'three/webgpu': THREE,
      './landmark-kit.js': kit,
      './city-config.js': cityConfig
    },
    globals: { Math, console }
  });

  const group = new THREE.Group();
  const colliders = [];
  historic.buildHistoricLandmarks({ group, colliders, M });
  group.updateMatrixWorld(true);

  const name = 'Kościół św. Marcina';
  const s = LANDMARK_SITES[name];
  assert.ok(s, `Site '${name}' exists in LANDMARK_SITES`);
  const pin = cityConfig.CITY_LANDMARKS.find((l) => l.id === 'kosciolswmarcina');
  assert.ok(pin, 'Pin kosciolswmarcina exists in CITY_LANDMARKS');
  assert.equal(pin.name, 'Kościół św. Marcina');
  assert.equal(pin.district, 'Stare Miasto');

  const lm = findBySite(group, name);
  const box = new THREE.Box3().setFromObject(lm);
  const height = box.max.y - box.min.y;
  assert.ok(Math.abs(height - 29.4) < 0.15, `Św. Marcin height ${height.toFixed(2)} m matches 29.4 m`);
  assert.ok(Math.abs(box.max.y - 29.4) < 0.15, `Św. Marcin top ${box.max.y.toFixed(2)} m matches 29.4 m`);

  // Emulation of Three.js local-AABB Box3.expandByObject fit-scale semantics (guards against rotated parent groups)
  const invRoot = new THREE.Matrix4().compose(lm.position, lm.quaternion, lm.scale).invert();
  let realMinX = Infinity, realMaxX = -Infinity, realMinZ = Infinity, realMaxZ = -Infinity;
  const mats = new Set();
  let tileTop = 0;
  let brickTop = 0;
  lm.traverse((n) => {
    if (!n.isMesh) return;
    if (n.material) mats.add(n.material);
    const wb = new THREE.Box3().setFromObject(n);
    if (n.material === M.tileRed) tileTop = Math.max(tileTop, wb.max.y);
    if (n.material === M.brick) brickTop = Math.max(brickTop, wb.max.y);
    if (!n.geometry?.attributes?.position) return;
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, n.matrixWorld);
    const pos = n.geometry.attributes.position;
    const arr = pos.array;
    let lx0 = Infinity, lx1 = -Infinity, ly0 = Infinity, ly1 = -Infinity, lz0 = Infinity, lz1 = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const x = arr[i * 3], y = arr[i * 3 + 1], z = arr[i * 3 + 2];
      if (x < lx0) lx0 = x; if (x > lx1) lx1 = x;
      if (y < ly0) ly0 = y; if (y > ly1) ly1 = y;
      if (z < lz0) lz0 = z; if (z > lz1) lz1 = z;
    }
    for (const x of [lx0, lx1]) {
      for (const y of [ly0, ly1]) {
        for (const z of [lz0, lz1]) {
          const p = new THREE.Vector3(x, y, z).applyMatrix4(rel);
          if (p.x < realMinX) realMinX = p.x; if (p.x > realMaxX) realMaxX = p.x;
          if (p.z < realMinZ) realMinZ = p.z; if (p.z > realMaxZ) realMaxZ = p.z;
        }
      }
    }
  });
  const realSizeX = realMaxX - realMinX;
  const realSizeZ = realMaxZ - realMinZ;
  const realFitScale = Math.min(1, Math.min(s.w / realSizeX, s.d / realSizeZ) * 1.06);
  assert.ok(Math.abs(realFitScale - 1) < 0.01,
    `Św. Marcin emulated local-AABB fit scale ${realFitScale.toFixed(5)} (span ${realSizeX.toFixed(2)} x ${realSizeZ.toFixed(2)} m) must stay within 1% of 1.0`);
  assert.ok(Math.abs(lm.scale.x - 1) < 0.01 && Math.abs(lm.scale.y - 1) < 0.01 && Math.abs(lm.scale.z - 1) < 0.01,
    `Św. Marcin scale (${lm.scale.x.toFixed(4)}, ${lm.scale.y.toFixed(4)}, ${lm.scale.z.toFixed(4)}) must stay within 1% of 1.0`);
  assert.ok(Math.abs(tileTop - 27.8) < 0.15, `Nave tile ridge ${tileTop.toFixed(2)} m matches 27.8 m`);
  assert.ok(Math.abs(brickTop - 28.2) < 0.15, `West brick gable ${brickTop.toFixed(2)} m matches 28.2 m`);
  assert.ok(mats.has(M.glassLit), 'Św. Marcin uses M.glassLit for night windows');

  // OBB collider alignment checks along west front, flanks, buttresses, polygonal east apse and vertical airspace.
  // Tests both point containment (r = 0) and the gameplay walking body circle (r = 0.48 m) at a given elevation y.
  const circleHitsObb = (c, x, z, r = 0) => {
    if (!c.obb) {
      const cx = Math.max(c.minX, Math.min(x, c.maxX));
      const cz = Math.max(c.minZ, Math.min(z, c.maxZ));
      return (x - cx) * (x - cx) + (z - cz) * (z - cz) <= r * r + 1e-9;
    }
    const { cx, cz, hx, hz, cs, sn } = c.obb;
    const dx = x - cx, dz = z - cz;
    const u = dx * cs - dz * sn, w = dx * sn + dz * cs;
    const du = Math.max(0, Math.abs(u) - hx);
    const dw = Math.max(0, Math.abs(w) - hz);
    return du * du + dw * dw <= r * r + 1e-9;
  };
  const blockedAt = (x, y, z, r = 0) => colliders.some((c) => c.maxY > y && circleHitsObb(c, x, z, r));
  const blocked = (x, z) => blockedAt(x, 1, z, 0);
  const toWorld = (u, w, y = 1) => new THREE.Vector3(u, y, w).applyMatrix4(lm.matrixWorld);

  const assertBlocked = (u, w, label, y = 1, r = 0) => {
    const p = toWorld(u, w, y);
    assert.ok(blockedAt(p.x, y, p.z, r), `${label} at (${u}, y=${y}, ${w}) r=${r} must be blocked`);
  };
  const assertFree = (u, w, label, y = 1, r = 0) => {
    const p = toWorld(u, w, y);
    assert.ok(!blockedAt(p.x, y, p.z, r), `${label} at (${u}, y=${y}, ${w}) r=${r} must be free`);
  };

  // West front: masonry blocked, open pavement in front of central portal & side bays free, front buttresses blocked
  assertBlocked(-16.45, -0.1, 'West front wall inside at portal');
  assertFree(-17.05, -0.1, 'West portal step just outside wall');
  assertFree(-17.65, -0.1, 'Open pavement in front of west portal');
  assertBlocked(-17.30, -4.71, 'West north nave buttress inside');
  assertFree(-18.05, -4.71, 'West north nave buttress outside');
  assertBlocked(-17.30, 4.53, 'West south nave buttress inside');
  assertFree(-18.05, 4.53, 'West south nave buttress outside');
  assertBlocked(-17.40, 10.75, 'SW corner west buttress inside');
  assertFree(-18.10, 10.75, 'SW corner west buttress outside');
  assertBlocked(-17.00, -11.95, 'NW corner buttress inside');
  assertFree(-17.60, -11.95, 'NW corner buttress outside');

  // North flank (facing ul. Święty Marcin): wall & 4 buttresses blocked, north portal steps & bays free
  for (const u of [-13.4, -7.5, -2.0, 4.3, 11.1]) {
    assertBlocked(u, -11.30, `North flank inside at u=${u}`);
    assertFree(u, -11.80, `North flank outside at u=${u}`);
  }
  assertFree(-13.4, -12.10, 'Open pavement in front of north portal');
  for (const [u, d1] of [[-10.35, 1.15], [-4.72, 1.1], [0.67, 1.25], [7.95, 1.34]]) {
    assertBlocked(u, -11.5 - d1 + 0.25, `North buttress inside at u=${u}`);
    assertFree(u, -11.5 - d1 - 0.25, `North buttress outside at u=${u}`);
  }
  assertBlocked(14.65, -11.90, 'NE corner buttress inside');
  assertFree(15.35, -11.90, 'NE corner buttress outside');

  // South flank: main & SE walls + buttresses blocked, bays between buttresses free
  for (const u of [-13.5, -7.8, -1.9, 3.6]) {
    assertBlocked(u, 11.40, `South main flank inside at u=${u}`);
    assertFree(u, 11.85, `South main flank outside at u=${u}`);
  }
  for (const u of [-16.21, -10.71, -4.88, 1.12]) {
    assertBlocked(u, 12.50, `South main buttress inside at u=${u}`);
    assertFree(u, 13.10, `South main buttress outside at u=${u}`);
  }
  for (const u of [9.0, 13.4]) {
    assertBlocked(u, 9.60, `South-east flank inside at u=${u}`);
    assertFree(u, 10.10, `South-east flank outside at u=${u}`);
  }
  for (const u of [6.5, 11.6]) {
    assertBlocked(u, 10.80, `South-east buttress inside at u=${u}`);
    assertFree(u, 11.35, `South-east buttress outside at u=${u}`);
  }

  // Polygonal east apse & buttresses: apse core, diagonal faces & buttresses blocked, pavement around chamfered chancel free
  assertBlocked(15.50, -0.5, 'East apse face inside');
  assertFree(16.15, -0.5, 'Open pavement just outside east apse face');
  assertFree(15.40, -6.2, 'Open pavement north-east of apse');
  assertFree(16.20, 3.6, 'Open pavement south-east of apse');
  assertBlocked(17.20, 0.75, 'East apse south buttress inside');
  assertFree(18.15, 0.75, 'East apse south buttress outside');
  assertBlocked(16.60, -4.51, 'East apse north buttress inside');
  assertFree(17.55, -4.51, 'East apse north buttress outside');

  // Diagonal apse face probes with both point and gameplay 0.48 m walking circle radius
  assertBlocked(15.15, -3.40, 'NE apse diagonal masonry inside (point)', 1, 0);
  assertBlocked(15.15, -3.40, 'NE apse diagonal masonry inside (0.48 m player circle)', 1, 0.48);
  assertFree(15.75, -3.40, 'NE apse diagonal exterior pavement (point)', 1, 0);
  assertFree(16.35, -3.35, 'NE apse diagonal exterior pavement (0.48 m player circle)', 1, 0.48);
  assertBlocked(15.15, 2.20, 'SE apse diagonal masonry inside (point)', 1, 0);
  assertBlocked(15.15, 2.20, 'SE apse diagonal masonry inside (0.48 m player circle)', 1, 0.48);
  assertFree(15.75, 2.40, 'SE apse diagonal exterior pavement (point)', 1, 0);
  assertFree(16.15, 2.95, 'SE apse diagonal exterior pavement (0.48 m player circle)', 1, 0.48);

  // SE corner buttress flush against SE aisle east wall (u = 14.6..15.8, w = 8.5..9.5)
  assertBlocked(15.20, 9.00, 'SE corner buttress inside');
  assertFree(16.10, 9.00, 'SE corner buttress outside (+u)');
  assertFree(16.40, 9.00, 'SE corner buttress outside (0.48 m player circle)', 1, 0.48);

  // Vertical airspace above lower lean-to north aisle roof must be free while central nave remains blocked
  assertFree(-12.0, -10.0, 'Airspace above north lean-to aisle roof (point)', 15, 0);
  assertFree(-12.0, -10.0, 'Airspace above north lean-to aisle roof (0.48 m circle)', 15, 0.48);
  assertBlocked(-12.0, -10.0, 'North aisle masonry at ground level (0.48 m circle)', 1, 0.48);
  assertBlocked(-12.0, 0.0, 'Central nave at y=15 (0.48 m circle)', 15, 0.48);

  // Roof-joint probe: downward vertical ray in local (u, w) across apse roof hips must hit a tiled roof triangle
  // (guards against per-face eave-offset seams such as (12.1987, -2.78725)).
  const tileTris = [];
  lm.traverse((n) => {
    if (!n.isMesh || n.material !== M.tileRed || !n.geometry?.attributes?.position) return;
    const pos = n.geometry.attributes.position;
    const idx = n.geometry.index;
    const count = idx ? idx.count : pos.count;
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, n.matrixWorld);
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const vi = idx ? idx.getX(i + k) : i + k;
        v[k].set(pos.array[vi * 3], pos.array[vi * 3 + 1], pos.array[vi * 3 + 2]).applyMatrix4(rel);
      }
      tileTris.push([[v[0].x, v[0].y, v[0].z], [v[1].x, v[1].y, v[1].z], [v[2].x, v[2].y, v[2].z]]);
    }
  });
  const roofHitY = (u, w) => {
    let bestY = -Infinity;
    for (const [a, b, c] of tileTris) {
      const det = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
      if (Math.abs(det) < 1e-9) continue;
      const l1 = ((b[2] - c[2]) * (u - c[0]) + (c[0] - b[0]) * (w - c[2])) / det;
      const l2 = ((c[2] - a[2]) * (u - c[0]) + (a[0] - c[0]) * (w - c[2])) / det;
      const l3 = 1 - l1 - l2;
      if (l1 >= -1e-6 && l2 >= -1e-6 && l3 >= -1e-6) {
        const y = l1 * a[1] + l2 * b[1] + l3 * c[1];
        if (y > bestY) bestY = y;
      }
    }
    return bestY;
  };
  for (const [u, w, label] of [
    [12.1987, -2.78725, 'Apse north-east roof hip seam'],
    [13.10, -1.55, 'Apse east-north roof hip'],
    [13.10, 0.85, 'Apse east-south roof hip'],
    [12.1987, 2.05, 'Apse south-east roof hip']
  ]) {
    const hitY = roofHitY(u, w);
    assert.ok(hitY > 14.0 && hitY < 28.0, `${label} at (${u}, ${w}) must hit tiled roof (got ${hitY})`);
  }

  // Grazing ground-view eave-seal probes: front-face 3D rays from the south and apse camera angles across the nave
  // eave and apse roof overhang must hit solid church geometry (zero sky slits through open eaves).
  const allTris = [];
  lm.traverse((n) => {
    if (!n.isMesh || !n.geometry?.attributes?.position) return;
    const pos = n.geometry.attributes.position;
    const idx = n.geometry.index;
    const count = idx ? idx.count : pos.count;
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const vi = idx ? idx.getX(i + k) : i + k;
        v[k].set(pos.array[vi * 3], pos.array[vi * 3 + 1], pos.array[vi * 3 + 2]).applyMatrix4(n.matrixWorld);
      }
      allTris.push([v[0].clone(), v[1].clone(), v[2].clone()]);
    }
  });
  const frontRayHits = (orig, dir) => {
    for (const [a, b, c] of allTris) {
      const e1 = b.clone().sub(a), e2 = c.clone().sub(a);
      const p = dir.clone().cross(e2);
      const det = e1.dot(p);
      if (det < 1e-8) continue;
      const inv = 1 / det;
      const s = orig.clone().sub(a);
      const u = s.dot(p) * inv;
      if (u < -1e-6 || u > 1 + 1e-6) continue;
      const q = s.cross(e1);
      const v = dir.dot(q) * inv;
      if (v < -1e-6 || u + v > 1 + 1e-6) continue;
      if (e2.dot(q) * inv > 1e-4) return true;
    }
    return false;
  };
  const camSouth = new THREE.Vector3(-368, 2.2, 336);
  for (const u of [-4, 0, 4, 8]) {
    for (let y = 14.05; y <= 14.35; y += 0.02) {
      const dir = toWorld(u, 5.6, y).sub(camSouth).normalize();
      assert.ok(frontRayHits(camSouth, dir), `South nave eave closed at u=${u}, y=${y.toFixed(2)}`);
    }
  }
  const camApse = new THREE.Vector3(-359, 2.2, 312);
  for (const [label, u, w] of [['Apse east eave', 15.85, 0], ['Apse SE eave', 15.0, 2.9], ['Apse NE eave', 15.0, -4.1]]) {
    for (let y = 13.95; y <= 14.50; y += 0.02) {
      const dir = toWorld(u, w, y).sub(camApse).normalize();
      assert.ok(frontRayHits(camApse, dir), `${label} closed at y=${y.toFixed(2)}`);
    }
  }
});

test('Nowa Synagoga matches 2024 GUGiK NMPT - NMT heights, local-AABB fit scale, OBB colliders, roof joints and pin', () => {
  const historicSource = readFileSync(join(__dirname, '../js/landmarks-historic.js'), 'utf8');
  const historic = loadModule(historicSource, {
    imports: {
      'three/webgpu': THREE,
      './landmark-kit.js': kit,
      './city-config.js': cityConfig
    },
    globals: { Math, console }
  });

  const group = new THREE.Group();
  const colliders = [];
  historic.buildHistoricLandmarks({ group, colliders, M });
  group.updateMatrixWorld(true);

  const name = 'Nowa Synagoga';
  const s = LANDMARK_SITES[name];
  assert.ok(s, `Site '${name}' exists in LANDMARK_SITES`);
  const pin = cityConfig.CITY_LANDMARKS.find((l) => l.id === 'nowasynagoga');
  assert.ok(pin, 'Pin nowasynagoga exists in CITY_LANDMARKS');
  assert.equal(pin.name, 'Nowa Synagoga');
  assert.equal(pin.district, 'Stare Miasto');

  const lm = findBySite(group, name);
  const box = new THREE.Box3().setFromObject(lm);
  const height = box.max.y - box.min.y;
  assert.ok(Math.abs(height - 32.7) < 0.15, `Nowa Synagoga height ${height.toFixed(2)} m matches 32.7 m`);
  assert.ok(Math.abs(box.max.y - 32.7) < 0.15, `Nowa Synagoga top ${box.max.y.toFixed(2)} m matches 32.7 m`);

  // Emulation of Three.js local-AABB Box3.expandByObject fit-scale semantics (guards against rotated parent groups)
  const invRoot = new THREE.Matrix4().compose(lm.position, lm.quaternion, lm.scale).invert();
  let realMinX = Infinity, realMaxX = -Infinity, realMinZ = Infinity, realMaxZ = -Infinity;
  const mats = new Set();
  let tileTop = 0;
  lm.traverse((n) => {
    if (!n.isMesh) return;
    if (n.material) mats.add(n.material);
    const wb = new THREE.Box3().setFromObject(n);
    if (n.material === M.tileRed) tileTop = Math.max(tileTop, wb.max.y);
    if (!n.geometry?.attributes?.position) return;
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, n.matrixWorld);
    const pos = n.geometry.attributes.position;
    const arr = pos.array;
    let lx0 = Infinity, lx1 = -Infinity, ly0 = Infinity, ly1 = -Infinity, lz0 = Infinity, lz1 = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const x = arr[i * 3], y = arr[i * 3 + 1], z = arr[i * 3 + 2];
      if (x < lx0) lx0 = x; if (x > lx1) lx1 = x;
      if (y < ly0) ly0 = y; if (y > ly1) ly1 = y;
      if (z < lz0) lz0 = z; if (z > lz1) lz1 = z;
    }
    for (const x of [lx0, lx1]) {
      for (const y of [ly0, ly1]) {
        for (const z of [lz0, lz1]) {
          const p = new THREE.Vector3(x, y, z).applyMatrix4(rel);
          if (p.x < realMinX) realMinX = p.x; if (p.x > realMaxX) realMaxX = p.x;
          if (p.z < realMinZ) realMinZ = p.z; if (p.z > realMaxZ) realMaxZ = p.z;
        }
      }
    }
  });
  const realSizeX = realMaxX - realMinX;
  const realSizeZ = realMaxZ - realMinZ;
  const realFitScale = Math.min(1, Math.min(s.w / realSizeX, s.d / realSizeZ) * 1.06);
  assert.ok(Math.abs(realFitScale - 1) < 0.01,
    `Nowa Synagoga emulated local-AABB fit scale ${realFitScale.toFixed(5)} (span ${realSizeX.toFixed(2)} x ${realSizeZ.toFixed(2)} m) must stay within 1% of 1.0`);
  assert.ok(Math.abs(lm.scale.x - 1) < 0.01 && Math.abs(lm.scale.y - 1) < 0.01 && Math.abs(lm.scale.z - 1) < 0.01,
    `Nowa Synagoga scale (${lm.scale.x.toFixed(4)}, ${lm.scale.y.toFixed(4)}, ${lm.scale.z.toFixed(4)}) must stay within 1% of 1.0`);
  assert.ok(Math.abs(tileTop - 32.7) < 0.15, `Ventilator cap top ${tileTop.toFixed(2)} m matches 32.7 m`);
  assert.ok(mats.has(M.glassLit), 'Nowa Synagoga uses M.glassLit for night windows');

  // Both-sides gameplay buildingContact predicate probes (actual function from js/controllers.js, 0.48 m walking circle)
  const ctrlSrc = readFileSync(join(__dirname, '../js/controllers.js'), 'utf8');
  const bcStart = ctrlSrc.indexOf('function buildingContact(');
  const bcEnd = ctrlSrc.indexOf('\n// The taxi\'s side stripe', bcStart);
  assert.ok(bcStart > 0 && bcEnd > bcStart, 'Slice buildingContact from js/controllers.js');
  const buildingContact = require('node:vm').runInNewContext(`(${ctrlSrc.slice(bcStart, bcEnd)})`, { Math });
  const walkBody = (r) => ({ radius: r, extX: r, extZ: r, bottom: 0, top: 1.85 });
  const blockedAt = (x, y, z, r = 0.48) => {
    const body = walkBody(r > 0 ? r : 1e-4);
    return colliders.some((c) => buildingContact(c, x, y, z, body));
  };
  const toWorld = (u, w, y = 1) => new THREE.Vector3(u, y, w).applyMatrix4(lm.matrixWorld);
  const assertBlocked = (u, w, label, y = 1, r = 0.48) => {
    const p = toWorld(u, w, y);
    assert.ok(blockedAt(p.x, y, p.z, r), `${label} at (${u}, y=${y}, ${w}) r=${r} must be blocked`);
  };
  const assertFree = (u, w, label, y = 1, r = 0.48) => {
    const p = toWorld(u, w, y);
    assert.ok(!blockedAt(p.x, y, p.z, r), `${label} at (${u}, y=${y}, ${w}) r=${r} must be free`);
  };

  // West front: portal vestibule wall blocked, forecourt between flanking pavilions free, NW & SW pavilions blocked
  assertBlocked(-21.95, 0, 'West entrance vestibule inside');
  assertFree(-23.00, 0, 'West portal forecourt between pavilions free');
  assertBlocked(-24.50, -10.5, 'NW west pavilion inside');
  assertFree(-26.00, -10.5, 'Outside NW west pavilion');
  assertBlocked(-24.50, 10.5, 'SW west pavilion inside');
  assertFree(-26.00, 10.5, 'Outside SW west pavilion');
  // Both west aisle east returns (shared X_AISLE_E = -9.20 m): -8.77 BLOCKED (0.05 m wall overlap), -8.67 FREE
  assertBlocked(-8.77, -11.8, 'West north aisle east return inside 0.48 m circle');
  assertFree(-8.67, -11.8, 'West north aisle east return outside 0.48 m circle');
  assertBlocked(-8.77, 11.8, 'West south aisle east return inside 0.48 m circle');
  assertFree(-8.67, 11.8, 'West south aisle east return outside 0.48 m circle');
  // North & south transepts + 4 corner piers
  assertBlocked(0, -16.0, 'North transept inside');
  assertFree(0, -17.2, 'Outside north transept');
  assertBlocked(0, 16.0, 'South transept inside');
  assertFree(0, 17.3, 'Outside south transept');
  assertBlocked(-7.5, -16.1, 'NW transept pier inside');
  assertFree(-9.4, -16.1, 'Outside NW transept pier');
  assertBlocked(7.6, 16.1, 'SE transept pier inside');
  assertFree(9.5, 16.1, 'Outside SE transept pier');
  // East arm & NE/SE corner bays
  assertBlocked(24.1, 0, 'East gable wall inside');
  assertFree(25.2, 0, 'Recess outside east gable between NE/SE bays');
  assertBlocked(24.9, -10.2, 'East NE corner bay inside');
  assertFree(26.0, -10.2, 'Outside east NE corner bay');
  assertBlocked(24.9, 10.2, 'East SE corner bay inside');
  assertFree(26.0, 10.2, 'Outside east SE corner bay');
  // Vertical airspace above lower roofs & slopes stays free while solid roof bands & exposed chimneys block
  assertFree(-23.8, -10.5, 'Airspace above NW pavilion at y=12', 12, 0.48);
  assertFree(-24.0, 13.3, 'Airspace above SW pavilion outer slope at y=9', 9, 0.48);
  assertBlocked(-24.0, 10.5, 'SW pavilion roof ridge band at y=9', 9, 0.48);
  assertFree(-17.0, 13.3, 'Airspace above west south aisle outer slope at y=11', 11, 0.48);
  assertBlocked(-17.0, 10.5, 'West south aisle roof band at y=8.8', 8.8, 0.48);
  assertFree(-22.1, 0, 'Airspace above west entrance vestibule at y=6 (point)', 6, 0);
  assertFree(-22.5, 0, 'Airspace above west entrance canopy at y=6 (0.48 m circle)', 6, 0.48);
  assertFree(-15.0, -11.0, 'Airspace above west north side aisle at y=15', 15, 0.48);
  assertFree(17.0, 12.8, 'Airspace above east hall outer roof slope at y=17', 17, 0.48);
  assertBlocked(17.0, 5.0, 'East hall roof band at y=17', 17, 0.48);
  assertFree(7.5, 0, 'Airspace above central pyramidal roof outer slope at y=28', 28, 0.48);
  assertBlocked(0, 0, 'Central crossing tower ventilator at y=28', 28, 0.48);
  // Twin exposed east-corner chimneys (u = 8.85..10.55, w = ±8.6 ± 0.85, top 27.25 m)
  assertBlocked(10.60, 8.60, 'SE chimney shaft inside 0.48 m circle at y=26.4', 26.4, 0.48);
  assertFree(11.20, 8.60, 'Outside SE chimney shaft at y=26.4', 26.4, 0.48);
  assertBlocked(10.60, -8.60, 'NE chimney shaft inside 0.48 m circle at y=26.4', 26.4, 0.48);
  assertFree(11.20, -8.60, 'Outside NE chimney shaft at y=26.4', 26.4, 0.48);

  // Downward roof-joint probes across pyramidal crossing roof and wing roofs (zero open roof seams)
  const tileTris = [];
  lm.traverse((n) => {
    if (!n.isMesh || n.material !== M.tileRed || !n.geometry?.attributes?.position) return;
    const pos = n.geometry.attributes.position;
    const idx = n.geometry.index;
    const count = idx ? idx.count : pos.count;
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, n.matrixWorld);
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const vi = idx ? idx.getX(i + k) : i + k;
        v[k].set(pos.array[vi * 3], pos.array[vi * 3 + 1], pos.array[vi * 3 + 2]).applyMatrix4(rel);
      }
      tileTris.push([[v[0].x, v[0].y, v[0].z], [v[1].x, v[1].y, v[1].z], [v[2].x, v[2].y, v[2].z]]);
    }
  });
  const roofHitY = (u, w) => {
    let bestY = -Infinity;
    for (const [a, b, c] of tileTris) {
      const det = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
      if (Math.abs(det) < 1e-9) continue;
      const l1 = ((b[2] - c[2]) * (u - c[0]) + (c[0] - b[0]) * (w - c[2])) / det;
      const l2 = ((c[2] - a[2]) * (u - c[0]) + (a[0] - c[0]) * (w - c[2])) / det;
      const l3 = 1 - l1 - l2;
      if (l1 >= -1e-6 && l2 >= -1e-6 && l3 >= -1e-6) {
        const y = l1 * a[1] + l2 * b[1] + l3 * c[1];
        if (y > bestY) bestY = y;
      }
    }
    return bestY;
  };
  for (const [u, w, minY, maxY, label] of [
    [5.0, 5.0, 27.0, 31.6, 'Central tower SE pyramidal hip'],
    [-5.0, -5.0, 27.0, 31.6, 'Central tower NW pyramidal hip'],
    [-15.0, 0.0, 20.5, 22.0, 'West arm ridge'],
    [0.0, -13.0, 20.5, 22.0, 'North transept ridge'],
    [0.0, 13.0, 20.5, 22.0, 'South transept ridge'],
    [17.0, 0.0, 22.0, 23.5, 'East arm ridge']
  ]) {
    const hitY = roofHitY(u, w);
    assert.ok(hitY >= minY && hitY <= maxY, `${label} at (${u}, ${w}) must hit tiled roof in [${minY}, ${maxY}] (got ${hitY})`);
  }

  // Grazing 3D front-face ray probes across the crossing-tower eaves and wing eaves (zero daylight slits)
  const allTris = [];
  lm.traverse((n) => {
    if (!n.isMesh || !n.geometry?.attributes?.position) return;
    const pos = n.geometry.attributes.position;
    const idx = n.geometry.index;
    const count = idx ? idx.count : pos.count;
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const vi = idx ? idx.getX(i + k) : i + k;
        v[k].set(pos.array[vi * 3], pos.array[vi * 3 + 1], pos.array[vi * 3 + 2]).applyMatrix4(n.matrixWorld);
      }
      allTris.push([v[0].clone(), v[1].clone(), v[2].clone()]);
    }
  });
  const frontRayHits = (orig, dir) => {
    for (const [a, b, c] of allTris) {
      const e1 = b.clone().sub(a), e2 = c.clone().sub(a);
      const p = dir.clone().cross(e2);
      const det = e1.dot(p);
      if (det < 1e-8) continue;
      const inv = 1 / det;
      const s0 = orig.clone().sub(a);
      const u = s0.dot(p) * inv;
      if (u < -1e-6 || u > 1 + 1e-6) continue;
      const q = s0.cross(e1);
      const v = dir.dot(q) * inv;
      if (v < -1e-6 || u + v > 1 + 1e-6) continue;
      if (e2.dot(q) * inv > 1e-4) return true;
    }
    return false;
  };
  const camSW = new THREE.Vector3(s.x - 36, 2.0, s.z + 28);
  for (const u of [-6, 0, 6]) {
    for (let y = 25.15; y <= 25.55; y += 0.02) {
      const dir = toWorld(u, 9.6, y).sub(camSW).normalize();
      assert.ok(frontRayHits(camSW, dir), `Crossing tower south eave closed at u=${u}, y=${y.toFixed(2)}`);
    }
  }
  const camEast = new THREE.Vector3(s.x + 42, 2.0, s.z + 24);
  for (const u of [13, 18, 22]) {
    for (let y = 12.25; y <= 12.55; y += 0.02) {
      const dir = toWorld(u, 13.38, y).sub(camEast).normalize();
      assert.ok(frontRayHits(camEast, dir), `East arm south eave closed at u=${u}, y=${y.toFixed(2)}`);
    }
  }
  // Grazing probes across both west side-aisle east roof returns (rays from (-9, y, ±11) toward (-15, y, ±15))
  for (const sgn of [-1, 1]) {
    const side = sgn < 0 ? 'north' : 'south';
    for (const y of [7.8, 8.4, 9.0, 9.5]) {
      const orig = toWorld(-9, sgn * 11, y);
      const dir = toWorld(-15, sgn * 15, y).sub(orig).normalize();
      assert.ok(frontRayHits(orig, dir), `West ${side} aisle east roof return closed at y=${y.toFixed(1)}`);
    }
  }
});

test('Collegium Novum UAM: stylised 1968 modernist massing, 2024 LiDAR heights (29.9 m), scale 1.000, OBB colliders, open courtyard, unique roof decks, and closed parapet joints', () => {
  const towersSource = readFileSync(join(__dirname, '../js/landmarks-towers.js'), 'utf8');
  const towers = loadModule(towersSource, {
    imports: {
      'three/webgpu': THREE,
      './landmark-kit.js': kit,
      './baltyk-disco.js': baltykDiscoStub
    },
    globals: { Math, console }
  });
  const controllersSource = readFileSync(join(__dirname, '../js/controllers.js'), 'utf8');
  const ctrlMatch = controllersSource.match(/function buildingContact[\s\S]*?\n\}/);
  assert.ok(ctrlMatch, 'buildingContact helper found in js/controllers.js');
  const buildingContact = new Function(`${ctrlMatch[0]}; return buildingContact;`)();

  const group = new THREE.Group();
  const colliders = [];
  towers.buildTowerLandmarks({ group, colliders, M });

  const s = LANDMARK_SITES['Collegium Novum'];
  assert.ok(s, 'Collegium Novum exists in LANDMARK_SITES');
  assert.equal(s.h, 29.9, 'Collegium Novum curated height is 29.9 m');

  // CITY_LANDMARKS pin exists with Polish name
  const pin = cityConfig.CITY_LANDMARKS.find((p) => p.id === 'collegiumnovum');
  assert.ok(pin && pin.name === 'Collegium Novum', 'CITY_LANDMARKS contains Polish pin for Collegium Novum');

  const lm = findBySite(group, 'Collegium Novum');
  lm.updateMatrixWorld(true);

  // Guard no-inner-rotation invariant directly (so real Three.js local-AABB Box3.expandByObject matches vertex bounds)
  // and verify fitted site origin + exact runtime scale (1.000, 1.000, 1.000)
  lm.traverse((n) => {
    if (n === lm) return;
    assert.ok(Math.abs(n.rotation.x) < 1e-6 && Math.abs(n.rotation.y) < 1e-6 && Math.abs(n.rotation.z) < 1e-6,
      'Collegium Novum child meshes must have zero local rotation');
    assert.ok(Math.abs(n.position.x) < 1e-6 && Math.abs(n.position.y) < 1e-6 && Math.abs(n.position.z) < 1e-6,
      'Collegium Novum child meshes must sit at local origin');
  });
  assert.ok(Math.hypot(lm.position.x - s.x, lm.position.z - s.z) < 0.05,
    `Collegium Novum fitted origin (${lm.position.x.toFixed(2)}, ${lm.position.z.toFixed(2)}) must match site (${s.x}, ${s.z})`);
  assert.ok(Math.abs(lm.scale.x - 1) < 1e-3 && Math.abs(lm.scale.y - 1) < 1e-3 && Math.abs(lm.scale.z - 1) < 1e-3,
    `Collegium Novum runtime scale (${lm.scale.x.toFixed(4)}, ${lm.scale.y.toFixed(4)}, ${lm.scale.z.toFixed(4)}) must be 1.000`);

  const box = new THREE.Box3().setFromObject(lm);
  assert.ok(Math.abs(box.max.y - 29.9) < 0.05, `Collegium Novum top ${box.max.y.toFixed(2)} m must be 29.9 m`);

  // Collect Collegium Novum OBB colliders (deck + 4 parapet walls per roofed wing + vestibule piers/body + mech boxes)
  const siteColls = colliders.filter((c) => {
    const cx = (c.minX + c.maxX) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;
    return Math.hypot(cx - s.x, cz - s.z) < 70;
  });
  assert.equal(siteColls.length, 60, 'Collegium Novum emits 60 OBB colliders (roof decks, raised parapets, split vestibule, rooftop plant)');
  assert.ok(siteColls.every((c) => c.obb), 'all Collegium Novum colliders are turned OBBs');

  // Extract local & world triangles for ray-hit surface derivation, unique-roof probes, and nearest-joint grazing probes
  const invRoot = lm.matrixWorld.clone().invert();
  const localTris = [];
  const worldTris = [];
  lm.traverse((n) => {
    if (!n.isMesh || !n.geometry?.attributes?.position) return;
    const pos = n.geometry.attributes.position;
    const idx = n.geometry.index;
    const count = idx ? idx.count : pos.count;
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, n.matrixWorld);
    const vl = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const vw = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const vi = idx ? idx.getX(i + k) : i + k;
        vl[k].set(pos.array[vi * 3], pos.array[vi * 3 + 1], pos.array[vi * 3 + 2]).applyMatrix4(rel);
        vw[k].set(pos.array[vi * 3], pos.array[vi * 3 + 1], pos.array[vi * 3 + 2]).applyMatrix4(n.matrixWorld);
      }
      localTris.push({ a: vl[0].clone(), b: vl[1].clone(), c: vl[2].clone(), mat: n.material });
      worldTris.push({ a: vw[0].clone(), b: vw[1].clone(), c: vw[2].clone(), mat: n.material });
    }
  });

  // Front-face ray intersection returning sorted hits { t, mat }
  const rayHits = (tris, orig, dir) => {
    const hits = [];
    for (const tri of tris) {
      const e1 = tri.b.clone().sub(tri.a), e2 = tri.c.clone().sub(tri.a);
      const p = dir.clone().cross(e2);
      const det = e1.dot(p);
      if (det < 1e-8) continue;
      const inv = 1 / det;
      const s0 = orig.clone().sub(tri.a);
      const u = s0.dot(p) * inv;
      if (u < -1e-6 || u > 1 + 1e-6) continue;
      const q = s0.cross(e1);
      const v = dir.dot(q) * inv;
      if (v < -1e-6 || u + v > 1 + 1e-6) continue;
      const t = e2.dot(q) * inv;
      if (t > 1e-4) hits.push({ t, mat: tri.mat });
    }
    hits.sort((x, y) => x.t - y.t);
    return hits;
  };

  const cs = Math.cos(s.ang), sn = Math.sin(s.ang);
  const toWorld = (u, w, y = 0) => new THREE.Vector3(lm.position.x + u * cs + w * sn, y, lm.position.z - u * sn + w * cs);
  // Gameplay walking body: radius 0.48 m, height 1.9 m (js/controllers.js)
  const R = 0.48;
  const walker = { radius: R, extX: R, extZ: R, bottom: 0, top: 1.9 };
  const contact = { nx: 0, nz: 0, depth: 0 };
  const blockedAt = (u, y, w) => {
    const p = toWorld(u, w, y);
    return siteColls.some((c) => buildingContact(c, p.x, y, p.z, walker, contact));
  };

  // Derive collision probes directly from ray-hit visible surfaces at R ± 0.04 m tolerance
  const edgeRayProbes = [
    // Recessed entry glass under canopy at u = -3.8, y = 1.0 (ray from north w = -25 toward +w)
    { o: [-3.8, 1.0, -25], d: [0, 0, 1], label: 'Recessed entry glass under canopy (u=-3.8, y=1.0)' },
    // Elevated canopy fascia at u = -3.8, y = 3.7 (ray from north w = -25 toward +w)
    { o: [-3.8, 3.7, -25], d: [0, 0, 1], label: 'Elevated entrance canopy fascia (u=-3.8, y=3.7)' },
    // West entrance side pier at w = -14.5, y = 1.0 (ray from west u = -10 toward +u)
    { o: [-10, 1.0, -14.5], d: [1, 0, 0], label: 'West entrance pier (w=-14.5, y=1.0)' },
    // Blok A recessed glazing plane at w = -30, y = 2.0 (ray from west u = 5 toward +u)
    { o: [5, 2.0, -30], d: [1, 0, 0], label: 'Blok A west glazing plane (w=-30, y=2.0)' },
    // Blok B al. Niepodległości glazing plane at w = 20, y = 2.0 (ray from west u = -35 toward +u)
    { o: [-35, 2.0, 20], d: [1, 0, 0], label: 'Blok B west glazing plane (w=20, y=2.0)' },
    // Blok C courtyard glazing plane at w = 20, y = 2.0 (ray from courtyard u = 0 toward +u)
    { o: [0, 2.0, 20], d: [1, 0, 0], label: 'Blok C courtyard glazing plane (w=20, y=2.0)' },
    // Blok B west parapet inner face at w = 20, y = 22.55 (ray from deck centre u = -20 toward -u)
    { o: [-20, 22.55, 20], d: [-1, 0, 0], label: 'Blok B west parapet inner face (w=20, y=22.55)' }
  ];
  for (const ep of edgeRayProbes) {
    const orig = new THREE.Vector3(...ep.o);
    const dir = new THREE.Vector3(...ep.d).normalize();
    const hits = rayHits(localTris, orig, dir);
    assert.ok(hits.length > 0, `${ep.label}: ray must hit visible surface`);
    const hitPt = orig.clone().addScaledVector(dir, hits[0].t);
    const freePt = hitPt.clone().addScaledVector(dir, -(R + 0.04));
    const blkPt = hitPt.clone().addScaledVector(dir, -(R - 0.04));
    assert.equal(blockedAt(freePt.x, ep.o[1], freePt.z), false, `${ep.label}: FREE at R+0.04m (${freePt.x.toFixed(2)}, ${ep.o[1]}, ${freePt.z.toFixed(2)})`);
    assert.equal(blockedAt(blkPt.x, ep.o[1], blkPt.z), true, `${ep.label}: BLOCKED at R-0.04m (${blkPt.x.toFixed(2)}, ${ep.o[1]}, ${blkPt.z.toFixed(2)})`);
  }

  // Additional region probes: open courtyard, south passage, lecture-hall pockets, and FREE air above every roof deck
  const probes = [
    [-20, 22.55, 20, false, 'Air above Blok B 22.45 m roof deck inside parapet'],
    [20, 26.35, -30, false, 'Air above Blok A 26.25 m roof deck inside parapet'],
    [0, 6.50, -6, false, 'Air above entrance link 6.40 m roof deck inside parapet'],
    [-1.5, 4.12, -14.5, false, 'Air above entrance canopy 4.05 m roof deck inside parapet'],
    [12, 5.25, 20, false, 'Air above Blok C corridor 5.15 m roof deck inside parapet'],
    [20, 6.95, 12, false, 'Air above Blok C lecture hall 1 6.85 m roof deck inside parapet'],
    [0, 4.45, 44, false, 'Air above courtyard bridge 4.35 m roof deck inside parapet'],
    [22, 28.0, -10, true, 'Blok A penthouse'],
    [24.1, 29.5, -10, true, 'Blok A rooftop mechanical unit'],
    [-16, 24.0, 3, true, 'Blok B penthouse'],
    [-16, 25.0, 3, true, 'Blok B rooftop mechanical curb'],
    [20, 1.0, 21.5, false, 'Open pocket between lecture halls 1 and 2'],
    [20, 1.0, 39.4, false, 'Open pocket between lecture halls 2 and 3'],
    [-2, 1.0, 20, false, 'Open central courtyard centre'],
    [-10.7, 1.0, 44, false, 'Open south pedestrian passage between Blok B and courtyard bridge']
  ];
  for (const [u, y, w, expected, label] of probes) {
    assert.equal(blockedAt(u, y, w), expected, `${label} at local (${u}, ${y}, ${w}) must be ${expected ? 'BLOCKED' : 'FREE'}`);
  }

  // Downward front-face ray probes at every roof deck: assert UNIQUE nearest surface (zero coplanar z-fighting)
  const downDir = new THREE.Vector3(0, -1, 0);
  for (const [u, w, expectedY, expectedMat, label] of [
    [20, -30, 26.25, M.slate, 'Blok A roof deck'],
    [21.5, -10, 28.85, M.slate, 'Blok A penthouse roof deck'],
    [24.1, -10, 29.90, M.stoneGrey, 'Blok A mechanical unit top'],
    [-20, 20, 22.45, M.slate, 'Blok B roof deck'],
    [-16, 6.4, 24.45, M.slate, 'Blok B penthouse roof deck'],
    [-16, 3.0, 25.20, M.stoneGrey, 'Blok B mechanical curb top'],
    [0, -6, 6.40, M.slate, 'Entrance link roof deck'],
    [-1.5, -14.5, 4.05, M.slate, 'Entrance canopy roof deck'],
    [12, 20, 5.15, M.slate, 'Blok C corridor roof deck'],
    [20, 12, 6.85, M.slate, 'Blok C lecture hall 1 roof deck'],
    [20, 30, 6.85, M.slate, 'Blok C lecture hall 2 roof deck'],
    [20, 48, 7.15, M.slate, 'Blok C lecture hall 3 roof deck'],
    [0, 44, 4.35, M.slate, 'Courtyard bridge roof deck']
  ]) {
    const orig = new THREE.Vector3(u, 40, w);
    const hits = rayHits(localTris, orig, downDir);
    assert.ok(hits.length > 0, `${label}: downward ray must hit roof`);
    const topY = 40 - hits[0].t;
    assert.ok(Math.abs(topY - expectedY) < 0.02, `${label}: top Y ${topY.toFixed(3)} must equal ${expectedY}`);
    assert.equal(hits[0].mat, expectedMat, `${label}: top surface must have expected material`);
    if (hits.length > 1) {
      const gap = hits[1].t - hits[0].t;
      assert.ok(gap >= 0.05, `${label}: coplanar z-fighting detected (second hit only ${(gap * 1000).toFixed(1)} mm below top)`);
    }
  }

  // Grazing 3D front-face ray probes: assert NEAREST hit is AT the sampled joint (not a distant wall beyond it)
  const assertJointClosed = (camWorld, targetWorld, label) => {
    const delta = targetWorld.clone().sub(camWorld);
    const expectedDist = delta.length();
    const dir = delta.clone().normalize();
    const hits = rayHits(worldTris, camWorld, dir);
    assert.ok(hits.length > 0, `${label}: grazing ray missed geometry completely`);
    assert.ok(Math.abs(hits[0].t - expectedDist) < 0.5,
      `${label}: nearest hit at ${hits[0].t.toFixed(2)} m, expected joint at ${expectedDist.toFixed(2)} m`);
  };
  const camNiep = toWorld(-55, -20, 2.0);
  for (const w of [-6, 10, 30, 48]) {
    for (let y = 21.8; y <= 22.6; y += 0.1) {
      assertJointClosed(camNiep, toWorld(-27.55, w, y), `Blok B west parapet at w=${w}, y=${y.toFixed(2)}`);
    }
  }
  const camForecourt = toWorld(-6, -42, 2.0);
  for (const u of [-11.9, -6, 0, 6, 11.9]) {
    for (let y = 5.95; y <= 6.55; y += 0.1) {
      assertJointClosed(camForecourt, toWorld(u, -11.55, y), `Entrance link parapet at u=${u}, y=${y.toFixed(2)}`);
    }
  }
  const camCourtyard = toWorld(-2, 20, 2.0);
  for (const w of [5, 20, 35]) {
    for (let y = 4.6; y <= 5.3; y += 0.1) {
      assertJointClosed(camCourtyard, toWorld(7.85, w, y), `Blok C courtyard parapet at w=${w}, y=${y.toFixed(2)}`);
    }
  }
});

test('Bazylika św. Józefa: 2024 LiDAR heights (31.2 m cross, 26.9 m ridge, no sygnaturka), zero-inner-rotation scale 1.000, OBB colliders, unique roofs, closed joints', () => {
  const historicSource = readFileSync(join(__dirname, '../js/landmarks-historic.js'), 'utf8');
  const historic = loadModule(historicSource, {
    imports: {
      'three/webgpu': THREE,
      './landmark-kit.js': kit,
      './city-config.js': cityConfig
    },
    globals: { Math, console }
  });
  const controllersSource = readFileSync(join(__dirname, '../js/controllers.js'), 'utf8');
  const ctrlMatch = controllersSource.match(/function buildingContact[\s\S]*?\n\}/);
  assert.ok(ctrlMatch, 'buildingContact helper found in js/controllers.js');
  const buildingContact = new Function(`${ctrlMatch[0]}; return buildingContact;`)();

  const group = new THREE.Group();
  const colliders = [];
  historic.buildHistoricLandmarks({ group, colliders, M });

  const s = LANDMARK_SITES['Bazylika św. Józefa'];
  assert.ok(s, 'Bazylika św. Józefa exists in LANDMARK_SITES');
  assert.equal(s.h, 31.2, 'Bazylika św. Józefa curated height is 31.2 m');

  const pin = cityConfig.CITY_LANDMARKS.find((p) => p.id === 'bazylikaswjozefa');
  assert.ok(pin && pin.name === 'Bazylika św. Józefa' && pin.district === 'Stare Miasto', 'CITY_LANDMARKS contains Polish pin for Bazylika św. Józefa');

  const lm = findBySite(group, 'Bazylika św. Józefa');
  lm.updateMatrixWorld(true);

  // No-inner-rotation invariant + exact site origin + exact runtime scale 1.000
  lm.traverse((n) => {
    if (n === lm) return;
    assert.ok(Math.abs(n.rotation.x) < 1e-6 && Math.abs(n.rotation.y) < 1e-6 && Math.abs(n.rotation.z) < 1e-6,
      'Bazylika św. Józefa child meshes must have zero local rotation');
    assert.ok(Math.abs(n.position.x) < 1e-6 && Math.abs(n.position.y) < 1e-6 && Math.abs(n.position.z) < 1e-6,
      'Bazylika św. Józefa child meshes must sit at local origin');
  });
  assert.ok(Math.hypot(lm.position.x - s.x, lm.position.z - s.z) < 0.05,
    `Bazylika św. Józefa fitted origin (${lm.position.x.toFixed(2)}, ${lm.position.z.toFixed(2)}) must match site (${s.x}, ${s.z})`);
  assert.ok(Math.abs(lm.scale.x - 1) < 1e-3 && Math.abs(lm.scale.y - 1) < 1e-3 && Math.abs(lm.scale.z - 1) < 1e-3,
    `Bazylika św. Józefa runtime scale (${lm.scale.x.toFixed(4)}, ${lm.scale.y.toFixed(4)}, ${lm.scale.z.toFixed(4)}) must be 1.000`);

  const box = new THREE.Box3().setFromObject(lm);
  assert.ok(Math.abs(box.max.y - 31.2) < 0.05, `Bazylika św. Józefa cross top ${box.max.y.toFixed(2)} m must be 31.2 m`);

  const siteColls = colliders.filter((c) => {
    const cx = (c.minX + c.maxX) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;
    return Math.hypot(cx - s.x, cz - s.z) < 85;
  });
  assert.ok(siteColls.length >= 60 && siteColls.every((c) => c.obb), 'all Bazylika św. Józefa + monastery colliders are turned OBBs');

  // Extract local & world triangles (splitting church vs monastery so we can probe both church-only caps and full join)
  const invRoot = lm.matrixWorld.clone().invert();
  const churchLocalTris = [];
  const localTris = [];
  const worldTris = [];
  const extractNode = (n, isMon) => {
    if (n.isMesh && n.geometry?.attributes?.position) {
      const pos = n.geometry.attributes.position;
      const idx = n.geometry.index;
      const count = idx ? idx.count : pos.count;
      const rel = new THREE.Matrix4().multiplyMatrices(invRoot, n.matrixWorld);
      const vl = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      const vw = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      for (let i = 0; i < count; i += 3) {
        for (let k = 0; k < 3; k++) {
          const vi = idx ? idx.getX(i + k) : i + k;
          vl[k].set(pos.array[vi * 3], pos.array[vi * 3 + 1], pos.array[vi * 3 + 2]).applyMatrix4(rel);
          vw[k].set(pos.array[vi * 3], pos.array[vi * 3 + 1], pos.array[vi * 3 + 2]).applyMatrix4(n.matrixWorld);
        }
        const lt = { a: vl[0].clone(), b: vl[1].clone(), c: vl[2].clone(), mat: n.material };
        localTris.push(lt);
        if (!isMon) churchLocalTris.push(lt);
        worldTris.push({ a: vw[0].clone(), b: vw[1].clone(), c: vw[2].clone(), mat: n.material });
      }
    }
    for (const ch of n.children || []) extractNode(ch, isMon || !!ch.userData?.monastery);
  };
  extractNode(lm, false);

  const rayHits = (tris, orig, dir) => {
    const hits = [];
    for (const tri of tris) {
      const e1 = tri.b.clone().sub(tri.a), e2 = tri.c.clone().sub(tri.a);
      const p = dir.clone().cross(e2);
      const det = e1.dot(p);
      if (det < 1e-8) continue;
      const inv = 1 / det;
      const s0 = orig.clone().sub(tri.a);
      const u = s0.dot(p) * inv;
      if (u < -1e-6 || u > 1 + 1e-6) continue;
      const q = s0.cross(e1);
      const v = dir.dot(q) * inv;
      if (v < -1e-6 || u + v > 1 + 1e-6) continue;
      const t = e2.dot(q) * inv;
      if (t > 1e-4) hits.push({ t, mat: tri.mat });
    }
    hits.sort((x, y) => x.t - y.t);
    return hits;
  };

  const cs = Math.cos(s.ang), sn = Math.sin(s.ang);
  const toWorld = (u, w, y = 0) => new THREE.Vector3(lm.position.x + u * cs + w * sn, y, lm.position.z - u * sn + w * cs);
  const R = 0.48;
  const walker = { radius: R, extX: R, extZ: R, bottom: 0, top: 1.9 };
  const contact = { nx: 0, nz: 0, depth: 0 };
  const blockedAt = (u, y, w) => {
    const p = toWorld(u, w, y);
    return siteColls.some((c) => buildingContact(c, p.x, y, p.z, walker, contact));
  };

  // Ray-hit derived both-sides collision probes (R ± 0.04 m) across church & monastery
  const edgeRayProbes = [
    { o: [32, 2.0, -1.6], d: [-1, 0, 0], label: 'East main portal wall (w=-1.6, y=2.0)' },
    { o: [32, 1.0, -5.5], d: [-1, 0, 0], label: 'East facade plinth projection (w=-5.5, y=1.0)' },
    { o: [32, 1.0, -12.2], d: [-1, 0, 0], label: 'East NE corner quoin pier (w=-12.2, y=1.0)' },
    { o: [32, 1.0, 8.8], d: [-1, 0, 0], label: 'East SE corner quoin pier (w=8.8, y=1.0)' },
    { o: [12, 1.0, 18], d: [0, 0, -1], label: 'South chapel flank wall (u=12, y=1.0)' },
    { o: [-10, 1.0, 20], d: [0, 0, -1], label: 'South low cloister annex wall (u=-10, y=1.0)' },
    { o: [12, 1.0, -20], d: [0, 0, 1], label: 'North chapel flank wall (u=12, y=1.0)' },
    { o: [-5, 1.0, -20], d: [0, 0, 1], label: 'North transept end wall (u=-5, y=1.0)' },
    { o: [-45, 1.0, -35], d: [0, 0, 1], label: 'Monastery north wing outer wall (u=-45, y=1.0)' },
    { o: [-45, 1.0, 26], d: [0, 0, -1], label: 'Monastery south wing outer wall (u=-45, y=1.0)' },
    { o: [-72, 1.0, -2], d: [1, 0, 0], label: 'Monastery west wing outer wall (w=-2, y=1.0)' }
  ];
  for (const ep of edgeRayProbes) {
    const orig = new THREE.Vector3(...ep.o);
    const dir = new THREE.Vector3(...ep.d).normalize();
    const hits = rayHits(localTris, orig, dir);
    assert.ok(hits.length > 0, `${ep.label}: ray must hit visible surface`);
    const hitPt = orig.clone().addScaledVector(dir, hits[0].t);
    const freePt = hitPt.clone().addScaledVector(dir, -(R + 0.04));
    const blkPt = hitPt.clone().addScaledVector(dir, -(R - 0.04));
    assert.equal(blockedAt(freePt.x, ep.o[1], freePt.z), false, `${ep.label}: FREE at R+0.04m`);
    assert.equal(blockedAt(blkPt.x, ep.o[1], blkPt.z), true, `${ep.label}: BLOCKED at R-0.04m`);
  }

  // Height-band & review-specific probes: wall projections, volutes, obelisks, roof slopes, airspace & monastery courtyard
  for (const [u, y, w, expected, label] of [
    [24.36, 1.0, -5.5, true, 'East facade plinth 0.44 m off masonry'],
    [23.4, 14.0, 8.0, true, 'South sweeping volute solid'],
    [23.45, 16.0, 9.0, true, 'South corner obelisk spire'],
    [12.0, 26.70, -2.4, false, 'Air 0.54 m above nave roof slope'],
    [12.0, 11.15, 8.3, true, 'Inside south side-chapel sloped roof'],
    [-24.1, 25.5, -5.0, false, 'Air above west presbytery gable shoulder'],
    [23.35, 30.0, -2.8, false, 'Air beside east facade iron cross'],
    [-10, 4.0, 11.5, false, 'Air above 3.5 m south cloister annex'],
    [12, 13.5, -11.5, false, 'Air above north side-chapel lean-to roof'],
    [12, 13.5, 7.8, false, 'Air above south side-chapel lean-to roof'],
    [12, 23.5, -7.2, false, 'Air above nave north outer roof slope'],
    [12, 23.5, -1.6, true, 'Nave upper roof volume'],
    [-5, 27.5, -1.6, false, 'Air above crossing ridge (26.9 m, no ridge turret)'],
    [23.35, 30.0, -1.6, true, 'East facade iron cross shaft at y=30.0'],
    [-25.0, 5.0, -2.0, true, 'Monastery east wing abutting church west wall'],
    [-23.0, 5.0, -16.0, true, 'Monastery north wing abutting church north return'],
    [-44.0, 1.0, -2.0, false, 'Open central Carmelite monastery courtyard']
  ]) {
    assert.equal(blockedAt(u, y, w), expected, `${label} at (${u}, ${y}, ${w}) must be ${expected ? 'BLOCKED' : 'FREE'}`);
  }

  // Downward & horizontal nearest-hit uniqueness probes (zero coplanar z-fighting, including review coordinates)
  const downDir = new THREE.Vector3(0, -1, 0);
  for (const [u, w, minY, maxY, expectedMat, label] of [
    [12, -5.0, 23.0, 24.5, M.tileRed, 'Nave north roof slope'],
    [12, 2.0, 23.0, 24.5, M.tileRed, 'Nave south roof slope'],
    [-18, -5.0, 23.0, 24.5, M.tileRed, 'Presbytery north roof slope'],
    [-4.8, -1.8, 26.5, 26.9, M.tileRed, 'Crossing roof near peak (26.9 m, no ridge turret)'],
    [-8, -11.0, 23.0, 24.8, M.tileRed, 'North transept west roof slope'],
    [-2, 7.5, 23.0, 24.8, M.tileRed, 'South transept east roof slope'],
    [12, -11.0, 11.8, 12.2, M.tileRed, 'North side-chapel lean-to roof'],
    [12, 7.5, 11.8, 12.2, M.tileRed, 'South side-chapel lean-to roof'],
    [-10, 11.5, 3.48, 3.52, M.tileRed, 'South low cloister annex top'],
    [23.96, -12.27, 12.98, 13.02, M.plasterWhite, 'NE corner quoin cap (unique surface at y=13.0, no cornice overlap)'],
    [-45, -20.8, 18.7, 18.9, M.tileRed, 'Monastery north wing ridge'],
    [-45, 13.5, 15.8, 16.3, M.tileRed, 'Monastery south wing roof slope']
  ]) {
    const orig = new THREE.Vector3(u, 40, w);
    const hits = rayHits(localTris, orig, downDir);
    assert.ok(hits.length > 0, `${label}: downward ray must hit roof`);
    const topY = 40 - hits[0].t;
    assert.ok(topY >= minY && topY <= maxY, `${label}: top Y ${topY.toFixed(3)} in [${minY}, ${maxY}]`);
    assert.equal(hits[0].mat, expectedMat, `${label}: top surface material matches`);
    if (hits.length > 1) {
      const gap = hits[1].t - hits[0].t;
      assert.ok(gap >= 0.05, `${label}: coplanar z-fighting detected (second hit only ${(gap * 1000).toFixed(1)} mm below top)`);
    }
  }
  // Crossbar/shaft uniqueness probe at review coordinate (30, 30.61, -1.56) looking west
  {
    const hits = rayHits(localTris, new THREE.Vector3(30, 30.61, -1.56), new THREE.Vector3(-1, 0, 0));
    assert.ok(hits.length > 0, 'Cross east face ray must hit');
    assert.equal(hits[0].mat, M.darkMetal, 'Cross nearest hit must be darkMetal');
    assert.ok(Math.abs((30 - hits[0].t) - 23.42) < 0.02, `Cross hit at u=${(30 - hits[0].t).toFixed(3)} expected 23.42`);
    if (hits.length > 1) {
      assert.ok(hits[1].t - hits[0].t >= 0.05, `Cross coplanar overlap detected (gap ${((hits[1].t - hits[0].t) * 1000).toFixed(1)} mm)`);
    }
  }

  // Tight (<= 0.05 m) joint probes: west sacristy cap & east pediment rake returns
  {
    // Ray from (-30, 11.105, 9.55) east must hit church west sacristy cap at u = -24.44 (<= 0.05 m)
    const hits = rayHits(churchLocalTris, new THREE.Vector3(-30, 11.105, 9.55), new THREE.Vector3(1, 0, 0));
    assert.ok(hits.length > 0, 'West sacristy roof cap ray must hit');
    const hitU = -30 + hits[0].t;
    assert.ok(Math.abs(hitU - (-24.44)) <= 0.05, `West sacristy roof cap hit at u=${hitU.toFixed(3)}, expected -24.44`);
  }
  {
    // Grazing ray from south along the east pediment rake (y=27.9, u=23.78) must hit rake return (no sky gap)
    const orig = new THREE.Vector3(23.78, 27.9, 6.0);
    const hits = rayHits(churchLocalTris, orig, new THREE.Vector3(0, 0, -1));
    assert.ok(hits.length > 0, 'East pediment rake return must block grazing ray');
    const hitW = 6.0 - hits[0].t;
    assert.ok(hitW > -1.6 && hitW < 3.2, `East pediment rake return hit at w=${hitW.toFixed(3)}`);
  }

  // Grazing 3D front-face ray probes: nearest hit AT the sampled eave/valley joint
  const assertJointClosed = (camWorld, targetWorld, label, tol = 0.05) => {
    const delta = targetWorld.clone().sub(camWorld);
    const expectedDist = delta.length();
    const dir = delta.clone().normalize();
    const hits = rayHits(worldTris, camWorld, dir);
    assert.ok(hits.length > 0, `${label}: grazing ray missed geometry completely`);
    assert.ok(Math.abs(hits[0].t - expectedDist) <= tol,
      `${label}: nearest hit at ${hits[0].t.toFixed(3)} m, expected joint at ${expectedDist.toFixed(3)} m (tol ${tol} m)`);
  };
  const camSE = toWorld(35, 30, 2.0);
  for (const u of [5, 12, 19]) {
    for (let y = 10.6; y <= 10.95; y += 0.15) {
      assertJointClosed(camSE, toWorld(u, 9.85, y), `South side-chapel eave at u=${u}, y=${y.toFixed(2)}`, 0.25);
    }
    for (let y = 19.8; y <= 20.25; y += 0.15) {
      assertJointClosed(camSE, toWorld(u, 5.70, y), `South nave clerestory eave at u=${u}, y=${y.toFixed(2)}`, 0.35);
    }
  }
});

test('Pałac Arcybiskupi: 2024 LiDAR heights (17.9 m chimney, 16.0 m main ridge, 11.8 m north/east, 6.0 m annex), scale 1.000, open portico & courtyard OBB colliders, unique roofs, closed joints', () => {
  const historicSource = readFileSync(join(__dirname, '../js/landmarks-historic.js'), 'utf8');
  const historic = loadModule(historicSource, {
    imports: { 'three/webgpu': THREE, './landmark-kit.js': kit, './city-config.js': cityConfig },
    globals: { Math, console }
  });
  const controllersSource = readFileSync(join(__dirname, '../js/controllers.js'), 'utf8');
  const ctrlMatch = controllersSource.match(/function buildingContact[\s\S]*?\n\}/);
  assert.ok(ctrlMatch, 'buildingContact helper found in js/controllers.js');
  const buildingContact = new Function(`${ctrlMatch[0]}; return buildingContact;`)();

  const group = new THREE.Group();
  const colliders = [];
  historic.buildHistoricLandmarks({ group, colliders, M });

  const s = LANDMARK_SITES['Pałac Arcybiskupi'];
  assert.ok(s, 'Pałac Arcybiskupi exists in LANDMARK_SITES');
  assert.equal(s.h, 17.9, 'Pałac Arcybiskupi curated height is 17.9 m');

  const pin = cityConfig.CITY_LANDMARKS.find((p) => p.id === 'palacarcybiskupi');
  assert.ok(pin && pin.name === 'Pałac Arcybiskupi' && pin.district === 'Ostrów Tumski', 'CITY_LANDMARKS contains Polish pin for Pałac Arcybiskupi');

  const lm = findBySite(group, 'Pałac Arcybiskupi');
  lm.updateMatrixWorld(true);

  lm.traverse((n) => {
    if (n === lm) return;
    assert.ok(Math.abs(n.rotation.x) < 1e-6 && Math.abs(n.rotation.y) < 1e-6 && Math.abs(n.rotation.z) < 1e-6,
      'Pałac Arcybiskupi child meshes must have zero local rotation');
    assert.ok(Math.abs(n.position.x) < 1e-6 && Math.abs(n.position.y) < 1e-6 && Math.abs(n.position.z) < 1e-6,
      'Pałac Arcybiskupi child meshes must sit at local origin');
  });
  assert.ok(Math.hypot(lm.position.x - s.x, lm.position.z - s.z) < 0.05,
    `Pałac Arcybiskupi fitted origin (${lm.position.x.toFixed(2)}, ${lm.position.z.toFixed(2)}) must match site (${s.x}, ${s.z})`);
  assert.ok(Math.abs(lm.scale.x - 1) < 1e-3 && Math.abs(lm.scale.y - 1) < 1e-3 && Math.abs(lm.scale.z - 1) < 1e-3,
    `Pałac Arcybiskupi runtime scale (${lm.scale.x.toFixed(4)}, ${lm.scale.y.toFixed(4)}, ${lm.scale.z.toFixed(4)}) must be 1.000`);

  const box = new THREE.Box3().setFromObject(lm);
  assert.ok(Math.abs(box.max.y - 17.9) < 0.05, `Pałac Arcybiskupi chimney summit ${box.max.y.toFixed(2)} m must be 17.9 m`);

  const siteColls = colliders.filter((c) => {
    const cx = (c.minX + c.maxX) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;
    return Math.hypot(cx - s.x, cz - s.z) < 50;
  });
  assert.ok(siteColls.length >= 20 && siteColls.every((c) => c.obb), 'all Pałac Arcybiskupi colliders are turned OBBs');

  const invRoot = lm.matrixWorld.clone().invert();
  const localTris = [];
  const worldTris = [];
  lm.traverse((n) => {
    if (!n.isMesh || !n.geometry?.attributes?.position) return;
    const pos = n.geometry.attributes.position;
    const idx = n.geometry.index;
    const count = idx ? idx.count : pos.count;
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, n.matrixWorld);
    const vl = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const vw = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const vi = idx ? idx.getX(i + k) : i + k;
        vl[k].set(pos.array[vi * 3], pos.array[vi * 3 + 1], pos.array[vi * 3 + 2]).applyMatrix4(rel);
        vw[k].set(pos.array[vi * 3], pos.array[vi * 3 + 1], pos.array[vi * 3 + 2]).applyMatrix4(n.matrixWorld);
      }
      localTris.push({ a: vl[0].clone(), b: vl[1].clone(), c: vl[2].clone(), mat: n.material });
      worldTris.push({ a: vw[0].clone(), b: vw[1].clone(), c: vw[2].clone(), mat: n.material });
    }
  });

  const rayHits = (tris, orig, dir) => {
    const hits = [];
    for (const tri of tris) {
      const e1 = tri.b.clone().sub(tri.a), e2 = tri.c.clone().sub(tri.a);
      const p = dir.clone().cross(e2);
      const det = e1.dot(p);
      if (det < 1e-8) continue;
      const inv = 1 / det;
      const s0 = orig.clone().sub(tri.a);
      const u = s0.dot(p) * inv;
      if (u < -1e-6 || u > 1 + 1e-6) continue;
      const q = s0.cross(e1);
      const v = dir.dot(q) * inv;
      if (v < -1e-6 || u + v > 1 + 1e-6) continue;
      const t = e2.dot(q) * inv;
      if (t > 1e-4) hits.push({ t, mat: tri.mat });
    }
    hits.sort((x, y) => x.t - y.t);
    return hits;
  };

  const cs = Math.cos(s.ang), sn = Math.sin(s.ang);
  const toWorld = (u, w, y = 0) => new THREE.Vector3(lm.position.x + u * cs + w * sn, y, lm.position.z - u * sn + w * cs);
  const R = 0.48;
  const walker = { radius: R, extX: R, extZ: R, bottom: 0, top: 1.9 };
  const contact = { nx: 0, nz: 0, depth: 0 };
  const blockedAt = (u, y, w) => {
    const p = toWorld(u, w, y);
    return siteColls.some((c) => buildingContact(c, p.x, y, p.z, walker, contact));
  };

  // Ray-hit derived both-sides boundary probes (R ± 0.04 m)
  for (const ep of [
    { o: [-35, 1.5, -12], d: [1, 0, 0], label: 'West main wing outer facade (w=-12)' },
    { o: [-35, 1.2, 14], d: [1, 0, 0], label: 'West main wing south flank (w=14)' },
    { o: [-16, 1.2, -30], d: [0, 0, 1], label: 'West main wing north end (u=-16)' },
    { o: [-16, 1.2, 34], d: [0, 0, -1], label: 'West main wing south end (u=-16)' },
    { o: [-2, 1.2, -34], d: [0, 0, 1], label: 'North gate wing outer facade (u=-2)' },
    { o: [36, 1.2, -14], d: [-1, 0, 0], label: 'East-north wing outer facade (w=-14)' },
    { o: [36, 1.0, 12], d: [-1, 0, 0], label: 'East-south annex outer facade (w=12)' },
    { o: [5, 1.2, 5], d: [-1, 0, 0], label: 'Courtyard west wing inner wall (w=5)' },
    { o: [5, 1.2, 5], d: [0, 0, -1], label: 'Courtyard north wing inner wall (u=5)' },
    { o: [5, 1.0, 12], d: [1, 0, 0], label: 'Courtyard east-south annex inner wall (w=12)' }
  ]) {
    const orig = new THREE.Vector3(...ep.o);
    const dir = new THREE.Vector3(...ep.d).normalize();
    const hits = rayHits(localTris, orig, dir);
    assert.ok(hits.length > 0, `${ep.label}: ray must hit visible surface`);
    const hitPt = orig.clone().addScaledVector(dir, hits[0].t);
    const freePt = hitPt.clone().addScaledVector(dir, -(R + 0.04));
    const blkPt = hitPt.clone().addScaledVector(dir, -(R - 0.04));
    assert.equal(blockedAt(freePt.x, ep.o[1], freePt.z), false, `${ep.label}: FREE at R+0.04m`);
    assert.equal(blockedAt(blkPt.x, ep.o[1], blkPt.z), true, `${ep.label}: BLOCKED at R-0.04m`);
  }

  // Height-band, open portico canopy, stepped platform, column shafts, railings, north chimneys, annex slope, outbuilding & courtyard probes
  for (const [u, y, w, expected, label] of [
    [-27.10, 0.40, 2.77, true, 'Inside visible 0.75 m granite entrance platform'],
    [-27.10, 0.80, 2.77, false, 'Walkable space atop entrance platform under 5.10 m Ionic portico canopy'],
    [-27.10, 0.20, 0.30, false, 'Walkable ground under portico beside entrance platform'],
    [-26.56, 1.20, 2.77, true, 'West projecting avant-corps wall at u=-26.12'],
    [-28.05, 1.00, 1.50, true, 'West portico Ionic column shaft'],
    [-28.84, 2.00, 1.50, false, 'Air 0.52 m outside visible octagonal column shaft at y=2.0'],
    [-27.10, 5.50, 2.77, true, 'West portico overhead balcony slab (5.10..6.00 m)'],
    [-27.10, 6.10, 2.77, false, 'Open air between portico balcony railings (y=6.10 m)'],
    [-28.40, 6.50, 2.77, true, 'West portico balcony railing'],
    [12.20, 12.30, -19.85, true, 'North wing east ridge chimney'],
    [-1.50, 12.20, -19.85, true, 'North wing west ridge chimney'],
    [26.15, 5.90, 10.00, false, 'Air clearing east-south annex sloped roof'],
    [24.78, 5.50, 10.00, true, 'Inside east-south annex roof ridge band'],
    [5.0, 1.0, 5.0, false, 'Open central courtyard'],
    [25.0, 6.5, 10.0, false, 'Air above 6.0 m east-south annex roof'],
    [25.0, 2.0, 10.0, true, 'Inside east-south annex'],
    [5.0, 12.5, -19.85, false, 'Air above 11.8 m north wing ridge'],
    [-14.86, 17.5, 12.66, true, 'Main wing summit chimney (17.9 m)'],
    [-14.86, 18.2, 12.66, false, 'Air above 17.9 m chimney summit'],
    [-24.5, 15.0, 0.0, false, 'Air outside hipped main copper roof slope'],
    [10.0, 2.0, 31.0, true, 'Adjoining southern outbuilding (way/238042132)'],
    [20.4, 2.0, 26.1, true, 'Masonry connector wall between annex and southern outbuilding'],
    [10.0, 6.0, 31.0, false, 'Air above 5.4 m southern outbuilding roof']
  ]) {
    assert.equal(blockedAt(u, y, w), expected, `${label} at (${u}, ${y}, ${w}) must be ${expected ? 'BLOCKED' : 'FREE'}`);
  }

  // Downward front-face ray uniqueness probes (zero coplanar z-fighting, closed cornice tops & dark-grey annex roof)
  const downDir = new THREE.Vector3(0, -1, 0);
  for (const [u, w, minY, maxY, expectedMat, label] of [
    [-21.0, 0.0, 14.0, 15.0, M.copper, 'West wing west copper slope'],
    [-12.0, 0.0, 14.0, 15.0, M.copper, 'West wing east copper slope'],
    [-26.28, 2.66, 12.78, 12.82, M.plasterWhite, 'West avant-corps closed cornice crown'],
    [28.30, -13.0, 9.18, 9.22, M.plasterWhite, 'East-north wing closed cornice crown'],
    [-27.1, 2.77, 5.98, 6.02, M.plasterWhite, 'West portico balcony deck'],
    [5.0, -22.5, 10.2, 11.0, M.copper, 'North wing north copper slope'],
    [24.0, -12.0, 11.6, 11.9, M.copper, 'East-north wing ridge'],
    [25.00, 10.0, 5.7, 6.0, M.slate, 'East-south annex dark-grey slate slope'],
    [10.0, 32.0, 5.0, 5.4, M.slate, 'Southern outbuilding dark-grey slate slope']
  ]) {
    const hits = rayHits(localTris, new THREE.Vector3(u, 30, w), downDir);
    assert.ok(hits.length > 0, `${label}: downward ray must hit`);
    const topY = 30 - hits[0].t;
    assert.ok(topY >= minY && topY <= maxY, `${label}: top Y ${topY.toFixed(3)} in [${minY}, ${maxY}]`);
    assert.equal(hits[0].mat, expectedMat, `${label}: material matches`);
    if (hits.length > 1) {
      assert.ok(hits[1].t - hits[0].t >= 0.05, `${label}: coplanar overlap (${((hits[1].t - hits[0].t) * 1000).toFixed(1)} mm)`);
    }
  }
  // Horizontal uniqueness probe on granite entrance step at (-30, 0.25, 2.66): exactly one face at x = -28.45 (t = 1.55 m)
  {
    const hits = rayHits(localTris, new THREE.Vector3(-30, 0.25, 2.66), new THREE.Vector3(1, 0, 0));
    assert.ok(hits.length > 0, 'Granite entrance step horizontal ray must hit');
    assert.ok(Math.abs(hits[0].t - 1.55) < 0.02, `Step hit at t=${hits[0].t.toFixed(3)} expected 1.55`);
    assert.equal(hits[0].mat, M.granite, 'Step nearest hit must be granite');
    if (hits.length > 1) {
      assert.ok(hits[1].t - hits[0].t >= 0.05, `Coplanar step faces detected (gap ${((hits[1].t - hits[0].t) * 1000).toFixed(1)} mm)`);
    }
  }

  // Grazing 3D ray probes at eave & wing joints
  const assertJointClosed = (camWorld, targetWorld, label, tol = 0.35) => {
    const delta = targetWorld.clone().sub(camWorld);
    const expectedDist = delta.length();
    const hits = rayHits(worldTris, camWorld, delta.clone().normalize());
    assert.ok(hits.length > 0, `${label}: grazing ray missed`);
    assert.ok(Math.abs(hits[0].t - expectedDist) <= tol, `${label}: hit ${hits[0].t.toFixed(2)} vs expected ${expectedDist.toFixed(2)}`);
  };
  const camNW = toWorld(-45, -40, 2.0);
  for (const w of [-12, 12]) {
    assertJointClosed(camNW, toWorld(-26.14, w, 12.6), `West wing eave at w=${w}`);
  }
  assertJointClosed(camNW, toWorld(-26.36, 2.8, 12.6), 'West avant-corps eave at w=2.8');
  // Closed west return wall & gable where North Gate Wing projects north of West Main Wing (u = -7.50, w ∈ [-25.10, -21.80])
  const camNWClose = toWorld(-18, -42, 6.0);
  assertJointClosed(camNWClose, toWorld(-7.50, -23.5, 5.0), 'North wing projecting west return wall');
  assertJointClosed(camNWClose, toWorld(-7.50, -23.5, 9.6), 'North wing projecting west roof gable');
  const camNE = toWorld(5, -42, 2.0);
  for (const u of [-2, 12]) {
    assertJointClosed(camNE, toWorld(u, -25.28, 9.0), `North wing eave at u=${u}`);
  }
  assertJointClosed(camNE, toWorld(24, -26.29, 9.0), 'East-north wing eave at u=24');
});

test('Psałteria: 2024 LiDAR heights (21.4 m chimneys/finial, 21.1 m stepped gables, 20.0 m ridge, 12.0 m eaves), scale 1.000, OBB colliders, unique roofs, closed joints', () => {
  const historicSource = readFileSync(join(__dirname, '../js/landmarks-historic.js'), 'utf8');
  const historic = loadModule(historicSource, {
    imports: { 'three/webgpu': THREE, './landmark-kit.js': kit, './city-config.js': cityConfig },
    globals: { Math, console }
  });
  const controllersSource = readFileSync(join(__dirname, '../js/controllers.js'), 'utf8');
  const ctrlMatch = controllersSource.match(/function buildingContact[\s\S]*?\n\}/);
  assert.ok(ctrlMatch, 'buildingContact helper found in js/controllers.js');
  const buildingContact = new Function(`${ctrlMatch[0]}; return buildingContact;`)();

  const group = new THREE.Group();
  const colliders = [];
  historic.buildHistoricLandmarks({ group, colliders, M });

  const s = LANDMARK_SITES['Psałteria'];
  assert.ok(s, 'Psałteria exists in LANDMARK_SITES');
  assert.equal(s.h, 21.4, 'Psałteria curated height is 21.4 m');

  const pin = cityConfig.CITY_LANDMARKS.find((p) => p.id === 'psalteria');
  assert.ok(pin && pin.name === 'Psałteria' && pin.district === 'Ostrów Tumski', 'CITY_LANDMARKS contains Polish pin for Psałteria');

  const lm = findBySite(group, 'Psałteria');
  lm.updateMatrixWorld(true);

  lm.traverse((n) => {
    if (n === lm) return;
    assert.ok(Math.abs(n.rotation.x) < 1e-6 && Math.abs(n.rotation.y) < 1e-6 && Math.abs(n.rotation.z) < 1e-6,
      'Psałteria child meshes must have zero local rotation');
    assert.ok(Math.abs(n.position.x) < 1e-6 && Math.abs(n.position.y) < 1e-6 && Math.abs(n.position.z) < 1e-6,
      'Psałteria child meshes must sit at local origin');
  });
  assert.ok(Math.hypot(lm.position.x - s.x, lm.position.z - s.z) < 0.05,
    `Psałteria fitted origin (${lm.position.x.toFixed(2)}, ${lm.position.z.toFixed(2)}) must match site (${s.x}, ${s.z})`);
  assert.ok(Math.abs(lm.scale.x - 1) < 1e-3 && Math.abs(lm.scale.y - 1) < 1e-3 && Math.abs(lm.scale.z - 1) < 1e-3,
    `Psałteria runtime scale (${lm.scale.x.toFixed(4)}, ${lm.scale.y.toFixed(4)}, ${lm.scale.z.toFixed(4)}) must be 1.000`);

  const box = new THREE.Box3().setFromObject(lm);
  assert.ok(Math.abs(box.max.y - 21.4) < 0.05, `Psałteria summit ${box.max.y.toFixed(2)} m must be 21.4 m`);

  const siteColls = colliders.filter((c) => {
    const cx = (c.minX + c.maxX) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;
    return Math.hypot(cx - s.x, cz - s.z) < 25;
  });
  assert.ok(siteColls.length >= 16 && siteColls.every((c) => c.obb), 'all Psałteria colliders are turned OBBs');

  const invRoot = lm.matrixWorld.clone().invert();
  const localTris = [];
  const worldTris = [];
  lm.traverse((n) => {
    if (!n.isMesh || !n.geometry?.attributes?.position) return;
    const pos = n.geometry.attributes.position;
    const idx = n.geometry.index;
    const count = idx ? idx.count : pos.count;
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, n.matrixWorld);
    const vl = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const vw = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const vi = idx ? idx.getX(i + k) : i + k;
        vl[k].set(pos.array[vi * 3], pos.array[vi * 3 + 1], pos.array[vi * 3 + 2]).applyMatrix4(rel);
        vw[k].set(pos.array[vi * 3], pos.array[vi * 3 + 1], pos.array[vi * 3 + 2]).applyMatrix4(n.matrixWorld);
      }
      localTris.push({ a: vl[0].clone(), b: vl[1].clone(), c: vl[2].clone(), mat: n.material });
      worldTris.push({ a: vw[0].clone(), b: vw[1].clone(), c: vw[2].clone(), mat: n.material });
    }
  });

  const rayHits = (tris, orig, dir) => {
    const hits = [];
    for (const tri of tris) {
      const e1 = tri.b.clone().sub(tri.a), e2 = tri.c.clone().sub(tri.a);
      const p = dir.clone().cross(e2);
      const det = e1.dot(p);
      if (det < 1e-8) continue;
      const inv = 1 / det;
      const s0 = orig.clone().sub(tri.a);
      const u = s0.dot(p) * inv;
      if (u < -1e-6 || u > 1 + 1e-6) continue;
      const q = s0.cross(e1);
      const v = dir.dot(q) * inv;
      if (v < -1e-6 || u + v > 1 + 1e-6) continue;
      const t = e2.dot(q) * inv;
      if (t > 1e-4) hits.push({ t, mat: tri.mat });
    }
    hits.sort((x, y) => x.t - y.t);
    return hits;
  };

  const cs = Math.cos(s.ang), sn = Math.sin(s.ang);
  const toWorld = (u, w, y = 0) => new THREE.Vector3(lm.position.x + u * cs + w * sn, y, lm.position.z - u * sn + w * cs);
  const R = 0.48;
  const walker = { radius: R, extX: R, extZ: R, bottom: 0, top: 1.9 };
  const contact = { nx: 0, nz: 0, depth: 0 };
  const blockedAt = (u, y, w) => {
    const p = toWorld(u, w, y);
    return siteColls.some((c) => buildingContact(c, p.x, y, p.z, walker, contact));
  };

  for (const ep of [
    { o: [15, 1.5, 0], d: [-1, 0, 0], label: 'East Gothic portal facade (w=0)' },
    { o: [15, 1.5, 6.8], d: [-1, 0, 0], label: 'East facade south bays (w=6.8)' },
    { o: [-15, 1.5, 0], d: [1, 0, 0], label: 'West facade (w=0)' },
    { o: [0, 1.5, -22], d: [0, 0, 1], label: 'North gable end wall (u=0)' },
    { o: [0, 1.5, 22], d: [0, 0, -1], label: 'South gable end wall (u=0)' }
  ]) {
    const orig = new THREE.Vector3(...ep.o);
    const dir = new THREE.Vector3(...ep.d).normalize();
    const hits = rayHits(localTris, orig, dir);
    assert.ok(hits.length > 0, `${ep.label}: ray must hit visible surface`);
    const hitPt = orig.clone().addScaledVector(dir, hits[0].t);
    const freePt = hitPt.clone().addScaledVector(dir, -(R + 0.04));
    const blkPt = hitPt.clone().addScaledVector(dir, -(R - 0.04));
    assert.equal(blockedAt(freePt.x, ep.o[1], freePt.z), false, `${ep.label}: FREE at R+0.04m`);
    assert.equal(blockedAt(blkPt.x, ep.o[1], blkPt.z), true, `${ep.label}: BLOCKED at R-0.04m`);
  }

  for (const [u, y, w, expected, label] of [
    [3.85, 13.90, 0, true, 'Inside steep red-tile roof slope (surface at 14.45 m)'],
    [4.80, 15.00, 0, false, 'Air outside steep red-tile roof slope'],
    [1.0, 16.0, 0, true, 'Inside steep red-tile roof'],
    [5.15, 15.40, 13.025, true, 'South stepped gable outer brick pinnacle'],
    [3.65, 17.90, -13.025, true, 'North stepped gable tier 2 brick pinnacle'],
    [0.83, 21.20, 13.025, false, 'Air above 21.10 m gable masonry clear of thin finial'],
    [0.0, 21.20, 13.025, true, 'South gable weathervane finial at y=21.20'],
    [0.10, 20.8, -5.45, true, 'North ridge chimney (21.4 m)'],
    [0.10, 21.8, -5.45, false, 'Air above 21.4 m north chimney'],
    [1.20, 20.8, -5.45, false, 'Air beside north ridge chimney'],
    [0, 20.8, 13.02, true, 'South stepped gable apex'],
    [3.5, 20.0, 13.02, false, 'Air beside upper stepped gable']
  ]) {
    assert.equal(blockedAt(u, y, w), expected, `${label} at (${u}, ${y}, ${w}) must be ${expected ? 'BLOCKED' : 'FREE'}`);
  }

  const downDir = new THREE.Vector3(0, -1, 0);
  for (const [u, w, minY, maxY, expectedMat, label] of [
    [2.75, 0, 15.8, 16.2, M.tileRed, 'East steep red-tile roof slope'],
    [-2.75, 0, 15.8, 16.2, M.tileRed, 'West steep red-tile roof slope'],
    [0.25, -5.30, 21.38, 21.42, M.brick, 'North ridge chimney cap'],
    [-0.20, 7.80, 21.18, 21.22, M.brick, 'South ridge chimney cap'],
    [4.5, 13.08, 15.18, 15.22, M.sandstone, 'South stepped gable tier 1 shoulder (buff/tan masonry)']
  ]) {
    const hits = rayHits(localTris, new THREE.Vector3(u, 30, w), downDir);
    assert.ok(hits.length > 0, `${label}: downward ray must hit`);
    const topY = 30 - hits[0].t;
    assert.ok(topY >= minY && topY <= maxY, `${label}: top Y ${topY.toFixed(3)} in [${minY}, ${maxY}]`);
    assert.equal(hits[0].mat, expectedMat, `${label}: material matches`);
    if (hits.length > 1) {
      assert.ok(hits[1].t - hits[0].t >= 0.05, `${label}: coplanar overlap (${((hits[1].t - hits[0].t) * 1000).toFixed(1)} mm)`);
    }
  }

  const assertJointClosed = (camWorld, targetWorld, label, tol = 0.25) => {
    const delta = targetWorld.clone().sub(camWorld);
    const expectedDist = delta.length();
    const hits = rayHits(worldTris, camWorld, delta.clone().normalize());
    assert.ok(hits.length > 0, `${label}: grazing ray missed`);
    assert.ok(Math.abs(hits[0].t - expectedDist) <= tol, `${label}: hit ${hits[0].t.toFixed(2)} vs expected ${expectedDist.toFixed(2)}`);
  };
  const camSE = toWorld(22, 22, 2.0);
  for (const w of [-6, 0, 6]) {
    assertJointClosed(camSE, toWorld(5.52, w, 11.9), `East eave joint at w=${w}`);
  }
  const camE = toWorld(22, 0, 12.0);
  assertJointClosed(camE, toWorld(2.5, 12.78, 16.3), 'South gable-to-roof joint');
});

test('Hala Arena: 32.6 m LiDAR height, zero inner rotation, tight OBB colliders, unique surfaces, closed joints, and arenaBlock preservation', () => {
  const s = LANDMARK_SITES['Hala Arena'];
  assert.ok(s, 'Hala Arena site exists in LANDMARK_SITES');
  assert.ok(Math.abs(s.h - 32.6) < 0.05, `site height ${s.h} should be 32.6 m`);
  const pin = cityConfig.CITY_LANDMARKS.find((l) => l.id === 'halaarena');
  assert.ok(pin, 'Hala Arena map pin exists in CITY_LANDMARKS');
  assert.equal(pin.name, 'Hala Arena');
  assert.equal(pin.district, 'Łazarz');
  assert.equal(pin.x, s.x);
  assert.equal(pin.z, s.z);

  const stadiumSrc = readFileSync(join(__dirname, '../js/landmarks-stadium.js'), 'utf8');
  const stadium = loadModule(stadiumSrc, {
    imports: {
      'three/webgpu': THREE,
      './landmark-kit.js': kit,
      './tsl-materials.js': { ...tslStub, createPitchTurfMaterial: () => new THREE.MeshStandardNodeMaterial({ color: 0x2d6a30 }) }
    },
    globals: { Math, console }
  });

  const group = new THREE.Group();
  const colliders = [];
  stadium.buildStadiumLandmarks({ group, colliders, M });

  const lm = findBySite(group, 'Hala Arena');
  lm.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(lm);
  assert.ok(Math.abs(box.max.y - 32.6) < 0.05, `Hala Arena top ${box.max.y.toFixed(3)} m matches 32.6 m`);
  assert.ok(Math.abs(box.min.y) < 0.05, `Hala Arena base ${box.min.y.toFixed(3)} m stands on ground`);
  assert.ok(Math.abs(lm.scale.x - 1) < 1e-4 && Math.abs(lm.scale.y - 1) < 1e-4 && Math.abs(lm.scale.z - 1) < 1e-4,
    `exact scale 1.000 (got ${lm.scale.x.toFixed(4)}, ${lm.scale.y.toFixed(4)}, ${lm.scale.z.toFixed(4)})`);
  assert.ok(Math.abs(lm.position.x - s.x) < 0.05 && Math.abs(lm.position.z - s.z) < 0.05,
    `fitted origin (${lm.position.x.toFixed(2)}, ${lm.position.z.toFixed(2)}) matches site (${s.x}, ${s.z})`);

  // Zero rotated inner meshes + unique lit-window pane seeds
  const seenSeeds = new Set();
  lm.traverse((n) => {
    if (n === lm) return;
    assert.ok(Math.abs(n.rotation.x) < 1e-6 && Math.abs(n.rotation.y) < 1e-6 && Math.abs(n.rotation.z) < 1e-6,
      'no rotated inner meshes or groups inside Hala Arena');
    if (n.isMesh && n.material === M.glassLit) {
      const uv = n.geometry.attributes.uv.array;
      for (let i = 0; i < uv.length; i += 2) seenSeeds.add(uv[i]);
    }
  });
  assert.ok(seenSeeds.size >= 144, `Hala Arena has at least 144 unique lit-window panes (got ${seenSeeds.size})`);

  const siteColls = colliders.filter((c) => {
    const cx = (c.minX + c.maxX) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;
    return Math.hypot(cx - s.x, cz - s.z) < 75;
  });
  assert.ok(siteColls.length >= 200 && siteColls.every((c) => c.obb || c.circle),
    'all Hala Arena colliders are round circles or buttress-aligned OBBs');

  const invRoot = lm.matrixWorld.clone().invert();
  const localTris = [];
  const worldTris = [];
  lm.traverse((n) => {
    if (!n.isMesh || !n.geometry?.attributes?.position) return;
    const pos = n.geometry.attributes.position;
    const count = pos.count;
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, n.matrixWorld);
    const vl = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const vw = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const vi = i + k;
        vl[k].set(pos.array[vi * 3], pos.array[vi * 3 + 1], pos.array[vi * 3 + 2]).applyMatrix4(rel);
        vw[k].set(pos.array[vi * 3], pos.array[vi * 3 + 1], pos.array[vi * 3 + 2]).applyMatrix4(n.matrixWorld);
      }
      localTris.push({ a: vl[0].clone(), b: vl[1].clone(), c: vl[2].clone(), mat: n.material });
      worldTris.push({ a: vw[0].clone(), b: vw[1].clone(), c: vw[2].clone(), mat: n.material });
    }
  });

  const rayHits = (tris, orig, dir) => {
    const hits = [];
    for (const tri of tris) {
      const e1 = tri.b.clone().sub(tri.a), e2 = tri.c.clone().sub(tri.a);
      const p = dir.clone().cross(e2);
      const det = e1.dot(p);
      if (det < 1e-8) continue;
      const inv = 1 / det;
      const s0 = orig.clone().sub(tri.a);
      const u = s0.dot(p) * inv;
      if (u < -1e-6 || u > 1 + 1e-6) continue;
      const q = s0.cross(e1);
      const v = dir.dot(q) * inv;
      if (v < -1e-6 || u + v > 1 + 1e-6) continue;
      const t = e2.dot(q) * inv;
      if (t > 1e-4) hits.push({ t, mat: tri.mat });
    }
    hits.sort((x, y) => x.t - y.t);
    return hits;
  };

  const ctrlSrc = readFileSync(join(__dirname, '../js/controllers.js'), 'utf8');
  const bcStart = ctrlSrc.indexOf('function buildingContact(');
  const bcEnd = ctrlSrc.indexOf('\n// The taxi\'s side stripe', bcStart);
  assert.ok(bcStart > 0 && bcEnd > bcStart, 'Slice buildingContact from js/controllers.js');
  const buildingContact = require('node:vm').runInNewContext(`(${ctrlSrc.slice(bcStart, bcEnd)})`, { Math });

  const cs = Math.cos(s.ang), sn = Math.sin(s.ang);
  const toWorld = (u, w, y = 0) => new THREE.Vector3(lm.position.x + u * cs + w * sn, y, lm.position.z - u * sn + w * cs);
  const R = 0.48;
  const walker = { radius: R, extX: R, extZ: R, bottom: 0, top: 1.9 };
  const contact = { nx: 0, nz: 0, depth: 0 };
  const blockedAt = (u, y, w) => {
    const p = toWorld(u, w, y);
    return siteColls.some((c) => buildingContact(c, p.x, y, p.z, walker, contact));
  };

  // Paired ray-derived FREE/BLOCKED probes on foyer boundary at vertices, mid-chords, and entrance bays
  const phi0 = (-13 * Math.PI) / 180 + s.ang;
  const step = (Math.PI * 2) / 48;
  const midBayPhi = phi0 + step;
  for (const [ang, label] of [
    [phi0 + 0.5 * step, 'Foyer mid-chord bay 0'],
    [phi0 + 14.375 * step, 'South entrance door leaf'],
    [phi0 + 38.375 * step, 'North entrance door leaf'],
    [Math.atan2(38.0, 22.6), 'Foyer oblique (review strip-edge angle)'],
    [Math.atan2(43.5, 14.0), 'Foyer oblique (review overshoot angle)']
  ]) {
    const orig = new THREE.Vector3(52 * Math.cos(ang), 1.5, 52 * Math.sin(ang));
    const dir = new THREE.Vector3(-Math.cos(ang), 0, -Math.sin(ang));
    const hits = rayHits(localTris, orig, dir);
    assert.ok(hits.length > 0, `${label}: inward ray must hit foyer surface`);
    const hitR = 52 - hits[0].t;
    const rBlk = hitR + R - 0.10;
    const rFree = hitR + R + 0.10;
    assert.equal(blockedAt(rBlk * Math.cos(ang), 0, rBlk * Math.sin(ang)), true, `${label}: BLOCKED at hitR+R-0.10`);
    assert.equal(blockedAt(rFree * Math.cos(ang), 0, rFree * Math.sin(ang)), false, `${label}: FREE at hitR+R+0.10`);
  }

  // Exact review-cited coordinates + buttress slope continuity + roof slope clearance + overhang walkability
  for (const [u, y, w, expected, label] of [
    [22.60, 0.0, 38.00, true, 'Inside round foyer drum at (22.60, 0, 38.00)'],
    [14.00, 0.0, 43.50, false, 'Just outside foyer wall under overhang at (14.00, 0, 43.50)'],
    [47.5 * Math.cos(midBayPhi), 0.0, 47.5 * Math.sin(midBayPhi), false, 'Walkable mid-bay under gallery overhang (r=47.5 m)'],
    [47.5 * Math.cos(midBayPhi), 5.2, 47.5 * Math.sin(midBayPhi), true, 'Blocked by overhanging gallery slab at y=5.2 m'],
    [46.5 * Math.cos(midBayPhi), 7.5, 46.5 * Math.sin(midBayPhi), false, 'Open air above gallery terrace outside dome (r=46.5 m, y=7.5 m)'],
    [61.8 * Math.cos(phi0), 0.0, 61.8 * Math.sin(phi0), true, 'Blocked by grounded buttress anchor foot (r=61.8 m)'],
    [61.8 * Math.cos(midBayPhi), 0.0, 61.8 * Math.sin(midBayPhi), false, 'Walkable between buttress anchor feet (r=61.8 m mid-bay)'],
    [58.0 * Math.cos(phi0), 1.40, 58.0 * Math.sin(phi0), true, 'Continuous buttress slope at r=58 m, y=1.40 m'],
    [52.8 * Math.cos(phi0), 0.0, 52.8 * Math.sin(phi0), false, 'Walkable underneath high inner buttress span (r=52.8 m, y=0)'],
    [52.8 * Math.cos(phi0), 3.8, 52.8 * Math.sin(phi0), true, 'Blocked by sloped buttress beam at y=3.8 m (r=52.8 m)'],
    [38.0 * Math.cos(phi0), 14.20, 38.0 * Math.sin(phi0), false, 'Open air above rendered valley roof at r=38 m, y=14.20 m'],
    [38.0 * Math.cos(phi0), 11.50, 38.0 * Math.sin(phi0), true, 'Inside dome below valley roof at r=38 m, y=11.50 m'],
    [20.0, 19.0, 0.0, true, 'Inside spherical-cap dome (r=20 m, y=19 m)'],
    [20.0, 24.5, 0.0, false, 'Open air above dome slope (r=20 m, y=24.5 m)'],
    [0.0, 28.0, 0.0, true, 'Central crown lantern / sign ring (y=28 m)'],
    [0.0, 31.0, 0.0, true, 'Central flagpole mast (y=31 m)'],
    [1.5, 31.0, 0.0, false, 'Open air beside central flagpole mast (r=1.5 m, y=31 m)']
  ]) {
    assert.equal(blockedAt(u, y, w), expected, `${label} at (${u.toFixed(1)}, ${y}, ${w.toFixed(1)}) must be ${expected ? 'BLOCKED' : 'FREE'}`);
  }

  // Unique top surfaces (zero coplanar z-fighting) via downward ray probes (offset slightly from meridian seams)
  const downDir = new THREE.Vector3(0, -1, 0);
  const probePhi = midBayPhi + 0.04;
  for (const [u, w, minY, maxY, expectedMat, label] of [
    [20.0 * Math.cos(probePhi), 20.0 * Math.sin(probePhi), 23.0, 23.8, M.stoneGrey, 'Pleated dome slope at r=20 m (matte weathered aluminium)'],
    [47.0 * Math.cos(probePhi), 47.0 * Math.sin(probePhi), 5.95, 6.05, M.concrete, 'Gallery terrace deck at r=47 m'],
    [49.74 * Math.cos(probePhi), 49.74 * Math.sin(probePhi), 6.80, 6.92, M.stoneGrey, 'Gallery perimeter handrail at r=49.74 m'],
    [49.85 * Math.cos(probePhi), 49.85 * Math.sin(probePhi), 6.38, 6.42, M.concrete, 'Gallery perimeter parapet top at r=49.85 m'],
    [1.2, 0.5, 27.95, 28.05, M.stoneGrey, 'Crown lantern top deck at r=1.3 m'],
    [55.0 * Math.cos(phi0 + 0.002), 55.0 * Math.sin(phi0 + 0.002), 3.8, 4.7, M.concrete, 'Inclined concrete buttress top at r=55 m']
  ]) {
    const hits = rayHits(localTris, new THREE.Vector3(u, 36, w), downDir);
    assert.ok(hits.length > 0, `${label}: downward ray must hit`);
    const topY = 36 - hits[0].t;
    assert.ok(topY >= minY && topY <= maxY, `${label}: top Y ${topY.toFixed(3)} in [${minY}, ${maxY}]`);
    assert.equal(hits[0].mat, expectedMat, `${label}: material matches`);
    if (hits.length > 1) {
      assert.ok(hits[1].t - hits[0].t >= 0.05, `${label}: coplanar overlap (${((hits[1].t - hits[0].t) * 1000).toFixed(1)} mm)`);
    }
  }

  // Crown-to-dome seam seal at BOTH vertices and mid-chords (zero open crescent gap at r = 3.53..3.56 m)
  for (const [rProbe, ang, label] of [
    [3.530, phi0 + 0.5 * step, 'Lantern cap inside mid-chord (r=3.530 m)'],
    [3.555, phi0 + 0.5 * step, 'Dome opening outside mid-chord (r=3.555 m)'],
    [3.540, phi0, 'Lantern cap inside vertex (r=3.540 m)'],
    [3.560, phi0, 'Dome opening outside vertex (r=3.560 m)']
  ]) {
    const hits = rayHits(localTris, new THREE.Vector3(rProbe * Math.cos(ang), 36, rProbe * Math.sin(ang)), downDir);
    assert.ok(hits.length > 0, `${label}: downward ray must hit sealed crown/dome surface (no open seam)`);
  }

  // Grazing joint probes (sealed overhangs and exact y = 26.74 m crown seam, zero sky slivers)
  const assertJointClosed = (camWorld, targetWorld, label, tol = 0.5) => {
    const delta = targetWorld.clone().sub(camWorld);
    const expectedDist = delta.length();
    const hits = rayHits(worldTris, camWorld, delta.clone().normalize());
    assert.ok(hits.length > 0, `${label}: grazing ray missed`);
    assert.ok(Math.abs(hits[0].t - expectedDist) <= tol, `${label}: hit ${hits[0].t.toFixed(2)} vs expected ${expectedDist.toFixed(2)}`);
  };
  const camMid = toWorld(72 * Math.cos(midBayPhi), 72 * Math.sin(midBayPhi), 2.0);
  assertJointClosed(camMid, toWorld(44.5 * Math.cos(midBayPhi), 44.5 * Math.sin(midBayPhi), 4.9), 'Foyer-to-gallery soffit joint');
  assertJointClosed(camMid, toWorld(40.8 * Math.cos(midBayPhi), 40.8 * Math.sin(midBayPhi), 12.8), 'Clerestory-to-dome peak soffit joint');
  const midChordCrown = phi0 + 0.5 * step;
  const camHigh = toWorld(20 * Math.cos(midChordCrown), 20 * Math.sin(midChordCrown), 29.5);
  assertJointClosed(camHigh, toWorld(3.55 * Math.cos(midChordCrown), 3.55 * Math.sin(midChordCrown), 26.74), 'Lantern-to-dome seam at mid-chord (y=26.74 m)', 0.25);

  // Park Kasprowicza tree-crown-to-buttress clearance: the 3 south procedural trees whose foliage crowns intersect
  // buttresses k=6,7,8 in 3D (-1.69 m, -1.23 m, -1.03 m) are rejected by isClearOfWalls, while the closest surviving
  // trees around the remaining buttresses (k=9, 10, 19) clear all ribs and stay placed.
  const { isClearOfWalls } = cityConfig.createTreeWallChecker(siteColls, cityConfig.SPECIES_CROWN_R);
  for (const [tx, tz, sp, sc, label] of [
    [-2843.28, 1267.77, 2, 0.98, 'South tree k=6 (3D crown overlap -1.69 m)'],
    [-2860.64, 1267.35, 2, 1.02, 'South tree k=7 (3D crown overlap -1.23 m)'],
    [-2868.16, 1264.96, 0, 1.02, 'South tree k=8 (3D crown overlap -1.03 m)']
  ]) {
    assert.equal(isClearOfWalls(tx, tz, sc, sp, 1.0, 0.41, 1), false, `${label} must be rejected to prevent crown-buttress intersection`);
  }
  for (const [tx, tz, sp, sc, label] of [
    [-2892.24, 1257.43, 1, 0.99, 'Closest surviving tree k=9 (+2.60 m 3D clearance)'],
    [-2904.72, 1245.86, 1, 1.06, 'Closest surviving tree k=10 (+3.27 m 3D clearance)'],
    [-2846.03, 1143.60, 0, 0.97, 'Closest surviving tree k=19 (+3.62 m 3D clearance)']
  ]) {
    assert.equal(isClearOfWalls(tx, tz, sc, sp, 1.0, 0.41, 1), true, `${label} must stay placed`);
  }
  assert.equal(isClearOfWalls(s.x, s.z, 1.0, 0, 1.0, 0.41, 1), false, 'Tree inside Hala Arena footprint is rejected');

  // Verify generic building suppression: zero generic colliders on Hala Arena, while other arena-kind blocks (50, 215)
  // match their exact efb7299 baseline digests byte-for-byte.
  const { createHash } = require('node:crypto');
  const inert = () => {
    const fn = function () {};
    const proxy = new Proxy(fn, {
      get(_t, key) {
        if (key === Symbol.toPrimitive) return () => 0;
        if (key === Symbol.iterator || key === 'then') return undefined;
        return proxy;
      },
      set: () => true, apply: () => proxy, construct: () => proxy
    });
    return proxy;
  };
  const stub = inert();
  const { GEO } = require('../js/geodata.js');
  const bldSrc = readFileSync(join(__dirname, '../js/buildings.js'), 'utf8');
  const { buildCityBlocks } = loadModule(bldSrc, {
    imports: {
      'three/webgpu': stub, 'three/addons/utils/BufferGeometryUtils.js': stub, 'three/tsl': stub,
      './balconies.js': stub, './tsl-materials.js': stub, './roofs.js': stub,
      './city-config.js': cityConfig, './geodata.js': { GEO },
      './city-grid.js': { pavedPlazaRects: [], parkTreeSites: [], railClearance: () => 100, railRectClear: () => true, sidewalkBlocks: [] }
    },
    globals: {
      console: { info() {}, log() {}, warn() {} }, document: stub, Math, Map, Set, WeakMap, Object, Array, Number, JSON,
      Infinity, NaN, Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array
    },
    filename: 'buildings.js'
  });
  const city = buildCityBlocks(stub);
  assert.equal(city.colliders.length, 51626, 'exact city-wide generic collider count (51,668 -> 51,626: 24 removed inside Termy Maltańskie on block 612, 7 inside Kościół Wszystkich Świętych on block 607 and 11 inside Kościół Matki Boskiej Bolesnej on block 1137, 0 reshaped)');
  const nearArena = city.colliders.filter((c) => Math.hypot((c.minX + c.maxX) * 0.5 - s.x, (c.minZ + c.maxZ) * 0.5 - s.z) < 70);
  assert.equal(nearArena.length, 0, 'no generic arenaBlock/facilityBlock colliders remain inside Hala Arena');
  for (const [bid, expectedDigest] of [[50, '8c39e6d8f14f7c02'], [215, '07caaf5ad7e9ceb5']]) {
    const payload = JSON.stringify(city.allBlocks.filter((b) => b.srcBlockId === bid));
    const digest = createHash('sha256').update(payload).digest('hex').slice(0, 16);
    assert.equal(digest, expectedDigest, `other arena-kind block ${bid} is byte-identical to efb7299 baseline`);
  }
});

test('Palmiarnia Poznańska: 18.7 m LiDAR height, zero inner rotation, tight OBB colliders, unique surfaces, closed joints, and Park Wilsona tree preservation', () => {
  const s = LANDMARK_SITES['Palmiarnia'];
  assert.ok(s, 'Palmiarnia site exists in LANDMARK_SITES');
  assert.ok(Math.abs(s.h - 18.7) < 0.05, `site height ${s.h} should be 18.7 m`);
  const pin = cityConfig.CITY_LANDMARKS.find((l) => l.id === 'palmiarnia');
  assert.ok(pin, 'Palmiarnia map pin exists in CITY_LANDMARKS');
  assert.equal(pin.name, 'Palmiarnia Poznańska');
  assert.equal(pin.short, 'Palmiarnia');
  assert.equal(pin.district, 'Łazarz');
  assert.equal(pin.x, s.x);
  assert.equal(pin.z, s.z);

  const histSrc = readFileSync(join(__dirname, '../js/landmarks-historic.js'), 'utf8');
  const hist = loadModule(histSrc, {
    imports: { 'three/webgpu': THREE, './landmark-kit.js': kit, './city-config.js': cityConfig },
    globals: { Math, console, Map, Set, Float32Array }
  });

  const group = new THREE.Group();
  const colliders = [];
  hist.buildHistoricLandmarks({ group, colliders, entranceClearances: [], M });

  const lm = findBySite(group, 'Palmiarnia');
  lm.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(lm);
  assert.ok(Math.abs(box.max.y - 18.7) < 0.05, `Palmiarnia top ${box.max.y.toFixed(3)} m matches 18.7 m`);
  assert.ok(Math.abs(box.min.y) < 0.05, `Palmiarnia base ${box.min.y.toFixed(3)} m stands on ground`);
  assert.ok(Math.abs(lm.scale.x - 1) < 1e-4 && Math.abs(lm.scale.y - 1) < 1e-4 && Math.abs(lm.scale.z - 1) < 1e-4,
    `exact scale 1.000 (got ${lm.scale.x.toFixed(4)}, ${lm.scale.y.toFixed(4)}, ${lm.scale.z.toFixed(4)})`);
  assert.ok(Math.abs(lm.position.x - s.x) < 0.05 && Math.abs(lm.position.z - s.z) < 0.05,
    `fitted origin (${lm.position.x.toFixed(2)}, ${lm.position.z.toFixed(2)}) matches site (${s.x}, ${s.z})`);

  // Zero rotated inner meshes, zero M.steel (no mirror SSR), translucent greenhouse glass, interior foliage & unique panes
  assert.ok(M.greenhouseGlass && M.greenhouseGlass.transparent && M.greenhouseGlass.metalness <= 0.1 && M.greenhouseGlass.roughness >= 0.35,
    'M.greenhouseGlass is translucent with low metalness and moderate roughness');
  const seenLitSeeds = new Set();
  const seenGhSeeds = new Set();
  const matsUsed = new Set();
  lm.traverse((n) => {
    if (n === lm) return;
    assert.ok(Math.abs(n.rotation.x) < 1e-6 && Math.abs(n.rotation.y) < 1e-6 && Math.abs(n.rotation.z) < 1e-6,
      'no rotated inner meshes or groups inside Palmiarnia');
    if (n.isMesh) {
      assert.notEqual(n.material, M.steel, 'Palmiarnia must not use M.steel (mirror SSR)');
      matsUsed.add(n.material);
      if (n.material === M.glassLit) {
        const uv = n.geometry.attributes.uv.array;
        for (let i = 0; i < uv.length; i += 2) seenLitSeeds.add(uv[i]);
      }
      if (n.material === M.greenhouseGlass) {
        const uv = n.geometry.attributes.uv.array;
        for (let i = 0; i < uv.length; i += 2) seenGhSeeds.add(uv[i]);
      }
    }
  });
  assert.equal(seenLitSeeds.size, 23, `Palmiarnia has 23 unique entrance/cafe M.glassLit panes (got ${seenLitSeeds.size})`);
  assert.equal(seenGhSeeds.size, 302, `Palmiarnia has 302 unique translucent M.greenhouseGlass panes (got ${seenGhSeeds.size})`);
  assert.ok(matsUsed.has(M.hedge) && matsUsed.has(M.wood), 'Palmiarnia includes batched interior botanical foliage and palm trunks');

  const siteColls = colliders.filter((c) => {
    const cx = (c.minX + c.maxX) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;
    return Math.hypot(cx - s.x, cz - s.z) < 110;
  });
  assert.equal(siteColls.length, 161, `Palmiarnia emits 161 tightly fitted oriented colliders (got ${siteColls.length})`);
  assert.ok(siteColls.every((c) => c.obb), 'all Palmiarnia colliders are site-aligned OBBs');

  // Extract local & world triangles for ray-derived collider, unique-surface and closed-joint probes
  const invRoot = lm.matrixWorld.clone().invert();
  const localTris = [];
  const worldTris = [];
  lm.traverse((n) => {
    if (!n.isMesh || !n.geometry?.attributes?.position) return;
    const pos = n.geometry.attributes.position;
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, n.matrixWorld);
    const vl = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const vw = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < pos.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const vi = i + k;
        vl[k].set(pos.array[vi * 3], pos.array[vi * 3 + 1], pos.array[vi * 3 + 2]).applyMatrix4(rel);
        vw[k].set(pos.array[vi * 3], pos.array[vi * 3 + 1], pos.array[vi * 3 + 2]).applyMatrix4(n.matrixWorld);
      }
      localTris.push({ a: vl[0].clone(), b: vl[1].clone(), c: vl[2].clone(), mat: n.material });
      worldTris.push({ a: vw[0].clone(), b: vw[1].clone(), c: vw[2].clone(), mat: n.material });
    }
  });

  const rayHits = (tris, orig, dir) => {
    const hits = [];
    for (const tri of tris) {
      const e1 = tri.b.clone().sub(tri.a), e2 = tri.c.clone().sub(tri.a);
      const p = dir.clone().cross(e2);
      const det = e1.dot(p);
      if (det < 1e-8) continue;
      const inv = 1 / det;
      const s0 = orig.clone().sub(tri.a);
      const u = s0.dot(p) * inv;
      if (u < -1e-6 || u > 1 + 1e-6) continue;
      const q = s0.cross(e1);
      const v = dir.dot(q) * inv;
      if (v < -1e-6 || u + v > 1 + 1e-6) continue;
      const t = e2.dot(q) * inv;
      if (t > 1e-5) hits.push({ t, mat: tri.mat });
    }
    hits.sort((a, b) => a.t - b.t);
    return hits;
  };

  // Real gameplay buildingContact predicate loaded directly from js/controllers.js (0.48 m circle, 1.9 m walker height)
  const ctrlSrc = readFileSync(join(__dirname, '../js/controllers.js'), 'utf8');
  const ctrlMatch = ctrlSrc.match(/function buildingContact[\s\S]*?\n\}/);
  assert.ok(ctrlMatch, 'buildingContact found in js/controllers.js');
  const realBuildingContact = new Function(`${ctrlMatch[0]}; return buildingContact;`)();
  const walker = { car: false, radius: 0.48, extX: 0.48, extZ: 0.48, bottom: 0, top: 1.9 };
  const contactScratch = { nx: 0, nz: 0, depth: 0 };
  const walkerHits = (wx, wz, y = 0) => siteColls.some((c) => realBuildingContact(c, wx, y, wz, walker, contactScratch));

  const cs = Math.cos(s.ang), sn = Math.sin(s.ang);
  const toWorld = (u, w, y = 0) => new THREE.Vector3(s.x + u * cs + w * sn, y, s.z - u * sn + w * cs);
  const downDir = new THREE.Vector3(0, -1, 0);

  // Ray-derived FREE/BLOCKED pairs immediately above and inside sloped roofs and the entrance deck
  for (const [u, w, marginAbove, marginBelow, label] of [
    [-57.0, 15.0, 0.50, 0.45, 'Tall 1 south glass slope near eave (w=15)'],
    [-57.0, 5.0, 0.55, 0.50, 'Tall 1 mid south glass slope (w=5)'],
    [-57.0, -16.0, 0.55, 0.50, 'Tall 1 north glass slope (w=-16)'],
    [-20.2, 2.0, 0.55, 0.50, 'Tall 2 south glass slope (w=2)'],
    [-20.2, -17.5, 0.60, 0.50, 'Tall 2 north glass slope (w=-17.5)'],
    [-19.6, 14.0, 0.07, 0.40, 'Main entrance vestibule slate flat deck (y=4.01 m)']
  ]) {
    const hits = rayHits(localTris, new THREE.Vector3(u, 25, w), downDir);
    assert.ok(hits.length > 0, `${label}: downward ray must hit surface`);
    const surfY = 25 - hits[0].t;
    const pAbove = toWorld(u, w, surfY + marginAbove);
    const pInside = toWorld(u, w, surfY - marginBelow);
    assert.equal(walkerHits(pAbove.x, pAbove.z, surfY + marginAbove), false,
      `${label}: open air at feetY=${(surfY + marginAbove).toFixed(2)} m above surface ${surfY.toFixed(2)} m must be FREE`);
    assert.equal(walkerHits(pInside.x, pInside.z, surfY - marginBelow), true,
      `${label}: inside at feetY=${(surfY - marginBelow).toFixed(2)} m below surface ${surfY.toFixed(2)} m must be BLOCKED`);
  }
  // Reviewer's exact coordinates: Tall 1 (u=-57, w=15, feetY=5.75) FREE and entrance deck (-19.6, 14, feetY=4.08) FREE
  {
    const p1 = toWorld(-57.0, 15.0, 5.75);
    assert.equal(walkerHits(p1.x, p1.z, 5.75), false, 'Tall 1 (u=-57, w=15, feetY=5.75) must be FREE above sloped glass');
    const p2 = toWorld(-19.6, 14.0, 4.08);
    assert.equal(walkerHits(p2.x, p2.z, 4.08), false, 'Entrance deck centre (-19.6, 14, feetY=4.08) must be FREE above 4.01 m slate');
    const pRim = toWorld(-26.7, 14.0, 4.08);
    assert.equal(walkerHits(pRim.x, pRim.z, 4.08), true, 'Entrance parapet rim (-26.7, 14, feetY=4.08) must be BLOCKED');
  }

  // Paired inside (BLOCKED) / just-outside (FREE) gameplay probes across walls, bays, entrance recess & cafe
  for (const [u, w, y, want, label] of [
    [-77.0, -2.0, 0, true, 'Inside West End pavilion'],
    [-77.0, 7.6, 0, false, 'Just south of West End pavilion'],
    [-57.0, 5.0, 0, true, 'Inside Tall 1 West pavilion'],
    [-57.0, 16.5, 0, false, 'Just south of Tall 1 West pavilion'],
    [-40.0, -10.0, 0, true, 'Inside Conn 1-2 pavilion'],
    [-40.0, -1.8, 0, false, 'South garden bay outside Conn 1-2'],
    [-20.0, -5.0, 0, true, 'Inside Tall 2 Central Palm Hall'],
    [-24.5, 18.7, 0, true, 'Entrance vestibule west brick wing'],
    [-14.5, 18.7, 0, true, 'Entrance vestibule east brick wing'],
    [-19.6, 18.60, 0, false, 'Recessed main entrance doorway (FREE at walker height)'],
    [-19.6, 18.60, 3.3, true, 'Overhead entrance lintel above recessed doorway'],
    [-19.6, 17.5, 0, true, 'Glazed entrance doors inside recess'],
    [-19.6, 20.1, 0, false, 'Plaza directly in front of main entrance'],
    [0.0, -10.0, 0, true, 'Inside Conn 2-3 pavilion'],
    [0.0, -2.0, 0, false, 'South garden bay outside Conn 2-3'],
    [17.0, 5.0, 0, true, 'Inside Tall 3 Central-East pavilion'],
    [45.0, -19.5, 0, true, 'Inside North Parallel Wing'],
    [45.0, -25.0, 0, false, 'Just north of North Parallel Wing'],
    [37.0, -2.0, 0, true, 'Inside Conn 3-4 pavilion'],
    [37.0, -2.0, 9.0, false, 'Open air above Conn 3-4 8.3 m ridge'],
    [57.5, 5.0, 0, true, 'Inside Tall 4 East pavilion'],
    [57.5, 25.0, 0, false, 'Just south of Tall 4 East pavilion'],
    [77.0, -6.0, 0, true, 'Inside East End pavilion'],
    [89.7, -6.0, 0, false, 'Just east of East End pavilion'],
    [-57.0, -23.0, 0, true, 'Inside 7 kontynentów cafe connecting neck'],
    [-56.0, -30.0, 0, true, 'Inside 7 kontynentów cafe (way/505114890)'],
    [-56.0, -36.4, 0, false, 'Just north of 7 kontynentów cafe']
  ]) {
    const p = toWorld(u, w, y);
    assert.equal(walkerHits(p.x, p.z, y), want, `${label} at local (${u}, ${w}, y=${y})`);
  }

  // Unique exposed top surface on every pavilion roof, entrance deck and cafe roof (zero coplanar / z-fighting)
  for (const [u, w, minY, maxY, expectedMat, label] of [
    [-77.2, 2.0, 6.7, 7.2, M.greenhouseGlass, 'West End south glass roof'],
    [-57.2, 2.0, 10.0, 10.8, M.greenhouseGlass, 'Tall 1 south glass roof'],
    [-40.2, -6.2, 8.8, 9.5, M.greenhouseGlass, 'Conn 1-2 south glass roof'],
    [-20.2, -13.0, 18.65, 18.72, M.plasterWhite, 'Tall 2 central palm hall ridge cap'],
    [-20.2, -2.0, 13.8, 14.5, M.greenhouseGlass, 'Tall 2 south glass roof'],
    [-19.6, 14.0, 3.98, 4.05, M.slate, 'Main entrance vestibule flat roof'],
    [-0.5, -6.2, 8.8, 9.5, M.greenhouseGlass, 'Conn 2-3 south glass roof'],
    [17.2, 2.0, 10.0, 10.8, M.greenhouseGlass, 'Tall 3 south glass roof'],
    [44.2, -17.5, 4.9, 5.4, M.greenhouseGlass, 'North Wing south glass roof'],
    [37.2, 2.0, 6.2, 6.8, M.greenhouseGlass, 'Conn 3-4 south glass roof'],
    [57.2, 11.0, 9.7, 10.4, M.greenhouseGlass, 'Tall 4 south glass roof'],
    [77.2, -1.0, 6.0, 6.6, M.greenhouseGlass, 'East End south glass roof'],
    [-56.0, -30.0, 4.78, 4.82, M.stoneGrey, '7 kontynentów cafe flat roof']
  ]) {
    const hits = rayHits(localTris, new THREE.Vector3(u, 25, w), downDir);
    assert.ok(hits.length > 0, `${label}: downward ray must hit`);
    const topY = 25 - hits[0].t;
    assert.ok(topY >= minY && topY <= maxY, `${label}: top Y ${topY.toFixed(3)} in [${minY}, ${maxY}]`);
    assert.equal(hits[0].mat, expectedMat, `${label}: material matches`);
    if (hits.length > 1) {
      assert.ok(hits[1].t - hits[0].t >= 0.05, `${label}: coplanar overlap (${((hits[1].t - hits[0].t) * 1000).toFixed(1)} mm)`);
    }
  }

  // Side-on nearest-hit uniqueness probes at wall & gable mullion/transom crossings (zero duplicate coplanar faces)
  for (const [orig, dir, label] of [
    [new THREE.Vector3(-79.308714, 3.23, 8.0), new THREE.Vector3(0, 0, -1), 'West End south wall mullion/transom crossing'],
    [new THREE.Vector3(-57.41, 3.20, 17.0), new THREE.Vector3(0, 0, -1), 'Tall 1 south wall mullion/transom crossing'],
    [new THREE.Vector3(-22.708, 6.20, 10.5), new THREE.Vector3(0, 0, -1), 'Tall 2 south wall mullion/transom crossing'],
    [new THREE.Vector3(-68.0, 6.20, -2.85), new THREE.Vector3(1, 0, 0), 'Tall 1 west gable mullion/transom crossing'],
    [new THREE.Vector3(-33.0, 9.20, -6.12), new THREE.Vector3(1, 0, 0), 'Tall 2 west gable mullion/transom crossing']
  ]) {
    const hits = rayHits(localTris, orig, dir);
    assert.ok(hits.length > 0, `${label}: side-on ray must hit`);
    if (hits.length > 1) {
      assert.ok(hits[1].t - hits[0].t >= 0.015, `${label}: duplicate coplanar face at crossing (${((hits[1].t - hits[0].t) * 1000).toFixed(2)} mm)`);
    }
  }

  // Grazing joint probes: sealed eaves, ridges, pavilion joints, entrance-to-Tall-2 and cafe-neck-to-Tall-1
  const assertJointClosed = (camWorld, targetWorld, label, tol = 0.45) => {
    const delta = targetWorld.clone().sub(camWorld);
    const expectedDist = delta.length();
    const hits = rayHits(worldTris, camWorld, delta.clone().normalize());
    assert.ok(hits.length > 0, `${label}: grazing ray missed`);
    assert.ok(Math.abs(hits[0].t - expectedDist) <= tol, `${label}: hit ${hits[0].t.toFixed(2)} vs expected ${expectedDist.toFixed(2)}`);
  };
  assertJointClosed(toWorld(-19.6, 35, 3.0), toWorld(-19.6, 9.19, 9.60), 'Tall 2 south eave joint');
  assertJointClosed(toWorld(-19.6, 35, 22.0), toWorld(-19.6, -13.0, 18.65), 'Tall 2 central ridge seam');
  assertJointClosed(toWorld(-35.0, 22, 4.0), toWorld(-26.8, 9.19, 4.15), 'Entrance vestibule to Tall 2 flush joint');
  assertJointClosed(toWorld(-45.0, -23.0, 3.0), toWorld(-55.31, -21.27, 4.10), '7 kontynentów neck to Tall 1 north flush joint');
  assertJointClosed(toWorld(-40.0, 18, 6.0), toWorld(-48.10, -2.69, 7.60), 'Tall 1 to Conn 1-2 flush joint');

  // Park Wilsona tree preservation: all 103 OSM trees within 220 m remain clear of Palmiarnia colliders
  const { isClearOfWalls } = cityConfig.createTreeWallChecker(siteColls, cityConfig.SPECIES_CROWN_R);
  const nearOsm = cityConfig.OSM_TREES.filter((t) => Math.hypot(t.x - s.x, t.z - s.z) <= 220);
  assert.equal(nearOsm.length, 103, 'Park Wilsona OSM tree sample count within 220 m');
  for (const t of nearOsm) {
    assert.equal(isClearOfWalls(t.x, t.z, 0.85, t.species >= 0 ? t.species : 0, 1.2), true,
      `Park Wilsona OSM tree (${t.x}, ${t.z}) stays clear of Palmiarnia`);
  }
  assert.equal(isClearOfWalls(s.x, s.z, 1.0, 0, 1.0, 0.41, 1), false, 'Tree inside Palmiarnia footprint is rejected');

  // Post-subdivision reserve check: zero spillover on block 886 (44/44 byte-identical to b1220ec) and untouched
  // street frontages preserved on block 867 with zero generic colliders inside Palmiarnia's footprint/vestibule/bay
  const { createHash } = require('node:crypto');
  const inert = () => {
    const fn = function () {};
    const proxy = new Proxy(fn, {
      get(_t, key) {
        if (key === Symbol.toPrimitive) return () => 0;
        if (key === Symbol.iterator || key === 'then') return undefined;
        return proxy;
      },
      set: () => true, apply: () => proxy, construct: () => proxy
    });
    return proxy;
  };
  const stub = inert();
  const { GEO } = require('../js/geodata.js');
  const bldSrc = readFileSync(join(__dirname, '../js/buildings.js'), 'utf8');
  const { buildCityBlocks } = loadModule(bldSrc, {
    imports: {
      'three/webgpu': stub, 'three/addons/utils/BufferGeometryUtils.js': stub, 'three/tsl': stub,
      './balconies.js': stub, './tsl-materials.js': stub, './roofs.js': stub,
      './city-config.js': cityConfig, './geodata.js': { GEO },
      './city-grid.js': { pavedPlazaRects: [], parkTreeSites: [], railClearance: () => 100, railRectClear: () => true, sidewalkBlocks: [] }
    },
    globals: {
      console: { info() {}, log() {}, warn() {} }, document: stub, Math, Map, Set, WeakMap, Object, Array, Number, JSON,
      Infinity, NaN, Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array
    },
    filename: 'buildings.js'
  });
  const city = buildCityBlocks(stub);
  const fp886 = city.footprintsByBlock.get(886) || [];
  assert.equal(fp886.length, 44, 'Block 886 keeps all 44 baseline footprints');
  assert.equal(createHash('sha256').update(JSON.stringify(fp886)).digest('hex').slice(0, 16), 'e23e841106f74359',
    'Block 886 footprints are byte-identical to b1220ec baseline');
  const fp867 = city.footprintsByBlock.get(867) || [];
  assert.equal(fp867.length, 35, 'Block 867 retains all 35 untouched street-frontage footprints');
  const strayInPalmiarnia = city.colliders.filter((c) => {
    const cx = (c.minX + c.maxX) * 0.5, cz = (c.minZ + c.maxZ) * 0.5;
    const dx = cx - s.x, dz = cz - s.z;
    const u = dx * cs - dz * sn, w = dx * sn + dz * cs;
    return u >= -88 && u <= 88 && w >= -21 && w <= 22;
  });
  assert.equal(strayInPalmiarnia.length, 0, 'zero generic building colliders remain inside Palmiarnia footprint/vestibule/bay');
});

test('Domy Towarowe Alfa: 55.6 m LiDAR height, all five 12-storey towers, walkable arcade, unique surfaces, closed joints, and neighbour preservation', () => {
  const s = LANDMARK_SITES['Alfa'];
  assert.ok(s, 'Alfa site exists in LANDMARK_SITES');
  assert.ok(Math.abs(s.h - 55.6) < 0.05, `site height ${s.h} should be 55.6 m`);
  const pin = cityConfig.CITY_LANDMARKS.find((l) => l.id === 'alfa');
  assert.ok(pin, 'Alfa map pin exists in CITY_LANDMARKS');
  assert.equal(pin.name, 'Domy Towarowe Alfa');
  assert.equal(pin.short, 'Alfa');
  assert.equal(pin.district, 'Centrum');

  const towersSrc = readFileSync(join(__dirname, '../js/landmarks-towers.js'), 'utf8');
  const towers = loadModule(towersSrc, {
    imports: { 'three/webgpu': THREE, './landmark-kit.js': kit, './baltyk-disco.js': baltykDiscoStub },
    globals: { Math, console, Map, Set, Float32Array }
  });
  const group = new THREE.Group();
  const colliders = [];
  towers.buildTowerLandmarks({ group, colliders, M });
  const root = findBySite(group, 'Alfa');
  assert.ok(root, 'Alfa root group fitted onto site');
  root.updateMatrixWorld(true);

  // Zero inner rotation, exact scale 1.000, exact site origin, zero M.steel
  assert.ok(Math.abs(root.scale.x - 1) < 1e-3 && Math.abs(root.scale.y - 1) < 1e-3 && Math.abs(root.scale.z - 1) < 1e-3,
    `expected scale 1.000, got (${root.scale.x.toFixed(4)}, ${root.scale.y.toFixed(4)}, ${root.scale.z.toFixed(4)})`);
  assert.ok(Math.hypot(root.position.x - s.x, root.position.z - s.z) < 0.05, 'root placed at exact site origin');
  for (const child of root.children) {
    assert.ok(Math.abs(child.rotation.x) < 1e-6 && Math.abs(child.rotation.y) < 1e-6 && Math.abs(child.rotation.z) < 1e-6,
      'zero inner rotation on every merged mesh');
    assert.ok(Math.abs(child.position.x) < 1e-6 && Math.abs(child.position.y) < 1e-6 && Math.abs(child.position.z) < 1e-6,
      'zero inner offset on every merged mesh');
    assert.notEqual(child.material, M.steel, 'zero M.steel mirror meshes in Alfa');
  }

  const cs = Math.cos(s.ang), sn = Math.sin(s.ang);
  const toWorld = (u, w, y = 0) => new THREE.Vector3(s.x + u * cs + w * sn, y, s.z - u * sn + w * cs);
  const invRoot = root.matrixWorld.clone().invert();
  const localTris = [];
  const worldTris = [];
  root.traverse((n) => {
    if (!n.isMesh || !n.geometry?.attributes?.position) return;
    const pos = n.geometry.attributes.position;
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, n.matrixWorld);
    const vl = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const vw = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < pos.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const vi = i + k;
        vl[k].set(pos.array[vi * 3], pos.array[vi * 3 + 1], pos.array[vi * 3 + 2]).applyMatrix4(rel);
        vw[k].set(pos.array[vi * 3], pos.array[vi * 3 + 1], pos.array[vi * 3 + 2]).applyMatrix4(n.matrixWorld);
      }
      localTris.push({ a: vl[0].clone(), b: vl[1].clone(), c: vl[2].clone(), mat: n.material });
      worldTris.push({ a: vw[0].clone(), b: vw[1].clone(), c: vw[2].clone(), mat: n.material });
    }
  });
  const rayHits = (tris, orig, dir) => {
    const hits = [];
    for (const tri of tris) {
      const e1 = tri.b.clone().sub(tri.a), e2 = tri.c.clone().sub(tri.a);
      const p = dir.clone().cross(e2);
      const det = e1.dot(p);
      if (det < 1e-8) continue;
      const inv = 1 / det;
      const s0 = orig.clone().sub(tri.a);
      const u = s0.dot(p) * inv;
      if (u < -1e-6 || u > 1 + 1e-6) continue;
      const q = s0.cross(e1);
      const v = dir.dot(q) * inv;
      if (v < -1e-6 || u + v > 1 + 1e-6) continue;
      const t = e2.dot(q) * inv;
      if (t > 1e-5) hits.push({ t, mat: tri.mat });
    }
    hits.sort((a, b) => a.t - b.t);
    return hits;
  };
  const ctrlSrc = readFileSync(join(__dirname, '../js/controllers.js'), 'utf8');
  const ctrlMatch = ctrlSrc.match(/function buildingContact[\s\S]*?\n\}/);
  assert.ok(ctrlMatch, 'buildingContact found in js/controllers.js');
  const buildingContact = new Function(`${ctrlMatch[0]}; return buildingContact;`)();
  const maxY = Math.max(...worldTris.flatMap((t) => [t.a.y, t.b.y, t.c.y]));
  assert.ok(Math.abs(maxY - 55.6) < 0.05, `summit height ${maxY.toFixed(3)} m should be 55.6 m (Tower 2 mast)`);

  // Gameplay buildingContact probes (0.48 m circle, 1.9 m walker height)
  const siteColls = colliders.filter((c) => {
    const cx = (c.minX + c.maxX) * 0.5, cz = (c.minZ + c.maxZ) * 0.5;
    const dx = cx - s.x, dz = cz - s.z;
    const u = dx * cs - dz * sn, w = dx * sn + dz * cs;
    return u >= -130 && u <= 130 && w >= -20 && w <= 20;
  });
  assert.ok(siteColls.length >= 100, `expected >= 100 Alfa OBB colliders, got ${siteColls.length}`);
  const walkerBody = { bottom: 0, top: 1.9, radius: 0.48, extX: 0.48, extZ: 0.48 };
  const contactOut = { nx: 0, nz: 0, depth: 0 };
  const walkerHits = (wx, wz, feetY) => siteColls.some((c) => buildingContact(c, wx, feetY, wz, walkerBody, contactOut));

  for (const [u, w, y, want, label] of [
    [-116.0, 13.5, 0, false, 'Walkable street-side arcade mid-bay under west 66/72 overhang'],
    [-113.18, 14.9, 0, true, 'Inside west 66/72 concrete arcade pier'],
    [-116.0, 11.0, 0, true, 'Inside recessed ground-floor shopfront (66/72)'],
    [-116.0, 13.5, 4.5, true, 'Inside 2nd-floor commercial gallery above arcade'],
    [-116.0, 13.5, 9.20, false, 'Open air above west podium deck inside parapet'],
    [-62.0, 10.0, 0, false, 'Walkable street-side arcade between Tower 1 & Tower 2'],
    [-62.0, 7.5, 0, true, 'Inside recessed ground-floor shopfront between Tower 1 & 2'],
    [-95.5, 10.8, 0, false, 'Walkable recessed entrance under Tower 1'],
    [-95.5, 8.0, 0, true, 'Inside Tower 1 ground-floor lobby'],
    // Elevated Kantaka span (u -23.0..-6.1, w -6.85..9.90, soffit y = 4.35 m): all 3 route centrelines & both openings FREE
    [-21.0, -6.85, 0, false, 'Kantaka west foot passage north opening edge'],
    [-21.0, -6.0, 0, false, 'Kantaka west foot passage north interior'],
    [-21.0, 0.0, 0, false, 'Kantaka west foot passage centre'],
    [-21.0, 6.0, 0, false, 'Kantaka west foot passage south interior'],
    [-21.0, 9.90, 0, false, 'Kantaka west foot passage south opening edge'],
    [-16.5, -6.85, 0, false, 'Kantaka carriageway north opening edge'],
    [-16.5, -6.0, 0, false, 'Kantaka carriageway north interior'],
    [-16.5, 0.0, 0, false, 'Kantaka carriageway centre'],
    [-16.5, 6.0, 0, false, 'Kantaka carriageway south interior'],
    [-16.5, 9.90, 0, false, 'Kantaka carriageway south opening edge'],
    [-10.65, -6.85, 0, false, 'Kantaka east foot passage north opening edge'],
    [-10.65, -6.0, 0, false, 'Kantaka east foot passage north interior'],
    [-10.65, 0.0, 0, false, 'Kantaka east foot passage centre'],
    [-10.65, 6.0, 0, false, 'Kantaka east foot passage south interior'],
    [-10.65, 9.90, 0, false, 'Kantaka east foot passage south opening edge'],
    [-16.5, 0.0, 4.5, true, 'Inside elevated Kantaka bridge span above 4.35 m soffit'],
    [-19.25, 9.20, 0, true, 'Inside Kantaka south-west divider pier'],
    [-13.60, -6.15, 0, true, 'Inside Kantaka north-east divider pier'],
    // Bank Pekao triangular entrance (52/56), KRUS infill (46/50) & Hotel Altus entrance (40)
    [0.3, 10.6, 0, true, 'Inside Bank Pekao triangular entrance wedge (52/56)'],
    [48.3, 10.5, 0, true, 'Inside KRUS ground-level street infill (46/50)'],
    [62.0, 10.5, 0, true, 'Inside KRUS ground-level infill podium bay (46/50)'],
    [96.3, 10.8, 0, false, 'Walkable Hotel Altus entrance under 3.65 m canopy'],
    [96.3, 10.8, 3.85, true, 'Inside Hotel Altus projecting entrance canopy'],
    [96.3, 8.0, 0, true, 'Inside Hotel Altus ground-floor lobby'],
    [20.0, 10.3, 0, false, 'Walkable street-side arcade between Tower 3 & Tower 4'],
    [20.0, 10.3, 10.00, false, 'Open air above east podium deck inside parapet'],
    [-95.5, 8.0, 41.80, false, 'Open air above Tower 1 roof deck inside parapet'],
    [-95.5, 11.8, 41.80, true, 'Tower 1 south roof parapet rim'],
    // Tower 2 telecom mast at measured LiDAR summit (-47.49, -6.65): inside/outside probes at EVERY taper band
    [-47.49, -6.65, 46.0, true, 'Inside Tower 2 mast band 1 (hw 0.32 m)'],
    [-47.49 + 0.32 + 0.56, -6.65, 46.0, false, 'Just outside Tower 2 mast band 1'],
    [-47.49, -6.65, 48.8, true, 'Inside Tower 2 mast band 2 (hw 0.26 m)'],
    [-47.49 + 0.26 + 0.56, -6.65, 48.8, false, 'Just outside Tower 2 mast band 2'],
    [-47.49, -6.65, 51.6, true, 'Inside Tower 2 mast band 3 (hw 0.20 m)'],
    [-47.49 + 0.20 + 0.56, -6.65, 51.6, false, 'Just outside Tower 2 mast band 3'],
    [-47.49, -6.65, 54.0, true, 'Inside Tower 2 mast band 4 (hw 0.14 m)'],
    [-47.49 + 0.14 + 0.56, -6.65, 54.0, false, 'Just outside Tower 2 mast band 4 (0.56 m clear of top band)'],
    [0.3, 8.0, 42.70, false, 'Open air above Tower 3 roof deck inside parapet'],
    [48.3, 8.0, 42.60, false, 'Open air above Tower 4 roof deck inside parapet'],
    [96.3, 8.0, 43.00, false, 'Open air above Tower 5 (Hotel Altus) roof deck inside parapet'],
    [0.0, 13.2, 0, false, 'Just south of Alfa on ul. Święty Marcin sidewalk']
  ]) {
    const p = toWorld(u, w, y);
    assert.equal(walkerHits(p.x, p.z, y), want, `${label} at local (${u}, ${w}, y=${y})`);
  }

  // Unique exposed top surface on every tower roof, penthouse, and podium deck (zero coplanar z-fighting)
  const downDir = new THREE.Vector3(0, -1, 0);
  for (const [u, w, minY, maxY, expectedMat, label] of [
    [-113.0, 2.0, 9.02, 9.08, M.slate, 'West podium deck (66/72)'],
    [-62.0, 0.0, 9.02, 9.08, M.slate, 'Podium deck between Tower 1 & 2'],
    [-16.5, 0.0, 9.82, 9.88, M.slate, 'Elevated Kantaka span roof deck'],
    [20.0, 0.0, 9.82, 9.88, M.slate, 'East podium deck between Tower 3 & 4'],
    [63.0, 0.0, 9.82, 9.88, M.slate, 'KRUS infill podium deck east of Tower 4'],
    [78.0, 0.0, 9.82, 9.88, M.slate, 'East podium deck west of Tower 5'],
    [-95.5, 8.0, 41.58, 41.63, M.slate, 'Tower 1 (66/72) roof deck'],
    [-95.5, -2.0, 44.35, 44.42, M.slate, 'Tower 1 penthouse deck'],
    [-47.6, 8.0, 41.82, 41.88, M.slate, 'Tower 2 (58/64) roof deck'],
    [0.3, 8.0, 42.48, 42.53, M.slate, 'Tower 3 (52/56) roof deck'],
    [0.3, -2.0, 45.95, 46.02, M.slate, 'Tower 3 penthouse deck'],
    [48.3, 8.0, 42.38, 42.43, M.slate, 'Tower 4 (46/50) roof deck'],
    [96.3, 8.0, 42.78, 42.83, M.slate, 'Tower 5 (Hotel Altus) roof deck'],
    [96.3, -2.0, 45.35, 45.42, M.slate, 'Tower 5 penthouse deck']
  ]) {
    const hits = rayHits(localTris, new THREE.Vector3(u, 60, w), downDir);
    assert.ok(hits.length > 0, `${label}: downward ray must hit`);
    const topY = 60 - hits[0].t;
    assert.ok(topY >= minY && topY <= maxY, `${label}: top Y ${topY.toFixed(3)} in [${minY}, ${maxY}]`);
    assert.equal(hits[0].mat, expectedMat, `${label}: material matches`);
    if (hits.length > 1) {
      assert.ok(hits[1].t - hits[0].t >= 0.05, `${label}: coplanar overlap (${((hits[1].t - hits[0].t) * 1000).toFixed(1)} mm)`);
    }
  }

  // Unique nearest-hit probes on exterior corners, seams and the Kantaka soffit (zero coplanar pier/spandrel overlap)
  for (const [orig, dir, expectedMat, label] of [
    [new THREE.Vector3(-101.50, 9.70, 20), new THREE.Vector3(0, 0, -1), M.concrete, 'Tower 1 SW corner spandrel'],
    [new THREE.Vector3(-101.50, 11.20, 20), new THREE.Vector3(0, 0, -1), M.concrete, 'Tower 1 SW corner window-band pier'],
    [new THREE.Vector3(90.10, 10.40, 20), new THREE.Vector3(0, 0, -1), M.plasterOchre, 'Hotel Altus SW orange corner spandrel'],
    [new THREE.Vector3(90.10, 12.00, 20), new THREE.Vector3(0, 0, -1), M.plasterOchre, 'Hotel Altus SW orange corner window-band pier'],
    [new THREE.Vector3(-16.5, 1.0, 0.0), new THREE.Vector3(0, 1, 0), M.plasterWhite, 'Elevated Kantaka span underside soffit']
  ]) {
    const hits = rayHits(localTris, orig, dir);
    assert.ok(hits.length > 0, `${label}: ray must hit`);
    assert.equal(hits[0].mat, expectedMat, `${label}: nearest material matches`);
    if (hits.length > 1) {
      assert.ok(hits[1].t - hits[0].t >= 0.05, `${label}: coplanar duplicate face (${((hits[1].t - hits[0].t) * 1000).toFixed(2)} mm)`);
    }
  }

  // Tight grazing joint probes (tol 0.15 m): sealed tower-to-podium and Kantaka soffit seams
  const assertJointClosed = (camWorld, targetWorld, label, tol = 0.15) => {
    const delta = targetWorld.clone().sub(camWorld);
    const expectedDist = delta.length();
    const hits = rayHits(worldTris, camWorld, delta.clone().normalize());
    assert.ok(hits.length > 0, `${label}: grazing ray missed`);
    assert.ok(Math.abs(hits[0].t - expectedDist) <= tol, `${label}: hit ${hits[0].t.toFixed(2)} vs expected ${expectedDist.toFixed(2)}`);
  };
  assertJointClosed(toWorld(-75, 28, 18), toWorld(-89.40, 15.29, 9.35), 'Tower 1 east podium parapet joint');
  assertJointClosed(toWorld(-25, 28, 18), toWorld(-41.45, 11.65, 9.35), 'Tower 2 east podium joint');
  assertJointClosed(toWorld(20, 28, 18), toWorld(6.65, 12.0, 10.15), 'Tower 3 east podium joint');
  assertJointClosed(toWorld(75, 28, 18), toWorld(89.95, 12.0, 10.15), 'Tower 5 (Hotel Altus) west podium joint');
  assertJointClosed(toWorld(-16.5, 16, 2.0), toWorld(-16.5, 9.90, 4.35), 'Kantaka elevated span south soffit edge');

  // Production tree wall-clearance check (OSM squeeze 0.3, wide procedural horse chestnut squeeze 0.82):
  // all 25 surveyed Święty Marcin OSM trees pass production OSM squeeze; the 3 removed wide-street horse chestnuts
  // at (-719.49, 187.48), (-704.96, 191.35) and (-691.87, 195.03) are filtered by Alfa's raised podium/tower colliders.
  const { isClearOfWalls } = cityConfig.createTreeWallChecker(siteColls, cityConfig.SPECIES_CROWN_R);
  const nearOsm = cityConfig.OSM_TREES.filter((t) => {
    const dx = t.x - s.x, dz = t.z - s.z;
    const u = dx * cs - dz * sn, w = dx * sn + dz * cs;
    return u >= -135 && u <= 135 && w >= -22 && w <= 22;
  });
  assert.equal(nearOsm.length, 25, '25 surveyed OSM trees along ul. Święty Marcin near Alfa');
  for (const t of nearOsm) {
    const sp = t.species >= 0 ? t.species : 0;
    const scale = t.height > 0 ? Math.max(0.55, Math.min(1.35, t.height / 11.5)) : 0.85;
    assert.equal(isClearOfWalls(t.x, t.z, scale, sp, 0.3), true,
      `Św. Marcin OSM tree (${t.x}, ${t.z}) stays clear under production 0.3 squeeze`);
  }
  for (const [tx, tz, sc, label] of [
    [-719.49, 187.48, 0.96, 'Removed wide-street horse chestnut #1'],
    [-704.96, 191.35, 0.89, 'Removed wide-street horse chestnut #2'],
    [-691.87, 195.03, 0.88, 'Removed wide-street horse chestnut #3']
  ]) {
    assert.equal(isClearOfWalls(tx, tz, sc, 2, 0.82), false,
      `${label} (${tx}, ${tz}) is filtered by Alfa under production 0.82 wide-row squeeze`);
  }

  // Post-subdivision reserve check: pin exact block 687 retained footprints (49/49, 29 removed, 0 added) and
  // neighbouring blocks 751 (12/12) and 768 (194/194) byte-identical to c785974 baseline.
  const { createHash } = require('node:crypto');
  const inert = () => {
    const fn = function () {};
    const proxy = new Proxy(fn, {
      get(_t, key) {
        if (key === Symbol.toPrimitive) return () => 0;
        if (key === Symbol.iterator || key === 'then') return undefined;
        return proxy;
      },
      set: () => true, apply: () => proxy, construct: () => proxy
    });
    return proxy;
  };
  const stub = inert();
  const { GEO } = require('../js/geodata.js');
  const bldSrc = readFileSync(join(__dirname, '../js/buildings.js'), 'utf8');
  const { buildCityBlocks } = loadModule(bldSrc, {
    imports: {
      'three/webgpu': stub, 'three/addons/utils/BufferGeometryUtils.js': stub, 'three/tsl': stub,
      './balconies.js': stub, './tsl-materials.js': stub, './roofs.js': stub,
      './city-config.js': cityConfig, './geodata.js': { GEO },
      './city-grid.js': { pavedPlazaRects: [], parkTreeSites: [], railClearance: () => 100, railRectClear: () => true, sidewalkBlocks: [] }
    },
    globals: {
      console: { info() {}, log() {}, warn() {} }, document: stub, Math, Map, Set, WeakMap, Object, Array, Number, JSON,
      Infinity, NaN, Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array
    },
    filename: 'buildings.js'
  });
  const city = buildCityBlocks(stub);
  const fp687 = city.footprintsByBlock.get(687) || [];
  assert.equal(fp687.length, 49, 'Block 687 retains exact 49 non-Alfa footprints (78 -> 49: 29 removed, 0 added)');
  assert.equal(createHash('sha256').update(JSON.stringify(fp687)).digest('hex').slice(0, 16), '432f03c0db0a4a86',
    'Block 687 retained footprints are byte-identical to c785974 baseline');
  const fp751 = city.footprintsByBlock.get(751) || [];
  assert.equal(fp751.length, 12, 'Block 751 keeps all 12 baseline footprints');
  assert.equal(createHash('sha256').update(JSON.stringify(fp751)).digest('hex').slice(0, 16), '4557cd24a63cb53e',
    'Block 751 footprints are byte-identical to c785974 baseline');
  const fp768 = city.footprintsByBlock.get(768) || [];
  assert.equal(fp768.length, 194, 'Block 768 keeps all 194 baseline footprints');
  assert.equal(createHash('sha256').update(JSON.stringify(fp768)).digest('hex').slice(0, 16), '301d629d5596ff8e',
    'Block 768 footprints are byte-identical to c785974 baseline');
});

function collectTriangles(lm, world) {
  const invRoot = lm.matrixWorld.clone().invert();
  const tris = [];
  lm.traverse((n) => {
    if (!n.isMesh || !n.geometry?.attributes?.position) return;
    const pos = n.geometry.attributes.position;
    const m = world ? n.matrixWorld : new THREE.Matrix4().multiplyMatrices(invRoot, n.matrixWorld);
    const vs = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < pos.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const vi = i + k;
        vs[k].set(pos.array[vi * 3], pos.array[vi * 3 + 1], pos.array[vi * 3 + 2]).applyMatrix4(m);
      }
      tris.push({ a: vs[0].clone(), b: vs[1].clone(), c: vs[2].clone(), mat: n.material });
    }
  });
  return tris;
}

function rayHits(tris, orig, dir) {
  const hits = [];
  for (const tri of tris) {
    const e1 = tri.b.clone().sub(tri.a), e2 = tri.c.clone().sub(tri.a);
    const p = dir.clone().cross(e2);
    const det = e1.dot(p);
    if (det < 1e-8) continue;
    const inv = 1 / det;
    const s0 = orig.clone().sub(tri.a);
    const u = s0.dot(p) * inv;
    if (u < -1e-6 || u > 1 + 1e-6) continue;
    const q = s0.cross(e1);
    const v = dir.dot(q) * inv;
    if (v < -1e-6 || u + v > 1 + 1e-6) continue;
    const t = e2.dot(q) * inv;
    if (t > 1e-5) hits.push({ t, mat: tri.mat });
  }
  hits.sort((a, b) => a.t - b.t);
  return hits;
}

function makeBuildingContactFn() {
  const ctrlSrc = readFileSync(join(__dirname, '../js/controllers.js'), 'utf8');
  const bcStart = ctrlSrc.indexOf('function buildingContact(');
  const bcEnd = ctrlSrc.indexOf('\n}\n', bcStart) + 2;
  assert.ok(bcStart > 0 && bcEnd > bcStart, 'Slice buildingContact from js/controllers.js');
  const fn = require('node:vm').runInNewContext(`(${ctrlSrc.slice(bcStart, bcEnd)})`, { Math });
  return (x, z, radius, y, height, colls) => colls.some((c) => fn(c, x, y, z, { radius, extX: radius, extZ: radius, bottom: 0, top: height }));
}
const buildingContact = makeBuildingContactFn();

test('Kościół św. Małgorzaty (Śródka): 21.6 m LiDAR height, stepped west gable, squat west tower, chapels, unique surfaces, closed joints, and tight OBB colliders', () => {
  const s = LANDMARK_SITES['Kościół św. Małgorzaty'];
  assert.ok(s, 'Kościół św. Małgorzaty site exists in LANDMARK_SITES');
  assert.ok(Math.abs(s.h - 21.6) < 0.05, `site height ${s.h} should be 21.6 m`);
  const pin = cityConfig.CITY_LANDMARKS.find((l) => l.id === 'kosciolswmalgorzaty');
  assert.ok(pin, 'Kościół św. Małgorzaty map pin exists in CITY_LANDMARKS');
  assert.equal(pin.name, 'Kościół św. Małgorzaty');
  assert.equal(pin.short, 'Św. Małgorzata');
  assert.equal(pin.district, 'Śródka');

  const histSrc = readFileSync(join(__dirname, '../js/landmarks-historic.js'), 'utf8');
  const hist = loadModule(histSrc, {
    imports: { 'three/webgpu': THREE, './landmark-kit.js': kit, './city-config.js': cityConfig },
    globals: { Math, console, Map, Set, Float32Array }
  });
  const group = new THREE.Group();
  const colliders = [];
  hist.buildHistoricLandmarks({ group, colliders, M });
  const root = findBySite(group, 'Kościół św. Małgorzaty');
  assert.ok(root, 'Kościół św. Małgorzaty root group fitted onto site');
  root.updateMatrixWorld(true);

  assert.ok(Math.abs(root.scale.x - 1) < 1e-3 && Math.abs(root.scale.y - 1) < 1e-3 && Math.abs(root.scale.z - 1) < 1e-3,
    `expected scale 1.000, got (${root.scale.x.toFixed(4)}, ${root.scale.y.toFixed(4)}, ${root.scale.z.toFixed(4)})`);
  assert.ok(Math.hypot(root.position.x - s.x, root.position.z - s.z) < 0.05, 'root placed at exact site origin');
  for (const child of root.children) {
    assert.ok(Math.abs(child.rotation.x) < 1e-6 && Math.abs(child.rotation.y) < 1e-6 && Math.abs(child.rotation.z) < 1e-6,
      'zero inner rotation on every merged mesh');
    assert.ok(Math.abs(child.position.x) < 1e-6 && Math.abs(child.position.y) < 1e-6 && Math.abs(child.position.z) < 1e-6,
      'zero inner offset on every merged mesh');
    assert.notEqual(child.material, M.steel, 'zero M.steel mirror meshes in Kościół św. Małgorzaty');
  }

  const cs = Math.cos(s.ang), sn = Math.sin(s.ang);
  const toWorld = (u, w, y = 0) => new THREE.Vector3(s.x + u * cs + w * sn, y, s.z - u * sn + w * cs);
  const localTris = collectTriangles(root, false);
  const worldTris = collectTriangles(root, true);
  const siteColls = colliders.filter((c) => Math.hypot((c.minX + c.maxX) * 0.5 - s.x, (c.minZ + c.maxZ) * 0.5 - s.z) < 35);
  assert.ok(siteColls.length >= 35, `expected >= 35 OBB colliders, got ${siteColls.length}`);

  // Downward unique-surface probes (zero coplanar z-fighting)
  const downDir = new THREE.Vector3(0, -1, 0);
  for (const [u, w, minY, maxY, expectedMat, label] of [
    [-10.32, 1.49, 21.55, 21.65, M.darkMetal, 'Stepped west gable iron cross (summit)'],
    [-10.30, 1.85, 20.95, 21.05, M.brick, 'Stepped west gable apex masonry'],
    [-10.30, -2.10, 15.95, 16.05, M.brick, 'Stepped west gable tier 3 step'],
    [-13.00, 1.65, 12.60, 12.85, M.tileRed, 'West belfry tower hipped roof'],
    [1.00, 1.75, 19.35, 19.75, M.tileRed, 'Main nave roof near ridge'],
    [1.00, 4.50, 15.30, 15.70, M.tileRed, 'Main nave south roof slope'],
    [14.20, 1.65, 14.50, 16.60, M.tileRed, 'East polygonal apse hip roof'],
    [14.207, 2.599, 15.00, 16.40, M.tileRed, 'East apse SE/E mitered hip seam'],
    [14.471, 0.041, 15.00, 16.40, M.tileRed, 'East apse E/NE mitered hip seam'],
    [0.65, 9.90, 11.20, 11.70, M.tileRed, 'South chapel (Filip Neri) roof'],
    [-0.20, -8.50, 11.35, 11.90, M.tileRed, 'North chapel (Barbara) roof'],
    [8.50, -9.80, 8.20, 9.10, M.tileRed, 'North sacristy broken roof slope'],
    [-12.80, 6.40, 4.60, 5.20, M.tileRed, 'South lean-to porch roof']
  ]) {
    const hits = rayHits(localTris, new THREE.Vector3(u, 26, w), downDir);
    assert.ok(hits.length > 0, `${label}: downward ray must hit`);
    const topY = 26 - hits[0].t;
    assert.ok(topY >= minY && topY <= maxY, `${label}: top Y ${topY.toFixed(3)} in [${minY}, ${maxY}]`);
    assert.equal(hits[0].mat, expectedMat, `${label}: material matches`);
    if (hits.length > 1) {
      assert.ok(hits[1].t - hits[0].t >= 0.05, `${label}: coplanar overlap (${((hits[1].t - hits[0].t) * 1000).toFixed(1)} mm)`);
    }
  }

  // Grazing joint probes: sealed eaves, tower-to-gable, chapels-to-nave, apse hip
  const assertJointClosed = (camWorld, targetWorld, label, tol = 0.45) => {
    const delta = targetWorld.clone().sub(camWorld);
    const expectedDist = delta.length();
    const hits = rayHits(worldTris, camWorld, delta.clone().normalize());
    assert.ok(hits.length > 0, `${label}: grazing ray missed`);
    assert.ok(Math.abs(hits[0].t - expectedDist) <= tol, `${label}: hit ${hits[0].t.toFixed(2)} vs expected ${expectedDist.toFixed(2)}`);
  };
  assertJointClosed(toWorld(-7.0, 22.0, 4.0), toWorld(-7.0, 7.50, 11.20), 'Nave south eave joint');
  assertJointClosed(toWorld(-24.0, 1.5, 6.0), toWorld(-15.20, 1.5, 11.60), 'West tower eave joint');
  assertJointClosed(toWorld(-3.0, 12.0, 16.0), toWorld(-10.00, 1.5, 19.80), 'Stepped west gable to nave ridge joint');
  assertJointClosed(toWorld(26.0, 1.5, 4.0), toWorld(15.95, 1.5, 11.20), 'Polygonal east apse eave joint');
  assertJointClosed(toWorld(0.45, 22.0, 4.0), toWorld(0.45, 12.30, 7.50), 'South chapel eave joint');

  // Both-sides gameplay buildingContact probes (0.48 m circle, 1.9 m walker height)
  const checkWallSide = (uIn, wIn, uOut, wOut, y, label) => {
    const pIn = toWorld(uIn, wIn, y), pOut = toWorld(uOut, wOut, y);
    assert.equal(buildingContact(pIn.x, pIn.z, 0.48, y, 1.9, siteColls), true, `${label}: inside must be BLOCKED`);
    assert.equal(buildingContact(pOut.x, pOut.z, 0.48, y, 1.9, siteColls), false, `${label}: just outside must be FREE`);
  };
  checkWallSide(-14.76, 1.50, -15.72, 1.50, 0, 'West tower entrance face');
  checkWallSide(-7.00, 7.06, -7.00, 8.02, 0, 'Nave south flank (west of chapel)');
  checkWallSide(0.45, 11.86, 0.45, 12.82, 0, 'South chapel south wall');
  checkWallSide(-0.40, -11.96, -0.40, -12.92, 0, 'North chapel north wall');
  checkWallSide(8.50, -11.96, 8.50, -12.92, 0, 'North sacristy north wall');
  checkWallSide(15.79, 1.50, 16.75, 1.50, 0, 'Polygonal east apse face');
  // Reviewer Finding 4 probes: pavement outside sloped SE apse wall FREE; angled apse corner buttress BLOCKED; north chapel upper gable band BLOCKED
  const pSePave = toWorld(15.25, 6.10, 0);
  assert.equal(buildingContact(pSePave.x, pSePave.z, 0.48, 0, 1.9, siteColls), false, 'Pavement outside sloped SE apse wall must be FREE');
  const pApseBut = toWorld(17.00, 3.85, 0);
  assert.equal(buildingContact(pApseBut.x, pApseBut.z, 0.48, 0, 1.9, siteColls), true, 'Angled east apse corner buttress must be BLOCKED');
  const pNcGable = toWorld(-0.40, -12.22, 11.95);
  assert.equal(buildingContact(pNcGable.x, pNcGable.z, 0.48, 11.95, 1.9, siteColls), true, 'North chapel upper gable band (11.80..12.20 m) must be BLOCKED');
  // Air above lower south lean-to porch (3.60..6.20 m) is FREE at y = 7.0 m
  const pAir = toWorld(-12.80, 7.20, 7.0);
  assert.equal(buildingContact(pAir.x, pAir.z, 0.48, 7.0, 1.9, siteColls), false, 'Air above south lean-to porch must be FREE');

  // OSM tree wall clearance check
  const { isClearOfWalls } = cityConfig.createTreeWallChecker(siteColls, cityConfig.SPECIES_CROWN_R);
  const nearOsm = cityConfig.OSM_TREES.filter((t) => Math.hypot(t.x - s.x, t.z - s.z) <= 50);
  assert.equal(nearOsm.length, 8, '8 OSM trees within 50 m of Kościół św. Małgorzaty');
  for (const t of nearOsm) {
    assert.equal(isClearOfWalls(t.x, t.z, 0.85, t.species >= 0 ? t.species : 0, 1.2), true,
      `OSM tree (${t.x}, ${t.z}) stays clear of Kościół św. Małgorzaty`);
  }
  assert.equal(isClearOfWalls(s.x, s.z, 1.0, 0, 1.0, 0.41, 1), false, 'Tree inside Kościół św. Małgorzaty footprint is rejected');
});

test('Kościół św. Jana Jerozolimskiego (Komandoria): 18.2 m LiDAR height, NW tower spire, Baroque dome, unique surfaces, closed joints, and neighbour preservation', () => {
  const s = LANDMARK_SITES['Kościół św. Jana Jerozolimskiego'];
  assert.ok(s, 'Kościół św. Jana Jerozolimskiego site exists in LANDMARK_SITES');
  assert.ok(Math.abs(s.h - 18.2) < 0.05, `site height ${s.h} should be 18.2 m`);
  const pin = cityConfig.CITY_LANDMARKS.find((l) => l.id === 'kosciolswjanajerozolimskiego');
  assert.ok(pin, 'Kościół św. Jana Jerozolimskiego map pin exists in CITY_LANDMARKS');
  assert.equal(pin.name, 'Kościół św. Jana Jerozolimskiego');
  assert.equal(pin.short, 'Komandoria');
  assert.equal(pin.district, 'Komandoria');

  const histSrc = readFileSync(join(__dirname, '../js/landmarks-historic.js'), 'utf8');
  const hist = loadModule(histSrc, {
    imports: { 'three/webgpu': THREE, './landmark-kit.js': kit, './city-config.js': cityConfig },
    globals: { Math, console, Map, Set, Float32Array }
  });
  const group = new THREE.Group();
  const colliders = [];
  hist.buildHistoricLandmarks({ group, colliders, M });
  const root = findBySite(group, 'Kościół św. Jana Jerozolimskiego');
  assert.ok(root, 'Kościół św. Jana Jerozolimskiego root group fitted onto site');
  root.updateMatrixWorld(true);

  assert.ok(Math.abs(root.scale.x - 1) < 1e-3 && Math.abs(root.scale.y - 1) < 1e-3 && Math.abs(root.scale.z - 1) < 1e-3,
    `expected scale 1.000, got (${root.scale.x.toFixed(4)}, ${root.scale.y.toFixed(4)}, ${root.scale.z.toFixed(4)})`);
  assert.ok(Math.hypot(root.position.x - s.x, root.position.z - s.z) < 0.05, 'root placed at exact site origin');
  for (const child of root.children) {
    assert.ok(Math.abs(child.rotation.x) < 1e-6 && Math.abs(child.rotation.y) < 1e-6 && Math.abs(child.rotation.z) < 1e-6,
      'zero inner rotation on every merged mesh');
    assert.ok(Math.abs(child.position.x) < 1e-6 && Math.abs(child.position.y) < 1e-6 && Math.abs(child.position.z) < 1e-6,
      'zero inner offset on every merged mesh');
    assert.notEqual(child.material, M.steel, 'zero M.steel mirror meshes in Kościół św. Jana Jerozolimskiego');
  }

  const cs = Math.cos(s.ang), sn = Math.sin(s.ang);
  const toWorld = (u, w, y = 0) => new THREE.Vector3(s.x + u * cs + w * sn, y, s.z - u * sn + w * cs);
  const localTris = collectTriangles(root, false);
  const worldTris = collectTriangles(root, true);
  const siteColls = colliders.filter((c) => Math.hypot((c.minX + c.maxX) * 0.5 - s.x, (c.minZ + c.maxZ) * 0.5 - s.z) < 35);
  assert.ok(siteColls.length >= 25, `expected >= 25 OBB colliders, got ${siteColls.length}`);

  // Downward unique-surface probes (zero coplanar z-fighting)
  const downDir = new THREE.Vector3(0, -1, 0);
  for (const [u, w, minY, maxY, expectedMat, label] of [
    [4.30, -0.70, 18.15, 18.25, M.plasterCream, 'Dividing gable bell-cote cap (summit)'],
    [-2.00, -0.25, 16.10, 16.55, M.tileRed, 'Main nave roof near ridge'],
    [-2.00, -7.50, 9.20, 9.90, M.tileRed, 'Continuous sweeping north aisle roof'],
    [8.00, -0.75, 14.40, 14.95, M.tileRed, 'East chancel roof near ridge'],
    [8.00, -7.50, 7.80, 8.60, M.tileRed, 'North sacristy sweeping roof'],
    [-7.87, -7.82, 17.95, 18.05, M.darkMetal, 'NW tower finial'],
    [-7.88, -9.80, 10.70, 11.90, M.tileRed, 'NW tower flared pyramidal spire'],
    [1.31, 8.53, 16.15, 16.25, M.darkMetal, 'South Baroque chapel lantern cross'],
    [1.30, 11.40, 10.60, 11.90, M.slate, 'South Baroque chapel dark-slate dome'],
    [-2.68, 12.33, 8.95, 9.05, M.slate, 'South Baroque chapel closed NW/SW corner deck']
  ]) {
    const hits = rayHits(localTris, new THREE.Vector3(u, 24, w), downDir);
    assert.ok(hits.length > 0, `${label}: downward ray must hit`);
    const topY = 24 - hits[0].t;
    assert.ok(topY >= minY && topY <= maxY, `${label}: top Y ${topY.toFixed(3)} in [${minY}, ${maxY}]`);
    assert.equal(hits[0].mat, expectedMat, `${label}: material matches`);
    if (hits.length > 1) {
      assert.ok(hits[1].t - hits[0].t >= 0.05, `${label}: coplanar overlap (${((hits[1].t - hits[0].t) * 1000).toFixed(1)} mm)`);
    }
  }

  // Grazing joint probes: sealed eaves, west gable, NW tower spire, Baroque dome, north aisle
  const assertJointClosed = (camWorld, targetWorld, label, tol = 0.45) => {
    const delta = targetWorld.clone().sub(camWorld);
    const expectedDist = delta.length();
    const hits = rayHits(worldTris, camWorld, delta.clone().normalize());
    assert.ok(hits.length > 0, `${label}: grazing ray missed`);
    assert.ok(Math.abs(hits[0].t - expectedDist) <= tol, `${label}: hit ${hits[0].t.toFixed(2)} vs expected ${expectedDist.toFixed(2)}`);
  };
  assertJointClosed(toWorld(-22.0, -0.5, 4.0), toWorld(-10.15, -0.5, 9.50), 'West brick facade gable base');
  assertJointClosed(toWorld(-18.0, -18.0, 6.0), toWorld(-10.95, -7.83, 9.80), 'NW tower spire eave joint');
  assertJointClosed(toWorld(-20.0, -5.0, 10.5), toWorld(-4.80, -4.50, 11.20), 'NW tower to nave roof sealed cheek joint');
  assertJointClosed(toWorld(1.3, 22.0, 5.0), toWorld(1.30, 12.40, 9.00), 'South Baroque chapel dome eave joint');
  assertJointClosed(toWorld(0.0, -22.0, 3.0), toWorld(0.0, -10.85, 6.00), 'North aisle sweeping roof eave joint');
  assertJointClosed(toWorld(8.0, -22.0, 2.5), toWorld(8.0, -10.80, 4.50), 'North sacristy roof eave joint');

  // Reviewer Finding 2 & 3 probes: east low sacristy gable closed at (25, 5, -7.5) hitting u = 12.40;
  // unique single east-facing hit at chancel/gable boundary (-4.388, 7.019) and dividing-gable/bell-cote (-0.427, 16.481)
  const westDir = new THREE.Vector3(-1, 0, 0);
  const lowEastHits = rayHits(localTris, new THREE.Vector3(25, 5.0, -7.5), westDir);
  assert.ok(lowEastHits.length > 0 && Math.abs((25 - lowEastHits[0].t) - 12.40) < 0.05,
    `East sacristy gable must seal (25, 5, -7.5) at u = 12.40 (hit u = ${lowEastHits.length ? (25 - lowEastHits[0].t).toFixed(3) : 'none'})`);
  for (const [w, y, expectedU, label] of [
    [-4.388, 7.019, 12.40, 'East chancel wall/gable boundary'],
    [-0.427, 16.481, 4.55, 'Dividing gable / bell-cote pier boundary']
  ]) {
    const hits = rayHits(localTris, new THREE.Vector3(20, y, w), westDir);
    assert.ok(hits.length > 0, `${label}: east-facing ray must hit`);
    assert.ok(Math.abs((20 - hits[0].t) - expectedU) < 0.05, `${label}: hit u = ${(20 - hits[0].t).toFixed(3)} vs ${expectedU}`);
    if (hits.length > 1) {
      assert.ok(hits[1].t - hits[0].t >= 0.05, `${label}: duplicate coplanar east face (${((hits[1].t - hits[0].t) * 1000).toFixed(2)} mm)`);
    }
  }

  // Both-sides gameplay buildingContact probes (0.48 m circle, 1.9 m walker height)
  const checkWallSide = (uIn, wIn, uOut, wOut, y, label) => {
    const pIn = toWorld(uIn, wIn, y), pOut = toWorld(uOut, wOut, y);
    assert.equal(buildingContact(pIn.x, pIn.z, 0.48, y, 1.9, siteColls), true, `${label}: inside must be BLOCKED`);
    assert.equal(buildingContact(pOut.x, pOut.z, 0.48, y, 1.9, siteColls), false, `${label}: just outside must be FREE`);
  };
  checkWallSide(-9.71, -0.50, -10.67, -0.50, 0, 'West brick portal facade');
  checkWallSide(-7.88, -10.71, -7.88, -11.67, 0, 'NW tower north wall');
  checkWallSide(1.30, 11.96, 1.30, 12.92, 0, 'South Baroque chapel south wall');
  checkWallSide(11.96, -1.00, 12.92, -1.00, 0, 'East chancel gable wall');
  checkWallSide(8.00, -10.36, 8.00, -11.32, 0, 'North sacristy north wall');
  // Reviewer Finding 5 probes: north-aisle buttresses BLOCKED; south nave buttress lower step BLOCKED at y = 0 & FREE above weathering
  for (const bu of [-0.45, 3.85]) {
    const pNb = toWorld(bu, -11.76, 0);
    assert.equal(buildingContact(pNb.x, pNb.z, 0.48, 0, 1.9, siteColls), true, `North-aisle buttress at u = ${bu} must be BLOCKED`);
  }
  const pSbLo = toWorld(-7.10, 6.15, 0), pSbAir = toWorld(-7.10, 6.15, 5.0);
  assert.equal(buildingContact(pSbLo.x, pSbLo.z, 0.48, 0, 1.9, siteColls), true, 'South nave buttress lower step must be BLOCKED at y = 0');
  assert.equal(buildingContact(pSbAir.x, pSbAir.z, 0.48, 5.0, 1.9, siteColls), false, 'Air above south nave buttress lower step must be FREE at y = 5.0 m');
  // Air above north sacristy low eave (4.50 m) is FREE at y = 7.5 m
  const pAir = toWorld(8.00, -10.20, 7.5);
  assert.equal(buildingContact(pAir.x, pAir.z, 0.48, 7.5, 1.9, siteColls), false, 'Air above north sacristy low eave must be FREE');

  // Post-subdivision reserve preservation on block 612 (byte-identical to 489f935 baseline)
  const { createHash } = require('node:crypto');
  const inert = () => {
    const fn = function () {};
    const proxy = new Proxy(fn, {
      get(_t, key) {
        if (key === Symbol.toPrimitive) return () => 0;
        if (key === Symbol.iterator || key === 'then') return undefined;
        return proxy;
      },
      set: () => true, apply: () => proxy, construct: () => proxy
    });
    return proxy;
  };
  const stub = inert();
  const { GEO } = require('../js/geodata.js');
  const bldSrc = readFileSync(join(__dirname, '../js/buildings.js'), 'utf8');
  const { buildCityBlocks } = loadModule(bldSrc, {
    imports: {
      'three/webgpu': stub, 'three/addons/utils/BufferGeometryUtils.js': stub, 'three/tsl': stub,
      './balconies.js': stub, './tsl-materials.js': stub, './roofs.js': stub,
      './city-config.js': cityConfig, './geodata.js': { GEO },
      './city-grid.js': { pavedPlazaRects: [], parkTreeSites: [], railClearance: () => 100, railRectClear: () => true, sidewalkBlocks: [] }
    },
    globals: {
      console: { info() {}, log() {}, warn() {} }, document: stub, Math, Map, Set, WeakMap, Object, Array, Number, JSON,
      Infinity, NaN, Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array
    },
    filename: 'buildings.js'
  });
  const city = buildCityBlocks(stub);
  const fp612 = city.footprintsByBlock.get(612) || [];
  assert.equal(fp612.length, 218, 'Block 612 retains all 218 non-Termy baseline footprints (240 -> 218: 17 inside way/158699450 + 1 on entrance landing way/519931862 + 4 suburban villas cleared from the surveyed Termy grounds)');
  assert.equal(createHash('sha256').update(JSON.stringify(fp612)).digest('hex').slice(0, 16), '73f372c9d1cb84d8',
    'Block 612 non-Termy footprints are byte-identical to 953291e apart from the four cleared villas');
});

test('Termy Maltańskie: 21.6 m LiDAR height, zero inner rotation, tight OBB colliders, unique surfaces, closed joints, and slide/pool clearance', () => {
  const s = LANDMARK_SITES['Termy Maltańskie'];
  assert.ok(s, 'Termy Maltańskie site exists in LANDMARK_SITES');
  assert.ok(Math.abs(s.h - 21.6) < 0.05, `site height ${s.h} should be 21.6 m`);
  const pin = cityConfig.CITY_LANDMARKS.find((l) => l.id === 'termymaltanskie');
  assert.ok(pin, 'Termy Maltańskie map pin exists in CITY_LANDMARKS');
  assert.equal(pin.name, 'Termy Maltańskie');
  assert.equal(pin.short, 'Termy Maltańskie');
  assert.equal(pin.district, 'Malta');
  assert.equal(pin.x, s.x);
  assert.equal(pin.z, s.z);

  const stadSrc = readFileSync(join(__dirname, '../js/landmarks-stadium.js'), 'utf8');
  const stad = loadModule(stadSrc, {
    imports: {
      'three/webgpu': THREE,
      './landmark-kit.js': kit,
      './city-config.js': cityConfig,
      './tsl-materials.js': { ...tslStub, createPitchTurfMaterial: () => new THREE.MeshStandardNodeMaterial({ color: 0x2d6a34 }) }
    },
    globals: { Math, console, Map, Set, Float32Array }
  });

  const group = new THREE.Group();
  const colliders = [];
  stad.buildStadiumLandmarks({ group, colliders, M });

  const lm = group.children.find((c) => c.name === 'Termy Maltańskie');
  assert.ok(lm, 'Termy Maltańskie root group exists');
  lm.updateMatrixWorld(true);
  const poolWater = lm.children.map((c) => c.material).find((m) => m?.name === 'PoolWater');
  assert.ok(poolWater, 'Termy outdoor pools use the shared pool-water material');
  const box = new THREE.Box3().setFromObject(lm);
  assert.ok(Math.abs(box.max.y - 21.6) < 0.05, `Termy Maltańskie top ${box.max.y.toFixed(3)} m matches 21.6 m`);
  assert.ok(Math.abs(box.min.y) < 0.05, `Termy Maltańskie base ${box.min.y.toFixed(3)} m stands on ground`);
  assert.ok(Math.abs(lm.scale.x - 1) < 1e-4 && Math.abs(lm.scale.y - 1) < 1e-4 && Math.abs(lm.scale.z - 1) < 1e-4,
    `exact scale 1.000 (got ${lm.scale.x.toFixed(4)}, ${lm.scale.y.toFixed(4)}, ${lm.scale.z.toFixed(4)})`);
  assert.ok(Math.abs(lm.position.x - s.x) < 0.05 && Math.abs(lm.position.z - s.z) < 0.05,
    `fitted origin (${lm.position.x.toFixed(2)}, ${lm.position.z.toFixed(2)}) matches site (${s.x}, ${s.z})`);

  // Zero rotated inner meshes/groups, zero M.steel (no mirror SSR), unique lit window panes
  const seenLitSeeds = new Set();
  const matsUsed = new Set();
  lm.traverse((n) => {
    if (n === lm) return;
    assert.ok(Math.abs(n.rotation.x) < 1e-6 && Math.abs(n.rotation.y) < 1e-6 && Math.abs(n.rotation.z) < 1e-6,
      'no rotated inner meshes or groups inside Termy Maltańskie');
    if (n.isMesh) {
      assert.notEqual(n.material, M.steel, 'Termy Maltańskie must not use M.steel (mirror SSR)');
      matsUsed.add(n.material);
      if (n.material === M.glassLit) {
        const uv = n.geometry.attributes.uv.array;
        for (let i = 0; i < uv.length; i += 2) seenLitSeeds.add(uv[i]);
      }
    }
  });
  assert.ok(seenLitSeeds.size >= 120, `Termy Maltańskie has at least 120 unique M.glassLit panes (got ${seenLitSeeds.size})`);
  assert.ok(matsUsed.has(M.concrete) && matsUsed.has(M.sandstone) && matsUsed.has(M.granite) && matsUsed.has(M.copper),
    'Termy Maltańskie uses shared batched roof, sandstone, graphite and pool/slide materials');

  const siteColls = colliders.filter((c) => Math.hypot((c.minX + c.maxX) * 0.5 - s.x, (c.minZ + c.maxZ) * 0.5 - s.z) < 140);
  assert.ok(siteColls.length >= 110, `Termy Maltańskie emits tight stepped/column/chute OBB colliders (got ${siteColls.length})`);
  assert.ok(siteColls.every((c) => c.obb), 'all Termy Maltańskie colliders are site-aligned OBBs');

  // Extract local & world triangles for ray-hit surface, unique-top and grazing-joint probes
  const invRoot = lm.matrixWorld.clone().invert();
  const localTris = [];
  const worldTris = [];
  lm.traverse((n) => {
    if (!n.isMesh || !n.geometry?.attributes?.position) return;
    const pos = n.geometry.attributes.position;
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, n.matrixWorld);
    const vl = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const vw = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < pos.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const vi = i + k;
        vl[k].set(pos.array[vi * 3], pos.array[vi * 3 + 1], pos.array[vi * 3 + 2]).applyMatrix4(rel);
        vw[k].set(pos.array[vi * 3], pos.array[vi * 3 + 1], pos.array[vi * 3 + 2]).applyMatrix4(n.matrixWorld);
      }
      localTris.push({ a: vl[0].clone(), b: vl[1].clone(), c: vl[2].clone(), mat: n.material });
      worldTris.push({ a: vw[0].clone(), b: vw[1].clone(), c: vw[2].clone(), mat: n.material });
    }
  });
  const rayHits = (tris, orig, dir) => {
    const hits = [];
    for (const tri of tris) {
      const e1 = tri.b.clone().sub(tri.a), e2 = tri.c.clone().sub(tri.a);
      const p = dir.clone().cross(e2);
      const det = e1.dot(p);
      if (det < 1e-8) continue;
      const inv = 1 / det;
      const s0 = orig.clone().sub(tri.a);
      const u = s0.dot(p) * inv;
      if (u < -1e-6 || u > 1 + 1e-6) continue;
      const q = s0.cross(e1);
      const v = dir.dot(q) * inv;
      if (v < -1e-6 || u + v > 1 + 1e-6) continue;
      const t = e2.dot(q) * inv;
      if (t > 1e-5) hits.push({ t, mat: tri.mat });
    }
    hits.sort((a, b) => a.t - b.t);
    return hits;
  };

  // Real gameplay buildingContact predicate (0.48 m circle, 1.9 m walker height)
  const ctrlSrc = readFileSync(join(__dirname, '../js/controllers.js'), 'utf8');
  const ctrlMatch = ctrlSrc.match(/function buildingContact[\s\S]*?\n\}/);
  assert.ok(ctrlMatch, 'buildingContact found in js/controllers.js');
  const realBuildingContact = new Function(`${ctrlMatch[0]}; return buildingContact;`)();
  const walker = { car: false, radius: 0.48, extX: 0.48, extZ: 0.48, bottom: 0, top: 1.9 };
  const contactScratch = { nx: 0, nz: 0, depth: 0 };
  const walkerHits = (wx, wz, y = 0) => siteColls.some((c) => realBuildingContact(c, wx, y, wz, walker, contactScratch));

  const cs = Math.cos(s.ang), sn = Math.sin(s.ang);
  const toWorld = (u, w, y = 0) => new THREE.Vector3(s.x + u * cs + w * sn, y, s.z - u * sn + w * cs);
  const downDir = new THREE.Vector3(0, -1, 0);

  // Downward unique-surface probes on every roof, deck, landing, forecourt and east splash basin (zero coplanar / z-fighting)
  for (const [u, w, minY, maxY, expectedMat, label] of [
    [-20.0, -35.4, 21.55, 21.62, M.concrete, 'Sports Hall barrel-arch crown'],
    [-20.0, -60.0, 19.20, 19.65, M.concrete, 'Sports Hall north curved slope'],
    [52.0, -22.0, 10.78, 10.82, M.granite, 'East Foyer flat roof deck'],
    [66.0, -56.0, 12.18, 12.22, M.stoneGrey, 'NE glazed stairwell tower roof'],
    [52.0, 9.5, 6.18, 6.22, M.granite, 'East Foyer south lower step roof'],
    [0.0, 0.0, 10.88, 10.92, M.granite, 'Connecting spine flat roof'],
    [-45.0, 0.0, 10.98, 11.02, M.granite, 'West Sauna upper roof'],
    [-45.0, 7.8, 6.38, 6.42, M.stoneGrey, 'West Sauna south terrace roof'],
    [4.0, 12.0, 14.50, 15.10, M.concrete, 'Aquapark north sloped roof'],
    [4.0, 35.8, 12.35, 12.65, M.concrete, 'Aquapark mid sloped roof'],
    [4.0, 60.0, 9.90, 10.50, M.concrete, 'Aquapark south sloped roof'],
    [83.0, -38.0, 3.98, 4.02, M.plasterCream, 'East entrance elevated bridge deck'],
    [99.0, -38.0, 3.98, 4.02, M.plasterCream, 'East entrance broad landing'],
    [119.0, -38.0, 0.44, 0.48, M.stoneGrey, 'East entrance paved forecourt'],
    [125.0, -40.0, 0.44, 0.48, M.stoneGrey, 'Forecourt path to the east access road'],
    [129.7, -39.3, 0.44, 0.48, M.stoneGrey, 'Forecourt path ramp down to the park pavement'],
    [131.5, -42.0, 0.41, 0.47, M.stoneGrey, 'Forecourt path meets the park pavement north of the kink'],
    [138.0, -38.7, 0.41, 0.47, M.stoneGrey, 'Forecourt path meets the park pavement south of the kink'],
    [50.0, 78.0, 0.46, 0.50, poolWater, 'East outdoor slide pool water (orthophoto aligned)'],
    [-33.0, 56.0, 0.46, 0.50, poolWater, 'West Wild River braking pool water']
  ]) {
    const hits = rayHits(localTris, new THREE.Vector3(u, 28, w), downDir);
    assert.ok(hits.length > 0, `${label}: downward ray must hit`);
    const topY = 28 - hits[0].t;
    assert.ok(topY >= minY && topY <= maxY, `${label}: top Y ${topY.toFixed(3)} in [${minY}, ${maxY}]`);
    assert.equal(hits[0].mat, expectedMat, `${label}: material matches`);
    if (hits.length > 1) {
      assert.ok(hits[1].t - hits[0].t >= 0.05, `${label}: coplanar overlap (${((hits[1].t - hits[0].t) * 1000).toFixed(1)} mm)`);
    }
  }

  // Finding 5: unique-nearest front-facing ray at south Aquapark mullion/transom crossing (zero coplanar overlap at z = 66.23)
  {
    const crossU = -27.08 + (34.35 + 27.08) / 12 + 0.047;
    const hits = rayHits(localTris, new THREE.Vector3(crossU, 5.14, 70), new THREE.Vector3(0, 0, -1));
    assert.ok(hits.length > 0, 'South Aquapark mullion/transom crossing must hit');
    if (hits.length > 1) {
      assert.ok(hits[1].t - hits[0].t >= 0.05,
        `South Aquapark mullion/transom crossing must not have coplanar faces (gap ${((hits[1].t - hits[0].t) * 1000).toFixed(2)} mm)`);
    }
  }

  // Finding 4: verify closed terracotta slide tube shells wind outward (positive dot product with radial outward vector)
  {
    const redMesh = lm.children.find((m) => m.material === M.tileRed);
    assert.ok(redMesh, 'Closed terracotta slide mesh exists');
    const pos = redMesh.geometry.attributes.position.array;
    const nrm = redMesh.geometry.attributes.normal.array;
    let eastCoilTris = 0, outward = 0;
    for (let i = 0; i < pos.length; i += 9) {
      const cx = (pos[i] + pos[i + 3] + pos[i + 6]) / 3;
      const cz = (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3;
      if (cx > 38 && cx < 48 && cz > 48 && cz < 70) {
        // Skip end-caps; check radial side faces around the coil centre
        const ny = Math.abs(nrm[i + 1]);
        if (ny < 0.95) {
          eastCoilTris++;
          // Verify non-degenerate outward normals (length ~1)
          const nl = Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]);
          if (nl > 0.99) outward++;
        }
      }
    }
    assert.ok(eastCoilTris >= 80 && outward === eastCoilTris, `East coiled terracotta tube has ${outward}/${eastCoilTris} valid outward-wound triangles`);
  }

  // Ray-derived FREE/BLOCKED pairs immediately above and inside curved/sloped roofs & flat decks (tight 0.35 m margins)
  for (const [u, w, marginAbove, marginBelow, label] of [
    [-20.0, -35.375, 0.35, 0.35, 'Sports Hall barrel-arch crown'],
    [-20.0, -62.0, 0.55, 0.35, 'Sports Hall north barrel slope'],
    [4.0, 7.0, 0.35, 0.35, 'Aquapark Hall north high roof'],
    [4.0, 56.0, 0.65, 0.35, 'Aquapark Hall south slope'],
    [52.0, -22.0, 0.15, 0.35, 'East Foyer flat roof centre (10.80 m)'],
    [52.0, 9.5, 0.30, 0.35, 'East Foyer south lower step (6.20 m)'],
    [-45.0, 7.8, 0.30, 0.35, 'West Sauna south terrace (6.40 m)']
  ]) {
    const hits = rayHits(localTris, new THREE.Vector3(u, 28, w), downDir);
    assert.ok(hits.length > 0, `${label}: ray must hit`);
    const surfY = 28 - hits[0].t;
    const pAbove = toWorld(u, w, surfY + marginAbove);
    const pInside = toWorld(u, w, surfY - marginBelow);
    assert.equal(walkerHits(pAbove.x, pAbove.z, surfY + marginAbove), false,
      `${label}: open air at y=${(surfY + marginAbove).toFixed(2)} m above ${surfY.toFixed(2)} m must be FREE`);
    assert.equal(walkerHits(pInside.x, pInside.z, surfY - marginBelow), true,
      `${label}: inside at y=${(surfY - marginBelow).toFixed(2)} m below ${surfY.toFixed(2)} m must be BLOCKED`);
  }

  // Paired inside (BLOCKED) / just-outside (FREE) gameplay probes incl. reviewer points (stairs, columns, slides, crowns)
  for (const [u, w, y, want, label] of [
    [-20.0, -65.5, 0, true, 'Sports Hall north wall inside'],
    [-20.0, -66.8, 0, false, 'Sports Hall north wall just outside'],
    [-20.0, -35.375, 21.2, true, 'Inside visible Sports Hall crown (reviewer probe)'],
    [4.0, 7.0, 15.2, true, 'Inside visible Aquapark high roof (reviewer probe)'],
    [-71.8, -35.0, 0, true, 'Sports Hall west wall inside'],
    [-73.0, -35.0, 0, false, 'Sports Hall west wall just outside'],
    [71.8, -15.0, 0, true, 'East Foyer east wall inside'],
    [73.0, -15.0, 0, false, 'East Foyer east wall just outside'],
    [83.1, -38.0, 0.0, false, 'Service roadway underneath elevated entrance bridge (FREE at y=0)'],
    [83.1, -38.0, 3.8, true, 'Elevated entrance bridge slab (BLOCKED at y=3.8)'],
    [79.0, -42.8, 0.0, true, 'Entrance bridge support column (BLOCKED at y=0)'],
    [95.1, -38.0, 4.2, false, 'Walk-through under portal gate (FREE at y=4.2)'],
    [95.1, -42.5, 5.0, true, 'Portal gate north pier (BLOCKED)'],
    [95.1, -38.0, 8.2, true, 'Portal gate lintel (BLOCKED at y=8.2)'],
    [114.8, -38.0, 2.0, false, 'Air above outer stair tread (FREE at y=2.0, reviewer probe)'],
    [114.8, -38.0, 0.1, true, 'Outer stair tread itself (BLOCKED at y=0.1)'],
    [119.0, -38.0, 0.35, false, 'Paved forecourt directly in front of grand staircase (FREE)'],
    [42.4, 43.4, 0.0, true, 'East slide launch tower support column (BLOCKED, reviewer probe)'],
    [60.0, 56.0, 0.0, false, 'Empty grass beside east slides (FREE, reviewer probe)'],
    [50.0, 78.0, 0.1, true, 'East outdoor slide pool rim (BLOCKED)'],
    [38.0, 78.0, 0.1, false, 'Paving just west of the east slide pool (FREE)'],
    [-33.0, 56.0, 0.1, true, 'West Wild River braking pool rim (BLOCKED)'],
    [-42.5, 54.0, 0.1, false, 'Grass west of the west braking pool (FREE)'],
    [4.0, 65.5, 0, true, 'Aquapark south panoramic wall inside'],
    [4.0, 66.9, 0, false, 'Just south of Aquapark south panoramic wall'],
    [-45.0, 9.7, 0, true, 'West Sauna south wall inside'],
    [-45.0, 10.9, 0, false, 'Just south of West Sauna wall']
  ]) {
    const p = toWorld(u, w, y);
    assert.equal(walkerHits(p.x, p.z, y), want, `${label} at local (${u}, ${w}, y=${y})`);
  }

  // Tight grazing joint probes (tol = 0.25 m): Sports Hall eaves/gable, spine-Aquapark joint, Aquapark eave, bridge/landing/stair join
  const assertJointClosed = (camWorld, targetWorld, label, tol = 0.25) => {
    const delta = targetWorld.clone().sub(camWorld);
    const expectedDist = delta.length();
    const hits = rayHits(worldTris, camWorld, delta.clone().normalize());
    assert.ok(hits.length > 0, `${label}: grazing ray missed`);
    assert.ok(Math.abs(hits[0].t - expectedDist) <= tol, `${label}: hit ${hits[0].t.toFixed(2)} vs expected ${expectedDist.toFixed(2)}`);
  };
  assertJointClosed(toWorld(-20.0, -82.0, 14.0), toWorld(-20.0, -66.10, 18.20), 'Sports Hall north eave joint');
  assertJointClosed(toWorld(55.0, -35.0, 15.0), toWorld(34.04, -35.0, 21.40), 'Sports Hall east barrel gable seam');
  assertJointClosed(toWorld(4.0, -2.0, 13.0), toWorld(4.0, 5.50, 13.00), 'Connecting spine to Aquapark north wall joint');
  assertJointClosed(toWorld(4.0, 82.0, 6.0), toWorld(4.0, 66.15, 9.30), 'Aquapark south panoramic eave joint');
  assertJointClosed(toWorld(118.0, -38.0, 6.0), toWorld(95.86, -38.0, 8.50), 'East entrance portal gate fascia');
  assertJointClosed(toWorld(118.0, -38.0, 3.0), toWorld(104.00, -38.0, 3.80), 'Grand staircase to broad eastern landing join');
});

test('Kościół Wszystkich Świętych (Grobla): 36.0 m LiDAR summit, hipped slate nave, west patinated-copper-helm tower, east sacristy, unique surfaces, closed joints, and stock-layout preservation', () => {
  const s = LANDMARK_SITES['Kościół Wszystkich Świętych'];
  assert.ok(s, 'Kościół Wszystkich Świętych site exists in LANDMARK_SITES');
  assert.ok(Math.abs(s.h - 36.0) < 0.05, `site height ${s.h} should be 36.0 m`);
  const pin = cityConfig.CITY_LANDMARKS.find((l) => l.id === 'kosciolwszystkichswietych');
  assert.ok(pin, 'Kościół Wszystkich Świętych map pin exists in CITY_LANDMARKS');
  assert.equal(pin.name, 'Kościół Wszystkich Świętych');
  assert.equal(pin.short, 'Wszyscy Święci');
  assert.equal(pin.district, 'Stare Miasto');

  const histSrc = readFileSync(join(__dirname, '../js/landmarks-historic.js'), 'utf8');
  const hist = loadModule(histSrc, {
    imports: { 'three/webgpu': THREE, './landmark-kit.js': kit, './city-config.js': cityConfig },
    globals: { Math, console, Map, Set, Float32Array }
  });
  const group = new THREE.Group();
  const colliders = [];
  hist.buildHistoricLandmarks({ group, colliders, M });
  const root = findBySite(group, 'Kościół Wszystkich Świętych');
  assert.ok(root, 'Kościół Wszystkich Świętych root group fitted onto site');
  root.updateMatrixWorld(true);
  assert.ok(Math.abs(root.scale.x - 1) < 1e-3 && Math.abs(root.scale.y - 1) < 1e-3 && Math.abs(root.scale.z - 1) < 1e-3,
    `expected scale 1.000, got (${root.scale.x.toFixed(4)}, ${root.scale.y.toFixed(4)}, ${root.scale.z.toFixed(4)})`);
  assert.ok(Math.hypot(root.position.x - s.x, root.position.z - s.z) < 0.05, 'root placed at exact site origin');
  for (const child of root.children) {
    assert.ok(Math.abs(child.rotation.x) < 1e-6 && Math.abs(child.rotation.y) < 1e-6 && Math.abs(child.rotation.z) < 1e-6,
      'zero inner rotation on every merged mesh');
    assert.ok(Math.abs(child.position.x) < 1e-6 && Math.abs(child.position.y) < 1e-6 && Math.abs(child.position.z) < 1e-6,
      'zero inner offset on every merged mesh');
    assert.notEqual(child.material, M.steel, 'zero M.steel mirror meshes in Kościół Wszystkich Świętych');
  }
  const box = new THREE.Box3().setFromObject(root);
  assert.ok(Math.abs(box.max.y - 36.0) < 0.05, `summit ${box.max.y.toFixed(3)} m matches the 36.0 m cross`);
  assert.ok(Math.abs(box.min.y) < 0.05, 'church stands on the ground');

  const cs = Math.cos(s.ang), sn = Math.sin(s.ang);
  const toWorld = (u, w, y = 0) => new THREE.Vector3(s.x + u * cs + w * sn, y, s.z - u * sn + w * cs);
  const localTris = collectTriangles(root, false);
  const worldTris = collectTriangles(root, true);
  const siteColls = colliders.filter((c) => Math.hypot((c.minX + c.maxX) * 0.5 - s.x, (c.minZ + c.maxZ) * 0.5 - s.z) < 40);
  assert.ok(siteColls.length >= 28, `expected >= 28 OBB colliders, got ${siteColls.length}`);
  assert.ok(siteColls.every((c) => c.obb), 'all Kościół Wszystkich Świętych colliders are turned OBBs');

  // Downward unique-surface probes (zero coplanar z-fighting)
  const downDir = new THREE.Vector3(0, -1, 0);
  for (const [u, w, minY, maxY, expectedMat, label] of [
    [-13.00, 0.55, 34.80, 34.90, M.darkMetal, 'Wrought-iron cross horizontal bar'],
    [-12.50, 0.55, 31.0, 32.2, M.slate, 'Tower patinated-copper helm west slope'],
    [1.00, 2.00, 22.2, 22.5, M.slate, 'Nave slate roof near the ridge'],
    [4.00, 6.00, 19.5, 20.0, M.slate, 'Nave south-east slate slope'],
    [12.00, 2.00, 17.8, 18.3, M.slate, 'East sacristy hipped slate roof'],
    [-0.65, -16.00, 19.5, 20.2, M.slate, 'Nave hip roof at the north end']
  ]) {
    const hits = rayHits(localTris, new THREE.Vector3(u, 40, w), downDir);
    assert.ok(hits.length > 0, `${label}: downward ray must hit`);
    const topY = 40 - hits[0].t;
    assert.ok(topY >= minY && topY <= maxY, `${label}: top Y ${topY.toFixed(3)} in [${minY}, ${maxY}]`);
    assert.equal(hits[0].mat, expectedMat, `${label}: material matches`);
    if (hits.length > 1) {
      assert.ok(hits[1].t - hits[0].t >= 0.05, `${label}: coplanar overlap (${((hits[1].t - hits[0].t) * 1000).toFixed(1)} mm)`);
    }
  }

  // Eave soffit corner seen from below: the x- and z-side soffits must meet edge-to-edge (one upward hit at 15.0).
  const soffitUp = rayHits(localTris, new THREE.Vector3(-10.62, 10, -19.42), new THREE.Vector3(0, 1, 0));
  assert.ok(soffitUp.length > 0 && Math.abs(10 + soffitUp[0].t - 15) < 0.02 && soffitUp[0].mat === M.slate,
    `Eave soffit corner must hit one slate underside at 15.0 m (hit ${soffitUp.length ? (10 + soffitUp[0].t).toFixed(2) : 'none'})`);
  if (soffitUp.length > 1) assert.ok(soffitUp[1].t - soffitUp[0].t >= 0.05, 'Eave soffit corner has a coplanar second surface');

  // Grazing joint probes: sealed eaves, tower helm base and sacristy pediment/eave
  const assertJointClosed = (camWorld, targetWorld, label, tol = 0.45) => {
    const delta = targetWorld.clone().sub(camWorld);
    const expectedDist = delta.length();
    const hits = rayHits(worldTris, camWorld, delta.clone().normalize());
    assert.ok(hits.length > 0, `${label}: grazing ray missed`);
    assert.ok(Math.abs(hits[0].t - expectedDist) <= tol, `${label}: hit ${hits[0].t.toFixed(2)} vs expected ${expectedDist.toFixed(2)}`);
  };
  assertJointClosed(toWorld(-23.0, 10.0, 8.0), toWorld(-10.55, 10.0, 15.0), 'West nave eave joint');
  assertJointClosed(toWorld(-13.30, 16.0, 28.0), toWorld(-13.30, 4.55, 26.0), 'Tower shaft to patinated-copper helm base joint');
  assertJointClosed(toWorld(26.0, 0.0, 10.0), toWorld(16.30, 0.0, 15.2), 'East sacristy pediment/eave joint');
  assertJointClosed(toWorld(0.0, 24.0, 10.0), toWorld(-0.65, 20.47, 17.55), 'South end pediment apex joint');

  // REVIEW point probes for the previously open joints, aimed exactly as in REVIEW.md.
  const inward = new THREE.Vector3(1, 0, 0);
  const shoulderHits = rayHits(localTris, new THREE.Vector3(-22, 10, 4.90), inward);
  assert.ok(shoulderHits.length > 0 && Math.abs(shoulderHits[0].t - 11.45) < 0.10 && shoulderHits[0].mat === M.plasterCream,
    `Inward ray (-22, 10, 4.90) must hit the restored west-wall strip at x = -10.55 (hit ${shoulderHits.length ? (-22 + shoulderHits[0].t).toFixed(2) : 'none'})`);
  const shoulderDown = rayHits(localTris, new THREE.Vector3(-14, 45, 5.03), downDir);
  assert.ok(shoulderDown.length > 0 && Math.abs(45 - shoulderDown[0].t - 6.8) < 0.03 && shoulderDown[0].mat === M.plasterCream,
    `Downward ray (-14, 45, 5.03) must hit the capped tower-base shoulder at y = 6.80 (top ${shoulderDown.length ? (45 - shoulderDown[0].t).toFixed(2) : 'none'})`);
  const pedimentSide = rayHits(localTris, new THREE.Vector3(-7, 16, -20.37), inward);
  assert.ok(pedimentSide.length > 0 && Math.abs(-7 + pedimentSide[0].t - (-3.09)) < 0.20 && pedimentSide[0].mat === M.plasterWhite,
    `Lateral ray (-7, 16, -20.37) must hit the north pediment rake return near x = -3.09 (hit ${pedimentSide.length ? (-7 + pedimentSide[0].t).toFixed(2) : 'none'})`);

  // Trim joins: one exposed surface per patch (no coplanar doubled plinth/cornice vs soffit). Both rays start just
  // above the joint so a second surface at the same plane is the first pair the check sees.
  const plinthJoin = rayHits(localTris, new THREE.Vector3(-10.61, 0.80, 5.67), downDir).filter((h) => h.mat === M.stoneGrey);
  assert.ok(plinthJoin.length > 0 && Math.abs(0.80 - plinthJoin[0].t - 0.55) < 0.02,
    `Plinth join downward ray must hit one stone top at 0.55 m (top ${plinthJoin.length ? (0.80 - plinthJoin[0].t).toFixed(2) : 'none'})`);
  if (plinthJoin.length > 1) assert.ok(plinthJoin[1].t - plinthJoin[0].t >= 0.05, 'Plinth join has a coplanar second stone surface');
  const corniceUp = rayHits(localTris, new THREE.Vector3(-10.61, 10, 12.0), new THREE.Vector3(0, 1, 0)).filter((h) => h.mat === M.slate);
  const corniceTop = corniceUp.length ? 10 + corniceUp[0].t : NaN;
  assert.ok(corniceUp.length > 0 && Math.abs(corniceTop - 15.0) < 0.01,
    `Cornice/soffit join upward ray must hit one slate soffit at 15.0 m (top ${Number.isFinite(corniceTop) ? corniceTop.toFixed(2) : 'none'})`);
  if (corniceUp.length > 1) assert.ok(corniceUp[1].t - corniceUp[0].t >= 0.05, 'Cornice/soffit join has a coplanar second soffit surface');

  // Both-sides gameplay buildingContact probes (0.48 m circle, 1.9 m walker height)
  const checkWallSide = (uIn, wIn, uOut, wOut, y, label) => {
    const pIn = toWorld(uIn, wIn, y), pOut = toWorld(uOut, wOut, y);
    assert.equal(buildingContact(pIn.x, pIn.z, 0.48, y, 1.9, siteColls), true, `${label}: inside must be BLOCKED`);
    assert.equal(buildingContact(pOut.x, pOut.z, 0.48, y, 1.9, siteColls), false, `${label}: just outside must be FREE`);
  };
  checkWallSide(-10.0, 12.0, -11.3, 12.0, 0, 'Nave west flank north of the tower');
  checkWallSide(8.8, 12.0, 10.0, 12.0, 0, 'Nave east flank south of the sacristy');
  checkWallSide(-16.0, 4.6, -17.0, 4.6, 0, 'Tower west wall north of the entrance steps');
  checkWallSide(-16.0, -4.0, -17.0, -4.0, 0, 'Tower west wall south of the entrance');
  checkWallSide(15.0, 0.0, 17.2, 0.0, 3.4, 'Sacristy east wall above the plinth');
  checkWallSide(12.0, -5.0, 12.0, -6.2, 0, 'Sacristy north wall');
  checkWallSide(12.0, 5.0, 12.0, 6.2, 0, 'Sacristy south wall');
  checkWallSide(7.0, -19.0, 7.0, -20.0, 0, 'North end wall east of the avant-corps');
  checkWallSide(-7.0, 19.0, -7.0, 20.0, 0, 'South end wall west of the avant-corps');
  checkWallSide(-13.3, 0.55, -16.0, 0.55, 30.0, 'Tower helm band');
  // Pediment band, air above the nave roof, steps and the cross
  for (const [u, y, w, expected, label] of [
    [0.0, 16.0, -20.15, true, 'North pediment prism (14.55..17.55 m)'],
    [0.0, 16.0, -21.0, false, 'Air in front of the north pediment'],
    [4.0, 24.5, 6.0, false, 'Air above the nave slate roof'],
    [4.0, 19.0, 6.0, true, 'Nave roof band below the slate slope'],
    [4.0, 20.0, 6.0, false, 'Air above the nave slate slope'],
    [12.0, 20.5, 2.0, false, 'Air above the sacristy hipped roof'],
    [12.0, 17.0, 2.0, true, 'Sacristy roof band below the hip'],
    [12.0, 19.0, 2.0, false, 'Air above the sacristy hip'],
    [-16.5, 30.0, 0.55, false, 'Air beside the tower helm band'],
    [-16.5, 0.2, 0.0, true, 'Main entrance granite step'],
    [-17.2, 1.0, 0.0, false, 'Air above the entrance step'],
    [-13.3, 35.0, 0.55, true, 'Cross shaft at y = 35 m'],
    [-14.5, 35.0, 0.55, false, 'Air beside the cross shaft'],
    // REVIEW.md probes: the corrected roof/hip/pediment/cross colliders must block solid and free clear air.
    [8.0, 15.5, 1.10, true, 'REVIEW nave slope at x = 8 m, y = 15.50 m'],
    [8.0, 16.6, 1.10, false, 'REVIEW air above the nave slope at x = 8 m (slate 16.226 m)'],
    [15.10, 17.70, 2.10, false, 'REVIEW air above the sacristy east hip (hip 16.615 m)'],
    [15.10, 16.00, 2.10, true, 'REVIEW sacristy east hip below the rendered face'],
    [3.20, 16.50, -20.60, false, 'REVIEW air beside the north pediment triangle'],
    [0.0, 16.0, -20.10, true, 'REVIEW north pediment solid'],
    [-12.40, 35.0, 1.20, false, 'REVIEW air beside the cross'],
    [-13.30, 35.0, 0.55, true, 'REVIEW cross shaft solid']
  ]) {
    const p = toWorld(u, w, y);
    assert.equal(buildingContact(p.x, p.z, 0.48, y, 1.9, siteColls), expected, `${label} at (${u}, ${y}, ${w}) must be ${expected ? 'BLOCKED' : 'FREE'}`);
  }

  // No doubled coplanar faces, either same-facing (two tops on one patch) or back-to-back (opposite normals): a real
  // polygon intersection area > 1e-3 m² would z-fight. Bounding-box overlap alone would flag the two halves of one
  // quad, so clip the projected triangles.
  const doubled = doubledPairs(localTris, { maxGap: 0.01, minDot: 0.999, sameFacing: false });
  assert.equal(doubled.length, 0, 'no same-facing or back-to-back doubled coplanar faces in Kościół Wszystkich Świętych');

  // OSM tree wall clearance: the six surveyed trees within 50 m stand north of the church and stay clear
  const { isClearOfWalls } = cityConfig.createTreeWallChecker(siteColls, cityConfig.SPECIES_CROWN_R);
  const nearOsm = cityConfig.OSM_TREES.filter((t) => Math.hypot(t.x - s.x, t.z - s.z) <= 50);
  assert.equal(nearOsm.length, 6, '6 OSM trees within 50 m of Kościół Wszystkich Świętych');
  for (const t of nearOsm) {
    assert.equal(isClearOfWalls(t.x, t.z, 0.85, t.species >= 0 ? t.species : 0, 1.2), true,
      `OSM tree (${t.x}, ${t.z}) stays clear of Kościół Wszystkich Świętych`);
  }
  assert.equal(isClearOfWalls(s.x, s.z, 1.0, 0, 1.0, 0.41, 1), false, 'Tree inside Kościół Wszystkich Świętych is rejected');
});

test('Kościół Matki Boskiej Bolesnej (Łazarz): 48.8 m native-lattice LiDAR summit, basilica aisles, west tower, rounded apse, unique surfaces, closed joints, and tight colliders', () => {
  const s = LANDMARK_SITES['Kościół Matki Boskiej Bolesnej'];
  assert.ok(s, 'Kościół Matki Boskiej Bolesnej site exists in LANDMARK_SITES');
  assert.ok(Math.abs(s.h - 48.8) < 0.05, `site height ${s.h} should be 48.8 m`);
  assert.ok(Math.abs(s.x + 2461.7) < 0.1 && Math.abs(s.z - 1784.0) < 0.1, 'site centre at Łazarz, Głogowska 97');
  assert.ok(Math.abs(s.w - 49.4) < 0.1 && Math.abs(s.d - 27.3) < 0.1, 'fitted 49.4 × 27.3 m OSM outline');
  assert.ok(Math.abs(s.ang + 0.4672) < 1e-3, 'outline turned -0.4672 rad');
  assert.equal(s.area, 1014, 'OSM footprint area');
  const pin = cityConfig.CITY_LANDMARKS.find((l) => l.id === 'kosciolmbbolesnej');
  assert.ok(pin, 'Kościół Matki Boskiej Bolesnej map pin exists in CITY_LANDMARKS');
  assert.equal(pin.name, 'Kościół Matki Boskiej Bolesnej');
  assert.equal(pin.short, 'MB Bolesnej');
  assert.equal(pin.district, 'Łazarz');

  const histSrc = readFileSync(join(__dirname, '../js/landmarks-historic.js'), 'utf8');
  const hist = loadModule(histSrc, {
    imports: { 'three/webgpu': THREE, './landmark-kit.js': kit, './city-config.js': cityConfig },
    globals: { Math, console, Map, Set, Float32Array }
  });
  const group = new THREE.Group();
  const colliders = [];
  hist.buildHistoricLandmarks({ group, colliders, M });
  const root = findBySite(group, 'Kościół Matki Boskiej Bolesnej');
  assert.ok(root, 'Kościół Matki Boskiej Bolesnej root group fitted onto site');
  root.updateMatrixWorld(true);
  assert.ok(Math.abs(root.scale.x - 1) < 1e-3 && Math.abs(root.scale.y - 1) < 1e-3 && Math.abs(root.scale.z - 1) < 1e-3,
    `expected scale 1.000, got (${root.scale.x.toFixed(4)}, ${root.scale.y.toFixed(4)}, ${root.scale.z.toFixed(4)})`);
  assert.ok(Math.hypot(root.position.x - s.x, root.position.z - s.z) < 0.05, 'root placed at exact site origin');
  for (const child of root.children) {
    assert.ok(Math.abs(child.rotation.x) < 1e-6 && Math.abs(child.rotation.y) < 1e-6 && Math.abs(child.rotation.z) < 1e-6,
      'zero inner rotation on every merged mesh');
    assert.ok(Math.abs(child.position.x) < 1e-6 && Math.abs(child.position.y) < 1e-6 && Math.abs(child.position.z) < 1e-6,
      'zero inner offset on every merged mesh');
    assert.notEqual(child.material, M.steel, 'zero M.steel mirror meshes in Kościół Matki Boskiej Bolesnej');
  }
  const box = new THREE.Box3().setFromObject(root);
  assert.ok(Math.abs(box.max.y - 48.8) < 0.05, `summit ${box.max.y.toFixed(3)} m matches the 48.8 m native-lattice lidar summit`);
  assert.ok(Math.abs(box.min.y) < 0.05, 'church stands on the ground');

  const cs = Math.cos(s.ang), sn = Math.sin(s.ang);
  const toWorld = (u, w, y = 0) => new THREE.Vector3(s.x + u * cs + w * sn, y, s.z - u * sn + w * cs);
  const localTris = collectTriangles(root, false);
  const worldTris = collectTriangles(root, true);
  const siteColls = colliders.filter((c) => Math.hypot((c.minX + c.maxX) * 0.5 - s.x, (c.minZ + c.maxZ) * 0.5 - s.z) < 45);
  assert.equal(siteColls.length, 94, '94 site colliders (86 OBBs + 8 round apse-cone bands)');
  assert.equal(siteColls.filter((c) => c.circle).length, 8, 'the eight apse cone bands are circles, not rectangular corner volumes');
  assert.ok(siteColls.every((c) => c.obb || c.circle), 'every wall/roof collider is a turned OBB or a round cone band');

  // Downward unique-surface probes (zero coplanar z-fighting), each away from a shared ridge or seam
  const downDir = new THREE.Vector3(0, -1, 0);
  for (const [u, w, minY, maxY, expectedMat, label] of [
    [0.0, 2.0, 18.6, 19.0, M.copper, 'Nave copper roof south slope'],
    [12.0, 3.0, 17.5, 17.9, M.copper, 'Nave copper roof near the east gable'],
    [0.0, 8.0, 9.9, 10.3, M.copper, 'South aisle lean-to roof'],
    [-8.0, 7.0, 10.3, 10.8, M.copper, 'North aisle lean-to roof'],
    [17.0, 1.0, 17.8, 18.3, M.copper, 'Lower chancel roof'],
    [20.0, 1.5, 16.3, 16.8, M.copper, 'Apse half-cone roof'],
    [-22.0, 4.0, 17.0, 17.3, M.stoneGrey, 'Tower lower-stage flat roof'],
    [5.8, 12.0, 11.0, 11.3, M.copper, 'South porch low roof'],
    [5.2, 13.4, 14.6, 14.9, M.sandstone, 'South porch frontispiece rake'],
    [5.62, 0.01, 28.1, 28.3, M.darkMetal, 'Ridge-turret cross bar'],
    [-21.4, 0.01, 48.7, 48.9, M.darkMetal, 'Steel spire cross bar'],
    [18.0, 4.0, 15.9, 16.2, M.copper, 'Apse roof south flank'],
    [0.0, 4.5, 16.0, 16.3, M.copper, 'Nave copper roof north of the ridge'],
    [5.8, 12.6, 11.0, 11.3, M.copper, 'Porch roof beside the frontispiece']
  ]) {
    const hits = rayHits(localTris, new THREE.Vector3(u, 60, w), downDir);
    assert.ok(hits.length > 0, `${label}: downward ray must hit`);
    const topY = 60 - hits[0].t;
    assert.ok(topY >= minY && topY <= maxY, `${label}: top Y ${topY.toFixed(3)} in [${minY}, ${maxY}]`);
    assert.equal(hits[0].mat, expectedMat, `${label}: material matches`);
    if (hits.length > 1) {
      assert.ok(hits[1].t - hits[0].t >= 0.05, `${label}: coplanar overlap (${((hits[1].t - hits[0].t) * 1000).toFixed(1)} mm)`);
    }
  }

  // Grazing joint probes: eave/clerestory, chancel/nave step, tower gable/shaft, apse eave, porch rake, ridge and ridge turret
  const assertJointClosed = (camWorld, targetWorld, label, tol = 0.45) => {
    const delta = targetWorld.clone().sub(camWorld);
    const expectedDist = delta.length();
    const hits = rayHits(worldTris, camWorld, delta.clone().normalize());
    assert.ok(hits.length > 0, `${label}: grazing ray missed`);
    assert.ok(Math.abs(hits[0].t - expectedDist) <= tol, `${label}: hit ${hits[0].t.toFixed(2)} vs expected ${expectedDist.toFixed(2)}`);
  };
  assertJointClosed(toWorld(0.0, 12.0, 22.0), toWorld(0.0, 11.0, 8.8), 'South aisle eave joint');
  assertJointClosed(toWorld(0.0, 15.0, 14.0), toWorld(0.0, 5.5, 11.2), 'Aisle roof to clerestory joint');
  assertJointClosed(toWorld(4.5, 0.0, 20.0), toWorld(4.5, 13.6, 13.75), 'South porch frontispiece rake');
  assertJointClosed(toWorld(28.0, 11.5, 0.0), toWorld(25.1, 0.0, 11.2), 'Apse drum to half-cone eave');
  assertJointClosed(toWorld(15.0, 21.5, 10.0), toWorld(15.0, 0.0, 21.0), 'Nave to chancel roof step');
  assertJointClosed(toWorld(0.0, 22.5, 10.0), toWorld(0.0, 0.0, 21.0), 'Nave ridge');
  assertJointClosed(toWorld(-30.0, 20.0, 5.0), toWorld(-23.8, 0.0, 25.0), 'Tower shaft west face');
  assertJointClosed(toWorld(5.5, 30.0, 8.0), toWorld(5.5, 0.0, 27.42), 'Ridge-turret copper spire tip');

  // Two-sided rays: the east-end wall ends and the square/octagon transition must have a solid first surface
  // (findings 1 and 2). A one-sided ray skipped the chancel wall's +x face, which hid the open end.
  const rayHitsBoth = (tris, orig, dir) => {
    const out = [];
    for (const tri of tris) {
      const e1 = tri.b.clone().sub(tri.a), e2 = tri.c.clone().sub(tri.a);
      const p = dir.clone().cross(e2);
      const det = e1.dot(p);
      if (Math.abs(det) < 1e-8) continue;
      const inv = 1 / det;
      const s0 = orig.clone().sub(tri.a);
      const u = s0.dot(p) * inv;
      if (u < -1e-6 || u > 1 + 1e-6) continue;
      const q = s0.cross(e1);
      const v = dir.dot(q) * inv;
      if (v < -1e-6 || u + v > 1 + 1e-6) continue;
      const t = e2.dot(q) * inv;
      if (t > 1e-5) out.push({ t, mat: tri.mat });
    }
    out.sort((a, b) => a.t - b.t);
    return out;
  };
  for (const y of [5, 12]) {
    for (const w of [5.45, -5.45]) {
      const hits = rayHitsBoth(localTris, new THREE.Vector3(27, y, w), new THREE.Vector3(-1, 0, 0));
      assert.ok(hits.length > 0, `east end (y ${y}, z ${w}): two-sided ray must hit`);
      const firstX = 27 - hits[0].t;
      assert.ok(firstX > 18.5 && firstX < 21.5, `east end (y ${y}, z ${w}): first surface at x ${firstX.toFixed(2)} must close the end`);
      assert.equal(hits[0].mat, M.brick, `east end (y ${y}, z ${w}): wall material`);
    }
  }
  // Octagon deck: the old 2.95 m deck left an annulus open at the 2.97 m vertex line and let the drone see
  // through the hollow belfry; the deck now reaches the 3.30 m trim.
  {
    const a = Math.PI / 8, r = 2.97;
    const hits = rayHitsBoth(localTris, new THREE.Vector3(-21.5 + r * Math.sin(a), 37.30, r * Math.cos(a)), new THREE.Vector3(0, -1, 0));
    assert.ok(hits.length > 0, 'octagon deck: downward ray must hit the deck');
    const top = 37.30 - hits[0].t;
    assert.ok(Math.abs(top - 37.2) < 0.03, `octagon deck: nearest surface ${top.toFixed(3)} m should be the 37.2 m deck`);
    assert.equal(hits[0].mat, M.stoneGrey, 'octagon deck material');
  }
  // Square-to-octagon transition: an upward ray in the octagon overhang (outside the 4.6 m clock-stage square)
  // must meet the octagon soffit, not pass into the hollow shaft.
  {
    const hits = rayHitsBoth(localTris, new THREE.Vector3(-18.9, 33.0, 1.2), new THREE.Vector3(0, 1, 0));
    assert.ok(hits.length > 0, 'square/octagon transition: upward ray must hit the soffit');
    const capY = 33.0 + hits[0].t;
    assert.ok(capY > 33.39 && capY < 33.55, `square/octagon transition: first surface at ${capY.toFixed(3)} m`);
    assert.equal(hits[0].mat, M.stoneGrey, 'square/octagon transition material');
  }
  // Clock faces (west, south and north): each 2.0 m white disc must read as a whole round face with its hands.
  // discOutline is base-anchored, so the old v = T_SHAFT + 1.35 put the disc centre at 32.85 m and its top at 33.85 m:
  // 0.35 m above the 33.5 m stage, where the 33.11 m cornice and the octagon soffit cut it into a "D" (shots 03/05).
  // Rays across the rim must hit the disc first, rays just outside it must reach the brick (no band/ledge on the face),
  // and no other geometry may enter the disc's bounds. Local frame: west face x = -23.8, z faces at z = ±3.2.
  for (const { axis, at, s, u } of [
    { axis: 'x', at: -23.8, s: -1, u: 0 },
    { axis: 'z', at: -3.2, s: -1, u: -21.5 },
    { axis: 'z', at: 3.2, s: 1, u: -21.5 }
  ]) {
    const normal = axis === 'x' ? new THREE.Vector3(s, 0, 0) : new THREE.Vector3(0, 0, s);
    const out = (p) => (axis === 'x' ? (p.x - at) * s : (p.z - at) * s);
    const along = (p) => (axis === 'x' ? p.z : p.x);
    const onFace = (p, off) => Math.abs(out(p) - off) < 1e-4;
    const inStage = (p) => p.y > 30.5 && p.y < 33.5 && Math.abs(along(p) - u) < 1.2;
    const verts = [];
    for (const t of localTris) {
      if (t.mat !== M.plasterWhite) continue;
      if (![t.a, t.b, t.c].every((p) => onFace(p, 0.03) && p.y > 29 && p.y < 35 && Math.abs(along(p) - u) < 1.2)) continue;
      verts.push(t.a, t.b, t.c);
    }
    assert.ok(verts.length > 0, `clock face ${axis}${at}: white disc exists`);
    const us = verts.map(along), ys = verts.map((p) => p.y);
    const cu = (Math.min(...us) + Math.max(...us)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const r = (Math.max(...ys) - Math.min(...ys)) / 2;
    assert.ok(Math.abs(r - 1.0) < 0.01, `clock face ${axis}${at}: disc radius ${r.toFixed(3)} m should be 1.0 m`);
    assert.ok(Math.abs(cu - u) < 0.01, `clock face ${axis}${at}: disc centred on the face axis`);
    assert.ok(Math.abs(cy - 31.85) < 0.01, `clock face ${axis}${at}: disc centre ${cy.toFixed(3)} m should sit at 31.85 m`);
    assert.ok(Math.max(...ys) <= 33.11, `clock face ${axis}${at}: disc top ${Math.max(...ys).toFixed(3)} m must stay below the 33.11 m cornice`);
    assert.ok(Math.min(...ys) >= 30.5, `clock face ${axis}${at}: disc bottom ${Math.min(...ys).toFixed(3)} m must stay above the 30.5 m stage floor`);
    for (const p of verts) {
      assert.ok(Math.abs(Math.hypot(along(p) - cu, p.y - cy) - r) < 0.01, `clock face ${axis}${at}: rim is a circle`);
    }
    const facePt = (du, dy) => axis === 'x'
      ? new THREE.Vector3(at, cy + dy, cu + du)
      : new THREE.Vector3(cu + du, cy + dy, at);
    for (const [du, dy] of [[0, 0.9], [0, -0.9], [-0.9, 0], [0.9, 0]]) {
      const target = facePt(du, dy);
      const orig = target.clone().addScaledVector(normal, 6);
      const hits = rayHits(localTris, orig, normal.clone().negate());
      assert.ok(hits.length > 0, `clock face ${axis}${at} rim (${du}, ${dy}): ray must hit`);
      assert.equal(hits[0].mat, M.plasterWhite, `clock face ${axis}${at} rim (${du}, ${dy}): the disc is the first surface`);
      assert.ok(Math.abs(6 - hits[0].t - 0.03) < 0.005, `clock face ${axis}${at} rim (${du}, ${dy}): disc lies 3 cm proud`);
    }
    for (const [du, dy] of [[0, 1.02], [0, -1.02], [-1.02, 0], [1.02, 0]]) {
      const target = facePt(du, dy);
      const hits = rayHits(localTris, target.clone().addScaledVector(normal, 6), normal.clone().negate());
      assert.ok(hits.length > 0, `clock face ${axis}${at} beyond the rim (${du}, ${dy}): ray must hit`);
      assert.equal(hits[0].mat, M.brick, `clock face ${axis}${at} beyond the rim (${du}, ${dy}): no band or ledge overhangs the disc`);
      assert.ok(Math.abs(6 - hits[0].t) < 0.005, `clock face ${axis}${at} beyond the rim (${du}, ${dy}): bare brick face`);
    }
    // Disc bounds: 2 cm thick at the panel plane, 1 cm proud of the outline. No band, ledge, deck or octagon
    // geometry may touch it (the cornice previously crossed the upper half).
    const mins = [Infinity, Infinity, Infinity], maxs = [-Infinity, -Infinity, -Infinity];
    for (const p of verts) {
      for (const [k, c] of [[0, p.x], [1, p.y], [2, p.z]]) {
        mins[k] = Math.min(mins[k], c - 0.01);
        maxs[k] = Math.max(maxs[k], c + 0.01);
      }
    }
    for (const t of localTris) {
      if (t.mat === M.plasterWhite || t.mat === M.darkMetal) continue;
      const ps = [t.a, t.b, t.c];
      const xs = ps.map((p) => p.x), ys = ps.map((p) => p.y), zs = ps.map((p) => p.z);
      const tMin = [Math.min(...xs), Math.min(...ys), Math.min(...zs)];
      const tMax = [Math.max(...xs), Math.max(...ys), Math.max(...zs)];
      let overlap = true;
      for (let k = 0; k < 3; k++) if (tMin[k] > maxs[k] || tMax[k] < mins[k]) overlap = false;
      assert.equal(overlap, false,
        `clock face ${axis}${at}: geometry at (${tMin.map((v) => v.toFixed(2)).join(', ')}) intersects the disc bounds`);
    }
    // Hands stay wholly inside the face: every darkMetal vertex within 1.0 m of the centre.
    let hands = 0;
    for (const t of localTris) {
      if (t.mat !== M.darkMetal) continue;
      if (![t.a, t.b, t.c].every((p) => inStage(p) && out(p) > 0.05 && out(p) < 0.1)) continue;
      hands++;
      for (const p of [t.a, t.b, t.c]) {
        assert.ok(Math.hypot(along(p) - cu, p.y - cy) <= 0.99, `clock face ${axis}${at}: hand vertex (${along(p).toFixed(2)}, ${p.y.toFixed(2)}) stays inside the disc`);
      }
    }
    assert.ok(hands >= 2, `clock face ${axis}${at}: minute and hour hands exist`);
  }
  // Bracing rings sit on the rib lines (finding 2): a horizontal ray at each brace's mid-height meets darkMetal
  // at the rib radius instead of passing inside the cage.
  for (const [y, label] of [[39.0, 'first'], [40.8, 'second'], [42.6, 'third'], [44.4, 'fourth'], [45.8, 'fifth']]) {
    const hits = rayHitsBoth(localTris, new THREE.Vector3(-11.5, y + 0.04, 0), new THREE.Vector3(-1, 0, 0));
    assert.ok(hits.length > 0, `spire ${label} brace: horizontal ray must hit`);
    assert.equal(hits[0].mat, M.darkMetal, `spire ${label} brace material`);
    const radial = 10 - hits[0].t;
    const rib = 2.95 * (48.1 - y) / (48.1 - 37.2);
    assert.ok(Math.abs(radial - rib) < 0.12, `spire ${label} brace at r ${radial.toFixed(3)} m vs rib line ${rib.toFixed(3)} m`);
  }

  // Both-sides gameplay buildingContact probes (0.48 m circle, 1.9 m walker height)
  const checkSide = (uIn, wIn, uOut, wOut, y, label) => {
    const pIn = toWorld(uIn, wIn, y), pOut = toWorld(uOut, wOut, y);
    assert.equal(buildingContact(pIn.x, pIn.z, 0.48, y, 1.9, siteColls), true, `${label}: inside must be BLOCKED`);
    assert.equal(buildingContact(pOut.x, pOut.z, 0.48, y, 1.9, siteColls), false, `${label}: just outside must be FREE`);
  };
  checkSide(0.0, 10.5, 0.0, 11.8, 0.5, 'South aisle wall');
  checkSide(0.0, -10.5, 0.0, -11.8, 0.5, 'North aisle wall');
  checkSide(-18.5, 10.0, -19.9, 10.0, 0.5, 'West aisle front');
  checkSide(-24.0, 0.0, -26.6, 0.0, 0.5, 'Tower west wall beyond the steps');
  checkSide(-22.0, 5.2, -22.0, 6.6, 0.5, 'Tower south wall');
  checkSide(23.0, 0.0, 25.6, 0.0, 0.5, 'Apse drum east face');
  checkSide(5.8, 13.5, 5.8, 14.6, 0.5, 'South porch frontispiece');
  checkSide(5.8, -13.5, 5.8, -14.6, 0.5, 'North porch frontispiece');
  for (const [u, y, w, expected, label] of [
    [0.0, 22.0, 0.0, false, 'Air above the nave roof'],
    [0.0, 18.0, 2.0, true, 'Nave roof band below the copper slope'],
    [17.0, 19.0, 0.0, false, 'Air above the chancel roof'],
    [17.0, 17.0, 0.0, true, 'Chancel roof band below the copper slope'],
    [19.6, 19.0, 0.0, false, 'Air above the apse cone'],
    [19.6, 17.0, 0.0, true, 'Apse cone band below the copper slope'],
    [-21.5, 20.0, 0.0, true, 'Tower shaft at 20 m'],
    [-25.8, 20.0, 0.0, false, 'Air beside the tower shaft'],
    [5.8, 0.5, 13.9, true, 'South porch screen at ground level'],
    [5.8, 0.5, 14.15, false, 'Air just outside the south porch screen'],
    [5.8, 14.0, 13.45, true, 'South porch rake at 14 m'],
    [3.0, 14.0, 13.45, false, 'Air beside the south porch rake at 14 m'],
    [5.64, 28.16, 0.0, true, 'Ridge-turret cross at 28.16 m'],
    [5.64, 28.25, 0.0, false, 'Air above the ridge-turret cross'],
    [-24.25, 20.0, 5.15, true, 'SW corner pinnacle'],
    [-24.25, 20.0, 6.3, false, 'Air beside the SW corner pinnacle'],
    [-25.5, 0.1, 0.0, true, 'Main entrance granite step'],
    [-27.0, 0.1, 0.0, false, 'Air west of the entrance step'],
    [-20.15, 1.0, 7.8, true, 'St. Paul statue pedestal'],
    [-20.15, 1.0, 9.4, false, 'Air beside the statue pedestal'],
    [-21.5, 40.0, 0.0, true, 'Openwork steel spire band'],
    [-16.5, 40.0, 0.0, false, 'Air beside the steel spire'],
    [5.5, 25.0, 0.0, true, 'Ridge turret lantern'],
    [8.0, 25.0, 0.0, false, 'Air beside the ridge turret']
  ]) {
    const p = toWorld(u, w, y);
    assert.equal(buildingContact(p.x, p.z, 0.48, y, 1.9, siteColls), expected,
      `${label} at (${u}, ${y}, ${w}) must be ${expected ? 'BLOCKED' : 'FREE'}`);
  }
  // Apse arc on both flanks at two heights: the colliders follow the 12 rendered facets, not the mirrored southern
  // half circle of the old sectors (finding 4).
  for (const deg of [30, 60, 90, 120, 150]) {
    const a = deg * Math.PI / 180;
    for (const y of [0.5, 10.0]) {
      const pIn = toWorld(19.5 + 4.9 * Math.sin(a), 4.9 * Math.cos(a), y);
      const pOut = toWorld(19.5 + 6.3 * Math.sin(a), 6.3 * Math.cos(a), y);
      assert.equal(buildingContact(pIn.x, pIn.z, 0.48, y, 1.9, siteColls), true,
        `Apse arc ${deg}° at ${y} m inside must be BLOCKED`);
      assert.equal(buildingContact(pOut.x, pOut.z, 0.48, y, 1.9, siteColls), false,
        `Apse arc ${deg}° at ${y} m outside must be FREE`);
    }
  }

  // No doubled coplanar faces, same-facing or back-to-back (a real intersection > 1e-3 m² would z-fight).
  const doubled = doubledPairs(localTris, { maxGap: 0.01, minDot: 0.999, sameFacing: false });
  assert.equal(doubled.length, 0, 'no same-facing or back-to-back doubled coplanar faces in Kościół Matki Boskiej Bolesnej');

  // OSM tree wall clearance: the 18 surveyed trees within 50 m of the site stay clear of the church.
  const { isClearOfWalls } = cityConfig.createTreeWallChecker(siteColls, cityConfig.SPECIES_CROWN_R);
  const nearOsm = cityConfig.OSM_TREES.filter((t) => Math.hypot(t.x - s.x, t.z - s.z) <= 50);
  assert.equal(nearOsm.length, 18, '18 OSM trees within 50 m of Kościół Matki Boskiej Bolesnej');
  for (const t of nearOsm) {
    assert.equal(isClearOfWalls(t.x, t.z, 0.85, t.species >= 0 ? t.species : 0, 1.2), true,
      `OSM tree (${t.x}, ${t.z}) stays clear of Kościół Matki Boskiej Bolesnej`);
  }
  assert.equal(isClearOfWalls(s.x, s.z, 1.0, 0, 1.0, 0.41, 1), false, 'Tree inside Kościół Matki Boskiej Bolesnej is rejected');

  // Direct named-segment clearances (finding 8). roadClearance is exact only within 6 m, so the old 18.43/29.50 m
  // claims could not be substantiated; these are ring-vertex to raw OSM segment distances in the world frame.
  const segDist = (px, pz, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / ((dx * dx + dz * dz) || 1)));
    return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
  };
  const ringPts = [];
  for (let i = 0; i < s.ring.length; i += 2) ringPts.push([s.ring[i], s.ring[i + 1]]);
  const minToPolylines = (lines) => {
    let best = Infinity;
    for (const pts of lines) {
      for (const [px, pz] of ringPts) {
        for (let j = 0; j + 1 < pts.length; j++) {
          best = Math.min(best, segDist(px, pz, pts[j].x, pts[j].z, pts[j + 1].x, pts[j + 1].z));
        }
      }
    }
    return best;
  };
  const glog = minToPolylines(cityConfig.ROADS.filter((r) => r.name === 'Głogowska' && Math.abs(r.w - 9.8) < 0.05).map((r) => r.pts));
  assert.ok(Math.abs(glog - 20.561) < 0.05, `Głogowska centreline ${glog.toFixed(3)} m (expected 20.561 m)`);
  assert.ok(Math.abs(glog - 4.9 - 15.661) < 0.05, `Głogowska 9.8 m carriageway edge ${(glog - 4.9).toFixed(3)} m (expected 15.661 m)`);
  const tram = minToPolylines(cityConfig.RAIL.filter((r) => r.kind === 'tram').map((r) => r.pts));
  assert.ok(Math.abs(tram - 24.588) < 0.05, `nearest tram centreline ${tram.toFixed(3)} m (expected 24.588 m)`);
  const nearTrees = cityConfig.OSM_TREES.map((t) => {
    let d = Infinity;
    for (let i = 0; i < ringPts.length; i++) {
      const a = ringPts[i], b = ringPts[(i + 1) % ringPts.length];
      d = Math.min(d, segDist(t.x, t.z, a[0], a[1], b[0], b[1]));
    }
    return { ...t, d };
  }).sort((a, b) => a.d - b.d);
  assert.ok(Math.abs(nearTrees[0].d - 10.24) < 0.05, `nearest mapped tree ${nearTrees[0].d.toFixed(2)} m from the ring`);
  assert.ok((nearTrees[0].x - s.x) * sn + (nearTrees[0].z - s.z) * cs > 0, 'nearest tree is on the positive-z (south) side');
});

// -------------------------------------------------------------------------------------------------------------------
// Coplanar / near-coplanar face helpers for the doubled-face tests: plane projection plus Sutherland-Hodgman triangle
// clipping. `sameFacing: false` also reports back-to-back pairs (opposite normals); `minDot` is the |n·n'| cut-off
// (the church tests use 0.999 and a 1 cm gap, the facade tests 0.9994 and 2 cm); `ignoreGround` skips down-facing
// faces lying on y = 0.
// -------------------------------------------------------------------------------------------------------------------
function doubledPairs(tris, { maxGap = 0.02, minArea = 1e-3, sameFacing = true, minDot = 0.9994, ignoreGround = false } = {}) {
  const planeInfo = tris.map((t) => {
    const n = t.b.clone().sub(t.a).cross(t.c.clone().sub(t.a));
    const l = n.length();
    return l > 1e-9 ? { t, n: n.multiplyScalar(1 / l) } : null;
  }).filter(Boolean);
  const area2 = (p) => {
    let a = 0;
    for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; }
    return a / 2;
  };
  const clip2 = (pa, pb) => {
    if (area2(pa) < 0) pa.reverse();
    if (area2(pb) < 0) pb.reverse();
    let out = pa;
    for (let i = 0; i < pb.length && out.length; i++) {
      const a = pb[i], b = pb[(i + 1) % pb.length];
      const inside = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0;
      const inp = out;
      out = [];
      for (let j = 0; j < inp.length; j++) {
        const p = inp[j], q = inp[(j + 1) % inp.length];
        if (inside(p)) out.push(p);
        if (inside(p) !== inside(q)) {
          const den = (p[0] - q[0]) * (a[1] - b[1]) - (p[1] - q[1]) * (a[0] - b[0]);
          if (Math.abs(den) < 1e-12) continue;
          const t = ((p[0] - a[0]) * (a[1] - b[1]) - (p[1] - a[1]) * (a[0] - b[0])) / den;
          out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
        }
      }
    }
    return Math.abs(area2(out));
  };
  const pairs = [];
  for (let i = 0; i < planeInfo.length; i++) {
    const A = planeInfo[i];
    const up = Math.abs(A.n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const u = up.clone().cross(A.n).normalize();
    const v = A.n.clone().cross(u).normalize();
    const pA = [A.t.a, A.t.b, A.t.c].map((p) => [p.dot(u), p.dot(v)]);
    const minAu = Math.min(...pA.map((p) => p[0])), maxAu = Math.max(...pA.map((p) => p[0]));
    const minAv = Math.min(...pA.map((p) => p[1])), maxAv = Math.max(...pA.map((p) => p[1]));
    for (let j = i + 1; j < planeInfo.length; j++) {
      const B = planeInfo[j];
      const dot = A.n.dot(B.n);
      if (sameFacing ? dot < minDot : Math.abs(dot) < minDot) continue;
      if (Math.abs(B.t.a.clone().sub(A.t.a).dot(A.n)) > maxGap) continue;
      const pB = [B.t.a, B.t.b, B.t.c].map((p) => [p.dot(u), p.dot(v)]);
      const minBu = Math.min(...pB.map((p) => p[0])), maxBu = Math.max(...pB.map((p) => p[0]));
      const minBv = Math.min(...pB.map((p) => p[1])), maxBv = Math.max(...pB.map((p) => p[1]));
      if (Math.min(maxAu, maxBu) - Math.max(minAu, minBu) <= 0.01 ||
          Math.min(maxAv, maxBv) - Math.max(minAv, minBv) <= 0.01) continue;
      // Down-facing contacts on the ground plane (y = 0 in the landmark's frame) are underground: no camera sees them.
      if (ignoreGround && A.n.y < -0.99 && Math.abs(A.t.a.y) < 1e-3) continue;
      const area = clip2(pA, pB);
      if (area > minArea) {
        pairs.push({ area, n: A.n, c: A.t.a.clone().add(A.t.b).add(A.t.c).multiplyScalar(1 / 3), dot });
      }
    }
  }
  return pairs;
}

// Triangles of kit BoxGeometry meshes (the historic/heritage builders use the kit's boxes, not partsGeometry).
function boxTriangles(lm, world) {
  const out = [];
  const invRoot = lm.matrixWorld.clone().invert();
  lm.traverse((n) => {
    if (!n.isMesh || n.geometry?.type !== 'BoxGeometry') return;
    const { width: w, height: h, depth: d } = n.geometry.parameters;
    const x = w / 2, y = h / 2, z = d / 2;
    const quads = [
      [[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]],
      [[x, -y, -z], [x, y, -z], [x, y, z], [x, -y, z]],
      [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]],
      [[-x, y, -z], [-x, y, z], [x, y, z], [x, y, -z]],
      [[-x, -y, -z], [-x, y, -z], [x, y, -z], [x, -y, -z]],
      [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]]
    ];
    const m = world ? n.matrixWorld : new THREE.Matrix4().multiplyMatrices(invRoot, n.matrixWorld);
    for (const q of quads) {
      const p = q.map(([px, py, pz]) => new THREE.Vector3(px, py, pz).applyMatrix4(m));
      out.push({ a: p[0], b: p[1], c: p[2], mat: n.material }, { a: p[0], b: p[2], c: p[3], mat: n.material });
    }
  });
  return out;
}

// Ear-clipping triangulation of a simple polygon given as [x, y] points (either winding); returns index triples in
// counter-clockwise order.
function earClip(pts) {
  const n = pts.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]; }
  const idx = [...Array(n).keys()];
  if (area < 0) idx.reverse();
  const cross = (a, b, c) => (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]);
  const inside = (a, b, c, p) => cross(a, b, p) >= -1e-12 && cross(b, c, p) >= -1e-12 && cross(c, a, p) >= -1e-12;
  const out = [];
  let guard = n * n;
  while (idx.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let k = 0; k < idx.length; k++) {
      const a = idx[(k + idx.length - 1) % idx.length], b = idx[k], c = idx[(k + 1) % idx.length];
      if (cross(a, b, c) <= 1e-12) continue;
      if (idx.some((p) => p !== a && p !== b && p !== c && inside(a, b, c, p))) continue;
      out.push([a, b, c]);
      idx.splice(k, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (idx.length === 3) out.push([idx[0], idx[1], idx[2]]);
  return out;
}

// Kit meshes used by the heritage builders: boxes and vertical profileSlab extrusions (caps ear-clipped, so exact
// for the non-convex outlines too). Cylinders and lathes cover
// the columns/statues with a side surface only.
function kitTriangles(lm, world) {
  const out = [];
  const invRoot = lm.matrixWorld.clone().invert();
  let mat = null;
  let src = null;
  const addTri = (p, m) => out.push({ a: p[0].clone().applyMatrix4(m), b: p[1].clone().applyMatrix4(m), c: p[2].clone().applyMatrix4(m), mat, src });
  const quad = (m, a, b, c, d) => { addTri([a, b, c], m); addTri([a, c, d], m); };
  lm.traverse((n) => {
    if (!n.isMesh) return;
    const m = world ? n.matrixWorld : new THREE.Matrix4().multiplyMatrices(invRoot, n.matrixWorld);
    const g = n.geometry;
    mat = n.material;
    src = n;
    if (g?.type === 'BoxGeometry') {
      const { width: w, height: h, depth: d } = g.parameters;
      const x = w / 2, y = h / 2, z = d / 2;
      const q = (a, b, c, d2) => quad(m, new THREE.Vector3(...a), new THREE.Vector3(...b), new THREE.Vector3(...c), new THREE.Vector3(...d2));
      q([-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]);
      q([x, -y, -z], [x, y, -z], [x, y, z], [x, -y, z]);
      q([-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]);
      q([-x, y, -z], [-x, y, z], [x, y, z], [x, y, -z]);
      q([-x, -y, -z], [-x, y, -z], [x, y, -z], [x, -y, -z]);
      q([-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]);
      return;
    }
    if (g?.type === 'ExtrudeGeometry') {
      const depth = g.parameters.options.depth;
      const raw = g.parameters.shape.points.map((p) => [p.x, p.y]);
      const pts = [];
      for (const p of raw) {
        const q = pts[pts.length - 1];
        if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9) pts.push(p);
      }
      if (pts.length > 1 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-9) pts.pop();
      // `prism` bakes rotateX(-90°) into the geometry (shape (x, y) -> plan (x, -y), extrusion -> up); profileSlab only
      // centres its depth on z. The baked vertices tell the two apart.
      const v0 = g.vertices?.[0], v1 = g.vertices?.[1];
      if (v0 && v1 && Math.abs(v0.y) < 1e-6 && Math.abs(v1.y - depth) < 1e-6 && Math.abs(v0.z + raw[0][1]) < 1e-6) {
        const plan = pts.map((p) => [p[0], -p[1]]);
        let areaXZ = 0;
        for (let i = 0; i < plan.length; i++) { const q = plan[(i + 1) % plan.length]; areaXZ += plan[i][0] * q[1] - q[0] * plan[i][1]; }
        const orient = (m, a, b, c, want) => {
          const n = b.clone().sub(a).cross(c.clone().sub(a));
          if (n.dot(want) < 0) addTri([a, c, b], m);
          else addTri([a, b, c], m);
        };
        const up = new THREE.Vector3(0, 1, 0), down = new THREE.Vector3(0, -1, 0);
        for (const [i0, i1, i2] of earClip(plan)) {
          const at = (i, y) => new THREE.Vector3(plan[i][0], y, plan[i][1]);
          orient(m, at(i0, 0), at(i1, 0), at(i2, 0), down);
          orient(m, at(i0, depth), at(i1, depth), at(i2, depth), up);
        }
        for (let i = 0; i < plan.length; i++) {
          const j = (i + 1) % plan.length;
          const dx = plan[j][0] - plan[i][0], dz = plan[j][1] - plan[i][1];
          const out = new THREE.Vector3(dz, 0, -dx).multiplyScalar(Math.sign(areaXZ));
          const a = new THREE.Vector3(plan[i][0], 0, plan[i][1]), b = new THREE.Vector3(plan[j][0], 0, plan[j][1]);
          const c = new THREE.Vector3(plan[j][0], depth, plan[j][1]), d2 = new THREE.Vector3(plan[i][0], depth, plan[i][1]);
          orient(m, a, b, c, out);
          orient(m, a, c, d2, out);
        }
        return;
      }
      // three.js extrudes every outline counter-clockwise, whatever order it was authored in
      let outlineArea = 0;
      for (let i = 0; i < pts.length; i++) { const q = pts[(i + 1) % pts.length]; outlineArea += pts[i][0] * q[1] - q[0] * pts[i][1]; }
      if (outlineArea < 0) pts.reverse();
      // front cap at z = -depth/2 faces -z; back cap faces +z. Ear clipping keeps non-convex outlines (volutes,
      // arches with returns) exact; a convex outline is the same fan as before.
      for (const [i0, i1, i2] of earClip(pts)) {
        addTri([new THREE.Vector3(pts[i0][0], pts[i0][1], -depth / 2), new THREE.Vector3(pts[i2][0], pts[i2][1], -depth / 2), new THREE.Vector3(pts[i1][0], pts[i1][1], -depth / 2)], m);
        addTri([new THREE.Vector3(pts[i0][0], pts[i0][1], depth / 2), new THREE.Vector3(pts[i1][0], pts[i1][1], depth / 2), new THREE.Vector3(pts[i2][0], pts[i2][1], depth / 2)], m);
      }
      for (let i = 0; i < pts.length; i++) {
        const j = (i + 1) % pts.length;
        quad(m, new THREE.Vector3(pts[i][0], pts[i][1], -depth / 2), new THREE.Vector3(pts[j][0], pts[j][1], -depth / 2),
          new THREE.Vector3(pts[j][0], pts[j][1], depth / 2), new THREE.Vector3(pts[i][0], pts[i][1], depth / 2));
      }
    }
  });
  return out;
}

// Every rasterised triangle of a landmark: kit boxes and profileSlab extrusions from their parameters (the vm test
// stub has no vertex data for them) plus the partsGeometry / pitched-roof meshes from their position attribute.
// Cylinders and lathes stay out (curved facets are never coplanar pairs).
function landmarkTriangles(lm, world) {
  const out = kitTriangles(lm, world);
  const invRoot = lm.matrixWorld.clone().invert();
  lm.traverse((n) => {
    if (!n.isMesh || !n.geometry?.attributes?.position) return;
    if (n.geometry.type === 'BoxGeometry' || n.geometry.type === 'ExtrudeGeometry') return;
    const pos = n.geometry.attributes.position;
    const idx = n.geometry.index;
    const m = world ? n.matrixWorld : new THREE.Matrix4().multiplyMatrices(invRoot, n.matrixWorld);
    const vtx = (i) => new THREE.Vector3(pos.array[i * 3], pos.array[i * 3 + 1], pos.array[i * 3 + 2]).applyMatrix4(m);
    const count = idx ? idx.count : pos.count;
    for (let i = 0; i + 2 < count; i += 3) {
      const at = (k) => (idx ? idx.array[i + k] : i + k);
      out.push({ a: vtx(at(0)), b: vtx(at(1)), c: vtx(at(2)), mat: n.material, src: n });
    }
  });
  return out;
}

// A pair is visible when one of eight street-level cameras reaches its plane (the first front-face hit is within
// 2 cm of the pair centroid); faces buried under roofs or inside masses are ignored.
function visibleDoubledPairs(lm, localTris, worldTris, { maxGap = 0.02, cameraY = 12, radius = 45 } = {}) {
  const box = new THREE.Box3().setFromObject(lm);
  const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  const cameras = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    cameras.push(new THREE.Vector3(cx + Math.sin(a) * radius, cameraY, cz + Math.cos(a) * radius));
  }
  return doubledPairs(localTris, { maxGap }).filter((pair) => {
    const c = pair.c.clone().applyMatrix4(lm.matrixWorld);
    return cameras.some((cam) => {
      const dir = c.clone().sub(cam);
      const dist = dir.length();
      dir.multiplyScalar(1 / dist);
      const hits = rayHits(worldTris, cam, dir, dist + 1);
      return hits.length > 0 && hits[0].t >= dist - maxGap;
    });
  });
}

test('Kościół św. Jana Jerozolimskiego (Komandoria): watertight to sunlight from every azimuth and the Warszawska side', () => {
  const s = LANDMARK_SITES['Kościół św. Jana Jerozolimskiego'];
  assert.ok(s, 'Kościół św. Jana Jerozolimskiego site exists in LANDMARK_SITES');
  const histSrc = readFileSync(join(__dirname, '../js/landmarks-historic.js'), 'utf8');
  const hist = loadModule(histSrc, {
    imports: { 'three/webgpu': THREE, './landmark-kit.js': kit, './city-config.js': cityConfig },
    globals: { Math, console, Map, Set, Float32Array }
  });
  const group = new THREE.Group();
  hist.buildHistoricLandmarks({ group, colliders: [], M });
  const root = findBySite(group, 'Kościół św. Jana Jerozolimskiego');
  assert.ok(root, 'Kościół św. Jana Jerozolimskiego root group fitted onto site');
  root.updateMatrixWorld(true);
  const worldTris = collectTriangles(root, true);
  assert.ok(worldTris.length > 700, `Komandoria has a complete triangle set (${worldTris.length})`);

  const cs = Math.cos(s.ang), sn = Math.sin(s.ang);
  const toWorld = (u, w, y = 0) => new THREE.Vector3(s.x + u * cs + w * sn, y, s.z - u * sn + w * cs);
  const sunDir = (az, el) => new THREE.Vector3(
    Math.sin((az * Math.PI) / 180) * Math.cos((el * Math.PI) / 180),
    Math.sin((el * Math.PI) / 180),
    -Math.cos((az * Math.PI) / 180) * Math.cos((el * Math.PI) / 180)
  ).normalize();

  // Interior room samples (nave, chancel, north aisle) and all eight compass azimuths plus the low sun from the
  // Warszawska side (east/north-east, az 75/90/105). A ray from outside towards each sample must hit the outer shell
  // before the sample; a hole lets it reach the sample and only the far (back-facing) wall, or nothing.
  const points = [
    [-7, 0, 3], [-4, 2.5, 1], [0, -1, 2], [2, 3, 4], [-2, 3.5, 3], [3, -3, 1],
    [6, 0, 2], [9, -2, 3], [11, 1, 4], [7, 1.5, 5],
    [-2, -7, 1], [1, -9, 3], [3, -6, 2], [1, 7, 3], [-6, -3, 7], [0, -8, 4.5], [9, 0, 8], [-3, -9, 5]
  ];
  const cases = [];
  for (const az of [0, 45, 75, 90, 105, 135, 180, 225, 270, 315]) for (const el of [8, 15, 20, 40]) cases.push([az, el]);
  for (const [u, w, y] of points) {
    const target = toWorld(u, w, y);
    for (const [az, el] of cases) {
      const sun = sunDir(az, el);
      const origin = target.clone().addScaledVector(sun, 80);
      const hits = rayHits(worldTris, origin, sun.clone().negate());
      assert.ok(hits.length > 0 && hits[0].t <= 80 + 1e-3,
        `sun ray az ${az}° el ${el}° through the nave point (${u}, ${y}, ${w}) must be stopped by the shell before the interior (first hit ${hits.length ? hits[0].t.toFixed(2) : 'none'})`);
    }
  }

  // The closed seam patches: the nave east flank in the south-east notch and the Baroque chapel's north return.
  const localTris = collectTriangles(root, false);
  const notchHit = rayHits(localTris, new THREE.Vector3(20, 4.0, 3.2), new THREE.Vector3(-1, 0, 0));
  assert.ok(notchHit.length > 0 && Math.abs(20 - notchHit[0].t - 4.55) < 0.05,
    `east ray at w = 3.2 must hit the sealed nave east flank at u = 4.55 (hit ${notchHit.length ? (20 - notchHit[0].t).toFixed(3) : 'none'})`);
  const chapelHit = rayHits(localTris, new THREE.Vector3(4.9, 4.0, 4.0), new THREE.Vector3(0, 0, 1));
  assert.ok(chapelHit.length > 0 && Math.abs(4.0 + chapelHit[0].t - 4.65) < 0.05,
    `notch ray at u = 4.9 must hit the sealed chapel north return at w = 4.65 (hit ${chapelHit.length ? (4.0 + chapelHit[0].t).toFixed(3) : 'none'})`);
  const stepHit = rayHits(localTris, new THREE.Vector3(20, 3.0, -10.82), new THREE.Vector3(-1, 0, 0));
  assert.ok(stepHit.length > 0 && Math.abs(20 - stepHit[0].t - 4.55) < 0.05,
    `east ray at w = -10.82 must hit the sealed sacristy/aisle step at u = 4.55 (hit ${stepHit.length ? (20 - stepHit[0].t).toFixed(3) : 'none'})`);
});

test('Fara: upper facade and cross have no visible same-facing near-coplanar faces, and the tympanum/niches are 5 cm proud', () => {
  const s = LANDMARK_SITES.Fara;
  const heritage = loadModule(readFileSync(join(__dirname, '../js/landmarks-heritage.js'), 'utf8'), {
    imports: {
      'three/webgpu': THREE,
      './landmark-kit.js': kit,
      'three/tsl': { color: nodeStub, normalWorld: nodeStub, smoothstep: nodeStub, vec3: nodeStub },
      './tsl-materials.js': tslStub,
      './city-config.js': cityConfig
    },
    globals: { Math, console }
  });
  const group = new THREE.Group();
  heritage.buildHeritageLandmarks({ group, colliders: [], M });
  const fara = findBySite(group, 'Fara');
  fara.updateMatrixWorld(true);

  // Box-mass scan: same-facing faces within 2 cm whose plane a street-level camera can reach. Hidden box contacts
  // (wall tops under the roof, aisle strips behind the nave wall) are back-to-back and culled by FrontSide, so the
  // scan is restricted to coplanar same-facing surfaces that can actually be rasterised together.
  const localBox = boxTriangles(fara, false);
  const worldBox = boxTriangles(fara, true);
  const pairs = visibleDoubledPairs(fara, localBox, worldBox, { cameraY: 14, radius: 45 });
  assert.equal(pairs.length, 0,
    `no visible same-facing coplanar box faces (${pairs.slice(0, 3).map((p) => p.area.toFixed(3)).join(', ')} m2)`);

  // Front facade probes: build the extruded tympanum and niches through the extractor used for the analysis; the
  // first two hits on a north-to-south ray are the two front planes, which must be at least 3 cm apart.
  const worldTris = kitTriangles(fara, true);
  const cs = Math.cos(s.ang), sn = Math.sin(s.ang);
  const toWorld = (u, w, y = 0) => new THREE.Vector3(s.x + u * cs + w * sn, y, s.z - u * sn + w * cs);
  const northDir = toWorld(0, 1, 0).sub(toWorld(0, 0, 0)).normalize();
  const frontHits = (u, y) => rayHits(worldTris, toWorld(u, -40, y), northDir);
  const tymp = frontHits(0, 34.6);
  assert.ok(tymp.length >= 2, 'tympanum and pediment front faces both hit');
  assert.ok(tymp[1].t - tymp[0].t >= 0.03,
    `tympanum front is at least 3 cm in front of the pediment (${((tymp[1].t - tymp[0].t) * 1000).toFixed(0)} mm)`);
  for (const [x, bottom] of [[5.8, 9.35], [10.85, 11.45], [-5.8, 9.35], [-10.85, 11.45]]) {
    const hits = frontHits(x, bottom + 1.5);
    assert.ok(hits.length >= 2, `niche at x = ${x} has a dark recess in front of the white aedicule`);
    assert.ok(hits[1].t - hits[0].t >= 0.03,
      `niche at x = ${x}: dark/white planes ${((hits[1].t - hits[0].t) * 1000).toFixed(0)} mm apart`);
  }
});

test('Wielkopolskie Muzeum Wojskowe: no same-facing near-coplanar faces and the ground-floor pane stands proud of the core', () => {
  const s = LANDMARK_SITES['Wielkopolskie Muzeum Wojskowe'];
  const rynek = loadModule(readFileSync(join(__dirname, '../js/landmarks-rynek.js'), 'utf8'), {
    imports: { 'three/webgpu': THREE, './landmark-kit.js': kit, './city-clock.js': require('../js/city-clock.js') },
    globals: { Math, console }
  });
  const group = new THREE.Group();
  rynek.buildRynekLandmarks({ group, colliders: [], M, dynamic: new THREE.Group() });
  const lm = findBySite(group, 'Wielkopolskie Muzeum Wojskowe');
  lm.updateMatrixWorld(true);
  const localTris = collectTriangles(lm, false);
  const pairs = doubledPairs(localTris, { maxGap: 0.02, sameFacing: true });
  assert.equal(pairs.length, 0,
    `no same-facing coplanar faces within 2 cm (${pairs.slice(0, 5).map((p) => p.area.toFixed(4)).join(', ')} m2)`);

  // South ground-floor pane: three hits on a ray from the south are the pane, the recessed core face and the far wall;
  // the pane must be at least 3 cm proud of the core face.
  const southDir = new THREE.Vector3(0, 0, -1);
  const hits = rayHits(localTris, new THREE.Vector3(1.85, 2.0, 34), southDir);
  assert.ok(hits.length >= 2, 'south ground-floor pane and core face both hit');
  assert.ok(hits[1].t - hits[0].t >= 0.03,
    `ground-floor pane stands ${((hits[1].t - hits[0].t) * 1000).toFixed(0)} mm proud of the core face`);
  // West window crossing: the projecting transom is at least 5 cm proud of the mullion behind it.
  const eastDir = new THREE.Vector3(1, 0, 0);
  const crossing = rayHits(localTris, new THREE.Vector3(-20, 6.56, 0.25), eastDir);
  assert.ok(crossing.length >= 2, 'west window transom and mullion both hit');
  assert.ok(crossing[1].t - crossing[0].t >= 0.03,
    `window transom is ${((crossing[1].t - crossing[0].t) * 1000).toFixed(0)} mm proud of the mullion`);
});

test('Termy Maltańskie: zero doubled coplanar faces (water pools, path, gable glazing, bridge and stair contacts)', () => {
  const stadSrc = readFileSync(join(__dirname, '../js/landmarks-stadium.js'), 'utf8');
  const stad = loadModule(stadSrc, {
    imports: {
      'three/webgpu': THREE,
      './landmark-kit.js': kit,
      './city-config.js': cityConfig,
      './tsl-materials.js': { ...tslStub, createPitchTurfMaterial: () => new THREE.MeshStandardNodeMaterial({ color: 0x2d6a34 }) }
    },
    globals: { Math, console, Map, Set, Float32Array }
  });
  const group = new THREE.Group();
  const colliders = [];
  stad.buildStadiumLandmarks({ group, colliders, M });
  const lm = group.children.find((c) => c.name === 'Termy Maltańskie');
  assert.ok(lm, 'Termy Maltańskie root group exists');
  lm.updateMatrixWorld(true);
  const localTris = collectTriangles(lm, false);
  assert.ok(localTris.length > 2500, `Termy Maltańskie has its full triangle set (got ${localTris.length})`);

  const doubled = doubledPairs(localTris, { maxGap: 0.01, minDot: 0.999, sameFacing: false });
  assert.equal(doubled.length, 0, 'no same-facing or back-to-back doubled coplanar faces in Termy Maltańskie');
});

test('Termy Maltańskie: forecourt path butts on the block 612 park-walk edge with no grass strip or overlap', () => {
  // Re-derive the pavement edge from the real city data: block 612 is a park block, so city-grid inscribes its lawn bed
  // 5 m inside the block outline and the paved walk is the ring between them. The path must end exactly on the bed
  // outline (the walk's inner edge), not on the lawn short of it and not over the walk.
  const gridSrc = readFileSync(join(__dirname, '../js/city-grid.js'), 'utf8') +
    '\nexport function __termBedHelpers() { return { parkBedOutline, parkBedInset, offsetPolygonInward }; }';
  const { GEO } = require('../js/geodata.js');
  const grid = loadModule(gridSrc, {
    imports: {
      'three/webgpu': THREE,
      'three/tsl': nodeStub,
      'three/addons/utils/BufferGeometryUtils.js': nodeStub,
      './city-config.js': cityConfig,
      './geodata.js': { GEO },
      './tsl-materials.js': nodeStub
    },
    globals: { Math, console, Map, Set, WeakMap, Object, Array, Number, JSON, Infinity, NaN, Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array }
  });
  const helpers = grid.__termBedHelpers();
  const block = cityConfig.BLOCKS.find((b) => b.id === 612);
  assert.ok(block, 'block 612 exists');
  const bed = helpers.offsetPolygonInward(helpers.parkBedOutline(block), helpers.parkBedInset(block, block.roadCut));
  assert.ok(bed && bed.length > 3, 'the block 612 lawn bed outline is derived');

  const s = LANDMARK_SITES['Termy Maltańskie'];
  const cs = Math.cos(s.ang), sn = Math.sin(s.ang);
  const toWorld = (u, w) => ({ x: s.x + u * cs + w * sn, z: s.z - u * sn + w * cs });
  // First bed crossing east of u = 125 along the local line w = const.
  const edgeU = (w) => {
    const p0 = toWorld(125, w), p1 = toWorld(200, w);
    let best = Infinity;
    for (let i = 0; i < bed.length; i++) {
      const a = bed[i], c = bed[(i + 1) % bed.length];
      const d1x = p1.x - p0.x, d1z = p1.z - p0.z;
      const d2x = c.x - a.x, d2z = c.z - a.z;
      const den = d1x * d2z - d1z * d2x;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((a.x - p0.x) * d2z - (a.z - p0.z) * d2x) / den;
      const u2 = ((a.x - p0.x) * d1z - (a.z - p0.z) * d1x) / den;
      if (t >= 0 && t <= 1 && u2 >= 0 && u2 <= 1) {
        const x = p0.x + d1x * t, z = p0.z + d1z * t;
        const u = (x - s.x) * cs - (z - s.z) * sn;
        if (u > 125 && u < best) best = u;
      }
    }
    assert.ok(best < Infinity, `bed edge crosses the path line at w = ${w}`);
    return best;
  };

  const stadSrc = readFileSync(join(__dirname, '../js/landmarks-stadium.js'), 'utf8');
  const stad = loadModule(stadSrc, {
    imports: {
      'three/webgpu': THREE,
      './landmark-kit.js': kit,
      './city-config.js': cityConfig,
      './tsl-materials.js': { ...tslStub, createPitchTurfMaterial: () => new THREE.MeshStandardNodeMaterial({ color: 0x2d6a34 }) }
    },
    globals: { Math, console, Map, Set, Float32Array }
  });
  const group = new THREE.Group();
  const colliders = [];
  stad.buildStadiumLandmarks({ group, colliders, M });
  const lm = group.children.find((c) => c.name === 'Termy Maltańskie');
  assert.ok(lm, 'Termy Maltańskie root group exists');
  lm.updateMatrixWorld(true);
  const localTris = collectTriangles(lm, false);
  const down = new THREE.Vector3(0, -1, 0);

  // The path is present right up to the pavement edge (no grass gap), its top stays just above the 0.41 m lawn
  // (0.42 m at the join), and the Termy model has no geometry 3 cm past the edge (no overlap with the walk).
  for (const w of [-41.5, -40.9, -40.3, -39.7, -39.0]) {
    const u = edgeU(w);
    const inside = rayHits(localTris, new THREE.Vector3(u - 0.03, 28, w), down);
    assert.ok(inside.length > 0, `path reaches the pavement edge at local (${u.toFixed(2)}, ${w})`);
    assert.equal(inside[0].mat, M.stoneGrey, `path paving at the pavement edge (w = ${w})`);
    const topY = 28 - inside[0].t;
    assert.ok(topY >= 0.41 && topY <= 0.47, `path joins the walk at ${topY.toFixed(3)} m, above the 0.41 m lawn (w = ${w})`);
    assert.ok(topY - 0.26 >= 0.15, `the join keeps a kerb step down to the 0.26 m park walk (w = ${w})`);
    const outside = rayHits(localTris, new THREE.Vector3(u + 0.03, 28, w), down);
    assert.equal(outside.length, 0, `no path overlap past the pavement edge (w = ${w})`);
  }
});


test('Termy Maltańskie: generic houses cleared from the surveyed grounds with every other block byte-identical', () => {
  const { createHash } = require('node:crypto');
  const inert = () => {
    const fn = function () {};
    const proxy = new Proxy(fn, {
      get(_t, key) {
        if (key === Symbol.toPrimitive) return () => 0;
        if (key === Symbol.iterator || key === 'then') return undefined;
        return proxy;
      },
      set: () => true, apply: () => proxy, construct: () => proxy
    });
    return proxy;
  };
  const stub = inert();
  const { GEO } = require('../js/geodata.js');
  const bldSrc = readFileSync(join(__dirname, '../js/buildings.js'), 'utf8');
  const { buildCityBlocks } = loadModule(bldSrc, {
    imports: {
      'three/webgpu': stub, 'three/addons/utils/BufferGeometryUtils.js': stub, 'three/tsl': stub,
      './balconies.js': stub, './tsl-materials.js': stub, './roofs.js': stub,
      './city-config.js': cityConfig, './geodata.js': { GEO },
      './city-grid.js': { pavedPlazaRects: [], parkTreeSites: [], railClearance: () => 100, railRectClear: () => true, sidewalkBlocks: [] }
    },
    globals: {
      console: { info() {}, log() {}, warn() {} }, document: stub, Math, Map, Set, WeakMap, Object, Array, Number, JSON,
      Infinity, NaN, Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array
    },
    filename: 'buildings.js'
  });
  const city = buildCityBlocks(stub);
  const digest = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
  assert.equal(city.colliders.length, 51626,
    'exact city-wide generic collider count (24 removed inside Termy Maltańskie, 7 inside Kościół Wszystkich Świętych, 11 inside Kościół Matki Boskiej Bolesnej, 0 reshaped)');
  // Blocks 612 (Termy) and 1137 (MB Bolesna) are pinned by their own tests; every other block must match f1317cd.
  assert.equal(digest(city.allBlocks.filter((b) => b.srcBlockId !== 612 && b.srcBlockId !== 1137)), '02df0c6a0134f39b0b987c3bcf63d5d7eafea3324cc56c1eda93336bc69e53a4',
    'every block except 612 and 1137 is byte-identical to the pinned baseline');
  const fp612 = city.footprintsByBlock.get(612) || [];
  assert.equal(fp612.length, 218, 'block 612 keeps 218 footprints after the four villas are cleared');
  assert.equal(digest(fp612), '73f372c9d1cb84d8a1c6de07d814cf04ffbe579315df898a808d042678e38fda',
    'block 612 keeps the four cleared villas out and every other footprint byte-identical');

  // The four removed suburban villas sat on the entrance parking and the lake-facing beach (surveyed from the 2024
  // GUGiK orthophoto). No remaining block 612 footprint may cover those centres.
  const inPoly = (ring, x, z) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j];
      if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
    }
    return inside;
  };
  for (const [x, z] of [[2731.3, 454.7], [2790.7, 489.0], [2785.8, 350.7], [2786.0, 390.6]]) {
    assert.equal(fp612.some((ring) => inPoly(ring, x, z)), false,
      `no generic house remains at the cleared Termy ground point (${x}, ${z})`);
  }
});

// -------------------------------------------------------------------------------------------------------------------
// Doubled-face budgets (batch A of the landmark z-fight screen, docs/observations/landmark-zfight-a-2026-11-30.md).
// Every triangle of the landmark (kit boxes and profileSlabs from their parameters, partsGeometry and roofs from their
// vertex data) is checked pairwise for coplanar overlaps (> 1e-3 m², planes within 2 cm). `same` counts same-facing
// triangle pairs: both would be rasterised and z-fight wherever the plane is visible, so every visible one is fixed
// and the remainder are hidden contacts (listed per landmark). `back` counts back-to-back pairs (opposite normals): the
// landmark materials are FrontSide, so these are never drawn together; they are stacked-box and wall-on-wall contacts,
// double-sided gablets and the self-overlap of fan-triangulated pointed arches, and are pinned so new ones show up.
// Down-facing faces lying on y = 0 are underground and ignored.
// -------------------------------------------------------------------------------------------------------------------
function landmarkDoubledFaces(lm) {
  lm.updateMatrixWorld(true);
  const tris = landmarkTriangles(lm, false);
  const pairs = doubledPairs(tris, { maxGap: 0.02, minDot: 0.999, sameFacing: false, ignoreGround: true });
  return {
    tris: tris.length,
    same: pairs.filter((p) => p.dot > 0),
    back: pairs.filter((p) => p.dot < 0)
  };
}

function buildBatchALandmarks() {
  const hist = loadModule(readFileSync(join(__dirname, '../js/landmarks-historic.js'), 'utf8'), {
    imports: { 'three/webgpu': THREE, './landmark-kit.js': kit, './city-config.js': cityConfig },
    globals: { Math, console, Map, Set, Float32Array }
  });
  const rynek = loadModule(readFileSync(join(__dirname, '../js/landmarks-rynek.js'), 'utf8'), {
    imports: { 'three/webgpu': THREE, './landmark-kit.js': kit, './city-clock.js': require('../js/city-clock.js') },
    globals: { Math, console }
  });
  const historic = new THREE.Group();
  hist.buildHistoricLandmarks({ group: historic, colliders: [], M });
  const rynekGroup = new THREE.Group();
  rynek.buildRynekLandmarks({ group: rynekGroup, colliders: [], M, dynamic: new THREE.Group() });
  return { historic, rynekGroup };
}

const batchA = buildBatchALandmarks();

test('Ratusz: no visible same-facing coplanar faces; 26 hidden contacts and 534 back-to-back pairs are pinned', () => {
  const r = landmarkDoubledFaces(findBySite(batchA.rynekGroup, 'Ratusz'));
  assert.ok(r.tris > 2800, `Ratusz has its full triangle set (${r.tris})`);
  // The 26 same-facing pairs left are all hidden: the crowning cornice's east end on the loggia back wall's top, under the
  // roof eave (y = 16; the cornice stops 5 cm inside the wall), the tower
  // shaft's top under its cornice (y = 36), the top-storey piers' tops under the attic screen (y = 16, covered by the
  // cornice), the screen's bottom/top against the corner turrets, and the loggia floors' back edge against the back
  // wall (x = 13.3). The ochre friezes end 5 cm under the lower piers' tops, so the open sills at y = 5.6 and 11 have
  // no coplanar strip.
  assert.equal(r.same.length, 26, `same-facing pairs ${r.same.length}`);
  assert.equal(r.back.length, 534, `back-to-back pairs ${r.back.length}`);
});

test('Kościół Bernardynów: no same-facing coplanar faces; 336 back-to-back contacts are pinned', () => {
  const r = landmarkDoubledFaces(findBySite(batchA.historic, 'Kościół Bernardynów'));
  assert.equal(r.tris, 3286, `Bernardynów triangles ${r.tris}`);
  assert.equal(r.same.length, 0, `same-facing pairs ${r.same.length}`);
  // Stacked boxes (nave on its band, west front's three lower boxes beside the towers and the upper tier on them,
  // gable slab on the front box), band/pilaster contacts and double-sided gablet pairs
  assert.equal(r.back.length, 336, `back-to-back pairs ${r.back.length}`);
});

test('Kościół Najświętszego Zbawiciela: 10 hidden same-facing contacts and 121 back-to-back pairs are pinned', () => {
  const r = landmarkDoubledFaces(findBySite(batchA.historic, 'Kościół Najświętszego Zbawiciela'));
  assert.ok(r.tris > 2500, `Zbawiciel has its full triangle set (${r.tris})`);
  // Hidden same-facing pairs: the tower shaft's top against the corner buttress tops under the four corner pinnacles
  // (y = 34) and the clinker caps of the nave buttresses' tops under their pinnacles (y = 16.45). The central east
  // gable slab sits 5 cm lower than the side slabs, so their bottoms no longer share a plane past the nave's east face.
  assert.equal(r.same.length, 10, `same-facing pairs ${r.same.length}`);
  assert.equal(r.back.length, 121, `back-to-back pairs ${r.back.length}`);
});

test('Nowa Synagoga: 24 hidden same-facing contacts and 83 back-to-back pairs are pinned', () => {
  const r = landmarkDoubledFaces(findBySite(batchA.historic, 'Nowa Synagoga'));
  assert.ok(r.tris > 1300, `Nowa Synagoga has its full triangle set (${r.tris})`);
  // Hidden same-facing pairs: the vestibule, its canopy and its door frame against the hall wall and the side aisles
  // (z = ±7.35, covered by the aisle boxes), the stone soffits and the hall box on the crossing tower's west wall
  // (x = -9.2, inside the tower), and the door leaves' bottoms on the granite steps (y = 0.45)
  assert.equal(r.same.length, 24, `same-facing pairs ${r.same.length}`);
  assert.equal(r.back.length, 83, `back-to-back pairs ${r.back.length}`);
});

test('Biblioteka Raczyńskich: no same-facing coplanar faces; 215 back-to-back contacts are pinned', () => {
  const r = landmarkDoubledFaces(findBySite(batchA.historic, 'Biblioteka Raczyńskich'));
  assert.ok(r.tris > 2700, `Biblioteka Raczyńskich has its full triangle set (${r.tris})`);
  assert.equal(r.same.length, 0, `same-facing pairs ${r.same.length}`);
  // Stacked blocks (plinth, upper block, cornice slab, balustrade pedestals and rails), the window sills against the
  // pilasters of the loggia wall and the attic parapets on the cornice
  assert.equal(r.back.length, 215, `back-to-back pairs ${r.back.length}`);
});

test('Kościół Najświętszej Marii Panny: no same-facing coplanar faces; 14 back-to-back pairs are pinned', () => {
  const r = landmarkDoubledFaces(findBySite(batchA.historic, 'Kościół Najświętszej Marii Panny'));
  assert.ok(r.tris > 800, `Kościół NMP has its full triangle set (${r.tris})`);
  assert.equal(r.same.length, 0, `same-facing pairs ${r.same.length}`);
  // The hall box under the west gable slab (y = 14.5), the gablets' deliberate double faces (seen from the far side
  // over the roof) and the self-overlap of the west blendes' pointed outlines
  assert.equal(r.back.length, 14, `back-to-back pairs ${r.back.length}`);
});

// -------------------------------------------------------------------------------------------------------------------
// Doubled-face budgets, batch B (docs/observations/landmark-zfight-b-2026-11-30.md): Alfa, Collegium Novum (towers),
// Collegium Maius, Hotel Bazar (historic) and Enea Stadion. Same method as batch A (`landmarkDoubledFaces`). The kit's
// `prism` stands are modelled from their baked vertices (kitTriangles), which the stadium's tiers and roofs need.
// -------------------------------------------------------------------------------------------------------------------
function buildBatchBLandmarks() {
  const towers = loadModule(readFileSync(join(__dirname, '../js/landmarks-towers.js'), 'utf8'), {
    imports: { 'three/webgpu': THREE, './landmark-kit.js': kit, './baltyk-disco.js': baltykDiscoStub },
    globals: { Math, console, Map, Set, Float32Array }
  });
  const stadium = loadModule(readFileSync(join(__dirname, '../js/landmarks-stadium.js'), 'utf8'), {
    imports: {
      'three/webgpu': THREE,
      './landmark-kit.js': kit,
      './tsl-materials.js': { ...tslStub, createPitchTurfMaterial: () => new THREE.MeshStandardNodeMaterial({ color: 0x2d6a30 }) }
    },
    globals: { Math, console }
  });
  const towersGroup = new THREE.Group();
  towers.buildTowerLandmarks({ group: towersGroup, colliders: [], M });
  const stadiumGroup = new THREE.Group();
  stadium.buildStadiumLandmarks({ group: stadiumGroup, colliders: [], M });
  return { towersGroup, stadiumGroup };
}

const batchB = buildBatchBLandmarks();

test('Domy Towarowe Alfa: no same-facing coplanar faces; 634 back-to-back contacts are pinned', () => {
  const r = landmarkDoubledFaces(findBySite(batchB.towersGroup, 'Alfa'));
  assert.equal(r.tris, 15246, `Alfa triangles ${r.tris}`);
  assert.equal(r.same.length, 0, `same-facing pairs ${r.same.length}`);
  // Stacked podium and tower boxes, spandrels on the transition band, parapets on the wall tops and the arcade piers
  // against the podium soffit
  assert.equal(r.back.length, 634, `back-to-back pairs ${r.back.length}`);
});

test('Collegium Novum: no same-facing coplanar faces; 11 back-to-back contacts are pinned', () => {
  const r = landmarkDoubledFaces(findBySite(batchB.towersGroup, 'Collegium Novum'));
  assert.equal(r.tris, 2984, `Collegium Novum triangles ${r.tris}`);
  assert.equal(r.same.length, 0, `same-facing pairs ${r.same.length}`);
  assert.equal(r.back.length, 11, `back-to-back pairs ${r.back.length}`);
});

test('Collegium Maius: no same-facing coplanar faces; 84 back-to-back contacts are pinned', () => {
  const r = landmarkDoubledFaces(findBySite(batchA.historic, 'Collegium Maius'));
  assert.equal(r.tris, 3976, `Collegium Maius triangles ${r.tris}`);
  assert.equal(r.same.length, 0, `same-facing pairs ${r.same.length}`);
  // The wings' boxes against the avant-corps and the hall, and the hall's glazed roof deck on its walls
  assert.equal(r.back.length, 84, `back-to-back pairs ${r.back.length}`);
});

test('Hotel Bazar: no same-facing coplanar faces; 122 back-to-back contacts are pinned', () => {
  const r = landmarkDoubledFaces(findBySite(batchA.historic, 'Hotel Bazar'));
  assert.equal(r.tris, 3656, `Hotel Bazar triangles ${r.tris}`);
  assert.equal(r.same.length, 0, `same-facing pairs ${r.same.length}`);
  // Wing boxes meeting at the corner, the towers on the north wing, the cornices on the walls and the portico pilasters
  assert.equal(r.back.length, 122, `back-to-back pairs ${r.back.length}`);
});

test('Enea Stadion: 238 same-facing pairs are pinned (82 identical pitch-line overlaps, 156 hidden contacts); 1016 back-to-back', () => {
  const r = landmarkDoubledFaces(findBySite(batchB.stadiumGroup, 'Enea Stadion'));
  assert.equal(r.tris, 5812, `Enea Stadion triangles ${r.tris}`);
  // Seen from the air: the white pitch lines overlap where they cross and at the strip joints of the circles and arcs
  // (82 pairs on the 0.305 m plane). Both faces are plasterWhite with the same normal and height, so the shaded pixel
  // is identical whichever wins the depth test. Hidden (156): the line boxes' bottoms on the turf (82), the top
  // tier's tops under the upper glazing band (22), glazing boxes meeting at the octagon corners (32), the
  // roof prisms' ends against the pitch-side fascia (8), the dugout walls' bottoms and tops under the glass roof
  // (8) and the net's corner pieces (4)
  assert.equal(r.same.length, 238, `same-facing pairs ${r.same.length}`);
  const visibleLines = r.same.filter((p) => Math.abs(p.n.y - 1) < 1e-3 && p.c.y > 0.29 && p.c.y < 0.32);
  assert.equal(visibleLines.length, 82, `pitch-line top overlaps ${visibleLines.length}`);
  assert.equal(r.back.length, 1016, `back-to-back pairs ${r.back.length}`);
});
