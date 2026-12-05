# v36.0.1 LEGENDS POLISH

기준 main `8587101656a435c061d921ac5a034fb611f02c9f`와 PR #32의 MERGED 상태를 확인했다. 기존 작업 브랜치를 보존하고 `codex/v36-0-1-legends-polish`에서 작업했다. 게임 운영 서버·Pages·Firebase·Secrets는 변경하지 않았다.

## 변경

- 수동 시간으로 진행하는 all77 fixture의 자동 입력 생산자를 분리했다. 정확한 match/life/connection/seq의 수신과 실제 적용을 모두 확인한다. 실제 게임의 입력 프로토콜은 변경하지 않았다. [원인과 원본 실패](ci.md).
- 게렌 회전은 확인된 서버 진행 범위 안에서 렌더 시간으로 보간하며 종료·기절·사망·시간정지 때 정리한다.
- 키라 표식·3→2→1·기폭 버튼과 실제 증강 반경의 이동 경고 원, 니카의 권위 충전 폭·거리·발사 복귀, 실제 콤보·보라탄 표시를 기존 Canvas/Pixi 경로에서 보강한다.
- 기폭 버튼은 활성 폭탄·표식에만 표시하며 폭발·사망·결과·재경기에서 정리한다. 패치 버전 표시를 `v36.0.1`까지 보이게 한다.
- P2는 기존 도형을 사용하는 시간정지 시전자 외곽선·남은 시간, 확정 채널 pulse, 초신성 단일 짧은 대시 선과 팔문 초록색 대비를 보강한다. 실제 HP 지불 시점의 새 전송 정보를 요구하는 팔문 HP pulse와 초신성 추가 파동 연출은 제외한다.

## 허용 수치 조정

다이너마이트는 기존 비행 42틱(0.7초) 뒤 착지 42틱을 추가하여 총84틱(1.4초)에 자동 폭발한다. 탄산 폭탄은 직접 적·벽 충돌 시 기존 즉시 폭발하며, 무충돌 종점에만30틱(0.5초)을 추가한다. 기본45틱 비행에서는 총75틱(1.25초)이다. [조작 증거·원본 실패·수치](bombs.md). 그 외 91종 전체 mechanics·실제 actor profiles·글로벌 수치는 기준 해시와 일치한다. 기존 전투 golden을 재생성하지 않았다.

## 실행 결과

구현과 집중 검사를 제출하지만 **20인 대표 경기 FAIL로 출시 준비 완료를 선언하지 않는다.** 최종 커밋의 원격 CI 결과는 PR #33에 별도로 기록한다.

| 검사 | 상태 | 실제 범위 |
| --- | --- | --- |
| held 입력 원인 real-WS 재현 | PASS | 정확한 seq100 수신 후 자동 seq102가 교체, 분리 후110/120 정확 적용; 7.27초 |
| 기폭 HUD·기존 Controls | PASS | 13개, 1.437초 |
| 시각 순수 함수 | PASS | 기존 포함12개, 0.304초 |
| 원본 실패 Canvas/Pixi 4-ID shard | PASS | Canvas21.762초 / Pixi21.255초, 각4종·84개 exact lease 실제 적용 |
| 폭탄·기존 전투 단위 | PASS | 67개1.49초, 키라 실제 EXPANSION 별도1개0.45초 |
| 실제 기폭 조작 전후 | PARTIAL | 최종 두 폭탄 실제 재입력·단일 폭발 PASS18.56초. Soda 종점 이후 확인; 다이너마이트는 실제 터치 간격633ms로 착지 이후 조작은 브라우저 미검증. 실패 기록 보존 |
| Canvas/Pixi 교사1·학생2 + 결과/재경기 | PASS | Canvas 3+1+1 집중 실행, Pixi 같은 방5경기64.771초. 실제 PNG에서 찾은 숫자 가림을 수정 후 Kira-only21.393초·3화면 픽셀149/148/151 확인. 첫 fixture FAIL과 화면 PARTIAL은 [상세](visual.md)에 보존 |
| 로컬 Quick | PASS | 8+599=607개, 총298.538초. 기존300초 한도 유지 |
| 배포용 client/server 쌍 빌드 | PASS | Vite6.65초, 동일 buildId `v33-70431b81414a2edf`; 최종 sourceHash70431b…와 일치 |
| 초기 PR 필수 CI | PASS | [47472151782](https://github.com/YEOMT/DSbettleroyale/actions/runs/47472151782), f9af40e9 기준17PASS·1scopeSKIPPED, required-checks PASS. 마지막 표시 수정의 최종 CI는 별도 확인 |
| 20인 합성 대표 경기 | **FAIL** | 배포용 서버·클라이언트, Pixi balanced 3화면, 정확히1회25.718초. 연결20명 유지, 전투1.317초에 overload1·safe pause. 두 번째 학생 skill0, 15초 부하/Results/Rematch 미도달 |
| 실물 학생 기기·교실·AWS 부하 | NOT_RUN | 이 작업 범위에서 실행하지 않음 |
| 신규 30인·605초·전체 화질 행렬 | NOT_RUN | 최소 집중 범위 유지 |

## 남은 위험

20인 실패의 직접 관측은 simulation debt415.60ms와 과부하 일시정지다. 스냅샷/송신 경과시간 p95는32.56/34.83ms, event-loop p99/max83.30/387.45ms였다. 전송 큐·버퍼는0, 활성 투사체1/장판0, 브라우저 오류0이며 메모리 누적이나 대량 이펙트가 원인이라고 단정할 근거는 없다. 같은 PC의 서버·3개 브라우저 자원 경합을 배제하지 못했고, 이번 짧은 단일 실행으로 회귀 원인이나 AWS 성능을 확정하지 않는다. 입력 카운터0을 독립적인 입력 누락 버그로 확정하지 않는다. 보호 기준을 낮추거나 성공까지 반복하지 않았다.

서버 RSS84.59MiB·heap21.60MiB. 호스트/학생1/학생2 frame gap p95/p99는17.5/70.4,33.9/83.5,33.8/112.2ms였다. 프로세스 시작·빌드 대기를 포함한25.23초의 CPU총1,781ms는 정상 전투 CPU율이 아니다. 계획한15초 측정 구간 미도달로 성능 보존·개선은 **NOT_VERIFIED**다. [정확한 측정 요약](performance20.json).

v36.0의 기준·후보 30인 과부하 FAIL과 20인 성능 PARTIAL 기록은 [기존 보고서](../v36-0/report.md)에 그대로 남긴다. 이 폴리싱으로 해당 위험이나 실물 태블릿 성능이 해결됐다고 주장하지 않는다. 로컬 Edge와 GitHub Linux/SwiftShader 결과도 구분한다. 다음 성능 조치는 이 초기 과부하 증거를 기준으로 서버/브라우저를 분리한 원인 검증이며, 이번 PR에서 추가 부하 시험이나 운영 변경은 하지 않았다.

```powershell
node tools/ci/plan.mjs origin/main
node tools/ci/quick.mjs
node tools/build.mjs
$env:PLAYWRIGHT_CHANNEL='msedge'
$env:LOAD_BUILT='1'; $env:CLASSROOM_BUNDLE='1'
$env:LEGENDS_PERF_FOCUS='emoji-039,emoji-072,emoji-113,emoji-155,emoji-156,emoji-042,emoji-070,emoji-094,emoji-152,emoji-154,emoji-157,emoji-158'
node tests/combat/legends360-performance.mjs v361 20
```
