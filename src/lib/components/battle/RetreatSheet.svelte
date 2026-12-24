<script lang="ts">
	interface Props {
		name: string;
		cost: number;
		attached: number;
		onconfirm: () => void;
		onclose: () => void;
	}

	let { name, cost, attached, onconfirm, onclose }: Props = $props();
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape') onclose();
	}}
/>

<div class="retreat-layer">
	<button type="button" class="retreat-dim" aria-label="후퇴 취소" onclick={onclose}></button>
	<div class="retreat-card" role="dialog" aria-modal="true" aria-label="후퇴 확인">
		<h3>{name} 후퇴</h3>
		<p>
			손패로 되돌리고 피해와 상태이상을 없앱니다.
			{attached > 0 ? `붙은 에너지 ${attached}개는 모두 버립니다. (후퇴 비용 ${cost})` : '후퇴 비용이 없습니다.'}
		</p>
		<p class="sub">이번 차례에는 이 카드를 다시 소환할 수 없습니다.</p>
		<div class="retreat-actions">
			<button type="button" onclick={onclose}>취소</button>
			<button type="button" class="go" onclick={onconfirm}>후퇴</button>
		</div>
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
	.sub {
		font-size: 0.82rem;
		color: #cbd5e1;
	}
	.retreat-actions {
		display: flex;
		gap: 0.6rem;
		margin-top: 0.9rem;
	}
	.retreat-actions button {
		flex: 1;
		min-height: 48px;
		border-radius: 12px;
		border: 1px solid rgba(255, 255, 255, 0.2);
		background: transparent;
		color: inherit;
		font-size: 0.95rem;
		font-weight: 800;
		cursor: pointer;
	}
	.retreat-actions .go {
		border-color: #38bdf8;
		background: rgba(56, 189, 248, 0.24);
	}
</style>
