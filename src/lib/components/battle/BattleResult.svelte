<script lang="ts">
	import { cardImageUrl } from '#lib/domain/card-image';
	import { holoCutoutUrl } from '#lib/domain/holo-cutouts';
	import type { TcgCard } from '#lib/domain/types';

	interface Props {
		won: boolean;
		/** 2인 대전에서 이긴 사람 */
		winnerName?: string;
		hero: TcgCard | null;
		detail: string;
		reward?: string;
		onrestart: () => void;
		onexit?: () => void;
	}

	let { won, winnerName, hero, detail, reward, onrestart, onexit }: Props = $props();

	let skipped = $state(false);
	let button = $state<HTMLButtonElement | null>(null);
	$effect(() => button?.focus({ preventScroll: true }));

	const cutout = $derived(hero ? holoCutoutUrl(hero.images.large || hero.images.small) : null);
	const heroUrl = $derived(cutout ?? (hero ? cardImageUrl(hero.images.large || hero.images.small) : null));
	const heroName = $derived(hero?.name.replace(/\s*\[FLIP\]$/, ''));

	// 자리를 고정해 다시 그려도 불티가 튀지 않게 한다
	const SPARKS = Array.from({ length: 18 }, (_, i) => ({
		x: (i * 37 + 11) % 100,
		delay: ((i * 53) % 24) / 10,
		size: 3 + (i % 3) * 1.5
	}));
</script>

<!-- 화면을 누르면 움직임을 건너뛴다. 버튼은 처음부터 눌린다 -->
<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="result" class:won class:skipped onclick={() => (skipped = true)}>
	<div class="scene" aria-hidden="true">
		{#if won}
			<div class="rays"></div>
			<div class="glow"></div>
			{#each SPARKS as s, i (i)}
				<i style="left:{s.x}%; width:{s.size}px; height:{s.size}px; animation-delay:{s.delay}s"></i>
			{/each}
		{:else}
			<div class="lamp left"></div>
			<div class="lamp right"></div>
			<div class="lamp middle"></div>
		{/if}
	</div>

	<div class="content" role="dialog" aria-modal="true" aria-labelledby="battle-result-title">
		<h3 id="battle-result-title">{won ? '승리' : '패배'}</h3>
		{#if winnerName}<p class="who">{winnerName}</p>{/if}
		<div class="hero">
			<div class="floor"></div>
			{#if heroUrl}<img class:card={!cutout} src={heroUrl} alt="" />{/if}
		</div>
		<div class="info">
			{#if won && heroName}<strong>{heroName}의 활약!</strong>{/if}
			<span>{detail}</span>
			{#if reward}<span class="reward">{reward}</span>{/if}
		</div>
		<button
			bind:this={button}
			type="button"
			onclick={(e) => {
				e.stopPropagation();
				onrestart();
			}}
		>
			{won ? '다시 대전하기' : '다시 도전하기'}
		</button>
		{#if onexit}
			<button
				type="button"
				class="exit"
				onclick={(e) => {
					e.stopPropagation();
					onexit();
				}}>아레나 나가기</button
			>
		{/if}
	</div>
</div>

<style>
	.result {
		position: fixed;
		inset: 0;
		z-index: 95;
		overflow: hidden;
		display: grid;
		place-items: center;
		padding: 1rem;
		color: #f8fafc;
		background: radial-gradient(ellipse at 50% 46%, #1b2436, #05070e 78%);
		animation: resultIn 0.35s ease-out both;
	}
	.result.won {
		background: radial-gradient(ellipse at 50% 46%, #7a4a08, #1a0f04 74%);
	}
	.scene,
	.scene > * {
		position: absolute;
		pointer-events: none;
	}
	.scene {
		inset: 0;
	}
	.rays {
		left: 50%;
		top: 46%;
		width: 200vmax;
		height: 200vmax;
		margin: -100vmax 0 0 -100vmax;
		background: repeating-conic-gradient(
			rgba(253, 200, 60, 0.42) 0deg 5deg,
			transparent 11deg 18deg,
			rgba(253, 200, 60, 0.42) 24deg
		);
		-webkit-mask-image: radial-gradient(circle, #000 4%, transparent 38%);
		mask-image: radial-gradient(circle, #000 4%, transparent 38%);
		animation:
			raysTurn 40s linear infinite,
			raysOpen 0.9s 0.25s cubic-bezier(0.2, 0.9, 0.3, 1) backwards;
	}
	.glow {
		left: 50%;
		top: 46%;
		width: 520px;
		height: 520px;
		margin: -260px 0 0 -260px;
		background: radial-gradient(circle, rgba(255, 236, 170, 0.85), rgba(251, 191, 36, 0.3) 38%, transparent 68%);
		animation: glowBurst 0.8s 0.2s ease-out backwards;
	}
	.scene i {
		bottom: -12px;
		border-radius: 50%;
		background: #fde68a;
		box-shadow: 0 0 8px #facc15;
		animation: sparkUp 3s linear infinite backwards;
	}
	.lamp {
		top: -8%;
		width: 260px;
		height: 86%;
		margin-left: -130px;
		clip-path: polygon(44% 0, 56% 0, 100% 100%, 0 100%);
		background: linear-gradient(180deg, rgba(190, 210, 245, 0.5), transparent);
	}
	.lamp.left {
		left: 14%;
		animation: lampOff 0.75s both;
	}
	.lamp.right {
		left: 86%;
		animation: lampOff 1.1s both;
	}
	.lamp.middle {
		left: 50%;
		opacity: 0.55;
		animation: lampDim 1.5s backwards;
	}

	.content {
		position: relative;
		width: min(100%, 380px);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.6rem;
		text-align: center;
	}
	h3 {
		margin: 0;
		font-size: clamp(3.4rem, 19vw, 5rem);
		font-weight: 900;
		line-height: 1.1;
		letter-spacing: 0.06em;
		text-indent: 0.06em;
		color: #cbd5e1;
		text-shadow: 0 4px 0 #0b1120;
		animation: titleSink 1s 0.5s ease-out backwards;
	}
	.won h3 {
		color: #fcd34d;
		text-shadow:
			0 2px 0 #d97706,
			0 5px 0 #6b3407,
			0 0 28px rgba(251, 191, 36, 0.8);
		animation: titleStamp 0.5s 0.55s cubic-bezier(0.2, 1.4, 0.4, 1) backwards;
	}
	.who {
		margin: -0.3rem 0 0;
		font-size: 1.05rem;
		font-weight: 800;
	}
	.hero {
		position: relative;
		width: min(78vw, 300px);
		height: min(34vh, 270px);
	}
	.hero img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: contain;
		object-position: center bottom;
		filter: grayscale(0.75) brightness(0.62);
		animation: heroFade 1.4s backwards;
	}
	.won .hero img {
		filter: drop-shadow(0 0 14px rgba(253, 224, 71, 0.85));
		animation: heroLeap 0.75s 0.2s cubic-bezier(0.2, 1.1, 0.3, 1) backwards;
	}
	.floor {
		position: absolute;
		left: 6%;
		right: 6%;
		bottom: -16px;
		height: 44px;
		border-radius: 50%;
		background: radial-gradient(ellipse, rgba(150, 175, 220, 0.34), transparent 70%);
	}
	.won .floor {
		border: 3px solid #fde047;
		background: none;
		box-shadow:
			0 0 18px #facc15,
			inset 0 0 18px rgba(250, 204, 21, 0.7);
	}
	.info {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
		margin-top: 1.4rem;
		font-size: 1rem;
		font-weight: 700;
		animation: resultIn 0.5s 0.95s backwards;
	}
	.info strong {
		font-size: 1.15rem;
	}
	.won .reward {
		color: #fde68a;
	}
	button {
		width: 100%;
		min-height: 50px;
		margin-top: 0.7rem;
		border: none;
		border-radius: 14px;
		background: #334155;
		color: #f8fafc;
		font-size: 1.05rem;
		font-weight: 900;
		cursor: pointer;
	}
	.won button {
		background: #facc15;
		color: #1c1503;
	}
	.result .exit {
		margin-top: 0.2rem;
		background: none;
		color: #dbe3f0;
		font-weight: 700;
	}
	.skipped,
	.skipped :is(.rays, .glow, .lamp, h3, img, .info) {
		animation-duration: 0.01s;
		animation-delay: 0s;
	}

	@keyframes resultIn {
		from {
			opacity: 0;
		}
	}
	@keyframes raysTurn {
		to {
			rotate: 360deg;
		}
	}
	@keyframes raysOpen {
		from {
			scale: 0.2;
			opacity: 0;
		}
	}
	@keyframes glowBurst {
		from {
			scale: 0;
			opacity: 0;
		}
		45% {
			scale: 1.5;
			opacity: 1;
		}
	}
	@keyframes sparkUp {
		from {
			transform: translateY(0);
			opacity: 0;
		}
		15% {
			opacity: 1;
		}
		to {
			transform: translateY(-88vh);
			opacity: 0;
		}
	}
	@keyframes heroLeap {
		from {
			transform: translateY(40%) scale(0.3);
			opacity: 0;
		}
		60% {
			transform: translateY(-4%) scale(1.12);
			opacity: 1;
		}
	}
	@keyframes heroFade {
		from {
			filter: grayscale(0) brightness(1);
		}
	}
	@keyframes titleStamp {
		from {
			transform: scale(2.4);
			opacity: 0;
		}
	}
	@keyframes titleSink {
		from {
			transform: translateY(-18px);
			opacity: 0;
		}
	}
	@keyframes lampOff {
		0%,
		70% {
			opacity: 1;
		}
		78% {
			opacity: 0.2;
		}
		86% {
			opacity: 0.8;
		}
		100% {
			opacity: 0;
		}
	}
	@keyframes lampDim {
		0%,
		80% {
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.result,
		.result :is(.rays, .glow, .lamp, h3, img, .info) {
			animation: none;
		}
		.lamp:not(.middle),
		.scene i {
			display: none;
		}
	}
</style>
