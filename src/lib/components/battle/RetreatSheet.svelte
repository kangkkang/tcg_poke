<script lang="ts">
	export interface RetreatOption {
		index: number;
		label: string;
		note: string;
		disabled: boolean;
	}

	interface Props {
		name: string;
		options: RetreatOption[];
		onpick: (benchIndex: number) => void;
		onclose: () => void;
	}

	let { name, options, onpick, onclose }: Props = $props();
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape') onclose();
	}}
/>

<div class="retreat-layer">
	<button type="button" class="retreat-dim" aria-label="후퇴 취소" onclick={onclose}></button>
	<div class="retreat-card" role="dialog" aria-modal="true" aria-label="후퇴할 자리 선택">
		<h3>{name} 후퇴</h3>
		<p>옮길 대기 자리를 고르세요. 피해, 상태이상, 에너지는 그대로 유지됩니다.</p>
		{#each options as opt (opt.index)}
			<button type="button" class="opt" disabled={opt.disabled} onclick={() => onpick(opt.index)}>
				<strong>{opt.label}</strong>
				<span>{opt.note}</span>
			</button>
		{/each}
		<button type="button" class="cancel" onclick={onclose}>취소</button>
	</div>
</div>

<style>
	.retreat-layer {
		position: fixed;
		inset: 0;
		z-index: 240;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 1rem;
	}
	.retreat-dim {
		position: absolute;
		inset: 0;
		border: none;
		background: rgba(3, 7, 18, 0.58);
		cursor: default;
	}
	.retreat-card {
		position: relative;
		width: min(380px, 100%);
		padding: 1.1rem;
		border-radius: 18px;
		border: 1px solid rgba(56, 189, 248, 0.5);
		background: #0f172a;
		color: #f8fafc;
		box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
	}
	h3 {
		margin: 0 0 0.5rem;
		font-size: 1.05rem;
	}
	p {
		margin: 0 0 0.4rem;
		font-size: 0.92rem;
		line-height: 1.5;
		word-break: keep-all;
	}
	.opt,
	.cancel {
		display: block;
		width: 100%;
		min-height: 52px;
		margin-top: 0.5rem;
		padding: 0.55rem 0.85rem;
		border-radius: 12px;
		border: 1px solid rgba(56, 189, 248, 0.55);
		background: rgba(56, 189, 248, 0.16);
		color: inherit;
		text-align: left;
		cursor: pointer;
	}
	.opt strong,
	.opt span {
		display: block;
	}
	.opt span {
		margin-top: 0.1rem;
		font-size: 0.8rem;
		color: #cbd5e1;
	}
	.opt:disabled {
		border-color: rgba(148, 163, 184, 0.3);
		background: rgba(148, 163, 184, 0.08);
		color: #94a3b8;
		cursor: not-allowed;
	}
	.cancel {
		min-height: 44px;
		border-color: rgba(255, 255, 255, 0.2);
		background: transparent;
		text-align: center;
		font-weight: 800;
	}
</style>
