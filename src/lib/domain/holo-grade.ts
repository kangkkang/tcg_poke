import type { TcgCard } from './types';

export type HoloGrade = 'base' | 'rare' | 'gold' | 'prism';

const RULE_BOX_SUBTYPES = ['ex', 'v', 'vmax', 'vstar', 'gx'];

export function isRuleBoxCard(card: TcgCard): boolean {
	return (
		card.subtypes?.some((s) => RULE_BOX_SUBTYPES.includes(s.toLowerCase())) ||
		/\b(ex|VMAX|VSTAR|GX|V)$/i.test(card.name)
	);
}

export function isFullArtCard(card: TcgCard): boolean {
	return (
		Boolean(card.holo?.isGallery) ||
		/^[★👑]|왕관|illustration|special art|rainbow|gold/iu.test(card.rarity || '')
	);
}

/** 홀로그램 받침, 입자, 등장 연출을 정하는 등급 */
export function getHoloGrade(card: TcgCard): HoloGrade {
	const rarity = card.rarity || '';
	if (isFullArtCard(card) || /색이 다른|shiny/i.test(rarity)) return 'prism';
	if (isRuleBoxCard(card) || /♦4/.test(rarity)) return 'gold';
	return /♦3/.test(rarity) ? 'rare' : 'base';
}
