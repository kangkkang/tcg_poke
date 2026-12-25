// 서포트 이펙트에 쓰는 입자 그림을 만든다: 돌, 돌판, 꽃잎, 물방울, 물보라, 불, 연기, 번개, 빛.
// 쓰는 법: ./render 이름 → raw/이름_번호.f32 (가로, 세로, 미리 곱한 RGBA float)
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef struct{float x,y,z;}V;
#define CL(x,a,b) ((x)<(a)?(a):(x)>(b)?(b):(x))
static V v(float x,float y,float z){V a={x,y,z};return a;}
static V add(V a,V b){return v(a.x+b.x,a.y+b.y,a.z+b.z);} static V sub(V a,V b){return v(a.x-b.x,a.y-b.y,a.z-b.z);}
static V mul(V a,float s){return v(a.x*s,a.y*s,a.z*s);} static V had(V a,V b){return v(a.x*b.x,a.y*b.y,a.z*b.z);}
static float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;} static float len(V a){return sqrtf(dot(a,a));}
static V nrm(V a){return mul(a,1/fmaxf(len(a),1e-9f));} static V refl(V d,V n){return sub(d,mul(n,2*dot(d,n)));}
static V cross(V a,V b){return v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);}
static V mixv(V a,V b,float t){return add(mul(a,1-t),mul(b,t));}
static float ss(float a,float b,float x){x=CL((x-a)/(b-a),0,1);return x*x*(3-2*x);}
static float hs(int x,int y,int z){unsigned h=x*374761393u+y*668265263u+z*2147483647u*3u+z*1274126177u;h=(h^(h>>13))*1274126177u;h^=h>>16;return (h&0xffffff)/16777216.f;}
static float noise(V p){int X=floorf(p.x),Y=floorf(p.y),Z=floorf(p.z);float fx=p.x-X,fy=p.y-Y,fz=p.z-Z;fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);fz=fz*fz*(3-2*fz);float r=0;for(int k=0;k<8;k++){int i=k&1,j=k>>1&1,l=k>>2;r+=hs(X+i,Y+j,Z+l)*(i?fx:1-fx)*(j?fy:1-fy)*(l?fz:1-fz);}return r;}
static float fbm(V p,int o){float a=.5,s=0;for(int i=0;i<o;i++){s+=a*noise(p);p=mul(add(p,v(3.1,1.7,5.3)),2.03);a*=.5;}return s;}
static V rotax(V p,V k,float a){float c=cosf(a),s=sinf(a);return add(add(mul(p,c),mul(cross(k,p),s)),mul(k,dot(k,p)*(1-c)));}
// 촬영장 조명: 위쪽 큰 등, 옆 좁은 등, 뒤 테두리 등
static V env(V d){float t=ss(-.3,1,d.y);V c=mixv(v(.05,.05,.07),v(.42,.46,.55),t);float a=ss(.80,.93,dot(d,nrm(v(-.45,.75,.5))));c=add(c,mul(v(3.4,3.3,3.1),a));float b=ss(.90,.97,dot(d,nrm(v(.85,.15,.45))));c=add(c,mul(v(1.6,1.8,2.2),b));c=add(c,mul(v(1.2,1.0,.8),ss(.75,.95,dot(d,nrm(v(.3,-.3,-.9))))));return c;}
static int W,H;static float*img;
static void start(int w,int h){W=w;H=h;img=calloc(w*h*4,4);}
static void save(const char*n,int i){char f[99];sprintf(f,"raw/%s_%02d.f32",n,i);FILE*o=fopen(f,"wb");fwrite(&W,4,1,o);fwrite(&H,4,1,o);fwrite(img,4,W*H*4,o);fclose(o);free(img);}

/* ---------- 입체 조각 (SDF) ---------- */
static V PL[16];static float PD[16];static int NP;static V AX;static float AN;static int KIND;static int SEED;static float ZOOM=1.04f;
static void rock(int seed,int plate){SEED=seed;srand(seed*77+5);NP=plate?11:15;for(int i=0;i<NP;i++){V d;do{d=v(rand()/(float)RAND_MAX*2-1,rand()/(float)RAND_MAX*2-1,rand()/(float)RAND_MAX*2-1);}while(len(d)>1||len(d)<.2);if(plate&&i>1){d.z*=.18;}d=nrm(d);if(plate&&i<2)d=v(.05,.04,i?1:-1);PL[i]=nrm(d);PD[i]=(plate&&i<2)?.17:.54+.20*(rand()/(float)RAND_MAX);}}
static float dist(V p){
 if(KIND==0){V q=rotax(p,AX,AN);float d=-9,d2=-9;for(int i=0;i<NP;i++){float k=dot(q,PL[i])-PD[i];if(k>d){d2=d;d=k;}else if(k>d2)d2=k;}float h=fmaxf(.05-(d-d2),0)/.05;d+=h*h*.0125;V s=add(q,v(SEED*3.7,0,0));return d+.070*(fbm(mul(s,3.2),3)-.5)+.026*(fbm(mul(s,11),3)-.5);}
 if(KIND==1){V q=rotax(p,AX,AN);float x=q.x,y=q.y;float b=q.z-.42*(x*x*.7+y*y*.45)+.20+.16*x*y;float w=.60*sqrtf(fmaxf(1-powf((y-.12)/.84,2),0))*(1-.28*ss(.1,-.75,y));float o=fmaxf(fabsf(x)-w,0);float tip=ss(.16,0,fabsf(x))*.17;float top=y-(.88-tip);float e=fmaxf(fabsf(b)*.72-.014,fmaxf((fabsf(x)-w)*.75,fmaxf(top,-.72-y)));return e*.8;}
 return 9;}
static V gradn(V p){float e=.0025;return nrm(v(dist(add(p,v(e,0,0)))-dist(sub(p,v(e,0,0))),dist(add(p,v(0,e,0)))-dist(sub(p,v(0,e,0))),dist(add(p,v(0,0,e)))-dist(sub(p,v(0,0,e)))));}
static void solid(int size,V(*shade)(V,V,V,float*)){start(size,size);const int S=4;for(int y=0;y<H;y++)for(int x=0;x<W;x++){float R=0,G=0,B=0,A=0;for(int k=0;k<S*S;k++){float px=((x+(k%S+.5)/S)/W*2-1)*ZOOM,py=(1-(y+(k/S+.5)/S)/H*2)*ZOOM;V o=v(px,py,3),d=v(0,0,-1);float t=1.6;int hit=0;for(int i=0;i<110;i++){V p=add(o,mul(d,t));float s=dist(p);if(s<.0012){hit=1;break;}t+=s*.8;if(t>4.6)break;}if(!hit)continue;V p=add(o,mul(d,t));float a=1;V c=shade(p,gradn(p),d,&a);R+=c.x;G+=c.y;B+=c.z;A+=a;}float*q=img+(y*W+x)*4;q[0]=R/16;q[1]=G/16;q[2]=B/16;q[3]=A/16;}}
static float occ(V p,V n){float o=0,s=1;for(int i=1;i<=5;i++){float h=.05*i;o+=(h-dist(add(p,mul(n,h))))*s;s*=.8;}return CL(1-1.5*o,0,1);}
static float shadow(V p,V l){float r=1,t=.03;for(int i=0;i<24;i++){float d=dist(add(p,mul(l,t)));r=fminf(r,9*d/t);t+=CL(d,.02,.12);if(r<.02||t>1.6)break;}return CL(r,0,1);}
static V shRock(V p,V n,V d,float*a){V q=rotax(p,AX,AN);V s=add(q,v(SEED*3.7,0,0));float m=fbm(mul(s,4.5),5),g=fbm(mul(s,26),3);V al=mixv(v(.17,.115,.08),v(.62,.44,.29),ss(.28,.72,m));al=mul(al,.62+.76*g);float cr=fabsf(fbm(mul(s,3.1),4)-.47);al=mul(al,.35+.65*ss(0,.035,cr));V L=nrm(v(-.55,.75,.6));float sh=shadow(add(p,mul(n,.02)),L);V c=had(al,add(mul(v(3.2,3.0,2.7),fmaxf(dot(n,L),0)*sh),mul(v(.34,.38,.48),(.5+.5*n.y)*occ(p,n))));float rim=powf(1-fabsf(dot(n,d)),2.6);c=add(c,mul(v(1.6,.85,.38),rim*(.3+.7*ss(.3,-.6,n.y))*.55));V h=nrm(sub(L,d));c=add(c,mul(v(1,1,1),powf(fmaxf(dot(n,h),0),24)*.20*sh*g*2));return c;}
static V shPetal(V p,V n,V d,float*a){V q=rotax(p,AX,AN);if(dot(n,d)>0)n=mul(n,-1);float y=ss(-.7,.85,q.y);V base=mixv(v(1.0,.30,.52),v(1.0,.80,.88),powf(y,.8));float vein=powf(.5+.5*cosf(q.x/(.32+.5*(q.y+.75))*17),3)*(1-y*.7);base=mul(base,1-.13*vein);V L=nrm(v(-.45,.8,.55));float w=.5+.5*dot(n,L);float tr=powf(fmaxf(-dot(n,L),0),1)*.75;V c=mul(base,.30+1.0*w*w);c=add(c,mul(had(base,v(1.1,.62,.70)),tr));float f=powf(1-fabsf(dot(n,d)),3);c=add(c,mul(v(1,.92,.95),f*.55));V h=nrm(sub(L,d));c=add(c,mul(v(1,1,1),powf(fmaxf(dot(n,h),0),40)*.45));return c;}

/* ---------- 물방울, 거품 ---------- */
static void drop(int size){start(size,size);for(int y=0;y<H;y++)for(int x=0;x<W;x++){float R=0,G=0,B=0,A=0;for(int k=0;k<9;k++){float px=((x+(k%3+.5)/3)/W*2-1)*1.08,py=(1-(y+(k/3+.5)/3)/H*2)*1.08;float r2=px*px+py*py;if(r2>=1)continue;V n=v(px,py,sqrtf(1-r2)),d=v(0,0,-1);float f=.03+.97*powf(1-n.z,4.2);V c=mul(env(refl(d,n)),f*1.0);float deep=ss(.9,-.8,py+.3*px);V body=mixv(v(.03,.20,.52),v(.18,.66,1.0),deep);float ca=ss(.62,.98,dot(nrm(v(.35,-.72,.42)),n));body=add(body,mul(v(.65,.95,1.0),ca*1.25));V h=nrm(add(nrm(v(-.45,.75,.6)),v(0,0,1)));c=add(c,mul(v(1,1,1),powf(fmaxf(dot(n,h),0),190)*6));c=add(c,body);float a=.62+.38*ss(.55,1,sqrtf(r2));R+=c.x*a;G+=c.y*a;B+=c.z*a;A+=a;}float*q=img+(y*W+x)*4;q[0]=R/9;q[1]=G/9;q[2]=B/9;q[3]=A/9;}}
static void bubble(int size){start(size,size);for(int y=0;y<H;y++)for(int x=0;x<W;x++){float R=0,G=0,B=0,A=0;for(int k=0;k<9;k++){float px=((x+(k%3+.5)/3)/W*2-1)*1.06,py=(1-(y+(k/3+.5)/3)/H*2)*1.06;float r2=px*px+py*py;if(r2>=1)continue;V n=v(px,py,sqrtf(1-r2)),d=v(0,0,-1);float f=.02+.98*powf(1-n.z,2.4);float th=3.5*n.y+2*noise(mul(n,2))+r2*5;V ir=v(.62+.38*cosf(th),.55+.45*cosf(th+2.1),.70+.30*cosf(th+4.2));V c=add(mul(had(env(refl(d,n)),ir),f*.95),mul(v(.50,.20,.72),.10+f*.42));V h=nrm(add(nrm(v(-.5,.7,.6)),v(0,0,1)));c=add(c,mul(v(1,1,1),powf(fmaxf(dot(n,h),0),150)*5));V h2=nrm(add(nrm(v(.5,-.65,.6)),v(0,0,1)));c=add(c,mul(v(.7,.5,1),powf(fmaxf(dot(n,h2),0),40)*.45));float a=CL(.10+f*.62,0,1);R+=c.x*.9;G+=c.y*.9;B+=c.z*.9;A+=a;}float*q=img+(y*W+x)*4;q[0]=R/9;q[1]=G/9;q[2]=B/9;q[3]=A/9;}}

/* ---------- 왕관 모양 물보라 ---------- */
static float CT;static float smin(float a,float b,float k){float h=fmaxf(k-fabsf(a-b),0)/k;return fminf(a,b)-h*h*k*.25;}
static float DX[40][4];
static float crown(V p){float r=sqrtf(p.x*p.x+p.z*p.z),an=atan2f(p.z,p.x);float t=CT;float R0=.16+.62*(1-expf(-t*3.2));float hh=(2.5*t-3.1*t*t)*.72;hh=fmaxf(hh,0);float sp=.5+.5*cosf(an*11+.6*sinf(an*3));float top=hh*(.62+.38*sp*sp+.10*sinf(an*4+1));float yy=CL(p.y,-.02,top);float lean=.28*yy*(1+t);float th=.045*(1-.55*yy/fmaxf(top+.001,.05))*(1-.55*t)+.004;float d=sqrtf(powf(r-R0-lean,2)+powf(p.y-yy,2))-th;
 float rip=fabsf(p.y+.02-.035*cosf((r-R0*1.15)*22)*ss(.42,.0,fabsf(r-R0*1.1)))-.012;if(r<R0*1.5)d=smin(d,fmaxf(rip,r-R0*1.45),.08);
 for(int i=0;i<26;i++){float a=DX[i][0],s=DX[i][1],vy=DX[i][2],sz=DX[i][3];float q=t-.06;if(q<0)break;V c=v(cosf(a)*(R0*.5+s*q*1.35),vy*q-3.1*q*q+.05,sinf(a)*(R0*.5+s*q*1.35));if(c.y<-.05)continue;d=smin(d,len(sub(p,c))-sz*(1-.3*t),.05);}return d;}
static void splash(int size,int i,int n){CT=(i+.6)/(float)n*.92;srand(9);for(int k=0;k<26;k++){DX[k][0]=rand()/(float)RAND_MAX*6.283;DX[k][1]=.35+.85*rand()/(float)RAND_MAX;DX[k][2]=1.3+1.2*rand()/(float)RAND_MAX;DX[k][3]=.022+.040*rand()/(float)RAND_MAX;}
 start(size,size);float fade=1-ss(.62,.92,CT);V ro=v(0,1.55,3.1),ta=v(0,.24,0);V f=nrm(sub(ta,ro)),rt=nrm(cross(f,v(0,1,0))),up=cross(rt,f);for(int y=0;y<H;y++)for(int x=0;x<W;x++){float R=0,G=0,B=0,A=0;for(int k=0;k<9;k++){float px=((x+(k%3+.5)/3)/W*2-1)*1.12,py=(1-(y+(k/3+.5)/3)/H*2)*1.12;V o=add(ro,add(mul(rt,px),mul(up,py)));float t=1.5;int hit=0;for(int j=0;j<90;j++){float s=crown(add(o,mul(f,t)));if(s<.0025){hit=1;break;}t+=s*.62;if(t>5.2)break;}if(!hit)continue;V p=add(o,mul(f,t));float e=.004;V nn=nrm(v(crown(add(p,v(e,0,0)))-crown(sub(p,v(e,0,0))),crown(add(p,v(0,e,0)))-crown(sub(p,v(0,e,0))),crown(add(p,v(0,0,e)))-crown(sub(p,v(0,0,e)))));float fr=.05+.95*powf(1-fabsf(dot(nn,f)),3.4);V L=nrm(v(-.45,.8,.55));V c=mul(env(refl(f,nn)),fr*.95);float thin=0;for(int j=1;j<=6;j++)if(crown(add(p,mul(f,.035*j)))<0)thin+=1/6.f;V body=mixv(v(.42,.86,1.05),v(.03,.30,.72),thin);body=mul(body,.45+.75*fmaxf(dot(nn,L),0)+.35*(.5+.5*nn.y));c=add(c,body);V h=nrm(sub(L,f));c=add(c,mul(v(1,1,1),powf(fmaxf(dot(nn,h),0),90)*3.5));float a=CL(.55+.45*fr+.25*thin,0,1);R+=c.x*a;G+=c.y*a;B+=c.z*a;A+=a;}float*q=img+(y*W+x)*4;q[0]=R/9*fade;q[1]=G/9*fade;q[2]=B/9*fade;q[3]=A/9*fade;}}

/* ---------- 입체 불과 연기: 부피를 따라가며 빛을 더한다 ---------- */
static float VT;static int VF;
static float dens(V p,int o){V q=p;
 if(VF){float y=(p.y+.95f)/1.75f;if(y<0||y>1.15f)return 0;float sway=.16f*sinf(p.y*3.2f-VT*7)*y;float w=.40f*powf(fmaxf(1-y,0),.62f)*ss(0,.16f,y)*(.55f+.45f*ss(0,.22f,VT));float r=hypotf(p.x-sway,p.z)/fmaxf(w,.02f);q=v(p.x*2.7f,p.y*1.75f-VT*4.6f,p.z*2.7f+VT);float n=fbm(q,o);float br=ss(.42f,1,VT);return CL((1-r)+(n-.52f)*(2.1f+1.6f*br)-y*.38f-br*.95f,0,1);}
 float g=.50f+.36f*powf(VT,.55f);float r=len(p)/g;if(r>1.35f)return 0;q=add(mul(p,2.0f/(.75f+.5f*VT)),v(4,-VT*.8f,VT*.7f));V w=v(fbm(add(q,v(9,1,2)),2),fbm(add(q,v(3,7,5)),2),fbm(add(q,v(1,4,8)),2));q=add(q,mul(w,.75f));float n=fbm(q,o);return CL((1-r)*1.35f+(n-.50f)*2.7f-VT*VT*.72f,0,1);}
static V black(float t){t=fmaxf(t,0);return v(fminf(t*2.7f,2.6f),fminf(powf(t,1.9f)*1.75f,2.2f),fminf(powf(t,4.2f)*1.0f,1.6f));}
static void volume(int size,int i,int n,int fire){VF=fire;VT=(i+.5f)/n;start(size,size);V L=nrm(v(-.5f,.8f,.42f));const int ST=44;for(int y=0;y<H;y++)for(int x=0;x<W;x++){float px=((x+.5f)/W*2-1)*1.02f,py=(1-(y+.5f)/H*2)*1.02f;float T=1;V c=v(0,0,0);float z=.95f-hs(x,y,i)*.043f;for(int k=0;k<ST&&T>.02f;k++,z-=.043f){V p=v(px,py,z);float d=dens(p,4);if(d<=.01f)continue;if(fire){float e=d*.043f;V em=black(powf(d,.75f)*(1.28f-.45f*ss(-.6f,.8f,p.y)-.35f*VT));c=add(c,mul(em,T*e*13));T*=expf(-e*7.5f);}else{float s=0;for(int j=1;j<=5;j++)s+=dens(add(p,mul(L,.085f*j)),3);float li=expf(-s*.72f);float amb=.5f+.5f*p.y;float a=1-expf(-d*.043f*17);float l=.13f+1.05f*li+.13f*amb;c=add(c,mul(v(l,l,l),T*a));T*=1-a;}}
 float ed=ss(1,fire?.88f:.66f,fmaxf(fabsf(px),fabsf(py)));float f=(fire?ss(1,.80f,VT):ss(1,.62f,VT))*ss(0,.06f,VT)*ed;float*q=img+(y*W+x)*4;q[0]=c.x*f;q[1]=c.y*f;q[2]=c.z*f;q[3]=(1-T)*f*(fire?.85f:1);}}

/* ---------- 번개 ---------- */
typedef struct{float x0,y0,x1,y1,w;}Seg;static Seg SG[4000];static int NS;
static float rn(){return rand()/(float)RAND_MAX;}
static void arc(float x0,float y0,float x1,float y1,float disp,float w,int dep,int br){if(dep==0){SG[NS++]=(Seg){x0,y0,x1,y1,w};return;}float mx=(x0+x1)/2-(y1-y0)*disp*(rn()-.5f),my=(y0+y1)/2+(x1-x0)*disp*(rn()-.5f);arc(x0,y0,mx,my,disp,w,dep-1,br);arc(mx,my,x1,y1,disp,w,dep-1,br);if(br&&dep>2&&rn()<.42f){float a=atan2f(y1-y0,x1-x0)+(rn()-.5f)*1.7f,l=hypotf(x1-x0,y1-y0)*(.5f+.5f*rn());arc(mx,my,mx+cosf(a)*l,my+sinf(a)*l,disp,w*.42f,dep-1,br-1);}}
static void lightning(){for(int y=0;y<H;y++)for(int x=0;x<W;x++){float c=0,g=0;for(int i=0;i<NS;i++){Seg s=SG[i];float px=x+.5f-s.x0,py=y+.5f-s.y0,dx=s.x1-s.x0,dy=s.y1-s.y0;float t=CL((px*dx+py*dy)/(dx*dx+dy*dy+1e-6f),0,1);float d=hypotf(px-dx*t,py-dy*t);float k=ss(s.w+.8f,s.w-.7f,d)*fminf(1,s.w+.2f);if(k>c)c=k;float gg=s.w*2.6f/(d*d*.11f+3.2f);if(gg>g)g=gg;}float ex=fminf(fminf(x,W-1-x)/10.f,1)*0+1;float ey=ss(0,W>H?14:20,fminf(y,H-1-y))*(W>H?1:ss(0,20,fminf(x,W-1-x)));g*=ey*ex;c*=ey;float*q=img+(y*W+x)*4;q[0]=c*1.6f+g*.95f;q[1]=c*1.6f+g*.80f;q[2]=c*1.5f+g*.30f;q[3]=CL(c+g*.25f,0,1);}}

/* ---------- 빛 조각 ---------- */
static void light(int kind){for(int y=0;y<H;y++)for(int x=0;x<W;x++){float px=(x+.5f)/W*2-1,py=1-(y+.5f)/H*2;float r=hypotf(px,py),b=0;float ed=ss(1,.72,r);
 if(kind==0)b=powf(fmaxf(1-r,0),2.2)*1.0;                                   // 부드러운 빛
 if(kind==1){b=(.010f/(r*r+.008f)+.05f*powf(fmaxf(1-r,0),2));b+=.0052f/(fabsf(py)+.007f)*ss(1,.05,fabsf(px))*.8f+.0052f/(fabsf(px)+.007f)*ss(.7,.02,fabsf(py))*.6f;b*=ed;} // 별빛
 if(kind==2){float d=fabsf(r-.80f);b=(.010f/(d+.010f))*ss(.20,0,d)+.22f*ss(.5,.8,r)*ss(.82,.79,r);b*=ss(1,.93,r);} // 충격파 고리
 if(kind==3){float w=.16f*(1-fabsf(px))+.01f;b=expf(-powf(py/w,2)*2.2f)*powf(fmaxf(1-fabsf(px),0),1.2)*1.25f;} // 빛줄기
 if(kind==4){float a=atan2f(py,px);float s=0;for(int i=0;i<26;i++){float c=hs(i,3,1)*6.283f,w=.010f+.045f*hs(i,5,1),l=.45f+.55f*hs(i,7,1);float da=fabsf(fmodf(a-c+9.4248f,6.2832f)-3.1416f);s+=ss(w,0,da)*ss(l,l*.15f,r)*(.35f+.65f*hs(i,9,2));}b=s*.62f+.012f/(r*r+.014f);b*=ed;} // 방사형 빛
 if(kind==5){float q=0;for(int i=0;i<9;i++){float o=(i-4)*.17f,am=.10f+.16f*hs(i,2,3),ph=hs(i,4,3)*6.28f;float yy=o+am*sinf(px*2.6f+ph)+.05f*sinf(px*7+ph*2);float w=.012f+.030f*hs(i,6,3);q+=(.45f+.55f*hs(i,8,3))*w/(fabsf(py-yy)+w)*ss(.36,0,fabsf(py-yy));}b=q*.40f*powf(fmaxf(cosf(px*1.5708f),0),1.4)*ss(1,.7,fabsf(py));} // 바람결
 float*q=img+(y*W+x)*4;q[0]=q[1]=q[2]=b;q[3]=0;}}
// 유리로 된 십자
static float cdist(V p){V q=rotax(p,v(0,1,0),AN);V a=v(fabsf(q.x),fabsf(q.y),fabsf(q.z));float A=fmaxf(a.x-.72f,fmaxf(a.y-.25f,a.z-.20f)),B=fmaxf(a.x-.25f,fmaxf(a.y-.72f,a.z-.20f));return fminf(A,B)-.0f;}
static float cr2(V p){float s=0;V o[4]={{.03,.03,.03},{-.03,-.03,.03},{-.03,.03,-.03},{.03,-.03,-.03}};for(int i=0;i<4;i++)s+=cdist(add(p,o[i]));return s*.25f-.035f;}
static void plus(int size,int i,int n){AN=i/(float)n*3.14159f;start(size,size);for(int y=0;y<H;y++)for(int x=0;x<W;x++){float R=0,G=0,B=0,A=0;for(int k=0;k<16;k++){float px=((x+(k%4+.5f)/4)/W*2-1)*1.05f,py=(1-(y+(k/4+.5f)/4)/H*2)*1.05f;V o=v(px,py,3),d=v(0,0,-1);float t=1.8f;int hit=0;for(int j=0;j<80;j++){float s=cr2(add(o,mul(d,t)));if(s<.0015f){hit=1;break;}t+=s*.8f;if(t>4.3f)break;}if(!hit)continue;V p=add(o,mul(d,t));float e=.003f;V nn=nrm(v(cr2(add(p,v(e,0,0)))-cr2(sub(p,v(e,0,0))),cr2(add(p,v(0,e,0)))-cr2(sub(p,v(0,e,0))),cr2(add(p,v(0,0,e)))-cr2(sub(p,v(0,0,e)))));float f=.06f+.94f*powf(1-fabsf(nn.z),3);V c=mul(env(refl(d,nn)),.10f+f*.8f);float g=.5f+.5f*nn.y;c=add(c,mixv(v(.02,.55,.28),v(.30,1.15,.62),g));c=add(c,mul(v(.5,1,.7),powf(fmaxf(1-hypotf(px,py),0),2)*.9f));R+=c.x;G+=c.y;B+=c.z;A+=1;}float*q=img+(y*W+x)*4;q[0]=R/16;q[1]=G/16;q[2]=B/16;q[3]=A/16;}}
int main(int c,char**a){const char*n=a[1];
 if(!strcmp(n,"rock")||!strcmp(n,"plate")){int pl=n[0]=='p';for(int s=0;s<(pl?2:3);s++){KIND=0;ZOOM=1.34f;rock(s+(pl?11:1),pl);AX=nrm(v(.6f-s*.5f,.7,.35f+s*.3f));for(int i=0;i<14;i++){AN=i/14.f*6.28318f;solid(120,shRock);save(n,s*14+i);}}}
 if(!strcmp(n,"petal")){KIND=1;AX=nrm(v(.85,.42,.25));for(int i=0;i<28;i++){AN=i/28.f*6.28318f;solid(96,shPetal);save(n,i);}}
 if(!strcmp(n,"drop")){drop(96);save(n,0);} if(!strcmp(n,"bubble")){bubble(96);save(n,0);}
 if(!strcmp(n,"splash"))for(int i=0;i<20;i++){splash(208,i,20);save(n,i);}
 if(!strcmp(n,"fire")||!strcmp(n,"smoke"))for(int i=0;i<24;i++){volume(176,i,24,n[0]=='f');save(n,i);}
 if(!strcmp(n,"bolt"))for(int i=0;i<8;i++){srand(100+i*13);NS=0;start(320,112);arc(0,56,320,56,.42,1.5,6,2);lightning();save(n,i);}
 if(!strcmp(n,"burst"))for(int i=0;i<6;i++){srand(300+i*17);NS=0;start(208,208);for(int k=0;k<9;k++){float g=k*.698f+rn()*.5f,l=60+34*rn();arc(104+cosf(g)*8,104+sinf(g)*8,104+cosf(g)*l,104+sinf(g)*l,.55,1.15,5,1);}lightning();save(n,i);}
 if(!strcmp(n,"plus"))for(int i=0;i<12;i++){plus(72,i,12);save(n,i);}
 if(!strcmp(n,"light"))for(int i=0;i<6;i++){start(i==3?256:i==5?320:192,i==3?48:i==5?128:192);light(i);save(n,i);}
 return 0;}
