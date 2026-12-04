// js/landuse.js
// Furnishes blank block land from OSM landuse (GEO.landuse, tools/poz-landuse.mjs): allotment gardens with hedged plots,
// sheds and fruit trees, garage courts on asphalt, construction sites behind a hoarding with site containers, meadow
// or field ground, brownfields (rubble/slabs, low remnant fencing, scrub and pioneer trees), quarries (stepped pale
// gravel/sand pit benches, spoil mounds and boulders), plant nurseries (ordered mulch beds, shrub rows and
// polytunnels), village greens, orchards and farmyards. Everything is build-time: flat ground meshes merged per 512 m
// cell, one instanced unit-box mesh (sheds, garages, hoarding, hedges, slabs, spoil, polytunnels, nursery rows) and
// tree sites appended to city-grid's park tree list, so no per-frame work is added and the street frontage, generated
// footprints and lot layouts stay untouched.
//
// The patches lie on curb islands at least 4 m from the kerb, outside parks, plazas and water (geodata). This module adds
// the runtime rules: nothing stands within `FOOT_KEEP` of a generated footprint, a building collider, a landmark site, a
// canopy roof, an industry structure, or a tree or prop collider city-grid already placed, or off the patch; props keep
// off the rails (`railRectClear`/`clearOfRails`); trees use the production wall and rail clearances plus a 2.5 m margin
// from mapped OSM trees and from existing tree sites. Props are `propColliders` like benches and planters (player only:
// traffic and pedestrians never read them); fences and hedges are visual except the construction hoarding.
// Shadows: everything casts on high only (`castShadows`); `LandUse` is a prop-proxy root in scene-culling.js, so the
// boxes bake into the merged 500 m prop shadow cells instead of adding shadow draws of their own.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GEO } from './geodata.js';
import { LANDMARK_SITES, distToWater } from './city-config.js';
import { createParkLawnMaterial } from './tsl-materials.js';

const GROUND_Y = 0.262; // 4 cm over the 0.22 m sidewalk slab and 1 cm over the 0.25 m yard lawns of buildings.js
const FARMLAND_Y = 0.257; // 5 mm below meadow/allotments so overlapping rural polygons never fight
const RURAL_GROUND_Y = 0.268; // 6 mm above meadow/allotments for brownfield, quarry, nursery and farmyard bases
const GARAGE_Y = 0.270; // 8 mm above meadow/allotments
const CONSTRUCTION_Y = 0.272; // 1 cm above meadow/allotments and 2 mm above garage courts
const CELL = 512; // ground mesh chunk
const FOOT_KEEP = 1.0; // m from footprints and colliders to a prop
const LANDMARK_MARGIN = 3; // as the landmark reserves
const TREE_KEEP = 2.5; // m between a new tree and an OSM or existing tree site
const TREE_BOX = 1.2; // half size of the box an existing tree blocks for props (trunk and crown spread)
const RING_INSET = 0.5; // plots, rows and panels stay this far inside the patch outline

// Allotment plots (a ROD plot is 300-500 m²): 16 x 22 m with a 3 m path along their front
const PLOT_W = 16, PLOT_D = 22, PATH_W = 3, PLOT_PITCH = PLOT_D + PATH_W;
const SHED_W = 2.3, SHED_D = 2.4, SHED_H = 2.1;
const SHED_COLORS = [0x8a6a4a, 0x6d7f5c, 0xa3623f, 0x9a9a92, 0x56708a, 0xb59a6c];
const HEDGE_COLORS = [0x335a30, 0x3b6035, 0x2d4f2b, 0x41633a]; // dull, dark greens: lit faces must not read as lime
// Garage court rows: 2.8 m bays, 5.6 m deep, a 6.5 m aisle in front
const GARAGE_W = 2.8, GARAGE_D = 5.6, AISLE = 6.5;
const GARAGE_COLORS = [0x9b958a, 0xa59f93, 0x8d8a82, 0xaaa395];
const DOOR_COLORS = [0x6b4a3a, 0x3f5a46, 0x4c5d73, 0x7a7d80, 0x8a3a2e];
// Construction sites
const FENCE_H = 2.0, FENCE_PANEL = 5, FENCE_COLOR = 0x8f969b;
const CONTAINER_COLORS = [0x3a5f8f, 0x8f3a32, 0x4b7a5a, 0xb3b0a6, 0xc79a3a];
const GROUND_COLORS = {
  soil: 0x7d6c55, asphalt: 0x3b3d40, gravel: 0xb3a98f, field: [0x8a8548, 0x6b6a3a, 0x9b8a58],
  brownfield: 0x6f6759, brownfieldPad: [0x8c8980, 0x7c7971], brownfieldRubble: [0x5e574d, 0x877b67],
  quarryRim: 0xa89b7e, quarryBench: 0xc3b799, quarryPit: 0xd8ceb2,
  nurserySoil: 0x594a3a, nurseryBed: 0x3b2f23, farmyard: 0x87775f
};
const SCRUB_COLORS = [0x4a5938, 0x56623e, 0x3e4d2f];
const NURSERY_GREENS = [0x3c6b34, 0x4b7a3d, 0x2f572b, 0x588243];
const SLAB_COLORS = [0x8a877e, 0x75726a, 0x7d766b];
const SPOIL_COLORS = [0xc9bda0, 0xb5a88b, 0x9e9585];
const BOULDER_COLORS = [0x8c877d, 0x9e978b, 0x7d786f];

const prand = (x, z, k = 0) => {
  const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453;
  return s - Math.floor(s);
};

function pointInFlat(ring, x, z) {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const xi = ring[i], zi = ring[i + 1], xj = ring[j], zj = ring[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

// [ang, ring, hole, ...] -> { ang, ring, holes, bbox, area, ccw }
function preparePatch(rec) {
  const [ang, ring, ...holes] = rec;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, a = 0;
  for (let i = 0; i < ring.length; i += 2) {
    x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]);
    z0 = Math.min(z0, ring[i + 1]); z1 = Math.max(z1, ring[i + 1]);
    const j = (i + 2) % ring.length;
    a += ring[i] * ring[j + 1] - ring[j] * ring[i + 1];
  }
  return { ang, ring, holes, x0, x1, z0, z1, area: Math.abs(a) / 2, ccw: a > 0 };
}
const inPatch = (p, x, z) => x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1 && pointInFlat(p.ring, x, z) &&
  !p.holes.some((h) => pointInFlat(h, x, z));

// Point-in-patch with every one of eight probes `r` metres around it inside too (an inset test)
const inPatchInset = (p, x, z, r) => {
  if (!inPatch(p, x, z)) return false;
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4;
    if (!inPatch(p, x + Math.cos(a) * r, z + Math.sin(a) * r)) return false;
  }
  return true;
};

// Oriented box (cx, cz, half extents, rotation.y) against an AABB: separating-axis test, true when they overlap
function obbHitsAabb(cx, cz, hx, hz, cs, sn, minX, maxX, minZ, maxZ) {
  const ex = Math.abs(cs) * hx + Math.abs(sn) * hz, ez = Math.abs(sn) * hx + Math.abs(cs) * hz;
  if (cx + ex < minX || cx - ex > maxX || cz + ez < minZ || cz - ez > maxZ) return false;
  const bx = (minX + maxX) / 2 - cx, bz = (minZ + maxZ) / 2 - cz;
  const ax = (maxX - minX) / 2, az = (maxZ - minZ) / 2;
  const lx = bx * cs - bz * sn, lz = bx * sn + bz * cs; // box centre in the oriented frame (x -> (cs, -sn))
  const fx = Math.abs(cs) * ax + Math.abs(sn) * az, fz = Math.abs(sn) * ax + Math.abs(cs) * az;
  return Math.abs(lx) <= hx + fx && Math.abs(lz) <= hz + fz;
}

function createBlockedIndex(footprints, colliders, propColliders, treeSites) {
  const CELL_B = 32;
  const grid = new Map();
  const add = (minX, maxX, minZ, maxZ) => {
    const rec = [minX, maxX, minZ, maxZ];
    for (let ix = Math.floor(minX / CELL_B); ix <= Math.floor(maxX / CELL_B); ix++) {
      for (let iz = Math.floor(minZ / CELL_B); iz <= Math.floor(maxZ / CELL_B); iz++) {
        const k = ix * 100000 + iz;
        const list = grid.get(k);
        if (list) list.push(rec);
        else grid.set(k, [rec]);
      }
    }
  };
  if (footprints) {
    for (const list of footprints.values()) {
      for (const pts of list) {
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
        add(x0, x1, z0, z1);
      }
    }
  }
  for (const c of colliders || []) if (!(c.minY > 3.5)) add(c.minX, c.maxX, c.minZ, c.maxZ);
  // What city-grid already stands here: its prop colliders (benches, planters, trunks) and tree sites
  for (const c of propColliders || []) add(c.minX, c.maxX, c.minZ, c.maxZ);
  for (const t of treeSites || []) add(t.x - TREE_BOX, t.x + TREE_BOX, t.z - TREE_BOX, t.z + TREE_BOX);
  // Canopy roofs (buildCanopies runs later; its columns stand under the roof) and industry structures (substations,
  // tanks: no angle is kept, so the box of their radius)
  for (const c of GEO.canopies || []) add(c.x0, c.x1, c.z0, c.z1);
  for (const s of GEO.industry || []) {
    const r = Math.hypot(s.w, s.d) / 2;
    add(s.x - r, s.x + r, s.z - r, s.z + r);
  }
  // Landmark sites (their own models stand there), grown by the reserve margin
  for (const t of Object.values(LANDMARK_SITES || {})) {
    let xs, zs;
    if (t.ring && t.ring.length >= 6) {
      xs = []; zs = [];
      for (let i = 0; i + 1 < t.ring.length; i += 2) { xs.push(t.ring[i]); zs.push(t.ring[i + 1]); }
    } else if (t.w > 0 && t.d > 0) {
      const r = Math.hypot(t.w, t.d) / 2;
      xs = [t.x - r, t.x + r]; zs = [t.z - r, t.z + r];
    } else continue;
    add(Math.min(...xs) - LANDMARK_MARGIN, Math.max(...xs) + LANDMARK_MARGIN,
      Math.min(...zs) - LANDMARK_MARGIN, Math.max(...zs) + LANDMARK_MARGIN);
  }
  // True when the oriented box, grown by `keep`, touches a footprint, collider or landmark site
  return function obbBlocked(cx, cz, hx, hz, rotY, keep = FOOT_KEEP) {
    const cs = Math.cos(rotY), sn = Math.sin(rotY);
    const ex = Math.abs(cs) * hx + Math.abs(sn) * hz + keep, ez = Math.abs(sn) * hx + Math.abs(cs) * hz + keep;
    for (let ix = Math.floor((cx - ex) / CELL_B); ix <= Math.floor((cx + ex) / CELL_B); ix++) {
      for (let iz = Math.floor((cz - ez) / CELL_B); iz <= Math.floor((cz + ez) / CELL_B); iz++) {
        const list = grid.get(ix * 100000 + iz);
        if (!list) continue;
        for (const r of list) {
          if (obbHitsAabb(cx, cz, hx + keep, hz + keep, cs, sn, r[0], r[1], r[2], r[3])) return true;
        }
      }
    }
    return false;
  };
}

// Mapped OSM trees plus the tree sites that exist already (and each one planted here): { near(x, z), add(x, z) }
function createTreeIndex(treeSites) {
  const T = 16;
  const grid = new Map();
  const pts = [];
  const add = (x, z) => {
    const k = Math.floor(x / T) * 100000 + Math.floor(z / T);
    const list = grid.get(k);
    if (list) list.push(pts.length);
    else grid.set(k, [pts.length]);
    pts.push(x, z);
  };
  const flat = GEO.trees || [];
  for (let i = 0; i + 3 < flat.length; i += 4) add(flat[i], flat[i + 1]);
  for (const t of treeSites || []) add(t.x, t.z);
  const near = (x, z) => {
    for (let ix = Math.floor((x - TREE_KEEP) / T); ix <= Math.floor((x + TREE_KEEP) / T); ix++) {
      for (let iz = Math.floor((z - TREE_KEEP) / T); iz <= Math.floor((z + TREE_KEEP) / T); iz++) {
        for (const i of grid.get(ix * 100000 + iz) || []) {
          if (Math.hypot(pts[i] - x, pts[i + 1] - z) < TREE_KEEP) return true;
        }
      }
    }
    return false;
  };
  return { near, add };
}

function patchGeometry(p, hex, y = GROUND_Y) {
  const shape = new THREE.Shape();
  for (let i = 0; i < p.ring.length; i += 2) {
    if (i === 0) shape.moveTo(p.ring[i], -p.ring[i + 1]);
    else shape.lineTo(p.ring[i], -p.ring[i + 1]);
  }
  shape.closePath();
  for (const h of p.holes) {
    const path = new THREE.Path();
    for (let i = 0; i < h.length; i += 2) {
      if (i === 0) path.moveTo(h[i], -h[i + 1]);
      else path.lineTo(h[i], -h[i + 1]);
    }
    path.closePath();
    shape.holes.push(path);
  }
  const geo = new THREE.ShapeGeometry(shape, 1);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, y, 0);
  return hex === null ? geo : tint(geo, hex);
}

function tint(geo, hex) {
  const n = geo.attributes.position.count;
  const c = new THREE.Color(hex);
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

// A flat ground quad (an oriented rectangle) for paths, pads, pit benches and nursery beds
function quadGeometry(cx, cz, hx, hz, rotY, hex, lift = 0.004, baseY = GROUND_Y) {
  const geo = new THREE.PlaneGeometry(hx * 2, hz * 2);
  geo.rotateX(-Math.PI / 2);
  geo.rotateY(rotY);
  geo.translate(cx, baseY + lift, cz);
  return tint(geo, hex);
}

function buildLandUse(opts = {}) {
  const {
    footprints = null, colliders = [], treeSites = [], propColliders = [],
    clearOfRails = () => true, railRectClear = () => true, isClearOfWalls = () => true, castShadows = true
  } = opts;
  const group = new THREE.Group();
  group.name = 'LandUse';
  const data = GEO.landuse;
  const stats = {
    patches: 0, haGround: 0, plots: 0, sheds: 0, garages: 0, containers: 0, fencePanels: 0, hedges: 0,
    slabs: 0, scrub: 0, spoil: 0, polytunnels: 0, nurseryRows: 0, farmProps: 0, boxes: 0, trees: 0, colliders: 0
  };
  if (!data) return { group, stats };

  const obbBlocked = createBlockedIndex(footprints, colliders, propColliders, treeSites);
  const trees = createTreeIndex(treeSites);
  const boxes = []; // { x, y, z, w, h, d, rotY, color } sheds, garages, containers, hoarding and hedges
  const lawnGeos = new Map(), flatGeos = new Map(); // flat ground geometry by 512 m cell
  const addGround = (map, geo, cx, cz) => {
    const key = `${Math.floor(cx / CELL)},${Math.floor(cz / CELL)}`;
    const list = map.get(key);
    if (list) list.push(geo);
    else map.set(key, [geo]);
  };

  const addCollider = (x, z, hx, hz, rotY, maxY) => {
    const cs = Math.cos(rotY), sn = Math.sin(rotY);
    const ex = Math.abs(cs) * hx + Math.abs(sn) * hz, ez = Math.abs(sn) * hx + Math.abs(cs) * hz;
    propColliders.push({ minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, maxY, obb: { cx: x, cz: z, hx, hz, cs, sn } });
    stats.colliders++;
  };
  // `tier` is the tree field's draw-distance tier (trees.js): 1 for meadow trees, 2 for the small allotment fruit trees;
  // `denseNear` is the allotment trees' whole-crown-at-every-distance flag
  const plantTree = (p, x, z, scale, species, inset, tier, denseNear = false) => {
    if (!inPatchInset(p, x, z, inset) || trees.near(x, z) || distToWater(x, z) < 4) return false;
    if (obbBlocked(x, z, 0.5, 0.5, 0, 1.0) || !isClearOfWalls(x, z, scale, species, 1.0, GROUND_Y, tier)) return false;
    if (!clearOfRails(x, z, 0.4 * scale, { scale, species })) return false;
    const site = { x, y: GROUND_Y, z, scale, species, tier };
    if (denseNear) site.denseNear = true;
    treeSites.push(site);
    trees.add(x, z);
    const cs = { minX: x - 0.28 * scale, maxX: x + 0.28 * scale, minZ: z - 0.28 * scale, maxZ: z + 0.28 * scale, maxY: GROUND_Y + 3 };
    cs.isTrunk = true;
    propColliders.push(cs);
    site.collider = cs;
    stats.trees++;
    return true;
  };

  // A patch's plot frame: u along `ang`, v across it, extents of the outline in that frame
  const frame = (p) => {
    const cs = Math.cos(p.ang), sn = Math.sin(p.ang);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let i = 0; i < p.ring.length; i += 2) {
      const u = p.ring[i] * cs + p.ring[i + 1] * sn, v = -p.ring[i] * sn + p.ring[i + 1] * cs;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    return { cs, sn, u0, u1, v0, v1, rotY: -p.ang, at: (u, v) => [u * cs - v * sn, u * sn + v * cs] };
  };

  // ---- allotments ---------------------------------------------------------------------------------------------------
  for (const rec of data.allotments || []) {
    const p = preparePatch(rec);
    stats.patches++; stats.haGround += p.area / 1e4;
    addGround(lawnGeos, patchGeometry(p, null), (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2);
    const f = frame(p);
    const plotOk = new Map();
    const probe = (iu, iv) => {
      const key = `${iu},${iv}`;
      if (plotOk.has(key)) return plotOk.get(key);
      const cu = f.u0 + (iu + 0.5) * PLOT_W, cv = f.v0 + iv * PLOT_PITCH + PLOT_D / 2;
      const [cx, cz] = f.at(cu, cv);
      // the centre, four corners and four edge midpoints must all be inside the outline
      const hu = PLOT_W / 2 - RING_INSET, hv = PLOT_D / 2 - RING_INSET;
      let ok = inPatch(p, cx, cz);
      for (let k = 0; ok && k < 8; k++) {
        const du = k < 4 ? (k & 1 ? hu : -hu) : (k === 4 ? -hu : (k === 5 ? hu : 0));
        const dv = k < 4 ? (k & 2 ? hv : -hv) : (k === 6 ? -hv : (k === 7 ? hv : 0));
        const [px, pz] = f.at(cu + du, cv + dv);
        ok = inPatch(p, px, pz);
      }
      if (ok) ok = !obbBlocked(cx, cz, PLOT_W / 2, PLOT_D / 2, f.rotY, 0.8) && railRectClear(cx, cz, PLOT_W / 2, PLOT_D / 2, f.rotY, 1.5);
      plotOk.set(key, ok ? { cx, cz, cu, cv } : null);
      return plotOk.get(key);
    };
    const nu = Math.ceil((f.u1 - f.u0) / PLOT_W), nv = Math.ceil((f.v1 - f.v0) / PLOT_PITCH);
    for (let iv = 0; iv < nv; iv++) {
      for (let iu = 0; iu < nu; iu++) {
        const plot = probe(iu, iv);
        if (!plot) continue;
        stats.plots++;
        const { cx, cz, cu, cv } = plot;
        const hedgeColor = HEDGE_COLORS[Math.floor(prand(cx, cz, 5) * HEDGE_COLORS.length)];
        const addHedge = (u, v, len, alongU) => {
          const [hx, hz] = f.at(u, v);
          boxes.push({ x: hx, y: GROUND_Y, z: hz, w: alongU ? len : 0.5, h: 0.85, d: alongU ? 0.5 : len, rotY: f.rotY, color: hedgeColor });
          stats.hedges++;
        };
        addHedge(cu, cv + PLOT_D / 2, PLOT_W, true); // back
        addHedge(cu - PLOT_W / 2, cv, PLOT_D, false); // left
        if (!probe(iu + 1, iv)) addHedge(cu + PLOT_W / 2, cv, PLOT_D, false); // right end of a run
        // the 3 m path along the plot's front, as long as both its outer corners are inside the patch
        const [q0x, q0z] = f.at(cu - PLOT_W / 2 + 0.3, cv + PLOT_D / 2 + PATH_W - 0.3);
        const [q1x, q1z] = f.at(cu + PLOT_W / 2 - 0.3, cv + PLOT_D / 2 + PATH_W - 0.3);
        if (inPatch(p, q0x, q0z) && inPatch(p, q1x, q1z)) {
          const [px, pz] = f.at(cu, cv + PLOT_D / 2 + PATH_W / 2);
          addGround(flatGeos, quadGeometry(px, pz, PLOT_W / 2, PATH_W / 2, f.rotY, GROUND_COLORS.gravel), px, pz);
        }
        // shed in a back corner, a coat of tar-paper roof above it
        const left = prand(cx, cz, 1) < 0.5;
        const su = (left ? -1 : 1) * (PLOT_W / 2 - 1.6 - RING_INSET), sv = PLOT_D / 2 - 1.8 - RING_INSET;
        const [sx, sz] = f.at(cu + su, cv + sv);
        const shedColor = SHED_COLORS[Math.floor(prand(cx, cz, 2) * SHED_COLORS.length)];
        boxes.push({ x: sx, y: GROUND_Y, z: sz, w: SHED_W, h: SHED_H, d: SHED_D, rotY: f.rotY, color: shedColor });
        boxes.push({ x: sx, y: GROUND_Y + SHED_H, z: sz, w: SHED_W + 0.3, h: 0.12, d: SHED_D + 0.3, rotY: f.rotY, color: 0x3d3f42 });
        addCollider(sx, sz, SHED_W / 2, SHED_D / 2, f.rotY, GROUND_Y + SHED_H + 0.12);
        stats.sheds++;
        // a fruit tree on every other plot, kept 3.5 m from the shed
        if (prand(cx, cz, 3) < 0.5) {
          const tu = cu + (prand(cx, cz, 6) - 0.5) * (PLOT_W - 6), tv = cv + (prand(cz, cx, 7) - 0.5) * (PLOT_D - 8);
          const [tx, tz] = f.at(tu, tv);
          if (Math.hypot(tx - sx, tz - sz) > 3.5) {
            // one species: each extra species triples the meshes of every 200 m tree cell (+22 tree groups at the
            // allotment view), and none of the four is a fruit tree anyway. `denseNear` draws the whole-crown shell
            // (trees.js) at every distance: at scale 0.4-0.6 the twig levels' cards shrink with the tree and read bare
            plantTree(p, tx, tz, 0.42 + prand(tx, tz, 3) * 0.14, 1, 0.5, 2, true);
          }
        }
      }
    }
  }

  // ---- garages ------------------------------------------------------------------------------------------------------
  for (const rec of data.garages || []) {
    const p = preparePatch(rec);
    stats.patches++; stats.haGround += p.area / 1e4;
    addGround(flatGeos, patchGeometry(p, GROUND_COLORS.asphalt, GARAGE_Y), (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2);
    const f = frame(p);
    const rowPitch = GARAGE_D + AISLE;
    const nv = Math.ceil((f.v1 - f.v0) / rowPitch);
    for (let iv = 0; iv < nv; iv++) {
      const cv = f.v0 + iv * rowPitch + GARAGE_D / 2 + RING_INSET;
      let run = null;
      const flush = () => {
        if (!run) return;
        const [mx, mz] = f.at((run.u0 + run.u1) / 2, cv);
        addCollider(mx, mz, (run.u1 - run.u0) / 2, GARAGE_D / 2, f.rotY, GARAGE_Y + 2.6);
        run = null;
      };
      for (let u = f.u0 + RING_INSET; u + GARAGE_W <= f.u1; u += GARAGE_W) {
        const cu = u + GARAGE_W / 2;
        const [gx, gz] = f.at(cu, cv);
        const [fx, fz] = f.at(cu, cv + GARAGE_D / 2 + 1.2); // the apron in front must be asphalt too
        const ok = inPatch(p, gx, gz) && inPatch(p, fx, fz) &&
          inPatch(p, ...f.at(cu - GARAGE_W / 2 + 0.2, cv - GARAGE_D / 2 + 0.2)) && inPatch(p, ...f.at(cu + GARAGE_W / 2 - 0.2, cv - GARAGE_D / 2 + 0.2)) &&
          inPatch(p, ...f.at(cu - GARAGE_W / 2 + 0.2, cv + GARAGE_D / 2 - 0.2)) && inPatch(p, ...f.at(cu + GARAGE_W / 2 - 0.2, cv + GARAGE_D / 2 - 0.2)) &&
          !obbBlocked(gx, gz, GARAGE_W / 2, GARAGE_D / 2, f.rotY, 0.8) && railRectClear(gx, gz, GARAGE_W / 2, GARAGE_D / 2, f.rotY, 1.5);
        if (!ok) { flush(); continue; }
        const h = 2.4 + prand(gx, gz, 1) * 0.4;
        boxes.push({ x: gx, y: GARAGE_Y, z: gz, w: GARAGE_W - 0.04, h, d: GARAGE_D, rotY: f.rotY,
          color: GARAGE_COLORS[Math.floor(prand(gx, gz, 2) * GARAGE_COLORS.length)] });
        const [dx, dz] = f.at(cu, cv + GARAGE_D / 2 + 0.03);
        boxes.push({ x: dx, y: GARAGE_Y, z: dz, w: 2.4, h: 2.05, d: 0.06, rotY: f.rotY,
          color: DOOR_COLORS[Math.floor(prand(gx, gz, 3) * DOOR_COLORS.length)] });
        stats.garages++;
        if (!run) run = { u0: u, u1: u + GARAGE_W };
        else run.u1 = u + GARAGE_W;
      }
      flush();
    }
  }

  // ---- construction -------------------------------------------------------------------------------------------------
  for (const rec of data.construction || []) {
    const p = preparePatch(rec);
    stats.patches++; stats.haGround += p.area / 1e4;
    addGround(flatGeos, patchGeometry(p, GROUND_COLORS.soil, CONSTRUCTION_Y), (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2);
    // Hoarding round the outline, 0.6 m inside it, in 5 m panels (a panel over a footprint, a track or a hole is left out)
    const sign = p.ccw ? 1 : -1;
    const r = p.ring;
    for (let i = 0; i < r.length; i += 2) {
      const j = (i + 2) % r.length;
      const ax = r[i], az = r[i + 1], bx = r[j], bz = r[j + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 1) continue;
      const tx = (bx - ax) / len, tz = (bz - az) / len;
      const nx = -tz * sign, nz = tx * sign; // inward normal
      const n = Math.max(1, Math.round(len / FENCE_PANEL)), plen = len / n;
      const rotY = -Math.atan2(tz, tx);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) * plen;
        const mx = ax + tx * t + nx * 0.6, mz = az + tz * t + nz * 0.6;
        if (!inPatch(p, mx, mz) || obbBlocked(mx, mz, plen / 2, 0.1, rotY, 0.4) || !railRectClear(mx, mz, plen / 2, 0.1, rotY, 1.5)) continue;
        boxes.push({ x: mx, y: CONSTRUCTION_Y, z: mz, w: plen, h: FENCE_H, d: 0.08, rotY, color: FENCE_COLOR });
        addCollider(mx, mz, plen / 2, 0.08, rotY, CONSTRUCTION_Y + FENCE_H);
        stats.fencePanels++;
      }
    }
    // Site containers, one per 2,500 m² well inside the site
    const f = frame(p);
    const want = Math.min(6, Math.floor(p.area / 2500));
    for (let k = 0, tries = 0; k < want && tries < want * 12; tries++) {
      const u = f.u0 + (0.1 + prand(p.x0, p.z0, 40 + tries) * 0.8) * (f.u1 - f.u0);
      const v = f.v0 + (0.1 + prand(p.z0, p.x0, 70 + tries) * 0.8) * (f.v1 - f.v0);
      const [cx, cz] = f.at(u, v);
      if (!inPatchInset(p, cx, cz, 8) || obbBlocked(cx, cz, 3.05, 1.2, f.rotY, 1.5) || !railRectClear(cx, cz, 3.05, 1.2, f.rotY, 1.5)) continue;
      boxes.push({ x: cx, y: CONSTRUCTION_Y, z: cz, w: 6.1, h: 2.6, d: 2.4, rotY: f.rotY,
        color: CONTAINER_COLORS[Math.floor(prand(cx, cz, 8) * CONTAINER_COLORS.length)] });
      addCollider(cx, cz, 3.05, 1.2, f.rotY, CONSTRUCTION_Y + 2.6);
      stats.containers++;
      k++;
    }
  }

  const rectClear = (p, f, cu, cv, hx, hz, keep = 0.8, railKeep = 1.5) => {
    const [cx, cz] = f.at(cu, cv);
    if (!inPatch(p, cx, cz)) return null;
    for (const [du, dv] of [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]]) {
      const [qx, qz] = f.at(cu + du, cv + dv);
      if (!inPatch(p, qx, qz)) return null;
    }
    if (obbBlocked(cx, cz, hx, hz, f.rotY, keep) || !railRectClear(cx, cz, hx, hz, f.rotY, railKeep)) return null;
    return [cx, cz];
  };
  const clearOfPlaced = (placed, x, z, minD) => !placed.some((q) => Math.hypot(q[0] - x, q[1] - z) < minD);
  const placeLowFence = (p, panelLen, height, thick, colorHex, keepProb, seed) => {
    const sign = p.ccw ? 1 : -1;
    const r = p.ring;
    for (let i = 0; i < r.length; i += 2) {
      const j = (i + 2) % r.length;
      const ax = r[i], az = r[i + 1], bx = r[j], bz = r[j + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 3) continue;
      const tx = (bx - ax) / len, tz = (bz - az) / len;
      const nx = -tz * sign, nz = tx * sign;
      const n = Math.max(1, Math.round(len / panelLen)), plen = Math.min(panelLen, len / n);
      const step = len / n;
      const rotY = -Math.atan2(tz, tx);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) * step;
        const mx = ax + tx * t + nx * 0.6, mz = az + tz * t + nz * 0.6;
        if (prand(mx, mz, seed) >= keepProb) continue;
        const hx = plen / 2 - 0.1;
        if (!inPatch(p, mx, mz) || !inPatch(p, mx - tx * hx, mz - tz * hx) || !inPatch(p, mx + tx * hx, mz + tz * hx)) continue;
        if (obbBlocked(mx, mz, plen / 2, thick, rotY, 0.5) || !railRectClear(mx, mz, plen / 2, thick, rotY, 1.5)) continue;
        boxes.push({ x: mx, y: RURAL_GROUND_Y, z: mz, w: plen, h: height, d: thick, rotY, color: colorHex });
        addCollider(mx, mz, plen / 2, thick, rotY, RURAL_GROUND_Y + height);
        stats.fencePanels++;
      }
    }
  };
  const plantSparseTrees = (p, sp, keepProb, inset, minScale, scaleSpan, localPlaced) => {
    for (let gx = p.x0 + sp / 2; gx < p.x1; gx += sp) {
      for (let gz = p.z0 + sp / 2; gz < p.z1; gz += sp) {
        const tx = gx + (prand(gx, gz) - 0.5) * sp * 0.7, tz = gz + (prand(gz, gx, 1) - 0.5) * sp * 0.7;
        if (prand(tx, tz, 9) >= keepProb) continue;
        if (localPlaced && !clearOfPlaced(localPlaced, tx, tz, 3.8)) continue;
        const r = prand(tx, tz, 2);
        plantTree(p, tx, tz, minScale + prand(tx, tz, 3) * scaleSpan, r < 0.55 ? 0 : (r < 0.75 ? 1 : 2), inset, 1);
      }
    }
  };

  // ---- meadow, village_green, orchard and farmland ------------------------------------------------------------------
  for (const rec of data.meadow || []) {
    const p = preparePatch(rec);
    stats.patches++; stats.haGround += p.area / 1e4;
    addGround(lawnGeos, patchGeometry(p, null), (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2);
    plantSparseTrees(p, 36, 0.3, 6, 0.9, 0.4, null);
  }
  for (const rec of data.village_green || []) {
    const p = preparePatch(rec);
    stats.patches++; stats.haGround += p.area / 1e4;
    addGround(lawnGeos, patchGeometry(p, null), (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2);
    plantSparseTrees(p, 20, 0.45, 4, 0.85, 0.35, null);
  }
  for (const rec of data.orchard || []) {
    const p = preparePatch(rec);
    stats.patches++; stats.haGround += p.area / 1e4;
    addGround(lawnGeos, patchGeometry(p, null), (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2);
    const f = frame(p);
    const SP = 7.5;
    for (let u = f.u0 + SP / 2; u < f.u1; u += SP) {
      for (let v = f.v0 + SP / 2; v < f.v1; v += SP) {
        const [tx, tz] = f.at(u + (prand(u, v, 1) - 0.5) * 0.8, v + (prand(v, u, 2) - 0.5) * 0.8);
        plantTree(p, tx, tz, 0.44 + prand(tx, tz, 3) * 0.12, 1, 2.5, 2, true);
      }
    }
  }
  for (const rec of data.farmland || []) {
    const p = preparePatch(rec);
    stats.patches++; stats.haGround += p.area / 1e4;
    const hex = GROUND_COLORS.field[Math.floor(prand(p.x0, p.z0, 4) * GROUND_COLORS.field.length)];
    addGround(flatGeos, patchGeometry(p, hex, FARMLAND_Y), (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2);
  }

  // ---- brownfield ---------------------------------------------------------------------------------------------------
  // Weathered demolition earth, cracked concrete foundation pads, rubble blocks, partial low fencing, scrub and pioneer trees.
  for (const rec of data.brownfield || []) {
    const p = preparePatch(rec);
    stats.patches++; stats.haGround += p.area / 1e4;
    addGround(flatGeos, patchGeometry(p, GROUND_COLORS.brownfield, RURAL_GROUND_Y), (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2);
    placeLowFence(p, 4.5, 0.95, 0.09, 0x7d7a72, 0.08, 13);
    const f = frame(p);
    const placed = [];
    const CELL_B = 16;
    for (let u = f.u0 + CELL_B / 2; u < f.u1; u += CELL_B) {
      for (let v = f.v0 + CELL_B / 2; v < f.v1; v += CELL_B) {
        const cu = u + (prand(u, v, 1) - 0.5) * 3, cv = v + (prand(v, u, 2) - 0.5) * 3;
        const padW = 4.5 + prand(cu, cv, 3) * 4.5, padD = 3.8 + prand(cu, cv, 4) * 3.5;
        const c = rectClear(p, f, cu, cv, padW / 2, padD / 2, 0.6, 1.2);
        if (!c) continue;
        const [cx, cz] = c;
        const roll = prand(cx, cz, 5);
        if (roll < 0.28) {
          const hex = GROUND_COLORS.brownfieldPad[Math.floor(prand(cx, cz, 6) * 2)];
          addGround(flatGeos, quadGeometry(cx, cz, padW / 2, padD / 2, f.rotY, hex, 0.004, RURAL_GROUND_Y), cx, cz);
          if (prand(cx, cz, 7) < 0.55) {
            const rw = 2.4 + prand(cx, cz, 8) * 2.0, rd = 1.4 + prand(cx, cz, 9) * 1.4, rh = 0.45 + prand(cx, cz, 10) * 0.65;
            if (!obbBlocked(cx, cz, rw / 2, rd / 2, f.rotY, 0.8) && railRectClear(cx, cz, rw / 2, rd / 2, f.rotY, 1.5)) {
              boxes.push({ x: cx, y: RURAL_GROUND_Y + 0.004, z: cz, w: rw, h: rh, d: rd, rotY: f.rotY,
                color: SLAB_COLORS[Math.floor(prand(cx, cz, 11) * SLAB_COLORS.length)] });
              addCollider(cx, cz, rw / 2, rd / 2, f.rotY, RURAL_GROUND_Y + rh);
              placed.push([cx, cz]);
              stats.slabs++;
            }
          }
        } else if (roll < 0.52) {
          const hex = GROUND_COLORS.brownfieldRubble[Math.floor(prand(cx, cz, 6) * 2)];
          addGround(flatGeos, quadGeometry(cx, cz, padW / 2, padD / 2, f.rotY, hex, 0.004, RURAL_GROUND_Y), cx, cz);
          if (prand(cx, cz, 12) < 0.42) {
            const bw = 1.6 + prand(cx, cz, 13) * 1.1, bd = 1.4 + prand(cx, cz, 14) * 0.9, bh = 0.65 + prand(cx, cz, 15) * 0.45;
            if (!obbBlocked(cx, cz, bw / 2, bd / 2, f.rotY, 0.8) && railRectClear(cx, cz, bw / 2, bd / 2, f.rotY, 1.5)) {
              boxes.push({ x: cx, y: RURAL_GROUND_Y + 0.004, z: cz, w: bw, h: bh, d: bd, rotY: f.rotY,
                color: SCRUB_COLORS[Math.floor(prand(cx, cz, 16) * SCRUB_COLORS.length)] });
              placed.push([cx, cz]);
              stats.scrub++;
            }
          }
        }
      }
    }
    plantSparseTrees(p, 28, 0.28, 4, 0.65, 0.4, placed);
  }

  // ---- quarry -------------------------------------------------------------------------------------------------------
  // Excavated pale gravel/sand/stone pit benches with spoil mounds, stone boulders, rim barrier posts and outer trees.
  for (const rec of data.quarry || []) {
    const p = preparePatch(rec);
    stats.patches++; stats.haGround += p.area / 1e4;
    addGround(flatGeos, patchGeometry(p, GROUND_COLORS.quarryRim, RURAL_GROUND_Y), (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2);
    placeLowFence(p, 5.0, 0.85, 0.08, 0x998042, 0.16, 17);
    const f = frame(p);
    const CELL_Q = 4;
    const placed = [];
    for (let u = f.u0 + CELL_Q / 2; u < f.u1; u += CELL_Q) {
      for (let v = f.v0 + CELL_Q / 2; v < f.v1; v += CELL_Q) {
        const [cx, cz] = f.at(u, v);
        if (obbBlocked(cx, cz, CELL_Q / 2, CELL_Q / 2, f.rotY, 0.2) || !railRectClear(cx, cz, CELL_Q / 2, CELL_Q / 2, f.rotY, 0.8)) continue;
        const jit = (prand(cx, cz, 19) - 0.5) * 3.0;
        if (inPatchInset(p, cx, cz, 18 + jit)) {
          addGround(flatGeos, quadGeometry(cx, cz, CELL_Q / 2, CELL_Q / 2, f.rotY, GROUND_COLORS.quarryPit, 0.004, RURAL_GROUND_Y), cx, cz);
        } else if (inPatchInset(p, cx, cz, 8.5 + jit)) {
          addGround(flatGeos, quadGeometry(cx, cz, CELL_Q / 2, CELL_Q / 2, f.rotY, GROUND_COLORS.quarryBench, 0.004, RURAL_GROUND_Y), cx, cz);
        } else continue;
        // Scattered spoil mounds and stone boulders inside the excavated floor/bench
        const r = prand(cx, cz, 21);
        if (r < 0.015 && inPatchInset(p, cx, cz, 12) && clearOfPlaced(placed, cx, cz, 6) && !obbBlocked(cx, cz, 2.6, 2.0, f.rotY, 0.8) && railRectClear(cx, cz, 2.6, 2.0, f.rotY, 1.5)) {
          const bw = 3.8 + prand(cx, cz, 22) * 1.4, bd = 2.8 + prand(cx, cz, 23) * 1.0, bh = 0.75 + prand(cx, cz, 24) * 0.4;
          const col = SPOIL_COLORS[Math.floor(prand(cx, cz, 25) * SPOIL_COLORS.length)];
          boxes.push({ x: cx, y: RURAL_GROUND_Y + 0.004, z: cz, w: bw, h: bh, d: bd, rotY: f.rotY, color: col });
          boxes.push({ x: cx, y: RURAL_GROUND_Y + 0.004 + bh, z: cz, w: bw * 0.58, h: bh * 0.75, d: bd * 0.58, rotY: f.rotY, color: col });
          addCollider(cx, cz, bw / 2, bd / 2, f.rotY, RURAL_GROUND_Y + bh * 1.75);
          placed.push([cx, cz]);
          stats.spoil += 2;
        } else if (r >= 0.015 && r < 0.036 && inPatchInset(p, cx, cz, 10) && clearOfPlaced(placed, cx, cz, 4) && !obbBlocked(cx, cz, 1.2, 1.0, f.rotY, 0.8) && railRectClear(cx, cz, 1.2, 1.0, f.rotY, 1.5)) {
          const bw = 1.4 + prand(cx, cz, 26) * 1.0, bd = 1.2 + prand(cx, cz, 27) * 0.8, bh = 0.7 + prand(cx, cz, 28) * 0.7;
          boxes.push({ x: cx, y: RURAL_GROUND_Y + 0.004, z: cz, w: bw, h: bh, d: bd, rotY: f.rotY + prand(cx, cz, 29) * 0.6,
            color: BOULDER_COLORS[Math.floor(prand(cx, cz, 30) * BOULDER_COLORS.length)] });
          addCollider(cx, cz, bw / 2, bd / 2, f.rotY, RURAL_GROUND_Y + bh);
          placed.push([cx, cz]);
          stats.spoil++;
        }
      }
    }
    // Outer rim trees only (keep the excavated pit floor bare)
    const SP_Q = 22;
    for (let gx = p.x0 + SP_Q / 2; gx < p.x1; gx += SP_Q) {
      for (let gz = p.z0 + SP_Q / 2; gz < p.z1; gz += SP_Q) {
        const tx = gx + (prand(gx, gz) - 0.5) * 10, tz = gz + (prand(gz, gx, 1) - 0.5) * 10;
        if (inPatchInset(p, tx, tz, 9) || prand(tx, tz, 9) < 0.65 || !clearOfPlaced(placed, tx, tz, 4)) continue;
        const r = prand(tx, tz, 2);
        plantTree(p, tx, tz, 0.75 + prand(tx, tz, 3) * 0.35, r < 0.5 ? 0 : (r < 0.8 ? 1 : 2), 2.5, 1);
      }
    }
  }

  // ---- plant_nursery ------------------------------------------------------------------------------------------------
  // Ordered rows of dark mulch beds with low nursery greenery strips and polytunnel greenhouses.
  for (const rec of data.plant_nursery || []) {
    const p = preparePatch(rec);
    stats.patches++; stats.haGround += p.area / 1e4;
    addGround(flatGeos, patchGeometry(p, GROUND_COLORS.nurserySoil, RURAL_GROUND_Y), (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2);
    const f = frame(p);
    const SEG_U = 4.2, PITCH_V = 4.4, BED_W = 3.6, BED_D = 2.4;
    const nu = Math.ceil((f.u1 - f.u0) / SEG_U), nv = Math.ceil((f.v1 - f.v0) / PITCH_V);
    const placed = [];
    for (let iv = 0; iv < nv; iv++) {
      const cv = f.v0 + (iv + 0.5) * PITCH_V;
      const isTunnelRow = iv === 1 && p.area > 1500;
      for (let iu = 0; iu < nu; iu++) {
        const cu = f.u0 + (iu + 0.5) * SEG_U;
        const c = rectClear(p, f, cu, cv, BED_W / 2, BED_D / 2, 0.8, 1.5);
        if (!c) continue;
        const [cx, cz] = c;
        if (isTunnelRow) {
          boxes.push({ x: cx, y: RURAL_GROUND_Y, z: cz, w: BED_W, h: 1.4, d: BED_D, rotY: f.rotY, color: 0xd8ded6 });
          boxes.push({ x: cx, y: RURAL_GROUND_Y + 1.4, z: cz, w: BED_W - 0.1, h: 0.45, d: BED_D * 0.68, rotY: f.rotY, color: 0xe7ece5 });
          addCollider(cx, cz, BED_W / 2, BED_D / 2, f.rotY, RURAL_GROUND_Y + 1.85);
          placed.push([cx, cz]);
          stats.polytunnels++;
        } else {
          addGround(flatGeos, quadGeometry(cx, cz, BED_W / 2, BED_D / 2, f.rotY, GROUND_COLORS.nurseryBed, 0.004, RURAL_GROUND_Y), cx, cz);
          const sh = 0.5 + prand(cx, cz, 31) * 0.35;
          const col = NURSERY_GREENS[Math.floor(prand(cx, cz, 32) * NURSERY_GREENS.length)];
          boxes.push({ x: cx, y: RURAL_GROUND_Y + 0.004, z: cz, w: BED_W - 0.25, h: sh, d: 1.25, rotY: f.rotY, color: col });
          placed.push([cx, cz]);
          stats.nurseryRows++;
        }
      }
    }
    plantSparseTrees(p, 16, 0.35, 2.5, 0.55, 0.25, placed);
  }

  // ---- farmyard -----------------------------------------------------------------------------------------------------
  // Compacted yard dirt, rustic timber barn/shed, hay stack, partial wooden fence and shade trees.
  for (const rec of data.farmyard || []) {
    const p = preparePatch(rec);
    stats.patches++; stats.haGround += p.area / 1e4;
    addGround(flatGeos, patchGeometry(p, GROUND_COLORS.farmyard, RURAL_GROUND_Y), (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2);
    placeLowFence(p, 4.5, 1.1, 0.10, 0x6e5339, 0.3, 41);
    const f = frame(p);
    const placed = [];
    const cu = (f.u0 + f.u1) / 2, cv = (f.v0 + f.v1) / 2;
    const barn = rectClear(p, f, cu, cv, 2.2, 1.5, 1.0, 1.5);
    if (barn) {
      const [bx, bz] = barn;
      boxes.push({ x: bx, y: RURAL_GROUND_Y, z: bz, w: 4.4, h: 2.5, d: 3.0, rotY: f.rotY, color: 0x8b5a3c });
      boxes.push({ x: bx, y: RURAL_GROUND_Y + 2.5, z: bz, w: 4.7, h: 0.35, d: 3.3, rotY: f.rotY, color: 0x4d362a });
      addCollider(bx, bz, 2.2, 1.5, f.rotY, RURAL_GROUND_Y + 2.85);
      placed.push([bx, bz]);
      stats.farmProps += 2;
      const hay = rectClear(p, f, cu + 4.8, cv, 1.2, 0.9, 1.0, 1.5);
      if (hay) {
        const [hx, hz] = hay;
        boxes.push({ x: hx, y: RURAL_GROUND_Y, z: hz, w: 2.4, h: 1.25, d: 1.8, rotY: f.rotY, color: 0xb89a56 });
        addCollider(hx, hz, 1.2, 0.9, f.rotY, RURAL_GROUND_Y + 1.25);
        placed.push([hx, hz]);
        stats.farmProps++;
      }
    }
    plantSparseTrees(p, 16, 0.4, 2.5, 0.85, 0.3, placed);
  }

  // ---- meshes -------------------------------------------------------------------------------------------------------
  const lawnMat = createParkLawnMaterial(false); // the meadow reads as park lawn: one program and draw less per cell
  const flatMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, metalness: 0, vertexColors: true });
  const emitGround = (map, mat, name) => {
    for (const [key, geos] of map) {
      const mesh = new THREE.Mesh(mergeGeometries(geos, false), mat);
      mesh.name = `${name}${key}`;
      mesh.receiveShadow = true;
      group.add(mesh);
      for (const g of geos) g.dispose();
    }
  };
  emitGround(lawnGeos, lawnMat, 'LandUseLawn');
  emitGround(flatGeos, flatMat, 'LandUseGround');

  const unitBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const boxMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.86, metalness: 0 });
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const emitBoxes = (list, name, cast) => {
    if (!list.length) return null;
    const inst = new THREE.InstancedMesh(unitBox, boxMat, list.length);
    inst.name = name;
    list.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, b.rotY, 0);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, color.setHex(b.color));
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.instanceColor.needsUpdate = true;
    inst.castShadow = cast;
    inst.receiveShadow = true;
    inst.computeBoundingSphere();
    group.add(inst);
    return inst;
  };
  stats.boxes = boxes.length;
  emitBoxes(boxes, 'LandUseProps', castShadows);
  stats.haGround = Math.round(stats.haGround * 10) / 10;
  return { group, stats };
}

// ---- open ground --------------------------------------------------------------------------------------------------
const OPEN_GROUND_TINT = 0xd2d8b4; // multiplies the lawn: a drier, unmown green than the yard lawns beside it

// Ground meshes for traced bare-land patches (open-land.js `tracePatches`: [ang, ring, hole...]): the same patchGeometry and
// park lawn material as the meadow, merged per 512 m cell and kept out of `LandUseProps` (298,392 of its 300,000
// triangle proxy cap). Returns { group, cells: Map('cx,cz' -> mesh), stats: { patches, cells, tris, ha } }; the cell key
// is the culling handle, floor(centre / 512) as the meadow's lawn cells.
function buildOpenGround(patches) {
  const group = new THREE.Group();
  group.name = 'OpenGround';
  const stats = { patches: 0, cells: 0, tris: 0, ha: 0 };
  const cells = new Map();
  const byCell = new Map();
  for (const rec of patches || []) {
    const p = preparePatch(rec);
    if (p.ring.length < 6) continue;
    const geo = patchGeometry(p, OPEN_GROUND_TINT, GROUND_Y);
    const key = `${Math.floor((p.x0 + p.x1) / 2 / CELL)},${Math.floor((p.z0 + p.z1) / 2 / CELL)}`;
    const list = byCell.get(key);
    if (list) list.push(geo);
    else byCell.set(key, [geo]);
    let a = p.area;
    for (const h of p.holes) a -= preparePatch([0, h]).area;
    stats.ha += a / 1e4;
    stats.patches++;
  }
  if (!byCell.size) return { group, cells, stats };
  const mat = createParkLawnMaterial(false);
  mat.vertexColors = true; // the tint; no second material or program family beyond this lawn instance
  for (const [key, geos] of byCell) {
    const geo = mergeGeometries(geos, false);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `OpenGround${key}`;
    mesh.receiveShadow = true;
    group.add(mesh);
    cells.set(key, mesh);
    stats.tris += geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
    for (const g of geos) g.dispose();
  }
  stats.cells = cells.size;
  stats.ha = Math.round(stats.ha * 10) / 10;
  return { group, cells, stats };
}

// ---- open-ground trees --------------------------------------------------------------------------------------------------
const OPEN_TREE_PITCH = 36, OPEN_TREE_KEEP = 0.25, OPEN_TREE_INSET = 4; // the meadow's 36 m grid at 25 % (30 %): ~0.8 per ha after clearances

// Sparse trees for traced open-ground patches: the meadow's jittered grid, seeded hash, species mix, tier 1, trunk collider
// and clearances (blocked index, walls, rails, 2.5 m from OSM and earlier trees, water), at about 0.5-1 trees per ha. The
// sites and trunk colliders are appended to `treeSites` and `propColliders` as buildLandUse does, and the new sites are returned.
function placeOpenTrees(patches, opts = {}) {
  const {
    footprints = null, colliders = [], treeSites = [], propColliders = [],
    clearOfRails = () => true, isClearOfWalls = () => true
  } = opts;
  const sites = [];
  const obbBlocked = createBlockedIndex(footprints, colliders, propColliders, treeSites);
  const trees = createTreeIndex(treeSites);
  for (const rec of patches || []) {
    const p = preparePatch(rec);
    if (p.ring.length < 6) continue;
    const sp = OPEN_TREE_PITCH;
    for (let gx = p.x0 + sp / 2; gx < p.x1; gx += sp) {
      for (let gz = p.z0 + sp / 2; gz < p.z1; gz += sp) {
        const x = gx + (prand(gx, gz) - 0.5) * sp * 0.7, z = gz + (prand(gz, gx, 1) - 0.5) * sp * 0.7;
        if (prand(x, z, 9) >= OPEN_TREE_KEEP) continue;
        const r = prand(x, z, 2), species = r < 0.55 ? 0 : (r < 0.75 ? 1 : 2);
        const scale = 0.9 + prand(x, z, 3) * 0.4;
        if (!inPatchInset(p, x, z, OPEN_TREE_INSET) || trees.near(x, z) || distToWater(x, z) < 4) continue;
        if (obbBlocked(x, z, 0.5, 0.5, 0, 1.0) || !isClearOfWalls(x, z, scale, species, 1.0, GROUND_Y, 1)) continue;
        if (!clearOfRails(x, z, 0.4 * scale, { scale, species })) continue;
        const site = { x, y: GROUND_Y, z, scale, species, tier: 1 };
        treeSites.push(site);
        trees.add(x, z);
        const cs = { minX: x - 0.28 * scale, maxX: x + 0.28 * scale, minZ: z - 0.28 * scale, maxZ: z + 0.28 * scale, maxY: GROUND_Y + 3 };
        cs.isTrunk = true;
        propColliders.push(cs);
        site.collider = cs;
        sites.push(site);
      }
    }
  }
  return sites;
}

export { buildLandUse, buildOpenGround, placeOpenTrees };
