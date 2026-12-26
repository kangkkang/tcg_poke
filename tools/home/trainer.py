# HairSample_Male.vrm (CC0) -> 트레이너 복장, 그림을 webp로 줄임
import json,struct,io
from PIL import Image,ImageDraw,ImageFilter,ImageChops
import numpy as np
f='HairSample_Male.vrm'
b=open(f,'rb').read();n=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+n]);B=b[28+n:]
hx=lambda h:np.array([int(h[i:i+2],16)/255 for i in(1,3,5)],np.float32)
def img(i):
    v=j['bufferViews'][j['images'][i]['bufferView']];s=v.get('byteOffset',0);return Image.open(io.BytesIO(B[s:s+v['byteLength']]))
def tops(body,sleeve,hood,trim,mark):
    im=img(17).convert('RGB').resize((1024,1024),1);a=np.asarray(im,np.float32)/255
    g=a.mean(2,keepdims=True);sh=np.clip((g-.42)/.52,0,1)**1.15          # 주름 명암만 남긴다
    m=Image.new('RGB',(1024,1024),body);d=ImageDraw.Draw(m)
    d.rectangle((0,0,312,500),fill=sleeve);d.rectangle((708,0,1024,500),fill=sleeve)
    d.rectangle((225,0,800,150),fill=hood);d.rectangle((313,140,707,425),fill=hood)
    d.rectangle((0,396,312,500),fill=trim);d.rectangle((708,396,1024,500),fill=trim)       # 소매 끝
    d.rectangle((0,965,1024,1024),fill=trim)                                                  # 밑단
    d.rectangle((315,425,352,650),fill=mark);d.rectangle((655,425,705,650),fill=mark)       # 끈
    for x0,x1 in((0,312),(708,1024)): d.rectangle((x0,250,x1,276),fill=trim);d.rectangle((x0,286,x1,294),fill=mark)
    d.rectangle((96,690,930,770),fill=sleeve);d.rectangle((96,778,930,788),fill=mark)       # 가슴 띠
    c=np.asarray(m.filter(ImageFilter.GaussianBlur(.6)),np.float32)/255
    o=c*(.45+.55*sh)+(1-c)*.10*np.clip(sh-.8,0,1)*5*.4
    o=Image.fromarray((np.clip(o,0,1)*255).astype('uint8'));d=ImageDraw.Draw(o)
    # 가슴의 카드 모양 표시(직접 만든 도안)
    k=Image.new('RGBA',(300,300));q=ImageDraw.Draw(k);q.rounded_rectangle((95,60,205,240),18,fill=mark);q.rounded_rectangle((108,74,192,226),10,fill=body);q.polygon([(150,96),(182,150),(150,204),(118,150)],fill=mark)
    k=k.rotate(-10,resample=3).resize((104,104),1);o.paste(k,(590-52,668),k);return o
def tint(i,col,lo=.0,gain=3.2,size=None):
    im=img(i).convert('RGBA');im=im.resize(size,1) if size else im;a=np.asarray(im,np.float32)/255;g=a[...,:3].mean(2,keepdims=True)
    o=np.clip(hx(col)*(.42+np.clip(g*gain,0,1.1)*.62)+lo,0,1);return Image.fromarray((np.dstack([o,a[...,3:]])*255).astype('uint8'))
sets={'a':('#14808c','#f6f1e4','#f08a24','#0f5a68','#ffd166'),'b':('#5b3fa0','#efeaff','#2b2350','#ff6f91','#ffe08a'),'c':('#2f7d46','#f4efdc','#d9483b','#1d4f33','#fff3c4')}
for k,c in sets.items(): tops(*c).save(f'outfit-{k}.webp',quality=88)
def shoes():
    s=tint(19,'#f7f3ea',gain=5.5);return s
rep={17:tops(*sets['a']),18:tint(18,'#39435c',gain=3.4,size=(1024,1024)),19:shoes(),20:tint(20,'#6b4630',gain=5.2)}
lim={15:1024,16:512,9:512,8:1024,5:1024,21:256,23:256,10:128,22:128,11:256}
# 같은 재질의 조각을 하나로 합치고(그리는 횟수가 줄어든다), 쓰지 않는 표정을 뺀다
KEEP=('Blink','Fun')
acc=j['accessors'];BV=j['bufferViews'];T={5121:('u1',1),5123:('<u2',2),5125:('<u4',4),5126:('<f4',4)}
def indices(a):
    a=acc[a];v=BV[a['bufferView']];t,_=T[a['componentType']];return np.frombuffer(B,t,a['count'],v.get('byteOffset',0)+a.get('byteOffset',0)).astype('<u4')
extra=[]
def new_view(d):
    extra.append(d);BV.append({'buffer':0,'byteOffset':-len(extra),'byteLength':len(d)});return len(BV)-1
groups=j['extensions']['VRM']['blendShapeMaster']['blendShapeGroups']
used=sorted({b['index'] for g in groups if g['name'] in KEEP for b in g['binds']})
for m in j['meshes']:
    by={}
    for q in m['primitives']:
        if 'targets' in q: q['targets']=[q['targets'][i] for i in used]
        by.setdefault((q['material'],json.dumps(q['attributes'],sort_keys=True)),[]).append(q)
    m['primitives']=[]
    for qs in by.values():
        q=qs[0]
        if len(qs)>1:
            ix=np.concatenate([indices(x['indices']) for x in qs]);acc.append({'bufferView':new_view(ix.tobytes()),'componentType':5125,'count':len(ix),'type':'SCALAR'});q['indices']=len(acc)-1
        m['primitives'].append(q)
        ex=q.get('extras',{})
        if 'targetNames' in ex: ex['targetNames']=[ex['targetNames'][i] for i in used]
    ex=m.get('extras',{})
    if 'targetNames' in ex: ex['targetNames']=[ex['targetNames'][i] for i in used]
    if 'weights' in m: m['weights']=[m['weights'][i] for i in used]
for g in groups:
    g['binds']=[dict(b,index=used.index(b['index'])) for b in g['binds']] if g['name'] in KEEP else []
# 쓰는 자료만 남긴다
live=set()
for m in j['meshes']:
    for q in m['primitives']: live|={q['indices'],*q['attributes'].values(),*[x for t in q.get('targets',[]) for x in t.values()]}
live|={k['inverseBindMatrices'] for k in j['skins'] if 'inverseBindMatrices' in k}
amap={o:i for i,o in enumerate(sorted(live))};j['accessors']=[acc[i] for i in sorted(live)]
for m in j['meshes']:
    for q in m['primitives']:
        q['indices']=amap[q['indices']];q['attributes']={k:amap[v] for k,v in q['attributes'].items()}
        if 'targets' in q: q['targets']=[{k:amap[v] for k,v in t.items()} for t in q['targets']]
for k in j['skins']:
    if 'inverseBindMatrices' in k: k['inverseBindMatrices']=amap[k['inverseBindMatrices']]
vl=sorted({a['bufferView'] for a in j['accessors'] if 'bufferView' in a}|{m['bufferView'] for m in j['images']});vm={o:i for i,o in enumerate(vl)}
for a in [*j['accessors'],*j['images']]:
    if 'bufferView' in a: a['bufferView']=vm[a['bufferView']]
    for z in ('indices','values'):
        if 'sparse' in a: raise SystemExit('sparse')
j['bufferViews']=[BV[i] for i in vl]
parts=[];views=[];o=0
imgv={m['bufferView']:i for i,m in enumerate(j['images'])}
for vi,v in enumerate(j['bufferViews']):
    s=v.get('byteOffset',0);d=B[s:s+v['byteLength']] if s>=0 else extra[-s-1]
    if vi in imgv:
        i=imgv[vi];im=rep.get(i) or img(i)
        if j['images'][i].get('name')=='Thumbnail': im=Image.new('RGB',(4,4))
        L=lim.get(i)
        if L and max(im.size)>L: im.thumbnail((L,L),1)
        q=io.BytesIO();im.save(q,'WEBP',quality=90 if i not in(9,16,21) else 82,method=6);d=q.getvalue();j['images'][i]['mimeType']='image/webp'
    d+=b'\0'*(-len(d)%4);nv=dict(v,byteOffset=o,byteLength=len(d));views.append(nv);parts.append(d);o+=len(d)
j['bufferViews']=views;j['buffers']=[{'byteLength':o}]
J=json.dumps(j,ensure_ascii=False,separators=(',',':')).encode();J+=b' '*(-len(J)%4);bn=b''.join(parts)
open('trainer.glb','wb').write(struct.pack('<4sII',b'glTF',2,28+len(J)+len(bn))+struct.pack('<I4s',len(J),b'JSON')+J+struct.pack('<I4s',len(bn),b'BIN\0')+bn)
print(28+len(J)+len(bn))
