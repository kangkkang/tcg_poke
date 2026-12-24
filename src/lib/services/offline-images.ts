/** 카드·팩 그림을 저장하는 브라우저 저장소 이름. 게임 버전이 바뀌어도 지우지 않는다 */
export const CARD_IMAGE_CACHE = 'card-images-v1';

/** 게임과 함께 배포된 그림 주소 전체 */
export async function listBundledImages(): Promise<string[]> {
	const [{ assets }, { asset }] = await Promise.all([import('$app/manifest'), import('$app/paths')]);
	return assets
		.filter((a) => /card-images\/.+\.(webp|png|jpe?g)$/.test(a.path))
		.map((a) => new URL(asset(a.path), location.href).href);
}

/** 아직 저장하지 않은 그림 */
export async function listUnsavedImages(all: string[]): Promise<string[]> {
	const cache = await caches.open(CARD_IMAGE_CACHE);
	const saved = new Set((await cache.keys()).map((r) => r.url));
	return all.filter((url) => !saved.has(url));
}

/** 그림을 내려받아 저장하고, 받지 못한 개수를 돌려준다 */
export async function saveImages(urls: string[], onProgress: (done: number) => void): Promise<number> {
	const cache = await caches.open(CARD_IMAGE_CACHE);
	const queue = [...urls];
	let done = 0;
	let failed = 0;
	async function worker() {
		for (let url = queue.shift(); url; url = queue.shift()) {
			try {
				await cache.add(url);
			} catch {
				failed += 1;
			}
			onProgress(++done);
		}
	}
	await Promise.all(Array.from({ length: 6 }, worker));
	return failed;
}
