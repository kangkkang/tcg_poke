/** 아레나 위쪽 "연출 즉시 시연" 버튼이 쓰는 카드 */
import { loadEmbeddedSetCards } from './embedded-sets';
import { CARD_POKE_BALL, CARD_POTION, CARD_PROF_RESEARCH } from './leveling-system';
import { resolveNaturalWeaknesses } from './ability-effects';
import { buildHoloProfile } from './holo-mapper';
import type { TcgCard } from './types';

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

export const BATTLE_DEMO_CARDS = {
	basic: MOLTRES_EX,
	evolution: CHARIZARD_EX
};

/** 시연에서 보여 줄 서포트와 아이템 */
export async function loadDemoTrainer(name: string): Promise<TcgCard | undefined> {
	const shared = [CARD_PROF_RESEARCH, CARD_POKE_BALL, CARD_POTION].find((c) => c.name === name);
	return shared ?? (await loadEmbeddedSetCards('A1'))?.find((c) => c.name === name);
}
