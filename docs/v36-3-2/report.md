# v36.3.2 · 교실과 전설 안정화

기준은 [PR #37 병합본](https://github.com/YEOMT/DSbettleroyale/commit/2c9fcc8e03120756f9b6b7a93e500ca14dc0e856) `2c9fcc8e03120756f9b6b7a93e500ca14dc0e856`이다. 원격 main을 가져와 확인했다. 브랜치는 `codex/v36-3-2-classroom-stability`이며 아래 전투·렌더링 최적화 비교 커밋은 `0529229fbe795b9da6f70ae1245168598c389ee0`이다. 최종 제출 커밋과 필수 CI 결과는 PR 본문에서 함께 관리한다. 운영 서버, Pages, Firebase, 루트 HTML과 과거 기준 자료는 그대로 뒀다.

이후 변경한 항목은 과거 버전 간 문항 대조, 서버가 거절한 단어장의 오류 안내와 회귀 검사다. 최종 제출본 전체를 대상으로 한 40회 비교와 CI는 [PR #38](https://github.com/YEOMT/DSbettleroyale/pull/38)에 SHA별로 구분한다.

## 재현과 수정

|항목|수정 전|변경과 근거|실제 확인|
|---|---|---|---|
|A1 기본 문제|기본 54문제|엔진 `world/helpers.js`의 원본 50행에서 `packages/content/src/manifest.js`를 다시 만들었다. `tests/v36-0-1/approved.mjs`가 정확한 문항 해시를 먼저 대조한 뒤 나머지 규칙을 비교한다.|50개 고유 영어 표제어, 문항별 한글 보기 4개, 한 바퀴, 다음 섞기, 중복·이전 문항·정답 320ms와 오답 1500ms, 기본·업로드·직접 편집의 출제와 부활 검사 PASS|
|A2 교사 복구|3팀 생존전·90초·전장 4·ocean을 저장해도 새로고침 후 개인전·60초·54문제로 덮여 학생들은 symptom과 bloom을 받았다.|기존 설정 복원 시점과 업로드 저장 확인을 분리했다. `ui/quiz-lobby.js`는 방·경기·연결 세대마다 복구하고 서버에 보관된 단어장은 `quizText` 필드 자체를 보내지 않는다. 업로드·기본값·편집 저장의 응답을 기다리고 이전 세대의 응답은 무시한다.|3팀·90초·맵 4·300초·F 전용·low 복원, 학생 둘 모두 ocean, 기본값 재저장·새로고침, 입력 지연·중복 클릭·잘못된 파일·초안 복구·두 번 재경기 PASS|
|A3 시간·리롤·TXT|90초도 1분, 정상 1행도 최소 4문제 경고. 점령전 9정답의 화면 3장과 실제 2장이 달랐다.|앱 HTML, `ui/app.js`와 `ui/original-ui.js`에 시간·파일 상태를 연결했다. 서버의 지급 간격과 기존 제한 모드 상한을 읽고 뽑기 화면에는 서버의 남은 수량을 쓴다.|45·60·90초 버튼, 점령전 60초 고정, 9정답 점령 2/2→1/2, 개인 3→2를 학생 재접속 후 대조했다. 5초 카운트다운과 서버 풀이 시간 분리 PASS|
|B 전설 조준|고정 커서에서 F→W→F 해제로 두 아이템 모두 사용 의도 0회|이동키가 지우던 일반 조준과 F를 누를 때의 커서를 `input/controls.js`, `input/legendary.js`에서 분리했다. 표시와 해제 때 같은 현재 카메라·예측 위치를 쓴다. 이동키·취소·포커스·캔버스·생명·슬롯별 통제를 검사한다.|Canvas·Pixi 건틀렛/신라천정 가이드, 키보드와 터치, 서버 수신·승인 및 실제 방향·위치를 [입력 기록](screens/inputs.json)에 남겼다.|
|C 교사 접촉|틱 108에서 수신 7ms 뒤의 표시 틱 106.884는 아직 이르다. 다음 121.68에서 대기가 241~242ms이면 첫 표시가 사라졌다.|아래의 대기 전용 첫 표시 규칙을 적용했다. `live-feel.mjs`에서 이벤트 ID, 틱, 양측 생명, 실제 피격 자세와 그리기 성공을 분리했다.|170·210ms 표시 각각 239·240·241·242·256ms, 257ms 차단, 이전 생명·주기 피해·숨은 대상 및 기존 만료 조건 PASS. 실시간 실패 이력은 별도 표에 있다.|
|D 중첩|v36.3.1의 30인 high 완전 쌍 0/5|중복 가시성 변경·테두리 제출·원호 모서리 중복 삼각형을 줄이고 실제 폭발 이벤트의 표시 기회를 조정했다.|[회차별 결과와 전후 성능표](performance.md) 참조|

동봉 패치를 `git apply --check`로 확인하고 한 번 적용한 뒤 위 처리와 회귀 검사를 추가했다. 문항만 정규화한 SHA-256은 `23565f6e78970741ac5c0e0c7a98019cb874533b9b8de7564532086a6741bce7`이다. 새 콘텐츠 해시는 `017a809b42a8365b90c6fc9c79f433c5646cf74da8c9acc3299102a6da56cde6`이다. 기존 서버 퀴즈와 부활 코드는 방 단어장을 참조한다. 91종, 증강, 전설 확률과 상한, 서버 60Hz, 스냅샷 20Hz, 보호 기준, 인증과 시야를 변경하지 않았다. 버전은 패키지와 잠금 파일을 36.3.2로 맞췄다.

## 접촉과 제시간의 폭발

[기준판 교사 실패](https://github.com/YEOMT/DSbettleroyale/actions/runs/49068111304/job/150936462238)에서 접촉 관측이 시간 초과했고 [후보 생성](https://github.com/YEOMT/DSbettleroyale/actions/runs/49068956735)이 중단됐다. 모의 경계에서 같은 누락을 재현했다. 당시 CI의 정확한 프레임 간격까지 역으로 확정할 자료는 없다.

- `presentation/timeline.js`와 `effect-life.js`는 신선한 상태로 표시 틱 전에 대기한 확정 단발 접촉을 검사한다. 보간 및 최신 화면에 양쪽 생명이 유효할 때만 240ms 경계에서 권위 틱 하나까지 첫 표시를 허용한다. 원래 벽시계 만료 기점을 보존한다. 45틱 차단과 정상 표시 수명을 유지한다. 애니메이션·피해 수치·소리의 중복 생성을 추가하지 않았다.
- `render/renderer.js`는 해당 프레임에 쓴 Pixi 객체에 표시를 남기고 미사용 객체만 숨긴다. 작은 캐릭터 외곽선을 같은 배치에 담는다. `original-painters.js`와 `shinra.js`는 촘촘한 원과 호에서 꼭짓점별 둥근 이음용 삼각형을 줄인다. 반경·두께·입자·경고 범위와 해상도는 유지한다.
- 2차 비교의 Pixi 후보 15회에서 교사와 학생 모두 폭발 이벤트 2개를 수신했다. 예를 들어 30인 high 1회 교사 화면은 틱 360 수신 당시 스냅샷 358, 표시 317이었고 다음 표시는 420이었다. 소프트웨어 합성 지연 중 여러 스냅샷을 처리하면서 원래 접촉 예약의 3틱 제한이 보간 지연 4.5틱보다 빨리 끝날 수 있었다.
- `render/frame-turn.js`는 멈칫한 Pixi에서만 실제 신라천정 폭발에 기존 그리기 예약 한 개를 공유한다. 첫 반경이 0인 시각을 지나 스냅샷이 표시 가능해지면 원래 Timeline 시계로 그린다. 일반 접촉의 3틱 검사, 예약 200ms와 폭발 18틱 수명, 일시정지 및 숨은 탭 가드는 유지한다. 과거 폭발을 재생하지 않는다.

## 합성 화면과 결과

- [이전 기록](before.json) · [기준판 새로고침](screens/old-reload.png) · [업로드](screens/before.png) · [복구](screens/bank.png) · [학생 1](screens/ocean-0.png) · [학생 2](screens/ocean-1.png) · [출제·재접속 기록](screens/class.json)
- [점령전 9정답](screens/nine.png) · [점령전 뽑기](screens/draft.png) · [개인전 뽑기](screens/solo-draft.png) · [재경기](screens/rematch.png)
- 건틀렛 [Canvas](screens/canvas-gauntlet.png) · [Pixi](screens/pixi-gauntlet.png) 및 신라천정 [Canvas](screens/canvas-shinra.png) · [Pixi](screens/pixi-shinra.png)
- 두 번째 타격 [교사 Canvas](screens/canvas-teacher.jpg) · [교사 Pixi](screens/pixi-teacher.jpg) · [공격자](screens/second-1.jpg) · [상대](screens/second-2.jpg) · [중첩](screens/overlap-1.jpg) · [폭발](screens/burst-1.jpg) · [만료](screens/expired-1.jpg) · [결과](screens/results.jpg)
- [Canvas](screens/canvas-solo.json)와 [Pixi](screens/pixi-solo.json) 단축 실전은 교사와 학생 2개 브라우저, 추가 학생 소켓 1개를 썼다. 서버 시험 도구에서 위치·HP·보급과 틱 진행을 고정했다. 같은 생명의 핵주먹 1·2타가 각각 약 30.76 피해를 내고 세 화면에서 접촉과 피격이 연결되는지 확인했다. 종료용 피해를 별도로 넣어 결과표와 다음 방 상태를 검증했다. 성능은 별도 실시간 시험에서 측정했다.

## 비교 결과와 위험

[렌더링 수정 후 40회](https://github.com/YEOMT/DSbettleroyale/actions/runs/49086298126)에서 5쌍씩 순서를 번갈아 배치했다. 한 방의 교사 1명과 학생 1명은 브라우저, 나머지 19명 또는 29명은 수신·파싱하는 WebSocket이다. 180틱에 거인 하나와 신라천정 둘을 겹쳤다. 네 조건의 모든 회차에서 795틱 이상 진행, 인원 유지, 공격 51회 또는 81회, 수신기 진행, 과부하·재연결·페이지 오류 0회와 만료 후 연출 자원 정리를 확인했다. 789틱 HP·킬·생존은 20/20쌍이 동일했다. 서버 판정 일치와 표시 합격은 분리했다.

다음 값은 **실패 회차도 포함한 중첩 구간의 회차별 중앙값**이다. 전체 통과는 각 구간 교사·학생 2프레임 이상, 거인·2구체 동시 표시와 두 폭발을 실제 수명 안에 그린 경우를 포함한다. 각 조건의 양측 성공 회차가 서로 달라 Pixi 유효 쌍은 모두 0개다. 간격은 각 프레임 시작 사이의 시간이며 그리기 함수보다 길 수 있다. 2~3프레임으로 계산한 백분위는 특히 불안정하다.

|조건|성공 기준→후보|유효 쌍|교사 p95 ms|학생 p99 ms|교사 draw 평균 ms|학생 draw 평균 ms|step p95 ms|snapshot p95 ms|
|---|---|---|---|---|---|---|---|---|
|20 Canvas low|5→5|5|18.8→18.3|32.9→33.0|1.29→1.34|1.08→1.08|1.54→1.42|1.93→1.98|
|20 Pixi balanced|1→2|0|484.4→474.7|498.7→543.2|21.49→16.69|14.98→13.32|2.79→3.19|5.65→5.01|
|30 Pixi balanced|1→1|0|618.8→584.1|658.3→641.8|33.68→23.80|22.17→27.75|4.80→5.24|9.54→9.54|
|30 Pixi high|1→3|0|423.3→419.8|536.0→447.9|18.37→14.69|15.61→16.39|3.17→2.76|7.25→6.32|

- **확인한 절감** 30인 balanced 학생의 GL 제출 횟수는 프레임당 평균 45→14.86, 제출 색인은 약 16.3만→8.4만이다. 교사의 submit은 26.42→15.34ms다. high 학생은 두 폭발을 5/5회 보았고 교사가 2회 놓쳤다. balanced는 학생 화면의 폭발 프레임 자체가 0~2개에 그친 회차가 있었다. 두 번째 프레임을 인위적으로 생성하거나 폭발을 연장하지 않았다.
- **악화** 30인 balanced 학생 draw 평균은 25.2% 증가했고 이 중 submit 중앙값도 13.10→15.72ms로 늘었다. 같은 변경을 적용한 2차의 학생 draw는 38.20→35.95ms였다. 20인 Pixi step은 2.79→3.19ms, send는 0.72→0.90ms, 30인 balanced send는 2.26→2.52ms다. 동일 비교의 2차는 각각 3.86→3.37, 1.45→1.46, 3.96→4.19ms였다. 서버 경로는 변경하지 않았다. 양쪽 모두 소프트웨어 GL을 서버와 공유하며, 실행기별 변동과 GPU 작업 대기를 분리하기 어렵다. 호스트와 학생의 프레임 간격이 draw의 수십 배인 구간은 draw 평균만으로 설명할 수 없다. 단계별 10% 초과 항목은 [전체 표](performance.md)에 표시했다.
- **판정** 불필요한 GL 작업과 중복 가시성 갱신이 줄어든 변경을 검토용으로 유지한다. 학생 지연과 서버 처리 악화의 원인은 미확정이다. Pixi 조건의 5/5 및 분리 GPU에서 교사 25ms·학생 45ms 목표는 입증하지 못했다. 병합 권고와 정식 전환을 보류한다.

### 로컬 추가 진단 FAIL

Windows, Chrome 157.0.8103.81, Intel Iris Xe D3D11에서 서버와 브라우저를 같은 PC에 두고 30인 균형 1쌍을 추가 측정했다. 양쪽 모두 30명이 연결됐지만 기준판은 16틱, 후보는 15틱에 각각 과부하 1회로 정지했다. 공격 0회, 재연결 0회였다. 중첩 시작 180틱보다 이르므로 학생 draw 악화의 하드웨어 재현 여부는 확인할 수 없다. 두 실패를 SwiftShader 40회 통계에 합산하지 않았다. 보호 임계값은 그대로 유지했다.

원자료는 [기준](local-base30.json.gz)과 [후보](local-patch30.json.gz)에 연속 프레임 및 서버 데이터를 압축해 보관했다. 별도 브라우저 3개로 시험한 20인 Canvas와 30인 Pixi는 경기 진행을 시험 도구에서 제어했다. 따라서 두 검사의 완료가 실시간 과부하를 해소했다는 의미는 없다.

## 실행과 판정 범위

|환경·검사|결과|
|---|---|
|고정 Node 24.22.1, npm ci, 콘텐츠 재생성 및 검사, 91종과 문항 외 규칙 대조, diff 공백 검사|PASS|
|Windows 로컬 Quick 1차|TIMEOUT. 300초 제한에서 종료했다. 독립 parity 88건은 29.806초에 PASS했다. Quick 자체의 최종 판정은 PR 러너를 따른다.|
|회귀 단위|접촉 15건과 프레임 예약 6건 PASS. 퀴즈·조준·전설·팔문개방 등 별도 61건 PASS.|
|실제 Chrome과 합성 서버|최종 교실 3화면, Pixi 개인전과 교사 역할 단독 실행 PASS. Canvas 개인전·양쪽 전설 입력은 로컬 선행 PASS이며 최종 버전은 필수 touch 작업에서도 실행한다. 20인 Canvas·30인 Pixi 각 3개 브라우저에서 30개 장면과 재경기 정리 PASS.|
|교사 연속 전투|[독립 러너 3회](https://github.com/YEOMT/DSbettleroyale/actions/runs/49086298126/job/150992400494) 모두 PASS. [핵주먹 2타 추적](screens/teacher.json)에서 공격자·상대·교사별 수신·대기·첫 표시·그리기 시각을 연결했다. 서로 다른 브라우저의 절대 시계는 직접 비교하지 않는다.|
|30인 동일 장면|PARTIAL. 격리 러너의 Pixi 세 조건 FAIL, 로컬 30인 1쌍 FAIL.|
|실기기·분리 하드웨어 GPU·AWS 부하·운영 배포|NOT_RUN. 실물 학급의 프레임과 장기 운영 성능을 추정하지 않는다.|
|전체 캐릭터·전체 카메라·레이아웃 전수 및 600초 부하|SKIPPED. 범위 계획의 선택 밖이다. 기존 전투 9개는 유지했다.|

### 실패 보존

- 빌드한 클라이언트와 서버를 루프백에서 실행했다. Chrome에서 정상 1행·오류 1행 중 정상 행만 저장됐다. 1,001자 입력은 거절되고 기존 ocean은 보존됐지만 이전의 ‘저장 완료’까지 오류 메시지 뒤에 남았다. 회귀 검사에서 수정 전 6/7, 수정 후 7/7이다. 거절은 성공 문구를 재사용하지 않고 오류 스타일로 표시한다. 새 방 50문항 재설정과 구버전 4002 종료·새로고침 안내도 확인했다.

- [첫 시각 비교](https://github.com/YEOMT/DSbettleroyale/actions/runs/49087383185)는 16/18 작업 성공이다. Pixi balanced first의 emoji-133과 third의 emoji-022 스킬 접촉에서 **고정 과거 기준판 FAIL, 후보 PASS**였다. 과거 소스와 표시 검사를 수정하지 않았다. 첫 제출 Quick은 8+777건 PASS이며 교사와 상대 Pixi 연속 전투도 PASS했다.

- 최초 PR 제출 `a599f0e`의 [v35.9 upgrade 3건](https://github.com/YEOMT/DSbettleroyale/actions/runs/49087383115)은 빌드 후 `GAMEPLAY_FINGERPRINT_CHANGED contentHash`로 INFRA_FAILURE, 경기 비교 NOT_RUN이었다. 고정 v36.2의 54문항과 이번 50문항은 해시가 다르다. `tools/ci/signature359-cohorts.mjs`와 `signature359-pair.mjs`가 각각의 고정 해시, 두 빌드의 실제 생성 데이터, 승인 문항의 해시, 문항을 제외한 전 필드의 완전 일치를 모두 확인한다. 이전 history 비교, 각 빌드의 클라이언트·서버 해시 일치와 프로토콜·엔진 검사, 경기 수와 시나리오는 그대로다. 해당 단위 5건과 최초 실패 산출물 3개를 두 실제 manifest에 대조한 사전 검사 PASS. 새 실행 결과는 PR에 남긴다.

- 기준판 브라우저에서 비활성 경기 시간 선택, 시험용 DOM의 style 누락, 잠긴 퀴즈 보기 재선택, 입력 계측의 캡처 지연 및 재접속 뒤 이전 소켓 관측, 단축 실전에서 앞선 신라천정 적중까지 집계한 시험 오류가 있었다. 유효한 모드에서 시간을 선택하고 잠금이 풀린 실제 문제와 현재 소켓·입력 시점·공격 틱을 대조하도록 시험을 고쳤다.
- `0b03c42` Windows 연속 교사 3회는 모두 TIMEOUT이다. 첫 회는 핵주먹 2타까지 3화면에서 확인한 뒤 다른 스킬이, 나머지 두 회는 첫 공격 버튼이 PAUSED였다. 그때 서버의 중지 이유를 기록하지 않아 원인을 단정하지 않는다. 이후 기존 pause 경로를 그대로 호출하며 틱·debt·과부하 횟수·예외 여부를 남겼다. 최종 시험의 통과로 앞선 실패를 지우지 않았다.
- [1차](https://github.com/YEOMT/DSbettleroyale/actions/runs/49084320313)와 [2차](https://github.com/YEOMT/DSbettleroyale/actions/runs/49085406078) 모두 Canvas 비교만 5쌍을 충족했다. 성능 수치는 성공한 쌍과 모든 시도의 기술 통계를 구분한다. 유효 쌍이 없는 조건은 개선 확정 불가다.

### 재실행

```sh
npm ci
npm run content:generate
npm run content:check
git diff --check 2c9fcc8e03120756f9b6b7a93e500ca14dc0e856
node tools/ci/plan.mjs 2c9fcc8e03120756f9b6b7a93e500ca14dc0e856
npm run quick
npm run build
npm run test:targeted
COMBAT_PIXI_ROLE=host node tests/combat/run.mjs pixi continuous
node tests/combat/classroom3632.mjs
node tests/combat/solo3632.mjs pixi
node tests/combat/legendary363-live.mjs canvas
node tests/combat/legendary363-live.mjs pixi
node tests/combat/stability3631-live.mjs canvas 20
node tests/combat/stability3631-live.mjs pixi 30
```

`tools/ci/plan.mjs`에서 high, releaseops·network·render·rules가 선택됐다. PR에서는 Quick, 빌드, Targeted, 전투 9개, 격리 배포 검증, required-checks의 상태를 해당 SHA에 연결한다. 정확한 기준 SHA에 paired candidate가 없으면 저장소의 기존 격리 전용 fixture만 사용한다. 병합 후 main 검사와 새 후보 생성은 별도 절차다.
