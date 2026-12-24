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

게임은 `static/card-images` 폴더(배포 후 `/card-images`)의 그림을 먼저 쓰고, 없는 그림만 원래 카드 사이트에서 불러옵니다. 폴더 구조는 원래 주소 뒤의 경로와 같습니다(`ko/tcgp/A1/033/high.webp`, 에너지는 `global/...`, 팩 그림은 `site/...`). 다른 저장소를 쓸 때는 빌드할 때 `VITE_CARD_IMAGE_BASE`에 주소를 넣습니다. 코드는 `src/lib/domain/card-image.ts`에 있습니다.

들어 있는 그림: 게임에 내장된 카드 전체(스타터, AI 상대 덱, 함정, 필드, 플립, 기본 에너지), 시연용 고등급 카드 41장(홍련 블레이즈 73~103번, 왕관 10장), 팩 그림 2장. 원본은 [tcg-poke-storage](https://github.com/kangkkang/tcg-poke-storage) 레포에도 있습니다.

## 시연 모드

카드 사이트에 연결되지 않으면 팩 개봉과 도감이 게임에 들어 있는 두 확장팩으로 동작합니다.

- **최강의 유전자 (A1, 286장 전체)**: 리자몽·뮤츠·피카츄 팩마다 실제로 나오는 카드만 뽑힙니다. 카드 정보는 [TCGdex](https://github.com/tcgdex/cards-database) 공개 데이터(MIT)의 한국어판이고 `scripts/import-tcgdex-set.ts`로 만듭니다. 그림은 TCGdex가 공개한 주소에서 바로 불러오므로 인터넷 연결이 필요합니다. 스타터 덱에 쓰는 17장은 게임에서 조정한 능력치를 씁니다.
- **홍련 블레이즈 (시연)**: `src/lib/domain/showcase-cards.ts`의 고등급 41장 + 스타터 카드.

 시연용 카드 데이터는 카드 그림에 적힌 내용을 옮긴 것이라 효과 문구를 줄인 곳이 있습니다. 추천 덱은 시연 모드에서 쓸 수 없습니다.

## 시연 주소 (GitHub Pages)

`main`에 푸시하면 `.github/workflows/deploy-pages.yml`이 시연용 정적 사이트를 GitHub Pages에 올립니다. 정적 사이트에는 서버가 없어서 `/api`를 빼고 빌드하며, 게임은 시연 모드로 동작합니다.

처음 한 번은 레포 Settings → Pages에서 Source를 **GitHub Actions**로 바꿔야 합니다. 비공개 레포의 Pages는 유료 요금제(Pro, Team, Enterprise)에서만 쓸 수 있습니다.

## 문서

- `docs/PROJECT_REBUILD_BLUEPRINT.md`: 전체 설계 명세. 본문과 코드가 다르면 코드가 기준입니다.
- `docs/BLUEPRINT_ANALYSIS.md`: 피드백 반영 결과와 남은 문제

## 현재 상태

팩 개봉, 바인더, 덱 구성, 추천 덱, 도감, 택티컬·클래식 배틀이 모두 들어 있습니다.

- 카드 목록과 추천 덱은 외부 사이트에서 가져옵니다. 연결되지 않으면 팩 개봉·도감·추천 덱을 쓸 수 없고, 스타터 덱·바인더·배틀은 동작합니다.
- 진행 상황은 브라우저(`localStorage`)에만 저장됩니다.
- 유저 매칭은 AI 상대 시뮬레이션입니다. 실제 온라인 대전 서버는 없습니다.

공개 전에 처리할 추후 작업은 설계 명세 8.1절에 있습니다.
