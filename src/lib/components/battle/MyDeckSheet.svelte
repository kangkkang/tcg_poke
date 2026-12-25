<script lang="ts">
	import HoloCard from '../HoloCard.svelte';
	import type { TacticalCard } from '#lib/domain/tactical-catalog';

	interface Props {
		title?: string;
		/** 매치 시작 때의 덱 전체, 또는 펼쳐 볼 카드 */
		cards: TacticalCard[];
		/** 아직 뽑지 않은 카드 수 */
		remaining?: number;
		onclose: () => void;
		oninspect: (card: TacticalCard) => void;
	}

	let { title = '🎴 내 덱', cards, remaining, onclose, oninspect }: Props = $props();

	const ORDER: Record<string, number> = { Pokémon: 0, Trainer: 1, Energy: 2 };
	const groups = $derived.by(() => {
		const byCard = new Map<string, { card: TacticalCard; count: number }>();
		for (const card of cards) {
			const key = `${card.setId}-${card.number}-${card.name}`;
			const found = byCard.get(key);
			if (found) found.count += 1;
			else byCard.set(key, { card, count: 1 });
		}
		return [...byCard.entries()].sort(
			([, a], [, b]) =>
				(ORDER[a.card.supertype] ?? 9) - (ORDER[b.card.supertype] ?? 9) ||
				a.card.name.localeCompare(b.card.name, 'ko')
		);
	});
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />

<div class="deck-backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && onclose()}>
	<div class="deck-sheet" role="dialog" aria-modal="true" aria-label={title}>
		<div class="deck-head">
			<strong>{title} {cards.length}장</strong>
			<span>{remaining === undefined ? '' : `덱에 남은 카드 ${remaining}장`}</span>
			<button type="button" aria-label="닫기" onclick={onclose}>✕</button>
		</div>
		<div class="deck-row">
			{#each groups as [key, { card, count }] (key)}
				<div class="deck-item">
					<div class="deck-card">
						<HoloCard {card} lod="hand" listItem eagerImage onclick={() => oninspect(card)} />
						<span class="deck-count">×{count}</span>
					</div>
					<span class="deck-name">{card.name.replace(/\s*\[FLIP\]$/, '')}</span>
				</div>
			{/each}
		</div>
	</div>
</div>

<style>
	.deck-backdrop {
		position: fixed;
		inset: 0;
		z-index: 90;
		display: flex;
		align-items: flex-end;
		justify-content: center;
		background: rgba(3, 7, 18, 0.7);
	}
	.deck-sheet {
		width: min(100%, 980px);
		padding: 0.9rem 0 calc(1rem + env(safe-area-inset-bottom));
		border-radius: 20px 20px 0 0;
		border-top: 1px solid rgba(56, 189, 248, 0.45);
		background: #0d1220;
		color: #f1f5f9;
	}
	.deck-head {
		display: flex;
		align-items: center;
		gap: 0.7rem;
		padding: 0 1rem 0.6rem;
	}
	.deck-head span {
		flex: 1;
		font-size: 0.78rem;
		color: #94a3b8;
	}
	.deck-head button {
		width: 44px;
		height: 44px;
		border-radius: 50%;
		border: 1px solid rgba(255, 255, 255, 0.22);
		background: rgba(255, 255, 255, 0.06);
		color: #f8fafc;
		font-size: 1rem;
		cursor: pointer;
	}
	.deck-row {
		display: flex;
		gap: 0.7rem;
		padding: 0.2rem 1rem 0.4rem;
		overflow-x: auto;
		overscroll-behavior-x: contain;
	}
	.deck-item {
		flex: 0 0 124px;
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}
	.deck-card {
		position: relative;
	}
	.deck-count {
		position: absolute;
		right: 6px;
		bottom: 6px;
		z-index: 2;
		padding: 0.1rem 0.5rem;
		border-radius: 999px;
		background: rgba(2, 6, 23, 0.9);
		color: #fde68a;
		font-size: 0.78rem;
		font-weight: 800;
		pointer-events: none;
	}
	.deck-name {
		overflow: hidden;
		font-size: 0.76rem;
		text-align: center;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
