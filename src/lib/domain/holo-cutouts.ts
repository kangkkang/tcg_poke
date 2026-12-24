import { CARD_IMAGE_BASE } from './card-image';
import cutouts from '#lib/data/holo-cutouts.json';

/**
 * 배경을 지운 홀로그램 그림. static/card-images/holo/{확장팩}/{번호}.webp에 있다.
 * 목록에 없는 카드는 배경이 깔끔하게 지워지지 않은 카드라 원래 그림을 둥글게 띄운다.
 */
const AVAILABLE: Record<string, Set<string>> = Object.fromEntries(
	Object.entries(cutouts as Record<string, string[]>).map(([set, nums]) => [set, new Set(nums)])
);

export function holoCutoutUrl(cardImage: string): string | null {
	const match = /\/tcgp\/([^/]+)\/(\d+)\//.exec(cardImage);
	if (!match || !AVAILABLE[match[1]]?.has(match[2])) return null;
	return `${CARD_IMAGE_BASE}/holo/${match[1]}/${match[2]}.webp`;
}
