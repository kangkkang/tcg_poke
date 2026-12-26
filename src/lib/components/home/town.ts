import {
	BufferGeometry,
	Color,
	DoubleSide,
	Float32BufferAttribute,
	Group,
	IcosahedronGeometry,
	CylinderGeometry,
	Mesh,
	NotEqualStencilFunc,
	ReplaceStencilOp,
	type Scene,
	ShaderMaterial,
	UniformsLib,
	UniformsUtils,
	Vector2,
	Vector3
} from 'three';

/** 동네가 보이는 반지름과 한 번에 만드는 네모 칸의 너비 */
export const TOWN_RADIUS = 20;
export const CELL = 10.2;
/** 트레이너의 그림자가 닿는 거리 */
export const TRAINER_SHADOW = 3.2;

export type Point = [number, number];
export const FLOOR = { block: 0, park: 1, water: 2, plaza: 3, road: 4, avenue: 5 } as const;

export const TOWN_COLORS = [
	'cBlock',
	'cRoad',
	'cMajor',
	'cPark',
	'cWater',
	'cLow',
	'cHigh',
	'cEdge',
	'cGlow',
	'cWin',
	'cSun',
	'cShade'
] as const;
export type TownColor = (typeof TOWN_COLORS)[number];

const colors = Object.fromEntries(
	TOWN_COLORS.map((name) => [name, { value: new Color() }])
) as Record<TownColor, { value: Color }>;

export const townUniforms = {
	time: { value: 0 },
	night: { value: 0 },
	/** 동네가 솟아오른 정도. 지도를 바꿀 때 0에서 1로 간다 */
	grow: { value: 0 },
	me: { value: new Vector2() },
	toCam: { value: new Vector2(0, 1) },
	/** 카메라를 올려다보는 눈길의 기울기 */
	slope: { value: 0.3 },
	/** 그림자와 비침을 그리는 정도. 느린 기기에서는 0 */
	fine: { value: 1 },
	sunDir: { value: new Vector3(-0.55, 0.66, 0.58).normalize() },
	skyTop: { value: new Color() },
	skyMid: { value: new Color() },
	skyLow: { value: new Color() },
	pads: { value: [new Vector3(), new Vector3()] },
	...colors
};

const HEAD = `uniform float time,night,grow,fine;uniform vec2 me;
uniform vec3 cBlock,cRoad,cMajor,cPark,cWater,cLow,cHigh,cEdge,cGlow,cWin,cSun,cShade,skyTop,skyMid,skyLow,sunDir;`;
const NOISE = `float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+1.),f.x),f.y);}
vec3 skyAt(vec3 r){float y=max(r.y,0.);vec3 k=mix(skyLow,mix(skyMid,skyTop,smoothstep(.2,.8,y)),smoothstep(0.,.3,y));
return mix(k,vec3(1.),smoothstep(.55,.8,ns(r.xz/(y+.35)*1.7+time*.02))*.45*(1.-night*.85));}`;
// 트레이너와 두 건물에서 카메라로 가는 눈길보다 높아지지 않게 지도 건물을 낮춘다
const SPACE = `uniform float grow,slope;uniform vec2 me,toCam;uniform vec3 pads[2];
float under(vec2 d,float r,float wide,float disc){float f=dot(d,toCam)-r,s=abs(dot(d,vec2(toCam.y,-toCam.x)))-r*.7;
float front=mix(9.,.1+slope*max(0.,f-disc*.6),smoothstep(wide+.7,wide,s)*step(-disc-r,f));
return min(front,mix(.05,9.,smoothstep(disc,disc+.9,length(d)-r*.7)));}
float ceilingAt(vec2 p,float r){float h=under(p-me,r,1.1,1.1);for(int i=0;i<2;i++)h=min(h,under(p-pads[i].xy,r,1.5,1.35));return h;}
float rise(vec2 p){return grow*smoothstep(${(TOWN_RADIUS - 1).toFixed(1)},${(TOWN_RADIUS - 7).toFixed(1)},distance(p,me));}`;
const SHADOW_VERTEX = `
#include <common>
#include <shadowmap_pars_vertex>
`;
// three의 그림자 계산이 쓰는 이름에 맞춘다
const castAt = (normal: string) => `vec3 transformedNormal=normalize((viewMatrix*vec4(${normal},0.)).xyz);
#include <shadowmap_vertex>
`;
const SHADOW_FRAGMENT = `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
`;
const SUNLIT = `vec3 sunlit(vec3 c,float facing){return c*mix(cShade,cSun,facing);}
`;
const END = `
#include <colorspace_fragment>
}`;

const withLights = () => ({ ...UniformsUtils.clone(UniformsLib.lights), ...townUniforms });

const floorMaterial = new ShaderMaterial({
	uniforms: withLights(),
	lights: true,
	transparent: true,
	depthWrite: false,
	side: DoubleSide,
	vertexShader: `${SHADOW_VERTEX}attribute vec3 k;varying vec3 vk;varying vec2 w;
void main(){vk=k;w=position.xz;vec4 worldPosition=vec4(position,1.);
${castAt('vec3(0.,1.,0.)')}gl_Position=projectionMatrix*viewMatrix*worldPosition;}`,
	fragmentShader: `${SHADOW_FRAGMENT}${HEAD}${SUNLIT}${NOISE}varying vec3 vk;varying vec2 w;
void main(){
// 그림자를 드리우는 것은 트레이너뿐이라 그 둘레에서만 계산한다
float sun=fine>.5&&distance(w,me)<${TRAINER_SHADOW.toFixed(1)}?getShadowMask():1.;
float t=floor(vk.x+.5);vec3 c=cBlock;float a=.8,gloss=0.;
if(t<.5){vec2 g=abs(fract(w*1.5)-.5);c*=.955+.075*ns(w*.55)+.03*step(.47,max(g.x,g.y));c=mix(c,cPark,.16*smoothstep(.45,.8,ns(w*.32+7.)));}
else if(t<1.5){float n=ns(w*2.6);c=cPark*(.84+.2*n+.16*step(.5,fract((w.x+w.y)*.55))*.35+.1*ns(w*13.));a=.92;}
else if(t<2.5){a=.93;gloss=1.;}
else if(t<3.5){vec2 g=abs(fract(w*2.4)-.5);c=mix(cBlock,cMajor,.4)*(1.-.07*step(.44,max(g.x,g.y)));a=.88;}
else{bool mj=t>4.5;c=mj?cMajor:cRoad;a=mj?.98:.92;float e=abs(vk.y);
if(mj){c=mix(c,vec3(1.),smoothstep(.06,.03,e)*step(.5,fract(vk.z*1.3))*.8);
float f=fract(vk.z*.16-time*.22);c+=cGlow*smoothstep(.9,1.,f)*smoothstep(.34,0.,abs(e-.42))*(.2+1.5*night);}
c=mix(c,cEdge,smoothstep(.84,.95,e)*.65);}
if(gloss>.5){vec2 q=w*1.5+vec2(time*.22,time*.13);float e=.12;
float n0=ns(q)+.5*ns(q*2.7-time*.3),nx=ns(q+vec2(e,0.))+.5*ns((q+vec2(e,0.))*2.7-time*.3),nz=ns(q+vec2(0.,e))+.5*ns((q+vec2(0.,e))*2.7-time*.3);
vec3 n=normalize(vec3((n0-nx)*.9,1.,(n0-nz)*.9)),v=normalize(cameraPosition-vec3(w.x,0.,w.y)),r=reflect(-v,n);
float fr=.18+.72*pow(1.-max(dot(v,n),0.),2.4);
c=sunlit(cWater*(.72+.3*n0),sun);c=mix(c,skyAt(r),fr*fine);
c+=cSun*pow(max(dot(r,normalize(sunDir)),0.),90.)*1.6*fine*sun;
c+=cEdge*smoothstep(1.13,1.2,n0)*.4;}
else c=sunlit(c,sun);
float d=distance(w,me),ring=mod(time*4.2,${(TOWN_RADIUS + 14).toFixed(1)});
float r=smoothstep(1.3,0.,abs(d-ring))*step(d,ring+.1)+smoothstep(.12,0.,abs(d-ring));
c+=cGlow*r*(.12+.2*night);a=min(1.,a+r*.1);
a*=grow*smoothstep(${TOWN_RADIUS.toFixed(1)},${(TOWN_RADIUS - 7.5).toFixed(1)},d+ns(w*.7)*2.2-1.);
if(a<.004)discard;gl_FragColor=vec4(c,a);${END}`
});

const BUILDING_SHAPE = `attribute vec4 k;attribute vec2 c;
vec3 stand(){float h=max(.03,min(k.w*rise(c),ceilingAt(c,k.z)))/k.w;return vec3(position.x,position.y*h,position.z);}`;
const buildingMaterial = new ShaderMaterial({
	uniforms: townUniforms,
	transparent: true,
	vertexShader: `${SPACE}${BUILDING_SHAPE}attribute vec3 n;varying vec4 vk;varying vec3 vn,vp;varying vec2 vc;varying float g,vt;
void main(){vk=k;vn=n;vc=c;g=rise(c);vt=position.y/k.w;vp=stand();gl_Position=projectionMatrix*viewMatrix*vec4(vp,1.);}`,
	fragmentShader: `${HEAD}${SUNLIT}${NOISE}varying vec4 vk;varying vec3 vn,vp;varying vec2 vc;varying float g,vt;
vec3 paint(float r){if(r<.2)return vec3(1.,.56,.45);if(r<.38)return vec3(.42,.80,.72);if(r<.56)return vec3(1.,.87,.62);if(r<.7)return vec3(.47,.70,.93);if(r<.82)return vec3(.74,.66,.92);return vec3(.98,.95,.9);}
void main(){
vec3 n=normalize(vn),v=normalize(cameraPosition-vp);vec2 id=floor(vc*8.+.137);
vec3 tone=paint(hs(id+3.7))*mix(vec3(1.),cHigh,.35+.65*night);
float facing=max(0.,dot(n,normalize(sunDir)));float top=step(.5,vn.y);vec3 c;
if(top<.5){
c=mix(cLow,cHigh,clamp(vp.y/1.3,0.,1.));c=mix(c,tone,.3);
vec2 q=vec2(vk.y*6.,vp.y*6.6),f=fract(q),i=floor(q);
float w=step(.2,f.x)*step(f.x,.8)*step(.24,f.y)*step(f.y,.78)*step(.35,q.y)*step(vt,.93);
c=sunlit(c*(.8+.2*smoothstep(0.,.5,vp.y)),smoothstep(0.,.55,facing));
vec3 r=reflect(-v,n);r.y=abs(r.y)*.8+.12;float fr=.42+.5*pow(1.-abs(dot(v,n)),2.);
vec3 glass=mix(cLow*.62,skyAt(r)*mix(cShade,cSun,.6),fr*mix(.6,1.,fine));
glass+=cSun*pow(max(dot(r,normalize(sunDir)),0.),24.)*.7*fine;
c=mix(c,glass,w*(.85-.45*night));
c+=cWin*w*step(.5,hs(i+id))*night*(.85+.15*sin(time*1.4+hs(i)*40.));
c+=cGlow*.2*exp(-vp.y*7.)*night;c=mix(c,cEdge*mix(cShade,cSun,.7),step(1.-.035/max(vk.w,.1),vt)*.7);}
else{c=mix(cHigh,tone,.82);vec2 p=abs(fract(vp.xz*2.2)-.5);c*=.97+.05*step(.46,max(p.x,p.y));
c=mix(c,cEdge,.5*smoothstep(.40,.45,max(abs(vk.x),abs(vk.y))));c=sunlit(c,1.);}
float a=mix(.88,.96,top)*smoothstep(0.,.35,g);
if(a<.01)discard;gl_FragColor=vec4(c,a);${END}`
});

const TREE_SHAPE = `attribute vec2 c;uniform float time;
vec3 stand(){float s=rise(c)*mix(.2,1.,smoothstep(.1,.7,ceilingAt(c,0.)));vec3 b=vec3(c.x,0.,c.y);vec3 p=b+(position-b)*max(.001,s);
p.x+=sin(time*1.3+c.x*3.)*.02*position.y;return p;}`;
const treeMaterial = new ShaderMaterial({
	uniforms: townUniforms,
	vertexShader: `${SPACE}${TREE_SHAPE}attribute vec3 n;varying vec3 vn;varying float y;varying vec2 vc;
void main(){vn=n;vc=c;y=position.y;gl_Position=projectionMatrix*viewMatrix*vec4(stand(),1.);}`,
	fragmentShader: `${HEAD}${SUNLIT}${NOISE}varying vec3 vn;varying float y;varying vec2 vc;
void main(){float l=.5+.5*dot(normalize(vn),normalize(sunDir));float r=hs(floor(vc*8.));
vec3 leaf=cPark*mix(vec3(.62,.82,.66),vec3(1.,.95,.6),r*.8);
vec3 c=y<.1?vec3(.5,.34,.24):leaf*mix(.72,1.12,smoothstep(.35,.8,l));
gl_FragColor=vec4(sunlit(c,smoothstep(.3,.75,l)),1.);${END}`
});

/**
 * 건물 옆 바닥의 그늘. 해가 움직이지 않으므로 모양을 미리 만들어 한 색으로 칠한다.
 * 겹친 곳이 더 어두워지지 않게 한 번 칠한 자리는 스텐실로 막는다.
 */
const shadeMaterial = new ShaderMaterial({
	uniforms: townUniforms,
	transparent: true,
	depthWrite: false,
	side: DoubleSide,
	stencilWrite: true,
	stencilRef: 1,
	stencilFunc: NotEqualStencilFunc,
	stencilZPass: ReplaceStencilOp,
	vertexShader: `${SPACE}uniform vec3 sunDir;attribute vec4 k;attribute vec2 c;varying vec2 w;
void main(){float h=max(.03,min(k.w*rise(c),ceilingAt(c,k.z)));w=position.xz-sunDir.xz/sunDir.y*h*k.x;
gl_Position=projectionMatrix*viewMatrix*vec4(w.x,.03,w.y,1.);}`,
	fragmentShader: `${HEAD}varying vec2 w;
void main(){float a=.42*grow*smoothstep(${(TOWN_RADIUS - 2).toFixed(1)},${(TOWN_RADIUS - 8).toFixed(1)},distance(w,me));
if(a<.01)discard;gl_FragColor=vec4(cShade*mix(.62,.3,night),a);${END}`
});

const flat = (g: BufferGeometry) => (g.index ? g.toNonIndexed() : g);
const TREE_PARTS = [
	{ g: flat(new CylinderGeometry(0.03, 0.04, 0.1, 5)), y: 0.05 },
	{ g: flat(new IcosahedronGeometry(0.2, 1)), y: 0.3 },
	{ g: flat(new IcosahedronGeometry(0.13, 1)), y: 0.5 }
];

/** 네모 칸 하나의 바닥, 건물, 나무를 모아 그림 세 장으로 만든다 */
export class CellBuilder {
	#floor = { p: [] as number[], k: [] as number[] };
	#walls = { p: [] as number[], k: [] as number[], c: [] as number[], n: [] as number[] };
	#trees = { p: [] as number[], c: [] as number[], n: [] as number[] };
	#shade = { p: [] as number[], k: [] as number[], c: [] as number[] };

	/** 세 점씩 묶인 삼각형들을 바닥에 깐다 */
	ground(points: Point[], y: number, kind: number) {
		for (const [x, z] of points) {
			this.#floor.p.push(x, y, z);
			this.#floor.k.push(kind, 0, 0);
		}
	}

	quad(q: Point[], y: number, kind: number) {
		this.ground([q[0], q[2], q[1], q[0], q[3], q[2]], y, kind);
	}

	/** 길 한 토막. 양 끝의 왼쪽·오른쪽 점과 길을 따라 온 거리를 받는다 */
	road(a: [Point, Point], b: [Point, Point], from: number, to: number, y: number, kind: number) {
		const v = [
			[...a[0], 1, from],
			[...a[1], -1, from],
			[...b[1], -1, to],
			[...b[0], 1, to]
		];
		for (const i of [0, 2, 1, 0, 3, 2]) {
			this.#floor.p.push(v[i][0], y, v[i][1]);
			this.#floor.k.push(kind, v[i][2], v[i][3]);
		}
	}

	/** x가 1이면 건물 높이만큼 해의 반대쪽으로 밀린 점 */
	#cast(points: [Point, 0 | 1][], height: number, center: Point, reach: number) {
		for (const [[x, z], far] of points) {
			this.#shade.p.push(x, 0, z);
			this.#shade.k.push(far, 0, reach, height);
			this.#shade.c.push(...center);
		}
	}

	#put(x: number, y: number, z: number, n: number[], center: Point, k: number[]) {
		this.#walls.p.push(x, y, z);
		this.#walls.n.push(...n);
		this.#walls.c.push(...center);
		this.#walls.k.push(...k);
	}

	walls(ring: Point[], height: number, center: Point, reach: number) {
		let along = 0;
		for (let i = 0; i < ring.length; i++) {
			const a = ring[i];
			const b = ring[(i + 1) % ring.length];
			const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
			if (length < 1e-4) continue;
			const n = [(b[1] - a[1]) / length, 0, -(b[0] - a[0]) / length];
			for (const [p, y, u] of [
				[a, 0, 0],
				[b, height, length],
				[b, 0, length],
				[a, 0, 0],
				[a, height, 0],
				[b, height, length]
			] as [Point, number, number][]) {
				this.#put(p[0], y, p[1], n, center, [0, along + u, reach, height]);
			}
			along += length;
			this.#cast(
				[
					[a, 0],
					[b, 0],
					[b, 1],
					[a, 0],
					[b, 1],
					[a, 1]
				],
				height,
				center,
				reach
			);
		}
	}

	/** 지붕. edge가 있으면 가장자리를 밝게 그린다 */
	roof(points: Point[], height: number, center: Point, reach: number, edge?: Point[]) {
		for (let t = 0; t < points.length; t += 3) {
			const [a, b, c] = [points[t], points[t + 1], points[t + 2]];
			// 위에서 보이는 면이 앞이 되게 맞춘다
			const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0;
			for (const i of up ? [t, t + 1, t + 2] : [t, t + 2, t + 1]) {
				const [x, z] = points[i];
				this.#put(x, height, z, [0, 1, 0], center, [...(edge?.[i] ?? [0, 0]), reach, height]);
			}
		}
		this.#cast(
			points.map((p) => [p, 1]),
			height,
			center,
			reach
		);
	}

	box(q: Point[], height: number) {
		const center: Point = [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2];
		const corner: Point[] = [
			[-0.5, -0.5],
			[0.5, -0.5],
			[0.5, 0.5],
			[-0.5, 0.5]
		];
		const order = [0, 2, 1, 0, 3, 2];
		const reach = Math.hypot(q[0][0] - center[0], q[0][1] - center[1]) * 0.8;
		this.walls(q, height, center, reach);
		this.roof(
			order.map((i) => q[i]),
			height,
			center,
			reach,
			order.map((i) => corner[i])
		);
	}

	tree(x: number, z: number, size: number) {
		for (const { g, y } of TREE_PARTS) {
			const p = g.attributes.position;
			const n = g.attributes.normal;
			for (let i = 0; i < p.count; i++) {
				this.#trees.p.push(x + p.getX(i) * size, (y + p.getY(i)) * size, z + p.getZ(i) * size);
				this.#trees.n.push(n.getX(i), n.getY(i), n.getZ(i));
				this.#trees.c.push(x, z);
			}
		}
	}

	build(): Group {
		const group = new Group();
		const add = (
			p: number[],
			extra: Record<string, [number[], number]>,
			material: ShaderMaterial,
			order: number
		) => {
			if (p.length === 0) return;
			const g = new BufferGeometry();
			g.setAttribute('position', new Float32BufferAttribute(p, 3));
			for (const [name, [data, size]] of Object.entries(extra)) {
				g.setAttribute(name, new Float32BufferAttribute(data, size));
			}
			const mesh = new Mesh(g, material);
			mesh.renderOrder = order;
			mesh.frustumCulled = false;
			mesh.receiveShadow = material === floorMaterial;
			group.add(mesh);
		};
		const { p, k, c, n } = this.#walls;
		add(this.#trees.p, { c: [this.#trees.c, 2], n: [this.#trees.n, 3] }, treeMaterial, 0);
		add(this.#floor.p, { k: [this.#floor.k, 3] }, floorMaterial, 1);
		add(this.#shade.p, { k: [this.#shade.k, 4], c: [this.#shade.c, 2] }, shadeMaterial, 1.5);
		add(p, { k: [k, 4], c: [c, 2], n: [n, 3] }, buildingMaterial, 2);
		return group;
	}
}

/** 어떤 지도로 칸을 채울지. 아직 자료가 없으면 null을 돌려준다 */
export interface TownSource {
	cell(ci: number, cj: number): CellBuilder | null;
	/** 지도가 필요한 자리를 알린다 */
	near?(x: number, z: number): void;
}

/** 트레이너 둘레의 칸을 만들고 멀어진 칸을 지운다 */
export class Town {
	#scene: Scene;
	#source: TownSource;
	#cells = new Map<string, { group: Group; x: number; z: number }>();

	constructor(scene: Scene, source: TownSource) {
		this.#scene = scene;
		this.#source = source;
	}

	get source() {
		return this.#source;
	}

	use(source: TownSource) {
		for (const key of [...this.#cells.keys()]) this.#remove(key);
		this.#source = source;
		townUniforms.grow.value = 0;
	}

	update(x: number, z: number, dt: number) {
		this.#source.near?.(x, z);
		let missing = 0;
		let budget = 2;
		const ci = Math.floor(x / CELL);
		const cj = Math.floor(z / CELL);
		// 가까운 칸부터 만든다
		for (const [a, b] of AROUND) {
			const cx = (ci + a + 0.5) * CELL;
			const cz = (cj + b + 0.5) * CELL;
			if (Math.hypot(cx - x, cz - z) > TOWN_RADIUS + CELL * 0.62) continue;
			const key = `${ci + a},${cj + b}`;
			if (this.#cells.has(key)) continue;
			const cell = budget-- > 0 ? this.#source.cell(ci + a, cj + b) : null;
			if (!cell) {
				missing++;
				continue;
			}
			const group = cell.build();
			this.#cells.set(key, { group, x: cx, z: cz });
			this.#scene.add(group);
		}
		for (const [key, cell] of this.#cells) {
			if (Math.hypot(cell.x - x, cell.z - z) > TOWN_RADIUS + CELL * 1.3) this.#remove(key);
		}
		const grow = townUniforms.grow;
		if (missing === 0 || grow.value > 0) grow.value = Math.min(1, grow.value + dt * 0.8);
	}

	#remove(key: string) {
		const cell = this.#cells.get(key);
		if (!cell) return;
		this.#scene.remove(cell.group);
		for (const child of cell.group.children) (child as Mesh).geometry.dispose();
		this.#cells.delete(key);
	}

	dispose() {
		for (const key of [...this.#cells.keys()]) this.#remove(key);
		// 재질은 계속 쓰지만, 놓아주지 않으면 지난 화면이 메모리에 남는다
		for (const m of [floorMaterial, shadeMaterial, buildingMaterial, treeMaterial]) m.dispose();
	}
}

const AROUND: Point[] = [];
for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) AROUND.push([a, b]);
AROUND.sort((p, q) => Math.hypot(...p) - Math.hypot(...q));
