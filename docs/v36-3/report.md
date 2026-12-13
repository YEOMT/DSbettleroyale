# v36.3 전설 보급 검증 기록

기준은 v36.2 병합본 `18e759efdf3e6efb8a6135025f92a81482165011`이다. 판정은 서버 60Hz, 스냅샷은 20Hz다. 엔진 리비전은 `v36.3-authority-legendary`다. 클라이언트와 서버를 함께 반영해야 한다. 운영 배포는 하지 않았다.

## 플레이 방법과 판정

- 일반 추첨 SOLO에서 실생존자 4명 이상일 때 25초마다 10·25·40·55·70·85%로 추첨한다. 이후 확률은 85%다. 안전한 예고 4회까지, 필드 전투 상자는 1개까지다. 예고 후 장애물이 막으면 취소하고 횟수는 돌려주지 않는다. 독립 난수로 추첨·종류·지점·XP를 처리한다.
- 낙하 예고는 질풍 3초, 전설 5초다. 전설의 지상 수명과 획득 후 보유 시간은 각각 12초다. 철벽·광폭 드롭은 제외하고 질풍은 10초간 ×1.45로 유지한다. XP 일정은 그대로다. 방 생성 시 GAUNTLET_ENABLED=false이면 나머지 3종을 균등 추첨한다. LEGENDARY_ENABLED=false이면 전설 없이 질풍만 나온다.
- 스킬 옆 전용 버튼 또는 F를 쓴다. 방향·지점형은 조준 후 놓고, 존야·물약은 한 번 누른다. 무효 조준과 취소는 소모하지 않는다. 승인된 전설 입력이 같은 틱의 평타·스킬보다 우선한다. 경기·접속·생명·슬롯과 순번을 검사하고 복구 시 전용 순번도 복원한다.
- **건틀렛**은 첫 확정부터 420틱, 총 3회다. 간격 72틱, 준비 15틱, 33×20으로 최대 660 이동한다. 피해 111에 생존한 HP 피해 대상만 기절 18틱·밀치기 30을 받는다. 임시 보호막 100, 합산 최대 HP 60%, 이동 ×1.30이며 질풍과 큰 쪽만 쓴다. 종료 직전 승인한 펀치만 마무리하고 평타 쿨타임에는 복사하지 않는다.
- **존야**는 300틱 동안 걷기 가능, 새 공격·스킬과 피해·제어는 차단한다. 기존 지속 효과의 시계는 흐른다.
- **신라천정**은 사거리 700, 시전자 고정·보호, 24~179틱 반경 990에서 틱당 최대 2씩 흡인한다. 168틱부터 균열을 보이고 180틱에 벽으로 막히지 않은 반경 675 안의 몸 원에 기본 피해 100을 한 번 준다. 강제 종료 시 폭발은 없다. 숨은 시전자 정보와 위험 영역을 분리한다.
- **거인화**는 480틱, 반지름 180.969984, 최대 HP는 정상값과 1,000 중 큰 값이다. 발동·성장·만료 시점의 HP 비율을 유지한다. 평타 직접 피해 ×1.7, 근접은 몸 밖 기본 거리 한 번 추가, 탄 지름은 증강 전 지름 한 번 추가다. WIDE III와 GIANT III는 각자의 보너스만 남긴다. 벽·맵 가장자리에서 자리가 부족하면 소모하지 않는다.

공용 수치는 [legendary-config.js](../../packages/content/src/legendary-config.js), 추첨은 [combat-supplies.js](../../packages/engine/src/farm/combat-supplies.js), 발동과 만료는 [legendary.js](../../packages/engine/src/combat/legendary.js), 변신은 [giant.js](../../packages/engine/src/combat/giant.js)에 있다. 프로토콜·스냅샷·시야·시간 정지·예측·입력·조준·HUD·소리·표시를 함께 갱신했다. 91종 생성 콘텐츠 해시는 `a3b2ee6b89c35483b7121d235991d3e9a93e85bd629e2dd97d4c324f698b8c84`로 동일하다.

## 실제 화면

Edge 저사양 모드, 6명 방에서 교사·보유자·상대 3개 브라우저 화면을 관측했다. 합성 참가자만 사용했다. 아래는 Pixi 촬영본이며 [Canvas](canvas.json)와 [Pixi](pixi.json)의 표시 관측값을 함께 남긴다.

|종류|교사|보유 학생|상대 학생|
|---|---|---|---|
|건틀렛|[보유](screens/gauntlet-held-0.png) · [사용](screens/gauntlet-active-0.png)|[보유](screens/gauntlet-held-1.png) · [사용](screens/gauntlet-active-1.png)|[보유](screens/gauntlet-held-2.png) · [사용](screens/gauntlet-active-2.png)|
|존야|[보유](screens/hourglass-held-0.png) · [사용](screens/hourglass-active-0.png)|[보유](screens/hourglass-held-1.png) · [사용](screens/hourglass-active-1.png)|[보유](screens/hourglass-held-2.png) · [사용](screens/hourglass-active-2.png)|
|신라천정|[보유](screens/shinra-held-0.png) · [사용](screens/shinra-active-0.png)|[보유](screens/shinra-held-1.png) · [사용](screens/shinra-active-1.png)|[보유](screens/shinra-held-2.png) · [사용](screens/shinra-active-2.png)|
|거인화|[보유](screens/giant-held-0.png) · [사용](screens/giant-active-0.png)|[보유](screens/giant-held-1.png) · [사용](screens/giant-active-1.png)|[보유](screens/giant-held-2.png) · [사용](screens/giant-active-2.png)|

[두 손가락 조준](screens/target.png) · [연막 중 상대 화면](screens/shinra-active-hidden-2.png) · [30인 교사](screens/30-host.png) · [30인 학생](screens/30-student.png)

## 실행 결과

|범위|판정|관측|
|---|---|---|
|계획·콘텐츠·경계와 쌍 빌드|PASS|91종, 클라이언트·서버 버전 파일 일치. 로컬 buildId `v33-94e10738cc83cb68`. Vite 대형 청크 경고 있음|
|로컬 Quick 일괄 실행|TIMEOUT|Windows 300초 제한. ReleaseOps 8건 포함 135개 성공 출력 후 시간 종료. 실제 WS 3모드·5회 재경기·20인 동시 복귀와 parity 포함|
|단위·roster10 별도 실행|PASS|597건, 40.87초. Quick과 겹치므로 합산하지 않는다. 거인 근접 46·원거리 45종 평타, HP·TITAN·성장·반사·사거리·장벽·수명 포함|
|전설 권위·회귀|PASS|25초 경계와 상한, 경합, 서버 승인, 무적과 피해·제어, 은신, 중복·시계 정지, 419/420, 299/300 및 23/24/167/168/179/180틱, 사망·정리|
|브라우저 입력과 표시|PASS|최종 Canvas 15장면 26.13초, Pixi 15장면 25.47초. 두 손가락, 취소, 거절 후 재사용, 연막, 재접속, 결과·재경기 포함|
|기존 돌진·필드|PASS|Canvas 돌진 16건 23.18초, 기존 필드 29.40초. 111 피해, 재접속, 점령전 재경기 포함|
|20·30인 중첩|기능 PASS / 성능 PARTIAL|기본 GPU에서 접속 유지, 폭발 후 양 화면 구체 객체 0. 밀집 가독성과 지연은 아래 참조|
|실물 모바일·AWS·장시간·전체 Deep Audit|NOT_RUN|운영 환경 성능이나 안전성으로 확대 해석할 수 없음|

초기 Windows Git Bash 시작은 권한 오류로 INFRA_FAILURE였다. 일반 로컬 권한으로 재개했다. 공통 경계 검사 FAIL은 공용 수치를 엔진에서 콘텐츠 경로로 옮겨 해결했다. 집중 검사 최초 44/46에서 다음 질풍 위치의 난수 진행을 고치고, 대기열에서 분리한 펀치의 충격량은 실제 접촉 틱에서 확인했다. 거인 다발탄의 예상 보정과 반사 버프 fixture, 브라우저의 캐시 키·터치 종료 ID·최대 거리 드래그도 수정했다. 실제 화면에서는 미니맵 겹침, 승인 직후 입력 잠금, 다른 몸체와 겹치는 교사 표식의 좌우 배치를 보완했다.

## 다인전 비교

[원자료](perf.json)에는 비교 전 실패, 평상 구간, 중첩 구간, 캐시 적용 전후가 포함된다. Chrome 157, Intel Iris Xe, 1024×700, 교사 1·학생 1 실제 Pixi 화면과 나머지 WS 수신자로 측정했다. 테스트 전용 빈 전장·고정 HP 100,000·같은 배치와 시드, 20인 balanced 51회·30인 high 81회 평타 명령을 썼다. 비교판에는 전설 효과가 없고 후보에서만 거인 1명과 구체 2개를 동시에 발동했다. 각 표본의 교전은 162틱이다. 이 짧은 단일 표본에서 서로 다른 적중·탄 소멸과 가시 범위 때문에 송신 바이트 차이를 압축 효과로 볼 수 없다.

단위는 ms이며 크기만 수신자당 평균 bytes다. 교사와 학생 열은 프레임 간격 p95 / p99다.

|인원·버전|step p95|snapshot p95|교사|학생|교사 bytes|학생 bytes|
|---|---:|---:|---:|---:|---:|---:|
|20 v36.2|4.33|10.86|17.2 / 18.7|32.6 / 34.0|31,780|27,911|
|20 v36.3|5.62|9.57|17.7 / 33.2|34.6 / 35.1|27,851|26,816|
|30 v36.2|5.83|14.53|17.6 / 19.3|34.3 / 36.1|52,241|45,602|
|30 v36.3|6.57|15.61|33.4 / 34.6|35.5 / 55.3|40,567|38,240|

초기 시험은 fixture가 라운드를 증가시키지 않아 경기 전 TIMEOUT, 다음 SwiftShader 기준판은 76틱에 과부하 1회로 FAIL이었다. 이후 기본 GPU에서 동일 조건으로 양쪽을 측정했다. 기본 GPU 비교에서는 과부하와 스냅샷 교체가 0이었다. Pixi의 24개 점선 호와 모래 띠를 반복 생성하던 경로를 캐시했다. 후보의 평균 draw가 20인 교사/학생 9.48/13.61 → 7.69/11.28, 30인 11.45/18.17 → 9.48/16.17로 감소했다. 30인 호스트 p95는 캐시 전 33.5에서 33.4로 거의 동일했다. 20인 step과 30인 긴 프레임의 증가 원인은 단일 표본으로 확정하지 않는다. 중앙에 30명이 몰리면 일부 이름과 HP가 겹친다.

## 첫 플레이테스트 표본

[합성 표본](../../tests/combat/legendary363-sample.mjs)은 고정 시드 6명이다. 7번의 추첨 기회에서 예고 4회, 의도적으로 획득 3회와 사용 2회로 나눴다. 신라천정 1회에서 실제 흡인 4명 중 3명이 맞았다. 거인 전후 모두 18초 관측 종료까지 살아남았고 평타는 각각 18회 적중했다. 첫 8초는 각각 8회였다. 생존시간의 실제 차이와 탈출 난도는 이 표본으로 판단할 수 없다. 첫 시험값은 조정하지 않았다.

```sh
node tools/ci/plan.mjs origin/main
node tools/ci/quick.mjs
node --test --test-concurrency=2 tests/unit/*.test.mjs tests/roster10/*.test.mjs
node tools/build.mjs
node tests/combat/legendary363-live.mjs canvas
node tests/combat/legendary363-live.mjs pixi
node tests/combat/legendary363-sample.mjs
# $BASE는 기준 SHA의 소스가 담긴 디렉터리, $OUT은 비어 있는 결과 폴더
node tests/combat/legendary363-bench.mjs "$BASE" baseline 20 "$OUT"
node tests/combat/legendary363-bench.mjs . candidate 20 "$OUT"
node tests/combat/legendary363-bench.mjs "$BASE" baseline 30 "$OUT"
node tests/combat/legendary363-bench.mjs . candidate 30 "$OUT"
```
