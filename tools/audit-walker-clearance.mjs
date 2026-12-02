// Headless vehicle-vs-walker clearance audit: how close do moving vehicles pass pedestrians who are on a crosswalk?
// Same worlds, seed and update order as bench-traffic.mjs (7 districts) plus Poznań Główny, where the 2026-11-30
// browser check saw an 18 m bus clip a walker (docs/observations/bus-yield-2026-12-01.md).
//   node tools/audit-walker-clearance.mjs [--minutes 5] [--fps 15] [--seed 4242] [--only dworzec] [--json] [--log x,z]
//                                       [--classify-overlaps]
//
// Per frame, every placed walker on a crosswalk track (p.node, not waiting at the curb) is tested against every vehicle
// body (the rigid v.half x v.halfWidth box at v.yaw + v.yawOffset) and tram section within 25 m. The clearance is the
// distance from the walker's centre to the box: 0 on its edge, negative inside. A (vehicle, walker) pair is counted
// once per encounter (an encounter ends 2 s after the pair last came within 3 m) by its smallest clearance while the
// vehicle moves faster than 0.5 m/s; a vehicle standing still next to a walker is a stop, not a pass. Classes: car,
// bus12, bus18 (by v.half) and tram. `near` is a clearance below 0.5 m, `overlap` below 0.
import { buildWorld } from './bench-world.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? fallback : args[i + 1];
};
const minutes = Number(opt('minutes', 5));
const fps = Number(opt('fps', 15));
const initialSeed = Number(opt('seed', 4242));
const only = opt('only', null);
const LOG = opt('log', null); // x,z: per-frame trace of every encounter within 25 m of that point (diagnosis)
const CLASSIFY = args.includes('--classify-overlaps');
const NEAR = 0.5;
const REACH = 25;
const districts = [
  { key: 'jezyce', x: -2056, z: -391 },
  { key: 'lazarz', x: -1900, z: 1500 },
  { key: 'centrum', x: -900, z: 178 },
  { key: 'kaponiera', x: -1464, z: 88 },
  { key: 'stare', x: 0, z: 0 },
  { key: 'rataje', x: 1108, z: 1439 },
  { key: 'wilda', x: -300, z: 1800 },
  { key: 'dworzec', x: -1518.5, z: 557.7 }
];
if (!Number.isFinite(minutes) || minutes <= 0 || !Number.isFinite(fps) || fps <= 0 ||
    !Number.isInteger(initialSeed) || initialSeed <= 0 || initialSeed >= 2147483647 ||
    (only && only.split(',').some((key) => !districts.some((d) => d.key === key)))) {
  throw new Error('Invalid minutes, fps, seed or district');
}
const round = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

// Signed distance from (px, pz) to the oriented box centred (cx, cz) with heading h (heading 0 faces +z).
function boxClearance(px, pz, cx, cz, h, hl, hw) {
  const dx = px - cx, dz = pz - cz;
  const along = dx * Math.sin(h) + dz * Math.cos(h);
  const across = dx * Math.cos(h) - dz * Math.sin(h);
  const ox = Math.abs(across) - hw, oz = Math.abs(along) - hl;
  if (ox > 0 && oz > 0) return Math.hypot(ox, oz);
  return Math.max(ox, oz);
}
const classOf = (v) => (!v.bus ? 'car' : v.half > 8 ? 'bus18' : 'bus12');
const CLASSES = ['car', 'bus12', 'bus18', 'tram'];

const rows = [];
const events = [];
const overlapSurfaces = { roadway: 0, 'curb-extension': 0, mixed: 0 };
for (const district of districts) {
  if (only && !only.split(',').includes(district.key)) continue;
  let seed = initialSeed;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const { traffic, trams } = buildWorld({});
  const zebraByTrack = new Map();
  if (CLASSIFY) {
    for (const c of traffic.crosswalks) {
      const length = Math.hypot(c.bx - c.ax, c.bz - c.az);
      const zebra = { x: c.ax, z: c.az, dx: (c.bx - c.ax) / length, dz: (c.bz - c.az) / length, length };
      for (const track of c.tracks) zebraByTrack.set(track, zebra);
    }
  }
  const vehicles = [...traffic.cars, ...traffic.buses];
  vehicles.forEach((v, i) => (v.benchId = i));
  const player = { type: 'person', position: { x: -1e5, y: 0, z: -1e5 }, heading: 0, speed: 0 };
  const open = new Map(); // `${vehicle}:${walker}` -> encounter
  const counts = {};
  for (const c of CLASSES) counts[c] = { pairs: 0, near: 0, overlap: 0, passes: 0 };
  const dt = 1 / fps;
  let time = 0;
  const [lx, lz] = LOG ? LOG.split(',').map(Number) : [0, 0];
  const close = (e) => {
    const c = counts[e.cls];
    c.pairs++;
    if (e.min < NEAR) c.near++;
    if (e.min < 0) c.overlap++;
    if (e.min < NEAR) {
      const event = { district: district.key, seed: initialSeed, cls: e.cls, id: e.id, t: round(e.at, 1), min: round(e.min), speed: round(e.speedAtMin),
        held: e.held, x: round(e.x, 1), z: round(e.z, 1) };
      if (CLASSIFY && e.min < 0) {
        event.overlapSurface = e.roadwayFrames && e.curbExtensionFrames ? 'mixed' : e.roadwayFrames ? 'roadway' : 'curb-extension';
        event.roadwayFrames = e.roadwayFrames;
        event.curbExtensionFrames = e.curbExtensionFrames;
        event.stationaryCurbQueueFrames = e.stationaryCurbQueueFrames;
        overlapSurfaces[event.overlapSurface]++;
      }
      events.push(event);
    }
  };
  while (time < minutes * 60) {
    time += dt;
    trams.update(dt, time, district, null, player, 'person');
    traffic.update(dt, time, district, player, 'person', null);
    if (time < 20) continue;
    for (const p of traffic.peds) {
      if (!p.placed || !p.node || p.waiting) continue;
      if (Math.hypot(p.x - district.x, p.z - district.z) > 380) continue;
      const test = (cls, id, speed, clear, v) => {
        if (clear > 3) return;
        const key = `${id}:${p.benchId ?? (p.benchId = traffic.peds.indexOf(p))}`;
        let e = open.get(key);
        if (!e) open.set(key, (e = { cls, id, min: Infinity, speedAtMin: 0, last: time, at: 0, held: '', x: 0, z: 0,
          roadwayFrames: 0, curbExtensionFrames: 0, stationaryCurbQueueFrames: 0 }));
        e.last = time;
        if (speed > 0.5 && clear < e.min) {
          e.min = clear; e.speedAtMin = speed; e.at = time; e.x = p.x; e.z = p.z;
          e.held = v && v.held ? `${v.held}/${v.waitReason}` : '';
        }
        if (CLASSIFY && speed > 0.5 && clear < 0) {
          // Use the owning zebra's curb lines, since a split crossing can extend only 1.6 m onto the refuge.
          const zebra = zebraByTrack.get(p.route);
          if (!zebra) throw new Error(`Missing zebra for crosswalk walker ${p.benchId} in ${district.key}, seed ${initialSeed}`);
          const along = (p.x - zebra.x) * zebra.dx + (p.z - zebra.z) * zebra.dz;
          if (along >= -1e-6 && along <= zebra.length + 1e-6) e.roadwayFrames++;
          else {
            e.curbExtensionFrames++;
            if (p.roomCause === 'curbQueue' && p.v === 0) e.stationaryCurbQueueFrames++;
          }
        }
        if (LOG && Math.hypot(p.x - lx, p.z - lz) < REACH && clear < 6) {
          console.log(`T${round(time, 2)} ${cls}#${id} v ${round(speed)} clr ${round(clear)} walker (${round(p.x, 1)}, ${round(p.z, 1)}) ` +
            `t ${round(p.t)}/${round(p.len)} v ${round(p.v)}${v ? ` ${v.conn ? `box ${round(v.cs)}/${round(v.conn.len)}` : `s ${round(v.s)}/${round(v.edge.len)}`} ` +
            `held ${v.held || '-'} why ${v.waitReason || '-'} acc ${round(v.acc)} pedWait ${round(v.pedWait, 1)}` : ''}`);
        }
      };
      for (const v of vehicles) {
        if (!v.edge || Math.abs(v.x - p.x) > 12 || Math.abs(v.z - p.z) > 12) continue;
        test(classOf(v), v.benchId, v.speed, boxClearance(p.x, p.z, v.x, v.z, v.yaw + v.yawOffset, v.half, v.halfWidth), v);
      }
      for (const t of trams.trams) {
        if (!t.active || Math.abs(t.x - p.x) > t.length + 10 || Math.abs(t.z - p.z) > t.length + 10) continue;
        let best = Infinity;
        for (const s of t.sections) best = Math.min(best, boxClearance(p.x, p.z, s.x, s.z, s.heading, s.halfLength, s.halfWidth));
        test('tram', `t${t.id}`, t.speed, best, null);
      }
    }
    for (const [key, e] of open) if (time - e.last > 2) { open.delete(key); if (e.min < Infinity) close(e); }
  }
  for (const e of open.values()) if (e.min < Infinity) close(e);
  rows.push({ district: district.key, counts });
}
const total = {};
for (const c of CLASSES) {
  total[c] = { pairs: 0, near: 0, overlap: 0 };
  for (const r of rows) for (const k of ['pairs', 'near', 'overlap']) total[c][k] += r.counts[c][k];
}
const sum = (k) => CLASSES.reduce((n, c) => n + total[c][k], 0);
const result = { seed: initialSeed, minutes, near: sum('near'), overlap: sum('overlap'), pairs: sum('pairs'), total, rows, events };
if (CLASSIFY) result.overlapSurfaces = overlapSurfaces;
if (args.includes('--json')) console.log(JSON.stringify(result));
else {
  for (const r of rows) console.log(r.district, JSON.stringify(r.counts));
  console.log('TOTAL', JSON.stringify(total), `near ${result.near} overlap ${result.overlap} of ${result.pairs} encounters`);
  if (CLASSIFY) console.log('OVERLAP SURFACES', JSON.stringify(overlapSurfaces));
  for (const e of events) console.log(JSON.stringify(e));
}
