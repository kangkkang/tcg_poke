import type { StadiumThemeId } from '#lib/components/battle/battle-vfx';
import { resolveNaturalWeaknesses } from './ability-effects';
import { buildHoloProfile } from './holo-mapper';
import type { TcgCard } from './types';

export type TacticalCardKind = 'flip-monster' | 'trap' | 'field' | 'standard';
export type TrapTier = 'normal' | 'rare' | 'ultra';
export type TrapTrigger = 'on-attack' | 'on-summon' | 'free-chain';

export type FlipEffectId =
	| 'gastly-peek-seal'
	| 'kadabra-drain'
	| 'voltorb-spark'
	| 'electrode-emp'
	| 'bulbasaur-spore'
	| 'psyduck-headache'
	| 'vulpix-wisp'
	| 'diglett-ambush'
	| 'meowth-payday'
	| 'ditto-morph';

export type TrapEffectId =
	| 'veil-shield'
	| 'smoke-swap'
	| 'emergency-capsule'
	| 'spike-snare'
	| 'mirror-coat-prism'
	| 'gravity-chain'
	| 'trap-jammer'
	| 'lunar-cloak'
	| 'ultra-mirror-force'
	| 'ultra-feather-storm'
	| 'ultra-judgment-bolt'
	| 'ultra-torrential-cataclysm';

export type FieldEffectId =
	| 'field-volcano'
	| 'field-abyss'
	| 'field-cyber'
	| 'field-astral'
	| 'field-emerald';

export interface TacticalCardMeta {
	kind: TacticalCardKind;
	cpCost: number;
	// Flip monster spec
	flipId?: FlipEffectId;
	flipTitle?: string;
	flipEffect?: string;
	activeFlipBonus?: string;
	// Trap card spec
	trapId?: TrapEffectId;
	trapTier?: TrapTier;
	trapTrigger?: TrapTrigger;
	trapEffect?: string;
	aceLimitOne?: boolean;
	// Field card spec
	fieldId?: FieldEffectId;
	fieldElement?: string;
	stadiumTheme?: StadiumThemeId;
	fieldEffect?: string;
	/** 아이템이지만 포켓몬으로 내보내는 화석 */
	fossil?: boolean;
}

export interface TacticalCard extends TcgCard {
	tactical: TacticalCardMeta;
}

const KO_IMG = 'https://game.pokemontcgpocket.app/ko/tcgp';

function imgPair(setPath: string): { small: string; large: string } {
	return {
		small: `${KO_IMG}/${setPath}/low.webp`,
		large: `${KO_IMG}/${setPath}/high.webp`
	};
}

function makeFlipMonster(spec: {
	id: string;
	imgPath: string;
	name: string;
	hp: number;
	type: string;
	weakness: string | string[];
	rarity: string;
	retreat: number;
	cpCost: number;
	flipId: FlipEffectId;
	flipTitle: string;
	flipEffect: string;
	activeFlipBonus: string;
	attacks: NonNullable<TcgCard['attacks']>;
}): TacticalCard {
	const images = imgPair(spec.imgPath);
	const subtypes = ['기본', '🔄플립'];
	return {
		id: spec.id,
		setId: 'TACTICAL',
		setName: '택티컬 플립 컬렉션',
		cardSource: 'ko-pocket',
		detailsLoaded: true,
		name: spec.name,
		supertype: 'Pokémon',
		subtypes,
		hp: spec.hp,
		types: [spec.type],
		rarity: spec.rarity,
		attacks: spec.attacks,
		weaknesses: resolveNaturalWeaknesses(spec.type, spec.weakness, spec.name),
		retreatCost: Array(spec.retreat).fill('Colorless'),
		convertedRetreatCost: spec.retreat,
		number: spec.id,
		artist: 'Poké-Holo Tactical',
		trainerEffect: `[🔄 FLIP: ${spec.flipTitle}] ${spec.flipEffect} / [✨ 능동 반전 보너스] ${spec.activeFlipBonus}`,
		images,
		holo: buildHoloProfile(
			{
				id: spec.id,
				name: spec.name,
				number: spec.id,
				rarity: spec.rarity === '♦2' ? 'rare holo reverse holo' : spec.rarity,
				supertype: 'Pokémon',
				subtypes,
				images
			},
			'TACTICAL',
			{ forceReverseHolo: true }
		),
		tactical: {
			kind: 'flip-monster',
			cpCost: spec.cpCost,
			flipId: spec.flipId,
			flipTitle: spec.flipTitle,
			flipEffect: spec.flipEffect,
			activeFlipBonus: spec.activeFlipBonus
		}
	};
}

function makeTrapCard(spec: {
	id: string;
	code: string;
	imgPath: string;
	name: string;
	englishName: string;
	tier: TrapTier;
	trigger: TrapTrigger;
	rarity: string;
	cpCost: number;
	effect: string;
	flavorText: string;
	aceLimitOne?: boolean;
}): TacticalCard {
	const images = imgPair(spec.imgPath);
	const tierLabel =
		spec.tier === 'ultra' ? '울트라 함정' : spec.tier === 'rare' ? '레어 함정' : '노말 함정';
	const subtypes = ['함정', tierLabel];
	const holoSourceRarity =
		spec.tier === 'ultra'
			? spec.rarity === '왕관'
				? '왕관'
				: 'rare rainbow'
			: spec.tier === 'rare'
				? 'rare holo cosmos'
				: '♦1';
	const rules = [
		'함정 존에 반드시 뒷면으로 세트하며, 세트한 첫 번째 차례에는 발동할 수 없습니다.',
		...(spec.aceLimitOne
			? ['[ACE 울트라 함정] 이 카드는 덱에 1장만 넣을 수 있는 필살 에이스 함정입니다.']
			: [])
	];
	return {
		id: spec.id,
		setId: 'TACTICAL',
		setName: '택티컬 트랩 아스날',
		cardSource: 'ko-pocket',
		detailsLoaded: true,
		name: spec.name,
		englishName: spec.englishName,
		supertype: 'Trainer',
		subtypes,
		types: ['Psychic'],
		rarity: spec.rarity,
		number: spec.code,
		artist: 'Poké-Holo Tactical Studio',
		trainerEffect: spec.effect,
		flavorText: spec.flavorText,
		rules,
		images,
		holo: buildHoloProfile(
			{
				id: spec.id,
				name: spec.name,
				number: spec.code,
				rarity: holoSourceRarity,
				supertype: 'Trainer',
				subtypes,
				images
			},
			'TACTICAL'
		),
		tactical: {
			kind: 'trap',
			cpCost: spec.cpCost,
			trapId: spec.id.replace('trap-', '') as TrapEffectId,
			trapTier: spec.tier,
			trapTrigger: spec.trigger,
			trapEffect: spec.effect,
			aceLimitOne: spec.aceLimitOne
		}
	};
}

function makeFieldCard(spec: {
	id: string;
	fieldId: FieldEffectId;
	imgPath: string;
	name: string;
	element: string;
	stadiumTheme: StadiumThemeId;
	cpCost: number;
	effect: string;
}): TacticalCard {
	const images = imgPair(spec.imgPath);
	const subtypes = ['필드', '스타디움'];
	return {
		id: spec.id,
		setId: 'TACTICAL',
		setName: '택티컬 스타디움 필드',
		cardSource: 'ko-pocket',
		detailsLoaded: true,
		name: spec.name,
		supertype: 'Trainer',
		subtypes,
		types: [spec.element],
		rarity: '★1',
		number: spec.id,
		artist: 'Poké-Holo Tactical',
		trainerEffect: spec.effect,
		images,
		holo: buildHoloProfile(
			{
				id: spec.id,
				name: spec.name,
				number: spec.id,
				rarity: '★1',
				supertype: 'Trainer',
				subtypes,
				images
			},
			'TACTICAL'
		),
		tactical: {
			kind: 'field',
			cpCost: spec.cpCost,
			fieldId: spec.fieldId,
			fieldElement: spec.element,
			stadiumTheme: spec.stadiumTheme,
			fieldEffect: spec.effect
		}
	};
}

/**
 * 1. 플립(FLIP) 효과 포켓몬 리스트 (10종)
 * - 뒷면에서 앞면이 되는 순간(내 턴 직접 반전 & 상대 공격 피격 공통) 무조건 기본 플립 발동
 * - 내 턴에 직접 앞면 전환 시 [능동 반전 보너스] 추가 발동
 */
export const TACTICAL_FLIP_MONSTERS: TacticalCard[] = [
	makeFlipMonster({
		id: 'flip-gastly',
		imgPath: 'A1/120',
		name: '고오스 [FLIP]',
		hp: 60,
		type: 'Psychic',
		weakness: 'Darkness',
		rarity: '♦2',
		retreat: 1,
		cpCost: 4,
		flipId: 'gastly-peek-seal',
		flipTitle: '그림자 간파',
		flipEffect: '상대 함정 존의 세트 카드 1장을 투시 공개하고 이번 턴 발동을 봉인한다.',
		activeFlipBonus: '추가로 상대 전열 포켓몬 1마리의 에너지 1개를 손패로 되돌린다.',
		attacks: [{ name: '도깨비불', cost: ['Psychic'], convertedEnergyCost: 1, damage: '25' }]
	}),
	makeFlipMonster({
		id: 'flip-kadabra',
		imgPath: 'A1/116',
		name: '윤겔라 [FLIP]',
		hp: 80,
		type: 'Psychic',
		weakness: 'Darkness',
		rarity: '♦3',
		retreat: 1,
		cpCost: 5,
		flipId: 'kadabra-drain',
		flipTitle: '염동 역류',
		flipEffect: '에너지가 가장 많은 상대 포켓몬의 부착 에너지 1개를 트래쉬한다.',
		activeFlipBonus: '추가로 내 덱에서 카드를 1장 뽑는다.',
		attacks: [
			{
				name: '마인드잽',
				cost: ['Psychic'],
				convertedEnergyCost: 1,
				damage: '20',
				text: '상대 포켓몬의 다음 턴 기술 피해를 -10 감소시킨다.'
			},
			{ name: '사이코 샷', cost: ['Psychic', 'Colorless'], convertedEnergyCost: 2, damage: '50' }
		]
	}),
	makeFlipMonster({
		id: 'flip-voltorb',
		imgPath: 'A1/099',
		name: '찌리리공 [FLIP]',
		hp: 60,
		type: 'Lightning',
		weakness: 'Fighting',
		rarity: '♦2',
		retreat: 1,
		cpCost: 4,
		flipId: 'voltorb-spark',
		flipTitle: '스파크 지뢰',
		flipEffect: '상대 전열 포켓몬 1마리에게 즉시 25 감전 피해를 준다.',
		activeFlipBonus: '추가로 대상의 주력 기술을 1턴간 오버히트(봉인·약화)시킨다.',
		attacks: [{ name: '전기자석파', cost: ['Lightning'], convertedEnergyCost: 1, damage: '25' }]
	}),
	makeFlipMonster({
		id: 'flip-electrode',
		imgPath: 'A1/235',
		name: '붐볼 [FLIP]',
		hp: 80,
		type: 'Lightning',
		weakness: 'Fighting',
		rarity: '★1',
		retreat: 1,
		cpCost: 5,
		flipId: 'electrode-emp',
		flipTitle: '전자기 펄스',
		flipEffect: '상대 전열의 모든 포켓몬에게 각각 15 광역 피해를 준다.',
		activeFlipBonus: '추가로 자신에게 번개 에너지를 1개 충전한다.',
		attacks: [
			{ name: '롤링볼트', cost: ['Lightning'], convertedEnergyCost: 1, damage: '20' },
			{
				name: '일렉트릭 볼',
				cost: ['Lightning', 'Colorless'],
				convertedEnergyCost: 2,
				damage: '50'
			}
		]
	}),
	makeFlipMonster({
		id: 'flip-bulbasaur',
		imgPath: 'A1/227',
		name: '이상해씨 [FLIP]',
		hp: 70,
		type: 'Grass',
		weakness: 'Fire',
		rarity: '★1',
		retreat: 1,
		cpCost: 3,
		flipId: 'bulbasaur-spore',
		flipTitle: '광합성 포자',
		flipEffect: '내 전열 모든 포켓몬의 HP를 각각 20 회복하고 보호막 +10을 부여한다.',
		activeFlipBonus: '추가로 덱에서 카드를 1장 뽑는다.',
		attacks: [
			{
				name: '흡수덩굴',
				cost: ['Grass'],
				convertedEnergyCost: 1,
				damage: '20',
				text: '이 포켓몬의 HP를 10 회복한다.'
			},
			{ name: '씨폭탄', cost: ['Grass', 'Colorless'], convertedEnergyCost: 2, damage: '40' }
		]
	}),
	makeFlipMonster({
		id: 'flip-psyduck',
		imgPath: 'A1/057',
		name: '고라파덕 [FLIP]',
		hp: 70,
		type: 'Water',
		weakness: 'Lightning',
		rarity: '♦2',
		retreat: 1,
		cpCost: 4,
		flipId: 'psyduck-headache',
		flipTitle: '두통 파동',
		flipEffect: '상대 전열 포켓몬 1마리에게 20 피해를 주고 상대 함정 1장을 1턴 봉인한다.',
		activeFlipBonus: '추가로 자신에게 물 기본 에너지 1개를 부착한다.',
		attacks: [{ name: '물대포', cost: ['Water'], convertedEnergyCost: 1, damage: '25' }]
	}),
	makeFlipMonster({
		id: 'flip-vulpix',
		imgPath: 'A1/037',
		name: '식스테일 [FLIP]',
		hp: 60,
		type: 'Fire',
		weakness: 'Water',
		rarity: '♦2',
		retreat: 1,
		cpCost: 4,
		flipId: 'vulpix-wisp',
		flipTitle: '여우불 환영',
		flipEffect: '상대 주력 포켓몬에게 20 화상 피해를 주고 다음 공격력을 -20 감소시킨다.',
		activeFlipBonus: '추가로 자신에게 불꽃 에너지를 1개 충전한다.',
		attacks: [
			{
				name: '여우불',
				cost: ['Fire'],
				convertedEnergyCost: 1,
				damage: '25',
				text: '상대 포켓몬의 다음 턴 기술 피해를 -5 감소시킨다.'
			}
		]
	}),
	makeFlipMonster({
		id: 'flip-diglett',
		imgPath: 'A1/238',
		name: '디그다 [FLIP]',
		hp: 60,
		type: 'Fighting',
		weakness: 'Grass',
		rarity: '★1',
		retreat: 1,
		cpCost: 3,
		flipId: 'diglett-ambush',
		flipTitle: '땅속 급습',
		flipEffect: '상대 전열에서 가장 남은 HP가 적은 포켓몬에게 20 직격 피해를 준다.',
		activeFlipBonus: '추가로 다음 상대 턴까지 디그다가 받는 피해를 -15 경감한다.',
		attacks: [
			{
				name: '진흙뿌리기',
				cost: ['Fighting'],
				convertedEnergyCost: 1,
				damage: '25',
				text: '이 포켓몬이 데미지를 입고 있다면 +10 추가 피해를 준다.'
			}
		]
	}),
	makeFlipMonster({
		id: 'flip-meowth',
		imgPath: 'A1/246',
		name: '나옹 [FLIP]',
		hp: 60,
		type: 'Colorless',
		weakness: 'Fighting',
		rarity: '★1',
		retreat: 1,
		cpCost: 3,
		flipId: 'meowth-payday',
		flipTitle: '고양이돈받기',
		flipEffect: '즉시 내 덱에서 카드를 1장 뽑는다.',
		activeFlipBonus: '1장 더 뽑아 총 2장을 드로우한다!',
		attacks: [{ name: '할퀴기', cost: ['Colorless'], convertedEnergyCost: 1, damage: '25' }]
	}),
	makeFlipMonster({
		id: 'flip-ditto',
		imgPath: 'A1/247',
		name: '메타몽 [FLIP]',
		hp: 80,
		type: 'Colorless',
		weakness: 'Fighting',
		rarity: '★1',
		retreat: 1,
		cpCost: 5,
		flipId: 'ditto-morph',
		flipTitle: '미러 복제 반격',
		flipEffect: '자신의 피해를 25 회복하고 상대 전열 포켓몬 1마리에 25 반사 피해를 준다.',
		activeFlipBonus: '추가로 자신에게 무색 에너지를 1개 충전한다.',
		attacks: [
			{
				name: '카피잽',
				cost: ['Colorless'],
				convertedEnergyCost: 1,
				damage: '20',
				text: '내 덱에서 카드를 1장 뽑는다.'
			},
			{ name: '변신 태클', cost: ['Colorless', 'Colorless'], convertedEnergyCost: 2, damage: '50' }
		]
	})
];

/**
 * 2. 함정(TRAP) 카드 리스트 — 노말(4) / 레어(4) / 울트라(4) 총 12종
 * - 세트한 첫 턴 발동 불가, 다음 턴부터 내 턴/상대 턴 조건 충족 시 발동
 */
export const TACTICAL_TRAP_CARDS: TacticalCard[] = [
	// === NORMAL TRAPS (노말 등급 · 3~4 CP) ===
	makeTrapCard({
		id: 'trap-veil-shield',
		code: 'TR-01',
		imgPath: 'B1a/093',
		name: '껍질에숨기',
		englishName: 'Withdraw',
		tier: 'normal',
		trigger: 'on-attack',
		rarity: '♦1 노말 함정',
		cpCost: 3,
		effect: '[노말 함정 · 공격 선언 시] 이번 전투에서 내 포켓몬이 받는 피해를 -30 경감한다.',
		flavorText: '단단한 껍질 속으로 몸을 숨기면 어떤 기술도 쉽게 통하지 않는다.'
	}),
	makeTrapCard({
		id: 'trap-smoke-swap',
		code: 'TR-02',
		imgPath: 'A1/115',
		name: '순간이동',
		englishName: 'Teleport',
		tier: 'normal',
		trigger: 'on-attack',
		rarity: '♦1 노말 함정',
		cpCost: 4,
		effect:
			'[노말 함정 · 공격 선언 시] 피격 대상을 내 다른 출전 존 포켓몬으로 교대시키고 받는 피해를 -20 경감한다.',
		flavorText: '위험을 느끼면 자면서도 순간이동해 다른 포켓몬과 자리를 바꾼다.'
	}),
	makeTrapCard({
		id: 'trap-emergency-capsule',
		code: 'TR-03',
		imgPath: 'A1/094',
		name: '충전',
		englishName: 'Charge',
		tier: 'normal',
		trigger: 'free-chain',
		rarity: '♦1 노말 함정',
		cpCost: 4,
		effect:
			'[노말 함정 · 프리체인] 내 출전 존 포켓몬(뒷면 포함) 1마리에게 주력 기본 에너지 1개를 즉시 부착한다.',
		flavorText: '볼의 전기 주머니에 모아 둔 에너지를 필요한 순간에 나눠 준다.'
	}),
	makeTrapCard({
		id: 'trap-spike-snare',
		code: 'TR-04',
		imgPath: 'B1a/095',
		name: '압정뿌리기',
		englishName: 'Spikes',
		tier: 'normal',
		trigger: 'on-summon',
		rarity: '♦1 노말 함정',
		cpCost: 3,
		effect: '[노말 함정 · 상대 소환 시] 방금 출전 존에 소환된 상대 포켓몬에게 즉시 25 피해를 준다.',
		flavorText: '발밑에 뿌려 둔 날카로운 압정이 막 나온 포켓몬을 맞이한다.'
	}),

	// === RARE TRAPS (레어 등급 · 8~9 CP) ===
	makeTrapCard({
		id: 'trap-mirror-coat-prism',
		code: 'TR-05',
		imgPath: 'B1a/084',
		name: '미러코트',
		englishName: 'Mirror Coat',
		tier: 'rare',
		trigger: 'on-attack',
		rarity: '★1 레어 함정',
		cpCost: 9,
		effect:
			'[레어 함정 · 공격 선언 시] 이번 전투에서 받는 피해를 절반(50%)으로 줄이고, 공격한 상대 포켓몬에게 50 반사 피해를 입힌다!',
		flavorText: '빛나는 등껍질이 상대의 기술을 그대로 되받아친다.'
	}),
	makeTrapCard({
		id: 'trap-gravity-chain',
		code: 'TR-06',
		imgPath: 'A1/124',
		name: '사슬묶기',
		englishName: 'Disable',
		tier: 'rare',
		trigger: 'on-summon',
		rarity: '★1 레어 함정',
		cpCost: 8,
		effect:
			'[레어 함정 · 상대 소환 시] 소환된 상대 포켓몬의 에너지 1개를 파괴하고 주력 기술을 1턴 오버히트 봉인한다!',
		flavorText: '최면에 걸린 포켓몬은 방금 쓰려던 기술조차 떠올리지 못한다.'
	}),
	makeTrapCard({
		id: 'trap-trap-jammer',
		code: 'TR-07',
		imgPath: 'A1/074',
		name: '고속스핀',
		englishName: 'Rapid Spin',
		tier: 'rare',
		trigger: 'free-chain',
		rarity: '★1 레어 함정',
		cpCost: 8,
		effect:
			'[레어 함정 · 프리체인] 상대 함정 존에 세트된 카드 1장을 즉시 파괴하고 내 덱에서 카드를 1장 뽑는다.',
		flavorText: '빠르게 회전하며 필드에 깔린 함정을 모조리 튕겨 낸다.'
	}),
	makeTrapCard({
		id: 'trap-lunar-cloak',
		code: 'TR-08',
		imgPath: 'B1a/099',
		name: '달의불빛',
		englishName: 'Moonlight',
		tier: 'rare',
		trigger: 'free-chain',
		rarity: '★1 레어 함정',
		cpCost: 9,
		effect:
			'[레어 함정 · 프리체인] 내 앞면 포켓몬 1마리의 HP를 30 회복하고 다시 뒷면 매복 상태로 덮어 플립 효과를 재장전한다!',
		flavorText: '달빛을 받으며 상처를 치유하고 다시 어둠 속으로 모습을 감춘다.'
	}),

	// === ULTRA TRAPS (울트라 등급 · 18~22 CP · 에이스 1장 제한) ===
	makeTrapCard({
		id: 'trap-ultra-mirror-force',
		code: 'TR-09',
		imgPath: 'B1a/102',
		name: '👑 킹실드',
		englishName: "King's Shield",
		tier: 'ultra',
		trigger: 'on-attack',
		rarity: '★2 울트라 에이스',
		cpCost: 20,
		aceLimitOne: true,
		effect:
			'[울트라 함정 · 공격 선언 시] 상대의 공격을 완전 무효화(피해 0)하고, 공격해온 상대 포켓몬을 즉시 파괴(기절)한다!',
		flavorText: '왕의 방패에 닿은 공격은 그대로 상대에게 되돌아간다.'
	}),
	makeTrapCard({
		id: 'trap-ultra-feather-storm',
		code: 'TR-10',
		imgPath: 'A4/241',
		name: '👑 에어로블라스트',
		englishName: 'Aeroblast',
		tier: 'ultra',
		trigger: 'free-chain',
		rarity: '★2 울트라 에이스',
		cpCost: 18,
		aceLimitOne: true,
		effect:
			'[울트라 함정 · 프리체인] 상대 함정 존의 모든 카드와 상대가 발동한 필드 카드를 싹 다 파괴하고, 파괴한 장수당 상대 주력 몬스터에 15 피해를 준다!',
		flavorText: '깊은 바다에서 날아오른 날갯짓 한 번에 상대의 필드가 텅 빈다.'
	}),
	makeTrapCard({
		id: 'trap-ultra-judgment-bolt',
		code: 'TR-11',
		imgPath: 'A2a/096',
		name: '👑 심판의뭉치',
		englishName: 'Judgment',
		tier: 'ultra',
		trigger: 'free-chain',
		rarity: '★2 울트라 에이스',
		cpCost: 20,
		aceLimitOne: true,
		effect:
			'[울트라 함정 · 프리체인] 상대 출전 존의 포켓몬 1마리를 지정하여 플립 발동 없이 즉시 파괴(기절)한다!',
		flavorText: '하늘에서 쏟아지는 무수한 빛의 구슬은 누구도 피할 수 없다.'
	}),
	makeTrapCard({
		id: 'trap-ultra-torrential-cataclysm',
		code: 'TR-12',
		imgPath: 'A1/286',
		name: '👑 사이코브레이크',
		englishName: 'Psystrike',
		tier: 'ultra',
		trigger: 'on-summon',
		rarity: '왕관',
		cpCost: 19,
		aceLimitOne: true,
		effect:
			'[울트라 함정 · 상대 소환 시] 상대 출전 존의 모든 포켓몬을 앞면 노출시키고 각각 70 광역 피해를 입힌다!',
		flavorText: '실체가 된 염파가 숨어 있던 포켓몬까지 모두 찾아내 공격한다.'
	})
];

/**
 * 3. 중앙 공유 속성 필드(FIELD) 카드 리스트 (5종 · 각 5 CP)
 */
export const TACTICAL_FIELD_CARDS: TacticalCard[] = [
	makeFieldCard({
		id: 'field-volcano-zone',
		fieldId: 'field-volcano',
		imgPath: 'A1/268',
		name: '🌋 홍련섬 체육관',
		element: 'Fire',
		stadiumTheme: 'volcano',
		cpCost: 5,
		effect: '[공유 필드] 양측 불꽃 포켓몬 기술 피해 +15, 불꽃 포켓몬 뒷면 피격 시 피해 -15.'
	}),
	makeFieldCard({
		id: 'field-abyss-zone',
		fieldId: 'field-abyss',
		imgPath: 'A1/267',
		name: '🌊 블루시티 체육관',
		element: 'Water',
		stadiumTheme: 'abyss-colosseum',
		cpCost: 5,
		effect: '[공유 필드] 양측 물 포켓몬 기술 피해 +15, 턴 종료 시 자신의 물 포켓몬 전체 HP 15 회복.'
	}),
	makeFieldCard({
		id: 'field-cyber-zone',
		fieldId: 'field-cyber',
		imgPath: 'A1/273',
		name: '⚡ 갈색시티 체육관',
		element: 'Lightning',
		stadiumTheme: 'cyber-thunder',
		cpCost: 5,
		effect: '[공유 필드] 양측 번개 포켓몬 기술 피해 +15, 번개 포켓몬 플립 시 상대에 15 추가 감전 피해.'
	}),
	makeFieldCard({
		id: 'field-astral-zone',
		fieldId: 'field-astral',
		imgPath: 'A1/272',
		name: '🔮 노랑시티 체육관',
		element: 'Psychic',
		stadiumTheme: 'astral-shrine',
		cpCost: 5,
		effect: '[공유 필드] 양측 초 포켓몬 기술 피해 +15, 자신의 함정 카드 발동 해결 시 1장 드로우.'
	}),
	makeFieldCard({
		id: 'field-emerald-zone',
		fieldId: 'field-emerald',
		imgPath: 'A1/266',
		name: '🌿 무지개시티 체육관',
		element: 'Grass',
		stadiumTheme: 'emerald-grove',
		cpCost: 5,
		effect:
			'[공유 필드] 양측 풀 포켓몬 기술 피해 +15, 풀 포켓몬 소환·플립 시 HP 20 회복 및 보호막 +15 부여.'
	})
];

const TACTICAL_CANONICAL_MAP: Record<string, TacticalCard> = Object.fromEntries(
	[...TACTICAL_FLIP_MONSTERS, ...TACTICAL_TRAP_CARDS, ...TACTICAL_FIELD_CARDS].map((c) => [
		c.id,
		c
	])
);

export function getTacticalCanonicalCard(cardId: string): TacticalCard | undefined {
	const cleanId = cardId.split('#')[0].replace(/__rev$/, '');
	return TACTICAL_CANONICAL_MAP[cleanId];
}

export function estimateStandardCardCp(card: TcgCard): number {
	const existing = (card as Partial<TacticalCard>).tactical;
	if (existing) return existing.cpCost;
	if (card.supertype === 'Energy') return 0;
	if (card.supertype === 'Trainer') return 4;
	const isEx = card.name.endsWith(' ex') || card.subtypes.includes('ex');
	if (isEx) return 20;
	if (card.subtypes.includes('2진화') || card.subtypes.includes('Stage 2')) return 5;
	if (card.subtypes.includes('1진화') || card.subtypes.includes('Stage 1')) return 3;
	return 2;
}

const FOSSIL_NAMES = new Set(['조개화석', '껍질화석', '비밀의호박']);

/** 대전에서 화석을 체력 40의 무색 기본 포켓몬으로 바꾼다. 다른 카드는 그대로 둔다 */
export function toBattleFossil(card: TacticalCard): TacticalCard {
	if (card.supertype !== 'Trainer' || !FOSSIL_NAMES.has(card.name)) return card;
	return {
		...card,
		supertype: 'Pokémon',
		subtypes: ['화석'],
		hp: 40,
		types: ['Colorless'],
		attacks: [],
		weaknesses: [],
		convertedRetreatCost: 0,
		tactical: { ...card.tactical, fossil: true }
	};
}

/** 진화 전 단계가 없는 진짜 포켓몬인지. 화석은 덱에서 찾거나 시작 손패로 보장하지 않는다 */
export function isTrueBasic(card: TacticalCard): boolean {
	return card.supertype === 'Pokémon' && !card.evolvesFrom && !card.tactical.fossil;
}

export function wrapAsTacticalCard(card: TcgCard): TacticalCard {
	if ('tactical' in card && (card as TacticalCard).tactical) {
		return card as TacticalCard;
	}
	return {
		...card,
		tactical: {
			kind: 'standard',
			cpCost: estimateStandardCardCp(card)
		}
	};
}
