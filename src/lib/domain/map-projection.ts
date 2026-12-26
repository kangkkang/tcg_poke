/** 지도 칸(웹 메르카토르, 확대 14단계)과 화면 거리 사이의 변환 */
export const MAP_ZOOM = 14;
/** 화면의 1이 나타내는 실제 거리(m) */
export const METERS_PER_UNIT = 12;

export interface LonLat {
	lon: number;
	lat: number;
}

const TILES = 2 ** MAP_ZOOM;

export function toTile({ lon, lat }: LonLat): { x: number; y: number } {
	const rad = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
	return {
		x: ((lon + 180) / 360) * TILES,
		y: ((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * TILES
	};
}

/** 지도 칸 하나의 실제 너비(m). 위도가 높을수록 좁다 */
export const tileMeters = (lat: number) =>
	(40075016.686 * Math.cos((lat * Math.PI) / 180)) / TILES;

/** 기준점에서 동쪽(x), 남쪽(z)으로 떨어진 거리(m) */
export function offsetMeters(origin: LonLat, to: LonLat): { x: number; z: number } {
	const a = toTile(origin);
	const b = toTile(to);
	const size = tileMeters(origin.lat);
	return { x: (b.x - a.x) * size, z: (b.y - a.y) * size };
}
