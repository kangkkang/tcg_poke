<script lang="ts">
	import { onMount } from 'svelte';
	import PackOpener from '#lib/components/PackOpener.svelte';
	import CollectionBinder from '#lib/components/CollectionBinder.svelte';
	import DeckBuilderView from '#lib/components/DeckBuilderView.svelte';
	import PvpBattleArena from '#lib/components/PvpBattleArena.svelte';
	import StarterSelectionModal from '#lib/components/StarterSelectionModal.svelte';
	import trainerUrl from '#lib/assets/home/trainer.glb?url';
	import type { TcgSet } from '#lib/domain/types';
	import { fetchKoreanExpansions } from '#lib/services/tcg-catalog';
	import { cardImageUrl } from '#lib/domain/card-image';
	import { preloadImages } from '#lib/services/image-cache';
	import { collectionStore } from '#lib/services/collection-store.svelte';

	type TabId = 'home' | 'pack' | 'battle' | 'deck' | 'binder' | 'expansion';

	let activeTab = $state<TabId>('home');
	let tabBeforeBattle = $state<TabId>('home');
	// 3D 자료가 커서 메인화면은 따로 받는다. 서버에서는 그리지 않는다
	let HomeScreen = $state.raw<typeof import('#lib/components/home/HomeScreen.svelte').default>();
	let sets = $state<TcgSet[]>([]);
	let selectedSet = $state<TcgSet | null>(null);
	let loadingSets = $state(true);
	let loadError = $state('');
	/** 시연: 팩 화면을 열 때 갓팩을 바로 뜯는다 */
	let godPackWaiting = $state(false);

	function enterBattle() {
		if (activeTab !== 'battle') tabBeforeBattle = activeTab;
		activeTab = 'battle';
	}

	function openGodPack() {
		// 잠긴 확장팩을 고른 채라면 뜯을 수 없다
		selectedSet = sets.find((s) => s.id === 'A1') ?? selectedSet;
		godPackWaiting = true;
		activeTab = 'pack';
	}

	onMount(() => {
		import('#lib/components/home/HomeScreen.svelte').then(
			(m) => (HomeScreen = m.default),
			(e) => {
				console.warn('메인화면을 불러오지 못했습니다', e);
				if (activeTab === 'home') activeTab = 'pack';
			}
		);
	});

	onMount(async () => {
		try {
			// 한국어 공식 카드팩만 로드 및 노출 (글로벌 확장팩 숨김 처리)
			const koSets = await fetchKoreanExpansions();
			sets = koSets;
			selectedSet = koSets.find((s) => s.id === 'A1') ?? koSets[0] ?? null;
		} catch (e) {
			loadError = e instanceof Error ? e.message : '확장팩 목록 초기화 실패';
		} finally {
			loadingSets = false;
		}
		// 덱 구성과 바인더를 처음 열 때 빈칸이 보이지 않게 앞쪽 카드 그림을 미리 받는다
		const binderTop = collectionStore.ownedCardList
			.map((e) => e.card)
			.filter((c) => !c.id.startsWith('basic-energy-'))
			.slice(0, 16);
		const deckCards = Object.keys(collectionStore.activeDeck.cards).flatMap(
			(id) => collectionStore.owned[id]?.card ?? []
		);
		// 첫 화면을 받는 데 방해가 되지 않게 조금 뒤에 시작한다
		setTimeout(
			() =>
				preloadImages(
					[...deckCards, ...binderTop].map((c) => cardImageUrl(c.images.large || c.images.small))
				),
			4000
		);
	});
</script>

<svelte:head>
	<!-- 메인화면 코드를 받는 동안 트레이너도 함께 받는다 -->
	<link rel="preload" as="fetch" crossorigin="anonymous" href={trainerUrl} />
</svelte:head>

{#if activeTab === 'battle'}
	<PvpBattleArena
		onExit={() => (activeTab = tabBeforeBattle)}
		onOpenLab={() => collectionStore.openStarterLab()}
		onOpenDeckBuilder={() => (activeTab = 'deck')}
	/>
{:else if activeTab === 'home'}
	{#if HomeScreen}
		<HomeScreen
			onOpen={(target) => (target === 'battle' ? enterBattle() : (activeTab = target))}
			onOpenLab={() => collectionStore.openStarterLab()}
			onOpenGodPack={openGodPack}
		/>
	{:else}
		<div class="home-waiting" role="status">트레이너가 오고 있어요</div>
	{/if}
{:else}
	<header class="top-header">
		<div class="brand-block">
			<div class="orb-icon"></div>
			<div>
				<h1>Poké-Holo TCG Arena 🇰🇷</h1>
				<p>한국어 카드 수집 · 3D 홀로그램 · 20장 택티컬 배틀</p>
			</div>
		</div>

		<div class="economy-bar">
			<div class="trainer-lv-pill">
				<div class="lv-badge-row">
					<span class="lv-num">Lv.{collectionStore.trainerLevel}</span>
					<strong class="lv-title">{collectionStore.trainerTitle}</strong>
					<span class="exp-text">
						{#if collectionStore.trainerLevel >= 50}
							MAX
						{:else}
							{collectionStore.levelProgress.currentLevelExp}/{collectionStore.levelProgress.nextLevelExp} EXP
						{/if}
					</span>
				</div>
				<div class="exp-bar-track" aria-label="트레이너 경험치">
					<div
						class="exp-bar-fill"
						style:width="{collectionStore.levelProgress.progressPercent}%"
					></div>
				</div>
			</div>

			<button
				type="button"
				class="btn-open-lab"
				onclick={() => collectionStore.openStarterLab()}
			>
				🥼 오박사 연구소
			</button>

			<div class="stat-pill">
				<span class="label">개봉한 팩</span>
				<strong>{collectionStore.totalPacksOpened}</strong>
			</div>
			<div class="stat-pill">
				<span class="label">수집 카드</span>
				<strong>{collectionStore.uniqueOwnedCount}종 ({collectionStore.totalOwnedCopies}장)</strong>
			</div>
			<div class="stat-pill dust">
				<span class="label">더스트</span>
				<strong>{collectionStore.craftDust}✦</strong>
			</div>
			<div class="stat-pill tickets">
				<span class="label">팩 티켓</span>
				<strong>{collectionStore.packCredits}장</strong>
				<button type="button" class="btn-refill" onclick={() => collectionStore.claimFreePacks(5)}>
					+5 무료 충전
				</button>
			</div>
		</div>
	</header>

	<nav class="main-tabs" aria-label="주요 메뉴">
		<button type="button" onclick={() => (activeTab = 'home')}>🏠 메인</button>
		<button
			type="button"
			class:active={activeTab === 'pack'}
			onclick={() => (activeTab = 'pack')}
		>
			⚡ 한국 부스터 팩 개봉
		</button>
		<button
			type="button"
			class="battle-tab"
			onclick={enterBattle}
		>
			⚔️ 유저 배틀 아레나 (20장 아레나)
		</button>
		<button
			type="button"
			class:active={activeTab === 'deck'}
			onclick={() => (activeTab = 'deck')}
		>
			🃏 덱 구성 ({collectionStore.activeDeckValidation.totalCards}/{collectionStore.activeDeckValidation.targetSize})
		</button>
		<button
			type="button"
			class:active={activeTab === 'binder'}
			onclick={() => (activeTab = 'binder')}
		>
			📖 내 바인더 ({collectionStore.uniqueOwnedCount}종)
		</button>
		<button
			type="button"
			class:active={activeTab === 'expansion'}
			onclick={() => (activeTab = 'expansion')}
		>
			🇰🇷 한국 카드팩 도감 ({sets.length || 27}종)
		</button>
	</nav>

	<main class="stage-container">
		{#if activeTab === 'deck'}
			<DeckBuilderView
				onGoBattle={enterBattle}
			/>
		{:else if activeTab === 'binder'}
			<!-- 보유 카드는 외부 카탈로그 연결과 상관없이 항상 표시 -->
			<CollectionBinder mode="binder" {sets} {selectedSet} onSelectSet={(s) => (selectedSet = s)} />
		{:else if loadingSets}
			<div class="init-loader">한국어 공식 카드 카탈로그 및 확장팩 데이터를 동기화하고 있습니다...</div>
		{:else if loadError || !selectedSet}
			<div class="init-loader error">{loadError || '확장팩을 찾을 수 없습니다.'}</div>
		{:else if activeTab === 'pack'}
			<PackOpener
				{sets}
				{selectedSet}
				onSelectSet={(s) => (selectedSet = s)}
				startWithGodPack={godPackWaiting}
				onGodPackStarted={() => (godPackWaiting = false)}
			/>
		{:else}
			<CollectionBinder
				mode={activeTab}
				{sets}
				{selectedSet}
				onSelectSet={(s) => (selectedSet = s)}
			/>
		{/if}
	</main>
{/if}

{#if collectionStore.showStarterModal}
	<StarterSelectionModal
		onClose={() => collectionStore.closeStarterLab()}
		onStartBattle={() => {
			collectionStore.closeStarterLab();
			enterBattle();
		}}
	/>
{/if}

<style>
	.home-waiting {
		position: fixed;
		inset: 0;
		display: grid;
		place-content: center;
		font-size: 1.4rem;
		font-weight: 900;
		color: #14324a;
		background: linear-gradient(#5cbbe0, #d8f1ee);
	}

	.top-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 1.25rem;
		flex-wrap: wrap;
		padding-bottom: 1.2rem;
		border-bottom: 1px solid rgba(148, 163, 184, 0.16);
	}

	.brand-block {
		display: flex;
		align-items: center;
		gap: 0.9rem;
	}

	.orb-icon {
		width: 44px;
		height: 44px;
		border-radius: 50%;
		background: linear-gradient(180deg, #ef4444 0 47%, #0f172a 47% 53%, #f8fafc 53% 100%);
		border: 3px solid #38bdf8;
		box-shadow: 0 0 20px rgba(56, 189, 248, 0.45);
		flex-shrink: 0;
	}

	.brand-block h1 {
		margin: 0;
		font-size: 1.45rem;
		font-weight: 900;
		letter-spacing: -0.02em;
	}
	.brand-block p {
		margin: 0.2rem 0 0;
		font-size: 0.82rem;
		color: #94a3b8;
	}

	.economy-bar {
		display: flex;
		flex-wrap: wrap;
		gap: 0.6rem;
		align-items: center;
	}

	.trainer-lv-pill {
		display: flex;
		flex-direction: column;
		gap: 0.24rem;
		background: linear-gradient(135deg, rgba(14, 165, 233, 0.18), rgba(15, 23, 42, 0.92));
		border: 1px solid rgba(56, 189, 248, 0.42);
		padding: 0.36rem 0.78rem;
		border-radius: 14px;
		min-width: 190px;
	}
	.lv-badge-row {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		font-size: 0.76rem;
	}
	.lv-num {
		background: #0284c7;
		color: #fff;
		font-weight: 900;
		padding: 0.08rem 0.42rem;
		border-radius: 999px;
		font-size: 0.7rem;
	}
	.lv-title {
		color: #f8fafc;
		font-size: 0.76rem;
	}
	.exp-text {
		margin-left: auto;
		color: #7dd3fc;
		font-weight: 800;
		font-size: 0.68rem;
	}
	.exp-bar-track {
		height: 5px;
		border-radius: 999px;
		background: rgba(15, 23, 42, 0.9);
		overflow: hidden;
	}
	.exp-bar-fill {
		height: 100%;
		background: linear-gradient(90deg, #38bdf8, #a855f7, #facc15);
		transition: width 0.3s ease;
	}

	.btn-open-lab {
		padding: 0.44rem 0.82rem;
		border-radius: 999px;
		border: 1px solid rgba(250, 204, 21, 0.5);
		background: linear-gradient(135deg, rgba(234, 179, 8, 0.22), rgba(30, 41, 59, 0.9));
		color: #fef08a;
		font-size: 0.79rem;
		font-weight: 800;
		cursor: pointer;
	}

	.stat-pill {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		background: rgba(15, 23, 42, 0.82);
		border: 1px solid rgba(148, 163, 184, 0.22);
		padding: 0.42rem 0.8rem;
		border-radius: 999px;
		font-size: 0.82rem;
	}
	.stat-pill .label {
		color: #94a3b8;
	}
	.stat-pill.dust strong {
		color: #c4b5fd;
	}
	.stat-pill.tickets strong {
		color: #fde047;
	}

	.btn-refill {
		margin-left: 0.25rem;
		padding: 0.2rem 0.55rem;
		border-radius: 999px;
		border: none;
		background: linear-gradient(135deg, #0ea5e9, #6366f1);
		color: white;
		font-size: 0.72rem;
		font-weight: 800;
		cursor: pointer;
	}

	.main-tabs {
		display: flex;
		gap: 0.55rem;
		flex-wrap: wrap;
		margin: 1.15rem 0 1.35rem;
	}

	.main-tabs button {
		padding: 0.68rem 1.15rem;
		border-radius: 12px;
		border: 1px solid rgba(148, 163, 184, 0.2);
		background: rgba(15, 23, 42, 0.65);
		color: #cbd5e1;
		font-size: 0.9rem;
		font-weight: 700;
		cursor: pointer;
		transition: all 0.2s ease;
	}

	.main-tabs button.active {
		background: linear-gradient(135deg, #2563eb, #7c3aed);
		border-color: transparent;
		color: white;
		box-shadow: 0 8px 22px rgba(99, 102, 241, 0.35);
	}

	.init-loader {
		padding: 4rem 1rem;
		text-align: center;
		color: #94a3b8;
		font-size: 0.98rem;
	}
	.init-loader.error {
		color: #fca5a5;
	}

	@media (max-width: 768px) {
		.top-header {
			gap: 0.65rem;
			padding-bottom: 0.75rem;
		}
		.brand-block {
			gap: 0.65rem;
		}
		.orb-icon {
			width: 34px;
			height: 34px;
			border-width: 2.5px;
		}
		.brand-block h1 {
			font-size: 1.15rem;
		}
		.brand-block p {
			display: none;
		}
		.economy-bar {
			width: 100%;
			gap: 0.38rem;
		}
		.trainer-lv-pill {
			min-width: 155px;
			padding: 0.26rem 0.58rem;
		}
		.lv-title {
			display: none;
		}
		.btn-open-lab {
			padding: 0.28rem 0.6rem;
			font-size: 0.72rem;
		}
		.stat-pill {
			padding: 0.28rem 0.58rem;
			font-size: 0.74rem;
			gap: 0.32rem;
		}
		.btn-refill {
			padding: 0.16rem 0.45rem;
			font-size: 0.68rem;
		}
		.main-tabs {
			flex-wrap: nowrap;
			overflow-x: auto;
			margin: 0.75rem -0.85rem 0.95rem;
			padding: 0 0.85rem 0.25rem;
			gap: 0.45rem;
			scrollbar-width: none;
			-webkit-overflow-scrolling: touch;
		}
		.main-tabs::-webkit-scrollbar {
			display: none;
		}
		.main-tabs button {
			flex: 0 0 auto;
			white-space: nowrap;
			padding: 0.54rem 0.9rem;
			font-size: 0.82rem;
			border-radius: 10px;
		}
	}
</style>
