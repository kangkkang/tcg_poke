import { normalizeEnergyType } from '#lib/domain/ko-translator';
import type { FxShaderId } from './fx-shaders';

type Rgb = [number, number, number];

interface AttackFx {
	shader: FxShaderId;
	color1?: Rgb;
	color2?: Rgb;
	/** 멀리서 쏘는 타입은 몸이 끝까지 돌진하지 않고 앞으로 나갔다가 쏜다 */
	ranged: boolean;
}

/** 공격이 맞는 순간(ms). 돌진과 피해 숫자도 이 시각에 맞춘다 */
export const ATTACK_HIT_MS = 340;
export const ATTACK_FX_MS = 1200;
export const PLACEMENT_FX_MS = 950;
/** 함정과 뒷면 카드는 짧게 */
export const TRAP_SET_FX_MS = 440;
/** 기절한 순간부터 프라이즈가 날아가기 시작할 때까지 */
/** 맞고 피해 숫자를 볼 시간을 준 뒤에 기절한다 */
export const KNOCKOUT_AFTER_HIT_MS = 420;
export const PRIZE_DELAY_MS = 560;
export const PRIZE_FLIGHT_MS = 960;
export const PRIZE_STAGGER_MS = 160;
/** 기절과 프라이즈 이펙트가 모두 끝나는 시각 */
export const KNOCKOUT_FX_MS = PRIZE_DELAY_MS + PRIZE_FLIGHT_MS + PRIZE_STAGGER_MS;
/** 멀리서 쏘는 타입이 앞으로 나가는 거리(상대까지의 비율) */
export const RANGED_LUNGE = 0.2;

const ATTACK_FX: Record<string, AttackFx> = {
	Fire: { shader: 'fire', ranged: true },
	Water: { shader: 'water', ranged: true },
	Lightning: { shader: 'lightning', ranged: true },
	Grass: { shader: 'grass', ranged: true },
	Psychic: { shader: 'psychic', ranged: true },
	Fighting: { shader: 'fighting', color1: [1, 0.46, 0.1], color2: [1, 0.86, 0.5], ranged: false },
	Darkness: { shader: 'darkness', ranged: false },
	Metal: { shader: 'metal', ranged: false },
	Dragon: { shader: 'normal', color1: [0.15, 0.62, 0.72], color2: [1, 0.86, 0.45], ranged: false },
	Colorless: { shader: 'normal', color1: [0.72, 0.76, 0.86], color2: [1, 0.98, 0.9], ranged: false }
};

const TYPE_COLORS: Record<string, { color1: Rgb; color2: Rgb }> = {
	Fire: { color1: [1, 0.36, 0.06], color2: [1, 0.78, 0.25] },
	Water: { color1: [0.12, 0.55, 1], color2: [0.7, 0.94, 1] },
	Lightning: { color1: [1, 0.78, 0.12], color2: [1, 0.97, 0.65] },
	Grass: { color1: [0.2, 0.85, 0.3], color2: [0.75, 1, 0.6] },
	Psychic: { color1: [0.78, 0.25, 1], color2: [1, 0.7, 1] },
	Fighting: { color1: [1, 0.46, 0.12], color2: [1, 0.82, 0.5] },
	Darkness: { color1: [0.45, 0.14, 0.85], color2: [0.85, 0.5, 1] },
	Metal: { color1: [0.55, 0.7, 0.85], color2: [0.95, 0.99, 1] },
	Dragon: { color1: [0.12, 0.7, 0.8], color2: [1, 0.86, 0.45] },
	Colorless: { color1: [0.75, 0.75, 0.8], color2: [1, 1, 0.95] }
};

/** ex·★ 포켓몬이 나올 때의 타입별 연출 */
const RISE_SHADER: Record<string, FxShaderId> = {
	Water: 'rise-water',
	Lightning: 'rise-lightning',
	Grass: 'rise-grass',
	Fighting: 'slam',
	Metal: 'slam',
	Colorless: 'slam'
};

export function getAttackFx(element: string): AttackFx {
	return ATTACK_FX[normalizeEnergyType(element)] ?? ATTACK_FX.Colorless;
}

export function getTypeColors(element: string) {
	return TYPE_COLORS[normalizeEnergyType(element)] ?? TYPE_COLORS.Colorless;
}

export function getRiseShader(element: string): FxShaderId {
	return RISE_SHADER[normalizeEnergyType(element)] ?? 'rise';
}

/** 피해가 클수록 크게 */
export function getAttackPower(damage: number, isKo: boolean): number {
	return 0.82 + 0.42 * Math.min(1, Math.max(0, damage) / 150) + (isKo ? 0.1 : 0);
}
