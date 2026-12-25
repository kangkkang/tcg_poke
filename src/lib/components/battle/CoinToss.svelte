<script lang="ts">
	import { onDestroy } from 'svelte';
	import heads from '#lib/assets/coin/heads.webp';
	import tails from '#lib/assets/coin/tails.webp';
	import spin from '#lib/assets/coin/spin.webp';
	import CoinSpin from './CoinSpin.svelte';
	import { dealMs, type HandSide } from './fx/draw-flight';

	interface Props {
		/** 앞뒤를 고른 사람이 먼저 하게 되는지 */
		won: boolean;
		/** 2인 대전에서 앞뒤를 고를 사람 */
		caller?: string;
		/** 먼저 하는 쪽을 알리는 글 */
		turnLabel: string;
		/** 한쪽이 뽑을 시작 손패 장수 */
		handSize: number;
		/** 먼저 하는 쪽부터 차례로 시작 손패를 뽑는다. 다음으로 넘어가기 전에 더 기다릴 시간(ms)을 돌려준다 */
		ondeal: (side: HandSide) => number;
		/** 날아오는 카드를 바로 제자리에 놓는다 */
		onhurry: () => void;
		ondone: () => void;
	}

	let { won, caller, turnLabel, handSize, ondeal, onhurry, ondone }: Props = $props();

	const RESULT_MS = 1250;
	const TURN_MS = 1700;

	let step = $state<'call' | 'spin' | 'result' | 'deal-first' | 'deal-second' | 'turn'>('call');
	let face = $state<'heads' | 'tails'>('heads');
	const dealing = $derived(step === 'deal-first' || step === 'deal-second');
	let timer: ReturnType<typeof setTimeout> | undefined;
	onDestroy(() => clearTimeout(timer));

	function call(called: 'heads' | 'tails') {
		face = won ? called : called === 'heads' ? 'tails' : 'heads';
		step = 'spin';
	}

	/** 저절로도, 눌러서도 다음 단계로 간다 */
	function next() {
		clearTimeout(timer);
		if (step === 'spin') {
			step = 'result';
			timer = setTimeout(next, RESULT_MS);
		} else if (step === 'result') {
			deal('deal-first', won ? 'me' : 'opp');
		} else if (step === 'deal-first') {
			deal('deal-second', won ? 'opp' : 'me');
		} else if (step === 'deal-second') {
			step = 'turn';
			timer = setTimeout(next, TURN_MS);
		} else if (step === 'turn') {
			ondone();
		}
	}

	function deal(to: 'deal-first' | 'deal-second', side: HandSide) {
		step = to;
		timer = setTimeout(next, dealMs(side, handSize) + ondeal(side));
	}

	function skip() {
		if (step === 'deal-first') next();
		if (step === 'deal-second') onhurry();
		if (step === 'spin') step = 'result';
		next();
	}
</script>

<svelte:head>
	<!-- 고르는 동안 회전 장면을 미리 받아 둔다 -->
	<link rel="preload" as="image" href={spin} />
</svelte:head>

<div class="toss" class:dealing role="dialog" aria-label="순서 정하기">
	{#if step === 'call'}
		<h2>{caller ? `${caller}, ` : ''}앞면일까요, 뒷면일까요?</h2>
		<p>맞히면 먼저 시작합니다</p>
		<div class="calls">
			<button type="button" onclick={() => call('heads')}><img src={heads} alt="" />앞면</button>
			<button type="button" onclick={() => call('tails')}><img src={tails} alt="" />뒷면</button>
		</div>
	{:else if step === 'turn'}
		<div class="turn" class:first={won} role="status">
			<strong>{turnLabel}</strong>
			<i></i>
			<span>먼저 하는 쪽은 첫 턴에 공격할 수 없습니다</span>
		</div>
	{:else if !dealing}
		<CoinSpin {face} onland={() => step === 'spin' && next()} />
		<h2 class="outcome" role="status">
			{#if step === 'result'}{face === 'heads' ? '앞면' : '뒷면'}! {won ? '맞혔어요' : '빗나갔어요'}{/if}
		</h2>
	{/if}
	{#if step !== 'call'}
		<button type="button" class="skip" aria-label="넘기기" onclick={skip}></button>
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
		/* 판이 비쳐 보이게 가운데는 옅게 둔다 */
		background: radial-gradient(ellipse at 50% 50%, rgba(4, 8, 20, 0.32), rgba(4, 8, 20, 0.64));
		color: #f8fafc;
		text-align: center;
	}
	/* 손패가 오가는 동안에는 판을 가리지 않는다 */
	.dealing {
		background: none;
	}
	h2 {
		margin: 0;
		padding: 0 1rem;
		font-size: 1.5rem;
		font-weight: 900;
		text-shadow: 0 2px 12px rgba(0, 0, 0, 0.8);
		word-break: keep-all;
	}
	p {
		margin: 0.35rem 0 1.2rem;
		font-size: 1rem;
		color: #dbe3f0;
		text-shadow: 0 1px 8px #000;
	}
	.calls {
		display: flex;
		gap: 2rem;
	}
	.calls button {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.5rem;
		padding: 0.3rem;
		border: none;
		border-radius: 20px;
		background: none;
		color: inherit;
		font-size: 1.15rem;
		font-weight: 900;
		text-shadow: 0 1px 8px #000;
		cursor: pointer;
	}
	.calls img {
		width: min(104px, 28cqh);
		aspect-ratio: 1;
		filter: drop-shadow(0 12px 14px rgba(0, 0, 0, 0.6));
		transition: transform 0.18s cubic-bezier(0.2, 1.3, 0.4, 1);
	}
	.calls button:is(:hover, :focus-visible) img {
		transform: translateY(-6px) scale(1.05);
	}
	.outcome {
		min-height: 2.2rem;
		margin-top: 1.8rem;
	}
	.turn {
		--glow: #fb7185;
		width: 100%;
	}
	.turn.first {
		--glow: #38bdf8;
	}
	.turn strong {
		display: block;
		font-size: min(4.1rem, 19cqh);
		font-weight: 900;
		line-height: 1.15;
		text-shadow:
			0 0 30px var(--glow),
			0 0 9px var(--glow);
		animation: rise 0.45s 0.16s cubic-bezier(0.2, 1.3, 0.4, 1) both;
	}
	.turn i {
		display: block;
		height: 2.5px;
		margin: 0.15rem 0 0.75rem;
		background: linear-gradient(90deg, transparent, var(--glow) 22%, #fff 50%, var(--glow) 78%, transparent);
		box-shadow: 0 0 22px 4px color-mix(in srgb, var(--glow) 60%, transparent);
		animation: beam 0.45s cubic-bezier(0.2, 0.8, 0.2, 1) both;
	}
	.turn span {
		font-size: 1rem;
		font-weight: 700;
		text-shadow: 0 1px 8px #000;
		word-break: keep-all;
		animation: appear 0.35s 0.35s both;
	}
	.skip {
		position: absolute;
		inset: 0;
		border: none;
		background: transparent;
		cursor: pointer;
	}
	@container (max-height: 520px) {
		.outcome {
			margin-top: 1rem;
		}
		p {
			margin-bottom: 0.7rem;
		}
	}
	@keyframes beam {
		from {
			opacity: 0;
			transform: scaleX(0);
		}
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(30px) scale(0.92);
		}
	}
	@keyframes appear {
		from {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.turn :is(strong, i, span) {
			animation: none;
		}
	}
</style>
