import sea from '#lib/assets/home/outfit-a.webp';
import night from '#lib/assets/home/outfit-b.webp';
import forest from '#lib/assets/home/outfit-c.webp';

export type OutfitId = 'sea' | 'night' | 'forest';

/** colors: 모자와 가방의 몸통, 포인트, 앞판 색 */
export const OUTFITS: Record<
	OutfitId,
	{ name: string; colors: [string, string, string]; texture: string }
> = {
	sea: { name: '바다 탐험가', colors: ['#14808c', '#f08a24', '#f6f1e4'], texture: sea },
	night: { name: '별밤 수집가', colors: ['#5b3fa0', '#2b2350', '#ff6f91'], texture: night },
	forest: { name: '숲길 도전자', colors: ['#2f7d46', '#d9483b', '#f4efdc'], texture: forest }
};
export const OUTFIT_IDS = Object.keys(OUTFITS) as OutfitId[];

const STORAGE_KEY = 'poke_holo_trainer_outfit';

export function loadOutfit(): OutfitId {
	try {
		const saved = localStorage.getItem(STORAGE_KEY);
		return OUTFIT_IDS.find((id) => id === saved) ?? 'sea';
	} catch {
		return 'sea';
	}
}

export function saveOutfit(id: OutfitId) {
	try {
		localStorage.setItem(STORAGE_KEY, id);
	} catch {
		// 저장할 수 없는 브라우저에서는 이번에만 입는다
	}
}
