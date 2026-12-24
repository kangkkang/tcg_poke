/**
 * 카드 이미지 주소를 한 곳에서 관리한다.
 *
 * 환경 변수 VITE_CARD_IMAGE_BASE가 없으면 기존 사이트 주소를 그대로 쓴다.
 * 있으면 같은 경로로 우리 저장소를 먼저 부르고, 파일이 없을 때만 기존 주소로 돌아간다.
 *   {BASE}/ko/tcgp/A1/033/high.webp   한국어 카드
 *   {BASE}/global/swsh12pt5/153_hires.png   기본 에너지
 * 저장된 바인더에는 기존 주소가 들어 있으므로 저장할 때가 아니라 화면에 그릴 때 바꾼다.
 */
const CARD_IMAGE_BASE = String(import.meta.env.VITE_CARD_IMAGE_BASE ?? '')
	.trim()
	.replace(/\/+$/, '');

const SOURCES = [
	{ origin: 'https://game.pokemontcgpocket.app/', folder: '' },
	{ origin: 'https://images.pokemontcg.io/', folder: 'global/' }
];

/** 그림을 끝내 불러오지 못했을 때 깨진 아이콘 대신 보여줄 빈 그림 */
export const MISSING_CARD_IMAGE = `data:image/svg+xml,${encodeURIComponent(
	'<svg xmlns="http://www.w3.org/2000/svg" width="367" height="512"><rect width="367" height="512" fill="#1e293b"/><circle cx="183" cy="160" r="60" fill="none" stroke="#64748b" stroke-width="8"/></svg>'
)}`;

export function cardImageUrl(url: string, base = CARD_IMAGE_BASE): string {
	if (!base || !url) return url;
	const source = SOURCES.find((s) => url.startsWith(s.origin));
	return source ? `${base}/${source.folder}${url.slice(source.origin.length)}` : url;
}

/** 우리 저장소 주소를 기존 주소로 되돌린다. 우리 저장소 주소가 아니면 null */
export function originalCardImageUrl(url: string, base = CARD_IMAGE_BASE): string | null {
	if (!base || !url.startsWith(`${base}/`)) return null;
	const path = url.slice(base.length + 1);
	const source = path.startsWith('global/') ? SOURCES[1] : SOURCES[0];
	return source.origin + path.slice(source.folder.length);
}

/** img 오류를 받아 기존 주소, 빈 그림 순서로 바꾼다 */
export function handleCardImageError(event: Event): void {
	const img = event.target;
	if (!(img instanceof HTMLImageElement) || !img.src || img.src.startsWith('data:')) return;
	const original = originalCardImageUrl(img.src);
	if (original) img.src = original;
	else if (SOURCES.some((s) => img.src.startsWith(s.origin))) img.src = MISSING_CARD_IMAGE;
}
