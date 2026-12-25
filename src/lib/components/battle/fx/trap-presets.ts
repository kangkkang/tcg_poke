import type { TrapEffectId, TrapTier } from '#lib/domain/tactical-catalog';
import type { TacticalTrapActivation } from '#lib/domain/tactical-types';
import type { FxShaderId } from './fx-shaders';

interface TrapFx {
	shader: FxShaderId;
	/** 존 너비 대비 이펙트 크기 */
	size: number;
	/** 화면에 띄우는 짧은 효과 설명 */
	summary: string;
	/** 대상마다 따로 재생한다 */
	each?: boolean;
	/** 두 번째 대상이 있는 방향으로 이펙트가 뻗는다 */
	link?: boolean;
	/** 대상의 함정 줄 전체를 덮는다 */
	wide?: boolean;
}

export const TRAP_FX: Record<TrapEffectId, TrapFx> = {
	'veil-shield': { shader: 'trap-shell', size: 1.15, summary: '받는 피해 -30' },
	'smoke-swap': { shader: 'trap-warp', size: 1.22, summary: '자리를 바꾸고 피해 -20', link: true },
	'emergency-capsule': { shader: 'trap-charge', size: 1.25, summary: '에너지 1개 충전' },
	'spike-snare': { shader: 'trap-spikes', size: 1.2, summary: '나온 포켓몬에게 25 피해' },
	'mirror-coat-prism': { shader: 'trap-mirror', size: 1.2, summary: '피해 절반, 상대에게 50 반사', link: true },
	'gravity-chain': { shader: 'trap-chains', size: 1.2, summary: '에너지 1개 파괴, 기술 봉인' },
	'trap-jammer': { shader: 'trap-spin', size: 1.9, summary: '상대 함정 1장 파괴, 1장 뽑기' },
	'lunar-cloak': { shader: 'trap-moon', size: 1.2, summary: '체력 30 회복, 다시 뒷면으로' },
	'ultra-mirror-force': { shader: 'trap-shield', size: 1.3, summary: '공격 무효, 공격한 상대 기절', link: true },
	'ultra-feather-storm': { shader: 'trap-gust', size: 0.62, summary: '상대 함정과 필드 파괴, 1마리에게 피해', wide: true },
	'ultra-judgment-bolt': { shader: 'trap-judgment', size: 1.3, summary: '상대 1마리 기절' },
	'ultra-torrential-cataclysm': { shader: 'trap-psystrike', size: 1.2, summary: '상대 전원에게 70 피해', each: true }
};

/** 카드가 열리는 시간 */
export const TRAP_OPEN_MS = 620;
const EFFECT_MS: Record<TrapTier, number> = { normal: 640, rare: 820, ultra: 1200 };

export function getTrapEffectMs(tier: TrapTier | undefined): number {
	return EFFECT_MS[tier ?? 'normal'];
}

/** 피해 숫자는 이펙트가 닿는 때에 떠서 읽을 만큼 남는다 */
export const TRAP_DAMAGE_AT = 0.46;
const TRAP_DAMAGE_READ_MS = 720;

/** 효과 단계의 길이. 피해가 있으면 숫자를 읽을 시간을 더한다 */
export function getTrapStepMs({ card, targets }: TacticalTrapActivation): number {
	const effectMs = getTrapEffectMs(card.tactical.trapTier);
	if (!targets.some((t) => t.damage)) return effectMs;
	return Math.max(effectMs, Math.round(effectMs * TRAP_DAMAGE_AT) + TRAP_DAMAGE_READ_MS);
}
