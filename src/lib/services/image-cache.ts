/** 한 번 받은 카드 그림을 기억해 두고, 다시 그릴 때 빈칸 없이 바로 보여 준다 */
const loaded = new Set<string>();
const kept = new Map<string, HTMLImageElement>();
const MAX_KEPT = 60;

export function isImageLoaded(url: string): boolean {
	return loaded.has(url);
}

export function markImageLoaded(url: string): void {
	loaded.add(url);
}

/** 곧 볼 그림을 미리 받는다. 화면 표시를 막지 않도록 브라우저가 한가할 때 4장씩 받는다 */
export function preloadImages(urls: string[]): void {
	const queue = [...new Set(urls)].filter((url) => url && !loaded.has(url) && !kept.has(url));
	const next = () => {
		const url = queue.shift();
		if (!url) return;
		const img = new Image();
		kept.set(url, img);
		if (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value!);
		img.onload = () => {
			loaded.add(url);
			next();
		};
		img.onerror = () => {
			kept.delete(url);
			next();
		};
		img.src = url;
	};
	const start = () => {
		for (let i = 0; i < 4; i += 1) next();
	};
	if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 1500 });
	else setTimeout(start, 300);
}
