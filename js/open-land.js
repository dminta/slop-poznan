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

export { rasterBlankLand };
