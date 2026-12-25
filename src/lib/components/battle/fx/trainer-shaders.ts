/**
 * 서포트와 아이템 이펙트 셰이더.
 * u는 진행 정도(0~1), on은 나타나는 정도, off는 사라지는 정도다. 좌표와 c, al의 뜻은 fx-shaders.ts와 같다.
 */
export type TrainerShaderId =
	| 'item-ball'
	| 'item-scan'
	| 'item-spray'
	| 'item-petals'
	| 'item-dew'
	| 'item-rocks'
	| 'item-volt'
	| 'item-blaze'
	| 'item-shadow'
	| 'item-wind'
	| 'item-smog'
	| 'item-fossil';

const PROGRESS = `float u=clamp(T/PW,0.,1.);float on=smoothstep(0.,.22,u);float off=1.-smoothstep(.78,1.,u);
`;

const BODIES: Record<TrainerShaderId, string> = {
	// 볼이 떨어져 흔들리다 열린다
	'item-ball': `float dr=smoothstep(0.,.16,u);float bo=abs(sin(smoothstep(.16,.34,u)*3.1416))*.10;float wob=sin(u*46.)*.22*smoothstep(.30,.34,u)*(1.-smoothstep(.46,.50,u));float op=smoothstep(.50,.62,u);float gone=1.-smoothstep(.70,.86,u);
vec2 r=rot(wob)*(p-vec2(0.,.12+(1.-dr)*1.1+bo));float s=r.y>0.?1.:-1.;vec2 q=rot(s*op*.35)*(r-vec2(0.,s*op*.20));float l=length(q);float R0=.40;
float gl=.06*op*step(.50,u)*(1.-smoothstep(.62,.95,u));c+=vec3(1.,.93,.70)*gl/(dot(r,r)+.03);float an=atan(r.y,r.x);c+=vec3(1.,.85,.5)*pow(.5+.5*cos(an*9.+u*8.),6.)*smoothstep(1.1,.1,length(r))*.55*op*(1.-smoothstep(.62,.95,u));
float k=smoothstep(R0,R0-.02,l)*smoothstep(-.012,.0,q.y*s)*gone*step(.001,u);vec3 sh=mix(vec3(.55),vec3(1.12),smoothstep(.45,-.35,length(q-vec2(-.13,.16))));vec3 m=(s>0.?vec3(.93,.13,.14):vec3(.95,.96,.98))*sh;m=mix(m,vec3(.06,.07,.10),smoothstep(.050,.040,abs(q.y)));m=mix(m,vec3(.06,.07,.10),smoothstep(R0-.035,R0-.02,l));m+=vec3(.9)*smoothstep(.075,.03,length(q-vec2(-.15,.20)));
float bt=length(r);m=mix(m,vec3(.06,.07,.10),smoothstep(.125,.115,bt)*(1.-op));m=mix(m,mix(vec3(1.),vec3(1.,.5,.4),step(.5,fract(u*14.))*step(.30,u)),smoothstep(.082,.072,bt)*(1.-op));
c=mix(c,m,k);al=max(al,k);c+=sparks(p-vec2(0.,.12),3.,vec3(1.,.9,.6),.1+.9*smoothstep(.52,.95,u),.013,-.1*u)*step(.52,u)*off;`,
	// 덱을 훑는 빛줄기와 떠오르는 조각
	'item-scan': `for(int j=0;j<2;j++){float f=float(j);float t=clamp((u-.05-.30*f)/.34,0.,1.);float sy=mix(-.72,.72,t);float v=step(.001,t)*step(t,.999);c+=vec3(.55,.95,1.)*.016/(abs(p.y-sy)+.008)*smoothstep(.75,.35,abs(p.x))*v;c+=vec3(.2,.6,1.)*smoothstep(.45,0.,sy-p.y)*step(p.y,sy)*smoothstep(.60,.40,abs(p.x))*.55*v;}
vec2 cc=vec2(p.x,p.y-u*1.5)*11.;vec2 ce=floor(cc),ff=abs(fract(cc)-.5);float hh=h(ce);float w=step(.72,hh)*smoothstep(.8,.3,abs(p.x))*smoothstep(-.6,.1,p.y)*smoothstep(1.35,.4,p.y)*on*off;float sq=smoothstep(.36,.30,max(ff.x*(.6+hh),ff.y*2.2))*w;c+=mix(vec3(.25,.75,1.),vec3(.95,1.,1.),hh)*sq*.9;al=max(al,sq*.5);
vec2 g=(p-vec2(0.,-.75))*vec2(1.,3.);float gl=length(g),ga=atan(g.y,g.x);for(int i=0;i<2;i++){float R0=(.65+.25*float(i))*on;c+=vec3(.4,.85,1.)*.012/(abs(gl-R0)+.010)*(.35+step(.45,fract(ga*(2.5+float(i))+u*4.)))*off;}`,
	// 초록 분무와 떠오르는 십자
	'item-spray': `vec2 N=vec2(.74,.52);vec2 dir=normalize(vec2(-.80,-.62));vec2 d=p-N;float a=dot(d,dir),b=dot(d,vec2(-dir.y,dir.x));float sp=smoothstep(.02,.12,u)*(1.-smoothstep(.42,.60,u));float f=fbm(vec2(a*5.-T*9.,b*9.));float cone=smoothstep(.10+a*.46,a*.16,abs(b))*step(0.,a)*smoothstep(1.55,.5,a)*smoothstep(0.,.10,a);float k=cone*sp*(.25+f*.95);c+=vec3(.45,1.,.72)*k*.85;al=max(al,k*.45);
for(int i=0;i<18;i++){vec2 s=h2(vec2(float(i),6.));float t=fract(s.x+u*3.);vec2 o=N+dir*t*1.4+vec2(-dir.y,dir.x)*(s.y-.5)*t*.85;c+=vec3(.8,1.,.9)*.00055/(dot(p-o,p-o)+.0005)*sp;}
for(int i=0;i<8;i++){float fi=float(i);vec2 s=h2(vec2(fi,12.));float t=clamp((u-.30-.05*fi)/.50,0.,1.);vec2 z=abs(p-vec2((fract(fi*.381+.1)-.5)*.86,-.50+1.15*t));float sz=.055+.045*s.y;float cr=min(max(z.x*2.9,z.y),max(z.x,z.y*2.9));float v=smoothstep(0.,.15,t)*(1.-smoothstep(.65,1.,t));float q=smoothstep(sz,sz-.012,cr)*v;c=mix(c,vec3(.75,1.,.82),q);al=max(al,q);c+=vec3(.15,1.,.5)*.0035/(max(cr-sz,0.)+.010)*v;}`,
	// 꽃잎이 카드를 감싸고 돈다
	'item-petals': `c+=vec3(.55,1.,.55)*.030*on*off/(dot(p,p)+.12);
for(int i=0;i<40;i++){float f=float(i);vec2 s=h2(vec2(f,4.));float t=f/40.;float a=t*25.+u*8.5;float y=-.66+1.45*t*smoothstep(0.,.55,u)+.10*s.y;float R0=(.46+.16*s.x)*(.45+.55*on)+.35*smoothstep(.72,1.,u);vec2 o=vec2(cos(a)*R0,y+sin(a)*R0*.30);float bk=step(0.,sin(a));vec2 z=rot(a*1.7+s.y*6.)*(p-o)/(.046+.040*s.y);float w=.62*(1.-.30*z.x);float body=length(vec2(z.x*.72,z.y/max(w,.2)*.62))-.62;body=max(body,.30-length(z-vec2(1.02,0.)));float k=(1.-smoothstep(-.04,.05,body))*smoothstep(0.,.14,u-t*.18)*off*(1.-.72*bk);vec3 m=mix(vec3(1.,.42,.66),vec3(1.,.86,.92),smoothstep(-.8,.7,z.x)*.8+.2*s.x);c=mix(c,m,k);al=max(al,k);}
float gw=smoothstep(.40,.55,u)*(1.-smoothstep(.55,.95,u));c+=vec3(1.,.75,.85)*.045*gw/(dot(p,p)+.05);`,
	// 물방울 고리가 가운데로 모여 물결이 된다
	'item-dew': `float t=smoothstep(.10,.55,u);for(int i=0;i<14;i++){float f=float(i);float a=f*.4488+u*3.2;float R0=mix(.80,.02,t*t);vec2 o=vec2(cos(a)*R0,sin(a)*R0*.82+.02);vec2 z=(p-o)/(.070*(1.-.25*t)*on+.001);z=rot(-a-1.57)*z;z.x*=1.+.35*z.y;float l=length(z);float k=(1.-smoothstep(.86,1.,l))*(1.-smoothstep(.55,.62,u));vec3 m=mix(vec3(.08,.42,.92),vec3(.55,.90,1.),smoothstep(.7,-.6,z.y))+vec3(.8)*smoothstep(.35,.12,length(z-vec2(-.3,.35)));m=mix(m,vec3(.75,.97,1.),smoothstep(.70,.95,l)*.7);c=mix(c,m,k);al=max(al,k*.92);}
float v=max(u-.50,0.);float ht=step(.50,u)*off;for(int i=0;i<3;i++){float f=float(i);float R0=max(v*2.3-.16*f,0.);float l=length(p*vec2(1.,1.15));c+=mix(vec3(.25,.75,1.),vec3(.9,1.,1.),f*.4)*.012/(abs(l-R0)+.010)*ht*step(.001,R0)*(1.-v*1.4);}
for(int i=0;i<16;i++){vec2 s=h2(vec2(float(i),23.));float a=s.x*3.6-.2;vec2 o=vec2(cos(a),sin(a))*(.12+1.5*v*(.4+s.y))-vec2(0.,v*v*4.2);float k=(1.-smoothstep(.7,1.,length(p-o)/(.012+.016*s.y)))*ht;c=mix(c,vec3(.75,.95,1.),k);al=max(al,k);}c+=vec3(.35,.8,1.)*.05*ht*(1.-smoothstep(.0,.25,v))/(dot(p,p)+.035);`,
	// 돌조각이 돌다가 뭉쳐 힘이 된다
	'item-rocks': `float t=smoothstep(.22,.56,u);for(int i=0;i<13;i++){float f=float(i);vec2 s=h2(vec2(f,9.));float a=f*.4833+u*6.5;float R0=mix(.70+.12*s.x,.04,t*t);float up=smoothstep(0.,.20,u-.008*f);vec2 o=vec2(cos(a)*R0,mix(-.75,.0+sin(a)*R0*.55,up));vec2 z=rot(s.y*6.+u*7.*(s.x-.5))*(p-o)/(.070+.050*s.y);float d=max(max(abs(z.x)*.92+abs(z.y)*.45,abs(z.y)),abs(z.x*.5-z.y*.78));float k=(1.-smoothstep(.84,.92,d))*step(.004,u)*(1.-smoothstep(.54,.60,u));vec3 m=mix(vec3(.30,.20,.14),vec3(.84,.63,.42),smoothstep(-.5,.6,z.y-z.x*.4));m=mix(m,m*.55,smoothstep(.02,-.02,z.x*.6+z.y*.3-.12));c=mix(c,m,k);al=max(al,k);}
float v=max(u-.54,0.);float ht=step(.54,u)*off;float l=length(p);c+=vec3(1.,.55,.18)*.07*ht*(1.-smoothstep(0.,.32,v))/(l*l+.035);vec2 g=(p-vec2(0.,-.62))*vec2(1.,2.6);float gl=length(g),ga=atan(g.y,g.x);float ds=fbm(vec2(cos(ga),sin(ga))*2.4+gl*3.);float k=smoothstep(.30,0.,abs(gl-v*2.4-(ds-.5)*.3))*smoothstep(.3,.7,ds)*ht;c=mix(c,vec3(.80,.62,.44),k*.8);al=max(al,k*.8);c+=vec3(1.,.6,.25)*.014/(abs(l-v*2.1)+.014)*ht;c+=sparks(p,5.,vec3(1.,.70,.35),.1+1.3*v,.013,v*v*2.)*ht;`,
	// 대기 자리(A)에서 번개가 에너지를 옮긴다
	'item-volt': `float sd=floor(T*20.);float hd=smoothstep(.06,.30,u);vec2 E=mix(A,vec2(0.),hd);float d=bolt(p,A,E+vec2(.0001),4.1+sd,.22);float d2=bolt(p,A,E+vec2(.0002),8.3+sd,.36);float en=step(.02,u)*(1.-smoothstep(.60,.78,u));float k=(smoothstep(.026,.010,d)+smoothstep(.013,.004,d2)*.7)*en;k=min(k,1.);c=mix(c,vec3(1.,1.,.88),k);al=max(al,k);c+=(vec3(1.,.82,.2)*.009/(d+.014)+vec3(.5,.45,1.)*.010/(d2+.05))*en;
for(int i=0;i<4;i++){float t=clamp((u-.12-.09*float(i))/.34,0.,1.);vec2 o=mix(A,vec2(0.),t*t*(3.-2.*t))+vec2(0.,.16*sin(t*3.14));vec2 q=p-o;float v=step(.001,t)*step(t,.999);c+=vec3(1.,.88,.30)*.0060/(dot(q,q)+.0030)*v;}
float l=length(p);float gw=smoothstep(.35,.62,u)*off;c+=vec3(1.,.90,.45)*.010*gw/(l*l+.03);float z=abs(l-.62-(n(vec2(atan(p.y,p.x)*5.+sd,T))-.5)*.14);c+=vec3(1.,.85,.3)*.005/(z+.007)*gw;c+=sparks(p,5.,vec3(1.,.95,.5),.15+.7*smoothstep(.4,.9,u),.012,0.)*gw;`,
	// 출전 존을 쓸고 지나가는 불길. x는 -1에서 1까지가 화면 폭
	'item-blaze': `float x0=mix(-1.5,1.9,u);float w=x0-p.x;float f=fbm(vec2(p.x*4.2-T*3.,p.y*3.4-T*5.))+.45*fbm(vec2(p.x*10.-T*5.,p.y*8.-T*9.));float body=smoothstep(-.04,.14,w+(f-.7)*.24)*smoothstep(1.05,.10,w);float top=-.34+.80*smoothstep(1.05,.12,w)+.10*sin(p.x*7.+T*5.);float ht=smoothstep(top,top-.62,p.y+(.72-f)*.55)*smoothstep(-.68,-.36,p.y+(f-.7)*.16);float x=body*ht*(.40+f*.80);c=heat(x*1.02);al=clamp(x*1.25,0.,.90);c+=vec3(1.,.38,.08)*.10*body*smoothstep(.9,.1,abs(p.y));
for(int i=0;i<26;i++){vec2 s=h2(vec2(float(i),41.));float t=clamp((x0-(s.x*2.2-1.1))*.8,0.,1.);vec2 o=vec2(s.x*2.2-1.1+.08*sin(t*9.+s.y*6.),-.38+t*(.5+.7*s.y));vec2 q=p-o;c+=vec3(1.,.6,.18)*.00030/(dot(q,q)+.00016)*step(.001,t)*(1.-t);}`,
	// 바닥에서 어두운 기운이 피어오른다. x는 -1에서 1까지가 화면 폭
	'item-shadow': `float en=smoothstep(0.,.28,u)*(1.-smoothstep(.66,1.,u));float s=fbm(vec2(p.x*2.8+T*.7,p.y*3.-T*1.5)+fbm(p*3.4)*1.2);float mk=smoothstep(-.74,-.40,p.y)*smoothstep(1.15,.80,abs(p.x))*en;float ht=smoothstep(-.44+1.05*en,-.70,p.y+(.55-s)*.85);float k=ht*mk;c=mix(c,vec3(.05,.015,.10)+vec3(.55,.14,.88)*pow(s,2.1)*1.5,k);al=max(al,k*.82);float eg=smoothstep(.02,.16,ht)*smoothstep(.55,.16,ht)*mk;c+=vec3(.70,.25,1.)*eg*.50;
for(int i=0;i<18;i++){vec2 r=h2(vec2(float(i),19.));float t=fract(r.y+u*1.5);vec2 q=p-vec2((r.x-.5)*2.+.05*sin(t*8.+r.x*9.),-.46+.95*t);c+=vec3(.85,.45,1.)*.00026/(dot(q,q)+.00014)*en*(1.-t);}
float wv=abs(p.x)-smoothstep(.10,.60,u)*1.2;c+=vec3(.8,.35,1.)*.010/(abs(wv)+.014)*smoothstep(.45,.05,abs(p.y+.05))*en;`,
	// 두 포켓몬(원점과 A)을 감아 바꾸는 바람
	'item-wind': `float L=max(length(A),.001);vec2 q=along(p,vec2(0.),A+vec2(.0001));float hd=smoothstep(.12,.58,u)*1.1,tl=smoothstep(.40,.86,u)*1.1;for(int j=0;j<2;j++){float sg=j==0?1.:-1.;float x=j==0?q.x:1.-q.x;for(int i=0;i<4;i++){float f=float(i);float yy=q.y-sg*(.34+.06*f)*4.*q.x*(1.-q.x)-.045*sin(q.x*13.+f*1.9-T*10.*sg);float v=smoothstep(tl-.06,tl+.08,x)*smoothstep(hd,hd-.10,x)*smoothstep(-.02,.04,q.x)*smoothstep(1.02,.96,q.x);c+=mix(vec3(.95,.55,1.),vec3(1.,.90,1.),f/3.)*.0075/(abs(yy)+.007)*v;}}
for(int j=0;j<2;j++){vec2 r=j==0?p:p-A;for(int i=0;i<5;i++){float f=float(i);float y=-.46+.23*f;vec2 g=(r-vec2(.05*sin(f*1.4+T*8.),y))*vec2(1.,3.8);float l=length(g),a=atan(g.y,g.x);c+=vec3(.85,.55,1.)*.0090/(abs(l-(.24+.055*f)*(.5+.5*on))+.010)*(.20+pow(.5+.5*sin(a+f*1.7-T*17.),2.))*on*off;}}
for(int i=0;i<16;i++){vec2 s=h2(vec2(float(i),27.));float t=fract(s.x+u*1.1);vec2 o=mix(vec2(0.),A,t)+vec2(sin(t*9.+s.y*6.),cos(t*7.+s.x*6.))*.24;vec2 z=rot(t*12.+s.y*6.)*(p-o)/.036;float k=(1.-smoothstep(.7,1.,length(vec2(z.x*.6,z.y*1.5))))*on*off;c=mix(c,vec3(1.,.72,.95),k);al=max(al,k);}`,
	// 독안개가 카드를 삼키고 카드 빛이 손패(A)로 날아간다
	'item-smog': `float sw=smoothstep(0.,.26,u);float gone=1.-smoothstep(.52,.95,u);float s=fbm(p*2.7+vec2(T*.6,-T*1.1)+fbm(p*3.6-T*.4)*1.3);float l=length(p*vec2(1.12,.86));float k=smoothstep(.96*sw,.12,l+(.52-s)*.95)*gone;k=clamp(k*1.25,0.,1.);vec3 m=mix(vec3(.20,.05,.30),vec3(.80,.36,.98),pow(s,1.5)*1.45);m=mix(m,vec3(.55,.92,.40),smoothstep(.62,.80,fbm(p*4.6+7.+T*.5))*.55);c=mix(c,m,k);al=max(al,k*.94);
for(int i=0;i<13;i++){vec2 r=h2(vec2(float(i),33.));float t=fract(r.y+u*1.7);vec2 z=(p-vec2((r.x-.5)*1.05+.05*sin(t*9.),-.60+1.35*t))/(.026+.040*r.y);float d=length(z);float b=(smoothstep(1.,.86,d)*(.18+smoothstep(.62,.95,d)*.9)+smoothstep(.34,.10,length(z-vec2(-.32,.36))))*on*gone*(1.-t*t);c+=vec3(.82,.55,1.)*b*.9;}
float t=clamp((u-.44)/.46,0.,1.);t=t*t*(3.-2.*t);float v=step(.44,u)*off;for(int i=0;i<10;i++){float tt=max(t-float(i)*.030,0.);vec2 q=p-mix(vec2(0.),A,tt);c+=mix(vec3(1.,.9,1.),vec3(.75,.35,1.),float(i)*.1)*.0045/(dot(q*vec2(1.25,.9),q*vec2(1.25,.9))+.0045)*v*(1.-float(i)*.09);}`,
	// 돌 껍데기가 갈라져 터진다
	'item-fossil': `vec2 bx=abs(p)-vec2(.375,.53);float bd=length(max(bx,0.))+min(max(bx.x,bx.y),0.)-.02;float br=step(.42,u);float tx=fbm(p*6.)+.4*fbm(p*17.);float sh=smoothstep(.012,0.,bd)*(1.-br)*on;vec2 id=vec2(0.);float d1=9.,d2=9.;vec2 g=p*3.4;vec2 gi=floor(g);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=gi+vec2(float(x),float(y));vec2 q=o+.15+.7*h2(o+3.);float d=length(g-q);if(d<d1){d2=d1;d1=d;id=o;}else if(d<d2)d2=d;}
float ck=smoothstep(.10,.02,d2-d1)*smoothstep(.75,.0,length(p)-smoothstep(.12,.40,u)*1.1);vec3 m=mix(vec3(.26,.23,.21),vec3(.72,.66,.58),clamp(tx*.85+.16*(h(id)-.5),0.,1.));m=mix(m,vec3(1.,.86,.50)*1.5,ck*step(.10,u));c=mix(c,m,sh);al=max(al,sh);
float v=max(u-.42,0.);float ht=br*off;for(int i=0;i<26;i++){vec2 s=h2(vec2(float(i),14.));vec2 st=vec2((s.x-.5)*.74,(s.y-.5)*1.06);vec2 o=st*(1.+v*3.4)+vec2(0.,v*.7-v*v*4.4);vec2 z=rot(s.y*9.+v*13.*(s.x-.5))*(p-o)/(.034+.052*h(s));float dk=max(max(abs(z.x)*.9+abs(z.y)*.5,abs(z.y)),abs(z.x*.55-z.y*.8));float k=(1.-smoothstep(.82,.95,dk))*ht;c=mix(c,mix(vec3(.28,.24,.21),vec3(.82,.75,.65),smoothstep(-.4,.6,z.y-z.x*.4)),k);al=max(al,k);}
c+=vec3(1.,.85,.50)*.09*ht*(1.-smoothstep(0.,.32,v))/(dot(p,p)+.06);vec2 e=(p-vec2(0.,-.62))*vec2(1.,2.7);float el=length(e);c+=vec3(1.,.85,.5)*.014/(abs(el-.25-v*1.9)+.012)*ht;float ds=fbm(e*2.+4.);float k2=smoothstep(.34,0.,abs(el-.3-v*1.9-(ds-.5)*.3))*smoothstep(.35,.7,ds)*ht;c=mix(c,vec3(.72,.65,.56),k2*.7);al=max(al,k2*.7);`
};

export const TRAINER_BODIES = Object.fromEntries(
	Object.entries(BODIES).map(([id, body]) => [id, PROGRESS + body])
) as Record<TrainerShaderId, string>;
