import * as THREE from 'three/webgpu';
import { addMesh, box, cylinder, lathe, pitchedRoof, profileSlab, collider, fitToSite } from './landmark-kit.js';
import { LANDMARK_SITES } from './city-config.js';

// js/landmarks-historic.js
// Eleven historic buildings of the old town, Ostrów Tumski and the Dzielnica Cesarska: Biblioteka Raczyńskich, Pałac
// Działyńskich, Hotel Bazar, Muzeum Narodowe, Teatr Polski, Collegium Maius and the Bernardine, Franciscan, NMP in
// Summo, św. Wojciech and Boże Ciało churches. Modelled in metres around a local origin (conventions in
// landmark-kit.js), each fitted onto its OpenStreetMap outline at scale 1.000: each model keeps the bounding box,
// height and top position verified against the GUGiK lidar (docs/observations/landmarks-2026-11-05.md), so detail is
// added inside that envelope (walls are set back where cornices and pilasters stand proud of them).
//
// All eleven sites are turned (`ang` ≠ 0). The kit's box-local facade pass passes the part's yaw so turned boxes
// get window bays between solid masonry corners; plain wall runs use it where it doesn't clash with modelled
// details. Modelled window panes use M.glassLit (warm interior glow at night driven by city lighting uniforms; each
// pane carries its own seed in uv.x and lit share in uv.y, with 0.20 on churches). Small parts are gathered per
// material into one merged mesh per wall or massing unit (`parts` / `emit`), so a facade of 40 windows costs one
// mesh, not 120. That keeps the build and the batching pass cheap, and a straight wall's parts keep a thin convex
// hull for the footprint and roadway tests.

// Measured heights (m) from GUGiK ISOK LiDAR DSM − DTM queries (docs/observations/landmarks-2026-11-05.md)
const RACZYNSKI = { top: 18.6 };
const DZIALYNSKI = { top: 22.25 };
const BAZAR = { top: 24.4 };
const MUZEUM = { top: 26.0 };
const TEATR_PL = { top: 23.9 };
const MAIUS = { top: 36.4 };
const BERNARDYNI = { top: 44.7 };
const FRANCISZKANIE = { top: 32.6 };
const NMP = { top: 28.8 };
const WOJCIECH = { top: 23.9 };
const BOZE_CIALO = { top: 39.5 };
// Measured 2024-09-17 GUGiK NMPT − NMT (sheet N-33-130-D-d-1-2): spire apex 59.96 m (modeled 60.0 m) + 2.6 m cross
const ZBAWICIEL = { top: 62.6 };
// Measured 2024-09-17 GUGiK NMPT − NMT (sheet N-33-130-D-d-1-2): nave ridge 27.8 m, west gable 28.2 m, east finial 29.12 m pointwise (29.31 m vs ±20 m NMT median)
const MARCIN = { top: 29.4 };
// Measured 2024-09-17 GUGiK NMPT − NMT (sheet N-33-130-D-d-1-2): crossing tower eaves 25.5 m, pyramidal hip 31.6 m, ventilator summit 32.72 m pointwise (32.89 m vs ±20 m NMT median)
const SYNAGOGA = { top: 32.7 };
// Measured 2024-09-17 GUGiK NMPT − NMT (sheet N-33-130-D-d-1-2): nave/transept ridge 26.9 m (no sygnaturka since 1945), transept gables 27.9 m, east facade pediment 29.0 m + cross summit 31.11 m pointwise (31.25 m vs ±20 m NMT median)
const JOZEF = { top: 31.2 };
// Measured 2024-09-17 GUGiK NMPT − NMT (sheet N-33-130-D-d-2-1): main west wing eaves 12.8 m, hipped copper ridge 16.0 m, chimney summit 17.96 m pointwise (17.70 m vs ±20 m site NMT median); north & east-north wings eaves 9.2 m, ridge 11.8 m; east-south annex eaves 4.0 m, ridge 6.0 m
const PALAC_ARC = { top: 17.9 };
// Measured 2024-09-17 GUGiK NMPT − NMT (sheet N-33-130-D-d-2-1): 3-storey brick eaves 12.0 m, steep red-tile ridge 20.0 m, stepped gables 21.1 m, ridge chimneys / weathervane summit 21.44 m pointwise (21.19 m vs ±20 m site NMT median)
const PSALTERIA = { top: 21.4 };
// Measured 2024-09-17 GUGiK NMPT − NMT (sheet N-33-130-D-d-1-1): central palm hall ridge 18.7 m (18.89 m pointwise, 18.65 m vs ±20 m summit NMT median), flanking tall pavilions 14.8–15.0 m, connectors 8.3–11.4 m, end pavilions 8.4–8.9 m, north wing 6.15 m, entrance vestibule 4.15 m
const PALMIARNIA = { top: 18.7 };
// Measured 2024-09-17 GUGiK NMPT − NMT (sheet N-33-130-D-d-2-1): nave eaves 11.2 m, ridge 19.8 m, west tower 11.6/12.8 m, S/N chapels 7.5/12.2 m, stepped west gable 21.0 m + cross summit 21.6 m (21.39 m pointwise, 21.68 m vs ±20 m site NMT median)
const MALGORZATA = { top: 21.6 };
// Measured 2024-09-17 GUGiK NMPT − NMT (sheet N-33-130-D-d-2-1): nave eaves 9.5 m / N aisle 6.0 m / ridge 16.6 m, chancel 15.0 m / N sacristy 4.5 m, NW tower eaves 9.8 m / spire 16.6 m + finial 18.0 m, S Baroque dome 13.5 m / lantern 16.2 m, dividing gable bell-cote summit 18.2 m (18.07 m pointwise, 18.22 m vs ±20 m site NMT median)
const KOMANDORIA = { top: 18.2 };
// Measured 2024-09-17 GUGiK NMPT − NMT (sheet N-33-130-D-d-1-3, native 0.5 m lattice): the highest native DSM cell inside
// the OSM ring is EPSG:2180 (356983.5, 505044.0), NMPT 133.38 m − bilinear NMT 84.61 m = 48.77 m pointwise (49.40 m
// against the ±20 m site NMT median 83.98 m); the documented 39 m brick tower + 11 m HCP steel spire ≈ 50 m, so the
// model follows the measured 48.8 m summit instead of the 47.52 m bilinear resample used before
const BOLESNA = { top: 48.8 };

const site = (name) => LANDMARK_SITES[name];

// -------------------------------------------------------------------------------------------------------------------
// Merged part meshes. A part list holds boxes ([w, h, d, x, y, z, mask], y at the base like the kit's box; mask picks
// the faces drawn), turned boxes ({ obox: [w, h, d, x, y, z, a], mask }, turned by a about y), convex polygons
// ({ poly: [[x, y, z], ...], n: outward normal }) and frustum rings ({ ring: [rBottom, rTop, h, segments, x, y, z],
// a0, sweep, cap }: column shafts, drums, turrets, smooth-shaded; angles from +z towards +x). One list becomes one
// non-indexed geometry with position, normal and uv (metres on the face's dominant plane), which
// batchStaticGroupMeshes merges like any kit part.
// -------------------------------------------------------------------------------------------------------------------
const PX = 1, NX = 2, PY = 4, NY = 8, PZ = 16, NZ = 32;
const SIDES = PX | NX | PZ | NZ;
const BOX_FACES = [
  [PX, [1, 0, 0], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]]],
  [NX, [-1, 0, 0], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]],
  [PY, [0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]],
  [NY, [0, -1, 0], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]],
  [PZ, [0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]],
  [NZ, [0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]]
];

function newell(pts) {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = Math.hypot(nx, ny, nz) || 1;
  return [nx / l, ny / l, nz / l];
}

let _litPaneId = 0;
let _currentLitMat = null;

// Vertices partsGeometry writes for a list, so it can fill typed arrays in place: pushing into plain arrays and
// copying them cut the warm build from 36 to 27 ms in the vm test harness (Node 26, three r180, 2026-11-06)
function partsVertexCount(list) {
  let n = 0;
  for (const e of list) {
    if (Array.isArray(e) || e.obox) {
      let mask = Array.isArray(e) ? (e[6] ?? 63) : (e.mask ?? 63);
      for (; mask; mask &= mask - 1) n += 6;
    } else if (e.poly) {
      n += (e.poly.length - 2) * 3;
    } else if (e.ring) {
      const segs = e.ring[3];
      n += segs * (e.ring[1] > 0 ? 6 : 3);
      if (e.cap && e.ring[1] > 0) n += segs * 3;
    }
  }
  return n;
}

function partsGeometry(list) {
  const count = partsVertexCount(list);
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  let iv = 0;
  const vert = (p, n, uvVal) => {
    const i3 = iv * 3, i2 = iv * 2;
    pos[i3] = p[0]; pos[i3 + 1] = p[1]; pos[i3 + 2] = p[2];
    nor[i3] = n[0]; nor[i3 + 1] = n[1]; nor[i3 + 2] = n[2];
    if (uvVal) {
      uv[i2] = uvVal[0];
      uv[i2 + 1] = uvVal[1];
    } else {
      const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
      if (ax >= ay && ax >= az) { uv[i2] = p[2]; uv[i2 + 1] = p[1]; }
      else if (ay >= az) { uv[i2] = p[0]; uv[i2 + 1] = p[2]; }
      else { uv[i2] = p[0]; uv[i2 + 1] = p[1]; }
    }
    iv++;
  };
  // A convex polygon as a triangle fan, wound so its normal faces `want`; `ns`: optional smooth vertex normals
  const fan = (pts, want, ns, uvVal) => {
    let p = pts;
    let vn = ns;
    let n = newell(pts);
    if (n[0] * want[0] + n[1] * want[1] + n[2] * want[2] < 0) {
      p = pts.slice().reverse();
      vn = ns && ns.slice().reverse();
      n = [-n[0], -n[1], -n[2]];
    }
    for (let i = 1; i < p.length - 1; i++) {
      vert(p[0], vn ? vn[0] : n, uvVal);
      vert(p[i], vn ? vn[i] : n, uvVal);
      vert(p[i + 1], vn ? vn[i + 1] : n, uvVal);
    }
  };
  const boxFaces = (w, h, d, mask, map) => {
    for (const [bit, n, cs] of BOX_FACES) {
      if (mask & bit) fan(cs.map(([sx, sy, sz]) => map(sx * w / 2, sy * h / 2, sz * d / 2)), map(n[0], n[1], n[2], true));
    }
  };
  for (const e of list) {
    if (Array.isArray(e)) {
      const [w, h, d, x, y, z, mask = 63] = e;
      boxFaces(w, h, d, mask, (lx, ly, lz, dir) => (dir ? [lx, ly, lz] : [x + lx, y + h / 2 + ly, z + lz]));
    } else if (e.obox) {
      const [w, h, d, x, y, z, a] = e.obox;
      const c = Math.cos(a), s = Math.sin(a);
      boxFaces(w, h, d, e.mask ?? 63, (lx, ly, lz, dir) => {
        const rx = lx * c + lz * s;
        const rz = -lx * s + lz * c;
        return dir ? [rx, ly, rz] : [x + rx, y + h / 2 + ly, z + rz];
      });
    } else if (e.poly) {
      fan(e.poly, e.n || newell(e.poly), null, e.uv);
    } else if (e.ring) {
      const [rb, rt, h, segs, x, y, z] = e.ring;
      const a0 = e.a0 ?? 0;
      const sweep = e.sweep ?? Math.PI * 2;
      const k = (rb - rt) / h;
      const l = Math.hypot(1, k);
      const at = (r, a, py) => [x + r * Math.sin(a), py, z + r * Math.cos(a)];
      const sn = (a) => [Math.sin(a) / l, k / l, Math.cos(a) / l];
      const cap = [[x, y + h, z]];
      for (let i = 0; i < segs; i++) {
        const a = a0 + (sweep * i) / segs;
        const b = a0 + (sweep * (i + 1)) / segs;
        const m = (a + b) / 2;
        const want = [Math.sin(m), k, Math.cos(m)];
        if (rt > 0) fan([at(rb, a, y), at(rb, b, y), at(rt, b, y + h), at(rt, a, y + h)], want, [sn(a), sn(b), sn(b), sn(a)]);
        else fan([at(rb, a, y), at(rb, b, y), [x, y + h, z]], want, [sn(a), sn(b), sn(m)]);
        if (e.cap) cap.push(at(rt, a, y + h));
      }
      if (e.cap && rt > 0) {
        cap.push(at(rt, a0 + sweep, y + h));
        fan(cap, [0, 1, 0]);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// A parts collector: material → part list. emit() turns every list into one mesh and empties the collector.
const parts = (litShare = 0.45) => Object.assign(new Map(), { litShare });
function put(b, material, entry) {
  let l = b.get(material);
  if (!l) b.set(material, (l = []));
  l.push(entry);
}
function emit(parent, b) {
  for (const [material, list] of b) if (list.length) addMesh(parent, partsGeometry(list), material);
  b.clear();
}

// -------------------------------------------------------------------------------------------------------------------
// Wall faces. face('z', at, s) is the wall plane z = at with its outside towards sign s (face('x', ...) likewise),
// u running along the wall (x on a z face, z on an x face); gface(ox, oz, a) is a wall of any heading through
// (ox, oz) with its outward normal at angle a from +z towards +x (u along (cos a, -sin a)), and rface the tangent wall
// of a round drum. v is height, `off` the distance out of the wall.
// -------------------------------------------------------------------------------------------------------------------
const face = (axis, at, s) => ({ axis, at, s });
const gface = (ox, oz, a) => ({ axis: 'g', ox, oz, a });
const rface = (cx, cz, r, a) => gface(cx + r * Math.sin(a), cz + r * Math.cos(a), a);
function faceN(f) {
  if (f.axis === 'g') return [Math.sin(f.a), 0, Math.cos(f.a)];
  return f.axis === 'z' ? [0, 0, f.s] : [f.s, 0, 0];
}
// The wall's u direction
function faceT(f) {
  if (f.axis === 'g') return [Math.cos(f.a), 0, -Math.sin(f.a)];
  return f.axis === 'z' ? [1, 0, 0] : [0, 0, 1];
}
function facePt(f, u, v, off) {
  if (f.axis === 'g') {
    const c = Math.cos(f.a), s = Math.sin(f.a);
    return [f.ox + u * c + off * s, v, f.oz - u * s + off * c];
  }
  return f.axis === 'z' ? [u, v, f.at + f.s * off] : [f.at + f.s * off, v, u];
}
// A box on a face: du along the wall, h tall from v, dn deep, its centre `off` out of the wall. The side against the
// wall is never drawn.
function fbox(f, u, du, v, h, off, dn, mask = 63) {
  if (f.axis === 'g') {
    const [x, , z] = facePt(f, u, v, off);
    return { obox: [du, h, dn, x, v, z, f.a], mask: mask & ~NZ };
  }
  const back = f.axis === 'z' ? (f.s > 0 ? NZ : PZ) : f.s > 0 ? NX : PX;
  const c = f.at + f.s * off;
  return f.axis === 'z' ? [du, h, dn, u, v, c, mask & ~back] : [dn, h, du, c, v, u, mask & ~back];
}
// A course (string course, cornice, plinth band) from u0 to u1, dn proud of the wall
function band(b, material, f, u0, u1, v, h, dn, mask = 63) {
  put(b, material, fbox(f, (u0 + u1) / 2, u1 - u0, v, h, dn / 2, dn, mask));
}
function pilaster(b, material, f, u, v, h, w = 0.7, dn = 0.25) {
  put(b, material, fbox(f, u, w, v, h, dn / 2, dn));
}
// A flat panel (pane, niche field, relief, inscription) of outline [[du, dv], ...] about (u, v), `off` out of the wall
function panel(b, material, f, outline, u, v, off = 0.03, litShare = b.litShare ?? 0.45) {
  const entry = { poly: outline.map(([du, dv]) => facePt(f, u + du, v + dv, off)), n: faceN(f) };
  if (material === _currentLitMat || (material && (material.isLitWindow || material.userData?.isLitWindow))) {
    entry.uv = [++_litPaneId, litShare];
  }
  put(b, material, entry);
}

const rectOutline = (w, h) => [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]];
// Round-headed opening, w wide and h tall to the crown
function archOutline(w, h, segs = 6) {
  const r = w / 2;
  const pts = [[-r, 0], [r, 0]];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI;
    pts.push([Math.cos(a) * r, h - r + Math.sin(a) * r]);
  }
  return pts;
}
// Equilateral pointed (Gothic) arch, w wide and h tall to the apex: each side an arc of radius w about the opposite
// springer, the apex 0.866 w over the springing line
function pointOutline(w, h, segs = 3) {
  const hw = w / 2;
  const spring = h - 0.866 * w;
  const pts = [[-hw, 0], [hw, 0]];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * (Math.PI / 3);
    pts.push([-hw + Math.cos(a) * w, spring + Math.sin(a) * w]);
  }
  for (let i = segs - 1; i >= 0; i--) {
    const a = (i / segs) * (Math.PI / 3);
    pts.push([hw - Math.cos(a) * w, spring + Math.sin(a) * w]);
  }
  return pts;
}
// A disc outline of radius r centred r above its base point
function discOutline(r, segs = 10) {
  const pts = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push([Math.cos(a) * r, r + Math.sin(a) * r]);
  }
  return pts;
}
const OUTLINES = { rect: rectOutline, arch: archOutline, point: pointOutline };

// One window: the pane 3 cm proud of the wall, a stone sill below, a lintel cornice (`hood: true`) or a small
// triangular pediment (`hood: 'pediment'`) above, and stone jambs (`jambs`). Gothic windows (`mullions` n) get n
// brick mullions instead of a stone surround.
function win(b, M, f, u, v, w, h, opts = {}) {
  const { shape = 'rect', trim = M.sandstone, glass = M.glassLit, sill = true, hood = false, jambs = false, mullions = 0, litShare = b.litShare ?? 0.45, glassOff = 0.035 } = opts;
  panel(b, glass, f, OUTLINES[shape](w, h), u, v, glassOff, litShare);
  if (sill) band(b, trim, f, u - w / 2 - 0.15, u + w / 2 + 0.15, v - 0.16, 0.16, 0.24, SIDES | PY);
  if (hood === 'pediment') {
    band(b, trim, f, u - w / 2 - 0.25, u + w / 2 + 0.25, v + h + 0.05, 0.18, 0.28);
    panel(b, trim, f, [[-w / 2 - 0.3, 0], [w / 2 + 0.3, 0], [0, 0.55]], u, v + h + 0.23, 0.2);
  } else if (hood) {
    band(b, trim, f, u - w / 2 - 0.25, u + w / 2 + 0.25, v + h + 0.05, 0.22, 0.3);
  }
  if (jambs) {
    for (const s of [-1, 1]) put(b, trim, fbox(f, u + s * (w / 2 + 0.1), 0.2, v, h, 0.06, 0.12, SIDES | PY));
  }
  for (let i = 1; i <= mullions; i++) {
    const du = -w / 2 + (i * w) / (mullions + 1);
    put(b, trim, fbox(f, u + du, 0.14, v, h - 0.6 * w, 0.08, 0.16, SIDES | PY));
  }
}
// Rows of windows: one per u in `us` on every storey sill height in `vs`
function windowGrid(b, M, f, us, vs, w, h, opts) {
  for (const v of vs) for (const u of us) win(b, M, f, u, v, w, h, opts);
}
// n bay centres evenly spread from u0 to u1 (inclusive)
function spread(u0, u1, n) {
  if (n === 1) return [(u0 + u1) / 2];
  const out = [];
  for (let i = 0; i < n; i++) out.push(u0 + ((u1 - u0) * i) / (n - 1));
  return out;
}
// A standing figure (statue) h tall on a small plinth: a tapered robe ring and a head
function statue(b, material, x, y, z, h = 1.9) {
  const k = h / 1.9;
  put(b, material, [0.6 * k, 0.25, 0.6 * k, x, y, z, SIDES | PY]);
  put(b, material, { ring: [0.3 * k, 0.17 * k, 0.78 * h - 0.25, 6, x, y + 0.25, z], cap: true });
  put(b, material, { ring: [0.13 * k, 0.09 * k, 0.22 * h, 5, x, y + 0.78 * h, z], cap: true });
}
// A column of the classical orders: square base, tapering shaft, flared capital and abacus, h tall from y
// (`obj`: the shaft becomes its own kit cylinder under obj, a free-standing colonnade the tests can find)
function column(b, material, x, y, z, h, r, segs = 8, obj = null) {
  put(b, material, [r * 2.5, 0.4, r * 2.5, x, y, z, SIDES | PY]);
  const shaft = h - 0.4 - 0.85;
  if (obj) cylinder(obj, r * 0.86, r, shaft, segs, material, x, y + 0.4, z);
  else put(b, material, { ring: [r, r * 0.86, shaft, segs, x, y + 0.4, z] });
  put(b, material, { ring: [r * 0.86, r * 1.25, 0.7, segs, x, y + 0.4 + shaft, z] });
  put(b, material, [r * 2.7, 0.15, r * 2.7, x, y + h - 0.15, z, SIDES | PY]);
}
// Rectangular frustum (mansard lower slopes, skirt roofs): the w0 × d0 rectangle at y up to w1 × d1 at y + h, capped
// `top: false` leaves the cap open for a roof that sits on the same outline (its eaves close the hole)
function frustum(b, material, w0, d0, w1, d1, h, x, y, z, top = true) {
  const c = (w, d, py) => [[x - w / 2, py, z - d / 2], [x + w / 2, py, z - d / 2], [x + w / 2, py, z + d / 2], [x - w / 2, py, z + d / 2]];
  const lo = c(w0, d0, y);
  const hi = c(w1, d1, y + h);
  const outs = [[0, 0.3, -1], [1, 0.3, 0], [0, 0.3, 1], [-1, 0.3, 0]];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    put(b, material, { poly: [lo[i], lo[j], hi[j], hi[i]], n: outs[i] });
  }
  if (top) put(b, material, { poly: hi, n: [0, 1, 0] });
}
// A dormer on a roof slope facing f: cheeks, a pane and a small gabled cap; its front stands `off` from the wall plane
// (negative: set back up the slope), its sill at v
function dormer(b, M, f, u, v, roofMat, { w = 1.3, h = 1.5, d = 1.4, off = 0, wall = M.plasterWhite, litShare = b.litShare ?? 0.45, glassOff = 0.02 } = {}) {
  put(b, wall, fbox(f, u, w, v, h, off - d / 2, d, SIDES | PY));
  panel(b, M.glassLit, f, rectOutline(w - 0.5, h - 0.45), u, v + 0.22, off + glassOff, litShare);
  const p = (du, dv, dd) => facePt(f, u + du, v + h + dv, off + dd);
  const hw = w / 2 + 0.12;
  const n = faceN(f);
  const t = faceT(f);
  put(b, roofMat, { poly: [p(-hw, 0, 0.12), p(0, 0.6, 0.12), p(0, 0.6, -d), p(-hw, 0, -d)], n: [-t[0], 1, -t[2]] });
  put(b, roofMat, { poly: [p(hw, 0, -d), p(0, 0.6, -d), p(0, 0.6, 0.12), p(hw, 0, 0.12)], n: [t[0], 1, t[2]] });
  put(b, wall, { poly: [p(-w / 2, 0, 0.04), p(w / 2, 0, 0.04), p(0, 0.52, 0.04)], n });
}
// A gable outline ([u, v] about the wall's centre line) as a slab `depth` thick, facing ±x (axis 'x') or ±z
function gableSlab(obj, outline, depth, material, x, y, z, axis) {
  return profileSlab(obj, outline, depth, material, x, y, z, axis === 'x' ? Math.PI / 2 : 0);
}
// A Baroque gable outline: span w at the base, shoulders sweeping in to a waist `waist` wide at h1 and a segmental
// crown up to h (its apex exactly at h). `bulge` blends the shoulders from straight (0) to a full quarter-ellipse (1):
// about 0.4 keeps them clear of a steep roof behind without the gable reading as a dome.
function curvedGable(w, waist, h1, h, segs = 4, bulge = 0.4) {
  const shoulder = (a) => {
    const t = a / (Math.PI / 2);
    const u = waist / 2 + ((w - waist) / 2) * ((1 - bulge) * (1 - t) + bulge * Math.cos(a));
    return [u, h1 * ((1 - bulge) * t + bulge * Math.sin(a))];
  };
  const pts = [[-w / 2, 0], [w / 2, 0]];
  for (let i = 1; i <= segs; i++) pts.push(shoulder((i / segs) * (Math.PI / 2)));
  for (let i = 1; i < 2 * segs; i++) {
    const a = (i / (2 * segs)) * Math.PI;
    pts.push([(waist / 2) * Math.cos(a), h1 + (h - h1) * Math.sin(a)]);
  }
  for (let i = 0; i < segs; i++) {
    const [u, v] = shoulder((Math.PI / 2) * (1 - i / segs));
    pts.push([-u, v]);
  }
  return pts;
}
// A scrolled (volute) gable outline that hides the roof end behind it: from half-width B at its foot it climbs in
// `tiers` convex scrolls with small ledges, each ending `margin` outside the roof's raking line (the roof end
// triangle of half-width rb and rise rh above the gable's foot), then a segmental crown up to `top`. Each scroll
// bulges outside its chord, so the whole roof triangle stays behind the gable.
function scrollGable(B, rb, rh, tiers, top, margin = 0.4, segs = 3) {
  const right = [[B, 0]];
  let u0 = B, v0 = 0;
  let hw = B, vt = 0;
  for (let k = 1; k <= tiers; k++) {
    vt = (rh * k) / (tiers + 1);
    hw = Math.min(u0, rb * (1 - vt / rh) + margin);
    for (let i = 1; i <= segs; i++) {
      const t = (i / segs) * (Math.PI / 2);
      right.push([hw + (u0 - hw) * Math.cos(t), v0 + (vt - v0) * Math.sin(t)]);
    }
    if (k < tiers) right.push([hw + 0.35, vt]);
    u0 = hw + 0.35;
    v0 = vt;
  }
  for (let i = 1; i < 4; i++) {
    const a = (i / 4) * (Math.PI / 2);
    right.push([hw * Math.cos(a), vt + (top - vt) * Math.sin(a)]);
  }
  const left = right.slice().reverse().map(([u, v]) => [-u, v]);
  return [...right, [0, top], ...left];
}
// A stepped gable outline: half-widths hw[k] and step heights vs[k] (outer to inner), crowned flat at the last step
function steppedOutline(hws, vs) {
  const right = [[hws[0], 0]];
  for (let k = 0; k < hws.length; k++) {
    right.push([hws[k], vs[k]]);
    if (k + 1 < hws.length) right.push([hws[k + 1], vs[k]]);
  }
  const left = right.slice().reverse().map(([u, v]) => [-u, v]);
  return [...right, ...left];
}
// A tower helm by lathe ([r, y] profile from its base) with a wrought-iron cross on the tip: the cross top stands
// 1.2 m over the profile's last point
function helm(obj, M, profile, segs, x, y, z, material = M.copper) {
  lathe(obj, profile, segs, material, x, y, z);
  const tip = y + profile[profile.length - 1][1];
  const b = parts();
  // The bars are 4 cm wider than the 0.12 m shaft and the z-bar sits 3 cm inside the x-bar's height, so no two faces
  // of the cross are coplanar
  put(b, M.darkMetal, [0.12, 1.3, 0.12, x, tip - 0.1, z]);
  put(b, M.darkMetal, [0.7, 0.16, 0.2, x, tip + 0.75, z]);
  put(b, M.darkMetal, [0.2, 0.1, 0.7, x, tip + 0.78, z]);
  emit(obj, b);
}
// Openings (panes) round a ring at radius r: one per angle in `as`
function ringPanes(b, material, cx, cz, r, as, v, w, h, shape = 'rect') {
  for (const a of as) panel(b, material, rface(cx, cz, r, a), OUTLINES[shape](w, h), 0, v, 0.05);
}
// Rustication: channelled joints (thin courses 3 cm proud, top and front only) every 0.75 m from v0 to v1
function rusticate(b, material, f, u0, u1, v0, v1) {
  const mask = f.axis === 'z' ? PY | (f.s > 0 ? PZ : NZ) : PY | (f.s > 0 ? PX : NX);
  for (let v = v0 + 0.7; v < v1 - 0.2; v += 0.75) band(b, material, f, u0, u1, v, 0.07, 0.03, mask);
}

// -------------------------------------------------------------------------------------------------------------------
// Biblioteka Raczyńskich (1822–1829): its main front on Plac Wolności (+z) modelled on the Louvre's east colonnade —
// twelve pairs of cast-iron Corinthian columns on a rusticated plinth, carrying an architrave and a balustrade that
// partly hides the copper-clad hipped roof, a triangular tympanum on the axis, and the first and second floors set back
// behind the columns into a loggia (pl.wikipedia "Biblioteka Raczyńskich"). Bay widths, storey heights and the window
// openings are from general knowledge / photos. Envelope: 39.6 × 16.1 m, top 18.6 m (the roof ridge).
// -------------------------------------------------------------------------------------------------------------------
function buildRaczynski(group, colliders, M) {
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const b = parts();
  const W = 39.6, D = 16.0;
  const P = 4.4; // plinth top: the loggia floor
  const ENT = 13.5; // entablature base
  const LOGGIA = 5.6; // loggia back wall
  const COLZ = 7.25;
  const wall = M.plasterCream;
  const trim = M.plasterWhite;

  // Rusticated plinth with channelled joints on all four faces
  box(obj, W - 0.08, P, D - 0.08, M.sandstone, 0, 0, 0);
  const pf = face('z', D / 2 - 0.04, 1), pb = face('z', -D / 2 + 0.04, -1);
  const pe = face('x', W / 2 - 0.04, 1), pw = face('x', -W / 2 + 0.04, -1);
  for (const f of [pf, pb]) rusticate(b, M.stoneGrey, f, -W / 2 + 0.04, W / 2 - 0.04, 0, P);
  for (const f of [pe, pw]) rusticate(b, M.stoneGrey, f, -D / 2 + 0.04, D / 2 - 0.04, 0, P);
  // Twelve column pairs 3.27 m apart: arched plinth windows between them, the entrance on the axis
  const pairs = spread(-18, 18, 12);
  const bays = pairs.slice(1).map((x, i) => (x + pairs[i]) / 2);
  for (const x of bays) {
    if (Math.abs(x) < 0.1) {
      panel(b, M.wood, pf, archOutline(2.0, 3.3), x, 0, 0.09); // 6 cm in front of the 3 cm rustication joints
      for (const s of [-1, 1]) pilaster(b, M.sandstone, pf, x + s * 1.25, 0, 3.6, 0.4, 0.13);
    } else {
      win(b, M, pf, x, 1.2, 1.2, 2.1, { shape: 'arch', sill: false, glassOff: 0.09 });
    }
  }
  for (const f of [pe, pw]) windowGrid(b, M, f, [-5, -1, 3], [1.2], 1.1, 2.0, { shape: 'arch', sill: false, glassOff: 0.09 });
  windowGrid(b, M, pb, bays, [1.2], 1.1, 2.0, { shape: 'arch', sill: false, glassOff: 0.09 });

  // Upper block behind the loggia: two storeys, windows in every bay (responds behind each column pair)
  box(obj, W - 0.6, ENT - P + 1.3, LOGGIA + 7.7, wall, 0, P, (LOGGIA - 7.7) / 2);
  const lf = face('z', LOGGIA, 1);
  for (const x of pairs) pilaster(b, trim, lf, x, P, ENT - P, 1.7, 0.15);
  windowGrid(b, M, lf, bays, [5.6], 1.5, 3.0, { trim, hood: 'pediment' });
  windowGrid(b, M, lf, bays, [10.2], 1.3, 1.9, { trim });
  const ub = face('z', -7.7, -1), ue = face('x', W / 2 - 0.3, 1), uw = face('x', -W / 2 + 0.3, -1);
  windowGrid(b, M, ub, bays, [5.6], 1.4, 2.8, { trim, hood: true });
  windowGrid(b, M, ub, bays, [10.2], 1.3, 1.9, { trim });
  for (const f of [ue, uw]) {
    windowGrid(b, M, f, [-5, -1, 3], [5.6], 1.4, 2.8, { trim, hood: true });
    windowGrid(b, M, f, [-5, -1, 3], [10.2], 1.3, 1.9, { trim });
    band(b, trim, f, -7.7, LOGGIA, ENT, 1.3, 0.3); // architrave and frieze round the flanks
  }
  band(b, trim, ub, -W / 2 + 0.3, W / 2 - 0.3, ENT, 1.3, 0.3);

  // The colonnade: paired Corinthian columns on pedestals, 9.1 m from the loggia floor to the entablature
  for (const x of pairs) {
    put(b, trim, [2.1, 0.7, 1.1, x, P, COLZ, SIDES | PY]);
    for (const s of [-1, 1]) column(b, trim, x + s * 0.55, P + 0.7, COLZ, ENT - P - 0.7, 0.33, 8, obj);
  }
  // Entablature: architrave, frieze and cornice across the front (z 6.5..8.1), the cornice slab over the whole block
  put(b, trim, [W, 0.6, 1.5, 0, ENT, 7.35]);
  put(b, trim, [W - 0.1, 0.7, 1.4, 0, ENT + 0.6, 7.3, SIDES]);
  put(b, trim, [W, 0.4, 16.1, 0, ENT + 1.3, 0.05]);
  const COR = ENT + 1.7;
  // Balustrade over the colonnade (pedestals over the pairs, balusters between), broken by the tympanum on the axis
  const pedi = 4.95;
  for (let i = 0; i < pairs.length; i++) {
    const x = pairs[i];
    if (Math.abs(x) < pedi) continue;
    put(b, trim, [1.5, 1.1, 0.9, x, COR, 7.55, 63 & ~NY]);
    if (i < pairs.length - 1 && Math.abs(bays[i]) > pedi) {
      for (const du of spread(-1.0, 1.0, 5)) put(b, trim, [0.16, 0.8, 0.16, bays[i] + du, COR + 0.14, 7.55, SIDES]);
    }
  }
  for (const s of [-1, 1]) {
    const x0 = s * pedi, x1 = s * (W / 2);
    put(b, trim, [Math.abs(x1 - x0), 0.14, 0.7, (x0 + x1) / 2, COR, 7.55, 63 & ~NY]);
    put(b, trim, [Math.abs(x1 - x0), 0.10, 0.8, (x0 + x1) / 2, COR + 0.94, 7.55]); // top rail 6 cm under the pedestal tops
    // Solid attic parapet round the flanks and back
    put(b, trim, [0.4, 1.1, D - 0.9, s * (W / 2 - 0.2), COR, -0.45]);
  }
  put(b, trim, [W - 0.8, 1.1, 0.4, 0, COR, -7.8, 63 & ~(PX | NX)]); // butts the flank parapets' inner faces
  gableSlab(obj, [[-5.6, 0], [5.6, 0], [0, 2.5]], 1.6, trim, 0, COR, 7.26, 'z');
  panel(b, M.sandstone, face('z', 8.06, 1), [[-4.6, 0.25], [4.6, 0.25], [0, 2.0]], 0, COR, 0.03);
  // Copper-clad hipped roof, half hidden by the balustrade
  pitchedRoof(obj, W - 1.8, D - 3.0, RACZYNSKI.top - 15.6, M.copper, 0, 15.6, -0.8, { hip: 0.8 });
  emit(obj, b);

  group.add(obj);
  collider(colliders, -W / 2, W / 2, -D / 2, D / 2, RACZYNSKI.top);
  fitToSite([obj], site('Biblioteka Raczyńskich'), colliders, c0, { height: RACZYNSKI.top });
}

// -------------------------------------------------------------------------------------------------------------------
// Pałac Działyńskich (Stary Rynek 78, 1773–1776): the Baroque-Classicist east front on the Rynek (+x) divided by
// Corinthian pilasters, crowned by a late 18th-century attic whose tympanum carries the Ogończyk arms, flanked by
// 19th-century Roman legionaries, with relief panels of a sacrificial and a triumphal procession, and above it a
// truncated obelisk with the pelican (a reconstruction) between panoplia; the Sala Czerwona spans the full width of
// the first floor (pl.wikipedia "Pałac Działyńskich w Poznaniu"). Seven window axes, the central three in a shallow
// avant-corps, the giant order over the two upper floors and the slate mansard roof are from general knowledge /
// photos. Envelope 49.0 × 19.7 m; the pelican's raised wings are the 22.25 m lidar peak at the east end.
// -------------------------------------------------------------------------------------------------------------------
function buildDzialynski(group, colliders, M) {
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const b = parts();
  const g = parts();
  const W = 49.0, D = 19.7;
  const HD = D / 2;
  const EAVE = 15.8;
  const wall = M.plasterCream;
  const trim = M.plasterWhite;

  // Main block, its walls set in so the cornices stand within the outline
  box(obj, 48.25, EAVE, 19.1, wall, -0.125, 0, 0);
  const ff = face('x', 24.0, 1);
  const fa = face('x', 24.2, 1); // the avant-corps
  const AX = [-7.65, -5.1, -2.55, 0, 2.55, 5.1, 7.65];
  const PIL = [-8.925, -6.375, -3.825, -1.275, 1.275, 3.825, 6.375, 8.925];
  put(b, wall, fbox(ff, 0, 7.7, 4.95, EAVE - 4.95, 0.1, 0.2));
  // Ground floor: rusticated, the arched portal on the axis between stone pilasters
  rusticate(b, trim, ff, -9.55, 9.55, 0, 4.6);
  panel(b, M.wood, ff, archOutline(2.2, 3.7), 0, 0, 0.05);
  for (const s of [-1, 1]) pilaster(b, M.sandstone, ff, s * 1.55, 0, 3.9, 0.5, 0.3);
  band(b, M.sandstone, ff, -2.0, 2.0, 3.9, 0.45, 0.4);
  for (const z of AX) if (z) win(b, M, ff, z, 1.5, 1.1, 1.7, { trim });
  band(b, trim, ff, -9.55, 9.55, 4.6, 0.35, 0.35);
  // Giant Corinthian pilasters through the two upper floors, the Sala Czerwona's tall windows and the second floor's
  for (const z of PIL) {
    const f = Math.abs(z) < 4 ? fa : ff;
    pilaster(b, trim, f, z, 4.95, 9.65, 0.55, 0.22);
    put(b, trim, fbox(f, z, 0.8, 14.6, 0.45, 0.15, 0.3));
  }
  for (const z of AX) {
    const f = Math.abs(z) < 4 ? fa : ff;
    win(b, M, f, z, 5.75, 1.25, 3.3, { trim, hood: Math.abs(z) < 4 ? 'pediment' : true, jambs: true });
    win(b, M, f, z, 10.9, 1.15, 2.2, { trim, jambs: true });
  }
  band(b, trim, ff, -HD, HD, 14.95, 0.55, 0.35);
  band(b, trim, ff, -HD, HD, 15.5, 0.27, 0.5);
  // The attic: piers over the pilasters, relief panels of the two processions, the cornice
  box(obj, 1.0, 2.0, D, wall, 23.6, EAVE, 0);
  const ft = face('x', 24.1, 1);
  for (const z of PIL) pilaster(b, trim, ft, z, EAVE, 2.0, 0.6, 0.2);
  for (const z of [-7.65, -5.1, 5.1, 7.65]) {
    panel(b, M.sandstone, ft, rectOutline(1.8, 1.25), z, 16.15, 0.03);
    for (const du of [-0.55, 0, 0.55]) put(b, M.sandstone, fbox(ft, z + du, 0.28, 16.25, 0.95, 0.08, 0.1));
  }
  band(b, trim, ft, -HD, HD, 17.55, 0.25, 0.35);
  // Tympanum on the attic with the Ogończyk arms in a cartouche; two legionaries beside it
  gableSlab(obj, [[-4.1, 0], [4.1, 0], [0, 2.15]], 0.4, trim, 23.95, 17.8, 0, 'x');
  gableSlab(obj, [[-3.7, 0.1], [3.7, 0.1], [0, 1.85]], 0.4, wall, 24.1, 17.8, 0, 'x');
  const tf = face('x', 24.3, 1);
  panel(b, trim, tf, [[-0.5, 0], [0.5, 0], [0.55, 0.6], [0, 1.05], [-0.55, 0.6]], 0, 17.95, 0.01);
  panel(g, M.gold, tf, rectOutline(0.12, 0.55), 0, 18.0, 0.02); // the Ogończyk arrow: shaft and head
  panel(g, M.gold, tf, [[-0.22, 0], [0.22, 0], [0, 0.45]], 0, 18.4, 0.02);
  for (const s of [-1, 1]) statue(b, M.sandstone, 23.6, 17.8, s * 4.6, 1.7);
  // Truncated obelisk behind the tympanum, flanked by panoplia (trophies of arms)
  put(b, M.sandstone, { ring: [0.85, 0.55, 3.25, 4, 23.4, 17.8, 0], a0: Math.PI / 4 });
  put(b, M.sandstone, [1.3, 0.15, 1.3, 23.4, 21.05, 0]);
  for (const s of [-1, 1]) {
    put(b, M.sandstone, { ring: [0.22, 0.12, 1.0, 5, 23.6, 18.9, s * 1.7] });
    put(b, M.sandstone, [0.1, 0.65, 0.6, 23.6, 19.1, s * 1.7]);
    put(b, M.sandstone, { obox: [0.08, 1.3, 0.08, 23.6, 18.8, s * 1.7, 0], mask: 63 });
  }
  // The gilded pelican on its nest, feeding its young: body, neck bent down to the breast, wings raised to 22.25 m
  const PX0 = 23.4, PY0 = 21.2;
  put(g, M.gold, { ring: [0.5, 0.45, 0.15, 8, PX0, PY0, 0] });
  put(g, M.gold, { ring: [0.28, 0.36, 0.35, 8, PX0, PY0 + 0.15, 0] });
  put(g, M.gold, { ring: [0.36, 0.14, 0.4, 8, PX0, PY0 + 0.5, 0], cap: true });
  put(g, M.gold, { obox: [0.12, 0.42, 0.12, PX0 + 0.12, PY0 + 0.62, 0, 0], mask: 63 });
  put(g, M.gold, [0.32, 0.12, 0.12, PX0 + 0.26, PY0 + 0.6, 0]);
  for (const s of [-1, 1]) {
    const wing = [[PX0 - 0.1, PY0 + 0.45, s * 0.2], [PX0 - 0.35, DZIALYNSKI.top, s * 0.85], [PX0 + 0.15, DZIALYNSKI.top - 0.12, s * 0.95], [PX0 + 0.2, PY0 + 0.45, s * 0.25]];
    put(g, M.gold, { poly: wing, n: [0, 0, s] });
    put(g, M.gold, { poly: wing, n: [0, 0, -s] }); // both sides of the thin wing
    for (const du of [-0.2, 0.2]) put(g, M.gold, { ring: [0.09, 0.05, 0.22, 5, PX0 + du, PY0 + 0.15, s * 0.28], cap: true });
  }
  // Sides (the long walls on the neighbours' party lines and the yard) and the back, three storeys of windows
  const fn = face('z', 9.55, 1), fs = face('z', -9.55, -1), fw = face('x', -24.25, -1);
  for (const f of [fn, fs]) {
    windowGrid(b, M, f, spread(-21.5, 20.5, 12), [1.4, 10.9], 1.1, 1.8, { trim });
    windowGrid(b, M, f, spread(-21.5, 20.5, 12), [5.9], 1.2, 2.9, { trim, hood: true });
    band(b, trim, f, -24.25, 24.0, 4.6, 0.3, 0.2);
    band(b, trim, f, -24.25, 24.0, 15.4, 0.4, 0.25);
  }
  windowGrid(b, M, fw, [-6.4, -3.2, 0, 3.2, 6.4], [1.4, 5.9, 10.9], 1.1, 2.0, { trim });
  band(b, trim, fw, -9.55, 9.55, 15.4, 0.4, 0.25);
  // Slate mansard: a steep lower slope with dormers and a low hipped top, behind the attic
  frustum(b, M.slate, 47.6, D, 44.4, 16.5, 3.2, -0.7, EAVE, 0);
  pitchedRoof(obj, 44.4, 16.5, 1.3, M.slate, -0.7, 19.0, 0, { hip: 0.5 });
  for (const s of [-1, 1]) {
    const rf = face('z', s * HD, s);
    for (const x of spread(-21, 19, 11)) dormer(b, M, rf, x, 16.3, M.slate, { off: -0.4 });
  }
  for (const z of [-5, 0, 5]) dormer(b, M, face('x', -24.5, -1), z, 16.3, M.slate, { off: -0.4 });
  emit(obj, b);
  emit(obj, g);

  group.add(obj);
  collider(colliders, -W / 2, W / 2, -D / 2, D / 2, DZIALYNSKI.top);
  fitToSite([obj], site('Pałac Działyńskich'), colliders, c0, { height: DZIALYNSKI.top });
}

// -------------------------------------------------------------------------------------------------------------------
// Hotel Bazar (Ernst Steudener, 1838–1842; the neo-Baroque wing by Roger Sławski, 1898–1899): the neoclassical
// Paderewskiego front with a pilastered portico raised to the roof and crowned by a triangular tympanum between two
// square towers (pl.wikipedia "Hotel Bazar w Poznaniu"). Here the north wing (-z) carries that front; the lidar's
// 24.4 m corner rotunda with its copper dome stands at the north-east corner. The west wing front is the richer
// neo-Baroque elevation with a curved gable; four storeys, shop windows on the ground floor and the slate mansard with
// dormers are from general knowledge / photos. Envelope 73.0 × 39.9 m.
// -------------------------------------------------------------------------------------------------------------------
function buildBazar(group, colliders, M) {
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const wall = M.plasterCream;
  const trim = M.plasterWhite;
  const EAVE = 18.3;
  const SILLS = [5.9, 10.3, 14.4];
  const rotX = 32.05, rotZ = -15.8, rotR = 5.0; // walls; the cornice ring reaches the outline's 5.4 m

  // --- North wing (Paderewskiego front, -z) ---
  {
    const b = parts();
    box(obj, 70.7, EAVE, 14.0, wall, 0.2, 0, -12.3);
    const fN = face('z', -19.3, -1);
    rusticate(b, trim, fN, -35.15, 26.6, 0, 5.0);
    band(b, trim, fN, -35.15, 26.6, 5.0, 0.35, 0.3);
    band(b, trim, fN, -35.15, 26.6, 9.6, 0.2, 0.2);
    for (const [u0, u1] of [[-35.15, -7.0], [7.0, 26.6]]) band(b, trim, fN, u0, u1, 17.6, 0.7, 0.6);
    const left = spread(-33.0, -9.6, 8), right = spread(10.6, 24.4, 5);
    for (const x of [...left, ...right]) {
      win(b, M, fN, x, 0.5, 2.3, 3.4, { trim, sill: false, hood: true, glassOff: 0.08 });
      win(b, M, fN, x, SILLS[0], 1.4, 2.5, { trim, hood: true });
      win(b, M, fN, x, SILLS[1], 1.3, 2.2, { trim });
      win(b, M, fN, x, SILLS[2], 1.2, 1.8, { trim });
    }
    // The portico raised to the roof: four giant pilasters, entablature and tympanum
    put(b, wall, fbox(fN, 0, 14.0, 0, EAVE, 0.3, 0.6));
    const fP = face('z', -19.9, -1);
    for (const x of [-6.3, -2.1, 2.1, 6.3]) {
      pilaster(b, trim, fP, x, 5.0, 11.6, 0.8, 0.3); // the capital block below the cornice carries the top
      put(b, trim, fbox(fP, x, 1.1, 16.6, 0.4, 0.2, 0.4));
    }
    band(b, trim, fP, -7.0, 7.0, 17.0, 0.8, 0.5);
    gableSlab(obj, [[-7.2, 0], [7.2, 0], [0, 1.7]], 0.8, trim, 0, EAVE + 0.02, -19.6, 'z');
    panel(b, wall, face('z', -20.0, -1), [[-6.2, 0.25], [6.2, 0.25], [0, 1.4]], 0, EAVE + 0.02, 0.05);
    panel(b, M.wood, fP, archOutline(2.6, 4.0), 0, 0, 0.03);
    for (const x of [-4.2, 4.2]) win(b, M, fP, x, 0.8, 1.6, 3.0, { trim, shape: 'arch' });
    for (const x of [-4.2, 0, 4.2]) {
      win(b, M, fP, x, SILLS[0], 1.6, 3.0, { trim, shape: 'arch', jambs: true });
      win(b, M, fP, x, SILLS[1], 1.4, 2.2, { trim, hood: true });
      win(b, M, fP, x, SILLS[2], 1.3, 1.8, { trim });
    }
    // The two square towers beside the tympanum, with pyramid caps
    for (const s of [-1, 1]) {
      box(obj, 3.6, 1.3, 3.6, wall, s * 9.2, EAVE, -17.5);
      for (const f of [face('z', -19.3, -1), face('x', s * 9.2 + s * 1.8, s)]) {
        const u = f.axis === 'z' ? s * 9.2 : -17.5;
        win(b, M, f, u, EAVE + 0.2, 0.9, 0.8, { trim, shape: 'arch', sill: false });
      }
      band(b, trim, face('z', -19.3, -1), s * 9.2 - 1.8, s * 9.2 + 1.8, EAVE + 1.0, 0.3, 0.25);
      pitchedRoof(obj, 3.9, 3.9, 0.8, M.copper, s * 9.2, EAVE + 1.3, -17.5, { hip: 1 });
    }
    // Courtyard and east-end walls: plain windows
    const fC = face('z', -5.3, 1);
    windowGrid(b, M, fC, spread(4, 24, 5), SILLS, 1.2, 2.0, { trim });
    windowGrid(b, M, face('x', 35.55, 1), [-7.8], [1.2, ...SILLS], 1.2, 2.0, { trim });
    // Slate mansard (lower slope with dormers, low top) up to the rotunda; a flat terrace behind it
    frustum(b, M.slate, 63.1, 14.0, 60.7, 11.6, 2.3, -4.0, EAVE, -12.3, false);
    for (const x of [...left, ...right].filter((_, i) => i % 2 === 0)) dormer(b, M, face('z', -19.3, -1), x, EAVE + 0.25, M.slate, { off: -0.45, glassOff: 0.05 });
    emit(obj, b);
    pitchedRoof(obj, 60.7, 11.6, 0.7, M.slate, -4.0, 20.6, -12.3, { hip: 0.5 });
  }

  // --- West wing (the neo-Baroque front, -x) and its south end ---
  {
    const b = parts();
    box(obj, 35.6, EAVE, 23.6, wall, -17.35, 0, 6.5);
    const fW = face('x', -35.15, -1);
    const bays = spread(-17.0, 17.0, 11);
    rusticate(b, trim, fW, -19.3, 18.3, 0, 5.0);
    band(b, trim, fW, -19.3, 18.3, 5.0, 0.35, 0.4);
    // The cornice stops either side of the risalit, whose own band (same front plane) fills the span between
    band(b, trim, fW, -19.3, -5.2, 17.6, 0.7, 0.4);
    band(b, trim, fW, 5.2, 18.3, 17.6, 0.7, 0.4);
    // The central risalit (three bays) with pilasters, pedimented windows and a curved gable over the cornice
    put(b, wall, fbox(fW, 0, 10.8, 5.0, 12.6, 0.05, 0.1, 63 & ~NY));
    const fR = face('x', -35.25, -1);
    for (const z of [-5.2, -1.7, 1.7, 5.2]) pilaster(b, trim, fR, z, 5.35, 12.25, 0.55, 0.3);
    for (const z of bays) {
      const f = Math.abs(z) < 4 ? fR : fW;
      win(b, M, f, z, 0.5, 2.2, 3.3, { trim, sill: false, hood: true, glassOff: 0.08 });
      win(b, M, f, z, SILLS[0], 1.3, 2.5, { trim, hood: 'pediment', jambs: Math.abs(z) < 4 });
      win(b, M, f, z, SILLS[1], 1.2, 2.2, { trim, hood: Math.abs(z) < 4 });
      win(b, M, f, z, SILLS[2], 1.1, 1.7, { trim });
    }
    gableSlab(obj, curvedGable(10.4, 4.4, 1.8, 3.0), 0.5, wall, -35.2, EAVE + 0.02, 0, 'x');
    panel(b, M.glassLit, face('x', -35.45, -1), discOutline(0.6), 0, EAVE + 0.92, 0.05);
    band(b, trim, fR, -5.2, 5.2, 17.6, 0.7, 0.3);
    // South end (z 18.3) and courtyard side (x 0.45): plain windows over shop fronts
    const fS = face('z', 18.3, 1);
    const sb = spread(-33.0, -2.0, 9);
    rusticate(b, trim, fS, -35.15, 0.45, 0, 5.0);
    band(b, trim, fS, -35.15, 0.45, 17.6, 0.7, 0.4);
    for (const x of sb) {
      win(b, M, fS, x, 0.5, 2.0, 3.2, { trim, sill: false, hood: true, glassOff: 0.08 });
      for (const v of SILLS) win(b, M, fS, x, v, 1.2, 2.1, { trim });
    }
    windowGrid(b, M, face('x', 0.45, 1), spread(-1.0, 15.0, 4), SILLS, 1.2, 2.0, { trim });
    frustum(b, M.slate, 36.0, 24.0, 33.6, 21.6, 2.3, -17.55, EAVE, 6.7, false);
    for (const z of spread(-1.5, 15.5, 5)) if (Math.abs(z) > 3) dormer(b, M, face('x', -35.55, -1), z, EAVE + 0.25, M.slate, { off: -0.45, glassOff: 0.05 });
    emit(obj, b);
    // GUGiK orthophoto: the west mansard ridge follows Marcinkowskiego (local z), despite this cap's wider x span.
    pitchedRoof(obj, 33.6, 21.6, 0.7, M.slate, -17.55, 20.6, 6.7, { ridge: 'z', hip: 0.5 });
  }

  // --- Corner rotunda (north-east): pilastered storeys, a windowed drum and the copper dome with its lantern ---
  {
    const b = parts();
    put(b, wall, { ring: [rotR, rotR, EAVE, 16, rotX, 0, rotZ] });
    put(b, trim, { ring: [rotR + 0.05, rotR + 0.05, 5.0, 16, rotX, 0, rotZ] });
    put(b, trim, { ring: [rotR + 0.2, rotR + 0.2, 0.35, 16, rotX, 5.0, rotZ] });
    put(b, trim, { ring: [rotR + 0.4, rotR + 0.4, 0.74, 16, rotX, 17.6, rotZ], cap: true });
    // The street arc runs from the east front round to the north front (a 0.9..3.8 rad from +z towards +x)
    const as = spread(0.95, 3.75, 8);
    for (let i = 0; i < as.length; i++) {
      const f = rface(rotX, rotZ, rotR, as[i]);
      win(b, M, f, 0, 0.6, 1.4, 3.2, { trim, shape: 'arch', sill: false, glassOff: 0.12 });
      win(b, M, f, 0, SILLS[0], 1.2, 2.5, { trim, hood: true });
      win(b, M, f, 0, SILLS[1], 1.1, 2.2, { trim });
      win(b, M, f, 0, SILLS[2], 1.0, 1.8, { trim });
      if (i) pilaster(b, trim, rface(rotX, rotZ, rotR, (as[i] + as[i - 1]) / 2), 0, 5.35, 12.25, 0.45, 0.16);
    }
    put(b, wall, { ring: [4.7, 4.7, 2.5, 16, rotX, EAVE, rotZ] });
    ringPanes(b, M.glass, rotX, rotZ, 4.7, spread(0, Math.PI * 1.75, 8), EAVE + 0.7, 0.8, 1.2, 'arch');
    put(b, trim, { ring: [4.9, 4.9, 0.3, 16, rotX, EAVE + 2.2, rotZ] });
    put(b, trim, { ring: [0.65, 0.6, 0.5, 8, rotX, 23.5, rotZ] });
    ringPanes(b, M.glass, rotX, rotZ, 0.6, spread(0, Math.PI * 1.5, 4), 23.55, 0.3, 0.38);
    emit(obj, b);
    lathe(obj, [[4.85, 0], [4.8, 0.6], [4.4, 1.4], [3.5, 2.1], [2.2, 2.55], [0.7, 2.7]], 16, M.copper, rotX, 20.8, rotZ);
    lathe(obj, [[0.78, 0], [0.55, 0.14], [0.12, 0.3], [0.04, BAZAR.top - 24.0]], 8, M.copper, rotX, 24.0, rotZ);
  }

  group.add(obj);
  collider(colliders, -35.55, 35.55, -19.3, -5.3, BAZAR.top);
  collider(colliders, -35.5, 0.4, -5.3, 18.7, 21.3);
  fitToSite([obj], site('Hotel Bazar'), colliders, c0, { height: BAZAR.top });
}

// -------------------------------------------------------------------------------------------------------------------
// Muzeum Narodowe: the main building, built for the Kaiser-Friedrich-Museum to Karl Hinckeldeyn's design (opened 1904;
// mosaics by Zbigniew Bednarowicz added to the main front in the 1970s), and the long new Galeria Malarstwa i Rzeźby
// wing opened in 2001, nicknamed "jamnik" for its controversial shape (pl.wikipedia "Muzeum Narodowe w Poznaniu").
// The old building (south, +z) is modelled with its main front to al. Marcinkowskiego (-x): granite rusticated ground
// floor, engaged Ionic columns on the central avant-corps, and the high central hall pavilion whose copper roof is the
// 26.0 m lidar peak; the new wing (north) is a low stone-clad block with a glazed foyer band and a glass roof light.
// Column count, bays and the new wing's cladding are from general knowledge / photos. Envelope 63.4 × 142.0 m.
// -------------------------------------------------------------------------------------------------------------------
function buildMuzeum(group, colliders, M) {
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const stone = M.sandstone;
  const trim = M.plasterWhite;
  const Z0 = 27.2, Z1 = 70.6, ZC = (Z0 + Z1) / 2;

  // --- The old building ---
  {
    const b = parts();
    box(obj, 62.4, 5.5, Z1 - Z0, M.granite, 0, 0, ZC);
    box(obj, 62.4, 10.5, Z1 - Z0, stone, 0, 5.5, ZC);
    const fW = face('x', -31.2, -1), fE = face('x', 31.2, 1), fS = face('z', Z1, 1), fN = face('z', Z0, -1);
    for (const [f, u0, u1, dn] of [[fW, Z0, Z1, 0.5], [fE, Z0, Z1, 0.5], [fS, -31.2, 31.2, 0.4], [fN, -31.2, 31.2, 0.4]]) {
      rusticate(b, M.stoneGrey, f, u0, u1, 0, 5.5);
      if (f === fW) {
        for (const [a0, a1] of [[Z0, 37.0], [59.0, Z1]]) band(b, trim, f, a0, a1, 5.5, 0.35, 0.26, SIDES | PY);
      } else {
        band(b, trim, f, u0, u1, 5.5, 0.35, 0.3, 63 & ~NY);
      }
      band(b, trim, f, u0, u1, 15.4, 0.6, dn);
    }
    // Main front: the avant-corps (z 37..59) with six engaged Ionic columns, three portals with mosaic lunettes
    put(b, stone, fbox(fW, 48, 22, 5.5, 9.86, 0.15, 0.3, 63 & ~NY));
    const fA = face('x', -31.5, -1);
    const cols = spread(38.8, 57.2, 6);
    for (const z of cols) column(b, trim, -31.1, 5.5, z, 9.9, 0.38, 10);
    for (let i = 0; i < 5; i++) {
      const z = (cols[i] + cols[i + 1]) / 2;
      win(b, M, fA, z, 6.6, 1.6, 4.2, { trim, shape: 'arch', sill: false, jambs: true });
      win(b, M, fA, z, 12.6, 1.3, 1.6, { trim, sill: false });
    }
    for (const z of [44.4, 48.0, 51.6]) {
      panel(b, M.wood, fA, archOutline(2.4, 3.6), z, 0, 0.03);
      panel(b, M.plasterOchre, fA, [[-1.2, 0], [1.2, 0], [0.85, 0.85], [0, 1.2], [-0.85, 0.85]], z, 3.7, 0.04);
      panel(b, M.copper, fA, [[-0.6, 0.15], [0.6, 0.15], [0.42, 0.6], [0, 0.78], [-0.42, 0.6]], z, 3.7, 0.05);
    }
    put(b, M.granite, fbox(fW, 48, 13.5, 0, 5.5, 0.15, 0.3));
    for (const z of [...spread(29.6, 35.2, 3), ...spread(61.0, 68.2, 3)]) {
      win(b, M, fW, z, 1.6, 1.4, 2.4, { trim: M.stoneGrey, shape: 'arch', sill: false });
      win(b, M, fW, z, 6.6, 1.5, 3.6, { trim, hood: 'pediment', jambs: true });
      win(b, M, fW, z, 12.6, 1.3, 1.6, { trim });
    }
    // South front: thirteen bays between pilasters; the east side plainer
    const sb = spread(-28, 28, 13);
    for (let i = 0; i < sb.length; i++) {
      win(b, M, fS, sb[i], 1.6, 1.4, 2.4, { trim: M.stoneGrey, shape: 'arch', sill: false });
      win(b, M, fS, sb[i], 6.6, 1.5, 3.6, { trim, hood: i % 2 ? true : 'pediment', jambs: true });
      win(b, M, fS, sb[i], 12.6, 1.3, 1.6, { trim });
      if (i) pilaster(b, trim, fS, (sb[i] + sb[i - 1]) / 2, 5.85, 9.55, 0.6, 0.2);
    }
    windowGrid(b, M, fE, spread(30, 68, 9), [1.6, 6.6, 12.6], 1.3, 2.2, { trim });
    // The central hall pavilion over the avant-corps: lunette windows, cornice, copper gabled roof (26.0 m)
    box(obj, 20, 7.5, 12, stone, -17, 16, 48);
    for (const [f, us] of [[face('x', -27, -1), [44, 48, 52]], [face('x', -7, 1), [44, 48, 52]], [face('z', 42, -1), [-21, -13]], [face('z', 54, 1), [-21, -13]]]) {
      for (const u of us) win(b, M, f, u, 18.2, 2.4, 3.4, { trim, shape: 'arch' });
      const span = f.axis === 'x' ? [42, 54] : [-27, -7];
      band(b, trim, f, span[0], span[1], 22.9, 0.6, 0.35);
    }
    for (const z of [41.85, 54.15]) gableSlab(obj, [[-10.0, 0], [10.0, 0], [0, 2.5]], 0.3, trim, -17, 23.5, z, 'z');
    pitchedRoof(obj, 62.4, Z1 - Z0, 5.0, M.zinc, 0, 16, ZC, { hip: 0.4 });
    emit(obj, b);
    pitchedRoof(obj, 20.0, 12.0, MUZEUM.top - 23.5, M.copper, -17.0, 23.5, 48.0, { ridge: 'z', hip: 0 });
  }

  // --- The 2001 wing: long and low, stone-clad, glazed at the foot, with a glass roof light along its spine ---
  {
    const b = parts();
    const Y = 15.0;
    box(obj, 50, Y, 95.85, M.concrete, -1, 0, -22.925);
    const fW = face('x', -26, -1), fE = face('x', 24, 1), fN = face('z', -70.85, -1);
    for (const [f, u0, u1] of [[fW, -70.85, 25], [fE, -70.85, 25], [fN, -26, 24]]) {
      band(b, M.stoneGrey, f, u0, u1, Y - 0.3, 0.3, 0.15);
      band(b, M.stoneGrey, f, u0, u1, 4.4, 0.25, 0.1);
    }
    for (const f of [fW, fE]) {
      panel(b, M.glass, f, rectOutline(88, 3.4), -24, 0.6);
      for (const z of spread(-68, 20, 16)) put(b, M.darkMetal, fbox(f, z, 0.16, 0.6, 3.4, 0.06, 0.12));
      for (const z of spread(-60, 12, 7)) panel(b, M.glassLit, f, rectOutline(0.9, 7.5), z, 6.0);
    }
    panel(b, M.glassLit, fN, rectOutline(16, 10), -1, 1.0);
    // Glazed link to the old building
    box(obj, 20, 9, 2.6, M.glass, 0, 0, 26.1);
    emit(obj, b);
    pitchedRoof(obj, 14, 90, 2.5, M.glass, -1, Y, -23, { ridge: 'z', hip: 0 });
  }

  group.add(obj);
  collider(colliders, -31.7, 31.7, 27.0, 71.0, MUZEUM.top);
  collider(colliders, -26.0, 24.0, -71.0, 27.0, 17.5);
  fitToSite([obj], site('Muzeum Narodowe'), colliders, c0, { height: MUZEUM.top });
}

// Letters for the Teatr Polski frieze, 3 × 5 cells, top row first ("NARÓD SOBIE"); Ó carries an accent cell above
const GLYPHS = {
  N: ['101', '111', '111', '111', '101'],
  A: ['010', '101', '111', '101', '101'],
  R: ['110', '101', '110', '101', '101'],
  Ó: ['010', '101', '101', '101', '010'],
  D: ['110', '101', '101', '101', '110'],
  S: ['011', '100', '010', '001', '110'],
  O: ['010', '101', '101', '101', '010'],
  B: ['110', '101', '110', '101', '110'],
  I: ['111', '010', '010', '010', '111'],
  E: ['111', '100', '110', '100', '111']
};
// A line of text as flat cells on a face, centred on u, its base at v: every run of filled cells in a glyph row is one
// quad (2 triangles)
function inscription(b, material, f, text, u, v, cell, off) {
  const adv = cell * 4;
  let x = u - (text.length * adv - cell) / 2;
  for (const ch of text) {
    const rows = GLYPHS[ch];
    if (rows) {
      rows.forEach((row, r) => {
        const top = v + (5 - r) * cell;
        let c = 0;
        while (c < 3) {
          if (row[c] !== '1') { c++; continue; }
          let e = c;
          while (e < 3 && row[e] === '1') e++;
          panel(b, material, f, [[0, -cell], [(e - c) * cell, -cell], [(e - c) * cell, 0], [0, 0]], x + c * cell, top, off);
          c = e;
        }
      });
      if (ch === 'Ó') panel(b, material, f, [[0, 0], [cell, 0], [cell * 1.4, cell], [cell * 0.4, cell]], x + cell * 1.3, v + 5.3 * cell, off);
    }
    x += adv;
  }
}

// -------------------------------------------------------------------------------------------------------------------
// Teatr Polski (Stanisław Hebanowski, 1873–1875, Italian Renaissance; built with public donations, hence "NARÓD
// SOBIE" — "the nation to itself"; the entrance vestibule with the box offices added by Stefan Cybichowski in 1929;
// it stood in the yard behind a tenement on ul. 27 Grudnia until the tenement was demolished: pl.wikipedia "Teatr
// Polski w Poznaniu"). The front (+z) shows the 1929 vestibule with a terrace, the six-column piano nobile over it with
// arched windows, the frieze inscription, an attic storey and the pediment with statues; behind are the foyer and the
// high stage house (fly tower ridge 23.9 m). Column order, statues and the letters' bronze finish are from general
// knowledge / photos. Envelope 27.3 × 41.8 m.
// -------------------------------------------------------------------------------------------------------------------
function buildTeatrPolski(group, colliders, M) {
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const b = parts();
  const wall = M.plasterCream;
  const trim = M.plasterWhite;
  const FZ = 17.5; // the front wall
  const EAVE = 15.0;

  // Foyer block and the 1929 vestibule
  box(obj, 26.8, EAVE, FZ - 2, wall, 0, 0, (FZ + 2) / 2);
  box(obj, 18, 5.4, 4.0, trim, 0, 0, FZ + 2);
  const fv = face('z', FZ + 4, 1);
  band(b, M.sandstone, fv, -9, 9, 4.9, 0.5, 0.25);
  for (const x of [-4.5, 0, 4.5]) {
    panel(b, M.wood, fv, rectOutline(1.8, 2.8), x, 0, 0.03);
    panel(b, M.glassLit, fv, rectOutline(1.8, 0.9), x, 3.0, 0.03);
    for (const s of [-1, 1]) pilaster(b, M.sandstone, fv, x + s * 1.2, 0, 4.9, 0.45, 0.2);
  }
  for (const x of [-7.6, 7.6]) win(b, M, fv, x, 1.0, 1.4, 2.4, { trim: M.sandstone });
  for (const s of [-1, 1]) win(b, M, face('x', s * 9, s), FZ + 2, 1.0, 1.4, 2.4, { trim: M.sandstone });
  // Terrace balustrade on the vestibule roof
  for (const x of spread(-8.8, 8.8, 15)) put(b, trim, [0.18, 0.8, 0.18, x, 5.4, FZ + 3.75, SIDES]);
  put(b, trim, [18, 0.14, 0.32, 0, 6.2, FZ + 3.75]);

  // Piano nobile: six Corinthian half-columns with arched windows between, the frieze with the inscription
  const ff = face('z', FZ, 1);
  const cols = spread(-7.5, 7.5, 6);
  for (const x of cols) column(b, trim, x, 5.4, FZ + 0.12, 5.8, 0.4, 10);
  for (let i = 0; i < 5; i++) win(b, M, ff, (cols[i] + cols[i + 1]) / 2, 6.6, 1.5, 3.6, { trim, shape: 'arch', jambs: true });
  band(b, trim, ff, -9.3, 9.3, 11.2, 0.4, 0.6);
  band(b, wall, ff, -9.3, 9.3, 11.6, 0.75, 0.5);
  inscription(b, M.bronze, ff, 'NARÓD SOBIE', 0, 11.72, 0.1, 0.52);
  band(b, trim, ff, -9.6, 9.6, 12.35, 0.3, 0.7);
  // Attic storey with small windows over the bays, the cornice, the pediment and its statues
  for (const x of cols) pilaster(b, trim, ff, x, 12.65, 2.35, 0.6, 0.2);
  for (let i = 0; i < 5; i++) win(b, M, ff, (cols[i] + cols[i + 1]) / 2, 13.2, 1.0, 1.0, { trim });
  band(b, trim, ff, -13.4, 13.4, EAVE - 0.4, 0.4, 0.5);
  gableSlab(obj, [[-9.6, 0], [9.6, 0], [0, 3.4]], 1.0, trim, 0, EAVE, FZ - 0.2, 'z');
  panel(b, wall, face('z', FZ + 0.3, 1), [[-8.6, 0.3], [8.6, 0.3], [0, 2.9]], 0, EAVE, 0.01);
  statue(b, M.sandstone, 0, EAVE + 3.4, FZ, 1.8);
  for (const s of [-1, 1]) statue(b, M.sandstone, s * 9.0, EAVE, FZ - 0.1, 1.8);
  // Side bays of the front and the ground floor beside the vestibule
  for (const x of [-11.4, 11.4]) {
    win(b, M, ff, x, 1.4, 1.3, 2.2, { trim });
    win(b, M, ff, x, 6.6, 1.4, 3.0, { trim, shape: 'arch', hood: false, jambs: true });
    win(b, M, ff, x, 13.2, 1.0, 1.0, { trim });
  }
  rusticate(b, trim, ff, -13.4, -9.0, 0, 5.4);
  rusticate(b, trim, ff, 9.0, 13.4, 0, 5.4);
  band(b, trim, ff, -13.4, 13.4, 5.4, 0.3, 0.3);
  for (const s of [-1, 1]) {
    const f = face('x', s * 13.4, s);
    windowGrid(b, M, f, [5.0, 9.0, 13.0], [1.4, 6.6], 1.2, 2.4, { trim });
    band(b, trim, f, 2, FZ, EAVE - 0.4, 0.4, 0.2);
    band(b, trim, f, 2, FZ, 5.4, 0.3, 0.2);
  }
  pitchedRoof(obj, 26.9, FZ - 2, 17.2 - EAVE, M.zinc, 0, EAVE, (FZ + 2) / 2, { hip: 0.6 });

  // Auditorium and stage house: lesenes, tall arched windows, cornice, and the fly tower's slate roof (23.9 m)
  box(obj, 24, 18.5, 21.6, wall, 0, 0, -8.8);
  for (const s of [-1, 1]) {
    const f = face('x', s * 12, s);
    for (const z of [-17.5, -13.1, -8.7, -4.3, 0.1]) pilaster(b, trim, f, z, 0, 18.0, 0.7, 0.2);
    for (const z of [-15.3, -10.9, -6.5, -2.1]) {
      win(b, M, f, z, 8.6, 1.6, 3.6, { trim, shape: 'arch' });
      win(b, M, f, z, 2.0, 1.2, 1.8, { trim });
    }
    band(b, trim, f, -19.6, 2, 18.0, 0.5, 0.25);
  }
  const fr = face('z', -19.6, -1);
  panel(b, M.darkMetal, fr, rectOutline(3.2, 5.0), 0, 0, 0.03);
  windowGrid(b, M, fr, [-6, 6], [3, 10], 1.2, 1.8, { trim });
  band(b, trim, fr, -12, 12, 18.0, 0.5, 0.4);
  emit(obj, b);
  pitchedRoof(obj, 24, 21.6, TEATR_PL.top - 18.5, M.slate, 0, 18.5, -8.8, { hip: 0.35 });

  group.add(obj);
  collider(colliders, -13.65, 13.65, -20.05, 20.05, TEATR_PL.top);
  fitToSite([obj], site('Teatr Polski'), colliders, c0, { height: TEATR_PL.top });
}

// -------------------------------------------------------------------------------------------------------------------
// Collegium Maius (1908–1910, built for the Prussian Settlement Commission; neo-Baroque with neoclassical elements):
// a semicircular risalit on the main axis crowned by the dome (today lower and stockier than the original, with other
// window openings; the drum's six figures were removed in 1945), and a main hall under a glazed roof (pl.wikipedia
// "Collegium Maius w Poznaniu"). Here the risalit faces ul. Fredry (+z) with giant engaged columns round it, the drum
// stands on the avant-corps behind it, and the dome's lantern is the 36.4 m lidar peak; the three-storey wings, corner
// gables and tiled roofs are from general knowledge / photos. Envelope 90.4 × 61.0 m.
// -------------------------------------------------------------------------------------------------------------------
function buildMaius(group, colliders, M) {
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const wall = M.plasterCream;
  const trim = M.sandstone;
  const EAVE = 16.5;
  const SILL = [1.6, 6.4, 11.6];
  // Three storeys over a rusticated ground floor; `rich` fronts get pedimented, jambed first-floor windows
  const storeys = (b, f, u0, u1, us, rich = true) => {
    rusticate(b, M.stoneGrey, f, u0, u1, 0, 5.5);
    band(b, trim, f, u0, u1, 5.5, 0.35, 0.3);
    band(b, trim, f, u0, u1, 15.9, 0.6, 0.3);
    for (const u of us) {
      win(b, M, f, u, SILL[0], 1.4, 2.4, { trim: M.stoneGrey, sill: false, glassOff: 0.08 });
      win(b, M, f, u, SILL[1], 1.5, 3.0, { trim, hood: rich ? 'pediment' : true, jambs: rich });
      win(b, M, f, u, SILL[2], 1.4, 2.6, { trim, hood: rich });
    }
  };

  // --- South wing on Fredry, the corner pavilions and the side wings ---
  {
    const b = parts();
    // Two halves either side of the avant-corps (x ±15), so the risalit stands free on Fredry
    for (const s of [-1, 1]) box(obj, 29.9, EAVE, 25.7, wall, s * 29.95, 0, 9.85);
    const fS = face('z', 22.7, 1);
    const left = spread(-35.0, -17.5, 6);
    storeys(b, fS, -44.9, -15, left);
    storeys(b, fS, 15, 44.9, left.map((x) => -x));
    for (const s of [-1, 1]) {
      // Corner pavilions: pilasters, windows and a curved gable over the eaves
      for (const x of [38.2, 44.6]) pilaster(b, trim, fS, s * x, 5.85, 10.05, 0.7, 0.28);
      win(b, M, fS, s * 41.4, SILL[1], 1.6, 3.2, { trim, hood: 'pediment', jambs: true });
      win(b, M, fS, s * 41.4, SILL[2], 1.5, 2.6, { trim, hood: true });
      win(b, M, fS, s * 41.4, SILL[0], 1.4, 2.4, { trim: M.stoneGrey, glassOff: 0.08 });
      gableSlab(obj, curvedGable(7.4, 3.0, 2.4, 5.0), 0.5, wall, s * 41.4, EAVE, 22.45, 'z');
      panel(b, M.glassLit, face('z', 22.7, 1), discOutline(0.6), s * 41.4, EAVE + 2.2, 0.05);
      // Side wing outer fronts and their north ends
      const fx = face('x', s * 44.9, s);
      storeys(b, fx, -36.7, 22.7, spread(-33.5, 19.5, 8), false);
      storeys(b, face('z', -36.7, -1), s * 21.2, s * 44.9, spread(s * 25.0, s * 41.0, 3), false);
    }
    for (const x of spread(-36, 36, 10)) if (Math.abs(x) > 16) dormer(b, M, face('z', 23, 1), x, EAVE + 0.4, M.tileRed, { off: -0.8, wall, glassOff: 0.05 });
    emit(obj, b);
    for (const s of [-1, 1]) pitchedRoof(obj, 30.2, 26.0, 6.5, M.tileRed, s * 30.1, EAVE, 10.0, { hip: 0.3 });
    for (const s of [-1, 1]) {
      // z -36.7..-3: the south wing box already carries the wall's outer face from z -3 on, so the two never overlap
      box(obj, 23.7, EAVE, 33.7, wall, s * 33.05, 0, -19.85);
      // GUGiK orthophoto: both side-wing ridges run front-to-back, perpendicular to Fredry (local z).
      pitchedRoof(obj, 24.0, 46.0, 6.5, M.tileRed, s * 33.2, EAVE, -14.0, { ridge: 'z', hip: 0.5 });
    }
  }

  // --- Main hall in the courtyard under its glazed roof ---
  {
    const b = parts();
    box(obj, 30, 14, 24, wall, 0, 0, -15);
    for (const s of [-1, 1]) windowGrid(b, M, face('x', s * 15, s), spread(-24, -6, 4), [3.0, 8.5], 1.6, 3.2, { trim, shape: 'arch' });
    band(b, trim, face('z', -27, -1), -15, 15, 13.4, 0.6, 0.3);
    emit(obj, b);
    // GUGiK ortho (~13 × 17 m) and GEOPOZ obliques: a narrow glazed gable above flat roofs, not the curved
    // interior ceiling. See the 2026-11-13 hall-roof record; the unmeasured 14 m eaves / 3.5 m rise stay as before.
    // The deck overlaps the wall top and the slope feet by 5 cm and stands 5 cm in from the wall faces, so it shares no
    // plane with them.
    box(obj, 29.9, 0.1, 23.9, M.slate, 0, 13.95, -15);
    pitchedRoof(obj, 13, 17, 3.5, M.glass, 0, 14, -15, { ridge: 'z' });
  }

  // --- The semicircular risalit, the avant-corps behind it, the drum, dome and lantern ---
  {
    const b = parts();
    const RZ = 15, RR = 8.5;
    box(obj, 30, 21, 18, wall, 0, 0, 6);
    const half = { a0: -Math.PI / 2, sweep: Math.PI };
    put(b, M.stoneGrey, { ring: [9.0, 9.0, 1.2, 16, 0, 0, RZ], ...half, cap: true });
    put(b, wall, { ring: [RR, RR, 21, 16, 0, 0, RZ], ...half });
    put(b, trim, { ring: [9.0, 9.0, 1.5, 16, 0, 19.5, RZ], ...half, cap: true });
    put(b, trim, { ring: [8.8, 8.8, 0.9, 16, 0, 21.0, RZ], ...half });
    put(b, trim, { ring: [RR + 0.05, RR + 0.05, 5.5, 16, 0, 0, RZ], ...half });
    const colA = spread(-1.2, 1.2, 6);
    for (const a of colA) column(b, trim, 8.65 * Math.sin(a), 1.2, RZ + 8.65 * Math.cos(a), 18.3, 0.42);
    const winA = [-1.44, ...colA.slice(1).map((a, i) => (a + colA[i]) / 2), 1.44];
    for (const a of winA) {
      const f = rface(0, RZ, RR, a);
      if (Math.abs(a) < 0.01) panel(b, M.wood, f, archOutline(2.6, 3.6), 0, 1.2, 0.1);
      else win(b, M, f, 0, 2.0, 1.4, 2.4, { trim: M.stoneGrey, shape: 'arch', glassOff: 0.12 });
      win(b, M, f, 0, 6.6, 1.7, 4.4, { trim, shape: 'arch' });
      win(b, M, f, 0, 13.0, 1.5, 2.4, { trim, hood: true });
    }
    // Avant-corps flanks either side of the risalit
    const fS = face('z', 15, 1);
    for (const s of [-1, 1]) {
      for (const x of [s * 11.0, s * 13.6]) {
        win(b, M, fS, x, SILL[1], 1.5, 3.0, { trim, hood: 'pediment', jambs: true });
        win(b, M, fS, x, SILL[2], 1.4, 2.6, { trim, hood: true });
        win(b, M, fS, x, SILL[0], 1.4, 2.4, { trim: M.stoneGrey, sill: false, glassOff: 0.08 });
      }
      rusticate(b, M.stoneGrey, fS, s * 9, s * 15, 0, 5.5);
      pilaster(b, trim, fS, s * 14.6, 0, 20.4, 0.8, 0.35);
    }
    band(b, trim, fS, -15, 15, 20.4, 0.55, 0.4); // 5 cm under the risalit cap's top (y = 21)
    // Octagonal drum (5.5 m) with a window on every face and pilasters at the corners
    const DZ = 10;
    put(b, wall, { ring: [8.4, 8.4, 5.5, 8, 0, 21, DZ] });
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) * Math.PI) / 4;
      win(b, M, rface(0, DZ, 8.4 * Math.cos(Math.PI / 8), a), 0, 22.3, 1.4, 2.6, { trim, shape: 'arch' });
      pilaster(b, trim, rface(0, DZ, 8.4, (i * Math.PI) / 4), 0, 21, 5.1, 0.7, 0.2);
    }
    put(b, trim, { ring: [8.9, 8.9, 0.4, 8, 0, 26.1, DZ], cap: true });
    // Lantern: eight openings, cornice, small cupola and finial
    put(b, trim, { ring: [1.6, 1.5, 2.3, 8, 0, 32.0, DZ] });
    ringPanes(b, M.glass, 0, DZ, 1.5 * Math.cos(Math.PI / 8), spread(Math.PI / 8, (15 * Math.PI) / 8, 8), 32.4, 0.5, 1.4, 'arch');
    put(b, trim, { ring: [1.8, 1.8, 0.3, 8, 0, 34.3, DZ], cap: true });
    emit(obj, b);
    lathe(obj, [[8.3, 0], [8.1, 1.6], [7.2, 3.2], [5.4, 4.6], [3.0, 5.3], [1.6, 5.5]], 16, M.copper, 0, 26.5, DZ);
    lathe(obj, [[1.6, 0], [1.3, 0.5], [0.7, 0.9], [0.2, 1.1], [0.12, 1.15], [0.03, MAIUS.top - 34.6]], 8, M.copper, 0, 34.6, DZ);
  }

  group.add(obj);
  collider(colliders, -45.2, 45.2, -3.0, 24.0, MAIUS.top);
  collider(colliders, -45.2, -21.2, -36.0, -3.0, 23.0);
  collider(colliders, 21.2, 45.2, -36.0, -3.0, 23.0);
  collider(colliders, -15.0, 15.0, -27.0, -3.0, 17.5);
  fitToSite([obj], site('Collegium Maius'), colliders, c0, { height: MAIUS.top });
}

// -------------------------------------------------------------------------------------------------------------------
// Kościół św. Franciszka Serafickiego (Bernardyni): a massive single-nave church under a barrel vault, with an
// elongated, lower presbytery closed by a straight wall; the rich Baroque front between two towers whose two-lantern
// helms were designed by Jan Adam Stier (rebuilt by 1983); in the front's niches the Franciscan saints of c. 1730 by
// Franciszek Domsburger — St John Capistran with four more saints below, St Bonaventure and St Louis of Toulouse in the
// middle tier, the Immaculata between St Francis and St Anthony at the top (pl.wikipedia "Kościół św. Franciszka
// Serafickiego w Poznaniu"; its infobox gives 69 m towers, but the lidar measures 44.7 m at the crosses, which this
// model keeps). The monastery wing south of the nave follows the OSM outline. Pilaster rhythm, window sizes and helm
// profile are from general knowledge / photos. Envelope 76.4 × 41.0 m.
// -------------------------------------------------------------------------------------------------------------------
function buildBernardyni(group, colliders, M) {
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const wall = M.plasterCream;
  const trim = M.plasterWhite;
  const ZC = -10; // the church axis
  const TX = -34.5, TS = 6.2; // towers: centre x and side; their fronts on the front's plane (x -37.6)
  const TZ = [ZC - 8.5, ZC + 8.5];
  const SHAFT = 31.0;

  // --- Nave, presbytery and their flanks ---
  {
    const b = parts(0.20);
    box(obj, 45.6, 19.0, 18, wall, -12.8, 0, ZC); // from the west front's back face (x -35.6), not into it
    box(obj, 27.9, 16, 15, wall, 23.95, 0, ZC);
    gableSlab(obj, [[-7.5, 0], [7.5, 0], [0, 9.4]], 0.4, wall, 37.77, 16, ZC, 'x'); // to x 37.97
    const nN = face('z', ZC - 9, -1), nS = face('z', ZC + 9, 1);
    for (const f of [nN, nS]) {
      band(b, trim, f, -35.6, 10, 18.3, 0.7, 0.4);
      const xs = f === nN ? spread(-27.0, 6.4, 6) : [3.2, 7.2];
      for (const x of xs) {
        win(b, M, f, x, f === nN ? 9.0 : 13.0, 2.2, f === nN ? 6.0 : 4.0, { trim, shape: 'arch', jambs: true });
        if (f === nN) win(b, M, f, x, 3.0, 1.4, 2.4, { trim, shape: 'arch' });
      }
      for (const x of f === nN ? spread(-30.4, 9.8, 7) : [1.0, 5.2, 9.4]) pilaster(b, trim, f, x, f === nN ? 0 : 13.0, f === nN ? 18.3 : 5.3, 1.0, 0.3);
    }
    for (const s of [-1, 1]) {
      const f = face('z', ZC + s * 7.5, s);
      for (const x of [15.5, 23.5, 31.5]) win(b, M, f, x, 6.5, 2.0, 5.0, { trim, shape: 'arch', jambs: true });
      for (const x of [11.5, 19.5, 27.5, 35.5]) pilaster(b, trim, f, x, 0, 15.4, 0.9, 0.25);
      band(b, trim, f, 10, 38, 15.4, 0.6, 0.35);
    }
    win(b, M, face('x', 37.9, 1), ZC, 6.5, 2.4, 5.5, { trim, shape: 'arch', sill: false });
    win(b, M, face('x', 37.96, 1), ZC, 18.5, 1.4, 2.0, { trim, shape: 'arch', sill: false });
    emit(obj, b);
    pitchedRoof(obj, 46.05, 18.6, 30.9 - 19.0, M.tileRed, -13.025, 19.0, ZC, { ridge: 'x' });
    pitchedRoof(obj, 28, 15.6, 9.5, M.tileRed, 23.8, 16, ZC, { ridge: 'x' });
  }

  // --- The west front: three tiers of pilasters, cornices and niches with the saints, the gable, the portal ---
  {
    const b = parts(0.20);
    // The front's plane is x -37.6, flush with the towers' fronts. The lower tier is split into the parts between and
    // beside the towers (z ZC +-5.4 and ZC +-11.6..13) so no wall face is coplanar with a tower's front; the towers
    // fill x -37.6..-35.6 over their own z range
    box(obj, 2.0, 19.0, 10.8, wall, -36.6, 0, ZC);
    for (const s of [-1, 1]) box(obj, 2.0, 19.0, 1.4, wall, -36.6, 0, ZC + s * 12.3);
    // upper tier 10.2 wide (z ZC +-5.1): the towers' string-course ends (z ZC +-5.1..5.4) stop at its edge, not on its front
    box(obj, 1.6, 7.97, 10.2, wall, -36.8, 19.03, ZC);
    // fillers close the 5 cm slit between the upper box (z ZC +-5.1) and the towers' corner pilasters (z ZC +-5.2..5.4);
    // they overlap both, stand 3 cm behind the pilaster fronts and start 5 cm below their feet so no face is coplanar
    for (const s of [-1, 1]) box(obj, 1.42, 6.6, 0.2, wall, -36.81, 19.4, ZC + s * 5.15);
    gableSlab(obj, scrollGable(5.3, 3.05, 30.9 - 27.0, 2, 35.1 - 27.0), 1.2, wall, -37.0, 27.0, ZC, 'x');
    const fF = face('x', -37.6, -1);
    const piers = [ZC - 12.5, ZC - 8.5 - 2.6, ZC - 8.5 + 2.6, ZC - 4.8, ZC - 2.3, ZC + 2.3, ZC + 4.8, ZC + 8.5 - 2.6, ZC + 8.5 + 2.6, ZC + 12.5];
    for (const z of piers) pilaster(b, trim, fF, z, 0, 18.4, 0.8, 0.3);
    band(b, trim, fF, ZC - 13, ZC + 13, 10.6, 0.5, 0.35);
    band(b, trim, fF, ZC - 13, ZC + 13, 18.4, 0.6, 0.35);
    // Portal: door, columns, a broken pediment; St John Capistran in the niche over it
    panel(b, M.wood, fF, archOutline(2.6, 4.6), ZC, 0, 0.32);
    for (const s of [-1, 1]) column(b, trim, -37.85, 0, ZC + s * 1.9, 5.6, 0.3);
    band(b, trim, fF, ZC - 2.4, ZC + 2.4, 5.6, 0.5, 0.45);
    for (const s of [-1, 1]) panel(b, trim, fF, [[0, 0], [s * 1.6, 0], [s * 0.3, 0.9]].map(([u, v]) => [u + s * 0.8, v]), ZC, 6.1, 0.35);
    const niche = (z, v, h = 2.6) => {
      panel(b, trim, fF, archOutline(1.3, h), z, v, 0.05);
      statue(b, M.sandstone, -37.95, v, z, h - 0.6);
    };
    niche(ZC, 7.0, 3.2);
    for (const z of [ZC - 3.55, ZC + 3.55, TZ[0], TZ[1]]) niche(z, 4.0);
    // Middle tier: the great window between St Bonaventure and St Louis; windows on the tower fronts
    win(b, M, fF, ZC, 12.0, 2.2, 5.0, { trim, shape: 'arch', jambs: true });
    for (const z of [ZC - 3.55, ZC + 3.55]) niche(z, 12.6);
    for (const z of TZ) win(b, M, fF, z, 12.4, 1.4, 3.6, { trim, shape: 'arch', jambs: true });
    // Upper tier between the towers: the Immaculata between St Francis and St Anthony, cornice, the gable's oculus
    for (const z of [ZC - 4.8, ZC - 2.3, ZC + 2.3, ZC + 4.8]) pilaster(b, trim, fF, z, 19.0, 7.6, 0.7, 0.25);
    niche(ZC, 19.6, 3.4);
    for (const z of [ZC - 3.55, ZC + 3.55]) niche(z, 20.4);
    band(b, trim, fF, ZC - 5.3, ZC + 5.3, 26.6, 0.4, 0.35);
    panel(b, M.glassLit, face('x', -37.6, -1), discOutline(0.8), ZC, 28.6, 0.06);
    put(b, M.darkMetal, [0.12, 1.3, 0.12, -37.0, 35.0, ZC]);
    emit(obj, b);
  }

  // --- The twin towers: three storeys with string courses and corner pilasters, the belfry, Stier's helms ---
  for (const tz of TZ) {
    const b = parts(0.20);
    box(obj, TS, SHAFT, TS, wall, TX, 0, tz);
    const fs = [face('x', TX - TS / 2, -1), face('x', TX + TS / 2, 1), face('z', tz - TS / 2, -1), face('z', tz + TS / 2, 1)];
    for (const f of fs) {
      const c = f.axis === 'x' ? tz : TX;
      for (const v of [19.0, 26.0]) band(b, trim, f, c - TS / 2, c + TS / 2, v, 0.45, 0.3);
      // the x faces' top bands run round the corners; the z faces' stop at the tower corner so the two never overlap
      const ext = f.axis === 'x' ? 0.3 : 0;
      band(b, trim, f, c - TS / 2 - ext, c + TS / 2 + ext, SHAFT - 0.4, 0.4, 0.3);
      // corner pilasters 5 cm inside the bands' ends, standing on the lower band
      for (const s of [-1, 1]) pilaster(b, trim, f, c + s * (TS / 2 - 0.45), 19.45, SHAFT - 19.85, 0.8, 0.2);
      panel(b, M.darkMetal, f, archOutline(1.5, 3.2), c, 26.8, 0.03);
      win(b, M, f, c, 20.4, 1.0, 2.2, { trim, shape: 'arch' });
    }
    // Two-lantern helm: bell cap, first open lantern, bulb, second lantern, top bulb and the needle with its cross
    const prof = [[3.5, 0], [3.9, 0.5], [3.6, 1.3], [2.4, 2.5], [1.6, 3.3], [1.5, 3.5], [1.5, 5.3], [1.9, 5.6], [1.7, 6.4],
      [1.0, 7.2], [0.8, 7.4], [0.8, 8.8], [1.1, 9.1], [0.9, 9.8], [0.35, 10.4], [0.15, 10.8], [0.06, BERNARDYNI.top - SHAFT - 1.2]];
    ringPanes(b, M.darkMetal, TX, tz, 1.52, spread(0, Math.PI * 1.75, 8), SHAFT + 3.7, 0.7, 1.4, 'arch');
    ringPanes(b, M.darkMetal, TX, tz, 0.82, spread(0, Math.PI * 1.5, 4), SHAFT + 7.6, 0.45, 1.0, 'arch');
    emit(obj, b);
    helm(obj, M, prof, 8, TX, SHAFT, tz);
  }

  // --- Monastery wing (south): three storeys of windows, a hipped tile roof ---
  {
    const b = parts(0.20);
    box(obj, 30, 13, 18.7, wall, -15, 0, 8.35);
    const fW = face('x', -30, -1), fS = face('z', 17.7, 1), fE = face('x', 0, 1);
    windowGrid(b, M, fW, spread(1.5, 15.5, 5), [1.2, 5.4, 9.6], 1.2, 2.0, { trim });
    windowGrid(b, M, fS, spread(-27.5, -2.5, 8), [1.2, 5.4, 9.6], 1.2, 2.0, { trim });
    windowGrid(b, M, fE, spread(1.5, 15.5, 5), [1.2, 5.4, 9.6], 1.2, 2.0, { trim });
    band(b, trim, fW, -1, 17.7, 12.5, 0.5, 0.3);
    band(b, trim, fS, -30, 0, 12.5, 0.5, 0.3);
    emit(obj, b);
    pitchedRoof(obj, 30, 19, 4.5, M.tileRed, -15, 13, 8.5, { hip: 0.5 });
  }

  group.add(obj);
  collider(colliders, -38.0, 38.0, -19.0, -1.0, BERNARDYNI.top);
  collider(colliders, -30.0, 0.0, -1.0, 18.0, 17.5);
  collider(colliders, -37.6, -35.6, -23.0, 3.0, 35.1);
  for (const tz of TZ) collider(colliders, TX - TS / 2, TX + TS / 2, tz - TS / 2, tz + TS / 2, BERNARDYNI.top);
  fitToSite([obj], site('Kościół Bernardynów'), colliders, c0, { height: BERNARDYNI.top });
}

// -------------------------------------------------------------------------------------------------------------------
// Kościół św. Antoniego Padewskiego (Franciszkanie, Wzgórze Przemysła; built 1668–1698 and 1733 to Jan Koński's
// design, per the Ochrona Zabytków register note found by search; no architectural description was available, so
// the towers, front and convent are from general knowledge / photos). The twin towers (lidar 32.6 m, 16 m apart)
// flank the north front (-z): square shafts, octagonal belfries and lantern helms; the front has two tiers of
// pilasters, the portal with niche statues and a curved gable. The nave runs along z on the east, the convent west.
// Envelope 48.0 × 43.5 m.
// -------------------------------------------------------------------------------------------------------------------
function buildFranciszkanie(group, colliders, M) {
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const wall = M.plasterCream;
  const trim = M.plasterWhite;
  const NX0 = 1, NX1 = 22.7;

  // --- Nave ---
  {
    const b = parts(0.20);
    box(obj, NX1 - NX0, 16.5, 41.7, wall, (NX0 + NX1) / 2, 0, -0.15);
    gableSlab(obj, [[-10.85, 0], [10.85, 0], [0, 8]], 0.3, wall, (NX0 + NX1) / 2, 16.5, 20.55, 'z');
    const fE = face('x', NX1, 1), fWs = face('x', NX0, -1), fSo = face('z', 20.7, 1);
    for (const z of spread(-16, 20, 7)) pilaster(b, trim, fE, z, 0, 15.9, 0.9, 0.25);
    for (const z of spread(-13, 17, 6)) {
      win(b, M, fE, z, 7.0, 2.0, 4.8, { trim, shape: 'arch', jambs: true });
      win(b, M, fE, z, 2.5, 1.2, 1.4, { trim });
    }
    band(b, trim, fE, -16.9, 20.7, 15.9, 0.6, 0.3);
    for (const z of [4, 10, 16]) win(b, M, fWs, z, 7.0, 2.0, 4.8, { trim, shape: 'arch', jambs: true });
    win(b, M, fSo, 11.85, 6.0, 2.8, 6.0, { trim, shape: 'arch', jambs: true });
    band(b, trim, fSo, NX0, NX1, 15.9, 0.6, 0.3);
    emit(obj, b);
    pitchedRoof(obj, 22.0, 42.0, 8.0, M.tileRed, 12.0, 16.5, 0, { ridge: 'z' });
  }

  // --- North front between the towers: portal, niches, two tiers of pilasters, the curved gable ---
  {
    const b = parts(0.20);
    box(obj, 22, 14, 2.7, wall, 12, 0, -20.85);
    box(obj, 10.8, 6.47, 2.0, wall, 12, 14.03, -21.2);
    gableSlab(obj, scrollGable(5.4, 5.5, 24.5 - 20.5, 2, 26.0 - 20.5), 1.2, wall, 12, 20.5, -21.5, 'z');
    const fF = face('z', -22.2, -1);
    for (const x of [1.5, 6.5, 9.0, 15.0, 17.5, 22.5]) pilaster(b, trim, fF, x, 0, 13.4, 0.8, 0.3);
    band(b, trim, fF, 1.0, 23.0, 13.4, 0.6, 0.3);
    panel(b, M.wood, fF, archOutline(2.6, 4.4), 12, 0, 0.05);
    for (const s of [-1, 1]) column(b, trim, 12 + s * 1.8, 0, -22.15, 5.4, 0.26);
    band(b, trim, fF, 10.0, 14.0, 5.4, 0.45, 0.3);
    win(b, M, fF, 12, 7.0, 1.8, 3.2, { trim, hood: 'pediment', jambs: true });
    for (const x of [7.75, 16.25]) {
      panel(b, trim, fF, archOutline(1.2, 2.6), x, 5.4, 0.04);
      statue(b, M.sandstone, x, 5.4, -22.15, 2.0);
    }
    for (const x of [4, 20]) win(b, M, fF, x, 7.0, 1.2, 2.6, { trim, shape: 'arch', jambs: true });
    for (const x of [7.4, 9.6, 14.4, 16.6]) pilaster(b, trim, fF, x, 14, 6.2, 0.6, 0.25);
    win(b, M, fF, 12, 15.2, 2.0, 3.6, { trim, shape: 'arch', jambs: true });
    band(b, trim, fF, 6.6, 17.4, 20.2, 0.3, 0.3);
    put(b, M.darkMetal, [0.12, 1.2, 0.12, 12, 25.9, -21.5]);
    emit(obj, b);
  }

  // --- Twin towers: square shafts, octagonal belfries, lantern helms ---
  for (const tx of [4.0, 20.0]) {
    const b = parts(0.20);
    const tz = -19.5, S = 5.2, SH = 21.0;
    box(obj, S, SH, S, wall, tx, 0, tz);
    for (const f of [face('z', tz - S / 2, -1), face('x', tx - S / 2, -1), face('x', tx + S / 2, 1)]) {
      const c = f.axis === 'x' ? tz : tx;
      for (const s of [-1, 1]) pilaster(b, trim, f, c + s * (S / 2 - 0.35), 14, SH - 14.4, 0.7, 0.2);
      win(b, M, f, c, 16.0, 1.0, 2.4, { trim, shape: 'arch' });
      band(b, trim, f, c - S / 2 - 0.3, c + S / 2 + 0.3, SH - 0.4, 0.4, 0.3);
    }
    put(b, wall, { ring: [2.3, 2.3, 3.0, 8, tx, SH, tz], a0: Math.PI / 8 });
    ringPanes(b, M.darkMetal, tx, tz, 2.3 * Math.cos(Math.PI / 8), spread(0, Math.PI * 1.5, 4), SH + 0.4, 0.8, 1.9, 'arch');
    put(b, trim, { ring: [2.6, 2.6, 0.3, 8, tx, SH + 2.7, tz], a0: Math.PI / 8, cap: true });
    const prof = [[2.5, 0], [2.6, 0.3], [2.2, 1.1], [1.3, 2.0], [0.9, 2.3], [0.9, 3.5], [1.2, 3.8], [0.9, 4.6], [0.4, 5.2],
      [0.15, 5.8], [0.06, FRANCISZKANIE.top - SH - 3.0 - 1.2]];
    ringPanes(b, M.darkMetal, tx, tz, 0.92, spread(0, Math.PI * 1.5, 4), SH + 3.0 + 2.45, 0.45, 0.9, 'arch');
    emit(obj, b);
    helm(obj, M, prof, 8, tx, SH + 3.0, tz);
  }

  // --- The convent: west range on the hill, its south range along the church ---
  {
    const b = parts(0.20);
    box(obj, 23.7, 12.5, 20, wall, -12.85, 0, -10);
    const fN = face('z', -20, -1), fW = face('x', -24.7, -1);
    windowGrid(b, M, fN, spread(-22.5, -3.5, 7), [1.2, 5.2, 9.2], 1.2, 2.0, { trim });
    windowGrid(b, M, fW, spread(-17.5, -2.5, 5), [1.2, 5.2, 9.2], 1.2, 2.0, { trim });
    band(b, trim, fN, -24.7, -1, 12.0, 0.5, 0.3);
    band(b, trim, fW, -20, 0, 12.0, 0.5, 0.3);
    box(obj, 7, 10, 10, wall, -4.5, 0, 5);
    box(obj, 4, 10, 10, wall, -3, 0, 15);
    windowGrid(b, M, face('x', -8, -1), [2.5, 7.5], [1.2, 5.6], 1.1, 1.9, { trim });
    windowGrid(b, M, face('x', -5, -1), [12.5, 17.5], [1.2, 5.6], 1.1, 1.9, { trim });
    emit(obj, b);
    pitchedRoof(obj, 24.0, 20.0, 4.5, M.tileRed, -13.0, 12.5, -10.0, { hip: 0.4 });
    pitchedRoof(obj, 7.2, 10, 2.8, M.tileRed, -4.5, 10, 5, { ridge: 'z', hip: 0.3 });
    pitchedRoof(obj, 4.2, 10, 2.0, M.tileRed, -3, 10, 15, { ridge: 'z', hip: 0.3 });
  }

  group.add(obj);
  collider(colliders, 1.0, 23.0, -22.0, 21.0, FRANCISZKANIE.top);
  collider(colliders, -25.0, 1.0, -20.0, 0.0, 17.0);
  collider(colliders, -8.0, -1.0, 0.0, 10.0, 12.8);
  collider(colliders, -5.0, -1.0, 10.0, 20.0, 12.0);
  fitToSite([obj], site('Kościół Franciszkanów'), colliders, c0, { height: FRANCISZKANIE.top });
}

// -------------------------------------------------------------------------------------------------------------------
// Kościół Najświętszej Marii Panny in Summo (1431–1448; Hanusz Prusz completed it, Lorek of Kościan bricked the west
// gable in 1445): a short, wide brick hall of two bays and three aisles with an ambulatory, the outer wall closed in a
// pentagon at the east; no buttresses, but shallow lesenes with two levels of niches, probably once topped by
// gablets, and one three-light ogival window between each pair; the west gable stepped, filled with ogival blendes and
// topped with pinnacles, the highest converted into a 19th-century ridge turret; the main portal of moulded glazed
// brick on the south, its twin on the north walled up (medievalheritage.eu "Poznań – collegiate church of St. Mary";
// dzieje.pl). The polygon's proportions, the blendes' layout and the window sizes are from general knowledge /
// photos. Envelope 24.2 × 15.8 m, ridge and turret 28.8 m.
// -------------------------------------------------------------------------------------------------------------------
function buildNmp(group, colliders, M) {
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const b = parts(0.20);
  const EAVE = 14.5;
  const X0 = -11.5, XE = 6.0; // west wall, start of the eastern polygon
  const HW = 7.5;
  const blende = M.plasterWhite;

  box(obj, XE - X0, EAVE, 2 * HW, M.brick, (X0 + XE) / 2, 0, 0);
  pitchedRoof(obj, XE - X0, 2 * HW + 0.6, NMP.top - EAVE, M.tileRed, (X0 + XE) / 2, EAVE, 0, { ridge: 'x' });
  // The eastern closure: half an octagon, its walls, a hipped roof down from the ridge end, a window on every face
  const poly = [];
  for (let i = 0; i <= 4; i++) {
    const a = (i * Math.PI) / 4;
    poly.push([XE + 5.9 * Math.sin(a), -HW * Math.cos(a)]);
  }
  for (let i = 0; i < 4; i++) {
    const [x0, z0] = poly[i], [x1, z1] = poly[i + 1];
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const ox = (z1 - z0), oz = -(x1 - x0); // outward: the polygon runs from -z round +x to +z
    const l = Math.hypot(ox, oz);
    put(b, M.brick, { poly: [[x0, 0, z0], [x1, 0, z1], [x1, EAVE, z1], [x0, EAVE, z0]], n: [ox / l, 0, oz / l] });
    const pad = (p) => [p[0] + (ox / l) * 0.2, p[1] + (oz / l) * 0.2];
    const e0 = pad([x0, z0]), e1 = pad([x1, z1]);
    put(b, M.tileRed, { poly: [[e0[0], EAVE, e0[1]], [e1[0], EAVE, e1[1]], [XE, NMP.top, 0]], n: [ox / l, 0.6, oz / l] });
    const f = gface(mx, mz, Math.atan2(ox, oz));
    win(b, M, f, 0, 3.6, 2.2, 8.0, { shape: 'point', trim: M.clinker, mullions: 2 });
  }
  for (const [x, z] of [poly[1], poly[3]]) put(b, M.brick, [0.9, EAVE, 0.9, x, 0, z]);
  put(b, M.brick, [0.4, EAVE, 1.0, 11.9, 0, 0]);
  // Long walls: three lesenes each with two levels of niches and a gablet, a three-light window in each bay
  for (const s of [-1, 1]) {
    const f = face('z', s * HW, s);
    for (const x of [X0 + 0.5, (X0 + XE) / 2, XE]) {
      pilaster(b, M.brick, f, x, 0, EAVE, 1.2, 0.4);
      const lf = face('z', s * (HW + 0.4), s);
      for (const v of [3.5, 8.5]) panel(b, blende, lf, pointOutline(0.7, 2.6), x, v, 0.06);
      const gab = [facePt(f, x - 0.6, EAVE, 0.2), facePt(f, x + 0.6, EAVE, 0.2), facePt(f, x, EAVE + 1.6, 0.2)];
      put(b, M.brick, { poly: gab, n: faceN(f) });
      put(b, M.brick, { poly: gab, n: faceN(f).map((c) => -c) }); // seen over the roof from the far side too
    }
    for (const x of [-7.1, 1.6]) {
      const portal = x < 0;
      if (portal && s > 0) {
        // South portal of moulded glazed brick, the main entrance
        panel(b, M.clinker, f, pointOutline(3.0, 4.6), x, 0, 0.06);
        panel(b, M.wood, f, pointOutline(2.0, 3.8), x, 0, 0.12);
      } else if (portal) {
        panel(b, M.clinker, f, pointOutline(2.6, 4.2), x, 0, 0.05); // the walled-up north portal
      }
      win(b, M, f, x, portal ? 5.6 : 3.4, 3.2, portal ? 7.6 : 9.6, { shape: 'point', trim: M.clinker, mullions: 2 });
    }
  }
  // The west gable: six steps a side with white ogival blendes, a pinnacle on every step and the ridge turret
  const HWS = [7.5, 6.3, 5.1, 3.9, 2.7, 1.5];
  const VS = [2.0, 4.1, 6.2, 8.3, 10.4, 12.5];
  gableSlab(obj, steppedOutline(HWS, VS), 1.2, M.brick, X0 + 0.01, EAVE, 0, 'x');
  const gf = face('x', X0 - 0.59, -1);
  for (const u of [0, -1.95, 1.95, -3.9, 3.9, -5.85, 5.85]) {
    let top = 0;
    for (let k = 0; k < HWS.length; k++) if (Math.abs(u) + 0.75 <= HWS[k]) top = VS[k];
    if (top > 1.5) panel(b, blende, gf, pointOutline(1.2, top - 1.0), u, EAVE + 0.4, 0.06);
  }
  for (let k = 0; k < HWS.length; k++) {
    for (const s of [-1, 1]) {
      const z = s * (HWS[k] - 0.3);
      // The crown's pair stays under the turret's tip
      const sh = k === HWS.length - 1 ? 0.5 : 1.2;
      put(b, M.brick, [0.5, sh, 0.5, X0, EAVE + VS[k], z, 63 & ~NY]); // the base sits on the gable step
      put(b, M.brick, { ring: [0.38, 0, k === HWS.length - 1 ? 0.6 : 0.8, 4, X0, EAVE + VS[k] + sh, z], a0: Math.PI / 4 });
    }
  }
  put(b, M.brick, [0.9, 0.8, 0.9, X0, EAVE + VS[5], 0, 63 & ~NY]);
  put(b, M.copper, { ring: [0.62, 0, NMP.top - EAVE - VS[5] - 0.8, 4, X0, EAVE + VS[5] + 0.8, 0], a0: Math.PI / 4 });
  // West wall below the gable: the tall west window and the gallery's small windows
  const ww = face('x', X0, -1);
  win(b, M, ww, 0, 4.0, 3.0, 9.0, { shape: 'point', trim: M.clinker, mullions: 2 });
  for (const z of [-5, 5]) panel(b, blende, ww, pointOutline(1.2, 6.0), z, 6.0, 0.06);
  emit(obj, b);

  group.add(obj);
  collider(colliders, -12.5, 12.5, -8.5, 8.5, NMP.top);
  fitToSite([obj], site('Kościół Najświętszej Marii Panny'), colliders, c0, { height: NMP.top });
}

// -------------------------------------------------------------------------------------------------------------------
// Kościół św. Wojciecha: a Gothic brick church, three-aisled pseudo-basilica inside (aisles added in the first half of
// the 16th century), under a high tiled double-pitched roof; the front carries a Gothic frieze of diagonally laid
// brick and a gently curved late-Renaissance gable, gables were added to the east and west a century after the aisles;
// Gothic portals on the north and south; the shingled wooden belfry in front of the church dates from the turn of the
// 16th and 17th centuries, the city's oldest wooden monument (pl.wikipedia "Kościół św. Wojciecha w Poznaniu"; the
// crypt of the distinguished, 1923, lies under the church). The low south annex is the strip the OSM outline shows;
// buttresses, window sizes and the belfry's shape are from general knowledge / photos. Envelope 32.8 × 22.7 m.
// -------------------------------------------------------------------------------------------------------------------
function buildWojciech(group, colliders, M) {
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const b = parts(0.20);
  const EAVE = 12.0;
  const Z0 = -9.0, Z1 = 5.5, ZC = (Z0 + Z1) / 2;

  box(obj, 31.7, EAVE, Z1 - Z0, M.brick, -0.15, 0, ZC);
  pitchedRoof(obj, 31.9, Z1 - Z0 + 0.6, 19.5 - EAVE, M.tileRed, -0.05, EAVE, ZC, { ridge: 'x' }); // behind the east gable
  // Diagonal-brick frieze (clinker lozenges) under the eaves and across the front
  const diamond = [[0, -0.22], [0.22, 0], [0, 0.22], [-0.22, 0]];
  const fN = face('z', Z0, -1), fS = face('z', Z1, 1), fW = face('x', -16, -1), fE = face('x', 15.7, 1);
  for (const [f, u0, u1] of [[fN, -16, 16], [fS, 0, 16], [fW, Z0, Z1]]) {
    for (let u = u0 + 0.4; u < u1 - 0.2; u += 0.62) panel(b, M.clinker, f, diamond, u, EAVE - 0.8, 0.02);
    band(b, M.clinker, f, u0, u1, EAVE - 0.4, 0.2, 0.08);
  }
  // North flank: buttresses, pointed windows, the Gothic portal
  for (const x of [-12, -6, 0, 6, 12]) {
    put(b, M.brick, fbox(fN, x, 1.0, 0, 7.0, 0.25, 0.5));
    put(b, M.brick, fbox(fN, x, 1.0, 7.0, 2.0, 0.15, 0.3));
  }
  for (const x of [-9, 3, 9, 14]) win(b, M, fN, x, 3.5, 1.8, 5.2, { shape: 'point', trim: M.clinker, mullions: 1 });
  panel(b, M.clinker, fN, pointOutline(2.4, 3.8), -3, 0, 0.05);
  panel(b, M.wood, fN, pointOutline(1.6, 3.2), -3, 0, 0.07);
  win(b, M, fN, -3, 5.4, 1.6, 3.4, { shape: 'point', trim: M.clinker });
  // South flank over the annex, buttresses on the free eastern half
  for (const x of [-12, -6]) win(b, M, fS, x, 7.0, 1.6, 3.6, { shape: 'point', trim: M.clinker });
  for (const x of [3, 9, 14]) win(b, M, fS, x, 3.5, 1.8, 5.2, { shape: 'point', trim: M.clinker, mullions: 1 });
  for (const x of [0.5, 6, 12]) put(b, M.brick, fbox(fS, x, 1.0, 0, 7.0, 0.3, 0.6));
  // West front: corner buttresses, the reconstructed west portal and the window over it
  for (const z of [Z0 + 0.5, Z1 - 0.5]) put(b, M.brick, fbox(fW, z, 1.0, 0, 8.0, 0.35, 0.7));
  panel(b, M.clinker, fW, pointOutline(2.8, 4.6), ZC, 0, 0.06);
  panel(b, M.wood, fW, pointOutline(2.0, 4.0), ZC, 0, 0.08);
  win(b, M, fW, ZC, 5.6, 2.2, 4.4, { shape: 'point', trim: M.clinker, mullions: 1 });
  // The late-Renaissance west gable: curved shoulders and crown, white cornices and lesenes, niches
  const GW = Z1 - Z0;
  gableSlab(obj, scrollGable(GW / 2, GW / 2 + 0.3, 19.5 - EAVE, 3, WOJCIECH.top - EAVE), 1.2, M.brick, -16, EAVE, ZC, 'x');
  const gf = face('x', -16.6, -1);
  band(b, M.plasterWhite, gf, Z0, Z1, EAVE, 0.3, 0.15);
  // White cornices on the scrolls' ledges (rise 7.5 m in three tiers)
  for (const [v, hw] of [[1.875, 5.9], [3.75, 4.0], [5.625, 2.1]]) band(b, M.plasterWhite, gf, ZC - hw, ZC + hw, EAVE + v - 0.25, 0.25, 0.1);
  for (const z of [ZC - 4.2, ZC - 1.4, ZC + 1.4, ZC + 4.2]) {
    if (Math.abs(z - ZC) < 3) pilaster(b, M.plasterWhite, gf, z, EAVE + 3.75, 1.6, 0.35, 0.08);
    panel(b, M.plasterWhite, gf, archOutline(0.9, 2.2), z, EAVE + 0.7, 0.02);
  }
  panel(b, M.plasterWhite, gf, archOutline(1.2, 2.6), ZC, EAVE + 4.3, 0.02);
  panel(b, M.glassLit, gf, discOutline(0.45), ZC, EAVE + 8.3, 0.03);
  // East gable (lower, plainer) and the east window of the presbytery
  gableSlab(obj, scrollGable(GW / 2, GW / 2 + 0.3, 19.5 - EAVE, 2, 7.8), 0.6, M.brick, 15.68, EAVE, ZC, 'x');
  win(b, M, fE, ZC, 3.5, 2.0, 6.0, { shape: 'point', trim: M.clinker, mullions: 1 });
  panel(b, M.plasterWhite, face('x', 15.98, 1), archOutline(1.0, 2.0), ZC, EAVE + 1.2, 0.02);
  // The low south annex under a lean-to roof, with the south portal
  box(obj, 15.6, 5.5, 4.0, M.brick, -8.2, 0, Z1 + 2);
  const fA = face('z', Z1 + 4, 1);
  panel(b, M.clinker, fA, pointOutline(2.2, 3.6), -8, 0, 0.05);
  panel(b, M.wood, fA, pointOutline(1.5, 3.0), -8, 0, 0.07);
  for (const x of [-13, -3]) win(b, M, fA, x, 1.6, 1.2, 2.4, { shape: 'point', trim: M.clinker });
  const ly = (z) => 5.5 + ((Z1 + 4.2 - z) / 4.2) * 2.6;
  put(b, M.tileRed, { poly: [[-16, ly(Z1 + 4.2), Z1 + 4.2], [-0.4, ly(Z1 + 4.2), Z1 + 4.2], [-0.4, ly(Z1), Z1], [-16, ly(Z1), Z1]], n: [0, 1, 0.6] });
  for (const x of [-16, -0.4]) put(b, M.brick, { poly: [[x, 5.5, Z1], [x, 5.5, Z1 + 4], [x, ly(Z1), Z1]], n: [x < -8 ? -1 : 1, 0, 0] });

  // The wooden belfry: boarded lower frame under a shingled skirt roof, the open bell storey and its tented helm
  {
    const BX = 4, BZ = 9.5;
    box(obj, 6.0, 6.5, 6.0, M.wood, BX, 0, BZ);
    for (const f of [face('x', BX - 3, -1), face('x', BX + 3, 1), face('z', BZ - 3, -1), face('z', BZ + 3, 1)]) {
      const c = f.axis === 'x' ? BZ : BX;
      for (const u of spread(c - 2.6, c + 2.6, 6)) put(b, M.wood, fbox(f, u, 0.1, 0, 6.5, 0.04, 0.08));
      panel(b, M.darkMetal, f, rectOutline(1.2, 2.2), c, 0, 0.09);
    }
    frustum(b, M.wood, 7.4, 7.4, 4.9, 4.9, 1.1, BX, 6.5, BZ);
    box(obj, 4.6, 2.6, 4.6, M.wood, BX, 7.6, BZ);
    for (const f of [face('x', BX - 2.3, -1), face('x', BX + 2.3, 1), face('z', BZ - 2.3, -1), face('z', BZ + 2.3, 1)]) {
      const c = f.axis === 'x' ? BZ : BX;
      for (const du of [-0.9, 0.9]) panel(b, M.darkMetal, f, archOutline(0.8, 1.7), c + du, 8.0, 0.02);
    }
    pitchedRoof(obj, 5.2, 5.2, 1.6, M.wood, BX, 10.2, BZ, { hip: 1 });
    put(b, M.darkMetal, { ring: [0.08, 0.02, 0.2, 4, BX, 11.8, BZ] });
  }
  emit(obj, b);

  group.add(obj);
  collider(colliders, -17.0, 17.0, -9.5, 5.5, WOJCIECH.top);
  collider(colliders, 0.5, 7.5, 6.0, 13.0, 12.0);
  collider(colliders, -16.0, -0.4, 5.5, 9.5, 8.1);
  fitToSite([obj], site('Kościół św. Wojciecha'), colliders, c0, { height: WOJCIECH.top });
}

// -------------------------------------------------------------------------------------------------------------------
// Kościół Bożego Ciała (founded 1406): a three-aisled Gothic pseudo-hall whose tall body is held by massive stepped
// buttresses up to the crowning cornice; the elongated presbytery with five windows (three keep their 15th-century
// tracery); a plain west front dominated by a great five-light traceried window under a modest Baroque gable with a
// relief of the chalice and three hosts; a stocky tower by Krzysztof Bonadura the Elder added to the south aisle
// around 1700; the main and north portals reconstructed on the glazed-brick south portal (pl.wikipedia "Kościół Bożego
// Ciała w Poznaniu"). The copper ridge turret at mid-length is the 39.5 m lidar peak; the tower's position (where the
// OSM outline bulges south), buttress spacing and the turret's form are from general knowledge / photos. Envelope
// 58.8 × 26.0 m.
// -------------------------------------------------------------------------------------------------------------------
function buildBozeCialo(group, colliders, M) {
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const b = parts(0.20);
  const EAVE = 17.0;
  const ZC = 4.0;
  const X0 = -29.0, X1 = 28.0, Z0 = -8.0, Z1 = 16.0;

  box(obj, X1 - X0, EAVE, Z1 - Z0, M.brick, (X0 + X1) / 2, 0, ZC);
  pitchedRoof(obj, 57.3, 26.0, 31.0 - EAVE, M.tileRed, -0.35, EAVE, ZC, { ridge: 'x' });
  gableSlab(obj, [[-12.0, 0], [12.0, 0], [0, 13.6]], 0.4, M.brick, 28.2, EAVE, ZC, 'x');
  // Stepped buttresses (one per 6.4 m bay) and tall two-light windows between them on both flanks; the presbytery's
  // five windows at the east end keep their tracery roundels
  const bx = spread(-26.6, 25.0, 9);
  for (const s of [-1, 1]) {
    const f = face('z', s > 0 ? Z1 : Z0, s);
    for (const x of bx) {
      put(b, M.brick, fbox(f, x, 1.3, 0, 10.0, 0.5, 1.0));
      put(b, M.brick, fbox(f, x, 1.3, 10.0, 6.4, 0.3, 0.6));
      put(b, M.clinker, fbox(f, x, 1.35, 9.8, 0.25, 0.52, 1.04));
    }
    for (let i = 0; i < bx.length - 1; i++) {
      const x = (bx[i] + bx[i + 1]) / 2;
      if (s > 0 && x > 14.5 && x < 21.5) continue; // the tower
      win(b, M, f, x, 4.5, 2.6, 10.5, { shape: 'point', trim: M.clinker, mullions: 1 });
      if (x > 12) panel(b, M.clinker, f, discOutline(0.5), x, 13.0, 0.06);
    }
    band(b, M.clinker, f, X0, X1, EAVE - 0.5, 0.5, 0.25);
  }
  // East end: buttresses at the corners and the presbytery's axial window
  const fE = face('x', X1, 1);
  for (const z of [Z0 + 0.7, Z1 - 0.7, ZC - 5, ZC + 5]) put(b, M.brick, fbox(fE, z, 1.3, 0, 15.0, 0.5, 1.0));
  win(b, M, fE, ZC, 4.5, 3.0, 11.0, { shape: 'point', trim: M.clinker, mullions: 2 });
  // West front: the glazed-brick portal, the five-light window with tracery roundels, corner buttresses
  const fW = face('x', X0, -1);
  for (const z of [Z0 + 0.7, Z1 - 0.7]) put(b, M.brick, fbox(fW, z, 1.3, 0, 15.0, 0.4, 0.8));
  panel(b, M.clinker, fW, pointOutline(3.6, 5.6), ZC, 0, 0.06);
  panel(b, M.wood, fW, pointOutline(2.4, 4.6), ZC, 0, 0.08);
  win(b, M, fW, ZC, 6.6, 6.5, 9.8, { shape: 'point', trim: M.clinker, mullions: 4 });
  for (const dz of [-1.6, 0, 1.6]) panel(b, M.clinker, fW, discOutline(0.55), ZC + dz, 13.6 - Math.abs(dz) * 0.5, 0.06);
  // The Baroque west gable: curved shoulders and crown, white cornices, the chalice and three hosts in a medallion
  gableSlab(obj, scrollGable(13.0, 13.0, 31.0 - EAVE, 3, 16.0), 1.6, M.brick, X0 + 0.2, EAVE, ZC, 'x');
  const gf = face('x', X0 - 0.6, -1);
  band(b, M.plasterWhite, gf, Z0 + 0.2, Z1 - 0.2, EAVE, 0.4, 0.15);
  for (const [v, hw] of [[3.5, 9.9], [7.0, 6.7], [10.5, 3.4]]) band(b, M.plasterWhite, gf, ZC - hw, ZC + hw, EAVE + v - 0.3, 0.3, 0.1);
  for (const dz of [-6, 6]) panel(b, M.plasterWhite, gf, archOutline(1.4, 3.4), ZC + dz, EAVE + 1.4, 0.02);
  panel(b, M.plasterWhite, gf, discOutline(1.7, 12), ZC, EAVE + 4.4, 0.02);
  // The chalice in convex pieces (panels are fans): foot, stem, cup
  panel(b, M.sandstone, gf, [[-0.35, 0], [0.35, 0], [0.12, 0.2], [-0.12, 0.2]], ZC, EAVE + 4.9, 0.03);
  panel(b, M.sandstone, gf, rectOutline(0.16, 0.6), ZC, EAVE + 5.1, 0.03);
  panel(b, M.sandstone, gf, [[-0.12, 0], [0.12, 0], [0.7, 0.6], [-0.7, 0.6]], ZC, EAVE + 5.7, 0.03);
  for (const dz of [-0.8, 0, 0.8]) panel(b, M.sandstone, gf, discOutline(0.22, 8), ZC + dz, EAVE + 6.5 + (dz ? 0 : 0.35), 0.03);
  panel(b, M.glassLit, gf, archOutline(1.4, 2.4), ZC, EAVE + 11.0, 0.02);
  // Bonadura's tower on the south aisle: a stocky square shaft with corner pilasters, belfry openings, Baroque cap
  {
    const TX = 18, TZ = 12.5, S = 7.0, SH = 28.0;
    box(obj, S, SH, S, M.brick, TX, 0, TZ);
    for (const f of [face('z', TZ + S / 2, 1), face('x', TX - S / 2, -1), face('x', TX + S / 2, 1)]) {
      const c = f.axis === 'x' ? TZ : TX;
      for (const s of [-1, 1]) pilaster(b, M.brick, f, c + s * (S / 2 - 0.4), 0, SH - 0.6, 0.8, 0.3);
      for (const v of [9.5, 19.0]) band(b, M.plasterWhite, f, c - S / 2 + 0.8, c + S / 2 - 0.8, v, 0.35, 0.25);
      band(b, M.plasterWhite, f, c - S / 2 - 0.2, c + S / 2 + 0.2, SH - 0.6, 0.6, 0.33);
      panel(b, M.darkMetal, f, archOutline(1.6, 3.4), c, 23.2, 0.03);
      win(b, M, f, c, 12.0, 1.1, 2.6, { shape: 'arch', trim: M.plasterWhite });
    }
    win(b, M, face('z', TZ + S / 2, 1), TX, 2.0, 1.4, 3.6, { shape: 'point', trim: M.clinker });
    lathe(obj, [[4.0, 0], [4.1, 0.4], [3.4, 1.6], [2.0, 2.6], [1.2, 3.0], [1.1, 3.6], [1.4, 3.9], [0.9, 4.6], [0.3, 5.0], [0.08, 5.6]], 8, M.copper, TX, SH, TZ);
  }
  // The copper ridge turret at mid-length: an octagonal lantern on the ridge and its needle spire with the cross
  {
    const FX = 1.0;
    put(b, M.copper, [1.8, 1.2, 1.8, FX, 30.0, ZC]);
    put(b, M.copper, { ring: [0.75, 0.75, 1.4, 8, FX, 31.2, ZC], a0: Math.PI / 8 });
    ringPanes(b, M.darkMetal, FX, ZC, 0.75 * Math.cos(Math.PI / 8), spread(0, Math.PI * 1.75, 8), 31.4, 0.35, 1.0, 'arch');
    put(b, M.copper, { ring: [0.95, 0.95, 0.2, 8, FX, 32.6, ZC], a0: Math.PI / 8, cap: true });
    emit(obj, b);
    helm(obj, M, [[0.9, 0], [0.5, 0.6], [0.3, 2.0], [0.04, BOZE_CIALO.top - 32.8 - 1.2]], 8, FX, 32.8, ZC);
  }

  group.add(obj);
  collider(colliders, -30.0, 30.0, -9.0, 17.0, BOZE_CIALO.top);
  fitToSite([obj], site('Kościół Bożego Ciała'), colliders, c0, { height: BOZE_CIALO.top });
}

// -------------------------------------------------------------------------------------------------------------------
// Kościół Najświętszego Zbawiciela (ul. Fredry 11, formerly St. Paul's, 1866–69, Friedrich August Stüler / Juliusz
// Hochberger): neo-Gothic red-brick three-aisled hall church with one tall west spire facing ul. Fredry (+z in the
// turned site frame, ang −35.5°), stepped flank buttresses, tall pointed lancet windows, patinated copper nave and
// apse roofs, flanking west entrance pavilions, gabled front and rear bays with circular oculi, octagonal brick
// belfry with eight gablets and slender dark octagonal spire topped by a 2.6 m cross (pl.wikipedia "Kościół
// Najświętszego Zbawiciela w Poznaniu", Wikimedia Commons photos). Heights from 2024-09-17 GUGiK NMPT − NMT (sheet
// N-33-130-D-d-1-2): eaves 16.4 m, nave ridge 25.2 m, west front gables 26.6 m, east central gable 31.5 m, tower
// shaft 34.0 m, octagonal belfry 43.2 m, spire tip 60.0 m (sampled 59.96 m), cross tip 62.6 m. Envelope 22.3 × 43.8 m.
// -------------------------------------------------------------------------------------------------------------------
function buildZbawiciel(group, colliders, M) {
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const b = parts(0.20);
  const EAVE = 16.4;
  const RIDGE = 25.2;
  const X0 = -9.3, X1 = 9.5, XC = (X0 + X1) / 2;
  const Z0 = -13.2, Z1 = 14.3, ZC = (Z0 + Z1) / 2;
  const TX = 0.25, TZ = 17.3, TW = 7.0, TD = 6.6;
  const AX = XC, AZ = -17.0, AR = 4.35, AH = 14.5;

  // Main brick hall nave and steep patinated copper pitched roof (ridge along local z)
  box(obj, X1 - X0, EAVE, Z1 - Z0, M.brick, XC, 0, ZC);
  pitchedRoof(obj, X1 - X0 + 0.4, Z1 - Z0 + 0.4, RIDGE - EAVE, M.copper, XC, EAVE, ZC, { ridge: 'z' });

  // Long flanks (-x and +x): dark clinker plinth, eaves cornice, stepped brick buttresses with pinnacles, tall lancets
  const bz = [-13.0, -6.25, 0.5, 7.25, 14.1];
  const wz = [-9.6, -2.9, 3.9, 10.7];
  for (const s of [-1, 1]) {
    const fx = face('x', s > 0 ? X1 : X0, s);
    band(b, M.clinker, fx, Z0, Z1, 0, 1.4, 0.22);
    band(b, M.clinker, fx, Z0, Z1, EAVE - 0.5, 0.45, 0.28); // top 5 cm under the buttress tops
    for (const z of bz) {
      const mid = z > -10 && z < 11;
      const d1 = mid ? 1.15 : 0.95;
      const d2 = mid ? 0.72 : 0.62;
      put(b, M.brick, fbox(fx, z, 1.1, 0, 9.6, d1 / 2, d1));
      put(b, M.clinker, fbox(fx, z, 1.18, 9.5, 0.28, d1 / 2, d1 + 0.06));
      put(b, M.brick, fbox(fx, z, 0.96, 9.78, EAVE - 9.78, d2 / 2, d2));
      put(b, M.clinker, fbox(fx, z, 1.04, EAVE - 0.2, 0.24, d2 / 2, d2 + 0.06));
      // Brick pinnacle finial rising above the eaves on each buttress
      const px = (s > 0 ? X1 : X0) + s * (d2 * 0.45);
      put(b, M.brick, [0.65, 1.8, 0.65, px, EAVE, z, 63 & ~NY]);
      put(b, M.clinker, { ring: [0.46, 0.05, 1.1, 4, px, EAVE + 1.8, z], a0: Math.PI / 4 });
    }
    for (const z of wz) {
      // The clinker backing stands 4 cm and the pane 9 cm off the brick wall (never within 2 cm of each other)
      win(b, M, fx, z, 4.2, 2.4, 10.6, { shape: 'point', trim: M.sandstone, mullions: 1, glassOff: 0.09 });
      panel(b, M.clinker, fx, pointOutline(2.7, 10.9), z, 4.1, 0.04);
      win(b, M, fx, z, 1.65, 1.1, 1.85, { shape: 'point', trim: M.clinker, sill: false });
    }
  }

  // West front (+z, flanking the tower): twin brick gables to 26.6 m with blind arches, circular oculi and pinnacles
  for (const [gx0, gx1] of [[X0, TX - 3.6], [TX + 3.6, X1]]) {
    const gc = (gx0 + gx1) / 2;
    const gw = gx1 - gx0;
    const gh = 26.6 - EAVE;
    gableSlab(obj, [[-gw / 2, 0], [gw / 2, 0], [0, gh]], 0.9, M.brick, gc, EAVE, Z1 - 0.2, 'z');
    const gf = face('z', Z1 + 0.25, 1);
    band(b, M.clinker, gf, gx0, gx1, EAVE - 0.3, 0.35, 0.18);
    for (const du of [-gw * 0.24, gw * 0.24]) {
      panel(b, M.clinker, gf, pointOutline(1.25, 3.6), gc + du, EAVE + 0.4, 0.05);
      panel(b, M.brick, gf, pointOutline(0.95, 3.2), gc + du, EAVE + 0.5, 0.10);
    }
    panel(b, M.clinker, gf, discOutline(1.25, 12), gc, EAVE + 4.3, 0.05);
    panel(b, M.glassLit, gf, discOutline(0.95, 12), gc, EAVE + 4.6, 0.10);
    put(b, M.darkMetal, [0.1, 1.0, 0.1, gc, 26.6, Z1 - 0.2]);
    put(b, M.darkMetal, [0.6, 0.1, 0.16, gc, 27.25, Z1 - 0.2]); // bar 3 cm proud of the shaft each side
    // Outer corner pinnacle
    const ox = gx0 < 0 ? X0 + 0.4 : X1 - 0.4;
    put(b, M.brick, [0.95, 6.2, 0.95, ox, EAVE, Z1 - 0.2, 63 & ~NY]);
    put(b, M.clinker, { ring: [0.68, 0.06, 1.5, 4, ox, EAVE + 6.2, Z1 - 0.2], a0: Math.PI / 4 });
  }

  // Flanking west entrance pavilions (low chamfered/octagonal brick vestibules with green copper caps to 11.2 m)
  for (const s of [-1, 1]) {
    const px = s > 0 ? 6.15 : -6.05;
    const pz = 16.95;
    const pw = 4.9, pd = 5.1, ph = 7.6;
    box(obj, pw, ph, pd, M.brick, px, 0, pz);
    pitchedRoof(obj, pw + 0.4, pd + 0.4, 3.6, M.copper, px, ph, pz, { hip: 0.75 });
    const fp = face('z', pz + pd / 2, 1);
    band(b, M.clinker, fp, px - pw / 2, px + pw / 2, 0, 1.2, 0.18);
    band(b, M.clinker, fp, px - pw / 2, px + pw / 2, ph - 0.3, 0.3, 0.22);
    panel(b, M.clinker, fp, pointOutline(2.1, 3.6), px, 0.4, 0.05);
    panel(b, M.wood, fp, pointOutline(1.45, 3.0), px, 0.4, 0.075);
    panel(b, M.clinker, fp, [[-1.35, 0], [1.35, 0], [0, 1.75]], px, 3.6, 0.09);
    win(b, M, fp, px, 5.1, 0.95, 1.9, { shape: 'point', trim: M.clinker, sill: false });
    put(b, M.stoneGrey, [2.4, 0.45, 0.85, px, 0, pz + pd / 2 + 0.42]);
    const fs = face('x', px + s * (pw / 2), s);
    win(b, M, fs, pz, 2.8, 1.1, 3.4, { shape: 'point', trim: M.clinker });
  }

  // East end (-z): central high gable (31.5 m) and flanking aisle gables (24.5 m), polygonal apse and low sacristies
  {
    // 5 cm under the side slabs' bottoms (y = EAVE) so their overhang past the nave's east face has no coplanar underside
    gableSlab(obj, [[-5.6, 0], [5.6, 0], [0, 31.5 - EAVE + 0.05]], 0.9, M.brick, XC, EAVE - 0.05, Z0 + 0.2, 'z');
    const feG = face('z', Z0 - 0.25, -1);
    panel(b, M.clinker, feG, discOutline(1.4, 12), XC, EAVE + 5.8, 0.05);
    panel(b, M.glassLit, feG, discOutline(1.05, 12), XC, EAVE + 6.15, 0.10);
    put(b, M.darkMetal, [0.1, 1.1, 0.1, XC, 31.5, Z0 + 0.2]);
    put(b, M.darkMetal, [0.65, 0.1, 0.16, XC, 32.2, Z0 + 0.2]);
    for (const [gx0, gx1] of [[X0, -4.5], [4.7, X1]]) {
      const gc = (gx0 + gx1) / 2;
      const gw = gx1 - gx0;
      gableSlab(obj, [[-gw / 2, 0], [gw / 2, 0], [0, 24.5 - EAVE]], 0.75, M.brick, gc, EAVE, Z0 + 0.2, 'z');
      panel(b, M.clinker, feG, discOutline(1.05, 10), gc, EAVE + 3.2, 0.05);
      panel(b, M.glassLit, feG, discOutline(0.75, 10), gc, EAVE + 3.5, 0.10);
    }
    // Polygonal east apse (eaves 14.5 m, copper roof to 21.8 m, 5 lancet windows, end buttresses reaching -21.85)
    put(b, M.brick, { ring: [AR, AR, AH, 8, AX, 0, AZ], a0: Math.PI / 8, cap: true });
    put(b, M.copper, { ring: [AR + 0.25, 0.15, 21.8 - AH, 8, AX, AH, AZ], a0: Math.PI / 8 });
    for (const a of [Math.PI, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 0.5, Math.PI * 1.5]) {
      const rf = rface(AX, AZ, AR * Math.cos(Math.PI / 8), a);
      win(b, M, rf, 0, 4.0, 1.5, 8.2, { shape: 'point', trim: M.sandstone, mullions: 1 });
    }
    for (const dx of [-2.2, 2.2]) {
      put(b, M.brick, [1.0, 11.5, 1.3, AX + dx, 0, -21.2]);
      put(b, M.clinker, [1.08, 0.28, 1.38, AX + dx, 11.4, -21.2]);
    }
    // Flanking low east sacristies/side chapels (eaves 6.2 m, copper roofs to 8.4 m, corner buttresses to ±11.15)
    for (const s of [-1, 1]) {
      const sx = s > 0 ? 7.35 : -7.25;
      const sz = -16.4;
      box(obj, 5.8, 6.2, 6.4, M.brick, sx, 0, sz);
      pitchedRoof(obj, 6.1, 6.7, 2.2, M.copper, sx, 6.2, sz, { hip: 0.6 });
      const fs = face('x', sx + s * 2.9, s);
      band(b, M.clinker, fs, sz - 3.2, sz + 2.85, 0, 1.1, 0.18); // stops at the nave buttress, whose face stands 2 cm further out
      for (const dz of [-1.4, 1.45]) win(b, M, fs, sz + dz, 2.0, 1.0, 2.8, { shape: 'point', trim: M.clinker }); // sills clear of the corner buttress faces
      // Corner buttresses matching OSM outer span ±11.15
      put(b, M.brick, [0.9, 5.6, 0.9, s * 10.7, 0, -17.2]);
      put(b, M.brick, [0.9, 5.6, 0.9, s * 10.7, 0, -14.8]);
    }
  }

  // West tower (square brick shaft to 34.0 m, octagonal brick belfry to 43.2 m, dark slate spire to 60.0 m, cross 62.6 m)
  {
    const SH = 34.0;
    box(obj, TW, SH, TD, M.brick, TX, 0, TZ);
    const fT = face('z', TZ + TD / 2, 1);
    const fTL = face('x', TX - TW / 2, -1);
    const fTR = face('x', TX + TW / 2, 1);
    for (const f of [fT, fTL, fTR]) {
      const c = f.axis === 'z' ? TX : TZ;
      const span = f.axis === 'z' ? TW : TD;
      // Only the front courses wrap the corners; the flank courses stop at the front plane, so no two overlap
      const k = f === fT ? 1 : 0;
      band(b, M.clinker, f, c - span / 2, c + span / 2, 0, 1.6, 0.24);
      band(b, M.clinker, f, c - span / 2 - 0.15 * k, c + span / 2 + 0.15 * k, 13.6, 0.35, 0.25);
      band(b, M.clinker, f, c - span / 2 - 0.2 * k, c + span / 2 + 0.2 * k, 27.6, 0.4, 0.28);
      band(b, M.clinker, f, c - span / 2 - 0.3 * k, c + span / 2 + 0.3 * k, SH - 0.7, 0.65, 0.36); // top 5 cm under the buttress tops
    }
    // Heavy stepped corner buttresses on all four tower corners (front pair reaching z = 21.85), crowned by pinnacles
    for (const dx of [-1, 1]) {
      for (const dz of [-1, 1]) {
        const bx = TX + dx * (TW / 2 + 0.15);
        const bz = TZ + dz * (TD / 2 + 0.15);
        put(b, M.brick, [1.25, 16.0, 1.35, bx, 0, bz]);
        put(b, M.clinker, [1.33, 0.3, 1.43, bx, 15.9, bz]);
        put(b, M.brick, [1.0, SH - 16.2, 1.05, bx, 16.2, bz]);
        // Front diagonal spurs matching OSM corner buttresses to z = 21.85
        if (dz > 0) put(b, M.brick, [1.1, 11.5, 1.2, bx + dx * 0.25, 0, 21.25]);
        // Four slender corner pinnacles at the top of the square shaft (34.0..39.2 m)
        put(b, M.brick, [0.95, 3.2, 0.95, bx - dx * 0.15, SH, bz - dz * 0.15]);
        put(b, M.clinker, { ring: [0.68, 0.06, 2.0, 4, bx - dx * 0.15, SH + 3.2, bz - dz * 0.15], a0: Math.PI / 4 });
      }
    }
    // Main west portal (+z): stone steps, pointed clinker arch surround, oak doors, steep brick/clinker wimperga gablet
    put(b, M.stoneGrey, [4.2, 0.5, 1.2, TX, 0, TZ + TD / 2 + 0.6]);
    panel(b, M.clinker, fT, pointOutline(3.4, 5.8), TX, 0.45, 0.08);
    panel(b, M.wood, fT, pointOutline(2.2, 4.5), TX, 0.45, 0.11);
    panel(b, M.clinker, fT, [[-2.1, 0], [2.1, 0], [0, 3.2]], TX, 5.2, 0.13);
    panel(b, M.brick, fT, [[-1.7, 0], [1.7, 0], [0, 2.55]], TX, 5.35, 0.15);
    // Rose window (rozeta) above the main portal
    panel(b, M.clinker, fT, discOutline(1.9, 14), TX, 9.4, 0.05);
    panel(b, M.glassLit, fT, discOutline(1.5, 14), TX, 9.8, 0.075);
    put(b, M.sandstone, fbox(fT, TX, 0.16, 9.8, 3.0, 0.09, 0.12));
    put(b, M.sandstone, fbox(fT, TX, 3.0, 11.22, 0.16, 0.12, 0.18)); // 6 cm proud of the vertical bar
    // Tall central pointed lancet window on front (+z) and side lancets on -x/+x
    win(b, M, fT, TX, 14.6, 2.6, 11.8, { shape: 'point', trim: M.sandstone, mullions: 2, glassOff: 0.09 });
    panel(b, M.clinker, fT, pointOutline(2.95, 12.15), TX, 14.5, 0.04);
    for (const f of [fTL, fTR]) {
      win(b, M, f, TZ, 17.0, 1.7, 9.2, { shape: 'point', trim: M.sandstone, mullions: 1 });
    }
    // Clock faces near the top of the square shaft (y = 30.8 m)
    for (const f of [fT, fTL, fTR]) {
      const c = f.axis === 'z' ? TX : TZ;
      panel(b, M.darkMetal, f, discOutline(1.05, 12), c, 29.75, 0.05);
      put(b, M.plasterWhite, fbox(f, c, 0.1, 30.8, 0.78, 0.075, 0.06));
      put(b, M.plasterWhite, fbox(f, c + 0.33, 0.62, 30.76, 0.1, 0.105, 0.1)); // 5 cm proud of the other hand
    }
    // Octagonal brick belfry (34.0..43.2 m) with 8 pointed louver openings and 8 steep triangular gablets
    const BR = 2.65, BH = 9.2;
    put(b, M.brick, { ring: [BR, BR, BH, 8, TX, SH, TZ], a0: Math.PI / 8, cap: true });
    const bAngles = spread(0, Math.PI * 1.75, 8);
    ringPanes(b, M.darkMetal, TX, TZ, BR * Math.cos(Math.PI / 8), bAngles, SH + 1.2, 1.15, 6.4, 'point');
    for (const a of bAngles) {
      const rf = rface(TX, TZ, BR * Math.cos(Math.PI / 8), a);
      panel(b, M.brick, rf, [[-1.08, 0], [1.08, 0], [0, 3.0]], 0, SH + BH - 1.0, 0.06);
      panel(b, M.clinker, rf, [[-1.16, 0], [1.16, 0], [0, 3.25]], 0, SH + BH - 1.05, 0.03);
    }
    // Slender dark slate octagonal spire (43.0..60.0 m, matching 2024 lidar 59.96 m) + four small spire dormers
    const SY = SH + BH - 0.2;
    put(b, M.slate, { ring: [2.55, 0.08, 60.0 - SY, 8, TX, SY, TZ], a0: Math.PI / 8 });
    for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
      const rf = rface(TX, TZ, 1.48, a);
      panel(b, M.darkMetal, rf, pointOutline(0.45, 1.45), 0, 50.0, 0.08);
    }
    // Iron spire cross (60.0..62.6 m, documented 2.6 m height)
    put(b, M.darkMetal, [0.14, 2.6, 0.14, TX, 60.0, TZ]);
    put(b, M.darkMetal, [1.3, 0.14, 0.2, TX, 61.75, TZ]);
  }
  emit(obj, b);

  group.add(obj);
  // Colliders in local (u, w) derived from masonry dimensions; fitToSite turns each into an OBB aligned with site.ang
  collider(colliders, X0, X1, Z0, Z1, RIDGE); // main hall nave
  for (const z of bz) {
    const d1 = z > -10 && z < 11 ? 1.15 : 0.95;
    collider(colliders, X0 - d1, X0, z - 0.55, z + 0.55, EAVE); // west-flank buttresses (all 5)
    collider(colliders, X1, X1 + d1, z - 0.55, z + 0.55, EAVE); // east-flank buttresses (all 5)
  }
  // West tower shaft + 4 corner buttresses + 2 front diagonal spurs (leaves central portal steps free)
  collider(colliders, TX - TW / 2, TX + TW / 2, TZ - TD / 2, TZ + TD / 2, ZBAWICIEL.top);
  for (const dx of [-1, 1]) {
    for (const dz of [-1, 1]) {
      const bx = TX + dx * (TW / 2 + 0.15);
      const bzT = TZ + dz * (TD / 2 + 0.15);
      collider(colliders, bx - 0.625, bx + 0.625, bzT - 0.675, bzT + 0.675, 16.0);
      if (dz > 0) collider(colliders, bx + dx * 0.25 - 0.55, bx + dx * 0.25 + 0.55, 20.65, 21.85, 11.5);
    }
  }
  collider(colliders, -8.5, -3.6, Z1, 19.5, 11.2); // west entrance pavilion (left)
  collider(colliders, 3.7, 8.6, Z1, 19.5, 11.2); // west entrance pavilion (right)
  // Polygonal east apse (3 inscribed boxes matching the 8-sided ring perimeter) + 2 end buttresses
  const apA = AR * Math.cos(Math.PI / 8);
  const apF = AR * Math.sin(Math.PI / 8);
  const apD = apA / Math.SQRT2;
  collider(colliders, AX - apA, AX + apA, AZ - apF, Z0, 21.8);
  collider(colliders, AX - apF, AX + apF, AZ - apA, Z0, 21.8);
  collider(colliders, AX - apD, AX + apD, AZ - apD, Z0, 21.8);
  for (const dx of [-2.2, 2.2]) {
    collider(colliders, AX + dx - 0.5, AX + dx + 0.5, -21.85, -20.55, 11.5);
  }
  // East sacristies + individual corner buttresses
  for (const s of [-1, 1]) {
    const sx = s > 0 ? 7.35 : -7.25;
    const sz = -16.4;
    collider(colliders, sx - 2.9, sx + 2.9, sz - 3.2, sz + 3.2, 8.4);
    for (const zb of [-17.2, -14.8]) {
      const x0b = s > 0 ? sx + 2.9 : -11.15;
      const x1b = s > 0 ? 11.15 : sx - 2.9;
      collider(colliders, x0b, x1b, zb - 0.45, zb + 0.45, 5.6);
    }
  }
  fitToSite([obj], site('Kościół Najświętszego Zbawiciela'), colliders, c0, { height: ZBAWICIEL.top });
}

// -------------------------------------------------------------------------------------------------------------------
// Kościół św. Marcina (ul. Święty Marcin 13/15, late-Gothic 14th–early 16th c., rebuilt 1950–54 in Gothic form; the
// 1925–29 45 m west tower by Stefan Cybichowski was blown up in Jan 1945 and never rebuilt): a three-aisled red-brick
// Gothic church under a steep central red-tile roof and lower lean-to side-aisle roofs, with stepped brick buttresses,
// late-Gothic arcade frieze, pointed west portal with Edward Haupt's 1953 sandstone St. Martin tympanum, steep
// triangular west brick gable with five narrow white plastered blendes and iron cross, north side portal with circular
// oculus, and a tall 5/8 polygonal east brick chancel/apse with lancet windows, stepped buttresses and the 1953 east
// ridge weathervane finial (pl.wikipedia "Kościół św. Marcina w Poznaniu", Wikimedia Commons photos). Heights from
// 2024-09-17 GUGiK NMPT − NMT (sheet N-33-130-D-d-1-2): side-aisle eaves 9.6 m, nave eaves 14.2 m, nave ridge 27.8 m,
// west gable 28.2 m, cross/weathervane top 29.4 m (sampled summit 29.12 m pointwise / 29.31 m vs ±20 m NMT median).
// Envelope 35.75 × 25.68 m, ang −4.42° (−0.0771 rad).
// -------------------------------------------------------------------------------------------------------------------
function buildSwMarcin(group, colliders, M) {
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const b = parts(0.20);
  const EAVE_A = 9.6;
  const EAVE_N = 14.2;
  const RIDGE = 27.8;
  const XW = -16.65;
  const XN = 10.2;
  const XNE = 14.2;
  const XSE = 14.6;
  const XSM = 6.0;
  const ZN = -11.5;
  const ZN_NAVE = -5.6;
  const ZS_NAVE = 5.4;
  const ZS = 11.6;
  const ZSE = 9.8;
  const ZC = (ZN_NAVE + ZS_NAVE) / 2; // -0.1

  // --- Main central nave and steep red-tile roof (ridge along local x) ---
  // Nave wall rises 0.35 m inside the roof and pitchedRoof starts at EAVE_N - 0.25 with closed soffits underneath
  // so no sky sliver can appear along the nave eaves from grazing ground views.
  const NAVE_ROOF_Y = EAVE_N - 0.25;
  box(obj, XN - XW, EAVE_N + 0.35, ZS_NAVE - ZN_NAVE, M.brick, (XW + XN) / 2, 0, ZC);
  pitchedRoof(obj, XN - XW + 0.3, ZS_NAVE - ZN_NAVE + 0.4, RIDGE - NAVE_ROOF_Y, M.tileRed, (XW + XN) / 2, NAVE_ROOF_Y, ZC, { ridge: 'x' });
  put(b, M.brick, {
    poly: [[XW - 0.15, NAVE_ROOF_Y, ZS_NAVE], [XN + 0.15, NAVE_ROOF_Y, ZS_NAVE],
      [XN + 0.15, NAVE_ROOF_Y, ZS_NAVE + 0.2], [XW - 0.15, NAVE_ROOF_Y, ZS_NAVE + 0.2]],
    n: [0, -1, 0]
  });
  put(b, M.brick, {
    poly: [[XW - 0.15, NAVE_ROOF_Y, ZN_NAVE - 0.2], [XN + 0.15, NAVE_ROOF_Y, ZN_NAVE - 0.2],
      [XN + 0.15, NAVE_ROOF_Y, ZN_NAVE], [XW - 0.15, NAVE_ROOF_Y, ZN_NAVE]],
    n: [0, -1, 0]
  });

  // --- North side aisle (facing ul. Święty Marcin) under lean-to tiled roof ---
  box(obj, XNE - XW, EAVE_A, ZN_NAVE - ZN, M.brick, (XW + XNE) / 2, 0, (ZN + ZN_NAVE) / 2);
  put(b, M.tileRed, {
    poly: [[XW - 0.15, EAVE_A - 0.1, ZN - 0.25], [XNE + 0.15, EAVE_A - 0.1, ZN - 0.25],
      [XNE + 0.15, EAVE_N + 0.1, ZN_NAVE], [XW - 0.15, EAVE_N + 0.1, ZN_NAVE]],
    n: [0, 0.78, -0.62]
  });
  // West and east brick lean-to end gables for north aisle
  put(b, M.brick, { poly: [[XW, EAVE_A, ZN], [XW, EAVE_A, ZN_NAVE], [XW, EAVE_N, ZN_NAVE]], n: [-1, 0, 0] });
  put(b, M.brick, { poly: [[XNE, EAVE_A, ZN_NAVE], [XNE, EAVE_A, ZN], [XNE, EAVE_N, ZN_NAVE]], n: [1, 0, 0] });

  // --- South side aisle (west main part + slightly narrower east sacristy/chapel wing) ---
  box(obj, XSM - XW, EAVE_A, ZS - ZS_NAVE, M.brick, (XW + XSM) / 2, 0, (ZS_NAVE + ZS) / 2);
  put(b, M.tileRed, {
    poly: [[XSM + 0.1, EAVE_A - 0.1, ZS + 0.25], [XW - 0.15, EAVE_A - 0.1, ZS + 0.25],
      [XW - 0.15, EAVE_N + 0.1, ZS_NAVE], [XSM + 0.1, EAVE_N + 0.1, ZS_NAVE]],
    n: [0, 0.78, 0.62]
  });
  put(b, M.brick, { poly: [[XW, EAVE_A, ZS_NAVE], [XW, EAVE_A, ZS], [XW, EAVE_N, ZS_NAVE]], n: [-1, 0, 0] });
  put(b, M.brick, { poly: [[XSM, EAVE_A, ZS], [XSM, EAVE_A, ZSE], [XSM, EAVE_N, ZS_NAVE]], n: [1, 0, 0] });

  box(obj, XSE - XSM, EAVE_A, ZSE - 3.0, M.brick, (XSM + XSE) / 2, 0, (3.0 + ZSE) / 2);
  put(b, M.tileRed, {
    poly: [[XSE + 0.15, EAVE_A - 0.1, ZSE + 0.25], [XSM - 0.1, EAVE_A - 0.1, ZSE + 0.25],
      [XSM - 0.1, EAVE_N + 0.1, 3.0], [XSE + 0.15, EAVE_N + 0.1, 3.0]],
    n: [0, 0.78, 0.62]
  });
  put(b, M.brick, { poly: [[XSE, EAVE_A, ZSE], [XSE, EAVE_A, 3.0], [14.1, EAVE_N, 3.0]], n: [1, 0, 0] });

  // --- East polygonal (5/8) brick chancel/apse and steep hipped tiled roof ---
  const apsePoly = [
    [XN, -5.6],
    [14.1, -5.3],
    [15.85, -2.9],
    [15.85, 1.7],
    [14.1, 4.1],
    [XN, 4.4]
  ];
  {
    const AX = XN;
    // Compute face normals once and share a single mitered offset eave vertex at each polygon corner so neighbouring
    // roof triangles share exact edges with no daylight seam.
    const faceNormals = [];
    for (let i = 0; i < apsePoly.length - 1; i++) {
      const [x0, z0] = apsePoly[i];
      const [x1, z1] = apsePoly[i + 1];
      const ox = z1 - z0;
      const oz = -(x1 - x0);
      const l = Math.hypot(ox, oz) || 1;
      faceNormals.push([ox / l, oz / l]);
    }
    const EAVE_OV = 0.22;
    const apseEaves = apsePoly.map(([px, pz], i) => {
      if (i === 0) return [px + faceNormals[0][0] * EAVE_OV, pz + faceNormals[0][1] * EAVE_OV];
      if (i === apsePoly.length - 1) {
        const n = faceNormals[faceNormals.length - 1];
        return [px + n[0] * EAVE_OV, pz + n[1] * EAVE_OV];
      }
      const [nx0, nz0] = faceNormals[i - 1];
      const [nx1, nz1] = faceNormals[i];
      const bx = nx0 + nx1;
      const bz = nz0 + nz1;
      const dot = nx0 * bx + nz0 * bz;
      const scale = dot > 1e-4 ? EAVE_OV / dot : EAVE_OV;
      return [px + bx * scale, pz + bz * scale];
    });
    for (let i = 0; i < apsePoly.length - 1; i++) {
      const [x0, z0] = apsePoly[i];
      const [x1, z1] = apsePoly[i + 1];
      const [nx, nz] = faceNormals[i];
      const mx = (x0 + x1) / 2;
      const mz = (z0 + z1) / 2;
      put(b, M.brick, { poly: [[x0, 0, z0], [x1, 0, z1], [x1, EAVE_N + 0.35, z1], [x0, EAVE_N + 0.35, z0]], n: [nx, 0, nz] });
      const e0 = apseEaves[i];
      const e1 = apseEaves[i + 1];
      put(b, M.tileRed, { poly: [[e0[0], EAVE_N - 0.1, e0[1]], [e1[0], EAVE_N - 0.1, e1[1]], [AX, RIDGE, ZC]], n: [nx, 0.48, nz] });
      // Closed eave soffit underside between wall face and mitered eave edge so no sky shows under the overhang
      put(b, M.brick, { poly: [[x0, EAVE_N - 0.1, z0], [e0[0], EAVE_N - 0.1, e0[1]], [e1[0], EAVE_N - 0.1, e1[1]], [x1, EAVE_N - 0.1, z1]], n: [0, -1, 0] });
      if (i >= 1 && i <= 3) {
        const f = gface(mx, mz, Math.atan2(nx, nz));
        win(b, M, f, 0, 3.2, 1.7, 9.4, { shape: 'point', trim: M.clinker, mullions: 1 });
      }
    }
    // East apse stepped brick buttresses (matching OSM projections to u = +17.88 and u = +17.29)
    put(b, M.brick, [2.03, 7.2, 1.04, 16.865, 0, 0.75]);
    put(b, M.clinker, [2.11, 0.24, 1.12, 16.865, 7.1, 0.75]);
    put(b, M.brick, [1.35, 5.4, 0.92, 16.52, 7.34, 0.75]);
    put(b, M.clinker, [1.43, 0.22, 1.0, 16.52, 12.64, 0.75]);

    put(b, M.brick, [1.79, 7.2, 0.97, 16.395, 0, -4.515]);
    put(b, M.clinker, [1.87, 0.24, 1.05, 16.395, 7.1, -4.515]);
    put(b, M.brick, [1.2, 5.4, 0.88, 16.1, 7.34, -4.515]);
    put(b, M.clinker, [1.28, 0.22, 0.96, 16.1, 12.64, -4.515]);

    // East ridge weathervane finial ("1953" banner, reaching MARCIN.top = 29.4 m)
    put(b, M.darkMetal, [0.1, MARCIN.top - RIDGE, 0.1, XN - 0.2, RIDGE, ZC]);
    put(b, M.darkMetal, { ring: [0.22, 0.22, 0.24, 8, XN - 0.2, RIDGE + 0.5, ZC], cap: true });
    put(b, M.darkMetal, [0.95, 0.26, 0.06, XN + 0.28, MARCIN.top - 0.45, ZC]);
  }

  // --- West front (-x, u = XW = -16.65): steep triangular brick gable with 5 white blendes, portal, lancets ---
  {
    const GW = ZS_NAVE - ZN_NAVE + 0.4; // 11.4 m
    const GH = 28.2 - EAVE_N; // 14.0 m
    gableSlab(obj, [[-GW / 2, 0], [GW / 2, 0], [0, GH]], 1.0, M.brick, XW + 0.2, EAVE_N, ZC, 'x');
    const gf = face('x', XW - 0.3, -1);
    band(b, M.clinker, gf, ZN_NAVE - 0.2, ZS_NAVE + 0.2, EAVE_N - 0.35, 0.35, 0.18);
    // Five tall narrow white plastered blind arches (blendy) ascending to the gable peak
    for (const [dz, h] of [[-3.7, 3.8], [-1.85, 7.5], [0, 11.0], [1.85, 7.5], [3.7, 3.8]]) {
      panel(b, M.clinker, gf, archOutline(1.02, h + 0.2), ZC + dz, EAVE_N + 0.35, 0.02);
      panel(b, M.plasterWhite, gf, archOutline(0.76, h), ZC + dz, EAVE_N + 0.45, 0.04);
    }
    // Iron cross at west gable apex (28.2..29.4 m)
    put(b, M.darkMetal, [0.1, MARCIN.top - 28.2, 0.1, XW + 0.2, 28.2, ZC]);
    put(b, M.darkMetal, [0.1, 0.1, 0.65, XW + 0.2, 29.0, ZC]);

    const fW = face('x', XW, -1);
    band(b, M.clinker, fW, ZN, ZS, 0, 1.1, 0.16);
    // Two massive stepped central nave front buttresses (reaching u = -17.80)
    for (const z of [-4.71, 4.53]) {
      put(b, M.brick, fbox(fW, z, 0.92, 0, 8.6, 0.575, 1.15));
      put(b, M.clinker, fbox(fW, z, 0.98, 8.5, 0.24, 0.6, 1.2));
      put(b, M.brick, fbox(fW, z, 0.82, 8.74, 4.86, 0.4, 0.8));
      put(b, M.clinker, fbox(fW, z, 0.88, 13.5, 0.22, 0.42, 0.84));
    }
    // SW corner west-facing buttress (reaching u = -17.88) and NW corner buttress
    put(b, M.brick, fbox(fW, 10.755, 1.01, 0, 5.2, 0.615, 1.23));
    put(b, M.clinker, fbox(fW, 10.755, 1.07, 5.1, 0.22, 0.64, 1.28));
    put(b, M.brick, fbox(fW, 10.755, 0.88, 5.32, 3.5, 0.42, 0.84));
    put(b, M.brick, [0.7, 8.2, 0.85, -17.0, 0, -11.925]);
    put(b, M.clinker, [0.76, 0.22, 0.91, -17.0, 4.8, -11.925]);

    // Central pointed west portal with stone steps, dark oak doors, and sandstone St. Martin tympanum
    put(b, M.stoneGrey, [0.8, 0.35, 3.2, XW - 0.4, 0, ZC]);
    panel(b, M.clinker, fW, pointOutline(3.3, 5.0), ZC, 0.3, 0.06);
    panel(b, M.wood, fW, rectOutline(2.2, 3.0), ZC, 0.3, 0.08);
    put(b, M.clinker, fbox(fW, ZC, 2.55, 3.22, 0.18, 0.08, 0.16));
    panel(b, M.sandstone, fW, [[-1.12, 0], [1.12, 0], [0.95, 0.65], [0.52, 1.18], [0, 1.5], [-0.52, 1.18], [-0.95, 0.65]], ZC, 3.4, 0.09);
    // Tall central pointed window above portal + flanking side-aisle pointed windows
    win(b, M, fW, ZC, 5.8, 2.3, 6.2, { shape: 'point', trim: M.clinker, mullions: 1 });
    win(b, M, fW, -8.5, 3.2, 1.8, 4.4, { shape: 'point', trim: M.clinker, mullions: 1 });
    win(b, M, fW, 8.0, 3.2, 1.8, 4.4, { shape: 'point', trim: M.clinker, mullions: 1 });
  }

  // --- North flank (-z, w = ZN = -11.5, facing ul. Święty Marcin) ---
  {
    const fN = face('z', ZN, -1);
    band(b, M.clinker, fN, XW, XNE, 0, 1.1, 0.16);
    // Late-Gothic recessed arcade frieze (fryz arkadowy) under the eaves
    band(b, M.clinker, fN, XW, XNE, EAVE_A - 0.75, 0.22, 0.14);
    band(b, M.clinker, fN, XW, XNE, EAVE_A - 0.25, 0.25, 0.2);
    for (let u = XW + 0.6; u < XNE - 0.4; u += 0.95) {
      put(b, M.brick, fbox(fN, u, 0.28, EAVE_A - 0.55, 0.32, 0.08, 0.16));
    }
    // 4 stepped north-flank buttresses (reaching w = -12.65..-12.84) + NE corner buttress
    for (const [u, d1] of [[-10.35, 1.15], [-4.72, 1.1], [0.67, 1.25], [7.95, 1.34]]) {
      put(b, M.brick, fbox(fN, u, 1.02, 0, 5.2, d1 / 2, d1));
      put(b, M.clinker, fbox(fN, u, 1.08, 5.1, 0.22, d1 / 2, d1 + 0.06));
      put(b, M.brick, fbox(fN, u, 0.9, 5.32, 3.5, d1 * 0.34, d1 * 0.68));
      put(b, M.clinker, fbox(fN, u, 0.96, 8.75, 0.2, d1 * 0.34, d1 * 0.68 + 0.05));
    }
    put(b, M.brick, [0.9, 8.2, 0.75, 14.65, 0, -11.875]);
    put(b, M.clinker, [0.96, 0.22, 0.81, 14.65, 4.8, -11.875]);
    // Westernmost bay: north pointed portal with stone steps + circular oculus above
    put(b, M.stoneGrey, [2.8, 0.4, 0.85, -13.4, 0, ZN - 0.425]);
    panel(b, M.clinker, fN, pointOutline(2.6, 4.2), -13.4, 0.35, 0.06);
    panel(b, M.wood, fN, pointOutline(2.0, 3.7), -13.4, 0.35, 0.08);
    panel(b, M.clinker, fN, discOutline(0.95, 12), -13.4, 5.3, 0.04);
    panel(b, M.glassLit, fN, discOutline(0.7, 12), -13.4, 5.55, 0.06);
    // Pointed flank windows in bays 2..5
    for (const u of [-7.5, -2.0, 4.3, 11.1]) {
      win(b, M, fN, u, 3.0, 1.7, 4.8, { shape: 'point', trim: M.clinker, mullions: 1 });
    }
  }

  // --- South flank (+z, w = ZS = +11.6 west / ZSE = +9.8 east) ---
  {
    const fS = face('z', ZS, 1);
    band(b, M.clinker, fS, XW, XSM, 0, 1.1, 0.16);
    band(b, M.clinker, fS, XW, XSM, EAVE_A - 0.28, 0.28, 0.2);
    for (const u of [-16.21, -10.71, -4.88, 1.12]) {
      const d1 = 1.24;
      put(b, M.brick, fbox(fS, u, 1.0, 0, 5.2, d1 / 2, d1));
      put(b, M.clinker, fbox(fS, u, 1.06, 5.1, 0.22, d1 / 2, d1 + 0.06));
      put(b, M.brick, fbox(fS, u, 0.88, 5.32, 3.5, d1 * 0.34, d1 * 0.68));
    }
    for (const u of [-13.5, -7.8, -1.9, 3.6]) {
      win(b, M, fS, u, 3.0, 1.7, 4.8, { shape: 'point', trim: M.clinker, mullions: 1 });
    }
    const fSE = face('z', ZSE, 1);
    band(b, M.clinker, fSE, XSM, XSE, 0, 1.1, 0.16);
    band(b, M.clinker, fSE, XSM, XSE, EAVE_A - 0.28, 0.28, 0.2);
    for (const u of [6.5, 11.6]) {
      put(b, M.brick, fbox(fSE, u, 0.96, 0, 5.2, 0.65, 1.3));
      put(b, M.clinker, fbox(fSE, u, 1.02, 5.1, 0.22, 0.68, 1.36));
      put(b, M.brick, fbox(fSE, u, 0.84, 5.32, 3.5, 0.42, 0.84));
    }
    for (const u of [9.0, 13.4]) {
      win(b, M, fSE, u, 3.0, 1.6, 4.6, { shape: 'point', trim: M.clinker, mullions: 1 });
    }
    // SE corner buttress flush against the SE aisle east wall (XSE = 14.6..15.8)
    put(b, M.brick, [1.2, 8.2, 1.0, XSE + 0.6, 0, 9.0]);
    put(b, M.clinker, [1.26, 0.22, 1.06, XSE + 0.6, 4.8, 9.0]);
  }

  // --- East aisle end walls (flanking the apse) ---
  {
    const fNE = face('x', XNE, 1);
    band(b, M.clinker, fNE, ZN, ZN_NAVE, EAVE_A - 0.28, 0.28, 0.18);
    panel(b, M.clinker, fNE, pointOutline(1.5, 2.8), -9.6, 0, 0.05);
    panel(b, M.wood, fNE, pointOutline(1.1, 2.4), -9.6, 0, 0.07);
    const fSEe = face('x', XSE, 1);
    band(b, M.clinker, fSEe, 4.0, ZSE, EAVE_A - 0.28, 0.28, 0.18);
    win(b, M, fSEe, 7.0, 3.6, 1.5, 3.6, { shape: 'point', trim: M.clinker, mullions: 1 });
    panel(b, M.wood, fSEe, archOutline(1.4, 2.6), 7.0, 0, 0.06);
  }

  emit(obj, b);
  group.add(obj);

  // Tight masonry OBB colliders in local (u, w); fitToSite turns each to site.ang = -0.0771 rad.
  // Split the taller central nave from the lower lean-to north aisle so airspace above the aisle stays free.
  collider(colliders, XW, XN, ZN_NAVE, ZS_NAVE, MARCIN.top); // central nave
  collider(colliders, XW, XNE, ZN, ZN_NAVE, EAVE_N); // north side aisle (lean-to roof <= 14.2 m)
  collider(colliders, XW, XSM, ZS_NAVE, ZS, EAVE_N); // south main aisle
  collider(colliders, XSM, XSE, 3.0, ZSE, EAVE_N); // south-east aisle
  // Polygonal east apse solid interior core (diagonal wall OBBs added from apsePoly after fitToSite below)
  collider(colliders, XN, 14.1, -5.3, 4.1, 22.0);
  collider(colliders, 14.1, 15.85, -2.9, 1.7, 18.0);
  // West front buttresses (leaves central portal steps and pavement completely free)
  collider(colliders, -17.8, XW, -5.17, -4.25, 13.6);
  collider(colliders, -17.8, XW, 4.08, 4.98, 13.6);
  collider(colliders, -17.88, XW, 10.25, 11.26, 8.8);
  collider(colliders, -17.35, XW, -12.35, ZN, 8.2);
  // North flank buttresses (leaves north portal steps and bays between buttresses free)
  for (const [u, d1] of [[-10.35, 1.15], [-4.72, 1.1], [0.67, 1.25], [7.95, 1.34]]) {
    collider(colliders, u - 0.51, u + 0.51, ZN - d1, ZN, 8.8);
  }
  collider(colliders, XNE, 15.1, -12.25, ZN, 8.2);
  // South flank buttresses
  for (const u of [-16.21, -10.71, -4.88, 1.12]) {
    collider(colliders, u - 0.5, u + 0.5, ZS, ZS + 1.24, 8.8);
  }
  for (const u of [6.5, 11.6]) {
    collider(colliders, u - 0.48, u + 0.48, ZSE, ZSE + 1.3, 8.8);
  }
  collider(colliders, XSE, XSE + 1.2, 8.5, 9.5, 8.2); // SE corner buttress flush with aisle end
  // East apse buttresses (leaves pavement around apse free)
  collider(colliders, 15.85, 17.88, 0.23, 1.27, 12.6);
  collider(colliders, 15.5, 17.29, -5.0, -4.03, 12.6);

  fitToSite([obj], site('Kościół św. Marcina'), colliders, c0, { height: MARCIN.top });

  // Diagonal east apse wall OBBs built directly from the actual apsePoly face endpoints (faces 1 and 3:
  // NE chamfer [14.1,-5.3]->[15.85,-2.9] and SE chamfer [15.85,1.7]->[14.1,4.1]) so players cannot walk into the
  // diagonal brick walls while exterior pavement stays flush and free.
  obj.updateMatrixWorld(true);
  const WALL_T = 0.9;
  for (const fi of [1, 3]) {
    const [x0, z0] = apsePoly[fi];
    const [x1, z1] = apsePoly[fi + 1];
    const p0 = new THREE.Vector3(x0, 0, z0).applyMatrix4(obj.matrixWorld);
    const p1 = new THREE.Vector3(x1, 0, z1).applyMatrix4(obj.matrixWorld);
    const dx = p1.x - p0.x;
    const dz = p1.z - p0.z;
    const len = Math.hypot(dx, dz) || 1;
    const tx = dx / len;
    const tz = dz / len;
    // Outward normal in world (x, z): (dz, -dx) / len
    const nx = tz;
    const nz = -tx;
    const cx = (p0.x + p1.x) * 0.5 - nx * (WALL_T * 0.5);
    const cz = (p0.z + p1.z) * 0.5 - nz * (WALL_T * 0.5);
    const hx = len * 0.5;
    const hz = WALL_T * 0.5;
    const cs = tx;
    const sn = -tz;
    const ex = Math.abs(cs) * hx + Math.abs(sn) * hz;
    const ez = Math.abs(sn) * hx + Math.abs(cs) * hz;
    colliders.push({
      minX: cx - ex, maxX: cx + ex, minZ: cz - ez, maxZ: cz + ez, maxY: 18.0,
      obb: { cx, cz, hx, hz, cs, sn }
    });
  }
}

// -------------------------------------------------------------------------------------------------------------------
// Nowa Synagoga / dawna pływalnia miejska (ul. Wroniecka 11a / ul. Stawna, OSM way/118031186, 1906–07 Cremer &
// Wolffenstein, converted in 1940–41 into a Wehrmacht swimming pool / Pływalnia Miejska until 2011): the exterior
// copper dome and corner cupolas were removed during the swimming-pool conversion (the interior dome survives),
// leaving today's massive square weathered-plaster central crossing tower under a four-sided dark-red clay-tile
// pyramidal hipped roof and ventilator lantern, four steep gabled cross arms with rectangular multi-bay vertical
// glazing as photographed, two squared-off pale-plaster flanking west gabled pavilions, a low west entrance vestibule
// with pitched metal awning and twin circular portholes, four low corner buttress piers on the north/south transepts,
// and twin tall east-corner chimneys (pl.wikipedia "Nowa Synagoga w Poznaniu", 2015–2023 Wikimedia Commons photos,
// Poznań council resolution Protokół nr 9/2023 p. 10, Radio Poznań May 2026 conservator report). Heights from
// 2024-09-17 GUGiK NMPT − NMT (sheet N-33-130-D-d-1-2): central tower eaves 25.5 m, pyramidal roof 31.6 m, ventilator
// summit 32.7 m (32.72 m pointwise / 32.89 m vs ±20 m NMT median), chimneys 27.25 m, east ridge 23.0 m, west ridge
// 21.4 m, N/S transept ridges 21.2 m, west flanking pavilions 10.6 m, west entrance canopy 4.9 m. Envelope
// 50.49 × 33.98 m, ang −0.43° (−0.00748 rad).
// -------------------------------------------------------------------------------------------------------------------
function buildNowaSynagoga(group, colliders, M) {
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const b = parts(0.25);

  // Local extents matching OSM way/118031186 (u along x west->east, w along z north->south)
  const X_PAV = -25.24; // west face of NW/SW flanking pavilions
  const X_WF = -21.90; // west main hall gable wall
  const X_PORCH = -22.22; // west entrance vestibule front
  const X_CW = -9.60; // central crossing tower west face
  const X_CE = 9.60; // central crossing tower east face
  const X_EF = 24.46; // east arm gable wall
  const X_EEND = 25.24; // east NE/SE corner bay face
  const Z_NTR = -16.43; // north transept gable wall
  const Z_NW = -13.60; // west north side-aisle / pavilion outer wall
  const Z_NE = -13.41; // east north outer wall
  const Z_CN = -9.60; // central crossing tower north face
  const Z_WHN = -7.35; // west central hall north wall
  const Z_WHS = 7.35; // west central hall south wall
  const Z_CS = 9.60; // central crossing tower south face
  const Z_SE = 13.38; // east south outer wall
  const Z_SW = 13.66; // west south side-aisle / pavilion outer wall
  const Z_STR = 16.50; // south transept gable wall

  const H_TOWER = 25.5;
  const H_HIP = 31.6;
  const H_W_EAVE = 13.2;
  const H_W_RIDGE = 21.4;
  const H_PAV_EAVE = 7.8;
  const H_PAV_RIDGE = 10.6;
  const H_TR_EAVE = 14.2;
  const H_TR_RIDGE = 21.2;
  const H_E_EAVE = 12.6;
  const H_E_RIDGE = 23.0;

  // --- 1. Central square crossing tower, pyramidal clay-tile hipped roof, ventilator lantern & twin chimneys ---
  // Wall rises 0.35 m inside the pyramidal roof base (y = 25.4) with closed soffits underneath so no daylight sliver
  // appears at the tower eaves from grazing ground views.
  const TW = X_CE - X_CW; // 19.2
  const TD = Z_CS - Z_CN; // 19.2
  const HIP_Y = H_TOWER - 0.1; // 25.4
  box(obj, TW, HIP_Y + 0.12, TD, M.plasterCream, 0, 0, 0);
  pitchedRoof(obj, TW + 0.5, TD + 0.5, H_HIP - HIP_Y, M.tileRed, 0, HIP_Y, 0, { ridge: 'x', hip: 1 });
  // Closed underside soffit ring around tower eaves (19.7 × 19.7 m)
  put(b, M.stoneGrey, [TW + 0.5, 0.35, TD + 0.5, 0, HIP_Y - 0.35, 0]);
  // Corbelled cornice band below tower eaves on all four sides
  put(b, M.stoneGrey, [TW + 0.32, 0.45, TD + 0.32, 0, H_TOWER - 0.75, 0, SIDES]);
  // Central square roof ventilator / lantern (30.8 -> 32.7 m exact summit)
  box(obj, 2.6, 1.55, 2.6, M.stoneGrey, 0, 30.8, 0);
  put(b, M.darkMetal, [2.66, 0.55, 2.66, 0, 31.65, 0, SIDES]);
  pitchedRoof(obj, 2.85, 2.85, SYNAGOGA.top - 32.30, M.tileRed, 0, 32.30, 0, { ridge: 'x', hip: 1 });
  // Twin tall east-corner chimneys on NE and SE corners of crossing tower (2024 LiDAR 27.22 / 27.31 m)
  for (const cz of [-8.6, 8.6]) {
    box(obj, 1.7, 27.1, 1.7, M.concrete, X_CE + 0.1, 0, cz);
    put(b, M.stoneGrey, [1.86, 0.2, 1.86, X_CE + 0.1, 27.05, cz]);
  }

  // --- 2. West arm (main entrance front facing ul. Wroniecka): central gabled hall, side aisles, pavilions & porch ---
  const W_ROOF_Y = H_W_EAVE - 0.2; // 13.0
  box(obj, X_CW - X_WF + 0.4, W_ROOF_Y + 0.15, Z_WHS - Z_WHN, M.plasterCream, (X_WF + X_CW + 0.4) / 2, 0, 0);
  // Two-slope pitched clay-tile roof (ridge along local x) so the west plaster gable stays flush and exposed
  put(b, M.tileRed, {
    poly: [[X_WF - 0.15, W_ROOF_Y, Z_WHN - 0.2], [X_CW + 0.4, W_ROOF_Y, Z_WHN - 0.2],
      [X_CW + 0.4, H_W_RIDGE, 0], [X_WF - 0.15, H_W_RIDGE, 0]],
    n: [0, 0.67, -0.74]
  });
  put(b, M.tileRed, {
    poly: [[X_CW + 0.4, W_ROOF_Y, Z_WHS + 0.2], [X_WF - 0.15, W_ROOF_Y, Z_WHS + 0.2],
      [X_WF - 0.15, H_W_RIDGE, 0], [X_CW + 0.4, H_W_RIDGE, 0]],
    n: [0, 0.67, 0.74]
  });
  // Closed west gable wall triangle & eaves soffits
  put(b, M.plasterCream, { poly: [[X_WF, W_ROOF_Y + 0.15, Z_WHN], [X_WF, W_ROOF_Y + 0.15, Z_WHS], [X_WF, H_W_RIDGE, 0]], n: [-1, 0, 0] }); // from the wall box's top
  put(b, M.stoneGrey, [X_CW - X_WF + 0.6, 0.2, 0.25, (X_WF + X_CW + 0.2) / 2, W_ROOF_Y - 0.2, Z_WHN - 0.08]);
  put(b, M.stoneGrey, [X_CW - X_WF + 0.6, 0.2, 0.25, (X_WF + X_CW + 0.2) / 2, W_ROOF_Y - 0.2, Z_WHS + 0.08]);
  // West gable 4-bay tall vertical glass-block window & small upper vent slot
  {
    const fW = face('x', X_WF, -1);
    for (const wz of [-2.25, -0.75, 0.75, 2.25]) {
      win(b, M, fW, wz, 5.4, 1.15, 8.4, { trim: M.stoneGrey, frame: 0.14 });
    }
    put(b, M.darkMetal, fbox(fW, 0, 0.55, 19.0, 1.1, 0.06, 0.12));
  }
  // Low west entrance vestibule (white plaster, granite plinth, recessed portal + steps, 2 portholes, zinc canopy)
  box(obj, X_WF - X_PORCH, 4.1, Z_WHS - Z_WHN, M.plasterWhite, (X_PORCH + X_WF) / 2, 0, 0); // ends on the hall's west wall
  {
    const fP = face('x', X_PORCH, -1);
    band(b, M.granite, fP, Z_WHN, Z_WHS, 0, 0.65, 0.10);
    // Recessed central main entrance portal + double doors + transom + granite steps
    put(b, M.darkMetal, fbox(fP, 0, 3.8, 0.45, 2.95, 0.06, 0.12));
    put(b, M.wood, fbox(fP, -0.78, 1.35, 0.45, 2.35, 0.15, 0.08)); // leaves 7 cm in front of the dark frame
    put(b, M.wood, fbox(fP, 0.78, 1.35, 0.45, 2.35, 0.15, 0.08));
    win(b, M, fP, 0, 2.85, 3.2, 0.5, { trim: M.darkMetal, frame: 0.08 });
    // 3 granite entrance steps
    put(b, M.granite, [0.75, 0.15, 4.4, X_PORCH - 0.375, 0, 0]);
    put(b, M.granite, [0.50, 0.15, 4.2, X_PORCH - 0.25, 0.15, 0]);
    put(b, M.granite, [0.25, 0.15, 4.0, X_PORCH - 0.125, 0.30, 0]);
    // Two circular porthole windows on the north side of the entrance vestibule
    for (const pz of [-5.5, -3.85]) {
      panel(b, M.stoneGrey, fP, discOutline(0.48, 12), pz, 2.2, 0.04);
      panel(b, M.glassLit, fP, discOutline(0.36, 12), pz, 2.2, 0.06);
    }
    // Sloped zinc entrance canopy (u = -22.65..-21.85, y = 3.7 -> 4.9 m)
    put(b, M.zinc, {
      poly: [[X_PORCH - 0.45, 3.7, Z_WHN], [X_PORCH - 0.45, 3.7, Z_WHS], [X_WF + 0.05, 4.9, Z_WHS], [X_WF + 0.05, 4.9, Z_WHN]],
      n: [-0.75, 0.66, 0]
    });
    put(b, M.plasterWhite, { poly: [[X_PORCH - 0.45, 3.7, Z_WHN], [X_WF + 0.05, 3.7, Z_WHN], [X_WF + 0.05, 4.9, Z_WHN]], n: [0, 0, -1] });
    put(b, M.plasterWhite, { poly: [[X_WF + 0.05, 3.7, Z_WHS], [X_PORCH - 0.45, 3.7, Z_WHS], [X_WF + 0.05, 4.9, Z_WHS]], n: [0, 0, 1] });
    put(b, M.zinc, [0.5, 0.12, Z_WHS - Z_WHN, X_PORCH - 0.2, 3.62, 0]);
  }
  // West flanking side aisles (between west pavilions and central tower, lean-to roofs).
  // Shared east return coordinate X_AISLE_E = X_CW + 0.4 (-9.20 m) keeps visible masonry, roof return triangles,
  // and OBB colliders flush across both north and south returns.
  const X_AISLE_E = X_CW + 0.4;
  for (const [z0, z1, sgn] of [[Z_NW, Z_WHN, -1], [Z_WHS, Z_SW, 1]]) {
    const zOut = sgn < 0 ? z0 : z1;
    const zIn = sgn < 0 ? z1 : z0;
    // The box ends 5 cm inside both gable triangles' planes (X_WF and X_AISLE_E), which they overlap for 25 cm of height
    box(obj, X_AISLE_E - X_WF - 0.1, H_PAV_EAVE + 0.15, z1 - z0, M.plasterCream, (X_WF + X_AISLE_E) / 2, 0, (z0 + z1) / 2);
    // Lean-to clay-tile roof from outer eave (7.7 m) up to west hall wall (13.2 m), extending to X_AISLE_E
    put(b, M.tileRed, {
      poly: sgn < 0
        ? [[X_WF - 0.15, H_PAV_EAVE - 0.1, zOut - 0.2], [X_AISLE_E, H_PAV_EAVE - 0.1, zOut - 0.2],
           [X_AISLE_E, H_W_EAVE, zIn], [X_WF - 0.15, H_W_EAVE, zIn]]
        : [[X_AISLE_E, H_PAV_EAVE - 0.1, zOut + 0.2], [X_WF - 0.15, H_PAV_EAVE - 0.1, zOut + 0.2],
           [X_WF - 0.15, H_W_EAVE, zIn], [X_AISLE_E, H_W_EAVE, zIn]],
      n: [0, 0.76, sgn * 0.65]
    });
    // Closed west gable triangle of side aisle
    put(b, M.plasterCream, {
      poly: sgn < 0
        ? [[X_WF, H_PAV_EAVE - 0.1, zOut], [X_WF, H_PAV_EAVE - 0.1, zIn], [X_WF, H_W_EAVE, zIn]]
        : [[X_WF, H_PAV_EAVE - 0.1, zIn], [X_WF, H_PAV_EAVE - 0.1, zOut], [X_WF, H_W_EAVE, zIn]],
      n: [-1, 0, 0]
    });
    // Closed east return gable triangle meeting the exact lean-to roof profile & masonry at u = X_AISLE_E
    put(b, M.plasterCream, {
      poly: sgn < 0
        ? [[X_AISLE_E, H_PAV_EAVE - 0.1, zIn], [X_AISLE_E, H_PAV_EAVE - 0.1, zOut], [X_AISLE_E, H_W_EAVE, zIn]]
        : [[X_AISLE_E, H_PAV_EAVE - 0.1, zOut], [X_AISLE_E, H_PAV_EAVE - 0.1, zIn], [X_AISLE_E, H_W_EAVE, zIn]],
      n: [1, 0, 0]
    });
    // Closed soffit along outer side-aisle eave
    put(b, M.stoneGrey, [X_AISLE_E - X_WF + 0.15, 0.2, 0.25, (X_WF - 0.15 + X_AISLE_E) / 2, H_PAV_EAVE - 0.3, zOut + sgn * 0.08]);
    // Side-aisle plinth and small rectangular windows (2 tiers)
    const fSide = face('z', zOut, sgn);
    band(b, M.granite, fSide, X_WF, X_CW, 0, 0.9, 0.10);
    for (const xu of [-19.4, -16.4, -13.4, -10.8]) {
      win(b, M, fSide, xu, 1.9, 1.0, 1.5, { trim: M.stoneGrey, frame: 0.1 });
      win(b, M, fSide, xu, 4.8, 1.0, 1.6, { trim: M.stoneGrey, frame: 0.1 });
    }
  }
  // Two projecting west gabled pavilions (NW & SW, squared-off 1940 replacements of the 1907 corner cupolas)
  for (const [z0, z1] of [[Z_NW, -7.34], [7.36, Z_SW]]) {
    const zc = (z0 + z1) / 2;
    const pw = z1 - z0;
    const xEnd = z0 < 0 ? X_PAV : -25.22;
    const pRoofY = H_PAV_EAVE - 0.15;
    box(obj, X_WF - xEnd + 0.05, pRoofY + 0.11, pw, M.plasterWhite, (xEnd + X_WF + 0.05) / 2, 0, zc); // butts the aisle's west wall
    put(b, M.tileRed, {
      poly: [[xEnd - 0.12, pRoofY, z0 - 0.18], [X_WF + 0.3, pRoofY, z0 - 0.18],
        [X_WF + 0.3, H_PAV_RIDGE, zc], [xEnd - 0.12, H_PAV_RIDGE, zc]],
      n: [0, 0.74, -0.67]
    });
    put(b, M.tileRed, {
      poly: [[X_WF + 0.3, pRoofY, z1 + 0.18], [xEnd - 0.12, pRoofY, z1 + 0.18],
        [xEnd - 0.12, H_PAV_RIDGE, zc], [X_WF + 0.3, H_PAV_RIDGE, zc]],
      n: [0, 0.74, 0.67]
    });
    // Closed west gable triangle on pavilion
    put(b, M.plasterWhite, { poly: [[xEnd, pRoofY + 0.11, z0], [xEnd, pRoofY + 0.11, z1], [xEnd, H_PAV_RIDGE, zc]], n: [-1, 0, 0] });
    // Granite plinth & single tall vertical glass-block window on west gable
    const fPav = face('x', xEnd, -1);
    band(b, M.granite, fPav, z0, z1, 0, 0.85, 0.10);
    win(b, M, fPav, zc, 1.5, 1.35, 5.4, { trim: M.stoneGrey, frame: 0.12 });
    const sgn = z0 < 0 ? -1 : 1;
    band(b, M.granite, face('z', sgn < 0 ? z0 : z1, sgn), xEnd, X_WF, 0, 0.85, 0.10);
  }

  // --- 3. North & South gabled transepts (facing ul. Stawna / ul. Żydowska) + 4 corner buttress piers ---
  const TR_ROOF_Y = H_TR_EAVE - 0.2; // 14.0
  for (const [zOut, zIn, sgn, u0, u1] of [
    [Z_NTR, Z_CN, -1, -8.17, 8.17],
    [Z_STR, Z_CS, 1, -8.06, 8.27]
  ]) {
    const uc = (u0 + u1) / 2;
    const uw = u1 - u0;
    const zMin = Math.min(zOut, zIn);
    const zMax = Math.max(zOut, zIn);
    const zLen = zMax - zMin;
    const zMid = (zMin + zMax) / 2;
    box(obj, uw, TR_ROOF_Y + 0.12, zLen + 0.4, M.plasterCream, uc, 0, zMid - sgn * 0.2);
    const zR0 = sgn < 0 ? zOut - 0.15 : zIn - 0.4;
    const zR1 = sgn < 0 ? zIn + 0.4 : zOut + 0.15;
    put(b, M.tileRed, {
      poly: [[u0 - 0.2, TR_ROOF_Y, zR1], [u0 - 0.2, TR_ROOF_Y, zR0],
        [uc, H_TR_RIDGE, zR0], [uc, H_TR_RIDGE, zR1]],
      n: [-0.65, 0.76, 0]
    });
    put(b, M.tileRed, {
      poly: [[u1 + 0.2, TR_ROOF_Y, zR0], [u1 + 0.2, TR_ROOF_Y, zR1],
        [uc, H_TR_RIDGE, zR1], [uc, H_TR_RIDGE, zR0]],
      n: [0.65, 0.76, 0]
    });
    // Closed gable triangle & eaves soffits
    put(b, M.plasterCream, {
      poly: sgn < 0
        ? [[u1, TR_ROOF_Y + 0.12, zOut], [u0, TR_ROOF_Y + 0.12, zOut], [uc, H_TR_RIDGE, zOut]]
        : [[u0, TR_ROOF_Y + 0.12, zOut], [u1, TR_ROOF_Y + 0.12, zOut], [uc, H_TR_RIDGE, zOut]],
      n: [0, 0, sgn]
    });
    put(b, M.stoneGrey, [0.25, 0.2, zLen + 0.5, u0 - 0.08, TR_ROOF_Y - 0.2, zMid - sgn * 0.15]);
    put(b, M.stoneGrey, [0.25, 0.2, zLen + 0.5, u1 + 0.08, TR_ROOF_Y - 0.2, zMid - sgn * 0.15]);
    // Plinth & tall 4-bay vertical window on transept gable
    const fTr = face('z', zOut, sgn);
    band(b, M.granite, fTr, u0, u1, 0, 1.0, 0.10);
    for (const xu of [-2.25, -0.75, 0.75, 2.25]) {
      win(b, M, fTr, uc + xu, 3.0, 1.15, 9.6, { trim: M.stoneGrey, frame: 0.14 });
    }
  }
  // Four corner buttress/pier projections matching exact OSM corners on north & south transepts
  for (const [x0, x1, z0, z1] of [
    [-8.68, -6.46, -16.99, -15.15],
    [6.56, 8.73, -16.98, -15.05],
    [-8.65, -6.76, 15.15, 16.90],
    [6.66, 8.80, 15.17, 16.99]
  ]) {
    const pw = x1 - x0, pd = z1 - z0, px = (x0 + x1) / 2, pz = (z0 + z1) / 2;
    box(obj, pw, 4.6, pd, M.plasterCream, px, 0, pz);
    put(b, M.granite, [pw + 0.08, 1.0, pd + 0.08, px, 0, pz, SIDES]);
    pitchedRoof(obj, pw + 0.16, pd + 0.16, 0.6, M.tileRed, px, 4.55, pz, { ridge: 'x', hip: 1 });
  }

  // --- 4. East arm (wide gabled hall + NE/SE corner projections + east gable siren frame) ---
  const E_ROOF_Y = H_E_EAVE - 0.2; // 12.4
  const EW = X_EF - X_CE; // 14.86
  const ED = Z_SE - Z_NE; // 26.79
  const E_ZC = (Z_NE + Z_SE) / 2; // -0.015
  box(obj, EW + 0.4, E_ROOF_Y + 0.12, ED, M.plasterCream, (X_CE + X_EF - 0.4) / 2, 0, E_ZC);
  put(b, M.tileRed, {
    poly: [[X_CE - 0.4, E_ROOF_Y, Z_NE - 0.22], [X_EF + 0.15, E_ROOF_Y, Z_NE - 0.22],
      [X_EF + 0.15, H_E_RIDGE, E_ZC], [X_CE - 0.4, H_E_RIDGE, E_ZC]],
    n: [0, 0.79, -0.61]
  });
  put(b, M.tileRed, {
    poly: [[X_EF + 0.15, E_ROOF_Y, Z_SE + 0.22], [X_CE - 0.4, E_ROOF_Y, Z_SE + 0.22],
      [X_CE - 0.4, H_E_RIDGE, E_ZC], [X_EF + 0.15, H_E_RIDGE, E_ZC]],
    n: [0, 0.79, 0.61]
  });
  // Closed east gable wall triangle & eaves soffits
  put(b, M.plasterCream, { poly: [[X_EF, E_ROOF_Y + 0.12, Z_SE], [X_EF, E_ROOF_Y + 0.12, Z_NE], [X_EF, H_E_RIDGE, E_ZC]], n: [1, 0, 0] });
  put(b, M.stoneGrey, [EW + 0.5, 0.2, 0.28, (X_CE + X_EF - 0.2) / 2, E_ROOF_Y - 0.2, Z_NE - 0.10]);
  put(b, M.stoneGrey, [EW + 0.5, 0.2, 0.28, (X_CE + X_EF - 0.2) / 2, E_ROOF_Y - 0.2, Z_SE + 0.10]);
  // East gable 4-bay tall window, upper vent & small dark-metal siren platform at apex
  {
    const fE = face('x', X_EF, 1);
    band(b, M.granite, fE, -7.08, 7.02, 0, 1.0, 0.10); // between the corner projections, which carry their own plinths
    for (const wz of [-3.0, -1.0, 1.0, 3.0]) {
      win(b, M, fE, wz, 5.2, 1.25, 6.8, { trim: M.stoneGrey, frame: 0.14 });
    }
    put(b, M.darkMetal, fbox(fE, 0, 0.55, 20.4, 1.2, 0.06, 0.12));
    put(b, M.darkMetal, [0.9, 0.9, 0.9, X_EF - 0.4, H_E_RIDGE - 0.1, E_ZC]); // east face 5 cm proud of the gable
  }
  // North & south flanks of east arm: plinth + 3 rows of rectangular windows
  for (const [zFace, sgn] of [[Z_NE, -1], [Z_SE, 1]]) {
    const fS = face('z', zFace, sgn);
    band(b, M.granite, fS, X_CE, X_EF, 0, 1.0, 0.10);
    for (const xu of [12.0, 15.2, 18.4, 21.6]) {
      win(b, M, fS, xu, 2.0, 1.1, 1.5, { trim: M.stoneGrey, frame: 0.1 });
      win(b, M, fS, xu, 5.2, 1.1, 1.6, { trim: M.stoneGrey, frame: 0.1 });
      win(b, M, fS, xu, 8.6, 1.1, 1.6, { trim: M.stoneGrey, frame: 0.1 });
    }
  }
  // East NE & SE shallow corner projections matching exact OSM outline (u = 24.46..25.24)
  for (const [z0, z1] of [[Z_NE, -7.08], [7.02, Z_SE]]) {
    const zc = (z0 + z1) / 2;
    const zd = z1 - z0;
    const xEnd = z0 < 0 ? 25.20 : X_EEND;
    box(obj, xEnd - X_EF, H_E_EAVE, zd, M.plasterCream, (X_EF + xEnd) / 2, 0, zc);
    put(b, M.granite, [xEnd - X_EF + 0.1, 1.0, zd + 0.08, (X_EF + xEnd) / 2, 0, zc, SIDES]);
    put(b, M.tileRed, {
      poly: [[X_EF - 0.1, H_E_EAVE + 0.4, z0], [xEnd + 0.12, H_E_EAVE - 0.05, z0],
        [xEnd + 0.12, H_E_EAVE - 0.05, z1], [X_EF - 0.1, H_E_EAVE + 0.4, z1]],
      n: [0.55, 0.83, 0]
    });
  }

  emit(obj, b);
  group.add(obj);

  // Tight masonry OBB colliders in local (u, w); fitToSite turns each to site.ang = -0.00748 rad.
  // Wall volumes stop at eave height, roof slopes are approximated by narrower stepped bands inside each roof
  // envelope, exposed chimney shafts are included, and west side aisles share X_AISLE_E (-9.20 m) with visible walls.
  // Central crossing tower walls (25.5 m) + stepped pyramidal roof bands + ventilator lantern (32.7 m)
  collider(colliders, X_CW, X_CE, Z_CN, Z_CS, H_TOWER);
  collider(colliders, -6.5, 6.5, -6.5, 6.5, 27.5);
  collider(colliders, -3.5, 3.5, -3.5, 3.5, 29.4);
  collider(colliders, -1.5, 1.5, -1.5, 1.5, SYNAGOGA.top);
  // Twin tall east-corner chimneys (NE & SE, shafts u = 8.85..10.55, w = ±8.6 ± 0.85, top 27.25 m)
  for (const cz of [-8.6, 8.6]) {
    collider(colliders, X_CE + 0.1 - 0.85, X_CE + 0.1 + 0.85, cz - 0.85, cz + 0.85, 27.25);
  }
  // West central gabled hall walls (13.2 m) + stepped gable roof bands (21.4 m)
  collider(colliders, X_WF, X_CW, Z_WHN, Z_WHS, H_W_EAVE);
  collider(colliders, X_WF, X_CW, -5.0, 5.0, 15.8);
  collider(colliders, X_WF, X_CW, -2.5, 2.5, 18.6);
  collider(colliders, X_WF, X_CW, -0.8, 0.8, H_W_RIDGE);
  // West entrance vestibule (leaves steps & forecourt pavement free)
  collider(colliders, X_PORCH, X_WF, Z_WHN, Z_WHS, 5.0);
  // West north & south side aisles sharing X_AISLE_E (-9.20 m): outer walls to 7.8 m + stepped lean-to roof bands
  collider(colliders, X_WF, X_AISLE_E, Z_NW, Z_WHN, H_PAV_EAVE);
  collider(colliders, X_WF, X_AISLE_E, -11.4, Z_WHN, 9.7);
  collider(colliders, X_WF, X_AISLE_E, -9.3, Z_WHN, 11.5);
  collider(colliders, X_WF, X_AISLE_E, Z_WHS, Z_SW, H_PAV_EAVE);
  collider(colliders, X_WF, X_AISLE_E, Z_WHS, 11.4, 9.7);
  collider(colliders, X_WF, X_AISLE_E, Z_WHS, 9.3, 11.5);
  // NW & SW west flanking pavilions: walls to 7.8 m + stepped gable roof bands (10.6 m)
  collider(colliders, X_PAV, X_WF, Z_NW, -7.34, H_PAV_EAVE);
  collider(colliders, X_PAV, X_WF, -12.07, -8.87, 9.1);
  collider(colliders, X_PAV, X_WF, -11.07, -9.87, H_PAV_RIDGE);
  collider(colliders, -25.22, X_WF, 7.36, Z_SW, H_PAV_EAVE);
  collider(colliders, -25.22, X_WF, 8.91, 12.11, 9.1);
  collider(colliders, -25.22, X_WF, 9.91, 11.11, H_PAV_RIDGE);
  // North & south transepts: walls to 14.2 m + stepped gable roof bands (21.2 m)
  collider(colliders, -8.17, 8.17, Z_NTR, Z_CN, H_TR_EAVE);
  collider(colliders, -5.5, 5.5, Z_NTR, Z_CN, 16.4);
  collider(colliders, -2.8, 2.8, Z_NTR, Z_CN, 18.8);
  collider(colliders, -0.9, 0.9, Z_NTR, Z_CN, H_TR_RIDGE);
  collider(colliders, -8.06, 8.27, Z_CS, Z_STR, H_TR_EAVE);
  collider(colliders, -5.4, 5.6, Z_CS, Z_STR, 16.4);
  collider(colliders, -2.7, 2.9, Z_CS, Z_STR, 18.8);
  collider(colliders, -0.8, 1.0, Z_CS, Z_STR, H_TR_RIDGE);
  // Four transept corner buttress piers
  collider(colliders, -8.68, -6.46, -16.99, -15.15, 5.2);
  collider(colliders, 6.56, 8.73, -16.98, -15.05, 5.2);
  collider(colliders, -8.65, -6.76, 15.15, 16.90, 5.2);
  collider(colliders, 6.66, 8.80, 15.17, 16.99, 5.2);
  // East arm main hall: walls to 12.6 m + stepped gable roof bands (23.0 m) + NE/SE corner projections
  collider(colliders, X_CE, X_EF, Z_NE, Z_SE, H_E_EAVE);
  collider(colliders, X_CE, X_EF, -10.0, 10.0, 15.2);
  collider(colliders, X_CE, X_EF, -6.5, 6.5, 17.9);
  collider(colliders, X_CE, X_EF, -3.2, 3.2, 20.5);
  collider(colliders, X_CE, X_EF, -1.0, 1.0, H_E_RIDGE);
  collider(colliders, X_EF, 25.20, Z_NE, -7.08, H_E_EAVE);
  collider(colliders, X_EF, X_EEND, 7.02, Z_SE, H_E_EAVE);

  fitToSite([obj], site('Nowa Synagoga'), colliders, c0, { height: SYNAGOGA.top });
}

// -------------------------------------------------------------------------------------------------------------------
// Bazylika św. Józefa (Karmelici Bosi, ul. Działowa 25 / Wzgórze św. Wojciecha, OSM way/129682750, 1644–1687
// Krzysztof Bonadura Starszy & Jerzy Catenazzi, rebuilt 1945–1950): early-Baroque cruciform three-aisled church with
// east-facing three-tier pilastered Baroque facade in warm cream stucco and white trim, concave side volutes, corner
// obelisks, niche statues, triangular pediment and iron cross, lean-to side chapels with lunette and oculus windows,
// gabled nave and transept under steep red-tile roofs with scrolled transept gables, low south cloister/terrace annex
// (3.5 m), and flat west presbytery gable meeting the adjoining Carmelite monastery quadrangle (way/129682747, built
// here as a simple generic four-wing cloister mass since park block 404 drops normal building anchors). Today's roof
// has no ridge turret (confirmed by 2024-09-17 GUGiK NMPT − NMT flat 26.9 m nave/transept ridge and current photos;
// archival studies record an 1865 facade sanctus-bell arcade and a facade gloriette replaced by the triangular
// tympanum during post-war restoration). Heights from 2024-09-17 GUGiK NMPT − NMT (sheet N-33-130-D-d-1-2): south
// annex 3.5 m, side-chapel eaves 11.0 m (lean-to to 13.0 m), nave/transept eaves 20.3 m, ridge 26.9 m, west gable
// 27.6 m, N/S transept gables 27.9 m, east facade pediment 29.0 m + iron cross to 31.2 m (31.11 m pointwise / 31.25 m
// vs ±20 m NMT median). Envelope 48.9 × 26.8 m, ang +8.86° (+0.1546 rad).
// -------------------------------------------------------------------------------------------------------------------
function buildSwJozef(group, colliders, M) {
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const b = parts(0.20);
  const wall = M.plasterCream;
  const trim = M.plasterWhite;

  // Local extents matching OSM way/129682750 (u west->east: -24.44..+24.44, w north->south: -13.22..+13.38)
  const X_W = -24.44; // west presbytery wall meeting monastery way/129682747
  const X_TR0 = -11.50; // transept west wall
  const X_TR1 = 1.50; // transept east wall
  const U_TR = (X_TR0 + X_TR1) / 2; // -5.00 transept axis
  const X_EF = 23.70; // east main facade wall plane (OSM vertices 12-16)
  const Z_N = -13.22; // north outer wall (side chapels & north transept)
  const Z_NAVE_N = -8.60; // central nave north wall
  const Z_NAVE_S = 5.40; // central nave south wall
  const WC = (Z_NAVE_N + Z_NAVE_S) / 2; // -1.60 church symmetry axis
  const Z_S = 9.70; // south outer wall (side chapels & south transept)
  const Z_ANNEX_S = 13.38; // south low cloister/terrace annex outer wall (OSM vertices 2-4)
  const X_ANNEX_E = 2.10; // south low annex east end (OSM vertices 4-7)

  const H_ANNEX = 3.5;
  const H_AISLE_OUT = 11.0;
  const H_AISLE_IN = 13.0;
  const H_NAVE_EAVE = 20.3;
  const H_RIDGE = 26.9;
  const H_WEST_GABLE = 27.6;
  const H_TR_GABLE = 27.9;
  const H_FAC_T1 = 13.0;
  const H_FAC_T2 = 21.2;
  const H_FAC_T3 = 26.8;
  const H_FAC_PED = 29.0;

  // Helper: closed polygonal prism along u (x0..x1) from a 2D convex outline [[w, y], ...]
  const prismX = (mat, x0, x1, pts, { capMin = true, capMax = true, capBottom = false } = {}, collector = b) => {
    if (capMin) put(collector, mat, { poly: pts.map(([z, y]) => [x0, y, z]), n: [-1, 0, 0] });
    if (capMax) put(collector, mat, { poly: pts.map(([z, y]) => [x1, y, z]), n: [1, 0, 0] });
    for (let i = 0; i < pts.length; i++) {
      const [z0, y0] = pts[i], [z1, y1] = pts[(i + 1) % pts.length];
      if (!capBottom && Math.abs(y0 - y1) < 1e-4 && y0 === Math.min(...pts.map((p) => p[1]))) continue;
      const nz = y1 - y0, ny = -(z1 - z0);
      const l = Math.hypot(ny, nz) || 1;
      put(collector, mat, { poly: [[x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1]], n: [0, ny / l, nz / l] });
    }
  };
  // Helper: closed polygonal prism along w (z0..z1) from a 2D convex outline [[u, y], ...]
  const prismZ = (mat, z0, z1, pts, { capMin = true, capMax = true, capBottom = false } = {}, collector = b) => {
    if (capMin) put(collector, mat, { poly: pts.map(([x, y]) => [x, y, z0]), n: [0, 0, -1] });
    if (capMax) put(collector, mat, { poly: pts.map(([x, y]) => [x, y, z1]), n: [0, 0, 1] });
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
      if (!capBottom && Math.abs(y0 - y1) < 1e-4 && y0 === Math.min(...pts.map((p) => p[1]))) continue;
      const nx = y1 - y0, ny = -(x1 - x0);
      const l = Math.hypot(nx, ny) || 1;
      put(collector, mat, { poly: [[x0, y0, z0], [x0, y0, z1], [x1, y1, z1], [x1, y1, z0]], n: [nx / l, ny / l, 0] });
    }
  };

  // --- 1. Central nave + presbytery walls, clerestory windows, pilasters, west gable & cruciform roof ---
  // Walls use SIDES mask (no PY top face) so downward rays hit only the single roof surface above.
  const NAVE_W = Z_NAVE_S - Z_NAVE_N; // 14.0
  put(b, wall, [X_EF - X_W, H_NAVE_EAVE, NAVE_W, (X_W + X_EF) / 2, 0, WC, SIDES]);
  // Clerestory pilasters, eaves cornice, and arched windows on north & south nave/presbytery flanks
  for (const [zFace, sgn] of [[Z_NAVE_N, -1], [Z_NAVE_S, 1]]) {
    const f = face('z', zFace, sgn);
    // Nave section east of transept (u = +1.5..+23.7): 2 wide arched clerestory windows & pilasters
    band(b, trim, f, X_TR1, X_EF, H_NAVE_EAVE - 0.55, 0.55, 0.30, SIDES | NY);
    for (const xu of [3.0, 10.6, 18.2, 22.4]) pilaster(b, trim, f, xu, 13.0, H_NAVE_EAVE - 13.55, 0.85, 0.22);
    for (const xu of [6.8, 14.4]) win(b, M, f, xu, 14.6, 2.3, 4.0, { trim, shape: 'arch', jambs: true });
    // Presbytery section west of transept (u = -24.44..-11.5): 2 arched windows & pilasters
    band(b, trim, f, X_W, X_TR0, H_NAVE_EAVE - 0.55, 0.55, 0.30, SIDES | NY);
    for (const xu of [-23.4, -18.0, -12.6]) pilaster(b, trim, f, xu, 13.0, H_NAVE_EAVE - 13.55, 0.80, 0.22);
    for (const xu of [-20.7, -15.3]) win(b, M, f, xu, 14.6, 2.0, 3.8, { trim, shape: 'arch', jambs: true });
  }
  // West presbytery gable (u = -24.44, rising to 27.6 m above ridge where church meets monastery)
  prismX(wall, X_W, X_W + 0.65, [[Z_NAVE_N, H_NAVE_EAVE], [Z_NAVE_S, H_NAVE_EAVE], [WC, H_WEST_GABLE]]);
  win(b, M, face('x', X_W, -1), WC, 15.0, 2.0, 3.6, { trim, shape: 'arch', sill: false, jambs: false });

  // --- 2. Transept arms (north & south) + baroque scrolled gables with triangular pediments (27.9 m) ---
  const TR_W = X_TR1 - X_TR0; // 13.0
  put(b, wall, [TR_W, H_NAVE_EAVE, Z_NAVE_N - Z_N, U_TR, 0, (Z_N + Z_NAVE_N) / 2, SIDES & ~PZ]);
  put(b, wall, [TR_W, H_NAVE_EAVE, Z_S - Z_NAVE_S, U_TR, 0, (Z_NAVE_S + Z_S) / 2, SIDES & ~NZ]);
  // Transept east/west flank cornices & pilasters
  for (const [xFace, sgn] of [[X_TR0, -1], [X_TR1, 1]]) {
    const f = face('x', xFace, sgn);
    band(b, trim, f, Z_N, Z_NAVE_N, H_NAVE_EAVE - 0.55, 0.55, 0.28, SIDES | NY);
    band(b, trim, f, Z_NAVE_S, Z_S, H_NAVE_EAVE - 0.55, 0.55, 0.28, SIDES | NY);
  }
  // North & south transept end walls and Baroque scrolled gables (y = 20.3..27.9 m)
  for (const [zEnd, sgn] of [[Z_N, -1], [Z_S, 1]]) {
    const fTr = face('z', zEnd, sgn);
    const zIn = zEnd - sgn * 0.70;
    const z0 = Math.min(zEnd, zIn), z1 = Math.max(zEnd, zIn);
    band(b, M.stoneGrey, fTr, X_TR0, X_TR1, 0, 1.8, 0.03);
    band(b, trim, fTr, X_TR0 - 0.15, X_TR1 + 0.15, H_NAVE_EAVE - 0.60, 0.60, 0.15, SIDES | NY);
    for (const xu of [X_TR0 + 0.55, X_TR1 - 0.55]) pilaster(b, trim, fTr, xu, 1.8, H_NAVE_EAVE - 2.4, 0.85, 0.16);
    // Lower arched window on north transept; south transept sits behind the low 3.5 m cloister annex
    win(b, M, fTr, U_TR, 8.0, 2.2, 4.4, { trim, shape: 'arch', jambs: true });
    // Transept scrolled gable: central attic block (u = -8.4..-1.6, y = 20.3..26.0) + side volutes + triangular pediment
    put(b, wall, [6.8, 5.7, 0.70, U_TR, H_NAVE_EAVE, (z0 + z1) / 2, SIDES]);
    for (const s of [-1, 1]) {
      const ux0 = U_TR + s * 3.4, ux1 = U_TR + s * 6.4;
      const pts = s > 0
        ? [[ux0, H_NAVE_EAVE], [ux1, H_NAVE_EAVE], [ux1 - 0.8, H_NAVE_EAVE + 1.8], [ux0 + 0.9, H_NAVE_EAVE + 3.6], [ux0, H_NAVE_EAVE + 4.8]]
        : [[ux1, H_NAVE_EAVE], [ux0, H_NAVE_EAVE], [ux0, H_NAVE_EAVE + 4.8], [ux0 - 0.9, H_NAVE_EAVE + 3.6], [ux1 + 0.8, H_NAVE_EAVE + 1.8]];
      prismZ(wall, z0, z1, pts);
    }
    // Transept gable pilasters, arched gable window, cornice & triangular pediment to 27.9 m
    for (const xu of [U_TR - 3.0, U_TR - 1.6, U_TR + 1.6, U_TR + 3.0]) pilaster(b, trim, fTr, xu, H_NAVE_EAVE, 5.4, 0.55, 0.16);
    win(b, M, fTr, U_TR, H_NAVE_EAVE + 1.1, 1.8, 3.4, { trim, shape: 'arch', jambs: true });
    band(b, trim, fTr, U_TR - 3.6, U_TR + 3.6, 25.6, 0.40, 0.15);
    prismZ(wall, z0, z1, [[U_TR - 3.5, 26.0], [U_TR + 3.5, 26.0], [U_TR, H_TR_GABLE]]);
    // Closed 3D white pediment raking cornice beams with returns connecting back into the gable wall
    const zR0 = Math.min(zEnd - sgn * 0.05, zEnd + sgn * 0.12);
    const zR1 = Math.max(zEnd - sgn * 0.05, zEnd + sgn * 0.12);
    for (const s of [-1, 1]) {
      const xA = U_TR + s * 3.65, xB = U_TR;
      const pts = s > 0
        ? [[xB, H_TR_GABLE - 0.08], [xA, 25.85], [xA, 26.10], [xB, H_TR_GABLE + 0.14]]
        : [[xA, 25.85], [xB, H_TR_GABLE - 0.08], [xB, H_TR_GABLE + 0.14], [xA, 26.10]];
      prismZ(trim, zR0, zR1, pts, { capMin: sgn < 0, capMax: sgn > 0, capBottom: true });
    }
  }

  // --- 3. Exact cruciform red-tile roof (8 convex trapezoids sharing valley edges; zero overlap, no ridge turret) ---
  const E_O = 0.15; // eave overhang
  const V_NW = [X_TR0 - E_O, H_NAVE_EAVE, Z_NAVE_N - E_O];
  const V_NE = [X_TR1 + E_O, H_NAVE_EAVE, Z_NAVE_N - E_O];
  const V_SW = [X_TR0 - E_O, H_NAVE_EAVE, Z_NAVE_S + E_O];
  const V_SE = [X_TR1 + E_O, H_NAVE_EAVE, Z_NAVE_S + E_O];
  const V_TOP = [U_TR, H_RIDGE, WC];
  // Nave + presbytery 4 roof trapezoids (west & east of crossing, north & south slopes)
  put(b, M.tileRed, { poly: [[X_W, H_NAVE_EAVE, Z_NAVE_N - E_O], V_NW, V_TOP, [X_W, H_RIDGE, WC]], n: [0, 0.73, -0.68] });
  put(b, M.tileRed, { poly: [V_SW, [X_W, H_NAVE_EAVE, Z_NAVE_S + E_O], [X_W, H_RIDGE, WC], V_TOP], n: [0, 0.73, 0.68] });
  put(b, M.tileRed, { poly: [V_NE, [X_EF, H_NAVE_EAVE, Z_NAVE_N - E_O], [X_EF, H_RIDGE, WC], V_TOP], n: [0, 0.73, -0.68] });
  put(b, M.tileRed, { poly: [[X_EF, H_NAVE_EAVE, Z_NAVE_S + E_O], V_SE, V_TOP, [X_EF, H_RIDGE, WC]], n: [0, 0.73, 0.68] });
  // Transept 4 roof trapezoids (north & south arms, west & east slopes)
  put(b, M.tileRed, { poly: [[X_TR0 - E_O, H_NAVE_EAVE, Z_N], V_NW, V_TOP, [U_TR, H_RIDGE, Z_N]], n: [-0.71, 0.70, 0] });
  put(b, M.tileRed, { poly: [V_NE, [X_TR1 + E_O, H_NAVE_EAVE, Z_N], [U_TR, H_RIDGE, Z_N], V_TOP], n: [0.71, 0.70, 0] });
  put(b, M.tileRed, { poly: [V_SW, [X_TR0 - E_O, H_NAVE_EAVE, Z_S], [U_TR, H_RIDGE, Z_S], V_TOP], n: [-0.71, 0.70, 0] });
  put(b, M.tileRed, { poly: [[X_TR1 + E_O, H_NAVE_EAVE, Z_S], V_SE, V_TOP, [U_TR, H_RIDGE, Z_S]], n: [0.71, 0.70, 0] });
  // Closed triangle behind transept gables between transept eave (20.3) and ridge (26.9)
  put(b, wall, { poly: [[X_TR0, H_NAVE_EAVE, Z_N + 0.70], [X_TR1, H_NAVE_EAVE, Z_N + 0.70], [U_TR, H_RIDGE, Z_N + 0.70]], n: [0, 0, -1] });
  put(b, wall, { poly: [[X_TR1, H_NAVE_EAVE, Z_S - 0.70], [X_TR0, H_NAVE_EAVE, Z_S - 0.70], [U_TR, H_RIDGE, Z_S - 0.70]], n: [0, 0, 1] });

  // --- 4. Side chapels / aisles (east of transept) & west sacristy wings (west of transept) ---
  for (const [zOut, zIn, sgn] of [[Z_N, Z_NAVE_N, -1], [Z_S, Z_NAVE_S, 1]]) {
    const zMin = Math.min(zOut, zIn), zMax = Math.max(zOut, zIn);
    const zD = zMax - zMin, zMid = (zMin + zMax) / 2;
    const fSide = face('z', zOut, sgn);
    const innerBit = sgn < 0 ? PZ : NZ; // buried face against central nave
    for (const [x0, x1, isEast] of [[X_TR1, X_EF, true], [X_W, X_TR0, false]]) {
      const len = x1 - x0, xm = (x0 + x1) / 2;
      const transeptBit = isEast ? NX : PX; // buried face against transept arm
      // Masonry walls up to outer eave (11.0 m), omitting buried nave & transept faces and top face under roof
      put(b, wall, [len, H_AISLE_OUT, zD, xm, 0, zMid, SIDES & ~innerBit & ~transeptBit]);
      band(b, M.stoneGrey, fSide, x0, x1, 0, 1.8, 0.03);
      band(b, trim, fSide, x0, x1, H_AISLE_OUT - 0.45, 0.45, 0.15, SIDES | NY);
      // Lean-to red-tile roof rising from 11.0 m at outer eave (+0.15 m overhang) to 13.0 m against nave wall
      const zEave = zOut + sgn * 0.15;
      put(b, M.tileRed, {
        poly: [[x0, H_AISLE_OUT, zEave], [x1, H_AISLE_OUT, zEave], [x1, H_AISLE_IN, zIn], [x0, H_AISLE_IN, zIn]],
        n: [0, 0.91, sgn * 0.41]
      });
      // Closed gable triangle at west sacristy end sharing the exact roof edge [x0, H_AISLE_OUT, zEave] -> [x0, H_AISLE_IN, zIn]
      if (!isEast) {
        put(b, wall, { poly: [[x0, H_AISLE_OUT, zEave], [x0, H_AISLE_OUT, zIn], [x0, H_AISLE_IN, zIn]], n: [-1, 0, 0] });
        // West sacristy flank windows
        for (const xu of [-21.0, -15.8]) {
          win(b, M, fSide, xu, 6.2, 2.0, 2.2, { trim, shape: 'arch', jambs: false });
          if (sgn < 0) win(b, M, fSide, xu, 2.4, 1.2, 1.8, { trim });
        }
      } else {
        // East chapel flank: semicircular thermal/lunette windows + east circular oculus (as photographed)
        for (const xu of [6.8, 14.4]) {
          panel(b, M.glassLit, fSide, archOutline(3.0, 1.6, 8), xu, 6.6, 0.035);
          band(b, trim, fSide, xu - 1.65, xu + 1.65, 6.42, 0.18, 0.20, SIDES | PY);
        }
        panel(b, trim, fSide, discOutline(0.75, 12), 20.4, 7.0, 0.03);
        panel(b, M.glassLit, fSide, discOutline(0.58, 12), 20.4, 7.0, 0.045);
      }
    }
  }

  // --- 5. South low cloister/terrace annex (u = -24.44..+2.10, w = +9.70..+13.38, h = 3.5 m) ---
  {
    const aw = X_ANNEX_E - X_W, ad = Z_ANNEX_S - Z_S;
    const ax = (X_W + X_ANNEX_E) / 2, az = (Z_S + Z_ANNEX_S) / 2;
    put(b, wall, [aw, H_ANNEX - 0.10, ad, ax, 0, az, SIDES & ~NZ]);
    // Single top cap slab (unique exposed surface at y = 3.50 m, zero coplanar overlap)
    put(b, M.tileRed, [aw + 0.04, 0.10, ad + 0.08, ax + 0.02, H_ANNEX - 0.10, az + 0.04, SIDES | PY]);
    band(b, M.stoneGrey, face('z', Z_ANNEX_S, 1), X_W, X_ANNEX_E, 0, 0.9, 0.03);
  }

  // --- 6. East Front Baroque Facade (u = +23.70, facing east towards ul. Działowa / Wzgórze św. Wojciecha) ---
  {
    const fE = face('x', X_EF, 1);
    // Lower tier projecting corner quoin piers (u = 23.70..24.22, matching OSM vertices 10-11 & 17-18)
    for (const [z0, z1] of [[Z_N, -11.14], [7.79, Z_S]]) {
      const zc = (z0 + z1) / 2, zd = z1 - z0;
      put(b, wall, [0.52, H_FAC_T1 - 0.55, zd, X_EF + 0.26, 0, zc, SIDES & ~NX]);
      // Quoin cornice cap at y = 12.45..13.00 (meets central cornice edge-to-edge at w = -11.14 / +7.79, zero overlap)
      const capZ0 = z0 === Z_N ? Z_N - 0.08 : z0;
      const capZ1 = z1 === Z_S ? Z_S + 0.08 : z1;
      put(b, trim, [0.64, 0.55, capZ1 - capZ0, X_EF + 0.28, H_FAC_T1 - 0.55, (capZ0 + capZ1) / 2, SIDES | PY]);
      // Rusticated corner quoin bands
      for (let qy = 2.0; qy < H_FAC_T1 - 0.7; qy += 1.1) {
        put(b, trim, [0.60, 0.50, zd + 0.08, X_EF + 0.28, qy, zc, SIDES | PY]);
      }
    }
    // Lower tier masonry band (y = 11.0..13.0 behind facade parapet over side chapels)
    for (const [z0, z1] of [[Z_N, Z_NAVE_N], [Z_NAVE_S, Z_S]]) {
      put(b, wall, [0.85, H_FAC_T1 - H_AISLE_OUT - 0.35, z1 - z0, X_EF - 0.425, H_AISLE_OUT, (z0 + z1) / 2, SIDES]);
      put(b, trim, [0.85, 0.35, z1 - z0, X_EF - 0.425, H_FAC_T1 - 0.35, (z0 + z1) / 2, SIDES | PY]);
    }
    // Plinth & main lower-tier cornice (central span -11.14..+7.79 between quoin caps: zero coplanar top at y = 13.0)
    band(b, M.stoneGrey, fE, Z_N, WC - 1.5, 0, 1.9, 0.22);
    band(b, M.stoneGrey, fE, WC + 1.5, Z_S, 0, 1.9, 0.22);
    band(b, trim, fE, Z_N - 0.15, WC - 1.5, 1.9, 0.30, 0.32);
    band(b, trim, fE, WC + 1.5, Z_S + 0.15, 1.9, 0.30, 0.32);
    band(b, trim, fE, -11.14, 7.79, H_FAC_T1 - 0.55, 0.55, 0.48);
    // 5-bay pilaster rhythm on lower tier
    const pZ1 = [Z_N + 2.4, -8.3, -5.8, -3.7, 0.5, 2.6, 5.1, Z_S - 2.3];
    for (const pz of pZ1) pilaster(b, trim, fE, pz, 2.2, H_FAC_T1 - 2.75, 0.72, 0.28);
    // Central main entrance: 5 granite steps (to u = 24.44), recessed dark wood doorway, white portal frame & pediment
    for (let i = 0; i < 5; i++) {
      const dStep = 0.74 - i * 0.14;
      const wStep = 5.4 - i * 0.24;
      put(b, M.granite, [dStep, 0.24, wStep, X_EF + dStep / 2, i * 0.24, WC, SIDES | PY]);
    }
    put(b, trim, fbox(fE, WC, 3.0, 1.20, 4.30, 0.01, 0.02));
    panel(b, M.wood, fE, rectOutline(2.1, 3.6), WC, 1.20, 0.025);
    band(b, trim, fE, WC - 1.9, WC + 1.9, 5.50, 0.32, 0.38);
    panel(b, trim, fE, [[-1.6, 0], [1.6, 0], [0, 0.95]], WC, 7.40, 0.22);
    band(b, trim, fE, WC - 1.75, WC + 1.75, 7.15, 0.25, 0.34);
    panel(b, M.stoneGrey, fE, rectOutline(2.2, 1.15), WC, 5.90, 0.12);
    // Flanking lower-tier arched blind niches (2 stacked per inner bay) & outer pedimented panels
    for (const nz of [-7.05, -4.75, 1.55, 3.85]) {
      panel(b, trim, fE, archOutline(1.25, 3.2), nz, 2.8, 0.06);
      panel(b, M.sandstone, fE, archOutline(0.95, 2.9), nz, 2.95, 0.08);
      panel(b, trim, fE, archOutline(1.25, 3.4), nz, 7.2, 0.06);
      panel(b, M.sandstone, fE, archOutline(0.95, 3.1), nz, 7.35, 0.08);
    }
    for (const nz of [-9.75, 6.45]) {
      panel(b, trim, fE, rectOutline(1.5, 2.8), nz, 7.4, 0.06);
      panel(b, trim, fE, [[-1.0, 0], [1.0, 0], [0, 0.7]], nz, 4.4, 0.10);
    }

    // Side sweeping volutes (y = 13.0..21.2 m) + tall corner obelisk pinnacles (y = 13.0..17.6 m)
    for (const s of [-1, 1]) {
      const zIn = WC + s * 6.6; // -8.2 or +5.0
      const zOut = WC + s * 10.9; // -12.5 or +9.3
      const pts = s > 0
        ? [[zIn, H_FAC_T1], [zOut, H_FAC_T1], [zOut - 0.6, H_FAC_T1 + 1.8], [zIn + 1.6, H_FAC_T1 + 4.4], [zIn, H_FAC_T2 - 0.6]]
        : [[zOut, H_FAC_T1], [zIn, H_FAC_T1], [zIn, H_FAC_T2 - 0.6], [zIn - 1.6, H_FAC_T1 + 4.4], [zOut + 0.6, H_FAC_T1 + 1.8]];
      prismX(wall, X_EF - 0.85, X_EF, pts);
      // Corner obelisk pedestal + tapered sandstone obelisk spire
      const oz = WC + s * 10.6;
      put(b, trim, [0.95, 1.6, 0.95, X_EF - 0.25, H_FAC_T1, oz, SIDES | PY]);
      put(b, M.sandstone, { ring: [0.36, 0.06, 3.0, 4, X_EF - 0.25, H_FAC_T1 + 1.6, oz], cap: true });
    }

    // Middle tier (y = 13.0..21.2 m, w = -8.2..+5.0): pilasters, coat-of-arms, tall central arched window, cornice
    put(b, wall, [0.90, H_FAC_T2 - H_NAVE_EAVE, 13.2, X_EF - 0.45, H_NAVE_EAVE, WC, SIDES]);
    band(b, trim, fE, WC - 6.8, WC + 6.8, H_FAC_T2 - 0.60, 0.60, 0.46, SIDES | PY);
    for (const pz of [WC - 6.2, WC - 4.1, WC - 2.0, WC + 2.0, WC + 4.1, WC + 6.2]) {
      pilaster(b, trim, fE, pz, H_FAC_T1, H_FAC_T2 - H_FAC_T1 - 0.60, 0.68, 0.26);
    }
    panel(b, M.stoneGrey, fE, rectOutline(1.9, 1.6), WC, 13.8, 0.14);
    win(b, M, fE, WC, 15.8, 2.3, 4.1, { trim, shape: 'arch', jambs: true });
    for (const nz of [WC - 5.15, WC - 3.05, WC + 3.05, WC + 5.15]) {
      panel(b, trim, fE, archOutline(1.1, 2.6), nz, 14.0, 0.06);
      panel(b, M.sandstone, fE, archOutline(0.85, 2.35), nz, 14.12, 0.08);
    }

    // Upper gable tier (y = 21.2..26.8 m, w = -6.1..+2.9) + scrolled volutes + 2 niche statues + rectangular window
    put(b, wall, [0.90, H_FAC_T3 - H_FAC_T2, 9.0, X_EF - 0.45, H_FAC_T2, WC, SIDES]);
    for (const s of [-1, 1]) {
      const zIn = WC + s * 4.5, zOut = WC + s * 6.3;
      const pts = s > 0
        ? [[zIn, H_FAC_T2], [zOut, H_FAC_T2], [zOut - 0.4, H_FAC_T2 + 1.6], [zIn + 0.7, H_FAC_T2 + 3.2], [zIn, H_FAC_T2 + 4.4]]
        : [[zOut, H_FAC_T2], [zIn, H_FAC_T2], [zIn, H_FAC_T2 + 4.4], [zIn - 0.7, H_FAC_T2 + 3.2], [zOut + 0.4, H_FAC_T2 + 1.6]];
      prismX(wall, X_EF - 0.85, X_EF, pts);
    }
    for (const pz of [WC - 4.1, WC - 1.9, WC + 1.9, WC + 4.1]) {
      pilaster(b, trim, fE, pz, H_FAC_T2, H_FAC_T3 - H_FAC_T2 - 0.55, 0.60, 0.24);
    }
    win(b, M, fE, WC, 22.5, 2.0, 2.8, { trim, jambs: true });
    for (const nz of [WC - 3.0, WC + 3.0]) {
      panel(b, trim, fE, archOutline(1.2, 2.7), nz, 22.4, 0.06);
      statue(b, M.sandstone, X_EF + 0.14, 22.4, nz, 2.1);
    }
    band(b, trim, fE, WC - 4.8, WC + 4.8, H_FAC_T3 - 0.55, 0.55, 0.48, SIDES | PY);

    // Triangular pediment (y = 26.8..29.0 m), closed 3D raking cornice returns, corner urn finials & iron cross (31.2 m)
    prismX(wall, X_EF - 0.90, X_EF, [[WC - 4.6, H_FAC_T3], [WC + 4.6, H_FAC_T3], [WC, H_FAC_PED]]);
    for (const s of [-1, 1]) {
      const zA = WC + s * 4.85;
      const pts = s > 0
        ? [[WC, H_FAC_PED - 0.10], [zA, H_FAC_T3 - 0.08], [zA, H_FAC_T3 + 0.20], [WC, H_FAC_PED + 0.18]]
        : [[zA, H_FAC_T3 - 0.08], [WC, H_FAC_PED - 0.10], [WC, H_FAC_PED + 0.18], [zA, H_FAC_T3 + 0.20]];
      // Closed 3D beam from X_EF - 0.05 to X_EF + 0.16 with solid top, underside, and end returns (zero sky slivers)
      prismX(trim, X_EF - 0.05, X_EF + 0.16, pts, { capMin: false, capMax: true, capBottom: true });
      // Corner pedestal & urn finial
      const fz = WC + s * 4.25;
      put(b, trim, [0.65, 0.70, 0.65, X_EF - 0.35, H_FAC_T3, fz, SIDES | PY]);
      put(b, M.sandstone, { ring: [0.22, 0.10, 0.65, 6, X_EF - 0.35, H_FAC_T3 + 0.70, fz], cap: true });
    }
    // Central pedestal + iron cross reaching JOZEF.top (31.2 m); crossbar split into two non-overlapping arms
    const cx = X_EF - 0.35;
    put(b, trim, [0.60, 0.40, 0.60, cx, H_FAC_PED - 0.10, WC, SIDES | PY]);
    put(b, M.darkMetal, [0.14, JOZEF.top - (H_FAC_PED + 0.20), 0.14, cx, H_FAC_PED + 0.20, WC, SIDES | PY]);
    put(b, M.darkMetal, [0.14, 0.14, 0.505, cx, JOZEF.top - 0.65, WC - 0.3225, 63 & ~PZ]);
    put(b, M.darkMetal, [0.14, 0.14, 0.505, cx, JOZEF.top - 0.65, WC + 0.3225, 63 & ~NZ]);
  }

  emit(obj, b);
  group.add(obj);

  // Tight masonry OBB colliders in local (u, w); fitToSite turns each to site.ang = +0.1546 rad.
  // Roof slopes are subdivided into tight stepped bands strictly inside each roof envelope; wall projections,
  // sweeping volutes, obelisks, urns, and narrow cross shaft/arms match their visible volumes.
  // 1. Nave + presbytery walls (20.3 m) + 7 tight stepped gable roof bands (26.9 m) + 3-band west gable (27.6 m)
  collider(colliders, X_W, X_EF, Z_NAVE_N, Z_NAVE_S, H_NAVE_EAVE);
  for (const [hw, topY] of [[6.07, 21.3], [4.98, 22.3], [3.90, 23.3], [2.82, 24.3], [1.73, 25.3], [0.76, 26.2], [0.12, H_RIDGE]]) {
    collider(colliders, X_W, X_EF, WC - hw, WC + hw, topY);
  }
  for (const [hw, topY] of [[4.8, 22.8], [2.6, 25.2], [0.8, H_WEST_GABLE]]) {
    collider(colliders, X_W, X_W + 0.70, WC - hw, WC + hw, topY);
  }
  // 2. North & south transept arms: walls (20.3 m) + 7 tight roof bands (26.9 m) + scrolled gables (27.9 m)
  for (const [z0, z1, zG0, zG1] of [
    [Z_N, Z_NAVE_N, Z_N, Z_N + 0.70],
    [Z_NAVE_S, Z_S, Z_S - 0.70, Z_S]
  ]) {
    collider(colliders, X_TR0, X_TR1, z0, z1, H_NAVE_EAVE);
    for (const [hw, topY] of [[5.64, 21.3], [4.63, 22.3], [3.63, 23.3], [2.62, 24.3], [1.61, 25.3], [0.70, 26.2], [0.12, H_RIDGE]]) {
      collider(colliders, U_TR - hw, U_TR + hw, z0, z1, topY);
    }
    collider(colliders, U_TR - 3.4, U_TR + 3.4, zG0, zG1, 26.0);
    collider(colliders, U_TR - 1.8, U_TR + 1.8, zG0, zG1, H_TR_GABLE);
  }
  // 3. Four side-chapel / sacristy wings: outer walls to 11.0 m + 4 tight lean-to roof bands (11.45..12.80 m)
  for (const [x0, x1] of [[X_W, X_TR0], [X_TR1, X_EF]]) {
    collider(colliders, x0, x1, Z_N, Z_NAVE_N, H_AISLE_OUT);
    for (const [zOuter, topY] of [[-12.25, 11.45], [-11.25, 11.90], [-10.20, 12.35], [-9.25, 12.80]]) {
      collider(colliders, x0, x1, zOuter, Z_NAVE_N, topY);
    }
    collider(colliders, x0, x1, Z_NAVE_S, Z_S, H_AISLE_OUT);
    for (const [zOuter, topY] of [[8.80, 11.45], [7.80, 11.90], [6.80, 12.35], [5.95, 12.80]]) {
      collider(colliders, x0, x1, Z_NAVE_S, zOuter, topY);
    }
  }
  // 4. South low cloister/terrace annex (3.5 m)
  collider(colliders, X_W, X_ANNEX_E, Z_S, Z_ANNEX_S, H_ANNEX);
  // 5. East front facade: plinth projections (2.2 m), corner quoin piers (13.0 m), sweeping side volutes, obelisks,
  //    middle & upper tiers, upper volutes, urns, stepped triangular pediment & narrow cross shaft/crossbar (31.2 m)
  collider(colliders, X_EF, X_EF + 0.22, Z_N, WC - 1.5, 2.2);
  collider(colliders, X_EF, X_EF + 0.22, WC + 1.5, Z_S, 2.2);
  collider(colliders, X_EF, 24.22, Z_N, -11.14, H_FAC_T1);
  collider(colliders, X_EF, 24.22, 7.79, Z_S, H_FAC_T1);
  // Lower sweeping volutes (u = 22.85..23.70) & corner obelisks (y = 13.0..17.6 m)
  collider(colliders, X_EF - 0.85, X_EF, WC - 10.9, WC + 10.9, 14.8);
  collider(colliders, X_EF - 0.85, X_EF, WC - 9.0, WC + 9.0, 17.4);
  collider(colliders, X_EF - 0.85, X_EF, WC - 7.4, WC + 7.4, 20.6);
  for (const s of [-1, 1]) {
    const oz = WC + s * 10.6;
    collider(colliders, X_EF - 0.72, X_EF + 0.22, oz - 0.48, oz + 0.48, 14.6);
    collider(colliders, X_EF - 0.55, X_EF + 0.05, oz - 0.30, oz + 0.30, 17.6);
    const fz = WC + s * 4.25;
    collider(colliders, X_EF - 0.68, X_EF - 0.02, fz - 0.33, fz + 0.33, 28.15);
  }
  collider(colliders, X_EF - 0.85, X_EF, WC - 6.6, WC + 6.6, H_FAC_T2);
  collider(colliders, X_EF - 0.85, X_EF, WC - 6.3, WC + 6.3, 22.8);
  collider(colliders, X_EF - 0.85, X_EF, WC - 5.2, WC + 5.2, 24.4);
  collider(colliders, X_EF - 0.90, X_EF, WC - 4.5, WC + 4.5, H_FAC_T3);
  collider(colliders, X_EF - 0.90, X_EF, WC - 3.4, WC + 3.4, 27.9);
  collider(colliders, X_EF - 0.90, X_EF, WC - 1.6, WC + 1.6, H_FAC_PED);
  // Narrow cross shaft + crossbar (air beside the cross stays FREE)
  collider(colliders, X_EF - 0.42, X_EF - 0.28, WC - 0.08, WC + 0.08, JOZEF.top);
  colliders.push({ minX: X_EF - 0.42, maxX: X_EF - 0.28, minZ: WC - 0.58, maxZ: WC + 0.58, minY: JOZEF.top - 0.68, maxY: JOZEF.top - 0.48 });

  const sSite = site('Bazylika św. Józefa');
  fitToSite([obj], sSite, colliders, c0, { height: JOZEF.top });

  // --- 7. Adjoining Carmelite monastery (OSM way/129682747): simple generic four-wing cloister quadrangle ---
  // Appended to obj AFTER fitToSite so the church keeps exact scale = 1.000 and site origin while sharing the exact
  // ~26.3 m west boundary (u = -24.44) and north return (u = -24.44..-21.73 at w = -13.22). Heights from 2024-09-17
  // GUGiK LiDAR: east wing 10.5/13.5 m, north wing 13.2/18.8 m, south & west wings 11.8/16.4 m, open central courtyard.
  if (sSite) {
    const mon = new THREE.Group();
    mon.userData.monastery = true;
    const bm = parts(0.20);
    const addMonWing = (x0, x1, z0, z1, eave, ridge, ridgeAxis, { skipWallMask = 0, wins = [] } = {}) => {
      const w = x1 - x0, d = z1 - z0, xc = (x0 + x1) / 2, zc = (z0 + z1) / 2;
      put(bm, wall, [w, eave, d, xc, 0, zc, SIDES & ~skipWallMask]);
      // Plinth & eaves cornice on exposed faces
      if (!(skipWallMask & NX)) {
        band(bm, M.stoneGrey, face('x', x0, -1), z0, z1, 0, 1.4, 0.025);
        band(bm, trim, face('x', x0, -1), z0, z1, eave - 0.35, 0.35, 0.14, SIDES | NY);
      }
      if (!(skipWallMask & PX)) {
        band(bm, M.stoneGrey, face('x', x1, 1), z0, z1, 0, 1.4, 0.025);
        band(bm, trim, face('x', x1, 1), z0, z1, eave - 0.35, 0.35, 0.14, SIDES | NY);
      }
      if (!(skipWallMask & NZ)) {
        band(bm, M.stoneGrey, face('z', z0, -1), x0, x1, 0, 1.4, 0.025);
        band(bm, trim, face('z', z0, -1), x0, x1, eave - 0.35, 0.35, 0.14, SIDES | NY);
      }
      if (!(skipWallMask & PZ)) {
        band(bm, M.stoneGrey, face('z', z1, 1), x0, x1, 0, 1.4, 0.025);
        band(bm, trim, face('z', z1, 1), x0, x1, eave - 0.35, 0.35, 0.14, SIDES | NY);
      }
      // Pitched red-tile roof + closed gable triangles
      const ov = 0.12;
      if (ridgeAxis === 'x') {
        put(bm, M.tileRed, { poly: [[x0, eave, z0 - ov], [x1, eave, z0 - ov], [x1, ridge, zc], [x0, ridge, zc]], n: [0, 0.82, -0.57] });
        put(bm, M.tileRed, { poly: [[x1, eave, z1 + ov], [x0, eave, z1 + ov], [x0, ridge, zc], [x1, ridge, zc]], n: [0, 0.82, 0.57] });
        put(bm, wall, { poly: [[x0, eave, z0 - ov], [x0, eave, z1 + ov], [x0, ridge, zc]], n: [-1, 0, 0] });
        put(bm, wall, { poly: [[x1, eave, z1 + ov], [x1, eave, z0 - ov], [x1, ridge, zc]], n: [1, 0, 0] });
      } else {
        put(bm, M.tileRed, { poly: [[x0 - ov, eave, z1], [x0 - ov, eave, z0], [xc, ridge, z0], [xc, ridge, z1]], n: [-0.82, 0.57, 0] });
        put(bm, M.tileRed, { poly: [[x1 + ov, eave, z0], [x1 + ov, eave, z1], [xc, ridge, z1], [xc, ridge, z0]], n: [0.82, 0.57, 0] });
        put(bm, wall, { poly: [[x1 + ov, eave, z0], [x0 - ov, eave, z0], [xc, ridge, z0]], n: [0, 0, -1] });
        put(bm, wall, { poly: [[x0 - ov, eave, z1], [x1 + ov, eave, z1], [xc, ridge, z1]], n: [0, 0, 1] });
      }
      for (const [f, us, vs] of wins) windowGrid(bm, M, f, us, vs, 1.25, 2.0, { trim });
    };

    // East wing (flush against church west wall u = -24.44, between north and south wings)
    addMonWing(-35.0, X_W, Z_N, 8.0, 10.5, 13.5, 'z', {
      skipWallMask: PX | NZ | PZ,
      wins: [[face('x', -35.0, -1), spread(-10.5, 5.5, 5), [2.4, 6.2]]]
    });
    // North wing (extends east to u = -21.73 along church's north return at w = -13.22)
    addMonWing(-64.5, -21.73, -28.5, Z_N, 13.2, 18.8, 'x', {
      wins: [
        [face('z', -28.5, -1), spread(-61.0, -25.0, 9), [2.4, 6.2, 9.8]],
        [face('z', Z_N, 1), spread(-51.0, -37.5, 4), [2.4, 6.2, 9.8]],
        [face('x', -21.73, 1), spread(-25.5, -16.0, 3), [2.4, 6.2, 9.8]],
        [face('x', -64.5, -1), spread(-25.5, -16.0, 3), [2.4, 6.2, 9.8]]
      ]
    });
    // South wing (flush against church south sacristy & annex at u = -24.44)
    addMonWing(-65.0, X_W, 8.0, 18.2, 11.8, 16.4, 'x', {
      wins: [
        [face('z', 18.2, 1), spread(-61.5, -27.5, 9), [2.4, 5.8, 8.8]],
        [face('z', 8.0, -1), spread(-51.0, -37.5, 4), [2.4, 5.8, 8.8]],
        [face('x', -65.0, -1), spread(10.5, 15.8, 2), [2.4, 5.8, 8.8]]
      ]
    });
    // West wing (closes the quadrangle around the open central courtyard u = -53.5..-35.0, w = -13.22..+8.0)
    addMonWing(-65.0, -53.5, Z_N, 8.0, 11.8, 16.4, 'z', {
      skipWallMask: NZ | PZ,
      wins: [
        [face('x', -65.0, -1), spread(-10.5, 5.5, 5), [2.4, 5.8, 8.8]],
        [face('x', -53.5, 1), spread(-10.5, 5.5, 5), [2.4, 5.8, 8.8]]
      ]
    });

    emit(mon, bm);
    obj.add(mon);

    // Transform monastery wing colliders into world OBBs using obj's exact fitted position & site.ang
    const cs = Math.cos(sSite.ang), sn = Math.sin(sSite.ang);
    const pushMonObb = (x0, x1, z0, z1, maxY) => {
      const u = (x0 + x1) * 0.5, w = (z0 + z1) * 0.5;
      const cx = obj.position.x + u * cs + w * sn;
      const cz = obj.position.z - u * sn + w * cs;
      const hx = (x1 - x0) * 0.5, hz = (z1 - z0) * 0.5;
      const ex = Math.abs(cs) * hx + Math.abs(sn) * hz;
      const ez = Math.abs(sn) * hx + Math.abs(cs) * hz;
      colliders.push({ minX: cx - ex, maxX: cx + ex, minZ: cz - ez, maxZ: cz + ez, maxY, obb: { cx, cz, hx, hz, cs, sn } });
    };
    pushMonObb(-35.0, X_W, Z_N, 8.0, 10.5);
    pushMonObb(-32.2, -27.2, Z_N, 8.0, 13.5);
    pushMonObb(-64.5, -21.73, -28.5, Z_N, 13.2);
    pushMonObb(-64.5, -21.73, -25.0, -16.8, 16.2);
    pushMonObb(-64.5, -21.73, -22.2, -19.5, 18.8);
    pushMonObb(-65.0, X_W, 8.0, 18.2, 11.8);
    pushMonObb(-65.0, X_W, 10.5, 15.7, 14.3);
    pushMonObb(-65.0, X_W, 12.2, 14.0, 16.4);
    pushMonObb(-65.0, -53.5, Z_N, 8.0, 11.8);
    pushMonObb(-62.0, -56.5, Z_N, 8.0, 14.3);
    pushMonObb(-60.2, -58.3, Z_N, 8.0, 16.4);
  }
}

// -------------------------------------------------------------------------------------------------------------------
// Pałac Arcybiskupi (ul. Ostrów Tumski 1, way/442010243): three-wing late-Classical residence on Ostrów Tumski
// (1852–1854 main west wing attributed by NID to Juliusz Salkowski or Gustaw Schulz, authorship uncertain, with older
// north gate wing, east wing, low dark-grey-roofed south annex and adjoining southern outbuilding way/238042132).
// Warm yellow-ochre plaster (M.plasterOchre) with off-white quoins, cornices, window surrounds and Ionic porticos
// (M.plasterWhite) under verdigris patinated green copper roofs (M.copper) on the three main wings and dark-grey
// M.slate on the low east-south annex and southern outbuilding (per GUGiK orthophoto).
// Exact local footprint matching OSM way/442010243 (w = 56.9, d = 52.7, h = 17.9, ang = +0.2627 rad):
//   x ∈ [-28.45, +28.45] (+x = ENE, -x = WSW toward Cathedral), z ∈ [-26.35, +26.35] (-z = NNW ul. Ostrów Tumski).
// -------------------------------------------------------------------------------------------------------------------
function buildPalacArcybiskupi(group, colliders, M, entranceClearances = null) {
  const sSite = site('Pałac Arcybiskupi');
  if (!sSite) return;
  const obj = new THREE.Group();
  const c0 = colliders.length;
  const b = parts(0.35);

  const plaster = M.plasterOchre;
  const white = M.plasterWhite;
  const copper = M.copper;
  const slate = M.slate;
  const clinker = M.clinker;
  const metal = M.darkMetal;
  const wood = M.wood;
  const granite = M.granite;

  // --- 1. West Main Wing (x ∈ [-25.90, -7.50], z ∈ [-21.80, +25.48], eaves 12.80 m, hipped copper ridge 16.00 m) ---
  const WX0 = -25.90, WX1 = -7.50, WZ0 = -21.80, WZ1 = 25.48;
  const W_CX = (WX0 + WX1) * 0.5; // -16.70
  const W_CZ = (WZ0 + WZ1) * 0.5; // +1.84
  const W_W = WX1 - WX0; // 18.40
  const W_D = WZ1 - WZ0; // 47.28
  const W_EAVE = 12.80;
  const W_RIDGE = 16.00;

  // Main plaster wall body (no top/bottom faces — hipped copper roof closes y = 12.80 flush on [WX0..WX1]×[WZ0..WZ1])
  put(b, plaster, [W_W, W_EAVE, W_D, W_CX, 0, W_CZ, SIDES]);

  // Subtle central avant-corps on west facade (z ∈ [-2.50, +8.10], 0.22 m proud to x = -26.12)
  const AV_Z0 = -2.50, AV_Z1 = 8.10;
  const AV_CZ = (AV_Z0 + AV_Z1) * 0.5; // +2.80
  put(b, plaster, [0.22, W_EAVE - 0.55, AV_Z1 - AV_Z0, WX0 - 0.11, 0, AV_CZ, NX | PZ | NZ]);
  // Closed top strip of avant-corps wall behind cornice (x ∈ [-26.12, -25.90] at y = 12.80)
  put(b, white, [0.22, 0.55, AV_Z1 - AV_Z0, WX0 - 0.11, W_EAVE - 0.55, AV_CZ, PZ | NZ | PY | NY]);

  const fWest = face('x', WX0, -1);
  const fWestAv = face('x', WX0 - 0.22, -1);
  const fEast = face('x', WX1, 1);
  const fNorthW = face('z', WZ0, -1);
  const fSouthW = face('z', WZ1, 1);

  // Dark clinker plinth, white string course (y = 6.00) and closed-top dentil eave cornice (y = 12.25..12.80, SIDES|PY|NY)
  for (const [f, u0, u1] of [
    [fWest, WZ0, AV_Z0], [fWest, AV_Z1, WZ1], [fWestAv, AV_Z0, AV_Z1],
    [fEast, -14.60, WZ1], [fNorthW, WX0, WX1], [fSouthW, WX0, WX1]
  ]) {
    band(b, clinker, f, u0, u1, 0, 0.85, 0.08, SIDES | PY);
    band(b, white, f, u0, u1, 6.00, 0.30, 0.14, SIDES | PY | NY);
    band(b, white, f, u0, u1, W_EAVE - 0.55, 0.55, 0.24, SIDES | PY | NY);
  }
  // Upper east wall above north wing roof (z = -21.80..-14.60, cornice only)
  band(b, white, fEast, WZ0, -14.60, W_EAVE - 0.55, 0.55, 0.24, SIDES | PY | NY);

  // White rusticated corner quoins on west main wing & avant-corps edges
  const addQuoins = (f, u, h) => {
    pilaster(b, white, f, u, 0.85, h - 1.40, 0.85, 0.14);
  };
  addQuoins(fWest, WZ0 + 0.45, W_EAVE);
  addQuoins(fWest, WZ1 - 0.45, W_EAVE);
  addQuoins(fWestAv, AV_Z0 + 0.45, W_EAVE);
  addQuoins(fWestAv, AV_Z1 - 0.45, W_EAVE);
  addQuoins(fNorthW, WX0 + 0.45, W_EAVE);
  addQuoins(fNorthW, WX1 - 0.45, W_EAVE);
  addQuoins(fSouthW, WX0 + 0.45, W_EAVE);
  addQuoins(fSouthW, WX1 - 0.45, W_EAVE);
  addQuoins(fEast, WZ1 - 0.45, W_EAVE);

  // West entrance Ionic portico (x ∈ [-28.45, -26.12], z ∈ [-0.80, +6.34], flat balcony deck at y = 6.00 m)
  const PT_X0 = -28.45, PT_X1 = WX0 - 0.22; // -28.45 .. -26.12
  const PT_Z0 = -0.80, PT_Z1 = 6.34;
  const PT_CX = (PT_X0 + PT_X1) * 0.5;
  const PT_CZ = (PT_Z0 + PT_Z1) * 0.5; // +2.77
  const PT_W = PT_X1 - PT_X0; // 2.33
  const PT_D = PT_Z1 - PT_Z0; // 7.14
  // Single non-overlapping stepped granite entrance solid (zero coplanar faces: lower step x ∈ [-28.45, -27.90],
  // upper platform x ∈ [-27.90, -26.12] with exposed NX riser only for y ∈ [0.38, 0.75])
  const ST_X = -27.90, ST_Z0 = PT_CZ - 1.80, ST_Z1 = PT_CZ + 1.80;
  put(b, granite, [ST_X - PT_X0, 0.38, ST_Z1 - ST_Z0, (PT_X0 + ST_X) * 0.5, 0, PT_CZ, NX | PZ | NZ | PY]);
  put(b, granite, [PT_X1 - ST_X, 0.75, ST_Z1 - ST_Z0, (ST_X + PT_X1) * 0.5, 0, PT_CZ, PZ | NZ | PY]);
  put(b, granite, { poly: [[ST_X, 0.38, ST_Z0], [ST_X, 0.38, ST_Z1], [ST_X, 0.75, ST_Z1], [ST_X, 0.75, ST_Z0]], n: [-1, 0, 0] });
  // Recessed dark-wood arched main portal on west avant-corps
  panel(b, wood, fWestAv, archOutline(2.10, 4.10), PT_CZ, 0.75, 0.03);
  // 4 Ionic white columns along x = -28.05 supporting the balcony entablature (y = 0.75..5.10)
  const portColZs = [-0.35, 1.50, 4.04, 5.89];
  for (const cz of portColZs) {
    put(b, clinker, [0.76, 0.75, 0.76, -28.05, 0, cz, SIDES | PY]);
    column(b, white, -28.05, 0.75, cz, 4.35, 0.27, 8);
  }
  // Portico flat entablature slab (y = 5.10..6.00 m, matching LiDAR 6.0 m)
  put(b, white, [PT_W, 0.90, PT_D, PT_CX, 5.10, PT_CZ, SIDES | PY | NY]);
  // Wrought-iron balcony railing atop portico (y = 6.00..7.05 m)
  put(b, metal, [0.08, 1.05, PT_D, PT_X0 + 0.06, 6.00, PT_CZ, SIDES | PY]);
  put(b, metal, [PT_W, 1.05, 0.08, PT_CX, 6.00, PT_Z0 + 0.06, SIDES | PY]);
  put(b, metal, [PT_W, 1.05, 0.08, PT_CX, 6.00, PT_Z1 - 0.06, SIDES | PY]);

  // Piano nobile above portico: 3 tall arched windows + 2 arched niches with white marble statues of Sts. Peter & Paul
  for (const wz of [-0.15, PT_CZ, 5.69]) {
    win(b, M, fWestAv, wz, 6.45, 1.55, 4.45, { shape: 'arch', trim: white, jambs: true, sill: false });
  }
  for (const nz of [1.31, 4.23]) {
    panel(b, M.plasterCream, fWestAv, archOutline(0.95, 2.75), nz, 7.20, 0.03);
    statue(b, white, WX0 - 0.32, 7.25, nz, 1.85);
  }

  // Flanking west facade windows (4 bays north, 3 bays south, 2 storeys) + ground-floor flanking windows under portico
  win(b, M, fWestAv, -0.35, 1.65, 1.25, 2.60, { trim: white, jambs: true });
  win(b, M, fWestAv, 5.89, 1.65, 1.25, 2.60, { trim: white, jambs: true });
  windowGrid(b, M, fWest, spread(-18.2, -6.4, 4), [1.65, 7.15], 1.30, 2.75, { trim: white, jambs: true, hood: true });
  windowGrid(b, M, fWest, spread(11.4, 21.8, 3), [1.65, 7.15], 1.30, 2.75, { trim: white, jambs: true, hood: true });

  // North end of west wing (3 bays + central wrought-iron balcony, matching 2025 photo)
  const northEndXs = [-22.20, -16.70, -11.20];
  windowGrid(b, M, fNorthW, northEndXs, [7.15], 1.45, 3.05, { trim: white, jambs: true, hood: true });
  windowGrid(b, M, fNorthW, [-22.20, -11.20], [1.65], 1.45, 2.80, { trim: white, jambs: true });
  put(b, white, [3.20, 0.24, 0.90, -16.70, 6.20, WZ0 - 0.45, SIDES | PY | NY]);
  put(b, metal, [3.10, 0.95, 0.08, -16.70, 6.44, WZ0 - 0.84, SIDES | PY]);

  // South end & east courtyard facade of west wing
  windowGrid(b, M, fSouthW, northEndXs, [1.65, 7.15], 1.35, 2.75, { trim: white, jambs: true, hood: true });
  windowGrid(b, M, fEast, spread(-11.8, 22.0, 8), [1.65, 7.15], 1.30, 2.70, { trim: white, jambs: true });

  // Hipped green copper roof on West Main Wing (meets exact wall perimeter [WX0..WX1]×[WZ0..WZ1] at y = 12.80;
  // projecting cornices carry their own unique PY tops strictly outside the roof footprint -> zero coplanar overlap)
  const WR_Z0 = -14.00, WR_Z1 = 17.50;
  put(b, copper, { poly: [[WX0, W_EAVE, WZ0], [WX0, W_EAVE, WZ1], [W_CX, W_RIDGE, WR_Z1], [W_CX, W_RIDGE, WR_Z0]], n: [-1, 1, 0] });
  put(b, copper, { poly: [[WX1, W_EAVE, WZ1], [WX1, W_EAVE, WZ0], [W_CX, W_RIDGE, WR_Z0], [W_CX, W_RIDGE, WR_Z1]], n: [1, 1, 0] });
  put(b, copper, { poly: [[WX1, W_EAVE, WZ0], [WX0, W_EAVE, WZ0], [W_CX, W_RIDGE, WR_Z0]], n: [0, 1, -1] });
  put(b, copper, { poly: [[WX0, W_EAVE, WZ1], [WX1, W_EAVE, WZ1], [W_CX, W_RIDGE, WR_Z1]], n: [0, 1, 1] });

  // Four brick roof chimneys on West Main Wing (summit at u = -14.86, w = +12.66 -> 17.90 m matching 2024 LiDAR)
  const addChimney = (cx, cz, topY, w = 1.0, d = 1.1) => {
    const baseY = 14.0;
    put(b, clinker, [w, topY - baseY - 0.20, d, cx, baseY, cz, SIDES]);
    put(b, metal, [w + 0.12, 0.20, d + 0.12, cx, topY - 0.20, cz, SIDES | PY | NY]);
  };
  addChimney(-14.86, 12.66, PALAC_ARC.top, 1.05, 1.20); // 17.90 m summit
  addChimney(-14.74, -14.75, 17.20, 1.00, 1.10);
  addChimney(-15.50, -6.15, 16.50, 0.90, 1.00);
  addChimney(-15.81, 18.10, 16.60, 0.90, 1.00);

  // --- 2. North Gate Wing (x ∈ [-7.50, +19.75], z ∈ [-25.10, -14.60], eaves 9.20 m, ridge 11.80 m) ---
  const NX0 = WX1, NX1 = 19.75, NZ0 = -25.10, NZ1 = -14.60;
  const N_EAVE = 9.20, N_RIDGE = 11.80;
  // Wall body omits PX (flush into east wing) and PY/NY; west end z ∈ [-25.10, -21.80] projects 3.3 m north of the
  // west wing so its west wall return and west roof gable are explicitly closed (zero sky gap from NW oblique views).
  put(b, plaster, [NX1 - NX0, N_EAVE, NZ1 - NZ0, (NX0 + NX1) * 0.5, 0, (NZ0 + NZ1) * 0.5, NZ | PZ]);
  put(b, plaster, { poly: [[NX0, 0, WZ0], [NX0, 0, NZ0], [NX0, N_EAVE, NZ0], [NX0, N_EAVE, WZ0]], n: [-1, 0, 0] });
  put(b, plaster, { poly: [[NX0, N_EAVE, NZ1], [NX0, N_EAVE, NZ0], [NX0, N_RIDGE, (NZ0 + NZ1) * 0.5]], n: [-1, 0, 0] });

  const fNorthG = face('z', NZ0, -1);
  const fSouthG = face('z', NZ1, 1);
  band(b, clinker, fNorthG, NX0, NX1, 0, 0.65, 0.08, SIDES | PY);
  band(b, white, fNorthG, NX0, NX1, N_EAVE - 0.40, 0.40, 0.18, SIDES | PY | NY);
  band(b, clinker, fSouthG, NX0, NX1, 0, 0.65, 0.08, SIDES | PY);
  band(b, white, fSouthG, NX0, NX1, N_EAVE - 0.40, 0.40, 0.18, SIDES | PY | NY);

  // Monumental North Gate Portal (two giant two-storey white columns + entablature + stepped attic + coat of arms)
  const GX = 5.50;
  for (const gx of [GX - 2.90, GX + 2.90]) {
    put(b, clinker, [1.05, 0.65, 0.95, gx, 0, NZ0 - 0.35, SIDES | PY]);
    column(b, white, gx, 0.65, NZ0 - 0.35, 7.65, 0.42, 8);
  }
  put(b, white, [7.20, 1.15, 1.05, GX, 8.30, NZ0 - 0.35, SIDES | PY | NY]);
  put(b, white, [6.40, 0.95, 0.70, GX, 9.45, NZ0 - 0.25, SIDES | PY]);
  // Sculpted white coat-of-arms cartouche atop the gate attic (y = 10.40..11.80 m)
  put(b, white, [2.80, 0.85, 0.50, GX, 10.40, NZ0 - 0.20, SIDES | PY]);
  put(b, white, [1.50, 0.55, 0.45, GX, 11.25, NZ0 - 0.20, SIDES | PY]);
  // Arched dark-wood carriage gate & upper window between the giant columns
  panel(b, wood, fNorthG, archOutline(3.20, 4.30), GX, 0, 0.03);
  win(b, M, fNorthG, GX, 5.55, 1.40, 2.05, { trim: white, jambs: true });

  // Flanking north facade windows (2 bays west of gate, 4 bays east with side door + granite steps)
  windowGrid(b, M, fNorthG, [-4.40, -0.60], [1.40, 5.55], 1.25, 2.25, { trim: white, jambs: true });
  windowGrid(b, M, fNorthG, [10.80, 13.50, 16.20, 18.40], [5.55], 1.25, 2.25, { trim: white, jambs: true });
  windowGrid(b, M, fNorthG, [13.50, 16.20, 18.40], [1.40], 1.25, 2.35, { trim: white, jambs: true });
  // Side door & steps at x = +10.80
  put(b, granite, [1.90, 0.65, 0.90, 10.80, 0, NZ0 - 0.45, SIDES | PY]);
  panel(b, wood, fNorthG, rectOutline(1.25, 2.75), 10.80, 0.65, 0.03);
  // Courtyard (south) facade of north wing
  windowGrid(b, M, fSouthG, spread(-4.2, 16.5, 6), [1.40, 5.55], 1.25, 2.20, { trim: white, jambs: true });

  // --- 3. East Wing — North Section (x ∈ [+19.75, +28.21], z ∈ [-26.11, -1.80]; 0.24 m window sills reach exact +28.45 / -26.35) ---
  const EX0 = 19.75, EX1 = 28.21, EZ0 = -26.11, EZ1 = -1.80;
  const E_CX = (EX0 + EX1) * 0.5; // +23.98
  put(b, plaster, [EX1 - EX0, N_EAVE, EZ1 - EZ0, E_CX, 0, (EZ0 + EZ1) * 0.5, SIDES]);

  const fEastOut = face('x', EX1, 1);
  const fEastIn = face('x', EX0, -1);
  const fEastN = face('z', EZ0, -1);
  const fEastS = face('z', EZ1, 1);
  for (const [f, u0, u1] of [[fEastOut, EZ0, EZ1], [fEastIn, NZ1, EZ1], [fEastN, EX0, EX1], [fEastS, EX0, EX1]]) {
    band(b, clinker, f, u0, u1, 0, 0.65, 0.08, SIDES | PY);
    band(b, white, f, u0, u1, N_EAVE - 0.40, 0.40, 0.18, SIDES | PY | NY);
  }
  addQuoins(fEastOut, EZ0 + 0.45, N_EAVE);
  addQuoins(fEastN, EX1 - 0.45, N_EAVE);
  windowGrid(b, M, fEastOut, spread(-23.2, -4.8, 6), [1.40, 5.55], 1.25, 2.20, { trim: white, jambs: true });
  windowGrid(b, M, fEastIn, spread(-12.2, -4.4, 3), [1.40, 5.55], 1.25, 2.20, { trim: white, jambs: true });
  windowGrid(b, M, fEastN, [22.2, 26.0], [1.40, 5.55], 1.25, 2.20, { trim: white, jambs: true });

  // Watertight shared-vertex L-mitred copper roofs over North Wing + East-North Wing (all eaves 9.20 m, ridges 11.80 m)
  const NR_Z = (NZ0 + NZ1) * 0.5; // -19.85
  const ER_Z1 = -5.50;
  put(b, copper, { poly: [[NX0, N_EAVE, NZ0], [EX0, N_EAVE, NZ0], [E_CX, N_RIDGE, NR_Z], [NX0, N_RIDGE, NR_Z]], n: [0, 1, -1] });
  put(b, copper, { poly: [[EX0, N_EAVE, NZ1], [NX0, N_EAVE, NZ1], [NX0, N_RIDGE, NR_Z], [E_CX, N_RIDGE, NR_Z]], n: [0, 1, 1] });
  put(b, copper, { poly: [[EX1, N_EAVE, EZ0], [EX0, N_EAVE, EZ0], [E_CX, N_RIDGE, NR_Z]], n: [0, 1, -1] });
  put(b, copper, { poly: [[EX0, N_EAVE, EZ0], [EX0, N_EAVE, NZ0], [E_CX, N_RIDGE, NR_Z]], n: [-1, 1, 0] });
  put(b, copper, { poly: [[EX1, N_EAVE, EZ1], [EX1, N_EAVE, EZ0], [E_CX, N_RIDGE, NR_Z], [E_CX, N_RIDGE, ER_Z1]], n: [1, 1, 0] });
  put(b, copper, { poly: [[EX0, N_EAVE, NZ1], [EX0, N_EAVE, EZ1], [E_CX, N_RIDGE, ER_Z1], [E_CX, N_RIDGE, NR_Z]], n: [-1, 1, 0] });
  put(b, copper, { poly: [[EX0, N_EAVE, EZ1], [EX1, N_EAVE, EZ1], [E_CX, N_RIDGE, ER_Z1]], n: [0, 1, 1] });

  // Two brick chimneys on north wing ridge (y = 11.2..12.6 m / 12.5 m)
  put(b, clinker, [0.85, 1.40, 0.85, 12.2, 11.2, NR_Z, SIDES | PY]);
  put(b, clinker, [0.85, 1.30, 0.85, -1.5, 11.2, NR_Z, SIDES | PY]);

  // --- 4. East Wing — South Low Annex (x ∈ [+21.35, +28.21], z ∈ [-1.80, +26.21], eaves 4.00 m, dark-grey M.slate ridge 6.00 m) ---
  const AX0 = 21.35, AX1 = 28.21, AZ0 = -1.80, AZ1 = 26.21;
  const A_CX = (AX0 + AX1) * 0.5; // +24.78
  const A_EAVE = 4.00, A_RIDGE = 6.00;
  put(b, plaster, [AX1 - AX0, A_EAVE, AZ1 - AZ0, A_CX, 0, (AZ0 + AZ1) * 0.5, PX | NX | PZ]);
  const fAnnE = face('x', AX1, 1);
  const fAnnW = face('x', AX0, -1);
  const fAnnS = face('z', AZ1, 1);
  for (const [f, u0, u1] of [[fAnnE, AZ0, AZ1], [fAnnW, AZ0, AZ1], [fAnnS, AX0, AX1]]) {
    band(b, clinker, f, u0, u1, 0, 0.45, 0.06, SIDES | PY);
    band(b, white, f, u0, u1, A_EAVE - 0.25, 0.25, 0.14, SIDES | PY | NY);
  }
  windowGrid(b, M, fAnnE, spread(1.5, 23.0, 6), [1.30], 1.15, 1.65, { trim: white, jambs: true });
  windowGrid(b, M, fAnnW, [2.0, 6.5, 15.5, 20.0, 23.8], [1.30], 1.15, 1.65, { trim: white, jambs: true });
  panel(b, wood, fAnnW, rectOutline(2.80, 2.95), 11.0, 0, 0.025);
  // Dark-grey M.slate hipped roof on South Annex (matching GUGiK orthophoto material boundary at z = -1.80)
  const AR_Z1 = 23.20;
  put(b, slate, { poly: [[AX1, A_EAVE, AZ1], [AX1, A_EAVE, AZ0], [A_CX, A_RIDGE, AZ0], [A_CX, A_RIDGE, AR_Z1]], n: [1, 1, 0] });
  put(b, slate, { poly: [[AX0, A_EAVE, AZ0], [AX0, A_EAVE, AZ1], [A_CX, A_RIDGE, AR_Z1], [A_CX, A_RIDGE, AZ0]], n: [-1, 1, 0] });
  put(b, slate, { poly: [[AX0, A_EAVE, AZ1], [AX1, A_EAVE, AZ1], [A_CX, A_RIDGE, AR_Z1]], n: [0, 1, 1] });

  emit(obj, b);

  // --- Colliders (tight to rendered solids: avant-corps, stepped entrance, column bases/shafts, slab, 3 railings,
  //     both north chimneys, 4-band sloped annex roof) ---
  // West Main Wing walls + projecting avant-corps + 3-band hipped roof + 4 chimneys
  collider(colliders, WX0, WX1, WZ0, WZ1, W_EAVE);
  collider(colliders, WX0 - 0.22, WX0, AV_Z0, AV_Z1, W_EAVE);
  collider(colliders, WX0 + 2.4, WX1 - 2.4, WZ0 + 2.4, WZ1 - 2.4, 13.90);
  collider(colliders, WX0 + 5.2, WX1 - 5.2, WZ0 + 5.0, WZ1 - 5.0, 15.00);
  collider(colliders, WX0 + 7.8, WX1 - 7.8, WR_Z0, WR_Z1, W_RIDGE);
  collider(colliders, -15.45, -14.27, 12.00, 13.32, PALAC_ARC.top);
  collider(colliders, -15.30, -14.18, -15.35, -14.15, 17.20);
  collider(colliders, -16.00, -15.00, -6.70, -5.60, 16.50);
  collider(colliders, -16.30, -15.30, 17.55, 18.65, 16.60);
  // West entrance stepped granite platform (0..0.38 lower step, 0..0.75 upper platform; walkable atop at y >= 0.75
  // and beside platform at y = 0)
  collider(colliders, PT_X0, ST_X, ST_Z0, ST_Z1, 0.38);
  collider(colliders, ST_X, PT_X1, ST_Z0, ST_Z1, 0.75);
  // 4 Ionic portico columns: 0.76 m plinths (0..0.75) + tight 0.54 m shafts (0.75..5.10)
  for (const cz of portColZs) {
    collider(colliders, -28.43, -27.67, cz - 0.38, cz + 0.38, 0.75);
    colliders.push({ minX: -28.32, maxX: -27.78, minZ: cz - 0.27, maxZ: cz + 0.27, minY: 0.75, maxY: 5.10 });
  }
  // Portico overhead balcony slab (5.10..6.00) + 3 separate thin railing colliders (6.00..7.05; open air between!)
  colliders.push({ minX: PT_X0, maxX: PT_X1, minZ: PT_Z0, maxZ: PT_Z1, minY: 5.10, maxY: 6.00 });
  colliders.push({ minX: PT_X0, maxX: PT_X0 + 0.12, minZ: PT_Z0, maxZ: PT_Z1, minY: 6.00, maxY: 7.05 });
  colliders.push({ minX: PT_X0, maxX: PT_X1, minZ: PT_Z0, maxZ: PT_Z0 + 0.12, minY: 6.00, maxY: 7.05 });
  colliders.push({ minX: PT_X0, maxX: PT_X1, minZ: PT_Z1 - 0.12, maxZ: PT_Z1, minY: 6.00, maxY: 7.05 });
  // North Gate Wing walls + 2-band roof + both ridge chimneys + monumental gate columns/attic
  collider(colliders, NX0, NX1, NZ0, NZ1, N_EAVE);
  collider(colliders, NX0, NX1, NZ0 + 2.2, NZ1 - 2.2, 10.50);
  collider(colliders, NX0, NX1, NZ0 + 4.2, NZ1 - 4.2, N_RIDGE);
  colliders.push({ minX: 11.77, maxX: 12.63, minZ: NR_Z - 0.43, maxZ: NR_Z + 0.43, minY: 11.20, maxY: 12.60 });
  colliders.push({ minX: -1.93, maxX: -1.07, minZ: NR_Z - 0.43, maxZ: NR_Z + 0.43, minY: 11.20, maxY: 12.50 });
  collider(colliders, GX - 3.45, GX - 2.35, NZ0 - 0.85, NZ0, 9.45);
  collider(colliders, GX + 2.35, GX + 3.45, NZ0 - 0.85, NZ0, 9.45);
  colliders.push({ minX: GX - 3.60, maxX: GX + 3.60, minZ: NZ0 - 0.88, maxZ: NZ0, minY: 8.30, maxY: 11.80 });
  // East-North Wing walls + 2-band roof
  collider(colliders, EX0, EX1, EZ0, EZ1, N_EAVE);
  collider(colliders, EX0 + 1.8, EX1 - 1.8, EZ0 + 2.4, EZ1 - 2.2, 10.50);
  collider(colliders, EX0 + 3.4, EX1 - 3.4, EZ0 + 5.2, ER_Z1, N_RIDGE);
  // East-South Low Annex walls + 4-band sloped roof colliders strictly inside the 4.0..6.0 m pitch
  collider(colliders, AX0, AX1, AZ0, AZ1, A_EAVE);
  const aHalf = (AX1 - AX0) * 0.5;
  for (let k = 1; k <= 4; k++) {
    const yTop = A_EAVE + k * 0.5;
    const hx = Math.max(0.25, aHalf * (1 - k / 4));
    const zMax = AZ1 - (AZ1 - AR_Z1) * (k / 4);
    collider(colliders, A_CX - hx, A_CX + hx, AZ0, zMax, yTop);
  }

  fitToSite([obj], sSite, colliders, c0, { height: PALAC_ARC.top });

  // Register north carriage-gate approach clearance so procedural street trees shift clear of the portal
  const cs = Math.cos(sSite.ang), sn = Math.sin(sSite.ang);
  if (entranceClearances) {
    const gu = GX, gw = NZ0 - 2.6;
    entranceClearances.push({
      cx: obj.position.x + gu * cs + gw * sn,
      cz: obj.position.z - gu * sn + gw * cs,
      hx: 4.2, hz: 2.8, cs, sn
    });
  }

  // Adjoining southern outbuilding (OSM way/238042132, connected across the 1.87 m SE seam where 2024 LiDAR reads
  // 2.6–3.7 m and NID describes connected southern outbuildings; appended after fitToSite so the palace keeps exact
  // scale = 1.000 and site origin). Simple ochre-plaster 1-storey mass (eaves 3.8 m) with dark-grey M.slate hipped
  // roof (5.4 m, matching 2024 LiDAR p50 4.52 m / p90 5.20 m) and a 3.2 m masonry connector wall flush to the annex.
  {
    const out = new THREE.Group();
    out.userData.outbuilding = true;
    const bo = parts(0.20);
    const OX0 = 0.95, OX1 = 19.55, OZ0 = 26.40, OZ1 = 35.90;
    const O_CX = (OX0 + OX1) * 0.5, O_CZ = (OZ0 + OZ1) * 0.5;
    const O_EAVE = 3.80, O_RIDGE = 5.40;
    put(bo, plaster, [OX1 - OX0, O_EAVE, OZ1 - OZ0, O_CX, 0, O_CZ, SIDES]);
    // Dark-grey hipped roof matching GUGiK orthophoto
    const OR_X0 = OX0 + 4.5, OR_X1 = OX1 - 4.5;
    put(bo, slate, { poly: [[OX0, O_EAVE, OZ0], [OX1, O_EAVE, OZ0], [OR_X1, O_RIDGE, O_CZ], [OR_X0, O_RIDGE, O_CZ]], n: [0, 1, -1] });
    put(bo, slate, { poly: [[OX1, O_EAVE, OZ1], [OX0, O_EAVE, OZ1], [OR_X0, O_RIDGE, O_CZ], [OR_X1, O_RIDGE, O_CZ]], n: [0, 1, 1] });
    put(bo, slate, { poly: [[OX0, O_EAVE, OZ1], [OX0, O_EAVE, OZ0], [OR_X0, O_RIDGE, O_CZ]], n: [-1, 1, 0] });
    put(bo, slate, { poly: [[OX1, O_EAVE, OZ0], [OX1, O_EAVE, OZ1], [OR_X1, O_RIDGE, O_CZ]], n: [1, 1, 0] });
    // 1.87 m masonry connector wall spanning from outbuilding NE corner (19.55, 26.40) flush to palace annex (21.35, 25.80)
    put(bo, plaster, [AX0 - OX1, 3.20, 0.65, (OX1 + AX0) * 0.5, 0, 26.10, SIDES | PY]);
    emit(out, bo);
    obj.add(out);

    const pushOutObb = (x0, x1, z0, z1, maxY) => {
      const u = (x0 + x1) * 0.5, w = (z0 + z1) * 0.5;
      const cx = obj.position.x + u * cs + w * sn;
      const cz = obj.position.z - u * sn + w * cs;
      const hx = (x1 - x0) * 0.5, hz = (z1 - z0) * 0.5;
      const ex = Math.abs(cs) * hx + Math.abs(sn) * hz;
      const ez = Math.abs(sn) * hx + Math.abs(cs) * hz;
      colliders.push({ minX: cx - ex, maxX: cx + ex, minZ: cz - ez, maxZ: cz + ez, maxY, obb: { cx, cz, hx, hz, cs, sn } });
    };
    pushOutObb(OX0, OX1, OZ0, OZ1, O_EAVE);
    pushOutObb(OX0 + 2.4, OX1 - 2.4, OZ0 + 2.2, OZ1 - 2.2, 4.60);
    pushOutObb(OR_X0, OR_X1, O_CZ - 1.2, O_CZ + 1.2, O_RIDGE);
    pushOutObb(OX1, AX0, 25.77, 26.43, 3.20);
  }

  group.add(obj);
}

// -------------------------------------------------------------------------------------------------------------------
// Psałteria (ul. Ostrów Tumski 9, way/50350284): early-16th-century (1518, Bp. Jan Lubrański) late-Gothic brick house
// of the cathedral psalmists, rebuilt 1948 and restored 2016. Today's building has NO open ground-floor arcade: it is
// a 3-storey rectangular house (11.1 × 26.5 m) in warm buff/tan weathered brickwork (M.sandstone, clearly distinct
// from the terracotta M.tileRed roof, with M.brick window arches/hoods and blendes matching 2018–2019 photos), a
// pointed-arch east Gothic portal and pointed central windows facing Kościół NMP in Summo / Cathedral, two 4-tier
// stepped Gothic gables (21.1 m masonry + 21.4 m weathervane finials) and two crenellated ridge chimneys (21.4/21.2 m).
// Exact local footprint: x ∈ [-5.55, +5.55] (+x = ENE), z ∈ [-13.25, +13.25] (-z = NNW).
// -------------------------------------------------------------------------------------------------------------------
function buildPsalteria(group, colliders, M) {
  const sSite = site('Psałteria');
  if (!sSite) return;
  const obj = new THREE.Group();
  const c0 = colliders.length;
  const b = parts(0.40);

  // Warm buff/tan weathered brickwork distinct from the red clay-tile roof (matching 2018/2019 Wikimedia Commons photos)
  const wallBrick = M.sandstone;
  const trimBrick = M.brick;
  const tile = M.tileRed;
  const wood = M.wood;
  const metal = M.darkMetal;

  const X0 = -5.50, X1 = 5.50; // 11.00 m walls (roof eaves overhang 5 cm to ±5.55 -> exact w = 11.10 m)
  const Z0 = -13.25, Z1 = 13.25; // exact d = 26.50 m
  const EAVE = 12.00;
  const RIDGE = 20.00;
  const GT = 0.45; // gable wall thickness (z ∈ [-13.25, -12.80] and [+12.80, +13.25])

  // Main 3-storey rectangular brick body (omits PY/NY so zero coplanar overlap with roof & gables)
  put(b, wallBrick, [X1 - X0, EAVE, Z1 - Z0, 0, 0, 0, SIDES]);

  const fEast = face('x', X1, 1); // ENE facing Kościół NMP & Cathedral
  const fWest = face('x', X0, -1); // WSW facing Warta
  const fNorth = face('z', Z0, -1);
  const fSouth = face('z', Z1, 1);

  // Subtle brick plinth & eave string course
  for (const [f, u0, u1] of [[fEast, Z0, Z1], [fWest, Z0, Z1], [fNorth, X0, X1], [fSouth, X0, X1]]) {
    band(b, trimBrick, f, u0, u1, 0, 0.70, 0.05, SIDES | PY);
  }
  band(b, trimBrick, fEast, Z0, Z1, EAVE - 0.25, 0.25, 0.08, SIDES | NY);
  band(b, trimBrick, fWest, Z0, Z1, EAVE - 0.25, 0.25, 0.08, SIDES | NY);

  // East long facade (7 bays): central pointed Gothic portal + pointed windows on 2nd/3rd floors, 3+3 rectangular bays
  const sideZs = [-10.20, -6.80, -3.40, 3.40, 6.80, 10.20];
  panel(b, trimBrick, fEast, pointOutline(2.15, 3.80), 0, 0, 0.015);
  panel(b, wood, fEast, pointOutline(1.65, 3.35), 0, 0, 0.03);
  win(b, M, fEast, 0, 4.70, 1.25, 2.55, { shape: 'point', trim: trimBrick, sill: true });
  win(b, M, fEast, 0, 8.55, 1.25, 2.50, { shape: 'point', trim: trimBrick, sill: true });
  windowGrid(b, M, fEast, sideZs, [1.20, 5.00, 8.80], 1.15, 2.15, { trim: trimBrick, sill: true, hood: true });

  // West long facade (7 rectangular window bays across 3 storeys)
  windowGrid(b, M, fWest, [-10.20, -6.80, -3.40, 0, 3.40, 6.80, 10.20], [1.20, 5.00, 8.80], 1.15, 2.15, { trim: trimBrick, sill: true, hood: true });

  // Short NNW & SSE end walls below gables (2 ground windows + 2 outer upper windows flanking blind central panels)
  for (const f of [fNorth, fSouth]) {
    windowGrid(b, M, f, [-2.25, 1.95], [1.20], 1.20, 2.20, { trim: trimBrick, sill: true, hood: true });
    windowGrid(b, M, f, [-3.35, 3.35], [5.00, 8.80], 1.20, 2.15, { trim: trimBrick, sill: true, hood: true });
    for (const vy of [5.00, 8.80]) {
      panel(b, trimBrick, f, rectOutline(1.25, 2.15), 0, vy, 0.03);
    }
    band(b, trimBrick, f, X0, X1, EAVE - 0.22, 0.22, 0.08, SIDES | PY | NY);
  }

  // Steep red clay-tile gabled roof (eaves x = ±5.55 at y = 12.00, ridge x = 0 at y = 20.00, z ∈ [-12.80, +12.80])
  const RZ0 = Z0 + GT, RZ1 = Z1 - GT;
  const EX = 5.55;
  put(b, tile, { poly: [[EX, EAVE, RZ1], [EX, EAVE, RZ0], [0, RIDGE, RZ0], [0, RIDGE, RZ1]], n: [8, 5.55, 0] });
  put(b, tile, { poly: [[-EX, EAVE, RZ0], [-EX, EAVE, RZ1], [0, RIDGE, RZ1], [0, RIDGE, RZ0]], n: [-8, 5.55, 0] });
  // Closed 5 cm eave soffits (NY) so looking up from street level shows zero gap
  put(b, wallBrick, [0.05, 0.04, RZ1 - RZ0, X1 + 0.025, EAVE - 0.04, 0, PX | NY]);
  put(b, wallBrick, [0.05, 0.04, RZ1 - RZ0, X0 - 0.025, EAVE - 0.04, 0, NX | NY]);

  // Two 4-tier stepped Gothic brick gables (z ∈ [-13.25, -12.80] and [+12.80, +13.25]) with blind arches & pinnacles
  const pinnacleSpecs = [[5.15, 15.20, 0.75], [3.65, 17.60, 0.70], [2.15, 19.70, 0.65], [0.85, 20.45, 0.45]];
  const addSteppedGable = (sg) => {
    const zc = sg * (Z1 - GT * 0.5); // ±13.025
    const fOut = face('z', sg * Z1, sg);
    const tiers = [
      [11.00, 12.00, 15.20],
      [8.00, 15.20, 17.60],
      [5.00, 17.60, 19.70],
      [2.20, 19.70, 20.45],
      [0.90, 20.45, 21.10]
    ];
    for (const [tw, y0, y1] of tiers) {
      put(b, wallBrick, [tw, y1 - y0, GT, 0, y0, zc, SIDES | PY]);
    }
    for (const [px, py, ph] of pinnacleSpecs) {
      for (const sx of [-1, 1]) {
        put(b, wallBrick, [0.55, ph, GT, sx * px, py, zc, SIDES | PY]);
      }
    }
    for (const bx of [-3.75, -1.25, 1.25, 3.75]) {
      panel(b, trimBrick, fOut, pointOutline(1.70, 2.55), bx, 12.35, 0.03);
    }
    win(b, M, fOut, -1.25, 12.60, 0.65, 1.05, { shape: 'arch', trim: trimBrick, sill: false });
    win(b, M, fOut, 1.25, 12.60, 0.65, 1.05, { shape: 'arch', trim: trimBrick, sill: false });
    for (const bx of [-2.40, 0, 2.40]) {
      panel(b, trimBrick, fOut, pointOutline(1.60, 1.85), bx, 15.45, 0.03);
    }
    for (const bx of [-1.15, 1.15]) {
      panel(b, trimBrick, fOut, pointOutline(1.45, 1.55), bx, 17.85, 0.03);
    }
    // Iron weathervane finial atop gable peak (y = 21.10..21.40 m)
    put(b, metal, [0.06, 0.30, 0.06, 0, 21.10, zc, SIDES | PY]);
    put(b, metal, [0.55, 0.06, 0.05, 0, 21.28, zc, SIDES | PY | NY]);
  };
  addSteppedGable(-1);
  addSteppedGable(1);

  // Two tall brick ridge chimneys (matching 2024 LiDAR peaks 21.44 m at w = -5.46 & 21.23 m at w = +7.65)
  const addRidgeChimney = (cx, cz, topY) => {
    const baseY = 18.60;
    put(b, wallBrick, [0.90, topY - baseY - 0.35, 1.50, cx, baseY, cz, SIDES]);
    put(b, trimBrick, [0.98, 0.35, 1.58, cx, topY - 0.35, cz, SIDES | PY | NY]);
  };
  addRidgeChimney(0.10, -5.45, PSALTERIA.top); // 21.40 m summit
  addRidgeChimney(-0.35, 7.65, 21.20);

  emit(obj, b);

  // --- Colliders (3-storey body, 8 fine 1 m roof bands, stepped gable tiers + all 8 pinnacles + separate 21.10..21.40
  //     finial, and 2 ridge chimneys) ---
  collider(colliders, X0, X1, Z0, Z1, EAVE);
  for (let k = 1; k <= 8; k++) {
    const yTop = EAVE + k;
    const hx = Math.max(0.18, EX * (1 - k / 8));
    collider(colliders, -hx, hx, RZ0, RZ1, yTop);
  }
  for (const sg of [-1, 1]) {
    const gz0 = sg < 0 ? Z0 : Z1 - GT;
    const gz1 = sg < 0 ? Z0 + GT : Z1;
    collider(colliders, -5.50, 5.50, gz0, gz1, 15.20);
    collider(colliders, -4.00, 4.00, gz0, gz1, 17.60);
    collider(colliders, -2.50, 2.50, gz0, gz1, 19.70);
    collider(colliders, -1.10, 1.10, gz0, gz1, 20.45);
    collider(colliders, -0.45, 0.45, gz0, gz1, 21.10);
    for (const [px, py, ph] of pinnacleSpecs) {
      for (const sx of [-1, 1]) {
        colliders.push({ minX: sx * px - 0.275, maxX: sx * px + 0.275, minZ: gz0, maxZ: gz1, minY: py, maxY: py + ph });
      }
    }
    // Separate thin weathervane finial collider above 21.10 m masonry
    colliders.push({ minX: -0.275, maxX: 0.275, minZ: gz0 + 0.18, maxZ: gz1 - 0.18, minY: 21.10, maxY: PSALTERIA.top });
  }
  collider(colliders, -0.39, 0.59, -6.24, -4.66, PSALTERIA.top);
  collider(colliders, -0.84, 0.14, 6.86, 8.44, 21.20);

  fitToSite([obj], sSite, colliders, c0, { height: PSALTERIA.top });
  group.add(obj);
}

// -------------------------------------------------------------------------------------------------------------------
// Palmiarnia Poznańska (ul. Jana Matejki 18, Park Wilsona, Łazarz; OSM way/35270118, 177.6 × 48.2 m, ang +9.66°).
// Explicit time-slice decision: models the intact pre-construction 1982–1992 exterior (as surveyed in the 2024-09-17
// GUGiK NMPT − NMT LiDAR, sheet N-33-130-D-d-1-1) rather than the temporary construction site of the KPO modernisation
// that began in November 2026 (PIM update 2026-11-19: demolition of entrance/cloakroom/rear cultivation pavilions and
// old boiler chimney while exhibition halls retain their collections). Ten interconnected modular ~22–24° pitched-roof
// glazed pavilions use translucent greenish-clear M.greenhouseGlass (low metalness, moderate roughness, dim cool night
// glow) with slim non-overlapping matte white/concrete framing and low-poly interior botanical planting/palm crowns
// (batched M.hedge, M.wood, M.copper) visible through the panes, plus the buff-brick south entrance vestibule (4.15 m
// parapet, 4.01 m slate deck) and the attached single-storey north cafe ("7 kontynentów", OSM way/505114890, flush to
// Tall 1's north wall).
// -------------------------------------------------------------------------------------------------------------------
const PALMIARNIA_PAVILIONS = [
  // { u0, u1, w0 (north), w1 (south), yN, wR, yR, yS, railS, litShare }
  { u0: -88.78, u1: -66.72, w0: -11.33, w1: 6.70, yN: 4.80, wR: -2.30, yR: 8.90, yS: 4.80, railS: true, litShare: 0.60 },
  { u0: -66.72, u1: -48.10, w0: -21.27, w1: 15.57, yN: 9.60, wR: -9.00, yR: 15.00, yS: 4.80, railS: true, litShare: 0.68 },
  { u0: -48.10, u1: -31.78, w0: -20.08, w1: -2.69, yN: 7.60, wR: -11.40, yR: 11.40, yS: 7.60, railS: true, litShare: 0.62 },
  { u0: -31.78, u1: -9.10, w0: -21.42, w1: 9.19, yN: 14.40, wR: -13.00, yR: 18.70, yS: 9.60, railS: true, litShare: 0.72 },
  { u0: -9.10, u1: 7.80, w0: -20.28, w1: -2.91, yN: 7.60, wR: -11.60, yR: 11.40, yS: 7.60, railS: true, litShare: 0.62 },
  { u0: 7.80, u1: 26.19, w0: -21.62, w1: 15.70, yN: 9.60, wR: -9.00, yR: 15.00, yS: 4.80, railS: true, litShare: 0.68 },
  { u0: 29.70, u1: 59.83, w0: -24.09, w1: -15.05, yN: 4.10, wR: -19.60, yR: 6.15, yS: 4.10, railS: false, litShare: 0.45 },
  { u0: 26.19, u1: 48.66, w0: -11.72, w1: 6.97, yN: 4.60, wR: -2.40, yR: 8.30, yS: 4.60, railS: true, litShare: 0.60 },
  { u0: 48.66, u1: 66.53, w0: -13.11, w1: 24.09, yN: 9.60, wR: -0.50, yR: 14.80, yS: 4.80, railS: true, litShare: 0.68 },
  { u0: 66.53, u1: 88.78, w0: -15.35, w1: 3.26, yN: 4.60, wR: -6.00, yR: 8.40, yS: 4.60, railS: true, litShare: 0.58 }
];

function buildPalmiarnia(group, colliders, M) {
  const sSite = site('Palmiarnia');
  if (!sSite) return;
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const b = parts(0.65);

  const addQuad = (mat, p0, p1, p2, p3, n, uv) => put(b, mat, { poly: [p0, p1, p2, p3], n, uv });
  const addBox = (mat, x0, x1, y0, y1, z0, z1, mask = 63) => {
    if (x1 - x0 <= 1e-4 || y1 - y0 <= 1e-4 || z1 - z0 <= 1e-4) return;
    put(b, mat, [x1 - x0, y1 - y0, z1 - z0, (x0 + x1) * 0.5, y0, (z0 + z1) * 0.5, mask]);
  };

  // Raised structural bar lying parallel to a sloped roof plane (offset outward along the slope normal so it never
  // sits coplanar with the glass).
  const addSlopeBar = (mat, u0, u1, wA, yA, wB, yB, nx, ny, nz, lift = 0.035) => {
    if (u1 - u0 <= 1e-4) return;
    const ox = nx * lift, oy = ny * lift, oz = nz * lift;
    addQuad(mat, [u0 + ox, yA + oy, wA + oz], [u1 + ox, yA + oy, wA + oz], [u1 + ox, yB + oy, wB + oz], [u0 + ox, yB + oy, wB + oz], [nx, ny, nz]);
  };

  const PLINTH_H = 1.25;
  const RIDGE_DROP = 0.12;
  const BAR_HALF = 0.035; // slim 7 cm framing bars so roofs read as airy greenhouse glazing, not PV modules
  const BAR_PROUD = 0.045;
  const gMat = M.greenhouseGlass || M.glassLit;

  const pavYAtW = (pv, w) => {
    const yGR = pv.yR - RIDGE_DROP;
    return w <= pv.wR
      ? pv.yN + (yGR - pv.yN) * ((w - pv.w0) / (pv.wR - pv.w0))
      : pv.yS + (yGR - pv.yS) * ((pv.w1 - w) / (pv.w1 - pv.wR));
  };

  // Find an adjacent pavilion sharing an exact u interface (to omit buried shared wall/plinth faces).
  const findNeighbor = (pv, isEast) => {
    const uEdge = isEast ? pv.u1 : pv.u0;
    return PALMIARNIA_PAVILIONS.find((o) => o !== pv && Math.abs((isEast ? o.u0 : o.u1) - uEdge) < 0.05 && o.w1 > pv.w0 && o.w0 < pv.w1) || null;
  };

  // Emit a low-poly stylised interior palm/tree inside a pavilion (batched M.wood trunk + tiered M.hedge / M.copper
  // foliage crowns) strictly below the sloped roof so interior greenery reads through the translucent glass panes.
  const addInteriorPalm = (u, w, trunkH, crownR, crownH, matCrown = M.hedge) => {
    put(b, M.wood, { ring: [0.22, 0.14, trunkH, 6, u, 0.2, w], cap: false });
    put(b, matCrown, { ring: [crownR, crownR * 0.65, crownH * 0.55, 7, u, trunkH - 0.3, w], cap: true });
    put(b, matCrown, { ring: [crownR * 0.72, 0.0, crownH * 0.60, 7, u, trunkH + crownH * 0.45, w], cap: false });
  };

  for (let pi = 0; pi < PALMIARNIA_PAVILIONS.length; pi++) {
    const pv = PALMIARNIA_PAVILIONS[pi];
    const { u0, u1, w0, w1, yN, wR, yR, yS, railS, litShare } = pv;
    const lenU = u1 - u0;
    const lenW = w1 - w0;
    const nU = Math.max(2, Math.round(lenU / 4.6));
    const du = lenU / nU;
    const yGlassR = yR - RIDGE_DROP;
    const westNb = findNeighbor(pv, false);
    const eastNb = findNeighbor(pv, true);

    // 1. Low plastered concrete plinth + thin brick coping band (omit buried faces where pavilions abut)
    const plinthMask = PZ | NZ | (westNb ? 0 : NX) | (eastNb ? 0 : PX);
    addBox(M.concrete, u0, u1, 0, PLINTH_H - 0.12, w0, w1, plinthMask);
    addBox(M.brick, u0 - (westNb ? 0 : 0.03), u1 + (eastNb ? 0 : 0.03), PLINTH_H - 0.12, PLINTH_H + 0.02, w0 - 0.03, w1 + 0.03, plinthMask);
    // Exposed segments of plinth on partially overlapping east/west ends
    for (const [isEast, nb] of [[false, westNb], [true, eastNb]]) {
      if (!nb) continue;
      const ux0 = isEast ? u1 - 0.15 : u0, ux1 = isEast ? u1 : u0 + 0.15;
      const fm = isEast ? PX : NX;
      if (nb.w0 > w0 + 0.05) {
        addBox(M.concrete, ux0, ux1, 0, PLINTH_H - 0.12, w0, nb.w0, fm);
        addBox(M.brick, ux0, ux1, PLINTH_H - 0.12, PLINTH_H + 0.02, w0 - 0.03, nb.w0, fm);
      }
      if (nb.w1 < w1 - 0.05) {
        addBox(M.concrete, ux0, ux1, 0, PLINTH_H - 0.12, nb.w1, w1, fm);
        addBox(M.brick, ux0, ux1, PLINTH_H - 0.12, PLINTH_H + 0.02, nb.w1, w1 + 0.03, fm);
      }
    }

    // 2. Corner portal columns (matte concrete, ground to eave)
    const cSz = 0.22;
    addBox(M.concrete, u0 - 0.03, u0 + cSz - 0.03, 0, yN, w0 - 0.03, w0 + cSz - 0.03, SIDES);
    addBox(M.concrete, u1 - cSz + 0.03, u1 + 0.03, 0, yN, w0 - 0.03, w0 + cSz - 0.03, SIDES);
    addBox(M.concrete, u0 - 0.03, u0 + cSz - 0.03, 0, yS, w1 - cSz + 0.03, w1 + 0.03, SIDES);
    addBox(M.concrete, u1 - cSz + 0.03, u1 + 0.03, 0, yS, w1 - cSz + 0.03, w1 + 0.03, SIDES);

    // 3. North & South glazed walls (translucent M.greenhouseGlass) + non-overlapping slim white mullions & transoms
    for (let i = 0; i < nU; i++) {
      const xa = u0 + i * du;
      const xb = u0 + (i + 1) * du;
      addQuad(gMat, [xb, PLINTH_H, w0], [xa, PLINTH_H, w0], [xa, yN, w0], [xb, yN, w0], [0, 0, -1], [++_litPaneId, litShare]);
      addQuad(gMat, [xa, PLINTH_H, w1], [xb, PLINTH_H, w1], [xb, yS, w1], [xa, yS, w1], [0, 0, 1], [++_litPaneId, litShare]);
      if (i > 0) {
        addBox(M.plasterWhite, xa - BAR_HALF, xa + BAR_HALF, PLINTH_H, yN, w0 - BAR_PROUD, w0, NZ | PX | NX);
        addBox(M.plasterWhite, xa - BAR_HALF, xa + BAR_HALF, PLINTH_H, yS, w1, w1 + BAR_PROUD, PZ | PX | NX);
      }
      // Trimmed horizontal transoms strictly between adjacent vertical mullions / corner posts (zero crossing overlap!)
      const tx0 = i === 0 ? u0 + cSz - 0.03 : xa + BAR_HALF;
      const tx1 = i === nU - 1 ? u1 - cSz + 0.03 : xb - BAR_HALF;
      for (const ty of [3.2, 6.2, 9.2, 12.2]) {
        if (ty < yN - 0.7) addBox(M.plasterWhite, tx0, tx1, ty - BAR_HALF, ty + BAR_HALF, w0 - BAR_PROUD, w0, NZ | PY | NY);
        if (ty < yS - 0.7) addBox(M.plasterWhite, tx0, tx1, ty - BAR_HALF, ty + BAR_HALF, w1, w1 + BAR_PROUD, PZ | PY | NY);
      }
    }

    // 4. East & West glazed gable walls (clipped against abutting neighbour so zero buried shared faces are emitted)
    const nW = Math.max(3, Math.round(lenW / 4.4));
    const dw = lenW / nW;
    const rawBreaks = [w0, wR, w1];
    for (let j = 1; j < nW; j++) {
      const wj = w0 + j * dw;
      if (Math.abs(wj - wR) > 0.7) rawBreaks.push(wj);
    }
    for (const nb of [westNb, eastNb]) {
      if (!nb) continue;
      if (nb.w0 > w0 + 0.25 && nb.w0 < w1 - 0.25) rawBreaks.push(nb.w0);
      if (nb.w1 > w0 + 0.25 && nb.w1 < w1 - 0.25) rawBreaks.push(nb.w1);
    }
    rawBreaks.sort((a, b2) => a - b2);
    const wBreaks = [rawBreaks[0]];
    for (let j = 1; j < rawBreaks.length; j++) {
      if (rawBreaks[j] - wBreaks[wBreaks.length - 1] > 0.2) wBreaks.push(rawBreaks[j]);
    }

    for (const [isEast, nb] of [[false, westNb], [true, eastNb]]) {
      const uFace = isEast ? u1 : u0;
      const nx = isEast ? 1 : -1;
      const fMask = isEast ? PX : NX;
      const bx0 = isEast ? uFace : uFace - BAR_PROUD;
      const bx1 = isEast ? uFace + BAR_PROUD : uFace;
      for (let j = 0; j < wBreaks.length - 1; j++) {
        const wa = wBreaks[j], wb = wBreaks[j + 1];
        const wm = (wa + wb) * 0.5;
        const ya = pavYAtW(pv, wa), yb = pavYAtW(pv, wb);
        let yBotA = PLINTH_H, yBotB = PLINTH_H;
        if (nb && wm > nb.w0 && wm < nb.w1) {
          yBotA = Math.max(PLINTH_H, pavYAtW(nb, Math.max(nb.w0, Math.min(nb.w1, wa))));
          yBotB = Math.max(PLINTH_H, pavYAtW(nb, Math.max(nb.w0, Math.min(nb.w1, wb))));
        }
        if (ya <= yBotA + 0.08 && yb <= yBotB + 0.08) continue;
        const loA = Math.min(ya, yBotA), loB = Math.min(yb, yBotB);
        if (isEast) {
          addQuad(gMat, [uFace, loB, wb], [uFace, loA, wa], [uFace, ya, wa], [uFace, yb, wb], [nx, 0, 0], [++_litPaneId, litShare]);
        } else {
          addQuad(gMat, [uFace, loA, wa], [uFace, loB, wb], [uFace, yb, wb], [uFace, ya, wa], [nx, 0, 0], [++_litPaneId, litShare]);
        }
        // Vertical gable mullion on exposed upper portion
        if (j > 0 && ya > loA + 0.25) {
          addBox(M.plasterWhite, bx0, bx1, loA, ya, wa - BAR_HALF, wa + BAR_HALF, fMask | PZ | NZ);
        }
        // Trimmed horizontal transoms strictly between gable mullions (zero crossing overlap!)
        const tz0 = j === 0 ? w0 + cSz - 0.03 : wa + BAR_HALF;
        const tz1 = j === wBreaks.length - 2 ? w1 - cSz + 0.03 : wb - BAR_HALF;
        for (const ty of [3.2, 6.2, 9.2, 12.2, 15.2]) {
          if (ty > Math.max(loA, loB) + 0.25 && ty < Math.min(ya, yb) - 0.4) {
            addBox(M.plasterWhite, bx0, bx1, ty - BAR_HALF, ty + BAR_HALF, tz0, tz1, fMask | PY | NY);
          }
        }
      }
    }

    // 5. Pitched glazed roof slopes (M.greenhouseGlass) + slim non-overlapping rafters & sparse purlins
    const dyN = yGlassR - yN, dzN = wR - w0, lN = Math.hypot(dyN, dzN);
    const nNorth = [0, dzN / lN, -dyN / lN];
    const dyS = yGlassR - yS, dzS = w1 - wR, lS = Math.hypot(dyS, dzS);
    const nSouth = [0, dzS / lS, dyS / lS];

    const nPurlinN = Math.max(1, Math.round(lN / 5.2));
    const nPurlinS = Math.max(1, Math.round(lS / 5.2));

    for (let i = 0; i < nU; i++) {
      const xa = u0 + i * du;
      const xb = u0 + (i + 1) * du;
      addQuad(gMat, [xb, yN, w0], [xa, yN, w0], [xa, yGlassR, wR], [xb, yGlassR, wR], nNorth, [++_litPaneId, litShare * 0.85]);
      addQuad(gMat, [xa, yS, w1], [xb, yS, w1], [xb, yGlassR, wR], [xa, yGlassR, wR], nSouth, [++_litPaneId, litShare * 0.85]);
      if (i > 0) {
        addSlopeBar(M.plasterWhite, xa - BAR_HALF, xa + BAR_HALF, w0, yN, wR, yGlassR, nNorth[0], nNorth[1], nNorth[2], 0.035);
        addSlopeBar(M.plasterWhite, xa - BAR_HALF, xa + BAR_HALF, wR, yGlassR, w1, yS, nSouth[0], nSouth[1], nSouth[2], 0.035);
      }
      // Trimmed horizontal purlins strictly between adjacent rafters/bargeboards (zero crossing overlap!)
      const pu0 = i === 0 ? u0 + 0.12 : xa + BAR_HALF;
      const pu1 = i === nU - 1 ? u1 - 0.12 : xb - BAR_HALF;
      for (let k = 1; k < nPurlinN; k++) {
        const dt = 0.035 / lN;
        const t = k / nPurlinN;
        addSlopeBar(M.plasterWhite, pu0, pu1, w0 + dzN * (t - dt), yN + dyN * (t - dt), w0 + dzN * (t + dt), yN + dyN * (t + dt), nNorth[0], nNorth[1], nNorth[2], 0.035);
      }
      for (let k = 1; k < nPurlinS; k++) {
        const dt = 0.035 / lS;
        const t = k / nPurlinS;
        addSlopeBar(M.plasterWhite, pu0, pu1, wR + dzS * (t - dt), yGlassR - dyS * (t - dt), wR + dzS * (t + dt), yGlassR - dyS * (t + dt), nSouth[0], nSouth[1], nSouth[2], 0.035);
      }
    }
    // End bargeboard rafters at u0 and u1
    addSlopeBar(M.plasterWhite, u0, u0 + 0.11, w0, yN, wR, yGlassR, nNorth[0], nNorth[1], nNorth[2], 0.04);
    addSlopeBar(M.plasterWhite, u1 - 0.11, u1, w0, yN, wR, yGlassR, nNorth[0], nNorth[1], nNorth[2], 0.04);
    addSlopeBar(M.plasterWhite, u0, u0 + 0.11, wR, yGlassR, w1, yS, nSouth[0], nSouth[1], nSouth[2], 0.04);
    addSlopeBar(M.plasterWhite, u1 - 0.11, u1, wR, yGlassR, w1, yS, nSouth[0], nSouth[1], nSouth[2], 0.04);

    // 6. Ridge cap beam (seals north/south roof apex cleanly; top reaches exact yR)
    addBox(M.plasterWhite, u0 - 0.03, u1 + 0.03, yGlassR - 0.04, yR, wR - 0.11, wR + 0.11, SIDES | PY);

    // 7. Eave gutter beams & south maintenance catwalk rail
    addBox(M.plasterWhite, u0 - 0.04, u1 + 0.04, yN - 0.14, yN + 0.06, w0 - 0.12, w0 + 0.06, SIDES | PY);
    addBox(M.plasterWhite, u0 - 0.04, u1 + 0.04, yS - 0.14, yS + 0.06, w1 - 0.06, w1 + 0.12, SIDES | PY);
    if (railS) {
      addBox(M.plasterWhite, u0, u1, yS + 0.82, yS + 0.89, w1 + 0.05, w1 + 0.11, SIDES | PY);
      for (let i = 0; i <= nU; i++) {
        const px = u0 + i * du;
        addBox(M.plasterWhite, px - 0.025, px + 0.025, yS + 0.06, yS + 0.82, w1 + 0.055, w1 + 0.105, SIDES);
      }
    }

    // 8. Interior botanical planting beds & palm crowns (batched M.hedge, M.wood, M.copper) visible through the glass
    const padU = 1.4, padW = 1.4;
    const iu0 = u0 + padU, iu1 = u1 - padU, iw0 = w0 + padW, iw1 = w1 - padW;
    if (iu1 - iu0 > 2 && iw1 - iw0 > 2) {
      // Lush perimeter foliage mounds inside the glazed walls
      const bedH = Math.min(2.6, Math.min(yN, yS) - 1.3);
      addBox(M.hedge, iu0, iu1, 0.2, bedH, iw0, iw1, SIDES | PY);
      // Secondary stepped foliage canopy mound near the ridge
      const midW0 = Math.max(iw0 + 1.2, wR - lenW * 0.26);
      const midW1 = Math.min(iw1 - 1.2, wR + lenW * 0.26);
      const midH = Math.min(yGlassR - 2.6, Math.max(bedH + 0.8, yGlassR * 0.42));
      if (midW1 - midW0 > 1.5 && midH > bedH + 0.3) {
        addBox(M.hedge, iu0 + 1.0, iu1 - 1.0, bedH, midH, midW0, midW1, SIDES | PY);
      }
      // Tall palm crowns inside the main halls (strictly below the sloped glass roof)
      if (yR >= 14.0) {
        const nPalms = yR >= 18.0 ? 5 : 4;
        for (let k = 0; k < nPalms; k++) {
          const pu = iu0 + 2.2 + ((iu1 - iu0 - 4.4) * (k + 0.5)) / nPalms;
          const pw = wR + ((k % 2 === 0 ? 1 : -1) * Math.min(3.5, lenW * 0.12));
          const roofClamped = pavYAtW(pv, pw) - 1.6;
          const totalH = Math.min(roofClamped, yR >= 18.0 ? (k === 2 ? 14.5 : 12.2) : (9.5 + (k % 2) * 1.4));
          const crownH = 3.2;
          const trunkH = Math.max(3.5, totalH - crownH);
          addInteriorPalm(pu, pw, trunkH, 2.3 + (k % 2) * 0.4, crownH, k % 2 === 0 ? M.hedge : M.copper);
        }
      } else if (yR >= 8.0) {
        const nClumps = 3;
        for (let k = 0; k < nClumps; k++) {
          const pu = iu0 + 2.0 + ((iu1 - iu0 - 4.0) * (k + 0.5)) / nClumps;
          const pw = wR + ((k % 2 === 0 ? 0.9 : -0.9));
          const totalH = Math.min(pavYAtW(pv, pw) - 1.4, yR * 0.68);
          if (totalH > 3.8) addInteriorPalm(pu, pw, totalH - 2.2, 1.8, 2.2, k === 1 ? M.copper : M.hedge);
        }
      }
    }

    // 9. Colliders: wall volume to lower eave + tightly fitted stepped roof bands (~0.45 m vertical steps, sampled at
    // 70% up each step so colliders never protrude into open air above the sloped glass roofs)
    const yMinEave = Math.min(yN, yS);
    collider(colliders, u0, u1, w0, w1, yMinEave);
    const roofSpan = yR - yMinEave;
    const steps = Math.max(4, Math.ceil(roofSpan / 0.45));
    const stepH = roofSpan / steps;
    for (let s = 0; s < steps; s++) {
      const yLo = yMinEave + s * stepH;
      const yHi = s === steps - 1 ? yR : yMinEave + (s + 1) * stepH;
      const ySample = yLo + 0.7 * (yHi - yLo);
      const wLoN = ySample <= yN ? w0 : w0 + (wR - w0) * ((ySample - yN) / (yR - yN));
      const wLoS = ySample <= yS ? w1 : w1 - (w1 - wR) * ((ySample - yS) / (yR - yS));
      if (wLoS - wLoN > 0.20) {
        colliders.push({ minX: u0, maxX: u1, minZ: wLoN, maxZ: wLoS, minY: yLo, maxY: yHi });
      }
    }
  }

  // -----------------------------------------------------------------------------------------------------------------
  // North Wing glazed link neck (connects Tall 3 east wall at u = 26.19 to North Wing west wall at u = 29.70)
  // -----------------------------------------------------------------------------------------------------------------
  {
    const u0 = 26.19, u1 = 29.70, w0 = -20.94, w1 = -16.76, h = 4.10;
    addBox(M.concrete, u0, u1, 0, PLINTH_H, w0, w1, PZ | NZ);
    addQuad(gMat, [u1, PLINTH_H, w0], [u0, PLINTH_H, w0], [u0, h - 0.15, w0], [u1, h - 0.15, w0], [0, 0, -1], [++_litPaneId, 0.45]);
    addQuad(gMat, [u0, PLINTH_H, w1], [u1, PLINTH_H, w1], [u1, h - 0.15, w1], [u0, h - 0.15, w1], [0, 0, 1], [++_litPaneId, 0.45]);
    addBox(M.stoneGrey, u0, u1, h - 0.15, h, w0, w1, PZ | NZ | PY);
    collider(colliders, u0, u1, w0, w1, h);
  }

  // -----------------------------------------------------------------------------------------------------------------
  // Main Entrance Vestibule (south of Tall 2 Central Palm Hall, flush at w = 9.19, projecting to w = 19.20, h = 4.15 m)
  // Warm buff/ochre brick facade with recessed central 4-leaf glazed double entrance doors and flanking vertical windows.
  // -----------------------------------------------------------------------------------------------------------------
  {
    const u0 = -26.80, u1 = -12.40, w0 = 9.19, w1 = 19.20, h = 4.15, yDeck = h - 0.14;
    const d0 = -22.20, d1 = -17.00, wRec = 18.00, hDoor = 3.00;
    // West & east flanking brick wings (omit buried NZ face abutting Tall 2)
    addBox(M.plasterOchre, u0, d0, 0, 3.25, w0, w1, PX | NX | PZ);
    addBox(M.plasterOchre, d1, u1, 0, 3.25, w0, w1, PX | NX | PZ);
    // Recessed central core behind doorway
    addBox(M.plasterOchre, d0, d1, 0, 3.25, w0, wRec, PZ);
    // Upper brick frieze & narrow perimeter parapet coping rim (leaves single M.slate flat roof unobstructed)
    addBox(M.brick, u0, u1, 3.25, h - 0.12, w0, w1, PX | NX | PZ);
    addBox(M.plasterCream, u0 - 0.05, u1 + 0.05, h - 0.12, h, w0, w1 + 0.05, PX | NX | PZ);
    addBox(M.plasterCream, u0 - 0.05, u0 + 0.25, h - 0.12, h, w0, w1 + 0.05, PY);
    addBox(M.plasterCream, u1 - 0.25, u1 + 0.05, h - 0.12, h, w0, w1 + 0.05, PY);
    addBox(M.plasterCream, u0 + 0.25, u1 - 0.25, h - 0.12, h, w1 - 0.25, w1 + 0.05, PY);
    // Canopy soffit above recessed doorway
    addQuad(M.plasterCream, [d0, hDoor, w1], [d1, hDoor, w1], [d1, hDoor, wRec], [d0, hDoor, wRec], [0, -1, 0]);
    // Recessed doorway front fascia above door
    addBox(M.plasterCream, d0, d1, hDoor, 3.25, wRec, w1, PZ);
    // Unique matte dark flat roof surface recessed inside parapet (y = 4.01 m)
    addQuad(M.slate, [u0 + 0.25, yDeck, w1 - 0.25], [u1 - 0.25, yDeck, w1 - 0.25], [u1 - 0.25, yDeck, w0], [u0 + 0.25, yDeck, w0], [0, 1, 0]);
    // 4-leaf white-framed glazed entrance doors at w = wRec
    const nLeaf = 4;
    const lw = (d1 - d0) / nLeaf;
    for (let i = 0; i < nLeaf; i++) {
      const xa = d0 + i * lw + 0.07;
      const xb = d0 + (i + 1) * lw - 0.07;
      addQuad(M.glassLit, [xa, 0.18, wRec + 0.03], [xb, 0.18, wRec + 0.03], [xb, hDoor - 0.14, wRec + 0.03], [xa, hDoor - 0.14, wRec + 0.03], [0, 0, 1], [++_litPaneId, 0.85]);
      addBox(M.plasterWhite, xa - 0.07, xa, 0.12, hDoor - 0.14, wRec, wRec + 0.08, PZ | PX | NX);
    }
    addBox(M.plasterWhite, d1 - 0.07, d1, 0.12, hDoor - 0.14, wRec, wRec + 0.08, PZ | PX | NX);
    addBox(M.plasterWhite, d0, d1, hDoor - 0.14, hDoor, wRec, wRec + 0.08, PZ | PY | NY);
    addBox(M.concrete, d0 - 0.3, d1 + 0.3, 0, 0.14, wRec, w1 + 0.35, SIDES | PY);
    // Flanking narrow vertical recessed windows (4 on west wing, 4 on east wing)
    for (const [wx0, wx1] of [[u0 + 0.45, d0 - 0.45], [d1 + 0.45, u1 - 0.45]]) {
      const span = wx1 - wx0;
      for (let i = 0; i < 4; i++) {
        const cx = wx0 + ((i + 0.5) * span) / 4;
        addQuad(M.glassLit, [cx - 0.28, 0.85, w1 + 0.03], [cx + 0.28, 0.85, w1 + 0.03], [cx + 0.28, 2.75, w1 + 0.03], [cx - 0.28, 2.75, w1 + 0.03], [0, 0, 1], [++_litPaneId, 0.70]);
        addBox(M.darkMetal, cx - 0.32, cx + 0.32, 0.78, 0.85, w1, w1 + 0.05, PZ | PX | NX | PY);
        addBox(M.darkMetal, cx - 0.32, cx + 0.32, 2.75, 2.82, w1, w1 + 0.05, PZ | PX | NX | NY);
      }
    }
    // Side windows on east & west vestibule walls
    for (let i = 0; i < 3; i++) {
      const wz = w0 + 1.8 + i * 2.8;
      addQuad(M.glassLit, [u0 - 0.03, 1.0, wz - 0.55], [u0 - 0.03, 1.0, wz + 0.55], [u0 - 0.03, 2.65, wz + 0.55], [u0 - 0.03, 2.65, wz - 0.55], [-1, 0, 0], [++_litPaneId, 0.65]);
      addQuad(M.glassLit, [u1 + 0.03, 1.0, wz + 0.55], [u1 + 0.03, 1.0, wz - 0.55], [u1 + 0.03, 2.65, wz - 0.55], [u1 + 0.03, 2.65, wz + 0.55], [1, 0, 0], [++_litPaneId, 0.65]);
    }
    // Entrance colliders: main deck volumes stop at exact slate deck height (4.01 m) so air above the deck is FREE,
    // while the narrow perimeter parapet rim occupies [4.01, 4.15]; recessed doorway [18.00..19.20, y<3.00] stays FREE.
    collider(colliders, u0, d0, w0, w1, yDeck);
    collider(colliders, d1, u1, w0, w1, yDeck);
    collider(colliders, d0, d1, w0, wRec, yDeck);
    colliders.push({ minX: d0, maxX: d1, minZ: wRec, maxZ: w1, minY: hDoor, maxY: yDeck });
    colliders.push({ minX: u0, maxX: u0 + 0.30, minZ: w0, maxZ: w1, minY: yDeck, maxY: h });
    colliders.push({ minX: u1 - 0.30, maxX: u1, minZ: w0, maxZ: w1, minY: yDeck, maxY: h });
    colliders.push({ minX: u0 + 0.30, maxX: u1 - 0.30, minZ: w1 - 0.30, maxZ: w1, minY: yDeck, maxY: h });
  }

  // -----------------------------------------------------------------------------------------------------------------
  // Shared-wall OSM neighbour: "7 kontynentów" cafe (OSM way/505114890), connected flush to Tall 1's north wall
  // (w = -21.27) via its 3.9 × 4.0 m neck. Simple stylised 1-storey mass (h = 4.80 m from 2024 GUGiK LiDAR).
  // -----------------------------------------------------------------------------------------------------------------
  {
    const nu0 = -59.21, nu1 = -55.31, nw0 = -25.28, nw1 = -21.27, nh = 4.20;
    addBox(M.plasterCream, nu0, nu1, 0, nh - 0.12, nw0, nw1, PX | NX);
    addBox(M.stoneGrey, nu0, nu1, nh - 0.12, nh, nw0, nw1, PX | NX | PY);
    collider(colliders, nu0, nu1, nw0, nw1, nh);
    const cu0 = -66.12, cu1 = -45.71, cw0 = -35.45, cw1 = -25.28, ch = 4.80;
    addBox(M.concrete, cu0, cu1, 0, 0.85, cw0, cw1, SIDES);
    addBox(M.plasterCream, cu0, cu1, 0.85, ch - 0.14, cw0, cw1, SIDES);
    addBox(M.stoneGrey, cu0, cu1, ch - 0.14, ch, cw0, cw1, SIDES | PY);
    for (let i = 0; i < 5; i++) {
      const cx = cu0 + 2.0 + i * 4.1;
      addQuad(M.glassLit, [cx + 0.9, 1.15, cw0 - 0.03], [cx - 0.9, 1.15, cw0 - 0.03], [cx - 0.9, 3.25, cw0 - 0.03], [cx + 0.9, 3.25, cw0 - 0.03], [0, 0, -1], [++_litPaneId, 0.55]);
    }
    collider(colliders, cu0, cu1, cw0, cw1, ch);
  }

  emit(obj, b);
  // Let sunlight pass through the translucent greenhouse glazing onto the interior palms and foliage
  for (const ch of obj.children) {
    if (ch.isMesh && ch.material === gMat) ch.castShadow = false;
  }

  // Compensate for the north cafe's asymmetric z-extent so local (0, 0) lands on the exact OSM site centre (sSite.x, sSite.z)
  const bb = new THREE.Box3().setFromObject(obj);
  const bc = bb.getCenter(new THREE.Vector3());
  fitToSite([obj], sSite, colliders, c0, { height: PALMIARNIA.top, horizontal: 1, offset: [bc.x, bc.z] });
  group.add(obj);
}

// Push a site-local oriented box collider directly in world space after fitToSite (for angled apse walls and diagonal
// buttresses whose local yaw differs from site.ang; uses the same (u, w) -> world convention as fitTurned & gface).
function pushLocalObb(colliders, sSite, cu, cw, hx, hz, aLocal, minY, maxY) {
  const sCs = Math.cos(sSite.ang || 0), sSn = Math.sin(sSite.ang || 0);
  const cx = sSite.x + cu * sCs + cw * sSn;
  const cz = sSite.z - cu * sSn + cw * sCs;
  const ang = (sSite.ang || 0) + aLocal;
  const cs = Math.cos(ang), sn = Math.sin(ang);
  const ex = Math.abs(cs) * hx + Math.abs(sn) * hz;
  const ez = Math.abs(sn) * hx + Math.abs(cs) * hz;
  colliders.push({ minX: cx - ex, maxX: cx + ex, minZ: cz - ez, maxZ: cz + ez, minY, maxY, obb: { cx, cz, hx, hz, cs, sn } });
}

// -------------------------------------------------------------------------------------------------------------------
// Kościół pw. św. Małgorzaty Panny Męczennicy (Rynek Śródecki 5, Śródka; OSM way/129450547, 34.39 × 24.95 m,
// ang -8.36°). Late-Gothic 14th/15th-century single-nave red-brick church with 3-sided polygonal east apse, white
// plastered eaves frieze, steep red clay-tile roof (eaves 11.2 m, ridge 19.8 m, no ridge turret), dramatic 7-tier
// stepped Gothic brick west gable with white plastered blendes (21.0 m masonry + iron cross to 21.6 m), squat
// early-16th-century west brick belfry tower (11.6 m eaves, 12.8 m hipped cap) with heavy stepped corner buttresses
// and low cream-plaster side lean-to porches, south Kaplica św. Filipa Nereusza (7.5 m eaves, Baroque scrolled south
// gable 12.2 m), north Kaplica św. Barbary (7.5 m eaves, 12.2 m gable) and north sacristy with broken roof (5.4/11.8 m).
// -------------------------------------------------------------------------------------------------------------------
function buildKosciolSwMalgorzaty(group, colliders, M) {
  const sSite = site('Kościół św. Małgorzaty');
  if (!sSite) return;
  const obj = new THREE.Group();
  const c0 = colliders.length;
  const b = parts(0.20);

  const brick = M.brick;
  const clinker = M.clinker;
  const tile = M.tileRed;
  const plaster = M.plasterCream;
  const white = M.plasterWhite;
  const stone = M.stoneGrey;
  const metal = M.darkMetal;
  const wood = M.wood;

  // Main nave: u in [-10.00, 12.60], w in [-4.50, 7.50], centre w = 1.50, eaves 11.20 m, ridge 19.80 m
  const NU0 = -10.00, NU1 = 12.60, NW0 = -4.50, NW1 = 7.50, NWC = 1.50;
  const NEAVE = 11.20, NRIDGE = 19.80;
  // Nave walls: south & north flanks; west end closed by stepped gable wall (u = -10.65..-10.00); east joins apse
  put(b, brick, [NU1 - NU0, NEAVE, NW1 - NW0, (NU0 + NU1) / 2, 0, NWC, PZ | NZ]);
  // Clinker plinth & white eaves frieze along exposed south & north nave flanks
  const fNaveS = face('z', NW1, 1);
  const fNaveN = face('z', NW0, -1);
  band(b, clinker, fNaveS, NU0, NU1, 0, 0.95, 0.08, SIDES | PY);
  band(b, white, fNaveS, NU0, NU1, 10.35, 0.85, 0.05, SIDES | NY);
  band(b, clinker, fNaveN, NU0, -4.30, 0, 0.95, 0.08, SIDES | PY);
  band(b, white, fNaveN, NU0, NU1, 10.35, 0.85, 0.05, SIDES | NY);

  // Steep red clay-tile nave roof sharing exact eave vertices at y = NEAVE (slight 0.12 m eave overhang)
  const roofSlope = (p0, p1, p2, p3, ny = 0.6) => {
    const n = newell([p0, p1, p2, p3]);
    put(b, tile, { poly: [p0, p1, p2, p3], n: n[1] < 0 ? [-n[0], -n[1], -n[2]] : [n[0], Math.max(ny, n[1]), n[2]] });
  };
  const roofTri = (p0, p1, p2) => {
    const n = newell([p0, p1, p2]);
    put(b, tile, { poly: [p0, p1, p2], n: n[1] < 0 ? [-n[0], -n[1], -n[2]] : n });
  };
  roofSlope([NU0, NEAVE, NW1 + 0.12], [NU1, NEAVE, NW1 + 0.12], [NU1, NRIDGE, NWC], [NU0, NRIDGE, NWC]);
  roofSlope([NU1, NEAVE, NW0 - 0.12], [NU0, NEAVE, NW0 - 0.12], [NU0, NRIDGE, NWC], [NU1, NRIDGE, NWC]);
  // Closed underside eave soffits (no sky slivers from street level)
  put(b, tile, { poly: [[NU0, NEAVE, NW1], [NU1, NEAVE, NW1], [NU1, NEAVE, NW1 + 0.12], [NU0, NEAVE, NW1 + 0.12]], n: [0, -1, 0] });
  put(b, tile, { poly: [[NU1, NEAVE, NW0], [NU0, NEAVE, NW0], [NU0, NEAVE, NW0 - 0.12], [NU1, NEAVE, NW0 - 0.12]], n: [0, -1, 0] });

  // Tall Gothic pointed windows with white plaster pointed surrounds on south nave wall & exposed west-north flank
  const churchWin = (f, u, v, w = 1.65, h = 4.90) => {
    panel(b, white, f, pointOutline(w + 0.42, h + 0.35), u, v - 0.10, 0.02);
    panel(b, M.glassLit, f, pointOutline(w, h), u, v, 0.045, 0.20);
  };
  for (const u of [-7.10, 6.60, 10.30]) churchWin(fNaveS, u, 3.60, 1.65, 4.90);
  churchWin(fNaveN, -7.10, 3.60, 1.55, 4.60);

  // Stepped brick buttresses with red-tile weatherings; `embed` seats diagonal corner buttresses solidly into the wall corner
  const diagObbs = [];
  const addButtress = (f, u, w = 0.85, dnLo = 1.15, dnHi = 0.72, hLo = 4.6, hHi = 9.4, embed = 0) => {
    put(b, brick, fbox(f, u, w, 0, hLo, (dnLo - embed) / 2, dnLo + embed, SIDES));
    put(b, brick, fbox(f, u, w, hLo, hHi - hLo, (dnHi - embed) / 2, dnHi + embed, SIDES));
    const p = (du, dv, off) => facePt(f, u + du, dv, off);
    const n = faceN(f);
    put(b, tile, { poly: [p(-w / 2, hLo, dnLo), p(w / 2, hLo, dnLo), p(w / 2, hLo + 0.45, dnHi), p(-w / 2, hLo + 0.45, dnHi)], n: [n[0], 0.6, n[2]] });
    put(b, tile, { poly: [p(-w / 2, hHi, dnHi), p(w / 2, hHi, dnHi), p(w / 2, hHi + 0.55, -embed), p(-w / 2, hHi + 0.55, -embed)], n: [n[0], 0.6, n[2]] });
    if (f.axis === 'g') {
      const [cLoX, , cLoZ] = facePt(f, u, 0, (dnLo - embed) / 2);
      const [cHiX, , cHiZ] = facePt(f, u, 0, (dnHi - embed) / 2);
      diagObbs.push([cLoX, cLoZ, w / 2, (dnLo + embed) / 2, f.a, 0, hLo + 0.25]);
      diagObbs.push([cHiX, cHiZ, w / 2, (dnHi + embed) / 2, f.a, hLo + 0.25, hHi]);
    }
  };
  for (const u of [-9.50, -3.95, 4.65, 8.45, 12.35]) addButtress(fNaveS, u, 0.85, 1.10, 0.70, 4.4, 9.2);

  // 3-sided polygonal east apse: matches OSM vertices (12.60, 7.50) -> (15.70, 3.65) -> (16.23, -1.37) -> (12.60, -4.50)
  // Compute one mitered eave point per corner so adjoining hip faces share exact vertices (zero open hip seams)
  const apsePts = [[12.60, 7.50], [15.70, 3.65], [16.23, -1.37], [12.60, -4.50]];
  const ridgeEast = [NU1, NRIDGE, NWC];
  const apseNorms = [];
  for (let i = 0; i < 3; i++) {
    const [x0, z0] = apsePts[i], [x1, z1] = apsePts[i + 1];
    const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz);
    let nx = -dz / len, nz = dx / len;
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    if (nx * (mx - 12.0) + nz * (mz - NWC) < 0) { nx = -nx; nz = -nz; }
    apseNorms.push([nx, nz]);
  }
  const miterCorner = (p, na, nb, oh) => {
    const mx = na[0] + nb[0], mz = na[1] + nb[1];
    const s = oh / (na[0] * mx + na[1] * mz);
    return [p[0] + s * mx, p[1] + s * mz];
  };
  const apseEaves = [
    [12.60, 7.50 + 0.12],
    miterCorner(apsePts[1], apseNorms[0], apseNorms[1], 0.12),
    miterCorner(apsePts[2], apseNorms[1], apseNorms[2], 0.12),
    [12.60, -4.50 - 0.12]
  ];
  for (let i = 0; i < 3; i++) {
    const [x0, z0] = apsePts[i], [x1, z1] = apsePts[i + 1];
    const [ex0, ez0] = apseEaves[i], [ex1, ez1] = apseEaves[i + 1];
    const [nx, nz] = apseNorms[i];
    const len = Math.hypot(x1 - x0, z1 - z0);
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    // Apse wall face
    put(b, brick, { poly: [[x0, 0, z0], [x1, 0, z1], [x1, NEAVE, z1], [x0, NEAVE, z0]], n: [nx, 0, nz] });
    // White eaves frieze & clinker plinth on each apse facet
    const ang = Math.atan2(nx, nz);
    const fApse = gface(mx, mz, ang);
    band(b, clinker, fApse, -len / 2, len / 2, 0, 0.95, 0.08, SIDES | PY);
    band(b, white, fApse, -len / 2, len / 2, 10.35, 0.85, 0.05, SIDES | NY);
    // Pointed window on SE and E facets; plastered blende on NE facet (matches photos)
    if (i < 2) churchWin(fApse, 0, 3.55, 1.55, 4.75);
    else panel(b, white, fApse, pointOutline(1.55, 4.50), 0, 3.55, 0.02);
    // Polygonal hip roof triangle sharing exact mitered eave corners & meeting nave ridge at (12.60, 19.80, 1.50)
    roofTri([ex0, NEAVE, ez0], [ex1, NEAVE, ez1], ridgeEast);
    put(b, tile, { poly: [[x0, NEAVE, z0], [x1, NEAVE, z1], [ex1, NEAVE, ez1], [ex0, NEAVE, ez0]], n: [0, -1, 0] });
    // Oriented wall collider flush to this angled apse facet (0.55 m thick inward)
    diagObbs.push([mx - nx * 0.275, mz - nz * 0.275, len / 2, 0.275, ang, 0, NEAVE]);
  }
  // Two east polygonal corner buttresses at B (15.70, 3.65) and C (16.23, -1.37), seated into the apse corners
  addButtress(gface(15.70, 3.65, Math.atan2(0.92, 0.39)), 0, 0.85, 1.15, 0.72, 4.4, 9.2, 0.45);
  addButtress(gface(16.23, -1.37, Math.atan2(0.93, -0.37)), 0, 0.85, 1.15, 0.72, 4.4, 9.2, 0.45);

  // Stepped Gothic brick west gable (u = -10.65..-10.00, w centred at NWC = 1.50, rising from 0..21.00 m + cross 21.60 m)
  const GW0 = -10.65, GW1 = -10.00, GWT = GW1 - GW0, GWC = (GW0 + GW1) / 2;
  // Base west wall below eaves (0..NEAVE)
  put(b, brick, [GWT, NEAVE, NW1 - NW0, GWC, 0, NWC, SIDES]);
  const gableTiers = [
    [12.10, 11.20, 12.80],
    [10.10, 12.80, 14.40],
    [8.10, 14.40, 16.00],
    [6.30, 16.00, 17.50],
    [4.60, 17.50, 18.90],
    [3.00, 18.90, 20.10],
    [1.50, 20.10, 21.00]
  ];
  for (const [tw, y0, y1] of gableTiers) {
    put(b, brick, [GWT, y1 - y0, tw, GWC, y0, NWC, SIDES | PY]);
  }
  // Five tall white plastered Gothic blendes on west gable face (u = GW0)
  const fGableW = face('x', GW0, -1);
  panel(b, white, fGableW, pointOutline(1.25, 5.80), NWC, 13.60, 0.03);
  for (const dw of [-1.85, 1.85]) panel(b, white, fGableW, pointOutline(1.15, 4.40), NWC + dw, 12.90, 0.03);
  for (const dw of [-3.55, 3.55]) panel(b, white, fGableW, pointOutline(1.05, 3.10), NWC + dw, 11.90, 0.03);
  // Wrought-iron cross atop stepped west gable (y = 21.00..21.60 m = MALGORZATA.top)
  put(b, metal, [0.06, 0.60, 0.06, GWC, 21.00, NWC, SIDES | PY]);
  put(b, metal, [0.05, 0.06, 0.42, GWC, 21.38, NWC, SIDES | PY | NY]);

  // Squat early-16th-century west brick belfry tower (u in [-15.20, -10.65], w in [-1.50, 4.50])
  const TU0 = -15.20, TU1 = GW0, TW0 = -1.50, TW1 = 4.50, TUC = (TU0 + TU1) / 2, TWC = 1.50;
  const TEAVE = 11.60, TTOP = 12.80;
  put(b, brick, [TU1 - TU0, TEAVE, TW1 - TW0, TUC, 0, TWC, NX | PZ | NZ]);
  const fTowW = face('x', TU0, -1);
  const fTowS = face('z', TW1, 1);
  const fTowN = face('z', TW0, -1);
  band(b, clinker, fTowW, TW0, TW1, 0, 0.95, 0.08, SIDES | PY);
  // Low hipped red clay-tile cap on west tower (11.60..12.80 m)
  const tu0 = TU0 - 0.10, tu1 = TU1, tw0 = TW0 - 0.10, tw1 = TW1 + 0.10;
  const tPeakW = [TUC, TTOP, TWC], tPeakE = [TU1, TTOP, TWC];
  roofTri([tu0, TEAVE, tw1], [tu0, TEAVE, tw0], tPeakW);
  roofSlope([tu0, TEAVE, tw1], [tu1, TEAVE, tw1], tPeakE, tPeakW);
  roofSlope([tu1, TEAVE, tw0], [tu0, TEAVE, tw0], tPeakW, tPeakE);
  // Pointed-arch west entrance portal & arched belfry sound openings
  panel(b, clinker, fTowW, pointOutline(2.50, 3.65), TWC, 0, 0.02);
  panel(b, wood, fTowW, pointOutline(1.90, 3.15), TWC, 0, 0.05);
  panel(b, metal, fTowW, archOutline(1.10, 1.85), TWC, 8.40, 0.035);
  panel(b, metal, fTowS, archOutline(0.95, 1.65), TUC, 8.40, 0.035);
  panel(b, metal, fTowN, archOutline(0.95, 1.65), TUC, 8.40, 0.035);
  // Heavy stepped corner buttresses on west tower, seated into the tower corners (matching OSM projections to u = -16.9 / -17.2)
  addButtress(gface(TU0, TW0, Math.atan2(-0.78, -0.62)), 0, 1.35, 1.75, 1.25, 5.2, 10.6, 0.65);
  addButtress(gface(TU0, TW1, Math.atan2(-0.78, 0.62)), 0, 1.35, 1.75, 1.25, 5.2, 10.6, 0.65);

  // Low cream-plaster side lean-to porches flanking the west tower (S: w = 4.50..8.30, N: w = -4.50..-1.50)
  const addLeanTo = (u0, u1, wInner, wOuter, yLow, yHigh) => {
    const s = wOuter > wInner ? 1 : -1;
    const wMin = Math.min(wInner, wOuter), wMax = Math.max(wInner, wOuter);
    const outerBit = s > 0 ? PZ : NZ;
    put(b, plaster, [u1 - u0, yLow, wMax - wMin, (u0 + u1) / 2, 0, (wMin + wMax) / 2, NX | outerBit]);
    // Triangular west cheek above yLow
    put(b, plaster, { poly: [[u0, yLow, wInner], [u0, yLow, wOuter], [u0, yHigh, wInner]], n: [-1, 0, 0] });
    // Red-tile lean-to slope
    const pA = [u0 - 0.08, yLow, wOuter + s * 0.08], pB = [u1, yLow, wOuter + s * 0.08];
    const pC = [u1, yHigh, wInner], pD = [u0 - 0.08, yHigh, wInner];
    roofSlope(pA, pB, pC, pD);
  };
  addLeanTo(-14.80, GW0, TW1, 8.30, 3.60, 6.20);
  addLeanTo(-14.80, GW0, TW0, -4.50, 3.60, 6.00);

  // South chapel: Kaplica św. Filipa Nereusza (u in [-3.35, 4.25], w in [7.50, 12.30], ridge along u = 0.45)
  const SCU0 = -3.35, SCU1 = 4.25, SCUC = (SCU0 + SCU1) / 2, SCW0 = NW1, SCW1 = 12.30;
  const SCEAVE = 7.50, SCRIDGE = 11.60;
  put(b, plaster, [SCU1 - SCU0, SCEAVE, SCW1 - SCW0, SCUC, 0, (SCW0 + SCW1) / 2, PX | NX | PZ]);
  // Rough fieldstone plinth visible on south chapel corners & white cornice
  const fScS = face('z', SCW1, 1), fScW = face('x', SCU0, -1), fScE = face('x', SCU1, 1);
  band(b, stone, fScS, SCU0, SCU1, 0, 1.80, 0.10, SIDES | PY);
  band(b, stone, fScW, SCW0, SCW1, 0, 1.80, 0.10, SIDES | PY);
  band(b, stone, fScE, SCW0, SCW1, 0, 1.80, 0.10, SIDES | PY);
  band(b, white, fScS, SCU0, SCU1, 7.20, 0.30, 0.12, SIDES | PY | NY);
  win(b, M, fScW, 9.90, 2.55, 1.35, 2.95, { shape: 'arch', trim: white, sill: true, litShare: 0.20 });
  win(b, M, fScE, 9.90, 2.55, 1.35, 2.95, { shape: 'arch', trim: white, sill: true, litShare: 0.20 });
  // Gabled red-tile roof on south chapel
  roofSlope([SCU0 - 0.10, SCEAVE, SCW0], [SCU0 - 0.10, SCEAVE, SCW1], [SCUC, SCRIDGE, SCW1], [SCUC, SCRIDGE, SCW0]);
  roofSlope([SCU1 + 0.10, SCEAVE, SCW1], [SCU1 + 0.10, SCEAVE, SCW0], [SCUC, SCRIDGE, SCW0], [SCUC, SCRIDGE, SCW1]);
  // Baroque scrolled cream-plaster south gable (w = 12.00..12.35, rising 7.50..12.20 m)
  const scGableTiers = [
    [7.60, 7.50, 9.20],
    [5.60, 9.20, 10.60],
    [3.40, 10.60, 11.65],
    [1.60, 11.65, 12.20]
  ];
  for (const [gw, y0, y1] of scGableTiers) {
    put(b, plaster, [gw, y1 - y0, 0.35, SCUC, y0, SCW1 - 0.175, SIDES | PY]);
  }
  band(b, white, fScS, SCUC - 2.90, SCUC + 2.90, 9.15, 0.18, 0.12, SIDES | PY | NY);
  band(b, white, fScS, SCUC - 1.80, SCUC + 1.80, 10.55, 0.16, 0.12, SIDES | PY | NY);

  // North chapel: Kaplica św. Barbary (u in [-4.30, 3.50], w in [-12.40, -4.50], ridge along u = -0.40)
  const NCU0 = -4.30, NCU1 = 3.50, NCUC = (NCU0 + NCU1) / 2, NCW0 = -12.40, NCW1 = NW0;
  const NCEAVE = 7.50, NCRIDGE = 11.80;
  put(b, plaster, [NCU1 - NCU0, NCEAVE, NCW1 - NCW0, NCUC, 0, (NCW0 + NCW1) / 2, NX | NZ]);
  const fNcN = face('z', NCW0, -1), fNcW = face('x', NCU0, -1);
  band(b, white, fNcN, NCU0, NCU1, 7.20, 0.30, 0.10, SIDES | PY | NY);
  win(b, M, fNcN, NCUC, 2.60, 1.50, 3.10, { shape: 'arch', trim: white, sill: true, litShare: 0.20 });
  win(b, M, fNcW, -8.50, 2.60, 1.35, 2.90, { shape: 'arch', trim: white, sill: true, litShare: 0.20 });
  roofSlope([NCU0 - 0.10, NCEAVE, NCW1], [NCU0 - 0.10, NCEAVE, NCW0], [NCUC, NCRIDGE, NCW0], [NCUC, NCRIDGE, NCW1]);
  roofSlope([NCU1, NCEAVE, NCW0], [NCU1, NCEAVE, NCW1], [NCUC, NCRIDGE, NCW1], [NCUC, NCRIDGE, NCW0]);
  // North chapel gable (w = -12.40..-12.05, rising 7.50..12.20 m)
  put(b, plaster, { poly: [[NCU0, NCEAVE, NCW0], [NCU1, NCEAVE, NCW0], [NCUC, 12.20, NCW0]], n: [0, 0, -1] });
  put(b, plaster, { poly: [[NCU1, NCEAVE, NCW0 + 0.35], [NCU0, NCEAVE, NCW0 + 0.35], [NCUC, 12.20, NCW0 + 0.35]], n: [0, 0, 1] });

  // North sacristy (u in [3.50, 13.50], w in [-12.40, -4.50], broken roof: north eave 5.40 m -> ridge 11.80 m at w = -7.20)
  const NSU0 = 3.50, NSU1 = 13.50, NSW0 = -12.40, NSW1 = NW0;
  const NSEAVE = 5.40, NSRIDGE = 11.80, NSWR = -7.20;
  put(b, plaster, [NSU1 - NSU0, NSEAVE, NSW1 - NSW0, (NSU0 + NSU1) / 2, 0, (NSW0 + NSW1) / 2, PX | NZ]);
  const fNsN = face('z', NSW0, -1), fNsE = face('x', NSU1, 1);
  for (const u of [6.0, 9.5, 12.0]) win(b, M, fNsN, u, 1.80, 1.15, 2.00, { shape: 'arch', trim: white, sill: true, litShare: 0.20 });
  win(b, M, fNsE, -8.50, 1.80, 1.15, 2.00, { shape: 'arch', trim: white, sill: true, litShare: 0.20 });
  // Broken/mansard-gabled red-tile roof on north sacristy + closed east gable triangle
  roofSlope([NSU1 + 0.10, NSEAVE, NSW0 - 0.10], [NSU0, NSEAVE, NSW0 - 0.10], [NSU0, NSRIDGE, NSWR], [NSU1 + 0.10, NSRIDGE, NSWR]);
  roofSlope([NSU0, NSRIDGE, NSWR], [NSU0, 9.80, NSW1], [NSU1 + 0.10, 9.80, NSW1], [NSU1 + 0.10, NSRIDGE, NSWR]);
  put(b, plaster, { poly: [[NSU1, NSEAVE, NSW0], [NSU1, NSEAVE, NSW1], [NSU1, 9.80, NSW1], [NSU1, NSRIDGE, NSWR]], n: [1, 0, 0] });

  emit(obj, b);

  // --- Tight OBB colliders ---
  // Main nave walls (to eave 11.20 m) + 5 stepped roof bands (11.20..19.80 m)
  collider(colliders, NU0, NU1, NW0, NW1, NEAVE);
  for (let k = 1; k <= 5; k++) {
    const y0 = NEAVE + ((NRIDGE - NEAVE) * (k - 1)) / 5;
    const y1 = NEAVE + ((NRIDGE - NEAVE) * k) / 5;
    const hw = Math.max(0.25, 6.0 * (1 - k / 5.5));
    colliders.push({ minX: NU0, maxX: NU1, minZ: NWC - hw, maxZ: NWC + hw, minY: y0, maxY: y1 });
  }
  // Polygonal east apse core (angled facet walls + east corner buttresses are added as exact oriented OBBs below)
  collider(colliders, 12.60, 15.20, -2.0, 4.20, NEAVE);
  colliders.push({ minX: 12.60, maxX: 15.20, minZ: -2.0, maxZ: 5.0, minY: NEAVE, maxY: 16.50 });
  // Stepped west gable tiers + thin iron cross (21.00..21.60 m)
  collider(colliders, GW0, GW1, NW0, NW1, NEAVE);
  for (const [tw, y0, y1] of gableTiers) {
    colliders.push({ minX: GW0, maxX: GW1, minZ: NWC - tw / 2, maxZ: NWC + tw / 2, minY: y0, maxY: y1 });
  }
  colliders.push({ minX: GWC - 0.15, maxX: GWC + 0.15, minZ: NWC - 0.25, maxZ: NWC + 0.25, minY: 21.00, maxY: MALGORZATA.top });
  // West belfry tower + hipped cap + side lean-to porches (diagonal corner buttresses added as exact oriented OBBs below)
  collider(colliders, TU0, TU1, TW0, TW1, TEAVE);
  colliders.push({ minX: TU0 + 0.8, maxX: TU1, minZ: TW0 + 0.8, maxZ: TW1 - 0.8, minY: TEAVE, maxY: TTOP });
  collider(colliders, -14.80, GW0, TW1, 8.30, 3.60);
  colliders.push({ minX: -14.80, maxX: GW0, minZ: TW1, maxZ: 6.40, minY: 3.60, maxY: 6.20 });
  collider(colliders, -14.80, GW0, -4.50, TW0, 3.60);
  colliders.push({ minX: -14.80, maxX: GW0, minZ: -3.00, maxZ: TW0, minY: 3.60, maxY: 6.00 });
  // South nave buttresses
  for (const u of [-9.50, -3.95, 4.65, 8.45, 12.35]) {
    collider(colliders, u - 0.45, u + 0.45, NW1, NW1 + 1.10, 4.65);
    colliders.push({ minX: u - 0.45, maxX: u + 0.45, minZ: NW1, maxZ: NW1 + 0.70, minY: 4.65, maxY: 9.20 });
  }
  // South chapel (Kaplica św. Filipa Nereusza) + roof + south gable
  collider(colliders, SCU0, SCU1, SCW0, SCW1, SCEAVE);
  colliders.push({ minX: SCU0 + 1.1, maxX: SCU1 - 1.1, minZ: SCW0, maxZ: SCW1, minY: SCEAVE, maxY: SCRIDGE });
  colliders.push({ minX: SCUC - 1.7, maxX: SCUC + 1.7, minZ: SCW1 - 0.35, maxZ: SCW1, minY: SCRIDGE, maxY: 12.20 });
  // North chapel (Kaplica św. Barbary) + roof + upper north gable band (11.80..12.20 m)
  collider(colliders, NCU0, NCU1, NCW0, NCW1, NCEAVE);
  colliders.push({ minX: NCU0 + 1.1, maxX: NCU1 - 1.1, minZ: NCW0, maxZ: NCW1, minY: NCEAVE, maxY: NCRIDGE });
  colliders.push({ minX: NCUC - 0.85, maxX: NCUC + 0.85, minZ: NCW0, maxZ: NCW0 + 0.35, minY: NCRIDGE, maxY: 12.20 });
  // North sacristy + broken roof
  collider(colliders, NSU0, NSU1, NSW0, NSW1, NSEAVE);
  colliders.push({ minX: NSU0, maxX: NSU1, minZ: -9.80, maxZ: NSW1, minY: NSEAVE, maxY: NSRIDGE });

  const bb = new THREE.Box3().setFromObject(obj);
  const bc = bb.getCenter(new THREE.Vector3());
  fitToSite([obj], sSite, colliders, c0, { height: MALGORZATA.top, horizontal: 1, offset: [bc.x, bc.z] });
  for (const [cu, cw, hx, hz, aLocal, minY, maxY] of diagObbs) {
    pushLocalObb(colliders, sSite, cu, cw, hx, hz, aLocal, minY, maxY);
  }
  group.add(obj);
}

// -------------------------------------------------------------------------------------------------------------------
// Kościół pw. św. Jana Jerozolimskiego za Murami ("Komandoria", ul. Świętojańska 1a; OSM way/104784424,
// 24.84 × 25.34 m, ang -35.69°). Late-12th/early-13th-century Knights Hospitaller late-Romanesque / Gothic brick
// church — one of the oldest brick churches in Poland: exposed red-brick west facade with Romanesque round-arched
// portal, sandstone colonnettes, statue niche, brick oculus, 4 white circular oculi in a diamond and Maltese cross
// finial (18.0 m); continuous sweeping red clay-tile roof over nave (south eaves 9.5 m, ridge 16.6 m) and cream-plaster
// north aisle (north eaves 6.0 m); dividing nave/chancel gable with cream-plaster bell-cote summit (18.2 m); lower
// east chancel (ridge 15.0 m, east gable 15.4 m) and cream-plaster north sacristy (eaves 4.5 m); squat NW brick tower
// (eaves 9.8 m) with heavy stepped buttresses and flared pyramidal red-tile spire (16.6 m) + gold orb & weathervane
// finial (18.0 m); and the 1736 Baroque Kaplica Świętego Krzyża on the south flank in cream plaster (eaves 9.0 m)
// topped by a dark-slate ribbed dome (13.5 m), windowed octagonal lantern (15.2 m), cupola and cross (16.2 m).
// -------------------------------------------------------------------------------------------------------------------
function buildKosciolSwJanaJerozolimskiego(group, colliders, M) {
  const sSite = site('Kościół św. Jana Jerozolimskiego');
  if (!sSite) return;
  const obj = new THREE.Group();
  const c0 = colliders.length;
  const b = parts(0.20);

  const brick = M.brick;
  const clinker = M.clinker;
  const tile = M.tileRed;
  const plaster = M.plasterCream;
  const white = M.plasterWhite;
  const stone = M.sandstone;
  const slate = M.slate;
  const metal = M.darkMetal;
  const bronze = M.bronze;
  const wood = M.wood;

  const roofSlope = (p0, p1, p2, p3, ny = 0.6) => {
    const n = newell([p0, p1, p2, p3]);
    put(b, tile, { poly: [p0, p1, p2, p3], n: n[1] < 0 ? [-n[0], -n[1], -n[2]] : [n[0], Math.max(ny, n[1]), n[2]] });
  };
  const diagObbs = [];
  const addButtress = (f, u, w = 1.05, dnLo = 1.55, dnHi = 0.95, hLo = 4.2, hHi = 8.4, embed = 0, wallMat = brick) => {
    put(b, wallMat, fbox(f, u, w, 0, hLo, (dnLo - embed) / 2, dnLo + embed, SIDES));
    put(b, wallMat, fbox(f, u, w, hLo, hHi - hLo, (dnHi - embed) / 2, dnHi + embed, SIDES));
    const p = (du, dv, off) => facePt(f, u + du, dv, off);
    const n = faceN(f);
    put(b, tile, { poly: [p(-w / 2, hLo, dnLo), p(w / 2, hLo, dnLo), p(w / 2, hLo + 0.42, dnHi), p(-w / 2, hLo + 0.42, dnHi)], n: [n[0], 0.6, n[2]] });
    put(b, tile, { poly: [p(-w / 2, hHi, dnHi), p(w / 2, hHi, dnHi), p(w / 2, hHi + 0.48, -embed), p(-w / 2, hHi + 0.48, -embed)], n: [n[0], 0.6, n[2]] });
    if (f.axis === 'g') {
      const [cLoX, , cLoZ] = facePt(f, u, 0, (dnLo - embed) / 2);
      const [cHiX, , cHiZ] = facePt(f, u, 0, (dnHi - embed) / 2);
      diagObbs.push([cLoX, cLoZ, w / 2, (dnLo + embed) / 2, f.a, 0, hLo + 0.25]);
      diagObbs.push([cHiX, cHiZ, w / 2, (dnHi + embed) / 2, f.a, hLo + 0.25, hHi]);
    }
  };

  // --- 1. Main Nave (u in [-10.15, 4.55], w in [-4.50, 4.65]) & North Aisle (u in [-4.80, 4.55], w in [-10.85, -4.50]) ---
  const NU0 = -10.15, NU1 = 4.55, NW0 = -4.50, NW1 = 4.65, NRIDGE_W = -0.50;
  const NEAVE_S = 9.50, NRIDGE = 16.60, NAISLE_W0 = -10.85, NAISLE_EAVE = 6.00;
  // Brick nave walls: west facade (u = NU0) and south wall (w = NW1)
  put(b, brick, [NU1 - NU0, NEAVE_S, NW1 - NW0, (NU0 + NU1) / 2, 0, (NW0 + NW1) / 2, NX | PZ]);
  // Cream-plaster north aisle wall (u = -4.80..4.55, w = -10.85..-4.50, eaves 6.00 m)
  put(b, plaster, [NU1 - (-4.80), NAISLE_EAVE, NW0 - NAISLE_W0, (-4.80 + NU1) / 2, 0, (NAISLE_W0 + NW0) / 2, NZ]);
  // The plan steps back at the two south-east notches: the nave's east flank south of the chancel (u = NU1,
  // w = 2.45..4.65) and the Baroque chapel's north flank east of the nave (w = BCW0, u = NU1..5.35) face open air.
  // Without these faces the low east/south-east sun shone through the notch into the nave; the shell is closed here.
  put(b, brick, { poly: [[NU1, 0, 2.45], [NU1, 0, NW1], [NU1, NEAVE_S, NW1], [NU1, NEAVE_S, 2.45]], n: [1, 0, 0] });
  put(b, plaster, { poly: [[NU1, 0, NW1], [5.35, 0, NW1], [5.35, 9.00, NW1], [NU1, 9.00, NW1]], n: [0, 0, -1] });
  // Arched windows & low plaster buttresses on cream-plaster north aisle wall (matches komandoria_4.jpg)
  const fAisleN = face('z', NAISLE_W0, -1);
  win(b, M, fAisleN, -2.50, 1.55, 1.35, 2.70, { shape: 'arch', trim: white, sill: true, litShare: 0.20 });
  win(b, M, fAisleN, 1.65, 1.55, 1.35, 2.70, { shape: 'arch', trim: white, sill: true, litShare: 0.20 });
  for (const u of [-0.45, 3.85]) {
    put(b, plaster, fbox(fAisleN, u, 0.72, 0, 4.40, 0.35, 0.70, SIDES));
    put(b, tile, { poly: [[u - 0.36, 4.40, NAISLE_W0 - 0.70], [u + 0.36, 4.40, NAISLE_W0 - 0.70], [u + 0.36, 4.78, NAISLE_W0], [u - 0.36, 4.78, NAISLE_W0]], n: [0, 0.6, -1] });
  }
  // South nave arched window west of Baroque chapel + stepped brick buttresses
  const fNaveS = face('z', NW1, 1);
  win(b, M, fNaveS, -5.20, 4.20, 1.25, 2.85, { shape: 'arch', trim: brick, sill: false, litShare: 0.20 });
  addButtress(fNaveS, -7.10, 1.10, 1.55, 0.95, 4.2, 8.2);
  // Seat SW diagonal corner buttress solidly into the corner (0.72 m embed)
  addButtress(gface(NU0, NW1, Math.atan2(-0.72, 0.69)), 0, 1.25, 1.85, 1.15, 4.2, 8.8, 0.72);

  // West brick triangular gable (u = NU0, rising from the south eave NEAVE_S = 9.50 and the north roof line
  // yAtTower = 12.51 m at w = NW0 to 16.90 m at w = NRIDGE_W = -0.50). The old flat north base at 9.50 m left a
  // triangular hole between the gable and the north roof slope, which let the high north-west sun into the nave.
  const WG_TOP = 16.90;
  const yAtTower = NRIDGE - (NRIDGE - NAISLE_EAVE) * ((NRIDGE_W - NW0) / (NRIDGE_W - NAISLE_W0));
  put(b, brick, { poly: [[NU0, NEAVE_S, NW1], [NU0, NEAVE_S, NW0], [NU0, yAtTower, NW0], [NU0, WG_TOP, NRIDGE_W]], n: [-1, 0, 0] });
  put(b, brick, { poly: [[NU0 + 0.45, NEAVE_S, NW0], [NU0 + 0.45, NEAVE_S, NW1], [NU0 + 0.45, WG_TOP, NRIDGE_W], [NU0 + 0.45, yAtTower, NW0]], n: [1, 0, 0] });
  // Raking brick verge edges on west gable
  put(b, brick, { poly: [[NU0, NEAVE_S, NW1], [NU0 + 0.45, NEAVE_S, NW1], [NU0 + 0.45, WG_TOP, NRIDGE_W], [NU0, WG_TOP, NRIDGE_W]], n: [0, 0.6, 0.8] });
  put(b, brick, { poly: [[NU0 + 0.45, yAtTower, NW0], [NU0, yAtTower, NW0], [NU0, WG_TOP, NRIDGE_W], [NU0 + 0.45, WG_TOP, NRIDGE_W]], n: [0, 0.6, -0.8] });

  // West facade signature details (matches komandoria_1.jpg & komandoria_3.jpg):
  // Romanesque round-arched portal, sandstone colonnettes, central statue niche, 2 slit windows, central oculus, 4 white circular oculi
  const fWest = face('x', NU0, -1);
  panel(b, clinker, fWest, archOutline(2.35, 3.25), NRIDGE_W, 0, 0.02);
  panel(b, wood, fWest, archOutline(1.75, 2.75), NRIDGE_W, 0, 0.05);
  for (const sw of [-1, 1]) put(b, stone, { ring: [0.14, 0.14, 2.05, 6, NU0 - 0.10, 0, NRIDGE_W + sw * 0.96] });
  panel(b, white, fWest, archOutline(0.82, 1.55), NRIDGE_W, 4.10, 0.025);
  statue(b, stone, NU0 - 0.14, 4.18, NRIDGE_W, 1.15);
  for (const sw of [-1, 1]) {
    panel(b, M.glassLit, fWest, archOutline(0.48, 1.15), NRIDGE_W + sw * 1.95, 6.20, 0.035, 0.20);
  }
  panel(b, clinker, fWest, discOutline(0.95, 12), NRIDGE_W, 9.20, 0.02);
  panel(b, M.glassLit, fWest, discOutline(0.72, 12), NRIDGE_W, 9.43, 0.045, 0.20);
  // 4 white plastered circular oculi in diamond pattern near apex
  for (const [dw, y] of [[0, 13.70], [-0.62, 14.32], [0.62, 14.32], [0, 14.94]]) {
    panel(b, white, fWest, discOutline(0.32, 10), NRIDGE_W + dw, y, 0.03);
  }
  // Maltese cross finial atop west gable (y = 16.90..18.00 m)
  put(b, metal, [0.06, 1.10, 0.06, NU0 + 0.22, WG_TOP, NRIDGE_W, SIDES | PY]);
  put(b, metal, [0.05, 0.08, 0.64, NU0 + 0.22, WG_TOP + 0.68, NRIDGE_W, SIDES | PY | NY]);

  // Continuous sweeping red clay-tile roof over nave + north aisle (starts at u = NU0 + 0.22 inside the 0.45 m west
  // gable and shares exact south eave (NW1, NEAVE_S) so zero sky gap opens along the west rake)
  const roofU0 = NU0 + 0.22;
  roofSlope([roofU0, NEAVE_S, NW1], [NU1, NEAVE_S, NW1], [NU1, NRIDGE, NRIDGE_W], [roofU0, NRIDGE, NRIDGE_W]);
  // North slope: west segment (roofU0..-4.80) down to tower wall w = -4.50 at y = yAtTower; east segment (-4.80..NU1) all the way to north aisle eave (w = -10.95, y = 6.00)
  roofSlope([-4.80, yAtTower, NW0], [roofU0, yAtTower, NW0], [roofU0, NRIDGE, NRIDGE_W], [-4.80, NRIDGE, NRIDGE_W]);
  roofSlope([NU1, NAISLE_EAVE, NAISLE_W0], [-4.80, NAISLE_EAVE, NAISLE_W0], [-4.80, NRIDGE, NRIDGE_W], [NU1, NRIDGE, NRIDGE_W]);
  // Seal the nave north wall above tower eaves (y = 9.50..yAtTower) and the west cheek of the sweeping north-aisle roof against the NW tower (zero sky slivers)
  put(b, brick, { poly: [[NU0, NEAVE_S, NW0], [-4.80, NEAVE_S, NW0], [-4.80, yAtTower, NW0], [NU0, yAtTower, NW0]], n: [0, 0, -1] });
  put(b, brick, { poly: [[-4.80, NAISLE_EAVE, NAISLE_W0], [-4.80, NAISLE_EAVE, NW0], [-4.80, yAtTower, NW0]], n: [-1, 0, 0] });

  // --- 2. Dividing Nave/Chancel Cream-Plaster Gable & Bell-Cote (u = 4.15..4.55, summit 18.20 m = KOMANDORIA.top) ---
  // Trim the dividing gable cleanly at y = 16.40 m across w in [-1.35, -0.15] so the bell-cote piers start strictly
  // above y = 16.40 m with zero duplicate coplanar east-facing triangles
  const DG_U0 = 4.15, DG_U1 = NU1, DG_TOP = 16.40;
  put(b, plaster, { poly: [[DG_U1, NAISLE_EAVE, NAISLE_W0], [DG_U1, NEAVE_S, NW1], [DG_U1, DG_TOP, -0.15], [DG_U1, DG_TOP, -1.35]], n: [1, 0, 0] });
  put(b, plaster, { poly: [[DG_U0, NEAVE_S, NW1], [DG_U0, NAISLE_EAVE, NAISLE_W0], [DG_U0, DG_TOP, -1.35], [DG_U0, DG_TOP, -0.15]], n: [-1, 0, 0] });
  // The aisle east end above the 4.50 m sacristy wall, up to the dividing gable's bottom edge, plus the 5 cm step
  // back to the sacristy north wall. Low east sun used to pass under the gable and over the sacristy wall here.
  const dgBottomAtNW0 = NAISLE_EAVE + ((NEAVE_S - NAISLE_EAVE) * (NW0 - NAISLE_W0)) / (NW1 - NAISLE_W0);
  put(b, plaster, { poly: [[DG_U1, 4.50, NAISLE_W0], [DG_U1, 4.50, NW0], [DG_U1, dgBottomAtNW0, NW0], [DG_U1, NAISLE_EAVE, NAISLE_W0]], n: [1, 0, 0] });
  put(b, plaster, { poly: [[DG_U1, 0, NAISLE_W0], [DG_U1, 0, -10.80], [DG_U1, 4.50, -10.80], [DG_U1, 4.50, NAISLE_W0]], n: [1, 0, 0] });
  // Cream-plaster bell-cote ("dzwonnica parawanowa", u = 4.15..4.55, w = -1.35..-0.15, y = 16.40..18.20 m)
  put(b, plaster, [0.40, 1.50, 0.30, 4.35, DG_TOP, -1.20, SIDES]);
  put(b, plaster, [0.40, 1.50, 0.30, 4.35, DG_TOP, -0.30, SIDES]);
  put(b, plaster, [0.44, 0.30, 1.24, 4.35, 17.90, -0.75, SIDES | PY | NY]);
  put(b, metal, { ring: [0.16, 0.08, 0.35, 6, 4.35, 17.15, -0.75], cap: true });

  // --- 3. East Chancel (u in [4.55, 12.40], w in [-4.50, 2.45]) & North Sacristy (w in [-10.80, -4.50]) ---
  const CU0 = NU1, CU1 = 12.40, CW1 = 2.45, CRIDGE_W = -1.00, CRIDGE = 15.00, CEAVE_S = 9.50;
  const SAC_W0 = -10.80, SAC_EAVE = 4.50, EG_TOP = 15.40;
  put(b, brick, [CU1 - CU0, CEAVE_S, CW1 - NW0, (CU0 + CU1) / 2, 0, (NW0 + CW1) / 2, PX | PZ]);
  put(b, plaster, [CU1 - CU0, SAC_EAVE, NW0 - SAC_W0, (CU0 + CU1) / 2, 0, (SAC_W0 + NW0) / 2, PX | NZ]);
  // North sacristy dark-wood door (matches komandoria_4.jpg) & east chancel window
  const fSacN = face('z', SAC_W0, -1);
  panel(b, wood, fSacN, rectOutline(1.25, 2.45), 6.20, 0, 0.035);
  const fEast = face('x', CU1, 1);
  win(b, M, fEast, CRIDGE_W, 3.80, 1.50, 3.60, { shape: 'arch', trim: brick, sill: false, litShare: 0.20 });
  // East stepped gable strictly above sacristy (y = 4.50..yEgAtNW0) and chancel (y = 9.50..15.40): zero gap at low
  // north return and zero coplanar overlap with the chancel east wall below y = 9.50 m
  const yEgAtNW0 = EG_TOP - (EG_TOP - SAC_EAVE) * ((CRIDGE_W - NW0) / (CRIDGE_W - SAC_W0));
  put(b, brick, { poly: [[CU1, SAC_EAVE, SAC_W0], [CU1, SAC_EAVE, NW0], [CU1, yEgAtNW0, NW0]], n: [1, 0, 0] });
  put(b, brick, { poly: [[CU1, CEAVE_S, NW0], [CU1, CEAVE_S, CW1], [CU1, EG_TOP, CRIDGE_W], [CU1, yEgAtNW0, NW0]], n: [1, 0, 0] });
  put(b, brick, { poly: [[CU1 - 0.40, SAC_EAVE, NW0], [CU1 - 0.40, SAC_EAVE, SAC_W0], [CU1 - 0.40, yEgAtNW0, NW0]], n: [-1, 0, 0] });
  put(b, brick, { poly: [[CU1 - 0.40, CEAVE_S, CW1], [CU1 - 0.40, CEAVE_S, NW0], [CU1 - 0.40, yEgAtNW0, NW0], [CU1 - 0.40, EG_TOP, CRIDGE_W]], n: [-1, 0, 0] });
  // Continuous sweeping red clay-tile roof over chancel + north sacristy (tucked into 0.40 m east gable)
  roofSlope([CU0, CEAVE_S, CW1], [CU1 - 0.20, CEAVE_S, CW1], [CU1 - 0.20, CRIDGE, CRIDGE_W], [CU0, CRIDGE, CRIDGE_W]);
  roofSlope([CU1 - 0.20, SAC_EAVE, SAC_W0], [CU0, SAC_EAVE, SAC_W0], [CU0, CRIDGE, CRIDGE_W], [CU1 - 0.20, CRIDGE, CRIDGE_W]);

  // --- 4. NW Brick Tower (u in [-10.95, -4.80], w in [-11.15, -4.50], eaves 9.80 m, flared spire 16.60 m + finial 18.00 m) ---
  const TU0 = -10.95, TU1 = -4.80, TW0 = -11.15, TW1 = NW0, TUC = (TU0 + TU1) / 2, TWC = (TW0 + TW1) / 2;
  const TEAVE = 9.80, TW = TU1 - TU0, TD = TW1 - TW0;
  put(b, brick, [TW, TEAVE, TD, TUC, 0, TWC, NX | NZ | PX | PZ | PY]);
  // White plastered eaves frieze around NW tower
  const fTowW = face('x', TU0, -1), fTowN = face('z', TW0, -1);
  band(b, white, fTowW, TW0, TW1, 9.35, 0.45, 0.05, SIDES | NY);
  band(b, white, fTowN, TU0, TU1, 9.35, 0.45, 0.05, SIDES | NY);
  // Arched belfry & lower windows on NW tower (matches komandoria_1.jpg & komandoria_5.jpg)
  win(b, M, fTowW, TWC, 6.20, 1.55, 2.35, { shape: 'arch', trim: clinker, sill: false, litShare: 0.20 });
  win(b, M, fTowW, TWC, 2.40, 1.05, 1.80, { shape: 'arch', trim: clinker, sill: false, litShare: 0.20 });
  win(b, M, fTowN, TUC, 6.20, 1.45, 2.25, { shape: 'arch', trim: clinker, sill: false, litShare: 0.20 });
  // Heavy stepped brick buttresses on NW tower (diagonal corner buttress seated 0.72 m into the tower corner)
  addButtress(fTowW, TW1 - 0.65, 1.15, 1.40, 0.88, 4.2, 8.2);
  addButtress(gface(TU0, TW0, Math.atan2(-0.72, -0.69)), 0, 1.25, 1.75, 1.10, 4.2, 8.2, 0.72);
  addButtress(fTowN, TU1 - 0.90, 1.15, 1.40, 0.88, 4.2, 8.2);
  // Flared concave-pitched pyramidal red-tile spire (2 stacked frustums: 9.80..12.60 -> 12.60..16.20 m)
  const spireTier = (w0, d0, y0, w1, d1, y1, mat = tile) => {
    const c = (w, d, py) => [[TUC - w / 2, py, TWC - d / 2], [TUC + w / 2, py, TWC - d / 2], [TUC + w / 2, py, TWC + d / 2], [TUC - w / 2, py, TWC + d / 2]];
    const lo = c(w0, d0, y0), hi = c(w1, d1, y1);
    const outs = [[0, 0.4, -1], [1, 0.4, 0], [0, 0.4, 1], [-1, 0.4, 0]];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      put(b, mat, { poly: [lo[i], lo[j], hi[j], hi[i]], n: outs[i] });
    }
  };
  spireTier(TW + 0.35, TD + 0.35, TEAVE, 2.20, 2.30, 12.60, tile);
  spireTier(2.20, 2.30, 12.60, 0.36, 0.36, 16.20, tile);
  spireTier(0.36, 0.36, 16.20, 0.08, 0.08, 16.60, metal);
  // Bronze orb (merges into existing Landmarks batch: +0 extra drawables) & wrought-iron weathervane finial (16.60..18.00 m)
  put(b, bronze, { ring: [0.18, 0.18, 0.32, 8, TUC, 16.60, TWC], cap: true });
  put(b, metal, [0.05, 1.08, 0.05, TUC, 16.92, TWC, SIDES | PY]);
  put(b, metal, [0.46, 0.14, 0.04, TUC + 0.20, 17.65, TWC, SIDES | PY | NY]);

  // --- 5. South Baroque Chapel: Kaplica Świętego Krzyża (1736, u in [-2.75, 5.35], w in [4.65, 12.40], centre (1.30, 8.52)) ---
  const BCU0 = -2.75, BCU1 = 5.35, BCW0 = NW1, BCW1 = 12.40, BCUC = (BCU0 + BCU1) / 2, BCWC = (BCW0 + BCW1) / 2;
  const BCEAVE = 9.00, BCW = BCU1 - BCU0, BCD = BCW1 - BCW0;
  put(b, plaster, [BCW, BCEAVE, BCD, BCUC, 0, BCWC, PX | NX | PZ]);
  const fBcS = face('z', BCW1, 1), fBcW = face('x', BCU0, -1), fBcE = face('x', BCU1, 1);
  // White corner pilasters, brick-red frieze band & white cornice (matches komandoria_south.jpg!)
  for (const [f, u0, u1] of [[fBcS, BCU0, BCU1], [fBcW, BCW0, BCW1], [fBcE, BCW0, BCW1]]) {
    band(b, brick, f, u0, u1, 8.40, 0.32, 0.06, SIDES);
    band(b, white, f, u0 - 0.08, u1 + 0.08, 8.72, 0.28, 0.18, SIDES | PY | NY);
    pilaster(b, white, f, u0 + 0.55, 0, 8.40, 0.65, 0.14);
    pilaster(b, white, f, u1 - 0.55, 0, 8.40, 0.65, 0.14);
  }
  win(b, M, fBcW, BCWC, 2.70, 1.45, 3.25, { shape: 'arch', trim: white, sill: true, litShare: 0.20 });
  win(b, M, fBcS, BCUC, 2.70, 1.45, 3.25, { shape: 'arch', trim: white, sill: true, litShare: 0.20 });
  win(b, M, fBcE, BCWC, 2.70, 1.45, 3.25, { shape: 'arch', trim: white, sill: true, litShare: 0.20 });
  // Closed slate deck at y = BCEAVE across the rectangular chapel perimeter (seals all 4 corners outside the octagonal dome)
  put(b, slate, { poly: [[BCU0, BCEAVE, BCW0], [BCU1, BCEAVE, BCW0], [BCU1, BCEAVE, BCW1], [BCU0, BCEAVE, BCW1]], n: [0, 1, 0] });
  // Dark-slate ribbed Baroque dome (2-tier octagonal frustum 9.00..11.40..13.50 m), windowed lantern (13.50..15.10 m), cupola & cross (16.20 m)
  put(b, slate, { ring: [4.15, 3.35, 2.40, 8, BCUC, BCEAVE, BCWC], a0: Math.PI / 8 });
  put(b, slate, { ring: [3.35, 1.35, 2.10, 8, BCUC, 11.40, BCWC], a0: Math.PI / 8, cap: true });
  put(b, metal, { ring: [1.18, 1.18, 1.60, 8, BCUC, 13.50, BCWC], a0: Math.PI / 8 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    panel(b, M.glassLit, rface(BCUC, BCWC, 1.19, a), archOutline(0.55, 1.05), 0, 13.75, 0.02, 0.20);
  }
  put(b, slate, { ring: [1.30, 0.25, 0.60, 8, BCUC, 15.10, BCWC], a0: Math.PI / 8, cap: true });
  put(b, metal, [0.05, 0.50, 0.05, BCUC, 15.70, BCWC, SIDES | PY]);
  put(b, metal, [0.34, 0.05, 0.05, BCUC, 16.00, BCWC, SIDES | PY | NY]);

  emit(obj, b);

  // --- Tight OBB colliders ---
  // Main nave walls (to south eave 9.50 m) + north aisle (to 6.00 m) + 2 north-aisle buttresses + banded sweeping roof
  collider(colliders, NU0, NU1, NW0, NW1, NEAVE_S);
  collider(colliders, -4.80, NU1, NAISLE_W0, NW0, NAISLE_EAVE);
  for (const u of [-0.45, 3.85]) collider(colliders, u - 0.36, u + 0.36, NAISLE_W0 - 0.70, NAISLE_W0, 4.65);
  colliders.push({ minX: -4.80, maxX: NU1, minZ: -8.60, maxZ: NW0, minY: NAISLE_EAVE, maxY: 9.50 });
  for (let k = 1; k <= 4; k++) {
    const y0 = NEAVE_S + ((NRIDGE - NEAVE_S) * (k - 1)) / 4;
    const y1 = NEAVE_S + ((NRIDGE - NEAVE_S) * k) / 4;
    const f = 1 - k / 4.4;
    colliders.push({ minX: NU0, maxX: NU1, minZ: NRIDGE_W - 6.8 * f, maxZ: NRIDGE_W + 5.0 * f, minY: y0, maxY: y1 });
  }
  // West gable Maltese cross & dividing gable bell-cote (16.40..18.20 m)
  colliders.push({ minX: NU0, maxX: NU0 + 0.45, minZ: NRIDGE_W - 0.35, maxZ: NRIDGE_W + 0.35, minY: NRIDGE, maxY: 18.00 });
  colliders.push({ minX: DG_U0, maxX: DG_U1, minZ: -1.35, maxZ: -0.15, minY: 16.40, maxY: KOMANDORIA.top });
  // East chancel + north sacristy + sweeping chancel roof
  collider(colliders, CU0, CU1, NW0, CW1, CEAVE_S);
  collider(colliders, CU0, CU1, SAC_W0, NW0, SAC_EAVE);
  colliders.push({ minX: CU0, maxX: CU1, minZ: -8.00, maxZ: NW0, minY: SAC_EAVE, maxY: CEAVE_S });
  colliders.push({ minX: CU0, maxX: CU1, minZ: -4.20, maxZ: 1.40, minY: CEAVE_S, maxY: 12.60 });
  colliders.push({ minX: CU0, maxX: CU1, minZ: -2.40, maxZ: 0.40, minY: 12.60, maxY: CRIDGE });
  // NW tower shaft + 2-tier axial buttresses (diagonal NW corner buttress added as exact 2-tier OBB below) + spire + finial
  collider(colliders, TU0, TU1, TW0, TW1, TEAVE);
  collider(colliders, TU0 - 1.40, TU0, TW1 - 1.225, TW1 - 0.075, 4.45);
  colliders.push({ minX: TU0 - 0.88, maxX: TU0, minZ: TW1 - 1.225, maxZ: TW1 - 0.075, minY: 4.45, maxY: 8.20 });
  collider(colliders, TU1 - 1.475, TU1 - 0.325, TW0 - 1.40, TW0, 4.45);
  colliders.push({ minX: TU1 - 1.475, maxX: TU1 - 0.325, minZ: TW0 - 0.88, maxZ: TW0, minY: 4.45, maxY: 8.20 });
  colliders.push({ minX: TU0 + 0.8, maxX: TU1 - 0.8, minZ: TW0 + 0.8, maxZ: TW1 - 0.8, minY: TEAVE, maxY: 12.60 });
  colliders.push({ minX: TUC - 1.1, maxX: TUC + 1.1, minZ: TWC - 1.1, maxZ: TWC + 1.1, minY: 12.60, maxY: 16.60 });
  colliders.push({ minX: TUC - 0.25, maxX: TUC + 0.25, minZ: TWC - 0.25, maxZ: TWC + 0.25, minY: 16.60, maxY: 18.00 });
  // South nave 2-tier buttress (lower step to 4.45 m weathering, upper tier to 8.20 m; SW diagonal buttress added as exact 2-tier OBB below)
  collider(colliders, -7.65, -6.55, NW1, NW1 + 1.55, 4.45);
  colliders.push({ minX: -7.65, maxX: -6.55, minZ: NW1, maxZ: NW1 + 0.95, minY: 4.45, maxY: 8.20 });
  // South Baroque chapel + dome + lantern + cross
  collider(colliders, BCU0, BCU1, BCW0, BCW1, BCEAVE);
  colliders.push({ minX: BCU0 + 0.6, maxX: BCU1 - 0.6, minZ: BCW0 + 0.6, maxZ: BCW1 - 0.6, minY: BCEAVE, maxY: 11.40 });
  colliders.push({ minX: BCU0 + 1.6, maxX: BCU1 - 1.6, minZ: BCW0 + 1.6, maxZ: BCW1 - 1.6, minY: 11.40, maxY: 13.50 });
  colliders.push({ minX: BCUC - 1.2, maxX: BCUC + 1.2, minZ: BCWC - 1.2, maxZ: BCWC + 1.2, minY: 13.50, maxY: 15.70 });
  colliders.push({ minX: BCUC - 0.2, maxX: BCUC + 0.2, minZ: BCWC - 0.2, maxZ: BCWC + 0.2, minY: 15.70, maxY: 16.20 });

  const bb = new THREE.Box3().setFromObject(obj);
  const bc = bb.getCenter(new THREE.Vector3());
  fitToSite([obj], sSite, colliders, c0, { height: KOMANDORIA.top, horizontal: 1, offset: [bc.x, bc.z] });
  for (const [cu, cw, hx, hz, aLocal, minY, maxY] of diagObbs) {
    pushLocalObb(colliders, sSite, cu, cw, hx, hz, aLocal, minY, maxY);
  }
  group.add(obj);
}

function buildKosciolWszystkichSwietych(group, colliders, M) {
  const sSite = site('Kościół Wszystkich Świętych');
  if (!sSite) return;
  const obj = new THREE.Group();
  const c0 = colliders.length;
  const b = parts(0.20);

  const wall = M.plasterCream;
  const trim = M.plasterWhite;
  const stone = M.stoneGrey;
  const slate = M.slate;
  const metal = M.darkMetal;
  const bronze = M.bronze;
  const wood = M.wood;
  // Pilasters stand on the plinth/cap: no bottom face, so it cannot be back-to-back with the surface below.
  const pilasterC = (mat, f, u, v, h, w = 0.7, dn = 0.25) => put(b, mat, fbox(f, u, w, v, h, dn / 2, dn, SIDES | PY));

  const roofSlope = (p0, p1, p2, p3) => {
    const n = newell([p0, p1, p2, p3]);
    put(b, slate, { poly: [p0, p1, p2, p3], n: n[1] < 0 ? [-n[0], -n[1], -n[2]] : n });
  };
  const roofTri = (p0, p1, p2) => {
    const n = newell([p0, p1, p2]);
    put(b, slate, { poly: [p0, p1, p2], n: n[1] < 0 ? [-n[0], -n[1], -n[2]] : n });
  };

  // Local frame (site `ang` -0.3791 rad): x runs west→east, z north→south. The OSM footprint is a 19.8 × 38.68 m
  // hall with a west tower at the centre of its long west side, an east two-storey sacristy/avant-corps at the centre
  // of the east side, and shallow pedimented avant-corps at the north and south ends.
  const XW = -10.55, XE = 9.25, ZN = -19.34, ZS = 19.34;
  const EW = 15.00; // wall top meets the eave soffit
  const EAVE = 15.00, RIDGE = 23.80;
  const RIDGE_X = -0.65;
  // West tower and east sacristy extents, shared by the wall, trim and collider passes
  const TXW = -16.30, TXE = -10.30, XC = (TXW + TXE) / 2;
  const TZ0 = -4.50, TZ1 = 5.60, TZC = (TZ0 + TZ1) / 2;
  const TZ0S = -3.45, TZ1S = 4.55, TECS = (TZ0S + TZ1S) / 2;
  const TBASE = 6.80, TEAVE = 26.00, TTOP = 33.20;
  const SWX = XE - 0.05, SEX = 16.30, SZ0 = -5.20, SZ1 = 5.20, SZC = 0;
  const SEW = 15.20, SRIDGE = 19.80;
  const OW = 0.15, XWO = XW - OW, XEO = XE + OW, ZNO = ZN - OW, ZSO = ZS + OW;
  const RZ = 13.20;
  // Perimeter walls as separate outer-face runs: the long west/east faces stop at the tower and sacristy, so no face is
  // buried inside those masses. The interior is closed by the ground and the roof soffit.
  put(b, wall, [XE - XW, EW, 0.6, (XW + XE) / 2, 0, ZN + 0.3, PZ | NZ]);
  put(b, wall, [XE - XW, EW, 0.6, (XW + XE) / 2, 0, ZS - 0.3, PZ | NZ]);
  put(b, wall, [0.6, EW, -4.5 - ZN, XW + 0.3, 0, (ZN - 4.5) / 2, NX]);
  put(b, wall, [0.6, EW, ZS - 5.6, XW + 0.3, 0, (5.6 + ZS) / 2, NX]);
  put(b, wall, [0.6, EW, -5.2 - ZN, XE - 0.3, 0, (ZN - 5.2) / 2, PX]);
  put(b, wall, [0.6, EW, ZS - 5.2, XE - 0.3, 0, (5.2 + ZS) / 2, PX]);
  // Stone plinth, white cornice and two-storey pilaster rhythm on the long faces. The plinth stops at the tower base
  // and the sacristy; the cornice and mid course run over the narrow nave strips beside the tower but not through the
  // tower shaft, and their top faces stay below the slate soffit (no coplanar double surface).
  const plinthRuns = (f) => f.axis === 'x'
    ? (f.at === XW ? [[ZN, TZ0 - 0.02], [TZ1 + 0.02, ZS]] : [[ZN, SZ0 - 0.02], [SZ1 + 0.02, ZS]])
    : [[XW, XE]];
  const upperRuns = (f) => f.axis === 'x'
    ? (f.at === XW ? [[ZN, TZ0S - 0.02], [TZ1S + 0.02, ZS]] : [[ZN, SZ0 - 0.02], [SZ1 + 0.02, ZS]])
    : [[XW, XE]];
  for (const f of [face('x', XW, -1), face('x', XE, 1), face('z', ZN, -1), face('z', ZS, 1)]) {
    for (const [u0, u1] of plinthRuns(f)) band(b, stone, f, u0, u1, 0, 0.55, 0.10, SIDES | PY);
    for (const [u0, u1] of upperRuns(f)) {
      band(b, trim, f, u0, u1, EW - 0.38, 0.38, 0.14, SIDES | NY);
      band(b, trim, f, u0, u1, 8.55, 0.22, 0.10, SIDES | PY);
    }
  }

  // North and south end pediments: shallow 0.93 m avant-corps, 8.9 m wide, crowned by a triangular pediment that
  // stands in front of the hip roof (the lidar sees the hip behind at 16.5–17.5 m).
  const PED_TOP = 17.55, PED_BASE = 14.55, PU0 = -5.10, PU1 = 3.80;
  for (const s of [-1, 1]) {
    const z0 = s < 0 ? -20.27 : ZS, z1 = s < 0 ? ZN : 20.27;
    const zc = (z0 + z1) / 2, zd = Math.abs(z1 - z0);
    put(b, wall, [PU1 - PU0, EW, zd, (PU0 + PU1) / 2, 0, zc, SIDES & ~(s < 0 ? PZ : NZ)]);
    // The exposed projection top stops at the hip soffit; the roof covers the 0.15 m strip behind it.
    put(b, wall, { poly: s < 0
      ? [[PU0, EAVE, z0], [PU1, EAVE, z0], [PU1, EAVE, ZNO], [PU0, EAVE, ZNO]]
      : [[PU0, EAVE, ZSO], [PU1, EAVE, ZSO], [PU1, EAVE, z1], [PU0, EAVE, z1]], n: [0, 1, 0] });
    const f = face('z', s < 0 ? z0 : z1, s);
    band(b, stone, f, PU0, PU1, 0, 0.55, 0.10, SIDES | PY);
    band(b, trim, f, PU0, PU1, EW - 0.38, 0.38, 0.16, SIDES | PY | NY);
    // Pair of pilasters, a tall round-arched window and the triangular pediment
    for (const u of [PU0 + 0.55, PU1 - 0.55]) pilasterC(trim, f, u, 0.55, EW - 0.95, 0.62, 0.24);
    win(b, M, f, (PU0 + PU1) / 2, 3.4, 2.1, 5.4, { shape: 'arch', trim, sill: true, litShare: 0.20 });
    win(b, M, f, (PU0 + PU1) / 2, 10.2, 1.7, 3.2, { shape: 'arch', trim, sill: true, litShare: 0.20 });
    // Windows on the exposed end wall either side of the avant-corps
    const fEnd = face('z', s < 0 ? ZN : ZS, s);
    for (const u of [-7.95, 6.65]) {
      win(b, M, fEnd, u, 3.4, 1.9, 5.0, { shape: 'arch', trim, sill: true, litShare: 0.20 });
      win(b, M, fEnd, u, 10.3, 1.6, 3.0, { shape: 'arch', trim, sill: true, litShare: 0.20 });
    }
    for (const u of [-9.95, -5.55, 4.25, 8.65]) pilasterC(trim, fEnd, u, 0.55, EW - 0.95, 0.48, 0.20);
    const pzF = s < 0 ? z0 - 0.20 : z1 + 0.20; // 0.20 m proud of the avant-corps; the review ray at -20.37 is inside
    const pzB = s < 0 ? ZNO : ZSO;              // the back meets the hip roof eave
    const halfBase = (PU1 - PU0) / 2 + 0.28;
    const PUC = (PU0 + PU1) / 2;
    const halfBack = halfBase * (PED_TOP - EAVE) / (PED_TOP - PED_BASE);
    band(b, trim, f, PU0 - 0.28, PU1 + 0.28, PED_BASE - 0.30, 0.28, 0.30, SIDES | PY | NY);
    // A closed triangular prism: front and back faces, two solid rakes, and a sloped underside to the roof eave. The
    // back base sits on the slate soffit, so the pediment returns into the hip instead of ending as a floating panel.
    put(b, trim, { poly: [[PUC - halfBase, PED_BASE, pzF], [PUC + halfBase, PED_BASE, pzF], [PUC, PED_TOP, pzF]], n: [0, 0, s] });
    put(b, trim, { poly: [[PUC - halfBack, EAVE, pzB], [PUC + halfBack, EAVE, pzB], [PUC, PED_TOP, pzB]], n: [0, 0, -s] });
    put(b, trim, { poly: [[PUC - halfBase, PED_BASE, pzF], [PUC, PED_TOP, pzF], [PUC, PED_TOP, pzB], [PUC - halfBack, EAVE, pzB]], n: [-1, 0.3, 0] });
    put(b, trim, { poly: [[PUC + halfBase, PED_BASE, pzF], [PUC + halfBack, EAVE, pzB], [PUC, PED_TOP, pzB], [PUC, PED_TOP, pzF]], n: [1, 0.3, 0] });
    put(b, trim, { poly: [[PUC - halfBase, PED_BASE, pzF], [PUC + halfBase, PED_BASE, pzF], [PUC + halfBack, EAVE, pzB], [PUC - halfBack, EAVE, pzB]], n: [0, -1, s * 0.1] });
  }

  // Hipped slate roof: exact shared eave, ridge and hip vertices and closed soffits.
  const ridgeN = [RIDGE_X, RIDGE, -RZ], ridgeS = [RIDGE_X, RIDGE, RZ];
  roofSlope([XWO, EAVE, ZNO], [XWO, EAVE, ZSO], ridgeS, ridgeN);
  roofSlope([XEO, EAVE, ZSO], [XEO, EAVE, ZNO], ridgeN, ridgeS);
  roofTri([XWO, EAVE, ZNO], ridgeN, [XEO, EAVE, ZNO]);
  roofTri([XEO, EAVE, ZSO], ridgeS, [XWO, EAVE, ZSO]);
  // Downward eave soffits from the wall top to the overhang (no sky slivers under the roof). The x-side soffits stop
  // at ZN/ZS so the z-side soffits own the four corner squares (one surface per patch, no coplanar overlap).
  put(b, slate, { poly: [[XW, EAVE, ZN], [XW, EAVE, ZS], [XWO, EAVE, ZS], [XWO, EAVE, ZN]], n: [0, -1, 0] });
  put(b, slate, { poly: [[XEO, EAVE, ZS], [XEO, EAVE, ZN], [XE, EAVE, ZN], [XE, EAVE, ZS]], n: [0, -1, 0] });
  put(b, slate, { poly: [[XWO, EAVE, ZNO], [XEO, EAVE, ZNO], [XE, EAVE, ZN], [XW, EAVE, ZN]], n: [0, -1, 0] });
  put(b, slate, { poly: [[XEO, EAVE, ZSO], [XWO, EAVE, ZSO], [XW, EAVE, ZS], [XE, EAVE, ZS]], n: [0, -1, 0] });

  // West tower (OSM x -16.30..-10.30, z -4.50..+5.60): a wider entrance storey, an 8.0 m shaft to the 26.0 m belfry
  // cornice, a four-sided dark patinated-copper helm (M.slate) to 33.2 m, and the orb and cross to the lidar summit 36.0 m.
  put(b, wall, [TXE - TXW, TBASE, TZ1 - TZ0, XC, 0, TZC, SIDES & ~PX]);
  put(b, wall, [TXE - TXW, TEAVE - TBASE, TZ1S - TZ0S, XC, TBASE, TECS, SIDES & ~PX]);
  // The east face above the nave roof: the shaft's east face is hidden below it, so draw only the exposed 15–26 m run.
  put(b, wall, [0.10, TEAVE - EAVE, TZ1S - TZ0S, TXE - 0.05, EAVE, TECS, PX]);
  // Close the nave-wall slots beside the narrower shaft above the base (z TZ0..TZ0S and TZ1S..TZ1) and cap the exposed
  // shoulder tops; the shaft covers the middle of the base.
  put(b, wall, [0.6, EW - TBASE, TZ0S - TZ0, XW + 0.3, TBASE, (TZ0 + TZ0S) / 2, NX]);
  put(b, wall, [0.6, EW - TBASE, TZ1 - TZ1S, XW + 0.3, TBASE, (TZ1S + TZ1) / 2, NX]);
  put(b, wall, { poly: [[TXW, TBASE, TZ0], [TXE, TBASE, TZ0], [TXE, TBASE, TZ0S], [TXW, TBASE, TZ0S]], n: [0, 1, 0] });
  put(b, wall, { poly: [[TXW, TBASE, TZ1S], [TXE, TBASE, TZ1S], [TXE, TBASE, TZ1], [TXW, TBASE, TZ1]], n: [0, 1, 0] });
  // Base and belfry cornices, corner pilasters. The base plinth stops at the nave plinth's outer edge so the two top
  // strips meet edge-to-edge; the base cornice top sits 2 cm under the shoulder cap.
  for (const f of [face('x', TXW, -1), face('z', TZ0, -1), face('z', TZ1, 1)]) {
    const u0 = f.axis === 'x' ? TZ0 : TXW;
    const u1 = f.axis === 'x' ? TZ1 : XW - 0.12;
    band(b, stone, f, u0, u1, 0, 0.55, 0.10, SIDES | PY);
    band(b, trim, f, f.axis === 'x' ? TZ0 : TXW, f.axis === 'x' ? TZ1 : TXE, TBASE - 0.36, 0.34, 0.20, SIDES | PY | NY);
  }
  for (const f of [face('x', TXW, -1), face('z', TZ0S, -1), face('z', TZ1S, 1)]) {
    const u0 = f.axis === 'x' ? TZ0S : TXW, u1 = f.axis === 'x' ? TZ1S : TXE;
    band(b, trim, f, u0, u1, 24.90, 0.30, 0.16, SIDES | PY | NY);
    band(b, trim, f, u0, u1, TEAVE - 0.55, 0.53, 0.24, SIDES | PY | NY);
    for (const u of [u0 + 0.42, u1 - 0.42]) pilasterC(trim, f, u, TBASE, TEAVE - TBASE - 0.1, 0.55, 0.20);
  }
  const fTowW = face('x', TXW, -1);
  // Three portals on the west facade: the central one in the tower, the flanking ones in the nave wall
  panel(b, stone, fTowW, archOutline(2.80, 4.45), TZC, 0, 0.02);
  panel(b, wood, fTowW, archOutline(2.20, 3.95), TZC, 0, 0.05);
  band(b, stone, fTowW, TZC - 1.55, TZC + 1.55, 4.42, 0.28, 0.30, SIDES | PY);
  panel(b, stone, fTowW, rectOutline(2.30, 0.55), TZC, 4.85, 0.03);
  // Statues of Sts Peter and Paul on pedestals flanking the main portal (Augustyn Schöps, 1788)
  for (const s of [-1, 1]) {
    const z = TZC + s * 2.35;
    put(b, stone, [0.95, 1.35, 0.95, TXW - 0.49, 0, z, SIDES | PY]);
    statue(b, stone, TXW - 0.49, 1.35, z, 2.10);
  }
  // Granite entrance steps
  for (let k = 0; k < 3; k++) {
    const d = 0.45 - k * 0.12;
    put(b, stone, [d, 0.15, 4.60, TXW - d / 2 + 0.02, k * 0.15, TZC, SIDES | PY]);
  }
  // Tower windows: round-arched shaft window, oculus and four belfry louvres
  win(b, M, fTowW, TZC, 10.8, 2.15, 4.20, { shape: 'arch', trim, sill: true, litShare: 0.20 });
  panel(b, trim, fTowW, discOutline(1.02, 12), TZC, 16.85, 0.02);
  panel(b, M.glassLit, fTowW, discOutline(0.78, 12), TZC, 17.09, 0.045, 0.20);
  for (const [f, u] of [[fTowW, TZC], [face('z', TZ0S, -1), XC], [face('z', TZ1S, 1), XC]]) {
    panel(b, trim, f, archOutline(2.55, 5.15), u, 19.20, 0.02);
    panel(b, metal, f, archOutline(2.15, 4.80), u, 19.42, 0.045);
    for (const du of [-1.45, 0, 1.45]) put(b, trim, fbox(f, u + du, 0.13, 19.55, 4.05, 0.06, 0.12, SIDES | PY));
  }
  // Patinated-copper helm: a four-sided ogee stack over the rectangular shaft, each segment sharing its corners, with a closed
  // soffit over the shaft and a copper cap under the orb.
  const HSX = [3.20, 3.10, 2.92, 2.62, 2.20, 1.70, 1.15, 0.62, 0.12];
  const HSZ = [4.20, 4.05, 3.80, 3.42, 2.88, 2.22, 1.50, 0.80, 0.12];
  const HY = [26.00, 26.55, 27.20, 28.10, 29.10, 30.10, 31.10, 32.10, 33.20];
  const rectRing = (hx0, hz0, hx1, hz1, y0, y1, cap = false) => {
    const lo = [[XC - hx0, y0, TECS - hz0], [XC + hx0, y0, TECS - hz0], [XC + hx0, y0, TECS + hz0], [XC - hx0, y0, TECS + hz0]];
    const hi = [[XC - hx1, y1, TECS - hz1], [XC + hx1, y1, TECS - hz1], [XC + hx1, y1, TECS + hz1], [XC - hx1, y1, TECS + hz1]];
    const ns = [[0, 0.55, -1], [1, 0.55, 0], [0, 0.55, 1], [-1, 0.55, 0]];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      put(b, slate, { poly: [lo[i], lo[j], hi[j], hi[i]], n: ns[i] });
    }
    if (cap) put(b, slate, { poly: hi, n: [0, 1, 0] });
  };
  for (let i = 0; i < HSX.length - 1; i++) {
    rectRing(HSX[i], HSZ[i], HSX[i + 1], HSZ[i + 1], HY[i], HY[i + 1], i === HSX.length - 2);
  }
  // Downward soffit ring from the 6.0 × 8.0 m shaft top to the 6.4 × 8.4 m helm base
  for (let i = 0; i < 4; i++) {
    const a = [[-3.0, -4.0], [3.0, -4.0], [3.0, 4.0], [-3.0, 4.0]][i];
    const c = [[-3.0, -4.0], [3.0, -4.0], [3.0, 4.0], [-3.0, 4.0]][(i + 1) % 4];
    put(b, trim, { poly: [[XC + a[0], TEAVE, TECS + a[1]], [XC + a[0] * 1.0667, TEAVE, TECS + a[1] * 1.05], [XC + c[0] * 1.0667, TEAVE, TECS + c[1] * 1.05], [XC + c[0], TEAVE, TECS + c[1]]], n: [0, -1, 0] });
  }
  // Orb and cross to the 36.0 m summit. The vertical shaft is split at the bar (no two boxes sharing a face) and the
  // omitted shaft top/bottom faces sit under the bar, so the bar's faces are the only exposed surfaces there.
  put(b, bronze, { ring: [0.42, 0.16, 0.55, 8, XC, TTOP, TECS], cap: true });
  put(b, metal, [0.10, 1.20, 0.10, XC, TTOP + 0.35, TECS, SIDES]);
  put(b, metal, [0.95, 0.10, 0.10, XC, TTOP + 1.55, TECS, SIDES | PY | NY]);
  put(b, metal, [0.10, 1.15, 0.10, XC, TTOP + 1.65, TECS, SIDES | PY]);

  // East sacristy / avant-corps (OSM x 9.25..16.37, z -5.70..+5.40): two storeys to the 15.2 m eave, a hipped roof
  // rising to 19.8 m at the nave, and a triangular pediment on the east face.
  put(b, wall, [SEX - SWX, SEW, SZ1 - SZ0, (SWX + SEX) / 2, 0, SZC, SIDES & ~NX]);
  // Low stone base along the east facade
  for (const f of [face('x', SEX, 1), face('z', SZ0, -1), face('z', SZ1, 1)]) {
    const east = f.axis === 'x';
    // The plinth stops at the nave plinth's outer edge; the cornice and mid course can run the full side.
    band(b, stone, f, east ? SZ0 : XE + 0.12, east ? SZ1 : SEX, 0, 0.55, 0.10, SIDES | PY);
    band(b, trim, f, east ? SZ0 : SWX, east ? SZ1 : SEX, SEW - 0.38, 0.38, 0.16, SIDES | PY | NY);
    band(b, trim, f, east ? SZ0 : SWX, east ? SZ1 : SEX, 8.40, 0.22, 0.10, SIDES | PY);
  }
  // Hipped sacristy roof: ridge along x from the nave to x = 12.4 m, north and south slopes to the eaves and an east
  // hip; the west hip is hidden against the nave wall. No overhang, so the eave line is the block top.
  const SXW = SWX, SXE = SEX, SZN = SZ0, SZS = SZ1;
  const ridgeW = [SXW, SRIDGE, SZC], ridgeE = [12.40, SRIDGE, SZC];
  roofSlope([SXW, SEW, SZN], [SXE, SEW, SZN], ridgeE, ridgeW);
  roofSlope([SXE, SEW, SZS], [SXW, SEW, SZS], ridgeW, ridgeE);
  roofTri([SXE, SEW, SZS], [SXE, SEW, SZN], ridgeE);
  roofTri([SXW, SEW, SZN], [SXW, SEW, SZS], ridgeW);
  // Pediment on the east facade and the two-storey window rhythm
  const fSacE = face('x', SEX, 1);
  band(b, trim, fSacE, SZ0 - 0.28, SZ1 + 0.28, SEW - 3.10, 0.28, 0.26, SIDES | PY | NY);
  put(b, trim, { poly: [[SEX + 0.10, SEW - 2.85, SZ0 - 0.28], [SEX + 0.10, SEW - 2.85, SZ1 + 0.28], [SEX + 0.10, SEW, SZC]], n: [1, 0, 0] });
  for (const u of [-2.55, 2.55]) {
    win(b, M, fSacE, u, 2.55, 1.75, 4.40, { shape: 'arch', trim, sill: true, litShare: 0.20 });
    win(b, M, fSacE, u, 9.10, 1.55, 3.30, { shape: 'arch', trim, sill: true, litShare: 0.20 });
    pilasterC(trim, fSacE, u - 2.15, 0.55, SEW - 0.95, 0.50, 0.20);
    pilasterC(trim, fSacE, u + 2.15, 0.55, SEW - 0.95, 0.50, 0.20);
  }
  for (const f of [face('z', SZ0, -1), face('z', SZ1, 1)]) {
    win(b, M, f, 11.6, 2.55, 1.55, 4.20, { shape: 'arch', trim, sill: true, litShare: 0.20 });
    win(b, M, f, 13.7, 2.55, 1.35, 3.60, { shape: 'arch', trim, sill: true, litShare: 0.20 });
    win(b, M, f, 12.5, 9.10, 1.35, 3.10, { shape: 'arch', trim, sill: true, litShare: 0.20 });
  }

  // Long-facade windows: two tiers of round-arched openings in five bays, with the flanking west portals
  const fW = face('x', XW, -1), fE = face('x', XE, 1);
  const bays = spread(-16.8, 16.8, 5);
  for (const u of bays) {
    if (Math.abs(u - TZC) < 5.8) continue; // the tower occupies the centre of the west wall
    win(b, M, fW, u, 3.4, 2.0, 5.2, { shape: 'arch', trim, sill: true, litShare: 0.20 });
    win(b, M, fW, u, 10.3, 1.7, 3.2, { shape: 'arch', trim, sill: true, litShare: 0.20 });
  }
  for (const s of [-1, 1]) {
    const z = TZC + s * 6.55;
    panel(b, stone, fW, archOutline(2.05, 3.55), z, 0, 0.02);
    panel(b, wood, fW, archOutline(1.60, 3.10), z, 0, 0.05);
    band(b, stone, fW, z - 1.15, z + 1.15, 3.55, 0.24, 0.28, SIDES | PY);
  }
  for (const u of bays) {
    if (Math.abs(u) < 6.2) continue; // the sacristy occupies the centre of the east wall
    win(b, M, fE, u, 3.4, 2.0, 5.2, { shape: 'arch', trim, sill: true, litShare: 0.20 });
    win(b, M, fE, u, 10.3, 1.7, 3.2, { shape: 'arch', trim, sill: true, litShare: 0.20 });
  }
  // Pilaster pairs between the long-facade bays (the corner pair sits 0.10 m further out so its edge clears the end
  // bays' sills)
  for (const u of spread(-18.3, 18.3, 6)) {
    if (Math.abs(u - TZC) > 5.9) pilasterC(trim, fW, u, 0.55, EW - 0.95, 0.62, 0.24);
    if (Math.abs(u) > 6.3) pilasterC(trim, fE, u, 0.55, EW - 0.95, 0.62, 0.24);
  }

  emit(obj, b);

  // --- Tight OBB colliders: wall bands to the eaves, roofs in their own bands, tower/sacristy/porch and steps ---
  // Main hall, end avant-corps and pediments
  collider(colliders, XW, XE, ZN, ZS, EAVE);
  for (const s of [-1, 1]) collider(colliders, PU0, PU1, s < 0 ? -20.27 : ZS, s < 0 ? ZN : 20.27, EAVE);
  // The hipped roof bands follow the rendered eave/ridge/hip profile: at each band top y, the slate rectangle is
  // x XWO..XEO shrinking to RIDGE_X and z ZNO..ZSO shrinking to the ridge ends +-RZ.
  const ROOF_BANDS = 20;
  for (let k = 1; k <= ROOF_BANDS; k++) {
    const t = k / ROOF_BANDS;
    const y1 = EAVE + (RIDGE - EAVE) * t;
    const xw = XWO + (RIDGE_X - XWO) * t;
    const xe = XEO + (RIDGE_X - XEO) * t;
    const zh = ZSO + (RZ - ZSO) * t;
    colliders.push({ minX: xw, maxX: xe, minZ: -zh, maxZ: zh, minY: EAVE + (RIDGE - EAVE) * (k - 1) / ROOF_BANDS, maxY: y1 });
  }
  // End pediments: the solid prism tapers to the apex, so its collider bands shrink with the rendered triangle.
  const PED_BANDS = 8, PED_HALF = (PU1 - PU0) / 2 + 0.28, PED_C = (PU0 + PU1) / 2;
  for (const s of [-1, 1]) {
    const pzF = s < 0 ? -20.47 : 20.47, pzB = s < 0 ? ZNO : ZSO;
    for (let k = 1; k <= PED_BANDS; k++) {
      const half = PED_HALF * (1 - k / PED_BANDS);
      colliders.push({
        minX: PED_C - half, maxX: PED_C + half, minZ: Math.min(pzF, pzB), maxZ: Math.max(pzF, pzB),
        minY: PED_BASE + (PED_TOP - PED_BASE) * (k - 1) / PED_BANDS, maxY: PED_BASE + (PED_TOP - PED_BASE) * k / PED_BANDS
      });
    }
  }
  // Tower: wider base, shaft, helm bands and the cross
  collider(colliders, TXW, TXE, TZ0, TZ1, TBASE);
  collider(colliders, TXW, TXE, TZ0S, TZ1S, TEAVE);
  for (let i = 0; i < HSX.length - 1; i++) {
    colliders.push({ minX: XC - HSX[i], maxX: XC + HSX[i], minZ: TECS - HSZ[i], maxZ: TECS + HSZ[i], minY: HY[i], maxY: HY[i + 1] });
  }
  // Cross: the orb, the vertical shaft and the horizontal bar are separate volumes (no 1.1 m box through empty air).
  colliders.push({ minX: XC - 0.42, maxX: XC + 0.42, minZ: TECS - 0.42, maxZ: TECS + 0.42, minY: TTOP, maxY: TTOP + 0.55 });
  colliders.push({ minX: XC - 0.05, maxX: XC + 0.05, minZ: TECS - 0.05, maxZ: TECS + 0.05, minY: TTOP + 0.35, maxY: 36.0 });
  colliders.push({ minX: XC - 0.475, maxX: XC + 0.475, minZ: TECS - 0.05, maxZ: TECS + 0.05, minY: TTOP + 1.55, maxY: TTOP + 1.65 });
  // Entrance steps and statues
  for (let k = 0; k < 3; k++) {
    const d = 0.45 - k * 0.12;
    colliders.push({ minX: TXW - d, maxX: TXW, minZ: TZC - 2.30, maxZ: TZC + 2.30, minY: 0, maxY: 0.15 * (k + 1) });
  }
  for (const s of [-1, 1]) collider(colliders, TXW - 0.95, TXW, TZC + s * 2.35 - 0.48, TZC + s * 2.35 + 0.48, 3.45);
  // Sacristy walls, plinth lip, hipped roof bands and pediment
  collider(colliders, SWX, SEX, SZ0, SZ1, SEW);
  // Sacristy hip roof bands: x 9.2..16.3 shrinking to the ridge at 12.4, z +-5.2 shrinking to 0.
  const SAC_BANDS = 12;
  for (let k = 1; k <= SAC_BANDS; k++) {
    const t = k / SAC_BANDS;
    const xe = SEX + (12.40 - SEX) * t;
    const ze = 5.20 * (1 - t);
    colliders.push({
      minX: SWX, maxX: xe, minZ: -ze, maxZ: ze,
      minY: SEW + (SRIDGE - SEW) * (k - 1) / SAC_BANDS, maxY: SEW + (SRIDGE - SEW) * t
    });
  }

  const bb = new THREE.Box3().setFromObject(obj);
  const bc = bb.getCenter(new THREE.Vector3());
  fitToSite([obj], sSite, colliders, c0, { height: 36.0, horizontal: 1, offset: [bc.x, bc.z] });
  group.add(obj);
}

function buildKosciolMbBolesnej(group, colliders, M) {
  const sSite = site('Kościół Matki Boskiej Bolesnej');
  if (!sSite) return;
  const obj = new THREE.Group();
  const c0 = colliders.length;
  const b = parts(0.20);

  const wall = M.brick;
  const trim = M.sandstone;
  const plinth = M.clinker;
  const stone = M.stoneGrey;
  const copper = M.copper;
  const metal = M.darkMetal;
  const wood = M.wood;
  const white = M.plasterWhite;
  const bronze = M.bronze;
  const glass = M.glassLit;

  const roofQuad = (p0, p1, p2, p3) => {
    const n = newell([p0, p1, p2, p3]);
    put(b, copper, { poly: [p0, p1, p2, p3], n: n[1] < 0 ? [-n[0], -n[1], -n[2]] : n });
  };
  const panelN = (mat, poly, n, uv) => put(b, mat, { poly, n, uv });

  // Local frame (site `ang` -0.4672 rad): x runs west→east along the nave, z north→south. The OSM outline is
  // 49.4 × 27.3 m: a west tower projection at x -24.7..-19.3, a 22 m wide nave with side aisles to z ±11, shallow
  // north and south porches at x 2.2..9.4, and a rounded east apse (semicircle r 5.5 m) centred at x 19.5.
  const XW = -19.3, XN = 15.0, XCH = 19.5, XAE = 20.9;
  const ZN = -5.5, ZS = 5.5, ZO = 11.0;
  const EAVE = 15.0, RIDGE = 21.0, AISLE_EAVE = 8.8, AISLE_IN = 11.2, CH_RIDGE = 18.7;
  const AX = 19.5, AR = 5.5;
  const TXW = -24.7, TXE = -19.3, THZ = 5.6, TZC = 0;
  const TSX0 = -23.8, TSX1 = -19.2, TSZ = 3.2;
  const T_LOWER = 17.0, T_PINN = 22.8, T_SHAFT = 30.5, T_CLOCK = 33.5, T_OCT = 37.2;
  const SPIRE_BASE = T_OCT, SPIRE_TIP = BOLESNA.top;
  const TOWER_CX = (TSX0 + TSX1) / 2;
  const octPts = (r, y) => {
    const pts = [];
    for (let k = 0; k < 8; k++) {
      const a = Math.PI / 8 + k * Math.PI / 4;
      pts.push([TOWER_CX + r * Math.sin(a), y, r * Math.cos(a)]);
    }
    return pts;
  };

  // --- Nave central body and its steep gable roof -------------------------------------------------------------
  // The clerestory walls sit on the aisle roofs (11.2 m) and stop at the nave eave (15.0 m); the roof rises to the
  // 20.9 m ridge measured along the centre line.
  for (const s of [-1, 1]) {
    const f = face('z', s > 0 ? ZS : ZN, s);
    const z = s > 0 ? ZS - 0.2 : ZN + 0.2;
    put(b, wall, [XN - XW, EAVE - AISLE_IN, 0.4, (XW + XN) / 2, AISLE_IN, z, s > 0 ? PZ : NZ]);
    band(b, trim, f, XW, XN, EAVE - 0.38, 0.38, 0.12, (s > 0 ? PZ : NZ) | PY | NY);
    band(b, plinth, f, XW, XN, AISLE_IN, 0.35, 0.10, SIDES | PY);
  }
  // West gable above the tower base, and the east gable that steps down to the lower chancel roof.
  panelN(wall, [[XW, EAVE, ZN], [XW, EAVE, ZS], [XW, RIDGE, 0]], [-1, 0, 0]);
  panelN(wall, [[XN, RIDGE, 0], [XN, EAVE, ZS], [XN, EAVE, ZN]], [1, 0, 0]);
  roofQuad([XW, EAVE, ZS], [XN, EAVE, ZS], [XN, RIDGE, 0], [XW, RIDGE, 0]);
  roofQuad([XN, EAVE, ZN], [XW, EAVE, ZN], [XW, RIDGE, 0], [XN, RIDGE, 0]);

  // --- Chancel: a lower gable (18.7 m) between the nave and the apse -------------------------------------------
  for (const s of [-1, 1]) {
    const z = s > 0 ? ZS - 0.2 : ZN + 0.2;
    put(b, wall, [XCH - XN, EAVE - AISLE_IN, 0.4, (XN + XCH) / 2, AISLE_IN, z, s > 0 ? PZ : NZ]);
    band(b, trim, face('z', s > 0 ? ZS : ZN, s), XN, XCH, EAVE - 0.38, 0.38, 0.12, (s > 0 ? PZ : NZ) | PY | NY);
  }
  // East chancel end: a solid wall to the 15 m eave behind the apse, then the 15–18.7 m gable triangle. The old
  // ground-to-apex triangle left 0.1–1 m high slits beside the apse (shots 04/06) and the chancel wall boxes have no
  // +x end face, so a two-sided horizontal ray slipped through at z 5.45 and y 5/12 (review finding 1).
  panelN(wall, [[XCH, 0, ZN], [XCH, 0, ZS], [XCH, EAVE, ZS], [XCH, EAVE, ZN]], [1, 0, 0]);
  panelN(wall, [[XCH, EAVE, ZN], [XCH, EAVE, ZS], [XCH, CH_RIDGE, 0]], [1, 0, 0]);
  roofQuad([XN, EAVE, ZS], [XCH, EAVE, ZS], [XCH, CH_RIDGE, 0], [XN, CH_RIDGE, 0]);
  roofQuad([XCH, EAVE, ZN], [XN, EAVE, ZN], [XN, CH_RIDGE, 0], [XCH, CH_RIDGE, 0]);

  // --- Side aisles: lean-to roofs from the 8.8 m outer eave up to the clerestory at 11.2 m ----------------------
  for (const s of [-1, 1]) {
    const zo = s > 0 ? ZO : -ZO;
    const zc = s > 0 ? ZO - 0.2 : -ZO + 0.2;
    put(b, wall, [XAE - XW, AISLE_EAVE, 0.4, (XW + XAE) / 2, 0, zc, s > 0 ? PZ : NZ]);
    band(b, plinth, face('z', zo, s), XW, XAE, 0, 0.62, 0.12, (s > 0 ? PZ : NZ) | PY);
    band(b, trim, face('z', zo, s), XW, XAE, AISLE_EAVE - 0.42, 0.42, 0.10, (s > 0 ? PZ : NZ) | PY | NY);
    // Lean-to roof; the outer edge meets the wall top exactly (no soffit gap).
    if (s > 0) roofQuad([XW, AISLE_EAVE, ZO], [XAE, AISLE_EAVE, ZO], [XAE, AISLE_IN, ZS], [XW, AISLE_IN, ZS]);
    else roofQuad([XAE, AISLE_EAVE, -ZO], [XW, AISLE_EAVE, -ZO], [XW, AISLE_IN, ZN], [XAE, AISLE_IN, ZN]);
    // West and east aisle gables close the roof ends. At the east (XAE) the base runs 0.2 m inside the chancel
    // line so the end wall overlaps the enlarged apse drum instead of leaving the 0.1 m vertical slit of finding 1.
    for (const [x, sx] of [[XW, -1], [XAE, 1]]) {
      if (x === XAE) {
        panelN(wall, s > 0
          ? [[x, AISLE_EAVE, ZS - 0.2], [x, AISLE_EAVE, ZO], [x, AISLE_IN, ZS]]
          : [[x, AISLE_EAVE, -ZO], [x, AISLE_EAVE, -(ZS - 0.2)], [x, AISLE_IN, -ZS]], [sx, 0, 0]);
      } else {
        panelN(wall, s > 0
          ? [[x, AISLE_EAVE, ZS], [x, AISLE_EAVE, ZO], [x, AISLE_IN, ZS]]
          : [[x, AISLE_EAVE, -ZO], [x, AISLE_EAVE, ZN], [x, AISLE_IN, ZN]], [sx, 0, 0]);
      }
    }
  }
  // Aisle west/east end walls below the gables (the east one reaches 0.2 m into the apse drum)
  for (const x of [XW, XAE]) {
    for (const s of [-1, 1]) {
      const zi = x === XAE ? ZS - 0.2 : ZS;
      put(b, wall, [0.4, AISLE_EAVE, ZO - zi, x + (x < 0 ? 0.2 : -0.2), 0, s * (zi + ZO) / 2, PX | NX | PY]);
    }
  }

  // --- Rounded east apse: a semicircular drum and a copper half-cone, apex 18.7 m --------------------------------
  put(b, wall, { ring: [AR, AR, AISLE_IN, 12, AX, 0, 0], a0: 0, sweep: Math.PI });
  put(b, wall, { ring: [AR + 0.05, AR + 0.05, 0.7, 12, AX, 0, 0], a0: 0, sweep: Math.PI });
  put(b, trim, { ring: [AR + 0.10, AR + 0.10, 0.38, 12, AX, AISLE_IN - 0.38, 0], a0: 0, sweep: Math.PI });
  put(b, copper, { ring: [AR + 0.10, 0, CH_RIDGE - AISLE_IN, 12, AX, AISLE_IN, 0], a0: 0, sweep: Math.PI });
  // Apse windows and the apex cross
  for (const a of [Math.PI / 6, Math.PI / 3, Math.PI / 2, 2 * Math.PI / 3, 5 * Math.PI / 6]) {
    win(b, M, rface(AX, 0, AR, a), 0, 3.4, 1.55, 4.2, { shape: 'arch', trim, sill: true, litShare: 0.20 });
  }
  put(b, metal, [0.09, 0.65, 0.09, AX, CH_RIDGE - 0.2, 0, SIDES]);
  put(b, metal, [0.62, 0.09, 0.09, AX, CH_RIDGE + 0.45, 0, SIDES | PY | NY]);
  put(b, metal, [0.09, 0.26, 0.09, AX, CH_RIDGE + 0.54, 0, SIDES]);

  // --- West tower: broad 17 m lower stage, four pinnacles, square clock/belfry shaft ------------------------------
  put(b, wall, [TXE - TXW, T_LOWER, 2 * THZ, (TXW + TXE) / 2, 0, TZC, SIDES & ~PX]);
  put(b, stone, [TXE - TXW + 0.2, 0.16, 2 * THZ + 0.2, (TXW + TXE) / 2, T_LOWER, TZC, NX | PZ | NZ | PY]);
  // Plinth and cornice on the three exposed sides
  for (const f of [face('x', TXW, -1), face('z', -THZ, -1), face('z', THZ, 1)]) {
    const u0 = f.axis === 'x' ? -THZ : TXW;
    const u1 = f.axis === 'x' ? THZ : TXE;
    band(b, plinth, f, u0, u1, 0, 0.85, 0.14, (f.axis === 'x' ? (f.s > 0 ? PX : NX) : (f.s > 0 ? PZ : NZ)) | PY);
    band(b, trim, f, u0, u1, T_LOWER - 0.55, 0.55, 0.18, (f.axis === 'x' ? (f.s > 0 ? PX : NX) : (f.s > 0 ? PZ : NZ)) | PY | NY);
  }
  // No west front gable screen: the real tower steps back from the 17 m lower-stage cornice to the shaft (photo 02).
  // The old 0.35 m screen and its sandstone rake read as a pale diagonal strip crossing the tower face (shot 03), so
  // both were removed along with the six screen collider bands.
  // Four corner pinnacles
  for (const px of [TXW + 0.45, TXE - 0.45]) {
    for (const pz of [-THZ + 0.45, THZ - 0.45]) {
      put(b, wall, [0.9, 4.6, 0.9, px, T_LOWER, pz, SIDES]);
      frustum(b, stone, 0.95, 0.95, 0, 0, 1.2, px, T_LOWER + 4.6, pz);
    }
  }
  // Square shaft: belfry 17–30.5 m, clock stage 30.5–33.5 m
  put(b, wall, [TSX1 - TSX0, T_SHAFT - T_LOWER, 2 * TSZ, TOWER_CX, T_LOWER, 0, SIDES]);
  band(b, trim, face('x', TSX0, -1), -TSZ, TSZ, T_SHAFT - 0.5, 0.5, 0.16, NX | PY | NY);
  band(b, trim, face('x', TSX0, -1), -TSZ, TSZ, T_LOWER + 5.2, 0.28, 0.12, NX | PY);
  band(b, trim, face('x', TSX0, -1), -TSZ, TSZ, T_LOWER + 5.5, 0.22, 0.10, NX | PY);
  put(b, wall, [TSX1 - TSX0, T_CLOCK - T_SHAFT, 2 * TSZ, TOWER_CX, T_SHAFT, 0, SIDES]);
  band(b, trim, face('x', TSX0, -1), -TSZ, TSZ, T_CLOCK - 0.39, 0.35, 0.16, NX | PY | NY);
  // Belfry louvres (two tall round-arched dark openings on the west, south and north faces) and the clocks.
  for (const f of [face('x', TSX0, -1), face('z', -TSZ, -1), face('z', TSZ, 1)]) {
    const uc = f.axis === 'x' ? 0 : TOWER_CX;
    for (const du of [-1.15, 1.15]) {
      panel(b, trim, f, archOutline(2.0, 4.4), uc + du, T_LOWER + 6.4, 0.015);
      panel(b, metal, f, archOutline(1.6, 4.05), uc + du, T_LOWER + 6.55, 0.04);
    }
  }
  for (const f of [face('x', TSX0, -1), face('z', -TSZ, -1), face('z', TSZ, 1)]) {
    const uc = f.axis === 'x' ? 0 : TOWER_CX;
    // discOutline is base-anchored (its centre is r above v), so the 1.0 m disc must start at T_SHAFT + 0.35:
    // the old v = T_SHAFT + 1.35 put the centre at 32.85 m and the top at 33.85 m, 0.35 m above the 33.5 m stage,
    // so the 33.11 m cornice and the octagon soffit cut it into a "D" (shots 03/05). The disc now spans
    // 30.85–32.85 m: 0.35 m above the 30.50 m lower band and 0.26 m below the 33.11 m cornice, 0.65 m clear of
    // the octagon, so it reads as a whole circle with its hands from the street and from the drone views.
    panel(b, white, f, discOutline(1.0, 12), uc, T_SHAFT + 0.35, 0.03);
    panel(b, metal, f, rectOutline(0.10, 0.62), uc, T_SHAFT + 1.45, 0.06);
    panel(b, metal, f, [[-0.42, 0], [0.0, 0.09], [0.0, 0.2], [-0.42, 0.11]], uc, T_SHAFT + 1.75, 0.08);
  }
  // Octagonal belfry (33.5–37.2 m), eight arched openings and a copper cap ring
  put(b, wall, { ring: [3.15, 3.0, T_OCT - T_CLOCK, 8, TOWER_CX, T_CLOCK, 0], a0: Math.PI / 8 });
  put(b, trim, { ring: [3.30, 3.30, 0.30, 8, TOWER_CX, T_OCT - 0.30, 0], a0: Math.PI / 8 });
  // Close the octagon underside and the square clock-stage top 5 cm below it (a corbelled transition, not a hole);
  // the 2.95 m deck left a 0.05 m annulus open to the hollow shaft in the drone views (finding 2). The top deck now
  // reaches the trim's outer radius 3.30 m as one surface.
  put(b, stone, { poly: octPts(3.15, T_CLOCK), n: [0, -1, 0] });
  put(b, stone, { poly: [
    [TOWER_CX - (TSX1 - TSX0) / 2, T_CLOCK - 0.10, -TSZ], [TOWER_CX + (TSX1 - TSX0) / 2, T_CLOCK - 0.10, -TSZ],
    [TOWER_CX + (TSX1 - TSX0) / 2, T_CLOCK - 0.10, TSZ], [TOWER_CX - (TSX1 - TSX0) / 2, T_CLOCK - 0.10, TSZ]
  ], n: [0, 1, 0] });
  put(b, stone, { poly: octPts(3.30, T_OCT), n: [0, 1, 0] });
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4;
    const f = rface(TOWER_CX, 0, 3.02, a);
    panel(b, metal, f, archOutline(1.45, 2.55), 0, T_CLOCK + 0.55, 0.03);
    panel(b, trim, f, archOutline(1.85, 2.80), 0, T_CLOCK + 0.40, 0.015);
  }
  // Openwork steel spire: 24 narrow tapering face strips with five bracing rings, orb and cross to 48.8 m.
  const APEX_Y = SPIRE_TIP - 0.7;
  const ribR = (y) => 2.95 * (APEX_Y - y) / (APEX_Y - SPIRE_BASE);
  for (let k = 0; k < 24; k++) {
    const a = k * Math.PI / 12;
    const r = 2.95, w = k % 2 ? 0.22 : 0.32;
    const p = (da, y) => [TOWER_CX + r * Math.sin(a + da), y, r * Math.cos(a + da)];
    const tip = [TOWER_CX, APEX_Y, 0];
    panelN(metal, [p(-w / r, SPIRE_BASE), p(w / r, SPIRE_BASE), tip], [Math.sin(a), 0.55, Math.cos(a)]);
  }
  // The bracing rings sit on the rib lines, not at hand-picked radii inside them (finding 2): at the first brace the
  // rib is 2.38 m from the axis while the old ring stopped at 2.30 m, so the braces floated free of the cage.
  for (const y of [SPIRE_BASE + 1.8, SPIRE_BASE + 3.6, SPIRE_BASE + 5.4, SPIRE_BASE + 7.2, SPIRE_BASE + 8.6]) {
    const r = Math.max(0.12, ribR(y));
    put(b, metal, { ring: [r, r, 0.08, 12, TOWER_CX, y, 0], a0: Math.PI / 12 });
  }
  put(b, bronze, { ring: [0.26, 0.16, 0.3, 8, TOWER_CX, SPIRE_TIP - 0.72, 0], cap: true });
  put(b, metal, [0.07, 0.37, 0.07, TOWER_CX, SPIRE_TIP - 0.44, 0, SIDES]);
  put(b, metal, [0.34, 0.07, 0.07, TOWER_CX, SPIRE_TIP - 0.07, 0, SIDES | PY | NY]);

  // --- Ridge turret (sygnaturka) at x 5.5: 28.2 m summit measured on the 2024 lidar ----------------------------
  const SYX = 5.5;
  put(b, wall, [1.9, RIDGE + 3.1 - (RIDGE - 1.4), 1.9, SYX, RIDGE - 1.4, 0, SIDES]);
  put(b, trim, [2.15, 0.22, 2.15, SYX, RIDGE + 3.1, 0, SIDES | PY]);
  for (const f of [face('x', SYX - 0.95, -1), face('x', SYX + 0.95, 1), face('z', -0.95, -1), face('z', 0.95, 1)]) {
    const u = f.axis === 'x' ? 0 : SYX;
    panel(b, metal, f, archOutline(1.1, 2.1), u, RIDGE + 0.25, 0.03);
  }
  put(b, copper, { ring: [1.28, 0, 3.1, 8, SYX, RIDGE + 3.32, 0], a0: Math.PI / 8 });
  put(b, metal, [0.07, 0.78, 0.07, SYX, RIDGE + 6.35, 0, SIDES]);
  put(b, metal, [0.34, 0.07, 0.07, SYX, RIDGE + 7.13, 0, SIDES | PY | NY]);

  // --- North and south porches: shallow 2.6 m projections with tall frontispiece gables --------------------------
  for (const s of [-1, 1]) {
    const z0 = s > 0 ? ZO : -13.6, z1 = s > 0 ? 13.6 : -ZO;
    const zc = (z0 + z1) / 2;
    put(b, wall, [7.2, 11.0, 2.25, 5.8, 0, s > 0 ? (ZO + 13.25) / 2 : -(ZO + 13.25) / 2, PX | NX]);
    put(b, copper, [7.35, 0.18, 2.4, 5.8, 11.0, s > 0 ? (ZO + 13.25) / 2 : -(ZO + 13.25) / 2, SIDES | PY]);
    // Frontispiece screen: 0.35 m thick, 11.0 m to the 15.5 m apex.
    const zf = s * 13.6, zb = s * 13.25;
    panelN(wall, [[2.2, 0, zf], [9.4, 0, zf], [9.4, 11.0, zf], [2.2, 11.0, zf]], [0, 0, s]);
    panelN(wall, [[2.2, 0, zb], [2.2, 11.0, zb], [9.4, 11.0, zb], [9.4, 0, zb]], [0, 0, -s]);
    panelN(wall, [[2.2, 11.0, zf], [9.4, 11.0, zf], [5.8, 15.5, zf]], [0, 0, s]);
    panelN(wall, [[5.8, 15.5, zb], [9.4, 11.0, zb], [2.2, 11.0, zb]], [0, 0, -s]);
    panelN(trim, [[2.2, 11.0, zf], [5.8, 15.5, zf], [5.8, 15.5, zb], [2.2, 11.0, zb]], [-1, 0.4, 0]);
    panelN(trim, [[9.4, 11.0, zf], [9.4, 11.0, zb], [5.8, 15.5, zb], [5.8, 15.5, zf]], [1, 0.4, 0]);
    // Rose window, portal and cross on the frontispiece
    const f = face('z', zf, s);
    panel(b, trim, f, discOutline(1.55, 12), 5.8, 7.6, 0.02);
    panel(b, glass, f, discOutline(1.25, 12), 5.8, 7.85, 0.05, 0.20);
    panel(b, trim, f, archOutline(2.9, 4.2), 5.8, 0, 0.02);
    panel(b, wood, f, archOutline(2.35, 3.8), 5.8, 0, 0.055);
    band(b, stone, f, 4.4, 7.2, 4.15, 0.22, 0.28, SIDES | PY);
    put(b, metal, [0.07, 0.22, 0.07, 5.8, 15.5, s * 13.58, SIDES]);
    put(b, metal, [0.34, 0.07, 0.07, 5.8, 15.72, s * 13.58, SIDES | PY | NY]);
    put(b, metal, [0.07, 0.33, 0.07, 5.8, 15.79, s * 13.58, SIDES]);
  }

  // --- Main west portal, tower window, statues, steps ----------------------------------------------------------
  const fW = face('x', TXW, -1);
  panel(b, trim, fW, archOutline(3.7, 5.5, 8), 0, 0, 0.03);
  panel(b, wood, fW, archOutline(3.05, 4.9, 8), 0, 0, 0.06);
  band(b, stone, fW, -1.95, 1.95, 4.85, 0.30, 0.30, SIDES | PY);
  // Gabled portal hood
  panelN(wall, [[TXW - 0.45, 5.4, -2.25], [TXW - 0.45, 8.0, 0], [TXW - 0.45, 5.4, 2.25]], [-1, 0, 0]);
  panelN(wall, [[TXW, 5.4, 2.25], [TXW - 0.45, 8.0, 0], [TXW - 0.45, 5.4, -2.25], [TXW, 5.4, -2.25]], [0, 0.6, 0]);
  put(b, metal, [0.07, 0.25, 0.07, TXW - 0.45, 8.0, 0, SIDES]);
  put(b, metal, [0.34, 0.07, 0.07, TXW - 0.45, 8.25, 0, SIDES | PY | NY]);
  put(b, metal, [0.07, 0.23, 0.07, TXW - 0.45, 8.32, 0, SIDES]);
  // Three-light tower window and a cross in front of it
  win(b, M, fW, 0, 8.6, 3.15, 5.5, { shape: 'arch', trim, sill: true, litShare: 0.20 });
  for (const du of [-0.82, 0.82]) put(b, trim, fbox(fW, du, 0.16, 8.85, 3.6, 0.07, 0.1, SIDES | PY));
  put(b, metal, [0.07, 0.65, 0.07, TXW - 0.18, 10.0, 0, SIDES]);
  put(b, metal, [0.5, 0.07, 0.07, TXW - 0.18, 10.65, 0, SIDES | PY | NY]);
  put(b, metal, [0.07, 0.13, 0.07, TXW - 0.18, 10.72, 0, SIDES]);
  // Granite steps
  for (let k = 0; k < 3; k++) {
    const d = 0.5 - k * 0.14;
    put(b, stone, [d, 0.16, 3.8, TXW - d / 2 + 0.02, k * 0.16, 0, SIDES | PY]);
  }
  // Sts Peter and Paul on brick pedestals at the west aisle fronts
  for (const s of [-1, 1]) {
    put(b, wall, [1.35, 2.4, 1.35, -20.15, 0, s * 7.8, SIDES | PY]);
    put(b, stone, [1.55, 0.18, 1.55, -20.15, 2.4, s * 7.8, SIDES | PY]);
    statue(b, trim, -20.15, 2.58, s * 7.8, 1.9);
  }

  // --- Aisle and clerestory windows, pilasters and arcaded bands ------------------------------------------------
  const aisleBays = [-16.6, -11.6, -6.6, -1.6, 12.6, 16.6];
  const clereBays = [-16.6, -11.6, -6.6, -1.6, 3.4, 8.4, 13.4];
  for (const s of [-1, 1]) {
    const fOut = face('z', s * ZO, s);
    const fCl = face('z', s * ZS, s);
    for (const u of aisleBays) {
      win(b, M, fOut, u, 3.5, 1.95, 4.55, { shape: 'arch', trim, sill: true, litShare: 0.20 });
    }
    for (const u of clereBays) {
      win(b, M, fCl, u, 12.0, 1.15, 1.95, { shape: 'arch', trim, sill: true, litShare: 0.20 });
    }
    for (const u of [-19.0, -14.1, -9.1, -4.1, 0.6, 10.8, 14.6, 19.2]) {
      put(b, wall, fbox(fOut, u, 0.62, 0.62, AISLE_EAVE - 0.42 - 0.62, 0.14, 0.28, SIDES));
    }
    // Arcaded frieze as a lighter dentil course under the eaves
    band(b, trim, fOut, XW, XAE, AISLE_EAVE - 0.42, 0.24, 0.06, SIDES | PY);
  }
  // West and east aisle-front windows
  for (const x of [XW, XAE]) {
    const f = face('x', x, x < 0 ? -1 : 1);
    for (const u of [-8.25, 8.25]) {
      win(b, M, f, u, 3.5, 1.75, 4.3, { shape: 'arch', trim, sill: true, litShare: 0.20 });
    }
  }

  emit(obj, b);

  // --- Tight OBB colliders: walls to the eaves, roofs in their own bands, tower/apse/porches ---------------------
  // Nave central body and its 15–21 m roof bands
  collider(colliders, XW, XN, ZN, ZS, EAVE);
  for (let k = 1; k <= 10; k++) {
    const t = k / 10;
    colliders.push({ minX: XW, maxX: XN, minZ: -ZS * (1 - t), maxZ: ZS * (1 - t), minY: EAVE + (RIDGE - EAVE) * (k - 1) / 10, maxY: EAVE + (RIDGE - EAVE) * t });
  }
  // Chancel and its 15–18.7 m roof bands
  collider(colliders, XN, XCH, ZN, ZS, EAVE);
  for (let k = 1; k <= 8; k++) {
    const t = k / 8;
    colliders.push({ minX: XN, maxX: XCH, minZ: -ZS * (1 - t), maxZ: ZS * (1 - t), minY: EAVE + (CH_RIDGE - EAVE) * (k - 1) / 8, maxY: EAVE + (CH_RIDGE - EAVE) * t });
  }
  // Side aisles and lean-to roof bands. The bands narrow uphill: each step covers the z range whose visible roof
  // lies between its two heights, so a walker above the 8.887 m roof at z 10.8 is free (finding 3; the old bands
  // widened uphill and blocked y = 10.0 there).
  for (const s of [-1, 1]) {
    const z0 = s > 0 ? ZS : -ZO, z1 = s > 0 ? ZO : -ZS;
    collider(colliders, XW, XAE, Math.min(z0, z1), Math.max(z0, z1), AISLE_EAVE);
    for (let k = 1; k <= 6; k++) {
      const y0 = AISLE_EAVE + (AISLE_IN - AISLE_EAVE) * (k - 1) / 6;
      const y1 = AISLE_EAVE + (AISLE_IN - AISLE_EAVE) * k / 6;
      const zOut = ZO - (ZO - ZS) * (y0 - AISLE_EAVE) / (AISLE_IN - AISLE_EAVE);
      const zIn = ZO - (ZO - ZS) * (y1 - AISLE_EAVE) / (AISLE_IN - AISLE_EAVE);
      colliders.push({ minX: XW, maxX: XAE, minZ: s > 0 ? zIn : -zOut, maxZ: s > 0 ? zOut : -zIn, minY: y0, maxY: y1 });
    }
  }
  // East apse drum: the 12 rendered facet planes are added as exact OBBs after fitToSite, three interior masses
  // keep the half-cylinder solid, and the cone is banded out after fitToSite (see below).
  // The interior is solid too: three nested boxes approximate the half-cylinder without blocking the outside corners.
  colliders.push({ minX: AX, maxX: AX + 4.8, minZ: -2.0, maxZ: 2.0, minY: 0, maxY: AISLE_IN });
  colliders.push({ minX: AX, maxX: AX + 3.5, minZ: -4.0, maxZ: 4.0, minY: 0, maxY: AISLE_IN });
  colliders.push({ minX: AX, maxX: AX + 1.5, minZ: -AR, maxZ: AR, minY: 0, maxY: AISLE_IN });
  // West tower: lower stage, pinnacles, shaft, clock, octagon, spire and cross
  collider(colliders, TXW, TXE, -THZ, THZ, T_LOWER);
  for (const px of [TXW + 0.45, TXE - 0.45]) {
    for (const pz of [-THZ + 0.45, THZ - 0.45]) {
      colliders.push({ minX: px - 0.5, maxX: px + 0.5, minZ: pz - 0.5, maxZ: pz + 0.5, minY: T_LOWER, maxY: T_PINN });
    }
  }
  collider(colliders, TSX0, TSX1, -TSZ, TSZ, T_OCT);
  for (let k = 1; k <= 6; k++) {
    const y0 = T_OCT + (APEX_Y - T_OCT) * (k - 1) / 6;
    const y1 = T_OCT + (APEX_Y - T_OCT) * k / 6;
    const r = Math.max(0.12, ribR(y0) + 0.05);
    colliders.push({ minX: TOWER_CX - r, maxX: TOWER_CX + r, minZ: -r, maxZ: r, minY: y0, maxY: y1 });
  }
  colliders.push({ minX: TOWER_CX - 0.3, maxX: TOWER_CX + 0.3, minZ: -0.3, maxZ: 0.3, minY: SPIRE_TIP - 0.8, maxY: SPIRE_TIP });
  // Ridge turret
  colliders.push({ minX: SYX - 1.0, maxX: SYX + 1.0, minZ: -1.0, maxZ: 1.0, minY: RIDGE - 1.4, maxY: RIDGE + 3.2 });
  for (let k = 1; k <= 5; k++) {
    const t = k / 5, r = 1.3 * (1 - t);
    colliders.push({ minX: SYX - r, maxX: SYX + r, minZ: -r, maxZ: r, minY: RIDGE + 3.2 + 3.15 * (k - 1) / 5, maxY: RIDGE + 3.2 + 3.15 * t });
  }
  // The ridge-turret cross above the copper cone (27.30–28.20 m) was uncollided (finding 5).
  colliders.push({ minX: SYX - 0.18, maxX: SYX + 0.18, minZ: -0.1, maxZ: 0.1, minY: RIDGE + 6.3, maxY: RIDGE + 7.2 });
  // Porches: the low body, the 0.35 m frontispiece screen below its 11 m gable base and the tapered rake bands
  for (const s of [-1, 1]) {
    colliders.push({ minX: 2.2, maxX: 9.4, minZ: s > 0 ? ZO : -13.25, maxZ: s > 0 ? 13.25 : -ZO, minY: 0, maxY: 11.2 });
    colliders.push({ minX: 2.2, maxX: 9.4, minZ: s > 0 ? 13.25 : -13.6, maxZ: s > 0 ? 13.6 : -13.25, minY: 0, maxY: 11.0 });
    for (let k = 1; k <= 4; k++) {
      const y0 = 11.0 + 4.5 * (k - 1) / 4;
      const hw = 3.6 * (15.5 - y0) / 4.5;
      colliders.push({ minX: 5.8 - hw, maxX: 5.8 + hw, minZ: s > 0 ? 13.25 : -13.6, maxZ: s > 0 ? 13.6 : -13.25, minY: y0, maxY: 11.0 + 4.5 * k / 4 });
    }
  }
  // Entrance steps and the two statue pedestals
  for (let k = 0; k < 3; k++) {
    const d = 0.5 - k * 0.14;
    colliders.push({ minX: TXW - d, maxX: TXW, minZ: -1.9, maxZ: 1.9, minY: 0, maxY: 0.16 * (k + 1) });
  }
  for (const s of [-1, 1]) colliders.push({ minX: -20.825, maxX: -19.475, minZ: s * 7.8 - 0.78, maxZ: s * 7.8 + 0.78, minY: 0, maxY: 4.5 });

  const bb = new THREE.Box3().setFromObject(obj);
  const bc = bb.getCenter(new THREE.Vector3());
  fitToSite([obj], sSite, colliders, c0, { height: BOLESNA.top, horizontal: 1, offset: [bc.x, bc.z] });
  // The apse drum is a 12-facet polygon. Add each rendered facet as an exact OBB (outer face on the facet plane,
  // corners on its vertices) and band the round cone with circles; the old six sectors covered the southern half
  // circle and left the visible eastern arc free (review finding 4, e.g. (23.531, -4.031) at y 0.5).
  const ap = AR * Math.cos(Math.PI / 12);
  const halfChord = AR * Math.sin(Math.PI / 12);
  for (let k = 0; k < 12; k++) {
    const am = (k + 0.5) * Math.PI / 12;
    pushLocalObb(colliders, sSite, AX + (ap - 0.3) * Math.sin(am), (ap - 0.3) * Math.cos(am), halfChord, 0.3, am, 0, AISLE_IN);
  }
  const csA = Math.cos(sSite.ang || 0), snA = Math.sin(sSite.ang || 0);
  const axW = sSite.x + AX * csA, azW = sSite.z - AX * snA;
  for (let k = 1; k <= 8; k++) {
    const r = (AR + 0.10) * (1 - (k - 0.5) / 8);
    colliders.push({
      minX: axW - r, maxX: axW + r, minZ: azW - r, maxZ: azW + r,
      minY: AISLE_IN + (CH_RIDGE - AISLE_IN) * (k - 1) / 8,
      maxY: AISLE_IN + (CH_RIDGE - AISLE_IN) * k / 8,
      circle: { cx: axW, cz: azW, r }
    });
  }
  group.add(obj);
}

function buildHistoricLandmarks({ group, colliders, entranceClearances, M }) {
  _litPaneId = 0;
  _currentLitMat = M.glassLit;
  buildRaczynski(group, colliders, M);
  buildDzialynski(group, colliders, M);
  buildBazar(group, colliders, M);
  buildMuzeum(group, colliders, M);
  buildTeatrPolski(group, colliders, M);
  buildMaius(group, colliders, M);
  buildBernardyni(group, colliders, M);
  buildFranciszkanie(group, colliders, M);
  buildNmp(group, colliders, M);
  buildWojciech(group, colliders, M);
  buildBozeCialo(group, colliders, M);
  buildZbawiciel(group, colliders, M);
  buildSwMarcin(group, colliders, M);
  buildNowaSynagoga(group, colliders, M);
  buildSwJozef(group, colliders, M);
  buildPalacArcybiskupi(group, colliders, M, entranceClearances);
  buildPsalteria(group, colliders, M);
  buildPalmiarnia(group, colliders, M);
  buildKosciolSwMalgorzaty(group, colliders, M);
  buildKosciolWszystkichSwietych(group, colliders, M);
  buildKosciolSwJanaJerozolimskiego(group, colliders, M);
  buildKosciolMbBolesnej(group, colliders, M);
}

export { buildHistoricLandmarks };
