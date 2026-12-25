<script lang="ts">
	import { untrack } from 'svelte';
	import { canPayAttackCost, type PlayerId } from '#lib/domain/battle-engine';
	import {
		activateFreeChainTrap,
		attachTacticalEnergy,
		createTacticalMatch,
		evolveTacticalMonster,
		canRetreatTo,
		deployFromBench,
		getDeployBlockReason,
		getRetreatBlockReason,
		placeOnBench,
		manualFlipMonster,
		playTacticalFieldOrSupporter,
		retreatTacticalMonster,
		setTacticalTrap,
		summonTacticalMonster
	} from '#lib/domain/tactical-battle-engine';
	import type { TacticalCard } from '#lib/domain/tactical-catalog';
	import {
		chooseTacticalAiAttack,
		commitTacticalAttack,
		endTacticalTurn,
		isAttackLockedByOverheat,
		parseTacticalDamage,
		prepareTacticalAttack,
		previewTacticalDamage,
		runTacticalAiMainStep,
		type PreparedTacticalAttack
	} from '#lib/domain/tactical-combat';
	import { getTacticalPlayer, pushTacticalLog } from '#lib/domain/tactical-effects';
	import { resolveTrapSlot, type TrapResolutionOutcome } from '#lib/domain/tactical-trap-effects';
	import type {
		TacticalArchetypeId,
		TacticalKnockout,
		TacticalMatchState
	} from '#lib/domain/tactical-types';
	import type { BattleLeagueId, TcgCard } from '#lib/domain/types';
	import { LEAGUE_CONFIGS } from '#lib/domain/leveling-system';
	import { collectionStore } from '#lib/services/collection-store.svelte';
	import { ATTACK_HIT_MS, KNOCKOUT_FX_MS } from './fx/fx-presets';
	import BattleResult from './BattleResult.svelte';
	import RetreatSheet, { type RetreatOption } from './RetreatSheet.svelte';
	import AttackPicker from './AttackPicker.svelte';
	import type { AttackOption } from './battle-helpers';
	import TacticalCatalogModal from './TacticalCatalogModal.svelte';
	import MyDeckSheet from './MyDeckSheet.svelte';
	import TacticalDesktopView from './TacticalDesktopView.svelte';
	import TacticalMobileView from './TacticalMobileView.svelte';
	import {
		getCardVfxDurationMs,
		PLACEMENT_VFX_KINDS,
		resolveCardElement,
		type AttackMotionVfxEvent,
		type CardPlayVfxEvent,
		type CardPlayVfxKind,
		type StadiumThemeId
	} from './battle-vfx';

	let {
		leagueId,
		mode,
		isMobileLayout,
		framedMobile = false,
		stadiumId,
		holoProjection = true,
		previewFieldCard = null,
		showcaseCardVfx = null,
		showcaseAttackVfx = null,
		onInspectCard,
		onCompleteMatchReward
	}: {
		leagueId: BattleLeagueId;
		mode: 'online-sim' | 'local-pvp';
		isMobileLayout: boolean;
		framedMobile?: boolean;
		stadiumId: StadiumThemeId;
		holoProjection?: boolean;
		previewFieldCard?: TacticalCard | null;
		showcaseCardVfx?: CardPlayVfxEvent | null;
		showcaseAttackVfx?: AttackMotionVfxEvent | null;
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
	let selectedHandCardId = $state<string | null>(null);
	let summonFaceDown = $state(false);
	let selectedAttackerSlot = $state(0);
	let selectedTargetSlot = $state(0);
	let showCatalog = $state(false);
	let attackPickerOpen = $state(false);
	let retreatOpen = $state(false);
	let selectedBenchSlot = $state<number | null>(null);
	let passShield = $state(false);
	let rewardedRoomId = $state<string | null>(null);
	let noticeToast = $state<{ id: number; text: string } | null>(null);
	let toastTimer: ReturnType<typeof setTimeout> | null = null;
	let toastSeq = 0;

	let localCardVfx = $state<CardPlayVfxEvent | null>(null);
	let localAttackVfx = $state<AttackMotionVfxEvent | null>(null);
	let vfxSeq = 1;
	let aiRunning = false;
	// 함정 연출 대기 중 재공격·턴 종료로 상대 턴에 공격이 실행되는 것을 막음
	let resolvingAttack = false;

	let knockoutFx = $state.raw<TacticalKnockout[]>([]);
	let arrivingCardIds = $state.raw<string[]>([]);
	let knockoutTimer: ReturnType<typeof setTimeout> | undefined;
	let seenKnockouts = 0;
	/** 2인 대전에서 기절 이펙트가 끝날 때까지 화면을 돌리지 않고 붙잡아 둔다 */
	let heldViewer = $state<PlayerId | null>(null);
	/** 각자 마지막으로 공격한 포켓몬. 승리 화면의 주인공이 된다 */
	let lastAttackers: Partial<Record<PlayerId, TacticalCard>> = {};
	let result = $state.raw<{ won: boolean; hero: TacticalCard | null; demo: boolean } | null>(null);
	let demoSeq = 0;

	let viewerId = $derived<PlayerId>(
		// 2인 대전은 공격 연출이 끝난 뒤에 화면을 돌린다
		mode === 'online-sim' ? 'p1' : (localAttackVfx?.attacker ?? heldViewer ?? match.activePlayer)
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
		clearTimeout(knockoutTimer);
		knockoutFx = [];
		arrivingCardIds = [];
		seenKnockouts = 0;
		heldViewer = null;
		lastAttackers = {};
		result = null;
		match = createTacticalMatch(mode, leagueId, nextArch, resolveCustomDeck(nextArch));
		startingDecks = { p1: listDeck(match, 'p1'), p2: listDeck(match, 'p2') };
		showDeck = false;
		selectedHandCardId = null;
		summonFaceDown = false;
		selectedAttackerSlot = 0;
		selectedTargetSlot = 0;
		passShield = false;
		attackPickerOpen = false;
		retreatOpen = false;
		selectedBenchSlot = null;
		localCardVfx = null;
		localAttackVfx = null;
		aiRunning = false;
		resolvingAttack = false;
	}

	function playKnockouts(list: TacticalKnockout[]) {
		knockoutFx = [...knockoutFx, ...list];
		if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
			arrivingCardIds = [
				...arrivingCardIds,
				...list.filter((k) => k.taker === viewerId).flatMap((k) => k.prizes.map((c) => c.id))
			];
		}
		clearTimeout(knockoutTimer);
		knockoutTimer = setTimeout(() => {
			knockoutFx = [];
			arrivingCardIds = [];
			heldViewer = null;
		}, KNOCKOUT_FX_MS);
	}

	$effect(() => {
		const list = match.knockouts;
		if (list.length <= seenKnockouts) return;
		const fresh = list.slice(seenKnockouts);
		seenKnockouts = list.length;
		untrack(() => playKnockouts(fresh));
	});

	/** 차례가 넘어갈 수 있는 처리를 하고, 2인 대전이면 이펙트가 끝난 뒤에 기기를 넘기게 한다 */
	function runTurnChange(act: () => void, shieldDelayMs: number) {
		const before = match.knockouts.length;
		const prevActive = match.activePlayer;
		const viewer = viewerId;
		const pvp = match.mode === 'local-pvp';
		if (pvp) heldViewer = viewer;
		act();
		if (!pvp) return;
		const hasKnockout = match.knockouts.length > before;
		if (!hasKnockout) heldViewer = null;
		if (match.winner || match.activePlayer === prevActive) return;
		const delay = hasKnockout ? KNOCKOUT_FX_MS - 40 : shieldDelayMs;
		if (delay === 0) passShield = true;
		else setTimeout(() => (passShield = true), delay);
	}

	/** 시연 버튼: 경기 상태는 바꾸지 않고 이펙트만 보여 준다 */
	export function demoKnockout(ex: boolean) {
		if (knockoutFx.length > 0) return;
		const oppId: PlayerId = viewerId === 'p1' ? 'p2' : 'p1';
		const target = getTacticalPlayer(match, oppId).frontRow[selectedTargetSlot];
		const pool = startingDecks[viewerId].filter((c) => c.supertype === 'Pokémon');
		if (!target || pool.length === 0) return showError('상대 포켓몬이 있을 때 볼 수 있습니다.');
		demoSeq += 1;
		playKnockouts([
			{
				id: `demo-ko-${demoSeq}`,
				card: ex ? { ...target.card, subtypes: [...target.card.subtypes, 'ex'] } : target.card,
				faceDown: target.faceDown,
				owner: oppId,
				zone: 'front',
				slotIndex: selectedTargetSlot,
				taker: viewerId,
				prizes: pool.slice(0, ex ? 2 : 1).map((c, i) => ({ ...c, id: `demo-prize-${demoSeq}-${i}` }))
			}
		]);
	}

	export function demoResult(won: boolean) {
		if (match.winner) return;
		const mon = getTacticalPlayer(match, viewerId).frontRow.find((m) => m !== null);
		result = { won, hero: mon?.card ?? null, demo: true };
	}

	// 마지막 기절과 프라이즈 이펙트가 끝난 뒤에 결과 화면을 연다
	$effect(() => {
		const winner = match.winner;
		if (!winner) return;
		return untrack(() => {
			const online = match.mode === 'online-sim';
			const won = !online || winner === 'p1';
			const side = getTacticalPlayer(match, won ? winner : 'p1');
			const standing = [...side.frontRow, ...side.bench].find((m) => m !== null)?.card;
			const fallen = match.knockouts.findLast((k) => k.owner === side.id)?.card;
			const hero = (won ? lastAttackers[winner] : undefined) ?? standing ?? fallen ?? null;
			const timer = setTimeout(
				() => (result = { won, hero, demo: false }),
				match.knockouts.length > seenKnockouts || knockoutFx.length > 0 ? KNOCKOUT_FX_MS + 60 : 500
			);
			return () => clearTimeout(timer);
		});
	});

	const resultDetail = $derived.by(() => {
		if (!result) return '';
		const mineId = result.demo || match.mode === 'online-sim' ? viewerId : (match.winner ?? 'p1');
		const mine = getTacticalPlayer(match, mineId);
		const other = getTacticalPlayer(match, mineId === 'p1' ? 'p2' : 'p1');
		if (match.winner) {
			const loser = getTacticalPlayer(match, match.winner === 'p1' ? 'p2' : 'p1');
			const winner = getTacticalPlayer(match, match.winner);
			if (winner.prizes.length > 0 && winner.knockoutsScored < winner.targetKnockouts) {
				return loser === mine ? '내 덱이 바닥났어요' : '상대 덱이 바닥났어요';
			}
		}
		const taken = (p: typeof mine) => p.targetKnockouts - p.prizes.length;
		return `프라이즈 ${taken(mine)} : ${taken(other)}`;
	});
	const resultReward = $derived.by(() => {
		if (!result || match.mode !== 'online-sim') return undefined;
		const cfg = LEAGUE_CONFIGS[leagueId];
		return `경험치 +${result.won ? cfg.winExp : cfg.lossExp}`;
	});

	let prevKey = $state('');
	$effect(() => {
		const deckId = collectionStore.activeDeckId;
		const ready = collectionStore.getPlayableCardsForLeague('rookie20').ready;
		const key = `${mode}:${leagueId}:${deckId}:${ready}`;
		if (prevKey !== key) {
			const hadPrev = prevKey !== '';
			prevKey = key;
			const targetArch: TacticalArchetypeId = ready
				? hadPrev
					? 'my-deck'
					: archetypeId
				: archetypeId === 'my-deck'
					? 'psychic-flip'
					: archetypeId;
			restartMatch(targetArch);
		}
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
		if (toastTimer) clearTimeout(toastTimer);
		toastSeq += 1;
		const id = toastSeq;
		noticeToast = { id, text: msg };
		toastTimer = setTimeout(() => {
			if (noticeToast?.id === id) noticeToast = null;
		}, 2100);
	}

	function emitCardVfx(
		kind: CardPlayVfxKind,
		card: TacticalCard,
		actor: PlayerId,
		headline: string,
		subline: string,
		targetInstanceId?: string
	) {
		vfxSeq += 1;
		const id = `tac-cvfx-${vfxSeq}`;
		const trapTier = card.tactical.trapTier;
		const durationMs = getCardVfxDurationMs(kind, trapTier);
		const trapTriggerLabel =
			card.tactical.trapTrigger === 'on-attack'
				? '공격 반응 체인'
				: card.tactical.trapTrigger === 'on-summon'
					? '소환 반응 체인'
					: card.tactical.trapTrigger === 'free-chain'
						? '프리체인 함정'
						: undefined;
		localCardVfx = {
			id,
			kind,
			actor,
			card,
			element: card.tactical.fieldElement ?? resolveCardElement(card),
			headline,
			subline,
			targetInstanceId,
			trapTier,
			trapTriggerLabel,
			stadiumTheme: card.tactical.stadiumTheme,
			durationMs,
			quiet: PLACEMENT_VFX_KINDS.has(kind)
		};
		setTimeout(() => {
			if (localCardVfx?.id === id) localCardVfx = null;
		}, durationMs);
	}

	function playAttackSequence(plan: PreparedTacticalAttack, trapOutcome?: TrapResolutionOutcome) {
		const atkSide = plan.attackerSideId ?? match.activePlayer;
		const defSide: PlayerId = atkSide === 'p1' ? 'p2' : 'p1';
		const aSlot = plan.attackerSlotIndex ?? 0;
		const tSlot = trapOutcome?.redirectedTargetSlot ?? plan.targetSlotIndex ?? 0;
		const aIdx = plan.attackIndex ?? 0;

		if (trapOutcome?.negateAttack) {
			runTurnChange(() => commitTacticalAttack(match, aSlot, aIdx, tSlot, trapOutcome), 0);
			return;
		}

		const atkPlayer = getTacticalPlayer(match, atkSide);
		const defPlayer = getTacticalPlayer(match, defSide);
		const liveAtk = atkPlayer.frontRow[aSlot];
		const liveDef = defPlayer.frontRow[tSlot];
		if (!liveAtk || !liveDef) {
			runTurnChange(() => commitTacticalAttack(match, aSlot, aIdx, tSlot, trapOutcome), 0);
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
			defenderName: liveDef.faceDown ? `출전 ${tSlot + 1}` : liveDef.card.name,
			attackName: plan.attackName ?? liveAtk.card.attacks?.[aIdx]?.name ?? '공격',
			element: plan.element ?? liveAtk.card.types?.[0] ?? 'Colorless',
			damage: plan.previewDamage ?? 30,
			hitWeakness: Boolean(plan.hitWeakness),
			isKo: Boolean(plan.willKo),
			attackerInstanceId: liveAtk.instanceId,
			defenderInstanceId: liveDef.instanceId
		};

		setTimeout(() => {
			let res: ReturnType<typeof commitTacticalAttack> = {};
			runTurnChange(() => {
				res = commitTacticalAttack(match, aSlot, aIdx, tSlot, trapOutcome);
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
					coinResults: res.coinResults,
					effectBadges: res.effectBadges
				};
			}
			const lingerMs = res.coinResults?.length ? 1100 : 860;
			setTimeout(() => {
				if (localAttackVfx?.id === motionId) localAttackVfx = null;
			}, lingerMs);
		}, ATTACK_HIT_MS);
	}

	// 상대 AI 비동기 턴 연출 (메인 카드 VFX → 공격 돌진/체인)
	$effect(() => {
		if (
			match.mode !== 'online-sim' ||
			match.activePlayer !== 'p2' ||
			match.winner ||
			match.pendingChain ||
			localAttackVfx ||
			knockoutFx.length > 0 ||
			aiRunning
		) {
			return;
		}

		aiRunning = true;
		const timer = setTimeout(() => {
			if (match.activePlayer !== 'p2' || match.winner || match.pendingChain) {
				aiRunning = false;
				return;
			}
			const step = runTacticalAiMainStep(match);
			if (step.vfx) {
				emitCardVfx(
					step.vfx.kind,
					step.vfx.card,
					'p2',
					step.vfx.headline,
					step.vfx.subline,
					step.vfx.targetInstanceId
				);
			}
			if (step.pausedForChain || match.winner) {
				aiRunning = false;
				return;
			}

			setTimeout(() => {
				aiRunning = false;
				if (match.activePlayer !== 'p2' || match.winner || match.pendingChain) return;
				const choice = chooseTacticalAiAttack(match);
				const firstTurnLock = match.turnNumber === 1 && match.activePlayer === match.firstPlayer;
				if (!choice || firstTurnLock) {
					endTacticalTurn(match);
					return;
				}
				const prep = prepareTacticalAttack(
					match,
					choice.attackerSlotIndex,
					choice.attackIndex,
					choice.targetSlotIndex
				);
				if (prep.openedChain) return;
				if (prep.ready) {
					playAttackSequence(prep);
				} else {
					endTacticalTurn(match);
				}
			}, step.vfx ? 680 : 320);
		}, 760);

		return () => {
			clearTimeout(timer);
			aiRunning = false;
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
			if (!mon) return;
			if (mon.faceDown) {
				if (match.activePlayer === viewerId) {
					handleManualFlip(slotIdx);
				}
				return;
			}
			selectedAttackerSlot = slotIdx;
			return;
		}

		if (card.supertype === 'Pokémon' && !card.evolvesFrom) {
			const oppTrapsBefore = match.p2.trapRow.map((t) => t?.card);
			const err = summonTacticalMonster(match, card.id, slotIdx, summonFaceDown);
			if (err) {
				if (me.summonedThisTurn) selectedHandCardId = null;
				return showError(err);
			}
			const placed = me.frontRow[slotIdx];
			if (!showFiredOppTrap(oppTrapsBefore, match.p2.trapRow)) {
				emitCardVfx(
					summonFaceDown ? 'trap-set' : 'basic-summon',
					card,
					viewerId,
					summonFaceDown ? `🎴 세트` : `${card.name} 출전!`,
					`출전 ${slotIdx + 1}`,
					placed?.instanceId
				);
			}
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
			handlePlayInstant();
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

	function handlePlayInstant() {
		const me = getTacticalPlayer(match, viewerId);
		const card = me.hand.find((c) => c.id === selectedHandCardId);
		if (!card) return;
		const err = playTacticalFieldOrSupporter(match, card.id);
		if (err) return showError(err);
		emitCardVfx(
			card.tactical.kind === 'field' ? 'field-deploy' : 'trainer-cutin',
			card,
			viewerId,
			card.tactical.kind === 'field' ? `🏟️ 공유 필드 [${card.name}] 전개!` : `✨ 서포트 [${card.name}]!`,
			card.tactical.fieldEffect ?? card.trainerEffect ?? '즉시 효과 발동'
		);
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
		const me = getTacticalPlayer(match, viewerId);
		const trap = me.trapRow[slotIdx]?.card;
		const err = activateFreeChainTrap(match, viewerId, slotIdx);
		if (err) return showError(err);
		if (trap) {
			emitCardVfx(
				'trap-activate',
				trap,
				viewerId,
				`🪤 함정 발동 [${trap.name}]!`,
				trap.tactical.trapEffect ?? '프리체인 효과 발동'
			);
		}
	}

	const cleanMonName = (name: string) => name.replace(/\s*\[FLIP\]$/, '');
	const pickerAttacker = $derived(getTacticalPlayer(match, viewerId).frontRow[selectedAttackerSlot]);
	const pickerTarget = $derived(
		getTacticalPlayer(match, viewerId === 'p1' ? 'p2' : 'p1').frontRow[selectedTargetSlot]
	);
	const canOpenAttackPicker = $derived(
		match.activePlayer === viewerId && !match.winner && !match.pendingChain && !localAttackVfx
	);
	const attackOptions = $derived.by<AttackOption[]>(() => {
		const attacker = pickerAttacker;
		if (!attacker || attacker.faceDown || !pickerTarget) return [];
		const me = getTacticalPlayer(match, viewerId);
		return (attacker.card.attacks ?? []).map((atk, index) => {
			const calc = previewTacticalDamage(match, me, attacker, pickerTarget, atk.damage, atk.text, atk.cost.length);
			return {
				index,
				name: atk.name,
				cost: atk.cost,
				damage: String(calc.total),
				hitWeakness: calc.hitWeakness,
				disabledReason:
					match.turnNumber === 1 && match.activePlayer === match.firstPlayer
						? '선공 첫 턴에는 공격할 수 없습니다.'
						: attacker.status === 'paralyzed'
							? '마비 상태라 공격할 수 없습니다.'
							: attacker.status === 'asleep'
								? '잠듦 상태라 공격할 수 없습니다.'
								: isAttackLockedByOverheat(attacker, index, parseTacticalDamage(atk.damage), match.turnNumber)
									? '이번 턴에는 쓸 수 없는 기술입니다. (예열)'
									: !canPayAttackCost(attacker.attachedEnergies, atk.cost)
										? '에너지가 부족합니다.'
										: undefined
			};
		});
	});

	/** 공격할 내 포켓몬과 상대가 정해졌으면 기술 선택창을 연다 */
	function openAttackPicker() {
		if (!canOpenAttackPicker || resolvingAttack) return;
		if (!pickerAttacker || pickerAttacker.faceDown) {
			return showError('공격할 내 포켓몬(앞면)을 먼저 선택하세요.');
		}
		if (!pickerTarget) return showError('공격할 상대 포켓몬이 없습니다.');
		selectedHandCardId = null;
		attackPickerOpen = true;
	}

	/** 행동 중에 사라진 상대 함정이 있으면 발동 연출을 띄운다 */
	function showFiredOppTrap(before: (TacticalCard | undefined)[], after: (unknown | null)[]) {
		const fired = before.find((card, idx) => card && after[idx] === null);
		if (!fired) return false;
		emitCardVfx(
			'trap-activate',
			fired,
			'p2',
			`🪤 상대 함정 [${fired.name}] 발동!`,
			fired.tactical.trapEffect ?? '소환 반응 함정 발동!'
		);
		return true;
	}

	function handleDeploy(benchIdx: number, slotIdx: number) {
		const before = match.p2.trapRow.map((t) => t?.card);
		const mon = getTacticalPlayer(match, viewerId).bench[benchIdx];
		const err = deployFromBench(match, benchIdx, slotIdx);
		selectedBenchSlot = null;
		if (err || !mon) return showError(err);
		selectedAttackerSlot = slotIdx;
		if (showFiredOppTrap(before, match.p2.trapRow)) return;
		emitCardVfx('basic-summon', mon.card, viewerId, `${mon.card.name} 출전!`, `출전 ${slotIdx + 1}`, mon.instanceId);
	}

	function handleClickMyBenchSlot(benchIdx: number) {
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
			if (blocked) return showError(blocked);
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
		} else {
			return showError('이 카드는 대기 자리에 쓸 수 없습니다.');
		}
		selectedHandCardId = null;
	}

	function handleOpenRetreat() {
		if (!canOpenAttackPicker || resolvingAttack) return;
		const blocked = getRetreatBlockReason(match, selectedAttackerSlot);
		if (blocked) return showError(blocked);
		selectedHandCardId = null;
		selectedBenchSlot = null;
		retreatOpen = true;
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
		if (!canOpenAttackPicker || resolvingAttack) return;
		const before = match.p2.trapRow.map((t) => t?.card);
		const name = cleanMonName(pickerAttacker?.card.name ?? '');
		const err = retreatTacticalMonster(match, selectedAttackerSlot, benchIdx);
		if (err) return showError(err);
		showFiredOppTrap(before, match.p2.trapRow);
		showError(`'${name}' 후퇴! 대기 ${benchIdx + 1}로 옮겼습니다.`);
	}

	function handleClickOppFrontSlot(slotIdx: number) {
		const opp = getTacticalPlayer(match, viewerId === 'p1' ? 'p2' : 'p1');
		if (!opp.frontRow[slotIdx]) return;
		selectedTargetSlot = slotIdx;
		openAttackPicker();
	}

	function handleAttack(atkIdx: number) {
		attackPickerOpen = false;
		if (resolvingAttack) return;
		const prep = prepareTacticalAttack(match, selectedAttackerSlot, atkIdx, selectedTargetSlot);
		if (prep.error) return showError(prep.error);
		if (prep.openedChain) return;

		if (prep.aiTrapSlotToFire !== undefined) {
			const trapCard = match.p2.trapRow[prep.aiTrapSlotToFire]?.card;
			const outcome = resolveTrapSlot(match, 'p2', prep.aiTrapSlotToFire, {
				attackerSlotIndex: selectedAttackerSlot,
				targetSlotIndex: selectedTargetSlot
			});
			if (trapCard) {
				emitCardVfx(
					'trap-activate',
					trapCard,
					'p2',
					`🪤 상대 함정 [${trapCard.name}] 발동!`,
					trapCard.tactical.trapEffect ?? '카운터 함정 체인!'
				);
			}
			const currentMatchId = match.roomId;
			resolvingAttack = true;
			setTimeout(() => {
				if (match.roomId !== currentMatchId) return;
				resolvingAttack = false;
				if (match.winner) return;
				const followUp = prepareTacticalAttack(
					match,
					selectedAttackerSlot,
					atkIdx,
					outcome.redirectedTargetSlot ?? selectedTargetSlot,
					true
				);
				playAttackSequence(
					{
						...followUp,
						attackerSideId: match.activePlayer,
						attackerSlotIndex: selectedAttackerSlot,
						targetSlotIndex: selectedTargetSlot,
						attackIndex: atkIdx
					},
					outcome
				);
			}, 680);
			return;
		}

		if (prep.ready) {
			playAttackSequence(prep);
		}
	}

	function handleRespondChain(chosenTrapSlot: number | null) {
		const prompt = match.pendingChain;
		if (!prompt) return;
		match.pendingChain = null;

		const defenderPlayer = getTacticalPlayer(match, prompt.defender);
		const trapCard = chosenTrapSlot !== null ? defenderPlayer.trapRow[chosenTrapSlot]?.card : undefined;

		let outcome: TrapResolutionOutcome | undefined;
		if (chosenTrapSlot !== null) {
			outcome = resolveTrapSlot(match, prompt.defender, chosenTrapSlot, {
				attackerSlotIndex: prompt.attackerSlotIndex,
				targetSlotIndex: prompt.targetSlotIndex,
				summonedSlotIndex: prompt.summonedSlotIndex
			});
			if (trapCard) {
				emitCardVfx(
					'trap-activate',
					trapCard,
					prompt.defender,
					`🪤 체인 발동 [${trapCard.name}]!`,
					trapCard.tactical.trapEffect ?? '함정 효과 해결'
				);
			}
		} else {
			pushTacticalLog(match, prompt.defender, '체인 발동을 패스했습니다.', 'rule');
		}

		if (match.winner) return;

		if (prompt.trigger === 'on-attack') {
			const aSlot = prompt.attackerSlotIndex ?? 0;
			const aIdx = prompt.attackIndex ?? 0;
			const tSlot = outcome?.redirectedTargetSlot ?? prompt.targetSlotIndex ?? 0;
			const delay = trapCard ? 680 : 80;
			const currentMatchId = match.roomId;
			resolvingAttack = true;
			setTimeout(() => {
				if (match.roomId !== currentMatchId) return;
				resolvingAttack = false;
				if (match.winner) return;
				const followUp = prepareTacticalAttack(match, aSlot, aIdx, tSlot, true);
				playAttackSequence(
					{
						...followUp,
						attackerSideId: match.activePlayer,
						attackerSlotIndex: aSlot,
						targetSlotIndex: prompt.targetSlotIndex ?? 0,
						attackIndex: aIdx
					},
					outcome
				);
			}, delay);
		}
	}

	function handleEndTurn() {
		if (resolvingAttack) return;
		runTurnChange(() => endTacticalTurn(match), 0);
		selectedHandCardId = null;
		selectedBenchSlot = null;
	}

	function handleSendEmote(emote: string) {
		const me = getTacticalPlayer(match, viewerId);
		me.lastEmote = emote;
		pushTacticalLog(match, viewerId, `💬 "${emote}"`);
	}
	function handleClickMyTrapSlot(slotIdx: number) {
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

{#if noticeToast}
	{#key noticeToast.id}
		<div class="tac-float-toast" role="status" aria-live="polite">
			<span class="tac-toast-dot"></span>
			<span>{noticeToast.text}</span>
		</div>
	{/key}
{/if}

{#if !isMobileLayout}
	<TacticalDesktopView
		{match}
		{viewerId}
		{archetypeId}
		{stadiumId}
		{holoProjection}
		{previewFieldCard}
		cardVfx={mergedCardVfx}
		attackVfx={mergedAttackVfx}
		knockouts={knockoutFx}
		{arrivingCardIds}
		{selectedHandCardId}
		{summonFaceDown}
		{selectedAttackerSlot}
		{selectedTargetSlot}
		{selectedBenchSlot}
		onSelectArchetype={(id) => restartMatch(id)}
		onOpenCatalog={() => (showCatalog = true)}
		onOpenDeck={() => (showDeck = true)}
		onOpenRetreat={handleOpenRetreat}
		onPickHandCard={handlePickHandCard}
		onToggleSummonFaceDown={(v) => (summonFaceDown = v)}
		onPlayInstantCard={handlePlayInstant}
		onSetTrapCard={() => handleSetTrap()}
		onClickMyFrontSlot={handleClickMyFrontSlot}
		onClickOppFrontSlot={handleClickOppFrontSlot}
		onClickMyBenchSlot={handleClickMyBenchSlot}
		onClickMyTrapSlot={handleClickMyTrapSlot}
		onFireFreeTrap={handleFireFreeTrap}
		onAttack={handleAttack}
		onEndTurn={handleEndTurn}
		onSendEmote={handleSendEmote}
		onRespondChain={handleRespondChain}
		onInspect={onInspectCard}
	/>
{:else}
	<TacticalMobileView
		{match}
		{viewerId}
		framed={framedMobile}
		{stadiumId}
		{holoProjection}
		{previewFieldCard}
		cardVfx={mergedCardVfx}
		attackVfx={mergedAttackVfx}
		knockouts={knockoutFx}
		{arrivingCardIds}
		{selectedHandCardId}
		{summonFaceDown}
		{selectedAttackerSlot}
		{selectedTargetSlot}
		{selectedBenchSlot}
		onOpenCatalog={() => (showCatalog = true)}
		onOpenDeck={() => (showDeck = true)}
		onOpenRetreat={handleOpenRetreat}
		onPickHandCard={handlePickHandCard}
		onToggleSummonFaceDown={(v) => (summonFaceDown = v)}
		onPlayInstantCard={handlePlayInstant}
		onSetTrapCard={() => handleSetTrap()}
		onClickMyFrontSlot={handleClickMyFrontSlot}
		onClickOppFrontSlot={handleClickOppFrontSlot}
		onClickMyBenchSlot={handleClickMyBenchSlot}
		onClickMyTrapSlot={handleClickMyTrapSlot}
		onFireFreeTrap={handleFireFreeTrap}
		onEndTurn={handleEndTurn}
		onRespondChain={handleRespondChain}
		onInspect={onInspectCard}
	/>
{/if}

{#if attackPickerOpen && canOpenAttackPicker && pickerAttacker && pickerTarget}
	<AttackPicker
		attackerName={cleanMonName(pickerAttacker.card.name)}
		targetName={pickerTarget.faceDown ? '뒷면 포켓몬' : cleanMonName(pickerTarget.card.name)}
		options={attackOptions}
		onpick={handleAttack}
		onclose={() => (attackPickerOpen = false)}
	/>
{/if}

{#if retreatOpen && canOpenAttackPicker && pickerAttacker}
	<RetreatSheet
		name={cleanMonName(pickerAttacker.card.name)}
		options={retreatOptions}
		onpick={handleRetreat}
		onclose={() => (retreatOpen = false)}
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

{#if passShield && !match.winner}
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
	/>
{/if}

<style>
	.tac-float-toast {
		position: fixed;
		top: 78px;
		left: 50%;
		transform: translateX(-50%);
		z-index: 280;
		display: inline-flex;
		align-items: center;
		gap: 0.48rem;
		max-width: min(90vw, 460px);
		padding: 0.46rem 0.95rem;
		border-radius: 999px;
		background: rgba(15, 23, 42, 0.92);
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
		border: 1px solid rgba(251, 191, 36, 0.42);
		box-shadow:
			0 10px 26px rgba(0, 0, 0, 0.5),
			0 0 0 1px rgba(255, 255, 255, 0.05);
		color: #f8fafc;
		font-size: 0.78rem;
		font-weight: 700;
		line-height: 1.35;
		pointer-events: none;
		animation: tacFloatToast 2.1s cubic-bezier(0.22, 1, 0.36, 1) forwards;
	}
	.tac-toast-dot {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: #fbbf24;
		box-shadow: 0 0 8px rgba(251, 191, 36, 0.8);
		flex-shrink: 0;
	}
	@keyframes tacFloatToast {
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
