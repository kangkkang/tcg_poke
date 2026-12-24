import {
	normalizeApiCard,
	type PokeHoloCuratedMeta,
	type RawTcgApiCard
} from '#lib/domain/holo-mapper';
import type {
	MetaDeckDetail,
	MetaDeckSummary,
	PokemonDeckSpeciesItem,
	PokemonSpeciesDecksDetail,
	TcgCard,
	TcgSet
} from '#lib/domain/types';
import { getShowcaseSetCards, SHOWCASE_SET } from '#lib/domain/showcase-cards';

const TCG_DATA_CDN = 'https://cdn.jsdelivr.net/gh/PokemonTCG/pokemon-tcg-data@master';

/** 인기 한국어 확장팩 추천 ID */
export const FEATURED_KO_SET_IDS = [
	'A1', // 최강의 유전자 (게임에 전체 내장)
	'B1a', // 홍련 블레이즈 (메가리자몽Y ex)
	'C1', // 듀얼 퓨전
	'B4b', // 하이클래스팩 MEGA
	'B4a', // 로켓단의 야망
	'B2b', // 샤이닝 메가
	'B1' // 메가라이징
];

/** 글로벌 확장팩 추천 ID (전용 Poké-Holo 텍스처 수록) */
export const FEATURED_GLOBAL_SET_IDS = [
	'swsh12pt5', // 왕관의 제니스 (Crown Zenith)
	'sv3pt5', // 포켓몬 카드 151
	'swsh9', // 스타버스 (Brilliant Stars)
	'pgo', // Pokémon GO
	'swsh7', // 창공스트림/마천퍼펙트 (Evolving Skies)
	'base1' // 오리지널 기본팩 (1999 Base Set)
];

const GLOBAL_SET_KO_NAMES: Record<string, string> = {
	swsh12pt5: '왕관의 제니스 (Crown Zenith)',
	sv3pt5: '포켓몬 카드 151 (SV 151)',
	swsh9: '스타버스 (Brilliant Stars)',
	swsh10: '타임게이저·스페이스저글러 (Astral Radiance)',
	swsh11: '로스트어비스 (Lost Origin)',
	swsh12: '패러다임트리거 (Silver Tempest)',
	pgo: '포켓몬 GO (Pokémon GO)',
	swsh7: '이브이즈 히어로즈·창공 (Evolving Skies)',
	swsh8: '퓨전아츠 (Fusion Strike)',
	swsh45: '샤이니스타V (Shining Fates)',
	cel25: '25주년 애니버서리 (Celebrations)',
	sv1: '스칼렛·바이올렛 ex',
	sv2: '클레이버스트·스노해저드 (Paldea Evolved)',
	sv3: '흑염의 지배자 (Obsidian Flames)',
	sv4: '고대의 포효·미래의 일섬 (Paradox Rift)',
	sv4pt5: '샤이니트레저 ex (Paldean Fates)',
	base1: '1999 오리지널 제1탄 확장팩 (Base Set)',
	base2: '정글 (Jungle)',
	base3: '화석의 비밀 (Fossil)'
};

const COMPANION_GALLERY_SETS: Record<string, string> = {
	swsh9: 'swsh9tg',
	swsh10: 'swsh10tg',
	swsh11: 'swsh11tg',
	swsh12: 'swsh12tg',
	swsh12pt5: 'swsh12pt5gg',
	swsh45: 'swsh45sv'
};

/** 286장이 모두 게임에 들어 있는 확장팩. 카드 데이터는 처음 열 때 불러온다 */
const GENETIC_APEX_SET: TcgSet = {
	id: 'A1',
	name: '최강의 유전자',
	source: 'ko-pocket',
	series: 'A 시리즈 (포켓 오리지널)',
	printedTotal: 226,
	total: 286,
	releaseDate: '2024/10/30',
	images: { symbol: '', logo: '' }
};

let cachedKoSets: TcgSet[] | null = null;
let cachedGlobalSets: TcgSet[] | null = null;
const cachedSetCards = new Map<string, TcgCard[]>();
const cachedCardDetail = new Map<string, TcgCard>();
let cachedPokeHoloShowcase: TcgCard[] | null = null;
let cachedCuratedMap: Map<string, PokeHoloCuratedMeta> | null = null;

let cachedDeckHub: {
	species: PokemonDeckSpeciesItem[];
	topMetaDecks: MetaDeckSummary[];
	periodLabel: string;
} | null = null;
const cachedSpeciesDecks = new Map<string, PokemonSpeciesDecksDetail>();
const cachedMetaDeckDetails = new Map<string, MetaDeckDetail>();

export async function fetchKoreanExpansions(): Promise<TcgSet[]> {
	if (cachedKoSets) return cachedKoSets;
	try {
		const res = await fetch('/api/ko/sets');
		if (!res.ok) throw new Error(String(res.status));
		const json: { data: TcgSet[] } = await res.json();
		if (!json.data?.length) throw new Error('empty');
		cachedKoSets = json.data;
	} catch {
		// 카드 사이트에 연결되지 않으면 게임에 들어 있는 시연용 팩으로 진행
		cachedKoSets = [GENETIC_APEX_SET, SHOWCASE_SET];
	}
	return cachedKoSets;
}

export async function fetchGlobalExpansions(): Promise<TcgSet[]> {
	if (cachedGlobalSets) return cachedGlobalSets;
	const res = await fetch(`${TCG_DATA_CDN}/sets/en.json`);
	if (!res.ok) {
		throw new Error(`글로벌 확장팩 목록을 불러오지 못했습니다 (${res.status})`);
	}
	const rawSets: TcgSet[] = await res.json();
	const filtered = rawSets
		.filter((s) => !s.id.endsWith('tg') && !s.id.endsWith('gg'))
		.map((s) => ({
			...s,
			englishName: s.name,
			name: GLOBAL_SET_KO_NAMES[s.id] ?? s.name,
			source: 'global-tcg' as const
		}))
		.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));

	cachedGlobalSets = filtered;
	return filtered;
}

export async function fetchAllExpansions(options?: { includeGlobal?: boolean }): Promise<TcgSet[]> {
	if (!options?.includeGlobal) {
		return fetchKoreanExpansions().catch(() => [] as TcgSet[]);
	}
	const [koSets, globalSets] = await Promise.all([
		fetchKoreanExpansions().catch(() => [] as TcgSet[]),
		fetchGlobalExpansions().catch(() => [] as TcgSet[])
	]);
	return [...koSets, ...globalSets];
}

export async function fetchCuratedMap(): Promise<Map<string, PokeHoloCuratedMeta>> {
	if (cachedCuratedMap) return cachedCuratedMap;
	const map = new Map<string, PokeHoloCuratedMeta>();
	try {
		const res = await fetch('/api/poke-holo-showcase');
		if (res.ok) {
			const data: { rawMeta: PokeHoloCuratedMeta[]; cards: TcgCard[] } = await res.json();
			for (const m of data.rawMeta) {
				map.set(m.id, m);
			}
			cachedPokeHoloShowcase = data.cards;
		}
	} catch {
		// Safe fallback if offline
	}
	cachedCuratedMap = map;
	return map;
}

export async function fetchPokeHoloShowcaseCards(): Promise<TcgCard[]> {
	if (cachedPokeHoloShowcase) return cachedPokeHoloShowcase;
	await fetchCuratedMap();
	return cachedPokeHoloShowcase ?? [];
}

export async function fetchSetCards(set: TcgSet): Promise<TcgCard[]> {
	const cacheKey = `${set.source ?? 'ko'}:${set.id}`;
	const existing = cachedSetCards.get(cacheKey);
	if (existing) return existing;

	if (set.id === GENETIC_APEX_SET.id) {
		const { GENETIC_APEX_CARDS } = await import('#lib/domain/genetic-apex');
		cachedSetCards.set(cacheKey, GENETIC_APEX_CARDS);
		return GENETIC_APEX_CARDS;
	}

	// 팩 화면은 확장팩 정보를 복사해서 넘기므로 객체가 아닌 값으로 비교
	if (set.id === SHOWCASE_SET.id && set.series === SHOWCASE_SET.series) {
		const cards = getShowcaseSetCards();
		cachedSetCards.set(cacheKey, cards);
		return cards;
	}

	if (set.source === 'ko-pocket') {
		const res = await fetch(`/api/ko/sets/${encodeURIComponent(set.id)}`);
		if (!res.ok) {
			throw new Error(`'${set.name}' 한글 카드 목록을 불러오지 못했습니다.`);
		}
		const json: { data: TcgCard[] } = await res.json();
		const cards = json.data ?? [];
		cachedSetCards.set(cacheKey, cards);
		return cards;
	}

	const curatedMap = await fetchCuratedMap();

	const mainPromise = fetch(`${TCG_DATA_CDN}/cards/en/${set.id}.json`).then((r) =>
		r.ok ? (r.json() as Promise<RawTcgApiCard[]>) : []
	);

	const companionId = COMPANION_GALLERY_SETS[set.id];
	const companionPromise = companionId
		? fetch(`${TCG_DATA_CDN}/cards/en/${companionId}.json`).then((r) =>
				r.ok ? (r.json() as Promise<RawTcgApiCard[]>) : []
			)
		: Promise.resolve([]);

	const [mainRaw, companionRaw] = await Promise.all([mainPromise, companionPromise]);

	const normalizedMain = mainRaw.map((raw) =>
		normalizeApiCard(raw, set.id, set.name, {
			curatedOverride: curatedMap.get(raw.id)
		})
	);

	const normalizedCompanion = companionRaw.map((raw) =>
		normalizeApiCard(raw, companionId, `${set.name} 갤러리`, {
			curatedOverride: curatedMap.get(raw.id)
		})
	);

	const combined = [...normalizedMain, ...normalizedCompanion];
	cachedSetCards.set(cacheKey, combined);
	return combined;
}

export async function fetchKoreanCardDetail(cardId: string): Promise<TcgCard | null> {
	const cleanId = cardId.replace(/__rev$/, '');
	const hit = cachedCardDetail.get(cleanId);
	if (hit) return hit;

	try {
		const res = await fetch(`/api/ko/card/${encodeURIComponent(cleanId)}`);
		if (!res.ok) return null;
		const json: { data: TcgCard } = await res.json();
		if (json.data) {
			cachedCardDetail.set(cleanId, json.data);
			return json.data;
		}
		return null;
	} catch {
		return null;
	}
}

export async function fetchKoreanDeckHub() {
	if (cachedDeckHub) return cachedDeckHub;
	const res = await fetch('/api/ko/decks');
	if (!res.ok) {
		throw new Error('포켓몬별 한국어 추천 덱 목록을 불러오지 못했습니다.');
	}
	const json: {
		data: {
			species: PokemonDeckSpeciesItem[];
			topMetaDecks: MetaDeckSummary[];
			periodLabel: string;
		};
	} = await res.json();
	cachedDeckHub = json.data;
	return cachedDeckHub;
}

export async function fetchKoreanPokemonDecks(
	speciesSlug: string
): Promise<PokemonSpeciesDecksDetail> {
	const hit = cachedSpeciesDecks.get(speciesSlug);
	if (hit) return hit;

	const res = await fetch(`/api/ko/decks?pokemon=${encodeURIComponent(speciesSlug)}`);
	if (!res.ok) {
		throw new Error('포켓몬 세부 덱 구성을 불러오지 못했습니다.');
	}
	const json: { data: PokemonSpeciesDecksDetail } = await res.json();
	cachedSpeciesDecks.set(speciesSlug, json.data);
	return json.data;
}

export async function fetchKoreanMetaDeckDetail(deckSlug: string): Promise<MetaDeckDetail> {
	const hit = cachedMetaDeckDetails.get(deckSlug);
	if (hit) return hit;

	const res = await fetch(`/api/ko/decks?slug=${encodeURIComponent(deckSlug)}`);
	if (!res.ok) {
		throw new Error('대회 덱 카드 레시피를 불러오지 못했습니다.');
	}
	const json: { data: MetaDeckDetail } = await res.json();
	cachedMetaDeckDetails.set(deckSlug, json.data);
	return json.data;
}
