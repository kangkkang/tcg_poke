# 메인화면 트레이너 만들기

`trainer.py`는 VRoid 견본 캐릭터 `HairSample_Male.vrm`에 직접 그린 옷 그림을 입히고 용량을 줄여 `trainer.glb`와 `outfit-*.webp`를 만듭니다. 결과는 `src/lib/assets/home/`에 둡니다.

- 원본: https://github.com/madjin/vrm-samples 의 `vroid/beta/HairSample_Male.vrm`
- 사용 조건: 원본 파일 안에 CC0(저작권 포기)로 적혀 있습니다. 상업적으로 쓰고 고칠 수 있습니다.
- 모자와 가방은 `src/lib/components/home/trainer-model.ts`가 도형으로 만듭니다.
- 필요한 것: Python 3, Pillow, numpy
