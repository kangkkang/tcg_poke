import type { StadiumThemeId } from '#lib/components/battle/battle-vfx';
import {
	getActiveAbilitySpecs,
	resolveNaturalWeaknesses,
	type SpecialCondition
} from './ability-effects';
import {
	ensurePlayableBattleCard,
	parseAttackBonusSpec,
	resolveResonanceEffect,
	rollCoinFlips
} from './attack-effects';
import { buildHoloProfile } from './holo-mapper';
import { getStarterDeckPackages, LEAGUE_CONFIGS } from './leveling-system';
import { getBasicEnergyPool } from './pack-engine';
import type { BattleLeagueId, TcgCard } from './types';

export { ensurePlayableBattleCard };

export type PlayerId = 'p1' | 'p2';
export type SpecialStatus = SpecialCondition;

export interface FieldPokemon {
	instanceId: string;
	card: TcgCard;
	damage: number;
	attachedEnergies: string[];
	status: SpecialStatus;
	playedTurn: number;
	evolvedThisTurn: boolean;
	tempShield?: number;
	nextAttackDebuff?: number;
	thornsDamage?: number;
}

export interface BattlePlayerState {
	id: PlayerId;
	name: string;
	rankLabel: string;
	avatarEmoji: string;
	active: FieldPokemon | null;
	bench: FieldPokemon[];
	hand: TcgCard[];
	deck: TcgCard[];
	prizes: TcgCard[];
	discard: TcgCard[];
	turnDamageBoost: number;
	fireDamageBoost: number;
	lastEmote?: string;
}

export interface BattleLogItem {
	id: string;
	turn: number;
	actor: PlayerId | 'system';
	text: string;
	highlight?: 'attack' | 'ko' | 'trainer' | 'rule';
}

export interface BattleMatchState {
	roomId: string;
	mode: 'online-sim' | 'local-pvp';
	leagueId: BattleLeagueId;
	deckSize: number;
	initialPrizes: number;
	usingDeckName: string;
	isRentalDeck: boolean;
	rewardGranted: boolean;
	turnNumber: number;
	activePlayer: PlayerId;
	firstPlayer: PlayerId;
	energyAttachedThisTurn: boolean;
	supporterUsedThisTurn: boolean;
	retreatedThisTurn: boolean;
	winner: PlayerId | null;
	winReason: string | null;
	lastHitBanner: string | null;
	stadiumTheme?: StadiumThemeId;
	lastCoinResults?: boolean[];
	lastEffectBadges?: string[];
	lastFinalDamage?: number;
	lastHitWeakness?: boolean;
	awaitingPromoteFor: PlayerId | null;
	p1: BattlePlayerState;
	p2: BattlePlayerState;
	logs: BattleLogItem[];
}

const KO_IMG = 'https://game.pokemontcgpocket.app/ko/tcgp';

function makeKoCard(spec: {
	id: string;
	setId: string;
	num: string;
	name: string;
	supertype: TcgCard['supertype'];
	subtypes: string[];
	hp?: number;
	types?: string[];
	evolvesFrom?: string;
	rarity: string;
	retreat?: number;
	weakness?: string;
	trainerEffect?: string;
	attacks?: TcgCard['attacks'];
}): TcgCard {
	const images = {
		small: `${KO_IMG}/${spec.setId}/${spec.num}/low.webp`,
		large: `${KO_IMG}/${spec.setId}/${spec.num}/high.webp`
	};
	return {
		id: spec.id,
		setId: spec.setId,
		setName: '최강의 유전자',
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

const CHARMANDER = makeKoCard({
	id: 'A1-230',
	setId: 'A1',
	num: '230',
	name: '파이리',
	supertype: 'Pokémon',
	subtypes: ['기본'],
	hp: 60,
	types: ['Fire'],
	rarity: '★1',
	retreat: 1,
	weakness: 'Water',
	attacks: [
		{
			name: '불꽃세례',
			cost: ['Fire'],
			convertedEnergyCost: 1,
			damage: '30',
			text: '이 포켓몬에게 붙어 있는 불꽃 에너지를 유지하며 불꽃을 뿜는다.'
		}
	]
});

const CHARMELEON = makeKoCard({
	id: 'A1-034',
	setId: 'A1',
	num: '034',
	name: '리자드',
	supertype: 'Pokémon',
	subtypes: ['1진화'],
	evolvesFrom: '파이리',
	hp: 90,
	types: ['Fire'],
	rarity: '♦2',
	retreat: 2,
	weakness: 'Water',
	attacks: [
		{
			name: '불꽃발톱',
			cost: ['Fire', 'Colorless'],
			convertedEnergyCost: 2,
			damage: '60'
		}
	]
});

const CHARIZARD_EX = makeKoCard({
	id: 'A1-253',
	setId: 'A1',
	num: '253',
	name: '리자몽 ex',
	supertype: 'Pokémon',
	subtypes: ['2진화', 'ex'],
	evolvesFrom: '리자드',
	hp: 180,
	types: ['Fire'],
	rarity: '★2',
	retreat: 2,
	weakness: 'Water',
	attacks: [
		{
			name: '베어가르기',
			cost: ['Fire', 'Colorless'],
			convertedEnergyCost: 2,
			damage: '60'
		},
		{
			name: '홍련의 폭풍',
			cost: ['Fire', 'Fire', 'Colorless'],
			convertedEnergyCost: 3,
			damage: '200',
			text: '이 포켓몬에게 붙어 있는 불꽃 에너지를 2개 트래시한다.'
		}
	]
});

const MOLTRES_EX = makeKoCard({
	id: 'A1-255',
	setId: 'A1',
	num: '255',
	name: '파이어 ex',
	supertype: 'Pokémon',
	subtypes: ['기본', 'ex'],
	hp: 140,
	types: ['Fire'],
	rarity: '★2',
	retreat: 2,
	weakness: 'Lightning',
	attacks: [
		{
			name: '열풍 날개',
			cost: ['Fire'],
			convertedEnergyCost: 1,
			damage: '40',
			text: '내 벤치의 불꽃 포켓몬 1마리에게 덱에서 불꽃 에너지를 1개 붙인다.'
		},
		{
			name: '불새 다이브',
			cost: ['Fire', 'Fire', 'Colorless'],
			convertedEnergyCost: 3,
			damage: '90'
		}
	]
});

const PIKACHU = makeKoCard({
	id: 'A1-094',
	setId: 'A1',
	num: '094',
	name: '피카츄',
	supertype: 'Pokémon',
	subtypes: ['기본'],
	hp: 60,
	types: ['Lightning'],
	rarity: '♦1',
	retreat: 1,
	weakness: 'Fighting',
	attacks: [
		{
			name: '찌릿찌릿',
			cost: ['Lightning'],
			convertedEnergyCost: 1,
			damage: '20'
		}
	]
});

const RAICHU = makeKoCard({
	id: 'A1-095',
	setId: 'A1',
	num: '095',
	name: '라이츄',
	supertype: 'Pokémon',
	subtypes: ['1진화'],
	evolvesFrom: '피카츄',
	hp: 100,
	types: ['Lightning'],
	rarity: '♦3',
	retreat: 1,
	weakness: 'Fighting',
	attacks: [
		{
			name: '10만볼트',
			cost: ['Lightning', 'Lightning'],
			convertedEnergyCost: 2,
			damage: '110',
			text: '이 포켓몬에게 붙어 있는 번개 에너지를 1개 트래시한다.'
		}
	]
});

const PIKACHU_EX = makeKoCard({
	id: 'A1-259',
	setId: 'A1',
	num: '259',
	name: '피카츄 ex',
	supertype: 'Pokémon',
	subtypes: ['기본', 'ex'],
	hp: 120,
	types: ['Lightning'],
	rarity: '★2',
	retreat: 1,
	weakness: 'Fighting',
	attacks: [
		{
			name: '일렉트릭 서클',
			cost: ['Lightning', 'Lightning'],
			convertedEnergyCost: 2,
			damage: '30×',
			text: '자신의 벤치의 [번개] 포켓몬의 수 × 30 데미지를 준다.'
		}
	]
});

const ZAPDOS_EX = makeKoCard({
	id: 'A1-260',
	setId: 'A1',
	num: '260',
	name: '썬더 ex',
	supertype: 'Pokémon',
	subtypes: ['기본', 'ex'],
	hp: 130,
	types: ['Lightning'],
	rarity: '★2',
	retreat: 1,
	weakness: 'Lightning',
	attacks: [
		{
			name: '쪼기',
			cost: ['Lightning'],
			convertedEnergyCost: 1,
			damage: '30'
		},
		{
			name: '허리케인 썬더',
			cost: ['Lightning', 'Lightning', 'Colorless'],
			convertedEnergyCost: 3,
			damage: '50×',
			text: '동전을 4번 던져 앞면의 수 × 50 데미지를 준다.'
		}
	]
});

const MEWTWO_EX = makeKoCard({
	id: 'A1-129',
	setId: 'A1',
	num: '129',
	name: '뮤츠 ex',
	supertype: 'Pokémon',
	subtypes: ['기본', 'ex'],
	hp: 150,
	types: ['Psychic'],
	rarity: '♦4',
	retreat: 2,
	weakness: 'Darkness',
	attacks: [
		{
			name: '염동탄',
			cost: ['Psychic', 'Colorless'],
			convertedEnergyCost: 2,
			damage: '50'
		},
		{
			name: '사이코 드라이브',
			cost: ['Psychic', 'Psychic', 'Colorless'],
			convertedEnergyCost: 3,
			damage: '150',
			text: '이 포켓몬에게 붙어 있는 에너지를 2개 트래시한다.'
		}
	]
});

const BLAINE = makeKoCard({
	id: 'A1-221',
	setId: 'A1',
	num: '221',
	name: '강연',
	supertype: 'Trainer',
	subtypes: ['서포트'],
	rarity: '♦2',
	trainerEffect: '이 차례에 내 불꽃 포켓몬이 상대 배틀 포켓몬에게 주는 기술 데미지를 +30 한다.'
});

const GIOVANNI = makeKoCard({
	id: 'A1-223',
	setId: 'A1',
	num: '223',
	name: '비주기',
	supertype: 'Trainer',
	subtypes: ['서포트'],
	rarity: '♦2',
	trainerEffect: '이 차례에 내 포켓몬이 상대 배틀 포켓몬에게 주는 기술 데미지를 +20 한다.'
});

const SABRINA = makeKoCard({
	id: 'A1-225',
	setId: 'A1',
	num: '225',
	name: '초련',
	supertype: 'Trainer',
	subtypes: ['서포트'],
	rarity: '♦2',
	trainerEffect: '상대 배틀 포켓몬을 벤치 포켓몬과 교체한다. (내 덱에서 1장 추가 드로우)'
});

const ERIKA_HEAL = makeKoCard({
	id: 'A1-219',
	setId: 'A1',
	num: '219',
	name: '민화',
	supertype: 'Trainer',
	subtypes: ['서포트'],
	rarity: '♦2',
	trainerEffect: '내 배틀 포켓몬의 HP를 50 회복하고 특수상태를 모두 회복한다.'
});

function shuffle<T>(arr: T[]): T[] {
	const a = [...arr];
	for (let i = a.length - 1; i > 0; i -= 1) {
		const j = Math.floor(Math.random() * (i + 1));
		[a[i], a[j]] = [a[j], a[i]];
	}
	return a;
}

function buildStandard60FireDeck(): TcgCard[] {
	const pool = getBasicEnergyPool();
	const fireEnergy = pool.find((e) => e.types.includes('Fire'))!;
	const psychicEnergy = pool.find((e) => e.types.includes('Psychic'))!;
	const deck: TcgCard[] = [
		...Array(4).fill(MOLTRES_EX),
		...Array(4).fill(CHARMANDER),
		...Array(4).fill(CHARMELEON),
		...Array(4).fill(CHARIZARD_EX),
		...Array(2).fill(MEWTWO_EX),
		...Array(4).fill(BLAINE),
		...Array(4).fill(GIOVANNI),
		...Array(4).fill(SABRINA),
		...Array(4).fill(ERIKA_HEAL),
		...Array(20).fill(fireEnergy),
		...Array(6).fill(psychicEnergy)
	];
	return deck.map((c, idx) => ({ ...c, id: `${c.id}#f${idx}` }));
}

function buildStandard60LightningDeck(): TcgCard[] {
	const pool = getBasicEnergyPool();
	const lightningEnergy = pool.find((e) => e.types.includes('Lightning'))!;
	const psychicEnergy = pool.find((e) => e.types.includes('Psychic'))!;
	const deck: TcgCard[] = [
		...Array(4).fill(PIKACHU_EX),
		...Array(4).fill(ZAPDOS_EX),
		...Array(4).fill(PIKACHU),
		...Array(4).fill(RAICHU),
		...Array(2).fill(MEWTWO_EX),
		...Array(4).fill(GIOVANNI),
		...Array(4).fill(SABRINA),
		...Array(4).fill(ERIKA_HEAL),
		...Array(4).fill(BLAINE),
		...Array(20).fill(lightningEnergy),
		...Array(6).fill(psychicEnergy)
	];
	return deck.map((c, idx) => ({ ...c, id: `${c.id}#l${idx}` }));
}

let uidSeq = 1;
function nextUid(prefix: string): string {
	uidSeq += 1;
	return `${prefix}-${Date.now()}-${uidSeq}`;
}

export function isBasicPokemon(card: TcgCard): boolean {
	return (
		card.supertype === 'Pokémon' &&
		(card.subtypes.includes('기본') || card.subtypes.includes('Basic') || !card.evolvesFrom)
	);
}

export function getPrizeValue(card: TcgCard): number {
	if (card.subtypes.some((s) => s.toLowerCase() === 'vmax')) return 3;
	if (card.subtypes.some((s) => ['ex', 'v', 'vstar', 'gx'].includes(s.toLowerCase()))) return 2;
	return 1;
}

export function canPayAttackCost(attached: string[], cost: string[]): boolean {
	const pool = [...attached];
	const specific = cost.filter((c) => c !== 'Colorless');
	const colorlessCount = cost.length - specific.length;

	for (const req of specific) {
		const idx = pool.indexOf(req);
		if (idx === -1) return false;
		pool.splice(idx, 1);
	}
	return pool.length >= colorlessCount;
}

const CLASSIC_STATUS_KO: Record<
	Exclude<SpecialStatus, 'normal'>,
	{ icon: string; label: string }
> = {
	poisoned: { icon: '☠️', label: '독' },
	burned: { icon: '🔥', label: '화상' },
	paralyzed: { icon: '⚡', label: '마비' },
	asleep: { icon: '💤', label: '잠듦' }
};

function computeClassicAuraAttackBoost(
	side: BattlePlayerState,
	atkElem: string,
	attackCostLen = 99
): number {
	let boost = 0;
	const seenNames = new Set<string>();
	const field = [side.active, ...side.bench].filter((f): f is FieldPokemon => Boolean(f));
	for (const mon of field) {
		for (const spec of getActiveAbilitySpecs(mon.card)) {
			if (spec.kind !== 'aura' || seenNames.has(spec.name)) continue;
			let applied = false;
			if (spec.auraAllyDamageBoost) {
				if (!spec.auraAllyDamageBoost.element || spec.auraAllyDamageBoost.element === atkElem) {
					boost += spec.auraAllyDamageBoost.amount;
					applied = true;
				}
			}
			if (spec.auraQuickMoveBoost && attackCostLen <= 1) {
				boost += spec.auraQuickMoveBoost;
				applied = true;
			}
			if (applied) {
				seenNames.add(spec.name);
			}
		}
	}
	return boost;
}

function computeClassicAuraSelfShield(defender: FieldPokemon): number {
	let shield = 0;
	const seenNames = new Set<string>();
	for (const spec of getActiveAbilitySpecs(defender.card)) {
		if (spec.kind === 'aura' && spec.auraSelfShield && !seenNames.has(spec.name)) {
			shield += spec.auraSelfShield;
			seenNames.add(spec.name);
		}
	}
	return shield;
}

function computeClassicRetreatDiscount(side: BattlePlayerState): number {
	let disc = 0;
	const seenNames = new Set<string>();
	const field = [side.active, ...side.bench].filter((f): f is FieldPokemon => Boolean(f));
	for (const mon of field) {
		for (const spec of getActiveAbilitySpecs(mon.card)) {
			if (spec.kind === 'aura' && spec.auraRetreatDiscount && !seenNames.has(spec.name)) {
				disc += spec.auraRetreatDiscount;
				seenNames.add(spec.name);
			}
		}
	}
	return disc;
}

function countClassicAllies(
	owner: BattlePlayerState,
	attackText?: string,
	elementFilter?: string
): number {
	const usesFieldScope = Boolean(attackText && /필드의?\s*(?:\[[^\]]+\]\s*)?포켓몬의?\s*수/.test(attackText));
	const list = usesFieldScope
		? [owner.active, ...owner.bench].filter((f): f is FieldPokemon => Boolean(f))
		: owner.bench;
	return list.filter((m) => !elementFilter || m.card.types.includes(elementFilter)).length;
}

export function computeAttackDamage(
	attacker: FieldPokemon,
	defender: FieldPokemon,
	baseDamageStr: string,
	attackerOwner: BattlePlayerState,
	attackText?: string,
	attackCostLen = 1,
	stadiumTheme?: StadiumThemeId | null
): { total: number; hitWeakness: boolean } {
	const rawBase = Number.parseInt(baseDamageStr.replace(/[^0-9]/g, ''), 10) || 0;
	const bonus = parseAttackBonusSpec(attackText, baseDamageStr);
	const atkType = attacker.card.types[0] || 'Colorless';

	let coreDmg = rawBase;
	if (bonus.allyCountScaling) {
		const count = countClassicAllies(attackerOwner, attackText, bonus.allyCountScaling.element);
		const scaled = count * bonus.allyCountScaling.damagePerAlly;
		coreDmg = bonus.allyCountScaling.replaceBase ? scaled : coreDmg + scaled;
	}
	if (bonus.coinFlips && bonus.coinFlips.replaceBase) {
		coreDmg = Math.ceil(bonus.coinFlips.count / 2) * bonus.coinFlips.damagePerHead;
	}

	if (coreDmg <= 0 && rawBase <= 0 && !bonus.allyCountScaling && !bonus.coinFlips) {
		return { total: 0, hitWeakness: false };
	}

	let dmg =
		coreDmg +
		attackerOwner.turnDamageBoost +
		computeClassicAuraAttackBoost(attackerOwner, atkType, attackCostLen);
	if (attacker.card.types.includes('Fire')) {
		dmg += attackerOwner.fireDamageBoost;
	}
	if (bonus.woundedTargetBonus > 0 && defender.damage > 0) {
		dmg += bonus.woundedTargetBonus;
	}
	if (bonus.fullHpTargetBonus > 0 && defender.damage === 0) {
		dmg += bonus.fullHpTargetBonus;
	}
	if (bonus.selfWoundedBonus > 0 && attacker.damage > 0) {
		dmg += bonus.selfWoundedBonus;
	}
	if (bonus.enemyEnergyScaling > 0 && defender.attachedEnergies.length > 0) {
		dmg += defender.attachedEnergies.length * bonus.enemyEnergyScaling;
	}
	if (bonus.overchargePerEnergy > 0) {
		const extra = Math.max(0, attacker.attachedEnergies.length - attackCostLen);
		dmg += extra * bonus.overchargePerEnergy;
	}
	if (attacker.nextAttackDebuff && attacker.nextAttackDebuff > 0) {
		dmg -= attacker.nextAttackDebuff;
	}

	const resonance = resolveResonanceEffect(bonus.resonanceTheme, stadiumTheme);
	if (resonance.active) {
		dmg += resonance.bonusDamage;
	}

	const hitWeakness = Boolean(
		atkType && defender.card.weaknesses?.some((w) => w.type === atkType)
	);
	if (hitWeakness) {
		dmg += 20;
	}
	dmg -= computeClassicAuraSelfShield(defender);
	const ignoreShield = bonus.ignoreShield || resonance.ignoreShield;
	if (!ignoreShield && defender.tempShield && defender.tempShield > 0) {
		dmg -= defender.tempShield;
	}
	return { total: Math.max(0, dmg), hitWeakness };
}

function buildRookie20DeckFromStarter(starterIdx = 0, tag = 'rk'): TcgCard[] {
	const pkgs = getStarterDeckPackages();
	const chosen = pkgs[starterIdx % pkgs.length];
	const list: TcgCard[] = [];
	let idx = 0;
	for (const entry of chosen.entries) {
		for (let i = 0; i < entry.qty; i += 1) {
			idx += 1;
			list.push({ ...entry.card, id: `${entry.card.id}#${tag}${idx}` });
		}
	}
	return list;
}

function buildTrainer30OpponentDeck(tag = 'tr'): TcgCard[] {
	const pool = getBasicEnergyPool();
	const lightningEnergy = pool.find((e) => e.types.includes('Lightning'))!;
	const deck: TcgCard[] = [
		...Array(3).fill(PIKACHU),
		...Array(2).fill(RAICHU),
		...Array(1).fill(PIKACHU_EX),
		...Array(1).fill(ZAPDOS_EX),
		...Array(2).fill(GIOVANNI),
		...Array(2).fill(SABRINA),
		...Array(2).fill(ERIKA_HEAL),
		...Array(1).fill(BLAINE),
		...Array(16).fill(lightningEnergy)
	];
	// 30장 정확히 맞춤 (3+2+1+1 + 7 + 16 = 30)
	return deck.map((c, idx) => ({ ...c, id: `${c.id}#${tag}${idx}` }));
}

function buildTrainer30DemoDeck(tag = 'trp1'): TcgCard[] {
	const pool = getBasicEnergyPool();
	const fireEnergy = pool.find((e) => e.types.includes('Fire'))!;
	const deck: TcgCard[] = [
		...Array(3).fill(CHARMANDER),
		...Array(2).fill(CHARMELEON),
		...Array(1).fill(CHARIZARD_EX),
		...Array(1).fill(MOLTRES_EX),
		...Array(3).fill(BLAINE),
		...Array(2).fill(GIOVANNI),
		...Array(2).fill(SABRINA),
		...Array(2).fill(ERIKA_HEAL),
		...Array(14).fill(fireEnergy)
	];
	return deck.map((c, idx) => ({ ...c, id: `${c.id}#${tag}${idx}` }));
}

function setupPlayerFromLeagueDeck(
	id: PlayerId,
	name: string,
	rankLabel: string,
	avatarEmoji: string,
	rawDeck: TcgCard[],
	starterBoostEnergies: string[],
	prizeCount: number,
	initialHandSize: number
): BattlePlayerState {
	const playableDeck = rawDeck.map(ensurePlayableBattleCard);
	const shuffled = shuffle(playableDeck);
	const firstBasicIdx = shuffled.findIndex((c) => isBasicPokemon(c));
	const activeCard = shuffled.splice(firstBasicIdx >= 0 ? firstBasicIdx : 0, 1)[0];

	const benchSlotTarget = prizeCount <= 3 ? 1 : 2;
	const benchCards: TcgCard[] = [];
	for (let i = 0; i < benchSlotTarget; i += 1) {
		const idx = shuffled.findIndex((c) => isBasicPokemon(c));
		if (idx >= 0) benchCards.push(shuffled.splice(idx, 1)[0]);
	}

	const hand = shuffled.splice(0, initialHandSize);
	const prizes = shuffled.splice(0, prizeCount);

	return {
		id,
		name,
		rankLabel,
		avatarEmoji,
		active: {
			instanceId: nextUid(`${id}-active`),
			card: activeCard,
			damage: 0,
			attachedEnergies: [activeCard.types[0] || starterBoostEnergies[0] || 'Colorless'],
			status: 'normal',
			playedTurn: 0,
			evolvedThisTurn: false
		},
		bench: benchCards.map((c) => ({
			instanceId: nextUid(`${id}-bench`),
			card: c,
			damage: 0,
			attachedEnergies: [],
			status: 'normal',
			playedTurn: 0,
			evolvedThisTurn: false
		})),
		hand,
		deck: shuffled,
		prizes,
		discard: [],
		turnDamageBoost: 0,
		fireDamageBoost: 0
	};
}

export interface CreateBattleMatchOptions {
	leagueId?: BattleLeagueId;
	customDeckCards?: TcgCard[];
	customDeckName?: string;
	rentalArchetype?: 'fire60' | 'lightning60';
	trainerLevel?: number;
}

const CLASSIC_RIVALS = [
	{ starterIdx: 0, name: '트레이너 서연', emoji: '🔥' },
	{ starterIdx: 1, name: '트레이너 민준', emoji: '💧' },
	{ starterIdx: 2, name: '트레이너 하린', emoji: '🌿' }
];

export function createInitialBattleMatch(
	mode: 'online-sim' | 'local-pvp' = 'online-sim',
	options: CreateBattleMatchOptions = {}
): BattleMatchState {
	const leagueId: BattleLeagueId = options.leagueId ?? 'rookie20';
	const cfg = LEAGUE_CONFIGS[leagueId];

	let p1Deck: TcgCard[];
	let usingDeckName: string;
	let isRentalDeck = false;

	if (options.customDeckCards && options.customDeckCards.length === cfg.deckSize) {
		p1Deck = options.customDeckCards;
		usingDeckName = options.customDeckName ?? `내 ${cfg.deckSize}장 배틀 덱`;
	} else {
		p1Deck = buildRookie20DeckFromStarter(0, 'p1rk');
		usingDeckName = '[오박사 지원] 파이리 20장 스타터 덱';
		isRentalDeck = true;
	}

	// 새 매치마다 세 스타터 덱 중 하나를 무작위로 만남
	const rival = CLASSIC_RIVALS[Math.floor(Math.random() * CLASSIC_RIVALS.length)];
	const p2Deck = buildRookie20DeckFromStarter(rival.starterIdx, 'p2rk');
	const oppName = mode === 'online-sim' ? `${rival.name} (20장 아레나)` : '트레이너 블루 (2P)';
	const oppRank = '20장 공식 아레나';
	const oppEmoji = rival.emoji;

	const lvLabel = options.trainerLevel ? `Lv.${options.trainerLevel}` : cfg.badge;
	const p1 = setupPlayerFromLeagueDeck(
		'p1',
		'트레이너 레드 (나)',
		`${cfg.title.split(' ')[0]} · ${lvLabel}`,
		'🧢',
		p1Deck,
		['Fire'],
		cfg.prizeCount,
		cfg.initialHandCount
	);
	const p2 = setupPlayerFromLeagueDeck(
		'p2',
		oppName,
		oppRank,
		oppEmoji,
		p2Deck,
		['Lightning'],
		cfg.prizeCount,
		cfg.initialHandCount
	);

	if (p1.deck.length > 0) {
		p1.hand.push(p1.deck.shift()!);
	}

	return {
		roomId: `KR-${Math.floor(1000 + Math.random() * 9000)}`,
		mode,
		leagueId,
		deckSize: cfg.deckSize,
		initialPrizes: cfg.prizeCount,
		usingDeckName,
		isRentalDeck,
		rewardGranted: false,
		turnNumber: 1,
		activePlayer: 'p1',
		firstPlayer: 'p1',
		energyAttachedThisTurn: false,
		supporterUsedThisTurn: false,
		retreatedThisTurn: false,
		winner: null,
		winReason: null,
		lastHitBanner: null,
		awaitingPromoteFor: null,
		p1,
		p2,
		logs: [
			{
				id: nextUid('log'),
				turn: 1,
				actor: 'system',
				text: `${cfg.badge} ${cfg.title} 개시! (덱 ${cfg.deckSize}장 · 프라이즈 ${cfg.prizeCount}장 · 출전 덱: ${usingDeckName})`,
				highlight: 'rule'
			},
			{
				id: nextUid('log'),
				turn: 1,
				actor: 'system',
				text: '선공 1턴 규칙: 첫 차례에는 에너지·아이템·벤치 전개만 가능하며 서포트와 공격은 제한됩니다.',
				highlight: 'rule'
			}
		]
	};
}

export function getPlayer(state: BattleMatchState, id: PlayerId): BattlePlayerState {
	return id === 'p1' ? state.p1 : state.p2;
}

export function getOpponent(state: BattleMatchState, id: PlayerId): BattlePlayerState {
	return id === 'p1' ? state.p2 : state.p1;
}

function pushLog(
	state: BattleMatchState,
	actor: PlayerId | 'system',
	text: string,
	highlight?: BattleLogItem['highlight']
) {
	state.logs = [
		{ id: nextUid('log'), turn: state.turnNumber, actor, text, highlight },
		...state.logs.slice(0, 39)
	];
}

function applyClassicAbilityTrigger(
	state: BattleMatchState,
	owner: BattlePlayerState,
	target: FieldPokemon,
	triggerKind: 'on-enter' | 'on-evolve'
) {
	const specs = getActiveAbilitySpecs(target.card).filter((s) => s.kind === triggerKind);
	for (const spec of specs) {
		const notes: string[] = [];
		if (spec.enterHealAllies && spec.enterHealAllies > 0) {
			const all = [owner.active, ...owner.bench].filter((f): f is FieldPokemon => Boolean(f));
			let cnt = 0;
			for (const m of all) {
				if (m.damage > 0) {
					m.damage = Math.max(0, m.damage - spec.enterHealAllies);
					cnt += 1;
				}
			}
			if (cnt > 0) notes.push(`아군 ${cnt}마리 HP +${spec.enterHealAllies} 회복`);
		}
		if (spec.enterAttachSelfEnergy) {
			const elem = target.card.types[0] || 'Colorless';
			target.attachedEnergies.push(elem);
			notes.push(`주력 [${elem}] 에너지 +1 부착`);
		}
		if (notes.length > 0) {
			pushLog(state, owner.id, `✨ 특성 [${spec.name}] 발동! (${notes.join(' · ')})`, 'trainer');
		}
	}
}

export function playBasicToBench(state: BattleMatchState, handCardId: string): string | null {
	if (state.winner || state.awaitingPromoteFor) return '현재 수행할 수 없습니다.';
	const player = getPlayer(state, state.activePlayer);
	if (player.bench.length >= 5) return '벤치는 최대 5마리까지만 배치할 수 있습니다.';
	const idx = player.hand.findIndex((c) => c.id === handCardId);
	if (idx === -1) return '손패에서 카드를 찾을 수 없습니다.';
	const card = ensurePlayableBattleCard(player.hand[idx]);
	if (!isBasicPokemon(card)) return '기본 포켓몬만 빈 벤치에 바로 내보낼 수 있습니다.';

	player.hand.splice(idx, 1);
	const created: FieldPokemon = {
		instanceId: nextUid(`${player.id}-bench`),
		card,
		damage: 0,
		attachedEnergies: [],
		status: 'normal',
		playedTurn: state.turnNumber,
		evolvedThisTurn: false
	};
	player.bench.push(created);
	pushLog(state, player.id, `${player.name}: 벤치에 '${card.name}'을(를) 내보냈습니다.`);
	applyClassicAbilityTrigger(state, player, created, 'on-enter');
	return null;
}

export function attachEnergyFromHand(
	state: BattleMatchState,
	handCardId: string,
	targetInstanceId: string
): string | null {
	if (state.winner || state.awaitingPromoteFor) return '현재 수행할 수 없습니다.';
	if (state.energyAttachedThisTurn) return '에너지는 한 차례에 1장만 붙일 수 있습니다.';

	const player = getPlayer(state, state.activePlayer);
	const idx = player.hand.findIndex((c) => c.id === handCardId);
	if (idx === -1) return '손패에서 에너지를 찾을 수 없습니다.';
	const card = player.hand[idx];
	if (card.supertype !== 'Energy') return '에너지 카드만 부착할 수 있습니다.';

	const target =
		player.active?.instanceId === targetInstanceId
			? player.active
			: player.bench.find((b) => b.instanceId === targetInstanceId);
	if (!target) return '부착할 대상 포켓몬을 찾을 수 없습니다.';

	const energyType = card.types[0] || 'Colorless';
	player.hand.splice(idx, 1);
	target.attachedEnergies.push(energyType);
	state.energyAttachedThisTurn = true;
	pushLog(
		state,
		player.id,
		`${player.name}: '${target.card.name}'에게 ${card.name} 부착! (총 ${target.attachedEnergies.length}개)`
	);
	return null;
}

export function evolveFieldPokemon(
	state: BattleMatchState,
	handCardId: string,
	targetInstanceId: string
): string | null {
	if (state.winner || state.awaitingPromoteFor) return '현재 수행할 수 없습니다.';
	if (state.turnNumber <= 2 && false) {
		// playedTurn check handles turn-1 & newly played restriction accurately
	}
	const player = getPlayer(state, state.activePlayer);
	const idx = player.hand.findIndex((c) => c.id === handCardId);
	if (idx === -1) return '손패에서 진화 카드를 찾을 수 없습니다.';
	const evoCard = player.hand[idx];
	if (!evoCard.evolvesFrom) return '진화 포켓몬 카드가 아닙니다.';

	const target =
		player.active?.instanceId === targetInstanceId
			? player.active
			: player.bench.find((b) => b.instanceId === targetInstanceId);
	if (!target) return '진화할 대상 포켓몬을 선택해주세요.';

	if (target.card.name !== evoCard.evolvesFrom) {
		return `'${evoCard.name}'은(는) '${evoCard.evolvesFrom}'에서만 진화할 수 있습니다.`;
	}
	if (state.turnNumber === 1 || target.playedTurn === state.turnNumber) {
		return '첫 차례이거나 이번 차례에 방금 필드에 나온 포켓몬은 진화할 수 없습니다.';
	}
	if (target.evolvedThisTurn) {
		return '한 차례에 같은 포켓몬을 연속 2단계 진화시킬 수 없습니다.';
	}

	const oldName = target.card.name;
	player.hand.splice(idx, 1);
	target.card = ensurePlayableBattleCard(evoCard);
	target.status = 'normal'; // 진화 시 특수상태 회복
	target.evolvedThisTurn = true;
	pushLog(state, player.id, `✨ 진화! '${oldName}' ▶ '${evoCard.name}'!`, 'trainer');
	applyClassicAbilityTrigger(state, player, target, 'on-evolve');
	return null;
}

export function playSupporterCard(state: BattleMatchState, handCardId: string): string | null {
	if (state.winner || state.awaitingPromoteFor) return '현재 수행할 수 없습니다.';

	const player = getPlayer(state, state.activePlayer);
	const opponent = getOpponent(state, state.activePlayer);
	const idx = player.hand.findIndex((c) => c.id === handCardId);
	if (idx === -1) return '손패에서 카드를 찾을 수 없습니다.';
	const card = player.hand[idx];
	if (card.supertype !== 'Trainer') return '트레이너즈 카드가 아닙니다.';

	const isItemCard =
		card.subtypes.includes('아이템') ||
		card.subtypes.includes('Item') ||
		card.name === '몬스터볼' ||
		card.name === '상처약' ||
		card.name === '스피드업';

	if (!isItemCard) {
		if (state.turnNumber === 1 && state.activePlayer === state.firstPlayer) {
			return '공식 규칙: 선공 플레이어의 첫 번째 차례에는 서포트를 사용할 수 없습니다! (아이템은 사용 가능)';
		}
		if (state.supporterUsedThisTurn) {
			return '서포트 카드는 한 차례에 1장만 사용할 수 있습니다.';
		}
	}

	player.hand.splice(idx, 1);
	player.discard.push(card);
	if (!isItemCard) {
		state.supporterUsedThisTurn = true;
	}

	if (card.name === '몬스터볼') {
		const basicIdx = player.deck.findIndex((c) => isBasicPokemon(c));
		if (basicIdx >= 0) {
			const found = player.deck.splice(basicIdx, 1)[0];
			player.hand.push(found);
			pushLog(
				state,
				player.id,
				`🔴 아이템 [몬스터볼] 사용! 덱에서 기본 포켓몬 '${found.name}'을(를) 찾아 손패로 가져왔습니다!`,
				'trainer'
			);
		} else {
			pushLog(
				state,
				player.id,
				`🔴 아이템 [몬스터볼] 사용! (덱에 남은 기본 포켓몬이 없습니다)`,
				'trainer'
			);
		}
	} else if (card.name === '상처약') {
		if (player.active) {
			player.active.damage = Math.max(0, player.active.damage - 20);
			pushLog(
				state,
				player.id,
				`🧪 아이템 [상처약] 사용! '${player.active.card.name}'의 HP를 20 회복했습니다.`,
				'trainer'
			);
		}
	} else if (card.name === '박사의 연구') {
		let drawnCount = 0;
		for (let i = 0; i < 2 && player.deck.length > 0; i += 1) {
			player.hand.push(player.deck.shift()!);
			drawnCount += 1;
		}
		pushLog(
			state,
			player.id,
			`📖 서포트 [박사의 연구] 발동! 덱에서 카드를 ${drawnCount}장 뽑았습니다!`,
			'trainer'
		);
	} else if (card.name === '이슬') {
		if (player.active) {
			player.active.attachedEnergies.push('Water');
			pushLog(
				state,
				player.id,
				`💧 서포트 [이슬] 발동! '${player.active.card.name}'에게 물 에너지 1개를 즉시 가속 부착했습니다!`,
				'trainer'
			);
		}
	} else if (card.name === '강연') {
		player.fireDamageBoost += 30;
		pushLog(
			state,
			player.id,
			`🔥 서포트 [강연] 발동! 이번 차례 내 불꽃 포켓몬 데미지 +30!`,
			'trainer'
		);
	} else if (card.name === '비주기') {
		player.turnDamageBoost += 20;
		pushLog(
			state,
			player.id,
			`🕶️ 서포트 [비주기] 발동! 이번 차례 내 포켓몬 데미지 +20!`,
			'trainer'
		);
	} else if (card.name === '초련') {
		if (opponent.bench.length > 0 && opponent.active) {
			const pulled = opponent.bench.shift()!;
			const oldActive = opponent.active;
			oldActive.status = 'normal';
			opponent.bench.push(oldActive);
			opponent.active = pulled;
			pushLog(
				state,
				player.id,
				`🌀 서포트 [초련] 발동! 상대 벤치의 '${pulled.card.name}'을(를) 배틀필드로 끌어냈습니다!`,
				'trainer'
			);
		} else {
			pushLog(state, player.id, `🌀 서포트 [초련] 발동! (상대 벤치가 비어 있어 1장 드로우)`, 'trainer');
		}
		if (player.deck.length > 0) player.hand.push(player.deck.shift()!);
	} else if (card.name === '민화') {
		if (player.active) {
			player.active.damage = Math.max(0, player.active.damage - 50);
			player.active.status = 'normal';
			pushLog(
				state,
				player.id,
				`🌿 서포트 [민화] 발동! '${player.active.card.name}'의 HP를 50 회복했습니다.`,
				'trainer'
			);
		}
	} else {
		if (player.deck.length > 0) player.hand.push(player.deck.shift()!);
		if (player.active) player.active.damage = Math.max(0, player.active.damage - 20);
		pushLog(
			state,
			player.id,
			`🃏 트레이너즈 [${card.name}] 발동! (덱 1장 드로우 및 HP 20 정비)`,
			'trainer'
		);
	}
	return null;
}

export function retreatActivePokemon(
	state: BattleMatchState,
	benchInstanceId: string
): string | null {
	if (state.winner || state.awaitingPromoteFor) return '현재 후퇴할 수 없습니다.';
	if (state.retreatedThisTurn) return '후퇴는 한 차례에 1번만 할 수 있습니다.';
	const player = getPlayer(state, state.activePlayer);
	if (!player.active) return '배틀 포켓몬이 없습니다.';
	if (player.active.status === 'paralyzed' || player.active.status === 'asleep') {
		return '마비 또는 잠듦 상태에서는 후퇴할 수 없습니다.';
	}

	const rawCost = player.active.card.convertedRetreatCost ?? 1;
	const cost = Math.max(0, rawCost - computeClassicRetreatDiscount(player));
	if (player.active.attachedEnergies.length < cost) {
		return `후퇴 비용 에너지(${cost}개)가 부족합니다.`;
	}
	const benchIdx = player.bench.findIndex((b) => b.instanceId === benchInstanceId);
	if (benchIdx === -1) return '교체할 벤치 포켓몬을 선택해주세요.';

	player.active.attachedEnergies.splice(0, cost);
	player.active.status = 'normal';
	const nextActive = player.bench.splice(benchIdx, 1)[0];
	player.bench.push(player.active);
	player.active = nextActive;
	state.retreatedThisTurn = true;
	pushLog(
		state,
		player.id,
		`🔄 후퇴 완료: '${nextActive.card.name}'이(가) 배틀필드로 출전했습니다!`
	);
	return null;
}

export function promoteFromBench(state: BattleMatchState, benchInstanceId: string): string | null {
	if (!state.awaitingPromoteFor) return null;
	const player = getPlayer(state, state.awaitingPromoteFor);
	const idx = player.bench.findIndex((b) => b.instanceId === benchInstanceId);
	if (idx === -1) return '출전시킬 벤치 포켓몬을 선택해주세요.';
	const chosen = player.bench.splice(idx, 1)[0];
	player.active = chosen;
	state.awaitingPromoteFor = null;
	pushLog(state, player.id, `${player.name}: 새 배틀 포켓몬으로 '${chosen.card.name}' 출전!`);

	const opp = getOpponent(state, player.id);
	if (!opp.active && opp.bench.length > 0) {
		if (state.mode === 'online-sim' && opp.id === 'p2') {
			opp.bench.sort(
				(a, b) =>
					b.attachedEnergies.length - a.attachedEnergies.length ||
					(b.card.hp ?? 0) - (a.card.hp ?? 0)
			);
			const nextMon = opp.bench.shift()!;
			opp.active = nextMon;
			pushLog(state, 'p2', `${opp.name}: 기절 후 벤치에서 '${nextMon.card.name}'을(를) 내보냈습니다!`);
		} else {
			state.awaitingPromoteFor = opp.id;
			return null;
		}
	}

	advanceTurnInternal(state);
	return null;
}

export function executeAttack(state: BattleMatchState, attackIndex: number): string | null {
	if (state.winner || state.awaitingPromoteFor) return '현재 공격할 수 없습니다.';
	if (state.turnNumber === 1 && state.activePlayer === state.firstPlayer) {
		return '배틀 규칙: 선공 플레이어의 첫 번째 차례에는 공격할 수 없습니다! [턴 종료]를 눌러주세요.';
	}

	const attackerSide = getPlayer(state, state.activePlayer);
	const defenderSide = getOpponent(state, state.activePlayer);
	const attacker = attackerSide.active;
	const defender = defenderSide.active;

	if (!attacker || !defender) return '배틀 포켓몬이 준비되지 않았습니다.';
	if (attacker.status === 'paralyzed') return '⚡ 마비 상태에서는 기술을 사용할 수 없습니다.';
	if (attacker.status === 'asleep') return '💤 잠듦 상태에서는 기술을 사용할 수 없습니다.';

	const attack = attacker.card.attacks?.[attackIndex];
	if (!attack) return '선택한 기술을 찾을 수 없습니다.';
	if (!canPayAttackCost(attacker.attachedEnergies, attack.cost)) {
		return `기술 '${attack.name}'에 필요한 에너지(${attack.cost.length}개)가 부족합니다.`;
	}

	state.lastCoinResults = undefined;
	state.lastEffectBadges = [];

	const bonus = parseAttackBonusSpec(attack.text, attack.damage);
	if (attack.name === '열풍 날개' && attackerSide.bench.length > 0) {
		const fireBench =
			attackerSide.bench.find((b) => b.card.types.includes('Fire')) ?? attackerSide.bench[0];
		fireBench.attachedEnergies.push('Fire');
		pushLog(
			state,
			attackerSide.id,
			`🔥 열풍 날개 효과로 벤치의 '${fireBench.card.name}'에게 불꽃 에너지 1개 가속!`
		);
	}

	const fxNotes: string[] = [];
	const effectBadges: string[] = [];
	const rawBase = Number.parseInt(attack.damage.replace(/[^0-9]/g, ''), 10) || 0;
	const atkType = attacker.card.types[0] || 'Colorless';
	let coreDmg = rawBase;
	let coinResults: boolean[] | undefined;
	let failedOnCoin = false;

	if (bonus.allyCountScaling) {
		const cnt = countClassicAllies(attackerSide, attack.text, bonus.allyCountScaling.element);
		const scaled = cnt * bonus.allyCountScaling.damagePerAlly;
		coreDmg = bonus.allyCountScaling.replaceBase ? scaled : coreDmg + scaled;
		fxNotes.push(`공명 개체 ×${cnt}`);
	}

	if (bonus.coinFlips) {
		coinResults = rollCoinFlips(bonus.coinFlips.count);
		state.lastCoinResults = coinResults;
		const heads = coinResults.filter(Boolean).length;
		if (bonus.failOnTails && !coinResults[0]) {
			failedOnCoin = true;
			coreDmg = 0;
			fxNotes.push('🪙 뒷면 실패!');
			effectBadges.push('🪙 TAILS · 실패!');
		} else if (bonus.coinFlips.replaceBase) {
			coreDmg = heads * bonus.coinFlips.damagePerHead;
			fxNotes.push(`🪙 앞면 ${heads}/${coinResults.length}회`);
			effectBadges.push(`🪙 앞면 ${heads}/${coinResults.length}회!`);
		} else if (bonus.coinFlips.bonusOnHead > 0) {
			if (coinResults[0]) {
				coreDmg += bonus.coinFlips.bonusOnHead;
				fxNotes.push(`🪙 앞면 +${bonus.coinFlips.bonusOnHead}!`);
				effectBadges.push(`🪙 HEADS +${bonus.coinFlips.bonusOnHead}!`);
			} else {
				fxNotes.push('🪙 뒷면');
				effectBadges.push('🪙 TAILS');
			}
		}
	}

	if (!failedOnCoin && bonus.overchargePerEnergy > 0) {
		const baseLen = attack.cost.length;
		const extra = Math.max(0, attacker.attachedEnergies.length - baseLen);
		if (extra > 0) {
			attacker.attachedEnergies.splice(baseLen, extra);
			const oc = extra * bonus.overchargePerEnergy;
			coreDmg += oc;
			fxNotes.push(`⚡오버차지 ×${extra} (+${oc})`);
			effectBadges.push(`⚡ 오버차지 +${oc}!`);
		}
	}

	const resonance = !failedOnCoin
		? resolveResonanceEffect(bonus.resonanceTheme, state.stadiumTheme)
		: {
				active: false,
				label: '',
				bonusDamage: 0,
				splashDamage: 0,
				healAllies: 0,
				drawCards: 0,
				ignoreShield: false
			};
	if (resonance.active) {
		fxNotes.push(resonance.label);
		effectBadges.push(resonance.label);
	}

	let total = 0;
	let hitWeakness = false;
	if (!failedOnCoin && (coreDmg > 0 || rawBase > 0)) {
		const auraBoost = computeClassicAuraAttackBoost(attackerSide, atkType, attack.cost.length);
		if (auraBoost > 0) fxNotes.push(`오라 +${auraBoost}`);

		total = coreDmg + attackerSide.turnDamageBoost + auraBoost;
		if (attacker.card.types.includes('Fire')) total += attackerSide.fireDamageBoost;
		if (bonus.woundedTargetBonus > 0 && defender.damage > 0) total += bonus.woundedTargetBonus;
		if (bonus.fullHpTargetBonus > 0 && defender.damage === 0) {
			total += bonus.fullHpTargetBonus;
			effectBadges.push(`⚡ 선제 +${bonus.fullHpTargetBonus}!`);
		}
		if (bonus.selfWoundedBonus > 0 && attacker.damage > 0) total += bonus.selfWoundedBonus;
		if (bonus.enemyEnergyScaling > 0 && defender.attachedEnergies.length > 0) {
			total += defender.attachedEnergies.length * bonus.enemyEnergyScaling;
		}
		if (attacker.nextAttackDebuff && attacker.nextAttackDebuff > 0) {
			total -= attacker.nextAttackDebuff;
		}
		if (resonance.active) total += resonance.bonusDamage;

		hitWeakness = Boolean(atkType && defender.card.weaknesses?.some((w) => w.type === atkType));
		if (hitWeakness) total += 20;

		total -= computeClassicAuraSelfShield(defender);
		const ignoreShield = bonus.ignoreShield || resonance.ignoreShield;
		if (!ignoreShield && defender.tempShield && defender.tempShield > 0) {
			total -= defender.tempShield;
			defender.tempShield = 0;
		}
		total = Math.max(0, total);
	}

	defender.damage += total;
	state.lastFinalDamage = total;
	state.lastHitWeakness = hitWeakness;

	if (total > 0 && defender.thornsDamage && defender.thornsDamage > 0) {
		attacker.damage += defender.thornsDamage;
		fxNotes.push(`🌵가시 반사 ${defender.thornsDamage}`);
		defender.thornsDamage = 0;
	}

	if (!failedOnCoin) {
		if (bonus.discardSelfEnergy > 0) {
			attacker.attachedEnergies.splice(
				0,
				Math.min(bonus.discardSelfEnergy, attacker.attachedEnergies.length)
			);
		}
		if (bonus.selfHeal > 0 && attacker.damage > 0) {
			const healed = Math.min(attacker.damage, bonus.selfHeal);
			attacker.damage -= healed;
			fxNotes.push(`HP +${healed} 회복`);
		}
		if (resonance.healAllies > 0) {
			for (const m of [attackerSide.active, ...attackerSide.bench]) {
				if (m && m.damage > 0) m.damage = Math.max(0, m.damage - resonance.healAllies);
			}
			fxNotes.push(`아군 치유 +${resonance.healAllies}`);
		}
		if (bonus.selfShield > 0) {
			attacker.tempShield = Math.max(attacker.tempShield ?? 0, bonus.selfShield);
			fxNotes.push(`방어막 -${bonus.selfShield}`);
		}
		if (bonus.thornsCounter > 0) {
			attacker.thornsDamage = Math.max(attacker.thornsDamage ?? 0, bonus.thornsCounter);
			fxNotes.push(`🌵가시 +${bonus.thornsCounter}`);
		}
		if (bonus.enemyWeaken > 0) {
			defender.nextAttackDebuff = Math.max(defender.nextAttackDebuff ?? 0, bonus.enemyWeaken);
			fxNotes.push(`상대 다음 공격 -${bonus.enemyWeaken}`);
		}
		if (bonus.disruptEnemyEnergy && defender.attachedEnergies.length > 0) {
			defender.attachedEnergies.pop();
			fxNotes.push('상대 에너지 -1 교란');
		}
		const drawTotal = bonus.drawCards + resonance.drawCards;
		if (drawTotal > 0) {
			let drawn = 0;
			for (let i = 0; i < drawTotal && attackerSide.deck.length > 0; i += 1) {
				attackerSide.hand.push(attackerSide.deck.shift()!);
				drawn += 1;
			}
			if (drawn > 0) fxNotes.push(`${drawn}장 드로우`);
		}
		if (bonus.searchBasicCount > 0) {
			let found = 0;
			for (let i = 0; i < bonus.searchBasicCount; i += 1) {
				const bIdx = attackerSide.deck.findIndex((c) => isBasicPokemon(c));
				if (bIdx === -1) break;
				const [picked] = attackerSide.deck.splice(bIdx, 1);
				attackerSide.hand.push(picked);
				found += 1;
			}
			if (found > 0) fxNotes.push(`기본 포켓몬 ${found}장 서치`);
		}
		const splashAmt = bonus.benchSplash + resonance.splashDamage;
		if (splashAmt > 0 && defenderSide.bench.length > 0) {
			const splashTarget = defenderSide.bench[0];
			splashTarget.damage += splashAmt;
			fxNotes.push(`벤치 '${splashTarget.card.name}'에게 ${splashAmt} 스플래시`);
		} else if (resonance.splashDamage > 0 && defenderSide.bench.length === 0) {
			defender.damage += 5;
			total += 5;
			state.lastFinalDamage = total;
			fxNotes.push('심해 집중 파도 +5');
		}
		if (bonus.selfRecoil > 0) {
			attacker.damage += bonus.selfRecoil;
			fxNotes.push(`반동 피해 ${bonus.selfRecoil}`);
		}

		const statusFromMove =
			bonus.inflictStatus && (!bonus.statusRequiresCoinHead || Boolean(coinResults?.[0]))
				? bonus.inflictStatus
				: undefined;
		const finalStatus = statusFromMove ?? resonance.inflictStatus;
		if (finalStatus && defender.damage < (defender.card.hp ?? 100)) {
			defender.status = finalStatus;
			const sm = CLASSIC_STATUS_KO[finalStatus];
			fxNotes.push(`${sm.icon}${sm.label} 부여`);
			effectBadges.push(`${sm.icon} ${sm.label}!`);
		}
	}

	state.lastEffectBadges = effectBadges;

	const weakTag = hitWeakness ? ' (약점 +20 적중!)' : '';
	const fxSuffix = fxNotes.length > 0 ? ` [${fxNotes.join(' · ')}]` : '';
	state.lastHitBanner = `${attacker.card.name}의 [${attack.name}]! ${total} 데미지${weakTag}${fxSuffix}`;
	pushLog(
		state,
		attackerSide.id,
		`⚔️ '${attacker.card.name}'의 [${attack.name}]! → '${defender.card.name}'에게 ${total} 데미지!${weakTag}${fxSuffix}`,
		'attack'
	);

	const maxHp = defender.card.hp ?? 100;
	if (defender.damage >= maxHp) {
		if (bonus.koBonusEnergy) {
			attacker.attachedEnergies.push(atkType);
		}
		const koCard = defender.card;
		const prizeCount = getPrizeValue(koCard);
		defenderSide.discard.push(koCard);
		defenderSide.active = null;

		let taken = 0;
		while (taken < prizeCount && attackerSide.prizes.length > 0) {
			attackerSide.hand.push(attackerSide.prizes.shift()!);
			taken += 1;
		}

		pushLog(
			state,
			attackerSide.id,
			`💥 '${koCard.name}' 기절(KO)! ${attackerSide.name}이(가) 프라이즈 ${taken}장을 획득했습니다! (남은 프라이즈: ${attackerSide.prizes.length}장)`,
			'ko'
		);

		// 유언(Last Wish) 특성 발동
		for (const wish of getActiveAbilitySpecs(koCard).filter((s) => s.kind === 'last-wish')) {
			const wNotes: string[] = [];
			if (wish.lastWishInflictStatus && attackerSide.active) {
				attackerSide.active.status = wish.lastWishInflictStatus;
				const sm = CLASSIC_STATUS_KO[wish.lastWishInflictStatus];
				wNotes.push(`'${attackerSide.active.card.name}'에게 ${sm.icon}${sm.label}`);
			}
			if (wish.lastWishCounterDamage && attackerSide.active) {
				attackerSide.active.damage += wish.lastWishCounterDamage;
				wNotes.push(`'${attackerSide.active.card.name}'에게 ${wish.lastWishCounterDamage} 반격 피해`);
			}
			if (wish.lastWishDrawCards && wish.lastWishDrawCards > 0) {
				let dr = 0;
				for (let i = 0; i < wish.lastWishDrawCards && defenderSide.deck.length > 0; i += 1) {
					defenderSide.hand.push(defenderSide.deck.shift()!);
					dr += 1;
				}
				if (dr > 0) wNotes.push(`${dr}장 드로우`);
			}
			if (wNotes.length > 0) {
				pushLog(state, defenderSide.id, `🕯️ '${koCard.name}' 유언 특성 [${wish.name}]! (${wNotes.join(' · ')})`, 'trainer');
			}
		}
	}

	// 반동(selfRecoil)·가시(thornsDamage)·유언 반격(lastWishCounterDamage)에 의한 공격자 기절 처리
	if (attackerSide.active && attackerSide.active.damage >= (attackerSide.active.card.hp ?? 100)) {
		const selfKoCard = attackerSide.active.card;
		const selfPrizeCount = getPrizeValue(selfKoCard);
		attackerSide.discard.push(selfKoCard);
		attackerSide.active = null;

		let oppTaken = 0;
		while (oppTaken < selfPrizeCount && defenderSide.prizes.length > 0) {
			defenderSide.hand.push(defenderSide.prizes.shift()!);
			oppTaken += 1;
		}
		pushLog(
			state,
			defenderSide.id,
			`💥 반동/반격 피해로 '${selfKoCard.name}' 동시 기절(KO)! ${defenderSide.name}이(가) 프라이즈 ${oppTaken}장을 획득했습니다!`,
			'ko'
		);
	}

	// 벤치 스플래시로 인한 벤치 포켓몬 기절 정산
	for (let bIdx = defenderSide.bench.length - 1; bIdx >= 0; bIdx -= 1) {
		const bMon = defenderSide.bench[bIdx];
		if (bMon.damage >= (bMon.card.hp ?? 100)) {
			const bCard = bMon.card;
			const bPrize = getPrizeValue(bCard);
			defenderSide.bench.splice(bIdx, 1);
			defenderSide.discard.push(bCard);
			while (bPrize > 0 && attackerSide.prizes.length > 0) {
				attackerSide.hand.push(attackerSide.prizes.shift()!);
				if (bPrize === 1) break;
				break;
			}
			if (bPrize === 2 && attackerSide.prizes.length > 0) {
				attackerSide.hand.push(attackerSide.prizes.shift()!);
			}
			pushLog(state, attackerSide.id, `💥 벤치의 '${bCard.name}' 스플래시 기절(KO)!`, 'ko');
		}
	}

	// 양측 승리 조건 동시 판정 (포켓몬 공식 동시 기절 규칙: 조건 달성 수 비교 → 벤치 생존 수 → 턴 주도자)
	const atkPrizeCleared = attackerSide.prizes.length === 0;
	const atkWipedOpp = !defenderSide.active && defenderSide.bench.length === 0;
	const defPrizeCleared = defenderSide.prizes.length === 0;
	const defWipedOpp = !attackerSide.active && attackerSide.bench.length === 0;

	const atkWinScore = (atkPrizeCleared ? 1 : 0) + (atkWipedOpp ? 1 : 0);
	const defWinScore = (defPrizeCleared ? 1 : 0) + (defWipedOpp ? 1 : 0);

	if (atkWinScore > 0 || defWinScore > 0) {
		let winnerSide: BattlePlayerState;
		if (atkWinScore > defWinScore) {
			winnerSide = attackerSide;
		} else if (defWinScore > atkWinScore) {
			winnerSide = defenderSide;
		} else if (attackerSide.bench.length !== defenderSide.bench.length) {
			winnerSide =
				attackerSide.bench.length > defenderSide.bench.length ? attackerSide : defenderSide;
		} else {
			winnerSide = attackerSide;
		}
		state.winner = winnerSide.id;
		if (atkWinScore > 0 && defWinScore > 0) {
			state.winReason = `양측 동시 기절 판정 ▶ ${winnerSide.name} 최종 승리!`;
		} else if (winnerSide.prizes.length === 0) {
			state.winReason = `${winnerSide.name}이(가) 프라이즈 ${state.initialPrizes}장을 모두 획득하여 승리했습니다!`;
		} else {
			state.winReason = `상대 필드에 남은 포켓몬이 없어 ${winnerSide.name}의 승리!`;
		}
		return null;
	}

	// 빈 배틀필드 벤치 승격 처리 (온라인 AI는 즉시 자동 승격, 유저는 선택 모달 활성화)
	for (const side of [defenderSide, attackerSide]) {
		if (!side.active && side.bench.length > 0 && state.mode === 'online-sim' && side.id === 'p2') {
			side.bench.sort(
				(a, b) =>
					b.attachedEnergies.length - a.attachedEnergies.length ||
					(b.card.hp ?? 0) - (a.card.hp ?? 0)
			);
			const nextMon = side.bench.shift()!;
			side.active = nextMon;
			pushLog(
				state,
				'p2',
				`${side.name}: 기절 후 벤치에서 '${nextMon.card.name}'을(를) 내보냈습니다!`
			);
		}
	}
	if (!defenderSide.active && defenderSide.bench.length > 0) {
		state.awaitingPromoteFor = defenderSide.id;
		return null;
	}
	if (!attackerSide.active && attackerSide.bench.length > 0) {
		state.awaitingPromoteFor = attackerSide.id;
		return null;
	}

	advanceTurnInternal(state);
	return null;
}

export function endTurnWithoutAttack(state: BattleMatchState): void {
	if (state.winner || state.awaitingPromoteFor) return;
	const current = getPlayer(state, state.activePlayer);
	pushLog(state, current.id, `${current.name}이(가) 차례를 마쳤습니다.`);
	advanceTurnInternal(state);
}

function advanceTurnInternal(state: BattleMatchState): void {
	const finishing = getPlayer(state, state.activePlayer);
	finishing.turnDamageBoost = 0;
	finishing.fireDamageBoost = 0;
	if (finishing.active?.status === 'paralyzed') {
		finishing.active.status = 'normal';
	}
	if (finishing.active) {
		finishing.active.evolvedThisTurn = false;
		finishing.active.nextAttackDebuff = 0;
	}
	finishing.bench.forEach((b) => {
		b.evolvedThisTurn = false;
		b.nextAttackDebuff = 0;
	});

	// 포켓몬 체크업 (독 / 화상 / 잠듦 판정)
	for (const side of [state.p1, state.p2]) {
		const mon = side.active;
		if (!mon || mon.status === 'normal') continue;
		if (mon.status === 'poisoned') {
			mon.damage += 10;
			pushLog(state, side.id, `☠️ 독 피해! '${mon.card.name}' HP -10`, 'rule');
		} else if (mon.status === 'burned') {
			mon.damage += 15;
			const cured = Math.random() >= 0.5;
			if (cured) mon.status = 'normal';
			pushLog(
				state,
				side.id,
				`🔥 화상 피해! '${mon.card.name}' HP -15${cured ? ' (🪙앞면: 화상 회복!)' : ''}`,
				'rule'
			);
		} else if (mon.status === 'asleep') {
			if (Math.random() >= 0.5) {
				mon.status = 'normal';
				pushLog(state, side.id, `🌅 '${mon.card.name}'이(가) 잠에서 깨어났습니다!`, 'rule');
			}
		}
		if (mon.damage >= (mon.card.hp ?? 100)) {
			const oppSide = getOpponent(state, side.id);
			const pVal = getPrizeValue(mon.card);
			side.discard.push(mon.card);
			side.active = null;
			for (let i = 0; i < pVal && oppSide.prizes.length > 0; i += 1) {
				oppSide.hand.push(oppSide.prizes.shift()!);
			}
			pushLog(state, oppSide.id, `💥 상태이상으로 '${mon.card.name}' 기절(KO)!`, 'ko');
			if (oppSide.prizes.length === 0 || side.bench.length === 0) {
				state.winner = oppSide.id;
				state.winReason = `${oppSide.name} 승리! (상태이상 기절 제압)`;
				return;
			}
			side.active = side.bench.shift()!;
		}
	}

	const nextId: PlayerId = state.activePlayer === 'p1' ? 'p2' : 'p1';
	state.activePlayer = nextId;
	state.turnNumber += 1;
	state.energyAttachedThisTurn = false;
	state.supporterUsedThisTurn = false;
	state.retreatedThisTurn = false;

	const nextPlayer = getPlayer(state, nextId);
	if (nextPlayer.active) {
		nextPlayer.active.tempShield = 0;
		nextPlayer.active.thornsDamage = 0;
	}
	nextPlayer.bench.forEach((b) => {
		b.tempShield = 0;
		b.thornsDamage = 0;
	});
	if (nextPlayer.deck.length === 0) {
		const opp = getOpponent(state, nextId);
		state.winner = opp.id;
		state.winReason = `${nextPlayer.name}의 덱이 0장(덱 아웃)이 되어 ${opp.name}의 승리!`;
		pushLog(state, 'system', state.winReason, 'ko');
		return;
	}

	const drawn = nextPlayer.deck.shift()!;
	nextPlayer.hand.push(drawn);
	pushLog(
		state,
		'system',
		`── Turn ${state.turnNumber}: ${nextPlayer.name}의 차례 (덱에서 1장 드로우, 남은 덱 ${nextPlayer.deck.length}장) ──`,
		'rule'
	);
}

export const BATTLE_DEMO_CARDS = {
	basic: MOLTRES_EX,
	evolution: CHARIZARD_EX,
	supporter: GIOVANNI,
	psychicMon: MEWTWO_EX,
	lightningMon: PIKACHU_EX
};

export interface OpponentPreAttackResult {
	attackIndex: number;
	playedCard?: {
		kind: 'basic-summon' | 'evolution' | 'energy-attach' | 'trainer-cutin';
		card: TcgCard;
		headline: string;
		subline: string;
		targetInstanceId?: string;
	};
}

/**
 * 상대 유저(P2)가 공격 직전까지 수행할 벤치 전개·진화·에너지·서포트 액션을 처리하고,
 * 이어서 발동할 최적 기술 인덱스(없으면 -1)를 반환합니다.
 */
export function prepareSimulatedOpponentActions(state: BattleMatchState): OpponentPreAttackResult {
	if (state.winner || state.activePlayer !== 'p2' || state.awaitingPromoteFor) {
		return { attackIndex: -1 };
	}
	const p2 = state.p2;
	let playedCard: OpponentPreAttackResult['playedCard'];

	for (const card of [...p2.hand]) {
		if (p2.bench.length >= 4) break;
		if (isBasicPokemon(card)) {
			if (!playBasicToBench(state, card.id)) {
				const newest = p2.bench[p2.bench.length - 1];
				playedCard = {
					kind: 'basic-summon',
					card,
					headline: `${card.name} 벤치 출전!`,
					subline: `${p2.name}의 기본 포켓몬 소환`,
					targetInstanceId: newest?.instanceId
				};
			}
		}
	}

	for (const card of [...p2.hand]) {
		if (!card.evolvesFrom) continue;
		const targets = [p2.active, ...p2.bench].filter((f): f is FieldPokemon => Boolean(f));
		const matchTarget = targets.find(
			(t) => t.card.name === card.evolvesFrom && t.playedTurn < state.turnNumber && !t.evolvedThisTurn
		);
		if (matchTarget && !evolveFieldPokemon(state, card.id, matchTarget.instanceId)) {
			playedCard = {
				kind: 'evolution',
				card,
				headline: `${card.evolvesFrom} ▶ ${card.name}!`,
				subline: '진화 성공 · 특수상태 완전 회복',
				targetInstanceId: matchTarget.instanceId
			};
		}
	}

	const energyCard = p2.hand.find((c) => c.supertype === 'Energy');
	if (energyCard && p2.active) {
		const maxNeed = Math.max(...(p2.active.card.attacks?.map((a) => a.cost.length) ?? [2]), 2);
		const target =
			p2.active.attachedEnergies.length < maxNeed || p2.bench.length === 0
				? p2.active
				: p2.bench[0];
		if (!attachEnergyFromHand(state, energyCard.id, target.instanceId)) {
			playedCard ??= {
				kind: 'energy-attach',
				card: energyCard,
				headline: `${target.card.name} 에너지 차징!`,
				subline: `${energyCard.name} 부착 완료`,
				targetInstanceId: target.instanceId
			};
		}
	}

	const healCard = p2.hand.find((c) => c.name === '민화');
	const boostCard = p2.hand.find((c) => c.name === '비주기');
	const chosenTrainer = healCard && p2.active && p2.active.damage >= 50 ? healCard : boostCard;
	if (chosenTrainer && !playSupporterCard(state, chosenTrainer.id)) {
		playedCard = {
			kind: 'trainer-cutin',
			card: chosenTrainer,
			headline: `서포트 [${chosenTrainer.name}] 발동!`,
			subline: chosenTrainer.trainerEffect ?? '트레이너즈 효과 적용',
			targetInstanceId: p2.active?.instanceId
		};
	}

	let bestIdx = -1;
	let bestDmg = -1;
	if (
		!(state.turnNumber === 1 && state.activePlayer === state.firstPlayer) &&
		p2.active &&
		p2.active.status !== 'paralyzed' &&
		p2.active.status !== 'asleep' &&
		p2.active.card.attacks?.length
	) {
		p2.active.card.attacks.forEach((atk, idx) => {
			if (canPayAttackCost(p2.active!.attachedEnergies, atk.cost)) {
				const est = state.p1.active
					? computeAttackDamage(p2.active!, state.p1.active, atk.damage, p2, atk.text, atk.cost.length, state.stadiumTheme).total
					: Number.parseInt(atk.damage.replace(/[^0-9]/g, ''), 10) || 20;
				if (est >= bestDmg) {
					bestDmg = est;
					bestIdx = idx;
				}
			}
		});
	}

	return { attackIndex: bestIdx, playedCard };
}

/**
 * 온라인 유저 대결 시뮬레이션 모드에서 P2(상대 유저)가 자기 차례에 실제 유저처럼
 * 벤치 전개 → 진화 → 에너지 부착 → 서포트 사용 → 공격까지 수행합니다.
 */
export function runSimulatedOpponentTurn(state: BattleMatchState): void {
	const { attackIndex } = prepareSimulatedOpponentActions(state);
	if (attackIndex >= 0) {
		const emotes = ['⚡ 번개 속공 간다!', '🔥 좋은 승부네요!', '😎 이 기술로 승부!'];
		state.p2.lastEmote = emotes[state.turnNumber % emotes.length];
		executeAttack(state, attackIndex);
		return;
	}
	endTurnWithoutAttack(state);
}
