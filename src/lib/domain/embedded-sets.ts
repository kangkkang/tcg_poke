/**
 * 서버 없이 게임에 들어 있는 한국어 확장팩 6개 (1,025장).
 *
 * - 카드 정보: TCGdex 공개 데이터(MIT)의 한국어판. scripts/import-tcgdex-set.ts로 만든 JSON
 * - 카드 그림: static/card-images/tcgdex 폴더 우선, 없으면 TCGdex 공개 주소 (card-image.ts)
 * - TCGdex에 한국어 글이 없는 확장팩(A3a 이후)은 넣지 않았다
 * - 스타터 덱 등 게임에서 능력치를 조정한 카드는 조정된 값을 그대로 사용
 */
import { buildHoloProfile } from './holo-mapper';
import { getCanonicalRebalancedCard } from './leveling-system';
import type { TcgCard, TcgSet } from './types';

const IMAGE_BASE = 'https://assets.tcgdex.net/ko/tcgp';
const SERIES = 'A 시리즈 (포켓 오리지널)';

function setInfo(id: string, name: string, printedTotal: number, total: number, releaseDate: string): TcgSet {
	return {
		id, name, source: 'ko-pocket', series: SERIES, printedTotal, total, releaseDate,
		images: { symbol: '', logo: '' }
	};
}

export const EMBEDDED_SETS: TcgSet[] = [
	setInfo('A1', '최강의 유전자', 226, 286, '2024/10/30'),
	setInfo('A1a', '환상이 있는 섬', 68, 86, '2024/12/17'),
	setInfo('A2', '시공의 격투', 140, 207, '2025/01/30'),
	setInfo('A2a', '초극의 빛', 75, 96, '2025/02/28'),
	setInfo('A2b', '샤이닝 하이', 72, 111, '2025/03/27'),
	setInfo('A3', '쌍천의 수호자', 155, 239, '2025/04/30')
];

// 카드 데이터는 확장팩을 처음 열 때만 불러온다
const LOADERS: Record<string, () => Promise<{ default: unknown }>> = {
	A1: () => import('#lib/data/sets/A1.json'),
	A1a: () => import('#lib/data/sets/A1a.json'),
	A2: () => import('#lib/data/sets/A2.json'),
	A2a: () => import('#lib/data/sets/A2a.json'),
	A2b: () => import('#lib/data/sets/A2b.json'),
	A3: () => import('#lib/data/sets/A3.json')
};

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

const TRAINER_RULES: Record<string, string> = {
	아이템: '아이템은 자신의 차례에 몇 장이라도 사용할 수 있다.',
	서포트: '서포트는 자신의 차례에 1장만 사용할 수 있다.',
	'포켓몬의 도구': '포켓몬의 도구는 포켓몬 1마리에게 1장만 붙일 수 있다.'
};

function buildCard(raw: RawCard, set: TcgSet, hasVariants: boolean): TcgCard {
	const id = `${set.id}-${raw.num}`;
	// 팩이 여러 종류인 확장팩만 팩별로 나눈다. 팩에서 나오지 않는 카드(비밀 미션 보상 뮤)는 빈 목록
	const boosterIds = hasVariants ? (raw.boosters ?? []).map((b) => `boo_${set.id}-${b}`) : undefined;
	const tuned = getCanonicalRebalancedCard(id);
	if (tuned) return { ...tuned, boosterIds };

	const isTrainer = Boolean(raw.trainer);
	const supertype: TcgCard['supertype'] = isTrainer ? 'Trainer' : 'Pokémon';
	const subtypes = isTrainer ? [raw.trainer!] : [raw.stage!, ...(raw.ex ? ['ex'] : [])];
	const image = `${IMAGE_BASE}/${set.id}/${raw.num}/high.webp`;
	const images = { small: image, large: image };
	return {
		id,
		setId: set.id,
		setName: set.name,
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
			? [TRAINER_RULES[raw.trainer!]]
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
			set.id
		),
		boosterIds
	};
}

/** 게임에 들어 있는 확장팩의 카드. 들어 있지 않으면 null */
export async function loadEmbeddedSetCards(setId: string): Promise<TcgCard[] | null> {
	const set = EMBEDDED_SETS.find((s) => s.id === setId);
	if (!set) return null;
	const raws = (await LOADERS[setId]()).default as RawCard[];
	const hasVariants = raws.some((raw) => raw.boosters?.length);
	return raws.map((raw) => buildCard(raw, set, hasVariants));
}
