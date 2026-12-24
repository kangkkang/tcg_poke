# Poké-Holo TCG Arena 🇰🇷 — 프로젝트 완전 재구축 마스터 블루프린트

> **문서 목적 및 범위 구분**: 새로운 빈 프로젝트에서 AI 에이전트(또는 개발팀)에게 **이 문서 하나만 전달해도** 현재 검증된 `Poké-Holo TCG Arena`를 100% 동일하게 재구축하기 위한 마스터 설계 명세서(SSOT)입니다.
> - **충돌 시 기준**: 본문 설명과 부록의 원문 코드가 다르면 **항상 부록 코드가 기준**입니다.
> - **서비스 성격**: 포켓몬 측 외주로 제작하는 **공개 서비스**이며, 포켓몬 명칭과 공식 카드 이미지를 그대로 사용합니다.
> - **현재 구현 재현 범위 (1~6장)**: 한국어 공식 카드 연동, 다층 3D 홀로그램 광원, 포켓몬·플립·트레이너즈 전체 동적 카드 표면 도안 UI(`PokemonCardArtwork` + 7티어 `TrapCardArtwork`), 10장 부스터 팩 개봉 연출, 수집 바인더/20장 덱 구성 분리 UX, 리밸런싱된 20장 택티컬·클래식 배틀 시스템(스타터 3종 대칭 밸런스, 5대 역할군 합성기, 특성 4종, 5대 지형 공명, 다중 약점 `+20` 가산식, 상태이상 4종 체크업, 동시 기절 정산, AI 시뮬레이션 및 로컬 2P 패스앤플레이; 실시간 네트워크 PvP 및 유저 간 트레이드 거래소는 포함하지 않음).
> - **향후 확장 모듈 설계 (7장)**: 교체형 직장인 맞춤형 더스트(포인트) 적립 플러그인(`DustSourceAdapter`)은 현재 스냅샷에 미포함된 **신규 확장 아키텍처 요구사항**으로 코어 재현 범위와 명확히 구분합니다.

---

## 0. 새 프로젝트에서 AI에게 바로 전달하는 프롬프트 예시

```text
첨부한 PROJECT_REBUILD_BLUEPRINT.md 명세서를 기준으로 Poké-Holo TCG Arena 웹앱을 처음부터 끝까지 동일하게 구축해줘.
본문과 부록 코드가 다르면 부록 코드를 기준으로 하고, 8.1의 추후 작업은 구현하지 말고 남겨둬.
1~6장 및 부록 A~F의 현재 구현 명세(패키지/컴파일러 설정, API JSON 계약, SVG 원문, 홀로그램 12종 CSS 수식, PokemonCardArtwork & 7티어 TrapCardArtwork 비례 도안, 10장 부스터 절취선 알고리즘, 바인더·20장 덱 분리 UX, 리밸런싱된 5대 역할군·특성·지형 공명·다중 약점(+20)·상태이상 체크업 배틀 엔진 및 VFX 키프레임)를 오차 없이 재현하고, 필요 시 7장의 교체형 더스트 적립 모듈(DustSourceAdapter) 확장까지 연결해줘.
```

---

## 1. 기술 스택 · 빌드 환경 · 디렉토리 아키텍처

- **런타임 & 패키지 버전 (`package.json`, `"type": "module"`)**:
  - **필수 서버 런타임**: `isolated-tsr-runner.ts`가 권한을 제한한 별도 Node 프로세스를 띄우므로 **Node.js 22.13 이상 서버**가 필요합니다(정적/엣지 전용 배포 불가).
  - `devDependencies`: `@sveltejs/kit: "^3.2.0"`, `svelte: "5.57.3"`(정확히 고정 — 5.63.0에서는 `{@const}`·`class:` 사용 중단 경고가 나와 `0 warnings` 조건이 깨짐, lockfile 함께 보관), `@sveltejs/vite-plugin-svelte: "^7.3.1"`, `@sveltejs/adapter-auto: "^8.0.1"`, `svelte-check: "^4.7.8"`, `typescript: "^6.0.3"`, `vite: "^8.3.8"`
  - **경로 별칭**: `package.json` `"imports": { "#lib": "./src/lib/index.js", "#lib/*": "./src/lib/*" }` 및 `tsconfig.json`(`"extends": "$app/tsconfig"`, `"strict": true`, `"paths": { "#lib/*": ["./src/lib/*"] }`, `"include": ["src", "vite.config.ts"]`).
  - **`vite.config.ts` 필수 컴파일러 옵션**: `svelte.config.js` 없이 `vite.config.ts` 안에서 `sveltekit({ compilerOptions: { runes: ({ filename }) => filename.split(/[/\\]/).includes('node_modules') ? undefined : true }, adapter: adapter() })`로 프로젝트 코드 전체에 Svelte 5 Runes 모드를 강제합니다.
- **영속 저장소**: 브라우저 `localStorage` (`pocket_holo_tcg_state_v2_ko`, 구버전 폴백 `pocket_holo_tcg_state_v1`) + SvelteKit 서버 API 라우트 (`/api/ko/*`, `/api/poke-holo-showcase`)

```text
static/
├── holo-grain.svg                   # feTurbulence 에칭 노이즈 + 32° 미세 릿지 패턴
├── holo-glitter.svg                 # #000000 순수 블랙 바탕 위 화이트 도트·십자 스타더스트
├── holo-cosmos.svg                  # #000000 순수 블랙 바탕 위 갤럭시 보케 오브 & 점선 링
└── card-back.svg                    # 기본 폴백 카드 뒷면 SVG
src/
├── lib/
│   ├── components/
│   │   ├── HoloCard.svelte          # 3D 스프링 회전 + 다층 홀로그램 광원 + 앞/뒷면 플립 + 롱프레스
│   │   ├── PokemonCardArtwork.svelte # 포켓몬·플립 포켓몬 동적 스탯 도안 (HP·특성·기술·다중 약점·후퇴 --u 비례)
│   │   ├── TrapCardArtwork.svelte   # 함정·필드·서포트·도구·아이템 통합 트레이너스 자체 도안 (--u 비례 단위계)
│   │   ├── PackOpener.svelte        # 33종 파우치 스냅 캐러셀 + 3D 호버 파우치 스테이지
│   │   ├── pack/PackOpeningModal.svelte # 4단계(절취선 드래그→딜링→스와이프 플립→요약) 개봉 모달
│   │   ├── PvpBattleArena.svelte    # 듀얼 룰(tactical/classic) + 스타디움/VFX 쇼케이스 바 + 반응형 뷰포트
│   │   ├── DeckBuilderView.svelte   # 내 덱 20장 전용 보드 (호버 격리 플로팅 제거 + 바인더 추가)
│   │   ├── DeckCardPickerModal.svelte # 보유 카드 다중 연속 추가 모달
│   │   ├── CollectionBinder.svelte  # 순수 수집 앨범 (일괄 초과 분해·단일 제작, 필터, 도감 겸용)
│   │   ├── CardInspectorModal.svelte # 정제형 카드 상세 모달 (메타 군더더기 제거)
│   │   ├── StarterSelectionModal.svelte # 오박사 연구소 20장 노말 스타터 3종 선택 모달
│   │   ├── KoreanMetaDecks.svelte   # 한국어 대회/추천 덱 열람 및 부족분 무료 지급·원클릭 덱 등록
│   │   └── battle/                  # TacticalArenaController, TacticalDesktopView, TacticalMobileView,
│   │                                # BattleDesktopView, BattleMobileView, TacticalFieldSlot,
│   │                                # TacticalChainModal, TacticalCatalogModal, BattleStadiumBackdrop,
│   │                                # BattleVfxStage, battle-vfx.ts, battle-helpers.ts,
│   │                                # MonsterHoloProjection, battle-motions.css, tactical-arena-pc.css, tactical-arena-mobile.css
│   ├── domain/                      # types, holo-mapper, ko-translator, booster-pack-catalog,
│   │                                # pack-engine, deck-validator, leveling-system,
│   │                                # ability-effects, attack-effects, battle-engine,
│   │                                # tactical-types/catalog/decks/effects/trap-effects/combat/battle-engine
│   ├── data/pokemon-ko-names.json    # 영문→한글 포켓몬 이름 맵 (원문은 저장소 src/ 참조)
│   ├── server/tcgp-ko-provider.ts   # 한국어 공식 카드/세트/메타덱 $_TSR SSR 파서 & 30분 캐시
│   ├── services/                    # collection-store.svelte.ts, tcg-catalog.ts
│   └── styles/holo-cards.css        # poke-holo 호환 12종 data-rarity 다층 CSS 홀로그램 셰이더
└── routes/                          # +page.svelte (상단 경제바 + 6탭 SPA) 및 /api/ko/* 엔드포인트
```
---

## 2. 한국어 공식 카드 데이터 파이프라인 & 33종 부스터 파우치 카탈로그

글로벌 영문 확장팩은 노출하지 않고 **한국어 공식 카드팩(27개 확장팩 · 33종 부스터 파우치)**만 전용으로 연동합니다.

### 2.1 `tcgp-ko-provider.ts` SSR 파서 & 캐시/정규화 계층 규격
- **TanStack Router(`$_TSR`) 샌드박스 추출**:
  - `https://pokemontcgpocket.app/ko/card?set={setId}&page={n}` HTML에서 `$_TSR`를 포함한 인라인 `<script>`만 추출한 뒤 `src/lib/server/isolated-tsr-runner.ts`로 넘깁니다. 환경 변수가 없고 권한이 제한된 별도 Node 프로세스에서 해석하고, `$_TSR.buffer` 콜백 실행 후 `$_TSR.router.matches`의 마지막 loader 데이터(`l`)를 JSON으로만 돌려받습니다. 원문은 저장소 파일이 기준입니다.
  - **2계층 캐시 수명**: 원문 HTML/로더 응답 캐시는 `30분` TTL을 가지며, 한 번 파싱·정규화된 최종 세트 목록·세트별 카드 배열·개별 카드 상세 객체는 프로세스 메모리에 영구 재사용됩니다.
  - **목록 vs 상세 2단계 모델**: 세트 페이지 수집은 최대 `15페이지`까지 병렬 요청(후속 페이지 실패 시 `[]` 폴백)하며, 목록 단계 카드는 `detailsLoaded: false`(기본 식별자·이름·레어도·이미지 위주)로 생성됩니다. 상세 조회(`getKoreanCardFullDetail`) 시에만 `effect`, `evolveFrom`, `attacks[].effect`, `retreatCost`, `weaknesses`를 파싱해 `detailsLoaded: true`로 보강합니다.
- **고화질 카드 이미지 URL & 폴백**:
  - 일반 카드: `large` = `https://game.pokemontcgpocket.app/ko/tcgp/{setId}/{localNum}/high.webp`, `small` = `.../low.webp` (`HoloCard`에서 `large` 로드 에러 발생 시 즉시 `small`로 자동 전환)
  - 프로모(`P-A` 등) 해시 경로 카드: `P-A/001/5b835e9c4a067eff` (상처약), `P-A/002/c0ce49ff4fb1d575` (스피드업), `P-A/003/e50b105f98b77f90` (핸드스코프), `P-A/005/bec2b4436bb1c633` (몬스터볼), `P-A/006/d097bb6ea4fe5b0c` (레드카드), `P-A/007/92f90e05b03ef41e` (박사의 연구) 뒤에 `/high.webp` 부착
  - 부스터 파우치 CDN: `https://pokemontcgpocket.app{path}` / 전체 랜덤 파우치: `https://pokemontcgpocket.app/assets/image/random-pack-256.a2ab006631.webp`
- **기호 치환 및 아이템 규칙 자동 주입**: 텍스트 내 에너지 기호는 대괄호 포함 문자열(`{G}→[풀]`, `{R}→[불꽃]`, `{W}→[물]`, `{L}→[번개]`, `{P}→[초]`, `{F}→[격투]`, `{D}→[악]`, `{M}→[강철]`, `{C}→[무색]`)로 치환합니다. `supertype === 'Trainer'` & `subtypes`에 `'아이템'|'Item'` 포함 시 `rules: ['아이템은 자신의 차례에 몇 장이라도 사용할 수 있다.']`를 자동 주입합니다.

### 2.2 한국어 확장팩(27개 세트) → 33종 부스터 파우치 매핑 (`KO_SET_BOOSTER_MAP`)
- **멀티 파우치 세트**: `C1`(`dual-fusion-mega-mewtwo-x-pack.webp`, `dual-fusion-pikachu-pack.webp`), `A4`(`lugia-pack.webp`, `ho-oh-pack.webp`), `A3`(`lunala-pack.webp`, `solgaleo-pack.webp`), `A2`(`dialga-pack.webp`, `palkia-pack.webp`), `A1`(`charizard-pack.webp`, `mewtwo-pack.webp`, `pikachu-pack.webp`)
- **단일 파우치 메인 세트(`/images/pack/...`)**: `SP1`(`special-pack-first-partners-pack.webp`), `B4b`(`deluxe-pack-mega-pack.webp`), `B4a`(`team-rockets-ambition-pack.webp`), `B4`(`ruler-of-the-skies-pack.webp`), `B3b`(`everyday-wonders-pack.webp`), `B3a`(`paradox-drive-pack.webp`), `B3`(`pulsing-aura-pack.webp`), `B2b`(`mega-shine-pack.webp`), `B2a`(`paldean-wonders-pack.webp`), `B2`(`fantastical-parade-pack.webp`), `B1a`(`crimson-blaze-pack.jpg`), `B1`(`mega-rising-pack.webp`), `A4b`(`deluxe-pack-ex.webp`), `A4a`(`secluded-springs-pack.webp`), `A3b`(`eevee-grove-pack.webp`), `A3a`(`extradimensional-crisis-pack.webp`), `A2b`(`shining-revelry-pack.webp`), `A2a`(`triumphant-light-pack.webp`), `A1a`(`mythical-island-pack.webp`)
- **프로모 세트(캐러셀 후미 배치)**: `P-C`(`promos-c-pack-v2.webp`), `P-B`(`promos-b-pack.webp`), `P-A`(`promos-a-pack.webp`)

### 2.3 서버 API 라우트 응답/오류 계약
1. `GET /api/ko/sets` → `200 { data: TcgSet[] }` (`cache-control: public, max-age=1800, s-maxage=3600`), 실패 시 `502 { error: string }`.
2. `GET /api/ko/sets/[setId]` → `setId`가 `/^[a-zA-Z0-9_-]+$/` 불일치 시 `400 { error }`, 성공 시 `200 { data: TcgCard[] }` (`max-age=1800, s-maxage=3600`), 실패 시 `502 { error }`.
3. `GET /api/ko/card/[cardId]` → `cardId`가 `/^[a-zA-Z0-9_-]+$/` 불일치 시 `400 { error }`, 미존재 시 `404 { error }`, 성공 시 `200 { data: TcgCard }` (`max-age=3600, s-maxage=86400`).
4. `GET /api/ko/decks` (`max-age=1800, s-maxage=3600`, 실패 시 `502 { error }`) → 쿼리 우선순위: `?slug=...` 존재 시 `{ data: MetaDeckDetail }` 최우선 반환(카드 목록은 `loader.representative`가 비어 있으면 `loader.cards` 폴백, `copies = entry.copies ?? Math.max(1, Math.round(entry.averageCopies || 1))`, `inclusionRate = entry.inclusionRate ?? 1`, `role = inclusionRate >= 0.75 ? 'core' : 'flex'`, 매치업은 `loader.reliableMatchups ?? loader.rankedMatchups`에서 상위 최대 **8개**만 변환; 전체 타입은 부록 D 참조) → `?pokemon=...` 존재 시 `{ data: PokemonSpeciesDecksDetail }` 반환 → 쿼리 없을 시 `{ data: { species, topMetaDecks, periodLabel } }` 반환.
5. `GET /api/poke-holo-showcase` → `https://poke-holo.simey.me/data/cards.json`과 `https://cdn.jsdelivr.net/gh/PokemonTCG/pokemon-tcg-data@master/cards/en/{setId}.json`을 병합·캐싱해 `{ rawMeta: PokeHoloCuratedMeta[], cards: TcgCard[] }` 반환(실패 시 `502 { rawMeta: [], cards: [] }`).

---

## 3. 다층 3D 홀로그램 카드 셰이더 & 카드 자체 도안 UI 규격

### 3.1 `HoloCard.svelte` 포인터 물리 수식 & 필수 SVG 에셋 규격
- **카드 기본 비율·곡률**: `--card-aspect: 0.718`, `--card-radius: 4.55% / 3.5%`, `perspective: 820px`
- **3단계 LOD & 스프링 물리**:
  - `lod`: `'showcase' | 'hand' | 'board'`. 자동 흔들림(`idleShimmer`)은 기본 `false`로 두어 마우스/포인터 이동에만 정밀 반응합니다.
  - 회전·광원 스프링: `stiffness: 0.082, damping: 0.28` / 앞·뒷면 반전(`springFlip`, `0↔180deg`): `stiffness: 0.078, damping: 0.34` (`>= 90deg`일 때 `showingBack = true`).
- **포인터 좌표 → CSS 변수 변환 공식**:
  - `pctX = clamp((100 / rect.width) * absX, 0, 100)`, `pctY = clamp((100 / rect.height) * absY, 0, 100)`
  - `tiltFactor`: `faceDown ? 5.2 : lod === 'showcase' ? 2.8 : lod === 'hand' ? 3.3 : 3.7`
  - `rotateX = -( (pctX - 50) / tiltFactor )`, `rotateY = (pctY - 50) / tiltFactor` (CSS `transform: rotateY(calc(var(--rotate-x) + var(--flip-deg))) rotateX(var(--rotate-y))`)
  - `backgroundX = 26 + 0.48 * pctX`, `backgroundY = 24 + 0.52 * pctY`
  - `pointerFromCenter = clamp(Math.hypot(glareY - 50, glareX - 50) / 50, 0, 1)`, `pointerAngle = atan2(glareY - 50, glareX - 50) * 180 / PI + 90`
  - **티어별 광원 상한(`tierBaseOpacity`) & 호버 스케일**: `Tier 1 = 0.56`, `Tier 2 = 0.64`, `Tier 3 = 0.82`, `Tier 4 = 0.88`, `Tier 5~6 = 0.92` × `lodScale`(`showcase 1.04`, `hand 1.0`, `board 0.94`), `faceDown`일 때는 `0.68` 고정. 포인터 상호작용 시 스케일(`springScale`)은 **`lod === 'hand'`일 때만 `1.045`이고 나머지(`showcase`, `board`)는 `1`**입니다.
  - **전용 에셋(`.masked`) 활성화 · 앞면 도안 분기 · `eagerImage` 계약**: `lod !== 'board'`이고 `foilUrl`과 `maskUrl`이 모두 존재할 때 두 이미지를 사전 로드하여 **둘 다 성공한 경우에만** `.masked` 클래스와 `--foil`/`--mask` 변수를 부여합니다(`board` 모드는 에셋 검증 생략). 카드 앞면(`.card__front`)은 `card.supertype === 'Pokémon'`이면 `<PokemonCardArtwork {card} eager={eagerImage || lod === 'board'} />`, `card.supertype === 'Trainer'`이거나 `card.tactical?.kind === 'trap' | 'field'`이면 `<TrapCardArtwork {card} eager={eagerImage || lod === 'board'} />`, 기본 에너지(`Energy`)만 원본 `<img>`(`images.large` 실패 시 `images.small` 자동 폴백)를 렌더링합니다(전체 원문은 부록 A-8 참조).
  - **터치 롱프레스 & 우클릭 상세보기**: `pointerdown` 후 `380ms` 유지 시 `onlongpress(card)` 호출(포인터 이동 `> 12px` 시 취소, 직후 `click` 이벤트 차단). 데스크톱 우클릭(`contextmenu`)도 동일하게 `onlongpress` 연결.
- **필수 정적 SVG 4종 & 고급 뒷면 정밀 좌표 규격**:
  1. `static/holo-grain.svg` (`240×240`): `<feTurbulence type="fractalNoise" baseFrequency="0.78 0.92" numOctaves="4" seed="17" stitchTiles="stitch"/>` → `<feColorMatrix type="saturate" values="0"/>` → `<feComponentTransfer>` RGB `type="linear" slope="1.85" intercept="-0.42"` 필터 사각형(`opacity="0.72"`) + `patternTransform="rotate(32)"` `8×8` 패턴(`x=0` `rgba(255,255,255,0.22)`, `x=4` `rgba(0,0,0,0.24)` 세로선).
  2. `static/holo-glitter.svg` (`220×220`, **반드시 `#000000` 배경 rect 포함**): `#ffffff` 원 28개 `(cx,cy,r,op)` = `(18,24,1.3,.95),(54,14,.9,.7),(92,34,1.5,.92),(136,19,1.1,.8),(178,29,1.6,.96),(206,12,.85,.68),(31,64,1,.76),(73,58,1.65,.98),(114,72,.95,.74),(158,62,1.35,.9),(198,76,1.15,.82),(14,108,1.45,.94),(48,98,.85,.66),(88,116,1.25,.88),(129,104,1.7,1),(169,118,.9,.72),(209,106,1.3,.86),(26,152,1.15,.84),(66,144,1.55,.95),(106,162,.95,.74),(146,148,1.35,.9),(186,158,1.6,.96),(19,196,1.5,.92),(59,188,1,.76),(99,204,1.4,.9),(142,192,.9,.7),(176,206,1.55,.95),(211,194,1.1,.8)` + `#fff` 십자선(`stroke-width="0.9" opacity="0.9"`): `(73,58,±5),(178,29,±5),(129,104,±6),(66,144,±5),(186,158,±5),(19,196,±5)`.
  3. `static/holo-cosmos.svg` (`260×260`, **반드시 `#000000` 배경 rect 포함**): `orbA`(`0% #fff/.98, 48% #cbd5e1/.62, 100% #000/0`), `orbB`(`0% #fff/.92, 52% #94a3b8/.52, 100% #000/0`) 방사형 오브 `(44,48,22,A),(128,34,14,B),(212,58,26,A),(78,116,18,B),(168,128,28,A),(32,186,16,A),(114,204,24,B),(218,198,19,A)` + 점선 링(`stroke="#fff" stroke-opacity=".32" stroke-width="1.2"`): `(212,58,r=34,dash="14 8"),(168,128,r=38,dash="18 10"),(114,204,r=31,dash="12 7")`.
  4. `static/card-back.svg` (`660×920` 폴백): 블루 프레임(`rx=34`, `#3b6fd8→#142963`), 내부 스월(`28,28,604×864,rx=22`), 상단 `'POCKET HOLO'`·하단 `'TRADING CARD'` 배너, 중앙 `-12deg` 회전 포케볼(`r=144/136/46/32/19`).
- **고급 심플 카드 뒷면 (`LUXURY_CARD_BACK_SVG` → `` `data:image/svg+xml;utf8,${encodeURIComponent(svg)}` ``)**:
  - `viewBox="0 0 250 350"`, 배경 `rx="14"`(`#111726 → #0b0f1a(50%) → #070a12`), 비네팅(`#1c263b/.48 → 0` at `r=62%`), 내부 다이아 메쉬(`x=18,y=18,214×314,rx=7`, `20×20` `M10 0L20 10L10 20L0 10Z` `#d4b26a` `0.35px/.055`), 외곽 골드 프레임(`x=12.5,y=12.5,225×325,rx=10,w=1.1,op=.68`), 내곽 골드 프레임(`x=18.5,y=18.5,213×313,rx=7,w=0.5,op=.3`), 네 귀퉁이 마름모(`(26,25.5),(224,25.5),(26,324.5),(224,324.5)` 반경 `2.5`), 중앙(`125,175`) 엠블럼(외곽 링 `r=43`, 상하 침 `M0 ∓60 L2.2 ∓43 L0 ∓39 L-2.2 ∓43 Z`, 볼 본체 `r=31` `#090d16`, 상단 호 `M-23.5 -6.5 A24.5 24.5 0 0 1 23.5 -6.5`, 좌우 분할선 `±11.5..±31`, 센터 링 `r=11.5` `#0b101b`, 코어 `r=4`). 뒷면 광택 `.card__back-glare`(`screen` 블렌드) 및 `concealBackAura={true}` 후광 은닉 지원.

### 3.2 `holo-cards.css` 다층 광학 스택 & `holo-mapper.ts` 정밀 수식
- **루트 팔레트 & 속성 후광 변수**:
  - `--sunpillar-1..6`: `hsl(2,100%,73%)`, `hsl(53,100%,69%)`, `hsl(93,100%,69%)`, `hsl(176,100%,76%)`, `hsl(228,100%,74%)`, `hsl(283,100%,73%)`, `--card-edge: hsl(47,100%,78%)`, `--card-back: hsl(215,55%,14%)`, 기본 `--card-glow: hsl(175,100%,90%)`.
  - `data-type`별 `--card-glow`: `water hsl(196,98%,64%)`, `fire hsl(14,96%,62%)`, `grass hsl(122,82%,62%)`, `lightning hsl(50,98%,64%)`, `psychic hsl(282,86%,68%)`, `fighting hsl(26,86%,58%)`, `darkness hsl(198,78%,46%)`, `metal hsl(204,34%,82%)`, `dragon hsl(44,92%,60%)`, `fairy hsl(326,96%,82%)`, `colorless hsl(210,36%,90%)`.
  - 기본 에칭: `--etch-size: 168px 168px; --etch-pos: calc(var(--background-x) * 0.55) calc(var(--background-y) * 0.55);` (`.masked`일 때는 `cover` / `center center`).
- **5층 광학 스택 (`card__front` 내부)**:
  1. **원본 인쇄층**: `Pokémon`은 `PokemonCardArtwork`, `Trainer`는 `TrapCardArtwork`, `Energy`는 `img { filter: contrast(1.035) saturate(1.055); }` (`transform: translateZ(0.01px)` 공통).
  2. **`.card__shine`**: `translateZ(1.2px)`, 기본 `--holo-cap: 0.78`, `opacity: calc(var(--card-opacity) * var(--holo-cap))`, `mix-blend-mode: color-dodge`, `filter: brightness(0.76) contrast(1.34) saturate(1.22)`.
     - `.masked` 카드는 `.card__shine, ::before, ::after`에 `mask-image: var(--mask); mask-size: cover; mask-position: center;` 적용.
     - `:not(.masked) .card__shine` 공통 텍스트 보호 마스크: `--holo-cap: 0.68`, `linear-gradient(180deg, rgba(0,0,0,.96) 0%, rgba(0,0,0,.98) 52%, rgba(0,0,0,.42) 64%, rgba(0,0,0,.38) 88%, rgba(0,0,0,.74) 100%)`. 단 `[data-gallery='true'], [data-tier='5'], [data-tier='6']`는 `0% .96 → 56% .92 → 70% .64 → 88% .64 → 100% .9`로 완만하게 감쇠.
  3. **`.card__sparkle`**: `translateZ(1.38px)`, `opacity: calc(var(--card-opacity) * var(--sparkle-cap))`. `conic-gradient(from var(--pointer-angle) at var(--pointer-x) var(--pointer-y), --sunpillar-1..6..1)`(`180%`) + `var(--glitter-tex)` 2장(`148px` @ `0.95*bg`, `212px` @ `100% - 0.75*bg`), `background-blend-mode: multiply, screen, normal`, `mix-blend-mode: color-dodge`, `filter: brightness(1.06) contrast(1.22)`, 방사 마스크(`0% .96, 34% .64, 68% .16, 92% transparent`). 티어별 `--sparkle-cap`: `Tier 1~2 = display:none`, `Tier 3 = 0.2`, `Tier 4 = 0.38`, `Tier 5 = 0.56`, `Tier 6 = 0.74`.
  4. **`.card__glare`**: `translateZ(1.52px)`, `opacity: calc(var(--card-opacity) * 0.5)`, 방사(`4% #fff/.58, 26% hsl(200,40%,96%)/.24, 90% hsl(220,30%,10%)/.36`) + 선형(`pointer-angle + 35deg`, `34%..50%(#fff/.18)..66%`), `mix-blend-mode: soft-light`. `::after`는 포인터 원형(`0% #fff/.42, 20% .14, 48% transparent`), `mix-blend-mode: overlay; opacity: 0.34`.
  5. **`.card__bevel::before`**: `translateZ(1.68px)` 내부에 `padding: 1.3px`(`Tier 6`·`rare secret`은 `1.5px`), `mask-composite: exclude` 코닉 림(`Tier 1~2` `--bevel-cap: 0.44` 실버, 기본 `0.78`, `Tier 5` `0.92`, `Tier 6` `0.96` 프리즘, `rare secret` `0.98` 골드). `lod-board:not(.interacting)`에서는 `::after`와 `.card__sparkle`을 숨기고 `--card-opacity: 0.16; --background-x: 42%; --background-y: 36%`로 경량화합니다.
- **`holo-mapper.ts` 분기 우선순위 & 전용 Foil/Mask URL 계약**:
  - **순서 주의 (`buildHoloProfile`)**: (1) `'reverse'` 포함 → `rare holo reverse holo`(`Tier 3`) → (2) `forceReverseHolo === true`이면서 `common|uncommon|rare|one diamond|♦1|two diamond|♦2`인 경우에만 `rare holo reverse holo`(`Tier 3`)로 승격(**`♦3`이나 `★1`에는 적용되지 않음**) → (3) 영문 표준 레어도들(`subtypes`에 `'mega'` 포함 시 이 단계에서 `rare holo vmax` `Tier 5` 매칭) → (4) 포켓 기호 레어도: `♦1→common(T1)`, `♦2→uncommon(T2)`, `♦3→rare holo(T3)`, `♦4→`(이름에 `'메가'` 또는 subtype `'mega'`면 `rare holo vmax`, 아니면 `rare holo v`, 둘 다 `Tier 4`), `★1→trainer gallery rare holo(T4)`, `★2→rare ultra(T5)`, **`★3→rare holo vstar(T5)`**, `색이 다른1→rare shiny(T5)`, `색이 다른2→rare shiny vmax(T6)`, `왕관/crown→rare secret(T6)`.
  - **전용 에셋 CDN (`DEDICATED_FOIL_SETS` — 총 23개 세트)**: `swsh1`, `swsh2`, `swsh3`, `swsh35`, `swsh4`, `swsh45`, `swsh45sv`, `swsh5`, `swsh6`, `swsh7`, `swsh8`, `swsh9`, `swsh9tg`, `swsh10`, `swsh10tg`, `swsh11`, `swsh11tg`, `swsh12`, `swsh12tg`, `swsh12pt5`, `swsh12pt5gg`, `pgo`, `cel25` 소속이거나 `curatedOverride` 대상이며 `common/uncommon/rare`가 아닐 때 `baseSetFolder = setClean.replace(/(tg|gg|sv)$/, '')`, `normalizedNum = num.replace(/^swsh/,'').padStart(3,'0')`로 `https://poke-holo.b-cdn.net/foils/{baseSetFolder}/{foils|masks}/upscaled/{normalizedNum}_foil_{etch}_{style}_2x.webp` 생성. 기본 매핑(`rare holo: holo/swholo`, `cosmos: holo/cosmos`, `radiant: etched/radiantholo`, `v: holo/sunpillar`, `vmax|ultra|vstar: etched/sunpillar`, `amazing|rainbow|secret: etched/swsecret`, `shiny: etched/sunpillar(shiny vmax는 swsecret)`) 후, **`isGallery`이면 `holo/rainbow`로 덮어쓰되 `dataRarity`에 `'v'|'ultra'` 포함 시 `etched/sunpillar`, `'secret'` 포함 시 `etched/swsecret`로 재덮어쓰고, `subtypes`에 `'vmax'` 포함 & `rare rainbow`이면 `etched/swsecret`**로 최종 결정합니다.
- **12종 `data-rarity`별 `.card__shine` 합성 공식 요약**:
  1. `common` / `uncommon` / `rare`: `mix-blend-mode: soft-light`, `--holo-cap: 0.16`(`uncommon/rare` `0.24`), `linear(pointer-angle+22deg)`(`220%`) + `radial`(`150%`), `.card__glare` `0.44`, 스파클 숨김.
  2. `rare holo`: `--holo-cap: 0.62`, `var(--foil,none)` + `106deg` 6색 선필러(`4%..40%`, `320%`, pos `((50%-bgX)*2.4)+50%`) + `90deg` 실버 바(`#0d1324..hsl(195,55%,84%)..16%`, `260%×100%`, pos `bgX*1.15`), blend `soft-light, hue, hard-light`, `brightness(.74) contrast(1.36) saturate(1.26)`. `:not(.masked)[data-supertype='pokémon']`는 상단 일러스트 창(`83.6% × 39.5% @ 50% 14.8%`) 불투명 + 전체 바디 반투명(`0.36→0.14→0.34`) 이중 마스크 적용. `::after`는 `-68deg` 선필러 + 방사, `plus-lighter`, `0.36`.
  3. `[data-rarity$='reverse holo']`: `--holo-cap: 0.56`, `var(--foil,var(--grain-tex))` + 포인터 방사(`--card-glow` 믹스, `165%`) + `pointer-angle-25deg` 선형(`240%`), blend `soft-light, screen, hard-light`. `:not(.masked)[data-supertype='pokémon']`는 `mask: none` 및 `clip-path: polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 9%, 8.4% 9%, 8.4% 47.6%, 91.6% 47.6%, 91.6% 9%, 0% 9%)`로 일러스트 창(`8.4%~91.6% × 9%~47.6%`)만 도려내고 프레임 전체에 포일 투사.
  4. `rare holo cosmos`: `--holo-cap: 0.72`, 포인터 `conic` 6색(`190%`) + `var(--cosmos-tex)` 2장(`190px`, `260px` 역방향 패럴랙스), blend `multiply, screen, normal`, 포켓몬 비마스크 `83.6%×39.5%` 창 마스크 동일 적용, `::after` `82deg` `plus-lighter` `0.28`.
  5. `rare holo v`: `--holo-cap: 0.64`, 에칭 + `0deg` 선필러(`220%×620%`) + `133deg` 메탈 바(`290%×110%`), blend `soft-light, hue, hard-light`, `brightness((fromCenter*.22)+.68)`. `::after` `-47deg` 선필러, `mix-blend-mode: exclusion; opacity: 0.46`.
  6. `rare ultra`: `--holo-cap: 0.68`, 에칭 + `0deg` 선필러(`250%×560%`) + `128deg` 실크 바(`270%`), blend `overlay, hue, hard-light`, `::after` 시안·퍼플 방사 `plus-lighter 0.42`.
  7. `rare holo vmax`: `--holo-cap: 0.7`, 에칭 + 포인터 `conic` 선필러(`180%`) + `-38deg` 3색 반복선(`250%`), blend `overlay, screen, hard-light`, `::after` `+180deg` 코닉 `color-dodge 0.48`.
  8. `rare holo vstar`: `--holo-cap: 0.7`, 에칭 + `115deg` 아스트랄 파스텔 반복선(`300%`) + 시안·인디고 방사, blend `overlay, hard-light, screen`.
  9. `trainer gallery rare holo` / `[data-gallery='true']`: `--holo-cap: 0.58`, 에칭 + `122deg` 무지개 오로라 스윕(`260%`) + 골드·시안 방사(`160%`), blend `soft-light, hard-light, screen`.
  10. `radiant rare`: `--holo-cap: 0.76`, 포일 + `+45deg` & `-45deg` `8px` 간격 격자(`22px×22px`, `±26px` 패럴랙스) + 포인터 `conic`(`220%`), blend `overlay, exclusion, exclusion, hard-light`.
  11. `amazing rare` (`--holo-cap: 0.68`, 에칭 + 방사 선필러 `210%`, `overlay, hard-light`) & `[data-rarity^='rare shiny']` (`--holo-cap: 0.7`, 에칭 + `105deg` 실버·시안·핑크 반복선 `300%`, `overlay, hard-light`).
  12. `rare rainbow` (`--holo-cap: 0.76`, 에칭 + 무지개 `conic` `190%` + `-55deg` 무지개 선형 `260%`, `overlay, screen, hard-light`) & `rare secret` (`--holo-cap: 0.78`, 에칭 + 크라운 골드 `hsl(36~56)` `conic` `190%` + `120deg` 골드 선형 `250%`, `overlay, hard-light, screen`).

### 3.3 동적 카드 표면 도안 통일 (`PokemonCardArtwork.svelte` & `TrapCardArtwork.svelte`)
리밸런싱된 도메인 스탯(스타터 HP 70 대칭화, 신규 특성·플립·지형 공명 기술, 물 타입 풀·번개 등 다중 약점, 개정된 서포트·아이템 효과)이 상세 모달뿐 아니라 **바인더·덱 빌더·팩 개봉·배틀 필드·VFX 컷인 등 모든 카드 이미지 표면 자체**에 100% 동일하게 인쇄되도록 반응형 `--u` 비례 도안으로 일원화합니다(전체 원문은 부록 A-6, A-7 참조).

- **공통 반응형 비례 단위계(`--u`) & 3D 레이어 안착**:
  - 각 도안 루트에서 `bind:clientWidth={faceW}`로 실제 카드 폭을 측정해 `--u: ((faceW > 20 ? faceW : 160) * 0.01)px`로 주입하고, 모든 패딩·폰트·보더·크롭 오프셋을 `calc(var(--u) * N)`으로 계산해 `50px` 배틀 슬롯부터 `340px` 쇼케이스까지 인쇄 비율이 1px도 틀어지지 않게 고정합니다.
  - `holo-cards.css`에서 `.card__front > .poke-face, .card__front > .trap-face { position: relative; z-index: 1; transform: translateZ(0.01px); }`로 배치하여 그 위 `.card__shine(1.2px)` / `.card__sparkle(1.38px)` / `.card__glare(1.52px)` / `.card__bevel(1.68px)` 홀로그램 광학 레이어가 카드 도안 위로 그대로 투영됩니다.
- **포켓몬 & 플립 포켓몬 도안 (`PokemonCardArtwork.svelte` — 부록 A-7)**:
  - **정규 스탯 동기화**: `card.tactical?.kind === 'flip-monster'`이면 전술 카탈로그 스펙을 우선하고, 일반 포켓몬은 `ensurePlayableBattleCard(card)`를 통과시켜 리밸런싱된 HP, 진화 단계(`기본`/`1진화`/`2진화`/`🔄 플립`, 서브 배지 `FLIP` + `ex`·`V`·`VMAX`·`VSTAR`), 우상단 진화 전 단계 캡슐(`.evo-tag`), 특성(`.trait-box.ability-trait`) 또는 `[🔄 FLIP]` 반전 효과(`.trait-box.flip-trait`), 최대 2개 기술 행(벡터 속성 구슬 배열 + 기술명 + `[화산 공명]` 등 브래킷 배지 분리 + 데미지 숫자 + 2줄 설명), 하단 **다중 약점 구슬 배열(`weaknesses` 전체 순회 + `+20`)** · 저항력 · 후퇴 비용 무색 구슬을 실시간 조판합니다.
  - **10속성 프레임 팔레트**: `Fire`, `Water`, `Grass`, `Lightning`, `Psychic`, `Fighting`, `Darkness`(다크모드 시트), `Metal`, `Dragon`, `Colorless` 10종의 시트 배경·보더·일러스트 액자 테두리·기술 구분선 컬러 변수를 적용하며, 풀아트(`Boolean(display.holo?.isGallery) || /^[★👑]|왕관|illustration|special art|rainbow|gold/i.test(display.rarity || '')`, `색이 다른1·2`는 표준 프레임)는 풀블리드 일러스트(`inset: 0; object-fit: cover`) 위에 반투명 다크 프로스티드 글래스(`backdrop-filter: blur(5px)`) 상단 바·스킬 패널을 렌더링합니다.
  - **순수 일러스트 창 크롭(`.art-window`)**: 일반 프레임 카드는 `aspect-ratio: 1.72 / 1; overflow: hidden;` 내부 원본 이미지를 `left: -11.75%; top: calc(var(--u) * -20.2); width: 123.5%;`로 정밀 크롭하여 원본 이미지에 인쇄된 구버전 HP·기술 텍스트를 100% 잘라내고 순수 포켓몬 일러스트만 액자에 담습니다.
- **트레이너즈 7티어 통합 도안 (`TrapCardArtwork.svelte` — 부록 A-6)**:
  - **정규 효과 동기화**: `getTacticalCanonicalCard(card.id)` → `getCanonicalRebalancedCard(card.id)` 순으로 조회해 `민화`(HP 50 회복 + 특수상태 해제), `초련`(벤치 교체 + 1드로우) 등 최신 리밸런싱 효과가 카드 표면에 즉시 반영되게 합니다.
  - **7가지 티어 컬러 팔레트 (`tier`, CP 배지는 `showCp = isTrap || isField`)**:
    - `tier-normal` (`함정`): 라벤더 퍼플 시트(`#e7d5f3 → #f5effb`) + 퍼플 캡슐(`#a21caf → #6b21a8`) + 우상단 `CP` 배지
    - `tier-rare` (`레어 함정`): 인디고 시트(`#d7def7 → #f1f4fc`) + 로열블루 캡슐(`#4338ca → #1d4ed8`) + `CP` 배지
    - `tier-ultra` (`ACE 함정`): 골드 메탈 외곽 베젤 + 샴페인 골드 시트(`#f5e2ba → #fcf7ea`) + 앰버레드 캡슐(`#b45309 → #dc2626`) + `ACE · 1장 제한`
    - `tier-field` (`필드`): 에메랄드 시트(`#bbf7d0 → #f0fdf4`) + 그린 캡슐(`#059669 → #047857`) + `◆ 공유 필드 · 지형 공명`
    - `tier-supporter` (`서포트`): 웜 오렌지 시트(`#fed7aa → #fff7ed`) + 오렌지레드 캡슐(`#ea580c → #c2410c`) + `◆ 서포트 효과` (`★`/`왕관` 풀아트 서포트는 `.is-fullart` 풀블리드 일러스트 + 하단 글래스 시트 레이아웃 자동 전환)
    - `tier-tool` (`포켓몬의 도구`): 바이올렛 시트(`#ddd6fe → #f5f3ff`) + 바이올렛 캡슐(`#7c3aed → #5b21b6`) + `◆ 포켓몬의 도구 효과`
    - `tier-item` (`아이템`): 스카이 블루 시트(`#d5ecfa → #f4fafe`) + 스카이 캡슐(`#0284c7 → #0369a1`) + `◆ 아이템 효과`
  - **순수 일러스트 액자 크롭(`.art-window`) & 미로드 도감 폴백(`.effect-crop-box`)**: 일반 트레이너즈는 `aspect-ratio: 1.66 / 1` 내부 이미지를 `left: -10%; top: calc(var(--u) * -23.4); width: 120%;`로 크롭합니다. 효과 텍스트가 아직 로드되지 않은 도감 카드는 `.effect-crop-box`(`left: -8.6u; top: -81.5u; width: 102u; mix-blend-mode: multiply`)로 원본 한글 효과 영역만 시트에 자연스럽게 합성합니다.
  - **하단 규칙 팁 스트립(`.rule-strip`) 5종 통일 규격**: 폰트 `calc(var(--u) * 2.28)` 및 동일한 라운드 스트립 패딩으로 통일합니다.
    - `함정`: `함정 존에 뒷면으로 세트하며 다음 차례부터 발동할 수 있다.`
    - `필드`: `필드 존에 앞면으로 발동하며 양측 지형 공명을 활성화한다.`
    - `서포트`: `서포트는 자신의 차례에 1장만 사용할 수 있다.`
    - `포켓몬의 도구`: `자신의 포켓몬에게 붙여서 효과를 부여한다.`
    - `아이템`: `자신의 차례에 몇 장이라도 사용할 수 있다.`

---

## 4. 부스터 팩 개봉 엔진(10장 규격) · 인터랙티브 절취 연출 · 수집 경제

### 4.1 10장 부스터 팩 생성 엔진 (`pack-engine.ts`)
- **기본 에너지 8종 무제한 풀 (`BASIC_ENERGIES`)**: `Grass(풀)`, `Fire(불꽃)`, `Water(물)`, `Lightning(번개)`, `Psychic(초)`, `Fighting(격투)`, `Darkness(악)`, `Metal(강철)` — `id: basic-energy-{type}`, `images.pokemontcg.io/swsh12pt5/152..159_hires.png` 사용, 수집 여부와 무관하게 덱 구성 시 무제한 투입 가능.
- **갓팩(`isGodPack`) 판정**: `forceGodPack === true` 또는 `Math.random() < 0.025` (**2.5% 확률**, 세트 내 `Tier 4+` 카드 3종 이상일 때) 발동 시 **10장 전원을 `Tier 4~6` 고레어 카드(`slotKind: 'god-hit'`)**로 채웁니다.
- **일반 10장 부스터 슬롯 구성 (`Slots 0..9`) & 풀 폴백 / `isNew` 규칙**:
  - `Slots 0..3` (`common` 4장): 세트 내 `Tier 1` 추출 / `Slots 4..6` (`uncommon` 3장): `Tier 2` 추출 / `Slot 7`: 한국어 포켓 세트(`source === 'ko-pocket'`)는 추가 `Tier 2` 1장, 그 외 세트는 기본 에너지 1장.
  - `Slot 8` (`reverse-holo`): 갤러리 카드가 있으면 `25%` 확률로 갤러리 카드, 아니면 `Tier 1~2` 카드를 `cloneAsReverseHolo(card)`(`id: card.id + '__rev'`, `dataRarity: 'rare holo reverse holo'`, `Tier 3`)로 변환.
  - `Slot 9` (`hit`): 단일 난수 `roll = Math.random()`에 대해 다음 조건 분기를 위에서부터 순차 평가합니다 (`highTierAll = Tier >= 4 전체`, `fallbackPool = setCards.length > 0 ? setCards : BASIC_ENERGIES`):
    - `if (roll < 0.07 && secretHits.length > 0)` → `Tier 6 (secretHits)`
    - `else if (roll < 0.24 && superHits.length > 0)` → `Tier 5 (superHits)`
    - `else if (roll < 0.52 && ultraHits.length > 0)` → `Tier 4 (ultraHits)`
    - `else if (standardRares.length > 0)` → `Tier 3 (standardRares)`
    - `else if (highTierAll.length > 0)` → `highTierAll`
    - `else` → `fallbackPool`
  - **일반 슬롯 폴백 & `isNew` 판정**: `Tier 1`/`Tier 2` 풀이 비어 있으면 `fallbackPool`로 폴백하고, 후보 수가 요청 장수보다 적으면 중복 추출로 개수를 채웁니다. `isNew`는 **팩 생성 직전 보유 카드 ID 집합** 기준으로 판정하므로 한 팩 안에 같은 미보유 카드가 2장 나오면 두 장 모두 `NEW`가 표시됩니다.

### 4.2 부스터 선택 스테이지 & 4단계 개봉 모달 (`PackOpener.svelte` + `PackOpeningModal.svelte`)
- **파우치 스냅 캐러셀 · 랜덤 추출 · 즉시 지급 시점 (`PackOpener.svelte`)**:
  - 좌우 `‹`/`›` 버튼(`460px` 스무스 스크롤), 파우치를 나열합니다. 전체 랜덤 팩은 제거했습니다. 파우치가 여러 종류인 내장 확장팩은 파우치마다 실제 수록 카드만 나옵니다(`filterCardsForBooster`).
  - 중앙 파우치 3D 틸트(`rx = -ny * 13deg`, `ry = nx * 15deg`). 일반 개봉 및 **갓팩 체험(`forceGod = true`) 모두 최소 1장의 팩 티켓이 필요하며, 버튼 클릭 즉시(모달 진입 전) 동일하게 티켓 1장을 차감**(`forceGod`는 추첨 결과만 변경)하고 10장 컬렉션 지급·EXP 정산을 완료합니다.
- **개봉 모달 4단계 상태 머신 (`sealed → dealing → revealing → summary`)**:
  1. **`sealed` (상단 12% 지그재그 절취선 `computePackTearGeometry(seed, progress)`)**:
     - `mulberry32(seed)`: `t = (t + 0x6d2b79f5) | 0` 기반 32비트 결정론적 PRNG. `i = 0..28`(`segments=28`)에 대해 `x = i/28`, 양 끝(`0, 28`)은 `y = 0.12`(`tearY`), 내부 점은 `y = 0.12 + (0.45 + 0.55 * rng()) * 0.018 * (i % 2 === 0 ? 1 : -1)`. 모든 퍼센트 좌표는 `toFixed(2)`로 포맷합니다.
     - **3구간 Polygon 공식**: (a) `clamped <= 0.001`: `body = polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)`, `strip = polygon(0% 0%, 0% 0%, 0% 0%)`; (b) `clamped >= 0.999`: `body = polygon(${fullSeam}, 100% 100%, 0% 100%)`, `strip = polygon(0% 0%, 100% 0%, ${revSeam})`; (c) 진행 중: `px <= clamped` 점들을 모으고 다음 점과 선형 보간한 `(clamped, cutY)`를 추가해 `body = polygon(${cutSeam}, ${cutXPct}% 0%, 100% 0%, 100% 100%, 0% 100%)`, `strip = polygon(0% 0%, ${cutXPct}% 0%, ${revCutSeam})` 생성.
     - 드래그 `progress >= 0.6` 즉시 절단(릴리즈 시 `>= 0.55` 완료, 미달 시 `0` 복귀), 탭(`< 10px`) 또는 `Space`/`Enter`/`ArrowRight` 시 `260ms` 자동 슬래시 → 플래시(`380ms`) + 상단 조각 이탈 → `420ms` 후 `dealing`.
  2. **`dealing` (`560ms`)**: 최대 6장의 뒷면 카드가 `(idx - 2.5) * 2.2deg` 부채꼴로 펼쳐진 뒤 `revealing` 진입.
  3. **`revealing`**: `getPackRevealVisual(card)` 5등급(`matte` / `foil` / `holo` / `shiny` / `crown` — 정확한 `rimShadow`·광선·파티클·플래시 값은 부록 A 참조) 미공개 테두리 예고 → 클릭 시 플립(`screenFlash !== 'none'`이면 왕관 **`680ms`**, 기타 **`380ms`** 화면 플래시; `tier !== 'matte'`이면 **`900ms`** 파티클 버스트), 공개 후 재클릭 또는 좌우 스와이프(`|dx| >= 48px`) 시 **`250ms`** 퇴장 애니메이션 후 다음 카드(마지막 카드면 모든 `revealed = true` 처리 후 `summary`)로 전환.
  4. **`summary` & `Escape` 키 전이 규칙**: `summary` **이전 단계에서 `Escape` 입력 시 모달을 닫지 않고 `summary` 화면으로 건너뛰며**, `summary` 단계에서 `Escape`를 눌러야 모달이 닫힙니다.

### 4.3 수집 경제 · 영속 스키마 · 트레이너 레벨링 · 덱 검증 (`collection-store.svelte.ts`)
- **`localStorage` 스키마(`PersistedState`) & 전체 마이그레이션 규칙**:
  - 키: `pocket_holo_tcg_state_v2_ko` (없을 경우 `pocket_holo_tcg_state_v1` 폴백). 최상위 저장 JSON 스키마(`persist()` 직렬화 payload):
    `interface PersistedState { packCredits: number; craftDust: number; totalPacksOpened: number; owned: Record<string, OwnedCardEntry>; decks: Deck60[]; activeDeckId: string; progression?: TrainerProgressionState; }`
  - 초기값은 `packCredits: 10`(헤더 `+5 무료 충전` 상시 제공), `craftDust: 600`, `totalPacksOpened: 0`, 빈 덱 `deck-pocket-starter`(`name: '나의 20장 공식 배틀 덱'`, `format: 'pocket20'`), `activeDeckId: 'deck-pocket-starter'`, `progression: { level: 1, exp: 0, starterChosen: null, unlockedStarterPacks: [], claimedMilestones: [], battlesPlayed: 0, battlesWon: 0 }`.
  - `seedBasicEnergies()`: 최초 초기화 및 복원 시 기본 에너지 8종을 각각 `Math.max(existing, 20)`장으로 항상 보장합니다.
  - 복원 시: (1) `getCanonicalRebalancedCard(id) ?? getTacticalCanonicalCard(id)`가 존재하는 보유 카드는 해당 정규 카드로 즉시 교체하고(`__rev` 카드는 `id`·`rarity`·`holo`를 유지), 그 외 `card.cardSource !== 'ko-pocket'`인 보유 카드는 `localizeTcgCard`로 한글화, (2) `deck-standard-starter` 및 `deck-theme-*` 구형 덱을 제거하고 남은 모든 덱 `format = 'pocket20'` 강제(빈 배열이면 초기 덱 재생성, `activeDeckId`가 목록에 없으면 `decks[0].id`로 보정), (3) `progression.level = computeLevelFromTotalExp(exp).level` 재계산, (4) `migrateStarterDecksToV2()` 실행 — **`totalPacksOpened === 0`이면 구형 스타터 카드 23종(`A1-230, A1-232, A1-227, A1-034, A1-035, A1-054, A1-055, A1-002, A1-003, A1-044, A1-046, A1-079, A1-083, A1-024, A1-025, A1-026, A1-219, A1-220, A1-221, P-A-007, flip-vulpix, flip-psyduck, flip-bulbasaur`)을 `owned`에서 삭제**하고, `starter-rookie-${pkg.id}` 덱이 존재하거나 `unlockedStarterPacks`에 포함된 패키지의 카드를 최소 수량 보장 및 최신 20장 레시피로 덮어씁니다. `!progression.starterChosen`이면 `showStarterModal = true`.
- **티어별 제작 비용 / 분해 환급 & 4장 초과 일괄 분해**:
  - `Tier 1`: `40✦ / 10✦` | `Tier 2`: `80✦ / 20✦` | `Tier 3`: `200✦ / 60✦` | `Tier 4`: `500✦ / 150✦` | `Tier 5`: `1000✦ / 320✦` | `Tier 6`: `1800✦ / 600✦`.
  - 일괄 잉여 분해(`disenchantExtras()`): 개별 분해 기능은 없으며, **보유 수량이 `4장`을 초과하는 카드(`entry.count > 4`)의 잉여분만 일괄 분해**해 `4장`을 남깁니다(기본 에너지 제외).
- **모든 EXP 발생원 & 레벨업 보상 (`leveling-system.ts`)**:
  - 필요 경험치: `getExpRequiredForNextLevel(lv) = 100 + Math.max(0, lv - 1) * 35` (최대 `Lv.50`). 레벨이 `1` 오를 때마다 **`팩 티켓 +1장` + `제작 더스트 +50✦`**를 즉시 지급합니다.
  - EXP 획득처: (1) **최초 스타터 선택**: `+40 EXP` + `팩 티켓 +3장`, (2) **팩 개봉**: 기본 `+35 EXP` + `신규 카드 종류 수 × 8 EXP`(1회 최대 `+115 EXP`), (3) **배틀 정산**: 택티컬 아레나는 `winner === 'p1'`이면 승리 `+100 EXP`, 아니면 패배 `+50 EXP`; 클래식 로컬 아레나(`PvpBattleArena`)는 매치 종료 시 승자 무관 `+100 EXP` 지급.
  - 레벨 칭호: `Lv.1~4` `태초마을 신예 트레이너` → `Lv.5~9` `공인 체육관 도전자` → `Lv.10~14` `베테랑 택티컬 마스터` → `Lv.15+` `전설의 챔피언 트레이너`.
- **단일 20장 공식 아레나 & 덱 검증 (`deck-validator.ts`)**:
  - **실제 강제 검증 항목**: 총 매수 **정확히 `20장`**, **기본 포켓몬 최소 `1장`**, **동일 카드명 최대 `2장`**(기본 에너지 무제한), **찬란한(`Radiant`) 최대 `1장`**, **`ACE SPEC` subtype/rarity 최대 `1장`**, **ACE 울트라 함정 종류 불문 덱 합산 최대 `1장`**(`isUltraAceTrapCard` — 검증기·스토어 `addCardToDeck`·`DeckCardPickerModal` 3곳에서 강제).
  - **표시/프리셋 기준 항목**: 택티컬 CP 합계(`tactical-decks.ts`에서 계산·표시하며 `deck-validator.ts`에서 초과를 강제 거부하지는 않음).

### 4.4 오박사 연구소 20장 노말 스타터 팩 & 공용 트레이너즈 전수 스펙 (`leveling-system.ts`)
최초 접속(미수령 시 자동 오픈) 또는 상단 `🥼 오박사 연구소` 버튼으로 열며, **아키타입별 최초 선택 시 `unlockedStarterPacks`에 기록하고 20장 카드를 지급합니다(다른 스타터로 변경해도 기존 보유 카드는 회수하지 않으며, 이미 수령한 아키타입 재선택 시 추가 카드 지급 없이 해당 스타터 덱 슬롯만 갱신·활성화)**. 진화/고레어 없이 순수 `♦1` 노말 기본 포켓몬 7장 + 노말 함정 4장 + 아이템 2장 + 기본 에너지 7장 = 20장 고정입니다.

| 스타터 팩 | ♦1 노말 기본 포켓몬 (7장 · ID / HP / 다중 약점 / 기술·특성) | 공통 노말 함정 (4장) | 공통 아이템 (2장) | 기본 에너지 |
| :--- | :--- | :--- | :--- | :--- |
| 🔥 **파이리 불꽃** (`[스타터] 파이리 노말 20장 덱`) | `A1-033` **파이리**×2 (HP70, 물·격투+20, 불꽃세례 `[R] 25` / 화염꼬리 `[R][C] 40` 화산공명)<br>`A1-039` **가디**×2 (HP70, 물·격투+20, 물기 `[C] 20` 부상+5 / 오버차지 화염돌진 `[R][C] 35+` 초과당+25)<br>`A1-042` **포니타**×2 (HP60, 물·격투+20, 불꽃질주 `[R] 20+` 앞면+15)<br>`A1-051` **태우지네**×1 (HP60, 물·번개+20, 유언 `열기 외피` 화상 / 열기감기 `[R] 20` 공깎-10) | `trap-veil-shield`×1<br>`trap-smoke-swap`×1<br>`trap-emergency-capsule`×1<br>`trap-spike-snare`×1 | `P-A-001` **상처약**×1<br>`P-A-005` **몬스터볼**×1 | `basic-energy-fire` ×7 |
| 💧 **꼬부기 물** (`[스타터] 꼬부기 노말 20장 덱`) | `A1-053` **꼬부기**×2 (HP70, 풀·번개+20, 등껍질물대포 `[W] 20` 방어막-10 / 파도타기 `[W][C] 40` 심해공명)<br>`A1-066` **셀러**×2 (HP70, 풀·번개+20, 혀로핥기 `[W] 20` 공깎-5 / 얼음껍질 `[W][C] 35` 앞면 마비)<br>`A1-059` **발챙이**×2 (HP60, 풀·번개+20, 연속거품 `[W] 15+` 앞면+15)<br>`A1-074` **별가사리**×1 (HP60, 풀·번개+20, 오라 `순풍의 별빛` 후퇴-1 & 1에너지 기술+5 / 스피드스타 `[W] 20` 보호막무시) | 위와 동일 (노말 함정 4종 각 1장) | `P-A-001` **상처약**×1<br>`P-A-005` **몬스터볼**×1 | `basic-energy-water` ×7 |
| 🌿 **이상해씨 풀** (`[스타터] 이상해씨 노말 20장 덱`) | `A1-001` **이상해씨**×2 (HP70, 불꽃·악+20, 흡수덩굴 `[G] 20` 회복+10 / 씨폭탄 `[G][C] 40` 태고림공명)<br>`A1-018` **모다피**×2 (HP60, 불꽃·악+20, 선제덩굴 `[G] 20` 무상처+15)<br>`A1-011` **뚜벅쵸**×2 (HP70, 불꽃·악+20, 흡수 `[G] 20` 회복+5 / 독빛가루 `[G][C] 30` 확정 독)<br>`A1-005` **캐터피**×1 (HP60, 불꽃·번개+20, 유언 `생명의 고치` 1드로우 / 친구부르기 `[C] 15` 기본서치) | 위와 동일 (노말 함정 4종 각 1장) | `P-A-001` **상처약**×1<br>`P-A-005` **몬스터볼**×1 | `basic-energy-grass` ×7 |

- **내장 공용 트레이너즈 8종 (`leveling-system.ts` — 클래식 vs 택티컬 실제 탐색·실행 규격)**:
  - 아이템(`♦1`):
    - `P-A-001` **상처약**: 클래식은 **현재 활성 배틀 포켓몬(`player.active`)** HP `20` 회복 / 택티컬은 피해 입은 전열 포켓몬 중 최대 피해 슬롯(없으면 첫 비어있지 않은 슬롯) HP `20` 회복
    - `P-A-005` **몬스터볼**: 무작위가 아니라 **현재 `deck` 배열의 첫 기본 포켓몬(`findIndex`)**을 서치. 택티컬은 `basicIdx >= 0 && me.hand.length < 10`일 때 서치하고, **조건 불충족 시 덱에서 일반 `1장` 드로우로 폴백**합니다(클래식은 기본 포켓몬이 없으면 아무 카드도 가져오지 않음).
  - 서포트(`♦2`, 턴당 1장):
    - `P-A-007` **박사의 연구**: 두 엔진 모두 내 덱에서 최대 `2장` 드로우
    - `A1-220` **이슬**: 클래식은 **속성 무관 현재 활성 배틀 포켓몬(`player.active`)**에 물 에너지 `1개` 부착 / 택티컬은 **첫 앞면 물 속성 슬롯(`!s.faceDown && types.includes('Water')`)을 우선 찾고 없으면 첫 비어있지 않은 슬롯**에 물 에너지 `1개` 부착
    - `A1-219` **민화**: 클래식은 **현재 활성 배틀 포켓몬(`player.active`)** HP `50` 회복 + `status = 'normal'` 해제 / 택티컬은 **피해가 있거나(`damage > 0`) 상태이상(`status !== 'normal'`)인 전열 슬롯(없으면 첫 비어있지 않은 슬롯)을 찾아 HP `50` 회복 + `status = 'normal'` 상태이상 해제**
    - `A1-221` **강연**: 두 엔진 모두 **불꽃 포켓몬에만 이번 턴 기술 피해 `+30`**(`fireDamageBoost += 30`)
    - `A1-223` **비주기**: 두 엔진 모두 **이번 턴 모든 포켓몬 기술 피해 `+20`**(`turnDamageBoost += 20`, 드로우 없음)
    - `A1-225` **초련**: 클래식은 **상대 첫 번째 벤치 포켓몬(`bench.shift()`)을 배틀필드로 끌어내고 기존 배틀 포켓몬은 `status = 'normal'`로 벤치 끝에 보낸 뒤 `1장` 드로우** / 택티컬은 **뒷면을 포함한 상대 전열 모든 포켓몬의 방어막(`tempShield = 0`)을 전부 해제하고, 부착 에너지가 가장 많은 상대 포켓몬 1마리에게 이번 턴 공격력 `-15`(`tempAttackPenalty += 15`) 부여 + `1장` 드로우**
    - 그 외 미지정 트레이너즈: 클래식은 `1장` 드로우 + `player.active` HP `20` 회복 / 택티컬은 `turnDamageBoost += 20` + `1장` 드로우.
  - **정규 카드 오버라이드 규칙 (`getCanonicalRebalancedCard(cardId)`, 내부 비공개 맵 `CANONICAL_REBALANCED_CARDS`)**: 위 스타터 포켓몬 12종 + 공용 트레이너즈 8종 = 총 20종은 `cardId.split('#')[0].replace(/__rev$/, '')` 정규 ID로 조회되어 API 원문보다 항상 우선 적용됩니다. 단 `ensurePlayableBattleCard`에서 `__rev`(리버스 홀로) 카드이거나 원본 `holo.tier`가 더 높은 카드는 원본 `id`/`rarity`/`holo` 광학 프로필을 그대로 보존합니다.

---

## 5. 메인 허브 헤더 · 6탭 분리 구조 · 덱 구성/바인더/추천덱 UX 규격

- **루트 레이아웃(`+layout.svelte`) & 상단 글로벌 헤더 (`+page.svelte`)**:
  - 루트 `.app-shell`: `max-width: 1360px; margin: 0 auto; padding: 1.25rem 1.5rem 4rem;` (`@media (max-width: 640px)`에서는 `padding: 0.8rem 0.85rem 3rem`), `body` 배경은 `radial-gradient(circle at 15% 10%, rgba(37,99,235,.16), transparent 42%), radial-gradient(circle at 85% 15%, rgba(168,85,247,.14), transparent 42%), #050914`. 상단에 `collectionStore.levelUpBanner` 존재 시 sticky(`top: 0.75rem; z-index: 260`) 레벨업 토스트 노출, 루트 말미에 전역 `CardInspectorModal`(`battleMode={collectionStore.inspectedContext === 'battle'}`) 마운트.
  - 좌측 브랜드 블록: 포켓몬스터 컬러 오브 아이콘 + `Poké-Holo TCG Arena 🇰🇷` 타이틀.
  - 우측 경제 바(`economy-bar`): 트레이너 레벨·칭호·EXP 프로그레스 바(`Lv.{n} / EXP`) → `🥼 오박사 연구소` 버튼 → `개봉한 팩` 카운터 → `수집 카드 (종/장)` 카운터 → `더스트(✦)` 필 → `팩 티켓(장)` 필 + `+5 무료 충전` 버튼.
- **6개 독립 탭 역할 분리**:
  1. `⚡ 한국 부스터 팩 개봉` (`PackOpener.svelte`): 27개 세트 / 33종 파우치 스냅 캐러셀 및 10장 홀로그램 팩 절취 개봉 연출
  2. `⚔️ 유저 배틀 아레나 (20장 아레나)` (`PvpBattleArena.svelte`): 듀얼 룰(`tactical` / `classic`), AI 대전(`online-sim`) & 로컬 2P(`local-pvp`), PC/모바일 전환
  3. `🃏 덱 구성 (20/20)` (`DeckBuilderView.svelte` + `DeckCardPickerModal.svelte`): **오직 내 활성 덱 20장 슬롯만 표시하는 전용 화면** (덱 슬롯 선택 / 새 덱 생성 / 비우기 / 삭제 지원 — 커스텀 덱 복제 버튼 없음, `✏️ 이름 변경`, `➕ 카드 추가`, 실시간 검증 배지)
  4. `📖 내 바인더` (`CollectionBinder.svelte`, `mode="binder"`): **덱 편집 버튼이 일절 없는 순수 수집 앨범** (검색·속성·종류·**최소 레어도 티어 이상(`tier >= filter`)** 필터, **`4장 초과` 잉여 일괄 분해**, 상세 모달 연동 제작 — 개별 분해 버튼 없음)
  5. `🏆 한국어 포켓몬 추천 덱` (`KoreanMetaDecks.svelte`): 한국어 메타 덱 아키타입 조회 및 **원클릭 무료 지급·즉시 장착** — 카드당 `Math.max(1, Math.min(2, entry.copies))` 매수 기준으로 미보유·부족 카드를 **더스트 차감 없이 즉시 지급**하고, 고정 슬롯 ID `meta-${detail.slug}` 덱을 생성(재장착 시 동일 슬롯 덮어쓰기)하여 활성 덱으로 설정합니다.
  6. `🇰🇷 한국 카드팩 도감 (27종)` (`CollectionBinder.svelte`, `mode="expansion"`): 세트별 전체 카드 도감 열람, 미보유 카드는 반투명(`opacity: 0.5`, 호버 시 `1.0`)으로 표시하며 상세 모달에서 더스트 제작 및 덱 추가 가능.

### 5.1 덱 구성 화면(`DeckBuilderView.svelte`) 필수 UX 디테일
- **20장 전용 슬롯 그리드**: 동일 카드도 1장당 1슬롯씩 펼쳐 현재 담긴 카드 슬롯과 남은 빈 슬롯(`+ 카드 추가` 점선 카드)을 합쳐 항상 **정확히 20칸**으로 시각화합니다.
- **바인더 다중 추가 모달 (`DeckCardPickerModal.svelte`)**: `✏️ 이름 변경` 바로 옆 `➕ 카드 추가` 버튼(및 빈 슬롯) 클릭 시 열리며, 보유 카드 + 기본 에너지 8종 목록에서 모달을 닫지 않고 연속 클릭해 20장까지 담을 수 있습니다(비활성 조건: 해당 카드 ID `2장`(울트라 함정은 덱 합산 `1장`) 도달, 동일 이름 `2장` 초과 시 스토어가 거부하고 토스트로 안내, 보유 수량 소진, 덱 `20장` 만석).
- **플로팅 제거 버튼(`✕ 제거`) 반응형 노출 & 3D 호버 깜빡임 방지**:
  - 데스크톱(`@media (hover: hover) and (pointer: fine) and (min-width: 821px)`): 기본 `opacity: 0; pointer-events: none;`, 슬롯 호버/포커스 시에만 노출. 모바일/터치: 상시 노출(`opacity: 1`).
  - **필수 Z-평면 격리**: `HoloCard`를 `.card-holo-isolate { position: relative; z-index: 1; isolation: isolate; }`로 감싸 3D 회전 평면을 가두고, `.floating-remove-btn`은 형제 요소(`z-index: 40; transform: translateZ(0);`)로 띄워 마우스 호버 시 제거 버튼이 깜빡이는 현상을 원천 차단합니다.

### 5.2 정제된 카드 상세 모달 (`CardInspectorModal.svelte`)
- 돋보기 클릭, 우클릭 또는 모바일 롱프레스로 열리며, **일러스트레이터명, 플레이버 텍스트, `전용 전술 카드` 상단 중복 배지를 모두 제거**하고 좌측 `HoloCard(lod="showcase")` + 우측 핵심 전투 정보만 표시합니다.
- 일반 포켓몬(`supertype === 'Pokémon'` & 비-플립)은 `ensurePlayableBattleCard`를 통과시켜 **상단 5대 역할군 배지(`⚡ 속공형` / `🛡️ 요새형` / `🩸 집행자형` / `🔮 교란형` / `🌱 지휘관형` — `getArchetypeMeta`), 특성(`abilities`), 정규화된 기술 목록, 다중 약점 배지(`weaknesses` 전체 루프 + `+20`), 저항력, 후퇴 비용(부착 에너지 트래쉬 안내)**를 동적 카드 표면과 100% 일치하게 노출합니다.
- prop 이름은 `battleMode?: boolean`이며, `const isTacticalSpecial = Boolean(tacticalMeta && tacticalMeta.kind !== 'standard')` 기준으로 **`!battleMode && !isTacticalSpecial`(전술 메타가 없거나 `tactical.kind === 'standard'`인 일반 카드이면서 비전투 상태)일 때만 하단 더스트 제작 버튼과 활성 덱 추가 액션을 표시**하고(개별 분해 액션 없음), 배틀 모드이거나 특수 전술 카드(`flip-monster`/`trap`/`field`)일 때는 하단 액션 바를 숨깁니다.

---

## 6. 배틀 시각·모션 이펙트 시스템 & 20장 택티컬/클래식 아레나 엔진

### 6.1 스타디움 5종 배경 · 카드 컷인 5종 · 원소 공격 VFX 9종 · 물리 모션 6종
- **스타디움 3D 배경 (`BattleStadiumBackdrop.svelte` + `STADIUM_THEMES`)**:
  - 상단 아레나 바에서 `'auto'`(활성 필드 또는 주력 속성 자동 매칭) 및 수동 5종 선택 가능:
    1. `volcano` (**🌋 홍련섬 체육관** — Fire/Fighting: `#1c0608 → #471014`, 룬 `#fb923c`, 파티클 `🔥/✦/🔸`)
    2. `cyber-thunder` (**⚡ 갈색시티 체육관** — Lightning/Metal/기본: `#081126 → #1c2559`, 룬 `#facc15`, 파티클 `⚡/💠`)
    3. `astral-shrine` (**🔮 노랑시티 체육관** — Psychic/Darkness: `#130726 → #2e1052`, 룬 `#c084fc`, 파티클 `🔮/🪐`)
    4. `emerald-grove` (**🌿 무지개시티 체육관** — Grass: `#041c14 → #0b3b2a`, 룬 `#4ade80`, 파티클 `🍃/🌿`)
    5. `abyss-colosseum` (**🌊 블루시티 체육관** — Water: `#041428 → #0c3158`, 룬 `#38bdf8`, 파티클 `💧/🫧/❄️`)
  - 래퍼 `perspective: 560px` + 격자(`width: 150%; height: 135%; background-size: 46px 46px; transform: rotateX(56deg) translateY(8%);` — 전체 스타일은 부록 C-3/C-4 참조) + 중앙 이중 역회전 포케 룬 서클(`28s` 정방향 / `16s` 역방향) + 상·하 진영 속성 오라(`p2` 상단 vs `p1` 하단) 및 중앙 `clash-beam` 충돌선 + **부유 파티클 `14개`(`idx = 0..13`: `left = (idx * 7.3 + 5) % 94 %`, `animation-delay = (idx * 0.65) % 6 s`, `animation-duration = 5.5 + (idx % 5) * 1.3 s`, `font-size = ${0.72 + (idx % 3) * 0.24}rem`)** 렌더링.
- **카드 발동 시네마틱 5종 (`CardPlayVfxEvent`, 지속 `1350ms` / `fxFadeOut 1.35s`)**:
  - `basic-summon`(`pillarBeam 0.85s` + `summon-ring 190px/130px` `ringExpand 0.9s` + `ballPop 0.48s` + `cardZoomIn 0.45s`), `evolution`(`flashQuick 0.55s` + 프리즘 기둥 + 이중 `evo-shockwave 220px` `1s`/`+0.12s`), `energy-attach`(`6방향 60deg` `orbConverge 0.72s` + `corePulse 0.75s`), `trap-set`(고급 뒷면 SVG + `summon-ring` 전개), `trainer-cutin`(`skewX(-8deg)` `slashIn 0.38s` 배너). 추가 종류 `trap-activate`(3D 리버스 플립)·`field-deploy`(지형 홀로그램)는 전용 연출 원문을 받기 전까지 `trainer-cutin` 배너로 표시합니다. **이때 `basic-summon`, `evolution`, 모든 `trainer-cutin`(함정·필드·서포트·아이템 전원) 카드 컷인은 정적 `<img>`가 아니라 `<HoloCard card={cardPlayEvent.card} lod="board" eagerImage={true} />`로 렌더링하고(포인터 차단은 부모의 `pointer-events: none`이 담당) 동적 리밸런싱 도안을 100% 동일하게 노출합니다.**
- **원소 공격 투사체 9종 · 코인 토스 · 특수 배지 시퀀스 (`AttackMotionVfxEvent` + `BattleVfxStage.svelte` — 전체 원문은 부록 C-2/C-3 참조)**:
  - **타이밍 & 표시 데미지**: `phase = 'windup'`(`0~270ms`) → `'impact'` 전환 후 **택티컬 아레나는 총 `1020ms` 후 종료**, **클래식 아레나는 `270ms + 740ms = 1010ms` 후 종료**합니다. 타겟 존(`.target-zone`, `240×240px`)은 공격자가 화면 하단 플레이어일 때 `top: 16%`, 상단 상대일 때 `bottom: 16%`에 배치됩니다. 데미지 팝업(`dmgPopUp 0.78s`)은 실제 정산된 최종 데미지(`finalDamage ?? previewDamage`)를 표시하며, 코인 토스 기술은 3D 회전 코인 스탬프(`.coin-toss-rack > .coin-3d`: `HEADS ✦` 골드 / `TAILS` 슬레이트), 약점 적중 시 **`⚡ WEAKNESS +20 CRITICAL!`**, 추가 효과 발동 시 `.effect-badges-row`(`effectBadges`), 기절 시 `💥 K.O. FINISH!` 배지를 함께 띄웁니다.
  - **9속성 팔레트(`primary / secondary`) · 투사체 키프레임 · 물리 모션(`ELEMENT_VFX_MAP`)**:
    - `Fire` (`#f97316 / #ef4444`): `fire-eruption` (`fire-stream 96×230px` `streamBlast 0.55s` + `burst-ring 0.62s` + `8방향 45deg` `sparkFly 0.62s`) / 모션 `flame-charge`
    - `Lightning` (`#facc15 / #38bdf8`): `thunder-strike` (`lightning-svg` `boltFlicker 0.45s steps(2,end)`) / 모션 `volt-dash`
    - `Psychic` (`#c084fc / #ec4899`): `psychic-nova` (`psy-blackhole 110px` `corePulse 0.6s` + 이중 `psy-orbit 185×82px` `spinCwFast 0.9s`) / 모션 `psy-warp`
    - `Water` (`#38bdf8 / #2563eb`): `hydro-vortex` (`hydro-beam 82×230px` `streamBlast 0.55s`) / 모션 `aqua-surge`
    - `Grass` (`#4ade80 / #10b981`): `leaf-tempest` (`slash-svg` `slashCut 0.42s`) / 모션 `blade-spin`
    - `Fighting` (`#fb923c / #b45309`): `meteor-impact` (`fist-crater` `cardZoomIn 0.32s`) / 모션 `heavy-slam`
    - `Darkness` (`#818cf8 / #312e81`): `shadow-claw` (`slash-svg` 3연 참격 `slashCut 0.42s`) / 모션 `blade-spin`
    - `Metal` (`#e2e8f0 / #64748b`): `steel-laser` (`slashCut 0.42s` 십자 섬광, `Colorless`와 공용) / 모션 `heavy-slam`
    - `Colorless` (`#f8fafc / #94a3b8`): `star-slash` (`slashCut 0.42s` 십자 섬광) / 모션 `volt-dash`
- **물리 카드 돌진 & 피격 클래스 계약 (`battle-motions.css`)**:
  - **공격 슬롯 클래스**: `.atk-actor.motion-{motionType}` (`--atk-dir: -1` 하→상, `1` 상→하): `motion-flame-charge`(`0.68s`: `24% -18px/.92/-4deg → 55% +62px/1.16/4deg`), `motion-volt-dash`(`0.62s steps(6,end)`: `20% -22px/18px → 40% +24px/42px → 65% 0/68px/1.14`), `motion-psy-warp`(`0.72s`: `35% 1.16/24px/-3deg → 65% 1.2/32px/3deg`), `motion-aqua-surge`(`0.68s`: `30% 16px/22px/6deg → 60% -8px/58px/1.12/-5deg`), `motion-blade-spin`(`0.65s`: `30% 20px/-16deg → 60% 60px/18deg/1.15`), `motion-heavy-slam`(`0.7s`: `35% -34px/1.22 → 62% +66px/1.14`).
  - **피격·버프·카메라 클래스**: 피격 슬롯 `.def-victim-impact`(`defenderHitRecoil 0.52s`: `18% -12px/-6px/-6deg → 36% +13px/6px/6deg` + `brightness(1.6)`), 소환/진화/충전 오라 `.mon-aura-highlight`(`buffPulse 0.95s`), 아레나 전체 `.arena-impact-shake`(`arenaCameraShake 0.42s`: `-7/5 → 8/-6 → -6/-4 → 5/4 → -3/2px`; 별도 `.arena-impact-heavy` 클래스는 없음).

### 6.2 듀얼 배틀 룰(클래식 & 택티컬) · 전투 계산 공식 (`PvpBattleArena.svelte` + `battle-engine.ts` + `tactical-*`)
- **배틀 모드 컨트롤**:
  - 대전 모드는 로컬 매치 ID(`TAC-####` / `KR-####`)로 동작하는 `'online-sim'`(AI 대전) 및 `'local-pvp'`(로컬 2인 대전 — **패스앤플레이 가림막 `passShield`는 택티컬 컨트롤러 전용**이며 클래식 모드는 현재 활성 플레이어 시점으로 즉시 전환) 시뮬레이션입니다. 뷰포트는 `자동(< 900px)` / `PC 와이드` / `모바일(430px)` 전환을 지원합니다.
- **클래식(`classic`) 오프닝 · 5대 역할군 합성 · 특성 · 상태이상 체크업 (`battle-engine.ts`)**:
  - **오프닝 & 행동 가드**: 모든 카드는 `ensurePlayableBattleCard`(부록 E-2 원문 참조)로 정규화되어 **기존 `attacks`가 비어 있는 카드는 5대 역할군(`striker` / `bastion` / `executioner` / `trickster` / `engine`) × 속성 기반 전술 기술을 합성받고(기존 기술 보유 카드는 원문 기술을 그대로 유지하며 지형 공명을 주입하지 않음), 기존 `abilities`가 없는 진화·`ex` 포켓몬 전체와 기본 포켓몬 약 1/3(카드 ID 해시 기준)은 결정론적 특성을 부여받으며, 전 포켓몬에 다중 약점(`resolveNaturalWeaknesses`)**이 보장됩니다(렌탈 폴백용으로 `A1-230 파이리`, `A1-034 리자드`, `A1-253 리자몽 ex`, `A1-255 파이어 ex`, `A1-094 피카츄`, `A1-095 라이츄`, `A1-259 피카츄 ex`, `A1-260 썬더 ex`, `A1-129 뮤츠 ex` 내장). 오프닝 시 배틀 포켓몬 `1마리`(주력 속성 기본 에너지 `1개` 무료 부착) + 벤치 초기 최대 `1마리`(진행 중 벤치 최대 `5마리`), 초기 손패 `4장`(선공 시작 드로우 후 `5장`), 프라이즈 `3장`. **선공 첫 턴(`turnNumber === 1 && activePlayer === firstPlayer`)에는 공격과 서포트 사용이 금지되나 아이템 사용은 가능**합니다.
  - **특성 4종(`ability-effects.ts` — 부록 E-1) & 후퇴**: 벤치 소환 시 `on-enter`, 진화 시 `on-evolve` 특성(상대 세트 함정 1장 투시 — 택티컬 전용 / 아군 전원 HP 회복, 합성 특성은 `15` / 자신에게 주력 기본 에너지 1개 부착), 생존 중 `aura` 특성(**동명 오라 중복 중첩 불가**: 아군 공격 `+10`, 아군 중갑 피격 `-10`, 후퇴 비용 `-1` + **1에너지 기술 `+5`**), 기절 시 `last-wish` 유언 특성(1장 드로우 / 공격자 화상·독·마비 / 공격자 `15`·`20` 반격)이 자동 발동합니다. 후퇴는 **손패가 아닌 배틀 포켓몬에 부착된 에너지를 `max(0, retreatCost - retreatDiscount)`개 트래쉬**하여 벤치와 교대합니다(`asleep`/`paralyzed` 상태에서는 공격·후퇴 모두 불가).
  - **공격 정산 & 동시 기절 & 체크업**: `parseAttackBonusSpec`으로 코인 토스(`rollCoinFlips`), 개체수 비례, 오버차지(`초과 에너지 × +25`), 부상·선제·역경·상대 에너지 비례, 지형 공명(`stadiumTheme`), 다중 약점(`+20` 가산식), 중갑 오라(`-10`) 및 `tempShield`(관통 기술/성소 공명 시 무시, **비관통 피격에 적용되는 즉시 `tempShield = 0` 소모**)를 계산하고 가시 반사(`thornsDamage` — **실피해 `finalDmg > 0` 발생 시 반격 후 즉시 `thornsDamage = 0` 소모**)·자힐·벤치 치유·에너지 가속(`열풍 날개` 등)/트래쉬(`홍련의 폭풍` `-2`, `10만볼트` `-1`)·벤치 스플래시·반동(`selfRecoil`)·상태이상(`poisoned`/`burned`/`paralyzed`/`asleep`)을 적용합니다. 이후 **수비 활성 기절 → 공격자 반동/가시/유언 기절 → 수비 벤치 스플래시 기절** 순으로 정산하며(프라이즈는 `VMAX 3장`, `ex/V/VSTAR/GX 2장`, 일반 `1장`), 양측 승리 조건 동시 충족 시 **승리 조건 충족 수(`프라이즈 0장` + `상대 필드 전멸`, 최대 2개) → 남은 벤치 포켓몬 수 → 현재 공격 플레이어** 순으로 승자를 가립니다. 턴 종료 체크업 시 종료 진영 `paralyzed` 자동 해제 후 `['p1', 'p2']` 순서로 배틀 포켓몬의 `poisoned`(`10` 피해), `burned`(`15` 피해 + `50%` 동전 회복), `asleep`(`50%` 동전 기상)을 순차 처리(도중 승자 발생 시 즉시 반환)하고, 다음 턴 시작 진영의 미소모 `tempShield = 0, thornsDamage = 0`을 해제한 뒤 1장을 드로우합니다.
- **택티컬(`tactical`) 오프닝 · 행동 가드 · 오버히트 · 전투 커밋 공식 (`tactical-battle-engine.ts` + `tactical-combat.ts`)**:
  - **오프닝 손패 확보 순서 & 초기 배치**: 각 플레이어 `frontRow 3칸` + `trapRow 3칸` + 중앙 공유 `activeField 1칸`, `3킬`(프라이즈 3점) 선취 승리. 셔플된 20장 풀에서 기본 포켓몬 1장을 꺼내 `frontRow[0]`에 배치(**`id === 'p2' && starter.tactical.kind === 'flip-monster'`이면 `faceDown = true`, 그 외 앞면**, `summonedTurn = 0`)한 뒤, **남은 19장을 다시 셔플해 시작 손패 5장과 프라이즈 3장을 순서대로 분리**하며(특정 카드 우선 추출 없음), 이어서 **선공 `p1`이 개막 `1장` 추가 드로우(`drawCards(p1, 1)`)를 수행해 개막 시점 손패는 `p1` 6장 / `p2` 5장**이 됩니다.
  - **행동별 가드 · 함정 조건 · 후퇴**:
    - 턴당 일반/뒷면 소환(`summonedThisTurn`) 1회, 수동 에너지 부착(`energyAttachedThisTurn`) 1회, 서포트(`supporterUsedThisTurn`) 1회, 필드 발동(`fieldPlayedThisTurn`) 1회(선공 `turnNumber === 1` 공격 불가).
    - **능동 반전 가드(`manualFlipMonster`)**: `slot.faceDown === true`이면서 **`slot.summonedTurn < match.turnNumber`**여야 가능(같은 턴 세트·은신 직후 재반전 불가).
    - **함정 발동 조건(`findReadyTraps` vs 프리체인 직접 발동)**: `findReadyTraps(match, defenderId, 'on-summon' | 'on-attack')`은 **정확히 해당 트리거(`trapTrigger === trigger`)이면서 `trap.setTurn < match.turnNumber` & `trap.sealedTurn !== match.turnNumber`인 함정만** `TacticalChainModal` 응답 후보로 반환하며, `'free-chain'` 함정은 체인 모달에 포함되지 않고 내 턴에 동일한 세트/봉인 조건 하에 함정 슬롯의 직접 발동 버튼으로 실행합니다.
    - **택티컬 특성 발동(`applyEnterOrEvolveAbilities` & `last-wish`)**: 앞면 소환(`on-enter`) 및 진화(`on-evolve`) 시 미공개 세트 함정 1장 투시 공개(`enterPeekTrap`), 전열 아군 전체 HP 회복(`enterHealAllies`), 자신에게 주력 속성 에너지 1개 부착(`enterAttachSelfEnergy`)을 실행하며, 유언(`last-wish`) 특성은 **앞면(`!mon.faceDown`) 상태에서 기절했을 때만** 발동합니다.
    - **오버히트(`🌡️예열`)**: 순수 기본 위력 **`rawBaseDmg >= 90`** 기술 사용 시 `overheatUntilTurn = match.turnNumber + 2` 부여. 오버히트 활성(`overheatUntilTurn >= match.turnNumber`) 중에는 **공격력이 `-10` 감소**하며, `isAttackLockedByOverheat`에 의해 **`(totalAttacks > 1 && attackIndex > 0) || baseDmg >= 40` 조건(즉 2번째 이후 모든 기술 및 기본 위력 `40` 이상인 1스킬 모두)이 봉인**됩니다.
  - **체인 응답 & 다단계 데미지 커밋 순서**:
    - 상대 소환(`on-summon`)/공격 선언(`on-attack`) 이벤트 시 `TacticalChainModal`에서 해당 트리거 함정 **1장 발동 또는 패스** 선택(AI는 첫 발동 가능 함정 자동 선택).
    - 공격 커밋 순서: **(1)** 피격 대상이 뒷면이면 강제 플립 + `[🔄 FLIP]` 기본 효과 즉시 실행 → **(2)** 생존 공격자·피격자 재확인 → **(3)** 기본 위력 + 코인 토스(`rollCoinFlips`) + 전열 개체수 비례 + `[오버차지]`(초과 에너지 전량 소모 × `+25`) + 아군 공증 오라(`+10`, 동명 미중첩) + 후퇴 오라 `1에너지 기술 +5` + 부상/선제/역경/상대 에너지 비례 + `turnDamageBoost` + `fireDamageBoost` - `tempAttackPenalty` - 오버히트 감쇄(`-10`) → **(4)** 공유 필드 속성 버프(`+15`) + 지형 공명(`+10`, **공유 필드 버프와 합산 최대 `+20` 상한**, 심해 단독 타겟 `+5`) 및 화산 뒷면 불꽃 피격 감쇄(**`-15`**) → **(5)** 다중 약점 배열(`defender.weaknesses`) 중 공격자 주 속성 일치 시 **`+20` 가산** → **(6)** 함정 반감(`halveDamageThisCombat`) 시 **`Math.floor(total * 0.5)`** → **(7)** 수비 측 중갑 오라(`-10`) 및 방어막(`tempShield`, 관통 기술 또는 성소 공명 시 무시하며 **비관통 피격에 적용되는 즉시 `tempShield = 0` 소모**) 차감 후 `Math.max(0, ...)` 클램프 → **(8)** 가시 반사(`thornsDamage`, **실피해 `finalDmg > 0` 발생 시 반격 후 즉시 `thornsDamage = 0` 소모**) · 자힐/전열 치유 · 다음 턴 방어막/가시 예약 · 에너지 강탈/트래쉬 · 함정 봉인 · 드로우/서치 · 전열 스플래시 · 반동 · 상태이상 부여 · 처형 보너스 에너지 → **(9)** `sweepKnockouts`(비턴 수비 진영 → 턴 공격 진영 순서로 유언 연쇄 포함 최대 3패스 기절 정산, `ex` 기절 시 `+2 KO`; **양측 동시 목표 달성 시 `knockoutsScored` 비교 → 생존 전열 슬롯 수 비교 → 현재 `activePlayer` 순으로 승자 결정**) 후 승자 미발생 시 자동 `endTacticalTurn`.
  - **`endTacticalTurn` 정확한 순서**: **(a)** `field-abyss` 활성 시 종료 진영 물 포켓몬 전원 HP `15` 회복 → **(b)** 종료 진영 `paralyzed` 자동 해제 및 `tempAttackPenalty = 0, evolvedThisTurn = false, turnDamageBoost = 0, fireDamageBoost = 0` 초기화 → **(c)** 양측 앞면 포켓몬 상태이상 체크업(`poisoned` `10`, `burned` `15`+50% 해제, `asleep` 50% 해제) 및 `sweepKnockouts` → **(d)** `activePlayer` 교대 & `turnNumber += 1` → **(e)** **다음 턴 시작 진영의 미소모 `tempShield = 0, thornsDamage = 0`** 해제(피격되지 않아 남아 있던 잔여분만 내 다음 턴 시작 시 해제) 및 턴당 행동 플래그 초기화 후 1장 드로우(0장 드로우 시 덱 아웃 패배).
  - **뒷면 정보 은닉 · CP 산식 · AI 루틴(`runTacticalAiMainStep` → `chooseTacticalAiAttack`)**: 뒷면 포켓몬 부착 에너지는 상대 시점에서 회색 `?` 오브로 은닉(내 시점만 `owner-peek-chip` 및 실제 속성 노출). 일반 카드 CP 환산식 `Energy=0, Trainer=4, ex=20, Stage2=5, Stage1=3, Basic=2`. AI는 **(1) 능동 반전(`manualFlipMonster`) → (2) 전열 빈 슬롯 소환(`flip-monster` 뒷면 우선, 일반 기본 앞면) → (3) 기존 세트된 `free-chain` 함정 발동 → (4) 공유 필드 발동 → (5) 일반 트레이너즈 사용 → (6) 손패 함정 뒷면 세트 → (7) 앞면 첫 슬롯(없으면 첫 슬롯)에 에너지 부착 → (8) 공격(상대 첫 비어있지 않은 슬롯을 타겟으로, 내 슬롯을 순차 순회하며 기술을 역순 `[length - 1 .. 0]`으로 검사해 첫 사용 가능 기술 실행)** 순으로 수행합니다.

### 6.3 전술 카드 27종 전수 스펙 카탈로그 (`tactical-catalog.ts` — ID · 이미지 경로 · 스탯 · 효과)

#### A. 플립(FLIP) 몬스터 10종 (홀로 매핑: `♦2` 4종 → `rare holo reverse holo` T3 / `♦3` 윤겔라 → `rare holo` T3 / `★1` 5종 → `trainer gallery rare holo` T4)
| ID | 이미지 경로 | 카드명 (속성/HP/다중약점/레어/CP) | `[🔄 FLIP]` 기본 효과 (피격·능동 공통) | `[✨ 능동 반전 보너스]` (**실제 엔진 실행 결과 기준**) | 기술 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `flip-gastly` | `A1/120` | **고오스 [FLIP]** (초/60/악·격투+20/`♦2`/4CP) | 상대 함정 존 세트 1장 투시 공개 + 이번 턴 발동 봉인 | 상대 전열 1마리의 마지막 에너지 1개 제거(`attachedEnergies.pop()`, 손패 반환 없음) | 도깨비불 `[P]` 25 |
| `flip-kadabra` | `A1/116` | **윤겔라 [FLIP]** (초/80/악+20/`♦3`/5CP) | 에너지가 가장 많은 상대 포켓몬 에너지 1개 트래쉬 | 내 덱에서 1장 드로우 | 마인드잽 `[P]` 20 (상대 다음 턴 피해 -10) / 사이코 샷 `[P][C]` 50 |
| `flip-voltorb` | `A1/099` | **찌리리공 [FLIP]** (번개/60/격투+20/`♦2`/4CP) | 상대 전열 1마리에 즉시 `25` 감전 피해 | 대상 주력 기술을 1턴 오버히트 봉인 | 전기자석파 `[L]` 25 |
| `flip-electrode` | `A1/235` | **붐볼 [FLIP]** (번개/80/격투+20/`★1`/5CP) | 상대 전열 **모든** 포켓몬에 각각 `15` 광역 피해 | **플립한 자기 자신에게** 번개 기본 에너지 1개 부착 | 롤링볼트 `[L]` 20 / 일렉트릭 볼 `[L][C]` 50 |
| `flip-bulbasaur` | `A1/227` | **이상해씨 [FLIP]** (풀/70/불꽃·악+20/`★1`/3CP) | 내 전열 **모든** 포켓몬 HP 각 `20` 회복 + 보호막 `10` | 내 덱에서 1장 드로우 | 흡수덩굴 `[G]` 20 (회복+10) / 씨폭탄 `[G][C]` 40 |
| `flip-psyduck` | `A1/057` | **고라파덕 [FLIP]** (물/70/풀·번개+20/`♦2`/4CP) | 상대 전열 1마리에 `20` 피해 + 상대 함정 1장 1턴 봉인 | 자신에게 물 기본 에너지 1개 부착 | 물대포 `[W]` 25 |
| `flip-vulpix` | `A1/037` | **식스테일 [FLIP]** (불꽃/60/물·격투+20/`♦2`/4CP) | 상대 주력에 `20` 화상 피해 + 다음 공격력 `-20` 감소 | **플립한 자기 자신에게** 불꽃 기본 에너지 1개 부착 | 여우불 `[R]` 25 (상대 다음 턴 피해 -5) |
| `flip-diglett` | `A1/238` | **디그다 [FLIP]** (격투/60/풀·물+20/`★1`/3CP) | 상대 전열 최저 잔여 HP 포켓몬에 `20` 직격 피해 | 다음 상대 턴까지 받는 피해 `-15` 경감 | 진흙뿌리기 `[F]` 25 (자상 시 +10 추가 피해) |
| `flip-meowth` | `A1/246` | **나옹 [FLIP]** (무색/60/격투+20/`★1`/3CP) | 즉시 내 덱에서 1장 드로우 | 1장 더 뽑아 총 2장 드로우 | 할퀴기 `[C]` 25 |
| `flip-ditto` | `A1/247` | **메타몽 [FLIP]** (무색/80/격투+20/`★1`/5CP) | 자신 피해 `25` 회복 + 상대 전열 1마리에 `25` 반사 피해 | 자신에게 무색 에너지 1개 부착 | 카피잽 `[C]` 20 (1장 드로우) / 변신 태클 `[C][C]` 50 |

#### B. 함정(TRAP) 카드 12종 — 노말 4종(`common` T1) / 레어 4종(`rare holo cosmos` T4) / 울트라 ACE 4종(`TR-09~11` `rare rainbow` T6, `TR-12`는 `rare secret` T6)
| ID (코드) | 이미지 경로 | 카드명 | 등급 / 트리거 / CP | 발동 효과 (**실제 엔진 실행 공식 포함**) |
| :--- | :--- | :--- | :--- | :--- |
| `trap-veil-shield` (`TR-01`) | `B1a/093` | **껍질에숨기** | `normal` / `on-attack` / 3CP | 이번 전투에서 내 포켓몬이 받는 피해 `-30` 경감 (`tempShield += 30`) |
| `trap-smoke-swap` (`TR-02`) | `A1/115` | **순간이동** | `normal` / `on-attack` / 4CP | 다른 아군 포켓몬이 있으면 피격 대상을 교대하고 `-20` 경감; **다른 포켓몬이 없으면 현재 대상에게 `-25` 경감(`tempShield += 25`)** |
| `trap-emergency-capsule` (`TR-03`) | `A1/094` | **충전** | `normal` / `free-chain` / 4CP | 내 출전 존 포켓몬(뒷면 포함) 1마리에 주력 기본 에너지 1개 즉시 부착 |
| `trap-spike-snare` (`TR-04`) | `B1a/095` | **압정뿌리기** | `normal` / `on-summon` / 3CP | 방금 출전 존에 소환된 상대 포켓몬에게 즉시 `25` 피해 |
| `trap-mirror-coat-prism` (`TR-05`) | `B1a/084` | **미러코트** | `rare` / `on-attack` / 9CP | 이번 전투 받는 피해 절반(`halveDamageThisCombat = true`) + 공격한 상대 포켓몬에 `50` 반사 피해 |
| `trap-gravity-chain` (`TR-06`) | `A1/124` | **사슬묶기** | `rare` / `on-summon` / 8CP | 소환된 상대 포켓몬 마지막 에너지 1개 파괴(`pop()`) + **`overheatUntilTurn = turnNumber + 1` 봉인** |
| `trap-trap-jammer` (`TR-07`) | `A1/074` | **고속스핀** | `rare` / `free-chain` / 8CP | 상대 함정 존 세트 카드 1장 즉시 파괴 + 내 덱에서 1장 드로우 |
| `trap-lunar-cloak` (`TR-08`) | `B1a/099` | **달의불빛** | `rare` / `free-chain` / 9CP | 내 앞면 포켓몬 1마리 HP `30` 회복 + **`faceDown = true` 및 `summonedTurn = turnNumber` 설정(같은 턴 즉시 재반전 방지, 다음 내 턴부터 플립 재사용 가능)** |
| `trap-ultra-mirror-force` (`TR-09`) | `B1a/102` | **👑 킹실드** | `ultra`(ACE 1장) / `on-attack` / 20CP | 상대 공격 완전 무효화 + 공격해온 상대 포켓몬 **즉시 파괴(기절)** |
| `trap-ultra-feather-storm` (`TR-10`) | `A4/241` | **👑 에어로블라스트** | `ultra`(ACE 1장) / `free-chain` / 18CP | 상대 함정 존 전체 + 상대 발동 필드 전부 파괴 후 상대 주력에 **`Math.max(15, destroyedCount * 15)` 피해(0장 파괴 시에도 최소 `15`)** |
| `trap-ultra-judgment-bolt` (`TR-11`) | `A2a/096` | **👑 심판의뭉치** | `ultra`(ACE 1장) / `free-chain` / 20CP | 상대 출전 존 포켓몬 1마리를 **플립 발동 없이 즉시 파괴(기절)** |
| `trap-ultra-torrential-cataclysm` (`TR-12`) | `A1/286` | **👑 사이코브레이크** (`왕관` 골드 홀로) | `ultra`(ACE 1장) / `on-summon` / 19CP | 상대 슬롯 `0..2`를 순회하며 **슬롯별로 먼저 뒷면이면 `triggerMonsterFlip(match, opp.id, i, false)`(피격 리버스 플립 효과 및 필드 반응 즉시 실행)으로 앞면 노출시킨 뒤, 해당 슬롯이 여전히 살아 있으면 `70` 광역 피해** |

#### C. 중앙 공유 속성 필드(FIELD) 5종 (각 `★1` · `5 CP` · 스타디움 테마 즉시 동기화)
- `field-volcano-zone` (`A1/268`, **🌋 홍련섬 체육관**, `Fire` / `volcano`): 양측 불꽃 포켓몬 기술 피해 `+15`, 불꽃 포켓몬 뒷면 피격 시 피해 `-15`
- `field-abyss-zone` (`A1/267`, **🌊 블루시티 체육관**, `Water` / `abyss-colosseum`): 양측 물 포켓몬 기술 피해 `+15`, 턴 종료 시 자신의 물 포켓몬 전체 HP `15` 회복
- `field-cyber-zone` (`A1/273`, **⚡ 갈색시티 체육관**, `Lightning` / `cyber-thunder`): 양측 번개 포켓몬 기술 피해 `+15`, 번개 포켓몬 플립 시 상대에 `15` 추가 감전 피해
- `field-astral-zone` (`A1/272`, **🔮 노랑시티 체육관**, `Psychic` / `astral-shrine`): 양측 초 포켓몬 기술 피해 `+15`, 자신의 함정 발동 해결 시 `1장 드로우`
- `field-emerald-zone` (`A1/266`, **🌿 무지개시티 체육관**, `Grass` / `emerald-grove`): 양측 풀 포켓몬 기술 피해 `+15`, 풀 포켓몬 소환·플립 시 HP `20` 회복 + 보호막 `+15` 부여(`tempShield = Math.max(tempShield, 15)`)

#### D. 택티컬 아키타입 프리셋 덱 4종 (`tactical-decks.ts` — 45 CP 정밀 편성 & AI 상대/즉시 체험용)
1. **`my-deck` (🎒 내 20장 스타터/바인더 덱)**: 현재 활성화된 내 20장 덱이 유효하면 우선 사용하고, **무효하면 보유 `decks` 배열 전체를 순회해 첫 유효한 20장 덱을 먼저 사용하며, 유효한 보유 덱이 하나도 없을 때만 `psychic-flip` 프리셋으로 폴백**하여 출전.
2. **`psychic-flip` (🔮 초능력 매복 & 킹실드, 45 CP)**: `킹실드(20)`×1 + `노랑시티 체육관(5)`×1 + `껍질에숨기(3)`×1 + `윤겔라[FLIP](5)`×1 + `고오스[FLIP](4)`×1 + `캐이시(A1-115, ♦1 초 HP60 악+20 2CP: 순간염동 [P] 20 + 1드로우)`×2 + `슬리프(A1-124, ♦1 초 HP70 악+20 2CP: 최면파동 [P] 20 공깎-10 / 사이코빔 [P][C] 40)`×2 + `기본 초 에너지`×11 = 20장.
3. **`fire-blitz` (🔥 화산 블리츠 & 에어로블라스트, 45 CP)**: `에어로블라스트(18)`×1 + `홍련섬 체육관(5)`×1 + `압정뿌리기(3)`×1 + `껍질에숨기(3)`×1 + `식스테일[FLIP](4)`×2 + `파이리(A1-033, 2CP)`×2 + `가디(A1-039, 2CP)`×2 + `기본 불꽃 에너지`×10 = 20장.
4. **`lightning-sweep` (⚡ 썬더 스윕 & 심판의뭉치, 45 CP)**: `심판의뭉치(20)`×1 + `갈색시티 체육관(5)`×1 + `충전(4)`×1 + `붐볼[FLIP](5)`×1 + `찌리리공[FLIP](4)`×1 + `나옹[FLIP](3)`×1 + `피카츄(A1-094, ♦1 번개 HP60 격투+20 2CP: 스파크체인 [L] 20 + 상대 전열 포켓몬 1마리에게도 10 스플래시 피해 / 일렉트릭대시 [L][C] 40)`×2 + `기본 번개 에너지`×12 = 20장.

#### E. 5대 카드 효과 · 특성 · 지형 공명 · 코인 컴파일러 (`attack-effects.ts`, `ability-effects.ts` — 부록 E 원문 수록)
- **스타터 대칭 밸런스 & 단일·다중 `+20` 가산식 약점**: 파이리(`HP 70 / 25 / 40`)·꼬부기(`HP 70 / 20+방어10 / 40`)·이상해씨(`HP 70 / 20+회복10 / 40`) 3종 모두 무상성 1:1 동등 체급이며, `resolveNaturalWeaknesses`를 통해 물(`풀·번개`), 불꽃(`물·격투`, 태우지네 계열은 `물·번개`), 풀(`불꽃·악`, 벌레 계열은 `불꽃·번개`), 땅·바위(`풀·물`), 비행(`번개·물`), 어둠/유령(`악·격투`) 등 원작 상성 기반 **단일·2중 약점(`+20` 가산식)**을 카드 표면·상세 모달·양대 배틀 엔진에 일관 적용합니다.
- **5대 역할군(`striker`·`bastion`·`executioner`·`trickster`·`engine`) × 속성 합성기 & 동명 오라 캡**: 공명 문구를 제거한 순수 기술 본문과 결정론적 카드 해시로 `CombatArchetype` 5종을 일관 분류하고, 동명 오라 특성의 중복 중첩을 차단하며 후퇴 감소 오라에 `1에너지 기술 +5` 보너스를 부여합니다.
- **5대 스타디움 지형 공명 & 배경 스킨 분리**: 배경 스킨 선택은 시각 전용이며 실제 공유 필드(`sharedField.stadiumTheme`) 카드 활성 시에만 지형 공명(`+10` 추뎀 + 고유 효과, 필드 버프와 합산 최대 `+20`)이 발동합니다.
- **한국어 공식 카드 원문 컴파일러 & 동시 기절 공정 정산**: `동전을 N번 던져서 앞면 × D`, `벤치 포켓몬 수 × D`, `상대 에너지 개수 × D`, `자신에게도 D`, `[오버차지]`, `독(10)·화상(15)·마비·잠듦` 상태이상 체크업 및 반동·유언 동시 기절 정산을 택티컬·클래식 양대 엔진에서 실행합니다.

### 6.4 배틀 화면 클린 UX 불변 규칙 (중복 정보 배제 & PC/모바일 인터랙션 통일)
- **시각적 중복 텍스트 전면 제거**: 이미 뒷면 카드 도안으로 보이는 슬롯 위에 `'매복 포켓몬'`, `'뒷면 매복 중'`, `'타겟 지정'`, `'출격 선택'`, `'플립'` 같은 중복 안내 배지를 일절 띄우지 않습니다(필드 슬롯 하단에는 앞면일 때만 `HP 바` + 속성 에너지 오브 + 상태 태그 `🌡️예열`/`🔄FLIP완료`를 표시).
- **PC 부채꼴 손패 vs 모바일 가로 트레이 & 돋보기/롱프레스 규칙**:
  - **PC(`TacticalDesktopView.svelte`)**: 손패 카드를 중앙 기준 부채꼴 회전·아치 오프셋(`fan-hand`)으로 배치하고, `HoloCard`를 `.tac-fan-holo-wrap { position: relative; z-index: 1; isolation: isolate; }`로 감싸 카드 **우하단(`bottom: 7px; right: 7px`) 반투명 원형 돋보기(`🔍`)** 호버 깜빡임을 차단합니다.
  - **모바일(`TacticalMobileView.svelte`)**: 손패를 부채꼴이 아닌 **하단 인라인 가로 스크롤 트레이**로 렌더링하며, 터치 환경(`@media (hover: none), (pointer: coarse)`)에서는 돋보기 버튼을 숨기고 **카드 롱프레스(`380ms`)**로 상세 모달을 엽니다.
- **가벼운 플로팅 토스트(`noticeToast`)**: 한 턴에 에너지를 이미 부착한 뒤 재시도하거나 소환 횟수를 초과했을 때 상단 중앙 반투명 플로팅 토스트(`pointer-events: none`; 택티컬 아레나 **`2100ms`**, 클래식 상위 아레나 **`2300ms`** 후 자동 소멸)로 안내합니다.

---

## 7. [향후 확장 모듈 설계] 교체형 더스트(포인트) 적립 아키텍처 (`DustSourceAdapter`)

> **구현 상태 주의**: 본 7장의 `DustSourceAdapter`, 적립 원장(`ledger`), 웹훅 라우트(`/api/rewards/webhook/[sourceId]`)는 현재 코드 스냅샷에는 아직 구현되지 않은 **차기 확장 요구사항**입니다. 1~6장의 기존 시스템을 100% 동일하게 재현한 뒤 선택적 플러그인 계층으로 추가합니다.

팩 개봉 및 카드 제작에 쓰이는 **더스트(`craftDust`) / 팩 티켓(`packCredits`) 획득 로직을 게임 코어와 완전히 분리**해, 사내 환경이나 서비스 정책에 따라 포인트 적립 모듈만 언제든 갈아끼울 수 있도록 설계합니다.

### 7.1 플러그인 인터페이스 & 표준 적립 원장 (`src/lib/domain/dust-reward-module.ts`)
게임 스토어(`collectionStore`)는 외부 시스템(LLM, 워크온, Git 등)의 세부 스펙을 알 필요 없이 **표준 적립 이벤트(`DustRewardClaim`)**만 수신해 원장(`ledger`)에 기록하고 재화를 지급합니다.

```ts
export interface DustRewardClaim {
  sourceId: string;        // 예: 'copilot-tokens' | 'walkon-steps' | 'git-review'
  externalEventId: string; // 중복 지급 방지 멱등 키 (예: 'walkon:2026-12-23:7000')
  dustAmount: number;      // 지급 더스트 (✦)
  packBonus?: number;      // 선택적 추가 팩 티켓 지급량
  reasonLabel: string;     // 토스트/내역 표시 문구 (예: '점심 산책 3,000보 달성 +80✦')
  occurredAt: string;      // ISO 타임스탬프
}

export interface DustSourceAdapter<TRawPayload = unknown> {
  readonly id: string;
  readonly displayName: string;
  readonly dailyDustCap: number; // 어뷰징 방지용 일일 상한
  parseAndEvaluate(payload: TRawPayload, todayEarned: number): DustRewardClaim[];
  pullLatest?(): Promise<DustRewardClaim[]>; // 폴링형 어댑터용 선택 메서드
}
```

- **안전장치 내장**: (1) `externalEventId` 기반 중복 적립 차단, (2) 어댑터별 `dailyDustCap`(일일 상한) 및 구간별 체감 보상(Diminishing Returns) 적용으로 무의미한 토큰 낭비·어뷰징 원천 방지, (3) `POST /api/rewards/webhook/[sourceId]` 단일 엔드포인트로 사내 봇/웹훅 즉시 연동.

### 7.2 직장인 맞춤형 교체형 어댑터 카탈로그 (모듈별 ON/OFF 가능)
1. **`CopilotTokenAdapter` (LLM / GitHub Copilot 토큰 연동)**
   - 일일 첫 AI 페어프로그래밍 출석 보너스(`+50✦`) + 토큰 사용 구간 달성 보상(초반 고효율, 일일 상한 예: `300✦` 적용으로 프롬프트 남발 방지).
2. **`WalkOnStepAdapter` (사내 워크온 / 헬스케어 걸음 수 연동)**
   - 점심 산책 `3,000보`(`+80✦`), 출퇴근 일일 목표 `7,000보`(`+120✦` + `팩 티켓 1장`) 달성 시 지급.
3. **`GitReviewAdapter` (Git / PR 코드 리뷰 문화 활성화)**
   - 내 PR 머지(`+40✦`)보다 **동료 PR 코드 리뷰·승인(`+70✦`)**에 더 높은 보상을 책정해 팀 리뷰 병목 해소.
4. **`JiraSprintAdapter` (이슈 트래커 / 업무 티켓 연동)**
   - 스프린트 태스크 `Done` 전환, 버그 제보·해결 시 티켓 난이도별 더스트 적립.
5. **`WellnessPomodoroAdapter` (오피스 웰니스 타이머)**
   - 50분 집중 근무 후 10분 눈 휴식·스트레칭 체크 시 소량 리프레시 더스트 적립.
6. **`PeerKudosAdapter` & `LunchDuelAdapter` (사내 소통 & 오피스 이벤트)**
   - 사내 메신저(코코/아지트 등) 감사·칭찬 리액션 송수신 시 양측 적립 / **점심시간(12:00~13:00) 동료와 친선 배틀 1판** 완료 시 승패 무관 런치 보너스 지급.

---

## 8. 새 프로젝트 재구축 순서 및 품질 검증 체크리스트

1. **Step 1 — 도메인 & 리밸런싱·효과 컴파일러 & 한국어 데이터 서버 구축**: `types.ts`(부록 D), `ability-effects.ts`·`attack-effects.ts`(부록 E-1/E-2: 다중 약점 `+20`, 5대 역할군 합성기, 특성 4종, 지형 공명, 한국어 정규식 컴파일러), `ko-translator.ts`, `holo-mapper.ts`, `booster-pack-catalog.ts`(27세트·33파우치 + 절취선 수식), `tcgp-ko-provider.ts`(`$_TSR` 파서), `/api/ko/*` 4개 + `/api/poke-holo-showcase` 1개 총 5개 라우트를 먼저 구현합니다.
2. **Step 2 — `HoloCard` + 정적 SVG 4종 + `PokemonCardArtwork` & 7티어 `TrapCardArtwork` 완성**: `static/holo-grain.svg`, `#000000` 배경 `holo-glitter.svg`/`holo-cosmos.svg`, `static/card-back.svg` 및 인라인 `LUXURY_CARD_BACK_SVG`(부록 A-1~A-5), `holo-cards.css`(부록 B: 12종 `data-rarity` + 하단 가독성 마스크), 그리고 `--u` 비례 단위 기반 동적 포켓몬 도안(`PokemonCardArtwork.svelte`, 부록 A-7), 7티어 트레이너즈 통합 도안(`TrapCardArtwork.svelte`, 부록 A-6), `HoloCard.svelte`(부록 A-8)를 구현합니다.
3. **Step 3 — 10장 부스터 팩 개봉 모달 · 수집 스토어 · 오박사 대칭 스타터 연결**: `pack-engine.ts`(10장 슬롯 + 2.5% 갓팩 + 풀 부족 폴백), `PackOpeningModal.svelte`(상단 12% 3분기 절취선 드래그/자동 슬래시 → 부채꼴 딜링 → 오라 예고 플립/스와이프 → 10장 요약), 대칭 리밸런싱된 순수 `♦1` 노말 스타터 3종(`HP 70` 대칭 기본진 + 공용 트레이너즈 8종)을 연결합니다.
4. **Step 4 — 내 바인더 / 덱 구성(20/20) / 추천 덱 분리 구현 (+ 선택형 더스트 확장 모듈)**: `CollectionBinder`(순수 앨범·일괄 초과 분해·단일 제작), `DeckBuilderView`(20칸 전용 슬롯 + 호버 플로팅 제거 + `DeckCardPickerModal` 연속 다중 추가), `KoreanMetaDecks`(부족분 무료 즉시 지급 및 `meta-${slug}` 등록)를 구현하고, 향후 확장 시 7장의 `DustSourceAdapter` 플러그인 원장을 연결합니다.
5. **Step 5 — 배틀 이펙트 스테이지 & 듀얼(택티컬/클래식) 배틀 아레나 완성**: 스타디움 5종(부록 C-4), `HoloCard` 통합 컷인 5종 + 9속성 투사체 + 3D 코인 토스 + `WEAKNESS +20`·특수 배지(`BattleVfxStage.svelte` & `battle-vfx.ts`, 부록 C-2/C-3), 6종 물리 돌진(`battle-motions.css`, 부록 C-1), 전술 카드 27종(플립 10·함정 12·필드 5), 상태이상 4종 체크업, 후퇴 부착 에너지 소모, 동시 기절 정산, `TacticalChainModal` 체인 인터럽트, 모바일 롱프레스 상세보기를 연결합니다.

### 8.1 추후 작업 (현재 범위에서 제외, 구현하지 말고 남겨둘 것)

공개 서비스 전에 처리해야 하지만 이번 재구축 범위에는 넣지 않습니다.

- [ ] **카드 획득 경로**: 플립 10종, 레어 함정 4종, 울트라 함정 4종, 필드 5종(총 23종)을 유저가 얻는 방법이 없음. 팩·제작·보상 중 어디에 넣을지 결정 필요.
- [ ] **매복 카드 노출 (서버 쪽)**: 화면 HTML에서는 숨긴 카드의 이름, 속성, 등급, 도안을 모두 제거함(완료). 카드 정보는 아직 브라우저 메모리에 있으므로, 유저 대전을 만들 때 서버가 뒷면 카드 정보를 상대에게 보내지 않아야 함.
- [ ] **서버 보안 (서버 판정)**: 외부 사이트 스크립트는 환경 변수, 파일, 하위 프로세스 접근을 막은 별도 프로세스에서 실행하도록 바꿈(완료). 재화, 보유 카드, 팩 추첨, 배틀 판정은 아직 브라우저에서 처리하므로 계정과 DB를 정한 뒤 서버로 옮겨야 함.

화면·`/api`·이름 사전 원문은 부록에 싣지 않았습니다. 저장소의 `src/`에 있는 파일이 기준입니다.

### 재구축 시 반드시 지키는 UI & 엔지니어링 불변 규칙 (Invariants)
- [ ] **홀로그램 글리터·코스모스 SVG 배경 `#000000` 고정**: 투명 배경을 쓰면 `multiply` + `color-dodge` 합성 시 카드 전체 색이 들뜨므로 반드시 불투명 `#000000` 바탕 위에 흰색 별/오브만 그릴 것.
- [ ] **3D 카드 위 버튼 깜빡임 0%**: `HoloCard` 위에 겹치는 모든 플로팅 버튼(덱 구성 `✕ 제거`, 배틀 `🔍` 돋보기)은 반드시 `HoloCard` 래퍼에 `isolation: isolate; z-index: 1;`을 주고 버튼을 형제 상위 `z-index` + `transform: translateZ(0)`으로 분리할 것.
- [ ] **전 카드 동적 표면 도안 일원화**: 포켓몬·플립 카드는 `PokemonCardArtwork.svelte`(최신 HP·특성·기술·다중 약점 `+20`·후퇴 구슬), 트레이너즈(함정·필드·서포트·도구·아이템)는 7티어 `TrapCardArtwork.svelte`(동일 `--u` 비례 시트 + 5종 `.rule-strip` 팁)로 렌더링하고, 배틀 필드와 VFX 컷인에서도 정적 `<img>` 대신 `HoloCard`를 사용할 것.
- [ ] **리밸런싱 & 다중 약점 `+20` 가산식 일치**: 약점은 `×2` 배수가 아니라 다중 약점 배열(`weaknesses`) 매칭 시 **`+20` 가산식**이며, 후퇴 비용은 손패가 아닌 **부착된 에너지를 트래쉬**하고, 방어막(`tempShield`)·가시(`thornsDamage`)는 **비관통 피격/실피해 반격 시 즉시 1회 소모하며 미소모 잔여분은 종료 시점이 아닌 다음 내 턴 시작 시점**에 해제할 것.
- [ ] **중복 UI 문구 금지**: 뒷면 카드 위 `'매복 포켓몬'`/`'뒷면 매복 중'`, 필드 위 `'타겟 지정'`/`'출격 선택'`/`'플립'`, 상세 모달 내 `'전용 전술 카드'`·일러스트레이터·플레이버 텍스트 등 중복·군더더기 문구를 표시하지 않을 것.
- [ ] **정적 타입 검사 및 프로덕션 빌드 검증**: `npm run check` (`0 errors and 0 warnings`) 및 `npm run build` 성공 확인 후 완료할 것.

---

## 9. 부록: 100% 동일 재구현용 원문 에셋 · 셰이더 · VFX · 타입 레퍼런스 (SSOT)

새 프로젝트에서 픽셀·광학·애니메이션·API 응답 구조가 단 1px/1필드도 달라지지 않도록 실제 소스의 원문을 그대로 수록합니다.

### 부록 A. 정적/인라인 SVG 5종 · 팩 공개 등급 · 동적 카드 도안(`TrapCardArtwork` / `PokemonCardArtwork`) · `HoloCard` 원문

#### A-1. `static/holo-grain.svg`
```xml
<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
  <defs>
    <filter id="etch" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.78 0.92" numOctaves="4" seed="17" stitchTiles="stitch" result="noise" />
      <feColorMatrix type="saturate" values="0" in="noise" result="mono" />
      <feComponentTransfer in="mono">
        <feFuncR type="linear" slope="1.85" intercept="-0.42" />
        <feFuncG type="linear" slope="1.85" intercept="-0.42" />
        <feFuncB type="linear" slope="1.85" intercept="-0.42" />
      </feComponentTransfer>
    </filter>
    <pattern id="ridges" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
      <line x1="0" y1="0" x2="0" y2="8" stroke="rgba(255,255,255,0.22)" stroke-width="1" />
      <line x1="4" y1="0" x2="4" y2="8" stroke="rgba(0,0,0,0.24)" stroke-width="1" />
    </pattern>
  </defs>
  <rect width="240" height="240" filter="url(#etch)" opacity="0.72" />
  <rect width="240" height="240" fill="url(#ridges)" />
</svg>
```

#### A-2. `static/holo-glitter.svg` (`#000000` 베이스 필수)
```xml
<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220">
  <rect width="220" height="220" fill="#000000" />
  <g fill="#ffffff">
    <circle cx="18" cy="24" r="1.3" opacity="0.95" />
    <circle cx="54" cy="14" r="0.9" opacity="0.7" />
    <circle cx="92" cy="34" r="1.5" opacity="0.92" />
    <circle cx="136" cy="19" r="1.1" opacity="0.8" />
    <circle cx="178" cy="29" r="1.6" opacity="0.96" />
    <circle cx="206" cy="12" r="0.85" opacity="0.68" />
    <circle cx="31" cy="64" r="1.0" opacity="0.76" />
    <circle cx="73" cy="58" r="1.65" opacity="0.98" />
    <circle cx="114" cy="72" r="0.95" opacity="0.74" />
    <circle cx="158" cy="62" r="1.35" opacity="0.9" />
    <circle cx="198" cy="76" r="1.15" opacity="0.82" />
    <circle cx="14" cy="108" r="1.45" opacity="0.94" />
    <circle cx="48" cy="98" r="0.85" opacity="0.66" />
    <circle cx="88" cy="116" r="1.25" opacity="0.88" />
    <circle cx="129" cy="104" r="1.7" opacity="1" />
    <circle cx="169" cy="118" r="0.9" opacity="0.72" />
    <circle cx="209" cy="106" r="1.3" opacity="0.86" />
    <circle cx="26" cy="152" r="1.15" opacity="0.84" />
    <circle cx="66" cy="144" r="1.55" opacity="0.95" />
    <circle cx="106" cy="162" r="0.95" opacity="0.74" />
    <circle cx="146" cy="148" r="1.35" opacity="0.9" />
    <circle cx="186" cy="158" r="1.6" opacity="0.96" />
    <circle cx="19" cy="196" r="1.5" opacity="0.92" />
    <circle cx="59" cy="188" r="1.0" opacity="0.76" />
    <circle cx="99" cy="204" r="1.4" opacity="0.9" />
    <circle cx="142" cy="192" r="0.9" opacity="0.7" />
    <circle cx="176" cy="206" r="1.55" opacity="0.95" />
    <circle cx="211" cy="194" r="1.1" opacity="0.8" />
  </g>
  <g stroke="#ffffff" stroke-width="0.9" stroke-linecap="round" opacity="0.9">
    <path d="M73 53v10M68 58h10" />
    <path d="M178 24v10M173 29h10" />
    <path d="M129 98v12M123 104h12" />
    <path d="M66 139v10M61 144h10" />
    <path d="M186 153v10M181 158h10" />
    <path d="M19 191v10M14 196h10" />
  </g>
</svg>
```

#### A-3. `static/holo-cosmos.svg` (`#000000` 베이스 필수)
```xml
<svg xmlns="http://www.w3.org/2000/svg" width="260" height="260" viewBox="0 0 260 260">
  <rect width="260" height="260" fill="#000000" />
  <defs>
    <radialGradient id="orbA" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.98" />
      <stop offset="48%" stop-color="#cbd5e1" stop-opacity="0.62" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="orbB" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.92" />
      <stop offset="52%" stop-color="#94a3b8" stop-opacity="0.52" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0" />
    </radialGradient>
  </defs>
  <circle cx="44" cy="48" r="22" fill="url(#orbA)" />
  <circle cx="128" cy="34" r="14" fill="url(#orbB)" />
  <circle cx="212" cy="58" r="26" fill="url(#orbA)" />
  <circle cx="78" cy="116" r="18" fill="url(#orbB)" />
  <circle cx="168" cy="128" r="28" fill="url(#orbA)" />
  <circle cx="32" cy="186" r="16" fill="url(#orbA)" />
  <circle cx="114" cy="204" r="24" fill="url(#orbB)" />
  <circle cx="218" cy="198" r="19" fill="url(#orbA)" />
  <g fill="none" stroke="#ffffff" stroke-opacity="0.32" stroke-width="1.2">
    <circle cx="212" cy="58" r="34" stroke-dasharray="14 8" />
    <circle cx="168" cy="128" r="38" stroke-dasharray="18 10" />
    <circle cx="114" cy="204" r="31" stroke-dasharray="12 7" />
  </g>
</svg>
```

#### A-4. `static/card-back.svg`
```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 660 920" width="660" height="920">
  <defs>
    <linearGradient id="borderGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#3b6fd8" />
      <stop offset="50%" stop-color="#1e3f8f" />
      <stop offset="100%" stop-color="#142963" />
    </linearGradient>
    <radialGradient id="bgSwirl" cx="50%" cy="50%" r="62%">
      <stop offset="0%" stop-color="#3a86ff" />
      <stop offset="38%" stop-color="#1c4eb8" />
      <stop offset="75%" stop-color="#0d235e" />
      <stop offset="100%" stop-color="#071336" />
    </radialGradient>
    <linearGradient id="topBall" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ff5964" />
      <stop offset="55%" stop-color="#e61c2b" />
      <stop offset="100%" stop-color="#9e0b16" />
    </linearGradient>
    <linearGradient id="botBall" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" />
      <stop offset="70%" stop-color="#e2e8f0" />
      <stop offset="100%" stop-color="#cbd5e1" />
    </linearGradient>
    <radialGradient id="energyGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#7dd3fc" stop-opacity="0.75" />
      <stop offset="60%" stop-color="#38bdf8" stop-opacity="0.22" />
      <stop offset="100%" stop-color="#0ea5e9" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="goldTrim" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#facc15" />
      <stop offset="50%" stop-color="#fef08a" />
      <stop offset="100%" stop-color="#eab308" />
    </linearGradient>
  </defs>

  <!-- Outer Frame -->
  <rect x="0" y="0" width="660" height="920" rx="34" ry="34" fill="url(#borderGrad)" />
  <rect x="28" y="28" width="604" height="864" rx="22" ry="22" fill="url(#bgSwirl)" stroke="#60a5fa" stroke-opacity="0.45" stroke-width="3" />

  <!-- Cosmic Energy Rings -->
  <g opacity="0.42" fill="none" stroke="#93c5fd">
    <ellipse cx="330" cy="460" rx="245" ry="355" stroke-width="2.5" stroke-dasharray="12 10" />
    <ellipse cx="330" cy="460" rx="210" ry="300" stroke-width="1.8" transform="rotate(-14 330 460)" />
    <ellipse cx="330" cy="460" rx="210" ry="300" stroke-width="1.8" transform="rotate(14 330 460)" />
    <circle cx="330" cy="460" r="225" stroke-width="1.5" stroke-opacity="0.6" />
  </g>

  <!-- Corner Ornaments -->
  <g stroke="url(#goldTrim)" stroke-width="3" fill="none" opacity="0.65">
    <path d="M52 96 L52 52 L96 52" />
    <path d="M608 96 L608 52 L564 52" />
    <path d="M52 824 L52 868 L96 868" />
    <path d="M608 824 L608 868 L564 868" />
  </g>

  <!-- Center Glow -->
  <circle cx="330" cy="460" r="215" fill="url(#energyGlow)" />

  <!-- Top Banner -->
  <g transform="translate(330, 165)">
    <rect x="-175" y="-30" width="350" height="60" rx="30" fill="#0b1d4d" stroke="url(#goldTrim)" stroke-width="4" />
    <text x="0" y="9" text-anchor="middle" fill="url(#goldTrim)" font-family="system-ui, -apple-system, sans-serif" font-weight="900" font-size="28" letter-spacing="5">POCKET HOLO</text>
  </g>

  <!-- Center Poké Orb -->
  <g transform="translate(330, 460) rotate(-12)">
    <circle cx="0" cy="0" r="144" fill="#091538" />
    <path d="M -136 0 A 136 136 0 0 1 136 0 Z" fill="url(#topBall)" />
    <path d="M -136 0 A 136 136 0 0 0 136 0 Z" fill="url(#botBall)" />
    <rect x="-138" y="-13" width="276" height="26" fill="#0f172a" />
    <circle cx="0" cy="0" r="136" fill="none" stroke="#0f172a" stroke-width="12" />
    <circle cx="0" cy="0" r="46" fill="#0f172a" />
    <circle cx="0" cy="0" r="32" fill="#f8fafc" />
    <circle cx="0" cy="0" r="19" fill="none" stroke="#94a3b8" stroke-width="3" />
    <ellipse cx="-48" cy="-68" rx="38" ry="18" transform="rotate(-28 -48 -68)" fill="#ffffff" opacity="0.32" />
  </g>

  <!-- Bottom Banner -->
  <g transform="translate(330, 755)">
    <rect x="-155" y="-26" width="310" height="52" rx="26" fill="#0b1d4d" stroke="#60a5fa" stroke-width="3" />
    <text x="0" y="7" text-anchor="middle" fill="#e0f2fe" font-family="system-ui, -apple-system, sans-serif" font-weight="800" font-size="21" letter-spacing="4">TRADING CARD</text>
  </g>
</svg>
```

#### A-5. 부스터 파우치 33종 · 절취선 수식 · `LUXURY_CARD_BACK_SVG` · `getPackRevealVisual` 전체 원문 (`src/lib/domain/booster-pack-catalog.ts`)
```ts
import type { BoosterPackVariant, TcgCard, TcgSet } from './types';

const PACK_CDN_BASE = 'https://pokemontcgpocket.app';

const LUXURY_CARD_BACK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#111726"/>
    <stop offset="50%" stop-color="#0b0f1a"/>
    <stop offset="100%" stop-color="#070a12"/>
  </linearGradient>
  <radialGradient id="vignette" cx="50%" cy="50%" r="62%">
    <stop offset="0%" stop-color="#1c263b" stop-opacity="0.48"/>
    <stop offset="100%" stop-color="#070a12" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#ebd59b"/>
    <stop offset="38%" stop-color="#c49f59"/>
    <stop offset="72%" stop-color="#8b6b32"/>
    <stop offset="100%" stop-color="#dfc17d"/>
  </linearGradient>
  <pattern id="mesh" width="20" height="20" patternUnits="userSpaceOnUse">
    <path d="M10 0L20 10L10 20L0 10Z" fill="none" stroke="#d4b26a" stroke-width="0.35" stroke-opacity="0.055"/>
  </pattern>
</defs>
<rect width="250" height="350" rx="14" fill="url(#bg)"/>
<rect width="250" height="350" rx="14" fill="url(#vignette)"/>
<rect x="18" y="18" width="214" height="314" rx="7" fill="url(#mesh)"/>
<rect x="12.5" y="12.5" width="225" height="325" rx="10" fill="none" stroke="url(#gold)" stroke-width="1.1" stroke-opacity="0.68"/>
<rect x="18.5" y="18.5" width="213" height="313" rx="7" fill="none" stroke="url(#gold)" stroke-width="0.5" stroke-opacity="0.3"/>
<g fill="url(#gold)" fill-opacity="0.52">
  <polygon points="26,23 28.5,25.5 26,28 23.5,25.5"/>
  <polygon points="224,23 226.5,25.5 224,28 221.5,25.5"/>
  <polygon points="26,322 28.5,324.5 26,327 23.5,324.5"/>
  <polygon points="224,322 226.5,324.5 224,327 221.5,324.5"/>
</g>
<g transform="translate(125 175)">
  <circle r="43" fill="none" stroke="url(#gold)" stroke-width="0.6" stroke-opacity="0.3"/>
  <path d="M0 -60 L2.2 -43 L0 -39 L-2.2 -43 Z" fill="url(#gold)" fill-opacity="0.48"/>
  <path d="M0 60 L2.2 43 L0 39 L-2.2 43 Z" fill="url(#gold)" fill-opacity="0.48"/>
  <circle r="31" fill="#090d16" stroke="url(#gold)" stroke-width="1.55" stroke-opacity="0.86"/>
  <path d="M-23.5 -6.5 A24.5 24.5 0 0 1 23.5 -6.5" fill="none" stroke="url(#gold)" stroke-width="0.65" stroke-opacity="0.32"/>
  <line x1="-31" y1="0" x2="-11.5" y2="0" stroke="url(#gold)" stroke-width="1.55" stroke-opacity="0.85"/>
  <line x1="11.5" y1="0" x2="31" y2="0" stroke="url(#gold)" stroke-width="1.55" stroke-opacity="0.85"/>
  <circle r="11.5" fill="#0b101b" stroke="url(#gold)" stroke-width="1.5" stroke-opacity="0.9"/>
  <circle r="4" fill="url(#gold)" fill-opacity="0.82"/>
</g>
</svg>`;

export const OFFICIAL_CARD_BACK_URL = `data:image/svg+xml;utf8,${encodeURIComponent(LUXURY_CARD_BACK_SVG)}`;

interface RawBoosterSpec {
	id: string;
	name: string;
	subLabel?: string;
	path: string;
}

/**
 * pokemontcgpocket.app/ko 공식 부스터 팩 파우치 아트워크 전체 매핑 (27개 한국 확장팩 · 33개 부스터 파우치)
 */
const KO_SET_BOOSTER_MAP: Record<string, RawBoosterSpec[]> = {
	C1: [
		{
			id: 'boo_C1-mega-mewtwo-x',
			name: '듀얼 퓨전 메가뮤츠X',
			subLabel: '메가뮤츠X 팩',
			path: '/images/pack/dual-fusion-mega-mewtwo-x-pack.webp'
		},
		{
			id: 'boo_C1-pikachu',
			name: '듀얼 퓨전 피카츄',
			subLabel: '피카츄 팩',
			path: '/images/pack/dual-fusion-pikachu-pack.webp'
		}
	],
	SP1: [
		{
			id: 'SP1',
			name: '스페셜 팩 첫 파트너',
			path: '/images/pack/special-pack-first-partners-pack.webp'
		}
	],
	B4b: [
		{
			id: 'B4b',
			name: '하이클래스팩 MEGA',
			path: '/images/pack/deluxe-pack-mega-pack.webp'
		}
	],
	B4a: [
		{
			id: 'B4a',
			name: '로켓단의 야망',
			path: '/images/pack/team-rockets-ambition-pack.webp'
		}
	],
	B4: [
		{
			id: 'B4',
			name: '천공의 지배자',
			path: '/images/pack/ruler-of-the-skies-pack.webp'
		}
	],
	B3b: [
		{
			id: 'B3b',
			name: '미라클 데이즈',
			path: '/images/pack/everyday-wonders-pack.webp'
		}
	],
	B3a: [
		{
			id: 'B3a',
			name: '진격 패러독스',
			path: '/images/pack/paradox-drive-pack.webp'
		}
	],
	B3: [
		{
			id: 'B3',
			name: '파동 비트',
			path: '/images/pack/pulsing-aura-pack.webp'
		}
	],
	B2b: [
		{
			id: 'B2b',
			name: '샤이닝 메가',
			path: '/images/pack/mega-shine-pack.webp'
		}
	],
	B2a: [
		{
			id: 'B2a',
			name: '팔데아 원더',
			path: '/images/pack/paldean-wonders-pack.webp'
		}
	],
	B2: [
		{
			id: 'B2',
			name: '몽환 퍼레이드',
			path: '/images/pack/fantastical-parade-pack.webp'
		}
	],
	B1a: [
		{
			id: 'B1a',
			name: '홍련 블레이즈',
			path: '/images/pack/crimson-blaze-pack.jpg'
		}
	],
	B1: [
		{
			id: 'B1',
			name: '메가라이징',
			path: '/images/pack/mega-rising-pack.webp'
		}
	],
	A4b: [
		{
			id: 'A4b',
			name: '하이클래스팩 ex',
			path: '/images/pack/deluxe-pack-ex.webp'
		}
	],
	A4a: [
		{
			id: 'A4a',
			name: '미지의 수역',
			path: '/images/pack/secluded-springs-pack.webp'
		}
	],
	A4: [
		{
			id: 'boo_A4-lugia',
			name: '하늘과 바다의 인도 루기아',
			subLabel: '루기아 팩',
			path: '/images/pack/lugia-pack.webp'
		},
		{
			id: 'boo_A4-ho-oh',
			name: '하늘과 바다의 인도 칠색조',
			subLabel: '칠색조 팩',
			path: '/images/pack/ho-oh-pack.webp'
		}
	],
	A3b: [
		{
			id: 'A3b',
			name: '이브이 가든',
			path: '/images/pack/eevee-grove-pack.webp'
		}
	],
	A3a: [
		{
			id: 'A3a',
			name: '이차원 크라이시스',
			path: '/images/pack/extradimensional-crisis-pack.webp'
		}
	],
	A3: [
		{
			id: 'boo_A3-lunala',
			name: '쌍천의 수호자 루나아라',
			subLabel: '루나아라 팩',
			path: '/images/pack/lunala-pack.webp'
		},
		{
			id: 'boo_A3-solgaleo',
			name: '쌍천의 수호자 솔가레오',
			subLabel: '솔가레오 팩',
			path: '/images/pack/solgaleo-pack.webp'
		}
	],
	A2b: [
		{
			id: 'A2b',
			name: '샤이닝 하이',
			path: '/images/pack/shining-revelry-pack.webp'
		}
	],
	A2a: [
		{
			id: 'A2a',
			name: '초극의 빛',
			path: '/images/pack/triumphant-light-pack.webp'
		}
	],
	A2: [
		{
			id: 'boo_A2-dialga',
			name: '시공의 격투 디아루가',
			subLabel: '디아루가 팩',
			path: '/images/pack/dialga-pack.webp'
		},
		{
			id: 'boo_A2-palkia',
			name: '시공의 격투 펄기아',
			subLabel: '펄기아 팩',
			path: '/images/pack/palkia-pack.webp'
		}
	],
	A1a: [
		{
			id: 'A1a',
			name: '환상이 있는 섬',
			path: '/images/pack/mythical-island-pack.webp'
		}
	],
	A1: [
		{
			id: 'boo_A1-charizard',
			name: '최강의 유전자 리자몽',
			subLabel: '리자몽 팩',
			path: '/images/pack/charizard-pack.webp'
		},
		{
			id: 'boo_A1-mewtwo',
			name: '최강의 유전자 뮤츠',
			subLabel: '뮤츠 팩',
			path: '/images/pack/mewtwo-pack.webp'
		},
		{
			id: 'boo_A1-pikachu',
			name: '최강의 유전자 피카츄',
			subLabel: '피카츄 팩',
			path: '/images/pack/pikachu-pack.webp'
		}
	],
	'P-C': [
		{
			id: 'P-C',
			name: 'PROMO-C 스페셜 팩',
			path: '/images/pack/promos-c-pack-v2.webp'
		}
	],
	'P-B': [
		{
			id: 'P-B',
			name: 'PROMO-B 스페셜 팩',
			path: '/images/pack/promos-b-pack.webp'
		}
	],
	'P-A': [
		{
			id: 'P-A',
			name: 'PROMO-A 스페셜 팩',
			path: '/images/pack/promos-a-pack.webp'
		}
	]
};

export function getBoostersForSet(setId: string, fallbackSetName?: string): BoosterPackVariant[] {
	const specs = KO_SET_BOOSTER_MAP[setId];
	if (specs && specs.length > 0) {
		return specs.map((spec) => ({
			id: spec.id,
			setId,
			name: spec.name,
			subLabel: spec.subLabel,
			packImage: `${PACK_CDN_BASE}${spec.path}`
		}));
	}
	return [
		{
			id: setId,
			setId,
			name: fallbackSetName ?? setId,
			packImage: `${PACK_CDN_BASE}/images/pack/crimson-blaze-pack.jpg`
		}
	];
}

export function getPrimaryPackImage(setId: string, fallbackSetName?: string): string {
	return getBoostersForSet(setId, fallbackSetName)[0].packImage;
}

/** 지금 열 수 있는 확장팩. 나머지는 "추후 공개"로 보이고 뜯기가 막힌다 */
const OPEN_SET_IDS = new Set(['A1']);

export function isSetLocked(setId: string): boolean {
	return !OPEN_SET_IDS.has(setId);
}

/** 고른 부스터 팩에서 실제로 나오는 카드만 남긴다 */
export function filterCardsForBooster(cards: TcgCard[], boosterId: string): TcgCard[] {
	return cards.filter((c) => !c.boosterIds || c.boosterIds.includes(boosterId));
}

export interface EnrichedBoosterCarouselEntry {
	booster: BoosterPackVariant;
	set: TcgSet;
}

/**
 * 공식 사이트(#gacha) 순서처럼 최신 메인 부스터 팩을 우선 배치하고 프로모 세트는 뒤쪽에 정렬한 캐러셀 엔트리 생성
 */
export function buildBoosterCarouselEntries(sets: TcgSet[]): EnrichedBoosterCarouselEntry[] {
	const mainSets = sets.filter((s) => !s.id.startsWith('P-'));
	const promoSets = sets.filter((s) => s.id.startsWith('P-'));
	const orderedSets = [...mainSets, ...promoSets];

	const entries: EnrichedBoosterCarouselEntry[] = [];
	for (const set of orderedSets) {
		const boosters =
			set.boosters && set.boosters.length > 0 ? set.boosters : getBoostersForSet(set.id, set.name);
		for (const booster of boosters) {
			entries.push({ booster, set });
		}
	}
	return entries;
}

export interface PackTearGeometry {
	bodyClipPath: string;
	stripClipPath: string;
	cutXPercent: number;
	cutYPercent: number;
	seamPolyline: string;
}

function mulberry32(seed: number): () => number {
	let t = seed >>> 0;
	return () => {
		t += 0x6d2b79f5;
		let x = Math.imul(t ^ (t >>> 15), 1 | t);
		x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
		return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
	};
}

/**
 * 공식 사이트(PackOpeningExperience)의 상단 12% 지그재그 절취선 clip-path 수식 구현
 * tearY = 0.12, amplitude = 0.018, segments = 28
 */
export function computePackTearGeometry(seed: number, progress: number): PackTearGeometry {
	const tearY = 0.12;
	const amplitude = 0.018;
	const segments = 28;
	const clamped = Math.max(0, Math.min(1, progress));
	const rng = mulberry32(seed);

	const points: Array<[number, number]> = [];
	for (let i = 0; i <= segments; i++) {
		const x = i / segments;
		if (i === 0 || i === segments) {
			points.push([x, tearY]);
		} else {
			const dir = i % 2 === 0 ? 1 : -1;
			const jitter = (0.45 + 0.55 * rng()) * amplitude * dir;
			points.push([x, tearY + jitter]);
		}
	}

	const seamPolyline = points
		.map(([x, y]) => `${(x * 100).toFixed(2)},${(y * 100).toFixed(2)}`)
		.join(' ');

	if (clamped <= 0.001) {
		return {
			bodyClipPath: 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)',
			stripClipPath: 'polygon(0% 0%, 0% 0%, 0% 0%)',
			cutXPercent: 0,
			cutYPercent: tearY * 100,
			seamPolyline
		};
	}

	const cutPoints: Array<[number, number]> = [];
	let cutY = tearY;
	for (let i = 0; i < points.length; i++) {
		const [px, py] = points[i];
		if (px <= clamped) {
			cutPoints.push([px, py]);
			cutY = py;
		} else {
			const [prevX, prevY] = points[Math.max(0, i - 1)];
			const span = px - prevX || 1;
			const ratio = (clamped - prevX) / span;
			cutY = prevY + (py - prevY) * ratio;
			cutPoints.push([clamped, cutY]);
			break;
		}
	}

	const toPct = ([x, y]: [number, number]) => `${(x * 100).toFixed(2)}% ${(y * 100).toFixed(2)}%`;

	if (clamped >= 0.999) {
		const fullSeam = points.map(toPct).join(', ');
		const revSeam = [...points].reverse().map(toPct).join(', ');
		return {
			bodyClipPath: `polygon(${fullSeam}, 100% 100%, 0% 100%)`,
			stripClipPath: `polygon(0% 0%, 100% 0%, ${revSeam})`,
			cutXPercent: 100,
			cutYPercent: tearY * 100,
			seamPolyline
		};
	}

	const cutSeam = cutPoints.map(toPct).join(', ');
	const revCutSeam = [...cutPoints].reverse().map(toPct).join(', ');
	const cutXPct = (clamped * 100).toFixed(2);

	return {
		bodyClipPath: `polygon(${cutSeam}, ${cutXPct}% 0%, 100% 0%, 100% 100%, 0% 100%)`,
		stripClipPath: `polygon(0% 0%, ${cutXPct}% 0%, ${revCutSeam})`,
		cutXPercent: clamped * 100,
		cutYPercent: cutY * 100,
		seamPolyline
	};
}

export type PackRevealTier = 'matte' | 'foil' | 'holo' | 'shiny' | 'crown';

export interface PackRevealTierVisual {
	tier: PackRevealTier;
	label: string;
	rimShadow: string;
	rayColor: string;
	particleColors: string[];
	screenFlash: 'none' | 'white' | 'gold';
}

export function getPackRevealVisual(card: TcgCard): PackRevealTierVisual {
	const rarityText = `${card.rarity} ${card.holo.dataRarity}`.toLowerCase();
	const holoTier = card.holo.tier;

	if (rarityText.includes('crown') || rarityText.includes('♛') || holoTier >= 6) {
		return {
			tier: 'crown',
			label: '♛ CROWN / SECRET',
			rimShadow:
				'0 0 0 2px rgba(251, 191, 36, 0.95), 0 0 34px 8px rgba(251, 191, 36, 0.62), 0 0 68px 18px rgba(244, 114, 182, 0.35)',
			rayColor: 'rgba(253, 224, 71, 0.55)',
			particleColors: ['#fde047', '#f59e0b', '#f472b6', '#ffffff'],
			screenFlash: 'gold'
		};
	}

	if (
		rarityText.includes('shiny') ||
		rarityText.includes('✵') ||
		rarityText.includes('★★★') ||
		holoTier === 5
	) {
		return {
			tier: 'shiny',
			label: '✦ IMMERSIVE / ULTRA',
			rimShadow:
				'0 0 0 2px rgba(232, 121, 249, 0.88), 0 0 28px 6px rgba(56, 189, 248, 0.5), 0 0 54px 12px rgba(232, 121, 249, 0.35)',
			rayColor: 'rgba(232, 121, 249, 0.45)',
			particleColors: ['#e879f9', '#38bdf8', '#fde047', '#ffffff'],
			screenFlash: 'white'
		};
	}

	if (holoTier === 4 || rarityText.includes('★')) {
		return {
			tier: 'holo',
			label: '★ ART / DOUBLE RARE',
			rimShadow:
				'0 0 0 1.5px rgba(103, 232, 249, 0.85), 0 0 24px 5px rgba(56, 189, 248, 0.45), 0 0 42px 10px rgba(250, 204, 21, 0.25)',
			rayColor: 'rgba(56, 189, 248, 0.38)',
			particleColors: ['#67e8f9', '#facc15', '#c084fc'],
			screenFlash: 'white'
		};
	}

	if (holoTier === 3 || rarityText.includes('♦3') || rarityText.includes('♦4')) {
		return {
			tier: 'foil',
			label: '◆ HOLO FOIL',
			rimShadow:
				'0 0 0 1.5px rgba(226, 232, 240, 0.72), 0 0 18px 3px rgba(148, 163, 184, 0.38)',
			rayColor: 'rgba(226, 232, 240, 0.28)',
			particleColors: ['#e2e8f0', '#93c5fd', '#fde68a'],
			screenFlash: 'none'
		};
	}

	return {
		tier: 'matte',
		label: 'STANDARD',
		rimShadow: '0 0 0 1px rgba(148, 163, 184, 0.28), 0 18px 36px rgba(0, 0, 0, 0.65)',
		rayColor: 'transparent',
		particleColors: [],
		screenFlash: 'none'
	};
}
```

#### A-6. 트레이너즈 7티어 통합 도안 원문 (`src/lib/components/TrapCardArtwork.svelte`)
```svelte
<script lang="ts">
	import { cardImageUrl } from '#lib/domain/card-image';
	import { isImageLoaded, markImageLoaded } from '#lib/services/image-cache';
	import { getCanonicalRebalancedCard } from '#lib/domain/leveling-system';
	import { getTacticalCanonicalCard, type TacticalCard } from '#lib/domain/tactical-catalog';
	import type { TcgCard } from '#lib/domain/types';

	let {
		card,
		deferImage = false
	}: {
		card: TcgCard;
		/** true면 아직 그림을 부르지 않는다 (화면에서 먼 카드) */
		deferImage?: boolean;
	} = $props();

	const resolved = $derived.by(() => {
		const tacCanon = getTacticalCanonicalCard(card.id.split('#')[0]);
		if (tacCanon) return { ...tacCanon, id: card.id };
		const rebCanon = getCanonicalRebalancedCard(card.id);
		if (rebCanon) return { ...rebCanon, id: card.id };
		return card;
	});

	const tac = $derived((resolved as Partial<TacticalCard>).tactical);
	const isTrap = $derived(tac?.kind === 'trap');
	const isField = $derived(tac?.kind === 'field');
	const isSupporter = $derived(
		!isTrap &&
			!isField &&
			(resolved.subtypes ?? []).some((s) => s === '서포트' || /supporter/i.test(s))
	);
	const isTool = $derived(
		!isTrap &&
			!isField &&
			!isSupporter &&
			(resolved.subtypes ?? []).some((s) => s.includes('도구') || /tool/i.test(s))
	);
	const isFullArt = $derived(
		!isTrap &&
			!isField &&
			(Boolean(resolved.holo?.isGallery) || /^[★👑]|왕관/i.test(resolved.rarity || ''))
	);

	const tier = $derived.by(() => {
		if (isTrap) return tac?.trapTier ?? 'normal';
		if (isField) return 'field';
		if (isSupporter) return 'supporter';
		if (isTool) return 'tool';
		return 'item';
	});

	const showCp = $derived(isTrap || isField);
	const cp = $derived(tac?.cpCost ?? 4);
	const cleanName = $derived(resolved.name.replace(/^👑\s*/, ''));

	const triggerLabel = $derived.by(() => {
		if (isTrap) {
			const trig = tac?.trapTrigger;
			if (trig === 'on-attack') return '공격 선언 시 발동';
			if (trig === 'on-summon') return '상대 소환 시 발동';
			return '프리체인 발동';
		}
		if (isField) return '공유 필드 · 지형 공명';
		if (isSupporter) return '서포트 효과';
		if (isTool) return '포켓몬의 도구 효과';
		return '아이템 효과';
	});

	const tierMeta = $derived.by(() => {
		if (isTrap) {
			if (tier === 'ultra') return { kind: 'ACE 함정', stars: '★★★' };
			if (tier === 'rare') return { kind: '레어 함정', stars: '★★' };
			return { kind: '함정', stars: '★' };
		}
		if (isField) return { kind: '필드', stars: resolved.rarity || '♦2' };
		if (isSupporter) return { kind: '서포트', stars: resolved.rarity || '♦2' };
		if (isTool) return { kind: '도구', stars: resolved.rarity || '♦2' };
		return { kind: '아이템', stars: resolved.rarity || '♦1' };
	});

	const ruleTipText = $derived.by(() => {
		if (isTrap) return '함정 존에 뒷면으로 세트하며 다음 차례부터 발동할 수 있다.';
		if (isField) return '필드 존에 앞면으로 발동하며 양측 지형 공명을 활성화한다.';
		if (isSupporter) return '서포트는 자신의 차례에 1장만 사용할 수 있다.';
		if (isTool) return '자신의 포켓몬에게 붙여서 효과를 부여한다.';
		return '자신의 차례에 몇 장이라도 사용할 수 있다.';
	});

	const cleanEffect = $derived(
		(tac?.trapEffect ?? resolved.trainerEffect ?? '').replace(/^\[[^\]]+\]\s*/, '').trim()
	);
	const artistLabel = $derived(
		!isTrap ? `Illus. ${resolved.artist || 'Poké-Holo Studio'}` : 'Illus. Poké-Holo Studio'
	);
	const imgUrl = $derived(cardImageUrl(resolved.images.large || resolved.images.small));
	// 그림이 준비되기 전에는 어두운 빈칸 대신 카드 색을 보여 주고, 준비되면 부드럽게 바꾼다
	let readyUrl = $state('');
	const knownImage = $derived(isImageLoaded(imgUrl));
	const imgReady = $derived(knownImage || readyUrl === imgUrl);
	function handleImageLoad() {
		markImageLoaded(imgUrl);
		readyUrl = imgUrl;
	}
	let faceW = $state(0);
	const unitPx = $derived((faceW > 20 ? faceW : 160) * 0.01);
</script>

<div
	class="trap-face tier-{tier}"
	class:is-fullart={isFullArt}
	class:img-pending={!imgReady}
	bind:clientWidth={faceW}
	style="--u:{unitPx}px;"
>
	{#if isFullArt}
		<img class="fullart-bg" src={deferImage ? undefined : imgUrl}
				decoding={knownImage ? 'sync' : 'async'}
				onload={handleImageLoad} alt="" aria-hidden="true" />
		<div class="fullart-scrim" aria-hidden="true"></div>
	{/if}
	<div class="card-sheet">
		<header class="card-header">
			<div class="header-top-row">
				<span class="kind-tag">{tierMeta.kind}</span>
				<span class="sub-supertype">트레이너스</span>
			</div>
			<div class="header-title-row">
				<strong class="card-title">{cleanName}</strong>
				{#if showCp}
					<span class="cp-badge">{cp}<small>CP</small></span>
				{/if}
			</div>
		</header>

		{#if isFullArt}
			<div class="fullart-spacer"></div>
		{:else}
			<div class="art-window">
				<img class="art-img" src={deferImage ? undefined : imgUrl}
				decoding={knownImage ? 'sync' : 'async'}
				onload={handleImageLoad} alt={cleanName} />
				<div class="art-inner-rim"></div>
			</div>
		{/if}

		<div class="effect-sheet">
			<div class="trigger-row">
				<span class="trigger-tag">◆ {triggerLabel}</span>
				{#if tac?.aceLimitOne}
					<span class="ace-tag">ACE · 1장 제한</span>
				{/if}
			</div>
			{#if cleanEffect}
				<p class="effect-body" class:long={cleanEffect.length > 100}>{cleanEffect}</p>
			{:else}
				<div class="effect-crop-box">
					<img class="effect-crop-img" src={deferImage ? undefined : imgUrl}
				decoding={knownImage ? 'sync' : 'async'}
				onload={handleImageLoad} alt="" />
				</div>
			{/if}
			<div class="rule-strip">{ruleTipText}</div>
			<footer class="card-foot">
				<span>{artistLabel}</span>
				<span>{resolved.number}{!isTrap ? ` · ${tierMeta.stars}` : ` · ${tierMeta.stars}`}</span>
			</footer>
		</div>
	</div>
</div>

<style>
	.trap-face {
		position: relative;
		width: 100%;
		height: 100%;
		aspect-ratio: var(--card-aspect, 0.718);
		border-radius: var(--card-radius, 4.55% / 3.5%);
		overflow: hidden;
		padding: calc(var(--u) * 3.8);
		font-family: 'Pretendard Variable', -apple-system, sans-serif;
		color: #1b172c;
		text-align: left;
		background: linear-gradient(142deg, #e8edf4 0%, #c1ccd9 34%, #f2f6fb 68%, #b2bfce 100%);
		box-shadow: inset 0 0 0 calc(var(--u) * 0.35) rgba(255, 255, 255, 0.7);
	}
	.trap-face.tier-ultra {
		background: linear-gradient(142deg, #fef3c7 0%, #eab308 35%, #fef9c3 68%, #ca8a04 100%);
	}
	.card-sheet {
		width: 100%;
		height: 100%;
		border-radius: calc(var(--u) * 2.5);
		padding: calc(var(--u) * 2.4) calc(var(--u) * 3) calc(var(--u) * 1.9);
		display: flex;
		flex-direction: column;
		gap: calc(var(--u) * 1.7);
		background:
			radial-gradient(circle at 82% 8%, rgba(217, 70, 239, 0.22), transparent 42%),
			linear-gradient(180deg, #e7d5f3 0%, #f5effb 42%, #efe6f8 78%, #e1d1f0 100%);
		border: calc(var(--u) * 0.4) solid rgba(107, 33, 168, 0.28);
		box-shadow: inset 0 calc(var(--u) * 0.4) calc(var(--u) * 1.2) rgba(255, 255, 255, 0.75);
	}
	.tier-rare .card-sheet {
		background:
			radial-gradient(circle at 82% 8%, rgba(99, 102, 241, 0.26), transparent 44%),
			linear-gradient(180deg, #d7def7 0%, #f1f4fc 42%, #e8ecf9 78%, #d4dcf2 100%);
		border-color: rgba(67, 56, 202, 0.3);
	}
	.tier-ultra .card-sheet {
		background:
			radial-gradient(circle at 80% 8%, rgba(245, 158, 11, 0.28), transparent 44%),
			linear-gradient(180deg, #f5e2ba 0%, #fcf7ea 42%, #f7edd6 78%, #ebd6ad 100%);
		border-color: rgba(180, 83, 9, 0.36);
	}
	.tier-item .card-sheet {
		background:
			radial-gradient(circle at 82% 8%, rgba(14, 165, 233, 0.22), transparent 44%),
			linear-gradient(180deg, #d5ecfa 0%, #f4fafe 42%, #ebf5fc 78%, #d4ebfa 100%);
		border-color: rgba(2, 132, 199, 0.3);
	}
	.tier-supporter .card-sheet {
		background:
			radial-gradient(circle at 82% 8%, rgba(249, 115, 22, 0.24), transparent 44%),
			linear-gradient(180deg, #fed7aa 0%, #fff7ed 42%, #ffedd5 78%, #fdba74 100%);
		border-color: rgba(194, 65, 12, 0.32);
	}
	.tier-field .card-sheet {
		background:
			radial-gradient(circle at 82% 8%, rgba(16, 185, 129, 0.25), transparent 44%),
			linear-gradient(180deg, #bbf7d0 0%, #f0fdf4 42%, #dcfce7 78%, #a7f3d0 100%);
		border-color: rgba(5, 150, 105, 0.34);
	}
	.tier-tool .card-sheet {
		background:
			radial-gradient(circle at 82% 8%, rgba(139, 92, 246, 0.22), transparent 44%),
			linear-gradient(180deg, #ddd6fe 0%, #f5f3ff 42%, #ede9fe 78%, #c4b5fd 100%);
		border-color: rgba(109, 40, 217, 0.3);
	}
	.fullart-bg,
	.fullart-scrim,
	.art-img {
		transition: opacity 0.16s ease-out;
	}
	.img-pending .fullart-bg,
	.img-pending .fullart-scrim,
	.img-pending .art-img {
		opacity: 0;
	}
	.img-pending.is-fullart {
		background: linear-gradient(160deg, #94a3b8, #475569 55%, #334155);
	}

	.fullart-bg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		pointer-events: none;
		z-index: 0;
	}
	/* 풀아트: 원본 카드에 인쇄된 이름·기술 글자를 덮되 그림은 자연스럽게 이어지게 한다 */
	.fullart-scrim {
		position: absolute;
		inset: 0;
		pointer-events: none;
		z-index: 0;
		background:
			linear-gradient(180deg, rgba(10, 14, 26, 0.97) 0%, rgba(10, 14, 26, 0.96) 14%, transparent 20%),
			linear-gradient(180deg, transparent 47%, rgba(10, 14, 26, 0.84) 56%, rgba(10, 14, 26, 0.97) 63%, rgba(10, 14, 26, 0.98) 100%);
	}
	.is-fullart .card-sheet {
		position: relative;
		z-index: 1;
		background: transparent;
		border-color: rgba(255, 255, 255, 0.4);
		box-shadow: none;
	}
	.is-fullart .card-title,
	.is-fullart .sub-supertype {
		color: #f8fafc;
	}
	.fullart-spacer {
		width: 100%;
		aspect-ratio: 1.72 / 1;
		flex-shrink: 0;
	}
	.is-fullart .effect-sheet {
		background: transparent;
		border-color: transparent;
		box-shadow: none;
	}
	.trap-face.is-fullart .effect-body,
	.trap-face.is-fullart .trigger-tag,
	.trap-face.is-fullart .rule-strip,
	.trap-face.is-fullart .card-foot {
		color: #f1f5f9;
	}
	.trap-face.is-fullart .rule-strip {
		background: rgba(148, 163, 184, 0.16);
		border-color: rgba(203, 213, 225, 0.34);
	}
	.card-header {
		display: flex;
		flex-direction: column;
		gap: calc(var(--u) * 0.8);
	}
	.header-top-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.kind-tag {
		font-size: calc(var(--u) * 2.95);
		font-weight: 900;
		letter-spacing: -0.01em;
		padding: calc(var(--u) * 0.3) calc(var(--u) * 2.1);
		border-radius: calc(var(--u) * 0.9) calc(var(--u) * 2.2) calc(var(--u) * 0.9) calc(var(--u) * 2.2);
		background: linear-gradient(135deg, #a21caf, #6b21a8);
		color: #fff;
		box-shadow: 0 calc(var(--u) * 0.35) calc(var(--u) * 0.9) rgba(88, 28, 135, 0.28);
	}
	.tier-rare .kind-tag {
		background: linear-gradient(135deg, #4338ca, #1d4ed8);
	}
	.tier-ultra .kind-tag {
		background: linear-gradient(135deg, #b45309, #dc2626);
	}
	.tier-item .kind-tag {
		background: linear-gradient(135deg, #0284c7, #0369a1);
		box-shadow: 0 calc(var(--u) * 0.35) calc(var(--u) * 0.9) rgba(3, 105, 161, 0.26);
	}
	.tier-supporter .kind-tag {
		background: linear-gradient(135deg, #ea580c, #c2410c);
		box-shadow: 0 calc(var(--u) * 0.35) calc(var(--u) * 0.9) rgba(194, 65, 12, 0.28);
	}
	.tier-field .kind-tag {
		background: linear-gradient(135deg, #059669, #047857);
		box-shadow: 0 calc(var(--u) * 0.35) calc(var(--u) * 0.9) rgba(4, 120, 87, 0.28);
	}
	.tier-tool .kind-tag {
		background: linear-gradient(135deg, #7c3aed, #5b21b6);
	}
	.sub-supertype {
		font-size: calc(var(--u) * 3.1);
		font-weight: 800;
		font-style: italic;
		letter-spacing: -0.02em;
		color: #5b4b73;
	}
	.tier-ultra .sub-supertype {
		color: #78350f;
	}
	.tier-item .sub-supertype {
		color: #335c7d;
	}
	.tier-supporter .sub-supertype {
		color: #7c2d12;
	}
	.tier-field .sub-supertype {
		color: #065f46;
	}
	.header-title-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: calc(var(--u) * 1.4);
		padding: 0 calc(var(--u) * 0.4);
	}
	.card-title {
		flex: 1;
		font-size: calc(var(--u) * 4.85);
		font-weight: 900;
		letter-spacing: -0.03em;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		color: #161124;
	}
	.cp-badge {
		font-size: calc(var(--u) * 3.45);
		font-weight: 900;
		color: #4c1d95;
		background: rgba(255, 255, 255, 0.78);
		border: calc(var(--u) * 0.38) solid rgba(126, 34, 206, 0.38);
		padding: calc(var(--u) * 0.22) calc(var(--u) * 1.45);
		border-radius: 99px;
		white-space: nowrap;
	}
	.tier-ultra .cp-badge {
		color: #92400e;
		border-color: rgba(180, 83, 9, 0.5);
	}
	.tier-field .cp-badge {
		color: #065f46;
		border-color: rgba(5, 150, 105, 0.45);
	}
	.cp-badge small {
		font-size: calc(var(--u) * 2.35);
		margin-left: calc(var(--u) * 0.25);
	}
	.art-window {
		position: relative;
		width: 100%;
		aspect-ratio: 1.66 / 1;
		flex-shrink: 0;
		border-radius: calc(var(--u) * 1.8);
		overflow: hidden;
		background: #cbd5e1;
		border: calc(var(--u) * 0.9) solid #cbd5e1;
		box-shadow:
			0 calc(var(--u) * 0.6) calc(var(--u) * 1.5) rgba(30, 20, 50, 0.22),
			inset 0 0 0 calc(var(--u) * 0.35) rgba(255, 255, 255, 0.65);
	}
	.tier-ultra .art-window {
		border-color: #eab308;
	}
	.art-img {
		position: absolute;
		left: -10%;
		top: calc(var(--u) * -23.4);
		width: 120%;
		max-width: none;
		height: auto;
		filter: contrast(1.04) saturate(1.08);
		pointer-events: none;
	}
	.art-inner-rim {
		position: absolute;
		inset: 0;
		box-shadow: inset 0 0 calc(var(--u) * 2.6) rgba(30, 16, 60, 0.16);
		pointer-events: none;
	}
	.effect-sheet {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		padding: calc(var(--u) * 1.2) calc(var(--u) * 0.8) 0;
		gap: calc(var(--u) * 1.2);
	}
	.trigger-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: calc(var(--u) * 1);
		border-bottom: calc(var(--u) * 0.3) solid rgba(107, 33, 168, 0.18);
		padding-bottom: calc(var(--u) * 0.9);
	}
	.tier-item .trigger-row {
		border-bottom-color: rgba(2, 132, 199, 0.2);
	}
	.trigger-tag {
		font-size: calc(var(--u) * 2.95);
		font-weight: 800;
		color: #6b21a8;
	}
	.tier-rare .trigger-tag {
		color: #3730a3;
	}
	.tier-ultra .trigger-tag {
		color: #92400e;
	}
	.tier-item .trigger-tag {
		color: #0369a1;
	}
	.tier-supporter .trigger-tag {
		color: #c2410c;
	}
	.tier-field .trigger-tag {
		color: #047857;
	}
	.tier-tool .trigger-tag {
		color: #6d28d9;
	}
	.ace-tag {
		font-size: calc(var(--u) * 2.55);
		font-weight: 900;
		padding: calc(var(--u) * 0.15) calc(var(--u) * 1.2);
		border-radius: 99px;
		background: linear-gradient(135deg, #dc2626, #d97706);
		color: #fff;
	}
	.effect-body {
		margin: auto 0;
		font-size: calc(var(--u) * 3.6);
		line-height: 1.42;
		font-weight: 700;
		color: #1f1933;
		word-break: keep-all;
		display: -webkit-box;
		-webkit-line-clamp: 4;
		line-clamp: 4;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	/* 웅, 키아웨처럼 효과 글이 긴 카드 */
	.effect-body.long {
		font-size: calc(var(--u) * 2.75);
		line-height: 1.36;
		-webkit-line-clamp: 8;
		line-clamp: 8;
	}
	.effect-crop-box {
		position: relative;
		flex: 1;
		max-height: calc(var(--u) * 37.5);
		margin: auto 0;
		min-height: 0;
		overflow: hidden;
		border-radius: calc(var(--u) * 1);
	}
	.effect-crop-img {
		position: absolute;
		left: calc(var(--u) * -8.6);
		top: calc(var(--u) * -81.5);
		width: calc(var(--u) * 102);
		max-width: none;
		height: auto;
		mix-blend-mode: multiply;
		filter: contrast(1.18) brightness(1.06);
		pointer-events: none;
	}
	.rule-strip {
		font-size: calc(var(--u) * 2.28);
		font-weight: 700;
		letter-spacing: -0.025em;
		color: #4c1d95;
		background: rgba(168, 85, 247, 0.14);
		border: calc(var(--u) * 0.28) solid rgba(126, 34, 206, 0.24);
		border-radius: calc(var(--u) * 1.1);
		padding: calc(var(--u) * 0.68) calc(var(--u) * 0.9);
		text-align: center;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.tier-ultra .rule-strip {
		color: #78350f;
		background: rgba(234, 179, 8, 0.2);
		border-color: rgba(180, 83, 9, 0.32);
	}
	.tier-item .rule-strip {
		color: #075985;
		background: rgba(14, 165, 233, 0.15);
		border-color: rgba(2, 132, 199, 0.28);
	}
	.tier-supporter .rule-strip {
		color: #7c2d12;
		background: rgba(249, 115, 22, 0.16);
		border-color: rgba(194, 65, 12, 0.28);
	}
	.tier-field .rule-strip {
		color: #065f46;
		background: rgba(16, 185, 129, 0.16);
		border-color: rgba(5, 150, 105, 0.28);
	}
	.tier-tool .rule-strip {
		color: #5b21b6;
		background: rgba(139, 92, 246, 0.15);
		border-color: rgba(109, 40, 217, 0.28);
	}
	.card-foot {
		display: flex;
		justify-content: space-between;
		font-size: calc(var(--u) * 2.2);
		font-weight: 600;
		color: #64567a;
		padding: 0 calc(var(--u) * 0.3);
	}
	.tier-item .card-foot {
		color: #476782;
	}

	/* 함정은 포켓몬 카드 그림을 쓰므로, 그림 아래 도감 정보 띠가 보이지 않게 위로 맞춤 */
	.tier-normal .art-img,
	.tier-rare .art-img,
	.tier-ultra .art-img {
		top: calc(var(--u) * -17);
	}
</style>
```

#### A-7. 포켓몬 · 플립 포켓몬 동적 스탯 도안 원문 (`src/lib/components/PokemonCardArtwork.svelte`)
```svelte
<script lang="ts">
	import { cardImageUrl } from '#lib/domain/card-image';
	import { isImageLoaded, markImageLoaded } from '#lib/services/image-cache';
	import { ensurePlayableBattleCard } from '#lib/domain/attack-effects';
	import { normalizeEnergyType } from '#lib/domain/ko-translator';
	import type { TacticalCard } from '#lib/domain/tactical-catalog';
	import type { CardAttack, TcgCard } from '#lib/domain/types';

	let {
		card,
		deferImage = false
	}: {
		card: TcgCard;
		/** true면 아직 그림을 부르지 않는다 (화면에서 먼 카드) */
		deferImage?: boolean;
	} = $props();

	const rawTac = $derived((card as Partial<TacticalCard>).tactical);
	const isFlipMonster = $derived(rawTac?.kind === 'flip-monster');

	const display = $derived.by(() => {
		if (isFlipMonster) return card;
		return ensurePlayableBattleCard(card);
	});

	const primaryType = $derived(normalizeEnergyType(display.types?.[0] || 'Colorless'));
	const typeKey = $derived(primaryType.toLowerCase());

	const isFullArt = $derived(
		Boolean(display.holo?.isGallery) || /^[★👑]|왕관|illustration|special art|rainbow|gold/i.test(display.rarity || '')
	);

	const isExCard = $derived(
		display.subtypes?.some((s) => ['ex', 'v', 'vmax', 'vstar', 'gx'].includes(s.toLowerCase())) ||
			/\b(ex|VMAX|VSTAR|GX|V)$/i.test(display.name)
	);

	const stageLabel = $derived.by(() => {
		if (isFlipMonster) return '🔄 플립';
		const subs = display.subtypes ?? [];
		if (subs.some((s) => s.includes('2진화') || /stage\s*2/i.test(s))) return '2진화';
		if (subs.some((s) => s.includes('1진화') || /stage\s*1/i.test(s))) return '1진화';
		if (subs.some((s) => /vmax/i.test(s))) return 'VMAX';
		if (subs.some((s) => /vstar/i.test(s))) return 'VSTAR';
		if (subs.some((s) => /mega|메가/i.test(s))) return '메가';
		return '기본';
	});

	const parsedTitle = $derived.by(() => {
		const withoutFlip = display.name.replace(/\s*\[FLIP\]\s*/gi, '').trim();
		const suffixMatch = withoutFlip.match(/^(.*?)\s+(ex|VMAX|VSTAR|GX|V)$/i);
		if (suffixMatch) {
			return { main: suffixMatch[1].trim(), badge: suffixMatch[2] };
		}
		return { main: withoutFlip, badge: isFlipMonster ? 'FLIP' : '' };
	});

	const hpValue = $derived(display.hp ?? 70);
	const abilities = $derived(display.abilities?.slice(0, 1) ?? []);
	const attacks = $derived((display.attacks ?? []).slice(0, 2));
	const weaknesses = $derived(display.weaknesses ?? []);
	const resistances = $derived(display.resistances ?? []);
	const retreatCount = $derived(
		display.convertedRetreatCost ?? display.retreatCost?.length ?? 1
	);

	const hasTopTrait = $derived(isFlipMonster || abilities.length > 0);
	const isDenseLayout = $derived(
		(hasTopTrait && attacks.length >= 2) ||
			attacks.reduce((acc, a) => acc + (a.text ? 1 : 0), 0) >= 2 && hasTopTrait
	);

	const shortRarity = $derived.by(() => {
		const r = (display.rarity || '♦1').replace(/\s*\(Reverse Holo\)/i, '✦');
		if (r.length <= 5) return r;
		if (/common/i.test(r)) return '●';
		if (/uncommon/i.test(r)) return '◆';
		if (/rare/i.test(r)) return '★';
		return r.slice(0, 4);
	});

	const imgUrl = $derived(cardImageUrl(display.images.large || display.images.small));
	// 그림이 준비되기 전에는 어두운 빈칸 대신 카드 색을 보여 주고, 준비되면 부드럽게 바꾼다
	let readyUrl = $state('');
	const knownImage = $derived(isImageLoaded(imgUrl));
	const imgReady = $derived(knownImage || readyUrl === imgUrl);
	function handleImageLoad() {
		markImageLoaded(imgUrl);
		readyUrl = imgUrl;
	}
	const isGlobalSource = $derived(display.cardSource === 'global-tcg');

	let faceW = $state(0);
	const unitPx = $derived((faceW > 20 ? faceW : 160) * 0.01);

	function splitAttackText(rawText?: string): { tag: string | null; body: string } {
		if (!rawText) return { tag: null, body: '' };
		const trimmed = rawText.trim();
		const m = trimmed.match(/^\[([^\]]+)\]\s*(.*)$/);
		if (m) {
			return { tag: m[1], body: m[2] };
		}
		return { tag: null, body: trimmed };
	}

	function normalizeAttackCost(atk: CardAttack): string[] {
		if (atk.cost && atk.cost.length > 0) {
			return atk.cost.map((c) => normalizeEnergyType(c));
		}
		if (atk.convertedEnergyCost && atk.convertedEnergyCost > 0) {
			return Array(atk.convertedEnergyCost).fill('Colorless');
		}
		return [];
	}

	function shortAbilityKind(rawType?: string): string {
		if (!rawType) return '특성';
		if (rawType.includes('오라')) return '오라';
		if (rawType.includes('유언')) return '유언';
		if (rawType.includes('등장')) return '등장';
		if (rawType.includes('진화')) return '진화';
		return '특성';
	}

	const ORB_PALETTE: Record<string, { bg: string; rim: string; fg: string }> = {
		Fire: { bg: 'radial-gradient(circle at 32% 28%, #fca5a5, #ef4444 58%, #991b1b)', rim: '#7f1d1d', fg: '#1c0606' },
		Water: { bg: 'radial-gradient(circle at 32% 28%, #bae6fd, #0ea5e9 58%, #0369a1)', rim: '#0c4a6e', fg: '#041e30' },
		Grass: { bg: 'radial-gradient(circle at 32% 28%, #bbf7d0, #22c55e 58%, #15803d)', rim: '#14532d', fg: '#052410' },
		Lightning: { bg: 'radial-gradient(circle at 32% 28%, #fef9c3, #facc15 58%, #ca8a04)', rim: '#854d0e', fg: '#1f1502' },
		Psychic: { bg: 'radial-gradient(circle at 32% 28%, #f3e8ff, #a855f7 58%, #6b21a8)', rim: '#4c1d95', fg: '#1a062e' },
		Fighting: { bg: 'radial-gradient(circle at 32% 28%, #fed7aa, #ea580c 58%, #9a3412)', rim: '#7c2d12', fg: '#210a03' },
		Darkness: { bg: 'radial-gradient(circle at 32% 28%, #64748b, #1e293b 62%, #090d16)', rim: '#0f172a', fg: '#f1f5f9' },
		Metal: { bg: 'radial-gradient(circle at 32% 28%, #f8fafc, #94a3b8 60%, #475569)', rim: '#334155', fg: '#0f172a' },
		Dragon: { bg: 'radial-gradient(circle at 32% 28%, #fde68a, #d97706 58%, #78350f)', rim: '#78350f', fg: '#1c0f02' },
		Fairy: { bg: 'radial-gradient(circle at 32% 28%, #fbcfe8, #ec4899 58%, #9d174d)', rim: '#831843', fg: '#260514' },
		Colorless: { bg: 'radial-gradient(circle at 32% 28%, #ffffff, #e2e8f0 62%, #94a3b8)', rim: '#64748b', fg: '#1e293b' }
	};

	function getOrbStyle(elem: string) {
		const norm = normalizeEnergyType(elem);
		return ORB_PALETTE[norm] ?? ORB_PALETTE.Colorless;
	}
</script>

{#snippet energyOrb(elem: string, sizeClass = 'md')}
	{@const norm = normalizeEnergyType(elem)}
	{@const pal = getOrbStyle(norm)}
	<span
		class="e-orb orb-{sizeClass}"
		style="background:{pal.bg}; border-color:{pal.rim}; color:{pal.fg};"
		title={norm}
	>
		<svg viewBox="0 0 20 20" aria-hidden="true">
			{#if norm === 'Fire'}
				<path fill="currentColor" d="M10.8 2.3c.3 2.5-1.6 3.7-1.2 5.7.3 1.2 1.7 1.6 2.2.4.7 1.2 1.2 2.7.7 4.4-.6 2.2-2.6 3.5-4.8 3.1-2.3-.4-3.7-2.6-3.1-5 .5-2.1 2.4-3.3 3.2-5.3.5-1.2.4-2.3 3-3.3z" />
			{:else if norm === 'Water'}
				<path fill="currentColor" d="M10 2.4C7.3 6.2 4.8 9.2 4.8 12.2a5.2 5.2 0 0 0 10.4 0c0-3-2.5-6-5.2-9.8zm-1.7 11.4c-.9-.5-1.4-1.5-1.3-2.6.7 1.1 1.6 1.8 2.8 2.1-.4.5-.9.7-1.5.5z" />
			{:else if norm === 'Grass'}
				<path fill="currentColor" d="M15.6 4.2C9.5 4.1 5.1 7.2 4.6 12.4c-.2 1.6.4 2.8 1.2 3.6l2.9-4.7c.3-.4.9-.2.7.3l-2.1 4.8c4.8.3 8.2-3.4 8.3-12.2z" />
			{:else if norm === 'Lightning'}
				<path fill="currentColor" d="M11.6 2.2 5.2 10.7h4.2l-1.1 7.1 6.5-8.6h-4.3l1.1-7z" />
			{:else if norm === 'Psychic'}
				<path fill="currentColor" d="M10 4.5c-3.9 0-6.8 3-7.6 5.5.8 2.5 3.7 5.5 7.6 5.5s6.8-3 7.6-5.5c-.8-2.5-3.7-5.5-7.6-5.5zm0 8.4a2.9 2.9 0 1 1 0-5.8 2.9 2.9 0 0 1 0 5.8zm0-4.4a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z" />
			{:else if norm === 'Fighting'}
				<path fill="currentColor" d="M6.4 6.2c0-.9.7-1.6 1.6-1.6.5 0 .9.2 1.2.6.3-.5.9-.8 1.5-.8.8 0 1.4.5 1.6 1.2.9.1 1.6.9 1.6 1.8v3.5c0 2.7-2 4.7-4.6 4.7-2.4 0-4.3-1.7-4.5-4l-.3-2.4c-.1-.9.6-1.7 1.5-1.7h.4V6.2z" />
			{:else if norm === 'Darkness'}
				<path fill="currentColor" d="M12.9 3.4a6.7 6.7 0 1 0 3.7 10.6 5.6 5.6 0 0 1-3.7-10.6z" />
			{:else if norm === 'Metal'}
				<path fill="currentColor" d="M10 2.8 16.5 14.5H3.5L10 2.8zm0 4.5-3 5.2h6l-3-5.2z" />
			{:else if norm === 'Dragon'}
				<path fill="currentColor" d="M14.8 4.2c-3.2-.5-6.4 1.1-8.2 3.8l2.7.5-3.5 3.7 2.9.3-2.2 4.1c4.5-1.1 8.4-4.5 9.6-9.1l-2.3-.4 1-2.9z" />
			{:else}
				<path fill="currentColor" d="m10 2.7 1.8 4.6 4.9.3-3.8 3.1 1.3 4.8L10 12.9l-4.2 2.6 1.3-4.8-3.8-3.1 4.9-.3L10 2.7z" />
			{/if}
		</svg>
	</span>
{/snippet}

<div
	class="poke-face type-{typeKey}"
	class:is-ex={isExCard}
	class:is-fullart={isFullArt}
	class:img-pending={!imgReady}
	class:is-flip={isFlipMonster}
	bind:clientWidth={faceW}
	style="--u:{unitPx}px;"
>
	{#if isFullArt}
		<img class="fullart-bg" src={deferImage ? undefined : imgUrl}
				decoding={knownImage ? 'sync' : 'async'}
				onload={handleImageLoad} alt="" aria-hidden="true" />
		<div
			class="fullart-scrim"
			class:printed-ability={abilities[0]?.type === '특성'}
			aria-hidden="true"
		></div>
	{/if}

	<div class="card-sheet">
		<!-- 1. 상단 스테이지 · 포켓몬 이름 · HP · 주 속성 -->
		<header class="card-header">
			<div class="header-left">
				<span class="stage-pill" class:flip-pill={isFlipMonster}>{stageLabel}</span>
				<strong class="poke-title">{parsedTitle.main}</strong>
				{#if parsedTitle.badge}
					<span class="suffix-badge" class:flip-tag={parsedTitle.badge === 'FLIP'}>
						{parsedTitle.badge}
					</span>
				{/if}
			</div>
			<div class="header-right">
				<span class="hp-block">
					<small>HP</small><strong>{hpValue}</strong>
				</span>
				{@render energyOrb(primaryType, 'lg')}
			</div>
		</header>

		<!-- 2. 포켓몬 순수 일러스트 창 (원본 구형 스탯 텍스트 완전 배제 크롭) -->
		{#if isFullArt}
			<div class="fullart-window">
				{#if display.evolvesFrom}
					<span class="evo-tag">{display.evolvesFrom} 진화</span>
				{/if}
				{#if rawTac?.cpCost}
					<span class="cp-chip">{rawTac.cpCost} CP</span>
				{/if}
			</div>
		{:else}
			<div class="art-window">
				<img
					class="art-img"
					class:global-crop={isGlobalSource}
					src={deferImage ? undefined : imgUrl}
				decoding={knownImage ? 'sync' : 'async'}
				onload={handleImageLoad}
					alt={display.name}
				/>
				<div class="art-inner-rim"></div>
				{#if display.evolvesFrom}
					<span class="evo-tag">{display.evolvesFrom} 진화</span>
				{/if}
				{#if rawTac?.cpCost}
					<span class="cp-chip">{rawTac.cpCost} CP</span>
				{/if}
			</div>
		{/if}

		<!-- 3. 특성 / 플립 효과 & 리밸런싱된 기술 목록 -->
		<div class="moves-sheet" class:dense={isDenseLayout}>
			{#if isFlipMonster && rawTac}
				<div class="trait-box flip-trait">
					<div class="trait-head">
						<span class="trait-badge flip">🔄 FLIP</span>
						<strong class="trait-name">{rawTac.flipTitle ?? '리버스 기습'}</strong>
					</div>
					<p class="trait-desc">
						{rawTac.flipEffect}
						{#if rawTac.activeFlipBonus}
							<span class="active-bonus">✦반전: {rawTac.activeFlipBonus}</span>
						{/if}
					</p>
				</div>
			{:else if abilities.length > 0}
				{@const ab = abilities[0]}
				<div class="trait-box ability-trait">
					<div class="trait-head">
						<span class="trait-badge ability">{shortAbilityKind(ab.type)}</span>
						<strong class="trait-name">{ab.name}</strong>
					</div>
					<p class="trait-desc">{ab.text}</p>
				</div>
			{/if}

			<div class="attacks-list">
				{#each attacks as atk, idx (`${atk.name}-${idx}`)}
					{@const costList = normalizeAttackCost(atk)}
					{@const parsedText = splitAttackText(atk.text)}
					<div class="atk-item">
						<div class="atk-main-row">
							<div class="atk-costs">
								{#if costList.length > 0}
									{#each costList as cType, ci (ci)}
										{@render energyOrb(cType, isDenseLayout ? 'xs' : 'sm')}
									{/each}
								{:else}
									<span class="free-cost-dot" title="0 에너지">○</span>
								{/if}
							</div>
							<strong class="atk-name">{atk.name}</strong>
							{#if atk.damage}
								<span class="atk-dmg">{atk.damage}</span>
							{/if}
						</div>
						{#if parsedText.tag || parsedText.body}
							<p class="atk-text">
								{#if parsedText.tag}
									<span class="atk-tag">{parsedText.tag}</span>
								{/if}
								{parsedText.body}
							</p>
						{/if}
					</div>
				{/each}
			</div>
		</div>

		<!-- 4. 하단 다중 약점 · 저항 · 후퇴 & 카드 번호 푸터 -->
		<div class="bottom-zone">
			<div class="stats-strip" class:has-res={resistances.length > 0}>
				<div class="stat-pill weak-pill">
					<span class="stat-lbl">약점</span>
					{#if weaknesses.length > 0}
						<span class="weak-orbs">
							{#each weaknesses as w, wi (`${w.type}-${wi}`)}
								{@render energyOrb(w.type, 'xs')}
							{/each}
						</span>
						<strong class="stat-val">{weaknesses[0]?.value || '+20'}</strong>
					{:else}
						<span class="stat-none">—</span>
					{/if}
				</div>

				{#if resistances.length > 0}
					<div class="stat-pill res-pill">
						<span class="stat-lbl">저항</span>
						{@render energyOrb(resistances[0].type, 'xs')}
						<strong class="stat-val">{resistances[0].value || '-20'}</strong>
					</div>
				{/if}

				<div class="stat-pill retreat-pill">
					<span class="stat-lbl">후퇴</span>
					{#if retreatCount > 0}
						<span class="retreat-orbs">
							{#each Array(Math.min(retreatCount, 4)) as _, ri (ri)}
								{@render energyOrb('Colorless', 'xs')}
							{/each}
						</span>
					{:else}
						<strong class="stat-free">0</strong>
					{/if}
				</div>
			</div>

			<footer class="card-foot">
				<span class="foot-left">
					{#if isExCard}
						<em class="ex-rule-chip">ex 기절 시 프라이즈 2장</em>
					{:else}
						Illus. {display.artist || 'Poké-Holo'}
					{/if}
				</span>
				<span class="foot-right">{display.setId} {display.number} · {shortRarity}</span>
			</footer>
		</div>
	</div>
</div>

<style>
	.poke-face {
		--sheet-top: #e2e8f0;
		--sheet-mid: #f8fafc;
		--sheet-bot: #cbd5e1;
		--sheet-border: rgba(71, 85, 105, 0.36);
		--ink-main: #131826;
		--ink-sub: #334155;
		--ink-muted: #526075;
		--accent: #475569;
		--pill-bg: rgba(255, 255, 255, 0.78);

		position: relative;
		width: 100%;
		height: 100%;
		aspect-ratio: var(--card-aspect, 0.718);
		border-radius: var(--card-radius, 4.55% / 3.5%);
		overflow: hidden;
		padding: calc(var(--u) * 3.5);
		font-family: 'Pretendard Variable', -apple-system, BlinkMacSystemFont, sans-serif;
		color: var(--ink-main);
		text-align: left;
		background: linear-gradient(142deg, #edf2f7 0%, #bcc8d8 34%, #f6f9fc 68%, #aebccc 100%);
		box-shadow: inset 0 0 0 calc(var(--u) * 0.35) rgba(255, 255, 255, 0.78);
		user-select: none;
	}

	.poke-face.is-ex {
		background: linear-gradient(142deg, #fef08a 0%, #d97706 32%, #fef9c3 66%, #92400e 100%);
	}
	.poke-face.is-flip {
		background: linear-gradient(142deg, #e9d5ff 0%, #9333ea 34%, #fae8ff 68%, #6b21a8 100%);
	}

	/* 속성별 정통 포켓몬 카드 시트 팔레트 */
	.type-fire {
		--sheet-top: #fecaca;
		--sheet-mid: #fff1f2;
		--sheet-bot: #fda4af;
		--sheet-border: rgba(220, 38, 38, 0.34);
		--accent: #b91c1c;
	}
	.type-water {
		--sheet-top: #bae6fd;
		--sheet-mid: #f0f9ff;
		--sheet-bot: #93c5fd;
		--sheet-border: rgba(2, 132, 199, 0.34);
		--accent: #0369a1;
	}
	.type-grass {
		--sheet-top: #bbf7d0;
		--sheet-mid: #f0fdf4;
		--sheet-bot: #86efac;
		--sheet-border: rgba(22, 163, 74, 0.34);
		--accent: #15803d;
	}
	.type-lightning {
		--sheet-top: #fef08a;
		--sheet-mid: #fefce8;
		--sheet-bot: #fde047;
		--sheet-border: rgba(202, 138, 4, 0.38);
		--accent: #a16207;
	}
	.type-psychic {
		--sheet-top: #e9d5ff;
		--sheet-mid: #faf5ff;
		--sheet-bot: #d8b4fe;
		--sheet-border: rgba(147, 51, 234, 0.34);
		--accent: #7e22ce;
	}
	.type-fighting {
		--sheet-top: #fed7aa;
		--sheet-mid: #fff7ed;
		--sheet-bot: #fdba74;
		--sheet-border: rgba(194, 65, 12, 0.36);
		--accent: #9a3412;
	}
	.type-darkness {
		--sheet-top: #263248;
		--sheet-mid: #1a2436;
		--sheet-bot: #111827;
		--sheet-border: rgba(148, 163, 184, 0.32);
		--ink-main: #f8fafc;
		--ink-sub: #cbd5e1;
		--ink-muted: #94a3b8;
		--accent: #38bdf8;
		--pill-bg: rgba(15, 23, 42, 0.72);
	}
	.type-metal {
		--sheet-top: #cbd5e1;
		--sheet-mid: #f1f5f9;
		--sheet-bot: #94a3b8;
		--sheet-border: rgba(71, 85, 105, 0.4);
		--accent: #334155;
	}
	.type-dragon {
		--sheet-top: #fde68a;
		--sheet-mid: #fffbeb;
		--sheet-bot: #fcd34d;
		--sheet-border: rgba(180, 83, 9, 0.38);
		--accent: #92400e;
	}

	.fullart-bg,
	.fullart-scrim,
	.art-img {
		transition: opacity 0.16s ease-out;
	}
	.img-pending .fullart-bg,
	.img-pending .fullart-scrim,
	.img-pending .art-img {
		opacity: 0;
	}
	.img-pending.is-fullart {
		background: linear-gradient(160deg, #94a3b8, #475569 55%, #334155);
	}

	.fullart-bg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		pointer-events: none;
		z-index: 0;
	}

	/* 풀아트: 원본 카드에 인쇄된 이름·기술 글자를 덮되 그림은 자연스럽게 이어지게 한다 */
	.fullart-scrim {
		--scrim-from: 47%;
		--scrim-mid: 56%;
		--scrim-full: 62%;
		position: absolute;
		inset: 0;
		pointer-events: none;
		z-index: 0;
		background:
			linear-gradient(180deg, rgba(10, 14, 26, 0.98) 0%, rgba(10, 14, 26, 0.97) 9%, transparent 14.5%),
			linear-gradient(
				180deg,
				transparent var(--scrim-from),
				rgba(10, 14, 26, 0.88) var(--scrim-mid),
				rgba(10, 14, 26, 0.985) var(--scrim-full)
			);
	}
	/* 원본 카드에 특성이 인쇄된 카드는 글자가 더 위에서 시작한다 */
	.fullart-scrim.printed-ability {
		--scrim-from: 43%;
		--scrim-mid: 51%;
		--scrim-full: 54%;
	}


	.card-sheet {
		position: relative;
		z-index: 1;
		width: 100%;
		height: 100%;
		border-radius: calc(var(--u) * 2.4);
		padding: calc(var(--u) * 1.9) calc(var(--u) * 2.5) calc(var(--u) * 1.6);
		display: flex;
		flex-direction: column;
		gap: calc(var(--u) * 1.15);
		background:
			radial-gradient(circle at 86% 6%, rgba(255, 255, 255, 0.55), transparent 40%),
			linear-gradient(180deg, var(--sheet-top) 0%, var(--sheet-mid) 46%, var(--sheet-bot) 100%);
		border: calc(var(--u) * 0.38) solid var(--sheet-border);
		box-shadow: inset 0 calc(var(--u) * 0.35) calc(var(--u) * 1.1) rgba(255, 255, 255, 0.65);
	}

	.is-fullart .card-sheet {
		background: transparent;
		border-color: rgba(255, 255, 255, 0.42);
		box-shadow: none;
		--ink-main: #f8fafc;
		--ink-sub: #e2e8f0;
		--ink-muted: #cbd5e1;
		--pill-bg: rgba(15, 23, 42, 0.82);
	}

	/* 1. 상단 헤더 */
	.card-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: calc(var(--u) * 1);
		min-height: calc(var(--u) * 6.8);
	}
	.header-left {
		display: flex;
		align-items: center;
		gap: calc(var(--u) * 1.1);
		min-width: 0;
		flex: 1;
	}
	.stage-pill {
		flex-shrink: 0;
		font-size: calc(var(--u) * 2.45);
		font-weight: 900;
		letter-spacing: -0.02em;
		padding: calc(var(--u) * 0.28) calc(var(--u) * 1.35);
		border-radius: calc(var(--u) * 0.9);
		background: linear-gradient(180deg, #ffffff 0%, #dbe4ef 100%);
		color: #1e293b;
		border: calc(var(--u) * 0.28) solid rgba(71, 85, 105, 0.38);
		box-shadow: 0 calc(var(--u) * 0.25) calc(var(--u) * 0.6) rgba(15, 23, 42, 0.12);
	}
	.stage-pill.flip-pill {
		background: linear-gradient(135deg, #7e22ce, #4c1d95);
		color: #fff;
		border-color: rgba(233, 213, 255, 0.5);
	}
	.poke-title {
		font-size: calc(var(--u) * 4.55);
		font-weight: 900;
		letter-spacing: -0.035em;
		line-height: 1.08;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		color: var(--ink-main);
	}
	.suffix-badge {
		flex-shrink: 0;
		font-size: calc(var(--u) * 3.15);
		font-weight: 900;
		font-style: italic;
		padding: calc(var(--u) * 0.1) calc(var(--u) * 1.05);
		border-radius: calc(var(--u) * 0.8);
		background: linear-gradient(135deg, #fef08a, #f59e0b 55%, #b45309);
		color: #1c1104;
		box-shadow: 0 calc(var(--u) * 0.25) calc(var(--u) * 0.7) rgba(180, 83, 9, 0.35);
	}
	.suffix-badge.flip-tag {
		font-style: normal;
		font-size: calc(var(--u) * 2.4);
		background: linear-gradient(135deg, #c084fc, #7e22ce);
		color: #fff;
	}
	.header-right {
		display: flex;
		align-items: center;
		gap: calc(var(--u) * 0.9);
		flex-shrink: 0;
	}
	.hp-block {
		display: inline-flex;
		align-items: baseline;
		gap: calc(var(--u) * 0.35);
		color: var(--ink-main);
	}
	.hp-block small {
		font-size: calc(var(--u) * 2.35);
		font-weight: 900;
		letter-spacing: -0.02em;
		opacity: 0.82;
	}
	.hp-block strong {
		font-size: calc(var(--u) * 4.95);
		font-weight: 900;
		letter-spacing: -0.04em;
		line-height: 1;
	}

	/* 2. 일러스트 창 */
	.art-window {
		position: relative;
		width: 100%;
		aspect-ratio: 1.72 / 1;
		flex-shrink: 0;
		border-radius: calc(var(--u) * 1.6);
		overflow: hidden;
		background: var(--sheet-bot);
		border: calc(var(--u) * 0.8) solid #d4dde8;
		box-shadow:
			0 calc(var(--u) * 0.5) calc(var(--u) * 1.3) rgba(15, 23, 42, 0.2),
			inset 0 0 0 calc(var(--u) * 0.3) rgba(255, 255, 255, 0.7);
	}
	.is-ex .art-window {
		border-color: #eab308;
	}
	.is-flip .art-window {
		border-color: #c084fc;
	}
	.art-img {
		position: absolute;
		left: -11.75%;
		top: calc(var(--u) * -20.2);
		width: 123.5%;
		max-width: none;
		height: auto;
		filter: contrast(1.03) saturate(1.06);
		pointer-events: none;
	}
	.art-img.global-crop {
		left: -10.5%;
		top: calc(var(--u) * -19.2);
		width: 121%;
	}
	.art-inner-rim {
		position: absolute;
		inset: 0;
		box-shadow: inset 0 0 calc(var(--u) * 2.4) rgba(15, 23, 42, 0.18);
		pointer-events: none;
	}
	.fullart-window {
		position: relative;
		width: 100%;
		aspect-ratio: 1.78 / 1;
		flex-shrink: 0;
	}
	.evo-tag {
		position: absolute;
		top: calc(var(--u) * 1.1);
		right: calc(var(--u) * 1.2);
		font-size: calc(var(--u) * 2.2);
		font-weight: 800;
		padding: calc(var(--u) * 0.2) calc(var(--u) * 1.2);
		border-radius: 99px;
		background: rgba(15, 23, 42, 0.78);
		color: #f8fafc;
		border: calc(var(--u) * 0.22) solid rgba(255, 255, 255, 0.38);
	}
	.cp-chip {
		position: absolute;
		bottom: calc(var(--u) * 1);
		right: calc(var(--u) * 1.1);
		font-size: calc(var(--u) * 2.4);
		font-weight: 900;
		padding: calc(var(--u) * 0.2) calc(var(--u) * 1.3);
		border-radius: 99px;
		background: rgba(88, 28, 135, 0.86);
		color: #faf5ff;
		border: calc(var(--u) * 0.25) solid rgba(233, 213, 255, 0.55);
	}

	/* 3. 특성 & 기술 본문 */
	.moves-sheet {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: calc(var(--u) * 1.85);
		padding: calc(var(--u) * 0.6) calc(var(--u) * 0.4) calc(var(--u) * 1.9);
		overflow: hidden;
	}
	.moves-sheet.dense {
		gap: calc(var(--u) * 0.95);
		padding: calc(var(--u) * 0.3) calc(var(--u) * 0.3) calc(var(--u) * 0.9);
	}
	.is-fullart .moves-sheet {
		justify-content: flex-end;
		padding: 0 calc(var(--u) * 0.8) calc(var(--u) * 1.2);
	}

	.trait-box {
		border-radius: calc(var(--u) * 1.3);
		padding: calc(var(--u) * 0.85) calc(var(--u) * 1.2);
		background: var(--pill-bg);
		border: calc(var(--u) * 0.28) solid rgba(185, 28, 28, 0.28);
	}
	.dense .trait-box {
		padding: calc(var(--u) * 0.6) calc(var(--u) * 1);
	}
	.trait-box.flip-trait {
		border-color: rgba(126, 34, 206, 0.38);
		background: linear-gradient(90deg, rgba(168, 85, 247, 0.15), var(--pill-bg));
	}
	.trait-head {
		display: flex;
		align-items: center;
		gap: calc(var(--u) * 0.9);
		margin-bottom: calc(var(--u) * 0.3);
	}
	.trait-badge {
		font-size: calc(var(--u) * 2.15);
		font-weight: 900;
		padding: calc(var(--u) * 0.12) calc(var(--u) * 1.05);
		border-radius: calc(var(--u) * 0.65) calc(var(--u) * 1.4) calc(var(--u) * 0.65) calc(var(--u) * 1.4);
		color: #fff;
		flex-shrink: 0;
	}
	.trait-badge.ability {
		background: linear-gradient(135deg, #dc2626, #991b1b);
	}
	.trait-badge.flip {
		background: linear-gradient(135deg, #9333ea, #581c87);
	}
	.trait-name {
		font-size: calc(var(--u) * 2.95);
		font-weight: 900;
		color: #b91c1c;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.type-darkness .trait-name,
	.is-fullart .trait-name {
		color: #fca5a5;
	}
	.flip-trait .trait-name {
		color: #6b21a8;
	}
	.type-darkness .flip-trait .trait-name,
	.is-fullart .flip-trait .trait-name {
		color: #e9d5ff;
	}
	.trait-desc {
		margin: 0;
		font-size: calc(var(--u) * 2.38);
		line-height: 1.28;
		font-weight: 650;
		color: var(--ink-sub);
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		word-break: keep-all;
	}
	.dense .trait-desc {
		font-size: calc(var(--u) * 2.2);
		line-height: 1.22;
	}
	.active-bonus {
		font-weight: 800;
		color: #7e22ce;
		margin-left: calc(var(--u) * 0.4);
	}
	.is-fullart .active-bonus {
		color: #d8b4fe;
	}

	.attacks-list {
		display: flex;
		flex-direction: column;
		gap: calc(var(--u) * 1.15);
	}
	.dense .attacks-list {
		gap: calc(var(--u) * 0.65);
	}
	.atk-item {
		display: flex;
		flex-direction: column;
		gap: calc(var(--u) * 0.35);
	}
	.atk-item + .atk-item {
		border-top: calc(var(--u) * 0.25) solid rgba(100, 116, 139, 0.22);
		padding-top: calc(var(--u) * 0.9);
	}
	.dense .atk-item + .atk-item {
		padding-top: calc(var(--u) * 0.55);
	}
	.atk-main-row {
		display: flex;
		align-items: center;
		gap: calc(var(--u) * 1.1);
	}
	.atk-costs {
		display: inline-flex;
		align-items: center;
		gap: calc(var(--u) * 0.45);
		flex-shrink: 0;
	}
	.free-cost-dot {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: calc(var(--u) * 3.6);
		height: calc(var(--u) * 3.6);
		font-size: calc(var(--u) * 2.8);
		color: var(--ink-muted);
	}
	.atk-name {
		flex: 1;
		min-width: 0;
		font-size: calc(var(--u) * 3.55);
		font-weight: 900;
		letter-spacing: -0.025em;
		color: var(--ink-main);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.dense .atk-name {
		font-size: calc(var(--u) * 3.15);
	}
	.atk-dmg {
		flex-shrink: 0;
		font-size: calc(var(--u) * 4.25);
		font-weight: 900;
		letter-spacing: -0.03em;
		line-height: 1;
		color: var(--ink-main);
	}
	.dense .atk-dmg {
		font-size: calc(var(--u) * 3.75);
	}
	.atk-text {
		margin: 0;
		font-size: calc(var(--u) * 2.42);
		line-height: 1.28;
		font-weight: 650;
		color: var(--ink-sub);
		word-break: keep-all;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.dense .atk-text {
		font-size: calc(var(--u) * 2.18);
		line-height: 1.2;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}
	.atk-tag {
		display: inline-block;
		font-size: calc(var(--u) * 2.05);
		font-weight: 900;
		padding: calc(var(--u) * 0.08) calc(var(--u) * 0.85);
		margin-right: calc(var(--u) * 0.45);
		border-radius: calc(var(--u) * 0.65);
		background: var(--accent);
		color: #ffffff;
		vertical-align: middle;
	}
	.type-darkness .atk-tag,
	.is-fullart .atk-tag {
		background: #0284c7;
	}

	/* 4. 하단 다중 약점 · 저항 · 후퇴 바 */
	.bottom-zone {
		display: flex;
		flex-direction: column;
		gap: calc(var(--u) * 0.75);
		margin-top: auto;
	}
	.stats-strip {
		display: grid;
		grid-template-columns: 1.15fr 0.85fr;
		gap: calc(var(--u) * 1);
	}
	.stats-strip.has-res {
		grid-template-columns: 1.15fr 0.9fr 0.85fr;
		gap: calc(var(--u) * 0.65);
	}
	.stat-pill {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: calc(var(--u) * 0.65);
		background: var(--pill-bg);
		border: calc(var(--u) * 0.25) solid rgba(100, 116, 139, 0.28);
		border-radius: 99px;
		padding: calc(var(--u) * 0.42) calc(var(--u) * 1.1);
		min-height: calc(var(--u) * 4.8);
	}
	.stat-lbl {
		font-size: calc(var(--u) * 2.15);
		font-weight: 800;
		color: var(--ink-muted);
		letter-spacing: -0.02em;
	}
	.weak-orbs,
	.retreat-orbs {
		display: inline-flex;
		align-items: center;
		gap: calc(var(--u) * 0.35);
	}
	.stat-val,
	.stat-free {
		font-size: calc(var(--u) * 2.55);
		font-weight: 900;
		color: var(--ink-main);
		letter-spacing: -0.02em;
	}
	.stat-none {
		font-size: calc(var(--u) * 2.3);
		font-weight: 700;
		color: var(--ink-muted);
	}

	.card-foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: calc(var(--u) * 1);
		font-size: calc(var(--u) * 2.05);
		font-weight: 700;
		color: var(--ink-muted);
		padding: 0 calc(var(--u) * 0.35);
	}
	.foot-left {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.foot-right {
		flex-shrink: 0;
		font-weight: 800;
	}
	.ex-rule-chip {
		font-style: normal;
		font-weight: 800;
		color: #b45309;
	}
	.type-darkness .ex-rule-chip,
	.is-fullart .ex-rule-chip {
		color: #fcd34d;
	}

	/* 정품 스타일 원형 에너지 구슬 */
	.e-orb {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border-radius: 50%;
		border-style: solid;
		box-shadow:
			inset 0 calc(var(--u) * 0.25) calc(var(--u) * 0.45) rgba(255, 255, 255, 0.55),
			0 calc(var(--u) * 0.2) calc(var(--u) * 0.45) rgba(15, 23, 42, 0.25);
		flex-shrink: 0;
	}
	.e-orb svg {
		width: 68%;
		height: 68%;
	}
	.orb-lg {
		width: calc(var(--u) * 5.7);
		height: calc(var(--u) * 5.7);
		border-width: calc(var(--u) * 0.32);
	}
	.orb-sm {
		width: calc(var(--u) * 4.05);
		height: calc(var(--u) * 4.05);
		border-width: calc(var(--u) * 0.26);
	}
	.orb-xs {
		width: calc(var(--u) * 3.45);
		height: calc(var(--u) * 3.45);
		border-width: calc(var(--u) * 0.22);
	}
</style>
```

#### A-8. 3D 스프링 홀로그램 카드 래퍼 원문 (`src/lib/components/HoloCard.svelte`)
```svelte
<script lang="ts">
	import { cardImageUrl } from '#lib/domain/card-image';
	import { isTouchDevice } from '#lib/services/device';
	import { untrack } from 'svelte';
	import { Spring } from 'svelte/motion';
	import { OFFICIAL_CARD_BACK_URL } from '#lib/domain/booster-pack-catalog';
	import type { TacticalCard } from '#lib/domain/tactical-catalog';
	import type { TcgCard } from '#lib/domain/types';
	import PokemonCardArtwork from './PokemonCardArtwork.svelte';
	import TrapCardArtwork from './TrapCardArtwork.svelte';

	interface Props {
		card: TcgCard;
		/** 3-tier LOD: showcase (full 3D + idle shimmer), hand (interactive hover), board (lightweight) */
		lod?: 'showcase' | 'hand' | 'board';
		faceDown?: boolean;
		/** Hide rarity back-glow when face-down on battle board so opponent cannot deduce trap/monster tier */
		concealBackAura?: boolean;
		idleShimmer?: boolean;
		eagerImage?: boolean;
		/** 카드를 모아 보는 목록. 휴대폰에서는 움직이지 않고 누르기만 받는다 */
		listItem?: boolean;
		backImage?: string;
		onclick?: (card: TcgCard) => void;
		onlongpress?: (card: TcgCard) => void;
	}

	let {
		card,
		lod = 'hand',
		faceDown = false,
		concealBackAura = false,
		idleShimmer = false,
		eagerImage = false,
		listItem = false,
		backImage = OFFICIAL_CARD_BACK_URL,
		onclick,
		onlongpress
	}: Props = $props();

	const isPokemonArtwork = $derived(card.supertype === 'Pokémon');
	const isTrapArtwork = $derived(
		!isPokemonArtwork &&
			(card.supertype === 'Trainer' ||
				(card as Partial<TacticalCard>).tactical?.kind === 'trap' ||
				(card as Partial<TacticalCard>).tactical?.kind === 'field')
	);

	/** 휴대폰 목록 카드: 3D와 홀로그램 층을 아예 만들지 않아 스크롤이 가볍다 */
	const flat = $derived(listItem && isTouchDevice && !faceDown);

	let cardEl = $state<HTMLElement | null>(null);
	let interacting = $state(false);
	let maskVerified = $state(false);
	let imgLoaded = $state(false);
	let useFallbackSmall = $state(false);
	let longPressTimer: ReturnType<typeof setTimeout> | null = null;
	let longPressTriggered = false;
	let pressStartPos = { x: 0, y: 0 };

	/**
	 * 그림을 언제 부를지는 카드 상자의 위치로 직접 판단한다.
	 * 브라우저의 loading="lazy"는 그림이 잘리거나 3D로 겹친 상자 안에 있으면
	 * 휴대폰에서 "화면 밖"으로 보고 끝내 부르지 않는 경우가 있다.
	 */
	let nearViewport = $state(false);
	const showImage = $derived(eagerImage || lod !== 'hand' || nearViewport);
	$effect(() => {
		if (showImage || !cardEl) return;
		if (!('IntersectionObserver' in window)) {
			nearViewport = true;
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((e) => e.isIntersecting)) nearViewport = true;
			},
			{ rootMargin: '1400px 300px' }
		);
		observer.observe(cardEl);
		return () => observer.disconnect();
	});

	const springRotate = new Spring({ x: 0, y: 0 }, { stiffness: 0.082, damping: 0.28 });
	const springGlare = new Spring({ x: 50, y: 50, o: 0 }, { stiffness: 0.082, damping: 0.28 });
	const springBackground = new Spring({ x: 50, y: 50 }, { stiffness: 0.082, damping: 0.28 });
	const springFlip = new Spring(untrack(() => (faceDown ? 180 : 0)), {
		stiffness: 0.078,
		damping: 0.34
	});
	const showingBack = $derived(springFlip.current >= 90);
	// 상대에게 숨긴 뒷면 카드: 이름, 속성, 등급, 앞면 도안을 HTML에 전혀 남기지 않는다
	const concealed = $derived(faceDown && concealBackAura);

	$effect(() => {
		const _id = card.id;
		if (_id) {
			useFallbackSmall = false;
			imgLoaded = false;
		}
	});

	$effect(() => {
		springFlip.set(faceDown ? 180 : 0);
	});

	// Verify dedicated foil/mask assets asynchronously so missing masks never hide the holo layer
	$effect(() => {
		const maskUrl = card.holo.maskUrl;
		const foilUrl = card.holo.foilUrl;
		maskVerified = false;
		if (concealed || !maskUrl || !foilUrl || lod === 'board') return;

		let cancelled = false;
		const probeMask = new Image();
		const probeFoil = new Image();
		let loadedCount = 0;

		const checkDone = () => {
			loadedCount += 1;
			if (!cancelled && loadedCount === 2) {
				maskVerified = true;
			}
		};

		probeMask.onload = checkDone;
		probeFoil.onload = checkDone;
		probeMask.src = maskUrl;
		probeFoil.src = foilUrl;

		return () => {
			cancelled = true;
		};
	});

	// Subtle showcase idle shimmer when not actively hovered
	$effect(() => {
		if (!idleShimmer || interacting || faceDown) return;
		let frame: number;
		const start = performance.now();
		const tier = card.holo.tier;
		const idleOpacity =
			tier <= 1 ? 0.36 : tier === 2 ? 0.44 : tier === 3 ? 0.68 : tier === 4 ? 0.74 : 0.8;

		const loop = (now: number) => {
			const t = (now - start) / 1000;
			const px = 50 + Math.cos(t * 1.35) * 32;
			const py = 50 + Math.sin(t * 1.05) * 28;
			springGlare.set({ x: px, y: py, o: idleOpacity });
			springBackground.set({
				x: 34 + Math.cos(t * 1.35) * 18,
				y: 32 + Math.sin(t * 1.05) * 18
			});
			springRotate.set({
				x: Math.cos(t * 1.35) * 9,
				y: Math.sin(t * 1.05) * -7.5
			});
			frame = requestAnimationFrame(loop);
		};

		frame = requestAnimationFrame(loop);
		return () => cancelAnimationFrame(frame);
	});

	function clamp(val: number, min = 0, max = 100): number {
		return Math.min(Math.max(val, min), max);
	}

	function adjust(val: number, fromMin: number, fromMax: number, toMin: number, toMax: number) {
		return toMin + ((toMax - toMin) * (val - fromMin)) / (fromMax - fromMin);
	}

	function clearLongPress() {
		if (longPressTimer) {
			clearTimeout(longPressTimer);
			longPressTimer = null;
		}
	}

	function handlePointerDown(e: PointerEvent) {
		if (!onlongpress || e.button === 2) return;
		longPressTriggered = false;
		pressStartPos = { x: e.clientX, y: e.clientY };
		clearLongPress();
		longPressTimer = setTimeout(() => {
			longPressTriggered = true;
			onlongpress(card);
		}, 380);
	}

	function handlePointerMove(e: PointerEvent) {
		if (longPressTimer) {
			const moved = Math.hypot(e.clientX - pressStartPos.x, e.clientY - pressStartPos.y);
			if (moved > 12) clearLongPress();
		}
		if (!cardEl || flat) return;
		const rect = cardEl.getBoundingClientRect();
		if (rect.width === 0 || rect.height === 0) return;

		interacting = true;
		const absX = e.clientX - rect.left;
		const absY = e.clientY - rect.top;
		const pctX = clamp((100 / rect.width) * absX);
		const pctY = clamp((100 / rect.height) * absY);

		const centerX = pctX - 50;
		const centerY = pctY - 50;
		const tier = card.holo.tier;
		const tiltFactor = faceDown ? 5.2 : lod === 'showcase' ? 2.8 : lod === 'hand' ? 3.3 : 3.7;
		const tierBaseOpacity =
			tier <= 1 ? 0.56 : tier === 2 ? 0.64 : tier === 3 ? 0.82 : tier === 4 ? 0.88 : 0.92;
		const lodScale = lod === 'showcase' ? 1.04 : lod === 'hand' ? 1 : 0.94;
		const maxHoloOpacity = faceDown ? 0.68 : clamp(tierBaseOpacity * lodScale, 0, 0.96);

		springBackground.set({
			x: adjust(pctX, 0, 100, 26, 74),
			y: adjust(pctY, 0, 100, 24, 76)
		});
		springRotate.set({
			x: -(centerX / tiltFactor),
			y: centerY / tiltFactor
		});
		springGlare.set({
			x: pctX,
			y: pctY,
			o: maxHoloOpacity
		});
	}

	function handlePointerUp(e: PointerEvent) {
		clearLongPress();
		if (e.pointerType === 'touch') {
			handlePointerLeave();
		}
	}

	function handlePointerLeave() {
		clearLongPress();
		interacting = false;
		springRotate.set({ x: 0, y: 0 });
		springGlare.set({ x: 50, y: 50, o: 0 });
		springBackground.set({ x: 50, y: 50 });
	}

	function handleClick(e: MouseEvent) {
		clearLongPress();
		if (longPressTriggered) {
			longPressTriggered = false;
			e.preventDefault();
			e.stopPropagation();
			return;
		}
		onclick?.(card);
	}

	function handleContextMenu(e: MouseEvent) {
		if (!onlongpress) return;
		e.preventDefault();
		e.stopPropagation();
		clearLongPress();
		onlongpress(card);
	}

	const primaryType = $derived((card.types[0] || 'colorless').toLowerCase());
	const pointerFromCenter = $derived(
		clamp(
			Math.hypot(springGlare.current.y - 50, springGlare.current.x - 50) / 50,
			0,
			1
		)
	);
	const pointerAngle = $derived(
		(Math.atan2(springGlare.current.y - 50, springGlare.current.x - 50) * 180) / Math.PI + 90
	);

	// 움직이는 동안 매 프레임 바뀌는 값은 꼭 필요한 요소에만 넣는다.
	// 카드 전체에 넣으면 그 안의 글자와 아이콘까지 매번 다시 계산된다.
	const liftTransform = $derived(
		flat ? undefined : `translate3d(0, 0, 0.1px) scale(${interacting && lod === 'hand' ? 1.045 : 1})`
	);
	const tiltTransform = $derived(
		flat
			? undefined
			: `rotateY(${(springRotate.current.x + springFlip.current).toFixed(2)}deg) rotateX(${springRotate.current.y.toFixed(2)}deg)`
	);
	const opticStyles = $derived.by(() => {
		const parts = [
			`--pointer-x: ${springGlare.current.x.toFixed(1)}%`,
			`--pointer-y: ${springGlare.current.y.toFixed(1)}%`,
			`--pointer-from-center: ${pointerFromCenter.toFixed(3)}`,
			`--pointer-from-top: ${(springGlare.current.y / 100).toFixed(3)}`,
			`--pointer-from-left: ${(springGlare.current.x / 100).toFixed(3)}`,
			`--pointer-angle: ${pointerAngle.toFixed(1)}deg`
		];
		// 배틀판 대기 상태에서는 인라인 값을 넣지 않아 holo-cards.css의 .lod-board 기본 광택(0.16)이 적용되게 함
		if (lod !== 'board' || interacting) {
			parts.push(`--card-opacity: ${springGlare.current.o.toFixed(3)}`);
			parts.push(`--background-x: ${springBackground.current.x.toFixed(1)}%`);
			parts.push(`--background-y: ${springBackground.current.y.toFixed(1)}%`);
			// 이 값은 위 두 값으로 계산되므로 같은 요소에서 다시 정해야 따라 움직인다
			if (!maskVerified) {
				parts.push('--etch-pos: calc(var(--background-x) * 0.55) calc(var(--background-y) * 0.55)');
			}
		}
		if (maskVerified && card.holo.foilUrl && card.holo.maskUrl) {
			parts.push(`--foil: url('${card.holo.foilUrl}')`);
			parts.push(`--mask: url('${card.holo.maskUrl}')`);
		}
		return parts.join('; ');
	});

	const imgSrc = $derived(
		cardImageUrl(
			useFallbackSmall
				? card.images.small || card.images.large
				: card.images.large || card.images.small
		)
	);
</script>

<div
	bind:this={cardEl}
	class="holo-card lod-{lod}"
	class:interacting
	class:flat
	class:masked={maskVerified}
	class:face-down={faceDown}
	data-id={concealed ? undefined : card.id}
	data-type={concealed ? undefined : primaryType}
	data-rarity={concealed ? undefined : card.holo.dataRarity}
	data-subtypes={concealed ? undefined : card.holo.dataSubtypes}
	data-supertype={concealed ? undefined : card.holo.dataSupertype}
	data-gallery={!concealed && card.holo.isGallery ? 'true' : 'false'}
	data-tier={concealed ? 1 : card.holo.tier}
>
	<div class="card__translater" style:transform={liftTransform}>
		<button
			type="button"
			class="card__rotator"
			style:transform={tiltTransform}
			aria-label={concealed ? '세트된 뒷면 카드' : `${card.name} (${card.rarity})`}
			onpointerdown={handlePointerDown}
			onpointerup={handlePointerUp}
			onpointercancel={handlePointerLeave}
			onpointermove={handlePointerMove}
			onpointerleave={handlePointerLeave}
			oncontextmenu={handleContextMenu}
			onclick={handleClick}
		>
			{#if !flat}
			<div class="card__back" class:face-hidden={!showingBack}>
				<img
					src={backImage}
					alt="Pokémon Card Back"
					draggable="false"
					decoding="async"
				/>
				<div class="card__back-glare" style={opticStyles}></div>
			</div>
			{/if}
			{#if !concealed}
			<div class="card__front" class:face-hidden={showingBack}>
				{#if isPokemonArtwork}
					<PokemonCardArtwork {card} deferImage={!showImage} />
				{:else if isTrapArtwork}
					<TrapCardArtwork {card} deferImage={!showImage} />
				{:else}
					<img
						class:loaded={imgLoaded}
						src={showImage ? imgSrc : undefined}
						alt={card.name}
						draggable="false"
						decoding="async"
						onload={() => (imgLoaded = true)}
						onerror={() => {
							if (!useFallbackSmall && card.images.small && cardImageUrl(card.images.small) !== imgSrc) {
								useFallbackSmall = true;
							}
						}}
					/>
				{/if}
				{#if !flat}
					<div class="card__shine" style={opticStyles}></div>
					<div class="card__sparkle" style={opticStyles}></div>
					<div class="card__glare" style={opticStyles}></div>
					<div class="card__bevel" style={opticStyles}></div>
				{/if}
			</div>
			{/if}
		</button>
	</div>
</div>
```

---

### 부록 B. 다층 홀로그램 셰이더 전체 원문 (`src/lib/styles/holo-cards.css`)
```css
/* ==========================================================================
   Poké-Holo Compatible Multi-Layer CSS Holographic Shader Engine
   Supports dedicated foil/mask assets (.masked) AND universal procedural
   shaders (:not(.masked)) across all 177+ official Pokémon TCG expansions.
   ========================================================================== */

:root {
	--card-aspect: 0.718;
	--card-radius: 4.55% / 3.5%;
	--card-edge: hsl(47, 100%, 78%);
	--card-back: hsl(215, 55%, 14%);
	--card-glow: hsl(175, 100%, 90%);

	--sunpillar-1: hsl(2, 100%, 73%);
	--sunpillar-2: hsl(53, 100%, 69%);
	--sunpillar-3: hsl(93, 100%, 69%);
	--sunpillar-4: hsl(176, 100%, 76%);
	--sunpillar-5: hsl(228, 100%, 74%);
	--sunpillar-6: hsl(283, 100%, 73%);

	--grain-tex: url('../assets/holo-grain.svg');
	--glitter-tex: url('../assets/holo-glitter.svg');
	--cosmos-tex: url('../assets/holo-cosmos.svg');
}

/* Elemental Glow Accents */
.holo-card[data-type='water'] { --card-glow: hsl(196, 98%, 64%); }
.holo-card[data-type='fire'] { --card-glow: hsl(14, 96%, 62%); }
.holo-card[data-type='grass'] { --card-glow: hsl(122, 82%, 62%); }
.holo-card[data-type='lightning'] { --card-glow: hsl(50, 98%, 64%); }
.holo-card[data-type='psychic'] { --card-glow: hsl(282, 86%, 68%); }
.holo-card[data-type='fighting'] { --card-glow: hsl(26, 86%, 58%); }
.holo-card[data-type='darkness'] { --card-glow: hsl(198, 78%, 46%); }
.holo-card[data-type='metal'] { --card-glow: hsl(204, 34%, 82%); }
.holo-card[data-type='dragon'] { --card-glow: hsl(44, 92%, 60%); }
.holo-card[data-type='fairy'] { --card-glow: hsl(326, 96%, 82%); }
.holo-card[data-type='colorless'] { --card-glow: hsl(210, 36%, 90%); }

.holo-card {
	--pointer-x: 50%;
	--pointer-y: 50%;
	--pointer-angle: 135deg;
	--card-scale: 1;
	--card-opacity: 0;
	--translate-x: 0px;
	--translate-y: 0px;
	--rotate-x: 0deg;
	--rotate-y: 0deg;
	--background-x: 50%;
	--background-y: 50%;
	--pointer-from-center: 0;
	--pointer-from-top: 0.5;
	--pointer-from-left: 0.5;
	--etch-size: 168px 168px;
	--etch-pos: calc(var(--background-x) * 0.55) calc(var(--background-y) * 0.55);

	position: relative;
	aspect-ratio: var(--card-aspect);
	border-radius: var(--card-radius);
	transform: translate3d(0, 0, 0.01px);
	transform-style: preserve-3d;
	perspective: 820px;
	user-select: none;
	-webkit-tap-highlight-color: transparent;
}

.holo-card.masked {
	--etch-size: cover;
	--etch-pos: center center;
}

.holo-card.interacting {
	z-index: 40;
}

.card__translater {
	width: 100%;
	height: 100%;
	position: relative;
	transform-style: preserve-3d;
	transform: translate3d(var(--translate-x), var(--translate-y), 0.1px) scale(var(--card-scale));
}

.card__rotator {
	width: 100%;
	height: 100%;
	display: grid;
	position: relative;
	border-radius: var(--card-radius);
	transform-style: preserve-3d;
	transform: rotateY(calc(var(--rotate-x) + var(--flip-deg, 0deg))) rotateX(var(--rotate-y));
	border: none;
	padding: 0;
	background: transparent;
	cursor: pointer;
	transition: box-shadow 0.28s cubic-bezier(0.22, 1, 0.36, 1);
	box-shadow:
		0 1px 0 0 rgba(255, 255, 255, 0.14),
		0 12px 24px -8px rgba(0, 0, 0, 0.76),
		0 4px 12px -4px rgba(0, 0, 0, 0.54);
}

/* Tier-calibrated hover & showcase rim lighting */
.holo-card.interacting .card__rotator,
.holo-card.lod-showcase .card__rotator {
	box-shadow:
		0 0 1.5px 0 rgba(255, 255, 255, 0.82),
		0 0 14px 1px color-mix(in srgb, var(--card-glow) 44%, transparent),
		0 20px 36px -8px rgba(0, 0, 0, 0.86);
}

.holo-card[data-tier='1'].interacting .card__rotator,
.holo-card[data-tier='1'].lod-showcase .card__rotator,
.holo-card[data-tier='2'].interacting .card__rotator,
.holo-card[data-tier='2'].lod-showcase .card__rotator {
	box-shadow:
		0 0 0 1px rgba(255, 255, 255, 0.36),
		0 18px 34px -8px rgba(0, 0, 0, 0.84),
		0 6px 14px -4px rgba(0, 0, 0, 0.6);
}

.holo-card[data-tier='4'].interacting .card__rotator,
.holo-card[data-tier='4'].lod-showcase .card__rotator {
	box-shadow:
		0 0 2px 0 rgba(255, 255, 255, 0.9),
		0 0 5px 1px color-mix(in srgb, var(--card-edge) 58%, transparent),
		0 0 20px 2px color-mix(in srgb, var(--card-glow) 56%, transparent),
		0 20px 38px -8px rgba(0, 0, 0, 0.88);
}

.holo-card[data-tier='5'].interacting .card__rotator,
.holo-card[data-tier='5'].lod-showcase .card__rotator {
	box-shadow:
		0 0 2px 0 rgba(255, 255, 255, 0.95),
		0 0 8px 1px color-mix(in srgb, var(--card-edge) 76%, transparent),
		0 0 26px 3px color-mix(in srgb, var(--card-glow) 68%, transparent),
		0 22px 42px -8px rgba(0, 0, 0, 0.9);
}

.holo-card[data-tier='6'].interacting .card__rotator,
.holo-card[data-tier='6'].lod-showcase .card__rotator {
	box-shadow:
		0 0 2.5px 0 rgba(240, 249, 255, 0.98),
		0 0 10px 2px rgba(56, 189, 248, 0.62),
		0 0 30px 4px rgba(217, 70, 239, 0.48),
		0 22px 44px -8px rgba(0, 0, 0, 0.92);
}

.holo-card[data-rarity='rare secret'].interacting .card__rotator,
.holo-card[data-rarity='rare secret'].lod-showcase .card__rotator {
	box-shadow:
		0 0 2.5px 0 rgba(254, 240, 138, 0.98),
		0 0 10px 2px rgba(250, 204, 21, 0.68),
		0 0 30px 4px rgba(234, 179, 8, 0.52),
		0 22px 44px -8px rgba(0, 0, 0, 0.92);
}

/* Pack Unrevealed Tier Aura Hints (showcase pack opening only) */
.holo-card.face-down .card__rotator {
	-webkit-touch-callout: none;
	user-select: none;
	-webkit-user-select: none;
	box-shadow:
		0 0 0 1px rgba(212, 175, 55, 0.28),
		0 10px 20px -6px rgba(0, 0, 0, 0.8);
}
.holo-card.face-down.interacting .card__rotator {
	box-shadow:
		0 0 0 1px rgba(250, 204, 21, 0.55),
		0 0 16px 1px rgba(212, 175, 55, 0.28),
		0 16px 30px -8px rgba(0, 0, 0, 0.86);
}
.holo-card .card__rotator {
	-webkit-touch-callout: none;
	user-select: none;
	-webkit-user-select: none;
}
.holo-card.lod-showcase.face-down[data-tier='4'] .card__rotator {
	box-shadow:
		0 0 16px 2px rgba(56, 189, 248, 0.55),
		0 12px 24px -6px rgba(0, 0, 0, 0.8);
}
.holo-card.lod-showcase.face-down[data-tier='5'] .card__rotator {
	box-shadow:
		0 0 22px 4px rgba(217, 70, 239, 0.68),
		0 0 40px -4px rgba(59, 130, 246, 0.5),
		0 12px 24px -6px rgba(0, 0, 0, 0.85);
}
.holo-card.lod-showcase.face-down[data-tier='6'] .card__rotator {
	box-shadow:
		0 0 26px 6px rgba(250, 204, 21, 0.85),
		0 0 52px 4px rgba(244, 63, 94, 0.55),
		0 14px 28px -6px rgba(0, 0, 0, 0.9);
}

.card__rotator > * {
	width: 100%;
	height: 100%;
	display: grid;
	grid-area: 1 / 1;
	border-radius: var(--card-radius);
	aspect-ratio: var(--card-aspect);
	transform-style: preserve-3d;
	pointer-events: none;
	overflow: hidden;
}

.card__back {
	background-color: var(--card-back);
	transform: rotateY(180deg) translateZ(1px);
	backface-visibility: hidden;
	-webkit-backface-visibility: hidden;
}

.card__front {
	transform: translateZ(1px);
	backface-visibility: hidden;
	-webkit-backface-visibility: hidden;
	background: #0b1120;
}

.card__back.face-hidden,
.card__front.face-hidden {
	visibility: hidden;
	opacity: 0;
	pointer-events: none;
}

.card__back > *,
.card__front > * {
	grid-area: 1 / 1;
	width: 100%;
	height: 100%;
	border-radius: var(--card-radius);
}

.card__back > img,
.card__front > img {
	width: 100%;
	height: 100%;
	object-fit: cover;
	border-radius: var(--card-radius);
	display: block;
}

/* Crisp studio print calibration on high-res card stock */
.card__front > img {
	filter: contrast(1.035) saturate(1.055);
	transform: translateZ(0.01px);
}

.card__front > .poke-face,
.card__front > .trap-face {
	transform: translateZ(0.01px);
}

/* Luxury champagne-gold specular sheen on card back */
.card__back-glare {
	pointer-events: none;
	transform: translateZ(1.3px);
	box-shadow:
		inset 0 1px 0 rgba(254, 243, 199, 0.26),
		inset 0 0 0 1px rgba(212, 175, 55, 0.22),
		inset 0 -1px 0 rgba(0, 0, 0, 0.55);
	background-image:
		radial-gradient(
			farthest-corner circle at var(--pointer-x) var(--pointer-y),
			hsla(45, 95%, 86%, calc(var(--card-opacity) * 0.42)) 0%,
			hsla(42, 85%, 64%, calc(var(--card-opacity) * 0.16)) 34%,
			transparent 72%
		),
		linear-gradient(
			calc(var(--pointer-angle) + 25deg),
			transparent 24%,
			hsla(48, 100%, 88%, calc(var(--card-opacity) * 0.22)) 49%,
			transparent 74%
		);
	mix-blend-mode: screen;
}

/* ==========================================================================
   OPTICAL STACK: SHINE -> SPARKLE -> GLARE -> DIE-CUT BEVEL
   ========================================================================== */

.card__shine,
.card__sparkle,
.card__glare,
.card__bevel {
	pointer-events: none;
}

.card__shine,
.card__sparkle,
.card__glare {
	opacity: var(--card-opacity);
}

.card__shine {
	--holo-cap: 0.78;
	display: grid;
	transform: translateZ(1.2px);
	mix-blend-mode: color-dodge;
	opacity: calc(var(--card-opacity) * var(--holo-cap));
	filter: brightness(0.76) contrast(1.34) saturate(1.22);
}

/* Unmasked cards (Korean TCG Pocket high.webp): vivid holo on art & frame while protecting attack text readability */
.holo-card:not(.masked) .card__shine {
	--holo-cap: 0.68;
	-webkit-mask-image: linear-gradient(
		180deg,
		rgba(0, 0, 0, 0.96) 0%,
		rgba(0, 0, 0, 0.98) 52%,
		rgba(0, 0, 0, 0.42) 64%,
		rgba(0, 0, 0, 0.38) 88%,
		rgba(0, 0, 0, 0.74) 100%
	);
	mask-image: linear-gradient(
		180deg,
		rgba(0, 0, 0, 0.96) 0%,
		rgba(0, 0, 0, 0.98) 52%,
		rgba(0, 0, 0, 0.42) 64%,
		rgba(0, 0, 0, 0.38) 88%,
		rgba(0, 0, 0, 0.74) 100%
	);
}

/* Full-art / Crown cards (:not(.masked)): continuous full-bleed foil with gentle text-band softening */
.holo-card:not(.masked)[data-gallery='true'] .card__shine,
.holo-card:not(.masked)[data-tier='5'] .card__shine,
.holo-card:not(.masked)[data-tier='6'] .card__shine {
	-webkit-mask-image: linear-gradient(
		180deg,
		rgba(0, 0, 0, 0.96) 0%,
		rgba(0, 0, 0, 0.92) 56%,
		rgba(0, 0, 0, 0.64) 70%,
		rgba(0, 0, 0, 0.64) 88%,
		rgba(0, 0, 0, 0.9) 100%
	);
	mask-image: linear-gradient(
		180deg,
		rgba(0, 0, 0, 0.96) 0%,
		rgba(0, 0, 0, 0.92) 56%,
		rgba(0, 0, 0, 0.64) 70%,
		rgba(0, 0, 0, 0.64) 88%,
		rgba(0, 0, 0, 0.9) 100%
	);
}

.card__shine::before,
.card__shine::after {
	content: '';
	grid-area: 1 / 1;
	border-radius: var(--card-radius);
	transform: translateZ(1.3px);
}

/* Dedicated Foil & Mask Integration (100% poke-holo compatible) */
.holo-card.masked .card__shine,
.holo-card.masked .card__shine::before,
.holo-card.masked .card__shine::after {
	-webkit-mask-image: var(--mask);
	mask-image: var(--mask);
	-webkit-mask-size: cover;
	mask-size: cover;
	-webkit-mask-position: center center;
	mask-position: center center;
}

/* Micro-glitter & starburst parallax layer around cursor light cone
   Top layer (conic rainbow) multiplies onto screen-merged dual parallax glitter maps (#000 base),
   so non-star pixels remain pure #000 (zero lift under color-dodge) while starsIgnite in full prism. */
.card__sparkle {
	--sparkle-cap: 0.36;
	transform: translateZ(1.38px);
	opacity: calc(var(--card-opacity) * var(--sparkle-cap));
	background-image:
		conic-gradient(
			from var(--pointer-angle) at var(--pointer-x) var(--pointer-y),
			var(--sunpillar-1),
			var(--sunpillar-2),
			var(--sunpillar-3),
			var(--sunpillar-4),
			var(--sunpillar-5),
			var(--sunpillar-6),
			var(--sunpillar-1)
		),
		var(--glitter-tex),
		var(--glitter-tex);
	background-size: 180% 180%, 148px 148px, 212px 212px;
	background-position:
		var(--pointer-x) var(--pointer-y),
		calc(var(--background-x) * 0.95) calc(var(--background-y) * 0.95),
		calc(100% - (var(--background-x) * 0.75)) calc(100% - (var(--background-y) * 0.75));
	background-blend-mode: multiply, screen, normal;
	mix-blend-mode: color-dodge;
	filter: brightness(1.06) contrast(1.22);
	-webkit-mask-image: radial-gradient(
		farthest-corner circle at var(--pointer-x) var(--pointer-y),
		rgba(0, 0, 0, 0.96) 0%,
		rgba(0, 0, 0, 0.64) 34%,
		rgba(0, 0, 0, 0.16) 68%,
		transparent 92%
	);
	mask-image: radial-gradient(
		farthest-corner circle at var(--pointer-x) var(--pointer-y),
		rgba(0, 0, 0, 0.96) 0%,
		rgba(0, 0, 0, 0.64) 34%,
		rgba(0, 0, 0, 0.16) 68%,
		transparent 92%
	);
}

.holo-card[data-tier='1'] .card__sparkle,
.holo-card[data-tier='2'] .card__sparkle {
	display: none;
}
.holo-card[data-tier='3'] .card__sparkle {
	--sparkle-cap: 0.2;
}
.holo-card[data-tier='4'] .card__sparkle {
	--sparkle-cap: 0.38;
}
.holo-card[data-tier='5'] .card__sparkle {
	--sparkle-cap: 0.56;
}
.holo-card[data-tier='6'] .card__sparkle {
	--sparkle-cap: 0.74;
}

/* Dual-stage physical laminate specular glare (calibrated to prevent white-card blowout) */
.card__glare {
	display: grid;
	transform: translateZ(1.52px);
	opacity: calc(var(--card-opacity) * 0.5);
	background-image:
		radial-gradient(
			farthest-corner circle at var(--pointer-x) var(--pointer-y),
			hsla(0, 0%, 100%, 0.58) 4%,
			hsla(200, 40%, 96%, 0.24) 26%,
			hsla(220, 30%, 10%, 0.36) 90%
		),
		linear-gradient(
			calc(var(--pointer-angle) + 35deg),
			transparent 34%,
			hsla(0, 0%, 100%, 0.18) 50%,
			transparent 66%
		);
	mix-blend-mode: soft-light;
}

.card__glare::after {
	content: '';
	grid-area: 1 / 1;
	border-radius: var(--card-radius);
	background-image: radial-gradient(
		circle at var(--pointer-x) var(--pointer-y),
		hsla(0, 0%, 100%, 0.42) 0%,
		hsla(195, 85%, 92%, 0.14) 20%,
		transparent 48%
	);
	mix-blend-mode: overlay;
	opacity: 0.34;
}

/* Die-cut physical cardstock bevel + angle-reactive foil rim reflection */
.card__bevel {
	position: relative;
	transform: translateZ(1.68px);
	box-shadow:
		inset 0 1px 0 rgba(255, 255, 255, 0.3),
		inset 0 0 0 1px rgba(255, 255, 255, 0.14),
		inset 0 -1px 0 rgba(0, 0, 0, 0.5);
}

.card__bevel::before {
	--bevel-cap: 0.78;
	content: '';
	position: absolute;
	inset: 0;
	border-radius: inherit;
	padding: 1.3px;
	opacity: calc(var(--card-opacity) * var(--bevel-cap));
	background: conic-gradient(
		from calc(var(--pointer-angle) - 45deg) at var(--pointer-x) var(--pointer-y),
		rgba(255, 255, 255, 0.96) 0deg,
		var(--card-glow) 38deg,
		rgba(255, 255, 255, 0.12) 105deg,
		rgba(255, 255, 255, 0.05) 245deg,
		var(--sunpillar-2) 315deg,
		rgba(255, 255, 255, 0.96) 360deg
	);
	-webkit-mask:
		linear-gradient(#000 0 0) content-box,
		linear-gradient(#000 0 0);
	-webkit-mask-composite: xor;
	mask:
		linear-gradient(#000 0 0) content-box,
		linear-gradient(#000 0 0);
	mask-composite: exclude;
}

.holo-card[data-tier='1'] .card__bevel::before,
.holo-card[data-tier='2'] .card__bevel::before {
	--bevel-cap: 0.44;
	background: conic-gradient(
		from calc(var(--pointer-angle) - 45deg) at var(--pointer-x) var(--pointer-y),
		rgba(255, 255, 255, 0.88) 0deg,
		rgba(226, 232, 240, 0.42) 45deg,
		rgba(255, 255, 255, 0.06) 115deg,
		rgba(255, 255, 255, 0.04) 245deg,
		rgba(226, 232, 240, 0.36) 315deg,
		rgba(255, 255, 255, 0.88) 360deg
	);
}

.holo-card[data-tier='5'] .card__bevel::before {
	--bevel-cap: 0.92;
}

.holo-card[data-tier='6'] .card__bevel::before {
	--bevel-cap: 0.96;
	padding: 1.5px;
	background: conic-gradient(
		from calc(var(--pointer-angle) - 45deg) at var(--pointer-x) var(--pointer-y),
		hsl(190, 100%, 92%) 0deg,
		hsl(285, 92%, 78%) 65deg,
		rgba(255, 255, 255, 0.16) 130deg,
		rgba(255, 255, 255, 0.1) 235deg,
		hsl(48, 98%, 76%) 305deg,
		hsl(190, 100%, 92%) 360deg
	);
}

.holo-card[data-rarity='rare secret'] .card__bevel::before {
	--bevel-cap: 0.98;
	padding: 1.5px;
	background: conic-gradient(
		from calc(var(--pointer-angle) - 45deg) at var(--pointer-x) var(--pointer-y),
		hsl(54, 100%, 90%) 0deg,
		hsl(43, 96%, 58%) 48deg,
		rgba(250, 204, 21, 0.18) 120deg,
		rgba(250, 204, 21, 0.12) 235deg,
		hsl(46, 98%, 64%) 310deg,
		hsl(54, 100%, 90%) 360deg
	);
}

/* ==========================================================================
   1) COMMON / UNCOMMON / STANDARD RARE (UV Satin Varnish & Pearlescent Coat)
   ========================================================================== */
.holo-card[data-rarity='common'] .card__sparkle,
.holo-card[data-rarity='uncommon'] .card__sparkle,
.holo-card[data-rarity='rare'] .card__sparkle {
	display: none;
}

/* 무지개 홀로그램 없이, 코팅된 종이처럼 흰 빛줄기가 손을 따라 지나간다 */
.holo-card[data-rarity='common'] .card__shine,
.holo-card[data-rarity='uncommon'] .card__shine,
.holo-card[data-rarity='rare'] .card__shine {
	--holo-cap: 0.8;
	background-image:
		linear-gradient(
			112deg,
			transparent 38%,
			hsla(0, 0%, 100%, 0.16) 43%,
			hsla(0, 0%, 100%, 0.7) 49%,
			hsla(0, 0%, 100%, 0.78) 51%,
			hsla(0, 0%, 100%, 0.16) 57%,
			transparent 62%
		),
		radial-gradient(
			circle at var(--pointer-x) var(--pointer-y),
			hsla(0, 0%, 100%, 0.42) 0%,
			transparent 46%
		);
	background-size: 260% 100%, 100% 100%;
	background-position: calc(100% - var(--pointer-x)) 0, center;
	background-repeat: no-repeat;
	mix-blend-mode: normal;
	filter: none;
}

.holo-card[data-rarity='uncommon'] .card__shine,
.holo-card[data-rarity='rare'] .card__shine {
	--holo-cap: 1;
}

.holo-card[data-rarity='common'] .card__glare,
.holo-card[data-rarity='uncommon'] .card__glare,
.holo-card[data-rarity='rare'] .card__glare {
	opacity: calc(var(--card-opacity) * 0.6);
}

/* ==========================================================================
   2) REGULAR HOLO (Vertical Prismatic Sunpillars + Silver Foil Frame)
   ========================================================================== */
.holo-card[data-rarity='rare holo'] .card__shine {
	--holo-cap: 0.62;
	background-image:
		var(--foil, none),
		repeating-linear-gradient(
			106deg,
			var(--sunpillar-1) 4%,
			var(--sunpillar-2) 10%,
			var(--sunpillar-3) 16%,
			var(--sunpillar-4) 22%,
			var(--sunpillar-5) 28%,
			var(--sunpillar-6) 34%,
			var(--sunpillar-1) 40%
		),
		repeating-linear-gradient(
			90deg,
			#0d1324 0%,
			hsl(200, 32%, 68%) 4.8%,
			hsl(195, 55%, 84%) 6.4%,
			hsl(200, 32%, 68%) 8%,
			#0d1324 13.5%,
			#0d1324 16%
		);
	background-position:
		center center,
		calc(((50% - var(--background-x)) * 2.4) + 50%) var(--background-y),
		calc(var(--background-x) * 1.15) center;
	background-size: cover, 320% 320%, 260% 100%;
	background-blend-mode: soft-light, hue, hard-light;
	filter: brightness(0.74) contrast(1.36) saturate(1.26);
}

/* Unmasked Pokemon holo: brilliant holo art window + subtle silver holo border */
.holo-card[data-rarity='rare holo']:not(.masked)[data-supertype='pokémon'] .card__shine {
	-webkit-mask-image:
		linear-gradient(#000, #000),
		linear-gradient(
			180deg,
			rgba(0, 0, 0, 0.36) 0%,
			rgba(0, 0, 0, 0.14) 55%,
			rgba(0, 0, 0, 0.34) 100%
		);
	-webkit-mask-size: 83.6% 39.5%, 100% 100%;
	-webkit-mask-position: 50% 14.8%, center;
	-webkit-mask-repeat: no-repeat;
	mask-image:
		linear-gradient(#000, #000),
		linear-gradient(
			180deg,
			rgba(0, 0, 0, 0.36) 0%,
			rgba(0, 0, 0, 0.14) 55%,
			rgba(0, 0, 0, 0.34) 100%
		);
	mask-size: 83.6% 39.5%, 100% 100%;
	mask-position: 50% 14.8%, center;
	mask-repeat: no-repeat;
}

.holo-card[data-rarity='rare holo'] .card__shine::after {
	background-image:
		repeating-linear-gradient(
			-68deg,
			var(--sunpillar-4) 5%,
			var(--sunpillar-6) 12%,
			var(--sunpillar-2) 19%,
			var(--sunpillar-4) 26%
		),
		radial-gradient(
			farthest-corner circle at var(--pointer-x) var(--pointer-y),
			rgba(255, 255, 255, 0.62) 6%,
			rgba(255, 255, 255, 0.18) 42%,
			rgba(0, 0, 0, 0.72) 86%
		);
	background-size: 260% 260%, cover;
	background-position: var(--background-x) var(--background-y), center;
	background-blend-mode: soft-light;
	mix-blend-mode: plus-lighter;
	opacity: 0.36;
}

/* ==========================================================================
   3) REVERSE HOLO (Elemental Metallic Frame Iridescence + Foil Sheen)
   ========================================================================== */
.holo-card[data-rarity$='reverse holo'] .card__shine {
	--holo-cap: 0.56;
	background-image:
		var(--foil, var(--grain-tex)),
		radial-gradient(
			circle at var(--pointer-x) var(--pointer-y),
			#fff 4%,
			color-mix(in srgb, var(--card-glow) 78%, #1e293b) 38%,
			#090d16 68%,
			var(--card-glow) 94%
		),
		linear-gradient(
			calc(var(--pointer-angle) - 25deg),
			#0b1120 10%,
			var(--card-glow) 38%,
			#ffffff 50%,
			var(--sunpillar-4) 62%,
			var(--sunpillar-6) 76%,
			#0b1120 92%
		);
	background-size: var(--etch-size), 165% 165%, 240% 240%;
	background-position:
		var(--etch-pos),
		var(--pointer-x) var(--pointer-y),
		var(--background-x) var(--background-y);
	background-blend-mode: soft-light, screen, hard-light;
	filter: brightness(0.74) contrast(1.3) saturate(1.22);
}

/* Unmasked reverse holo highlights the entire card body frame while keeping art crisp */
.holo-card[data-rarity$='reverse holo']:not(.masked)[data-supertype='pokémon'] .card__shine {
	-webkit-mask-image: none;
	mask-image: none;
	clip-path: polygon(
		0% 0%, 100% 0%, 100% 100%, 0% 100%,
		0% 9%, 8.4% 9%, 8.4% 47.6%, 91.6% 47.6%, 91.6% 9%, 0% 9%
	);
}

/* ==========================================================================
   4) COSMOS HOLO (Galaxy Bokeh Orbs + Conic Rainbow Diffraction)
   ========================================================================== */
.holo-card[data-rarity='rare holo cosmos'] .card__shine {
	--holo-cap: 0.72;
	background-image:
		conic-gradient(
			from var(--pointer-angle) at var(--pointer-x) var(--pointer-y),
			hsl(50, 95%, 68%),
			hsl(118, 86%, 64%),
			hsl(184, 92%, 66%),
			hsl(236, 88%, 70%),
			hsl(292, 90%, 70%),
			hsl(348, 92%, 68%),
			hsl(50, 95%, 68%)
		),
		var(--cosmos-tex),
		var(--cosmos-tex);
	background-blend-mode: multiply, screen, normal;
	background-position:
		var(--pointer-x) var(--pointer-y),
		calc(35% + (var(--pointer-from-left) * 30%)) calc(35% + (var(--pointer-from-top) * 30%)),
		calc(70% - (var(--pointer-from-left) * 40%)) calc(70% - (var(--pointer-from-top) * 40%));
	background-size: 190% 190%, 190px 190px, 260px 260px;
	filter: brightness(0.96) contrast(1.32) saturate(1.3);
}

.holo-card[data-rarity='rare holo cosmos'] .card__shine::after {
	background-image: repeating-linear-gradient(
		82deg,
		hsla(53, 82%, 64%, 0.45) 4%,
		hsla(188, 82%, 60%, 0.45) 14%,
		hsla(302, 78%, 64%, 0.45) 24%,
		hsla(53, 82%, 64%, 0.45) 34%
	);
	background-size: 320% 320%;
	background-position: var(--background-x) var(--background-y);
	mix-blend-mode: plus-lighter;
	opacity: 0.28;
}

.holo-card[data-rarity='rare holo cosmos']:not(.masked)[data-supertype='pokémon'] .card__shine {
	-webkit-mask-image:
		linear-gradient(#000, #000),
		linear-gradient(180deg, rgba(0, 0, 0, 0.3) 0%, rgba(0, 0, 0, 0.12) 56%, rgba(0, 0, 0, 0.28) 100%);
	-webkit-mask-size: 83.6% 39.5%, 100% 100%;
	-webkit-mask-position: 50% 14.8%, center;
	-webkit-mask-repeat: no-repeat;
	mask-image:
		linear-gradient(#000, #000),
		linear-gradient(180deg, rgba(0, 0, 0, 0.3) 0%, rgba(0, 0, 0, 0.12) 56%, rgba(0, 0, 0, 0.28) 100%);
	mask-size: 83.6% 39.5%, 100% 100%;
	mask-position: 50% 14.8%, center;
	mask-repeat: no-repeat;
}

/* ==========================================================================
   5) V / DOUBLE RARE (ex / GX / ♦4) - Diagonal Metallic Sunpillars + Interference
   ========================================================================== */
.holo-card[data-rarity='rare holo v'] .card__shine {
	--holo-cap: 0.64;
	background-image:
		var(--foil, var(--grain-tex)),
		repeating-linear-gradient(
			0deg,
			var(--sunpillar-1) 5%,
			var(--sunpillar-2) 10%,
			var(--sunpillar-3) 15%,
			var(--sunpillar-4) 20%,
			var(--sunpillar-5) 25%,
			var(--sunpillar-6) 30%,
			var(--sunpillar-1) 35%
		),
		repeating-linear-gradient(
			133deg,
			#0d1429 0%,
			hsl(186, 26%, 58%) 3.6%,
			hsl(190, 48%, 78%) 4.6%,
			hsl(186, 26%, 58%) 5.6%,
			#0d1429 10.5%,
			#0d1429 12%
		);
	background-size: var(--etch-size), 220% 620%, 290% 110%;
	background-position:
		var(--etch-pos),
		0% var(--background-y),
		calc(var(--background-x) * 1.25) var(--background-y);
	background-blend-mode: soft-light, hue, hard-light;
	filter: brightness(calc((var(--pointer-from-center) * 0.22) + 0.68)) contrast(1.38) saturate(1.24);
}

.holo-card[data-rarity='rare holo v'] .card__shine::after {
	background-image:
		repeating-linear-gradient(
			-47deg,
			var(--sunpillar-4) 5%,
			var(--sunpillar-5) 10%,
			var(--sunpillar-6) 15%,
			var(--sunpillar-1) 20%,
			var(--sunpillar-2) 25%,
			var(--sunpillar-3) 30%,
			var(--sunpillar-4) 35%
		),
		radial-gradient(
			farthest-corner circle at var(--pointer-x) var(--pointer-y),
			hsla(0, 0%, 100%, 0.26) 8%,
			hsla(0, 0%, 0%, 0.28) 32%,
			hsla(0, 0%, 0%, 0.8) 110%
		);
	background-position: var(--background-x) var(--background-y), center;
	background-size: 240% 380%, cover;
	background-blend-mode: soft-light;
	mix-blend-mode: exclusion;
	opacity: 0.46;
}

/* ==========================================================================
   6) ULTRA RARE / FULL ART / SUPPORTER FULL ART (Silk Fingerprint Etch + Prism)
   ========================================================================== */
.holo-card[data-rarity='rare ultra'] .card__shine {
	--holo-cap: 0.68;
	background-image:
		var(--foil, var(--grain-tex)),
		repeating-linear-gradient(
			0deg,
			var(--sunpillar-1) 5%,
			var(--sunpillar-2) 10%,
			var(--sunpillar-3) 15%,
			var(--sunpillar-4) 20%,
			var(--sunpillar-5) 25%,
			var(--sunpillar-6) 30%,
			var(--sunpillar-1) 35%
		),
		repeating-linear-gradient(
			128deg,
			#0f172a 0%,
			hsl(195, 34%, 64%) 3.8%,
			hsl(195, 58%, 84%) 4.9%,
			hsl(195, 34%, 64%) 6%,
			#0f172a 11%
		);
	background-size: var(--etch-size), 250% 560%, 270% 270%;
	background-position:
		var(--etch-pos),
		0% var(--background-y),
		var(--background-x) var(--background-y);
	background-blend-mode: overlay, hue, hard-light;
	filter: brightness(calc((var(--pointer-from-center) * 0.22) + 0.68)) contrast(1.4) saturate(1.24);
}

.holo-card[data-rarity='rare ultra'] .card__shine::after {
	background-image: radial-gradient(
		circle at var(--pointer-x) var(--pointer-y),
		hsla(192, 95%, 88%, 0.48) 0%,
		hsla(282, 85%, 78%, 0.22) 38%,
		transparent 78%
	);
	mix-blend-mode: plus-lighter;
	opacity: 0.42;
}

/* ==========================================================================
   7) VMAX / SPECIAL ILLUSTRATION RARE / MEGA (Angle Conic Prism + Silk Etch)
   ========================================================================== */
.holo-card[data-rarity='rare holo vmax'] .card__shine {
	--holo-cap: 0.7;
	background-image:
		var(--foil, var(--grain-tex)),
		conic-gradient(
			from var(--pointer-angle) at var(--pointer-x) var(--pointer-y),
			var(--sunpillar-1),
			var(--sunpillar-2),
			var(--sunpillar-3),
			var(--sunpillar-4),
			var(--sunpillar-5),
			var(--sunpillar-6),
			var(--sunpillar-1)
		),
		repeating-linear-gradient(
			-38deg,
			#0b1224 0%,
			hsl(276, 62%, 70%) 4.2%,
			hsl(184, 76%, 74%) 8.4%,
			hsl(48, 86%, 74%) 11.2%,
			#0b1224 15%
		);
	background-size: var(--etch-size), 180% 180%, 250% 250%;
	background-position:
		var(--etch-pos),
		var(--pointer-x) var(--pointer-y),
		calc(100% - var(--background-x)) var(--background-y);
	background-blend-mode: overlay, screen, hard-light;
	filter: brightness(0.74) contrast(1.4) saturate(1.28);
}

.holo-card[data-rarity='rare holo vmax'] .card__shine::after {
	background-image: conic-gradient(
		from calc(var(--pointer-angle) + 180deg) at var(--pointer-x) var(--pointer-y),
		transparent 0deg,
		hsla(185, 95%, 82%, 0.45) 60deg,
		transparent 130deg,
		hsla(312, 92%, 82%, 0.45) 240deg,
		transparent 360deg
	);
	mix-blend-mode: color-dodge;
	opacity: 0.48;
}

/* ==========================================================================
   8) VSTAR / IMMERSIVE ★3 (Astral Silver-Cyan Radiance + Etch)
   ========================================================================== */
.holo-card[data-rarity='rare holo vstar'] .card__shine {
	--holo-cap: 0.7;
	background-image:
		var(--foil, var(--grain-tex)),
		repeating-linear-gradient(
			115deg,
			hsl(190, 92%, 76%) 4%,
			hsl(245, 86%, 78%) 11%,
			hsl(315, 88%, 78%) 18%,
			hsl(52, 92%, 78%) 25%,
			hsl(165, 88%, 76%) 32%,
			hsl(190, 92%, 76%) 39%
		),
		radial-gradient(
			farthest-corner circle at var(--pointer-x) var(--pointer-y),
			hsla(190, 98%, 92%, 0.62) 4%,
			hsla(256, 72%, 62%, 0.34) 42%,
			hsla(220, 45%, 10%, 0.82) 94%
		);
	background-size: var(--etch-size), 300% 300%, cover;
	background-position:
		var(--etch-pos),
		var(--background-x) var(--background-y),
		center;
	background-blend-mode: overlay, hard-light, screen;
	filter: brightness(0.75) contrast(1.38) saturate(1.26);
}

/* ==========================================================================
   9) TRAINER GALLERY / ILLUSTRATION RARE ★1 (Full-Art Prismatic Aurora Sweep)
   ========================================================================== */
.holo-card[data-rarity='trainer gallery rare holo'] .card__shine,
.holo-card[data-gallery='true'] .card__shine {
	--holo-cap: 0.58;
	background-image:
		var(--foil, var(--grain-tex)),
		linear-gradient(
			122deg,
			transparent 12%,
			var(--sunpillar-1) 28%,
			var(--sunpillar-2) 37%,
			var(--sunpillar-3) 45%,
			var(--sunpillar-4) 53%,
			var(--sunpillar-5) 61%,
			var(--sunpillar-6) 70%,
			transparent 86%
		),
		radial-gradient(
			circle at var(--pointer-x) var(--pointer-y),
			hsla(48, 98%, 86%, 0.42) 0%,
			hsla(192, 92%, 76%, 0.22) 38%,
			transparent 74%
		);
	background-size: var(--etch-size), 260% 260%, 160% 160%;
	background-position:
		var(--etch-pos),
		var(--background-x) var(--background-y),
		var(--pointer-x) var(--pointer-y);
	background-blend-mode: soft-light, hard-light, screen;
	filter: brightness(0.76) contrast(1.3) saturate(1.22);
}

/* ==========================================================================
   10) RADIANT RARE (Crisp 45° Crystal Crosshatch Diamond Mesh)
   ========================================================================== */
.holo-card[data-rarity='radiant rare'] .card__shine {
	--holo-cap: 0.76;
	background-image:
		var(--foil, none),
		repeating-linear-gradient(
			45deg,
			hsla(0, 0%, 100%, 0.34) 0px,
			hsla(0, 0%, 100%, 0.34) 2.5px,
			hsla(220, 40%, 8%, 0.56) 2.5px,
			hsla(220, 40%, 8%, 0.56) 8px
		),
		repeating-linear-gradient(
			-45deg,
			hsla(0, 0%, 100%, 0.34) 0px,
			hsla(0, 0%, 100%, 0.34) 2.5px,
			hsla(220, 40%, 8%, 0.56) 2.5px,
			hsla(220, 40%, 8%, 0.56) 8px
		),
		conic-gradient(
			from var(--pointer-angle) at var(--pointer-x) var(--pointer-y),
			var(--sunpillar-1),
			var(--sunpillar-2),
			var(--sunpillar-3),
			var(--sunpillar-4),
			var(--sunpillar-5),
			var(--sunpillar-6),
			var(--sunpillar-1)
		);
	background-size: cover, 22px 22px, 22px 22px, 220% 220%;
	background-position:
		center,
		calc(var(--pointer-from-left) * 26px) calc(var(--pointer-from-top) * 26px),
		calc(var(--pointer-from-left) * -26px) calc(var(--pointer-from-top) * 26px),
		var(--pointer-x) var(--pointer-y);
	background-blend-mode: overlay, exclusion, exclusion, hard-light;
	filter: brightness(0.78) contrast(1.44) saturate(1.28);
}

/* ==========================================================================
   11) AMAZING RARE & SHINY RARES
   ========================================================================== */
.holo-card[data-rarity='amazing rare'] .card__shine {
	--holo-cap: 0.68;
	background-image:
		var(--foil, var(--grain-tex)),
		radial-gradient(
			circle at var(--pointer-x) var(--pointer-y),
			var(--sunpillar-2),
			var(--sunpillar-4),
			var(--sunpillar-6),
			var(--sunpillar-1)
		);
	background-size: var(--etch-size), 210% 210%;
	background-position: var(--etch-pos), var(--background-x) var(--background-y);
	background-blend-mode: overlay, hard-light;
	filter: brightness(0.75) contrast(1.4) saturate(1.28);
}

.holo-card[data-rarity^='rare shiny'] .card__shine {
	--holo-cap: 0.7;
	background-image:
		var(--foil, var(--grain-tex)),
		repeating-linear-gradient(
			105deg,
			hsl(190, 92%, 78%) 0%,
			hsl(215, 86%, 82%) 5.5%,
			hsl(292, 84%, 80%) 11%,
			hsl(52, 92%, 80%) 16.5%,
			hsl(190, 92%, 78%) 22%
		);
	background-size: var(--etch-size), 300% 300%;
	background-position: var(--etch-pos), var(--background-x) var(--background-y);
	background-blend-mode: overlay, hard-light;
	filter: brightness(0.76) contrast(1.38) saturate(1.24);
}

/* ==========================================================================
   12) RAINBOW RARE & GOLD SECRET / HYPER RARE (Tier 6 Crown Shaders)
   ========================================================================== */
.holo-card[data-rarity='rare rainbow'] .card__shine {
	--holo-cap: 0.76;
	background-image:
		var(--foil, var(--grain-tex)),
		conic-gradient(
			from var(--pointer-angle) at var(--pointer-x) var(--pointer-y),
			hsl(0, 92%, 70%),
			hsl(48, 96%, 68%),
			hsl(118, 86%, 66%),
			hsl(184, 92%, 68%),
			hsl(238, 88%, 72%),
			hsl(302, 90%, 72%),
			hsl(0, 92%, 70%)
		),
		linear-gradient(
			-55deg,
			hsl(0, 88%, 68%),
			hsl(48, 92%, 66%),
			hsl(114, 84%, 66%),
			hsl(182, 88%, 66%),
			hsl(238, 86%, 70%),
			hsl(300, 88%, 70%),
			hsl(0, 88%, 68%)
		);
	background-size: var(--etch-size), 190% 190%, 260% 260%;
	background-position:
		var(--etch-pos),
		var(--pointer-x) var(--pointer-y),
		var(--background-x) var(--background-y);
	background-blend-mode: overlay, screen, hard-light;
	filter: brightness(0.76) contrast(1.42) saturate(1.32);
}

.holo-card[data-rarity='rare secret'] .card__shine {
	--holo-cap: 0.78;
	background-image:
		var(--foil, var(--grain-tex)),
		conic-gradient(
			from var(--pointer-angle) at var(--pointer-x) var(--pointer-y),
			hsl(43, 96%, 56%),
			hsl(54, 100%, 80%),
			hsl(36, 92%, 46%),
			hsl(56, 100%, 84%),
			hsl(41, 96%, 52%),
			hsl(49, 98%, 76%),
			hsl(43, 96%, 56%)
		),
		linear-gradient(
			120deg,
			hsl(38, 90%, 44%) 8%,
			hsl(52, 98%, 78%) 48%,
			hsl(35, 88%, 42%) 88%
		);
	background-size: var(--etch-size), 190% 190%, 250% 250%;
	background-position:
		var(--etch-pos),
		var(--pointer-x) var(--pointer-y),
		var(--background-x) var(--background-y);
	background-blend-mode: overlay, hard-light, screen;
	filter: brightness(0.78) contrast(1.42) saturate(1.3);
}

/* ==========================================================================
   LOD 3: BOARD MODE (Lightweight Idle + Full Prismatic Shader on Hover)
   ========================================================================== */
.holo-card.lod-board:not(.interacting) .card__shine::after,
.holo-card.lod-board:not(.interacting) .card__sparkle {
	display: none;
}

.holo-card.lod-board:not(.interacting) {
	--card-opacity: 0.16;
	--background-x: 42%;
	--background-y: 36%;
}

/* 휴대폰 목록 카드: 3D 공간과 별도 그래픽 층을 만들지 않는다 */
.holo-card.flat,
.holo-card.flat .card__translater,
.holo-card.flat .card__rotator,
.holo-card.flat .card__rotator > *,
.holo-card.flat .card__front > * {
	transform: none;
	transform-style: flat;
	perspective: none;
	backface-visibility: visible;
	-webkit-backface-visibility: visible;
}
.holo-card.flat .card__rotator {
	box-shadow: 0 6px 14px -4px rgba(0, 0, 0, 0.6);
	transition: none;
}
.holo-card.flat .card__rotator:active {
	opacity: 0.85;
}

/* 크게 보는 카드(상세, 팩 공개)는 효과 글씨를 키우고 자르지 않음.
   카드 앞면 컴포넌트의 스코프 스타일보다 우선해야 해서 !important 사용 */
.holo-card.lod-showcase .trait-desc,
.holo-card.lod-showcase .atk-text {
	font-size: calc(var(--u) * 3.2) !important;
	line-height: 1.3 !important;
	-webkit-line-clamp: 6 !important;
	line-clamp: 6 !important;
}
.holo-card.lod-showcase .dense .trait-desc,
.holo-card.lod-showcase .dense .atk-text {
	font-size: calc(var(--u) * 2.85) !important;
	line-height: 1.24 !important;
}
.holo-card.lod-showcase .effect-body {
	font-size: calc(var(--u) * 4) !important;
	-webkit-line-clamp: 7 !important;
	line-clamp: 7 !important;
}
```

---

### 부록 C. 배틀 물리 모션 및 시네마틱 VFX 원문 (`battle-motions.css` & `BattleVfxStage.svelte` & `battle-vfx.ts` & `BattleStadiumBackdrop.svelte`)

#### C-1. `src/lib/components/battle/battle-motions.css`
```css
/* Shared Elemental Attack & Hit Physical Card Motions (PC + Mobile) */

.arena-impact-shake {
	animation: arenaCameraShake 0.42s cubic-bezier(0.36, 0.07, 0.19, 0.97);
}

/* Attacker Card Physical Motions (Direction controlled via --atk-dir: -1 for bottom->top, 1 for top->bottom) */
.atk-actor.motion-flame-charge {
	z-index: 18;
	filter: drop-shadow(0 0 26px rgba(249, 115, 22, 0.95));
	animation: motionFlameCharge 0.68s cubic-bezier(0.22, 1, 0.36, 1);
}

.atk-actor.motion-volt-dash {
	z-index: 18;
	filter: drop-shadow(0 0 26px rgba(250, 204, 21, 0.95));
	animation: motionVoltDash 0.62s steps(6, end);
}

.atk-actor.motion-psy-warp {
	z-index: 18;
	filter: drop-shadow(0 0 30px rgba(192, 132, 252, 0.95)) hue-rotate(12deg);
	animation: motionPsyWarp 0.72s ease-in-out;
}

.atk-actor.motion-aqua-surge {
	z-index: 18;
	filter: drop-shadow(0 0 28px rgba(56, 189, 248, 0.95));
	animation: motionAquaSurge 0.68s cubic-bezier(0.2, 0.9, 0.3, 1);
}

.atk-actor.motion-blade-spin {
	z-index: 18;
	filter: drop-shadow(0 0 26px rgba(74, 222, 128, 0.92));
	animation: motionBladeSpin 0.65s cubic-bezier(0.18, 1.15, 0.35, 1);
}

.atk-actor.motion-heavy-slam {
	z-index: 18;
	filter: drop-shadow(0 0 28px rgba(251, 146, 60, 0.95));
	animation: motionHeavySlam 0.7s cubic-bezier(0.2, 1.3, 0.36, 1);
}

/* Defender Hit Recoil + Elemental Flash */
.def-victim-impact {
	filter: brightness(1.6) saturate(1.4) drop-shadow(0 0 28px var(--hit-glow, #ef4444));
	animation: defenderHitRecoil 0.52s ease-out;
}

/* Newly Summoned / Evolved / Charged Pokemon Aura Pulse */
.mon-aura-highlight {
	box-shadow: 0 0 0 3px var(--buff-color, #facc15), 0 0 28px var(--buff-color, #facc15) !important;
	animation: buffPulse 0.95s ease-out;
}

@keyframes arenaCameraShake {
	0%,
	100% {
		transform: translate3d(0, 0, 0);
	}
	15% {
		transform: translate3d(-7px, 5px, 0);
	}
	30% {
		transform: translate3d(8px, -6px, 0);
	}
	45% {
		transform: translate3d(-6px, -4px, 0);
	}
	65% {
		transform: translate3d(5px, 4px, 0);
	}
	82% {
		transform: translate3d(-3px, 2px, 0);
	}
}

@keyframes motionFlameCharge {
	0% {
		transform: translateY(0) scale(1);
	}
	24% {
		transform: translateY(calc(var(--atk-dir, -1) * -18px)) scale(0.92) rotate(-4deg);
	}
	55% {
		transform: translateY(calc(var(--atk-dir, -1) * 62px)) scale(1.16) rotate(4deg);
	}
	100% {
		transform: translateY(0) scale(1);
	}
}

@keyframes motionVoltDash {
	0% {
		transform: translate(0, 0);
	}
	20% {
		transform: translate(-22px, calc(var(--atk-dir, -1) * 18px)) skewX(-8deg);
	}
	40% {
		transform: translate(24px, calc(var(--atk-dir, -1) * 42px)) skewX(8deg);
	}
	65% {
		transform: translate(0, calc(var(--atk-dir, -1) * 68px)) scale(1.14);
	}
	100% {
		transform: translate(0, 0);
	}
}

@keyframes motionPsyWarp {
	0% {
		transform: scale(1) translateY(0);
	}
	35% {
		transform: scale(1.16) translateY(calc(var(--atk-dir, -1) * 24px)) rotate(-3deg);
	}
	65% {
		transform: scale(1.2) translateY(calc(var(--atk-dir, -1) * 32px)) rotate(3deg);
	}
	100% {
		transform: scale(1) translateY(0);
	}
}

@keyframes motionAquaSurge {
	0% {
		transform: translate(0, 0) rotate(0deg);
	}
	30% {
		transform: translate(16px, calc(var(--atk-dir, -1) * 22px)) rotate(6deg);
	}
	60% {
		transform: translate(-8px, calc(var(--atk-dir, -1) * 58px)) scale(1.12) rotate(-5deg);
	}
	100% {
		transform: translate(0, 0) rotate(0deg);
	}
}

@keyframes motionBladeSpin {
	0% {
		transform: rotate(0deg) scale(1);
	}
	30% {
		transform: translateY(calc(var(--atk-dir, -1) * 20px)) rotate(-16deg) scale(1.06);
	}
	60% {
		transform: translateY(calc(var(--atk-dir, -1) * 60px)) rotate(18deg) scale(1.15);
	}
	100% {
		transform: rotate(0deg) scale(1);
	}
}

@keyframes motionHeavySlam {
	0% {
		transform: translateY(0) scale(1);
	}
	35% {
		transform: translateY(-34px) scale(1.22);
	}
	62% {
		transform: translateY(calc(var(--atk-dir, -1) * 66px)) scale(1.14);
	}
	100% {
		transform: translateY(0) scale(1);
	}
}

@keyframes defenderHitRecoil {
	0%,
	100% {
		transform: translate(0, 0) rotate(0deg);
	}
	18% {
		transform: translate(-12px, -6px) rotate(-6deg) scale(0.94);
	}
	36% {
		transform: translate(13px, 6px) rotate(6deg) scale(0.95);
	}
	56% {
		transform: translate(-9px, 3px) rotate(-4deg);
	}
	78% {
		transform: translate(7px, -2px) rotate(3deg);
	}
}

@keyframes buffPulse {
	0% {
		transform: scale(0.92);
	}
	50% {
		transform: scale(1.06);
	}
	100% {
		transform: scale(1);
	}
}
```

#### C-2. `src/lib/components/battle/BattleVfxStage.svelte`
```svelte
<script lang="ts">
	import HoloCard from '../HoloCard.svelte';
	import type { PlayerId } from '#lib/domain/battle-engine';
	import { OFFICIAL_CARD_BACK_URL } from '#lib/domain/booster-pack-catalog';
	import type { TacticalCard } from '#lib/domain/tactical-catalog';
	import {
		getCardVfxDurationMs,
		getElementVfx,
		resolveStadiumTheme,
		type AttackMotionVfxEvent,
		type CardPlayVfxEvent
	} from './battle-vfx';

	interface Props {
		cardVfx: CardPlayVfxEvent | null;
		attackVfx: AttackMotionVfxEvent | null;
		viewingPlayerId: PlayerId;
	}

	let { cardVfx, attackVfx, viewingPlayerId }: Props = $props();

	const cardElem = $derived(cardVfx ? getElementVfx(cardVfx.element) : null);
	const cardDurMs = $derived(
		cardVfx
			? (cardVfx.durationMs ?? getCardVfxDurationMs(cardVfx.kind, cardVfx.trapTier))
			: 1350
	);
	const atkElem = $derived(attackVfx ? getElementVfx(attackVfx.element) : null);
	const attackerIsViewer = $derived(attackVfx ? attackVfx.attacker === viewingPlayerId : true);

	const SPARK_DIRS = [0, 45, 90, 135, 180, 225, 270, 315];
</script>

<div class="vfx-stage" aria-live="polite">
	<!-- ========================================================= -->
	<!-- PART A: CARD PLAY VFX BY CARD TYPE                        -->
	<!-- ========================================================= -->
	{#if cardVfx && cardElem}
		{#key cardVfx.id}
			<div
				class="card-play-fx kind-{cardVfx.kind}"
				style="--fx-pri:{cardElem.primary}; --fx-sec:{cardElem.secondary}; --fx-glow:{cardElem.glow}; --fx-dur:{cardDurMs}ms;"
			>
				{#if cardVfx.kind === 'basic-summon'}
					<!-- 1. Poké Ball Throw & Elemental Magic Circle Summon -->
					<div class="summon-pillar"></div>
					<div class="summon-ring r1"></div>
					<div class="summon-ring r2"></div>
					<div class="pokeball-burst">🔴</div>
					<div class="summon-card-pop">
						<div class="summon-card-holo">
							<HoloCard card={cardVfx.card} lod="board" eagerImage={true} />
						</div>
						<div class="fx-caption">
							<span class="fx-tag">{cardElem.icon} {cardElem.koName} 포켓몬 소환!</span>
							<strong>{cardVfx.headline}</strong>
							<small>{cardVfx.subline}</small>
						</div>
					</div>
				{:else if cardVfx.kind === 'evolution'}
					<!-- 2. Rainbow Prism Helix Evolution Pillar -->
					<div class="evo-flash"></div>
					<div class="evo-prism-beam"></div>
					<div class="evo-shockwave w1"></div>
					<div class="evo-shockwave w2"></div>
					<div class="evo-showcase">
						<div class="summon-card-holo">
							<HoloCard card={cardVfx.card} lod="board" eagerImage={true} />
						</div>
						<div class="fx-caption evo">
							<span class="fx-tag">✨ EVOLUTION COMPLETE!</span>
							<strong>{cardVfx.headline}</strong>
							<small>{cardVfx.subline}</small>
						</div>
					</div>
				{:else if cardVfx.kind === 'energy-attach'}
					<!-- 3. Elemental Energy Orbs Converging Vortex -->
					<div class="energy-vortex">
						{#each [0, 60, 120, 180, 240, 300] as deg (deg)}
							<span class="orbit-orb" style="--deg:{deg}deg">{cardElem.icon}</span>
						{/each}
						<div class="energy-core">{cardElem.icon}</div>
					</div>
					<div class="energy-banner">
						<strong>{cardElem.icon} {cardVfx.headline}</strong>
						<span>{cardVfx.subline}</span>
					</div>
				{:else if cardVfx.kind === 'trap-set'}
					<!-- 5. Face-Down Stealth Trap / Ambush Set -->
					<div class="summon-ring r1"></div>
					<div class="summon-card-pop">
						<img src={OFFICIAL_CARD_BACK_URL} alt="뒷면 세트 카드" />
						<div class="fx-caption">
							<span class="fx-tag">🪤 FACE-DOWN SET</span>
							<strong>{cardVfx.headline}</strong>
							<small>{cardVfx.subline}</small>
						</div>
					</div>
				{:else if cardVfx.kind === 'trap-activate'}
					{@const tacMeta = (cardVfx.card as Partial<TacticalCard>).tactical}
					{@const tier = cardVfx.trapTier ?? tacMeta?.trapTier ?? 'normal'}
					{@const triggerTag =
						cardVfx.trapTriggerLabel ??
						(tacMeta?.trapTrigger === 'on-attack'
							? '⚔️ 공격 반응 체인'
							: tacMeta?.trapTrigger === 'on-summon'
								? '🚨 소환 반응 함정'
								: '⚡ 프리체인 발동')}
					<!-- 6. Dedicated 3D Reverse-Holo Flip & Tier-Matched Trap Seal -->
					<div class="trap-holo-scene tier-{tier}">
						<div class="trap-blackout-veil"></div>

						{#if tier === 'ultra'}
							<div class="trap-ultra-pillar"></div>
							<div class="trap-shockwave u1"></div>
							<div class="trap-shockwave u2"></div>
							<svg viewBox="0 0 320 320" class="trap-ultra-arcs" aria-hidden="true">
								<polyline points="40,35 110,120 82,148 158,245" fill="none" stroke="#fef08a" stroke-width="5" stroke-linecap="round" />
								<polyline points="282,42 208,124 238,152 166,248" fill="none" stroke="#f472b6" stroke-width="4.5" stroke-linecap="round" />
							</svg>
						{:else if tier === 'rare'}
							<div class="trap-shockwave r1"></div>
							<div class="trap-shockwave r2"></div>
							{#each SPARK_DIRS as deg (deg)}
								<span class="trap-prism-shard" style="--sdeg:{deg}deg">◆</span>
							{/each}
						{:else}
							<div class="trap-shockwave n1"></div>
						{/if}

						<!-- 육각 홀로 봉인 마법진 -->
						<svg viewBox="0 0 260 260" class="trap-hex-sigil" aria-hidden="true">
							<polygon
								points="130,12 232,71 232,189 130,248 28,189 28,71"
								fill="none"
								stroke="currentColor"
								stroke-width="2.6"
							/>
							<polygon
								points="130,34 213,82 213,178 130,226 47,178 47,82"
								fill="none"
								stroke="currentColor"
								stroke-width="1.5"
								stroke-dasharray="8 6"
							/>
							<circle cx="130" cy="130" r="78" fill="none" stroke="currentColor" stroke-width="1.6" />
						</svg>

						<div class="trap-center-showcase">
							<!-- 뒷면(0°→88°) → 앞면 HoloCard(-88°→0°) 무간섭 3D 리버스 홀로 플립 -->
							<div class="trap-3d-card">
								<div class="trap-flip-back">
									<img class="trap-back-img" src={OFFICIAL_CARD_BACK_URL} alt="" />
								</div>
								<div class="trap-flip-front">
									<HoloCard card={cardVfx.card} lod="hand" eagerImage={true} />
									<div class="trap-foil-glare"></div>
								</div>
							</div>

							<div class="trap-holo-plate">
								<div class="trap-tier-row">
									<span class="trap-tier-badge">
										{#if tier === 'ultra'}
											👑 ACE ULTRA HOLO TRAP
										{:else if tier === 'rare'}
											💎 RARE PRISM TRAP
										{:else}
											🪤 NORMAL HOLO TRAP
										{/if}
									</span>
									<span class="trap-trig-chip">{triggerTag}</span>
								</div>
								<strong>{cardVfx.headline}</strong>
								<p>{cardVfx.subline}</p>
							</div>
						</div>
					</div>
				{:else if cardVfx.kind === 'field-deploy'}
					{@const tacMeta = (cardVfx.card as Partial<TacticalCard>).tactical}
					{@const fieldSpec = resolveStadiumTheme(
						cardVfx.stadiumTheme ?? tacMeta?.stadiumTheme ?? 'auto',
						cardVfx.element
					)}
					<!-- 7. Domain Expansion Holo Wave & 5-Element Stadium Altar -->
					<div
						class="field-deploy-scene theme-{fieldSpec.id}"
						style="--fd-rune:{fieldSpec.runeColor}; --fd-grid:{fieldSpec.gridColor}; --fd-glow:{fieldSpec.floorGlow};"
					>
						<div class="field-domain-wash"></div>
						<div class="field-holo-matrix"></div>
						<div class="field-domain-ring d1"></div>
						<div class="field-domain-ring d2"></div>

						<!-- 5대 필드 테마별 고유 홀로 시그니처 레이어 -->
						{#if fieldSpec.id === 'volcano'}
							<div class="field-sig volcano-heat"></div>
						{:else if fieldSpec.id === 'abyss-colosseum'}
							<div class="field-sig abyss-caustics"></div>
						{:else if fieldSpec.id === 'cyber-thunder'}
							<div class="field-sig cyber-scan"></div>
						{:else if fieldSpec.id === 'astral-shrine'}
							<div class="field-sig astral-lens"></div>
						{:else}
							<div class="field-sig emerald-rays"></div>
						{/if}

						{#each SPARK_DIRS as deg, pIdx (deg)}
							<span class="field-rune-mote" style="--sdeg:{deg}deg">
								{fieldSpec.particles[pIdx % fieldSpec.particles.length]}
							</span>
						{/each}

						<div class="field-altar-rig">
							<div class="field-altar-pedestal"></div>
							<div class="field-altar-card">
								<HoloCard card={cardVfx.card} lod="hand" eagerImage={true} />
								<div class="field-card-scan"></div>
							</div>
							<div class="field-holo-readout">
								<span class="field-badge">🏟️ HOLOGRAM FIELD EXPANSION · {fieldSpec.badge}</span>
								<strong>{cardVfx.headline}</strong>
								<p>{cardVfx.subline}</p>
							</div>
						</div>
					</div>
				{:else if cardVfx.kind === 'trainer-cutin'}
					{@const tacMeta = (cardVfx.card as Partial<TacticalCard>).tactical}
					<!-- 4. Diagonal Speedline Supporter / Trap / Field Cut-in Banner -->
					<div class="trainer-slash-bar">
						<div class="speed-lines"></div>
						<div class="cutin-card-holo">
							<HoloCard card={cardVfx.card} lod="board" eagerImage={true} />
						</div>
						<div class="cutin-copy">
							<span class="cutin-badge">
								{#if tacMeta?.kind === 'trap'}
									{tacMeta.trapTier === 'ultra' ? '👑 ULTRA TRAP ACTIVATE!' : '🪤 TRAP CARD ACTIVATE!'}
								{:else if tacMeta?.kind === 'field'}
									🏟️ FIELD SPELL DEPLOY!
								{:else}
									🃏 SUPPORTER ACTIVATE
								{/if}
							</span>
							<strong>{cardVfx.headline}</strong>
							<p>{cardVfx.subline}</p>
						</div>
					</div>
				{/if}
			</div>
		{/key}
	{/if}

	<!-- ========================================================= -->
	<!-- PART B: ELEMENTAL ATTACK PROJECTILE & IMPACT CINEMATICS   -->
	<!-- ========================================================= -->
	{#if attackVfx && atkElem}
		{#key attackVfx.id}
			<div
				class="attack-fx style-{atkElem.attackStyle} phase-{attackVfx.phase}"
				class:from-viewer={attackerIsViewer}
				class:from-opponent={!attackerIsViewer}
				style="--atk-pri:{atkElem.primary}; --atk-sec:{atkElem.secondary}; --atk-glow:{atkElem.glow};"
			>
				<!-- Attack Name Callout Ribbon -->
				<div class="skill-callout">
					<span class="elem-chip">{atkElem.icon} {atkElem.koName} 기술</span>
					<strong>{attackVfx.attackerName} — 「{attackVfx.attackName}」!</strong>
				</div>

				<!-- 3D Coin Toss Rack (Multi-Coin / Single Coin Flip) -->
				{#if attackVfx.coinResults && attackVfx.coinResults.length > 0}
					<div class="coin-toss-rack">
						{#each attackVfx.coinResults as isHeads, cIdx (cIdx)}
							<div
								class="coin-3d"
								class:heads={isHeads}
								class:tails={!isHeads}
								style="--c-delay: {cIdx * 85}ms"
							>
								<div class="coin-inner">
									<div class="coin-face front">
										<span class="coin-emblem">⚡</span>
										<small>HEADS</small>
									</div>
									<div class="coin-face back">
										<span class="coin-emblem">🌑</span>
										<small>TAILS</small>
									</div>
								</div>
							</div>
						{/each}
					</div>
				{/if}

				<!-- Element-Specific Projectile / Slash / Bolt (투사체만 phase마다 재생, 코인·기술명은 유지) -->
				{#key attackVfx.phase}
				<div class="target-zone">
					{#if atkElem.attackStyle === 'fire-eruption'}
						<div class="fire-stream"></div>
						<div class="burst-ring r1"></div>
						<div class="burst-ring r2"></div>
						{#each SPARK_DIRS as deg (deg)}
							<span class="radial-spark" style="--sdeg:{deg}deg">🔥</span>
						{/each}
					{:else if atkElem.attackStyle === 'thunder-strike'}
						<svg viewBox="0 0 220 280" class="lightning-svg">
							<polyline
								points="115,0 78,92 128,98 66,190 120,194 85,275"
								fill="none"
								stroke="#fef08a"
								stroke-width="8"
								stroke-linecap="round"
								stroke-linejoin="round"
							/>
							<polyline
								points="145,15 112,88 152,112 98,225"
								fill="none"
								stroke="#38bdf8"
								stroke-width="4"
							/>
						</svg>
						<div class="burst-ring electric"></div>
						{#each SPARK_DIRS as deg (deg)}
							<span class="radial-spark" style="--sdeg:{deg}deg">⚡</span>
						{/each}
					{:else if atkElem.attackStyle === 'psychic-nova'}
						<div class="psy-blackhole"></div>
						<div class="psy-orbit o1"></div>
						<div class="psy-orbit o2"></div>
						{#each SPARK_DIRS as deg (deg)}
							<span class="radial-spark" style="--sdeg:{deg}deg">🔮</span>
						{/each}
					{:else if atkElem.attackStyle === 'hydro-vortex'}
						<div class="hydro-beam"></div>
						<div class="burst-ring aqua"></div>
						{#each SPARK_DIRS as deg (deg)}
							<span class="radial-spark" style="--sdeg:{deg}deg">💧</span>
						{/each}
					{:else if atkElem.attackStyle === 'leaf-tempest'}
						<svg viewBox="0 0 220 220" class="slash-svg">
							<path d="M24,190 Q110,95 196,28" stroke="#4ade80" stroke-width="9" fill="none" stroke-linecap="round" />
							<path d="M28,34 Q110,115 194,192" stroke="#a7f3d0" stroke-width="7" fill="none" stroke-linecap="round" />
						</svg>
						{#each SPARK_DIRS as deg (deg)}
							<span class="radial-spark" style="--sdeg:{deg}deg">🍃</span>
						{/each}
					{:else if atkElem.attackStyle === 'meteor-impact'}
						<div class="fist-crater">🥊</div>
						<div class="burst-ring heavy"></div>
						{#each SPARK_DIRS as deg (deg)}
							<span class="radial-spark" style="--sdeg:{deg}deg">💥</span>
						{/each}
					{:else if atkElem.attackStyle === 'shadow-claw'}
						<svg viewBox="0 0 220 220" class="slash-svg">
							<line x1="35" y1="30" x2="185" y2="180" stroke="#818cf8" stroke-width="8" stroke-linecap="round" />
							<line x1="65" y1="20" x2="205" y2="160" stroke="#c084fc" stroke-width="7" stroke-linecap="round" />
							<line x1="15" y1="55" x2="160" y2="200" stroke="#6366f1" stroke-width="8" stroke-linecap="round" />
						</svg>
					{:else}
						<svg viewBox="0 0 220 220" class="slash-svg">
							<line x1="20" y1="110" x2="200" y2="110" stroke="#f8fafc" stroke-width="8" stroke-linecap="round" />
							<line x1="110" y1="20" x2="110" y2="200" stroke="#94a3b8" stroke-width="6" stroke-linecap="round" />
						</svg>
						<div class="burst-ring"></div>
					{/if}

					<!-- Giant 3D Floating Damage Number on Impact -->
					{#if attackVfx.phase === 'impact'}
						<div
							class="damage-pop"
							class:crit={attackVfx.hitWeakness}
							class:ko={attackVfx.isKo}
							class:miss={attackVfx.damage === 0}
						>
							{#if attackVfx.hitWeakness}
								<span class="crit-tag">⚡ WEAKNESS +20 CRITICAL!</span>
							{/if}
							<strong>{attackVfx.damage > 0 ? `-${attackVfx.damage}` : 'MISS!'}</strong>
							{#if attackVfx.effectBadges && attackVfx.effectBadges.length > 0}
								<div class="effect-badges-row">
									{#each attackVfx.effectBadges as eb, bIdx (bIdx)}
										<span class="fx-callout-chip">{eb}</span>
									{/each}
								</div>
							{/if}
							{#if attackVfx.isKo}
								<span class="ko-tag">💥 K.O. FINISH!</span>
							{/if}
						</div>
					{/if}
				</div>
				{/key}
			</div>
		{/key}
	{/if}
</div>

<style>
	.vfx-stage {
		position: absolute;
		inset: 0;
		pointer-events: none;
		z-index: 25;
		overflow: hidden;
	}

	/* ---------------- CARD PLAY VFX ---------------- */
	.card-play-fx {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		animation: fxFadeOut var(--fx-dur, 1350ms) ease forwards;
	}

	.summon-pillar {
		position: absolute;
		width: 150px;
		height: 100%;
		background: linear-gradient(180deg, transparent, var(--fx-glow), transparent);
		filter: blur(12px);
		animation: pillarBeam 0.85s ease-out forwards;
	}
	.summon-ring {
		position: absolute;
		width: 190px;
		height: 190px;
		border-radius: 50%;
		border: 3px dashed var(--fx-pri);
		box-shadow: 0 0 28px var(--fx-glow);
		animation: ringExpand 0.9s cubic-bezier(0.16, 1, 0.3, 1) forwards;
	}
	.summon-ring.r2 {
		width: 130px;
		height: 130px;
		border-style: solid;
		border-color: var(--fx-sec);
	}
	.pokeball-burst {
		position: absolute;
		font-size: 2.6rem;
		animation: ballPop 0.48s ease-out forwards;
	}
	.summon-card-pop,
	.evo-showcase {
		display: flex;
		align-items: center;
		gap: 0.85rem;
		padding: 0.7rem 1.1rem;
		border-radius: 18px;
		background: rgba(9, 13, 28, 0.9);
		border: 2px solid var(--fx-pri);
		box-shadow: 0 18px 45px rgba(0, 0, 0, 0.72), 0 0 32px var(--fx-glow);
		animation: cardZoomIn 0.45s cubic-bezier(0.22, 1, 0.36, 1);
	}
	.summon-card-pop img {
		width: 68px;
		border-radius: 8px;
		box-shadow: 0 0 18px var(--fx-glow);
	}
	.summon-card-holo {
		width: 72px;
		flex-shrink: 0;
		filter: drop-shadow(0 0 18px var(--fx-glow));
	}
	.fx-caption {
		display: flex;
		flex-direction: column;
		gap: 0.16rem;
	}
	.fx-tag {
		font-size: 0.7rem;
		font-weight: 900;
		letter-spacing: 0.06em;
		color: var(--fx-pri);
	}
	.fx-caption strong {
		font-size: 1rem;
		color: #fff;
	}
	.fx-caption small {
		font-size: 0.75rem;
		color: #cbd5e1;
	}

	/* Evolution Rainbow Prism */
	.evo-flash {
		position: absolute;
		inset: 0;
		background: radial-gradient(circle, rgba(255, 255, 255, 0.55), transparent 65%);
		animation: flashQuick 0.55s ease-out forwards;
	}
	.evo-prism-beam {
		position: absolute;
		width: 190px;
		height: 100%;
		background: linear-gradient(
			180deg,
			rgba(56, 189, 248, 0.45),
			rgba(236, 72, 153, 0.55),
			rgba(250, 204, 21, 0.5)
		);
		filter: blur(18px);
	}
	.evo-shockwave {
		position: absolute;
		width: 220px;
		height: 220px;
		border-radius: 50%;
		border: 4px solid #facc15;
		box-shadow: 0 0 35px #ec4899;
		animation: ringExpand 1s ease-out forwards;
	}
	.evo-shockwave.w2 {
		animation-delay: 0.12s;
		border-color: #38bdf8;
	}
	.fx-caption.evo .fx-tag {
		background: linear-gradient(90deg, #fde047, #f472b6, #38bdf8);
		-webkit-background-clip: text;
		background-clip: text;
		color: transparent;
	}

	/* Energy Convergence Vortex */
	.energy-vortex {
		position: relative;
		width: 170px;
		height: 170px;
		display: grid;
		place-items: center;
	}
	.orbit-orb {
		position: absolute;
		font-size: 1.55rem;
		filter: drop-shadow(0 0 10px var(--fx-pri));
		animation: orbConverge 0.72s cubic-bezier(0.2, 0.9, 0.3, 1) forwards;
	}
	.energy-core {
		font-size: 2.5rem;
		filter: drop-shadow(0 0 22px var(--fx-pri));
		animation: corePulse 0.75s ease-out;
	}
	.energy-banner {
		position: absolute;
		bottom: 24%;
		padding: 0.42rem 0.95rem;
		border-radius: 999px;
		background: rgba(9, 13, 28, 0.9);
		border: 1px solid var(--fx-pri);
		box-shadow: 0 0 22px var(--fx-glow);
		display: flex;
		gap: 0.5rem;
		align-items: center;
		font-size: 0.8rem;
	}
	.energy-banner strong {
		color: var(--fx-pri);
	}

	/* Trainer Diagonal Cut-In */
	.trainer-slash-bar {
		width: min(560px, 94%);
		display: flex;
		align-items: center;
		gap: 0.9rem;
		padding: 0.75rem 1.15rem;
		background: linear-gradient(105deg, rgba(15, 23, 42, 0.96) 20%, rgba(30, 41, 59, 0.92) 70%, var(--fx-glow));
		border-top: 2px solid var(--fx-pri);
		border-bottom: 2px solid var(--fx-pri);
		transform: skewX(-8deg);
		box-shadow: 0 18px 44px rgba(0, 0, 0, 0.75), 0 0 30px var(--fx-glow);
		animation: slashIn 0.38s cubic-bezier(0.16, 1, 0.3, 1);
	}
	.cutin-card-holo {
		width: 72px;
		flex-shrink: 0;
		transform: skewX(8deg);
		filter: drop-shadow(0 0 16px var(--fx-glow));
	}
	.cutin-copy {
		transform: skewX(8deg);
	}
	.cutin-badge {
		font-size: 0.68rem;
		font-weight: 900;
		letter-spacing: 0.08em;
		color: var(--fx-pri);
	}
	.cutin-copy strong {
		display: block;
		font-size: 1.02rem;
		color: #fff;
		margin: 0.1rem 0;
	}
	.cutin-copy p {
		margin: 0;
		font-size: 0.76rem;
		color: #e2e8f0;
	}

	/* ---------------- ATTACK PROJECTILE & IMPACT ---------------- */
	.attack-fx {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
	}

	.skill-callout {
		position: absolute;
		top: 8%;
		display: flex;
		align-items: center;
		gap: 0.55rem;
		padding: 0.42rem 1rem;
		border-radius: 999px;
		background: rgba(8, 12, 24, 0.92);
		border: 1.5px solid var(--atk-pri);
		box-shadow: 0 8px 26px rgba(0, 0, 0, 0.68), 0 0 24px var(--atk-glow);
		z-index: 4;
		animation: cardZoomIn 0.25s ease-out;
	}
	.elem-chip {
		padding: 0.14rem 0.5rem;
		border-radius: 999px;
		background: var(--atk-pri);
		color: #090d16;
		font-size: 0.7rem;
		font-weight: 900;
	}
	.skill-callout strong {
		font-size: 0.86rem;
		color: #fff;
	}

	.target-zone {
		position: absolute;
		width: 240px;
		height: 240px;
		display: grid;
		place-items: center;
	}
	/* Viewer attacks UP toward opponent; Opponent attacks DOWN toward viewer */
	.attack-fx.from-viewer .target-zone {
		top: 16%;
	}
	.attack-fx.from-opponent .target-zone {
		bottom: 16%;
	}

	.fire-stream {
		width: 96px;
		height: 230px;
		border-radius: 999px;
		background: radial-gradient(circle, #fef08a 10%, #f97316 52%, rgba(239, 68, 68, 0) 76%);
		filter: blur(4px);
		animation: streamBlast 0.55s ease-out forwards;
	}
	.hydro-beam {
		width: 82px;
		height: 230px;
		border-radius: 999px;
		background: radial-gradient(circle, #e0f2fe 14%, #38bdf8 52%, rgba(37, 99, 235, 0) 76%);
		animation: streamBlast 0.55s ease-out forwards;
	}
	.lightning-svg {
		width: 210px;
		height: 250px;
		filter: drop-shadow(0 0 18px #facc15) drop-shadow(0 0 32px #38bdf8);
		animation: boltFlicker 0.45s steps(2, end) infinite;
	}
	.slash-svg {
		width: 210px;
		height: 210px;
		filter: drop-shadow(0 0 16px var(--atk-pri));
		animation: slashCut 0.42s cubic-bezier(0.16, 1, 0.3, 1) forwards;
	}
	.psy-blackhole {
		width: 110px;
		height: 110px;
		border-radius: 50%;
		background: radial-gradient(circle, #090314 34%, #a855f7 68%, transparent 76%);
		box-shadow: 0 0 38px #c084fc;
		animation: corePulse 0.6s ease-in-out infinite alternate;
	}
	.psy-orbit {
		position: absolute;
		width: 185px;
		height: 82px;
		border-radius: 50%;
		border: 3px solid #ec4899;
		transform: rotate(28deg);
		animation: spinCwFast 0.9s linear infinite;
	}
	.psy-orbit.o2 {
		border-color: #38bdf8;
		transform: rotate(-34deg);
	}
	.fist-crater {
		font-size: 4.2rem;
		filter: drop-shadow(0 0 24px #fb923c);
		animation: cardZoomIn 0.32s cubic-bezier(0.18, 1.4, 0.4, 1);
	}

	.burst-ring {
		position: absolute;
		width: 180px;
		height: 180px;
		border-radius: 50%;
		border: 4px solid var(--atk-pri);
		box-shadow: 0 0 30px var(--atk-glow);
		animation: ringExpand 0.62s ease-out forwards;
	}
	.burst-ring.r2 {
		width: 120px;
		height: 120px;
		border-color: #fef08a;
		animation-delay: 0.08s;
	}

	.radial-spark {
		position: absolute;
		font-size: 1.25rem;
		animation: sparkFly 0.62s ease-out forwards;
	}

	.damage-pop {
		position: absolute;
		z-index: 6;
		display: flex;
		flex-direction: column;
		align-items: center;
		animation: dmgPopUp 0.78s cubic-bezier(0.18, 1.25, 0.32, 1) forwards;
	}
	.damage-pop strong {
		font-size: 3.1rem;
		font-weight: 950;
		line-height: 1;
		color: #fff;
		text-shadow:
			0 4px 0 #7f1d1d,
			0 0 26px var(--atk-pri),
			0 10px 28px rgba(0, 0, 0, 0.85);
	}
	.damage-pop.crit strong {
		font-size: 3.6rem;
		color: #fef08a;
		text-shadow:
			0 4px 0 #b45309,
			0 0 34px #facc15;
	}
	.damage-pop.miss strong {
		font-size: 2.4rem;
		color: #cbd5e1;
		text-shadow: 0 3px 0 #1e293b, 0 0 18px rgba(148, 163, 184, 0.7);
	}
	.effect-badges-row {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.3rem;
		margin-top: 0.28rem;
		max-width: 280px;
	}
	.fx-callout-chip {
		padding: 0.14rem 0.52rem;
		border-radius: 999px;
		font-size: 0.68rem;
		font-weight: 900;
		background: rgba(15, 23, 42, 0.92);
		border: 1px solid var(--atk-pri);
		color: #fef08a;
		box-shadow: 0 4px 14px rgba(0, 0, 0, 0.65), 0 0 14px var(--atk-glow);
		white-space: nowrap;
	}
	.coin-toss-rack {
		position: absolute;
		top: 15.5%;
		z-index: 8;
		display: flex;
		gap: 0.65rem;
		perspective: 700px;
	}
	.coin-3d {
		width: 58px;
		height: 58px;
		perspective: 700px;
	}
	.coin-inner {
		position: relative;
		width: 100%;
		height: 100%;
		transform-style: preserve-3d;
	}
	.coin-3d.heads .coin-inner {
		animation: coinSpinHeads 0.62s cubic-bezier(0.2, 0.85, 0.3, 1.1) var(--c-delay, 0ms) both;
	}
	.coin-3d.tails .coin-inner {
		animation: coinSpinTails 0.62s cubic-bezier(0.2, 0.85, 0.3, 1.1) var(--c-delay, 0ms) both;
	}
	.coin-face {
		position: absolute;
		inset: 0;
		border-radius: 50%;
		backface-visibility: hidden;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		font-weight: 900;
	}
	.coin-face.front {
		background: radial-gradient(circle at 30% 28%, #fef9c3, #facc15 48%, #b45309 95%);
		border: 3px solid #fef08a;
		color: #451a03;
		box-shadow: 0 0 24px rgba(250, 204, 21, 0.85), inset 0 2px 6px rgba(255, 255, 255, 0.7);
	}
	.coin-face.back {
		transform: rotateY(180deg);
		background: radial-gradient(circle at 30% 28%, #e2e8f0, #64748b 52%, #0f172a 96%);
		border: 3px solid #94a3b8;
		color: #f8fafc;
		box-shadow: 0 0 18px rgba(148, 163, 184, 0.55);
	}
	.coin-emblem {
		font-size: 1.25rem;
		line-height: 1;
	}
	.coin-face small {
		font-size: 0.5rem;
		letter-spacing: 0.05em;
		margin-top: 1px;
	}
	@keyframes coinSpinHeads {
		0% {
			transform: translateY(28px) scale(0.45) rotateY(0deg);
			opacity: 0;
		}
		30% {
			opacity: 1;
		}
		100% {
			transform: translateY(0) scale(1) rotateY(1080deg);
			opacity: 1;
		}
	}
	@keyframes coinSpinTails {
		0% {
			transform: translateY(28px) scale(0.45) rotateY(0deg);
			opacity: 0;
		}
		30% {
			opacity: 1;
		}
		100% {
			transform: translateY(0) scale(1) rotateY(1260deg);
			opacity: 1;
		}
	}
	.crit-tag,
	.ko-tag {
		padding: 0.16rem 0.55rem;
		border-radius: 999px;
		font-size: 0.7rem;
		font-weight: 900;
		background: #facc15;
		color: #0f172a;
		margin-bottom: 0.15rem;
	}
	.ko-tag {
		background: #ef4444;
		color: #fff;
		margin-top: 0.2rem;
	}

	@keyframes fxFadeOut {
		0%,
		74% {
			opacity: 1;
		}
		100% {
			opacity: 0;
		}
	}
	@keyframes pillarBeam {
		0% {
			transform: scaleX(0.1);
			opacity: 0;
		}
		35% {
			transform: scaleX(1.15);
			opacity: 1;
		}
		100% {
			transform: scaleX(0.4);
			opacity: 0;
		}
	}
	@keyframes ringExpand {
		0% {
			transform: scale(0.25);
			opacity: 1;
		}
		100% {
			transform: scale(1.55);
			opacity: 0;
		}
	}
	@keyframes ballPop {
		0% {
			transform: scale(0.4) rotate(-90deg);
			opacity: 1;
		}
		70% {
			transform: scale(1.6) rotate(20deg);
			opacity: 1;
		}
		100% {
			transform: scale(2.3);
			opacity: 0;
		}
	}
	@keyframes cardZoomIn {
		from {
			transform: scale(0.72) translateY(16px);
			opacity: 0;
		}
		to {
			transform: scale(1) translateY(0);
			opacity: 1;
		}
	}
	@keyframes flashQuick {
		from {
			opacity: 0.9;
		}
		to {
			opacity: 0;
		}
	}
	@keyframes orbConverge {
		0% {
			transform: rotate(var(--deg)) translateY(-86px) scale(1.2);
			opacity: 1;
		}
		100% {
			transform: rotate(calc(var(--deg) + 140deg)) translateY(0) scale(0.3);
			opacity: 0;
		}
	}
	@keyframes corePulse {
		from {
			transform: scale(0.75);
		}
		to {
			transform: scale(1.2);
		}
	}
	@keyframes slashIn {
		from {
			transform: skewX(-8deg) translateX(-90px);
			opacity: 0;
		}
		to {
			transform: skewX(-8deg) translateX(0);
			opacity: 1;
		}
	}
	@keyframes streamBlast {
		0% {
			transform: scaleY(0.2) scaleX(0.5);
			opacity: 0.95;
		}
		60% {
			transform: scaleY(1.15) scaleX(1.2);
			opacity: 1;
		}
		100% {
			transform: scaleY(1.3) scaleX(0.4);
			opacity: 0;
		}
	}
	@keyframes boltFlicker {
		0% {
			opacity: 1;
			transform: scaleX(1);
		}
		50% {
			opacity: 0.55;
			transform: scaleX(-0.96);
		}
		100% {
			opacity: 1;
		}
	}
	@keyframes slashCut {
		0% {
			transform: scale(0.4) rotate(-18deg);
			opacity: 0;
		}
		45% {
			transform: scale(1.12) rotate(0deg);
			opacity: 1;
		}
		100% {
			transform: scale(1.25);
			opacity: 0.15;
		}
	}
	@keyframes spinCwFast {
		to {
			transform: rotate(388deg);
		}
	}
	@keyframes sparkFly {
		0% {
			transform: rotate(var(--sdeg)) translateY(0) scale(0.6);
			opacity: 1;
		}
		100% {
			transform: rotate(var(--sdeg)) translateY(-108px) scale(1.2);
			opacity: 0;
		}
	}
	@keyframes dmgPopUp {
		0% {
			transform: scale(0.45) translateY(20px);
			opacity: 0;
		}
		45% {
			transform: scale(1.18) translateY(-10px);
			opacity: 1;
		}
		100% {
			transform: scale(1) translateY(-22px);
			opacity: 0.96;
		}
	}

	/* ---------------- 6. TRAP ACTIVATE 3D HOLO FLIP ---------------- */
	.trap-holo-scene {
		--trap-pri: #d946ef;
		--trap-sec: #a855f7;
		--trap-glow: rgba(217, 70, 239, 0.72);
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
	}
	.trap-holo-scene.tier-rare {
		--trap-pri: #38bdf8;
		--trap-sec: #c084fc;
		--trap-glow: rgba(56, 189, 248, 0.8);
	}
	.trap-holo-scene.tier-ultra {
		--trap-pri: #fde047;
		--trap-sec: #ec4899;
		--trap-glow: rgba(250, 204, 21, 0.88);
		animation: trapUltraShake 0.42s ease-out 0.24s;
	}

	.trap-blackout-veil {
		position: absolute;
		inset: 0;
		background: radial-gradient(circle at 50% 50%, rgba(88, 28, 135, 0.28), rgba(6, 9, 22, 0.62));
	}
	.tier-ultra .trap-blackout-veil {
		background: radial-gradient(circle at 50% 50%, rgba(161, 98, 7, 0.34), rgba(3, 5, 14, 0.84));
	}

	.trap-hex-sigil {
		position: absolute;
		width: min(330px, 76vw);
		height: min(330px, 76vw);
		color: var(--trap-pri);
		filter: drop-shadow(0 0 18px var(--trap-glow));
		opacity: 0.86;
		animation: trapSigilSpin 3.6s linear infinite, trapSigilPop 0.55s cubic-bezier(0.16, 1, 0.3, 1);
	}

	.trap-shockwave {
		position: absolute;
		width: 220px;
		height: 220px;
		border-radius: 50%;
		border: 3.5px solid var(--trap-pri);
		box-shadow: 0 0 34px var(--trap-glow), inset 0 0 22px var(--trap-glow);
		animation: ringExpand 0.95s cubic-bezier(0.16, 1, 0.3, 1) 0.2s both;
	}
	.trap-shockwave.r2,
	.trap-shockwave.u2 {
		width: 280px;
		height: 280px;
		border-color: var(--trap-sec);
		animation-delay: 0.32s;
	}

	.trap-ultra-pillar {
		position: absolute;
		width: 210px;
		height: 100%;
		background: linear-gradient(
			90deg,
			transparent,
			rgba(253, 224, 71, 0.25) 20%,
			rgba(255, 255, 255, 0.82) 50%,
			rgba(236, 72, 153, 0.32) 80%,
			transparent
		);
		filter: blur(8px);
		animation: pillarBeam 1.25s ease-out forwards;
	}
	.trap-ultra-arcs {
		position: absolute;
		width: 320px;
		height: 320px;
		filter: drop-shadow(0 0 16px #fde047);
		animation: boltFlicker 0.35s steps(2, end) infinite;
	}
	.trap-prism-shard {
		position: absolute;
		font-size: 1.35rem;
		color: #bae6fd;
		text-shadow: 0 0 14px #38bdf8, 0 0 24px #e879f9;
		animation: sparkFly 0.88s cubic-bezier(0.16, 1, 0.3, 1) 0.22s both;
	}

	.trap-center-showcase {
		position: relative;
		z-index: 3;
		display: flex;
		align-items: center;
		gap: 1.05rem;
		max-width: min(610px, 94%);
		padding: 0.75rem 1.15rem;
		border-radius: 20px;
		background: linear-gradient(135deg, rgba(10, 14, 30, 0.92), rgba(24, 16, 48, 0.88));
		border: 2px solid var(--trap-pri);
		box-shadow:
			0 22px 54px rgba(0, 0, 0, 0.82),
			0 0 38px var(--trap-glow),
			inset 0 0 24px rgba(255, 255, 255, 0.08);
	}

	.trap-3d-card {
		position: relative;
		width: 104px;
		flex-shrink: 0;
	}
	.trap-flip-back {
		position: absolute;
		inset: 0;
		z-index: 2;
		border-radius: 8px;
		overflow: hidden;
		box-shadow: 0 0 22px var(--trap-glow);
		animation: trapBackSpinOut 0.24s ease-in forwards;
	}
	.trap-back-img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}
	.trap-flip-front {
		position: relative;
		width: 104px;
		border-radius: 8px;
		overflow: hidden;
		box-shadow: 0 14px 32px rgba(0, 0, 0, 0.72), 0 0 26px var(--trap-glow);
		animation: trapFrontSpinIn 0.52s cubic-bezier(0.18, 1, 0.3, 1) 0.22s both;
	}
	.trap-foil-glare {
		position: absolute;
		inset: -30%;
		background: linear-gradient(
			118deg,
			transparent 28%,
			rgba(56, 189, 248, 0.52) 44%,
			rgba(255, 255, 255, 0.92) 50%,
			rgba(244, 114, 182, 0.58) 56%,
			transparent 72%
		);
		mix-blend-mode: screen;
		animation: trapFoilSweep 0.9s ease-out 0.34s both;
	}

	.trap-holo-plate {
		display: flex;
		flex-direction: column;
		gap: 0.26rem;
		min-width: 0;
	}
	.trap-tier-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
	}
	.trap-tier-badge {
		padding: 0.14rem 0.55rem;
		border-radius: 999px;
		font-size: 0.66rem;
		font-weight: 900;
		letter-spacing: 0.06em;
		background: var(--trap-pri);
		color: #090d16;
		box-shadow: 0 0 14px var(--trap-glow);
	}
	.trap-trig-chip {
		font-size: 0.68rem;
		font-weight: 800;
		color: #e2e8f0;
		background: rgba(255, 255, 255, 0.1);
		padding: 0.12rem 0.48rem;
		border-radius: 999px;
	}
	.trap-holo-plate strong {
		font-size: 1.08rem;
		color: #ffffff;
		text-shadow: 0 0 14px var(--trap-glow);
	}
	.trap-holo-plate p {
		margin: 0;
		font-size: 0.77rem;
		line-height: 1.38;
		color: #e2e8f0;
	}

	/* ---------------- 7. FIELD DEPLOY DOMAIN EXPANSION ---------------- */
	.field-deploy-scene {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		overflow: hidden;
	}
	.field-domain-wash {
		position: absolute;
		inset: -15%;
		border-radius: 50%;
		background: radial-gradient(
			circle at 50% 50%,
			var(--fd-glow) 0%,
			color-mix(in srgb, var(--fd-rune) 26%, transparent) 48%,
			transparent 72%
		);
		animation: fieldDomainSpread 1.15s cubic-bezier(0.16, 1, 0.3, 1) forwards;
	}
	.field-holo-matrix {
		position: absolute;
		inset: 14% -10% -18%;
		transform: perspective(460px) rotateX(62deg);
		background-image:
			linear-gradient(to right, var(--fd-grid) 1.5px, transparent 1.5px),
			linear-gradient(to bottom, var(--fd-grid) 1.5px, transparent 1.5px);
		background-size: 40px 40px;
		-webkit-mask-image: radial-gradient(circle at 50% 45%, #000 35%, transparent 78%);
		mask-image: radial-gradient(circle at 50% 45%, #000 35%, transparent 78%);
		animation: fieldGridBoot 1.25s ease-out forwards;
	}
	.field-domain-ring {
		position: absolute;
		width: 260px;
		height: 260px;
		border-radius: 50%;
		border: 3px solid var(--fd-rune);
		box-shadow: 0 0 36px var(--fd-rune), inset 0 0 24px var(--fd-glow);
		animation: fieldWaveExpand 1.15s cubic-bezier(0.16, 1, 0.3, 1) forwards;
	}
	.field-domain-ring.d2 {
		border-style: dashed;
		animation-delay: 0.16s;
	}

	/* 5대 스타디움 속성 고유 시그니처 */
	.field-sig {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}
	.field-sig.volcano-heat {
		background:
			radial-gradient(ellipse 65% 32% at 50% 85%, rgba(249, 115, 22, 0.46), transparent 72%),
			repeating-radial-gradient(circle at 50% 50%, rgba(251, 146, 60, 0.16) 0 8px, transparent 8px 22px);
		animation: flashQuick 1.4s ease-out forwards;
	}
	.field-sig.abyss-caustics {
		background:
			radial-gradient(ellipse 70% 42% at 50% 50%, rgba(56, 189, 248, 0.34), transparent 74%),
			repeating-radial-gradient(circle at 50% 50%, rgba(186, 230, 253, 0.22) 0 4px, transparent 4px 20px);
		animation: fieldWaveExpand 1.4s ease-out forwards;
	}
	.field-sig.cyber-scan {
		background: repeating-linear-gradient(
			180deg,
			transparent 0 12px,
			rgba(250, 204, 21, 0.18) 12px 14px
		);
		animation: flashQuick 1.3s ease-out forwards;
	}
	.field-sig.astral-lens {
		width: 340px;
		height: 340px;
		margin: auto;
		border-radius: 50%;
		border: 2px solid rgba(232, 121, 249, 0.65);
		box-shadow: 0 0 48px rgba(192, 132, 252, 0.55), inset 0 0 42px rgba(236, 72, 153, 0.4);
		animation: trapSigilSpin 4s linear infinite;
	}
	.field-sig.emerald-rays {
		background: conic-gradient(
			from 0deg at 50% 50%,
			transparent 0deg,
			rgba(74, 222, 128, 0.26) 24deg,
			transparent 52deg,
			rgba(52, 211, 153, 0.24) 132deg,
			transparent 168deg,
			rgba(167, 243, 208, 0.26) 248deg,
			transparent 290deg
		);
		animation: trapSigilSpin 7s linear infinite;
	}

	.field-rune-mote {
		position: absolute;
		font-size: 1.35rem;
		filter: drop-shadow(0 0 12px var(--fd-rune));
		animation: sparkFly 1.1s cubic-bezier(0.16, 1, 0.3, 1) 0.1s both;
	}

	.field-altar-rig {
		position: relative;
		z-index: 4;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.6rem;
		max-width: min(540px, 92%);
	}
	.field-altar-pedestal {
		position: absolute;
		top: 96px;
		width: 210px;
		height: 76px;
		border-radius: 50%;
		border: 2.5px solid var(--fd-rune);
		background: radial-gradient(circle, var(--fd-glow), transparent 72%);
		box-shadow: 0 0 28px var(--fd-rune);
		transform: rotateX(68deg);
	}
	.field-altar-card {
		position: relative;
		width: 98px;
		border-radius: 8px;
		overflow: hidden;
		box-shadow: 0 16px 36px rgba(0, 0, 0, 0.72), 0 0 28px var(--fd-rune);
		animation: fieldAltarLand 0.65s cubic-bezier(0.18, 1, 0.32, 1) both;
	}
	.field-card-scan {
		position: absolute;
		inset: 0;
		background: linear-gradient(
			180deg,
			transparent 20%,
			rgba(255, 255, 255, 0.72) 50%,
			transparent 80%
		);
		mix-blend-mode: screen;
		animation: trapFoilSweep 0.95s ease-out 0.25s both;
	}
	.field-holo-readout {
		text-align: center;
		padding: 0.58rem 1.1rem;
		border-radius: 16px;
		background: rgba(8, 13, 28, 0.9);
		border: 1.5px solid var(--fd-rune);
		box-shadow: 0 14px 36px rgba(0, 0, 0, 0.75), 0 0 26px var(--fd-glow);
	}
	.field-badge {
		display: inline-block;
		font-size: 0.66rem;
		font-weight: 900;
		letter-spacing: 0.06em;
		color: var(--fd-rune);
		margin-bottom: 0.15rem;
	}
	.field-holo-readout strong {
		display: block;
		font-size: 1.04rem;
		color: #fff;
		margin-bottom: 0.14rem;
	}
	.field-holo-readout p {
		margin: 0;
		font-size: 0.75rem;
		color: #dbeafe;
	}

	@keyframes trapBackSpinOut {
		0% {
			transform: perspective(650px) translateY(14px) scale(0.84) rotateY(0deg);
			opacity: 1;
		}
		95% {
			transform: perspective(650px) translateY(0) scale(0.96) rotateY(88deg);
			opacity: 1;
		}
		100% {
			transform: perspective(650px) rotateY(90deg);
			opacity: 0;
		}
	}
	@keyframes trapFrontSpinIn {
		0% {
			transform: perspective(650px) scale(0.96) rotateY(-88deg);
			opacity: 0;
		}
		12% {
			opacity: 1;
		}
		70% {
			transform: perspective(650px) scale(1.06) rotateY(8deg);
			opacity: 1;
		}
		100% {
			transform: perspective(650px) scale(1) rotateY(0deg);
			opacity: 1;
		}
	}
	@keyframes trapFoilSweep {
		0% {
			transform: translateX(-110%) translateY(-40%);
			opacity: 0;
		}
		40% {
			opacity: 1;
		}
		100% {
			transform: translateX(110%) translateY(40%);
			opacity: 0;
		}
	}
	@keyframes trapSigilSpin {
		from {
			transform: rotate(0deg);
		}
		to {
			transform: rotate(360deg);
		}
	}
	@keyframes trapSigilPop {
		from {
			transform: scale(0.35) rotate(-45deg);
			opacity: 0;
		}
		to {
			transform: scale(1) rotate(0deg);
			opacity: 0.86;
		}
	}
	@keyframes trapUltraShake {
		0%,
		100% {
			transform: translate(0, 0);
		}
		20% {
			transform: translate(-7px, 4px);
		}
		40% {
			transform: translate(7px, -5px);
		}
		60% {
			transform: translate(-5px, -3px);
		}
		80% {
			transform: translate(5px, 3px);
		}
	}
	@keyframes fieldDomainSpread {
		0% {
			transform: scale(0.08);
			opacity: 0;
		}
		45% {
			opacity: 1;
		}
		100% {
			transform: scale(1.35);
			opacity: 0.92;
		}
	}
	@keyframes fieldWaveExpand {
		0% {
			transform: scale(0.2);
			opacity: 1;
		}
		100% {
			transform: scale(2.45);
			opacity: 0;
		}
	}
	@keyframes fieldGridBoot {
		0% {
			opacity: 0;
			background-position: 0 40px;
		}
		45% {
			opacity: 0.95;
		}
		100% {
			opacity: 0.65;
			background-position: 0 0;
		}
	}
	@keyframes fieldAltarLand {
		0% {
			transform: perspective(600px) translateY(-54px) rotateX(46deg) scale(0.75);
			opacity: 0;
		}
		65% {
			transform: perspective(600px) translateY(4px) rotateX(14deg) scale(1.04);
			opacity: 1;
		}
		100% {
			transform: perspective(600px) translateY(0) rotateX(18deg) scale(1);
			opacity: 1;
		}
	}

	@media (max-width: 640px) {
		.trap-center-showcase {
			flex-direction: column;
			text-align: center;
			padding: 0.65rem 0.85rem;
			gap: 0.55rem;
		}
		.trap-tier-row {
			justify-content: center;
		}
		.trap-3d-card {
			width: 86px;
		}
	}
</style>
```

#### C-3. 원소 VFX 팔레트 · 스타디움 테마 데이터 원문 (`src/lib/components/battle/battle-vfx.ts`)
```ts
import type { PlayerId } from '#lib/domain/battle-engine';
import type { TcgCard } from '#lib/domain/types';

export type StadiumThemeId =
	| 'auto'
	| 'volcano'
	| 'cyber-thunder'
	| 'astral-shrine'
	| 'emerald-grove'
	| 'abyss-colosseum';

export interface StadiumThemeSpec {
	id: StadiumThemeId;
	label: string;
	badge: string;
	skyTop: string;
	skyMid: string;
	floorGlow: string;
	gridColor: string;
	runeColor: string;
	particles: string[];
}

export const STADIUM_THEMES: Record<Exclude<StadiumThemeId, 'auto'>, StadiumThemeSpec> = {
	volcano: {
		id: 'volcano',
		label: '홍련섬 체육관',
		badge: '🌋 홍련섬 체육관',
		skyTop: '#1c0608',
		skyMid: '#471014',
		floorGlow: 'rgba(249, 115, 22, 0.36)',
		gridColor: 'rgba(251, 146, 60, 0.28)',
		runeColor: '#fb923c',
		particles: ['🔥', '✦', ' ember', '🔸']
	},
	'cyber-thunder': {
		id: 'cyber-thunder',
		label: '갈색시티 체육관',
		badge: '⚡ 갈색시티 체육관',
		skyTop: '#081126',
		skyMid: '#1c2559',
		floorGlow: 'rgba(250, 204, 21, 0.32)',
		gridColor: 'rgba(250, 204, 21, 0.3)',
		runeColor: '#facc15',
		particles: ['⚡', '✦', '⚡', '💠']
	},
	'astral-shrine': {
		id: 'astral-shrine',
		label: '노랑시티 체육관',
		badge: '🔮 노랑시티 체육관',
		skyTop: '#130726',
		skyMid: '#2e1052',
		floorGlow: 'rgba(192, 132, 252, 0.34)',
		gridColor: 'rgba(192, 132, 252, 0.28)',
		runeColor: '#c084fc',
		particles: ['🔮', '✧', '✦', '🪐']
	},
	'emerald-grove': {
		id: 'emerald-grove',
		label: '무지개시티 체육관',
		badge: '🌿 무지개시티 체육관',
		skyTop: '#041c14',
		skyMid: '#0b3b2a',
		floorGlow: 'rgba(52, 211, 153, 0.32)',
		gridColor: 'rgba(74, 222, 128, 0.26)',
		runeColor: '#4ade80',
		particles: ['🍃', '✦', '🌿', '✧']
	},
	'abyss-colosseum': {
		id: 'abyss-colosseum',
		label: '블루시티 체육관',
		badge: '🌊 블루시티 체육관',
		skyTop: '#041428',
		skyMid: '#0c3158',
		floorGlow: 'rgba(56, 189, 248, 0.34)',
		gridColor: 'rgba(56, 189, 248, 0.28)',
		runeColor: '#38bdf8',
		particles: ['💧', '🫧', '✦', '❄️']
	}
};

export function resolveStadiumTheme(
	selected: StadiumThemeId,
	dominantElement?: string
): StadiumThemeSpec {
	if (selected !== 'auto') return STADIUM_THEMES[selected];
	switch (dominantElement) {
		case 'Fire':
		case 'Fighting':
			return STADIUM_THEMES.volcano;
		case 'Lightning':
		case 'Metal':
			return STADIUM_THEMES['cyber-thunder'];
		case 'Psychic':
		case 'Darkness':
			return STADIUM_THEMES['astral-shrine'];
		case 'Grass':
			return STADIUM_THEMES['emerald-grove'];
		case 'Water':
			return STADIUM_THEMES['abyss-colosseum'];
		default:
			return STADIUM_THEMES['cyber-thunder'];
	}
}

export type AttackVfxStyle =
	| 'fire-eruption'
	| 'thunder-strike'
	| 'psychic-nova'
	| 'hydro-vortex'
	| 'leaf-tempest'
	| 'meteor-impact'
	| 'shadow-claw'
	| 'steel-laser'
	| 'star-slash';

export interface ElementVfxSpec {
	element: string;
	koName: string;
	icon: string;
	primary: string;
	secondary: string;
	glow: string;
	attackStyle: AttackVfxStyle;
	motionType: 'flame-charge' | 'volt-dash' | 'psy-warp' | 'aqua-surge' | 'blade-spin' | 'heavy-slam';
}

export const ELEMENT_VFX_MAP: Record<string, ElementVfxSpec> = {
	Fire: {
		element: 'Fire',
		koName: '불꽃',
		icon: '🔥',
		primary: '#f97316',
		secondary: '#ef4444',
		glow: 'rgba(249, 115, 22, 0.78)',
		attackStyle: 'fire-eruption',
		motionType: 'flame-charge'
	},
	Lightning: {
		element: 'Lightning',
		koName: '번개',
		icon: '⚡',
		primary: '#facc15',
		secondary: '#38bdf8',
		glow: 'rgba(250, 204, 21, 0.82)',
		attackStyle: 'thunder-strike',
		motionType: 'volt-dash'
	},
	Psychic: {
		element: 'Psychic',
		koName: '초',
		icon: '🔮',
		primary: '#c084fc',
		secondary: '#ec4899',
		glow: 'rgba(192, 132, 252, 0.8)',
		attackStyle: 'psychic-nova',
		motionType: 'psy-warp'
	},
	Water: {
		element: 'Water',
		koName: '물',
		icon: '💧',
		primary: '#38bdf8',
		secondary: '#2563eb',
		glow: 'rgba(56, 189, 248, 0.8)',
		attackStyle: 'hydro-vortex',
		motionType: 'aqua-surge'
	},
	Grass: {
		element: 'Grass',
		koName: '풀',
		icon: '🌿',
		primary: '#4ade80',
		secondary: '#10b981',
		glow: 'rgba(74, 222, 128, 0.78)',
		attackStyle: 'leaf-tempest',
		motionType: 'blade-spin'
	},
	Fighting: {
		element: 'Fighting',
		koName: '격투',
		icon: '🥊',
		primary: '#fb923c',
		secondary: '#b45309',
		glow: 'rgba(251, 146, 60, 0.8)',
		attackStyle: 'meteor-impact',
		motionType: 'heavy-slam'
	},
	Darkness: {
		element: 'Darkness',
		koName: '악',
		icon: '🌑',
		primary: '#818cf8',
		secondary: '#312e81',
		glow: 'rgba(99, 102, 241, 0.78)',
		attackStyle: 'shadow-claw',
		motionType: 'blade-spin'
	},
	Metal: {
		element: 'Metal',
		koName: '강철',
		icon: '⚙️',
		primary: '#e2e8f0',
		secondary: '#64748b',
		glow: 'rgba(226, 232, 240, 0.8)',
		attackStyle: 'steel-laser',
		motionType: 'heavy-slam'
	},
	Colorless: {
		element: 'Colorless',
		koName: '무색',
		icon: '✴️',
		primary: '#f8fafc',
		secondary: '#94a3b8',
		glow: 'rgba(248, 250, 252, 0.75)',
		attackStyle: 'star-slash',
		motionType: 'volt-dash'
	}
};

export function getElementVfx(element?: string): ElementVfxSpec {
	return (element && ELEMENT_VFX_MAP[element]) || ELEMENT_VFX_MAP.Colorless;
}

export function resolveCardElement(card: TcgCard): string {
	if (card.types?.length) return card.types[0];
	if (card.supertype === 'Trainer') {
		if (card.name === '강연') return 'Fire';
		if (card.name === '민화') return 'Grass';
		if (card.name === '초련') return 'Psychic';
		if (card.name === '비주기') return 'Darkness';
	}
	return 'Colorless';
}

export function resolveAttackElement(attackerCard: TcgCard, cost: string[]): string {
	const specific = cost.find((c) => c !== 'Colorless');
	return specific || attackerCard.types?.[0] || 'Colorless';
}

export type CardPlayVfxKind =
	| 'basic-summon'
	| 'evolution'
	| 'energy-attach'
	| 'trainer-cutin'
	| 'trap-set'
	| 'trap-activate'
	| 'field-deploy';

export type TrapHoloTier = 'normal' | 'rare' | 'ultra';

export function getCardVfxDurationMs(kind: CardPlayVfxKind, trapTier?: TrapHoloTier): number {
	if (kind === 'trap-activate') {
		return trapTier === 'ultra' ? 1950 : 1720;
	}
	if (kind === 'field-deploy') {
		return 1780;
	}
	return 1350;
}

export interface CardPlayVfxEvent {
	id: string;
	kind: CardPlayVfxKind;
	actor: PlayerId;
	card: TcgCard;
	element: string;
	headline: string;
	subline: string;
	targetInstanceId?: string;
	trapTier?: TrapHoloTier;
	trapTriggerLabel?: string;
	stadiumTheme?: StadiumThemeId;
	durationMs?: number;
}

export interface AttackMotionVfxEvent {
	id: string;
	phase: 'windup' | 'impact';
	attacker: PlayerId;
	attackerInstanceId: string;
	defenderInstanceId: string;
	element: string;
	attackName: string;
	attackerName: string;
	defenderName: string;
	damage: number;
	hitWeakness: boolean;
	isKo: boolean;
	coinResults?: boolean[];
	effectBadges?: string[];
}
```

#### C-4. 3D 스타디움 배경 컴포넌트 원문 (`src/lib/components/battle/BattleStadiumBackdrop.svelte`)
```svelte
<script lang="ts">
	import {
		getElementVfx,
		resolveStadiumTheme,
		type StadiumThemeId
	} from './battle-vfx';

	interface Props {
		themeId: StadiumThemeId;
		myElement?: string;
		oppElement?: string;
		compact?: boolean;
	}

	let { themeId, myElement = 'Fire', oppElement = 'Lightning', compact = false }: Props = $props();

	const stadium = $derived(resolveStadiumTheme(themeId, myElement));
	const mySpec = $derived(getElementVfx(myElement));
	const oppSpec = $derived(getElementVfx(oppElement));

	const PARTICLES = Array.from({ length: 14 }, (_, idx) => ({
		id: idx,
		left: `${(idx * 7.3 + 5) % 94}%`,
		delay: `${(idx * 0.65) % 6}s`,
		duration: `${5.5 + (idx % 5) * 1.3}s`,
		size: `${0.72 + (idx % 3) * 0.24}rem`
	}));
</script>

<div
	class="stadium-backdrop"
	class:compact
	style="
		--sky-top: {stadium.skyTop};
		--sky-mid: {stadium.skyMid};
		--floor-glow: {stadium.floorGlow};
		--grid-color: {stadium.gridColor};
		--rune-color: {stadium.runeColor};
		--my-aura: {mySpec.glow};
		--opp-aura: {oppSpec.glow};
	"
	aria-hidden="true"
>
	<!-- 1. Deep Cosmic & Elemental Clash Aurora -->
	<div class="sky-nebula"></div>
	<div class="clash-beam opp-beam"></div>
	<div class="clash-beam my-beam"></div>

	<!-- 2. 3D Perspective Holo Arena Court Grid -->
	<div class="arena-floor-wrap">
		<div class="arena-grid"></div>
	</div>

	<!-- 3. Rotating Center Poké-Rune Battle Circle -->
	<div class="center-sigil">
		<svg viewBox="0 0 260 260" class="sigil-svg outer-spin">
			<circle cx="130" cy="130" r="118" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="10 8" />
			<circle cx="130" cy="130" r="98" fill="none" stroke="currentColor" stroke-width="1" opacity="0.55" />
			<polygon
				points="130,22 224,184 36,184"
				fill="none"
				stroke="currentColor"
				stroke-width="0.9"
				opacity="0.32"
			/>
			<polygon
				points="130,238 224,76 36,76"
				fill="none"
				stroke="currentColor"
				stroke-width="0.9"
				opacity="0.32"
			/>
		</svg>
		<svg viewBox="0 0 160 160" class="sigil-svg inner-spin">
			<circle cx="80" cy="80" r="62" fill="none" stroke="currentColor" stroke-width="2" />
			<line x1="18" y1="80" x2="60" y2="80" stroke="currentColor" stroke-width="2.2" />
			<line x1="100" y1="80" x2="142" y2="80" stroke="currentColor" stroke-width="2.2" />
			<circle cx="80" cy="80" r="18" fill="none" stroke="currentColor" stroke-width="2.5" />
			<circle cx="80" cy="80" r="7" fill="currentColor" opacity="0.65" />
		</svg>
	</div>

	<!-- 4. Stadium Rim Spotlights -->
	<div class="spotlight left-spot"></div>
	<div class="spotlight right-spot"></div>

	<!-- 5. Floating Elemental Embers / Sparks -->
	<div class="particle-layer">
		{#each PARTICLES as p (p.id)}
			<span
				class="p-mote"
				style="left:{p.left};animation-delay:{p.delay};animation-duration:{p.duration};font-size:{p.size}"
			>
				{stadium.particles[p.id % stadium.particles.length] === ' ember'
					? '✦'
					: stadium.particles[p.id % stadium.particles.length]}
			</span>
		{/each}
	</div>
</div>

<style>
	.stadium-backdrop {
		position: absolute;
		inset: 0;
		overflow: hidden;
		border-radius: inherit;
		pointer-events: none;
		z-index: 0;
		background: linear-gradient(180deg, var(--sky-top) 0%, var(--sky-mid) 52%, #050814 100%);
	}

	.sky-nebula {
		position: absolute;
		inset: -20%;
		background:
			radial-gradient(circle at 50% 48%, var(--floor-glow), transparent 56%),
			radial-gradient(ellipse at 20% 15%, rgba(255, 255, 255, 0.06), transparent 45%);
		filter: blur(8px);
	}

	.clash-beam {
		position: absolute;
		left: 8%;
		right: 8%;
		height: 44%;
		filter: blur(34px);
		opacity: 0.42;
		transition: background 0.5s ease;
	}
	.opp-beam {
		top: -8%;
		background: radial-gradient(ellipse at 50% 20%, var(--opp-aura), transparent 70%);
	}
	.my-beam {
		bottom: -8%;
		background: radial-gradient(ellipse at 50% 80%, var(--my-aura), transparent 70%);
	}

	.arena-floor-wrap {
		position: absolute;
		inset: 0;
		perspective: 560px;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.arena-grid {
		width: 150%;
		height: 135%;
		transform: rotateX(56deg) translateY(8%);
		background-image:
			linear-gradient(to right, var(--grid-color) 1px, transparent 1px),
			linear-gradient(to bottom, var(--grid-color) 1px, transparent 1px);
		background-size: 46px 46px;
		mask-image: radial-gradient(ellipse at 50% 50%, rgba(0, 0, 0, 0.95) 25%, transparent 74%);
		animation: gridPulse 5s ease-in-out infinite alternate;
	}

	.center-sigil {
		position: absolute;
		top: 50%;
		left: 50%;
		width: 310px;
		height: 310px;
		transform: translate(-50%, -50%) perspective(520px) rotateX(46deg);
		color: var(--rune-color);
		opacity: 0.42;
		display: grid;
		place-items: center;
	}
	.stadium-backdrop.compact .center-sigil {
		width: 210px;
		height: 210px;
	}
	.sigil-svg {
		grid-area: 1 / 1;
		width: 100%;
		height: 100%;
		filter: drop-shadow(0 0 12px var(--rune-color));
	}
	.outer-spin {
		animation: spinCw 28s linear infinite;
	}
	.inner-spin {
		width: 62%;
		height: 62%;
		animation: spinCcw 16s linear infinite;
	}

	.spotlight {
		position: absolute;
		top: -15%;
		width: 36%;
		height: 75%;
		background: linear-gradient(180deg, rgba(255, 255, 255, 0.11), transparent 85%);
		filter: blur(14px);
	}
	.left-spot {
		left: -6%;
		transform: rotate(-24deg);
	}
	.right-spot {
		right: -6%;
		transform: rotate(24deg);
	}

	.particle-layer {
		position: absolute;
		inset: 0;
	}
	.p-mote {
		position: absolute;
		bottom: -8%;
		opacity: 0;
		filter: drop-shadow(0 0 6px var(--rune-color));
		animation-name: floatUpMote;
		animation-timing-function: ease-in-out;
		animation-iteration-count: infinite;
	}

	@keyframes spinCw {
		to {
			transform: rotate(360deg);
		}
	}
	@keyframes spinCcw {
		to {
			transform: rotate(-360deg);
		}
	}
	@keyframes gridPulse {
		from {
			opacity: 0.48;
		}
		to {
			opacity: 0.85;
		}
	}
	@keyframes floatUpMote {
		0% {
			transform: translateY(0) scale(0.6) rotate(0deg);
			opacity: 0;
		}
		20% {
			opacity: 0.72;
		}
		80% {
			opacity: 0.52;
		}
		100% {
			transform: translateY(-460px) scale(1.15) rotate(140deg);
			opacity: 0;
		}
	}
</style>
```

#### C-5. 앞면 몬스터 3D 홀로그램 투영 원문 (`src/lib/components/battle/MonsterHoloProjection.svelte`)
```svelte
<script lang="ts">
	import { cardImageUrl } from '#lib/domain/card-image';
	import { normalizeEnergyType } from '#lib/domain/ko-translator';
	import type { TacticalCard } from '#lib/domain/tactical-catalog';
	import type { TcgCard } from '#lib/domain/types';
	import { getElementVfx } from './battle-vfx';

	let {
		card,
		compact = false,
		scale = 'slot',
		isOpponent = false
	}: {
		card: TcgCard;
		compact?: boolean;
		scale?: 'slot' | 'duel';
		isOpponent?: boolean;
	} = $props();

	const primaryType = $derived(normalizeEnergyType(card.types?.[0] || 'Colorless'));
	const elemSpec = $derived(getElementVfx(primaryType));
	const isFullArt = $derived(
		Boolean(card.holo?.isGallery) ||
			/^[★👑]|왕관|illustration|special art|rainbow|gold/i.test(card.rarity || '')
	);
	const isGlobalSource = $derived(card.cardSource === 'global-tcg');
	const isFlipMonster = $derived((card as Partial<TacticalCard>).tactical?.kind === 'flip-monster');
	const isEx = $derived(
		card.subtypes?.some((s) => ['ex', 'v', 'vmax', 'vstar', 'gx'].includes(s.toLowerCase())) ||
			/\b(ex|VMAX|VSTAR|GX|V)$/i.test(card.name)
	);
	const imgUrl = $derived(cardImageUrl(card.images.large || card.images.small));
	const cleanName = $derived(card.name.replace(/\s*\[FLIP\]\s*/gi, '').trim());
</script>

<div
	class="holo-projection"
	class:compact
	class:duel={scale === 'duel'}
	class:opp={isOpponent}
	class:is-ex={isEx}
	class:is-flip={isFlipMonster}
	style="--hp-pri:{elemSpec.primary}; --hp-sec:{elemSpec.secondary}; --hp-glow:{elemSpec.glow};"
	aria-hidden="true"
>
	<!-- 1. 카드 표면 홀로그램 에미터 링 (바닥 투영 코어) -->
	<div class="emitter-pad">
		<div class="emitter-ring outer"></div>
		<div class="emitter-ring inner"></div>
		<div class="emitter-core"></div>
	</div>

	<!-- 2. 원뿔형 솔리드 비전 빛기둥 (카드 → 공중 홀로그램 연결) -->
	<div class="projector-beam">
		<div class="beam-scan"></div>
	</div>

	<!-- 3. 공중 부유 몬스터 입체 홀로그램 본체 -->
	<div class="holo-figure-rig">
		<div class="orbit-halo"></div>

		<div class="holo-vignette-stage" class:fullart={isFullArt}>
			<!-- 크로마틱 고스트 잔상 레이어 -->
			<div class="art-crop ghost-layer">
				<img
					class:fullart-img={isFullArt}
					class:global-crop={!isFullArt && isGlobalSource}
					src={imgUrl}
					alt=""
					loading="eager"
				/>
			</div>

			<!-- 메인 입체 홀로그램 일러스트 레이어 -->
			<div class="art-crop main-layer">
				<img
					class:fullart-img={isFullArt}
					class:global-crop={!isFullArt && isGlobalSource}
					src={imgUrl}
					alt=""
					loading="eager"
				/>
			</div>

			<!-- 수평 홀로 스캔라인 + 프리즘 레이저 스윕 -->
			<div class="holo-scanlines"></div>
			<div class="holo-prism-sweep"></div>
		</div>

		<!-- 상단 마이크로 홀로그램 시그니처 태그 -->
		{#if !compact}
			<div class="holo-id-tag">
				<span class="elem-dot">{elemSpec.icon}</span>
				<span class="mon-label">{cleanName}</span>
			</div>
		{/if}
	</div>
</div>

<style>
	.holo-projection {
		position: absolute;
		inset: 0;
		pointer-events: none;
		z-index: 28;
		overflow: visible;
		transform-style: preserve-3d;
		animation: holoBootMaterialize 0.48s cubic-bezier(0.16, 1, 0.3, 1) both;
	}

	/* 1. 바닥 에미터 링 */
	.emitter-pad {
		position: absolute;
		left: 50%;
		top: 38%;
		width: 78%;
		aspect-ratio: 1 / 1;
		transform: translate(-50%, -50%) rotateX(68deg);
		display: grid;
		place-items: center;
	}
	.emitter-ring {
		position: absolute;
		border-radius: 50%;
	}
	.emitter-ring.outer {
		inset: 0;
		border: 1.8px dashed var(--hp-pri);
		box-shadow:
			0 0 14px var(--hp-glow),
			inset 0 0 12px var(--hp-glow);
		animation: holoSpinRing 7s linear infinite;
	}
	.emitter-ring.inner {
		inset: 18%;
		border: 1.5px solid #e0f2fe;
		opacity: 0.85;
		box-shadow: 0 0 10px var(--hp-pri);
		animation: holoSpinRing 4.5s linear infinite reverse;
	}
	.emitter-core {
		width: 34%;
		height: 34%;
		border-radius: 50%;
		background: radial-gradient(circle, #ffffff 0%, var(--hp-pri) 58%, transparent 75%);
		filter: blur(1px);
		opacity: 0.9;
	}

	/* 2. 원뿔형 프로젝터 빛기둥 */
	.projector-beam {
		position: absolute;
		left: 50%;
		top: -10%;
		width: 88%;
		height: 52%;
		transform: translateX(-50%);
		clip-path: polygon(8% 0%, 92% 0%, 66% 100%, 34% 100%);
		background: linear-gradient(
			180deg,
			rgba(56, 189, 248, 0.04) 0%,
			color-mix(in srgb, var(--hp-pri) 26%, rgba(56, 189, 248, 0.22)) 52%,
			color-mix(in srgb, var(--hp-pri) 52%, rgba(255, 255, 255, 0.35)) 100%
		);
		mix-blend-mode: screen;
		opacity: 0.88;
		overflow: hidden;
	}
	.beam-scan {
		position: absolute;
		inset: 0;
		background: repeating-linear-gradient(
			180deg,
			transparent 0px,
			transparent 4px,
			rgba(224, 242, 254, 0.22) 4px,
			rgba(224, 242, 254, 0.22) 5px
		);
		animation: beamRise 1.6s linear infinite;
	}

	/* 3. 상공 부유 몬스터 입체 투영체 */
	.holo-figure-rig {
		position: absolute;
		left: 50%;
		top: -28%;
		width: 96%;
		aspect-ratio: 1.22 / 1;
		transform: translateX(-50%);
		display: flex;
		align-items: center;
		justify-content: center;
		animation: holoFloatBob 2.9s ease-in-out infinite;
		filter:
			drop-shadow(0 0 10px var(--hp-pri))
			drop-shadow(0 6px 14px rgba(8, 145, 178, 0.45));
	}
	.holo-projection.duel .holo-figure-rig {
		top: -30%;
		width: 102%;
	}
	.holo-projection.compact .holo-figure-rig {
		top: -22%;
		width: 92%;
	}
	.holo-projection.is-ex .holo-figure-rig {
		filter:
			drop-shadow(0 0 12px #fde047)
			drop-shadow(0 0 20px var(--hp-pri));
	}

	.orbit-halo {
		position: absolute;
		bottom: 4%;
		width: 86%;
		height: 26%;
		border-radius: 50%;
		border: 1.5px solid rgba(186, 230, 253, 0.72);
		box-shadow:
			0 0 12px var(--hp-pri),
			inset 0 0 10px rgba(56, 189, 248, 0.45);
		transform: rotateX(68deg);
	}

	.holo-vignette-stage {
		position: relative;
		width: 100%;
		height: 100%;
		border-radius: 44% 44% 38% 38%;
		overflow: hidden;
		-webkit-mask-image: radial-gradient(
			ellipse 54% 52% at 50% 48%,
			#000 54%,
			rgba(0, 0, 0, 0.76) 78%,
			transparent 100%
		);
		mask-image: radial-gradient(
			ellipse 54% 52% at 50% 48%,
			#000 54%,
			rgba(0, 0, 0, 0.76) 78%,
			transparent 100%
		);
		border: 1px solid rgba(186, 230, 253, 0.35);
		background: radial-gradient(
			circle at 50% 52%,
			color-mix(in srgb, var(--hp-pri) 28%, rgba(14, 165, 233, 0.22)),
			transparent 74%
		);
	}

	/* 카드 원본에서 순수 몬스터 아트워크 영역만 정밀 크롭 */
	.art-crop {
		position: absolute;
		inset: 0;
		overflow: hidden;
	}
	.art-crop img {
		position: absolute;
		left: -13%;
		top: -28%;
		width: 126%;
		max-width: none;
		height: auto;
	}
	.art-crop img.global-crop {
		left: -11.5%;
		top: -26%;
		width: 123%;
	}
	.art-crop img.fullart-img {
		left: -6%;
		top: -14%;
		width: 112%;
	}

	.main-layer img {
		filter: contrast(1.14) saturate(1.26) brightness(1.08);
		opacity: 0.95;
	}

	.ghost-layer {
		mix-blend-mode: screen;
		opacity: 0.45;
		animation: holoChromaJitter 3.6s steps(2, end) infinite;
	}
	.ghost-layer img {
		filter: hue-rotate(28deg) saturate(1.8) brightness(1.25);
	}

	.holo-scanlines {
		position: absolute;
		inset: 0;
		background:
			repeating-linear-gradient(
				180deg,
				rgba(186, 230, 253, 0.2) 0px,
				rgba(186, 230, 253, 0.2) 1.5px,
				transparent 1.5px,
				transparent 4px
			),
			linear-gradient(
				180deg,
				rgba(125, 211, 252, 0.24) 0%,
				transparent 45%,
				color-mix(in srgb, var(--hp-pri) 34%, transparent) 100%
			);
		mix-blend-mode: screen;
	}

	.holo-prism-sweep {
		position: absolute;
		inset: -20% 0;
		background: linear-gradient(
			180deg,
			transparent 0%,
			rgba(255, 255, 255, 0.04) 40%,
			rgba(186, 230, 253, 0.62) 50%,
			rgba(232, 121, 249, 0.35) 54%,
			transparent 65%
		);
		mix-blend-mode: screen;
		animation: holoLaserSweep 2.7s ease-in-out infinite;
	}

	.holo-id-tag {
		position: absolute;
		top: -9px;
		left: 50%;
		transform: translateX(-50%);
		display: inline-flex;
		align-items: center;
		gap: 3px;
		padding: 1px 7px;
		border-radius: 999px;
		background: rgba(8, 15, 32, 0.84);
		border: 1px solid color-mix(in srgb, var(--hp-pri) 72%, #bae6fd);
		box-shadow: 0 0 10px var(--hp-glow);
		white-space: nowrap;
		max-width: 112%;
	}
	.elem-dot {
		font-size: 0.58rem;
		line-height: 1;
	}
	.mon-label {
		font-size: 0.58rem;
		font-weight: 900;
		letter-spacing: -0.02em;
		color: #f0f9ff;
		text-shadow: 0 0 6px var(--hp-pri);
		overflow: hidden;
		text-overflow: ellipsis;
		max-width: 86px;
	}
	.holo-projection.duel .mon-label {
		font-size: 0.64rem;
		max-width: 108px;
	}

	@keyframes holoBootMaterialize {
		0% {
			opacity: 0;
			transform: scaleY(0.18) translateY(24%);
			filter: brightness(2.2) saturate(1.8);
		}
		60% {
			opacity: 1;
			transform: scaleY(1.05) translateY(-2%);
		}
		100% {
			opacity: 1;
			transform: scaleY(1) translateY(0);
			filter: brightness(1) saturate(1);
		}
	}

	@keyframes holoFloatBob {
		0%,
		100% {
			transform: translateX(-50%) translateY(0px);
		}
		50% {
			transform: translateX(-50%) translateY(-6px);
		}
	}

	@keyframes holoSpinRing {
		from {
			transform: rotate(0deg);
		}
		to {
			transform: rotate(360deg);
		}
	}

	@keyframes beamRise {
		from {
			background-position: 0 20px;
		}
		to {
			background-position: 0 0;
		}
	}

	@keyframes holoLaserSweep {
		0%,
		15% {
			transform: translateY(-65%);
			opacity: 0;
		}
		45% {
			opacity: 0.9;
		}
		80%,
		100% {
			transform: translateY(65%);
			opacity: 0;
		}
	}

	@keyframes holoChromaJitter {
		0%,
		88%,
		100% {
			transform: translate(0, 0);
		}
		91% {
			transform: translate(-2px, 0.5px);
		}
		95% {
			transform: translate(2px, -0.5px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.holo-figure-rig,
		.emitter-ring.outer,
		.emitter-ring.inner,
		.beam-scan,
		.holo-prism-sweep,
		.ghost-layer {
			animation: none;
		}
	}
</style>
```

---

### 부록 D. 전체 도메인 · 수집 · 메타덱 API 응답 타입 원문 (`src/lib/domain/types.ts`)
```ts
export type EnergyType =
	| 'Colorless'
	| 'Darkness'
	| 'Dragon'
	| 'Fairy'
	| 'Fighting'
	| 'Fire'
	| 'Grass'
	| 'Lightning'
	| 'Metal'
	| 'Psychic'
	| 'Water';

export type CardSupertype = 'Pokémon' | 'Trainer' | 'Energy';

export interface CardAbility {
	name: string;
	text: string;
	type: string;
}

export interface CardAttack {
	name: string;
	cost: string[];
	convertedEnergyCost: number;
	damage: string;
	text?: string;
}

export interface TypeModifier {
	type: string;
	value: string;
}

export interface HoloProfile {
	/** Normalized poke-holo compatible data-rarity attribute */
	dataRarity: string;
	/** Normalized data-subtypes string */
	dataSubtypes: string;
	/** Normalized data-supertype string */
	dataSupertype: string;
	/** Whether card is part of Trainer / Galarian Gallery */
	isGallery: boolean;
	/** Human-readable holo shader label for UI badges */
	shaderLabel: string;
	/** Rarity tier (1 = Common ... 6 = Secret/Hyper) for pack aura & sorting */
	tier: 1 | 2 | 3 | 4 | 5 | 6;
	/** Optional dedicated high-res foil & mask URLs from poke-holo CDN */
	foilUrl?: string;
	maskUrl?: string;
}

/**
 * Master TCG Card model supporting both full 60-card standard battle mechanics
 * and poke-holo holographic shader metadata.
 */
export interface TcgCard {
	id: string;
	setId: string;
	setName: string;
	name: string;
	englishName?: string;
	cardSource?: 'ko-pocket' | 'global-tcg' | 'poke-holo';
	detailsLoaded?: boolean;
	trainerEffect?: string;
	number: string;
	supertype: CardSupertype;
	subtypes: string[];
	hp?: number;
	types: string[];
	evolvesFrom?: string;
	evolvesTo?: string[];
	rules?: string[];
	abilities?: CardAbility[];
	attacks?: CardAttack[];
	weaknesses?: TypeModifier[];
	resistances?: TypeModifier[];
	retreatCost?: string[];
	convertedRetreatCost?: number;
	rarity: string;
	artist?: string;
	flavorText?: string;
	regulationMark?: string;
	/** 이 카드가 나오는 부스터 팩 id. 없으면 확장팩의 모든 팩에서 나옴 */
	boosterIds?: string[];
	legalities?: {
		unlimited?: string;
		standard?: string;
		expanded?: string;
	};
	images: {
		small: string;
		large: string;
	};
	holo: HoloProfile;
}

export interface BoosterPackVariant {
	id: string;
	setId: string;
	name: string;
	subLabel?: string;
	packImage: string;
}

export interface TcgSet {
	id: string;
	name: string;
	englishName?: string;
	source?: 'ko-pocket' | 'global-tcg';
	series: string;
	printedTotal: number;
	total: number;
	ptcgoCode?: string;
	releaseDate: string;
	packImage?: string;
	boosters?: BoosterPackVariant[];
	legalities?: {
		unlimited?: string;
		standard?: string;
		expanded?: string;
	};
	images: {
		symbol: string;
		logo: string;
	};
}

export type DeckFormat = 'pocket20';

export type StarterArchetypeId = 'charmander' | 'squirtle' | 'bulbasaur';

export type BattleLeagueId = 'rookie20';

export interface TrainerProgressionState {
	level: number;
	exp: number;
	starterChosen: StarterArchetypeId | null;
	unlockedStarterPacks: string[];
	claimedMilestones: string[];
	battlesPlayed: number;
	battlesWon: number;
}

export interface PokemonDeckSpeciesItem {
	slug: string;
	name: string;
	themeCardId: string;
	builds: number;
	totalBuilds: number;
	lists: number;
	examples: string[];
	image: string;
	historical: boolean;
}

export interface MetaDeckSummary {
	id: string;
	slug: string;
	nameKo: string;
	nameEn: string;
	deckCount: number;
	metaShare: number;
	winRate: number;
	games: number;
	bestPlacement?: number;
	tournamentCount?: number;
	previewImages: string[];
	partner?: string;
}

export interface MetaDeckCardEntry {
	cardId: string;
	routeLocalId: string;
	setId: string;
	number: string;
	nameKo: string;
	nameEn: string;
	category: 'pokemon' | 'trainer';
	copies: number;
	inclusionRate: number;
	averageCopies: number;
	role: 'core' | 'flex';
	imageSmall: string;
	imageLarge: string;
	card: TcgCard;
}

export interface MetaDeckMatchup {
	opponentSlug: string;
	opponentName: string;
	winRate: number;
	games: number;
	recordText: string;
}

export interface MetaDeckDetail {
	id: string;
	slug: string;
	nameKo: string;
	nameEn: string;
	deckCount: number;
	metaShare: number;
	winRate: number;
	games: number;
	bestPlacement?: number;
	tournamentCount?: number;
	dataWindow?: string;
	cards: MetaDeckCardEntry[];
	matchups: MetaDeckMatchup[];
}

export interface PokemonSpeciesDecksDetail {
	slug: string;
	speciesName: string;
	totalLists: number;
	windowText?: string;
	builds: MetaDeckSummary[];
}

export type PackSlotKind = 'common' | 'uncommon' | 'reverse-holo' | 'energy' | 'hit' | 'god-hit';

export interface PackCardPull {
	instanceId: string;
	slotIndex: number;
	slotKind: PackSlotKind;
	card: TcgCard;
	revealed: boolean;
	isNew: boolean;
}

export interface OpenedPack {
	packId: string;
	set: TcgSet;
	booster?: BoosterPackVariant;
	openedAt: string;
	isGodPack: boolean;
	pulls: PackCardPull[];
}

export interface OwnedCardEntry {
	card: TcgCard;
	count: number;
	firstObtainedAt: string;
}

export interface Deck60 {
	id: string;
	name: string;
	format?: DeckFormat;
	archetypeSlug?: string;
	cards: Record<string, number>;
	updatedAt: string;
}

export interface DeckValidationResult {
	valid: boolean;
	format: DeckFormat;
	targetSize: number;
	maxCopiesPerName: number;
	totalCards: number;
	basicPokemonCount: number;
	pokemonCount: number;
	trainerCount: number;
	energyCount: number;
	errors: string[];
}
```

---

### 부록 E. 리밸런싱 · 특성 · 지형 공명 · 다중 약점 · 한국어 기술 컴파일러 · 전술/스타터 카탈로그 원문

#### E-1. 다중 약점(`resolveNaturalWeaknesses`) · 특성 4종 파서/합성기 원문 (`src/lib/domain/ability-effects.ts`)
```ts
import type { CardAbility, TcgCard } from './types';

export type SpecialCondition = 'normal' | 'poisoned' | 'burned' | 'paralyzed' | 'asleep';

export interface ParsedAbilitySpec {
	name: string;
	kind: 'aura' | 'on-enter' | 'on-evolve' | 'last-wish';
	auraAllyDamageBoost?: { element?: string; amount: number };
	auraQuickMoveBoost?: number;
	auraSelfShield?: number;
	auraRetreatDiscount?: number;
	enterHealAllies?: number;
	enterPeekTrap?: boolean;
	enterAttachSelfEnergy?: boolean;
	lastWishInflictStatus?: Exclude<SpecialCondition, 'normal'>;
	lastWishCounterDamage?: number;
	lastWishDrawCards?: number;
}

const KO_TYPE_TO_EN: Record<string, string> = {
	불꽃: 'Fire',
	물: 'Water',
	풀: 'Grass',
	번개: 'Lightning',
	초: 'Psychic',
	격투: 'Fighting',
	악: 'Darkness',
	강철: 'Metal',
	드래곤: 'Dragon',
	무색: 'Colorless'
};

export function mapKoTypeLabel(koLabel?: string): string | undefined {
	if (!koLabel) return undefined;
	const trimmed = koLabel.trim();
	return KO_TYPE_TO_EN[trimmed] ?? trimmed;
}

/**
 * 카드의 공식/커스텀 특성(Ability) 텍스트를 전투 엔진 실행 스펙으로 컴파일합니다.
 */
export function parseCardAbilitySpec(ability?: CardAbility): ParsedAbilitySpec | null {
	if (!ability || !ability.text) return null;
	const text = ability.text;

	// 1. 유언(기절 시 발동) 특성
	if (/기절(?:할\s*때|했을\s*때|하면)/.test(text)) {
		const spec: ParsedAbilitySpec = { name: ability.name, kind: 'last-wish' };
		const dmgMatch = text.match(/(\d+)\s*(?:데미지|피해)/);
		if (dmgMatch) spec.lastWishCounterDamage = Number.parseInt(dmgMatch[1], 10) || 15;
		if (/화상/.test(text)) spec.lastWishInflictStatus = 'burned';
		else if (/독/.test(text)) spec.lastWishInflictStatus = 'poisoned';
		else if (/마비/.test(text)) spec.lastWishInflictStatus = 'paralyzed';
		const drawMatch = text.match(/(\d+)장\s*뽑/);
		if (drawMatch) spec.lastWishDrawCards = Number.parseInt(drawMatch[1], 10) || 1;
		return spec;
	}

	// 2. 진화 시 1회 발동 특성
	if (/진화시켰을\s*때|진화할\s*때/.test(text)) {
		const spec: ParsedAbilitySpec = { name: ability.name, kind: 'on-evolve' };
		if (/투시|공개|확인/.test(text)) spec.enterPeekTrap = true;
		const healMatch = text.match(/HP를?\s*(\d+)\s*회복/);
		if (healMatch) spec.enterHealAllies = Number.parseInt(healMatch[1], 10) || 15;
		if (/에너지.*?(?:붙인다|부착)/.test(text)) spec.enterAttachSelfEnergy = true;
		return spec;
	}

	// 3. 소환/등장 시 1회 발동 특성
	if (/출전시켰을\s*때|필드에\s*내보냈을\s*때|등장했을\s*때/.test(text)) {
		const spec: ParsedAbilitySpec = { name: ability.name, kind: 'on-enter' };
		if (/투시|공개|확인/.test(text)) spec.enterPeekTrap = true;
		const healMatch = text.match(/HP를?\s*(\d+)\s*회복/);
		if (healMatch) spec.enterHealAllies = Number.parseInt(healMatch[1], 10) || 15;
		if (/에너지.*?(?:붙인다|부착)/.test(text)) spec.enterAttachSelfEnergy = true;
		return spec;
	}

	// 4. 상시 오라 / 공식 지속 특성 폴백
	const spec: ParsedAbilitySpec = { name: ability.name, kind: 'aura' };
	const boostMatch = !/1에너지\s*기술/.test(text)
		? text.match(/(?:\[([^\]]+)\]\s*포켓몬.*?)?기술\s*(?:피해|데미지)를?\s*\+(\d+)/)
		: null;
	if (boostMatch) {
		spec.auraAllyDamageBoost = {
			element: mapKoTypeLabel(boostMatch[1]),
			amount: Number.parseInt(boostMatch[2], 10) || 10
		};
	}
	const reduceMatch = text.match(/받는\s*(?:기술의\s*)?(?:피해|데미지)를?\s*-?(\d+)\s*(?:줄인|감소|적게)/);
	if (reduceMatch) {
		spec.auraSelfShield = Number.parseInt(reduceMatch[1], 10) || 10;
	}
	if (/후퇴.*?(?:없어진다|0이\s*된다|-1)/.test(text)) {
		spec.auraRetreatDiscount = 1;
		// 택티컬 아레나(후퇴 개념 없음)에서도 기동형 오라가 유의미한 가치를 갖도록 1에너지 속공 보너스 지원
		const quickMatch = text.match(/1에너지\s*기술\s*(?:피해|데미지)를?\s*\+(\d+)/);
		spec.auraQuickMoveBoost = quickMatch ? Number.parseInt(quickMatch[1], 10) || 5 : 5;
	} else {
		const quickOnlyMatch = text.match(/1에너지\s*기술\s*(?:피해|데미지)를?\s*\+(\d+)/);
		if (quickOnlyMatch) {
			spec.auraQuickMoveBoost = Number.parseInt(quickOnlyMatch[1], 10) || 5;
		}
	}
	// 공식 회복형 특성(예: 이상해꽃/버터플 등 차례마다 회복) → 상시 방어막 +10 오라로 등가 변환
	if (
		!spec.auraAllyDamageBoost &&
		!spec.auraSelfShield &&
		!spec.auraRetreatDiscount &&
		/회복/.test(text)
	) {
		spec.auraSelfShield = 10;
	}
	// 공식 에너지 부스트형 특성(예: 가디안 그림자 등) → 주력 속성 공격력 +10 오라로 등가 변환
	if (
		!spec.auraAllyDamageBoost &&
		!spec.auraSelfShield &&
		!spec.auraRetreatDiscount &&
		/에너지.*?(?:붙인다|가속)/.test(text)
	) {
		const elemMatch = text.match(/\[([^\]]+)\]\s*에너지/);
		spec.auraAllyDamageBoost = {
			element: mapKoTypeLabel(elemMatch?.[1]),
			amount: 10
		};
	}

	return spec;
}

export function getActiveAbilitySpecs(card: TcgCard): ParsedAbilitySpec[] {
	if (!card.abilities || card.abilities.length === 0) return [];
	return card.abilities
		.map((ab) => parseCardAbilitySpec(ab))
		.filter((s): s is ParsedAbilitySpec => s !== null);
}

const ELEMENT_KO_LABEL: Record<string, string> = {
	Fire: '불꽃',
	Water: '물',
	Grass: '풀',
	Lightning: '번개',
	Psychic: '초',
	Fighting: '격투',
	Darkness: '악',
	Metal: '강철',
	Dragon: '드래곤',
	Colorless: '무색'
};

function hashSeed(input: string): number {
	let h = 2166136261;
	for (let i = 0; i < input.length; i += 1) {
		h ^= input.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return Math.abs(h);
}

/**
 * 진화/ex 포켓몬 또는 특수 역할군 포켓몬에 고유 패시브·유언·진화 특성을 결정론적으로 합성합니다.
 */
export function synthesizeArchetypeAbility(
	card: TcgCard,
	archetype: 'striker' | 'bastion' | 'executioner' | 'trickster' | 'engine'
): CardAbility | null {
	if (card.abilities && card.abilities.length > 0) return card.abilities[0];
	const isEx = card.subtypes.some((s) => ['ex', 'v', 'vmax', 'vstar', 'gx'].includes(s.toLowerCase()));
	const isStage2 = card.subtypes.some((s) => s.includes('2진화') || s.includes('Stage 2'));
	const isStage1 = card.subtypes.some((s) => s.includes('1진화') || s.includes('Stage 1'));
	const seed = hashSeed(card.id.split('#')[0]);

	// 기본 비-ex 포켓몬은 약 35%의 전술 특화 개체에만 특성을 부여해 과밀화를 막음
	if (!isEx && !isStage2 && !isStage1 && seed % 3 !== 0) {
		return null;
	}

	const elem = card.types[0] || 'Colorless';
	const koElem = ELEMENT_KO_LABEL[elem] ?? '무색';

	if (isStage1 || isStage2) {
		const roll = seed % 3;
		if (roll === 0) {
			return {
				name: '진화의 예지력',
				type: '진화 특성',
				text: '패에서 이 포켓몬으로 진화시켰을 때 1회 발동: 상대 뒷면 세트 카드 1장을 투시 공개하고 내 포켓몬 전원의 HP를 15 회복한다.'
			};
		}
		if (roll === 1) {
			return {
				name: `${koElem}의 지휘 오라`,
				type: '오라 특성',
				text: `이 포켓몬이 앞면으로 필드에 있는 한, 내 [${koElem}] 포켓몬의 기술 피해를 +10 증가시킨다.`
			};
		}
		return {
			name: '초전도 진화 공명',
			type: '진화 특성',
			text: '패에서 이 포켓몬으로 진화시켰을 때 1회 발동: 이 포켓몬에게 주력 기본 에너지 1개를 즉시 부착한다.'
		};
	}

	switch (archetype) {
		case 'bastion':
			return {
				name: '중갑 외피',
				type: '오라 특성',
				text: '이 포켓몬이 앞면으로 필드에 있는 한, 상대 공격으로부터 받는 피해를 -10 줄인다.'
			};
		case 'trickster':
			return {
				name: elem === 'Fire' ? '잔불의 저주' : elem === 'Grass' || elem === 'Darkness' ? '맹독 포자' : '역습의 잔영',
				type: '유언 특성',
				text:
					elem === 'Fire'
						? '이 포켓몬이 상대 공격으로 기절할 때, 공격한 상대 포켓몬을 화상 상태로 만든다.'
						: elem === 'Grass' || elem === 'Darkness'
							? '이 포켓몬이 상대 공격으로 기절할 때, 공격한 상대 포켓몬을 독 상태로 만든다.'
							: '이 포켓몬이 상대 공격으로 기절할 때, 공격한 상대 포켓몬에게 20 피해를 준다.'
			};
		case 'engine':
			return {
				name: '유언의 인도',
				type: '유언 특성',
				text: '이 포켓몬이 상대 공격으로 기절할 때, 내 덱에서 카드를 1장 뽑는다.'
			};
		case 'striker':
			return {
				name: '질풍 스텝',
				type: '오라 특성',
				text: '이 포켓몬이 앞면으로 필드에 있는 한, 내 포켓몬의 후퇴 비용이 -1 줄어들고 1에너지 기술 피해를 +5 증가시킨다. (동명 특성 중복 불가)'
			};
		case 'executioner':
		default:
			return isEx
				? {
						name: `${koElem}의 패왕색`,
						type: '오라 특성',
						text: `이 포켓몬이 앞면으로 필드에 있는 한, 내 [${koElem}] 포켓몬의 기술 피해를 +10 증가시킨다. (동명 특성 중복 불가)`
					}
				: {
						name: '반격의 송곳니',
						type: '유언 특성',
						text: '이 포켓몬이 상대 공격으로 기절할 때, 공격한 상대 포켓몬에게 15 피해를 준다.'
					};
	}
}

/**
 * 원작 포켓몬 상성과 TCG 10속성을 결합해 단일 약점 또는 다중 약점(2개 약점 케이스 포함)을 도출합니다.
 * - 물(Water): 풀(Grass) + 번개(Lightning) 2중 약점 (얼음 계열은 강철 + 격투/번개)
 * - 불꽃(Fire): 물(Water) + 격투(Fighting) 또는 비행불꽃은 물(Water) + 번개(Lightning)
 * - 풀(Grass): 불꽃(Fire) + 악/독(Darkness) 또는 비행풀은 불꽃(Fire) + 번개(Lightning)
 * - 격투(Fighting): 땅/바위 계열은 풀(Grass) + 물(Water), 순수 격투는 초(Psychic) 단일
 * - 강철(Metal): 불꽃(Fire) + 격투(Fighting)
 * - 악(Darkness): 독 계열은 격투(Fighting) + 초(Psychic), 악 계열은 풀(Grass) + 격투(Fighting)
 * - 무색(Colorless): 비행 계열은 번개(Lightning) + 물(Water), 순수 노말은 격투(Fighting) 단일
 * - 번개(Lightning): 순수 전기는 격투(Fighting) 단일, 비행전기는 번개 + 격투
 * - 초(Psychic): 고스트/독은 악 + 격투, 에스퍼/페어리는 악 또는 강철 단일
 * - 드래곤(Dragon): 공식 약점 유지 또는 무약점
 */
export function resolveNaturalWeaknesses(
	primaryType?: string,
	existing?: Array<{ type: string; value?: string }> | string | string[],
	cardName?: string
): { type: string; value: string }[] {
	const rawTypes: string[] = [];
	if (typeof existing === 'string') {
		if (existing.trim()) rawTypes.push(existing.trim());
	} else if (Array.isArray(existing)) {
		for (const item of existing) {
			const t = typeof item === 'string' ? item.trim() : item?.type?.trim();
			if (t && !rawTypes.includes(t)) rawTypes.push(t);
		}
	}

	// 이미 2개 이상의 다중 약점이 명시된 경우 그대로 보존
	if (rawTypes.length >= 2) {
		return rawTypes.map((type) => ({ type, value: '+20' }));
	}

	const hint = rawTypes[0];
	const name = cardName ?? '';
	let resolved: string[];

	switch (primaryType) {
		case 'Water':
			if (hint === 'Metal') {
				resolved = /프리져/.test(name) ? ['Metal', 'Lightning'] : ['Metal', 'Fighting'];
			} else {
				resolved = ['Grass', 'Lightning'];
			}
			break;
		case 'Fire':
			if (hint === 'Lightning' || /리자몽|파이어|태우지네|다태우지네/.test(name)) {
				resolved = ['Water', 'Lightning'];
			} else {
				resolved = ['Water', 'Fighting'];
			}
			break;
		case 'Grass':
			resolved =
				hint === 'Lightning' ||
				/캐터피|단데기|버터플|뿔충이|딱충이|독침붕|파라스|파라섹트|콘팡|도나리|스라크|쁘사이저/.test(
					name
				)
					? ['Fire', 'Lightning']
					: ['Fire', 'Darkness'];
			break;
		case 'Lightning':
			if (hint === 'Lightning' || /썬더/.test(name)) {
				resolved = ['Lightning', 'Fighting'];
			} else if (/코일/.test(name)) {
				resolved = ['Fighting', 'Fire'];
			} else {
				resolved = ['Fighting'];
			}
			break;
		case 'Fighting':
			if (hint === 'Grass' || hint === 'Water') {
				resolved = ['Grass', 'Water'];
			} else {
				resolved = ['Psychic'];
			}
			break;
		case 'Psychic':
			if (/고오스|고우스트|팬텀/.test(name)) {
				resolved = ['Darkness', 'Fighting'];
			} else if (hint === 'Metal') {
				resolved = ['Metal'];
			} else {
				resolved = [hint || 'Darkness'];
			}
			break;
		case 'Darkness':
			resolved = hint === 'Fighting' ? ['Fighting', 'Psychic'] : ['Grass', 'Fighting'];
			break;
		case 'Metal':
			resolved = ['Fire', 'Fighting'];
			break;
		case 'Colorless':
			resolved = hint === 'Lightning' ? ['Lightning', 'Water'] : ['Fighting'];
			break;
		case 'Dragon':
			resolved = rawTypes;
			break;
		default:
			resolved = rawTypes.length > 0 ? rawTypes : [];
			break;
	}

	const unique = Array.from(new Set(resolved.filter(Boolean)));
	return unique.map((type) => ({ type, value: '+20' }));
}
```

#### E-2. 5대 역할군(`CombatArchetype`) · 지형 공명 · 코인/한국어 기술 컴파일러 원문 (`src/lib/domain/attack-effects.ts`)
```ts
import {
	mapKoTypeLabel,
	resolveNaturalWeaknesses,
	synthesizeArchetypeAbility,
	type SpecialCondition
} from './ability-effects';
import { getCanonicalRebalancedCard } from './leveling-system';
import type { TcgCard } from './types';

export { resolveNaturalWeaknesses };

export type CombatArchetype = 'striker' | 'bastion' | 'executioner' | 'trickster' | 'engine';
export type StadiumResonanceTheme =
	| 'volcano'
	| 'abyss-colosseum'
	| 'cyber-thunder'
	| 'astral-shrine'
	| 'emerald-grove';

export interface CoinFlipSpec {
	count: number;
	damagePerHead: number;
	bonusOnHead: number;
	replaceBase: boolean;
}

export interface AllyCountScalingSpec {
	element?: string;
	damagePerAlly: number;
	replaceBase: boolean;
}

export interface AttackBonusSpec {
	selfHeal: number;
	selfShield: number;
	enemyWeaken: number;
	ignoreShield: boolean;
	woundedTargetBonus: number;
	fullHpTargetBonus: number;
	selfWoundedBonus: number;
	discardSelfEnergy: number;
	overchargePerEnergy: number;
	drawCards: number;
	searchBasicCount: number;
	benchSplash: number;
	selfRecoil: number;
	thornsCounter: number;
	disruptEnemyEnergy: boolean;
	sealEnemyTrap: boolean;
	koBonusEnergy: boolean;
	enemyEnergyScaling: number;
	allyCountScaling: AllyCountScalingSpec | null;
	coinFlips: CoinFlipSpec | null;
	failOnTails: boolean;
	inflictStatus: Exclude<SpecialCondition, 'normal'> | null;
	statusRequiresCoinHead: boolean;
	resonanceTheme: StadiumResonanceTheme | null;
}

export interface ResonanceTriggerResult {
	active: boolean;
	label: string;
	bonusDamage: number;
	inflictStatus?: Exclude<SpecialCondition, 'normal'>;
	splashDamage: number;
	healAllies: number;
	drawCards: number;
	ignoreShield: boolean;
}

const ARCHETYPE_META: Record<CombatArchetype, { icon: string; label: string; summary: string }> = {
	striker: { icon: '⚡', label: '속공형', summary: '선제 기습 · 경량 연타' },
	bastion: { icon: '🛡️', label: '요새형', summary: '피해 경감 · 반격 가시' },
	executioner: { icon: '🩸', label: '집행자형', summary: '부상 추격 · 오버차지 처형' },
	trickster: { icon: '🔮', label: '교란형', summary: '상태이상 · 에너지/함정 봉인' },
	engine: { icon: '🌱', label: '지휘관형', summary: '전열 집결 · 개체수 공명' }
};

export function getArchetypeMeta(archetype: CombatArchetype) {
	return ARCHETYPE_META[archetype];
}

function hashCardSeed(input: string): number {
	let h = 2166136261;
	for (let i = 0; i < input.length; i += 1) {
		h ^= input.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return Math.abs(h);
}

export function classifyPokemonArchetype(card: TcgCard): CombatArchetype {
	const hp = card.hp ?? 70;
	const retreat = card.convertedRetreatCost ?? card.retreatCost?.length ?? 1;
	const isEx = card.subtypes.some((s) => ['ex', 'v', 'vmax', 'vstar', 'gx'].includes(s.toLowerCase()));
	const isEvolved = card.subtypes.some(
		(s) => s.includes('1진화') || s.includes('2진화') || s.includes('Stage')
	);
	const primaryType = card.types[0] || 'Colorless';
	const seed = hashCardSeed(card.id.split('#')[0] || card.name);

	// 기존 공격 텍스트가 있으면 실제 기술 성향을 우선 반영 (단, 지형 공명 부가 문구는 제외해 재분류 오염 방지)
	const combinedText = (card.attacks ?? [])
		.map((a) => `${a.name} ${(a.text ?? '').replace(/\[[^\]]*공명\].*$/g, '')}`)
		.join(' ');
	if (/받는\s*(?:피해|데미지)|반격|철벽|회복/.test(combinedText) && hp >= 80) return 'bastion';
	if (/독|화상|마비|잠듦|봉인|교란|다음\s*턴/.test(combinedText)) return 'trickster';
	if (/뽑는다|찾아|(?:벤치|전열|필드)의.*포켓몬의\s*수/.test(combinedText)) return 'engine';
	if (/무상처|선제|연타|돌격/.test(combinedText)) return 'striker';
	if (/입은\s*상태|오버차지|모두\s*트래쉬/.test(combinedText)) return 'executioner';

	if (!isEx && !isEvolved) {
		if (hp >= 90 || retreat >= 3) return 'bastion';
		if (hp <= 55 && retreat <= 1) return seed % 3 === 0 ? 'trickster' : 'striker';
	} else if (hp >= 150 || (retreat >= 3 && (primaryType === 'Metal' || primaryType === 'Water' || primaryType === 'Fighting'))) {
		return 'bastion';
	}

	const poolByType: Record<string, CombatArchetype[]> = {
		Fire: ['executioner', 'striker', 'trickster'],
		Water: ['bastion', 'engine', 'striker'],
		Grass: ['engine', 'bastion', 'trickster'],
		Lightning: ['striker', 'engine', 'trickster'],
		Psychic: ['trickster', 'executioner', 'engine'],
		Fighting: ['executioner', 'striker', 'bastion'],
		Darkness: ['trickster', 'executioner', 'striker'],
		Metal: ['bastion', 'executioner', 'engine'],
		Dragon: ['executioner', 'striker', 'bastion'],
		Colorless: ['engine', 'striker', 'trickster']
	};
	const candidates = poolByType[primaryType] ?? poolByType.Colorless;
	return candidates[seed % candidates.length];
}

export function rollCoinFlips(count: number): boolean[] {
	const safeCount = Math.max(1, Math.min(8, Math.round(count)));
	const out: boolean[] = [];
	for (let i = 0; i < safeCount; i += 1) {
		out.push(Math.random() >= 0.5);
	}
	return out;
}

export const RESONANCE_BY_TYPE: Record<
	string,
	{ theme: StadiumResonanceTheme; tag: string; desc: string }
> = {
	Fire: {
		theme: 'volcano',
		tag: '[화산 공명]',
		desc: '[화산 공명] 홍련섬 체육관에서는 +10 추가 피해 및 50% 확률로 화상을 입힌다.'
	},
	Fighting: {
		theme: 'volcano',
		tag: '[화산 공명]',
		desc: '[화산 공명] 홍련섬 체육관에서는 +10 추가 피해 및 50% 확률로 화상을 입힌다.'
	},
	Water: {
		theme: 'abyss-colosseum',
		tag: '[심해 공명]',
		desc: '[심해 공명] 블루시티 체육관에서는 +10 추가 피해 및 상대 다른 포켓몬에게 15 파도 피해를 준다.'
	},
	Metal: {
		theme: 'abyss-colosseum',
		tag: '[심해 공명]',
		desc: '[심해 공명] 블루시티 체육관에서는 +10 추가 피해 및 상대 다른 포켓몬에게 15 파도 피해를 준다.'
	},
	Lightning: {
		theme: 'cyber-thunder',
		tag: '[썬더 공명]',
		desc: '[썬더 공명] 갈색시티 체육관에서는 +10 추가 피해 및 50% 확률로 마비시킨다.'
	},
	Dragon: {
		theme: 'cyber-thunder',
		tag: '[썬더 공명]',
		desc: '[썬더 공명] 갈색시티 체육관에서는 +10 추가 피해 및 50% 확률로 마비시킨다.'
	},
	Psychic: {
		theme: 'astral-shrine',
		tag: '[성소 공명]',
		desc: '[성소 공명] 노랑시티 체육관에서는 +10 추가 피해, 상대 보호막 무시 및 카드를 1장 뽑는다.'
	},
	Darkness: {
		theme: 'astral-shrine',
		tag: '[성소 공명]',
		desc: '[성소 공명] 노랑시티 체육관에서는 +10 추가 피해, 상대 보호막 무시 및 카드를 1장 뽑는다.'
	},
	Grass: {
		theme: 'emerald-grove',
		tag: '[태고림 공명]',
		desc: '[태고림 공명] 무지개시티 체육관에서는 +10 추가 피해 및 내 필드 포켓몬 전원의 HP를 15 회복한다.'
	},
	Colorless: {
		theme: 'emerald-grove',
		tag: '[태고림 공명]',
		desc: '[태고림 공명] 무지개시티 체육관에서는 +10 추가 피해 및 내 필드 포켓몬 전원의 HP를 15 회복한다.'
	}
};

export function resolveResonanceEffect(
	resonanceTheme: StadiumResonanceTheme | null,
	activeStadiumTheme?: string | null
): ResonanceTriggerResult {
	const empty: ResonanceTriggerResult = {
		active: false,
		label: '',
		bonusDamage: 0,
		splashDamage: 0,
		healAllies: 0,
		drawCards: 0,
		ignoreShield: false
	};
	if (!resonanceTheme || !activeStadiumTheme || resonanceTheme !== activeStadiumTheme) {
		return empty;
	}
	switch (resonanceTheme) {
		case 'volcano':
			return {
				active: true,
				label: '🌋 화산 공명!',
				bonusDamage: 10,
				inflictStatus: Math.random() >= 0.5 ? 'burned' : undefined,
				splashDamage: 0,
				healAllies: 0,
				drawCards: 0,
				ignoreShield: false
			};
		case 'abyss-colosseum':
			return {
				active: true,
				label: '🌊 심해 공명!',
				bonusDamage: 10,
				splashDamage: 15,
				healAllies: 0,
				drawCards: 0,
				ignoreShield: false
			};
		case 'cyber-thunder':
			return {
				active: true,
				label: '⚡ 썬더 공명!',
				bonusDamage: 10,
				inflictStatus: Math.random() >= 0.5 ? 'paralyzed' : undefined,
				splashDamage: 0,
				healAllies: 0,
				drawCards: 0,
				ignoreShield: false
			};
		case 'astral-shrine':
			return {
				active: true,
				label: '🔮 성소 공명!',
				bonusDamage: 10,
				splashDamage: 0,
				healAllies: 0,
				drawCards: 1,
				ignoreShield: true
			};
		case 'emerald-grove':
			return {
				active: true,
				label: '🌿 태고림 공명!',
				bonusDamage: 10,
				splashDamage: 0,
				healAllies: 15,
				drawCards: 0,
				ignoreShield: false
			};
	}
}

const DEFAULT_WEAKNESS_BY_TYPE: Record<string, string> = {
	Fire: 'Water',
	Water: 'Grass',
	Grass: 'Fire',
	Lightning: 'Fighting',
	Psychic: 'Darkness',
	Fighting: 'Psychic',
	Darkness: 'Grass',
	Metal: 'Fire',
	Colorless: 'Fighting'
};

export function inferDefaultWeaknessType(primaryType?: string): string | null {
	if (!primaryType) return null;
	return DEFAULT_WEAKNESS_BY_TYPE[primaryType] ?? null;
}

const KO_STATUS_MAP: Record<string, Exclude<SpecialCondition, 'normal'>> = {
	독: 'poisoned',
	화상: 'burned',
	마비: 'paralyzed',
	잠듦: 'asleep'
};

export function parseAttackBonusSpec(text?: string, rawDamage?: string): AttackBonusSpec {
	const spec: AttackBonusSpec = {
		selfHeal: 0,
		selfShield: 0,
		enemyWeaken: 0,
		ignoreShield: false,
		woundedTargetBonus: 0,
		fullHpTargetBonus: 0,
		selfWoundedBonus: 0,
		discardSelfEnergy: 0,
		overchargePerEnergy: 0,
		drawCards: 0,
		searchBasicCount: 0,
		benchSplash: 0,
		selfRecoil: 0,
		thornsCounter: 0,
		disruptEnemyEnergy: false,
		sealEnemyTrap: false,
		koBonusEnergy: false,
		enemyEnergyScaling: 0,
		allyCountScaling: null,
		coinFlips: null,
		failOnTails: false,
		inflictStatus: null,
		statusRequiresCoinHead: false,
		resonanceTheme: null
	};
	if (!text) return spec;

	const isMultRaw = Boolean(rawDamage && /[×xX*]/.test(rawDamage));
	// 지형 공명 태그 이후의 조건부 텍스트가 평지 기본 효과(자힐·스플래시·방무 등)로 상시 발동하지 않도록 분리
	const baseText = text.replace(/\[(?:화산|심해|썬더|성소|태고림)\s*공명\].*$/g, '');

	// 1. 회복 / 방어막 / 약화 / 관통
	const healMatch = baseText.match(/HP를?\s*(\d+)\s*회복/);
	if (healMatch) spec.selfHeal = Number.parseInt(healMatch[1], 10) || 0;

	const shieldMatch = baseText.match(/받는\s*(?:기술의\s*)?(?:피해|데미지)를?\s*-?(\d+)\s*(?:줄[인이]|경감|감소|적게)/);
	if (shieldMatch) spec.selfShield = Number.parseInt(shieldMatch[1], 10) || 0;

	const weakenMatch =
		baseText.match(
			/상대(?:의)?\s*(?:배틀\s*)?포켓몬(?:이|의)?\s*(?:사용하는\s*기술의\s*|다음\s*(?:턴|차례)?\s*)(?:받는\s*기술의\s*)?(?:공격력|기술\s*피해|피해|데미지)를?\s*-?(\d+)\s*(?:감소|줄인)/
		) ??
		baseText.match(
			/이\s*기술을\s*받은\s*포켓몬이\s*사용하는\s*기술의\s*(?:피해|데미지)는\s*-(\d+)/
		);
	if (weakenMatch) spec.enemyWeaken = Number.parseInt(weakenMatch[1], 10) || 0;

	if (/(?:보호막|방어막|효과)을?\s*(?:무시|계산하지\s*않)/.test(baseText)) {
		spec.ignoreShield = true;
	}

	// 2. 조건부 추뎀 (부상 대상 / 무상처 선제 / 자상 분노)
	const woundedTarget = baseText.match(
		/상대(?:의\s*배틀\s*포켓몬)?(?:가|이)\s*(?:이미\s*)?데미지를?\s*(?:입은\s*상태|받고\s*있)(?:라면|다면).*?\+?(\d+)/
	);
	if (woundedTarget) spec.woundedTargetBonus = Number.parseInt(woundedTarget[1], 10) || 0;

	const fullHpTarget = baseText.match(/상대가\s*무상처\s*상태라면\s*\+?(\d+)/);
	if (fullHpTarget) spec.fullHpTargetBonus = Number.parseInt(fullHpTarget[1], 10) || 0;

	const selfWounded = baseText.match(/이\s*포켓몬이\s*데미지를?\s*(?:입고|받고)\s*있다면.*?\+?(\d+)/);
	if (selfWounded) spec.selfWoundedBonus = Number.parseInt(selfWounded[1], 10) || 0;

	// 3. 에너지 트래쉬/트래시 & 오버차지(Overcharge)
	const overchargeMatch = baseText.match(/초과\s*에너지를?\s*모두\s*트래[쉬시]하고\s*장당\s*\+?(\d+)/);
	if (overchargeMatch) {
		spec.overchargePerEnergy = Number.parseInt(overchargeMatch[1], 10) || 25;
	} else if (/에너지를?\s*모두\s*트래[쉬시]/.test(baseText)) {
		spec.discardSelfEnergy = 99;
	} else {
		const discardMatch = baseText.match(/에너지를?\s*(\d+)개\s*트래[쉬시]/);
		if (discardMatch) spec.discardSelfEnergy = Number.parseInt(discardMatch[1], 10) || 0;
	}

	// 4. 드로우 / 서치 / 스플래시 / 반동(Recoil) / 반격가시 / 교란
	const drawMatch = baseText.match(/덱에서\s*(?:카드를\s*)?(\d+)장\s*뽑/);
	if (drawMatch) spec.drawCards = Number.parseInt(drawMatch[1], 10) || 0;

	const searchMatch = baseText.match(/기본\s*포켓몬을?\s*(?:랜덤으로\s*)?(\d+)장\s*(?:찾아|패로)/);
	if (searchMatch) spec.searchBasicCount = Number.parseInt(searchMatch[1], 10) || 0;

	const splashMatch = baseText.match(/(?:벤치|전열|다른\s*포켓몬).*?(\d+)\s*(?:스플래시\s*|파도\s*)?(?:피해|데미지)/);
	if (splashMatch && !/수\s*[×xX*]/.test(baseText)) {
		spec.benchSplash = Number.parseInt(splashMatch[1], 10) || 0;
	}

	const recoilMatch = baseText.match(/이\s*포켓몬에게도\s*(\d+)\s*(?:데미지|피해)/);
	if (recoilMatch) spec.selfRecoil = Number.parseInt(recoilMatch[1], 10) || 0;

	const thornsMatch = baseText.match(/반격의\s*가시\s*(\d+)/);
	if (thornsMatch) spec.thornsCounter = Number.parseInt(thornsMatch[1], 10) || 0;

	if (/상대\s*(?:배틀\s*)?포켓몬의?\s*에너지를?\s*1개\s*(?:교란|트래[쉬시]|제거)/.test(baseText)) {
		spec.disruptEnemyEnergy = true;
	}
	if (/세트된?\s*함정.*?1턴\s*봉인/.test(baseText)) {
		spec.sealEnemyTrap = true;
	}
	if (/기절시키면.*?에너지\s*1개를?\s*(?:충전|부착)/.test(baseText)) {
		spec.koBonusEnergy = true;
	}

	// 5. 한국어 공식 원문: 벤치/전열 포켓몬 수 × N 데미지 (예: 피카츄 ex 일렉트릭서클)
	const allyCountMatch = baseText.match(
		/자신의\s*(?:벤치|전열|필드)의?\s*(?:(?:\[([^\]]+)\]|「([^」]+)」)\s*)?포켓몬의?\s*(?:개)?수\s*[×xX*]\s*(\d+)/
	);
	if (allyCountMatch) {
		const elem = mapKoTypeLabel(allyCountMatch[1] ?? allyCountMatch[2]);
		const perAlly = Number.parseInt(allyCountMatch[3], 10) || 20;
		const isAdd = /추가/.test(baseText) && !isMultRaw;
		spec.allyCountScaling = {
			element: elem,
			damagePerAlly: perAlly,
			replaceBase: !isAdd
		};
	}

	// 6. 한국어 공식 원문: 상대에게 붙어 있는 에너지 수/개수 × N 데미지 (예: 사이코키네시스 / 풀묶기)
	const enemyEnergyMatch = baseText.match(
		/상대(?:의)?\s*(?:배틀\s*)?포켓몬에게\s*붙어\s*있는\s*(?:(?:\[[^\]]+\]|「[^」]+」)\s*)?에너지의?\s*(?:개)?수\s*[×xX*]\s*(\d+)/
	);
	if (enemyEnergyMatch) {
		spec.enemyEnergyScaling = Number.parseInt(enemyEnergyMatch[1], 10) || 20;
	}

	// 7. 코인 토스 시스템 (멀티 코인 배율 / 단일 코인 추뎀 / 뒷면 실패)
	const multiCoinMatch = baseText.match(
		/동전을?\s*(\d+)번\s*던져서?\s*앞면(?:이\s*나온|의)?\s*수\s*[×xX*]\s*(\d+)/
	);
	if (multiCoinMatch) {
		const count = Number.parseInt(multiCoinMatch[1], 10) || 2;
		const perHead = Number.parseInt(multiCoinMatch[2], 10) || 20;
		const isAdd = /추가/.test(baseText) && !isMultRaw;
		spec.coinFlips = {
			count,
			damagePerHead: perHead,
			bonusOnHead: 0,
			replaceBase: !isAdd
		};
	} else if (/동전을?\s*(?:1번|한\s*번)?\s*던져서?/.test(baseText)) {
		const singleAddMatch = baseText.match(/앞면이\s*나오면\s*\+?(\d+)\s*(?:추가\s*)?(?:데미지|피해)/);
		const failTails = /뒷면이\s*나오면\s*이\s*기술은?\s*실패/.test(baseText);
		if (singleAddMatch) {
			spec.coinFlips = {
				count: 1,
				damagePerHead: 0,
				bonusOnHead: Number.parseInt(singleAddMatch[1], 10) || 20,
				replaceBase: false
			};
		} else if (failTails) {
			spec.failOnTails = true;
			spec.coinFlips = { count: 1, damagePerHead: 0, bonusOnHead: 0, replaceBase: false };
		}
	}

	// 8. 상태이상 부여 (독 / 화상 / 마비 / 잠듦) — 공명 조건부 문장은 제외하고 기본 기술 텍스트 기준 판별
	const statusMatch = baseText.match(
		/상대(?:의)?\s*(?:배틀\s*)?포켓몬을?\s*(독|화상|마비|잠듦)(?:[과와]\s*(?:독|화상|마비|잠듦))?(?:으로|로|\s*상태로)?\s*만든다/
	);
	if (statusMatch) {
		spec.inflictStatus = KO_STATUS_MAP[statusMatch[1]] ?? null;
		if (/동전을?.*?던져서?\s*앞면이\s*나오면/.test(baseText)) {
			spec.statusRequiresCoinHead = true;
			if (!spec.coinFlips) {
				spec.coinFlips = { count: 1, damagePerHead: 0, bonusOnHead: 0, replaceBase: false };
			}
		}
	}

	// 9. 5대 스타디움 지형 공명 키워드
	if (/\[화산\s*공명\]/.test(text)) spec.resonanceTheme = 'volcano';
	else if (/\[심해\s*공명\]/.test(text)) spec.resonanceTheme = 'abyss-colosseum';
	else if (/\[썬더\s*공명\]/.test(text)) spec.resonanceTheme = 'cyber-thunder';
	else if (/\[성소\s*공명\]/.test(text)) spec.resonanceTheme = 'astral-shrine';
	else if (/\[태고림\s*공명\]/.test(text)) spec.resonanceTheme = 'emerald-grove';

	return spec;
}

const TYPE_QUICK_FLAVOR: Record<string, { prefix: string; finisher: string; status: string }> = {
	Fire: { prefix: '홍련', finisher: '플레어 드라이브', status: '화상' },
	Water: { prefix: '해류', finisher: '하이드로 스트림', status: '잠듦' },
	Grass: { prefix: '신록', finisher: '리프 템페스트', status: '독' },
	Lightning: { prefix: '뇌광', finisher: '볼트 임팩트', status: '마비' },
	Psychic: { prefix: '염동', finisher: '아스트랄 노바', status: '잠듦' },
	Fighting: { prefix: '강격', finisher: '그라운드 브레이커', status: '마비' },
	Darkness: { prefix: '암영', finisher: '나이트메어 팽', status: '독' },
	Metal: { prefix: '강철', finisher: '이지스 캐논', status: '마비' },
	Dragon: { prefix: '용성', finisher: '드래곤 브레스', status: '화상' },
	Colorless: { prefix: '질풍', finisher: '소닉 웨이브', status: '잠듦' }
};

function buildSynthesizedMoveset(
	primaryType: string,
	archetype: CombatArchetype,
	tier: 'basic-light' | 'basic-mid' | 'basic-heavy' | 'stage1' | 'apex',
	seed: number
): NonNullable<TcgCard['attacks']> {
	const flavor = TYPE_QUICK_FLAVOR[primaryType] ?? TYPE_QUICK_FLAVOR.Colorless;
	const resonance = RESONANCE_BY_TYPE[primaryType] ?? RESONANCE_BY_TYPE.Colorless;

	// 1기술 (전술 오프너) — 역할군 정체성 구현
	const quickCost =
		tier === 'apex' || tier === 'basic-heavy' ? [primaryType, 'Colorless'] : [primaryType];
	const baseQuick =
		tier === 'apex' ? 45 : tier === 'stage1' ? 30 : tier === 'basic-heavy' ? 35 : tier === 'basic-mid' ? 20 : 25;

	let quickAttack: NonNullable<TcgCard['attacks']>[number];
	switch (archetype) {
		case 'striker':
			if (seed % 2 === 0) {
				const perHead = Math.max(15, Math.round(baseQuick * 0.8 / 5) * 5);
				quickAttack = {
					name: `${flavor.prefix} 연타`,
					cost: quickCost,
					convertedEnergyCost: quickCost.length,
					damage: `${perHead}×`,
					text: `동전을 2번 던져 앞면의 수 × ${perHead} 데미지를 준다.`
				};
			} else {
				quickAttack = {
					name: `${flavor.prefix} 선제기습`,
					cost: quickCost,
					convertedEnergyCost: quickCost.length,
					damage: String(Math.max(15, baseQuick - 5)),
					text: '상대가 무상처 상태라면 +15 추가 피해를 준다.'
				};
			}
			break;
		case 'bastion':
			quickAttack = {
				name: `${flavor.prefix} 철벽태세`,
				cost: quickCost,
				convertedEnergyCost: quickCost.length,
				damage: String(Math.max(15, baseQuick - 5)),
				text:
					seed % 2 === 0
						? '다음 상대 턴에 받는 피해를 -15 줄이고 반격의 가시 10을 두른다.'
						: `이 포켓몬의 HP를 15 회복하고 받는 피해를 -10 줄인다.`
			};
			break;
		case 'executioner':
			quickAttack = {
				name: `${flavor.prefix} 급소추격`,
				cost: quickCost,
				convertedEnergyCost: quickCost.length,
				damage: String(Math.max(15, baseQuick - 5)),
				text: '상대가 데미지를 입은 상태라면 +15 추가 피해를 준다.'
			};
			break;
		case 'trickster':
			if (seed % 3 === 0) {
				quickAttack = {
					name: `${flavor.prefix} 봉인파`,
					cost: quickCost,
					convertedEnergyCost: quickCost.length,
					damage: String(Math.max(15, baseQuick - 5)),
					text: '상대 세트된 함정 1장을 1턴 봉인하고 상대 포켓몬의 다음 턴 기술 피해를 -10 감소시킨다.'
				};
			} else if (seed % 3 === 1) {
				quickAttack = {
					name: `${flavor.prefix} 교란침`,
					cost: quickCost,
					convertedEnergyCost: quickCost.length,
					damage: String(Math.max(15, baseQuick - 5)),
					text: `동전을 1번 던져 앞면이 나오면 상대 포켓몬을 ${flavor.status} 상태로 만든다.`
				};
			} else {
				quickAttack = {
					name: `${flavor.prefix} 에너지해킹`,
					cost: quickCost,
					convertedEnergyCost: quickCost.length,
					damage: String(Math.max(10, baseQuick - 10)),
					text: '상대 포켓몬의 에너지를 1개 교란하여 제거한다.'
				};
			}
			break;
		case 'engine':
		default:
			quickAttack = {
				name: `${flavor.prefix} 집결신호`,
				cost: quickCost,
				convertedEnergyCost: quickCost.length,
				damage: String(Math.max(15, baseQuick - 5)),
				text:
					seed % 2 === 0
						? '내 덱에서 기본 포켓몬을 1장 찾아 패로 가져온다.'
						: '내 덱에서 카드를 1장 뽑는다.'
			};
			break;
	}

	// 2기술 (주력 피니셔) — 지형 공명 / 오버차지 / 개체수 배율 / 멀티 코인 / 반동 폭딜 조합
	const heavyCost =
		tier === 'apex' || tier === 'basic-heavy'
			? [primaryType, primaryType, 'Colorless']
			: [primaryType, 'Colorless'];
	const baseHeavy =
		tier === 'apex' ? 105 : tier === 'stage1' ? 60 : tier === 'basic-heavy' ? 65 : tier === 'basic-mid' ? 40 : 45;

	let heavyAttack: NonNullable<TcgCard['attacks']>[number];
	const finisherVariant = seed % 4;

	if (archetype === 'executioner' && finisherVariant === 0) {
		const coreDmg = Math.max(30, baseHeavy - 10);
		heavyAttack = {
			name: `오버차지 ${flavor.finisher}`,
			cost: heavyCost,
			convertedEnergyCost: heavyCost.length,
			damage: `${coreDmg}+`,
			text: '초과 에너지를 모두 트래쉬하고 장당 +25 추가 피해를 준다.'
		};
	} else if (archetype === 'engine' && finisherVariant === 1) {
		const baseUnison = tier === 'apex' ? 35 : tier === 'stage1' ? 20 : 15;
		const perAlly = tier === 'apex' ? 25 : tier === 'stage1' ? 15 : 10;
		heavyAttack = {
			name: `${flavor.prefix} 유니즌레이드`,
			cost: heavyCost,
			convertedEnergyCost: heavyCost.length,
			damage: `${baseUnison}+`,
			text: `자신의 필드의 포켓몬의 수 × ${perAlly} 데미지를 추가한다.`
		};
	} else if (archetype === 'striker' && finisherVariant === 2) {
		const recoilBonus = tier === 'apex' ? 25 : 15;
		heavyAttack = {
			name: `돌격 ${flavor.finisher}`,
			cost: heavyCost,
			convertedEnergyCost: heavyCost.length,
			damage: String(baseHeavy + recoilBonus),
			text: '이 포켓몬에게도 15 데미지를 준다.'
		};
	} else {
		// 기본은 5대 스타디움 지형 공명 피니셔!
		heavyAttack = {
			name: flavor.finisher,
			cost: heavyCost,
			convertedEnergyCost: heavyCost.length,
			damage: String(Math.max(35, baseHeavy - 5)),
			text: resonance.desc
		};
	}

	return [quickAttack, heavyAttack];
}

export function ensurePlayableBattleCard(raw: TcgCard): TcgCard {
	const canonical = getCanonicalRebalancedCard(raw.id);
	if (canonical) {
		const keepVariantHolo =
			raw.id.includes('__rev') || (raw.holo && raw.holo.tier > canonical.holo.tier);
		return {
			...canonical,
			id: raw.id,
			...(keepVariantHolo ? { rarity: raw.rarity, holo: raw.holo } : {})
		};
	}

	if (raw.supertype !== 'Pokémon') {
		if (raw.supertype === 'Trainer' && !raw.trainerEffect) {
			return {
				...raw,
				trainerEffect: '내 덱에서 카드를 1장 뽑고 내 배틀 포켓몬의 HP를 20 회복한다.'
			};
		}
		return raw;
	}

	const primaryType = raw.types[0] || 'Colorless';
	const isEx = raw.subtypes.some((s) => ['ex', 'v', 'vmax', 'vstar', 'gx'].includes(s.toLowerCase()));
	const isStage2 = raw.subtypes.some((s) => s.includes('2진화') || s.includes('Stage 2'));
	const isStage1 = raw.subtypes.some((s) => s.includes('1진화') || s.includes('Stage 1'));

	const fallbackHp = isEx ? 140 : isStage2 ? 140 : isStage1 ? 90 : 70;
	const hp = raw.hp && raw.hp > 0 ? raw.hp : fallbackHp;

	const weaknesses = resolveNaturalWeaknesses(primaryType, raw.weaknesses, raw.name);

	const cardWithStats: TcgCard = {
		...raw,
		hp,
		weaknesses
	};

	const archetype = classifyPokemonArchetype(cardWithStats);
	const synthAbility = synthesizeArchetypeAbility(cardWithStats, archetype);
	const abilities =
		raw.abilities && raw.abilities.length > 0
			? raw.abilities
			: synthAbility
				? [synthAbility]
				: undefined;

	if (raw.attacks && raw.attacks.length > 0) {
		return {
			...cardWithStats,
			...(abilities ? { abilities } : {})
		};
	}

	const seed = hashCardSeed(raw.id.split('#')[0] || raw.name);
	const tier =
		isEx || isStage2
			? 'apex'
			: isStage1
				? 'stage1'
				: hp >= 90
					? 'basic-heavy'
					: hp <= 55
						? 'basic-light'
						: 'basic-mid';

	const synthesizedAttacks = buildSynthesizedMoveset(primaryType, archetype, tier, seed);

	return {
		...cardWithStats,
		...(abilities ? { abilities } : {}),
		attacks: synthesizedAttacks
	};
}
```

#### E-3. 대칭 리밸런싱 스타터 3종 & 공용 트레이너즈 8종 정규 카탈로그 · 레벨링 원문 (`src/lib/domain/leveling-system.ts`)
```ts
import { resolveNaturalWeaknesses } from './ability-effects';
import { buildHoloProfile } from './holo-mapper';
import { getBasicEnergyPool } from './pack-engine';
import { TACTICAL_TRAP_CARDS } from './tactical-catalog';
import type {
	BattleLeagueId,
	DeckFormat,
	StarterArchetypeId,
	TcgCard
} from './types';

const KO_IMG = 'https://game.pokemontcgpocket.app/ko/tcgp';

export interface LeagueRuleConfig {
	id: BattleLeagueId;
	minLevel: number;
	format: DeckFormat;
	deckSize: number;
	prizeCount: number;
	initialHandCount: number;
	maxCopiesPerName: number;
	badge: string;
	title: string;
	subtitle: string;
	winExp: number;
	lossExp: number;
}

export const LEAGUE_CONFIGS: Record<BattleLeagueId, LeagueRuleConfig> = {
	rookie20: {
		id: 'rookie20',
		minLevel: 1,
		format: 'pocket20',
		deckSize: 20,
		prizeCount: 3,
		initialHandCount: 4,
		maxCopiesPerName: 2,
		badge: '⚡ 20장 공식 규격',
		title: '20장 공식 아레나',
		subtitle: '덱 20장 고정 · 프라이즈 3장 · 기본 포켓몬 & 함정 심리전',
		winExp: 100,
		lossExp: 50
	}
};

export const LEAGUE_LIST: LeagueRuleConfig[] = [LEAGUE_CONFIGS.rookie20];

/**
 * EXP required to advance from `level` to `level + 1`:
 * Lv1->2: 100, Lv2->3: 135, Lv3->4: 170, Lv4->5: 205 (Cumulative Lv.5 = 610 EXP)
 */
export function getExpRequiredForNextLevel(level: number): number {
	return 100 + Math.max(0, level - 1) * 35;
}

export function computeLevelFromTotalExp(totalExp: number): {
	level: number;
	currentLevelExp: number;
	nextLevelExp: number;
	progressPercent: number;
} {
	let remaining = Math.max(0, Math.floor(totalExp));
	let level = 1;
	while (level < 50) {
		const req = getExpRequiredForNextLevel(level);
		if (remaining < req) {
			return {
				level,
				currentLevelExp: remaining,
				nextLevelExp: req,
				progressPercent: Math.min(100, Math.round((remaining / req) * 100))
			};
		}
		remaining -= req;
		level += 1;
	}
	return {
		level: 50,
		currentLevelExp: remaining,
		nextLevelExp: getExpRequiredForNextLevel(50),
		progressPercent: 100
	};
}

export function getCumulativeExpForLevel(targetLevel: number): number {
	let sum = 0;
	for (let lv = 1; lv < targetLevel; lv += 1) {
		sum += getExpRequiredForNextLevel(lv);
	}
	return sum;
}

export function getHighestUnlockedLeague(_level = 1): LeagueRuleConfig {
	return LEAGUE_CONFIGS.rookie20;
}

export function getTrainerTitle(level: number): string {
	if (level >= 15) return '전설의 챔피언 트레이너';
	if (level >= 10) return '베테랑 택티컬 마스터';
	if (level >= 5) return '공인 체육관 도전자';
	return '태초마을 신예 트레이너';
}

function makeBattleReadyKoCard(spec: {
	id: string;
	setId: string;
	setName?: string;
	num: string;
	imgPath?: string;
	name: string;
	supertype: TcgCard['supertype'];
	subtypes: string[];
	hp?: number;
	types?: string[];
	evolvesFrom?: string;
	rarity: string;
	retreat?: number;
	weakness?: string | string[];
	trainerEffect?: string;
	abilities?: TcgCard['abilities'];
	attacks?: TcgCard['attacks'];
}): TcgCard {
	const basePath = spec.imgPath ?? `${spec.setId}/${spec.num}`;
	const images = {
		small: `${KO_IMG}/${basePath}/low.webp`,
		large: `${KO_IMG}/${basePath}/high.webp`
	};
	const isItemCard =
		spec.supertype === 'Trainer' &&
		spec.subtypes.some((s) => s === '아이템' || s === 'Item');
	return {
		id: spec.id,
		setId: spec.setId,
		setName: spec.setName ?? '최강의 유전자',
		cardSource: 'ko-pocket',
		detailsLoaded: true,
		name: spec.name,
		number: spec.num,
		supertype: spec.supertype,
		subtypes: spec.subtypes,
		hp: spec.hp,
		types: spec.types ?? [],
		evolvesFrom: spec.evolvesFrom,
		trainerEffect: spec.trainerEffect,
		abilities: spec.abilities,
		rules: isItemCard ? ['아이템은 자신의 차례에 몇 장이라도 사용할 수 있다.'] : undefined,
		attacks: spec.attacks ?? [],
		weaknesses:
			spec.supertype === 'Pokémon'
				? resolveNaturalWeaknesses(spec.types?.[0], spec.weakness, spec.name)
				: [],
		resistances: [],
		convertedRetreatCost: spec.retreat ?? 1,
		rarity: spec.rarity,
		images,
		holo: buildHoloProfile(
			{
				id: spec.id,
				name: spec.name,
				supertype: spec.supertype,
				subtypes: spec.subtypes,
				number: spec.num,
				rarity: spec.rarity,
				images
			},
			spec.setId
		)
	};
}

// ── 공용 트레이너즈 카드 (프로모 P-A 실제 해시 아트워크 & A1 서포트) ──
export const CARD_PROF_RESEARCH = makeBattleReadyKoCard({
	id: 'P-A-007',
	setId: 'P-A',
	setName: '프로모-A',
	num: '007',
	imgPath: 'P-A/007/92f90e05b03ef41e',
	name: '박사의 연구',
	supertype: 'Trainer',
	subtypes: ['서포트'],
	rarity: '♦2',
	trainerEffect: '내 덱을 위에서부터 2장 뽑아 손패에 추가한다.'
});

export const CARD_POKE_BALL = makeBattleReadyKoCard({
	id: 'P-A-005',
	setId: 'P-A',
	setName: '프로모-A',
	num: '005',
	imgPath: 'P-A/005/bec2b4436bb1c633',
	name: '몬스터볼',
	supertype: 'Trainer',
	subtypes: ['아이템'],
	rarity: '♦1',
	trainerEffect: '내 덱에서 기본 포켓몬을 무작위로 1장 찾아 손패로 가져온다.'
});

export const CARD_POTION = makeBattleReadyKoCard({
	id: 'P-A-001',
	setId: 'P-A',
	setName: '프로모-A',
	num: '001',
	imgPath: 'P-A/001/5b835e9c4a067eff',
	name: '상처약',
	supertype: 'Trainer',
	subtypes: ['아이템'],
	rarity: '♦1',
	trainerEffect: '내 배틀 포켓몬의 HP를 20 회복한다.'
});

export const CARD_BLAINE = makeBattleReadyKoCard({
	id: 'A1-221',
	setId: 'A1',
	num: '221',
	name: '강연',
	supertype: 'Trainer',
	subtypes: ['서포트'],
	rarity: '♦2',
	trainerEffect: '이 차례에 내 불꽃 포켓몬이 상대 배틀 포켓몬에게 주는 기술 데미지를 +30 한다.'
});

export const CARD_MISTY = makeBattleReadyKoCard({
	id: 'A1-220',
	setId: 'A1',
	num: '220',
	name: '이슬',
	supertype: 'Trainer',
	subtypes: ['서포트'],
	rarity: '♦2',
	trainerEffect: '내 배틀 물 포켓몬에게 물 에너지를 1개 즉시 가속 부착한다.'
});

export const CARD_ERIKA = makeBattleReadyKoCard({
	id: 'A1-219',
	setId: 'A1',
	num: '219',
	name: '민화',
	supertype: 'Trainer',
	subtypes: ['서포트'],
	rarity: '♦2',
	trainerEffect: '내 배틀 포켓몬의 HP를 50 회복하고 특수상태를 모두 회복한다.'
});

export const CARD_GIOVANNI = makeBattleReadyKoCard({
	id: 'A1-223',
	setId: 'A1',
	num: '223',
	name: '비주기',
	supertype: 'Trainer',
	subtypes: ['서포트'],
	rarity: '♦2',
	trainerEffect: '이 차례에 내 포켓몬이 상대 배틀 포켓몬에게 주는 기술 데미지를 +20 한다.'
});

export const CARD_SABRINA = makeBattleReadyKoCard({
	id: 'A1-225',
	setId: 'A1',
	num: '225',
	name: '초련',
	supertype: 'Trainer',
	subtypes: ['서포트'],
	rarity: '♦2',
	trainerEffect: '상대 배틀 포켓몬을 벤치 포켓몬과 교체하고 내 덱에서 1장 뽑는다.'
});

// ── 1) 🔥 파이리 노말 스타터 카드 풀 (전원 ♦1 노말 기본 포켓몬) ──
const FIRE_CARDS = {
	charmander: makeBattleReadyKoCard({
		id: 'A1-033',
		setId: 'A1',
		num: '033',
		name: '파이리',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 70,
		types: ['Fire'],
		rarity: '♦1',
		retreat: 1,
		weakness: ['Water', 'Fighting'],
		attacks: [
			{ name: '불꽃세례', cost: ['Fire'], convertedEnergyCost: 1, damage: '25' },
			{
				name: '화염꼬리',
				cost: ['Fire', 'Colorless'],
				convertedEnergyCost: 2,
				damage: '40',
				text: '[화산 공명] 홍련섬 체육관에서는 +10 추가 피해 및 50% 확률로 화상을 입힌다.'
			}
		]
	}),
	growlithe: makeBattleReadyKoCard({
		id: 'A1-039',
		setId: 'A1',
		num: '039',
		name: '가디',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 70,
		types: ['Fire'],
		rarity: '♦1',
		retreat: 1,
		weakness: 'Water',
		attacks: [
			{
				name: '물기',
				cost: ['Colorless'],
				convertedEnergyCost: 1,
				damage: '20',
				text: '상대가 데미지를 입은 상태라면 +5 추가 피해를 준다.'
			},
			{
				name: '오버차지 화염돌진',
				cost: ['Fire', 'Colorless'],
				convertedEnergyCost: 2,
				damage: '35+',
				text: '초과 에너지를 모두 트래쉬하고 장당 +25 추가 피해를 준다.'
			}
		]
	}),
	ponyta: makeBattleReadyKoCard({
		id: 'A1-042',
		setId: 'A1',
		num: '042',
		name: '포니타',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 60,
		types: ['Fire'],
		rarity: '♦1',
		retreat: 1,
		weakness: 'Water',
		attacks: [
			{
				name: '불꽃질주',
				cost: ['Fire'],
				convertedEnergyCost: 1,
				damage: '20+',
				text: '동전을 1번 던져 앞면이 나오면 +15 추가 피해를 준다.'
			}
		]
	}),
	sizzlipede: makeBattleReadyKoCard({
		id: 'A1-051',
		setId: 'A1',
		num: '051',
		name: '태우지네',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 60,
		types: ['Fire'],
		rarity: '♦1',
		retreat: 1,
		weakness: ['Water', 'Lightning'],
		abilities: [
			{
				name: '열기 외피',
				type: '유언 특성',
				text: '이 포켓몬이 상대 공격으로 기절할 때, 공격한 상대 포켓몬을 화상 상태로 만든다.'
			}
		],
		attacks: [
			{
				name: '열기감기',
				cost: ['Fire'],
				convertedEnergyCost: 1,
				damage: '20',
				text: '상대 포켓몬의 다음 턴 기술 피해를 -10 감소시킨다.'
			}
		]
	})
};

// ── 2) 💧 꼬부기 노말 스타터 카드 풀 (전원 ♦1 노말 기본 포켓몬) ──
const WATER_CARDS = {
	squirtle: makeBattleReadyKoCard({
		id: 'A1-053',
		setId: 'A1',
		num: '053',
		name: '꼬부기',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 70,
		types: ['Water'],
		rarity: '♦1',
		retreat: 1,
		weakness: ['Grass', 'Lightning'],
		attacks: [
			{
				name: '등껍질물대포',
				cost: ['Water'],
				convertedEnergyCost: 1,
				damage: '20',
				text: '다음 상대 턴에 이 포켓몬이 받는 피해를 -10 줄인다.'
			},
			{
				name: '파도타기',
				cost: ['Water', 'Colorless'],
				convertedEnergyCost: 2,
				damage: '40',
				text: '[심해 공명] 블루시티 체육관에서는 +10 추가 피해 및 상대 다른 포켓몬에게 15 파도 피해를 준다.'
			}
		]
	}),
	poliwag: makeBattleReadyKoCard({
		id: 'A1-059',
		setId: 'A1',
		num: '059',
		name: '발챙이',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 60,
		types: ['Water'],
		rarity: '♦1',
		retreat: 1,
		weakness: ['Grass', 'Lightning'],
		attacks: [
			{
				name: '연속거품',
				cost: ['Water'],
				convertedEnergyCost: 1,
				damage: '15+',
				text: '동전을 1번 던져 앞면이 나오면 +15 추가 피해를 준다.'
			}
		]
	}),
	shellder: makeBattleReadyKoCard({
		id: 'A1-066',
		setId: 'A1',
		num: '066',
		name: '셀러',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 70,
		types: ['Water'],
		rarity: '♦1',
		retreat: 1,
		weakness: ['Grass', 'Lightning'],
		attacks: [
			{
				name: '혀로핥기',
				cost: ['Water'],
				convertedEnergyCost: 1,
				damage: '20',
				text: '상대 포켓몬의 다음 턴 기술 피해를 -5 감소시킨다.'
			},
			{
				name: '얼음껍질',
				cost: ['Water', 'Colorless'],
				convertedEnergyCost: 2,
				damage: '35',
				text: '동전을 1번 던져 앞면이 나오면 상대 포켓몬을 마비 상태로 만든다.'
			}
		]
	}),
	staryu: makeBattleReadyKoCard({
		id: 'A1-074',
		setId: 'A1',
		num: '074',
		name: '별가사리',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 60,
		types: ['Water'],
		rarity: '♦1',
		retreat: 0,
		weakness: ['Grass', 'Lightning'],
		abilities: [
			{
				name: '순풍의 별빛',
				type: '오라 특성',
				text: '이 포켓몬이 앞면으로 필드에 있는 한, 내 포켓몬의 후퇴 비용이 -1 줄어들고 1에너지 기술 피해를 +5 증가시킨다. (동명 특성 중복 불가)'
			}
		],
		attacks: [
			{
				name: '스피드스타',
				cost: ['Water'],
				convertedEnergyCost: 1,
				damage: '20',
				text: '상대의 임시 보호막을 무시하고 타격한다.'
			}
		]
	})
};

// ── 3) 🌿 이상해씨 노말 스타터 카드 풀 (전원 ♦1 노말 기본 포켓몬) ──
const GRASS_CARDS = {
	bulbasaur: makeBattleReadyKoCard({
		id: 'A1-001',
		setId: 'A1',
		num: '001',
		name: '이상해씨',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 70,
		types: ['Grass'],
		rarity: '♦1',
		retreat: 1,
		weakness: ['Fire', 'Darkness'],
		attacks: [
			{
				name: '흡수덩굴',
				cost: ['Grass'],
				convertedEnergyCost: 1,
				damage: '20',
				text: '이 포켓몬의 HP를 10 회복한다.'
			},
			{
				name: '씨폭탄',
				cost: ['Grass', 'Colorless'],
				convertedEnergyCost: 2,
				damage: '40',
				text: '[태고림 공명] 무지개시티 체육관에서는 +10 추가 피해 및 내 필드 포켓몬 전원의 HP를 15 회복한다.'
			}
		]
	}),
	caterpie: makeBattleReadyKoCard({
		id: 'A1-005',
		setId: 'A1',
		num: '005',
		name: '캐터피',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 60,
		types: ['Grass'],
		rarity: '♦1',
		retreat: 1,
		weakness: ['Fire', 'Lightning'],
		abilities: [
			{
				name: '생명의 고치',
				type: '유언 특성',
				text: '이 포켓몬이 상대 공격으로 기절할 때, 내 덱에서 카드를 1장 뽑는다.'
			}
		],
		attacks: [
			{
				name: '친구부르기',
				cost: ['Colorless'],
				convertedEnergyCost: 1,
				damage: '15',
				text: '내 덱에서 기본 포켓몬을 1장 찾아 손패로 가져온다.'
			}
		]
	}),
	oddish: makeBattleReadyKoCard({
		id: 'A1-011',
		setId: 'A1',
		num: '011',
		name: '뚜벅쵸',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 70,
		types: ['Grass'],
		rarity: '♦1',
		retreat: 1,
		weakness: 'Fire',
		attacks: [
			{
				name: '흡수',
				cost: ['Grass'],
				convertedEnergyCost: 1,
				damage: '20',
				text: '이 포켓몬의 HP를 5 회복한다.'
			},
			{
				name: '독빛가루',
				cost: ['Grass', 'Colorless'],
				convertedEnergyCost: 2,
				damage: '30',
				text: '상대의 배틀 포켓몬을 독 상태로 만든다.'
			}
		]
	}),
	bellsprout: makeBattleReadyKoCard({
		id: 'A1-018',
		setId: 'A1',
		num: '018',
		name: '모다피',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 60,
		types: ['Grass'],
		rarity: '♦1',
		retreat: 1,
		weakness: 'Fire',
		attacks: [
			{
				name: '선제덩굴',
				cost: ['Grass'],
				convertedEnergyCost: 1,
				damage: '20',
				text: '상대가 무상처 상태라면 +15 추가 피해를 준다.'
			}
		]
	})
};

const CANONICAL_REBALANCED_CARDS: Record<string, TcgCard> = Object.fromEntries(
	[
		...Object.values(FIRE_CARDS),
		...Object.values(WATER_CARDS),
		...Object.values(GRASS_CARDS),
		CARD_PROF_RESEARCH,
		CARD_POKE_BALL,
		CARD_POTION,
		CARD_BLAINE,
		CARD_MISTY,
		CARD_ERIKA,
		CARD_GIOVANNI,
		CARD_SABRINA
	].map((card) => [card.id, card])
);

export function getCanonicalRebalancedCard(cardId: string): TcgCard | undefined {
	const cleanId = cardId.split('#')[0].replace(/__rev$/, '');
	return CANONICAL_REBALANCED_CARDS[cleanId];
}

export interface StarterDeckPackage {
	id: StarterArchetypeId;
	name: string;
	deckTitle: string;
	partnerName: string;
	aceName: string;
	trapSummary: string;
	upgradeGoalText: string;
	element: 'Fire' | 'Water' | 'Grass';
	emoji: string;
	accentHex: string;
	tagline: string;
	playstyle: string;
	partnerShowcaseCard: TcgCard;
	aceShowcaseCard: TcgCard;
	trapShowcaseCard: TcgCard;
	entries: { card: TcgCard; qty: number }[];
}

export function getStarterDeckPackages(): StarterDeckPackage[] {
	const energies = getBasicEnergyPool();
	const fireEnergy = energies.find((e) => e.types.includes('Fire'))!;
	const waterEnergy = energies.find((e) => e.types.includes('Water'))!;
	const grassEnergy = energies.find((e) => e.types.includes('Grass'))!;

	const normalTraps = TACTICAL_TRAP_CARDS.filter((c) => c.tactical.trapTier === 'normal');
	const trapVeil = normalTraps.find((c) => c.id === 'trap-veil-shield')!;
	const trapSmoke = normalTraps.find((c) => c.id === 'trap-smoke-swap')!;
	const trapSpike = normalTraps.find((c) => c.id === 'trap-spike-snare')!;
	const starterTrapEntries = normalTraps.map((card) => ({ card, qty: 1 }));

	return [
		{
			id: 'charmander',
			name: '파이리 불꽃 스타터',
			deckTitle: '[스타터] 파이리 노말 20장 덱',
			partnerName: '파이리 (♦1 노말 기본)',
			aceName: '가디 ♦1 · 노말 함정 4종',
			trapSummary: '껍질에숨기 · 순간이동 · 충전 · 압정뿌리기',
			upgradeGoalText: '전원 ♦1 노말 구성! 부스터 팩에서 홀로 레어·플립·상위 함정 카드를 모아 강화하세요!',
			element: 'Fire',
			emoji: '🔥',
			accentHex: '#ef4444',
			tagline: '순수 ♦1 노말 기본 포켓몬과 기본 노말 함정으로 다지는 정석 불꽃 스타터',
			playstyle: '파이리·가디·포니타·태우지네 1~2코 속공과 압정뿌리기·상처약·몬스터볼로 초동을 굴립니다.',
			partnerShowcaseCard: FIRE_CARDS.charmander,
			aceShowcaseCard: FIRE_CARDS.growlithe,
			trapShowcaseCard: trapSpike,
			entries: [
				{ card: FIRE_CARDS.charmander, qty: 2 },
				{ card: FIRE_CARDS.growlithe, qty: 2 },
				{ card: FIRE_CARDS.ponyta, qty: 2 },
				{ card: FIRE_CARDS.sizzlipede, qty: 1 },
				...starterTrapEntries,
				{ card: CARD_POTION, qty: 1 },
				{ card: CARD_POKE_BALL, qty: 1 },
				{ card: fireEnergy, qty: 7 }
			]
		},
		{
			id: 'squirtle',
			name: '꼬부기 물 스타터',
			deckTitle: '[스타터] 꼬부기 노말 20장 덱',
			partnerName: '꼬부기 (♦1 노말 기본)',
			aceName: '셀러 ♦1 · 노말 함정 4종',
			trapSummary: '껍질에숨기 · 순간이동 · 충전 · 압정뿌리기',
			upgradeGoalText: '전원 ♦1 노말 구성! 부스터 팩에서 홀로 레어·플립·상위 함정 카드를 모아 강화하세요!',
			element: 'Water',
			emoji: '💧',
			accentHex: '#38bdf8',
			tagline: '순수 ♦1 노말 기본 포켓몬과 순간이동 함정으로 판을 익히는 밸런스 스타터',
			playstyle: '꼬부기·발챙이·셀러·별가사리로 안정적인 전선을 세우고 순간이동·충전으로 운영합니다.',
			partnerShowcaseCard: WATER_CARDS.squirtle,
			aceShowcaseCard: WATER_CARDS.shellder,
			trapShowcaseCard: trapSmoke,
			entries: [
				{ card: WATER_CARDS.squirtle, qty: 2 },
				{ card: WATER_CARDS.poliwag, qty: 2 },
				{ card: WATER_CARDS.shellder, qty: 2 },
				{ card: WATER_CARDS.staryu, qty: 1 },
				...starterTrapEntries,
				{ card: CARD_POTION, qty: 1 },
				{ card: CARD_POKE_BALL, qty: 1 },
				{ card: waterEnergy, qty: 7 }
			]
		},
		{
			id: 'bulbasaur',
			name: '이상해씨 풀 스타터',
			deckTitle: '[스타터] 이상해씨 노말 20장 덱',
			partnerName: '이상해씨 (♦1 노말 기본)',
			aceName: '뚜벅쵸 ♦1 · 노말 함정 4종',
			trapSummary: '껍질에숨기 · 순간이동 · 충전 · 압정뿌리기',
			upgradeGoalText: '전원 ♦1 노말 구성! 부스터 팩에서 홀로 레어·플립·상위 함정 카드를 모아 강화하세요!',
			element: 'Grass',
			emoji: '🌿',
			accentHex: '#22c55e',
			tagline: '순수 ♦1 노말 기본 포켓몬과 껍질에숨기로 버티며 배우는 수비형 스타터',
			playstyle: '이상해씨·캐터피·뚜벅쵸·모다피로 전열을 유지하고 상처약과 껍질에숨기(-30)로 받아칩니다.',
			partnerShowcaseCard: GRASS_CARDS.bulbasaur,
			aceShowcaseCard: GRASS_CARDS.oddish,
			trapShowcaseCard: trapVeil,
			entries: [
				{ card: GRASS_CARDS.bulbasaur, qty: 2 },
				{ card: GRASS_CARDS.oddish, qty: 2 },
				{ card: GRASS_CARDS.bellsprout, qty: 2 },
				{ card: GRASS_CARDS.caterpie, qty: 1 },
				...starterTrapEntries,
				{ card: CARD_POTION, qty: 1 },
				{ card: CARD_POKE_BALL, qty: 1 },
				{ card: grassEnergy, qty: 7 }
			]
		}
	];
}
```

#### E-4. 전술 카드 27종(플립 10 · 함정 12 · 필드 5) 전수 카탈로그 원문 (`src/lib/domain/tactical-catalog.ts`)
```ts
import type { StadiumThemeId } from '#lib/components/battle/battle-vfx';
import { resolveNaturalWeaknesses } from './ability-effects';
import { buildHoloProfile } from './holo-mapper';
import type { TcgCard } from './types';

export type TacticalCardKind = 'flip-monster' | 'trap' | 'field' | 'standard';
export type TrapTier = 'normal' | 'rare' | 'ultra';
export type TrapTrigger = 'on-attack' | 'on-summon' | 'free-chain';

export type FlipEffectId =
	| 'gastly-peek-seal'
	| 'kadabra-drain'
	| 'voltorb-spark'
	| 'electrode-emp'
	| 'bulbasaur-spore'
	| 'psyduck-headache'
	| 'vulpix-wisp'
	| 'diglett-ambush'
	| 'meowth-payday'
	| 'ditto-morph';

export type TrapEffectId =
	| 'veil-shield'
	| 'smoke-swap'
	| 'emergency-capsule'
	| 'spike-snare'
	| 'mirror-coat-prism'
	| 'gravity-chain'
	| 'trap-jammer'
	| 'lunar-cloak'
	| 'ultra-mirror-force'
	| 'ultra-feather-storm'
	| 'ultra-judgment-bolt'
	| 'ultra-torrential-cataclysm';

export type FieldEffectId =
	| 'field-volcano'
	| 'field-abyss'
	| 'field-cyber'
	| 'field-astral'
	| 'field-emerald';

export interface TacticalCardMeta {
	kind: TacticalCardKind;
	cpCost: number;
	// Flip monster spec
	flipId?: FlipEffectId;
	flipTitle?: string;
	flipEffect?: string;
	activeFlipBonus?: string;
	// Trap card spec
	trapId?: TrapEffectId;
	trapTier?: TrapTier;
	trapTrigger?: TrapTrigger;
	trapEffect?: string;
	aceLimitOne?: boolean;
	// Field card spec
	fieldId?: FieldEffectId;
	fieldElement?: string;
	stadiumTheme?: StadiumThemeId;
	fieldEffect?: string;
}

export interface TacticalCard extends TcgCard {
	tactical: TacticalCardMeta;
}

const KO_IMG = 'https://game.pokemontcgpocket.app/ko/tcgp';

function imgPair(setPath: string): { small: string; large: string } {
	return {
		small: `${KO_IMG}/${setPath}/low.webp`,
		large: `${KO_IMG}/${setPath}/high.webp`
	};
}

function makeFlipMonster(spec: {
	id: string;
	imgPath: string;
	name: string;
	hp: number;
	type: string;
	weakness: string | string[];
	rarity: string;
	retreat: number;
	cpCost: number;
	flipId: FlipEffectId;
	flipTitle: string;
	flipEffect: string;
	activeFlipBonus: string;
	attacks: NonNullable<TcgCard['attacks']>;
}): TacticalCard {
	const images = imgPair(spec.imgPath);
	const subtypes = ['기본', '🔄플립'];
	return {
		id: spec.id,
		setId: 'TACTICAL',
		setName: '택티컬 플립 컬렉션',
		cardSource: 'ko-pocket',
		detailsLoaded: true,
		name: spec.name,
		supertype: 'Pokémon',
		subtypes,
		hp: spec.hp,
		types: [spec.type],
		rarity: spec.rarity,
		attacks: spec.attacks,
		weaknesses: resolveNaturalWeaknesses(spec.type, spec.weakness, spec.name),
		retreatCost: Array(spec.retreat).fill('Colorless'),
		convertedRetreatCost: spec.retreat,
		number: spec.id,
		artist: 'Poké-Holo Tactical',
		trainerEffect: `[🔄 FLIP: ${spec.flipTitle}] ${spec.flipEffect} / [✨ 능동 반전 보너스] ${spec.activeFlipBonus}`,
		images,
		holo: buildHoloProfile(
			{
				id: spec.id,
				name: spec.name,
				number: spec.id,
				rarity: spec.rarity === '♦2' ? 'rare holo reverse holo' : spec.rarity,
				supertype: 'Pokémon',
				subtypes,
				images
			},
			'TACTICAL',
			{ forceReverseHolo: true }
		),
		tactical: {
			kind: 'flip-monster',
			cpCost: spec.cpCost,
			flipId: spec.flipId,
			flipTitle: spec.flipTitle,
			flipEffect: spec.flipEffect,
			activeFlipBonus: spec.activeFlipBonus
		}
	};
}

function makeTrapCard(spec: {
	id: string;
	code: string;
	imgPath: string;
	name: string;
	englishName: string;
	tier: TrapTier;
	trigger: TrapTrigger;
	rarity: string;
	cpCost: number;
	effect: string;
	flavorText: string;
	aceLimitOne?: boolean;
}): TacticalCard {
	const images = imgPair(spec.imgPath);
	const tierLabel =
		spec.tier === 'ultra' ? '울트라 함정' : spec.tier === 'rare' ? '레어 함정' : '노말 함정';
	const subtypes = ['함정', tierLabel];
	const holoSourceRarity =
		spec.tier === 'ultra'
			? spec.rarity === '왕관'
				? '왕관'
				: 'rare rainbow'
			: spec.tier === 'rare'
				? 'rare holo cosmos'
				: '♦1';
	const rules = [
		'함정 존에 반드시 뒷면으로 세트하며, 세트한 첫 번째 차례에는 발동할 수 없습니다.',
		...(spec.aceLimitOne
			? ['[ACE 울트라 함정] 이 카드는 덱에 1장만 넣을 수 있는 필살 에이스 함정입니다.']
			: [])
	];
	return {
		id: spec.id,
		setId: 'TACTICAL',
		setName: '택티컬 트랩 아스날',
		cardSource: 'ko-pocket',
		detailsLoaded: true,
		name: spec.name,
		englishName: spec.englishName,
		supertype: 'Trainer',
		subtypes,
		types: ['Psychic'],
		rarity: spec.rarity,
		number: spec.code,
		artist: 'Poké-Holo Tactical Studio',
		trainerEffect: spec.effect,
		flavorText: spec.flavorText,
		rules,
		images,
		holo: buildHoloProfile(
			{
				id: spec.id,
				name: spec.name,
				number: spec.code,
				rarity: holoSourceRarity,
				supertype: 'Trainer',
				subtypes,
				images
			},
			'TACTICAL'
		),
		tactical: {
			kind: 'trap',
			cpCost: spec.cpCost,
			trapId: spec.id.replace('trap-', '') as TrapEffectId,
			trapTier: spec.tier,
			trapTrigger: spec.trigger,
			trapEffect: spec.effect,
			aceLimitOne: spec.aceLimitOne
		}
	};
}

function makeFieldCard(spec: {
	id: string;
	fieldId: FieldEffectId;
	imgPath: string;
	name: string;
	element: string;
	stadiumTheme: StadiumThemeId;
	cpCost: number;
	effect: string;
}): TacticalCard {
	const images = imgPair(spec.imgPath);
	const subtypes = ['필드', '스타디움'];
	return {
		id: spec.id,
		setId: 'TACTICAL',
		setName: '택티컬 스타디움 필드',
		cardSource: 'ko-pocket',
		detailsLoaded: true,
		name: spec.name,
		supertype: 'Trainer',
		subtypes,
		types: [spec.element],
		rarity: '★1',
		number: spec.id,
		artist: 'Poké-Holo Tactical',
		trainerEffect: spec.effect,
		images,
		holo: buildHoloProfile(
			{
				id: spec.id,
				name: spec.name,
				number: spec.id,
				rarity: '★1',
				supertype: 'Trainer',
				subtypes,
				images
			},
			'TACTICAL'
		),
		tactical: {
			kind: 'field',
			cpCost: spec.cpCost,
			fieldId: spec.fieldId,
			fieldElement: spec.element,
			stadiumTheme: spec.stadiumTheme,
			fieldEffect: spec.effect
		}
	};
}

/**
 * 1. 플립(FLIP) 효과 포켓몬 리스트 (10종)
 * - 뒷면에서 앞면이 되는 순간(내 턴 직접 반전 & 상대 공격 피격 공통) 무조건 기본 플립 발동
 * - 내 턴에 직접 앞면 전환 시 [능동 반전 보너스] 추가 발동
 */
export const TACTICAL_FLIP_MONSTERS: TacticalCard[] = [
	makeFlipMonster({
		id: 'flip-gastly',
		imgPath: 'A1/120',
		name: '고오스 [FLIP]',
		hp: 60,
		type: 'Psychic',
		weakness: 'Darkness',
		rarity: '♦2',
		retreat: 1,
		cpCost: 4,
		flipId: 'gastly-peek-seal',
		flipTitle: '그림자 간파',
		flipEffect: '상대 함정 존의 세트 카드 1장을 투시 공개하고 이번 턴 발동을 봉인한다.',
		activeFlipBonus: '추가로 상대 전열 포켓몬 1마리의 에너지 1개를 손패로 되돌린다.',
		attacks: [{ name: '도깨비불', cost: ['Psychic'], convertedEnergyCost: 1, damage: '25' }]
	}),
	makeFlipMonster({
		id: 'flip-kadabra',
		imgPath: 'A1/116',
		name: '윤겔라 [FLIP]',
		hp: 80,
		type: 'Psychic',
		weakness: 'Darkness',
		rarity: '♦3',
		retreat: 1,
		cpCost: 5,
		flipId: 'kadabra-drain',
		flipTitle: '염동 역류',
		flipEffect: '에너지가 가장 많은 상대 포켓몬의 부착 에너지 1개를 트래쉬한다.',
		activeFlipBonus: '추가로 내 덱에서 카드를 1장 뽑는다.',
		attacks: [
			{
				name: '마인드잽',
				cost: ['Psychic'],
				convertedEnergyCost: 1,
				damage: '20',
				text: '상대 포켓몬의 다음 턴 기술 피해를 -10 감소시킨다.'
			},
			{ name: '사이코 샷', cost: ['Psychic', 'Colorless'], convertedEnergyCost: 2, damage: '50' }
		]
	}),
	makeFlipMonster({
		id: 'flip-voltorb',
		imgPath: 'A1/099',
		name: '찌리리공 [FLIP]',
		hp: 60,
		type: 'Lightning',
		weakness: 'Fighting',
		rarity: '♦2',
		retreat: 1,
		cpCost: 4,
		flipId: 'voltorb-spark',
		flipTitle: '스파크 지뢰',
		flipEffect: '상대 전열 포켓몬 1마리에게 즉시 25 감전 피해를 준다.',
		activeFlipBonus: '추가로 대상의 주력 기술을 1턴간 오버히트(봉인·약화)시킨다.',
		attacks: [{ name: '전기자석파', cost: ['Lightning'], convertedEnergyCost: 1, damage: '25' }]
	}),
	makeFlipMonster({
		id: 'flip-electrode',
		imgPath: 'A1/235',
		name: '붐볼 [FLIP]',
		hp: 80,
		type: 'Lightning',
		weakness: 'Fighting',
		rarity: '★1',
		retreat: 1,
		cpCost: 5,
		flipId: 'electrode-emp',
		flipTitle: '전자기 펄스',
		flipEffect: '상대 전열의 모든 포켓몬에게 각각 15 광역 피해를 준다.',
		activeFlipBonus: '추가로 자신에게 번개 에너지를 1개 충전한다.',
		attacks: [
			{ name: '롤링볼트', cost: ['Lightning'], convertedEnergyCost: 1, damage: '20' },
			{
				name: '일렉트릭 볼',
				cost: ['Lightning', 'Colorless'],
				convertedEnergyCost: 2,
				damage: '50'
			}
		]
	}),
	makeFlipMonster({
		id: 'flip-bulbasaur',
		imgPath: 'A1/227',
		name: '이상해씨 [FLIP]',
		hp: 70,
		type: 'Grass',
		weakness: 'Fire',
		rarity: '★1',
		retreat: 1,
		cpCost: 3,
		flipId: 'bulbasaur-spore',
		flipTitle: '광합성 포자',
		flipEffect: '내 전열 모든 포켓몬의 HP를 각각 20 회복하고 보호막 +10을 부여한다.',
		activeFlipBonus: '추가로 덱에서 카드를 1장 뽑는다.',
		attacks: [
			{
				name: '흡수덩굴',
				cost: ['Grass'],
				convertedEnergyCost: 1,
				damage: '20',
				text: '이 포켓몬의 HP를 10 회복한다.'
			},
			{ name: '씨폭탄', cost: ['Grass', 'Colorless'], convertedEnergyCost: 2, damage: '40' }
		]
	}),
	makeFlipMonster({
		id: 'flip-psyduck',
		imgPath: 'A1/057',
		name: '고라파덕 [FLIP]',
		hp: 70,
		type: 'Water',
		weakness: 'Lightning',
		rarity: '♦2',
		retreat: 1,
		cpCost: 4,
		flipId: 'psyduck-headache',
		flipTitle: '두통 파동',
		flipEffect: '상대 전열 포켓몬 1마리에게 20 피해를 주고 상대 함정 1장을 1턴 봉인한다.',
		activeFlipBonus: '추가로 자신에게 물 기본 에너지 1개를 부착한다.',
		attacks: [{ name: '물대포', cost: ['Water'], convertedEnergyCost: 1, damage: '25' }]
	}),
	makeFlipMonster({
		id: 'flip-vulpix',
		imgPath: 'A1/037',
		name: '식스테일 [FLIP]',
		hp: 60,
		type: 'Fire',
		weakness: 'Water',
		rarity: '♦2',
		retreat: 1,
		cpCost: 4,
		flipId: 'vulpix-wisp',
		flipTitle: '여우불 환영',
		flipEffect: '상대 주력 포켓몬에게 20 화상 피해를 주고 다음 공격력을 -20 감소시킨다.',
		activeFlipBonus: '추가로 자신에게 불꽃 에너지를 1개 충전한다.',
		attacks: [
			{
				name: '여우불',
				cost: ['Fire'],
				convertedEnergyCost: 1,
				damage: '25',
				text: '상대 포켓몬의 다음 턴 기술 피해를 -5 감소시킨다.'
			}
		]
	}),
	makeFlipMonster({
		id: 'flip-diglett',
		imgPath: 'A1/238',
		name: '디그다 [FLIP]',
		hp: 60,
		type: 'Fighting',
		weakness: 'Grass',
		rarity: '★1',
		retreat: 1,
		cpCost: 3,
		flipId: 'diglett-ambush',
		flipTitle: '땅속 급습',
		flipEffect: '상대 전열에서 가장 남은 HP가 적은 포켓몬에게 20 직격 피해를 준다.',
		activeFlipBonus: '추가로 다음 상대 턴까지 디그다가 받는 피해를 -15 경감한다.',
		attacks: [
			{
				name: '진흙뿌리기',
				cost: ['Fighting'],
				convertedEnergyCost: 1,
				damage: '25',
				text: '이 포켓몬이 데미지를 입고 있다면 +10 추가 피해를 준다.'
			}
		]
	}),
	makeFlipMonster({
		id: 'flip-meowth',
		imgPath: 'A1/246',
		name: '나옹 [FLIP]',
		hp: 60,
		type: 'Colorless',
		weakness: 'Fighting',
		rarity: '★1',
		retreat: 1,
		cpCost: 3,
		flipId: 'meowth-payday',
		flipTitle: '고양이돈받기',
		flipEffect: '즉시 내 덱에서 카드를 1장 뽑는다.',
		activeFlipBonus: '1장 더 뽑아 총 2장을 드로우한다!',
		attacks: [{ name: '할퀴기', cost: ['Colorless'], convertedEnergyCost: 1, damage: '25' }]
	}),
	makeFlipMonster({
		id: 'flip-ditto',
		imgPath: 'A1/247',
		name: '메타몽 [FLIP]',
		hp: 80,
		type: 'Colorless',
		weakness: 'Fighting',
		rarity: '★1',
		retreat: 1,
		cpCost: 5,
		flipId: 'ditto-morph',
		flipTitle: '미러 복제 반격',
		flipEffect: '자신의 피해를 25 회복하고 상대 전열 포켓몬 1마리에 25 반사 피해를 준다.',
		activeFlipBonus: '추가로 자신에게 무색 에너지를 1개 충전한다.',
		attacks: [
			{
				name: '카피잽',
				cost: ['Colorless'],
				convertedEnergyCost: 1,
				damage: '20',
				text: '내 덱에서 카드를 1장 뽑는다.'
			},
			{ name: '변신 태클', cost: ['Colorless', 'Colorless'], convertedEnergyCost: 2, damage: '50' }
		]
	})
];

/**
 * 2. 함정(TRAP) 카드 리스트 — 노말(4) / 레어(4) / 울트라(4) 총 12종
 * - 세트한 첫 턴 발동 불가, 다음 턴부터 내 턴/상대 턴 조건 충족 시 발동
 */
export const TACTICAL_TRAP_CARDS: TacticalCard[] = [
	// === NORMAL TRAPS (노말 등급 · 3~4 CP) ===
	makeTrapCard({
		id: 'trap-veil-shield',
		code: 'TR-01',
		imgPath: 'B1a/093',
		name: '껍질에숨기',
		englishName: 'Withdraw',
		tier: 'normal',
		trigger: 'on-attack',
		rarity: '♦1 노말 함정',
		cpCost: 3,
		effect: '[노말 함정 · 공격 선언 시] 이번 전투에서 내 포켓몬이 받는 피해를 -30 경감한다.',
		flavorText: '단단한 껍질 속으로 몸을 숨기면 어떤 기술도 쉽게 통하지 않는다.'
	}),
	makeTrapCard({
		id: 'trap-smoke-swap',
		code: 'TR-02',
		imgPath: 'A1/115',
		name: '순간이동',
		englishName: 'Teleport',
		tier: 'normal',
		trigger: 'on-attack',
		rarity: '♦1 노말 함정',
		cpCost: 4,
		effect:
			'[노말 함정 · 공격 선언 시] 피격 대상을 내 다른 출전 존 포켓몬으로 교대시키고 받는 피해를 -20 경감한다.',
		flavorText: '위험을 느끼면 자면서도 순간이동해 다른 포켓몬과 자리를 바꾼다.'
	}),
	makeTrapCard({
		id: 'trap-emergency-capsule',
		code: 'TR-03',
		imgPath: 'A1/094',
		name: '충전',
		englishName: 'Charge',
		tier: 'normal',
		trigger: 'free-chain',
		rarity: '♦1 노말 함정',
		cpCost: 4,
		effect:
			'[노말 함정 · 프리체인] 내 출전 존 포켓몬(뒷면 포함) 1마리에게 주력 기본 에너지 1개를 즉시 부착한다.',
		flavorText: '볼의 전기 주머니에 모아 둔 에너지를 필요한 순간에 나눠 준다.'
	}),
	makeTrapCard({
		id: 'trap-spike-snare',
		code: 'TR-04',
		imgPath: 'B1a/095',
		name: '압정뿌리기',
		englishName: 'Spikes',
		tier: 'normal',
		trigger: 'on-summon',
		rarity: '♦1 노말 함정',
		cpCost: 3,
		effect: '[노말 함정 · 상대 소환 시] 방금 출전 존에 소환된 상대 포켓몬에게 즉시 25 피해를 준다.',
		flavorText: '발밑에 뿌려 둔 날카로운 압정이 막 나온 포켓몬을 맞이한다.'
	}),

	// === RARE TRAPS (레어 등급 · 8~9 CP) ===
	makeTrapCard({
		id: 'trap-mirror-coat-prism',
		code: 'TR-05',
		imgPath: 'B1a/084',
		name: '미러코트',
		englishName: 'Mirror Coat',
		tier: 'rare',
		trigger: 'on-attack',
		rarity: '★1 레어 함정',
		cpCost: 9,
		effect:
			'[레어 함정 · 공격 선언 시] 이번 전투에서 받는 피해를 절반(50%)으로 줄이고, 공격한 상대 포켓몬에게 50 반사 피해를 입힌다!',
		flavorText: '빛나는 등껍질이 상대의 기술을 그대로 되받아친다.'
	}),
	makeTrapCard({
		id: 'trap-gravity-chain',
		code: 'TR-06',
		imgPath: 'A1/124',
		name: '사슬묶기',
		englishName: 'Disable',
		tier: 'rare',
		trigger: 'on-summon',
		rarity: '★1 레어 함정',
		cpCost: 8,
		effect:
			'[레어 함정 · 상대 소환 시] 소환된 상대 포켓몬의 에너지 1개를 파괴하고 주력 기술을 1턴 오버히트 봉인한다!',
		flavorText: '최면에 걸린 포켓몬은 방금 쓰려던 기술조차 떠올리지 못한다.'
	}),
	makeTrapCard({
		id: 'trap-trap-jammer',
		code: 'TR-07',
		imgPath: 'A1/074',
		name: '고속스핀',
		englishName: 'Rapid Spin',
		tier: 'rare',
		trigger: 'free-chain',
		rarity: '★1 레어 함정',
		cpCost: 8,
		effect:
			'[레어 함정 · 프리체인] 상대 함정 존에 세트된 카드 1장을 즉시 파괴하고 내 덱에서 카드를 1장 뽑는다.',
		flavorText: '빠르게 회전하며 필드에 깔린 함정을 모조리 튕겨 낸다.'
	}),
	makeTrapCard({
		id: 'trap-lunar-cloak',
		code: 'TR-08',
		imgPath: 'B1a/099',
		name: '달의불빛',
		englishName: 'Moonlight',
		tier: 'rare',
		trigger: 'free-chain',
		rarity: '★1 레어 함정',
		cpCost: 9,
		effect:
			'[레어 함정 · 프리체인] 내 앞면 포켓몬 1마리의 HP를 30 회복하고 다시 뒷면 매복 상태로 덮어 플립 효과를 재장전한다!',
		flavorText: '달빛을 받으며 상처를 치유하고 다시 어둠 속으로 모습을 감춘다.'
	}),

	// === ULTRA TRAPS (울트라 등급 · 18~22 CP · 에이스 1장 제한) ===
	makeTrapCard({
		id: 'trap-ultra-mirror-force',
		code: 'TR-09',
		imgPath: 'B1a/102',
		name: '👑 킹실드',
		englishName: "King's Shield",
		tier: 'ultra',
		trigger: 'on-attack',
		rarity: '★2 울트라 에이스',
		cpCost: 20,
		aceLimitOne: true,
		effect:
			'[울트라 함정 · 공격 선언 시] 상대의 공격을 완전 무효화(피해 0)하고, 공격해온 상대 포켓몬을 즉시 파괴(기절)한다!',
		flavorText: '왕의 방패에 닿은 공격은 그대로 상대에게 되돌아간다.'
	}),
	makeTrapCard({
		id: 'trap-ultra-feather-storm',
		code: 'TR-10',
		imgPath: 'A4/241',
		name: '👑 에어로블라스트',
		englishName: 'Aeroblast',
		tier: 'ultra',
		trigger: 'free-chain',
		rarity: '★2 울트라 에이스',
		cpCost: 18,
		aceLimitOne: true,
		effect:
			'[울트라 함정 · 프리체인] 상대 함정 존의 모든 카드와 상대가 발동한 필드 카드를 싹 다 파괴하고, 파괴한 장수당 상대 주력 몬스터에 15 피해를 준다!',
		flavorText: '깊은 바다에서 날아오른 날갯짓 한 번에 상대의 필드가 텅 빈다.'
	}),
	makeTrapCard({
		id: 'trap-ultra-judgment-bolt',
		code: 'TR-11',
		imgPath: 'A2a/096',
		name: '👑 심판의뭉치',
		englishName: 'Judgment',
		tier: 'ultra',
		trigger: 'free-chain',
		rarity: '★2 울트라 에이스',
		cpCost: 20,
		aceLimitOne: true,
		effect:
			'[울트라 함정 · 프리체인] 상대 출전 존의 포켓몬 1마리를 지정하여 플립 발동 없이 즉시 파괴(기절)한다!',
		flavorText: '하늘에서 쏟아지는 무수한 빛의 구슬은 누구도 피할 수 없다.'
	}),
	makeTrapCard({
		id: 'trap-ultra-torrential-cataclysm',
		code: 'TR-12',
		imgPath: 'A1/286',
		name: '👑 사이코브레이크',
		englishName: 'Psystrike',
		tier: 'ultra',
		trigger: 'on-summon',
		rarity: '왕관',
		cpCost: 19,
		aceLimitOne: true,
		effect:
			'[울트라 함정 · 상대 소환 시] 상대 출전 존의 모든 포켓몬을 앞면 노출시키고 각각 70 광역 피해를 입힌다!',
		flavorText: '실체가 된 염파가 숨어 있던 포켓몬까지 모두 찾아내 공격한다.'
	})
];

/**
 * 3. 중앙 공유 속성 필드(FIELD) 카드 리스트 (5종 · 각 5 CP)
 */
export const TACTICAL_FIELD_CARDS: TacticalCard[] = [
	makeFieldCard({
		id: 'field-volcano-zone',
		fieldId: 'field-volcano',
		imgPath: 'A1/268',
		name: '🌋 홍련섬 체육관',
		element: 'Fire',
		stadiumTheme: 'volcano',
		cpCost: 5,
		effect: '[공유 필드] 양측 불꽃 포켓몬 기술 피해 +15, 불꽃 포켓몬 뒷면 피격 시 피해 -15.'
	}),
	makeFieldCard({
		id: 'field-abyss-zone',
		fieldId: 'field-abyss',
		imgPath: 'A1/267',
		name: '🌊 블루시티 체육관',
		element: 'Water',
		stadiumTheme: 'abyss-colosseum',
		cpCost: 5,
		effect: '[공유 필드] 양측 물 포켓몬 기술 피해 +15, 턴 종료 시 자신의 물 포켓몬 전체 HP 15 회복.'
	}),
	makeFieldCard({
		id: 'field-cyber-zone',
		fieldId: 'field-cyber',
		imgPath: 'A1/273',
		name: '⚡ 갈색시티 체육관',
		element: 'Lightning',
		stadiumTheme: 'cyber-thunder',
		cpCost: 5,
		effect: '[공유 필드] 양측 번개 포켓몬 기술 피해 +15, 번개 포켓몬 플립 시 상대에 15 추가 감전 피해.'
	}),
	makeFieldCard({
		id: 'field-astral-zone',
		fieldId: 'field-astral',
		imgPath: 'A1/272',
		name: '🔮 노랑시티 체육관',
		element: 'Psychic',
		stadiumTheme: 'astral-shrine',
		cpCost: 5,
		effect: '[공유 필드] 양측 초 포켓몬 기술 피해 +15, 자신의 함정 카드 발동 해결 시 1장 드로우.'
	}),
	makeFieldCard({
		id: 'field-emerald-zone',
		fieldId: 'field-emerald',
		imgPath: 'A1/266',
		name: '🌿 무지개시티 체육관',
		element: 'Grass',
		stadiumTheme: 'emerald-grove',
		cpCost: 5,
		effect:
			'[공유 필드] 양측 풀 포켓몬 기술 피해 +15, 풀 포켓몬 소환·플립 시 HP 20 회복 및 보호막 +15 부여.'
	})
];

const TACTICAL_CANONICAL_MAP: Record<string, TacticalCard> = Object.fromEntries(
	[...TACTICAL_FLIP_MONSTERS, ...TACTICAL_TRAP_CARDS, ...TACTICAL_FIELD_CARDS].map((c) => [
		c.id,
		c
	])
);

export function getTacticalCanonicalCard(cardId: string): TacticalCard | undefined {
	const cleanId = cardId.split('#')[0].replace(/__rev$/, '');
	return TACTICAL_CANONICAL_MAP[cleanId];
}

export function estimateStandardCardCp(card: TcgCard): number {
	const existing = (card as Partial<TacticalCard>).tactical;
	if (existing) return existing.cpCost;
	if (card.supertype === 'Energy') return 0;
	if (card.supertype === 'Trainer') return 4;
	const isEx = card.name.endsWith(' ex') || card.subtypes.includes('ex');
	if (isEx) return 20;
	if (card.subtypes.includes('2진화') || card.subtypes.includes('Stage 2')) return 5;
	if (card.subtypes.includes('1진화') || card.subtypes.includes('Stage 1')) return 3;
	return 2;
}

export function wrapAsTacticalCard(card: TcgCard): TacticalCard {
	if ('tactical' in card && (card as TacticalCard).tactical) {
		return card as TacticalCard;
	}
	return {
		...card,
		tactical: {
			kind: 'standard',
			cpCost: estimateStandardCardCp(card)
		}
	};
}
```

---

### 부록 F. 코어 엔진 · 스토어 · 서버 원문

#### F-1. 덱 검증기 (`src/lib/domain/deck-validator.ts`)
```ts
import type { Deck60, DeckFormat, DeckValidationResult, TcgCard } from './types';

export const POCKET_DECK_SIZE = 20;
export const POCKET_MAX_COPIES_PER_NAME = 2;

export function getDeckFormatSpec(_format?: DeckFormat): {
	targetSize: number;
	maxCopiesPerName: number;
	prizeCount: number;
	label: string;
	shortLabel: string;
} {
	return {
		targetSize: POCKET_DECK_SIZE,
		maxCopiesPerName: POCKET_MAX_COPIES_PER_NAME,
		prizeCount: 3,
		label: '공식 20장 배틀 덱',
		shortLabel: '20장 공식'
	};
}

export function isBasicEnergyCard(card: TcgCard): boolean {
	return (
		card.supertype === 'Energy' &&
		(card.id.startsWith('basic-energy-') ||
			card.subtypes.includes('Basic') ||
			card.subtypes.includes('기본') ||
			card.name.startsWith('기본 ') ||
			card.name.startsWith('Basic '))
	);
}

export function isUltraAceTrapCard(card: TcgCard): boolean {
	const tactical = (
		card as TcgCard & {
			tactical?: { kind?: string; trapTier?: string; aceLimitOne?: boolean };
		}
	).tactical;
	return Boolean(
		tactical?.aceLimitOne ||
			tactical?.trapTier === 'ultra' ||
			card.subtypes.includes('울트라 함정')
	);
}

/**
 * Validates 'pocket20' (20장 공식 덱: 정확히 20장, 기본 포켓몬 1장+, 동일 이름 2장 제한·기본 에너지 무제한, 찬란한/ACE SPEC/ACE 울트라 함정 1장 제한)
 */
export function validateDeckByFormat(
	deck: Deck60,
	cardLookup: Map<string, TcgCard>,
	overrideFormat?: DeckFormat
): DeckValidationResult {
	const format: DeckFormat = overrideFormat ?? deck.format ?? 'pocket20';
	const spec = getDeckFormatSpec(format);
	const { targetSize, maxCopiesPerName } = spec;

	let totalCards = 0;
	let basicPokemonCount = 0;
	let pokemonCount = 0;
	let trainerCount = 0;
	let energyCount = 0;
	let radiantCount = 0;
	let aceSpecCount = 0;
	let ultraTrapCount = 0;

	const countByName = new Map<string, { count: number; isBasicEnergy: boolean }>();
	const errors: string[] = [];

	for (const [cardId, qty] of Object.entries(deck.cards)) {
		if (qty <= 0) continue;
		const card = cardLookup.get(cardId);
		totalCards += qty;
		if (!card) continue;

		const isBasicEnergy = isBasicEnergyCard(card);

		if (card.supertype === 'Pokémon') {
			pokemonCount += qty;
			if (
				card.subtypes.includes('Basic') ||
				card.subtypes.includes('기본') ||
				(!card.evolvesFrom &&
					!card.subtypes.some((s) => s.includes('Stage') || s.includes('진화')))
			) {
				basicPokemonCount += qty;
			}
			if (card.subtypes.includes('Radiant') || card.name.startsWith('찬란한 ')) {
				radiantCount += qty;
			}
		} else if (card.supertype === 'Trainer') {
			trainerCount += qty;
		} else if (card.supertype === 'Energy') {
			energyCount += qty;
		}

		if (card.subtypes.includes('ACE SPEC') || card.rarity.toLowerCase().includes('ace spec')) {
			aceSpecCount += qty;
		}
		if (isUltraAceTrapCard(card)) {
			ultraTrapCount += qty;
		}

		const prev = countByName.get(card.name) ?? { count: 0, isBasicEnergy };
		countByName.set(card.name, {
			count: prev.count + qty,
			isBasicEnergy: prev.isBasicEnergy && isBasicEnergy
		});
	}

	if (totalCards !== targetSize) {
		errors.push(`${spec.label}은 정확히 ${targetSize}장이어야 합니다 (현재 ${totalCards}장).`);
	}
	if (basicPokemonCount < 1) {
		errors.push('배틀 시작을 위해 기본 포켓몬이 최소 1장 이상 포함되어야 합니다.');
	}
	for (const [name, info] of countByName.entries()) {
		if (!info.isBasicEnergy && info.count > maxCopiesPerName) {
			errors.push(
				`동일 이름 카드 '${name}'은 최대 ${maxCopiesPerName}장까지만 넣을 수 있습니다 (현재 ${info.count}장).`
			);
		}
	}
	if (radiantCount > 1) {
		errors.push(`찬란한 포켓몬은 덱에 1장만 포함할 수 있습니다 (현재 ${radiantCount}장).`);
	}
	if (aceSpecCount > 1) {
		errors.push(`ACE SPEC 카드는 덱에 1장만 포함할 수 있습니다 (현재 ${aceSpecCount}장).`);
	}
	if (ultraTrapCount > 1) {
		errors.push(
			`ACE 울트라 함정 카드는 덱 전체에 최대 1장만 포함할 수 있습니다 (현재 ${ultraTrapCount}장).`
		);
	}

	return {
		valid: errors.length === 0,
		format,
		targetSize,
		maxCopiesPerName,
		totalCards,
		basicPokemonCount,
		pokemonCount,
		trainerCount,
		energyCount,
		errors
	};
}

export function validateStandardDeck60(
	deck: Deck60,
	cardLookup: Map<string, TcgCard>
): DeckValidationResult {
	return validateDeckByFormat(deck, cardLookup, deck.format ?? 'pocket20');
}
```

#### F-2. 클래식 배틀 엔진 (`src/lib/domain/battle-engine.ts`)
```ts
import type { StadiumThemeId } from '#lib/components/battle/battle-vfx';
import {
	getActiveAbilitySpecs,
	resolveNaturalWeaknesses,
	type SpecialCondition
} from './ability-effects';
import {
	ensurePlayableBattleCard,
	parseAttackBonusSpec,
	resolveResonanceEffect,
	rollCoinFlips
} from './attack-effects';
import { buildHoloProfile } from './holo-mapper';
import { getStarterDeckPackages, LEAGUE_CONFIGS } from './leveling-system';
import { getBasicEnergyPool } from './pack-engine';
import type { BattleLeagueId, TcgCard } from './types';

export { ensurePlayableBattleCard };

export type PlayerId = 'p1' | 'p2';
export type SpecialStatus = SpecialCondition;

export interface FieldPokemon {
	instanceId: string;
	card: TcgCard;
	damage: number;
	attachedEnergies: string[];
	status: SpecialStatus;
	playedTurn: number;
	evolvedThisTurn: boolean;
	tempShield?: number;
	nextAttackDebuff?: number;
	thornsDamage?: number;
}

export interface BattlePlayerState {
	id: PlayerId;
	name: string;
	rankLabel: string;
	avatarEmoji: string;
	active: FieldPokemon | null;
	bench: FieldPokemon[];
	hand: TcgCard[];
	deck: TcgCard[];
	prizes: TcgCard[];
	discard: TcgCard[];
	turnDamageBoost: number;
	fireDamageBoost: number;
	lastEmote?: string;
}

export interface BattleLogItem {
	id: string;
	turn: number;
	actor: PlayerId | 'system';
	text: string;
	highlight?: 'attack' | 'ko' | 'trainer' | 'rule';
}

export interface BattleMatchState {
	roomId: string;
	mode: 'online-sim' | 'local-pvp';
	leagueId: BattleLeagueId;
	deckSize: number;
	initialPrizes: number;
	usingDeckName: string;
	isRentalDeck: boolean;
	rewardGranted: boolean;
	turnNumber: number;
	activePlayer: PlayerId;
	firstPlayer: PlayerId;
	energyAttachedThisTurn: boolean;
	supporterUsedThisTurn: boolean;
	retreatedThisTurn: boolean;
	winner: PlayerId | null;
	winReason: string | null;
	lastHitBanner: string | null;
	stadiumTheme?: StadiumThemeId;
	lastCoinResults?: boolean[];
	lastEffectBadges?: string[];
	lastFinalDamage?: number;
	lastHitWeakness?: boolean;
	awaitingPromoteFor: PlayerId | null;
	p1: BattlePlayerState;
	p2: BattlePlayerState;
	logs: BattleLogItem[];
}

const KO_IMG = 'https://game.pokemontcgpocket.app/ko/tcgp';

function makeKoCard(spec: {
	id: string;
	setId: string;
	num: string;
	name: string;
	supertype: TcgCard['supertype'];
	subtypes: string[];
	hp?: number;
	types?: string[];
	evolvesFrom?: string;
	rarity: string;
	retreat?: number;
	weakness?: string;
	trainerEffect?: string;
	attacks?: TcgCard['attacks'];
}): TcgCard {
	const images = {
		small: `${KO_IMG}/${spec.setId}/${spec.num}/low.webp`,
		large: `${KO_IMG}/${spec.setId}/${spec.num}/high.webp`
	};
	return {
		id: spec.id,
		setId: spec.setId,
		setName: '최강의 유전자',
		cardSource: 'ko-pocket',
		detailsLoaded: true,
		name: spec.name,
		number: spec.num,
		supertype: spec.supertype,
		subtypes: spec.subtypes,
		hp: spec.hp,
		types: spec.types ?? [],
		evolvesFrom: spec.evolvesFrom,
		trainerEffect: spec.trainerEffect,
		attacks: spec.attacks ?? [],
		weaknesses:
			spec.supertype === 'Pokémon'
				? resolveNaturalWeaknesses(spec.types?.[0], spec.weakness, spec.name)
				: [],
		resistances: [],
		convertedRetreatCost: spec.retreat ?? 1,
		rarity: spec.rarity,
		images,
		holo: buildHoloProfile(
			{
				id: spec.id,
				name: spec.name,
				supertype: spec.supertype,
				subtypes: spec.subtypes,
				number: spec.num,
				rarity: spec.rarity,
				images
			},
			spec.setId
		)
	};
}

const CHARMANDER = makeKoCard({
	id: 'A1-230',
	setId: 'A1',
	num: '230',
	name: '파이리',
	supertype: 'Pokémon',
	subtypes: ['기본'],
	hp: 60,
	types: ['Fire'],
	rarity: '★1',
	retreat: 1,
	weakness: 'Water',
	attacks: [
		{
			name: '불꽃세례',
			cost: ['Fire'],
			convertedEnergyCost: 1,
			damage: '30',
			text: '이 포켓몬에게 붙어 있는 불꽃 에너지를 유지하며 불꽃을 뿜는다.'
		}
	]
});

const CHARMELEON = makeKoCard({
	id: 'A1-034',
	setId: 'A1',
	num: '034',
	name: '리자드',
	supertype: 'Pokémon',
	subtypes: ['1진화'],
	evolvesFrom: '파이리',
	hp: 90,
	types: ['Fire'],
	rarity: '♦2',
	retreat: 2,
	weakness: 'Water',
	attacks: [
		{
			name: '불꽃발톱',
			cost: ['Fire', 'Colorless'],
			convertedEnergyCost: 2,
			damage: '60'
		}
	]
});

const CHARIZARD_EX = makeKoCard({
	id: 'A1-253',
	setId: 'A1',
	num: '253',
	name: '리자몽 ex',
	supertype: 'Pokémon',
	subtypes: ['2진화', 'ex'],
	evolvesFrom: '리자드',
	hp: 180,
	types: ['Fire'],
	rarity: '★2',
	retreat: 2,
	weakness: 'Water',
	attacks: [
		{
			name: '베어가르기',
			cost: ['Fire', 'Colorless'],
			convertedEnergyCost: 2,
			damage: '60'
		},
		{
			name: '홍련의 폭풍',
			cost: ['Fire', 'Fire', 'Colorless'],
			convertedEnergyCost: 3,
			damage: '200',
			text: '이 포켓몬에게 붙어 있는 불꽃 에너지를 2개 트래시한다.'
		}
	]
});

const MOLTRES_EX = makeKoCard({
	id: 'A1-255',
	setId: 'A1',
	num: '255',
	name: '파이어 ex',
	supertype: 'Pokémon',
	subtypes: ['기본', 'ex'],
	hp: 140,
	types: ['Fire'],
	rarity: '★2',
	retreat: 2,
	weakness: 'Lightning',
	attacks: [
		{
			name: '열풍 날개',
			cost: ['Fire'],
			convertedEnergyCost: 1,
			damage: '40',
			text: '내 벤치의 불꽃 포켓몬 1마리에게 덱에서 불꽃 에너지를 1개 붙인다.'
		},
		{
			name: '불새 다이브',
			cost: ['Fire', 'Fire', 'Colorless'],
			convertedEnergyCost: 3,
			damage: '90'
		}
	]
});

const PIKACHU = makeKoCard({
	id: 'A1-094',
	setId: 'A1',
	num: '094',
	name: '피카츄',
	supertype: 'Pokémon',
	subtypes: ['기본'],
	hp: 60,
	types: ['Lightning'],
	rarity: '♦1',
	retreat: 1,
	weakness: 'Fighting',
	attacks: [
		{
			name: '찌릿찌릿',
			cost: ['Lightning'],
			convertedEnergyCost: 1,
			damage: '20'
		}
	]
});

const RAICHU = makeKoCard({
	id: 'A1-095',
	setId: 'A1',
	num: '095',
	name: '라이츄',
	supertype: 'Pokémon',
	subtypes: ['1진화'],
	evolvesFrom: '피카츄',
	hp: 100,
	types: ['Lightning'],
	rarity: '♦3',
	retreat: 1,
	weakness: 'Fighting',
	attacks: [
		{
			name: '10만볼트',
			cost: ['Lightning', 'Lightning'],
			convertedEnergyCost: 2,
			damage: '110',
			text: '이 포켓몬에게 붙어 있는 번개 에너지를 1개 트래시한다.'
		}
	]
});

const PIKACHU_EX = makeKoCard({
	id: 'A1-259',
	setId: 'A1',
	num: '259',
	name: '피카츄 ex',
	supertype: 'Pokémon',
	subtypes: ['기본', 'ex'],
	hp: 120,
	types: ['Lightning'],
	rarity: '★2',
	retreat: 1,
	weakness: 'Fighting',
	attacks: [
		{
			name: '일렉트릭 서클',
			cost: ['Lightning', 'Lightning'],
			convertedEnergyCost: 2,
			damage: '30×',
			text: '자신의 벤치의 [번개] 포켓몬의 수 × 30 데미지를 준다.'
		}
	]
});

const ZAPDOS_EX = makeKoCard({
	id: 'A1-260',
	setId: 'A1',
	num: '260',
	name: '썬더 ex',
	supertype: 'Pokémon',
	subtypes: ['기본', 'ex'],
	hp: 130,
	types: ['Lightning'],
	rarity: '★2',
	retreat: 1,
	weakness: 'Lightning',
	attacks: [
		{
			name: '쪼기',
			cost: ['Lightning'],
			convertedEnergyCost: 1,
			damage: '30'
		},
		{
			name: '허리케인 썬더',
			cost: ['Lightning', 'Lightning', 'Colorless'],
			convertedEnergyCost: 3,
			damage: '50×',
			text: '동전을 4번 던져 앞면의 수 × 50 데미지를 준다.'
		}
	]
});

const MEWTWO_EX = makeKoCard({
	id: 'A1-129',
	setId: 'A1',
	num: '129',
	name: '뮤츠 ex',
	supertype: 'Pokémon',
	subtypes: ['기본', 'ex'],
	hp: 150,
	types: ['Psychic'],
	rarity: '♦4',
	retreat: 2,
	weakness: 'Darkness',
	attacks: [
		{
			name: '염동탄',
			cost: ['Psychic', 'Colorless'],
			convertedEnergyCost: 2,
			damage: '50'
		},
		{
			name: '사이코 드라이브',
			cost: ['Psychic', 'Psychic', 'Colorless'],
			convertedEnergyCost: 3,
			damage: '150',
			text: '이 포켓몬에게 붙어 있는 에너지를 2개 트래시한다.'
		}
	]
});

const BLAINE = makeKoCard({
	id: 'A1-221',
	setId: 'A1',
	num: '221',
	name: '강연',
	supertype: 'Trainer',
	subtypes: ['서포트'],
	rarity: '♦2',
	trainerEffect: '이 차례에 내 불꽃 포켓몬이 상대 배틀 포켓몬에게 주는 기술 데미지를 +30 한다.'
});

const GIOVANNI = makeKoCard({
	id: 'A1-223',
	setId: 'A1',
	num: '223',
	name: '비주기',
	supertype: 'Trainer',
	subtypes: ['서포트'],
	rarity: '♦2',
	trainerEffect: '이 차례에 내 포켓몬이 상대 배틀 포켓몬에게 주는 기술 데미지를 +20 한다.'
});

const SABRINA = makeKoCard({
	id: 'A1-225',
	setId: 'A1',
	num: '225',
	name: '초련',
	supertype: 'Trainer',
	subtypes: ['서포트'],
	rarity: '♦2',
	trainerEffect: '상대 배틀 포켓몬을 벤치 포켓몬과 교체한다. (내 덱에서 1장 추가 드로우)'
});

const ERIKA_HEAL = makeKoCard({
	id: 'A1-219',
	setId: 'A1',
	num: '219',
	name: '민화',
	supertype: 'Trainer',
	subtypes: ['서포트'],
	rarity: '♦2',
	trainerEffect: '내 배틀 포켓몬의 HP를 50 회복하고 특수상태를 모두 회복한다.'
});

function shuffle<T>(arr: T[]): T[] {
	const a = [...arr];
	for (let i = a.length - 1; i > 0; i -= 1) {
		const j = Math.floor(Math.random() * (i + 1));
		[a[i], a[j]] = [a[j], a[i]];
	}
	return a;
}

function buildStandard60FireDeck(): TcgCard[] {
	const pool = getBasicEnergyPool();
	const fireEnergy = pool.find((e) => e.types.includes('Fire'))!;
	const psychicEnergy = pool.find((e) => e.types.includes('Psychic'))!;
	const deck: TcgCard[] = [
		...Array(4).fill(MOLTRES_EX),
		...Array(4).fill(CHARMANDER),
		...Array(4).fill(CHARMELEON),
		...Array(4).fill(CHARIZARD_EX),
		...Array(2).fill(MEWTWO_EX),
		...Array(4).fill(BLAINE),
		...Array(4).fill(GIOVANNI),
		...Array(4).fill(SABRINA),
		...Array(4).fill(ERIKA_HEAL),
		...Array(20).fill(fireEnergy),
		...Array(6).fill(psychicEnergy)
	];
	return deck.map((c, idx) => ({ ...c, id: `${c.id}#f${idx}` }));
}

function buildStandard60LightningDeck(): TcgCard[] {
	const pool = getBasicEnergyPool();
	const lightningEnergy = pool.find((e) => e.types.includes('Lightning'))!;
	const psychicEnergy = pool.find((e) => e.types.includes('Psychic'))!;
	const deck: TcgCard[] = [
		...Array(4).fill(PIKACHU_EX),
		...Array(4).fill(ZAPDOS_EX),
		...Array(4).fill(PIKACHU),
		...Array(4).fill(RAICHU),
		...Array(2).fill(MEWTWO_EX),
		...Array(4).fill(GIOVANNI),
		...Array(4).fill(SABRINA),
		...Array(4).fill(ERIKA_HEAL),
		...Array(4).fill(BLAINE),
		...Array(20).fill(lightningEnergy),
		...Array(6).fill(psychicEnergy)
	];
	return deck.map((c, idx) => ({ ...c, id: `${c.id}#l${idx}` }));
}

let uidSeq = 1;
function nextUid(prefix: string): string {
	uidSeq += 1;
	return `${prefix}-${Date.now()}-${uidSeq}`;
}

export function isBasicPokemon(card: TcgCard): boolean {
	return (
		card.supertype === 'Pokémon' &&
		(card.subtypes.includes('기본') || card.subtypes.includes('Basic') || !card.evolvesFrom)
	);
}

export function getPrizeValue(card: TcgCard): number {
	if (card.subtypes.some((s) => s.toLowerCase() === 'vmax')) return 3;
	if (card.subtypes.some((s) => ['ex', 'v', 'vstar', 'gx'].includes(s.toLowerCase()))) return 2;
	return 1;
}

export function canPayAttackCost(attached: string[], cost: string[]): boolean {
	const pool = [...attached];
	const specific = cost.filter((c) => c !== 'Colorless');
	const colorlessCount = cost.length - specific.length;

	for (const req of specific) {
		const idx = pool.indexOf(req);
		if (idx === -1) return false;
		pool.splice(idx, 1);
	}
	return pool.length >= colorlessCount;
}

const CLASSIC_STATUS_KO: Record<
	Exclude<SpecialStatus, 'normal'>,
	{ icon: string; label: string }
> = {
	poisoned: { icon: '☠️', label: '독' },
	burned: { icon: '🔥', label: '화상' },
	paralyzed: { icon: '⚡', label: '마비' },
	asleep: { icon: '💤', label: '잠듦' }
};

function computeClassicAuraAttackBoost(
	side: BattlePlayerState,
	atkElem: string,
	attackCostLen = 99
): number {
	let boost = 0;
	const seenNames = new Set<string>();
	const field = [side.active, ...side.bench].filter((f): f is FieldPokemon => Boolean(f));
	for (const mon of field) {
		for (const spec of getActiveAbilitySpecs(mon.card)) {
			if (spec.kind !== 'aura' || seenNames.has(spec.name)) continue;
			let applied = false;
			if (spec.auraAllyDamageBoost) {
				if (!spec.auraAllyDamageBoost.element || spec.auraAllyDamageBoost.element === atkElem) {
					boost += spec.auraAllyDamageBoost.amount;
					applied = true;
				}
			}
			if (spec.auraQuickMoveBoost && attackCostLen <= 1) {
				boost += spec.auraQuickMoveBoost;
				applied = true;
			}
			if (applied) {
				seenNames.add(spec.name);
			}
		}
	}
	return boost;
}

function computeClassicAuraSelfShield(defender: FieldPokemon): number {
	let shield = 0;
	const seenNames = new Set<string>();
	for (const spec of getActiveAbilitySpecs(defender.card)) {
		if (spec.kind === 'aura' && spec.auraSelfShield && !seenNames.has(spec.name)) {
			shield += spec.auraSelfShield;
			seenNames.add(spec.name);
		}
	}
	return shield;
}

function computeClassicRetreatDiscount(side: BattlePlayerState): number {
	let disc = 0;
	const seenNames = new Set<string>();
	const field = [side.active, ...side.bench].filter((f): f is FieldPokemon => Boolean(f));
	for (const mon of field) {
		for (const spec of getActiveAbilitySpecs(mon.card)) {
			if (spec.kind === 'aura' && spec.auraRetreatDiscount && !seenNames.has(spec.name)) {
				disc += spec.auraRetreatDiscount;
				seenNames.add(spec.name);
			}
		}
	}
	return disc;
}

function countClassicAllies(
	owner: BattlePlayerState,
	attackText?: string,
	elementFilter?: string
): number {
	const usesFieldScope = Boolean(attackText && /필드의?\s*(?:\[[^\]]+\]\s*)?포켓몬의?\s*수/.test(attackText));
	const list = usesFieldScope
		? [owner.active, ...owner.bench].filter((f): f is FieldPokemon => Boolean(f))
		: owner.bench;
	return list.filter((m) => !elementFilter || m.card.types.includes(elementFilter)).length;
}

export function computeAttackDamage(
	attacker: FieldPokemon,
	defender: FieldPokemon,
	baseDamageStr: string,
	attackerOwner: BattlePlayerState,
	attackText?: string,
	attackCostLen = 1,
	stadiumTheme?: StadiumThemeId | null
): { total: number; hitWeakness: boolean } {
	const rawBase = Number.parseInt(baseDamageStr.replace(/[^0-9]/g, ''), 10) || 0;
	const bonus = parseAttackBonusSpec(attackText, baseDamageStr);
	const atkType = attacker.card.types[0] || 'Colorless';

	let coreDmg = rawBase;
	if (bonus.allyCountScaling) {
		const count = countClassicAllies(attackerOwner, attackText, bonus.allyCountScaling.element);
		const scaled = count * bonus.allyCountScaling.damagePerAlly;
		coreDmg = bonus.allyCountScaling.replaceBase ? scaled : coreDmg + scaled;
	}
	if (bonus.coinFlips && bonus.coinFlips.replaceBase) {
		coreDmg = Math.ceil(bonus.coinFlips.count / 2) * bonus.coinFlips.damagePerHead;
	}

	if (coreDmg <= 0 && rawBase <= 0 && !bonus.allyCountScaling && !bonus.coinFlips) {
		return { total: 0, hitWeakness: false };
	}

	let dmg =
		coreDmg +
		attackerOwner.turnDamageBoost +
		computeClassicAuraAttackBoost(attackerOwner, atkType, attackCostLen);
	if (attacker.card.types.includes('Fire')) {
		dmg += attackerOwner.fireDamageBoost;
	}
	if (bonus.woundedTargetBonus > 0 && defender.damage > 0) {
		dmg += bonus.woundedTargetBonus;
	}
	if (bonus.fullHpTargetBonus > 0 && defender.damage === 0) {
		dmg += bonus.fullHpTargetBonus;
	}
	if (bonus.selfWoundedBonus > 0 && attacker.damage > 0) {
		dmg += bonus.selfWoundedBonus;
	}
	if (bonus.enemyEnergyScaling > 0 && defender.attachedEnergies.length > 0) {
		dmg += defender.attachedEnergies.length * bonus.enemyEnergyScaling;
	}
	if (bonus.overchargePerEnergy > 0) {
		const extra = Math.max(0, attacker.attachedEnergies.length - attackCostLen);
		dmg += extra * bonus.overchargePerEnergy;
	}
	if (attacker.nextAttackDebuff && attacker.nextAttackDebuff > 0) {
		dmg -= attacker.nextAttackDebuff;
	}

	const resonance = resolveResonanceEffect(bonus.resonanceTheme, stadiumTheme);
	if (resonance.active) {
		dmg += resonance.bonusDamage;
	}

	const hitWeakness = Boolean(
		atkType && defender.card.weaknesses?.some((w) => w.type === atkType)
	);
	if (hitWeakness) {
		dmg += 20;
	}
	dmg -= computeClassicAuraSelfShield(defender);
	const ignoreShield = bonus.ignoreShield || resonance.ignoreShield;
	if (!ignoreShield && defender.tempShield && defender.tempShield > 0) {
		dmg -= defender.tempShield;
	}
	return { total: Math.max(0, dmg), hitWeakness };
}

function buildRookie20DeckFromStarter(starterIdx = 0, tag = 'rk'): TcgCard[] {
	const pkgs = getStarterDeckPackages();
	const chosen = pkgs[starterIdx % pkgs.length];
	const list: TcgCard[] = [];
	let idx = 0;
	for (const entry of chosen.entries) {
		for (let i = 0; i < entry.qty; i += 1) {
			idx += 1;
			list.push({ ...entry.card, id: `${entry.card.id}#${tag}${idx}` });
		}
	}
	return list;
}

function buildTrainer30OpponentDeck(tag = 'tr'): TcgCard[] {
	const pool = getBasicEnergyPool();
	const lightningEnergy = pool.find((e) => e.types.includes('Lightning'))!;
	const deck: TcgCard[] = [
		...Array(3).fill(PIKACHU),
		...Array(2).fill(RAICHU),
		...Array(1).fill(PIKACHU_EX),
		...Array(1).fill(ZAPDOS_EX),
		...Array(2).fill(GIOVANNI),
		...Array(2).fill(SABRINA),
		...Array(2).fill(ERIKA_HEAL),
		...Array(1).fill(BLAINE),
		...Array(16).fill(lightningEnergy)
	];
	// 30장 정확히 맞춤 (3+2+1+1 + 7 + 16 = 30)
	return deck.map((c, idx) => ({ ...c, id: `${c.id}#${tag}${idx}` }));
}

function buildTrainer30DemoDeck(tag = 'trp1'): TcgCard[] {
	const pool = getBasicEnergyPool();
	const fireEnergy = pool.find((e) => e.types.includes('Fire'))!;
	const deck: TcgCard[] = [
		...Array(3).fill(CHARMANDER),
		...Array(2).fill(CHARMELEON),
		...Array(1).fill(CHARIZARD_EX),
		...Array(1).fill(MOLTRES_EX),
		...Array(3).fill(BLAINE),
		...Array(2).fill(GIOVANNI),
		...Array(2).fill(SABRINA),
		...Array(2).fill(ERIKA_HEAL),
		...Array(14).fill(fireEnergy)
	];
	return deck.map((c, idx) => ({ ...c, id: `${c.id}#${tag}${idx}` }));
}

function setupPlayerFromLeagueDeck(
	id: PlayerId,
	name: string,
	rankLabel: string,
	avatarEmoji: string,
	rawDeck: TcgCard[],
	starterBoostEnergies: string[],
	prizeCount: number,
	initialHandSize: number
): BattlePlayerState {
	const playableDeck = rawDeck.map(ensurePlayableBattleCard);
	const shuffled = shuffle(playableDeck);
	const firstBasicIdx = shuffled.findIndex((c) => isBasicPokemon(c));
	const activeCard = shuffled.splice(firstBasicIdx >= 0 ? firstBasicIdx : 0, 1)[0];

	const benchSlotTarget = prizeCount <= 3 ? 1 : 2;
	const benchCards: TcgCard[] = [];
	for (let i = 0; i < benchSlotTarget; i += 1) {
		const idx = shuffled.findIndex((c) => isBasicPokemon(c));
		if (idx >= 0) benchCards.push(shuffled.splice(idx, 1)[0]);
	}

	const hand = shuffled.splice(0, initialHandSize);
	const prizes = shuffled.splice(0, prizeCount);

	return {
		id,
		name,
		rankLabel,
		avatarEmoji,
		active: {
			instanceId: nextUid(`${id}-active`),
			card: activeCard,
			damage: 0,
			attachedEnergies: [activeCard.types[0] || starterBoostEnergies[0] || 'Colorless'],
			status: 'normal',
			playedTurn: 0,
			evolvedThisTurn: false
		},
		bench: benchCards.map((c) => ({
			instanceId: nextUid(`${id}-bench`),
			card: c,
			damage: 0,
			attachedEnergies: [],
			status: 'normal',
			playedTurn: 0,
			evolvedThisTurn: false
		})),
		hand,
		deck: shuffled,
		prizes,
		discard: [],
		turnDamageBoost: 0,
		fireDamageBoost: 0
	};
}

export interface CreateBattleMatchOptions {
	leagueId?: BattleLeagueId;
	customDeckCards?: TcgCard[];
	customDeckName?: string;
	rentalArchetype?: 'fire60' | 'lightning60';
	trainerLevel?: number;
}

const CLASSIC_RIVALS = [
	{ starterIdx: 0, name: '트레이너 서연', emoji: '🔥' },
	{ starterIdx: 1, name: '트레이너 민준', emoji: '💧' },
	{ starterIdx: 2, name: '트레이너 하린', emoji: '🌿' }
];

export function createInitialBattleMatch(
	mode: 'online-sim' | 'local-pvp' = 'online-sim',
	options: CreateBattleMatchOptions = {}
): BattleMatchState {
	const leagueId: BattleLeagueId = options.leagueId ?? 'rookie20';
	const cfg = LEAGUE_CONFIGS[leagueId];

	let p1Deck: TcgCard[];
	let usingDeckName: string;
	let isRentalDeck = false;

	if (options.customDeckCards && options.customDeckCards.length === cfg.deckSize) {
		p1Deck = options.customDeckCards;
		usingDeckName = options.customDeckName ?? `내 ${cfg.deckSize}장 배틀 덱`;
	} else {
		p1Deck = buildRookie20DeckFromStarter(0, 'p1rk');
		usingDeckName = '[오박사 지원] 파이리 20장 스타터 덱';
		isRentalDeck = true;
	}

	// 새 매치마다 세 스타터 덱 중 하나를 무작위로 만남
	const rival = CLASSIC_RIVALS[Math.floor(Math.random() * CLASSIC_RIVALS.length)];
	const p2Deck = buildRookie20DeckFromStarter(rival.starterIdx, 'p2rk');
	const oppName = mode === 'online-sim' ? `${rival.name} (20장 아레나)` : '트레이너 블루 (2P)';
	const oppRank = '20장 공식 아레나';
	const oppEmoji = rival.emoji;

	const lvLabel = options.trainerLevel ? `Lv.${options.trainerLevel}` : cfg.badge;
	const p1 = setupPlayerFromLeagueDeck(
		'p1',
		'트레이너 레드 (나)',
		`${cfg.title.split(' ')[0]} · ${lvLabel}`,
		'🧢',
		p1Deck,
		['Fire'],
		cfg.prizeCount,
		cfg.initialHandCount
	);
	const p2 = setupPlayerFromLeagueDeck(
		'p2',
		oppName,
		oppRank,
		oppEmoji,
		p2Deck,
		['Lightning'],
		cfg.prizeCount,
		cfg.initialHandCount
	);

	if (p1.deck.length > 0) {
		p1.hand.push(p1.deck.shift()!);
	}

	return {
		roomId: `KR-${Math.floor(1000 + Math.random() * 9000)}`,
		mode,
		leagueId,
		deckSize: cfg.deckSize,
		initialPrizes: cfg.prizeCount,
		usingDeckName,
		isRentalDeck,
		rewardGranted: false,
		turnNumber: 1,
		activePlayer: 'p1',
		firstPlayer: 'p1',
		energyAttachedThisTurn: false,
		supporterUsedThisTurn: false,
		retreatedThisTurn: false,
		winner: null,
		winReason: null,
		lastHitBanner: null,
		awaitingPromoteFor: null,
		p1,
		p2,
		logs: [
			{
				id: nextUid('log'),
				turn: 1,
				actor: 'system',
				text: `${cfg.badge} ${cfg.title} 개시! (덱 ${cfg.deckSize}장 · 프라이즈 ${cfg.prizeCount}장 · 출전 덱: ${usingDeckName})`,
				highlight: 'rule'
			},
			{
				id: nextUid('log'),
				turn: 1,
				actor: 'system',
				text: '선공 1턴 규칙: 첫 차례에는 에너지·아이템·벤치 전개만 가능하며 서포트와 공격은 제한됩니다.',
				highlight: 'rule'
			}
		]
	};
}

export function getPlayer(state: BattleMatchState, id: PlayerId): BattlePlayerState {
	return id === 'p1' ? state.p1 : state.p2;
}

export function getOpponent(state: BattleMatchState, id: PlayerId): BattlePlayerState {
	return id === 'p1' ? state.p2 : state.p1;
}

function pushLog(
	state: BattleMatchState,
	actor: PlayerId | 'system',
	text: string,
	highlight?: BattleLogItem['highlight']
) {
	state.logs = [
		{ id: nextUid('log'), turn: state.turnNumber, actor, text, highlight },
		...state.logs.slice(0, 39)
	];
}

function applyClassicAbilityTrigger(
	state: BattleMatchState,
	owner: BattlePlayerState,
	target: FieldPokemon,
	triggerKind: 'on-enter' | 'on-evolve'
) {
	const specs = getActiveAbilitySpecs(target.card).filter((s) => s.kind === triggerKind);
	for (const spec of specs) {
		const notes: string[] = [];
		if (spec.enterHealAllies && spec.enterHealAllies > 0) {
			const all = [owner.active, ...owner.bench].filter((f): f is FieldPokemon => Boolean(f));
			let cnt = 0;
			for (const m of all) {
				if (m.damage > 0) {
					m.damage = Math.max(0, m.damage - spec.enterHealAllies);
					cnt += 1;
				}
			}
			if (cnt > 0) notes.push(`아군 ${cnt}마리 HP +${spec.enterHealAllies} 회복`);
		}
		if (spec.enterAttachSelfEnergy) {
			const elem = target.card.types[0] || 'Colorless';
			target.attachedEnergies.push(elem);
			notes.push(`주력 [${elem}] 에너지 +1 부착`);
		}
		if (notes.length > 0) {
			pushLog(state, owner.id, `✨ 특성 [${spec.name}] 발동! (${notes.join(' · ')})`, 'trainer');
		}
	}
}

export function playBasicToBench(state: BattleMatchState, handCardId: string): string | null {
	if (state.winner || state.awaitingPromoteFor) return '현재 수행할 수 없습니다.';
	const player = getPlayer(state, state.activePlayer);
	if (player.bench.length >= 5) return '벤치는 최대 5마리까지만 배치할 수 있습니다.';
	const idx = player.hand.findIndex((c) => c.id === handCardId);
	if (idx === -1) return '손패에서 카드를 찾을 수 없습니다.';
	const card = ensurePlayableBattleCard(player.hand[idx]);
	if (!isBasicPokemon(card)) return '기본 포켓몬만 빈 벤치에 바로 내보낼 수 있습니다.';

	player.hand.splice(idx, 1);
	const created: FieldPokemon = {
		instanceId: nextUid(`${player.id}-bench`),
		card,
		damage: 0,
		attachedEnergies: [],
		status: 'normal',
		playedTurn: state.turnNumber,
		evolvedThisTurn: false
	};
	player.bench.push(created);
	pushLog(state, player.id, `${player.name}: 벤치에 '${card.name}'을(를) 내보냈습니다.`);
	applyClassicAbilityTrigger(state, player, created, 'on-enter');
	return null;
}

export function attachEnergyFromHand(
	state: BattleMatchState,
	handCardId: string,
	targetInstanceId: string
): string | null {
	if (state.winner || state.awaitingPromoteFor) return '현재 수행할 수 없습니다.';
	if (state.energyAttachedThisTurn) return '에너지는 한 차례에 1장만 붙일 수 있습니다.';

	const player = getPlayer(state, state.activePlayer);
	const idx = player.hand.findIndex((c) => c.id === handCardId);
	if (idx === -1) return '손패에서 에너지를 찾을 수 없습니다.';
	const card = player.hand[idx];
	if (card.supertype !== 'Energy') return '에너지 카드만 부착할 수 있습니다.';

	const target =
		player.active?.instanceId === targetInstanceId
			? player.active
			: player.bench.find((b) => b.instanceId === targetInstanceId);
	if (!target) return '부착할 대상 포켓몬을 찾을 수 없습니다.';

	const energyType = card.types[0] || 'Colorless';
	player.hand.splice(idx, 1);
	target.attachedEnergies.push(energyType);
	state.energyAttachedThisTurn = true;
	pushLog(
		state,
		player.id,
		`${player.name}: '${target.card.name}'에게 ${card.name} 부착! (총 ${target.attachedEnergies.length}개)`
	);
	return null;
}

export function evolveFieldPokemon(
	state: BattleMatchState,
	handCardId: string,
	targetInstanceId: string
): string | null {
	if (state.winner || state.awaitingPromoteFor) return '현재 수행할 수 없습니다.';
	if (state.turnNumber <= 2 && false) {
		// playedTurn check handles turn-1 & newly played restriction accurately
	}
	const player = getPlayer(state, state.activePlayer);
	const idx = player.hand.findIndex((c) => c.id === handCardId);
	if (idx === -1) return '손패에서 진화 카드를 찾을 수 없습니다.';
	const evoCard = player.hand[idx];
	if (!evoCard.evolvesFrom) return '진화 포켓몬 카드가 아닙니다.';

	const target =
		player.active?.instanceId === targetInstanceId
			? player.active
			: player.bench.find((b) => b.instanceId === targetInstanceId);
	if (!target) return '진화할 대상 포켓몬을 선택해주세요.';

	if (target.card.name !== evoCard.evolvesFrom) {
		return `'${evoCard.name}'은(는) '${evoCard.evolvesFrom}'에서만 진화할 수 있습니다.`;
	}
	if (state.turnNumber === 1 || target.playedTurn === state.turnNumber) {
		return '첫 차례이거나 이번 차례에 방금 필드에 나온 포켓몬은 진화할 수 없습니다.';
	}
	if (target.evolvedThisTurn) {
		return '한 차례에 같은 포켓몬을 연속 2단계 진화시킬 수 없습니다.';
	}

	const oldName = target.card.name;
	player.hand.splice(idx, 1);
	target.card = ensurePlayableBattleCard(evoCard);
	target.status = 'normal'; // 진화 시 특수상태 회복
	target.evolvedThisTurn = true;
	pushLog(state, player.id, `✨ 진화! '${oldName}' ▶ '${evoCard.name}'!`, 'trainer');
	applyClassicAbilityTrigger(state, player, target, 'on-evolve');
	return null;
}

export function playSupporterCard(state: BattleMatchState, handCardId: string): string | null {
	if (state.winner || state.awaitingPromoteFor) return '현재 수행할 수 없습니다.';

	const player = getPlayer(state, state.activePlayer);
	const opponent = getOpponent(state, state.activePlayer);
	const idx = player.hand.findIndex((c) => c.id === handCardId);
	if (idx === -1) return '손패에서 카드를 찾을 수 없습니다.';
	const card = player.hand[idx];
	if (card.supertype !== 'Trainer') return '트레이너즈 카드가 아닙니다.';

	const isItemCard =
		card.subtypes.includes('아이템') ||
		card.subtypes.includes('Item') ||
		card.name === '몬스터볼' ||
		card.name === '상처약' ||
		card.name === '스피드업';

	if (!isItemCard) {
		if (state.turnNumber === 1 && state.activePlayer === state.firstPlayer) {
			return '공식 규칙: 선공 플레이어의 첫 번째 차례에는 서포트를 사용할 수 없습니다! (아이템은 사용 가능)';
		}
		if (state.supporterUsedThisTurn) {
			return '서포트 카드는 한 차례에 1장만 사용할 수 있습니다.';
		}
	}

	player.hand.splice(idx, 1);
	player.discard.push(card);
	if (!isItemCard) {
		state.supporterUsedThisTurn = true;
	}

	if (card.name === '몬스터볼') {
		const basicIdx = player.deck.findIndex((c) => isBasicPokemon(c));
		if (basicIdx >= 0) {
			const found = player.deck.splice(basicIdx, 1)[0];
			player.hand.push(found);
			pushLog(
				state,
				player.id,
				`🔴 아이템 [몬스터볼] 사용! 덱에서 기본 포켓몬 '${found.name}'을(를) 찾아 손패로 가져왔습니다!`,
				'trainer'
			);
		} else {
			pushLog(
				state,
				player.id,
				`🔴 아이템 [몬스터볼] 사용! (덱에 남은 기본 포켓몬이 없습니다)`,
				'trainer'
			);
		}
	} else if (card.name === '상처약') {
		if (player.active) {
			player.active.damage = Math.max(0, player.active.damage - 20);
			pushLog(
				state,
				player.id,
				`🧪 아이템 [상처약] 사용! '${player.active.card.name}'의 HP를 20 회복했습니다.`,
				'trainer'
			);
		}
	} else if (card.name === '박사의 연구') {
		let drawnCount = 0;
		for (let i = 0; i < 2 && player.deck.length > 0; i += 1) {
			player.hand.push(player.deck.shift()!);
			drawnCount += 1;
		}
		pushLog(
			state,
			player.id,
			`📖 서포트 [박사의 연구] 발동! 덱에서 카드를 ${drawnCount}장 뽑았습니다!`,
			'trainer'
		);
	} else if (card.name === '이슬') {
		if (player.active) {
			player.active.attachedEnergies.push('Water');
			pushLog(
				state,
				player.id,
				`💧 서포트 [이슬] 발동! '${player.active.card.name}'에게 물 에너지 1개를 즉시 가속 부착했습니다!`,
				'trainer'
			);
		}
	} else if (card.name === '강연') {
		player.fireDamageBoost += 30;
		pushLog(
			state,
			player.id,
			`🔥 서포트 [강연] 발동! 이번 차례 내 불꽃 포켓몬 데미지 +30!`,
			'trainer'
		);
	} else if (card.name === '비주기') {
		player.turnDamageBoost += 20;
		pushLog(
			state,
			player.id,
			`🕶️ 서포트 [비주기] 발동! 이번 차례 내 포켓몬 데미지 +20!`,
			'trainer'
		);
	} else if (card.name === '초련') {
		if (opponent.bench.length > 0 && opponent.active) {
			const pulled = opponent.bench.shift()!;
			const oldActive = opponent.active;
			oldActive.status = 'normal';
			opponent.bench.push(oldActive);
			opponent.active = pulled;
			pushLog(
				state,
				player.id,
				`🌀 서포트 [초련] 발동! 상대 벤치의 '${pulled.card.name}'을(를) 배틀필드로 끌어냈습니다!`,
				'trainer'
			);
		} else {
			pushLog(state, player.id, `🌀 서포트 [초련] 발동! (상대 벤치가 비어 있어 1장 드로우)`, 'trainer');
		}
		if (player.deck.length > 0) player.hand.push(player.deck.shift()!);
	} else if (card.name === '민화') {
		if (player.active) {
			player.active.damage = Math.max(0, player.active.damage - 50);
			player.active.status = 'normal';
			pushLog(
				state,
				player.id,
				`🌿 서포트 [민화] 발동! '${player.active.card.name}'의 HP를 50 회복했습니다.`,
				'trainer'
			);
		}
	} else {
		if (player.deck.length > 0) player.hand.push(player.deck.shift()!);
		if (player.active) player.active.damage = Math.max(0, player.active.damage - 20);
		pushLog(
			state,
			player.id,
			`🃏 트레이너즈 [${card.name}] 발동! (덱 1장 드로우 및 HP 20 정비)`,
			'trainer'
		);
	}
	return null;
}

export function retreatActivePokemon(
	state: BattleMatchState,
	benchInstanceId: string
): string | null {
	if (state.winner || state.awaitingPromoteFor) return '현재 후퇴할 수 없습니다.';
	if (state.retreatedThisTurn) return '후퇴는 한 차례에 1번만 할 수 있습니다.';
	const player = getPlayer(state, state.activePlayer);
	if (!player.active) return '배틀 포켓몬이 없습니다.';
	if (player.active.status === 'paralyzed' || player.active.status === 'asleep') {
		return '마비 또는 잠듦 상태에서는 후퇴할 수 없습니다.';
	}

	const rawCost = player.active.card.convertedRetreatCost ?? 1;
	const cost = Math.max(0, rawCost - computeClassicRetreatDiscount(player));
	if (player.active.attachedEnergies.length < cost) {
		return `후퇴 비용 에너지(${cost}개)가 부족합니다.`;
	}
	const benchIdx = player.bench.findIndex((b) => b.instanceId === benchInstanceId);
	if (benchIdx === -1) return '교체할 벤치 포켓몬을 선택해주세요.';

	player.active.attachedEnergies.splice(0, cost);
	player.active.status = 'normal';
	const nextActive = player.bench.splice(benchIdx, 1)[0];
	player.bench.push(player.active);
	player.active = nextActive;
	state.retreatedThisTurn = true;
	pushLog(
		state,
		player.id,
		`🔄 후퇴 완료: '${nextActive.card.name}'이(가) 배틀필드로 출전했습니다!`
	);
	return null;
}

export function promoteFromBench(state: BattleMatchState, benchInstanceId: string): string | null {
	if (!state.awaitingPromoteFor) return null;
	const player = getPlayer(state, state.awaitingPromoteFor);
	const idx = player.bench.findIndex((b) => b.instanceId === benchInstanceId);
	if (idx === -1) return '출전시킬 벤치 포켓몬을 선택해주세요.';
	const chosen = player.bench.splice(idx, 1)[0];
	player.active = chosen;
	state.awaitingPromoteFor = null;
	pushLog(state, player.id, `${player.name}: 새 배틀 포켓몬으로 '${chosen.card.name}' 출전!`);

	const opp = getOpponent(state, player.id);
	if (!opp.active && opp.bench.length > 0) {
		if (state.mode === 'online-sim' && opp.id === 'p2') {
			opp.bench.sort(
				(a, b) =>
					b.attachedEnergies.length - a.attachedEnergies.length ||
					(b.card.hp ?? 0) - (a.card.hp ?? 0)
			);
			const nextMon = opp.bench.shift()!;
			opp.active = nextMon;
			pushLog(state, 'p2', `${opp.name}: 기절 후 벤치에서 '${nextMon.card.name}'을(를) 내보냈습니다!`);
		} else {
			state.awaitingPromoteFor = opp.id;
			return null;
		}
	}

	advanceTurnInternal(state);
	return null;
}

export function executeAttack(state: BattleMatchState, attackIndex: number): string | null {
	if (state.winner || state.awaitingPromoteFor) return '현재 공격할 수 없습니다.';
	if (state.turnNumber === 1 && state.activePlayer === state.firstPlayer) {
		return '배틀 규칙: 선공 플레이어의 첫 번째 차례에는 공격할 수 없습니다! [턴 종료]를 눌러주세요.';
	}

	const attackerSide = getPlayer(state, state.activePlayer);
	const defenderSide = getOpponent(state, state.activePlayer);
	const attacker = attackerSide.active;
	const defender = defenderSide.active;

	if (!attacker || !defender) return '배틀 포켓몬이 준비되지 않았습니다.';
	if (attacker.status === 'paralyzed') return '⚡ 마비 상태에서는 기술을 사용할 수 없습니다.';
	if (attacker.status === 'asleep') return '💤 잠듦 상태에서는 기술을 사용할 수 없습니다.';

	const attack = attacker.card.attacks?.[attackIndex];
	if (!attack) return '선택한 기술을 찾을 수 없습니다.';
	if (!canPayAttackCost(attacker.attachedEnergies, attack.cost)) {
		return `기술 '${attack.name}'에 필요한 에너지(${attack.cost.length}개)가 부족합니다.`;
	}

	state.lastCoinResults = undefined;
	state.lastEffectBadges = [];

	const bonus = parseAttackBonusSpec(attack.text, attack.damage);
	if (attack.name === '열풍 날개' && attackerSide.bench.length > 0) {
		const fireBench =
			attackerSide.bench.find((b) => b.card.types.includes('Fire')) ?? attackerSide.bench[0];
		fireBench.attachedEnergies.push('Fire');
		pushLog(
			state,
			attackerSide.id,
			`🔥 열풍 날개 효과로 벤치의 '${fireBench.card.name}'에게 불꽃 에너지 1개 가속!`
		);
	}

	const fxNotes: string[] = [];
	const effectBadges: string[] = [];
	const rawBase = Number.parseInt(attack.damage.replace(/[^0-9]/g, ''), 10) || 0;
	const atkType = attacker.card.types[0] || 'Colorless';
	let coreDmg = rawBase;
	let coinResults: boolean[] | undefined;
	let failedOnCoin = false;

	if (bonus.allyCountScaling) {
		const cnt = countClassicAllies(attackerSide, attack.text, bonus.allyCountScaling.element);
		const scaled = cnt * bonus.allyCountScaling.damagePerAlly;
		coreDmg = bonus.allyCountScaling.replaceBase ? scaled : coreDmg + scaled;
		fxNotes.push(`공명 개체 ×${cnt}`);
	}

	if (bonus.coinFlips) {
		coinResults = rollCoinFlips(bonus.coinFlips.count);
		state.lastCoinResults = coinResults;
		const heads = coinResults.filter(Boolean).length;
		if (bonus.failOnTails && !coinResults[0]) {
			failedOnCoin = true;
			coreDmg = 0;
			fxNotes.push('🪙 뒷면 실패!');
			effectBadges.push('🪙 TAILS · 실패!');
		} else if (bonus.coinFlips.replaceBase) {
			coreDmg = heads * bonus.coinFlips.damagePerHead;
			fxNotes.push(`🪙 앞면 ${heads}/${coinResults.length}회`);
			effectBadges.push(`🪙 앞면 ${heads}/${coinResults.length}회!`);
		} else if (bonus.coinFlips.bonusOnHead > 0) {
			if (coinResults[0]) {
				coreDmg += bonus.coinFlips.bonusOnHead;
				fxNotes.push(`🪙 앞면 +${bonus.coinFlips.bonusOnHead}!`);
				effectBadges.push(`🪙 HEADS +${bonus.coinFlips.bonusOnHead}!`);
			} else {
				fxNotes.push('🪙 뒷면');
				effectBadges.push('🪙 TAILS');
			}
		}
	}

	if (!failedOnCoin && bonus.overchargePerEnergy > 0) {
		const baseLen = attack.cost.length;
		const extra = Math.max(0, attacker.attachedEnergies.length - baseLen);
		if (extra > 0) {
			attacker.attachedEnergies.splice(baseLen, extra);
			const oc = extra * bonus.overchargePerEnergy;
			coreDmg += oc;
			fxNotes.push(`⚡오버차지 ×${extra} (+${oc})`);
			effectBadges.push(`⚡ 오버차지 +${oc}!`);
		}
	}

	const resonance = !failedOnCoin
		? resolveResonanceEffect(bonus.resonanceTheme, state.stadiumTheme)
		: {
				active: false,
				label: '',
				bonusDamage: 0,
				splashDamage: 0,
				healAllies: 0,
				drawCards: 0,
				ignoreShield: false
			};
	if (resonance.active) {
		fxNotes.push(resonance.label);
		effectBadges.push(resonance.label);
	}

	let total = 0;
	let hitWeakness = false;
	if (!failedOnCoin && (coreDmg > 0 || rawBase > 0)) {
		const auraBoost = computeClassicAuraAttackBoost(attackerSide, atkType, attack.cost.length);
		if (auraBoost > 0) fxNotes.push(`오라 +${auraBoost}`);

		total = coreDmg + attackerSide.turnDamageBoost + auraBoost;
		if (attacker.card.types.includes('Fire')) total += attackerSide.fireDamageBoost;
		if (bonus.woundedTargetBonus > 0 && defender.damage > 0) total += bonus.woundedTargetBonus;
		if (bonus.fullHpTargetBonus > 0 && defender.damage === 0) {
			total += bonus.fullHpTargetBonus;
			effectBadges.push(`⚡ 선제 +${bonus.fullHpTargetBonus}!`);
		}
		if (bonus.selfWoundedBonus > 0 && attacker.damage > 0) total += bonus.selfWoundedBonus;
		if (bonus.enemyEnergyScaling > 0 && defender.attachedEnergies.length > 0) {
			total += defender.attachedEnergies.length * bonus.enemyEnergyScaling;
		}
		if (attacker.nextAttackDebuff && attacker.nextAttackDebuff > 0) {
			total -= attacker.nextAttackDebuff;
		}
		if (resonance.active) total += resonance.bonusDamage;

		hitWeakness = Boolean(atkType && defender.card.weaknesses?.some((w) => w.type === atkType));
		if (hitWeakness) total += 20;

		total -= computeClassicAuraSelfShield(defender);
		const ignoreShield = bonus.ignoreShield || resonance.ignoreShield;
		if (!ignoreShield && defender.tempShield && defender.tempShield > 0) {
			total -= defender.tempShield;
			defender.tempShield = 0;
		}
		total = Math.max(0, total);
	}

	defender.damage += total;
	state.lastFinalDamage = total;
	state.lastHitWeakness = hitWeakness;

	if (total > 0 && defender.thornsDamage && defender.thornsDamage > 0) {
		attacker.damage += defender.thornsDamage;
		fxNotes.push(`🌵가시 반사 ${defender.thornsDamage}`);
		defender.thornsDamage = 0;
	}

	if (!failedOnCoin) {
		if (bonus.discardSelfEnergy > 0) {
			attacker.attachedEnergies.splice(
				0,
				Math.min(bonus.discardSelfEnergy, attacker.attachedEnergies.length)
			);
		}
		if (bonus.selfHeal > 0 && attacker.damage > 0) {
			const healed = Math.min(attacker.damage, bonus.selfHeal);
			attacker.damage -= healed;
			fxNotes.push(`HP +${healed} 회복`);
		}
		if (resonance.healAllies > 0) {
			for (const m of [attackerSide.active, ...attackerSide.bench]) {
				if (m && m.damage > 0) m.damage = Math.max(0, m.damage - resonance.healAllies);
			}
			fxNotes.push(`아군 치유 +${resonance.healAllies}`);
		}
		if (bonus.selfShield > 0) {
			attacker.tempShield = Math.max(attacker.tempShield ?? 0, bonus.selfShield);
			fxNotes.push(`방어막 -${bonus.selfShield}`);
		}
		if (bonus.thornsCounter > 0) {
			attacker.thornsDamage = Math.max(attacker.thornsDamage ?? 0, bonus.thornsCounter);
			fxNotes.push(`🌵가시 +${bonus.thornsCounter}`);
		}
		if (bonus.enemyWeaken > 0) {
			defender.nextAttackDebuff = Math.max(defender.nextAttackDebuff ?? 0, bonus.enemyWeaken);
			fxNotes.push(`상대 다음 공격 -${bonus.enemyWeaken}`);
		}
		if (bonus.disruptEnemyEnergy && defender.attachedEnergies.length > 0) {
			defender.attachedEnergies.pop();
			fxNotes.push('상대 에너지 -1 교란');
		}
		const drawTotal = bonus.drawCards + resonance.drawCards;
		if (drawTotal > 0) {
			let drawn = 0;
			for (let i = 0; i < drawTotal && attackerSide.deck.length > 0; i += 1) {
				attackerSide.hand.push(attackerSide.deck.shift()!);
				drawn += 1;
			}
			if (drawn > 0) fxNotes.push(`${drawn}장 드로우`);
		}
		if (bonus.searchBasicCount > 0) {
			let found = 0;
			for (let i = 0; i < bonus.searchBasicCount; i += 1) {
				const bIdx = attackerSide.deck.findIndex((c) => isBasicPokemon(c));
				if (bIdx === -1) break;
				const [picked] = attackerSide.deck.splice(bIdx, 1);
				attackerSide.hand.push(picked);
				found += 1;
			}
			if (found > 0) fxNotes.push(`기본 포켓몬 ${found}장 서치`);
		}
		const splashAmt = bonus.benchSplash + resonance.splashDamage;
		if (splashAmt > 0 && defenderSide.bench.length > 0) {
			const splashTarget = defenderSide.bench[0];
			splashTarget.damage += splashAmt;
			fxNotes.push(`벤치 '${splashTarget.card.name}'에게 ${splashAmt} 스플래시`);
		} else if (resonance.splashDamage > 0 && defenderSide.bench.length === 0) {
			defender.damage += 5;
			total += 5;
			state.lastFinalDamage = total;
			fxNotes.push('심해 집중 파도 +5');
		}
		if (bonus.selfRecoil > 0) {
			attacker.damage += bonus.selfRecoil;
			fxNotes.push(`반동 피해 ${bonus.selfRecoil}`);
		}

		const statusFromMove =
			bonus.inflictStatus && (!bonus.statusRequiresCoinHead || Boolean(coinResults?.[0]))
				? bonus.inflictStatus
				: undefined;
		const finalStatus = statusFromMove ?? resonance.inflictStatus;
		if (finalStatus && defender.damage < (defender.card.hp ?? 100)) {
			defender.status = finalStatus;
			const sm = CLASSIC_STATUS_KO[finalStatus];
			fxNotes.push(`${sm.icon}${sm.label} 부여`);
			effectBadges.push(`${sm.icon} ${sm.label}!`);
		}
	}

	state.lastEffectBadges = effectBadges;

	const weakTag = hitWeakness ? ' (약점 +20 적중!)' : '';
	const fxSuffix = fxNotes.length > 0 ? ` [${fxNotes.join(' · ')}]` : '';
	state.lastHitBanner = `${attacker.card.name}의 [${attack.name}]! ${total} 데미지${weakTag}${fxSuffix}`;
	pushLog(
		state,
		attackerSide.id,
		`⚔️ '${attacker.card.name}'의 [${attack.name}]! → '${defender.card.name}'에게 ${total} 데미지!${weakTag}${fxSuffix}`,
		'attack'
	);

	const maxHp = defender.card.hp ?? 100;
	if (defender.damage >= maxHp) {
		if (bonus.koBonusEnergy) {
			attacker.attachedEnergies.push(atkType);
		}
		const koCard = defender.card;
		const prizeCount = getPrizeValue(koCard);
		defenderSide.discard.push(koCard);
		defenderSide.active = null;

		let taken = 0;
		while (taken < prizeCount && attackerSide.prizes.length > 0) {
			attackerSide.hand.push(attackerSide.prizes.shift()!);
			taken += 1;
		}

		pushLog(
			state,
			attackerSide.id,
			`💥 '${koCard.name}' 기절(KO)! ${attackerSide.name}이(가) 프라이즈 ${taken}장을 획득했습니다! (남은 프라이즈: ${attackerSide.prizes.length}장)`,
			'ko'
		);

		// 유언(Last Wish) 특성 발동
		for (const wish of getActiveAbilitySpecs(koCard).filter((s) => s.kind === 'last-wish')) {
			const wNotes: string[] = [];
			if (wish.lastWishInflictStatus && attackerSide.active) {
				attackerSide.active.status = wish.lastWishInflictStatus;
				const sm = CLASSIC_STATUS_KO[wish.lastWishInflictStatus];
				wNotes.push(`'${attackerSide.active.card.name}'에게 ${sm.icon}${sm.label}`);
			}
			if (wish.lastWishCounterDamage && attackerSide.active) {
				attackerSide.active.damage += wish.lastWishCounterDamage;
				wNotes.push(`'${attackerSide.active.card.name}'에게 ${wish.lastWishCounterDamage} 반격 피해`);
			}
			if (wish.lastWishDrawCards && wish.lastWishDrawCards > 0) {
				let dr = 0;
				for (let i = 0; i < wish.lastWishDrawCards && defenderSide.deck.length > 0; i += 1) {
					defenderSide.hand.push(defenderSide.deck.shift()!);
					dr += 1;
				}
				if (dr > 0) wNotes.push(`${dr}장 드로우`);
			}
			if (wNotes.length > 0) {
				pushLog(state, defenderSide.id, `🕯️ '${koCard.name}' 유언 특성 [${wish.name}]! (${wNotes.join(' · ')})`, 'trainer');
			}
		}
	}

	// 반동(selfRecoil)·가시(thornsDamage)·유언 반격(lastWishCounterDamage)에 의한 공격자 기절 처리
	if (attackerSide.active && attackerSide.active.damage >= (attackerSide.active.card.hp ?? 100)) {
		const selfKoCard = attackerSide.active.card;
		const selfPrizeCount = getPrizeValue(selfKoCard);
		attackerSide.discard.push(selfKoCard);
		attackerSide.active = null;

		let oppTaken = 0;
		while (oppTaken < selfPrizeCount && defenderSide.prizes.length > 0) {
			defenderSide.hand.push(defenderSide.prizes.shift()!);
			oppTaken += 1;
		}
		pushLog(
			state,
			defenderSide.id,
			`💥 반동/반격 피해로 '${selfKoCard.name}' 동시 기절(KO)! ${defenderSide.name}이(가) 프라이즈 ${oppTaken}장을 획득했습니다!`,
			'ko'
		);
	}

	// 벤치 스플래시로 인한 벤치 포켓몬 기절 정산
	for (let bIdx = defenderSide.bench.length - 1; bIdx >= 0; bIdx -= 1) {
		const bMon = defenderSide.bench[bIdx];
		if (bMon.damage >= (bMon.card.hp ?? 100)) {
			const bCard = bMon.card;
			const bPrize = getPrizeValue(bCard);
			defenderSide.bench.splice(bIdx, 1);
			defenderSide.discard.push(bCard);
			while (bPrize > 0 && attackerSide.prizes.length > 0) {
				attackerSide.hand.push(attackerSide.prizes.shift()!);
				if (bPrize === 1) break;
				break;
			}
			if (bPrize === 2 && attackerSide.prizes.length > 0) {
				attackerSide.hand.push(attackerSide.prizes.shift()!);
			}
			pushLog(state, attackerSide.id, `💥 벤치의 '${bCard.name}' 스플래시 기절(KO)!`, 'ko');
		}
	}

	// 양측 승리 조건 동시 판정 (포켓몬 공식 동시 기절 규칙: 조건 달성 수 비교 → 벤치 생존 수 → 턴 주도자)
	const atkPrizeCleared = attackerSide.prizes.length === 0;
	const atkWipedOpp = !defenderSide.active && defenderSide.bench.length === 0;
	const defPrizeCleared = defenderSide.prizes.length === 0;
	const defWipedOpp = !attackerSide.active && attackerSide.bench.length === 0;

	const atkWinScore = (atkPrizeCleared ? 1 : 0) + (atkWipedOpp ? 1 : 0);
	const defWinScore = (defPrizeCleared ? 1 : 0) + (defWipedOpp ? 1 : 0);

	if (atkWinScore > 0 || defWinScore > 0) {
		let winnerSide: BattlePlayerState;
		if (atkWinScore > defWinScore) {
			winnerSide = attackerSide;
		} else if (defWinScore > atkWinScore) {
			winnerSide = defenderSide;
		} else if (attackerSide.bench.length !== defenderSide.bench.length) {
			winnerSide =
				attackerSide.bench.length > defenderSide.bench.length ? attackerSide : defenderSide;
		} else {
			winnerSide = attackerSide;
		}
		state.winner = winnerSide.id;
		if (atkWinScore > 0 && defWinScore > 0) {
			state.winReason = `양측 동시 기절 판정 ▶ ${winnerSide.name} 최종 승리!`;
		} else if (winnerSide.prizes.length === 0) {
			state.winReason = `${winnerSide.name}이(가) 프라이즈 ${state.initialPrizes}장을 모두 획득하여 승리했습니다!`;
		} else {
			state.winReason = `상대 필드에 남은 포켓몬이 없어 ${winnerSide.name}의 승리!`;
		}
		return null;
	}

	// 빈 배틀필드 벤치 승격 처리 (온라인 AI는 즉시 자동 승격, 유저는 선택 모달 활성화)
	for (const side of [defenderSide, attackerSide]) {
		if (!side.active && side.bench.length > 0 && state.mode === 'online-sim' && side.id === 'p2') {
			side.bench.sort(
				(a, b) =>
					b.attachedEnergies.length - a.attachedEnergies.length ||
					(b.card.hp ?? 0) - (a.card.hp ?? 0)
			);
			const nextMon = side.bench.shift()!;
			side.active = nextMon;
			pushLog(
				state,
				'p2',
				`${side.name}: 기절 후 벤치에서 '${nextMon.card.name}'을(를) 내보냈습니다!`
			);
		}
	}
	if (!defenderSide.active && defenderSide.bench.length > 0) {
		state.awaitingPromoteFor = defenderSide.id;
		return null;
	}
	if (!attackerSide.active && attackerSide.bench.length > 0) {
		state.awaitingPromoteFor = attackerSide.id;
		return null;
	}

	advanceTurnInternal(state);
	return null;
}

export function endTurnWithoutAttack(state: BattleMatchState): void {
	if (state.winner || state.awaitingPromoteFor) return;
	const current = getPlayer(state, state.activePlayer);
	pushLog(state, current.id, `${current.name}이(가) 차례를 마쳤습니다.`);
	advanceTurnInternal(state);
}

function advanceTurnInternal(state: BattleMatchState): void {
	const finishing = getPlayer(state, state.activePlayer);
	finishing.turnDamageBoost = 0;
	finishing.fireDamageBoost = 0;
	if (finishing.active?.status === 'paralyzed') {
		finishing.active.status = 'normal';
	}
	if (finishing.active) {
		finishing.active.evolvedThisTurn = false;
		finishing.active.nextAttackDebuff = 0;
	}
	finishing.bench.forEach((b) => {
		b.evolvedThisTurn = false;
		b.nextAttackDebuff = 0;
	});

	// 포켓몬 체크업 (독 / 화상 / 잠듦 판정)
	for (const side of [state.p1, state.p2]) {
		const mon = side.active;
		if (!mon || mon.status === 'normal') continue;
		if (mon.status === 'poisoned') {
			mon.damage += 10;
			pushLog(state, side.id, `☠️ 독 피해! '${mon.card.name}' HP -10`, 'rule');
		} else if (mon.status === 'burned') {
			mon.damage += 15;
			const cured = Math.random() >= 0.5;
			if (cured) mon.status = 'normal';
			pushLog(
				state,
				side.id,
				`🔥 화상 피해! '${mon.card.name}' HP -15${cured ? ' (🪙앞면: 화상 회복!)' : ''}`,
				'rule'
			);
		} else if (mon.status === 'asleep') {
			if (Math.random() >= 0.5) {
				mon.status = 'normal';
				pushLog(state, side.id, `🌅 '${mon.card.name}'이(가) 잠에서 깨어났습니다!`, 'rule');
			}
		}
		if (mon.damage >= (mon.card.hp ?? 100)) {
			const oppSide = getOpponent(state, side.id);
			const pVal = getPrizeValue(mon.card);
			side.discard.push(mon.card);
			side.active = null;
			for (let i = 0; i < pVal && oppSide.prizes.length > 0; i += 1) {
				oppSide.hand.push(oppSide.prizes.shift()!);
			}
			pushLog(state, oppSide.id, `💥 상태이상으로 '${mon.card.name}' 기절(KO)!`, 'ko');
			if (oppSide.prizes.length === 0 || side.bench.length === 0) {
				state.winner = oppSide.id;
				state.winReason = `${oppSide.name} 승리! (상태이상 기절 제압)`;
				return;
			}
			side.active = side.bench.shift()!;
		}
	}

	const nextId: PlayerId = state.activePlayer === 'p1' ? 'p2' : 'p1';
	state.activePlayer = nextId;
	state.turnNumber += 1;
	state.energyAttachedThisTurn = false;
	state.supporterUsedThisTurn = false;
	state.retreatedThisTurn = false;

	const nextPlayer = getPlayer(state, nextId);
	if (nextPlayer.active) {
		nextPlayer.active.tempShield = 0;
		nextPlayer.active.thornsDamage = 0;
	}
	nextPlayer.bench.forEach((b) => {
		b.tempShield = 0;
		b.thornsDamage = 0;
	});
	if (nextPlayer.deck.length === 0) {
		const opp = getOpponent(state, nextId);
		state.winner = opp.id;
		state.winReason = `${nextPlayer.name}의 덱이 0장(덱 아웃)이 되어 ${opp.name}의 승리!`;
		pushLog(state, 'system', state.winReason, 'ko');
		return;
	}

	const drawn = nextPlayer.deck.shift()!;
	nextPlayer.hand.push(drawn);
	pushLog(
		state,
		'system',
		`── Turn ${state.turnNumber}: ${nextPlayer.name}의 차례 (덱에서 1장 드로우, 남은 덱 ${nextPlayer.deck.length}장) ──`,
		'rule'
	);
}

export const BATTLE_DEMO_CARDS = {
	basic: MOLTRES_EX,
	evolution: CHARIZARD_EX,
	supporter: GIOVANNI,
	psychicMon: MEWTWO_EX,
	lightningMon: PIKACHU_EX
};

export interface OpponentPreAttackResult {
	attackIndex: number;
	playedCard?: {
		kind: 'basic-summon' | 'evolution' | 'energy-attach' | 'trainer-cutin';
		card: TcgCard;
		headline: string;
		subline: string;
		targetInstanceId?: string;
	};
}

/**
 * 상대 유저(P2)가 공격 직전까지 수행할 벤치 전개·진화·에너지·서포트 액션을 처리하고,
 * 이어서 발동할 최적 기술 인덱스(없으면 -1)를 반환합니다.
 */
export function prepareSimulatedOpponentActions(state: BattleMatchState): OpponentPreAttackResult {
	if (state.winner || state.activePlayer !== 'p2' || state.awaitingPromoteFor) {
		return { attackIndex: -1 };
	}
	const p2 = state.p2;
	let playedCard: OpponentPreAttackResult['playedCard'];

	for (const card of [...p2.hand]) {
		if (p2.bench.length >= 4) break;
		if (isBasicPokemon(card)) {
			if (!playBasicToBench(state, card.id)) {
				const newest = p2.bench[p2.bench.length - 1];
				playedCard = {
					kind: 'basic-summon',
					card,
					headline: `${card.name} 벤치 출전!`,
					subline: `${p2.name}의 기본 포켓몬 소환`,
					targetInstanceId: newest?.instanceId
				};
			}
		}
	}

	for (const card of [...p2.hand]) {
		if (!card.evolvesFrom) continue;
		const targets = [p2.active, ...p2.bench].filter((f): f is FieldPokemon => Boolean(f));
		const matchTarget = targets.find(
			(t) => t.card.name === card.evolvesFrom && t.playedTurn < state.turnNumber && !t.evolvedThisTurn
		);
		if (matchTarget && !evolveFieldPokemon(state, card.id, matchTarget.instanceId)) {
			playedCard = {
				kind: 'evolution',
				card,
				headline: `${card.evolvesFrom} ▶ ${card.name}!`,
				subline: '진화 성공 · 특수상태 완전 회복',
				targetInstanceId: matchTarget.instanceId
			};
		}
	}

	const energyCard = p2.hand.find((c) => c.supertype === 'Energy');
	if (energyCard && p2.active) {
		const maxNeed = Math.max(...(p2.active.card.attacks?.map((a) => a.cost.length) ?? [2]), 2);
		const target =
			p2.active.attachedEnergies.length < maxNeed || p2.bench.length === 0
				? p2.active
				: p2.bench[0];
		if (!attachEnergyFromHand(state, energyCard.id, target.instanceId)) {
			playedCard ??= {
				kind: 'energy-attach',
				card: energyCard,
				headline: `${target.card.name} 에너지 차징!`,
				subline: `${energyCard.name} 부착 완료`,
				targetInstanceId: target.instanceId
			};
		}
	}

	const healCard = p2.hand.find((c) => c.name === '민화');
	const boostCard = p2.hand.find((c) => c.name === '비주기');
	const chosenTrainer = healCard && p2.active && p2.active.damage >= 50 ? healCard : boostCard;
	if (chosenTrainer && !playSupporterCard(state, chosenTrainer.id)) {
		playedCard = {
			kind: 'trainer-cutin',
			card: chosenTrainer,
			headline: `서포트 [${chosenTrainer.name}] 발동!`,
			subline: chosenTrainer.trainerEffect ?? '트레이너즈 효과 적용',
			targetInstanceId: p2.active?.instanceId
		};
	}

	let bestIdx = -1;
	let bestDmg = -1;
	if (
		!(state.turnNumber === 1 && state.activePlayer === state.firstPlayer) &&
		p2.active &&
		p2.active.status !== 'paralyzed' &&
		p2.active.status !== 'asleep' &&
		p2.active.card.attacks?.length
	) {
		p2.active.card.attacks.forEach((atk, idx) => {
			if (canPayAttackCost(p2.active!.attachedEnergies, atk.cost)) {
				const est = state.p1.active
					? computeAttackDamage(p2.active!, state.p1.active, atk.damage, p2, atk.text, atk.cost.length, state.stadiumTheme).total
					: Number.parseInt(atk.damage.replace(/[^0-9]/g, ''), 10) || 20;
				if (est >= bestDmg) {
					bestDmg = est;
					bestIdx = idx;
				}
			}
		});
	}

	return { attackIndex: bestIdx, playedCard };
}

/**
 * 온라인 유저 대결 시뮬레이션 모드에서 P2(상대 유저)가 자기 차례에 실제 유저처럼
 * 벤치 전개 → 진화 → 에너지 부착 → 서포트 사용 → 공격까지 수행합니다.
 */
export function runSimulatedOpponentTurn(state: BattleMatchState): void {
	const { attackIndex } = prepareSimulatedOpponentActions(state);
	if (attackIndex >= 0) {
		const emotes = ['⚡ 번개 속공 간다!', '🔥 좋은 승부네요!', '😎 이 기술로 승부!'];
		state.p2.lastEmote = emotes[state.turnNumber % emotes.length];
		executeAttack(state, attackIndex);
		return;
	}
	endTurnWithoutAttack(state);
}
```

#### F-3. 택티컬 상태 타입 (`src/lib/domain/tactical-types.ts`)
```ts
import type { StadiumThemeId } from '#lib/components/battle/battle-vfx';
import type { SpecialCondition } from './ability-effects';
import type { BattleLogItem, PlayerId } from './battle-engine';
import type { TacticalCard, TrapTier, TrapTrigger } from './tactical-catalog';
import type { BattleLeagueId } from './types';

export type TacticalArchetypeId = 'my-deck' | 'psychic-flip' | 'fire-blitz' | 'lightning-sweep';

export interface TacticalMonsterSlot {
	instanceId: string;
	slotIndex: number; // 0, 1, 2
	card: TacticalCard;
	faceDown: boolean;
	damage: number;
	status: SpecialCondition;
	attachedEnergies: string[];
	summonedTurn: number;
	evolvedThisTurn: boolean;
	flippedOnce: boolean;
	overheatUntilTurn: number; // >= turnNumber 이면 고화력 기술 잠금
	tempAttackPenalty: number; // 이번 턴 공격력 감소치
	tempShield: number; // 이번 턴 받는 피해 경감치
	thornsDamage: number; // 피격 시 공격자에게 되돌려줄 가시 반격 피해
}

export interface TacticalTrapSlot {
	instanceId: string;
	slotIndex: number; // 0, 1, 2
	card: TacticalCard;
	setTurn: number; // setTurn === match.turnNumber 이면 첫 턴 발동 불가
	revealed: boolean; // 고오스 플립 등으로 투시 공개 여부
	sealedTurn: number; // === match.turnNumber 이면 발동 봉인
}

export interface TacticalSharedField {
	card: TacticalCard;
	owner: PlayerId;
	playedTurn: number;
	stadiumTheme: StadiumThemeId;
}

export interface TacticalChainPrompt {
	id: string;
	trigger: Exclude<TrapTrigger, 'free-chain'>; // 'on-attack' | 'on-summon'
	defender: PlayerId;
	availableTrapSlotIndices: number[];
	headline: string;
	detail: string;
	// 보류 중인 이벤트 컨텍스트
	attackerSlotIndex?: number;
	targetSlotIndex?: number;
	attackIndex?: number;
	summonedSlotIndex?: number;
}

export interface TacticalPlayerState {
	id: PlayerId;
	name: string;
	rankLabel: string;
	avatarEmoji: string;
	archetype: TacticalArchetypeId;
	deckCp: number;
	cpCap: number;
	knockoutsScored: number;
	targetKnockouts: number;
	frontRow: (TacticalMonsterSlot | null)[]; // 고정 길이 3
	trapRow: (TacticalTrapSlot | null)[]; // 고정 길이 3
	hand: TacticalCard[];
	deck: TacticalCard[];
	prizes: TacticalCard[];
	discard: TacticalCard[];
	summonedThisTurn: boolean;
	energyAttachedThisTurn: boolean;
	supporterUsedThisTurn: boolean;
	fieldPlayedThisTurn: boolean;
	attackedThisTurn: boolean;
	turnDamageBoost: number;
	fireDamageBoost: number;
	lastEmote?: string;
}

export interface TacticalMatchState {
	roomId: string;
	mode: 'online-sim' | 'local-pvp';
	leagueId: BattleLeagueId;
	deckSize: number;
	cpCap: number;
	targetKnockouts: number;
	turnNumber: number;
	activePlayer: PlayerId;
	firstPlayer: PlayerId;
	sharedField: TacticalSharedField | null;
	stadiumTheme?: string;
	pendingChain: TacticalChainPrompt | null;
	winner: PlayerId | null;
	winReason: string | null;
	lastBanner: string | null;
	rewardGranted: boolean;
	p1: TacticalPlayerState;
	p2: TacticalPlayerState;
	logs: BattleLogItem[];
}

export const TACTICAL_CP_CAPS: Record<BattleLeagueId, { cpCap: number; targetKos: number }> = {
	rookie20: { cpCap: 45, targetKos: 3 }
};

export function canActivateTrapNow(
	trap: TacticalTrapSlot | null,
	turnNumber: number
): { ok: boolean; reason?: string } {
	if (!trap) return { ok: false, reason: '빈 함정 슬롯입니다.' };
	if (trap.setTurn >= turnNumber) {
		return { ok: false, reason: '세트한 첫 턴에는 함정 카드를 발동할 수 없습니다.' };
	}
	if (trap.sealedTurn === turnNumber) {
		return { ok: false, reason: '이번 턴 플립 효과로 봉인된 함정입니다.' };
	}
	return { ok: true };
}

export function getTrapTierLabel(tier?: TrapTier): string {
	if (tier === 'ultra') return '👑 울트라';
	if (tier === 'rare') return '💎 레어';
	return '🛡️ 노말';
}
```

#### F-4. 택티컬 매치 셋업 · 행동 (`src/lib/domain/tactical-battle-engine.ts`)
```ts
import { canPayAttackCost, type PlayerId } from './battle-engine';
import { LEAGUE_CONFIGS } from './leveling-system';
import type { TacticalCard } from './tactical-catalog';
import { buildCustomTacticalDeck, buildTacticalArchetypeDeck } from './tactical-decks';
import {
	applyEnterOrEvolveAbilities,
	destroyMonsterDirectly,
	drawCards,
	getTacticalOpponent,
	getTacticalPlayer,
	pushTacticalLog,
	sweepKnockouts,
	triggerMonsterFlip
} from './tactical-effects';
import { resolveTrapSlot, type TrapResolutionOutcome } from './tactical-trap-effects';
import {
	canActivateTrapNow,
	TACTICAL_CP_CAPS,
	type TacticalArchetypeId,
	type TacticalMatchState,
	type TacticalMonsterSlot,
	type TacticalPlayerState
} from './tactical-types';
import type { BattleLeagueId, TcgCard } from './types';

let instSeq = 1;
function nextInst(prefix: string): string {
	instSeq += 1;
	return `${prefix}-${instSeq}`;
}

function shuffle<T>(arr: T[]): T[] {
	const copy = [...arr];
	for (let i = copy.length - 1; i > 0; i -= 1) {
		const j = Math.floor(Math.random() * (i + 1));
		[copy[i], copy[j]] = [copy[j], copy[i]];
	}
	return copy;
}

function createMonsterSlot(
	card: TacticalCard,
	slotIndex: number,
	faceDown: boolean,
	turnNumber: number
): TacticalMonsterSlot {
	return {
		instanceId: nextInst('tmon'),
		slotIndex,
		card,
		faceDown,
		damage: 0,
		status: 'normal',
		attachedEnergies: [],
		summonedTurn: turnNumber,
		evolvedThisTurn: false,
		flippedOnce: false,
		overheatUntilTurn: 0,
		tempAttackPenalty: 0,
		tempShield: 0,
		thornsDamage: 0
	};
}

function setupSide(
	id: PlayerId,
	name: string,
	rankLabel: string,
	avatarEmoji: string,
	archetype: TacticalArchetypeId,
	leagueId: BattleLeagueId,
	customDeck?: { cards: TcgCard[]; deckName: string }
): TacticalPlayerState {
	const built =
		customDeck && customDeck.cards.length > 0
			? buildCustomTacticalDeck(customDeck.cards, customDeck.deckName, leagueId)
			: buildTacticalArchetypeDeck(
					archetype === 'my-deck' ? 'psychic-flip' : archetype,
					leagueId
				);
	const { targetKos } = TACTICAL_CP_CAPS[leagueId];
	let pool = shuffle(built.cards);

	// 첫 출전 기본 몬스터 1장 확보 후 나머지 19장에서 순수 랜덤 셔플 순서대로 시작 손패 5장 · 프라이즈 분리
	const starterIdx = pool.findIndex(
		(c) => c.supertype === 'Pokémon' && !c.evolvesFrom
	);
	const starter = pool.splice(Math.max(0, starterIdx), 1)[0];

	// 첫 기본 포켓몬 앞쪽에는 비포켓몬 카드만 남아 있으므로 다시 섞어 손패 편향을 제거
	pool = shuffle(pool);
	const hand = pool.splice(0, 5);
	const prizes = pool.splice(0, targetKos);
	const frontRow: (TacticalMonsterSlot | null)[] = [
		createMonsterSlot(starter, 0, id === 'p2' && starter.tactical.kind === 'flip-monster', 0),
		null,
		null
	];

	return {
		id,
		name,
		rankLabel,
		avatarEmoji,
		archetype,
		deckCp: built.totalCp,
		cpCap: built.cpCap,
		knockoutsScored: 0,
		targetKnockouts: targetKos,
		frontRow,
		trapRow: [null, null, null],
		hand,
		deck: pool,
		prizes,
		discard: [],
		summonedThisTurn: false,
		energyAttachedThisTurn: false,
		supporterUsedThisTurn: false,
		fieldPlayedThisTurn: false,
		attackedThisTurn: false,
		turnDamageBoost: 0,
		fireDamageBoost: 0
	};
}

// 새 매치마다 무작위로 만나는 상대
const TACTICAL_RIVALS: { archetype: TacticalArchetypeId; name: string; emoji: string }[] = [
	{ archetype: 'psychic-flip', name: '그린 (초능력 매복 AI)', emoji: '🔮' },
	{ archetype: 'fire-blitz', name: '블레이즈 (화산 속공 AI)', emoji: '🔥' },
	{ archetype: 'lightning-sweep', name: '볼트 (썬더 스윕 AI)', emoji: '⚡' }
];

function pickRandom<T>(list: readonly T[]): T {
	return list[Math.floor(Math.random() * list.length)];
}

export function createTacticalMatch(
	mode: 'online-sim' | 'local-pvp' = 'online-sim',
	leagueId: BattleLeagueId = 'rookie20',
	p1Archetype: TacticalArchetypeId = 'psychic-flip',
	customDeck?: { cards: TcgCard[]; deckName: string }
): TacticalMatchState {
	const cfg = LEAGUE_CONFIGS[leagueId];
	const { cpCap, targetKos } = TACTICAL_CP_CAPS[leagueId];
	const rival = pickRandom(TACTICAL_RIVALS);
	const oppArchetype: TacticalArchetypeId = rival.archetype;

	const useCustom = p1Archetype === 'my-deck' && customDeck && customDeck.cards.length > 0;
	const p1 = setupSide(
		'p1',
		'나 (트레이너)',
		useCustom ? customDeck.deckName : `${cfg.badge} 전술가`,
		'🧢',
		p1Archetype,
		leagueId,
		useCustom ? customDeck : undefined
	);
	const p2 = setupSide(
		'p2',
		mode === 'online-sim' ? rival.name : '상대 트레이너 (2P)',
		'TACTICAL PRO',
		rival.emoji,
		oppArchetype,
		leagueId
	);

	// 1턴 시작 드로우 1장
	drawCards(p1, 1);

	const match: TacticalMatchState = {
		roomId: `TAC-${Math.floor(1000 + Math.random() * 9000)}`,
		mode,
		leagueId,
		deckSize: cfg.deckSize,
		cpCap,
		targetKnockouts: targetKos,
		turnNumber: 1,
		activePlayer: 'p1',
		firstPlayer: 'p1',
		sharedField: null,
		pendingChain: null,
		winner: null,
		winReason: null,
		lastBanner: `택티컬 실력전 개막! (${p1.deckCp}/${cpCap} CP · 목표 제압 ${targetKos})`,
		rewardGranted: false,
		p1,
		p2,
		logs: []
	};

	pushTacticalLog(
		match,
		'system',
		`🧠 택티컬 하이브리드 룰 개막 — 전열 3출전존(앞/뒷면) · 함정 3존(첫 턴 발동 불가, 개수 무제한) · 중앙 필드 존 · CP 상한 ${cpCap}`,
		'rule'
	);
	return match;
}

function findReadyTraps(
	defender: TacticalPlayerState,
	trigger: 'on-attack' | 'on-summon',
	turnNumber: number
): number[] {
	const indices: number[] = [];
	defender.trapRow.forEach((slot, idx) => {
		if (!slot) return;
		if (slot.card.tactical.trapTrigger !== trigger) return;
		if (canActivateTrapNow(slot, turnNumber).ok) indices.push(idx);
	});
	return indices;
}

export function summonTacticalMonster(
	match: TacticalMatchState,
	handCardId: string,
	slotIndex: number,
	faceDown: boolean
): string | null {
	if (match.winner || match.pendingChain) return '현재 체인 처리 대기 중입니다.';
	const me = getTacticalPlayer(match, match.activePlayer);
	const opp = getTacticalOpponent(match, match.activePlayer);

	if (me.summonedThisTurn) return '출전 존 소환은 한 턴에 1마리만 가능합니다.';
	if (slotIndex < 0 || slotIndex > 2 || me.frontRow[slotIndex] !== null) {
		return '비어 있는 출전 존(1~3번)을 선택해주세요.';
	}
	const cardIdx = me.hand.findIndex((c) => c.id === handCardId);
	if (cardIdx < 0) return '손패에서 카드를 찾을 수 없습니다.';
	const card = me.hand[cardIdx];
	if (card.supertype !== 'Pokémon' || card.evolvesFrom) {
		return '기본 포켓몬만 출전 존에 바로 소환할 수 있습니다.';
	}

	me.hand.splice(cardIdx, 1);
	me.frontRow[slotIndex] = createMonsterSlot(card, slotIndex, faceDown, match.turnNumber);
	me.summonedThisTurn = true;

	if (!faceDown && match.sharedField?.card.tactical.fieldId === 'field-emerald' && card.types?.includes('Grass')) {
		me.frontRow[slotIndex]!.damage = 0;
		me.frontRow[slotIndex]!.tempShield = Math.max(me.frontRow[slotIndex]!.tempShield, 15);
	}

	const label = faceDown ? '🎴 뒷면 매복 세트' : `⚔️ '${card.name}' 앞면 출격`;
	match.lastBanner = `${me.name}: ${slotIndex + 1}번 존 ${label}!`;
	pushTacticalLog(match, me.id, `${slotIndex + 1}번 출전 존에 ${label}!`, 'rule');

	if (!faceDown) {
		applyEnterOrEvolveAbilities(match, me.id, slotIndex, 'on-enter');
	}

	// 상대 on-summon 함정 체인 체크
	const ready = findReadyTraps(opp, 'on-summon', match.turnNumber);
	if (ready.length > 0) {
		if (match.mode === 'online-sim' && opp.id === 'p2') {
			resolveTrapSlot(match, 'p2', ready[0], { summonedSlotIndex: slotIndex });
		} else {
			match.pendingChain = {
				id: nextInst('chain'),
				trigger: 'on-summon',
				defender: opp.id,
				availableTrapSlotIndices: ready,
				headline: `⚡ 상대가 ${slotIndex + 1}번 존에 몬스터를 소환했습니다!`,
				detail: '세트해 둔 [소환 반응형 함정]을 지금 체인 발동하시겠습니까?',
				summonedSlotIndex: slotIndex
			};
		}
	}
	return null;
}

export function manualFlipMonster(match: TacticalMatchState, slotIndex: number): string | null {
	if (match.winner || match.pendingChain) return '현재 행동할 수 없습니다.';
	const me = getTacticalPlayer(match, match.activePlayer);
	const slot = me.frontRow[slotIndex];
	if (!slot || !slot.faceDown) return '뒷면 상태인 포켓몬만 반전할 수 있습니다.';
	if (slot.summonedTurn >= match.turnNumber) {
		return '뒷면으로 세트한 당일 턴에는 직접 앞면으로 뒤집을 수 없습니다. (다음 내 턴부터 가능)';
	}
	triggerMonsterFlip(match, me.id, slotIndex, true);
	return null;
}

export function attachTacticalEnergy(
	match: TacticalMatchState,
	handCardId: string,
	slotIndex: number
): string | null {
	if (match.winner || match.pendingChain) return '현재 행동할 수 없습니다.';
	const me = getTacticalPlayer(match, match.activePlayer);
	if (me.energyAttachedThisTurn) return '에너지는 한 턴에 1개만 부착할 수 있습니다.';
	const target = me.frontRow[slotIndex];
	if (!target) return '에너지를 붙일 포켓몬 슬롯이 비어 있습니다.';

	const cardIdx = me.hand.findIndex((c) => c.id === handCardId);
	if (cardIdx < 0 || me.hand[cardIdx].supertype !== 'Energy') return '유효한 에너지 카드가 아닙니다.';
	const energyCard = me.hand.splice(cardIdx, 1)[0];
	const elem = energyCard.types?.[0] ?? 'Colorless';

	target.attachedEnergies.push(elem);
	me.energyAttachedThisTurn = true;
	pushTacticalLog(
		match,
		me.id,
		`${slotIndex + 1}번 존 ${target.faceDown ? '뒷면 매복 몬스터(암호화 오브 +1)' : `'${target.card.name}'`}에 ${target.faceDown ? '에너지' : energyCard.name} 부착!`,
		'trainer'
	);
	return null;
}

export function setTacticalTrap(
	match: TacticalMatchState,
	handCardId: string,
	preferredSlot?: number
): string | null {
	if (match.winner || match.pendingChain) return '현재 행동할 수 없습니다.';
	const me = getTacticalPlayer(match, match.activePlayer);
	const cardIdx = me.hand.findIndex((c) => c.id === handCardId);
	if (cardIdx < 0 || me.hand[cardIdx].tactical.kind !== 'trap') return '함정 카드가 아닙니다.';

	const slotIdx =
		preferredSlot !== undefined && me.trapRow[preferredSlot] === null
			? preferredSlot
			: me.trapRow.findIndex((s) => s === null);
	if (slotIdx < 0) return '함정 존 3칸이 모두 가득 찼습니다.';

	const trapCard = me.hand.splice(cardIdx, 1)[0];
	me.trapRow[slotIdx] = {
		instanceId: nextInst('trap'),
		slotIndex: slotIdx,
		card: trapCard,
		setTurn: match.turnNumber,
		revealed: false,
		sealedTurn: 0
	};
	match.lastBanner = `🪤 후열 ${slotIdx + 1}번 함정 존 세트 완료! (다음 턴부터 발동 가능)`;
	pushTacticalLog(
		match,
		me.id,
		`후열 ${slotIdx + 1}번 함정 존에 카드를 뒷면 세트했습니다. (선공·후공 개수 제한 없음, 다음 턴부터 발동 가능)`,
		'rule'
	);
	return null;
}

export function activateFreeChainTrap(
	match: TacticalMatchState,
	ownerId: PlayerId,
	trapSlotIndex: number,
	chosenEnemySlot?: number,
	chosenAllySlot?: number
): string | null {
	if (match.winner) return '이미 종료된 경기입니다.';
	const owner = getTacticalPlayer(match, ownerId);
	const slot = owner.trapRow[trapSlotIndex];
	if (!slot) return '빈 함정 슬롯입니다.';
	if (slot.card.tactical.trapTrigger !== 'free-chain') {
		return '이 함정은 공격 선언 시 또는 상대 소환 시에만 체인 발동할 수 있습니다.';
	}
	const res = resolveTrapSlot(match, ownerId, trapSlotIndex, {
		chosenEnemySlot,
		chosenAllySlot
	});
	return res.activated ? null : (res.error ?? '발동 불가');
}

export function playTacticalFieldOrSupporter(
	match: TacticalMatchState,
	handCardId: string
): string | null {
	if (match.winner || match.pendingChain) return '현재 행동할 수 없습니다.';
	const me = getTacticalPlayer(match, match.activePlayer);
	const idx = me.hand.findIndex((c) => c.id === handCardId);
	if (idx < 0) return '손패에서 카드를 찾을 수 없습니다.';
	const card = me.hand[idx];

	if (card.tactical.kind === 'field') {
		if (me.fieldPlayedThisTurn) return '필드 카드는 한 턴에 1장만 발동할 수 있습니다.';
		me.hand.splice(idx, 1);
		if (match.sharedField) {
			const prevOwner = getTacticalPlayer(match, match.sharedField.owner);
			prevOwner.discard.push(match.sharedField.card);
		}
		match.sharedField = {
			card,
			owner: me.id,
			playedTurn: match.turnNumber,
			stadiumTheme: card.tactical.stadiumTheme ?? 'astral-shrine'
		};
		me.fieldPlayedThisTurn = true;
		match.lastBanner = `🏟️ 공유 필드 전개: ${card.name}!`;
		pushTacticalLog(match, me.id, `🏟️ 중앙 필드 존에 '${card.name}' 발동! (환경 변경)`, 'trainer');
		return null;
	}

	if (card.supertype === 'Trainer') {
		const isItem = card.subtypes?.includes('아이템') || card.subtypes?.includes('Item');
		if (!isItem && me.supporterUsedThisTurn) {
			return '서포트 카드는 한 턴에 1장만 사용할 수 있습니다.';
		}
		me.hand.splice(idx, 1);
		me.discard.push(card);
		if (!isItem) {
			me.supporterUsedThisTurn = true;
		}

		if (card.name === '몬스터볼') {
			const basicIdx = me.deck.findIndex((c) => c.supertype === 'Pokémon' && !c.evolvesFrom);
			if (basicIdx >= 0 && me.hand.length < 10) {
				const [found] = me.deck.splice(basicIdx, 1);
				me.hand.push(found);
				match.lastBanner = `🔴 아이템 '몬스터볼' 발동! ('${found.name}' 서치)`;
				pushTacticalLog(match, me.id, `🔴 아이템 '몬스터볼' 발동: 덱에서 기본 포켓몬 '${found.name}' 서치!`, 'trainer');
			} else {
				drawCards(me, 1);
				match.lastBanner = `🔴 아이템 '몬스터볼' 발동! (덱에서 1장 드로우)`;
				pushTacticalLog(match, me.id, `🔴 아이템 '몬스터볼' 발동: 덱에서 카드 1장 드로우!`, 'trainer');
			}
		} else if (card.name.includes('박사의 연구')) {
			drawCards(me, 2);
			match.lastBanner = `✨ '${card.name}' 발동! (덱에서 카드 2장 드로우)`;
			pushTacticalLog(match, me.id, `✨ 서포트 '${card.name}' 발동: 덱에서 2장 드로우!`, 'trainer');
		} else if (card.name === '강연') {
			me.fireDamageBoost += 30;
			match.lastBanner = `🔥 서포트 '강연' 발동! (이번 턴 불꽃 포켓몬 공격 피해 +30)`;
			pushTacticalLog(match, me.id, `🔥 서포트 '강연' 발동: 이번 턴 불꽃 포켓몬 기술 피해 +30!`, 'trainer');
		} else if (card.name === '비주기') {
			me.turnDamageBoost += 20;
			match.lastBanner = `🕶️ 서포트 '비주기' 발동! (이번 턴 공격 피해 +20)`;
			pushTacticalLog(match, me.id, `🕶️ 서포트 '비주기' 발동: 이번 턴 내 포켓몬 기술 피해 +20!`, 'trainer');
		} else if (card.name === '초련') {
			const opp = getTacticalOpponent(match, match.activePlayer);
			const oppFront = opp.frontRow.filter((s): s is TacticalMonsterSlot => Boolean(s));
			oppFront.forEach((m) => {
				m.tempShield = 0;
			});
			const threat = [...oppFront].sort(
				(a, b) => b.attachedEnergies.length - a.attachedEnergies.length
			)[0];
			if (threat) {
				threat.tempAttackPenalty += 15;
			}
			drawCards(me, 1);
			match.lastBanner = `🌀 서포트 '초련' 발동! (상대 보호막 해제·교란 -15 & 1장 드로우)`;
			pushTacticalLog(
				match,
				me.id,
				`🌀 서포트 '초련' 발동: 상대 전열 보호막 해제·주력 공격력 -15 교란 및 1장 드로우!`,
				'trainer'
			);
		} else if (card.name === '이슬') {
			const target = me.frontRow.find((s) => s && !s.faceDown && s.card.types?.includes('Water')) ?? me.frontRow.find(Boolean);
			if (target) target.attachedEnergies.push('Water');
			match.lastBanner = `💧 서포트 '이슬' 발동! (전열 포켓몬에 물 에너지 +1 가속)`;
			pushTacticalLog(match, me.id, `💧 서포트 '이슬' 발동: 물 에너지 1개 즉시 가속 부착!`, 'trainer');
		} else if (card.name === '민화' || card.name === '상처약') {
			const healAmt = card.name === '민화' ? 50 : 20;
			const target =
				me.frontRow
					.filter((s): s is TacticalMonsterSlot => Boolean(s) && (s!.damage > 0 || (card.name === '민화' && s!.status !== 'normal')))
					.sort((a, b) => b.damage - a.damage)[0] ?? me.frontRow.find(Boolean);
			if (target) {
				target.damage = Math.max(0, target.damage - healAmt);
				if (card.name === '민화') target.status = 'normal';
			}
			match.lastBanner = `🌿 '${card.name}' 발동! (전열 포켓몬 HP +${healAmt} 회복${card.name === '민화' ? ' · 상태이상 치유' : ''})`;
			pushTacticalLog(
				match,
				me.id,
				`🌿 '${card.name}' 발동: 전열 포켓몬 HP ${healAmt} 회복${card.name === '민화' ? ' 및 상태이상 완전 회복' : ''}!`,
				'trainer'
			);
		} else {
			me.turnDamageBoost += 20;
			drawCards(me, 1);
			match.lastBanner = `✨ 서포트 '${card.name}' 발동! (이번 턴 피해 +20 & 1드로우)`;
			pushTacticalLog(match, me.id, `✨ 서포트 '${card.name}' 발동: 공격력 +20 & 카드 1장 드로우!`, 'trainer');
		}
		return null;
	}
	return '이 카드는 직접 발동할 수 없습니다.';
}

export function evolveTacticalMonster(
	match: TacticalMatchState,
	handCardId: string,
	slotIndex: number
): string | null {
	if (match.winner || match.pendingChain) return '현재 행동할 수 없습니다.';
	const me = getTacticalPlayer(match, match.activePlayer);
	const slot = me.frontRow[slotIndex];
	if (!slot || slot.faceDown) return '앞면 상태의 진화 전 포켓몬 슬롯을 선택해주세요.';
	if (slot.summonedTurn >= match.turnNumber || slot.evolvedThisTurn) {
		return '이번 턴에 소환했거나 이미 진화한 포켓몬은 진화할 수 없습니다.';
	}
	const idx = me.hand.findIndex((c) => c.id === handCardId);
	if (idx < 0) return '손패에서 카드를 찾을 수 없습니다.';
	const evoCard = me.hand[idx];
	if (evoCard.evolvesFrom !== slot.card.name) {
		return `'${evoCard.name}'은(는) '${evoCard.evolvesFrom}' 위에서만 진화할 수 있습니다.`;
	}
	me.hand.splice(idx, 1);
	slot.card = evoCard;
	slot.status = 'normal';
	slot.evolvedThisTurn = true;
	match.lastBanner = `✨ ${evoCard.name}(으)로 진화 완료!`;
	pushTacticalLog(match, me.id, `✨ ${slotIndex + 1}번 존 '${evoCard.name}' 진화!`, 'trainer');
	applyEnterOrEvolveAbilities(match, me.id, slotIndex, 'on-evolve');
	return null;
}
```

#### F-5. 택티컬 전투 커밋 · 턴 종료 · AI (`src/lib/domain/tactical-combat.ts`)
```ts
import { getActiveAbilitySpecs } from './ability-effects';
import {
	parseAttackBonusSpec,
	resolveResonanceEffect,
	rollCoinFlips
} from './attack-effects';
import { canPayAttackCost, isBasicPokemon, type PlayerId } from './battle-engine';
import {
	attachTacticalEnergy,
	manualFlipMonster,
	playTacticalFieldOrSupporter,
	setTacticalTrap,
	summonTacticalMonster
} from './tactical-battle-engine';
import type { TacticalCard } from './tactical-catalog';
import {
	CONDITION_KO_META,
	drawCards,
	getTacticalOpponent,
	getTacticalPlayer,
	pushTacticalLog,
	sweepKnockouts,
	triggerMonsterFlip
} from './tactical-effects';
import { resolveTrapSlot, type TrapResolutionOutcome } from './tactical-trap-effects';
import {
	canActivateTrapNow,
	type TacticalMatchState,
	type TacticalMonsterSlot,
	type TacticalPlayerState
} from './tactical-types';

let chainSeq = 1;

export function parseTacticalDamage(raw?: string): number {
	if (!raw) return 0;
	const n = parseInt(raw.replace(/[^0-9]/g, ''), 10);
	return Number.isFinite(n) ? n : 0;
}

export function computeTacticalAuraAttackBoost(
	side: TacticalPlayerState,
	attackerElem: string,
	attackCostLen = 99
): number {
	let boost = 0;
	const seenNames = new Set<string>();
	for (const slot of side.frontRow) {
		if (!slot || slot.faceDown) continue;
		for (const spec of getActiveAbilitySpecs(slot.card)) {
			if (spec.kind !== 'aura' || seenNames.has(spec.name)) continue;
			let applied = false;
			if (spec.auraAllyDamageBoost) {
				if (!spec.auraAllyDamageBoost.element || spec.auraAllyDamageBoost.element === attackerElem) {
					boost += spec.auraAllyDamageBoost.amount;
					applied = true;
				}
			}
			if (spec.auraQuickMoveBoost && attackCostLen <= 1) {
				boost += spec.auraQuickMoveBoost;
				applied = true;
			}
			if (applied) {
				seenNames.add(spec.name);
			}
		}
	}
	return boost;
}

export function computeTacticalAuraSelfShield(defender: TacticalMonsterSlot | null): number {
	if (!defender || defender.faceDown) return 0;
	let shield = 0;
	const seenNames = new Set<string>();
	for (const spec of getActiveAbilitySpecs(defender.card)) {
		if (spec.kind === 'aura' && spec.auraSelfShield && !seenNames.has(spec.name)) {
			shield += spec.auraSelfShield;
			seenNames.add(spec.name);
		}
	}
	return shield;
}

function countMatchingFrontAllies(
	side: TacticalPlayerState,
	attackerSlotIndex: number,
	elementFilter?: string,
	isBenchStyleScaling = false
): number {
	// 공식 '벤치의 [속성] 포켓몬 수 × 30'(최대 3마리=90)과 택티컬 3전열(최대 3슬롯=90)이 정확히 1:1 등가가 되도록 앞면 전열 개체수 집계
	let count = 0;
	side.frontRow.forEach((slot, idx) => {
		if (!slot || slot.faceDown) return;
		if (!isBenchStyleScaling && idx === attackerSlotIndex && false) return;
		if (!elementFilter || slot.card.types?.includes(elementFilter)) {
			count += 1;
		}
	});
	return count;
}

export function isAttackLockedByOverheat(
	mon: TacticalMonsterSlot,
	attackIndex: number,
	baseDmg: number,
	turnNumber: number
): boolean {
	if (mon.overheatUntilTurn < turnNumber) return false;
	const totalAttacks = mon.card.attacks?.length ?? 1;
	if (totalAttacks > 1 && attackIndex > 0) return true;
	return baseDmg >= 40;
}

export function previewTacticalDamage(
	match: TacticalMatchState,
	attackerSide: TacticalPlayerState,
	attacker: TacticalMonsterSlot,
	defender: TacticalMonsterSlot | null,
	rawDamage?: string,
	attackText?: string,
	attackCostLen = 1
): { total: number; hitWeakness: boolean } {
	const rawBase = parseTacticalDamage(rawDamage);
	const bonus = parseAttackBonusSpec(attackText, rawDamage);
	const atkElem = attacker.card.types?.[0] ?? 'Colorless';

	let coreDmg = rawBase;
	if (bonus.allyCountScaling) {
		const allies = countMatchingFrontAllies(
			attackerSide,
			attacker.slotIndex,
			bonus.allyCountScaling.element,
			true
		);
		const scaled = allies * bonus.allyCountScaling.damagePerAlly;
		coreDmg = bonus.allyCountScaling.replaceBase ? scaled : coreDmg + scaled;
	}
	if (bonus.coinFlips) {
		// 프리뷰에서는 멀티 코인 기대값(절반 앞면 올림) 또는 기본+앞면 보너스 기대치 표시
		if (bonus.coinFlips.replaceBase) {
			const expectedHeads = Math.ceil(bonus.coinFlips.count / 2);
			coreDmg = expectedHeads * bonus.coinFlips.damagePerHead;
		}
	}

	let total =
		coreDmg +
		attackerSide.turnDamageBoost +
		computeTacticalAuraAttackBoost(attackerSide, atkElem, attackCostLen) -
		attacker.tempAttackPenalty;

	if (attacker.card.types?.includes('Fire')) {
		total += attackerSide.fireDamageBoost;
	}
	if (attacker.overheatUntilTurn >= match.turnNumber) {
		total -= 10;
	}
	if (bonus.selfWoundedBonus > 0 && attacker.damage > 0) {
		total += bonus.selfWoundedBonus;
	}
	if (bonus.woundedTargetBonus > 0 && defender && !defender.faceDown && defender.damage > 0) {
		total += bonus.woundedTargetBonus;
	}
	if (bonus.fullHpTargetBonus > 0 && defender && !defender.faceDown && defender.damage === 0) {
		total += bonus.fullHpTargetBonus;
	}
	if (bonus.enemyEnergyScaling > 0 && defender && !defender.faceDown) {
		total += defender.attachedEnergies.length * bonus.enemyEnergyScaling;
	}
	if (bonus.overchargePerEnergy > 0) {
		const extraEnergies = Math.max(0, attacker.attachedEnergies.length - attackCostLen);
		total += extraEnergies * bonus.overchargePerEnergy;
	}

	// 공유 필드 마법 + 지형 공명 데미지 합산 상한(최대 +20) 및 배경 스킨 분리(sharedField만 인정)
	const fieldId = match.sharedField?.card.tactical.fieldId;
	let terrainBonus = 0;
	if (fieldId === 'field-volcano' && atkElem === 'Fire') terrainBonus += 15;
	else if (fieldId === 'field-abyss' && atkElem === 'Water') terrainBonus += 15;
	else if (fieldId === 'field-cyber' && atkElem === 'Lightning') terrainBonus += 15;
	else if (fieldId === 'field-astral' && atkElem === 'Psychic') terrainBonus += 15;
	else if (fieldId === 'field-emerald' && atkElem === 'Grass') terrainBonus += 15;

	const resonance = resolveResonanceEffect(
		bonus.resonanceTheme,
		match.sharedField?.stadiumTheme
	);
	if (resonance.active) {
		terrainBonus = Math.min(20, terrainBonus + resonance.bonusDamage);
		const oppSide = getTacticalOpponent(match, attackerSide.id);
		const hasOtherEnemy = oppSide.frontRow.some(
			(m) => m !== null && (!defender || m.instanceId !== defender.instanceId)
		);
		if (resonance.splashDamage > 0 && !hasOtherEnemy) {
			terrainBonus += 5;
		}
	}
	total += terrainBonus;

	let hitWeakness = false;
	if (defender && !defender.faceDown && defender.card.weaknesses?.some((w) => w.type === atkElem)) {
		total += 20;
		hitWeakness = true;
	}
	const ignoreShield = bonus.ignoreShield || resonance.ignoreShield;
	if (defender && !defender.faceDown) {
		total -= computeTacticalAuraSelfShield(defender);
		if (!ignoreShield && defender.tempShield > 0) {
			total -= defender.tempShield;
		}
	}
	return { total: Math.max(0, total), hitWeakness };
}

export interface PreparedTacticalAttack {
	error?: string;
	openedChain?: boolean;
	aiTrapSlotToFire?: number;
	ready?: boolean;
	attackerSideId?: PlayerId;
	attackerSlotIndex?: number;
	targetSlotIndex?: number;
	attackIndex?: number;
	attackerInstanceId?: string;
	defenderInstanceId?: string;
	attackerName?: string;
	defenderName?: string;
	attackName?: string;
	element?: string;
	previewDamage?: number;
	hitWeakness?: boolean;
	willKo?: boolean;
}

export function prepareTacticalAttack(
	match: TacticalMatchState,
	attackerSlotIndex: number,
	attackIndex: number,
	targetSlotIndex: number,
	skipChainCheck = false
): PreparedTacticalAttack {
	if (match.winner || match.pendingChain) return { error: '현재 체인 응답 대기 중입니다.' };
	if (match.turnNumber === 1 && match.activePlayer === match.firstPlayer) {
		return {
			error: '선공 첫 번째 턴에는 공격할 수 없습니다. 함정·매복 세팅 후 [턴 종료]를 눌러주세요!'
		};
	}

	const me = getTacticalPlayer(match, match.activePlayer);
	const opp = getTacticalOpponent(match, match.activePlayer);
	if (me.attackedThisTurn) return { error: '배틀 페이즈 공격은 한 턴에 1번만 가능합니다.' };

	const attacker = me.frontRow[attackerSlotIndex];
	if (!attacker) return { error: '공격할 포켓몬 슬롯이 비어 있습니다.' };
	if (attacker.faceDown) {
		return { error: '뒷면 매복 상태에서는 공격할 수 없습니다. 먼저 앞면 반전을 수행하세요!' };
	}
	if (attacker.status === 'paralyzed') {
		return { error: `⚡ '${attacker.card.name}'은(는) 마비 상태여서 이번 턴에 공격할 수 없습니다!` };
	}
	if (attacker.status === 'asleep') {
		return { error: `💤 '${attacker.card.name}'은(는) 잠듦 상태여서 공격할 수 없습니다!` };
	}

	const atk = attacker.card.attacks?.[attackIndex];
	if (!atk) return { error: '유효하지 않은 기술입니다.' };
	const baseDmg = parseTacticalDamage(atk.damage);
	if (isAttackLockedByOverheat(attacker, attackIndex, baseDmg, match.turnNumber)) {
		return {
			error: `🌡️ 오버히트 봉인 중! 이번 턴에는 주력 기술 '${atk.name}'을(를) 사용할 수 없습니다.`
		};
	}
	if (!canPayAttackCost(attacker.attachedEnergies, atk.cost)) {
		return { error: `'${atk.name}' 기술에 필요한 에너지(${atk.cost.length}개)가 부족합니다.` };
	}

	const defender = opp.frontRow[targetSlotIndex];
	if (!defender) return { error: '타격할 상대 출전 존 포켓몬을 선택해주세요.' };

	if (!skipChainCheck) {
		const readyTraps: number[] = [];
		opp.trapRow.forEach((slot, idx) => {
			if (
				slot &&
				slot.card.tactical.trapTrigger === 'on-attack' &&
				canActivateTrapNow(slot, match.turnNumber).ok
			) {
				readyTraps.push(idx);
			}
		});

		if (readyTraps.length > 0) {
			if (match.mode === 'online-sim' && opp.id === 'p2') {
				return {
					aiTrapSlotToFire: readyTraps[0],
					attackerSideId: me.id,
					attackerSlotIndex,
					targetSlotIndex,
					attackIndex
				};
			}
			chainSeq += 1;
			match.pendingChain = {
				id: `atk-chain-${chainSeq}`,
				trigger: 'on-attack',
				defender: opp.id,
				availableTrapSlotIndices: readyTraps,
				headline: `🚨 '${attacker.card.name}'이(가) [${atk.name}] 공격을 선언했습니다!`,
				detail: '세트해 둔 방어/반격 함정을 지금 체인 발동하시겠습니까?',
				attackerSlotIndex,
				targetSlotIndex,
				attackIndex
			};
			return { openedChain: true };
		}
	}

	const calc = previewTacticalDamage(
		match,
		me,
		attacker,
		defender,
		atk.damage,
		atk.text,
		atk.cost.length
	);
	const willKo = !defender.faceDown && defender.damage + calc.total >= (defender.card.hp ?? 70);
	const elem =
		atk.cost.find((c) => c !== 'Colorless') ?? attacker.card.types?.[0] ?? 'Colorless';

	return {
		ready: true,
		attackerSideId: me.id,
		attackerSlotIndex,
		targetSlotIndex,
		attackIndex,
		attackerInstanceId: attacker.instanceId,
		defenderInstanceId: defender.instanceId,
		attackerName: attacker.card.name,
		defenderName: defender.faceDown ? '매복 포켓몬' : defender.card.name,
		attackName: atk.name,
		element: elem,
		previewDamage: calc.total,
		hitWeakness: calc.hitWeakness,
		willKo
	};
}

export interface TacticalAttackCommitResult {
	flippedCard?: TacticalCard;
	coinResults?: boolean[];
	finalDamage?: number;
	hitWeakness?: boolean;
	isKo?: boolean;
	effectBadges?: string[];
}

export function commitTacticalAttack(
	match: TacticalMatchState,
	attackerSlotIndex: number,
	attackIndex: number,
	initialTargetSlot: number,
	trapOutcome?: TrapResolutionOutcome
): TacticalAttackCommitResult {
	if (match.winner) return {};
	const atkSide = getTacticalPlayer(match, match.activePlayer);
	const defSide = getTacticalOpponent(match, match.activePlayer);

	if (trapOutcome?.negateAttack) {
		atkSide.attackedThisTurn = true;
		endTacticalTurn(match);
		return {};
	}

	const attacker = atkSide.frontRow[attackerSlotIndex];
	if (!attacker) {
		endTacticalTurn(match);
		return {};
	}

	const targetIdx = trapOutcome?.redirectedTargetSlot ?? initialTargetSlot;
	const defender = defSide.frontRow[targetIdx];
	if (!defender) {
		endTacticalTurn(match);
		return {};
	}

	const atkSpec = attacker.card.attacks?.[attackIndex] ?? attacker.card.attacks?.[0];
	const rawBaseDmg = parseTacticalDamage(atkSpec?.damage);

	let flippedCard: TacticalCard | undefined;
	const wasFaceDown = defender.faceDown;
	if (wasFaceDown) {
		flippedCard = defender.card;
		triggerMonsterFlip(match, defSide.id, targetIdx, false);
		if (match.winner) return { flippedCard };
	}

	const liveAttacker = atkSide.frontRow[attackerSlotIndex];
	const liveDefender = defSide.frontRow[targetIdx];
	if (!liveAttacker || !liveDefender) {
		endTacticalTurn(match);
		return { flippedCard };
	}

	const bonus = parseAttackBonusSpec(atkSpec?.text, atkSpec?.damage);
	const atkElem = liveAttacker.card.types?.[0] ?? 'Colorless';
	const defElem = liveDefender.card.types?.[0] ?? 'Colorless';
	const fieldId = match.sharedField?.card.tactical.fieldId;
	const fxNotes: string[] = [];
	const effectBadges: string[] = [];

	// 1. 코인 토스 실행
	let coinResults: boolean[] | undefined;
	let attackFailedOnCoin = false;
	let coreDmg = rawBaseDmg;

	if (bonus.allyCountScaling) {
		const allies = countMatchingFrontAllies(
			atkSide,
			attackerSlotIndex,
			bonus.allyCountScaling.element,
			true
		);
		const scaled = allies * bonus.allyCountScaling.damagePerAlly;
		coreDmg = bonus.allyCountScaling.replaceBase ? scaled : coreDmg + scaled;
		fxNotes.push(`전열 공명 ×${allies}`);
	}

	if (bonus.coinFlips) {
		coinResults = rollCoinFlips(bonus.coinFlips.count);
		const heads = coinResults.filter(Boolean).length;
		if (bonus.failOnTails && !coinResults[0]) {
			attackFailedOnCoin = true;
			coreDmg = 0;
			fxNotes.push('🪙 뒷면 실패!');
			effectBadges.push('🪙 TAILS · 빗나감!');
		} else if (bonus.coinFlips.replaceBase) {
			coreDmg = heads * bonus.coinFlips.damagePerHead;
			fxNotes.push(`🪙 앞면 ${heads}/${coinResults.length}회`);
			effectBadges.push(`🪙 앞면 ${heads}/${coinResults.length}회!`);
		} else if (bonus.coinFlips.bonusOnHead > 0) {
			if (coinResults[0]) {
				coreDmg += bonus.coinFlips.bonusOnHead;
				fxNotes.push(`🪙 앞면 +${bonus.coinFlips.bonusOnHead}!`);
				effectBadges.push(`🪙 HEADS +${bonus.coinFlips.bonusOnHead}!`);
			} else {
				fxNotes.push('🪙 뒷면');
				effectBadges.push('🪙 TAILS');
			}
		}
	}

	// 2. 오버차지 (초과 에너지 전량 소모 폭딜)
	let overchargedCount = 0;
	if (!attackFailedOnCoin && bonus.overchargePerEnergy > 0) {
		const baseCostLen = atkSpec?.cost.length ?? 2;
		overchargedCount = Math.max(0, liveAttacker.attachedEnergies.length - baseCostLen);
		if (overchargedCount > 0) {
			liveAttacker.attachedEnergies.splice(baseCostLen, overchargedCount);
			const ocBonus = overchargedCount * bonus.overchargePerEnergy;
			coreDmg += ocBonus;
			fxNotes.push(`⚡오버차지 ×${overchargedCount} (+${ocBonus})`);
			effectBadges.push(`⚡ 오버차지 +${ocBonus}!`);
		}
	}

	// 3. 스타디움 지형 공명 판정 (상단 배경 스킨과 분리하여 실제 발동된 sharedField만 인정)
	const resonance = !attackFailedOnCoin
		? resolveResonanceEffect(bonus.resonanceTheme, match.sharedField?.stadiumTheme)
		: {
				active: false,
				label: '',
				bonusDamage: 0,
				splashDamage: 0,
				healAllies: 0,
				drawCards: 0,
				ignoreShield: false
			};
	if (resonance.active) {
		fxNotes.push(resonance.label);
		effectBadges.push(resonance.label);
	}

	let total = 0;
	let hitWeakness = false;
	const moveCostLen = atkSpec?.cost.length ?? 1;

	if (!attackFailedOnCoin && (coreDmg > 0 || rawBaseDmg > 0)) {
		const auraBoost = computeTacticalAuraAttackBoost(atkSide, atkElem, moveCostLen);
		if (auraBoost > 0) fxNotes.push(`오라 +${auraBoost}`);

		total = coreDmg + atkSide.turnDamageBoost + auraBoost - liveAttacker.tempAttackPenalty;
		if (liveAttacker.card.types?.includes('Fire')) {
			total += atkSide.fireDamageBoost;
		}
		if (liveAttacker.overheatUntilTurn >= match.turnNumber) {
			total -= 10;
		}
		if (bonus.selfWoundedBonus > 0 && liveAttacker.damage > 0) {
			total += bonus.selfWoundedBonus;
			fxNotes.push(`역경 +${bonus.selfWoundedBonus}`);
		}
		if (bonus.woundedTargetBonus > 0 && liveDefender.damage > 0) {
			total += bonus.woundedTargetBonus;
			fxNotes.push(`급소 +${bonus.woundedTargetBonus}`);
		}
		if (bonus.fullHpTargetBonus > 0 && liveDefender.damage === 0) {
			total += bonus.fullHpTargetBonus;
			fxNotes.push(`선제 +${bonus.fullHpTargetBonus}`);
			effectBadges.push(`⚡ 선제 기습 +${bonus.fullHpTargetBonus}!`);
		}
		if (bonus.enemyEnergyScaling > 0 && liveDefender.attachedEnergies.length > 0) {
			const eScale = liveDefender.attachedEnergies.length * bonus.enemyEnergyScaling;
			total += eScale;
			fxNotes.push(`상대 에너지 비례 +${eScale}`);
		}

		let terrainBonus = 0;
		if (fieldId === 'field-volcano') {
			if (atkElem === 'Fire') terrainBonus += 15;
			if (wasFaceDown && defElem === 'Fire') total -= 15;
		} else if (fieldId === 'field-abyss' && atkElem === 'Water') terrainBonus += 15;
		else if (fieldId === 'field-cyber' && atkElem === 'Lightning') terrainBonus += 15;
		else if (fieldId === 'field-astral' && atkElem === 'Psychic') terrainBonus += 15;
		else if (fieldId === 'field-emerald' && atkElem === 'Grass') terrainBonus += 15;

		if (resonance.active) {
			terrainBonus = Math.min(20, terrainBonus + resonance.bonusDamage);
			const hasOtherEnemy = defSide.frontRow.some((m, idx) => m !== null && idx !== targetIdx);
			if (resonance.splashDamage > 0 && !hasOtherEnemy) {
				terrainBonus += 5;
				fxNotes.push('심해 집중 파도 +5');
			}
		}
		total += terrainBonus;

		if (liveDefender.card.weaknesses?.some((w) => w.type === atkElem)) {
			total += 20;
			hitWeakness = true;
		}
		if (trapOutcome?.halveDamage) {
			total = Math.floor(total * 0.5);
		}

		const auraShield = computeTacticalAuraSelfShield(liveDefender);
		if (auraShield > 0) {
			total -= auraShield;
			fxNotes.push(`상대 중갑 -${auraShield}`);
		}
		const ignoreShield = bonus.ignoreShield || resonance.ignoreShield;
		if (!ignoreShield && liveDefender.tempShield > 0) {
			total = Math.max(0, total - liveDefender.tempShield);
			liveDefender.tempShield = 0;
		} else {
			total = Math.max(0, total);
		}
	}

	liveDefender.damage += total;
	atkSide.attackedThisTurn = true;

	// 수비자의 기존 반격 가시(Thorns) 발동
	if (total > 0 && liveDefender.thornsDamage > 0) {
		const thorns = liveDefender.thornsDamage;
		liveDefender.thornsDamage = 0;
		liveAttacker.damage += thorns;
		fxNotes.push(`🌵가시 반사 ${thorns}`);
	}

	if (!attackFailedOnCoin) {
		if (bonus.discardSelfEnergy > 0) {
			liveAttacker.attachedEnergies.splice(
				0,
				Math.min(bonus.discardSelfEnergy, liveAttacker.attachedEnergies.length)
			);
			fxNotes.push(`에너지 -${bonus.discardSelfEnergy === 99 ? '전량' : bonus.discardSelfEnergy}`);
		}
		if (bonus.selfHeal > 0 && liveAttacker.damage > 0) {
			const healed = Math.min(liveAttacker.damage, bonus.selfHeal);
			liveAttacker.damage -= healed;
			fxNotes.push(`HP +${healed}`);
		}
		if (resonance.healAllies > 0) {
			for (const m of atkSide.frontRow) {
				if (m && m.damage > 0) m.damage = Math.max(0, m.damage - resonance.healAllies);
			}
			fxNotes.push(`전열 치유 +${resonance.healAllies}`);
		}
		if (bonus.selfShield > 0) {
			liveAttacker.tempShield = Math.max(liveAttacker.tempShield, bonus.selfShield);
			fxNotes.push(`방어막 -${bonus.selfShield}`);
		}
		if (bonus.thornsCounter > 0) {
			liveAttacker.thornsDamage = Math.max(liveAttacker.thornsDamage, bonus.thornsCounter);
			fxNotes.push(`🌵가시 +${bonus.thornsCounter}`);
		}
		if (bonus.enemyWeaken > 0) {
			liveDefender.tempAttackPenalty = Math.max(liveDefender.tempAttackPenalty, bonus.enemyWeaken);
			fxNotes.push(`상대 공깎 -${bonus.enemyWeaken}`);
		}
		if (bonus.disruptEnemyEnergy && liveDefender.attachedEnergies.length > 0) {
			liveDefender.attachedEnergies.pop();
			fxNotes.push('상대 에너지 -1 교란');
			effectBadges.push('🔮 에너지 해킹!');
		}
		if (bonus.sealEnemyTrap) {
			const unsealed = defSide.trapRow.find((t) => t !== null && t.sealedTurn < match.turnNumber + 1);
			if (unsealed) {
				unsealed.sealedTurn = match.turnNumber + 1;
				fxNotes.push('상대 함정 1턴 봉인');
				effectBadges.push('🔒 함정 봉인!');
			}
		}
		const totalDraw = bonus.drawCards + resonance.drawCards;
		if (totalDraw > 0) {
			const drawn = drawCards(atkSide, totalDraw);
			if (drawn > 0) fxNotes.push(`${drawn}드로우`);
		}
		if (bonus.searchBasicCount > 0) {
			let found = 0;
			for (let i = 0; i < bonus.searchBasicCount; i += 1) {
				const bIdx = atkSide.deck.findIndex((c) => isBasicPokemon(c));
				if (bIdx === -1) break;
				const [picked] = atkSide.deck.splice(bIdx, 1);
				atkSide.hand.push(picked);
				found += 1;
			}
			if (found > 0) fxNotes.push(`기본 포켓몬 +${found}`);
		}
		const splashTotal = bonus.benchSplash + resonance.splashDamage;
		if (splashTotal > 0) {
			const splashTarget = defSide.frontRow.find((m, idx) => m !== null && idx !== targetIdx);
			if (splashTarget) {
				splashTarget.damage += splashTotal;
				fxNotes.push(`전열 스플래시 ${splashTotal}`);
			}
		}
		if (bonus.selfRecoil > 0) {
			liveAttacker.damage += bonus.selfRecoil;
			fxNotes.push(`반동 피해 ${bonus.selfRecoil}`);
		}

		// 상태이상 부여 (기본 기술 상태이상 or 지형 공명 상태이상)
		const statusFromMove =
			bonus.inflictStatus && (!bonus.statusRequiresCoinHead || Boolean(coinResults?.[0]))
				? bonus.inflictStatus
				: undefined;
		const finalInflictStatus = statusFromMove ?? resonance.inflictStatus;
		if (finalInflictStatus && liveDefender.damage < (liveDefender.card.hp ?? 70)) {
			liveDefender.status = finalInflictStatus;
			const meta = CONDITION_KO_META[finalInflictStatus];
			fxNotes.push(`${meta.icon}${meta.label} 부여`);
			effectBadges.push(`${meta.icon} ${meta.label}!`);
		}
	}

	let overheatNote = fxNotes.length > 0 ? ` [${fxNotes.join(' · ')}]` : '';
	if (rawBaseDmg >= 90) {
		liveAttacker.overheatUntilTurn = match.turnNumber + 2;
		overheatNote += ' [🌡️오버히트 1턴 예열]';
	}

	const defenderKo = liveDefender.damage >= (liveDefender.card.hp ?? 70);
	if (defenderKo && bonus.koBonusEnergy && atkSide.frontRow[attackerSlotIndex]) {
		liveAttacker.attachedEnergies.push(atkElem);
		overheatNote += ` [⚡처형 에너지 +1]`;
	}

	match.lastBanner = `⚔️ ${liveAttacker.card.name}의 [${atkSpec?.name ?? '공격'}]! ${liveDefender.card.name}에게 ${total} 피해!`;
	pushTacticalLog(
		match,
		atkSide.id,
		`⚔️ '${liveAttacker.card.name}' ▶ '${liveDefender.card.name}'에게 [${atkSpec?.name ?? '공격'}] ${total} 피해!${overheatNote}`,
		'attack'
	);

	sweepKnockouts(match, liveAttacker);
	if (!match.winner) {
		endTacticalTurn(match);
	}
	return {
		flippedCard,
		coinResults,
		finalDamage: total,
		hitWeakness,
		isKo: defenderKo,
		effectBadges
	};
}

export function endTacticalTurn(match: TacticalMatchState) {
	if (match.winner || match.pendingChain) return;
	const ending = getTacticalPlayer(match, match.activePlayer);

	if (match.sharedField?.card.tactical.fieldId === 'field-abyss') {
		ending.frontRow.forEach((m) => {
			if (m && m.card.types?.includes('Water')) {
				m.damage = Math.max(0, m.damage - 15);
			}
		});
	}

	// 1. 턴을 마치는 진영의 마비 자동 해제 및 임시 버프 초기화
	ending.frontRow.forEach((m) => {
		if (m) {
			if (m.status === 'paralyzed') {
				m.status = 'normal';
				pushTacticalLog(match, ending.id, `⚡ '${m.card.name}'의 마비 상태가 해제되었습니다.`, 'rule');
			}
			m.tempAttackPenalty = 0;
			m.evolvedThisTurn = false;
		}
	});
	ending.turnDamageBoost = 0;
	ending.fireDamageBoost = 0;

	// 2. 포켓몬 체크업 (양 진영 독 / 화상 / 잠듦 판정)
	for (const side of [match.p1, match.p2]) {
		for (const m of side.frontRow) {
			if (!m || m.faceDown || m.status === 'normal') continue;
			if (m.status === 'poisoned') {
				m.damage += 10;
				pushTacticalLog(match, side.id, `☠️ 독 피해! '${m.card.name}' HP -10`, 'rule');
			} else if (m.status === 'burned') {
				m.damage += 15;
				const cured = Math.random() >= 0.5;
				if (cured) m.status = 'normal';
				pushTacticalLog(
					match,
					side.id,
					`🔥 화상 피해! '${m.card.name}' HP -15${cured ? ' (🪙앞면: 화상 자연 회복!)' : ''}`,
					'rule'
				);
			} else if (m.status === 'asleep') {
				const wokeUp = Math.random() >= 0.5;
				if (wokeUp) {
					m.status = 'normal';
					pushTacticalLog(match, side.id, `🌅 '${m.card.name}'이(가) 잠에서 깨어났습니다!`, 'rule');
				}
			}
		}
	}
	sweepKnockouts(match);
	if (match.winner) return;

	const nextId = match.activePlayer === 'p1' ? 'p2' : 'p1';
	match.activePlayer = nextId;
	match.turnNumber += 1;

	const nextSide = getTacticalPlayer(match, nextId);
	nextSide.frontRow.forEach((m) => {
		if (m) {
			m.tempShield = 0;
			m.thornsDamage = 0;
		}
	});
	nextSide.summonedThisTurn = false;
	nextSide.energyAttachedThisTurn = false;
	nextSide.supporterUsedThisTurn = false;
	nextSide.fieldPlayedThisTurn = false;
	nextSide.attackedThisTurn = false;

	if (drawCards(nextSide, 1) === 0 && nextSide.deck.length === 0) {
		match.winner = ending.id;
		match.winReason = `${nextSide.name} 덱 소진(Deck Out)으로 ${ending.name} 승리!`;
		pushTacticalLog(match, 'system', `🏆 ${match.winReason}`, 'ko');
		return;
	}

	pushTacticalLog(match, 'system', `── 턴 ${match.turnNumber}: ${nextSide.name}의 차례 ──`, 'rule');
}

export interface TacticalAiMainStepResult {
	vfx?: {
		kind:
			| 'basic-summon'
			| 'evolution'
			| 'energy-attach'
			| 'trainer-cutin'
			| 'trap-set'
			| 'trap-activate'
			| 'field-deploy';
		card: TacticalCard;
		headline: string;
		subline: string;
		targetInstanceId?: string;
	};
	pausedForChain?: boolean;
}

export function runTacticalAiMainStep(match: TacticalMatchState): TacticalAiMainStepResult {
	if (match.winner || match.activePlayer !== 'p2') return {};
	const ai = match.p2;
	let vfx: TacticalAiMainStepResult['vfx'];

	// 1. 이전 턴 뒷면 몬스터가 있으면 능동 플립 반전
	for (let i = 0; i < 3; i += 1) {
		const m = ai.frontRow[i];
		if (m && m.faceDown && m.summonedTurn < match.turnNumber) {
			const card = m.card;
			const instId = m.instanceId;
			manualFlipMonster(match, i);
			vfx = {
				kind: 'evolution',
				card,
				headline: `🔄 ${card.name} 플립 발동!`,
				subline: card.tactical.flipEffect ?? '매복 반전 효과 발동',
				targetInstanceId: instId
			};
			if (match.winner) return { vfx };
		}
	}

	// 2. 아직 이번 턴 소환 안 했으면 기본/플립 포켓몬 소환
	if (!ai.summonedThisTurn) {
		const emptySlot = ai.frontRow.findIndex((s) => s === null);
		const monCard = ai.hand.find((c) => c.supertype === 'Pokémon' && !c.evolvesFrom);
		if (emptySlot >= 0 && monCard) {
			const asFaceDown = monCard.tactical.kind === 'flip-monster';
			summonTacticalMonster(match, monCard.id, emptySlot, asFaceDown);
			const placed = ai.frontRow[emptySlot];
			if (!vfx && !asFaceDown) {
				vfx = {
					kind: 'basic-summon',
					card: monCard,
					headline: `${monCard.name} 출전!`,
					subline: `${emptySlot + 1}번 출전 존 배치`,
					targetInstanceId: placed?.instanceId
				};
			}
			if (match.pendingChain) return { vfx, pausedForChain: true };
		}
	}

	// 3. 프리체인 함정 발동
	for (let i = 0; i < 3; i += 1) {
		const t = ai.trapRow[i];
		if (
			t &&
			t.card.tactical.trapTrigger === 'free-chain' &&
			canActivateTrapNow(t, match.turnNumber).ok
		) {
			const trapCard = t.card;
			resolveTrapSlot(match, 'p2', i);
			vfx = {
				kind: 'trap-activate',
				card: trapCard,
				headline: `🪤 함정 [${trapCard.name}] 발동!`,
				subline: trapCard.tactical.trapEffect ?? '프리체인 함정 발동'
			};
			if (match.winner) return { vfx };
		}
	}

	// 4. 필드 카드 / 서포트 / 함정 세트 / 에너지 부착
	if (!ai.fieldPlayedThisTurn) {
		const fieldCard = ai.hand.find((c) => c.tactical.kind === 'field');
		if (fieldCard && match.sharedField?.owner !== 'p2') {
			playTacticalFieldOrSupporter(match, fieldCard.id);
			vfx ??= {
				kind: 'field-deploy',
				card: fieldCard,
				headline: `🏟️ 공유 필드 [${fieldCard.name}]!`,
				subline: fieldCard.tactical.fieldEffect ?? '스타디움 환경 전환'
			};
		}
	}

	if (!ai.supporterUsedThisTurn) {
		const supCard = ai.hand.find((c) => c.supertype === 'Trainer' && c.tactical.kind === 'standard');
		if (supCard) {
			playTacticalFieldOrSupporter(match, supCard.id);
			vfx ??= {
				kind: 'trainer-cutin',
				card: supCard,
				headline: `✨ 서포트 [${supCard.name}] 발동!`,
				subline: supCard.trainerEffect ?? '공격력 +20 & 1드로우'
			};
		}
	}

	while (ai.trapRow.some((s) => s === null)) {
		const trapInHand = ai.hand.find((c) => c.tactical.kind === 'trap');
		if (!trapInHand) break;
		if (setTacticalTrap(match, trapInHand.id) !== null) break;
		vfx ??= {
			kind: 'trap-set',
			card: trapInHand,
			headline: '🪤 상대 함정 세트',
			subline: '후열 함정 존'
		};
	}

	if (!ai.energyAttachedThisTurn) {
		const energy = ai.hand.find((c) => c.supertype === 'Energy');
		const frontUpIdx = ai.frontRow.findIndex((m) => m !== null && !m.faceDown);
		const fallbackIdx = ai.frontRow.findIndex((m) => m !== null);
		const pickIdx = frontUpIdx >= 0 ? frontUpIdx : fallbackIdx;
		if (energy && pickIdx >= 0) {
			attachTacticalEnergy(match, energy.id, pickIdx);
			// 뒷면 매복 카드에 붙인 에너지는 속성이 드러나므로 연출을 내보내지 않음
			if (!ai.frontRow[pickIdx]?.faceDown) vfx ??= {
				kind: 'energy-attach',
				card: energy,
				headline: `${ai.frontRow[pickIdx]?.card.name} 차징!`,
				subline: `${energy.name} 부착`,
				targetInstanceId: ai.frontRow[pickIdx]?.instanceId
			};
		}
	}

	return { vfx };
}

export function chooseTacticalAiAttack(match: TacticalMatchState): {
	attackerSlotIndex: number;
	attackIndex: number;
	targetSlotIndex: number;
} | null {
	const ai = match.p2;
	const p1 = match.p1;
	const targetSlotIndex = p1.frontRow.findIndex((m) => m !== null);
	if (targetSlotIndex < 0) return null;

	for (let aIdx = 0; aIdx < 3; aIdx += 1) {
		const m = ai.frontRow[aIdx];
		if (!m || m.faceDown || m.status === 'paralyzed' || m.status === 'asleep' || !m.card.attacks?.length) continue;
		for (let k = m.card.attacks.length - 1; k >= 0; k -= 1) {
			const atk = m.card.attacks[k];
			const dmg = parseTacticalDamage(atk.damage);
			if (isAttackLockedByOverheat(m, k, dmg, match.turnNumber)) continue;
			if (canPayAttackCost(m.attachedEnergies, atk.cost)) {
				return { attackerSlotIndex: aIdx, attackIndex: k, targetSlotIndex };
			}
		}
	}
	return null;
}
```

#### F-6. 플립 · 특성 · 기절 정산 (`src/lib/domain/tactical-effects.ts`)
```ts
import { getActiveAbilitySpecs, type SpecialCondition } from './ability-effects';
import type { PlayerId } from './battle-engine';
import type {
	TacticalMatchState,
	TacticalMonsterSlot,
	TacticalPlayerState
} from './tactical-types';

let logSeq = 1;

export const CONDITION_KO_META: Record<
	Exclude<SpecialCondition, 'normal'>,
	{ icon: string; label: string }
> = {
	poisoned: { icon: '☠️', label: '독' },
	burned: { icon: '🔥', label: '화상' },
	paralyzed: { icon: '⚡', label: '마비' },
	asleep: { icon: '💤', label: '잠듦' }
};

export function pushTacticalLog(
	match: TacticalMatchState,
	actor: PlayerId | 'system',
	text: string,
	highlight?: 'attack' | 'ko' | 'trainer' | 'rule'
) {
	logSeq += 1;
	match.logs = [
		{ id: `tlog-${Date.now()}-${logSeq}`, turn: match.turnNumber, actor, text, highlight },
		...match.logs
	].slice(0, 45);
}

export function getTacticalPlayer(match: TacticalMatchState, id: PlayerId): TacticalPlayerState {
	return id === 'p1' ? match.p1 : match.p2;
}

export function getTacticalOpponent(match: TacticalMatchState, id: PlayerId): TacticalPlayerState {
	return id === 'p1' ? match.p2 : match.p1;
}

export function drawCards(player: TacticalPlayerState, count: number): number {
	let drawn = 0;
	for (let i = 0; i < count; i += 1) {
		const top = player.deck.shift();
		if (!top) break;
		player.hand.push(top);
		drawn += 1;
	}
	return drawn;
}

function firstAliveSlot(side: TacticalPlayerState): TacticalMonsterSlot | null {
	return side.frontRow.find((s): s is TacticalMonsterSlot => s !== null) ?? null;
}

export function applyEnterOrEvolveAbilities(
	match: TacticalMatchState,
	ownerId: PlayerId,
	slotIndex: number,
	triggerKind: 'on-enter' | 'on-evolve'
) {
	const owner = getTacticalPlayer(match, ownerId);
	const opp = getTacticalOpponent(match, ownerId);
	const slot = owner.frontRow[slotIndex];
	if (!slot || slot.faceDown) return;

	const specs = getActiveAbilitySpecs(slot.card).filter((s) => s.kind === triggerKind);
	for (const spec of specs) {
		const notes: string[] = [];
		if (spec.enterPeekTrap) {
			const unrevealedTrap = opp.trapRow.find((t) => t !== null && !t.revealed);
			if (unrevealedTrap) {
				unrevealedTrap.revealed = true;
				notes.push(`상대 세트 함정 '${unrevealedTrap.card.name}' 투시 공개`);
			}
		}
		if (spec.enterHealAllies && spec.enterHealAllies > 0) {
			let healedAny = 0;
			for (const ally of owner.frontRow) {
				if (ally && ally.damage > 0) {
					ally.damage = Math.max(0, ally.damage - spec.enterHealAllies);
					healedAny += 1;
				}
			}
			if (healedAny > 0) notes.push(`아군 ${healedAny}마리 HP +${spec.enterHealAllies} 회복`);
		}
		if (spec.enterAttachSelfEnergy) {
			const elem = slot.card.types?.[0] ?? 'Colorless';
			slot.attachedEnergies.push(elem);
			notes.push(`주력 [${elem}] 에너지 +1 충전`);
		}
		if (notes.length > 0) {
			pushTacticalLog(
				match,
				ownerId,
				`✨ 특성 [${spec.name}] 발동! (${notes.join(' · ')})`,
				'trainer'
			);
		}
	}
}

export function resolveTacticalVictoryCheck(match: TacticalMatchState) {
	if (match.winner) return;
	const p1Goal =
		match.p1.knockoutsScored >= match.p1.targetKnockouts || match.p1.prizes.length === 0;
	const p2Goal =
		match.p2.knockoutsScored >= match.p2.targetKnockouts || match.p2.prizes.length === 0;
	if (!p1Goal && !p2Goal) return;

	let winnerSide: TacticalPlayerState;
	if (p1Goal && !p2Goal) {
		winnerSide = match.p1;
	} else if (p2Goal && !p1Goal) {
		winnerSide = match.p2;
	} else {
		const p1Alive = match.p1.frontRow.filter(Boolean).length;
		const p2Alive = match.p2.frontRow.filter(Boolean).length;
		if (match.p1.knockoutsScored !== match.p2.knockoutsScored) {
			winnerSide = match.p1.knockoutsScored > match.p2.knockoutsScored ? match.p1 : match.p2;
		} else if (p1Alive !== p2Alive) {
			winnerSide = p1Alive > p2Alive ? match.p1 : match.p2;
		} else {
			winnerSide = getTacticalPlayer(match, match.activePlayer);
		}
	}

	match.winner = winnerSide.id;
	match.winReason =
		p1Goal && p2Goal
			? `양측 동시 목표 달성 타이브레이커 ▶ ${winnerSide.name} 최종 승리!`
			: `${winnerSide.name} 목표 프라이즈 ${winnerSide.targetKnockouts}장 전량 획득 승리!`;
	pushTacticalLog(match, 'system', `🏆 ${match.winReason}`, 'ko');
}

export function destroyMonsterDirectly(
	match: TacticalMatchState,
	victimSide: TacticalPlayerState,
	slotIndex: number,
	scorer: TacticalPlayerState,
	reasonLabel: string,
	killerSlot?: TacticalMonsterSlot | null,
	deferVictoryCheck = false
) {
	const mon = victimSide.frontRow[slotIndex];
	if (!mon) return;
	const monName = mon.card.name;
	const wasFaceUp = !mon.faceDown;
	const monCard = mon.card;
	const isEx = monCard.name.endsWith(' ex') || monCard.subtypes.includes('ex');
	const prizeTake = isEx ? 2 : 1;

	victimSide.discard.push(monCard);
	victimSide.frontRow[slotIndex] = null;
	scorer.knockoutsScored += prizeTake;
	for (let i = 0; i < prizeTake; i += 1) {
		const p = scorer.prizes.shift();
		if (p) scorer.hand.push(p);
	}

	match.lastBanner = `💥 ${monName} 파괴! (${reasonLabel} · 프라이즈 +${prizeTake})`;
	pushTacticalLog(
		match,
		scorer.id,
		`${reasonLabel} ▶ ${victimSide.name}의 '${monName}' 즉시 파괴! (제압 ${scorer.knockoutsScored}/${scorer.targetKnockouts})`,
		'ko'
	);

	// 유언(Last Wish) 특성 발동 — 앞면 상태에서 파괴되었을 때 발동
	if (wasFaceUp) {
		const wishSpecs = getActiveAbilitySpecs(monCard).filter((s) => s.kind === 'last-wish');
		const retaliationTarget = killerSlot && !killerSlot.faceDown ? killerSlot : firstAliveSlot(scorer);
		for (const spec of wishSpecs) {
			const wishNotes: string[] = [];
			if (spec.lastWishInflictStatus && retaliationTarget && !retaliationTarget.faceDown) {
				retaliationTarget.status = spec.lastWishInflictStatus;
				const meta = CONDITION_KO_META[spec.lastWishInflictStatus];
				wishNotes.push(`'${retaliationTarget.card.name}'에게 ${meta.icon}${meta.label} 부여`);
			}
			if (spec.lastWishCounterDamage && retaliationTarget) {
				retaliationTarget.damage += spec.lastWishCounterDamage;
				wishNotes.push(
					`'${retaliationTarget.faceDown ? '상대 포켓몬' : retaliationTarget.card.name}'에게 ${spec.lastWishCounterDamage} 반격 피해`
				);
			}
			if (spec.lastWishDrawCards && spec.lastWishDrawCards > 0) {
				const drawn = drawCards(victimSide, spec.lastWishDrawCards);
				if (drawn > 0) wishNotes.push(`내 덱에서 ${drawn}장 드로우`);
			}
			if (wishNotes.length > 0) {
				pushTacticalLog(
					match,
					victimSide.id,
					`🕯️ '${monName}' 유언 특성 [${spec.name}] 발동! (${wishNotes.join(' · ')})`,
					'trainer'
				);
			}
		}
	}

	if (!deferVictoryCheck) {
		sweepKnockouts(match, null);
		resolveTacticalVictoryCheck(match);
	}
}

export function sweepKnockouts(
	match: TacticalMatchState,
	killerSlot?: TacticalMonsterSlot | null
) {
	if (match.winner) return;
	// 비턴(수비) 진영 → 턴(공격) 진영 순으로 양측 기절 및 유언 연쇄를 모두 정산한 뒤 승리 판정(p1 고정 편향 제거)
	const defenderFirstOrder: PlayerId[] =
		match.activePlayer === 'p1' ? ['p2', 'p1'] : ['p1', 'p2'];

	for (let pass = 0; pass < 3; pass += 1) {
		let anyDestroyed = false;
		for (const victimId of defenderFirstOrder) {
			const victim = getTacticalPlayer(match, victimId);
			const scorer = getTacticalOpponent(match, victimId);
			for (let idx = 0; idx < 3; idx += 1) {
				const slot = victim.frontRow[idx];
				if (slot && slot.damage >= (slot.card.hp ?? 70)) {
					const killer = scorer.frontRow.includes(killerSlot ?? null) ? killerSlot : null;
					destroyMonsterDirectly(match, victim, idx, scorer, '데미지 한계 돌파 기절', killer, true);
					anyDestroyed = true;
				}
			}
		}
		if (!anyDestroyed) break;
	}

	resolveTacticalVictoryCheck(match);
}

/**
 * 뒷면 몬스터가 앞면으로 전환될 때(능동 반전 & 피격 리버스 공통) 무조건 플립 효과 발동
 */
export function triggerMonsterFlip(
	match: TacticalMatchState,
	ownerId: PlayerId,
	slotIndex: number,
	isActiveFlip: boolean
) {
	const owner = getTacticalPlayer(match, ownerId);
	const opp = getTacticalOpponent(match, ownerId);
	const slot = owner.frontRow[slotIndex];
	if (!slot || !slot.faceDown) return;

	slot.faceDown = false;
	slot.flippedOnce = true;

	const flipId = slot.card.tactical.flipId;
	const monElem = slot.card.types?.[0] ?? 'Colorless';

	// 공유 필드 패시브 반응
	if (match.sharedField?.card.tactical.fieldId === 'field-emerald' && monElem === 'Grass') {
		slot.damage = Math.max(0, slot.damage - 20);
		slot.tempShield = Math.max(slot.tempShield, 15);
	}
	if (match.sharedField?.card.tactical.fieldId === 'field-cyber' && monElem === 'Lightning') {
		const oppTarget = firstAliveSlot(opp);
		if (oppTarget) oppTarget.damage += 15;
	}

	if (!flipId) {
		pushTacticalLog(match, ownerId, `🔄 '${slot.card.name}' 앞면 공개!`, 'rule');
		sweepKnockouts(match);
		return;
	}

	const modeTag = isActiveFlip ? '능동 반전 FLIP + 보너스!' : '피격 자동 리버스 FLIP!';
	let summary = '';

	switch (flipId) {
		case 'gastly-peek-seal': {
			const oppTrap = opp.trapRow.find((t) => t !== null);
			if (oppTrap) {
				oppTrap.revealed = true;
				oppTrap.sealedTurn = match.turnNumber;
				summary = `'${oppTrap.card.name}' 투시 & 이번 턴 발동 봉인`;
			} else {
				summary = '상대 세트 함정 없음 확인';
			}
			if (isActiveFlip) {
				const oppMon = opp.frontRow.find((m) => m && m.attachedEnergies.length > 0);
				if (oppMon) {
					oppMon.attachedEnergies.pop();
					summary += ' + 상대 에너지 1개 바운스!';
				}
			}
			break;
		}
		case 'kadabra-drain': {
			const richest = [...opp.frontRow]
				.filter((m): m is TacticalMonsterSlot => m !== null && m.attachedEnergies.length > 0)
				.sort((a, b) => b.attachedEnergies.length - a.attachedEnergies.length)[0];
			if (richest) {
				richest.attachedEnergies.pop();
				summary = `${richest.faceDown ? '뒷면 포켓몬' : richest.card.name}의 에너지 1개 파괴`;
			} else {
				summary = '파괴할 상대 에너지 없음';
			}
			if (isActiveFlip && drawCards(owner, 1) > 0) summary += ' + 1장 드로우!';
			break;
		}
		case 'voltorb-spark': {
			const target = firstAliveSlot(opp);
			if (target) {
				target.damage += 25;
				summary = `${target.faceDown ? '상대 매복 몬스터' : target.card.name}에게 25 감전 피해`;
				if (isActiveFlip) {
					target.overheatUntilTurn = match.turnNumber + 1;
					summary += ' + 1턴 오버히트 봉인!';
				}
			}
			break;
		}
		case 'electrode-emp': {
			let hits = 0;
			for (const m of opp.frontRow) {
				if (m) {
					m.damage += 15;
					hits += 1;
				}
			}
			summary = `상대 전열 ${hits}마리에 각각 15 광역 피해`;
			if (isActiveFlip) {
				slot.attachedEnergies.push('Lightning');
				summary += ' + 번개 에너지 1개 자가 충전!';
			}
			break;
		}
		case 'bulbasaur-spore': {
			for (const m of owner.frontRow) {
				if (m) {
					m.damage = Math.max(0, m.damage - 20);
					m.tempShield = Math.max(m.tempShield, 10);
				}
			}
			summary = '내 전열 전체 HP 20 회복 & 보호막 +10';
			if (isActiveFlip && drawCards(owner, 1) > 0) summary += ' + 1장 드로우!';
			break;
		}
		case 'psyduck-headache': {
			const target = firstAliveSlot(opp);
			if (target) target.damage += 20;
			const trap = opp.trapRow.find((t) => t !== null);
			if (trap) trap.sealedTurn = match.turnNumber;
			summary = '상대 20 피해 & 함정 1장 봉인';
			if (isActiveFlip) {
				slot.attachedEnergies.push('Water');
				summary += ' + 물 에너지 1개 충전!';
			}
			break;
		}
		case 'vulpix-wisp': {
			const target = firstAliveSlot(opp);
			if (target) {
				target.damage += 20;
				target.tempAttackPenalty += 20;
				summary = '상대 주력 20 화상 피해 & 공격력 -20';
			}
			if (isActiveFlip) {
				slot.attachedEnergies.push('Fire');
				summary += ' + 불꽃 에너지 1개 충전!';
			}
			break;
		}
		case 'diglett-ambush': {
			const weakest = [...opp.frontRow]
				.filter((m): m is TacticalMonsterSlot => m !== null)
				.sort((a, b) => (a.card.hp ?? 70) - a.damage - ((b.card.hp ?? 70) - b.damage))[0];
			if (weakest) {
				weakest.damage += 20;
				summary = `${weakest.faceDown ? '상대 매복 몬스터' : weakest.card.name}에게 20 급습 피해`;
			}
			if (isActiveFlip) {
				slot.tempShield = Math.max(slot.tempShield, 15);
				summary += ' + 다음 상대 턴 피해 -15 경감!';
			}
			break;
		}
		case 'meowth-payday': {
			const n = drawCards(owner, isActiveFlip ? 2 : 1);
			summary = `덱에서 카드 ${n}장 드로우!`;
			break;
		}
		case 'ditto-morph': {
			slot.damage = Math.max(0, slot.damage - 25);
			const target = firstAliveSlot(opp);
			if (target) target.damage += 25;
			summary = 'HP 25 회복 & 상대 25 반사 피해';
			if (isActiveFlip) {
				slot.attachedEnergies.push('Colorless');
				summary += ' + 무색 에너지 1개 충전!';
			}
			break;
		}
	}

	match.lastBanner = `🔄 ${slot.card.name} [${slot.card.tactical.flipTitle}] 발동!`;
	pushTacticalLog(match, ownerId, `🔄 [${modeTag}] ${slot.card.name}: ${summary}`, 'trainer');
	sweepKnockouts(match);
}
```

#### F-7. 함정 12종 실행기 (`src/lib/domain/tactical-trap-effects.ts`)
```ts
import type { PlayerId } from './battle-engine';
import {
	destroyMonsterDirectly,
	drawCards,
	getTacticalOpponent,
	getTacticalPlayer,
	pushTacticalLog,
	sweepKnockouts,
	triggerMonsterFlip
} from './tactical-effects';
import {
	canActivateTrapNow,
	getTrapTierLabel,
	type TacticalMatchState,
	type TacticalMonsterSlot
} from './tactical-types';

export interface TrapResolutionOutcome {
	activated: boolean;
	error?: string;
	negateAttack?: boolean;
	halveDamage?: boolean;
	redirectedTargetSlot?: number;
}

/**
 * 세트된 함정 1장 발동 해결 (노말 4 · 레어 4 · 울트라 4)
 */
export function resolveTrapSlot(
	match: TacticalMatchState,
	ownerId: PlayerId,
	trapSlotIndex: number,
	ctx?: {
		attackerSlotIndex?: number;
		targetSlotIndex?: number;
		summonedSlotIndex?: number;
		chosenEnemySlot?: number;
		chosenAllySlot?: number;
	}
): TrapResolutionOutcome {
	const owner = getTacticalPlayer(match, ownerId);
	const opp = getTacticalOpponent(match, ownerId);
	const trapSlot = owner.trapRow[trapSlotIndex];

	const check = canActivateTrapNow(trapSlot, match.turnNumber);
	if (!check.ok || !trapSlot) {
		return { activated: false, error: check.reason ?? '발동할 수 없는 함정입니다.' };
	}

	// 슬롯에서 제거 후 트래쉬 이동
	owner.trapRow[trapSlotIndex] = null;
	owner.discard.push(trapSlot.card);

	const trapId = trapSlot.card.tactical.trapId;
	const tierLabel = getTrapTierLabel(trapSlot.card.tactical.trapTier);
	const outcome: TrapResolutionOutcome = { activated: true };
	let effectLog = '';

	switch (trapId) {
		// === 노말 함정 (4종) ===
		case 'veil-shield': {
			const defIdx = ctx?.targetSlotIndex ?? owner.frontRow.findIndex((m) => m !== null);
			const defMon = defIdx >= 0 ? owner.frontRow[defIdx] : null;
			if (defMon) {
				defMon.tempShield += 30;
				effectLog = `'${defMon.faceDown ? '매복 포켓몬' : defMon.card.name}' 피해 -30 경감 배리어 전개!`;
			}
			break;
		}
		case 'smoke-swap': {
			const curIdx = ctx?.targetSlotIndex ?? 0;
			const altIdx = owner.frontRow.findIndex((m, idx) => m !== null && idx !== curIdx);
			if (altIdx >= 0 && owner.frontRow[altIdx]) {
				outcome.redirectedTargetSlot = altIdx;
				owner.frontRow[altIdx]!.tempShield += 20;
				effectLog = `순간이동! 타겟을 ${altIdx + 1}번 존으로 변경하고 피해 -20 경감!`;
			} else if (owner.frontRow[curIdx]) {
				owner.frontRow[curIdx]!.tempShield += 25;
				effectLog = '연막 분신 전개! 받는 피해 -25 경감!';
			}
			break;
		}
		case 'emergency-capsule': {
			const allyIdx = ctx?.chosenAllySlot ?? owner.frontRow.findIndex((m) => m !== null);
			const ally = allyIdx >= 0 ? owner.frontRow[allyIdx] : null;
			if (ally) {
				const elem = ally.card.types?.[0] ?? 'Colorless';
				ally.attachedEnergies.push(elem);
				effectLog = `${ally.faceDown ? '뒷면 포켓몬' : ally.card.name}에게 에너지 1개 긴급 충전!`;
			}
			break;
		}
		case 'spike-snare': {
			const sumIdx = ctx?.summonedSlotIndex ?? opp.frontRow.findIndex((m) => m !== null);
			const sumMon = sumIdx >= 0 ? opp.frontRow[sumIdx] : null;
			if (sumMon) {
				sumMon.damage += 25;
				effectLog = `방금 출전한 상대 포켓몬에게 압정뿌리기 25 피해!`;
			}
			break;
		}

		// === 레어 함정 (4종) ===
		case 'mirror-coat-prism': {
			outcome.halveDamage = true;
			const atkIdx = ctx?.attackerSlotIndex ?? opp.frontRow.findIndex((m) => m !== null);
			const atkMon = atkIdx >= 0 ? opp.frontRow[atkIdx] : null;
			if (atkMon) {
				atkMon.damage += 50;
				effectLog = `받는 피해 50% 반감 + 공격한 '${atkMon.card.name}'에게 50 프리즘 반사 피해!`;
			}
			break;
		}
		case 'gravity-chain': {
			const sumIdx = ctx?.summonedSlotIndex ?? opp.frontRow.findIndex((m) => m !== null);
			const sumMon = sumIdx >= 0 ? opp.frontRow[sumIdx] : null;
			if (sumMon) {
				if (sumMon.attachedEnergies.length > 0) sumMon.attachedEnergies.pop();
				sumMon.overheatUntilTurn = match.turnNumber + 1;
				effectLog = `상대 출전 몬스터 에너지 파괴 & 1턴 오버히트 봉인!`;
			}
			break;
		}
		case 'trap-jammer': {
			const oppTrapIdx = opp.trapRow.findIndex((t) => t !== null);
			if (oppTrapIdx >= 0 && opp.trapRow[oppTrapIdx]) {
				const broken = opp.trapRow[oppTrapIdx]!;
				opp.trapRow[oppTrapIdx] = null;
				opp.discard.push(broken.card);
				drawCards(owner, 1);
				effectLog = `상대 세트 함정 '${broken.card.name}' 즉시 파괴 + 1장 드로우!`;
			} else {
				drawCards(owner, 1);
				effectLog = `상대 세트 함정 없음 확인 + 1장 드로우!`;
			}
			break;
		}
		case 'lunar-cloak': {
			const faceUpIdx =
				ctx?.chosenAllySlot ?? owner.frontRow.findIndex((m) => m !== null && !m.faceDown);
			const ally = faceUpIdx >= 0 ? owner.frontRow[faceUpIdx] : null;
			if (ally) {
				ally.damage = Math.max(0, ally.damage - 30);
				ally.faceDown = true;
				ally.summonedTurn = match.turnNumber; // 같은 턴 즉시 재반전 루프 방지
				effectLog = `'${ally.card.name}' HP 30 회복 후 다시 뒷면 매복(플립 재장전)!`;
			}
			break;
		}

		// === 울트라 함정 (4종 · 에이스급 파격 성능) ===
		case 'ultra-mirror-force': {
			outcome.negateAttack = true;
			const atkIdx = ctx?.attackerSlotIndex ?? opp.frontRow.findIndex((m) => m !== null);
			effectLog = `상대 공격 완전 무효화 + 공격 몬스터 즉시 파괴!`;
			pushTacticalLog(match, ownerId, `🪤 [${tierLabel}] ${trapSlot.card.name}: ${effectLog}`, 'ko');
			if (atkIdx >= 0 && opp.frontRow[atkIdx]) {
				destroyMonsterDirectly(match, opp, atkIdx, owner, '킹실드 반격');
			}
			if (match.sharedField?.card.tactical.fieldId === 'field-astral') drawCards(owner, 1);
			return outcome;
		}
		case 'ultra-feather-storm': {
			let destroyedCount = 0;
			for (let i = 0; i < 3; i += 1) {
				const t = opp.trapRow[i];
				if (t) {
					opp.trapRow[i] = null;
					opp.discard.push(t.card);
					destroyedCount += 1;
				}
			}
			if (match.sharedField && match.sharedField.owner === opp.id) {
				opp.discard.push(match.sharedField.card);
				match.sharedField = null;
				destroyedCount += 1;
			}
			const bonusDmg = Math.max(15, destroyedCount * 15);
			const oppMain = opp.frontRow.find((m): m is TacticalMonsterSlot => m !== null);
			if (oppMain) oppMain.damage += bonusDmg;
			effectLog = `상대 함정·필드 ${destroyedCount}장 싹쓸이 파괴 + 후폭풍 ${bonusDmg} 직격 피해!`;
			break;
		}
		case 'ultra-judgment-bolt': {
			// 가장 위협적인(HP 높거나 앞면 에이스) 상대 몬스터 또는 지정 슬롯 플립 없이 즉사 파괴
			let targetIdx = ctx?.chosenEnemySlot ?? -1;
			if (targetIdx < 0 || !opp.frontRow[targetIdx]) {
				let bestScore = -1;
				opp.frontRow.forEach((m, idx) => {
					if (!m) return;
					const score = (m.card.hp ?? 70) + m.attachedEnergies.length * 25;
					if (score > bestScore) {
						bestScore = score;
						targetIdx = idx;
					}
				});
			}
			effectLog = `상대 몬스터 1장 플립 발동 무시 즉시 낙뢰 파괴!`;
			pushTacticalLog(match, ownerId, `🪤 [${tierLabel}] ${trapSlot.card.name}: ${effectLog}`, 'ko');
			if (targetIdx >= 0 && opp.frontRow[targetIdx]) {
				destroyMonsterDirectly(match, opp, targetIdx, owner, '심판의뭉치 즉사');
			}
			if (match.sharedField?.card.tactical.fieldId === 'field-astral') drawCards(owner, 1);
			return outcome;
		}
		case 'ultra-torrential-cataclysm': {
			let hitTargets = 0;
			for (let i = 0; i < 3; i += 1) {
				const m = opp.frontRow[i];
				if (m) {
					if (m.faceDown) triggerMonsterFlip(match, opp.id, i, false);
					if (opp.frontRow[i]) {
						opp.frontRow[i]!.damage += 70;
						hitTargets += 1;
					}
				}
			}
			effectLog = `상대 출전 존 전체(${hitTargets}마리) 강제 노출 & 각각 70 사이코브레이크 광역 피해!`;
			break;
		}
	}

	// 노랑시티 체육관 필드 보너스: 내 함정 발동 시 1드로우
	if (match.sharedField?.card.tactical.fieldId === 'field-astral') {
		if (drawCards(owner, 1) > 0) effectLog += ' (🔮성소 공명 +1드로우)';
	}

	match.lastBanner = `🪤 [${tierLabel}] ${trapSlot.card.name} 발동!`;
	pushTacticalLog(match, ownerId, `🪤 [${tierLabel}] ${trapSlot.card.name}: ${effectLog}`, 'trainer');
	sweepKnockouts(match);
	return outcome;
}
```

#### F-8. 프리셋 덱 · 커스텀 덱 변환 (`src/lib/domain/tactical-decks.ts`)
```ts
import { resolveNaturalWeaknesses } from './ability-effects';
import { ensurePlayableBattleCard } from './attack-effects';
import { buildHoloProfile } from './holo-mapper';
import { getCanonicalRebalancedCard, LEAGUE_CONFIGS } from './leveling-system';
import { getBasicEnergyPool } from './pack-engine';
import {
	TACTICAL_FIELD_CARDS,
	TACTICAL_FLIP_MONSTERS,
	TACTICAL_TRAP_CARDS,
	wrapAsTacticalCard,
	type TacticalCard
} from './tactical-catalog';
import { TACTICAL_CP_CAPS, type TacticalArchetypeId } from './tactical-types';
import type { BattleLeagueId, TcgCard } from './types';

function makeSupportBasicMonster(spec: {
	id: string;
	num: string;
	name: string;
	hp: number;
	type: string;
	weakness: string | string[];
	attacks: NonNullable<TcgCard['attacks']>;
}): TacticalCard {
	const images = {
		small: `https://game.pokemontcgpocket.app/ko/tcgp/A1/${spec.num}/low.webp`,
		large: `https://game.pokemontcgpocket.app/ko/tcgp/A1/${spec.num}/high.webp`
	};
	return wrapAsTacticalCard({
		id: spec.id,
		setId: 'A1',
		setName: '최강의 유전자',
		cardSource: 'ko-pocket',
		detailsLoaded: true,
		name: spec.name,
		number: spec.num,
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: spec.hp,
		types: [spec.type],
		rarity: '♦1',
		attacks: spec.attacks,
		weaknesses: resolveNaturalWeaknesses(spec.type, spec.weakness, spec.name),
		convertedRetreatCost: 1,
		images,
		holo: buildHoloProfile(
			{
				id: spec.id,
				name: spec.name,
				number: spec.num,
				rarity: '♦1',
				supertype: 'Pokémon',
				subtypes: ['기본'],
				images
			},
			'A1'
		)
	});
}

export interface TacticalArchetypeMeta {
	id: TacticalArchetypeId;
	name: string;
	badge: string;
	summary: string;
	aceTrapName: string;
}

export const TACTICAL_ARCHETYPES: TacticalArchetypeMeta[] = [
	{
		id: 'my-deck',
		name: '🎒 내 20장 스타터/바인더 덱',
		badge: '내 소장 20장',
		summary: '오박사 연구소 20장 스타터 팩(기본 포켓몬 + 노말 함정 4종) 또는 내 바인더 20장 덱으로 직접 출전',
		aceTrapName: '🛡️ 기본 노말 함정 4종'
	},
	{
		id: 'psychic-flip',
		name: '🔮 초능력 매복 & 킹실드',
		badge: '심리전·컨트롤',
		summary: '고오스·윤겔라·메타몽 뒷면 플립과 울트라 함정 [킹실드]로 역전하는 덱',
		aceTrapName: '👑 킹실드'
	},
	{
		id: 'fire-blitz',
		name: '🔥 화산 블리츠 & 에어로블라스트',
		badge: '속공·함정철거',
		summary: '홍련섬 체육관 버프와 [에어로블라스트]로 상대 후열 함정을 싹 쓸어버리는 돌파 덱',
		aceTrapName: '👑 에어로블라스트'
	},
	{
		id: 'lightning-sweep',
		name: '⚡ 썬더 스윕 & 심판의뭉치',
		badge: '광역·즉사제압',
		summary: '찌리리공·붐볼 감전 플립과 프리체인 울트라 함정 [심판의뭉치]로 에이스를 저격하는 덱',
		aceTrapName: '👑 심판의뭉치'
	}
];

function byId(list: TacticalCard[], id: string): TacticalCard {
	const found = list.find((c) => c.id === id);
	if (!found) throw new Error(`Missing tactical card: ${id}`);
	return found;
}

function pickEnergy(type: string): TacticalCard {
	const pool = getBasicEnergyPool();
	const found = pool.find((e) => e.types.includes(type)) ?? pool[0];
	return wrapAsTacticalCard(found);
}

/**
 * 20장 공식 아레나 및 CP 샐러리캡(45 CP)에 맞춘 전술 덱 생성
 * - 에이스 울트라 함정 1장 제한 준수
 */
export function buildTacticalArchetypeDeck(
	archetype: TacticalArchetypeId,
	leagueId: BattleLeagueId = 'rookie20'
): { cards: TacticalCard[]; totalCp: number; cpCap: number; deckName: string } {
	const deckSize = LEAGUE_CONFIGS[leagueId].deckSize;
	const { cpCap } = TACTICAL_CP_CAPS[leagueId];
	const meta = TACTICAL_ARCHETYPES.find((a) => a.id === archetype) ?? TACTICAL_ARCHETYPES[0];

	let core: TacticalCard[] = [];
	let primaryEnergy: TacticalCard;

	if (archetype === 'psychic-flip') {
		primaryEnergy = pickEnergy('Psychic');
		const gastly = byId(TACTICAL_FLIP_MONSTERS, 'flip-gastly');
		const kadabra = byId(TACTICAL_FLIP_MONSTERS, 'flip-kadabra');
		const abra = makeSupportBasicMonster({
			id: 'A1-115',
			num: '115',
			name: '캐이시',
			hp: 60,
			type: 'Psychic',
			weakness: 'Darkness',
			attacks: [
				{
					name: '순간염동',
					cost: ['Psychic'],
					convertedEnergyCost: 1,
					damage: '20',
					text: '내 덱에서 카드를 1장 뽑는다.'
				}
			]
		});
		const drowzee = makeSupportBasicMonster({
			id: 'A1-124',
			num: '124',
			name: '슬리프',
			hp: 70,
			type: 'Psychic',
			weakness: 'Darkness',
			attacks: [
				{
					name: '최면파동',
					cost: ['Psychic'],
					convertedEnergyCost: 1,
					damage: '20',
					text: '상대 포켓몬의 다음 턴 기술 피해를 -10 감소시킨다.'
				},
				{ name: '사이코빔', cost: ['Psychic', 'Colorless'], convertedEnergyCost: 2, damage: '40' }
			]
		});
		const ultraMirror = byId(TACTICAL_TRAP_CARDS, 'trap-ultra-mirror-force');
		const normVeil = byId(TACTICAL_TRAP_CARDS, 'trap-veil-shield');
		const fieldAstral = byId(TACTICAL_FIELD_CARDS, 'field-astral-zone');

		// CP: 20 + 5 + 3 + 5 + 4 + (2×4) = 45 CP (몬스터 6장 + 전술 3장 + 초 에너지 11장 = 20장)
		core = [ultraMirror, fieldAstral, normVeil, kadabra, gastly, abra, abra, drowzee, drowzee];
	} else if (archetype === 'fire-blitz') {
		primaryEnergy = pickEnergy('Fire');
		const vulpix = byId(TACTICAL_FLIP_MONSTERS, 'flip-vulpix');
		const charmander = wrapAsTacticalCard(getCanonicalRebalancedCard('A1-033')!);
		const growlithe = wrapAsTacticalCard(getCanonicalRebalancedCard('A1-039')!);
		const ultraStorm = byId(TACTICAL_TRAP_CARDS, 'trap-ultra-feather-storm');
		const normSpike = byId(TACTICAL_TRAP_CARDS, 'trap-spike-snare');
		const normVeil = byId(TACTICAL_TRAP_CARDS, 'trap-veil-shield');
		const fieldVolcano = byId(TACTICAL_FIELD_CARDS, 'field-volcano-zone');

		// CP: 18 + 5 + 3 + 3 + (4×2) + (2×4) = 45 CP (몬스터 6장 + 전술 4장 + 불꽃 에너지 10장 = 20장)
		core = [
			ultraStorm,
			fieldVolcano,
			normSpike,
			normVeil,
			vulpix,
			vulpix,
			charmander,
			charmander,
			growlithe,
			growlithe
		];
	} else {
		primaryEnergy = pickEnergy('Lightning');
		const voltorb = byId(TACTICAL_FLIP_MONSTERS, 'flip-voltorb');
		const electrode = byId(TACTICAL_FLIP_MONSTERS, 'flip-electrode');
		const meowth = byId(TACTICAL_FLIP_MONSTERS, 'flip-meowth');
		const pikachu = makeSupportBasicMonster({
			id: 'A1-094',
			num: '094',
			name: '피카츄',
			hp: 60,
			type: 'Lightning',
			weakness: 'Fighting',
			attacks: [
				{
					name: '스파크체인',
					cost: ['Lightning'],
					convertedEnergyCost: 1,
					damage: '20',
					text: '상대 전열 포켓몬 1마리에게도 10 스플래시 피해를 준다.'
				},
				{ name: '일렉트릭대시', cost: ['Lightning', 'Colorless'], convertedEnergyCost: 2, damage: '40' }
			]
		});
		const ultraBolt = byId(TACTICAL_TRAP_CARDS, 'trap-ultra-judgment-bolt');
		const normCapsule = byId(TACTICAL_TRAP_CARDS, 'trap-emergency-capsule');
		const fieldCyber = byId(TACTICAL_FIELD_CARDS, 'field-cyber-zone');

		// CP: 20 + 5 + 4 + 5 + 4 + 3 + (2×2) = 45 CP (몬스터 5장 + 전술 3장 + 번개 에너지 12장 = 20장)
		core = [ultraBolt, fieldCyber, normCapsule, electrode, voltorb, meowth, pikachu, pikachu];
	}

	const totalCp = core.reduce((sum, c) => sum + c.tactical.cpCost, 0);
	const energyCount = Math.max(4, deckSize - core.length);
	const all = [...core, ...Array(energyCount).fill(primaryEnergy)].slice(0, deckSize);

	return {
		cards: all.map((c, idx) => ({ ...c, id: `${c.id}#t${idx}` })),
		totalCp,
		cpCap,
		deckName: meta.name
	};
}

export function buildCustomTacticalDeck(
	rawCards: TcgCard[],
	deckName: string,
	leagueId: BattleLeagueId = 'rookie20'
): { cards: TacticalCard[]; totalCp: number; cpCap: number; deckName: string } {
	const { cpCap } = TACTICAL_CP_CAPS[leagueId];
	const wrapped = rawCards.map((c, idx) => {
		const playable = ensurePlayableBattleCard(c);
		const tc = wrapAsTacticalCard(playable);
		return { ...tc, id: `${tc.id}#ct${idx}` };
	});
	const totalCp = wrapped.reduce((sum, c) => sum + c.tactical.cpCost, 0);
	return { cards: wrapped, totalCp, cpCap, deckName };
}
```

#### F-9. 10장 부스터 팩 엔진 (`src/lib/domain/pack-engine.ts`)
```ts
import { buildHoloProfile } from './holo-mapper';
import type { OpenedPack, PackCardPull, TcgCard, TcgSet } from './types';

const BASIC_ENERGIES: TcgCard[] = [
	{ type: 'Grass', ko: '기본 풀 에너지', num: '1', img: 'https://images.pokemontcg.io/swsh12pt5/152_hires.png' },
	{ type: 'Fire', ko: '기본 불꽃 에너지', num: '2', img: 'https://images.pokemontcg.io/swsh12pt5/153_hires.png' },
	{ type: 'Water', ko: '기본 물 에너지', num: '3', img: 'https://images.pokemontcg.io/swsh12pt5/154_hires.png' },
	{ type: 'Lightning', ko: '기본 번개 에너지', num: '4', img: 'https://images.pokemontcg.io/swsh12pt5/155_hires.png' },
	{ type: 'Psychic', ko: '기본 초 에너지', num: '5', img: 'https://images.pokemontcg.io/swsh12pt5/156_hires.png' },
	{ type: 'Fighting', ko: '기본 격투 에너지', num: '6', img: 'https://images.pokemontcg.io/swsh12pt5/157_hires.png' },
	{ type: 'Darkness', ko: '기본 악 에너지', num: '7', img: 'https://images.pokemontcg.io/swsh12pt5/158_hires.png' },
	{ type: 'Metal', ko: '기본 강철 에너지', num: '8', img: 'https://images.pokemontcg.io/swsh12pt5/159_hires.png' }
].map((e) => ({
	id: `basic-energy-${e.type.toLowerCase()}`,
	setId: 'energy',
	setName: '기본 에너지',
	name: e.ko,
	englishName: `Basic ${e.type} Energy`,
	detailsLoaded: true,
	number: e.num,
	supertype: 'Energy',
	subtypes: ['Basic'],
	types: [e.type],
	rarity: '커먼',
	images: { small: e.img.replace('_hires', ''), large: e.img },
	holo: {
		dataRarity: 'common',
		dataSubtypes: 'basic',
		dataSupertype: 'energy',
		isGallery: false,
		shaderLabel: '기본 에너지',
		tier: 1
	}
}));

export function getBasicEnergyPool(): TcgCard[] {
	return BASIC_ENERGIES;
}

function pickUniqueRandom<T>(pool: T[], count: number): T[] {
	if (pool.length === 0) return [];
	const copy = [...pool];
	const picked: T[] = [];
	while (picked.length < count && copy.length > 0) {
		const idx = Math.floor(Math.random() * copy.length);
		picked.push(copy.splice(idx, 1)[0]);
	}
	while (picked.length < count) {
		picked.push(pool[Math.floor(Math.random() * pool.length)]);
	}
	return picked;
}

function cloneAsReverseHolo(card: TcgCard): TcgCard {
	const holo = buildHoloProfile(
		{
			id: card.id,
			name: card.name,
			supertype: card.supertype,
			subtypes: card.subtypes,
			number: card.number,
			rarity: card.rarity,
			images: card.images
		},
		card.setId,
		{ forceReverseHolo: true }
	);
	return {
		...card,
		id: `${card.id}__rev`,
		rarity: `${card.rarity} (Reverse Holo)`,
		holo
	};
}

/**
 * Generates an authentic 10-card Pokémon TCG booster pack:
 * - 4 Commons
 * - 3 Uncommons
 * - 1 Basic Energy (crucial for building 60-card standard decks)
 * - 1 Reverse Holo / Illustration Gallery slot
 * - 1 Rare / Holo / Ultra / Secret Hit slot
 * - 2.5% chance of a "God Pack" (all 10 cards Tier 4+ Holo/Ultra/Secret)
 */
export function generateBoosterPack(
	set: TcgSet,
	setCards: TcgCard[],
	ownedIds: Set<string>,
	forceGodPack = false
): OpenedPack {
	const commons = setCards.filter((c) => c.holo.tier === 1 && c.supertype !== 'Energy');
	const uncommons = setCards.filter((c) => c.holo.tier === 2 && c.supertype !== 'Energy');
	const standardRares = setCards.filter((c) => c.holo.tier === 3);
	const ultraHits = setCards.filter((c) => c.holo.tier === 4);
	const superHits = setCards.filter((c) => c.holo.tier === 5);
	const secretHits = setCards.filter((c) => c.holo.tier === 6);
	const highTierAll = setCards.filter((c) => c.holo.tier >= 4);
	const isKoreanPocket = set.source === 'ko-pocket';

	const fallbackPool = setCards.length > 0 ? setCards : BASIC_ENERGIES;
	const isGodPack = (forceGodPack || Math.random() < 0.025) && highTierAll.length >= 3;
	const packId = `pack-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

	const pulls: PackCardPull[] = [];

	if (isGodPack) {
		const godCards = pickUniqueRandom(highTierAll, 10);
		godCards.forEach((card, index) => {
			pulls.push({
				instanceId: `${packId}-${index}`,
				slotIndex: index,
				slotKind: 'god-hit',
				card,
				revealed: false,
				isNew: !ownedIds.has(card.id)
			});
		});
		return {
			packId,
			set,
			openedAt: new Date().toISOString(),
			isGodPack: true,
			pulls
		};
	}

	// Slots 0..3: 4 Commons
	const pickedCommons = pickUniqueRandom(commons.length ? commons : fallbackPool, 4);
	pickedCommons.forEach((card) => {
		pulls.push({
			instanceId: `${packId}-${pulls.length}`,
			slotIndex: pulls.length,
			slotKind: 'common',
			card,
			revealed: false,
			isNew: !ownedIds.has(card.id)
		});
	});

	// Slots 4..6: 3 Uncommons
	const pickedUncommons = pickUniqueRandom(uncommons.length ? uncommons : fallbackPool, 3);
	pickedUncommons.forEach((card) => {
		pulls.push({
			instanceId: `${packId}-${pulls.length}`,
			slotIndex: pulls.length,
			slotKind: 'uncommon',
			card,
			revealed: false,
			isNew: !ownedIds.has(card.id)
		});
	});

	// Slot 7: Basic Energy (for standard sets) or Extra Uncommon/Trainer (for Korean Pocket sets)
	const slot7Card = isKoreanPocket
		? (uncommons.length ? uncommons : fallbackPool)[
				Math.floor(Math.random() * (uncommons.length || fallbackPool.length))
			]
		: BASIC_ENERGIES[Math.floor(Math.random() * BASIC_ENERGIES.length)];
	pulls.push({
		instanceId: `${packId}-${pulls.length}`,
		slotIndex: pulls.length,
		slotKind: isKoreanPocket ? 'uncommon' : 'energy',
		card: slot7Card,
		revealed: false,
		isNew: !ownedIds.has(slot7Card.id)
	});

	// Slot 8: Reverse Holo or Gallery Illustration Rare
	const galleryCards = setCards.filter(
		(c) => c.holo.isGallery || c.holo.dataRarity === 'trainer gallery rare holo'
	);
	let slot8Card: TcgCard;
	if (galleryCards.length > 0 && Math.random() < 0.25) {
		slot8Card = galleryCards[Math.floor(Math.random() * galleryCards.length)];
	} else {
		const revCandidates = setCards.filter((c) => c.holo.tier <= 2 && c.supertype !== 'Energy');
		const base = (revCandidates.length ? revCandidates : fallbackPool)[
			Math.floor(Math.random() * (revCandidates.length || fallbackPool.length))
		];
		slot8Card = base.holo.tier <= 2 ? cloneAsReverseHolo(base) : base;
	}
	pulls.push({
		instanceId: `${packId}-${pulls.length}`,
		slotIndex: pulls.length,
		slotKind: 'reverse-holo',
		card: slot8Card,
		revealed: false,
		isNew: !ownedIds.has(slot8Card.id)
	});

	// Slot 9: Main Rare+ Hit Slot
	const roll = Math.random();
	let hitPool: TcgCard[] = standardRares;
	if (roll < 0.07 && secretHits.length > 0) {
		hitPool = secretHits;
	} else if (roll < 0.24 && superHits.length > 0) {
		hitPool = superHits;
	} else if (roll < 0.52 && ultraHits.length > 0) {
		hitPool = ultraHits;
	} else if (standardRares.length > 0) {
		hitPool = standardRares;
	} else if (highTierAll.length > 0) {
		hitPool = highTierAll;
	} else {
		hitPool = fallbackPool;
	}

	const hitCard = hitPool[Math.floor(Math.random() * hitPool.length)];
	pulls.push({
		instanceId: `${packId}-${pulls.length}`,
		slotIndex: pulls.length,
		slotKind: 'hit',
		card: hitCard,
		revealed: false,
		isNew: !ownedIds.has(hitCard.id)
	});

	return {
		packId,
		set,
		openedAt: new Date().toISOString(),
		isGodPack: false,
		pulls
	};
}
```

#### F-10. 홀로그램 프로필 매퍼 (`src/lib/domain/holo-mapper.ts`)
```ts
import { localizeTcgCard, normalizeEnergyType } from './ko-translator';
import type { HoloProfile, TcgCard } from './types';

const POKE_HOLO_FOIL_CDN = 'https://poke-holo.b-cdn.net';

export interface RawTcgApiCard {
	id: string;
	name: string;
	supertype: string;
	subtypes?: string[];
	hp?: string;
	types?: string[];
	evolvesFrom?: string;
	evolvesTo?: string[];
	rules?: string[];
	abilities?: { name: string; text: string; type: string }[];
	attacks?: {
		name: string;
		cost?: string[];
		convertedEnergyCost?: number;
		damage?: string;
		text?: string;
	}[];
	weaknesses?: { type: string; value: string }[];
	resistances?: { type: string; value: string }[];
	retreatCost?: string[];
	convertedRetreatCost?: number;
	number: string;
	artist?: string;
	rarity?: string;
	flavorText?: string;
	regulationMark?: string;
	legalities?: { unlimited?: string; standard?: string; expanded?: string };
	images: { small: string; large: string };
}

export interface PokeHoloCuratedMeta {
	id: string;
	set: string;
	rarity: string;
	foil?: string;
	mask?: string;
}

const DEDICATED_FOIL_SETS = new Set([
	'swsh1',
	'swsh2',
	'swsh3',
	'swsh35',
	'swsh4',
	'swsh45',
	'swsh45sv',
	'swsh5',
	'swsh6',
	'swsh7',
	'swsh8',
	'swsh9',
	'swsh9tg',
	'swsh10',
	'swsh10tg',
	'swsh11',
	'swsh11tg',
	'swsh12',
	'swsh12tg',
	'swsh12pt5',
	'swsh12pt5gg',
	'pgo',
	'cel25'
]);

/**
 * Maps ANY official Pokémon TCG rarity + subtype across all eras (1999 Base -> Sword & Shield -> Scarlet & Violet -> Mega)
 * to a poke-holo 100% compatible `data-rarity` shader profile.
 */
export function buildHoloProfile(
	raw: RawTcgApiCard,
	setId: string,
	options?: {
		forceReverseHolo?: boolean;
		curatedOverride?: PokeHoloCuratedMeta;
	}
): HoloProfile {
	const subtypes = raw.subtypes ?? [];
	const subtypesLower = subtypes.map((s) => s.toLowerCase());
	const supertypeLower = (raw.supertype || 'pokémon').toLowerCase();
	const numberLower = (raw.number || '').toLowerCase();

	const isGallery =
		setId.endsWith('tg') ||
		setId.endsWith('gg') ||
		numberLower.startsWith('tg') ||
		numberLower.startsWith('gg');

	const rawRarity = options?.curatedOverride?.rarity || raw.rarity || 'Common';
	const rLower = rawRarity.toLowerCase().trim();

	let dataRarity = 'common';
	let shaderLabel = '스탠다드 논홀로';
	let tier: HoloProfile['tier'] = 1;

	if (rLower === 'rare holo reverse holo' || rLower.includes('reverse')) {
		dataRarity = 'rare holo reverse holo';
		shaderLabel = '리버스 홀로그램';
		tier = 3;
	} else if (
		options?.forceReverseHolo &&
		(rLower === 'common' ||
			rLower === 'uncommon' ||
			rLower === 'rare' ||
			rLower === 'one diamond' ||
			rLower === '♦1' ||
			rLower === 'two diamond' ||
			rLower === '♦2')
	) {
		dataRarity = 'rare holo reverse holo';
		shaderLabel = '리버스 홀로그램';
		tier = 3;
	} else if (rLower === 'common') {
		dataRarity = 'common';
		shaderLabel = '커먼';
		tier = 1;
	} else if (rLower === 'uncommon') {
		dataRarity = 'uncommon';
		shaderLabel = '언커먼';
		tier = 2;
	} else if (rLower === 'rare') {
		dataRarity = 'rare';
		shaderLabel = '레어';
		tier = 2;
	} else if (
		rLower === 'promo' ||
		rLower === 'rare holo cosmos' ||
		rLower === 'classic collection'
	) {
		dataRarity = 'rare holo cosmos';
		shaderLabel = '코스모스 갤럭시 홀로';
		tier = 4;
	} else if (rLower === 'radiant rare' || subtypesLower.includes('radiant')) {
		dataRarity = 'radiant rare';
		shaderLabel = '찬란한 크로스해치 홀로';
		tier = 4;
	} else if (rLower === 'amazing rare') {
		dataRarity = 'amazing rare';
		shaderLabel = '어메이징 스파클 레어';
		tier = 4;
	} else if (rLower === 'illustration rare' || rLower === 'trainer gallery rare holo') {
		dataRarity = 'trainer gallery rare holo';
		shaderLabel = '일러스트레이션 프리즘 홀로';
		tier = 4;
	} else if (
		rLower === 'double rare' ||
		rLower === 'rare holo v' ||
		rLower === 'rare holo ex' ||
		rLower === 'rare holo gx' ||
		rLower === 'rare holo lv.x' ||
		rLower === 'rare prime' ||
		rLower === 'v'
	) {
		dataRarity = 'rare holo v';
		shaderLabel = '더블 레어 선필러 빔 (V / ex)';
		tier = 4;
	} else if (rLower === 'rare holo vstar' || subtypesLower.includes('vstar')) {
		dataRarity = 'rare holo vstar';
		shaderLabel = 'VSTAR 아스트랄 에칭 홀로';
		tier = 5;
	} else if (
		rLower === 'rare holo vmax' ||
		rLower === 'special illustration rare' ||
		subtypesLower.includes('vmax') ||
		subtypesLower.includes('mega')
	) {
		dataRarity = 'rare holo vmax';
		shaderLabel = '스페셜 일러스트 / VMAX 에칭 홀로';
		tier = 5;
	} else if (
		rLower === 'ultra rare' ||
		rLower === 'rare ultra' ||
		rLower === 'ace spec rare' ||
		rLower === 'rare ace' ||
		rLower === 'rare prism star' ||
		rLower === 'legend' ||
		rLower === 'rare break'
	) {
		dataRarity = 'rare ultra';
		shaderLabel =
			supertypeLower === 'trainer' ? '서포터 풀아트 에칭' : '울트라 레어 풀아트 에칭';
		tier = 5;
	} else if (rLower === 'rare rainbow' || rLower === 'rare rainbow alt') {
		dataRarity = 'rare rainbow';
		shaderLabel = '레인보우 프리즘 시크릿';
		tier = 6;
	} else if (rLower === 'rare shiny' || rLower === 'shiny rare' || rLower === 'rare shining') {
		dataRarity = 'rare shiny';
		shaderLabel = '이로치 샤이니 볼트 홀로';
		tier = 5;
	} else if (rLower === 'rare shiny v' || rLower === 'shiny ultra rare') {
		dataRarity = 'rare shiny v';
		shaderLabel = '이로치 울트라 샤이니 V';
		tier = 5;
	} else if (rLower === 'rare shiny vmax') {
		dataRarity = 'rare shiny vmax';
		shaderLabel = '이로치 다이맥스 시크릿';
		tier = 6;
	} else if (rLower === 'rare secret' || rLower === 'hyper rare' || rLower === 'crown' || rLower === '왕관') {
		dataRarity = 'rare secret';
		shaderLabel = '크라운 골드 / 하이퍼 시크릿';
		tier = 6;
	} else if (rLower === 'one diamond' || rLower === '♦1') {
		dataRarity = 'common';
		shaderLabel = '♦1 스탠다드';
		tier = 1;
	} else if (rLower === 'two diamond' || rLower === '♦2') {
		dataRarity = 'uncommon';
		shaderLabel = '♦2 언커먼';
		tier = 2;
	} else if (rLower === 'three diamond' || rLower === '♦3') {
		dataRarity = 'rare holo';
		shaderLabel = '♦3 홀로그램 레어';
		tier = 3;
	} else if (rLower === 'four diamond' || rLower === '♦4') {
		const isMega = subtypesLower.includes('mega') || raw.name.includes('메가');
		dataRarity = isMega ? 'rare holo vmax' : 'rare holo v';
		shaderLabel = isMega ? '♦4 메가 ex 에칭 홀로' : '♦4 더블 레어 (ex 선필러)';
		tier = 4;
	} else if (rLower === 'one star' || rLower === '★1') {
		dataRarity = 'trainer gallery rare holo';
		shaderLabel = '★1 풀아트 일러스트 홀로';
		tier = 4;
	} else if (rLower === 'two star' || rLower === '★2') {
		dataRarity = 'rare ultra';
		shaderLabel = supertypeLower === 'trainer' ? '★2 서포트 풀아트 에칭' : '★2 슈퍼 레어 에칭 홀로';
		tier = 5;
	} else if (rLower === 'three star' || rLower === '★3') {
		dataRarity = 'rare holo vstar';
		shaderLabel = '★3 이머시브 아스트랄 홀로';
		tier = 5;
	} else if (rLower === 'one shiny' || rLower === '색이 다른1') {
		dataRarity = 'rare shiny';
		shaderLabel = '✵1 색이 다른 샤이니 홀로';
		tier = 5;
	} else if (rLower === 'two shiny' || rLower === '색이 다른2') {
		dataRarity = 'rare shiny vmax';
		shaderLabel = '✵2 색이 다른 울트라 시크릿';
		tier = 6;
	} else if (rLower.includes('holo')) {
		dataRarity = 'rare holo';
		shaderLabel = '클래식 버티컬 빔 홀로';
		tier = 3;
	} else if (rLower.includes('rare')) {
		dataRarity = 'rare holo';
		shaderLabel = '레어 홀로';
		tier = 3;
	}

	const { foilUrl, maskUrl } = resolveDedicatedFoilUrls(
		setId,
		raw.number,
		dataRarity,
		subtypesLower,
		isGallery,
		options?.curatedOverride
	);

	return {
		dataRarity,
		dataSubtypes: subtypesLower.join(' ') || 'basic',
		dataSupertype: supertypeLower,
		isGallery,
		shaderLabel,
		tier,
		foilUrl,
		maskUrl
	};
}

function resolveDedicatedFoilUrls(
	setId: string,
	cardNumber: string,
	dataRarity: string,
	subtypesLower: string[],
	isGallery: boolean,
	curated?: PokeHoloCuratedMeta
): { foilUrl?: string; maskUrl?: string } {
	const setClean = setId.toLowerCase();
	if (!curated && !DEDICATED_FOIL_SETS.has(setClean)) {
		return {};
	}
	if (dataRarity === 'common' || dataRarity === 'uncommon' || dataRarity === 'rare') {
		return {};
	}

	const baseSetFolder = setClean.replace(/(tg|gg|sv)$/, '');
	const normalizedNum = cardNumber.toString().toLowerCase().replace(/^swsh/, '').padStart(3, '0');

	let etch = 'holo';
	let style = 'reverse';

	if (dataRarity === 'rare holo') {
		style = 'swholo';
	} else if (dataRarity === 'rare holo cosmos') {
		style = 'cosmos';
	} else if (dataRarity === 'radiant rare') {
		etch = 'etched';
		style = 'radiantholo';
	} else if (dataRarity === 'rare holo v') {
		etch = 'holo';
		style = 'sunpillar';
	} else if (
		dataRarity === 'rare holo vmax' ||
		dataRarity === 'rare ultra' ||
		dataRarity === 'rare holo vstar'
	) {
		etch = 'etched';
		style = 'sunpillar';
	} else if (
		dataRarity === 'amazing rare' ||
		dataRarity === 'rare rainbow' ||
		dataRarity === 'rare secret'
	) {
		etch = 'etched';
		style = 'swsecret';
	} else if (dataRarity.startsWith('rare shiny')) {
		etch = 'etched';
		style = dataRarity === 'rare shiny vmax' ? 'swsecret' : 'sunpillar';
	}

	if (isGallery) {
		etch = 'holo';
		style = 'rainbow';
		if (dataRarity.includes('v') || dataRarity.includes('ultra')) {
			etch = 'etched';
			style = 'sunpillar';
		}
		if (dataRarity.includes('secret')) {
			etch = 'etched';
			style = 'swsecret';
		}
	}

	if (subtypesLower.includes('vmax') && dataRarity === 'rare rainbow') {
		etch = 'etched';
		style = 'swsecret';
	}

	return {
		foilUrl: `${POKE_HOLO_FOIL_CDN}/foils/${baseSetFolder}/foils/upscaled/${normalizedNum}_foil_${etch}_${style}_2x.webp`,
		maskUrl: `${POKE_HOLO_FOIL_CDN}/foils/${baseSetFolder}/masks/upscaled/${normalizedNum}_foil_${etch}_${style}_2x.webp`
	};
}

export function normalizeApiCard(
	raw: RawTcgApiCard,
	setId: string,
	setName: string,
	options?: {
		forceReverseHolo?: boolean;
		curatedOverride?: PokeHoloCuratedMeta;
	}
): TcgCard {
	const parsedHp = raw.hp ? Number.parseInt(raw.hp, 10) : undefined;
	const card: TcgCard = {
		id: raw.id,
		setId,
		setName,
		cardSource: options?.curatedOverride ? 'poke-holo' : 'global-tcg',
		detailsLoaded: true,
		name: raw.name,
		number: raw.number,
		supertype: (raw.supertype as TcgCard['supertype']) || 'Pokémon',
		subtypes: raw.subtypes ?? [],
		hp: Number.isFinite(parsedHp) ? parsedHp : undefined,
		types: (raw.types ?? []).map((t) => normalizeEnergyType(t)),
		evolvesFrom: raw.evolvesFrom,
		evolvesTo: raw.evolvesTo,
		rules: raw.rules,
		abilities: raw.abilities,
		attacks: (raw.attacks ?? []).map((a) => ({
			name: a.name,
			cost: (a.cost ?? []).map((c) => normalizeEnergyType(c)),
			convertedEnergyCost: a.convertedEnergyCost ?? (a.cost?.length ?? 0),
			damage: a.damage ?? '',
			text: a.text
		})),
		weaknesses: raw.weaknesses?.map((w) => ({
			type: normalizeEnergyType(w.type),
			value: w.value
		})),
		resistances: raw.resistances?.map((r) => ({
			type: normalizeEnergyType(r.type),
			value: r.value
		})),
		retreatCost: raw.retreatCost,
		convertedRetreatCost: raw.convertedRetreatCost,
		rarity: options?.forceReverseHolo
			? `${raw.rarity ?? 'Common'} (Reverse Holo)`
			: (raw.rarity ?? 'Common'),
		artist: raw.artist,
		flavorText: raw.flavorText,
		regulationMark: raw.regulationMark,
		legalities: raw.legalities,
		images: {
			small: raw.images.small,
			large: raw.images.large || raw.images.small
		},
		holo: buildHoloProfile(raw, setId, options)
	};

	return localizeTcgCard(card);
}
```

#### F-11. 한국어 번역기 (`src/lib/domain/ko-translator.ts`)
```ts
import pokemonKoMapRaw from '#lib/data/pokemon-ko-names.json';
import type { TcgCard } from './types';

const POKEMON_KO_MAP: Record<string, string> = pokemonKoMapRaw;

const HANGUL_REGEX = /[가-힣]/;

export const TYPE_EN_TO_KO: Record<string, string> = {
	Fire: '불꽃',
	Water: '물',
	Grass: '풀',
	Lightning: '번개',
	Psychic: '초',
	Fighting: '격투',
	Darkness: '악',
	Metal: '강철',
	Dragon: '드래곤',
	Fairy: '페어리',
	Colorless: '무색'
};

export const TYPE_KO_TO_EN: Record<string, string> = Object.fromEntries(
	Object.entries(TYPE_EN_TO_KO).map(([en, ko]) => [ko, en])
);

export const SUPERTYPE_KO: Record<string, string> = {
	Pokémon: '포켓몬',
	Pokemon: '포켓몬',
	Trainer: '트레이너스',
	Energy: '에너지'
};

export const SUBTYPE_KO: Record<string, string> = {
	Basic: '기본',
	'Stage 1': '1진화',
	Stage1: '1진화',
	'Stage 2': '2진화',
	Stage2: '2진화',
	V: 'V',
	VMAX: 'VMAX',
	VSTAR: 'VSTAR',
	'V-UNION': 'V-UNION',
	EX: 'EX',
	ex: 'ex',
	GX: 'GX',
	Mega: '메가진화',
	MEGA: '메가진화',
	Radiant: '찬란한 포켓몬',
	Supporter: '서포트',
	Item: '아이템',
	'Pokémon Tool': '포켓몬의 도구',
	Tool: '포켓몬의 도구',
	Stadium: '스타디움',
	'Single Strike': '일격',
	'Rapid Strike': '연격',
	'Fusion Strike': '퓨전',
	'Tera': '테라스탈',
	'Ancient': '고대',
	'Future': '미래'
};

const TRAINER_EXACT_KO: Record<string, string> = {
	"professor's research": '박사의 연구',
	"boss's orders": '보스의 지령',
	'poké ball': '몬스터볼',
	'poke ball': '몬스터볼',
	'great ball': '수퍼볼',
	'ultra ball': '하이퍼볼',
	'quick ball': '퀵볼',
	'nest ball': '네스트볼',
	'level ball': '레벨볼',
	'hisuian heavy ball': '히스이 헤비볼',
	'rare candy': '이상한사탕',
	'switch': '포켓몬 교체',
	'escape rope': '혈로탈출로프',
	'cross switcher': '크로스 스위처',
	'crushing hammer': '크러시해머',
	'energy switch': '에너지 갈아달기',
	'energy retrieval': '에너지 회수',
	'ordinary rod': '보통낚싯대',
	'super rod': '대단한낚싯대',
	'trekking shoes': '트레킹슈즈',
	'battle vip pass': '배틀 VIP 패스',
	'fog crystal': '안개의 수정',
	'choice belt': '구애벨트',
	'air balloon': '풍선',
	'cape of toughness': '터프니스망토',
	'big charm': '커다란부적',
	'rocky helmet': '울퉁불퉁멧',
	'giant cape': '커다란망토',
	'eviolite': '진화의휘석',
	'flame patch': '플레임패치',
	'dark patch': '다크패치',
	'aqua patch': '아쿠아패치',
	'metal saucer': '메탈소서',
	'mirage gate': '미라주게이트',
	'lost vacuum': '로스트스위퍼',
	'lost city': '로스트시티',
	'path to the peak': '눈 덮인 봉우리',
	'temple of sinnoh': '신오신전',
	'magma basin': '용암의 폭포수',
	'training court': '트레이닝코트',
	'collapsed stadium': '무너진 스타디움',
	'beach court': '비치코트',
	'marnie': '마리',
	"marnie's pride": '마리의 프라이드',
	'cynthia': '난천',
	"cynthia's ambition": '난천의 패기',
	'iono': '모야모',
	'serena': '세레나',
	"serena's choice": '세레나의 선택',
	'irida': '주혜',
	'adaman': '찬석',
	"colress's experiment": '아크로마의 실험',
	'roxanne': '원규',
	'raihan': '금랑',
	'nessa': '야청',
	'melony': '멜론',
	'klara': '도정',
	'avery': '세이보리',
	'peonia': '샤크야',
	'leon': '단델',
	'sonia': '소니아',
	'hop': '호브',
	'bede': '비트',
	'allister': '어니언',
	'bea': '채두',
	'gordie': '마쿠와',
	'piers': '두송',
	'opal': '포플러',
	'milo': '아킬',
	'kabu': '순무',
	'zinnia': '피아나',
	"zinnia's resolve": '피아나의 결심',
	'misty': '이슬',
	'brock': '웅',
	'sabrina': '초련',
	'erika': '민화',
	'blaine': '강연',
	'koga': '독수',
	'lt. surge': '마티스',
	'giovanni': '비주기',
	'red': '레드',
	'blue': '그린',
	"blue's provocation": '그린의 도발',
	'leaf': '리프',
	'may': '봄이',
	'wally': '민진',
	'copycat': '흉내내기 아가씨',
	'judge': '저지맨',
	'arven': '페퍼',
	'penny': '모란',
	'nemona': '네모',
	'clavell': '클라벨',
	'jacq': '지니아',
	'friends in galar': '가라르의 동료들',
	'friends in sinnoh': '신오의 동료들',
	'friends in hisui': '히스이의 동료들',
	'adventurer\'s discovery': '모험가의 발견',
	'skyla': '풍란',
	'elesá\'s sparkle': '카밀레의 반짝임',
	"elesa's sparkle": '카밀레의 반짝임',
	"gardenia's vigor": '유채의 활기',
	'cheryl': '미정',
	'bruno': '시바',
	"korrina's focus": '코르니의 기합',
	'phoebe': '회연',
	'sidney': '혁진',
	'flannery': '민지',
	'peony': '피오니',
	'agatha': '국화',
	'karens conviction': '카렌의 신념',
	"karen's conviction": '카렌의 신념',
	'doctor': '닥터',
	'shauna': '사나',
	"cheren's care": '체렌의 배려',
	'volo': '월로',
	'akari': '빛나',
	'rei': '영빈',
	'professor burnet': '버넷박사',
	'professor oak': '오박사',
	"professor's research (professor oak)": '박사의 연구 (오박사)',
	"professor's research (professor willow)": '박사의 연구 (윌로우박사)',
	"professor's research (professor rowan)": '박사의 연구 (마박사)',
	"professor's research (professor juniper)": '박사의 연구 (주박사)',
	'pokéstop': '포켓스톱',
	'lure module': '루어모듈',
	'egg incubator': '부화장치',
	'rare fossil': '희귀화석',
	'potion': '상처약',
	'x speed': '스피드업',
	'pokedex': '포켓몬 도감',
	'pokédex': '포켓몬 도감',
	'red card': '레드카드',
	'hand scope': '핸드스코프'
};

const RARITY_EN_TO_KO: Record<string, string> = {
	common: '커먼',
	uncommon: '언커먼',
	rare: '레어',
	'rare holo': '홀로 레어',
	'rare holo reverse holo': '리버스 홀로',
	'common (reverse holo)': '커먼 (리버스 홀로)',
	'uncommon (reverse holo)': '언커먼 (리버스 홀로)',
	'rare (reverse holo)': '레어 (리버스 홀로)',
	promo: '프로모',
	'rare holo cosmos': '코스모스 홀로',
	'radiant rare': '찬란한 레어',
	'amazing rare': '어메이징 레어',
	'rare holo v': '더블 레어 (V)',
	'double rare': '더블 레어 (ex)',
	'rare holo vmax': '트리플 레어 (VMAX)',
	'rare holo vstar': '트리플 레어 (VSTAR)',
	'rare ultra': '울트라 레어 (SR)',
	'ultra rare': '울트라 레어 (SR)',
	'illustration rare': '아트 레어 (AR)',
	'special illustration rare': '스페셜 아트 레어 (SAR)',
	'trainer gallery rare holo': '트레이너 갤러리 (CHR/CSR)',
	'rare rainbow': '레인보우 레어 (HR)',
	'rare rainbow alt': '레인보우 시크릿',
	'rare secret': '골드 시크릿 (UR)',
	'hyper rare': '하이퍼 골드 레어 (UR)',
	'rare shiny': '이로치 레어 (S)',
	'rare shiny v': '이로치 울트라 (SSR)',
	'rare shiny vmax': '이로치 VMAX (SSR)',
	'classic collection': '클래식 컬렉션'
};

const PREFIX_RULES: Array<[RegExp, string]> = [
	[/^Origin Forme\s+/i, '오리진폼 '],
	[/^Altered Forme\s+/i, '어나더폼 '],
	[/^Radiant\s+/i, '찬란한 '],
	[/^Shining\s+/i, '빛나는 '],
	[/^Galarian\s+/i, '가라르 '],
	[/^Hisuian\s+/i, '히스이 '],
	[/^Alolan\s+/i, '알로라 '],
	[/^Paldean\s+/i, '팔데아 '],
	[/^Single Strike\s+/i, '일격 '],
	[/^Rapid Strike\s+/i, '연격 '],
	[/^Fusion Strike\s+/i, '퓨전 '],
	[/^Ice Rider\s+/i, '백마 탄 '],
	[/^Shadow Rider\s+/i, '흑마 탄 '],
	[/^Dark\s+/i, '나쁜 '],
	[/^Light\s+/i, '착한 '],
	[/^Team Rocket's\s+/i, '로켓단의 '],
	[/^Rocket's\s+/i, '로켓단의 '],
	[/^Blaine's\s+/i, '강연의 '],
	[/^Misty's\s+/i, '이슬의 '],
	[/^Brock's\s+/i, '웅의 '],
	[/^Erika's\s+/i, '민화의 '],
	[/^Sabrina's\s+/i, '초련의 '],
	[/^Giovanni's\s+/i, '비주기의 '],
	[/^Cynthia's\s+/i, '난천의 '],
	[/^Marnie's\s+/i, '마리의 '],
	[/^N's\s+/i, 'N의 '],
	[/^Iono's\s+/i, '모야모의 '],
	[/^Lillie's\s+/i, '릴리에의 '],
	[/^Mega\s+/i, '메가'],
	[/^M\s+(?=[A-Z])/i, '메가']
];

const SUFFIX_RULES: Array<[RegExp, string]> = [
	[/\s+V-UNION$/i, ' V-UNION'],
	[/\s+VSTAR$/i, ' VSTAR'],
	[/\s+VMAX$/i, ' VMAX'],
	[/\s+V$/i, ' V'],
	[/\s+GX$/i, ' GX'],
	[/\s+EX$/, ' EX'],
	[/\s+ex$/, ' ex'],
	[/\s+BREAK$/i, ' BREAK'],
	[/\s+LV\.X$/i, ' LV.X'],
	[/\s+★$/, ' ★']
];

export function hasHangul(text: string): boolean {
	return HANGUL_REGEX.test(text);
}

/** Normalizes either Korean ('불꽃') or English ('Fire') type to canonical English type key */
export function normalizeEnergyType(raw: string): string {
	const trimmed = (raw || '').trim();
	if (!trimmed) return 'Colorless';
	if (TYPE_KO_TO_EN[trimmed]) return TYPE_KO_TO_EN[trimmed];
	const cap = trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
	if (TYPE_EN_TO_KO[cap]) return cap;
	return trimmed;
}

export function localizeType(raw: string): string {
	const trimmed = (raw || '').trim();
	if (hasHangul(trimmed)) return trimmed;
	const en = normalizeEnergyType(trimmed);
	return TYPE_EN_TO_KO[en] ?? trimmed;
}

export function localizeSupertype(raw: string): string {
	if (hasHangul(raw)) return raw;
	return SUPERTYPE_KO[raw] ?? raw;
}

export function localizeSubtype(raw: string): string {
	if (hasHangul(raw)) return raw;
	return SUBTYPE_KO[raw] ?? raw;
}

export function localizeRarity(raw: string): string {
	if (!raw || hasHangul(raw)) return raw;
	const lower = raw.toLowerCase().trim();
	return RARITY_EN_TO_KO[lower] ?? raw;
}

export function localizeCardName(rawName: string): string {
	if (!rawName || hasHangul(rawName)) return rawName;
	const trimmed = rawName.trim();
	const lower = trimmed.toLowerCase();

	// 1. Exact trainer / special match
	if (TRAINER_EXACT_KO[lower]) {
		return TRAINER_EXACT_KO[lower];
	}

	// 2. Basic Energy pattern: "Basic Fire Energy" or "Fire Energy"
	const basicEnergyMatch = trimmed.match(/^(?:Basic\s+)?([A-Za-z]+)\s+Energy$/i);
	if (basicEnergyMatch) {
		const typeKo = localizeType(basicEnergyMatch[1]);
		if (hasHangul(typeKo)) {
			return trimmed.toLowerCase().startsWith('basic ')
				? `기본 ${typeKo} 에너지`
				: `${typeKo} 에너지`;
		}
	}

	// 3. Extract prefixes & suffixes around species name
	let working = trimmed;
	const prefixes: string[] = [];
	let megaFormSuffix = '';

	for (const [regex, koPrefix] of PREFIX_RULES) {
		if (regex.test(working)) {
			working = working.replace(regex, '');
			prefixes.push(koPrefix);
		}
	}

	const suffixes: string[] = [];
	let matchedSuffix = true;
	while (matchedSuffix) {
		matchedSuffix = false;
		for (const [regex, koSuffix] of SUFFIX_RULES) {
			if (regex.test(working)) {
				working = working.replace(regex, '');
				suffixes.unshift(koSuffix);
				matchedSuffix = true;
				break;
			}
		}
	}

	// Mega X / Y suffix (e.g. "Charizard X" or "Mewtwo-Y")
	const xyMatch = working.match(/[\s-]([XY])$/i);
	if (xyMatch && prefixes.some((p) => p.startsWith('메가'))) {
		megaFormSuffix = xyMatch[1].toUpperCase();
		working = working.replace(/[\s-][XY]$/i, '');
	}

	// Tag Team pattern: "Pikachu & Zekrom"
	if (working.includes(' & ')) {
		const parts = working.split(' & ').map((part) => localizeSpeciesToken(part.trim()));
		if (parts.some((p) => hasHangul(p))) {
			return `${prefixes.join('')}${parts.join(' & ')}${megaFormSuffix}${suffixes.join('')}`;
		}
	}

	const speciesKo = localizeSpeciesToken(working.trim());
	if (hasHangul(speciesKo)) {
		return `${prefixes.join('')}${speciesKo}${megaFormSuffix}${suffixes.join('')}`;
	}

	return trimmed;
}

function localizeSpeciesToken(token: string): string {
	const key = token
		.toLowerCase()
		.replace(/’/g, "'")
		.replace(/\s*\([^)]*\)\s*$/g, '')
		.trim();
	if (POKEMON_KO_MAP[key]) return POKEMON_KO_MAP[key];

	// Handle punctuation edge cases in PokéAPI CSV
	const normalized = key.replace(/\./g, '').replace(/-/g, ' ');
	for (const [en, ko] of Object.entries(POKEMON_KO_MAP)) {
		if (en.replace(/\./g, '').replace(/-/g, ' ') === normalized) {
			return ko;
		}
	}
	return token;
}

/** Localizes a TcgCard's display fields into Korean while keeping canonical English type keys for CSS shaders */
export function localizeTcgCard(card: TcgCard): TcgCard {
	const koName = localizeCardName(card.name);
	const koEvolvesFrom = card.evolvesFrom ? localizeCardName(card.evolvesFrom) : undefined;
	const canonicalTypes = (card.types ?? []).map((t) => normalizeEnergyType(t));

	return {
		...card,
		englishName: card.englishName ?? (!hasHangul(card.name) ? card.name : undefined),
		name: koName,
		types: canonicalTypes,
		evolvesFrom: koEvolvesFrom,
		rarity: localizeRarity(card.rarity),
		subtypes: card.subtypes.map((s) => s)
	};
}
```

#### F-12. 수집 · 경제 · 덱 스토어 (`src/lib/services/collection-store.svelte.ts`)
```ts
import { isSetLocked } from '#lib/domain/booster-pack-catalog';
import {
	getDeckFormatSpec,
	isBasicEnergyCard,
	isUltraAceTrapCard,
	validateDeckByFormat
} from '#lib/domain/deck-validator';
import { localizeTcgCard } from '#lib/domain/ko-translator';
import {
	computeLevelFromTotalExp,
	getCanonicalRebalancedCard,
	getHighestUnlockedLeague,
	getStarterDeckPackages,
	getTrainerTitle,
	LEAGUE_CONFIGS
} from '#lib/domain/leveling-system';
import { getBasicEnergyPool } from '#lib/domain/pack-engine';
import { getTacticalCanonicalCard } from '#lib/domain/tactical-catalog';
import type {
	BattleLeagueId,
	Deck60,
	DeckFormat,
	MetaDeckDetail,
	OpenedPack,
	OwnedCardEntry,
	StarterArchetypeId,
	TcgCard,
	TrainerProgressionState
} from '#lib/domain/types';

const browser = typeof window !== 'undefined';
const STORAGE_KEY = 'pocket_holo_tcg_state_v2_ko';
const LEGACY_STORAGE_KEY = 'pocket_holo_tcg_state_v1';

interface PersistedState {
	packCredits: number;
	craftDust: number;
	totalPacksOpened: number;
	owned: Record<string, OwnedCardEntry>;
	decks: Deck60[];
	activeDeckId: string;
	progression?: TrainerProgressionState;
}

const DISENCHANT_VALUE_BY_TIER: Record<number, number> = {
	1: 10,
	2: 20,
	3: 60,
	4: 150,
	5: 320,
	6: 600
};

/** 팩 티켓 1장 값. 중복 카드 분해로 얻는 더스트보다 비싸게 잡아 티켓이 무한히 늘지 않게 한다 */
export const PACK_TICKET_DUST_COST = 300;

function createInitialDecks(): Deck60[] {
	const now = new Date().toISOString();
	return [
		{
			id: 'deck-pocket-starter',
			name: '나의 20장 공식 배틀 덱',
			format: 'pocket20',
			cards: {},
			updatedAt: now
		}
	];
}

function createDefaultProgression(): TrainerProgressionState {
	return {
		level: 1,
		exp: 0,
		starterChosen: null,
		unlockedStarterPacks: [],
		claimedMilestones: [],
		battlesPlayed: 0,
		battlesWon: 0
	};
}

class CollectionStore {
	packCredits = $state(10);
	craftDust = $state(600);
	totalPacksOpened = $state(0);
	owned = $state<Record<string, OwnedCardEntry>>({});
	decks = $state<Deck60[]>(createInitialDecks());
	activeDeckId = $state('deck-pocket-starter');
	inspectedCard = $state<TcgCard | null>(null);
	inspectedContext = $state<'collection' | 'battle' | 'deck'>('collection');
	progression = $state<TrainerProgressionState>(createDefaultProgression());
	showStarterModal = $state(false);
	levelUpBanner = $state<string | null>(null);

	constructor() {
		if (browser) {
			this.hydrate();
		}
	}

	private hydrate() {
		try {
			const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
			if (!raw) {
				this.seedBasicEnergies();
				this.showStarterModal = true;
				return;
			}
			const parsed: PersistedState = JSON.parse(raw);
			this.packCredits = parsed.packCredits ?? 10;
			this.craftDust = parsed.craftDust ?? 600;
			this.totalPacksOpened = parsed.totalPacksOpened ?? 0;

			// Migrate any previously English-named cards & sync canonical rebalanced card stats
			const migratedOwned: Record<string, OwnedCardEntry> = {};
			for (const [id, entry] of Object.entries(parsed.owned ?? {})) {
				const canonical = getCanonicalRebalancedCard(id) ?? getTacticalCanonicalCard(id);
				migratedOwned[id] = {
					...entry,
					card: canonical
						? id.endsWith('__rev')
							? { ...canonical, id, rarity: entry.card.rarity, holo: entry.card.holo }
							: canonical
						: entry.card.cardSource === 'ko-pocket'
							? entry.card
							: localizeTcgCard(entry.card)
				};
			}
			this.owned = migratedOwned;

			const filteredDecks = (parsed.decks ?? [])
				.filter((d) => d.id !== 'deck-standard-starter' && !d.id.startsWith('deck-theme-'))
				.map((d) => ({
					...d,
					format: 'pocket20' as DeckFormat
				}));
			this.decks = filteredDecks.length ? filteredDecks : createInitialDecks();
			this.activeDeckId = this.decks.some((d) => d.id === parsed.activeDeckId)
				? parsed.activeDeckId
				: this.decks[0].id;
			this.progression = {
				...createDefaultProgression(),
				...(parsed.progression ?? {})
			};
			this.progression.level = computeLevelFromTotalExp(this.progression.exp).level;
			this.seedBasicEnergies();
			this.migrateStarterDecksToV2();
			if (!this.progression.starterChosen) {
				this.showStarterModal = true;
			}
		} catch {
			this.seedBasicEnergies();
			this.showStarterModal = true;
		}
	}

	private migrateStarterDecksToV2() {
		const packages = getStarterDeckPackages();
		const now = new Date().toISOString();
		if (this.totalPacksOpened === 0) {
			const legacyStarterHighIds = [
				'A1-230', 'A1-232', 'A1-227', 'A1-034', 'A1-035', 'A1-054', 'A1-055', 'A1-002', 'A1-003',
				'A1-044', 'A1-046', 'A1-079', 'A1-083', 'A1-024', 'A1-025', 'A1-026',
				'A1-219', 'A1-220', 'A1-221', 'P-A-007',
				'flip-vulpix', 'flip-psyduck', 'flip-bulbasaur'
			];
			for (const rid of legacyStarterHighIds) {
				delete this.owned[rid];
			}
		}
		for (const pkg of packages) {
			const deckId = `starter-rookie-${pkg.id}`;
			const existingIdx = this.decks.findIndex((d) => d.id === deckId);
			if (existingIdx < 0 && !this.progression.unlockedStarterPacks.includes(pkg.id)) continue;

			const nextCards: Record<string, number> = {};
			for (const item of pkg.entries) {
				nextCards[item.card.id] = (nextCards[item.card.id] ?? 0) + item.qty;
				if (!isBasicEnergyCard(item.card)) {
					const cur = this.owned[item.card.id];
					this.owned[item.card.id] = {
						card: item.card,
						count: Math.max(cur?.count ?? 0, item.qty),
						firstObtainedAt: cur?.firstObtainedAt ?? now
					};
				}
			}
			if (existingIdx >= 0) {
				this.decks[existingIdx] = {
					...this.decks[existingIdx],
					name: pkg.deckTitle,
					format: 'pocket20',
					cards: nextCards
				};
			}
		}
		this.persist();
	}

	private seedBasicEnergies() {
		for (const energy of getBasicEnergyPool()) {
			this.owned[energy.id] = {
				card: energy,
				count: Math.max(this.owned[energy.id]?.count ?? 0, 20),
				firstObtainedAt: this.owned[energy.id]?.firstObtainedAt ?? new Date().toISOString()
			};
		}
	}

	persist() {
		if (!browser) return;
		const payload: PersistedState = {
			packCredits: this.packCredits,
			craftDust: this.craftDust,
			totalPacksOpened: this.totalPacksOpened,
			owned: this.owned,
			decks: this.decks,
			activeDeckId: this.activeDeckId,
			progression: this.progression
		};
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
		} catch {
			// Quota safeguard
		}
	}

	get levelProgress() {
		return computeLevelFromTotalExp(this.progression.exp);
	}

	get trainerLevel(): number {
		return this.levelProgress.level;
	}

	get trainerTitle(): string {
		return getTrainerTitle(this.trainerLevel);
	}

	get highestUnlockedLeague() {
		return getHighestUnlockedLeague(this.trainerLevel);
	}

	dismissLevelBanner() {
		this.levelUpBanner = null;
	}

	openStarterLab() {
		this.showStarterModal = true;
	}

	closeStarterLab() {
		this.showStarterModal = false;
	}

	grantExp(amount: number, reasonLabel = ''): {
		leveledUp: boolean;
		prevLevel: number;
		newLevel: number;
		milestoneNotice?: string;
	} {
		const prevLevel = this.trainerLevel;
		this.progression.exp = Math.max(0, this.progression.exp + Math.floor(amount));
		const newLevel = computeLevelFromTotalExp(this.progression.exp).level;
		this.progression.level = newLevel;

		let milestoneNotice: string | undefined;
		if (newLevel > prevLevel) {
			const levelsGained = newLevel - prevLevel;
			this.packCredits += levelsGained;
			this.craftDust += levelsGained * 50;
			milestoneNotice = `🎉 트레이너 Lv.${newLevel} 달성! 팩 티켓 +${levelsGained}장 · 더스트 +${levelsGained * 50}✦ 획득!`;
			this.levelUpBanner = milestoneNotice;
		} else if (reasonLabel) {
			// Keep silent or lightweight
		}

		this.persist();
		return { leveledUp: newLevel > prevLevel, prevLevel, newLevel, milestoneNotice };
	}

	private grantCardBundle(entries: { card: TcgCard; qty: number }[]) {
		const now = new Date().toISOString();
		for (const item of entries) {
			if (isBasicEnergyCard(item.card)) continue;
			const existing = this.owned[item.card.id];
			if (existing) {
				existing.count += item.qty;
			} else {
				this.owned[item.card.id] = {
					card: item.card,
					count: item.qty,
					firstObtainedAt: now
				};
			}
		}
	}

	/**
	 * 오박사 연구소에서 관동 스타팅 3종(파이리·꼬부기·이상해씨) 20장 루키 덱 수령
	 */
	claimStarterDeck(archetypeId: StarterArchetypeId): Deck60 | null {
		const pkg = getStarterDeckPackages().find((p) => p.id === archetypeId);
		if (!pkg) return null;

		const isFirstTime = this.progression.starterChosen === null;
		this.progression.starterChosen = archetypeId;
		if (!this.progression.unlockedStarterPacks.includes(archetypeId)) {
			this.progression.unlockedStarterPacks.push(archetypeId);
			this.grantCardBundle(pkg.entries);
		}

		const now = new Date().toISOString();
		const deckCards: Record<string, number> = {};
		for (const item of pkg.entries) {
			deckCards[item.card.id] = (deckCards[item.card.id] ?? 0) + item.qty;
		}

		const deckId = `starter-rookie-${archetypeId}`;
		const starterDeck: Deck60 = {
			id: deckId,
			name: pkg.deckTitle,
			format: 'pocket20',
			archetypeSlug: archetypeId,
			cards: deckCards,
			updatedAt: now
		};

		const existingIdx = this.decks.findIndex((d) => d.id === deckId);
		if (existingIdx >= 0) {
			this.decks[existingIdx] = starterDeck;
		} else {
			this.decks = [starterDeck, ...this.decks];
		}
		this.activeDeckId = deckId;
		this.showStarterModal = false;

		if (isFirstTime) {
			this.packCredits += 3;
			this.grantExp(40, '오박사 스타터 선택');
			this.levelUpBanner = `${pkg.emoji} 오박사 선물: '${pkg.deckTitle}'과 정착 보너스 팩 티켓 +3장이 지급되었습니다!`;
		}
		this.persist();
		return starterDeck;
	}



	/**
	 * 배틀 종료 시 EXP 정산
	 */
	recordBattleOutcome(leagueId: BattleLeagueId, didWin: boolean): {
		gainedExp: number;
		leveledUp: boolean;
		newLevel: number;
		milestoneNotice?: string;
	} {
		const cfg = LEAGUE_CONFIGS[leagueId];
		const gainedExp = didWin ? cfg.winExp : cfg.lossExp;
		this.progression.battlesPlayed += 1;
		if (didWin) this.progression.battlesWon += 1;
		const res = this.grantExp(gainedExp, didWin ? '배틀 승리' : '배틀 완주');
		return {
			gainedExp,
			leveledUp: res.leveledUp,
			newLevel: res.newLevel,
			milestoneNotice: res.milestoneNotice
		};
	}


	/**
	 * 활성 덱이 목표 리그 포맷과 호환되어 실제 배틀에 투입 가능한 경우 카드 배열로 실체화
	 */
	getPlayableCardsForLeague(leagueId: BattleLeagueId): {
		ready: boolean;
		deckName: string;
		cards: TcgCard[];
		reason?: string;
	} {
		const cfg = LEAGUE_CONFIGS[leagueId];
		// 우선 현재 선택 덱 확인 -> 아니면 해당 포맷의 완성된 다른 보유 덱 탐색
		const candidates = [
			this.activeDeck,
			...this.decks.filter((d) => d.id !== this.activeDeck?.id)
		].filter((d): d is Deck60 => Boolean(d) && d.format === cfg.format);

		const lookup = new Map<string, TcgCard>();
		for (const entry of Object.values(this.owned)) {
			lookup.set(entry.card.id, entry.card);
		}

		for (const cand of candidates) {
			const val = validateDeckByFormat(cand, lookup, cfg.format);
			if (val.valid) {
				const list: TcgCard[] = [];
				let seq = 0;
				for (const [cid, qty] of Object.entries(cand.cards)) {
					const baseCard = lookup.get(cid);
					if (!baseCard || qty <= 0) continue;
					for (let i = 0; i < qty; i += 1) {
						seq += 1;
						list.push({ ...baseCard, id: `${baseCard.id}#u${seq}` });
					}
				}
				return { ready: true, deckName: cand.name, cards: list };
			}
		}

		return {
			ready: false,
			deckName: this.activeDeck?.name ?? '미완성 덱',
			cards: [],
			reason: `보유 덱 중 완성된 ${cfg.deckSize}장 덱이 없습니다.`
		};
	}

	get ownedCardList(): OwnedCardEntry[] {
		return Object.values(this.owned).sort((a, b) => {
			if (b.card.holo.tier !== a.card.holo.tier) {
				return b.card.holo.tier - a.card.holo.tier;
			}
			return a.card.name.localeCompare(b.card.name, 'ko');
		});
	}

	get uniqueOwnedCount(): number {
		return Object.keys(this.owned).filter((id) => !id.startsWith('basic-energy-')).length;
	}

	get totalOwnedCopies(): number {
		return Object.values(this.owned)
			.filter((e) => !e.card.id.startsWith('basic-energy-'))
			.reduce((sum, e) => sum + e.count, 0);
	}

	get ownedIdSet(): Set<string> {
		return new Set(Object.keys(this.owned));
	}

	get activeDeck(): Deck60 {
		return this.decks.find((d) => d.id === this.activeDeckId) ?? this.decks[0];
	}

	get activeDeckFormat(): DeckFormat {
		return this.activeDeck?.format ?? 'pocket20';
	}

	get activeDeckValidation() {
		const lookup = new Map<string, TcgCard>();
		for (const entry of Object.values(this.owned)) {
			lookup.set(entry.card.id, entry.card);
		}
		return validateDeckByFormat(this.activeDeck, lookup, this.activeDeckFormat);
	}

	selectDeck(deckId: string) {
		if (this.decks.some((d) => d.id === deckId)) {
			this.activeDeckId = deckId;
			this.persist();
		}
	}

	setActiveDeckFormat(format: DeckFormat) {
		const deck = this.activeDeck;
		if (!deck) return;
		deck.format = format;
		deck.updatedAt = new Date().toISOString();
		this.persist();
	}

	createNewDeck(name: string, format: DeckFormat = 'pocket20'): Deck60 {
		const created: Deck60 = {
			id: `deck-${Date.now()}`,
			name: name.trim() || '새 20장 배틀 덱',
			format,
			cards: {},
			updatedAt: new Date().toISOString()
		};
		this.decks = [created, ...this.decks];
		this.activeDeckId = created.id;
		this.persist();
		return created;
	}

	renameActiveDeck(newName: string) {
		const trimmed = newName.trim();
		if (!trimmed) return;
		this.activeDeck.name = trimmed;
		this.activeDeck.updatedAt = new Date().toISOString();
		this.persist();
	}

	deleteDeck(deckId: string): boolean {
		if (this.decks.length <= 1) return false;
		const next = this.decks.filter((d) => d.id !== deckId);
		if (next.length === this.decks.length) return false;
		this.decks = next;
		if (this.activeDeckId === deckId) {
			this.activeDeckId = this.decks[0].id;
		}
		this.persist();
		return true;
	}

	/**
	 * pokemontcgpocket.app의 20장 대회 추천 덱을 바인더에 자동 지급하고 즉시 활성 덱으로 장착!
	 */
	importMetaDeck(detail: MetaDeckDetail): Deck60 {
		const now = new Date().toISOString();
		const deckCards: Record<string, number> = {};

		for (const entry of detail.cards) {
			const copies = Math.max(1, Math.min(2, entry.copies));
			deckCards[entry.card.id] = (deckCards[entry.card.id] ?? 0) + copies;

			const existing = this.owned[entry.card.id];
			if (existing) {
				existing.count = Math.max(existing.count, copies);
			} else {
				this.owned[entry.card.id] = {
					card: entry.card,
					count: copies,
					firstObtainedAt: now
				};
			}
		}

		const deckId = `meta-${detail.slug}`;
		const existingIdx = this.decks.findIndex((d) => d.id === deckId);
		const importedDeck: Deck60 = {
			id: deckId,
			name: `[대회덱] ${detail.nameKo}`,
			format: 'pocket20',
			archetypeSlug: detail.slug,
			cards: deckCards,
			updatedAt: now
		};

		if (existingIdx >= 0) {
			this.decks[existingIdx] = importedDeck;
		} else {
			this.decks = [importedDeck, ...this.decks];
		}

		this.activeDeckId = deckId;
		this.persist();
		return importedDeck;
	}

	enrichCardDetail(enriched: TcgCard) {
		if (this.owned[enriched.id]) {
			this.owned[enriched.id].card = enriched;
			this.persist();
		}
		if (this.inspectedCard && this.inspectedCard.id.split('#')[0] === enriched.id) {
			const prev = this.inspectedCard as TcgCard & { tactical?: unknown };
			this.inspectedCard = {
				...enriched,
				id: prev.id,
				...(prev.tactical ? { tactical: prev.tactical } : {})
			} as TcgCard;
		}
	}

	claimFreePacks(amount = 5) {
		this.packCredits += amount;
		this.persist();
	}

	/** 더스트로 팩 티켓 1장을 산다. 더스트가 모자라면 false */
	buyPackTicket(): boolean {
		if (this.craftDust < PACK_TICKET_DUST_COST) return false;
		this.craftDust -= PACK_TICKET_DUST_COST;
		this.packCredits += 1;
		this.persist();
		return true;
	}

	consumePackAndRegister(pack: OpenedPack): boolean {
		if (this.packCredits < 1) return false;
		if (isSetLocked(pack.set.id)) return false;
		this.packCredits -= 1;
		this.totalPacksOpened += 1;

		const now = new Date().toISOString();
		let newDiscoveries = 0;
		for (const pull of pack.pulls) {
			const existing = this.owned[pull.card.id];
			if (existing) {
				existing.count += 1;
			} else {
				newDiscoveries += 1;
				this.owned[pull.card.id] = {
					card: pull.card,
					count: 1,
					firstObtainedAt: now
				};
			}
		}
		// 팩 개봉 기본 +35 EXP + 신규 도감 등록당 +8 EXP (최대 +115 EXP/팩)
		this.grantExp(35 + newDiscoveries * 8, '부스터 팩 개봉');
		this.persist();
		return true;
	}

	getDisenchantValue(card: TcgCard): number {
		return DISENCHANT_VALUE_BY_TIER[card.holo.tier] ?? 20;
	}

	disenchantExtras(): number {
		let gained = 0;
		for (const [id, entry] of Object.entries(this.owned)) {
			if (id.startsWith('basic-energy-')) continue;
			if (entry.count > 4) {
				const extra = entry.count - 4;
				gained += extra * this.getDisenchantValue(entry.card);
				entry.count = 4;
			}
		}
		if (gained > 0) {
			this.craftDust += gained;
			this.persist();
		}
		return gained;
	}

	addCardToDeck(card: TcgCard): { ok: boolean; reason?: string } {
		const ownedQty = this.owned[card.id]?.count ?? 0;
		const deck = this.activeDeck;
		const format = deck.format ?? 'pocket20';
		const spec = getDeckFormatSpec(format);
		const targetTotal = spec.targetSize;
		const maxSameName = spec.maxCopiesPerName;

		const currentQty = deck.cards[card.id] ?? 0;
		const isBasicEnergy = isBasicEnergyCard(card);

		if (!isBasicEnergy && currentQty >= ownedQty) {
			return { ok: false, reason: '보유한 카드 수량을 초과했습니다.' };
		}
		const total = Object.values(deck.cards).reduce((s, n) => s + n, 0);
		if (total >= targetTotal) {
			return { ok: false, reason: `이미 ${targetTotal}장이 모두 채워졌습니다.` };
		}
		if (isUltraAceTrapCard(card)) {
			let ultraInDeck = 0;
			for (const [cid, q] of Object.entries(deck.cards)) {
				if (q <= 0) continue;
				const c = this.owned[cid]?.card ?? (cid === card.id ? card : undefined);
				if (c && isUltraAceTrapCard(c)) {
					ultraInDeck += q;
				}
			}
			if (ultraInDeck >= 1) {
				return {
					ok: false,
					reason: 'ACE 울트라 함정 카드는 덱 전체에 최대 1장만 넣을 수 있습니다.'
				};
			}
		}
		if (!isBasicEnergy) {
			let sameNameTotal = 0;
			for (const [cid, q] of Object.entries(deck.cards)) {
				const c = this.owned[cid]?.card;
				if (c && c.name === card.name) sameNameTotal += q;
			}
			if (sameNameTotal >= maxSameName) {
				return {
					ok: false,
					reason: `동일 이름 카드(${card.name})는 현재 덱 규격에서 최대 ${maxSameName}장까지만 가능합니다.`
				};
			}
		}
		deck.cards[card.id] = currentQty + 1;
		deck.updatedAt = new Date().toISOString();
		this.persist();
		return { ok: true };
	}

	removeCardFromDeck(cardId: string) {
		const deck = this.activeDeck;
		const current = deck.cards[cardId] ?? 0;
		if (current <= 1) {
			delete deck.cards[cardId];
		} else {
			deck.cards[cardId] = current - 1;
		}
		deck.updatedAt = new Date().toISOString();
		this.persist();
	}

	clearActiveDeck() {
		this.activeDeck.cards = {};
		this.activeDeck.updatedAt = new Date().toISOString();
		this.persist();
	}

	inspect(card: TcgCard | null, context: 'collection' | 'battle' | 'deck' = 'collection') {
		this.inspectedCard = card;
		if (card) {
			this.inspectedContext = context;
		}
	}
}

export const collectionStore = new CollectionStore();
```

#### F-13. 클라이언트 카탈로그 서비스 (`src/lib/services/tcg-catalog.ts`)
```ts
import {
	normalizeApiCard,
	type PokeHoloCuratedMeta,
	type RawTcgApiCard
} from '#lib/domain/holo-mapper';
import type {
	MetaDeckDetail,
	MetaDeckSummary,
	PokemonDeckSpeciesItem,
	PokemonSpeciesDecksDetail,
	TcgCard,
	TcgSet
} from '#lib/domain/types';
import { EMBEDDED_SETS, loadEmbeddedSetCards } from '#lib/domain/embedded-sets';

const TCG_DATA_CDN = 'https://cdn.jsdelivr.net/gh/PokemonTCG/pokemon-tcg-data@master';

/** 팩 화면 위쪽 바로가기에 보이는 확장팩 */
export const FEATURED_KO_SET_IDS = EMBEDDED_SETS.map((s) => s.id);

/** 글로벌 확장팩 추천 ID (전용 Poké-Holo 텍스처 수록) */
export const FEATURED_GLOBAL_SET_IDS = [
	'swsh12pt5', // 왕관의 제니스 (Crown Zenith)
	'sv3pt5', // 포켓몬 카드 151
	'swsh9', // 스타버스 (Brilliant Stars)
	'pgo', // Pokémon GO
	'swsh7', // 창공스트림/마천퍼펙트 (Evolving Skies)
	'base1' // 오리지널 기본팩 (1999 Base Set)
];

const GLOBAL_SET_KO_NAMES: Record<string, string> = {
	swsh12pt5: '왕관의 제니스 (Crown Zenith)',
	sv3pt5: '포켓몬 카드 151 (SV 151)',
	swsh9: '스타버스 (Brilliant Stars)',
	swsh10: '타임게이저·스페이스저글러 (Astral Radiance)',
	swsh11: '로스트어비스 (Lost Origin)',
	swsh12: '패러다임트리거 (Silver Tempest)',
	pgo: '포켓몬 GO (Pokémon GO)',
	swsh7: '이브이즈 히어로즈·창공 (Evolving Skies)',
	swsh8: '퓨전아츠 (Fusion Strike)',
	swsh45: '샤이니스타V (Shining Fates)',
	cel25: '25주년 애니버서리 (Celebrations)',
	sv1: '스칼렛·바이올렛 ex',
	sv2: '클레이버스트·스노해저드 (Paldea Evolved)',
	sv3: '흑염의 지배자 (Obsidian Flames)',
	sv4: '고대의 포효·미래의 일섬 (Paradox Rift)',
	sv4pt5: '샤이니트레저 ex (Paldean Fates)',
	base1: '1999 오리지널 제1탄 확장팩 (Base Set)',
	base2: '정글 (Jungle)',
	base3: '화석의 비밀 (Fossil)'
};

const COMPANION_GALLERY_SETS: Record<string, string> = {
	swsh9: 'swsh9tg',
	swsh10: 'swsh10tg',
	swsh11: 'swsh11tg',
	swsh12: 'swsh12tg',
	swsh12pt5: 'swsh12pt5gg',
	swsh45: 'swsh45sv'
};

let cachedKoSets: TcgSet[] | null = null;
let cachedGlobalSets: TcgSet[] | null = null;
const cachedSetCards = new Map<string, TcgCard[]>();
const cachedCardDetail = new Map<string, TcgCard>();
let cachedPokeHoloShowcase: TcgCard[] | null = null;
let cachedCuratedMap: Map<string, PokeHoloCuratedMeta> | null = null;

let cachedDeckHub: {
	species: PokemonDeckSpeciesItem[];
	topMetaDecks: MetaDeckSummary[];
	periodLabel: string;
} | null = null;
const cachedSpeciesDecks = new Map<string, PokemonSpeciesDecksDetail>();
const cachedMetaDeckDetails = new Map<string, MetaDeckDetail>();

export async function fetchKoreanExpansions(): Promise<TcgSet[]> {
	if (cachedKoSets) return cachedKoSets;
	try {
		const res = await fetch('/api/ko/sets');
		if (!res.ok) throw new Error(String(res.status));
		const json: { data: TcgSet[] } = await res.json();
		if (!json.data?.length) throw new Error('empty');
		cachedKoSets = json.data;
	} catch {
		// 카드 사이트에 연결되지 않으면 게임에 들어 있는 확장팩으로 진행
		cachedKoSets = EMBEDDED_SETS;
	}
	return cachedKoSets;
}

export async function fetchGlobalExpansions(): Promise<TcgSet[]> {
	if (cachedGlobalSets) return cachedGlobalSets;
	const res = await fetch(`${TCG_DATA_CDN}/sets/en.json`);
	if (!res.ok) {
		throw new Error(`글로벌 확장팩 목록을 불러오지 못했습니다 (${res.status})`);
	}
	const rawSets: TcgSet[] = await res.json();
	const filtered = rawSets
		.filter((s) => !s.id.endsWith('tg') && !s.id.endsWith('gg'))
		.map((s) => ({
			...s,
			englishName: s.name,
			name: GLOBAL_SET_KO_NAMES[s.id] ?? s.name,
			source: 'global-tcg' as const
		}))
		.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));

	cachedGlobalSets = filtered;
	return filtered;
}

export async function fetchAllExpansions(options?: { includeGlobal?: boolean }): Promise<TcgSet[]> {
	if (!options?.includeGlobal) {
		return fetchKoreanExpansions().catch(() => [] as TcgSet[]);
	}
	const [koSets, globalSets] = await Promise.all([
		fetchKoreanExpansions().catch(() => [] as TcgSet[]),
		fetchGlobalExpansions().catch(() => [] as TcgSet[])
	]);
	return [...koSets, ...globalSets];
}

export async function fetchCuratedMap(): Promise<Map<string, PokeHoloCuratedMeta>> {
	if (cachedCuratedMap) return cachedCuratedMap;
	const map = new Map<string, PokeHoloCuratedMeta>();
	try {
		const res = await fetch('/api/poke-holo-showcase');
		if (res.ok) {
			const data: { rawMeta: PokeHoloCuratedMeta[]; cards: TcgCard[] } = await res.json();
			for (const m of data.rawMeta) {
				map.set(m.id, m);
			}
			cachedPokeHoloShowcase = data.cards;
		}
	} catch {
		// Safe fallback if offline
	}
	cachedCuratedMap = map;
	return map;
}

export async function fetchPokeHoloShowcaseCards(): Promise<TcgCard[]> {
	if (cachedPokeHoloShowcase) return cachedPokeHoloShowcase;
	await fetchCuratedMap();
	return cachedPokeHoloShowcase ?? [];
}

export async function fetchSetCards(set: TcgSet): Promise<TcgCard[]> {
	const cacheKey = `${set.source ?? 'ko'}:${set.id}`;
	const existing = cachedSetCards.get(cacheKey);
	if (existing) return existing;

	const embedded = await loadEmbeddedSetCards(set.id);
	if (embedded) {
		cachedSetCards.set(cacheKey, embedded);
		return embedded;
	}

	if (set.source === 'ko-pocket') {
		const res = await fetch(`/api/ko/sets/${encodeURIComponent(set.id)}`);
		if (!res.ok) {
			throw new Error(`'${set.name}' 한글 카드 목록을 불러오지 못했습니다.`);
		}
		const json: { data: TcgCard[] } = await res.json();
		const cards = json.data ?? [];
		cachedSetCards.set(cacheKey, cards);
		return cards;
	}

	const curatedMap = await fetchCuratedMap();

	const mainPromise = fetch(`${TCG_DATA_CDN}/cards/en/${set.id}.json`).then((r) =>
		r.ok ? (r.json() as Promise<RawTcgApiCard[]>) : []
	);

	const companionId = COMPANION_GALLERY_SETS[set.id];
	const companionPromise = companionId
		? fetch(`${TCG_DATA_CDN}/cards/en/${companionId}.json`).then((r) =>
				r.ok ? (r.json() as Promise<RawTcgApiCard[]>) : []
			)
		: Promise.resolve([]);

	const [mainRaw, companionRaw] = await Promise.all([mainPromise, companionPromise]);

	const normalizedMain = mainRaw.map((raw) =>
		normalizeApiCard(raw, set.id, set.name, {
			curatedOverride: curatedMap.get(raw.id)
		})
	);

	const normalizedCompanion = companionRaw.map((raw) =>
		normalizeApiCard(raw, companionId, `${set.name} 갤러리`, {
			curatedOverride: curatedMap.get(raw.id)
		})
	);

	const combined = [...normalizedMain, ...normalizedCompanion];
	cachedSetCards.set(cacheKey, combined);
	return combined;
}

export async function fetchKoreanCardDetail(cardId: string): Promise<TcgCard | null> {
	const cleanId = cardId.replace(/__rev$/, '');
	const hit = cachedCardDetail.get(cleanId);
	if (hit) return hit;

	try {
		const res = await fetch(`/api/ko/card/${encodeURIComponent(cleanId)}`);
		if (!res.ok) return null;
		const json: { data: TcgCard } = await res.json();
		if (json.data) {
			cachedCardDetail.set(cleanId, json.data);
			return json.data;
		}
		return null;
	} catch {
		return null;
	}
}

export async function fetchKoreanDeckHub() {
	if (cachedDeckHub) return cachedDeckHub;
	const res = await fetch('/api/ko/decks');
	if (!res.ok) {
		throw new Error('포켓몬별 한국어 추천 덱 목록을 불러오지 못했습니다.');
	}
	const json: {
		data: {
			species: PokemonDeckSpeciesItem[];
			topMetaDecks: MetaDeckSummary[];
			periodLabel: string;
		};
	} = await res.json();
	cachedDeckHub = json.data;
	return cachedDeckHub;
}

export async function fetchKoreanPokemonDecks(
	speciesSlug: string
): Promise<PokemonSpeciesDecksDetail> {
	const hit = cachedSpeciesDecks.get(speciesSlug);
	if (hit) return hit;

	const res = await fetch(`/api/ko/decks?pokemon=${encodeURIComponent(speciesSlug)}`);
	if (!res.ok) {
		throw new Error('포켓몬 세부 덱 구성을 불러오지 못했습니다.');
	}
	const json: { data: PokemonSpeciesDecksDetail } = await res.json();
	cachedSpeciesDecks.set(speciesSlug, json.data);
	return json.data;
}

export async function fetchKoreanMetaDeckDetail(deckSlug: string): Promise<MetaDeckDetail> {
	const hit = cachedMetaDeckDetails.get(deckSlug);
	if (hit) return hit;

	const res = await fetch(`/api/ko/decks?slug=${encodeURIComponent(deckSlug)}`);
	if (!res.ok) {
		throw new Error('대회 덱 카드 레시피를 불러오지 못했습니다.');
	}
	const json: { data: MetaDeckDetail } = await res.json();
	cachedMetaDeckDetails.set(deckSlug, json.data);
	return json.data;
}
```

#### F-14. 한국어 카드 서버 파서 (`src/lib/server/tcgp-ko-provider.ts`)
```ts
import { getBoostersForSet, getPrimaryPackImage } from '#lib/domain/booster-pack-catalog';
import { buildHoloProfile } from '#lib/domain/holo-mapper';
import { normalizeEnergyType } from '#lib/domain/ko-translator';
import { getCanonicalRebalancedCard } from '#lib/domain/leveling-system';
import type {
	CardSupertype,
	MetaDeckCardEntry,
	MetaDeckDetail,
	MetaDeckMatchup,
	MetaDeckSummary,
	PokemonDeckSpeciesItem,
	PokemonSpeciesDecksDetail,
	TcgCard,
	TcgSet
} from '#lib/domain/types';
import { runIsolatedTsrScripts } from './isolated-tsr-runner';

const BASE_SITE = 'https://pokemontcgpocket.app';
const GAME_CDN = 'https://game.pokemontcgpocket.app';

const CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes

interface CacheRecord<T> {
	expiresAt: number;
	data: T;
}

const loaderCache = new Map<string, CacheRecord<Record<string, any>>>();
let cachedKoSets: TcgSet[] | null = null;
const cachedKoSetCards = new Map<string, TcgCard[]>();
const cachedKoCardDetails = new Map<string, TcgCard>();

export function resolveKoCardImages(rawImage: string): { small: string; large: string } {
	if (!rawImage) {
		return { small: '/card-back.svg', large: '/card-back.svg' };
	}
	const cleaned = rawImage
		.trim()
		.replace(/^https?:\/\/game\.pokemontcgpocket\.app\//, '')
		.replace(/^\//, '')
		.replace(/\/(low|high)\.webp$/i, '');

	return {
		small: `${GAME_CDN}/${cleaned}/low.webp`,
		large: `${GAME_CDN}/${cleaned}/high.webp`
	};
}

async function fetchTsrLoader(pathOrUrl: string): Promise<Record<string, any>> {
	const fullUrl = `${BASE_SITE}${pathOrUrl}`;
	const now = Date.now();
	const hit = loaderCache.get(fullUrl);
	if (hit && hit.expiresAt > now) {
		return hit.data;
	}

	const res = await fetch(fullUrl, {
		headers: {
			'User-Agent':
				'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
			'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8'
		}
	});
	if (!res.ok) {
		throw new Error(`한국어 카드 데이터 응답 오류 (${res.status}): ${pathOrUrl}`);
	}

	const html = await res.text();
	const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)]
		.map((m) => m[1])
		.filter((s) => s.includes('$_TSR'));

	if (scripts.length === 0) {
		throw new Error(`데이터 스트림을 찾을 수 없습니다: ${pathOrUrl}`);
	}

	const loaderData = await runIsolatedTsrScripts(scripts);
	if (!loaderData) {
		throw new Error(`라우터 매치 데이터를 파싱할 수 없습니다: ${pathOrUrl}`);
	}

	loaderCache.set(fullUrl, {
		expiresAt: now + CACHE_TTL_MS,
		data: loaderData
	});
	return loaderData;
}

function inferSeriesLabel(setId: string): string {
	if (setId.startsWith('C')) return 'C 시리즈 (듀얼·메가)';
	if (setId.startsWith('B')) return 'B 시리즈 (메가진화)';
	if (setId.startsWith('A')) return 'A 시리즈 (포켓 오리지널)';
	if (setId.startsWith('P-') || setId.startsWith('SP')) return '스페셜 · 프로모';
	return '포켓몬 카드 포켓 (한글판)';
}

export async function getKoreanPocketSets(): Promise<TcgSet[]> {
	if (cachedKoSets) return cachedKoSets;

	const loader = await fetchTsrLoader('/ko/card?set=B1a');
	const rawSets: Array<{
		value: string;
		label: string;
		count: number;
		releaseDate: string;
	}> = loader?.options?.sets ?? [];

	const mapped: TcgSet[] = rawSets.map((s) => ({
		id: s.value,
		name: s.label,
		source: 'ko-pocket',
		series: inferSeriesLabel(s.value),
		printedTotal: s.count,
		total: s.count,
		releaseDate: (s.releaseDate || '2026-01-01').replace(/-/g, '/'),
		packImage: getPrimaryPackImage(s.value, s.label),
		boosters: getBoostersForSet(s.value, s.label),
		images: {
			symbol: `${GAME_CDN}/ko/tcgp/${s.value}/logo.webp`,
			logo: `${GAME_CDN}/ko/tcgp/${s.value}/logo.webp`
		}
	}));

	cachedKoSets = mapped;
	return mapped;
}

function mapCatalogItemToTcgCard(item: Record<string, any>, fallbackSetName?: string): TcgCard {
	const setId: string = item.set?.id || String(item.id || '').split('-')[0] || 'A1';
	const setName: string = item.set?.name || fallbackSetName || setId;
	const catVal: string = item.category?.value || 'Pokemon';
	const supertype: CardSupertype =
		catVal === 'Trainer' ? 'Trainer' : catVal === 'Energy' ? 'Energy' : 'Pokémon';

	const subtypes: string[] = [];
	if (item.stage?.label) subtypes.push(item.stage.label);
	else if (item.stage?.value) subtypes.push(item.stage.value);
	if (item.trainerType?.label) subtypes.push(item.trainerType.label);
	if (item.suffix?.label) subtypes.push(item.suffix.label);
	if (String(item.name || '').includes('메가')) subtypes.push('Mega');

	const types: string[] = Array.isArray(item.types)
		? item.types.map((t: any) => normalizeEnergyType(typeof t === 'string' ? t : t.value || t.label))
		: [];

	const rarityLabel: string = item.rarity?.label || item.rarity?.value || '♦1';
	const rarityValue: string = item.rarity?.value || rarityLabel;
	const images = resolveKoCardImages(item.image);
	const localNum = String(item.localId || String(item.id || '').split('-').pop() || '001');

	const holo = buildHoloProfile(
		{
			id: item.id,
			name: item.name,
			supertype,
			subtypes,
			number: localNum,
			rarity: rarityValue,
			images
		},
		setId
	);

	const canonical = getCanonicalRebalancedCard(item.id);
	if (canonical) {
		return canonical;
	}

	const existingDetail = cachedKoCardDetails.get(item.id);
	if (existingDetail) {
		return existingDetail;
	}

	const isItemCard =
		supertype === 'Trainer' && subtypes.some((s) => s === '아이템' || s === 'Item');

	return {
		id: item.id,
		setId,
		setName,
		name: item.name,
		cardSource: 'ko-pocket',
		detailsLoaded: false,
		number: localNum,
		supertype,
		subtypes: subtypes.length ? subtypes : supertype === 'Pokémon' ? ['기본'] : [],
		hp: typeof item.hp === 'number' ? item.hp : undefined,
		types,
		rules: isItemCard ? ['아이템은 자신의 차례에 몇 장이라도 사용할 수 있다.'] : undefined,
		convertedRetreatCost: typeof item.retreat === 'number' ? item.retreat : undefined,
		rarity: rarityLabel,
		artist: item.illustrator,
		images,
		holo
	};
}

export async function getKoreanPocketSetCards(setId: string): Promise<TcgCard[]> {
	const existing = cachedKoSetCards.get(setId);
	if (existing) return existing;

	const firstLoader = await fetchTsrLoader(`/ko/card?set=${encodeURIComponent(setId)}&page=1`);
	const firstItems: Record<string, any>[] = firstLoader?.result?.items ?? [];
	const totalPages: number = Math.min(firstLoader?.result?.pagination?.totalPages ?? 1, 15);

	const remainingPromises: Promise<Record<string, any>[]>[] = [];
	for (let page = 2; page <= totalPages; page++) {
		remainingPromises.push(
			fetchTsrLoader(`/ko/card?set=${encodeURIComponent(setId)}&page=${page}`)
				.then((l) => (l?.result?.items ?? []) as Record<string, any>[])
				.catch(() => [])
		);
	}

	const restPages = await Promise.all(remainingPromises);
	const allItems = [firstItems, ...restPages].flat();

	const cards = allItems.map((item) => mapCatalogItemToTcgCard(item));
	cachedKoSetCards.set(setId, cards);
	return cards;
}

function cleanEffectSymbols(text?: string): string | undefined {
	if (!text) return undefined;
	return text
		.replace(/\{R\}/g, '[불꽃]')
		.replace(/\{W\}/g, '[물]')
		.replace(/\{G\}/g, '[풀]')
		.replace(/\{L\}/g, '[번개]')
		.replace(/\{P\}/g, '[초]')
		.replace(/\{F\}/g, '[격투]')
		.replace(/\{D\}/g, '[악]')
		.replace(/\{M\}/g, '[강철]')
		.replace(/\{C\}/g, '[무색]');
}

export async function getKoreanCardFullDetail(cardId: string): Promise<TcgCard | null> {
	const cleanId = cardId.replace(/__rev$/, '');
	const canonical = getCanonicalRebalancedCard(cleanId);
	if (canonical) return canonical;

	const cached = cachedKoCardDetails.get(cleanId);
	if (cached) return cached;

	const splitIdx = cleanId.lastIndexOf('-');
	if (splitIdx <= 0) return null;
	const reqSetId = cleanId.slice(0, splitIdx);
	const reqLocalNum = cleanId.slice(splitIdx + 1);

	try {
		const loader = await fetchTsrLoader(
			`/ko/card/${encodeURIComponent(reqLocalNum)}?set=${encodeURIComponent(reqSetId)}`
		);
		const raw = loader?.card;
		if (!raw || (raw.id && raw.id !== cleanId)) return null;

		const setId: string = raw.set?.id || cleanId.split('-')[0] || 'A1';
		const setName: string = raw.set?.name || setId;
		const supertype: CardSupertype =
			raw.category === 'Trainer' ? 'Trainer' : raw.category === 'Energy' ? 'Energy' : 'Pokémon';

		const subtypes: string[] = [];
		if (raw.stage) subtypes.push(raw.stage);
		if (raw.trainerType) subtypes.push(raw.trainerType);
		if (raw.suffix) subtypes.push(raw.suffix);
		if (String(raw.name || '').includes('메가')) subtypes.push('Mega');

		const images = resolveKoCardImages(raw.image);
		const localNum = String(raw.localId || cleanId.split('-').pop() || '001');
		const rarityLabel = String(raw.rarity || '♦1');

		const holo = buildHoloProfile(
			{
				id: raw.id || cleanId,
				name: raw.name,
				supertype,
				subtypes,
				number: localNum,
				rarity: rarityLabel,
				images
			},
			setId
		);

		const isItemCard =
			supertype === 'Trainer' && subtypes.some((s) => s === '아이템' || s === 'Item');

		const enriched: TcgCard = {
			id: raw.id || cleanId,
			setId,
			setName,
			name: raw.name,
			cardSource: 'ko-pocket',
			detailsLoaded: true,
			trainerEffect: cleanEffectSymbols(raw.effect),
			rules: isItemCard ? ['아이템은 자신의 차례에 몇 장이라도 사용할 수 있다.'] : undefined,
			number: localNum,
			supertype,
			subtypes: subtypes.length ? subtypes : supertype === 'Pokémon' ? ['기본'] : [],
			hp: typeof raw.hp === 'number' ? raw.hp : undefined,
			types: Array.isArray(raw.types) ? raw.types.map((t: string) => normalizeEnergyType(t)) : [],
			evolvesFrom: raw.evolveFrom,
			abilities: Array.isArray(raw.abilities)
				? raw.abilities.map((ab: any) => ({
						name: ab.name,
						type: ab.type || '특성',
						text: cleanEffectSymbols(ab.effect || ab.text) || ''
					}))
				: undefined,
			attacks: Array.isArray(raw.attacks)
				? raw.attacks.map((atk: any) => ({
						name: atk.name,
						cost: Array.isArray(atk.cost)
							? atk.cost.map((c: string) => normalizeEnergyType(c))
							: [],
						convertedEnergyCost: Array.isArray(atk.cost) ? atk.cost.length : 0,
						damage: atk.damage != null ? String(atk.damage) : '',
						text: cleanEffectSymbols(atk.effect || atk.text)
					}))
				: undefined,
			weaknesses: Array.isArray(raw.weaknesses)
				? raw.weaknesses.map((w: any) => ({
						type: normalizeEnergyType(w.type),
						value: String(w.value || '+20')
					}))
				: undefined,
			convertedRetreatCost: typeof raw.retreat === 'number' ? raw.retreat : undefined,
			rarity: rarityLabel,
			artist: raw.illustrator,
			flavorText: raw.description,
			images,
			holo
		};

		cachedKoCardDetails.set(cleanId, enriched);
		return enriched;
	} catch {
		return null;
	}
}

export async function getKoreanDeckHub(): Promise<{
	species: PokemonDeckSpeciesItem[];
	topMetaDecks: MetaDeckSummary[];
	periodLabel: string;
}> {
	const [p1, p2, metaHub] = await Promise.all([
		fetchTsrLoader('/ko/deck/pokemon'),
		fetchTsrLoader('/ko/deck/pokemon?page=2').catch(() => null),
		fetchTsrLoader('/ko/deck').catch(() => null)
	]);

	const rawSpecies = [...(p1?.items ?? []), ...(p2?.items ?? [])];
	const seenSlugs = new Set<string>();
	const species: PokemonDeckSpeciesItem[] = [];

	for (const item of rawSpecies) {
		if (!item?.slug || seenSlugs.has(item.slug)) continue;
		seenSlugs.add(item.slug);
		species.push({
			slug: item.slug,
			name: item.name,
			themeCardId: item.theme,
			builds: item.builds ?? 0,
			totalBuilds: item.totalBuilds ?? item.builds ?? 0,
			lists: item.lists ?? 0,
			examples: Array.isArray(item.examples) ? item.examples : [],
			image:
				item.image || resolveKoCardImages(`ko/tcgp/${String(item.theme).replace('-', '/')}`).large,
			historical: Boolean(item.historical)
		});
	}

	const topMetaDecks: MetaDeckSummary[] = (metaHub?.decks ?? []).slice(0, 24).map((d: any) => {
		const previewCards = Array.isArray(d.cards) ? d.cards.slice(0, 3) : [];
		return {
			id: d.id,
			slug: d.id,
			nameKo: d.localizedNames?.ko || d.name,
			nameEn: d.localizedNames?.en || d.name,
			deckCount: d.deckCount ?? 0,
			metaShare: d.metaShare ?? 0,
			winRate: d.record?.winRate ?? 0,
			games: d.record?.games ?? 0,
			bestPlacement: d.bestPlacement,
			tournamentCount: d.tournamentCount,
			previewImages: previewCards.map((c: any) => {
				const rawImg = c.image || `ko/tcgp/${c.set}/${String(c.number).padStart(3, '0')}`;
				return resolveKoCardImages(rawImg).small;
			})
		};
	});

	const periodDocket = (metaHub?.docket ?? []).find((x: any) => x.label?.includes('기간'));

	return {
		species,
		topMetaDecks,
		periodLabel: periodDocket?.value || '최근 글로벌 대회 집계 기준'
	};
}

export async function getKoreanPokemonSpeciesDecks(
	speciesSlug: string
): Promise<PokemonSpeciesDecksDetail> {
	const loader = await fetchTsrLoader(`/ko/deck/pokemon/${encodeURIComponent(speciesSlug)}`);
	const currentList: any[] = loader?.current ?? [];

	const builds: MetaDeckSummary[] = currentList.map((b: any) => {
		const coreCards: any[] = Array.isArray(b.core) ? b.core : [];
		return {
			id: b.id || b.slug,
			slug: b.slug || b.id,
			nameKo: b.label || b.slug,
			nameEn: b.slug,
			deckCount: b.lists ?? b.deckCount ?? 0,
			metaShare: b.share ?? b.metaShare ?? 0,
			winRate: b.winRate ?? b.record?.winRate ?? 0,
			games: b.games ?? b.record?.games ?? 0,
			bestPlacement: b.bestPlacement,
			tournamentCount: b.tournaments ?? b.tournamentCount,
			partner: b.partner,
			previewImages: coreCards.slice(0, 4).map((c: any) => resolveKoCardImages(c.image).small)
		};
	});

	return {
		slug: speciesSlug,
		speciesName: loader?.scopeName || loader?.species?.name || speciesSlug,
		totalLists: loader?.totalLists ?? 0,
		windowText: loader?.window?.label,
		builds
	};
}

function buildDeckCardTcgModel(rawEntry: Record<string, any>): TcgCard {
	const cardId: string = rawEntry.cardId || rawEntry.routeLocalId;
	const setId: string = rawEntry.set || cardId.split('-')[0] || 'A1';
	const localNum: string = String(rawEntry.number || cardId.split('-').pop() || '001').padStart(
		3,
		'0'
	);
	const nameKo: string = rawEntry.displayName || rawEntry.name;
	const isTrainer = rawEntry.category === 'trainer';
	const supertype: CardSupertype = isTrainer ? 'Trainer' : 'Pokémon';
	const isEx = /\bex$/i.test(nameKo) || /\bex$/i.test(rawEntry.name || '');
	const isMega = nameKo.includes('메가') || /mega /i.test(rawEntry.name || '');

	const subtypes: string[] = [];
	if (!isTrainer) {
		subtypes.push('기본');
		if (isEx) subtypes.push('ex');
		if (isMega) subtypes.push('Mega');
	} else {
		subtypes.push('트레이너스');
	}

	const inferredRarity = isMega || isEx ? '♦4' : isTrainer ? '♦2' : '♦3';
	const images = resolveKoCardImages(rawEntry.image || `ko/tcgp/${setId}/${localNum}`);

	const holo = buildHoloProfile(
		{
			id: cardId,
			name: nameKo,
			supertype,
			subtypes,
			number: localNum,
			rarity: inferredRarity,
			images
		},
		setId
	);

	return (
		cachedKoCardDetails.get(cardId) ?? {
			id: cardId,
			setId,
			setName: `포켓 확장팩 (${setId})`,
			name: nameKo,
			englishName: rawEntry.name,
			cardSource: 'ko-pocket',
			detailsLoaded: false,
			number: localNum,
			supertype,
			subtypes,
			types: [],
			rarity: inferredRarity,
			images,
			holo
		}
	);
}

export async function getKoreanMetaDeckDetail(deckSlug: string): Promise<MetaDeckDetail> {
	const loader = await fetchTsrLoader(`/ko/deck/${encodeURIComponent(deckSlug)}`);
	const d = loader?.deck ?? {};
	const repList: any[] =
		Array.isArray(loader?.representative) && loader.representative.length > 0
			? loader.representative
			: (loader?.cards ?? []);

	const cards: MetaDeckCardEntry[] = repList.map((entry: any) => {
		const imgs = resolveKoCardImages(
			entry.image || `ko/tcgp/${entry.set}/${String(entry.number).padStart(3, '0')}`
		);
		const copies = entry.copies ?? Math.max(1, Math.round(entry.averageCopies || 1));
		const inclusionRate = entry.inclusionRate ?? 1;
		return {
			cardId: entry.cardId,
			routeLocalId: entry.routeLocalId || entry.cardId,
			setId: entry.set,
			number: String(entry.number),
			nameKo: entry.displayName || entry.name,
			nameEn: entry.name,
			category: entry.category === 'trainer' ? 'trainer' : 'pokemon',
			copies,
			inclusionRate,
			averageCopies: entry.averageCopies ?? copies,
			role: inclusionRate >= 0.75 ? 'core' : 'flex',
			imageSmall: imgs.small,
			imageLarge: imgs.large,
			card: buildDeckCardTcgModel(entry)
		};
	});

	const rawMatchups: any[] = loader?.reliableMatchups ?? loader?.rankedMatchups ?? [];
	const matchups: MetaDeckMatchup[] = rawMatchups.slice(0, 8).map((m: any) => ({
		opponentSlug: m.opponentId || m.slug || '',
		opponentName: m.opponentName || m.localizedOpponentName || m.name || m.opponentId || '상대 덱',
		winRate: m.winRate ?? 0,
		games: m.games ?? 0,
		recordText:
			m.wins != null && m.losses != null
				? `${m.wins}승 ${m.losses}패${m.ties ? ` ${m.ties}무` : ''}`
				: `${m.games ?? 0}경기`
	}));

	return {
		id: d.id || deckSlug,
		slug: deckSlug,
		nameKo: d.localizedNames?.ko || loader?.deckName || d.name || deckSlug,
		nameEn: d.localizedNames?.en || d.name || deckSlug,
		deckCount: d.deckCount ?? 0,
		metaShare: d.metaShare ?? 0,
		winRate: d.record?.winRate ?? 0,
		games: d.record?.games ?? 0,
		bestPlacement: d.bestPlacement,
		tournamentCount: d.tournamentCount,
		dataWindow: loader?.dataWindow?.label,
		cards,
		matchups
	};
}
```

#### F-15. 덱 카드 추가 모달 (`src/lib/components/DeckCardPickerModal.svelte`)
```svelte
<script lang="ts">
	import HoloCard from './HoloCard.svelte';
	import type { TcgCard } from '#lib/domain/types';
	import { isBasicEnergyCard, isUltraAceTrapCard } from '#lib/domain/deck-validator';
	import { collectionStore } from '#lib/services/collection-store.svelte';

	interface Props {
		onClose: () => void;
	}

	let { onClose }: Props = $props();

	let query = $state('');
	let categoryTab = $state<'ALL' | 'Pokémon' | 'Trainer' | 'Energy'>('ALL');
	let typeFilter = $state<string>('ALL');
	let toastMsg = $state('');
	let toastTimer: ReturnType<typeof setTimeout> | null = null;
	let addedThisSession = $state(0);

	function showToast(msg: string) {
		toastMsg = msg;
		if (toastTimer) clearTimeout(toastTimer);
		toastTimer = setTimeout(() => {
			toastMsg = '';
		}, 2000);
	}

	const validation = $derived(collectionStore.activeDeckValidation);
	const remainingSlots = $derived(Math.max(0, validation.targetSize - validation.totalCards));
	const ultraTrapCountInDeck = $derived.by(() => {
		let sum = 0;
		for (const [cid, q] of Object.entries(collectionStore.activeDeck.cards)) {
			if (q <= 0) continue;
			const c = collectionStore.owned[cid]?.card;
			if (c && isUltraAceTrapCard(c)) sum += q;
		}
		return sum;
	});

	const binderPool = $derived.by(() => {
		return collectionStore.ownedCardList.filter(({ card }) => {
			if (categoryTab !== 'ALL' && card.supertype !== categoryTab) return false;
			if (typeFilter !== 'ALL' && !card.types.includes(typeFilter)) return false;
			if (query) {
				const q = query.toLowerCase();
				const hit =
					card.name.toLowerCase().includes(q) ||
					(card.englishName && card.englishName.toLowerCase().includes(q)) ||
					card.rarity.toLowerCase().includes(q);
				if (!hit) return false;
			}
			return true;
		});
	});
	function handleAdd(card: TcgCard) {
		const res = collectionStore.addCardToDeck(card);
		if (res.ok) {
			addedThisSession += 1;
		} else if (res.reason) {
			showToast(res.reason);
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape' && !collectionStore.inspectedCard) {
			onClose();
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<div
	class="picker-backdrop"
	role="presentation"
	onclick={(e) => {
		if (e.target === e.currentTarget) onClose();
	}}
>
	<div class="picker-modal" role="dialog" aria-modal="true" aria-label="내 바인더에서 카드 추가">
		{#if toastMsg}
			<div class="picker-toast" role="status">{toastMsg}</div>
		{/if}

		<header class="picker-head">
			<div>
				<h3>📖 내 바인더 카드 추가 · {collectionStore.activeDeck.name}</h3>
				<p>
					카드를 클릭해 여러 장을 연속으로 추가하세요
					{#if addedThisSession > 0}
						<strong class="added-chip">(이번에 +{addedThisSession}장 추가됨)</strong>
					{/if}
				</p>
			</div>

			<div class="picker-head-right">
				<span class="slot-status" class:full={remainingSlots === 0}>
					{validation.totalCards} / {validation.targetSize}장
					{remainingSlots > 0 ? `(남은 자리 ${remainingSlots}장)` : '(20장 완성!)'}
				</span>
				<button type="button" class="btn-done" onclick={onClose}>완료</button>
			</div>
		</header>
		<div class="picker-filters">
			<div class="cat-tabs" role="tablist">
				<button type="button" class:active={categoryTab === 'ALL'} onclick={() => (categoryTab = 'ALL')}>
					전체
				</button>
				<button type="button" class:active={categoryTab === 'Pokémon'} onclick={() => (categoryTab = 'Pokémon')}>
					포켓몬
				</button>
				<button type="button" class:active={categoryTab === 'Trainer'} onclick={() => (categoryTab = 'Trainer')}>
					함정 · 트레이너
				</button>
				<button type="button" class:active={categoryTab === 'Energy'} onclick={() => (categoryTab = 'Energy')}>
					기본 에너지
				</button>
			</div>

			<select bind:value={typeFilter}>
				<option value="ALL">모든 속성</option>
				<option value="Fire">불꽃</option>
				<option value="Water">물</option>
				<option value="Grass">풀</option>
				<option value="Lightning">번개</option>
				<option value="Psychic">초</option>
				<option value="Fighting">격투</option>
				<option value="Darkness">악</option>
				<option value="Metal">강철</option>
				<option value="Colorless">무색</option>
			</select>

			<input type="search" placeholder="바인더 보유 카드 이름 검색..." bind:value={query} />
		</div>

		<div class="picker-grid-scroll">
			<div class="picker-grid">
				{#each binderPool as { card, count } (card.id)}
					{@const inDeck = collectionStore.activeDeck.cards[card.id] ?? 0}
					{@const basicEnergy = isBasicEnergyCard(card)}
					{@const ultraTrap = isUltraAceTrapCard(card)}
					{@const copyCap = ultraTrap ? 1 : 2}
					{@const maxed =
						(!basicEnergy &&
							(inDeck >= copyCap ||
								inDeck >= count ||
								(ultraTrap && ultraTrapCountInDeck >= 1))) ||
						remainingSlots === 0}
					<div class="picker-cell" class:selected={inDeck > 0} class:maxed>
						<div class="picker-card-wrap">
							<HoloCard {card} lod="hand" listItem onclick={() => handleAdd(card)} />
							<button
								type="button"
								class="btn-inspect-mini"
								title="{card.name} 상세 보기"
								aria-label="{card.name} 상세 보기"
								onclick={(e) => {
									e.stopPropagation();
									collectionStore.inspect(card);
								}}
							>
								🔍
							</button>
							{#if inDeck > 0}
								<span class="in-deck-tag">덱 {inDeck}{basicEnergy ? '장' : `/${copyCap}`}</span>
							{/if}
						</div>

						<div class="picker-cell-foot">
							<div class="picker-meta">
								<strong>{card.name}</strong>
								<small>{basicEnergy ? '기본 에너지 (무제한)' : `보유 ×${count}`}</small>
							</div>
							<div class="picker-steppers">
								<button
									type="button"
									disabled={inDeck === 0}
									onclick={() => collectionStore.removeCardFromDeck(card.id)}
								>−</button>
								<button
									type="button"
									disabled={maxed}
									onclick={() => handleAdd(card)}
								>+</button>
							</div>
						</div>
					</div>
				{/each}
			</div>
		</div>
	</div>
</div>
<style>
	.picker-backdrop {
		position: fixed;
		inset: 0;
		z-index: 80;
		background: rgba(2, 6, 23, 0.82);
		backdrop-filter: blur(8px);
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 1.25rem;
	}

	.picker-modal {
		position: relative;
		width: min(1160px, 96vw);
		max-height: 88vh;
		background: #0b1224;
		border: 1px solid rgba(148, 163, 184, 0.28);
		border-radius: 20px;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		box-shadow: 0 28px 65px rgba(0, 0, 0, 0.65);
	}

	.picker-toast {
		position: absolute;
		bottom: 1.1rem;
		left: 50%;
		transform: translateX(-50%);
		z-index: 20;
		background: rgba(15, 23, 42, 0.95);
		border: 1px solid rgba(251, 191, 36, 0.6);
		color: #fde68a;
		padding: 0.5rem 1.05rem;
		border-radius: 999px;
		font-size: 0.82rem;
		font-weight: 700;
	}

	.picker-head {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
		padding: 1rem 1.25rem;
		border-bottom: 1px solid rgba(148, 163, 184, 0.18);
		background: rgba(15, 23, 42, 0.9);
	}
	.picker-head h3 {
		margin: 0;
		font-size: 1.02rem;
		color: #f8fafc;
	}
	.picker-head p {
		margin: 0.2rem 0 0;
		font-size: 0.78rem;
		color: #94a3b8;
	}
	.added-chip {
		color: #38bdf8;
		margin-left: 0.35rem;
	}
	.picker-head-right {
		display: flex;
		align-items: center;
		gap: 0.65rem;
	}
	.slot-status {
		padding: 0.35rem 0.75rem;
		border-radius: 999px;
		background: rgba(245, 158, 11, 0.18);
		color: #fcd34d;
		font-size: 0.8rem;
		font-weight: 800;
	}
	.slot-status.full {
		background: rgba(16, 185, 129, 0.22);
		color: #6ee7b7;
	}
	.btn-done {
		padding: 0.45rem 1.05rem;
		border-radius: 10px;
		border: 1px solid rgba(56, 189, 248, 0.55);
		background: linear-gradient(135deg, #0284c7, #2563eb);
		color: #ffffff;
		font-size: 0.84rem;
		font-weight: 800;
		cursor: pointer;
	}

	.picker-filters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.55rem;
		align-items: center;
		padding: 0.75rem 1.25rem;
		border-bottom: 1px solid rgba(148, 163, 184, 0.14);
		background: rgba(15, 23, 42, 0.65);
	}
	.cat-tabs {
		display: flex;
		gap: 0.3rem;
		flex-wrap: wrap;
	}
	.cat-tabs button {
		padding: 0.38rem 0.7rem;
		border-radius: 8px;
		border: 1px solid rgba(148, 163, 184, 0.24);
		background: #0f172a;
		color: #cbd5e1;
		font-size: 0.78rem;
		font-weight: 700;
		cursor: pointer;
	}
	.cat-tabs button.active {
		background: rgba(14, 165, 233, 0.25);
		border-color: rgba(56, 189, 248, 0.6);
		color: #f0f9ff;
	}
	.picker-filters select,
	.picker-filters input {
		background: #090f1f;
		border: 1px solid rgba(148, 163, 184, 0.3);
		color: #f8fafc;
		padding: 0.42rem 0.72rem;
		border-radius: 9px;
		font-size: 0.82rem;
	}
	.picker-filters input {
		flex: 1;
		min-width: 180px;
	}

	.picker-grid-scroll {
		flex: 1;
		overflow-y: auto;
		padding: 1.1rem 1.25rem 1.4rem;
	}
	.picker-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(152px, 1fr));
		gap: 1rem 0.85rem;
	}
	.picker-cell {
		display: flex;
		flex-direction: column;
		gap: 0.38rem;
		padding: 0.45rem;
		border-radius: 13px;
		background: rgba(15, 23, 42, 0.62);
		border: 1px solid rgba(148, 163, 184, 0.15);
	}
	.picker-cell.selected {
		border-color: rgba(56, 189, 248, 0.6);
		background: rgba(14, 165, 233, 0.1);
	}
	.picker-cell.maxed {
		opacity: 0.72;
	}
	.picker-card-wrap {
		position: relative;
	}
	.btn-inspect-mini {
		position: absolute;
		top: 6px;
		right: 6px;
		z-index: 6;
		width: 27px;
		height: 27px;
		border-radius: 999px;
		border: 1px solid rgba(255, 255, 255, 0.28);
		background: rgba(15, 23, 42, 0.75);
		color: #f8fafc;
		font-size: 0.76rem;
		cursor: pointer;
	}
	.in-deck-tag {
		position: absolute;
		bottom: 6px;
		left: 6px;
		z-index: 6;
		padding: 0.14rem 0.48rem;
		border-radius: 999px;
		background: rgba(2, 132, 199, 0.92);
		color: #f0f9ff;
		font-size: 0.71rem;
		font-weight: 800;
	}
	.picker-cell-foot {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.35rem;
	}
	.picker-meta {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.picker-meta strong {
		font-size: 0.79rem;
		color: #f1f5f9;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.picker-meta small {
		font-size: 0.68rem;
		color: #94a3b8;
	}
	.picker-steppers {
		display: flex;
		gap: 0.25rem;
	}
	.picker-steppers button {
		width: 24px;
		height: 24px;
		border-radius: 6px;
		border: 1px solid rgba(148, 163, 184, 0.3);
		background: #0f172a;
		color: #f8fafc;
		font-weight: 800;
		cursor: pointer;
	}
	.picker-steppers button:disabled {
		opacity: 0.35;
		cursor: not-allowed;
	}
</style>
```
