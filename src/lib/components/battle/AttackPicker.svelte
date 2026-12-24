<script lang="ts">
	import { getEnergyMeta, type AttackOption } from './battle-helpers';

	interface Props {
		attackerName: string;
		targetName: string;
		options: AttackOption[];
		onpick: (attackIndex: number) => void;
		onclose: () => void;
	}

	let { attackerName, targetName, options, onpick, onclose }: Props = $props();
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape') onclose();
	}}
/>

<div class="picker-layer">
	<button type="button" class="picker-dim" aria-label="기술 선택 닫기" onclick={onclose}></button>
	<div class="picker" role="dialog" aria-modal="true" aria-label="기술 선택">
		<div class="picker-head">
			<strong>{attackerName}</strong>
			<span aria-hidden="true">➔</span>
			<strong class="target">{targetName}</strong>
			<button type="button" class="picker-close" aria-label="닫기" onclick={onclose}>✕</button>
		</div>
		{#each options as opt (opt.index)}
			<button
				type="button"
				class="picker-row"
				disabled={Boolean(opt.disabledReason)}
				onclick={() => onpick(opt.index)}
			>
				<span class="row-main">
					<span class="row-cost">
						{#each opt.cost as c, i (i)}
							<i style="background:{getEnergyMeta(c).color}" title={getEnergyMeta(c).label}></i>
						{/each}
					</span>
					<strong>{opt.name}</strong>
					<span class="row-dmg">{opt.damage}</span>
				</span>
				{#if opt.disabledReason}
					<span class="row-note blocked">{opt.disabledReason}</span>
				{:else if opt.hitWeakness}
					<span class="row-note weak">약점! 피해 +20 포함</span>
				{/if}
			</button>
		{:else}
			<p class="picker-empty">사용할 수 있는 기술이 없습니다.</p>
		{/each}
	</div>
</div>

<style>
	.picker-layer {
		position: fixed;
		inset: 0;
		z-index: 240;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 1rem;
	}
	.picker-dim {
		position: absolute;
		inset: 0;
		border: none;
		background: rgba(3, 7, 18, 0.58);
		cursor: default;
	}
	.picker {
		position: relative;
		width: min(420px, 100%);
		max-height: 80dvh;
		overflow-y: auto;
		padding: 0.9rem;
		border-radius: 18px;
		border: 1px solid rgba(250, 204, 21, 0.45);
		background: #0f172a;
		color: #f8fafc;
		box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
		animation: pickerIn 0.16s ease-out;
	}
	.picker-head {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-bottom: 0.7rem;
		font-size: 0.95rem;
	}
	.picker-head .target {
		color: #fca5a5;
	}
	.picker-close {
		margin-left: auto;
		width: 40px;
		height: 40px;
		border-radius: 50%;
		border: 1px solid rgba(255, 255, 255, 0.2);
		background: transparent;
		color: #e2e8f0;
		font-size: 1rem;
		cursor: pointer;
	}
	.picker-row {
		display: block;
		width: 100%;
		min-height: 56px;
		margin-top: 0.5rem;
		padding: 0.7rem 0.85rem;
		border-radius: 12px;
		border: 1px solid rgba(250, 204, 21, 0.5);
		background: rgba(250, 204, 21, 0.13);
		color: inherit;
		text-align: left;
		cursor: pointer;
	}
	.picker-row:hover:not(:disabled) {
		background: rgba(250, 204, 21, 0.24);
	}
	.picker-row:disabled {
		border-color: rgba(148, 163, 184, 0.3);
		background: rgba(148, 163, 184, 0.08);
		color: #94a3b8;
		cursor: not-allowed;
	}
	.row-main {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		font-size: 1rem;
	}
	.row-cost {
		display: inline-flex;
		gap: 3px;
	}
	.row-cost i {
		width: 13px;
		height: 13px;
		border-radius: 50%;
	}
	.row-dmg {
		margin-left: auto;
		font-size: 1.15rem;
		font-weight: 900;
		color: #fde047;
	}
	.picker-row:disabled .row-dmg {
		color: inherit;
	}
	.row-note {
		display: block;
		margin-top: 0.25rem;
		font-size: 0.8rem;
	}
	.row-note.blocked {
		color: #fca5a5;
	}
	.row-note.weak {
		color: #fde68a;
	}
	.picker-empty {
		margin: 0.4rem 0;
		font-size: 0.9rem;
		color: #cbd5e1;
	}
	@keyframes pickerIn {
		from {
			opacity: 0;
			transform: translateY(14px);
		}
	}
	@media (max-width: 899px) {
		.picker-layer {
			align-items: flex-end;
			padding: 0;
		}
		.picker {
			width: 100%;
			border-radius: 18px 18px 0 0;
			padding-bottom: calc(1rem + env(safe-area-inset-bottom));
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.picker {
			animation: none;
		}
	}
</style>
