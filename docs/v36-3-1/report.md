# DS 배틀로얄 v36.3.1 전설 보급 안정화

## 변경 근거

GitHub main과 PR #36 병합본이 모두 [3144fc1](https://github.com/YEOMT/DSbettleroyale/commit/3144fc1ce74f3cb8ed4c5d8b586ee2c1bcb941c0)이었다. `codex/v36-3-1-legendary-stability`에서 작업했다. 로컬 합성 참가자를 사용했고 운영 서버·Pages·Firebase에 접근하거나 배포하지 않았다.

| 파일 | 변경 |
| --- | --- |
| `packages/engine/src/abilities/legends360.js` | 스킬 정의의 지속시간 300틱을 간격 60틱으로 나눈 5회에 걸쳐 총 60%를 분할한다. 각 비용은 그 순간 최대 HP의 12%다. 보호막 우회, 0 HP의 자기 비용 사망, 시간정지와 해제는 기존 경로를 따른다. |
| `packages/engine/src/combat/status.js` | 서버의 건틀렛 접촉 문맥과 `gauntlet-punch`, 또는 `shinra`와 `legendary`가 함께 확인된 경우에만 일반 공격 분류보다 먼저 이름을 선택한다. 사망 영수증의 `skill` 외에 필드를 추가하거나 재해석하지 않는다. |
| `apps/client/src/render/actor-layout.js`, `host-layout.js`, `health-feedback.js` | 한 프레임에 각 캐릭터의 표시 영역을 한 번 준비한다. 재사용하는 64 CSS px 셀에서 인접 사각형만 찾는다. 본인과 교사 초점 대상, 전설 보유자 순으로 자리를 잡고 이름은 마지막에 배치한다. |
| `apps/client/src/render/renderer.js`, `host-actors.js`, `host-canvas.js`, `legendary.js` | 두 렌더러가 같은 배치 결과를 사용한다. Pixi는 테두리의 벡터 형상을 재사용한다. 몸체 위치, 강타, 점멸, 신라천정의 예고·폭발은 기존 시계로 표시한다. 생명 종료·보급 만료·재경기 시 레이어, 배지, 모래 텍스처와 배치 캐시를 정리한다. |
| `package.json`, `package-lock.json` | 앱 버전 36.3.1. 기존 Vite 버전 주입을 사용한다. 통신 구조와 엔진 식별자 `v36.3-authority-legendary`는 그대로다. 배포는 여전히 같은 buildId가 필요하다. |
| `tests/unit/{stability3631,actor-layout3631}.test.mjs`, `tests/integration/stability3631.test.mjs`, `tests/parity/legends361.test.mjs` | 타이밍과 영수증, 레이아웃 및 수명, 실제 소켓 교체, 세 팀 모드의 같은 방 복귀를 검증한다. 기존 소스 비교는 두 HP 비용 치환을 문자열 전체로 고정하고 나머지 코드를 비교한다. |
| `tests/combat/stability3631-*.mjs` | 원본 재현, 브라우저 캡처와 결과 비교, 중첩 부하 측정·수신자·집계를 담당한다. |

밀집 시 보조 HP바는 먼저 짧게 하고, 몸체에 붙은 범위에서만 이동한다. 자리가 전혀 없으면 우선순위가 낮은 보조 바와 이름을 생략한다. 자기 HP·레벨은 항상 예약한다. 교사 화면에서 위치가 겹쳐 옮길 수 없는 레벨은 흐리게 표시한다. 이 선택은 화면 배치에만 사용한다. 레벨 표시·조준·상태·보급 아이콘이 모두 같은 위치에 몰리는 극단적 장면에서 모든 글자와 배지를 완전히 분리할 수 있다는 보장은 없다.

## 1. 권위 판정

[수정 전 영수증과 틱 기록](hp-before.json) · [수정 후 영수증과 틱 기록](hp-after.json)

외부 피해·회복이 없는 개인전에서 팔문개방을 시전한 뒤 60틱마다 기록한 현재 HP다. 마지막 열은 변신과 차감이 모두 끝난 시점이다. 성장이나 외부 피해가 있으면 마지막 HP를 고정하지 않는다.

| 순서 | 수정 전 1~5회 | 수정 후 1~5회 | 최종 HP 전 → 후 |
| --- | --- | --- | --- |
| 단독 | 352, 304, 256, 208, 160 | 352, 304, 256, 208, 160 | 160 → 160 / 400 |
| 거인화 직후 | 880, 760, 640, 520, 400 | 880, 760, 640, 520, 400 | 160 → 160 / 400 |
| 거인화 후 450틱에 시전 | 280, 160, 40, 0, 사망 | 352, 304, 256, 208, 160 | 690틱 사망 → 160 / 400 |
| 팔문개방 직후 거인화 | 952, 904, 856, 808, 760 | 880, 760, 640, 520, 400 | 304 → 160 / 400 |

거인화 479→480틱은 원래의 비율 전환 그대로다. 시전 후 59/60, 119/120, 299/300 경계를 포함해 매 틱의 생존, 최대 HP와 차감 횟수를 대조했다. TITAN 성장 중 두 번째 지불은 이전 48 대신 72였다. 시간정지·소켓 복귀로 중복 차감되지 않았고 자기 비용 사망은 한 번만 처리됐다. 48 HP에서 실제로 사망하는 규칙도 보존했다.

전설 처치의 서버 기록은 건틀렛의 `기본 공격`이 `인피니티 건틀렛`으로, 신라천정의 `공격`이 `신라천정`으로 바뀌었다. 80 HP에 건틀렛 처치 시 인정 피해 80과 1킬, 200 HP에 적중 시 89 HP 잔존을 확인했다. 신라천정은 80 HP 세 명의 체력만큼 각각 80을 기록해 3킬, 240 피해, 피해자별 사망 1회다. 원거리 평타·일반 스킬·환경 및 자기 비용 사망의 명칭은 바뀌지 않았다.

두 버전 모두 91종 콘텐츠 해시가 `a3b2ee6b89c35483b7121d235991d3e9a93e85bd629e2dd97d4c324f698b8c84`다. 콘텐츠, 전설 설정, 성장, 물리, 네트워크 및 배포 파일의 차이는 없다. 건틀렛 111/3회/7초, 존야 5초, 신라천정 100/3초, 거인화 8초·최대 HP 하한 1,000·평타 1.7배, 25초 간격·최대 4회·10~85%·12초 보유를 유지한다.

## 2. 브라우저와 측정 방법

- `tests/combat/stability3631-live.mjs`는 실제 WebSocket으로 교사, 본인, 상대의 화면을 연결한다. 6/20/30인 × 680×480, 1024×700 × 분산, 펀치 직후, 두 구체 흡인, 거인화 중첩, 만료 × 세 화면이다. 카메라와 입력은 실제 앱을 사용하고 좌표와 보급 배정은 합성 fixture에서 고정한다. 정지된 장면을 비교하는 동안 새 스냅샷이 없어서 일부 캡처에 지연 안내가 표시된다. 이 정지 캡처는 프레임 성능 자료에 포함하지 않았다.
- 4인 시험은 교사와 네 학생이 각각 브라우저에 접속한다. 첫 179틱은 fixture에서 진행하고 폭발과 자연 종료, 3.5초 승리 연출, 결과와 재경기는 서버와 클라이언트에서 처리한다. 교사와 네 학생이 수신한 `result.players`를 서버 배열과 대조하고 실제 표의 열과 셀도 비교한다. 개인 기록 등 역할에 따라 달라야 하는 표 밖의 UI는 비교 대상이 아니다.
- 팀 섬멸전·팀 킬전·점령전은 4인 같은 방에서 퀴즈와 드래프트를 거쳤다. 실제 59틱→재접속→60틱 지불과 처치, 팀 킬전과 점령전의 부활 퀴즈 및 리롤, 점령 인원 집계, 교사 종료·결과·같은 방 재경기를 확인했다. 팀별 제한 시간이 모두 소진될 때까지 기다리는 시험은 하지 않았다.
- 성능 비교는 로컬 Chrome 157, Intel Iris Xe, 1024×700, DPR 1에서 교사와 학생 각 1개 브라우저와 나머지 19/29개 WS 클라이언트를 사용한다. 한 PC의 소비자 스레드가 모든 메시지를 받아 파싱하고 현재 스냅샷을 보유한다. 가상 클라이언트의 과거 검사용 수신함만 비운다. 실제 서버는 기존 60Hz/20Hz, 안전 일시정지 조건을 유지한다.
- 두 버전 모두 기존 전설 벤치의 같은 matchId 시드, 고정 좌표, 같은 캐릭터와 공격 명령으로 진행했다. 빈 장애물과 높은 HP, 180틱에 거인 1명과 신라천정 2개, 20명은 51회, 30명은 81회의 공격 의도를 사용한다. 비교 표본은 정상 60~179틱, 중첩 180~341틱, 폭발 360~419틱, 거인화 만료 후 670~789틱이다. 조작은 테스트 전용 엔진 호출이며 네트워크 입력 검사는 별도다. [이전 v36.2 전설 없는 비교](../v36-3/perf.json)는 별도 자료이다.
- 임시 복사본에서만 타이머를 삽입한다. draw는 전체 그리기, submit은 Pixi 제출 호출 경과시간이다. submit은 GPU 단독 사용시간이 아니다. 호스트 정보의 info와 layout은 일부 중첩된다. HP와 레벨, 배지와 구체, 텍스처 미스와 캔버스 생성 횟수, 브라우저 긴 작업, 프로세스 RSS와 힙도 기록한다. stepCpu, snapshotCpu, pumpCpu와 sendCpu는 기존 서버 측 경과시간이며 CPU 전용 프로파일이 아니다. 프로세스 메모리는 로컬 테스트 서버와 수신자 스레드를 포함한다.
- 각 실행에서 측정한 백분위의 중앙값을 비교한다. A/B 한쪽이 실패하면 대응 표본에서 제외하되 실패 원자료와 집계에 포함한다. 같은 조건에서 실제 인정된 공격 수, 체력·킬·생존 결과가 동일한지 검증한다. 10% 초과 악화는 조사 대상으로 기록한다. 짧은 시험은 실제 수업, 장기간 운영, 실물 태블릿의 성능을 보장하지 않는다.

### 화면과 결과

[180개 장면과 10개 결과표의 판정 자료](screens.json) · [680×480 교사·본인·상대 전체 72장](screens-680.zip) · [전설 배치·전투 표본](sample.json)

| 백엔드와 인원 | 교사 | 본인 | 상대 |
| --- | --- | --- | --- |
| canvas 6명 | [전체](screens/canvas-6-giant-1024-0.jpg) | [자기 HP](screens/canvas-6-giant-1024-1.jpg) | [상대 시점](screens/canvas-6-giant-1024-2.jpg) |
| canvas 20명 | [전체](screens/canvas-20-giant-1024-0.jpg) | [자기 HP](screens/canvas-20-giant-1024-1.jpg) | [상대 시점](screens/canvas-20-giant-1024-2.jpg) |
| canvas 30명 | [전체](screens/canvas-30-giant-1024-0.jpg) | [자기 HP](screens/canvas-30-giant-1024-1.jpg) | [상대 시점](screens/canvas-30-giant-1024-2.jpg) |
| pixi 6명 | [전체](screens/pixi-6-giant-1024-0.jpg) | [자기 HP](screens/pixi-6-giant-1024-1.jpg) | [상대 시점](screens/pixi-6-giant-1024-2.jpg) |
| pixi 20명 | [전체](screens/pixi-20-giant-1024-0.jpg) | [자기 HP](screens/pixi-20-giant-1024-1.jpg) | [상대 시점](screens/pixi-20-giant-1024-2.jpg) |
| pixi 30명 | [전체](screens/pixi-30-giant-1024-0.jpg) | [자기 HP](screens/pixi-30-giant-1024-1.jpg) | [상대 시점](screens/pixi-30-giant-1024-2.jpg) |

[Canvas 결과 교사](screens/canvas-4-results-0.jpg) · [Canvas 결과 학생](screens/canvas-4-results-1.jpg) · [Pixi 결과 교사](screens/pixi-4-results-0.jpg) · [Pixi 결과 학생](screens/pixi-4-results-1.jpg)

- 두 백엔드 모두 예약된 HP·레벨·배지와 표시한 이름 사이에서 검사한 충돌 0건. 화면 사각형의 교차 검사이며 모든 픽셀이나 모든 시야에서의 무중첩을 뜻하지 않는다. 30명이 거인화 주변에 겹친 1024×700 장면에서 교사 HP바는 Canvas 3개, Pixi 5개였다. 본인/상대 화면은 28/27개였다. 교사/본인/상대 순으로 이름은 0/2/1개, 전설 배지는 4개씩이었다. 극단적 밀집 시 교사가 30명의 HP를 동시에 읽을 수는 없다. 구석의 글자가 화면 가장자리에 걸리거나 보조 HP바가 타인의 몸체에 걸릴 수 있다.
- 6명 같은 방 4경기에서 신라천정 구체가 만료된 뒤와 재경기 로비에서 남은 관련 객체·캐시는 0개였다. 20/30인 고정 장면은 별도의 단일 경기다. 4인 자연 종료의 교사와 학생 4명은 이름, 팀, 캐릭터, 레벨, 순위, 처치, 사망, 준 피해, 받은 피해, 생존 시간의 모든 셀이 일치했다.

## 3. 로컬 성능 측정

### 진단과 변경

[초기 시도 목록](attempts.json) · [진단별 보고서 및 프레임 원자료](preliminary.json.gz)

가상 학생이 쌓아 둔 옛 메시지를 정상적으로 소비하지 않던 초기 시험에서 같은 프로세스의 사용 힙이 73.8→259 MB로 늘고 483틱에서 보호 정지가 발생했다. 시험 종료 때 임시 파일 삭제도 EPERM으로 실패했다. 이후 보관함을 비우면서 모든 메시지를 파싱하고 최신 상태를 유지했다. 최종 비교에서는 수신을 별도 Worker로 분리했다. 실제 서버와 게임 클라이언트의 네트워크 코드는 수정하지 않았다.

초기 Pixi high 학생 화면에서 프레임당 평균 16.08ms 중 Pixi 제출이 12.39ms, 신라천정 구체 그리기는 0.23ms였다. 움직일 때마다 같은 몸체 테두리를 다시 만드는 경로를 분리했다. 학생 쪽 테두리만 재사용했을 때 학생 draw 7.00ms, 제출 4.35ms, 변경하지 않았던 교사 제출은 6.28→6.20ms였다. 이후 교사에도 적용했다. 크기·색·스타일이 달라지면 형상을 갱신한다. 단발 측정이라 절감 폭의 재현성은 별도로 확인해야 한다. 구체·모래 연출은 기존 캐시를 재사용하고 만료 시 정리했다.

초기 시험 중 `paired`의 두 후보는 모듈 구문 오류로 실패해 수정했다. `final`의 30인 후보는 260틱에 과부하로 중단됐다. 당시 step 최대 82.22ms, snapshot 117.73ms, 송신 125.60ms, pump 349.48ms였다. 20인 후보는 중간에 중단돼 결과가 없다. Worker 분리 후에도 `worker`의 high 원본과 balanced 후보가 정지했다. `measure`의 low와 balanced는 양쪽 모두 중단됐다.

다음 표는 `measure`에서 유일하게 양쪽이 모두 완료한 30인 Pixi high 한 쌍이다. 같은 전설 조합, 같은 81회 평타와 전투 결과를 대조했다. 반복 표본과 합산하지 않았다.

| 거인 1 + 구체 2 중첩 | 36.3.0 | 36.3.1 | 변화 |
| --- | ---: | ---: | ---: |
| 교사 프레임 간격 p95 | 33.30 | 20.80 | −37.5% |
| 학생 프레임 간격 p99 | 51.50 | 41.60 | −19.2% |
| 교사 draw 평균 | 10.33 | 8.66 | −16.2% |
| 학생 draw 평균 | 17.10 | 7.46 | −56.4% |
| step p95 | 8.63 | 10.39 | +20.4% |
| snapshot p95 | 22.62 | 15.09 | −33.3% |
| pump p95 | 47.62 | 41.32 | −13.2% |
| WS 구간 송신량, 바이트 | 72,970,049 | 69,216,439 | −5.1% |

교사 p99도 18.7% 증가했다. 시간은 ms 단위다. 교사 p95 25ms와 학생 p99 45ms를 이 표본에서만 충족했다. 한 쌍의 값으로 안정적인 목표 달성을 주장하지 않는다.

### 로컬 독립 5회씩 · FAIL

[실행별 상태](local/runs.json) · [전 구간 수집값](local/samples.json.gz) · [대응표](local/comparison.json)

| 환경 | 원본 중지 틱 | 수정판 중지 틱 | 양쪽 완주 쌍 |
| --- | --- | --- | ---: |
| Canvas low 20 | 116, 205, 109, 89, 245 | 25, 100, 30, 54, 398 | 0/5 |
| Pixi balanced 20 | 25, 43, 198, 10, 226 | 72, 30, 29, 20, 120 | 0/5 |
| Pixi high 30 | 15, 5, 30, 95, 5 | 25, 187, 16, 5, 35 | 0/5 |

양쪽 각 15회 과부하. 30회 중 24회는 전설을 켜는 180틱 전부터 중단됐다. 중지 시점에 지정된 인원 수가 모두 연결돼 있었고 브라우저 예외 기록은 없었다. 최대 부채는 2,081.7ms였다. 동시 실행 중인 다른 브라우저 및 Node 작업이 관측됐고 이 PC의 가용 메모리는 한때 약 816MiB였다. 공용 PC의 자원 경합과 서버 비용을 이 결과만으로 분리할 수 없다. 이 30건은 모두 실패로 집계했다. 각 조건별로 전용 실행기를 배정해 다음 비교를 별도로 실시했다.

### 로컬 하드웨어 별도 재측정 · PARTIAL

[재측정 실행](recheck/runs.json) · [집계와 10% 초과 목록](recheck/comparison.json) · [프레임](recheck/samples.json.gz)

다른 작업이 줄어 가용 RAM 약 5.6GiB가 관측됐을 때 같은 Chrome으로 초기 배치 구현의 5쌍을 다시 실행했다. 렌더러·게임의 복사본을 첫 실행에서 고정했다. 원본 5건, 후보 6건 과부하로 총 19/30회가 완주했다.

| 구간 | 완주 쌍 | 교사 간격 p95 | 학생 간격 p99 | 교사 draw 평균 | 학생 draw 평균 | step p95 | snapshot p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Canvas low 20 중첩 | 4/5 | 22.80→22.20 | 32.45→30.75 | 2.97→2.57 | 2.30→2.18 | 3.79→3.46 | 6.62→6.33 |
| Pixi balanced 20 중첩 | 2/5 | 17.60→32.55 | 42.60→55.35 | 7.77→7.54 | 11.32→6.44 | 6.23→8.48 | 11.41→9.98 |
| Pixi high 30 중첩 | 0/5 | — | — | — | — | — | — |

balanced의 완주 두 쌍에서도 pump p95가 16.58→50.17ms로 203% 늘었다. 폭발 구간 step, snapshot, 송신과 간격도 악화됐다. 예를 들어 high 후보 첫 두 회는 326틱, 322틱에 정지했다. 그 직전 step 최대 약 130ms, snapshot 120~123ms, 송신 106~133ms로 여러 단계가 함께 급등했다. 이 비교는 후보의 악화 가능성을 배제하지 못하며 서버 자체 결함이나 전설 렌더링 단일 원인으로 분류하지 않았다. PC와 실행기를 합쳐 평균내지 않았다.

### 독립 실행기 1차 · 화면 일부 FAIL, 서버 판정 PASS

[GitHub 실행 49056250910](https://github.com/YEOMT/DSbettleroyale/actions/runs/49056250910) · [개별 보고서](runner/runs.json) · [프레임과 측정값](runner/samples.json.gz) · [완주 쌍 비교](runner/comparison.json) · [서버 구간만 별도 비교](server.json)

`e56e1cb`에서 세 조합을 각각 별도 Ubuntu 24.04 실행기에 배정했다. 한 조합 안에서는 같은 실행기에서 원본과 후보를 번갈아 5회씩 실행했다. Chromium의 브라우저 합성까지 ANGLE SwiftShader로 처리했다. 이는 Intel GPU 측정과 별도 환경이다.

모든 30회가 과부하·재접속·브라우저 예외 없이 795틱까지 진행했다. 15쌍 모두 실제 공격 횟수와 789틱의 HP, 킬, 생존 배열을 대조했다. 아래는 거인화와 구체가 겹친 구간의 서버 데이터다. 화면 검사 실패를 서버 수치로 대체하지 않는다. RSS는 측정 구간 중 매 60틱에 수집한 값의 최대치에 대한 실행 중앙값이다.

| 환경 | step p95 | snapshot p95 | pump p95 | 송신 p95 | WS MB | RSS MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| low 20 | 2.32→2.09 | 3.64→3.28 | 2.63→2.74 | 0.48→0.52 | 34.05→34.09 | 354→356 |
| balanced 20 | 3.74→3.38 | 7.88→6.35 | 6.26→5.61 | 1.19→1.06 | 33.98→34.05 | 358→357 |
| high 30 | 4.40→3.48 | 7.42→6.09 | 6.01→5.91 | 1.87→1.90 | 73.30→73.31 | 374→384 |

- Canvas low 5/5쌍. CPU 렌더러에서 교사 p95 231.5→206.2ms, 학생 p99 258.3→206.1ms, 교사 draw 평균 2.64→2.51ms. 학생 draw 평균 2.72→3.14ms(+15.5%), p95 5.0→6.2ms(+24%). 폭발 구간 교사 draw p95 +33.3%. 학생 레이아웃이 중첩 시 평균 0.456ms로 새로 측정됐다. 그때 캔버스 생성도 프레임당 0.65→1.05개였다. 생성 대상 전부를 이름표로 단정할 수는 없다.
- Pixi balanced 10회 모두, high 원본 5회와 후보 3회는 짧은 구간의 프레임 수 검사에 실패했다. 양쪽이 함께 성공한 쌍은 0/5씩이다. 예를 들어 첫 high 원본은 349틱 이후 다음 프레임이 450틱이었고 간격은 약 1,682ms였다. 해당 구간 draw 자체는 10ms와 7ms였다. 브라우저 호출 사이 지연을 서버 정지로 볼 근거가 없다. 첫 구현은 한 화면의 검사가 먼저 실패하면 상대 화면 기록이 일부 빠졌다. 2차에서는 양쪽을 모두 수집한 뒤 하나라도 실패하면 그대로 실패한다.

### 배치 비용 보완

학생 HP·이름·레벨 경계의 반복 할당을 줄이고 64px 셀의 최대 인덱스를 4,096개로 제한했다. 해시가 일치해도 실제 사각형이 닿아야 겹침으로 본다. 화면·생명 변경 때 키와 텍스처 참조를 지운다. 독립 계산 표본에서 기존 배치와 새 배치의 좌표·표시 여부를 100프레임씩 대조했다. 움직이는 대상 한 명을 포함한 학생 화면 1,200프레임을 2회 예열 후 7회씩 순서를 바꿔 잰 중앙값은 20인 56.36→53.18µs, 30인 94.41→65.80µs였다. 브라우저의 전체 그리기나 FPS 수치와는 구별한다. [측정값](layout-us.json). 변경 후 슬롯 재사용, 다른 생명과 먼 좌표가 같은 셀에 들어가는 조건을 포함한 8건 모두 PASS(0.42초).

## 4. 최종 게임 코드의 성능 검증

[8b2c093 최종 게임 코드](https://github.com/YEOMT/DSbettleroyale/commit/8b2c093e79682d51b139205788944d00d8869f19) · [실행 1](https://github.com/YEOMT/DSbettleroyale/actions/runs/49057734146/attempts/1) · [실행 2](https://github.com/YEOMT/DSbettleroyale/actions/runs/49057734146/attempts/2)

1차 환경의 전체 브라우저 ANGLE 강제를 해제하고 기존 combat 하네스 기본값인 Playwright Chromium headless shell로 검사했다. 양쪽 모두 같은 브라우저·GL 기기, 1024×700, DPR 1과 지정 렌더러를 검사했다. Pixi는 WebGL SwiftShader이며 그래픽 프리셋, 프레임 정책, 시뮬레이션과 1초 폭발 구간의 두 프레임 이상 요건을 그대로 적용했다. 1차의 브라우저 합성 경로와 달라 두 환경 간 절대 시간을 코드 개선의 증거로 쓰지 않았다. 10% 초과 변화를 재검증할 목적으로 동일 코드와 실행 환경에서 5쌍을 한 번 더 수집했다.

[실행 1 기록](shell/runs.json) · [집계](shell/comparison.json) · [원자료](shell/samples.json.gz) · [실행 2 기록](repeat/runs.json) · [집계](repeat/comparison.json) · [원자료](repeat/samples.json.gz) · [화면 구간별 진단](frames.json) · [서버 진단](server.json)

아래 수치는 중첩 구간으로 한정한 진단이다. 완주 열은 **양쪽 모든 구간**에서 원래 검사를 통과한 쌍만 센다. 중첩 측정이 있어도 폭발 표본 부족은 실패다. 한 구간에 3~9프레임밖에 없는 소프트웨어 GPU에서는 p95와 p99가 같아질 수 있으므로 실제 기기의 백분위로 해석할 수 없다.

| 실행·품질 | 완주 | 교사 간격 p95 | 학생 간격 p99 | 교사 draw 평균 | 학생 draw 평균 | step p95 | snapshot p95 | WS MB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 low 20 | 5/5 | 18.00→17.90 | 33.40→32.40 | 1.38→1.23 | 1.00→0.99 | 1.35→1.53 | 2.05→2.11 | 34.05→34.05 |
| 1 balanced 20 | 5/5 | 387.30→400.60 | 428.50→449.30 | 15.26→17.03 | 20.29→11.60 | 1.95→2.89 | 4.31→3.23 | 33.97→34.09 |
| 1 high 30 | 0/5 | 683.20→662.10 | 791.60→694.90 | 37.00→32.00 | 38.05→22.28 | 4.68→5.04 | 10.01→9.54 | 73.30→73.30 |
| 2 low 20 | 5/5 | 17.10→17.60 | 19.60→23.10 | 1.42→1.32 | 1.01→1.01 | 1.48→1.39 | 1.93→2.38 | 34.06→34.05 |
| 2 balanced 20 | 5/5 | 377.00→454.80 | 381.30→395.00 | 16.53→14.32 | 17.12→12.24 | 2.37→2.04 | 3.97→4.58 | 34.07→34.09 |
| 2 high 30 | 0/5 | 858.40→784.90 | 773.40→815.60 | 68.47→35.92 | 46.30→31.17 | 6.82→6.68 | 11.65→11.62 | 73.36→73.34 |
| PC high 30 | 0/5 | — | — | — | — | — | — | — |

- 비교를 두 번 실행하고 각 쌍의 원본과 후보에 같은 실행기를 사용했다. 60회 모두 지정 인원 연결, 과부하·재접속·페이지 예외 0, 795틱 도달, 각 쌍의 스킬·공격 의도와 인정 평타 수, HP·킬·생존 배열 일치. low/balanced 40회 전부 완료, high는 20회 중 후보 1회만 전체 완료했다. 나머지 19회는 짧은 구간의 프레임이 2개보다 적어 FAIL이다. 20인 실제 학급 성능을 보장하지 않는다.
- Pixi high 학생의 전체 draw 평균은 각각 41.4%, 32.7% 줄고 Pixi 제출 호출도 28.57→13.04ms, 29.77→18.73ms로 줄었다. 교사 draw도 두 번 줄었다. 하지만 완전한 폭발 표본이 없고 학생 프레임 간격은 2차에 오히려 5.5% 악화했다. 교사 25ms, 학생 45ms 목표는 이 환경에서 모두 미달이다. GPU 처리와 합성 대기, 운영체제 스케줄링은 분리하지 못했다.
- 20인 balanced 학생 draw는 42.8%와 28.5% 줄었지만 교사 draw는 +11.7%, −13.4%로 방향이 달랐고 교사 간격은 +3.4%, +20.6%였다. 학생 레이아웃의 추가 비용은 0.37/0.31ms였다. low 학생 draw의 앞선 +15.5%는 수정과 실행 환경 변경 뒤 두 번 모두 재현되지 않았다. low의 학생 p99는 두 번째에 +17.9% 증가했다. 신규 캔버스 생성이 중첩 순간에 남아 있다. 브라우저 내 모든 캔버스의 출처를 개별 귀속하지 못했다.
- 20인 balanced step p95 +48.3%는 같은 조건 재검사에서 −14.0%, snapshot은 −24.9%에서 +15.6%가 됐다. low의 두 번째 snapshot도 +23.3%였다. 30인 high의 RSS 표본 중앙값은 382→387MiB와 380→398MiB, 사용 힙은 89→85MiB와 81→109MiB였다. 힙은 GC 경계에 민감한 60틱 간격 표본이며 단조 증가나 누수로 단정하지 않았다. 서버 코드 중 변경된 두 경로는 해당 시험의 캐릭터와 비살상 장면에서 발동하지 않았다. 전체 구간의 10% 넘는 변화는 각 집계의 risks 및 server.json, frames.json에 보존했다. 서버 작업이 빨라졌다고 확정하지 않는다.
- [Intel GPU 최종 재검사](native/runs.json) · [실패 프레임 원자료](native/samples.json.gz) · [대응 집계](native/comparison.json). 원본 정지 틱 214, 275, 86, 232, 228 및 수정판 208, 215, 204, 215, 201. 10회 모두 30명이 연결된 채 과부하로 멈췄다. 최고 debt는 원본 1,113ms, 후보 945ms였다. 실제 GPU에서 5쌍의 개선 목표는 검증 불가다. 초기 한 쌍의 양호한 수치로 이 실패를 대체하지 않았다.

## 5. 회귀 및 빌드

[실제 수정 파일](https://github.com/YEOMT/DSbettleroyale/pull/37/files) · [코드 커밋](https://github.com/YEOMT/DSbettleroyale/commit/d1d5731b6aba04ae95282b29932552f04609776d) · [기준 후보](https://github.com/YEOMT/DSbettleroyale/actions/runs/49044324218)

| 판정 | 범위와 실행 근거 |
| --- | --- |
| FAIL → PASS | 새 판정 13건을 원본에서 실행했을 때 8건 통과, 거인화 경계 두 순서·성장·전설 처치명 두 건 실패. 수정판은 13건과 변경 경계 parity 2건 전부 통과, 3.20초. |
| FAIL → PASS | 레이아웃 초안은 이름과 레벨 사이 간격이 좁아 단독 표시 조건 6건 실패. 간격과 우선순위를 수정하고 7/7 통과, 0.47초. |
| PASS | `node tools/ci/plan.mjs origin/main` 및 콘텐츠·경계 검사. 단위/roster10/parity 분리 실행 696/696, 135.49초. 별도 실행한 legends361과 releaseops는 중복 집계하지 않았다. 91종 실제 평타, 91종 QUICK, 레벨 6·5회 선택, 왕귀·TITAN·GIANT·WIDE, 전설 수명·상한·시간정지·시야, 일반 공격 판정 포함. |
| PASS | `node --test tests/integration/stability3631.test.mjs` 15.91초. 별도 과부하 일시정지·느린 수신자·snapshot 전송 3건 통과. |
| TIMEOUT | Windows `node tools/ci/quick.mjs`의 300초 제한에 도달했다. 80/150ms 지연·지터 시험은 여기서 실패하고 통합 묶음에서도 SNAPSHOT 대기 중 실패했다. 같은 시험 단독 실행은 원본 11.01초, 수정판 11.04초 PASS였다. 단독 통과로 전체 로컬 Quick을 성공 처리하지 않았다. |
| PASS | `node tools/build.mjs` 초기 Vite 빌드 22.07초, 최종 양쪽 빌드 14.72초. 500 kB 이상 청크 경고가 있었다. 로컬 client/server 지문은 모두 `v33-b641e15d01c596a1`, protocolVersion 33, sourceHash `b641e15d01c596a12f58ab0e3f06ee53d2d5e3b62806969e5f8baa12d3fe1173`. 이 값은 운영 SHA가 아니다. |
| PASS | `node tests/combat/legendary363-sample.mjs`와 `legendary363-live.mjs` [Canvas 15장면](controls-canvas.json) 141초, [Pixi 15장면](controls-pixi.json) 103초. F, 터치, 다중 포인터, 취소·이중 사용 방지, 가려진 상태·복귀·만료 확인. |
| PASS | `stability3631-live.mjs` SOLO·결과·재경기 캡처 8세트. 4인 Canvas 33초와 Pixi 85초. 레이아웃 최적화 후 6/20/30인 Canvas 40.4/22.1/23.2초, Pixi 39.3/22.4/28.6초. |
| NOT_RUN | 실물 Android·iOS 기기, 실제 학급, AWS 장시간 부하, 운영 반영과 복구. |

### CI 이력

- [최초 CI](https://github.com/YEOMT/DSbettleroyale/actions/runs/49054989740) Quick과 Targeted 및 전투 8개 작업 PASS. 두 작업과 required-checks FAIL. [격리 시험](https://github.com/YEOMT/DSbettleroyale/actions/runs/49054989740/job/150894684018)은 v36.3.0 후보 3144fc1, 이미지·버전·Origin·로비·평타·스킬·복귀까지 통과했다. 새 epoch 2에서 FULL_STATE 수신, 12,066ms에 정지 입력, 12,077ms에 A 키가 관측됐지만 이후 배치 수가 25에 멈춰 좌표가 바뀌지 않았다. resumeMove의 AUTHORITATIVE_STATE_TIMEOUT이다. 브라우저 오류와 OOM은 없었다. 원인은 미확정이다.
- [터치 검사](https://github.com/YEOMT/DSbettleroyale/actions/runs/49054989740/job/150894684108)의 Chromium은 통과했다. WebKit에서 Target crashed와 WebSocket ECONNRESET이 함께 기록돼 탭 종료 시점의 원인은 확인하지 못했다. [v35.7 balanced 20](https://github.com/YEOMT/DSbettleroyale/actions/runs/49054989276), [v35.9 identity balanced 두 묶음](https://github.com/YEOMT/DSbettleroyale/actions/runs/49054989555)은 각각 과거 기준판 실패, 후보 통과로 비교 전체는 FAIL이다. [v35.5](https://github.com/YEOMT/DSbettleroyale/actions/runs/49054989306), [v35.9 성능](https://github.com/YEOMT/DSbettleroyale/actions/runs/49054989459)은 PASS다.

- [두 번째 CI](https://github.com/YEOMT/DSbettleroyale/actions/runs/49056253658)는 Quick, Targeted, 격리 검사와 실패 주입, Canvas 터치를 포함해 11작업 통과. [Pixi 터치](https://github.com/YEOMT/DSbettleroyale/actions/runs/49056253658/job/150898397043)에서 화면 크기 변경 후 70ms에 제스처가 1개 남아 FAIL이었다. 동시 세 포인터와 취소는 정상이었고 눌림 프레임 비용은 140.7ms였다. resize 이벤트 지연 가능성이 있지만 원인을 확정하지 못했다. 기존 관측 시간과 0개 요구를 유지했다. [v35.7](https://github.com/YEOMT/DSbettleroyale/actions/runs/49056253808)과 [v35.9 identity](https://github.com/YEOMT/DSbettleroyale/actions/runs/49056253676)의 실패한 네 비교는 모두 과거 기준판 FAIL, 후보 PASS다.

- [최종 게임 코드 CI](https://github.com/YEOMT/DSbettleroyale/actions/runs/49057738905)는 [required-checks](https://github.com/YEOMT/DSbettleroyale/actions/runs/49057738905/job/150905326592) 포함 13개 PASS. 변경 범위 선택으로 characters·roster10 두 작업은 SKIPPED다. [v35.5](https://github.com/YEOMT/DSbettleroyale/actions/runs/49057739000), [v35.9 성능](https://github.com/YEOMT/DSbettleroyale/actions/runs/49057739011) PASS. [v35.7 balanced 20](https://github.com/YEOMT/DSbettleroyale/actions/runs/49057738923) 및 [v35.9 identity balanced 첫째·둘째](https://github.com/YEOMT/DSbettleroyale/actions/runs/49057739012)는 과거 기준판(각각 9b2d45f, b2cc565) FAIL, 후보 PASS. 비교 작업 자체는 FAIL이다. 경로 선택으로 Evolution과 v36.2 별도 작업은 SKIPPED다. 증빙 추가 후 최신 상태는 [PR #37 검사](https://github.com/YEOMT/DSbettleroyale/pull/37/checks)와 PR 본문에 남긴다.

## 6. 출시 판단

**정식 배포 보류.** 팔문개방, 전설 처치명과 결과 정합성은 PASS다. 30인 과부하 0회와 안정적인 프레임 목표를 입증하지 못했다. 전투 처리, 공격 정보와 화질 또는 보호 기준을 낮춰 수치를 맞추지 않았다. 다음 검증의 우선순위는 서버와 실제 GPU 브라우저를 별도 장치로 분리하고 같은 시드로 30인 폭발 구간의 서버 부채, 합성 대기, 프레임 수를 동시에 관찰하는 것이다. 운영 서버에서 시험하지 않는다.

### 재현

Node 24와 저장소에 고정된 Playwright를 사용한다. 모든 출력은 합성 방 대상이다. 원본 소스 폴더를 저장소 안의 새 디렉터리에 풀면 상위 node_modules를 공유할 수 있다. 아래는 POSIX 셸 예다.

```sh
git archive -o base.tar 3144fc1ce74f3cb8ed4c5d8b586ee2c1bcb941c0 apps packages tests tools package.json package-lock.json
mkdir -p artifacts/compare/base
tar -xf base.tar -C artifacts/compare/base
node tools/ci/plan.mjs origin/main
node tools/ci/quick.mjs
node --test --test-concurrency=2 tests/unit/*.test.mjs tests/roster10/*.test.mjs
node --test tests/parity/legends361.test.mjs tests/integration/stability3631.test.mjs
node tools/build.mjs
node tests/combat/legendary363-sample.mjs
for renderer in canvas pixi; do
  node tests/combat/legendary363-live.mjs "$renderer"
  for n in 4 6 20 30; do
    node tests/combat/stability3631-live.mjs "$renderer" "$n"
  done
done
```

중첩 시험의 정확한 호출과 실행 순서는 [워크플로](../../.github/workflows/legendary3631.yml)를 따른다. 이전 결과 폴더를 재사용하지 않는다. Windows 실측의 채널은 `PLAYWRIGHT_CHANNEL=chrome`, `BROWSER_SOFTWARE_GL=0`이다. `runs.json`의 키는 회차·품질·버전이고 `comparison.json`의 배열은 원본, 후보, 변화율(%)이다. 대응 데이터가 없으면 null이다. `samples.json.gz`를 풀면 같은 키의 서버 표본과 브라우저 프레임을 확인할 수 있다. 실패 기록은 중단 시점까지다.
