/**
 * 카드 이미지 주소를 한 곳에서 관리한다.
 *
 * 기본은 게임과 함께 배포되는 static/card-images 폴더(/card-images)를 먼저 부르고,
 * 거기 없는 그림만 원래 사이트 주소로 돌아간다.
 * 다른 이미지 저장소를 쓸 때는 빌드할 때 VITE_CARD_IMAGE_BASE에 주소를 넣는다.
 *   {BASE}/ko/tcgp/A1/033/high.webp        한국어 카드
 *   {BASE}/tcgdex/ko/tcgp/A2/001/high.webp 확장팩 카드 (TCGdex)
 *   {BASE}/global/swsh12pt5/153_hires.png  기본 에너지
 *   {BASE}/site/images/pack/...            팩 그림
 * 저장된 바인더에는 원래 주소가 들어 있으므로 저장할 때가 아니라 화면에 그릴 때 바꾼다.
 */
export const CARD_IMAGE_BASE = (String(import.meta.env.VITE_CARD_IMAGE_BASE ?? '').trim() || '/card-images').replace(
	/\/+$/,
	''
);

const SOURCES = [
	{ origin: 'https://game.pokemontcgpocket.app/', folder: '' },
	{ origin: 'https://images.pokemontcg.io/', folder: 'global/' },
	{ origin: 'https://assets.tcgdex.net/', folder: 'tcgdex/' },
	// 팩 그림
	{ origin: 'https://pokemontcgpocket.app/', folder: 'site/' }
];

/** 이 주소들에서도 실패하면 빈 그림으로 바꾼다 */
const EXTERNAL_ORIGINS = SOURCES.map((s) => s.origin);

/** 그림을 끝내 불러오지 못했을 때 깨진 아이콘 대신 보여줄 빈 그림 */
export const MISSING_CARD_IMAGE = `data:image/svg+xml,${encodeURIComponent(
	'<svg xmlns="http://www.w3.org/2000/svg" width="367" height="512"><rect width="367" height="512" fill="#1e293b"/><circle cx="183" cy="160" r="60" fill="none" stroke="#64748b" stroke-width="8"/></svg>'
)}`;

export function cardImageUrl(url: string, base = CARD_IMAGE_BASE): string {
	if (!base || !url) return url;
	const source = SOURCES.find((s) => url.startsWith(s.origin));
	return source ? `${base}/${source.folder}${url.slice(source.origin.length)}` : url;
}

/** 우리 저장소 주소를 원래 주소로 되돌린다. 우리 저장소 주소가 아니면 null */
export function originalCardImageUrl(url: string, base = CARD_IMAGE_BASE, pageUrl?: string): string | null {
	if (!base || !url) return null;
	let path: string | null = null;
	if (url.startsWith(`${base}/`)) {
		path = url.slice(base.length + 1);
	} else if (base.startsWith('/') && pageUrl) {
		// img.src는 절대 주소이므로 같은 사이트의 /card-images/... 경로인지 본다
		const parsed = new URL(url, pageUrl);
		if (parsed.origin === new URL(pageUrl).origin && parsed.pathname.startsWith(`${base}/`)) {
			path = parsed.pathname.slice(base.length + 1);
		}
	}
	if (path === null) return null;
	const source =
		SOURCES.find((s) => s.folder && path!.startsWith(s.folder)) ?? SOURCES[0];
	return source.origin + path.slice(source.folder.length);
}

/** img 오류를 받아 원래 주소, 빈 그림 순서로 바꾼다 */
export function handleCardImageError(event: Event): void {
	const img = event.target;
	if (!(img instanceof HTMLImageElement) || !img.src || img.src.startsWith('data:')) return;
	const original = originalCardImageUrl(img.src, CARD_IMAGE_BASE, location.href);
	if (original) img.src = original;
	else if (EXTERNAL_ORIGINS.some((origin) => img.src.startsWith(origin))) img.src = MISSING_CARD_IMAGE;
}
