import { resolveNaturalWeaknesses } from './ability-effects';
import { ensurePlayableBattleCard } from './attack-effects';
import { buildHoloProfile } from './holo-mapper';
import { getCanonicalRebalancedCard, LEAGUE_CONFIGS } from './leveling-system';
import { getBasicEnergyPool } from './pack-engine';
import {
	TACTICAL_FIELD_CARDS,
	TACTICAL_FLIP_MONSTERS,
	TACTICAL_TRAP_CARDS,
	wrapAsTacticalCard,
	type TacticalCard
} from './tactical-catalog';
import { TACTICAL_CP_CAPS, type TacticalArchetypeId } from './tactical-types';
import type { BattleLeagueId, TcgCard } from './types';

function makeSupportBasicMonster(spec: {
	id: string;
	num: string;
	name: string;
	hp: number;
	type: string;
	weakness: string | string[];
	attacks: NonNullable<TcgCard['attacks']>;
}): TacticalCard {
	const images = {
		small: `https://game.pokemontcgpocket.app/ko/tcgp/A1/${spec.num}/low.webp`,
		large: `https://game.pokemontcgpocket.app/ko/tcgp/A1/${spec.num}/high.webp`
	};
	return wrapAsTacticalCard({
		id: spec.id,
		setId: 'A1',
		setName: '최강의 유전자',
		cardSource: 'ko-pocket',
		detailsLoaded: true,
		name: spec.name,
		number: spec.num,
		supertype: 'Pokémon',
		subtypes: ['기본'],
		hp: spec.hp,
		types: [spec.type],
		rarity: '♦1',
		attacks: spec.attacks,
		weaknesses: resolveNaturalWeaknesses(spec.type, spec.weakness, spec.name),
		convertedRetreatCost: 1,
		images,
		holo: buildHoloProfile(
			{
				id: spec.id,
				name: spec.name,
				number: spec.num,
				rarity: '♦1',
				supertype: 'Pokémon',
				subtypes: ['기본'],
				images
			},
			'A1'
		)
	});
}

export interface TacticalArchetypeMeta {
	id: TacticalArchetypeId;
	name: string;
	badge: string;
	summary: string;
	aceTrapName: string;
}

export const TACTICAL_ARCHETYPES: TacticalArchetypeMeta[] = [
	{
		id: 'my-deck',
		name: '🎒 내 20장 스타터/바인더 덱',
		badge: '내 소장 20장',
		summary: '오박사 연구소 20장 스타터 팩(기본 포켓몬 + 노말 함정 4종) 또는 내 바인더 20장 덱으로 직접 출전',
		aceTrapName: '🛡️ 기본 노말 함정 4종'
	},
	{
		id: 'psychic-flip',
		name: '🔮 초능력 매복 & 성스러운 거울',
		badge: '심리전·컨트롤',
		summary: '고오스·윤겔라·메타몽 뒷면 플립과 울트라 함정 [성스러운 거울의 방어막]으로 역전하는 덱',
		aceTrapName: '👑 성스러운 거울의 방어막'
	},
	{
		id: 'fire-blitz',
		name: '🔥 화산 블리츠 & 태풍 폭풍',
		badge: '속공·함정철거',
		summary: '마그마 화산 필드 버프와 [태풍의 깃털 폭풍]으로 상대 후열 함정을 싹 쓸어버리는 돌파 덱',
		aceTrapName: '👑 태풍의 깃털 폭풍'
	},
	{
		id: 'lightning-sweep',
		name: '⚡ 썬더 스윕 & 천벌 낙뢰',
		badge: '광역·즉사제압',
		summary: '찌리리공·붐볼 감전 플립과 프리체인 울트라 함정 [심판의 천벌 낙뢰]로 에이스를 저격하는 덱',
		aceTrapName: '👑 심판의 천벌 낙뢰'
	}
];

function byId(list: TacticalCard[], id: string): TacticalCard {
	const found = list.find((c) => c.id === id);
	if (!found) throw new Error(`Missing tactical card: ${id}`);
	return found;
}

function pickEnergy(type: string): TacticalCard {
	const pool = getBasicEnergyPool();
	const found = pool.find((e) => e.types.includes(type)) ?? pool[0];
	return wrapAsTacticalCard(found);
}

/**
 * 20장 공식 아레나 및 CP 샐러리캡(45 CP)에 맞춘 전술 덱 생성
 * - 에이스 울트라 함정 1장 제한 준수
 */
export function buildTacticalArchetypeDeck(
	archetype: TacticalArchetypeId,
	leagueId: BattleLeagueId = 'rookie20'
): { cards: TacticalCard[]; totalCp: number; cpCap: number; deckName: string } {
	const deckSize = LEAGUE_CONFIGS[leagueId].deckSize;
	const { cpCap } = TACTICAL_CP_CAPS[leagueId];
	const meta = TACTICAL_ARCHETYPES.find((a) => a.id === archetype) ?? TACTICAL_ARCHETYPES[0];

	let core: TacticalCard[] = [];
	let primaryEnergy: TacticalCard;

	if (archetype === 'psychic-flip') {
		primaryEnergy = pickEnergy('Psychic');
		const gastly = byId(TACTICAL_FLIP_MONSTERS, 'flip-gastly');
		const kadabra = byId(TACTICAL_FLIP_MONSTERS, 'flip-kadabra');
		const abra = makeSupportBasicMonster({
			id: 'A1-115',
			num: '115',
			name: '캐이시',
			hp: 60,
			type: 'Psychic',
			weakness: 'Darkness',
			attacks: [
				{
					name: '순간염동',
					cost: ['Psychic'],
					convertedEnergyCost: 1,
					damage: '20',
					text: '내 덱에서 카드를 1장 뽑는다.'
				}
			]
		});
		const drowzee = makeSupportBasicMonster({
			id: 'A1-124',
			num: '124',
			name: '슬리프',
			hp: 70,
			type: 'Psychic',
			weakness: 'Darkness',
			attacks: [
				{
					name: '최면파동',
					cost: ['Psychic'],
					convertedEnergyCost: 1,
					damage: '20',
					text: '상대 포켓몬의 다음 턴 기술 피해를 -10 감소시킨다.'
				},
				{ name: '사이코빔', cost: ['Psychic', 'Colorless'], convertedEnergyCost: 2, damage: '40' }
			]
		});
		const ultraMirror = byId(TACTICAL_TRAP_CARDS, 'trap-ultra-mirror-force');
		const normVeil = byId(TACTICAL_TRAP_CARDS, 'trap-veil-shield');
		const fieldAstral = byId(TACTICAL_FIELD_CARDS, 'field-astral-zone');

		// CP: 20 + 5 + 3 + 5 + 4 + (2×4) = 45 CP (몬스터 6장 + 전술 3장 + 초 에너지 11장 = 20장)
		core = [ultraMirror, fieldAstral, normVeil, kadabra, gastly, abra, abra, drowzee, drowzee];
	} else if (archetype === 'fire-blitz') {
		primaryEnergy = pickEnergy('Fire');
		const vulpix = byId(TACTICAL_FLIP_MONSTERS, 'flip-vulpix');
		const charmander = wrapAsTacticalCard(getCanonicalRebalancedCard('A1-033')!);
		const growlithe = wrapAsTacticalCard(getCanonicalRebalancedCard('A1-039')!);
		const ultraStorm = byId(TACTICAL_TRAP_CARDS, 'trap-ultra-feather-storm');
		const normSpike = byId(TACTICAL_TRAP_CARDS, 'trap-spike-snare');
		const normVeil = byId(TACTICAL_TRAP_CARDS, 'trap-veil-shield');
		const fieldVolcano = byId(TACTICAL_FIELD_CARDS, 'field-volcano-zone');

		// CP: 18 + 5 + 3 + 3 + (4×2) + (2×4) = 45 CP (몬스터 6장 + 전술 4장 + 불꽃 에너지 10장 = 20장)
		core = [
			ultraStorm,
			fieldVolcano,
			normSpike,
			normVeil,
			vulpix,
			vulpix,
			charmander,
			charmander,
			growlithe,
			growlithe
		];
	} else {
		primaryEnergy = pickEnergy('Lightning');
		const voltorb = byId(TACTICAL_FLIP_MONSTERS, 'flip-voltorb');
		const electrode = byId(TACTICAL_FLIP_MONSTERS, 'flip-electrode');
		const meowth = byId(TACTICAL_FLIP_MONSTERS, 'flip-meowth');
		const pikachu = makeSupportBasicMonster({
			id: 'A1-094',
			num: '094',
			name: '피카츄',
			hp: 60,
			type: 'Lightning',
			weakness: 'Fighting',
			attacks: [
				{
					name: '스파크체인',
					cost: ['Lightning'],
					convertedEnergyCost: 1,
					damage: '20',
					text: '상대 전열 포켓몬 1마리에게도 10 스플래시 피해를 준다.'
				},
				{ name: '일렉트릭대시', cost: ['Lightning', 'Colorless'], convertedEnergyCost: 2, damage: '40' }
			]
		});
		const ultraBolt = byId(TACTICAL_TRAP_CARDS, 'trap-ultra-judgment-bolt');
		const normCapsule = byId(TACTICAL_TRAP_CARDS, 'trap-emergency-capsule');
		const fieldCyber = byId(TACTICAL_FIELD_CARDS, 'field-cyber-zone');

		// CP: 20 + 5 + 4 + 5 + 4 + 3 + (2×2) = 45 CP (몬스터 5장 + 전술 3장 + 번개 에너지 12장 = 20장)
		core = [ultraBolt, fieldCyber, normCapsule, electrode, voltorb, meowth, pikachu, pikachu];
	}

	const totalCp = core.reduce((sum, c) => sum + c.tactical.cpCost, 0);
	const energyCount = Math.max(4, deckSize - core.length);
	const all = [...core, ...Array(energyCount).fill(primaryEnergy)].slice(0, deckSize);

	return {
		cards: all.map((c, idx) => ({ ...c, id: `${c.id}#t${idx}` })),
		totalCp,
		cpCap,
		deckName: meta.name
	};
}

export function buildCustomTacticalDeck(
	rawCards: TcgCard[],
	deckName: string,
	leagueId: BattleLeagueId = 'rookie20'
): { cards: TacticalCard[]; totalCp: number; cpCap: number; deckName: string } {
	const { cpCap } = TACTICAL_CP_CAPS[leagueId];
	const wrapped = rawCards.map((c, idx) => {
		const playable = ensurePlayableBattleCard(c);
		const tc = wrapAsTacticalCard(playable);
		return { ...tc, id: `${tc.id}#ct${idx}` };
	});
	const totalCp = wrapped.reduce((sum, c) => sum + c.tactical.cpCost, 0);
	return { cards: wrapped, totalCp, cpCap, deckName };
}
