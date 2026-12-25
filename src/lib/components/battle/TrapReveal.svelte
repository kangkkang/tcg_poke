<script lang="ts">
	import HoloCard from '../HoloCard.svelte';
	import { OFFICIAL_CARD_BACK_URL } from '#lib/domain/booster-pack-catalog';
	import { getTrapTierLabel, type TacticalTrapActivation } from '#lib/domain/tactical-types';
	import type { TrapStage } from './battle-vfx';
	import { TRAP_FX, TRAP_OPEN_MS } from './fx/trap-presets';

	interface Props {
		stage: TrapStage;
		mine: boolean;
		/** 효과를 받는 쪽이 화면 아래(나)면 이름표를 위로 올린다 */
		targetsViewer: boolean;
	}

	let { stage, mine, targetsViewer }: Props = $props();

	const activation = $derived<TacticalTrapActivation>(stage.activation);
	const tactical = $derived(activation.card.tactical);
	const summary = $derived(tactical.trapId ? TRAP_FX[tactical.trapId].summary : '');
	const name = $derived(activation.card.name.replace(/^👑\s*/, ''));
</script>

<div class="trap-reveal tier-{tactical.trapTier ?? 'normal'}" style="--open:{TRAP_OPEN_MS}ms">
	{#if stage.phase === 'open'}
		<div class="veil"></div>
		<div class="flip">
			<img class="back" src={OFFICIAL_CARD_BACK_URL} alt="" />
			<div class="front"><HoloCard card={activation.card} lod="hand" eagerImage={true} /></div>
		</div>
	{/if}
	<!-- 이름표는 효과가 끝날 때까지 남는다 -->
	<div class="plate" class:lifted={stage.phase === 'effect' && targetsViewer}>
		<small>{mine ? '내' : '상대'} {getTrapTierLabel(tactical.trapTier)} 함정</small>
		<strong>{name}</strong>
		<span>{summary}</span>
	</div>
</div>

<style>
	.trap-reveal {
		--tier: #e879f9;
		position: absolute;
		inset: 0;
	}
	.tier-rare {
		--tier: #38bdf8;
	}
	.tier-ultra {
		--tier: #facc15;
	}
	.veil {
		position: absolute;
		inset: 0;
		background: rgba(3, 6, 16, 0.62);
		animation: veilFade var(--open) ease both;
	}
	.flip {
		position: absolute;
		left: 50%;
		top: 42%;
		width: 132px;
		margin-left: -66px;
		transform-style: preserve-3d;
		animation: flipOpen var(--open) cubic-bezier(0.3, 0.7, 0.3, 1) both;
	}
	.back,
	.front {
		-webkit-backface-visibility: hidden;
		backface-visibility: hidden;
		border-radius: 9px;
		box-shadow: 0 0 28px 3px var(--tier);
	}
	.back {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.back {
		animation: hideHalfway var(--open) step-end both;
	}
	.front {
		transform: rotateY(180deg);
		animation: showHalfway var(--open) step-end both;
	}
	.plate {
		position: absolute;
		left: 50%;
		top: 66%;
		transform: translate(-50%, 0);
		display: flex;
		flex-direction: column;
		align-items: center;
		width: max-content;
		max-width: 88%;
		padding: 0.5rem 1.1rem 0.55rem;
		border-radius: 14px;
		border: 1.5px solid var(--tier);
		background: rgba(9, 13, 26, 0.92);
		color: #f8fafc;
		text-align: center;
		transition: top 0.22s cubic-bezier(0.2, 0.9, 0.3, 1);
		animation: plateIn 0.25s 0.2s ease-out backwards;
	}
	.plate.lifted {
		top: 8%;
	}
	.plate small {
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--tier);
	}
	.plate strong {
		font-size: 1.2rem;
		font-weight: 900;
		line-height: 1.25;
	}
	.plate span {
		font-size: 0.85rem;
		font-weight: 600;
	}
	@keyframes veilFade {
		0% {
			opacity: 0;
		}
		20%,
		78% {
			opacity: 1;
		}
		100% {
			opacity: 0;
		}
	}
	/* 카드 앞면은 자체 입체 효과가 있어 뒷면 숨김이 듣지 않으므로 반 바퀴에서 바꾼다 */
	@keyframes hideHalfway {
		0% {
			opacity: 1;
		}
		34%,
		100% {
			opacity: 0;
		}
	}
	@keyframes showHalfway {
		0% {
			opacity: 0;
		}
		34%,
		100% {
			opacity: 1;
		}
	}
	@keyframes flipOpen {
		0% {
			transform: translateY(-40%) perspective(700px) scale(0.5) rotateY(0deg);
			opacity: 0;
		}
		18% {
			transform: translateY(-50%) perspective(700px) scale(1) rotateY(0deg);
			opacity: 1;
		}
		56%,
		84% {
			transform: translateY(-50%) perspective(700px) scale(1.08) rotateY(180deg);
			opacity: 1;
		}
		100% {
			transform: translateY(-50%) perspective(700px) scale(1.35) rotateY(180deg);
			opacity: 0;
		}
	}
	@keyframes plateIn {
		from {
			opacity: 0;
			transform: translate(-50%, 12px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.back {
			display: none;
		}
		.front {
			animation: none;
		}
		.flip {
			animation: none;
			transform: translateY(-50%) rotateY(180deg);
		}
		.veil,
		.plate {
			animation: none;
			transition: none;
		}
	}
</style>
