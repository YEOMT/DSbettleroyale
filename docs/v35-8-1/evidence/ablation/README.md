# v35.8.1 component ablation

Fixed production v35.7 `5585c8c` and main v35.8 `213d89a` sources were loaded from Git; candidate component hashes are recorded. Three prescribed alternating trials per component; all36 rows retained. Command: `node --expose-gc tools/performance/closure3581-ablation.mjs`. No production access or browser load.

|component|version|median CPU ms|median elapsed ms|median component p95/p99 ms|natural GC counts|
|---|---|---:|---:|---|---|
|timeline|v357|1938.00|1688.58|0.3296/0.4838|17,17,17|
|timeline|v358|1016.00|825.58|0.1444/0.2029|10,10,10|
|timeline|candidate|1031.00|820.33|0.1531/0.2583|10,10,10|
|sprites|v357|344.00|179.17|0.6719/1.7961|1,1,1|
|sprites|v358|188.00|77.14|0.4644/1.0879|0,0,0|
|sprites|candidate|250.00|84.53|0.5222/1.4986|0,0,0|
|snapshot20|v357|1219.00|846.90|2.6732/5.7693|8,8,8|
|snapshot20|v358|1390.00|953.63|3.2690/8.1122|8,8,8|
|snapshot20|candidate|1297.00|989.29|3.5445/8.0663|8,8,8|
|snapshot30|v357|1938.00|1320.94|4.7135/8.2778|14,14,14|
|snapshot30|v358|2063.00|1432.63|5.5882/11.3781|14,14,14|
|snapshot30|candidate|1891.00|1418.39|4.8583/11.4369|14,14,14|

Correctness PASS, performance PARTIAL. All memory snapshots/GC durations/p95/p99/encoded bytes are in `three-component.json`. Component timings must not be presented as live server frame/network or whole-game FPS improvements.

Timeline caching reduces CPU in all trials and natural GC17→10. Sprite reuse reduces allocations24000→120, keeps active peak120, reserve64 and zero post-reset, natural GC1→0. Keep these optimizations.

Initial raw Sprite parity failed: v35.7 fresh Sprite inherits parent blend, v35.8 forced normal. Root authorized one-line restoration to inherit; new regression verifies a reused Sprite matches a fresh Sprite under an additive parent. Original failure is preserved. Default world still resolves to normal; effective transforms/order match. Candidate Sprite medianCPU250 vs v35.8 188ms (+33%), but vs v35.7 344ms remains lower. Do not conceal this candidate-v358 warning.

Snapshot caching regresses all3 twenty-player trials in CPU and p95/p99; native JSON.stringify is efficient for these tuples while WeakMap lookup, Array.from, JS field handling and string assembly add overhead. Thirty-player results are mixed and do not establish a reliable benefit. Exact bytes and retained heap are preserved. Recommend selective removal of ONLY the farm tuple cache, not a broad v35.8 rollback. This benchmark does not prove the cache caused full-game SAFE_PAUSED. Root owns final runtime decision and relevant final validation.

No speed assertion, quality reduction, population reduction, retry-to-green or long load was used. The first parity failure had zero timing rows; its fixture now compares effective blend under the actual default world while retaining the raw discrepancy and independently checking the corrected inherited behavior.

## Final selective rollback followup

Root removed only the farm tuple cache. Final serializer source hash is exactly production v35.7 (`37dc2538...`); Timeline and Sprite reuse remain. Executed once: `node --expose-gc tools/performance/closure3581-ablation.mjs --snapshot-only` (18 fixed samples). Initial36 samples remain unchanged. Full timing/RSS/heap/GC/bytes are in `snapshot-after-revert.json`.

|players|version|median CPU ms|median elapsed ms|median snapshot p95/p99 ms|encoded bytes|
|---|---|---:|---:|---|---:|
|20|v357|938.00|833.26|2.6189/7.2809|218235090|
|20|v358|1251.00|1040.49|3.6183/8.3681|218235090|
|20|candidate|1063.00|912.60|3.4114/8.6636|218235090|
|30|v357|1579.00|1265.78|4.7852/8.3104|463070440|
|30|v358|1843.00|1331.13|4.3655/8.3306|463070440|
|30|candidate|1702.00|1320.44|4.5078/8.9097|463070440|

Compared with v35.8, candidate medianCPU20 1251→1063ms(-15.0%),30 1843→1702ms(-7.7%). Tail timings do not uniformly improve:20p99 8.368→8.664ms,30p95 4.365→4.508ms/p99 8.331→8.910ms. Candidate and v35.7 use byte-identical source but their timing samples differ; this exposes environmental/JIT/GC variability, not another hidden code difference. Correctness PASS, performance PARTIAL. No broader rollback or further rerun selected for favorable numbers.
