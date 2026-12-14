# v36.4.1 검사 소유권과 실행 조건

직접 실행하는 명령과 선택 조건은 [focused.mjs](../../tools/ci/focused.mjs)와 [plan.mjs](../../tools/ci/plan.mjs)에서 관리한다. 아래 표의 과거 버전은 fixture 이름이다. Focused는 PR의 실제 병합 트리에서 **현재 버전**을 검사한다.

| 이전 검사와 고유 검증 | 현행 검사 | 실행 조건 | 담당 경로 |
|---|---|---|---|
| signature359 identity 3개 장면군, 시전자·상대·교사의 확정 접촉과 복귀 | signature-canvas 전체, signature-pixi 접촉, signature-pixi-first/second/third 각 5장면과 impact364-live 표시 | 공유 렌더·전투·시야·관련 fixture | 공격 모션·필수 효과 |
| signature359-performance 두 비교군, 프레임·전송·리매치 자원 | replay와 classroom, Release에서 classroom364 고정 장면과 같은 방·새 방 비교 | 렌더·입력·연결·생명주기, Release는 후보 선택 시 | 학생 성능 |
| recovery356 identity, 비행 중 새로고침 | recovery-canvas / recovery-pixi, controls의 grapple | 공유 렌더·전투, 입력·복구 | 몸체·생명주기 |
| recovery356의 overdrive357 identity 10경로 실제 증강 선택·표시·서버 결과 | tiers-canvas 전체, tiers-pixi와 tiers-pixi-second의 합집합 | 증강·공통 판정·공유 렌더·관련 fixture | 증강 |
| recovery356 paired의 권위 행동·탈락자 무전송·승리와 재접속 | recovery-live의 OVERDRIVE357 성장 판정과 combat/recovery, classroom 20인 3회 | 성장·방·전송·입력·복구 | 연결·결과 |
| overdrive355 balance, 반사·색별 상태·발사 identity | drive-canvas / drive-pixi | 전투·증강·공유 렌더·관련 fixture | 스킬·판정 |
| overdrive355 continuous의 성장 FX·연속 전투 | drive-live, classroom | 해당 증강·성장·fixture | 성장 이벤트 |
| polish354 feedback의 비용·보유 만료와 기절 HUD | controls의 양쪽 renderer | 입력·전투·복구 | 입력 상태 |
| polish354 관전 전환과 팀 결과, 30인 transport | polish-live, transport | 결과·방·전송·관련 fixture | 결과·큐 상한 |
| 공통 브라우저·mode·touch·재접속, 4종 전설과 퀴즈·설정 보존 | 기존 combat/recovery, continuous, touch와 Quick·targeted | UI JS·공통 코드·연관 테스트 | 로비·입력·모드 |
| 반응형·로비·터치 영역·이미지 용량 | lobby, targeted layout | CSS·이미지·UI | 첫 화면·설정 |
| 캐릭터별 권위 판정·대표 화면 | Quick, characters 또는 targeted의 개별 ID, roster10 | 실제 diff와 manifest 역학 비교 | 콘텐츠 |
| ReleaseOps 격리 검증·실패 주입 | 기존 isolated-release와 Quick 선택·집계 계약 | 빌드·의존성·workflow·배포 | 빌드·복구 |

분할된 Pixi 장면은 Quick에서 원래 all과 목록 및 순서가 같은지 검사한다. 각 버전의 전체 품질 조합과 옛 비교군은 원래 workflow의 수동 실행으로 남긴다. 현재 성능 판단에는 [classroom364](../../.github/workflows/classroom364.yml)의 같은 조건 쌍을 사용한다. PR의 짧은 검사로 후보의 10회 시험이나 실물 기기 결과를 대신하지 않는다. 릴리스와 복구는 별도 승인 절차를 유지한다.

## 결과 읽기

- Quick은 변경 계획을 남기고 공통 검증 후 한 번 빌드한다. 문서만 바뀌면 상대 경로와 링크를 점검한다. 캐릭터 수는 manifest에서 계산한다.
- 체크 계획에는 base, PR head, 테스트 대상 SHA와 트리, 하네스, 대상별 선택 사유를 남긴다. 실행 파일과 설정·빌드 변형이 일치하고 배포 파일의 전체 해시를 확인한 경우에만 Quick 빌드를 재사용한다.
- 브라우저 계측용 번들은 매회 로컬 WebSocket 주소와 관찰 코드를 넣어 따로 생성한다. 배포용 빌드와 별도로 영수증에 private-observer 해시를 기록한다. 로비·타이틀·모바일 이미지는 각각 200·300·150 KB를 기준으로 확인한다.
- required-checks는 계획과 선택 결과를 교차 확인한다. 선택된 job의 누락·취소·시간 초과·오류는 실패다. 실제 미선택만 NOT_APPLICABLE이다. 새 source tree의 검증에는 과거 성공을 사용할 수 없다.
- 같은 GitHub 실행에서 일부 job을 재시도하면 변경되지 않은 suite의 기존 영수증은 유지한다. 다시 실행한 suite는 실행 차수별 디렉터리로 분리한 뒤 가장 큰 숫자의 차수만 사용한다. 이름과 본문의 SHA·차수·suite가 불일치하거나 최신 실행이 실패한 경우 성공으로 판정할 수 없다.
- 최초 성능 비교와 기존 실행 시간은 본 패치 보고서에 별도로 기록한다. 비교 가능 여부, 기능, 성능, 실기기 검증은 독립된 판단이다.
