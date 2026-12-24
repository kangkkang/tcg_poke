# 카드 표시 설계

## 파일

| 파일 | 역할 |
| --- | --- |
| `src/lib/components/HoloCard.svelte` | 카드 한 장. 기울기, 광택, 그림 불러오기 |
| `src/lib/styles/holo-cards.css` | 티어별 홀로그램 |
| `src/lib/components/PokemonCardArtwork.svelte` | 포켓몬 카드 면 |
| `src/lib/components/TrapCardArtwork.svelte` | 트레이너, 함정, 필드 카드 면 |
| `src/lib/components/CardInspectorModal.svelte` | 카드 상세 |
| `src/lib/domain/card-image.ts` | 그림 주소와 대체 순서 |
| `src/lib/services/image-cache.ts` | 그림 미리 받기 |
| `src/lib/services/device.ts` | 터치 기기인지 확인 |
| `static/card-images/` | 게임에 든 그림 |

## 결정과 이유

- **카드 글은 그림이 아니라 게임이 그립니다.** 게임에서 조정한 능력치와 카드에 보이는 값이 항상 같습니다.
- **목록 카드에는 홀로그램 층을 만들지 않습니다.** 바인더의 숨은 층이 557개에서 5개로 줄었습니다.
- **그림은 카드 위치를 직접 보고 불러옵니다.** 브라우저의 지연 불러오기만 쓰면 빠르게 스크롤할 때 검게 보였습니다.
- **휴대폰인지는 화면 폭이 아니라 터치 기기인지로 정합니다.** 창을 좁힌 PC에서도 마우스 기울기가 동작합니다. 아레나의 화면 종류는 폭 900px로 따로 정합니다.

## 지켜야 할 것

- 홀로그램 무늬 SVG의 배경은 `#000000`입니다. 투명하면 카드 색이 들뜹니다.
- `HoloCard` 위에 올리는 버튼은 카드 밖의 형제 요소로 둡니다. 안에 넣으면 기울 때 깜빡입니다.
