<script lang="ts">
	import { tick, untrack } from 'svelte';
	import HoloCard from '../HoloCard.svelte';
	import { OFFICIAL_CARD_BACK_URL } from '#lib/domain/booster-pack-catalog';
	import { getHoloGrade } from '#lib/domain/holo-grade';
	import type { PlayerId } from '#lib/domain/battle-engine';
	import type { TacticalCard } from '#lib/domain/tactical-catalog';
	import { getRetreatBlockReason, getRetreatCost } from '#lib/domain/tactical-battle-engine';
	import type { AimOption } from '#lib/domain/tactical-aim';
	import { getTrainerAim, type TacticalSpot } from '#lib/domain/tactical-choices';
	import { getTacticalOpponent, getTacticalPlayer } from '#lib/domain/tactical-effects';
	import type {
		TacticalKnockout,
		TacticalMatchState,
		TacticalMonsterSlot,
		TacticalTrapTarget
	} from '#lib/domain/tactical-types';
	import BattleStadiumBackdrop from './BattleStadiumBackdrop.svelte';
	import BattleVfxStage from './BattleVfxStage.svelte';
	import BenchSlot from './BenchSlot.svelte';
	import ChainLinks from './ChainLinks.svelte';
	import ChoiceBar, { type BoardChoice } from './ChoiceBar.svelte';
	import AimArrow from './AimArrow.svelte';
	import MoveBar from './MoveBar.svelte';
	import type { AttackOption } from './battle-helpers';
	import CoinToss from './CoinToss.svelte';
	import { DrawFlights, GLOW_MS, type HandSide } from './fx/draw-flight';
	import { getTrainerFx } from './fx/trainer-presets';
	import type { ClockView } from './turn-clock.svelte';
	import ChainResponse from './ChainResponse.svelte';
	import RescueCount from './RescueCount.svelte';
	import TacticalFieldSlot from './TacticalFieldSlot.svelte';
	import {
		getElementVfx,
		type AttackMotionVfxEvent,
		type CardPlayVfxEvent,
		type ChainLink,
		type StadiumThemeId,
		type TrapStage
	} from './battle-vfx';
	import './battle-motions.css';
	import './tactical-table.css';

	/** 공격을 겨누는 중에 보여 줄 것 */
	export interface AttackAim {
		attackerSlot: number;
		attackIndex: number | null;
		moves: AttackOption[];
		/** 누를 수 있는 자리. 화살표가 가리키는 자리가 맨 앞이다 */
		targets: AimOption[];
	}

	interface Props {
		match: TacticalMatchState;
		viewerId: PlayerId;
		/** PC 배치. 함정과 대기 자리가 출전 존 양옆에 놓인다 */
		wide: boolean;
		/** 다른 창이 판을 가리는 동안 계속 도는 장식 움직임을 멈춘다 */
		calm: boolean;
		/** 할 수 없는 행동의 안내 */
		notice: { id: number; text: string } | null;
		stadiumId: StadiumThemeId;
		holoProjection: boolean;
		previewFieldCard: TacticalCard | null;
		cardVfx: CardPlayVfxEvent | null;
		attackVfx: AttackMotionVfxEvent | null;
		knockouts: TacticalKnockout[];
		knockoutsHeld: boolean;
		trapStage: TrapStage | null;
		/** 판에서 자리를 고르는 중 */
		choice: BoardChoice | null;
		/** 먼저 할 쪽을 정하는 동전 던지기. 끝났으면 null */
		opening: { won: boolean; caller?: string; turnLabel: string } | null;
		onOpened: () => void;
		aim: AttackAim | null;
		/** 유저끼리 싸울 때 지금 턴의 남은 시간. 제한이 없으면 null */
		clock: ClockView | null;
		/** 함정에 응답하거나 고르는 데 남은 시간(초) */
		responseLeft: number | null;
		/** 출전 존마다 공격할 수 있는지 */
		readiness: ({ ready: boolean; label: string } | null)[];
		/** 공격하지 않고 끝내도 되는지 한 번 알린 뒤 */
		endWarned: boolean;
		onAimMove: (attackIndex: number) => void;
		onAimSpot: (spot: TacticalSpot) => void;
		onCancelAim: () => void;
		/** 기술을 고르는 중이라 고른 두 포켓몬만 밝게 둔다 */
		picking: boolean;
		/** 숫자가 뜨기 전이라 체력 막대에 아직 보이지 않게 할 피해 */
		heldDamage: TacticalTrapTarget[];
		/** 판 위에 보여 줄 체인 */
		chainLinks: ChainLink[];
		/** 응답할 함정을 고르는 중이면 고른 함정 존 번호 */
		respondingTrap: number | null;
		chainGuard: { before: number; after: number } | null;
		onSelectChainTrap: (slot: number) => void;
		/** 프라이즈에서 날아오는 중이라 아직 손패에 보이지 않는 카드 */
		arrivingCardIds: string[];
		selectedHandCardId: string | null;
		summonFaceDown: boolean;
		selectedAttackerSlot: number;
		selectedTargetSlot: number;
		selectedBenchSlot: number | null;
		onExit?: () => void;
		onOpenMenu: () => void;
		onOpenDeck: () => void;
		onOpenRetreat: () => void;
		onDiscardFossil: () => void;
		onPickHandCard: (card: TacticalCard) => void;
		onToggleSummonFaceDown: (faceDown: boolean) => void;
		onPlayInstantCard: () => void;
		onClickMyFrontSlot: (slot: number) => void;
		onClickOppFrontSlot: (slot: number) => void;
		onClickMyBenchSlot: (slot: number) => void;
		onClickMyTrapSlot: (slot: number) => void;
		onFireFreeTrap: (slot: number) => void;
		onEndTurn: () => void;
		onRespondChain: (slot: number | null) => void;
		onInspect: (card: TacticalCard) => void;
	}

	let {
		match,
		viewerId,
		wide,
		calm,
		notice,
		stadiumId,
		holoProjection,
		previewFieldCard,
		cardVfx,
		attackVfx,
		knockouts,
		knockoutsHeld,
		trapStage,
		choice,
		aim,
		clock,
		responseLeft,
		readiness,
		endWarned,
		onAimMove,
		onAimSpot,
		onCancelAim,
		opening,
		onOpened,
		picking,
		heldDamage,
		chainLinks,
		respondingTrap,
		chainGuard,
		onSelectChainTrap,
		arrivingCardIds,
		selectedHandCardId,
		summonFaceDown,
		selectedAttackerSlot,
		selectedTargetSlot,
		selectedBenchSlot,
		onExit,
		onOpenMenu,
		onOpenDeck,
		onOpenRetreat,
		onDiscardFossil,
		onPickHandCard,
		onToggleSummonFaceDown,
		onPlayInstantCard,
		onClickMyFrontSlot,
		onClickOppFrontSlot,
		onClickMyBenchSlot,
		onClickMyTrapSlot,
		onFireFreeTrap,
		onEndTurn,
		onRespondChain,
		onInspect
	}: Props = $props();

	const me = $derived(getTacticalPlayer(match, viewerId));
	const opp = $derived(getTacticalOpponent(match, viewerId));
	const isMyTurn = $derived(
		match.activePlayer === viewerId && !match.winner && !match.pendingChain
	);
	/** 시작 손패를 받은 쪽. 새 경기를 시작하면 match가 달라져 저절로 비워진다 */
	let dealt = $state.raw<{ match?: TacticalMatchState; sides: HandSide[] }>({ sides: [] });
	/** 순서를 정하는 동안에는 먼저 하는 쪽이 첫 차례에 뽑을 1장을 아직 덱에 있는 것으로 보여 준다 */
	const startingCount = (side: TacticalMatchState['p1']) =>
		side.hand.length - (match.firstPlayer === side.id ? 1 : 0);
	const shownHand = (side: TacticalMatchState['p1'], as: HandSide) => {
		if (!opening) return side.hand;
		return dealt.match === match && dealt.sides.includes(as)
			? side.hand.slice(0, startingCount(side))
			: [];
	};
	const myHand = $derived(shownHand(me, 'me'));
	const oppHand = $derived(shownHand(opp, 'opp'));
	const myDeckCount = $derived(me.deck.length + me.hand.length - myHand.length);
	const oppDeckCount = $derived(opp.deck.length + opp.hand.length - oppHand.length);
	/** 2인 대전은 한 화면을 같이 보므로 시작 손패를 뒷면으로 받는다 */
	const dealsHidden = $derived(opening !== null && match.mode === 'local-pvp');

	const isShiny = (card: TacticalCard) => ['gold', 'prism'].includes(getHoloGrade(card));
	function deal(side: HandSide): number {
		dealt = { match, sides: dealt.match === match ? [...dealt.sides, side] : [side] };
		return side === 'me' && !dealsHidden && myHand.some(isShiny) ? GLOW_MS : 0;
	}

	const flights = new DrawFlights();
	$effect(() => {
		const ids = [match.p1, match.p2].flatMap((side) =>
			[...side.deck, ...(opening ? side.hand : [])].map((c) => `${side.id}:${c.id}`)
		);
		// 새 카드가 손패에 나타나 날아오기 시작한 다음에 기억을 바꾼다
		queueMicrotask(() => flights.remember(ids));
	});
	$effect(() => flights.setPaused(calm));
	function drawIn(side: HandSide, card: TacticalCard, index: number) {
		return (el: HTMLElement) =>
			untrack(() => {
				const mine = side === 'me';
				const angle = fanAngle(index, mine ? myHand.length : oppHand.length);
				flights.fly(el, `${mine ? me.id : opp.id}:${card.id}`, {
					side,
					angle: mine ? angle : -angle,
					back: mine && !dealsHidden ? OFFICIAL_CARD_BACK_URL : null,
					glow: mine && !dealsHidden && isShiny(card),
					waitMs: cardVfx?.trainer ? (getTrainerFx(cardVfx.trainer.cardName).drawDelayMs ?? 0) : 0
				});
			});
	}
	/** 공격한 뒤에는 턴 종료만 남는다 */
	const canPlay = $derived(isMyTurn && !me.attackedThisTurn);
	const picked = $derived(me.hand.find((c) => c.id === selectedHandCardId) ?? null);
	const attacker = $derived(me.frontRow[selectedAttackerSlot]);
	const target = $derived(opp.frontRow[selectedTargetSlot]);
	const fieldCard = $derived(match.sharedField?.card ?? previewFieldCard);
	const stadium = $derived<StadiumThemeId>(
		match.sharedField?.stadiumTheme ?? previewFieldCard?.tactical.stadiumTheme ?? stadiumId
	);
	const attackSpec = $derived(attackVfx ? getElementVfx(attackVfx.element) : null);
	const responder = $derived(
		match.pendingChain ? getTacticalPlayer(match, match.pendingChain.defender) : null
	);
	const responseTraps = $derived(
		(match.pendingChain?.availableTrapSlotIndices ?? []).flatMap((slotIndex) => {
			const card = responder?.trapRow[slotIndex]?.card;
			return card ? [{ slotIndex, card }] : [];
		})
	);
	const chainedSlots = $derived(new Set(chainLinks.flatMap((l) => [l.from, l.to])));
	const inChain = (side: 'me' | 'opp', zone: 'front' | 'trap', index: number) =>
		chainedSlots.has(`${side}-${zone}-${index}`) ||
		(zone === 'trap' &&
			responder !== null &&
			(side === 'me') === (responder.id === viewerId) &&
			responseTraps.some((t) => t.slotIndex === index));
	const choosable = (owner: PlayerId, zone: TacticalSpot['zone'], slotIndex: number) =>
		choice?.spots.find((s) => s.owner === owner && s.zone === zone && s.slotIndex === slotIndex);
	const findAimed = (owner: PlayerId, zone: TacticalSpot['zone'], slotIndex: number) =>
		aim?.targets.find(
			({ spot }) => spot.owner === owner && spot.zone === zone && spot.slotIndex === slotIndex
		);
	const aimedAs = (owner: PlayerId, zone: TacticalSpot['zone'], slotIndex: number) => {
		const found = findAimed(owner, zone, slotIndex);
		return !found ? null : found === aim?.targets[0] ? 'current' : 'option';
	};
	const aimLabels = $derived(
		(aim?.targets ?? []).map(({ spot, label, short }, i) => ({
			slot: `${spot.owner === viewerId ? 'me' : 'opp'}-${spot.zone}-${spot.slotIndex}`,
			// 좁은 대기 자리에는 가리키는 카드의 결과만 적는다
			text: i === 0 ? label : spot.zone === 'bench' ? '' : short
		}))
	);
	const aimHint = $derived.by(() => {
		if (!aim) return '';
		if (aim.attackIndex === null) return '지금은 공격할 수 없습니다';
		const spot = aim.targets[0]?.spot;
		if (!spot) return '공격할 상대가 없습니다';
		return spot.owner === viewerId ? '밝은 카드를 누르면 기술을 씁니다' : '상대를 누르면 공격합니다';
	});
	/** 카드나 버튼이 아닌 빈 곳을 누르면 겨누기를 그만둔다 */
	function handleBlankClick(event: MouseEvent) {
		if (!aim || !(event.target instanceof Element)) return;
		if (!event.target.closest('button, .mon-card-holder, .bench-card, .move-bar')) onCancelAim();
	}
	/** 고르는 중이면 그 자리를 고르고, 아니면 평소 동작을 한다 */
	function clickSlot(
		owner: PlayerId,
		zone: TacticalSpot['zone'],
		slotIndex: number,
		otherwise?: () => void
	) {
		if (!choice) {
			if (!findAimed(owner, zone, slotIndex)) return otherwise?.();
			return onAimSpot({ owner, zone, slotIndex });
		}
		const spot = choosable(owner, zone, slotIndex);
		if (spot) choice.choose(spot);
	}
	/** 고른 트레이너 카드를 쓸 수 있는 자리 */
	const trainerAim = $derived(
		canPlay && !choice && picked?.supertype === 'Trainer' && picked.tactical.kind === 'standard'
			? getTrainerAim(match, picked)
			: null
	);
	const aimedByTrainer = (owner: PlayerId, zone: TacticalSpot['zone'], slotIndex: number) =>
		trainerAim?.spots.some((s) => s.owner === owner && s.zone === zone && s.slotIndex === slotIndex) ??
		false;
	const wantsFieldDrop = $derived(
		canPlay &&
			picked !== null &&
			(picked.tactical.kind === 'field' ||
				(picked.supertype === 'Trainer' && picked.tactical.kind === 'standard'))
	);
	/** 지금 고른 화석. 대기 자리에서 고른 것이 먼저다 */
	const fossilName = $derived.by(() => {
		const mon = selectedBenchSlot !== null ? me.bench[selectedBenchSlot] : attacker;
		return canPlay && mon && !mon.faceDown && mon.card.tactical.fossil ? mon.card.name : null;
	});
	const canRetreat = $derived(canPlay && attacker !== null && !attacker.faceDown);
	const targetPrizes = $derived(Math.max(me.targetKnockouts, me.prizes.length, opp.prizes.length));

	function heldFor(side: PlayerId, slotIndex: number): number {
		return heldDamage.reduce(
			(sum, h) => (h.owner === side && h.slotIndex === slotIndex ? sum + (h.damage ?? 0) : sum),
			0
		);
	}

	/** 이번 턴에 이 포켓몬의 기술에 더해지는 피해 */
	const boostOf = (side: TacticalMatchState['p1'], mon: TacticalMonsterSlot | null) =>
		!mon || mon.faceDown
			? 0
			: side.turnDamageBoost + (mon.card.types?.includes('Fire') ? side.fireDamageBoost : 0);
	/** 두 덱에 있는 서포트와 아이템의 이름 */
	const trainerNames = $derived(
		[
			...new Set(
				[match.p1, match.p2]
					.flatMap((p) => [...p.deck, ...p.hand, ...p.prizes, ...p.discard])
					.filter((c) => c.supertype === 'Trainer' && c.tactical.kind === 'standard')
					.map((c) => c.name)
			)
		]
			.sort()
			.join(',')
	);
	const minutes = (seconds: number) =>
		`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

	const shortName = (card: TacticalCard) => card.name.replace(/\s*\[FLIP\]$/, '');

	function canUseOnFront(mon: TacticalMonsterSlot | null): boolean {
		if (!canPlay) return false;
		if (selectedBenchSlot !== null && mon === null) return true;
		if (!picked) return false;
		if (picked.supertype === 'Energy') return mon !== null;
		if (picked.supertype === 'Trainer') {
			return picked.tactical.kind === 'standard' && !trainerAim;
		}
		return picked.evolvesFrom
			? mon !== null && !mon.faceDown && mon.card.name === picked.evolvesFrom
			: mon === null;
	}

	function canUseOnBench(mon: TacticalMonsterSlot | null): boolean {
		if (!canPlay || !picked) return false;
		if (picked.supertype === 'Energy') return mon !== null;
		if (picked.supertype !== 'Pokémon') return false;
		return picked.evolvesFrom ? mon?.card.name === picked.evolvesFrom : mon === null;
	}

	/** 손패가 많아질수록 벌어지는 각도와 휘는 정도를 줄인다 */
	function fanDrop(offset: number, count: number): number {
		return offset * offset * Math.min(2.6, 16 / (count * count * 0.25 + 1));
	}
	const fanAngle = (index: number, count: number) =>
		(index - (count - 1) / 2) * Math.min(4, 22 / count);
	function fanStyle(index: number, count: number): string {
		const angle = fanAngle(index, count);
		const drop = fanDrop(index - (count - 1) / 2, count);
		return `--angle:${angle.toFixed(2)}deg; --drop:${drop.toFixed(1)}px`;
	}
</script>

{#snippet prizeCards(left: number, side: HandSide)}
	<span
		class="prizes {side}"
		class:last={left === 1}
		data-prizes={side}
		role="img"
		aria-label="{side === 'me' ? '내' : '상대'} 남은 프라이즈 {left}장"
	>
		{#each Array(targetPrizes) as _, i (i)}
			<i class:taken={i >= left}>
				{#if i < left}<img src={OFFICIAL_CARD_BACK_URL} alt="" draggable="false" />{/if}
			</i>
		{/each}
	</span>
{/snippet}

{#snippet deckZone(side: HandSide, count: number)}
	{#each Array(count > 7 ? 3 : count > 2 ? 2 : Math.min(count, 1)) as _, i (i)}
		<img src={OFFICIAL_CARD_BACK_URL} alt="" draggable="false" style="--layer:{i}" />
	{/each}
	<b>{side === 'me' ? '덱 ' : ''}{count}</b>
{/snippet}

{#snippet rescue(side: TacticalMatchState['p1'])}
	{#if side.rescue && !side.frontRow.some(Boolean) && knockouts.length === 0 && !match.winner}
		<RescueCount
			turnsLeft={side.rescue.turnsLeft}
			mine={side.id === viewerId}
			active={match.activePlayer === side.id}
		/>
	{/if}
{/snippet}

{#snippet front(mon: TacticalMonsterSlot | null, index: number, isOwner: boolean)}
	{@const side = isOwner ? me : opp}
	<TacticalFieldSlot
		kind="front"
		{index}
		{isOwner}
		compact={!wide}
		{holoProjection}
		turnNumber={match.turnNumber}
		monster={mon}
		inChain={inChain(isOwner ? 'me' : 'opp', 'front', index)}
		heldDamage={heldFor(side.id, index)}
		selected={mon !== null && index === (isOwner ? selectedAttackerSlot : selectedTargetSlot)}
		dropHint={(isOwner && canUseOnFront(mon)) || aimedByTrainer(side.id, 'front', index)}
		choosable={choosable(side.id, 'front', index) !== undefined}
		aimed={aimedAs(side.id, 'front', index)}
		readiness={isOwner && !picked ? readiness[index] : null}
		boost={boostOf(side, mon)}
		isActor={mon !== null &&
			attackVfx?.attacker === side.id &&
			attackVfx.attackerInstanceId === mon.instanceId}
		attackTargetId={attackVfx?.defenderInstanceId}
		attackElement={attackVfx?.element}
		atkMotionType={attackSpec?.motionType ?? 'heavy-slam'}
		atkDir={isOwner ? -1 : 1}
		isVictimImpact={mon !== null &&
			attackVfx?.phase === 'impact' &&
			attackVfx.attacker !== side.id &&
			attackVfx.defenderInstanceId === mon.instanceId}
		isHighlighted={mon !== null && cardVfx?.targetInstanceId === mon.instanceId}
		entering={mon !== null &&
			cardVfx?.kind === 'basic-summon' &&
			cardVfx.targetInstanceId === mon.instanceId}
		auraColor={cardVfx ? getElementVfx(cardVfx.element).primary : '#fde047'}
		onSlotClick={() =>
			clickSlot(side.id, 'front', index, () =>
				isOwner ? onClickMyFrontSlot(index) : onClickOppFrontSlot(index)
			)}
		{onInspect}
	/>
{/snippet}

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	onclick={handleBlankClick}
	class="tac-table"
	class:wide
	class:calm
	class:picking
	class:aiming={aim !== null}
	class:choosing={choice !== null}
	class:opening={opening !== null}
	class:chaining={chainLinks.length > 0}
	class:arena-impact-shake={(attackVfx?.phase === 'impact' && !attackVfx.selfOnly) ||
		(trapStage?.phase === 'effect' && trapStage.activation.card.tactical.trapTier === 'ultra')}
>
	<BattleStadiumBackdrop
		themeId={stadium}
		myElement={attacker?.card.types?.[0]}
		oppElement={target && !target.faceDown ? target.card.types?.[0] : undefined}
		compact={!wide}
	/>
	<div class="table-plane" aria-hidden="true"><i></i></div>
	<BattleVfxStage
		{cardVfx}
		{attackVfx}
		{knockouts}
		{knockoutsHeld}
		{trapStage}
		{holoProjection}
		viewingPlayerId={viewerId}
		{trainerNames}
	/>

	{#if aim && aim.targets.length > 0}
		<AimArrow from="me-front-{aim.attackerSlot}" targets={aimLabels} />
	{/if}
	{#if chainLinks.length > 0}<ChainLinks links={chainLinks} />{/if}

	<header class="t-head">
		{#if onExit}
			<button type="button" class="round-btn" aria-label="아레나 나가기" onclick={onExit}>←</button>
		{/if}
		<span class="opp-face" aria-hidden="true">{opp.avatarEmoji}</span>
		<div class="opp-info">
			<strong>{opp.name}</strong>
			<span>손패 {oppHand.length}</span>
		</div>
		{#if opp.lastEmote}<span class="emote">{opp.lastEmote}</span>{/if}
		<span class="turn-pill" class:mine={isMyTurn && !opening}>
			{#if opening}순서 정하는 중{:else}{match.turnNumber}턴 · {match.winner
					? '경기 끝'
					: isMyTurn
						? '내 차례'
						: '상대 차례'}{/if}
		</span>
		<button type="button" class="round-btn" aria-label="아레나 설정" onclick={onOpenMenu}>⚙</button>
	</header>

	<div
		class="opp-hand"
		data-hand="opp"
		role="img"
		aria-label="상대 손패 {oppHand.length}장"
		style="--gaps:{Math.max(1, oppHand.length - 1)}"
	>
		{#each oppHand as card, i (card.id)}
			<div
				class="opp-card"
				class:arriving={arrivingCardIds.includes(card.id)}
				style={fanStyle(i, oppHand.length)}
			>
				<img src={OFFICIAL_CARD_BACK_URL} alt="" draggable="false" {@attach drawIn('opp', card, i)} />
			</div>
		{/each}
	</div>
	{@render prizeCards(opp.prizes.length, 'opp')}
	<div class="deck-zone opp-deck" data-deck="opp" role="img" aria-label="상대 덱 {oppDeckCount}장">
		{@render deckZone('opp', oppDeckCount)}
	</div>

	<div class="t-row opp-traps">
		{#each opp.trapRow as trap, i (i)}
			<TacticalFieldSlot
				kind="trap"
				index={i}
				inChain={inChain('opp', 'trap', i)}
				isOwner={false}
				compact={!wide}
				turnNumber={match.turnNumber}
				{trap}
				choosable={choosable(opp.id, 'trap', i) !== undefined}
				onSlotClick={() => clickSlot(opp.id, 'trap', i)}
				{onInspect}
			/>
		{/each}
	</div>
	<div class="t-row opp-bench">
		{#each opp.bench as monster, i (i)}
			<BenchSlot
				index={i}
				{monster}
				isOwner={false}
				choosable={choosable(opp.id, 'bench', i) !== undefined}
				aimed={aimedAs(opp.id, 'bench', i)}
				onSlotClick={() => clickSlot(opp.id, 'bench', i)}
				{onInspect}
			/>
		{/each}
	</div>
	<div class="t-row opp-front">
		{#each opp.frontRow as mon, i (i)}
			{@render front(mon, i, false)}
		{/each}
		{@render rescue(opp)}
	</div>

	<div class="t-center">
		{#if wantsFieldDrop && picked}
			<button type="button" class="field-chip drop" onclick={onPlayInstantCard}>
				여기를 눌러 {picked.name} 사용
			</button>
		{:else if fieldCard}
			<button type="button" class="field-chip" onclick={() => onInspect(fieldCard)}>
				{fieldCard.name}
				{#if wide}
					<small>{(fieldCard.tactical.fieldEffect ?? '').replace(/^\[[^\]]+\]\s*/, '')}</small>
				{/if}
			</button>
		{/if}
		{#if cardVfx?.trainer}
			{@const play = cardVfx.trainer}
			{#key cardVfx.id}
				<div class="trainer-plate" class:opp={play.owner !== viewerId} role="status">
					<strong>{play.owner === viewerId ? '' : '상대 '}{play.cardName}</strong>
					{getTrainerFx(play.cardName).summary}
				</div>
			{/key}
		{:else if notice}
			{#key notice.id}
				<div class="notice" role="status">{notice.text}</div>
			{/key}
		{/if}
	</div>

	<div class="t-row my-front">
		{#each me.frontRow as mon, i (i)}
			{@render front(mon, i, true)}
		{/each}
		{@render rescue(me)}
	</div>
	<div class="t-row my-traps">
		{#each me.trapRow as trap, i (i)}
			<TacticalFieldSlot
				kind="trap"
				index={i}
				inChain={inChain('me', 'trap', i)}
				isOwner={true}
				compact={!wide}
				turnNumber={match.turnNumber}
				{trap}
				dropHint={canPlay && picked?.tactical.kind === 'trap' && trap === null}
				onSlotClick={() => clickSlot(me.id, 'trap', i, () => onClickMyTrapSlot(i))}
				onFireTrap={() => onFireFreeTrap(i)}
				{onInspect}
			/>
		{/each}
	</div>
	<div class="t-row my-bench">
		{#each me.bench as monster, i (i)}
			<BenchSlot
				index={i}
				{monster}
				isOwner={true}
				selected={selectedBenchSlot === i}
				dropHint={canUseOnBench(monster) || aimedByTrainer(me.id, 'bench', i)}
				choosable={choosable(me.id, 'bench', i) !== undefined}
				aimed={aimedAs(me.id, 'bench', i)}
				onSlotClick={() => clickSlot(me.id, 'bench', i, () => onClickMyBenchSlot(i))}
				{onInspect}
			/>
		{/each}
	</div>

	<div
		class="t-hand"
		class:has-picked={picked !== null}
		data-hand="me"
		style="--gaps:{Math.max(1, me.hand.length - 1)}; --droop:{fanDrop((me.hand.length - 1) / 2, me.hand.length).toFixed(1)}px"
	>
		{#each myHand as card, i (card.id)}
			{@const isPicked = selectedHandCardId === card.id}
			<div
				class="hand-card"
				class:picked={isPicked}
				class:arriving={arrivingCardIds.includes(card.id)}
				style={fanStyle(i, myHand.length)}
			>
				<div class="hand-visual" {@attach drawIn('me', card, i)}>
					<HoloCard
						{card}
						lod="hand"
						faceDown={dealsHidden}
						concealBackAura={dealsHidden}
						onclick={() => onPickHandCard(card)}
						onlongpress={() => onInspect(card)}
					/>
				</div>
				{#if isPicked}
					{#if card.supertype === 'Pokémon' && !card.evolvesFrom}
						<div class="stance">
							<button
								type="button"
								class:active={!summonFaceDown}
								onclick={() => onToggleSummonFaceDown(false)}>앞면</button
							>
							<button
								type="button"
								class="ambush"
								class:active={summonFaceDown}
								onclick={() => onToggleSummonFaceDown(true)}>뒷면</button
							>
						</div>
					{/if}
					{#if wide}
						<button type="button" class="inspect" onclick={() => onInspect(card)}>자세히</button>
					{/if}
				{/if}
			</div>
		{/each}
	</div>

	{#if aim}
		<MoveBar
			options={aim.moves}
			selected={aim.attackIndex}
			color={getElementVfx(me.frontRow[aim.attackerSlot]?.card.types?.[0] ?? 'Colorless').primary}
			hint={aimHint}
			onselect={onAimMove}
			onclose={onCancelAim}
		/>
	{/if}

	<div class="t-deck">
		<button
			type="button"
			class="deck-zone"
			data-deck="me"
			aria-label="내 덱 보기, 남은 카드 {myDeckCount}장"
			onclick={onOpenDeck}
		>
			{@render deckZone('me', myDeckCount)}
		</button>
		{@render prizeCards(me.prizes.length, 'me')}
		{#if wide}<span class="pile">트래시 {me.discard.length + me.trashedEnergy}</span>{/if}
		{#if me.lastEmote}<span class="emote">{me.lastEmote}</span>{/if}
	</div>
	<div class="t-actions">
		<div class="t-status">
			{#if fossilName}
				<button type="button" class="retreat-btn" disabled={Boolean(attackVfx)} onclick={onDiscardFossil}>
					🗑 {fossilName} 버리기
				</button>
			{:else if canRetreat && attacker}
				<button
					type="button"
					class="retreat-btn"
					class:blocked={getRetreatBlockReason(match, selectedAttackerSlot) !== null}
					disabled={Boolean(attackVfx)}
					onclick={onOpenRetreat}
				>
					↩ {shortName(attacker.card)} 후퇴 ({getRetreatCost(attacker.card)})
				</button>
			{/if}
			<span class="todo">
				<b class:done={me.summonedThisTurn}>소환</b>
				<b class:done={me.energyAttachedThisTurn}>에너지</b>
			</span>
		</div>
		<button
			type="button"
			class="end-btn"
			class:warned={endWarned}
			class:only-end={isMyTurn && me.attackedThisTurn}
			disabled={!isMyTurn || Boolean(attackVfx) || choice !== null || opening !== null}
			class:hurry={clock?.warning != null}
			style:--clock={clock?.ratio}
			onclick={onEndTurn}
		>
			{#if clock}<i class="clock-ring" class:reserve={clock.reserve !== null}></i>{/if}
			{#if clock?.warning != null}<b class="count">{clock.warning}</b>{/if}
			{endWarned ? '그래도 종료' : '턴 종료'}
			{#if clock?.reserve != null && clock.warning === null}
				<small>여유 {minutes(clock.reserve)}</small>
			{/if}
		</button>
	</div>

	{#if opening}
		{#key match}
			<CoinToss
				{...opening}
				handSize={startingCount(me)}
				ondeal={deal}
				onhurry={() => tick().then(() => flights.finish())}
				ondone={onOpened}
			/>
		{/key}
	{/if}
	{#if choice}
		<ChoiceBar {choice} secondsLeft={choice.chooser ? responseLeft : null} />
	{:else if respondingTrap !== null && match.pendingChain && responseTraps.length > 0}
		<ChainResponse
			trigger={match.pendingChain.trigger}
			responder={match.mode === 'local-pvp' ? responder?.name : undefined}
			traps={responseTraps}
			selected={respondingTrap}
			guard={chainGuard}
			secondsLeft={responseLeft}
			onselect={onSelectChainTrap}
			onfire={() => onRespondChain(respondingTrap)}
			onpass={() => onRespondChain(null)}
			oninspect={onInspect}
		/>
	{/if}
</div>
