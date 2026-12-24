import pokemonKoMapRaw from '#lib/data/pokemon-ko-names.json';
import type { TcgCard } from './types';

const POKEMON_KO_MAP: Record<string, string> = pokemonKoMapRaw;

const HANGUL_REGEX = /[가-힣]/;

export const TYPE_EN_TO_KO: Record<string, string> = {
	Fire: '불꽃',
	Water: '물',
	Grass: '풀',
	Lightning: '번개',
	Psychic: '초',
	Fighting: '격투',
	Darkness: '악',
	Metal: '강철',
	Dragon: '드래곤',
	Fairy: '페어리',
	Colorless: '무색'
};

export const TYPE_KO_TO_EN: Record<string, string> = Object.fromEntries(
	Object.entries(TYPE_EN_TO_KO).map(([en, ko]) => [ko, en])
);

export const SUPERTYPE_KO: Record<string, string> = {
	Pokémon: '포켓몬',
	Pokemon: '포켓몬',
	Trainer: '트레이너스',
	Energy: '에너지'
};

export const SUBTYPE_KO: Record<string, string> = {
	Basic: '기본',
	'Stage 1': '1진화',
	Stage1: '1진화',
	'Stage 2': '2진화',
	Stage2: '2진화',
	V: 'V',
	VMAX: 'VMAX',
	VSTAR: 'VSTAR',
	'V-UNION': 'V-UNION',
	EX: 'EX',
	ex: 'ex',
	GX: 'GX',
	Mega: '메가진화',
	MEGA: '메가진화',
	Radiant: '찬란한 포켓몬',
	Supporter: '서포트',
	Item: '아이템',
	'Pokémon Tool': '포켓몬의 도구',
	Tool: '포켓몬의 도구',
	Stadium: '스타디움',
	'Single Strike': '일격',
	'Rapid Strike': '연격',
	'Fusion Strike': '퓨전',
	'Tera': '테라스탈',
	'Ancient': '고대',
	'Future': '미래'
};

const TRAINER_EXACT_KO: Record<string, string> = {
	"professor's research": '박사의 연구',
	"boss's orders": '보스의 지령',
	'poké ball': '몬스터볼',
	'poke ball': '몬스터볼',
	'great ball': '수퍼볼',
	'ultra ball': '하이퍼볼',
	'quick ball': '퀵볼',
	'nest ball': '네스트볼',
	'level ball': '레벨볼',
	'hisuian heavy ball': '히스이 헤비볼',
	'rare candy': '이상한사탕',
	'switch': '포켓몬 교체',
	'escape rope': '혈로탈출로프',
	'cross switcher': '크로스 스위처',
	'crushing hammer': '크러시해머',
	'energy switch': '에너지 갈아달기',
	'energy retrieval': '에너지 회수',
	'ordinary rod': '보통낚싯대',
	'super rod': '대단한낚싯대',
	'trekking shoes': '트레킹슈즈',
	'battle vip pass': '배틀 VIP 패스',
	'fog crystal': '안개의 수정',
	'choice belt': '구애벨트',
	'air balloon': '풍선',
	'cape of toughness': '터프니스망토',
	'big charm': '커다란부적',
	'rocky helmet': '울퉁불퉁멧',
	'giant cape': '커다란망토',
	'eviolite': '진화의휘석',
	'flame patch': '플레임패치',
	'dark patch': '다크패치',
	'aqua patch': '아쿠아패치',
	'metal saucer': '메탈소서',
	'mirage gate': '미라주게이트',
	'lost vacuum': '로스트스위퍼',
	'lost city': '로스트시티',
	'path to the peak': '눈 덮인 봉우리',
	'temple of sinnoh': '신오신전',
	'magma basin': '용암의 폭포수',
	'training court': '트레이닝코트',
	'collapsed stadium': '무너진 스타디움',
	'beach court': '비치코트',
	'marnie': '마리',
	"marnie's pride": '마리의 프라이드',
	'cynthia': '난천',
	"cynthia's ambition": '난천의 패기',
	'iono': '모야모',
	'serena': '세레나',
	"serena's choice": '세레나의 선택',
	'irida': '주혜',
	'adaman': '찬석',
	"colress's experiment": '아크로마의 실험',
	'roxanne': '원규',
	'raihan': '금랑',
	'nessa': '야청',
	'melony': '멜론',
	'klara': '도정',
	'avery': '세이보리',
	'peonia': '샤크야',
	'leon': '단델',
	'sonia': '소니아',
	'hop': '호브',
	'bede': '비트',
	'allister': '어니언',
	'bea': '채두',
	'gordie': '마쿠와',
	'piers': '두송',
	'opal': '포플러',
	'milo': '아킬',
	'kabu': '순무',
	'zinnia': '피아나',
	"zinnia's resolve": '피아나의 결심',
	'misty': '이슬',
	'brock': '웅',
	'sabrina': '초련',
	'erika': '민화',
	'blaine': '강연',
	'koga': '독수',
	'lt. surge': '마티스',
	'giovanni': '비주기',
	'red': '레드',
	'blue': '그린',
	"blue's provocation": '그린의 도발',
	'leaf': '리프',
	'may': '봄이',
	'wally': '민진',
	'copycat': '흉내내기 아가씨',
	'judge': '저지맨',
	'arven': '페퍼',
	'penny': '모란',
	'nemona': '네모',
	'clavell': '클라벨',
	'jacq': '지니아',
	'friends in galar': '가라르의 동료들',
	'friends in sinnoh': '신오의 동료들',
	'friends in hisui': '히스이의 동료들',
	'adventurer\'s discovery': '모험가의 발견',
	'skyla': '풍란',
	'elesá\'s sparkle': '카밀레의 반짝임',
	"elesa's sparkle": '카밀레의 반짝임',
	"gardenia's vigor": '유채의 활기',
	'cheryl': '미정',
	'bruno': '시바',
	"korrina's focus": '코르니의 기합',
	'phoebe': '회연',
	'sidney': '혁진',
	'flannery': '민지',
	'peony': '피오니',
	'agatha': '국화',
	'karens conviction': '카렌의 신념',
	"karen's conviction": '카렌의 신념',
	'doctor': '닥터',
	'shauna': '사나',
	"cheren's care": '체렌의 배려',
	'volo': '월로',
	'akari': '빛나',
	'rei': '영빈',
	'professor burnet': '버넷박사',
	'professor oak': '오박사',
	"professor's research (professor oak)": '박사의 연구 (오박사)',
	"professor's research (professor willow)": '박사의 연구 (윌로우박사)',
	"professor's research (professor rowan)": '박사의 연구 (마박사)',
	"professor's research (professor juniper)": '박사의 연구 (주박사)',
	'pokéstop': '포켓스톱',
	'lure module': '루어모듈',
	'egg incubator': '부화장치',
	'rare fossil': '희귀화석',
	'potion': '상처약',
	'x speed': '스피드업',
	'pokedex': '포켓몬 도감',
	'pokédex': '포켓몬 도감',
	'red card': '레드카드',
	'hand scope': '핸드스코프'
};

const RARITY_EN_TO_KO: Record<string, string> = {
	common: '커먼',
	uncommon: '언커먼',
	rare: '레어',
	'rare holo': '홀로 레어',
	'rare holo reverse holo': '리버스 홀로',
	'common (reverse holo)': '커먼 (리버스 홀로)',
	'uncommon (reverse holo)': '언커먼 (리버스 홀로)',
	'rare (reverse holo)': '레어 (리버스 홀로)',
	promo: '프로모',
	'rare holo cosmos': '코스모스 홀로',
	'radiant rare': '찬란한 레어',
	'amazing rare': '어메이징 레어',
	'rare holo v': '더블 레어 (V)',
	'double rare': '더블 레어 (ex)',
	'rare holo vmax': '트리플 레어 (VMAX)',
	'rare holo vstar': '트리플 레어 (VSTAR)',
	'rare ultra': '울트라 레어 (SR)',
	'ultra rare': '울트라 레어 (SR)',
	'illustration rare': '아트 레어 (AR)',
	'special illustration rare': '스페셜 아트 레어 (SAR)',
	'trainer gallery rare holo': '트레이너 갤러리 (CHR/CSR)',
	'rare rainbow': '레인보우 레어 (HR)',
	'rare rainbow alt': '레인보우 시크릿',
	'rare secret': '골드 시크릿 (UR)',
	'hyper rare': '하이퍼 골드 레어 (UR)',
	'rare shiny': '이로치 레어 (S)',
	'rare shiny v': '이로치 울트라 (SSR)',
	'rare shiny vmax': '이로치 VMAX (SSR)',
	'classic collection': '클래식 컬렉션'
};

const PREFIX_RULES: Array<[RegExp, string]> = [
	[/^Origin Forme\s+/i, '오리진폼 '],
	[/^Altered Forme\s+/i, '어나더폼 '],
	[/^Radiant\s+/i, '찬란한 '],
	[/^Shining\s+/i, '빛나는 '],
	[/^Galarian\s+/i, '가라르 '],
	[/^Hisuian\s+/i, '히스이 '],
	[/^Alolan\s+/i, '알로라 '],
	[/^Paldean\s+/i, '팔데아 '],
	[/^Single Strike\s+/i, '일격 '],
	[/^Rapid Strike\s+/i, '연격 '],
	[/^Fusion Strike\s+/i, '퓨전 '],
	[/^Ice Rider\s+/i, '백마 탄 '],
	[/^Shadow Rider\s+/i, '흑마 탄 '],
	[/^Dark\s+/i, '나쁜 '],
	[/^Light\s+/i, '착한 '],
	[/^Team Rocket's\s+/i, '로켓단의 '],
	[/^Rocket's\s+/i, '로켓단의 '],
	[/^Blaine's\s+/i, '강연의 '],
	[/^Misty's\s+/i, '이슬의 '],
	[/^Brock's\s+/i, '웅의 '],
	[/^Erika's\s+/i, '민화의 '],
	[/^Sabrina's\s+/i, '초련의 '],
	[/^Giovanni's\s+/i, '비주기의 '],
	[/^Cynthia's\s+/i, '난천의 '],
	[/^Marnie's\s+/i, '마리의 '],
	[/^N's\s+/i, 'N의 '],
	[/^Iono's\s+/i, '모야모의 '],
	[/^Lillie's\s+/i, '릴리에의 '],
	[/^Mega\s+/i, '메가'],
	[/^M\s+(?=[A-Z])/i, '메가']
];

const SUFFIX_RULES: Array<[RegExp, string]> = [
	[/\s+V-UNION$/i, ' V-UNION'],
	[/\s+VSTAR$/i, ' VSTAR'],
	[/\s+VMAX$/i, ' VMAX'],
	[/\s+V$/i, ' V'],
	[/\s+GX$/i, ' GX'],
	[/\s+EX$/, ' EX'],
	[/\s+ex$/, ' ex'],
	[/\s+BREAK$/i, ' BREAK'],
	[/\s+LV\.X$/i, ' LV.X'],
	[/\s+★$/, ' ★']
];

export function hasHangul(text: string): boolean {
	return HANGUL_REGEX.test(text);
}

/** Normalizes either Korean ('불꽃') or English ('Fire') type to canonical English type key */
export function normalizeEnergyType(raw: string): string {
	const trimmed = (raw || '').trim();
	if (!trimmed) return 'Colorless';
	if (TYPE_KO_TO_EN[trimmed]) return TYPE_KO_TO_EN[trimmed];
	const cap = trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
	if (TYPE_EN_TO_KO[cap]) return cap;
	return trimmed;
}

export function localizeType(raw: string): string {
	const trimmed = (raw || '').trim();
	if (hasHangul(trimmed)) return trimmed;
	const en = normalizeEnergyType(trimmed);
	return TYPE_EN_TO_KO[en] ?? trimmed;
}

export function localizeSupertype(raw: string): string {
	if (hasHangul(raw)) return raw;
	return SUPERTYPE_KO[raw] ?? raw;
}

export function localizeSubtype(raw: string): string {
	if (hasHangul(raw)) return raw;
	return SUBTYPE_KO[raw] ?? raw;
}

export function localizeRarity(raw: string): string {
	if (!raw || hasHangul(raw)) return raw;
	const lower = raw.toLowerCase().trim();
	return RARITY_EN_TO_KO[lower] ?? raw;
}

export function localizeCardName(rawName: string): string {
	if (!rawName || hasHangul(rawName)) return rawName;
	const trimmed = rawName.trim();
	const lower = trimmed.toLowerCase();

	// 1. Exact trainer / special match
	if (TRAINER_EXACT_KO[lower]) {
		return TRAINER_EXACT_KO[lower];
	}

	// 2. Basic Energy pattern: "Basic Fire Energy" or "Fire Energy"
	const basicEnergyMatch = trimmed.match(/^(?:Basic\s+)?([A-Za-z]+)\s+Energy$/i);
	if (basicEnergyMatch) {
		const typeKo = localizeType(basicEnergyMatch[1]);
		if (hasHangul(typeKo)) {
			return trimmed.toLowerCase().startsWith('basic ')
				? `기본 ${typeKo} 에너지`
				: `${typeKo} 에너지`;
		}
	}

	// 3. Extract prefixes & suffixes around species name
	let working = trimmed;
	const prefixes: string[] = [];
	let megaFormSuffix = '';

	for (const [regex, koPrefix] of PREFIX_RULES) {
		if (regex.test(working)) {
			working = working.replace(regex, '');
			prefixes.push(koPrefix);
		}
	}

	const suffixes: string[] = [];
	let matchedSuffix = true;
	while (matchedSuffix) {
		matchedSuffix = false;
		for (const [regex, koSuffix] of SUFFIX_RULES) {
			if (regex.test(working)) {
				working = working.replace(regex, '');
				suffixes.unshift(koSuffix);
				matchedSuffix = true;
				break;
			}
		}
	}

	// Mega X / Y suffix (e.g. "Charizard X" or "Mewtwo-Y")
	const xyMatch = working.match(/[\s-]([XY])$/i);
	if (xyMatch && prefixes.some((p) => p.startsWith('메가'))) {
		megaFormSuffix = xyMatch[1].toUpperCase();
		working = working.replace(/[\s-][XY]$/i, '');
	}

	// Tag Team pattern: "Pikachu & Zekrom"
	if (working.includes(' & ')) {
		const parts = working.split(' & ').map((part) => localizeSpeciesToken(part.trim()));
		if (parts.some((p) => hasHangul(p))) {
			return `${prefixes.join('')}${parts.join(' & ')}${megaFormSuffix}${suffixes.join('')}`;
		}
	}

	const speciesKo = localizeSpeciesToken(working.trim());
	if (hasHangul(speciesKo)) {
		return `${prefixes.join('')}${speciesKo}${megaFormSuffix}${suffixes.join('')}`;
	}

	return trimmed;
}

function localizeSpeciesToken(token: string): string {
	const key = token
		.toLowerCase()
		.replace(/’/g, "'")
		.replace(/\s*\([^)]*\)\s*$/g, '')
		.trim();
	if (POKEMON_KO_MAP[key]) return POKEMON_KO_MAP[key];

	// Handle punctuation edge cases in PokéAPI CSV
	const normalized = key.replace(/\./g, '').replace(/-/g, ' ');
	for (const [en, ko] of Object.entries(POKEMON_KO_MAP)) {
		if (en.replace(/\./g, '').replace(/-/g, ' ') === normalized) {
			return ko;
		}
	}
	return token;
}

/** Localizes a TcgCard's display fields into Korean while keeping canonical English type keys for CSS shaders */
export function localizeTcgCard(card: TcgCard): TcgCard {
	const koName = localizeCardName(card.name);
	const koEvolvesFrom = card.evolvesFrom ? localizeCardName(card.evolvesFrom) : undefined;
	const canonicalTypes = (card.types ?? []).map((t) => normalizeEnergyType(t));

	return {
		...card,
		englishName: card.englishName ?? (!hasHangul(card.name) ? card.name : undefined),
		name: koName,
		types: canonicalTypes,
		evolvesFrom: koEvolvesFrom,
		rarity: localizeRarity(card.rarity),
		subtypes: card.subtypes.map((s) => s)
	};
}
