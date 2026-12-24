<script lang="ts">
	// 임시 시작 화면: 실제 6탭 화면(docs 5장)을 만들면 교체
	import '#lib/styles/holo-cards.css';
	import HoloCard from '#lib/components/HoloCard.svelte';
	import { getStarterDeckPackages } from '#lib/domain/leveling-system';

	const starters = getStarterDeckPackages();
</script>

<svelte:head><title>Poké-Holo TCG Arena</title></svelte:head>

<main>
	<h1>Poké-Holo TCG Arena</h1>
	<div class="cards">
		{#each starters as pkg (pkg.id)}
			<HoloCard card={pkg.partnerShowcaseCard} lod="showcase" />
		{/each}
	</div>
</main>

<style>
	:global(*) {
		box-sizing: border-box;
	}
	:global(body) {
		margin: 0;
		background: #050914;
		color: #f8fafc;
		font-family: system-ui, sans-serif;
	}
	main {
		max-width: 960px;
		margin: 0 auto;
		padding: 2rem 1.25rem;
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
		gap: 1.5rem;
	}
</style>
