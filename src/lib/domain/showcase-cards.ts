/**
 * 시연용 고등급 카드 41장 (홍련 블레이즈 73~103번 + 다른 세트 왕관 10장).
 * 카드 사이트에 연결되지 않을 때 팩 개봉과 도감에서 쓴다.
 * 데이터는 카드 그림에 적힌 내용을 옮긴 것이라 효과 문구는 짧게 줄인 곳이 있다.
 * 그림은 static/card-images 에 들어 있다.
 */
import { buildHoloProfile } from './holo-mapper';
import { getStarterDeckPackages } from './leveling-system';
import type { CardAbility, CardAttack, TcgCard, TcgSet } from './types';

const KO_IMG = 'https://game.pokemontcgpocket.app/ko/tcgp';

const SET_NAMES: Record<string, string> = {
	B1a: '홍련 블레이즈',
	A4: '하늘과 바다의 인도',
	A3: '쌍천의 수호자',
	A2a: '초극의 빛',
	B4b: '하이클래스팩 MEGA',
	C1: '듀얼 퓨전',
	C2: '은빛 바다의 전설'
};

type T = 'Grass' | 'Fire' | 'Water' | 'Lightning' | 'Psychic' | 'Fighting' | 'Darkness' | 'Metal' | 'Dragon' | 'Colorless';
const G: T = 'Grass', R: T = 'Fire', W: T = 'Water', L: T = 'Lightning', P: T = 'Psychic';
const F: T = 'Fighting', D: T = 'Darkness', M: T = 'Metal', N: T = 'Dragon', C: T = 'Colorless';

const atk = (name: string, cost: T[], damage: string, text?: string): CardAttack => ({
	name,
	cost,
	convertedEnergyCost: cost.length,
	damage,
	...(text ? { text } : {})
});
const ability = (name: string, text: string): CardAbility => ({ name, type: '특성', text });

interface Spec {
	id: string;
	name: string;
	rarity: string;
	type?: T;
	stage?: '기본' | '1진화' | '2진화';
	from?: string;
	hp?: number;
	weak?: T;
	retreat?: number;
	attacks?: CardAttack[];
	abilities?: CardAbility[];
	trainer?: '서포트' | '아이템';
	effect?: string;
}

const MEGA_RULE = '메가진화 ex가 기절한 경우 상대는 3포인트를 가져간다.';
const EX_RULE = '포켓몬 ex가 기절한 경우 상대는 2포인트를 가져간다.';

const SPECS: Spec[] = [
	{ id: 'B1a-073', name: '제르네아스', rarity: '★1', type: P, stage: '기본', hp: 120, weak: M, retreat: 2,
		attacks: [atk('지오버스트', [P, P, C], '120-', '이 포켓몬이 받고 있는 데미지만큼 이 기술의 데미지를 작게 한다.')] },
	{ id: 'B1a-074', name: '깨봉이', rarity: '★1', type: D, stage: '기본', hp: 70, weak: F, retreat: 1,
		attacks: [atk('침', [D, C], '30')] },
	{ id: 'B1a-075', name: '이어롤', rarity: '★1', type: C, stage: '기본', hp: 60, weak: F, retreat: 1,
		attacks: [atk('두번차기', [C], '20×', '동전을 2번 던져서 앞면이 나온 수 × 20데미지를 준다.')] },
	{ id: 'B1a-076', name: '메가이상해꽃 ex', rarity: '★2', type: G, stage: '2진화', from: '이상해풀', hp: 240, weak: R, retreat: 4,
		attacks: [atk('크라이시스 블룸', [G, G, C, C], '120', '상대의 배틀 포켓몬을 독과 잠듦으로 만든다.')] },
	{ id: 'B1a-077', name: '메가리자몽Y ex', rarity: '★2', type: R, stage: '2진화', from: '리자드', hp: 220, weak: W, retreat: 2,
		attacks: [atk('그렌다이브', [R, R, R, C], '250', '이 포켓몬에게도 50데미지를 준다.')] },
	{ id: 'B1a-078', name: '메가거북왕 ex', rarity: '★2', type: W, stage: '2진화', from: '어니부기', hp: 230, weak: L, retreat: 3,
		attacks: [atk('트리플봄바드', [W, W, C], '130', '물에너지 3개가 추가로 붙어 있다면 상대의 벤치 포켓몬 2마리에게도 각각 50데미지를 준다.')] },
	{ id: 'B1a-079', name: '메가이어롭 ex', rarity: '★2', type: F, stage: '1진화', from: '이어롤', hp: 190, weak: P, retreat: 1,
		attacks: [atk('래피드스매셔', [F, F], '90×', '동전을 2번 던져서 앞면이 나온 수 × 90데미지를 준다. 상대의 배틀 포켓몬을 혼란으로 만든다.')] },
	{ id: 'B1a-080', name: '메가강철톤 ex', rarity: '★2', type: M, stage: '1진화', from: '롱스톤', hp: 220, weak: R, retreat: 4,
		attacks: [atk('애더먼트롤링', [M, M, C, C], '120', '상대의 다음 차례에 이 포켓몬이 받는 기술의 데미지를 -20하고 약점도 모두 없앤다.')] },
	{ id: 'B1a-081', name: '시트론', rarity: '★2', trainer: '서포트',
		effect: '자신의 덱에서 「레어코일」, 「일레도리자드」 등 시트론과 관련된 카드를 랜덤으로 2장 패로 가져온다.' },
	{ id: 'B1a-082', name: '세레나', rarity: '★2', trainer: '서포트',
		effect: '자신의 덱에서 「메가진화 ex」를 랜덤으로 1장 패로 가져온다.' },
	{ id: 'B1a-083', name: '메가이상해꽃 ex', rarity: '★2', type: G, stage: '2진화', from: '이상해풀', hp: 240, weak: R, retreat: 4,
		attacks: [atk('크라이시스 블룸', [G, G, C, C], '120', '상대의 배틀 포켓몬을 독과 잠듦으로 만든다.')] },
	{ id: 'B1a-084', name: '메가거북왕 ex', rarity: '★2', type: W, stage: '2진화', from: '어니부기', hp: 230, weak: L, retreat: 3,
		attacks: [atk('트리플봄바드', [W, W, C], '130', '물에너지 3개가 추가로 붙어 있다면 상대의 벤치 포켓몬 2마리에게도 각각 50데미지를 준다.')] },
	{ id: 'B1a-085', name: '메가이어롭 ex', rarity: '★2', type: F, stage: '1진화', from: '이어롤', hp: 190, weak: P, retreat: 1,
		attacks: [atk('래피드스매셔', [F, F], '90×', '동전을 2번 던져서 앞면이 나온 수 × 90데미지를 준다. 상대의 배틀 포켓몬을 혼란으로 만든다.')] },
	{ id: 'B1a-086', name: '메가강철톤 ex', rarity: '★2', type: M, stage: '1진화', from: '롱스톤', hp: 220, weak: R, retreat: 4,
		attacks: [atk('애더먼트롤링', [M, M, C, C], '120', '상대의 다음 차례에 이 포켓몬이 받는 기술의 데미지를 -20하고 약점도 모두 없앤다.')] },
	{ id: 'B1a-087', name: '메가리자몽Y ex', rarity: '★3', type: R, stage: '2진화', from: '리자드', hp: 220, weak: W, retreat: 2,
		attacks: [atk('그렌다이브', [R, R, R, C], '250', '이 포켓몬에게도 50데미지를 준다.')] },
	{ id: 'B1a-088', name: '뚜벅쵸', rarity: '색이 다른1', type: G, stage: '기본', hp: 50, weak: R, retreat: 1,
		attacks: [atk('독가루', [G], '10', '상대의 배틀 포켓몬을 독으로 만든다.')] },
	{ id: 'B1a-089', name: '냄새꼬', rarity: '색이 다른1', type: G, stage: '1진화', from: '뚜벅쵸', hp: 80, weak: R, retreat: 1,
		attacks: [atk('리프스텝', [G, G], '40')] },
	{ id: 'B1a-090', name: '라플레시아', rarity: '색이 다른1', type: G, stage: '2진화', from: '냄새꼬', hp: 140, weak: R, retreat: 3,
		attacks: [atk('아로마슬립', [G, G, C], '80', '상대의 배틀 포켓몬을 잠듦으로 만든다.')] },
	{ id: 'B1a-091', name: '리자몽', rarity: '색이 다른1', type: R, stage: '2진화', from: '리자드', hp: 150, weak: W, retreat: 3,
		attacks: [atk('맹화의돌진', [R, R, R, C], '150', '이 포켓몬에게도 30데미지를 준다.')] },
	{ id: 'B1a-092', name: '셀러', rarity: '색이 다른1', type: W, stage: '기본', hp: 70, weak: L, retreat: 1,
		attacks: [atk('몸통박치기', [W], '10')] },
	{ id: 'B1a-093', name: '파르셀', rarity: '색이 다른1', type: W, stage: '1진화', from: '셀러', hp: 110, weak: L, retreat: 3,
		attacks: [atk('가드프레스', [W, W], '50', '상대의 다음 차례에 이 포켓몬이 받는 기술의 데미지를 -20한다.')] },
	{ id: 'B1a-094', name: '모래두지', rarity: '색이 다른1', type: F, stage: '기본', hp: 60, weak: G, retreat: 1,
		attacks: [atk('모래보라', [F], '20')] },
	{ id: 'B1a-095', name: '고지', rarity: '색이 다른1', type: F, stage: '1진화', from: '모래두지', hp: 90, weak: G, retreat: 1,
		attacks: [atk('풀베기', [F], '50')] },
	{ id: 'B1a-096', name: '타입:널', rarity: '색이 다른1', type: C, stage: '기본', hp: 80, weak: F, retreat: 2,
		attacks: [atk('퀵어택', [C], '20+', '동전을 1번 던져서 앞면이 나오면 20데미지를 추가한다.')] },
	{ id: 'B1a-097', name: '실버디', rarity: '색이 다른1', type: C, stage: '1진화', from: '타입:널', hp: 110, weak: F, retreat: 1,
		attacks: [atk('버디브레이브', [C, C], '50+', '이 차례에 패에서 서포트를 꺼내서 사용했다면 50데미지를 추가한다.')] },
	{ id: 'B1a-098', name: '매시붕 ex', rarity: '색이 다른2', type: G, stage: '기본', hp: 140, weak: R, retreat: 2,
		attacks: [atk('펀치', [C, C], '30'), atk('빅비트', [G, G, C], '120', '자신의 다음 차례에 이 포켓몬은 「빅비트」를 사용할 수 없다.')] },
	{ id: 'B1a-099', name: '루나아라 ex', rarity: '색이 다른2', type: P, stage: '2진화', from: '코스모움', hp: 180, weak: D, retreat: 1,
		abilities: [ability('사이코커넥트', '자신의 차례에 1번 사용할 수 있다. 자신의 벤치의 초 포켓몬 1마리로부터 초에너지를 모두 배틀 포켓몬에게 바꿔 붙인다.')],
		attacks: [atk('루나블라스트', [P, C, C], '100')] },
	{ id: 'B1a-100', name: '악식킹 ex', rarity: '색이 다른2', type: D, stage: '기본', hp: 170, weak: G, retreat: 4,
		attacks: [atk('그라인드코어', [C, C], '30', '뒷면이 나올 때까지 동전을 던져서 앞면이 나온 수만큼 상대의 배틀 포켓몬에서 에너지를 랜덤으로 트래쉬한다.'), atk('타이런트홀', [D, D, D, C], '120')] },
	{ id: 'B1a-101', name: '솔가레오 ex', rarity: '색이 다른2', type: M, stage: '2진화', from: '코스모움', hp: 180, weak: R, retreat: 2,
		abilities: [ability('라이징 로드', '이 포켓몬이 벤치에 있다면 자신의 차례에 1번 사용할 수 있다. 이 포켓몬을 배틀 포켓몬과 교체한다.')],
		attacks: [atk('솔브레이크', [M, M], '120', '이 포켓몬에게도 10데미지를 준다.')] },
	{ id: 'B1a-102', name: '킬가르도', rarity: '왕관', type: M, stage: '2진화', from: '쌍검킬', hp: 140, weak: R, retreat: 2,
		abilities: [ability('커스메탈', '이 포켓몬이 있는 한, 자신의 강철·악 포켓몬이 사용하는 기술이 상대의 배틀 포켓몬에게 주는 데미지를 +30한다.')],
		attacks: [atk('슬라이스 블레이드', [M, C, C], '70')] },
	{ id: 'B1a-103', name: '조숙엑기스', rarity: '왕관', trainer: '아이템',
		effect: '자신의 필드의 포켓몬 1마리를 골라, 그 포켓몬에서 진화하는 포켓몬을 덱에서 랜덤으로 1장 올려 진화시킨다. (첫 번째 차례와 이번 차례에 내보낸 포켓몬에게는 사용할 수 없다.)' },
	{ id: 'A4-240', name: '칠색조 ex', rarity: '왕관', type: R, stage: '기본', hp: 150, weak: L, retreat: 2,
		attacks: [atk('피닉스터보', [C, C, C], '80', '자신의 에너지존에서 에너지를 1개씩 내보내 벤치의 기본 포켓몬에게 원하는 대로 붙인다.')] },
	{ id: 'A4-241', name: '루기아 ex', rarity: '왕관', type: C, stage: '기본', hp: 150, weak: L, retreat: 2,
		attacks: [atk('엘리멘탈 블라스트', [R, W, L], '180', '이 포켓몬에서 불꽃, 물, 번개에너지를 1개씩 트래쉬한다.')] },
	{ id: 'A3-238', name: '루나아라 ex', rarity: '왕관', type: P, stage: '2진화', from: '코스모움', hp: 180, weak: D, retreat: 1,
		abilities: [ability('사이코커넥트', '자신의 차례에 1번 사용할 수 있다. 자신의 벤치의 초 포켓몬 1마리로부터 초에너지를 모두 배틀 포켓몬에게 바꿔 붙인다.')],
		attacks: [atk('루나블라스트', [P, C, C], '100')] },
	{ id: 'A3-239', name: '솔가레오 ex', rarity: '왕관', type: M, stage: '2진화', from: '코스모움', hp: 180, weak: R, retreat: 2,
		abilities: [ability('라이징 로드', '이 포켓몬이 벤치에 있다면 자신의 차례에 1번 사용할 수 있다. 이 포켓몬을 배틀 포켓몬과 교체한다.')],
		attacks: [atk('솔브레이크', [M, M], '120', '이 포켓몬에게도 10데미지를 준다.')] },
	{ id: 'A2a-096', name: '아르세우스 ex', rarity: '왕관', type: C, stage: '기본', hp: 140, weak: F, retreat: 2,
		abilities: [ability('신화의 반짝임', '이 포켓몬은 특수 상태가 되지 않는다.')],
		attacks: [atk('얼티메이트 포스', [C, C, C], '70+', '자신의 벤치 포켓몬의 수 × 20데미지를 추가한다.')] },
	{ id: 'B4b-428', name: '미라이돈 ex', rarity: '왕관', type: L, stage: '기본', hp: 140, weak: F, retreat: 2,
		abilities: [ability('전설의 진격', '자신의 차례에 이 카드를 패에서 벤치로 내보냈을 때 1번 사용할 수 있다. 이 포켓몬을 배틀 포켓몬과 교체하고, 자신의 필드의 에너지를 모두 이 포켓몬에게 바꿔 붙인다.')],
		attacks: [atk('하드론레이', [C, C, C], '20+', '이 포켓몬의 번개에너지의 개수 × 20데미지를 추가한다.')] },
	{ id: 'B4b-429', name: '코라이돈 ex', rarity: '왕관', type: F, stage: '기본', hp: 150, weak: P, retreat: 2,
		abilities: [ability('전설의 진격', '자신의 차례에 이 카드를 패에서 벤치로 내보냈을 때 1번 사용할 수 있다. 이 포켓몬을 배틀 포켓몬과 교체하고, 자신의 필드의 에너지를 모두 이 포켓몬에게 바꿔 붙인다.')],
		attacks: [atk('천지분쇄', [F, F, F], '110', '자신의 덱을 위에서부터 1장 트래쉬한다.')] },
	{ id: 'C1-217', name: '기라티나 ex', rarity: '왕관', type: N, stage: '기본', hp: 150, retreat: 2,
		attacks: [atk('베어가르기', [C, C], '50'), atk('드래곤임팩트', [G, P, C], '140', '이 포켓몬에서 에너지를 랜덤으로 2개 트래쉬한다.')] },
	{ id: 'C1-215', name: '뜨아거 ex', rarity: '왕관', type: R, stage: '기본', hp: 130, weak: W, retreat: 2,
		attacks: [atk('물기', [R], '30'), atk('분통파이어', [R, C], '50+', '이 포켓몬이 데미지를 받고 있다면 70데미지를 추가한다.')] },
	{ id: 'C2-131', name: '팽도리 ex', rarity: '왕관', type: W, stage: '기본', hp: 120, weak: L, retreat: 1,
		attacks: [atk('장난꾸러기 버블', [W], '40', '자신의 에너지존에서 물에너지를 1개 내보내 벤치 포켓몬에게 붙인다.')] }
];

function buildCard(spec: Spec): TcgCard {
	const [setId, num] = [spec.id.slice(0, spec.id.lastIndexOf('-')), spec.id.slice(spec.id.lastIndexOf('-') + 1)];
	const images = { small: `${KO_IMG}/${setId}/${num}/low.webp`, large: `${KO_IMG}/${setId}/${num}/high.webp` };
	const isTrainer = Boolean(spec.trainer);
	const isMega = spec.name.startsWith('메가');
	const isEx = /\sex$/.test(spec.name);
	const subtypes = isTrainer
		? [spec.trainer!]
		: [spec.stage ?? '기본', ...(isEx ? ['ex'] : []), ...(isMega ? ['Mega'] : [])];
	const supertype: TcgCard['supertype'] = isTrainer ? 'Trainer' : 'Pokémon';
	return {
		id: spec.id,
		setId,
		setName: SET_NAMES[setId] ?? setId,
		name: spec.name,
		cardSource: 'ko-pocket',
		detailsLoaded: true,
		number: num,
		supertype,
		subtypes,
		hp: spec.hp,
		types: spec.type ? [spec.type] : [],
		evolvesFrom: spec.from,
		trainerEffect: spec.effect,
		abilities: spec.abilities,
		attacks: spec.attacks ?? [],
		rules: isTrainer
			? [spec.trainer === '아이템' ? '아이템은 자신의 차례에 몇 장이라도 사용할 수 있다.' : '서포트는 자신의 차례에 1장만 사용할 수 있다.']
			: isMega ? [MEGA_RULE] : isEx ? [EX_RULE] : undefined,
		weaknesses: spec.weak ? [{ type: spec.weak, value: '+20' }] : [],
		resistances: [],
		convertedRetreatCost: spec.retreat,
		rarity: spec.rarity,
		images,
		holo: buildHoloProfile(
			{ id: spec.id, name: spec.name, supertype, subtypes, number: num, rarity: spec.rarity, images },
			setId
		)
	};
}

export const SHOWCASE_CARDS: TcgCard[] = SPECS.map(buildCard);

/** 카드 사이트에 연결되지 않을 때 보여 줄 시연 확장팩 */
export const SHOWCASE_SET: TcgSet = {
	id: 'B1a',
	name: '홍련 블레이즈 (시연)',
	source: 'ko-pocket',
	series: '시연용',
	printedTotal: getShowcaseSetCards().length,
	total: getShowcaseSetCards().length,
	releaseDate: '2026/01/01',
	images: { symbol: '', logo: '' }
};

/** 시연 팩 구성: 고등급 41장 + 스타터 덱의 일반 카드(팩의 일반 칸을 채움) */
export function getShowcaseSetCards(): TcgCard[] {
	const commons = getStarterDeckPackages()
		.flatMap((p) => p.entries.map((e) => e.card))
		.filter((c) => c.supertype !== 'Energy');
	const unique = new Map<string, TcgCard>();
	for (const card of [...commons, ...SHOWCASE_CARDS]) unique.set(card.id, card);
	return [...unique.values()];
}
