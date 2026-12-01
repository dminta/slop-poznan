import * as THREE from 'three/webgpu';
import { Fn, float, color, uniform, mod, fract, step, smoothstep, mix, uv, texture, attribute, vec2, floor, sin, positionWorld } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SIGNAL_SITES, SIGNAL_PLANS, updateSignal, JUNCTIONS, blockAt, isBlockAt, tramSurfaceClearance, BLOCKS, nearestRoads, roadClearance, LANDMARK_SITES, createTreeWallChecker, OSM_TREES, isWater, createPolygonIndex, pointInPolyIndexed, TEATR_POLSKI_PROMENADE, TEATR_POLSKI_SITE, TEATR_POLSKI_GARDEN_TREES } from './city-config.js';
import { buildRoadNetwork, CROSSWALK, CROSSWALK_REACH, STOP_SETBACK } from './road-network.js';
import { cityUniforms, createTreeGrateMaterial } from './tsl-materials.js';
import { createTreeField, SPECIES_CROWN_R } from './trees.js';
import { pavedPlazaRects, parkTreeSites, parkLampSites, clearOfRails } from './city-grid.js';
import { satelliteClearance } from './satellite-sites.js';

// js/street-details.js
// Poznań street furniture, instanced (docs/world.md "New kind of street furniture"):
// - S-1 three-aspect signal heads on poles at each corner of the signalised junctions (city-config.js SIGNAL_SITES),
//   facing the traffic arriving over each arm, with red / green figure pedestrian heads facing across it
// - street name plates on the corner buildings of those junctions
// - LED bent-mast streetlights along the curbs (tall on main streets, lower on side streets), historic gas lanterns
//   in the Old Town and on Ostrów Tumski
// - tall red hydrants, Poczta Polska post boxes, parking machines and bollards along the curbs; press and flower
//   kiosks and advertising columns (słupy ogłoszeniowe) where the sidewalk is wide
// - park and street trees, and the pooled street lights that follow the camera
// Every prop but the trees is an obstacle footprint (lanes and walkers keep clear) and a player collider; the trees'
// trunks are player colliders only.

// Pedestrian head faces: a standing figure in the top cell, a walking one in the bottom, white on black (a mask)
function createPedestrianFigureTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 128, 256);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  ctx.lineWidth = 13;
  const limb = (x0, y0, x1, y1) => {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  };
  const head = (x, y) => {
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.fill();
  };
  // standing
  head(64, 22);
  ctx.fillRect(51, 37, 26, 46);
  limb(47, 44, 44, 80);
  limb(81, 44, 84, 80);
  limb(57, 84, 57, 118);
  limb(71, 84, 71, 118);
  // walking
  head(68, 150);
  limb(66, 166, 61, 204);
  limb(65, 172, 47, 194);
  limb(65, 172, 84, 189);
  limb(61, 204, 44, 242);
  limb(61, 204, 82, 240);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Street name plates after Poznań's System Informacji Miejskiej (2017 city information system manual, pp. 41-51;
// zdm.poznan.pl "Nowe tablice ulicowe"): graphite RAL 7043 with white type set left, the street kind as a full
// lowercase word on a small top line ("ulica", "aleja", "rondo"; a patron's given names and titles go up there too), the
// name large below it, and a blue RAL 5005 strip along the bottom with the district in capitals. Two sizes: 0.315 x
// 0.22 m in the Old Town and on narrow streets, 0.67 x 0.35 m elsewhere; one atlas cell per label and size.
const PLATE_SIZES = { small: { w: 0.315, h: 0.22, cell: [180, 126] }, large: { w: 0.67, h: 0.35, cell: [256, 134] } };
function createPlateAtlas(labels, [cw, ch]) {
  const cols = 8;
  const rows = Math.max(1, Math.ceil(labels.length / cols));
  const c = document.createElement('canvas');
  c.width = cols * cw;
  c.height = rows * ch;
  const ctx = c.getContext('2d');
  const font = (weight, size) => `${weight} ${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
  // the largest size up to `size` at which `text` fits `width`
  const fit = (text, weight, size, width) => {
    ctx.font = font(weight, size);
    while (size > 8 && ctx.measureText(text).width > width) ctx.font = font(weight, --size);
    return size;
  };
  labels.forEach(({ kind, name, district }, i) => {
    const x0 = (i % cols) * cw;
    const y0 = Math.floor(i / cols) * ch;
    const pad = Math.round(cw * 0.06);
    const strip = Math.round(ch * 0.2); // ~70 mm on the large plate, ~45 mm on the small
    ctx.fillStyle = '#3b3d3f';
    ctx.fillRect(x0, y0, cw, ch);
    ctx.fillStyle = '#1f5bb5';
    ctx.fillRect(x0, y0 + ch - strip, cw, strip);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const top = Math.round(ch * 0.17);
    if (kind) {
      fit(kind, 500, top, cw - 2 * pad);
      ctx.fillText(kind, x0 + pad, y0 + pad + top * 0.8);
    }
    const big = fit(name, 500, Math.round(ch * 0.36), cw - 2 * pad);
    ctx.fillText(name, x0 + pad, y0 + ch - strip - Math.max(pad * 0.7, (ch - strip - pad - top - big) * 0.35));
    if (district) {
      const label = district.toUpperCase();
      fit(label, 500, Math.round(strip * 0.55), cw - 2 * pad);
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x0 + pad, y0 + ch - strip / 2 + 1);
    }
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { tex, cols, rows };
}

// A street's plate lines: { kind (the small top line), name (the large one), district }. "Aleje Karola Marcinkowskiego"
// -> "aleje Karola" over "Marcinkowskiego"; squares, roundabouts and bridges take their own word, places named by
// their kind ("Stary Rynek", "Rynek Jeżycki", "Zaułek Ślepego Antka", "Wzgórze Przemysła") none. The HUD plate in
// main.js uses it too.
const PLATE_KINDS = { aleja: 'aleja', aleje: 'aleje', rondo: 'rondo', plac: 'plac', osiedle: 'osiedle', most: 'most',
  skwer: 'skwer', park: 'park', bulwar: 'bulwar', 'wybrzeże': 'wybrzeże' };
// given names (genitive) and titles that go on the top line before the surname
const PATRON_WORDS = new Set(('Adama Aleksandra Andrzeja Anny Antoniego Arcybiskupa Arnolda Augusta Biskupa Bolesława ' +
  'Edwarda Emilii Ewarysta Feliksa Floriana Franciszka Franklina Fryderyka Generała Grzegorza Gustawa Henryka Ignacego ' +
  'Jakuba Jana Janusza Jarosława Jerzego Józefa Karola Kazimierza Księcia Księdza Króla Królowej Ludwika Marcina Marii ' +
  'Marszałka Michała Mikołaja Pawła Piotra Prymasa Romana Ryszarda Stanisława Stefana Świętego Świętej Tadeusza ' +
  'Władysława Wojciecha Zygmunta i').split(' '));
const UNPLATED_KINDS = new Set(['Zaułek', 'Pasaż', 'Wzgórze']);
function plateLabel(name, district) {
  const words = name.split(/\s+/);
  let kind = 'ulica';
  const first = words[0].toLowerCase();
  if (PLATE_KINDS[first] && words.length > 1) {
    kind = PLATE_KINDS[first];
    words.shift();
  } else if (/\bRynek\b/.test(name) || UNPLATED_KINDS.has(words[0])) kind = '';
  // the patron's given names and titles up top, the surname (with any numeral, "Mieszka I") large
  let k = 0;
  while (k < words.length - 1 && PATRON_WORDS.has(words[k])) k++;
  if (k === words.length - 1 && /^[IVX]+$/.test(words[k])) k--;
  const head = words.slice(0, Math.max(0, k)).join(' ');
  return { kind: [kind, head].filter(Boolean).join(' '), name: words.slice(Math.max(0, k)).join(' '), district: district || '' };
}

// --- Balcony clearance against signal elements (docs/world.md "Balconies") -------------------------
// The balcony slab+railing volume is the audit's exact shape (tools/audit-balcony-spans.mjs): one 1.0 m deep box per
// landing, w clamped to 1.5-3 m, y from the slab soffit (-0.14 m) to the railing top (+1.0 m), turned by the
// stack's block frame (ry) plus facing. A landing whose volume comes within 0.3 m of any signal pole, mast, arm,
// stay, drop or head box is dropped from the bottom of its stack; a middle clash drops the whole stack. Balconies
// are cosmetic (no collider), so this cannot change traffic or collision behaviour.
const BALCONY_MARGIN = 0.3;
const BALCONY_SLAB = 0.14;
const BALCONY_RAIL = 1.0;
const BALCONY_BACK = -0.55;
const BALCONY_FRONT = 0.45;
const BALCONY_WIDTH = 2.4;
const BALCONY_CELL = 16; // m, the audit's bucket size
const BALCONY_EDGE_STEP = 0.02; // m, the audit's head box edge sampling

// Point to the oriented balcony box, in the box's own frame (the box only turns about y).
function balconyPointGap2(px, py, pz, v) {
  const dx = px - v.x, dz = pz - v.z;
  const lx = v.cs * dx - v.sn * dz;
  const lz = v.sn * dx + v.cs * dz;
  const ex = Math.max(Math.abs(lx) - v.hw, 0);
  const ey = Math.max(v.y0 - py, 0, py - v.y1);
  const ez = Math.max(Math.abs(lz - v.zc) - v.hz, 0);
  return ex * ex + ey * ey + ez * ez;
}

// Exact segment-to-box distance. The squared distance to a convex box is convex along a line, so the ternary
// search on the segment parameter converges to the closest point (the audit uses the same 80 steps).
function balconySegmentGap(s, v) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 80; i++) {
    const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
    const d1 = balconyPointGap2(s.ax + (s.bx - s.ax) * m1, s.ay + (s.by - s.ay) * m1,
      s.az + (s.bz - s.az) * m1, v);
    const d2 = balconyPointGap2(s.ax + (s.bx - s.ax) * m2, s.ay + (s.by - s.ay) * m2,
      s.az + (s.bz - s.az) * m2, v);
    if (d1 <= d2) hi = m2; else lo = m1;
  }
  const t = (lo + hi) * 0.5;
  return Math.sqrt(balconyPointGap2(s.ax + (s.bx - s.ax) * t, s.ay + (s.by - s.ay) * t,
    s.az + (s.bz - s.az) * t, v)) - s.r;
}

// A head is a small convex box: the audit samples its 12 edges every 2 cm; the true OBB minimum differs by under a
// centimetre, far below the 0.3 m threshold.
function balconyHeadPoints(e) {
  const cs = Math.cos(e.angle), sn = Math.sin(e.angle);
  const corners = [];
  for (const [sx, sy, sz] of [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1],
    [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]]) {
    const lx = sx * e.hx, lz = e.zc + sz * e.hz;
    corners.push([e.x + cs * lx + sn * lz, e.y + sy * e.hy, e.z - sn * lx + cs * lz]);
  }
  const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  const pts = [];
  for (const [i, j] of edges) {
    const a = corners[i], b = corners[j];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const steps = Math.max(1, Math.ceil(len / BALCONY_EDGE_STEP));
    for (let s = 0; s <= steps; s++) {
      pts.push([a[0] + (b[0] - a[0]) * s / steps, a[1] + (b[1] - a[1]) * s / steps,
        a[2] + (b[2] - a[2]) * s / steps]);
    }
  }
  return pts;
}

// Filter blk.balconies for every block in place. Obstacles are the audit's two shapes: a capped segment
// { ax, ay, az, bx, by, bz, r } for a pole/mast/arm/stay/drop, and a head box { x, y, z, angle, hx, hy, zc, hz }.
// Returns how many stacks were trimmed or dropped, so the caller and audits can report the result.
function pruneBalconyClashes(blocks, obstacles, margin = BALCONY_MARGIN) {
  const stats = { stacks: 0, trimmed: 0, dropped: 0, landingsRemoved: 0 };
  if (!blocks?.length) return stats;
  const n = obstacles?.length || 0;
  // 16 m buckets over the obstacles (about 5k at boot): each stack then tests only its own neighbourhood.
  const grid = new Map();
  const x0 = new Float64Array(n), x1 = new Float64Array(n), z0 = new Float64Array(n), z1 = new Float64Array(n);
  const y0 = new Float64Array(n), y1 = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const o = obstacles[k];
    let minX, maxX, minY, maxY, minZ, maxZ;
    if (o.r !== undefined) {
      minX = Math.min(o.ax, o.bx) - o.r; maxX = Math.max(o.ax, o.bx) + o.r;
      minZ = Math.min(o.az, o.bz) - o.r; maxZ = Math.max(o.az, o.bz) + o.r;
      minY = Math.min(o.ay, o.by) - o.r; maxY = Math.max(o.ay, o.by) + o.r;
    } else {
      // Head box world AABB: centre plus the turned half extents.
      const cs = Math.cos(o.angle), sn = Math.sin(o.angle);
      const ox = o.x + sn * o.zc, oz = o.z + cs * o.zc;
      const ex = Math.abs(cs) * o.hx + Math.abs(sn) * o.hz;
      const ez = Math.abs(sn) * o.hx + Math.abs(cs) * o.hz;
      minX = ox - ex; maxX = ox + ex; minZ = oz - ez; maxZ = oz + ez;
      minY = o.y - o.hy; maxY = o.y + o.hy;
    }
    x0[k] = minX; x1[k] = maxX; z0[k] = minZ; z1[k] = maxZ; y0[k] = minY; y1[k] = maxY;
    const gx0 = Math.floor((minX - margin) / BALCONY_CELL), gx1 = Math.floor((maxX + margin) / BALCONY_CELL);
    const gz0 = Math.floor((minZ - margin) / BALCONY_CELL), gz1 = Math.floor((maxZ + margin) / BALCONY_CELL);
    for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
      const key = gx * 100000 + gz;
      const list = grid.get(key);
      if (list) list.push(k); else grid.set(key, [k]);
    }
  }
  const seen = new Int32Array(n);
  let stamp = 0;
  const volume = { x: 0, z: 0, cs: 1, sn: 0, hw: 0, hz: 0, zc: 0, y0: 0, y1: 0 };
  for (const blk of blocks) {
    const stacks = blk.balconies;
    if (!stacks?.length) continue;
    let write = 0;
    for (let si = 0; si < stacks.length; si++) {
      const b = stacks[si];
      stats.stacks++;
      const angle = (b.ry || 0) + b.facing;
      const cs = Math.cos(angle), sn = Math.sin(angle);
      const width = b.w ? Math.min(3, Math.max(1.5, b.w)) : BALCONY_WIDTH;
      const hw = width * 0.5, hz = (BALCONY_FRONT - BALCONY_BACK) * 0.5, zc = (BALCONY_FRONT + BALCONY_BACK) * 0.5;
      const sx = b.x + sn * zc, sz = b.z + cs * zc;
      const ex = hw * Math.abs(cs) + hz * Math.abs(sn), ez = hw * Math.abs(sn) + hz * Math.abs(cs);
      const sx0 = sx - ex, sx1 = sx + ex, sz0 = sz - ez, sz1 = sz + ez;
      const sy0 = b.y - BALCONY_SLAB, sy1 = b.y + (b.landings - 1) * b.storey + BALCONY_RAIL;
      stamp++;
      let clash = null;
      const gx0 = Math.floor((sx0 - margin) / BALCONY_CELL), gx1 = Math.floor((sx1 + margin) / BALCONY_CELL);
      const gz0 = Math.floor((sz0 - margin) / BALCONY_CELL), gz1 = Math.floor((sz1 + margin) / BALCONY_CELL);
      volume.x = b.x; volume.z = b.z; volume.cs = cs; volume.sn = sn; volume.hw = hw; volume.hz = hz;
      volume.zc = zc;
      for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
        const list = grid.get(gx * 100000 + gz);
        if (!list) continue;
        for (const k of list) {
          if (seen[k] === stamp) continue;
          seen[k] = stamp;
          // Whole-stack and per-landing AABB rejects before the exact distance.
          if (y1[k] + margin <= sy0 || y0[k] - margin >= sy1) continue;
          if (x1[k] + margin <= sx0 || x0[k] - margin >= sx1 ||
            z1[k] + margin <= sz0 || z0[k] - margin >= sz1) continue;
          const o = obstacles[k];
          const pts = o.r === undefined ? balconyHeadPoints(o) : null;
          for (let i = 0; i < b.landings; i++) {
            if (clash && clash[i]) continue;
            volume.y0 = b.y + i * b.storey - BALCONY_SLAB;
            volume.y1 = volume.y0 + BALCONY_SLAB + BALCONY_RAIL;
            let hit;
            if (pts) {
              let best = Infinity;
              for (const p of pts) {
                const d2 = balconyPointGap2(p[0], p[1], p[2], volume);
                if (d2 < best) best = d2;
              }
              hit = best < margin * margin;
            } else {
              hit = balconySegmentGap(o, volume) < margin;
            }
            if (hit) {
              if (!clash) clash = new Array(b.landings).fill(false);
              clash[i] = true;
            }
          }
        }
      }
      if (clash) {
        // Trim only a bottom prefix of clashing landings; any other clash drops the whole stack. A 1-landing stack
        // renders correctly (balconies.js loops landings and sizes the far box from h), so one may remain.
        let trim = 0, drop = false;
        for (let i = 0; i < b.landings; i++) {
          if (!clash[i]) continue;
          if (i === trim && i < b.landings - 1) trim++;
          else { drop = true; break; }
        }
        if (drop) { stats.dropped++; continue; }
        if (trim) {
          b.y += trim * b.storey;
          b.landings -= trim;
          b.h -= trim * b.storey;
          stats.trimmed++;
          stats.landingsRemoved += trim;
        }
      }
      stacks[write++] = b;
    }
    stacks.length = write;
  }
  return stats;
}

// --- End of balcony clearance helpers ---------------------------------------------------------------

// Advertising column posters: a seeded patchwork of bills (no text), wrapped round the column
function createPosterTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const inks = ['#e8e1cf', '#d23b2e', '#f2c230', '#2b5fa8', '#1d1d1f', '#e77a2d', '#5f9e4a', '#f4f0e6', '#8a3a7a'];
  let s = 1234567;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  ctx.fillStyle = '#d9d2bf';
  ctx.fillRect(0, 0, 512, 256);
  for (let x = 0; x < 512;) {
    const w = 46 + Math.floor(rnd() * 50);
    for (let y = 6; y < 250;) {
      const h = 50 + Math.floor(rnd() * 70);
      ctx.fillStyle = inks[Math.floor(rnd() * inks.length)];
      ctx.fillRect(x + 2, y, w - 4, Math.min(h, 250 - y) - 4);
      // a band or block of colour standing in for the bill's headline and picture
      ctx.fillStyle = inks[Math.floor(rnd() * inks.length)];
      ctx.fillRect(x + 6, y + 6, w - 12, Math.max(6, Math.floor(h * (0.15 + rnd() * 0.35))));
      y += h;
    }
    x += w;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

// Each head carries a stable texture coordinate into the shared CPU signal cache. Culling copies the instance
// attribute, so a pedestrian request still reaches its heads after the original meshes have been chunked.
function createTrafficSignalLensMaterial(isAvenueHead, stateTexture) {
  const mat = new THREE.MeshBasicNodeMaterial();
  mat.colorNode = Fn(() => {
    const state = texture(stateTexture, vec2(attribute('signalIndex', 'float'), 0.5));
    const phase = (isAvenueHead ? state.r : state.g).mul(255);
    const band = (v) => step(v - 0.5, phase).sub(step(v + 0.5, phase));
    const greenActive = band(1);
    const amberActive = band(2).add(band(4));
    const redActive = band(3).add(band(4));
    const lamp = uv().y;
    const isTopRed = step(0.75, lamp);
    const isBottomGreen = float(1.0).sub(step(0.25, lamp));
    const isMidAmber = float(1.0).sub(isTopRed).mul(float(1.0).sub(isBottomGreen));
    const activeMask = isTopRed.mul(redActive)
      .add(isMidAmber.mul(amberActive))
      .add(isBottomGreen.mul(greenActive));
    const lensHue = mix(mix(color(0x18ff68), color(0xffaa10), isMidAmber), color(0xff2424), isTopRed);
    return mix(color(0x14181e), lensHue.mul(1.35), activeMask);
  })();
  return mat;
}

function createWalkSignalMaterial(clock, isAvenue, figureTex, stateTexture) {
  const mat = new THREE.MeshBasicNodeMaterial();
  mat.colorNode = Fn(() => {
    const state = texture(stateTexture, vec2(attribute('signalIndex', 'float'), 0.5));
    const display = (isAvenue ? state.b : state.a).mul(255);
    const enabled = float(1).sub(step(2.5, display));
    const greenPhase = step(0.5, display).mul(enabled);
    const flashing = step(1.5, display);
    const greenLit = greenPhase.mul(mix(float(1), step(0.5, fract(clock)), flashing));
    const isRed = step(0.5, uv().y);
    const lit = mix(greenLit, float(1).sub(greenPhase), isRed).mul(enabled);
    const hue = mix(color(0x30ff8c), color(0xff2a20), isRed);
    const mask = texture(figureTex, uv()).r;
    return mix(color(0x0d0f11), mix(hue.mul(0.08), hue.mul(1.4), lit), mask);
  })();
  return mat;
}

function buildStreetDetails(scene, opts = {}) {
  const { buildingColliders = [], grid, propColliders = grid?.propColliders, layoutTramInfrastructure = null, entranceClearances = [] } = opts;
  const group = new THREE.Group();
  group.name = 'StreetDetails';

  const dummy = new THREE.Object3D();
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 10);

  // Ground footprints of street furniture that traffic and pedestrians must keep clear of (`kind` is for measuring)
  const footprints = [];
  const addFootprint = (x, z, w, d, kind = 'other') =>
    footprints.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind });
  // Player colliders (controllers.js: static boxes, bucketed into its 48 m cells), as tight as the visible shaft or
  // cabinet: an upright box of half widths hx, hz up to maxY
  const colliders = [];
  const addCollider = (x, z, hx, hz, maxY) => {
    const c = { minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz, maxY };
    colliders.push(c);
    return c;
  };

  // Signal clock (seconds), set every frame by main.js
  const signalClock = uniform(0);
  // One RGBA8 texel per plan: the two vehicle phases and the two pedestrian display states. Only changed state
  // uploads (about 2 KB for the whole city), with no new buffers or allocations in the frame loop.
  const signalState = new Uint8Array(Math.max(1, SIGNAL_PLANS.length) * 4);
  const signalTexture = new THREE.DataTexture(signalState, Math.max(1, SIGNAL_PLANS.length), 1, THREE.RGBAFormat);
  signalTexture.magFilter = THREE.NearestFilter;
  signalTexture.minFilter = THREE.NearestFilter;
  signalTexture.generateMipmaps = false;
  const phaseCode = { off: 0, green: 1, amber: 2, red: 3, redAmber: 4 };
  function updateSignalTexture() {
    let changed = false;
    for (const timing of SIGNAL_PLANS) {
      const state = updateSignal(signalClock.value, timing);
      const i = timing.index * 4;
      const a = phaseCode[state.phase0], b = phaseCode[state.phase1];
      const c = state.disabled ? 3 : state.displayWalk0, d = state.disabled ? 3 : state.displayWalk1;
      if (signalState[i] === a && signalState[i + 1] === b && signalState[i + 2] === c && signalState[i + 3] === d) continue;
      signalState[i] = a;
      signalState[i + 1] = b;
      signalState[i + 2] = c;
      signalState[i + 3] = d;
      changed = true;
    }
    if (changed) signalTexture.needsUpdate = true;
  }
  updateSignalTexture();

  // Shared materials
  const poleMetalMat = new THREE.MeshStandardNodeMaterial({ color: 0x3b4046, roughness: 0.45, metalness: 0.78 });
  // galvanised signal poles
  const signalPoleMat = new THREE.MeshStandardNodeMaterial({ color: 0x8d9298, roughness: 0.5, metalness: 0.7 });
  const signalHousingMat = new THREE.MeshStandardNodeMaterial({
    color: 0x1c1f22, // black / dark grey housings
    roughness: 0.55,
    metalness: 0.25,
    side: THREE.DoubleSide // the visors are open half-tubes
  });
  const backplateBorderMat = new THREE.MeshStandardNodeMaterial({ color: 0xf2c400, roughness: 0.4, metalness: 0.1 });
  const aveSignalLensMat = createTrafficSignalLensMaterial(true, signalTexture);
  const streetSignalLensMat = createTrafficSignalLensMaterial(false, signalTexture);
  const figureTex = createPedestrianFigureTexture();
  const aveWalkMat = createWalkSignalMaterial(signalClock, true, figureTex, signalTexture);
  const streetWalkMat = createWalkSignalMaterial(signalClock, false, figureTex, signalTexture);
  // LED luminaire lens and gas lantern glass: pale by day, lit after dusk (the gas a warmer, yellower white)
  const lampBulbGlow = new THREE.MeshBasicNodeMaterial();
  lampBulbGlow.colorNode = mix(color(0x8f918c), color(0xfff1d6).mul(2.1), smoothstep(0.4, 1.1, cityUniforms.uInteriorGlow));
  const gasGlassGlow = new THREE.MeshBasicNodeMaterial();
  gasGlassGlow.colorNode = mix(color(0xc9ccc4), color(0xffdc9a).mul(1.9), smoothstep(0.4, 1.1, cityUniforms.uInteriorGlow));
  const castIronMat = new THREE.MeshStandardNodeMaterial({ color: 0x23282a, roughness: 0.6, metalness: 0.55 });
  // the plates' aluminium tray, graphite RAL 7043 like their face
  const plateBackMat = new THREE.MeshStandardNodeMaterial({ color: 0x3b3d3f, roughness: 0.5, metalness: 0.4 });

  const bothFaces = (geo) => [geo, geo.clone().rotateY(Math.PI)];
  // Lens and panel geometry carries its lamp in uv.y (see the lens materials): a constant, or the panel's own
  // 0..1 squeezed into the half from `lo`
  const lampUV = (geo, v, lo = null) => {
    const a = geo.getAttribute('uv');
    for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i), lo === null ? v : lo + a.getY(i) * 0.5);
    return geo;
  };

  // S-1 vehicle head (origin at its centre, facing +z): a 200 mm three-lamp housing with a visor over each lamp and a
  // bracket back to the pole; the bigger heads on main roads get a backplate with a yellow border
  const S1_PITCH = 0.27;
  const S1_R = 0.1;
  const S1_LAMPS = [[S1_PITCH, 1], [0, 0.5], [-S1_PITCH, 0]];
  const s1HousingGeo = mergeGeometries([
    new THREE.BoxGeometry(0.3, 0.86, 0.22),
    new THREE.BoxGeometry(0.08, 0.5, 0.2).translate(0, 0, -0.2),
    ...S1_LAMPS.map(([y]) => new THREE.CylinderGeometry(S1_R + 0.025, S1_R + 0.025, 0.16, 12, 1, true, Math.PI / 2, Math.PI)
      .rotateX(Math.PI / 2).translate(0, y, 0.19))
  ].map((g) => g.toNonIndexed()));
  const s1LensGeo = mergeGeometries(S1_LAMPS.map(([y, v]) => lampUV(new THREE.CircleGeometry(S1_R, 16), v).translate(0, y, 0.112)));
  const backplateGeo = new THREE.BoxGeometry(0.44, 1.0, 0.014).translate(0, 0, -0.112);
  const backplateBorderGeo = new THREE.BoxGeometry(0.54, 1.1, 0.012).translate(0, 0, -0.118);
  // Pedestrian head (facing +z): two square chambers, red figure over green, each under a hood
  const pedHousingGeo = mergeGeometries([
    new THREE.BoxGeometry(0.3, 0.6, 0.2),
    new THREE.BoxGeometry(0.08, 0.4, 0.18).translate(0, 0, -0.18),
    new THREE.BoxGeometry(0.28, 0.02, 0.12).translate(0, 0.275, 0.16),
    new THREE.BoxGeometry(0.28, 0.02, 0.12).translate(0, -0.015, 0.16)
  ].map((g) => g.toNonIndexed()));
  const pedPanelGeo = mergeGeometries([
    lampUV(new THREE.PlaneGeometry(0.24, 0.24), 0, 0.5).translate(0, 0.145, 0.101),
    lampUV(new THREE.PlaneGeometry(0.24, 0.24), 0, 0).translate(0, -0.145, 0.101)
  ]);

  // LED bent mast (origin at the foot, reaching along +x; scale 1 is the 10 m main-street pole): a tapered shaft, a bend
  // out to a short horizontal arm, and a flat luminaire with its lens underneath
  const bend = new THREE.CubicBezierCurve3(
    new THREE.Vector3(0, 8.6, 0), new THREE.Vector3(0, 9.7, 0), new THREE.Vector3(0.35, 10.0, 0), new THREE.Vector3(1.65, 10.0, 0)
  );
  // The shaft and base caps are buried inside the bend tube and the base flange; the 2.8 m bend is 8.6 m up and
  // 5.5 cm thick, so 6 x 4 segments stay under a pixel at street viewing angles (the old 12 x 8 was 192 of the 284
  // triangles per mast; 23k masts made that 6.6 M triangles citywide).
  const bentMastGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.065, 0.1, 8.6, 10, 1, true).translate(0, 4.3, 0),
    new THREE.CylinderGeometry(0.14, 0.14, 0.5, 10).translate(0, 0.25, 0),
    new THREE.TubeGeometry(bend, 6, 0.055, 4, false)
  ].map((g) => g.toNonIndexed()));
  const LED_REACH = 2.05; // luminaire centre from the pole
  // The luminaire housing shares the mast's instance matrix and material, so one instanced mesh carries both: the
  // separate housing mesh cost one draw per chunk of a much smaller cull radius (904 chunks citywide vs 90).
  const mastAndHeadGeo = mergeGeometries([
    bentMastGeo,
    new THREE.BoxGeometry(0.8, 0.1, 0.32).translate(LED_REACH, 9.99, 0).toNonIndexed()
  ]);
  const ledLensGeo = new THREE.PlaneGeometry(0.66, 0.22).rotateX(Math.PI / 2).translate(LED_REACH, 9.935, 0);
  // Historic gas lantern (origin at the foot): an octagonal cast-iron base, a fluted shaft with a collar, the
  // lamplighter's ladder bar under the lantern, a four-sided glass lantern wider at the top, a roof and a finial
  // The shaft runs between the base and the lantern; its end caps are inside both, and the 4 cm finial is a 6 x 4
  // dome. The 10-sided shaft and collar become 8-sided at 2.5 m height, below a pixel at street distance.
  const gasPostGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.15, 0.2, 0.7, 8).translate(0, 0.35, 0),
    new THREE.CylinderGeometry(0.11, 0.11, 0.08, 8).translate(0, 0.74, 0),
    new THREE.CylinderGeometry(0.055, 0.08, 2.55, 8, 1, true).translate(0, 2.0, 0),
    new THREE.CylinderGeometry(0.085, 0.085, 0.07, 8, 1, true).translate(0, 1.2, 0),
    new THREE.BoxGeometry(0.66, 0.04, 0.04).translate(0, 3.05, 0),
    new THREE.CylinderGeometry(0.15, 0.05, 0.16, 4).rotateY(Math.PI / 4).translate(0, 3.36, 0),
    new THREE.CylinderGeometry(0.02, 0.3, 0.2, 4).rotateY(Math.PI / 4).translate(0, 4.0, 0),
    new THREE.SphereGeometry(0.04, 6, 4).translate(0, 4.14, 0)
  ].map((g) => g.toNonIndexed()));
  const gasGlassGeo = new THREE.CylinderGeometry(0.23, 0.15, 0.48, 4).rotateY(Math.PI / 4).translate(0, 3.68, 0);

  // =========================================================================
  // 1. SIGNAL HEADS AT THE SIGNALISED JUNCTIONS
  //    One pole on the right-hand curb of every arm traffic arrives over, just behind the crosswalk (by the stop
  //    line), carrying the S-1 head facing that traffic and a pedestrian head facing across the arm; one on
  //    the left-hand curb (or median) with the pedestrian head facing back, and a repeater S-1 head on wide arms.
  //    Arms of one road (within ~35° of one line: both ways, or a divided road's two roadways) are one signal group,
  //    and the widest road is group 0, as road-network.js step 7 ranks them; people crossing an arm walk with the
  //    other group's traffic (traffic.js walkOn). Poles stand only on curb islands, clear of the lanes.
  // =========================================================================
  const signalPoleMatrices = [];
  const signalPoleTimings = [];
  const signalPoleColliders = [];
  const s1Matrices = [];
  const s1Timings = [];
  const s1AveMatrices = [];
  const s1AveTimings = [];
  const s1StreetMatrices = [];
  const s1StreetTimings = [];
  const backplateMatrices = [];
  const backplateTimings = [];
  const pedHeadMatrices = [];
  const pedHeadTimings = [];
  const pedAveMatrices = [];
  const pedAveTimings = [];
  const pedStreetMatrices = [];
  const pedStreetTimings = [];
  const s1AveIndices = [], s1StreetIndices = [], pedAveIndices = [], pedStreetIndices = [];
  const audioSignals = [];
  const signalArmPoles = new Map();
  const vehicleHeadSites = [];
  const plateSites = []; // { x, z, nx, nz, label }
  const ledLampSites = [];
  const streetPointSites = [];
  // Every placed pole, post and kiosk centre, hashed in POLE_CELL cells: isClearOfPoles runs for every candidate site,
  // and scanning all the poles took 0.8 s of the 1.5 s street-furniture build over the 8.2 × 5.7 km box (25k sites)
  const POLE_CELL = 8;
  const poleCells = new Map();
  const poleKey = (i, j) => (i + 4096) * 8192 + (j + 4096);
  const addPole = (p) => {
    const k = poleKey(Math.floor(p.x / POLE_CELL), Math.floor(p.z / POLE_CELL));
    const list = poleCells.get(k);
    if (list) list.push(p);
    else poleCells.set(k, [p]);
  };
  const removePole = (p) => {
    const k = poleKey(Math.floor(p.x / POLE_CELL), Math.floor(p.z / POLE_CELL));
    const list = poleCells.get(k);
    if (list) {
      const idx = list.indexOf(p);
      if (idx >= 0) list.splice(idx, 1);
    }
  };

  const plazaRects = pavedPlazaRects || [];
  // A 64 m bucket index over the plaza/park slabs: inPlaza runs for every furniture candidate and the rect list
  // includes one entry per paved square row and one whole block per park, so scanning all of them was 3.6% of the boot
  // profile. Rect bounds are grown by the largest call margin (1.5 m) when bucketing, then the exact test below runs
  // unchanged.
  const PLAZA_CELL = 64;
  const PLAZA_PAD = 1.5;
  const plazaCells = new Map();
  for (const r of plazaRects) {
    const ix0 = Math.floor((r.minX - PLAZA_PAD) / PLAZA_CELL), ix1 = Math.floor((r.maxX + PLAZA_PAD) / PLAZA_CELL);
    const iz0 = Math.floor((r.minZ - PLAZA_PAD) / PLAZA_CELL), iz1 = Math.floor((r.maxZ + PLAZA_PAD) / PLAZA_CELL);
    for (let ix = ix0; ix <= ix1; ix++) {
      for (let iz = iz0; iz <= iz1; iz++) {
        const k = ix * 100000 + iz;
        const list = plazaCells.get(k);
        if (list) list.push(r);
        else plazaCells.set(k, [r]);
      }
    }
  }
  let plazaIndexes = new WeakMap();
  // Distance-side index for a plaza/park outline: its edges filed in 8 m cells. A point outside the outline only needs
  // the edges within the call margin (<= PLAZA_PAD 1.5 m); scanning the whole 1,000-2,000 vertex outline for each OSM
  // tree inside a park block's bbox was still 21% of the 2026-11-11 headless boot after the containment index.
  const RING_CELL = 8;
  const ringCell = (v) => Math.floor(v / RING_CELL);
  let ringGrids = new WeakMap();
  function ringEdgeGrid(ring) {
    let grid = ringGrids.get(ring);
    if (grid) return grid;
    grid = new Map();
    const add = (k, i) => {
      const list = grid.get(k);
      if (list) list.push(i); else grid.set(k, [i]);
    };
    for (let i = 0; i < ring.length; i++) {
      const b = ring[i], a = ring[i ? i - 1 : ring.length - 1];
      const minX = Math.min(a.x, b.x), maxX = Math.max(a.x, b.x);
      const minZ = Math.min(a.z, b.z), maxZ = Math.max(a.z, b.z);
      const gx0 = ringCell(minX), gx1 = ringCell(maxX);
      const gz0 = ringCell(minZ), gz1 = ringCell(maxZ);
      if (gx0 === gx1) {
        for (let gz = gz0; gz <= gz1; gz++) add(gx0 * 100003 + gz, i);
        continue;
      }
      const slope = (b.z - a.z) / (b.x - a.x);
      for (let gx = gx0; gx <= gx1; gx++) {
        const x0 = Math.max(minX, gx * RING_CELL), x1 = Math.min(maxX, (gx + 1) * RING_CELL);
        const z0 = a.z + (x0 - a.x) * slope, z1 = a.z + (x1 - a.x) * slope;
        const lo = Math.min(z0, z1), hi = Math.max(z0, z1);
        for (let gz = ringCell(lo - 1e-6); gz <= ringCell(hi + 1e-6); gz++) add(gx * 100003 + gz, i);
      }
    }
    ringGrids.set(ring, grid);
    return grid;
  }
  function nearRingEdge(ring, x, z, m) {
    const grid = ringEdgeGrid(ring);
    const n = ring.length;
    for (let gx = ringCell(x - m - 1e-6); gx <= ringCell(x + m + 1e-6); gx++) {
      for (let gz = ringCell(z - m - 1e-6); gz <= ringCell(z + m + 1e-6); gz++) {
        const list = grid.get(gx * 100003 + gz);
        if (!list) continue;
        for (const i of list) {
          const a = ring[i ? i - 1 : n - 1], b = ring[i];
          const dx = b.x - a.x, dz = b.z - a.z;
          const len2 = dx * dx + dz * dz;
          const t = len2 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / len2)) : 0;
          if (Math.hypot(x - a.x - t * dx, z - a.z - t * dz) <= m) return true;
        }
      }
    }
    return false;
  }
  const inPlazaRect = (r, x, z, m, exact) => {
    if (x <= r.minX - m || x >= r.maxX + m || z <= r.minZ - m || z >= r.maxZ + m) return false;
    if (!exact || !r.ring) return true;
    // A park's bounds can span several streets (the Rataje island covers 0.7 × 1.7 km). Keep its actual outline,
    // including the margin at each edge, rather than suppressing furniture on unrelated sidewalks in that box.
    // The ray test uses the park block's z-slot index (city-config.js createPolygonIndex): the 61,550 park/plaza
    // trees ask each large outline dozens of times, and the full edge scan (every edge's distance, rings of up to
    // ~2,000 vertices) was 25.6% of the 2026-11-11 headless boot.
    let index = plazaIndexes.get(r);
    if (!index) plazaIndexes.set(r, index = createPolygonIndex(r.ring));
    if (pointInPolyIndexed(r.ring, index, x, z)) return true;
    return nearRingEdge(r.ring, x, z, m);
  };
  const inPlaza = (x, z, m = 1.0, exact = true) => {
    // The buckets only pad the bounds by PLAZA_PAD. A future caller with a larger margin must keep reading every rect,
    // or it would get silent false negatives (NaN also takes this path).
    if (!(m <= PLAZA_PAD)) return plazaRects.some((r) => inPlazaRect(r, x, z, m, exact));
    const list = plazaCells.get(Math.floor(x / PLAZA_CELL) * 100000 + Math.floor(z / PLAZA_CELL));
    if (!list) return false;
    return list.some((r) => inPlazaRect(r, x, z, m, exact));
  };

  // True only when (x, z) and its surrounding pad-meter footprint sit on a real curb island (never in a road or median)
  const isOnCurbIsland = (x, z, pad = 0.55) => {
    const b = blockAt(x, z);
    if (!b || b.median) return false;
    if (pad <= 0) return true;
    const b1 = blockAt(x - pad, z);
    const b2 = blockAt(x + pad, z);
    const b3 = blockAt(x, z - pad);
    const b4 = blockAt(x, z + pad);
    return !!(b1 && !b1.median && b2 && !b2.median && b3 && !b3.median && b4 && !b4.median);
  };

  // True only when (x, z) is on a non-park, non-median, non-plaza sidewalk with `pad` clearance from all curbs
  const isOnSidewalk = (x, z, pad = 0.55) => {
    if (!isOnCurbIsland(x, z, pad)) return false;
    const b = blockAt(x, z);
    return !(b.park > 0.6) && !inPlaza(x, z, 1.0);
  };

  const isClearOfPoles = (x, z, minDist = 6.0) => {
    const md2 = minDist * minDist;
    const i1 = Math.floor((x + minDist) / POLE_CELL);
    const j0 = Math.floor((z - minDist) / POLE_CELL);
    const j1 = Math.floor((z + minDist) / POLE_CELL);
    for (let i = Math.floor((x - minDist) / POLE_CELL); i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const list = poleCells.get(poleKey(i, j));
        if (!list) continue;
        for (let k = 0; k < list.length; k++) {
          const dx = list[k].x - x;
          const dz = list[k].z - z;
          if (dx * dx + dz * dz < md2) return false;
        }
      }
    }
    return true;
  };

  // Lanes are laid out along the road graph's runs (road-network.js: from merged junction centres, at the links' own
  // widths), which in places reach past a block's curb outline, most near junctions: a prop of radius r also keeps
  // outside them (city-config.js roadClearance), with 0.3 m for the runs' shape nodes straying from the real bends.
  const clearOfRoads = (x, z, r) => roadClearance(x, z) >= r + 0.3;

  // Crosswalk landings: pedestrian-routes.js runs each arm's crosswalk 2 m onto both sidewalks (with 0.4 m to spare
  // each side) at the crosswalk road-paint.js paints STOP_SETBACK beyond its stop line, and drops a crosswalk with any
  // footprint on it. The stop line is where the arm clears the roads crossing it (road-network.js stopBack, with the arms
  // the graph gives here) plus the CROSSWALK and STOP_SETBACK; signal poles 1-4 m past the corner closed 41 crosswalks,
  // bollards 8. A bend (two arms in about one line) has none. Landings are kept free across the whole crosswalk depth and
  // 2.6 m behind the curb: the curb island's, which the crosswalk runs on to where it lies up to CROSSWALK_REACH beyond
  // the arm's width (pedestrian-routes.js), found the same way here.
  const LANDING_CELL = 64;
  const landingGrid = new Map(); // cell -> [{ x, z, ux, uz, left, right, mid }]
  for (const j of JUNCTIONS) {
    const arms = j.arms;
    if (arms.length === 2 && arms[0].ux * arms[1].ux + arms[0].uz * arms[1].uz < -0.82) continue;
    for (const a of arms) {
      let ext = 0;
      for (const b of arms) {
        const cos = a.ux * b.ux + a.uz * b.uz;
        const sin = Math.abs(a.ux * b.uz - a.uz * b.ux);
        if (b === a || cos > 0.94 || (cos < 0 && sin < 0.26)) continue; // merging, or the same road going on
        ext = Math.max(ext, (b.w / 2 + (a.w / 2) * Math.abs(cos)) / sin);
      }
      const mid = (ext > 0 ? Math.min(ext, 20) + CROSSWALK + STOP_SETBACK : 2) - STOP_SETBACK - CROSSWALK / 2;
      // how far each landing lies past the arm's curb lines (+ along (uz, -ux), the side the lateral offset counts up)
      const reach = (sign) => {
        const x = j.x + a.ux * mid + a.uz * sign * a.w / 2, z = j.z + a.uz * mid - a.ux * sign * a.w / 2;
        for (let d = 0; d <= CROSSWALK_REACH; d += 0.25) if (blockAt(x + a.uz * sign * d, z - a.ux * sign * d)) return d;
        return 0;
      };
      const l = { x: j.x, z: j.z, ux: a.ux, uz: a.uz, left: a.w / 2 + reach(-1), right: a.w / 2 + reach(1), mid };
      // Cached footprint centre and radius for the query below: a landing only ever contains points within this
      // Chebyshev box, so the box rejects most of the 1.76 M landing tests in the 2026-11-19 headless build (1.70 M,
      // 96.6 %) before the two dot products; it is the triangle-inequality bound of the rotated rectangle, so it can
      // never reject a hit.
      l._cx = l.x + l.ux * mid;
      l._cz = l.z + l.uz * mid;
      l._rad = CROSSWALK * 0.5 + Math.max(l.left, l.right) + 2.6;
      const ix = Math.floor((j.x + a.ux * mid) / LANDING_CELL);
      const iz = Math.floor((j.z + a.uz * mid) / LANDING_CELL);
      const k = ix * 100000 + iz;
      if (!landingGrid.has(k)) landingGrid.set(k, []);
      landingGrid.get(k).push(l);
    }
  }
  const clearOfCrosswalks = (x, z, r) => {
    const cwHalfR = CROSSWALK * 0.5 + r;
    const ix0 = Math.floor(x / LANDING_CELL);
    const iz0 = Math.floor(z / LANDING_CELL);
    for (let ix = ix0 - 1; ix <= ix0 + 1; ix++) {
      const row = ix * 100000;
      for (let iz = iz0 - 1; iz <= iz0 + 1; iz++) {
        const list = landingGrid.get(row + iz);
        if (!list) continue;
        for (const l of list) {
          const bx = x - l._cx, bz = z - l._cz;
          if (bx < -l._rad - 2 * r || bx > l._rad + 2 * r || bz < -l._rad - 2 * r || bz > l._rad + 2 * r) continue;
          const ox = x - l.x;
          const oz = z - l.z;
          const along = ox * l.ux + oz * l.uz;
          const side = ox * l.uz - oz * l.ux;
          if (Math.abs(along - l.mid) < cwHalfR && side > -l.left - 2.6 - r && side < l.right + 2.6 + r) return false;
        }
      }
    }
    return true;
  };

  // A signal pole may stand on a sidewalk 0.4 m clear of its curb, or in the middle of a median at least 1.8 m wide
  // (0.9 m clear: lanes keep LANE_CLEAR 1.2 m from their centrelines, which stand >= 1.2 m inside the curbs), 0.8 m
  // outside the nearest roadway (0.35 m left a few poles in lanes)
  const signalPoleSpot = (x, z, exactPark = false) => {
    const b = blockAt(x, z);
    if (SIGNAL_POLE_KEEPOUT.some(([kx, kz, r = SIGNAL_KEEPOUT_R]) => Math.hypot(x - kx, z - kz) < r)) return false;
    if (!b || b.underpass || inPlaza(x, z, 0.5, exactPark) || !isClearOfPoles(x, z, 1.4) || !clearOfRoads(x, z, 0.5) ||
      !clearOfCrosswalks(x, z, 0.15) || !clearOfRails(x, z, 0.22)) return false;
    const pad = b.median ? 0.9 : 0.4;
    for (const [ox, oz] of [[pad, 0], [-pad, 0], [0, pad], [0, -pad]]) {
      const q = blockAt(x + ox, z + oz);
      if (!q || !!q.median !== !!b.median) return false;
    }
    return true;
  };

  // Spots where a pole of the ordinary search stands in a turning curve of its junction or on a crosswalk landing,
  // closing an edge or disabling a plan (tools/audit-pruned-roads.mjs). The curves and the crosswalks that
  // pedestrian-routes.js keeps come from road-network.js, which is not built until the furniture is; building it
  // ahead costs ~450 ms of boot, and the general rules tried instead (stop lines of shallow crossings, the next
  // junction's mouth) moved 280-330 of the 1935 poles. So the six places that do close a turn are listed, each with
  // the 1.2 m steps of the search that stand within SIGNAL_KEEPOUT_R of it, and the search takes its next spot.
  const SIGNAL_KEEPOUT_R = 2.2;
  const SIGNAL_POLE_KEEPOUT = [
    [1975.9, 2613.7], // (unnamed) one-way out of Piłsudskiego: the [S] move from the Piłsudskiego carriageway
    [2005.4, 2616.1], // Piłsudskiego -> Inflancka [R] turn
    [-2092.3, 2448.7], // Górecka slip [R] (plan 115)
    [2875.3, -1991.9], // Bałtycka crosswalk landing (plan 194)
    [686.3, 2737.3, 1], // Krucza west: the landing of the crosswalk over the western arm (plan 136), and the spot
    [685.1, 2736.9, 1], // 1.2 m on that the search takes next
    [3923.2, -120.4] // Mogileńska crosswalk landing (plan 347)
  ];
  const cross = (ax, az, bx, bz) => ax * bz - az * bx;
  const setFacing = (x, y, z, fx, fz) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, Math.atan2(fx, fz), 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    return dummy.matrix.clone();
  };
  const SIGNAL_POLE_H = 4.2;
  const S1_Y = 3.55; // head centre: its red lamp at 3.82 m, the green at 3.28 m
  const PED_Y = 2.45;
  const signalHeadMatrix = (p, a) => setFacing(p.x + a.ux * 0.18, S1_Y, p.z + a.uz * 0.18, a.ux, a.uz);
  // Overhead mast-arm heads for approaches whose curb has no pole site. The head centre at 5.3 m leaves
  // 0.47 m below the 5.8 m tram contact wire; a 6.2 m mast or a 4.1-6.2 m sleeve on a reused pole carries the
  // 5.55 m arm over the nearest lane.
  const OVERHEAD_Y = 5.3;
  const OVERHEAD_MAST_H = 6.2;
  const OVERHEAD_ARM_Y = 5.55;
  const OVERHEAD_ARM_R = 0.045;
  const OVERHEAD_REACH = 12;
  // Table 7.2 (front face to stop line): 10.5 m for the 5.5 m row plus the 0.18 m from the head's centre to its face
  // and a 2 cm margin; the 15 m recommended value of that row is the ceiling (a 15-19 deg view from the lead car)
  const OVERHEAD_AHEAD_MIN = 10.7;
  const OVERHEAD_AHEAD_MAX = 15;
  // A span wire hangs the head from two stays that meet above it. The stays run at 10 m, above the 7.6 m tram
  // poles, 9.6 m railway portal masts and 8.9 m portal beams, so they may cross a track; only the head and the
  // vertical drop below them need the 2.22 m horizontal track clearance. Two 10 m masts (or sleeves on reused 4.2 m
  // poles) carry the stays.
  const OVERHEAD_SPAN_ALONG = [OVERHEAD_AHEAD_MIN, 12.5, 14, OVERHEAD_AHEAD_MAX];
  const SPAN_Y = 10;
  const SPAN_MAST_H = 10;
  const SPAN_REACH = 55;
  const SPAN_WIRE_R = 0.018;
  // A span may also bolt to two tram traction poles (7.6 m) when the ground search finds no feet. The stays then meet
  // at 7.2 m: above the 6.6 m tram span wires and below the pole tops, so they cross the track well above the 5.8 m
  // contact wire. Only the head and its vertical drop still need the 2.22 m horizontal track clearance.
  const SPAN_TRAM_TOP = 7.2;
  const armDir = new THREE.Vector3();
  const armUp = new THREE.Vector3(0, 1, 0);
  const armQuat = new THREE.Quaternion();

  function addSignalPole(p, timing = null) {
    addPole({ ...p, r: 0.08 });
    addFootprint(p.x, p.z, 0.3, 0.3, 'signal');
    addCollider(p.x, p.z, 0.08, 0.08, 0.1 + SIGNAL_POLE_H);
    dummy.position.set(p.x, 0.1 + SIGNAL_POLE_H / 2, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(0.055, SIGNAL_POLE_H, 0.055);
    dummy.updateMatrix();
    signalPoleMatrices.push(dummy.matrix.clone());
    if (timing) {
      signalPoleTimings.push(timing);
      signalPoleColliders.push(colliders[colliders.length - 1]);
    }
  }
  // Thicker mast for an overhead head: the same footprint/collider machinery, a taller shaft and a horizontal arm
  // reaching over the arriving lane. Only the foot is a player obstacle; the arm and head clear all road users.
  function addOverheadPole(p, height = OVERHEAD_MAST_H) {
    addPole({ ...p, r: 0.1 });
    addFootprint(p.x, p.z, 0.36, 0.36, 'signal');
    addCollider(p.x, p.z, 0.1, 0.1, 0.1 + height);
    dummy.position.set(p.x, 0.1 + height / 2, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(0.08, height, 0.08);
    dummy.updateMatrix();
    signalPoleMatrices.push(dummy.matrix.clone());
  }
  function addRod(from, to, radius) {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, len = Math.hypot(dx, dy, dz);
    if (len < 0.05) return;
    armDir.set(dx / len, dy / len, dz / len);
    armQuat.setFromUnitVectors(armUp, armDir);
    dummy.position.set((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
    dummy.quaternion.copy(armQuat);
    dummy.scale.set(radius, len, radius);
    dummy.updateMatrix();
    signalPoleMatrices.push(dummy.matrix.clone());
    dummy.rotation.set(0, 0, 0);
  }
  function addSignalArm(p, head) {
    addRod({ x: p.x, y: OVERHEAD_ARM_Y, z: p.z }, { x: head.x, y: OVERHEAD_ARM_Y, z: head.z }, OVERHEAD_ARM_R);
  }
  // Two stays from the anchor tops to a point above the head, plus the vertical drop to the S-1 centre. The stays
  // stay above the tram contact wire; the drop is over a real lane and keeps 2.22 m from every track axis.
  function addSpanWires(a, b, head, topY = SPAN_Y) {
    const top = { x: head.x, y: topY, z: head.z };
    addRod({ x: a.x, y: topY, z: a.z }, top, SPAN_WIRE_R);
    addRod({ x: b.x, y: topY, z: b.z }, top, SPAN_WIRE_R);
    addRod(top, { x: head.x, y: OVERHEAD_Y + 0.05, z: head.z }, SPAN_WIRE_R);
  }
  // A reused 4.2 m signal pole needs a sleeve up to the 5.55 m arm; the existing footing and collider stay as they are.
  function addMastExtension(p, height = OVERHEAD_MAST_H) {
    dummy.position.set(p.x, 4.1 + (height - 4.1) / 2, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(0.06, height - 4.1, 0.06);
    dummy.updateMatrix();
    signalPoleMatrices.push(dummy.matrix.clone());
  }
  function addPedestrianHead(p, fx, fz, isAvenue, timing) {
    const x = p.x + fx * 0.17, z = p.z + fz * 0.17;
    const m = setFacing(x, PED_Y, z, fx, fz);
    const signalIndex = (timing.index + 0.5) / Math.max(1, SIGNAL_PLANS.length);
    pedHeadMatrices.push(m);
    pedHeadTimings.push(timing);
    (isAvenue ? pedAveMatrices : pedStreetMatrices).push(m);
    (isAvenue ? pedAveTimings : pedStreetTimings).push(timing);
    (isAvenue ? pedAveIndices : pedStreetIndices).push(signalIndex);
    audioSignals.push({ x, y: PED_Y, z, isAvenue, signalTiming: timing });
  }

  const builtJunctions = new Set();
  for (const site of SIGNAL_SITES) {
    if (builtJunctions.has(site.junction)) continue;
    builtJunctions.add(site.junction);
    // Route pruning happens after furniture construction. Always build the same poles and footprints when a
    // world is rebuilt; its final walking network later disables the lenses and audio through the shared plan.
    const signalIndex = (site.timing.index + 0.5) / Math.max(1, SIGNAL_PLANS.length);
    const arms = site.arms || [];
    // Use the plan's original axis for heads and vehicles alike. Transitive angle clustering can join a curved
    // third arm to the main road even when its own direction belongs to the other phase.

    arms.forEach((a) => {
      const group0 = Math.abs(a.ux * site.timing.mainUx + a.uz * site.timing.mainUz) > 0.82;
      const half = a.w / 2;
      const rx = a.uz; // right of the traffic arriving over the arm (it travels along -u)
      const rz = -a.ux;
      // The corner: how far out along the arm its curbs clear the curbs of the roads crossing it
      let corner = 0;
      for (const b of arms) {
        if (b === a || Math.abs(a.ux * b.ux + a.uz * b.uz) > 0.82) continue;
        const den = cross(a.ux, a.uz, b.ux, b.uz);
        for (const side of [1, -1]) {
          for (const bs of [1, -1]) {
            const px = a.x + rx * half * side;
            const pz = a.z + rz * half * side;
            const qx = b.x + b.uz * (b.w / 2) * bs;
            const qz = b.z - b.ux * (b.w / 2) * bs;
            const t = cross(qx - px, qz - pz, b.ux, b.uz) / den;
            const s = cross(qx - px, qz - pz, a.ux, a.uz) / den;
            if (t > corner && t < 35 && s > -1) corner = t;
          }
        }
      }
      // Behind the crosswalk (CROSSWALK 4.3 m from the corner), by the stop line STOP_SETBACK further on, as Polish
      // signals stand: first in the gap between them, then level with the line and back from it. road-network.js runs
      // its turning curves from stop line to stop line and they cut the corners, so a pole 1-4 m past the corner stood
      // within a curve's 0.8 m clearance at 58 corners and cost 4.2 km of the network; further back along the curb only
      // the lanes pass it
      // The western and eastern Krucza approaches lie inside a park's bounds but outside its actual island.
      // The eastern approach requires dt >= 6.0 m to clear the right-turn curve into Zamenhofa (which at 4.8 m
      // blocked the turn and dropped the incoming edge).
      // Extending exact polygon outlines restores missing heads on sidewalks bordering parks across the city.
      // Unblocked approaches search from dt >= 6.0 m to clear turning curves (pathClear 0.8 m); Szelągowska requires
      // dt >= 8.4 m and Miliana dt >= 7.2 m to clear adjacent lanes, while Baraniaka drops side 1 to keep lane clearance.
      const isKruczaWest = Math.hypot(site.x - 700.6, site.z - 2745.7) < 1 && a.inbound && a.ux < -0.9;
      const isKruczaEast = Math.hypot(site.x - 700.6, site.z - 2745.7) < 1 && a.inbound && a.ux > 0.9;
      const isSzelagowska = Math.hypot(site.x - 397.0, site.z + 961.9) < 2 && a.name === 'Szelągowska';
      const isBaraniaka = Math.hypot(site.x - 3312.5, site.z - 1386.2) < 2 && a.name === 'Arcybiskupa Antoniego Baraniaka';
      const isMiliana = Math.hypot(site.x - 1378.6, site.z - 964.1) < 2 && a.name === 'Jerzego Miliana';
      const spot = (side) => {
        if (isBaraniaka && side === 1) return null;
        for (const back of [0.75, 1.0, 1.3]) {
          const minDt = isKruczaEast ? 6.0 : (CROSSWALK + 0.5);
          for (let dt = minDt; dt < 16; dt += 1.2) {
            const t = corner + dt;
            const x = a.x + a.ux * t + rx * (half + back) * side;
            const z = a.z + a.uz * t + rz * (half + back) * side;
            if (signalPoleSpot(x, z, isKruczaWest || isKruczaEast)) return { x, z };
          }
        }
        const exactMinDt = (isSzelagowska && side === 1) ? 8.4 : ((isMiliana && side === -1) ? 7.2 : 6.0);
        for (const back of [0.75, 1.0, 1.3]) {
          for (let dt = exactMinDt; dt < 16; dt += 1.2) {
            const t = corner + dt;
            const x = a.x + a.ux * t + rx * (half + back) * side;
            const z = a.z + a.uz * t + rz * (half + back) * side;
            if (signalPoleSpot(x, z, true)) return { x, z };
          }
        }
        return null;
      };
      const big = a.w >= 14.5 || a.lanes >= 3;
      let rightPole = false;
      const armPoles = [];
      signalArmPoles.set(a, { site, poles: armPoles, hasHead: false });
      for (const side of [1, -1]) {
        const p = spot(side);
        if (!p) continue;
        if (side === 1) rightPole = true;
        addSignalPole(p, site.timing);
        armPoles.push({ side, p });
        // vehicle head facing the arriving traffic: on the right, and on the left as a repeater on wide arms, or as the
        // only head where the right curb has no spot for a pole (a tram track or a crosswalk landing in the way)
        if (a.inbound && (side === 1 || a.w >= 12 || a.lanes >= 3 || !rightPole)) {
          const m = signalHeadMatrix(p, a);
          s1Matrices.push(m);
          s1Timings.push(site.timing);
          signalArmPoles.get(a).hasHead = true;
          vehicleHeadSites.push({ site, a, p, group0 });
          (group0 ? s1AveMatrices : s1StreetMatrices).push(m);
          (group0 ? s1AveTimings : s1StreetTimings).push(site.timing);
          (group0 ? s1AveIndices : s1StreetIndices).push(signalIndex);
          if (big) {
            backplateMatrices.push(m);
            backplateTimings.push(site.timing);
          }
        }
        // pedestrian head facing across the arm, for the people waiting on the other curb
        const fx = -rx * side;
        const fz = -rz * side;
        // these heads' WALK is the other group's; unplaced poles never become sound sources
        addPedestrianHead(p, fx, fz, !group0, site.timing);
      }
      // Street name plates for the corner buildings either side of the arm (1B)
      if (a.name) {
        for (const side of [1, -1]) {
          plateSites.push({ t: corner + 3.5, a, side });
        }
      }
    });
  }

  // The shared Dworzec zebra is generated after furniture, from two original same-phase arms. Their heads leave
  // its western refuge uncovered for walkers starting at the southern landing. This surveyed position is 6.68 m
  // from the rails and outside the actual refuge links (regression-tested with the completed walking network).
  // Register it before building that network so its shaft participates in obstacle and player collision checks.
  const dworzec = SIGNAL_SITES.find((site) => Math.hypot(site.x + 1566.1, site.z - 566.1) < 1);
  const refugePole = { x: -1580.5, z: 552 };
  let refugePoleBuilt = false;
  if (dworzec && signalPoleSpot(refugePole.x, refugePole.z)) {
    refugePoleBuilt = true;
    const dx = -1557.93 - refugePole.x, dz = 579.52 - refugePole.z;
    const length = Math.hypot(dx, dz);
    addSignalPole(refugePole, dworzec.timing);
    addPedestrianHead(refugePole, dx / length, dz / length, false, dworzec.timing);
  }

  // =========================================================================
  // 1B. STREET NAME PLATES ON THE CORNER BUILDINGS
  //     From the curb just past each signalised corner, a ray across the sidewalk finds the first building wall
  //     (buildingColliders: the city-block and landmark colliders main.js hands over) within 14 m; the plate goes on
  //     it at 3.3 m, facing the street it names: the small Poznań SIM plate in the Old Town and on streets under 10 m,
  //     the large one elsewhere, with the block's district on the strip. Nearby plates of one name are dropped; with no
  //     colliders (tests) there are no plates.
  // =========================================================================
  const WALL_CELL = 24;
  const wallGrid = new Map();
  for (const c of buildingColliders) {
    if ((c.minY ?? 0) > 1 || c.maxY < 5) continue;
    for (let ix = Math.floor(c.minX / WALL_CELL); ix <= Math.floor(c.maxX / WALL_CELL); ix++) {
      for (let iz = Math.floor(c.minZ / WALL_CELL); iz <= Math.floor(c.maxZ / WALL_CELL); iz++) {
        const k = ix * 100000 + iz;
        if (!wallGrid.has(k)) wallGrid.set(k, []);
        wallGrid.get(k).push(c);
      }
    }
  }
  // Entry of the ray o + d t (t > 0) into the box [-hx, hx] x [-hz, hz]: { t, ax (0 x, 1 z), s (the face's sign) }
  function slab(ox, oz, dx, dz, hx, hz) {
    let t0 = -Infinity;
    let t1 = Infinity;
    let ax = 0;
    let s = 1;
    for (const [o, d, h, axis] of [[ox, dx, hx, 0], [oz, dz, hz, 1]]) {
      if (Math.abs(d) < 1e-9) {
        if (o < -h || o > h) return null;
        continue;
      }
      const a = (-h - o) / d;
      const b = (h - o) / d;
      const enter = Math.min(a, b);
      if (enter > t0) {
        t0 = enter;
        ax = axis;
        s = d > 0 ? -1 : 1;
      }
      t1 = Math.min(t1, Math.max(a, b));
    }
    return t0 <= t1 && t0 > 0 ? { t: t0, ax, s } : null;
  }
  function wallHit(x, z, dx, dz, reach) {
    let best = null;
    const seen = new Set();
    const ex = x + dx * reach;
    const ez = z + dz * reach;
    for (let ix = Math.floor(Math.min(x, ex) / WALL_CELL); ix <= Math.floor(Math.max(x, ex) / WALL_CELL); ix++) {
      for (let iz = Math.floor(Math.min(z, ez) / WALL_CELL); iz <= Math.floor(Math.max(z, ez) / WALL_CELL); iz++) {
        for (const c of wallGrid.get(ix * 100000 + iz) || []) {
          if (seen.has(c)) continue;
          seen.add(c);
          let h;
          let nx;
          let nz;
          if (c.obb) {
            // world -> the box's own frame: its x axis runs along (cs, -sn), its z axis along (sn, cs)
            const { cx, cz, hx, hz, cs, sn } = c.obb;
            const ox = x - cx;
            const oz = z - cz;
            h = slab(ox * cs - oz * sn, ox * sn + oz * cs, dx * cs - dz * sn, dx * sn + dz * cs, hx, hz);
            if (!h) continue;
            nx = h.ax === 0 ? h.s * cs : h.s * sn;
            nz = h.ax === 0 ? -h.s * sn : h.s * cs;
          } else {
            const cx = (c.minX + c.maxX) / 2;
            const cz = (c.minZ + c.maxZ) / 2;
            h = slab(x - cx, z - cz, dx, dz, (c.maxX - c.minX) / 2, (c.maxZ - c.minZ) / 2);
            if (!h) continue;
            nx = h.ax === 0 ? h.s : 0;
            nz = h.ax === 0 ? 0 : h.s;
          }
          if (h.t <= reach && (!best || h.t < best.t)) best = { t: h.t, nx, nz };
        }
      }
    }
    return best;
  }
  // The Old Town as buildings.js draws it (OLD_TOWN_BOX: Stare Miasto east of al. Marcinkowskiego, with Garbary and
  // Chwaliszewo), and Ostrów Tumski / Śródka within 650 m of the Katedra
  const OLD_TOWN_BOX = { x0: -330, x1: 900, z0: -900, z1: 600 };
  const KATEDRA = LANDMARK_SITES && LANDMARK_SITES.Katedra;
  const inOldTown = (b, x, z) =>
    (b.district === 'Stare Miasto' && x > OLD_TOWN_BOX.x0 && x < OLD_TOWN_BOX.x1 && z > OLD_TOWN_BOX.z0 && z < OLD_TOWN_BOX.z1) ||
    (!!KATEDRA && Math.hypot(x - KATEDRA.x, z - KATEDRA.z) < 650);
  const plates = { small: { matrices: [], cells: [], labels: [], keys: [] }, large: { matrices: [], cells: [], labels: [], keys: [] } };
  const placedPlates = [];
  if (wallGrid.size) {
    for (const { t, a, side } of plateSites) {
      const rx = a.uz * side;
      const rz = -a.ux * side;
      const x = a.x + a.ux * t + rx * (a.w / 2 + 0.3);
      const z = a.z + a.uz * t + rz * (a.w / 2 + 0.3);
      const b = blockAt(x + rx * 0.6, z + rz * 0.6);
      if (!b) continue;
      const hit = wallHit(x, z, rx, rz, 14);
      // only a wall facing back to the street, not a party wall seen edge-on
      if (!hit || hit.nx * -rx + hit.nz * -rz < 0.7) continue;
      const wx = x + rx * hit.t + hit.nx * 0.03;
      const wz = z + rz * hit.t + hit.nz * 0.03;
      if (placedPlates.some((p) => p.name === a.name && Math.hypot(p.x - wx, p.z - wz) < 25)) continue;
      placedPlates.push({ x: wx, z: wz, name: a.name });
      const set = plates[a.w < 10 || inOldTown(b, wx, wz) ? 'small' : 'large'];
      const label = plateLabel(a.name, b.district);
      const key = `${label.kind}|${label.name}|${label.district}`;
      let cell = set.keys.indexOf(key);
      if (cell < 0) {
        cell = set.keys.push(key) - 1;
        set.labels.push(label);
      }
      set.cells.push(cell % 8, Math.floor(cell / 8));
      set.matrices.push(setFacing(wx, 3.3, wz, hit.nx, hit.nz));
    }
  }
  const plateCount = plates.small.matrices.length + plates.large.matrices.length;

  // =========================================================================
  // 2. STREETLIGHTS ALONG EVERY CURB, BY STREET CLASS
  //    Walked along the true curb edges of every city block (BLOCKS poly), whatever their bearing, and verified with
  //    blockAt(x, z) so no pole ever stands in a roadway. Each edge takes the class of the road it fronts
  //    (nearestRoads): main streets (>= 12.5 m curb to curb, three lanes or more, or a trunk road) get 10 m LED bent
  //    masts every ~34 m, other streets 7 m ones every ~30 m, except in the Old Town and on Ostrów Tumski, where they
  //    get the historic gas lanterns Poznań still lights, every ~22 m. Poles stand ~1 m inside the curb, their
  //    footprints clear of the lanes (LANE_CLEAR).
  // =========================================================================
  const streetClass = (b, mx, mz, outX, outZ) => {
    const near = nearestRoads(mx + outX * 3, mz + outZ * 3, 18);
    const r = near.length ? near[0].road : null;
    if (r && (r.w >= 12.5 || r.lanes >= 3 || r.highway)) return 'main';
    return inOldTown(b, mx, mz) ? 'old' : 'side';
  };

  // Curb edges >= 24 m long that front an open roadway: { b, p0, dx, dz, len, inx, inz, outX, outZ, cls }
  const curbEdges = [];
  for (const b of BLOCKS) {
    if (!b || !b.poly || b.poly.length < 3 || b.median || b.park > 0.6) continue;
    const poly = b.poly;
    for (let i = 0; i < poly.length; i++) {
      const p0 = poly[i];
      const p1 = poly[(i + 1) % poly.length];
      const dx = p1.x - p0.x;
      const dz = p1.z - p0.z;
      const len = Math.hypot(dx, dz);
      if (len < 24) continue;
      const mx = (p0.x + p1.x) * 0.5;
      const mz = (p0.z + p1.z) * 0.5;
      // Inward normal (into the sidewalk block) and outward normal (into the roadway)
      let inx = -dz / len;
      let inz = dx / len;
      if (blockAt(mx + inx * 1.6, mz + inz * 1.6) !== b) {
        inx = -inx;
        inz = -inz;
      }
      if (blockAt(mx + inx * 1.6, mz + inz * 1.6) !== b) continue;
      // Confirm this curb edge fronts an open roadway
      if (blockAt(mx - inx * 2.5, mz - inz * 2.5)) continue;
      curbEdges.push({ b, p0, dx, dz, len, inx, inz, outX: -inx, outZ: -inz, cls: streetClass(b, mx, mz, -inx, -inz) });
    }
  }

  const distPointToSeg = (px, pz, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
    if (len2 < 1e-12) return Math.hypot(px - ax, pz - az);
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2));
    return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
  };
  // The block's curb edges in a 4 m grid, built once per block for this street-details build. blockCurbDist and
  // nearestCurbFrame ask one outline again and again (up to 478 times: 32.7 k mapped trees and 24.5 k lamp checks in
  // the 2026-11-11 build), and the grid narrows both to the edges within a cell or two of the point. The per-edge
  // arithmetic is unchanged; only the edges that can win are tested.
  const curbEdgeIndexes = new Map();
  function curbEdgeIndex(b) {
    let idx = curbEdgeIndexes.get(b);
    if (idx) return idx;
    const poly = b.poly;
    const n = poly.length;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of poly) {
      if (p.x < x0) x0 = p.x;
      if (p.x > x1) x1 = p.x;
      if (p.z < z0) z0 = p.z;
      if (p.z > z1) z1 = p.z;
    }
    // 8 m of margin so a tree or lamp standing on the sidewalk outside the curb bbox still starts inside the grid
    // (nearestCurbFrame's ring bound needs the query point in its own cell; farther points take the full scan)
    // 32 m cells: nearestCurbFrame's ring search is what this grid is for, and its 22,257 queries in the 2026-11-19
    // headless build visited 18.1 M cells for just 86 k edges at 4 m. At 32 m the same searches visit 0.57 M cells
    // (235 k edges: the coarser cell holds more of the outline), and the built grids shrink from 9.0 M to 0.14 M cells
    // (36 MB to 0.6 MB of offsets). blockCurbDist's 24.8 k reach queries scan 1-4 of these cells and 57 k edges.
    const cell = 32;
    x0 -= 8;
    z0 -= 8;
    x1 += 8;
    z1 += 8;
    const cols = Math.max(1, Math.ceil((x1 - x0) / cell));
    const rows = Math.max(1, Math.ceil((z1 - z0) / cell));
    const col = (x) => Math.max(0, Math.min(cols - 1, Math.floor((x - x0) / cell)));
    const row = (z) => Math.max(0, Math.min(rows - 1, Math.floor((z - z0) / cell)));
    const file = (i, at) => {
      const a = poly[i], c = poly[(i + 1) % n];
      const i0 = col(Math.min(a.x, c.x)), i1 = col(Math.max(a.x, c.x));
      const j0 = row(Math.min(a.z, c.z)), j1 = row(Math.max(a.z, c.z));
      for (let ix = i0; ix <= i1; ix++) for (let jz = j0; jz <= j1; jz++) at(jz * cols + ix);
    };
    const valid = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const a = poly[i], c = poly[(i + 1) % n];
      if (Math.hypot(c.x - a.x, c.z - a.z) >= 1e-6) valid[i] = 1;
    }
    const starts = new Int32Array(cols * rows + 1);
    for (let i = 0; i < n; i++) file(i, (c) => { starts[c + 1]++; });
    for (let c = 0; c < cols * rows; c++) starts[c + 1] += starts[c];
    const edges = new Int32Array(starts[cols * rows]);
    const fill = starts.slice(0, cols * rows);
    for (let i = 0; i < n; i++) file(i, (c) => { edges[fill[c]++] = i; });
    idx = {
      poly, x0, z0, x1, z1, cell, cols, rows, starts, edges, valid, frames: new Array(n),
      stamp: new Int32Array(n), query: 0
    };
    curbEdgeIndexes.set(b, idx);
    return idx;
  }
  // With a reach the answer is only ever compared against it: return the first edge closer than reach, or Infinity.
  const blockCurbDist = (px, pz, b, reach = 0) => {
    let best = Infinity;
    if (reach > 0) {
      const idx = curbEdgeIndex(b);
      const poly = idx.poly;
      const i0 = Math.max(0, Math.min(idx.cols - 1, Math.floor((px - reach - idx.x0) / idx.cell)));
      const i1 = Math.max(0, Math.min(idx.cols - 1, Math.floor((px + reach - idx.x0) / idx.cell)));
      const j0 = Math.max(0, Math.min(idx.rows - 1, Math.floor((pz - reach - idx.z0) / idx.cell)));
      const j1 = Math.max(0, Math.min(idx.rows - 1, Math.floor((pz + reach - idx.z0) / idx.cell)));
      const q = ++idx.query;
      for (let ix = i0; ix <= i1 && best >= reach; ix++) {
        for (let iz = j0; iz <= j1 && best >= reach; iz++) {
          const c = iz * idx.cols + ix;
          for (let k = idx.starts[c], end = idx.starts[c + 1]; k < end; k++) {
            const i = idx.edges[k];
            if (idx.stamp[i] === q) continue;
            idx.stamp[i] = q;
            const p1 = poly[i], p2 = poly[(i + 1) % poly.length];
            const d = distPointToSeg(px, pz, p1.x, p1.z, p2.x, p2.z);
            if (d < best) best = d;
            if (best < reach) return best;
          }
        }
      }
    } else {
      for (let i = 0; i < b.poly.length; i++) {
        const p1 = b.poly[i], p2 = b.poly[(i + 1) % b.poly.length];
        const d = distPointToSeg(px, pz, p1.x, p1.z, p2.x, p2.z);
        if (d < best) best = d;
      }
    }
    if (b.tramCut) {
      for (const [ax, az, bx, bz] of b.tramCut.segs) {
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 1e-6) continue;
        const half = b.tramCut.half;
        const ux = ((bx - ax) / len) * half, uz = ((bz - az) / len) * half;
        const quad = [
          { x: ax - ux + uz, z: az - uz - ux },
          { x: bx + ux + uz, z: bz + uz - ux },
          { x: bx + ux - uz, z: bz + uz + ux },
          { x: ax - ux - uz, z: az - uz + ux }
        ];
        for (let i = 0; i < 4; i++) {
          const q1 = quad[i], q2 = quad[(i + 1) % 4];
          const d = distPointToSeg(px, pz, q1.x, q1.z, q2.x, q2.z);
          if (d < best) best = d;
        }
      }
    }
    return Math.min(best, tramSurfaceClearance(px, pz, reach || best));
  };
  // Design choice: minimum clearance from curb face to pole surface: >= 0.50 m (reflecting Polish urban road practice)
  const CURB_CLEARANCE = 0.50;
  // The box-edge lamp and tree rows stop at the hand-placed satellite malls instead of running under them (2026-11-19
  // record, Franowo/Selgros). 0.45 m covers the 0.45 m LED footprint's 0.32 m half-diagonal and the 0.8 m luminaire's
  // 0.4 m half-length measured from its centre; the rectangles approximate an OSM outline to about a fifth of its area,
  // so a small margin inside the drawn wall is enough for both the pole and a tree pit.
  const SATELLITE_KEEP = 0.45;

  const LAMP_CLASS = { main: { scale: 1, sp: 34 }, side: { scale: 0.7, sp: 30 } };
  const GAS_SP = 22;
  const mastMatrices = [];
  const ledHeadMatrices = [];
  const gasPostMatrices = [];
  const lampCount = { main: 0, side: 0, old: 0 };
  const placedLamps = [];
  const gasCheckCandidate = (edge, f, inDist) => {
    const { p0, dx, dz, inx, inz, outX, outZ } = edge;
    const cx = p0.x + dx * f;
    const cz = p0.z + dz * f;
    const px = cx + inx * inDist;
    const pz = cz + inz * inDist;
    if (!isOnSidewalk(px, pz, 0.5) || blockAt(cx + outX * 2.2, cz + outZ * 2.2) || !isClearOfPoles(px, pz, 5.2) ||
      !clearOfRoads(px, pz, 0.25) || !clearOfCrosswalks(px, pz, 0.2) || !clearOfRails(px, pz, 0.29)) return null;
    return { px, pz, cx, cz, f, inDist };
  };
  const ledCheckCandidate = (edge, scale, f, inDist) => {
    const { p0, dx, dz, inx, inz, outX, outZ } = edge;
    const cx = p0.x + dx * f;
    const cz = p0.z + dz * f;
    const lx = cx + inx * inDist;
    const lz = cz + inz * inDist;
    const headX = lx + outX * LED_REACH * scale;
    const headZ = lz + outZ * LED_REACH * scale;
    if (
      !isOnSidewalk(lx, lz, 0.55) ||
      !clearOfRoads(lx, lz, 0.3) ||
      !clearOfCrosswalks(lx, lz, 0.225) ||
      blockAt(cx + outX * 2.5, cz + outZ * 2.5) ||
      blockAt(headX, headZ) ||
      !isClearOfPoles(lx, lz, 6.5) ||
      !clearOfRails(lx, lz, 0.32) ||
      satelliteClearance(lx, lz, SATELLITE_KEEP) < SATELLITE_KEEP ||
      satelliteClearance(headX, headZ, SATELLITE_KEEP) < SATELLITE_KEEP ||
      Math.hypot(lx - 3191.5, lz - 1609.5) < 3 ||
      Math.hypot(lx - 2522.4, lz - 1006.9) < 3 ||
      Math.hypot(lx - 2115.2, lz - 1908.0) < 3 ||
      // Keep LED poles off straightened chord cuts that bow past roadClearance (Szelągowska, Maczka, Szeherezady, Dąbrowskiego)
      Math.hypot(lx - 406.1, lz - -980.6) < 3 ||
      Math.hypot(lx - -1105.5, lz - -1857.5) < 3 ||
      Math.hypot(lx - -6856.0, lz - -145.3) < 3 ||
      Math.hypot(lx - -6869.0, lz - -114.8) < 3 ||
      Math.hypot(lx - -3961.2, lz - -1257.2) < 3
    ) {
      return null;
    }
    return { lx, lz, headX, headZ, cx, cz, f, inDist };
  };
  for (const edge of curbEdges) {
    const { b, p0, dx, dz, len, inx, inz, outX, outZ, cls } = edge;
    if (cls === 'old') {
      const poleRadius = 0.20;
      const reqDist = poleRadius + CURB_CLEARANCE;
      const m = Math.max(1, Math.floor(len / GAS_SP));
      for (let j = 0; j < m; j++) {
        const nomF = (j + 0.5) / m;
        const nom = gasCheckCandidate(edge, nomF, 0.9);
        if (!nom) continue;
        let placed = nom;
        if (blockCurbDist(nom.px, nom.pz, b, reqDist) < reqDist) {
          placed = null;
          for (let s = 0.5; s <= 8.0; s += 0.5) {
            for (const dir of [1, -1]) {
              const f = nomF + (dir * s) / len;
              if (f < 0.05 || f > 0.95) continue;
              const cand = gasCheckCandidate(edge, f, 0.9);
              if (cand && blockCurbDist(cand.px, cand.pz, b, reqDist) >= reqDist) { placed = cand; break; }
            }
            if (placed) break;
          }
          if (!placed) {
            for (const delta of [0.05, -0.05, 0.10, -0.10, 0.15, -0.15, 0.20, -0.20]) {
              const cand = gasCheckCandidate(edge, nomF, 0.9 + delta);
              if (cand && blockCurbDist(cand.px, cand.pz, b, reqDist) >= reqDist) { placed = cand; break; }
            }
          }
        }
        if (!placed) continue;
        const { px, pz } = placed;
        const pole = { x: px, z: pz, r: 0.18 };
        addPole(pole);
        const fpIdx = footprints.length;
        addFootprint(px, pz, 0.4, 0.4, 'gas');
        const colIdx = colliders.length;
        addCollider(px, pz, 0.18, 0.18, 4.36);
        dummy.position.set(px, 0.18, pz);
        dummy.rotation.set(0, Math.atan2(dx, dz), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        const matIdx = gasPostMatrices.length;
        gasPostMatrices.push(dummy.matrix.clone());
        const siteIdx = streetPointSites.length;
        streetPointSites.push({ x: px, y: 3.86, z: pz, color: 0xffd9a0, intensity: 27, dist: 13.5 });
        placedLamps.push({ type: 'gas', edge, nomF, reqDist, pole, fpIdx, colIdx, matIdx, siteIdx });
        lampCount.old++;
      }
      continue;
    }
    const { scale, sp } = LAMP_CLASS[cls];
    const armYaw = Math.atan2(-outZ, outX);
    const poleRadius = 0.14 * scale;
    const reqDist = poleRadius + CURB_CLEARANCE;
    const n = Math.max(1, Math.floor(len / sp));
    for (let i = 0; i < n; i++) {
      const nomF = (i + 0.5) / n;
      const nom = ledCheckCandidate(edge, scale, nomF, 1.08);
      if (!nom) continue;

      let placed = nom;
      if (blockCurbDist(nom.lx, nom.lz, b, reqDist) < reqDist) {
        placed = null;
        // 1. Prefer moving pole further onto the sidewalk (or centering on narrow island)
        for (const delta of [0.05, 0.10, 0.15, 0.20, 0.25, -0.05, -0.10, -0.15, -0.20]) {
          const cand = ledCheckCandidate(edge, scale, nomF, 1.08 + delta);
          if (cand && blockCurbDist(cand.lx, cand.lz, b, reqDist) >= reqDist) {
            placed = cand; break;
          }
        }
        // 2. Try sliding along the curb edge
        if (!placed) {
          for (let s = 0.5; s <= 12.0; s += 0.5) {
            for (const dir of [1, -1]) {
              const f = nomF + (dir * s) / len;
              if (f < 0.05 || f > 0.95) continue;
              const cand = ledCheckCandidate(edge, scale, f, 1.08);
              if (cand && blockCurbDist(cand.lx, cand.lz, b, reqDist) >= reqDist) {
                placed = cand; break;
              }
            }
            if (placed) break;
          }
        }
        // 3. Try combining normal offset and sliding
        if (!placed) {
          for (let s = 0.5; s <= 8.0; s += 0.5) {
            for (const dir of [1, -1]) {
              const f = nomF + (dir * s) / len;
              if (f < 0.05 || f > 0.95) continue;
              for (const delta of [0.10, 0.20, -0.10, 0.30, -0.20]) {
                const cand = ledCheckCandidate(edge, scale, f, 1.08 + delta);
                if (cand && blockCurbDist(cand.lx, cand.lz, b, reqDist) >= reqDist) {
                  placed = cand; break;
                }
              }
              if (placed) break;
            }
            if (placed) break;
          }
        }
      }
      if (!placed) continue;
      const { lx, lz, headX, headZ } = placed;
      const pole = { x: lx, z: lz, r: 0.14 };
      addPole(pole);
      const fpIdx = footprints.length;
      addFootprint(lx, lz, 0.45, 0.45, 'led');
      const colIdx = colliders.length;
      addCollider(lx, lz, 0.14, 0.14, 0.1 + 8.6 * scale);
      dummy.position.set(lx, 0.1, lz);
      dummy.rotation.set(0, armYaw, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      const matIdx = mastMatrices.length;
      mastMatrices.push(dummy.matrix.clone());
      ledHeadMatrices.push(dummy.matrix.clone());
      dummy.scale.set(1, 1, 1);
      const siteIdx = ledLampSites.length;
      ledLampSites.push({
        x: headX,
        y: 0.1 + 9.9 * scale,
        z: headZ,
        tx: lx + outX * 3.4,
        tz: lz + outZ * 3.4
      });
      placedLamps.push({ type: 'led', cls, edge, nomF, scale, armYaw, reqDist, pole, fpIdx, colIdx, matIdx, siteIdx });
      lampCount[cls]++;
    }
  }

  function addMatrixArrayInstanced(geo, mat, matrices, castShadow = true, attrs = null) {
    if (matrices.length === 0) return null;
    let g = geo;
    if (attrs) {
      g = geo.clone();
      for (const [key, { size, data }] of Object.entries(attrs)) {
        g.setAttribute(key, new THREE.InstancedBufferAttribute(new Float32Array(data), size));
      }
    }
    const inst = new THREE.InstancedMesh(g, mat, matrices.length);
    if (castShadow && !mat.isMeshBasicNodeMaterial && mat.type !== 'MeshBasicNodeMaterial' && !mat.transparent) {
      inst.castShadow = true;
      inst.receiveShadow = true;
    }
    for (let i = 0; i < matrices.length; i++) {
      inst.setMatrixAt(i, matrices[i]);
    }
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
    return inst;
  }

  const signalAttrs = (data) => ({ signalIndex: { size: 1, data } });
  const staticSignalMeshes = {
    poles: addMatrixArrayInstanced(unitCyl, signalPoleMat, signalPoleMatrices),
    s1: addMatrixArrayInstanced(s1HousingGeo, signalHousingMat, s1Matrices),
    backplate: addMatrixArrayInstanced(backplateGeo, signalHousingMat, backplateMatrices),
    backplateBorder: addMatrixArrayInstanced(backplateBorderGeo, backplateBorderMat, backplateMatrices),
    s1Ave: addMatrixArrayInstanced(s1LensGeo, aveSignalLensMat, s1AveMatrices, false, signalAttrs(s1AveIndices)),
    s1Street: addMatrixArrayInstanced(s1LensGeo, streetSignalLensMat, s1StreetMatrices, false, signalAttrs(s1StreetIndices)),
    ped: addMatrixArrayInstanced(pedHousingGeo, signalHousingMat, pedHeadMatrices),
    pedAve: addMatrixArrayInstanced(pedPanelGeo, aveWalkMat, pedAveMatrices, false, signalAttrs(pedAveIndices)),
    pedStreet: addMatrixArrayInstanced(pedPanelGeo, streetWalkMat, pedStreetMatrices, false, signalAttrs(pedStreetIndices))
  };
  for (const [size, set] of Object.entries(plates)) {
    if (!set.matrices.length) continue;
    const { w, h, cell: px } = PLATE_SIZES[size];
    const atlas = createPlateAtlas(set.labels, px);
    const plateMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.45 });
    const cell = attribute('plateCell', 'vec2');
    // canvas row 0 is the texture's top (flipY)
    plateMat.colorNode = texture(atlas.tex, uv().add(vec2(cell.x, float(atlas.rows - 1).sub(cell.y))).div(vec2(atlas.cols, atlas.rows)));
    addMatrixArrayInstanced(new THREE.PlaneGeometry(w, h).translate(0, 0, 0.013), plateMat, set.matrices, false,
      { plateCell: { size: 2, data: set.cells } });
    addMatrixArrayInstanced(new THREE.BoxGeometry(w, h, 0.024), plateBackMat, set.matrices, false);
  }

  // =========================================================================
  // 3. CURBSIDE FURNITURE
  //    Tall red hydrants near the end of about every other curb edge, Poczta Polska post boxes now and then, parking
  //    machines on the side streets of the paid parking zone (Stare Miasto, Jeżyce, Łazarz, Wilda) and rows of
  //    bollards keeping cars off the sidewalks of the Old Town and side streets of the centre, 7-12 m from each corner
  //    (clear of the crosswalk landings). All stand within ~1 m of the curb, inside the walking lines
  //    (pedestrian-routes.js: 1.7 and 2.8 m in), and each is an obstacle footprint.
  // =========================================================================
  const curbSpot = (e, u, inset) => ({ x: e.p0.x + e.dx * u + e.inx * inset, z: e.p0.z + e.dz * u + e.inz * inset });
  const yawIn = (e) => Math.atan2(e.inx, e.inz);
  const hydrantMatrices = [];
  const postBoxMatrices = [];
  const parkingMatrices = [];
  const bollardMatrices = [];
  const PARKING_ZONE = new Set(['Stare Miasto', 'Jeżyce', 'Łazarz', 'Wilda']);
  const FURNITURE_TOP = { hydrant: [0.14, 1.46], postbox: [0.2, 1.56], parking: [0.2, 1.76], bollard: [0.07, 1.13] };
  const placedCurb = [];
  const place = (list, p, yaw, w, kind, clear, edge = null, u = 0, inset = 0) => {
    if (!isClearOfPoles(p.x, p.z, clear) || !clearOfRoads(p.x, p.z, w / 2 + 0.05) || !clearOfCrosswalks(p.x, p.z, w / 2) ||
      !clearOfRails(p.x, p.z, w * 0.71) ||
      // Keep curbside furniture clear of chord cuts where a lane sweeps close to curb (Park Rataje border, Wiejska)
      Math.hypot(p.x - 2027.8, p.z - 1970.1) < 3 ||
      Math.hypot(p.x - 2757.0, p.z - -1490.1) < 3) return false;
    const pole = { ...p, r: FURNITURE_TOP[kind][0] };
    addPole(pole);
    const fpIdx = footprints.length;
    addFootprint(p.x, p.z, w, w, kind);
    const colIdx = colliders.length;
    addCollider(p.x, p.z, FURNITURE_TOP[kind][0], FURNITURE_TOP[kind][0], FURNITURE_TOP[kind][1]);
    dummy.position.set(p.x, 0.2, p.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    const matIdx = list.length;
    list.push(dummy.matrix.clone());
    placedCurb.push({ list, p, e: edge, u, inset, yaw, w, kind, clear, pole, fpIdx, colIdx, matIdx });
    return true;
  };
  for (const e of curbEdges) {
    const { p0, len, b, cls } = e;
    if (len >= 30 && hashPos(p0.x, 5.3, p0.z) >= 0.45) {
      const p = curbSpot(e, 0.14, 0.8);
      if (isOnSidewalk(p.x, p.z, 0.45)) place(hydrantMatrices, p, yawIn(e), 0.35, 'hydrant', 1.5, e, 0.14, 0.8);
    }
    if (len >= 30 && hashPos(p0.x, 7.7, p0.z) < 0.08) {
      const p = curbSpot(e, 0.62, 0.8);
      if (isOnSidewalk(p.x, p.z, 0.45)) place(postBoxMatrices, p, yawIn(e), 0.4, 'postbox', 1.5, e, 0.62, 0.8);
    }
    if (cls !== 'main' && len >= 40 && PARKING_ZONE.has(b.district) && hashPos(p0.z, 2.1, p0.x) < 0.45) {
      const p = curbSpot(e, 0.33, 0.7);
      if (isOnSidewalk(p.x, p.z, 0.45)) place(parkingMatrices, p, yawIn(e), 0.4, 'parking', 1.5, e, 0.33, 0.7);
    }
    if ((cls === 'old' || (cls === 'side' && b.district === 'Stare Miasto')) && len >= 30 && hashPos(p0.x, 9.4, p0.z) < 0.6) {
      for (const fromEnd of [7, 8.25, 9.5, 10.75, 12]) {
        for (const u of [fromEnd / len, 1 - fromEnd / len]) {
          const p = curbSpot(e, u, 0.35);
          if (isOnSidewalk(p.x, p.z, 0.2)) place(bollardMatrices, p, 0, 0.18, 'bollard', 0.9, e, u, 0.35);
        }
      }
    }
  }
  // Polish above-ground hydrant: a flanged foot, a tall red barrel with a white reflective band, two outlets and a
  // domed cap with the operating nut. The barrel and upper ring are open where they meet the foot, the band and the
  // dome; the dome keeps the 10-sided silhouette but three height rings (a 26 cm cap, sub-pixel at 2 m). That takes the
  // 5,144 hydrants from 266 to 186 triangles each (1.37 M to 0.96 M citywide) without touching the outline.
  const hydrantGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.16, 0.16, 0.06, 10).translate(0, 0.03, 0),
    new THREE.CylinderGeometry(0.1, 0.1, 0.92, 10, 1, true).translate(0, 0.52, 0),
    new THREE.CylinderGeometry(0.13, 0.13, 0.16, 10, 1, true).translate(0, 0.98, 0),
    new THREE.SphereGeometry(0.13, 10, 3, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.06, 0),
    new THREE.CylinderGeometry(0.03, 0.03, 0.08, 6).translate(0, 1.22, 0),
    new THREE.CylinderGeometry(0.045, 0.045, 0.3, 8).rotateZ(Math.PI / 2).translate(0, 0.78, 0)
  ].map((g) => g.toNonIndexed()));
  const hydrantBandGeo = new THREE.CylinderGeometry(0.103, 0.103, 0.08, 10, 1, true).translate(0, 0.9, 0);
  const hydrantMat = new THREE.MeshStandardNodeMaterial({ color: 0xc21a1e, roughness: 0.45, metalness: 0.3 });
  const reflectiveWhiteMat = new THREE.MeshStandardNodeMaterial({ color: 0xf2f2ee, roughness: 0.3 });
  // Poczta Polska post box: a red box with a rounded top on a dark post, its slot and a yellow band on the front
  const postBoxGeo = mergeGeometries([
    new THREE.BoxGeometry(0.4, 0.5, 0.3).translate(0, 1.05, 0),
    new THREE.CylinderGeometry(0.15, 0.15, 0.4, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.4, 1).translate(0, 1.3, 0)
  ].map((g) => g.toNonIndexed()));
  const postBoxPostGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.045, 0.045, 0.82, 8).translate(0, 0.41, 0),
    new THREE.BoxGeometry(0.28, 0.025, 0.02).translate(0, 1.18, 0.152)
  ].map((g) => g.toNonIndexed()));
  const postBoxBandGeo = new THREE.PlaneGeometry(0.4, 0.07).translate(0, 0.95, 0.151);
  const postBoxMat = new THREE.MeshStandardNodeMaterial({ color: 0xc8161d, roughness: 0.42, metalness: 0.35 });
  const yellowMat = new THREE.MeshStandardNodeMaterial({ color: 0xf5c400, roughness: 0.4 });
  // Parking machine: a grey cabinet facing the sidewalk with a sloped head, a screen and a blue "P" panel
  const parkingGeo = mergeGeometries([
    new THREE.BoxGeometry(0.36, 1.45, 0.26).translate(0, 0.725, 0),
    new THREE.BoxGeometry(0.4, 0.12, 0.32).translate(0, 1.5, 0)
  ].map((g) => g.toNonIndexed()));
  const parkingPanelGeo = new THREE.PlaneGeometry(0.2, 0.2).translate(0, 1.32, 0.131);
  const parkingScreenGeo = new THREE.PlaneGeometry(0.2, 0.13).translate(0, 1.08, 0.131);
  const parkingMat = new THREE.MeshStandardNodeMaterial({ color: 0x8e959c, roughness: 0.4, metalness: 0.6 });
  const parkingPanelMat = new THREE.MeshStandardNodeMaterial({ color: 0x1f4fa8, roughness: 0.4 });
  const screenMat = new THREE.MeshStandardNodeMaterial({ color: 0x1c2a2e, roughness: 0.15, metalness: 0.2 });
  // Bollard: a 0.9 m cast-iron post with a domed top and a white reflective ring. The post is open at both ends (the
  // foot is in the pavement, the top inside the cap) and the cap has 8 x 3 rings, so 1,981 bollards cost 56 rather than
  // 88 triangles each.
  const bollardGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.06, 0.07, 0.86, 8, 1, true).translate(0, 0.43, 0),
    new THREE.SphereGeometry(0.065, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.86, 0)
  ].map((g) => g.toNonIndexed()));
  const bollardRingGeo = new THREE.CylinderGeometry(0.063, 0.063, 0.06, 8, 1, true).translate(0, 0.74, 0);

  // =========================================================================
  // 3B. KIOSKS AND ADVERTISING COLUMNS ON WIDE SIDEWALKS
  //     Only where the sidewalk is wide: 3.8 m or more from the curb (beyond both walking lines) and clear of the
  //     block's lot rects (the property line; frontage frames turned into place), spaced well apart. Press kiosks,
  //     flower stands and słupy ogłoszeniowe (posters wrapped round a green cast-iron column).
  // =========================================================================
  const lotCache = new Map();
  const lotsOf = (b) => {
    if (!lotCache.has(b)) {
      lotCache.set(b, (b.frames || [[0, 0, 0, b.rects || []]]).flatMap(([th, px, pz, rects]) =>
        rects.map((r) => ({ cs: Math.cos(th), sn: Math.sin(th), px, pz, r }))));
    }
    return lotCache.get(b);
  };
  const inLot = (b, x, z, m) => lotsOf(b).some(({ cs, sn, px, pz, r }) => {
    const dx = x - px;
    const dz = z - pz;
    const lx = px + dx * cs - dz * sn;
    const lz = pz + dx * sn + dz * cs;
    return lx > r[0] - m && lx < r[1] + m && lz > r[2] - m && lz < r[3] + m;
  });
  const kioskMatrices = [];
  const flowerMatrices = [];
  const columnMatrices = [];
  const bigSites = [];
  const placedKiosks = [];
  const farFrom = (x, z, kind, d) => !bigSites.some((s) => (s.kind === kind ? Math.hypot(s.x - x, s.z - z) < d : Math.hypot(s.x - x, s.z - z) < 15));
  for (const e of curbEdges) {
    const { b, p0, dx, dz, len, inx, inz, outX, outZ } = e;
    if (len < 30 || hashPos(p0.x, 3.3, p0.z) > 0.5) continue;
    const r = hashPos(p0.z, 1.7, p0.x);
    const kind = r < 0.45 ? 'column' : r < 0.8 ? 'kiosk' : 'flower';
    const halfW = kind === 'column' ? 0.65 : kind === 'kiosk' ? 1.1 : 1.0;
    const halfD = kind === 'column' ? 0.65 : kind === 'kiosk' ? 0.75 : 0.95;
    const depth = 3.8 + halfD;
    const ux = dx / len;
    const uz = dz / len;
    for (let s = 10; s <= len - 10; s += 8) {
      const x = p0.x + ux * s + inx * depth;
      const z = p0.z + uz * s + inz * depth;
      if (!farFrom(x, z, kind, kind === 'column' ? 320 : 420)) break;
      let ok = isClearOfPoles(x, z, halfW + 1.5) && clearOfRails(x, z, halfW + halfD);
      for (const [a, c] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        if (!ok) break;
        const qx = x + ux * halfW * a + inx * (halfD + 0.3) * c;
        const qz = z + uz * halfW * a + inz * (halfD + 0.3) * c;
        ok = isBlockAt(qx, qz, b) && !inLot(b, qx, qz, 0.3) && !inPlaza(qx, qz, 0.5);
      }
      if (!ok) continue;
      const bigSiteIdx = bigSites.length;
      bigSites.push({ x, z, kind });
      const pole = { x, z, r: Math.hypot(halfW, halfD) };
      addPole(pole);
      const w = Math.abs(ux) * halfW * 2 + Math.abs(inx) * halfD * 2;
      const d = Math.abs(uz) * halfW * 2 + Math.abs(inz) * halfD * 2;
      const fpIdx = footprints.length;
      addFootprint(x, z, w, d, kind);
      const colIdx = colliders.length;
      if (kind === 'column') addCollider(x, z, 0.62, 0.62, 3.4);
      else {
        // kiosks and flower stands face the street: an oriented box (its x axis along the curb, z out to the street)
        const hx = kind === 'kiosk' ? 1.1 : 0.9;
        const hz = kind === 'kiosk' ? 0.75 : 0.9;
        const cx = x + outX * (kind === 'kiosk' ? 0 : -0.05);
        const cz = z + outZ * (kind === 'kiosk' ? 0 : -0.05);
        const ex = Math.abs(outZ) * hx + Math.abs(outX) * hz;
        const ez = Math.abs(outX) * hx + Math.abs(outZ) * hz;
        colliders.push({ minX: cx - ex, maxX: cx + ex, minZ: cz - ez, maxZ: cz + ez, maxY: kind === 'kiosk' ? 2.72 : 2.4,
          obb: { cx, cz, hx, hz, cs: outZ, sn: outX } });
      }
      dummy.position.set(x, 0.2, z);
      dummy.rotation.set(0, Math.atan2(outX, outZ), 0); // fronts face the street
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      const list = kind === 'column' ? columnMatrices : kind === 'kiosk' ? kioskMatrices : flowerMatrices;
      const matIdx = list.length;
      list.push(dummy.matrix.clone());
      placedKiosks.push({ e, s, kind, halfW, halfD, depth, pole, fpIdx, colIdx, list, matIdx, bigSiteIdx });
      break;
    }
  }
  // Press kiosk: a cream cabinet with a glazed front and side, a red sign band and an overhanging flat roof
  const kioskGeo = mergeGeometries([
    new THREE.BoxGeometry(2.2, 2.25, 1.5).translate(0, 1.125, 0),
    new THREE.BoxGeometry(2.5, 0.14, 1.8).translate(0, 2.45, 0.05)
  ].map((g) => g.toNonIndexed()));
  const kioskBandGeo = new THREE.BoxGeometry(2.22, 0.26, 1.52).translate(0, 2.17, 0);
  const kioskGlassGeo = mergeGeometries([
    new THREE.PlaneGeometry(1.9, 0.95).translate(0, 1.45, 0.752),
    new THREE.PlaneGeometry(1.1, 0.95).rotateY(Math.PI / 2).translate(1.102, 1.45, 0)
  ]);
  const kioskMat = new THREE.MeshStandardNodeMaterial({ color: 0xd8d0bc, roughness: 0.6, metalness: 0.15 });
  const kioskBandMat = new THREE.MeshStandardNodeMaterial({ color: 0xb8262a, roughness: 0.45 });
  const kioskGlassMat = new THREE.MeshStandardNodeMaterial({ color: 0x223038, roughness: 0.12, metalness: 0.3 });
  // Flower stand: a green cabin, a sloping awning out front over tiered shelves of buckets in flower
  const flowerStandGeo = mergeGeometries([
    new THREE.BoxGeometry(1.8, 2.1, 1.0).translate(0, 1.05, -0.45),
    new THREE.BoxGeometry(2.0, 0.05, 1.0).rotateX(0.3).translate(0, 2.05, 0.45)
  ].map((g) => g.toNonIndexed()));
  const flowerShelfGeo = mergeGeometries([
    new THREE.BoxGeometry(1.7, 0.45, 0.45).translate(0, 0.45, 0.6),
    new THREE.BoxGeometry(1.7, 0.4, 0.35).translate(0, 0.85, 0.3)
  ].map((g) => g.toNonIndexed()));
  const flowerStandMat = new THREE.MeshStandardNodeMaterial({ color: 0x2f5a3a, roughness: 0.55, metalness: 0.2 });
  const flowerMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.8 });
  // ~11 cm cells of red, yellow and pink blooms
  flowerMat.colorNode = Fn(() => {
    const c = floor(positionWorld.mul(9));
    const h = fract(sin(c.x.mul(12.9898).add(c.y.mul(78.233)).add(c.z.mul(37.719))).mul(43758.5453));
    return mix(mix(color(0xc81e3a), color(0xf0c030), step(0.4, h)), color(0xe86aa2), step(0.72, h));
  })();
  // Advertising column: a green cast-iron plinth, a poster drum 1.1 m across and 2.4 m tall, a cornice and a dome
  // The 16-sided plinth/cornice and dome go to 14 sides and four rings (a 0.55 m dome seen from 4 m); the poster drum
  // keeps its 20 sides because its curve is what the eye reads up close.
  const columnFrameGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.62, 0.66, 0.32, 14).translate(0, 0.16, 0),
    new THREE.CylinderGeometry(0.66, 0.6, 0.14, 14).translate(0, 2.79, 0),
    new THREE.SphereGeometry(0.5, 14, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1).translate(0, 2.86, 0),
    new THREE.SphereGeometry(0.07, 6, 4).translate(0, 3.17, 0)
  ].map((g) => g.toNonIndexed()));
  const columnDrumGeo = new THREE.CylinderGeometry(0.55, 0.55, 2.4, 20, 1, true).translate(0, 1.52, 0);
  const columnFrameMat = new THREE.MeshStandardNodeMaterial({ color: 0x2a4636, roughness: 0.55, metalness: 0.4 });
  const posterMat = new THREE.MeshStandardNodeMaterial({ map: createPosterTexture(), roughness: 0.75 });


  // =========================================================================
  // 4. TREES: PARKS, SQUARES & PLAZAS, AND STREET TREES ALONG THE CURBS
  //    (one unified trunk + crown instanced mesh per species & band, js/trees.js)
  // =========================================================================
  const { isClearOfWalls } = createTreeWallChecker(buildingColliders, SPECIES_CROWN_R);

  let treePositions = []; // { x, y, z, scale, species (0 lime, 1 Norway maple, 2 horse chestnut; trees.js can reassign 3 black locust) }
  const mixSpecies = (r, lime, maple) => (r < lime ? 0 : (r < lime + maple ? 1 : 2));

  // A. The parks, squares & plazas (sites laid out by city-grid.js, plus buildings.js's leftover slabs), and every
  //    individually mapped OSM tree. Street trees are added in B below.

  // B. Street trees on the raised sidewalks of every real block, along each curb edge: small trees close to the curb
  //    on the narrow streets (a block across within ~14 m), limes, maples & chestnuts on the wider ones (trees.js also selects black locust), with random
  //    missing trees and the odd unplanted edge; sparse in Stare Miasto's narrow lanes. Never in plazas or parks.
  const sidewalkTreePositions = [];
  const SIDEWALK_Y = 0.22;
  const treeBlockAt = blockAt;
  const onSidewalk = (x, z) => {
    const b = treeBlockAt(x, z);
    return !!b && !(b.park > 0.6) && !b.median;
  };
  // Street trees turn in 90° steps with the crown squeezed across the sidewalk, away from the facades
  function streetTreeShape(x, z, scale, species, acrossX, squeeze) {
    const q = Math.floor(hashPos(x, 8.8, z) * 3.999);
    return { scale, species, ...(acrossX === (q % 2 === 0) ? { sx: squeeze } : { sz: squeeze }) };
  }
  function addStreetTree(x, z, scale, species, acrossX, extra = {}) {
    if (!onSidewalk(x, z) || inPlaza(x, z, 1.5) || !isClearOfPoles(x, z, 2.2) ||
        satelliteClearance(x, z, SATELLITE_KEEP) < SATELLITE_KEEP ||
        !clearOfRails(x, z, 0.4 * scale, streetTreeShape(x, z, scale, species, acrossX, extra.squeeze || 0.82))) return;
    const q = Math.floor(hashPos(x, 8.8, z) * 3.999);
    const t = { x, y: SIDEWALK_Y, z, scale, species, yaw: q * Math.PI * 0.5, tier: 1, ...extra };
    if (acrossX === (q % 2 === 0)) t.sx = extra.squeeze || 0.82;
    else t.sz = extra.squeeze || 0.82;
    treePositions.push(t);
    sidewalkTreePositions.push(t);
    // Street trees block the player like the park & plaza trunks in city-grid.js: a box about the flared root, tall
    // enough to stop a jump over the curb. They stay off the traffic footprints so the sidewalk links and lanes are
    // unchanged; only the player's collider list gets them.
    const c = addCollider(x, z, 0.28 * scale, 0.28 * scale, SIDEWALK_Y + 3.0);
    c.isTrunk = true;
  }
  const treePlacement = { moved: 0, dropped: 0 };
  // Build-time only: trees add no traffic footprints, so this furnished network is the one traffic will use.
  // The guide envelope alone misses lanes shifted over curb islands and squeezed short-link crossing bands.
  const treeNetwork = buildRoadNetwork(grid?.sidewalks || [], [
    ...(grid?.footprints || []), ...footprints,
    ...buildingColliders.filter((c) => !c.obb && (c.minY ?? 0) < 3.5)
  ]);
  const tramLayout = layoutTramInfrastructure
    ? layoutTramInfrastructure(treeNetwork, grid)
    : null;
  const shelterKeepout = tramLayout?.shelterKeepout || null;
  const canopyKeepout = tramLayout?.canopyKeepout || null;
  const clearOfCanopies = (x, z, r, top = Infinity) => !canopyKeepout || canopyKeepout.isClear(x, z, r, top);
  const treeCanopyKeepout = tramLayout?.treeCanopyKeepout || null;
  const treeClearOfCanopies = (x, z, r) => !treeCanopyKeepout || treeCanopyKeepout.isClear(x, z, r);
  const lampClearOfCanopies = (x, z, edge, scale) => {
    // A bent LED arm can cross a deck even when its pole stands outside it.
    const reach = LED_REACH * scale;
    for (let d = 0; d <= reach; d += 0.4) {
      if (!clearOfCanopies(x + edge.outX * d, z + edge.outZ * d, 0.3, 0.1 + 10 * scale)) return false;
    }
    return clearOfCanopies(x + edge.outX * reach, z + edge.outZ * reach, 0.3, 0.1 + 10 * scale);
  };
  const clearOfShelters = (x, z, r = 0) => !shelterKeepout ||
    shelterKeepout.isClear(x, z, r);
  const rectClearOfShelters = (x, z, hx, hz, yaw = 0) => !shelterKeepout ||
    shelterKeepout.isRectClear(x, z, hx, hz, yaw);
  const shelterPlacement = { moved: {}, dropped: {} };
  const recordShelterAction = (bucket, kind) => { bucket[kind] = (bucket[kind] || 0) + 1; };
  const badLamps = [], badCurb = [], badKiosks = [];
  if (shelterKeepout) {
    // Unregister colliding lamps/props from poleCells before tree placement so they don't block valid nearby trees;
    // they are relocated after trees so they cannot displace valid existing trees.
    for (const item of placedLamps) {
      const hw = item.type === 'gas' ? 0.2 : 0.225;
      if (!rectClearOfShelters(item.pole.x, item.pole.z, hw, hw, 0) ||
          (item.type === 'led' && !lampClearOfCanopies(item.pole.x, item.pole.z, item.edge, item.scale))) {
        removePole(item.pole);
        badLamps.push(item);
      }
    }
    for (const item of placedCurb) {
      const hw = item.w / 2;
      if (!rectClearOfShelters(item.p.x, item.p.z, hw, hw, 0)) {
        removePole(item.pole);
        badCurb.push(item);
      }
    }
    for (const item of placedKiosks) {
      const yaw = Math.atan2(item.e.outX, item.e.outZ);
      const cur = bigSites[item.bigSiteIdx];
      if (!rectClearOfShelters(cur.x, cur.z, item.halfW, item.halfD, yaw)) {
        removePole(item.pole);
        badKiosks.push(item);
      }
    }
  }
  const tramPoleCells = new Map();
  if (tramLayout) {
    for (const p of tramLayout.poles) {
      const k = poleKey(Math.floor(p.x / POLE_CELL), Math.floor(p.z / POLE_CELL));
      const list = tramPoleCells.get(k);
      if (list) list.push(p);
      else tramPoleCells.set(k, [p]);
    }
  }
  const clearOfTramPoles = (x, z, scale) => {
    if (!tramLayout) return true;
    const minD2 = (0.28 * scale + 0.16 + 0.15) ** 2;
    const ix = Math.floor(x / POLE_CELL), iz = Math.floor(z / POLE_CELL);
    for (let i = ix - 1; i <= ix + 1; i++) for (let j = iz - 1; j <= iz + 1; j++) {
      for (const p of tramPoleCells.get(poleKey(i, j)) || []) {
        const dx = p.x - x, dz = p.z - z;
        if (dx * dx + dz * dz < minD2) return false;
      }
    }
    return true;
  };
  const parkLampCells = new Map();
  for (const p of parkLampSites || []) {
    const k = poleKey(Math.floor(p.x / POLE_CELL), Math.floor(p.z / POLE_CELL));
    const list = parkLampCells.get(k);
    if (list) list.push(p);
    else parkLampCells.set(k, [p]);
  }
  const clearOfOsmPoleOverlap = (x, z, scale) => {
    if (!clearOfTramPoles(x, z, scale)) return false;
    const base = 0.28 * scale + 0.15;
    const ix = Math.floor(x / POLE_CELL), iz = Math.floor(z / POLE_CELL);
    for (let i = ix - 1; i <= ix + 1; i++) for (let j = iz - 1; j <= iz + 1; j++) {
      for (const p of poleCells.get(poleKey(i, j)) || []) {
        const minD = base + (p.r ?? 0.18);
        const dx = p.x - x, dz = p.z - z;
        if (dx * dx + dz * dz < minD * minD) return false;
      }
      const lampMinD2 = (base + 0.2) ** 2;
      for (const p of parkLampCells.get(poleKey(i, j)) || []) {
        const dx = p.x - x, dz = p.z - z;
        if (dx * dx + dz * dz < lampMinD2) return false;
      }
    }
    return true;
  };
  const treeKeepouts = new Map();
  const TREE_LANE_CELL = 64;
  const fileTreeKeepout = (s, pad) => {
    // clearStreetTree visits these same few hundred objects once per candidate tree (510 k visits in the 2026-11-19
    // headless build): the chord and its length are fixed at filing time.
    const kdx = s.bx - s.ax, kdz = s.bz - s.az;
    const klen = Math.hypot(kdx, kdz);
    if (!(klen > 0)) return;
    s._dx = kdx;
    s._dz = kdz;
    s._len = klen;
    s._pad = (Math.abs(kdx) + Math.abs(kdz)) / klen;
    s._x0 = Math.min(s.ax, s.bx);
    s._x1 = Math.max(s.ax, s.bx);
    s._z0 = Math.min(s.az, s.bz);
    s._z1 = Math.max(s.az, s.bz);
    for (let ix = Math.floor((s._x0 - pad) / TREE_LANE_CELL); ix <= Math.floor((s._x1 + pad) / TREE_LANE_CELL); ix++) {
      for (let iz = Math.floor((s._z0 - pad) / TREE_LANE_CELL); iz <= Math.floor((s._z1 + pad) / TREE_LANE_CELL); iz++) {
        const key = ix * 100000 + iz;
        if (!treeKeepouts.has(key)) treeKeepouts.set(key, []);
        treeKeepouts.get(key).push(s);
      }
    }
  };
  const treeLaneShift = treeNetwork.laneShiftAt || (() => 0);
  for (const e of treeNetwork.edges) {
    for (const lane of e.lanes) {
      // A station profile moves the lane inside the edge; keep every sampled stretch of it clear, not just the chord.
      const steps = e.laneShift ? Math.max(1, Math.ceil(e.span / 8)) : 1;
      let ax = e.x0 + e.rx * (lane + treeLaneShift(e, 0));
      let az = e.z0 + e.rz * (lane + treeLaneShift(e, 0));
      for (let k = 1; k <= steps; k++) {
        const s = (e.span * k) / steps;
        const o = lane + treeLaneShift(e, s);
        const bx = e.x0 + e.dx * s + e.rx * o, bz = e.z0 + e.dz * s + e.rz * o;
        fileTreeKeepout({ ax, az, bx, bz }, 1.5);
        ax = bx;
        az = bz;
      }
    }
    // Enclose every possible zebra and landing before route pruning, including squeezed crossing setbacks.
    for (const [node, along] of [[e.from, -e.setbackFrom - CROSSWALK / 2],
      [e.to, e.len + e.setbackTo + CROSSWALK / 2]]) {
      if (node.shape) continue;
      const x = e.sx + e.dx * along, z = e.sz + e.dz * along;
      const half = e.half + CROSSWALK_REACH + 2.6;
      // A divided arm's crosswalk uses the nearer edge depth, which can pull a tilted zebra band up to ~0.8 m closer to the node.
      fileTreeKeepout({ ax: x - e.rx * half, az: z - e.rz * half,
        bx: x + e.rx * half, bz: z + e.rz * half, zebra: true }, CROSSWALK / 2 + 1.2);
    }
  }
  const clearStreetTree = (x, z, scale) => {
    const r = 0.28 * scale;
    const b = treeBlockAt(x, z);
    if (!b || b.median || b.underpass) return false;
    // Every trunk corner must stay on the centre's block: a different island can take priority at a corner even
    // inside this block's bounds (overlapping blocks), so the check runs for every candidate.
    if (!isBlockAt(x - r, z - r, b) || !isBlockAt(x - r, z + r, b) ||
        !isBlockAt(x + r, z - r, b) || !isBlockAt(x + r, z + r, b)) return false;
    const rSqrt2 = r * Math.SQRT2;
    if (!clearOfCrosswalks(x, z, rSqrt2)) return false;
    if (!clearOfTramPoles(x, z, scale)) return false;
    if (!clearOfShelters(x, z, r) || !treeClearOfCanopies(x, z, r)) return false;
    const list = treeKeepouts.get(Math.floor(x / TREE_LANE_CELL) * 100000 + Math.floor(z / TREE_LANE_CELL));
    if (!list) return true;
    const laneKeep = Math.max(1.2, 0.9 + rSqrt2);
    const laneKeep2 = laneKeep * laneKeep;
    const laneLo2 = laneKeep2 * (1 - 1e-12), laneHi2 = laneKeep2 * (1 + 1e-12);
    const zebraKeep = CROSSWALK / 2 + 0.8 + 2 * r + 1e-9;
    const laneBox = laneKeep + 1e-9;
    for (let i = 0, n = list.length; i < n; i++) {
      const s = list[i];
      const box = s.zebra ? zebraKeep : laneBox;
      if (x < s._x0 - box || x > s._x1 + box || z < s._z0 - box || z > s._z1 + box) continue;
      const dx = s._dx, dz = s._dz, len = s._len;
      const along = ((x - s.ax) * dx + (z - s.az) * dz) / len;
      const side = Math.abs((x - s.ax) * dz - (z - s.az) * dx) / len;
      if (s.zebra) {
        const pad = r * s._pad;
        if (along > -pad && along < len + pad && side < CROSSWALK / 2 + 0.8 + pad) return false;
      } else {
        const da = Math.max(0, -along, along - len);
        const d2 = da * da + side * side;
        if (d2 < laneLo2) return false;
        if (d2 <= laneHi2 && Math.hypot(da, side) < laneKeep) return false;
      }
    }
    return true;
  };

  // Individually mapped OSM trees (OSM_TREES) stand exactly where they were surveyed. They replace the procedural
  // rows within OSM_TREE_REPLACE_R, so an avenue mapped node by node is not planted twice. A mapped trunk keeps the
  // same player collider as every other tree, and a 1.2 m wall floor keeps it off building doorways and facades; the
  // crown may still overhang a wall, as real street crowns do.
  const OSM_TREE_REPLACE_R = 4.0;
  const OSM_CELL = 8;
  const osmCellKey = (x, z) => Math.floor(x / OSM_CELL) * 100000 + Math.floor(z / OSM_CELL);
  const osmCells = new Map();
  const placedTreeCells = new Map();
  const treeCellKey = (x, z) => Math.floor(x / 4) * 100000 + Math.floor(z / 4);
  const reserveTree = (t) => {
    const key = treeCellKey(t.x, t.z);
    if (!placedTreeCells.has(key)) placedTreeCells.set(key, []);
    placedTreeCells.get(key).push(t);
  };
  const clearOfTrees = (x, z) => {
    const ix = Math.floor(x / 4), iz = Math.floor(z / 4);
    for (let i = ix - 1; i <= ix + 1; i++) for (let j = iz - 1; j <= iz + 1; j++) {
      for (const t of placedTreeCells.get(i * 100000 + j) || []) {
        if ((x - t.x) ** 2 + (z - t.z) ** 2 < 3.5 ** 2) return false;
      }
    }
    return true;
  };
  const nearOsmTree = (x, z, r = OSM_TREE_REPLACE_R) => {
    const r2 = r * r;
    for (let ix = Math.floor((x - r) / OSM_CELL); ix <= Math.floor((x + r) / OSM_CELL); ix++) {
      for (let iz = Math.floor((z - r) / OSM_CELL); iz <= Math.floor((z + r) / OSM_CELL); iz++) {
        for (const t of osmCells.get(ix * 100000 + iz) || []) {
          if ((x - t.x) ** 2 + (z - t.z) ** 2 < r2) return true;
        }
      }
    }
    return false;
  };
  // Nearest edge of the block under a mapped tree: its orientation turns the pit and squeezes the crown across the
  // sidewalk, exactly as for the procedural rows.
  const nearestCurbFrame = (b, x, z) => {
    const idx = curbEdgeIndex(b);
    const poly = idx.poly;
    const valid = idx.valid;
    const n = poly.length;
    let best = Infinity;
    let bestI = -1;
    if (x < idx.x0 || x > idx.x1 || z < idx.z0 || z > idx.z1) {
      for (let i = 0; i < n; i++) {
        if (!valid[i]) continue;
        const p0 = poly[i];
        const p1 = poly[(i + 1) % n];
        const d = distPointToSeg(x, z, p0.x, p0.z, p1.x, p1.z);
        if (d < best || (d === best && i < bestI)) {
          best = d;
          bestI = i;
        }
      }
    } else {
      const q = ++idx.query;
      const gx = Math.floor((x - idx.x0) / idx.cell);
      const gz = Math.floor((z - idx.z0) / idx.cell);
      const maxRing = Math.max(gx, idx.cols - 1 - gx, gz, idx.rows - 1 - gz);
      const stamp = idx.stamp, starts = idx.starts, edges = idx.edges;
      for (let ring = 0; ring <= maxRing; ring++) {
        // after rings 0..ring-1 every unvisited edge is at least (ring - 1) cells away
        const bound = (ring - 1) * idx.cell - 1e-9;
        if (bound > 0 && best < bound) break;
        // Visit the perimeter directly: mapped park trees can stand hundreds of cells inside a block. Scanning
        // every square's interior just to skip it makes that search cubic in the distance from the curb.
        for (let ix = Math.max(0, gx - ring); ix <= Math.min(idx.cols - 1, gx + ring); ix++) {
          const side = ix === gx - ring || ix === gx + ring;
          const step = side || ring === 0 ? 1 : 2 * ring;
          for (let iz = gz - ring; iz <= gz + ring; iz += step) {
            if (iz < 0 || iz >= idx.rows) continue;
            const c = iz * idx.cols + ix;
            for (let k = starts[c], end = starts[c + 1]; k < end; k++) {
              const i = edges[k];
              if (stamp[i] === q) continue;
              stamp[i] = q;
              if (!valid[i]) continue;
              const p0 = poly[i];
              const p1 = poly[(i + 1) % n];
              const d = distPointToSeg(x, z, p0.x, p0.z, p1.x, p1.z);
              // the scan kept the first edge of an equal distance
              if (d < best || (d === best && i < bestI)) {
                best = d;
                bestI = i;
              }
            }
          }
        }
      }
    }
    if (bestI < 0) {
      return {
        dist: Infinity, acrossX: true, narrow: false, pitRot: 0, squeeze: 0.82, tier: 1, grate: true, pitS: 1
      };
    }
    // Cache per-edge facing/narrow state: 82% of the 22,257 nearestCurbFrame calls revisit an already-seen edge.
    let f = idx.frames[bestI];
    if (!f) {
      const p0 = poly[bestI];
      const p1 = poly[(bestI + 1) % n];
      const dx = p1.x - p0.x, dz = p1.z - p0.z;
      const len = Math.hypot(dx, dz);
      let inx = -dz / len, inz = dx / len;
      const mx = (p0.x + p1.x) * 0.5, mz = (p0.z + p1.z) * 0.5;
      if (blockAt(mx + inx * 1.6, mz + inz * 1.6) !== b) { inx = -inx; inz = -inz; }
      const narrow = !!blockAt(mx - inx * 14, mz - inz * 14);
      f = idx.frames[bestI] = {
        acrossX: Math.abs(dz) > Math.abs(dx), narrow, pitRot: Math.atan2(dx, dz),
        squeeze: narrow ? 0.7 : 0.82, tier: narrow ? 2 : 1, grate: !narrow, pitS: narrow ? 0.7 : 1
      };
    }
    return {
      dist: best, acrossX: f.acrossX, narrow: f.narrow, pitRot: f.pitRot,
      squeeze: f.squeeze, tier: f.tier, grate: f.grate, pitS: f.pitS
    };
  };
  const parkCollider = (s) => {
    if (!s.collider || !propColliders) return;
    const idx = propColliders.indexOf(s.collider);
    if (idx !== -1) propColliders.splice(idx, 1);
  };
  // A plaza planter (city-grid.js) is a granite box and collider already built around its tree: a mapped tree within
  // OSM_TREE_REPLACE_R is taken to be that planter's tree, so it yields instead of replacing it and leaving the box empty
  // (Wilda's (-399.6, 1068.5) planter had a mapped trunk 3.4 m off). Only planters whose tree passes the wall check below.
  const planterCells = new Map();
  for (const s of parkTreeSites || []) {
    if (!s.planter || !isClearOfWalls(s.x, s.z, s.scale, s.species, 1.0, s.y || 0.41, s.tier || 1)) continue;
    const key = osmCellKey(s.x, s.z);
    if (!planterCells.has(key)) planterCells.set(key, []);
    planterCells.get(key).push(s);
  }
  const nearPlanter = (x, z, r = OSM_TREE_REPLACE_R) => {
    for (let ix = Math.floor((x - r) / OSM_CELL); ix <= Math.floor((x + r) / OSM_CELL); ix++) {
      for (let iz = Math.floor((z - r) / OSM_CELL); iz <= Math.floor((z + r) / OSM_CELL); iz++) {
        for (const p of planterCells.get(ix * 100000 + iz) || []) {
          if ((x - p.x) ** 2 + (z - p.z) ** 2 < r * r) return true;
        }
      }
    }
    return false;
  };
  // The 1980s plane rows along 27 Grudnia stand on the promenade ribbon, outside the block raster, so the mapped-tree
  // rule below would drop them. Accept only that surveyed ribbon, keep the road, rail, crosswalk and wall checks, and
  // take the pit's turn from the promenade's own tangent.
  const promenadeIndex = TEATR_POLSKI_PROMENADE ? createPolygonIndex(TEATR_POLSKI_PROMENADE) : null;
  const onPromenade = (x, z) => !!promenadeIndex &&
    pointInPolyIndexed(TEATR_POLSKI_PROMENADE, promenadeIndex, x, z);
  const promenadeFrame = (x, z) => {
    const pts = TEATR_POLSKI_SITE.paths[0].pts;
    let best = Infinity, ax = 1, az = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
      const d = Math.hypot(a.x + t * dx - x, a.z + t * dz - z);
      if (d < best) { best = d; ax = dx; az = dz; }
    }
    return {
      acrossX: Math.abs(az) > Math.abs(ax), pitRot: Math.atan2(ax, az), squeeze: 0.82, tier: 1, grate: true, pitS: 1
    };
  };
  const osmPlacement = { placed: 0, dropped: 0, street: 0, planter: 0 };
  // The nine site crowns go through the mapped path too; `site` keeps them out of the OSM-trees regression, which still
  // pairs GEO.trees one-to-one with OSM_TREES.
  const mappedTrees = TEATR_POLSKI_GARDEN_TREES.length ? OSM_TREES.concat(TEATR_POLSKI_GARDEN_TREES) : OSM_TREES;
  for (const t of mappedTrees) {
    const { x, z } = t;
    if (nearPlanter(x, z)) { osmPlacement.planter++; continue; }
    const b = treeBlockAt(x, z);
    const promenade = !b && onPromenade(x, z);
    if ((!b && !promenade) || (b && (b.median || b.underpass)) || isWater(x, z)) {
      osmPlacement.dropped++;
      continue;
    }
    const plaza = b ? inPlaza(x, z, 1.0) : false;
    const street = promenade || (!(b.park > 0.6) && !plaza);
    let scale;
    if (t.height > 0) scale = Math.min(1.25, Math.max(0.55, t.height / 13));
    else {
      const r = hashPos(x, 3.7, z);
      scale = street ? 0.6 + r * 0.25 : 0.9 + r * 0.4;
    }
    const species = t.species >= 0 ? t.species : mixSpecies(hashPos(z, 2.9, x), 0.4, 0.35);
    const y = promenade ? 0.238 : street ? SIDEWALK_Y : (b.park > 0.6 ? 0.41 : (plaza ? 0.24 : SIDEWALK_Y));
    if (promenade) {
      if (!clearOfRails(x, z, 0.4 * scale) || !isClearOfWalls(x, z, scale, species, 0.3, y, 1) ||
          !clearOfOsmPoleOverlap(x, z, scale) ||
          roadClearance(x, z) < 0.5 + 0.28 * scale ||
          !clearOfCrosswalks(x, z, 0.28 * scale * Math.SQRT2)) { osmPlacement.dropped++; continue; }
    } else if (!clearStreetTree(x, z, scale) || !clearOfRails(x, z, 0.4 * scale) ||
        !clearOfOsmPoleOverlap(x, z, scale) ||
        !isClearOfWalls(x, z, scale, species, 0.3, y, 1)) { osmPlacement.dropped++; continue; }
    const site = { x, y, z, scale, species, source: t.site ? 'site' : 'osm', ...(promenade ? { promenade: true } : {}) };
    // A mapped courtyard or back-garden tree keeps its exact point but gets park treatment: no street pit and the wide
    // draw distance. Only trunks within 6 m of the block edge stand in the curb row.
    const frame = promenade ? promenadeFrame(x, z) : (street ? nearestCurbFrame(b, x, z) : null);
    if (frame && (promenade || frame.dist <= 6.0)) {
      const q = Math.floor(hashPos(x, 8.8, z) * 3.999);
      Object.assign(site, {
        tier: frame.tier, pitRot: frame.pitRot, grate: frame.grate, pitS: frame.pitS, squeeze: frame.squeeze
      });
      if (frame.acrossX === (q % 2 === 0)) site.sx = frame.squeeze;
      else site.sz = frame.squeeze;
    } else {
      site.tier = 0;
    }
    if (!clearOfRails(x, z, 0.4 * scale, site) || !treeClearOfCanopies(x, z, 0.28 * scale)) {
      osmPlacement.dropped++;
      continue;
    }
    if (site.tier > 0 && !rectClearOfShelters(x, z, 0.85 * site.pitS, 1.3 * site.pitS, site.pitRot)) {
      osmPlacement.dropped++;
      continue;
    }
    if (site.tier > 0) {
      sidewalkTreePositions.push(site);
      osmPlacement.street++;
    }
    treePositions.push(site);
    reserveTree(site);
    const key = osmCellKey(x, z);
    if (!osmCells.has(key)) osmCells.set(key, []);
    osmCells.get(key).push(site);
    // Every mapped tree blocks the player like the grid's park trunks and the procedural street rows.
    const c = addCollider(x, z, 0.28 * scale, 0.28 * scale, y + 3.0);
    c.isTrunk = true;
    osmPlacement.placed++;
  }

  // A. The parks, squares & plazas, minus the rows a mapped tree already covers.
  for (const s of parkTreeSites || []) {
    if (nearOsmTree(s.x, s.z)) {
      parkCollider(s);
    } else if (treeClearOfCanopies(s.x, s.z, 0.28 * s.scale) && clearOfRails(s.x, s.z, 0.4 * s.scale, s) &&
        isClearOfWalls(s.x, s.z, s.scale, s.species, 1.0, s.y || 0.41, s.tier || 1)) {
      treePositions.push(s);
    } else {
      parkCollider(s);
    }
  }

  const clearOfEntrances = (x, z, r = 0.5) => {
    for (let i = 0; i < entranceClearances.length; i++) {
      const e = entranceClearances[i];
      const ox = x - e.cx, oz = z - e.cz;
      const lx = ox * e.cs - oz * e.sn, lz = ox * e.sn + oz * e.cs;
      if (Math.abs(lx) < e.hx + r && Math.abs(lz) < e.hz + r) return false;
    }
    return true;
  };
  // Keep procedural street trees clear of the upstream sightline to static vehicle signal heads so trunks and low
  // crowns do not hide an approach's S-1 head from lead or queued drivers.
  const HEAD_SIGHT_CELL = 32;
  const headSightCells = new Map();
  for (const h of vehicleHeadSites) {
    const k = Math.floor(h.p.x / HEAD_SIGHT_CELL) * 100000 + Math.floor(h.p.z / HEAD_SIGHT_CELL);
    let arr = headSightCells.get(k);
    if (!arr) headSightCells.set(k, arr = []);
    arr.push(h);
  }
  const clearOfSignalSight = (x, z, scale, species) => {
    const crownR = ((SPECIES_CROWN_R && SPECIES_CROWN_R[species]) || 4.6) * scale;
    const r = Math.max(2.6, crownR * 0.72);
    const ix = Math.floor(x / HEAD_SIGHT_CELL), iz = Math.floor(z / HEAD_SIGHT_CELL);
    for (let i = ix - 1; i <= ix + 1; i++) for (let j = iz - 1; j <= iz + 1; j++) {
      for (const h of headSightCells.get(i * 100000 + j) || []) {
        const hx = h.p.x + h.a.ux * 0.18, hz = h.p.z + h.a.uz * 0.18;
        const along = (x - hx) * h.a.ux + (z - hz) * h.a.uz;
        if (along < -1.0 || along > 22) continue;
        const rx = h.a.uz, rz = -h.a.ux;
        const poleSide = ((h.p.x - h.a.x) * rx + (h.p.z - h.a.z) * rz) >= 0 ? 1 : -1;
        const lat = (x - hx) * rx + (z - hz) * rz;
        const maxRoadLat = -poleSide * Math.min(8.5, Math.max(2.0, (h.a.w || 7) * 0.55));
        const midRoadLat = -poleSide * Math.min(4.5, Math.max(2.0, (h.a.w || 7) * 0.35));
        const minLat = Math.min(0, maxRoadLat) - (along <= 6 ? 1.8 : 0.8);
        const maxLat = Math.max(0, maxRoadLat) + 1.2;
        const dLat = poleSide > 0 ? lat : -lat;
        const lo = poleSide > 0 ? minLat : -maxLat;
        const hi = poleSide > 0 ? maxLat : -minLat;
        if (dLat >= lo - r * 0.6 && dLat <= hi + r * 0.6) {
          for (const [eyeAlong, rl, rad] of [[22, midRoadLat, r * 0.85], [4.5, midRoadLat, r], [4.5, maxRoadLat, r]]) {
            const ex = hx + h.a.ux * eyeAlong + rx * rl, ez = hz + h.a.uz * eyeAlong + rz * rl;
            const dx = ex - hx, dz = ez - hz, l2 = dx * dx + dz * dz;
            const t = l2 ? Math.max(0, Math.min(1, ((x - hx) * dx + (z - hz) * dz) / l2)) : 0;
            if (Math.hypot(x - (hx + dx * t), z - (hz + dz * t)) < rad) return false;
          }
        }
      }
    }
    return true;
  };
  const streetTreeCandidates = [];
  const TREE_SP = 15;
  for (const edge of curbEdges) {
    const { b, p0, dx, dz, len, inx, inz, outX, outZ } = edge;
    if (hashPos(p0.x, 4.2, p0.z) < 0.22) continue;
    const thin = b.district === 'Stare Miasto' ? 0.6 : 0.32;
    const mx = p0.x + dx * 0.5;
    const mz = p0.z + dz * 0.5;
    const narrow = !!blockAt(mx + outX * 14, mz + outZ * 14);
    const inset = narrow ? 0.9 : 1.25;
    const acrossX = Math.abs(dz) > Math.abs(dx); // the edge runs along z: squeeze the crown across x
    const pitRot = Math.atan2(dx, dz); // pits run along the curb
    const n = Math.floor((len - 7) / TREE_SP) + 1;
    const t0 = (len - (n - 1) * TREE_SP) * 0.5;
    for (let i = 0; i < n; i++) {
      const u = (t0 + i * TREE_SP + (hashPos(i, p0.z, p0.x) - 0.5) * 1.6) / len;
      let x = p0.x + dx * u + inx * inset;
      let z = p0.z + dz * u + inz * inset;
      const r = hashPos(x, 6.1, z);
      if (r < thin) continue;
      const species = narrow ? 1 : mixSpecies(hashPos(z, 2.9, x), 0.4, 0.35);
      const scale = narrow ? 0.54 + r * 0.1 : 0.6 + r * 0.24;
      const tier = narrow ? 2 : 1;
      const squeeze = narrow ? 0.7 : 0.82;

      if (!onSidewalk(x, z) || inPlaza(x, z, 1.5) || !isClearOfPoles(x, z, 2.2) ||
          !clearOfEntrances(x, z, 0.4 * scale) ||
          satelliteClearance(x, z, SATELLITE_KEEP) < SATELLITE_KEEP ||
          nearOsmTree(x, z) || !clearOfRails(x, z, 0.4 * scale, streetTreeShape(x, z, scale, species, acrossX, squeeze))) continue;

      if (!isClearOfWalls(x, z, scale, species, squeeze, SIDEWALK_Y, tier)) {
        let placed = false;
        for (const s of [-0.4, 0.4, -0.8, 0.8, -1.2, 1.2, -1.6, 1.6]) {
          const su = u + s / len;
          if (su < 0.02 || su > 0.98) continue;
          const sx = p0.x + dx * su + inx * inset;
          const sz = p0.z + dz * su + inz * inset;
          if (!onSidewalk(sx, sz) || inPlaza(sx, sz, 1.5) || !isClearOfPoles(sx, sz, 2.2) ||
              !clearOfEntrances(sx, sz, 0.4 * scale) ||
              satelliteClearance(sx, sz, SATELLITE_KEEP) < SATELLITE_KEEP ||
              nearOsmTree(sx, sz) || !clearOfRails(sx, sz, 0.4 * scale, streetTreeShape(sx, sz, scale, species, acrossX, squeeze))) continue;
          if (!isClearOfWalls(sx, sz, scale, species, squeeze, SIDEWALK_Y, tier)) continue;
          x = sx;
          z = sz;
          placed = true;
          break;
        }
        if (!placed) continue;
      }

      streetTreeCandidates.push({ x, z, scale, species, acrossX, tier, pitRot, narrow, squeeze,
        p0, dx, dz, len, inx, inz, inset, u });
    }
  }
  const clearStreetTreePit = (x, z, pitRot, narrow) => {
    const ps = narrow ? 0.7 : 1;
    return rectClearOfShelters(x, z, 0.85 * ps, 1.3 * ps, pitRot);
  };
  // Reserve unchanged trees first, including those later in the curb iteration. Existing close pairs stay intact;
  // a replacement must keep 3.5 m from every unchanged or already moved tree, even on a different curb edge.
  for (const t of streetTreeCandidates) {
    t.clear = clearStreetTree(t.x, t.z, t.scale) && clearStreetTreePit(t.x, t.z, t.pitRot, t.narrow) &&
      clearOfSignalSight(t.x, t.z, t.scale, t.species);
    if (t.clear) reserveTree(t);
  }
  for (const t of streetTreeCandidates) {
    let { x, z } = t;
    const { scale, species, acrossX, tier, pitRot, narrow, squeeze, p0, dx, dz, len, inx, inz, inset, u } = t;
    if (!t.clear) {
      let placed = false;
      // Nearest first, stable negative-side tie break; every replacement checks both curb clearance and spacing.
      for (let step = 1; step <= 15 && !placed; step++) for (const sign of [-1, 1]) {
        const su = u + sign * step * 0.4 / len;
        if (su < 0.02 || su > 0.98) continue;
        const sx = p0.x + dx * su + inx * inset;
        const sz = p0.z + dz * su + inz * inset;
        if (!clearOfTrees(sx, sz) || !clearStreetTree(sx, sz, scale) || !clearStreetTreePit(sx, sz, pitRot, narrow) ||
            !clearOfSignalSight(sx, sz, scale, species) ||
            !onSidewalk(sx, sz) || inPlaza(sx, sz, 1.5) || !clearOfEntrances(sx, sz, 0.4 * scale) ||
            satelliteClearance(sx, sz, SATELLITE_KEEP) < SATELLITE_KEEP ||
            nearOsmTree(sx, sz) || !isClearOfPoles(sx, sz, 2.2) || !clearOfRails(sx, sz, 0.4 * scale, streetTreeShape(sx, sz, scale, species, acrossX, squeeze)) ||
            !isClearOfWalls(sx, sz, scale, species, squeeze, SIDEWALK_Y, tier)) continue;
        x = sx;
        z = sz;
        placed = true;
        reserveTree({ x, z });
        break;
      }
      if (!placed) { treePlacement.dropped++; continue; }
      treePlacement.moved++;
    }
    addStreetTree(x, z, scale, species, acrossX, {
      tier, pitRot, grate: !narrow, pitS: narrow ? 0.7 : 1, squeeze
    });
  }
  const clearOfPlacedTrees = (x, z, minD = 2.2) => {
    const ix = Math.floor(x / 4), iz = Math.floor(z / 4);
    const d2 = minD * minD;
    for (let i = ix - 1; i <= ix + 1; i++) for (let j = iz - 1; j <= iz + 1; j++) {
      for (const t of placedTreeCells.get(i * 100000 + j) || []) {
        if ((x - t.x) ** 2 + (z - t.z) ** 2 < d2) return false;
      }
    }
    return true;
  };
  if (shelterKeepout) {
    for (const item of badLamps) {
      if (item.type === 'gas') {
        const { edge, nomF, reqDist } = item;
        const { b, dx, dz, len } = edge;
        let placed = null;
        for (let s = 0.5; s <= 16.0 && !placed; s += 0.5) {
          for (const dir of [1, -1]) {
            const f = nomF + (dir * s) / len;
            if (f < 0.05 || f > 0.95) continue;
            const cand = gasCheckCandidate(edge, f, 0.9);
            if (cand && rectClearOfShelters(cand.px, cand.pz, 0.2, 0.2, 0) &&
                clearOfPlacedTrees(cand.px, cand.pz, 2.2) &&
                blockCurbDist(cand.px, cand.pz, b, reqDist) >= reqDist) { placed = cand; break; }
          }
        }
        if (placed) {
          item.pole.x = placed.px;
          item.pole.z = placed.pz;
          addPole(item.pole);
          footprints[item.fpIdx] = { minX: placed.px - 0.2, maxX: placed.px + 0.2, minZ: placed.pz - 0.2, maxZ: placed.pz + 0.2, kind: 'gas' };
          colliders[item.colIdx] = { minX: placed.px - 0.18, maxX: placed.px + 0.18, minZ: placed.pz - 0.18, maxZ: placed.pz + 0.18, maxY: 4.36 };
          dummy.position.set(placed.px, 0.18, placed.pz);
          dummy.rotation.set(0, Math.atan2(dx, dz), 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          gasPostMatrices[item.matIdx] = dummy.matrix.clone();
          streetPointSites[item.siteIdx].x = placed.px;
          streetPointSites[item.siteIdx].z = placed.pz;
          recordShelterAction(shelterPlacement.moved, 'gas');
        } else {
          footprints[item.fpIdx] = null;
          colliders[item.colIdx] = null;
          gasPostMatrices[item.matIdx] = null;
          streetPointSites[item.siteIdx] = null;
          lampCount.old--;
          recordShelterAction(shelterPlacement.dropped, 'gas');
        }
      } else {
        const { edge, nomF, scale, armYaw, reqDist, cls } = item;
        const { b, len, outX, outZ } = edge;
        let placed = null;
        for (let s = 0.5; s <= 18.0 && !placed; s += 0.5) {
          for (const dir of [1, -1]) {
            const f = nomF + (dir * s) / len;
            if (f < 0.05 || f > 0.95) continue;
            for (const delta of [0, 0.1, -0.1, 0.2, -0.2]) {
              const cand = ledCheckCandidate(edge, scale, f, 1.08 + delta);
              if (cand && rectClearOfShelters(cand.lx, cand.lz, 0.225, 0.225, 0) &&
                  lampClearOfCanopies(cand.lx, cand.lz, edge, scale) &&
                  clearOfPlacedTrees(cand.lx, cand.lz, 2.2) &&
                  blockCurbDist(cand.lx, cand.lz, b, reqDist) >= reqDist) { placed = cand; break; }
            }
            if (placed) break;
          }
        }
        if (placed) {
          item.pole.x = placed.lx;
          item.pole.z = placed.lz;
          addPole(item.pole);
          footprints[item.fpIdx] = { minX: placed.lx - 0.225, maxX: placed.lx + 0.225, minZ: placed.lz - 0.225, maxZ: placed.lz + 0.225, kind: 'led' };
          colliders[item.colIdx] = { minX: placed.lx - 0.14, maxX: placed.lx + 0.14, minZ: placed.lz - 0.14, maxZ: placed.lz + 0.14, maxY: 0.1 + 8.6 * scale };
          dummy.position.set(placed.lx, 0.1, placed.lz);
          dummy.rotation.set(0, armYaw, 0);
          dummy.scale.set(scale, scale, scale);
          dummy.updateMatrix();
          mastMatrices[item.matIdx] = dummy.matrix.clone();
          ledHeadMatrices[item.matIdx] = dummy.matrix.clone();
          dummy.scale.set(1, 1, 1);
          ledLampSites[item.siteIdx].x = placed.headX;
          ledLampSites[item.siteIdx].z = placed.headZ;
          ledLampSites[item.siteIdx].tx = placed.lx + outX * 3.4;
          ledLampSites[item.siteIdx].tz = placed.lz + outZ * 3.4;
          recordShelterAction(shelterPlacement.moved, 'led');
        } else {
          footprints[item.fpIdx] = null;
          colliders[item.colIdx] = null;
          mastMatrices[item.matIdx] = null;
          ledHeadMatrices[item.matIdx] = null;
          ledLampSites[item.siteIdx] = null;
          lampCount[cls]--;
          recordShelterAction(shelterPlacement.dropped, 'led');
        }
      }
    }
    for (const item of badCurb) {
      const hw = item.w / 2;
      let movedP = null;
      if (item.kind !== 'bollard' && item.e) {
        for (let s = 1; s <= 12 && !movedP; s += 0.5) {
          for (const dir of [1, -1]) {
            const su = item.u + (dir * s) / item.e.len;
            if (su < 0.05 || su > 0.95) continue;
            const cand = curbSpot(item.e, su, item.inset);
            if (!isOnSidewalk(cand.x, cand.z, 0.45) || !rectClearOfShelters(cand.x, cand.z, hw, hw, 0)) continue;
            if (!clearOfPlacedTrees(cand.x, cand.z, 2.2)) continue;
            if (!isClearOfPoles(cand.x, cand.z, item.clear) || !clearOfRoads(cand.x, cand.z, hw + 0.05) ||
                !clearOfCrosswalks(cand.x, cand.z, hw) || !clearOfRails(cand.x, cand.z, item.w * 0.71)) continue;
            movedP = cand;
            break;
          }
        }
      }
      if (movedP) {
        item.pole.x = movedP.x;
        item.pole.z = movedP.z;
        addPole(item.pole);
        const rTop = FURNITURE_TOP[item.kind][0];
        footprints[item.fpIdx] = { minX: movedP.x - hw, maxX: movedP.x + hw, minZ: movedP.z - hw, maxZ: movedP.z + hw, kind: item.kind };
        colliders[item.colIdx] = { minX: movedP.x - rTop, maxX: movedP.x + rTop, minZ: movedP.z - rTop, maxZ: movedP.z + rTop, maxY: FURNITURE_TOP[item.kind][1] };
        dummy.position.set(movedP.x, 0.2, movedP.z);
        dummy.rotation.set(0, item.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        item.list[item.matIdx] = dummy.matrix.clone();
        recordShelterAction(shelterPlacement.moved, item.kind);
      } else {
        footprints[item.fpIdx] = null;
        colliders[item.colIdx] = null;
        item.list[item.matIdx] = null;
        recordShelterAction(shelterPlacement.dropped, item.kind);
      }
    }
    for (const item of badKiosks) {
      footprints[item.fpIdx] = null;
      colliders[item.colIdx] = null;
      item.list[item.matIdx] = null;
      recordShelterAction(shelterPlacement.dropped, item.kind);
    }
    const compact = (arr) => {
      let w = 0;
      for (let i = 0; i < arr.length; i++) if (arr[i] !== null) arr[w++] = arr[i];
      arr.length = w;
    };
    for (const arr of [footprints, colliders, mastMatrices, ledHeadMatrices, gasPostMatrices,
      streetPointSites, ledLampSites, hydrantMatrices, postBoxMatrices, parkingMatrices,
      bollardMatrices, kioskMatrices, flowerMatrices, columnMatrices]) compact(arr);
  }
  addMatrixArrayInstanced(mastAndHeadGeo, poleMetalMat, mastMatrices);
  addMatrixArrayInstanced(ledLensGeo, lampBulbGlow, ledHeadMatrices, false);
  addMatrixArrayInstanced(gasPostGeo, castIronMat, gasPostMatrices);
  addMatrixArrayInstanced(gasGlassGeo, gasGlassGlow, gasPostMatrices, false);
  addMatrixArrayInstanced(hydrantGeo, hydrantMat, hydrantMatrices);
  addMatrixArrayInstanced(hydrantBandGeo, reflectiveWhiteMat, hydrantMatrices, false);
  addMatrixArrayInstanced(postBoxGeo, postBoxMat, postBoxMatrices);
  addMatrixArrayInstanced(postBoxPostGeo, castIronMat, postBoxMatrices);
  addMatrixArrayInstanced(postBoxBandGeo, yellowMat, postBoxMatrices, false);
  addMatrixArrayInstanced(parkingGeo, parkingMat, parkingMatrices);
  addMatrixArrayInstanced(parkingPanelGeo, parkingPanelMat, parkingMatrices, false);
  addMatrixArrayInstanced(parkingScreenGeo, screenMat, parkingMatrices, false);
  addMatrixArrayInstanced(bollardGeo, castIronMat, bollardMatrices);
  addMatrixArrayInstanced(bollardRingGeo, reflectiveWhiteMat, bollardMatrices, false);
  addMatrixArrayInstanced(kioskGeo, kioskMat, kioskMatrices);
  addMatrixArrayInstanced(kioskBandGeo, kioskBandMat, kioskMatrices);
  addMatrixArrayInstanced(kioskGlassGeo, kioskGlassMat, kioskMatrices, false);
  addMatrixArrayInstanced(flowerStandGeo, flowerStandMat, flowerMatrices);
  addMatrixArrayInstanced(flowerShelfGeo, flowerMat, flowerMatrices);
  addMatrixArrayInstanced(columnFrameGeo, columnFrameMat, columnMatrices);
  addMatrixArrayInstanced(columnDrumGeo, posterMat, columnMatrices);
  console.info(`[streetDetails] ${s1Matrices.length} signal heads and ${pedHeadMatrices.length} pedestrian heads on ` +
    `${signalPoleMatrices.length} poles at ${builtJunctions.size} junctions, ${plateCount} name plates; lamps ` +
    `${lampCount.main} main, ${lampCount.side} side, ${lampCount.old} gas; ${hydrantMatrices.length} hydrants, ` +
    `${postBoxMatrices.length} post boxes, ${parkingMatrices.length} parking machines, ${bollardMatrices.length} bollards, ` +
    `${kioskMatrices.length} kiosks, ${flowerMatrices.length} flower stands, ${columnMatrices.length} advertising columns`);
  console.info(`[streetDetails] ${treePositions.length} trees (${sidewalkTreePositions.length} street trees, ` +
    `${osmPlacement.placed} OSM mapped, ${osmPlacement.street} OSM street, ${osmPlacement.dropped} mapped dropped, ` +
    `${osmPlacement.planter} kept as plaza planters)`);

  const grateMat = createTreeGrateMaterial();
  const pitCurbMat = new THREE.MeshStandardNodeMaterial({ color: 0x484642, roughness: 0.88 });
  const pitSoilMat = new THREE.MeshStandardNodeMaterial({ color: 0x241c14, roughness: 0.96 });

  // Curbside tree pit surrounds & dark soil beds, with concentric cast-iron grates on the wider streets
  // (pits run along the curb: t.pitRot = PI/2 on cross streets)
  const pitCurbGeo = new THREE.BoxGeometry(1.7, 0.22, 2.6);
  const pitSoilGeo = new THREE.BoxGeometry(1.35, 0.23, 2.25);
  const pitGrateGeo = new THREE.RingGeometry(0.24, 0.82, 12, 1).rotateX(-Math.PI / 2);
  const gratedTrees = sidewalkTreePositions.filter((t) => t.grate !== false);

  let pitCurbInst = new THREE.InstancedMesh(pitCurbGeo, pitCurbMat, sidewalkTreePositions.length);
  let pitSoilInst = new THREE.InstancedMesh(pitSoilGeo, pitSoilMat, sidewalkTreePositions.length);
  let pitGrateInst = new THREE.InstancedMesh(pitGrateGeo, grateMat, Math.max(1, gratedTrees.length));
  pitCurbInst.receiveShadow = true;
  pitSoilInst.receiveShadow = true;
  pitGrateInst.receiveShadow = true;
  pitGrateInst.count = gratedTrees.length;

  sidewalkTreePositions.forEach((t, i) => {
    dummy.rotation.set(0, t.pitRot || 0, 0);
    dummy.scale.set(t.pitS || 1, 1, 1);
    dummy.position.set(t.x, 0.19, t.z);
    dummy.updateMatrix();
    pitCurbInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x, 0.20, t.z);
    dummy.updateMatrix();
    pitSoilInst.setMatrixAt(i, dummy.matrix);
  });
  gratedTrees.forEach((t, i) => {
    dummy.rotation.set(0, 0, 0);
    dummy.position.set(t.x, 0.225, t.z);
    dummy.updateMatrix();
    pitGrateInst.setMatrixAt(i, dummy.matrix);
  });
  pitCurbInst.instanceMatrix.needsUpdate = true;
  pitSoilInst.instanceMatrix.needsUpdate = true;
  pitGrateInst.instanceMatrix.needsUpdate = true;
  for (const pit of [pitCurbInst, pitSoilInst, pitGrateInst]) pit.computeBoundingSphere();
  group.add(pitCurbInst, pitSoilInst, pitGrateInst);

  function hashPos(x, y, z) {
    const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
    return s - Math.floor(s);
  }

  // Procedural trees (js/trees.js): species skeletons with leaf-spray cards, one instanced mesh per species, variant &
  // level of detail, each tree's level following the camera
  // Keep a lightweight tree-crown list only until addRuntimeSignalHeads finishes so overhead heads avoid crowns.
  let signalTreeCrowns = treePositions.map((t) => ({
    x: t.x,
    z: t.z,
    r: ((SPECIES_CROWN_R && SPECIES_CROWN_R[t.species || 0]) || 4.6) * (t.scale || 1) * 0.78,
    top: (t.y ?? 0.22) + 11.5 * (t.scale || 1),
    bot: (t.y ?? 0.22) + 2.2 * (t.scale || 1)
  }));
  const treeField = createTreeField(scene, treePositions);
  group.add(treeField.group);
  // The tree field copied these sites into its LOD buffers. Drop our staging list and the pit mesh references:
  // after culling replaces the pits with chunks, no runtime helper should retain their original instance buffers.
  treePositions = null;
  pitCurbInst = null;
  pitSoilInst = null;
  pitGrateInst = null;

  // These private placement indexes have no readers after the tree loops above (including the late signal-head
  // audit below). Escaping lighting/signal helpers share this scope, retaining ~66 MB of otherwise dead caches.
  // Keep the actual sites, colliders, lot geometry and furnished network for their runtime consumers.
  curbEdgeIndexes.clear();
  placedTreeCells.clear();
  wallGrid.clear();
  treeKeepouts.clear();
  osmCells.clear();
  lotCache.clear();

  // =========================================================================
  // 5. CLUSTERED STREETLIGHTS & STREET FURNITURE LIGHT POOLS
  // =========================================================================
  for (const s of parkLampSites || []) {
    streetPointSites.push({ x: s.x, y: s.y, z: s.z, color: 0xffe4b4, intensity: 32, dist: 14.0 });
  }
  for (const s of opts.canopyFixtureSites || []) {
    streetPointSites.push({ x: s.x, y: s.y - 0.15, z: s.z, color: 0xffe8c2, intensity: 25, dist: 12 });
  }

  const STREETLIGHT_SPOT_POOL = 36;
  const STREET_POINT_POOL = 48;
  const STREETLIGHT_DIST = 115;
  const STREETLIGHT_DIST_SQ = STREETLIGHT_DIST * STREETLIGHT_DIST;
  const STREET_POINT_DIST = 110;
  const STREET_POINT_DIST_SQ = STREET_POINT_DIST * STREET_POINT_DIST;

  const streetLightsGroup = new THREE.Group();
  streetLightsGroup.name = 'StreetClusteredLights';
  scene.add(streetLightsGroup);

  const streetlightSpotPool = [];
  for (let i = 0; i < STREETLIGHT_SPOT_POOL; i++) {
    // LED luminaire: wide downward spread (0.96 rad half-angle) illuminating both road and sidewalk
    const spot = new THREE.SpotLight(0xffe8c2, 0, 25, 0.96, 0.82, 1.25);
    spot.position.set(0, -1000, 0);
    spot.target.position.set(0, -1001, 0);
    streetLightsGroup.add(spot, spot.target);
    streetlightSpotPool.push(spot);
  }

  const streetPointPool = [];
  for (let i = 0; i < STREET_POINT_POOL; i++) {
    const pt = new THREE.PointLight(0xffe4b4, 0, 12, 1.35);
    pt.position.set(0, -1000, 0);
    streetLightsGroup.add(pt);
    streetPointPool.push(pt);
  }

  const activeLeds = [];
  const activePoints = [];

  function smoothFade(d, start, end) {
    const t = Math.min(1, Math.max(0, (end - d) / (end - start)));
    return t * t * (3 - 2 * t);
  }

  function update(camera) {
    updateSignalTexture();
    if (!camera) return;
    const glow = cityUniforms && cityUniforms.uInteriorGlow ? cityUniforms.uInteriorGlow.value : 0.48;
    // Streetlights fade in smoothly as dusk approaches (matching lampBulbGlow smoothstep(0.4, 1.1, uInteriorGlow))
    const lampScale = Math.min(1.25, Math.max(0.0, (glow - 0.36) * 1.15));
    if (lampScale <= 0.001) {
      for (let i = 0; i < STREETLIGHT_SPOT_POOL; i++) {
        streetlightSpotPool[i].intensity = 0;
        streetlightSpotPool[i].position.set(0, -1000, 0);
      }
      for (let i = 0; i < STREET_POINT_POOL; i++) {
        streetPointPool[i].intensity = 0;
        streetPointPool[i].position.set(0, -1000, 0);
      }
      return;
    }

    const cx = camera.position.x;
    const cy = camera.position.y;
    const cz = camera.position.z;
    const me = camera.matrixWorld.elements;
    const fwdX = -me[8];
    const fwdZ = -me[10];

    let ledCount = 0;
    for (let i = 0; i < ledLampSites.length; i++) {
      const s = ledLampSites[i];
      const dx = s.x - cx;
      const dz = s.z - cz;
      const d2 = dx * dx + dz * dz + cy * cy;
      if (d2 > STREETLIGHT_DIST_SQ) continue;
      const d = Math.sqrt(d2);
      const forwardDot = dx * fwdX + dz * fwdZ;
      const effDist = d + Math.max(0, 6.0 - forwardDot) * 2.8;
      if (effDist >= STREETLIGHT_DIST) continue;
      s._effDist = effDist;
      activeLeds[ledCount++] = s;
    }
    activeLeds.length = ledCount;
    if (ledCount > 1) activeLeds.sort((a, b) => a._effDist - b._effDist);

    const ledCutoff = ledCount > STREETLIGHT_SPOT_POOL
      ? Math.min(STREETLIGHT_DIST, activeLeds[STREETLIGHT_SPOT_POOL]._effDist)
      : STREETLIGHT_DIST;
    const spotUsed = Math.min(ledCount, STREETLIGHT_SPOT_POOL);
    for (let i = 0; i < spotUsed; i++) {
      const s = activeLeds[i];
      const fade = smoothFade(s._effDist, ledCutoff * 0.62, ledCutoff);
      const spot = streetlightSpotPool[i];
      spot.position.set(s.x, s.y, s.z);
      spot.target.position.set(s.tx, 0.0, s.tz);
      spot.target.updateMatrixWorld();
      spot.intensity = 88.0 * lampScale * fade;
    }
    for (let i = spotUsed; i < STREETLIGHT_SPOT_POOL; i++) {
      streetlightSpotPool[i].intensity = 0;
      streetlightSpotPool[i].position.set(0, -1000, 0);
    }

    let ptCount = 0;
    for (let i = 0; i < streetPointSites.length; i++) {
      const s = streetPointSites[i];
      const dx = s.x - cx;
      const dz = s.z - cz;
      const d2 = dx * dx + dz * dz + cy * cy;
      if (d2 > STREET_POINT_DIST_SQ) continue;
      const d = Math.sqrt(d2);
      const forwardDot = dx * fwdX + dz * fwdZ;
      const effDist = d + Math.max(0, 6.0 - forwardDot) * 2.8;
      if (effDist >= STREET_POINT_DIST) continue;
      s._effDist = effDist;
      activePoints[ptCount++] = s;
    }
    activePoints.length = ptCount;
    if (ptCount > 1) activePoints.sort((a, b) => a._effDist - b._effDist);

    const ptCutoff = ptCount > STREET_POINT_POOL
      ? Math.min(STREET_POINT_DIST, activePoints[STREET_POINT_POOL]._effDist)
      : STREET_POINT_DIST;
    const ptUsed = Math.min(ptCount, STREET_POINT_POOL);
    for (let i = 0; i < ptUsed; i++) {
      const s = activePoints[i];
      const fade = smoothFade(s._effDist, ptCutoff * 0.62, ptCutoff);
      const pt = streetPointPool[i];
      pt.color.setHex(s.color);
      pt.position.set(s.x, s.y, s.z);
      pt.distance = s.dist;
      pt.intensity = s.intensity * lampScale * fade;
    }
    for (let i = ptUsed; i < STREET_POINT_POOL; i++) {
      streetPointPool[i].intensity = 0;
      streetPointPool[i].position.set(0, -1000, 0);
    }
  }

  const staticHeadSites = vehicleHeadSites.slice();

  // Shared by the diagnostic audit and boot-time placement. Clearance is conservative: a pole's 0.3 m square
  // is expanded by the exact margins used by lane, curve and pedestrian checks when the network is rebuilt.
  function auditRuntimeSignalHeads(network, pedRoutes, place = false, supports = null, railLayout = null) {
    const heads = [], entries = [], cell = 16, headReach = 30;
    // The tram/rail supports are only needed for span anchors and heads, but checking every support for every
    // sampled foot is quadratic; a 8 m bucket grid keeps each test to the few supports within 3.1 m.
    const supportCell = 8;
    const supportCells = supports ? new Map() : null;
    if (supportCells) for (const s of supports) {
      const k = (Math.floor(s.x / supportCell) + 4096) * 8192 + (Math.floor(s.z / supportCell) + 4096);
      const list = supportCells.get(k);
      if (list) list.push(s);
      else supportCells.set(k, [s]);
    }
    const supportClear = (px, pz) => {
      if (!supportCells) return true;
      const i = Math.floor(px / supportCell), j = Math.floor(pz / supportCell);
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        const list = supportCells.get((i + di + 4096) * 8192 + (j + dj + 4096));
        if (!list) continue;
        for (const s of list) if (Math.hypot(px - s.x, pz - s.z) < 3.1) return false;
      }
      return true;
    };
    // This build-local grid covers the city (cell coordinates below 1,000 in magnitude). Numeric keys avoid
    // allocating a coordinate string for every curve/lane/building bucket entry and every placement probe.
    const key = (x, z) => Math.floor(x / cell) * 100000 + Math.floor(z / cell);
    const index = () => new Map();
    const file = (map, item, minX, maxX, minZ, maxZ) => {
      const ix0 = Math.floor(minX / cell), ix1 = Math.floor(maxX / cell);
      const iz0 = Math.floor(minZ / cell), iz1 = Math.floor(maxZ / cell);
      for (let ix = ix0; ix <= ix1; ix++) {
        for (let iz = iz0; iz <= iz1; iz++) {
          const k = ix * 100000 + iz;
          let list = map.get(k);
          if (!list) {
            list = [];
            map.set(k, list);
          }
          list.push(item);
        }
      }
    };
    const EMPTY = [];
    const lookup = (map, x, z) => map.get(key(x, z)) || EMPTY;
    const curves = index(), lanes = index(), crossings = index(), buildings = index(), overhead = index();
    const highOverhead = index();
    for (const n of network.nodes) for (const e of n.in) for (const move of e.moves) {
      for (let i = 0; i < move.out.length; i++) {
        const j = move.out[i];
        if (j < 0) continue;
        const curve = network.connector(e, i, move.to, j), point = {};
        for (let k = 1; k < 10; k++) {
          network.curvePoint(curve, curve.len * k / 10, point, false);
          const p = { x: point.x, z: point.z };
          file(curves, p, p.x - 0.95, p.x + 0.95, p.z - 0.95, p.z + 0.95);
        }
      }
    }
    // The original laneOpen tests 2.5 m samples on the whole untrimmed run, not just its visible edge.
    for (const e of network.edges) for (const lane of e.lanes) {
      const margin = 1.35;
      const x0 = e.x0 + e.rx * lane, z0 = e.z0 + e.rz * lane;
      const x1 = x0 + e.dx * e.span, z1 = z0 + e.dz * e.span;
      const segment = { ax: x0, az: z0, bx: x1, bz: z1, margin };
      file(lanes, segment, Math.min(x0, x1) - margin, Math.max(x0, x1) + margin,
        Math.min(z0, z1) - margin, Math.max(z0, z1) + margin);
    }
    const addWalk = (walks, track) => {
      const ax = track.ax, az = track.az, bx = ax + track.ux * track.len, bz = az + track.uz * track.len;
      // clear() tests an axis-aligned box around each one-metre step, so include that step as well as
      // its 0.4 m clearance and the pole footprint. A narrow diagonal corridor alone misses box corners.
      const margin = 1.55;
      const segment = { ax, az, bx, bz, margin };
      file(walks, segment, Math.min(ax, bx) - margin, Math.max(ax, bx) + margin,
        Math.min(az, bz) - margin, Math.max(az, bz) + margin);
    };
    for (const c of pedRoutes.crosswalks) {
      const margin = c.h + 2.75;
      file(crossings, c, Math.min(c.ax, c.bx) - margin, Math.max(c.ax, c.bx) + margin,
        Math.min(c.az, c.bz) - margin, Math.max(c.az, c.bz) + margin);
    }
    for (const c of buildingColliders) {
      if ((c.minY ?? 0) > SIGNAL_POLE_H + 0.1 || (c.maxY ?? Infinity) < 0.1) continue;
      file(buildings, c, c.minX - 0.3, c.maxX + 0.3, c.minZ - 0.3, c.maxZ + 0.3);
    }
    // Tall obstacles an arm at 5.55 m would hit: buildings, bridge decks and other colliders spanning the arm's
    // height. The ground index above stops at 4.3 m and misses the viaducts that cross several signal approaches.
    for (const c of buildingColliders) {
      if ((c.minY ?? 0) > OVERHEAD_ARM_Y + 0.6 || (c.maxY ?? Infinity) < OVERHEAD_ARM_Y - 0.6) continue;
      file(overhead, c, c.minX - 0.15, c.maxX + 0.15, c.minZ - 0.15, c.maxZ + 0.15);
    }
    // Span-wire stays run at 10 m, so check the tall colliders that the 5.55 m arm index filters out.
    for (const c of buildingColliders) {
      if ((c.minY ?? 0) > SPAN_MAST_H + 0.3 || (c.maxY ?? Infinity) < SPAN_Y - 0.6) continue;
      file(highOverhead, c, c.minX - 0.15, c.maxX + 0.15, c.minZ - 0.15, c.maxZ + 0.15);
    }
    // Stays from reused traction poles run lower, at 7.2 m, where a tram pole still stands above the wire.
    const lowOverhead = index();
    for (const c of buildingColliders) {
      if ((c.minY ?? 0) > SPAN_TRAM_TOP + 0.6 || (c.maxY ?? Infinity) < SPAN_TRAM_TOP - 0.6) continue;
      file(lowOverhead, c, c.minX - 0.15, c.maxX + 0.15, c.minZ - 0.15, c.maxZ + 0.15);
    }
    // Viaduct colliders are built after signal placement. Reserve the rail bed and a conservative 6 m above its
    // deck for the train and contact wire. Railway contact and messenger wires stand 5.6 m and 7 m above rail level;
    // both span heights are below this envelope for the elevated decks.
    for (const v of railLayout?.viaducts || []) for (const p of v.pieces) {
      if (v.deckY + 6 < SPAN_TRAM_TOP) continue;
      const margin = 2.7;
      const c = { railPiece: p, minX: Math.min(p.ax, p.bx) - margin, maxX: Math.max(p.ax, p.bx) + margin,
        minZ: Math.min(p.az, p.bz) - margin, maxZ: Math.max(p.az, p.bz) + margin };
      if (v.deckY + 6 >= SPAN_Y) file(highOverhead, c, c.minX, c.maxX, c.minZ, c.maxZ);
      file(lowOverhead, c, c.minX, c.maxX, c.minZ, c.maxZ);
    }
    // Segment intersects a square around the candidate (the rectangle query used by walkable/pathClear).
    const intersects = (s, x, z) => {
      let lo = 0, hi = 1;
      const m = s.margin;
      const dx = s.bx - s.ax;
      if (Math.abs(dx) < 1e-9) {
        if (Math.abs(s.ax - x) > m) return false;
      } else {
        const inv = 1 / dx;
        const t0 = (x - m - s.ax) * inv, t1 = (x + m - s.ax) * inv;
        lo = Math.max(lo, t0 < t1 ? t0 : t1);
        hi = Math.min(hi, t0 > t1 ? t0 : t1);
        if (lo > hi) return false;
      }
      const dz = s.bz - s.az;
      if (Math.abs(dz) < 1e-9) {
        if (Math.abs(s.az - z) > m) return false;
      } else {
        const inv = 1 / dz;
        const t0 = (z - m - s.az) * inv, t1 = (z + m - s.az) * inv;
        lo = Math.max(lo, t0 < t1 ? t0 : t1);
        hi = Math.min(hi, t0 > t1 ? t0 : t1);
        if (lo > hi) return false;
      }
      return true;
    };
    const TREE_CELL = 24;
    const treeCells = new Map();
    if (place && signalTreeCrowns) {
      for (const t of signalTreeCrowns) {
        const ix = Math.floor(t.x / TREE_CELL), iz = Math.floor(t.z / TREE_CELL);
        const k = (ix + 4096) * 8192 + (iz + 4096);
        let arr = treeCells.get(k);
        if (!arr) treeCells.set(k, arr = []);
        arr.push(t);
      }
    }
    const overheadTreeClear = (edge, x, z, target) => {
      if (!treeCells.size) return true;
      const ix0 = Math.floor((target.x - 8) / TREE_CELL), ix1 = Math.floor((target.x + 8) / TREE_CELL);
      const iz0 = Math.floor((target.z - 8) / TREE_CELL), iz1 = Math.floor((target.z + 8) / TREE_CELL);
      for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
        for (const t of treeCells.get((ix + 4096) * 8192 + (iz + 4096)) || []) {
          if (OVERHEAD_Y < t.bot - 0.6 || OVERHEAD_Y > t.top + 0.6) continue;
          if (Math.hypot(target.x - t.x, target.z - t.z) < t.r + 0.8) return false;
        }
      }
      const lane = (target.x - x) * edge.rx + (target.z - z) * edge.rz;
      const qx = x - edge.dx * 20 + edge.rx * lane, qz = z - edge.dz * 20 + edge.rz * lane;
      const sx0 = Math.floor((Math.min(qx, target.x) - 8) / TREE_CELL);
      const sx1 = Math.floor((Math.max(qx, target.x) + 8) / TREE_CELL);
      const sz0 = Math.floor((Math.min(qz, target.z) - 8) / TREE_CELL);
      const sz1 = Math.floor((Math.max(qz, target.z) + 8) / TREE_CELL);
      const dx = target.x - qx, dz = target.z - qz, l2 = dx * dx + dz * dz;
      for (let ix = sx0; ix <= sx1; ix++) for (let iz = sz0; iz <= sz1; iz++) {
        for (const t of treeCells.get((ix + 4096) * 8192 + (iz + 4096)) || []) {
          const u = l2 ? Math.max(0, Math.min(1, ((t.x - qx) * dx + (t.z - qz) * dz) / l2)) : 0;
          const ry = 1.2 + (OVERHEAD_Y - 1.2) * u;
          if (ry < t.bot - 0.3 || ry > t.top + 0.3) continue;
          if (Math.hypot(qx + dx * u - t.x, qz + dz * u - t.z) < t.r + 0.3) return false;
        }
      }
      return true;
    };
    const root = (p) => { while (p && p.alias) p = p.alias; return p; };
    const headsByRoot = new Map();
    for (const h of vehicleHeadSites) {
      const r = root(h.site.timing);
      let list = headsByRoot.get(r);
      if (!list) headsByRoot.set(r, list = []);
      list.push(h);
    }
    const staticByTiming = new Map();
    if (place) {
      for (const h of staticHeadSites) {
        const idx = h.site.timing.index;
        let list = staticByTiming.get(idx);
        if (!list) staticByTiming.set(idx, list = []);
        list.push(h);
      }
    }
    const recordHead = (head) => {
      heads.push(head);
      vehicleHeadSites.push(head);
      const r = root(head.site.timing);
      let list = headsByRoot.get(r);
      if (!list) headsByRoot.set(r, list = []);
      list.push(head);
    };
    const findSameHead = (list, node, edge, x, z) => list.find((h) => {
      const swap = Math.abs(h.site.timing.mainUx * node.signalTiming.mainUx +
        h.site.timing.mainUz * node.signalTiming.mainUz) <= 0.82;
      const ox = h.p.x - x, oz = h.p.z - z;
      return (h.group0 !== swap) === (edge.axisIndex === 0) &&
        -h.a.ux * edge.dx - h.a.uz * edge.dz > 0.9 && Math.hypot(ox, oz) <= headReach &&
        // an overhead head serves the edge it hangs over, 10.5-15 m past ITS stop line (Table 7.2), never one it
        // would stand upstream of or too close to; a ground head stands at most STOP_SETBACK past the line
        (h.overhead ? ox * edge.dx + oz * edge.dz >= OVERHEAD_AHEAD_MIN - 1e-6 &&
          ox * edge.dx + oz * edge.dz <= OVERHEAD_AHEAD_MAX + 1e-6 : ox * edge.dx + oz * edge.dz <= STOP_SETBACK);
    });
    const findApproachHead = (list, node, edge) => list.find((h) => {
      const swap = Math.abs(h.site.timing.mainUx * node.signalTiming.mainUx +
        h.site.timing.mainUz * node.signalTiming.mainUz) <= 0.82;
      return (node.signalTiming.pedestrian || (h.group0 !== swap) === (edge.axisIndex === 0)) &&
        Math.hypot(h.p.x - node.x, h.p.z - node.z) < 45 &&
        h.a.ux * edge.inArm.ux + h.a.uz * edge.inArm.uz > 0.98;
    });
    const repeaterMode = place === 'repeaters';
    const sightBlockedBySupport = (edge, x, z, heads) => {
      if (!supports?.length) return false;
      for (let li = 0; li < edge.lanes.length; li++) {
        for (const back of [1, 20]) {
          const ex = x - edge.dx * back + edge.rx * edge.lanes[li];
          const ez = z - edge.dz * back + edge.rz * edge.lanes[li];
          let anyClear = false;
          for (const h of heads) {
            const hx = h.p.x + h.a.ux * 0.18, hz = h.p.z + h.a.uz * 0.18;
            const dx = hx - ex, dz = hz - ez, len2 = dx * dx + dz * dz;
            let hit = false;
            for (const s of supports) {
              const t = len2 ? ((s.x - ex) * dx + (s.z - ez) * dz) / len2 : 0;
              if (t <= 0.01 || t >= 0.98) continue;
              if (Math.hypot(s.x - (ex + dx * t), s.z - (ez + dz * t)) < 0.35) { hit = true; break; }
            }
            if (!hit) { anyClear = true; break; }
          }
          if (!anyClear) return true;
        }
      }
      return false;
    };
    for (const node of network.nodes) {
      if (!node.signalTiming) continue;
      const nodeRoot = root(node.signalTiming);
      let planHeads = headsByRoot.get(nodeRoot);
      const staticHeads = place ? (staticByTiming.get(node.signalTiming.index) || []) : null;
      const pending = [];
      for (const edge of node.in) {
        if (repeaterMode) {
          if (!node.signal || node.signalTiming.disabled || !edge.lanes.length || !planHeads) continue;
          const mine = planHeads.filter((h) => {
            const swap = Math.abs(h.site.timing.mainUx * node.signalTiming.mainUx +
              h.site.timing.mainUz * node.signalTiming.mainUz) <= 0.82;
            return (node.signalTiming.pedestrian || (h.group0 !== swap) === (edge.axisIndex === 0)) &&
              Math.hypot(h.p.x - node.x, h.p.z - node.z) < 45 &&
              h.a.ux * edge.inArm.ux + h.a.uz * edge.inArm.uz > 0.98;
          });
          if (!mine.length || mine.some((h) => h.overhead)) continue;
          const x = edge.sx + edge.dx * edge.len, z = edge.sz + edge.dz * edge.len;
          if (!sightBlockedBySupport(edge, x, z, mine)) continue;
          pending.push({ entry: {}, edge, x, z });
          continue;
        }
        if (place && staticHeads.some((h) =>
          Math.hypot(h.p.x - node.x, h.p.z - node.z) < 45 &&
          h.a.ux * edge.inArm.ux + h.a.uz * edge.inArm.uz > 0.98)) continue;
        const x = edge.sx + edge.dx * edge.len, z = edge.sz + edge.dz * edge.len;
        const entry = { node, edge, x, z };
        entries.push(entry);
        if (!node.signal || node.signalTiming.disabled || !edge.lanes.length) { entry.class = 'D'; continue; }
        const sameHead = planHeads && findSameHead(planHeads, node, edge, x, z);
        if (sameHead) { entry.class = 'A'; entry.head = sameHead; continue; }
        // The first pass already serves an approach when a same-phase head on the same plan faces it within 45 m.
        // A head with the other group does not count, or the audit would report A for an approach that still has
        // no signal of its own phase. Pedestrian-only signals run one shared phase for both groups (axisIndex 0),
        // so either group's head serves the approach there.
        const approachHead = planHeads && findApproachHead(planHeads, node, edge);
        if (approachHead) { entry.class = 'A'; entry.head = approachHead; continue; }
        pending.push({ entry, edge, x, z });
      }
      if (!pending.length) continue;
      let nodeWalks = null, placedForNode = false;
      const getWalks = () => {
        if (nodeWalks) return nodeWalks;
        nodeWalks = index();
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (const p of pending) {
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.z < minZ) minZ = p.z;
          if (p.z > maxZ) maxZ = p.z;
        }
        let reach = 0, maxHalf = 0;
        for (const incoming of node.in) {
          const endX = incoming.sx + incoming.dx * incoming.len, endZ = incoming.sz + incoming.dz * incoming.len;
          reach = Math.max(reach, Math.hypot(endX - node.x, endZ - node.z) + incoming.half + 35);
          if (incoming.half > maxHalf) maxHalf = incoming.half;
        }
        const pad = Math.max(40, maxHalf + 35);
        minX -= pad; maxX += pad; minZ -= pad; maxZ += pad;
        for (const track of pedRoutes.segmentsNear(node.x, node.z, reach, node)) {
          const ax = track.ax, az = track.az, bx = ax + track.ux * track.len, bz = az + track.uz * track.len;
          if ((ax > bx ? ax : bx) < minX || (ax < bx ? ax : bx) > maxX ||
              (az > bz ? az : bz) < minZ || (az < bz ? az : bz) > maxZ) continue;
          addWalk(nodeWalks, track);
        }
        return nodeWalks;
      };
      for (const { entry, edge, x, z } of pending) {
        if (placedForNode && !repeaterMode) {
          planHeads = headsByRoot.get(nodeRoot);
          const sameHead = planHeads && findSameHead(planHeads, node, edge, x, z);
          if (sameHead) { entry.class = 'A'; entry.head = sameHead; continue; }
          const approachHead = planHeads && findApproachHead(planHeads, node, edge);
          if (approachHead) { entry.class = 'A'; entry.head = approachHead; continue; }
        }
        const reasons = {}, candidates = [];
        let walks = getWalks();
        let closest = null, sampleCount = 0;
        const failures = (px, pz, stopEarly, skipRail = false) => {
          const fail = [];
          const b = blockAt(px, pz);
          const pad = b && b.median ? 0.9 : 0.4;
          let curb = Boolean(b && !b.underpass && !inPlaza(px, pz, 0.5, true));
          if (curb) {
            const med = !!b.median;
            const q1 = blockAt(px + pad, pz), q2 = q1 && !!q1.median === med ? blockAt(px - pad, pz) : null;
            const q3 = q2 && !!q2.median === med ? blockAt(px, pz + pad) : null;
            const q4 = q3 && !!q3.median === med ? blockAt(px, pz - pad) : null;
            curb = Boolean(q4 && !!q4.median === med);
          }
          if (!curb) { fail.push('curb'); if (stopEarly) return fail; }
          if (!skipRail && !clearOfRails(px, pz, 0.22)) { fail.push('rail'); if (stopEarly) return fail; }
          let crossing = false;
          for (const c of lookup(crossings, px, pz)) {
            const dx = c.bx - c.ax, dz = c.bz - c.az, len = Math.hypot(dx, dz);
            const along = ((px - c.ax) * dx + (pz - c.az) * dz) / len;
            const across = Math.abs((px - c.ax) * dz - (pz - c.az) * dx) / len;
            if (along > -2.75 && along < len + 2.75 && across < c.h + 0.4) { crossing = true; break; }
          }
          if (!clearOfCrosswalks(px, pz, 0.15) || crossing) { fail.push('crosswalk'); if (stopEarly) return fail; }
          if (roadClearance(px, pz) < 0.8) { fail.push('road'); if (stopEarly) return fail; }
          if (!isClearOfPoles(px, pz, 1.4)) { fail.push('furniture'); if (stopEarly) return fail; }
          for (const p of lookup(curves, px, pz)) {
            if (Math.abs(p.x - px) < 0.95 && Math.abs(p.z - pz) < 0.95) {
              fail.push('curve'); if (stopEarly) return fail; break;
            }
          }
          for (const s of lookup(lanes, px, pz)) {
            if (intersects(s, px, pz)) { fail.push('lane'); if (stopEarly) return fail; break; }
          }
          for (const s of lookup(walks, px, pz)) {
            if (intersects(s, px, pz)) { fail.push('pedestrian route'); if (stopEarly) return fail; break; }
          }
          for (const c of lookup(buildings, px, pz)) {
            if (px >= c.minX - 0.15 && px <= c.maxX + 0.15 && pz >= c.minZ - 0.15 && pz <= c.maxZ + 0.15) {
              fail.push('building'); if (stopEarly) return fail; break;
            }
          }
          return fail;
        };
        // A mast arm may pass over the roadway but not through a tall wall, a bridge deck or the tram envelope.
        // The 0.5 m samples keep the whole arm and head at least 2.22 m from every track centreline
        // (RAIL_PROP_KEEP + 0.22 m), the same rule the pole foot meets; 1.5 m steps missed a head over a rail by 2 m.
        const armClear = (from, to) => {
          const dx = to.x - from.x, dz = to.z - from.z, len = Math.hypot(dx, dz);
          const steps = Math.max(1, Math.ceil(len / 0.5));
          for (let i = 0; i <= steps; i++) {
            const px = from.x + dx * i / steps, pz = from.z + dz * i / steps;
            if (!clearOfRails(px, pz, 0.22) || !supportClear(px, pz)) return false;
            if (lookup(overhead, px, pz).some((c) => px >= c.minX - 0.15 && px <= c.maxX + 0.15 &&
              pz >= c.minZ - 0.15 && pz <= c.maxZ + 0.15)) return false;
          }
          return true;
        };
        // A span stay is above the contact wire, so only tall walls and bridge decks matter; the drop to the head
        // still samples the 5.55 m index.
        const wireClear = (from, to, high) => {
          const dx = to.x - from.x, dz = to.z - from.z, len = Math.hypot(dx, dz);
          const steps = Math.max(1, Math.ceil(len / 0.5));
          for (let i = 0; i <= steps; i++) {
            const px = from.x + dx * i / steps, pz = from.z + dz * i / steps;
            if (lookup(high, px, pz).some((c) => {
              if (c.railPiece) {
                const p = c.railPiece, dx = p.bx - p.ax, dz = p.bz - p.az, len2 = dx * dx + dz * dz;
                const t = len2 ? Math.max(0, Math.min(1, ((px - p.ax) * dx + (pz - p.az) * dz) / len2)) : 0;
                return Math.hypot(px - p.ax - t * dx, pz - p.az - t * dz) <= 2.7;
              }
              return px >= c.minX - 0.15 && px <= c.maxX + 0.15 && pz >= c.minZ - 0.15 && pz <= c.maxZ + 0.15;
            })) return false;
          }
          return true;
        };
        // Overhead fallback: pair the head with an existing signal pole or a mast foot on any clear block within
        // 12 m, including medians and sidewalk points 6-12 m from the curb. Table 7.2 of załącznik 3 (Dz.U. 2015
        // poz. 1314, identical in Dz.U. 2019 poz. 2311) measures from the signal's front face BACK to the stop line:
        // overhead heads hang OVERHEAD_AHEAD_MIN (the 5.5 m row, 10.5 m; the 5.3 m head sits between the 4.5 m and
        // 5.5 m rows) to OVERHEAD_AHEAD_MAX metres PAST the line, over or beyond the junction, so the lead driver sees
        // them. The first version put them 8-15 m upstream, behind the driver (browser-checks-signals-2026-11-17.md).
        // Without a site past the line the approach stays unplaced (class C); nothing falls back to the old side.
        const findOverhead = () => {
          // Pair the head with the support's longitudinal position, clamped to the visibility band; the head goes
          // over the nearest lane. The arm is not always lateral: it often runs along the approach as well.
          const targetFor = (along, lat) => {
            let lane = edge.lanes[0];
            for (const value of edge.lanes) if (Math.abs(value - lat) < Math.abs(lane - lat)) lane = value;
            const t = Math.max(OVERHEAD_AHEAD_MIN, Math.min(OVERHEAD_AHEAD_MAX, along));
            return { x: x + edge.dx * t + edge.rx * lane, z: z + edge.dz * t + edge.rz * lane, along: t };
          };
          // Keep the mast foot 3.1 m from every track as a conservative buffer above the 1.75 m tram-pole and
          // 2.6 m railway-mast setbacks, and 3.1 m from the real tram poles and railway masts handed in by main.js.
          const mastClear = (px, pz) => clearOfRails(px, pz, 1.1) && supportClear(px, pz);
          // A mast on the lane's centre line between the queue and the head hides the head from every driver in that
          // lane (head 94 of browser-checks-overhead-heads-2026-11-30.md: an arm running straight down the approach
          // put its own mast 1.9 m in front of the lens, 0.08 m off the sightline). Masts within 0.45 m of the line are
          // out.
          const mastOnSightline = (px, pz, target) => {
            const along = (px - x) * edge.dx + (pz - z) * edge.dz;
            if (along <= -30 || along >= target.along - 0.5) return false;
            const lat = (px - x) * edge.rx + (pz - z) * edge.rz;
            return Math.abs(lat - ((target.x - x) * edge.rx + (target.z - z) * edge.rz)) < 0.45;
          };
          // A static signal pole (4.3 m with its cap) standing near the lead driver's sightline still hides the housing
          // when its top, projected from the 1.2 m eye 1 m behind the line to the head's distance, rises above the
          // housing bottom: head 94's old pole, 8.75 m past the line and 0.08 m off the lane line, covered the right
          // third of a head placed 13 m out (5.65 m projected against the 4.85 m housing bottom) but not one at 10.7 m
          // (4.92 m).
          const poleOnSightline = (target, foot) => {
            const lane = (target.x - x) * edge.rx + (target.z - z) * edge.rz, dHead = target.along + 1;
            for (const record of signalArmPoles.values()) for (const item of record.poles) {
              const q = item.p;
              if (foot && q.x === foot.x && q.z === foot.z) continue;
              const d = (q.x - x) * edge.dx + (q.z - z) * edge.dz + 1;
              if (d <= 0 || d >= dHead - 0.5) continue;
              if (Math.abs((q.x - x) * edge.rx + (q.z - z) * edge.rz - lane) > 0.3) continue;
              if (1.2 + (0.1 + SIGNAL_POLE_H - 1.2) * dHead / d > OVERHEAD_Y - 0.45) return true;
            }
            return false;
          };
          const alongLo = OVERHEAD_AHEAD_MIN - OVERHEAD_REACH, alongHi = OVERHEAD_AHEAD_MAX + OVERHEAD_REACH;
          let best = null;
          for (const record of signalArmPoles.values()) for (const item of record.poles) {
            const p = item.p, along = (p.x - x) * edge.dx + (p.z - z) * edge.dz;
            if (along < alongLo || along > alongHi || !mastClear(p.x, p.z)) continue;
            const lat = (p.x - x) * edge.rx + (p.z - z) * edge.rz;
            const target = targetFor(along, lat);
            const reach = Math.hypot(p.x - target.x, p.z - target.z);
            if (reach > OVERHEAD_REACH || reach < 0.3) continue;
            const score = reach - 3 + (overheadTreeClear(edge, x, z, target) ? 0 : 100);
            if (best && score >= best.score) continue;
            if (mastOnSightline(p.x, p.z, target) || poleOnSightline(target, p) ||
              (repeaterMode && sightBlockedBySupport(edge, x, z, [{ p: target, a: { ux: -edge.dx, uz: -edge.dz } }])) ||
              !armClear(p, target)) continue;
            best = { foot: p, existing: true, reach, score, target };
          }
          for (let along = Math.floor(alongLo); along <= alongHi; along += 1) {
            const t = Math.max(OVERHEAD_AHEAD_MIN, Math.min(OVERHEAD_AHEAD_MAX, along));
            const dAlong = along - t;
            if (Math.abs(dAlong) > OVERHEAD_REACH) continue;
            for (let lat = -edge.half - 24; lat <= edge.half + 24; lat += 0.8) {
              let lane = edge.lanes[0];
              for (const value of edge.lanes) if (Math.abs(value - lat) < Math.abs(lane - lat)) lane = value;
              const reach = Math.hypot(dAlong, lat - lane);
              if (reach > OVERHEAD_REACH || reach < 1) continue;
              const px = x + edge.dx * along + edge.rx * lat;
              const pz = z + edge.dz * along + edge.rz * lat;
              const target = { x: x + edge.dx * t + edge.rx * lane, z: z + edge.dz * t + edge.rz * lane, along: t };
              const score = reach + (overheadTreeClear(edge, x, z, target) ? 0 : 100);
              if (best && score >= best.score) continue;
              // mastClear already verified clearOfRails(px, pz, 1.1), so skip the weaker 0.22 check in failures.
              if (!mastClear(px, pz) || failures(px, pz, true, true).length) continue;
              if (repeaterMode && lookup(walks, px, pz).some((s) => {
                const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz;
                const u = l2 ? Math.max(0, Math.min(1, ((px - s.ax) * dx + (pz - s.az) * dz) / l2)) : 0;
                return Math.hypot(px - (s.ax + dx * u), pz - (s.az + dz * u)) <= 4.1;
              })) continue;
              if (mastOnSightline(px, pz, target) || poleOnSightline(target) ||
                (repeaterMode && sightBlockedBySupport(edge, x, z, [{ p: target, a: { ux: -edge.dx, uz: -edge.dz } }])) ||
                !armClear({ x: px, z: pz }, target)) continue;
              best = { foot: { x: px, z: pz }, existing: false, reach, score, target };
            }
          }
          return best;
        };
        // When no 12 m cantilever reaches a visibility band, hang the head from two stays. A span can use existing
        // signal poles or new 10 m masts up to 55 m away, which covers the wider corners the ground and cantilever
        // searches miss; the stays meet above the head and stay above the traction poles. The head itself still sits
        // over a real lane and keeps 2.22 m from every track axis.
        const findSpan = () => {
          // The task keeps every span foot and head 3.1 m from a traction pole. The tram/rail layouts are built
          // after the network, so main.js hands their poles and masts in; without them (a bare fixture) the 3.1 m
          // track buffer below is the conservative stand-in.
          const footBuildingClear = (px, pz) => !lookup(buildings, px, pz).some((c) =>
            px >= c.minX - 0.3 && px <= c.maxX + 0.3 && pz >= c.minZ - 0.3 && pz <= c.maxZ + 0.3);
          const newFootClear = (px, pz) => clearOfRails(px, pz, 1.1) && supportClear(px, pz) &&
            footBuildingClear(px, pz);
          const existingFootClear = (px, pz) => clearOfRails(px, pz, 0.22) && supportClear(px, pz) &&
            footBuildingClear(px, pz);
          const headClear = (px, pz) => clearOfRails(px, pz, 0.22) && supportClear(px, pz);
          const mastClear = newFootClear;
          const feet = [];
          if (!repeaterMode) {
            for (let along = -40; along <= 60; along += 1.5) {
              for (let lat = -40; lat <= 40; lat += 1.5) {
                const px = x + edge.dx * along + edge.rx * lat;
                const pz = z + edge.dz * along + edge.rz * lat;
                if (Math.hypot(px - x, pz - z) > 70 || !mastClear(px, pz)) continue;
                if (failures(px, pz, true).length) continue;
                feet.push({ p: { x: px, z: pz }, lat, existing: false });
              }
            }
          }
          const poles = [];
          for (const record of signalArmPoles.values()) for (const item of record.poles) {
            if (existingFootClear(item.p.x, item.p.z)) poles.push(item.p);
          }
          const pick = (target, lane) => {
            const list = [];
            for (const p of poles) {
              const d = Math.hypot(p.x - target.x, p.z - target.z);
              if (d <= SPAN_REACH) list.push({ p, d, lat: (p.x - x) * edge.rx + (p.z - z) * edge.rz, existing: true });
            }
            for (const foot of feet) {
              const d = Math.hypot(foot.p.x - target.x, foot.p.z - target.z);
              if (d <= SPAN_REACH) list.push({ p: foot.p, d, lat: foot.lat, existing: false });
            }
            if (list.length < 2) return null;
            const cost = (item) => item.d + (item.existing ? 0 : 0.4);
            list.sort((a, b) => cost(a) - cost(b));
            const left = list.filter((item) => item.lat < lane - 0.5).slice(0, 20);
            const right = list.filter((item) => item.lat > lane + 0.5).slice(0, 20);
            const pairs = [];
            // Prefer wide (>= 10 m) opposing mast pairs straddling the head so two 10 m masts do not form a narrow
            // gallows when a street-crossing span is available; fall back to > 2 m only if no wide span clears wires.
            const anchorSightClear = (p) => {
              const along = (p.x - x) * edge.dx + (p.z - z) * edge.dz;
              if (along <= -30 || along >= target.along - 1.5) return true;
              const lat = (p.x - x) * edge.rx + (p.z - z) * edge.rz;
              return Math.abs(lat - ((target.x - x) * edge.rx + (target.z - z) * edge.rz)) >= 0.45;
            };
            const add = (a, b, extra) => {
              const mastDist = Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z);
              if (mastDist <= 2) return;
              if (!anchorSightClear(a.p) || !anchorSightClear(b.p)) return;
              const ax = a.p.x - target.x, az = a.p.z - target.z;
              const bx = b.p.x - target.x, bz = b.p.z - target.z;
              const cos = (ax * bx + az * bz) / (a.d * b.d);
              if (cos > Math.cos(12 * Math.PI / 180)) return;
              const narrowPenalty = mastDist < 10 ? 1000 : 0;
              const anglePenalty = cos > 0 ? 100 : 0;
              pairs.push({ a, b, score: cost(a) + cost(b) + extra + narrowPenalty + anglePenalty });
            };
            for (const a of left) for (const b of right) add(a, b, 0);
            const top = list.slice(0, 30);
            for (let i = 0; i < top.length; i++) for (let j = i + 1; j < top.length; j++) add(top[i], top[j], 8);
            pairs.sort((a, b) => a.score - b.score);
            const topPoint = { x: target.x, y: SPAN_Y, z: target.z };
            // A foot occurs in many candidate pairs for this target; both wire tests depend only on that foot.
            const clearFeet = new Map();
            const footWireClear = (item) => {
              if (!clearFeet.has(item)) clearFeet.set(item, wireClear(item.p, item.p, highOverhead) &&
                wireClear(item.p, topPoint, highOverhead));
              return clearFeet.get(item);
            };
            for (const pair of pairs.slice(0, 64)) {
              const { a, b } = pair;
              if (!footWireClear(a) || !footWireClear(b) || !wireClear(topPoint, target, overhead)) continue;
              return { target, anchors: [a, b], pairScore: pair.score };
            }
            return null;
          };
          for (const along of OVERHEAD_SPAN_ALONG) {
            let best = null;
            for (const lane of edge.lanes) {
              // A tram in the lane's centre may leave no 2.22 m spot at the lane axis. Slide the head across the
              // lane envelope until it clears the tracks; it still hangs over the same lane.
              for (const shift of [0, -0.5, 0.5, -1, 1, -1.5, 1.5]) {
                const lat = lane + shift;
                if (Math.abs(lat) > 15) continue;
                const target = { x: x + edge.dx * along + edge.rx * lat, z: z + edge.dz * along + edge.rz * lat, along };
                if (!headClear(target.x, target.z) ||
                  (repeaterMode && sightBlockedBySupport(edge, x, z, [{ p: target, a: { ux: -edge.dx, uz: -edge.dz } }]))) continue;
                const site = pick(target, lat);
                if (!site) continue;
                const score = site.pairScore;
                if (!best || score < best.score) { best = site; best.score = score; }
              }
            }
            if (best) return best;
          }
          // Górna Wilda: one lane shares the curved track, so no ±1.5 m slide reaches the 2.22 m buffer. Two existing
          // 7.6 m traction poles 5-13 m from the head already carry the tram's own span; hang the signal span on them
          // and use their 7.2 m top. The narrow corridor leaves the head only on the far side of the carriageway,
          // which the 3.5 m shift below allows; its ground search for new feet has no clear site within 35 m.
          const findTractionSpan = () => {
            if (!supports) return null;
            const anchors = [];
            for (const s of supports) {
              if (!(s.h >= 7.4 && s.h <= 7.8) || !footBuildingClear(s.x, s.z)) continue;
              anchors.push({ p: { x: s.x, z: s.z }, lat: (s.x - x) * edge.rx + (s.z - z) * edge.rz,
                existing: true, traction: true, y: s.h - 0.4 });
            }
            if (anchors.length < 2) return null;
            // A stay at 7.2 m passes under the 7.6 m traction poles' tops, so it must not cross another pole.
            const wireSupportClear = (from, to, skipA, skipB) => {
              const dx = to.x - from.x, dz = to.z - from.z, len2 = dx * dx + dz * dz;
              const ix0 = Math.floor((Math.min(from.x, to.x) - 0.3) / supportCell);
              const ix1 = Math.floor((Math.max(from.x, to.x) + 0.3) / supportCell);
              const iz0 = Math.floor((Math.min(from.z, to.z) - 0.3) / supportCell);
              const iz1 = Math.floor((Math.max(from.z, to.z) + 0.3) / supportCell);
              for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
                const list = supportCells.get((ix + 4096) * 8192 + (iz + 4096));
                if (!list) continue;
                for (const s of list) {
                  if ((s.h ?? 0) <= SPAN_TRAM_TOP + 0.3) continue;
                  if (Math.hypot(s.x - skipA.x, s.z - skipA.z) < 1e-6 ||
                    Math.hypot(s.x - skipB.x, s.z - skipB.z) < 1e-6) continue;
                  const t = len2 ? Math.max(0, Math.min(1, ((s.x - from.x) * dx + (s.z - from.z) * dz) / len2)) : 0;
                  if (Math.hypot(from.x + dx * t - s.x, from.z + dz * t - s.z) < 0.3) return false;
                }
              }
              return true;
            };
            const pickTraction = (target, lane) => {
              const near = anchors.filter((a) => Math.hypot(a.p.x - target.x, a.p.z - target.z) <= SPAN_REACH);
              let best = null;
              const pairs = [];
              for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
                const a = near[i], b = near[j];
                const score = Math.hypot(a.p.x - target.x, a.p.z - target.z) +
                  Math.hypot(b.p.x - target.x, b.p.z - target.z);
                pairs.push({ a, b, score });
              }
              pairs.sort((a, b) => a.score - b.score);
              const clearStays = new Map();
              const stayClear = (anchor, top) => {
                if (!clearStays.has(anchor)) clearStays.set(anchor, wireClear(anchor.p, top, lowOverhead));
                return clearStays.get(anchor);
              };
              for (const { a, b, score } of pairs.slice(0, 64)) {
                if (Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z) <= 2) continue;
                const ax = a.p.x - target.x, az = a.p.z - target.z;
                const bx = b.p.x - target.x, bz = b.p.z - target.z;
                if ((ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz)) >
                  Math.cos(12 * Math.PI / 180)) continue;
                const straddles = (a.lat < lane - 0.5 && b.lat > lane + 0.5) ||
                  (b.lat < lane - 0.5 && a.lat > lane + 0.5);
                if (!straddles) continue;
                const topY = Math.min(a.y, b.y);
                const top = { x: target.x, y: topY, z: target.z };
                if (!stayClear(a, top) || !stayClear(b, top) ||
                  !wireClear(top, target, overhead) || !wireSupportClear(a.p, top, a.p, b.p) ||
                  !wireSupportClear(b.p, top, a.p, b.p)) continue;
                if (!best || score < best.score) best = { target, anchors: [a, b], topY, score };
              }
              return best;
            };
            for (const along of OVERHEAD_SPAN_ALONG) {
              let best = null;
              for (const lane of edge.lanes) {
                for (const shift of [0, -0.5, 0.5, -1, 1, -1.5, 1.5, -2, 2, -2.5, 2.5, -3, 3, -3.5, 3.5]) {
                  const lat = lane + shift;
                  if (Math.abs(lat) > edge.half - 0.5) continue;
                  const target = { x: x + edge.dx * along + edge.rx * lat,
                    z: z + edge.dz * along + edge.rz * lat, along };
                  if (!headClear(target.x, target.z) || roadClearance(target.x, target.z) > -1) continue;
                  const site = pickTraction(target, lane);
                  if (!site) continue;
                  if (!best || site.score < best.score) best = site;
                }
              }
              if (best) return best;
            }
            return null;
          };
          return findTractionSpan();
        };
        // The first clear sample is placed, so the order is the preference: near, narrow sites first, then wider offsets,
        // then further back, where the head is harder to see from the stop line. Placing stops at the first failed
        // rule and the first clear site; the audit (place false) still tallies every rule at every sample.
        sampleLoop: for (const [backs, start, end] of [[[0.75, 1, 1.3], CROSSWALK + 0.5, 16],
          [[1.6, 2, 2.5, 3, 4, 5, 6], CROSSWALK + 0.5, 16],
          [[0.75, 1, 1.3, 1.6, 2, 2.5, 3, 4, 5, 6], 16, 21.1]]) {
          for (const side of [1, -1]) for (const back of backs) for (let dt = start; dt < end; dt += 1.2) {
            const px = x - edge.dx * (dt - CROSSWALK - STOP_SETBACK) + edge.rx * (edge.half + back) * side;
            const pz = z - edge.dz * (dt - CROSSWALK - STOP_SETBACK) + edge.rz * (edge.half + back) * side;
            if (Math.hypot(px - x, pz - z) > headReach ||
              (px - x) * edge.dx + (pz - z) * edge.dz < -15) continue;
            sampleCount++;
            const fail = failures(px, pz, place);
            if (place) {
              if (fail.length) continue;
              candidates.push({ x: px, z: pz, side });
              break sampleLoop;
            }
            for (const reason of fail) reasons[reason] = (reasons[reason] || 0) + 1;
            if (!closest || fail.length < closest.fail.length) closest = { x: px, z: pz, side, fail };
            if (!fail.length) candidates.push({ x: px, z: pz, side });
          }
        }
        entry.class = candidates.length ? 'B' : 'C';
        entry.reasons = reasons; entry.closest = closest; entry.candidate = candidates[0];
        entry.sampleCount = sampleCount;
        if (!place) continue;
        // Prefer a pole without a vehicle head. Right-hand curb before the left-hand fallback.
        let pole = null;
        findPole: for (const side of [1, -1]) {
          for (const record of signalArmPoles.values()) for (const item of record.poles) {
            const p = item.p, ox = p.x - x, oz = p.z - z;
            const along = ox * edge.dx + oz * edge.dz, lateral = (ox * edge.rx + oz * edge.rz) * side;
            if (along < -15 || along > STOP_SETBACK || lateral < edge.half + 0.6 || lateral > edge.half + 2.6 ||
              vehicleHeadSites.some((h) => Math.hypot(h.p.x - p.x, h.p.z - p.z) < 0.1)) continue;
            pole = p; break findPole;
          }
        }
        if (repeaterMode || (!pole && !candidates.length)) {
          const overheadSite = findOverhead();
          if (overheadSite) {
            if (!overheadSite.existing) addOverheadPole(overheadSite.foot);
            else addMastExtension(overheadSite.foot);
            addSignalArm(overheadSite.foot, overheadSite.target);
            const site = { timing: node.signalTiming }, group0 = edge.axisIndex === 0;
            const a = { ux: -edge.dx, uz: -edge.dz, w: edge.half * 2, lanes: edge.lanes.length };
            const target = overheadSite.target;
            const m = setFacing(target.x + a.ux * 0.18, OVERHEAD_Y, target.z + a.uz * 0.18, a.ux, a.uz);
            const head = { site, a, p: target, group0, existing: overheadSite.existing, node, edge,
              overhead: true, pole: overheadSite.foot, m, ...(repeaterMode ? { repeater: true } : {}) };
            recordHead(head);
            placedForNode = true;
            entry.class = 'B';
            entry.candidate = { x: target.x, z: target.z, side: 0, overhead: true };
            continue;
          }
          const spanSite = findSpan();
          if (!spanSite) {
            if (repeaterMode) continue;
            // Viaduct slab underside is yClearance (tram-infra.js); its 0.35 m slab ends at deckY.
            // A 5.15 m head leaves 4.6 m below its 0.55 m backplate and 0.3 m to a 6 m underside.
            const headY = 5.15;
            let bridge = null;
            for (const along of OVERHEAD_SPAN_ALONG) {
              for (const lane of edge.lanes) for (const shift of [0, -0.5, 0.5, -1, 1, -1.5, 1.5]) {
                const lat = lane + shift;
                if (Math.abs(lat) > 15) continue;
                const target = { x: x + edge.dx * along + edge.rx * lat,
                  z: z + edge.dz * along + edge.rz * lat, along };
                if (!clearOfRails(target.x, target.z, 0.22) || !supportClear(target.x, target.z)) continue;
                for (const v of railLayout?.viaducts || []) {
                  if (v.yClearance < headY + 0.55 + 0.3 - 1e-6) continue;
                  for (const q of v.pieces) {
                    const dx = q.bx - q.ax, dz = q.bz - q.az, len2 = dx * dx + dz * dz;
                    const vx = v.bx - v.ax, vz = v.bz - v.az, vlen = Math.hypot(vx, vz);
                    if (vlen <= 1) continue;
                    const start = ((q.ax - v.ax) * vx + (q.az - v.az) * vz) / vlen;
                    const end = ((q.bx - v.ax) * vx + (q.bz - v.az) * vz) / vlen;
                    const delta = end - start;
                    if (Math.abs(delta) < 1e-9) continue;
                    const t0 = (0.5 - start) / delta, t1 = (vlen - 0.5 - start) / delta;
                    const lo = Math.max(0, Math.min(t0, t1)), hi = Math.min(1, Math.max(t0, t1));
                    if (lo > hi) continue;
                    const t = len2 ? Math.max(lo, Math.min(hi,
                      ((target.x - q.ax) * dx + (target.z - q.az) * dz) / len2)) : lo;
                    const cx = q.ax + t * dx, cz = q.az + t * dz;
                    const distance = Math.hypot(target.x - cx, target.z - cz);
                    if (distance > 5.5) continue;
                    const f = distance > 2.5 ? 2.5 / distance : 1;
                    const anchor = { x: cx + (target.x - cx) * f, z: cz + (target.z - cz) * f };
                    // The lateral fascia offset can also advance along a curved viaduct's end axis.
                    const anchorAlong = ((anchor.x - v.ax) * vx + (anchor.z - v.az) * vz) / vlen;
                    const correction = Math.max(0.5, Math.min(vlen - 0.5, anchorAlong)) - anchorAlong;
                    anchor.x += correction * vx / vlen;
                    anchor.z += correction * vz / vlen;
                    const reach = Math.hypot(target.x - anchor.x, target.z - anchor.z);
                    if (bridge && bridge.reach <= reach) continue;
                    // A fascia arm must clear street-level tram track and other support poles along its whole reach.
                    const steps = Math.max(1, Math.ceil(reach / 0.25));
                    let clear = true;
                    for (let i = 0; i <= steps; i++) {
                      const px = anchor.x + (target.x - anchor.x) * i / steps;
                      const pz = anchor.z + (target.z - anchor.z) * i / steps;
                      if (railLayout.tramDist(px, pz, 2.22) < 2.22 || !supportClear(px, pz)) { clear = false; break; }
                    }
                    if (clear) bridge = { target, anchor, topY: v.yClearance, reach };
                  }
                }
              }
              if (bridge) break;
            }
            if (!bridge) continue;
            const top = { x: bridge.anchor.x, y: bridge.topY, z: bridge.anchor.z };
            const end = { x: bridge.target.x, y: bridge.topY, z: bridge.target.z };
            addRod(top, end, OVERHEAD_ARM_R);
            addRod(end, { ...end, y: headY + 0.55 }, OVERHEAD_ARM_R);
            const site = { timing: node.signalTiming }, group0 = edge.axisIndex === 0;
            const a = { ux: -edge.dx, uz: -edge.dz, w: edge.half * 2, lanes: edge.lanes.length };
            const target = bridge.target;
            const m = setFacing(target.x + a.ux * 0.18, headY, target.z + a.uz * 0.18, a.ux, a.uz);
            recordHead({ site, a, p: target, group0, existing: true, node, edge, overhead: true,
              bridge: true, pole: bridge.anchor, topY: bridge.topY, headY, m });
            placedForNode = true;
            entry.class = 'B';
            entry.candidate = { x: target.x, z: target.z, side: 0, overhead: true, bridge: true };
            continue;
          }
          const topY = spanSite.topY ?? SPAN_Y;
          for (const anchor of spanSite.anchors) {
            if (anchor.traction) continue;
            if (anchor.existing) addMastExtension(anchor.p, SPAN_MAST_H);
            else addOverheadPole(anchor.p, SPAN_MAST_H);
          }
          addSpanWires(spanSite.anchors[0].p, spanSite.anchors[1].p, spanSite.target, topY);
          const site = { timing: node.signalTiming }, group0 = edge.axisIndex === 0;
          const a = { ux: -edge.dx, uz: -edge.dz, w: edge.half * 2, lanes: edge.lanes.length };
          const target = spanSite.target;
          const m = setFacing(target.x + a.ux * 0.18, OVERHEAD_Y, target.z + a.uz * 0.18, a.ux, a.uz);
          const head = { site, a, p: target, group0, existing: spanSite.anchors.every((anchor) => anchor.existing),
            node, edge, overhead: true, span: true, pole: spanSite.anchors[0].p,
            anchors: spanSite.anchors.map((anchor) => anchor.p),
            anchorExisting: spanSite.anchors.map((anchor) => anchor.existing),
            anchorTraction: spanSite.anchors.map((anchor) => !!anchor.traction), topY,
            m, ...(repeaterMode ? { repeater: true } : {}) };
          recordHead(head);
          placedForNode = true;
          entry.class = 'B';
          entry.candidate = { x: target.x, z: target.z, side: 0, overhead: true, span: true };
          continue;
        }
        const p = pole || candidates[0];
        if (!pole) addSignalPole(p);
        const site = { timing: node.signalTiming }, group0 = edge.axisIndex === 0;
        const a = { ux: -edge.dx, uz: -edge.dz, w: edge.half * 2, lanes: edge.lanes.length };
        const head = { site, a, p, group0, existing: !!pole, node, edge };
        recordHead(head);
        placedForNode = true;
      }
    }
    return { entries, heads };
  }

  // Table 7.2 (załącznik 3, Dz.U. 2015 poz. 1314): the stop line lies at least 2.0 m before the front face of a side
  // signal. The ground poles stand anywhere from 15 m before the line to 1.75 m past it, so on an approach whose
  // most forward ground head is closer than that, the stop line moves upstream (Network.shiftStopLine: lanes, curves
  // and crosswalk stay) when at least SIDE_HEAD_QUEUE m of the link remain to queue on. Overhead-only approaches are
  // handled by findOverhead (the head goes past the line instead). Computed from the current line, so a second call
  // finds the approach compliant and moves nothing; `result.stopLines` lists what moved and what could not.
  const SIDE_HEAD_AHEAD_MIN = 2.2; // 2.0 m to the front face, which is 0.18 m nearer than the pole, plus 2 cm
  const SIDE_HEAD_QUEUE = 5.5;
  // Shipped value 17.5 m: a link shorter than that (physical length, before the shift) keeps its stop line. Over 40 fresh
  // seeds (accept-traffic r3, docs/observations/signal-stopline-2026-11-17.md) shifting everywhere (0) read holds > 120 s
  // 32 -> 44 and deadlocks 2 -> 4, links under 12 m 47 / 6, and 17.5 m 37 / 3, the least bad (221 of 391 shifts in the
  // bench world). tools/bench-world.mjs overrides the literal through BENCH_STOP_MIN_LINK.
  const SIDE_HEAD_MIN_LINK = 17.5;
  function shiftSideHeadStopLines(network) {
    const aliasRoot = (plan) => {
      while (plan && plan.alias) plan = plan.alias;
      return plan;
    };
    const report = result.stopLines || (result.stopLines = { compliant: 0, shifted: [], tooShort: [], uneven: [] });
    for (const node of network.nodes) {
      if (!node.signal || !node.signalTiming || node.signalTiming.disabled) continue;
      const nodeRoot = aliasRoot(node.signalTiming);
      for (const edge of node.in) {
        if (!edge.lanes.length) continue;
        const x = edge.sx + edge.dx * edge.len, z = edge.sz + edge.dz * edge.len;
        let lead = null, leadAlong = -Infinity;
        for (const h of vehicleHeadSites) {
          if (h.overhead || aliasRoot(h.site.timing) !== nodeRoot) continue;
          const swap = Math.abs(h.site.timing.mainUx * node.signalTiming.mainUx +
            h.site.timing.mainUz * node.signalTiming.mainUz) <= 0.82;
          if (!(node.signalTiming.pedestrian || (h.group0 !== swap) === (edge.axisIndex === 0)) ||
            Math.hypot(h.p.x - node.x, h.p.z - node.z) >= 45 ||
            h.a.ux * edge.inArm.ux + h.a.uz * edge.inArm.uz <= 0.98) continue;
          const along = (h.p.x - x) * edge.dx + (h.p.z - z) * edge.dz;
          if (along > leadAlong) { leadAlong = along; lead = h; }
        }
        if (!lead) continue;
        const need = Math.ceil((SIDE_HEAD_AHEAD_MIN - leadAlong) * 10) / 10;
        if (need <= 0.05) { report.compliant++; continue; }
        const row = { edge, node, head: lead, along: leadAlong, shift: need, len: edge.len };
        if (edge.len - need < SIDE_HEAD_QUEUE || edge.len + (edge.stopLead || 0) < SIDE_HEAD_MIN_LINK) {
          report.tooShort.push(row);
          continue;
        }
        // the lanes' lateral shift profile must be flat over the stub, which then lies exactly on the old lane
        const flat = [0.25, 0.5, 0.75, 1].every((f) => Math.abs(network.laneShiftAt(edge, edge.len - need * f) -
          network.laneShiftAt(edge, edge.len)) < 1e-6);
        if (!flat) { report.uneven.push(row); continue; }
        network.shiftStopLine(edge, need);
        report.shifted.push(row);
      }
    }
  }

  // Some mapped one-way arms acquire an incoming lane only after the network merges and centres the roads. Reuse
  // the left pole that the ordinary search already placed; the network, pedestrian routes and furniture stay fixed.
  function addRuntimeSignalHeads(network, pedRoutes = null, supports = null, railLayout = null) {
    const matrices = [], ave = [], street = [], backplates = [], aveIndices = [], streetIndices = [];
    const planRoot = (plan) => {
      while (plan && plan.alias) plan = plan.alias;
      return plan;
    };
    const isPlanDisabled = (timing) => Boolean(planRoot(timing)?.disabled);
    const compactSignalMeshes = (meshes, list, timings, indices = null) => {
      let write = 0;
      for (let i = 0; i < list.length; i++) {
        if (isPlanDisabled(timings[i])) continue;
        if (write !== i) {
          list[write] = list[i];
          timings[write] = timings[i];
          if (indices) indices[write] = indices[i];
        }
        write++;
      }
      if (write === list.length) return 0;
      const removed = list.length - write;
      list.length = write;
      timings.length = write;
      if (indices) indices.length = write;
      for (const mesh of meshes) {
        if (!mesh) continue;
        mesh.count = write;
        mesh.visible = write > 0;
        for (let i = 0; i < write; i++) mesh.setMatrixAt(i, list[i]);
        if (mesh.instanceMatrix) mesh.instanceMatrix.needsUpdate = true;
        const attr = indices && mesh.geometry?.getAttribute?.('signalIndex');
        if (attr) {
          for (let i = 0; i < write; i++) attr.array[i] = indices[i];
          attr.needsUpdate = true;
        }
        if (mesh.computeBoundingSphere) mesh.computeBoundingSphere();
      }
      return removed;
    };
    // Drop static heads and poles whose signal plan was disabled by route pruning so no dark heads remain.
    const droppedColliders = new Set();
    let writeCollider = 0;
    for (let i = 0; i < signalPoleColliders.length; i++) {
      if (isPlanDisabled(signalPoleTimings[i])) {
        droppedColliders.add(signalPoleColliders[i]);
      } else {
        signalPoleColliders[writeCollider++] = signalPoleColliders[i];
      }
    }
    signalPoleColliders.length = writeCollider;
    if (droppedColliders.size) {
      let writeC = 0;
      for (let i = 0; i < colliders.length; i++) {
        if (!droppedColliders.has(colliders[i])) colliders[writeC++] = colliders[i];
      }
      colliders.length = writeC;
    }
    compactSignalMeshes([staticSignalMeshes.poles], signalPoleMatrices, signalPoleTimings);
    const removedS1 = compactSignalMeshes([staticSignalMeshes.s1], s1Matrices, s1Timings);
    compactSignalMeshes([staticSignalMeshes.backplate, staticSignalMeshes.backplateBorder],
      backplateMatrices, backplateTimings);
    compactSignalMeshes([staticSignalMeshes.s1Ave], s1AveMatrices, s1AveTimings, s1AveIndices);
    compactSignalMeshes([staticSignalMeshes.s1Street], s1StreetMatrices, s1StreetTimings, s1StreetIndices);
    compactSignalMeshes([staticSignalMeshes.ped], pedHeadMatrices, pedHeadTimings);
    compactSignalMeshes([staticSignalMeshes.pedAve], pedAveMatrices, pedAveTimings, pedAveIndices);
    compactSignalMeshes([staticSignalMeshes.pedStreet], pedStreetMatrices, pedStreetTimings, pedStreetIndices);
    if (removedS1) result.vehicleHeads -= removedS1;
    for (let i = vehicleHeadSites.length - 1; i >= 0; i--) {
      if (isPlanDisabled(vehicleHeadSites[i].site.timing)) vehicleHeadSites.splice(i, 1);
    }
    for (const record of signalArmPoles.values()) {
      if (isPlanDisabled(record.site.timing)) {
        record.poles.length = 0;
        record.hasHead = false;
      }
    }
    for (const node of network.nodes) {
      if (!node.signal || !node.signalTiming || node.signalTiming.disabled) continue;
      const nodePlan = planRoot(node.signalTiming);
      for (const edge of node.in) {
        const arm = edge.inArm;
        const nearby = vehicleHeadSites.filter((h) => planRoot(h.site.timing) === nodePlan &&
          Math.hypot(h.p.x - node.x, h.p.z - node.z) < 45);
        if (nearby.some((h) => h.a.ux * arm.ux + h.a.uz * arm.uz > 0.98)) continue;
        const endX = edge.sx + edge.dx * edge.len, endZ = edge.sz + edge.dz * edge.len;
        const isRight = (p) => (p.x - endX) * edge.rx + (p.z - endZ) * edge.rz > Math.max(...edge.lanes);
        // A head may serve the actual lane even when the paired runtime arm points along its outgoing half.
        if (nearby.some((h) => {
          const swapped = Math.abs(h.site.timing.mainUx * node.signalTiming.mainUx +
            h.site.timing.mainUz * node.signalTiming.mainUz) <= 0.82;
          const samePhase = node.signalTiming.pedestrian || (h.group0 !== swapped) === (edge.axisIndex === 0);
          return samePhase && isRight(h.p) && -h.a.ux * edge.dx - h.a.uz * edge.dz > 0.82;
        })) continue;
        let best = null, closest = -Infinity;
        for (const candidate of node.signalArms || []) {
          const dot = arm.ux * candidate.arm.ux + arm.uz * candidate.arm.uz;
          if (dot > closest) { closest = dot; best = candidate; }
        }
        const record = best && signalArmPoles.get(best.arm);
        if (closest <= 0.9 || !record || record.hasHead || record.poles.some(({ p }) => isRight(p))) continue;
        const left = record.poles.find(({ side }) => side === -1);
        if (!left) continue;
        const a = best.arm, p = left.p, site = record.site, timing = site.timing;
        const group0 = Math.abs(a.ux * timing.mainUx + a.uz * timing.mainUz) > 0.82;
        const m = signalHeadMatrix(p, a);
        const index = (timing.index + 0.5) / Math.max(1, SIGNAL_PLANS.length);
        matrices.push(m);
        (group0 ? ave : street).push(m);
        (group0 ? aveIndices : streetIndices).push(index);
        if (a.w >= 14.5 || a.lanes >= 3) backplates.push(m);
        record.hasHead = true;
        vehicleHeadSites.push({ site, a, p, group0 });
      }
    }
    if (pedRoutes) {
      const poleStart = signalPoleMatrices.length;
      const additions = auditRuntimeSignalHeads(network, pedRoutes, true, supports, railLayout);
      if (network.shiftStopLine) shiftSideHeadStopLines(network);
      // Add overhead repeaters after stop-line shifts for ground-only approaches occluded by tram poles/rail masts.
      const repeaters = supports?.length
        ? auditRuntimeSignalHeads(network, pedRoutes, 'repeaters', supports, railLayout).heads
        : [];
      const allAdded = [...additions.heads, ...repeaters];
      result.runtimeHeads.push(...allAdded);
      for (const head of allAdded) {
        const { site, a, p, group0 } = head;
        const m = head.m || signalHeadMatrix(p, a);
        const index = (site.timing.index + 0.5) / Math.max(1, SIGNAL_PLANS.length);
        matrices.push(m);
        (group0 ? ave : street).push(m);
        (group0 ? aveIndices : streetIndices).push(index);
        if (a.w >= 14.5 || a.lanes >= 3) backplates.push(m);
      }
      addMatrixArrayInstanced(unitCyl, signalPoleMat, signalPoleMatrices.slice(poleStart));
      signalTreeCrowns = null;
    }
    addMatrixArrayInstanced(s1HousingGeo, signalHousingMat, matrices);
    addMatrixArrayInstanced(backplateGeo, signalHousingMat, backplates);
    addMatrixArrayInstanced(backplateBorderGeo, backplateBorderMat, backplates);
    addMatrixArrayInstanced(s1LensGeo, aveSignalLensMat, ave, false, signalAttrs(aveIndices));
    addMatrixArrayInstanced(s1LensGeo, streetSignalLensMat, street, false, signalAttrs(streetIndices));
    result.vehicleHeads += matrices.length;
    return matrices.length;
  }
  // Signal geometry for the balcony clearance, at the same heights and radii the audit measures: static side poles
  // (including the Dworzec refuge), the live static and left-reuse vehicle heads, the static pedestrian heads, and
  // every runtime span/cantilever/ground/bridge head. `vehicleHeadSites` is live after addRuntimeSignalHeads, so
  // disabled plans are already spliced out; `pedHeadMatrices` is compacted the same way.
  function balconyObstacles(heads) {
    const out = [];
    const segment = (ax, ay, az, bx, by, bz, r) => out.push({ ax, ay, az, bx, by, bz, r });
    const headBox = (x, y, z, angle, big, ped = false) => {
      if (ped) out.push({ x, y, z, angle, hx: 0.15, hy: 0.3, zc: -0.025, hz: 0.245 });
      else out.push({ x, y, z, angle, hx: big ? 0.27 : 0.15, hy: big ? 0.55 : 0.43, zc: -0.015, hz: 0.285 });
    };
    const bigHead = (a) => a.w >= 14.5 || a.lanes >= 3;
    for (const h of vehicleHeadSites) {
      headBox(h.p.x + h.a.ux * 0.18, S1_Y, h.p.z + h.a.uz * 0.18, Math.atan2(h.a.ux, h.a.uz), bigHead(h.a));
    }
    for (const record of signalArmPoles.values()) {
      // A disabled plan's record was cleared by addRuntimeSignalHeads.
      for (const item of record.poles) {
        segment(item.p.x, 0.1, item.p.z, item.p.x, 0.1 + SIGNAL_POLE_H, item.p.z, 0.1);
      }
    }
    if (refugePoleBuilt) {
      segment(refugePole.x, 0.1, refugePole.z, refugePole.x, 0.1 + SIGNAL_POLE_H, refugePole.z, 0.1);
    }
    for (const m of pedHeadMatrices) {
      const e = m.elements;
      headBox(e[12], PED_Y, e[14], Math.atan2(e[8], e[0]), false, true);
    }
    for (const h of heads) {
      const a = h.a, p = h.p;
      const spot = { x: p.x + a.ux * 0.18, z: p.z + a.uz * 0.18 };
      const angle = Math.atan2(a.ux, a.uz), big = bigHead(a);
      if (h.span) {
        const topY = h.topY ?? SPAN_Y;
        segment(h.anchors[0].x, topY, h.anchors[0].z, p.x, topY, p.z, SPAN_WIRE_R);
        segment(h.anchors[1].x, topY, h.anchors[1].z, p.x, topY, p.z, SPAN_WIRE_R);
        segment(p.x, topY, p.z, p.x, OVERHEAD_Y + 0.05, p.z, SPAN_WIRE_R);
        headBox(spot.x, OVERHEAD_Y, spot.z, angle, big);
        h.anchors.forEach((anchor, j) => {
          // A traction pole tapers 0.15 -> 0.1 m; the new/reused signal mast is 0.1 m.
          segment(anchor.x, 0.1, anchor.z, anchor.x, topY, anchor.z, h.anchorTraction?.[j] ? 0.15 : 0.1);
        });
      } else if (h.bridge) {
        const headY = h.headY ?? 5.15, foot = h.pole, topY = h.topY;
        segment(foot.x, topY, foot.z, p.x, topY, p.z, OVERHEAD_ARM_R);
        segment(p.x, topY, p.z, p.x, headY + 0.55, p.z, OVERHEAD_ARM_R);
        headBox(spot.x, headY, spot.z, angle, big);
      } else if (h.overhead) {
        const foot = h.pole;
        segment(foot.x, 0.1, foot.z, foot.x, 0.1 + OVERHEAD_MAST_H, foot.z, 0.1);
        segment(foot.x, OVERHEAD_ARM_Y, foot.z, p.x, OVERHEAD_ARM_Y, p.z, OVERHEAD_ARM_R);
        headBox(spot.x, OVERHEAD_Y, spot.z, angle, big);
      } else {
        segment(p.x, 0.1, p.z, p.x, 0.1 + SIGNAL_POLE_H, p.z, 0.1);
        headBox(spot.x, S1_Y, spot.z, angle, big);
      }
    }
    return out;
  }

  scene.add(group);
  // The plaza/park outline indexes are boot-only; a late inPlaza() (addRuntimeSignalHeads) rebuilds them lazily.
  plazaIndexes = new WeakMap();
  ringGrids = new WeakMap();
  const result = { group, footprints, colliders, signalClock, audioSignals, treePlacement, shelterPlacement, roadNetwork: treeNetwork,
    tramLayout, vehicleHeads: s1Matrices.length, runtimeHeads: [], balconyClearance: null,
    addRuntimeSignalHeads, auditRuntimeSignalHeads, update,
    // main.js calls this once, after addRuntimeSignalHeads and before the buildings stream balconies.
    pruneBalconies(blocks) {
      const stats = pruneBalconyClashes(blocks, balconyObstacles(result.runtimeHeads));
      result.balconyClearance = stats;
      if (stats.trimmed || stats.dropped) {
        console.info(`[streetDetails] balconies: ${stats.trimmed} trimmed (${stats.landingsRemoved} landings), ` +
          `${stats.dropped} dropped for signal clearance`);
      }
      return stats;
    } };
  return result;
}

export { buildStreetDetails, plateLabel, pruneBalconyClashes };
