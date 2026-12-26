<script lang="ts">
	import HoloCard from '../HoloCard.svelte';
	import BattleFxCanvas from './BattleFxCanvas.svelte';
	import KnockoutFx from './KnockoutFx.svelte';
	import CardReveal from './CardReveal.svelte';
	import TrainerFx from './TrainerFx.svelte';
	import { TRAINER_OPEN_MS, getTrainerFx } from './fx/trainer-presets';
	import { TRAP_DAMAGE_AT, TRAP_FX, TRAP_OPEN_MS, getTrapEffectMs } from './fx/trap-presets';
	import type { PlayerId } from '#lib/domain/battle-engine';
	import type { TacticalCard } from '#lib/domain/tactical-catalog';
	import { getTrapTierLabel, type TacticalKnockout, type TacticalTrainerPlay } from '#lib/domain/tactical-types';
	import {
		getCardVfxDurationMs,
		getElementVfx,
		resolveStadiumTheme,
		type AttackMotionVfxEvent,
		type CardPlayVfxEvent,
		type TrainerStage,
		type TrapStage
	} from './battle-vfx';

	interface Props {
		cardVfx: CardPlayVfxEvent | null;
		attackVfx: AttackMotionVfxEvent | null;
		knockouts: TacticalKnockout[];
		/** 맞은 여운이나 함정 효과가 끝날 때까지 쓰러지지 않고 서 있는다 */
		knockoutsHeld: boolean;
		trapStage: TrapStage | null;
		holoProjection: boolean;
		viewingPlayerId: PlayerId;
		trainerStage: TrainerStage | null;
	}

	let { cardVfx, attackVfx, knockouts, knockoutsHeld, trapStage, holoProjection, viewingPlayerId, trainerStage }: Props = $props();

	const cardElem = $derived(cardVfx ? getElementVfx(cardVfx.element) : null);
	const cardDurMs = $derived(
		cardVfx
			? (cardVfx.durationMs ?? getCardVfxDurationMs(cardVfx.kind))
			: 1350
	);
	const atkElem = $derived(attackVfx ? getElementVfx(attackVfx.element) : null);
	const attackerIsViewer = $derived(attackVfx ? attackVfx.attacker === viewingPlayerId : true);

	let gpuReady = $state(false);
	let hitPoint = $state<{ x: number; y: number } | null>(null);
	let extraHits = $state<{ x: number; y: number; damage: number }[]>([]);
	let trapPoints = $state<{ x: number; y: number }[]>([]);
	let trapHits = $state<{ x: number; y: number; damage: number }[]>([]);
	const trapHitDelayMs = $derived(
		trapStage ? getTrapEffectMs(trapStage.activation.card.tactical.trapTier) * TRAP_DAMAGE_AT : 0
	);

	const TRAP_TONES = { normal: '#e879f9', rare: '#38bdf8', ultra: '#facc15' };
	/** 화석을 놓으면 돌이 갈라지는 이펙트를 놓은 자리에 재생한다 */
	const fossilPlay = $derived.by<TacticalTrainerPlay | null>(() => {
		if (cardVfx?.kind !== 'basic-summon' || !cardVfx.spot) return null;
		if (!(cardVfx.card as Partial<TacticalCard>).tactical?.fossil) return null;
		return { cardName: cardVfx.card.name, owner: cardVfx.actor, targets: [cardVfx.spot], sources: [], drawn: [] };
	});

	const SPARK_DIRS = [0, 45, 90, 135, 180, 225, 270, 315];
</script>

<div class="vfx-stage" aria-live="polite">
	{#each knockouts as knockout (knockout.id)}
		<KnockoutFx {knockout} {viewingPlayerId} {holoProjection} held={knockoutsHeld} />
	{/each}
	<BattleFxCanvas
		{cardVfx}
		{attackVfx}
		{trapStage}
		{viewingPlayerId}
		bind:ready={gpuReady}
		bind:hitPoint
		bind:extraHits
		bind:trapPoints
		bind:trapHits
	/>
	{#each extraHits as hit, i (i)}
		<div class="target-zone anchored" style="left:{hit.x}px; top:{hit.y}px">
			<div class="damage-pop extra-hit"><strong>-{hit.damage}</strong></div>
		</div>
	{/each}
	{#if trainerStage}
		{@const { card, phase, play } = trainerStage}
		{#key trainerStage.id}
			<TrainerFx {play} {viewingPlayerId} running={phase === 'effect'} />
			<CardReveal
				{card}
				kicker="{play.owner === viewingPlayerId ? '내' : '상대'} {card.subtypes.includes('아이템') ? '아이템' : '서포트'}"
				name={play.cardName}
				summary={getTrainerFx(play.cardName).summary}
				tone={card.subtypes.includes('아이템') ? '#38bdf8' : '#fb923c'}
				open={phase === 'open'}
				openMs={TRAINER_OPEN_MS}
				lifted={play.targets.at(-1)?.owner === viewingPlayerId || play.targets.length === 0}
			/>
		{/key}
	{/if}
	{#if fossilPlay}
		{#key cardVfx?.id}<TrainerFx play={fossilPlay} override="fossil" {viewingPlayerId} running />{/key}
	{/if}
	{#if trapStage}
		{#key trapStage.activation.id}
			{#if trapStage.phase === 'effect' && !gpuReady}
				{#each trapPoints as point, i (i)}
					<div class="target-zone anchored" style="left:{point.x}px; top:{point.y}px">
						<div class="soft-hit trap tier-{trapStage.activation.card.tactical.trapTier}"></div>
					</div>
				{/each}
			{/if}
			{#if trapStage.phase === 'effect'}
				{#each trapHits as hit, i (i)}
					<div class="target-zone anchored" style="left:{hit.x}px; top:{hit.y}px">
						<div class="damage-pop trap-hit" style="animation-delay:{trapHitDelayMs}ms">
							<strong>-{hit.damage}</strong>
						</div>
					</div>
				{/each}
			{/if}
			<CardReveal
				card={trapStage.activation.card}
				kicker="{trapStage.activation.owner === viewingPlayerId ? '내' : '상대'} {getTrapTierLabel(
					trapStage.activation.card.tactical.trapTier
				)} 함정"
				name={trapStage.activation.card.name.replace(/^👑\s*/, '')}
				summary={trapStage.activation.card.tactical.trapId
					? TRAP_FX[trapStage.activation.card.tactical.trapId].summary
					: ''}
				tone={TRAP_TONES[trapStage.activation.card.tactical.trapTier ?? 'normal']}
				open={trapStage.phase === 'open'}
				openMs={TRAP_OPEN_MS}
				lifted={trapStage.activation.targets.at(-1)?.owner === viewingPlayerId}
			/>
		{/key}
	{/if}
	<!-- ========================================================= -->
	<!-- PART A: CARD PLAY VFX BY CARD TYPE                        -->
	<!-- ========================================================= -->
	{#if cardVfx && cardElem && !cardVfx.quiet}
		{#key cardVfx.id}
			<div
				class="card-play-fx kind-{cardVfx.kind}"
				style="--fx-pri:{cardElem.primary}; --fx-sec:{cardElem.secondary}; --fx-glow:{cardElem.glow}; --fx-dur:{cardDurMs}ms;"
			>
				{#if cardVfx.kind === 'evolution'}
					<!-- 2. Rainbow Prism Helix Evolution Pillar -->
					<div class="evo-flash"></div>
					<div class="evo-prism-beam"></div>
					<div class="evo-shockwave w1"></div>
					<div class="evo-shockwave w2"></div>
					<div class="evo-showcase">
						<div class="summon-card-holo">
							<HoloCard card={cardVfx.card} lod="board" eagerImage={true} />
						</div>
						<div class="fx-caption evo">
							<span class="fx-tag">✨ EVOLUTION COMPLETE!</span>
							<strong>{cardVfx.headline}</strong>
							<small>{cardVfx.subline}</small>
						</div>
					</div>
				{:else if cardVfx.kind === 'field-deploy'}
					{@const tacMeta = (cardVfx.card as Partial<TacticalCard>).tactical}
					{@const fieldSpec = resolveStadiumTheme(
						cardVfx.stadiumTheme ?? tacMeta?.stadiumTheme ?? 'auto',
						cardVfx.element
					)}
					<!-- 7. Domain Expansion Holo Wave & 5-Element Stadium Altar -->
					<div
						class="field-deploy-scene theme-{fieldSpec.id}"
						style="--fd-rune:{fieldSpec.runeColor}; --fd-grid:{fieldSpec.gridColor}; --fd-glow:{fieldSpec.floorGlow};"
					>
						<div class="field-domain-wash"></div>
						<div class="field-holo-matrix"></div>
						<div class="field-domain-ring d1"></div>
						<div class="field-domain-ring d2"></div>

						<!-- 5대 필드 테마별 고유 홀로 시그니처 레이어 -->
						{#if fieldSpec.id === 'volcano'}
							<div class="field-sig volcano-heat"></div>
						{:else if fieldSpec.id === 'abyss-colosseum'}
							<div class="field-sig abyss-caustics"></div>
						{:else if fieldSpec.id === 'cyber-thunder'}
							<div class="field-sig cyber-scan"></div>
						{:else if fieldSpec.id === 'astral-shrine'}
							<div class="field-sig astral-lens"></div>
						{:else}
							<div class="field-sig emerald-rays"></div>
						{/if}

						{#each SPARK_DIRS as deg, pIdx (deg)}
							<span class="field-rune-mote" style="--sdeg:{deg}deg">
								{fieldSpec.particles[pIdx % fieldSpec.particles.length]}
							</span>
						{/each}

						<div class="field-altar-rig">
							<div class="field-altar-pedestal"></div>
							<div class="field-altar-card">
								<HoloCard card={cardVfx.card} lod="hand" eagerImage={true} />
								<div class="field-card-scan"></div>
							</div>
							<div class="field-holo-readout">
								<span class="field-badge">🏟️ HOLOGRAM FIELD EXPANSION · {fieldSpec.badge}</span>
								<strong>{cardVfx.headline}</strong>
								<p>{cardVfx.subline}</p>
							</div>
						</div>
					</div>
				{/if}
			</div>
		{/key}
	{/if}

	<!-- ========================================================= -->
	<!-- PART B: ELEMENTAL ATTACK PROJECTILE & IMPACT CINEMATICS   -->
	<!-- ========================================================= -->
	{#if attackVfx && atkElem}
		{#key attackVfx.id}
			<div
				class="attack-fx"
				class:from-viewer={attackerIsViewer}
				class:from-opponent={!attackerIsViewer}
				style="--atk-pri:{atkElem.primary}; --atk-sec:{atkElem.secondary}; --atk-glow:{atkElem.glow};"
			>
				<!-- Attack Name Callout Ribbon -->
				<div class="skill-callout">
					<span class="elem-chip">{atkElem.icon} {atkElem.koName} 기술</span>
					<strong>{attackVfx.attackerName} — 「{attackVfx.attackName}」!</strong>
				</div>

				<!-- 3D Coin Toss Rack (Multi-Coin / Single Coin Flip) -->
				{#if attackVfx.coinResults && attackVfx.coinResults.length > 0}
					<div class="coin-toss-rack">
						{#each attackVfx.coinResults as isHeads, cIdx (cIdx)}
							<div
								class="coin-3d"
								class:heads={isHeads}
								class:tails={!isHeads}
								style="--c-delay: {cIdx * 85}ms"
							>
								<div class="coin-inner">
									<div class="coin-face front">
										<span class="coin-emblem">⚡</span>
										<small>HEADS</small>
									</div>
									<div class="coin-face back">
										<span class="coin-emblem">🌑</span>
										<small>TAILS</small>
									</div>
								</div>
							</div>
						{/each}
					</div>
				{/if}

				<!-- Element-Specific Projectile / Slash / Bolt (투사체만 phase마다 재생, 코인·기술명은 유지) -->
				{#key attackVfx.phase}
				<div
					class="target-zone"
					class:anchored={hitPoint !== null}
					style={hitPoint ? `left:${hitPoint.x}px; top:${hitPoint.y}px` : undefined}
				>
					{#if !gpuReady && attackVfx.phase === 'impact'}
						<!-- GPU 이펙트를 못 쓰는 동안에만 나오는 타입 색 충격 -->
						<div class="soft-hit"></div>
					{/if}

					<!-- Giant 3D Floating Damage Number on Impact -->
					{#if attackVfx.phase === 'impact'}
						<div
							class="damage-pop"
							class:crit={attackVfx.hitWeakness}
							class:ko={attackVfx.isKo}
							class:miss={attackVfx.missed}
						>
							{#if attackVfx.hitWeakness}
								<span class="crit-tag">⚡ 약점 +20!</span>
							{/if}
							{#if attackVfx.damage > 0 || attackVfx.missed}
								<strong>{attackVfx.missed ? '빗나감' : `-${attackVfx.damage}`}</strong>
							{/if}
							{#if attackVfx.effectBadges && attackVfx.effectBadges.length > 0}
								<div class="effect-badges-row">
									{#each attackVfx.effectBadges as eb, bIdx (bIdx)}
										<span class="fx-callout-chip">{eb}</span>
									{/each}
								</div>
							{/if}
							{#if attackVfx.isKo}
								<span class="ko-tag">💥 기절!</span>
							{/if}
						</div>
					{/if}
				</div>
				{/key}
			</div>
		{/key}
	{/if}
</div>

<style>
	.vfx-stage {
		position: absolute;
		inset: 0;
		pointer-events: none;
		z-index: 25;
		overflow: hidden;
	}

	/* ---------------- CARD PLAY VFX ---------------- */
	.card-play-fx {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		animation: fxFadeOut var(--fx-dur, 1350ms) ease forwards;
	}

	.evo-showcase {
		display: flex;
		align-items: center;
		gap: 0.85rem;
		padding: 0.7rem 1.1rem;
		border-radius: 18px;
		background: rgba(9, 13, 28, 0.9);
		border: 2px solid var(--fx-pri);
		box-shadow: 0 18px 45px rgba(0, 0, 0, 0.72), 0 0 32px var(--fx-glow);
		animation: cardZoomIn 0.45s cubic-bezier(0.22, 1, 0.36, 1);
	}
	.summon-card-holo {
		width: 72px;
		flex-shrink: 0;
		filter: drop-shadow(0 0 18px var(--fx-glow));
	}
	.fx-caption {
		display: flex;
		flex-direction: column;
		gap: 0.16rem;
	}
	.fx-tag {
		font-size: 0.7rem;
		font-weight: 900;
		letter-spacing: 0.06em;
		color: var(--fx-pri);
	}
	.fx-caption strong {
		font-size: 1rem;
		color: #fff;
	}
	.fx-caption small {
		font-size: 0.75rem;
		color: #cbd5e1;
	}

	/* Evolution Rainbow Prism */
	.evo-flash {
		position: absolute;
		inset: 0;
		background: radial-gradient(circle, rgba(255, 255, 255, 0.55), transparent 65%);
		animation: flashQuick 0.55s ease-out forwards;
	}
	.evo-prism-beam {
		position: absolute;
		width: 190px;
		height: 100%;
		background: linear-gradient(
			180deg,
			rgba(56, 189, 248, 0.45),
			rgba(236, 72, 153, 0.55),
			rgba(250, 204, 21, 0.5)
		);
		filter: blur(18px);
	}
	.evo-shockwave {
		position: absolute;
		width: 220px;
		height: 220px;
		border-radius: 50%;
		border: 4px solid #facc15;
		box-shadow: 0 0 35px #ec4899;
		animation: ringExpand 1s ease-out forwards;
	}
	.evo-shockwave.w2 {
		animation-delay: 0.12s;
		border-color: #38bdf8;
	}
	.fx-caption.evo .fx-tag {
		background: linear-gradient(90deg, #fde047, #f472b6, #38bdf8);
		-webkit-background-clip: text;
		background-clip: text;
		color: transparent;
	}

	/* ---------------- ATTACK PROJECTILE & IMPACT ---------------- */
	.attack-fx {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
	}

	.skill-callout {
		position: absolute;
		top: 8%;
		display: flex;
		align-items: center;
		gap: 0.55rem;
		padding: 0.42rem 1rem;
		border-radius: 999px;
		background: rgba(8, 12, 24, 0.92);
		border: 1.5px solid var(--atk-pri);
		box-shadow: 0 8px 26px rgba(0, 0, 0, 0.68), 0 0 24px var(--atk-glow);
		z-index: 4;
		animation: cardZoomIn 0.25s ease-out;
	}
	.elem-chip {
		padding: 0.14rem 0.5rem;
		border-radius: 999px;
		background: var(--atk-pri);
		color: #090d16;
		font-size: 0.7rem;
		font-weight: 900;
	}
	.skill-callout strong {
		font-size: 0.86rem;
		color: #fff;
	}

	.target-zone {
		position: absolute;
		width: 240px;
		height: 240px;
		display: grid;
		place-items: center;
	}
	/* Viewer attacks UP toward opponent; Opponent attacks DOWN toward viewer */
	.attack-fx.from-viewer .target-zone {
		top: 16%;
	}
	.attack-fx.from-opponent .target-zone {
		bottom: 16%;
	}

	.vfx-stage .target-zone.anchored {
		bottom: auto;
		transform: translate(-50%, -50%);
	}

	.soft-hit,
	.soft-hit::after {
		position: absolute;
		width: 190px;
		height: 190px;
		border-radius: 50%;
	}
	.soft-hit {
		background: radial-gradient(circle, #fff 0%, var(--atk-sec) 22%, var(--atk-pri) 44%, transparent 68%);
		animation: softHit 0.5s ease-out both;
	}
	.soft-hit::after {
		content: '';
		inset: 0;
		border: 3px solid var(--atk-sec);
		animation: ringExpand 0.55s ease-out both;
	}
	.soft-hit.trap {
		--atk-pri: #c084fc;
		--atk-sec: #f0abfc;
		animation-duration: 0.7s;
	}
	.soft-hit.tier-rare {
		--atk-pri: #0ea5e9;
		--atk-sec: #7dd3fc;
	}
	.soft-hit.tier-ultra {
		--atk-pri: #f59e0b;
		--atk-sec: #fde047;
	}
	@keyframes softHit {
		from {
			transform: scale(0.35);
			opacity: 1;
		}
		to {
			transform: scale(1.15);
			opacity: 0;
		}
	}

	.damage-pop {
		position: absolute;
		z-index: 6;
		display: flex;
		flex-direction: column;
		align-items: center;
		animation: dmgPopUp 0.78s cubic-bezier(0.18, 1.25, 0.32, 1) forwards;
	}
	.damage-pop strong {
		font-size: 3.1rem;
		font-weight: 950;
		line-height: 1;
		color: #fff;
		text-shadow:
			0 4px 0 #7f1d1d,
			0 0 26px var(--atk-pri),
			0 10px 28px rgba(0, 0, 0, 0.85);
	}
	/* 함정 피해는 이펙트가 닿는 때에 뜨고, 단계가 끝날 때까지 남는다 */
	.damage-pop.extra-hit {
		--atk-pri: #fda4af;
		animation: trapHitPop 0.28s cubic-bezier(0.18, 1.25, 0.32, 1) both;
	}
	.damage-pop.trap-hit {
		--atk-pri: #f0abfc;
		animation: trapHitPop 0.28s cubic-bezier(0.18, 1.25, 0.32, 1) both;
	}
	@keyframes trapHitPop {
		from {
			opacity: 0;
			transform: scale(1.7);
		}
	}
	.damage-pop.crit strong {
		font-size: 3.6rem;
		color: #fef08a;
		text-shadow:
			0 4px 0 #b45309,
			0 0 34px #facc15;
	}
	.damage-pop.miss strong {
		font-size: 2.4rem;
		color: #cbd5e1;
		text-shadow: 0 3px 0 #1e293b, 0 0 18px rgba(148, 163, 184, 0.7);
	}
	.effect-badges-row {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.3rem;
		margin-top: 0.28rem;
		max-width: 280px;
	}
	.fx-callout-chip {
		padding: 0.14rem 0.52rem;
		border-radius: 999px;
		font-size: 0.68rem;
		font-weight: 900;
		background: rgba(15, 23, 42, 0.92);
		border: 1px solid var(--atk-pri);
		color: #fef08a;
		box-shadow: 0 4px 14px rgba(0, 0, 0, 0.65), 0 0 14px var(--atk-glow);
		white-space: nowrap;
	}
	.coin-toss-rack {
		position: absolute;
		top: 15.5%;
		z-index: 8;
		display: flex;
		gap: 0.65rem;
		perspective: 700px;
	}
	.coin-3d {
		width: 58px;
		height: 58px;
		perspective: 700px;
	}
	.coin-inner {
		position: relative;
		width: 100%;
		height: 100%;
		transform-style: preserve-3d;
	}
	.coin-3d.heads .coin-inner {
		animation: coinSpinHeads 0.62s cubic-bezier(0.2, 0.85, 0.3, 1.1) var(--c-delay, 0ms) both;
	}
	.coin-3d.tails .coin-inner {
		animation: coinSpinTails 0.62s cubic-bezier(0.2, 0.85, 0.3, 1.1) var(--c-delay, 0ms) both;
	}
	.coin-face {
		position: absolute;
		inset: 0;
		border-radius: 50%;
		backface-visibility: hidden;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		font-weight: 900;
	}
	.coin-face.front {
		background: radial-gradient(circle at 30% 28%, #fef9c3, #facc15 48%, #b45309 95%);
		border: 3px solid #fef08a;
		color: #451a03;
		box-shadow: 0 0 24px rgba(250, 204, 21, 0.85), inset 0 2px 6px rgba(255, 255, 255, 0.7);
	}
	.coin-face.back {
		transform: rotateY(180deg);
		background: radial-gradient(circle at 30% 28%, #e2e8f0, #64748b 52%, #0f172a 96%);
		border: 3px solid #94a3b8;
		color: #f8fafc;
		box-shadow: 0 0 18px rgba(148, 163, 184, 0.55);
	}
	.coin-emblem {
		font-size: 1.25rem;
		line-height: 1;
	}
	.coin-face small {
		font-size: 0.5rem;
		letter-spacing: 0.05em;
		margin-top: 1px;
	}
	@keyframes coinSpinHeads {
		0% {
			transform: translateY(28px) scale(0.45) rotateY(0deg);
			opacity: 0;
		}
		30% {
			opacity: 1;
		}
		100% {
			transform: translateY(0) scale(1) rotateY(1080deg);
			opacity: 1;
		}
	}
	@keyframes coinSpinTails {
		0% {
			transform: translateY(28px) scale(0.45) rotateY(0deg);
			opacity: 0;
		}
		30% {
			opacity: 1;
		}
		100% {
			transform: translateY(0) scale(1) rotateY(1260deg);
			opacity: 1;
		}
	}
	.crit-tag,
	.ko-tag {
		padding: 0.16rem 0.55rem;
		border-radius: 999px;
		font-size: 0.7rem;
		font-weight: 900;
		background: #facc15;
		color: #0f172a;
		margin-bottom: 0.15rem;
	}
	.ko-tag {
		background: #ef4444;
		color: #fff;
		margin-top: 0.2rem;
	}

	@keyframes fxFadeOut {
		0%,
		74% {
			opacity: 1;
		}
		100% {
			opacity: 0;
		}
	}
	@keyframes ringExpand {
		0% {
			transform: scale(0.25);
			opacity: 1;
		}
		100% {
			transform: scale(1.55);
			opacity: 0;
		}
	}
	@keyframes cardZoomIn {
		from {
			transform: scale(0.72) translateY(16px);
			opacity: 0;
		}
		to {
			transform: scale(1) translateY(0);
			opacity: 1;
		}
	}
	@keyframes flashQuick {
		from {
			opacity: 0.9;
		}
		to {
			opacity: 0;
		}
	}
	@keyframes sparkFly {
		0% {
			transform: rotate(var(--sdeg)) translateY(0) scale(0.6);
			opacity: 1;
		}
		100% {
			transform: rotate(var(--sdeg)) translateY(-108px) scale(1.2);
			opacity: 0;
		}
	}
	@keyframes dmgPopUp {
		0% {
			transform: scale(0.45) translateY(20px);
			opacity: 0;
		}
		45% {
			transform: scale(1.18) translateY(-10px);
			opacity: 1;
		}
		100% {
			transform: scale(1) translateY(-22px);
			opacity: 0.96;
		}
	}

	/* ---------------- 7. FIELD DEPLOY DOMAIN EXPANSION ---------------- */
	.field-deploy-scene {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		overflow: hidden;
	}
	.field-domain-wash {
		position: absolute;
		inset: -15%;
		border-radius: 50%;
		background: radial-gradient(
			circle at 50% 50%,
			var(--fd-glow) 0%,
			color-mix(in srgb, var(--fd-rune) 26%, transparent) 48%,
			transparent 72%
		);
		animation: fieldDomainSpread 1.15s cubic-bezier(0.16, 1, 0.3, 1) forwards;
	}
	.field-holo-matrix {
		position: absolute;
		inset: 14% -10% -18%;
		transform: perspective(460px) rotateX(62deg);
		background-image:
			linear-gradient(to right, var(--fd-grid) 1.5px, transparent 1.5px),
			linear-gradient(to bottom, var(--fd-grid) 1.5px, transparent 1.5px);
		background-size: 40px 40px;
		-webkit-mask-image: radial-gradient(circle at 50% 45%, #000 35%, transparent 78%);
		mask-image: radial-gradient(circle at 50% 45%, #000 35%, transparent 78%);
		animation: fieldGridBoot 1.25s ease-out forwards;
	}
	.field-domain-ring {
		position: absolute;
		width: 260px;
		height: 260px;
		border-radius: 50%;
		border: 3px solid var(--fd-rune);
		box-shadow: 0 0 36px var(--fd-rune), inset 0 0 24px var(--fd-glow);
		animation: fieldWaveExpand 1.15s cubic-bezier(0.16, 1, 0.3, 1) forwards;
	}
	.field-domain-ring.d2 {
		border-style: dashed;
		animation-delay: 0.16s;
	}

	/* 5대 스타디움 속성 고유 시그니처 */
	.field-sig {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}
	.field-sig.volcano-heat {
		background:
			radial-gradient(ellipse 65% 32% at 50% 85%, rgba(249, 115, 22, 0.46), transparent 72%),
			repeating-radial-gradient(circle at 50% 50%, rgba(251, 146, 60, 0.16) 0 8px, transparent 8px 22px);
		animation: flashQuick 1.4s ease-out forwards;
	}
	.field-sig.abyss-caustics {
		background:
			radial-gradient(ellipse 70% 42% at 50% 50%, rgba(56, 189, 248, 0.34), transparent 74%),
			repeating-radial-gradient(circle at 50% 50%, rgba(186, 230, 253, 0.22) 0 4px, transparent 4px 20px);
		animation: fieldWaveExpand 1.4s ease-out forwards;
	}
	.field-sig.cyber-scan {
		background: repeating-linear-gradient(
			180deg,
			transparent 0 12px,
			rgba(250, 204, 21, 0.18) 12px 14px
		);
		animation: flashQuick 1.3s ease-out forwards;
	}
	.field-sig.astral-lens {
		width: 340px;
		height: 340px;
		margin: auto;
		border-radius: 50%;
		border: 2px solid rgba(232, 121, 249, 0.65);
		box-shadow: 0 0 48px rgba(192, 132, 252, 0.55), inset 0 0 42px rgba(236, 72, 153, 0.4);
		animation: trapSigilSpin 4s linear infinite;
	}
	.field-sig.emerald-rays {
		background: conic-gradient(
			from 0deg at 50% 50%,
			transparent 0deg,
			rgba(74, 222, 128, 0.26) 24deg,
			transparent 52deg,
			rgba(52, 211, 153, 0.24) 132deg,
			transparent 168deg,
			rgba(167, 243, 208, 0.26) 248deg,
			transparent 290deg
		);
		animation: trapSigilSpin 7s linear infinite;
	}

	.field-rune-mote {
		position: absolute;
		font-size: 1.35rem;
		filter: drop-shadow(0 0 12px var(--fd-rune));
		animation: sparkFly 1.1s cubic-bezier(0.16, 1, 0.3, 1) 0.1s both;
	}

	.field-altar-rig {
		position: relative;
		z-index: 4;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.6rem;
		max-width: min(540px, 92%);
	}
	.field-altar-pedestal {
		position: absolute;
		top: 96px;
		width: 210px;
		height: 76px;
		border-radius: 50%;
		border: 2.5px solid var(--fd-rune);
		background: radial-gradient(circle, var(--fd-glow), transparent 72%);
		box-shadow: 0 0 28px var(--fd-rune);
		transform: rotateX(68deg);
	}
	.field-altar-card {
		position: relative;
		width: 98px;
		border-radius: 8px;
		overflow: hidden;
		box-shadow: 0 16px 36px rgba(0, 0, 0, 0.72), 0 0 28px var(--fd-rune);
		animation: fieldAltarLand 0.65s cubic-bezier(0.18, 1, 0.32, 1) both;
	}
	.field-card-scan {
		position: absolute;
		inset: 0;
		background: linear-gradient(
			180deg,
			transparent 20%,
			rgba(255, 255, 255, 0.72) 50%,
			transparent 80%
		);
		mix-blend-mode: screen;
		animation: trapFoilSweep 0.95s ease-out 0.25s both;
	}
	.field-holo-readout {
		text-align: center;
		padding: 0.58rem 1.1rem;
		border-radius: 16px;
		background: rgba(8, 13, 28, 0.9);
		border: 1.5px solid var(--fd-rune);
		box-shadow: 0 14px 36px rgba(0, 0, 0, 0.75), 0 0 26px var(--fd-glow);
	}
	.field-badge {
		display: inline-block;
		font-size: 0.66rem;
		font-weight: 900;
		letter-spacing: 0.06em;
		color: var(--fd-rune);
		margin-bottom: 0.15rem;
	}
	.field-holo-readout strong {
		display: block;
		font-size: 1.04rem;
		color: #fff;
		margin-bottom: 0.14rem;
	}
	.field-holo-readout p {
		margin: 0;
		font-size: 0.75rem;
		color: #dbeafe;
	}

	@keyframes trapFoilSweep {
		0% {
			transform: translateX(-110%) translateY(-40%);
			opacity: 0;
		}
		40% {
			opacity: 1;
		}
		100% {
			transform: translateX(110%) translateY(40%);
			opacity: 0;
		}
	}
	@keyframes trapSigilSpin {
		from {
			transform: rotate(0deg);
		}
		to {
			transform: rotate(360deg);
		}
	}
	@keyframes fieldDomainSpread {
		0% {
			transform: scale(0.08);
			opacity: 0;
		}
		45% {
			opacity: 1;
		}
		100% {
			transform: scale(1.35);
			opacity: 0.92;
		}
	}
	@keyframes fieldWaveExpand {
		0% {
			transform: scale(0.2);
			opacity: 1;
		}
		100% {
			transform: scale(2.45);
			opacity: 0;
		}
	}
	@keyframes fieldGridBoot {
		0% {
			opacity: 0;
			background-position: 0 40px;
		}
		45% {
			opacity: 0.95;
		}
		100% {
			opacity: 0.65;
			background-position: 0 0;
		}
	}
	@keyframes fieldAltarLand {
		0% {
			transform: perspective(600px) translateY(-54px) rotateX(46deg) scale(0.75);
			opacity: 0;
		}
		65% {
			transform: perspective(600px) translateY(4px) rotateX(14deg) scale(1.04);
			opacity: 1;
		}
		100% {
			transform: perspective(600px) translateY(0) rotateX(18deg) scale(1);
			opacity: 1;
		}
	}

</style>
