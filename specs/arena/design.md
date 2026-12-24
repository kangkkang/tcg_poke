# 아레나 설계

## 파일

| 파일 | 역할 |
| --- | --- |
| `src/lib/domain/tactical-types.ts` | 경기 상태 타입, CP 기준값 |
| `src/lib/domain/tactical-battle-engine.ts` | 경기 시작, 소환, 에너지, 함정 세트, 트레이너 카드, 진화 |
| `src/lib/domain/tactical-combat.ts` | 공격, 피해, 차례 끝내기, AI |
| `src/lib/domain/tactical-effects.ts` | 특성, 쓰러짐, 승리 판정 |
| `src/lib/domain/tactical-trap-effects.ts` | 함정 효과 |
| `src/lib/domain/tactical-catalog.ts` | 전술 카드 27종(플립 10, 함정 12, 필드 5) |
| `src/lib/domain/tactical-decks.ts` | AI 덱, 내 덱을 경기용으로 바꾸기 |
| `src/lib/components/PvpBattleArena.svelte` | 아레나 탭, 화면 종류, 시연 버튼 |
| `src/lib/components/battle/TacticalArenaController.svelte` | 입력 처리, AI 진행, 연출 순서 |
| `src/lib/components/battle/TacticalMobileView.svelte`, `TacticalDesktopView.svelte` | 휴대폰·PC 화면 |
| `src/lib/components/battle/TacticalFieldSlot.svelte`, `MonsterHoloProjection.svelte` | 출전 존과 홀로그램 |
| `src/lib/components/battle/AttackPicker.svelte`, `MyDeckSheet.svelte`, `TacticalChainModal.svelte` | 기술 창, 내 덱 보기, 함정 창 |

## 흐름

공격: 가능한지 확인 → 상대 함정 확인(창 또는 AI 판단) → 뒷면이면 뒤집기 → 피해 → 쓰러짐과 프라이즈 → 승리 판정 → 차례 끝내기

차례 끝내기: 마비 해제 → 양쪽 독·화상·잠듦 → 쓰러짐 확인 → 상대 차례 → 1장 뽑기

## 결정과 이유

- **규칙과 화면을 나눴습니다.** 규칙은 `domain`에만 있고, 휴대폰과 PC가 같은 규칙을 씁니다. 나중에 서버로 옮길 때도 이 부분을 가져갑니다.
- **할 수 없는 행동은 이유를 돌려줍니다.** 규칙 함수가 한국어 문장을 돌려주고 화면이 그대로 보여줍니다.
- **약점은 곱하지 않고 20을 더합니다.** 약점이 여러 개인 카드에서 피해가 너무 커지지 않습니다.
- **휴대폰에서는 상대를 눌러 공격합니다.** 기술 버튼을 아래에 따로 두지 않아 배틀판이 넓어집니다.

## 한계

뒷면 카드는 화면에서 가려지지만 정보가 브라우저 메모리에 있습니다. 실제 유저 대전을 만들 때는 서버가 뒷면 카드 정보를 보내지 않아야 합니다.
