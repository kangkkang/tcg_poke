/**
 * 한 번 열어 둔 게임을 인터넷 없이도 열 수 있게 한다.
 * - 게임 코드: 설치할 때 모두 저장하고, 새 버전이 나오면 갈아 끼운다
 * - 카드·팩 그림: 한 번 본 그림을 저장한다. 전체 저장은 OfflineSaveButton이 한다
 */
import { immutable, prerendered } from '$app/manifest';
import { version } from '$app/env';
import { self } from '$app/service-worker';
import { CARD_IMAGE_CACHE } from '#lib/services/offline-images';

const APP_CACHE = `app-${version}`;
const scope = new URL(self.registration.scope);
const toUrl = (path: string) => new URL(path.replace(/^\//, ''), scope).href;
const APP_FILES = new Set([...immutable, ...prerendered].map((f) => toUrl(f.path)));

self.addEventListener('install', (event) => {
	event.waitUntil(
		(async () => {
			const cache = await caches.open(APP_CACHE);
			await cache.addAll([...new Set([scope.href, ...APP_FILES])]);
			await self.skipWaiting();
		})()
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			for (const key of await caches.keys()) {
				if (key.startsWith('app-') && key !== APP_CACHE) await caches.delete(key);
			}
			await self.clients.claim();
		})()
	);
});

async function cacheFirst(request: Request, cacheName: string): Promise<Response> {
	const cache = await caches.open(cacheName);
	const hit = await cache.match(request.url);
	if (hit) return hit;
	const response = await fetch(request);
	if (response.status === 200) await cache.put(request.url, response.clone());
	return response;
}

async function pageFirst(request: Request): Promise<Response> {
	try {
		return await fetch(request);
	} catch (error) {
		const saved = await caches.match(scope.href);
		if (saved) return saved;
		throw error;
	}
}

self.addEventListener('fetch', (event) => {
	const { request } = event;
	const url = new URL(request.url);
	if (request.method !== 'GET' || url.origin !== scope.origin) return;
	if (request.mode === 'navigate') event.respondWith(pageFirst(request));
	else if (url.href.startsWith(toUrl('card-images/'))) event.respondWith(cacheFirst(request, CARD_IMAGE_CACHE));
	else if (APP_FILES.has(url.href)) event.respondWith(cacheFirst(request, APP_CACHE));
});
