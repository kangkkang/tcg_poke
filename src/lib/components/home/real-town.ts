import type { VectorTile, VectorTileFeature } from '@mapbox/vector-tile';
import { classifyRings } from '@mapbox/vector-tile';
import { ShapeUtils, Vector2 } from 'three';
import { METERS_PER_UNIT, tileMeters, toTile, type LonLat } from '#lib/domain/map-projection';
import { fetchMapTile } from '#lib/services/map-tiles';
import { CELL, CellBuilder, FLOOR, type Point, TOWN_RADIUS, type TownSource } from './town';

/** 길 종류마다의 반쪽 너비. 없는 종류(지하철, 공사 중인 길 등)는 그리지 않는다 */
const ROAD_WIDTH: Record<string, number> = {
	motorway: 0.42,
	trunk: 0.42,
	primary: 0.4,
	secondary: 0.33,
	tertiary: 0.26,
	busway: 0.2,
	minor: 0.17,
	service: 0.1,
	pedestrian: 0.1,
	track: 0.08,
	path: 0.055
};
const AVENUE_WIDTH = 0.25;
const PATHS_NOT_DRAWN = new Set(['steps', 'platform', 'corridor']);
const GREEN_LAND = new Set(['wood', 'grass', 'farmland', 'wetland']);
const GREEN_USE = new Set(['cemetery', 'pitch', 'playground', 'garden', 'zoo']);

interface Building {
	rings: Point[][];
	height: number;
	center: Point;
	/** 가운데에서 가장자리까지의 거리 */
	reach: number;
}
interface Area {
	rings: Point[][];
	kind: number;
	trees: boolean;
}
interface RoadPiece {
	a: [Point, Point];
	b: [Point, Point];
	from: number;
	to: number;
	kind: number;
	y: number;
}
interface CellData {
	buildings: Building[];
	areas: Area[];
	roads: RoadPiece[];
}
type Bounds = [minX: number, minZ: number, maxX: number, maxZ: number];

/** 한 변씩 잘라 네모 안에 남는 모양을 구한다 */
function clipRing(ring: Point[], [x0, z0, x1, z1]: Bounds): Point[] {
	let out = ring;
	for (const [axis, limit, sign] of [
		[0, x0, 1],
		[0, x1, -1],
		[1, z0, 1],
		[1, z1, -1]
	] as const) {
		const input = out;
		out = [];
		for (let i = 0; i < input.length; i++) {
			const p = input[i];
			const q = input[(i + 1) % input.length];
			const pIn = (p[axis] - limit) * sign >= 0;
			const qIn = (q[axis] - limit) * sign >= 0;
			if (pIn) out.push(p);
			if (pIn !== qIn) {
				const t = (limit - p[axis]) / (q[axis] - p[axis]);
				out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
			}
		}
		if (out.length < 3) return [];
	}
	return out;
}

function boundsOf(ring: Point[]): Bounds {
	const b: Bounds = [Infinity, Infinity, -Infinity, -Infinity];
	for (const [x, z] of ring) {
		b[0] = Math.min(b[0], x);
		b[1] = Math.min(b[1], z);
		b[2] = Math.max(b[2], x);
		b[3] = Math.max(b[3], z);
	}
	return b;
}

function triangles(rings: Point[][]): Point[] {
	const v = rings.map((ring) => ring.map(([x, z]) => new Vector2(x, z)));
	const points = rings.flat();
	return ShapeUtils.triangulateShape(v[0], v.slice(1)).flatMap((t) => t.map((i) => points[i]));
}

function inside([x, z]: Point, rings: Point[][]): boolean {
	let odd = false;
	for (const ring of rings) {
		for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
			const [ax, az] = ring[i];
			const [bx, bz] = ring[j];
			if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
		}
	}
	return odd;
}

/** 자리마다 늘 같은 값을 주는 난수 */
const spot = (x: number, z: number) => {
	const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
	return n - Math.floor(n);
};

/** 높은 건물이 트레이너보다 지나치게 커지지 않게 누른다. 높이가 없는 건물은 5m로 적혀 온다 */
function buildingHeight(meters: number, center: Point): number {
	const m = meters <= 5 ? 5 + spot(...center) * 5 : meters;
	return 0.1 + 2.1 * (1 - Math.exp(-m / 42));
}

const pause = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const RETRY_MS = 1200;

export type TownState = 'loading' | 'ready' | 'failed';

/** 실제 지도 자료로 채우는 동네 */
export class RealTown implements TownSource {
	#origin: { x: number; y: number };
	/** 지도 칸 하나가 화면에서 차지하는 너비 */
	#size: number;
	#cells = new Map<string, CellData>();
	#tiles = new Map<string, TownState>();
	readonly start: LonLat;
	/** 기준점이 있는 지도 칸의 상태. 둘레의 칸은 없어도 동네를 보여 줄 수 있다 */
	state: TownState = 'loading';
	onState: (state: TownState) => void = () => {};

	constructor(origin: LonLat) {
		this.start = origin;
		this.#origin = toTile(origin);
		this.#size = tileMeters(origin.lat) / METERS_PER_UNIT;
	}

	#tilesIn([x0, z0, x1, z1]: Bounds): [number, number][] {
		const list: [number, number][] = [];
		const tx = (x: number) => Math.floor(this.#origin.x + x / this.#size);
		const ty = (z: number) => Math.floor(this.#origin.y + z / this.#size);
		for (let x = tx(x0); x <= tx(x1); x++) for (let y = ty(z0); y <= ty(z1); y++) list.push([x, y]);
		return list;
	}

	near(x: number, z: number) {
		const reach = TOWN_RADIUS + CELL * 2;
		for (const [tx, ty] of this.#tilesIn([x - reach, z - reach, x + reach, z + reach])) {
			if (!this.#tiles.has(`${tx},${ty}`)) void this.#load(tx, ty);
		}
	}

	async #load(tx: number, ty: number) {
		const key = `${tx},${ty}`;
		let state: TownState = 'loading';
		this.#tiles.set(key, state);
		for (let left = 2; left > 0 && state !== 'ready'; left--) {
			try {
				await this.#read(await fetchMapTile(tx, ty), tx, ty);
				state = 'ready';
			} catch (error) {
				console.warn('지도를 받지 못했습니다', error);
				state = 'failed';
				if (left > 1) await pause(RETRY_MS);
			}
		}
		this.#tiles.set(key, state);
		if (tx !== Math.floor(this.#origin.x) || ty !== Math.floor(this.#origin.y)) return;
		this.state = state;
		this.onState(state);
	}

	#cellAt(ci: number, cj: number): CellData {
		const key = `${ci},${cj}`;
		let cell = this.#cells.get(key);
		if (!cell) this.#cells.set(key, (cell = { buildings: [], areas: [], roads: [] }));
		return cell;
	}

	/** 지도 칸의 내용을 화면의 네모 칸에 나눠 담는다. 화면이 멈추지 않게 조금씩 쉰다 */
	async #read(tile: VectorTile, tx: number, ty: number) {
		const left = (tx - this.#origin.x) * this.#size;
		const top = (ty - this.#origin.y) * this.#size;
		const frame: Bounds = [left, top, left + this.#size, top + this.#size];
		let started = performance.now();
		const each = async (name: string, use: (f: VectorTileFeature, at: Place) => void) => {
			const layer = tile.layers[name];
			if (!layer) return;
			const scale = this.#size / layer.extent;
			const at: Place = (p) => [left + p.x * scale, top + p.y * scale];
			for (let i = 0; i < layer.length; i++) {
				use(layer.feature(i), at);
				if (performance.now() - started > 10) {
					await pause();
					started = performance.now();
				}
			}
		};
		await each('landcover', (f, at) => {
			if (GREEN_LAND.has(String(f.properties.class))) this.#addArea(f, at, frame, FLOOR.park);
		});
		await each('landuse', (f, at) => {
			if (GREEN_USE.has(String(f.properties.class))) this.#addArea(f, at, frame, FLOOR.park);
		});
		await each('water', (f, at) => {
			if (f.properties.brunnel !== 'tunnel') this.#addArea(f, at, frame, FLOOR.water);
		});
		await each('transportation', (f, at) => this.#addRoad(f, at, frame));
		await each('building', (f, at) => this.#addBuilding(f, at, frame));
	}

	#addArea(feature: VectorTileFeature, at: Place, frame: Bounds, kind: number) {
		if (feature.type !== 3) return;
		const trees = kind === FLOOR.park && feature.properties.class !== 'pitch';
		for (const polygon of classifyRings(feature.loadGeometry())) {
			const rings = polygon.map((ring) => openRing(ring.map(at)));
			const [x0, z0, x1, z1] = boundsOf(rings[0]);
			const cells = (v: number) => Math.floor(v / CELL);
			for (let ci = cells(Math.max(x0, frame[0])); ci <= cells(Math.min(x1, frame[2])); ci++) {
				for (let cj = cells(Math.max(z0, frame[1])); cj <= cells(Math.min(z1, frame[3])); cj++) {
					const box: Bounds = [
						Math.max(ci * CELL, frame[0]),
						Math.max(cj * CELL, frame[1]),
						Math.min((ci + 1) * CELL, frame[2]),
						Math.min((cj + 1) * CELL, frame[3])
					];
					const cut = rings.map((ring) => clipRing(ring, box));
					if (cut[0].length < 3) continue;
					this.#cellAt(ci, cj).areas.push({ rings: cut.filter((r) => r.length > 2), kind, trees });
				}
			}
		}
	}

	#addRoad(feature: VectorTileFeature, at: Place, frame: Bounds) {
		const { class: kind, subclass, brunnel } = feature.properties;
		const base = subclass === 'pedestrian' ? ROAD_WIDTH.pedestrian : ROAD_WIDTH[String(kind)];
		if (feature.type !== 2 || !base || brunnel === 'tunnel') return;
		if (PATHS_NOT_DRAWN.has(String(subclass))) return;
		const width = feature.properties.ramp === 1 ? base * 0.6 : base;
		const avenue = width >= AVENUE_WIDTH;
		for (const raw of feature.loadGeometry()) {
			const line = raw.map(at).filter((p, i, all) => i === 0 || distance(p, all[i - 1]) > 0.01);
			if (line.length < 2) continue;
			const sides = line.map((p, i) => sidesOf(line[i - 1], p, line[i + 1], width));
			let from = 0;
			for (let i = 1; i < line.length; i++) {
				const to = from + distance(line[i - 1], line[i]);
				const mid: Point = [(line[i - 1][0] + line[i][0]) / 2, (line[i - 1][1] + line[i][1]) / 2];
				if (within(mid, frame)) {
					this.#cellAt(Math.floor(mid[0] / CELL), Math.floor(mid[1] / CELL)).roads.push({
						a: sides[i - 1],
						b: sides[i],
						from,
						to,
						kind: avenue ? FLOOR.avenue : FLOOR.road,
						y: 0.012 + width * 0.02
					});
				}
				from = to;
			}
		}
	}

	#addBuilding(feature: VectorTileFeature, at: Place, frame: Bounds) {
		const { render_height, hide_3d } = feature.properties;
		if (feature.type !== 3 || hide_3d) return;
		for (const polygon of classifyRings(feature.loadGeometry())) {
			const rings = polygon.map((ring) => openRing(ring.map(at))).filter((r) => r.length > 2);
			if (rings.length === 0) continue;
			const b = boundsOf(rings[0]);
			const center: Point = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
			if (!within(center, frame)) continue;
			const height = buildingHeight(Number(render_height ?? 5), center);
			this.#cellAt(Math.floor(center[0] / CELL), Math.floor(center[1] / CELL)).buildings.push({
				rings,
				height,
				center,
				reach: Math.min(b[2] - b[0], b[3] - b[1]) * 0.5
			});
		}
	}

	cell(ci: number, cj: number): CellBuilder | null {
		const box: Bounds = [ci * CELL, cj * CELL, (ci + 1) * CELL, (cj + 1) * CELL];
		for (const [x, y] of this.#tilesIn(box)) {
			const state = this.#tiles.get(`${x},${y}`);
			if (state !== 'ready' && state !== 'failed') return null;
		}
		const cell = new CellBuilder();
		cell.quad(
			[
				[box[0], box[1]],
				[box[2], box[1]],
				[box[2], box[3]],
				[box[0], box[3]]
			],
			0,
			FLOOR.block
		);
		const data = this.#cells.get(`${ci},${cj}`);
		if (!data) return cell;
		const water = data.areas.filter((a) => a.kind === FLOOR.water);
		for (const area of data.areas) {
			cell.ground(triangles(area.rings), area.kind === FLOOR.water ? 0.007 : 0.004, area.kind);
			if (area.trees) this.#plant(cell, area, water, data);
		}
		// 큰길이 작은 길 위에 오게 한다
		for (const r of [...data.roads].sort((p, q) => p.y - q.y)) cell.road(r.a, r.b, r.from, r.to, r.y, r.kind);
		for (const { rings, height, center, reach } of data.buildings) {
			for (const ring of rings) cell.walls(ring, height, center, reach);
			cell.roof(triangles(rings), height, center, reach);
		}
		return cell;
	}

	/** 공원에 나무를 심는다. 길, 물, 건물 위는 피한다 */
	#plant(cell: CellBuilder, area: Area, water: Area[], data: CellData) {
		const [x0, z0, x1, z1] = boundsOf(area.rings[0]);
		const step = 1.25;
		for (let x = Math.ceil(x0 / step) * step; x < x1; x += step) {
			for (let z = Math.ceil(z0 / step) * step; z < z1; z += step) {
				const r = spot(x, z);
				if (r < 0.45) continue;
				const p: Point = [x + (spot(z, x) - 0.5) * step, z + (r - 0.72) * step];
				if (!inside(p, area.rings) || water.some((w) => inside(p, w.rings))) continue;
				if (data.buildings.some((b) => inside(p, b.rings))) continue;
				if (data.roads.some((road) => inside(p, [[road.a[0], road.b[0], road.b[1], road.a[1]]]))) continue;
				cell.tree(...p, 0.6 + spot(x + 3, z) * 0.6);
			}
		}
	}
}

type Place = (p: { x: number; y: number }) => Point;

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const within = ([x, z]: Point, [x0, z0, x1, z1]: Bounds) => x >= x0 && x < x1 && z >= z0 && z < z1;

/** 지도 자료의 고리는 끝점이 시작점과 같다. 겹친 점을 뺀다 */
function openRing(ring: Point[]): Point[] {
	const last = ring.length - 1;
	return last > 0 && distance(ring[0], ring[last]) < 1e-6 ? ring.slice(0, last) : ring;
}

/** 꺾이는 곳이 벌어지지 않게 앞뒤 방향의 가운데로 길의 양쪽 점을 잡는다 */
function sidesOf(
	prev: Point | undefined,
	p: Point,
	next: Point | undefined,
	width: number
): [Point, Point] {
	const normal = (a: Point, b: Point): Point => {
		const l = distance(a, b);
		return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
	};
	const n1 = prev ? normal(prev, p) : normal(p, next!);
	const n2 = next ? normal(p, next) : n1;
	const m: Point = [n1[0] + n2[0], n1[1] + n2[1]];
	const l = Math.hypot(...m);
	const u: Point = l < 0.3 ? n1 : [m[0] / l, m[1] / l];
	const w = width / Math.max(0.55, u[0] * n1[0] + u[1] * n1[1]);
	return [
		[p[0] + u[0] * w, p[1] + u[1] * w],
		[p[0] - u[0] * w, p[1] - u[1] * w]
	];
}
