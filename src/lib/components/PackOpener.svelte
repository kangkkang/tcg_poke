<script lang="ts">
	import { cardImageUrl } from '#lib/domain/card-image';
	import PackOpeningModal from './pack/PackOpeningModal.svelte';
	import {
		buildBoosterCarouselEntries,
		filterCardsForBooster,
		getBoostersForSet,
		isSetLocked
	} from '#lib/domain/booster-pack-catalog';
	import { generateBoosterPack } from '#lib/domain/pack-engine';
	import type { BoosterPackVariant, OpenedPack, TcgSet } from '#lib/domain/types';
	import {
		FEATURED_KO_SET_IDS,
		fetchSetCards
	} from '#lib/services/tcg-catalog';
	import { collectionStore, PACK_TICKET_DUST_COST } from '#lib/services/collection-store.svelte';

	interface Props {
		sets: TcgSet[];
		selectedSet: TcgSet;
		onSelectSet: (set: TcgSet) => void;
	}

	let { sets, selectedSet, onSelectSet }: Props = $props();

	let setSearch = $state('');
	let loadingPack = $state(false);
	let currentPack = $state<OpenedPack | null>(null);
	let activeModalPackImage = $state('');
	let activeModalPackName = $state('');
	let selectedBoosterId = $state('');
	let errorMsg = $state('');
	let carouselEl = $state<HTMLDivElement | null>(null);
	let hoverTilt = $state({ rx: 0, ry: 0 });

	// 한국어 공식 확장팩(ko-pocket)만 노출
	const regionSets = $derived(
		sets.filter((s) => (s.source ?? 'ko-pocket') === 'ko-pocket')
	);

	const featuredSets = $derived.by(() => {
		return FEATURED_KO_SET_IDS
			.map((id) => regionSets.find((s) => s.id === id))
			.filter((s): s is TcgSet => Boolean(s));
	});

	const filteredSets = $derived(
		regionSets.filter((s) => {
			if (!setSearch.trim()) return true;
			const q = setSearch.toLowerCase();
			const boosters = getBoostersForSet(s.id, s.name);
			return (
				s.name.toLowerCase().includes(q) ||
				(s.englishName && s.englishName.toLowerCase().includes(q)) ||
				s.series.toLowerCase().includes(q) ||
				s.id.toLowerCase().includes(q) ||
				boosters.some((b) => b.name.toLowerCase().includes(q))
			);
		})
	);

	const allCarouselEntries = $derived(buildBoosterCarouselEntries(filteredSets));

	const selectedSetBoosters = $derived(getBoostersForSet(selectedSet.id, selectedSet.name));

	const activeBooster = $derived.by<BoosterPackVariant>(() => {
		return selectedSetBoosters.find((b) => b.id === selectedBoosterId) ?? selectedSetBoosters[0];
	});

	const locked = $derived(isSetLocked(selectedSet.id));
	const displayPackImage = $derived(cardImageUrl(activeBooster.packImage));
	const displayPackTitle = $derived(activeBooster.name);

	function selectSetAndBooster(set: TcgSet, booster?: BoosterPackVariant) {
		onSelectSet(set);
		const targetBooster = booster ?? getBoostersForSet(set.id, set.name)[0];
		selectedBoosterId = targetBooster.id;
	}

	function scrollCarousel(direction: -1 | 1) {
		if (!carouselEl) return;
		carouselEl.scrollBy({ left: direction * 460, behavior: 'smooth' });
	}

	function handleStagePointerMove(e: PointerEvent) {
		const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
		const nx = (e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5;
		const ny = (e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5;
		hoverTilt = { rx: -ny * 13, ry: nx * 15 };
	}

	function resetStageTilt() {
		hoverTilt = { rx: 0, ry: 0 };
	}

	async function handleStartOpenPack(forceGod = false) {
		if (loadingPack || locked) return;
		if (collectionStore.packCredits < 1) {
			errorMsg = '부스터 팩 티켓이 부족합니다! 더스트로 티켓을 사거나 상단 [+5 무료 충전] 버튼을 눌러주세요.';
			return;
		}
		errorMsg = '';
		loadingPack = true;
		try {
			const targetSet = selectedSet;
			const targetBooster = activeBooster;
			const cards = filterCardsForBooster(await fetchSetCards(targetSet), targetBooster.id);
			if (cards.length === 0) {
				throw new Error('해당 확장팩의 카드 데이터를 불러올 수 없습니다.');
			}

			const pack = generateBoosterPack(targetSet, cards, collectionStore.ownedIdSet, forceGod);
			pack.booster = targetBooster;
			collectionStore.consumePackAndRegister(pack);

			activeModalPackImage = cardImageUrl(targetBooster.packImage);
			activeModalPackName = targetBooster.name;
			currentPack = pack;
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : '팩 개봉 중 오류가 발생했습니다.';
		} finally {
			loadingPack = false;
		}
	}

	const canBuyTicket = $derived(collectionStore.craftDust >= PACK_TICKET_DUST_COST);

	function handleBuyTicket() {
		if (!locked && collectionStore.buyPackTicket()) errorMsg = '';
	}

	function closeOpeningModal() {
		currentPack = null;
	}
</script>

<section class="pack-opener">
	<!-- 상단 한국 부스터 팩 선택 패널 & 공식 가로 스냅 캐러셀 -->
	<div class="set-selector-panel">
		<div class="region-switcher-row">
			<div class="region-tabs">
				<span class="ko-only-badge">🇰🇷 한국어 공식 부스터 파우치 ({allCarouselEntries.length}종)</span>
			</div>
			<span class="region-hint">
				공식 사이트와 동일한 실제 부스터 파우치 아트워크 및 상단 절취선 드래그 개봉 모션을 지원합니다.
			</span>
		</div>

		<div class="filter-toolbar">
			<div class="featured-chips">
				{#each featuredSets as fset (fset.id)}
					<button
						type="button"
						class="set-chip"
						class:active={selectedSet.id === fset.id}
						onclick={() => selectSetAndBooster(fset)}
					>
						{isSetLocked(fset.id) ? '🔒 ' : ''}{fset.name}
					</button>
				{/each}
			</div>

			<div class="search-wrap">
				<input
					type="search"
					placeholder="부스터 팩 검색 (예: 리자몽, 뮤츠, 피카츄, 디아루가...)"
					bind:value={setSearch}
				/>
			</div>
		</div>

		<!-- 공식 사이트(#gacha) 스타일 실물 부스터 파우치 가로 스냅 캐러셀 -->
		<div class="carousel-shell">
			<button
				type="button"
				class="carousel-nav prev"
				aria-label="이전 부스터 팩 보기"
				onclick={() => scrollCarousel(-1)}
			>
				‹
			</button>

			<div bind:this={carouselEl} class="booster-carousel">
				{#each allCarouselEntries as entry (entry.booster.id)}
					{@const isSelected = activeBooster.id === entry.booster.id}
					{@const entryLocked = isSetLocked(entry.set.id)}
					<button
						type="button"
						class="booster-carousel-item"
						class:selected={isSelected}
						class:locked={entryLocked}
						onclick={() => selectSetAndBooster(entry.set, entry.booster)}
					>
						<div class="booster-thumb-frame">
							<img
								src={cardImageUrl(entry.booster.packImage)}
								alt={entry.booster.name}
								draggable="false"
							/>
							{#if entryLocked}<span class="locked-tag">추후 공개</span>{/if}
						</div>
						<span class="booster-item-label">{entry.booster.name}</span>
					</button>
				{/each}
			</div>

			<button
				type="button"
				class="carousel-nav next"
				aria-label="다음 부스터 팩 보기"
				onclick={() => scrollCarousel(1)}
			>
				›
			</button>
		</div>
	</div>

	{#if errorMsg}
		<div class="error-banner">{errorMsg}</div>
	{/if}

	<!-- 중앙 선택 부스터 파우치 실물 프리뷰 스테이지 -->
	<div class="sealed-showcase-stage">
		{#if selectedSetBoosters.length > 1}
			<div class="multi-booster-Row">
				<span class="multi-label">{selectedSet.name} 파우치 선택:</span>
				{#each selectedSetBoosters as bVariant (bVariant.id)}
					<button
						type="button"
						class="variant-pill"
						class:active={activeBooster.id === bVariant.id}
						onclick={() => {
							selectedBoosterId = bVariant.id;
						}}
					>
						{bVariant.subLabel ?? bVariant.name}
					</button>
				{/each}
			</div>
		{/if}

		<button
			type="button"
			class="real-pack-preview-btn"
			class:locked
			disabled={loadingPack || locked}
			onpointermove={handleStagePointerMove}
			onpointerleave={resetStageTilt}
			onclick={() => handleStartOpenPack(false)}
			style:transform="perspective(900px) rotateX({hoverTilt.rx.toFixed(2)}deg) rotateY({hoverTilt.ry.toFixed(2)}deg)"
		>
			<div class="preview-ambient-aura"></div>
			<div class="real-pack-img-box">
				<img src={displayPackImage} alt={displayPackTitle} draggable="false" />
				<div class="real-pack-sheen"></div>
				<!-- 상단 12% 절취선 힌트 라인 -->
				{#if locked}
					<span class="locked-seal">🔒 추후 공개</span>
				{:else}
					<div class="preview-tear-hint-line" aria-hidden="true">
						<span>✂ 클릭 후 상단 절취선 드래그 개봉</span>
					</div>
				{/if}
			</div>
		</button>

		<div class="selected-pack-meta">
			<h3>{displayPackTitle}</h3>
			<p>{selectedSet.series} · 수록 카드 {selectedSet.total}종 · 출시일 {selectedSet.releaseDate}</p>
		</div>

		<div class="open-controls">
			<button
				type="button"
				class="btn-primary-open"
				disabled={loadingPack || locked}
				onclick={() => handleStartOpenPack(false)}
			>
				{locked
					? '🔒 추후 공개될 팩입니다'
					: loadingPack
					? '부스터 팩 준비 중...'
					: `⚡ 이 부스터 팩 뜯기 (보유 티켓: ${collectionStore.packCredits})`}
			</button>
			{#if !locked}
				<button
					type="button"
					class="btn-buy-ticket"
					disabled={!canBuyTicket}
					onclick={handleBuyTicket}
				>
					✦ 더스트로 팩 티켓 구매 ({PACK_TICKET_DUST_COST}✦)
					<small>
						{canBuyTicket
							? `보유 ${collectionStore.craftDust}✦`
							: `${PACK_TICKET_DUST_COST - collectionStore.craftDust}✦ 부족`}
					</small>
				</button>
				<button
					type="button"
					class="btn-god-pack"
					disabled={loadingPack}
					onclick={() => handleStartOpenPack(true)}
					title="전 슬롯 고등급 홀로그램이 등장하는 갓팩을 체험 개봉합니다"
				>
					✨ 홀로그램 갓팩(God Pack) 체험 개봉
				</button>
			{/if}
		</div>
	</div>

	{#if currentPack}
		<PackOpeningModal
			openedPack={currentPack}
			packImage={activeModalPackImage}
			packName={activeModalPackName}
			packCredits={collectionStore.packCredits}
			loadingNext={loadingPack}
			onDrawAgain={(forceGod = false) => handleStartOpenPack(forceGod)}
			onClose={closeOpeningModal}
			onInspectCard={(card) => collectionStore.inspect(card)}
		/>
	{/if}
</section>

<style>
	.pack-opener {
		display: flex;
		flex-direction: column;
		gap: 1.4rem;
	}

	.set-selector-panel {
		background: rgba(15, 23, 42, 0.76);
		border: 1px solid rgba(148, 163, 184, 0.22);
		border-radius: 20px;
		padding: 1.15rem 1.25rem;
		display: flex;
		flex-direction: column;
		gap: 0.95rem;
	}

	.region-switcher-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
		flex-wrap: wrap;
		padding-bottom: 0.7rem;
		border-bottom: 1px solid rgba(148, 163, 184, 0.15);
	}

	.ko-only-badge {
		display: inline-flex;
		align-items: center;
		padding: 0.42rem 0.88rem;
		border-radius: 10px;
		background: linear-gradient(135deg, #059669, #0284c7);
		color: white;
		font-size: 0.82rem;
		font-weight: 800;
	}

	.region-hint {
		font-size: 0.79rem;
		color: #94a3b8;
	}

	.filter-toolbar {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.85rem;
		flex-wrap: wrap;
	}

	.featured-chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.42rem;
	}

	.set-chip {
		padding: 0.38rem 0.8rem;
		border-radius: 999px;
		border: 1px solid rgba(148, 163, 184, 0.26);
		background: rgba(30, 41, 59, 0.75);
		color: #e2e8f0;
		font-size: 0.8rem;
		font-weight: 700;
		cursor: pointer;
		transition: all 0.18s ease;
	}
	.set-chip.active,
	.set-chip:hover {
		background: linear-gradient(135deg, #2563eb, #7c3aed);
		border-color: transparent;
		color: white;
	}

	.search-wrap {
		flex: 1 1 260px;
		max-width: 360px;
	}
	.search-wrap input {
		width: 100%;
		background: #090f1f;
		border: 1px solid rgba(148, 163, 184, 0.3);
		color: #f8fafc;
		padding: 0.54rem 0.85rem;
		border-radius: 10px;
		font-size: 0.85rem;
	}

	/* 가로 스냅 부스터 파우치 캐러셀 */
	.carousel-shell {
		position: relative;
		display: flex;
		align-items: center;
		gap: 0.4rem;
	}

	.carousel-nav {
		flex-shrink: 0;
		width: 34px;
		height: 34px;
		border-radius: 50%;
		border: 1px solid rgba(148, 163, 184, 0.32);
		background: rgba(15, 23, 42, 0.9);
		color: #e2e8f0;
		font-size: 1.35rem;
		line-height: 1;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.carousel-nav:hover {
		background: rgba(37, 99, 235, 0.85);
		border-color: transparent;
		color: #fff;
	}

	.booster-carousel {
		display: flex;
		gap: 0.7rem;
		overflow-x: auto;
		scroll-snap-type: x mandatory;
		padding: 0.45rem 0.25rem 0.65rem;
		scrollbar-width: thin;
		scrollbar-color: rgba(100, 116, 139, 0.5) transparent;
	}

	.booster-carousel-item {
		flex: 0 0 98px;
		scroll-snap-align: start;
		background: rgba(15, 23, 42, 0.55);
		border: 1.5px solid rgba(148, 163, 184, 0.16);
		border-radius: 14px;
		padding: 0.5rem 0.42rem 0.55rem;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.42rem;
		cursor: pointer;
		color: #cbd5e1;
		transition:
			transform 0.2s cubic-bezier(0.22, 1, 0.36, 1),
			border-color 0.2s ease,
			background 0.2s ease,
			box-shadow 0.2s ease;
	}
	.booster-carousel-item:hover {
		transform: translateY(-4px);
		border-color: rgba(125, 211, 252, 0.55);
		background: rgba(30, 41, 59, 0.78);
	}
	.booster-carousel-item.selected {
		transform: translateY(-5px) scale(1.03);
		border-color: #fbbf24;
		background: linear-gradient(180deg, rgba(30, 58, 138, 0.65), rgba(15, 23, 42, 0.92));
		box-shadow:
			0 10px 24px rgba(0, 0, 0, 0.55),
			0 0 0 1px rgba(251, 191, 36, 0.45);
		color: #fef08a;
	}

	.booster-thumb-frame {
		width: 68px;
		aspect-ratio: 52 / 100;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.booster-thumb-frame img {
		width: 100%;
		height: 100%;
		object-fit: contain;
		filter: drop-shadow(0 6px 12px rgba(0, 0, 0, 0.6));
	}

	.booster-thumb-frame {
		position: relative;
	}
	.booster-carousel-item.locked img,
	.real-pack-preview-btn.locked img {
		filter: grayscale(0.85) brightness(0.55);
	}
	.locked-tag {
		position: absolute;
		inset: auto 0 38%;
		padding: 0.12rem 0;
		background: rgba(2, 6, 23, 0.86);
		color: #fde68a;
		font-size: 0.62rem;
		font-weight: 800;
		text-align: center;
		white-space: nowrap;
	}
	.real-pack-preview-btn.locked {
		cursor: not-allowed;
	}
	.btn-primary-open:disabled {
		background: #334155;
		color: #cbd5e1;
		box-shadow: none;
		cursor: not-allowed;
	}
	.locked-seal {
		position: absolute;
		inset: 44% auto auto 50%;
		transform: translate(-50%, -50%);
		padding: 0.5rem 1rem;
		border-radius: 999px;
		border: 1px solid rgba(253, 230, 138, 0.55);
		background: rgba(2, 6, 23, 0.88);
		color: #fde68a;
		font-size: 1rem;
		font-weight: 800;
		white-space: nowrap;
	}

	.booster-item-label {
		font-size: 0.7rem;
		font-weight: 700;
		line-height: 1.25;
		text-align: center;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		word-break: keep-all;
	}

	.error-banner {
		background: rgba(220, 38, 38, 0.18);
		border: 1px solid rgba(248, 113, 113, 0.45);
		color: #fecaca;
		padding: 0.75rem 1rem;
		border-radius: 12px;
		font-size: 0.9rem;
	}

	/* 중앙 부스터 파우치 스테이지 */
	.sealed-showcase-stage {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 1rem 0 2.4rem;
		gap: 1.15rem;
	}

	.multi-booster-Row {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		flex-wrap: wrap;
		justify-content: center;
		background: rgba(15, 23, 42, 0.75);
		border: 1px solid rgba(148, 163, 184, 0.24);
		padding: 0.42rem 0.85rem;
		border-radius: 999px;
	}
	.multi-label {
		font-size: 0.78rem;
		color: #94a3b8;
		font-weight: 700;
	}
	.variant-pill {
		padding: 0.28rem 0.72rem;
		border-radius: 999px;
		border: 1px solid rgba(148, 163, 184, 0.28);
		background: rgba(30, 41, 59, 0.8);
		color: #e2e8f0;
		font-size: 0.78rem;
		font-weight: 700;
		cursor: pointer;
	}
	.variant-pill.active {
		background: linear-gradient(135deg, #f59e0b, #ef4444);
		border-color: transparent;
		color: #fff;
	}

	.real-pack-preview-btn {
		position: relative;
		width: min(226px, 58vw);
		aspect-ratio: 52 / 100;
		padding: 0;
		border: none;
		background: transparent;
		cursor: pointer;
		transition: transform 0.16s ease-out;
	}
	.real-pack-preview-btn:disabled {
		opacity: 0.65;
		cursor: wait;
	}

	.preview-ambient-aura {
		position: absolute;
		inset: 6%;
		border-radius: 26px;
		background: radial-gradient(
			circle,
			rgba(56, 189, 248, 0.35) 0%,
			rgba(244, 114, 182, 0.22) 55%,
			transparent 76%
		);
		filter: blur(26px);
		z-index: 0;
		pointer-events: none;
	}

	.real-pack-img-box {
		position: relative;
		z-index: 1;
		width: 100%;
		height: 100%;
		border-radius: 12px;
		overflow: hidden;
		filter: drop-shadow(0 26px 42px rgba(0, 0, 0, 0.75));
	}
	.real-pack-img-box img {
		width: 100%;
		height: 100%;
		object-fit: contain;
		display: block;
	}

	.real-pack-sheen {
		position: absolute;
		inset: -35%;
		background: linear-gradient(
			115deg,
			transparent 38%,
			rgba(255, 255, 255, 0.22) 48%,
			rgba(253, 224, 71, 0.18) 52%,
			transparent 62%
		);
		animation: packShimmer 4.2s ease-in-out infinite;
		pointer-events: none;
		mix-blend-mode: screen;
	}

	@keyframes packShimmer {
		0%,
		100% {
			transform: translateX(-36%) rotate(6deg);
		}
		50% {
			transform: translateX(36%) rotate(6deg);
		}
	}

	.preview-tear-hint-line {
		position: absolute;
		left: 5%;
		right: 5%;
		top: 11.5%;
		border-top: 1.5px dashed rgba(254, 240, 138, 0.78);
		display: flex;
		justify-content: center;
		opacity: 0;
		transition: opacity 0.2s ease;
		pointer-events: none;
	}
	.real-pack-preview-btn:hover .preview-tear-hint-line {
		opacity: 1;
	}
	.preview-tear-hint-line span {
		margin-top: 4px;
		background: rgba(15, 23, 42, 0.88);
		border: 1px solid rgba(250, 204, 21, 0.55);
		color: #fde047;
		font-size: 0.68rem;
		font-weight: 800;
		padding: 0.16rem 0.55rem;
		border-radius: 999px;
	}

	.selected-pack-meta {
		text-align: center;
	}
	.selected-pack-meta h3 {
		margin: 0;
		font-size: 1.24rem;
		color: #f8fafc;
	}
	.selected-pack-meta p {
		margin: 0.28rem 0 0;
		font-size: 0.82rem;
		color: #94a3b8;
	}

	.open-controls {
		display: flex;
		gap: 0.75rem;
		flex-wrap: wrap;
		justify-content: center;
	}

	.btn-primary-open {
		padding: 0.85rem 1.6rem;
		border-radius: 14px;
		border: none;
		font-size: 0.96rem;
		font-weight: 800;
		cursor: pointer;
		background: linear-gradient(135deg, #f59e0b, #ef4444);
		color: white;
		box-shadow: 0 10px 25px rgba(239, 68, 68, 0.35);
	}

	.btn-buy-ticket {
		padding: 0.85rem 1.3rem;
		border-radius: 14px;
		border: 1px solid rgba(167, 139, 250, 0.55);
		background: rgba(49, 46, 129, 0.55);
		color: #ddd6fe;
		font-size: 0.88rem;
		font-weight: 700;
		cursor: pointer;
	}
	.btn-buy-ticket small {
		margin-left: 0.35rem;
		opacity: 0.8;
	}
	.btn-buy-ticket:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.btn-god-pack {
		padding: 0.85rem 1.3rem;
		border-radius: 14px;
		border: 1px solid rgba(232, 121, 249, 0.5);
		background: rgba(88, 28, 135, 0.35);
		color: #f5d0fe;
		font-size: 0.88rem;
		font-weight: 700;
		cursor: pointer;
	}

	@media (hover: none) {
		.preview-tear-hint-line {
			opacity: 0.92;
		}
	}

	@media (max-width: 640px) {
		.pack-opener {
			gap: 0.95rem;
		}
		.set-selector-panel {
			padding: 0.8rem 0.85rem;
			border-radius: 16px;
			gap: 0.65rem;
		}
		.region-switcher-row {
			padding-bottom: 0.48rem;
		}
		.region-hint {
			display: none;
		}
		.filter-toolbar {
			gap: 0.55rem;
		}
		.featured-chips {
			width: 100%;
			flex-wrap: nowrap;
			overflow-x: auto;
			padding-bottom: 0.15rem;
			scrollbar-width: none;
			-webkit-overflow-scrolling: touch;
		}
		.featured-chips::-webkit-scrollbar {
			display: none;
		}
		.set-chip {
			flex: 0 0 auto;
			white-space: nowrap;
			padding: 0.34rem 0.72rem;
			font-size: 0.76rem;
		}
		.search-wrap {
			flex: 1 1 100%;
			max-width: none;
		}
		.search-wrap input {
			padding: 0.48rem 0.75rem;
			font-size: 0.82rem;
		}
		.carousel-nav {
			display: none;
		}
		.booster-carousel {
			gap: 0.5rem;
			padding: 0.25rem 0.1rem 0.45rem;
		}
		.booster-carousel-item {
			flex: 0 0 76px;
			padding: 0.4rem 0.32rem 0.45rem;
			border-radius: 12px;
		}
		.booster-thumb-frame {
			width: 54px;
		}
		.booster-item-label {
			font-size: 0.66rem;
		}
		.sealed-showcase-stage {
			padding: 0.35rem 0 1.6rem;
			gap: 0.85rem;
		}
		.real-pack-preview-btn {
			width: min(176px, 46vw);
		}
		.selected-pack-meta h3 {
			font-size: 1.08rem;
		}
		.selected-pack-meta p {
			font-size: 0.77rem;
		}
		.open-controls {
			width: 100%;
			flex-direction: column;
			gap: 0.55rem;
		}
		.btn-primary-open,
		.btn-buy-ticket,
		.btn-god-pack {
			width: 100%;
			padding: 0.8rem 1rem;
			font-size: 0.9rem;
		}
	}
</style>
