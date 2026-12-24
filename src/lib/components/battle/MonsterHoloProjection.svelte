<script lang="ts">
	import { cardImageUrl } from '#lib/domain/card-image';
	import { normalizeEnergyType } from '#lib/domain/ko-translator';
	import type { TacticalCard } from '#lib/domain/tactical-catalog';
	import type { TcgCard } from '#lib/domain/types';
	import { getElementVfx } from './battle-vfx';

	let {
		card,
		compact = false,
		scale = 'slot',
		isOpponent = false
	}: {
		card: TcgCard;
		compact?: boolean;
		scale?: 'slot' | 'duel';
		isOpponent?: boolean;
	} = $props();

	const primaryType = $derived(normalizeEnergyType(card.types?.[0] || 'Colorless'));
	const elemSpec = $derived(getElementVfx(primaryType));
	const isFullArt = $derived(
		Boolean(card.holo?.isGallery) ||
			/^[★👑]|왕관|illustration|special art|rainbow|gold/i.test(card.rarity || '')
	);
	const isGlobalSource = $derived(card.cardSource === 'global-tcg');
	const isFlipMonster = $derived((card as Partial<TacticalCard>).tactical?.kind === 'flip-monster');
	const isEx = $derived(
		card.subtypes?.some((s) => ['ex', 'v', 'vmax', 'vstar', 'gx'].includes(s.toLowerCase())) ||
			/\b(ex|VMAX|VSTAR|GX|V)$/i.test(card.name)
	);
	const imgUrl = $derived(cardImageUrl(card.images.large || card.images.small));
	const cleanName = $derived(card.name.replace(/\s*\[FLIP\]\s*/gi, '').trim());
</script>

<div
	class="holo-projection"
	class:compact
	class:duel={scale === 'duel'}
	class:opp={isOpponent}
	class:is-ex={isEx}
	class:is-flip={isFlipMonster}
	style="--hp-pri:{elemSpec.primary}; --hp-sec:{elemSpec.secondary}; --hp-glow:{elemSpec.glow};"
	aria-hidden="true"
>
	<!-- 1. 카드 표면 홀로그램 에미터 링 (바닥 투영 코어) -->
	<div class="emitter-pad">
		<div class="emitter-ring outer"></div>
		<div class="emitter-ring inner"></div>
		<div class="emitter-core"></div>
	</div>

	<!-- 2. 원뿔형 솔리드 비전 빛기둥 (카드 → 공중 홀로그램 연결) -->
	<div class="projector-beam">
		<div class="beam-scan"></div>
	</div>

	<!-- 3. 공중 부유 몬스터 입체 홀로그램 본체 -->
	<div class="holo-figure-rig">
		<div class="orbit-halo"></div>

		<div class="holo-vignette-stage" class:fullart={isFullArt}>
			<!-- 크로마틱 고스트 잔상 레이어 -->
			<div class="art-crop ghost-layer">
				<img
					class:fullart-img={isFullArt}
					class:global-crop={!isFullArt && isGlobalSource}
					src={imgUrl}
					alt=""
					loading="eager"
				/>
			</div>

			<!-- 메인 입체 홀로그램 일러스트 레이어 -->
			<div class="art-crop main-layer">
				<img
					class:fullart-img={isFullArt}
					class:global-crop={!isFullArt && isGlobalSource}
					src={imgUrl}
					alt=""
					loading="eager"
				/>
			</div>

			<!-- 수평 홀로 스캔라인 + 프리즘 레이저 스윕 -->
			<div class="holo-scanlines"></div>
			<div class="holo-prism-sweep"></div>
		</div>

		<!-- 상단 마이크로 홀로그램 시그니처 태그 -->
		{#if !compact}
			<div class="holo-id-tag">
				<span class="elem-dot">{elemSpec.icon}</span>
				<span class="mon-label">{cleanName}</span>
			</div>
		{/if}
	</div>
</div>

<style>
	.holo-projection {
		position: absolute;
		inset: 0;
		pointer-events: none;
		z-index: 28;
		overflow: visible;
		transform-style: preserve-3d;
		animation: holoBootMaterialize 0.48s cubic-bezier(0.16, 1, 0.3, 1) both;
	}

	/* 1. 바닥 에미터 링 */
	.emitter-pad {
		position: absolute;
		left: 50%;
		top: 38%;
		width: 78%;
		aspect-ratio: 1 / 1;
		transform: translate(-50%, -50%) rotateX(68deg);
		display: grid;
		place-items: center;
	}
	.emitter-ring {
		position: absolute;
		border-radius: 50%;
	}
	.emitter-ring.outer {
		inset: 0;
		border: 1.8px dashed var(--hp-pri);
		box-shadow:
			0 0 14px var(--hp-glow),
			inset 0 0 12px var(--hp-glow);
		animation: holoSpinRing 7s linear infinite;
	}
	.emitter-ring.inner {
		inset: 18%;
		border: 1.5px solid #e0f2fe;
		opacity: 0.85;
		box-shadow: 0 0 10px var(--hp-pri);
		animation: holoSpinRing 4.5s linear infinite reverse;
	}
	.emitter-core {
		width: 34%;
		height: 34%;
		border-radius: 50%;
		background: radial-gradient(circle, #ffffff 0%, var(--hp-pri) 58%, transparent 75%);
		filter: blur(1px);
		opacity: 0.9;
	}

	/* 2. 원뿔형 프로젝터 빛기둥 */
	.projector-beam {
		position: absolute;
		left: 50%;
		top: -10%;
		width: 88%;
		height: 52%;
		transform: translateX(-50%);
		clip-path: polygon(8% 0%, 92% 0%, 66% 100%, 34% 100%);
		background: linear-gradient(
			180deg,
			rgba(56, 189, 248, 0.04) 0%,
			color-mix(in srgb, var(--hp-pri) 26%, rgba(56, 189, 248, 0.22)) 52%,
			color-mix(in srgb, var(--hp-pri) 52%, rgba(255, 255, 255, 0.35)) 100%
		);
		mix-blend-mode: screen;
		opacity: 0.88;
		overflow: hidden;
	}
	.beam-scan {
		position: absolute;
		inset: 0;
		background: repeating-linear-gradient(
			180deg,
			transparent 0px,
			transparent 4px,
			rgba(224, 242, 254, 0.22) 4px,
			rgba(224, 242, 254, 0.22) 5px
		);
		animation: beamRise 1.6s linear infinite;
	}

	/* 3. 상공 부유 몬스터 입체 투영체 */
	.holo-figure-rig {
		position: absolute;
		left: 50%;
		top: -28%;
		width: 96%;
		aspect-ratio: 1.22 / 1;
		transform: translateX(-50%);
		display: flex;
		align-items: center;
		justify-content: center;
		animation: holoFloatBob 2.9s ease-in-out infinite;
		filter:
			drop-shadow(0 0 10px var(--hp-pri))
			drop-shadow(0 6px 14px rgba(8, 145, 178, 0.45));
	}
	.holo-projection.duel .holo-figure-rig {
		top: -30%;
		width: 102%;
	}
	.holo-projection.compact .holo-figure-rig {
		top: -22%;
		width: 92%;
	}
	.holo-projection.is-ex .holo-figure-rig {
		filter:
			drop-shadow(0 0 12px #fde047)
			drop-shadow(0 0 20px var(--hp-pri));
	}

	.orbit-halo {
		position: absolute;
		bottom: 4%;
		width: 86%;
		height: 26%;
		border-radius: 50%;
		border: 1.5px solid rgba(186, 230, 253, 0.72);
		box-shadow:
			0 0 12px var(--hp-pri),
			inset 0 0 10px rgba(56, 189, 248, 0.45);
		transform: rotateX(68deg);
	}

	.holo-vignette-stage {
		position: relative;
		width: 100%;
		height: 100%;
		border-radius: 44% 44% 38% 38%;
		overflow: hidden;
		-webkit-mask-image: radial-gradient(
			ellipse 54% 52% at 50% 48%,
			#000 54%,
			rgba(0, 0, 0, 0.76) 78%,
			transparent 100%
		);
		mask-image: radial-gradient(
			ellipse 54% 52% at 50% 48%,
			#000 54%,
			rgba(0, 0, 0, 0.76) 78%,
			transparent 100%
		);
		border: 1px solid rgba(186, 230, 253, 0.35);
		background: radial-gradient(
			circle at 50% 52%,
			color-mix(in srgb, var(--hp-pri) 28%, rgba(14, 165, 233, 0.22)),
			transparent 74%
		);
	}

	/* 카드 원본에서 순수 몬스터 아트워크 영역만 정밀 크롭 */
	.art-crop {
		position: absolute;
		inset: 0;
		overflow: hidden;
	}
	.art-crop img {
		position: absolute;
		left: -13%;
		top: -28%;
		width: 126%;
		max-width: none;
		height: auto;
	}
	.art-crop img.global-crop {
		left: -11.5%;
		top: -26%;
		width: 123%;
	}
	.art-crop img.fullart-img {
		left: -6%;
		top: -14%;
		width: 112%;
	}

	.main-layer img {
		filter: contrast(1.14) saturate(1.26) brightness(1.08);
		opacity: 0.95;
	}

	.ghost-layer {
		mix-blend-mode: screen;
		opacity: 0.45;
		animation: holoChromaJitter 3.6s steps(2, end) infinite;
	}
	.ghost-layer img {
		filter: hue-rotate(28deg) saturate(1.8) brightness(1.25);
	}

	.holo-scanlines {
		position: absolute;
		inset: 0;
		background:
			repeating-linear-gradient(
				180deg,
				rgba(186, 230, 253, 0.2) 0px,
				rgba(186, 230, 253, 0.2) 1.5px,
				transparent 1.5px,
				transparent 4px
			),
			linear-gradient(
				180deg,
				rgba(125, 211, 252, 0.24) 0%,
				transparent 45%,
				color-mix(in srgb, var(--hp-pri) 34%, transparent) 100%
			);
		mix-blend-mode: screen;
	}

	.holo-prism-sweep {
		position: absolute;
		inset: -20% 0;
		background: linear-gradient(
			180deg,
			transparent 0%,
			rgba(255, 255, 255, 0.04) 40%,
			rgba(186, 230, 253, 0.62) 50%,
			rgba(232, 121, 249, 0.35) 54%,
			transparent 65%
		);
		mix-blend-mode: screen;
		animation: holoLaserSweep 2.7s ease-in-out infinite;
	}

	.holo-id-tag {
		position: absolute;
		top: -9px;
		left: 50%;
		transform: translateX(-50%);
		display: inline-flex;
		align-items: center;
		gap: 3px;
		padding: 1px 7px;
		border-radius: 999px;
		background: rgba(8, 15, 32, 0.84);
		border: 1px solid color-mix(in srgb, var(--hp-pri) 72%, #bae6fd);
		box-shadow: 0 0 10px var(--hp-glow);
		white-space: nowrap;
		max-width: 112%;
	}
	.elem-dot {
		font-size: 0.58rem;
		line-height: 1;
	}
	.mon-label {
		font-size: 0.58rem;
		font-weight: 900;
		letter-spacing: -0.02em;
		color: #f0f9ff;
		text-shadow: 0 0 6px var(--hp-pri);
		overflow: hidden;
		text-overflow: ellipsis;
		max-width: 86px;
	}
	.holo-projection.duel .mon-label {
		font-size: 0.64rem;
		max-width: 108px;
	}

	@keyframes holoBootMaterialize {
		0% {
			opacity: 0;
			transform: scaleY(0.18) translateY(24%);
			filter: brightness(2.2) saturate(1.8);
		}
		60% {
			opacity: 1;
			transform: scaleY(1.05) translateY(-2%);
		}
		100% {
			opacity: 1;
			transform: scaleY(1) translateY(0);
			filter: brightness(1) saturate(1);
		}
	}

	@keyframes holoFloatBob {
		0%,
		100% {
			transform: translateX(-50%) translateY(0px);
		}
		50% {
			transform: translateX(-50%) translateY(-6px);
		}
	}

	@keyframes holoSpinRing {
		from {
			transform: rotate(0deg);
		}
		to {
			transform: rotate(360deg);
		}
	}

	@keyframes beamRise {
		from {
			background-position: 0 20px;
		}
		to {
			background-position: 0 0;
		}
	}

	@keyframes holoLaserSweep {
		0%,
		15% {
			transform: translateY(-65%);
			opacity: 0;
		}
		45% {
			opacity: 0.9;
		}
		80%,
		100% {
			transform: translateY(65%);
			opacity: 0;
		}
	}

	@keyframes holoChromaJitter {
		0%,
		88%,
		100% {
			transform: translate(0, 0);
		}
		91% {
			transform: translate(-2px, 0.5px);
		}
		95% {
			transform: translate(2px, -0.5px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.holo-figure-rig,
		.emitter-ring.outer,
		.emitter-ring.inner,
		.beam-scan,
		.holo-prism-sweep,
		.ghost-layer {
			animation: none;
		}
	}
</style>
