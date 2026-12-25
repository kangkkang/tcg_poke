<script lang="ts">
	import HoloCard from '../HoloCard.svelte';
	import { OFFICIAL_CARD_BACK_URL } from '#lib/domain/booster-pack-catalog';
	import type { TacticalCard } from '#lib/domain/tactical-catalog';

	interface Props {
		card: TacticalCard;
		/** 누구의 어떤 카드인지 */
		kicker: string;
		name: string;
		summary: string;
		/** 카드 둘레와 이름표의 빛 */
		tone: string;
		/** 카드가 열리는 중. 끝나면 이름표만 남는다 */
		open: boolean;
		openMs: number;
		/** 이펙트를 가리지 않게 이름표를 위로 올린다 */
		lifted: boolean;
	}

	let { card, kicker, name, summary, tone, open, openMs, lifted }: Props = $props();
</script>

<!-- 함정과 서포트, 아이템을 쓰면 카드가 가운데에서 열린 뒤 효과가 일어난다 -->
<div class="card-reveal" style="--open:{openMs}ms; --tone:{tone}">
	{#if open}
		<div class="veil"></div>
		<div class="flip">
			<img class="back" src={OFFICIAL_CARD_BACK_URL} alt="" />
			<div class="front"><HoloCard {card} lod="hand" eagerImage={true} /></div>
		</div>
	{/if}
	<div class="plate" class:lifted={lifted && !open} role="status">
		<small>{kicker}</small>
		<strong>{name}</strong>
		<span>{summary}</span>
	</div>
</div>

<style>
	.card-reveal {
		position: absolute;
		inset: 0;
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
		width: 150px;
		margin-left: -75px;
		animation: flipOpen var(--open) cubic-bezier(0.3, 0.7, 0.3, 1) both;
	}
	.back,
	.front {
		border-radius: 9px;
		box-shadow: 0 0 34px 5px var(--tone);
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
		border: 1.5px solid var(--tone);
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
		color: var(--tone);
	}
	.plate strong {
		font-size: 1.2rem;
		font-weight: 900;
		line-height: 1.25;
	}
	.plate span {
		font-size: 0.85rem;
		font-weight: 600;
		word-break: keep-all;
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
	/* 카드 앞면에는 자체 입체 효과가 있어 3D로 겹치면 기기에 따라 사라진다. 폭을 좁혔다 펴며 바꾼다 */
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
			transform: translateY(-34%) scale(0.5);
			opacity: 0;
		}
		16% {
			transform: translateY(-50%) scale(1);
			opacity: 1;
		}
		34% {
			transform: translateY(-50%) scale(0.03, 1.06);
		}
		52%,
		86% {
			transform: translateY(-50%) scale(1.08);
			opacity: 1;
		}
		100% {
			transform: translateY(-50%) scale(1.32);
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
			transform: translateY(-50%);
		}
		.veil,
		.plate {
			animation: none;
			transition: none;
		}
	}
</style>
