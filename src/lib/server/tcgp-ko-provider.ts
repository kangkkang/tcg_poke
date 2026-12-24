import vm from 'node:vm';
import { getBoostersForSet, getPrimaryPackImage } from '#lib/domain/booster-pack-catalog';
import { buildHoloProfile } from '#lib/domain/holo-mapper';
import { normalizeEnergyType } from '#lib/domain/ko-translator';
import { getCanonicalRebalancedCard } from '#lib/domain/leveling-system';
import type {
	CardSupertype,
	MetaDeckCardEntry,
	MetaDeckDetail,
	MetaDeckMatchup,
	MetaDeckSummary,
	PokemonDeckSpeciesItem,
	PokemonSpeciesDecksDetail,
	TcgCard,
	TcgSet
} from '#lib/domain/types';

const BASE_SITE = 'https://pokemontcgpocket.app';
const GAME_CDN = 'https://game.pokemontcgpocket.app';

const CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes

interface CacheRecord<T> {
	expiresAt: number;
	data: T;
}

const loaderCache = new Map<string, CacheRecord<Record<string, any>>>();
let cachedKoSets: TcgSet[] | null = null;
const cachedKoSetCards = new Map<string, TcgCard[]>();
const cachedKoCardDetails = new Map<string, TcgCard>();

export function resolveKoCardImages(rawImage: string): { small: string; large: string } {
	if (!rawImage) {
		return { small: '/card-back.svg', large: '/card-back.svg' };
	}
	const cleaned = rawImage
		.trim()
		.replace(/^https?:\/\/game\.pokemontcgpocket\.app\//, '')
		.replace(/^\//, '')
		.replace(/\/(low|high)\.webp$/i, '');

	return {
		small: `${GAME_CDN}/${cleaned}/low.webp`,
		large: `${GAME_CDN}/${cleaned}/high.webp`
	};
}

async function fetchTsrLoader(pathOrUrl: string): Promise<Record<string, any>> {
	const fullUrl = pathOrUrl.startsWith('http') ? pathOrUrl : `${BASE_SITE}${pathOrUrl}`;
	const now = Date.now();
	const hit = loaderCache.get(fullUrl);
	if (hit && hit.expiresAt > now) {
		return hit.data;
	}

	const res = await fetch(fullUrl, {
		headers: {
			'User-Agent':
				'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
			'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8'
		}
	});
	if (!res.ok) {
		throw new Error(`한국어 카드 데이터 응답 오류 (${res.status}): ${pathOrUrl}`);
	}

	const html = await res.text();
	const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)]
		.map((m) => m[1])
		.filter((s) => s.includes('$_TSR'));

	if (scripts.length === 0) {
		throw new Error(`데이터 스트림을 찾을 수 없습니다: ${pathOrUrl}`);
	}

	const ctx: Record<string, any> = {
		document: {
			currentScript: {
				remove() {}
			}
		}
	};
	ctx.self = ctx;
	ctx.window = ctx;

	vm.runInNewContext(scripts.join(';\n'), ctx, { timeout: 3000 });

	if (ctx.$_TSR?.buffer && Array.isArray(ctx.$_TSR.buffer)) {
		for (const fn of ctx.$_TSR.buffer) {
			if (typeof fn === 'function') {
				try {
					fn();
				} catch {
					// Ignore individual stream callback errors
				}
			}
		}
	}

	const matches = ctx.$_TSR?.router?.matches;
	if (!Array.isArray(matches) || matches.length === 0) {
		throw new Error(`라우터 매치 데이터를 파싱할 수 없습니다: ${pathOrUrl}`);
	}

	let loaderData: Record<string, any> = {};
	for (let i = matches.length - 1; i >= 0; i--) {
		if (matches[i]?.l && typeof matches[i].l === 'object') {
			loaderData = matches[i].l;
			break;
		}
	}

	loaderCache.set(fullUrl, {
		expiresAt: now + CACHE_TTL_MS,
		data: loaderData
	});
	return loaderData;
}

function inferSeriesLabel(setId: string): string {
	if (setId.startsWith('C')) return 'C 시리즈 (듀얼·메가)';
	if (setId.startsWith('B')) return 'B 시리즈 (메가진화)';
	if (setId.startsWith('A')) return 'A 시리즈 (포켓 오리지널)';
	if (setId.startsWith('P-') || setId.startsWith('SP')) return '스페셜 · 프로모';
	return '포켓몬 카드 포켓 (한글판)';
}

export async function getKoreanPocketSets(): Promise<TcgSet[]> {
	if (cachedKoSets) return cachedKoSets;

	const loader = await fetchTsrLoader('/ko/card?set=B1a');
	const rawSets: Array<{
		value: string;
		label: string;
		count: number;
		releaseDate: string;
	}> = loader?.options?.sets ?? [];

	const mapped: TcgSet[] = rawSets.map((s) => ({
		id: s.value,
		name: s.label,
		source: 'ko-pocket',
		series: inferSeriesLabel(s.value),
		printedTotal: s.count,
		total: s.count,
		releaseDate: (s.releaseDate || '2026-01-01').replace(/-/g, '/'),
		packImage: getPrimaryPackImage(s.value, s.label),
		boosters: getBoostersForSet(s.value, s.label),
		images: {
			symbol: `${GAME_CDN}/ko/tcgp/${s.value}/logo.webp`,
			logo: `${GAME_CDN}/ko/tcgp/${s.value}/logo.webp`
		}
	}));

	cachedKoSets = mapped;
	return mapped;
}

function mapCatalogItemToTcgCard(item: Record<string, any>, fallbackSetName?: string): TcgCard {
	const setId: string = item.set?.id || String(item.id || '').split('-')[0] || 'A1';
	const setName: string = item.set?.name || fallbackSetName || setId;
	const catVal: string = item.category?.value || 'Pokemon';
	const supertype: CardSupertype =
		catVal === 'Trainer' ? 'Trainer' : catVal === 'Energy' ? 'Energy' : 'Pokémon';

	const subtypes: string[] = [];
	if (item.stage?.label) subtypes.push(item.stage.label);
	else if (item.stage?.value) subtypes.push(item.stage.value);
	if (item.trainerType?.label) subtypes.push(item.trainerType.label);
	if (item.suffix?.label) subtypes.push(item.suffix.label);
	if (String(item.name || '').includes('메가')) subtypes.push('Mega');

	const types: string[] = Array.isArray(item.types)
		? item.types.map((t: any) => normalizeEnergyType(typeof t === 'string' ? t : t.value || t.label))
		: [];

	const rarityLabel: string = item.rarity?.label || item.rarity?.value || '♦1';
	const rarityValue: string = item.rarity?.value || rarityLabel;
	const images = resolveKoCardImages(item.image);
	const localNum = String(item.localId || String(item.id || '').split('-').pop() || '001');

	const holo = buildHoloProfile(
		{
			id: item.id,
			name: item.name,
			supertype,
			subtypes,
			number: localNum,
			rarity: rarityValue,
			images
		},
		setId
	);

	const canonical = getCanonicalRebalancedCard(item.id);
	if (canonical) {
		return canonical;
	}

	const existingDetail = cachedKoCardDetails.get(item.id);
	if (existingDetail) {
		return existingDetail;
	}

	const isItemCard =
		supertype === 'Trainer' && subtypes.some((s) => s === '아이템' || s === 'Item');

	return {
		id: item.id,
		setId,
		setName,
		name: item.name,
		cardSource: 'ko-pocket',
		detailsLoaded: false,
		number: localNum,
		supertype,
		subtypes: subtypes.length ? subtypes : supertype === 'Pokémon' ? ['기본'] : [],
		hp: typeof item.hp === 'number' ? item.hp : undefined,
		types,
		rules: isItemCard ? ['아이템은 자신의 차례에 몇 장이라도 사용할 수 있다.'] : undefined,
		convertedRetreatCost: typeof item.retreat === 'number' ? item.retreat : undefined,
		rarity: rarityLabel,
		artist: item.illustrator,
		images,
		holo
	};
}

export async function getKoreanPocketSetCards(setId: string): Promise<TcgCard[]> {
	const existing = cachedKoSetCards.get(setId);
	if (existing) return existing;

	const firstLoader = await fetchTsrLoader(`/ko/card?set=${encodeURIComponent(setId)}&page=1`);
	const firstItems: Record<string, any>[] = firstLoader?.result?.items ?? [];
	const totalPages: number = Math.min(firstLoader?.result?.pagination?.totalPages ?? 1, 15);

	const remainingPromises: Promise<Record<string, any>[]>[] = [];
	for (let page = 2; page <= totalPages; page++) {
		remainingPromises.push(
			fetchTsrLoader(`/ko/card?set=${encodeURIComponent(setId)}&page=${page}`)
				.then((l) => (l?.result?.items ?? []) as Record<string, any>[])
				.catch(() => [])
		);
	}

	const restPages = await Promise.all(remainingPromises);
	const allItems = [firstItems, ...restPages].flat();

	const cards = allItems.map((item) => mapCatalogItemToTcgCard(item));
	cachedKoSetCards.set(setId, cards);
	return cards;
}

function cleanEffectSymbols(text?: string): string | undefined {
	if (!text) return undefined;
	return text
		.replace(/\{R\}/g, '[불꽃]')
		.replace(/\{W\}/g, '[물]')
		.replace(/\{G\}/g, '[풀]')
		.replace(/\{L\}/g, '[번개]')
		.replace(/\{P\}/g, '[초]')
		.replace(/\{F\}/g, '[격투]')
		.replace(/\{D\}/g, '[악]')
		.replace(/\{M\}/g, '[강철]')
		.replace(/\{C\}/g, '[무색]');
}

export async function getKoreanCardFullDetail(cardId: string): Promise<TcgCard | null> {
	const cleanId = cardId.replace(/__rev$/, '');
	const canonical = getCanonicalRebalancedCard(cleanId);
	if (canonical) return canonical;

	const cached = cachedKoCardDetails.get(cleanId);
	if (cached) return cached;

	const splitIdx = cleanId.lastIndexOf('-');
	if (splitIdx <= 0) return null;
	const reqSetId = cleanId.slice(0, splitIdx);
	const reqLocalNum = cleanId.slice(splitIdx + 1);

	try {
		const loader = await fetchTsrLoader(
			`/ko/card/${encodeURIComponent(reqLocalNum)}?set=${encodeURIComponent(reqSetId)}`
		);
		const raw = loader?.card;
		if (!raw || (raw.id && raw.id !== cleanId)) return null;

		const setId: string = raw.set?.id || cleanId.split('-')[0] || 'A1';
		const setName: string = raw.set?.name || setId;
		const supertype: CardSupertype =
			raw.category === 'Trainer' ? 'Trainer' : raw.category === 'Energy' ? 'Energy' : 'Pokémon';

		const subtypes: string[] = [];
		if (raw.stage) subtypes.push(raw.stage);
		if (raw.trainerType) subtypes.push(raw.trainerType);
		if (raw.suffix) subtypes.push(raw.suffix);
		if (String(raw.name || '').includes('메가')) subtypes.push('Mega');

		const images = resolveKoCardImages(raw.image);
		const localNum = String(raw.localId || cleanId.split('-').pop() || '001');
		const rarityLabel = String(raw.rarity || '♦1');

		const holo = buildHoloProfile(
			{
				id: raw.id || cleanId,
				name: raw.name,
				supertype,
				subtypes,
				number: localNum,
				rarity: rarityLabel,
				images
			},
			setId
		);

		const isItemCard =
			supertype === 'Trainer' && subtypes.some((s) => s === '아이템' || s === 'Item');

		const enriched: TcgCard = {
			id: raw.id || cleanId,
			setId,
			setName,
			name: raw.name,
			cardSource: 'ko-pocket',
			detailsLoaded: true,
			trainerEffect: cleanEffectSymbols(raw.effect),
			rules: isItemCard ? ['아이템은 자신의 차례에 몇 장이라도 사용할 수 있다.'] : undefined,
			number: localNum,
			supertype,
			subtypes: subtypes.length ? subtypes : supertype === 'Pokémon' ? ['기본'] : [],
			hp: typeof raw.hp === 'number' ? raw.hp : undefined,
			types: Array.isArray(raw.types) ? raw.types.map((t: string) => normalizeEnergyType(t)) : [],
			evolvesFrom: raw.evolveFrom,
			abilities: Array.isArray(raw.abilities)
				? raw.abilities.map((ab: any) => ({
						name: ab.name,
						type: ab.type || '특성',
						text: cleanEffectSymbols(ab.effect || ab.text) || ''
					}))
				: undefined,
			attacks: Array.isArray(raw.attacks)
				? raw.attacks.map((atk: any) => ({
						name: atk.name,
						cost: Array.isArray(atk.cost)
							? atk.cost.map((c: string) => normalizeEnergyType(c))
							: [],
						convertedEnergyCost: Array.isArray(atk.cost) ? atk.cost.length : 0,
						damage: atk.damage != null ? String(atk.damage) : '',
						text: cleanEffectSymbols(atk.effect || atk.text)
					}))
				: undefined,
			weaknesses: Array.isArray(raw.weaknesses)
				? raw.weaknesses.map((w: any) => ({
						type: normalizeEnergyType(w.type),
						value: String(w.value || '+20')
					}))
				: undefined,
			convertedRetreatCost: typeof raw.retreat === 'number' ? raw.retreat : undefined,
			rarity: rarityLabel,
			artist: raw.illustrator,
			flavorText: raw.description,
			images,
			holo
		};

		cachedKoCardDetails.set(cleanId, enriched);
		return enriched;
	} catch {
		return null;
	}
}

export async function getKoreanDeckHub(): Promise<{
	species: PokemonDeckSpeciesItem[];
	topMetaDecks: MetaDeckSummary[];
	periodLabel: string;
}> {
	const [p1, p2, metaHub] = await Promise.all([
		fetchTsrLoader('/ko/deck/pokemon'),
		fetchTsrLoader('/ko/deck/pokemon?page=2').catch(() => null),
		fetchTsrLoader('/ko/deck').catch(() => null)
	]);

	const rawSpecies = [...(p1?.items ?? []), ...(p2?.items ?? [])];
	const seenSlugs = new Set<string>();
	const species: PokemonDeckSpeciesItem[] = [];

	for (const item of rawSpecies) {
		if (!item?.slug || seenSlugs.has(item.slug)) continue;
		seenSlugs.add(item.slug);
		species.push({
			slug: item.slug,
			name: item.name,
			themeCardId: item.theme,
			builds: item.builds ?? 0,
			totalBuilds: item.totalBuilds ?? item.builds ?? 0,
			lists: item.lists ?? 0,
			examples: Array.isArray(item.examples) ? item.examples : [],
			image:
				item.image || resolveKoCardImages(`ko/tcgp/${String(item.theme).replace('-', '/')}`).large,
			historical: Boolean(item.historical)
		});
	}

	const topMetaDecks: MetaDeckSummary[] = (metaHub?.decks ?? []).slice(0, 24).map((d: any) => {
		const previewCards = Array.isArray(d.cards) ? d.cards.slice(0, 3) : [];
		return {
			id: d.id,
			slug: d.id,
			nameKo: d.localizedNames?.ko || d.name,
			nameEn: d.localizedNames?.en || d.name,
			deckCount: d.deckCount ?? 0,
			metaShare: d.metaShare ?? 0,
			winRate: d.record?.winRate ?? 0,
			games: d.record?.games ?? 0,
			bestPlacement: d.bestPlacement,
			tournamentCount: d.tournamentCount,
			previewImages: previewCards.map((c: any) => {
				const rawImg = c.image || `ko/tcgp/${c.set}/${String(c.number).padStart(3, '0')}`;
				return resolveKoCardImages(rawImg).small;
			})
		};
	});

	const periodDocket = (metaHub?.docket ?? []).find((x: any) => x.label?.includes('기간'));

	return {
		species,
		topMetaDecks,
		periodLabel: periodDocket?.value || '최근 글로벌 대회 집계 기준'
	};
}

export async function getKoreanPokemonSpeciesDecks(
	speciesSlug: string
): Promise<PokemonSpeciesDecksDetail> {
	const loader = await fetchTsrLoader(`/ko/deck/pokemon/${encodeURIComponent(speciesSlug)}`);
	const currentList: any[] = loader?.current ?? [];

	const builds: MetaDeckSummary[] = currentList.map((b: any) => {
		const coreCards: any[] = Array.isArray(b.core) ? b.core : [];
		return {
			id: b.id || b.slug,
			slug: b.slug || b.id,
			nameKo: b.label || b.slug,
			nameEn: b.slug,
			deckCount: b.lists ?? b.deckCount ?? 0,
			metaShare: b.share ?? b.metaShare ?? 0,
			winRate: b.winRate ?? b.record?.winRate ?? 0,
			games: b.games ?? b.record?.games ?? 0,
			bestPlacement: b.bestPlacement,
			tournamentCount: b.tournaments ?? b.tournamentCount,
			partner: b.partner,
			previewImages: coreCards.slice(0, 4).map((c: any) => resolveKoCardImages(c.image).small)
		};
	});

	return {
		slug: speciesSlug,
		speciesName: loader?.scopeName || loader?.species?.name || speciesSlug,
		totalLists: loader?.totalLists ?? 0,
		windowText: loader?.window?.label,
		builds
	};
}

function buildDeckCardTcgModel(rawEntry: Record<string, any>): TcgCard {
	const cardId: string = rawEntry.cardId || rawEntry.routeLocalId;
	const setId: string = rawEntry.set || cardId.split('-')[0] || 'A1';
	const localNum: string = String(rawEntry.number || cardId.split('-').pop() || '001').padStart(
		3,
		'0'
	);
	const nameKo: string = rawEntry.displayName || rawEntry.name;
	const isTrainer = rawEntry.category === 'trainer';
	const supertype: CardSupertype = isTrainer ? 'Trainer' : 'Pokémon';
	const isEx = /\bex$/i.test(nameKo) || /\bex$/i.test(rawEntry.name || '');
	const isMega = nameKo.includes('메가') || /mega /i.test(rawEntry.name || '');

	const subtypes: string[] = [];
	if (!isTrainer) {
		subtypes.push('기본');
		if (isEx) subtypes.push('ex');
		if (isMega) subtypes.push('Mega');
	} else {
		subtypes.push('트레이너스');
	}

	const inferredRarity = isMega || isEx ? '♦4' : isTrainer ? '♦2' : '♦3';
	const images = resolveKoCardImages(rawEntry.image || `ko/tcgp/${setId}/${localNum}`);

	const holo = buildHoloProfile(
		{
			id: cardId,
			name: nameKo,
			supertype,
			subtypes,
			number: localNum,
			rarity: inferredRarity,
			images
		},
		setId
	);

	return (
		cachedKoCardDetails.get(cardId) ?? {
			id: cardId,
			setId,
			setName: `포켓 확장팩 (${setId})`,
			name: nameKo,
			englishName: rawEntry.name,
			cardSource: 'ko-pocket',
			detailsLoaded: false,
			number: localNum,
			supertype,
			subtypes,
			types: [],
			rarity: inferredRarity,
			images,
			holo
		}
	);
}

export async function getKoreanMetaDeckDetail(deckSlug: string): Promise<MetaDeckDetail> {
	const loader = await fetchTsrLoader(`/ko/deck/${encodeURIComponent(deckSlug)}`);
	const d = loader?.deck ?? {};
	const repList: any[] =
		Array.isArray(loader?.representative) && loader.representative.length > 0
			? loader.representative
			: (loader?.cards ?? []);

	const cards: MetaDeckCardEntry[] = repList.map((entry: any) => {
		const imgs = resolveKoCardImages(
			entry.image || `ko/tcgp/${entry.set}/${String(entry.number).padStart(3, '0')}`
		);
		const copies = entry.copies ?? Math.max(1, Math.round(entry.averageCopies || 1));
		const inclusionRate = entry.inclusionRate ?? 1;
		return {
			cardId: entry.cardId,
			routeLocalId: entry.routeLocalId || entry.cardId,
			setId: entry.set,
			number: String(entry.number),
			nameKo: entry.displayName || entry.name,
			nameEn: entry.name,
			category: entry.category === 'trainer' ? 'trainer' : 'pokemon',
			copies,
			inclusionRate,
			averageCopies: entry.averageCopies ?? copies,
			role: inclusionRate >= 0.75 ? 'core' : 'flex',
			imageSmall: imgs.small,
			imageLarge: imgs.large,
			card: buildDeckCardTcgModel(entry)
		};
	});

	const rawMatchups: any[] = loader?.reliableMatchups ?? loader?.rankedMatchups ?? [];
	const matchups: MetaDeckMatchup[] = rawMatchups.slice(0, 8).map((m: any) => ({
		opponentSlug: m.opponentId || m.slug || '',
		opponentName: m.opponentName || m.localizedOpponentName || m.name || m.opponentId || '상대 덱',
		winRate: m.winRate ?? 0,
		games: m.games ?? 0,
		recordText:
			m.wins != null && m.losses != null
				? `${m.wins}승 ${m.losses}패${m.ties ? ` ${m.ties}무` : ''}`
				: `${m.games ?? 0}경기`
	}));

	return {
		id: d.id || deckSlug,
		slug: deckSlug,
		nameKo: d.localizedNames?.ko || loader?.deckName || d.name || deckSlug,
		nameEn: d.localizedNames?.en || d.name || deckSlug,
		deckCount: d.deckCount ?? 0,
		metaShare: d.metaShare ?? 0,
		winRate: d.record?.winRate ?? 0,
		games: d.record?.games ?? 0,
		bestPlacement: d.bestPlacement,
		tournamentCount: d.tournamentCount,
		dataWindow: loader?.dataWindow?.label,
		cards,
		matchups
	};
}
