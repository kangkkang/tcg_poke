import { buildHoloProfile } from './holo-mapper';
import type { OpenedPack, PackCardPull, TcgCard, TcgSet } from './types';

const BASIC_ENERGIES: TcgCard[] = [
	{ type: 'Grass', ko: '기본 풀 에너지', num: '1', img: 'https://images.pokemontcg.io/swsh12pt5/152_hires.png' },
	{ type: 'Fire', ko: '기본 불꽃 에너지', num: '2', img: 'https://images.pokemontcg.io/swsh12pt5/153_hires.png' },
	{ type: 'Water', ko: '기본 물 에너지', num: '3', img: 'https://images.pokemontcg.io/swsh12pt5/154_hires.png' },
	{ type: 'Lightning', ko: '기본 번개 에너지', num: '4', img: 'https://images.pokemontcg.io/swsh12pt5/155_hires.png' },
	{ type: 'Psychic', ko: '기본 초 에너지', num: '5', img: 'https://images.pokemontcg.io/swsh12pt5/156_hires.png' },
	{ type: 'Fighting', ko: '기본 격투 에너지', num: '6', img: 'https://images.pokemontcg.io/swsh12pt5/157_hires.png' },
	{ type: 'Darkness', ko: '기본 악 에너지', num: '7', img: 'https://images.pokemontcg.io/swsh12pt5/158_hires.png' },
	{ type: 'Metal', ko: '기본 강철 에너지', num: '8', img: 'https://images.pokemontcg.io/swsh12pt5/159_hires.png' }
].map((e) => ({
	id: `basic-energy-${e.type.toLowerCase()}`,
	setId: 'energy',
	setName: '기본 에너지',
	name: e.ko,
	englishName: `Basic ${e.type} Energy`,
	detailsLoaded: true,
	number: e.num,
	supertype: 'Energy',
	subtypes: ['Basic'],
	types: [e.type],
	rarity: '커먼',
	images: { small: e.img.replace('_hires', ''), large: e.img },
	holo: {
		dataRarity: 'common',
		dataSubtypes: 'basic',
		dataSupertype: 'energy',
		isGallery: false,
		shaderLabel: '기본 에너지',
		tier: 1
	}
}));

export function getBasicEnergyPool(): TcgCard[] {
	return BASIC_ENERGIES;
}

function pickUniqueRandom<T>(pool: T[], count: number): T[] {
	if (pool.length === 0) return [];
	const copy = [...pool];
	const picked: T[] = [];
	while (picked.length < count && copy.length > 0) {
		const idx = Math.floor(Math.random() * copy.length);
		picked.push(copy.splice(idx, 1)[0]);
	}
	while (picked.length < count) {
		picked.push(pool[Math.floor(Math.random() * pool.length)]);
	}
	return picked;
}

function cloneAsReverseHolo(card: TcgCard): TcgCard {
	const holo = buildHoloProfile(
		{
			id: card.id,
			name: card.name,
			supertype: card.supertype,
			subtypes: card.subtypes,
			number: card.number,
			rarity: card.rarity,
			images: card.images
		},
		card.setId,
		{ forceReverseHolo: true }
	);
	return {
		...card,
		id: `${card.id}__rev`,
		rarity: `${card.rarity} (Reverse Holo)`,
		holo
	};
}

/**
 * Generates an authentic 10-card Pokémon TCG booster pack:
 * - 4 Commons
 * - 3 Uncommons
 * - 1 Basic Energy (crucial for building 60-card standard decks)
 * - 1 Reverse Holo / Illustration Gallery slot
 * - 1 Rare / Holo / Ultra / Secret Hit slot
 * - 2.5% chance of a "God Pack" (all 10 cards Tier 4+ Holo/Ultra/Secret)
 */
export function generateBoosterPack(
	set: TcgSet,
	setCards: TcgCard[],
	ownedIds: Set<string>,
	forceGodPack = false
): OpenedPack {
	const commons = setCards.filter((c) => c.holo.tier === 1 && c.supertype !== 'Energy');
	const uncommons = setCards.filter((c) => c.holo.tier === 2 && c.supertype !== 'Energy');
	const standardRares = setCards.filter((c) => c.holo.tier === 3);
	const ultraHits = setCards.filter((c) => c.holo.tier === 4);
	const superHits = setCards.filter((c) => c.holo.tier === 5);
	const secretHits = setCards.filter((c) => c.holo.tier === 6);
	const highTierAll = setCards.filter((c) => c.holo.tier >= 4);
	const isKoreanPocket = set.source === 'ko-pocket';

	const fallbackPool = setCards.length > 0 ? setCards : BASIC_ENERGIES;
	const isGodPack = (forceGodPack || Math.random() < 0.025) && highTierAll.length >= 3;
	const packId = `pack-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

	const pulls: PackCardPull[] = [];

	if (isGodPack) {
		const godCards = pickUniqueRandom(highTierAll, 10);
		godCards.forEach((card, index) => {
			pulls.push({
				instanceId: `${packId}-${index}`,
				slotIndex: index,
				slotKind: 'god-hit',
				card,
				revealed: false,
				isNew: !ownedIds.has(card.id)
			});
		});
		return {
			packId,
			set,
			openedAt: new Date().toISOString(),
			isGodPack: true,
			pulls
		};
	}

	// Slots 0..3: 4 Commons
	const pickedCommons = pickUniqueRandom(commons.length ? commons : fallbackPool, 4);
	pickedCommons.forEach((card) => {
		pulls.push({
			instanceId: `${packId}-${pulls.length}`,
			slotIndex: pulls.length,
			slotKind: 'common',
			card,
			revealed: false,
			isNew: !ownedIds.has(card.id)
		});
	});

	// Slots 4..6: 3 Uncommons
	const pickedUncommons = pickUniqueRandom(uncommons.length ? uncommons : fallbackPool, 3);
	pickedUncommons.forEach((card) => {
		pulls.push({
			instanceId: `${packId}-${pulls.length}`,
			slotIndex: pulls.length,
			slotKind: 'uncommon',
			card,
			revealed: false,
			isNew: !ownedIds.has(card.id)
		});
	});

	// Slot 7: Basic Energy (for standard sets) or Extra Uncommon/Trainer (for Korean Pocket sets)
	const slot7Card = isKoreanPocket
		? (uncommons.length ? uncommons : fallbackPool)[
				Math.floor(Math.random() * (uncommons.length || fallbackPool.length))
			]
		: BASIC_ENERGIES[Math.floor(Math.random() * BASIC_ENERGIES.length)];
	pulls.push({
		instanceId: `${packId}-${pulls.length}`,
		slotIndex: pulls.length,
		slotKind: isKoreanPocket ? 'uncommon' : 'energy',
		card: slot7Card,
		revealed: false,
		isNew: !ownedIds.has(slot7Card.id)
	});

	// Slot 8: Reverse Holo or Gallery Illustration Rare
	const galleryCards = setCards.filter(
		(c) => c.holo.isGallery || c.holo.dataRarity === 'trainer gallery rare holo'
	);
	let slot8Card: TcgCard;
	if (galleryCards.length > 0 && Math.random() < 0.25) {
		slot8Card = galleryCards[Math.floor(Math.random() * galleryCards.length)];
	} else {
		const revCandidates = setCards.filter((c) => c.holo.tier <= 2 && c.supertype !== 'Energy');
		const base = (revCandidates.length ? revCandidates : fallbackPool)[
			Math.floor(Math.random() * (revCandidates.length || fallbackPool.length))
		];
		slot8Card = base.holo.tier <= 2 ? cloneAsReverseHolo(base) : base;
	}
	pulls.push({
		instanceId: `${packId}-${pulls.length}`,
		slotIndex: pulls.length,
		slotKind: 'reverse-holo',
		card: slot8Card,
		revealed: false,
		isNew: !ownedIds.has(slot8Card.id)
	});

	// Slot 9: Main Rare+ Hit Slot
	const roll = Math.random();
	let hitPool: TcgCard[] = standardRares;
	if (roll < 0.07 && secretHits.length > 0) {
		hitPool = secretHits;
	} else if (roll < 0.24 && superHits.length > 0) {
		hitPool = superHits;
	} else if (roll < 0.52 && ultraHits.length > 0) {
		hitPool = ultraHits;
	} else if (standardRares.length > 0) {
		hitPool = standardRares;
	} else if (highTierAll.length > 0) {
		hitPool = highTierAll;
	} else {
		hitPool = fallbackPool;
	}

	const hitCard = hitPool[Math.floor(Math.random() * hitPool.length)];
	pulls.push({
		instanceId: `${packId}-${pulls.length}`,
		slotIndex: pulls.length,
		slotKind: 'hit',
		card: hitCard,
		revealed: false,
		isNew: !ownedIds.has(hitCard.id)
	});

	return {
		packId,
		set,
		openedAt: new Date().toISOString(),
		isGodPack: false,
		pulls
	};
}
