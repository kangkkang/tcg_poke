import numpy as np, cv2, math
from PIL import Image,ImageDraw,ImageFont
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as gf
N=1536; c=(N-1)/2; S=N/2/1.02
yy,xx=np.mgrid[0:N,0:N].astype(np.float32); X=(xx-c)/S; Y=(c-yy)/S; r=np.hypot(X,Y); a=np.arctan2(Y,X)
rng=np.random.default_rng(7)
import subprocess
fp=subprocess.run("fc-match -f '%{file}' 'Noto Serif CJK KR:bold'",shell=True,capture_output=True,text=True).stdout
def sm(e0,e1,x): t=np.clip((x-e0)/(e1-e0),0,1); return t*t*(3-2*t)
def poly(pts):
    im=Image.new('L',(N*2,N*2),0); ImageDraw.Draw(im).polygon([((x*S+c)*2,(c-y*S)*2) for x,y in pts],fill=255)
    return np.asarray(im.resize((N,N),Image.LANCZOS),np.float32)/255
def arctext(txt,rad,size,bottom=False,track=1.32):
    out=np.zeros((N,N),np.float32); f=ImageFont.truetype(fp,size*2); w=[f.getlength(ch)*track for ch in txt]; tot=sum(w); pos=-tot/2
    for ch,wi in zip(txt,w):
        off=(pos+wi/2)/(rad*S*2)*180/math.pi; pos+=wi; th=(-90+off) if bottom else (90-off)
        q=N//2; g=Image.new('L',(q,q),0); ImageDraw.Draw(g).text((q/2,q/2+size*.02),ch,font=f,fill=255,anchor='mm')
        # 획 중심을 띠 가운데에 맞춘다
        bb=g.getbbox()
        if bb and ch.isalpha(): g2=Image.new('L',(q,q),0); g2.paste(g.crop(bb),(int(q/2-(bb[2]-bb[0])/2),int(q/2-(bb[3]-bb[1])/2))); g=g2
        px=(rad*math.cos(math.radians(th))*S+c)*2; py=(c-rad*math.sin(math.radians(th))*S)*2
        g=g.rotate((th+90) if bottom else (th-90),resample=Image.BICUBIC); L=Image.new('L',(N*2,N*2),0); L.paste(g,(int(px-q/2),int(py-q/2)))
        out=np.maximum(out,np.asarray(L.resize((N,N),Image.LANCZOS),np.float32)/255)
    return out
def star(cx,cy,R,rot=0):
    return poly([(cx+(R if i%2==0 else R*.47)*math.sin(i*math.pi/5+rot),cy+(R if i%2==0 else R*.47)*math.cos(i*math.pi/5+rot)) for i in range(10)])
def side_stars():
    m=np.zeros((N,N),np.float32)
    for x in(-.775,.775): m=np.maximum(m,.42*chisel(star(x,0,.062),.022))
    return m
def dist(m): return edt(m>.5).astype(np.float32)/S
def dome(m,w): d=np.clip(dist(m)/w,0,1); return np.sqrt(1-(1-d)**2)
def chisel(m,w): return np.clip(dist(m)/w,0,1)
def base():
    h=.62*sm(.925,.94,r)*(1-sm(.985,1.0,r))
    k=108; aa=(a/(2*math.pi)*k)%1-.5; d=np.hypot(aa*2*math.pi*.888/k,r-.888); h+=.34*np.sqrt(np.clip(1-(d/.0185)**2,0,1))
    h+=.16*sm(.648,.654,r)*(1-sm(.664,.67,r))
    return h
def scratches(n,seed):
    rg=np.random.default_rng(seed); m=np.zeros((N,N),np.uint8)
    for _ in range(n):
        t=rg.uniform(0,6.28); R=math.sqrt(rg.uniform(0,1)); p=np.array([R*math.cos(t),R*math.sin(t)])*S+c; L=rg.exponential(70)+12; u=rg.uniform(0,6.28)
        q=p+L*np.array([math.cos(u),math.sin(u)]); cv2.line(m,tuple(int(v*16) for v in p),tuple(int(v*16) for v in q),int(rg.uniform(40,200)),1,cv2.LINE_AA,4)
    return m.astype(np.float32)/255
def finish(h,relief,seed,name):
    h=gf(h,1.0)
    fine=gf(rng.standard_normal((N,N)).astype(np.float32),1.1)*.006+gf(rng.standard_normal((N,N)).astype(np.float32),14)*.045
    h=h+fine*.8-.02*scratches(420,seed)
    cav=np.clip(gf(h,9)-h,0,None); cav=np.clip(cav*5.2,0,1)
    rough=.17+.15*sm(.05,.4,relief)+.25*cav+.12*scratches(260,seed+1)+.05*gf(rng.standard_normal((N,N)).astype(np.float32),30)*30*.3
    np.stack([h,np.clip(rough,.08,.7),cav],-1).astype(np.float32).tofile(name+'.f32')
    Image.fromarray(np.uint8(np.clip(h,0,1.2)/1.2*255)).save(name+'_h.png')
# 앞면: 번개
h=base(); t=np.maximum(arctext('HOLO ARENA',.775,92),arctext('BATTLE COIN',.775,92,True)); rel=np.maximum(.30*np.minimum(1,dome(t,.012)),side_stars()); 
bolt=[(.13,.56),(-.33,-.06),(-.045,-.06),(-.15,-.56),(.33,.10),(.05,.10),(.30,.56)]
bm=poly([(x*.93,y*.93) for x,y in bolt]); big=cv2.dilate((bm*255).astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(37,37))).astype(np.float32)/255
rays=np.abs(((a/(2*math.pi)*72)%1)-.5)*2; inner=(r<.645); field=.06*rays*sm(.12,.4,r)*inner*(1-big)
wide=np.abs(((a/(2*math.pi)*12)%1)-.5)*2; field+=.10*np.clip((wide-.62)/.38,0,1)*sm(.3,.62,r)*inner*(1-big)
e=.22*sm(0,.012,dist(big))*(big>.5)+.72*chisel(bm,.105)
h+=rel+field+e; finish(h,rel*3+(big>.5)*1.0,11,'heads')
# 뒷면: 달
h=base(); t=np.maximum(arctext('MOONLIGHT',.775,92),arctext('HOLO ARENA',.775,92,True)); rel=np.maximum(.30*np.minimum(1,dome(t,.012)),side_stars())
disc=np.hypot(X+.03,Y)<.50; cut=np.hypot(X-.19,Y-.10)<.40; moon=(disc&~cut).astype(np.float32); md=dome(moon,.17)
for x,y,q in((-.36,.05,.055),(-.30,-.21,.075),(-.12,-.37,.05),(-.40,-.10,.03),(-.28,.27,.04),(.10,-.42,.035),(-.20,-.29,.025)):
    d=np.hypot(X-x,Y-y)/q; md+=moon*(-.20*np.sqrt(np.clip(1-d*d,0,1))+.09*np.exp(-((d-1.08)/.13)**2))
st=np.zeros((N,N),np.float32)
for x,y,q in((.21,.11,.165),(.42,.33,.07),(.43,-.06,.055),(.06,.36,.05),(.30,-.22,.045)): st=np.maximum(st,.62*chisel(star(x,y,q),q*.42)+.12*(star(x,y,q)>.5))
occ=np.clip(moon+(st>0),0,1); w=np.sin(np.hypot(X-.2,Y-.12)*150)*.5+.5; field=.009*w*(r<.645)*(1-occ)
h+=rel+field+.80*md*moon+.16*moon+st; finish(h,rel*3+moon+(st>0),23,'tails')
