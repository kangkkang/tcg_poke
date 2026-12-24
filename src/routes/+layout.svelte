<script lang="ts">
	import { onMount } from 'svelte';
	import { handleCardImageError } from '#lib/domain/card-image';
	import favicon from '#lib/assets/favicon.svg';
	import '#lib/styles/holo-cards.css';
	import CardInspectorModal from '#lib/components/CardInspectorModal.svelte';
	import { removeOfflineMode } from '#lib/services/remove-offline-mode';
	import { collectionStore } from '#lib/services/collection-store.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// img 오류는 버블링되지 않으므로 캡처 단계에서 한 번에 처리
	onMount(() => {
		document.addEventListener('error', handleCardImageError, true);
		void removeOfflineMode();
		return () => document.removeEventListener('error', handleCardImageError, true);
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Poké-Holo TCG — 홀로그램 수집 & 20장 택티컬 배틀</title>
</svelte:head>

<div class="app-shell">
	{#if collectionStore.levelUpBanner}
		<div class="levelup-toast" role="status">
			<div class="toast-body">
				<span class="toast-spark">🎉</span>
				<div>
					<strong>트레이너 성장 알림</strong>
					<p>{collectionStore.levelUpBanner}</p>
				</div>
			</div>
			<button type="button" onclick={() => collectionStore.dismissLevelBanner()}>확인</button>
		</div>
	{/if}

	{@render children()}
</div>

{#if collectionStore.inspectedCard}
	<CardInspectorModal
		card={collectionStore.inspectedCard}
		battleMode={collectionStore.inspectedContext === 'battle'}
		fromDeck={collectionStore.inspectedContext === 'deck'}
		onclose={() => collectionStore.inspect(null)}
	/>
{/if}

<style>
	:global(*, *::before, *::after) {
		box-sizing: border-box;
	}

	:global(body) {
		margin: 0;
		font-family:
			'Pretendard Variable',
			-apple-system,
			BlinkMacSystemFont,
			'Segoe UI',
			Roboto,
			sans-serif;
		background:
			radial-gradient(circle at 15% 10%, rgba(37, 99, 235, 0.16), transparent 42%),
			radial-gradient(circle at 85% 15%, rgba(168, 85, 247, 0.14), transparent 42%),
			#050914;
		color: #f8fafc;
		min-height: 100vh;
	}

	.app-shell {
		max-width: 1360px;
		margin: 0 auto;
		padding: 1.25rem 1.5rem 4rem;
	}

	.levelup-toast {
		position: sticky;
		top: 0.75rem;
		z-index: 260;
		margin-bottom: 0.9rem;
		padding: 0.75rem 1rem;
		border-radius: 14px;
		background: linear-gradient(135deg, rgba(14, 165, 233, 0.95), rgba(99, 102, 241, 0.95));
		border: 1px solid rgba(254, 240, 138, 0.65);
		box-shadow: 0 16px 36px rgba(0, 0, 0, 0.55);
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.85rem;
	}
	.toast-body {
		display: flex;
		align-items: center;
		gap: 0.7rem;
	}
	.toast-spark {
		font-size: 1.4rem;
	}
	.toast-body strong {
		display: block;
		font-size: 0.9rem;
		color: #fef08a;
	}
	.toast-body p {
		margin: 0.12rem 0 0;
		font-size: 0.8rem;
		color: #f8fafc;
	}
	.levelup-toast button {
		flex-shrink: 0;
		padding: 0.4rem 0.8rem;
		border-radius: 9px;
		border: none;
		background: #fef08a;
		color: #0f172a;
		font-size: 0.78rem;
		font-weight: 900;
		cursor: pointer;
	}

	@media (max-width: 640px) {
		.app-shell {
			padding: 0.8rem 0.85rem 3rem;
		}
	}
</style>
