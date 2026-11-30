// js/landuse.js
// Furnishes blank block land from OSM landuse (GEO.landuse, tools/poz-landuse.mjs): allotment gardens with hedged plots,
// sheds and fruit trees, garage courts on asphalt, construction sites behind a hoarding with site containers, and meadow
// or field ground (sparse trees on meadows only). Everything is build-time: flat ground meshes merged per 512 m cell,
// one instanced unit-box mesh (sheds, garages, hoarding, hedges) and tree sites appended to city-grid's park tree list,
// so no per-frame work is added and the street frontage, generated footprints and lot layouts stay untouched.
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
const GROUND_COLORS = { soil: 0x7d6c55, asphalt: 0x3b3d40, gravel: 0xb3a98f, field: [0x8a8548, 0x6b6a3a, 0x9b8a58] };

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

function patchGeometry(p, hex) {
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
  geo.translate(0, GROUND_Y, 0);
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

// A flat ground quad (an oriented rectangle) for the allotment paths
function quadGeometry(cx, cz, hx, hz, rotY, hex) {
  const geo = new THREE.PlaneGeometry(hx * 2, hz * 2);
  geo.rotateX(-Math.PI / 2);
  geo.rotateY(rotY);
  geo.translate(cx, GROUND_Y + 0.004, cz);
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
  const stats = { patches: 0, haGround: 0, plots: 0, sheds: 0, garages: 0, containers: 0, fencePanels: 0, hedges: 0,
    trees: 0, colliders: 0 };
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
    addGround(flatGeos, patchGeometry(p, GROUND_COLORS.asphalt), (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2);
    const f = frame(p);
    const rowPitch = GARAGE_D + AISLE;
    const nv = Math.ceil((f.v1 - f.v0) / rowPitch);
    for (let iv = 0; iv < nv; iv++) {
      const cv = f.v0 + iv * rowPitch + GARAGE_D / 2 + RING_INSET;
      let run = null;
      const flush = () => {
        if (!run) return;
        const [mx, mz] = f.at((run.u0 + run.u1) / 2, cv);
        addCollider(mx, mz, (run.u1 - run.u0) / 2, GARAGE_D / 2, f.rotY, GROUND_Y + 2.6);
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
        boxes.push({ x: gx, y: GROUND_Y, z: gz, w: GARAGE_W - 0.04, h, d: GARAGE_D, rotY: f.rotY,
          color: GARAGE_COLORS[Math.floor(prand(gx, gz, 2) * GARAGE_COLORS.length)] });
        const [dx, dz] = f.at(cu, cv + GARAGE_D / 2 + 0.03);
        boxes.push({ x: dx, y: GROUND_Y, z: dz, w: 2.4, h: 2.05, d: 0.06, rotY: f.rotY,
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
    addGround(flatGeos, patchGeometry(p, GROUND_COLORS.soil), (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2);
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
        boxes.push({ x: mx, y: GROUND_Y, z: mz, w: plen, h: FENCE_H, d: 0.08, rotY, color: FENCE_COLOR });
        addCollider(mx, mz, plen / 2, 0.08, rotY, GROUND_Y + FENCE_H);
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
      boxes.push({ x: cx, y: GROUND_Y, z: cz, w: 6.1, h: 2.6, d: 2.4, rotY: f.rotY,
        color: CONTAINER_COLORS[Math.floor(prand(cx, cz, 8) * CONTAINER_COLORS.length)] });
      addCollider(cx, cz, 3.05, 1.2, f.rotY, GROUND_Y + 2.6);
      stats.containers++;
      k++;
    }
  }

  // ---- meadow and farmland ------------------------------------------------------------------------------------------
  for (const rec of data.meadow || []) {
    const p = preparePatch(rec);
    stats.patches++; stats.haGround += p.area / 1e4;
    addGround(lawnGeos, patchGeometry(p, null), (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2);
    // sparse trees: a 36 m grid, jittered, 30 % kept, 6 m clear of the outline
    const SP = 36;
    for (let gx = p.x0 + SP / 2; gx < p.x1; gx += SP) {
      for (let gz = p.z0 + SP / 2; gz < p.z1; gz += SP) {
        const tx = gx + (prand(gx, gz) - 0.5) * SP * 0.7, tz = gz + (prand(gz, gx, 1) - 0.5) * SP * 0.7;
        if (prand(tx, tz, 9) < 0.7) continue;
        const r = prand(tx, tz, 2);
        plantTree(p, tx, tz, 0.9 + prand(tx, tz, 3) * 0.4, r < 0.55 ? 0 : (r < 0.75 ? 1 : 2), 6, 1);
      }
    }
  }
  for (const rec of data.farmland || []) {
    const p = preparePatch(rec);
    stats.patches++; stats.haGround += p.area / 1e4;
    const hex = GROUND_COLORS.field[Math.floor(prand(p.x0, p.z0, 4) * GROUND_COLORS.field.length)];
    addGround(flatGeos, patchGeometry(p, hex), (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2);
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
  emitBoxes(boxes, 'LandUseProps', castShadows);
  stats.haGround = Math.round(stats.haGround * 10) / 10;
  return { group, stats };
}

export { buildLandUse };
