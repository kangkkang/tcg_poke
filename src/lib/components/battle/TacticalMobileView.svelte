<script lang="ts">
	import HoloCard from '../HoloCard.svelte';
	import TrapCardArtwork from '../TrapCardArtwork.svelte';
	import type { PlayerId } from '#lib/domain/battle-engine';
	import type { TacticalCard } from '#lib/domain/tactical-catalog';
	import { getRetreatBlockReason, getRetreatCost } from '#lib/domain/tactical-battle-engine';
	import { getTacticalOpponent, getTacticalPlayer } from '#lib/domain/tactical-effects';
	import type { TacticalKnockout, TacticalMatchState, TacticalMonsterSlot } from '#lib/domain/tactical-types';
	import BattleStadiumBackdrop from './BattleStadiumBackdrop.svelte';
	import BattleVfxStage from './BattleVfxStage.svelte';
	import TacticalChainModal from './TacticalChainModal.svelte';
	import BenchSlot from './BenchSlot.svelte';
	import TacticalFieldSlot from './TacticalFieldSlot.svelte';
	import {
		getElementVfx,
		resolveStadiumTheme,
		type AttackMotionVfxEvent,
		type CardPlayVfxEvent,
		type StadiumThemeId,
		type TrapStage
	} from './battle-vfx';
	import './battle-motions.css';
	import './tactical-arena-mobile.css';

	let {
		match,
		viewerId,
		framed = false,
		stadiumId,
		holoProjection = true,
		previewFieldCard = null,
		cardVfx = null,
		attackVfx = null,
		knockouts,
		knockoutsHeld,
		trapStage,
		picking,
		arrivingCardIds,
		selectedHandCardId,
		summonFaceDown,
		selectedAttackerSlot,
		selectedTargetSlot,
		selectedBenchSlot,
		onOpenCatalog,
		onOpenDeck,
		onOpenRetreat,
		onPickHandCard,
		onToggleSummonFaceDown,
		onPlayInstantCard,
		onSetTrapCard,
		onClickMyFrontSlot,
		onClickOppFrontSlot,
		onClickMyBenchSlot,
		onClickMyTrapSlot,
		onFireFreeTrap,
		onEndTurn,
		onRespondChain,
		onInspect
	}: {
		match: TacticalMatchState;
		viewerId: PlayerId;
		framed?: boolean;
		stadiumId: StadiumThemeId;
		holoProjection?: boolean;
		previewFieldCard?: TacticalCard | null;
		cardVfx?: CardPlayVfxEvent | null;
		attackVfx?: AttackMotionVfxEvent | null;
		knockouts: TacticalKnockout[];
		knockoutsHeld: boolean;
		trapStage: TrapStage | null;
		/** 기술을 고르는 중이라 고른 두 포켓몬만 밝게 둔다 */
		picking: boolean;
		/** 프라이즈에서 날아오는 중이라 아직 손패에 보이지 않는 카드 */
		arrivingCardIds: string[];
		selectedHandCardId: string | null;
		summonFaceDown: boolean;
		selectedAttackerSlot: number;
		selectedTargetSlot: number;
		selectedBenchSlot: number | null;
		onOpenCatalog: () => void;
		onOpenDeck: () => void;
		onOpenRetreat: () => void;
		onPickHandCard: (card: TacticalCard) => void;
		onToggleSummonFaceDown: (val: boolean) => void;
		onPlayInstantCard: () => void;
		onSetTrapCard: () => void;
		onClickMyFrontSlot: (idx: number) => void;
		onClickOppFrontSlot: (idx: number) => void;
		onClickMyBenchSlot: (idx: number) => void;
		onClickMyTrapSlot: (idx: number) => void;
		onFireFreeTrap: (idx: number) => void;
		onEndTurn: () => void;
		onRespondChain: (slotIdx: number | null) => void;
		onInspect: (card: TacticalCard) => void;
	} = $props();

	let me = $derived(getTacticalPlayer(match, viewerId));
	let opp = $derived(getTacticalOpponent(match, viewerId));
	let isMyTurn = $derived(match.activePlayer === viewerId && !match.winner && !match.pendingChain);
	let selectedHandCard = $derived(me.hand.find((c) => c.id === selectedHandCardId) ?? null);
	let activeAttacker = $derived(me.frontRow[selectedAttackerSlot]);
	let activeTarget = $derived(opp.frontRow[selectedTargetSlot]);
	let displayedFieldCard = $derived(match.sharedField?.card ?? previewFieldCard);
	let effectiveStadium = $derived<StadiumThemeId>(
		match.sharedField?.stadiumTheme ?? previewFieldCard?.tactical.stadiumTheme ?? stadiumId
	);
	let fieldHoloSpec = $derived(
		displayedFieldCard
			? resolveStadiumTheme(
					displayedFieldCard.tactical.stadiumTheme ?? 'auto',
					displayedFieldCard.tactical.fieldElement
				)
			: null
	);
	let atkSpec = $derived(attackVfx ? getElementVfx(attackVfx.element) : null);
	let myDomElem = $derived(activeAttacker?.card.types?.[0]);
	let oppDomElem = $derived(
		// 뒷면 카드의 속성이 배경색으로 드러나지 않게 함
		activeTarget && !activeTarget.faceDown ? activeTarget.card.types?.[0] : undefined
	);
	let chainDefender = $derived(
		match.pendingChain ? getTacticalPlayer(match, match.pendingChain.defender) : null
	);
	function canUseOnBench(card: TacticalCard | null, mon: TacticalMonsterSlot | null): boolean {
		if (!card) return false;
		if (card.supertype === 'Energy') return mon !== null;
		if (card.supertype !== 'Pokémon') return false;
		return card.evolvesFrom ? mon?.card.name === card.evolvesFrom : mon === null;
	}
	let wantsFieldDrop = $derived(
		isMyTurn &&
			selectedHandCard !== null &&
			(selectedHandCard.tactical.kind === 'field' ||
				(selectedHandCard.supertype === 'Trainer' && selectedHandCard.tactical.kind === 'standard'))
	);

	let fieldPressTimer: ReturnType<typeof setTimeout> | null = null;
	let fieldLongPressed = false;
	function startFieldLongPress(card: TacticalCard) {
		fieldLongPressed = false;
		if (fieldPressTimer) clearTimeout(fieldPressTimer);
		fieldPressTimer = setTimeout(() => {
			fieldLongPressed = true;
			onInspect(card);
		}, 380);
	}
	function cancelFieldLongPress() {
		if (fieldPressTimer) {
			clearTimeout(fieldPressTimer);
			fieldPressTimer = null;
		}
	}
</script>

<TacticalChainModal
	pendingChain={match.pendingChain}
	defenderPlayer={chainDefender}
	onInspectCard={onInspect}
	{onRespondChain}
/>

<div class="tac-mobile-wrap" class:phone-bezel={framed}>
	<div class="tac-mobile-shell" class:picking class:arena-impact-shake={attackVfx?.phase === 'impact' ||
			(trapStage?.phase === 'effect' && trapStage.activation.card.tactical.trapTier === 'ultra')}>
		<BattleStadiumBackdrop themeId={effectiveStadium} myElement={myDomElem} oppElement={oppDomElem} compact={true} />
		<BattleVfxStage {cardVfx} {attackVfx} {knockouts} {knockoutsHeld} {trapStage} {holoProjection} viewingPlayerId={viewerId} />

		<!-- 상단 프라이즈 도트 & 턴/CP HUD -->
		<header class="tac-m-hud">
			<div>
				<div data-hand="opp" style="font-size:0.74rem; font-weight:800; color:#f8fafc;">{opp.avatarEmoji} {opp.name}</div>
				<div class="tac-m-prize-dots" data-prizes="opp">
					{#each Array(opp.prizes.length) as _, idx (idx)}
						<span class="tac-m-dot"></span>
					{/each}
				</div>
			</div>

			<div class="tac-m-turn-pill" class:mine={isMyTurn}>
				T{match.turnNumber} · {isMyTurn ? '내 턴' : '상대 턴'} · {me.deckCp}/{me.cpCap}CP
			</div>

			<div style="text-align:right;">
				<div style="font-size:0.68rem; color:#94a3b8;">내 프라이즈</div>
				<div class="tac-m-prize-dots" data-prizes="me" style="justify-content:flex-end;">
					{#each Array(me.prizes.length) as _, idx (idx)}
						<span class="tac-m-dot mine"></span>
					{/each}
				</div>
			</div>
		</header>

		<!-- 상대 후열 3함정존 + 전열 3출전존 -->
		<section class="tac-m-field">
			<div class="tac-m-grid3 back">
				{#each opp.trapRow as trapSlot, idx (idx)}
					<TacticalFieldSlot
						kind="trap"
						index={idx}
						isOwner={false}
						compact={true}
						turnNumber={match.turnNumber}
						trap={trapSlot}
						onSlotClick={() => {}}
						onInspect={onInspect}
					/>
				{/each}
				{#each opp.bench as mon, idx (idx)}
					<BenchSlot
						index={idx}
						monster={mon}
						isOwner={false}
						onSlotClick={() => {}}
						onInspect={onInspect}
					/>
				{/each}
			</div>
			<div class="tac-m-grid3 fronts">
				{#each opp.frontRow as mon, idx (idx)}
					<TacticalFieldSlot
						kind="front"
						index={idx}
						isOwner={false}
						compact={true}
						{holoProjection}
						turnNumber={match.turnNumber}
						monster={mon}
						selected={selectedTargetSlot === idx && mon !== null}
						isActor={attackVfx?.attacker === opp.id && attackVfx?.attackerInstanceId === mon?.instanceId}
						attackTargetId={attackVfx?.defenderInstanceId}
						attackElement={attackVfx?.element}
						atkMotionType={atkSpec?.motionType ?? 'heavy-slam'}
						atkDir={1}
						isVictimImpact={attackVfx?.phase === 'impact' && attackVfx?.attacker === me.id && attackVfx?.defenderInstanceId === mon?.instanceId}
						isHighlighted={cardVfx?.targetInstanceId !== undefined && cardVfx?.targetInstanceId === mon?.instanceId}
						entering={cardVfx?.kind === 'basic-summon' && cardVfx.targetInstanceId === mon?.instanceId}
						auraColor={cardVfx ? getElementVfx(cardVfx.element).primary : '#ef4444'}
						onSlotClick={() => onClickOppFrontSlot(idx)}
						onInspect={onInspect}
					/>
				{/each}
			</div>
		</section>

		<!-- 중앙 공유 필드 & 도감 빠른 실행 바 -->
		<div class="tac-m-center" class:drop-hint={wantsFieldDrop}>
			{#if displayedFieldCard}
				{@const mFieldCard = displayedFieldCard}
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div
					class="tac-m-shared-field"
					style="cursor:pointer; box-shadow: 0 0 14px {fieldHoloSpec?.floorGlow ?? 'rgba(16,185,129,0.35)'}; border-radius:999px; padding:2px 8px; border:1px solid {fieldHoloSpec?.runeColor ?? '#34d399'}; background:rgba(15,23,42,0.75);"
					onpointerdown={() => startFieldLongPress(mFieldCard)}
					onpointerup={cancelFieldLongPress}
					onpointercancel={cancelFieldLongPress}
					onpointerleave={cancelFieldLongPress}
					oncontextmenu={(e) => {
						e.preventDefault();
						cancelFieldLongPress();
						onInspect(mFieldCard);
					}}
					onclick={() => {
						if (fieldLongPressed) {
							fieldLongPressed = false;
							return;
						}
						if (wantsFieldDrop) onPlayInstantCard();
					}}
				>
					<div class="tac-m-shared-thumb">
						<TrapCardArtwork card={mFieldCard} />
					</div>
					<span>
						🏟️ <strong>{wantsFieldDrop ? `탭하여 '${selectedHandCard?.name}' 세팅!` : mFieldCard.name}</strong>
					</span>
				</div>
			{:else if wantsFieldDrop}
				<button
					type="button"
					style="background:none; border:none; color:#ecfdf5; font-size:0.71rem; font-weight:800; padding:0; cursor:pointer; text-align:left;"
					onclick={onPlayInstantCard}
				>
					✨ 탭하여 {selectedHandCard?.name} 세팅
				</button>
			{:else}
				<span>🏟️ 공유 필드</span>
			{/if}
			<button
				type="button"
				style="font-size:0.66rem; font-weight:800; padding:2px 8px; border-radius:99px; border:1px solid rgba(232,121,249,0.5); background:rgba(217,70,239,0.18); color:#f5d0fe; cursor:pointer;"
				onclick={onOpenCatalog}
			>
				📖 도감 27종
			</button>
		</div>

		<!-- 내 전열 3출전존 + 후열 3함정존 -->
		<section class="tac-m-field">
			<div class="tac-m-grid3 fronts">
				{#each me.frontRow as mon, idx (idx)}
					{@const wantsDrop =
						(isMyTurn && selectedBenchSlot !== null && mon === null) ||
						(isMyTurn &&
						selectedHandCard !== null &&
						((selectedHandCard.supertype === 'Pokémon' && !selectedHandCard.evolvesFrom && mon === null) ||
							(selectedHandCard.supertype === 'Energy' && mon !== null) ||
							(selectedHandCard.supertype === 'Trainer' && selectedHandCard.tactical.kind === 'standard') ||
							Boolean(selectedHandCard.evolvesFrom && mon && !mon.faceDown && mon.card.name === selectedHandCard.evolvesFrom)))}
					<TacticalFieldSlot
						kind="front"
						index={idx}
						isOwner={true}
						compact={true}
						{holoProjection}
						turnNumber={match.turnNumber}
						monster={mon}
						selected={selectedAttackerSlot === idx && mon !== null}
						dropHint={wantsDrop}
						isActor={attackVfx?.attacker === me.id && attackVfx?.attackerInstanceId === mon?.instanceId}
						attackTargetId={attackVfx?.defenderInstanceId}
						attackElement={attackVfx?.element}
						atkMotionType={atkSpec?.motionType ?? 'heavy-slam'}
						atkDir={-1}
						isVictimImpact={attackVfx?.phase === 'impact' && attackVfx?.attacker === opp.id && attackVfx?.defenderInstanceId === mon?.instanceId}
						isHighlighted={cardVfx?.targetInstanceId !== undefined && cardVfx?.targetInstanceId === mon?.instanceId}
						entering={cardVfx?.kind === 'basic-summon' && cardVfx.targetInstanceId === mon?.instanceId}
						auraColor={cardVfx ? getElementVfx(cardVfx.element).primary : '#fde047'}
						onSlotClick={() => onClickMyFrontSlot(idx)}
						onInspect={onInspect}
					/>
				{/each}
			</div>

			<div class="tac-m-grid3 back">
				{#each me.trapRow as trapSlot, idx (idx)}
					<TacticalFieldSlot
						kind="trap"
						index={idx}
						isOwner={true}
						compact={true}
						turnNumber={match.turnNumber}
						trap={trapSlot}
						dropHint={isMyTurn && selectedHandCard?.tactical.kind === 'trap' && trapSlot === null}
						onSlotClick={() => onClickMyTrapSlot(idx)}
						onFireTrap={() => onFireFreeTrap(idx)}
						onInspect={onInspect}
					/>
				{/each}
				{#each me.bench as mon, idx (idx)}
					<BenchSlot
						index={idx}
						monster={mon}
						isOwner={true}
						selected={selectedBenchSlot === idx}
						dropHint={isMyTurn && canUseOnBench(selectedHandCard, mon)}
						onSlotClick={() => onClickMyBenchSlot(idx)}
						onInspect={onInspect}
					/>
				{/each}
			</div>
		</section>

		<!-- 인라인 하단 손패 트레이 (전장 존을 가리지 않아 카드 돌출 후 존 즉시 탭 가능) -->
		<section class="tac-m-hand-dock">
			<div class="tac-m-hand-head">
				<span>🃏 손패 {me.hand.length}장</span>
				{#if isMyTurn && activeAttacker && !activeAttacker.faceDown}
					<button
						type="button"
						class="tac-retreat-btn"
						class:blocked={getRetreatBlockReason(match, selectedAttackerSlot) !== null}
						disabled={Boolean(attackVfx)}
						onclick={onOpenRetreat}
					>
						↩ 후퇴 (에너지 {getRetreatCost(activeAttacker.card)}) {activeAttacker.card.name.replace(/\s*\[FLIP\]$/, '')}
					</button>
				{/if}
				<span>소환 {me.summonedThisTurn ? '완료' : '가능'} · 에너지 {me.energyAttachedThisTurn ? '완료' : '가능'}</span>
			</div>
			<div class="tac-m-hand-scroll" data-hand="me" class:has-picked={selectedHandCard !== null}>
				{#each me.hand as card (card.id)}
					{@const picked = selectedHandCardId === card.id}
					{@const isBasicMon = card.supertype === 'Pokémon' && !card.evolvesFrom}
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<!-- svelte-ignore a11y_no_static_element_interactions -->
					<div class="tac-m-hand-item" class:picked class:arriving={arrivingCardIds.includes(card.id)}>
						<div class="tac-m-hand-visual">
							<div class="tac-m-holo-wrap">
								<HoloCard
									{card}
									lod="hand"
									faceDown={false}
									onclick={() => onPickHandCard(card)}
									onlongpress={() => onInspect(card)}
								/>
							</div>
						</div>
						{#if picked && isBasicMon}
							<div class="tac-m-stance-toggle">
								<button
									type="button"
									class:active={!summonFaceDown}
									onclick={(e) => {
										e.stopPropagation();
										onToggleSummonFaceDown(false);
									}}
								>
									⚔️앞
								</button>
								<button
									type="button"
									class="ambush"
									class:active={summonFaceDown}
									onclick={(e) => {
										e.stopPropagation();
										onToggleSummonFaceDown(true);
									}}
								>
									🪤뒤
								</button>
							</div>
						{/if}
					</div>
				{/each}
			</div>
		</section>

		<!-- 하단 버튼. 기술은 상대 포켓몬을 누르면 열린다 -->
		<nav class="tac-m-thumb-bar">
			<button type="button" class="tac-m-thumb-btn" onclick={onOpenDeck}>🎴 내 덱 보기</button>
			<button
				type="button"
				class="tac-m-thumb-btn end"
				disabled={!isMyTurn || Boolean(attackVfx)}
				onclick={onEndTurn}
			>
				⏭️ 턴 종료
			</button>
		</nav>
	</div>
</div>
