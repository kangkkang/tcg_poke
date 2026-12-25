import type { TacticalExtraHit } from '#lib/domain/tactical-attack-effects';
import type { PlayerId } from '#lib/domain/battle-engine';
import type { TacticalCard } from '#lib/domain/tactical-catalog';
import type { TacticalSpot } from '#lib/domain/tactical-choices';
import type { TacticalTrapActivation, TacticalTrainerPlay } from '#lib/domain/tactical-types';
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

export interface ElementVfxSpec {
	element: string;
	koName: string;
	icon: string;
	primary: string;
	secondary: string;
	glow: string;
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
		motionType: 'flame-charge'
	},
	Lightning: {
		element: 'Lightning',
		koName: '번개',
		icon: '⚡',
		primary: '#facc15',
		secondary: '#38bdf8',
		glow: 'rgba(250, 204, 21, 0.82)',
		motionType: 'volt-dash'
	},
	Psychic: {
		element: 'Psychic',
		koName: '초',
		icon: '🔮',
		primary: '#c084fc',
		secondary: '#ec4899',
		glow: 'rgba(192, 132, 252, 0.8)',
		motionType: 'psy-warp'
	},
	Water: {
		element: 'Water',
		koName: '물',
		icon: '💧',
		primary: '#38bdf8',
		secondary: '#2563eb',
		glow: 'rgba(56, 189, 248, 0.8)',
		motionType: 'aqua-surge'
	},
	Grass: {
		element: 'Grass',
		koName: '풀',
		icon: '🌿',
		primary: '#4ade80',
		secondary: '#10b981',
		glow: 'rgba(74, 222, 128, 0.78)',
		motionType: 'blade-spin'
	},
	Fighting: {
		element: 'Fighting',
		koName: '격투',
		icon: '🥊',
		primary: '#fb923c',
		secondary: '#b45309',
		glow: 'rgba(251, 146, 60, 0.8)',
		motionType: 'heavy-slam'
	},
	Darkness: {
		element: 'Darkness',
		koName: '악',
		icon: '🌑',
		primary: '#818cf8',
		secondary: '#312e81',
		glow: 'rgba(99, 102, 241, 0.78)',
		motionType: 'blade-spin'
	},
	Metal: {
		element: 'Metal',
		koName: '강철',
		icon: '⚙️',
		primary: '#e2e8f0',
		secondary: '#64748b',
		glow: 'rgba(226, 232, 240, 0.8)',
		motionType: 'heavy-slam'
	},
	Colorless: {
		element: 'Colorless',
		koName: '무색',
		icon: '✴️',
		primary: '#f8fafc',
		secondary: '#94a3b8',
		glow: 'rgba(248, 250, 252, 0.75)',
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

export type CardPlayVfxKind =
	| 'basic-summon'
	| 'evolution'
	| 'energy-attach'
	| 'trap-set'
	| 'field-deploy';

export function getCardVfxDurationMs(kind: CardPlayVfxKind): number {
	if (kind === 'field-deploy') return 1780;
	return 1350;
}

/** 존에 카드를 놓는 행동. 경기 중에는 가운데 팝업을 띄우지 않는다 */
export const PLACEMENT_VFX_KINDS: ReadonlySet<CardPlayVfxKind> = new Set<CardPlayVfxKind>([
	'basic-summon',
	'trap-set',
	'energy-attach',
	'field-deploy'
]);

/** 지금 보여 주는 함정과 단계 */
export interface TrapStage {
	activation: TacticalTrapActivation;
	phase: 'open' | 'effect';
}

/** 지금 보여 주는 서포트나 아이템. open 동안에는 아직 효과가 일어나지 않는다 */
export interface TrainerStage {
	id: string;
	card: TacticalCard;
	phase: 'open' | 'effect';
	play: TacticalTrainerPlay;
}

export interface CardPlayVfxEvent {
	id: string;
	kind: CardPlayVfxKind;
	actor: PlayerId;
	card: TcgCard;
	element: string;
	headline: string;
	subline: string;
	targetInstanceId?: string;
	stadiumTheme?: StadiumThemeId;
	durationMs?: number;
	/** 가운데 팝업 없이 놓은 자리만 빛낸다 */
	quiet?: boolean;
	/** 포켓몬을 놓은 자리 */
	spot?: TacticalSpot;
}

/** 판 위에 번호와 사슬로 보여 주는 체인 한 고리. from과 to는 data-slot 값이다 */
export interface ChainLink {
	id: string;
	order: 1 | 2;
	tone: 'action' | 'trap';
	/** waiting은 뒤 순서의 효과를 기다리는 중, broken은 효과가 끝나 사슬이 끊어지는 중 */
	state: 'live' | 'waiting' | 'broken';
	from: string;
	to?: string;
	label?: string;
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
	/** 고른 대상 말고 함께 피해를 받은 포켓몬 */
	extraHits?: TacticalExtraHit[];
	/** 내 포켓몬에게만 쓰는 기술이라 상대에게 날아가지 않는다 */
	selfOnly?: boolean;
	/** 피해가 있는 기술인데 맞지 않았다 */
	missed?: boolean;
}
