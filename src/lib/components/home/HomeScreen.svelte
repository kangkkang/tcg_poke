<script lang="ts" module>
	import { RealTown } from './real-town';

	/** 마지막에 본 실제 동네. 다른 화면을 다녀오면 다시 읽지 않고 이어 쓴다 */
	let lastTown: RealTown | null = null;
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import type { Gait } from '#lib/domain/gps-walker';
	import { METERS_PER_UNIT, type LonLat } from '#lib/domain/map-projection';
	import { collectionStore } from '#lib/services/collection-store.svelte';
	import trainerStill from '#lib/assets/home/trainer-still.webp';
	import { hasLocationButton, HomeLocation } from './home-location.svelte';
	import { HomeScene, type LandmarkId } from './home-scene';
	import { type DayTime, dayTimeAt } from './home-sky';
	import HomeCardArt, { type HomeCardId } from './HomeCardArt.svelte';
	import { loadOutfit, OUTFIT_IDS, OUTFITS, type OutfitId, saveOutfit } from './outfits';
	import { loadTrainer, type TrainerModel } from './trainer-model';
	import { virtualTown } from './virtual-town';

	export type HomeTarget = 'battle' | 'pack' | HomeCardId;
	interface Props {
		onOpen: (target: HomeTarget) => void;
		onOpenLab: () => void;
		/** 시연: 갓팩을 바로 뜯는다 */
		onOpenGodPack: () => void;
	}
	let { onOpen, onOpenLab, onOpenGodPack }: Props = $props();

	const LANDMARKS: { id: LandmarkId; label: string; target: HomeTarget }[] = [
		{ id: 'arena', label: '모의배틀', target: 'battle' },
		{ id: 'shop', label: '팩 상점', target: 'pack' }
	];
	const CARDS: { id: HomeCardId; label: string }[] = [
		{ id: 'deck', label: '내 덱' },
		{ id: 'binder', label: '내 바인더' },
		{ id: 'expansion', label: '카드 도감' }
	];
	const DAY_TIMES: { id: DayTime | 'auto'; label: string }[] = [
		{ id: 'auto', label: '자동' },
		{ id: 'day', label: '낮' },
		{ id: 'dusk', label: '노을' },
		{ id: 'night', label: '밤' }
	];
	const GAITS: { id: Gait; label: string }[] = [
		{ id: 'idle', label: '멈춤' },
		{ id: 'walk', label: '걷기' },
		{ id: 'run', label: '뛰기' }
	];
	// 시연 장소: 실제 지도를 어디서나 보여 주기 위한 자리
	const DEMO_PLACES: ({ label: string } & LonLat)[] = [
		{ label: '광화문', lon: 126.9769, lat: 37.5725 },
		{ label: '해운대', lon: 129.1604, lat: 35.1595 },
		{ label: '전주 한옥마을', lon: 127.1528, lat: 35.8151 }
	];

	let canvas = $state<HTMLCanvasElement>();
	let spotButtons = $state<Partial<Record<LandmarkId, HTMLButtonElement>>>({});
	let scene: HomeScene | null = null;
	let trainer: TrainerModel | null = null;

	let ready = $state(false);
	let progress = $state(0);
	/** 3D를 쓸 수 없으면 그림으로 된 화면을 보여 준다 */
	let still = $state(false);
	let portrait = $state('');
	let outfit = $state<OutfitId>(loadOutfit());
	let sheet = $state<'wardrobe' | 'settings' | 'location' | null>(null);
	let leaving = false;

	let clock = $state(dayTimeAt(new Date()));
	let chosenTime = $state<DayTime | 'auto'>('auto');
	const dayTime = $derived(chosenTime === 'auto' ? clock : chosenTime);
	let gait = $state<Gait>('idle');
	let mapState = $state<'virtual' | 'loading' | 'real' | 'failed'>('virtual');
	let demoPlace = $state<string | null>(null);

	const location = new HomeLocation({
		onArrive(origin, at) {
			demoPlace = null;
			showRealTown(origin);
			scene?.standAt(at.x / METERS_PER_UNIT, at.z / METERS_PER_UNIT);
		},
		onMove(walker) {
			if (demoPlace) return;
			const { x, z } = walker.target;
			scene?.follow({ x: x / METERS_PER_UNIT, z: z / METERS_PER_UNIT }, walker.gait);
		}
	});

	const notice = $derived.by(() => {
		if (mapState === 'failed') return '지도를 받지 못해 가상 동네를 보여 드려요';
		if (mapState === 'loading') return '동네 지도를 받고 있어요';
		if (demoPlace) return `시연 장소: ${demoPlace}`;
		if (location.status === 'finding') {
			return location.slow ? '허용 창이 떴는지 확인해 주세요' : '내 위치를 찾고 있어요';
		}
		if (location.status === 'denied') return '위치가 꺼져 있어 가상 동네를 보여 드려요';
		if (location.status === 'unavailable') return '기기에서 위치를 알려 주지 않아요';
		return '';
	});
	let plainButton = $state(false);
	let helpOffered = $state(false);
	let pressTimer: ReturnType<typeof setTimeout> | undefined;
	const canAskLocation = $derived(
		!still &&
			demoPlace === null &&
			(mapState === 'virtual' || mapState === 'failed') &&
			location.status !== 'finding'
	);
	const needsLocationHelp = $derived(
		!still &&
			demoPlace === null &&
			(location.slow ||
				(helpOffered && location.status === 'off') ||
				location.status === 'denied' || location.status === 'unavailable')
	);
	/** 막힌 위치를 켜는 방법. 브라우저마다 메뉴가 다르다 */
	const locationSteps = (() => {
		const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
		const retry = '이 화면으로 돌아와 아래 "다시 확인"을 눌러요.';
		if (/iPhone|iPad/.test(ua)) {
			const app = /CriOS/.test(ua) ? 'Chrome' : 'Safari 웹 사이트';
			return [
				'설정 → 개인정보 보호 및 보안 → 위치 서비스를 켜요.',
				`같은 화면에서 ${app} → "앱을 사용하는 동안"을 골라요.`,
				retry
			];
		}
		if (/Android/.test(ua)) {
			return [
				'화면 위를 쓸어내려 휴대폰의 "위치"를 켜요.',
				'주소 왼쪽 아이콘 → 권한 → 위치 → 허용을 골라요.',
				retry
			];
		}
		return [
			'주소 왼쪽 아이콘을 눌러 위치를 켜요.',
			'안 되면 컴퓨터 설정의 위치 서비스에서 브라우저를 허용해요.',
			retry
		];
	})();

	function showRealTown(origin: LonLat) {
		if (!scene) return;
		if (!lastTown || lastTown.start !== origin || lastTown.state === 'failed') {
			lastTown = new RealTown(origin);
		}
		const town = lastTown;
		const show = () => {
			if (shownTown !== town) return;
			mapState = town.state === 'ready' ? 'real' : 'loading';
			if (town.state !== 'failed') return;
			showVirtualTown();
			mapState = 'failed';
		};
		shownTown = town;
		town.onState = show;
		show();
		scene.setTown(town);
	}
	let shownTown: RealTown | null = null;

	function showVirtualTown() {
		shownTown = null;
		mapState = 'virtual';
		scene?.setTown(virtualTown);
	}

	function askLocation() {
		location.pause();
		location.start();
	}

	/** 크롬의 위치 버튼으로 허용이나 거절을 골랐을 때, 그리고 위치를 받았을 때 온다 */
	function onLocationButton() {
		if (location.status !== 'on' && location.status !== 'finding') useMyLocation();
	}

	/** 눌렀는데 허용 창을 닫았거나 아무 일도 없으면 켜는 방법을 권한다 */
	function onLocationPressed() {
		clearTimeout(pressTimer);
		pressTimer = setTimeout(() => (helpOffered = location.status === 'off'), 5000);
	}

	/**
	 * 크롬은 글자가 잘 안 보이거나 가려진 위치 버튼을 눌러도 무시한다.
	 * 잠시 지나도 쓸 수 없는 상태면 보통 버튼으로 바꾼다.
	 */
	function watchLocationButton(node: HTMLElement) {
		const button = node as HTMLElement & { isValid?: boolean };
		let timer: ReturnType<typeof setTimeout> | undefined;
		const check = () => {
			clearTimeout(timer);
			if (!button.isValid) timer = setTimeout(() => (plainButton = !button.isValid), 4000);
		};
		check();
		node.addEventListener('validationstatuschange', check);
		return () => {
			clearTimeout(timer);
			node.removeEventListener('validationstatuschange', check);
		};
	}

	function useMyLocation() {
		sheet = null;
		if (demoPlace) {
			demoPlace = null;
			showVirtualTown();
		}
		location.pause();
		location.start();
	}

	function useVirtual() {
		location.turnOff();
		demoPlace = null;
		showVirtualTown();
	}

	function useDemoPlace(place: (typeof DEMO_PLACES)[number]) {
		location.pause();
		demoPlace = place.label;
		showRealTown(place);
		sheet = null;
	}

	function setGait(next: Gait) {
		gait = next;
		if (scene) scene.demoGait = next;
	}

	$effect(() => {
		// 3D 화면이 아직 없어도 시간대를 지켜보도록 먼저 읽는다
		const now = dayTime;
		scene?.setDayTime(now);
	});

	async function wear(id: OutfitId) {
		outfit = id;
		saveOutfit(id);
		try {
			await trainer?.wear(id);
		} catch (error) {
			console.warn('옷을 불러오지 못했습니다', error);
			return;
		}
		if (scene && outfit === id) portrait = scene.portrait();
	}

	function openWardrobe() {
		trainer?.wave();
		sheet = 'wardrobe';
	}

	/** 건물로 다가가는 동안 다른 버튼을 눌러도 한 곳만 열린다 */
	async function open(target: HomeTarget, landmark?: LandmarkId) {
		if (leaving) return;
		leaving = true;
		sheet = null;
		if (landmark && scene && !prefersReducedMotion.current) await scene.approach(landmark);
		onOpen(target);
	}

	onMount(() => {
		let gone = false;
		const tick = setInterval(() => (clock = dayTimeAt(new Date())), 60_000);
		try {
			scene = new HomeScene(canvas!, (spots) => {
				for (const { id, x, y, opacity } of spots) {
					const el = spotButtons[id];
					if (!el) continue;
					el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
					el.style.opacity = String(opacity);
				}
			});
			scene.setDayTime(dayTime);
		} catch (error) {
			console.warn('3D 화면을 쓸 수 없습니다', error);
			still = true;
			ready = true;
		}
		if (scene) {
			loadTrainer((ratio) => (progress = ratio)).then(
				async (model) => {
					await model.wear(outfit).catch(() => {});
					if (gone || !scene) return;
					trainer = model;
					scene.setTrainer(model);
					await scene.prepare().catch(() => {});
					if (gone || !scene) return;
					portrait = scene.portrait();
					model.wave();
					ready = true;
					if (!document.hidden) scene.start();
				},
				(error) => {
					console.warn('트레이너를 불러오지 못했습니다', error);
					if (gone) return;
					scene?.dispose();
					scene = null;
					still = true;
					ready = true;
				}
			);
			void location.resume();
		}
		const onVisibility = () => {
			if (document.hidden) {
				scene?.stop();
				location.pause();
			} else {
				if (ready) scene?.start();
				if (scene && !demoPlace) void location.resume();
			}
		};
		document.addEventListener('visibilitychange', onVisibility);
		return () => {
			gone = true;
			clearInterval(tick);
			document.removeEventListener('visibilitychange', onVisibility);
			location.dispose();
			clearTimeout(pressTimer);
			if (lastTown) lastTown.onState = () => {};
			scene?.dispose();
			scene = null;
		};
	});

	let drag: { id: number; x: number; y: number; moved: number } | null = null;
	function onPointerDown(e: PointerEvent) {
		// 두 손가락으로 누르면 첫 손가락만 따라간다
		if (drag) return;
		drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
		canvas?.setPointerCapture(e.pointerId);
	}
	function onPointerMove(e: PointerEvent) {
		if (drag?.id !== e.pointerId) return;
		const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
		drag = { ...drag, x: e.clientX, y: e.clientY, moved: drag.moved + Math.abs(dx) + Math.abs(dy) };
		if (drag.moved > 6) scene?.look(dx, dy);
	}
	let dragged = false;
	function onPointerUp(e: PointerEvent) {
		if (drag?.id !== e.pointerId) return;
		dragged = drag.moved > 6;
		drag = null;
	}
	// 손을 뗄 때 창을 열면 뒤이어 오는 클릭이 새로 뜬 창의 바깥을 눌러 바로 닫힌다. 그래서 클릭에서 연다
	function onTap(e: MouseEvent) {
		if (dragged || !canvas) return;
		const box = canvas.getBoundingClientRect();
		if (scene?.hitsTrainer(e.clientX - box.left, e.clientY - box.top)) openWardrobe();
	}
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && (sheet = null)} />

<div class="home" data-time={dayTime} class:still>
	{#if still}
		<img class="still-trainer" src={trainerStill} alt="트레이너" />
	{:else}
		<canvas
			bind:this={canvas}
			aria-label="동네 지도 위의 트레이너"
			onpointerdown={onPointerDown}
			onpointermove={onPointerMove}
			onpointerup={onPointerUp}
			onclick={onTap}
			onpointercancel={() => (drag = null)}
		></canvas>
	{/if}

	<div class="top">
		<button type="button" class="glass me" onclick={openWardrobe} aria-label="트레이너 꾸미기">
			<span class="face">
				{#if portrait}
					<img src={portrait} alt="" />
				{:else if still}
					<img class="cut" src={trainerStill} alt="" />
				{/if}
			</span>
			<span class="who">
				<strong>Lv.{collectionStore.trainerLevel} {collectionStore.trainerTitle}</strong>
				<span class="xp"><i style:width="{collectionStore.levelProgress.progressPercent}%"></i></span>
			</span>
		</button>
		<div class="purse">
			<span class="glass">더스트 <strong>{collectionStore.craftDust}✦</strong></span>
			<span class="glass">팩 티켓 <strong>{collectionStore.packCredits}장</strong></span>
			<button type="button" class="glass gear" aria-label="메인화면 설정" onclick={() => (sheet = 'settings')}>
				⚙
			</button>
		</div>
	</div>

	{#each LANDMARKS as { id, label, target } (id)}
		<button
			type="button"
			class="spot {id}"
			bind:this={spotButtons[id]}
			onclick={() => open(target, id)}
		>
			<b>{label}</b>
		</button>
	{/each}

	<div class="low">
		<div class="place" role="status">
			{#if notice}<span class="glass">{notice}</span>{/if}
			{#if canAskLocation}
				{#if hasLocationButton && ready && !plainButton}
					<div class="ask">
						<svelte:element
							this={'geolocation'}
							class="locate chrome"
							accuracymode="precise"
							lang="ko"
							onlocation={onLocationButton}
							onpromptaction={onLocationButton}
							onpromptdismiss={() => (helpOffered = true)}
							onclick={onLocationPressed}
							role="button"
							tabindex="0"
							{@attach watchLocationButton}
						></svelte:element>
					</div>
				{:else}
					<button type="button" class="locate" onclick={askLocation}>
						{location.status === 'off' && mapState !== 'failed' ? '내 위치로 보기' : '다시 찾기'}
					</button>
				{/if}
			{/if}
			{#if needsLocationHelp}
				<button type="button" class="glass help" onclick={() => (sheet = 'location')}>켜는 방법</button>
			{/if}
		</div>
		<nav class="fan" aria-label="카드 메뉴">
			{#each CARDS as { id, label } (id)}
				<button type="button" onclick={() => open(id)}>
					<HomeCardArt {id} />
					<b>{label}</b>
				</button>
			{/each}
		</nav>
		{#if mapState === 'real'}
			<p class="credit">
				<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a>
				<a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">© OpenMapTiles</a>
				<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
			</p>
		{/if}
	</div>

	{#if sheet}
		<button type="button" class="shade" aria-label="닫기" onclick={() => (sheet = null)}></button>
		<section class="sheet" aria-label={sheet === 'wardrobe' ? '트레이너 꾸미기' : sheet === 'location' ? '위치 켜는 방법' : '메인화면 설정'}>
			<button type="button" class="close" aria-label="닫기" onclick={() => (sheet = null)}>✕</button>
			{#if sheet === 'wardrobe'}
				<h2>트레이너 꾸미기</h2>
				<div class="fits">
					{#each OUTFIT_IDS as id (id)}
						<button type="button" aria-pressed={outfit === id} onclick={() => wear(id)}>
							<i>{#each OUTFITS[id].colors as color (color)}<u style:background={color}></u>{/each}</i>
							{OUTFITS[id].name}
						</button>
					{/each}
				</div>
			{:else if sheet === 'location'}
				<h2>위치 켜는 방법</h2>
				<ol>
					{#each locationSteps as step (step)}<li>{step}</li>{/each}
				</ol>
				<div class="row">
					<button type="button" class="main" onclick={useMyLocation}>다시 확인</button>
				</div>
				<p>위치를 켜지 않아도 가상 동네에서 그대로 즐길 수 있어요.</p>
			{:else}
				<h2>메인화면 설정</h2>
				<h3>지도</h3>
				<div class="row">
					<button type="button" aria-pressed={location.status === 'on'} onclick={useMyLocation}>
						내 위치
					</button>
					<button type="button" aria-pressed={mapState === 'virtual'} onclick={useVirtual}>가상 동네</button>
				</div>
				<p>위치는 저장하지 않고, 지도를 그릴 때만 써요.</p>
				<h3>트레이너</h3>
				<div class="row">
					<button type="button" onclick={onOpenLab}>🥼 오박사 연구소</button>
				</div>
				<h3>시연: 팩</h3>
				<div class="row">
					<button type="button" onclick={onOpenGodPack}>✨ 갓팩 체험 개봉</button>
				</div>
				<h3>시연: 장소</h3>
				<div class="row">
					{#each DEMO_PLACES as place (place.label)}
						<button type="button" aria-pressed={demoPlace === place.label} onclick={() => useDemoPlace(place)}>
							{place.label}
						</button>
					{/each}
				</div>
				<h3>시연: 움직임</h3>
				<div class="row">
					{#each GAITS as { id, label } (id)}
						<button type="button" aria-pressed={gait === id} onclick={() => setGait(id)}>{label}</button>
					{/each}
				</div>
				<h3>시연: 시간</h3>
				<div class="row">
					{#each DAY_TIMES as { id, label } (id)}
						<button type="button" aria-pressed={chosenTime === id} onclick={() => (chosenTime = id)}>{label}</button>
					{/each}
				</div>
			{/if}
		</section>
	{/if}

	{#if !ready}
		<div class="loading" role="status">
			<strong>트레이너가 오고 있어요</strong>
			<i><u style:width="{3 + progress * 97}%"></u></i>
		</div>
	{/if}
</div>

<style>
	.home {
		--ink: #14324a;
		--panel: #ffffffd9;
		--sheet: #f6fbfcf5;
		--line: #fff;
		--soft: #4b6b80;
		--hot: #f0762b;
		position: fixed;
		inset: 0;
		z-index: 10;
		overflow: hidden;
		color: var(--ink);
		font-size: 0.94rem;
		font-weight: 700;
		line-height: 1.4;
		background: linear-gradient(#56bdea, #cdeff5 38%, #a9dbe6);
		user-select: none;
		-webkit-user-select: none;
		-webkit-tap-highlight-color: transparent;
	}
	.home[data-time='dusk'] {
		--ink: #3d2145;
		--panel: #fff3eae6;
		--sheet: #fff3eaf5;
		--soft: #7a5674;
		background: linear-gradient(#f07d78, #ffd49a 38%, #c77f9d);
	}
	.home[data-time='night'] {
		--ink: #eef4ff;
		--panel: #1a2450e0;
		--sheet: #1a2450f5;
		--line: #5f7fd0;
		--soft: #b5c4ea;
		background: linear-gradient(#16245c, #3f4f9e 38%, #1f3172);
	}
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		touch-action: none;
	}
	button {
		font: inherit;
		color: inherit;
		border: 0;
		padding: 0;
		background: none;
		cursor: pointer;
		touch-action: manipulation;
	}
	button:focus-visible {
		outline: 3px solid var(--hot);
		outline-offset: 3px;
	}
	.glass {
		background: var(--panel);
		border: 1.5px solid var(--line);
		box-shadow: 0 6px 18px #0b264024;
	}

	.top {
		position: absolute;
		inset: calc(12px + env(safe-area-inset-top)) 12px auto;
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 8px;
		pointer-events: none;
	}
	.top button {
		pointer-events: auto;
	}
	.me {
		display: flex;
		align-items: center;
		gap: 9px;
		min-width: 0;
		border-radius: 28px;
		padding: 5px 16px 5px 5px;
		text-align: left;
	}
	.face {
		flex: none;
		width: 44px;
		height: 44px;
		border-radius: 50%;
		overflow: hidden;
		border: 2px solid #fff;
		background: #14808c;
	}
	.face img {
		display: block;
		width: 100%;
		height: 100%;
	}
	.face .cut {
		width: 150%;
		height: auto;
		margin-left: -25%;
	}
	.who {
		min-width: 0;
	}
	.who strong {
		display: block;
		font-weight: 900;
		font-size: 0.88rem;
	}
	.xp {
		display: block;
		width: 92px;
		height: 7px;
		margin-top: 4px;
		border-radius: 4px;
		overflow: hidden;
		background: #0b264026;
	}
	[data-time='night'] .xp {
		background: #ffffff33;
	}
	.xp i {
		display: block;
		height: 100%;
		border-radius: 4px;
		background: var(--hot);
	}
	.purse {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 6px;
		flex: none;
	}
	.purse span {
		border-radius: 16px;
		padding: 3px 12px;
		font-size: 0.82rem;
	}
	.purse strong {
		font-weight: 900;
	}
	.gear {
		width: 44px;
		height: 44px;
		border-radius: 50%;
		font-size: 1.2rem;
	}

	.spot {
		position: absolute;
		left: 0;
		top: 0;
		width: 118px;
		margin: -22px 0 0 -59px;
		text-align: center;
	}
	.spot b {
		display: inline-block;
		border-radius: 22px;
		border: 2px solid #fff;
		padding: 8px 15px;
		font-size: 0.92rem;
		font-weight: 900;
		line-height: 1.2;
		color: #fff;
		background: #d9483b;
		box-shadow:
			0 4px 0 #96271d,
			0 12px 20px #0b264040;
	}
	.spot.shop b {
		background: #14808c;
		box-shadow:
			0 4px 0 #0b525b,
			0 12px 20px #0b264040;
	}
	.spot:active b {
		translate: 0 4px;
	}

	.low {
		position: absolute;
		inset: auto 0 0;
		height: 190px;
		pointer-events: none;
	}
	.place {
		position: absolute;
		/* 카드 메뉴에 가려지면 크롬의 위치 버튼이 눌리지 않는다 */
		z-index: 1;
		left: 12px;
		right: 12px;
		bottom: 122px;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-items: center;
		gap: 6px;
	}
	.place span {
		border-radius: 16px;
		padding: 5px 13px;
		font-size: 0.82rem;
		text-align: center;
	}
	/* 크롬의 위치 버튼은 pointer-events를 직접 정할 수 없고 물려받는다 */
	.ask {
		pointer-events: auto;
	}
	.locate {
		pointer-events: auto;
		min-height: 40px;
		padding: 0 18px;
		border-radius: 20px;
		border: 2px solid #fff;
		font-size: 0.9rem;
		font-weight: 900;
		color: #fff;
		background: var(--hot);
		box-shadow: 0 6px 16px #0b264040;
	}
	/* 브라우저가 그리는 버튼이라 정해진 범위 안에서만 꾸밀 수 있다 */
	.locate.chrome {
		/* 글자와 배경의 명암비가 3보다 낮으면 눌리지 않는다 */
		background: #c2410c;
		font-size: 15px;
		font-weight: 700;
		padding: 0 16px;
		height: 40px;
	}
	.help {
		pointer-events: auto;
		min-height: 40px;
		padding: 0 16px;
		border-radius: 20px;
		font-size: 0.86rem;
	}
	.sheet ol {
		margin: 0 0 16px;
		padding-left: 1.3em;
		display: grid;
		gap: 9px;
	}
	.row .main {
		background: var(--hot);
		border-color: #fff;
		color: #fff;
	}
	.fan button {
		position: absolute;
		left: calc(50% - 44px);
		bottom: -30px;
		width: 88px;
		height: 125px;
		pointer-events: auto;
		overflow: hidden;
		border-radius: 13px;
		border: 3px solid #fff;
		box-shadow: 0 8px 20px #0b264055;
		transform-origin: 50% 130%;
		transform: translate(var(--x), var(--y)) rotate(var(--r));
		transition: transform 0.2s cubic-bezier(0.2, 0.9, 0.3, 1.3);
		--x: 0px;
		--y: -10px;
		--r: 0deg;
	}
	.fan button:first-child {
		--x: max(-90px, 56px - 50vw);
		--y: 0px;
		--r: -9deg;
	}
	.fan button:last-child {
		--x: min(90px, 50vw - 56px);
		--y: 0px;
		--r: 9deg;
	}
	.fan button:active {
		transform: translate(var(--x), calc(var(--y) - 16px)) rotate(var(--r));
	}
	.fan b {
		position: absolute;
		inset: 8px 0 auto;
		text-align: center;
		font-size: 0.84rem;
		font-weight: 900;
		line-height: 1.1;
		color: #fff;
	}
	.credit {
		position: absolute;
		right: 6px;
		bottom: 2px;
		margin: 0;
		padding: 1px 6px;
		border-radius: 6px;
		font-size: 0.66rem;
		font-weight: 500;
		background: #ffffffd9;
		pointer-events: auto;
	}
	.credit a {
		color: #14324a;
	}

	.shade {
		position: absolute;
		inset: 0;
		width: 100%;
	}
	.sheet {
		position: absolute;
		inset: auto 0 0;
		max-width: 560px;
		max-height: 72%;
		overflow-y: auto;
		margin: 0 auto;
		padding: 18px 18px calc(22px + env(safe-area-inset-bottom));
		border-radius: 24px 24px 0 0;
		border-top: 2px solid var(--line);
		background: var(--sheet);
		animation: up 0.28s cubic-bezier(0.2, 0.85, 0.3, 1);
	}
	@keyframes up {
		from {
			transform: translateY(100%);
		}
	}
	.sheet h2 {
		margin: 0 48px 12px 0;
		font-size: 1.3rem;
		font-weight: 900;
	}
	.sheet h3 {
		margin: 14px 0 7px;
		font-size: 0.84rem;
		color: var(--soft);
	}
	.sheet p {
		margin: 7px 0 0;
		font-size: 0.82rem;
		font-weight: 500;
		color: var(--soft);
	}
	.close {
		position: absolute;
		right: 10px;
		top: 10px;
		width: 44px;
		height: 44px;
		font-size: 1.2rem;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 7px;
	}
	.row button {
		min-height: 42px;
		padding: 0 15px;
		border-radius: 21px;
		background: #ffffff80;
		border: 1.5px solid #0b264026;
	}
	.fits {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 9px;
	}
	.fits button {
		border-radius: 14px;
		padding: 11px 4px;
		border: 2.5px solid transparent;
		background: #ffffff80;
		font-size: 0.86rem;
	}
	[data-time='night'] :is(.row, .fits) button {
		background: #ffffff1f;
	}
	.fits i {
		display: flex;
		width: 66px;
		height: 30px;
		margin: 0 auto 7px;
		border-radius: 9px;
		overflow: hidden;
	}
	.fits u {
		flex: 1;
	}
	.row button[aria-pressed='true'] {
		background: var(--hot);
		border-color: #fff;
		color: #fff;
	}
	.fits button[aria-pressed='true'] {
		border-color: var(--hot);
	}

	.loading {
		position: absolute;
		inset: 0;
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 14px;
		color: #14324a;
		background: linear-gradient(#5cbbe0, #d8f1ee);
	}
	.loading strong {
		font-size: 1.4rem;
		font-weight: 900;
	}
	.loading i {
		width: 220px;
		height: 12px;
		border-radius: 6px;
		overflow: hidden;
		background: #ffffff8c;
	}
	.loading u {
		display: block;
		height: 100%;
		border-radius: 6px;
		background: #f0762b;
	}

	/* 3D를 쓸 수 없을 때 */
	.still-trainer {
		position: absolute;
		left: 50%;
		bottom: 200px;
		height: min(52%, 420px);
		transform: translateX(-50%);
	}
	.still .spot {
		left: calc(50% - 116px);
		top: 58%;
	}
	.still .spot.shop {
		left: calc(50% + 116px);
	}

	@media (max-height: 640px) {
		.fan button {
			bottom: -52px;
		}
		.place {
			bottom: 94px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.sheet {
			animation: none;
		}
		.fan button {
			transition: none;
		}
	}
</style>
