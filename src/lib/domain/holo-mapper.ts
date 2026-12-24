import { localizeTcgCard, normalizeEnergyType } from './ko-translator';
import type { HoloProfile, TcgCard } from './types';

const POKE_HOLO_FOIL_CDN = 'https://poke-holo.b-cdn.net';

export interface RawTcgApiCard {
	id: string;
	name: string;
	supertype: string;
	subtypes?: string[];
	hp?: string;
	types?: string[];
	evolvesFrom?: string;
	evolvesTo?: string[];
	rules?: string[];
	abilities?: { name: string; text: string; type: string }[];
	attacks?: {
		name: string;
		cost?: string[];
		convertedEnergyCost?: number;
		damage?: string;
		text?: string;
	}[];
	weaknesses?: { type: string; value: string }[];
	resistances?: { type: string; value: string }[];
	retreatCost?: string[];
	convertedRetreatCost?: number;
	number: string;
	artist?: string;
	rarity?: string;
	flavorText?: string;
	regulationMark?: string;
	legalities?: { unlimited?: string; standard?: string; expanded?: string };
	images: { small: string; large: string };
}

export interface PokeHoloCuratedMeta {
	id: string;
	set: string;
	rarity: string;
	foil?: string;
	mask?: string;
}

const DEDICATED_FOIL_SETS = new Set([
	'swsh1',
	'swsh2',
	'swsh3',
	'swsh35',
	'swsh4',
	'swsh45',
	'swsh45sv',
	'swsh5',
	'swsh6',
	'swsh7',
	'swsh8',
	'swsh9',
	'swsh9tg',
	'swsh10',
	'swsh10tg',
	'swsh11',
	'swsh11tg',
	'swsh12',
	'swsh12tg',
	'swsh12pt5',
	'swsh12pt5gg',
	'pgo',
	'cel25'
]);

/**
 * Maps ANY official Pokémon TCG rarity + subtype across all eras (1999 Base -> Sword & Shield -> Scarlet & Violet -> Mega)
 * to a poke-holo 100% compatible `data-rarity` shader profile.
 */
export function buildHoloProfile(
	raw: RawTcgApiCard,
	setId: string,
	options?: {
		forceReverseHolo?: boolean;
		curatedOverride?: PokeHoloCuratedMeta;
	}
): HoloProfile {
	const subtypes = raw.subtypes ?? [];
	const subtypesLower = subtypes.map((s) => s.toLowerCase());
	const supertypeLower = (raw.supertype || 'pokémon').toLowerCase();
	const numberLower = (raw.number || '').toLowerCase();

	const isGallery =
		setId.endsWith('tg') ||
		setId.endsWith('gg') ||
		numberLower.startsWith('tg') ||
		numberLower.startsWith('gg');

	const rawRarity = options?.curatedOverride?.rarity || raw.rarity || 'Common';
	const rLower = rawRarity.toLowerCase().trim();

	let dataRarity = 'common';
	let shaderLabel = '스탠다드 논홀로';
	let tier: HoloProfile['tier'] = 1;

	if (rLower === 'rare holo reverse holo' || rLower.includes('reverse')) {
		dataRarity = 'rare holo reverse holo';
		shaderLabel = '리버스 홀로그램';
		tier = 3;
	} else if (
		options?.forceReverseHolo &&
		(rLower === 'common' ||
			rLower === 'uncommon' ||
			rLower === 'rare' ||
			rLower === 'one diamond' ||
			rLower === '♦1' ||
			rLower === 'two diamond' ||
			rLower === '♦2')
	) {
		dataRarity = 'rare holo reverse holo';
		shaderLabel = '리버스 홀로그램';
		tier = 3;
	} else if (rLower === 'common') {
		dataRarity = 'common';
		shaderLabel = '커먼';
		tier = 1;
	} else if (rLower === 'uncommon') {
		dataRarity = 'uncommon';
		shaderLabel = '언커먼';
		tier = 2;
	} else if (rLower === 'rare') {
		dataRarity = 'rare';
		shaderLabel = '레어';
		tier = 2;
	} else if (
		rLower === 'promo' ||
		rLower === 'rare holo cosmos' ||
		rLower === 'classic collection'
	) {
		dataRarity = 'rare holo cosmos';
		shaderLabel = '코스모스 갤럭시 홀로';
		tier = 4;
	} else if (rLower === 'radiant rare' || subtypesLower.includes('radiant')) {
		dataRarity = 'radiant rare';
		shaderLabel = '찬란한 크로스해치 홀로';
		tier = 4;
	} else if (rLower === 'amazing rare') {
		dataRarity = 'amazing rare';
		shaderLabel = '어메이징 스파클 레어';
		tier = 4;
	} else if (rLower === 'illustration rare' || rLower === 'trainer gallery rare holo') {
		dataRarity = 'trainer gallery rare holo';
		shaderLabel = '일러스트레이션 프리즘 홀로';
		tier = 4;
	} else if (
		rLower === 'double rare' ||
		rLower === 'rare holo v' ||
		rLower === 'rare holo ex' ||
		rLower === 'rare holo gx' ||
		rLower === 'rare holo lv.x' ||
		rLower === 'rare prime' ||
		rLower === 'v'
	) {
		dataRarity = 'rare holo v';
		shaderLabel = '더블 레어 선필러 빔 (V / ex)';
		tier = 4;
	} else if (rLower === 'rare holo vstar' || subtypesLower.includes('vstar')) {
		dataRarity = 'rare holo vstar';
		shaderLabel = 'VSTAR 아스트랄 에칭 홀로';
		tier = 5;
	} else if (
		rLower === 'rare holo vmax' ||
		rLower === 'special illustration rare' ||
		subtypesLower.includes('vmax') ||
		subtypesLower.includes('mega')
	) {
		dataRarity = 'rare holo vmax';
		shaderLabel = '스페셜 일러스트 / VMAX 에칭 홀로';
		tier = 5;
	} else if (
		rLower === 'ultra rare' ||
		rLower === 'rare ultra' ||
		rLower === 'ace spec rare' ||
		rLower === 'rare ace' ||
		rLower === 'rare prism star' ||
		rLower === 'legend' ||
		rLower === 'rare break'
	) {
		dataRarity = 'rare ultra';
		shaderLabel =
			supertypeLower === 'trainer' ? '서포터 풀아트 에칭' : '울트라 레어 풀아트 에칭';
		tier = 5;
	} else if (rLower === 'rare rainbow' || rLower === 'rare rainbow alt') {
		dataRarity = 'rare rainbow';
		shaderLabel = '레인보우 프리즘 시크릿';
		tier = 6;
	} else if (rLower === 'rare shiny' || rLower === 'shiny rare' || rLower === 'rare shining') {
		dataRarity = 'rare shiny';
		shaderLabel = '이로치 샤이니 볼트 홀로';
		tier = 5;
	} else if (rLower === 'rare shiny v' || rLower === 'shiny ultra rare') {
		dataRarity = 'rare shiny v';
		shaderLabel = '이로치 울트라 샤이니 V';
		tier = 5;
	} else if (rLower === 'rare shiny vmax') {
		dataRarity = 'rare shiny vmax';
		shaderLabel = '이로치 다이맥스 시크릿';
		tier = 6;
	} else if (rLower === 'rare secret' || rLower === 'hyper rare' || rLower === 'crown' || rLower === '왕관') {
		dataRarity = 'rare secret';
		shaderLabel = '크라운 골드 / 하이퍼 시크릿';
		tier = 6;
	} else if (rLower === 'one diamond' || rLower === '♦1') {
		dataRarity = 'common';
		shaderLabel = '♦1 스탠다드';
		tier = 1;
	} else if (rLower === 'two diamond' || rLower === '♦2') {
		dataRarity = 'uncommon';
		shaderLabel = '♦2 언커먼';
		tier = 2;
	} else if (rLower === 'three diamond' || rLower === '♦3') {
		dataRarity = 'rare holo';
		shaderLabel = '♦3 홀로그램 레어';
		tier = 3;
	} else if (rLower === 'four diamond' || rLower === '♦4') {
		const isMega = subtypesLower.includes('mega') || raw.name.includes('메가');
		dataRarity = isMega ? 'rare holo vmax' : 'rare holo v';
		shaderLabel = isMega ? '♦4 메가 ex 에칭 홀로' : '♦4 더블 레어 (ex 선필러)';
		tier = 4;
	} else if (rLower === 'one star' || rLower === '★1') {
		dataRarity = 'trainer gallery rare holo';
		shaderLabel = '★1 풀아트 일러스트 홀로';
		tier = 4;
	} else if (rLower === 'two star' || rLower === '★2') {
		dataRarity = 'rare ultra';
		shaderLabel = supertypeLower === 'trainer' ? '★2 서포트 풀아트 에칭' : '★2 슈퍼 레어 에칭 홀로';
		tier = 5;
	} else if (rLower === 'three star' || rLower === '★3') {
		dataRarity = 'rare holo vstar';
		shaderLabel = '★3 이머시브 아스트랄 홀로';
		tier = 5;
	} else if (rLower === 'one shiny' || rLower === '색이 다른1') {
		dataRarity = 'rare shiny';
		shaderLabel = '✵1 색이 다른 샤이니 홀로';
		tier = 5;
	} else if (rLower === 'two shiny' || rLower === '색이 다른2') {
		dataRarity = 'rare shiny vmax';
		shaderLabel = '✵2 색이 다른 울트라 시크릿';
		tier = 6;
	} else if (rLower.includes('holo')) {
		dataRarity = 'rare holo';
		shaderLabel = '클래식 버티컬 빔 홀로';
		tier = 3;
	} else if (rLower.includes('rare')) {
		dataRarity = 'rare holo';
		shaderLabel = '레어 홀로';
		tier = 3;
	}

	const { foilUrl, maskUrl } = resolveDedicatedFoilUrls(
		setId,
		raw.number,
		dataRarity,
		subtypesLower,
		isGallery,
		options?.curatedOverride
	);

	return {
		dataRarity,
		dataSubtypes: subtypesLower.join(' ') || 'basic',
		dataSupertype: supertypeLower,
		isGallery,
		shaderLabel,
		tier,
		foilUrl,
		maskUrl
	};
}

function resolveDedicatedFoilUrls(
	setId: string,
	cardNumber: string,
	dataRarity: string,
	subtypesLower: string[],
	isGallery: boolean,
	curated?: PokeHoloCuratedMeta
): { foilUrl?: string; maskUrl?: string } {
	const setClean = setId.toLowerCase();
	if (!curated && !DEDICATED_FOIL_SETS.has(setClean)) {
		return {};
	}
	if (dataRarity === 'common' || dataRarity === 'uncommon' || dataRarity === 'rare') {
		return {};
	}

	const baseSetFolder = setClean.replace(/(tg|gg|sv)$/, '');
	const normalizedNum = cardNumber.toString().toLowerCase().replace(/^swsh/, '').padStart(3, '0');

	let etch = 'holo';
	let style = 'reverse';

	if (dataRarity === 'rare holo') {
		style = 'swholo';
	} else if (dataRarity === 'rare holo cosmos') {
		style = 'cosmos';
	} else if (dataRarity === 'radiant rare') {
		etch = 'etched';
		style = 'radiantholo';
	} else if (dataRarity === 'rare holo v') {
		etch = 'holo';
		style = 'sunpillar';
	} else if (
		dataRarity === 'rare holo vmax' ||
		dataRarity === 'rare ultra' ||
		dataRarity === 'rare holo vstar'
	) {
		etch = 'etched';
		style = 'sunpillar';
	} else if (
		dataRarity === 'amazing rare' ||
		dataRarity === 'rare rainbow' ||
		dataRarity === 'rare secret'
	) {
		etch = 'etched';
		style = 'swsecret';
	} else if (dataRarity.startsWith('rare shiny')) {
		etch = 'etched';
		style = dataRarity === 'rare shiny vmax' ? 'swsecret' : 'sunpillar';
	}

	if (isGallery) {
		etch = 'holo';
		style = 'rainbow';
		if (dataRarity.includes('v') || dataRarity.includes('ultra')) {
			etch = 'etched';
			style = 'sunpillar';
		}
		if (dataRarity.includes('secret')) {
			etch = 'etched';
			style = 'swsecret';
		}
	}

	if (subtypesLower.includes('vmax') && dataRarity === 'rare rainbow') {
		etch = 'etched';
		style = 'swsecret';
	}

	return {
		foilUrl: `${POKE_HOLO_FOIL_CDN}/foils/${baseSetFolder}/foils/upscaled/${normalizedNum}_foil_${etch}_${style}_2x.webp`,
		maskUrl: `${POKE_HOLO_FOIL_CDN}/foils/${baseSetFolder}/masks/upscaled/${normalizedNum}_foil_${etch}_${style}_2x.webp`
	};
}

export function normalizeApiCard(
	raw: RawTcgApiCard,
	setId: string,
	setName: string,
	options?: {
		forceReverseHolo?: boolean;
		curatedOverride?: PokeHoloCuratedMeta;
	}
): TcgCard {
	const parsedHp = raw.hp ? Number.parseInt(raw.hp, 10) : undefined;
	const card: TcgCard = {
		id: raw.id,
		setId,
		setName,
		cardSource: options?.curatedOverride ? 'poke-holo' : 'global-tcg',
		detailsLoaded: true,
		name: raw.name,
		number: raw.number,
		supertype: (raw.supertype as TcgCard['supertype']) || 'Pokémon',
		subtypes: raw.subtypes ?? [],
		hp: Number.isFinite(parsedHp) ? parsedHp : undefined,
		types: (raw.types ?? []).map((t) => normalizeEnergyType(t)),
		evolvesFrom: raw.evolvesFrom,
		evolvesTo: raw.evolvesTo,
		rules: raw.rules,
		abilities: raw.abilities,
		attacks: (raw.attacks ?? []).map((a) => ({
			name: a.name,
			cost: (a.cost ?? []).map((c) => normalizeEnergyType(c)),
			convertedEnergyCost: a.convertedEnergyCost ?? (a.cost?.length ?? 0),
			damage: a.damage ?? '',
			text: a.text
		})),
		weaknesses: raw.weaknesses?.map((w) => ({
			type: normalizeEnergyType(w.type),
			value: w.value
		})),
		resistances: raw.resistances?.map((r) => ({
			type: normalizeEnergyType(r.type),
			value: r.value
		})),
		retreatCost: raw.retreatCost,
		convertedRetreatCost: raw.convertedRetreatCost,
		rarity: options?.forceReverseHolo
			? `${raw.rarity ?? 'Common'} (Reverse Holo)`
			: (raw.rarity ?? 'Common'),
		artist: raw.artist,
		flavorText: raw.flavorText,
		regulationMark: raw.regulationMark,
		legalities: raw.legalities,
		images: {
			small: raw.images.small,
			large: raw.images.large || raw.images.small
		},
		holo: buildHoloProfile(raw, setId, options)
	};

	return localizeTcgCard(card);
}
