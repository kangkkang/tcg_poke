import {
	canPayAttackCost,
	computeAttackDamage,
	type BattleMatchState,
	type BattlePlayerState,
	type FieldPokemon
} from '#lib/domain/battle-engine';
import type { TcgCard } from '#lib/domain/types';

export const ENERGY_BADGE: Record<string, { icon: string; color: string; label: string }> = {
	Fire: { icon: '🔥', color: '#ef4444', label: '불꽃' },
	Water: { icon: '💧', color: '#3b82f6', label: '물' },
	Grass: { icon: '🌿', color: '#22c55e', label: '풀' },
	Lightning: { icon: '⚡', color: '#eab308', label: '번개' },
	Psychic: { icon: '🔮', color: '#a855f7', label: '초' },
	Fighting: { icon: '🥊', color: '#f97316', label: '격투' },
	Darkness: { icon: '🌑', color: '#475569', label: '악' },
	Metal: { icon: '⚙️', color: '#94a3b8', label: '강철' },
	Colorless: { icon: '✴️', color: '#cbd5e1', label: '무색' }
};

export function getEnergyMeta(type: string) {
	return ENERGY_BADGE[type] ?? ENERGY_BADGE.Colorless;
}

export function getRemainingHp(mon: FieldPokemon | null): number {
	if (!mon) return 0;
	const max = mon.card.hp ?? 100;
	return Math.max(0, max - mon.damage);
}

export function getHpPercent(mon: FieldPokemon | null): number {
	if (!mon) return 0;
	const max = mon.card.hp ?? 100;
	return Math.max(0, Math.min(100, Math.round(((max - mon.damage) / max) * 100)));
}

export function getHpBarColor(pct: number): string {
	if (pct > 55) return '#22c55e';
	if (pct > 25) return '#f59e0b';
	return '#ef4444';
}

export function getHandActionHint(card: TcgCard): string {
	if (card.supertype === 'Energy') return '⚡ 에너지 선택';
	if (card.supertype === 'Trainer') return '✨ 서포트 확인·발동';
	if (card.evolvesFrom) return `🔼 ${card.evolvesFrom} 진화`;
	return '➕ 벤치 소환';
}

export function describeCardPreview(card: TcgCard): {
	badge: string;
	summary: string;
	canDirectConfirm: boolean;
	confirmLabel: string;
} {
	if (card.supertype === 'Trainer') {
		return {
			badge: '🃏 서포트 (1턴 1장)',
			summary: card.trainerEffect ?? '트레이너즈 효과를 발동합니다.',
			canDirectConfirm: true,
			confirmLabel: `✨ [${card.name}] 효과 발동하기`
		};
	}
	if (card.supertype === 'Energy') {
		return {
			badge: '⚡ 기본 에너지 (1턴 1장)',
			summary: '부착할 내 포켓몬(배틀필드 또는 벤치)을 클릭해 에너지를 연결하세요.',
			canDirectConfirm: false,
			confirmLabel: ''
		};
	}
	if (card.evolvesFrom) {
		const atkText = card.attacks?.map((a) => `${a.name}(${a.damage || '-'})`).join(', ') ?? '';
		return {
			badge: `🔼 진화 포켓몬 (${card.evolvesFrom} ▶ ${card.name})`,
			summary: `필드의 '${card.evolvesFrom}'을(를) 클릭해 진화시키세요. ${atkText ? `기술: ${atkText}` : ''}`,
			canDirectConfirm: false,
			confirmLabel: ''
		};
	}
	const atkText = card.attacks?.map((a) => `${a.name}(${a.damage || '-'})`).join(', ') ?? '';
	return {
		badge: `🟢 기본 포켓몬 · HP ${card.hp ?? 100} (한 턴 여러 장 배치 가능)`,
		summary: `벤치 빈자리에 횟수 제한 없이 내보낼 수 있습니다.${atkText ? ` 기술: ${atkText}` : ''}`,
		canDirectConfirm: true,
		confirmLabel: `➕ [${card.name}] 벤치에 내보내기`
	};
}

export interface BattleActionCallbacks {
	onAttack: (attackIdx: number) => void;
	onPlayHandCard: (card: TcgCard) => void;
	onConfirmSelectedCard: () => void;
	onCancelSelection: () => void;
	onSelectFieldTarget: (mon: FieldPokemon) => void;
	onRetreatTo: (benchInstanceId: string) => void;
	onEndTurn: () => void;
	onSendEmote: (emote: string) => void;
	onInspectCard: (card: TcgCard) => void;
}

/** 기술 선택창의 한 줄 */
export interface AttackOption {
	index: number;
	name: string;
	cost: string[];
	damage: string;
	hitWeakness: boolean;
	/** 비어 있으면 바로 쓸 수 있는 기술 */
	disabledReason?: string;
}

/** 클래식 룰의 기술 선택창 목록 */
export function buildClassicAttackOptions(
	match: BattleMatchState,
	view: BattlePerspective
): AttackOption[] {
	const { me, opp } = view;
	const attacker = me.active;
	if (!attacker) return [];
	return (attacker.card.attacks ?? []).map((atk, index) => {
		const calc = opp.active
			? computeAttackDamage(attacker, opp.active, atk.damage, me, atk.text, atk.cost.length, match.stadiumTheme)
			: { total: Number.parseInt(atk.damage, 10) || 0, hitWeakness: false };
		return {
			index,
			name: atk.name,
			cost: atk.cost,
			damage: String(calc.total || atk.damage || '-'),
			hitWeakness: calc.hitWeakness,
			disabledReason: !view.isMyTurn
				? '내 차례에만 공격할 수 있습니다.'
				: view.isFirstTurnRestricted
					? '선공 첫 턴에는 공격할 수 없습니다.'
					: !canPayAttackCost(attacker.attachedEnergies, atk.cost)
						? '에너지가 부족합니다.'
						: undefined
		};
	});
}

export interface BattlePerspective {
	me: BattlePlayerState;
	opp: BattlePlayerState;
	isMyTurn: boolean;
	isFirstTurnRestricted: boolean;
}
