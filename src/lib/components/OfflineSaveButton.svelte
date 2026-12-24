<script lang="ts">
	import { onMount } from 'svelte';
	import { listBundledImages, listUnsavedImages, saveImages } from '#lib/services/offline-images';

	let total = $state(0);
	let remaining = $state(0);
	let saving = $state(false);
	let message = $state('');
	let unsaved: string[] = [];

	async function refresh() {
		const all = await listBundledImages();
		unsaved = await listUnsavedImages(all);
		total = all.length;
		remaining = unsaved.length;
	}

	onMount(async () => {
		// 오프라인 실행은 배포된 게임(서비스 워커)에서만 된다
		if (import.meta.env.DEV || !('serviceWorker' in navigator) || !('caches' in window)) return;
		try {
			await refresh();
		} catch {
			// 저장소를 쓸 수 없는 브라우저(시크릿 모드 등)에서는 버튼을 숨긴다
		}
	});

	async function save() {
		if (saving) return;
		saving = true;
		message = '';
		try {
			await navigator.serviceWorker.ready;
			await navigator.storage?.persist?.();
			const start = remaining;
			const failed = await saveImages(unsaved, (done) => (remaining = start - done));
			await refresh();
			if (failed) message = `그림 ${failed}장을 저장하지 못했습니다. 인터넷 연결과 저장 공간을 확인하고 다시 눌러주세요.`;
		} catch {
			message = '저장하지 못했습니다. 브라우저 저장 공간을 확인해주세요.';
		} finally {
			saving = false;
		}
	}
</script>

{#if total > 0}
	<div class="offline-save">
		{#if saving}
			<progress max={total} value={total - remaining}></progress>
			<span role="status">그림 저장 중 {total - remaining} / {total}</span>
		{:else if remaining === 0}
			<span role="status">✅ 이 기기에서는 인터넷 없이도 열 수 있습니다</span>
		{:else}
			<button type="button" onclick={save}>📥 오프라인용으로 저장 (그림 {remaining}장)</button>
		{/if}
		{#if message}<p role="alert">{message}</p>{/if}
	</div>
{/if}

<style>
	.offline-save {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.4rem;
		font-size: 0.82rem;
		color: #cbd5e1;
	}
	button {
		min-height: 44px;
		padding: 0.5rem 1.1rem;
		border-radius: 999px;
		border: 1px solid rgba(148, 163, 184, 0.4);
		background: rgba(15, 23, 42, 0.8);
		color: #e2e8f0;
		font-weight: 700;
		cursor: pointer;
	}
	progress {
		width: min(280px, 80vw);
	}
	p {
		margin: 0;
		color: #fca5a5;
		text-align: center;
	}
</style>
