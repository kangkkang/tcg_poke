# tcg_poke

카드를 수집하고 배틀하는 웹게임 Poké-Holo TCG Arena입니다.

## 실행

Node.js 22.13 이상에서 실행합니다.

```bash
npm ci
npm run dev     # 개발 서버
npm run check   # 타입 검사 (오류 0, 경고 0 기준)
npm run build
```

## 카드 이미지

지금은 외부 카드 사이트의 주소를 그대로 불러옵니다. 우리 저장소로 옮길 때는 빌드할 때 `VITE_CARD_IMAGE_BASE`에 저장소 주소를 넣습니다. 폴더 구조는 `ko/tcgp/A1/033/high.webp`(카드), `global/swsh12pt5/153_hires.png`(에너지)입니다. 저장소에 없는 그림은 기존 주소에서 불러옵니다. 코드는 `src/lib/domain/card-image.ts`에 있습니다.

이미지 사본은 [tcg-poke-storage](https://github.com/kangkkang/tcg-poke-storage) 레포에 있습니다. `scripts/mirror-card-images.ts`가 받는 스크립트이고, 고친 뒤에는 저장소 레포의 `tools/mirror-card-images.mjs`로 다시 묶습니다.

## 문서

- `docs/PROJECT_REBUILD_BLUEPRINT.md`: 전체 설계 명세. 본문과 코드가 다르면 코드가 기준입니다.
- `docs/BLUEPRINT_ANALYSIS.md`: 피드백 반영 결과와 남은 문제

## 현재 상태

팩 개봉, 바인더, 덱 구성, 추천 덱, 도감, 택티컬·클래식 배틀이 모두 들어 있습니다.

- 카드 목록과 추천 덱은 외부 사이트에서 가져옵니다. 연결되지 않으면 팩 개봉·도감·추천 덱을 쓸 수 없고, 스타터 덱·바인더·배틀은 동작합니다.
- 진행 상황은 브라우저(`localStorage`)에만 저장됩니다.
- 유저 매칭은 AI 상대 시뮬레이션입니다. 실제 온라인 대전 서버는 없습니다.

공개 전에 처리할 추후 작업은 설계 명세 8.1절에 있습니다.
