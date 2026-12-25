#!/bin/sh
# 순서를 정하는 동전 그림을 다시 만든다. 조각을 바꾸려면 maps.py, 금속과 조명을 바꾸려면 render.c를 고친다.
# 필요한 것: gcc, python3(numpy, scipy, opencv, Pillow), Noto Serif CJK 글꼴. 게임을 빌드할 때는 쓰지 않는다.
set -e
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
cd "$work"
mkdir fr
python3 "$here/maps.py"
gcc -O3 -march=native -ffast-math "$here/render.c" -o render -lm
for k in $(seq 0 71); do ./render $((k * 5 - 8)) 272 80 2 "fr/f$(printf %02d "$k").raw"; done
./render -8 640 220 0 heads.raw
./render 172 640 220 0 tails.raw
python3 "$here/pack.py" "$here/../../src/lib/assets/coin"
