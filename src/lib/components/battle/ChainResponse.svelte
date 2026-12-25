<script lang="ts">
	import type { TacticalCard } from '#lib/domain/tactical-catalog';
	import { getTrapTierLabel } from '#lib/domain/tactical-types';
	import { TRAP_FX } from './fx/trap-presets';

	interface Props {
		/** 상대 행동의 종류 */
		trigger: 'on-attack' | 'on-summon';
		/** 2인 대전에서 응답할 사람 */
		responder?: string;
		/** 쓸 수 있는 함정과 놓인 자리 */
		traps: { slotIndex: number; card: TacticalCard }[];
		selected: number;
		/** 막기 전과 막은 뒤의 피해. 미리 알 수 없으면 null */
		guard: { before: number; after: number } | null;
		/** 답할 수 있는 시간(초). 제한이 없으면 null */
		secondsLeft: number | null;
		onselect: (slotIndex: number) => void;
		onfire: () => void;
		onpass: () => void;
		oninspect: (card: TacticalCard) => void;
	}

	let { trigger, responder, traps, selected, guard, secondsLeft, onselect, onfire, onpass, oninspect }: Props =
		$props();

	const card = $derived((traps.find((t) => t.slotIndex === selected) ?? traps[0]).card);
	const plainName = (c: TacticalCard) => c.name.replace(/^👑\s*/, '');
	const summary = $derived(card.tactical.trapId ? TRAP_FX[card.tactical.trapId].summary : '');
</script>

<div class="chain-response" role="dialog" aria-label="함정 응답">
	<div class="about">
		<div class="kicker">
			{responder ? `${responder} 응답 · ` : ''}{getTrapTierLabel(card.tactical.trapTier)} 함정
			{#if secondsLeft !== null}<b class="left" class:soon={secondsLeft <= 5}>{secondsLeft}초</b>{/if}
		</div>
		{#if traps.length > 1}
			<div class="choices">
				{#each traps as trap (trap.slotIndex)}
					<button
						type="button"
						class:active={trap.slotIndex === selected}
						aria-pressed={trap.slotIndex === selected}
						onclick={() => onselect(trap.slotIndex)}>{plainName(trap.card)}</button
					>
				{/each}
			</div>
		{:else}
			<strong>{plainName(card)}</strong>
		{/if}
		<p>
			{summary}
			{#if guard}<span class="guard">{guard.before} → <b>{guard.after}</b></span>{/if}
		</p>
	</div>
	<button type="button" class="detail" onclick={() => oninspect(card)}>자세히</button>
	<div class="actions">
		<button type="button" class="pass" onclick={onpass}>
			{trigger === 'on-attack' ? '그냥 맞기' : '넘기기'}
		</button>
		<button type="button" class="fire" onclick={onfire}>함정 발동</button>
	</div>
</div>

<style>
	.left {
		margin-left: 0.4rem;
		color: #fde047;
	}
	.left.soon {
		color: #fca5a5;
	}
	.chain-response {
		position: absolute;
		inset: auto 0 0;
		z-index: 40;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 0.75rem;
		padding: 0.9rem 1rem calc(1rem + env(safe-area-inset-bottom));
		border-top: 2px solid #c084fc;
		border-radius: 22px 22px 0 0;
		background: #0f1628;
		box-shadow: 0 -14px 40px rgba(2, 6, 18, 0.8);
		color: #f8fafc;
		animation: responseIn 0.2s ease-out;
	}
	.kicker {
		font-size: 0.82rem;
		font-weight: 700;
		color: #d8b4fe;
	}
	strong {
		display: block;
		font-size: 1.35rem;
		font-weight: 900;
		line-height: 1.35;
	}
	p {
		margin: 0.1rem 0 0;
		font-size: 0.95rem;
		color: #dbe3f0;
		word-break: keep-all;
	}
	.guard {
		margin-left: 0.35rem;
		white-space: nowrap;
		font-weight: 800;
	}
	.guard b {
		color: #4ade80;
	}
	button {
		border: none;
		border-radius: 14px;
		color: inherit;
		font-weight: 800;
		cursor: pointer;
	}
	.detail {
		align-self: start;
		min-height: 40px;
		padding: 0 0.95rem;
		border-radius: 99px;
		background: rgba(255, 255, 255, 0.12);
		font-size: 0.86rem;
	}
	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin: 0.3rem 0;
	}
	.choices button {
		min-height: 38px;
		padding: 0 0.8rem;
		background: rgba(255, 255, 255, 0.1);
		font-size: 0.95rem;
	}
	.choices button.active {
		background: #f5f3ff;
		color: #3b0764;
	}
	.actions {
		grid-column: 1 / -1;
		display: grid;
		grid-template-columns: 1fr 1.5fr;
		gap: 0.6rem;
	}
	.actions button {
		min-height: 54px;
		font-size: 1.08rem;
		font-weight: 900;
	}
	.pass {
		background: #27324b;
	}
	.fire {
		background: #9333ea;
		box-shadow: 0 0 20px rgba(168, 85, 247, 0.55);
	}
	@keyframes responseIn {
		from {
			opacity: 0;
			transform: translateY(40px);
		}
	}
	/* 넓거나 낮은 화면에서는 한 줄로 놓아 함정 존을 가리지 않는다 */
	:global(.tac-table.wide) .chain-response {
		inset: auto auto 14px 50%;
		grid-template-columns: minmax(0, 1fr) auto auto;
		align-items: center;
		width: min(760px, 94%);
		margin-left: calc(min(760px, 94%) / -2);
		border: 2px solid #c084fc;
		border-radius: 20px;
	}
	:global(.tac-table.wide) .detail {
		align-self: center;
	}
	:global(.tac-table.wide) .actions {
		grid-column: auto;
	}
	:global(.tac-table.wide) .actions button {
		padding: 0 1.4rem;
		white-space: nowrap;
	}
	@container (max-height: 620px) {
		.chain-response {
			gap: 0.4rem;
			padding: 0.5rem 0.85rem calc(0.55rem + env(safe-area-inset-bottom));
		}
		strong {
			font-size: 1.1rem;
			line-height: 1.2;
		}
		p {
			font-size: 0.86rem;
		}
		.actions button {
			min-height: 42px;
			font-size: 0.98rem;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.chain-response {
			animation: none;
		}
	}
</style>
