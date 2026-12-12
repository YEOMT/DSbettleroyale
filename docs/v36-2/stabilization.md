# v36.2 병합 전 집중 안정화

2026-12-12 · [PR #35 최신 HEAD·측정표 및 최종 판정](https://github.com/YEOMT/DSbettleroyale/pull/35) · [현재 검사](https://github.com/YEOMT/DSbettleroyale/pull/35/checks) · [Actions 실행 이력](https://github.com/YEOMT/DSbettleroyale/actions?query=branch%3Acodex%2Fv36-2-field-gauntlet)

기준 main `2d55aafba81cda39a935af72e8ce279b14e55ec3`, 초기 PR `8b3f95796509ab4656c38c9235a51d824cccc88f`, 수정 코드 `a57fbb15acc8cd3f9c889fbeb1d0f2b2a6afbb36`. [기존 보고서](report.md)는 그대로 두었다. 이 문서 자체를 포함한 커밋의 SHA와 원격 실행 결과는 동일 PR 본문 상단의 **집중 안정화** 표에 연결한다. 전체 브라우저 통과를 로컬 단일 장면이나 합성 부하 시험으로 대체하지 않는다.

## 변경 전 실패 13건

[기본 CI](https://github.com/YEOMT/DSbettleroyale/actions/runs/48970694501)와 [v35.5](https://github.com/YEOMT/DSbettleroyale/actions/runs/48970694542)는 성공했다. 아래 열은 **수정 전** 기록이다. [v35.7](https://github.com/YEOMT/DSbettleroyale/actions/runs/48970694499) 17/19, [v35.9](https://github.com/YEOMT/DSbettleroyale/actions/runs/48970694494) Canvas 9/9, Pixi 1/9. [성능 비교](https://github.com/YEOMT/DSbettleroyale/actions/runs/48970694536)는 측정 전 중단됐다.

|작업|장면과 실패 지점|분류|
|---|---|---|
|357 Pixi balanced|핵주먹 MISS 상대 자세 표본 0|FAIL, 첫 프레임 시각 미확정|
|357 Pixi high|핵주먹 벽 반동 상대 첫 표본 +667.3ms|FAIL, 렌더 지연|
|359 Pixi low first|검성 평타 공격자|FAIL, 접촉 그리기 지연|
|low second|헤드슈터 스킬 공격자|FAIL, 보간 대기 후 만료|
|balanced first|영혼 검사 스킬 공격자·호스트|FAIL, 보간 대기 후 만료|
|balanced second|불도저 스킬 공격자·호스트|FAIL, 보간 대기 후 만료|
|balanced third|마이클 잭슨 평타 공격자|FAIL, 첫 프레임 지연|
|high first|영혼 검사 스킬 상대|FAIL, 보간 대기 후 만료|
|high second|불도저 스킬 공격자·호스트|FAIL, 첫 프레임 지연 및 보간 대기|
|high third|요요 마스터 평타 상대|FAIL, 첫 프레임 지연|
|성능 Canvas low 20|86종과 91종 contentHash 불일치|INFRA_FAILURE, 수치 없음|
|성능 Pixi balanced 20|동일|INFRA_FAILURE, 수치 없음|
|성능 Pixi high 30|동일|INFRA_FAILURE, 수치 없음|

## 수정과 검증

### 0316a9a 원격 검증과 후속 수정

**[20·30인 수치 및 6개 비교표](stabilization-measurements.md)**. [CI](https://github.com/YEOMT/DSbettleroyale/actions/runs/48976742172) 필수 13 PASS(Quick, Targeted, isolated-release, required-checks 포함), characters·roster10은 계획에 따른 SKIPPED. [v35.5](https://github.com/YEOMT/DSbettleroyale/actions/runs/48976742202) 5/5 PASS. Evolution은 조건 미충족 SKIPPED.

- [v35.7](https://github.com/YEOMT/DSbettleroyale/actions/runs/48976742223) 17/19. 최초 balanced MISS·high 벽 반동 포함 identity 모두 PASS. 이번에는 고정 과거본의 Pixi 20·30인 둘 다 두 번째 경기 END 응답 확인에 실패했다. 각 서버 상태 RESULTS, 20/20·29/30 연결, 과부하 0. 후보 5/5·3/3은 각각 완주했다. 비교 잡 자체는 두 건 FAIL이다.
- [v35.9](https://github.com/YEOMT/DSbettleroyale/actions/runs/48976742214) 15/18. 후보 Canvas 9/9, Pixi 8/9. 과거 b2cc565의 balanced second 불도저, third 용의 분노 스킬은 보간 중 다음 표시가 +353.1·351.1ms까지 늦어졌다. 후보에서는 각각 +4.1·2.4ms에 렌더가 반환됐고 두 그룹은 각 10/10이었다. 고정 기준본을 수정하거나 실패를 제외하지 않는다.
- [후보 high third](https://github.com/YEOMT/DSbettleroyale/actions/runs/48976742214/job/150639843418)는 용의 분노 첫 평타에서 FAIL. 공격자 화면이 tick 7 발사를 그릴 때 표시 시각은 10.5였다. 직전 프레임 간격 406ms, 발사 직후 tick 8 명중이 왔는데 추가 예약의 16ms 최소 간격 때문에 남은 약 5ms를 타이머에 맡겼다. 686ms 긴 작업과 함께 다음 표시는 수신 +839.5ms로 밀렸다. 상대와 호스트는 +2·7ms에 접촉을 그렸다.
- 위 순서를 `combat-turn362.test.mjs`에서 재현해 FAIL을 확인했다. 후속 변경은 느린 Pixi에 한해 **이미 표시 시각을 지난 확정 직접 접촉**을 같은 작업의 마이크로태스크로 합친다. 보간을 앞당기거나 만료된 사건을 복구하지 않는다. 예약·루프 7/7 PASS, Edge SwiftShader 3화면 용의 분노 평타·스킬 2/2 PASS(179.77초).
- 419틱 경계 검사를 저장소에 옮기면서 시드를 바꾼 첫 실행은 7/8이었다. 이동 중 포탈을 통과해 시험 대상 외 1명이 먼저 111을 받았다. 마지막 접촉 위치만 빈 중앙에 배치하고 다른 4명의 HP 불변도 검증했다. 해당 경계 8개와 프레임 예약 4개 모두 PASS(9.18초).

### 최초 구현

- [돌진·가이드](dash.md). `geometry.js`, `contacts.js`, `rework-core.js`와 `aim-guide.js`에서 시작 시 겹침이 분리되는 직접 접촉만 배제하고 벽을 검사한다. 후방 111 → 0, 예측 거리 0 → 660, 정면 111 유지. `legends361.test.mjs`는 추가한 함수 원문만 구분하여 기존 비교를 유지한다. `dash362*`의 16개 장면은 Edge Canvas 16/16 및 Pixi 16/16 PASS. 마우스·합성 터치·재접속·지연 포함. 보급·만료·피해·91종 정합성 등 단위 검사 60/60 PASS.
- [렌더링과 관측기](visual.md). `frame-turn.js`, `renderer.js`, `ui/app.js`에서 느린 Pixi에 한해 확정 사건 때 대기 중인 프레임을 앞당긴다. 기존 보간 시각·세대·만료 조건 유지. `recovery356-identity`, `signature359-identity`, `signature359-observer`에 실제 프레임 제출 추적을 추가했다. 검성 3화면 SW 재현에서 상대의 스킬 첫 표시 대기 561.3ms로 누락 → 등록 후 4.2ms에 렌더 반환. 관련 단위 45/45 PASS. 물리 패널 표시는 확인하지 않았다.
- `field-layers.js` 및 `field362.test.mjs`. 타일·벽·연막을 화면 진입 48 단위 전에 만들고 80 밖에서 반환한다. 경계 왕복 시 불필요한 타일 생성 40 → 0, Canvas·Pixi 8/8 PASS. 20 MiB 제한과 실제 벽 좌표·테마를 유지했다.
- [비교 기준](comparison.md). `signature359-performance.yml`, `signature359-pair.mjs`, `signature359-cohorts.mjs`, `signature359-comparison.test.mjs`. 역사 쌍과 현재 쌍을 분리해 각각 같은 콘텐츠와 지정된 엔진을 확인한다. 고정 조건·불일치 거부 단위 5/5 PASS. 기존 세 조합을 각 쌍에서 실행한다.
- [추가 합성 표본](balance.md). `field362-opportunities.mjs --stability` 10경기에서 24/29 명중, 벽 멈춤 5회, C·F 각 2회 획득, 장착 10초 뒤 생존 1/10. 명중시 피해 111, 철벽 66.6, 최대 3회·420틱을 유지했다. 이 표본으로 실제 학생의 승률을 추정하지 않는다.
- 배포용 빌드의 클라이언트·서버 버전 일치. 프로토콜 33, 콘텐츠 `a3b2ee6b89c35483b7121d235991d3e9a93e85bd629e2dd97d4c324f698b8c84`. 게임 규칙·운영 구성·과부하 기준은 그대로다.

## 반복 측정

`field362-stability.yml`과 `stability362-{live,authority,long}.mjs`를 추가했다. `tools/load/server.mjs`의 부하 시험 전용 IPC가 장착·초기화와 동일 맵·배치·로스터를 확인한다. PR #35와 수동 실행에만 적용한다. 한 실행기 내 별도 서버 프로세스와 호스트 1·학생 2 브라우저, 합성 학생 18/28명이 참여한다. 조건별 매 경기 실제 두 학생의 공격·스킬, 8초 동시 전투, 결과·재경기, 서버 상태 및 세 화면 자원 반환을 검사한다. 공식 배포·실기기와 독립된 시험이다.

|비교|조건당 목표|결과 근거|
|---|---:|---|
|전장 OFF/ON, Canvas low 20|5|field362-canvas-low-20-field|
|전장 OFF/ON, Pixi low 20|5|field362-pixi-low-20-field|
|전장 OFF/ON, Pixi balanced 20|5|field362-pixi-balanced-20-field|
|전장 OFF/ON, Pixi balanced 30|3|field362-pixi-balanced-30-field|
|전장 OFF/ON, Pixi high 30|3|field362-pixi-high-30-field|
|건틀렛 OFF/ON, Pixi balanced 20|3|field362-pixi-balanced-20-gauntlet|
|점령전 합성 30명, 서버 전용|315초|field362-capture-300s|

로컬 예비 계측에서 matchId 동기화 TIMEOUT과 두 번째 실행의 Vite 환경 상속 실패가 발생했다. 기존 고정 시드 초기화와 실행 전 환경 복원으로 계측기를 수정했다. 다른 브라우저와 동시 실행한 20인 과부하 1회와 공격 카운터 미달을 기록했다. 이후 같은 PC에서 별도로 실행한 결과도 아래처럼 **FAIL**이다. 두 학생의 평타·스킬과 20명 접속을 확인했지만 보호가 작동해 시뮬레이션 진행량이 작다. 정지 구간이 포함된 평균값은 정상 플레이 성능과 비교할 수 없다.

|Canvas low 20|과부하|진행 ms|step p95 ms|snapshot p95 ms|루프 최대 ms|
|---|---:|---:|---:|---:|---:|
|전장 OFF|1|667|32.97|22.91|266.34|
|전장 ON|1|700|29.98|22.86|357.04|

이미지와 자세한 수치는 시험별 Actions 아티팩트 및 PR 표를 함께 확인한다. 인원·화질·시드·실패 기준을 유지한 채 평가한다. 실물 학생 기기·원격 회선·AWS 운영 부하 NOT_RUN. 초기 30인 실패와 로컬 양쪽 과부하 원인이 아직 분리되지 않아 이 단계의 판단은 **PARTIAL, 병합 및 배포 보류**다.
