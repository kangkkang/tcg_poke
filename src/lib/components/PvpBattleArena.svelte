<script lang="ts">
	import { onMount } from 'svelte';
	import BattleDesktopView from './battle/BattleDesktopView.svelte';
	import BattleMobileView from './battle/BattleMobileView.svelte';
	import PokemonCardArtwork from './PokemonCardArtwork.svelte';
	import TacticalArenaController from './battle/TacticalArenaController.svelte';
	import {
		attachEnergyFromHand,
		BATTLE_DEMO_CARDS,
		canPayAttackCost,
		computeAttackDamage,
		createInitialBattleMatch,
		endTurnWithoutAttack,
		evolveFieldPokemon,
		executeAttack,
		getOpponent,
		getPlayer,
		playBasicToBench,
		playSupporterCard,
		prepareSimulatedOpponentActions,
		promoteFromBench,
		retreatActivePokemon,
		type CreateBattleMatchOptions,
		type BattleMatchState,
		type FieldPokemon,
		type PlayerId
	} from '#lib/domain/battle-engine';
	import { LEAGUE_CONFIGS } from '#lib/domain/leveling-system';
	import {
		TACTICAL_FIELD_CARDS,
		TACTICAL_TRAP_CARDS,
		type TacticalCard
	} from '#lib/domain/tactical-catalog';
	import type { BattleLeagueId, TcgCard } from '#lib/domain/types';
	import { collectionStore } from '#lib/services/collection-store.svelte';
	import type { BattleActionCallbacks, BattlePerspective } from './battle/battle-helpers';
	import {
		getCardVfxDurationMs,
		resolveAttackElement,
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
	type DeckSourceChoice = 'my-deck' | 'rental-starter';

	function buildMatchForLeague(
		mode: 'online-sim' | 'local-pvp',
		leagueId: BattleLeagueId,
		deckSource: DeckSourceChoice
	): BattleMatchState {
		const opts: CreateBattleMatchOptions = {
			leagueId,
			trainerLevel: collectionStore.trainerLevel
		};

		if (deckSource === 'my-deck') {
			const playable = collectionStore.getPlayableCardsForLeague(leagueId);
			if (playable.ready) {
				opts.customDeckCards = playable.cards;
				opts.customDeckName = playable.deckName;
			}
		}

		return createInitialBattleMatch(mode, opts);
	}

	let ruleSystem = $state<'tactical' | 'classic'>('tactical');
	const selectedLeague: BattleLeagueId = 'rookie20';
	let deckSource = $state<DeckSourceChoice>('my-deck');
	let deviceOverride = $state<DeviceOverride>('auto');
	let stadiumTheme = $state<StadiumThemeId>('auto');
	let viewportWidth = $state(1280);
	let match = $state<BattleMatchState>(
		buildMatchForLeague('online-sim', 'rookie20', 'my-deck')
	);
	let pendingHandCard = $state<TcgCard | null>(null);
	let retreatMode = $state(false);
	let noticeMsg = $state('');
	let noticeTimer: ReturnType<typeof setTimeout> | null = null;
	let noticeSeq = $state(0);
	let lastMatchReward = $state<{
		gainedExp: number;
		leveledUp: boolean;
		newLevel: number;
	} | null>(null);

	let cardVfx = $state<CardPlayVfxEvent | null>(null);
	let attackVfx = $state<AttackMotionVfxEvent | null>(null);
	let isAttackAnimating = $state(false);
	let cardTimer: ReturnType<typeof setTimeout> | null = null;
	let fxSeq = 1;
	let tacticalCtrl = $state<ReturnType<typeof TacticalArenaController> | null>(null);
	let holoProjection = $state(true);
	let demoFieldCard = $state<TacticalCard | null>(null);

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
		targetInstanceId?: string,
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
			targetInstanceId,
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
			perspective.me.id,
			card,
			`${tierLabel} [${card.name}] 발동!`,
			card.tactical.trapEffect ?? '3D 리버스 홀로 플립 발동',
			perspective.me.active?.instanceId,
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
			perspective.me.id,
			fieldCard,
			`🏟️ 공유 필드 [${fieldCard.name}] 전개!`,
			fieldCard.tactical.fieldEffect ?? '스타디움 홀로그램 도메인 확장',
			perspective.me.active?.instanceId,
			fieldCard.tactical.fieldElement,
			{ stadiumTheme: theme }
		);
	}

	function triggerAttackWithMotion(attackIdx: number) {
		if (isAttackAnimating || match.winner || match.awaitingPromoteFor) return;
		if (match.turnNumber === 1 && match.activePlayer === match.firstPlayer) {
			showError(
				`${match.deckSize}장 리그 공식 규칙: 선공 플레이어의 첫 번째 차례에는 공격할 수 없습니다! [턴 종료]를 눌러주세요.`
			);
			return;
		}
		const attackerSide = getPlayer(match, match.activePlayer);
		const defenderSide = getOpponent(match, match.activePlayer);
		const attacker = attackerSide.active;
		const defender = defenderSide.active;
		if (!attacker || !defender) return;

		const atk = attacker.card.attacks?.[attackIdx];
		if (!atk) return;
		if (!canPayAttackCost(attacker.attachedEnergies, atk.cost)) {
			showError(`기술 '${atk.name}'에 필요한 에너지가 부족합니다.`);
			return;
		}

		const preview = computeAttackDamage(
			attacker,
			defender,
			atk.damage,
			attackerSide,
			atk.text,
			atk.cost.length,
			match.stadiumTheme
		);
		const willKo = defender.damage + preview.total >= (defender.card.hp ?? 100);
		const elem = resolveAttackElement(attacker.card, atk.cost);
		fxSeq += 1;
		const eventId = `avfx-${fxSeq}`;

		isAttackAnimating = true;
		cardVfx = null;
		attackVfx = {
			id: eventId,
			phase: 'windup',
			attacker: attackerSide.id,
			attackerInstanceId: attacker.instanceId,
			defenderInstanceId: defender.instanceId,
			element: elem,
			attackName: atk.name,
			attackerName: attacker.card.name,
			defenderName: defender.card.name,
			damage: preview.total,
			hitWeakness: preview.hitWeakness,
			isKo: willKo
		};

		setTimeout(() => {
			const prevDefId = defender.instanceId;
			showError(executeAttack(match, attackIdx));
			if (attackVfx && attackVfx.id === eventId) {
				const knockedOut =
					defenderSide.active?.instanceId !== prevDefId ||
					(defenderSide.active?.damage ?? 0) >= (defender.card.hp ?? 100);
				attackVfx = {
					...attackVfx,
					phase: 'impact',
					damage: match.lastFinalDamage ?? attackVfx.damage,
					hitWeakness: match.lastHitWeakness ?? attackVfx.hitWeakness,
					isKo: knockedOut,
					coinResults: match.lastCoinResults ?? undefined,
					effectBadges: match.lastEffectBadges?.length ? match.lastEffectBadges : undefined
				};
			}
			const lingerMs = match.lastCoinResults?.length ? 1020 : 740;
			setTimeout(() => {
				if (attackVfx && attackVfx.id === eventId) {
					attackVfx = null;
				}
				isAttackAnimating = false;
			}, lingerMs);
		}, 270);
	}

	function previewDemoAttack(element: string, attackName: string, dmg: number, crit = false) {
		const me = perspective.me.active;
		const opp = perspective.opp.active;
		if (!me || !opp || isAttackAnimating) return;
		fxSeq += 1;
		const eventId = `demo-atk-${fxSeq}`;
		isAttackAnimating = true;
		cardVfx = null;
		attackVfx = {
			id: eventId,
			phase: 'windup',
			attacker: perspective.me.id,
			attackerInstanceId: me.instanceId,
			defenderInstanceId: opp.instanceId,
			element,
			attackName,
			attackerName: me.card.name,
			defenderName: opp.card.name,
			damage: dmg,
			hitWeakness: crit,
			isKo: false
		};
		setTimeout(() => {
			if (attackVfx?.id === eventId) attackVfx = { ...attackVfx, phase: 'impact' };
			setTimeout(() => {
				if (attackVfx?.id === eventId) attackVfx = null;
				isAttackAnimating = false;
			}, 740);
		}, 260);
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

	// 온라인 대결 시뮬은 항상 P1(나) 고정 시점, 로컬 2인 대결은 현재 턴 플레이어 시점
	const viewingPlayerId = $derived<PlayerId>(
		match.mode === 'online-sim' ? 'p1' : (match.awaitingPromoteFor ?? match.activePlayer)
	);

	const perspective = $derived<BattlePerspective>({
		me: getPlayer(match, viewingPlayerId),
		opp: getOpponent(match, viewingPlayerId),
		isMyTurn:
			!match.winner &&
			!match.awaitingPromoteFor &&
			match.activePlayer === viewingPlayerId,
		isFirstTurnRestricted:
			match.turnNumber === 1 && match.activePlayer === match.firstPlayer
	});

	// 온라인 상대(P2) 턴 자동 응수 타이머 (카드 발동 이펙트 → 속성 타격 모션 시퀀스)
	$effect(() => {
		if (
			ruleSystem === 'classic' &&
			match.mode === 'online-sim' &&
			!match.winner &&
			!match.awaitingPromoteFor &&
			!isAttackAnimating &&
			match.activePlayer === 'p2'
		) {
			const timer = setTimeout(() => {
				const { attackIndex, playedCard } = prepareSimulatedOpponentActions(match);
				if (playedCard) {
					triggerCardVfx(
						playedCard.kind,
						'p2',
						playedCard.card,
						playedCard.headline,
						playedCard.subline,
						playedCard.targetInstanceId
					);
				}
				const atkDelay = playedCard ? 620 : 120;
				setTimeout(() => {
					if (match.activePlayer !== 'p2' || match.winner) return;
					if (attackIndex >= 0) {
						const emotes = ['⚡ 번개 속공 간다!', '🔥 좋은 승부네요!', '😎 이 기술로 승부!'];
						match.p2.lastEmote = emotes[match.turnNumber % emotes.length];
						triggerAttackWithMotion(attackIndex);
					} else {
						endTurnWithoutAttack(match);
					}
				}, atkDelay);
			}, 780);
			return () => clearTimeout(timer);
		}
	});

	// 매치 승리/종료 시 트레이너 EXP 1회 정산 (상단 스타디움 배경 스킨은 순수 시각 연출만 변경하며 전투 공명에는 개입하지 않음)
	$effect(() => {
		if (match.winner && !match.rewardGranted) {
			match.rewardGranted = true;
			const won = match.mode === 'local-pvp' ? true : match.winner === 'p1';
			lastMatchReward = collectionStore.recordBattleOutcome(match.leagueId, won);
		}
	});

	function showError(err: string | null) {
		if (noticeTimer) clearTimeout(noticeTimer);
		if (err) {
			noticeSeq += 1;
			noticeMsg = err;
			const seq = noticeSeq;
			noticeTimer = setTimeout(() => {
				if (noticeSeq === seq) noticeMsg = '';
			}, 2300);
		} else {
			noticeMsg = '';
		}
	}

	function resetMatch(
		mode: 'online-sim' | 'local-pvp',
		nextLeague: BattleLeagueId = selectedLeague,
		nextDeckSource: DeckSourceChoice = deckSource
	) {
		deckSource = nextDeckSource;
		match = buildMatchForLeague(mode, nextLeague, nextDeckSource);
		pendingHandCard = null;
		retreatMode = false;
		cardVfx = null;
		attackVfx = null;
		isAttackAnimating = false;
		noticeMsg = '';
		lastMatchReward = null;
		tacticalCtrl?.restartMatch();
	}

	const playableMyDeckForLeague = $derived(
		collectionStore.getPlayableCardsForLeague('rookie20')
	);

	function executeDirectCardPlay(card: TcgCard) {
		pendingHandCard = null;
		noticeMsg = '';
		if (card.supertype === 'Trainer') {
			const err = playSupporterCard(match, card.id);
			showError(err);
			if (!err) {
				const isItem = card.subtypes.includes('아이템') || card.subtypes.includes('Item');
				const kindLabel = isItem ? '아이템' : '서포트';
				triggerCardVfx(
					'trainer-cutin',
					perspective.me.id,
					card,
					`${kindLabel} [${card.name}] 발동!`,
					card.trainerEffect ?? '트레이너즈 효과 즉시 적용',
					perspective.me.active?.instanceId
				);
			}
		} else if (card.supertype === 'Pokémon' && !card.evolvesFrom) {
			const err = playBasicToBench(match, card.id);
			showError(err);
			if (!err) {
				const newest = perspective.me.bench[perspective.me.bench.length - 1];
				triggerCardVfx(
					'basic-summon',
					perspective.me.id,
					card,
					`${card.name} 벤치 소환!`,
					`몬스터볼 개방 · 기본 포켓몬 출전 (벤치 ${perspective.me.bench.length}/5)`,
					newest?.instanceId
				);
			}
		}
	}

	const actions: BattleActionCallbacks = {
		onAttack(idx) {
			pendingHandCard = null;
			retreatMode = false;
			triggerAttackWithMotion(idx);
		},
		onPlayHandCard(card) {
			if (isAttackAnimating) return;
			retreatMode = false;
			if (pendingHandCard?.id === card.id) {
				if (card.supertype === 'Energy' || card.evolvesFrom) {
					pendingHandCard = null;
					noticeMsg = '';
				} else {
					executeDirectCardPlay(card);
				}
				return;
			}
			pendingHandCard = card;
			noticeMsg = '';
		},
		onConfirmSelectedCard() {
			if (!pendingHandCard || isAttackAnimating) return;
			executeDirectCardPlay(pendingHandCard);
		},
		onCancelSelection() {
			pendingHandCard = null;
			noticeMsg = '';
		},
		onSelectFieldTarget(mon: FieldPokemon) {
			if (!pendingHandCard || isAttackAnimating) return;
			const chosen = pendingHandCard;
			const oldName = mon.card.name;
			pendingHandCard = null;
			noticeMsg = '';
			if (chosen.supertype === 'Energy') {
				const err = attachEnergyFromHand(match, chosen.id, mon.instanceId);
				showError(err);
				if (!err) {
					triggerCardVfx(
						'energy-attach',
						perspective.me.id,
						chosen,
						`${mon.card.name} 에너지 차징!`,
						`${chosen.name} 부착 (총 ${mon.attachedEnergies.length}개)`,
						mon.instanceId
					);
				}
			} else if (chosen.evolvesFrom) {
				const err = evolveFieldPokemon(match, chosen.id, mon.instanceId);
				showError(err);
				if (!err) {
					triggerCardVfx(
						'evolution',
						perspective.me.id,
						chosen,
						`${oldName} ▶ ${chosen.name}!`,
						'프리즘 진화 완료 · 특수상태 완전 회복',
						mon.instanceId
					);
				}
			}
		},
		onRetreatTo(benchInstanceId) {
			retreatMode = false;
			pendingHandCard = null;
			showError(retreatActivePokemon(match, benchInstanceId));
		},
		onEndTurn() {
			pendingHandCard = null;
			retreatMode = false;
			noticeMsg = '';
			endTurnWithoutAttack(match);
		},
		onSendEmote(emote) {
			perspective.me.lastEmote = emote;
		},
		onInspectCard(card) {
			collectionStore.inspect(card, 'battle');
		}
	};
</script>

<section class="pvp-wrapper">
	<!-- 규칙 엔진 선택: 택티컬 하이브리드 실력전 (80% 실력) vs 클래식 포켓몬 룰 -->
	<div class="rule-engine-switcher">
		<button
			type="button"
			class="rule-btn"
			class:active={ruleSystem === 'tactical'}
			onclick={() => (ruleSystem = 'tactical')}
		>
			<strong>🧠 택티컬 하이브리드 실력전 (NEW · 실력 80%)</strong>
			<small>3출전존 앞/뒷면 매복 · 플립 효과 · 노말/레어/울트라 함정 3존 · 공유 필드 · CP 캡</small>
		</button>
		<button
			type="button"
			class="rule-btn"
			class:active={ruleSystem === 'classic'}
			onclick={() => (ruleSystem = 'classic')}
		>
			<strong>⚡ 클래식 포켓몬 룰</strong>
			<small>전통 1배틀존 + 5벤치존 · 서포트 중심 정통 대전</small>
		</button>
	</div>

	<!-- 20장 공식 아레나 & 출전 스타터/바인더 덱 바 -->
	<div class="league-tier-bar">
		<div class="arena-format-banner">
			<div>
				<span class="lg-title">{LEAGUE_CONFIGS.rookie20.title}</span>
				<small>
					20장 고정 규격 · 프라이즈 {LEAGUE_CONFIGS.rookie20.prizeCount}장 · 승리 +{LEAGUE_CONFIGS.rookie20.winExp} EXP
				</small>
			</div>
			<div class="deck-source-btns">
				{#if playableMyDeckForLeague.ready}
					<button
						type="button"
						class="active"
						onclick={() => {
							resetMatch(match.mode, 'rookie20', 'my-deck');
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
				class:active={match.mode === 'online-sim'}
				onclick={() => resetMatch('online-sim')}
			>
				🌐 실시간 유저 매칭 시뮬
			</button>
			<button
				type="button"
				class:active={match.mode === 'local-pvp'}
				onclick={() => resetMatch('local-pvp')}
			>
				🤝 2인 직접 대전 (1P↔2P)
			</button>
			<button type="button" class="btn-restart" onclick={() => resetMatch(match.mode)}>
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

	<!-- Stadium Backdrop Switcher & Instant Type-VFX Preview Bar (클래식·택티컬 모두 공유!) -->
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
						perspective.me.id,
						BATTLE_DEMO_CARDS.basic,
						'파이어 ex 소환!',
						'몬스터볼 개방 · 불꽃 마법진 출전',
						perspective.me.active?.instanceId
					)}
			>
				🔴 포켓몬 소환
			</button>
			<button
				type="button"
				onclick={() =>
					triggerCardVfx(
						'evolution',
						perspective.me.id,
						BATTLE_DEMO_CARDS.evolution,
						'리자드 ▶ 리자몽 ex!',
						'프리즘 나선 진화 이펙트',
						perspective.me.active?.instanceId
					)}
			>
				✨ 진화 프리즘
			</button>
			<button
				type="button"
				onclick={() =>
					triggerCardVfx(
						'energy-attach',
						perspective.me.id,
						BATTLE_DEMO_CARDS.basic,
						'불꽃 에너지 차징!',
						'원소 오브 수렴 파동',
						perspective.me.active?.instanceId,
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
						perspective.me.id,
						BATTLE_DEMO_CARDS.supporter,
						'서포트 [비주기] 발동!',
						'이번 차례 내 포켓몬 기술 데미지 +20!',
						perspective.me.active?.instanceId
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
		</div>
	</div>

	{#if noticeMsg}
		{#key noticeSeq}
			<div class="arena-notice" role="status" aria-live="polite">
				<span class="arena-notice-dot"></span>
				<span>{noticeMsg}</span>
			</div>
		{/key}
	{/if}

	{#if ruleSystem === 'tactical'}
		<TacticalArenaController
			bind:this={tacticalCtrl}
			leagueId={selectedLeague}
			mode={match.mode}
			{isMobileLayout}
			framedMobile={deviceOverride === 'mobile' && viewportWidth >= 900}
			stadiumId={stadiumTheme}
			{holoProjection}
			previewFieldCard={demoFieldCard}
			showcaseCardVfx={cardVfx}
			showcaseAttackVfx={attackVfx}
			onInspectCard={(c) => collectionStore.inspect(c, 'battle')}
			onCompleteMatchReward={(won) => {
				lastMatchReward = collectionStore.recordBattleOutcome(selectedLeague, won);
			}}
		/>
	{:else}

	{#if match.winner}
		<div class="victory-banner">
			<div>
				<strong>🏆 배틀 종료!</strong>
				<p>{match.winReason}</p>
				{#if lastMatchReward}
					<p class="exp-earned-line">
						✨ 트레이너 경험치 <strong>+{lastMatchReward.gainedExp} EXP</strong> 획득!
						(현재 Lv.{lastMatchReward.newLevel}{lastMatchReward.leveledUp ? ' · 🎉 레벨 업!' : ''})
					</p>
				{/if}
			</div>
			<button type="button" onclick={() => resetMatch(match.mode)}>다시 대결하기</button>
		</div>
	{/if}

	{#if match.awaitingPromoteFor}
		{@const waitingSide = getPlayer(match, match.awaitingPromoteFor)}
		<div class="promote-modal">
			<strong>배틀 포켓몬이 기절했습니다! 출전시킬 벤치 포켓몬을 선택하세요 ({waitingSide.name})</strong>
			<div class="promote-list">
				{#each waitingSide.bench as b (b.instanceId)}
					<button type="button" onclick={() => showError(promoteFromBench(match, b.instanceId))}>
						<div class="promote-art">
							<PokemonCardArtwork card={b.card} />
						</div>
						<span>{b.card.name} 출전</span>
					</button>
				{/each}
			</div>
		</div>
	{/if}

	<!-- Device-Differentiated Battle UI Rendering -->
	{#if isMobileLayout}
		<BattleMobileView
			{match}
			view={perspective}
			{stadiumTheme}
			{holoProjection}
			{cardVfx}
			{attackVfx}
			{pendingHandCard}
			framedPreview={deviceOverride === 'mobile' && viewportWidth >= 900}
			{actions}
		/>
	{:else}
		<BattleDesktopView
			{match}
			view={perspective}
			{stadiumTheme}
			{holoProjection}
			{cardVfx}
			{attackVfx}
			{pendingHandCard}
			{retreatMode}
			onToggleRetreat={() => (retreatMode = !retreatMode)}
			{actions}
		/>
	{/if}
	{/if}
</section>

<style>
	.pvp-wrapper {
		display: flex;
		flex-direction: column;
		gap: 0.85rem;
	}
	.rule-engine-switcher {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.55rem;
	}
	.rule-btn {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.18rem;
		padding: 0.7rem 0.95rem;
		border-radius: 14px;
		border: 1px solid rgba(148, 163, 184, 0.28);
		background: rgba(15, 23, 42, 0.78);
		color: #e2e8f0;
		text-align: left;
		cursor: pointer;
	}
	.rule-btn strong {
		font-size: 0.88rem;
	}
	.rule-btn small {
		font-size: 0.72rem;
		color: #94a3b8;
	}
	.rule-btn.active {
		background: linear-gradient(135deg, rgba(124, 58, 237, 0.55), rgba(37, 99, 235, 0.55));
		border-color: #facc15;
		box-shadow: 0 8px 24px rgba(124, 58, 237, 0.28);
	}
	.rule-btn.active small {
		color: #fef08a;
	}
	@media (max-width: 720px) {
		.rule-engine-switcher {
			grid-template-columns: 1fr;
		}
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
	.exp-earned-line {
		color: #fde047;
		font-weight: 700;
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
	.arena-notice {
		position: fixed;
		top: 78px;
		left: 50%;
		transform: translateX(-50%);
		z-index: 280;
		display: inline-flex;
		align-items: center;
		gap: 0.48rem;
		max-width: min(90vw, 480px);
		padding: 0.46rem 0.95rem;
		border-radius: 999px;
		background: rgba(15, 23, 42, 0.92);
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
		border: 1px solid rgba(251, 191, 36, 0.42);
		box-shadow: 0 10px 26px rgba(0, 0, 0, 0.5);
		color: #f8fafc;
		font-size: 0.78rem;
		font-weight: 700;
		pointer-events: none;
		animation: arenaFloatToast 2.3s cubic-bezier(0.22, 1, 0.36, 1) forwards;
	}
	.arena-notice-dot {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: #fbbf24;
		box-shadow: 0 0 8px rgba(251, 191, 36, 0.8);
		flex-shrink: 0;
	}
	@keyframes arenaFloatToast {
		0% {
			opacity: 0;
			transform: translate(-50%, -10px) scale(0.96);
		}
		12%,
		82% {
			opacity: 1;
			transform: translate(-50%, 0) scale(1);
		}
		100% {
			opacity: 0;
			transform: translate(-50%, -6px) scale(0.98);
		}
	}
	.victory-banner {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 0.95rem 1.2rem;
		border-radius: 14px;
		background: linear-gradient(135deg, rgba(16, 185, 129, 0.28), rgba(37, 99, 235, 0.3));
		border: 1px solid rgba(52, 211, 153, 0.55);
	}
	.victory-banner p {
		margin: 0.2rem 0 0;
		font-size: 0.85rem;
	}
	.victory-banner button {
		padding: 0.55rem 1rem;
		border-radius: 10px;
		border: none;
		background: #10b981;
		color: #022c22;
		font-weight: 900;
		cursor: pointer;
	}
	.promote-modal {
		padding: 0.9rem 1rem;
		border-radius: 14px;
		background: rgba(30, 41, 59, 0.95);
		border: 1px solid #facc15;
		display: flex;
		flex-direction: column;
		gap: 0.65rem;
	}
	.promote-list {
		display: flex;
		gap: 0.6rem;
		flex-wrap: wrap;
	}
	.promote-list button {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		padding: 0.4rem 0.75rem;
		border-radius: 10px;
		border: 1px solid rgba(250, 204, 21, 0.45);
		background: #0f172a;
		color: white;
		font-weight: 800;
		cursor: pointer;
	}
	.promote-art {
		width: 38px;
		flex-shrink: 0;
		border-radius: 4px;
		overflow: hidden;
	}
</style>
