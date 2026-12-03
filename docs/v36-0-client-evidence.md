# v36.0 client and bounded browser evidence

## Implemented paths

- Only Nika (`emoji-155`) and MJ (`emoji-152`) use PRESS / existing INPUT_BATCH hold lease / RELEASE / CANCEL. Pointer capture, keyboard repeat protection, life/connection/match scope and ordinary release input remain in the existing Controls implementation.
- Nika range/width and MJ radius come from authority rows. Frozen projectiles do not extrapolate beyond their received position. Crab/MJ rotation, brick protection, Gates outline, bomb countdown, charge fist and crescent use existing bounded Canvas/Pixi primitives. Time-stop inversion affects the game canvas, leaving HTML controls/HUD outside the filter.
- MJ retains confirmed channel-start audio; Nika's sound waits for the actual RELEASE sequence. An old PRESS event cannot consume release sound. Server authority and action validation remain unchanged by these display paths.
- The existing Signature matrix now tests MJ's approved damaging channel using real hold/release input. Periodic damage still does not repeatedly shake the victim. Original non-held cases retain their assertions. The roster matrix sends held input leases only for the two held IDs, with its original 150-tick window and raster/frame assertions retained.

## Focused execution history

| Check | Outcome | Elapsed | Evidence |
|---|---|---:|---|
| Canvas, teacher + two students, three same-room rounds | PASS | 52.170s | `artifacts/v36-0/browser-canvas/report.json` |
| Pixi balanced, same three rounds | PASS | 54.596s | `artifacts/v36-0/browser-pixi/report.json` |
| MJ Signature Canvas basic + held skill, three views | PASS | 33.168s | `artifacts/v35-9/identity-v360-mj-fixture-ready-canvas-balanced-third/report.json` |
| Confirmed held audio / stale PRESS rejection unit | PASS | 0.151s | `node --test --test-name-pattern='held skills retain' tests/unit/legends360-controls.test.mjs` |

The three-round browser fixture covers keyboard movement/basic damage, charged release, time-stop and resume, CDP touch hold/release with periodic MJ damage, bomb mark/countdown/detonation, Crab pulses and crescent hits. Results/rematch return sprites, textures, held input and canvas filter to their empty state. These are real browser frames and WebSocket intentions with a manually stepped authority fixture, **not continuous-performance or physical-device evidence**. The separate Controls tests cover two-pointer events, cancellation, repeat keys, stale life/epoch and frozen leases.

Failed attempts are retained: initial Canvas renderer observer compared `undefined` to `false` (18.464s, `browser-canvas/report-01-renderer-observer.json`); initial unit mock lacked the Node `document` global; the first combined focused unit set was 27 PASS / 1 FAIL because the new MJ skill kind used the burst fallback instead of its field pose (mapping fixed; failed case then PASS). MJ Signature startup first lacked the third page's audit import (31.973s), then waited for snapshots from an explicitly suspended fixture timer (70.348s). Adding its initial authority publish fixed that setup deadlock. Their original reports remain under `identity-v360-mj-candidate-*` and `identity-v360-mj-startup-fixed-*`. No timeout or assertion was relaxed.

## Four single-attempt live performance samples

`node tests/combat/legends360-performance.mjs <baseline|candidate> <20|30>` uses the existing live classroom fixture, separate server process, teacher + two real student browsers, remaining virtual students with the same 100ms inputs and one-second attack cadence, and a fixed 15-second measurement window. Baseline is archived main `85f10af366a547b0c4b4eb1f7c65ade66471a81a`. Both use Edge headless / Intel Iris Xe D3D11 on this PC, Vite source execution, 844×640 views and unchanged balanced/high graphics policy. Same-PC competition is **not excluded**. Each condition ran once; none was retried for a favorable result.

| Condition | Status | Total runtime | Actual simulation at stop/end | Snapshot p95 / p99 | Server RSS / heap MiB |
|---|---|---:|---:|---:|---:|
| Baseline, 20 balanced SOLO | FAIL, startup overload | 64.742s | 0.250s | 90.04 / 90.04ms (4 samples) | 76.70 / 17.60 |
| Candidate, 20 balanced SOLO | PASS | 32.375s | 18.817s | 14.37 / 18.53ms (293 samples) | 174.93 / 58.76 |
| Baseline, 30 high capture | FAIL, overload | 34.404s | 4.883s | 20.04 / 20.04ms (5 window samples) | 86.00 / 21.37 |
| Candidate, 30 high capture | FAIL, overload | 32.898s | 4.117s | 21.32 / 21.32ms (7 window samples) | 92.66 / 28.75 |

The baseline 20 test could not click an attack button because the server had already paused it. Both 30-player windows contain substantial paused time. Their CPU, bytes/second, frame statistics and retained memory **cannot be compared as equivalent continuous combat**, even where individual numbers look better. A/B performance preservation is **PARTIAL / NOT_VERIFIED**; 30-player live stability is **FAIL** in this local fixture, not PASS.

The valid candidate 20 window measured CPU **489.14ms/s**, UTF-8 WebSocket JSON **13.669MB/s**, server step p95/p99 **6.41/15.77ms**, and input-apply p95/p99 **28.11/38.82ms**. Host frame-gap p95/p99 was **17.50/19.30ms**; students **33.20/34.60ms** and **33.30/34.60ms**. Host draw p95/p99 was **9.40/11.60ms**, students **13.90/17.90ms** and **13.90/17.00ms**. It retained all 20 connections, had zero overloads/render errors, executed both real students' attacks/skills and passed results/rematch resource cleanup. This single short pass is not a claim of classroom or long-run stability.

At the first 30-player pause, baseline debt was **821.19ms**, candidate **589.19ms**; both sampled outbound buffer and send queue were **0 bytes**. This does not prove that network, CPU, GPU or allocation alone caused the failures. Full CPU, GC, event-loop, queue, heap, input and frame arrays are in the raw JSON:

- `artifacts/v36-0/baseline-main/artifacts/v36-0/performance-baseline-20/report.json`
- `artifacts/v36-0/performance-candidate-20/report.json`
- `artifacts/v36-0/baseline-main/artifacts/v36-0/performance-baseline-30/report.json`
- `artifacts/v36-0/performance-candidate-30/report.json`

Physical Android/iPhone/iPad, AWS load, full roster/quality matrices and long-run performance are **NOT_RUN** here. CI and final authoritative engine results are reported separately. No operating server, official Pages or Firebase setting was changed.

The four complete synthetic raw JSON reports are also committed as `v36-0/browser-performance-{baseline,candidate}-{20,30}.json.gz`; gzip compression changes no measurements. The local uncompressed paths above remain available for inspection.
