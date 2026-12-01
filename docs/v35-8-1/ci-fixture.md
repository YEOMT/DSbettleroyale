# Exact-base isolated CI fixture

현재 main `213d89a5534e2b9b595717d322edd5a45a0c0e20`의 CI
`45654754647`은 Canvas continuous 실패로 전체 실패했다. 따라서
Paired candidate `45656273507`에서 후보가 만들어지지 않은 것은 정상적인
배포 보호 동작이다. 기존 isolated-release selector는 이 정확한 base의
성공 release.yml 아티팩트만 요구하므로, 이를 고치는 PR의 격리 검사까지
시작하지 못하는 의존성이 생긴다.

이전 SHA를 선택하거나 실패한 CI를 성공이라고 표시하지 않는다.
정확한 후보가 이미 있다면 기존 download 경로를 그대로 사용한다.
없을 때에만 현재 CI의 PR base(또는 main push의 before SHA)를 검증하고
분리된 detached worktree에서 그 SHA의 실제 client/server와 세 URL 변형을
빌드한다. 게임 코드는 수정하지 않고 원본 lockfile로 npm ci를 수행한다.
빌드 전후 clean source, 같은 sourceHash/buildId, 실제 Docker image ID를 확인한다.

이 입력은 `CI_FIXTURE_NOT_DEPLOYABLE`이며 전체 CI 상태는 `NOT_RUN`이다.
별도 `fixtureChecks`만 실제 세 변형의 브라우저 검사 PASS를 기록한다.
기존 image/health/version/Origin/teacher+2students/lifecycle와 observer-loss
실패 주입 assertion을 모두 실행한다. Docker 1GB/2CPU, 10분 Job 제한,
기존 각 검사 deadline과 preinstalled Chromium 경로를 유지한다.

production inspect/seal, receipt 검증, Python host가 이 marker를 명시적으로
거부한다. 격리 결과도 `github-actions-ci-fixture`로 구분되어 production의
검증 영수증으로 재사용할 수 없다. release.yml, trustedRun, promote/rollback,
Secrets, AWS 및 Pages 설정은 변경하지 않는다. 실제 정식 후보는 사용자
병합 후 성공한 main CI와 기존 Paired candidate를 통해서만 생성된다.

로컬에서는 fixture 경계 단위 검사를 수행한다. Docker fallback 및 기존
실패 주입의 실제 실행 결과는 해당 PR의 isolated-release Job에 기록한다.

로컬 관련15개 검사 중14 PASS, 기존 Bash 검사는 Windows sandbox의
NtCreateDirectoryObject 접근 거부로 INFRA_FAILURE였다. 해당 한 건만
권한 있는 실행으로 재검증하여 PASS(1.221s)했다. 새 fixture3개 검사는
보강 후 PASS(742.808ms), Python host의 bundle/receipt 거부 검사1개는
PASS(39ms)다. 실제 Docker fallback은 로컬 NOT_RUN이며 CI로 확인한다.
후속 독립 검토에서 fixtureChecks 재포장도 거부하도록 보강했고 해당 신규
3개 검사 PASS(500.743ms), Python1개 PASS(32ms)를 확인했다. 단순 marker
삭제만으로 전체 CI나 정식 배포 검증을 통과할 수 없음을 별도로 검사한다.
