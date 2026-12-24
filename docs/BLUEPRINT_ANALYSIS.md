# 피드백 반영 확인 결과 (2026-12-24)

대상: 패치 노트 1건과 코어 원문 코드 4건. 합본 `PROJECT_REBUILD_BLUEPRINT.md`에 반영한 뒤, 합본에서 코드 34개를 다시 뽑아 검사했다. 결과는 타입 오류 0, 경고 0, 빌드 성공이다(Svelte 5.57.3). `pokemon-ko-names.json`은 원문이 없어 임시 파일로 대체했고, 받지 못한 화면과 외부 카드 사이트 연동은 확인하지 못했다.

## 1. 피드백 확인

| 항목 | 결과 |
| :--- | :--- |
| 공격력 감소 | 카드 5장(태우지네·셀러·윤겔라·식스테일·슬리프) 정상. 자동 합성 기술 `봉인파`는 여전히 빠져 있어 보정 |
| 울트라 함정 1장 제한 | 정상. 같은 카드 2장과 다른 종류 1장씩 모두 거부됨 |
| 시작 손패 랜덤 | 우선 추출은 제거됨. 다만 첫 포켓몬을 꺼내는 방식 때문에 비포켓몬 카드가 더 잘 잡혀(선공 34.8%, 후공 29.3%) 한 번 더 섞도록 보정(31.6%, 25.7%) |
| 태우지네·캐터피 약점 | 정상 |
| 본문 충돌 15건 | 반영. 단 12번의 내부 맵 이름은 노트의 `CANONICAL_REBALANCED_MAP`이 아니라 실제 코드의 `CANONICAL_REBALANCED_CARDS`로 기록 |
| 노트에 없던 충돌 | 역할군 이름, 합성 특성 대상, 지형 공명 주입, 코인·배지 클래스, 필드·서포트·도구 색상, 강철 연출, AI 에너지 부착 순서를 코드 기준으로 수정 |

## 2. 합본에만 추가한 보정 (실제 저장소에도 적용 필요)

1. `봉인파` 공격력 감소와 `철벽태세` 방어막 문구 해석
2. 시작 손패를 뽑기 전에 다시 섞기
3. 새로고침하면 스타터·공용 카드 20종의 리버스 홀로가 일반 카드로 바뀌던 문제. 카드 ID가 겹쳐 덱과 카드 추가 화면에도 문제가 생길 수 있었음
4. 배틀판 대기 카드의 은은한 광택이 나오지 않던 문제
5. 코인 애니메이션이 중간에 다시 시작되던 문제
6. `trap-activate`·`field-deploy`를 기존 배너로 표시 (새 연출 원문을 받기 전 임시 처리)
7. Svelte 버전을 5.57.3으로 고정

```diff
--- 받은 코드/domain/attack-effects.ts
+++ 합본/domain/attack-effects.ts
@@ -332,3 +332,3 @@
 
-	const shieldMatch = baseText.match(/받는\s*(?:기술의\s*)?(?:피해|데미지)를?\s*-?(\d+)\s*(?:줄인|경감|감소|적게)/);
+	const shieldMatch = baseText.match(/받는\s*(?:기술의\s*)?(?:피해|데미지)를?\s*-?(\d+)\s*(?:줄[인이]|경감|감소|적게)/);
 	if (shieldMatch) spec.selfShield = Number.parseInt(shieldMatch[1], 10) || 0;
@@ -554,3 +554,3 @@
 					damage: String(Math.max(15, baseQuick - 5)),
-					text: '상대 세트된 함정 1장을 1턴 봉인하고 다음 턴 기술 피해를 -10 감소시킨다.'
+					text: '상대 세트된 함정 1장을 1턴 봉인하고 상대 포켓몬의 다음 턴 기술 피해를 -10 감소시킨다.'
 				};
--- 받은 코드/domain/tactical-battle-engine.ts
+++ 합본/domain/tactical-battle-engine.ts
@@ -81,3 +81,3 @@
 	const { targetKos } = TACTICAL_CP_CAPS[leagueId];
-	const pool = shuffle(built.cards);
+	let pool = shuffle(built.cards);
 
@@ -89,2 +89,4 @@
 
+	// 첫 기본 포켓몬 앞쪽에는 비포켓몬 카드만 남아 있으므로 다시 섞어 손패 편향을 제거
+	pool = shuffle(pool);
 	const hand = pool.splice(0, 5);
--- 받은 코드/services/collection-store.svelte.ts
+++ 합본/services/collection-store.svelte.ts
@@ -125,3 +125,5 @@
 					card: canonical
-						? canonical
+						? id.endsWith('__rev')
+							? { ...canonical, id, rarity: entry.card.rarity, holo: entry.card.holo }
+							: canonical
 						: entry.card.cardSource === 'ko-pocket'
--- 받은 코드/components/HoloCard.svelte
+++ 합본/components/HoloCard.svelte
@@ -250,7 +250,4 @@
 			`--pointer-angle: ${pointerAngle.toFixed(1)}deg`,
-			`--card-opacity: ${springGlare.current.o.toFixed(3)}`,
 			`--rotate-x: ${springRotate.current.x.toFixed(2)}deg`,
 			`--rotate-y: ${springRotate.current.y.toFixed(2)}deg`,
-			`--background-x: ${springBackground.current.x.toFixed(2)}%`,
-			`--background-y: ${springBackground.current.y.toFixed(2)}%`,
 			`--flip-deg: ${springFlip.current.toFixed(2)}deg`,
@@ -258,2 +255,8 @@
 		];
+		// 배틀판 대기 상태에서는 인라인 값을 넣지 않아 holo-cards.css의 .lod-board 기본 광택(0.16)이 적용되게 함
+		if (lod !== 'board' || interacting) {
+			parts.push(`--card-opacity: ${springGlare.current.o.toFixed(3)}`);
+			parts.push(`--background-x: ${springBackground.current.x.toFixed(2)}%`);
+			parts.push(`--background-y: ${springBackground.current.y.toFixed(2)}%`);
+		}
 		if (maskVerified && card.holo.foilUrl && card.holo.maskUrl) {
--- 받은 코드/components/battle/BattleVfxStage.svelte
+++ 합본/components/battle/BattleVfxStage.svelte
@@ -91,3 +91,3 @@
 					</div>
-				{:else if cardVfx.kind === 'trainer-cutin'}
+				{:else if cardVfx.kind === 'trainer-cutin' || cardVfx.kind === 'trap-activate' || cardVfx.kind === 'field-deploy'}
 					{@const tacMeta = (cardVfx.card as Partial<TacticalCard>).tactical}
@@ -122,3 +122,3 @@
 	{#if attackVfx && atkElem}
-		{#key `${attackVfx.id}-${attackVfx.phase}`}
+		{#key attackVfx.id}
 			<div
@@ -160,3 +160,4 @@
 
-				<!-- Element-Specific Projectile / Slash / Bolt -->
+				<!-- Element-Specific Projectile / Slash / Bolt (투사체만 phase마다 재생, 코인·기술명은 유지) -->
+				{#key attackVfx.phase}
 				<div class="target-zone">
@@ -256,2 +257,3 @@
 				</div>
+				{/key}
 			</div>
--- 받은 코드/components/battle/battle-vfx.ts
+++ 합본/components/battle/battle-vfx.ts
@@ -245,3 +245,5 @@
 	| 'trainer-cutin'
-	| 'trap-set';
+	| 'trap-set'
+	| 'trap-activate'
+	| 'field-deploy';
 
```

## 3. 새로 찾은 문제 (결정이 필요해 고치지 않음)

1. **추천 덱으로 공격할 수 없다.** 추천 덱은 에너지 카드 없이 20장으로 구성되는데, 이 게임은 에너지를 손패에서 붙인다. 에너지 0장인 덱도 검증을 통과한다. 원작 포켓처럼 매턴 에너지를 자동 지급하거나, 가져올 때 일부를 에너지로 바꿔야 한다. 추천 덱 카드는 모두 `기본`·속성 없음으로 만들어지는 문제도 있다.
2. **팩에서 뽑은 진화 포켓몬을 바로 낼 수 있다.** 목록 단계 카드에는 `evolvesFrom`이 없어 2진화 리자몽 ex도 기본 포켓몬으로 소환된다. 상세 화면을 열어 본 카드만 정상이다. 팩 개봉이나 배틀 시작 전에 상세 정보를 불러와야 한다.
3. **클래식 상성 쏠림: 해결.** 상대 덱을 매 판 무작위로 바꿨다. 같은 AI끼리 2,000판씩 돌린 승률은 파이리 41.6%, 꼬부기 45.1%, 이상해씨 40.1%다(이전 2.3%, 6.5%, 76.9%). 택티컬 상대도 세 덱 중 무작위다.
4. **함정 봉인 기술이 함정 12종 중 7종에 효과가 없다.** 봉인은 상대 턴에만 유지되는데, 공격·소환 반응 함정은 내 턴에 발동한다.
5. **45 CP 한도가 강제되지 않는다.** 화면에 표시만 된다.
6. **클래식에서 벤치의 VMAX가 기절하면 프라이즈를 3장이 아니라 1장만 준다.**

## 4. 추후 작업으로 남긴 것

카드 획득 경로, 매복 카드 노출, 서버 보안. 합본 8.1절에 기록했다.

## 5. 화면·API 원문 반영 (2차)

받지 못했던 원문 37개를 저장소에 넣었다. 새 연출이 들어간 `BattleVfxStage.svelte`·`battle-vfx.ts`로 바꾸면서 위 1절의 6번 임시 처리는 없앴다.

원문에서 고친 것:

1. `BattleVfxStage.svelte`: 공격 단계가 바뀔 때 코인 연출이 다시 시작되지 않게 함
2. `TacticalArenaController.svelte`: 함정 연출을 기다리는 동안 공격이나 턴 종료를 다시 눌러 처리가 겹치는 것을 막음
3. `CardInspectorModal.svelte`: 휴대폰에서 카드 상세 오른쪽이 잘리던 것
4. `+page.svelte`, `CollectionBinder.svelte`: 외부 카드 사이트가 안 열려도 보유 카드는 바인더에 보이게 함
5. `src/app.html`: `lang="ko"`. `svelte`는 5.57.3으로 고정

확인하지 못한 것: 한국어 카드 사이트, Limitless, Poké-Holo 실제 응답. 작업 환경에서 접속이 막혀 팩 개봉과 도감은 모의 카드로 확인했다.

## 6. 매복 카드와 서버 보안 (3차)

- 상대의 뒷면 카드는 이름, 속성, 등급, 도안을 HTML에 남기지 않는다. 배경색, 에너지 로그, 에너지 연출로 속성이 드러나던 것도 막았다.
- 외부 카드 사이트의 스크립트는 환경 변수가 없는 별도 프로세스에서 실행한다. 파일, 하위 프로세스, 문자열 코드 생성을 막고 시간과 메모리를 제한한다.
- 남은 것: 계정, DB, 서버의 팩 추첨과 배틀 판정. 합본 8.1절에 있다.

지난 분석의 "같은 이름 카드를 4장까지 담을 수 있다"는 지적은 틀렸다. 저장소 코드가 이미 이름 기준 2장으로 막고 있다.
