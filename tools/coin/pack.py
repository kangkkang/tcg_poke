# 렌더링한 .raw 장면을 게임이 쓰는 webp 3장으로 묶는다
import glob,os,sys
import numpy as np
from PIL import Image
out=sys.argv[1]; os.makedirs(out,exist_ok=True)
def load(f):
    a=np.fromfile(f,np.uint16); w=int((a.size//4)**.5); return Image.fromarray((a.reshape(w,w,4)>>8).astype(np.uint8),'RGBA')
CELL=216  # CoinSpin.svelte의 CELL과 같아야 한다
sheet=Image.new('RGBA',(CELL*9,CELL*8))
for k,f in enumerate(sorted(glob.glob('fr/*.raw'))): sheet.paste(load(f).resize((CELL,CELL),Image.LANCZOS),(k%9*CELL,k//9*CELL))
sheet.save(out+'/spin.webp',quality=58,method=6,alpha_quality=80)
for n in('heads','tails'): load(n+'.raw').resize((384,384),Image.LANCZOS).save(f'{out}/{n}.webp',quality=84,method=6)
