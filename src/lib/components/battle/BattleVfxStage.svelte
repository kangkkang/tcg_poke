<script lang="ts">
	import HoloCard from '../HoloCard.svelte';
	import type { PlayerId } from '#lib/domain/battle-engine';
	import { OFFICIAL_CARD_BACK_URL } from '#lib/domain/booster-pack-catalog';
	import type { TacticalCard } from '#lib/domain/tactical-catalog';
	import {
		getCardVfxDurationMs,
		getElementVfx,
		resolveStadiumTheme,
		type AttackMotionVfxEvent,
		type CardPlayVfxEvent
	} from './battle-vfx';

	interface Props {
		cardVfx: CardPlayVfxEvent | null;
		attackVfx: AttackMotionVfxEvent | null;
		viewingPlayerId: PlayerId;
	}

	let { cardVfx, attackVfx, viewingPlayerId }: Props = $props();

	const cardElem = $derived(cardVfx ? getElementVfx(cardVfx.element) : null);
	const cardDurMs = $derived(
		cardVfx
			? (cardVfx.durationMs ?? getCardVfxDurationMs(cardVfx.kind, cardVfx.trapTier))
			: 1350
	);
	const atkElem = $derived(attackVfx ? getElementVfx(attackVfx.element) : null);
	const attackerIsViewer = $derived(attackVfx ? attackVfx.attacker === viewingPlayerId : true);

	const SPARK_DIRS = [0, 45, 90, 135, 180, 225, 270, 315];
</script>

<div class="vfx-stage" aria-live="polite">
	<!-- ========================================================= -->
	<!-- PART A: CARD PLAY VFX BY CARD TYPE                        -->
	<!-- ========================================================= -->
	{#if cardVfx && cardElem && !cardVfx.quiet}
		{#key cardVfx.id}
			<div
				class="card-play-fx kind-{cardVfx.kind}"
				style="--fx-pri:{cardElem.primary}; --fx-sec:{cardElem.secondary}; --fx-glow:{cardElem.glow}; --fx-dur:{cardDurMs}ms;"
			>
				{#if cardVfx.kind === 'basic-summon'}
					<!-- 1. Poké Ball Throw & Elemental Magic Circle Summon -->
					<div class="summon-pillar"></div>
					<div class="summon-ring r1"></div>
					<div class="summon-ring r2"></div>
					<div class="pokeball-burst">🔴</div>
					<div class="summon-card-pop">
						<div class="summon-card-holo">
							<HoloCard card={cardVfx.card} lod="board" eagerImage={true} />
						</div>
						<div class="fx-caption">
							<span class="fx-tag">{cardElem.icon} {cardElem.koName} 포켓몬 소환!</span>
							<strong>{cardVfx.headline}</strong>
							<small>{cardVfx.subline}</small>
						</div>
					</div>
				{:else if cardVfx.kind === 'evolution'}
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
				{:else if cardVfx.kind === 'energy-attach'}
					<!-- 3. Elemental Energy Orbs Converging Vortex -->
					<div class="energy-vortex">
						{#each [0, 60, 120, 180, 240, 300] as deg (deg)}
							<span class="orbit-orb" style="--deg:{deg}deg">{cardElem.icon}</span>
						{/each}
						<div class="energy-core">{cardElem.icon}</div>
					</div>
					<div class="energy-banner">
						<strong>{cardElem.icon} {cardVfx.headline}</strong>
						<span>{cardVfx.subline}</span>
					</div>
				{:else if cardVfx.kind === 'trap-set'}
					<!-- 5. Face-Down Stealth Trap / Ambush Set -->
					<div class="summon-ring r1"></div>
					<div class="summon-card-pop">
						<img src={OFFICIAL_CARD_BACK_URL} alt="뒷면 세트 카드" />
						<div class="fx-caption">
							<span class="fx-tag">🪤 FACE-DOWN SET</span>
							<strong>{cardVfx.headline}</strong>
							<small>{cardVfx.subline}</small>
						</div>
					</div>
				{:else if cardVfx.kind === 'trap-activate'}
					{@const tacMeta = (cardVfx.card as Partial<TacticalCard>).tactical}
					{@const tier = cardVfx.trapTier ?? tacMeta?.trapTier ?? 'normal'}
					{@const triggerTag =
						cardVfx.trapTriggerLabel ??
						(tacMeta?.trapTrigger === 'on-attack'
							? '⚔️ 공격 반응 체인'
							: tacMeta?.trapTrigger === 'on-summon'
								? '🚨 소환 반응 함정'
								: '⚡ 프리체인 발동')}
					<!-- 6. Dedicated 3D Reverse-Holo Flip & Tier-Matched Trap Seal -->
					<div class="trap-holo-scene tier-{tier}">
						<div class="trap-blackout-veil"></div>

						{#if tier === 'ultra'}
							<div class="trap-ultra-pillar"></div>
							<div class="trap-shockwave u1"></div>
							<div class="trap-shockwave u2"></div>
							<svg viewBox="0 0 320 320" class="trap-ultra-arcs" aria-hidden="true">
								<polyline points="40,35 110,120 82,148 158,245" fill="none" stroke="#fef08a" stroke-width="5" stroke-linecap="round" />
								<polyline points="282,42 208,124 238,152 166,248" fill="none" stroke="#f472b6" stroke-width="4.5" stroke-linecap="round" />
							</svg>
						{:else if tier === 'rare'}
							<div class="trap-shockwave r1"></div>
							<div class="trap-shockwave r2"></div>
							{#each SPARK_DIRS as deg (deg)}
								<span class="trap-prism-shard" style="--sdeg:{deg}deg">◆</span>
							{/each}
						{:else}
							<div class="trap-shockwave n1"></div>
						{/if}

						<!-- 육각 홀로 봉인 마법진 -->
						<svg viewBox="0 0 260 260" class="trap-hex-sigil" aria-hidden="true">
							<polygon
								points="130,12 232,71 232,189 130,248 28,189 28,71"
								fill="none"
								stroke="currentColor"
								stroke-width="2.6"
							/>
							<polygon
								points="130,34 213,82 213,178 130,226 47,178 47,82"
								fill="none"
								stroke="currentColor"
								stroke-width="1.5"
								stroke-dasharray="8 6"
							/>
							<circle cx="130" cy="130" r="78" fill="none" stroke="currentColor" stroke-width="1.6" />
						</svg>

						<div class="trap-center-showcase">
							<!-- 뒷면(0°→88°) → 앞면 HoloCard(-88°→0°) 무간섭 3D 리버스 홀로 플립 -->
							<div class="trap-3d-card">
								<div class="trap-flip-back">
									<img class="trap-back-img" src={OFFICIAL_CARD_BACK_URL} alt="" />
								</div>
								<div class="trap-flip-front">
									<HoloCard card={cardVfx.card} lod="hand" eagerImage={true} />
									<div class="trap-foil-glare"></div>
								</div>
							</div>

							<div class="trap-holo-plate">
								<div class="trap-tier-row">
									<span class="trap-tier-badge">
										{#if tier === 'ultra'}
											👑 ACE ULTRA HOLO TRAP
										{:else if tier === 'rare'}
											💎 RARE PRISM TRAP
										{:else}
											🪤 NORMAL HOLO TRAP
										{/if}
									</span>
									<span class="trap-trig-chip">{triggerTag}</span>
								</div>
								<strong>{cardVfx.headline}</strong>
								<p>{cardVfx.subline}</p>
							</div>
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
				{:else if cardVfx.kind === 'trainer-cutin'}
					{@const tacMeta = (cardVfx.card as Partial<TacticalCard>).tactical}
					<!-- 4. Diagonal Speedline Supporter / Trap / Field Cut-in Banner -->
					<div class="trainer-slash-bar">
						<div class="speed-lines"></div>
						<div class="cutin-card-holo">
							<HoloCard card={cardVfx.card} lod="board" eagerImage={true} />
						</div>
						<div class="cutin-copy">
							<span class="cutin-badge">
								{#if tacMeta?.kind === 'trap'}
									{tacMeta.trapTier === 'ultra' ? '👑 ULTRA TRAP ACTIVATE!' : '🪤 TRAP CARD ACTIVATE!'}
								{:else if tacMeta?.kind === 'field'}
									🏟️ FIELD SPELL DEPLOY!
								{:else}
									🃏 SUPPORTER ACTIVATE
								{/if}
							</span>
							<strong>{cardVfx.headline}</strong>
							<p>{cardVfx.subline}</p>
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
				class="attack-fx style-{atkElem.attackStyle} phase-{attackVfx.phase}"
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
				<div class="target-zone">
					{#if atkElem.attackStyle === 'fire-eruption'}
						<div class="fire-stream"></div>
						<div class="burst-ring r1"></div>
						<div class="burst-ring r2"></div>
						{#each SPARK_DIRS as deg (deg)}
							<span class="radial-spark" style="--sdeg:{deg}deg">🔥</span>
						{/each}
					{:else if atkElem.attackStyle === 'thunder-strike'}
						<svg viewBox="0 0 220 280" class="lightning-svg">
							<polyline
								points="115,0 78,92 128,98 66,190 120,194 85,275"
								fill="none"
								stroke="#fef08a"
								stroke-width="8"
								stroke-linecap="round"
								stroke-linejoin="round"
							/>
							<polyline
								points="145,15 112,88 152,112 98,225"
								fill="none"
								stroke="#38bdf8"
								stroke-width="4"
							/>
						</svg>
						<div class="burst-ring electric"></div>
						{#each SPARK_DIRS as deg (deg)}
							<span class="radial-spark" style="--sdeg:{deg}deg">⚡</span>
						{/each}
					{:else if atkElem.attackStyle === 'psychic-nova'}
						<div class="psy-blackhole"></div>
						<div class="psy-orbit o1"></div>
						<div class="psy-orbit o2"></div>
						{#each SPARK_DIRS as deg (deg)}
							<span class="radial-spark" style="--sdeg:{deg}deg">🔮</span>
						{/each}
					{:else if atkElem.attackStyle === 'hydro-vortex'}
						<div class="hydro-beam"></div>
						<div class="burst-ring aqua"></div>
						{#each SPARK_DIRS as deg (deg)}
							<span class="radial-spark" style="--sdeg:{deg}deg">💧</span>
						{/each}
					{:else if atkElem.attackStyle === 'leaf-tempest'}
						<svg viewBox="0 0 220 220" class="slash-svg">
							<path d="M24,190 Q110,95 196,28" stroke="#4ade80" stroke-width="9" fill="none" stroke-linecap="round" />
							<path d="M28,34 Q110,115 194,192" stroke="#a7f3d0" stroke-width="7" fill="none" stroke-linecap="round" />
						</svg>
						{#each SPARK_DIRS as deg (deg)}
							<span class="radial-spark" style="--sdeg:{deg}deg">🍃</span>
						{/each}
					{:else if atkElem.attackStyle === 'meteor-impact'}
						<div class="fist-crater">🥊</div>
						<div class="burst-ring heavy"></div>
						{#each SPARK_DIRS as deg (deg)}
							<span class="radial-spark" style="--sdeg:{deg}deg">💥</span>
						{/each}
					{:else if atkElem.attackStyle === 'shadow-claw'}
						<svg viewBox="0 0 220 220" class="slash-svg">
							<line x1="35" y1="30" x2="185" y2="180" stroke="#818cf8" stroke-width="8" stroke-linecap="round" />
							<line x1="65" y1="20" x2="205" y2="160" stroke="#c084fc" stroke-width="7" stroke-linecap="round" />
							<line x1="15" y1="55" x2="160" y2="200" stroke="#6366f1" stroke-width="8" stroke-linecap="round" />
						</svg>
					{:else}
						<svg viewBox="0 0 220 220" class="slash-svg">
							<line x1="20" y1="110" x2="200" y2="110" stroke="#f8fafc" stroke-width="8" stroke-linecap="round" />
							<line x1="110" y1="20" x2="110" y2="200" stroke="#94a3b8" stroke-width="6" stroke-linecap="round" />
						</svg>
						<div class="burst-ring"></div>
					{/if}

					<!-- Giant 3D Floating Damage Number on Impact -->
					{#if attackVfx.phase === 'impact'}
						<div
							class="damage-pop"
							class:crit={attackVfx.hitWeakness}
							class:ko={attackVfx.isKo}
							class:miss={attackVfx.damage === 0}
						>
							{#if attackVfx.hitWeakness}
								<span class="crit-tag">⚡ WEAKNESS +20 CRITICAL!</span>
							{/if}
							<strong>{attackVfx.damage > 0 ? `-${attackVfx.damage}` : 'MISS!'}</strong>
							{#if attackVfx.effectBadges && attackVfx.effectBadges.length > 0}
								<div class="effect-badges-row">
									{#each attackVfx.effectBadges as eb, bIdx (bIdx)}
										<span class="fx-callout-chip">{eb}</span>
									{/each}
								</div>
							{/if}
							{#if attackVfx.isKo}
								<span class="ko-tag">💥 K.O. FINISH!</span>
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

	.summon-pillar {
		position: absolute;
		width: 150px;
		height: 100%;
		background: linear-gradient(180deg, transparent, var(--fx-glow), transparent);
		filter: blur(12px);
		animation: pillarBeam 0.85s ease-out forwards;
	}
	.summon-ring {
		position: absolute;
		width: 190px;
		height: 190px;
		border-radius: 50%;
		border: 3px dashed var(--fx-pri);
		box-shadow: 0 0 28px var(--fx-glow);
		animation: ringExpand 0.9s cubic-bezier(0.16, 1, 0.3, 1) forwards;
	}
	.summon-ring.r2 {
		width: 130px;
		height: 130px;
		border-style: solid;
		border-color: var(--fx-sec);
	}
	.pokeball-burst {
		position: absolute;
		font-size: 2.6rem;
		animation: ballPop 0.48s ease-out forwards;
	}
	.summon-card-pop,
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
	.summon-card-pop img {
		width: 68px;
		border-radius: 8px;
		box-shadow: 0 0 18px var(--fx-glow);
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

	/* Energy Convergence Vortex */
	.energy-vortex {
		position: relative;
		width: 170px;
		height: 170px;
		display: grid;
		place-items: center;
	}
	.orbit-orb {
		position: absolute;
		font-size: 1.55rem;
		filter: drop-shadow(0 0 10px var(--fx-pri));
		animation: orbConverge 0.72s cubic-bezier(0.2, 0.9, 0.3, 1) forwards;
	}
	.energy-core {
		font-size: 2.5rem;
		filter: drop-shadow(0 0 22px var(--fx-pri));
		animation: corePulse 0.75s ease-out;
	}
	.energy-banner {
		position: absolute;
		bottom: 24%;
		padding: 0.42rem 0.95rem;
		border-radius: 999px;
		background: rgba(9, 13, 28, 0.9);
		border: 1px solid var(--fx-pri);
		box-shadow: 0 0 22px var(--fx-glow);
		display: flex;
		gap: 0.5rem;
		align-items: center;
		font-size: 0.8rem;
	}
	.energy-banner strong {
		color: var(--fx-pri);
	}

	/* Trainer Diagonal Cut-In */
	.trainer-slash-bar {
		width: min(560px, 94%);
		display: flex;
		align-items: center;
		gap: 0.9rem;
		padding: 0.75rem 1.15rem;
		background: linear-gradient(105deg, rgba(15, 23, 42, 0.96) 20%, rgba(30, 41, 59, 0.92) 70%, var(--fx-glow));
		border-top: 2px solid var(--fx-pri);
		border-bottom: 2px solid var(--fx-pri);
		transform: skewX(-8deg);
		box-shadow: 0 18px 44px rgba(0, 0, 0, 0.75), 0 0 30px var(--fx-glow);
		animation: slashIn 0.38s cubic-bezier(0.16, 1, 0.3, 1);
	}
	.cutin-card-holo {
		width: 72px;
		flex-shrink: 0;
		transform: skewX(8deg);
		filter: drop-shadow(0 0 16px var(--fx-glow));
	}
	.cutin-copy {
		transform: skewX(8deg);
	}
	.cutin-badge {
		font-size: 0.68rem;
		font-weight: 900;
		letter-spacing: 0.08em;
		color: var(--fx-pri);
	}
	.cutin-copy strong {
		display: block;
		font-size: 1.02rem;
		color: #fff;
		margin: 0.1rem 0;
	}
	.cutin-copy p {
		margin: 0;
		font-size: 0.76rem;
		color: #e2e8f0;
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

	.fire-stream {
		width: 96px;
		height: 230px;
		border-radius: 999px;
		background: radial-gradient(circle, #fef08a 10%, #f97316 52%, rgba(239, 68, 68, 0) 76%);
		filter: blur(4px);
		animation: streamBlast 0.55s ease-out forwards;
	}
	.hydro-beam {
		width: 82px;
		height: 230px;
		border-radius: 999px;
		background: radial-gradient(circle, #e0f2fe 14%, #38bdf8 52%, rgba(37, 99, 235, 0) 76%);
		animation: streamBlast 0.55s ease-out forwards;
	}
	.lightning-svg {
		width: 210px;
		height: 250px;
		filter: drop-shadow(0 0 18px #facc15) drop-shadow(0 0 32px #38bdf8);
		animation: boltFlicker 0.45s steps(2, end) infinite;
	}
	.slash-svg {
		width: 210px;
		height: 210px;
		filter: drop-shadow(0 0 16px var(--atk-pri));
		animation: slashCut 0.42s cubic-bezier(0.16, 1, 0.3, 1) forwards;
	}
	.psy-blackhole {
		width: 110px;
		height: 110px;
		border-radius: 50%;
		background: radial-gradient(circle, #090314 34%, #a855f7 68%, transparent 76%);
		box-shadow: 0 0 38px #c084fc;
		animation: corePulse 0.6s ease-in-out infinite alternate;
	}
	.psy-orbit {
		position: absolute;
		width: 185px;
		height: 82px;
		border-radius: 50%;
		border: 3px solid #ec4899;
		transform: rotate(28deg);
		animation: spinCwFast 0.9s linear infinite;
	}
	.psy-orbit.o2 {
		border-color: #38bdf8;
		transform: rotate(-34deg);
	}
	.fist-crater {
		font-size: 4.2rem;
		filter: drop-shadow(0 0 24px #fb923c);
		animation: cardZoomIn 0.32s cubic-bezier(0.18, 1.4, 0.4, 1);
	}

	.burst-ring {
		position: absolute;
		width: 180px;
		height: 180px;
		border-radius: 50%;
		border: 4px solid var(--atk-pri);
		box-shadow: 0 0 30px var(--atk-glow);
		animation: ringExpand 0.62s ease-out forwards;
	}
	.burst-ring.r2 {
		width: 120px;
		height: 120px;
		border-color: #fef08a;
		animation-delay: 0.08s;
	}

	.radial-spark {
		position: absolute;
		font-size: 1.25rem;
		animation: sparkFly 0.62s ease-out forwards;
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
	@keyframes pillarBeam {
		0% {
			transform: scaleX(0.1);
			opacity: 0;
		}
		35% {
			transform: scaleX(1.15);
			opacity: 1;
		}
		100% {
			transform: scaleX(0.4);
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
	@keyframes ballPop {
		0% {
			transform: scale(0.4) rotate(-90deg);
			opacity: 1;
		}
		70% {
			transform: scale(1.6) rotate(20deg);
			opacity: 1;
		}
		100% {
			transform: scale(2.3);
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
	@keyframes orbConverge {
		0% {
			transform: rotate(var(--deg)) translateY(-86px) scale(1.2);
			opacity: 1;
		}
		100% {
			transform: rotate(calc(var(--deg) + 140deg)) translateY(0) scale(0.3);
			opacity: 0;
		}
	}
	@keyframes corePulse {
		from {
			transform: scale(0.75);
		}
		to {
			transform: scale(1.2);
		}
	}
	@keyframes slashIn {
		from {
			transform: skewX(-8deg) translateX(-90px);
			opacity: 0;
		}
		to {
			transform: skewX(-8deg) translateX(0);
			opacity: 1;
		}
	}
	@keyframes streamBlast {
		0% {
			transform: scaleY(0.2) scaleX(0.5);
			opacity: 0.95;
		}
		60% {
			transform: scaleY(1.15) scaleX(1.2);
			opacity: 1;
		}
		100% {
			transform: scaleY(1.3) scaleX(0.4);
			opacity: 0;
		}
	}
	@keyframes boltFlicker {
		0% {
			opacity: 1;
			transform: scaleX(1);
		}
		50% {
			opacity: 0.55;
			transform: scaleX(-0.96);
		}
		100% {
			opacity: 1;
		}
	}
	@keyframes slashCut {
		0% {
			transform: scale(0.4) rotate(-18deg);
			opacity: 0;
		}
		45% {
			transform: scale(1.12) rotate(0deg);
			opacity: 1;
		}
		100% {
			transform: scale(1.25);
			opacity: 0.15;
		}
	}
	@keyframes spinCwFast {
		to {
			transform: rotate(388deg);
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

	/* ---------------- 6. TRAP ACTIVATE 3D HOLO FLIP ---------------- */
	.trap-holo-scene {
		--trap-pri: #d946ef;
		--trap-sec: #a855f7;
		--trap-glow: rgba(217, 70, 239, 0.72);
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
	}
	.trap-holo-scene.tier-rare {
		--trap-pri: #38bdf8;
		--trap-sec: #c084fc;
		--trap-glow: rgba(56, 189, 248, 0.8);
	}
	.trap-holo-scene.tier-ultra {
		--trap-pri: #fde047;
		--trap-sec: #ec4899;
		--trap-glow: rgba(250, 204, 21, 0.88);
		animation: trapUltraShake 0.42s ease-out 0.24s;
	}

	.trap-blackout-veil {
		position: absolute;
		inset: 0;
		background: radial-gradient(circle at 50% 50%, rgba(88, 28, 135, 0.28), rgba(6, 9, 22, 0.62));
	}
	.tier-ultra .trap-blackout-veil {
		background: radial-gradient(circle at 50% 50%, rgba(161, 98, 7, 0.34), rgba(3, 5, 14, 0.84));
	}

	.trap-hex-sigil {
		position: absolute;
		width: min(330px, 76vw);
		height: min(330px, 76vw);
		color: var(--trap-pri);
		filter: drop-shadow(0 0 18px var(--trap-glow));
		opacity: 0.86;
		animation: trapSigilSpin 3.6s linear infinite, trapSigilPop 0.55s cubic-bezier(0.16, 1, 0.3, 1);
	}

	.trap-shockwave {
		position: absolute;
		width: 220px;
		height: 220px;
		border-radius: 50%;
		border: 3.5px solid var(--trap-pri);
		box-shadow: 0 0 34px var(--trap-glow), inset 0 0 22px var(--trap-glow);
		animation: ringExpand 0.95s cubic-bezier(0.16, 1, 0.3, 1) 0.2s both;
	}
	.trap-shockwave.r2,
	.trap-shockwave.u2 {
		width: 280px;
		height: 280px;
		border-color: var(--trap-sec);
		animation-delay: 0.32s;
	}

	.trap-ultra-pillar {
		position: absolute;
		width: 210px;
		height: 100%;
		background: linear-gradient(
			90deg,
			transparent,
			rgba(253, 224, 71, 0.25) 20%,
			rgba(255, 255, 255, 0.82) 50%,
			rgba(236, 72, 153, 0.32) 80%,
			transparent
		);
		filter: blur(8px);
		animation: pillarBeam 1.25s ease-out forwards;
	}
	.trap-ultra-arcs {
		position: absolute;
		width: 320px;
		height: 320px;
		filter: drop-shadow(0 0 16px #fde047);
		animation: boltFlicker 0.35s steps(2, end) infinite;
	}
	.trap-prism-shard {
		position: absolute;
		font-size: 1.35rem;
		color: #bae6fd;
		text-shadow: 0 0 14px #38bdf8, 0 0 24px #e879f9;
		animation: sparkFly 0.88s cubic-bezier(0.16, 1, 0.3, 1) 0.22s both;
	}

	.trap-center-showcase {
		position: relative;
		z-index: 3;
		display: flex;
		align-items: center;
		gap: 1.05rem;
		max-width: min(610px, 94%);
		padding: 0.75rem 1.15rem;
		border-radius: 20px;
		background: linear-gradient(135deg, rgba(10, 14, 30, 0.92), rgba(24, 16, 48, 0.88));
		border: 2px solid var(--trap-pri);
		box-shadow:
			0 22px 54px rgba(0, 0, 0, 0.82),
			0 0 38px var(--trap-glow),
			inset 0 0 24px rgba(255, 255, 255, 0.08);
	}

	.trap-3d-card {
		position: relative;
		width: 104px;
		flex-shrink: 0;
	}
	.trap-flip-back {
		position: absolute;
		inset: 0;
		z-index: 2;
		border-radius: 8px;
		overflow: hidden;
		box-shadow: 0 0 22px var(--trap-glow);
		animation: trapBackSpinOut 0.24s ease-in forwards;
	}
	.trap-back-img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}
	.trap-flip-front {
		position: relative;
		width: 104px;
		border-radius: 8px;
		overflow: hidden;
		box-shadow: 0 14px 32px rgba(0, 0, 0, 0.72), 0 0 26px var(--trap-glow);
		animation: trapFrontSpinIn 0.52s cubic-bezier(0.18, 1, 0.3, 1) 0.22s both;
	}
	.trap-foil-glare {
		position: absolute;
		inset: -30%;
		background: linear-gradient(
			118deg,
			transparent 28%,
			rgba(56, 189, 248, 0.52) 44%,
			rgba(255, 255, 255, 0.92) 50%,
			rgba(244, 114, 182, 0.58) 56%,
			transparent 72%
		);
		mix-blend-mode: screen;
		animation: trapFoilSweep 0.9s ease-out 0.34s both;
	}

	.trap-holo-plate {
		display: flex;
		flex-direction: column;
		gap: 0.26rem;
		min-width: 0;
	}
	.trap-tier-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
	}
	.trap-tier-badge {
		padding: 0.14rem 0.55rem;
		border-radius: 999px;
		font-size: 0.66rem;
		font-weight: 900;
		letter-spacing: 0.06em;
		background: var(--trap-pri);
		color: #090d16;
		box-shadow: 0 0 14px var(--trap-glow);
	}
	.trap-trig-chip {
		font-size: 0.68rem;
		font-weight: 800;
		color: #e2e8f0;
		background: rgba(255, 255, 255, 0.1);
		padding: 0.12rem 0.48rem;
		border-radius: 999px;
	}
	.trap-holo-plate strong {
		font-size: 1.08rem;
		color: #ffffff;
		text-shadow: 0 0 14px var(--trap-glow);
	}
	.trap-holo-plate p {
		margin: 0;
		font-size: 0.77rem;
		line-height: 1.38;
		color: #e2e8f0;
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

	@keyframes trapBackSpinOut {
		0% {
			transform: perspective(650px) translateY(14px) scale(0.84) rotateY(0deg);
			opacity: 1;
		}
		95% {
			transform: perspective(650px) translateY(0) scale(0.96) rotateY(88deg);
			opacity: 1;
		}
		100% {
			transform: perspective(650px) rotateY(90deg);
			opacity: 0;
		}
	}
	@keyframes trapFrontSpinIn {
		0% {
			transform: perspective(650px) scale(0.96) rotateY(-88deg);
			opacity: 0;
		}
		12% {
			opacity: 1;
		}
		70% {
			transform: perspective(650px) scale(1.06) rotateY(8deg);
			opacity: 1;
		}
		100% {
			transform: perspective(650px) scale(1) rotateY(0deg);
			opacity: 1;
		}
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
	@keyframes trapSigilPop {
		from {
			transform: scale(0.35) rotate(-45deg);
			opacity: 0;
		}
		to {
			transform: scale(1) rotate(0deg);
			opacity: 0.86;
		}
	}
	@keyframes trapUltraShake {
		0%,
		100% {
			transform: translate(0, 0);
		}
		20% {
			transform: translate(-7px, 4px);
		}
		40% {
			transform: translate(7px, -5px);
		}
		60% {
			transform: translate(-5px, -3px);
		}
		80% {
			transform: translate(5px, 3px);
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

	@media (max-width: 640px) {
		.trap-center-showcase {
			flex-direction: column;
			text-align: center;
			padding: 0.65rem 0.85rem;
			gap: 0.55rem;
		}
		.trap-tier-row {
			justify-content: center;
		}
		.trap-3d-card {
			width: 86px;
		}
	}
</style>
