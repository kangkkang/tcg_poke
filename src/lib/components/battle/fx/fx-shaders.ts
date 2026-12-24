/**
 * 배틀 이펙트 셰이더.
 * 좌표 p는 공격이면 맞는 포켓몬, 놓기면 놓은 자리를 중심으로 하고 존 너비에 비례한다.
 * c는 더하는 빛, al은 뒤를 가리는 정도.
 */
export type FxShaderId =
	| 'fire'
	| 'water'
	| 'lightning'
	| 'grass'
	| 'psychic'
	| 'fighting'
	| 'darkness'
	| 'metal'
	| 'normal'
	| 'assemble'
	| 'rise'
	| 'rise-water'
	| 'rise-lightning'
	| 'rise-grass'
	| 'slam'
	| 'trap-seal'
	| 'energy';

export const FX_VERTEX = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';

const HEAD = `precision highp float;
uniform vec2 O;uniform float U;uniform vec2 A;uniform float T;uniform float HIT;uniform float PW;uniform vec3 K1;uniform vec3 K2;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h2(vec2 p){float n=h(p);return vec2(n,h(p+n+7.1));}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<5;i++){s+=a*n(p);p=m*p;a*=.5;}return s;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
vec3 heat(float x){return clamp(vec3(x*2.6,x*x*1.7,pow(x,4.)*1.3),0.,1.6);}
vec2 along(vec2 p,vec2 a,vec2 b){vec2 d=b-a;float l=length(d);d/=l;vec2 q=p-a;return vec2(dot(q,d)/l,dot(q,vec2(-d.y,d.x)));}
float bolt(vec2 p,vec2 a,vec2 b,float s,float amp){float L=length(b-a);vec2 q=along(p,a,b);float ex=max(max(-q.x,q.x-1.),0.)*L;q.x=clamp(q.x,0.,1.);float e=smoothstep(0.,.12,q.x)*smoothstep(1.,.88,q.x);float X=q.x*L;float o=(n(vec2(X*6.+s,s))-.5)*amp+(n(vec2(X*19.+s*3.,s))-.5)*amp*.45+(n(vec2(X*52.,s*2.))-.5)*amp*.16;return length(vec2(ex,q.y-o*e*2.));}
vec3 sparks(vec2 p,float seed,vec3 col,float rad,float sz,float fall){vec3 o=vec3(0.);for(int i=0;i<24;i++){vec2 r=h2(vec2(float(i),seed));float a=r.x*6.283;float d=rad*(.25+.9*r.y);vec2 q=p-vec2(cos(a),sin(a))*d+vec2(0.,fall*(.5+r.y));q=rot(a)*q;q.x*=.28;float g=sz*(.4+h(r));o+=col*g*g/(dot(q,q)+g*g*.12)*.14;}return o;}
float cracks(vec2 g,float grow){float ga=atan(g.y,g.x),gl=length(g),cr=9.;for(int i=0;i<9;i++){float f=float(i);float t=f*.698+.2;float off=(n(vec2(gl*9.,f*5.))-.5)*.5;cr=min(cr,abs(mod(ga-t-off+3.1416,6.2832)-3.1416)*gl+gl*.012);}return smoothstep(.024,0.,cr)*smoothstep(grow,grow*.3,gl);}
`;

const MAIN = `void main(){vec2 p=(gl_FragCoord.xy-O)/U;vec3 c=vec3(0.);float al=0.;
float im=max(T-HIT,0.);float hit=step(HIT,T);
im=im<.07?im*.35:im-.0455;
float gr=1.-exp(-im*9.);float fd=1.-smoothstep(.36,.78,im);
`;

const ATTACK = `float L=length(A);float tr=clamp((T-.12)/max(HIT-.12,.01),0.,1.)*1.12;float tl=smoothstep(.08,.34,im)*1.15;
vec2 q=along(p,A,vec2(0.));float X=q.x*L/1.32;float bm=smoothstep(tr,tr-.10,q.x)*smoothstep(tl-.12,tl+.02,q.x+.02)*smoothstep(-.03,.04,q.x)*smoothstep(1.08,.98,q.x);
float cg=smoothstep(0.,HIT*.6,T)*(1.-smoothstep(HIT*.85,HIT+.12,T));vec2 pa=p-A;float la=length(pa);
vec2 r=p/PW;float l=length(r),an=atan(r.y,r.x);
`;
const CHARGE = (col: string) =>
	`c+=${col}*cg*(.016/(la*la+.012)+.004/(abs(la-.42*(1.-T/HIT)-.05)+.006));\n`;

const DEBRIS = (dark: string, light: string, n: number) =>
	`for(int i=0;i<${n};i++){vec2 s=h2(vec2(float(i),14.));float t=s.x*3.6-.25;vec2 o=vec2(cos(t),sin(t))*(.12+(.32+.42*s.y)*gr)-vec2(0.,.1+im*im*1.8);vec2 z=rot(s.y*9.+im*7.*(s.x-.5))*(r-o)/(.018+.030*s.y);float dk=max(abs(z.x)+.35*z.y,abs(z.y)*1.15);float kk=(1.-smoothstep(.85,1.,dk))*hit*fd;c=mix(c,mix(${dark},${light},step(0.,z.x+z.y*.5))*fd,kk);al=max(al,kk);}\n`;

const IMPACT_STAR = `float ln=pow(n(vec2(an*17.,3.)),3.)*smoothstep(.16,.34,l)*smoothstep(1.25,.5,l)*(1.-smoothstep(.10,.34,im));c+=K2*ln*1.9*hit;al+=ln*.6*hit;
float st=(.30+.13*pow(abs(cos(an*5.5+.4)),6.)+.07*n(vec2(an*5.,2.)))*(.35+.8*gr)*(1.-smoothstep(.12,.40,im));float vs=smoothstep(.02,.06,st)*hit;float k=smoothstep(st,st-.05,l)*vs;float k2=smoothstep(st*.68+.004,st*.62,l)*vs;float tf=fbm(vec2(an*3.,l*8.));
c=mix(c,mix(K1*.75,K1*1.15+.05,tf*1.3),k*.92);c=mix(c,mix(K2*.95,vec3(1.,.99,.94),smoothstep(.2,.02,l)+tf*.4),k2);al=max(al,k*.92);
float rg=abs(l-.86*gr);c+=K2*.010*hit*fd/(rg+.008);
`;

const BODIES: Record<FxShaderId, string> = {
	fire:
		ATTACK +
		CHARGE('vec3(1.,.45,.1)') +
		`float w=.05+.15*smoothstep(0.,1.,q.x);float f=fbm(vec2(X*5.-T*9.,q.y*7.))+.5*fbm(vec2(X*12.-T*17.,q.y*16.));float m=(1.-smoothstep(0.,1.,abs(q.y+(f-.75)*.10)/w))*bm;float d=m*(.35+f);
float R0=.22+.80*gr;float e=fbm(r/(l+.12)*2.2+vec2(0.,-l*4.+T*3.))+.35*fbm(r*14.-vec2(0.,T*4.));float x=smoothstep(.50,0.,l/R0*.9-(e-.6)*.55)*(.35+e*.9)*hit;x*=smoothstep(0.,.55,fd*1.25-.35*(1.-e));d=max(d,x);
c=heat(d*1.02)+c;al=clamp(d*1.3,0.,.95);c+=vec3(1.,.35,.08)*.055*hit*fd/(l*l+.05);c+=sparks(r,3.,vec3(1.,.55,.15),.15+.65*gr,.011,im*im*.5-im*.15)*hit*fd;`,
	water:
		ATTACK +
		CHARGE('vec3(.3,.7,1.)') +
		`for(int i=0;i<3;i++){float ph=float(i)*2.094;float o=sin(X*17.-T*22.+ph)*(.035+.03*q.x);float z=cos(X*17.-T*22.+ph);float w=.040+.02*q.x;float dd=abs(q.y-o)/w;float k=(1.-smoothstep(.55,1.,dd))*bm;float foam=fbm(vec2(X*26.-T*26.,(q.y-o)*34.+ph));vec3 wc=mix(vec3(.02,.24,.62),vec3(.25,.72,1.),.5+.5*z)+pow(foam,3.)*2.2+smoothstep(.62,.95,dd)*.45*vec3(.7,.95,1.);c=mix(c,wc,k*(z>-.3?1.:.65));al=max(al,k*.93);}
float sp=pow(n(vec2(an*4.6+3.,1.+T*1.4)),1.6)*.62+.10*n(vec2(an*17.,4.+T*3.));float up=.55+.45*smoothstep(-.6,.7,r.y/(l+.01));float ed=(.13+sp)*up*(.2+.95*gr);float tx=fbm(vec2(an*7.,l*9.-T*6.));float kk=smoothstep(ed,ed-.05,l+(tx-.5)*.10+(1.-fd)*.5)*hit*step(l,2.);vec3 wc=mix(vec3(.03,.30,.74),vec3(.35,.80,1.),tx*1.2);wc=mix(wc,vec3(.95,1.,1.),smoothstep(ed-.11,ed-.02,l+(tx-.5)*.10));wc+=pow(tx,3.)*1.6;wc=mix(vec3(.95,1.,1.),wc,smoothstep(.03,.18,l));c=mix(c,wc*fd,kk*.93);al=max(al,kk*.9*fd);
for(int i=0;i<30;i++){vec2 s=h2(vec2(float(i),31.));float t=s.x*3.7-.28;float d0=(.30+.62*s.y)*gr;vec2 o=vec2(cos(t)*1.05,sin(t))*d0-vec2(0.,im*im*1.7);float z=.008+.017*h(s);vec2 dd=(r-o)/z;float g=(1.-smoothstep(.8,1.,length(dd)))*hit*fd;c=mix(c,mix(vec3(.15,.55,.95),vec3(.95,1.,1.),smoothstep(-.6,.7,dd.y-dd.x*.4)),g);al=max(al,g);}
c+=vec3(.1,.45,.9)*.03*hit*fd/(l*l+.06);`,
	lightning:
		ATTACK +
		CHARGE('vec3(1.,.9,.35)') +
		`float sd=floor(T*20.);float on=hit*(1.-smoothstep(.20,.42,im))*(.55+.45*step(.35,h(vec2(sd,2.))));float pre=smoothstep(HIT-.12,HIT-.02,T)*(1.-smoothstep(.10,.25,im));vec2 Z=vec2(0.);
float d1=bolt(r,vec2(-.30,1.45),Z,3.7+sd,.12),d2=bolt(r,vec2(.45,1.45),Z,9.2+sd,.11),d3=bolt(p,A,Z,5.1+sd,.13),d4=bolt(r,vec2(-.18,.62),vec2(-.58,.36),2.2+sd,.2),d5=bolt(r,vec2(.20,.62),vec2(.62,.28),6.4+sd,.2);float d6=min(d4,d5);
float co=clamp((smoothstep(.022,.010,d1)+smoothstep(.013,.005,d2)+smoothstep(.008,.003,d6))*on+smoothstep(.013,.005,d3)*pre,0.,1.);c=mix(c,vec3(1.,1.,.90),co);al=max(al,co);
c+=(vec3(1.,.82,.22)*(.012/(d1+.012)+.006/(d2+.010))+vec3(.45,.42,1.)*(.030/(d1+.05)+.018/(d2+.05)+.006/(d6+.02)))*on+(vec3(1.,.82,.22)*.006/(d3+.010)+vec3(.45,.42,1.)*.018/(d3+.05))*pre;
vec2 g=(r+vec2(0.,.30))*vec2(1.,2.5);float ga=atan(g.y,g.x),gl=length(g);float z=abs(gl-.72*gr-(n(vec2(ga*6.+sd,T))-.5)*.12);c+=vec3(.7,.75,1.)*.007*hit*fd/(z+.005);
c+=vec3(1.,.93,.6)*.016*on/(l*l+.025);c+=vec3(.35,.38,.9)*.22*smoothstep(1.3,0.,l)*on;c+=sparks(r,5.,vec3(1.,.95,.5),.12+.55*gr,.010,im*im*.8)*hit*fd;`,
	grass:
		ATTACK +
		CHARGE('vec3(.35,1.,.4)') +
		`for(int i=0;i<4;i++){float f=float(i);vec2 z=rot(-.5+f*.55)*r;float y=z.y-.35*z.x*z.x+.05*(f-1.5);float s=smoothstep(-.7+3.*(im-.03*f)*2.4,-.9+3.*(im-.03*f)*2.4,z.x);c+=vec3(.45,1.,.45)*.0085/(abs(y)+.003+.02*abs(z.x))*smoothstep(.62,.1,abs(z.x))*s*hit*fd*.9;}
for(int i=0;i<52;i++){float f=float(i);vec2 s=h2(vec2(f,4.));float t=f/52.;float ang=t*18.+s.x*1.2+T*7.;float rr=(.10+.62*t)*(.35+.75*gr);vec2 o=vec2(cos(ang)*rr*1.05,sin(ang)*rr*.42+(t-.45)*.75*(.4+.6*gr))*PW;float go=clamp((T-.10-s.x*.10)/max(HIT-.12,.01),0.,1.);vec2 fly=mix(A+(s-.5)*.3,vec2(0.),go)+vec2(sin(go*9.+f),cos(go*8.+f))*.08*(1.-go);o=mix(fly,o,smoothstep(.0,.10,im)*hit);float vis=smoothstep(0.,.1,go)*fd;vec2 z=rot(ang*1.3+s.y*6.)*(p-o);float sz=(.034+.040*s.y)*PW;z/=sz;float body=length(vec2(z.x*.55,z.y*1.25+.12*z.x*z.x))-.62*(1.-.07*z.x*z.x);float k=(1.-smoothstep(-.03,.06,body))*vis;float vein=smoothstep(.07,.02,abs(z.y+.12*z.x*z.x));vec3 lc=mix(vec3(.07,.42,.13),vec3(.55,.92,.25),s.x);lc=mix(lc,lc*1.5+.12,step(0.,z.y))+vein*.25;c=mix(c,lc,k);al=max(al,k);}
float ll=length(r*vec2(1.,1.9)),aa=atan(r.y*1.9,r.x);float sw=fbm(vec2(ll*7.,0.)+vec2(cos(aa+ll*7.-T*9.),sin(aa+ll*7.-T*9.))*1.6);c+=vec3(.35,1.,.40)*smoothstep(.5,.85,sw)*smoothstep(.75,.2,ll)*.75*hit*fd;c+=vec3(.25,.9,.35)*.022*hit*fd/(l*l+.07);`,
	psychic:
		ATTACK +
		CHARGE('vec3(1.,.5,1.)') +
		`for(int i=0;i<3;i++){float o=sin(X*9.+float(i)*2.1-T*14.)*.09*sin(clamp(q.x,0.,1.)*3.14);c+=vec3(.95,.55,1.)*.0045/(abs(q.y-o)+.003)*bm;}
float w=fbm(vec2(an*1.6+sin(an*2.)*.6,l*3.-T*3.));for(int i=0;i<5;i++){float f=float(i);float R0=(.12+f*.115)*(.25+.95*gr)*(1.-.35*smoothstep(.3,.6,im));float k=abs(l-R0-(w-.5)*.09*(1.+f*.3)-.02*sin(an*5.+f*1.7+T*6.));c+=mix(vec3(1.,.45,.95),vec3(.45,.35,1.),f/4.)*.0062/(k+.0035)*(1.-f*.12)*hit*fd;}
float lg=log(l+.02);float sw=fbm(vec2(cos(an+lg*3.+T*5.),sin(an+lg*3.+T*5.))*1.7+lg*2.);float sm=smoothstep(.75*(.3+gr),.05,l)*hit*fd;c+=vec3(.55,.15,.95)*smoothstep(.45,.9,sw)*sm*1.2;al+=sm*.5*sw;
c+=vec3(1.,.7,1.)*.02*hit*fd/(l*l+.03);for(int i=0;i<16;i++){vec2 s=h2(vec2(float(i),9.));vec2 o=vec2(cos(s.x*6.28+T),sin(s.x*6.28+T))*(.2+.5*s.y)*(1.4-.9*gr);vec2 z=abs(rot(s.x*3.+T*4.)*(r-o));c+=vec3(1.,.7,1.)*(1.-smoothstep(.010,.018,(z.x+z.y)*(.6+s.y)))*hit*fd;}`,
	fighting:
		ATTACK +
		IMPACT_STAR +
		`vec2 g=(r-vec2(0.,-.54))*vec2(1.,2.4);float gc=cracks(g,.2+.75*gr)*hit*fd;c=mix(c,vec3(1.,.55,.15)*1.3,gc);al=max(al,gc);` +
		DEBRIS('vec3(.22,.13,.09)', 'vec3(.75,.52,.34)', 20),
	normal: ATTACK + IMPACT_STAR + `c+=sparks(r,4.,vec3(1.,1.,.9),.1+.6*gr,.010,im*im*.6)*hit*fd;`,
	darkness:
		ATTACK +
		CHARGE('vec3(.65,.2,1.)') +
		`float tb=smoothstep(.15,0.,abs(q.y+(fbm(vec2(X*5.-T*6.,2.))-.5)*.20))*bm*fbm(vec2(X*8.-T*10.,q.y*14.))*1.7;tb=clamp(tb,0.,1.);c=mix(c,vec3(.42,.12,.70),tb);al=max(al,tb*.9);
float s=fbm(r*3.2+vec2(T*1.2,-T)+fbm(r*4.)*1.1);float sm=smoothstep(.85*(.35+.75*gr),.10,l+(.55-s)*.9)*hit*fd;c=mix(c,vec3(.07,.02,.13)+vec3(.62,.16,.95)*pow(s,2.2)*1.5,sm);al=max(al,sm*.88);
for(int i=0;i<4;i++){float f=float(i)-1.5;vec2 z=rot(.85)*(r-vec2(f*.15,-f*.03));float cu=z.y-.30*z.x*z.x+.03;float w=.032*(1.-pow(abs(z.x)/.46,2.))+(n(vec2(z.x*22.,f))-.5)*.008;float dd=abs(cu)-max(w,0.);float sweep=smoothstep(0.,.08,(im-.02*float(i))*9.-.47+z.x);float in_=step(abs(z.x),.47)*sweep*hit*(1.-smoothstep(.30,.60,im));float k=smoothstep(.004,-.004,dd)*in_;c+=vec3(1.,.10,.28)*.0075/(max(dd,0.)+.0045)*in_*smoothstep(.5,.3,abs(z.x));c=mix(c,vec3(1.,.90,.95),k);al=max(al,k);}`,
	metal:
		ATTACK +
		`for(int i=0;i<3;i++){float f=float(i);float dl=im-.05*f;float a0=i==0?.62:i==1?-.70:.05;float bw=i==1?-.22:.22;vec2 z=rot(a0)*r;float cu=z.y-bw*z.x*z.x;float ww=.055*(1.-pow(abs(z.x)/.78,2.));float dd=cu/max(ww,.001);float in_=step(abs(z.x),.76)*smoothstep(0.,.1,dl*10.-.76+z.x)*step(0.,dl)*hit*(1.-smoothstep(.26,.50,im));float k=smoothstep(1.,.86,abs(dd))*in_*(i==2?.6:1.);float sh=.45+.55*sin(dd*2.4+z.x*3.+T*10.);vec3 mc=mix(mix(vec3(.28,.38,.50),vec3(.96,.99,1.),sh),vec3(1.),smoothstep(.75,.95,dd));c=mix(c,mc,k);al=max(al,k);c+=vec3(.6,.85,1.)*.0034/(abs(abs(cu)-ww)+.004)*in_*smoothstep(.76,.4,abs(z.x));}
for(int i=0;i<38;i++){vec2 s=h2(vec2(float(i),21.));float t=-.9+s.x*2.6;float d0=(.10+.80*s.y)*gr;vec2 d=vec2(cos(t),sin(t));vec2 o=d*d0-vec2(0.,im*im*1.3);float k=seg(r,o,o+d*(.03+.07*s.y)*(1.-gr*.5));c+=mix(vec3(1.,.75,.25),vec3(1.,.97,.85),s.x)*.0019/(k+.0016)*hit*fd;}
vec2 z=abs(r);float fl=hit*(1.-smoothstep(.06,.26,im));c+=vec3(1.)*(.0022/(z.y+.0025)*smoothstep(.6,0.,z.x)+.0022/(z.x+.0025)*smoothstep(.5,0.,z.y))*fl;c+=vec3(.9,.97,1.)*.006*fl/(l*l+.010);`,

	/* ---------- 카드 놓기: 존 가운데가 (0,-.18) ---------- */
	assemble: `vec2 g=(p-vec2(0.,-.62))*vec2(1.,2.7);float gl=length(g),ga=atan(g.y,g.x);float t=clamp((T-.10)/.50,0.,1.);float en=1.-smoothstep(.62,.88,T);float sy=mix(-.16,.58,t);float sc=step(.10,T)*(1.-smoothstep(.58,.70,T));
float lnn=abs(p.y-sy);c+=vec3(.45,.95,1.)*.012/(lnn+.006)*smoothstep(.62,.30,abs(p.x))*sc;c+=vec3(.2,.7,1.)*smoothstep(.26,0.,sy-p.y)*step(p.y,sy)*smoothstep(.55,.3,abs(p.x))*.35*sc;
vec2 cc=vec2(p.x,p.y-T*.6)*26.;vec2 ce=floor(cc),ff=fract(cc)-.5;float hh=h(ce);float zn=smoothstep(0.,.06,p.y-sy)*smoothstep(.55,.05,p.y-sy)*smoothstep(.55,.12,abs(p.x))*sc;float sq=step(max(abs(ff.x),abs(ff.y)),.12+.26*hh)*step(1.-zn*.55,hh);c+=mix(vec3(.25,.80,1.),vec3(.95,1.,1.),hh)*sq*1.1;al=max(al,sq*.5);
float cone=smoothstep(.02,0.,abs(p.x)-(.18+.30*(p.y+.62)/.85))*smoothstep(-.64,-.55,p.y)*smoothstep(sy+.02,sy-.4,p.y);c+=vec3(.15,.6,.95)*cone*.30*en;
float op=smoothstep(0.,.18,T);for(int i=0;i<3;i++){float R0=(.34+.12*float(i))*op;float da=i==1?step(.4,fract(ga*3.82+T*1.5)):1.;c+=vec3(.4,.92,1.)*.0075/(abs(gl-R0)+.006)*da*en;}`,
	rise: `vec2 g=(p-vec2(0.,-.62))*vec2(1.,2.7);float gl=length(g),ga=atan(g.y,g.x);float up=smoothstep(0.,.22,T);float en=1.-smoothstep(.55,.95,T);float sd=abs(p.x);float f=fbm(vec2(p.x*4.,p.y*3.-T*6.))+.5*fbm(vec2(p.x*9.,p.y*7.-T*11.));float w=.46+.10*p.y;float top=mix(-.8,1.05,up);float wall=smoothstep(.30,0.,abs(sd-w-(f-.75)*.22))*smoothstep(top,top-1.7,p.y+(.75-f)*.5)*smoothstep(-.86,-.62,p.y);float x=wall*(.45+f*.75);x*=smoothstep(0.,.4,en*1.4-.4*(1.-f));
vec3 hc=x<.5?mix(vec3(0.),K1,x*2.):mix(K1,K2,(x-.5)*2.);hc+=vec3(1.)*pow(clamp(x,0.,1.),4.)*.7;c=hc*1.25;al=clamp(x*1.2,0.,.93);
float rg=abs(gl-.62*up-(n(vec2(ga*6.,T*3.))-.5)*.08);c+=K1*.013*en/(rg+.010);c+=sparks(p-vec2(0.,.05),3.,K2,.3+.6*up,.011,-T*.25)*en;`,
	'rise-water': `vec2 g=(p-vec2(0.,-.62))*vec2(1.,2.7);float gl=length(g),ga=atan(g.y,g.x);float t=T;float up=sin(clamp(t/.75,0.,1.)*3.1416);float en=1.-smoothstep(.6,.95,t);float x=p.x;float ht=-.66+up*(.42+.55*smoothstep(.22,.56,abs(x))*smoothstep(.95,.6,abs(x))+.16*n(vec2(x*7.+t*2.,3.))+.10*n(vec2(x*19.,t*5.)));float tx=fbm(vec2(x*13.+sin(p.y*5.+t*6.)*.6,p.y*2.6-t*7.));float k=smoothstep(ht,ht-.05,p.y+(tx-.5)*.14)*smoothstep(-.86,-.66,p.y)*smoothstep(.98,.80,abs(x))*(.30+.70*smoothstep(.20,.46,abs(x)))*en;vec3 wc=mix(vec3(.02,.26,.70),vec3(.30,.76,1.),smoothstep(.25,.75,tx));wc=mix(wc,vec3(.95,1.,1.),smoothstep(ht-.14,ht-.02,p.y+(tx-.5)*.10))+smoothstep(.62,.85,tx)*.7;c=mix(c,wc,k*.9);al=max(al,k*.80);
for(int i=0;i<28;i++){vec2 s=h2(vec2(float(i),31.));float sx=(s.x-.5)*1.5;vec2 o=vec2(sx*(.6+t*.7),-.60+(1.5+1.6*s.y)*t-2.6*t*t);vec2 dd=(p-o)/(.009+.017*h(s));float q=(1.-smoothstep(.8,1.,length(dd)))*en*step(.05,t);c=mix(c,mix(vec3(.15,.55,.95),vec3(.95,1.,1.),smoothstep(-.6,.7,dd.y-dd.x*.4)),q);al=max(al,q);}
for(int i=0;i<2;i++){float R0=(.45+.25*float(i))*smoothstep(0.,.5,t-.08*float(i));c+=vec3(.4,.85,1.)*.010*en/(abs(gl-R0)+.008);}`,
	'rise-lightning': `vec2 g=(p-vec2(0.,-.62))*vec2(1.,2.7);float gl=length(g),ga=atan(g.y,g.x);float sd=floor(T*18.);float en=1.-smoothstep(.50,.85,T);float fk=.5+.5*step(.3,h(vec2(sd,3.)));float d1=9.;for(int i=0;i<4;i++){float f=float(i);float s=mod(f,2.)*2.-1.;float x0=s*(.44+.10*floor(f/2.));d1=min(d1,bolt(p,vec2(x0*1.2,.85),vec2(x0,-.62),f*3.1+sd,.13));}
float co=smoothstep(.014,.005,d1)*en*fk;c=mix(c,vec3(1.,1.,.9),co);al=max(al,co);c+=(vec3(1.,.82,.22)*.009/(d1+.010)+vec3(.45,.42,1.)*.020/(d1+.05))*en*fk;
float z=abs(gl-.60*smoothstep(0.,.2,T)-(n(vec2(ga*7.+sd,T))-.5)*.12);c+=vec3(1.,.9,.5)*.010*en/(z+.006);c+=vec3(1.,.95,.6)*.05*(1.-smoothstep(0.,.25,T))/(dot(p,p)+.06);c+=sparks(p,5.,vec3(1.,.95,.5),.2+.7*smoothstep(0.,.5,T),.010,0.)*en;`,
	'rise-grass': `vec2 g=(p-vec2(0.,-.62))*vec2(1.,2.7);float gl=length(g);float en=1.-smoothstep(.60,.95,T);float up=smoothstep(0.,.55,T);
for(int i=0;i<44;i++){float f=float(i);vec2 s=h2(vec2(f,4.));float t=f/44.;float a0=t*22.+T*8.;float y=-.62+1.35*t*up+.1*s.y;float rr=(.42+.20*s.x)*(.5+.5*up);vec2 o=vec2(cos(a0)*rr,y+sin(a0)*rr*.28);float bk=step(0.,sin(a0));vec2 z=rot(a0*1.3+s.y*6.)*(p-o)/(.036+.042*s.y);float body=length(vec2(z.x*.55,z.y*1.25+.12*z.x*z.x))-.62*(1.-.07*z.x*z.x);float k=(1.-smoothstep(-.03,.06,body))*en*smoothstep(0.,.12,T-t*.25)*(1.-.75*bk);vec3 lc=mix(vec3(.07,.42,.13),vec3(.55,.92,.25),s.x);lc=mix(lc,lc*1.5+.12,step(0.,z.y));c=mix(c,lc,k);al=max(al,k);}
for(int i=0;i<3;i++){float f=float(i);float y=-.55+.42*f+(up-.5)*.3;float k=abs(p.y-y-.13*sin(p.x*3.+f*2.+T*6.));c+=vec3(.4,1.,.45)*.0055/(k+.004)*smoothstep(.72,.30,abs(p.x))*en;}
c+=vec3(.4,1.,.45)*.010*en/(abs(gl-.60*smoothstep(0.,.25,T))+.010);`,
	slam: `vec2 g=(p-vec2(0.,-.62))*vec2(1.,2.7);float gl=length(g),ga=atan(g.y,g.x);float t0=max(T-.16,0.);float on=step(.16,T);gr=1.-exp(-t0*8.);fd=1.-smoothstep(.40,.78,t0);im=t0;hit=on;
float gc=cracks(g,.25+.85*gr)*on*fd;c+=K1*gc*1.5;al=max(al,gc*.8);float d=fbm(vec2(cos(ga),sin(ga))*2.4+gl*3.-T*2.)+.3*fbm(p*9.);float k=smoothstep(.34,0.,abs(gl-.95*gr-(d-.6)*.35))*smoothstep(.35,.8,d)*on*fd;c=mix(c,mix(vec3(.35,.24,.17),vec3(.86,.70,.52),d)*fd,k*.8);al=max(al,k*.8);c+=K2*.012*on*fd/(abs(gl-.80*gr)+.012);
for(int i=0;i<8;i++){float x=-.42+.12*float(i);c+=K2*.0014/(abs(p.x-x)+.0015)*smoothstep(.1,.9,p.y+T*2.)*h(vec2(float(i),3.))*(1.-smoothstep(.10,.30,T));}
vec2 r=p-vec2(0.,-.42);` + DEBRIS('vec3(.24,.14,.09)', 'vec3(.80,.56,.36)', 16),
	'trap-seal': `vec2 r=p-vec2(0.,-.18);float l=length(r),an=atan(r.y,r.x);float en=1.-smoothstep(.50,.85,T);float inn=smoothstep(0.,.30,T);float S=mix(1.45,1.,inn);r/=S;l/=S;float sp=(1.-inn)*1.6;
for(int i=0;i<2;i++){float s=i==0?.60:.50;vec2 q=abs(rot((i==0?0.:.5236)+(i==0?sp:-sp))*r);float hx=max(q.x*.866+q.y*.5,q.y)-s;c+=vec3(.80,.50,1.)*.0065/(abs(hx)+.0045)*en*inn;}
c+=vec3(.65,.35,1.)*.0055/(abs(l-.72)+.0045)*en*inn;float tk=step(.72,l)*step(l,.79)*step(.62,fract(an*7.64+T*1.2));c+=vec3(.75,.5,1.)*tk*.9*en*inn;float sm=fbm(r*3.5+T*.9);c+=vec3(.35,.12,.62)*smoothstep(.45,.85,sm)*smoothstep(1.,.3,l)*.8*en;c+=vec3(.8,.6,1.)*.02*smoothstep(.22,.32,T)*(1.-smoothstep(.32,.55,T))/(l*l+.03);`,
	energy: `vec2 b=vec2(0.,-.02);float t=clamp(T/.34,0.,1.);float ar=smoothstep(.30,.38,T);float en=1.-smoothstep(.55,.85,T);
for(int i=0;i<22;i++){float f=float(i)/21.;float tt=t-f*.35;float v=step(0.,tt)*(1.-ar);tt=clamp(tt,0.,1.);vec2 o=mix(A,b,tt)+vec2(-.42*sin(tt*3.14),.10*sin(tt*3.14));float g=.034*(1.-f*.8);vec2 d=p-o;c+=K1*g*g/(dot(d,d)+g*g*.35)*.55*v;c+=vec3(1.)*g*g*.12/(dot(d,d)+g*g*.10)*v*(1.-f);}
vec2 r=p-b;float l=length(r);c+=vec3(1.,.97,.85)*.012*ar*en/(l*l+.010);c+=K1*.045*ar*en/(l*l+.09);
for(int i=0;i<2;i++){float f=float(i);vec2 q=rot(f*1.1-.5)*r*vec2(1.,3.1);float an=atan(q.y,q.x);c+=K1*.011/(abs(length(q)-.46)+.008)*(.25+.95*pow(.5+.5*sin(an+T*13.+f*2.),3.))*ar*en;}
vec2 bx=abs(p-vec2(0.,-.18))-vec2(.375,.53);float bd=abs(length(max(bx,0.))+min(max(bx.x,bx.y),0.)-.02);float ga=atan(p.y+.2,p.x);c+=K2*.007/(bd+.004)*(.35+1.2*pow(.5+.5*cos(ga+T*9.),4.))*ar*en;c+=sparks(r,5.,K2,.15+.5*smoothstep(.32,.7,T),.010,0.)*ar*en;`
};

export const FX_SHADER_IDS = Object.keys(BODIES) as FxShaderId[];

export function fxFragmentSource(id: FxShaderId): string {
	return `${HEAD}${MAIN}${BODIES[id]}\nc=max(c-.02,0.);gl_FragColor=vec4(c,clamp(al,0.,1.));}`;
}
