# v36.0 짧은 서버 성능 비교

## 실행 조건

- 날짜: 2026-12-03. 기준 main: `85f10af366a547b0c4b4eb1f7c65ade66471a81a` (v35.9).
- 기존 `tools/load/run.mjs` / `server.mjs` / `telemetry.mjs`를 변경하지 않고 사용했다. 같은 Windows PC에서 server child process + teacher + 20/30 synthetic WebSocket 학생을 실행했다. 브라우저 렌더러는 포함하지 않았다.
- 순서: baseline20 → candidate20 → baseline30 → candidate30, 각각 1회. 고정 seed, 원래 roster 첫 20/30종, team-capture, 실제 입력·평타·스킬·증강·수신, 목표 15초. 신규 5종 전용 스트레스가 아니다. 보호 기준, tick/snapshot 주기, 인원, 화질 조건을 바꾸지 않았다.
- 소스 실행 비교이며 배포 번들 성능 비교가 아니다. 학생/서버 별도 기기 또는 AWS 실측이 아니다. 동일 PC에서 송신·학생 JSON 파싱 부하가 경쟁한다. 다른 Codex 브라우저/Quick 검사와 겹치지 않도록 순차 실행했다. OS의 다른 프로세스 경합은 배제하지 못했다.
- 서버 CPU는 process.cpuUsage를 측정했다. 20인 CPU 수치는 첫 setup/quiz 포함 창을 제외한 마지막 2개 전투 창의 가중 평균이다. 30인은 정상 steady-state 창이 없으므로 CPU 평균 비교를 제시하지 않는다.

재현 명령 (각 기준 소스 디렉터리에서):

```powershell
$env:CLASSROOM_FIXED_SEED='1'
$env:LOAD_DIAGNOSTICS='1'
$env:LOAD_BUILT='0'
node tools/load/run.mjs --players=20 --seconds=15 --rematchSeconds=90 --out=artifacts/server-20.json
node tools/load/run.mjs --players=30 --seconds=15 --rematchSeconds=90 --out=artifacts/server-30.json
```

## 20명: 기능 PASS, 성능 PARTIAL

기준/후보 모두 실제 전투 약 15초 완료, overload 0, 오류 0. 스냅샷 6,048 → 6,279개, 최종 전송 큐 0. cleanup rooms/tokens/peers 모두 0.

| 지표 | v35.9 | v36.0 측정 작업본 | 변화 |
|---|---:|---:|---:|
| 서버 CPU (ms/s, 마지막 2개 전투 창) | 734.217 | 648.134 | -11.7% |
| RSS peak (MiB) | 143.203 | 148.773 | 3.9% |
| heap used peak (MiB) | 42.05 | 48.781 | 16.0% |
| step p95 (ms) | 6.014 | 5.76 | -4.2% |
| step p99 (ms) | 9.344 | 8.987 | -3.8% |
| snapshot p95 (ms) | 14.511 | 12.915 | -11.0% |
| snapshot p99 (ms) | 16.424 | 19.814 | 20.6% |
| event-loop p99 maximum (ms) | 84.673 | 60.228 | -28.9% |
| WS JSON bytes (전체 실행) | 119218666 | 122888125 | 3.1% |
| inputApply p95 (ms) | 19.516 | 25.952 | 33.0% |
| inputApply p99 (ms) | 27.17 | 29.8 | 9.7% |

CPU/step/snapshot p95는 낮아졌지만 **snapshot p99 +20.6%, inputApply p95 +33.0%, heap peak +16.0%**가 관측됐다. 단일 짧은 실행으로 개선 또는 회귀 원인을 확정하지 않는다. 별도 최소 재현/실기기 자료 없이 성능 완료로 판정하지 않는다. 네트워크 총량은 스냅샷 수/실제 전투 결과 차이를 포함한다.

## 30명: 양쪽 FAIL, 초기 과부하 보호

| 지표 | v35.9 | v36.0 측정 작업본 |
|---|---:|---:|
| 실제 시뮬레이션 진행 (초) | 1.167 | 0.917 |
| overload | 1 | 1 |
| step p95 / p99 (ms) | 16.176 / 24.552 | 16.549 / 17.089 |
| snapshot p95 / p99 (ms) | 18.279 / 18.279 | 27.711 / 27.711 |
| inputApply p99 (ms) | 61.815 | 119.748 |
| event-loop p99 max (ms) | 112.263 | 141.296 |
| overload 직전 debt (ms) | 464.861 | 708.019 |
| RSS / heap peak (MiB) | 111.969 / 36.107 | 110.906 / 32.302 |
| 스냅샷 수 | 403 | 310 |
| WS JSON 전체 bytes | 16,739,146 | 14,142,576 |

30명 모두 접속했지만 **기준과 후보 모두 전투 2초 미만에 SERVER_OVERLOAD_PAUSED**로 중단됐다. 15초 또는 장시간 안정성 PASS가 아니다. 후보의 snapshot/inputApply 악화 위험을 남긴다. 표본 수 13/10 snapshot과 중단 시각이 달라 동일 진행 길이의 회귀 비율로 해석할 수 없다. 최종 큐 0, 서버 fault 미관측, cleanup 0은 과부하 FAIL을 상쇄하지 않는다. 좋은 결과를 얻기 위한 재실행은 하지 않았다.

## 수명·입력 회귀 실행

- 신규 스킬 + 리워크 단위검사: **PASS 30/30, 1.524초**. 시간 정지 중 실제 damage, native/rework 발사체·DoT·buff/재시전/채널·반사 broad-phase deadline 보류/복원, Nika release-only/cancel, Kira mark/countdown/life cleanup, Gates HP cost, Crescent 3명 관통 등을 확인했다.
- 마지막 추가 수명 보정 뒤 신규 단위검사: **PASS 11/11, 1.305초**. orbit/native 반복 적중 ledger, homing 검색 deadline, red-light 표시 deadline을 포함한다. 이전 30/30 결과와 실행 시점을 구분한다.
- 실제 WS integration: **PASS 2/2, 20.628초**. Nika/MJ 중복 requestId/seq, 구 connection epoch·생명 거부, disconnect/resume 후 이동·평타·홀드 release, 같은 방 재경기; 20 MJ 동시 채널·10 gravity+10 channel, reflection 79회, 22명 연결 유지 및 cleanup을 확인했다.
- 기존 evolution integration의 옛 MJ spotlight/stun180 assertion은 승인된 3초 채널/6 pulses/무기절 동작에 맞춰 교체했다. 반사와 접속·정리 assertion은 보존했다.
- 첫 localhost WS 실행은 sandbox EACCES로 **INFRA_FAILURE**였다. 권한 있는 localhost 실행으로 위 PASS를 얻었다. 첫 신규 단위검사의 즉시 stale-cancel 기대는 실제 250ms lease grace와 달라 7/8 FAIL이었으며, 16 tick lease 만료/무피해 취소를 확인하도록 수정했다. 이 실패를 기록에서 제외하지 않는다.

## 측정 식별자 및 한계

- 기준 sourceHash: `c1fe68e046b573abaf939e73a7fed94301854b331faa09bbe9a72cdf72400e5b`
- 후보 sourceHash (20/30 동일): `1ad22c92ffa9ca7423e95fe472e3ed01fb7c2e5bad466037c78c3a2a107d010c`
- 위 A/B 이후 zero-deadline pause, reflection cache·orbit/native 반복 적중 ledger·red-light 표시 deadline 보류 및 활성 time-stop이 없을 때 source-status 순회를 건너뛰는 작은 수명 보정이 추가됐다. 최종 HEAD와 byte-identical 성능 검증은 **NOT_VERIFIED**이며, 위 숫자를 최종 HEAD의 확정 성능 수치로 바꾸어 보고하지 않는다.
- 원시 자료: `artifacts/v36-0/server-{baseline,candidate}-{20,30}.json`, `server-ab-summary.json`, `new-rework-unit.log`, `held-integration.log`. 압축한 측정 증거는 이 문서와 같은 디렉터리의 `server-performance.json`에 보관한다.
- 학생/호스트 FPS·draw p95/p99, 실제 모바일/태블릿, AWS CPU/RAM/PSI/OOM, 장시간 RSS 증가, 5회 반복 경기의 성능: 이 서버 비교 범위에서는 **NOT_RUN**. 별도 브라우저 검증은 다른 결과로 보고한다. OOM은 Node process 실패로 관측되지 않았으나 OS/AWS OOM 로그를 조사한 것이 아니다.
