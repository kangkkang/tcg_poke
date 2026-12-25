<script lang="ts">
	import { getEnergyMeta, type AttackOption } from './battle-helpers';

	interface Props {
		options: AttackOption[];
		/** 고른 기술. 쓸 수 있는 기술이 없으면 null */
		selected: number | null;
		/** 내 포켓몬의 타입 색 */
		color: string;
		hint: string;
		onselect: (index: number) => void;
		onclose: () => void;
	}

	let { options, selected, color, hint, onselect, onclose }: Props = $props();
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape') onclose();
	}}
/>

<div class="move-bar" role="group" aria-label="기술 고르기" style="--type:{color}">
	<div class="hint">
		<span>{hint}</span>
		<button type="button" onclick={onclose}>취소</button>
	</div>
	<div class="moves">
		{#each options as opt (opt.index)}
			<button
				type="button"
				class="move"
				class:active={opt.index === selected}
				class:blocked={Boolean(opt.disabledReason)}
				aria-pressed={opt.index === selected}
				onclick={() => onselect(opt.index)}
			>
				<span class="main">
					<span class="cost">
						{#each opt.cost as c, i (i)}
							<i style="background:{getEnergyMeta(c).color}" title={getEnergyMeta(c).label}></i>
						{/each}
					</span>
					<strong>{opt.name}</strong>
					<b>{opt.damage}</b>
				</span>
				{#if opt.disabledReason}
					<small class="reason">{opt.disabledReason}</small>
				{:else if opt.index === selected && (opt.text || opt.hitWeakness)}
					<small>{opt.hitWeakness ? '약점이라 피해 +20. ' : ''}{opt.text ?? ''}</small>
				{/if}
			</button>
		{:else}
			<p>사용할 수 있는 기술이 없습니다.</p>
		{/each}
	</div>
</div>

<style>
	.move-bar {
		grid-area: ha;
		position: relative;
		z-index: 24;
		align-self: end;
		height: 0;
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		padding: 0 10px;
	}
	.hint {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.6rem;
		margin-bottom: 0.35rem;
		padding-left: 0.3rem;
		font-size: 0.86rem;
		font-weight: 700;
		text-shadow: 0 1px 5px #000;
	}
	.hint button {
		flex-shrink: 0;
		min-height: 32px;
		padding: 0 0.9rem;
		border: none;
		border-radius: 99px;
		background: #27324b;
		color: #f8fafc;
		font-size: 0.82rem;
		font-weight: 800;
		cursor: pointer;
	}
	.moves {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
	}
	.move {
		width: 100%;
		min-height: 48px;
		padding: 0.45rem 0.85rem;
		border: 2px solid color-mix(in srgb, var(--type) 60%, transparent);
		border-radius: 15px;
		background: linear-gradient(
			100deg,
			color-mix(in srgb, var(--type) 40%, #0d1424),
			color-mix(in srgb, var(--type) 16%, #0d1424)
		);
		color: #f8fafc;
		text-align: left;
		cursor: pointer;
	}
	.move.active {
		border-color: #fde047;
		box-shadow: 0 0 16px rgba(253, 224, 71, 0.55);
	}
	.move.blocked {
		border-color: rgba(148, 163, 184, 0.3);
		background: #1a2234;
		color: #a3b1c6;
	}
	.main {
		display: flex;
		align-items: center;
		gap: 0.55rem;
	}
	.main strong {
		font-size: 1.05rem;
		font-weight: 800;
	}
	.main b {
		margin-left: auto;
		font-size: 1.45rem;
		font-weight: 900;
		line-height: 1;
		white-space: nowrap;
	}
	.cost {
		display: inline-flex;
		flex-shrink: 0;
		gap: 3px;
	}
	.cost i {
		width: 15px;
		height: 15px;
		border: 1.5px solid rgba(255, 255, 255, 0.75);
		border-radius: 50%;
	}
	small {
		display: block;
		margin-top: 0.2rem;
		font-size: 0.8rem;
		line-height: 1.35;
		word-break: keep-all;
	}
	small.reason {
		color: #fca5a5;
	}
	p {
		margin: 0;
		padding: 0.8rem 1rem;
		border-radius: 15px;
		background: #1a2234;
		font-size: 0.95rem;
	}
	:global(.tac-table.wide) .move-bar {
		position: absolute;
		bottom: 14px;
		left: 50%;
		width: min(720px, 56cqw);
		padding: 0;
		transform: translateX(-50%);
	}
	:global(.tac-table.wide) .moves {
		flex-direction: row;
		align-items: stretch;
	}
	:global(.tac-table.wide) .move {
		flex: 1;
		min-width: 0;
	}
	@container (max-height: 620px) {
		.move {
			min-height: 40px;
			padding-block: 0.25rem;
		}
		.main strong {
			font-size: 0.95rem;
		}
		.main b {
			font-size: 1.2rem;
		}
		.hint {
			margin-bottom: 0.2rem;
			font-size: 0.8rem;
		}
		small {
			display: -webkit-box;
			overflow: hidden;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			line-clamp: 2;
			font-size: 0.74rem;
		}
	}
</style>
