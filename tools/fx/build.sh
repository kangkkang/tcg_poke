#!/bin/sh
# 서포트와 아이템 이펙트의 조각 그림을 다시 만든다. 모양, 재질, 조명은 render.c에서 고친다.
# 필요한 것: gcc, python3(numpy, Pillow). 게임을 빌드할 때는 쓰지 않는다. 2분쯤 걸린다.
set -e
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
cd "$work"
mkdir raw
gcc -O3 -march=native -ffast-math "$here/render.c" -o render -lm
for name in rock plate petal drop bubble splash fire smoke bolt burst plus light; do ./render $name; done
python3 "$here/pack.py" "$here/../../src/lib/assets/fx"
