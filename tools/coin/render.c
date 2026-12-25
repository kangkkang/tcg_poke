#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <stdint.h>
#include <string.h>
#define N 1536
typedef struct{float x,y,z;}V;
static inline V v(float a,float b,float c){V r={a,b,c};return r;}
static inline V add(V a,V b){return v(a.x+b.x,a.y+b.y,a.z+b.z);} static inline V mul(V a,float s){return v(a.x*s,a.y*s,a.z*s);} static inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline V nrm(V a){return mul(a,1/sqrtf(dot(a,a)));} static inline V crs(V a,V b){return v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);} static inline V had(V a,V b){return v(a.x*b.x,a.y*b.y,a.z*b.z);}
static float *M[2];const float HS=.052,HT=.062;
static uint32_t st;static inline float rnd(){st^=st<<13;st^=st>>17;st^=st<<5;return (st>>8)*(1.f/16777216.f);}
static inline void samp(int k,float x,float y,float*o){float S=N/2/1.02f,c=(N-1)/2.f;float u=x*S+c,w=c-y*S;if(u<0)u=0;if(w<0)w=0;if(u>N-2)u=N-2;if(w>N-2)w=N-2;int i=u,j=w;float a=u-i,b=w-j;float*p=M[k]+3*(j*N+i);for(int q=0;q<3;q++)o[q]=(p[q]*(1-a)+p[3+q]*a)*(1-b)+(p[3*N+q]*(1-a)+p[3*N+3+q]*a)*b;}
static inline float hh(int k,float x,float y){if(x*x+y*y>1)return 0;float o[3];samp(k,x,y,o);return o[0]*HS;}
static inline float ss(float a,float b,float x){float t=(x-a)/(b-a);t=t<0?0:t>1?1:t;return t*t*(3-2*t);}
static V box(V d,V c,float ew,float eh,float soft,V col){c=nrm(c);V r=nrm(crs(v(0,1,.001),c)),u=crs(c,r);float a=dot(d,c);if(a<=.05)return v(0,0,0);float p=fabsf(dot(d,r)/a),q=fabsf(dot(d,u)/a);return mul(col,ss(ew+soft,ew-soft,p)*ss(eh+soft,eh-soft,q)*(1-.25f*q/eh));}
static V env(V d){V o=d.y>0?v(.10+.08*d.y,.105+.09*d.y,.13+.12*d.y):v(.10-.16*d.y,.085-.10*d.y,.08-.055*d.y);
o=add(o,box(d,v(-.62,.72,.42),.46,.30,.05,v(10.5,9.9,8.8)));
o=add(o,box(d,v(-.10,.44,.90),.62,.13,.10,v(1.02,.98,.92)));
o=add(o,box(d,v(.95,.16,.36),.09,.75,.03,v(6.2,7.2,9.0)));
o=add(o,box(d,v(.25,.92,-.35),.9,.12,.05,v(5.5,5.4,5.2)));
o=add(o,box(d,v(-.9,-.25,.45),.05,.5,.03,v(2.6,1.9,1.1)));
o=add(o,box(d,v(.3,-.75,.6),.5,.10,.08,v(1.0,.75,.5)));return o;}
int main(int c,char**a){float th0=atof(a[1]);int W=atoi(a[2]),spp=atoi(a[3]);float bl=atof(a[4]);const char*out=a[5];for(int k=0;k<2;k++){M[k]=malloc(N*N*12);FILE*f=fopen(k?"tails.f32":"heads.f32","rb");fread(M[k],12,N*N,f);fclose(f);}
uint16_t*im=malloc(W*W*8);for(int j=0;j<W;j++)for(int i=0;i<W;i++){st=(j*W+i)*2654435761u^0x9e3779b9;if(!st)st=1;for(int q=0;q<4;q++)rnd();V sum=v(0,0,0);float al=0;
for(int s=0;s<spp;s++){float th=(th0+(rnd()-.5f)*bl)*M_PI/180;float ct=cosf(th),sn=sinf(th);/* 세상=회전X(물체) */
#define O(p) v((p).x,(p).y*ct+(p).z*sn,-(p).y*sn+(p).z*ct)
#define WW(p) v((p).x,(p).y*ct-(p).z*sn,(p).y*sn+(p).z*ct)
float px=((i+rnd())/W*2-1)*1.06f,py=(1-(j+rnd())/W*2)*1.06f;V ro=v(0,0,7),rd=nrm(v(px,py,-7));V o=O(ro),d=O(rd);
/* 두 면(가장 높은 곳)과 옆면 */float top=HT+HS*1.05f;float t=1e9;int hit=0;float tf=((d.z<0?top:-top)-o.z)/d.z;int k=d.z<0?0:1;V p=add(o,mul(d,tf));
float A=d.x*d.x+d.y*d.y,B=o.x*d.x+o.y*d.y,C=o.x*o.x+o.y*o.y-1;float D=B*B-A*C;float t0=1e9,t1=-1e9;if(D>0&&A>1e-9){float q=sqrtf(D);t0=(-B-q)/A;t1=(-B+q)/A;}else if(C<0&&A<=1e-9){t0=-1e9;t1=1e9;}else continue;
float sgn=k?-1:1;float tb=t0>tf?t0:tf;V n;float ro_=.2f,cav=0;V F0;float rimh=.05f*HS;V q=add(o,mul(d,t0));
if(t0>tf&&fabsf(q.z)<HT+.55f*HS&&t0>0){/* 옆면 */hit=1;t=t0;float an=atan2f(q.y,q.x);float ph=an*(118/(2*M_PI));ph-=floorf(ph);float e=(ph-.5f)*2;float w=ss(HT+.45f*HS,HT*.86f,fabsf(q.z));float tl=(fabsf(e)<.72f?e*1.05f:-(e>0?1:-1)*(1-fabsf(e))*2.2f)*w;n=nrm(add(v(q.x,q.y,(q.z>0?1:-1)*ss(HT*.8f,HT+.5f*HS,fabsf(q.z))*1.1f),mul(v(-q.y,q.x,0),tl)));cav=ss(.55f,.95f,fabsf(e))*w*.8f;ro_=.24f;F0=v(1.0,.64,.215);p=q;}
else{float te=t1;float zb=((k?-1:1)*(HT-.002f)-o.z)/d.z;if(zb<te)te=zb;if(te<tb)continue;int S=28;float dt=(te-tb)/S,tt=tb+dt*rnd()*.5f;for(int m=0;m<=S;m++){V z=add(o,mul(d,tt));float hy=k?-z.y:z.y;if(z.x*z.x+z.y*z.y<1&&sgn*z.z<=HT+hh(k,z.x,hy)){hit=1;break;}tt+=dt;}
if(!hit){continue;}
{float lo=tt-dt,hi=tt;for(int m=0;m<5;m++){float md=(lo+hi)/2;V z=add(o,mul(d,md));if(sgn*z.z<=HT+hh(k,z.x,k?-z.y:z.y))hi=md;else lo=md;}tt=hi;}
p=add(o,mul(d,tt));float hy=k?-p.y:p.y;float e=1.f/N*2;float gx=(hh(k,p.x+e,hy)-hh(k,p.x-e,hy))/(2*e),gy=(hh(k,p.x,hy+e)-hh(k,p.x,hy-e))/(2*e);n=nrm(v(-gx,k?gy:-gy,sgn));float m3[3];samp(k,p.x,hy,m3);ro_=m3[1];cav=m3[2];float rr=sqrtf(p.x*p.x+p.y*p.y);F0=v(1.0,.64,.215);if(k){float g=ss(.915f,.93f,rr);F0=add(mul(v(.93,.925,.90),1-g),mul(F0,g));}}
if(!hit)continue;al+=1;V wv=mul(d,-1);if(dot(n,wv)<.02f)n=nrm(add(n,mul(wv,.05f-dot(n,wv))));
/* GGX 반사 */float al2=ro_*ro_;float u1=rnd(),u2=rnd();float phi=6.2831853f*u1,cth=sqrtf((1-u2)/(1+(al2*al2-1)*u2)),sth=sqrtf(1-cth*cth);V T=nrm(fabsf(n.x)<.9f?crs(v(1,0,0),n):crs(v(0,1,0),n)),Bt=crs(n,T);V h=add(add(mul(T,sth*cosf(phi)),mul(Bt,sth*sinf(phi))),mul(n,cth));float vh=dot(wv,h);V l=add(mul(h,2*vh),mul(wv,-1));V L;float fr=powf(1-fmaxf(vh,0),5);V F=add(F0,mul(add(v(1,1,1),mul(F0,-1)),fr));
if(dot(l,n)<=0||vh<=0)L=mul(F0,.05f);else{int oc=0;if(fabsf(p.z)>HT-.004f){float st_=.007f;for(int m=1;m<=12;m++){V z=add(p,mul(l,st_*m*(1+m*.08f)));if(z.x*z.x+z.y*z.y>1||sgn*z.z>top)break;if(sgn*z.z<HT+hh(k,z.x,k?-z.y:z.y)-.0012f){oc=1;break;}}}
V E=env(WW(l));if(oc)E=mul(had(F0,add(mul(env(WW(nrm(add(l,mul(n,1.5f))))),.22f),v(.10,.09,.08))),1);L=had(F,E);}
/* 홈에 낀 때 */V dirt=k&&p.x*p.x+p.y*p.y<.84f?v(.30,.31,.35):v(.42,.24,.10);L=had(L,add(mul(v(1,1,1),1-cav),mul(dirt,cav)));
float mx=fmaxf(L.x,fmaxf(L.y,L.z));if(mx>14)L=mul(L,14/mx);sum=add(sum,L);}
float r[3]={0,0,0};if(al>0){sum=mul(sum,1/al);float e=1.0f;float x[3]={sum.x*e,sum.y*e,sum.z*e};for(int q=0;q<3;q++){float y=x[q];y=(y*(2.51f*y+.03f))/(y*(2.43f*y+.59f)+.14f);y=y<0?0:y>1?1:y;r[q]=powf(y,1/2.2f);}}
uint16_t*o4=im+4*(j*W+i);for(int q=0;q<3;q++)o4[q]=r[q]*65535;o4[3]=al/spp*65535;}
FILE*f=fopen(out,"wb");fwrite(im,8,W*W,f);fclose(f);}
