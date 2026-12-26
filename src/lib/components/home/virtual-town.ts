import { CELL, CellBuilder, FLOOR, type Point, type TownSource } from './town';

/** 위치를 쓰지 않을 때 보여 주는 가상 동네. 교차로를 조금씩 흔든 격자라 어디로 걸어도 이어진다 */
const BLOCKS = 3;
const BLOCK = CELL / BLOCKS;

function random(x: number, y: number, seed: number): number {
	let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 612390929);
	n = Math.imul(n ^ (n >>> 13), 1274126177);
	return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export const crossing = (i: number, j: number): Point => [
	(i + (random(i, j, 1) - 0.5) * 0.42) * BLOCK,
	(j + (random(i, j, 2) - 0.5) * 0.42) * BLOCK
];

const mod = (n: number, m: number) => ((n % m) + m) % m;
const river = (i: number) =>
	3 + Math.round(1.6 * Math.sin(i * 0.55) + 0.8 * Math.sin(i * 0.23 + 1));

function blockKind(i: number, j: number): 'water' | 'park' | 'plaza' | 'block' {
	if (mod(j, 13) === mod(river(i), 13)) return 'water';
	const v = random(i, j, 3);
	return v < 0.17 ? 'park' : v < 0.23 ? 'plaza' : 'block';
}

const between = (a: Point, b: Point, t: number): Point => [
	a[0] + (b[0] - a[0]) * t,
	a[1] + (b[1] - a[1]) * t
];

function street(cell: CellBuilder, a: Point, b: Point, wide: boolean, lift: number) {
	const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
	const w = wide ? 0.3 : 0.13;
	const nx = (-(b[1] - a[1]) / length) * w;
	const nz = ((b[0] - a[0]) / length) * w;
	const side = (p: Point): [Point, Point] => [
		[p[0] + nx, p[1] + nz],
		[p[0] - nx, p[1] - nz]
	];
	cell.road(side(a), side(b), 0, length, (wide ? 0.02 : 0.012) + lift, wide ? FLOOR.avenue : FLOOR.road);
}

function block(cell: CellBuilder, i: number, j: number) {
	const p = [crossing(i, j), crossing(i + 1, j), crossing(i + 1, j + 1), crossing(i, j + 1)];
	const at = (u: number, v: number) => between(between(p[0], p[1], u), between(p[3], p[2], u), v);
	const kind = blockKind(i, j);
	if (kind === 'water') cell.quad(p, 0, FLOOR.water);
	else {
		cell.quad([at(0.05, 0.05), at(0.95, 0.05), at(0.95, 0.95), at(0.05, 0.95)], 0.004, FLOOR[kind]);
	}
	street(cell, p[0], p[1], mod(j, 3) === 0, 0);
	street(cell, p[0], p[3], mod(i, 3) === 0, 0.001);
	if (kind === 'park') {
		for (let k = 0; k < 9; k++) {
			const [x, z] = at(0.18 + random(i, j, 20 + k) * 0.64, 0.18 + random(i, j, 40 + k) * 0.64);
			cell.tree(x, z, 0.75 + random(i, j, 60 + k) * 0.6);
		}
	}
	if (kind === 'plaza') {
		for (const [u, v] of [
			[0.2, 0.2],
			[0.8, 0.2],
			[0.2, 0.8],
			[0.8, 0.8]
		]) {
			cell.tree(...at(u, v), 0.7);
		}
	}
	if (kind === 'water' || kind === 'park') return;
	const nx = random(i, j, 5) < 0.5 ? 2 : 3;
	const ny = random(i, j, 6) < 0.5 ? 2 : 3;
	const downtown = random(i, j, 7) > 0.72;
	for (let x = 0; x < nx; x++) {
		for (let y = 0; y < ny; y++) {
			const r = random(i * 7 + x, j * 7 + y, 9);
			if (r < (kind === 'plaza' ? 0.75 : 0.1)) continue;
			const lot = (n: number, count: number, gap: number) => 0.13 + (0.74 * n) / count + gap;
			const u = [lot(x, nx, 0.028), lot(x + 1, nx, -0.028)];
			const v = [lot(y, ny, 0.028), lot(y + 1, ny, -0.028)];
			const height = 0.22 + r * 0.55 + (downtown && r > 0.6 ? 0.55 + r * 0.7 : 0);
			const box = (inset: number, h: number) => {
				const [u0, u1] = [u[0] + (u[1] - u[0]) * inset, u[1] - (u[1] - u[0]) * inset];
				const [v0, v1] = [v[0] + (v[1] - v[0]) * inset, v[1] - (v[1] - v[0]) * inset];
				cell.box([at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)], h);
			};
			box(0, height);
			if (height > 1.1) box(0.24, height + 0.16);
		}
	}
}

export const virtualTown: TownSource = {
	cell(ci, cj) {
		const cell = new CellBuilder();
		for (let a = 0; a < BLOCKS; a++) {
			for (let b = 0; b < BLOCKS; b++) block(cell, ci * BLOCKS + a, cj * BLOCKS + b);
		}
		return cell;
	}
};
