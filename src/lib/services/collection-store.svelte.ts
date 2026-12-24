import { isCardLocked, isSetLocked } from '#lib/domain/booster-pack-catalog';
import {
	getDeckFormatSpec,
	isBasicEnergyCard,
	isUltraAceTrapCard,
	validateDeckByFormat
} from '#lib/domain/deck-validator';
import { localizeTcgCard } from '#lib/domain/ko-translator';
import {
	computeLevelFromTotalExp,
	getCanonicalRebalancedCard,
	getHighestUnlockedLeague,
	getStarterDeckPackages,
	getTrainerTitle,
	LEAGUE_CONFIGS
} from '#lib/domain/leveling-system';
import { getBasicEnergyPool } from '#lib/domain/pack-engine';
import { getTacticalCanonicalCard } from '#lib/domain/tactical-catalog';
import type {
	BattleLeagueId,
	Deck60,
	DeckFormat,
	MetaDeckDetail,
	OpenedPack,
	OwnedCardEntry,
	StarterArchetypeId,
	TcgCard,
	TrainerProgressionState
} from '#lib/domain/types';

const browser = typeof window !== 'undefined';
const STORAGE_KEY = 'pocket_holo_tcg_state_v2_ko';
const LEGACY_STORAGE_KEY = 'pocket_holo_tcg_state_v1';

interface PersistedState {
	packCredits: number;
	craftDust: number;
	totalPacksOpened: number;
	owned: Record<string, OwnedCardEntry>;
	decks: Deck60[];
	activeDeckId: string;
	progression?: TrainerProgressionState;
}

const CRAFT_COST_BY_TIER: Record<number, number> = {
	1: 40,
	2: 80,
	3: 200,
	4: 500,
	5: 1000,
	6: 1800
};

const DISENCHANT_VALUE_BY_TIER: Record<number, number> = {
	1: 10,
	2: 20,
	3: 60,
	4: 150,
	5: 320,
	6: 600
};

function createInitialDecks(): Deck60[] {
	const now = new Date().toISOString();
	return [
		{
			id: 'deck-pocket-starter',
			name: '나의 20장 공식 배틀 덱',
			format: 'pocket20',
			cards: {},
			updatedAt: now
		}
	];
}

function createDefaultProgression(): TrainerProgressionState {
	return {
		level: 1,
		exp: 0,
		starterChosen: null,
		unlockedStarterPacks: [],
		claimedMilestones: [],
		battlesPlayed: 0,
		battlesWon: 0
	};
}

class CollectionStore {
	packCredits = $state(10);
	craftDust = $state(600);
	totalPacksOpened = $state(0);
	owned = $state<Record<string, OwnedCardEntry>>({});
	decks = $state<Deck60[]>(createInitialDecks());
	activeDeckId = $state('deck-pocket-starter');
	inspectedCard = $state<TcgCard | null>(null);
	inspectedContext = $state<'collection' | 'battle'>('collection');
	progression = $state<TrainerProgressionState>(createDefaultProgression());
	showStarterModal = $state(false);
	levelUpBanner = $state<string | null>(null);

	constructor() {
		if (browser) {
			this.hydrate();
		}
	}

	private hydrate() {
		try {
			const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
			if (!raw) {
				this.seedBasicEnergies();
				this.showStarterModal = true;
				return;
			}
			const parsed: PersistedState = JSON.parse(raw);
			this.packCredits = parsed.packCredits ?? 10;
			this.craftDust = parsed.craftDust ?? 600;
			this.totalPacksOpened = parsed.totalPacksOpened ?? 0;

			// Migrate any previously English-named cards & sync canonical rebalanced card stats
			const migratedOwned: Record<string, OwnedCardEntry> = {};
			for (const [id, entry] of Object.entries(parsed.owned ?? {})) {
				const canonical = getCanonicalRebalancedCard(id) ?? getTacticalCanonicalCard(id);
				migratedOwned[id] = {
					...entry,
					card: canonical
						? id.endsWith('__rev')
							? { ...canonical, id, rarity: entry.card.rarity, holo: entry.card.holo }
							: canonical
						: entry.card.cardSource === 'ko-pocket'
							? entry.card
							: localizeTcgCard(entry.card)
				};
			}
			this.owned = migratedOwned;

			const filteredDecks = (parsed.decks ?? [])
				.filter((d) => d.id !== 'deck-standard-starter' && !d.id.startsWith('deck-theme-'))
				.map((d) => ({
					...d,
					format: 'pocket20' as DeckFormat
				}));
			this.decks = filteredDecks.length ? filteredDecks : createInitialDecks();
			this.activeDeckId = this.decks.some((d) => d.id === parsed.activeDeckId)
				? parsed.activeDeckId
				: this.decks[0].id;
			this.progression = {
				...createDefaultProgression(),
				...(parsed.progression ?? {})
			};
			this.progression.level = computeLevelFromTotalExp(this.progression.exp).level;
			this.seedBasicEnergies();
			this.migrateStarterDecksToV2();
			if (!this.progression.starterChosen) {
				this.showStarterModal = true;
			}
		} catch {
			this.seedBasicEnergies();
			this.showStarterModal = true;
		}
	}

	private migrateStarterDecksToV2() {
		const packages = getStarterDeckPackages();
		const now = new Date().toISOString();
		if (this.totalPacksOpened === 0) {
			const legacyStarterHighIds = [
				'A1-230', 'A1-232', 'A1-227', 'A1-034', 'A1-035', 'A1-054', 'A1-055', 'A1-002', 'A1-003',
				'A1-044', 'A1-046', 'A1-079', 'A1-083', 'A1-024', 'A1-025', 'A1-026',
				'A1-219', 'A1-220', 'A1-221', 'P-A-007',
				'flip-vulpix', 'flip-psyduck', 'flip-bulbasaur'
			];
			for (const rid of legacyStarterHighIds) {
				delete this.owned[rid];
			}
		}
		for (const pkg of packages) {
			const deckId = `starter-rookie-${pkg.id}`;
			const existingIdx = this.decks.findIndex((d) => d.id === deckId);
			if (existingIdx < 0 && !this.progression.unlockedStarterPacks.includes(pkg.id)) continue;

			const nextCards: Record<string, number> = {};
			for (const item of pkg.entries) {
				nextCards[item.card.id] = (nextCards[item.card.id] ?? 0) + item.qty;
				if (!isBasicEnergyCard(item.card)) {
					const cur = this.owned[item.card.id];
					this.owned[item.card.id] = {
						card: item.card,
						count: Math.max(cur?.count ?? 0, item.qty),
						firstObtainedAt: cur?.firstObtainedAt ?? now
					};
				}
			}
			if (existingIdx >= 0) {
				this.decks[existingIdx] = {
					...this.decks[existingIdx],
					name: pkg.deckTitle,
					format: 'pocket20',
					cards: nextCards
				};
			}
		}
		this.persist();
	}

	private seedBasicEnergies() {
		for (const energy of getBasicEnergyPool()) {
			this.owned[energy.id] = {
				card: energy,
				count: Math.max(this.owned[energy.id]?.count ?? 0, 20),
				firstObtainedAt: this.owned[energy.id]?.firstObtainedAt ?? new Date().toISOString()
			};
		}
	}

	persist() {
		if (!browser) return;
		const payload: PersistedState = {
			packCredits: this.packCredits,
			craftDust: this.craftDust,
			totalPacksOpened: this.totalPacksOpened,
			owned: this.owned,
			decks: this.decks,
			activeDeckId: this.activeDeckId,
			progression: this.progression
		};
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
		} catch {
			// Quota safeguard
		}
	}

	get levelProgress() {
		return computeLevelFromTotalExp(this.progression.exp);
	}

	get trainerLevel(): number {
		return this.levelProgress.level;
	}

	get trainerTitle(): string {
		return getTrainerTitle(this.trainerLevel);
	}

	get highestUnlockedLeague() {
		return getHighestUnlockedLeague(this.trainerLevel);
	}

	dismissLevelBanner() {
		this.levelUpBanner = null;
	}

	openStarterLab() {
		this.showStarterModal = true;
	}

	closeStarterLab() {
		this.showStarterModal = false;
	}

	grantExp(amount: number, reasonLabel = ''): {
		leveledUp: boolean;
		prevLevel: number;
		newLevel: number;
		milestoneNotice?: string;
	} {
		const prevLevel = this.trainerLevel;
		this.progression.exp = Math.max(0, this.progression.exp + Math.floor(amount));
		const newLevel = computeLevelFromTotalExp(this.progression.exp).level;
		this.progression.level = newLevel;

		let milestoneNotice: string | undefined;
		if (newLevel > prevLevel) {
			const levelsGained = newLevel - prevLevel;
			this.packCredits += levelsGained;
			this.craftDust += levelsGained * 50;
			milestoneNotice = `🎉 트레이너 Lv.${newLevel} 달성! 팩 티켓 +${levelsGained}장 · 제작 가루 +${levelsGained * 50}✦ 획득!`;
			this.levelUpBanner = milestoneNotice;
		} else if (reasonLabel) {
			// Keep silent or lightweight
		}

		this.persist();
		return { leveledUp: newLevel > prevLevel, prevLevel, newLevel, milestoneNotice };
	}

	private grantCardBundle(entries: { card: TcgCard; qty: number }[]) {
		const now = new Date().toISOString();
		for (const item of entries) {
			if (isBasicEnergyCard(item.card)) continue;
			const existing = this.owned[item.card.id];
			if (existing) {
				existing.count += item.qty;
			} else {
				this.owned[item.card.id] = {
					card: item.card,
					count: item.qty,
					firstObtainedAt: now
				};
			}
		}
	}

	/**
	 * 오박사 연구소에서 관동 스타팅 3종(파이리·꼬부기·이상해씨) 20장 루키 덱 수령
	 */
	claimStarterDeck(archetypeId: StarterArchetypeId): Deck60 | null {
		const pkg = getStarterDeckPackages().find((p) => p.id === archetypeId);
		if (!pkg) return null;

		const isFirstTime = this.progression.starterChosen === null;
		this.progression.starterChosen = archetypeId;
		if (!this.progression.unlockedStarterPacks.includes(archetypeId)) {
			this.progression.unlockedStarterPacks.push(archetypeId);
			this.grantCardBundle(pkg.entries);
		}

		const now = new Date().toISOString();
		const deckCards: Record<string, number> = {};
		for (const item of pkg.entries) {
			deckCards[item.card.id] = (deckCards[item.card.id] ?? 0) + item.qty;
		}

		const deckId = `starter-rookie-${archetypeId}`;
		const starterDeck: Deck60 = {
			id: deckId,
			name: pkg.deckTitle,
			format: 'pocket20',
			archetypeSlug: archetypeId,
			cards: deckCards,
			updatedAt: now
		};

		const existingIdx = this.decks.findIndex((d) => d.id === deckId);
		if (existingIdx >= 0) {
			this.decks[existingIdx] = starterDeck;
		} else {
			this.decks = [starterDeck, ...this.decks];
		}
		this.activeDeckId = deckId;
		this.showStarterModal = false;

		if (isFirstTime) {
			this.packCredits += 3;
			this.grantExp(40, '오박사 스타터 선택');
			this.levelUpBanner = `${pkg.emoji} 오박사 선물: '${pkg.deckTitle}'과 정착 보너스 팩 티켓 +3장이 지급되었습니다!`;
		}
		this.persist();
		return starterDeck;
	}



	/**
	 * 배틀 종료 시 EXP 정산
	 */
	recordBattleOutcome(leagueId: BattleLeagueId, didWin: boolean): {
		gainedExp: number;
		leveledUp: boolean;
		newLevel: number;
		milestoneNotice?: string;
	} {
		const cfg = LEAGUE_CONFIGS[leagueId];
		const gainedExp = didWin ? cfg.winExp : cfg.lossExp;
		this.progression.battlesPlayed += 1;
		if (didWin) this.progression.battlesWon += 1;
		const res = this.grantExp(gainedExp, didWin ? '배틀 승리' : '배틀 완주');
		return {
			gainedExp,
			leveledUp: res.leveledUp,
			newLevel: res.newLevel,
			milestoneNotice: res.milestoneNotice
		};
	}


	/**
	 * 활성 덱이 목표 리그 포맷과 호환되어 실제 배틀에 투입 가능한 경우 카드 배열로 실체화
	 */
	getPlayableCardsForLeague(leagueId: BattleLeagueId): {
		ready: boolean;
		deckName: string;
		cards: TcgCard[];
		reason?: string;
	} {
		const cfg = LEAGUE_CONFIGS[leagueId];
		// 우선 현재 선택 덱 확인 -> 아니면 해당 포맷의 완성된 다른 보유 덱 탐색
		const candidates = [
			this.activeDeck,
			...this.decks.filter((d) => d.id !== this.activeDeck?.id)
		].filter((d): d is Deck60 => Boolean(d) && d.format === cfg.format);

		const lookup = new Map<string, TcgCard>();
		for (const entry of Object.values(this.owned)) {
			lookup.set(entry.card.id, entry.card);
		}

		for (const cand of candidates) {
			const val = validateDeckByFormat(cand, lookup, cfg.format);
			if (val.valid) {
				const list: TcgCard[] = [];
				let seq = 0;
				for (const [cid, qty] of Object.entries(cand.cards)) {
					const baseCard = lookup.get(cid);
					if (!baseCard || qty <= 0) continue;
					for (let i = 0; i < qty; i += 1) {
						seq += 1;
						list.push({ ...baseCard, id: `${baseCard.id}#u${seq}` });
					}
				}
				return { ready: true, deckName: cand.name, cards: list };
			}
		}

		return {
			ready: false,
			deckName: this.activeDeck?.name ?? '미완성 덱',
			cards: [],
			reason: `보유 덱 중 완성된 ${cfg.deckSize}장 덱이 없습니다.`
		};
	}

	get ownedCardList(): OwnedCardEntry[] {
		return Object.values(this.owned).sort((a, b) => {
			if (b.card.holo.tier !== a.card.holo.tier) {
				return b.card.holo.tier - a.card.holo.tier;
			}
			return a.card.name.localeCompare(b.card.name, 'ko');
		});
	}

	get uniqueOwnedCount(): number {
		return Object.keys(this.owned).filter((id) => !id.startsWith('basic-energy-')).length;
	}

	get totalOwnedCopies(): number {
		return Object.values(this.owned)
			.filter((e) => !e.card.id.startsWith('basic-energy-'))
			.reduce((sum, e) => sum + e.count, 0);
	}

	get ownedIdSet(): Set<string> {
		return new Set(Object.keys(this.owned));
	}

	get activeDeck(): Deck60 {
		return this.decks.find((d) => d.id === this.activeDeckId) ?? this.decks[0];
	}

	get activeDeckFormat(): DeckFormat {
		return this.activeDeck?.format ?? 'pocket20';
	}

	get activeDeckValidation() {
		const lookup = new Map<string, TcgCard>();
		for (const entry of Object.values(this.owned)) {
			lookup.set(entry.card.id, entry.card);
		}
		return validateDeckByFormat(this.activeDeck, lookup, this.activeDeckFormat);
	}

	selectDeck(deckId: string) {
		if (this.decks.some((d) => d.id === deckId)) {
			this.activeDeckId = deckId;
			this.persist();
		}
	}

	setActiveDeckFormat(format: DeckFormat) {
		const deck = this.activeDeck;
		if (!deck) return;
		deck.format = format;
		deck.updatedAt = new Date().toISOString();
		this.persist();
	}

	createNewDeck(name: string, format: DeckFormat = 'pocket20'): Deck60 {
		const created: Deck60 = {
			id: `deck-${Date.now()}`,
			name: name.trim() || '새 20장 배틀 덱',
			format,
			cards: {},
			updatedAt: new Date().toISOString()
		};
		this.decks = [created, ...this.decks];
		this.activeDeckId = created.id;
		this.persist();
		return created;
	}

	renameActiveDeck(newName: string) {
		const trimmed = newName.trim();
		if (!trimmed) return;
		this.activeDeck.name = trimmed;
		this.activeDeck.updatedAt = new Date().toISOString();
		this.persist();
	}

	deleteDeck(deckId: string): boolean {
		if (this.decks.length <= 1) return false;
		const next = this.decks.filter((d) => d.id !== deckId);
		if (next.length === this.decks.length) return false;
		this.decks = next;
		if (this.activeDeckId === deckId) {
			this.activeDeckId = this.decks[0].id;
		}
		this.persist();
		return true;
	}

	/**
	 * pokemontcgpocket.app의 20장 대회 추천 덱을 바인더에 자동 지급하고 즉시 활성 덱으로 장착!
	 */
	importMetaDeck(detail: MetaDeckDetail): Deck60 {
		const now = new Date().toISOString();
		const deckCards: Record<string, number> = {};

		for (const entry of detail.cards) {
			const copies = Math.max(1, Math.min(2, entry.copies));
			deckCards[entry.card.id] = (deckCards[entry.card.id] ?? 0) + copies;

			const existing = this.owned[entry.card.id];
			if (existing) {
				existing.count = Math.max(existing.count, copies);
			} else {
				this.owned[entry.card.id] = {
					card: entry.card,
					count: copies,
					firstObtainedAt: now
				};
			}
		}

		const deckId = `meta-${detail.slug}`;
		const existingIdx = this.decks.findIndex((d) => d.id === deckId);
		const importedDeck: Deck60 = {
			id: deckId,
			name: `[대회덱] ${detail.nameKo}`,
			format: 'pocket20',
			archetypeSlug: detail.slug,
			cards: deckCards,
			updatedAt: now
		};

		if (existingIdx >= 0) {
			this.decks[existingIdx] = importedDeck;
		} else {
			this.decks = [importedDeck, ...this.decks];
		}

		this.activeDeckId = deckId;
		this.persist();
		return importedDeck;
	}

	enrichCardDetail(enriched: TcgCard) {
		if (this.owned[enriched.id]) {
			this.owned[enriched.id].card = enriched;
			this.persist();
		}
		if (this.inspectedCard && this.inspectedCard.id.split('#')[0] === enriched.id) {
			const prev = this.inspectedCard as TcgCard & { tactical?: unknown };
			this.inspectedCard = {
				...enriched,
				id: prev.id,
				...(prev.tactical ? { tactical: prev.tactical } : {})
			} as TcgCard;
		}
	}

	claimFreePacks(amount = 5) {
		this.packCredits += amount;
		this.persist();
	}

	consumePackAndRegister(pack: OpenedPack): boolean {
		if (this.packCredits < 1) return false;
		if (isSetLocked(pack.set.id)) return false;
		this.packCredits -= 1;
		this.totalPacksOpened += 1;

		const now = new Date().toISOString();
		let newDiscoveries = 0;
		for (const pull of pack.pulls) {
			const existing = this.owned[pull.card.id];
			if (existing) {
				existing.count += 1;
			} else {
				newDiscoveries += 1;
				this.owned[pull.card.id] = {
					card: pull.card,
					count: 1,
					firstObtainedAt: now
				};
			}
		}
		// 팩 개봉 기본 +35 EXP + 신규 도감 등록당 +8 EXP (최대 +115 EXP/팩)
		this.grantExp(35 + newDiscoveries * 8, '부스터 팩 개봉');
		this.persist();
		return true;
	}

	getCraftCost(card: TcgCard): number {
		return CRAFT_COST_BY_TIER[card.holo.tier] ?? 200;
	}

	getDisenchantValue(card: TcgCard): number {
		return DISENCHANT_VALUE_BY_TIER[card.holo.tier] ?? 20;
	}

	craftCard(card: TcgCard): boolean {
		if (isCardLocked(card)) return false;
		const cost = this.getCraftCost(card);
		if (this.craftDust < cost) return false;
		this.craftDust -= cost;
		const existing = this.owned[card.id];
		if (existing) {
			existing.count += 1;
		} else {
			this.owned[card.id] = {
				card,
				count: 1,
				firstObtainedAt: new Date().toISOString()
			};
		}
		this.persist();
		return true;
	}

	disenchantExtras(): number {
		let gained = 0;
		for (const [id, entry] of Object.entries(this.owned)) {
			if (id.startsWith('basic-energy-')) continue;
			if (entry.count > 4) {
				const extra = entry.count - 4;
				gained += extra * this.getDisenchantValue(entry.card);
				entry.count = 4;
			}
		}
		if (gained > 0) {
			this.craftDust += gained;
			this.persist();
		}
		return gained;
	}

	addCardToDeck(card: TcgCard): { ok: boolean; reason?: string } {
		const ownedQty = this.owned[card.id]?.count ?? 0;
		const deck = this.activeDeck;
		const format = deck.format ?? 'pocket20';
		const spec = getDeckFormatSpec(format);
		const targetTotal = spec.targetSize;
		const maxSameName = spec.maxCopiesPerName;

		const currentQty = deck.cards[card.id] ?? 0;
		const isBasicEnergy = isBasicEnergyCard(card);

		if (!isBasicEnergy && currentQty >= ownedQty) {
			return { ok: false, reason: '보유한 카드 수량을 초과했습니다.' };
		}
		const total = Object.values(deck.cards).reduce((s, n) => s + n, 0);
		if (total >= targetTotal) {
			return { ok: false, reason: `이미 ${targetTotal}장이 모두 채워졌습니다.` };
		}
		if (isUltraAceTrapCard(card)) {
			let ultraInDeck = 0;
			for (const [cid, q] of Object.entries(deck.cards)) {
				if (q <= 0) continue;
				const c = this.owned[cid]?.card ?? (cid === card.id ? card : undefined);
				if (c && isUltraAceTrapCard(c)) {
					ultraInDeck += q;
				}
			}
			if (ultraInDeck >= 1) {
				return {
					ok: false,
					reason: 'ACE 울트라 함정 카드는 덱 전체에 최대 1장만 넣을 수 있습니다.'
				};
			}
		}
		if (!isBasicEnergy) {
			let sameNameTotal = 0;
			for (const [cid, q] of Object.entries(deck.cards)) {
				const c = this.owned[cid]?.card;
				if (c && c.name === card.name) sameNameTotal += q;
			}
			if (sameNameTotal >= maxSameName) {
				return {
					ok: false,
					reason: `동일 이름 카드(${card.name})는 현재 덱 규격에서 최대 ${maxSameName}장까지만 가능합니다.`
				};
			}
		}
		deck.cards[card.id] = currentQty + 1;
		deck.updatedAt = new Date().toISOString();
		this.persist();
		return { ok: true };
	}

	removeCardFromDeck(cardId: string) {
		const deck = this.activeDeck;
		const current = deck.cards[cardId] ?? 0;
		if (current <= 1) {
			delete deck.cards[cardId];
		} else {
			deck.cards[cardId] = current - 1;
		}
		deck.updatedAt = new Date().toISOString();
		this.persist();
	}

	clearActiveDeck() {
		this.activeDeck.cards = {};
		this.activeDeck.updatedAt = new Date().toISOString();
		this.persist();
	}

	inspect(card: TcgCard | null, context: 'collection' | 'battle' = 'collection') {
		this.inspectedCard = card;
		if (card) {
			this.inspectedContext = context;
		}
	}
}

export const collectionStore = new CollectionStore();
