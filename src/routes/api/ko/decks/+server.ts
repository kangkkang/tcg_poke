import { json } from '@sveltejs/kit';
import {
	getKoreanDeckHub,
	getKoreanMetaDeckDetail,
	getKoreanPokemonSpeciesDecks
} from '#lib/server/tcgp-ko-provider';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
	const pokemon = url.searchParams.get('pokemon');
	const slug = url.searchParams.get('slug');

	try {
		if (slug) {
			const detail = await getKoreanMetaDeckDetail(slug);
			return json(
				{ data: detail },
				{ headers: { 'cache-control': 'public, max-age=1800, s-maxage=3600' } }
			);
		}

		if (pokemon) {
			const speciesDetail = await getKoreanPokemonSpeciesDecks(pokemon);
			return json(
				{ data: speciesDetail },
				{ headers: { 'cache-control': 'public, max-age=1800, s-maxage=3600' } }
			);
		}

		const hub = await getKoreanDeckHub();
		return json(
			{ data: hub },
			{ headers: { 'cache-control': 'public, max-age=1800, s-maxage=3600' } }
		);
	} catch (err) {
		return json(
			{ error: err instanceof Error ? err.message : '한국어 대회 덱 데이터 로드 실패' },
			{ status: 502 }
		);
	}
};
