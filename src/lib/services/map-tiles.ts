import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { MAP_ZOOM } from '#lib/domain/map-projection';

/** 실제 지도 자료. 열쇠 없이 쓸 수 있고 출처 표시가 필요하다 */
const TILEJSON_URL = 'https://tiles.openfreemap.org/planet';
const TIMEOUT_MS = 12_000;

let template: Promise<string> | undefined;
const tiles = new Map<string, Promise<VectorTile>>();

/** 자료 주소에는 만든 날짜가 들어 있어 매번 목록에서 읽는다 */
function getTemplate(): Promise<string> {
	template ??= (async () => {
		const res = await fetch(TILEJSON_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
		if (!res.ok) throw new Error(`지도 목록 ${res.status}`);
		const json: { tiles?: string[] } = await res.json();
		if (!json.tiles?.[0]) throw new Error('지도 주소가 없습니다');
		return json.tiles[0];
	})();
	template.catch(() => (template = undefined));
	return template;
}

export function fetchMapTile(x: number, y: number): Promise<VectorTile> {
	const key = `${x}/${y}`;
	const known = tiles.get(key);
	if (known) return known;
	const loading = (async () => {
		const url = (await getTemplate())
			.replace('{z}', String(MAP_ZOOM))
			.replace('{x}', String(x))
			.replace('{y}', String(y));
		const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
		if (!res.ok) throw new Error(`지도 ${res.status}`);
		return new VectorTile(new PbfReader(await res.arrayBuffer()));
	})();
	loading.catch(() => tiles.delete(key));
	tiles.set(key, loading);
	if (tiles.size > 12) tiles.delete(tiles.keys().next().value!);
	return loading;
}
