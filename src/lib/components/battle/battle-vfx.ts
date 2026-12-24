import type { PlayerId } from '#lib/domain/battle-engine';
import type { TcgCard } from '#lib/domain/types';

export type StadiumThemeId =
	| 'auto'
	| 'volcano'
	| 'cyber-thunder'
	| 'astral-shrine'
	| 'emerald-grove'
	| 'abyss-colosseum';

export interface StadiumThemeSpec {
	id: StadiumThemeId;
	label: string;
	badge: string;
	skyTop: string;
	skyMid: string;
	floorGlow: string;
	gridColor: string;
	runeColor: string;
	particles: string[];
}

export const STADIUM_THEMES: Record<Exclude<StadiumThemeId, 'auto'>, StadiumThemeSpec> = {
	volcano: {
		id: 'volcano',
		label: '홍련섬 체육관',
		badge: '🌋 홍련섬 체육관',
		skyTop: '#1c0608',
		skyMid: '#471014',
		floorGlow: 'rgba(249, 115, 22, 0.36)',
		gridColor: 'rgba(251, 146, 60, 0.28)',
		runeColor: '#fb923c',
		particles: ['🔥', '✦', ' ember', '🔸']
	},
	'cyber-thunder': {
		id: 'cyber-thunder',
		label: '갈색시티 체육관',
		badge: '⚡ 갈색시티 체육관',
		skyTop: '#081126',
		skyMid: '#1c2559',
		floorGlow: 'rgba(250, 204, 21, 0.32)',
		gridColor: 'rgba(250, 204, 21, 0.3)',
		runeColor: '#facc15',
		particles: ['⚡', '✦', '⚡', '💠']
	},
	'astral-shrine': {
		id: 'astral-shrine',
		label: '노랑시티 체육관',
		badge: '🔮 노랑시티 체육관',
		skyTop: '#130726',
		skyMid: '#2e1052',
		floorGlow: 'rgba(192, 132, 252, 0.34)',
		gridColor: 'rgba(192, 132, 252, 0.28)',
		runeColor: '#c084fc',
		particles: ['🔮', '✧', '✦', '🪐']
	},
	'emerald-grove': {
		id: 'emerald-grove',
		label: '무지개시티 체육관',
		badge: '🌿 무지개시티 체육관',
		skyTop: '#041c14',
		skyMid: '#0b3b2a',
		floorGlow: 'rgba(52, 211, 153, 0.32)',
		gridColor: 'rgba(74, 222, 128, 0.26)',
		runeColor: '#4ade80',
		particles: ['🍃', '✦', '🌿', '✧']
	},
	'abyss-colosseum': {
		id: 'abyss-colosseum',
		label: '블루시티 체육관',
		badge: '🌊 블루시티 체육관',
		skyTop: '#041428',
		skyMid: '#0c3158',
		floorGlow: 'rgba(56, 189, 248, 0.34)',
		gridColor: 'rgba(56, 189, 248, 0.28)',
		runeColor: '#38bdf8',
		particles: ['💧', '🫧', '✦', '❄️']
	}
};

export function resolveStadiumTheme(
	selected: StadiumThemeId,
	dominantElement?: string
): StadiumThemeSpec {
	if (selected !== 'auto') return STADIUM_THEMES[selected];
	switch (dominantElement) {
		case 'Fire':
		case 'Fighting':
			return STADIUM_THEMES.volcano;
		case 'Lightning':
		case 'Metal':
			return STADIUM_THEMES['cyber-thunder'];
		case 'Psychic':
		case 'Darkness':
			return STADIUM_THEMES['astral-shrine'];
		case 'Grass':
			return STADIUM_THEMES['emerald-grove'];
		case 'Water':
			return STADIUM_THEMES['abyss-colosseum'];
		default:
			return STADIUM_THEMES['cyber-thunder'];
	}
}

export type AttackVfxStyle =
	| 'fire-eruption'
	| 'thunder-strike'
	| 'psychic-nova'
	| 'hydro-vortex'
	| 'leaf-tempest'
	| 'meteor-impact'
	| 'shadow-claw'
	| 'steel-laser'
	| 'star-slash';

export interface ElementVfxSpec {
	element: string;
	koName: string;
	icon: string;
	primary: string;
	secondary: string;
	glow: string;
	attackStyle: AttackVfxStyle;
	motionType: 'flame-charge' | 'volt-dash' | 'psy-warp' | 'aqua-surge' | 'blade-spin' | 'heavy-slam';
}

export const ELEMENT_VFX_MAP: Record<string, ElementVfxSpec> = {
	Fire: {
		element: 'Fire',
		koName: '불꽃',
		icon: '🔥',
		primary: '#f97316',
		secondary: '#ef4444',
		glow: 'rgba(249, 115, 22, 0.78)',
		attackStyle: 'fire-eruption',
		motionType: 'flame-charge'
	},
	Lightning: {
		element: 'Lightning',
		koName: '번개',
		icon: '⚡',
		primary: '#facc15',
		secondary: '#38bdf8',
		glow: 'rgba(250, 204, 21, 0.82)',
		attackStyle: 'thunder-strike',
		motionType: 'volt-dash'
	},
	Psychic: {
		element: 'Psychic',
		koName: '초',
		icon: '🔮',
		primary: '#c084fc',
		secondary: '#ec4899',
		glow: 'rgba(192, 132, 252, 0.8)',
		attackStyle: 'psychic-nova',
		motionType: 'psy-warp'
	},
	Water: {
		element: 'Water',
		koName: '물',
		icon: '💧',
		primary: '#38bdf8',
		secondary: '#2563eb',
		glow: 'rgba(56, 189, 248, 0.8)',
		attackStyle: 'hydro-vortex',
		motionType: 'aqua-surge'
	},
	Grass: {
		element: 'Grass',
		koName: '풀',
		icon: '🌿',
		primary: '#4ade80',
		secondary: '#10b981',
		glow: 'rgba(74, 222, 128, 0.78)',
		attackStyle: 'leaf-tempest',
		motionType: 'blade-spin'
	},
	Fighting: {
		element: 'Fighting',
		koName: '격투',
		icon: '🥊',
		primary: '#fb923c',
		secondary: '#b45309',
		glow: 'rgba(251, 146, 60, 0.8)',
		attackStyle: 'meteor-impact',
		motionType: 'heavy-slam'
	},
	Darkness: {
		element: 'Darkness',
		koName: '악',
		icon: '🌑',
		primary: '#818cf8',
		secondary: '#312e81',
		glow: 'rgba(99, 102, 241, 0.78)',
		attackStyle: 'shadow-claw',
		motionType: 'blade-spin'
	},
	Metal: {
		element: 'Metal',
		koName: '강철',
		icon: '⚙️',
		primary: '#e2e8f0',
		secondary: '#64748b',
		glow: 'rgba(226, 232, 240, 0.8)',
		attackStyle: 'steel-laser',
		motionType: 'heavy-slam'
	},
	Colorless: {
		element: 'Colorless',
		koName: '무색',
		icon: '✴️',
		primary: '#f8fafc',
		secondary: '#94a3b8',
		glow: 'rgba(248, 250, 252, 0.75)',
		attackStyle: 'star-slash',
		motionType: 'volt-dash'
	}
};

export function getElementVfx(element?: string): ElementVfxSpec {
	return (element && ELEMENT_VFX_MAP[element]) || ELEMENT_VFX_MAP.Colorless;
}

export function resolveCardElement(card: TcgCard): string {
	if (card.types?.length) return card.types[0];
	if (card.supertype === 'Trainer') {
		if (card.name === '강연') return 'Fire';
		if (card.name === '민화') return 'Grass';
		if (card.name === '초련') return 'Psychic';
		if (card.name === '비주기') return 'Darkness';
	}
	return 'Colorless';
}

export function resolveAttackElement(attackerCard: TcgCard, cost: string[]): string {
	const specific = cost.find((c) => c !== 'Colorless');
	return specific || attackerCard.types?.[0] || 'Colorless';
}

export type CardPlayVfxKind =
	| 'basic-summon'
	| 'evolution'
	| 'energy-attach'
	| 'trainer-cutin'
	| 'trap-set'
	| 'trap-activate'
	| 'field-deploy';

export type TrapHoloTier = 'normal' | 'rare' | 'ultra';

export function getCardVfxDurationMs(kind: CardPlayVfxKind, trapTier?: TrapHoloTier): number {
	if (kind === 'trap-activate') {
		return trapTier === 'ultra' ? 1950 : 1720;
	}
	if (kind === 'field-deploy') {
		return 1780;
	}
	return 1350;
}

/** 존에 카드를 놓는 행동. 경기 중에는 가운데 팝업을 띄우지 않는다 */
export const PLACEMENT_VFX_KINDS: ReadonlySet<CardPlayVfxKind> = new Set<CardPlayVfxKind>([
	'basic-summon',
	'trap-set',
	'energy-attach',
	'field-deploy'
]);

export interface CardPlayVfxEvent {
	id: string;
	kind: CardPlayVfxKind;
	actor: PlayerId;
	card: TcgCard;
	element: string;
	headline: string;
	subline: string;
	targetInstanceId?: string;
	trapTier?: TrapHoloTier;
	trapTriggerLabel?: string;
	stadiumTheme?: StadiumThemeId;
	durationMs?: number;
	/** 가운데 팝업 없이 놓은 자리만 빛낸다 */
	quiet?: boolean;
}

export interface AttackMotionVfxEvent {
	id: string;
	phase: 'windup' | 'impact';
	attacker: PlayerId;
	attackerInstanceId: string;
	defenderInstanceId: string;
	element: string;
	attackName: string;
	attackerName: string;
	defenderName: string;
	damage: number;
	hitWeakness: boolean;
	isKo: boolean;
	coinResults?: boolean[];
	effectBadges?: string[];
}
