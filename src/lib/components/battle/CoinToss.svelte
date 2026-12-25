<script lang="ts">
	import { onDestroy } from 'svelte';

	interface Props {
		/** 앞뒤를 고른 사람이 먼저 하게 되는지 */
		won: boolean;
		/** 2인 대전에서 앞뒤를 고를 사람 */
		caller?: string;
		/** 먼저 하는 쪽을 알리는 글 */
		turnLabel: string;
		ondone: () => void;
	}

	let { won, caller, turnLabel, ondone }: Props = $props();

	const SPIN_MS = 1500;
	const RESULT_MS = 1000;
	const TURN_MS = 1700;

	let step = $state<'call' | 'spin' | 'result' | 'turn'>('call');
	let heads = $state(true);
	let timer: ReturnType<typeof setTimeout> | undefined;
	onDestroy(() => clearTimeout(timer));

	function call(calledHeads: boolean) {
		heads = won === calledHeads;
		step = 'spin';
		timer = setTimeout(next, matchMedia('(prefers-reduced-motion: reduce)').matches ? 300 : SPIN_MS);
	}

	/** 저절로도, 눌러서도 다음 단계로 간다 */
	function next() {
		clearTimeout(timer);
		if (step === 'spin') {
			step = 'result';
			timer = setTimeout(next, RESULT_MS);
		} else if (step === 'result') {
			step = 'turn';
			timer = setTimeout(next, TURN_MS);
		} else if (step === 'turn') {
			ondone();
		}
	}
</script>

{#snippet coin(face: 'heads' | 'tails')}
	<span class="face {face}">{face === 'heads' ? '⚡' : '🌑'}</span>
{/snippet}

<div class="toss" role="dialog" aria-label="순서 정하기">
	{#if step === 'call'}
		<h2>{caller ? `${caller}, ` : ''}앞면일까요, 뒷면일까요?</h2>
		<p>맞히면 먼저 시작합니다</p>
		<div class="calls">
			<button type="button" onclick={() => call(true)}>{@render coin('heads')}앞면</button>
			<button type="button" onclick={() => call(false)}>{@render coin('tails')}뒷면</button>
		</div>
	{:else if step === 'turn'}
		<div class="turn" class:first={won} role="status">
			<strong>{turnLabel}</strong>
			<span>먼저 하는 쪽은 첫 턴에 공격할 수 없습니다</span>
		</div>
	{:else}
		<div class="flying" class:spinning={step === 'spin'} style="--end:{heads ? 0 : 180}deg">
			<div class="coin">{@render coin('heads')}{@render coin('tails')}</div>
		</div>
		<h2 class="outcome" role="status">
			{#if step === 'result'}{heads ? '앞면' : '뒷면'}! {won ? '맞혔어요' : '빗나갔어요'}{/if}
		</h2>
	{/if}
	{#if step !== 'call'}
		<button type="button" class="skip" aria-label="넘기기" onclick={next}></button>
	{/if}
</div>

<style>
	.toss {
		position: absolute;
		inset: 0;
		z-index: 44;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		background: rgba(3, 7, 18, 0.72);
		color: #f8fafc;
		text-align: center;
	}
	h2 {
		margin: 0;
		padding: 0 1rem;
		font-size: 1.5rem;
		font-weight: 900;
		word-break: keep-all;
	}
	p {
		margin: 0.35rem 0 1.4rem;
		font-size: 1rem;
		color: #cbd5e1;
	}
	.calls {
		display: flex;
		gap: 1rem;
	}
	.calls button {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.7rem;
		width: 138px;
		padding: 1.1rem 0 0.9rem;
		border: 1px solid rgba(255, 255, 255, 0.24);
		border-radius: 20px;
		background: #141d33;
		color: inherit;
		font-size: 1.15rem;
		font-weight: 900;
		cursor: pointer;
	}
	.calls button:hover,
	.calls button:focus-visible {
		border-color: #facc15;
	}
	.face {
		display: grid;
		place-items: center;
		width: 82px;
		height: 82px;
		border-radius: 50%;
		font-size: 2.2rem;
	}
	.heads {
		border: 5px solid #fef08a;
		background: radial-gradient(circle at 32% 28%, #fef9c3, #facc15 48%, #b45309 96%);
	}
	.tails {
		border: 5px solid #94a3b8;
		background: radial-gradient(circle at 32% 28%, #e2e8f0, #64748b 52%, #0f172a 96%);
	}
	.flying {
		perspective: 900px;
	}
	.coin {
		position: relative;
		width: 132px;
		height: 132px;
		transform-style: preserve-3d;
		transform: rotateX(var(--end));
	}
	.coin .face {
		position: absolute;
		inset: 0;
		width: auto;
		height: auto;
		font-size: 3.6rem;
		backface-visibility: hidden;
	}
	.coin .tails {
		transform: rotateX(180deg);
	}
	.spinning {
		animation: tossArc 1.5s cubic-bezier(0.3, 0, 0.7, 1) both;
	}
	.spinning .coin {
		animation: tossSpin 1.5s cubic-bezier(0.2, 0.5, 0.4, 1) both;
	}
	.outcome {
		min-height: 2.2rem;
		margin-top: 1.4rem;
	}
	.turn {
		width: 100%;
		padding: 1.5rem 1rem;
		background: linear-gradient(90deg, transparent, #b91c1c 22% 78%, transparent);
		animation: turnIn 0.35s cubic-bezier(0.2, 0.9, 0.3, 1) both;
	}
	.turn.first {
		background: linear-gradient(90deg, transparent, #1d4ed8 22% 78%, transparent);
	}
	.turn strong {
		display: block;
		font-size: 3rem;
		font-weight: 900;
		line-height: 1.2;
	}
	.turn span {
		font-size: 0.98rem;
		font-weight: 600;
		word-break: keep-all;
	}
	.skip {
		position: absolute;
		inset: 0;
		border: none;
		background: transparent;
		cursor: pointer;
	}
	@container (max-height: 520px) {
		.coin {
			width: 100px;
			height: 100px;
		}
		.outcome {
			margin-top: 0.7rem;
		}
	}
	@keyframes tossArc {
		45% {
			transform: translateY(-19cqh) scale(1.16);
		}
	}
	@keyframes tossSpin {
		from {
			transform: rotateX(0);
		}
		to {
			transform: rotateX(calc(1800deg + var(--end)));
		}
	}
	@keyframes turnIn {
		from {
			opacity: 0;
			transform: translateX(-60px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.spinning,
		.spinning .coin,
		.turn {
			animation: none;
		}
	}
</style>
