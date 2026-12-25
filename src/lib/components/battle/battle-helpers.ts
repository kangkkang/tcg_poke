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

export interface AttackOption {
	index: number;
	name: string;
	cost: string[];
	damage: string;
	/** 카드에 적힌 효과 */
	text?: string;
	hitWeakness: boolean;
	/** 맞을 포켓몬을 따로 골라서 남을 체력을 미리 알 수 없는 기술 */
	aimed?: boolean;
	/** 비어 있으면 바로 쓸 수 있는 기술 */
	disabledReason?: string;
}
