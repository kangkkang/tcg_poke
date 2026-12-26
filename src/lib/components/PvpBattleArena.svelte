<script lang="ts">
	import { onMount } from 'svelte';
	import TacticalArenaController from './battle/TacticalArenaController.svelte';
	import { ATTACK_HIT_MS } from './battle/fx/fx-presets';
	import { BATTLE_DEMO_CARDS, loadDemoTrainer } from '#lib/domain/battle-demo-cards';
	import { TRAINER_NAMES } from './battle/fx/trainer-presets';
	import type { PlayerId } from '#lib/domain/battle-engine';
	import {
		TACTICAL_FIELD_CARDS,
		TACTICAL_TRAP_CARDS,
		type TacticalCard
	} from '#lib/domain/tactical-catalog';
	import { TACTICAL_ARCHETYPES } from '#lib/domain/tactical-decks';
	import type { BattleLeagueId, TcgCard } from '#lib/domain/types';
	import { collectionStore } from '#lib/services/collection-store.svelte';
	import {
		getCardVfxDurationMs,
		resolveCardElement,
		type AttackMotionVfxEvent,
		type CardPlayVfxEvent,
		type CardPlayVfxKind,
		type StadiumThemeId
	} from './battle/battle-vfx';

	interface Props {
		/** 아레나에 들어오기 전 화면으로 돌아간다 */
		onExit: () => void;
		onOpenLab?: () => void;
		onOpenDeckBuilder?: () => void;
	}

	let { onExit, onOpenLab, onOpenDeckBuilder }: Props = $props();

	type DeviceOverride = 'auto' | 'pc' | 'mobile';
	type MatchMode = 'online-sim' | 'local-pvp';

	let mode = $state<MatchMode>('online-sim');
	const selectedLeague: BattleLeagueId = 'rookie20';
	let deviceOverride = $state<DeviceOverride>('auto');
	let stadiumTheme = $state<StadiumThemeId>('auto');
	let viewportWidth = $state(1280);
	let landscape = $state(true);

	let cardVfx = $state<CardPlayVfxEvent | null>(null);
	let attackVfx = $state<AttackMotionVfxEvent | null>(null);
	let isAttackAnimating = $state(false);
	let cardTimer: ReturnType<typeof setTimeout> | null = null;
	let fxSeq = 1;
	let tacticalCtrl = $state<ReturnType<typeof TacticalArenaController> | null>(null);
	let menuOpen = $state(false);
	let holoProjection = $state(true);
	let demoFieldCard = $state<TacticalCard | null>(null);

	// 시연 연출의 실제 대상(슬롯·이름)은 TacticalArenaController가 현재 선택된 포켓몬으로 채운다
	const VIEWER: PlayerId = 'p1';

	const HOLO_DEMO_FIELDS: { emoji: string; shortLabel: string; card: TacticalCard }[] = [
		{ emoji: '🌋', shortLabel: '홍련섬 체육관', card: TACTICAL_FIELD_CARDS[0] },
		{ emoji: '🌊', shortLabel: '블루시티 체육관', card: TACTICAL_FIELD_CARDS[1] },
		{ emoji: '⚡', shortLabel: '갈색시티 체육관', card: TACTICAL_FIELD_CARDS[2] },
		{ emoji: '🔮', shortLabel: '노랑시티 체육관', card: TACTICAL_FIELD_CARDS[3] },
		{ emoji: '🌿', shortLabel: '무지개시티 체육관', card: TACTICAL_FIELD_CARDS[4] }
	];

	function triggerCardVfx(
		kind: CardPlayVfxKind,
		actor: PlayerId,
		card: TcgCard,
		headline: string,
		subline: string,
		overrideElement?: string,
		extra?: {
			stadiumTheme?: StadiumThemeId;
		}
	) {
		if (cardTimer) clearTimeout(cardTimer);
		fxSeq += 1;
		const durationMs = getCardVfxDurationMs(kind);
		cardVfx = {
			id: `cvfx-${fxSeq}`,
			kind,
			actor,
			card,
			element: overrideElement ?? resolveCardElement(card),
			headline,
			subline,
			stadiumTheme: extra?.stadiumTheme,
			durationMs
		};
		cardTimer = setTimeout(() => {
			cardVfx = null;
		}, durationMs);
	}

	function previewHoloField(fieldCard: TacticalCard) {
		const theme = fieldCard.tactical.stadiumTheme;
		if (theme) stadiumTheme = theme;
		demoFieldCard = fieldCard;
		triggerCardVfx(
			'field-deploy',
			VIEWER,
			fieldCard,
			`🏟️ 공유 필드 [${fieldCard.name}] 전개!`,
			fieldCard.tactical.fieldEffect ?? '스타디움 홀로그램 도메인 확장',
			fieldCard.tactical.fieldElement,
			{ stadiumTheme: theme }
		);
	}

	function previewDemoAttack(element: string, attackName: string, dmg: number, crit = false) {
		if (isAttackAnimating) return;
		fxSeq += 1;
		const eventId = `demo-atk-${fxSeq}`;
		isAttackAnimating = true;
		cardVfx = null;
		attackVfx = {
			id: eventId,
			phase: 'windup',
			attacker: VIEWER,
			element,
			attackName,
			attackerName: '내 포켓몬',
			defenderName: '상대 포켓몬',
			attackerInstanceId: '',
			defenderInstanceId: '',
			damage: dmg,
			hitWeakness: crit,
			isKo: false
		};
		setTimeout(() => {
			if (attackVfx?.id === eventId) attackVfx = { ...attackVfx, phase: 'impact' };
			setTimeout(() => {
				if (attackVfx?.id === eventId) attackVfx = null;
				isAttackAnimating = false;
			}, 860);
		}, ATTACK_HIT_MS);
	}

	onMount(() => {
		const updateViewport = () => {
			viewportWidth = window.innerWidth;
			landscape = window.innerWidth > window.innerHeight * 1.2;
		};
		updateViewport();
		window.addEventListener('resize', updateViewport);
		// 아레나 뒤의 페이지가 함께 스크롤되지 않게 잠근다
		window.scrollTo(0, 0);
		document.documentElement.classList.add('arena-open');
		return () => {
			window.removeEventListener('resize', updateViewport);
			document.documentElement.classList.remove('arena-open');
		};
	});

	const isMobileLayout = $derived(
		deviceOverride === 'mobile' || (deviceOverride === 'auto' && viewportWidth < 900 && !landscape)
	);

	function startMatch(nextMode: MatchMode) {
		mode = nextMode;
		cardVfx = null;
		attackVfx = null;
		isAttackAnimating = false;
		tacticalCtrl?.restartMatch();
	}

	const myDeck = $derived(collectionStore.getPlayableCardsForLeague('rookie20'));

	const EMOTES = ['🔥 잘 부탁해!', '⚡ 멋진 수야!', '😱 앗 실수!', '🏆 지지 않아!'];
	const DEVICES: { id: DeviceOverride; label: string }[] = [
		{ id: 'auto', label: '자동' },
		{ id: 'pc', label: 'PC' },
		{ id: 'mobile', label: '휴대폰' }
	];
	const STADIUMS: { id: StadiumThemeId; label: string }[] = [
		{ id: 'auto', label: '자동' },
		{ id: 'volcano', label: '🌋 홍련섬' },
		{ id: 'cyber-thunder', label: '⚡ 갈색시티' },
		{ id: 'astral-shrine', label: '🔮 노랑시티' },
		{ id: 'emerald-grove', label: '🌿 무지개시티' },
		{ id: 'abyss-colosseum', label: '🌊 블루시티' }
	];
	const DEMO_ATTACKS: [label: string, element: string, name: string, damage: number, crit: boolean][] = [
		['🔥 불꽃', 'Fire', '홍련의 폭풍', 200, false],
		['⚡ 번개', 'Lightning', '10만볼트', 180, true],
		['🔮 초', 'Psychic', '사이코 드라이브', 150, false],
		['💧 물', 'Water', '하이드로 펌프', 140, true],
		['🌿 풀', 'Grass', '솔라빔 참격', 130, false],
		['🥊 격투', 'Fighting', '메테오 정권', 160, true],
		['🌑 악', 'Darkness', '어둠의 발톱', 120, false],
		['⚙️ 강철', 'Metal', '강철 칼날', 120, false]
	];

	/** 진행 중인 경기를 버리는 일. 그만둘지 물은 뒤에 한다 */
	let pendingLeave = $state.raw<(() => void) | null>(null);

	function leaveMatch(action: () => void) {
		menuOpen = false;
		if (tacticalCtrl?.isMatchRunning()) pendingLeave = action;
		else action();
	}

	function confirmLeave() {
		const action = pendingLeave;
		pendingLeave = null;
		if (mode === 'online-sim') collectionStore.recordForfeit();
		action?.();
	}

	function openLab() {
		tacticalCtrl?.restartMatch();
		onOpenLab?.();
	}

	/** 창을 닫고 실행해 판 위의 결과가 바로 보이게 한다 */
	function run(action: () => void) {
		menuOpen = false;
		action();
	}

	async function demoTrainer(name: string) {
		const card = await loadDemoTrainer(name);
		if (card) tacticalCtrl?.demoTrainer(card);
	}
</script>

<svelte:window onkeydown={(e) => {
		if (e.key !== 'Escape') return;
		menuOpen = false;
		pendingLeave = null;
	}} />

<section class="arena-screen" class:framed={deviceOverride === 'mobile' && viewportWidth >= 900}>
	<TacticalArenaController
		bind:this={tacticalCtrl}
		leagueId={selectedLeague}
		{mode}
		{isMobileLayout}
		stadiumId={stadiumTheme}
		{holoProjection}
		previewFieldCard={demoFieldCard}
		showcaseCardVfx={cardVfx}
		showcaseAttackVfx={attackVfx}
		covered={menuOpen || pendingLeave !== null || collectionStore.inspectedCard !== null}
		onExit={() => leaveMatch(onExit)}
		onOpenMenu={() => (menuOpen = true)}
		onInspectCard={(c) => collectionStore.inspect(c, 'battle')}
		onCompleteMatchReward={(won) => collectionStore.recordBattleOutcome(selectedLeague, won)}
	/>

	{#if pendingLeave}
		<div class="leave-layer">
			<div class="leave" role="alertdialog" aria-modal="true" aria-labelledby="leave-title">
				<h2 id="leave-title">경기를 그만둘까요?</h2>
				<p>
					{mode === 'online-sim'
						? '지금 그만두면 패배로 기록되고 경험치를 받지 못합니다.'
						: '지금까지 진행한 경기가 사라집니다.'}
				</p>
				<div class="leave-actions">
					<button type="button" class="stay" onclick={() => (pendingLeave = null)}>계속하기</button>
					<button type="button" class="quit" onclick={confirmLeave}>그만두기</button>
				</div>
			</div>
		</div>
	{/if}

	{#if menuOpen}
		<div class="menu-layer">
			<button type="button" class="menu-dim" aria-label="설정 닫기" onclick={() => (menuOpen = false)}
			></button>
			<div class="menu" role="dialog" aria-modal="true" aria-label="아레나 설정">
				<div class="menu-head">
					<h2>아레나 설정</h2>
					<button type="button" class="close" aria-label="닫기" onclick={() => (menuOpen = false)}
						>✕</button
					>
				</div>

				<h3>대전</h3>
				<div class="chips">
					<button
						type="button"
						class:active={mode === 'online-sim'}
						onclick={() => leaveMatch(() => startMatch('online-sim'))}>유저 매칭</button
					>
					<button
						type="button"
						class:active={mode === 'local-pvp'}
						onclick={() => leaveMatch(() => startMatch('local-pvp'))}>2인 대전</button
					>
					<button type="button" onclick={() => leaveMatch(() => startMatch(mode))}>새 매치</button>
				</div>

				<h3>덱</h3>
				<div class="chips">
					{#if myDeck.ready}
						<button type="button" onclick={() => leaveMatch(() => tacticalCtrl?.restartMatch('my-deck'))}>
							{myDeck.deckName}으로 새 매치
						</button>
					{/if}
					{#if onOpenDeckBuilder}
						<button type="button" onclick={() => leaveMatch(onOpenDeckBuilder)}>덱 구성 편집</button>
					{/if}
					{#if onOpenLab}
						<button type="button" onclick={() => leaveMatch(openLab)}>오박사 스타터 선택</button>
					{/if}
					<button type="button" onclick={() => run(() => tacticalCtrl?.openCatalog())}>카드 도감</button>
				</div>

				{#if !isMobileLayout}
					<h3>연습용 덱으로 새 매치</h3>
					<div class="chips">
						{#each TACTICAL_ARCHETYPES.filter((a) => a.id !== 'my-deck') as arch (arch.id)}
							<button type="button" onclick={() => leaveMatch(() => tacticalCtrl?.restartMatch(arch.id))}>
								{arch.name}
							</button>
						{/each}
					</div>
					<h3>이모트</h3>
					<div class="chips">
						{#each EMOTES as emote (emote)}
							<button type="button" onclick={() => run(() => tacticalCtrl?.sendEmote(emote))}>
								{emote}
							</button>
						{/each}
					</div>
				{/if}

				<h3>화면</h3>
				<div class="chips">
					{#each DEVICES as d (d.id)}
						<button
							type="button"
							class:active={deviceOverride === d.id}
							onclick={() => (deviceOverride = d.id)}>{d.label}</button
						>
					{/each}
					<button
						type="button"
						class:active={holoProjection}
						aria-pressed={holoProjection}
						onclick={() => (holoProjection = !holoProjection)}
					>
						3D 홀로그램 {holoProjection ? '켜짐' : '꺼짐'}
					</button>
				</div>

				<h3>배경</h3>
				<div class="chips">
					{#each STADIUMS as st (st.id)}
						<button
							type="button"
							class:active={stadiumTheme === st.id}
							onclick={() => (stadiumTheme = st.id)}>{st.label}</button
						>
					{/each}
				</div>

				<h3>시연: 공격</h3>
				<div class="chips">
					{#each DEMO_ATTACKS as [label, element, name, damage, crit] (element)}
						<button
							type="button"
							onclick={() => run(() => previewDemoAttack(element, name, damage, crit))}>{label}</button
						>
					{/each}
				</div>

				<h3>시연: 함정</h3>
				<div class="chips">
					{#each TACTICAL_TRAP_CARDS as trap (trap.id)}
						<button type="button" onclick={() => run(() => tacticalCtrl?.demoTrap(trap))}>
							{trap.name}
						</button>
					{/each}
				</div>

				<h3>시연: 서포트와 아이템</h3>
				<div class="chips">
					{#each TRAINER_NAMES as name (name)}
						<button
							type="button"
							onclick={() => run(() => demoTrainer(name))}
							>{name}</button
						>
					{/each}
				</div>

				<h3>시연: 카드와 결과</h3>
				<div class="chips">
					<button
						type="button"
						onclick={() =>
							run(() =>
								triggerCardVfx('basic-summon', VIEWER, BATTLE_DEMO_CARDS.basic, '파이어 ex 소환!', '')
							)}>소환</button
					>
					<button
						type="button"
						onclick={() =>
							run(() =>
								triggerCardVfx(
									'evolution',
									VIEWER,
									BATTLE_DEMO_CARDS.evolution,
									'리자드 ▶ 리자몽 ex!',
									'프리즘 나선 진화 이펙트'
								)
							)}>진화</button
					>
					<button
						type="button"
						onclick={() =>
							run(() =>
								triggerCardVfx(
									'energy-attach',
									VIEWER,
									BATTLE_DEMO_CARDS.basic,
									'불꽃 에너지 차징!',
									'',
									'Fire'
								)
							)}>에너지</button
					>
					<button type="button" onclick={() => run(() => tacticalCtrl?.demoKnockout(false))}>기절</button>
					<button type="button" onclick={() => run(() => tacticalCtrl?.demoKnockout(true))}>ex 기절</button>
					<button type="button" onclick={() => run(() => tacticalCtrl?.demoResult(true))}>승리</button>
					<button type="button" onclick={() => run(() => tacticalCtrl?.demoResult(false))}>패배</button>
				</div>

				<h3>시연: 체육관 카드</h3>
				<div class="chips">
					{#each HOLO_DEMO_FIELDS as df (df.card.id)}
						<button
							type="button"
							class:active={demoFieldCard?.id === df.card.id}
							onclick={() => run(() => previewHoloField(df.card))}
						>
							{df.emoji}
							{df.shortLabel}
						</button>
					{/each}
				</div>
			</div>
		</div>
	{/if}
</section>

<style>
	.arena-screen {
		position: fixed;
		inset: 0;
		z-index: 50;
		overflow: clip;
		background: #050914;
		container-type: size;
	}
	.arena-screen.framed {
		inset: 0;
		width: 412px;
		height: min(100%, 892px);
		margin: auto;
		border-radius: 26px;
		box-shadow:
			0 0 0 6px #1e293b,
			0 0 0 100vmax #050914;
	}
	/* 끌어도 판과 주소창이 움직이지 않게 한다. 긴 창은 스스로 스크롤한다 */
	.arena-screen {
		touch-action: none;
	}
	:global(html.arena-open),
	:global(html.arena-open body) {
		height: 100%;
		min-height: 0;
		overflow: hidden;
		overscroll-behavior: none;
	}
	.leave-layer {
		position: absolute;
		inset: 0;
		z-index: 260;
		display: grid;
		place-items: center;
		padding: 1rem;
		background: rgba(3, 7, 18, 0.72);
	}
	.leave {
		width: min(360px, 100%);
		padding: 1.5rem 1.3rem 1.3rem;
		border-radius: 22px;
		background: #141d33;
		color: #f8fafc;
		text-align: center;
	}
	.leave h2 {
		margin: 0;
		font-size: 1.35rem;
		font-weight: 900;
	}
	.leave p {
		margin: 0.6rem 0 1.3rem;
		font-size: 0.98rem;
		line-height: 1.5;
		color: #cbd5e1;
		word-break: keep-all;
	}
	.leave-actions {
		display: grid;
		grid-template-columns: 1.4fr 1fr;
		gap: 0.6rem;
	}
	.leave-actions button {
		min-height: 52px;
		border: none;
		border-radius: 14px;
		font-size: 1.02rem;
		font-weight: 900;
		cursor: pointer;
	}
	.stay {
		background: #facc15;
		color: #1c1503;
	}
	.quit {
		background: #3b2331;
		color: #fca5a5;
	}
	.menu-layer {
		position: absolute;
		inset: 0;
		z-index: 250;
		display: flex;
		justify-content: flex-end;
	}
	.menu-dim {
		position: absolute;
		inset: 0;
		border: none;
		background: rgba(3, 7, 18, 0.6);
		cursor: default;
	}
	.menu {
		position: relative;
		width: min(400px, 88%);
		padding: 0 1rem calc(1.5rem + env(safe-area-inset-bottom));
		overflow-y: auto;
		overscroll-behavior: contain;
		background: #0d1424;
		color: #f8fafc;
	}
	.menu-head {
		position: sticky;
		top: 0;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: calc(0.7rem + env(safe-area-inset-top)) 0 0.5rem;
		background: #0d1424;
	}
	.menu h2 {
		margin: 0;
		font-size: 1.15rem;
	}
	.close {
		width: 44px;
		height: 44px;
		border: none;
		border-radius: 50%;
		background: rgba(255, 255, 255, 0.1);
		color: inherit;
		font-size: 1rem;
		cursor: pointer;
	}
	.menu h3 {
		margin: 1.1rem 0 0.5rem;
		font-size: 0.86rem;
		font-weight: 700;
		color: #aebbd0;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.45rem;
	}
	.chips button {
		min-height: 42px;
		padding: 0 0.9rem;
		border-radius: 12px;
		border: 1px solid rgba(255, 255, 255, 0.18);
		background: rgba(255, 255, 255, 0.06);
		color: inherit;
		font-size: 0.9rem;
		font-weight: 600;
		cursor: pointer;
	}
	.chips button:hover {
		background: rgba(255, 255, 255, 0.13);
	}
	.chips button.active {
		border-color: #facc15;
		background: #facc15;
		color: #1c1503;
	}
</style>
