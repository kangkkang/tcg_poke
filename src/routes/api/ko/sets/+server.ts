import { json } from '@sveltejs/kit';
import { getKoreanPocketSets } from '#lib/server/tcgp-ko-provider';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => {
	try {
		const sets = await getKoreanPocketSets();
		return json(
			{ data: sets },
			{ headers: { 'cache-control': 'public, max-age=1800, s-maxage=3600' } }
		);
	} catch (err) {
		return json(
			{ error: err instanceof Error ? err.message : '한국어 확장팩 목록 로드 실패' },
			{ status: 502 }
		);
	}
};
