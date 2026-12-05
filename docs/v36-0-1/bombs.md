# 수동 기폭·키라 범위 검증

실물 학생 반응시간을 측정한 결과가 아니다. Windows Edge/Canvas의 실제 CDP 터치를 사용해, 선언한 재입력 간격에서 기존 폭탄의 활성 여부를 확인했다. 실물 기기는 NOT_RUN이다.

| 항목 | v36.0 | v36.0.1 |
|---|---|---|
| 다이너마이트 비행 | 42틱 / 0.7초 | 동일 |
| 착지 후 유지 | 없음 | 42틱 / 0.7초 |
| 다이너마이트 자동 폭발 | 42틱 / 0.7초 | 84틱 / 1.4초 |
| 탄산탄 속도·사거리 | 16.2 / 720 | 동일 |
| 탄산탄 무충돌 종점 | 기본 45틱에 폭발 | 같은 45틱에 정지, 30틱 후 폭발(총75틱 / 1.25초) |
| 탄산탄 적·벽 접촉 | 즉시 폭발 | 동일 |
| 피해·폭발 반경·넉백·쿨타임·벽 차단 | 기존 값 | 동일 |

추가 수치 필드는 `emoji-039.skill.landedFrames=42`, `autoExplodeFrames=84`, `emoji-072.skill.rangeHoldFrames=30`뿐이다. 비행/투사체 규칙을 재작성하지 않았다. 탄산탄은 사거리 종료 분기만 기존 엔티티를 정지시키므로 ID·cast·life를 유지하고, 추가 발사 이벤트/입자/엔티티를 만들지 않는다. 재입력, 자동 만료, 사망, 생명 변경, 재경기 모두 기존 종료/정리 경로를 사용한다.

키라 `bombMark.radius`는 서버의 `R.sized(context, skill.radius)`를 전달한다. 기본 240, 기존 EXPANSION III 적용 시600이며 실제 폭발 FX와 같다. 기본 피해100, 기존 EXPANSION III의 부가 피해 증가가 적용된105.5도 그대로다.

## 실행 기록

- **PASS — 기준 동작 재현:** 유효한 첫 ACTION이 서버에 도착한 뒤 다이너마이트는42틱, 탄산탄은45틱에 만료했다. 첫 터치 호출부터 두 번째 호출까지 실제956/981ms였으며, 두 번째 실제 터치에서는 이미 COOLDOWN이었다. 새 ACTION이나 수동 폭발은 없었다. `artifacts/v36-0-1/bombs-baseline/report.json`, 28.89초. 이는 기존 창이 해당 통제 간격보다 짧다는 증거이며 학생 전체에게 사용 불가능하다는 결론이 아니다.
- **FAIL 보존 — 최초 계측 설정:** 읽기 전용 ES module namespace에 trace 배열을 쓰려고 한 시험 코드가 ACTION 전송 전에 예외를 냈다. `window`의 시험 전용 저장소로 수정했다. `setup-failure.json`, `ready-tap-failure.json`, `probe-namespace-failure.json`.
- **PARTIAL 보존 — locator 자동 대기:** 비활성 버튼에 `locator.tap()`을 사용하자 쿨타임 종료까지 자동 대기해 재입력이 아닌 새 발사가 됐다. 해당 결과는 사용성 PASS로 취급하지 않는다. `locator-autowait-partial.json`. 이후 CDP touchStart/touchEnd로 실제 입력 시점을 기록했다.
- **FAIL 보존 — 후보 관측 지연:** 재시전 상태를 확인한 뒤800ms를 기다리는 첫 후보 시험은 관측 오버헤드 때문에 두 번째 터치 호출이 첫 호출의1361ms 뒤로 밀렸다. 이전 snapshot에서는 활성 상태였지만 처리 시점에는84틱 자동 폭발이 끝났고, 수동 기폭 ACTION은 생성되지 않았다. `artifacts/v36-0-1/bombs-candidate/observer-delay-failure.json`, 23.05초. 창을 연장하지 않았다. 최종 시험은 최초 터치 기준800ms를 예약하고, 중간 브라우저 조회 대신 실제 pointerdown/up 상태를 수집한다.
- **PASS — 관련 단위67건:** `node --test tests/unit/bombs361.test.mjs tests/unit/reworks360.test.mjs tests/unit/overdrive355.test.mjs`, 1.49초. 42틱 착지/84틱 자동,45+30틱 종점, 비행·착지 중 수동 기폭, 중복/오래된 cast 거부, 생명·사망·재경기 정리, 범위 경계·엄폐·단일 폭발을 검사했다.
- **FAIL→수정 후 PASS — 키라 증강 시험 설정:** EXPANSION의 경로 이름을 바로잡은 뒤 피해를100으로 가정한 추가 assertion이 실패했다(실제105.5). 기존 증강 부가 효과를 포함해 정확히105.5/반경600을 검사하도록 수정했다. 해당 집중1건 0.45초. 게임 수치를 변경하지 않았다.
- **PASS — 최종 후보 실제 터치·재시전:** `node tests/combat/bombs361.mjs candidate`, Edge/Canvas, 18.56초. 두 캐릭터 모두 첫 ACTION seq1과 동일 life0/connection epoch1의 일치하는 castId 재입력 seq2를 서버가 수락했다. 현재 위치에서 한 번만 수동 폭발하고 버튼은 COOLDOWN으로 돌아갔다. 각 경기의 결과·같은 방 재경기까지 정상이고 브라우저 오류는0건이었다. `artifacts/v36-0-1/bombs-candidate/report.json`.
- **PARTIAL — 엄밀한 동일 간격 전후 비교:** 최종 시험의 터치 호출 간격은808/804ms지만 실제 pointerdown 간격은 다이너마이트633ms, 탄산탄800ms였다(최초 CDP 전송 지연 차이). 다이너마이트는 발사 후37틱의 비행 중 수동 기폭이며, 착지 후42~84틱 창은 단위 검사로만 확인했다. 탄산탄은 발사 후47틱에 종점에서 기폭해 실제 추가30틱 창을 확인했다. 두 캐릭터 모두 실제800ms 동일 조건을 달성했다고 표현하지 않는다. 이 차이를 감추려고 추가 반복하지 않았다.

생략된 장시간·실물 기기·운영 AWS 시험을 PASS로 간주하지 않는다.
