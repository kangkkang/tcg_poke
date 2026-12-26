import {
	BoxGeometry,
	type BufferGeometry,
	CanvasTexture,
	CapsuleGeometry,
	Color,
	ConeGeometry,
	CylinderGeometry,
	DoubleSide,
	DynamicDrawUsage,
	ExtrudeGeometry,
	Group,
	IcosahedronGeometry,
	InstancedMesh,
	LatheGeometry,
	type Material,
	type Object3D,
	Matrix4,
	Mesh,
	MeshStandardMaterial,
	PlaneGeometry,
	ShaderMaterial,
	Shape,
	ShapeGeometry,
	SphereGeometry,
	SRGBColorSpace,
	TorusGeometry,
	Vector2
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { townUniforms } from './town';

const COLORS = {
	cream: '#fff4e0',
	stone: '#e8ddca',
	red: '#e0452f',
	deepRed: '#a82c20',
	gold: '#ffbf3f',
	sea: '#1796a5',
	deepSea: '#0d5a66',
	wood: '#c98450',
	dark: '#27324d',
	leaf: '#58b35c'
};

const paint = (color: string, extra: Partial<MeshStandardMaterial> = {}) => {
	const material = new MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.02 });
	return Object.assign(material, extra);
};

/** 밤이 되면 빛나는 재질. 밝기는 매 순간 밤의 정도에 맞춘다 */
class Lamps {
	#list: { material: MeshStandardMaterial; day: number; night: number }[] = [];

	add(color: string, day: number, night: number, map?: CanvasTexture): MeshStandardMaterial {
		const material = new MeshStandardMaterial({
			color: map ? '#fff' : color,
			map: map ?? null,
			emissive: new Color(map ? '#fff' : color),
			emissiveMap: map ?? null,
			roughness: 0.5
		});
		this.#list.push({ material, day, night });
		return material;
	}

	update() {
		const k = townUniforms.night.value;
		for (const { material, day, night } of this.#list) {
			material.emissiveIntensity = day + (night - day) * k;
		}
	}
}

function piece(geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0): Mesh {
	const mesh = new Mesh(geometry, material);
	mesh.position.set(x, y, z);
	mesh.renderOrder = 4;
	mesh.castShadow = true;
	mesh.receiveShadow = true;
	return mesh;
}

function drawing(
	width: number,
	height: number,
	draw: (x: CanvasRenderingContext2D) => void
): CanvasTexture {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	draw(canvas.getContext('2d')!);
	const texture = new CanvasTexture(canvas);
	texture.colorSpace = SRGBColorSpace;
	texture.anisotropy = 4;
	return texture;
}

export interface Landmark {
	group: Group;
	/** 매 순간 움직이는 부분 */
	animate: (t: number) => void;
	dispose: () => void;
}

const END = `
#include <colorspace_fragment>
}`;

const glow = (color: string, fragment: string) =>
	new ShaderMaterial({
		transparent: true,
		depthWrite: false,
		side: DoubleSide,
		uniforms: {
			col: { value: new Color(color) },
			time: townUniforms.time,
			night: townUniforms.night
		},
		vertexShader: `varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
		fragmentShader: `uniform vec3 col;uniform float time,night;varying vec2 q;void main(){${fragment}${END}`
	});

/** 떠 있는 두 단 받침. 테두리가 빛나고 위로 옅은 빛이 퍼진다 */
function makeBase(color: string, lamps: Lamps): Group {
	const group = new Group();
	const tiles = drawing(512, 512, (x) => {
		x.fillStyle = '#efe6d4';
		x.fillRect(0, 0, 512, 512);
		x.strokeStyle = '#d6c8ae';
		x.lineWidth = 3;
		for (let r = 46; r < 256; r += 42) {
			x.beginPath();
			x.arc(256, 256, r, 0, 7);
			x.stroke();
			const n = Math.round(r / 9);
			for (let k = 0; k < n; k++) {
				const a = ((k + (r % 84 ? 0.5 : 0)) / n) * Math.PI * 2;
				x.beginPath();
				x.moveTo(256 + Math.cos(a) * r, 256 + Math.sin(a) * r);
				x.lineTo(256 + Math.cos(a) * (r + 42), 256 + Math.sin(a) * (r + 42));
				x.stroke();
			}
		}
	});
	const top = new MeshStandardMaterial({ map: tiles, roughness: 0.8 });
	const side = paint(COLORS.stone);
	const beam = piece(
		new CylinderGeometry(1.12, 1.16, 1.5, 48, 1, true),
		glow(color, `gl_FragColor=vec4(col+.2,pow(1.-q.y,2.6)*(.13+.24*night));`),
		0,
		0.95
	);
	beam.renderOrder = 6;
	beam.castShadow = false;
	group.add(
		piece(new CylinderGeometry(1.24, 1.3, 0.07, 64), paint('#cfc3ad'), 0, 0.05),
		piece(new CylinderGeometry(1.17, 1.17, 0.08, 64), [side, top, side] as unknown as Material, 0, 0.12),
		piece(
			new TorusGeometry(1.225, 0.022, 8, 80).rotateX(Math.PI / 2),
			lamps.add(color, 0.55, 1.6),
			0,
			0.105
		),
		beam
	);
	return group;
}

/** 움직이지 않는 조각을 재질마다 하나로 합쳐 그리는 횟수를 줄인다 */
function bake(group: Group, moving: Object3D[]) {
	group.updateMatrixWorld(true);
	const skip = new Set<Object3D>();
	for (const part of moving) part.traverse((o) => skip.add(o));
	const byLook = new Map<string, Mesh[]>();
	group.traverse((o) => {
		const mesh = o as Mesh;
		if (!mesh.isMesh || skip.has(mesh) || Array.isArray(mesh.material)) return;
		const key = `${mesh.material.uuid}/${mesh.castShadow}/${mesh.renderOrder}`;
		byLook.set(key, [...(byLook.get(key) ?? []), mesh]);
	});
	for (const meshes of byLook.values()) {
		if (meshes.length < 2) continue;
		const parts = meshes.map((mesh) => {
			const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
			for (const name of Object.keys(g.attributes)) {
				if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
			}
			return g.applyMatrix4(mesh.matrixWorld);
		});
		const merged = piece(mergeGeometries(parts), meshes[0].material as Material);
		merged.castShadow = meshes[0].castShadow;
		merged.renderOrder = meshes[0].renderOrder;
		for (const g of parts) g.dispose();
		for (const mesh of meshes) {
			mesh.geometry.dispose();
			mesh.removeFromParent();
		}
		group.add(merged);
	}
}

function disposeGroup(group: Group) {
	group.traverse((o) => {
		const mesh = o as Mesh;
		if (!mesh.isMesh) return;
		mesh.geometry.dispose();
		if ((mesh as InstancedMesh).isInstancedMesh) (mesh as InstancedMesh).dispose();
		for (const m of [mesh.material].flat()) {
			(m as MeshStandardMaterial).map?.dispose();
			m.dispose();
		}
	});
}

const lathe = (profile: [number, number][], from = 0, sweep = Math.PI * 2) =>
	new LatheGeometry(
		profile.map(([r, y]) => new Vector2(r, y)),
		72,
		from,
		sweep
	);

/** 관중석이 둘러싼 카드 경기장 */
export function makeArena(): Landmark {
	const lamps = new Lamps();
	const group = makeBase('#ff6b4a', lamps);
	const solid = { side: DoubleSide };
	const facade = drawing(1024, 128, (x) => {
		x.fillStyle = COLORS.cream;
		x.fillRect(0, 0, 1024, 128);
		x.fillStyle = COLORS.red;
		x.fillRect(0, 0, 1024, 20);
		x.fillStyle = COLORS.gold;
		x.fillRect(0, 20, 1024, 6);
		for (let k = 0; k < 16; k++) {
			const at = k * 64 + 12;
			x.fillStyle = '#7d4a3c';
			x.beginPath();
			x.roundRect(at, 44, 40, 90, [20, 20, 0, 0]);
			x.fill();
			x.fillStyle = '#ffce73';
			x.beginPath();
			x.roundRect(at + 6, 51, 28, 90, [14, 14, 0, 0]);
			x.fill();
		}
	});
	// 바깥벽 → 관중석 다섯 단 → 경기판 둘레
	const steps: [number, number][] = [[0.99, 0.62]];
	for (let k = 0; k < 5; k++) steps.push([0.95 - k * 0.072, 0.6 - k * 0.075], [0.95 - (k + 1) * 0.072, 0.6 - k * 0.075]);
	steps.push([0.59, 0.17]);
	const rim: [number, number][] = [
		[0.94, 0.6],
		[0.94, 0.66],
		[1.03, 0.66],
		[1.03, 0.58]
	];
	group.add(
		piece(new CylinderGeometry(1.01, 0.95, 0.46, 72, 1, true), lamps.add('#fff', 0.06, 0.55, facade), 0, 0.39),
		piece(lathe(steps), paint('#d8573f', solid)),
		piece(lathe(rim), paint(COLORS.gold, { ...solid, metalness: 0.35, roughness: 0.35 }))
	);

	const board = drawing(512, 512, (x) => {
		const half = (from: string, to: string, y: number) => {
			const g = x.createLinearGradient(0, 0, 0, 512);
			g.addColorStop(0, from);
			g.addColorStop(1, to);
			x.fillStyle = g;
			x.fillRect(0, y, 512, 256);
		};
		half('#d63a2c', '#ff8a5c', 0);
		half('#43b7e8', '#1b6fc4', 256);
		x.strokeStyle = '#fff';
		x.lineWidth = 9;
		x.strokeRect(-10, 251, 532, 10);
		x.beginPath();
		x.arc(256, 256, 74, 0, 7);
		x.fillStyle = '#fffdf5';
		x.fill();
		x.stroke();
		x.fillStyle = COLORS.gold;
		x.beginPath();
		x.moveTo(256, 206);
		x.lineTo(294, 256);
		x.lineTo(256, 306);
		x.lineTo(218, 256);
		x.fill();
		for (const y of [92, 330]) {
			for (let k = 0; k < 3; k++) {
				x.fillStyle = '#ffffff38';
				x.beginPath();
				x.roundRect(144 + k * 80, y, 62, 88, 9);
				x.fill();
				x.lineWidth = 4;
				x.stroke();
			}
		}
	});
	const field = piece(
		new CylinderGeometry(0.585, 0.585, 0.03, 64),
		[paint(COLORS.gold), lamps.add('#fff', 0.18, 0.75, board), paint(COLORS.gold)] as unknown as Material,
		0,
		0.185
	);
	field.rotation.y = Math.PI / 2;
	group.add(field);

	// 응원하는 관중
	const crowd = new InstancedMesh(
		new CapsuleGeometry(0.015, 0.02, 3, 6),
		new MeshStandardMaterial({ roughness: 0.8 }),
		210
	);
	crowd.instanceMatrix.setUsage(DynamicDrawUsage);
	const shirts = ['#ffd166', '#fff4e0', '#4bb3e6', '#7fd07a', '#ff8fa3', '#8d6ad0'].map((c) => new Color(c));
	const seats = Array.from({ length: crowd.count }, (_, i) => {
		const row = i % 5;
		const a = (Math.floor(i / 5) / 42) * Math.PI * 2 + row * 0.05 + ((i * 37) % 11) * 0.004;
		const r = 0.914 - row * 0.072;
		crowd.setColorAt(i, shirts[(i * 7 + row * 3) % shirts.length]);
		return { x: Math.sin(a) * r, y: 0.63 - row * 0.075, z: Math.cos(a) * r, beat: (i * 53) % 17 };
	});
	crowd.renderOrder = 4;
	crowd.receiveShadow = true;
	group.add(crowd);
	const place = new Matrix4();

	const pole = paint('#f3ecdf');
	const dark = paint(COLORS.dark);
	const lampFace = lamps.add('#fff6d0', 0.5, 2.4);
	const cloth = [paint(COLORS.gold, solid), paint(COLORS.red, solid)];
	const pennant = new Shape();
	pennant.moveTo(0, 0.07);
	pennant.lineTo(0.2, 0);
	pennant.lineTo(0, -0.07);
	const flags: Mesh[] = [];
	for (let k = 0; k < 4; k++) {
		const a = ((k + 0.5) / 4) * Math.PI * 2;
		const tower = new Group();
		tower.position.set(Math.sin(a) * 1.03, 0, Math.cos(a) * 1.03);
		tower.rotation.y = a + Math.PI;
		const head = piece(new RoundedBoxGeometry(0.27, 0.15, 0.05, 2, 0.015), dark, 0, 1.2, 0.02);
		head.rotation.x = 0.5;
		for (let i = 0; i < 6; i++) {
			const bulb = piece(new CylinderGeometry(0.03, 0.03, 0.02, 12).rotateX(Math.PI / 2), lampFace);
			bulb.position.set(-0.085 + (i % 3) * 0.085, i < 3 ? 0.033 : -0.035, 0.03);
			bulb.castShadow = false;
			head.add(bulb);
		}
		const cone = piece(
			new ConeGeometry(0.34, 1, 24, 1, true).translate(0, -0.5, 0),
			glow('#fff2c0', `gl_FragColor=vec4(col,pow(q.y,1.6)*.34*night);`),
			0,
			1.19,
			0.06
		);
		cone.rotation.x = -0.72;
		cone.renderOrder = 7;
		cone.castShadow = false;
		tower.add(piece(new CylinderGeometry(0.018, 0.028, 1.06, 8), pole, 0, 0.66), head, cone);
		const b = (k / 4) * Math.PI * 2;
		const [x, z] = [Math.sin(b) * 0.99, Math.cos(b) * 0.99];
		const flag = piece(new ShapeGeometry(pennant), cloth[k % 2], x, 0.97, z);
		flags.push(flag);
		group.add(tower, piece(new CylinderGeometry(0.01, 0.013, 0.42, 6), pole, x, 0.84, z), flag);
	}

	const screen = drawing(512, 224, (x) => {
		x.fillStyle = '#141c38';
		x.fillRect(0, 0, 512, 224);
		x.fillStyle = '#e0452f';
		x.fillRect(12, 12, 208, 200);
		x.fillStyle = '#2b86dd';
		x.fillRect(292, 12, 208, 200);
		x.fillStyle = '#fff';
		x.font = '900 112px sans-serif';
		x.textAlign = 'center';
		x.textBaseline = 'middle';
		x.fillText('1P', 116, 118);
		x.fillText('2P', 396, 118);
		x.fillStyle = COLORS.gold;
		x.font = '900 58px sans-serif';
		x.fillText('VS', 256, 118);
	});
	const scoreboard = new Group();
	scoreboard.position.set(0, 1.02, -0.93);
	const face = piece(new PlaneGeometry(0.7, 0.306), lamps.add('#fff', 0.45, 1.05, screen), 0, 0, 0.036);
	face.castShadow = false;
	scoreboard.add(
		piece(new RoundedBoxGeometry(0.76, 0.36, 0.06, 2, 0.02), dark),
		face,
		piece(new CylinderGeometry(0.018, 0.018, 0.4, 6), pole, -0.26, -0.36, 0),
		piece(new CylinderGeometry(0.018, 0.018, 0.4, 6), pole, 0.26, -0.36, 0)
	);
	group.add(scoreboard);

	const shape = new Shape();
	shape.moveTo(0.1, 0.5);
	for (const [x, y] of [
		[-0.22, -0.04],
		[-0.02, -0.04],
		[-0.1, -0.5],
		[0.22, 0.08],
		[0.02, 0.08]
	]) {
		shape.lineTo(x, y);
	}
	shape.closePath();
	const bolt = piece(
		new ExtrudeGeometry(shape, {
			depth: 0.1,
			bevelSize: 0.025,
			bevelThickness: 0.025,
			bevelSegments: 3
		}).translate(0, 0, -0.05),
		Object.assign(lamps.add('#ffb52e', 0.28, 0.7), { metalness: 0.35, roughness: 0.28 })
	);
	bolt.scale.setScalar(0.5);
	group.add(bolt);
	bake(group, [bolt, crowd, ...flags]);
	return {
		group,
		animate(t) {
			lamps.update();
			bolt.rotation.y = t * 1.1;
			bolt.position.y = 0.72 + Math.sin(t * 1.8) * 0.04;
			flags.forEach((flag, k) => (flag.rotation.y = 1.1 + Math.sin(t * 3 + k) * 0.25));
			seats.forEach((s, i) => {
				const jump = Math.max(0, Math.sin(t * 5 + s.beat)) * (s.beat < 9 ? 0.018 : 0.004);
				crowd.setMatrixAt(i, place.makeTranslation(s.x, s.y + jump, s.z));
			});
			crowd.instanceMatrix.needsUpdate = true;
		},
		dispose: () => disposeGroup(group)
	};
}

function drawPack(x: CanvasRenderingContext2D, w: number, h: number, colors: string[]) {
	const u = w / 256;
	const fill = x.createLinearGradient(0, 0, w, h);
	colors.forEach((c, i) => fill.addColorStop(i / (colors.length - 1), c));
	x.fillStyle = fill;
	x.fillRect(0, 0, w, h);
	x.fillStyle = '#ffffff30';
	for (let k = 0; k < 9; k++) {
		x.beginPath();
		x.moveTo(w / 2, h * 0.52);
		x.arc(w / 2, h * 0.52, h, k * 0.7, k * 0.7 + 0.3);
		x.fill();
	}
	const crimp = 26 * u;
	for (const y of [0, h - crimp]) {
		x.fillStyle = '#eef2f8';
		x.fillRect(0, y, w, crimp);
		x.fillStyle = '#b9c5d6';
		for (let k = 0; k < 32; k++) x.fillRect(k * 8 * u, y, 3 * u, crimp);
	}
	for (const [color, a, b] of [
		['#fff', 68, 96],
		['#ffc04d', 44, 62]
	] as const) {
		x.fillStyle = color;
		x.beginPath();
		x.moveTo(w / 2, h * 0.52 - b * u);
		x.lineTo(w / 2 + a * u, h * 0.52);
		x.lineTo(w / 2, h * 0.52 + b * u);
		x.lineTo(w / 2 - a * u, h * 0.52);
		x.fill();
	}
}

const PACKS = [
	['#ff8a4c', '#f04f6d', '#7a4fd0'],
	['#9a6bf0', '#4a3bb8', '#1d2b7a'],
	['#ffe066', '#ffab2e', '#f0762b'],
	['#5fe0c0', '#1796a5', '#0d4a7a']
];

/** 진열창과 간판이 있는 카드 가게 */
export function makeShop(): Landmark {
	const lamps = new Lamps();
	const group = makeBase('#1fb0bf', lamps);
	const cream = paint(COLORS.cream);
	const sea = paint(COLORS.sea);
	const deep = paint(COLORS.deepSea);
	const wood = paint(COLORS.wood);
	const gold = paint(COLORS.gold, { metalness: 0.35, roughness: 0.35 });
	const box = (w: number, h: number, d: number, m: Material, x: number, y: number, z: number, r = 0.02) =>
		piece(new RoundedBoxGeometry(w, h, d, 2, r), m, x, y, z);

	const inside = drawing(1024, 420, (x) => {
		const g = x.createLinearGradient(0, 0, 0, 420);
		g.addColorStop(0, '#ffe9b5');
		g.addColorStop(1, '#f2b56b');
		x.fillStyle = g;
		x.fillRect(0, 0, 1024, 420);
		for (const y of [30, 222]) {
			for (let k = 0; k < 9; k++) {
				x.save();
				x.translate(34 + k * 109, y);
				drawPack(x, 88, 134, PACKS[(k + (y > 100 ? 2 : 0)) % PACKS.length]);
				x.restore();
			}
			x.fillStyle = '#9a5b32';
			x.fillRect(0, y + 138, 1024, 18);
		}
		x.fillStyle = '#ffffff40';
		x.beginPath();
		x.moveTo(120, 0);
		x.lineTo(300, 0);
		x.lineTo(90, 420);
		x.lineTo(-90, 420);
		x.fill();
	});
	const sign = drawing(1024, 224, (x) => {
		x.fillStyle = COLORS.deepSea;
		x.fillRect(0, 0, 1024, 224);
		x.strokeStyle = COLORS.gold;
		x.lineWidth = 12;
		x.strokeRect(16, 16, 992, 192);
		x.fillStyle = '#fff7df';
		x.font = '900 128px "Pretendard Variable", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
		x.textAlign = 'center';
		x.textBaseline = 'middle';
		x.fillText('CARD SHOP', 512, 120);
	});
	const front = 0.3;
	const signFace = piece(new PlaneGeometry(1.06, 0.232), lamps.add('#fff', 0.2, 0.95, sign), 0, 0.985, front + 0.115);
	const glass = piece(new PlaneGeometry(0.8, 0.328), lamps.add('#fff', 0.3, 1.05, inside), -0.13, 0.46, front + 0.012);
	signFace.castShadow = glass.castShadow = false;
	group.add(
		box(1.32, 0.07, 1.02, wood, 0, 0.19, -0.03),
		box(1.18, 0.66, 0.72, cream, 0, 0.55, -0.06),
		box(1.28, 0.08, 0.84, deep, 0, 0.9, -0.06),
		box(1.0, 0.16, 0.56, cream, 0, 1.0, -0.1),
		box(1.08, 0.05, 0.64, sea, 0, 1.1, -0.1),
		// 진열창 틀과 문
		box(0.88, 0.05, 0.05, wood, -0.13, 0.275, front + 0.02, 0.01),
		box(0.88, 0.04, 0.04, wood, -0.13, 0.64, front + 0.02, 0.01),
		...[-0.55, -0.27, 0.01, 0.29].map((x) => box(0.028, 0.37, 0.035, wood, x, 0.46, front + 0.02, 0.008)),
		glass,
		box(0.2, 0.44, 0.03, deep, 0.44, 0.45, front + 0.01, 0.01),
		piece(new PlaneGeometry(0.14, 0.24), lamps.add('#ffe2a0', 0.35, 1.2), 0.44, 0.51, front + 0.03),
		piece(new SphereGeometry(0.013, 10, 8), gold, 0.375, 0.42, front + 0.035),
		// 간판
		box(1.12, 0.29, 0.05, gold, 0, 0.985, front + 0.085, 0.02),
		signFace
	);
	// 줄무늬 차양. 끝이 물결 모양이다
	const scallop = new Shape();
	scallop.moveTo(-0.066, 0);
	scallop.lineTo(0.066, 0);
	scallop.absarc(0, 0, 0.066, 0, Math.PI, true);
	for (let k = 0; k < 9; k++) {
		const m = k % 2 ? cream : sea;
		const x = -0.528 + k * 0.132;
		const slope = piece(new BoxGeometry(0.132, 0.012, 0.31), m, x, 0.755, front + 0.13);
		slope.rotation.x = 0.42;
		const edge = piece(new ExtrudeGeometry(scallop, { depth: 0.012, bevelEnabled: false }), m, x, 0.692, front + 0.262);
		group.add(slope, edge);
	}
	const bulb = lamps.add('#ffdf8a', 0.5, 2.6);
	for (let k = 0; k < 11; k++) {
		const u = k / 10;
		const y = 1.17 - Math.sin(u * Math.PI * 2.0001) ** 2 * 0.05;
		const light = piece(new SphereGeometry(0.017, 8, 6), bulb, -0.55 + u * 1.1, y, front + 0.12);
		light.castShadow = false;
		group.add(light);
	}
	// 가게 앞: 화분, 상자, 세움 간판
	const leaf = paint(COLORS.leaf);
	for (const x of [-0.72, 0.7]) {
		group.add(
			piece(new CylinderGeometry(0.075, 0.058, 0.12, 14), paint('#d9764a'), x, 0.24, front + 0.12),
			piece(new IcosahedronGeometry(0.1, 1), leaf, x, 0.37, front + 0.12),
			piece(new IcosahedronGeometry(0.065, 1), leaf, x + 0.03, 0.47, front + 0.1)
		);
	}
	const small = PACKS.slice(1).map((colors) =>
		lamps.add('#fff', 0.2, 0.5, drawing(128, 192, (x) => drawPack(x, 128, 192, colors)))
	);
	const crate = new Group();
	crate.position.set(-0.36, 0.2, front + 0.33);
	crate.rotation.y = 0.12;
	crate.add(piece(new RoundedBoxGeometry(0.36, 0.1, 0.17, 2, 0.012), wood));
	small.forEach((m, k) => {
		const pack = piece(new BoxGeometry(0.09, 0.135, 0.02), m, -0.11 + k * 0.11, 0.075, 0);
		pack.rotation.x = -0.25;
		crate.add(pack);
	});
	group.add(crate);

	const curved = new PlaneGeometry(0.62, 0.93, 12, 12);
	const p = curved.attributes.position;
	for (let i = 0; i < p.count; i++) {
		p.setZ(i, 0.07 * Math.cos((p.getX(i) / 0.31) * 1.5) * Math.cos((p.getY(i) / 0.47) * 1.5));
	}
	curved.computeVertexNormals();
	const foil = lamps.add('#fff', 0.38, 0.62, drawing(256, 384, (x) => drawPack(x, 256, 384, PACKS[0])));
	foil.metalness = 0.4;
	foil.roughness = 0.3;
	const big = new Group();
	const back = piece(curved, foil);
	back.rotation.y = Math.PI;
	big.add(piece(curved, foil), back);
	big.scale.setScalar(0.72);
	group.add(big);
	bake(group, [big]);
	return {
		group,
		animate(t) {
			lamps.update();
			big.rotation.y = Math.sin(t * 0.9) * 0.5;
			big.position.y = 1.56 + Math.sin(t * 1.8 + 1) * 0.04;
		},
		dispose: () => disposeGroup(group)
	};
}
