# Long holds over 20 fresh seeds at the 2026-12-04 head

Measured where car holds over 120 s and deadlocks occur on HEAD `910be52` (`e5660af977` tree hash) with the 20
fresh acceptance seeds `61 67 71 73 79 83 89 97 101 103 107 109 113 127 131 137 139 149 151 157`. The backlog
sentence "every hold > 120 s and every deadlock is in Kaponiera" is an eight-historical-seed result. On these 20
seeds it is **false**: the 22 holds over 120 s are **12 Jeżyce, 6 Kaponiera and 4 Rataje** (0 in Łazarz, Centrum,
Stare Miasto and Wilda), and the only deadlock is seed 61's **89 s Jeżyce** cycle at (-2069, -470), already traced in
the [seed 61 record](jezyce-seed61-deadlock-2026-12-04.md). This is a measurement only; no `js/`, `tools/`, test or
world file changed.

## Method

The acceptance run compares the clean HEAD worktree with itself. Both sides hash to `e5660af977`, so the baseline
and working rows are identical by construction; the numbers below are the measured totals, not a verdict.

```sh
node tools/accept-traffic.mjs --base HEAD --jobs 6 --json .agent-task/accept-head.json
node tools/bench-traffic.mjs --seed S --minutes 5 --json .agent-task/bench-head-S.json
```

`S` is each seed with a hold over 120 s or a deadlock in the acceptance JSON: `61 67 83 97 107 113 131 151`. The
benchmark is the stock `buildWorld()` fixture, 5 simulated minutes at 15 fps, all seven districts, 20 s warmup, seed
reset before each district. The per-seed JSON `held > 120 s` row is the authoritative vehicle count: 22 over the
eight seeds, matching the acceptance total exactly.

The location comes from the bench's "junctions by stopped car-seconds" list. That list follows each stopped car's
wait-for chain to its root junction, so its `max wait` is the root-cause junction's wait, not necessarily the lane the
car stands in. One long queue can therefore put more than 120 s on several consecutive junctions, while several cars
in the same queue can share one junction row. The default top-8 list omitted some low-volume rows, so the affected
seed/district rows were re-read with `--top 100`. Seed 107's only hold displays as 120 s (the strict test counts
120.x s); `--dump` at t 300 names the bus and its junction.

## HEAD totals

| District | Mean km/h (20-seed average) | Car–tram pairs | Holds > 120 s | Deadlocks |
|---|---:|---:|---:|---:|
| Jeżyce | 14.11 | 19 | 12 | 0 |
| Łazarz | 13.87 | 0 | 0 | 0 |
| Centrum | 14.62 | 2 | 0 | 0 |
| Kaponiera | 13.01 | 24 | 6 | 0 |
| Stare Miasto | 17.87 | 5 | 0 | 0 |
| Rataje | 17.10 | 6 | 4 | 0 |
| Wilda | 16.21 | 0 | 0 | 0 |
| **all** | **15.22** | **56 (53 at 5 cm)** | **22** | **1** |

The all-row mean is the average of each seed's car-weighted overall mean; the district means are the average of each
district's per-seed mean. The worst finished per-seed wait is **172 s** (seed 61); the acceptance table's "max wait s"
total of 2196 is the sum of the 20 per-seed maxima.

Walker rows over the same 20 seeds:

| Walker row | Total |
|---|---:|
| passes < 0.5 m (cars, buses) | 428 |
| overlaps (cars, buses) | 120 |
| passes < 0.5 m, 18 m buses | 33 |
| passes < 0.5 m, cars | 394 |
| passes < 0.5 m, trams | 176 |

## Seed and district tally

| Seed | Jeżyce | Kaponiera | Rataje | All | Deadlocks |
|---|---:|---:|---:|---:|---:|
| 61 | 5 | 0 | 0 | 5 | 1 |
| 67 | 0 | 4 | 2 | 6 | 0 |
| 83 | 0 | 0 | 2 | 2 | 0 |
| 97 | 0 | 1 | 0 | 1 | 0 |
| 107 | 0 | 1 | 0 | 1 | 0 |
| 113 | 1 | 0 | 0 | 1 | 0 |
| 131 | 3 | 0 | 0 | 3 | 0 |
| 151 | 3 | 0 | 0 | 3 | 0 |
| **all** | **12** | **6** | **4** | **22** | **1** |

The district columns sum to the acceptance run's 22 holds over 120 s. No other district has a long hold or a
deadlock.

## Junction rows with a root-cause max wait over 120 s

| Seed | District | Junction (kind, arms) | Max wait (s) | Dominant junction reason (share) |
|---|---|---|---|---:|
| 61 | Jeżyce | (-2069, -470) give-way, 3 | 140 | deadlock 59% (queue moving 28%, pedestrian 10%) |
| 61 | Jeżyce | (-2100, -475) give-way, 3 | 148 | pedestrian 68% (queue moving 32%) |
| 61 | Jeżyce | (-2023, -448) give-way, 3 | 171 | queue moving 69% (crossing 18%, tram: stop 12%) |
| 61 | Jeżyce | (-1997, -439) give-way, 2 | 137 | tram: stop 66% (queue moving 34%) |
| 67 | Kaponiera | (-1136, 127) signal, 4 | 132 | signal 94% |
| 67 | Kaponiera | (-1117, 132) signal, 4 | 129 | merge 36% (signal 34%) |
| 67 | Kaponiera | (-1174, 136) give-way, 2 | 134 | queue moving 100% |
| 67 | Kaponiera | (-1204, 130) give-way, 2 | 131 | queue moving 100% |
| 67 | Rataje | (1168, 1421) signal, 3 | 134 | signal 55% |
| 67 | Rataje | (1181, 1450) give-way, 2 | 136 | queue moving 100% |
| 67 | Rataje | (1197, 1467) give-way, 2 | 139 | queue moving 96% |
| 67 | Rataje | (1209, 1474) give-way, 2 | 131 | queue moving 93% |
| 83 | Rataje | (1168, 1421) signal, 3 | 130 | signal 54% |
| 83 | Rataje | (1181, 1450) give-way, 2 | 132 | queue moving 100% |
| 83 | Rataje | (1197, 1467) give-way, 2 | 134 | queue moving 99% |
| 83 | Rataje | (1209, 1474) give-way, 2 | 123 | queue moving 96% |
| 97 | Kaponiera | (-1136, 127) signal, 4 | 129 | signal 84% |
| 97 | Kaponiera | (-1174, 136) give-way, 2 | 130 | queue moving 100% |
| 97 | Kaponiera | (-1135, 173) give-way, 2 | 128 | queue moving 95% |
| 107 | Kaponiera | (-1237, 124) queue into (-1204, 130) | 120¹ | room (bus #211); root queue moving 100% |
| 113 | Jeżyce | (-1997, -439) give-way, 2 | 122 | tram: stop 77% (queue moving 20%) |
| 131 | Jeżyce | (-2100, -475) give-way, 3 | 132 | pedestrian 61% (queue moving 39%) |
| 131 | Jeżyce | (-1997, -439) give-way, 2 | 153 | queue moving 64% (tram: stop 32%) |
| 151 | Jeżyce | (-2100, -475) give-way, 3 | 126 | pedestrian 64% (queue moving 36%) |

¹ The junction line rounds 120.x s to 120 s, so the strict > 120 s test keeps it in the district count but the printed
`max wait` is not > 120. At t 300 `--dump` shows bus #211 waiting 120 s, reason `room`, at (-1237, 124), with the
queue continuing into (-1204, 130).

The junction rows do not equal the vehicle counts. Seed 61's 5 held cars appear on 4 junctions; seed 67's 6 cars on 8
rows (the Rataje queue's root moves through consecutive junctions); seed 83's 2 cars on 4 rows; seed 97's 1 car on 3
rows; seed 131's 3 cars on 2 rows; and seed 151's 3 cars share the (-2100, -475) queue. This is the root-junction
attribution described under Method, not an extra set of holds. The per-seed JSON rows and the tally above count
vehicles and sum to the acceptance total.

## Claim check

- **"All holds > 120 s are in Kaponiera" is false on the 20 fresh seeds.** Kaponiera has 6 of 22 (27%); Jeżyce has
  12 (55%) and Rataje 4 (18%). The sentence remains true only for the eight historical seeds it was measured on.
- **"Every deadlock is in Kaponiera" is false.** The only deadlock is seed 61's 89 s Jeżyce cycle at (-2069, -470)
  (car #39 `oncoming` -> in-box left-turner #43 -> bus #204 -> tram 2 -> #39), which ends when the blocked tram's
  `stuck` reaches the headless benchmark's 90 s retirement. This reproduces the
  [2026-12-04 diagnosis](jezyce-seed61-deadlock-2026-12-04.md) exactly.
- The historical Kaponiera rows (seed 1's boundary queue into Centrum, seed 5's merge at (-1497, 198)) are unchanged
  history and still explain the Kaponiera long-hold share; they are not the whole 20-seed picture.

## What is unchanged

`git diff --stat` is docs only. No `js/`, test, `index.html`, geodata, tool or world file changed. The JSON, logs and
top-100 re-reads used above are untracked under `.agent-task/` and are not committed. Headless only; no browser check
was made.
