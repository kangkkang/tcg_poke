<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import HoloCard from '../HoloCard.svelte';
	import { OFFICIAL_CARD_BACK_URL } from '#lib/domain/booster-pack-catalog';
	import { cardImageUrl } from '#lib/domain/card-image';
	import type { PlayerId } from '#lib/domain/battle-engine';
	import type { TacticalSpot } from '#lib/domain/tactical-choices';
	import type { TacticalTrainerPlay } from '#lib/domain/tactical-types';
	import { ParticleStage, loadAtlas } from './fx/particles';
	import { playTrainerEffect, type TrainerEffectId, type Zone } from './fx/trainer-effects';
	import { getTrainerFx } from './fx/trainer-presets';

	interface Props {
		play: TacticalTrainerPlay;
		viewingPlayerId: PlayerId;
		/** 카드 이름으로 정하지 않고 바로 고를 때 */
		override?: TrainerEffectId;
		/** 카드가 열리는 동안에는 준비만 한다 */
		running: boolean;
	}

	let { play, viewingPlayerId, override, running }: Props = $props();

	const mine = $derived(play.owner === viewingPlayerId);
	const side = $derived(mine ? 'me' : 'opp');
	const fx = $derived(getTrainerFx(play.cardName));
	const reveal = $derived(override ? undefined : fx.reveal);

	let root = $state<HTMLElement | null>(null);
	let canvas = $state<HTMLCanvasElement | null>(null);
	let stage = $state.raw<ParticleStage | null>(null);
	let numbers = $state.raw<Zone[]>([]);
	let ghost = $state.raw<Zone | null>(null);

	onMount(() => {
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		let gone = false;
		loadAtlas().then(
			(atlas) => {
				if (!gone && canvas) stage = ParticleStage.create(canvas, atlas);
			},
			() => {}
		);
		return () => {
			gone = true;
			stage?.destroy();
		};
	});

	function zoneOf(selector: string): Zone | null {
		const el = root?.closest('.tac-table')?.querySelector(selector);
		if (!el || !root) return null;
		const base = root.getBoundingClientRect();
		const r = el.getBoundingClientRect();
		return { x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height / 2, w: r.width, h: r.height };
	}
	const spotZone = ({ owner, zone, slotIndex }: TacticalSpot) =>
		zoneOf(`[data-slot="${owner === viewingPlayerId ? 'me' : 'opp'}-${zone}-${slotIndex}"]`) ?? [];

	// 효과가 시작되는 순간의 자리를 잰다
	$effect(() => {
		if (!running || !root) return;
		untrack(() => {
			const targets = play.targets.flatMap(spotZone);
			numbers = targets;
			ghost = fx.leaves && !override ? (targets[0] ?? null) : null;
		});
	});
	$effect(() => {
		const particles = stage;
		if (!running || !particles || !root) return;
		untrack(() => {
			const { width, height } = root!.getBoundingClientRect();
			const hand = zoneOf(`[data-hand="${side}"]`);
			const w = Math.min(width * 0.27, height * 0.16);
			playTrainerEffect(override ?? fx.effect, particles, {
				targets: play.targets.flatMap(spotZone),
				sources: play.sources.flatMap(spotZone),
				row: [0, 1, 2].flatMap((slotIndex) => spotZone({ owner: play.owner, zone: 'front', slotIndex })),
				hand: hand ?? { x: width / 2, y: mine ? height : 0 },
				center: { x: width / 2, y: height * 0.46, w, h: w * 1.4 }
			});
		});
	});
</script>

<div class="trainer-fx" class:running bind:this={root}>
	{#if running && ghost && play.leaving}
		<!-- 규칙에서는 이미 떠난 포켓몬을 이펙트가 가릴 때까지 남겨 둔다 -->
		<img
			class="ghost"
			src={cardImageUrl(play.leaving.images.small || play.leaving.images.large)}
			alt=""
			style="left:{ghost.x}px; top:{ghost.y}px; width:{ghost.w * 0.94}px"
		/>
	{/if}
	<canvas bind:this={canvas} aria-hidden="true"></canvas>

	{#if running && reveal === 'search'}
		<!-- 덱을 펼쳐 훑고 찾은 카드 한 장이 떠올라 뒤집힌다 -->
		<div class="deck-fan">
			{#each Array(7) as _, i (i)}
				{#if i !== 3}
					<img src={OFFICIAL_CARD_BACK_URL} alt="" style="--i:{i - 3}; --n:{Math.abs(i - 3)}" />
				{/if}
			{/each}
			{@render shown(0, 'found')}
		</div>
	{:else if running && reveal === 'draw'}
		<div class="deck-fan">
			{#each play.drawn as _, i (i)}
				{@render shown(i, 'drawn')}
			{/each}
		</div>
	{/if}

	{#if running && play.amount}
		{#each numbers as zone, i (i)}
			<strong
				class="amount"
				class:boost={fx.effect === 'blaze' || fx.effect === 'shadow'}
				style="left:{zone.x}px; top:{zone.y}px; animation-delay:{fx.hitMs ?? 400}ms">+{play.amount}</strong
			>
		{/each}
	{/if}
</div>

{#snippet shown(index: number, kind: 'found' | 'drawn')}
	{@const card = play.drawn[index]}
	<div
		class="shown {kind}"
		style="--slot:{index - (play.drawn.length - 1) / 2}; --wait:{index * 160}ms; --leave:{(fx.drawMs ?? 0) + index * 110}ms"
		data-draw-from="{side}-{index}"
	>
		<div class="turn">
			<img src={OFFICIAL_CARD_BACK_URL} alt="" />
			<!-- 상대가 뽑은 카드는 끝까지 뒷면이다 -->
			{#if mine && card}<div class="face"><HoloCard {card} lod="hand" eagerImage={true} /></div>{/if}
		</div>
	</div>
	{#if kind === 'found' && mine && card}
		<b class="found-name">{card.name}</b>
	{/if}
{/snippet}

<style>
	.trainer-fx,
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
	/* 이펙트의 빛이 돋보이게 판을 살짝 어둡게 한다 */
	.trainer-fx::before {
		content: '';
		position: absolute;
		inset: 0;
		background: rgba(3, 6, 16, 0.42);
		opacity: 0;
		transition: opacity 0.25s;
	}
	.trainer-fx.running::before {
		opacity: 1;
	}
	.ghost {
		position: absolute;
		border-radius: 7px;
		transform: translate(-50%, -50%);
		animation: ghostOut 0.62s ease-in both;
	}
	@keyframes ghostOut {
		0%,
		55% {
			opacity: 1;
			filter: brightness(1);
		}
		100% {
			opacity: 0;
			filter: brightness(2.4);
		}
	}
	.deck-fan {
		--w: min(27cqw, 16cqh);
		position: absolute;
		left: 50%;
		top: 46%;
	}
	.deck-fan > img,
	.shown {
		position: absolute;
		width: var(--w);
		margin: calc(var(--w) * -0.7) 0 0 calc(var(--w) * -0.5);
	}
	.deck-fan > img,
	.turn > img {
		border-radius: 7px;
		box-shadow:
			0 0 0 1.5px #d9b66e,
			0 6px 16px rgba(0, 0, 0, 0.6);
	}
	.deck-fan > img {
		z-index: calc(3 - var(--n));
		transform-origin: 50% 150%;
		animation: fanOut 1.75s cubic-bezier(0.2, 0.9, 0.3, 1) both;
	}
	@keyframes fanOut {
		0% {
			opacity: 0;
			transform: translateY(60px) scale(0.6);
		}
		10% {
			opacity: 1;
			transform: translateY(0);
		}
		22%,
		50% {
			opacity: 1;
			transform: translateX(calc(var(--i) * 34%)) rotate(calc(var(--i) * 7deg));
		}
		68%,
		100% {
			opacity: 0;
			transform: translate(calc(var(--i) * 40%), 34%) rotate(calc(var(--i) * 9deg)) scale(0.86);
		}
	}
	.shown {
		z-index: 6;
	}
	.found {
		animation:
			riseUp 0.4s 0.82s cubic-bezier(0.2, 1.3, 0.4, 1) both,
			leave 0.01s var(--leave) forwards;
	}
	@keyframes riseUp {
		from {
			transform: none;
		}
		to {
			transform: translateY(-26%) scale(1.32);
		}
	}
	.drawn {
		animation:
			drawUp 0.42s var(--wait) cubic-bezier(0.2, 1.2, 0.4, 1) both,
			leave 0.01s var(--leave) forwards;
	}
	@keyframes drawUp {
		from {
			opacity: 0;
			transform: translateY(95%) scale(0.6);
		}
		to {
			transform: translateX(calc(var(--slot) * 124%)) scale(1.14);
		}
	}
	/* 여기서부터는 손패의 카드가 이 자리에서 날아간다 */
	@keyframes leave {
		to {
			opacity: 0;
		}
	}
	.turn {
		position: relative;
	}
	.turn > img {
		display: block;
		width: 100%;
	}
	.turn:has(.face) {
		animation: turnOver 0.36s calc(var(--wait) + 0.4s) ease-in-out both;
	}
	.found .turn:has(.face) {
		animation-delay: 0.9s;
	}
	@keyframes turnOver {
		50% {
			transform: scaleX(0.03);
		}
		100% {
			transform: none;
		}
	}
	.face {
		position: absolute;
		inset: 0;
		border-radius: 7px;
		box-shadow: 0 0 26px 5px rgba(253, 224, 71, 0.75);
		animation: showFace 0.01s calc(var(--wait) + 0.58s) both;
	}
	.found .face {
		animation-delay: 1.08s;
	}
	@keyframes showFace {
		from {
			visibility: hidden;
		}
		to {
			visibility: visible;
		}
	}
	.found-name {
		position: absolute;
		z-index: 7;
		top: calc(var(--w) * 0.72);
		left: 0;
		width: max-content;
		padding: 0.3rem 0.9rem;
		border-radius: 99px;
		background: #facc15;
		color: #1c1503;
		font-size: 1rem;
		font-weight: 900;
		transform: translateX(-50%);
		animation:
			nameIn 0.25s 1.15s ease-out both,
			leave 0.01s var(--leave, 1.76s) forwards;
	}
	@keyframes nameIn {
		from {
			opacity: 0;
			transform: translate(-50%, 10px);
		}
	}
	.amount {
		position: absolute;
		z-index: 8;
		font-size: 2.9rem;
		font-weight: 900;
		line-height: 1;
		color: #dcfce7;
		text-shadow:
			0 3px 0 #14532d,
			0 0 20px #4ade80;
		transform: translate(-50%, -50%);
		animation: amountPop 0.9s cubic-bezier(0.2, 1.3, 0.4, 1) both;
	}
	.amount.boost {
		color: #ffedd5;
		text-shadow:
			0 3px 0 #7c2d12,
			0 0 20px #fb923c;
	}
	@keyframes amountPop {
		0% {
			opacity: 0;
			transform: translate(-50%, 0) scale(0.4);
		}
		25%,
		75% {
			opacity: 1;
			transform: translate(-50%, -50%);
		}
		100% {
			opacity: 0;
			transform: translate(-50%, -95%);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.deck-fan > img,
		.ghost {
			display: none;
		}
		.shown,
		.turn:has(.face) {
			animation-duration: 0.01s;
		}
	}
</style>
