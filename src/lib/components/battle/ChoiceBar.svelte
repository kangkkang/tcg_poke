<script lang="ts">
	import type { TacticalSpot } from '#lib/domain/tactical-choices';

	/** 판에서 자리를 고르는 동안 보여 줄 것 */
	export interface BoardChoice {
		title: string;
		/** 2인 대전에서 고를 사람 */
		chooser?: string;
		/** 고르기 전에 던진 동전 */
		coins?: boolean[];
		spots: TacticalSpot[];
		/** 없으면 무를 수 없는 선택이다 */
		cancel?: () => void;
		choose: (spot: TacticalSpot) => void;
	}

	/** secondsLeft: 고를 수 있는 시간(초). 제한이 없으면 null */
	let { choice, secondsLeft }: { choice: BoardChoice; secondsLeft: number | null } = $props();
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape') choice.cancel?.();
	}}
/>

<div class="choice-bar" role="status">
	<div>
		{#if choice.chooser}<span class="kicker">{choice.chooser} 선택{secondsLeft === null ? '' : ` · ${secondsLeft}초`}</span>{/if}
		<strong>{choice.title}</strong>
		{#if choice.coins}
			<span class="coins" aria-label="동전 앞면 {choice.coins.filter(Boolean).length}번">
				{#each choice.coins as heads, i (i)}
					<i class:heads>{heads ? '앞' : '뒤'}</i>
				{/each}
			</span>
		{:else}
			<span class="hint">밝은 카드를 누르세요</span>
		{/if}
	</div>
	{#if choice.cancel}<button type="button" onclick={choice.cancel}>취소</button>{/if}
</div>

<style>
	.choice-bar {
		position: absolute;
		inset: auto 0 0;
		z-index: 40;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.9rem;
		padding: 1rem 1rem calc(1.1rem + env(safe-area-inset-bottom));
		border-top: 2px solid #38bdf8;
		border-radius: 22px 22px 0 0;
		background: #0f1628;
		box-shadow: 0 -14px 40px rgba(2, 6, 18, 0.8);
		color: #f8fafc;
		animation: choiceIn 0.2s ease-out;
	}
	.kicker {
		display: block;
		font-size: 0.86rem;
		font-weight: 700;
		color: #7dd3fc;
	}
	strong {
		display: block;
		font-size: 1.15rem;
		font-weight: 900;
		line-height: 1.35;
		word-break: keep-all;
	}
	.hint {
		font-size: 0.92rem;
		color: #cbd5e1;
	}
	.coins {
		display: flex;
		gap: 0.4rem;
		margin-top: 0.4rem;
	}
	.coins i {
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border-radius: 50%;
		background: #475569;
		color: #e2e8f0;
		font-size: 0.86rem;
		font-style: normal;
		font-weight: 900;
	}
	.coins i.heads {
		background: #facc15;
		color: #451a03;
	}
	button {
		flex-shrink: 0;
		min-width: 84px;
		min-height: 52px;
		border: none;
		border-radius: 14px;
		background: #27324b;
		color: inherit;
		font-size: 1.02rem;
		font-weight: 800;
		cursor: pointer;
	}
	:global(.tac-table.wide) .choice-bar {
		inset: auto auto 14px 50%;
		width: min(560px, 94%);
		margin-left: calc(min(560px, 94%) / -2);
		padding: 0.9rem 1.1rem;
		border: 2px solid #38bdf8;
		border-radius: 20px;
	}
	@container (max-height: 620px) {
		.choice-bar,
		:global(.tac-table.wide) .choice-bar {
			padding-block: 0.5rem;
		}
		strong {
			font-size: 1rem;
		}
		button {
			min-height: 44px;
		}
	}
	@keyframes choiceIn {
		from {
			opacity: 0;
			transform: translateY(40px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.choice-bar {
			animation: none;
		}
	}
</style>
