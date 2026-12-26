import { type VRM, VRMLoaderPlugin, VRMUtils, type VRMHumanBoneName } from '@pixiv/three-vrm';
import {
	BackSide,
	type BufferGeometry,
	CapsuleGeometry,
	CatmullRomCurve3,
	DataTexture,
	Euler,
	ExtrudeGeometry,
	Group,
	MathUtils,
	Mesh,
	MeshBasicMaterial,
	MeshToonMaterial,
	Quaternion,
	RedFormat,
	ShaderMaterial,
	Shape,
	type SkinnedMesh,
	SphereGeometry,
	SRGBColorSpace,
	Texture,
	TextureLoader,
	TorusGeometry,
	TubeGeometry,
	Vector3
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import modelUrl from '#lib/assets/home/trainer.glb?url';
import { OUTFITS, type OutfitId } from './outfits';

const { lerp, smoothstep } = MathUtils;
/** 트레이너는 지도 바닥과 건물보다 나중에 그린다 */
const DRAW_ORDER = 5;

const ramp = new DataTexture(new Uint8Array([150, 150, 225, 255]), 4, 1, RedFormat);
ramp.needsUpdate = true;
const toon = (color: string) => new MeshToonMaterial({ color, gradientMap: ramp });
const ink = new MeshBasicMaterial({ color: '#1d2233', side: BackSide });

/** 만화처럼 테두리가 있는 물건 */
function outlined(geometry: BufferGeometry, material: MeshToonMaterial, line = 0.006): Mesh {
	const mesh = new Mesh(geometry, material);
	const edge = new Mesh(geometry, ink);
	geometry.computeBoundingSphere();
	edge.scale.setScalar(1 + line / (geometry.boundingSphere?.radius ?? 1));
	mesh.add(edge);
	return mesh;
}

interface ClothMaterial {
	name: string;
	map: Texture | null;
	shadeMultiplyTexture?: Texture | null;
	needsUpdate: boolean;
}

function materialsOf(root: VRM['scene']): ClothMaterial[] {
	const found = new Set<ClothMaterial>();
	root.traverse((o) => {
		const m = (o as Mesh).material;
		if (m) for (const one of [m].flat()) found.add(one as unknown as ClothMaterial);
	});
	return [...found];
}

/** 모자 위로 튀어나온 머리카락을 모자 안쪽으로 모은다 */
function tuckHair(vrm: VRM, center: Vector3, size: Vector3, line: number) {
	const v = new Vector3();
	const q = new Vector3();
	const back = vrm.scene.getWorldQuaternion(new Quaternion()).invert();
	const done = new Set<unknown>();
	vrm.scene.traverse((o) => {
		const mesh = o as SkinnedMesh;
		if (!mesh.isMesh) return;
		if (![mesh.material].flat().some((m) => /HAIR/i.test(m.name))) return;
		const p = mesh.geometry.attributes.position;
		if (done.has(p)) return;
		done.add(p);
		for (let i = 0; i < p.count; i++) {
			mesh.getVertexPosition(i, v);
			mesh.localToWorld(v);
			if (v.y < line - 0.022) continue;
			q.copy(v).sub(center).divide(size);
			const out = q.length();
			if (out <= 0.87) continue;
			const pull = Math.min(1, (v.y - line + 0.022) / 0.03);
			q.multiplyScalar(1 + (0.87 / out - 1) * pull)
				.multiply(size)
				.add(center)
				.sub(v)
				.applyQuaternion(back);
			p.setXYZ(i, p.getX(i) + q.x, p.getY(i) + q.y, p.getZ(i) + q.z);
		}
		p.needsUpdate = true;
	});
}

function makeCap(body: MeshToonMaterial, front: MeshToonMaterial, accent: MeshToonMaterial): Group {
	const cap = new Group();
	const dome = outlined(new SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), body, 0.03);
	dome.scale.set(0.118, 0.122, 0.134);
	dome.position.z = -0.004;
	const panel = new Mesh(
		new SphereGeometry(1.012, 24, 14, Math.PI * 0.24, Math.PI * 0.52, 0.12, Math.PI / 2 - 0.12),
		front
	);
	panel.scale.copy(dome.scale);
	panel.position.copy(dome.position);
	const band = new Mesh(new TorusGeometry(1, 0.035, 8, 48), accent);
	band.rotation.x = Math.PI / 2;
	band.scale.set(0.12, 0.136, 0.12);
	band.position.set(0, 0.004, -0.004);

	const outline = new Shape();
	outline.moveTo(-0.108, 0);
	outline.bezierCurveTo(-0.105, 0.075, -0.06, 0.104, 0, 0.104);
	outline.bezierCurveTo(0.06, 0.104, 0.105, 0.075, 0.108, 0);
	outline.bezierCurveTo(0.07, 0.045, -0.07, 0.045, -0.108, 0);
	const visor = new ExtrudeGeometry(outline, {
		depth: 0.006,
		bevelSize: 0.003,
		bevelThickness: 0.003,
		bevelSegments: 2,
		curveSegments: 20
	});
	const p = visor.attributes.position;
	for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + p.getX(i) ** 2 * 2.4);
	visor.computeVertexNormals();
	const brim = outlined(visor, accent, 0.004);
	brim.rotation.x = Math.PI / 2 + 0.03;
	brim.position.set(0, 0.006, 0.062);

	const knob = new Mesh(new SphereGeometry(0.011, 12, 8), accent);
	knob.position.set(0, 0.123, -0.004);
	const diamond = new Shape();
	diamond.moveTo(0, 0.026);
	diamond.lineTo(0.018, 0);
	diamond.lineTo(0, -0.026);
	diamond.lineTo(-0.018, 0);
	const mark = new Mesh(new ExtrudeGeometry(diamond, { depth: 0.004, bevelEnabled: false }), body);
	mark.position.set(0, 0.066, 0.112);
	mark.rotation.x = -0.5;
	cap.add(dome, panel, band, brim, knob, mark);
	cap.rotation.x = -0.06;
	return cap;
}

function makeBackpack(body: MeshToonMaterial, front: MeshToonMaterial, accent: MeshToonMaterial): Group {
	const bag = new Group();
	const dark = toon('#2c3550');
	const main = outlined(new RoundedBoxGeometry(0.29, 0.36, 0.15, 5, 0.055), accent, 0.008);
	const pocket = outlined(new RoundedBoxGeometry(0.21, 0.15, 0.06, 4, 0.026), front);
	pocket.position.set(0, -0.075, -0.085);
	const flap = outlined(new RoundedBoxGeometry(0.3, 0.13, 0.165, 5, 0.05), body, 0.007);
	flap.position.set(0, 0.125, -0.004);
	const buckle = new Mesh(new RoundedBoxGeometry(0.04, 0.05, 0.02, 3, 0.008), toon('#ffd166'));
	buckle.position.set(0, 0.068, -0.09);
	const roll = outlined(new CapsuleGeometry(0.05, 0.24, 6, 16), dark);
	roll.rotation.z = Math.PI / 2;
	roll.position.set(0, 0.235, 0);
	bag.add(main, pocket, flap, buckle, roll);
	for (const s of [-1, 1]) {
		const strap = [
			[0.1, 0.15, 0.07],
			[0.112, 0.235, 0.15],
			[0.115, 0.225, 0.245],
			[0.118, 0.1, 0.325],
			[0.135, -0.05, 0.3],
			[0.15, -0.15, 0.19],
			[0.12, -0.16, 0.06]
		].map(([x, y, z]) => new Vector3(x * s, y, z));
		bag.add(new Mesh(new TubeGeometry(new CatmullRomCurve3(strap), 40, 0.017, 6), dark));
	}
	return bag;
}

const FINGERS = ['Index', 'Middle', 'Ring', 'Little'] as const;
const WAVE_SECONDS = 2.2;

/** 준비된 3D 몸에 모자와 가방을 씌우고, 숨쉬기·걷기·뛰기를 계산으로 움직인다 */
export class TrainerModel {
	readonly root = new Group();
	readonly #vrm: VRM;
	#body = toon('#14808c');
	#front = toon('#f6f1e4');
	#accent = toon('#f08a24');
	#cloth: ClothMaterial[];
	#outfits = new Map<OutfitId, Promise<Texture>>();
	#outfit: OutfitId | null = null;
	#rest: Vector3;
	#euler = new Euler();
	#phase = 0;
	#moving = 0;
	#running = 0;
	#wave = 0;
	#blink = 2;
	#look = 0;
	#lookTo = 0;
	#lookAt = 3;

	constructor(vrm: VRM) {
		this.#vrm = vrm;
		this.root.add(vrm.scene);
		this.root.updateMatrixWorld(true);
		const at = (name: VRMHumanBoneName) => this.#raw(name).getWorldPosition(new Vector3());
		const head = at('head');
		const eye = at('leftEye');
		const line = eye.y + 0.078;
		const crown = new Vector3(head.x, eye.y + 0.045, head.z + 0.012);
		tuckHair(vrm, crown, new Vector3(0.103, 0.128, 0.118), line);
		const cap = makeCap(this.#body, this.#front, this.#accent);
		cap.position.set(crown.x, line - 0.012, crown.z);
		const chest = at('upperChest');
		const bag = makeBackpack(this.#body, this.#front, this.#accent);
		bag.position.set(0, chest.y - 0.06, chest.z - 0.19);
		this.root.add(cap, bag);
		this.#raw('head').attach(cap);
		this.#raw('upperChest').attach(bag);
		this.root.traverse((o) => {
			o.frustumCulled = false;
			o.renderOrder = DRAW_ORDER;
			// 얼굴의 눈·입은 그림자에 보태는 것이 없다
			o.castShadow =
				(o as Mesh).isMesh && (o as Mesh).material !== ink && !o.name.startsWith('Face');
		});
		this.#cloth = materialsOf(vrm.scene).filter((m) => /Tops/.test(m.name));
		this.#rest = this.#bone('hips').position.clone();
	}

	#raw(name: VRMHumanBoneName) {
		const bone = this.#vrm.humanoid.getRawBoneNode(name);
		if (!bone) throw new Error(`트레이너에 ${name} 뼈가 없습니다`);
		return bone;
	}

	#bone(name: VRMHumanBoneName) {
		const bone = this.#vrm.humanoid.getNormalizedBoneNode(name);
		if (!bone) throw new Error(`트레이너에 ${name} 뼈가 없습니다`);
		return bone;
	}

	get headPosition() {
		return this.#raw('head').getWorldPosition(new Vector3());
	}

	async wear(id: OutfitId) {
		const { colors, texture } = OUTFITS[id];
		this.#outfit = id;
		let loading = this.#outfits.get(id);
		if (!loading) {
			loading = new TextureLoader().loadAsync(texture).then((t) => {
				t.flipY = false;
				t.colorSpace = SRGBColorSpace;
				return t;
			});
			loading.catch(() => this.#outfits.delete(id));
			this.#outfits.set(id, loading);
		}
		const map = await loading;
		// 기다리는 동안 다른 옷을 골랐으면 그 옷을 입는다
		if (this.#outfit !== id) return;
		this.#body.color.set(colors[0]);
		this.#accent.color.set(colors[1]);
		this.#front.color.set(colors[2]);
		for (const m of this.#cloth) {
			m.map = map;
			m.shadeMultiplyTexture = map;
			m.needsUpdate = true;
		}
	}

	wave() {
		this.#wave = WAVE_SECONDS;
	}

	/** 그리던 화면과의 연결을 끊는다. 자료는 남아 있어 다음 화면에서 다시 쓴다 */
	release() {
		this.root.removeFromParent();
		this.root.traverse((o) => {
			const mesh = o as SkinnedMesh;
			if (!mesh.isMesh) return;
			mesh.geometry.dispose();
			mesh.skeleton?.dispose();
			for (const m of [mesh.material].flat()) {
				for (const value of Object.values(m)) if (value instanceof Texture) value.dispose();
				if (m instanceof ShaderMaterial) {
					for (const { value } of Object.values(m.uniforms)) if (value instanceof Texture) value.dispose();
				}
				m.dispose();
			}
		});
		for (const loading of this.#outfits.values()) void loading.then((t) => t.dispose()).catch(() => {});
	}

	/** 자리를 옮긴 뒤 머리카락과 끈이 튀지 않게 한다 */
	settle() {
		this.#vrm.update(0);
		this.#vrm.springBoneManager?.reset();
	}

	/** 뼈를 돌린다. x가 음수면 앞으로 굽는다 */
	#turn(name: VRMHumanBoneName, x = 0, y = 0, z = 0) {
		this.#bone(name).quaternion.setFromEuler(this.#euler.set(-x, y, -z));
	}

	/** speed는 1.25면 걷기, 3.3이면 뛰기 */
	update(dt: number, t: number, speed: number) {
		this.#moving += (Math.min(1, speed / 0.8) - this.#moving) * Math.min(1, dt * 7);
		this.#running += (smoothstep(speed, 1.6, 3) - this.#running) * Math.min(1, dt * 5);
		this.#phase += dt * Math.PI * 2 * lerp(0.92, 1.42, this.#running);
		const k = this.#moving;
		const run = this.#running;
		const still = 1 - k;
		const breath = Math.sin(t * 1.9);
		const s = Math.sin(this.#phase);
		const c = Math.cos(this.#phase);

		this.#leg('left', this.#phase, k, run);
		this.#leg('right', this.#phase + Math.PI, k, run);

		this.#wave = Math.max(0, this.#wave - dt);
		const wave = smoothstep(Math.min(this.#wave, WAVE_SECONDS - this.#wave), 0, 0.35);
		const swing = lerp(0.42, 0.85, run) * k;
		const elbow = lerp(0.32, 1.45, run) * k + 0.16 * still;
		const down = 1.3 - 0.015 * breath * still - run * 0.1 * k;
		this.#turn('leftUpperArm', s * swing + 0.03 * still, 0, -down);
		this.#turn('leftLowerArm', 0, -elbow - 0.18 * Math.max(0, -s) * k, 0);
		this.#turn(
			'rightUpperArm',
			(-s * swing + 0.03 * still) * (1 - wave),
			wave * 0.25,
			lerp(down, -0.55, wave)
		);
		this.#turn(
			'rightLowerArm',
			0,
			(elbow + 0.18 * Math.max(0, s) * k) * (1 - wave) + wave * 0.35,
			-wave * (1.15 + Math.sin(t * 10) * 0.32)
		);
		for (const side of ['left', 'right'] as const) {
			const curl = lerp(0.35, 0.95, run * k) * (side === 'right' ? 1 - wave : 1);
			const sign = side === 'left' ? -1 : 1;
			for (const finger of FINGERS) {
				this.#turn(`${side}${finger}Proximal`, 0, 0, sign * curl);
				this.#turn(`${side}${finger}Intermediate`, 0, 0, sign * curl * 1.05);
			}
		}

		if (t > this.#lookAt) {
			this.#lookTo = k > 0.4 ? 0 : [0, 0.45, -0.45, 0.2][Math.floor(Math.random() * 4)];
			this.#lookAt = t + 1.8 + Math.random() * 2.6;
		}
		this.#look += (this.#lookTo * still - this.#look) * Math.min(1, dt * 3);
		const lean = lerp(0.04, 0.2, run) * k;
		this.#turn('spine', lean * 0.5 + breath * 0.008, 0, s * 0.02 * k);
		this.#turn('chest', lean * 0.4 + breath * 0.016 * still, s * 0.1 * k, 0);
		this.#turn('upperChest', breath * 0.012 * still, s * 0.07 * k, 0);
		this.#turn('neck', -lean * 0.4, this.#look * 0.4 - s * 0.06 * k, 0);
		this.#turn(
			'head',
			-lean * 0.35 + breath * 0.008 - 0.03 - 0.17 * still,
			this.#look * 0.6 - s * 0.06 * k,
			this.#look * 0.1 + wave * 0.08
		);
		const hips = this.#bone('hips');
		hips.position.copy(this.#rest);
		hips.position.y +=
			(Math.abs(c) * lerp(0.022, 0.06, run) - lerp(0.028, 0.07, run)) * k + breath * 0.003 * still;
		hips.position.x -= 0.018 * still;
		hips.quaternion.setFromEuler(
			this.#euler.set(-lean * 0.4, -s * 0.1 * k, -c * 0.03 * k - 0.02 * still)
		);

		this.#blink -= dt;
		if (this.#blink < 0) this.#blink = 2 + Math.random() * 3;
		const face = this.#vrm.expressionManager;
		face?.setValue('blink', this.#blink < 0.12 ? Math.sin((this.#blink / 0.12) * Math.PI) : 0);
		face?.setValue('relaxed', 0.7 + wave * 0.3);
		this.#vrm.update(Math.min(dt, 0.05));
	}

	#leg(side: 'left' | 'right', phase: number, k: number, run: number) {
		const s = Math.sin(phase);
		const lift = Math.max(0, Math.cos(phase));
		const still = 1 - k;
		const left = side === 'left';
		const thigh =
			(-s * lerp(0.48, 0.88, run) - lerp(0.12, 0.32, run) * (0.5 + lift * 0.8)) * k;
		const knee =
			lerp(
				0.1 + 0.95 * lift ** 1.4 + 0.12 * Math.max(0, -Math.cos(phase)),
				0.3 + 1.65 * lift ** 1.3,
				run
			) * k;
		this.#turn(
			`${side}UpperLeg`,
			thigh + (left ? -0.03 : 0.02) * still,
			(left ? 0.1 : -0.12) * still,
			(left ? 0.045 : -0.055) * still
		);
		this.#turn(`${side}LowerLeg`, knee + 0.04 * still);
		this.#turn(
			`${side}Foot`,
			(-0.12 * s + 0.34 * Math.max(0, -s) * (1 + run)) * k - (thigh + knee) * 0.22 * k
		);
	}
}

let loaded: Promise<TrainerModel> | undefined;

/** 한 번 만든 트레이너는 메인화면에 다시 들어올 때 그대로 쓴다 */
export function loadTrainer(onProgress: (ratio: number) => void): Promise<TrainerModel> {
	loaded ??= (async () => {
		const loader = new GLTFLoader();
		loader.register((parser) => new VRMLoaderPlugin(parser));
		const gltf = await loader.loadAsync(modelUrl, (e) => {
			if (e.total > 0) onProgress(Math.min(1, e.loaded / e.total));
		});
		const vrm: VRM = gltf.userData.vrm;
		VRMUtils.rotateVRM0(vrm);
		VRMUtils.combineSkeletons(vrm.scene);
		return new TrainerModel(vrm);
	})();
	loaded.catch(() => (loaded = undefined));
	return loaded;
}
