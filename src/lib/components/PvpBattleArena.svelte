<script lang="ts">
	import { onMount } from 'svelte';
	import TacticalArenaController from './battle/TacticalArenaController.svelte';
	import { ATTACK_HIT_MS } from './battle/fx/fx-presets';
	import { BATTLE_DEMO_CARDS } from '#lib/domain/battle-demo-cards';
	import type { PlayerId } from '#lib/domain/battle-engine';
	import { LEAGUE_CONFIGS } from '#lib/domain/leveling-system';
	import {
		TACTICAL_FIELD_CARDS,
		TACTICAL_TRAP_CARDS,
		type TacticalCard
	} from '#lib/domain/tactical-catalog';
	import type { BattleLeagueId, TcgCard } from '#lib/domain/types';
	import { collectionStore } from '#lib/services/collection-store.svelte';
	import {
		getCardVfxDurationMs,
		resolveCardElement,
		type AttackMotionVfxEvent,
		type CardPlayVfxEvent,
		type CardPlayVfxKind,
		type StadiumThemeId,
		type TrapHoloTier
	} from './battle/battle-vfx';

	interface Props {
		onOpenLab?: () => void;
		onOpenDeckBuilder?: () => void;
	}

	let { onOpenLab, onOpenDeckBuilder }: Props = $props();

	type DeviceOverride = 'auto' | 'pc' | 'mobile';
	type MatchMode = 'online-sim' | 'local-pvp';

	let mode = $state<MatchMode>('online-sim');
	const selectedLeague: BattleLeagueId = 'rookie20';
	let deviceOverride = $state<DeviceOverride>('auto');
	let stadiumTheme = $state<StadiumThemeId>('auto');
	let viewportWidth = $state(1280);

	let cardVfx = $state<CardPlayVfxEvent | null>(null);
	let attackVfx = $state<AttackMotionVfxEvent | null>(null);
	let isAttackAnimating = $state(false);
	let cardTimer: ReturnType<typeof setTimeout> | null = null;
	let fxSeq = 1;
	let tacticalCtrl = $state<ReturnType<typeof TacticalArenaController> | null>(null);
	let holoProjection = $state(true);
	let demoFieldCard = $state<TacticalCard | null>(null);

	// 시연 연출의 실제 대상(슬롯·이름)은 TacticalArenaController가 현재 선택된 포켓몬으로 채운다
	const VIEWER: PlayerId = 'p1';

	const HOLO_DEMO_TRAPS = {
		normal:
			TACTICAL_TRAP_CARDS.find((c) => c.id === 'trap-veil-shield') ?? TACTICAL_TRAP_CARDS[0],
		rare:
			TACTICAL_TRAP_CARDS.find((c) => c.id === 'trap-mirror-coat-prism') ?? TACTICAL_TRAP_CARDS[1],
		ultra:
			TACTICAL_TRAP_CARDS.find((c) => c.id === 'trap-ultra-mirror-force') ??
			TACTICAL_TRAP_CARDS[TACTICAL_TRAP_CARDS.length - 1]
	};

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
			trapTier?: TrapHoloTier;
			trapTriggerLabel?: string;
			stadiumTheme?: StadiumThemeId;
		}
	) {
		if (cardTimer) clearTimeout(cardTimer);
		fxSeq += 1;
		const durationMs = getCardVfxDurationMs(kind, extra?.trapTier);
		cardVfx = {
			id: `cvfx-${fxSeq}`,
			kind,
			actor,
			card,
			element: overrideElement ?? resolveCardElement(card),
			headline,
			subline,
			trapTier: extra?.trapTier,
			trapTriggerLabel: extra?.trapTriggerLabel,
			stadiumTheme: extra?.stadiumTheme,
			durationMs
		};
		cardTimer = setTimeout(() => {
			cardVfx = null;
		}, durationMs);
	}

	function previewHoloTrap(tier: TrapHoloTier) {
		const card = HOLO_DEMO_TRAPS[tier];
		const tierLabel =
			tier === 'ultra' ? '👑 ACE 울트라 함정' : tier === 'rare' ? '💎 레어 함정' : '🪤 노말 함정';
		const triggerLabel =
			card.tactical.trapTrigger === 'on-attack'
				? '공격 반응 체인'
				: card.tactical.trapTrigger === 'on-summon'
					? '소환 반응 체인'
					: '프리체인 함정';
		triggerCardVfx(
			'trap-activate',
			VIEWER,
			card,
			`${tierLabel} [${card.name}] 발동!`,
			card.tactical.trapEffect ?? '3D 리버스 홀로 플립 발동',
			undefined,
			{ trapTier: tier, trapTriggerLabel: triggerLabel }
		);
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
		};
		updateViewport();
		window.addEventListener('resize', updateViewport);
		return () => window.removeEventListener('resize', updateViewport);
	});

	const isMobileLayout = $derived(
		deviceOverride === 'mobile' || (deviceOverride === 'auto' && viewportWidth < 900)
	);

	function startMatch(nextMode: MatchMode) {
		mode = nextMode;
		cardVfx = null;
		attackVfx = null;
		isAttackAnimating = false;
		tacticalCtrl?.restartMatch();
	}

	const playableMyDeckForLeague = $derived(
		collectionStore.getPlayableCardsForLeague('rookie20')
	);
</script>

<section class="pvp-wrapper">
	<!-- 20장 공식 아레나 & 출전 스타터/바인더 덱 바 -->
	<div class="league-tier-bar">
		<div class="arena-format-banner">
			<div>
				<span class="lg-title">{LEAGUE_CONFIGS.rookie20.title}</span>
				<small>
					20장 고정 규격 · 프라이즈 {LEAGUE_CONFIGS.rookie20.prizeCount}장 · {mode === 'local-pvp' ? '2인 대전은 EXP 없음' : `승리 +${LEAGUE_CONFIGS.rookie20.winExp} EXP`}
				</small>
			</div>
			<div class="deck-source-btns">
				{#if playableMyDeckForLeague.ready}
					<button
						type="button"
						class="active"
						onclick={() => {
							tacticalCtrl?.restartMatch('my-deck');
						}}
					>
						🎒 출전 중: {playableMyDeckForLeague.deckName}
					</button>
				{/if}
				{#if onOpenDeckBuilder}
					<button type="button" class="btn-lab-shortcut" onclick={onOpenDeckBuilder}>
						🃏 덱 구성 편집
					</button>
				{/if}
				{#if onOpenLab}
					<button type="button" class="btn-lab-shortcut" onclick={onOpenLab}>
						🥼 오박사 20장 스타터 선택
					</button>
				{/if}
			</div>
		</div>
	</div>

	<!-- Top Match & Device Switcher Control Bar -->
	<div class="arena-toolbar">
		<div class="mode-group">
			<button
				type="button"
				class:active={mode === 'online-sim'}
				onclick={() => startMatch('online-sim')}
			>
				🌐 실시간 유저 매칭 시뮬
			</button>
			<button
				type="button"
				class:active={mode === 'local-pvp'}
				onclick={() => startMatch('local-pvp')}
			>
				🤝 2인 직접 대전 (1P↔2P)
			</button>
			<button type="button" class="btn-restart" onclick={() => startMatch(mode)}>
				🔄 새 매치
			</button>
		</div>

		<div class="device-switcher">
			<span class="dev-label">화면 UX 비교:</span>
			<button
				type="button"
				class:active={deviceOverride === 'auto'}
				onclick={() => (deviceOverride = 'auto')}
			>
				자동 감지 ({viewportWidth < 900 ? '모바일' : 'PC'})
			</button>
			<button
				type="button"
				class:active={deviceOverride === 'pc'}
				onclick={() => (deviceOverride = 'pc')}
			>
				🖥️ PC 와이드 뷰
			</button>
			<button
				type="button"
				class:active={deviceOverride === 'mobile'}
				onclick={() => (deviceOverride = 'mobile')}
			>
				📱 핸드폰 세로 뷰
			</button>
		</div>
	</div>

	<!-- Stadium Backdrop Switcher & Instant Type-VFX Preview Bar  -->
	<div class="vfx-control-strip">
		<div class="holo-proto-bar">
			<span class="strip-label holo-badge">🧪 홀로그램 프로토타입 샘플:</span>
			<button
				type="button"
				class="proto-toggle"
				class:active={holoProjection}
				onclick={() => (holoProjection = !holoProjection)}
			>
				🔮 앞면 몬스터 3D 홀로그램: {holoProjection ? 'ON' : 'OFF'}
			</button>
			<span class="sep">|</span>
			<button type="button" class="proto-trap normal" onclick={() => previewHoloTrap('normal')}>
				🪤 노말 함정 발동
			</button>
			<button type="button" class="proto-trap rare" onclick={() => previewHoloTrap('rare')}>
				💎 레어 함정 발동
			</button>
			<button type="button" class="proto-trap ultra" onclick={() => previewHoloTrap('ultra')}>
				👑 ACE 울트라 함정
			</button>
			<span class="sep">|</span>
			{#each HOLO_DEMO_FIELDS as df (df.card.id)}
				<button
					type="button"
					class="proto-field"
					class:active={demoFieldCard?.id === df.card.id}
					onclick={() => previewHoloField(df.card)}
				>
					{df.emoji} {df.shortLabel} 부착
				</button>
			{/each}
		</div>

		<div class="stadium-picks">
			<span class="strip-label">🏟️ 배경 스킨:</span>
			{#each [
				{ id: 'auto', label: '✨ 자동 테마' },
				{ id: 'volcano', label: '🌋 홍련섬 체육관' },
				{ id: 'cyber-thunder', label: '⚡ 갈색시티 체육관' },
				{ id: 'astral-shrine', label: '🔮 노랑시티 체육관' },
				{ id: 'emerald-grove', label: '🌿 무지개시티 체육관' },
				{ id: 'abyss-colosseum', label: '🌊 블루시티 체육관' }
			] as st (st.id)}
				<button
					type="button"
					class:active={stadiumTheme === st.id}
					onclick={() => (stadiumTheme = st.id as StadiumThemeId)}
				>
					{st.label}
				</button>
			{/each}
		</div>

		<div class="vfx-demo-picks">
			<span class="strip-label">🎬 타입별 연출 즉시 시연:</span>
			<button
				type="button"
				onclick={() =>
					triggerCardVfx(
						'basic-summon',
						VIEWER,
						BATTLE_DEMO_CARDS.basic,
						'파이어 ex 소환!',
						'몬스터볼 개방 · 불꽃 마법진 출전',
					)}
			>
				🔴 포켓몬 소환
			</button>
			<button
				type="button"
				onclick={() =>
					triggerCardVfx(
						'evolution',
						VIEWER,
						BATTLE_DEMO_CARDS.evolution,
						'리자드 ▶ 리자몽 ex!',
						'프리즘 나선 진화 이펙트',
					)}
			>
				✨ 진화 프리즘
			</button>
			<button
				type="button"
				onclick={() =>
					triggerCardVfx(
						'energy-attach',
						VIEWER,
						BATTLE_DEMO_CARDS.basic,
						'불꽃 에너지 차징!',
						'원소 오브 수렴 파동',
						'Fire'
					)}
			>
				⚡ 에너지 부착
			</button>
			<button
				type="button"
				onclick={() =>
					triggerCardVfx(
						'trainer-cutin',
						VIEWER,
						BATTLE_DEMO_CARDS.supporter,
						'서포트 [비주기] 발동!',
						'이번 차례 내 포켓몬 기술 데미지 +20!',
					)}
			>
				🃏 서포트 컷인
			</button>
			<span class="sep">|</span>
			<button type="button" onclick={() => previewDemoAttack('Fire', '홍련의 폭풍', 200, false)}>
				🔥 불꽃 타격
			</button>
			<button type="button" onclick={() => previewDemoAttack('Lightning', '10만볼트', 180, true)}>
				⚡ 번개 낙뢰
			</button>
			<button type="button" onclick={() => previewDemoAttack('Psychic', '사이코 드라이브', 150, false)}>
				🔮 초 염동
			</button>
			<button type="button" onclick={() => previewDemoAttack('Water', '하이드로 펌프', 140, true)}>
				💧 물 급류
			</button>
			<button type="button" onclick={() => previewDemoAttack('Grass', '솔라빔 참격', 130, false)}>
				🌿 풀 참격
			</button>
			<button type="button" onclick={() => previewDemoAttack('Fighting', '메테오 정권', 160, true)}>
				🥊 격투 강타
			</button>
			<button type="button" onclick={() => previewDemoAttack('Darkness', '어둠의 발톱', 120, false)}>
				🌑 악 할퀴기
			</button>
			<button type="button" onclick={() => previewDemoAttack('Metal', '강철 칼날', 120, false)}>
				⚙️ 강철 베기
			</button>
			<span class="strip-label">|</span>
			<button type="button" onclick={() => tacticalCtrl?.demoKnockout(false)}>💥 기절</button>
			<button type="button" onclick={() => tacticalCtrl?.demoKnockout(true)}>💎 ex 기절</button>
			<button type="button" onclick={() => tacticalCtrl?.demoResult(true)}>🏆 승리</button>
			<button type="button" onclick={() => tacticalCtrl?.demoResult(false)}>🌧️ 패배</button>
		</div>
	</div>

	<TacticalArenaController
		bind:this={tacticalCtrl}
		leagueId={selectedLeague}
		{mode}
		{isMobileLayout}
		framedMobile={deviceOverride === 'mobile' && viewportWidth >= 900}
		stadiumId={stadiumTheme}
		{holoProjection}
		previewFieldCard={demoFieldCard}
		showcaseCardVfx={cardVfx}
		showcaseAttackVfx={attackVfx}
		onInspectCard={(c) => collectionStore.inspect(c, 'battle')}
		onCompleteMatchReward={(won) => collectionStore.recordBattleOutcome(selectedLeague, won)}
	/>
</section>

<style>
	.pvp-wrapper {
		display: flex;
		flex-direction: column;
		gap: 0.85rem;
	}
	.league-tier-bar {
		display: flex;
		flex-direction: column;
		gap: 0.65rem;
		padding: 0.8rem 1rem;
		border-radius: 16px;
		background: linear-gradient(135deg, rgba(15, 23, 42, 0.92), rgba(17, 24, 39, 0.88));
		border: 1px solid rgba(56, 189, 248, 0.3);
	}
	.arena-format-banner {
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.65rem;
	}
	.arena-format-banner .lg-title {
		display: block;
		font-size: 0.9rem;
		font-weight: 800;
		color: #f8fafc;
	}
	.arena-format-banner small {
		font-size: 0.74rem;
		color: #bae6fd;
	}
	.deck-source-btns {
		display: flex;
		flex-wrap: wrap;
		gap: 0.38rem;
	}
	.deck-source-btns button {
		padding: 0.34rem 0.68rem;
		border-radius: 999px;
		border: 1px solid rgba(148, 163, 184, 0.28);
		background: rgba(30, 41, 59, 0.75);
		color: #cbd5e1;
		font-size: 0.74rem;
		font-weight: 700;
		cursor: pointer;
	}
	.deck-source-btns button.active {
		background: rgba(16, 185, 129, 0.25);
		border-color: rgba(52, 211, 153, 0.65);
		color: #6ee7b7;
	}
	.btn-lab-shortcut {
		color: #fef08a !important;
		border-color: rgba(250, 204, 21, 0.45) !important;
	}
	.arena-toolbar {
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.65rem;
		padding: 0.75rem 1rem;
		border-radius: 16px;
		background: rgba(15, 23, 42, 0.78);
		border: 1px solid rgba(148, 163, 184, 0.2);
	}
	.mode-group,
	.device-switcher {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		flex-wrap: wrap;
	}
	.dev-label {
		font-size: 0.76rem;
		color: #94a3b8;
		font-weight: 700;
	}
	.mode-group button,
	.device-switcher button {
		padding: 0.42rem 0.78rem;
		border-radius: 9px;
		border: 1px solid rgba(148, 163, 184, 0.24);
		background: rgba(30, 41, 59, 0.75);
		color: #cbd5e1;
		font-size: 0.78rem;
		font-weight: 700;
		cursor: pointer;
	}
	.mode-group button.active {
		background: linear-gradient(135deg, #ea580c, #ef4444);
		border-color: transparent;
		color: white;
	}
	.device-switcher button.active {
		background: linear-gradient(135deg, #0284c7, #6366f1);
		border-color: transparent;
		color: white;
	}
	.btn-restart {
		color: #fde047 !important;
	}
	.vfx-control-strip {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding: 0.65rem 0.9rem;
		border-radius: 14px;
		background: rgba(9, 14, 29, 0.84);
		border: 1px solid rgba(99, 102, 241, 0.25);
	}
	.stadium-picks,
	.vfx-demo-picks,
	.holo-proto-bar {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		flex-wrap: wrap;
	}
	.holo-proto-bar {
		padding: 0.42rem 0.6rem;
		border-radius: 10px;
		background: linear-gradient(90deg, rgba(56, 189, 248, 0.14), rgba(168, 85, 247, 0.16), rgba(250, 204, 21, 0.1));
		border: 1px solid rgba(56, 189, 248, 0.38);
	}
	.holo-badge {
		color: #fde047 !important;
	}
	.holo-proto-bar button {
		padding: 0.32rem 0.66rem;
		border-radius: 999px;
		border: 1px solid rgba(148, 163, 184, 0.32);
		background: rgba(15, 23, 42, 0.82);
		color: #e2e8f0;
		font-size: 0.73rem;
		font-weight: 800;
		cursor: pointer;
		transition: transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
	}
	.holo-proto-bar button:hover {
		transform: translateY(-1px);
		border-color: #38bdf8;
	}
	.proto-toggle.active {
		background: linear-gradient(135deg, #0284c7, #0d9488) !important;
		border-color: #7dd3fc !important;
		color: #fff !important;
		box-shadow: 0 0 14px rgba(56, 189, 248, 0.4);
	}
	.proto-trap.normal {
		border-color: rgba(217, 70, 239, 0.55) !important;
		color: #f5d0fe !important;
	}
	.proto-trap.rare {
		border-color: rgba(56, 189, 248, 0.65) !important;
		color: #bae6fd !important;
	}
	.proto-trap.ultra {
		background: linear-gradient(135deg, rgba(161, 98, 7, 0.45), rgba(126, 34, 206, 0.45)) !important;
		border-color: #facc15 !important;
		color: #fef08a !important;
		box-shadow: 0 0 12px rgba(250, 204, 21, 0.28);
	}
	.proto-field.active {
		background: linear-gradient(135deg, rgba(16, 185, 129, 0.38), rgba(37, 99, 235, 0.38)) !important;
		border-color: #6ee7b7 !important;
		color: #ecfdf5 !important;
	}
	.strip-label {
		font-size: 0.74rem;
		font-weight: 800;
		color: #93c5fd;
		margin-right: 0.2rem;
	}
	.stadium-picks button,
	.vfx-demo-picks button {
		padding: 0.3rem 0.62rem;
		border-radius: 999px;
		border: 1px solid rgba(148, 163, 184, 0.25);
		background: rgba(30, 41, 59, 0.72);
		color: #e2e8f0;
		font-size: 0.73rem;
		font-weight: 700;
		cursor: pointer;
		transition: transform 0.15s ease, border-color 0.15s ease;
	}
	.stadium-picks button:hover,
	.vfx-demo-picks button:hover {
		transform: translateY(-1px);
		border-color: #facc15;
	}
	.stadium-picks button.active {
		background: linear-gradient(135deg, #7c3aed, #2563eb);
		border-color: transparent;
		color: #fff;
	}
	.sep {
		color: #475569;
		margin: 0 0.15rem;
	}
</style>
