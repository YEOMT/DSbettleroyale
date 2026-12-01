# v35.8.1 Stability Closure — 검증 기록

현재 상태: **PARTIAL / Draft**, 출시 완료 또는 장시간 안정성 PASS가 아니다. 최종 원격 CI 및 세 버전 비교 결과는 이 보고서와 PR에 추가한다.

## 기준과 보존

- 시작 시 원격 main: `213d89a5534e2b9b595717d322edd5a45a0c0e20`(v35.8).
- 읽기 전용 운영 `/version`: `5585c8ca5f262d51e3732fb2115bab6e660fefd5`(v35.7). 두 버전이 서로 다름을 확인했다.
- 작업 브랜치: `codex/v35-8-1-stability-closure`. 기존 작업과 실패 기록을 보존한다.
- contentHash: `50bf66b2cf37e2bf137e107715510d4393aa5110f3787a5c0b5162ca09788598`. 엔진/콘텐츠/프로토콜과 root index.html은 수정하지 않았다. 86종, 증강, 60Hz/20Hz, 품질/FPS, 과부하 기준과 전투 수치는 그대로다.
- AWS·Pages·Firebase·Secrets·서버 설정·main은 변경하지 않았다.

## 확인된 결함과 최소 수정

1. **공격 pose의 생명 연결 오류**: main CI `45654754647`의 Canvas continuous에서 핵주먹 life2 공격 이벤트를 받았지만, Timeline의 이전 life1 화면을 처리할 때 새 pose를 삭제했다. 아직 보여주지 않은 새 생명의 이벤트를 짧은 기존 유효기간 안에서 보관하며, 이전 생명에는 그리지 않는다. Timeline의 접촉 FX에서도 동일한 생명 전환 삭제가 재현되어, 최신 권위 생명이 정확히 일치하는 아직 미래의 이벤트만 보관하도록 수정했다. 실제 death/new-life 상태와 reset은 여전히 정리한다. 공격·피격·벽의 기존 강도/시간, 500ms 수신 신선도 및 750ms 원천 이벤트 제한은 늘리지 않았다.
2. **Sprite 반환 기본값 차이**: 재사용 객체의 blendMode를 fresh Sprite와 같은 `inherit`로 복원했다. 풀의 64개 상한, 렌더 순서, 자원 해제와 그래픽 품질은 유지한다.
3. **snapshot 캐시의 확인된 비용**: 고정된 세 번의 개별 측정에서 20인 farm tuple 캐시의 CPU와 tail 비용이 반복 악화했다. 그 직렬화 캐시만 v35.7의 native JSON.stringify 경로로 되돌렸다. Timeline 인덱스와 Sprite 풀은 유지한다. 바이트·순서·학생별 가시성은 동일하다. 전체 게임 과부하의 원인이라고 단정하지 않는다.
4. **정확한 기준 SHA의 격리 CI fixture**: main CI 실패로 exact `213d89a` Paired candidate가 생성되지 않았다. 같은 SHA를 별도 실행 환경에서 빌드하는 비배포용 fixture를 추가했다. 기존 main CI는 NOT_RUN으로 보존하고, 실제 3개 variant·격리·실패주입을 모두 실행한다. 운영 검사/봉인/서버 적용은 이 fixture를 거부한다. 다른 SHA 대체, 가짜 candidate PASS, 운영 인증 완화는 없다. 상세: [ci-fixture.md](ci-fixture.md).

## 로컬 실행 결과

|검사|결과|시간/근거|
|---|---|---|
|새 생명 pose 회귀 RED|FAIL 1 / PASS 2|114.6ms, 원인 재현|
|pose 수정 후 새 4 + 기존 32|PASS 36|1.914s|
|최종 pose/server/pool 집중|PASS 9|1.750s|
|fresh/reused Sprite 및 기존 풀|PASS 4|1.708s|
|세 버전 비교 도구 단위|PASS 3|0.287s|
|CI fixture JS/Python 부정 검사|PASS 3 + 1|0.501s + 0.032s|
|기존 ReleaseOps 관련|PASS 12|최초 Bash 실행 권한 INFRA_FAILURE 1건 보존, 해당 검사만 재실행 PASS 1.221s|
|Quick 공통|PASS 508|268.460s; 후속 Timeline 수정은 집중 9검사 및 최종 CI로 확인|
|Timeline 새 생명 FX 및 기존 contact/cache|PASS 9|0.192s; 수정 전 deterministic fixture FAIL 보존|
|최종 paired build|PASS|Timeline 수정 포함 Vite 7.74s; 이전 build8.59s도 보존|
|Canvas 실제 3화면 / 6공격 / 2재경기|PASS|30.589s|
|Pixi 실제 3화면 / 6공격 / 2재경기|PASS|28.588s|
|Canvas low 실제 벽/반사/몸체 12장면|PASS|35.127s|
|Pixi low 실제 벽/반사/몸체 12장면|PASS|40.040s|
|강한 지연 Canvas 첫 실행|FAIL|30.553s; 핵주먹 자기 화면 첫 관측이 수신 704ms 뒤라 기존 만료 기준 초과|
|강한 지연 Pixi 첫 실행|FAIL|몸체는 관측, 확정 접촉 FX 관측 실패; 보고서 별도 보존|
|Canvas 첫 진단 실행|FAIL / INSUFFICIENT_TRACE|접촉 FX 실패, 짧은 ring에 원인 시점이 남지 않음|
|Canvas 마지막 진단 실행|PASS / 전체 스트레스 PARTIAL|47.240s; event-centred trace 추가, 앞선 실패를 대체하지 않음|
|실물 태블릿 / AWS 1GB 장시간|NOT_RUN|기기 접근 없음 / 운영 부하 시험 미승인|

지연 조건은 동일 PC의 세 브라우저에 CPU 6배 throttling 및 순서가 보존된 25/110/40/160ms 수신 지연이다. 입력/서버 판정/관측 assertion/대기시간/인원/화질을 바꾸지 않았다. 마지막 진단 성공만 골라 강한 지연 전체를 PASS로 처리하지 않는다. 상세 원인·관측 시간은 pose-diagnostics.md에 기록한다.

실행 명령: `node tools/ci/plan.mjs origin/main`, `node tools/ci/quick.mjs`, `node tools/build.mjs`, `node tests/combat/live-feel.mjs canvas|pixi`, `node tests/combat/recovery356-identity.mjs canvas|pixi low`, `node --expose-gc tools/performance/closure3581-ablation.mjs [--snapshot-only]`. 브라우저 시험은 `CLASSROOM_BUNDLE=1 LOAD_BUILT=1 PLAYWRIGHT_CHANNEL=msedge`로 배포용 빌드를 사용했다.

## 개별 최적화 비교

아래는 전체 플레이 FPS가 아닌 동일한 부품 작업량의 중앙값이다. 모든 샘플과 RSS/heap/GC/바이트는 [ablation 원자료](evidence/ablation/README.md)에 있다. 최초 Sprite parity 실패도 보존했다.

|측정|v35.7|v35.8|v35.8.1|판정|
|---|---:|---:|---:|---|
|Timeline CPU ms|1938|1016|1031|캐시 유지; natural GC 17→10|
|Sprite CPU ms|344|188|250|풀 유지; v35.8 대비 +33% 위험 보존|
|Sprite 생성 횟수|24000|120|120|활성 최대120, reserve64, reset 후0|
|20인 인코딩 CPU ms (최종)|938|1251|1063|v35.8 대비 -15.0%|
|30인 인코딩 CPU ms (최종)|1579|1843|1702|v35.8 대비 -7.7%|
|20인 snapshot p95/p99 ms|2.619/7.281|3.618/8.368|3.411/8.664|p99 개선 아님|
|30인 snapshot p95/p99 ms|4.785/8.310|4.366/8.331|4.508/8.910|tail 개선 아님|

최종 v35.7/v35.8.1 serializer는 소스가 동일하지만 시간은 다르다. JIT/GC/시스템 편차를 포함하며 전체 성능 판정은 PARTIAL이다. 같은 작업량의 송신 바이트 20인218235090 / 30인463070440는 모두 동일하다.

## 최종 CI와 세 버전 실제 브라우저 비교

대기 중. 세 버전에 같은 fixture를 적용하고 각각 한 번씩 실행한다. Canvas low20×5, Pixi balanced20×5, Pixi high30×5; 학생2/호스트1 실제 브라우저와 나머지 동일 가상 입력이다. 기존 모든 assertion과 프로세스별 600s 제한을 유지한다. 세 버전 실행을 위한 별도 job의 20분 한도는 개별 시험 대기시간 연장이 아니다.

`tools/ci/closure3581-triple.mjs`가 배포용 buildId/sourceHash 쌍을 확인하고 전체 시도·CPU/RSS/heap/GC/step·snapshot p95/p99/네트워크/프레임 p95/p99/입력 지연/큐/재경기 자원을 저장한다. 20% 이상 악화는 위험으로 분류한다. 서버와 브라우저가 같은 실행기에 있어 자원 경합을 배제했다고 주장하지 않는다.

## 남은 위험과 종료 판단

- 강한 CPU·수신 지연에서 기존 이벤트 유효기간 안에 그리지 못하는 실패가 남아 있다. 만료 연출을 강제로 재생하거나 수명을 늘려 숨기지 않았다. 첫 프레임 지연의 정확한 원인은 모든 실패에서 확인된 상태가 아니다.
- 직렬화 CPU 개선은 실제 전체 서버/학생 프레임의 개선 보장이 아니다. p99 및 Sprite CPU 위험을 따로 기록한다.
- 필수 CI, 20/30인 5회 반복, 결과 수신·자원 정리의 최종 결과 전에는 완전한 안정화/정식 배포 가능으로 선언하지 않는다.
- 물리 기기, 실제 AWS 1GB 및 별도 기기 간 장시간 시험은 NOT_RUN이다. 이전 버전의 실패·미검증 기록을 삭제하지 않는다.
