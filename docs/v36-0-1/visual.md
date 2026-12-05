# v36.0.1 시각 폴리싱 검증

## 변경과 보존

- 집게사장 회전은 20Hz `rw.sourceTick`의 계단을 그대로 각도로 사용하던 경로를 수정했다. 기존 보간 버퍼 안의 위상을 렌더 시간으로 소비하되, 서버에서 확인된 진행량을 넘지 않는다. 동일 60Hz 표본에서 기존 0/0/1.44rad 변화가 0.48rad씩 이어진다. 스냅샷 정지 시 추가 진행하지 않으며 시간정지·일시정지·기절·사망·생명 교체·150틱 만료를 따른다. 위치·이동속도·24틱 피해 주기는 변경하지 않는다.
- 키라 경고 원은 `bombMark.radius`의 실제 `R.sized` 결과를 사용한다. 현재 표식 대상의 좌표를 따르며 3→2→1에 대비 높은 바탕과 마지막 초 강조를 적용한다. 원래 수명 안의 확정 폭발 이벤트만 짧은 중심부 강조를 만든다.
- 니카 원형 게이지·양쪽 범위선은 서버 `hold.start/end/range/width`를 따른다. 최대 충전 강조는 최초 8틱에 한정한다. 실제 확정 `rw:elastic-charge` 이벤트의 원래 430ms 수명 안에서 짧은 신장·복귀를 그린다. 피해·넉백·범위·차징시간은 그대로다.
- 집게 접촉은 실제 양수 피해 및 source/target life가 일치하는 이벤트만 사용한다. 망치/다트 표시도 실제 서버 콤보와 대상 생명·만료를 확인한다. 크레파스 보라탄은 기존 `overdriveShot`의 보라 몸체·밝은 외곽선을 보존하며 중복 외곽선을 추가하지 않는다.
- 더 월드 외곽선/남은 시간, 실제 MJ pulse 강조, 초신성 단일 짧은 대시 잔상, 푸른 맹수 기존 초록 도형 대비를 보완했다. 추가 파티클·필터·텍스처·전투 판정·AttackPoses 수명 변경은 없다. 회전 캐시는 참가자당 최대 1개이며 만료·생명 변경·화면 reset에서 제거된다.
- 선택 P2 중 푸른 맹수 HP 소모 전용 pulse는 wire에 확정 소모 tick이 없어 추정하지 않고 제외했다. 초신성 파동의 추가 연출도 기존 발사 경로를 보존했다.

## 실행 기록

브라우저 시간은 기존 harness의 `ms` 기록(준비·검사 본문, 마지막 teardown 제외)이다.

| 검사 | 결과 | 실행 시간 / 근거 |
|---|---|---|
| 기존 v36.0 controls + 시각 단위 | PASS 12/12 | 0.304초 |
| 중복 보라탄 경로 제거 후 시각 단위 | PASS 5/5 | 0.190초 |
| Canvas 3화면 첫 실행 | FAIL | 55.269초. 니카/월드·MJ/키라·집게/초승달 3경기 및 Results/Rematch cleanup PASS. 추가 다트 fixture가 `aim`만 변경하여 실제 tap의 마지막 이동방향과 달랐다. 게임 입력 규칙을 변경하지 않고 실제 왼쪽 드래그로 교정. `browser-canvas/report.json` 보존. |
| Canvas combo 집중 실행 | FAIL | 29.157초. 망치·다트 1/2 표시 및 3타 소비 PASS. 보라탄 probe가 기존 `overdriveShot`의 조기 반환 경로 대신 새 중복 helper 색을 검사했다. 중복 helper를 제거하고 기존 실제 painter 관측으로 교정. `browser-canvas-combos/report.json` 보존. |
| Canvas 보라탄 집중 검사 | PASS | 18.098초. 공격자·상대·호스트 모두 실제 보라탄의 기존 외곽선 출력 확인. `browser-canvas-crayon/report.json`. 앞서 PASS 장면은 반복하지 않았다. |
| Pixi 교사 1·학생 2 전체 | PARTIAL | 64.771초. 자동 함수/상태 assertion과 동일 방·동일 참가자 5경기 Results/Rematch마다 sprites/textures/motions=0 PASS. 그러나 PNG 직접 확인에서 Kira 숫자 위에 fg 배경 원이 그려지는 실제 레이어 결함 발견. 최초 report의 PASS는 기존 assertion 결과로 보존하며 화면 전체 PASS로 해석하지 않는다. `browser-pixi/report.json`. |
| Pixi Kira 레이어 단위 | PASS 1/1 | 0.090초. 숫자 label만 기존 fg의 자식으로 옮겨 배경 위에 배치. 같은 label 재사용 확인. 실제 화면 픽셀 확인은 후속 집중 검사. |
| Pixi Kira-only 최종 화면 | PASS | 21.393초. 교사·학생 2명의 실제 label 영역 스크린샷에서 밝은 숫자 픽셀 149/148/151(기준 >60), label.parent===fg 확인. 실제 폭발 피해·표식 종료·Results/Rematch 자원 정리 PASS. `browser-pixi-kira/report.json`, `kira-warning.png`. 5경기는 반복하지 않았다. |
| World 남은시간 최종 좌표/생명 경계 | PASS 1/1 | 0.139초. 기존 이름 행과의 겹침을 피한 위치 변경 후 해당 단위만 실행. Pixi 전체 이후 표시 위치만 변경했으며 브라우저 전체를 반복하지 않았다. |
| 최초 2회 브라우저 시작 | INFRA_FAILURE | sandbox Playwright 실행 파일 미설치 / localhost 접근 제한. 게임 assertion 실행 전. 설치된 Edge와 승인된 로컬 실행으로 해결. |
| 실물 모바일·태블릿 | NOT_RUN | 원격 실기기 없음. |

실제 브라우저는 교사 1명·학생 2명, 원래 서버 판정, 브라우저 버튼/키 입력으로 실행한다. 추가 fixture는 동일 ACTION seq가 서버 큐에 도착한 것을 확인하고 진행한다. 기존 3경기 PASS는 Canvas 후속 검사에서 반복하지 않았다. **Canvas는 3+1+1 집중 실행의 합이며 같은 방 5연속 통과로 주장하지 않는다. Pixi는 같은 방 5연속 경기/정리 검사가 통과했지만 Kira 화면 결함은 별도로 수정/검증한다.** 스크린샷은 `artifacts/v36-0-1/browser-canvas/{nika-charge,kira-warning,crab-spin}.png`, 콤보는 `browser-canvas-combos/combo-marks.png`, Pixi 전체 이미지는 `browser-pixi/`에 있다. Nika/Kira/Crab/콤보 PNG를 직접 열어 확인했다.

실행 명령(Windows 로컬 Edge):

```powershell
$env:PLAYWRIGHT_CHANNEL='msedge'
node tests/combat/legends361.mjs canvas
node tests/combat/legends361.mjs canvas combos
node tests/combat/legends361.mjs canvas crayon
node tests/combat/legends361.mjs pixi
node tests/combat/legends361.mjs pixi kira
node --test tests/unit/legends360-controls.test.mjs tests/unit/legends361-visual.test.mjs
```

### 짧은 Pixi 관측치

동일 실행에서 painter 관측 probe를 포함한 값이다. draw는 최초 최대 240개 표본, frame gap은 종료 직전 최대 180개 표본이므로 서로 다른 구간이다. 기준 버전 A/B가 아니며 20인 성능 또는 개선율로 해석하지 않는다.

| 화면 | draw p95/p99 ms | frame gap p95/p99 ms |
|---|---:|---:|
| 학생 1 | 8.10 / 20.30 | 19.20 / 34.70 |
| 학생 2 | 9.00 / 17.80 | 18.50 / 20.00 |
| 호스트 | 7.40 / 15.80 | 17.60 / 18.60 |

단위 시간/그리기 관측은 기능 증거이며 실물 FPS나 20인 성능 개선 주장으로 사용하지 않는다. 프로젝트 공통 검사와 20인 성능 결과는 통합 보고서에서 별도로 기록한다.

숫자를 가리던 원본 Pixi 장면과 수정 후 실제 장면: [수정 전](kira-pixi-before.png), [수정 후](kira-pixi-after.png). 두 장면은 합성 학생의 로컬 시험 화면이다.

최종 Kira PNG도 직접 열어 숫자가 선명하게 보이는 것을 확인했다. 학생 1의 동일 label 영역(390,175,19×38) 밝은 픽셀은 수정 전 0 → 수정 후 149였다. 이 화면 결함은 함수가 호출됐다는 사실만으로 검증을 끝내지 않고 실제 출력 픽셀을 확인하여 발견/수정했다. 이전 Pixi PARTIAL 기록은 보존한다.
