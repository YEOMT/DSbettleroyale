# v36.2 성능 비교 기준

PR #35의 [첫 시그니처 성능 검사](https://github.com/YEOMT/DSbettleroyale/actions/runs/48970694536)는 세 조건 모두 `GAMEPLAY_FINGERPRINT_CHANGED contentHash`에서 중단됐다. v35.8.1과 v36.2는 86종과 91종으로 콘텐츠가 달라 후보 전투 표본이 0개였다. 당시 결과는 INFRA_FAILURE, 성능 비교는 NOT_RUN으로 보존한다.

## 한 워크플로에서 두 쌍을 독립 실행

| 잡 | A | B | 동일성 조건 |
| --- | --- | --- | --- |
| `paired` 역사적 비교 | v35.8.1 병합본 `b2cc565cb747036c4aae2acd04eeef410cb67642` | v35.9 병합본 `85f10af366a547b0c4b4eb1f7c65ade66471a81a` | 양쪽 `50bf66b2…`, 엔진 `v35.7-authority-1-overdrive-ii` |
| `upgrade` 이번 변경 | v36.1 병합본 `2d55aafba81cda39a935af72e8ce279b14e55ec3` | PR의 실제 HEAD | 양쪽 `a3b2ee6b…`, 엔진은 A `v36.0-authority-1-legends`, B `v36.2-authority-gauntlet`로 각각 고정 |

두 쌍 모두 프로토콜 33, 콘텐츠 해시 전체 일치 및 쌍별 고정값을 검사한다. 각 빌드의 클라이언트와 서버는 buildId·sourceHash·protocolVersion·contentHash·engineRevision이 모두 일치해야 한다. 소스 해시도 각 작업 디렉터리에서 다시 계산한다. 검사를 두 빌드의 실측 전에 완료한다. 비교 쌍 사이에서는 클라이언트와 서버를 교차 연결하지 않는다.

기존 PR 경로 필터와 수동 실행, 읽기 권한, 제한 시간, 실패 수집 및 세 행렬은 유지한다. `paired`는 두 병합본의 런타임을 모두 아카이브에서 빌드하고 `upgrade`는 A만 아카이브에서 빌드한다. 현재 측정용 테스트 모듈만 아카이브에 복사하며 SHA-256으로 같은 파일인지 확인한다. 두 잡은 동일한 단계와 조건을 사용하며, 실행 결과는 별도 아티팩트에 넣는다.

## 실제 측정 단위

- 같은 러너에서 A와 B를 순서대로 한 번씩 실행한다. 각 조건에서 같은 방 5경기를 솔로, 팀전, 점령전, 솔로, 점령전 순으로 진행한다. Canvas low 20인, Pixi balanced 20인, Pixi high 30인이다. 호스트 1명과 학생 2명은 브라우저, 나머지 학생 18명 또는 28명은 합성 접속이다.
- 맵 인덱스 0 및 별도 X자 점령전, `upgrade-fixed-1`~`upgrade-fixed-5` 시드와 같은 입력 시나리오를 쓴다. 각 라운드의 순서·모드·인원·참가 순서별 캐릭터 및 증강 경로를 비교한다. 양쪽 실시간 시나리오의 클릭 시점과 실제 입력 전달 간격은 러너의 지연 영향을 받는다.
- 20인 첫 솔로는 20→6→5→3→2명 단계를 포함해 총 9개 구간이다. 30인은 5개 구간이다. 각 경기에서 실제 공격·스킬 실행, 해당 모드의 부활·결과 및 메모리 정리 검사도 기존 기준을 유지한다. 과부하 보호와 60 Hz·20 Hz 설정은 바꾸지 않는다.
- `upgrade`는 테마를 기본으로 켜고 서버 환경변수 `GAUNTLET_ENABLED=false`로 건틀렛이 발생하지 않는 동등 구간을 측정한다. 건틀렛 노출·장착 비용 및 전장 그림 자체의 켬/끔 비용은 동일 v36.2 빌드의 별도 집중 측정으로 분리한다.
- 아티팩트별 `comparison.json`에는 두 SHA, 빌드 정보, 각 실행의 상태, 생명주기, 측정 구간 및 지표별 악화가 기록된다. 20% 초과 악화와 누락값은 별도 표시한다. 완주를 곧바로 성능 PASS로 판정하지 않는다. 실기기·AWS·독립 기기 간 전송 상태는 이 비교로 검증하지 않는다.

재현 시 저장소 루트에서 Node 24와 프로젝트 의존성 및 Playwright 브라우저를 준비한다. 아래는 새 출력 디렉터리에서 Pixi high를 확인하는 예다. 같은 출력을 덮어쓰지 않는다.

```powershell
$env:POLISH_PLAYERS='30'
$env:POLISH_ROUNDS='5'
$env:PLAYWRIGHT_CHANNEL='chromium'
$env:RECOVERY356_PROFILE='1'
$env:LOAD_MEMORY_DIAGNOSTIC='1'
$env:NODE_OPTIONS='--expose-gc'
node tools/ci/signature359-pair.mjs pixi high history
node tools/build.mjs
node tools/ci/signature359-pair.mjs pixi high upgrade
```
