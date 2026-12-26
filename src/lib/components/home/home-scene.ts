import {
	AmbientLight,
	Color,
	DirectionalLight,
	Group,
	type Mesh,
	type Object3D,
	PCFSoftShadowMap,
	PerspectiveCamera,
	Scene,
	Vector3,
	WebGLRenderer
} from 'three';
import type { Gait } from '#lib/domain/gps-walker';
import { type DayTime, makeFootRing, makeMotes, makeSky, PALETTES } from './home-sky';
import { type Landmark, makeArena, makeShop } from './landmarks';
import { CellBuilder, FLOOR, Town, TOWN_COLORS, type TownSource, townUniforms } from './town';
import type { TrainerModel } from './trainer-model';
import { crossing, virtualTown } from './virtual-town';

const GAIT_SPEED: Record<Gait, number> = { idle: 0, walk: 1.25, run: 3.3 };
/** 그림자가 닿는 거리와 그림자 그림의 크기 */
const SHADOW_REACH = 15;
const SHADOW_SIZE = 1536;
const APPROACH_MS = 650;
const MIN_FRAME_MS = 10;
/** 이보다 느린 화면(약 38fps)이 이어지면 가볍게 그린다 */
const SLOW_FRAME_MS = 26;
/** 그림자와 비침을 먼저 끄고, 그다음 해상도를 낮춘다 */
const DETAIL = [
	{ shadows: true, scale: 1 },
	{ shadows: false, scale: 1 },
	{ shadows: false, scale: 0.8 },
	{ shadows: false, scale: 0.65 }
];

/** 이 기기에 맞는 단계. 다른 화면을 다녀와도 느린 단계부터 다시 시작하지 않는다 */
let startLevel = 0;

export type LandmarkId = 'arena' | 'shop';
export interface ScreenSpot {
	id: LandmarkId;
	x: number;
	y: number;
	opacity: number;
}

const turnTo = (from: number, to: number, k: number) =>
	from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

export class HomeScene {
	#canvas: HTMLCanvasElement;
	#renderer: WebGLRenderer;
	#scene = new Scene();
	#camera = new PerspectiveCamera(34, 1, 0.1, 200);
	#sky = makeSky();
	#ring = makeFootRing();
	#motes = makeMotes();
	/** 트레이너의 얼굴이 어둡지 않게 늘 카메라 쪽에서 비춘다 */
	#sun = new DirectionalLight();
	/** 방향이 바뀌지 않는 해. 그림자를 만든다 */
	#daylight = new DirectionalLight();
	#ambient = new AmbientLight();
	#me = new Group();
	#town = new Town(this.#scene, virtualTown);
	#places: { id: LandmarkId; side: number; mark: Landmark; placed: boolean }[] = [
		{ id: 'arena', side: -1, mark: makeArena(), placed: false },
		{ id: 'shop', side: 1, mark: makeShop(), placed: false }
	];
	#trainer: TrainerModel | null = null;
	#onSpots: (spots: ScreenSpot[]) => void;

	#dayTime: DayTime = 'day';
	#repaint = true;
	#pos = new Vector3();
	#goal: { x: number; z: number } | null = null;
	#gait: Gait = 'idle';
	#demo: Gait = 'idle';
	#speed = 0;
	#heading = 0;
	#yaw = 0.5;
	#pitch = 0.34;
	#handsOff = 0;
	#zoom = 0;
	#zoomTo: Landmark | null = null;
	#zoomAt: Landmark | null = null;
	#at: [number, number] = [0, 0];
	#from: [number, number] = [0, -1];
	#next: [number, number] | null = null;

	#width = 1;
	#height = 1;
	#quality = 1;
	#pace = { level: 0, count: 0, sum: 0, first: 0, fixed: false };
	#odd = true;
	#time = 0;
	#last = 0;
	#frame = 0;
	#resize: ResizeObserver;
	#v = new Vector3();
	#color = new Color();

	constructor(canvas: HTMLCanvasElement, onSpots: (spots: ScreenSpot[]) => void) {
		this.#canvas = canvas;
		this.#onSpots = onSpots;
		this.#renderer = new WebGLRenderer({
			canvas,
			antialias: true,
			powerPreference: 'high-performance'
		});
		this.#renderer.shadowMap.enabled = true;
		this.#renderer.shadowMap.type = PCFSoftShadowMap;
		this.#renderer.shadowMap.autoUpdate = false;
		const { shadow } = this.#daylight;
		shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
		shadow.camera.left = shadow.camera.bottom = -SHADOW_REACH;
		shadow.camera.right = shadow.camera.top = SHADOW_REACH;
		shadow.camera.near = 1;
		shadow.camera.far = 60;
		shadow.normalBias = 0.05;
		shadow.bias = -0.0008;
		shadow.radius = 2.5;
		this.#daylight.castShadow = true;
		this.#useDetail(startLevel);
		this.#me.add(this.#ring.mesh);
		this.#scene.add(
			this.#sky.mesh,
			this.#sun,
			this.#sun.target,
			this.#daylight,
			this.#daylight.target,
			this.#ambient,
			this.#me,
			this.#motes.points,
			...this.#places.map((p) => p.mark.group)
		);
		this.#startOnStreet();
		this.#fit();
		this.#resize = new ResizeObserver(() => this.#fit());
		this.#resize.observe(canvas);
	}

	#fit() {
		this.#width = Math.max(1, this.#canvas.clientWidth);
		this.#height = Math.max(1, this.#canvas.clientHeight);
		this.#renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * this.#quality);
		this.#renderer.setSize(this.#width, this.#height, false);
		this.#camera.aspect = this.#width / this.#height;
		this.#camera.fov = this.#tall ? 36 : 30;
		this.#camera.updateProjectionMatrix();
		this.#motes.size.value = (this.#height * this.#renderer.getPixelRatio()) / 420;
	}

	get #tall() {
		return this.#width < this.#height;
	}

	setTrainer(trainer: TrainerModel) {
		this.#trainer = trainer;
		trainer.root.position.copy(this.#pos);
		trainer.root.rotation.y = this.#yaw;
		this.#scene.add(trainer.root);
		trainer.settle();
	}

	/** 쓰는 재질을 모두 미리 준비한다. 처음 보일 때 만들면 그 순간 화면이 멈춘다 */
	async prepare() {
		const sample = new CellBuilder();
		sample.box(
			[
				[0, 0],
				[1, 0],
				[1, 1],
				[0, 1]
			],
			1
		);
		sample.quad(
			[
				[0, 0],
				[1, 0],
				[1, 1],
				[0, 1]
			],
			0,
			FLOOR.block
		);
		sample.tree(0, 0, 1);
		const group = sample.build();
		this.#scene.add(group);
		try {
			await this.#renderer.compileAsync(this.#scene, this.#camera);
		} finally {
			this.#scene.remove(group);
			for (const child of group.children) (child as Mesh).geometry.dispose();
		}
	}

	setDayTime(id: DayTime) {
		this.#dayTime = id;
	}

	/** 다른 지도로 바꾸고 그 지도의 기준점에 선다 */
	setTown(source: TownSource) {
		if (this.#town.source === source) return;
		this.#town.use(source);
		this.#goal = null;
		this.#gait = 'idle';
		if (source === virtualTown) this.#startOnStreet();
		else this.#pos.set(0, 0, 0);
		for (const p of this.#places) p.placed = false;
	}

	#startOnStreet() {
		const [x, z] = crossing(0, 0);
		this.#pos.set(x, 0, z);
		this.#at = [0, 0];
		this.#from = [0, -1];
		this.#next = null;
	}

	/** 위치 신호에 따라 움직인다. 좌표는 화면 단위 */
	follow(goal: { x: number; z: number }, gait: Gait) {
		this.#goal = goal;
		this.#gait = gait;
	}

	/** 걸어가지 않고 바로 그 자리에 선다 */
	standAt(x: number, z: number) {
		this.#pos.set(x, 0, z);
		this.#goal = null;
		this.#gait = 'idle';
		for (const p of this.#places) p.placed = false;
	}

	/** 시연용 걷기. 위치 신호보다 우선한다 */
	set demoGait(gait: Gait) {
		this.#demo = gait;
	}

	look(dx: number, dy: number) {
		this.#yaw -= dx * 0.008;
		this.#pitch = Math.min(0.85, Math.max(0.26, this.#pitch + dy * 0.004));
		this.#handsOff = 5;
	}

	/** 건물로 다가간다. 끝나면 풀린다 */
	approach(id: LandmarkId): Promise<void> {
		this.#zoomTo = this.#zoomAt = this.#places.find((p) => p.id === id)!.mark;
		return new Promise((resolve) => setTimeout(resolve, APPROACH_MS));
	}

	start() {
		if (this.#frame) return;
		this.#last = performance.now();
		this.#frame = requestAnimationFrame(this.#loop);
	}

	stop() {
		cancelAnimationFrame(this.#frame);
		this.#frame = 0;
	}

	#loop = (now: number) => {
		this.#frame = requestAnimationFrame(this.#loop);
		const gap = now - this.#last;
		// 120Hz 화면에서는 두 번에 한 번만 그려 배터리를 아낀다
		if (gap < MIN_FRAME_MS) return;
		this.#last = now;
		if (this.#settled) this.#watchPace(gap);
		this.step(Math.min(0.05, gap / 1000));
		this.render();
	};

	/** 동네를 만드는 동안 느린 것은 세지 않는다 */
	get #settled() {
		return townUniforms.grow.value === 1 && this.#trainer !== null;
	}

	/**
	 * 느리면 한 단계씩 가볍게 그린다. 끝까지 내려도 빨라지지 않으면 기기가 화면 속도를 묶은 것이므로
	 * (저전력 모드 등) 원래 화질로 돌아가 더 바꾸지 않는다.
	 */
	#watchPace(gap: number) {
		const pace = this.#pace;
		if (pace.fixed || gap > 200) return;
		pace.count++;
		if (pace.count <= 15) return;
		pace.sum += gap;
		if (pace.count < 75) return;
		const average = pace.sum / 60;
		pace.count = pace.sum = 0;
		if (average < SLOW_FRAME_MS) return;
		pace.first ||= average;
		if (pace.level < DETAIL.length - 1) this.#useDetail(pace.level + 1);
		else {
			pace.fixed = true;
			if (average > pace.first * 0.85) this.#useDetail(0);
		}
	}

	#useDetail(level: number) {
		const { shadows, scale } = DETAIL[level];
		this.#pace.level = level;
		// castShadow를 끄면 모든 재질을 다시 만드느라 몇 초 멈춘다. 켜 둔 채 진하기만 0으로 한다
		this.#daylight.shadow.intensity = shadows ? 1 : 0;
		townUniforms.fine.value = shadows ? 1 : 0;
		startLevel = level;
		if (this.#quality === scale) return;
		this.#quality = scale;
		this.#fit();
	}

	render() {
		// 그림자는 두 번에 한 번만 새로 그린다
		this.#renderer.shadowMap.needsUpdate = townUniforms.fine.value > 0 && this.#odd;
		this.#odd = !this.#odd;
		this.#renderer.render(this.#scene, this.#camera);
	}

	step(dt: number) {
		const t = (this.#time += dt);
		townUniforms.time.value = t;
		this.#paint(dt);
		this.#move(dt);
		this.#aim(dt);
		this.#town.update(this.#pos.x, this.#pos.z, dt);
		this.#placeLandmarks(dt, t);
		if (this.#trainer) {
			const root = this.#trainer.root;
			root.position.set(this.#pos.x, 0.06, this.#pos.z);
			const face = this.#speed > 0.15 ? this.#heading : this.#yaw;
			root.rotation.y = turnTo(root.rotation.y, face, Math.min(1, dt * 6));
			this.#trainer.update(dt, t, this.#speed);
		}
	}

	#paint(dt: number) {
		const k = this.#repaint ? 1 : Math.min(1, dt * 2.2);
		this.#repaint = false;
		const to = PALETTES[this.#dayTime];
		for (const name of TOWN_COLORS) {
			townUniforms[name].value.lerp(this.#color.set(to.town[name]), k);
		}
		this.#sky.colors.forEach((c, i) => c.lerp(this.#color.set(to.sky[i]), k));
		townUniforms.night.value += (to.night - townUniforms.night.value) * k;
		this.#sun.color.lerp(this.#color.set(to.sun), k);
		this.#sun.intensity += (to.sunPower * 0.62 - this.#sun.intensity) * k;
		this.#daylight.color.copy(this.#sun.color);
		this.#daylight.intensity = this.#sun.intensity * 0.6;
		this.#ambient.color.lerp(this.#color.set(to.ambient), k);
		this.#ambient.intensity += (to.ambientPower - this.#ambient.intensity) * k;
	}

	#move(dt: number) {
		if (this.#demo !== 'idle') this.#demoWalk(dt);
		else if (this.#goal) this.#gpsWalk(dt);
		else this.#ease('idle', dt);
	}

	#ease(gait: Gait, dt: number) {
		this.#speed += (GAIT_SPEED[gait] - this.#speed) * Math.min(1, dt * 2.6);
		if (this.#speed < 0.02) this.#speed = 0;
	}

	#gpsWalk(dt: number) {
		const goal = this.#goal!;
		const dx = goal.x - this.#pos.x;
		const dz = goal.z - this.#pos.z;
		const left = Math.hypot(dx, dz);
		// 신호가 멈춰도 남은 거리는 걸어서 간다
		const gait = left > 0.25 ? (this.#gait === 'idle' ? 'walk' : this.#gait) : this.#gait;
		this.#ease(gait, dt);
		if (left < 0.01) return;
		if (left > 0.1) {
			this.#heading = turnTo(this.#heading, Math.atan2(dx, dz), Math.min(1, dt * 4));
		}
		const k = Math.min(1, dt * 0.7);
		this.#pos.x += dx * k;
		this.#pos.z += dz * k;
	}

	#demoWalk(dt: number) {
		this.#ease(this.#demo, dt);
		if (this.#town.source === virtualTown) {
			this.#next ??= this.#pickCrossing();
			const [x, z] = crossing(...this.#next);
			if (Math.hypot(x - this.#pos.x, z - this.#pos.z) < 0.75) {
				this.#from = this.#at;
				this.#at = this.#next;
				this.#next = this.#pickCrossing();
			}
			const to = Math.atan2(x - this.#pos.x, z - this.#pos.z);
			this.#heading = turnTo(this.#heading, to, Math.min(1, dt * 3.4));
		} else {
			this.#heading += Math.sin(this.#time * 0.23) * 0.12 * dt;
		}
		this.#pos.x += Math.sin(this.#heading) * this.#speed * dt;
		this.#pos.z += Math.cos(this.#heading) * this.#speed * dt;
	}

	#pickCrossing(): [number, number] {
		const [x, y] = this.#at;
		const [fx, fy] = this.#from;
		if (Math.random() < 0.62) return [2 * x - fx, 2 * y - fy];
		const ways = (
			[
				[x + 1, y],
				[x - 1, y],
				[x, y + 1],
				[x, y - 1]
			] as [number, number][]
		).filter(([a, b]) => a !== fx || b !== fy);
		return ways[Math.floor(Math.random() * ways.length)];
	}

	#aim(dt: number) {
		this.#handsOff = Math.max(0, this.#handsOff - dt);
		if (this.#speed > 0.3 && !this.#handsOff) {
			this.#yaw = turnTo(this.#yaw, this.#heading + Math.PI + 0.75, Math.min(1, dt * 0.55));
		}
		this.#zoom += ((this.#zoomTo ? 1 : 0) - this.#zoom) * Math.min(1, dt * 3.2);
		const back = { x: Math.sin(this.#yaw), z: Math.cos(this.#yaw) };
		const lookY = this.#tall ? 1.95 : 0.95;
		const target = this.#v.set(this.#pos.x, lookY, this.#pos.z);
		if (this.#zoomAt && this.#zoom > 0.001) {
			target.lerp(this.#zoomAt.group.position, this.#zoom);
			target.y = lookY - this.#zoom * 0.1;
		}
		const distance = (this.#tall ? 12.2 : 10.5) * (1 - this.#zoom * 0.42);
		const flat = Math.cos(this.#pitch) * distance;
		this.#camera.position.set(
			target.x + back.x * flat,
			target.y + Math.sin(this.#pitch) * distance,
			target.z + back.z * flat
		);
		this.#camera.lookAt(target);
		this.#camera.updateMatrixWorld();

		this.#me.position.copy(this.#pos);
		this.#ring.dir.value = this.#heading;
		this.#ring.go.value +=
			((this.#speed > 0.2 ? 1 : 0) - this.#ring.go.value) * Math.min(1, dt * 4);
		townUniforms.me.value.set(this.#pos.x, this.#pos.z);
		townUniforms.toCam.value.set(back.x, back.z);
		this.#sky.mesh.position.copy(this.#camera.position);
		this.#motes.points.position.set(this.#pos.x, 0, this.#pos.z);
		this.#sun.position.set(
			this.#pos.x + back.x * 3 + back.z * 3,
			6,
			this.#pos.z + back.z * 3 - back.x * 3
		);
		this.#sun.target.position.copy(this.#pos);
		// 그림자 그림의 점에 맞춰 움직여야 걸을 때 그림자 가장자리가 떨리지 않는다
		const dot = (SHADOW_REACH * 2) / SHADOW_SIZE;
		const { target: ground } = this.#daylight;
		ground.position.set(
			Math.round((this.#pos.x - back.x * 4) / dot) * dot,
			0,
			Math.round((this.#pos.z - back.z * 4) / dot) * dot
		);
		this.#daylight.position.copy(ground.position).addScaledVector(townUniforms.sunDir.value, 30);
		townUniforms.slope.value = Math.tan(this.#pitch) * 0.8;
	}

	/** 두 건물은 화면을 돌리거나 걸어도 늘 트레이너의 양옆 뒤에 있다 */
	#placeLandmarks(dt: number, t: number) {
		const back = { x: Math.sin(this.#yaw), z: Math.cos(this.#yaw) };
		const side = this.#tall
			? Math.min(2, 1.6 + Math.max(0, this.#camera.aspect - 0.462) * 3)
			: 3.5;
		const depth = this.#tall ? -5.4 : -1.6;
		const spots = this.#places.map((place, i): ScreenSpot => {
			const { group, animate } = place.mark;
			const x = this.#pos.x + back.z * place.side * side + back.x * depth;
			const z = this.#pos.z - back.x * place.side * side + back.z * depth;
			const k = place.placed ? 1 - Math.exp(-dt * 16) : 1;
			place.placed = true;
			group.position.x += (x - group.position.x) * k;
			group.position.z += (z - group.position.z) * k;
			group.position.y = 0.06 + Math.sin(t * 1.3 + i * 2) * 0.05;
			group.rotation.y = this.#yaw - place.side * 0.22;
			group.scale.setScalar(this.#tall ? 0.78 : 1.05);
			group.updateMatrixWorld();
			animate(t);
			townUniforms.pads.value[i].set(group.position.x, group.position.z, 0);
			const v = this.#v.set(0, -0.36, 1.3).applyMatrix4(group.matrixWorld).project(this.#camera);
			return {
				id: place.id,
				x: ((v.x + 1) / 2) * this.#width,
				y: ((1 - v.y) / 2) * this.#height,
				opacity: 1 - this.#zoom
			};
		});
		this.#onSpots(spots);
	}

	/** 화면의 이 자리에 트레이너가 있는지 */
	hitsTrainer(x: number, y: number): boolean {
		const at = (height: number) => {
			const v = this.#v.set(this.#pos.x, height, this.#pos.z).project(this.#camera);
			return { x: ((v.x + 1) / 2) * this.#width, y: ((1 - v.y) / 2) * this.#height };
		};
		const head = at(1.75);
		const feet = at(0);
		return Math.abs(x - feet.x) < (feet.y - head.y) * 0.25 && y > head.y && y < feet.y;
	}

	/** 왼쪽 위에 쓰는 트레이너 얼굴 */
	portrait(): string {
		const trainer = this.#trainer;
		if (!trainer) return '';
		const shown: Object3D[] = [trainer.root, this.#sun, this.#daylight, this.#ambient];
		const hidden = this.#scene.children.filter((o) => o.visible && !shown.includes(o));
		for (const o of hidden) o.visible = false;
		const { sun, sunPower, ambient, ambientPower } = PALETTES.day;
		this.#sun.color.set(sun);
		this.#sun.intensity = sunPower * 0.62;
		this.#daylight.color.copy(this.#sun.color);
		this.#daylight.intensity = sunPower * 0.38;
		this.#ambient.color.set(ambient);
		this.#ambient.intensity = ambientPower;
		const head = trainer.headPosition;
		const angle = trainer.root.rotation.y - 0.35;
		const camera = new PerspectiveCamera(22, 1, 0.05, 20);
		camera.position.set(
			head.x + Math.sin(angle) * 1.05,
			head.y + 0.1,
			head.z + Math.cos(angle) * 1.05
		);
		camera.lookAt(head.x, head.y + 0.085, head.z);
		this.#renderer.setPixelRatio(1);
		this.#renderer.setSize(132, 132, false);
		this.#renderer.setClearAlpha(0);
		this.#renderer.render(this.#scene, camera);
		const image = this.#canvas.toDataURL();
		for (const o of hidden) o.visible = true;
		this.#repaint = true;
		this.#fit();
		this.step(0);
		this.render();
		return image;
	}

	dispose() {
		this.stop();
		this.#resize.disconnect();
		this.#town.dispose();
		this.#trainer?.release();
		for (const p of this.#places) p.mark.dispose();
		for (const o of [this.#sky.mesh, this.#ring.mesh, this.#motes.points]) {
			(o as Mesh).geometry.dispose();
			((o as Mesh).material as { dispose(): void }).dispose();
		}
		this.#renderer.dispose();
		this.#renderer.forceContextLoss();
	}
}
