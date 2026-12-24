export type EnergyType =
	| 'Colorless'
	| 'Darkness'
	| 'Dragon'
	| 'Fairy'
	| 'Fighting'
	| 'Fire'
	| 'Grass'
	| 'Lightning'
	| 'Metal'
	| 'Psychic'
	| 'Water';

export type CardSupertype = 'Pokémon' | 'Trainer' | 'Energy';

export interface CardAbility {
	name: string;
	text: string;
	type: string;
}

export interface CardAttack {
	name: string;
	cost: string[];
	convertedEnergyCost: number;
	damage: string;
	text?: string;
}

export interface TypeModifier {
	type: string;
	value: string;
}

export interface HoloProfile {
	/** Normalized poke-holo compatible data-rarity attribute */
	dataRarity: string;
	/** Normalized data-subtypes string */
	dataSubtypes: string;
	/** Normalized data-supertype string */
	dataSupertype: string;
	/** Whether card is part of Trainer / Galarian Gallery */
	isGallery: boolean;
	/** Human-readable holo shader label for UI badges */
	shaderLabel: string;
	/** Rarity tier (1 = Common ... 6 = Secret/Hyper) for pack aura & sorting */
	tier: 1 | 2 | 3 | 4 | 5 | 6;
	/** Optional dedicated high-res foil & mask URLs from poke-holo CDN */
	foilUrl?: string;
	maskUrl?: string;
}

/**
 * Master TCG Card model supporting both full 60-card standard battle mechanics
 * and poke-holo holographic shader metadata.
 */
export interface TcgCard {
	id: string;
	setId: string;
	setName: string;
	name: string;
	englishName?: string;
	cardSource?: 'ko-pocket' | 'global-tcg' | 'poke-holo';
	detailsLoaded?: boolean;
	trainerEffect?: string;
	number: string;
	supertype: CardSupertype;
	subtypes: string[];
	hp?: number;
	types: string[];
	evolvesFrom?: string;
	evolvesTo?: string[];
	rules?: string[];
	abilities?: CardAbility[];
	attacks?: CardAttack[];
	weaknesses?: TypeModifier[];
	resistances?: TypeModifier[];
	retreatCost?: string[];
	convertedRetreatCost?: number;
	rarity: string;
	artist?: string;
	flavorText?: string;
	regulationMark?: string;
	/** 이 카드가 나오는 부스터 팩 id. 없으면 확장팩의 모든 팩에서 나옴 */
	boosterIds?: string[];
	legalities?: {
		unlimited?: string;
		standard?: string;
		expanded?: string;
	};
	images: {
		small: string;
		large: string;
	};
	holo: HoloProfile;
}

export interface BoosterPackVariant {
	id: string;
	setId: string;
	name: string;
	subLabel?: string;
	packImage: string;
}

export interface TcgSet {
	id: string;
	name: string;
	englishName?: string;
	source?: 'ko-pocket' | 'global-tcg';
	series: string;
	printedTotal: number;
	total: number;
	ptcgoCode?: string;
	releaseDate: string;
	packImage?: string;
	boosters?: BoosterPackVariant[];
	legalities?: {
		unlimited?: string;
		standard?: string;
		expanded?: string;
	};
	images: {
		symbol: string;
		logo: string;
	};
}

export type DeckFormat = 'pocket20';

export type StarterArchetypeId = 'charmander' | 'squirtle' | 'bulbasaur';

export type BattleLeagueId = 'rookie20';

export interface TrainerProgressionState {
	level: number;
	exp: number;
	starterChosen: StarterArchetypeId | null;
	unlockedStarterPacks: string[];
	claimedMilestones: string[];
	battlesPlayed: number;
	battlesWon: number;
}

export interface PokemonDeckSpeciesItem {
	slug: string;
	name: string;
	themeCardId: string;
	builds: number;
	totalBuilds: number;
	lists: number;
	examples: string[];
	image: string;
	historical: boolean;
}

export interface MetaDeckSummary {
	id: string;
	slug: string;
	nameKo: string;
	nameEn: string;
	deckCount: number;
	metaShare: number;
	winRate: number;
	games: number;
	bestPlacement?: number;
	tournamentCount?: number;
	previewImages: string[];
	partner?: string;
}

export interface MetaDeckCardEntry {
	cardId: string;
	routeLocalId: string;
	setId: string;
	number: string;
	nameKo: string;
	nameEn: string;
	category: 'pokemon' | 'trainer';
	copies: number;
	inclusionRate: number;
	averageCopies: number;
	role: 'core' | 'flex';
	imageSmall: string;
	imageLarge: string;
	card: TcgCard;
}

export interface MetaDeckMatchup {
	opponentSlug: string;
	opponentName: string;
	winRate: number;
	games: number;
	recordText: string;
}

export interface MetaDeckDetail {
	id: string;
	slug: string;
	nameKo: string;
	nameEn: string;
	deckCount: number;
	metaShare: number;
	winRate: number;
	games: number;
	bestPlacement?: number;
	tournamentCount?: number;
	dataWindow?: string;
	cards: MetaDeckCardEntry[];
	matchups: MetaDeckMatchup[];
}

export interface PokemonSpeciesDecksDetail {
	slug: string;
	speciesName: string;
	totalLists: number;
	windowText?: string;
	builds: MetaDeckSummary[];
}

export type PackSlotKind = 'common' | 'uncommon' | 'reverse-holo' | 'energy' | 'hit' | 'god-hit';

export interface PackCardPull {
	instanceId: string;
	slotIndex: number;
	slotKind: PackSlotKind;
	card: TcgCard;
	revealed: boolean;
	isNew: boolean;
}

export interface OpenedPack {
	packId: string;
	set: TcgSet;
	booster?: BoosterPackVariant;
	openedAt: string;
	isGodPack: boolean;
	pulls: PackCardPull[];
}

export interface OwnedCardEntry {
	card: TcgCard;
	count: number;
	firstObtainedAt: string;
}

export interface Deck60 {
	id: string;
	name: string;
	format?: DeckFormat;
	archetypeSlug?: string;
	cards: Record<string, number>;
	updatedAt: string;
}

export interface DeckValidationResult {
	valid: boolean;
	format: DeckFormat;
	targetSize: number;
	maxCopiesPerName: number;
	totalCards: number;
	basicPokemonCount: number;
	pokemonCount: number;
	trainerCount: number;
	energyCount: number;
	errors: string[];
}
