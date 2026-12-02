# v35.9 Visual Signature Profile 적용 목록

기준 main: `b2cc565cb747036c4aae2acd04eeef410cb67642` (v35.8.1). 활성 86종과 contentHash `50bf66b2cf37e2bf137e107715510d4393aa5110f3787a5c0b5162ca09788598`를 보존한다. 아래 목록은 최종 manifest의 실제 평타·스킬 메타데이터로 초기화한 클라이언트 표시 전용 데이터이며, 서버 수치 생성물이 아니다.

## 공통 연결과 한계

- 기존 AttackPoses active/hurts/walls/contacts를 재사용한다. 캐릭터별 새 Map·Sprite·타이머를 매 프레임 생성하지 않고, 정적 프로필과 재사용 wave/output 객체만 참조한다.
- 공격 수명 quick85/slash105/heavy205/recoil160/burst100/orbit100/field130/travel95ms, 피격80/105/135/160ms, 실제 벽175ms, 반사110ms, 접촉 압축100ms를 유지한다. 기존500ms 수신·750ms 원천 신선도, life/seq/cast 중복 거부와 clear/reset도 그대로다.
- 시전 전조는 이미 있는 권위 windup 이펙트를 유지한다. 몸체 모션의 준비·실행·복귀는 실제 실행 이벤트 이후 기존 짧은 시간 안에서 나눈 시각 곡선이다. 입력 선딜·자동 연사·가짜 발사 이벤트를 만들지 않는다.
- 피격은 실제 HP 감소와 confirmed 이벤트에만 연결한다. 순수 보호막 흡수는 기존 rim, 반사는 기존 reflection, DOT는 기존 짧은 flash를 유지하며 반복 whole-body hurt를 추가하지 않는다. 실제 벽 충돌은 기존 heavy-wall 이벤트만 인정한다.
- incoming-hit는 피해를 준 공격의 프로필을 선택한다. 실제 `ranged-basic`, `basic-*`, `body-check`, `ranged-power`, `rw-projectile`, `rw:*`, `skill-*` 및 명시된 actualKind를 분류한다. 실제 스킬의 `finisher`, `fire-impact`, 검성·영혼검사·핵주먹·불도저·아이스킹의 정확한 TYPE:SUB는 해당 skill metadata와 일치할 때만 분류하며, 다트 중앙타는 `dart-haste`의 평타로만 인정한다. 모호한 native TYPE:SUB는 양쪽 접촉 특성이 같을 때만 공통 프로필을 쓰며, 그 밖에는 기존 중립 확정 접촉으로 폴백한다. 새 생명·다른 생명의 외형을 잘못 참조하지 않는다.
- 물리 탄환·화살·압정의 pTrail 색은 속성 판정에 쓰지 않는다. 실제 상태이상·ARCANE/ICE/NOVA/STING/마안 metadata만 에너지로, 실제 bounce는 탄성으로, 탱커 대지 진압/초중량 펀치는 중량으로 구분한다. 색상 자체는 그대로 유지한다.
- 출력 offset/rotation/squash는 기존 상한(최대10 CSS px, 벽4 CSS px, radius×.30, 회전±.18rad, 압축[-.22,.26]) 안에 있다. 좌표·조준·반경·피해·넉백을 변경하지 않는다.
- WIDE/GIANT의 실제 범위·투사체 반경, MULTI/MULTICAST 탄수는 기존 표시 경로가 그대로 사용한다. HEAVY/AMPLIFY의 확정 피해는 기존 impactLevel로 반응 강도를 선택하며 RAPID도 한 actor당 현재 envelope 하나만 유지한다.
- 단위 검사에서 곡선 차이·수명·권위 방향·원본 데이터 불변·동일 객체 재사용을 확인했다. 실제 3화면 브라우저 관측과 성능 결과는 별도 보고서/PR의 실행 결과이며 이 목록만으로 PASS를 주장하지 않는다.

## 집중 15종

모든 공격은 공통 보간 코드 한 개를 사용한다. 다음 차이는 ID별 전투 코드 복제가 아닌 정적 정규화 keyframe 데이터다. 피격 compression/rebound/settle 시점은 0~1 비율이며 기존80~160ms를 늘리지 않는다.

|ID|캐릭터|몸체 곡선/접촉 모티프|피격 위상|실제 기술 유지|
|---|---|---|---|---|
|emoji-006|검성|silver-cut / silver-cut|0.08 → 0.32 → 0.6|orbit-finisher|
|emoji-004|공허 암살자|void-needle / needle|0.06 → 0.25 → 0.52|blink-finisher|
|emoji-133|영혼 검사|soul-arc / soul-arc|0.16 → 0.42 → 0.74|soul-dash|
|emoji-025|핵주먹|fist-drive / fist|0.2 → 0.52 → 0.8|front|
|emoji-140|짐승형 거인|beast-mass / mass|0.24 → 0.58 → 0.83|rock-fan|
|emoji-033|불도저|plow-brace / plow|0.22 → 0.55 → 0.86|plow|
|emoji-023|헤드슈터|precision-sight / sight|0.07 → 0.22 → 0.48|sniper|
|emoji-087|사냥꾼|arrow-release / barb|0.09 → 0.28 → 0.56|hunter-mark|
|emoji-034|볼링 챔피언|bowling-roll / spin|0.21 → 0.48 → 0.77|bowling-strike|
|emoji-003|대마법사|arcane-pulse / arcane|0.14 → 0.39 → 0.7|sequential-barrage|
|emoji-000|용의 분노|dragon-flare / flare|0.23 → 0.5 → 0.81|fireball|
|emoji-026|아이스킹|crystal-break / crystal|0.1 → 0.3 → 0.58|freeze|
|emoji-022|요요 마스터|yoyo-return / rebound|0.19 → 0.46 → 0.76|yoyo|
|emoji-056|비눗방울 놀이|bubble-bounce / bubble|0.27 → 0.56 → 0.85|bubble|
|emoji-152|마이클 잭슨|star-rhythm / rhythm|0.15 → 0.35 → 0.65|spotlight|

검성의 반전 검격, 암살자의 빠른 복귀, 영혼 검사의 길게 이어지는 비틀림, 핵주먹의 조기 깊은 압축, 거인의 둔중한 복원, 불도저의 전방 버팀, 헤드슈터의 짧고 정확한 반동, 사냥꾼의 활시위형 복귀, 볼링의 회전, 마력탄의 짧은 방출, 화염구의 응축/팽창, 얼음의 빠른 꺾임, 요요의 왕복, 방울의 탄성, 마이클 잭슨의 좌우 리듬을 같은 기존 수명 안에서 구분한다. 이 문장은 설계 의도이며 실제 체감 향상은 영상/브라우저/사용자 평가와 구분한다.

## 전체 86종

|ID|캐릭터|평타 → 타격/몸체|스킬 → 타격/몸체|리듬 평타/스킬|형상·색상|
|---|---|---|---|---|---|
|emoji-000|용의 분노|bomber → burst/expand|fireball → burst/expand|heavy/heavy|line/line · #fb923c|
|emoji-001|천둥군주|slash → cut/rotate|thunder-landing → charge/compress|normal/normal|cone/target · #e2e8f0|
|emoji-002|우주 납치범|capture → weight/compress|hook → bullet/recoil|heavy/normal|cone/line · #e2e8f0|
|emoji-003|대마법사|machine → energy/expand|sequential-barrage → energy/expand|continuous/continuous|line/line · #e879f9|
|emoji-004|공허 암살자|slash → cut/rotate|blink-finisher → cut/rotate|normal/normal|cone/target · #a78bfa|
|emoji-006|검성|slash → cut/rotate|orbit-finisher → cut/rotate|normal/continuous|cone/circle · #e2e8f0|
|emoji-007|폴아웃|standard → bullet/recoil|nuclear-pulse → burst/expand|normal/heavy|line/circle · #e2e8f0|
|emoji-008|폴터가이스트|homing → bullet/recoil|ghost-ambush → support/compress|normal/normal|line/self · #e2e8f0|
|emoji-010|블랙홀|standard → bullet/recoil|gravity-field → energy/expand|normal/normal|line/target · #e2e8f0|
|emoji-012|지니|standard → bullet/recoil|turret → energy/expand|normal/normal|line/target · #e2e8f0|
|emoji-013|블러드로드|blood → cut/rotate|blood-pulse → energy/expand|fast/normal|cone/circle · #e2e8f0|
|emoji-014|역병군주|standard → bullet/recoil|growing-poison → energy/expand|normal/normal|line/target · #e2e8f0|
|emoji-019|폭주기관차|punch → weight/compress|train-charge → charge/compress|heavy/normal|cone/rect · #e2e8f0|
|emoji-020|초신성|standard → energy/expand|radial-waves → energy/expand|normal/continuous|line/circle · #e2e8f0|
|emoji-022|요요 마스터|boomerang → elastic/spring|yoyo → elastic/spring|normal/normal|line/line · #a5f3fc|
|emoji-037|구급차|punch → weight/compress|self-regeneration → support/compress|heavy/normal|cone/self · #e2e8f0|
|emoji-085|심연의 눈|homing → energy/expand|homing-eyes → energy/expand|continuous/normal|line/line · #ddd6fe|
|emoji-098|성역술사|standard → bullet/recoil|sanctuary-cleanse → support/compress|normal/normal|line/circle · #e2e8f0|
|emoji-110|철갑 코뿔소|punch → weight/compress|rhino-charge → charge/compress|heavy/normal|cone/rect · #e2e8f0|
|emoji-131|가위 수호자|scissor → cut/rotate|scissor-volley → cut/rotate|continuous/continuous|cone/line · #e2e8f0|
|emoji-132|공허 파괴자|sniper → bullet/recoil|channel-beam → energy/expand|normal/normal|line/line · #e2e8f0|
|emoji-023|헤드슈터|sniper → bullet/recoil|sniper → bullet/recoil|normal/normal|line/line · #f8fafc|
|emoji-024|윈드워커|slash → cut/rotate|TORNADO_ORBIT → cut/rotate|normal/normal|cone/circle · #e2e8f0|
|emoji-025|핵주먹|punch → weight/compress|front → weight/compress|heavy/heavy|cone/rect · #fb923c|
|emoji-026|아이스킹|punch → weight/compress|freeze → energy/expand|heavy/normal|cone/circle · #7dd3fc|
|emoji-027|로드킬|punch → weight/compress|recast-dash → charge/compress|heavy/normal|cone/dash · #fb7185|
|emoji-028|아이언월|punch → weight/compress|iron-reflect → support/compress|heavy/normal|cone/self · #93c5fd|
|emoji-029|스카이 하이|slash → cut/rotate|leap → charge/compress|normal/normal|cone/target · #bae6fd|
|emoji-030|크라켄|slash → cut/rotate|hook → bullet/recoil|normal/normal|cone/cone · #c084fc|
|emoji-031|스컹크 대쉬|slash → cut/rotate|POISON_TRAIL → charge/compress|normal/normal|cone/dash · #e2e8f0|
|emoji-033|불도저|punch → weight/compress|plow → charge/compress|heavy/normal|cone/dash · #facc15|
|emoji-034|볼링 챔피언|bounce → elastic/spring|bowling-strike → weight/compress|normal/heavy|line/line · #c4b5fd|
|emoji-035|체인소맨|slash → cut/rotate|chainsaw → cut/rotate|fast/normal|cone/circle · #f87171|
|emoji-036|뱀파이어 떼|homing → bullet/recoil|marked-homing → energy/expand|normal/normal|line/cone · #c084fc|
|emoji-063|버거 캐논|spread → bullet/recoil|shotgun → bullet/recoil|normal/normal|line/cone · #fde68a|
|emoji-066|프로 부메랑|boomerang → elastic/spring|boomerang → elastic/spring|normal/normal|line/cone · #e9d5ff|
|emoji-087|사냥꾼|machine → bullet/recoil|hunter-mark → bullet/recoil|continuous/normal|line/line · #bbf7d0|
|emoji-099|전투 의무병|standard → bullet/recoil|TEAM_MEDIC → support/compress|normal/normal|line/line · #e2e8f0|
|emoji-101|가속마도사|standard → bullet/recoil|team-haste → support/compress|normal/normal|line/circle · #c4b5fd|
|emoji-133|영혼 검사|soul → cut/rotate|soul-dash → cut/rotate|normal/normal|cone/rect · #c4b5fd|
|emoji-038|암살자|slash → cut/rotate|BACKSTAB → cut/rotate|normal/normal|cone/dash · #e2e8f0|
|emoji-039|다이너마이트|bomber → burst/expand|lob → burst/expand|heavy/heavy|line/target · #f97316|
|emoji-040|멧라이더|punch → weight/compress|BOAR_CHARGE → charge/compress|heavy/normal|cone/dash · #e2e8f0|
|emoji-041|킬러비|machine → energy/expand|STING → energy/expand|continuous/normal|line/line · #e2e8f0|
|emoji-042|뿅망치|hammer → weight/compress|hammer → weight/compress|heavy/heavy|cone/rect · #fde68a|
|emoji-043|로켓 점프|punch → weight/compress|rocket-dash → charge/compress|heavy/normal|cone/dash · #fb923c|
|emoji-044|스노우보더|punch → weight/compress|ice-dash → charge/compress|heavy/normal|cone/dash · #7dd3fc|
|emoji-045|테니스 챔피언|bounce → elastic/spring|bounce → elastic/spring|normal/normal|line/line · #bef264|
|emoji-047|파워 슛|heavy → bullet/recoil|power-shot → weight/compress|normal/heavy|line/line · #f8fafc|
|emoji-070|다트 챔피언|pierce → bullet/recoil|dart-haste → support/compress|normal/normal|line/circle · #fecdd3|
|emoji-072|탄산 폭탄|bomber → burst/expand|soda-bomb → burst/expand|heavy/heavy|line/line · #e0f2fe|
|emoji-089|농구왕|standard → bullet/recoil|basketball → elastic/spring|normal/normal|line/line · #dcfce7|
|emoji-102|보호술사|standard → bullet/recoil|team-shield → support/compress|normal/normal|line/circle · #93c5fd|
|emoji-112|람북스|punch → weight/compress|TANK_TURTLE → weight/compress|heavy/heavy|cone/line · #e2e8f0|
|emoji-137|BB 스나이퍼|pierce → bullet/recoil|AIMED_SHOT → bullet/recoil|normal/normal|line/line · #fff7cc|
|emoji-074|슬리퍼 스나이퍼|spread → bullet/recoil|precision → bullet/recoil|normal/normal|line/line · #ffe4e6|
|emoji-075|사과 투척|bounce → elastic/spring|apple-fragments → burst/expand|normal/heavy|line/line · #fee2e2|
|emoji-077|크루아상 부메랑|boomerang → elastic/spring|boomerang → elastic/spring|normal/normal|line/line · #fef3c7|
|emoji-092|팬테옹|slash → cut/rotate|pan-parry → energy/expand|normal/normal|cone/cone · #e2e8f0|
|emoji-094|크레파스 난사|machine → bullet/recoil|PROJ → energy/expand|continuous/normal|line/line · #fbcfe8|
|emoji-105|응원단장|standard → bullet/recoil|team-basic-haste → support/compress|normal/normal|line/circle · #fde68a|
|emoji-113|게렌|punch → weight/compress|guard-strike → weight/compress|heavy/heavy|cone/circle · #93c5fd|
|emoji-121|청소반장|slash → cut/rotate|directional-sweep → cut/rotate|normal/normal|cone/rect · #ede9fe|
|emoji-122|통조림 투척|bomber → burst/expand|thorn-pot → burst/expand|heavy/heavy|line/line · #dcfce7|
|emoji-126|압정 난사|machine → bullet/recoil|pin-traps → bullet/recoil|continuous/normal|line/line · #fee2e2|
|emoji-127|롤러스케이트|punch → weight/compress|simple-dash → charge/compress|heavy/normal|cone/dash · #f9a8d4|
|emoji-128|먹물 대쉬|slash → cut/rotate|INK_TRAIL → charge/compress|normal/normal|cone/dash · #e2e8f0|
|emoji-052|벽돌|standard → bullet/recoil|STONE → support/compress|normal/normal|line/line · #e2e8f0|
|emoji-054|비누|slash → cut/rotate|SLIP → charge/compress|normal/normal|cone/dash · #e2e8f0|
|emoji-056|비눗방울 놀이|standard → elastic/spring|bubble → elastic/spring|normal/normal|line/line · #a5f3fc|
|emoji-114|킹 모아이|punch → weight/compress|TANK_HEDGEHOG → weight/compress|heavy/heavy|cone/line · #e2e8f0|
|emoji-139|좀비|punch → weight/compress|zombie-regen → support/compress|heavy/normal|cone/self · #e2e8f0|
|emoji-140|짐승형 거인|punch → weight/compress|rock-fan → weight/compress|heavy/heavy|cone/cone · #a8a29e|
|emoji-141|조커|slash → cut/rotate|decoy-blink → charge/compress|normal/normal|cone/target · #c084fc|
|emoji-142|마운틴 팀|standard → bullet/recoil|self-grapple → charge/compress|normal/normal|line/line · #e7bd84|
|emoji-143|킹 오브 데마시아|slash → cut/rotate|duel-ring → charge/compress|normal/normal|cone/dash · #facc15|
|emoji-144|버섯돌보미|standard → bullet/recoil|mushroom → energy/expand|normal/normal|line/target · #86efac|
|emoji-145|부캉이|slash → cut/rotate|shark-haste → support/compress|normal/normal|cone/self · #7dd3fc|
|emoji-146|푸바오|slash → cut/rotate|panda-next-basic → support/compress|normal/normal|cone/self · #bef264|
|emoji-147|외계인|standard → bullet/recoil|safe-dash → charge/compress|normal/normal|line/dash · #a3e635|
|emoji-148|도깨비|slash → cut/rotate|goblin-shield → support/compress|normal/normal|cone/self · #fb7185|
|emoji-149|꿀꿀이|slash → cut/rotate|pig-haste → support/compress|normal/normal|cone/self · #f9a8d4|
|emoji-150|찍찍이|standard → bullet/recoil|safe-dash → charge/compress|normal/normal|line/dash · #cbd5e1|
|emoji-151|신호등|standard → bullet/recoil|red-light → support/compress|normal/normal|line/cone · #f87171|
|emoji-152|마이클 잭슨|standard → bullet/recoil|spotlight → support/compress|normal/normal|line/circle · #fde68a|
|emoji-153|미러링|standard → bullet/recoil|mirror → support/compress|normal/normal|line/line · #cbd5e1|

## 실행한 집중 검사

- 기존 pose/lifecycle/mobile + 신규 signature: **27 PASS / 6.281s**. 최초 기존20검사 PASS9.740s, 신규6검사 PASS0.383s도 보존한다.
- 독립 코드 검토에서 실제 원거리 평타 style 분류 누락을 발견해 `ranged-basic` 경로와 실제 castId 모양을 추가했다. 해당 최종7검사 **PASS0.403s**. 이 검토 발견은 브라우저 기능 PASS로 대체하지 않는다.
- 15종 공격·스킬 실제 출력 궤적이 각각15가지, 정규화 피격 위상이15가지임을 검사했다. 단위 결과는 소프트웨어 화면 관측이나 실물 기기 체감의 증명이 아니다.
- 단위 도구 명령: `node --test tests/unit/signature359-pose.test.mjs tests/unit/closure3581-pose.test.mjs tests/unit/recovery356-feel.test.mjs tests/unit/mobile-impact.test.mjs`.

- 추가 독립 검토의 장식 색상/공격 분류 오류와 실제 skill hit 별칭 누락을 수정했다. 집중 9검사 **PASS 0.241s**. 최초 추가 검사 1건은 새 테스트가 source contact에 없는 signature 필드를 가정해 **FAIL (8 PASS / 1 FAIL, 0.250s)**했으며, 기존 source contact의 실제 weight/채널 정책을 검증하도록 고쳤다. 공격 수명·assertion·서버 코드는 변경하지 않았다.
