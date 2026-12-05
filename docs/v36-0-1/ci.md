# v36.0.1 P0 — held-input CI 원인 및 수정

기준 main: `8587101656a435c061d921ac5a034fb611f02c9f`.
원본 [CI 47088040855](https://github.com/YEOMT/DSbettleroyale/actions/runs/47088040855)의 실제 로그를 확인했다.

| 검사 | 원본 결과 | 확인한 실패 |
| --- | --- | --- |
| characters (canvas-3), job 144192051684 | FAIL | `held input reaches authority before stepping`: pending seq **91**, expected **66** |
| characters (pixi-3), job 144192051457 | FAIL | 동일 assertion: pending seq **52**, expected **51** |
| targeted | SKIPPED | 위 필수 선행 검사의 실패로 실행되지 않음 |
| required-checks | FAIL | 선행 실패 집계. 독립적인 게임 기능 실패가 아님 |

실패 shard는 `emoji-152,emoji-154,emoji-155,emoji-156`, balanced였다. 통과한 나머지 원본 검사를 실패로 분류하지 않았다.

## 확인한 원인

`all77.mjs`는 서버 simulation을 정지하고 직접 `stepWorld()`를 호출하며, held skill의 250ms lease를 직접 전송한다. 기존 fixture는 브라우저의 `controls.enabled=false`만 설정했지만 Controls의 60Hz interval은 살아 있었다. 이후 정상적인 ROOM_STATE/profile 갱신에서 `AppUI.syncCombatState()`가 전투 중 학생의 controls를 다시 활성화한다.

fixture가 ACTION PRESS를 직접 보내는 동안 실제 Controls에는 눌린 gesture가 없다. 따라서 이 interval은 `skillHeld:false`인 더 높은 sequence의 INPUT_BATCH를 만들 수 있다. 서버의 정상적인 latest-intention slot은 앞서 수신한 fixture의 `skillHeld:true` 입력을 이 새 입력으로 교체한다. 과거 입력의 수신 여부와 현재 pending slot의 identity를 혼동한 관측 충돌이다. 이것만으로 실제 학생의 held-input 프로토콜이 누락됐다고 판단하지 않았다.

실제 `Controls.tick()` → 실제 WebSocket → 기존 입력 validator → engine의 accepted/applied 경계를 사용하는 결정적 회귀 검사로 이 순서를 재현했다. 실제 `AppUI.syncCombatState()`를 호출해 재활성화하며, 임의 sleep 길이로 성공을 유도하지 않는다.

| seq | life / connection epoch | skillHeld | 서버 수신 | 실제 적용 |
| --- | --- | --- | --- | --- |
| 100 (수동 fixture) | 0 / 1 | true | YES | NO — 다음 입력에 의해 교체 |
| 102 (실제 Controls 생산) | 0 / 1 | false | YES | YES |
| 110 (생산자 분리 후) | 0 / 1 | true | YES | YES |
| 120 (해제) | 0 / 1 | false | YES | YES |

seq 100의 exact-pending/exact-applied assertion은 의도대로 실패하고, 102가 더 크다는 이유로 통과하지 않는다. 잘못된 epoch는 `SCOPE_MISMATCH`, 다른 life는 `LIFE_MISMATCH`로 거부되며 수신 ledger에 추가되지 않는다. 테스트 학생 식별자는 임의 생성하며 토큰·실제 학생 정보는 기록하지 않는다.

## 최소 수정

- 수동 시간 fixture에 한해서 Controls의 wall-clock interval을 정리하고 neutral state를 만든다. 실제 게임의 Controls와 WS 처리 경로는 수정하지 않는다.
- test-only bounded receipt ledger(최대 128개)에서 player/life/epoch/match/seq/clientTick/aim/move/held를 정확히 비교한다.
- 기존 **40회 × 10ms** 수신 한도와 exact-pending assertion을 유지하며, 각 해당 `stepWorld()` 직후 exact-applied 입력과 실제 권위 held state도 검사한다.
- 원래의 PRESS/RELEASE 수락, firedSkill, 해제 정리, Canvas/Pixi 경로, original RW/status raster, 유한 좌표 assertion을 보존한다.
- 기존 `legends360-hold.test.mjs`의 PRESS/HOLD/RELEASE·중복 명령·epoch/life·재접속·같은 방 재경기 검사는 그대로 유지한다.

## 실행 기록

| 실행 | 결과 | 시간 / 범위 |
| --- | --- | --- |
| 수정 전 local Canvas balanced | PASS | 152/155, 원본 race는 이 실행에서 발생하지 않음 |
| 수정 전 local Pixi balanced | FAIL | 첫 ACTION 이전 `SAFE_PAUSED`; input receipt 0개. 원본 seq 불일치와 구분 |
| 결정적 real-WS interleaving 회귀 | PASS | test 6.08s, runner 7.27s, 1/1 |
| 변경한 3개 JS syntax | PASS | `node --check` |
| 수정 후 Canvas balanced 원본 4-ID shard | PASS | 4/4, fixture 18.636s / 프로세스 정리 포함 21.762s |
| 수정 후 Pixi balanced 원본 4-ID shard | PASS | 4/4, fixture 18.617s / 프로세스 정리 포함 21.255s |
| 초기 PR 필수 CI f9af40e9 | PASS | [47472151782](https://github.com/YEOMT/DSbettleroyale/actions/runs/47472151782), 17PASS·roster10 scopeSKIPPED, required-checks PASS |
| 최종 커밋의 필수 CI | PENDING | 최종 표시 수정 후 새 실행 결과는 PR #33에 기록. 초기 CI를 최종 HEAD의 PASS로 대체하지 않음 |

수정 후 각 renderer를 한 번씩 실행했다. 네 캐릭터 각각 14개 실제 렌더 frame, 원본 RW/status raster, 실제 WS ACTION 수락과 held skill의 발동·해제 상태가 통과했다. renderer별 **80개 HOLD + 4개 RELEASE 입력 전부** 정확한 life/epoch/seq/payload로 수신 및 적용됐다. Canvas ledger는 수신84/적용84, Pixi는 수신86/적용84다. Pixi의 추가2개는 fixture가 첫 캐릭터의 life를 교체하기 전 초기 live 입력이며, 정확한84개 lease 검사를 대체하지 않는다. 검증한 held life는 1/3, connection epoch는1이다.

로컬 실행은 Windows Node 24.22.3 + Playwright Microsoft Edge다. 실패한 local Pixi의 overload 보호를 낮추거나 우회하지 않았다. 수정 후 첫 Pixi 실행은 정상 완료했지만, 앞선 초기 SAFE_PAUSED 발생을 없던 일로 처리하거나 장시간·실기기 안정성까지 보증하지 않는다.

```powershell
node --test tests/integration/held-input-receipts.test.mjs
$env:PLAYWRIGHT_CHANNEL='msedge'
$env:FIDELITY_CHARACTERS='emoji-152,emoji-154,emoji-155,emoji-156'
node tests/fidelity-v33-2/all77.mjs canvas balanced
node tests/fidelity-v33-2/all77.mjs pixi balanced
```

원본 실패 및 로컬 RED 로그는 `artifacts/v3601-held-red-{canvas,pixi}.log`, 수신 증거는 같은 이름의 JSON에 보존한다. 수정 후 실행은 `artifacts/v3601-held-green-{canvas,pixi}.log`, `*-report.json`, `*-input.json`, `artifacts/v3601-held-green-summary.json`이다. CI의 `artifacts/fidelity-v33-2/input-{renderer}-{quality}.json`에도 bounded receipt를 남긴다. Linux/SwiftShader GitHub CI와 실물 태블릿은 로컬 Edge 결과와 구분한다. 실물 태블릿은 NOT_RUN이다.
