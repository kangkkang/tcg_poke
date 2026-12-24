import { estimateStandardCardCp } from './tactical-catalog';
import { TACTICAL_CP_CAPS } from './tactical-types';
import type { Deck60, DeckFormat, DeckValidationResult, TcgCard } from './types';

export const POCKET_DECK_SIZE = 20;
export const POCKET_MAX_COPIES_PER_NAME = 2;
export const DECK_CP_CAP = TACTICAL_CP_CAPS.rookie20.cpCap;

export function getDeckFormatSpec(_format?: DeckFormat): {
	targetSize: number;
	maxCopiesPerName: number;
	prizeCount: number;
	label: string;
	shortLabel: string;
} {
	return {
		targetSize: POCKET_DECK_SIZE,
		maxCopiesPerName: POCKET_MAX_COPIES_PER_NAME,
		prizeCount: 3,
		label: '공식 20장 배틀 덱',
		shortLabel: '20장 공식'
	};
}

export function isBasicEnergyCard(card: TcgCard): boolean {
	return (
		card.supertype === 'Energy' &&
		(card.id.startsWith('basic-energy-') ||
			card.subtypes.includes('Basic') ||
			card.subtypes.includes('기본') ||
			card.name.startsWith('기본 ') ||
			card.name.startsWith('Basic '))
	);
}

export function isUltraAceTrapCard(card: TcgCard): boolean {
	const tactical = (
		card as TcgCard & {
			tactical?: { kind?: string; trapTier?: string; aceLimitOne?: boolean };
		}
	).tactical;
	return Boolean(
		tactical?.aceLimitOne ||
			tactical?.trapTier === 'ultra' ||
			card.subtypes.includes('울트라 함정')
	);
}

/**
 * Validates 'pocket20' (20장 공식 덱: 정확히 20장, 기본 포켓몬 1장+, 동일 이름 2장 제한·기본 에너지 무제한, 찬란한/ACE SPEC/ACE 울트라 함정 1장 제한)
 */
export function validateDeckByFormat(
	deck: Deck60,
	cardLookup: Map<string, TcgCard>,
	overrideFormat?: DeckFormat
): DeckValidationResult {
	const format: DeckFormat = overrideFormat ?? deck.format ?? 'pocket20';
	const spec = getDeckFormatSpec(format);
	const { targetSize, maxCopiesPerName } = spec;

	let totalCards = 0;
	let totalCp = 0;
	let basicPokemonCount = 0;
	let pokemonCount = 0;
	let trainerCount = 0;
	let energyCount = 0;
	let radiantCount = 0;
	let aceSpecCount = 0;
	let ultraTrapCount = 0;

	const countByName = new Map<string, { count: number; isBasicEnergy: boolean }>();
	const errors: string[] = [];

	for (const [cardId, qty] of Object.entries(deck.cards)) {
		if (qty <= 0) continue;
		const card = cardLookup.get(cardId);
		totalCards += qty;
		if (!card) continue;
		totalCp += estimateStandardCardCp(card) * qty;

		const isBasicEnergy = isBasicEnergyCard(card);

		if (card.supertype === 'Pokémon') {
			pokemonCount += qty;
			if (
				card.subtypes.includes('Basic') ||
				card.subtypes.includes('기본') ||
				(!card.evolvesFrom &&
					!card.subtypes.some((s) => s.includes('Stage') || s.includes('진화')))
			) {
				basicPokemonCount += qty;
			}
			if (card.subtypes.includes('Radiant') || card.name.startsWith('찬란한 ')) {
				radiantCount += qty;
			}
		} else if (card.supertype === 'Trainer') {
			trainerCount += qty;
		} else if (card.supertype === 'Energy') {
			energyCount += qty;
		}

		if (card.subtypes.includes('ACE SPEC') || card.rarity.toLowerCase().includes('ace spec')) {
			aceSpecCount += qty;
		}
		if (isUltraAceTrapCard(card)) {
			ultraTrapCount += qty;
		}

		const prev = countByName.get(card.name) ?? { count: 0, isBasicEnergy };
		countByName.set(card.name, {
			count: prev.count + qty,
			isBasicEnergy: prev.isBasicEnergy && isBasicEnergy
		});
	}

	if (totalCards !== targetSize) {
		errors.push(`${spec.label}은 정확히 ${targetSize}장이어야 합니다 (현재 ${totalCards}장).`);
	}
	if (basicPokemonCount < 1) {
		errors.push('배틀 시작을 위해 기본 포켓몬이 최소 1장 이상 포함되어야 합니다.');
	}
	for (const [name, info] of countByName.entries()) {
		if (!info.isBasicEnergy && info.count > maxCopiesPerName) {
			errors.push(
				`동일 이름 카드 '${name}'은 최대 ${maxCopiesPerName}장까지만 넣을 수 있습니다 (현재 ${info.count}장).`
			);
		}
	}
	if (totalCp > DECK_CP_CAP) {
		errors.push(`덱 CP는 ${DECK_CP_CAP}까지입니다 (현재 ${totalCp} CP).`);
	}
	if (radiantCount > 1) {
		errors.push(`찬란한 포켓몬은 덱에 1장만 포함할 수 있습니다 (현재 ${radiantCount}장).`);
	}
	if (aceSpecCount > 1) {
		errors.push(`ACE SPEC 카드는 덱에 1장만 포함할 수 있습니다 (현재 ${aceSpecCount}장).`);
	}
	if (ultraTrapCount > 1) {
		errors.push(
			`ACE 울트라 함정 카드는 덱 전체에 최대 1장만 포함할 수 있습니다 (현재 ${ultraTrapCount}장).`
		);
	}

	return {
		valid: errors.length === 0,
		format,
		targetSize,
		maxCopiesPerName,
		totalCards,
		totalCp,
		cpCap: DECK_CP_CAP,
		basicPokemonCount,
		pokemonCount,
		trainerCount,
		energyCount,
		errors
	};
}

export function validateStandardDeck60(
	deck: Deck60,
	cardLookup: Map<string, TcgCard>
): DeckValidationResult {
	return validateDeckByFormat(deck, cardLookup, deck.format ?? 'pocket20');
}
