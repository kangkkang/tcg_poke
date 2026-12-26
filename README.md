# tcg_poke

카드를 수집하고 배틀하는 웹게임 Poké-Holo TCG Arena입니다.

게임이 어떻게 동작해야 하는지는 [`specs/`](specs/README.md)에 있습니다. 기능을 바꿀 때는 명세를 먼저 고칩니다.

## 실행

Node.js 22.13 이상에서 실행합니다.

```bash
npm ci
npm run dev     # 개발 서버
npm run check   # 타입 검사 (오류 0, 경고 0 기준)
npm run build
```

## 메인화면 지도

실제 지도는 [OpenFreeMap](https://openfreemap.org)에서 받습니다. 가입이나 열쇠는 필요 없고 출처 표시가 필요합니다. 위치는 https 주소나 localhost에서만 쓸 수 있습니다. 코드는 `src/lib/services/map-tiles.ts`에 있습니다.

## 카드 이미지

게임은 `static/card-images` 폴더(배포 후 `/card-images`)의 그림을 먼저 쓰고, 없는 그림만 원래 카드 사이트에서 불러옵니다. 폴더 구조는 원래 주소 뒤의 경로와 같습니다(`ko/tcgp/A1/033/high.webp`, 에너지는 `global/...`, 팩 그림은 `site/...`). 다른 저장소를 쓸 때는 빌드할 때 `VITE_CARD_IMAGE_BASE`에 주소를 넣습니다. 코드는 `src/lib/domain/card-image.ts`에 있습니다.

들어 있는 그림: 게임에 내장된 카드(스타터, AI 상대 덱, 함정, 필드, 플립, 기본 에너지), 팩 그림 10종, 예전 시연 팩에서 나온 카드(이미 뽑은 사람의 바인더에서 쓰임). 원본은 [tcg-poke-storage](https://github.com/kangkkang/tcg-poke-storage) 레포에도 있습니다.

배틀 홀로그램용으로 배경을 지운 그림은 `static/card-images/holo`에 있습니다(최강의 유전자 259장).

확장팩 카드 그림은 `static/card-images/tcgdex`에 둡니다. `npx tsx scripts/fetch-tcgdex-images.ts`를 실행하면 빠진 그림만 TCGdex에서 받습니다. 없는 그림은 TCGdex 주소에서 바로 불러옵니다.

## 내장 확장팩

카드 사이트에 연결되지 않아도 한국어 확장팩 6개(1,025장)로 팩 개봉과 도감이 동작합니다.

| 확장팩 | 카드 | 팩 |
| --- | --- | --- |
| A1 최강의 유전자 | 286장 | 리자몽, 뮤츠, 피카츄 |
| A1a 환상이 있는 섬 | 86장 | 1종 |
| A2 시공의 격투 | 207장 | 디아루가, 펄기아 |
| A2a 초극의 빛 | 96장 | 1종 |
| A2b 샤이닝 하이 | 111장 | 1종 |
| A3 쌍천의 수호자 | 239장 | 루나아라, 솔가레오 |

- 카드 정보는 [TCGdex](https://github.com/tcgdex/cards-database) 공개 데이터(MIT)의 한국어판이고 `scripts/import-tcgdex-set.ts`로 만듭니다. 코드는 `src/lib/domain/embedded-sets.ts`에 있습니다.
- 그 뒤 확장팩(A3a부터)은 TCGdex에 한국어 카드 글이 없거나 일부만 있어서 넣지 않았습니다.
- 스타터 덱에 쓰는 17장은 게임에서 조정한 능력치를 씁니다.

지금은 A1만 열려 있습니다. 나머지는 "추후 공개"로 보이고 팩을 뜯을 수 없습니다. 카드는 팩으로만 얻습니다(제작 없음). 더스트 300으로 팩 티켓 1장을 살 수 있습니다. 공개할 때는 `src/lib/domain/booster-pack-catalog.ts`의 `OPEN_SET_IDS`에 확장팩 ID를 넣습니다.

## 시연 주소 (GitHub Pages)

`main`에 푸시하면 `.github/workflows/deploy-pages.yml`이 시연용 정적 사이트를 GitHub Pages에 올립니다. 정적 사이트에는 서버가 없어서 `/api`를 빼고 빌드하며, 게임은 내장 확장팩으로 동작합니다.

처음 한 번은 레포 Settings → Pages에서 Source를 **GitHub Actions**로 바꿔야 합니다. 비공개 레포의 Pages는 유료 요금제(Pro, Team, Enterprise)에서만 쓸 수 있습니다.

## 문서

- `docs/PROJECT_REBUILD_BLUEPRINT.md`: 전체 설계 명세. 본문과 코드가 다르면 코드가 기준입니다.
- `docs/BLUEPRINT_ANALYSIS.md`: 피드백 반영 결과와 남은 문제

## 현재 상태

팩 개봉, 바인더, 덱 구성, 도감, 택티컬 배틀이 들어 있습니다.

- 카드 목록은 외부 사이트에서 가져오고, 연결되지 않으면 내장 확장팩을 씁니다.
- 진행 상황은 브라우저(`localStorage`)에만 저장됩니다.
- 유저 매칭은 AI 상대 시뮬레이션입니다. 실제 온라인 대전 서버는 없습니다.

공개 전에 처리할 추후 작업은 설계 명세 8.1절에 있습니다.
