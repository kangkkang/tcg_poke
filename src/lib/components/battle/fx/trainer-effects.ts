import type { ParticleStage, Vec } from './particles';

/** 판에서 잰 자리. x, y는 가운데다 */
export interface Zone extends Vec {
	w: number;
	h: number;
}

export interface EffectPlace {
	/** 효과를 받는 포켓몬의 자리 */
	targets: Zone[];
	/** 에너지가 나오거나 교대할 포켓몬이 있던 자리 */
	sources: Zone[];
	/** 쓴 사람의 출전 존 3칸 */
	row: Zone[];
	/** 쓴 사람의 손패 */
	hand: Vec;
	/** 덱 카드를 보여 주는 가운데 */
	center: Zone;
}

export type TrainerEffectId =
	| 'heal'
	| 'petals'
	| 'water'
	| 'rocks'
	| 'volt'
	| 'blaze'
	| 'shadow'
	| 'swap'
	| 'smog'
	| 'fossil'
	| 'search'
	| 'draw';

const TAU = Math.PI * 2;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const ease = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

type Rgb = [number, number, number];
const GREEN: Rgb = [0.35, 1, 0.6];
const PINK: Rgb = [1, 0.55, 0.78];
const AQUA: Rgb = [0.35, 0.8, 1];
const AMBER: Rgb = [1, 0.62, 0.22];
const GOLD: Rgb = [1, 0.82, 0.35];
const VIOLET: Rgb = [0.78, 0.4, 1];

/** 번쩍임과 퍼지는 고리 */
function flash(fx: ParticleStage, at: Vec, size: number, color: Rgb, power = 1) {
	fx.spawn({ sprite: 'glow', ...at, size: [size * 1.1, size * 2.2], life: 0.5, color, add: 1, alpha: 0.95 * power, fadeIn: 0.05, fadeOut: 0.9, layer: 5 });
	fx.spawn({ sprite: 'rays', ...at, size: [size * 1.1, size * 2.5], life: 0.55, rot: rnd(0, 6), spin: 0.5, color, add: 1, alpha: 0.8 * power, fadeIn: 0.06, fadeOut: 0.8, layer: 5 });
	fx.spawn({ sprite: 'ring', ...at, size: [size * 0.3, size * 2.5], life: 0.55, color, add: 1, alpha: 0.9 * power, fadeIn: 0.04, fadeOut: 0.8, layer: 5 });
}

function sparks(fx: ParticleStage, at: Vec, count: number, speed: number, color: Rgb, gravity = 420) {
	for (let i = 0; i < count; i += 1) {
		const a = rnd(0, TAU);
		const v = speed * rnd(0.35, 1);
		fx.spawn({ sprite: 'streak', ...at, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, size: [rnd(26, 54), 8], life: rnd(0.3, 0.7), drag: 2.4, gravity, color, add: 1, fadeIn: 0.03, fadeOut: 0.6, layer: 6 });
	}
}

function twinkles(fx: ParticleStage, zone: Zone, count: number, color: Rgb, from: number, to: number) {
	fx.stream(from, to, count, () =>
		fx.spawn({ sprite: 'star', x: zone.x + rnd(-0.6, 0.6) * zone.w, y: zone.y + rnd(-0.6, 0.5) * zone.h, size: rnd(0.22, 0.5) * zone.w, life: rnd(0.3, 0.55), vy: -26, rot: rnd(-0.3, 0.3), color, add: 1, fadeIn: 0.3, fadeOut: 0.6, layer: 7 })
	);
}

/** 바닥에서 퍼지는 먼지나 안개 */
function dust(fx: ParticleStage, zone: Zone, count: number, color: Rgb, alpha: number, spread = 1) {
	const y = zone.y + zone.h * 0.46;
	for (let i = 0; i < count; i += 1) {
		const side = rnd(-1, 1);
		fx.spawn({ sprite: 'smoke', x: zone.x + side * zone.w * 0.3, y: y + rnd(-4, 8), vx: side * zone.w * 1.9 * spread, vy: rnd(-34, -6), drag: 3, size: [zone.w * 0.35, zone.w * rnd(0.7, 1.15)], life: rnd(0.6, 1), rot: rnd(0, 6), spin: rnd(-0.8, 0.8), color, alpha, fadeIn: 0.12, fadeOut: 0.7, layer: 3 });
	}
}

const fire = (fx: ParticleStage, x: number, y: number, w: number, life: number, layer = 2) =>
	fx.spawn({ sprite: 'fire', x, y: y - w * 0.8, size: [w * 0.8, w * 1.15], stretch: rnd(0.95, 1.25), life, vy: -w * 0.35, vx: rnd(-8, 8), rot: rnd(-0.14, 0.14), color: [1, 0.86, 0.7], add: 0.22, fadeIn: 0.05, fadeOut: 0.12, layer });

const EFFECTS: Record<TrainerEffectId, (fx: ParticleStage, place: EffectPlace) => void> = {
	/** 상처약: 빛 두 가닥이 감아 오르고 유리 십자가 떠오른다 */
	heal(fx, { targets: [z] }) {
		if (!z) return;
		const floor = z.y + z.h * 0.5;
		fx.spawn({ sprite: 'glow', x: z.x, y: z.y, size: z.w * 1.7, stretch: 1.5, life: 1.35, color: GREEN, add: 1, alpha: 0.5, fadeIn: 0.25, layer: 0 });
		for (let i = 0; i < 3; i += 1) {
			fx.spawn({ sprite: 'ring', x: z.x, y: floor, size: [z.w * 0.3, z.w * 2], stretch: 0.32, life: 0.8, delay: i * 0.22, color: GREEN, add: 1, layer: 1 });
		}
		for (let strand = 0; strand < 2; strand += 1) {
			for (let i = 0; i < 46; i += 1) {
				const phase = strand * Math.PI;
				fx.spawn({
					sprite: 'glow', x: 0, y: 0, size: rnd(0.13, 0.22) * z.w, life: 0.85, delay: i * 0.012, color: i % 5 ? GREEN : [0.9, 1, 0.92], add: 1, fadeIn: 0.1, fadeOut: 0.5,
					path: (t) => {
						const a = phase + t * 9.5 - i * 0.055;
						const depth = Math.sin(a);
						return { x: z.x + Math.cos(a) * z.w * (0.62 - 0.16 * t), y: floor - ease(t) * z.h * 1.12 + depth * z.w * 0.13, scale: 0.75 + 0.35 * depth, alpha: 0.6 + 0.4 * depth, layer: depth > 0 ? 6 : -1 };
					}
				});
			}
		}
		fx.stream(0.15, 0.8, 11, (_, i) =>
			fx.spawn({ sprite: 'plus', x: z.x + ((i * 0.381) % 1 - 0.5) * z.w * 1.15, y: floor - rnd(0, 0.35) * z.h, vy: -z.h * rnd(0.55, 0.85), drag: 0.6, size: [z.w * rnd(0.12, 0.17), z.w * rnd(0.2, 0.34)], life: rnd(0.65, 0.85), frame: i * 2, fps: 14, fadeIn: 0.15, fadeOut: 0.4, layer: i % 3 ? 6 : 2 })
		);
		fx.at(0.42, () => flash(fx, z, z.w * 0.8, GREEN, 0.65));
		twinkles(fx, z, 12, [0.8, 1, 0.88], 0.35, 1);
	},

	/** 민화: 꽃잎이 회오리치며 감싸고, 활짝 흩날린다 */
	petals(fx, { targets: [z] }) {
		if (!z) return;
		const floor = z.y + z.h * 0.55;
		fx.spawn({ sprite: 'glow', x: z.x, y: z.y, size: z.w * 1.9, stretch: 1.3, life: 1.4, color: [0.75, 1, 0.6], add: 1, alpha: 0.45, fadeIn: 0.3, layer: 0 });
		for (let i = 0; i < 5; i += 1) {
			fx.spawn({ sprite: 'wind', x: 0, y: 0, size: z.w * rnd(1.1, 1.6), stretch: 0.6, life: 0.9, delay: i * 0.1, color: PINK, add: 1, alpha: 0.6, still: true, path: (t) => ({ x: z.x + Math.sin(t * 7 + i * 2) * z.w * 0.25, y: floor - (i * 0.2 + t * 0.35) * z.h, rot: -0.12 + i * 0.06, layer: i % 2 ? 4 : -1 }) });
		}
		for (let i = 0; i < 78; i += 1) {
			const start = rnd(0, TAU);
			const rise = rnd(0.65, 1.25);
			const radius = rnd(0.52, 0.95);
			const turn = rnd(7, 10);
			const out = rnd(0.5, 1.5);
			const size = rnd(0.13, 0.27) * z.w;
			fx.spawn({
				sprite: 'petal', x: 0, y: 0, size, life: rnd(1.05, 1.4), delay: rnd(0, 0.25), frame: rnd(0, 28), fps: rnd(16, 34), fadeIn: 0.1, fadeOut: 0.3,
				path: (t) => {
					const a = start + t * turn;
					const depth = Math.sin(a);
					const burst = Math.max(0, t - 0.55) / 0.45;
					const r = z.w * (radius * (0.45 + 0.55 * ease(Math.min(1, t * 2.4))) + burst * out);
					return { x: z.x + Math.cos(a) * r, y: floor - ease(Math.min(1, t * 1.35)) * z.h * rise + depth * r * 0.28 + burst * burst * z.h * 0.35, rot: a * 0.7, scale: 0.8 + 0.4 * depth, alpha: 0.72 + 0.28 * depth, layer: depth > -0.1 ? 6 : -1 };
				}
			});
		}
		fx.at(0.62, () => flash(fx, z, z.w * 0.85, [1, 0.72, 0.86], 0.7));
		twinkles(fx, z, 14, [1, 0.9, 0.95], 0.5, 1.2);
	},

	/** 이슬: 물방울이 모여 큰 방울이 되고, 떨어져 왕관 모양으로 튄다 */
	water(fx, { targets: [z] }) {
		if (!z) return;
		const top = { x: z.x, y: z.y - z.h * 0.42 };
		const floor = z.y + z.h * 0.3;
		for (let i = 0; i < 18; i += 1) {
			const a = (i / 18) * TAU + rnd(-0.2, 0.2);
			const r = z.w * rnd(1, 1.5);
			const swirl = rnd(1.4, 2.4);
			fx.spawn({
				sprite: 'drop', x: 0, y: 0, size: z.w * rnd(0.09, 0.2), life: rnd(0.42, 0.58), delay: i * 0.008, fadeIn: 0.2, fadeOut: 0.06, layer: 4,
				path: (t) => {
					const k = 1 - ease(t);
					return { x: top.x + Math.cos(a + t * swirl) * r * k, y: top.y + Math.sin(a + t * swirl) * r * 0.75 * k };
				}
			});
		}
		const big = z.w * 0.52;
		fx.spawn({ sprite: 'glow', ...top, size: [z.w * 0.4, z.w * 1.5], life: 0.62, delay: 0.2, color: AQUA, add: 1, alpha: 0.7, fadeIn: 0.5, layer: 3 });
		fx.spawn({
			sprite: 'drop', x: 0, y: 0, size: big, life: 0.52, delay: 0.26, fadeIn: 0.1, fadeOut: 0.02, layer: 5,
			path: (t) => {
				const fall = Math.max(0, (t - 0.62) / 0.38);
				return { x: top.x, y: lerp(top.y, floor, fall * fall), scale: Math.min(1, 0.25 + t * 1.45) * (1 + 0.05 * Math.sin(t * 34)) };
			}
		});
		fx.at(0.77, () => {
			fx.spawn({ sprite: 'splash', x: z.x, y: floor - z.w * 0.1, size: z.w * 2.3, life: 0.78, fadeIn: 0.01, fadeOut: 0.12, layer: 5 });
			fx.spawn({ sprite: 'glow', x: z.x, y: floor, size: [z.w, z.w * 2.2], life: 0.45, color: AQUA, add: 1, alpha: 0.85, fadeIn: 0.04, fadeOut: 0.9, layer: 4 });
			for (let i = 0; i < 3; i += 1) {
				fx.spawn({ sprite: 'ring', x: z.x, y: floor + 6, size: [z.w * 0.4, z.w * (2.2 + i * 0.4)], stretch: 0.36, life: 0.7, delay: i * 0.09, color: AQUA, add: 1, alpha: 0.75, layer: 2 });
			}
			for (let i = 0; i < 30; i += 1) {
				const a = rnd(-Math.PI, 0);
				const v = rnd(140, 420);
				fx.spawn({ sprite: 'drop', x: z.x + rnd(-0.3, 0.3) * z.w, y: floor, vx: Math.cos(a) * v * 0.8, vy: Math.sin(a) * v, gravity: 980, size: [z.w * rnd(0.05, 0.12), z.w * 0.03], life: rnd(0.45, 0.75), fadeIn: 0.02, fadeOut: 0.25, layer: 6 });
			}
			dust(fx, { ...z, y: floor - z.h * 0.4 }, 7, [0.72, 0.9, 1], 0.3, 1.1);
		});
		twinkles(fx, z, 9, [0.8, 0.95, 1], 0.85, 1.3);
	},

	/** 웅: 바위가 솟아 돌다가 한가운데로 부딪쳐 터진다 */
	rocks(fx, { targets: [z] }) {
		if (!z) return;
		const floor = z.y + z.h * 0.55;
		dust(fx, z, 9, [0.72, 0.56, 0.4], 0.75, 0.8);
		fx.spawn({ sprite: 'glow', x: z.x, y: z.y, size: [z.w * 0.4, z.w * 1.5], life: 0.8, color: AMBER, add: 1, alpha: 0.7, fadeIn: 0.7, fadeOut: 0.05, layer: 0 });
		for (let i = 0; i < 17; i += 1) {
			const a0 = (i / 17) * TAU;
			const size = z.w * rnd(0.32, 0.66);
			const lane = rnd(0.82, 1.18);
			const lift = rnd(-0.28, 0.24);
			fx.spawn({
				sprite: 'rock', x: 0, y: 0, size, life: 0.8, frame: rnd(0, 14), fps: rnd(9, 20), fadeIn: 0.05, fadeOut: 0.02,
				path: (t) => {
					const up = ease(Math.min(1, t / 0.42));
					const pull = Math.max(0, (t - 0.68) / 0.32) ** 3;
					const a = a0 + t * 5.2 + pull * 1.5;
					const depth = Math.sin(a);
					const r = z.w * lane * (1 - pull);
					return { x: z.x + Math.cos(a) * r, y: lerp(floor + z.h * 0.12, z.y + lift * z.h * (1 - pull), up) + depth * r * 0.3 * up, scale: 0.78 + 0.32 * depth, layer: depth > 0 ? 5 : -1 };
				}
			});
		}
		fx.at(0.79, () => {
			flash(fx, z, z.w * 1.05, AMBER);
			fx.spawn({ sprite: 'star', x: z.x, y: z.y, size: [z.w * 1.4, z.w * 2.6], life: 0.35, color: [1, 0.92, 0.75], add: 1, fadeIn: 0.03, fadeOut: 0.85, layer: 7 });
			for (let i = 0; i < 26; i += 1) {
				const a = rnd(0, TAU);
				const v = rnd(150, 520);
				fx.spawn({ sprite: pick(['rock', 'plate'] as const), x: z.x, y: z.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, gravity: 1050, drag: 0.6, size: z.w * rnd(0.1, 0.32), life: rnd(0.45, 0.75), frame: rnd(0, 14), fps: rnd(18, 34), fadeIn: 0.01, fadeOut: 0.3, layer: 6 });
			}
			sparks(fx, z, 22, 520, [1, 0.75, 0.4]);
			dust(fx, z, 12, [0.78, 0.62, 0.45], 0.8, 1.3);
		});
	},

	/** 마티스: 대기 포켓몬에게서 번개가 뻗고 에너지 구슬이 옮겨 간다 */
	volt(fx, { targets: [z], sources }) {
		if (!z) return;
		const from = sources.length > 0 ? sources : [{ ...z, y: z.y + z.h }];
		for (const s of from) {
			const dx = z.x - s.x;
			const dy = z.y - s.y;
			const length = Math.hypot(dx, dy);
			const angle = Math.atan2(dy, dx);
			fx.stream(0, 0.32, 5, () => fx.spawn({ sprite: 'burst', x: s.x, y: s.y, size: s.w * rnd(1.4, 1.9), life: 0.1, frame: Math.floor(rnd(0, 6)), still: true, rot: rnd(0, 6), add: 0.9, fadeIn: 0.01, layer: 4 }));
			fx.stream(0.18, 0.82, 11, () => {
				for (let k = 0; k < 2; k += 1) {
					fx.spawn({ sprite: 'bolt', x: s.x + dx / 2, y: s.y + dy / 2, size: length * 1.02, stretch: rnd(0.55, 1) * (Math.random() < 0.5 ? -1 : 1) * Math.min(1, 260 / length), life: 0.1, rot: angle, frame: Math.floor(rnd(0, 8)), still: true, add: 0.9, alpha: k ? 0.65 : 1, fadeIn: 0.01, fadeOut: 0.6, layer: 4 });
				}
			});
			fx.stream(0.2, 0.62, 7, (_, i) => {
				const bend = rnd(-0.25, 0.25) * length;
				for (let trail = 0; trail < 5; trail += 1) {
					fx.spawn({ sprite: trail ? 'glow' : 'star', x: 0, y: 0, size: z.w * (trail ? 0.24 - trail * 0.03 : 0.5), life: 0.3, delay: trail * 0.018, color: GOLD, add: 1, alpha: trail ? 0.7 : 1, fadeIn: 0.1, fadeOut: 0.1, layer: 5, path: (t) => ({ x: s.x + dx * ease(t) - Math.sin(angle) * Math.sin(t * Math.PI) * bend, y: s.y + dy * ease(t) + Math.cos(angle) * Math.sin(t * Math.PI) * bend, rot: i }) });
				}
			});
		}
		fx.stream(0.45, 1.15, 13, () => fx.spawn({ sprite: 'burst', x: z.x + rnd(-6, 6), y: z.y + rnd(-6, 6), size: z.w * rnd(1.25, 1.85), life: 0.11, frame: Math.floor(rnd(0, 6)), still: true, rot: rnd(0, 6), add: 0.9, fadeIn: 0.01, layer: 5 }));
		fx.spawn({ sprite: 'glow', x: z.x, y: z.y, size: z.w * 1.9, life: 0.95, delay: 0.4, color: GOLD, add: 1, alpha: 0.6, fadeIn: 0.2, layer: 0 });
		fx.at(0.86, () => {
			flash(fx, z, z.w * 0.9, GOLD, 0.8);
			sparks(fx, z, 34, 640, [1, 0.93, 0.6]);
		});
	},

	/** 강연: 불길이 출전 존을 휩쓸고 불꽃 포켓몬에게 옮겨붙는다 */
	blaze(fx, { targets, row }) {
		const first = row[0];
		const last = row.at(-1);
		if (!first || !last) return;
		const left = first.x - first.w * 0.9;
		const right = last.x + last.w * 0.9;
		const base = first.y + first.h * 0.52;
		const w = first.w;
		fx.stream(0, 0.72, 58, (t) => {
			const x = lerp(left, right, t) + rnd(-0.32, 0.2) * w;
			fire(fx, x, base + rnd(-6, 10), w * rnd(0.5, 0.95), rnd(0.45, 0.72), pick([1, 2, 3]));
			if (Math.random() < 0.5) fire(fx, x - w * 0.3, base - first.h * rnd(0.1, 0.4), w * rnd(0.3, 0.55), rnd(0.35, 0.5), 3);
		});
		fx.stream(0, 0.72, 16, (t) => {
			const x = lerp(left, right, t);
			fx.spawn({ sprite: 'glow', x, y: base - first.h * 0.35, size: w * 2.1, life: 0.6, color: [1, 0.42, 0.1], add: 1, alpha: 0.5, layer: 0 });
			// 불꽃의 아래쪽을 이어 한 덩어리로 보이게 한다
			fx.spawn({ sprite: 'glow', x, y: base, size: w * 1.5, stretch: 0.42, life: 0.55, color: [1, 0.5, 0.14], add: 1, alpha: 0.45, layer: 4 });
			fx.spawn({ sprite: 'smoke', x: x - w * 0.4, y: base - first.h * 0.9, vy: -70, size: [w * 0.6, w * 1.3], life: 0.9, delay: 0.15, rot: rnd(0, 6), spin: rnd(-0.6, 0.6), color: [0.2, 0.15, 0.14], alpha: 0.4, fadeIn: 0.3, layer: 1 });
		});
		fx.stream(0, 1.1, 60, (t) =>
			fx.spawn({ sprite: 'glow', x: lerp(left, right, Math.min(1, t * 1.4)) + rnd(-0.6, 0.6) * w, y: base - rnd(0, 0.7) * first.h, vx: rnd(-40, 60), vy: rnd(-230, -90), drag: 0.7, size: rnd(5, 11), life: rnd(0.5, 1), color: [1, rnd(0.45, 0.8), 0.2], add: 1, fadeIn: 0.05, layer: 6 })
		);
		for (const z of targets) {
			const hit = 0.72 * ((z.x - left) / (right - left)) + 0.12;
			fx.at(hit, () => flash(fx, z, z.w * 0.8, [1, 0.5, 0.15], 0.75));
			fx.stream(hit, 1.25, 26, () => {
				const side = rnd(-1, 1);
				fire(fx, z.x + side * z.w * 0.52, z.y + z.h * (0.52 - 0.1 * Math.abs(side)), z.w * rnd(0.26, 0.5), rnd(0.4, 0.6), Math.abs(side) > 0.5 ? 4 : -1);
			});
		}
	},

	/** 비주기: 검은 연기가 양옆에서 밀려와 포켓몬에게 보랏빛 기운으로 솟는다 */
	shadow(fx, { targets, row }) {
		const first = row[0];
		const last = row.at(-1);
		if (!first || !last) return;
		const mid = (first.x + last.x) / 2;
		const half = (last.x - first.x) / 2 + first.w * 0.7;
		const base = first.y + first.h * 0.5;
		const w = first.w;
		fx.stream(0, 0.5, 56, (t, i) => {
			const side = i % 2 ? 1 : -1;
			const x = mid + side * half * (1.1 - t * 1.1);
			fx.spawn({ sprite: 'smoke', x, y: base - rnd(-0.06, 0.55) * first.h, vx: -side * w * 1.1, vy: rnd(-46, -8), drag: 1, size: [w * 0.6, w * rnd(1.1, 1.7)], life: rnd(0.7, 1.05), rot: rnd(0, 6), spin: rnd(-1, 1), color: pick([[0.16, 0.06, 0.26], [0.09, 0.04, 0.15], [0.34, 0.12, 0.5]] as Rgb[]), alpha: 0.8, fadeIn: 0.2, fadeOut: 0.55, layer: i % 3 ? 2 : 0 });
		});
		fx.stream(0.1, 0.8, 12, (t, i) => fx.spawn({ sprite: 'glow', x: mid + rnd(-1, 1) * half, y: base - rnd(0, 0.4) * first.h, size: w * rnd(0.9, 1.5), life: 0.5, color: i % 3 ? VIOLET : [1, 0.2, 0.45], add: 1, alpha: 0.35, fadeIn: 0.4, layer: 1 }));
		for (const z of targets) {
			fx.at(0.62, () => {
				flash(fx, z, z.w * 0.75, VIOLET, 0.8);
				fx.spawn({ sprite: 'ring', x: z.x, y: base, size: [z.w * 0.4, z.w * 1.9], stretch: 0.32, life: 0.6, color: VIOLET, add: 1, layer: 3 });
			});
			fx.stream(0.6, 1.2, 30, () => {
				const side = rnd(-1, 1);
				fx.spawn({ sprite: 'streak', x: z.x + side * z.w * 0.58, y: z.y + z.h * rnd(0, 0.5), vy: -rnd(260, 520), size: rnd(0.5, 1) * z.w, stretch: rnd(0.35, 0.8), rot: -Math.PI / 2, life: rnd(0.3, 0.5), color: Math.random() < 0.3 ? [1, 0.55, 0.85] : VIOLET, add: 1, fadeIn: 0.15, layer: Math.abs(side) > 0.4 ? 5 : -1 });
			});
		}
		fx.stream(0.2, 1.1, 30, () => fx.spawn({ sprite: 'glow', x: mid + rnd(-1, 1) * half, y: base, vy: rnd(-190, -60), vx: rnd(-20, 20), size: rnd(5, 10), life: rnd(0.5, 0.9), color: [0.9, 0.5, 1], add: 1, layer: 6 }));
	},

	/** 초련: 두 포켓몬을 바람이 감아올리고 서로 엇갈려 자리를 바꾼다 */
	swap(fx, { targets: [a], sources: [other] }) {
		if (!a) return;
		const b = other ?? { ...a, y: a.y - a.h };
		const dx = b.x - a.x;
		const dy = b.y - a.y;
		const length = Math.hypot(dx, dy);
		const angle = Math.atan2(dy, dx);
		const along = (t: number, side: number) => {
			const bow = Math.sin(t * Math.PI) * Math.max(length * 0.42, a.w * 0.6) * side;
			return { x: a.x + dx * t - Math.sin(angle) * bow, y: a.y + dy * t + Math.cos(angle) * bow };
		};
		for (const z of [a, b]) {
			for (let i = 0; i < 13; i += 1) {
				const level = i / 12;
				fx.spawn({ sprite: 'ring', x: 0, y: 0, size: a.w * (0.5 + 0.5 * level) * (z === a ? 1.25 : 0.95), stretch: 0.3, life: 0.75, delay: level * 0.22, color: i % 3 ? VIOLET : [1, 0.75, 0.95], add: 1, alpha: 0.7, layer: 3, path: (t) => ({ x: z.x + Math.sin(t * 16 + i) * 5, y: z.y + z.h * (0.55 - level * 0.9 - t * 0.3) }) });
			}
			fx.spawn({ sprite: 'glow', x: z.x, y: z.y, size: z.w * 1.8, life: 1, color: VIOLET, add: 1, alpha: 0.5, fadeIn: 0.25, layer: 0 });
		}
		for (const side of [1, -1]) {
			for (let i = 0; i < 24; i += 1) {
				const wide = rnd(0.75, 1.25);
				fx.spawn({
					sprite: 'wind', x: 0, y: 0, size: Math.max(length * 0.55, a.w), stretch: rnd(0.45, 0.8), still: true, life: 0.5, delay: 0.2 + i * 0.022, color: i % 4 ? [0.88, 0.55, 1] : [1, 0.85, 0.97], add: 1, alpha: 0.75, fadeIn: 0.25, fadeOut: 0.4, layer: 4,
					path: (t) => {
						const k = side > 0 ? t : 1 - t;
						const p = along(k, wide * side);
						const q = along(k + 0.02, wide * side);
						return { ...p, rot: Math.atan2(q.y - p.y, q.x - p.x) };
					}
				});
			}
			fx.stream(0.18, 0.75, 22, () => {
				const wide = rnd(0.4, 1.5);
				fx.spawn({ sprite: 'petal', x: 0, y: 0, size: a.w * rnd(0.09, 0.18), life: 0.6, frame: rnd(0, 28), fps: 30, color: [0.92, 0.72, 1.1], layer: 5, path: (t) => ({ ...along(side > 0 ? t : 1 - t, wide * side), rot: t * 7 }) });
			});
		}
		fx.at(0.66, () => {
			flash(fx, a, a.w * 0.8, [1, 0.72, 0.95], 0.8);
			flash(fx, b, b.w * 0.8, [1, 0.72, 0.95], 0.7);
		});
		twinkles(fx, a, 10, [1, 0.88, 1], 0.6, 1.2);
		twinkles(fx, b, 6, [1, 0.88, 1], 0.6, 1.2);
	},

	/** 독수: 독안개가 카드를 삼키고, 카드의 빛이 손패로 돌아온다 */
	smog(fx, { targets: [z], hand }) {
		if (!z) return;
		fx.stream(0, 0.6, 44, (t, i) => {
			const a = i * 2.4;
			const r = z.w * (0.75 - t * 0.45);
			fx.spawn({ sprite: 'smoke', x: z.x + Math.cos(a) * r, y: z.y + Math.sin(a) * r * 1.25, vx: -Math.sin(a) * 60, vy: Math.cos(a) * 50 - 22, drag: 0.8, size: [z.w * 0.5, z.w * rnd(0.95, 1.5)], life: rnd(0.75, 1.1), rot: rnd(0, 6), spin: rnd(0.4, 1.4), color: pick([[0.52, 0.2, 0.7], [0.36, 0.12, 0.52], [0.42, 0.62, 0.26], [0.66, 0.32, 0.82]] as Rgb[]), alpha: 0.85, fadeIn: 0.16, fadeOut: 0.55, layer: 3 });
		});
		fx.stream(0.08, 0.95, 22, () => {
			const x = z.x + rnd(-0.6, 0.6) * z.w;
			const sway = rnd(0, 6);
			const y = z.y + z.h * rnd(0, 0.5);
			const rise = z.h * rnd(0.5, 1);
			const size = z.w * rnd(0.08, 0.26);
			fx.spawn({ sprite: 'bubble', x: 0, y: 0, size, life: rnd(0.55, 0.9), fadeIn: 0.15, fadeOut: 0.05, layer: 5, path: (t) => ({ x: x + Math.sin(sway + t * 7) * 7, y: y - rise * t, scale: 0.6 + 0.4 * t }) });
		});
		fx.spawn({ sprite: 'glow', x: z.x, y: z.y, size: z.w * 2, life: 1.1, color: [0.65, 0.25, 0.95], add: 1, alpha: 0.5, fadeIn: 0.3, layer: 0 });
		const dx = hand.x - z.x;
		const dy = hand.y - z.y;
		for (let i = 0; i < 26; i += 1) {
			fx.spawn({ sprite: i ? 'glow' : 'star', x: 0, y: 0, size: z.w * (i ? 0.5 - i * 0.016 : 1.1), life: 0.52, delay: 0.62 + i * 0.012, color: i % 4 ? VIOLET : [1, 0.9, 1], add: 1, alpha: i ? 0.55 : 1, fadeIn: 0.12, fadeOut: 0.12, layer: 6, path: (t) => ({ x: z.x + dx * ease(t) + Math.sin(t * Math.PI) * z.w * 0.6, y: z.y + dy * ease(t) - Math.sin(t * Math.PI) * z.h * 0.25 }) });
		}
		fx.at(1.12, () => flash(fx, hand, z.w * 0.6, VIOLET, 0.7));
	},

	/** 화석: 돌판이 카드를 덮고 있다가 빛에 갈라져 터진다 */
	fossil(fx, { targets: [z] }) {
		if (!z) return;
		const cols = 5;
		const rows = 7;
		for (let i = 0; i < cols * rows; i += 1) {
			const u = ((i % cols) + 0.5) / cols - 0.5 + rnd(-0.03, 0.03);
			const v = (Math.floor(i / cols) + 0.5) / rows - 0.5 + rnd(-0.02, 0.02);
			const speed = rnd(1.4, 3.2);
			const turn = rnd(-7, 7);
			const up = rnd(0.2, 1);
			const size = z.w * rnd(0.3, 0.42);
			const frame = pick([0, 5, 14, 13]);
			const rot = rnd(0, 6);
			fx.spawn({
				sprite: 'plate', x: 0, y: 0, size, life: 1.15, frame, still: true, fadeIn: 0.06, fadeOut: 0.28, layer: 4,
				path: (t) => {
					const out = Math.max(0, t - 0.4) * 1.15;
					const shake = t < 0.4 ? Math.sin(t * 160 + i) * t * 5 : 0;
					return { x: z.x + u * z.w * (1 + out * speed * 2.4) + shake, y: z.y + v * z.h * (1 + out * speed * 1.3) - out * up * z.h * 1.2 + out * out * z.h * 3, rot: rot + out * turn, scale: 1 - out * 0.35 };
				}
			});
		}
		fx.spawn({ sprite: 'rays', x: z.x, y: z.y, size: [z.w * 0.4, z.w * 2.3], life: 0.5, spin: 0.7, color: GOLD, add: 1, fadeIn: 0.8, fadeOut: 0.05, layer: 5 });
		fx.spawn({ sprite: 'glow', x: z.x, y: z.y, size: [z.w * 0.3, z.w * 1.5], life: 0.48, color: [1, 0.7, 0.3], add: 1, fadeIn: 0.85, fadeOut: 0.05, layer: 5 });
		fx.stream(0, 0.4, 9, () => dust(fx, z, 1, [0.78, 0.68, 0.55], 0.55, 0.6));
		fx.at(0.46, () => {
			flash(fx, z, z.w, GOLD);
			sparks(fx, z, 24, 520, [1, 0.85, 0.55]);
			dust(fx, z, 14, [0.8, 0.7, 0.56], 0.85, 1.4);
			for (let i = 0; i < 20; i += 1) {
				const a = rnd(0, TAU);
				fx.spawn({ sprite: 'rock', x: z.x, y: z.y, vx: Math.cos(a) * rnd(120, 460), vy: Math.sin(a) * rnd(120, 420) - 140, gravity: 1000, size: z.w * rnd(0.06, 0.16), life: rnd(0.45, 0.8), frame: rnd(0, 14), fps: 24, fadeIn: 0.01, fadeOut: 0.3, layer: 6 });
			}
		});
	},

	/** 몬스터볼: 펼친 덱을 빛이 훑고, 찾은 카드가 떠오른다 */
	search(fx, { center: c }) {
		fx.spawn({ sprite: 'glow', x: c.x, y: c.y, size: c.w * 4.2, stretch: 0.8, life: 1.9, color: [0.3, 0.6, 1], add: 1, alpha: 0.4, fadeIn: 0.15, layer: 0 });
		fx.stream(0.34, 0.8, 30, (t) => {
			const x = c.x + lerp(-1.75, 1.75, t) * c.w;
			fx.spawn({ sprite: 'streak', x, y: c.y, size: c.h * 1.9, stretch: 1.1, rot: Math.PI / 2, life: 0.2, color: [0.65, 0.92, 1], add: 1, alpha: 0.75, layer: 3 });
			fx.spawn({ sprite: 'star', x: x + rnd(-10, 10), y: c.y + rnd(-0.5, 0.5) * c.h, size: rnd(18, 44), life: 0.35, vy: -30, color: [0.75, 0.95, 1], add: 1, layer: 4 });
		});
		fx.at(0.98, () => {
			flash(fx, { x: c.x, y: c.y - c.h * 0.18 }, c.w * 1.15, GOLD);
			sparks(fx, { x: c.x, y: c.y - c.h * 0.18 }, 26, 480, GOLD, 200);
		});
		fx.spawn({ sprite: 'rays', x: c.x, y: c.y - c.h * 0.18, size: c.w * 3.4, life: 1, delay: 1, spin: 0.5, color: GOLD, add: 1, alpha: 0.75, fadeIn: 0.15, fadeOut: 0.3, layer: -1 });
		twinkles(fx, { ...c, y: c.y - c.h * 0.18, w: c.w * 1.5, h: c.h * 1.2 }, 14, [1, 0.95, 0.7], 1.05, 1.7);
	},

	/** 박사의 연구: 덱에서 빛기둥과 함께 카드가 솟는다 */
	draw(fx, { center: c }) {
		const floor = c.y + c.h * 0.75;
		fx.spawn({ sprite: 'glow', x: c.x, y: c.y, size: c.w * 4, stretch: 0.9, life: 1.5, color: AQUA, add: 1, alpha: 0.4, fadeIn: 0.15, layer: 0 });
		for (let i = 0; i < 4; i += 1) {
			fx.spawn({ sprite: 'ring', x: c.x, y: floor, size: [c.w * 0.8, c.w * 3.4], stretch: 0.28, life: 0.85, delay: i * 0.2, color: AQUA, add: 1, alpha: 0.85, layer: 1 });
		}
		fx.stream(0, 0.9, 44, () => fx.spawn({ sprite: 'streak', x: c.x + rnd(-1.3, 1.3) * c.w, y: floor - rnd(0, 0.3) * c.h, vy: -rnd(240, 520), size: rnd(40, 100), stretch: 0.6, rot: -Math.PI / 2, life: rnd(0.35, 0.6), color: Math.random() < 0.25 ? [1, 1, 1] : AQUA, add: 1, alpha: 0.85, layer: Math.random() < 0.4 ? 4 : -1 }));
		for (const [i, side] of [-0.62, 0.62].entries()) {
			const at = { x: c.x + side * c.w, y: c.y };
			fx.at(0.42 + i * 0.16, () => flash(fx, at, c.w * 0.85, AQUA, 0.75));
			twinkles(fx, { ...at, w: c.w, h: c.h }, 8, [0.85, 0.97, 1], 0.5 + i * 0.16, 1.2);
		}
	}
};

export function playTrainerEffect(id: TrainerEffectId, fx: ParticleStage, place: EffectPlace) {
	EFFECTS[id](fx, place);
}
