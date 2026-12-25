<script lang="ts">
	import HoloCard from './HoloCard.svelte';
	import { isSetLocked } from '#lib/domain/booster-pack-catalog';
	import type { TcgCard, TcgSet } from '#lib/domain/types';
	import { fetchSetCards } from '#lib/services/tcg-catalog';
	import { collectionStore } from '#lib/services/collection-store.svelte';

	interface Props {
		mode: 'expansion' | 'binder';
		selectedSet: TcgSet | null;
		sets: TcgSet[];
		onSelectSet: (s: TcgSet) => void;
	}

	let { mode, selectedSet, sets, onSelectSet }: Props = $props();

	let cards = $state<TcgCard[]>([]);
	let loading = $state(false);
	let query = $state('');
	let tierFilter = $state<number>(0);
	let typeFilter = $state<string>('ALL');
	let categoryFilter = $state<'ALL' | 'Pokémon' | 'Trainer'>('ALL');
	let loadError = $state('');
	let toastMsg = $state('');

	$effect(() => {
		const targetSet = selectedSet;
		if (mode !== 'expansion' || !targetSet) return;
		// 팩을 빠르게 바꾸면 늦게 온 앞 팩의 카드가 덮어쓰지 않게 한다
		let current = true;
		loading = true;
		loadError = '';
		cards = [];
		fetchSetCards(targetSet)
			.then((res) => {
				if (current) cards = res;
			})
			.catch((e) => {
				if (current) loadError = e instanceof Error ? e.message : '카드 목록을 불러오지 못했습니다.';
			})
			.finally(() => {
				if (current) loading = false;
			});
		return () => {
			current = false;
		};
	});

	const sourceCards = $derived.by(() => {
		if (mode === 'binder') {
			return collectionStore.ownedCardList
				.filter((e) => !e.card.id.startsWith('basic-energy-'))
				.map((e) => e.card);
		}
		return cards;
	});

	const filteredCards = $derived(
		sourceCards.filter((c) => {
			if (categoryFilter !== 'ALL' && c.supertype !== categoryFilter) return false;
			if (query) {
				const q = query.toLowerCase();
				const match =
					c.name.toLowerCase().includes(q) ||
					(c.englishName && c.englishName.toLowerCase().includes(q)) ||
					c.rarity.toLowerCase().includes(q) ||
					c.holo.shaderLabel.toLowerCase().includes(q);
				if (!match) return false;
			}
			if (tierFilter > 0 && c.holo.tier < tierFilter) return false;
			if (typeFilter !== 'ALL' && !c.types.includes(typeFilter)) return false;
			return true;
		})
	);

	function handleDisenchantExtras() {
		const gained = collectionStore.disenchantExtras();
		toastMsg =
			gained > 0
				? `4장 초과 중복 카드를 분해해 +${gained}✦ 더스트를 획득했습니다!`
				: '분해할 4장 초과 중복 카드가 없습니다.';
	}
</script>

<section class="catalog-section">
	<div class="filter-bar">
		{#if mode === 'expansion'}
			<select
				value={selectedSet?.id}
				onchange={(e) => {
					const found = sets.find((s) => s.id === e.currentTarget.value);
					if (found) onSelectSet(found);
				}}
			>
				{#each sets.filter((s) => (s.source ?? 'ko-pocket') === 'ko-pocket') as s (s.id)}
					<option value={s.id}>[{s.series}] {s.name} ({s.total}장){isSetLocked(s.id) ? ' · 추후 공개' : ''}</option>
				{/each}
			</select>
		{/if}

		<input
			type="search"
			placeholder="한글·영문 카드 이름, 레어도(♦4, ★2, 왕관...), 홀로그램 검색..."
			bind:value={query}
		/>

		<select bind:value={tierFilter}>
			<option value={0}>모든 레어도</option>
			<option value={3}>홀로 레어 / ♦3 이상 (Tier 3+)</option>
			<option value={4}>ex / ♦4 / ★1 아트레어 이상 (Tier 4+)</option>
			<option value={5}>풀아트 / ★2~★3 / VMAX 이상 (Tier 5+)</option>
			<option value={6}>왕관 골드 / 시크릿 레인보우 (Tier 6)</option>
		</select>

		<select bind:value={typeFilter}>
			<option value="ALL">모든 속성</option>
			<option value="Fire">불꽃 (Fire)</option>
			<option value="Water">물 (Water)</option>
			<option value="Grass">풀 (Grass)</option>
			<option value="Lightning">번개 (Lightning)</option>
			<option value="Psychic">초 (Psychic)</option>
			<option value="Fighting">격투 (Fighting)</option>
			<option value="Darkness">악 (Darkness)</option>
			<option value="Metal">강철 (Metal)</option>
			<option value="Dragon">드래곤 (Dragon)</option>
			<option value="Colorless">무색 (Colorless)</option>
		</select>

		{#if mode === 'binder'}
			<select bind:value={categoryFilter}>
				<option value="ALL">모든 종류</option>
				<option value="Pokémon">포켓몬</option>
				<option value="Trainer">함정 · 트레이너스</option>
			</select>
			<button type="button" class="btn-disenchant" onclick={handleDisenchantExtras}>
				✦ 4장 초과 중복 일괄 분해
			</button>
		{/if}
	</div>

	{#if toastMsg}
		<div class="toast-banner">{toastMsg}</div>
	{/if}

	<div class="binder-fullwidth">
		<div>
			<div class="result-meta">
				{#if mode === 'expansion'}
					<span>
						<strong>{selectedSet?.name}</strong> 수록 카드 ({filteredCards.length}장 · 보유 {filteredCards.filter((c) => (collectionStore.owned[c.id]?.count ?? 0) > 0).length}종)
					</span>
				{:else}
					<span>
						<strong>📖 내 바인더 수집 앨범</strong> · 수집 <strong>{collectionStore.uniqueOwnedCount}종</strong> (총 {collectionStore.totalOwnedCopies}장 · 더스트 <strong>{collectionStore.craftDust}✦</strong>) — 카드를 클릭하면 홀로그램을 자세히 볼 수 있습니다.
					</span>
				{/if}
			</div>

			{#if loading}
				<div class="loading-box">카드 데이터와 홀로그램 프로필을 불러오는 중입니다...</div>
			{:else if loadError}
				<div class="empty-box">{loadError}</div>
			{:else if filteredCards.length === 0}
				<div class="empty-box">조건에 맞는 카드가 없습니다. 부스터 팩을 개봉하거나 필터를 변경해보세요!</div>
			{:else}
				<div class="card-grid">
					{#each filteredCards as card (card.id)}
						{@const ownedQty = collectionStore.owned[card.id]?.count ?? 0}
						<div class="grid-item" class:unowned={mode === 'expansion' && ownedQty === 0}>
							<HoloCard {card} lod="hand" listItem onclick={(c) => collectionStore.inspect(c)} />
							<div class="item-footer">
								<div class="item-title-row">
									<strong>{card.name}</strong>
									<span class="qty-badge" class:zero={ownedQty === 0}>×{ownedQty}</span>
								</div>
								<span class="shader-sub">{card.holo.shaderLabel}</span>
							</div>
						</div>
					{/each}
				</div>
			{/if}
		</div>
	</div>
</section>

<style>
	.catalog-section {
		display: flex;
		flex-direction: column;
		gap: 1.15rem;
	}

	.filter-bar {
		display: flex;
		flex-wrap: wrap;
		gap: 0.65rem;
		background: rgba(15, 23, 42, 0.72);
		padding: 0.95rem 1.1rem;
		border-radius: 16px;
		border: 1px solid rgba(148, 163, 184, 0.18);
	}

	.filter-bar input,
	.filter-bar select {
		background: #090f1f;
		border: 1px solid rgba(148, 163, 184, 0.28);
		color: #f8fafc;
		padding: 0.55rem 0.8rem;
		border-radius: 10px;
		font-size: 0.86rem;
	}
	.filter-bar select {
		max-width: 100%;
	}
	.filter-bar input {
		flex: 1;
		min-width: 210px;
	}

	.btn-disenchant {
		padding: 0.55rem 0.95rem;
		border-radius: 10px;
		border: 1px solid rgba(167, 139, 250, 0.45);
		background: rgba(91, 33, 182, 0.35);
		color: #ddd6fe;
		font-weight: 700;
		font-size: 0.84rem;
		cursor: pointer;
	}

	.toast-banner {
		padding: 0.7rem 1rem;
		border-radius: 12px;
		background: rgba(16, 185, 129, 0.16);
		border: 1px solid rgba(52, 211, 153, 0.4);
		color: #a7f3d0;
		font-size: 0.88rem;
	}

	.binder-fullwidth {
		display: block;
	}

	.result-meta {
		margin-bottom: 0.9rem;
		font-size: 0.9rem;
		color: #cbd5e1;
	}

	.loading-box,
	.empty-box {
		padding: 3rem 1.5rem;
		text-align: center;
		background: rgba(15, 23, 42, 0.5);
		border-radius: 16px;
		color: #94a3b8;
	}

	.card-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(185px, 1fr));
		gap: 1.4rem 1.1rem;
	}

	@media (max-width: 640px) {
		.card-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 1rem 0.7rem;
		}
	}

	.grid-item {
		display: flex;
		flex-direction: column;
		gap: 0.45rem;
		transition: opacity 0.2s ease;
	}
	.grid-item.unowned {
		opacity: 0.68;
	}
	.grid-item.unowned:hover {
		opacity: 1;
	}

	.item-footer {
		display: flex;
		flex-direction: column;
		gap: 0.12rem;
		padding: 0 0.2rem;
	}

	.item-title-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.4rem;
	}
	.item-title-row strong {
		font-size: 0.86rem;
		color: #f1f5f9;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.qty-badge {
		font-size: 0.74rem;
		font-weight: 800;
		padding: 0.08rem 0.45rem;
		border-radius: 999px;
		background: rgba(14, 165, 233, 0.22);
		color: #7dd3fc;
	}
	.qty-badge.zero {
		background: rgba(51, 65, 85, 0.5);
		color: #64748b;
	}

	.shader-sub {
		font-size: 0.73rem;
		color: #94a3b8;
	}
</style>
