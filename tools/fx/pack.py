# raw/*.f32를 한 장의 그림(atlas.webp)과 위치표(atlas.json)로 묶는다. 쓰는 법: python3 pack.py 보낼_폴더
import json,sys,numpy as np
from PIL import Image
W=2048
def load(n,i):
    d=np.fromfile(f'raw/{n}_{i:02d}.f32','<f4');h=np.frombuffer(d[:2].tobytes(),'<i4');return d[2:].reshape(h[1],h[0],4)
def tone(c): return np.where(c<.72,c,.72+.28*(1-np.exp(-(np.maximum(c,.72)-.72)/.42)))
def cell(a,size=None,glow=False):
    rgb=tone(np.maximum(a[...,:3],0));al=np.clip(a[...,3],0,1)
    if glow: al=np.maximum(al,rgb.max(-1))
    al=np.clip(np.maximum(al,rgb.max(-1)*.999),0,1)
    p=np.dstack([rgb,al]).astype('f4')
    if size: p=np.dstack([np.asarray(Image.fromarray(p[...,k]).resize(size,Image.LANCZOS)) for k in range(4)]).clip(0,1)
    al=p[...,3:];c=np.where(al>1/512,p[...,:3]/np.maximum(al,1/512),0).clip(0,1);return (np.dstack([c,al])*255+.5).astype('uint8')
items=[]
def put(name,frames): items.append((name,frames))
put('rock',[cell(load('rock',i)) for i in range(14)])
put('plate',[cell(load('plate',i)) for i in range(28)])
put('petal',[cell(load('petal',i)) for i in range(28)])
put('splash',[cell(load('splash',i)[66:206]) for i in range(20)])
put('fire',[cell(load('fire',i)[:,40:136],glow=True) for i in range(1,22)])
put('smoke',[cell(load('smoke',i),(152,152)) for i in range(24)])
put('bolt',[cell(load('bolt',i),glow=True) for i in range(8)])
put('burst',[cell(load('burst',i),glow=True) for i in range(6)])
put('plus',[cell(load('plus',i)) for i in range(12)])
put('drop',[cell(load('drop',0))]);put('bubble',[cell(load('bubble',0))])
for k,(i,s) in {'glow':(0,(96,96)),'star':(1,None),'ring':(2,None),'streak':(3,None),'rays':(4,None),'wind':(5,None)}.items(): put(k,[cell(load('light',i),s,True)])
frames=[(n,i,f) for n,fs in items for i,f in enumerate(fs)]
frames.sort(key=lambda t:-t[2].shape[0])
x=y=h=0;pos={}
for n,i,f in frames:
    fh,fw=f.shape[:2]
    if x+fw+2>W: x=0;y+=h+2;h=0
    pos[(n,i)]=(x,y);x+=fw+2;h=max(h,fh)
H=(y+h+3)//4*4;print('크기',W,H);A=np.zeros((H,W,4),'uint8')
for n,i,f in frames:
    X,Y=pos[(n,i)];A[Y:Y+f.shape[0],X:X+f.shape[1]]=f
out=sys.argv[1];Image.fromarray(A).save(out+'/atlas.webp',quality=84,alpha_quality=88,method=6)
json.dump({'width':W,'height':H,'sprites':{n:{'w':fs[0].shape[1],'h':fs[0].shape[0],'at':[pos[(n,i)] for i in range(len(fs))]} for n,fs in items}},open(out+'/atlas.json','w'),separators=(',',':'))
