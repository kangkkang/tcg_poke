<script lang="ts">
	import { getEnergyMeta, type AttackOption } from './battle-helpers';

	interface Props {
		attackerName: string;
		targetName: string;
		/** 내 포켓몬의 타입 색 */
		color: string;
		/** 상대가 뒷면이면 null */
		targetHp: { now: number; max: number } | null;
		/** PC에서 창을 띄울 내 출전 존 번호. 없으면 화면 아래에서 연다 */
		besideSlot: number | null;
		options: AttackOption[];
		onpick: (attackIndex: number) => void;
		onclose: () => void;
	}

	let { attackerName, targetName, color, targetHp, besideSlot, options, onpick, onclose }: Props = $props();

	const BESIDE_WIDTH = 380;
	let layer = $state<HTMLElement | null>(null);
	let place = $state('');
	$effect(() => {
		if (besideSlot === null || !layer) return;
		const slot = document.querySelector(`[data-slot="me-front-${besideSlot}"]`);
		if (!slot) return;
		const base = layer.getBoundingClientRect();
		const rect = slot.getBoundingClientRect();
		const top = Math.max(14, Math.min(rect.top - base.top, base.height - 320));
		const left = Math.min(rect.right - base.left + 14, base.width - BESIDE_WIDTH - 14);
		place = `left:${left}px; width:${BESIDE_WIDTH}px; top:${top}px; max-height:${base.height - top - 14}px`;
	});

	const percent = (hp: number) => (targetHp ? (hp / targetHp.max) * 100 : 0);
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape') onclose();
	}}
/>

<div class="picker-layer" class:beside={besideSlot !== null} bind:this={layer} style="--type:{color}">
	<button type="button" class="picker-dim" aria-label="기술 선택 닫기" onclick={onclose}></button>
	<div class="picker" role="dialog" aria-modal="true" aria-label="기술 선택" style={place}>
		<div class="picker-head">
			<strong>{attackerName}</strong>
			<span aria-hidden="true">→</span>
			<strong class="target">{targetName}</strong>
			{#if targetHp}<span class="target-hp">체력 {targetHp.now}</span>{/if}
			<button type="button" class="picker-close" aria-label="닫기" onclick={onclose}>✕</button>
		</div>
		{#each options as opt (opt.index)}
			{@const left = targetHp ? Math.max(0, targetHp.now - Number(opt.damage)) : 0}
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
				{/if}
				{#if opt.text || opt.hitWeakness}
					<span class="row-note">
						{#if opt.hitWeakness}<b>약점 +20 포함</b>{/if}
						{opt.text ?? ''}
					</span>
				{/if}
				{#if targetHp && !opt.disabledReason && !opt.aimed && Number(opt.damage) > 0}
					<span class="row-result">
						<span class="bar">
							<i class="lost" style="width:{percent(targetHp.now)}%"></i>
							<i class="left" style="width:{percent(left)}%"></i>
						</span>
						{#if left === 0}
							<b class="ko">기절!</b>
						{:else}
							<b>{targetHp.now} → {left}</b>
						{/if}
					</span>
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
		align-items: flex-end;
		justify-content: center;
	}
	.picker-dim {
		position: absolute;
		inset: 0;
		border: none;
		background: transparent;
		cursor: default;
	}
	.picker {
		position: relative;
		width: 100%;
		max-height: 62%;
		overflow-y: auto;
		padding: 0.9rem 0.9rem calc(1rem + env(safe-area-inset-bottom));
		border-radius: 22px 22px 0 0;
		border: 1px solid rgba(255, 255, 255, 0.2);
		background: rgba(13, 20, 36, 0.97);
		color: #f8fafc;
		box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
		animation: pickerIn 0.18s ease-out;
	}
	.picker-head {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		font-size: 1.05rem;
	}
	.picker-head .target {
		color: #fca5a5;
	}
	.target-hp {
		margin-left: auto;
		font-size: 0.88rem;
		font-weight: 700;
		color: #cbd5e1;
	}
	.picker-close {
		width: 40px;
		height: 40px;
		border-radius: 50%;
		border: none;
		background: rgba(255, 255, 255, 0.1);
		color: #e2e8f0;
		font-size: 1rem;
		cursor: pointer;
	}
	.picker-head > strong:nth-of-type(2):last-of-type:not(:has(~ .target-hp)) {
		margin-right: auto;
	}
	.picker-row {
		display: flex;
		flex-direction: column;
		gap: 0.32rem;
		width: 100%;
		min-height: 58px;
		margin-top: 0.55rem;
		padding: 0.7rem 0.9rem;
		border-radius: 15px;
		border: 1.5px solid var(--type);
		background: linear-gradient(
			100deg,
			color-mix(in srgb, var(--type) 46%, #0d1424),
			color-mix(in srgb, var(--type) 18%, #0d1424)
		);
		color: inherit;
		text-align: left;
		cursor: pointer;
	}
	.picker-row:hover:not(:disabled),
	.picker-row:focus-visible {
		filter: brightness(1.18);
	}
	.picker-row:disabled {
		border-color: rgba(148, 163, 184, 0.3);
		background: rgba(148, 163, 184, 0.08);
		color: #a3b1c6;
		cursor: not-allowed;
	}
	.row-main {
		display: flex;
		align-items: center;
		gap: 0.55rem;
	}
	.row-main strong {
		font-size: 1.12rem;
		font-weight: 800;
	}
	.row-cost {
		display: inline-flex;
		gap: 3px;
	}
	.row-cost i {
		width: 16px;
		height: 16px;
		border-radius: 50%;
		border: 1.5px solid rgba(255, 255, 255, 0.75);
	}
	.row-dmg {
		margin-left: auto;
		font-size: 1.65rem;
		font-weight: 900;
		line-height: 1;
	}
	.row-note {
		font-size: 0.82rem;
		line-height: 1.35;
		color: #e5e9f2;
	}
	.row-note b {
		color: #fde047;
	}
	.picker-row:disabled .row-note {
		color: inherit;
	}
	.picker-row:disabled .row-note.blocked {
		color: #fca5a5;
	}
	.row-result {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		font-size: 0.92rem;
	}
	.bar {
		position: relative;
		flex: 1;
		height: 9px;
		border-radius: 99px;
		background: rgba(2, 6, 18, 0.8);
		overflow: hidden;
	}
	.bar i {
		position: absolute;
		left: 0;
		top: 0;
		bottom: 0;
	}
	.bar .lost {
		background: #fecaca;
	}
	.bar .left {
		background: #4ade80;
	}
	.ko {
		color: #fde047;
	}
	.picker-empty {
		margin: 0.6rem 0 0.2rem;
		font-size: 0.9rem;
		color: #cbd5e1;
	}
	@keyframes pickerIn {
		from {
			opacity: 0;
			transform: translateY(24px);
		}
	}
	.beside .picker {
		position: absolute;
		padding: 0.9rem;
		border-radius: 20px;
	}
	@media (prefers-reduced-motion: reduce) {
		.picker {
			animation: none;
		}
	}
</style>
