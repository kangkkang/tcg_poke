# 팩 개봉 설계

## 파일

| 파일 | 역할 |
| --- | --- |
| `src/lib/domain/booster-pack-catalog.ts` | 팩 10종, 공개 여부(`OPEN_SET_IDS`), 팩별 카드 거르기 |
| `src/lib/domain/pack-engine.ts` | 카드 10장 추첨, 갓팩 |
| `src/lib/domain/holo-mapper.ts` | 등급을 티어로 바꾸기 |
| `src/lib/domain/embedded-sets.ts`, `src/lib/data/sets/*.json` | 내장 확장팩 6개(1,025장) |
| `src/lib/components/PackOpener.svelte` | 팩 고르기 화면 |
| `src/lib/components/pack/PackOpeningModal.svelte` | 뜯기와 카드 공개 |
| `src/lib/services/collection-store.svelte.ts` | 티켓·더스트·보유 카드 저장 |

## 흐름

팩 선택 → 확장팩 카드 읽기 → 팩에 맞는 카드 거르기 → 10장 추첨 → 티켓 차감과 카드 저장 → 공개 화면

## 결정과 이유

- **카드 정보를 게임에 넣었습니다.** 카드 사이트가 막혀도 시연할 수 있습니다. 정보는 TCGdex 한국어 공개 데이터(MIT)에서 가져왔습니다.
- **A1만 열었습니다.** 다른 확장팩을 열 때는 `OPEN_SET_IDS`에 ID를 더합니다.
- **잠금은 두 곳에서 막습니다.** 화면 버튼과 저장 함수가 모두 `isSetLocked`를 확인합니다.
- **넘기기는 짧은 탭만 받습니다.** 밀어서 넘기기는 홀로그램 문지르기와 겹쳐서 뺐습니다.

## 한계

추첨이 브라우저에서 이루어져 유저가 결과를 조작할 수 있습니다. 서버 판정은 추후 작업입니다.
