<script lang="ts">
	import HoloCard from '../HoloCard.svelte';
	import type { TacticalCard } from '#lib/domain/tactical-catalog';
	import {
		getTrapTierLabel,
		type TacticalChainPrompt,
		type TacticalPlayerState
	} from '#lib/domain/tactical-types';

	let {
		pendingChain,
		defenderPlayer,
		onInspectCard,
		onRespondChain
	}: {
		pendingChain: TacticalChainPrompt | null;
		defenderPlayer: TacticalPlayerState | null;
		onInspectCard: (card: TacticalCard) => void;
		onRespondChain: (slotIdx: number | null) => void;
	} = $props();
</script>

{#if pendingChain && defenderPlayer}
	<div class="chain-modal-overlay" role="dialog" aria-label="함정 체인 발동 확인">
		<div class="chain-modal-box">
			<div class="chain-kicker">⚡ TRAP CHAIN INTERRUPT · {defenderPlayer.name} 응답</div>
			<h3>{pendingChain.headline}</h3>
			<p>{pendingChain.detail}</p>

			<div class="chain-trap-list">
				{#each pendingChain.availableTrapSlotIndices as slotIdx}
					{@const trapSlot = defenderPlayer.trapRow[slotIdx]}
					{#if trapSlot}
						<div class="chain-trap-row">
							<div class="chain-holo-thumb">
								<HoloCard
									card={trapSlot.card}
									lod="board"
									eagerImage={true}
									onclick={() => onInspectCard(trapSlot.card)}
								/>
							</div>
							<div class="ct-meta">
								<span class="ct-tier">
									{getTrapTierLabel(trapSlot.card.tactical.trapTier)} · 함정 {slotIdx + 1}
								</span>
								<strong>{trapSlot.card.name.replace(/^👑\s*/, '')}</strong>
								<span>{(trapSlot.card.tactical.trapEffect ?? '').replace(/^\[[^\]]+\]\s*/, '')}</span>
								<div class="ct-btns">
									<button type="button" class="ct-fire-btn" onclick={() => onRespondChain(slotIdx)}>
										⚡ 체인 발동
									</button>
									<button
										type="button"
										class="ct-inspect-btn"
										onclick={() => onInspectCard(trapSlot.card)}
									>
										상세
									</button>
								</div>
							</div>
						</div>
					{/if}
				{/each}
			</div>

			<button type="button" class="chain-pass-btn" onclick={() => onRespondChain(null)}>
				발동 안 함 (그대로 통과)
			</button>
		</div>
	</div>
{/if}

<style>
	.chain-modal-overlay {
		position: fixed;
		inset: 0;
		background: rgba(3, 7, 18, 0.78);
		backdrop-filter: blur(5px);
		display: grid;
		place-items: center;
		z-index: 90;
		padding: 1rem;
	}
	.chain-modal-box {
		width: min(500px, 100%);
		background: linear-gradient(180deg, #1e1b4b, #0f172a);
		border: 2px solid #e879f9;
		border-radius: 20px;
		padding: 1.2rem;
		box-shadow: 0 24px 70px rgba(217, 70, 239, 0.38);
		color: #fff;
	}
	.chain-kicker {
		font-size: 0.72rem;
		font-weight: 900;
		color: #f0abfc;
		letter-spacing: 0.06em;
	}
	.chain-modal-box h3 {
		margin: 0.35rem 0 0.25rem;
		font-size: 1.05rem;
	}
	.chain-modal-box p {
		margin: 0 0 0.85rem;
		font-size: 0.8rem;
		color: #cbd5e1;
	}
	.chain-trap-list {
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
	}
	.chain-trap-row {
		display: flex;
		align-items: center;
		gap: 0.8rem;
		width: 100%;
		text-align: left;
		padding: 0.65rem;
		border-radius: 14px;
		background: rgba(217, 70, 239, 0.14);
		border: 1px solid rgba(240, 171, 252, 0.5);
		color: #fff;
	}
	.chain-holo-thumb {
		width: 68px;
		flex-shrink: 0;
	}
	.ct-meta {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 3px;
		font-size: 0.76rem;
	}
	.ct-tier {
		font-size: 0.66rem;
		color: #fde047;
		font-weight: 800;
	}
	.ct-btns {
		display: flex;
		gap: 0.4rem;
		margin-top: 0.35rem;
	}
	.ct-fire-btn {
		padding: 0.36rem 0.75rem;
		border-radius: 8px;
		border: none;
		background: linear-gradient(135deg, #d946ef, #ec4899);
		color: #fff;
		font-size: 0.74rem;
		font-weight: 900;
		cursor: pointer;
	}
	.ct-inspect-btn {
		padding: 0.36rem 0.6rem;
		border-radius: 8px;
		border: 1px solid rgba(255, 255, 255, 0.25);
		background: rgba(15, 23, 42, 0.75);
		color: #e2e8f0;
		font-size: 0.72rem;
		font-weight: 800;
		cursor: pointer;
	}
	.chain-pass-btn {
		margin-top: 0.75rem;
		width: 100%;
		padding: 0.65rem;
		border-radius: 10px;
		border: 1px solid rgba(148, 163, 184, 0.35);
		background: rgba(15, 23, 42, 0.85);
		color: #cbd5e1;
		font-weight: 800;
		cursor: pointer;
	}
</style>
