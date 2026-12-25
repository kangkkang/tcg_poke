<script lang="ts">
	import { onDestroy, onMount, untrack } from 'svelte';
	import type { PlayerId } from '#lib/domain/battle-engine';
	import {
		activateFreeChainTrap,
		attachTacticalEnergy,
		createTacticalMatch,
		evolveTacticalMonster,
		canRetreatTo,
		deployFromBench,
		getDeployBlockReason,
		getRetreatBlockReason,
		discardFossil,
		placeOnBench,
		manualFlipMonster,
		getTrainerBlockReason,
		playTacticalFieldOrSupporter,
		retreatTacticalMonster,
		setTacticalTrap,
		summonTacticalMonster
	} from '#lib/domain/tactical-battle-engine';
	import type { TacticalCard } from '#lib/domain/tactical-catalog';
	import {
		commitTacticalAttack,
		endTacticalTurn,
		loseByTime,
		prepareTacticalAttack,
		previewTacticalDamage,
		tacticalAiActions,
		type PreparedTacticalAttack
	} from '#lib/domain/tactical-combat';
	import {
		getEndTurnBlockReason,
		getForcedSwitchSpots,
		getMonsterAt,
		getExitSpots,
		getTrainerAim,
		getTrapSpots,
		nextAttackChoice,
		type AttackChoices,
		type MoveRequest,
		type TacticalSpot
	} from '#lib/domain/tactical-choices';
	import { parseAttackBonusSpec } from '#lib/domain/attack-effects';
	import type { BoardChoice } from './ChoiceBar.svelte';
	import {
		chooseTacticalAiAttack,
		getAimOptions,
		getAttackBlockReason,
		getReadiness,
		pickAttackToAim,
		resolveAim
	} from '#lib/domain/tactical-aim';
	import { getTacticalPlayer, pushTacticalLog } from '#lib/domain/tactical-effects';
	import {
		previewGuardedDamage,
		resolveTrapSlot,
		type TrapResolutionOutcome
	} from '#lib/domain/tactical-trap-effects';
	import type {
		TacticalTrainerPlay,
		TacticalArchetypeId,
		TacticalKnockout,
		TacticalMatchState,
		TacticalTrapActivation,
		TacticalTrapTarget
	} from '#lib/domain/tactical-types';
	import type { BattleLeagueId, TcgCard } from '#lib/domain/types';
	import { LEAGUE_CONFIGS } from '#lib/domain/leveling-system';
	import { collectionStore } from '#lib/services/collection-store.svelte';
	import {
		ATTACK_HIT_MS,
		KNOCKOUT_AFTER_HIT_MS,
		KNOCKOUT_FX_MS,
		PLACEMENT_FX_MS
	} from './fx/fx-presets';
	import { TurnClock } from './turn-clock.svelte';
	import { TRAINER_OPEN_MS, getTrainerFx } from './fx/trainer-presets';
	import { loadAtlas } from './fx/particles';
	import { TRAP_OPEN_MS, getTrapStepMs } from './fx/trap-presets';
	import BattleResult from './BattleResult.svelte';
	import RetreatSheet, { type RetreatOption } from './RetreatSheet.svelte';
	import AttackPicker from './AttackPicker.svelte';
	import type { AttackOption } from './battle-helpers';
	import TacticalCatalogModal from './TacticalCatalogModal.svelte';
	import MyDeckSheet from './MyDeckSheet.svelte';
	import TacticalTable, { type AttackAim } from './TacticalTable.svelte';
	import {
		getCardVfxDurationMs,
		getElementVfx,
		PLACEMENT_VFX_KINDS,
		resolveCardElement,
		type AttackMotionVfxEvent,
		type CardPlayVfxEvent,
		type CardPlayVfxKind,
		type ChainLink,
		type StadiumThemeId,
		type TrainerStage,
		type TrapStage
	} from './battle-vfx';

	const AI_THINK_MS = 760;
	/** 가운데 연출이 있는 행동 뒤에 다음 행동까지 기다리는 시간 */
	const AI_CUT_IN_MS = 950;
	const AI_PLACEMENT_MS = 620;
	/** 상대 카드가 놓인 것을 본 뒤에 함정 창이 열리게 한다 */
	const CHAIN_AFTER_PLACEMENT_MS = 900;
	/** 1번 사슬이 이어진 것을 본 뒤에 응답을 받거나 상대 함정이 열린다 */
	const CHAIN_DECLARE_MS = 620;

	let {
		leagueId,
		mode,
		isMobileLayout,
		stadiumId,
		holoProjection = true,
		previewFieldCard = null,
		showcaseCardVfx = null,
		showcaseAttackVfx = null,
		covered = false,
		onExit,
		onOpenMenu,
		onInspectCard,
		onCompleteMatchReward
	}: {
		leagueId: BattleLeagueId;
		mode: 'online-sim' | 'local-pvp';
		isMobileLayout: boolean;
		stadiumId: StadiumThemeId;
		holoProjection?: boolean;
		previewFieldCard?: TacticalCard | null;
		showcaseCardVfx?: CardPlayVfxEvent | null;
		showcaseAttackVfx?: AttackMotionVfxEvent | null;
		/** 설정이나 카드 상세 창이 판을 가리고 있는지 */
		covered?: boolean;
		onExit?: () => void;
		onOpenMenu: () => void;
		onInspectCard: (card: TcgCard) => void;
		onCompleteMatchReward?: (didWin: boolean) => void;
	} = $props();

	function resolveCustomDeck(targetArch: TacticalArchetypeId) {
		if (targetArch !== 'my-deck') return undefined;
		const playable = collectionStore.getPlayableCardsForLeague('rookie20');
		return playable.ready ? { cards: playable.cards, deckName: playable.deckName } : undefined;
	}

	const initialPlayable = collectionStore.getPlayableCardsForLeague('rookie20');
	let archetypeId = $state<TacticalArchetypeId>(
		initialPlayable.ready ? 'my-deck' : 'psychic-flip'
	);
	let match = $state<TacticalMatchState>(
		createTacticalMatch(
			'online-sim',
			'rookie20',
			initialPlayable.ready ? 'my-deck' : 'psychic-flip',
			initialPlayable.ready
				? { cards: initialPlayable.cards, deckName: initialPlayable.deckName }
				: undefined
		)
	);
	/** 매치를 시작할 때의 내 덱 전체. 진행 중에 카드가 어디로 가도 그대로 보여 준다 */
	function listDeck(state: TacticalMatchState, id: PlayerId): TacticalCard[] {
		const p = getTacticalPlayer(state, id);
		return [
			...p.deck,
			...p.hand,
			...p.prizes,
			...p.frontRow.flatMap((m) => m?.card ?? []),
			...p.trapRow.flatMap((t) => t?.card ?? [])
		];
	}
	let startingDecks = $state.raw(
		untrack(() => ({ p1: listDeck(match, 'p1'), p2: listDeck(match, 'p2') }))
	);
	let showDeck = $state(false);
	/** 상대 패를 보는 기술로 펼친 카드. 닫을 때까지 다음 차례로 넘어가지 않는다 */
	let revealedHand = $state.raw<TacticalCard[] | null>(null);
	let selectedHandCardId = $state<string | null>(null);
	let summonFaceDown = $state(false);
	let selectedAttackerSlot = $state(0);
	let selectedTargetSlot = $state(0);
	let showCatalog = $state(false);
	/** 공격을 겨누는 중인 내 포켓몬, 기술, 먼저 가리킬 상대 */
	let aiming = $state.raw<{
		attackerSlot: number;
		attackIndex: number | null;
		first?: TacticalSpot;
	} | null>(null);
	/** 공격할 수 있는데 턴을 끝내려 해서 한 번 알린 턴 */
	let warnedTurn = $state(0);
	let retreatOpen = $state(false);
	let selectedBenchSlot = $state<number | null>(null);
	let passShield = $state(false);
	let rewardedRoomId = $state<string | null>(null);
	let noticeToast = $state<{ id: number; text: string } | null>(null);
	let toastTimer: ReturnType<typeof setTimeout> | undefined;
	let toastSeq = 0;

	let localCardVfx = $state<CardPlayVfxEvent | null>(null);
	let localAttackVfx = $state<AttackMotionVfxEvent | null>(null);
	let vfxSeq = 1;
	/** 상대가 이번 차례에 하고 있는 행동들. 하나씩 꺼내 보여 준다 */
	let aiActions: ReturnType<typeof tacticalAiActions> | null = null;
	let aiDelay = AI_THINK_MS;
	let aiTick = $state(0);
	// 함정 연출 대기 중 재공격·턴 종료로 상대 턴에 공격이 실행되는 것을 막음
	let resolvingAttack = $state(false);

	let knockoutFx = $state.raw<TacticalKnockout[]>([]);
	let arrivingCardIds = $state.raw<string[]>([]);
	/** 맞은 여운이나 함정 효과가 끝날 때까지 기절 이펙트를 미룬다 */
	let knockoutsHeld = $state(false);
	let trapStage = $state.raw<TrapStage | null>(null);
	/** 지금 보여 주는 서포트나 아이템 */
	let trainerStage = $state.raw<TrainerStage | null>(null);
	/** 함정과 기절 이펙트를 하나씩 보여 주는 중 */
	let sequenceBusy = $state(false);
	let sequenceTimer: ReturnType<typeof setTimeout> | undefined;
	let sequenceNext: (() => void) | null = null;
	let trapQueue: TacticalTrapActivation[] = [];
	let afterSequence: (() => void)[] = [];
	let pendingShield = false;
	let seenTraps = 0;
	let seenKnockouts = 0;
	/** 2인 대전에서 기절 이펙트가 끝날 때까지 화면을 돌리지 않고 붙잡아 둔다 */
	let heldViewer = $state<PlayerId | null>(null);
	/** 각자 마지막으로 공격한 포켓몬. 승리 화면의 주인공이 된다 */
	let lastAttackers: Partial<Record<PlayerId, TacticalCard>> = {};
	let result = $state.raw<{ won: boolean; hero: TacticalCard | null; demo: boolean } | null>(null);
	let demoSeq = 0;
	/** 아직 이펙트가 나오지 않은 함정 피해. 숫자가 뜰 때까지 체력 막대에서 빼 둔다 */
	let heldDamage = $state.raw<(TacticalTrapTarget & { activationId: string })[]>([]);
	/** 체인의 1번: 함정이 반응할 공격이나 소환 */
	let chainCause = $state.raw<Omit<ChainLink, 'state'> | null>(null);
	/** 응답할 함정을 고르는 중이면 고른 함정 존 번호 */
	let respondingTrap = $state<number | null>(null);
	/** 판에서 자리를 고르는 중 */
	let boardChoice = $state.raw<BoardChoice | null>(null);
	/** 복사할 기술을 고르는 중 */
	let moveChoice = $state.raw<MoveRequest | null>(null);
	const choosing = $derived(boardChoice !== null || moveChoice !== null);
	/** 이번 공격에서 고른 것. 함정 단계가 끝난 뒤 공격할 때 쓴다 */
	let attackChoices: AttackChoices | undefined;
	/** 고르는 동안 동전 결과를 이미 보여 줬는지 */
	let coinsShown = false;
	const clock = new TurnClock();
	/** 동전을 던져 순서를 정하는 동안에는 아무도 행동하지 않는다 */
	let opening = $state(true);

	// 경기를 새로 시작하거나 아레나를 나가면 예약해 둔 진행이 다음 경기에 끼어들지 않게 모두 지운다
	const timers = new Set<ReturnType<typeof setTimeout>>();
	function later(ms: number, run: () => void) {
		const timer = setTimeout(() => {
			timers.delete(timer);
			run();
		}, ms);
		timers.add(timer);
		return timer;
	}
	function clearTimers() {
		timers.forEach(clearTimeout);
		timers.clear();
	}
	onMount(() => void loadAtlas().catch(() => {}));
	onDestroy(() => {
		clearTimers();
		clearTimeout(sequenceTimer);
		clearTimeout(toastTimer);
	});

	let viewerId = $derived<PlayerId>(
		// 2인 대전은 공격 연출이 끝난 뒤에 화면을 돌린다
		mode === 'online-sim' || opening
			? 'p1' : (localAttackVfx?.attacker ?? heldViewer ?? match.activePlayer)
	);
	let mergedCardVfx = $derived.by(() => {
		if (localCardVfx) return localCardVfx;
		if (!showcaseCardVfx) return null;
		const meMon = getTacticalPlayer(match, viewerId).frontRow[selectedAttackerSlot];
		return {
			...showcaseCardVfx,
			// 필드 시연만 가운데 연출을 보여 준다
			quiet:
				showcaseCardVfx.kind !== 'field-deploy' && PLACEMENT_VFX_KINDS.has(showcaseCardVfx.kind),
			actor: viewerId,
			targetInstanceId: meMon?.instanceId ?? showcaseCardVfx.targetInstanceId
		};
	});
	let mergedAttackVfx = $derived.by(() => {
		if (localAttackVfx) return localAttackVfx;
		if (!showcaseAttackVfx) return null;
		const meMon = getTacticalPlayer(match, viewerId).frontRow[selectedAttackerSlot];
		const oppSide: PlayerId = viewerId === 'p1' ? 'p2' : 'p1';
		const oppMon = getTacticalPlayer(match, oppSide).frontRow[selectedTargetSlot];
		return {
			...showcaseAttackVfx,
			attacker: viewerId,
			attackerName: meMon?.card.name ?? showcaseAttackVfx.attackerName,
			defenderName:
				oppMon && !oppMon.faceDown ? oppMon.card.name : showcaseAttackVfx.defenderName,
			attackerInstanceId: meMon?.instanceId ?? showcaseAttackVfx.attackerInstanceId,
			defenderInstanceId: oppMon?.instanceId ?? showcaseAttackVfx.defenderInstanceId
		};
	});

	export function restartMatch(nextArch: TacticalArchetypeId = archetypeId) {
		if (nextArch === 'my-deck' && !collectionStore.getPlayableCardsForLeague('rookie20').ready) {
			showError('완성된 내 20장 덱이 없습니다. [🥼 오박사 연구소]에서 20장 스타터 팩을 수령해주세요!');
			return;
		}
		archetypeId = nextArch;
		clearTimers();
		clearTimeout(sequenceTimer);
		sequenceNext = null;
		trapQueue = [];
		afterSequence = [];
		pendingShield = false;
		trapStage = null;
		trainerStage = null;
		sequenceBusy = false;
		knockoutsHeld = false;
		knockoutFx = [];
		arrivingCardIds = [];
		seenKnockouts = 0;
		seenTraps = 0;
		heldViewer = null;
		lastAttackers = {};
		result = null;
		match = createTacticalMatch(mode, leagueId, nextArch, resolveCustomDeck(nextArch));
		startingDecks = { p1: listDeck(match, 'p1'), p2: listDeck(match, 'p2') };
		showDeck = false;
		revealedHand = null;
		selectedHandCardId = null;
		summonFaceDown = false;
		selectedAttackerSlot = 0;
		selectedTargetSlot = 0;
		passShield = false;
		aiming = null;
		warnedTurn = 0;
		retreatOpen = false;
		selectedBenchSlot = null;
		localCardVfx = null;
		localAttackVfx = null;
		heldDamage = [];
		chainCause = null;
		respondingTrap = null;
		boardChoice = null;
		moveChoice = null;
		attackChoices = undefined;
		opening = true;
		clock.reset();
		aiActions = null;
		aiDelay = AI_THINK_MS;
		resolvingAttack = false;
	}

	function scheduleStep(ms: number, run: () => void) {
		clearTimeout(sequenceTimer);
		sequenceNext = run;
		sequenceTimer = setTimeout(skipStep, ms);
	}

	/** 지금 단계를 끝내고 다음 단계로 간다 */
	function skipStep() {
		clearTimeout(sequenceTimer);
		const run = sequenceNext;
		sequenceNext = null;
		run?.();
	}

	const slotKey = (owner: PlayerId, zone: TacticalSpot['zone'], index: number) =>
		`${owner === viewerId ? 'me' : 'opp'}-${zone}-${index}`;

	/** 함정 없이 그대로 맞을 때의 피해. 동전이나 뒷면 포켓몬처럼 미리 알 수 없으면 null */
	function getExpectedDamage(attackerSlot: number, attackIndex: number, targetSlot: number): number | null {
		const side = getTacticalPlayer(match, match.activePlayer);
		const attacker = side.frontRow[attackerSlot];
		const target = getTacticalPlayer(match, side.id === 'p1' ? 'p2' : 'p1').frontRow[targetSlot];
		const attack = attackChoices?.copied ?? attacker?.card.attacks?.[attackIndex];
		if (!attacker || !attack || !target || target.faceDown || findSniped()) return null;
		if (/동전|랜덤/.test(attack.text ?? '')) return null;
		return previewTacticalDamage(
			match,
			side,
			attacker,
			target,
			attack.damage,
			attack.text,
			attack.cost
		).total;
	}

	/** 대기 자리의 포켓몬을 노리는 기술이면 그 포켓몬 */
	function findSniped(choices = attackChoices) {
		if (!choices?.snipeId) return undefined;
		const { bench } = getTacticalPlayer(match, match.activePlayer === 'p1' ? 'p2' : 'p1');
		const slotIndex = bench.findIndex((m) => m?.instanceId === choices.snipeId);
		return slotIndex < 0 ? undefined : { slotIndex, mon: bench[slotIndex]! };
	}

	function declareAttack(attackerSlot: number, attackIndex: number, targetSlot: number) {
		const side = getTacticalPlayer(match, match.activePlayer);
		const attacker = side.frontRow[attackerSlot];
		const attack = attackChoices?.copied ?? attacker?.card.attacks?.[attackIndex];
		if (!attacker || !attack) return;
		const defender = side.id === 'p1' ? 'p2' : 'p1';
		const sniped = findSniped();
		chainCause = {
			id: `attack-${attacker.instanceId}-${match.turnNumber}`,
			order: 1,
			tone: 'action',
			from: slotKey(side.id, 'front', attackerSlot),
			to: sniped
				? slotKey(defender, 'bench', sniped.slotIndex)
				: slotKey(defender, 'front', targetSlot),
			label: `${attack.name} ${getExpectedDamage(attackerSlot, attackIndex, targetSlot) ?? ''}`.trim()
		};
	}

	function declareSummon(owner: PlayerId, slotIndex: number) {
		const mon = getTacticalPlayer(match, owner).frontRow[slotIndex];
		chainCause = {
			id: `summon-${owner}-${slotIndex}-${match.turnNumber}`,
			order: 1,
			tone: 'action',
			from: slotKey(owner, 'front', slotIndex),
			label: !mon ? '소환' : mon.faceDown ? '뒷면으로 소환' : `${cleanMonName(mon.card.name)} 소환`
		};
	}

	/** 고른 함정의 효과가 닿을 자리 */
	function getResponseTarget(card: TacticalCard): string | undefined {
		const prompt = match.pendingChain;
		if (!prompt || !chainCause) return undefined;
		if (prompt.trigger === 'on-summon') return chainCause.from;
		const hitsAttacker = ['mirror-coat-prism', 'ultra-mirror-force'].includes(card.tactical.trapId ?? '');
		return hitsAttacker ? chainCause.from : chainCause.to;
	}

	const chainLinks = $derived.by<ChainLink[]>(() => {
		if (!chainCause) return [];
		const links: ChainLink[] = [{ ...chainCause, state: trapStage ? 'waiting' : 'live' }];
		const prompt = match.pendingChain;
		if (prompt && respondingTrap !== null) {
			const card = getTacticalPlayer(match, prompt.defender).trapRow[respondingTrap]?.card;
			if (card) {
				links.push({
					id: `trap-${respondingTrap}`,
					order: 2,
					tone: 'trap',
					state: 'live',
					from: slotKey(prompt.defender, 'trap', respondingTrap),
					to: getResponseTarget(card)
				});
			}
		} else if (trapStage) {
			const { owner, slotIndex, targets } = trapStage.activation;
			const last = targets.at(-1);
			links.push({
				id: `trap-${slotIndex}`,
				order: 2,
				tone: 'trap',
				state: trapStage.phase === 'open' ? 'live' : 'broken',
				from: slotKey(owner, 'trap', slotIndex),
				to: last && slotKey(last.owner, last.zone, last.slotIndex)
			});
		}
		return links;
	});

	const chainGuard = $derived.by(() => {
		const prompt = match.pendingChain;
		if (prompt?.trigger !== 'on-attack' || respondingTrap === null) return null;
		const { attackerSlotIndex = 0, attackIndex = 0, targetSlotIndex = 0 } = prompt;
		const before = getExpectedDamage(attackerSlotIndex, attackIndex, targetSlotIndex);
		if (before === null) return null;
		const trap = getTacticalPlayer(match, prompt.defender).trapRow[respondingTrap];
		const after = previewGuardedDamage(trap?.card.tactical.trapId, before);
		return after === null ? null : { before, after };
	});

	/** 함정 → 기절과 프라이즈 순서로 하나씩 보여 준다 */
	function playSequence(
		traps: TacticalTrapActivation[],
		knockouts: TacticalKnockout[],
		leadMs = 0
	) {
		trapQueue.push(...traps);
		if (knockouts.length > 0) {
			knockoutFx = [...knockoutFx, ...knockouts];
			knockoutsHeld = true;
			if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
				arrivingCardIds = [
					...arrivingCardIds,
					...knockouts
						.flatMap((k) => k.prizes.map((c) => c.id))
				];
			}
		}
		if (sequenceBusy) return;
		sequenceBusy = true;
		scheduleStep(leadMs, advanceSequence);
	}

	function advanceSequence() {
		const activation = trapQueue.shift();
		if (activation) {
			trapStage = { activation, phase: 'open' };
			scheduleStep(TRAP_OPEN_MS, () => {
				trapStage = { activation, phase: 'effect' };
				heldDamage = heldDamage.filter((h) => h.activationId !== activation.id);
				scheduleStep(getTrapStepMs(activation), advanceSequence);
			});
			return;
		}
		trapStage = null;
		if (knockoutsHeld) {
			knockoutsHeld = false;
			const shown = knockoutFx;
			scheduleStep(KNOCKOUT_FX_MS, () => {
				knockoutFx = knockoutFx.filter((k) => !shown.includes(k));
				advanceSequence();
			});
			return;
		}
		sequenceBusy = false;
		// 소환은 이미 끝났으므로 함정과 함께 체인이 끝난다. 공격은 이어질 때 지운다
		if (!chainCause?.to) chainCause = null;
		knockoutFx = [];
		arrivingCardIds = [];
		if (pendingShield) passShield = true;
		pendingShield = false;
		heldViewer = null;
		const callbacks = afterSequence;
		afterSequence = [];
		callbacks.forEach((run) => run());
	}

	$effect(() => {
		const { knockouts, trapActivations } = match;
		if (knockouts.length <= seenKnockouts && trapActivations.length <= seenTraps) return;
		const freshKnockouts = knockouts.slice(seenKnockouts);
		const freshTraps = trapActivations.slice(seenTraps);
		seenKnockouts = knockouts.length;
		seenTraps = trapActivations.length;
		untrack(() => {
			const reaction = freshTraps.find((a) => a.summonedSlotIndex !== undefined);
			const announces = reaction !== undefined && chainCause === null;
			if (announces) {
				declareSummon(reaction.owner === 'p1' ? 'p2' : 'p1', reaction.summonedSlotIndex!);
			}
			heldDamage = [
				...heldDamage,
				...freshTraps.flatMap((a) =>
					a.targets.flatMap((t) => (t.damage ? { ...t, activationId: a.id } : []))
				)
			];
			const lead = localAttackVfx
				? KNOCKOUT_AFTER_HIT_MS
				: localCardVfx?.quiet
					? PLACEMENT_FX_MS * 0.7 + (announces ? CHAIN_DECLARE_MS : 0)
					: 0;
			playSequence(freshTraps, freshKnockouts, lead);
		});
	});

	/** 차례가 넘어갈 수 있는 처리를 하고, 2인 대전이면 이펙트가 끝난 뒤에 기기를 넘기게 한다 */
	function runTurnChange(act: () => void, shieldDelayMs: number) {
		const before = match.knockouts.length + match.trapActivations.length;
		const prevActive = match.activePlayer;
		if (match.mode !== 'local-pvp') return act();
		heldViewer = viewerId;
		act();
		const hasSequence =
			sequenceBusy || match.knockouts.length + match.trapActivations.length > before;
		if (match.winner || match.activePlayer === prevActive) {
			if (!hasSequence) heldViewer = null;
			return;
		}
		if (hasSequence) {
			pendingShield = true;
			return;
		}
		const cover = () => {
			passShield = true;
			heldViewer = null;
		};
		if (shieldDelayMs === 0) cover();
		else later(shieldDelayMs, cover);
	}

	/** 시연 버튼: 경기 상태는 바꾸지 않고 이펙트만 보여 준다 */
	export function demoKnockout(ex: boolean) {
		if (sequenceBusy) return;
		const oppId: PlayerId = viewerId === 'p1' ? 'p2' : 'p1';
		const target = getTacticalPlayer(match, oppId).frontRow[selectedTargetSlot];
		const pool = startingDecks[viewerId].filter((c) => c.supertype === 'Pokémon');
		// 상대 존이 비어 있으면 상대 덱의 포켓몬으로 보여 준다
		const fallen = target?.card ?? startingDecks[oppId].find((c) => c.supertype === 'Pokémon');
		if (!fallen || pool.length === 0) return;
		demoSeq += 1;
		playSequence([], [
			{
				id: `demo-ko-${demoSeq}`,
				card: ex ? { ...fallen, subtypes: [...fallen.subtypes, 'ex'] } : fallen,
				faceDown: target?.faceDown ?? false,
				owner: oppId,
				zone: 'front',
				slotIndex: selectedTargetSlot,
				taker: viewerId,
				prizes: pool.slice(0, ex ? 2 : 1).map((c, i) => ({ ...c, id: `demo-prize-${demoSeq}-${i}` }))
			}
		]);
	}

	export function demoTrap(card: TacticalCard) {
		const trapId = card.tactical.trapId;
		if (sequenceBusy || !trapId) return;
		const oppId: PlayerId = viewerId === 'p1' ? 'p2' : 'p1';
		const front = (owner: PlayerId, slotIndex: number) => ({ owner, zone: 'front' as const, slotIndex });
		const mine = front(viewerId, selectedAttackerSlot);
		const theirs = front(oppId, selectedTargetSlot);
		const targets: Partial<Record<typeof trapId, TacticalTrapActivation['targets']>> = {
			'smoke-swap': [mine, front(viewerId, (selectedAttackerSlot + 1) % 3)],
			'spike-snare': [{ ...theirs, damage: 25 }],
			'mirror-coat-prism': [mine, { ...theirs, damage: 50 }],
			'gravity-chain': [theirs],
			'trap-jammer': [{ owner: oppId, zone: 'trap', slotIndex: 0 }],
			'ultra-mirror-force': [mine, theirs],
			'ultra-feather-storm': [
				{ owner: oppId, zone: 'trap', slotIndex: 1 },
				{ ...theirs, damage: 30 }
			],
			'ultra-judgment-bolt': [theirs],
			'ultra-torrential-cataclysm': [0, 1, 2].map((i) => ({ ...front(oppId, i), damage: 70 }))
		};
		demoSeq += 1;
		playSequence(
			[{ id: `demo-trap-${demoSeq}`, card, owner: viewerId, slotIndex: 1, targets: targets[trapId] ?? [mine] }],
			[]
		);
	}

	/** 시연: 경기 상태는 바꾸지 않는다 */
	export function demoTrainer(shown: TcgCard) {
		if (sequenceBusy) return;
		const cardName = shown.name;
		const oppId: PlayerId = viewerId === 'p1' ? 'p2' : 'p1';
		const front = (owner: PlayerId, slotIndex: number) => ({ owner, zone: 'front' as const, slotIndex });
		const bench = (owner: PlayerId, slotIndex: number) => ({ owner, zone: 'bench' as const, slotIndex });
		const row = [0, 1, 2].map((i) => front(viewerId, i));
		const deck = startingDecks[viewerId];
		const basics = deck.filter((c) => c.supertype === 'Pokémon' && !c.evolvesFrom);
		const plays: Record<string, Partial<TacticalTrainerPlay>> = {
			몬스터볼: { targets: [], drawn: basics.slice(0, 1) },
			'박사의 연구': { targets: [], drawn: deck.slice(0, 2) },
			상처약: { amount: 20 },
			민화: { amount: 50 },
			강연: { amount: 30, targets: row },
			비주기: { amount: 20, targets: row },
			마티스: { sources: [bench(viewerId, 0), bench(viewerId, 2)] },
			초련: { targets: [front(oppId, selectedTargetSlot)], sources: [bench(oppId, 0)] }
		};
		const card: TacticalCard = { ...shown, tactical: { kind: 'standard', cpCost: 0 } };
		showTrainer(card, viewerId, () => ({
			cardName,
			owner: viewerId,
			targets: [front(viewerId, selectedAttackerSlot)],
			sources: [],
			drawn: [],
			...plays[cardName]
		}));
	}

	export function demoResult(won: boolean) {
		if (match.winner) return;
		const mon = getTacticalPlayer(match, viewerId).frontRow.find((m) => m !== null);
		const hero = mon?.card ?? startingDecks[viewerId].find((c) => c.supertype === 'Pokémon') ?? null;
		result = { won, hero, demo: true };
	}

	// 마지막 기절과 프라이즈 이펙트가 끝난 뒤에 결과 화면을 연다
	$effect(() => {
		const winner = match.winner;
		if (!winner || sequenceBusy || localAttackVfx) return;
		return untrack(() => {
			const online = match.mode === 'online-sim';
			const won = !online || winner === 'p1';
			const side = getTacticalPlayer(match, won ? winner : 'p1');
			const standing = [...side.frontRow, ...side.bench].find((m) => m !== null)?.card;
			const fallen = match.knockouts.findLast((k) => k.owner === side.id)?.card;
			const hero = (won ? lastAttackers[winner] : undefined) ?? standing ?? fallen ?? null;
			const timer = setTimeout(() => (result = { won, hero, demo: false }), 350);
			return () => clearTimeout(timer);
		});
	});

	const resultDetail = $derived.by(() => {
		if (!result) return '';
		const mineId = result.demo || match.mode === 'online-sim' ? viewerId : (match.winner ?? 'p1');
		const mine = getTacticalPlayer(match, mineId);
		const other = getTacticalPlayer(match, mineId === 'p1' ? 'p2' : 'p1');
		const lost = match.winner !== null && match.winner !== mineId;
		if (match.endedBy === 'deck-out') return lost ? '내 덱이 바닥났어요' : '상대 덱이 바닥났어요';
		if (match.endedBy === 'time-out') {
			return lost ? '시간 안에 턴을 끝내지 못했어요' : '상대가 시간 안에 턴을 끝내지 못했어요';
		}
		if (match.endedBy === 'wipe-out') {
			return lost ? '포켓몬을 다시 내보내지 못했어요' : '상대가 포켓몬을 내보내지 못했어요';
		}
		const taken = (p: typeof mine) => p.targetKnockouts - p.prizes.length;
		return `프라이즈 ${taken(mine)} : ${taken(other)}`;
	});
	const resultReward = $derived.by(() => {
		if (!result || match.mode !== 'online-sim') return undefined;
		const cfg = LEAGUE_CONFIGS[leagueId];
		return `경험치 +${result.won ? cfg.winExp : cfg.lossExp}`;
	});

	// 대전 방식이나 고른 덱이 바뀌면 새 경기를 시작한다. 첫 경기는 위에서 이미 만들었다
	const deckReady = $derived(collectionStore.getPlayableCardsForLeague('rookie20').ready);
	const matchKey = $derived(`${mode}:${leagueId}:${collectionStore.activeDeckId}:${deckReady}`);
	let startedKey = untrack(() => matchKey);
	$effect(() => {
		if (matchKey === startedKey) return;
		startedKey = matchKey;
		untrack(() => {
			restartMatch(deckReady ? 'my-deck' : archetypeId === 'my-deck' ? 'psychic-flip' : archetypeId);
		});
	});

	// 상단 스타디움 배경 스킨(stadiumId)은 시각 배경 전용이며, 실제 전투 지형 공명은 sharedField 카드로만 발동됨
	$effect(() => {
		if (match.winner && rewardedRoomId !== match.roomId) {
			rewardedRoomId = match.roomId;
			// 한 기기 2인 대전은 혼자 반복할 수 있어 보상을 주지 않는다
			if (match.mode === 'online-sim') onCompleteMatchReward?.(match.winner === 'p1');
		}
	});

	$effect(() => {
		const notice = match.notice;
		if (notice) untrack(() => showError(notice.text));
	});

	// 슬롯 포커스 자동 보정
	$effect(() => {
		const me = getTacticalPlayer(match, viewerId);
		const opp = getTacticalPlayer(match, viewerId === 'p1' ? 'p2' : 'p1');
		if (!me.frontRow[selectedAttackerSlot]) {
			const idx = me.frontRow.findIndex((m) => m !== null && !m.faceDown);
			const anyIdx = me.frontRow.findIndex((m) => m !== null);
			if (idx >= 0) selectedAttackerSlot = idx;
			else if (anyIdx >= 0) selectedAttackerSlot = anyIdx;
		}
		if (!opp.frontRow[selectedTargetSlot]) {
			const idx = opp.frontRow.findIndex((m) => m !== null);
			if (idx >= 0) selectedTargetSlot = idx;
		}
	});

	function showError(msg: string | null) {
		if (!msg) return;
		clearTimeout(toastTimer);
		toastSeq += 1;
		const id = toastSeq;
		noticeToast = { id, text: msg };
		toastTimer = setTimeout(() => {
			if (noticeToast?.id === id) noticeToast = null;
		}, 2100);
	}

	function findSpot(instanceId: string): TacticalSpot | undefined {
		for (const { id: owner, frontRow, bench } of [match.p1, match.p2]) {
			for (const [zone, slots] of [['front', frontRow], ['bench', bench]] as const) {
				const slotIndex = slots.findIndex((m) => m?.instanceId === instanceId);
				if (slotIndex >= 0) return { owner, zone, slotIndex };
			}
		}
	}

	/** 서포트나 아이템: 카드가 가운데에서 열린 다음에 apply로 효과를 일으키고 이펙트를 보여 준다 */
	function showTrainer(card: TacticalCard, owner: PlayerId, apply: () => TacticalTrainerPlay | null) {
		vfxSeq += 1;
		const id = `trainer-${vfxSeq}`;
		sequenceBusy = true;
		trainerStage = {
			id,
			card,
			phase: 'open',
			play: { cardName: card.name, owner, targets: [], sources: [], drawn: [] }
		};
		const finish = () => {
			trainerStage = null;
			advanceSequence();
		};
		scheduleStep(TRAINER_OPEN_MS, () => {
			const play = apply();
			if (!play) return finish();
			trainerStage = { id, card, phase: 'effect', play };
			scheduleStep(getTrainerFx(card.name).ms, finish);
		});
	}

	function emitCardVfx(
		kind: CardPlayVfxKind,
		card: TacticalCard,
		actor: PlayerId,
		headline: string,
		subline: string,
		targetInstanceId?: string,
		hidden = false
	) {
		vfxSeq += 1;
		const id = `tac-cvfx-${vfxSeq}`;
		const durationMs = getCardVfxDurationMs(kind);
		localCardVfx = {
			id,
			kind,
			actor,
			card,
			// 상대의 뒷면 카드는 빛의 색으로 속성이 드러나지 않게 한다
			element: hidden ? 'Colorless' : (card.tactical.fieldElement ?? resolveCardElement(card)),
			headline,
			subline,
			targetInstanceId,
			stadiumTheme: card.tactical.stadiumTheme,
			durationMs,
			quiet: PLACEMENT_VFX_KINDS.has(kind),
			spot: targetInstanceId ? findSpot(targetInstanceId) : undefined
		};
		later(durationMs, () => {
			if (localCardVfx?.id === id) localCardVfx = null;
		});
	}

	/** 고를 것이 하나뿐이면 묻지 않는다 */
	function askSpot(request: BoardChoice) {
		const { choose, cancel } = request;
		if (request.spots.length === 1) return choose(request.spots[0]);
		selectedHandCardId = null;
		selectedBenchSlot = null;
		boardChoice = {
			...request,
			choose: (spot) => {
				boardChoice = null;
				choose(spot);
			},
			cancel: cancel && (() => {
				boardChoice = null;
				cancel();
			})
		};
	}

	function playAttackSequence(plan: PreparedTacticalAttack, trapOutcome?: TrapResolutionOutcome) {
		const atkSide = plan.attackerSideId ?? match.activePlayer;
		const defSide: PlayerId = atkSide === 'p1' ? 'p2' : 'p1';
		const usedAttack =
			attackChoices?.copied ??
			getTacticalPlayer(match, atkSide).frontRow[plan.attackerSlotIndex ?? 0]?.card.attacks?.[
				plan.attackIndex ?? 0
			];
		const exits = getForcedSwitchSpots(match, usedAttack);
		const humanDefends = match.mode === 'local-pvp' || defSide === 'p1';
		if (
			exits.length > 1 &&
			humanDefends &&
			!plan.willKo &&
			!trapOutcome?.negateAttack &&
			!attackChoices?.enemySwitchId
		) {
			return askSpot({
				title: `${usedAttack?.name}: 대신 나갈 포켓몬을 고르세요`,
				chooser: match.mode === 'local-pvp' ? getTacticalPlayer(match, defSide).name : undefined,
				spots: exits,
				choose: (spot) => {
					attackChoices = {
						...attackChoices,
						enemySwitchId: getMonsterAt(match, spot)?.instanceId
					};
					playAttackSequence(plan, trapOutcome);
				}
			});
		}
		chainCause = null;
		const choices = attackChoices;
		attackChoices = undefined;
		const hideCoins = coinsShown;
		coinsShown = false;
		const sniped = findSniped(choices)?.mon;
		const aSlot = plan.attackerSlotIndex ?? 0;
		const tSlot = trapOutcome?.redirectedTargetSlot ?? plan.targetSlotIndex ?? 0;
		const aIdx = plan.attackIndex ?? 0;

		if (trapOutcome?.negateAttack) {
			runTurnChange(() => commitTacticalAttack(match, aSlot, aIdx, tSlot, trapOutcome, choices), 0);
			return;
		}

		const atkPlayer = getTacticalPlayer(match, atkSide);
		const defPlayer = getTacticalPlayer(match, defSide);
		const liveAtk = atkPlayer.frontRow[aSlot];
		const liveDef = defPlayer.frontRow[tSlot];
		if (!liveAtk || !liveDef) {
			runTurnChange(() => commitTacticalAttack(match, aSlot, aIdx, tSlot, trapOutcome, choices), 0);
			return;
		}

		lastAttackers[atkSide] = liveAtk.card;
		vfxSeq += 1;
		const motionId = `tac-avfx-${vfxSeq}`;
		localAttackVfx = {
			id: motionId,
			phase: 'windup',
			attacker: atkSide,
			attackerName: liveAtk.card.name,
			defenderName: sniped
				? sniped.card.name
				: liveDef.faceDown
					? `출전 ${tSlot + 1}`
					: liveDef.card.name,
			attackName: plan.attackName ?? liveAtk.card.attacks?.[aIdx]?.name ?? '공격',
			element: plan.element ?? liveAtk.card.types?.[0] ?? 'Colorless',
			damage: plan.previewDamage ?? 30,
			hitWeakness: Boolean(plan.hitWeakness),
			isKo: Boolean(plan.willKo),
			attackerInstanceId: liveAtk.instanceId,
			defenderInstanceId: plan.selfOnly
				? liveAtk.instanceId
				: (sniped ?? liveDef).instanceId,
			selfOnly: plan.selfOnly
		};

		later(ATTACK_HIT_MS, () => {
			let res: ReturnType<typeof commitTacticalAttack> = {};
			runTurnChange(() => {
				res = commitTacticalAttack(match, aSlot, aIdx, tSlot, trapOutcome, choices);
			}, 820);
			if (res.flippedCard) {
				emitCardVfx(
					'evolution',
					res.flippedCard,
					defSide,
					`🔄 강제 플립 [${res.flippedCard.name}]!`,
					res.flippedCard.tactical.flipEffect ?? '피격 반전 효과 발동'
				);
			}
			if (localAttackVfx?.id === motionId) {
				localAttackVfx = {
					...localAttackVfx,
					phase: 'impact',
					damage: res.finalDamage ?? localAttackVfx.damage,
					hitWeakness: res.hitWeakness ?? localAttackVfx.hitWeakness,
					isKo: res.isKo ?? localAttackVfx.isKo,
					// 고르기 전에 이미 보여 준 동전은 다시 던지지 않는다
					coinResults: hideCoins ? undefined : res.coinResults,
					effectBadges: res.effectBadges,
					extraHits: res.extraHits,
					missed: res.missed
				};
			}
			const lingerMs = res.coinResults?.length ? 1100 : 860;
			later(lingerMs, () => {
				if (localAttackVfx?.id === motionId) localAttackVfx = null;
				// AI가 내 패를 보는 것은 화면에 보여 줄 것이 없다
				if (res.revealedHand && (match.mode === 'local-pvp' || atkSide === 'p1')) {
					revealedHand = res.revealedHand;
				}
			});
		});
	}

	// 상대 차례: 행동을 하나씩 보여 주고, 앞 행동의 연출이 끝나면 다음으로 넘어간다
	$effect(() => {
		void aiTick;
		if (
			match.mode !== 'online-sim' ||
			match.activePlayer !== 'p2' ||
			match.winner ||
			match.pendingChain ||
			localAttackVfx ||
			sequenceBusy ||
			resolvingAttack ||
			// 상대가 AI일 때만 기다려 준다. 유저끼리 싸우면 창을 봐도 진행된다
			covered ||
			showDeck ||
			showCatalog ||
			revealedHand ||
			opening ||
			choosing
		) {
			return;
		}
		const timer = setTimeout(playAiStep, aiDelay);
		return () => clearTimeout(timer);
	});

	function playAiStep() {
		aiActions ??= tacticalAiActions(match);
		const step = aiActions.next();
		if (!step.done) {
			const action = step.value;
			if (action?.kind === 'trainer-play') {
				const actions = aiActions;
				showTrainer(action.card, 'p2', () => {
					match.trainerPlay = null;
					actions.next();
					return match.trainerPlay;
				});
				aiDelay = AI_THINK_MS;
				return;
			}
			if (action) {
				const { kind, card, headline, subline, targetInstanceId, hidden } = action;
				emitCardVfx(kind, card, 'p2', headline, subline, targetInstanceId, hidden);
			}
			// 함정 응답을 기다리게 되면 응답 뒤에 처음부터 다시 살펴 남은 행동을 이어 간다
			if (match.pendingChain) aiActions = null;
			aiDelay = !action || PLACEMENT_VFX_KINDS.has(action.kind) ? AI_PLACEMENT_MS : AI_CUT_IN_MS;
			aiTick += 1;
			return;
		}
		aiActions = null;
		aiDelay = AI_THINK_MS;
		if (match.winner) return;
		const choice = chooseTacticalAiAttack(match);
		const firstTurnLock = match.turnNumber === 1 && match.activePlayer === match.firstPlayer;
		if (!choice || firstTurnLock) return endTacticalTurn(match);
		attackChoices = choice.choices;
		const prep = prepareTacticalAttack(
			match,
			choice.attackerSlotIndex,
			choice.attackIndex,
			choice.targetSlotIndex,
			false,
			choice.choices
		);
		if (prep.openedChain) return;
		if (prep.ready) playAttackSequence(prep);
		else endTacticalTurn(match);
	}

	// 상대 카드가 놓이는 장면 → 1번 사슬 → 내 응답 순서로 연다
	$effect(() => {
		const prompt = match.pendingChain;
		if (!prompt || sequenceBusy) return;
		const wait = untrack(() => (localCardVfx ? CHAIN_AFTER_PLACEMENT_MS : 0));
		const { attackerSlotIndex, attackIndex, targetSlotIndex, summonedSlotIndex } = prompt;
		const declareTimer = setTimeout(() => {
			if (prompt.trigger === 'on-summon') declareSummon(match.activePlayer, summonedSlotIndex ?? 0);
			else declareAttack(attackerSlotIndex ?? 0, attackIndex ?? 0, targetSlotIndex ?? 0);
		}, wait);
		const respondTimer = setTimeout(() => {
			respondingTrap = prompt.availableTrapSlotIndices[0] ?? null;
		}, wait + CHAIN_DECLARE_MS);
		return () => {
			clearTimeout(declareTimer);
			clearTimeout(respondTimer);
		};
	});

	function handlePickHandCard(card: TacticalCard) {
		selectedBenchSlot = null;
		if (selectedHandCardId === card.id) {
			selectedHandCardId = null;
			return;
		}
		selectedHandCardId = card.id;
		summonFaceDown = card.tactical.kind === 'flip-monster';
	}

	function handleClickMyFrontSlot(slotIdx: number) {
		const me = getTacticalPlayer(match, viewerId);
		const card = me.hand.find((c) => c.id === selectedHandCardId);
		if (!card) {
			const mon = me.frontRow[slotIdx];
			if (selectedBenchSlot !== null && match.activePlayer === viewerId) {
				if (!mon) return handleDeploy(selectedBenchSlot, slotIdx);
				selectedBenchSlot = null;
			}
			if (!mon) return void (aiming = null);
			if (mon.faceDown) {
				aiming = null;
				if (match.activePlayer === viewerId) {
					handleManualFlip(slotIdx);
				}
				return;
			}
			if (aim?.attackerSlot === slotIdx) return void (aiming = null);
			selectedAttackerSlot = slotIdx;
			startAim(slotIdx);
			return;
		}

		if (card.supertype === 'Pokémon' && !card.evolvesFrom) {
			const err = summonTacticalMonster(match, card.id, slotIdx, summonFaceDown);
			if (err) {
				if (me.summonedThisTurn) selectedHandCardId = null;
				return showError(err);
			}
			const placed = me.frontRow[slotIdx];
			emitCardVfx(
				summonFaceDown ? 'trap-set' : 'basic-summon',
				card,
				viewerId,
				summonFaceDown ? `🎴 세트` : `${card.name} 출전!`,
				`출전 ${slotIdx + 1}`,
				placed?.instanceId
			);
			selectedHandCardId = null;
			if (!summonFaceDown) selectedAttackerSlot = slotIdx;
		} else if (card.supertype === 'Pokémon' && card.evolvesFrom) {
			const err = evolveTacticalMonster(match, card.id, slotIdx);
			if (err) return showError(err);
			emitCardVfx(
				'evolution',
				card,
				viewerId,
				`${card.name} 진화!`,
				`HP ${card.hp} 각성`,
				me.frontRow[slotIdx]?.instanceId
			);
			selectedHandCardId = null;
		} else if (card.supertype === 'Energy') {
			const err = attachTacticalEnergy(match, card.id, slotIdx);
			if (err) {
				if (me.energyAttachedThisTurn) selectedHandCardId = null;
				return showError(err);
			}
			const mon = me.frontRow[slotIdx];
			emitCardVfx(
				'energy-attach',
				card,
				viewerId,
				`${mon?.faceDown ? `출전 ${slotIdx + 1}` : mon?.card.name} 차징!`,
				`${card.name} 부착`,
				mon?.instanceId
			);
			selectedHandCardId = null;
		} else if (card.supertype === 'Trainer' && card.tactical.kind === 'standard') {
			handlePlayInstant({ owner: viewerId, zone: 'front', slotIndex: slotIdx });
		} else if (card.tactical.kind === 'field') {
			showError('필드 카드는 중앙 공유 필드 존을 클릭해 세팅하세요.');
		} else if (card.tactical.kind === 'trap') {
			showError('함정 카드는 후열 함정 존(1~3)을 클릭해 세팅하세요.');
		}
	}

	function handleSetTrap(preferredSlot?: number) {
		const me = getTacticalPlayer(match, viewerId);
		const card = me.hand.find((c) => c.id === selectedHandCardId);
		if (!card) return;
		if (card.tactical.kind !== 'trap') {
			if (card.tactical.kind === 'field') {
				return showError('필드 카드는 중앙 공유 필드 존을 클릭해 세팅하세요.');
			}
			return showError('이 카드는 전열 출전 존(1~3)을 클릭해 세팅하세요.');
		}
		if (preferredSlot !== undefined && me.trapRow[preferredSlot] !== null) {
			return showError('이미 카드가 세팅된 함정 존입니다. 비어 있는 함정 존을 클릭해주세요.');
		}
		const err = setTacticalTrap(match, card.id, preferredSlot);
		if (err) return showError(err);
		const placed = me.trapRow.find((t) => t?.card.id === card.id);
		emitCardVfx(
			'trap-set',
			card,
			viewerId,
			'🪤 함정 세트',
			preferredSlot !== undefined ? `함정 ${preferredSlot + 1}` : '후열 함정 존',
			placed?.instanceId
		);
		selectedHandCardId = null;
	}

	/** 대상이 있는 카드는 누른 포켓몬에게 쓰고, 누르지 않았으면 고르게 한다 */
	function handlePlayInstant(pressed?: TacticalSpot) {
		const me = getTacticalPlayer(match, viewerId);
		const card = me.hand.find((c) => c.id === selectedHandCardId);
		if (!card) return;
		const aim = card.supertype === 'Trainer' ? getTrainerAim(match, card) : null;
		if (!aim) return playInstant(card);
		if (aim.spots.length === 0) return showError(aim.missing);
		if (!pressed || !getMonsterAt(match, pressed)) {
			return askSpot({
				title: aim.title,
				spots: aim.spots,
				cancel: () => {},
				choose: (spot) => playAimed(card, spot)
			});
		}
		const fits = aim.spots.some(
			(s) =>
				s.owner === pressed.owner && s.zone === pressed.zone && s.slotIndex === pressed.slotIndex
		);
		if (!fits) return showError(`밝게 표시된 포켓몬에게 '${card.name}' 카드를 쓰세요.`);
		playAimed(card, pressed);
	}

	/** 초련은 나올 포켓몬을 맞는 쪽이 고른다. AI는 스스로 고른다 */
	function playAimed(card: TacticalCard, target: TacticalSpot) {
		if (card.name !== '초련' || match.mode !== 'local-pvp') return playInstant(card, { target });
		askSpot({
			title: '초련: 대신 나갈 포켓몬을 고르세요',
			chooser: getTacticalPlayer(match, target.owner).name,
			spots: getExitSpots(match),
			choose: (spot) =>
				playInstant(card, { target, exitId: getMonsterAt(match, spot)?.instanceId })
		});
	}

	function playInstant(
		card: TacticalCard,
		picked?: Parameters<typeof playTacticalFieldOrSupporter>[2]
	) {
		if (card.supertype === 'Trainer' && card.tactical.kind === 'standard') {
			const blocked = getTrainerBlockReason(match, card);
			if (blocked) return showError(blocked);
			selectedHandCardId = null;
			return showTrainer(card, match.activePlayer, () => {
				const err = playTacticalFieldOrSupporter(match, card.id, picked);
				showError(err);
				return err ? null : match.trainerPlay;
			});
		}
		const err = playTacticalFieldOrSupporter(match, card.id, picked);
		if (err) return showError(err);
		emitCardVfx('field-deploy', card, viewerId, `🏟️ 공유 필드 [${card.name}] 전개!`, card.tactical.fieldEffect ?? '');
		selectedHandCardId = null;
	}

	function handleManualFlip(slotIdx: number) {
		const me = getTacticalPlayer(match, viewerId);
		const mon = me.frontRow[slotIdx];
		if (!mon) return;
		const card = mon.card;
		const instId = mon.instanceId;
		const err = manualFlipMonster(match, slotIdx);
		if (err) return showError(err);
		selectedAttackerSlot = slotIdx;
		emitCardVfx(
			'evolution',
			card,
			viewerId,
			`🔄 플립 발동 [${card.name}]!`,
			card.tactical.activeFlipBonus ?? card.tactical.flipEffect ?? '능동 반전 보너스 발동!',
			instId
		);
	}

	function handleFireFreeTrap(slotIdx: number) {
		if (choosing) return;
		const owner = viewerId;
		const trap = getTacticalPlayer(match, owner).trapRow[slotIdx];
		const fire = (chosen?: number) => showError(activateFreeChainTrap(match, owner, slotIdx, chosen));
		const aim = trap && getTrapSpots(match, owner, trap.card);
		if (!aim || aim.spots.length === 0 || match.pendingChain) return fire();
		askSpot({ ...aim, cancel: () => {}, choose: (spot) => fire(spot.slotIndex) });
	}

	const cleanMonName = (name: string) => name.replace(/\s*\[FLIP\]$/, '');
	const pickerAttacker = $derived(getTacticalPlayer(match, viewerId).frontRow[selectedAttackerSlot]);
	const canAct = $derived(
		match.activePlayer === viewerId &&
			!match.winner &&
			!match.pendingChain &&
			!localAttackVfx &&
			!sequenceBusy &&
			!opening &&
			!choosing
	);
	const aim = $derived.by<AttackAim | null>(() => {
		if (!aiming || !canAct || resolvingAttack) return null;
		const { attackerSlot, attackIndex, first } = aiming;
		const attacker = getTacticalPlayer(match, viewerId).frontRow[attackerSlot];
		if (!attacker || attacker.faceDown) return null;
		const optionsOf = (index: number) => getAimOptions(match, attackerSlot, index);
		const same = (s: TacticalSpot) =>
			s.owner === first?.owner && s.zone === first.zone && s.slotIndex === first.slotIndex;
		const targets = attackIndex === null ? [] : optionsOf(attackIndex);
		return {
			attackerSlot,
			attackIndex,
			targets: targets.toSorted((a, b) => Number(same(b.spot)) - Number(same(a.spot))),
			moves: (attacker.card.attacks ?? []).map((atk, index) => {
				const spec = parseAttackBonusSpec(atk.text, atk.damage);
				return {
					index,
					name: atk.name,
					cost: atk.cost,
					damage: spec.copyAttack ? '복사' : atk.damage || (spec.textDamage ? String(spec.textDamage) : ''),
					text: atk.text || undefined,
					hitWeakness: index === attackIndex && Boolean(targets[0]?.hitWeakness),
					disabledReason: getAttackBlockReason(match, attacker, index)
				};
			})
		};
	});
	const readiness = $derived(
		canAct && !resolvingAttack && !aim
			? getTacticalPlayer(match, viewerId).frontRow.map((mon) => getReadiness(match, mon))
			: []
	);

	function startAim(attackerSlot: number, first?: TacticalSpot) {
		if (!canAct || resolvingAttack) return;
		if (getTacticalPlayer(match, viewerId).attackedThisTurn) {
			return showError('이번 턴 공격을 마쳤습니다. 함정을 놓거나 턴을 끝내세요.');
		}
		selectedAttackerSlot = attackerSlot;
		selectedHandCardId = null;
		selectedBenchSlot = null;
		aiming = { attackerSlot, attackIndex: pickAttackToAim(match, attackerSlot), first };
	}

	function handleAimMove(attackIndex: number) {
		if (!aim) return;
		const reason = aim.moves[attackIndex]?.disabledReason;
		if (reason) return showError(reason);
		aiming = { attackerSlot: aim.attackerSlot, attackIndex };
	}

	/** 겨눈 자리를 누르면 공격한다 */
	function handleAimSpot(spot: TacticalSpot) {
		if (!aim || aim.attackIndex === null || resolvingAttack || choosing) return;
		const { attackerSlot, attackIndex } = aim;
		const { targetSlot, choices } = resolveAim(match, attackerSlot, attackIndex, spot);
		aiming = null;
		selectedTargetSlot = targetSlot;
		gatherAttackChoices(attackIndex, attackerSlot, targetSlot, choices);
	}

	function handleDeploy(benchIdx: number, slotIdx: number) {
		const mon = getTacticalPlayer(match, viewerId).bench[benchIdx];
		const err = deployFromBench(match, benchIdx, slotIdx);
		selectedBenchSlot = null;
		if (err || !mon) return showError(err);
		selectedAttackerSlot = slotIdx;
		emitCardVfx('basic-summon', mon.card, viewerId, `${mon.card.name} 출전!`, `출전 ${slotIdx + 1}`, mon.instanceId);
	}

	function handleClickMyBenchSlot(benchIdx: number) {
		aiming = null;
		if (match.activePlayer !== viewerId) return;
		const me = getTacticalPlayer(match, viewerId);
		const mon = me.bench[benchIdx];
		const card = me.hand.find((c) => c.id === selectedHandCardId);
		if (!card) {
			if (!mon) return;
			if (selectedBenchSlot === benchIdx) {
				selectedBenchSlot = null;
				return;
			}
			const blocked = getDeployBlockReason(match, benchIdx);
			// 화석은 출전할 자리가 없어도 버릴 수 있게 고른다
			if (blocked) return showError(blocked);
			if (!me.frontRow.includes(null) && mon.card.tactical.fossil) {
				selectedBenchSlot = benchIdx;
				return;
			}
			if (!me.frontRow.includes(null)) {
				return showError('출전 존이 가득 찼습니다. 출전 중인 포켓몬을 후퇴시켜 교대하세요.');
			}
			selectedBenchSlot = benchIdx;
			return showError('빈 출전 존을 누르면 출전합니다.');
		}
		if (card.supertype === 'Pokémon' && !card.evolvesFrom) {
			const err = placeOnBench(match, card.id, benchIdx);
			if (err) return showError(err);
			emitCardVfx('basic-summon', card, viewerId, card.name, '대기', me.bench[benchIdx]?.instanceId);
		} else if (card.supertype === 'Pokémon') {
			const err = evolveTacticalMonster(match, card.id, benchIdx, 'bench');
			if (err) return showError(err);
			showError(`대기 중인 포켓몬이 '${card.name}'(으)로 진화했습니다.`);
		} else if (card.supertype === 'Energy') {
			const err = attachTacticalEnergy(match, card.id, benchIdx, 'bench');
			if (err) return showError(err);
			emitCardVfx('energy-attach', card, viewerId, card.name, '대기', me.bench[benchIdx]?.instanceId);
		} else if (mon && card.supertype === 'Trainer' && card.tactical.kind === 'standard') {
			return handlePlayInstant({ owner: viewerId, zone: 'bench', slotIndex: benchIdx });
		} else {
			return showError('이 카드는 대기 자리에 쓸 수 없습니다.');
		}
		selectedHandCardId = null;
	}

	function handleOpenRetreat() {
		if (!canAct || resolvingAttack) return;
		const blocked = getRetreatBlockReason(match, selectedAttackerSlot);
		if (blocked) return showError(blocked);
		selectedHandCardId = null;
		selectedBenchSlot = null;
		aiming = null;
		retreatOpen = true;
	}

	function handleDiscardFossil() {
		if (!canAct || resolvingAttack) return;
		const onBench = selectedBenchSlot !== null;
		const slot = selectedBenchSlot ?? selectedAttackerSlot;
		aiming = null;
		selectedBenchSlot = null;
		showError(discardFossil(match, onBench ? 'bench' : 'front', slot));
	}

	const retreatOptions = $derived.by<RetreatOption[]>(() => {
		const me = getTacticalPlayer(match, viewerId);
		return me.bench.map((mon, index) => {
			const possible = canRetreatTo(me, selectedAttackerSlot, index);
			return {
				index,
				label: mon ? `교대 · ${cleanMonName(mon.card.name)}` : `대기 ${index + 1} 빈자리로`,
				note: mon
					? `HP ${Math.max(0, (mon.card.hp ?? 70) - mon.damage)}/${mon.card.hp ?? 70} · 에너지 ${mon.attachedEnergies.length}개`
					: possible
						? '출전 존을 비웁니다'
						: '출전 존이 비게 되어 고를 수 없습니다',
				disabled: !possible
			};
		});
	});

	function handleRetreat(benchIdx: number) {
		retreatOpen = false;
		if (!canAct || resolvingAttack) return;
		const name = cleanMonName(pickerAttacker?.card.name ?? '');
		const err = retreatTacticalMonster(match, selectedAttackerSlot, benchIdx);
		if (err) return showError(err);
		showError(`'${name}' 후퇴! 대기 ${benchIdx + 1}로 옮겼습니다.`);
	}

	function handleClickOppFrontSlot(slotIdx: number) {
		const opp = getTacticalPlayer(match, viewerId === 'p1' ? 'p2' : 'p1');
		if (!opp.frontRow[slotIdx]) return;
		const card = getTacticalPlayer(match, viewerId).hand.find((c) => c.id === selectedHandCardId);
		// 상대에게 쓰는 카드를 골랐으면 공격하지 않고 그 카드를 쓴다
		if (card?.supertype === 'Trainer' && getTrainerAim(match, card)?.spots.some((s) => s.owner === opp.id)) {
			return handlePlayInstant({ owner: opp.id, zone: 'front', slotIndex: slotIdx });
		}
		selectedTargetSlot = slotIdx;
		if (!canAct || resolvingAttack) return;
		if (aim) {
			return showError(
				aim.attackIndex === null
					? '공격할 수 있는 다른 포켓몬을 누르세요.'
					: '밝게 표시된 카드를 누르세요.'
			);
		}
		// 고른 포켓몬이 공격할 수 없으면 공격할 수 있는 포켓몬으로 겨눈다
		const slots = [selectedAttackerSlot, 0, 1, 2];
		const attacker = slots.find((i) => pickAttackToAim(match, i) !== null) ?? selectedAttackerSlot;
		if (!pickerAttacker || pickerAttacker.faceDown) {
			if (pickAttackToAim(match, attacker) === null) {
				return showError('공격할 내 포켓몬(앞면)이 없습니다.');
			}
		}
		startAim(attacker, { owner: opp.id, zone: 'front', slotIndex: slotIdx });
	}

	/** 기술이 고르게 하는 것을 하나씩 물은 뒤에 공격한다 */
	function gatherAttackChoices(
		atkIdx: number,
		attackerSlot: number,
		targetSlot: number,
		choices: AttackChoices
	): void {
		const request = nextAttackChoice(match, attackerSlot, atkIdx, targetSlot, choices);
		const again = () => gatherAttackChoices(atkIdx, attackerSlot, targetSlot, choices);
		if (request?.kind === 'move') {
			const payable = request.moves.filter((m) => m.payable);
			if (payable.length === 1) {
				request.choose(payable[0].attack);
				return again();
			}
			moveChoice = {
				...request,
				choose: (attack) => {
					moveChoice = null;
					request.choose(attack);
					again();
				}
			};
			return;
		}
		if (request) {
			if (choices.coins && request.spots.length > 1) coinsShown = true;
			return askSpot({
				title: request.title,
				coins: choices.coins,
				spots: request.spots,
				cancel: request.cancellable ? () => {} : undefined,
				choose: (spot) => {
					request.choose(spot);
					again();
				}
			});
		}
		// 출전 포켓몬을 새로 골랐으면 그 포켓몬을 공격한다
		const { frontRow } = getTacticalPlayer(match, match.activePlayer === 'p1' ? 'p2' : 'p1');
		const aimed = frontRow.findIndex((m) => m !== null && m.instanceId === choices.snipeId);
		launchAttack(atkIdx, attackerSlot, aimed >= 0 ? aimed : targetSlot, choices);
	}

	function launchAttack(
		atkIdx: number,
		attackerSlotIndex: number,
		targetSlotIndex: number,
		choices: AttackChoices
	) {
		attackChoices = choices;
		const prep = prepareTacticalAttack(
			match,
			attackerSlotIndex,
			atkIdx,
			targetSlotIndex,
			false,
			choices
		);
		if (prep.error) return showError(prep.error);
		if (prep.openedChain) return;

		if (prep.aiTrapSlotToFire !== undefined) {
			const trapSlot = prep.aiTrapSlotToFire;
			resolvingAttack = true;
			declareAttack(attackerSlotIndex, atkIdx, targetSlotIndex);
			later(CHAIN_DECLARE_MS, () => {
				const outcome = resolveTrapSlot(match, 'p2', trapSlot, { attackerSlotIndex, targetSlotIndex });
				continueAttackAfterTrap(attackerSlotIndex, atkIdx, targetSlotIndex, outcome);
			});
			return;
		}

		if (prep.ready) {
			playAttackSequence(prep);
		}
	}

	function handleRespondChain(chosenTrapSlot: number | null, chosenSlot?: number) {
		const prompt = match.pendingChain;
		if (!prompt) return;
		if (chosenTrapSlot !== null && chosenSlot === undefined) {
			const trap = getTacticalPlayer(match, prompt.defender).trapRow[chosenTrapSlot];
			const aim = trap && getTrapSpots(match, prompt.defender, trap.card, prompt.targetSlotIndex);
			if (aim && aim.spots.length > 0) {
				return askSpot({
					...aim,
					chooser:
						match.mode === 'local-pvp' ? getTacticalPlayer(match, prompt.defender).name : undefined,
					cancel: () => {},
					choose: (spot) => handleRespondChain(chosenTrapSlot, spot.slotIndex)
				});
			}
		}
		match.pendingChain = null;
		respondingTrap = null;

		let outcome: TrapResolutionOutcome | undefined;
		if (chosenTrapSlot !== null) {
			outcome = resolveTrapSlot(match, prompt.defender, chosenTrapSlot, {
				attackerSlotIndex: prompt.attackerSlotIndex,
				targetSlotIndex: prompt.targetSlotIndex,
				summonedSlotIndex: prompt.summonedSlotIndex,
				chosenSlot
			});
		} else {
			pushTacticalLog(match, prompt.defender, '체인 발동을 패스했습니다.', 'rule');
		}

		if (prompt.trigger !== 'on-attack' && chosenTrapSlot === null) chainCause = null;
		if (match.winner || prompt.trigger !== 'on-attack') return;
		continueAttackAfterTrap(
			prompt.attackerSlotIndex ?? 0,
			prompt.attackIndex ?? 0,
			prompt.targetSlotIndex ?? 0,
			outcome
		);
	}

	/** 함정 단계가 모두 끝난 뒤에 남은 공격을 이어 간다 */
	function continueAttackAfterTrap(
		attackerSlot: number,
		attackIndex: number,
		targetSlot: number,
		outcome?: TrapResolutionOutcome
	) {
		resolvingAttack = true;
		const go = () => {
			resolvingAttack = false;
			if (match.winner) {
				chainCause = null;
				return;
			}
			const followUp = prepareTacticalAttack(
				match,
				attackerSlot,
				attackIndex,
				outcome?.redirectedTargetSlot ?? targetSlot,
				true,
				attackChoices
			);
			playAttackSequence(
				{
					...followUp,
					attackerSideId: match.activePlayer,
					attackerSlotIndex: attackerSlot,
					targetSlotIndex: targetSlot,
					attackIndex
				},
				outcome
			);
		};
		if (outcome?.activated) afterSequence.push(go);
		else later(80, go);
	}

	function handleEndTurn() {
		if (!canAct || resolvingAttack) return;
		const blocked = getEndTurnBlockReason(match);
		if (blocked) return showError(blocked);
		const { frontRow, rescue } = getTacticalPlayer(match, viewerId);
		const warning =
			rescue?.turnsLeft === 1
				? '지금 끝내면 집니다. 끝내려면 한 번 더 누르세요.'
				: frontRow.some((mon) => getReadiness(match, mon)?.ready)
					? '공격할 수 있습니다. 끝내려면 한 번 더 누르세요.'
					: null;
		if (warning && warnedTurn !== match.turnNumber) {
			warnedTurn = match.turnNumber;
			return showError(warning);
		}
		clock.endedInTime(match.activePlayer);
		finishTurn();
	}

	function finishTurn() {
		aiming = null;
		selectedHandCardId = null;
		selectedBenchSlot = null;
		runTurnChange(() => endTacticalTurn(match), 0);
	}

	/** 유저끼리 싸울 때 지금 누구의 시간이 흐르는지. 이펙트가 나오거나 기기를 넘기는 동안에는 멈춘다 */
	const clockMode = $derived.by<'turn' | 'response' | null>(() => {
		if (match.mode !== 'local-pvp' || match.winner || opening || passShield) return null;
		if (localAttackVfx || localCardVfx || sequenceBusy || resolvingAttack) return null;
		if (boardChoice?.chooser) return 'response';
		if (match.pendingChain) return respondingTrap === null ? null : 'response';
		return 'turn';
	});
	$effect(() => {
		void match.turnNumber;
		untrack(() => clock.startTurn());
	});
	$effect(() => {
		const mode = clockMode;
		if (!mode) return;
		if (mode === 'response') untrack(() => clock.startResponse());
		let last = performance.now();
		const timer = setInterval(() => {
			const now = performance.now();
			// 앱을 나갔다 온 시간은 세지 않는다
			const seconds = Math.min(1, (now - last) / 1000);
			last = now;
			if (mode === 'response') {
				if (clock.spendResponse(seconds)) skipResponse();
			} else if (clock.spendTurn(match.activePlayer, seconds)) {
				runOutOfTime();
			}
		}, 250);
		return () => clearInterval(timer);
	});

	/** 시간 안에 답하지 않으면 함정은 쓰지 않고, 골라야 하는 것은 앞에서부터 고른다 */
	function skipResponse() {
		if (boardChoice) boardChoice.choose(boardChoice.spots[0]);
		else handleRespondChain(null);
	}

	/** 고르던 것을 정리하고, 출전 존이 비었으면 포켓몬을 내보낸 뒤 턴을 끝낸다 */
	function runOutOfTime() {
		if (boardChoice) {
			if (boardChoice.cancel) boardChoice.cancel();
			else boardChoice.choose(boardChoice.spots[0]);
			return;
		}
		const move = moveChoice?.moves.find((m) => m.payable);
		if (moveChoice && move) return moveChoice.choose(move.attack);
		retreatOpen = false;
		showDeck = false;
		const side = match.activePlayer;
		const { hand, frontRow } = getTacticalPlayer(match, side);
		const basic = hand.find((c) => c.supertype === 'Pokémon' && !c.evolvesFrom);
		if (
			getEndTurnBlockReason(match) &&
			basic &&
			summonTacticalMonster(match, basic.id, 0, false) === null
		) {
			emitCardVfx('basic-summon', basic, side, `${basic.name} 출전!`, '출전 1', frontRow[0]?.instanceId);
			return;
		}
		if (clock.timedOut(side)) return loseByTime(match, side);
		finishTurn();
	}

	/** 순서가 정해졌고 아직 끝나지 않은 경기인지 */
	export function isMatchRunning(): boolean {
		return !opening && match.winner === null;
	}

	export function openCatalog() {
		showCatalog = true;
	}

	export function sendEmote(emote: string) {
		const me = getTacticalPlayer(match, viewerId);
		me.lastEmote = emote;
		pushTacticalLog(match, viewerId, `💬 "${emote}"`);
	}

	const turnName = (id: PlayerId) =>
		mode === 'local-pvp' ? (id === 'p1' ? '1P 턴' : '2P 턴') : id === 'p1' ? '내 턴' : '상대 턴';

	function handleOpened() {
		opening = false;
		// 2인 대전에서 2P가 먼저면 기기를 넘기고 시작한다
		if (mode === 'local-pvp' && match.activePlayer === 'p2') passShield = true;
	}

	function handleClickMyTrapSlot(slotIdx: number) {
		if (match.pendingChain) {
			const usable = match.pendingChain.availableTrapSlotIndices.includes(slotIdx);
			if (respondingTrap !== null && usable) respondingTrap = slotIdx;
			return;
		}
		if (selectedHandCardId) {
			handleSetTrap(slotIdx);
			return;
		}
		const me = getTacticalPlayer(match, viewerId);
		const t = me.trapRow[slotIdx];
		if (!t) return;
		if (t.card.tactical.trapTrigger === 'free-chain') {
			handleFireFreeTrap(slotIdx);
		} else if (t.setTurn === match.turnNumber) {
			showError('세트한 첫 턴에는 함정을 발동할 수 없습니다.');
		} else {
			showError('상대 소환·공격 선언 시 자동 체인으로 발동하는 함정입니다.');
		}
	}
</script>

<TacticalTable
	{match}
	{viewerId}
	wide={!isMobileLayout}
	calm={covered || result !== null || showDeck || revealedHand !== null || showCatalog || passShield}
	notice={noticeToast}
	{stadiumId}
	{holoProjection}
	{previewFieldCard}
	cardVfx={mergedCardVfx}
	attackVfx={mergedAttackVfx}
	knockouts={knockoutFx}
	{knockoutsHeld}
	{trapStage}
	{trainerStage}
	choice={boardChoice}
	opening={opening
		? {
				won: match.firstPlayer === 'p1',
				caller: mode === 'local-pvp' ? '1P' : undefined,
				turnLabel: turnName(match.firstPlayer)
			}
		: null}
	onOpened={handleOpened}
	{aim}
	clock={match.mode === 'local-pvp' && !opening ? clock.view(match.activePlayer) : null}
	responseLeft={clockMode === 'response' ? clock.responseLeft : null}
	{readiness}
	endWarned={warnedTurn === match.turnNumber && canAct}
	onAimMove={handleAimMove}
	onAimSpot={handleAimSpot}
	onCancelAim={() => (aiming = null)}
	picking={moveChoice !== null}
	{heldDamage}
	{chainLinks}
	{respondingTrap}
	{chainGuard}
	onSelectChainTrap={(slot) => (respondingTrap = slot)}
	{arrivingCardIds}
	{selectedHandCardId}
	{summonFaceDown}
	{selectedAttackerSlot}
	{selectedTargetSlot}
	{selectedBenchSlot}
	{onExit}
	{onOpenMenu}
	onOpenDeck={() => (showDeck = true)}
	onOpenRetreat={handleOpenRetreat}
	onDiscardFossil={handleDiscardFossil}
	onPickHandCard={handlePickHandCard}
	onToggleSummonFaceDown={(v) => (summonFaceDown = v)}
	onPlayInstantCard={() => handlePlayInstant()}
	onClickMyFrontSlot={handleClickMyFrontSlot}
	onClickOppFrontSlot={handleClickOppFrontSlot}
	onClickMyBenchSlot={handleClickMyBenchSlot}
	onClickMyTrapSlot={handleClickMyTrapSlot}
	onFireFreeTrap={handleFireFreeTrap}
	onEndTurn={handleEndTurn}
	onRespondChain={handleRespondChain}
	onInspect={onInspectCard}
/>

{#if moveChoice}
	{@const moves = moveChoice.moves}
	<AttackPicker
		attackerName={cleanMonName(pickerAttacker?.card.name ?? '')}
		targetName={moveChoice.title}
		color={getElementVfx(pickerAttacker?.card.types?.[0] ?? 'Colorless').primary}
		targetHp={null}
		besideSlot={isMobileLayout ? null : selectedAttackerSlot}
		options={moves.map(({ owner, attack, payable }, index) => ({
			index,
			name: `${attack.name} · ${cleanMonName(owner)}`,
			cost: attack.cost,
			damage: attack.damage || '0',
			text: attack.text || undefined,
			hitWeakness: false,
			disabledReason: payable ? undefined : '에너지가 부족합니다.'
		}))}
		onpick={(index) => moveChoice?.choose(moves[index].attack)}
		onclose={() => (moveChoice = null)}
	/>
{/if}

{#if retreatOpen && canAct && pickerAttacker}
	<RetreatSheet
		name={cleanMonName(pickerAttacker.card.name)}
		options={retreatOptions}
		onpick={handleRetreat}
		onclose={() => (retreatOpen = false)}
	/>
{/if}

{#if revealedHand}
	<MyDeckSheet
		title="👀 상대 패"
		cards={revealedHand}
		onclose={() => (revealedHand = null)}
		oninspect={onInspectCard}
	/>
{/if}

{#if showDeck}
	<MyDeckSheet
		cards={startingDecks[viewerId]}
		remaining={getTacticalPlayer(match, viewerId).deck.length}
		onclose={() => (showDeck = false)}
		oninspect={onInspectCard}
	/>
{/if}

{#if showCatalog}
	<TacticalCatalogModal
		onclose={() => (showCatalog = false)}
		oninspect={(c) => onInspectCard(c)}
	/>
{/if}

{#if passShield && !match.winner && !revealedHand}
	<div class="tac-modal-mask">
		<div class="tac-modal-card">
			<div style="font-size:2.4rem;">🙈</div>
			<h3>{getTacticalPlayer(match, match.activePlayer).name}에게 기기를 넘겨주세요</h3>
			<p>뒷면 매복 카드와 함정 카드가 노출되지 않도록 화면을 보호하고 있습니다.</p>
			<button type="button" class="tac-modal-btn" onclick={() => (passShield = false)}>
				내 손패 확인하고 턴 시작
			</button>
		</div>
	</div>
{/if}

{#if trapStage || trainerStage || resolvingAttack}
	<!-- 함정이나 서포트가 진행되는 동안 다른 조작을 막고, 누르면 지금 단계를 넘긴다 -->
	<button type="button" class="sequence-skip" aria-label="다음 단계로" onclick={skipStep}></button>
{/if}

{#if result}
	<BattleResult
		won={result.won}
		winnerName={match.mode === 'local-pvp' && match.winner
			? getTacticalPlayer(match, match.winner).name
			: undefined}
		hero={result.hero}
		detail={resultDetail}
		reward={resultReward}
		onrestart={() => (result?.demo ? (result = null) : restartMatch(archetypeId))}
		onexit={result.demo ? undefined : onExit}
	/>
{/if}

<style>
	.sequence-skip {
		position: fixed;
		inset: 0;
		z-index: 80;
		border: none;
		background: transparent;
	}
	.tac-modal-mask {
		position: fixed;
		inset: 0;
		background: rgba(5, 8, 18, 0.84);
		backdrop-filter: blur(8px);
		display: grid;
		place-items: center;
		z-index: 95;
		padding: 1rem;
	}
	.tac-modal-card {
		max-width: 400px;
		width: 100%;
		background: #11182c;
		border: 1px solid rgba(250, 204, 21, 0.45);
		border-radius: 22px;
		padding: 1.6rem;
		text-align: center;
		color: #fff;
	}
	.tac-modal-card p {
		color: #94a3b8;
		font-size: 0.85rem;
		margin: 0.5rem 0 1.2rem;
	}
	.tac-modal-btn {
		padding: 0.72rem 1.4rem;
		border-radius: 12px;
		border: none;
		background: linear-gradient(135deg, #facc15, #f97316);
		color: #0f172a;
		font-weight: 900;
		cursor: pointer;
	}
</style>
