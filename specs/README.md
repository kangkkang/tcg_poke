# 명세 (SDD)

이 폴더가 게임 동작의 기준입니다. 코드를 바꾸기 전에 여기부터 고칩니다.

| 기능 | 요구사항 | 설계 | 작업 |
| --- | --- | --- | --- |
| 메인화면 (`HOME`) | [requirements](home/requirements.md) | [design](home/design.md) | [tasks](home/tasks.md) |
| 팩 개봉 (`PACK`) | [requirements](pack-opening/requirements.md) | [design](pack-opening/design.md) | [tasks](pack-opening/tasks.md) |
| 수집·덱 (`DECK`) | [requirements](collection-deck/requirements.md) | [design](collection-deck/design.md) | [tasks](collection-deck/tasks.md) |
| 아레나 (`ARENA`) | [requirements](arena/requirements.md) | [design](arena/design.md) | [tasks](arena/tasks.md) |
| 카드 표시 (`CARD`) | [requirements](card-display/requirements.md) | [design](card-display/design.md) | [tasks](card-display/tasks.md) |

## 진행 순서

1. **요구사항 수정**: 요청을 받으면 `requirements.md`에 항목을 더하거나 고치고, 완료 기준을 적습니다.
2. **확인**: 바뀐 항목을 보여주고 승인을 받습니다. 승인 전에는 코드를 바꾸지 않습니다.
3. **설계와 작업**: 구조가 바뀌면 `design.md`를 고치고, 할 일을 `tasks.md`에 요구사항 번호와 함께 적습니다.
4. **구현과 검사**: 완료 기준을 하나씩 확인합니다. `npm run check`(오류 0, 경고 0)와 `npm run build`도 통과해야 합니다.
5. **반영**: 명세와 코드를 같은 PR에 넣고, 병합한 뒤 시연 주소에서 확인합니다.

오타나 명세와 다르게 동작하는 버그는 1~2단계 없이 바로 고칩니다.

## 쓰는 법

- 번호는 `ARENA-07`처럼 붙이고 다시 쓰지 않습니다. 없앤 항목은 지우지 않고 "제거됨"과 날짜를 적습니다.
- 완료 기준은 화면이나 코드로 맞는지 틀린지 확인할 수 있게 씁니다.
- 아직 정하지 않은 것은 요구사항에 넣지 않고 `tasks.md`의 "정해야 할 것"에 적습니다.

## 모든 기능에 적용되는 조건

- 포켓몬 측 외주로 만드는 공개 서비스입니다. 포켓몬 이름과 공식 카드 이미지를 씁니다.
- 화면 글자는 한국어입니다.
- 첫 화면은 메인화면입니다. 다른 화면의 메뉴는 메인, 팩 개봉, 아레나, 덱 구성, 내 바인더, 도감 6개입니다.
- 시연 주소는 서버 없는 정적 사이트입니다. 서버나 카드 사이트에 연결되지 않아도 모든 기능이 동작해야 합니다. 메인화면의 실제 지도만 예외이고, 받지 못하면 가상 동네를 씁니다.
- 진행 상황은 브라우저에만 저장됩니다. 기기를 바꾸면 이어지지 않습니다.

## 다른 문서와의 관계

- [`PROJECT_REBUILD_BLUEPRINT.md`](../docs/PROJECT_REBUILD_BLUEPRINT.md): 처음부터 다시 만들 때 쓰는 자료입니다. 동작 설명이 이 폴더와 다르면 이 폴더가 맞습니다.
- [`BLUEPRINT_ANALYSIS.md`](../docs/BLUEPRINT_ANALYSIS.md): 받은 피드백을 확인한 기록입니다.

처음 작성한 날은 2026-12-25이고, 그날 `main`의 코드를 읽고 적었습니다.
