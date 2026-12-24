<script lang="ts">
	import { cardImageUrl } from '#lib/domain/card-image';
	import { onMount } from 'svelte';
	import HoloCard from './HoloCard.svelte';
	import type {
		MetaDeckDetail,
		MetaDeckSummary,
		PokemonDeckSpeciesItem,
		PokemonSpeciesDecksDetail
	} from '#lib/domain/types';
	import {
		fetchKoreanDeckHub,
		fetchKoreanMetaDeckDetail,
		fetchKoreanPokemonDecks
	} from '#lib/services/tcg-catalog';
	import { collectionStore } from '#lib/services/collection-store.svelte';

	interface Props {
		onOpenBinder?: () => void;
	}

	let { onOpenBinder }: Props = $props();

	type SubView = 'species' | 'tierlist';

	let subView = $state<SubView>('species');
	let searchQuery = $state('');

	let loadingHub = $state(true);
	let hubError = $state('');
	let speciesList = $state<PokemonDeckSpeciesItem[]>([]);
	let topMetaDecks = $state<MetaDeckSummary[]>([]);
	let periodLabel = $state('');

	let selectedSpecies = $state<PokemonDeckSpeciesItem | null>(null);
	let speciesDetail = $state<PokemonSpeciesDecksDetail | null>(null);
	let loadingSpecies = $state(false);

	let activeDeckSlug = $state<string | null>(null);
	let deckDetail = $state<MetaDeckDetail | null>(null);
	let loadingDeck = $state(false);
	let deckError = $state('');
	let importBanner = $state('');

	onMount(async () => {
		try {
			const hub = await fetchKoreanDeckHub();
			speciesList = hub.species;
			topMetaDecks = hub.topMetaDecks;
			periodLabel = hub.periodLabel;
		} catch (e) {
			hubError = e instanceof Error ? e.message : '한국어 대회 덱 데이터를 불러오지 못했습니다.';
		} finally {
			loadingHub = false;
		}
	});

	const filteredSpecies = $derived(
		speciesList.filter((sp) => {
			if (!searchQuery.trim()) return true;
			const q = searchQuery.toLowerCase();
			return (
				sp.name.toLowerCase().includes(q) ||
				sp.slug.toLowerCase().includes(q) ||
				sp.examples.some((ex) => ex.toLowerCase().includes(q))
			);
		})
	);

	const filteredTopDecks = $derived(
		topMetaDecks.filter((d) => {
			if (!searchQuery.trim()) return true;
			const q = searchQuery.toLowerCase();
			return d.nameKo.toLowerCase().includes(q) || d.nameEn.toLowerCase().includes(q);
		})
	);

	async function handleSelectSpecies(sp: PokemonDeckSpeciesItem) {
		selectedSpecies = sp;
		speciesDetail = null;
		deckDetail = null;
		activeDeckSlug = null;
		importBanner = '';
		deckError = '';
		loadingSpecies = true;

		try {
			const detail = await fetchKoreanPokemonDecks(sp.slug);
			speciesDetail = detail;
			if (detail.builds.length > 0) {
				await loadDeckRecipe(detail.builds[0].slug);
			}
		} catch (e) {
			deckError = e instanceof Error ? e.message : '포켓몬별 덱 구성을 불러오지 못했습니다.';
		} finally {
			loadingSpecies = false;
		}
	}

	async function handleSelectDirectDeck(summary: MetaDeckSummary) {
		selectedSpecies = null;
		speciesDetail = null;
		importBanner = '';
		await loadDeckRecipe(summary.slug);
	}

	async function loadDeckRecipe(slug: string) {
		activeDeckSlug = slug;
		loadingDeck = true;
		deckError = '';
		importBanner = '';
		try {
			deckDetail = await fetchKoreanMetaDeckDetail(slug);
		} catch (e) {
			deckError = e instanceof Error ? e.message : '20장 덱 레시피 로드 중 오류가 발생했습니다.';
		} finally {
			loadingDeck = false;
		}
	}

	function backToGrid() {
		selectedSpecies = null;
		speciesDetail = null;
		activeDeckSlug = null;
		deckDetail = null;
		importBanner = '';
		deckError = '';
	}

	function handleEquipMetaDeck() {
		if (!deckDetail) return;
		const imported = collectionStore.importMetaDeck(deckDetail);
		const total = Object.values(imported.cards).reduce((s, n) => s + n, 0);
		importBanner = `'${imported.name}' (${total}장) 카드가 내 바인더에 모두 지급되고 활성 덱으로 장착되었습니다!`;
	}

	const totalRecipeCards = $derived(
		deckDetail ? deckDetail.cards.reduce((sum, c) => sum + c.copies, 0) : 0
	);
</script>

<section class="meta-decks-page">
	<!-- Top Hub Header -->
	<div class="hub-header">
		<div>
			<div class="source-pill">🇰🇷 실시간 대회 통계 연동 · 한글 카드 덱 추천</div>
			<h2>포켓몬별 대회 추천 덱 & 20장 레시피</h2>
			<p>
				포켓몬을 선택해 글로벌 토너먼트 상위 입상 덱 구성과 승률을 확인하고, 마음에 드는 한글 20장 덱을 원클릭으로 내 바인더에 장착해보세요.
				{#if periodLabel}
					<span class="period-tag">({periodLabel})</span>
				{/if}
			</p>
		</div>

		{#if selectedSpecies || activeDeckSlug}
			<button type="button" class="btn-back" onclick={backToGrid}>
				← 포켓몬별 덱 전체 목록으로
			</button>
		{/if}
	</div>

	{#if !selectedSpecies && !activeDeckSlug}
		<!-- Mode Switch & Search -->
		<div class="hub-controls">
			<div class="sub-tabs">
				<button
					type="button"
					class:active={subView === 'species'}
					onclick={() => (subView = 'species')}
				>
					🔥 포켓몬별 덱 추천 ({speciesList.length}종)
				</button>
				<button
					type="button"
					class:active={subView === 'tierlist'}
					onclick={() => (subView = 'tierlist')}
				>
					🏆 상위 메타 티어 덱 ({topMetaDecks.length}개)
				</button>
			</div>

			<input
				type="search"
				class="search-input"
				placeholder="포켓몬 또는 파트너 검색 (예: 리자몽, 앤테이, 파비코리, 앱솔, 뮤츠...)"
				bind:value={searchQuery}
			/>
		</div>

		{#if loadingHub}
			<div class="state-card">실시간 한국어 포켓몬 대회 덱 리스트를 불러오는 중입니다...</div>
		{:else if hubError}
			<div class="state-card error">{hubError}</div>
		{:else if subView === 'species'}
			<div class="species-grid">
				{#each filteredSpecies as sp (sp.slug)}
					<button
						type="button"
						class="species-card"
						onclick={() => handleSelectSpecies(sp)}
					>
						<div class="species-thumb-wrap">
							<img src={sp.image} alt={sp.name} loading="lazy" />
						</div>
						<div class="species-body">
							<div class="species-title-row">
								<h3>{sp.name}</h3>
								<span class="lists-badge">{sp.lists}개 덱</span>
							</div>
							<p class="builds-meta">주요 아키타입 {sp.builds}종 (누적 {sp.totalBuilds}종)</p>
							{#if sp.examples.length > 0}
								<div class="partner-chips">
									{#each sp.examples.slice(0, 3) as ex}
										<span>+ {ex}</span>
									{/each}
								</div>
							{/if}
						</div>
					</button>
				{/each}
			</div>
		{:else}
			<div class="tier-grid">
				{#each filteredTopDecks as deck, idx (deck.id)}
					<button
						type="button"
						class="tier-deck-card"
						onclick={() => handleSelectDirectDeck(deck)}
					>
						<div class="rank-num">#{idx + 1}</div>
						<div class="tier-previews">
							{#each deck.previewImages as img}
								<img src={cardImageUrl(img)} alt={deck.nameKo} loading="lazy" />
							{/each}
						</div>
						<div class="tier-info">
							<h3>{deck.nameKo}</h3>
							<div class="tier-stats">
								<span>점유율 <strong>{(deck.metaShare * 100).toFixed(1)}%</strong></span>
								<span>승률 <strong>{(deck.winRate * 100).toFixed(1)}%</strong></span>
								<span>등록 <strong>{deck.deckCount}덱</strong></span>
							</div>
						</div>
					</button>
				{/each}
			</div>
		{/if}
	{:else}
		<!-- Drilldown View: Species Builds + 20-Card Holo Deck Recipe -->
		{#if selectedSpecies}
			<div class="species-builds-panel">
				<div class="panel-head">
					<h3>
						<span>{selectedSpecies.name}</span> 대회 추천 빌드 선택
					</h3>
					{#if speciesDetail}
						<span class="total-lists-pill">총 {speciesDetail.totalLists}개 토너먼트 덱 집계</span>
					{/if}
				</div>

				{#if loadingSpecies}
					<p class="muted-msg">'{selectedSpecies.name}' 세부 덱 아키타입을 분석하고 있습니다...</p>
				{:else if speciesDetail && speciesDetail.builds.length > 0}
					<div class="build-selector-list">
						{#each speciesDetail.builds as build (build.slug)}
							<button
								type="button"
								class="build-pill"
								class:active={activeDeckSlug === build.slug}
								onclick={() => loadDeckRecipe(build.slug)}
							>
								<div class="build-mini-thumbs">
									{#each build.previewImages.slice(0, 2) as pimg}
										<img src={cardImageUrl(pimg)} alt={build.nameKo} />
									{/each}
								</div>
								<div class="build-pill-text">
									<strong>{build.nameKo}</strong>
									<span>
										{#if build.winRate > 0}
											승률 {(build.winRate * 100).toFixed(1)}%
										{/if}
										{#if build.games > 0}
											· {build.games}전
										{/if}
									</span>
								</div>
							</button>
						{/each}
					</div>
				{/if}
			</div>
		{/if}

		{#if deckError}
			<div class="state-card error">{deckError}</div>
		{:else if loadingDeck}
			<div class="state-card">대표 20장 한글 홀로그램 카드 레시피를 구성하는 중입니다...</div>
		{:else if deckDetail}
			<div class="recipe-panel">
				<div class="recipe-hero">
					<div class="recipe-title-box">
						<span class="recipe-kicker">토너먼트 검증 대표 20장 레시피</span>
						<h3>{deckDetail.nameKo}</h3>
						<div class="kpi-strip">
							<div class="kpi">
								<span>승률</span>
								<strong>{(deckDetail.winRate * 100).toFixed(1)}%</strong>
							</div>
							<div class="kpi">
								<span>메타 점유율</span>
								<strong>{(deckDetail.metaShare * 100).toFixed(1)}%</strong>
							</div>
							<div class="kpi">
								<span>대회 표본</span>
								<strong>{deckDetail.deckCount}덱 ({deckDetail.games}경기)</strong>
							</div>
							{#if deckDetail.bestPlacement}
								<div class="kpi gold">
									<span>최고 입상</span>
									<strong>#{deckDetail.bestPlacement}위</strong>
								</div>
							{/if}
						</div>
					</div>

					<div class="equip-box">
						<button type="button" class="btn-equip-deck" onclick={handleEquipMetaDeck}>
							⚡ 이 {totalRecipeCards}장 대회 덱 내 바인더로 원클릭 장착
						</button>
						<small>덱 구성 한글 카드 {totalRecipeCards}장을 즉시 수집하고 활성 덱으로 세팅합니다</small>
					</div>
				</div>

				{#if importBanner}
					<div class="import-success-bar">
						<span>✓ {importBanner}</span>
						{#if onOpenBinder}
							<button type="button" onclick={onOpenBinder}>
								🃏 장착된 덱 구성 보러가기 →
							</button>
						{/if}
					</div>
				{/if}

				<div class="recipe-section-head">
					<h4>수록 카드 리스트 ({totalRecipeCards}장 · 카드를 클릭하면 한글 기술 상세 모달이 열립니다)</h4>
				</div>

				<div class="recipe-cards-grid">
					{#each deckDetail.cards as entry (entry.cardId)}
						<div class="recipe-card-slot">
							<div class="slot-meta-top">
								<span class="role-badge {entry.role}">
									{entry.role === 'core' ? '핵심' : '조정용'} · 채용 {Math.round(entry.inclusionRate * 100)}%
								</span>
								<span class="copies-pill">×{entry.copies}장</span>
							</div>

							<HoloCard
								card={entry.card}
								lod="hand"
								onclick={(c) => collectionStore.inspect(c)}
							/>

							<div class="slot-meta-bottom">
								<strong>{entry.nameKo}</strong>
								<span>{entry.setId}-{entry.number}</span>
							</div>
						</div>
					{/each}
				</div>

				{#if deckDetail.matchups.length > 0}
					<div class="matchups-box">
						<h4>주요 상성 매치업 승률</h4>
						<div class="matchup-grid">
							{#each deckDetail.matchups as m}
								{@const pct = Math.round(m.winRate * 1000) / 10}
								<div class="matchup-item">
									<div class="m-top">
										<strong>vs {m.opponentName}</strong>
										<span class:favorable={pct >= 50} class:unfavorable={pct < 50}>
											{pct}% ({m.recordText})
										</span>
									</div>
									<div class="m-bar">
										<div
											class="m-fill"
											class:favorable={pct >= 50}
											style="width: {Math.min(100, Math.max(5, pct))}%"
										></div>
									</div>
								</div>
							{/each}
						</div>
					</div>
				{/if}
			</div>
		{/if}
	{/if}
</section>

<style>
	.meta-decks-page {
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
	}

	.hub-header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 1rem;
		flex-wrap: wrap;
		background: linear-gradient(135deg, rgba(15, 23, 42, 0.88), rgba(30, 27, 75, 0.72));
		border: 1px solid rgba(99, 102, 241, 0.3);
		border-radius: 18px;
		padding: 1.25rem 1.4rem;
	}

	.source-pill {
		display: inline-block;
		font-size: 0.74rem;
		font-weight: 800;
		color: #fde047;
		background: rgba(234, 179, 8, 0.16);
		border: 1px solid rgba(250, 204, 21, 0.35);
		padding: 0.2rem 0.65rem;
		border-radius: 999px;
		margin-bottom: 0.45rem;
	}

	.hub-header h2 {
		margin: 0;
		font-size: 1.38rem;
		font-weight: 900;
	}
	.hub-header p {
		margin: 0.35rem 0 0;
		font-size: 0.86rem;
		color: #cbd5e1;
		max-width: 780px;
		line-height: 1.5;
	}
	.period-tag {
		color: #94a3b8;
		font-size: 0.8rem;
	}

	.btn-back {
		padding: 0.6rem 1.05rem;
		border-radius: 12px;
		border: 1px solid rgba(148, 163, 184, 0.32);
		background: rgba(15, 23, 42, 0.85);
		color: #f8fafc;
		font-weight: 700;
		font-size: 0.86rem;
		cursor: pointer;
	}

	.hub-controls {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.85rem;
		flex-wrap: wrap;
	}

	.sub-tabs {
		display: flex;
		gap: 0.5rem;
	}
	.sub-tabs button {
		padding: 0.58rem 1rem;
		border-radius: 10px;
		border: 1px solid rgba(148, 163, 184, 0.24);
		background: rgba(15, 23, 42, 0.7);
		color: #cbd5e1;
		font-weight: 700;
		font-size: 0.86rem;
		cursor: pointer;
	}
	.sub-tabs button.active {
		background: linear-gradient(135deg, #0ea5e9, #6366f1);
		border-color: transparent;
		color: white;
	}

	.search-input {
		flex: 1;
		min-width: 260px;
		background: #090f1f;
		border: 1px solid rgba(148, 163, 184, 0.3);
		color: #f8fafc;
		padding: 0.62rem 0.95rem;
		border-radius: 12px;
		font-size: 0.88rem;
	}

	.state-card {
		padding: 3rem 1.5rem;
		text-align: center;
		background: rgba(15, 23, 42, 0.6);
		border: 1px solid rgba(148, 163, 184, 0.16);
		border-radius: 16px;
		color: #94a3b8;
	}
	.state-card.error {
		color: #fca5a5;
		border-color: rgba(248, 113, 113, 0.35);
	}

	.species-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
		gap: 1rem;
	}

	.species-card {
		display: flex;
		align-items: center;
		gap: 0.9rem;
		text-align: left;
		padding: 0.85rem;
		border-radius: 16px;
		border: 1px solid rgba(148, 163, 184, 0.2);
		background: rgba(15, 23, 42, 0.78);
		color: #f8fafc;
		cursor: pointer;
		transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
	}
	.species-card:hover {
		transform: translateY(-3px);
		border-color: rgba(56, 189, 248, 0.55);
		box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45);
	}

	.species-thumb-wrap {
		width: 68px;
		height: 94px;
		flex-shrink: 0;
		border-radius: 8px;
		overflow: hidden;
		box-shadow: 0 6px 14px rgba(0, 0, 0, 0.5);
	}
	.species-thumb-wrap img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.species-body {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
	}

	.species-title-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.4rem;
	}
	.species-title-row h3 {
		margin: 0;
		font-size: 1.05rem;
		font-weight: 800;
	}

	.lists-badge {
		font-size: 0.72rem;
		font-weight: 800;
		padding: 0.14rem 0.5rem;
		border-radius: 999px;
		background: rgba(56, 189, 248, 0.18);
		color: #7dd3fc;
		white-space: nowrap;
	}

	.builds-meta {
		margin: 0;
		font-size: 0.78rem;
		color: #94a3b8;
	}

	.partner-chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
		margin-top: 0.15rem;
	}
	.partner-chips span {
		font-size: 0.7rem;
		padding: 0.12rem 0.45rem;
		border-radius: 6px;
		background: rgba(51, 65, 85, 0.65);
		color: #e2e8f0;
	}

	.tier-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(330px, 1fr));
		gap: 0.9rem;
	}

	.tier-deck-card {
		display: flex;
		align-items: center;
		gap: 0.85rem;
		padding: 0.85rem 1rem;
		border-radius: 16px;
		border: 1px solid rgba(148, 163, 184, 0.2);
		background: rgba(15, 23, 42, 0.78);
		color: #f8fafc;
		text-align: left;
		cursor: pointer;
		transition: all 0.2s ease;
	}
	.tier-deck-card:hover {
		border-color: rgba(168, 85, 247, 0.55);
		transform: translateY(-2px);
	}

	.rank-num {
		font-size: 1.1rem;
		font-weight: 900;
		color: #fde047;
		min-width: 30px;
	}

	.tier-previews {
		display: flex;
	}
	.tier-previews img {
		width: 44px;
		height: 61px;
		border-radius: 5px;
		object-fit: cover;
		margin-left: -12px;
		border: 1px solid rgba(255, 255, 255, 0.22);
	}
	.tier-previews img:first-child {
		margin-left: 0;
	}

	.tier-info h3 {
		margin: 0 0 0.3rem;
		font-size: 0.96rem;
		font-weight: 800;
	}
	.tier-stats {
		display: flex;
		gap: 0.65rem;
		font-size: 0.76rem;
		color: #94a3b8;
	}
	.tier-stats strong {
		color: #e2e8f0;
	}

	.species-builds-panel {
		background: rgba(15, 23, 42, 0.75);
		border: 1px solid rgba(148, 163, 184, 0.2);
		border-radius: 16px;
		padding: 1rem 1.2rem;
	}

	.panel-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 0.8rem;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.panel-head h3 {
		margin: 0;
		font-size: 1.05rem;
	}
	.panel-head h3 span {
		color: #38bdf8;
	}

	.total-lists-pill {
		font-size: 0.76rem;
		color: #94a3b8;
	}
	.muted-msg {
		margin: 0;
		font-size: 0.86rem;
		color: #94a3b8;
	}

	.build-selector-list {
		display: flex;
		gap: 0.6rem;
		overflow-x: auto;
		padding-bottom: 0.3rem;
	}

	.build-pill {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		padding: 0.5rem 0.8rem;
		border-radius: 12px;
		border: 1px solid rgba(148, 163, 184, 0.24);
		background: rgba(30, 41, 59, 0.6);
		color: #e2e8f0;
		cursor: pointer;
		flex-shrink: 0;
		text-align: left;
	}
	.build-pill.active {
		background: linear-gradient(135deg, rgba(37, 99, 235, 0.45), rgba(124, 58, 237, 0.45));
		border-color: #60a5fa;
	}

	.build-mini-thumbs {
		display: flex;
		gap: 3px;
	}
	.build-mini-thumbs img {
		width: 30px;
		height: 42px;
		border-radius: 4px;
		object-fit: cover;
	}

	.build-pill-text {
		display: flex;
		flex-direction: column;
		gap: 0.12rem;
	}
	.build-pill-text strong {
		font-size: 0.84rem;
	}
	.build-pill-text span {
		font-size: 0.72rem;
		color: #94a3b8;
	}

	.recipe-panel {
		background: rgba(15, 23, 42, 0.8);
		border: 1px solid rgba(148, 163, 184, 0.22);
		border-radius: 20px;
		padding: 1.35rem;
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
	}

	.recipe-hero {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 1.25rem;
		flex-wrap: wrap;
		padding-bottom: 1.1rem;
		border-bottom: 1px solid rgba(148, 163, 184, 0.16);
	}

	.recipe-kicker {
		font-size: 0.74rem;
		font-weight: 800;
		color: #38bdf8;
		text-transform: uppercase;
	}

	.recipe-title-box h3 {
		margin: 0.2rem 0 0.75rem;
		font-size: 1.45rem;
		font-weight: 900;
	}

	.kpi-strip {
		display: flex;
		flex-wrap: wrap;
		gap: 0.65rem;
	}
	.kpi {
		background: rgba(30, 41, 59, 0.7);
		padding: 0.42rem 0.75rem;
		border-radius: 10px;
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
	}
	.kpi span {
		font-size: 0.7rem;
		color: #94a3b8;
	}
	.kpi strong {
		font-size: 0.92rem;
		color: #f8fafc;
	}
	.kpi.gold strong {
		color: #fde047;
	}

	.equip-box {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 0.35rem;
	}
	.equip-box small {
		font-size: 0.74rem;
		color: #94a3b8;
	}

	.btn-equip-deck {
		padding: 0.9rem 1.4rem;
		border-radius: 14px;
		border: none;
		background: linear-gradient(135deg, #f59e0b, #ef4444);
		color: white;
		font-weight: 900;
		font-size: 0.95rem;
		cursor: pointer;
		box-shadow: 0 12px 26px rgba(239, 68, 68, 0.35);
	}

	.import-success-bar {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.8rem;
		flex-wrap: wrap;
		padding: 0.8rem 1.1rem;
		border-radius: 12px;
		background: rgba(16, 185, 129, 0.18);
		border: 1px solid rgba(52, 211, 153, 0.45);
		color: #a7f3d0;
		font-size: 0.88rem;
		font-weight: 700;
	}
	.import-success-bar button {
		padding: 0.42rem 0.85rem;
		border-radius: 8px;
		border: none;
		background: #10b981;
		color: #022c22;
		font-weight: 800;
		cursor: pointer;
	}

	.recipe-section-head h4 {
		margin: 0;
		font-size: 0.96rem;
		color: #cbd5e1;
	}

	.recipe-cards-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
		gap: 1.3rem 1rem;
	}

	.recipe-card-slot {
		display: flex;
		flex-direction: column;
		gap: 0.42rem;
	}

	.slot-meta-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		font-size: 0.7rem;
		font-weight: 800;
	}

	.role-badge {
		padding: 0.12rem 0.45rem;
		border-radius: 6px;
		background: rgba(51, 65, 85, 0.75);
		color: #cbd5e1;
	}
	.role-badge.core {
		background: rgba(14, 165, 233, 0.22);
		color: #7dd3fc;
	}

	.copies-pill {
		font-size: 0.78rem;
		font-weight: 900;
		color: #fde047;
	}

	.slot-meta-bottom {
		display: flex;
		justify-content: space-between;
		align-items: center;
		font-size: 0.82rem;
		padding: 0 0.15rem;
	}
	.slot-meta-bottom span {
		font-size: 0.72rem;
		color: #64748b;
	}

	.matchups-box {
		padding-top: 0.8rem;
		border-top: 1px solid rgba(148, 163, 184, 0.16);
	}
	.matchups-box h4 {
		margin: 0 0 0.75rem;
		font-size: 0.95rem;
	}

	.matchup-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
		gap: 0.75rem;
	}

	.matchup-item {
		background: rgba(30, 41, 59, 0.55);
		padding: 0.65rem 0.85rem;
		border-radius: 10px;
	}
	.m-top {
		display: flex;
		justify-content: space-between;
		font-size: 0.8rem;
		margin-bottom: 0.4rem;
	}
	.favorable {
		color: #6ee7b7;
	}
	.unfavorable {
		color: #fca5a5;
	}
	.m-bar {
		height: 6px;
		border-radius: 999px;
		background: rgba(15, 23, 42, 0.8);
		overflow: hidden;
	}
	.m-fill {
		height: 100%;
		background: #f87171;
	}
	.m-fill.favorable {
		background: #10b981;
	}
</style>
