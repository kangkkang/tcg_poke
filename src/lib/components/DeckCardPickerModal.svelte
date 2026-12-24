<script lang="ts">
	import HoloCard from './HoloCard.svelte';
	import type { TcgCard } from '#lib/domain/types';
	import { isBasicEnergyCard, isUltraAceTrapCard } from '#lib/domain/deck-validator';
	import { estimateStandardCardCp } from '#lib/domain/tactical-catalog';
	import { collectionStore } from '#lib/services/collection-store.svelte';

	interface Props {
		onClose: () => void;
	}

	let { onClose }: Props = $props();

	let query = $state('');
	let categoryTab = $state<'ALL' | 'Pokémon' | 'Trainer' | 'Energy'>('ALL');
	let typeFilter = $state<string>('ALL');
	let toastMsg = $state('');
	let toastTimer: ReturnType<typeof setTimeout> | null = null;
	let addedThisSession = $state(0);

	function showToast(msg: string) {
		toastMsg = msg;
		if (toastTimer) clearTimeout(toastTimer);
		toastTimer = setTimeout(() => {
			toastMsg = '';
		}, 2000);
	}

	const validation = $derived(collectionStore.activeDeckValidation);
	const remainingSlots = $derived(Math.max(0, validation.targetSize - validation.totalCards));
	const ultraTrapCountInDeck = $derived.by(() => {
		let sum = 0;
		for (const [cid, q] of Object.entries(collectionStore.activeDeck.cards)) {
			if (q <= 0) continue;
			const c = collectionStore.owned[cid]?.card;
			if (c && isUltraAceTrapCard(c)) sum += q;
		}
		return sum;
	});

	const binderPool = $derived.by(() => {
		return collectionStore.ownedCardList.filter(({ card }) => {
			if (categoryTab !== 'ALL' && card.supertype !== categoryTab) return false;
			if (typeFilter !== 'ALL' && !card.types.includes(typeFilter)) return false;
			if (query) {
				const q = query.toLowerCase();
				const hit =
					card.name.toLowerCase().includes(q) ||
					(card.englishName && card.englishName.toLowerCase().includes(q)) ||
					card.rarity.toLowerCase().includes(q);
				if (!hit) return false;
			}
			return true;
		});
	});
	function handleAdd(card: TcgCard) {
		const res = collectionStore.addCardToDeck(card);
		if (res.ok) {
			addedThisSession += 1;
		} else if (res.reason) {
			showToast(res.reason);
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape' && !collectionStore.inspectedCard) {
			onClose();
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<div
	class="picker-backdrop"
	role="presentation"
	onclick={(e) => {
		if (e.target === e.currentTarget) onClose();
	}}
>
	<div class="picker-modal" role="dialog" aria-modal="true" aria-label="내 바인더에서 카드 추가">
		{#if toastMsg}
			<div class="picker-toast" role="status">{toastMsg}</div>
		{/if}

		<header class="picker-head">
			<div>
				<h3>📖 내 바인더 카드 추가 · {collectionStore.activeDeck.name}</h3>
				<p>
					카드를 클릭해 여러 장을 연속으로 추가하세요
					{#if addedThisSession > 0}
						<strong class="added-chip">(이번에 +{addedThisSession}장 추가됨)</strong>
					{/if}
				</p>
			</div>

			<div class="picker-head-right">
				<span class="slot-status" class:full={remainingSlots === 0}>
					{validation.totalCards} / {validation.targetSize}장
					{remainingSlots > 0 ? `(남은 자리 ${remainingSlots}장)` : '(20장 완성!)'}
					· {validation.totalCp}/{validation.cpCap} CP
				</span>
				<button type="button" class="btn-done" onclick={onClose}>완료</button>
			</div>
		</header>
		<div class="picker-filters">
			<div class="cat-tabs" role="tablist">
				<button type="button" class:active={categoryTab === 'ALL'} onclick={() => (categoryTab = 'ALL')}>
					전체
				</button>
				<button type="button" class:active={categoryTab === 'Pokémon'} onclick={() => (categoryTab = 'Pokémon')}>
					포켓몬
				</button>
				<button type="button" class:active={categoryTab === 'Trainer'} onclick={() => (categoryTab = 'Trainer')}>
					함정 · 트레이너
				</button>
				<button type="button" class:active={categoryTab === 'Energy'} onclick={() => (categoryTab = 'Energy')}>
					기본 에너지
				</button>
			</div>

			<select bind:value={typeFilter}>
				<option value="ALL">모든 속성</option>
				<option value="Fire">불꽃</option>
				<option value="Water">물</option>
				<option value="Grass">풀</option>
				<option value="Lightning">번개</option>
				<option value="Psychic">초</option>
				<option value="Fighting">격투</option>
				<option value="Darkness">악</option>
				<option value="Metal">강철</option>
				<option value="Colorless">무색</option>
			</select>

			<input type="search" placeholder="바인더 보유 카드 이름 검색..." bind:value={query} />
		</div>

		<div class="picker-grid-scroll">
			<div class="picker-grid">
				{#each binderPool as { card, count } (card.id)}
					{@const inDeck = collectionStore.activeDeck.cards[card.id] ?? 0}
					{@const basicEnergy = isBasicEnergyCard(card)}
					{@const ultraTrap = isUltraAceTrapCard(card)}
					{@const copyCap = ultraTrap ? 1 : 2}
					{@const maxed =
						(!basicEnergy &&
							(inDeck >= copyCap ||
								inDeck >= count ||
								(ultraTrap && ultraTrapCountInDeck >= 1))) ||
						remainingSlots === 0}
					<div class="picker-cell" class:selected={inDeck > 0} class:maxed>
						<div class="picker-card-wrap">
							<HoloCard {card} lod="hand" listItem onclick={() => handleAdd(card)} />
							<button
								type="button"
								class="btn-inspect-mini"
								title="{card.name} 상세 보기"
								aria-label="{card.name} 상세 보기"
								onclick={(e) => {
									e.stopPropagation();
									collectionStore.inspect(card);
								}}
							>
								🔍
							</button>
							{#if inDeck > 0}
								<span class="in-deck-tag">덱 {inDeck}{basicEnergy ? '장' : `/${copyCap}`}</span>
							{/if}
						</div>

						<div class="picker-cell-foot">
							<div class="picker-meta">
								<strong>{card.name}</strong>
								<small>{basicEnergy ? '기본 에너지 (무제한)' : `보유 ×${count} · ${estimateStandardCardCp(card)} CP`}</small>
							</div>
							<div class="picker-steppers">
								<button
									type="button"
									disabled={inDeck === 0}
									onclick={() => collectionStore.removeCardFromDeck(card.id)}
								>−</button>
								<button
									type="button"
									disabled={maxed}
									onclick={() => handleAdd(card)}
								>+</button>
							</div>
						</div>
					</div>
				{/each}
			</div>
		</div>
	</div>
</div>
<style>
	.picker-backdrop {
		position: fixed;
		inset: 0;
		z-index: 80;
		background: rgba(2, 6, 23, 0.82);
		backdrop-filter: blur(8px);
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 1.25rem;
	}

	.picker-modal {
		position: relative;
		width: min(1160px, 96vw);
		max-height: 88vh;
		background: #0b1224;
		border: 1px solid rgba(148, 163, 184, 0.28);
		border-radius: 20px;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		box-shadow: 0 28px 65px rgba(0, 0, 0, 0.65);
	}

	.picker-toast {
		position: absolute;
		bottom: 1.1rem;
		left: 50%;
		transform: translateX(-50%);
		z-index: 20;
		background: rgba(15, 23, 42, 0.95);
		border: 1px solid rgba(251, 191, 36, 0.6);
		color: #fde68a;
		padding: 0.5rem 1.05rem;
		border-radius: 999px;
		font-size: 0.82rem;
		font-weight: 700;
	}

	.picker-head {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
		padding: 1rem 1.25rem;
		border-bottom: 1px solid rgba(148, 163, 184, 0.18);
		background: rgba(15, 23, 42, 0.9);
	}
	.picker-head h3 {
		margin: 0;
		font-size: 1.02rem;
		color: #f8fafc;
	}
	.picker-head p {
		margin: 0.2rem 0 0;
		font-size: 0.78rem;
		color: #94a3b8;
	}
	.added-chip {
		color: #38bdf8;
		margin-left: 0.35rem;
	}
	.picker-head-right {
		display: flex;
		align-items: center;
		gap: 0.65rem;
	}
	.slot-status {
		padding: 0.35rem 0.75rem;
		border-radius: 999px;
		background: rgba(245, 158, 11, 0.18);
		color: #fcd34d;
		font-size: 0.8rem;
		font-weight: 800;
	}
	.slot-status.full {
		background: rgba(16, 185, 129, 0.22);
		color: #6ee7b7;
	}
	.btn-done {
		padding: 0.45rem 1.05rem;
		border-radius: 10px;
		border: 1px solid rgba(56, 189, 248, 0.55);
		background: linear-gradient(135deg, #0284c7, #2563eb);
		color: #ffffff;
		font-size: 0.84rem;
		font-weight: 800;
		cursor: pointer;
	}

	.picker-filters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.55rem;
		align-items: center;
		padding: 0.75rem 1.25rem;
		border-bottom: 1px solid rgba(148, 163, 184, 0.14);
		background: rgba(15, 23, 42, 0.65);
	}
	.cat-tabs {
		display: flex;
		gap: 0.3rem;
		flex-wrap: wrap;
	}
	.cat-tabs button {
		padding: 0.38rem 0.7rem;
		border-radius: 8px;
		border: 1px solid rgba(148, 163, 184, 0.24);
		background: #0f172a;
		color: #cbd5e1;
		font-size: 0.78rem;
		font-weight: 700;
		cursor: pointer;
	}
	.cat-tabs button.active {
		background: rgba(14, 165, 233, 0.25);
		border-color: rgba(56, 189, 248, 0.6);
		color: #f0f9ff;
	}
	.picker-filters select,
	.picker-filters input {
		background: #090f1f;
		border: 1px solid rgba(148, 163, 184, 0.3);
		color: #f8fafc;
		padding: 0.42rem 0.72rem;
		border-radius: 9px;
		font-size: 0.82rem;
	}
	.picker-filters input {
		flex: 1;
		min-width: 180px;
	}

	.picker-grid-scroll {
		flex: 1;
		overflow-y: auto;
		padding: 1.1rem 1.25rem 1.4rem;
	}
	.picker-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(152px, 1fr));
		gap: 1rem 0.85rem;
	}
	.picker-cell {
		display: flex;
		flex-direction: column;
		gap: 0.38rem;
		padding: 0.45rem;
		border-radius: 13px;
		background: rgba(15, 23, 42, 0.62);
		border: 1px solid rgba(148, 163, 184, 0.15);
	}
	.picker-cell.selected {
		border-color: rgba(56, 189, 248, 0.6);
		background: rgba(14, 165, 233, 0.1);
	}
	.picker-cell.maxed {
		opacity: 0.72;
	}
	.picker-card-wrap {
		position: relative;
	}
	.btn-inspect-mini {
		position: absolute;
		top: 6px;
		right: 6px;
		z-index: 6;
		width: 27px;
		height: 27px;
		border-radius: 999px;
		border: 1px solid rgba(255, 255, 255, 0.28);
		background: rgba(15, 23, 42, 0.75);
		color: #f8fafc;
		font-size: 0.76rem;
		cursor: pointer;
	}
	.in-deck-tag {
		position: absolute;
		bottom: 6px;
		left: 6px;
		z-index: 6;
		padding: 0.14rem 0.48rem;
		border-radius: 999px;
		background: rgba(2, 132, 199, 0.92);
		color: #f0f9ff;
		font-size: 0.71rem;
		font-weight: 800;
	}
	.picker-cell-foot {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.35rem;
	}
	.picker-meta {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.picker-meta strong {
		font-size: 0.79rem;
		color: #f1f5f9;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.picker-meta small {
		font-size: 0.68rem;
		color: #94a3b8;
	}
	.picker-steppers {
		display: flex;
		gap: 0.25rem;
	}
	.picker-steppers button {
		width: 24px;
		height: 24px;
		border-radius: 6px;
		border: 1px solid rgba(148, 163, 184, 0.3);
		background: #0f172a;
		color: #f8fafc;
		font-weight: 800;
		cursor: pointer;
	}
	.picker-steppers button:disabled {
		opacity: 0.35;
		cursor: not-allowed;
	}
</style>
