/**
 * 확장팩 "최강의 유전자"(A1) 전체 286장. 서버 없이 게임에 들어 있다.
 *
 * - 카드 정보: TCGdex 공개 데이터(MIT)의 한국어판. scripts/import-tcgdex-set.ts로 만든 JSON
 * - 카드 그림: TCGdex가 앱용으로 공개한 이미지 주소를 그대로 사용
 * - 스타터 덱 등 게임에서 능력치를 조정한 카드는 조정된 값을 그대로 사용
 */
import rawCards from '#lib/data/sets/A1.json';
import { buildHoloProfile } from './holo-mapper';
import { getCanonicalRebalancedCard } from './leveling-system';
import type { TcgCard } from './types';

const SET_ID = 'A1';
const SET_NAME = '최강의 유전자';
const IMAGE_BASE = 'https://assets.tcgdex.net/ko/tcgp/A1';

interface RawCard {
	num: string;
	name: string;
	englishName: string;
	artist?: string;
	rarity: string;
	boosters?: string[];
	hp?: number;
	types?: string[];
	stage?: string;
	evolvesFrom?: string;
	ex?: boolean;
	abilities?: { name: string; text: string }[];
	attacks?: { name: string; cost: string[]; damage: string; text?: string }[];
	weakness?: string;
	retreat?: number;
	flavor?: string;
	trainer?: string;
	effect?: string;
}

function buildCard(raw: RawCard): TcgCard {
	const id = `${SET_ID}-${raw.num}`;
	// 팩에서 나오지 않는 카드(비밀 미션 보상 뮤)는 빈 목록
	const boosterIds = (raw.boosters ?? []).map((b) => `boo_${SET_ID}-${b}`);
	const tuned = getCanonicalRebalancedCard(id);
	if (tuned) return { ...tuned, boosterIds };

	const isTrainer = Boolean(raw.trainer);
	const supertype: TcgCard['supertype'] = isTrainer ? 'Trainer' : 'Pokémon';
	const subtypes = isTrainer ? [raw.trainer!] : [raw.stage!, ...(raw.ex ? ['ex'] : [])];
	const images = {
		small: `${IMAGE_BASE}/${raw.num}/low.webp`,
		large: `${IMAGE_BASE}/${raw.num}/high.webp`
	};
	return {
		id,
		setId: SET_ID,
		setName: SET_NAME,
		name: raw.name,
		englishName: raw.englishName,
		cardSource: 'ko-pocket',
		detailsLoaded: true,
		number: raw.num,
		supertype,
		subtypes,
		hp: raw.hp,
		types: raw.types ?? [],
		evolvesFrom: raw.evolvesFrom,
		trainerEffect: raw.effect,
		abilities: raw.abilities?.map((a) => ({ ...a, type: '특성' })),
		attacks: (raw.attacks ?? []).map((a) => ({ ...a, convertedEnergyCost: a.cost.length })),
		rules: isTrainer
			? [
					raw.trainer === '아이템'
						? '아이템은 자신의 차례에 몇 장이라도 사용할 수 있다.'
						: '서포트는 자신의 차례에 1장만 사용할 수 있다.'
				]
			: raw.ex
				? ['포켓몬 ex가 기절한 경우 상대는 2포인트를 가져간다.']
				: undefined,
		weaknesses: raw.weakness ? [{ type: raw.weakness, value: '+20' }] : [],
		resistances: [],
		convertedRetreatCost: raw.retreat,
		rarity: raw.rarity,
		artist: raw.artist,
		flavorText: raw.flavor,
		images,
		holo: buildHoloProfile(
			{ id, name: raw.name, supertype, subtypes, number: raw.num, rarity: raw.rarity, images },
			SET_ID
		),
		boosterIds
	};
}

export const GENETIC_APEX_CARDS: TcgCard[] = (rawCards as RawCard[]).map(buildCard);
