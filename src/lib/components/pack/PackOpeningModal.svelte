<script lang="ts">
	import { cardImageUrl } from '#lib/domain/card-image';
	import HoloCard from '../HoloCard.svelte';
	import {
		OFFICIAL_CARD_BACK_URL,
		computePackTearGeometry,
		getPackRevealVisual
	} from '#lib/domain/booster-pack-catalog';
	import type { OpenedPack, TcgCard } from '#lib/domain/types';

	interface Props {
		openedPack: OpenedPack;
		packImage: string;
		packName: string;
		packCredits: number;
		loadingNext?: boolean;
		onDrawAgain: (forceGod?: boolean) => void;
		onClose: () => void;
		onInspectCard: (card: TcgCard) => void;
	}

	let {
		openedPack,
		packImage,
		packName,
		packCredits,
		loadingNext = false,
		onDrawAgain,
		onClose,
		onInspectCard
	}: Props = $props();

	type OpeningStage = 'sealed' | 'dealing' | 'revealing' | 'summary';

	let stage = $state<OpeningStage>('sealed');
	let tearProgress = $state(0);
	let isDraggingTear = $state(false);
	let isStripFlying = $state(false);
	let tearSeed = $state(1337);

	let currentIndex = $state(0);
	let cardFlipped = $state(false);
	let cardExiting = $state<'left' | 'right' | null>(null);
	let flashColor = $state<'none' | 'white' | 'gold'>('none');
	let burstActive = $state(false);

	let packBoxEl = $state<HTMLDivElement | null>(null);
	let dragStartX = 0;
	let dragMovedPx = 0;
	let activePackId = '';

	let cardSwipeStartX = 0;
	let cardSwipeStartY = 0;
	let cardSwipeDeltaX = $state(0);
	let isSwipingCard = $state(false);

	// 새 부스터 팩(한 팩 더 뜯기) 진입 시 스테이지 초기화
	$effect(() => {
		const nextId = openedPack.packId;
		if (nextId !== activePackId) {
			activePackId = nextId;
			stage = 'sealed';
			tearProgress = 0;
			isDraggingTear = false;
			isStripFlying = false;
			tearSeed = Math.floor(Math.random() * 900000) + 100000;
			currentIndex = 0;
			cardFlipped = false;
			cardExiting = null;
			flashColor = 'none';
			burstActive = false;
			cardSwipeDeltaX = 0;
		}
	});

	// 모달 오픈 중 바디 스크롤 잠금
	$effect(() => {
		const prevOverflow = document.body.style.overflow;
		document.body.style.overflow = 'hidden';
		return () => {
			document.body.style.overflow = prevOverflow;
		};
	});

	// 모달 진입 시 개봉 카드 고해상도 이미지 백그라운드 프리로드
	$effect(() => {
		const pulls = openedPack.pulls;
		if (typeof window === 'undefined') return;
		for (const p of pulls) {
			const targetSrc = cardImageUrl(p.card.images.large || p.card.images.small);
			if (targetSrc) {
				const img = new window.Image();
				img.src = targetSrc;
			}
		}
	});

	const tearGeo = $derived(computePackTearGeometry(tearSeed, tearProgress));
	const totalCards = $derived(openedPack.pulls.length);
	const currentPull = $derived(openedPack.pulls[currentIndex] ?? null);
	const remainingStackCount = $derived(Math.max(0, totalCards - currentIndex - 1));
	const isFinalCard = $derived(currentIndex === totalCards - 1);
	const currentVisual = $derived(
		currentPull ? getPackRevealVisual(currentPull.card) : null
	);

	function completePackTear() {
		if (isStripFlying || stage !== 'sealed') return;
		isDraggingTear = false;
		tearProgress = 1;
		isStripFlying = true;
		flashColor = openedPack.isGodPack ? 'gold' : 'white';
		setTimeout(() => {
			flashColor = 'none';
		}, 380);
		setTimeout(() => {
			if (stage === 'sealed') {
				stage = 'dealing';
				setTimeout(() => {
					if (stage === 'dealing') {
						stage = 'revealing';
					}
				}, 560);
			}
		}, 420);
	}

	function animateAutoSlash(fromProgress = tearProgress) {
		if (isStripFlying || stage !== 'sealed') return;
		const start = performance.now();
		const duration = 260;
		const tick = (now: number) => {
			if (isStripFlying || stage !== 'sealed') return;
			const t = Math.min(1, (now - start) / duration);
			const eased = 1 - Math.pow(1 - t, 3);
			tearProgress = fromProgress + (1 - fromProgress) * eased;
			if (t < 1) {
				requestAnimationFrame(tick);
			} else {
				completePackTear();
			}
		};
		requestAnimationFrame(tick);
	}

	function handleTearPointerDown(e: PointerEvent) {
		if (isStripFlying || stage !== 'sealed') return;
		isDraggingTear = true;
		dragStartX = e.clientX;
		dragMovedPx = 0;
		(e.currentTarget as HTMLElement)?.setPointerCapture?.(e.pointerId);

		if (packBoxEl) {
			const rect = packBoxEl.getBoundingClientRect();
			const relX = (e.clientX - rect.left) / Math.max(rect.width, 1);
			if (relX > 0 && relX < 0.28 && tearProgress < relX) {
				tearProgress = Math.max(0.04, relX * 0.5);
			}
		}
	}

	function handleTearPointerMove(e: PointerEvent) {
		if (!isDraggingTear || isStripFlying || stage !== 'sealed' || !packBoxEl) return;
		const rect = packBoxEl.getBoundingClientRect();
		dragMovedPx = Math.max(dragMovedPx, Math.abs(e.clientX - dragStartX));

		const rawProgress = (e.clientX - rect.left) / Math.max(rect.width, 1);
		if (rawProgress > tearProgress) {
			tearProgress = Math.min(1, Math.max(0, rawProgress));
		}

		// 공식 사이트와 동일하게 60% 이상 절취선을 그으면 자동으로 끝까지 찢어짐
		if (tearProgress >= 0.6) {
			completePackTear();
		}
	}

	function handleTearPointerUp() {
		if (!isDraggingTear || isStripFlying || stage !== 'sealed') return;
		isDraggingTear = false;

		if (tearProgress >= 0.55) {
			completePackTear();
		} else if (dragMovedPx < 10) {
			// 짧은 클릭/탭 시에도 절취선 자동 슬래시 연출 실행
			animateAutoSlash(tearProgress);
		} else {
			// 절반 미만으로 살짝 그었다 떼면 부드럽게 복귀
			tearProgress = 0;
		}
	}

	function flipCurrentCard() {
		if (!currentPull || cardFlipped || cardExiting) return;
		cardFlipped = true;
		currentPull.revealed = true;

		if (currentVisual) {
			if (currentVisual.screenFlash !== 'none') {
				flashColor = currentVisual.screenFlash;
				setTimeout(() => {
					flashColor = 'none';
				}, currentVisual.tier === 'crown' ? 680 : 380);
			}
			if (currentVisual.tier !== 'matte') {
				burstActive = true;
				setTimeout(() => {
					burstActive = false;
				}, 900);
			}
		}
	}

	function advanceToNextCard(direction: 'left' | 'right' = 'right') {
		if (cardExiting) return;
		if (!cardFlipped) {
			flipCurrentCard();
			return;
		}
		cardExiting = direction;
		cardSwipeDeltaX = 0;
		setTimeout(() => {
			const nextIdx = currentIndex + 1;
			if (nextIdx >= totalCards) {
				openedPack.pulls.forEach((p) => {
					p.revealed = true;
				});
				stage = 'summary';
			} else {
				currentIndex = nextIdx;
				cardFlipped = false;
			}
			cardExiting = null;
			burstActive = false;
		}, 250);
	}

	function skipToSummary() {
		openedPack.pulls.forEach((p) => {
			p.revealed = true;
		});
		stage = 'summary';
	}

	// 뒷면: 탭하거나 밀어서 뒤집기
	// 앞면: 문지르면 HoloCard가 기울며 홀로그램이 움직이고, 짧게 톡 눌러야만 다음 카드로 넘어감
	const TAP_MAX_MOVE_PX = 10;
	const TAP_MAX_MS = 280;
	let cardPressStartedAt = 0;
	let cardPressMaxMove = 0;

	function handleCardStackPointerDown(e: PointerEvent) {
		if (cardExiting) return;
		isSwipingCard = true;
		cardSwipeStartX = e.clientX;
		cardSwipeStartY = e.clientY;
		cardSwipeDeltaX = 0;
		cardPressStartedAt = performance.now();
		cardPressMaxMove = 0;
	}

	function handleCardStackPointerMove(e: PointerEvent) {
		if (!isSwipingCard || cardExiting) return;
		const dx = e.clientX - cardSwipeStartX;
		const dy = e.clientY - cardSwipeStartY;
		cardPressMaxMove = Math.max(cardPressMaxMove, Math.hypot(dx, dy));
		if (!cardFlipped && Math.abs(dx) > Math.abs(dy)) {
			cardSwipeDeltaX = Math.max(-140, Math.min(140, dx));
		}
	}

	function handleCardStackPointerUp(e: PointerEvent) {
		if (!isSwipingCard) return;
		isSwipingCard = false;
		cardSwipeDeltaX = 0;
		const isTap = cardPressMaxMove < TAP_MAX_MOVE_PX;
		if (!cardFlipped) {
			if (isTap || Math.abs(e.clientX - cardSwipeStartX) >= 48) flipCurrentCard();
			return;
		}
		if (isTap && performance.now() - cardPressStartedAt < TAP_MAX_MS) advanceToNextCard('right');
	}

	function handleCardStackPointerCancel() {
		isSwipingCard = false;
		cardSwipeDeltaX = 0;
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			if (stage !== 'summary') {
				skipToSummary();
			} else {
				onClose();
			}
		} else if (e.key === ' ' || e.key === 'ArrowRight' || e.key === 'Enter') {
			if (stage === 'sealed') {
				e.preventDefault();
				animateAutoSlash(tearProgress);
			} else if (stage === 'revealing') {
				e.preventDefault();
				if (!cardFlipped) flipCurrentCard();
				else advanceToNextCard('right');
			}
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="pack-modal-backdrop" role="dialog" aria-modal="true" aria-label="{packName} 부스터 팩 개봉">
	<!-- 배경 비네트 & 진행도 집중 조명 -->
	<div
		class="vignette-bg"
		style:opacity={stage === 'revealing' ? 0.45 + (currentIndex / Math.max(totalCards - 1, 1)) * 0.4 : 0.5}
	></div>

	{#if openedPack.isGodPack && stage !== 'sealed'}
		<div class="god-pack-ambient" aria-hidden="true"></div>
	{/if}

	<!-- 고등급 카드 등장 시 화면 플래시 -->
	{#if flashColor !== 'none'}
		<div class="screen-flash flash-{flashColor}" aria-hidden="true"></div>
	{/if}

	<!-- 상단 상태 표시줄 -->
	<header class="modal-topbar">
		{#if stage === 'sealed'}
			<p class="topbar-sub">{packName}</p>
		{:else if stage === 'dealing'}
			<p class="topbar-sub">부스터 팩에서 카드를 꺼내는 중...</p>
		{:else if stage === 'revealing' && currentPull}
			{#if isFinalCard}
				<p class="final-card-banner">★ 마지막 하이라이트 카드! ★</p>
			{:else}
				<p class="card-progress-text">
					카드 <strong>{currentIndex + 1}</strong> / {totalCards}
					{#if currentPull.slotKind === 'hit' || currentPull.slotKind === 'god-hit'}
						<span class="mini-hit-tag">★ HIT</span>
					{:else if currentPull.slotKind === 'reverse-holo'}
						<span class="mini-rev-tag">✦ HOLO</span>
					{/if}
				</p>
			{/if}
		{:else if stage === 'summary'}
			<div class="summary-header-pill">
				<img src={packImage} alt={packName} class="summary-pack-thumb" />
				<div>
					<h2>
						{packName} 개봉 결과
						{#if openedPack.isGodPack}
							<span class="god-pack-pill">🌈 레어 갓팩!</span>
						{/if}
					</h2>
					<p>카드를 클릭하면 3D 홀로그램 쇼케이스와 상세 기술을 확인할 수 있습니다.</p>
				</div>
			</div>
		{/if}
	</header>

	<!-- 메인 연출 스테이지 -->
	<main class="stage-viewport" class:is-summary={stage === 'summary'}>
		{#if stage === 'sealed'}
			<!-- STAGE 1: 공식 지그재그 절취선 가로 드래그 뜯기 -->
			<div class="tear-stage-wrap">
				<div
					bind:this={packBoxEl}
					class="sealed-pack-box"
					class:is-dragging={isDraggingTear}
					class:is-torn={isStripFlying}
					onpointerdown={handleTearPointerDown}
					onpointermove={handleTearPointerMove}
					onpointerup={handleTearPointerUp}
					onpointercancel={handleTearPointerUp}
					role="button"
					tabindex="0"
					aria-label="옆으로 드래그하거나 클릭하여 부스터 팩 뜯기"
				>
					<!-- 절취선 틈새 내부 발광 코어 -->
					<div
						class="pack-inner-core-glow"
						style:opacity={Math.min(1, tearProgress * 1.35)}
						class:god-core={openedPack.isGodPack}
					></div>

					<!-- 하단 부스터 팩 본체 (절취선 아래 폴리곤) -->
					<div
						class="pack-layer pack-body-layer"
						style:clip-path={tearGeo.bodyClipPath}
					>
						<img src={packImage} alt={packName} draggable="false" />
						<div class="pack-foil-glint"></div>
					</div>

					<!-- 상단 찢어지는 은박 조각 (절취선 위 폴리곤) -->
					<div
						class="pack-layer pack-strip-layer"
						class:fly-away={isStripFlying}
						style:clip-path={tearGeo.stripClipPath}
						style:transform-origin={isStripFlying
							? '85% 12%'
							: `${tearGeo.cutXPercent.toFixed(1)}% ${tearGeo.cutYPercent.toFixed(1)}%`}
						style:transform={isStripFlying
							? 'translate(34px, -78px) rotate(19deg) scale(0.96)'
							: tearProgress > 0
								? `translateY(-${tearProgress * 4}px) rotate(${tearProgress * 8.5}deg)`
								: 'none'}
					>
						<img src={packImage} alt="" aria-hidden="true" draggable="false" />
						<div class="strip-metallic-edge"></div>
					</div>

					<!-- 아직 안 뜯긴 오른쪽 상단 영역 원본 유지용 (진행 중일 때 자연스러운 미절단 상단 표시) -->
					{#if !isStripFlying}
						<svg
							class="tear-seam-overlay"
							viewBox="0 0 100 100"
							preserveAspectRatio="none"
							aria-hidden="true"
						>
							<!-- 가이드 절취선 점선 -->
							<polyline
								points={tearGeo.seamPolyline}
								fill="none"
								stroke="rgba(255, 255, 255, 0.62)"
								stroke-width="0.55"
								stroke-dasharray="2.2 1.8"
							/>
							{#if tearProgress > 0.01}
								<!-- 이미 그어진 빛나는 절단 궤적 -->
								<line
									x1="0"
									y1="12"
									x2={tearGeo.cutXPercent}
									y2={tearGeo.cutYPercent}
									stroke="#fef08a"
									stroke-width="1.15"
								/>
							{/if}
						</svg>

						<!-- 드래그 전 왕복 가이드 포인터 or 드래그 중 슬래시 스파크 -->
						{#if tearProgress <= 0.02}
							<div class="tear-guide-track" aria-hidden="true">
								<span class="scissors-badge">✂</span>
								<span class="guide-sweep-dot"></span>
							</div>
						{:else}
							<div
								class="slash-spark"
								style:left="{tearGeo.cutXPercent}%"
								style:top="{tearGeo.cutYPercent}%"
								aria-hidden="true"
							></div>
						{/if}
					{/if}
				</div>

				<p class="tear-instruction">
					<span class="swipe-arrow">➔</span>
					상단 절취선을 <strong>옆으로 그어</strong> 팩을 뜯으세요 <span class="sub-tap">(클릭 시 즉시 절단)</span>
				</p>
			</div>
		{:else if stage === 'dealing'}
			<!-- STAGE 2: 공식 카드 뒷면 묶음 스태킹 딜링 -->
			<div class="dealing-stage-wrap" aria-label="카드 배분 중">
				{#each openedPack.pulls.slice(0, 6) as pull, idx (pull.instanceId)}
					<div
						class="dealing-card"
						style:--deal-idx={idx}
						style:--deal-rot="{(idx - 2.5) * 2.2}deg"
					>
						<img src={OFFICIAL_CARD_BACK_URL} alt="포켓몬 카드 뒷면" draggable="false" />
					</div>
				{/each}
			</div>
		{:else if stage === 'revealing' && currentPull && currentVisual}
			<!-- STAGE 3: 1장씩 3D 플립 & 스와이프 공개 -->
			<div class="reveal-single-wrap">
				<!-- 뒤에 대기 중인 카드 스택 (공식 뒷면) -->
				{#if remainingStackCount > 0}
					<div class="stack-underlay stack-underlay-2" aria-hidden="true">
						<img src={OFFICIAL_CARD_BACK_URL} alt="" draggable="false" />
					</div>
				{/if}
				{#if remainingStackCount > 1}
					<div class="stack-underlay stack-underlay-3" aria-hidden="true">
						<img src={OFFICIAL_CARD_BACK_URL} alt="" draggable="false" />
					</div>
				{/if}

				<!-- 고등급 회전 광선 & 파티클 폭발 -->
				{#if cardFlipped && currentVisual.tier !== 'matte'}
					<div
						class="reveal-god-rays tier-{currentVisual.tier}"
						style:--ray-color={currentVisual.rayColor}
						aria-hidden="true"
					></div>
				{/if}

				{#if burstActive && currentVisual.particleColors.length > 0}
					<div class="sparkle-burst" aria-hidden="true">
						{#each Array.from({ length: 14 }) as _, pIdx (pIdx)}
							<span
								class="sparkle-dot"
								style:--angle="{(360 / 14) * pIdx}deg"
								style:--dist="{135 + (pIdx % 3) * 36}px"
								style:--p-color={currentVisual.particleColors[pIdx % currentVisual.particleColors.length]}
							></span>
						{/each}
					</div>
				{/if}

				<!-- 현재 맨 위 카드 (HoloCard 내장 물리 스프링 3D 플립 + 스와이프 지원) -->
				{#key currentPull.instanceId}
					<!-- svelte-ignore a11y_no_static_element_interactions -->
					<div
						class="active-card-stage"
						class:exit-left={cardExiting === 'left'}
						class:exit-right={cardExiting === 'right'}
						style:box-shadow={!cardFlipped ? currentVisual.rimShadow : undefined}
						style:transform={!cardExiting && cardSwipeDeltaX !== 0
							? `translateX(${cardSwipeDeltaX}px) rotate(${cardSwipeDeltaX * 0.06}deg)`
							: undefined}
						onpointerdown={handleCardStackPointerDown}
						onpointermove={handleCardStackPointerMove}
						onpointerup={handleCardStackPointerUp}
						onpointercancel={handleCardStackPointerCancel}
						oncontextmenu={(e) => e.preventDefault()}
					>
						<HoloCard
							card={currentPull.card}
							lod="showcase"
							faceDown={!cardFlipped}
							idleShimmer={false}
							eagerImage={true}
							backImage={OFFICIAL_CARD_BACK_URL}
						/>
					</div>
				{/key}

				<!-- 카드 하단 메타 & 조작 가이드 -->
				<div class="reveal-card-caption">
					{#if !cardFlipped}
						<button type="button" class="tap-action-pill" onclick={flipCurrentCard}>
							👆 카드를 탭하거나 옆으로 밀어 뒤집기
						</button>
					{:else}
						<div class="revealed-meta-bar">
							<p class="holo-hint">✨ 문지르면 홀로그램, 톡 누르면 다음 카드</p>
							<div class="revealed-badges">
								{#if currentPull.isNew}
									<span class="badge-new">NEW 첫 획득</span>
								{/if}
								<span class="badge-tier tier-{currentVisual.tier}">
									{currentPull.card.rarity} · {currentPull.card.holo.shaderLabel}
								</span>
							</div>
							<div class="revealed-card-actions">
								<button
									type="button"
									class="btn-inspect-mini"
									onclick={() => onInspectCard(currentPull.card)}
								>
									🔍 상세 보기
								</button>
								<button
									type="button"
									class="btn-next-card"
									onclick={() => advanceToNextCard('right')}
								>
									{isFinalCard ? '개봉 결과 전체 보기 ➔' : '다음 카드 넘기기 ➔'}
								</button>
							</div>
						</div>
					{/if}
				</div>
			</div>
		{:else if stage === 'summary'}
			<!-- STAGE 4: 전체 개봉 결과 그리드 요약 -->
			<div class="summary-stage-wrap">
				<div class="summary-cards-grid">
					{#each openedPack.pulls as pull (pull.instanceId)}
						{@const vis = getPackRevealVisual(pull.card)}
						<div class="summary-card-cell">
							<div class="summary-cell-top">
								<span class="slot-chip kind-{pull.slotKind}">
									{#if pull.slotKind === 'hit' || pull.slotKind === 'god-hit'}
										★ HIT
									{:else if pull.slotKind === 'reverse-holo'}
										✦ HOLO
									{:else if pull.slotKind === 'energy'}
										⚡ ENERGY
									{:else}
										#{pull.slotIndex + 1}
									{/if}
								</span>
								{#if pull.isNew}
									<span class="badge-new">NEW</span>
								{/if}
							</div>

							<div class="summary-holo-wrap tier-ring-{vis.tier}">
								<HoloCard
									card={pull.card}
									lod="hand"
									listItem
									eagerImage={true}
									onclick={(c) => onInspectCard(c)}
								/>
							</div>

							<div class="summary-cell-foot">
								<strong>{pull.card.name}</strong>
								<span>{pull.card.rarity} · {pull.card.holo.shaderLabel}</span>
							</div>
						</div>
					{/each}
				</div>

				<div class="summary-bottom-actions">
					<button
						type="button"
						class="btn-draw-again"
						disabled={loadingNext}
						onclick={() => onDrawAgain(false)}
					>
						{loadingNext ? '새 팩 준비 중...' : `⚡ 같은 팩 한 팩 더 뜯기 (티켓: ${packCredits})`}
					</button>
					<button
						type="button"
						class="btn-god-again"
						disabled={loadingNext}
						onclick={() => onDrawAgain(true)}
					>
						✨ 갓팩(God Pack) 체험 개봉
					</button>
					<button type="button" class="btn-back-to-packs" onclick={onClose}>
						모든 부스터 팩 선택으로
					</button>
				</div>
			</div>
		{/if}
	</main>

	<!-- 공식 사이트 스타일 하단 스킵 / 나가기 컨트롤 바 (개봉 진행 중일 때만 표시) -->
	{#if stage !== 'summary'}
		<footer class="modal-bottom-controls">
			<button type="button" class="btn-skip-pill" onclick={skipToSummary}>
				건너뛰기
			</button>
			<button type="button" class="btn-exit-pill" onclick={onClose}>
				나가기
			</button>
		</footer>
	{/if}
</div>

<style>
	.pack-modal-backdrop {
		position: fixed;
		inset: 0;
		z-index: 300;
		display: flex;
		flex-direction: column;
		background: radial-gradient(circle at 50% 36%, #101b33 0%, #05070d 72%);
		color: #f8fafc;
		user-select: none;
		overflow: hidden;
	}

	.vignette-bg {
		pointer-events: none;
		position: absolute;
		inset: 0;
		background: radial-gradient(ellipse at center, transparent 28%, rgba(0, 0, 0, 0.82) 100%);
		transition: opacity 0.5s ease;
	}

	.god-pack-ambient {
		pointer-events: none;
		position: absolute;
		inset: -20%;
		background: conic-gradient(
			from 0deg,
			rgba(251, 191, 36, 0.12),
			rgba(232, 121, 249, 0.14),
			rgba(56, 189, 248, 0.14),
			rgba(251, 191, 36, 0.12)
		);
		filter: blur(60px);
		animation: spinSlow 14s linear infinite;
	}

	.screen-flash {
		pointer-events: none;
		position: absolute;
		inset: 0;
		z-index: 60;
		animation: flashFade 0.55s ease-out forwards;
	}
	.flash-white {
		background: rgba(255, 255, 255, 0.55);
	}
	.flash-gold {
		background: radial-gradient(circle, rgba(254, 240, 138, 0.85) 0%, rgba(245, 158, 11, 0.45) 100%);
	}

	@keyframes flashFade {
		from {
			opacity: 1;
		}
		to {
			opacity: 0;
		}
	}

	.modal-topbar {
		position: relative;
		z-index: 15;
		display: flex;
		justify-content: center;
		align-items: center;
		min-height: 64px;
		padding: 0.85rem 1rem 0.35rem;
		text-align: center;
	}

	.topbar-sub {
		margin: 0;
		font-size: 0.92rem;
		font-weight: 700;
		letter-spacing: 0.06em;
		color: #cbd5e1;
	}

	.card-progress-text {
		margin: 0;
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.86rem;
		letter-spacing: 0.12em;
		color: #94a3b8;
	}
	.card-progress-text strong {
		color: #f8fafc;
		font-size: 1rem;
	}

	.mini-hit-tag,
	.mini-rev-tag {
		font-size: 0.7rem;
		font-weight: 800;
		padding: 0.12rem 0.45rem;
		border-radius: 999px;
	}
	.mini-hit-tag {
		background: rgba(250, 204, 21, 0.2);
		color: #fde047;
		border: 1px solid rgba(250, 204, 21, 0.45);
	}
	.mini-rev-tag {
		background: rgba(56, 189, 248, 0.2);
		color: #7dd3fc;
		border: 1px solid rgba(56, 189, 248, 0.45);
	}

	.final-card-banner {
		margin: 0;
		font-size: 0.96rem;
		font-weight: 800;
		letter-spacing: 0.18em;
		color: #fde68a;
		text-shadow: 0 0 16px rgba(251, 191, 36, 0.65);
		animation: pulseBanner 1.2s ease-in-out infinite;
	}

	@keyframes pulseBanner {
		0%,
		100% {
			opacity: 0.7;
			transform: scale(0.98);
		}
		50% {
			opacity: 1;
			transform: scale(1.04);
		}
	}

	.summary-header-pill {
		display: flex;
		align-items: center;
		gap: 0.9rem;
		background: rgba(15, 23, 42, 0.82);
		border: 1px solid rgba(148, 163, 184, 0.25);
		padding: 0.55rem 1.1rem;
		border-radius: 16px;
		text-align: left;
	}
	.summary-pack-thumb {
		width: 38px;
		height: 60px;
		object-fit: contain;
		filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.6));
	}
	.summary-header-pill h2 {
		margin: 0;
		font-size: 1.08rem;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
	.summary-header-pill p {
		margin: 0.18rem 0 0;
		font-size: 0.78rem;
		color: #94a3b8;
	}
	.god-pack-pill {
		font-size: 0.72rem;
		padding: 0.18rem 0.55rem;
		border-radius: 999px;
		background: linear-gradient(135deg, #f43f5e, #f59e0b, #8b5cf6);
		color: #fff;
	}

	.stage-viewport {
		position: relative;
		z-index: 12;
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0.5rem 1rem 5.5rem;
		overflow: hidden;
	}
	.stage-viewport.is-summary {
		align-items: flex-start;
		overflow-y: auto;
		padding-bottom: 2.5rem;
	}

	/* STAGE 1: TEAR */
	.tear-stage-wrap {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1.35rem;
	}

	.sealed-pack-box {
		position: relative;
		width: min(236px, 60vw, calc((100dvh - 250px) * 0.52));
		aspect-ratio: 52 / 100;
		cursor: ew-resize;
		touch-action: none;
		animation: packFloat 3.4s ease-in-out infinite;
		filter: drop-shadow(0 28px 46px rgba(0, 0, 0, 0.78));
	}
	.sealed-pack-box.is-dragging {
		animation: none;
		transform: scale(1.02);
	}
	.sealed-pack-box.is-torn {
		animation: packOpenZoom 0.42s ease-out forwards;
	}

	@keyframes packFloat {
		0%,
		100% {
			transform: translateY(0px) rotate(-0.6deg);
		}
		50% {
			transform: translateY(-8px) rotate(0.6deg);
		}
	}

	@keyframes packOpenZoom {
		0% {
			transform: scale(1.02);
			opacity: 1;
		}
		100% {
			transform: scale(1.1) translateY(18px);
			opacity: 0.15;
		}
	}

	.pack-inner-core-glow {
		position: absolute;
		left: 8%;
		right: 8%;
		top: 7%;
		height: 14%;
		background: radial-gradient(
			ellipse at center,
			#ffffff 0%,
			#fde047 38%,
			rgba(56, 189, 248, 0.65) 72%,
			transparent 100%
		);
		filter: blur(8px);
		z-index: 1;
		pointer-events: none;
	}
	.pack-inner-core-glow.god-core {
		background: radial-gradient(
			ellipse at center,
			#ffffff 0%,
			#f472b6 35%,
			#facc15 68%,
			transparent 100%
		);
	}

	.pack-layer {
		position: absolute;
		inset: 0;
		z-index: 2;
		overflow: hidden;
		border-radius: 10px;
	}
	.pack-layer img {
		width: 100%;
		height: 100%;
		object-fit: contain;
		display: block;
		pointer-events: none;
	}

	.pack-foil-glint {
		position: absolute;
		inset: -30%;
		background: linear-gradient(
			118deg,
			transparent 36%,
			rgba(255, 255, 255, 0.22) 48%,
			rgba(125, 211, 252, 0.18) 52%,
			transparent 64%
		);
		animation: glintSweep 4.2s ease-in-out infinite;
		pointer-events: none;
		mix-blend-mode: screen;
	}

	@keyframes glintSweep {
		0%,
		100% {
			transform: translateX(-38%);
		}
		50% {
			transform: translateX(38%);
		}
	}

	.pack-strip-layer {
		z-index: 4;
		transform-origin: right top;
		transition:
			transform 0.36s cubic-bezier(0.22, 1, 0.36, 1),
			opacity 0.36s ease;
	}
	.pack-strip-layer.fly-away {
		opacity: 0;
	}

	.tear-seam-overlay {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		z-index: 5;
		pointer-events: none;
	}

	.tear-guide-track {
		position: absolute;
		left: 4%;
		right: 4%;
		top: 12%;
		transform: translateY(-50%);
		height: 24px;
		z-index: 6;
		pointer-events: none;
		display: flex;
		align-items: center;
	}
	.scissors-badge {
		font-size: 0.95rem;
		color: #fde047;
		filter: drop-shadow(0 0 6px rgba(250, 204, 21, 0.9));
	}
	.guide-sweep-dot {
		position: absolute;
		left: 8%;
		width: 14px;
		height: 14px;
		border-radius: 50%;
		background: radial-gradient(circle, #ffffff 20%, #38bdf8 70%, transparent 100%);
		box-shadow:
			0 0 12px #38bdf8,
			0 0 22px #fde047;
		animation: sweepRight 1.9s ease-in-out infinite;
	}

	@keyframes sweepRight {
		0% {
			left: 6%;
			opacity: 0.25;
		}
		20% {
			opacity: 1;
		}
		80% {
			opacity: 0.95;
		}
		100% {
			left: 90%;
			opacity: 0;
		}
	}

	.slash-spark {
		position: absolute;
		width: 24px;
		height: 24px;
		transform: translate(-50%, -50%);
		border-radius: 50%;
		background: radial-gradient(circle, #ffffff 0%, #fef08a 45%, #38bdf8 75%, transparent 100%);
		box-shadow:
			0 0 18px 6px rgba(254, 240, 138, 0.9),
			0 0 34px 12px rgba(56, 189, 248, 0.75);
		z-index: 7;
		pointer-events: none;
	}

	.tear-instruction {
		margin: 0;
		font-size: 0.9rem;
		color: #e2e8f0;
		background: rgba(15, 23, 42, 0.76);
		border: 1px solid rgba(125, 211, 252, 0.3);
		padding: 0.55rem 1.1rem;
		border-radius: 999px;
		display: flex;
		align-items: center;
		gap: 0.4rem;
		flex-wrap: wrap;
		justify-content: center;
	}
	.tear-instruction strong {
		color: #fde047;
	}
	.swipe-arrow {
		color: #38bdf8;
		font-weight: 900;
	}
	.sub-tap {
		font-size: 0.78rem;
		color: #94a3b8;
	}

	/* STAGE 2: DEALING */
	.dealing-stage-wrap {
		position: relative;
		width: min(265px, 66vw, calc((100dvh - 260px) * 0.716));
		aspect-ratio: 0.716;
	}
	.dealing-card {
		position: absolute;
		inset: 0;
		border-radius: 14px;
		overflow: hidden;
		box-shadow: 0 16px 32px rgba(0, 0, 0, 0.65);
		animation: dealDrop 0.44s cubic-bezier(0.22, 1, 0.36, 1) backwards;
		animation-delay: calc(var(--deal-idx) * 48ms);
		transform: rotate(var(--deal-rot));
	}
	.dealing-card img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	@keyframes dealDrop {
		from {
			opacity: 0;
			transform: translateY(-220px) scale(0.88) rotate(-8deg);
		}
		to {
			opacity: 1;
			transform: translateY(0) scale(1) rotate(var(--deal-rot));
		}
	}

	/* STAGE 3: REVEALING */
	.reveal-single-wrap {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1.15rem;
	}

	.stack-underlay {
		position: absolute;
		top: 0;
		width: min(275px, 68vw, calc((100dvh - 265px) * 0.716));
		aspect-ratio: 0.716;
		border-radius: 14px;
		overflow: hidden;
		pointer-events: none;
		box-shadow: 0 14px 28px rgba(0, 0, 0, 0.6);
	}
	.stack-underlay img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.stack-underlay-2 {
		transform: translate(7px, 8px) scale(0.965) rotate(1.6deg);
		opacity: 0.62;
	}
	.stack-underlay-3 {
		transform: translate(-7px, 14px) scale(0.93) rotate(-1.8deg);
		opacity: 0.36;
	}

	.reveal-god-rays {
		position: absolute;
		top: 42%;
		left: 50%;
		width: 440px;
		height: 440px;
		margin-left: -220px;
		margin-top: -220px;
		border-radius: 50%;
		background: repeating-conic-gradient(
			from 0deg,
			var(--ray-color) 0deg 12deg,
			transparent 12deg 28deg
		);
		filter: blur(10px);
		pointer-events: none;
		animation: spinSlow 11s linear infinite;
		z-index: 0;
	}

	@keyframes spinSlow {
		from {
			transform: rotate(0deg);
		}
		to {
			transform: rotate(360deg);
		}
	}

	.sparkle-burst {
		position: absolute;
		top: 42%;
		left: 50%;
		width: 0;
		height: 0;
		pointer-events: none;
		z-index: 8;
	}
	.sparkle-dot {
		position: absolute;
		width: 9px;
		height: 9px;
		border-radius: 50%;
		background: var(--p-color);
		box-shadow: 0 0 12px var(--p-color);
		animation: burstOut 0.85s cubic-bezier(0.16, 1, 0.3, 1) forwards;
	}

	@keyframes burstOut {
		0% {
			opacity: 1;
			transform: rotate(var(--angle)) translateY(0) scale(1.2);
		}
		100% {
			opacity: 0;
			transform: rotate(var(--angle)) translateY(calc(var(--dist) * -1)) scale(0.2);
		}
	}

	.active-card-stage {
		position: relative;
		z-index: 4;
		width: min(275px, 68vw, calc((100dvh - 265px) * 0.716));
		aspect-ratio: 0.716;
		border-radius: 14px;
		cursor: pointer;
		/* 손가락 움직임을 스크롤이 가로채지 않고 홀로그램에 그대로 전달 */
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		transition:
			transform 0.24s ease,
			opacity 0.24s ease,
			box-shadow 0.3s ease;
	}
	.active-card-stage.exit-right {
		transform: translateX(155px) rotate(12deg) scale(0.94);
		opacity: 0;
	}
	.active-card-stage.exit-left {
		transform: translateX(-155px) rotate(-12deg) scale(0.94);
		opacity: 0;
	}

	.holo-hint {
		margin: 0 0 0.5rem;
		font-size: 0.85rem;
		color: #cbd5e1;
		text-align: center;
	}

	.reveal-card-caption {
		position: relative;
		z-index: 6;
		min-height: 68px;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.tap-action-pill {
		background: rgba(15, 23, 42, 0.85);
		border: 1px solid rgba(148, 163, 184, 0.35);
		color: #e2e8f0;
		padding: 0.6rem 1.2rem;
		border-radius: 999px;
		font-size: 0.86rem;
		font-weight: 700;
		cursor: pointer;
	}
	.tap-action-pill:hover {
		border-color: #38bdf8;
		color: #fff;
	}

	.revealed-meta-bar {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.55rem;
	}
	.revealed-badges {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		flex-wrap: wrap;
		justify-content: center;
	}
	.badge-new {
		font-size: 0.7rem;
		font-weight: 800;
		padding: 0.14rem 0.5rem;
		border-radius: 999px;
		background: rgba(16, 185, 129, 0.22);
		border: 1px solid rgba(16, 185, 129, 0.55);
		color: #6ee7b7;
	}
	.badge-tier {
		font-size: 0.75rem;
		font-weight: 700;
		padding: 0.16rem 0.65rem;
		border-radius: 999px;
		background: rgba(30, 41, 59, 0.88);
		border: 1px solid rgba(148, 163, 184, 0.35);
		color: #e2e8f0;
	}
	.badge-tier.tier-crown {
		border-color: #fbbf24;
		color: #fde68a;
	}
	.badge-tier.tier-shiny {
		border-color: #e879f9;
		color: #f5d0fe;
	}
	.badge-tier.tier-holo {
		border-color: #38bdf8;
		color: #bae6fd;
	}

	.revealed-card-actions {
		display: flex;
		gap: 0.55rem;
	}
	.btn-inspect-mini,
	.btn-next-card {
		padding: 0.5rem 0.95rem;
		border-radius: 999px;
		font-size: 0.82rem;
		font-weight: 700;
		cursor: pointer;
	}
	.btn-inspect-mini {
		background: rgba(30, 41, 59, 0.9);
		border: 1px solid rgba(148, 163, 184, 0.4);
		color: #f1f5f9;
	}
	.btn-next-card {
		background: linear-gradient(135deg, #38bdf8, #6366f1);
		border: none;
		color: #fff;
		box-shadow: 0 6px 18px rgba(56, 189, 248, 0.35);
	}

	/* STAGE 4: SUMMARY */
	.summary-stage-wrap {
		width: min(1160px, 100%);
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
		padding-top: 0.35rem;
	}

	.summary-cards-grid {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: 1rem;
	}

	.summary-card-cell {
		display: flex;
		flex-direction: column;
		gap: 0.42rem;
	}
	.summary-cell-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		min-height: 22px;
	}
	.slot-chip {
		font-size: 0.68rem;
		font-weight: 800;
		padding: 0.1rem 0.45rem;
		border-radius: 999px;
		background: rgba(30, 41, 59, 0.85);
		color: #94a3b8;
	}
	.slot-chip.kind-hit,
	.slot-chip.kind-god-hit {
		background: rgba(250, 204, 21, 0.18);
		color: #fde047;
		border: 1px solid rgba(250, 204, 21, 0.4);
	}
	.slot-chip.kind-reverse-holo {
		background: rgba(56, 189, 248, 0.16);
		color: #7dd3fc;
	}

	.summary-holo-wrap {
		border-radius: 12px;
	}
	.tier-ring-crown {
		box-shadow: 0 0 22px rgba(251, 191, 36, 0.45);
	}
	.tier-ring-shiny {
		box-shadow: 0 0 20px rgba(232, 121, 249, 0.4);
	}
	.tier-ring-holo {
		box-shadow: 0 0 16px rgba(56, 189, 248, 0.32);
	}

	.summary-cell-foot {
		display: flex;
		flex-direction: column;
		text-align: center;
		gap: 0.1rem;
	}
	.summary-cell-foot strong {
		font-size: 0.82rem;
		color: #f8fafc;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.summary-cell-foot span {
		font-size: 0.7rem;
		color: #94a3b8;
	}

	.summary-bottom-actions {
		display: flex;
		justify-content: center;
		flex-wrap: wrap;
		gap: 0.75rem;
		padding-bottom: 1.2rem;
	}
	.btn-draw-again,
	.btn-god-again,
	.btn-back-to-packs {
		padding: 0.8rem 1.45rem;
		border-radius: 999px;
		font-size: 0.9rem;
		font-weight: 800;
		cursor: pointer;
	}
	.btn-draw-again {
		background: linear-gradient(135deg, #f59e0b, #ea580c);
		border: none;
		color: #fff;
		box-shadow: 0 8px 24px rgba(245, 158, 11, 0.35);
	}
	.btn-god-again {
		background: linear-gradient(135deg, #7c3aed, #db2777);
		border: 1px solid rgba(244, 114, 182, 0.45);
		color: #fff;
	}
	.btn-back-to-packs {
		background: rgba(15, 23, 42, 0.85);
		border: 1px solid rgba(148, 163, 184, 0.4);
		color: #e2e8f0;
	}

	/* 공식 사이트 하단 고정 스킵 / 나가기 필 버튼 */
	.modal-bottom-controls {
		position: absolute;
		inset-inline: 0;
		bottom: 0;
		z-index: 25;
		display: flex;
		justify-content: center;
		gap: 0.8rem;
		padding: 0.75rem 1rem calc(1rem + env(safe-area-inset-bottom, 0px));
	}
	.btn-skip-pill {
		min-width: 7.5rem;
		padding: 0.72rem 1.35rem;
		border-radius: 999px;
		border: none;
		background: #fcd34d;
		color: #0f172a;
		font-size: 0.88rem;
		font-weight: 800;
		cursor: pointer;
	}
	.btn-skip-pill:hover {
		background: #fde68a;
	}
	.btn-exit-pill {
		min-width: 7.5rem;
		padding: 0.72rem 1.35rem;
		border-radius: 999px;
		border: 1px dashed rgba(255, 255, 255, 0.5);
		background: rgba(15, 23, 42, 0.45);
		color: rgba(255, 255, 255, 0.88);
		font-size: 0.88rem;
		font-weight: 600;
		cursor: pointer;
	}
	.btn-exit-pill:hover {
		border-color: rgba(255, 255, 255, 0.8);
		background: rgba(255, 255, 255, 0.08);
		color: #fff;
	}

	@media (max-width: 960px) {
		.summary-cards-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@media (max-width: 600px) {
		.modal-topbar {
			min-height: 54px;
			padding: 0.6rem 0.75rem 0.25rem;
		}
		.summary-header-pill {
			width: 100%;
			padding: 0.5rem 0.75rem;
			gap: 0.65rem;
		}
		.summary-header-pill h2 {
			font-size: 0.94rem;
		}
		.summary-header-pill p {
			font-size: 0.72rem;
		}
		.tear-stage-wrap {
			gap: 0.95rem;
		}
		.tear-instruction {
			font-size: 0.8rem;
			padding: 0.45rem 0.85rem;
		}
		.summary-cards-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 0.75rem;
		}
		.summary-bottom-actions {
			flex-direction: column;
			gap: 0.55rem;
		}
		.btn-draw-again,
		.btn-god-again,
		.btn-back-to-packs {
			width: 100%;
			padding: 0.78rem 1rem;
			font-size: 0.86rem;
		}
		.btn-skip-pill,
		.btn-exit-pill {
			min-width: 6.5rem;
			padding: 0.62rem 1.15rem;
			font-size: 0.84rem;
		}
	}
</style>
