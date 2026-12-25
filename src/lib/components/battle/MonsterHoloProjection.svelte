<script lang="ts">
	import { cardImageUrl } from '#lib/domain/card-image';
	import { holoCutoutUrl } from '#lib/domain/holo-cutouts';
	import { getHoloGrade, isFullArtCard, isRuleBoxCard } from '#lib/domain/holo-grade';
	import { normalizeEnergyType } from '#lib/domain/ko-translator';
	import type { TacticalCard } from '#lib/domain/tactical-catalog';
	import type { TcgCard } from '#lib/domain/types';
	import { getElementVfx } from './battle-vfx';

	let {
		card,
		compact = false,
		isOpponent = false,
		lunge = null,
		entering = false
	}: {
		card: TcgCard;
		compact?: boolean;
		isOpponent?: boolean;
		/** 공격 대상까지의 거리(px). 있으면 홀로그램이 카드에서 떨어져 나가 돌진한다 */
		lunge?: { x: number; y: number } | null;
		/** 방금 존에 놓였으면 등장 연출을 한다 */
		entering?: boolean;
	} = $props();

	const primaryType = $derived(normalizeEnergyType(card.types?.[0] || 'Colorless'));
	const elemSpec = $derived(getElementVfx(primaryType));
	const isFullArt = $derived(isFullArtCard(card));
	const isGlobalSource = $derived(card.cardSource === 'global-tcg');
	const isFlipMonster = $derived((card as Partial<TacticalCard>).tactical?.kind === 'flip-monster');
	const isEx = $derived(isRuleBoxCard(card));
	const imgUrl = $derived(cardImageUrl(card.images.large || card.images.small));
	const cutoutUrl = $derived(holoCutoutUrl(card.images.large || card.images.small));
	let cutoutFailed = $state(false);
	const showCutout = $derived(cutoutUrl !== null && !cutoutFailed);
	/** 받침과 입자를 정하는 등급 */
	const grade = $derived(getHoloGrade(card));
	// 자리와 시차를 고정해 다시 그려도 입자가 튀지 않게 한다
	const SPARKS = [
		{ x: 18, d: 0, s: 2.6 },
		{ x: 34, d: 1.1, s: 3.1 },
		{ x: 50, d: 0.5, s: 2.3 },
		{ x: 66, d: 1.7, s: 2.9 },
		{ x: 82, d: 0.8, s: 2.5 },
		{ x: 42, d: 2, s: 3.3 }
	];
	const sparkCount = $derived(grade === 'base' ? 0 : grade === 'rare' ? 3 : 6);
</script>

<div
	class="holo-projection"
	class:compact
	class:opp={isOpponent}
	class:is-ex={isEx}
	class:is-flip={isFlipMonster}
	class:cutout={showCutout}
	class:lunging={lunge !== null}
	class:entering
	data-grade={grade}
	style="{lunge ? `--lunge-x:${lunge.x}px; --lunge-y:${lunge.y}px; ` : ''}--hp-pri:{elemSpec.primary}; --hp-sec:{elemSpec.secondary}; --hp-glow:{elemSpec.glow};"
	aria-hidden="true"
>
	<!-- 카드 그림을 어둡게 해 떠 있는 홀로그램과 구분 -->
	<div class="art-shade"></div>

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

	{#each SPARKS.slice(0, sparkCount) as sp, i (i)}
		<i class="spark" style="left:{sp.x}%; animation-delay:-{sp.d}s; animation-duration:{sp.s}s"></i>
	{/each}

	<!-- 3. 공중 부유 몬스터 입체 홀로그램 본체 -->
	<div class="holo-figure-rig">
		<div class="orbit-halo"></div>

		{#if showCutout}
			<img
				class="figure"
				src={cutoutUrl}
				alt=""
				loading="eager"
				onerror={() => (cutoutFailed = true)}
			/>
		{:else}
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

	.art-shade {
		position: absolute;
		left: 7%;
		right: 7%;
		top: 14%;
		height: 38%;
		background: rgba(2, 6, 23, 0.72);
		filter: blur(5px);
	}

	/* 1. 바닥 에미터 링 */
	.emitter-pad {
		position: absolute;
		left: 50%;
		top: 47%;
		width: 74%;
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
		top: 2%;
		width: 88%;
		height: 45%;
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
	/* 배경 위치 대신 통째로 옮겨 매 프레임 다시 그리지 않게 한다 */
	.beam-scan {
		position: absolute;
		inset: 0 0 -20px;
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
		/* 카드 위로 떠 보이게 존 위쪽으로만 살짝 나간다. 윗줄을 가리지 않을 만큼만 올린다 */
		top: -10%;
		width: 96%;
		aspect-ratio: 1.26 / 1;
		transform: translateX(-50%);
		display: flex;
		align-items: center;
		justify-content: center;
		animation: holoFloatBob 2.9s ease-in-out infinite;
		filter:
			drop-shadow(0 0 10px var(--hp-pri))
			drop-shadow(0 6px 14px rgba(8, 145, 178, 0.45));
	}
	.holo-projection.is-ex .holo-figure-rig {
		filter:
			drop-shadow(0 0 12px #fde047)
			drop-shadow(0 0 20px var(--hp-pri));
	}

	/* 배경을 지운 포켓몬. 발이 받침 위에 오도록 아래를 맞춘다 */
	.figure {
		position: absolute;
		left: 0;
		bottom: -8%;
		width: 100%;
		height: 108%;
		object-fit: contain;
		object-position: center bottom;
	}
	/* 몸 전체가 나온 그림은 존 옆으로도 조금 나간다 */
	.holo-projection.cutout .holo-figure-rig {
		width: 126%;
		aspect-ratio: 1.34 / 1;
		filter: drop-shadow(0 0 5px var(--hp-pri)) drop-shadow(0 5px 5px rgba(2, 6, 23, 0.5));
	}
	.holo-projection.cutout[data-grade='gold'] .holo-figure-rig {
		filter: drop-shadow(0 0 5px #fde047) drop-shadow(0 5px 5px rgba(2, 6, 23, 0.5));
	}
	.holo-projection.cutout[data-grade='prism'] .holo-figure-rig {
		filter: drop-shadow(0 0 5px #f0abfc) drop-shadow(0 5px 5px rgba(2, 6, 23, 0.5));
	}

	/* 등급별 받침 */
	.holo-projection[data-grade='rare'] .emitter-ring.outer {
		border-style: solid;
	}
	.holo-projection[data-grade='gold'] .emitter-ring.outer {
		border: 2.5px solid #facc15;
		box-shadow: 0 0 16px #facc15, inset 0 0 14px rgba(250, 204, 21, 0.7);
	}
	.holo-projection[data-grade='gold'] .emitter-ring.inner {
		border-color: #fef9c3;
		box-shadow: 0 0 10px #facc15;
	}
	.holo-projection[data-grade='gold'] .projector-beam {
		background: linear-gradient(180deg, rgba(250, 204, 21, 0.05), rgba(253, 224, 71, 0.55));
	}
	.holo-projection[data-grade='prism'] .emitter-ring.outer {
		border: none;
		background: conic-gradient(#f87171, #fbbf24, #4ade80, #38bdf8, #c084fc, #f472b6, #f87171);
		-webkit-mask-image: radial-gradient(closest-side, transparent 90%, #000 91%);
		mask-image: radial-gradient(closest-side, transparent 90%, #000 91%);
	}
	.holo-projection[data-grade='prism'] .projector-beam {
		background: linear-gradient(180deg, rgba(244, 114, 182, 0.06), rgba(56, 189, 248, 0.35) 55%, rgba(250, 204, 21, 0.5));
	}
	.spark {
		position: absolute;
		top: 46%;
		width: 4px;
		height: 4px;
		border-radius: 50%;
		background: var(--hp-sec);
		animation: sparkRise 2.6s linear infinite;
	}
	.holo-projection[data-grade='gold'] .spark {
		width: 5px;
		height: 5px;
		background: #fef08a;
	}
	.holo-projection[data-grade='prism'] .spark {
		width: 5px;
		height: 5px;
		background: #f5d0fe;
	}
	.holo-projection[data-grade='prism'] .spark:nth-of-type(even) {
		background: #a5f3fc;
	}
	@keyframes sparkRise {
		0% {
			transform: translateY(0) scale(0.6);
			opacity: 0;
		}
		20% {
			opacity: 1;
		}
		100% {
			transform: translateY(-46px) scale(1);
			opacity: 0;
		}
	}

	/* 등장: 일반은 아래에서 위로 조립되고, ex·★는 빛 속에서 솟아오른다 */
	.holo-projection.entering .holo-figure-rig {
		animation: holoAssemble 0.95s linear both;
	}
	.holo-projection.entering[data-grade='gold'] .holo-figure-rig,
	.holo-projection.entering[data-grade='prism'] .holo-figure-rig {
		animation: holoRise 0.95s cubic-bezier(0.2, 0.9, 0.3, 1) both;
	}
	@keyframes holoAssemble {
		0%,
		11% {
			transform: translateX(-50%);
			clip-path: inset(105% -10% -10% -10%);
		}
		63%,
		100% {
			transform: translateX(-50%);
			clip-path: inset(-15% -10% -10% -10%);
		}
	}
	@keyframes holoRise {
		0% {
			transform: translateX(-50%) translateY(26%) scale(0.5);
			opacity: 0;
		}
		18% {
			opacity: 1;
		}
		55% {
			transform: translateX(-50%) translateY(-4%) scale(1.1);
		}
		100% {
			transform: translateX(-50%);
		}
	}

	/* 공격: 뒤로 웅크렸다가 대상까지 돌진하고 돌아온다 */
	.holo-projection.lunging .holo-figure-rig {
		animation: holoLunge 0.78s cubic-bezier(0.3, 0, 0.3, 1) both;
	}
	.holo-projection.lunging .orbit-halo {
		opacity: 0;
	}
	@keyframes holoLunge {
		0% {
			transform: translateX(-50%);
		}
		20% {
			transform: translateX(-50%)
				translate(calc(var(--lunge-x) * -0.08), calc(var(--lunge-y) * -0.08)) scale(0.9);
		}
		44% {
			transform: translateX(-50%) translate(var(--lunge-x), var(--lunge-y)) scale(1.3);
		}
		58% {
			transform: translateX(-50%) translate(var(--lunge-x), var(--lunge-y)) scale(1.22);
		}
		100% {
			transform: translateX(-50%);
		}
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
			ellipse 51% 52% at 50% 47%,
			#000 62%,
			rgba(0, 0, 0, 0.7) 82%,
			transparent 100%
		);
		mask-image: radial-gradient(
			ellipse 51% 52% at 50% 47%,
			#000 62%,
			rgba(0, 0, 0, 0.7) 82%,
			transparent 100%
		);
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
		left: -20%;
		top: -30%;
		width: 140%;
		max-width: none;
		height: auto;
	}
	.art-crop img.global-crop {
		left: -18%;
		top: -28%;
		width: 136%;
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
			transform: translateX(-50%) translateY(-3px);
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
		to {
			transform: translateY(-20px);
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
		.holo-projection.lunging .holo-figure-rig,
		.holo-projection.entering .holo-figure-rig,
		.spark,
		.emitter-ring.outer,
		.emitter-ring.inner,
		.beam-scan,
		.holo-prism-sweep,
		.ghost-layer {
			animation: none;
		}
	}
</style>
