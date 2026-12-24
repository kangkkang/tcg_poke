# 수집·덱 설계

## 파일

| 파일 | 역할 |
| --- | --- |
| `src/lib/services/collection-store.svelte.ts` | 보유 카드, 덱, 재화, 레벨 상태와 저장 |
| `src/lib/domain/deck-validator.ts` | 덱 규칙 검사 |
| `src/lib/domain/leveling-system.ts` | 경험치 계산, 스타터 덱 3종 |
| `src/lib/components/CollectionBinder.svelte` | 내 바인더와 도감 |
| `src/lib/components/DeckBuilderView.svelte` | 덱 구성 |
| `src/lib/components/DeckCardPickerModal.svelte` | 덱에 넣을 카드 고르기 |
| `src/lib/components/StarterSelectionModal.svelte` | 오박사 연구소 |

## 데이터

`localStorage`의 `pocket_holo_tcg_state_v2_ko`에 다음을 저장합니다.

| 항목 | 내용 |
| --- | --- |
| `packCredits`, `craftDust` | 티켓, 더스트 |
| `owned` | 카드 ID별 카드 정보, 장수, 처음 얻은 날 |
| `decks`, `activeDeckId` | 덱 목록, 지금 쓰는 덱 |
| `starterDecksMigrated` | 스타터 덱을 지금 구성으로 맞췄는지. 맞춘 뒤에는 유저가 고친 덱을 건드리지 않음 |
| `progression` | 경험치, 레벨, 전적, 고른 스타터 |

## 결정과 이유

- **덱 규칙은 한 곳에서 검사합니다.** 덱 구성과 아레나가 모두 `validateDeckByFormat`을 씁니다.
- **CP는 넣을 때와 출전할 때 모두 검사합니다.** 상한은 `tactical-types.ts`의 `TACTICAL_CP_CAPS` 한 곳에 있습니다. 상한을 넘긴 예전 덱은 카드를 지우지 않고 출전만 막습니다.
- **지금 쓰는 덱이 미완성이면 완성된 다른 덱으로 싸웁니다.** 아레나에 들어갔는데 싸울 수 없는 경우를 줄입니다.
- **제작을 없애고 더스트는 티켓에만 씁니다.** 카드는 팩으로만 얻는다는 결정에 따랐습니다.

## 한계

저장된 값을 브라우저에서 고칠 수 있고, 브라우저 데이터를 지우면 진행 상황이 사라집니다.
