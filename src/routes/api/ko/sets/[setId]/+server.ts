import { json } from '@sveltejs/kit';
import { getKoreanPocketSetCards } from '#lib/server/tcgp-ko-provider';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params }) => {
	const { setId } = params;
	if (!setId || !/^[a-zA-Z0-9_-]+$/.test(setId)) {
		return json({ error: '유효하지 않은 확장팩 ID' }, { status: 400 });
	}

	try {
		const cards = await getKoreanPocketSetCards(setId);
		return json(
			{ data: cards },
			{ headers: { 'cache-control': 'public, max-age=1800, s-maxage=3600' } }
		);
	} catch (err) {
		return json(
			{ error: err instanceof Error ? err.message : '확장팩 카드 목록 로드 실패' },
			{ status: 502 }
		);
	}
};
