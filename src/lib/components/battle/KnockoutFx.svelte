<script lang="ts">
	import { onMount } from 'svelte';
	import HoloCard from '../HoloCard.svelte';
	import type { PlayerId } from '#lib/domain/battle-engine';
	import { cardImageUrl } from '#lib/domain/card-image';
	import { OFFICIAL_CARD_BACK_URL } from '#lib/domain/booster-pack-catalog';
	import { holoCutoutUrl } from '#lib/domain/holo-cutouts';
	import type { TacticalKnockout } from '#lib/domain/tactical-types';
	import { getElementVfx, resolveCardElement } from './battle-vfx';
	import { PRIZE_DELAY_MS, PRIZE_FLIGHT_MS, PRIZE_STAGGER_MS } from './fx/fx-presets';
	import { playShatter, SHATTER_MS, type ShatterBox } from './fx/shatter';

	interface Props {
		knockout: TacticalKnockout;
		viewingPlayerId: PlayerId;
		holoProjection: boolean;
	}

	let { knockout, viewingPlayerId, holoProjection }: Props = $props();

	/** MonsterHoloProjection의 홀로그램 크기와 같다(존 너비 기준) */
	const RIG_WIDTH = 1.26;
	const RIG_RATIO = 1.34;
	const CARD_RATIO = 0.716;
	const PRIZE_CARD_WIDTH = 92;

	let root = $state<HTMLElement | null>(null);
	let canvas = $state<HTMLCanvasElement | null>(null);
	let cardBox = $state<ShatterBox | null>(null);
	let flights = $state<(HTMLElement | null)[]>([]);

	const mine = $derived(knockout.owner === viewingPlayerId);
	const viewerTakes = $derived(knockout.taker === viewingPlayerId);
	const cardUrl = $derived(
		knockout.faceDown
			? OFFICIAL_CARD_BACK_URL
			: cardImageUrl(knockout.card.images.small || knockout.card.images.large)
	);
	const cutoutUrl = $derived(
		knockout.faceDown || knockout.zone === 'bench' || !holoProjection
			? null
			: holoCutoutUrl(knockout.card.images.large || knockout.card.images.small)
	);

	function centerOf(selector: string, base: DOMRect) {
		const el = root?.closest('.tac-mobile-shell, .tac-playmat')?.querySelector(selector);
		if (!el) return null;
		const r = el.getBoundingClientRect();
		return { x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height / 2 };
	}

	function flyPrizes(base: DOMRect) {
		const side = viewerTakes ? 'me' : 'opp';
		const from = centerOf(`[data-prizes="${side}"]`, base);
		const to = centerOf(`[data-hand="${side}"]`, base);
		if (!from || !to) return;
		const center = { x: base.width / 2, y: base.height * 0.46 };
		flights.forEach((el, i) => {
			if (!el) return;
			const at = (p: { x: number; y: number }, scale: number, turn: number) =>
				`translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${scale}) rotateY(${turn}deg)`;
			const spread = (i - (flights.length - 1) / 2) * PRIZE_CARD_WIDTH * 0.7;
			const show = { x: center.x + spread, y: center.y };
			const timing = {
				duration: PRIZE_FLIGHT_MS,
				delay: PRIZE_DELAY_MS + i * PRIZE_STAGGER_MS,
				fill: 'both' as const
			};
			if (viewerTakes) {
				el.animate(
					[
						{ transform: at(from, 0.18, 180), opacity: 0, easing: 'cubic-bezier(.2,.8,.3,1)' },
						{ transform: at(from, 0.3, 180), opacity: 1, offset: 0.08, easing: 'cubic-bezier(.2,.8,.3,1)' },
						{ transform: at(show, 1.12, 0), opacity: 1, offset: 0.45 },
						{ transform: at(show, 1.08, 0), opacity: 1, offset: 0.72, easing: 'cubic-bezier(.6,0,.9,.5)' },
						{ transform: at(to, 0.62, 0), opacity: 0.2 }
					],
					timing
				);
			} else {
				const mid = { x: (from.x + to.x) / 2 + spread * 0.4, y: Math.max(from.y, to.y) + 74 };
				el.animate(
					[
						{ transform: at(from, 0.18, 180), opacity: 0 },
						{ transform: at(mid, 0.66, 180), opacity: 1, offset: 0.4, easing: 'ease-in' },
						{ transform: at(to, 0.26, 180), opacity: 0 }
					],
					{ ...timing, duration: PRIZE_FLIGHT_MS * 0.8 }
				);
			}
		});
	}

	onMount(() => {
		if (!root || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const base = root.getBoundingClientRect();
		flyPrizes(base);

		const slot = root
			.closest('.tac-mobile-shell, .tac-playmat')
			?.querySelector(`[data-slot="${mine ? 'me' : 'opp'}-${knockout.zone}-${knockout.slotIndex}"]`);
		if (!slot) return;
		// 빈자리를 채우러 바로 들어온 포켓몬은 이펙트가 끝난 뒤에 보인다
		slot.firstElementChild?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.9 }, { opacity: 1 }], SHATTER_MS);
		const r = slot.getBoundingClientRect();
		const pad = knockout.zone === 'front' ? 5 : 1;
		const width = r.width - pad * 2;
		const card = {
			x: r.left - base.left + pad,
			y: r.top - base.top + pad,
			width,
			height: width / CARD_RATIO
		};
		cardBox = card;

		let stop = () => {};
		let gone = false;
		const img = new Image();
		const start = () => {
			if (gone || !canvas || !img.naturalWidth) return;
			let box: ShatterBox = card;
			if (cutoutUrl) {
				// 그림을 홀로그램이 떠 있던 자리와 크기에 맞춘다
				const rigW = width * RIG_WIDTH;
				const rigH = (rigW / RIG_RATIO) * 1.08;
				const fit = Math.min(rigW / img.naturalWidth, rigH / img.naturalHeight);
				const w = img.naturalWidth * fit;
				const h = img.naturalHeight * fit;
				const bottom = card.y - card.height * 0.1 + rigH;
				box = { x: card.x + width / 2 - w / 2, y: bottom - h, width: w, height: h };
			}
			const isEx = /\bex$/.test(knockout.card.name) || knockout.card.subtypes.includes('ex');
			stop = playShatter(
				canvas,
				img,
				box,
				isEx ? 'glass' : 'pixels',
				getElementVfx(resolveCardElement(knockout.card)).primary
			);
		};
		img.onload = start;
		img.src = cutoutUrl ?? cardUrl;
		return () => {
			gone = true;
			stop();
		};
	});
</script>

<div class="knockout-fx" bind:this={root} aria-hidden="true">
	{#if cardBox && cutoutUrl}
		<!-- 홀로그램이 사라진 뒤 빛을 잃는 카드 -->
		<img
			class="fading-card"
			src={cardUrl}
			alt=""
			style="left:{cardBox.x}px; top:{cardBox.y}px; width:{cardBox.width}px; animation-duration:{SHATTER_MS}ms"
		/>
	{/if}
	<canvas bind:this={canvas}></canvas>
	{#each knockout.prizes as prize, i (prize.id)}
		<div class="prize-flight" bind:this={flights[i]} style="width:{PRIZE_CARD_WIDTH}px">
			{#if viewerTakes}
				<div class="prize-face"><HoloCard card={prize} lod="hand" eagerImage={true} /></div>
			{/if}
			<img class="prize-back" src={OFFICIAL_CARD_BACK_URL} alt="" />
		</div>
	{/each}
</div>

<style>
	.knockout-fx,
	.knockout-fx canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
	.knockout-fx {
		perspective: 900px;
	}
	.fading-card {
		position: absolute;
		border-radius: 7px;
		animation: cardPowerDown ease-in both;
	}
	@keyframes cardPowerDown {
		0% {
			filter: grayscale(0) brightness(1);
		}
		35% {
			filter: grayscale(1) brightness(0.55);
			opacity: 1;
		}
		100% {
			filter: grayscale(1) brightness(0.35);
			opacity: 0;
		}
	}
	.prize-flight {
		position: absolute;
		left: 0;
		top: 0;
		opacity: 0;
		transform-style: preserve-3d;
		will-change: transform, opacity;
	}
	.prize-face,
	.prize-back {
		-webkit-backface-visibility: hidden;
		backface-visibility: hidden;
	}
	.prize-face {
		border-radius: 8px;
		box-shadow: 0 0 26px 4px rgba(253, 224, 71, 0.75);
	}
	.prize-back {
		position: absolute;
		inset: 0;
		width: 100%;
		border-radius: 7px;
		transform: rotateY(180deg);
		box-shadow: 0 0 16px rgba(125, 211, 252, 0.8);
	}
	.prize-back:only-child {
		position: relative;
		display: block;
	}
	@media (prefers-reduced-motion: reduce) {
		.knockout-fx {
			display: none;
		}
	}
</style>
