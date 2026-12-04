// Bare block land that keeps today's sidewalk slab (docs/world.md landuse section; .agent-task/blank-land-proposal.md,
// candidate A). The generator leaves ground inside the curb outlines with neither a footprint, a lawn yard (blk.yards), a
// park, a plaza nor a landmark on it; this raster finds those cells so a later pass can give them open ground. Pure data in,
// a mask out: no meshes, no trees, no scene. 4 m cells sample the cell centre; the 1 m survey reference (1,432 ha, from
// tools/audit-landuse.mjs plus a yard raster) agrees within 3 % (measured in tests/open-land.test.cjs).

const RES = 4; // m per cell
const KERB_BAND = 4.6; // m kept off the block outline: the 4.6 m property setback of tools/audit-landuse.mjs
const LANDMARK_MARGIN = 3; // m grown around a landmark site, as the landuse reserves (landuse.js LANDMARK_MARGIN)

// Fills `value` into every cell whose centre lies inside the ring set (even-odd, so holes cut out). `rings` are flat
// [x, z, x, z, ...] arrays.
function scanRings(mask, g, rings, value) {
  let zmin = Infinity, zmax = -Infinity;
  for (const r of rings) for (let i = 1; i < r.length; i += 2) { if (r[i] < zmin) zmin = r[i]; if (r[i] > zmax) zmax = r[i]; }
  const j0 = Math.max(0, Math.floor((zmin - g.z0) / g.res)), j1 = Math.min(g.h - 1, Math.ceil((zmax - g.z0) / g.res));
  const xs = [];
  for (let j = j0; j <= j1; j++) {
    const z = g.z0 + (j + 0.5) * g.res;
    xs.length = 0;
    for (const r of rings) {
      const n = r.length;
      for (let a = 0, b = n - 2; a < n; b = a, a += 2) {
        const za = r[a + 1], zb = r[b + 1];
        if ((za > z) !== (zb > z)) xs.push(r[a] + ((z - za) * (r[b] - r[a])) / (zb - za));
      }
    }
    if (xs.length < 2) continue;
    xs.sort((u, v) => u - v);
    for (let n = 0; n + 1 < xs.length; n += 2) {
      const i0 = Math.max(0, Math.ceil((xs[n] - g.x0) / g.res - 0.5));
      const i1 = Math.min(g.w - 1, Math.floor((xs[n + 1] - g.x0) / g.res - 0.5));
      mask.fill(value, j * g.w + i0, j * g.w + i1 + 1);
    }
  }
}

const flatOfPts = (pts) => {
  const out = new Array(pts.length * 2);
  for (let i = 0; i < pts.length; i++) { out[i * 2] = pts[i].x; out[i * 2 + 1] = pts[i].z; }
  return out;
};

// Axis-aligned or turned (ry about the centre, three.js rotation.y) rect as a flat ring
function rectRing(r, grow = 0) {
  const x0 = r.x0 - grow, x1 = r.x1 + grow, z0 = r.z0 - grow, z1 = r.z1 + grow;
  if (!r.ry) return [x0, z0, x1, z0, x1, z1, x0, z1];
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, c = Math.cos(r.ry), s = Math.sin(r.ry);
  const out = [];
  for (const [u, v] of [[x0 - cx, z0 - cz], [x1 - cx, z0 - cz], [x1 - cx, z1 - cz], [x0 - cx, z1 - cz]]) {
    out.push(cx + u * c + v * s, cz - u * s + v * c);
  }
  return out;
}

// Marks every cell whose centre is within `band` of the segment ring edges (a, b sampled every res / 2)
function stampBand(mask, g, ring, band) {
  const step = g.res / 2, reach = Math.ceil(band / g.res);
  const band2 = band * band;
  const n = ring.length;
  for (let a = n - 2, b = 0; b < n; a = b, b += 2) {
    const ax = ring[a], az = ring[a + 1], dx = ring[b] - ax, dz = ring[b + 1] - az;
    const len = Math.hypot(dx, dz), count = Math.max(1, Math.ceil(len / step));
    for (let k = 0; k <= count; k++) {
      const px = ax + (dx * k) / count, pz = az + (dz * k) / count;
      const ci = Math.floor((px - g.x0) / g.res), cj = Math.floor((pz - g.z0) / g.res);
      for (let j = Math.max(0, cj - reach); j <= Math.min(g.h - 1, cj + reach); j++) {
        const cz = g.z0 + (j + 0.5) * g.res - pz;
        for (let i = Math.max(0, ci - reach); i <= Math.min(g.w - 1, ci + reach); i++) {
          const cx = g.x0 + (i + 0.5) * g.res - px;
          if (cx * cx + cz * cz <= band2) mask[j * g.w + i] = 1;
        }
      }
    }
  }
}

/**
 * Bare land that shows the sidewalk slab: cells on a curb island (inside a non-median block outline and on land), more than
 * `kerbBand` from the outline, and outside every building footprint, yard lawn, park, plaza and landmark site.
 *
 * opts: {
 *   bounds: { minX, maxX, minZ, maxZ },            CITY_BOUNDS
 *   blocks: [{ poly: [{x, z}], median }],          BLOCKS
 *   landRings: [[{x, z}]], landHoles: [{ ring }],  LAND_RINGS, LAND_HOLES
 *   buildings: [{ footprints, yards }],            cityBlocks.allBlocks (ground footprints: f.pts or an x0..z1 rect)
 *   parks: [{ rings: [flat] }], plazas: [{ ring: flat }],   GEO.parks, GEO.plazas
 *   landuse: { [class]: [[ang, ring, ...holes]] },  GEO.landuse (furnished by landuse.js)
 *   landmarkSites: { [name]: { x, z, w, d, ang, ring } },   LANDMARK_SITES
 *   res, kerbBand, landmarkMargin                  optional overrides
 * }
 * Returns { mask (1 = bare land, row-major w x h), x0, z0, res, w, h, cells, areaHa }.
 */
function rasterBlankLand(opts) {
  const res = opts.res || RES, kerbBand = opts.kerbBand ?? KERB_BAND, margin = opts.landmarkMargin ?? LANDMARK_MARGIN;
  const b = opts.bounds;
  const g = { x0: b.minX, z0: b.minZ, res, w: Math.ceil((b.maxX - b.minX) / res), h: Math.ceil((b.maxZ - b.minZ) / res) };
  const mask = new Uint8Array(g.w * g.h);
  const land = new Uint8Array(g.w * g.h);
  const taken = new Uint8Array(g.w * g.h);

  // Island: block outlines on land, minus the kerb band
  for (const blk of opts.blocks) {
    if (blk.median || !blk.poly || blk.poly.length < 3) continue;
    const ring = flatOfPts(blk.poly);
    scanRings(mask, g, [ring], 1);
    stampBand(taken, g, ring, kerbBand);
  }
  for (const r of opts.landRings) scanRings(land, g, [flatOfPts(r)], 1);
  for (const h of opts.landHoles) scanRings(land, g, [flatOfPts(h.ring)], 0);
  for (let i = 0; i < mask.length; i++) if (!land[i]) mask[i] = 0;

  // Ground footprints, lawn yards, parks, plazas and landmark sites
  for (const blk of opts.buildings) {
    for (const f of blk.footprints) {
      if (f.y0 > 0.01) continue; // upper tiers of a stacked building
      scanRings(taken, g, [f.pts ? flatOfPts(f.pts) : rectRing(f)], 1);
    }
    for (const y of blk.yards) scanRings(taken, g, [rectRing(y)], 1);
  }
  for (const p of opts.parks) for (const r of p.rings || []) scanRings(taken, g, [r], 1);
  for (const p of opts.plazas) scanRings(taken, g, [p.ring], 1);
  // OSM landuse patches (GEO.landuse: [ang, ring, ...holes] per class) already get their own furnished ground
  for (const patches of Object.values(opts.landuse || {})) for (const [, ...rings] of patches) scanRings(taken, g, rings, 1);
  for (const t of Object.values(opts.landmarkSites || {})) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    if (t.ring && t.ring.length >= 6) {
      for (let i = 0; i + 1 < t.ring.length; i += 2) {
        x0 = Math.min(x0, t.ring[i]); x1 = Math.max(x1, t.ring[i]); z0 = Math.min(z0, t.ring[i + 1]); z1 = Math.max(z1, t.ring[i + 1]);
      }
    } else if (t.w > 0 && t.d > 0) {
      const c = Math.cos(t.ang || 0), s = Math.sin(t.ang || 0);
      const ex = (Math.abs(c) * t.w + Math.abs(s) * t.d) / 2, ez = (Math.abs(s) * t.w + Math.abs(c) * t.d) / 2;
      x0 = t.x - ex; x1 = t.x + ex; z0 = t.z - ez; z1 = t.z + ez;
    } else continue;
    scanRings(taken, g, [[x0 - margin, z0 - margin, x1 + margin, z0 - margin, x1 + margin, z1 + margin, x0 - margin, z1 + margin]], 1);
  }

  let cells = 0;
  for (let i = 0; i < mask.length; i++) {
    if (taken[i]) mask[i] = 0;
    else if (mask[i]) cells++;
  }
  return { mask, x0: g.x0, z0: g.z0, res, w: g.w, h: g.h, cells, areaHa: (cells * res * res) / 1e4 };
}


// ---------------------------------------------------------------------------------------------------------------------
// Mask to patch rings: a browser-safe port of Raster.open, traceComponents and rdpRing from tools/geo-util.mjs (the tools
// cannot be imported by the runtime). Output has the GEO.landuse patch shape, [ang, ring, hole...] with flat [x, z, ...]
// rings, the outer in raster winding (positive shoelace area in x, z).
// ---------------------------------------------------------------------------------------------------------------------
const RDP_EPS = 1; // m, the tolerance of tools/poz-landuse.mjs

// Squared Euclidean distance (in cells) from every cell to the nearest cell where isSource(value) (Felzenszwalb)
function edt(d, w, h, isSource) {
  const INF = 1e20, m = Math.max(w, h);
  const f = new Float64Array(m), v = new Int32Array(m), zz = new Float64Array(m + 1);
  const out = new Float32Array(w * h);
  const dt1 = (n, start, stride) => {
    for (let q = 0, i = start; q < n; q++, i += stride) f[q] = out[i];
    let k = 0;
    v[0] = 0;
    zz[0] = -INF;
    zz[1] = INF;
    for (let q = 1; q < n; q++) {
      let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= zz[k]) {
        k--;
        s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q;
      zz[k] = s;
      zz[k + 1] = INF;
    }
    k = 0;
    for (let q = 0, i = start; q < n; q++, i += stride) {
      while (zz[k + 1] < q) k++;
      const delta = q - v[k];
      out[i] = delta * delta + f[v[k]];
    }
  };
  for (let i = 0; i < w * h; i++) out[i] = isSource(d[i]) ? 0 : INF;
  for (let i = 0; i < w; i++) dt1(h, i, w);
  for (let j = 0; j < h; j++) dt1(w, j * w, 1);
  return out;
}

// Morphological opening of the 1-cells with a disc of `rc` cells squared radius (in place)
function openMask(d, w, h, rc) {
  const toZero = edt(d, w, h, (x) => x === 0);
  const eroded = new Uint8Array(d.length);
  for (let i = 0; i < eroded.length; i++) eroded[i] = toZero[i] > rc ? 1 : 0;
  const toEroded = edt(eroded, w, h, (x) => x === 1);
  for (let i = 0; i < d.length; i++) d[i] = d[i] && toEroded[i] <= rc + 1e-6 ? 1 : 0;
}

// 4-connected labels of the cells equal to `want` (1-based in scan order, 0 = not picked), with each component's cell
// count and first cell
function labelComponents(d, w, h, want) {
  const lab = new Int32Array(w * h);
  const cells = [0], first = [0];
  const stack = [];
  for (let s = 0; s < w * h; s++) {
    if (lab[s] || d[s] !== want) continue;
    const id = cells.length;
    let n = 0;
    lab[s] = id;
    stack.push(s);
    while (stack.length) {
      const p = stack.pop();
      n++;
      const i = p % w;
      if (i > 0 && !lab[p - 1] && d[p - 1] === want) { lab[p - 1] = id; stack.push(p - 1); }
      if (i < w - 1 && !lab[p + 1] && d[p + 1] === want) { lab[p + 1] = id; stack.push(p + 1); }
      if (p >= w && !lab[p - w] && d[p - w] === want) { lab[p - w] = id; stack.push(p - w); }
      if (p + w < w * h && !lab[p + w] && d[p + w] === want) { lab[p + w] = id; stack.push(p + w); }
    }
    cells.push(n);
    first.push(s);
  }
  return { lab, cells, first };
}

// Boundary of the cells labelled `id`, walked corner to corner from the top edge of its first cell with the region on the
// right, as the turning corners of the raster outline. Unlike tools/geo-util.mjs traceComponents this keeps every corner
// and does not turn short stair steps into edge midpoints: that chamfer halves a 1-cell component and cut the traced area
// of this fragmented mask by a quarter (measured), where exact corners reproduce the cell area. Returns [[x, z], ...].
function traceLabel(g, lab, id, start) {
  const { w, h, res } = g;
  const at = (i, j) => i >= 0 && j >= 0 && i < w && j < h && lab[j * w + i] === id;
  const DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1];
  const si = start % w, sj = (start - si) / w;
  let cx = si, cz = sj, dir = 0;
  const corners = [];
  let guard = 0;
  do {
    const prevDir = dir;
    cx += DX[dir];
    cz += DZ[dir];
    let left, right;
    if (dir === 0) { left = at(cx, cz - 1); right = at(cx, cz); }
    else if (dir === 1) { left = at(cx, cz); right = at(cx - 1, cz); }
    else if (dir === 2) { left = at(cx - 1, cz); right = at(cx - 1, cz - 1); }
    else { left = at(cx - 1, cz - 1); right = at(cx, cz - 1); }
    if (left && right) dir = (dir + 3) % 4;
    else if (!left && right) { /* straight */ }
    else dir = (dir + 1) % 4;
    if (dir !== prevDir) corners.push([cx, cz]);
    if (++guard > 50000000) throw new Error('trace runaway');
  } while (cx !== si || cz !== sj || dir !== 0);
  return corners.map(([ix, iz]) => [g.x0 + ix * res, g.z0 + iz * res]);
}

// Ramer-Douglas-Peucker on an open polyline
function rdp(pts, eps) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, az] = pts[a];
    const [bx, bz] = pts[b];
    const dx = bx - ax, dz = bz - az;
    const L = Math.hypot(dx, dz) || 1e-9;
    let best = -1, bi = -1;
    for (let i = a + 1; i < b; i++) {
      const dd = Math.abs((pts[i][0] - ax) * dz - (pts[i][1] - az) * dx) / L;
      if (dd > best) { best = dd; bi = i; }
    }
    if (best > eps) {
      keep[bi] = 1;
      stack.push([a, bi], [bi, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

// RDP on a closed ring (split at the two farthest-apart vertices)
function rdpRing(ring, eps) {
  let far = 0, i1 = 0;
  for (let i = 0; i < ring.length; i++) {
    const dd = Math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]);
    if (dd > far) { far = dd; i1 = i; }
  }
  const a = rdp(ring.slice(0, i1 + 1), eps);
  const b = rdp([...ring.slice(i1), ring[0]], eps);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

function pointInRing(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

// Dominant outline direction: length-weighted unit vectors at 4x the edge angle, so axes 90 degrees apart add up
function dominantAngle(ring) {
  let c = 0, s = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const dx = ring[i][0] - ring[j][0], dz = ring[i][1] - ring[j][1];
    const len = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
    c += len * Math.cos(4 * a);
    s += len * Math.sin(4 * a);
  }
  return Math.round((Math.atan2(s, c) / 4) * 1000) / 1000;
}

/**
 * Outlines of the 4-connected open-land components with at least `minCells` cells, as GEO.landuse patches
 * `[ang, ring, hole...]` (flat [x, z, ...] rings at 0.1 m, outer in raster winding), largest component first. The mask is
 * cropped to its bounding box and optionally opened by `openCells` (a disc of that many cells, default 0: the real mask is
 * strips 1-3 cells wide and a 1-cell opening removed half its area) before tracing; holes are the
 * enclosed zero regions of at least `minHoleCells` cells. `minCells` counts cells of the opened mask.
 */
function tracePatches(raster, minCells, minHoleCells = 4, openCells = 0) {
  const { mask, res } = raster; // raster: the rasterBlankLand result
  let i0 = raster.w, i1 = -1, j0 = raster.h, j1 = -1;
  for (let j = 0; j < raster.h; j++) {
    for (let i = 0; i < raster.w; i++) {
      if (!mask[j * raster.w + i]) continue;
      if (i < i0) i0 = i;
      if (i > i1) i1 = i;
      if (j < j0) j0 = j;
      if (j > j1) j1 = j;
    }
  }
  if (i1 < 0) return [];
  // Pad two cells so the opening and the trace see zero cells all round, as the tools crop does
  const g = { x0: raster.x0 + (i0 - 2) * res, z0: raster.z0 + (j0 - 2) * res, res, w: i1 - i0 + 5, h: j1 - j0 + 5 };
  const d = new Uint8Array(g.w * g.h);
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) if (mask[j * raster.w + i]) d[(j - j0 + 2) * g.w + (i - i0 + 2)] = 1;
  }
  if (openCells > 0) openMask(d, g.w, g.h, openCells * openCells);
  const fg = labelComponents(d, g.w, g.h, 1);
  const comps = new Map();
  for (let id = 1; id < fg.cells.length; id++) {
    if (fg.cells[id] >= minCells) comps.set(id, { id, cells: fg.cells[id], ring: traceLabel(g, fg.lab, id, fg.first[id]), holes: [] });
  }
  if (!comps.size) return [];
  const bg = labelComponents(d, g.w, g.h, 0);
  const onEdge = new Uint8Array(bg.cells.length);
  for (let i = 0; i < g.w; i++) { onEdge[bg.lab[i]] = 1; onEdge[bg.lab[(g.h - 1) * g.w + i]] = 1; }
  for (let j = 0; j < g.h; j++) { onEdge[bg.lab[j * g.w]] = 1; onEdge[bg.lab[j * g.w + g.w - 1]] = 1; }
  for (let id = 1; id < bg.cells.length; id++) {
    if (onEdge[id] || bg.cells[id] < minHoleCells) continue;
    const owner = comps.get(fg.lab[bg.first[id] - g.w]);
    if (!owner) continue;
    // 4-connected zero regions can touch the outside, or each other, only across a diagonal pinch of the owner's cells: such a
    // pocket is not enclosed by the owner's outline. Keep a hole only when its first cell centre lies inside that outline.
    const fx = g.x0 + ((bg.first[id] % g.w) + 0.5) * g.res, fz = g.z0 + (Math.floor(bg.first[id] / g.w) + 0.5) * g.res;
    if (pointInRing(fx, fz, owner.ring)) owner.holes.push(traceLabel(g, bg.lab, id, bg.first[id]));
  }
  const q = (x) => Math.round(x * 10) / 10;
  const flat = (r) => r.flatMap(([x, z]) => [q(x), q(z)]);
  const patches = [];
  for (const comp of [...comps.values()].sort((a, b) => b.cells - a.cells || a.id - b.id)) {
    const ring = rdpRing(comp.ring, RDP_EPS);
    if (ring.length < 3) continue;
    const holes = comp.holes.map((hr) => rdpRing(hr, RDP_EPS)).filter((hr) => hr.length >= 3);
    patches.push([dominantAngle(ring), flat(ring), ...holes.map(flat)]);
  }
  return patches;
}

export { rasterBlankLand, tracePatches };
