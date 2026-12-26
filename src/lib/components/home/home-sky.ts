import {
	AdditiveBlending,
	BackSide,
	BufferAttribute,
	BufferGeometry,
	Color,
	Mesh,
	PlaneGeometry,
	Points,
	ShaderMaterial,
	SphereGeometry
} from 'three';
import { TOWN_RADIUS, type TownColor, townUniforms } from './town';

export type DayTime = 'day' | 'dusk' | 'night';

interface Palette {
	/** 하늘 위, 가운데, 지평선 */
	sky: [string, string, string];
	town: Record<TownColor, string>;
	night: number;
	sun: string;
	sunPower: number;
	ambient: string;
	ambientPower: number;
}

export const PALETTES: Record<DayTime, Palette> = {
	day: {
		sky: ['#0a78d1', '#3fb0ee', '#bfe8f7'],
		town: {
			cBlock: '#e9efd9',
			cRoad: '#fbfaf4',
			cMajor: '#ffdb96',
			cPark: '#5fc464',
			cWater: '#1f9fe0',
			cLow: '#8fbfda',
			cHigh: '#fbf7ee',
			cEdge: '#ffffff',
			cGlow: '#24b3c9',
			cWin: '#ffe9ac',
			cSun: '#fff6e2',
			cShade: '#7fa3d4'
		},
		night: 0,
		sun: '#fff6e6',
		sunPower: 2.5,
		ambient: '#dcefff',
		ambientPower: 1.25
	},
	dusk: {
		sky: ['#4a3f9a', '#ee6f7e', '#ffcf8a'],
		town: {
			cBlock: '#f7cdb4',
			cRoad: '#fff0dc',
			cMajor: '#ff9a5c',
			cPark: '#93b061',
			cWater: '#7b6fd0',
			cLow: '#b0709c',
			cHigh: '#ffe6cb',
			cEdge: '#fff3d6',
			cGlow: '#ff6f61',
			cWin: '#ffd06b',
			cSun: '#ffe2b4',
			cShade: '#a47cb8'
		},
		night: 0.45,
		sun: '#ffdcc0',
		sunPower: 2.4,
		ambient: '#f0d4e6',
		ambientPower: 1.2
	},
	night: {
		sky: ['#070b24', '#16245c', '#3f4f9e'],
		town: {
			cBlock: '#24387f',
			cRoad: '#6c87d6',
			cMajor: '#8aa4f5',
			cPark: '#2f8f7c',
			cWater: '#1c4cb4',
			cLow: '#26397f',
			cHigh: '#7e97e6',
			cEdge: '#a9c6ff',
			cGlow: '#5fe0e8',
			cWin: '#ffcf70',
			cSun: '#f0f4ff',
			cShade: '#7c8bd0'
		},
		night: 1,
		sun: '#dbe4ff',
		sunPower: 2.1,
		ambient: '#b9c4f6',
		ambientPower: 1.35
	}
};

export function dayTimeAt(date: Date): DayTime {
	const hour = date.getHours();
	if (hour < 6 || hour >= 19) return 'night';
	return hour < 8 || hour >= 17 ? 'dusk' : 'day';
}

const END = `
#include <colorspace_fragment>
}`;

export function makeSky() {
	const uniforms = {
		a: townUniforms.skyTop,
		b: townUniforms.skyMid,
		c: townUniforms.skyLow,
		night: townUniforms.night,
		time: townUniforms.time
	};
	const material = new ShaderMaterial({
		side: BackSide,
		depthWrite: false,
		uniforms,
		vertexShader: `varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
		fragmentShader: `uniform vec3 a,b,c;uniform float night,time;varying vec3 p;
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+1.),f.x),f.y);}
float fb(vec2 p){return ns(p)*.5+ns(p*2.1)*.27+ns(p*4.3)*.15+ns(p*8.7)*.08;}
void main(){float y=p.y;
vec3 k=y>0.?mix(c,mix(b,a,smoothstep(.07,.34,y)),smoothstep(-.02,.11,y)):mix(c,mix(b,a,smoothstep(.45,1.,-y)),smoothstep(0.,.5,-y));
vec2 q=normalize(p.xz+1e-5)*2.4+vec2(y*5.,-y*4.);
// 구름이 없는 높이와 낮에는 구름·별·오로라를 계산하지 않는다
float band=smoothstep(-.75,-.1,y)*smoothstep(.55,.1,y);
if(band>.01)k=mix(k,mix(vec3(1.),c,.25),smoothstep(.5,.72,fb(q+vec2(time*.012,0.)))*band*.6*(1.-night*.82));
if(night>.01){
vec2 u=vec2(p.x,p.z)/(abs(y)+.25)*26.,i=floor(u);
k+=step(.93,hs(i))*smoothstep(.16,0.,length(fract(u)-.5-(vec2(hs(i+3.),hs(i+7.))-.5)*.6))*night*(.5+.5*sin(time*2.+hs(i)*50.));
float au=smoothstep(.45,.9,ns(normalize(p.xz+1e-5)*3.1+vec2(time*.05,time*.03)))*smoothstep(.02,.16,y)*smoothstep(.5,.16,y);
k+=vec3(.15,.75,.65)*au*.5*smoothstep(.6,1.,night);}
gl_FragColor=vec4(k,1.);${END}`
	});
	const mesh = new Mesh(new SphereGeometry(90, 32, 20), material);
	mesh.renderOrder = -5;
	return { mesh, colors: [uniforms.a.value, uniforms.b.value, uniforms.c.value] };
}

/** 트레이너 발밑의 그림자, 빛 고리, 가는 방향 */
export function makeFootRing() {
	const own = { dir: { value: 0 }, go: { value: 0 } };
	const material = new ShaderMaterial({
		transparent: true,
		depthWrite: false,
		uniforms: {
			...own,
			time: townUniforms.time,
			cGlow: townUniforms.cGlow,
			cEdge: townUniforms.cEdge
		},
		vertexShader: `varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
		fragmentShader: `uniform float time,dir,go;uniform vec3 cGlow,cEdge;varying vec2 p;
void main(){float l=length(p),a=atan(p.x,-p.y);
float ring=smoothstep(.022,0.,abs(l-.4)),dash=smoothstep(.02,0.,abs(l-.49))*step(.45,fract((a+time*.35)*3.8197));
float w=fract(time*.45),pulse=smoothstep(.05,0.,abs(l-.4-w*.5))*(1.-w),fill=smoothstep(.4,0.,l)*.22;
float da=abs(mod(a-dir+3.14159,6.28318)-3.14159),cone=smoothstep(.62,0.,da)*smoothstep(.95,.38,l)*step(.38,l)*go;
float shadow=smoothstep(.13,.02,l)*.42,al=ring*.95+dash*.75+pulse*.55+fill+cone*.55;
gl_FragColor=vec4(mix(mix(cGlow,cEdge,ring*.7),vec3(.03,.08,.16),shadow/(shadow+al+.001)),min(1.,al+shadow));${END}`
	});
	const mesh = new Mesh(new PlaneGeometry(4.4, 4.4), material);
	mesh.rotation.x = -Math.PI / 2;
	mesh.position.y = 0.05;
	mesh.renderOrder = 3;
	return { mesh, ...own };
}

export function makeMotes(count = 150) {
	const at = new Float32Array(count * 3);
	const seed = new Float32Array(count);
	for (let i = 0; i < count; i++) {
		const a = Math.random() * Math.PI * 2;
		const r = 3 + Math.random() * TOWN_RADIUS;
		at.set([Math.cos(a) * r, Math.random() * 7, Math.sin(a) * r], i * 3);
		seed[i] = Math.random();
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(at, 3));
	geometry.setAttribute('s', new BufferAttribute(seed, 1));
	const size = { value: 1 };
	const material = new ShaderMaterial({
		transparent: true,
		depthWrite: false,
		blending: AdditiveBlending,
		uniforms: {
			px: size,
			time: townUniforms.time,
			night: townUniforms.night,
			cWin: townUniforms.cWin
		},
		vertexShader: `attribute float s;uniform float time,px;varying float a;
void main(){vec3 p=position;p.y=mod(p.y+time*(.12+s*.25),7.);p.x+=sin(time*.4+s*30.)*.4;a=sin(p.y/7.*3.1416)*(.4+.6*s);
vec4 m=modelViewMatrix*vec4(p,1.);gl_PointSize=px*(20.+30.*s)/-m.z;gl_Position=projectionMatrix*m;}`,
		fragmentShader: `uniform vec3 cWin;uniform float night;varying float a;
void main(){float l=length(gl_PointCoord-.5);gl_FragColor=vec4(mix(vec3(1.),cWin,night),smoothstep(.5,0.,l)*a*(.35+.55*night));${END}`
	});
	const points = new Points(geometry, material);
	points.renderOrder = 8;
	points.frustumCulled = false;
	return { points, size };
}
