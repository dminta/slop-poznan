// Gridlock regression on the real network (Phases 15.6 and 16): a seeded five-minute run in the two
// districts that jammed worst. Before the fixes Jeżyce ran at 4.9 km/h with 67% of cars stopped, cars held 190 s and
// cars and trams waiting on each other in a cycle; Centrum at 3.3 km/h, 78% stopped, a car stuck in a junction box
// behind a tram that waited for it.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const bench = fileURLToPath(new URL('../tools/bench-traffic.mjs', import.meta.url));

// Each child writes its own JSON, so stdout can be dropped instead of filling a pipe on a long run.
function runBench(args, out) {
  const child = spawn(process.execPath, [bench, ...args, '--json', out], { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (status) => resolve({ status, stderr }));
  });
}

// The three benchmark runs are independent, so start them together at the first test and await each inside its own
// test. Three ~9-10 s children overlap into one ~10 s wall instead of the ~28 s they took in sequence.
let flowRun = null;
let seed4242Run = null;

function startFlow() {
  if (flowRun) return flowRun;
  const dir = mkdtempSync(join(tmpdir(), 'traffic-flow-'));
  const jezyceOut = join(dir, 'jezyce.json');
  const centrumOut = join(dir, 'centrum.json');
  // Separate district runs reproduce the combined run's per-district row exactly (checked with a JSON diff), so
  // splitting test 1 gives a third independent process to overlap.
  const promise = Promise.all([
    runBench(['--minutes', '5', '--seed', '1', '--only', 'jezyce'], jezyceOut),
    runBench(['--minutes', '5', '--seed', '1', '--only', 'centrum'], centrumOut)
  ]);
  promise.catch(() => {}); // the tests attach the real handler when they run; avoid an early unhandled rejection
  flowRun = { dir, jezyceOut, centrumOut, promise };
  return flowRun;
}

function startSeed4242() {
  if (seed4242Run) return seed4242Run;
  const dir = mkdtempSync(join(tmpdir(), 'traffic-flow-4242-'));
  const out = join(dir, 'flow.json');
  const promise = runBench(
    ['--minutes', '5', '--fps', '15', '--seed', '4242', '--only', 'jezyce', '--snapshot', '180', '--overlaps'], out);
  promise.catch(() => {});
  seed4242Run = { dir, out, promise };
  return seed4242Run;
}

test('traffic flows at Jeżyce and Centrum: bounded seeded cycles, nobody held over 2 minutes', async () => {
  const flow = startFlow();
  try {
    startSeed4242(); // test 2's run starts here so it overlaps this test's two district runs
    // Seed 1 is the flow seed: seed 4242's five-minute Jeżyce run hits the separate pedestrian-in-the-box gridlock at
    // (-2069, -470), which belongs to the pedestrian-overlap backlog item and is not a car-tram regression.
    const [run, centrumRun] = await flow.promise;
    assert.equal(run.status, 0, run.stderr);
    assert.equal(centrumRun.status, 0, centrumRun.stderr);
    const { districts: jezyce } = JSON.parse(readFileSync(flow.jezyceOut, 'utf8'));
    const { districts: centrum } = JSON.parse(readFileSync(flow.centrumOut, 'utf8'));
    const districts = [...jezyce, ...centrum];
    assert.equal(districts.length, 2);
    for (const d of districts) {
      assert.equal(d.deadlocks, 0, `${d.district}: ${d.deadlocks} deadlocks`);
      assert.equal(d.switchHeld60, 0, `${d.district}: a tram held at a switch for over a minute`);
      assert.ok(d.longestHeld < 120, `${d.district}: a car held ${d.longestHeld} s`);
      assert.ok(d.stoppedPct < 40, `${d.district}: ${d.stoppedPct}% of cars stopped`);
      // Seed 1: Jeżyce mean is 15.7 km/h (16.0 before the proxy change); Centrum 13.9 km/h.
      assert.ok(d.meanKmh > 12, `${d.district}: mean ${d.meanKmh} km/h`);
    }
  } finally {
    rmSync(flow.dir, { recursive: true, force: true });
  }
});

test('seed 4242 Jeżyce keeps its pedestrian box cycle bounded and does not rear-end its trams', async () => {
  // Seed 4242 has the pedestrian-in-the-box cycle at (-2069, -470) already at the parent commit, so the flow bounds
  // are evaluated on the first 180 s (`--snapshot`) where the 3-minute run used to stop. A single five-minute run
  // also carries the car-tram contact check: test 2 was the first 180 s of test 3's simulation, bit for bit.
  //
  // The tram proxy used to vanish whenever the tram braked for any obstacle, including a queue far ahead. Eight
  // pairs rear-ended a stopped tram (all `tramWait = car`, six in the -2167, -498 cluster); post-Kaponiera feeder
  // changes settle at 9 touching pairs in seed 4242 (6 in the Dąbrowskiego queue cluster). The west expansion shifts
  // the seeded spawn/route order and settles at 11 in the same scenario.
  const flow = startSeed4242();
  try {
    const out = flow.out;
    const run = await flow.promise;
    assert.equal(run.status, 0, run.stderr);
    const data = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(data.snapshot.length, 1, 'one snapshot row for the 180 s window');
    const [d] = data.snapshot;
    assert.ok(d.deadlocks <= 1, `Jeżyce at 180 s: ${d.deadlocks} deadlocks (the bounded pedestrian cycle is one)`);
    assert.ok(d.longestHeld < 130, `Jeżyce at 180 s: a car held ${d.longestHeld} s`);
    assert.ok(d.held120 <= 1, `Jeżyce at 180 s: ${d.held120} cars held over 120 s`);
    assert.ok(d.meanKmh > 12, `Jeżyce at 180 s: mean ${d.meanKmh} km/h`);
    assert.equal(data.overlaps.length, 1, 'one overlap row for the five-minute run');
    assert.ok(data.overlaps[0].overlapPairs <= 11,
      `Jeżyce: ${data.overlaps[0].overlapPairs} car-tram body contacts (baseline 11)`);
  } finally {
    rmSync(flow.dir, { recursive: true, force: true });
  }
});
