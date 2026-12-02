# PR #31 최종 안정화 기록

요청 기준 HEAD `6c9685eb6c6c6a75e6f16fcefbefaf48645752f7`, 비교 기준 v35.8.1 `b2cc565cb747036c4aae2acd04eeef410cb67642`. 이전 실패와 성능 위험은 기존 보고서와 PR 본문에 보존한다. 이 기록은 최초 수정 커밋 시점이며 새 CI의 최종 판정은 PR 본문에 추가한다. 운영 변경은 없다.

## 점령 HUD: 수정 및 PASS

ResizeObserver에서 위치 측정을 다음 rAF로 미뤄 이미 계산된 점령 카드 높이와 이전 HP 위치가 한 프레임 동안 달랐다. 기존 실패는 카드 bottom156.390625 / HP top138px(18.390625px 겹침)이다. 점령 카드 자체는 `--br-cap-bottom`을 소비하지 않는다. 따라서 RO 전달 안에서 이 단방향 CSS 의존성만 즉시 갱신하고, 다른 HUD 알림만 rAF로 합친다. 전투 화면 진입 시에는 내용 변경이 끝난 뒤 한 번 측정한다. 매 스냅샷 강제 레이아웃을 추가하지 않는다.

기존 실제 브라우저 검사에 전투 진입 직후의 RO/paint 순서, 데스크톱/모바일 크기 변경, 안내 배너 변화, 재경기 후 이름 캐시 정리를 추가했다. 기존 assertion은 유지했다. 두 실행 모두 PASS(27.742초; 정리 assertion 추가 후31.577초). desktop bottom156.390625/top165px, mobile bottom159.78125/top168px. 모든 관측 간격8~8.61px, 재경기 이름 원본/레이아웃 캐시0. 의심했던 이름 캐시에는 이미 reset 정리가 있으므로 런타임을 중복 수정하지 않았다.

## 연출: 원인 분리 중, 해결 판정 아님

기존 CI에서 영혼 검사/헤드슈터의 권위 실행과 실제 피해는 정상이며 Timeline에서 첫 paint 전에 제거됐다. 210ms 접촉 수명과240ms 첫 관측 신선도,500ms 몸체 첫 관측 신선도를 변경하지 않았다. 생명 전환/중복 거부/만료된 연출 재생 금지 assertion도 유지한다.

옵트인 계측은 FrameTurn request/deliver, 실제 rAF 실행, long task, 이벤트 수신/Timeline 필터 전후/pose/painter 출력 시각을 함께 기록한다. 추가 목록은 상한을 갖는다. 로컬 SwiftShader에서 request→deliver가1~6ms인 경우에도 deliver→실제 rAF가334ms에 달했다. 모든 지연을 background task 또는 서버 전송 탓으로 단정할 수 없다.

로컬 원인 분리 실행(모두 실패 보존):

|조건|결과|초|관측|
|---|---|---:|---|
|Edge SwiftShader high second|FAIL|35.086|불도저 스킬 접촉 누락|
|첫 scheduling 계측|INFRA_FAILURE|59.205|계측 설치 시 frameTurn 미생성. 준비 확인 추가|
|계측 준비 수정|FAIL|85.344|불도저 평타 접촉, 수신→첫 필터281ms|
|CI와 같은 Chromium141|FAIL|125.931|불도저 스킬 피격 몸체, 첫 프레임607ms|
|별도 browser process3개 진단|FAIL|744.590|불도저 스킬 접촉. 개선되지 않아 헬퍼/변경 제거|
|SwiftShader worker4 임시 진단|FAIL|114.133|불도저 평타 몸체. 임시 설정 제거; 제품/CI 적용 안 함|

로컬 머신은 다른 작업을 포함해 가용 RAM 약1.42GiB였던 시점이 있다. 운영 성능으로 환산하지 않는다. 바닥/격자/연기/전경 분리 및 원 테셀레이션 진단도 일관된 개선을 보이지 않았다. 진단 중 일부 레이어 숨김은 병목 분리만을 위한 것이며 제품 코드와 기능 PASS에 사용하지 않았다. GPU 프레임이 실제 수명보다 늦은 문제를 수명 연장·과거 연출 재생·화질/FPS 하향으로 덮지 않는다.

## 성능: PARTIAL, 동일 A/B 계측 보강

기존 누적 inputApply p99는 최근4096개 표본으로 준비/전환의 시험 전용 suspend 구간을 포함할 수 있다. 원본 지표는 그대로 보존하고 별도의 측정 구간 Samples와100ms 이상 입력의 수신/적용 시각, 겹치는 fixture pause를 기록한다. 기존700ms 조작 검사,2500/8000ms 측정,20/30인,5경기,화질 및 모든 assertion은 유지한다. 이 계측만으로 실제 입력 지연이 해결됐다고 주장하지 않는다.

Pixi A/B에는 기존1ms CPU/512KiB retained-allocation profiler를 동일하게 적용한다. 명시적 GC는 다섯 번째 재경기가 끝난 뒤에만 수행한다. 전투 측정 구간에는 넣지 않는다. 기존 CPU/RSS/heap/snapshot/frame/draw/전송량을 보존하며 이전 비교와 profiler 비용 차이를 구분한다. 결과에 따라 실제 병목만 수정한다.

## 실행 상태

- 집중 단위/불변 검사11개 PASS,1.274초. 모든 서버·엔진·콘텐츠·프로토콜 파일이 정확한 v35.8.1과 동일.
- 쌍 빌드 PASS, Vite18.61초. 루트 legacy index 불변.
- 로컬 Quick: ReleaseOps8개/경계/YAML/콘텐츠 PASS 이후 전체 공통 묶음이300.032초 제한에서 TIMEOUT. 성공으로 합산하지 않는다. 새 CI에서 기존 제한/조건 그대로 검증한다.
- 새 HEAD 필수 CI / 전체 Identity / 관련 회귀 /5경기 A/B: 이 커밋 시점 PENDING. 완료 결과는 PR에 기록한다.
- 실물 태블릿/모바일, 분리된 장비, AWS 장시간: NOT_RUN.

점령 HUD 외에 접촉 누락과 Pixi 성능 위험이 아직 남아 있다. Draft 유지, 전체 안정화 완료 또는 정식 배포 준비 완료로 선언하지 않는다.

## c2c780d CI 및 실행 환경 분리

- 필수46888986859: **21 PASS / 범위 SKIPPED1**, required-checks 및 isolated-release 포함. Quick 및 Targeted도 PASS. 로컬 Quick TIMEOUT을 이 성공으로 삭제하지 않는다.
- v35.4 46888986685:4/4 PASS, v35.5 46888986731:5/5 PASS.
- Signature46888986786: **14 PASS /4 FAIL**. Pixi balanced first/second, low first, high second. 실제 수신 후 짧은 접촉 첫 frame을 놓침. 일부 기준 버전도 실패. 취소/timeout0.
- v35.7 46888986651: **15 PASS /4 FAIL**. Pixi balanced 반사, low/high AMPLIFY, 기존 v35.6 기준30인3경기 RESULTS에서 REMATCH 응답 timeout. 같은30인 후보는3경기 PASS. 실패를 범위 제외하거나 기준을 최신으로 바꾸지 않는다.
- A/B46888986629:세 환경 기준/후보 각5경기 **총30경기 기능 PASS**, 성능 **PARTIAL**.

새 계측에서 Pixi30 inputApply의 기존 누적 p99는 기준1100.43/후보1150.41ms지만 실제 R3 전투 구간 p99는18.93/32.02ms다.100ms 이상 준비 구간 표본은 시험 전용 suspend와 겹쳤으며 전투 구간100ms 이상 표본은0이다. 해당 실행의 큰 누적 꼬리는 fixture 준비에 귀속할 수 있다. 이전 실행 또는 실물 지연 전체가 해결됐다는 뜻은 아니다.

|환경|CPU ms/s 기준→후보|기능|성능|
|---|---:|---|---|
|Canvas20|276.42→276.28|5경기씩 PASS|PARTIAL|
|Pixi20|261.72→245.40|5경기씩 PASS|PARTIAL|
|Pixi30|330.89→360.73|5경기씩 PASS|PARTIAL|

Pixi에는 동일 sampling profiler가 켜져 있으므로 이전 비계측 CPU 수치와 직접 개선율을 계산하지 않는다. Pixi30의 서버 상위 표본은 writev, JSON 직렬화, Buffer 작업과 GC이며 몸체 코드는 서버에 없다. 각 브라우저의 actorBody 전체 비용은8초 구간 약2.1~13.2ms, 한 호출 최대4.7ms였다. 수백ms compositor/프레임 지연을 새 몸체 곡선만으로 설명할 수 없다. R5 후보 GC166.15ms(기준93.16), host draw p9943.6ms(28.5), 학생 frame gap p99725.5ms(633) 악화도 남는다.

다섯 경기 후 GC heapUsed: Pixi20 기준21.29/후보21.61MiB, Pixi30 기준22.21/후보22.41MiB. 큰 경기 중 heap 차이를 그대로 지속 보유 누수로 해석할 수 없다. 다만 fixture weak-reference 관측에는 양쪽3world/3game이 남으며, 이것만으로 누수 부재를 선언하지 않는다. 모든 명시적 경기 자원/입력/송신 큐는0이다.

동일 실패 장면을 로컬 Intel Iris Xe GPU/Edge에서1회씩 실행: low first10장면 PASS72.838초, high second10장면 PASS60.304초. 이것으로 SwiftShader CI FAIL을 대체하지 않는다.

추가로 **같은 Chromium141, 같은 SwiftShader, 같은high second10장면/3화면**에서 정식 Chromium new headless 경로만 비교했다. 기존 headless shell FAIL(1장면 후125.931초)과 달리10장면 PASS85.348초였다. [Playwright의 공식 new headless 선택](https://playwright.dev/docs/browsers#chromium-new-headless-mode)을 사용해 Pixi 집중 CI만 `PLAYWRIGHT_CHANNEL=chromium`으로 통일한다. quality/해상도/인원/시간/모든 assertion은 그대로다. 이는 CI 실행기 경로 변경이며 게임의 저FPS 동작이 개선됐다는 주장이 아니다. Canvas와 이미 통과한 필수 전투 CI의 실행 경로는 유지한다.

이 환경 변경 후 새 전체 Identity/기존 관련 회귀/동일20·30인5경기 A/B 결과는 PR 본문에 이어 기록한다. renderer/브라우저 버전/mode/실제 context 속성도 결과에 남긴다. 실패했던 모든 실행은 보존하며 전체 통과 전에는 완료로 표시하지 않는다.
