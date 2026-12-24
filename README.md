# tcg_poke

카드를 수집하고 배틀하는 웹게임 Poké-Holo TCG Arena입니다.

## 실행

Node.js 22 이상에서 실행합니다.

```bash
npm ci
npm run dev     # 개발 서버
npm run check   # 타입 검사 (오류 0, 경고 0 기준)
npm run build
```

## 문서

- `docs/PROJECT_REBUILD_BLUEPRINT.md`: 전체 설계 명세. 본문과 코드가 다르면 코드가 기준입니다.
- `docs/BLUEPRINT_ANALYSIS.md`: 피드백 반영 결과와 남은 문제

## 현재 상태

배틀·팩·덱 엔진, 카드 컴포넌트, 홀로그램 스타일이 들어 있습니다. 아래는 아직 없습니다.

- 팩 개봉, 바인더, 덱 구성, 카드 상세, 스타터 선택, 추천 덱, 배틀 화면
- `/api` 라우트
- `src/lib/data/pokemon-ko-names.json` 원본 (현재 빈 파일. 영문 카드 이름이 번역되지 않음)
- `BattleVfxStage`의 함정 발동·필드 전개 전용 연출 (현재 기존 배너로 표시)

`src/routes/+page.svelte`는 임시 화면입니다. 추후 작업은 설계 명세 8.1절에 있습니다.
