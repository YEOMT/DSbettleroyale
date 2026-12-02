# v35.9 성능 비교 방법 및 검사 선택

주 비교 기준은 최신 v35.8.1 `b2cc565cb747036c4aae2acd04eeef410cb67642`다. 현재 작업의 시작 시 원격 main에서 재확인한 SHA이며, 임의의 다른 SHA나 `latest`로 바꾸지 않는다.

## 실행할 비교

`.github/workflows/signature359-performance.yml`은 다음 세 Job을 독립 실행한다. 각 Job은 정확한 기준 소스를 Git에서 추출하고, 기준/수정본을 같은 실행기에서 순서대로 각각 한 번만 실행한다.

|환경|참가자|같은 방 경기|모드/추가 관측|
|---|---:|---:|---|
|Canvas low|20|5|SOLO·팀 킬전·점령전, 최후반20→6→5→3→2|
|Pixi balanced|20|5|같은 모드와 최후반 단계|
|Pixi high|30|5|SOLO·팀 킬전·점령전 및 반복|

기존 `recovery356-live.mjs`의 교사1·학생2 실제 브라우저와 가상 학생 입력, 단일 버튼 클릭, 700ms 권위 행동 확인, 20인2.5s/30인8s 측정 구간, 600s 프로세스 제한, 모든 연결·전투·부활·결과·재경기 assertion을 유지한다. 캐릭터별 대표 화면은 별도의 Signature 기능 검사에서 확인한다. 부하 장면은 기존 합법적 5회 증강 선택을 사용하며 HEAVY/RAPID, IMPACT/WIDE, AMPLIFY, GIANT 등을 포함한다. III+III처럼 불가능한 조합을 만들지 않는다.

두 버전의 fixture/계측 파일은 같은 사본과 SHA-256으로 기록한다. 클라이언트/서버 buildId·sourceHash·프로토콜·contentHash·engineRevision의 쌍 정합성을 확인한다. 후보가 최신 소스보다 오래된 빌드이면 실행을 거부한다. 서버·콘텐츠·프로토콜은 `tests/parity/signature359.test.mjs`에서 기준 Git blob 및 파일 목록과 비교한다.

CPU ms/s, RSS/heap/GC, simulation/snapshot p95/p99, 송신량, 수신자별 EVENT/EVENT_BATCH 메시지 수, 세 화면 frame gap/draw p95/p99, Sprite·텍스처·pose·effect·pending 개수와 재경기 후 잔존 자원을 원본 보고서에 기록한다. `eventEnvelopesPerSecond`는 수신자별 메시지 수이며, 하나의 EVENT_BATCH 안의 개별 전투 이벤트 수나 고유 적중 수가 아니다. 자원 개수는 측정 구간 끝의 값이며 할당률로 해석하지 않는다.

빌드·브라우저 시작·정적 이미지 준비 시간은 전체 시도 소요 시간에 포함되지만 전투 CPU/frame 측정 구간에는 포함되지 않는다. 기존 fixture는 시뮬레이션을 멈춘 상태에서 최초 3프레임을 준비한 뒤 실시간 전투를 시작한다. 서버는 배포용 번들을 사용하며, 클라이언트는 같은 소스를 minify한 계측 전용 번들에 관측 bridge와 로컬 WebSocket 주소만 붙인다. 따라서 실제 배포 아티팩트의 최초 기동 시간이나 AWS·공식 Pages 배포 검증으로 해석하지 않는다. 이 작업에서 정식 배포는 NOT_RUN이다.

기능 PASS와 성능 PASS는 분리한다. 20% 초과 악화, 누락 측정, 비교 구간 부족은 PARTIAL이며 실패/타임아웃/인프라 오류를 성공으로 바꾸지 않는다. 한 번의 실행기 표본만으로 반복 재현이나 실제 교실 성능을 주장하지 않는다. 실패가 나오면 원인을 확인한 제한된 후속 시험만 별도로 기록하며, 기존 결과를 덮어쓰지 않는다. 같은 출력 폴더에 이미 comparison.json이 있으면 도구가 재실행을 거부한다.

## 이번에 반복하지 않는 역사적 비교

다음 두 워크플로는 `workflow_dispatch`로 계속 실행할 수 있다. 자동 PR 트리거만 제거했으며 Job·행렬·인원·화질·시간 제한·명령·assertion·아티팩트 보존 설정은 바꾸지 않았다.

- `smooth358.yml`: v35.7 운영 기준과 후보 비교.
- `closure3581.yml`: v35.7 / v35.8 / 후보의 세 버전 비교.

v35.9는 바로 이전 v35.8.1을 기준으로 비교하므로, 매 PR마다 이전 두 세대의 부하 시험까지 중복 실행하지 않는다. 위 역사적 비교를 이번에 실행하지 않았다면 **NOT_RUN**이며 PASS로 합산하지 않는다. 필요할 때 사용자가 또는 원인 분석 범위 안에서 명시적으로 실행할 수 있다. 공통 Quick/Targeted/전투 CI와 기존 v35.4·v35.5·v35.7 기능 회귀 경로 및 assertion은 변경하지 않았다.

## 이전 PARTIAL 위험 보존

v35.8.1 PR #30의 필수 CI 및 45경기 기능은 PASS였으나 성능은 PARTIAL이었다. Canvas20 CPU+16%, snapshot p95+21%, GC+76% 및 일부 Pixi30 점령전 tail·학생 frame gap 악화가 관측됐다. SwiftShader 실행기의 CPU88~97% 자원 경합도 있었다. 이것을 실제 모바일 성능이나 누수 부재의 증거로 해석하지 않는다.

이전 CPU6배+수신지터 시험의 연출 만료 FAIL과 마지막 진단 PASS 역시 함께 유지한다. v35.9에서 이 기록이 자동으로 해결되는 것은 아니다. 실제 모바일, AWS1GB 장시간 및 분리된 서버/브라우저 기기 검사를 수행하지 않으면 NOT_RUN으로 남긴다. 운영 서버에서 무단 부하 시험을 하지 않는다.

## 명령과 출력

배포용 쌍 빌드 후 실행한다. PowerShell 예:

```powershell
$env:POLISH_PLAYERS='20'
node tools/ci/signature359-pair.mjs canvas low
node tools/ci/signature359-pair.mjs pixi balanced
$env:POLISH_PLAYERS='30'
node tools/ci/signature359-pair.mjs pixi high
```

결과는 `artifacts/v35-9/<renderer>-<quality>-<players>/`의 comparison.json, 각 시도 로그 및 live 보고서에 저장한다. 실제 실행 결과와 시간은 최종 PR에서 해당 HEAD의 CI 아티팩트와 함께 보고한다. 이 문서는 방법을 설명하며 미실행 검사를 PASS로 표시하지 않는다.
