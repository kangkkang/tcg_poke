# 메인화면 설계

## 파일

| 파일 | 역할 |
| --- | --- |
| `src/lib/components/home/HomeScreen.svelte` | 화면 글자와 버튼, 꾸미기 창, ⚙ 설정과 시연 도구 |
| `src/lib/components/home/home-scene.ts` | 3D 장면. 카메라, 걷기, 건물 자리, 해상도 낮추기, 얼굴 그림 |
| `src/lib/components/home/home-sky.ts` | 시간대마다의 색, 하늘, 발밑 고리, 떠다니는 빛 |
| `src/lib/components/home/town.ts` | 바닥·건물·나무의 재질과 그림자, 네모 칸 단위로 동네를 만들고 지우기 |
| `src/lib/components/home/virtual-town.ts` | 가상 동네 |
| `src/lib/components/home/real-town.ts` | 지도 자료를 칸마다 나눠 길, 건물, 공원, 물로 바꾸기 |
| `src/lib/components/home/trainer-model.ts`, `outfits.ts` | 트레이너 몸, 모자와 가방, 움직임, 옷 |
| `src/lib/components/home/landmarks.ts`, `HomeCardArt.svelte` | 경기장과 상점, 아래쪽 카드 그림 |
| `src/lib/components/home/home-location.svelte.ts` | 위치 허용과 확인, 멈춤 |
| `src/lib/domain/gps-walker.ts` | 위치 신호를 멈춤·걷기·뛰기로 바꾸기 |
| `src/lib/domain/map-projection.ts` | 위도·경도와 화면 거리 변환. 화면의 1은 12m |
| `src/lib/services/map-tiles.ts` | OpenFreeMap에서 지도 받기 |
| `src/lib/assets/home/`, `tools/home/` | 트레이너(약 3.9MB)와 옷 그림, 만드는 프로그램과 사용 조건 |

## 흐름

위치: "내 위치로 보기" → 브라우저가 허용을 물음 → 첫 위치가 지도의 기준점 → 둘레의 지도 칸(약 2km)을 받음 → 화면 칸(약 122m)마다 가까운 곳부터 만듦 → 동네가 솟아오름

움직임: 새 위치 → 오차보다 작은 흔들림이면 무시 → 속력으로 걷기나 뛰기를 정함 → 트레이너가 그 자리까지 이동 → 6초 동안 움직임이 없으면 멈춤

## 결정과 이유

- **지도 그림 대신 지도 자료를 받아 직접 그립니다.** 반투명한 유리 건물, 시간대마다의 색, 가장자리의 안개를 지도 그림으로는 만들 수 없습니다.
- **트레이너는 준비된 3D 몸입니다.** AI로 전신 그림을 만들면 걸을 때 종이 인형처럼 보이고 장면마다 얼굴이 달라집니다. 몸은 CC0 견본이고 옷, 모자, 가방은 직접 만들었습니다.
- **위치는 버튼을 눌렀을 때만 묻습니다.** 들어오자마자 물으면 이유를 몰라 거절하기 쉽고, 거절하면 브라우저가 다시 묻지 않습니다.
- **지도의 바닥과 건물은 직접 만든 재질이고, 그림자만 three의 것을 씁니다.** 그림자는 해 방향에서 본 그림을 두 번에 한 번만 새로 그립니다. 트레이너의 얼굴이 어둡지 않게 카메라 쪽에서 비추는 빛을 따로 둡니다.
- **비침은 하늘색을 계산해서 넣습니다.** 주변을 실제로 비추려면 화면을 한 번 더 그려야 해서 휴대폰에 부담이 됩니다.
- **건물이 트레이너보다 지나치게 커지지 않게 높이를 누릅니다.** 100m 건물과 50m 건물의 차이는 실제보다 작게 보입니다.
- **메인화면 코드는 따로 받습니다.** 3D 라이브러리가 커서 다른 화면을 여는 데 영향을 주지 않게 했습니다.
