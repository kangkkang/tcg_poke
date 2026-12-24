<script lang="ts">
	import {
		getElementVfx,
		resolveStadiumTheme,
		type StadiumThemeId
	} from './battle-vfx';

	interface Props {
		themeId: StadiumThemeId;
		myElement?: string;
		oppElement?: string;
		compact?: boolean;
	}

	let { themeId, myElement = 'Fire', oppElement = 'Lightning', compact = false }: Props = $props();

	const stadium = $derived(resolveStadiumTheme(themeId, myElement));
	const mySpec = $derived(getElementVfx(myElement));
	const oppSpec = $derived(getElementVfx(oppElement));

	const PARTICLES = Array.from({ length: 14 }, (_, idx) => ({
		id: idx,
		left: `${(idx * 7.3 + 5) % 94}%`,
		delay: `${(idx * 0.65) % 6}s`,
		duration: `${5.5 + (idx % 5) * 1.3}s`,
		size: `${0.72 + (idx % 3) * 0.24}rem`
	}));
</script>

<div
	class="stadium-backdrop"
	class:compact
	style="
		--sky-top: {stadium.skyTop};
		--sky-mid: {stadium.skyMid};
		--floor-glow: {stadium.floorGlow};
		--grid-color: {stadium.gridColor};
		--rune-color: {stadium.runeColor};
		--my-aura: {mySpec.glow};
		--opp-aura: {oppSpec.glow};
	"
	aria-hidden="true"
>
	<!-- 1. Deep Cosmic & Elemental Clash Aurora -->
	<div class="sky-nebula"></div>
	<div class="clash-beam opp-beam"></div>
	<div class="clash-beam my-beam"></div>

	<!-- 2. 3D Perspective Holo Arena Court Grid -->
	<div class="arena-floor-wrap">
		<div class="arena-grid"></div>
	</div>

	<!-- 3. Rotating Center Poké-Rune Battle Circle -->
	<div class="center-sigil">
		<svg viewBox="0 0 260 260" class="sigil-svg outer-spin">
			<circle cx="130" cy="130" r="118" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="10 8" />
			<circle cx="130" cy="130" r="98" fill="none" stroke="currentColor" stroke-width="1" opacity="0.55" />
			<polygon
				points="130,22 224,184 36,184"
				fill="none"
				stroke="currentColor"
				stroke-width="0.9"
				opacity="0.32"
			/>
			<polygon
				points="130,238 224,76 36,76"
				fill="none"
				stroke="currentColor"
				stroke-width="0.9"
				opacity="0.32"
			/>
		</svg>
		<svg viewBox="0 0 160 160" class="sigil-svg inner-spin">
			<circle cx="80" cy="80" r="62" fill="none" stroke="currentColor" stroke-width="2" />
			<line x1="18" y1="80" x2="60" y2="80" stroke="currentColor" stroke-width="2.2" />
			<line x1="100" y1="80" x2="142" y2="80" stroke="currentColor" stroke-width="2.2" />
			<circle cx="80" cy="80" r="18" fill="none" stroke="currentColor" stroke-width="2.5" />
			<circle cx="80" cy="80" r="7" fill="currentColor" opacity="0.65" />
		</svg>
	</div>

	<!-- 4. Stadium Rim Spotlights -->
	<div class="spotlight left-spot"></div>
	<div class="spotlight right-spot"></div>

	<!-- 5. Floating Elemental Embers / Sparks -->
	<div class="particle-layer">
		{#each PARTICLES as p (p.id)}
			<span
				class="p-mote"
				style="left:{p.left};animation-delay:{p.delay};animation-duration:{p.duration};font-size:{p.size}"
			>
				{stadium.particles[p.id % stadium.particles.length] === ' ember'
					? '✦'
					: stadium.particles[p.id % stadium.particles.length]}
			</span>
		{/each}
	</div>
</div>

<style>
	.stadium-backdrop {
		position: absolute;
		inset: 0;
		overflow: hidden;
		border-radius: inherit;
		pointer-events: none;
		z-index: 0;
		background: linear-gradient(180deg, var(--sky-top) 0%, var(--sky-mid) 52%, #050814 100%);
	}

	.sky-nebula {
		position: absolute;
		inset: -20%;
		background:
			radial-gradient(circle at 50% 48%, var(--floor-glow), transparent 56%),
			radial-gradient(ellipse at 20% 15%, rgba(255, 255, 255, 0.06), transparent 45%);
		filter: blur(8px);
	}

	.clash-beam {
		position: absolute;
		left: 8%;
		right: 8%;
		height: 44%;
		filter: blur(34px);
		opacity: 0.42;
		transition: background 0.5s ease;
	}
	.opp-beam {
		top: -8%;
		background: radial-gradient(ellipse at 50% 20%, var(--opp-aura), transparent 70%);
	}
	.my-beam {
		bottom: -8%;
		background: radial-gradient(ellipse at 50% 80%, var(--my-aura), transparent 70%);
	}

	.arena-floor-wrap {
		position: absolute;
		inset: 0;
		perspective: 560px;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.arena-grid {
		width: 150%;
		height: 135%;
		transform: rotateX(56deg) translateY(8%);
		background-image:
			linear-gradient(to right, var(--grid-color) 1px, transparent 1px),
			linear-gradient(to bottom, var(--grid-color) 1px, transparent 1px);
		background-size: 46px 46px;
		mask-image: radial-gradient(ellipse at 50% 50%, rgba(0, 0, 0, 0.95) 25%, transparent 74%);
		animation: gridPulse 5s ease-in-out infinite alternate;
	}

	.center-sigil {
		position: absolute;
		top: 50%;
		left: 50%;
		width: 310px;
		height: 310px;
		transform: translate(-50%, -50%) perspective(520px) rotateX(46deg);
		color: var(--rune-color);
		opacity: 0.42;
		display: grid;
		place-items: center;
	}
	.stadium-backdrop.compact .center-sigil {
		width: 210px;
		height: 210px;
	}
	.sigil-svg {
		grid-area: 1 / 1;
		width: 100%;
		height: 100%;
		filter: drop-shadow(0 0 12px var(--rune-color));
	}
	.outer-spin {
		animation: spinCw 28s linear infinite;
	}
	.inner-spin {
		width: 62%;
		height: 62%;
		animation: spinCcw 16s linear infinite;
	}

	.spotlight {
		position: absolute;
		top: -15%;
		width: 36%;
		height: 75%;
		background: linear-gradient(180deg, rgba(255, 255, 255, 0.11), transparent 85%);
		filter: blur(14px);
	}
	.left-spot {
		left: -6%;
		transform: rotate(-24deg);
	}
	.right-spot {
		right: -6%;
		transform: rotate(24deg);
	}

	.particle-layer {
		position: absolute;
		inset: 0;
	}
	.p-mote {
		position: absolute;
		bottom: -8%;
		opacity: 0;
		filter: drop-shadow(0 0 6px var(--rune-color));
		animation-name: floatUpMote;
		animation-timing-function: ease-in-out;
		animation-iteration-count: infinite;
	}

	@keyframes spinCw {
		to {
			transform: rotate(360deg);
		}
	}
	@keyframes spinCcw {
		to {
			transform: rotate(-360deg);
		}
	}
	@keyframes gridPulse {
		from {
			opacity: 0.48;
		}
		to {
			opacity: 0.85;
		}
	}
	@keyframes floatUpMote {
		0% {
			transform: translateY(0) scale(0.6) rotate(0deg);
			opacity: 0;
		}
		20% {
			opacity: 0.72;
		}
		80% {
			opacity: 0.52;
		}
		100% {
			transform: translateY(-460px) scale(1.15) rotate(140deg);
			opacity: 0;
		}
	}
</style>
