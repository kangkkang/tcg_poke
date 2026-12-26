import {
	BufferGeometry,
	Color,
	DoubleSide,
	Float32BufferAttribute,
	Group,
	IcosahedronGeometry,
	CylinderGeometry,
	Mesh,
	type Scene,
	ShaderMaterial,
	Vector2,
	Vector3
} from 'three';

/** 동네가 보이는 반지름과 한 번에 만드는 네모 칸의 너비 */
export const TOWN_RADIUS = 17;
export const CELL = 10.2;

export type Point = [number, number];
export const FLOOR = { block: 0, park: 1, water: 2, plaza: 3, road: 4, avenue: 5 } as const;

export const TOWN_COLORS = [
	'cLand',
	'cBlock',
	'cRoad',
	'cMajor',
	'cPark',
	'cWater',
	'cLow',
	'cHigh',
	'cEdge',
	'cGlow',
	'cWin'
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
	pads: { value: [new Vector3(), new Vector3()] },
	...colors
};

const HEAD = `uniform float time,night,grow;uniform vec2 me,toCam;uniform vec3 pads[2],cLand,cBlock,cRoad,cMajor,cPark,cWater,cLow,cHigh,cEdge,cGlow,cWin;`;
const NOISE = `float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+1.),f.x),f.y);}`;
// 트레이너와 두 건물을 가리는 지도 건물은 낮춘다
const SPACE = `float clearOf(vec2 p){vec2 q=p-me;float f=dot(q,toCam),sd=abs(dot(q,vec2(toCam.y,-toCam.x)));
float k=smoothstep(1.3,3.,length(q))*(1.-smoothstep(-.6,1.2,f)*smoothstep(4.4,2.6,sd));
for(int i=0;i<2;i++)k*=smoothstep(1.7,2.9,distance(p,pads[i].xy));return k;}
float rise(vec2 p){return grow*smoothstep(${(TOWN_RADIUS - 1).toFixed(1)},${(TOWN_RADIUS - 7).toFixed(1)},distance(p,me));}`;
const END = `
#include <colorspace_fragment>
}`;

const floorMaterial = new ShaderMaterial({
	uniforms: townUniforms,
	transparent: true,
	depthWrite: false,
	side: DoubleSide,
	vertexShader: `attribute vec3 k;varying vec3 vk;varying vec2 w;
void main(){vk=k;w=position.xz;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
	fragmentShader: `${HEAD}${NOISE}varying vec3 vk;varying vec2 w;
void main(){
float t=floor(vk.x+.5);vec3 c=cBlock;float a=.55;
if(t<.5){}
else if(t<1.5){c=cPark*(.86+.28*ns(w*3.));a=.8;}
else if(t<2.5){float n=ns(w*1.6+vec2(time*.25,time*.1))+.5*ns(w*3.7-vec2(time*.2,0.));float s=smoothstep(.93,1.,n)*(1.-smoothstep(1.,1.06,n));c=cWater*(.9+.18*n)+s*.35;a=.86;}
else if(t<3.5){c=mix(cBlock,cGlow,.18);a=.62;}
else{bool mj=t>4.5;c=mj?cMajor:cRoad;a=mj?.95:.8;float e=abs(vk.y);
if(mj){c=mix(c,cGlow,smoothstep(.06,.03,e)*step(.5,fract(vk.z*1.3))*.55);
float f=fract(vk.z*.16-time*.22);c+=cGlow*smoothstep(.9,1.,f)*smoothstep(.34,0.,abs(e-.42))*(.35+1.5*night);}
c=mix(c,cEdge,smoothstep(.86,.98,e)*.6);}
float d=distance(w,me),ring=mod(time*4.2,${(TOWN_RADIUS + 14).toFixed(1)});
float r=smoothstep(1.3,0.,abs(d-ring))*step(d,ring+.1)+smoothstep(.12,0.,abs(d-ring));
c+=cGlow*r*.32;a+=r*.12;
a*=grow*smoothstep(${TOWN_RADIUS.toFixed(1)},${(TOWN_RADIUS - 7.5).toFixed(1)},d+ns(w*.7)*2.2-1.);
if(a<.004)discard;gl_FragColor=vec4(c,a);${END}`
});

const buildingMaterial = new ShaderMaterial({
	uniforms: townUniforms,
	transparent: true,
	side: DoubleSide,
	vertexShader: `uniform float grow;uniform vec2 me,toCam;uniform vec3 pads[2];${SPACE}
attribute vec4 k;attribute vec2 c;attribute vec3 n;varying vec4 vk;varying vec3 vn,vp;varying vec2 vc;varying float g,vt;
void main(){vk=k;vn=n;vc=c;g=rise(c);vt=position.y/k.w;
float h=max(.03,g*mix(.07,1.,clearOf(c)));vp=vec3(position.x,position.y*h,position.z);gl_Position=projectionMatrix*viewMatrix*vec4(vp,1.);}`,
	fragmentShader: `${HEAD}${NOISE}varying vec4 vk;varying vec3 vn,vp;varying vec2 vc;varying float g,vt;
void main(){
vec3 v=normalize(cameraPosition-vp);float l=.62+.38*max(0.,dot(vn,normalize(vec3(.5,.8,.35))));
vec3 c=mix(cLow,cHigh,clamp(vp.y/1.5,0.,1.))*l;c+=cEdge*pow(1.-abs(dot(v,vn)),2.5)*.35;
float top=step(.5,vn.y);
if(top<.5){vec2 q=vec2(vk.y*7.,vp.y*8.),f=fract(q),i=floor(q);
float w=step(.24,f.x)*step(f.x,.76)*step(.28,f.y)*step(f.y,.74)*step(.6,q.y)*step(vt,.93);
float on=step(.52,hs(i+floor(vc*8.+.137)));
c=mix(c,cHigh*1.08,w*.35*(1.-night));c+=cWin*w*on*night*(.8+.2*sin(time*1.4+hs(i)*40.));
c+=cGlow*.22*exp(-vp.y*7.)*(.3+night);c+=cEdge*.3*step(1.-.03/max(vk.w,.1),vt);}
else c=mix(c,cEdge,.12)+cEdge*.35*smoothstep(.40,.47,max(abs(vk.x),abs(vk.y)));
float a=mix(.7,.9,top)*g*smoothstep(${(TOWN_RADIUS - 1).toFixed(1)},${(TOWN_RADIUS - 6).toFixed(1)},distance(vc,me));
if(a<.01)discard;gl_FragColor=vec4(c,a);${END}`
});

const treeMaterial = new ShaderMaterial({
	uniforms: townUniforms,
	vertexShader: `uniform float time,grow;uniform vec2 me,toCam;uniform vec3 pads[2];${SPACE}
attribute vec2 c;attribute vec3 n;varying vec3 vn;varying float y;
void main(){float s=rise(c)*mix(.25,1.,clearOf(c));vec3 b=vec3(c.x,0.,c.y);vec3 p=b+(position-b)*max(.001,s);
p.x+=sin(time*1.3+c.x*3.)*.02*position.y;vn=n;y=position.y;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
	fragmentShader: `${HEAD}varying vec3 vn;varying float y;
void main(){float l=.5+.5*dot(vn,normalize(vec3(.5,.8,.35)));
vec3 c=y<.1?vec3(.45,.3,.2)*(1.-.5*night):cPark*mix(.62,1.12,smoothstep(.3,.75,l));gl_FragColor=vec4(c,1.);${END}`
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

	#put(x: number, y: number, z: number, n: number[], center: Point, k: number[]) {
		this.#walls.p.push(x, y, z);
		this.#walls.n.push(...n);
		this.#walls.c.push(...center);
		this.#walls.k.push(...k);
	}

	walls(ring: Point[], height: number, center: Point) {
		let along = 0;
		for (let i = 0; i < ring.length; i++) {
			const a = ring[i];
			const b = ring[(i + 1) % ring.length];
			const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
			if (length < 1e-4) continue;
			const n = [(b[1] - a[1]) / length, 0, -(b[0] - a[0]) / length];
			for (const [p, y, u] of [
				[a, 0, 0],
				[b, 0, length],
				[b, height, length],
				[a, 0, 0],
				[b, height, length],
				[a, height, 0]
			] as [Point, number, number][]) {
				this.#put(p[0], y, p[1], n, center, [0, along + u, 0, height]);
			}
			along += length;
		}
	}

	/** 지붕. edge가 있으면 가장자리를 밝게 그린다 */
	roof(points: Point[], height: number, center: Point, edge?: Point[]) {
		points.forEach(([x, z], i) =>
			this.#put(x, height, z, [0, 1, 0], center, [...(edge?.[i] ?? [0, 0]), 0, height])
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
		this.walls(q, height, center);
		this.roof(
			order.map((i) => q[i]),
			height,
			center,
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
			group.add(mesh);
		};
		const { p, k, c, n } = this.#walls;
		add(this.#trees.p, { c: [this.#trees.c, 2], n: [this.#trees.n, 3] }, treeMaterial, 0);
		add(this.#floor.p, { k: [this.#floor.k, 3] }, floorMaterial, 1);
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
		this.dispose();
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
	}
}

const AROUND: Point[] = [];
for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) AROUND.push([a, b]);
AROUND.sort((p, q) => Math.hypot(...p) - Math.hypot(...q));
