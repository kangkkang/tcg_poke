import { json } from '@sveltejs/kit';
import { getKoreanCardFullDetail } from '#lib/server/tcgp-ko-provider';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params }) => {
	const { cardId } = params;
	if (!cardId || !/^[a-zA-Z0-9_-]+$/.test(cardId)) {
		return json({ error: '유효하지 않은 카드 ID' }, { status: 400 });
	}

	const card = await getKoreanCardFullDetail(cardId);
	if (!card) {
		return json({ error: '카드 상세 정보를 찾을 수 없습니다.' }, { status: 404 });
	}

	return json(
		{ data: card },
		{ headers: { 'cache-control': 'public, max-age=3600, s-maxage=86400' } }
	);
};
