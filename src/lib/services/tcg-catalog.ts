import type { TcgCard, TcgSet } from '#lib/domain/types';
import { EMBEDDED_SETS, loadEmbeddedSetCards } from '#lib/domain/embedded-sets';

/** 팩 화면 위쪽 바로가기에 보이는 확장팩 */
export const FEATURED_KO_SET_IDS = EMBEDDED_SETS.map((s) => s.id);

let cachedKoSets: TcgSet[] | null = null;
const cachedSetCards = new Map<string, TcgCard[]>();
const cachedCardDetail = new Map<string, TcgCard>();

export async function fetchKoreanExpansions(): Promise<TcgSet[]> {
	if (cachedKoSets) return cachedKoSets;
	try {
		const res = await fetch('/api/ko/sets');
		if (!res.ok) throw new Error(String(res.status));
		const json: { data: TcgSet[] } = await res.json();
		if (!json.data?.length) throw new Error('empty');
		cachedKoSets = json.data;
	} catch {
		// 카드 사이트에 연결되지 않으면 게임에 들어 있는 확장팩으로 진행
		cachedKoSets = EMBEDDED_SETS;
	}
	return cachedKoSets;
}

export async function fetchSetCards(set: TcgSet): Promise<TcgCard[]> {
	const existing = cachedSetCards.get(set.id);
	if (existing) return existing;

	let cards = await loadEmbeddedSetCards(set.id);
	if (!cards) {
		const res = await fetch(`/api/ko/sets/${encodeURIComponent(set.id)}`);
		if (!res.ok) throw new Error(`'${set.name}' 한글 카드 목록을 불러오지 못했습니다.`);
		const json: { data: TcgCard[] } = await res.json();
		cards = json.data ?? [];
	}
	cachedSetCards.set(set.id, cards);
	return cards;
}

export async function fetchKoreanCardDetail(cardId: string): Promise<TcgCard | null> {
	const cleanId = cardId.replace(/__rev$/, '');
	const hit = cachedCardDetail.get(cleanId);
	if (hit) return hit;

	try {
		const res = await fetch(`/api/ko/card/${encodeURIComponent(cleanId)}`);
		if (!res.ok) return null;
		const json: { data: TcgCard } = await res.json();
		if (json.data) {
			cachedCardDetail.set(cleanId, json.data);
			return json.data;
		}
		return null;
	} catch {
		return null;
	}
}
