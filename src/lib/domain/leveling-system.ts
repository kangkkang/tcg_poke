import { resolveNaturalWeaknesses } from './ability-effects';
import { buildHoloProfile } from './holo-mapper';
import { getBasicEnergyPool } from './pack-engine';
import { TACTICAL_TRAP_CARDS } from './tactical-catalog';
import type {
	BattleLeagueId,
	DeckFormat,
	StarterArchetypeId,
	TcgCard
} from './types';

const KO_IMG = 'https://game.pokemontcgpocket.app/ko/tcgp';

export interface LeagueRuleConfig {
	id: BattleLeagueId;
	minLevel: number;
	format: DeckFormat;
	deckSize: number;
	prizeCount: number;
	initialHandCount: number;
	maxCopiesPerName: number;
	badge: string;
	title: string;
	subtitle: string;
	winExp: number;
	lossExp: number;
}

export const LEAGUE_CONFIGS: Record<BattleLeagueId, LeagueRuleConfig> = {
	rookie20: {
		id: 'rookie20',
		minLevel: 1,
		format: 'pocket20',
		deckSize: 20,
		prizeCount: 3,
		initialHandCount: 4,
		maxCopiesPerName: 2,
		badge: '⚡ 20장 공식 규격',
		title: '20장 공식 아레나',
		subtitle: '덱 20장 고정 · 프라이즈 3장 · 기본 포켓몬 & 함정 심리전',
		winExp: 100,
		lossExp: 50
	}
};

export const LEAGUE_LIST: LeagueRuleConfig[] = [LEAGUE_CONFIGS.rookie20];

/**
 * EXP required to advance from `level` to `level + 1`:
 * Lv1->2: 100, Lv2->3: 135, Lv3->4: 170, Lv4->5: 205 (Cumulative Lv.5 = 610 EXP)
 */
export function getExpRequiredForNextLevel(level: number): number {
	return 100 + Math.max(0, level - 1) * 35;
}

export function computeLevelFromTotalExp(totalExp: number): {
	level: number;
	currentLevelExp: number;
	nextLevelExp: number;
	progressPercent: number;
} {
	let remaining = Math.max(0, Math.floor(totalExp));
	let level = 1;
	while (level < 50) {
		const req = getExpRequiredForNextLevel(level);
		if (remaining < req) {
			return {
				level,
				currentLevelExp: remaining,
				nextLevelExp: req,
				progressPercent: Math.min(100, Math.round((remaining / req) * 100))
			};
		}
		remaining -= req;
		level += 1;
	}
	return {
		level: 50,
		currentLevelExp: remaining,
		nextLevelExp: getExpRequiredForNextLevel(50),
		progressPercent: 100
	};
}

export function getCumulativeExpForLevel(targetLevel: number): number {
	let sum = 0;
	for (let lv = 1; lv < targetLevel; lv += 1) {
		sum += getExpRequiredForNextLevel(lv);
	}
	return sum;
}

export function getHighestUnlockedLeague(_level = 1): LeagueRuleConfig {
	return LEAGUE_CONFIGS.rookie20;
}

export function getTrainerTitle(level: number): string {
	if (level >= 15) return '전설의 챔피언 트레이너';
	if (level >= 10) return '베테랑 택티컬 마스터';
	if (level >= 5) return '공인 체육관 도전자';
	return '태초마을 신예 트레이너';
}

function makeBattleReadyKoCard(spec: {
	id: string;
	setId: string;
	setName?: string;
	num: string;
	imgPath?: string;
	name: string;
	supertype: TcgCard['supertype'];
	subtypes: string[];
	hp?: number;
	types?: string[];
	evolvesFrom?: string;
	rarity: string;
	retreat?: number;
	weakness?: string | string[];
	trainerEffect?: string;
	abilities?: TcgCard['abilities'];
	attacks?: TcgCard['attacks'];
}): TcgCard {
	const basePath = spec.imgPath ?? `${spec.setId}/${spec.num}`;
	const images = {
		small: `${KO_IMG}/${basePath}/low.webp`,
		large: `${KO_IMG}/${basePath}/high.webp`
	};
	const isItemCard =
		spec.supertype === 'Trainer' &&
		spec.subtypes.some((s) => s === '아이템' || s === 'Item');
	return {
		id: spec.id,
		setId: spec.setId,
		setName: spec.setName ?? '최강의 유전자',
		cardSource: 'ko-pocket',
		detailsLoaded: true,
		name: spec.name,
		number: spec.num,
		supertype: spec.supertype,
		subtypes: spec.subtypes,
		hp: spec.hp,
		types: spec.types ?? [],
		evolvesFrom: spec.evolvesFrom,
		trainerEffect: spec.trainerEffect,
		abilities: spec.abilities,
		rules: isItemCard ? ['아이템은 자신의 차례에 몇 장이라도 사용할 수 있다.'] : undefined,
		attacks: spec.attacks ?? [],
		weaknesses:
			spec.supertype === 'Pokémon'
				? resolveNaturalWeaknesses(spec.types?.[0], spec.weakness, spec.name)
				: [],
		resistances: [],
		convertedRetreatCost: spec.retreat ?? 1,
		rarity: spec.rarity,
		images,
		holo: buildHoloProfile(
			{
				id: spec.id,
				name: spec.name,
				supertype: spec.supertype,
				subtypes: spec.subtypes,
				number: spec.num,
				rarity: spec.rarity,
				images
			},
			spec.setId
		)
	};
}

// ── 공용 트레이너즈 카드 (프로모 P-A 실제 해시 아트워크 & A1 서포트) ──
export const CARD_PROF_RESEARCH = makeBattleReadyKoCard({
	id: 'P-A-007',
	setId: 'P-A',
	setName: '프로모-A',
	num: '007',
	imgPath: 'P-A/007/92f90e05b03ef41e',
	name: '박사의 연구',
	supertype: 'Trainer',
	subtypes: ['서포트'],
	rarity: '♦2',
	trainerEffect: '내 덱을 위에서부터 2장 뽑아 손패에 추가한다.'
});

export const CARD_POKE_BALL = makeBattleReadyKoCard({
	id: 'P-A-005',
	setId: 'P-A',
	setName: '프로모-A',
	num: '005',
	imgPath: 'P-A/005/bec2b4436bb1c633',
	name: '몬스터볼',
	supertype: 'Trainer',
	subtypes: ['아이템'],
	rarity: '♦1',
	trainerEffect: '내 덱에서 기본 포켓몬을 무작위로 1장 찾아 손패로 가져온다.'
});

export const CARD_POTION = makeBattleReadyKoCard({
	id: 'P-A-001',
	setId: 'P-A',
	setName: '프로모-A',
	num: '001',
	imgPath: 'P-A/001/5b835e9c4a067eff',
	name: '상처약',
	supertype: 'Trainer',
	subtypes: ['아이템'],
	rarity: '♦1',
	trainerEffect: '내 배틀 포켓몬의 HP를 20 회복한다.'
});

export const CARD_BLAINE = makeBattleReadyKoCard({
	id: 'A1-221',
	setId: 'A1',
	num: '221',
	name: '강연',
	supertype: 'Trainer',
	subtypes: ['서포트'],
	rarity: '♦2',
	trainerEffect: '이 차례에 내 불꽃 포켓몬이 상대 배틀 포켓몬에게 주는 기술 데미지를 +30 한다.'
});

export const CARD_MISTY = makeBattleReadyKoCard({
	id: 'A1-220',
	setId: 'A1',
	num: '220',
	name: '이슬',
	supertype: 'Trainer',
	subtypes: ['서포트'],
	rarity: '♦2',
	trainerEffect: '내 배틀 물 포켓몬에게 물 에너지를 1개 즉시 가속 부착한다.'
});

export const CARD_ERIKA = makeBattleReadyKoCard({
	id: 'A1-219',
	setId: 'A1',
	num: '219',
	name: '민화',
	supertype: 'Trainer',
	subtypes: ['서포트'],
	rarity: '♦2',
	trainerEffect: '내 배틀 포켓몬의 HP를 50 회복하고 특수상태를 모두 회복한다.'
});

export const CARD_GIOVANNI = makeBattleReadyKoCard({
	id: 'A1-223',
	setId: 'A1',
	num: '223',
	name: '비주기',
	supertype: 'Trainer',
	subtypes: ['서포트'],
	rarity: '♦2',
	trainerEffect: '이 차례에 내 포켓몬이 상대 배틀 포켓몬에게 주는 기술 데미지를 +20 한다.'
});

export const CARD_SABRINA = makeBattleReadyKoCard({
	id: 'A1-225',
	setId: 'A1',
	num: '225',
	name: '초련',
	supertype: 'Trainer',
	subtypes: ['서포트'],
	rarity: '♦2',
	trainerEffect: '상대 배틀 포켓몬을 벤치 포켓몬과 교체하고 내 덱에서 1장 뽑는다.'
});

// ── 1) 🔥 파이리 노말 스타터 카드 풀 (전원 ♦1 노말 기본 포켓몬) ──
const FIRE_CARDS = {
	charmander: makeBattleReadyKoCard({
		id: 'A1-033',
		setId: 'A1',
		num: '033',
		name: '파이리',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 70,
		types: ['Fire'],
		rarity: '♦1',
		retreat: 1,
		weakness: ['Water', 'Fighting'],
		attacks: [
			{ name: '불꽃세례', cost: ['Fire'], convertedEnergyCost: 1, damage: '25' },
			{
				name: '화염꼬리',
				cost: ['Fire', 'Colorless'],
				convertedEnergyCost: 2,
				damage: '40',
				text: '[화산 공명] 그렌 타오르는 화산에서는 +10 추가 피해 및 50% 확률로 화상을 입힌다.'
			}
		]
	}),
	growlithe: makeBattleReadyKoCard({
		id: 'A1-039',
		setId: 'A1',
		num: '039',
		name: '가디',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 70,
		types: ['Fire'],
		rarity: '♦1',
		retreat: 1,
		weakness: 'Water',
		attacks: [
			{
				name: '물기',
				cost: ['Colorless'],
				convertedEnergyCost: 1,
				damage: '20',
				text: '상대가 데미지를 입은 상태라면 +5 추가 피해를 준다.'
			},
			{
				name: '오버차지 화염돌진',
				cost: ['Fire', 'Colorless'],
				convertedEnergyCost: 2,
				damage: '35+',
				text: '초과 에너지를 모두 트래쉬하고 장당 +25 추가 피해를 준다.'
			}
		]
	}),
	ponyta: makeBattleReadyKoCard({
		id: 'A1-042',
		setId: 'A1',
		num: '042',
		name: '포니타',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 60,
		types: ['Fire'],
		rarity: '♦1',
		retreat: 1,
		weakness: 'Water',
		attacks: [
			{
				name: '불꽃질주',
				cost: ['Fire'],
				convertedEnergyCost: 1,
				damage: '20+',
				text: '동전을 1번 던져 앞면이 나오면 +15 추가 피해를 준다.'
			}
		]
	}),
	sizzlipede: makeBattleReadyKoCard({
		id: 'A1-051',
		setId: 'A1',
		num: '051',
		name: '태우지네',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 60,
		types: ['Fire'],
		rarity: '♦1',
		retreat: 1,
		weakness: ['Water', 'Lightning'],
		abilities: [
			{
				name: '열기 외피',
				type: '유언 특성',
				text: '이 포켓몬이 상대 공격으로 기절할 때, 공격한 상대 포켓몬을 화상 상태로 만든다.'
			}
		],
		attacks: [
			{
				name: '열기감기',
				cost: ['Fire'],
				convertedEnergyCost: 1,
				damage: '20',
				text: '상대 포켓몬의 다음 턴 기술 피해를 -10 감소시킨다.'
			}
		]
	})
};

// ── 2) 💧 꼬부기 노말 스타터 카드 풀 (전원 ♦1 노말 기본 포켓몬) ──
const WATER_CARDS = {
	squirtle: makeBattleReadyKoCard({
		id: 'A1-053',
		setId: 'A1',
		num: '053',
		name: '꼬부기',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 70,
		types: ['Water'],
		rarity: '♦1',
		retreat: 1,
		weakness: ['Grass', 'Lightning'],
		attacks: [
			{
				name: '등껍질물대포',
				cost: ['Water'],
				convertedEnergyCost: 1,
				damage: '20',
				text: '다음 상대 턴에 이 포켓몬이 받는 피해를 -10 줄인다.'
			},
			{
				name: '파도타기',
				cost: ['Water', 'Colorless'],
				convertedEnergyCost: 2,
				damage: '40',
				text: '[심해 공명] 심해 소용돌이 신전에서는 +10 추가 피해 및 상대 다른 포켓몬에게 15 파도 피해를 준다.'
			}
		]
	}),
	poliwag: makeBattleReadyKoCard({
		id: 'A1-059',
		setId: 'A1',
		num: '059',
		name: '발챙이',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 60,
		types: ['Water'],
		rarity: '♦1',
		retreat: 1,
		weakness: ['Grass', 'Lightning'],
		attacks: [
			{
				name: '연속거품',
				cost: ['Water'],
				convertedEnergyCost: 1,
				damage: '15+',
				text: '동전을 1번 던져 앞면이 나오면 +15 추가 피해를 준다.'
			}
		]
	}),
	shellder: makeBattleReadyKoCard({
		id: 'A1-066',
		setId: 'A1',
		num: '066',
		name: '셀러',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 70,
		types: ['Water'],
		rarity: '♦1',
		retreat: 1,
		weakness: ['Grass', 'Lightning'],
		attacks: [
			{
				name: '혀로핥기',
				cost: ['Water'],
				convertedEnergyCost: 1,
				damage: '20',
				text: '상대 포켓몬의 다음 턴 기술 피해를 -5 감소시킨다.'
			},
			{
				name: '얼음껍질',
				cost: ['Water', 'Colorless'],
				convertedEnergyCost: 2,
				damage: '35',
				text: '동전을 1번 던져 앞면이 나오면 상대 포켓몬을 마비 상태로 만든다.'
			}
		]
	}),
	staryu: makeBattleReadyKoCard({
		id: 'A1-074',
		setId: 'A1',
		num: '074',
		name: '별가사리',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 60,
		types: ['Water'],
		rarity: '♦1',
		retreat: 0,
		weakness: ['Grass', 'Lightning'],
		abilities: [
			{
				name: '순풍의 별빛',
				type: '오라 특성',
				text: '이 포켓몬이 앞면으로 필드에 있는 한, 내 포켓몬의 후퇴 비용이 -1 줄어들고 1에너지 기술 피해를 +5 증가시킨다. (동명 특성 중복 불가)'
			}
		],
		attacks: [
			{
				name: '스피드스타',
				cost: ['Water'],
				convertedEnergyCost: 1,
				damage: '20',
				text: '상대의 임시 보호막을 무시하고 타격한다.'
			}
		]
	})
};

// ── 3) 🌿 이상해씨 노말 스타터 카드 풀 (전원 ♦1 노말 기본 포켓몬) ──
const GRASS_CARDS = {
	bulbasaur: makeBattleReadyKoCard({
		id: 'A1-001',
		setId: 'A1',
		num: '001',
		name: '이상해씨',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 70,
		types: ['Grass'],
		rarity: '♦1',
		retreat: 1,
		weakness: ['Fire', 'Darkness'],
		attacks: [
			{
				name: '흡수덩굴',
				cost: ['Grass'],
				convertedEnergyCost: 1,
				damage: '20',
				text: '이 포켓몬의 HP를 10 회복한다.'
			},
			{
				name: '씨폭탄',
				cost: ['Grass', 'Colorless'],
				convertedEnergyCost: 2,
				damage: '40',
				text: '[태고림 공명] 상록 태고의 숲에서는 +10 추가 피해 및 내 필드 포켓몬 전원의 HP를 15 회복한다.'
			}
		]
	}),
	caterpie: makeBattleReadyKoCard({
		id: 'A1-005',
		setId: 'A1',
		num: '005',
		name: '캐터피',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 60,
		types: ['Grass'],
		rarity: '♦1',
		retreat: 1,
		weakness: ['Fire', 'Lightning'],
		abilities: [
			{
				name: '생명의 고치',
				type: '유언 특성',
				text: '이 포켓몬이 상대 공격으로 기절할 때, 내 덱에서 카드를 1장 뽑는다.'
			}
		],
		attacks: [
			{
				name: '친구부르기',
				cost: ['Colorless'],
				convertedEnergyCost: 1,
				damage: '15',
				text: '내 덱에서 기본 포켓몬을 1장 찾아 손패로 가져온다.'
			}
		]
	}),
	oddish: makeBattleReadyKoCard({
		id: 'A1-011',
		setId: 'A1',
		num: '011',
		name: '뚜벅쵸',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 70,
		types: ['Grass'],
		rarity: '♦1',
		retreat: 1,
		weakness: 'Fire',
		attacks: [
			{
				name: '흡수',
				cost: ['Grass'],
				convertedEnergyCost: 1,
				damage: '20',
				text: '이 포켓몬의 HP를 5 회복한다.'
			},
			{
				name: '독빛가루',
				cost: ['Grass', 'Colorless'],
				convertedEnergyCost: 2,
				damage: '30',
				text: '상대의 배틀 포켓몬을 독 상태로 만든다.'
			}
		]
	}),
	bellsprout: makeBattleReadyKoCard({
		id: 'A1-018',
		setId: 'A1',
		num: '018',
		name: '모다피',
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: 60,
		types: ['Grass'],
		rarity: '♦1',
		retreat: 1,
		weakness: 'Fire',
		attacks: [
			{
				name: '선제덩굴',
				cost: ['Grass'],
				convertedEnergyCost: 1,
				damage: '20',
				text: '상대가 무상처 상태라면 +15 추가 피해를 준다.'
			}
		]
	})
};

const CANONICAL_REBALANCED_CARDS: Record<string, TcgCard> = Object.fromEntries(
	[
		...Object.values(FIRE_CARDS),
		...Object.values(WATER_CARDS),
		...Object.values(GRASS_CARDS),
		CARD_PROF_RESEARCH,
		CARD_POKE_BALL,
		CARD_POTION,
		CARD_BLAINE,
		CARD_MISTY,
		CARD_ERIKA,
		CARD_GIOVANNI,
		CARD_SABRINA
	].map((card) => [card.id, card])
);

export function getCanonicalRebalancedCard(cardId: string): TcgCard | undefined {
	const cleanId = cardId.split('#')[0].replace(/__rev$/, '');
	return CANONICAL_REBALANCED_CARDS[cleanId];
}

export interface StarterDeckPackage {
	id: StarterArchetypeId;
	name: string;
	deckTitle: string;
	partnerName: string;
	aceName: string;
	trapSummary: string;
	upgradeGoalText: string;
	element: 'Fire' | 'Water' | 'Grass';
	emoji: string;
	accentHex: string;
	tagline: string;
	playstyle: string;
	partnerShowcaseCard: TcgCard;
	aceShowcaseCard: TcgCard;
	trapShowcaseCard: TcgCard;
	entries: { card: TcgCard; qty: number }[];
}

export function getStarterDeckPackages(): StarterDeckPackage[] {
	const energies = getBasicEnergyPool();
	const fireEnergy = energies.find((e) => e.types.includes('Fire'))!;
	const waterEnergy = energies.find((e) => e.types.includes('Water'))!;
	const grassEnergy = energies.find((e) => e.types.includes('Grass'))!;

	const normalTraps = TACTICAL_TRAP_CARDS.filter((c) => c.tactical.trapTier === 'normal');
	const trapVeil = normalTraps.find((c) => c.id === 'trap-veil-shield')!;
	const trapSmoke = normalTraps.find((c) => c.id === 'trap-smoke-swap')!;
	const trapSpike = normalTraps.find((c) => c.id === 'trap-spike-snare')!;
	const starterTrapEntries = normalTraps.map((card) => ({ card, qty: 1 }));

	return [
		{
			id: 'charmander',
			name: '파이리 불꽃 스타터',
			deckTitle: '[스타터] 파이리 노말 20장 덱',
			partnerName: '파이리 (♦1 노말 기본)',
			aceName: '가디 ♦1 · 노말 함정 4종',
			trapSummary: '방어 베일 실드 · 연막 교대 장치 · 비상 에너지 캡슐 · 기습 압정 함정',
			upgradeGoalText: '전원 ♦1 노말 구성! 부스터 팩에서 홀로 레어·플립·상위 함정 카드를 모아 강화하세요!',
			element: 'Fire',
			emoji: '🔥',
			accentHex: '#ef4444',
			tagline: '순수 ♦1 노말 기본 포켓몬과 기본 노말 함정으로 다지는 정석 불꽃 스타터',
			playstyle: '파이리·가디·포니타·태우지네 1~2코 속공과 기습 압정·상처약·몬스터볼로 초동을 굴립니다.',
			partnerShowcaseCard: FIRE_CARDS.charmander,
			aceShowcaseCard: FIRE_CARDS.growlithe,
			trapShowcaseCard: trapSpike,
			entries: [
				{ card: FIRE_CARDS.charmander, qty: 2 },
				{ card: FIRE_CARDS.growlithe, qty: 2 },
				{ card: FIRE_CARDS.ponyta, qty: 2 },
				{ card: FIRE_CARDS.sizzlipede, qty: 1 },
				...starterTrapEntries,
				{ card: CARD_POTION, qty: 1 },
				{ card: CARD_POKE_BALL, qty: 1 },
				{ card: fireEnergy, qty: 7 }
			]
		},
		{
			id: 'squirtle',
			name: '꼬부기 물 스타터',
			deckTitle: '[스타터] 꼬부기 노말 20장 덱',
			partnerName: '꼬부기 (♦1 노말 기본)',
			aceName: '셀러 ♦1 · 노말 함정 4종',
			trapSummary: '방어 베일 실드 · 연막 교대 장치 · 비상 에너지 캡슐 · 기습 압정 함정',
			upgradeGoalText: '전원 ♦1 노말 구성! 부스터 팩에서 홀로 레어·플립·상위 함정 카드를 모아 강화하세요!',
			element: 'Water',
			emoji: '💧',
			accentHex: '#38bdf8',
			tagline: '순수 ♦1 노말 기본 포켓몬과 연막 교대 함정으로 판을 익히는 밸런스 스타터',
			playstyle: '꼬부기·발챙이·셀러·별가사리로 안정적인 전선을 세우고 연막 교대·비상 에너지 캡슐로 운영합니다.',
			partnerShowcaseCard: WATER_CARDS.squirtle,
			aceShowcaseCard: WATER_CARDS.shellder,
			trapShowcaseCard: trapSmoke,
			entries: [
				{ card: WATER_CARDS.squirtle, qty: 2 },
				{ card: WATER_CARDS.poliwag, qty: 2 },
				{ card: WATER_CARDS.shellder, qty: 2 },
				{ card: WATER_CARDS.staryu, qty: 1 },
				...starterTrapEntries,
				{ card: CARD_POTION, qty: 1 },
				{ card: CARD_POKE_BALL, qty: 1 },
				{ card: waterEnergy, qty: 7 }
			]
		},
		{
			id: 'bulbasaur',
			name: '이상해씨 풀 스타터',
			deckTitle: '[스타터] 이상해씨 노말 20장 덱',
			partnerName: '이상해씨 (♦1 노말 기본)',
			aceName: '뚜벅쵸 ♦1 · 노말 함정 4종',
			trapSummary: '방어 베일 실드 · 연막 교대 장치 · 비상 에너지 캡슐 · 기습 압정 함정',
			upgradeGoalText: '전원 ♦1 노말 구성! 부스터 팩에서 홀로 레어·플립·상위 함정 카드를 모아 강화하세요!',
			element: 'Grass',
			emoji: '🌿',
			accentHex: '#22c55e',
			tagline: '순수 ♦1 노말 기본 포켓몬과 방어 베일 실드로 버티며 배우는 수비형 스타터',
			playstyle: '이상해씨·캐터피·뚜벅쵸·모다피로 전열을 유지하고 상처약과 방어 베일 실드(-30)로 받아칩니다.',
			partnerShowcaseCard: GRASS_CARDS.bulbasaur,
			aceShowcaseCard: GRASS_CARDS.oddish,
			trapShowcaseCard: trapVeil,
			entries: [
				{ card: GRASS_CARDS.bulbasaur, qty: 2 },
				{ card: GRASS_CARDS.oddish, qty: 2 },
				{ card: GRASS_CARDS.bellsprout, qty: 2 },
				{ card: GRASS_CARDS.caterpie, qty: 1 },
				...starterTrapEntries,
				{ card: CARD_POTION, qty: 1 },
				{ card: CARD_POKE_BALL, qty: 1 },
				{ card: grassEnergy, qty: 7 }
			]
		}
	];
}
