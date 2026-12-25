<script lang="ts">
	import { onMount } from 'svelte';
	import heads from '#lib/assets/coin/heads.webp';
	import tails from '#lib/assets/coin/tails.webp';
	import spin from '#lib/assets/coin/spin.webp';

	interface Props {
		/** 멈췄을 때 보일 면 */
		face: 'heads' | 'tails';
		/** 던진 동전이 떨어졌을 때 */
		onland: () => void;
	}

	let { face, onland }: Props = $props();

	/** 미리 렌더링한 회전 장면: 5도 간격 72장이 9칸씩 놓여 있다. 0번은 앞면, 36번은 뒷면이다 */
	const FRAMES = 72;
	const COLUMNS = 9;
	const CELL = 272;
	const TOSS_MS = 1450;
	const SETTLE_MS = 900;
	const TURNS = 5;

	let canvas = $state<HTMLCanvasElement | null>(null);
	let landed = $state(false);
	let still = $state(false);
	let lift = $state(0);

	onMount(() => {
		const goal = face === 'heads' ? 0 : FRAMES / 2;
		const sheet = new Image();
		sheet.src = spin;
		let raf = 0;
		let start = 0;

		const land = () => {
			if (landed) return;
			landed = true;
			onland();
		};
		const show = (frame: number) => {
			const g = canvas?.getContext('2d');
			if (!g) return;
			const low = Math.floor(frame);
			g.clearRect(0, 0, CELL, CELL);
			// 두 장면 사이는 겹쳐 그려 부드럽게 잇는다
			for (const [index, alpha] of [
				[low, 1],
				[low + 1, frame - low]
			]) {
				if (alpha < 0.02) continue;
				const cell = ((index % FRAMES) + FRAMES) % FRAMES;
				g.globalAlpha = alpha;
				g.drawImage(
					sheet,
					(cell % COLUMNS) * CELL,
					Math.floor(cell / COLUMNS) * CELL,
					CELL,
					CELL,
					0,
					0,
					CELL,
					CELL
				);
			}
			g.globalAlpha = 1;
		};
		const tick = (now: number) => {
			start ||= now;
			const t = (now - start) / TOSS_MS;
			if (t < 1) {
				const eased = 1 - (1 - t) ** 1.7;
				show(goal - (1 - eased) * TURNS * FRAMES);
				lift = 4 * t * (1 - t);
			} else {
				land();
				lift = 0;
				// 바닥에서 잠깐 흔들리며 빛이 면을 훑고 지나간다
				const s = (now - start - TOSS_MS) / SETTLE_MS;
				if (s >= 1) {
					still = true;
					return;
				}
				show(goal + Math.sin(s * 15) * 2.6 * (1 - s) ** 2);
			}
			raf = requestAnimationFrame(tick);
		};
		const rest = () => {
			still = true;
			land();
		};
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) rest();
		else sheet.decode().then(() => (raf = requestAnimationFrame(tick)), rest);
		return () => cancelAnimationFrame(raf);
	});
</script>

<div class="coin" class:landed style="--lift:{lift.toFixed(3)}">
	<div class="shadow"></div>
	<div class="body">
		<img src={face === 'heads' ? heads : tails} alt={face === 'heads' ? '앞면' : '뒷면'} class:still />
		{#if !still}<canvas bind:this={canvas} width={CELL} height={CELL}></canvas>{/if}
	</div>
	{#if landed}
		<i class="ring"></i>
		{#each { length: 14 } as _, i (i)}
			<i
				class="spark"
				style="--a:{i * 25.7 + (i % 3) * 9}deg; --d:{104 + ((i * 37) % 62)}px; --s:{5 + ((i * 5) % 9)}px; --w:{(i * 23) % 110}ms"
			></i>
		{/each}
	{/if}
</div>

<style>
	.coin {
		--size: min(168px, 40cqh);
		position: relative;
		width: var(--size);
		height: var(--size);
	}
	.body {
		position: absolute;
		inset: 0;
		transform: translateY(calc(var(--lift) * -27cqh)) scale(calc(1 + var(--lift) * 0.2));
	}
	img,
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	img {
		opacity: 0;
		transition: opacity 0.15s;
	}
	img.still {
		opacity: 1;
	}
	.shadow {
		position: absolute;
		inset: 78% 6% -14%;
		border-radius: 50%;
		background: radial-gradient(closest-side, rgba(0, 0, 0, 0.75), transparent);
		opacity: calc(0.95 - var(--lift) * 0.65);
		transform: scale(calc(1 - var(--lift) * 0.4));
	}
	.ring {
		position: absolute;
		inset: 0;
		border: 2.5px solid #fde68a;
		border-radius: 50%;
		animation: ripple 0.75s ease-out both;
	}
	.spark {
		position: absolute;
		top: 50%;
		left: 50%;
		width: var(--s);
		height: var(--s);
		margin: calc(var(--s) / -2);
		background: #fff3c4;
		clip-path: polygon(50% 0, 58% 42%, 100% 50%, 58% 58%, 50% 100%, 42% 58%, 0 50%, 42% 42%);
		animation: sparkle 0.8s var(--w) ease-out both;
	}
	@keyframes ripple {
		from {
			opacity: 0.9;
			transform: scale(0.8);
		}
		to {
			opacity: 0;
			transform: scale(1.75);
		}
	}
	@keyframes sparkle {
		from {
			opacity: 1;
			transform: rotate(var(--a)) translateX(60px) scale(0.4);
		}
		to {
			opacity: 0;
			transform: rotate(var(--a)) translateX(var(--d)) scale(1);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.ring,
		.spark {
			display: none;
		}
	}
</style>
