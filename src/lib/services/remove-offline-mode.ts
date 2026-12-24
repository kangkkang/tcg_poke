/**
 * 오프라인 저장 기능은 제거했다. 그 버전을 열었던 기기에 남은 서비스 워커와 저장된 그림을 지운다.
 * 같은 도메인의 다른 사이트는 건드리지 않도록 이 게임 주소에 등록된 것만 정리한다.
 */
export async function removeOfflineMode(): Promise<void> {
	try {
		const registration = await navigator.serviceWorker?.getRegistration();
		if (!registration || !location.href.startsWith(registration.scope)) return;
		await registration.unregister();
		for (const key of await caches.keys()) {
			if (key === 'card-images-v1') await caches.delete(key);
			if (key.startsWith('app-')) {
				const [first] = await (await caches.open(key)).keys();
				if (first?.url.startsWith(registration.scope)) await caches.delete(key);
			}
		}
	} catch {
		// 저장소를 쓸 수 없는 브라우저에서는 지울 것도 없다
	}
}
