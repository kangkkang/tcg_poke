<script lang="ts">
	import HoloCard from '../HoloCard.svelte';
	import TrapCardArtwork from '../TrapCardArtwork.svelte';
	import { canPayAttackCost, type PlayerId } from '#lib/domain/battle-engine';
	import type { TacticalCard } from '#lib/domain/tactical-catalog';
	import {
		isAttackLockedByOverheat,
		parseTacticalDamage,
		previewTacticalDamage
	} from '#lib/domain/tactical-combat';
	import { TACTICAL_ARCHETYPES } from '#lib/domain/tactical-decks';
	import { getTacticalOpponent, getTacticalPlayer } from '#lib/domain/tactical-effects';
	import type { TacticalArchetypeId, TacticalMatchState } from '#lib/domain/tactical-types';
	import BattleStadiumBackdrop from './BattleStadiumBackdrop.svelte';
	import BattleVfxStage from './BattleVfxStage.svelte';
	import TacticalChainModal from './TacticalChainModal.svelte';
	import TacticalFieldSlot from './TacticalFieldSlot.svelte';
	import { getEnergyMeta } from './battle-helpers';
	import {
		getElementVfx,
		resolveStadiumTheme,
		type AttackMotionVfxEvent,
		type CardPlayVfxEvent,
		type StadiumThemeId
	} from './battle-vfx';
	import './battle-motions.css';
	import './tactical-arena-mobile.css';

	let {
		match,
		viewerId,
		framed = false,
		archetypeId,
		stadiumId,
		holoProjection = true,
		previewFieldCard = null,
		cardVfx = null,
		attackVfx = null,
		selectedHandCardId,
		summonFaceDown,
		selectedAttackerSlot,
		selectedTargetSlot,
		onSelectArchetype,
		onOpenCatalog,
		onPickHandCard,
		onToggleSummonFaceDown,
		onPlayInstantCard,
		onSetTrapCard,
		onClickMyFrontSlot,
		onClickOppFrontSlot,
		onClickMyTrapSlot,
		onFireFreeTrap,
		onAttack,
		onEndTurn,
		onSendEmote,
		onRespondChain,
		onInspect
	}: {
		match: TacticalMatchState;
		viewerId: PlayerId;
		framed?: boolean;
		archetypeId: TacticalArchetypeId;
		stadiumId: StadiumThemeId;
		holoProjection?: boolean;
		previewFieldCard?: TacticalCard | null;
		cardVfx?: CardPlayVfxEvent | null;
		attackVfx?: AttackMotionVfxEvent | null;
		selectedHandCardId: string | null;
		summonFaceDown: boolean;
		selectedAttackerSlot: number;
		selectedTargetSlot: number;
		onSelectArchetype: (id: TacticalArchetypeId) => void;
		onOpenCatalog: () => void;
		onPickHandCard: (card: TacticalCard) => void;
		onToggleSummonFaceDown: (val: boolean) => void;
		onPlayInstantCard: () => void;
		onSetTrapCard: () => void;
		onClickMyFrontSlot: (idx: number) => void;
		onClickOppFrontSlot: (idx: number) => void;
		onClickMyTrapSlot: (idx: number) => void;
		onFireFreeTrap: (idx: number) => void;
		onAttack: (atkIdx: number) => void;
		onEndTurn: () => void;
		onSendEmote: (emote: string) => void;
		onRespondChain: (slotIdx: number | null) => void;
		onInspect: (card: TacticalCard) => void;
	} = $props();

	let sheet = $state<'none' | 'attacks' | 'log'>('none');
	let handOpen = $state(true);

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
	let myDomElem = $derived(activeAttacker?.card.types?.[0] ?? 'Psychic');
	let oppDomElem = $derived(
		// 뒷면 카드의 속성이 배경색으로 드러나지 않게 함
		(activeTarget && !activeTarget.faceDown ? activeTarget.card.types?.[0] : undefined) ?? 'Fire'
	);
	let chainDefender = $derived(
		match.pendingChain ? getTacticalPlayer(match, match.pendingChain.defender) : null
	);
	let wantsFieldDrop = $derived(
		isMyTurn &&
			selectedHandCard !== null &&
			(selectedHandCard.tactical.kind === 'field' ||
				(selectedHandCard.supertype === 'Trainer' && selectedHandCard.tactical.kind === 'standard'))
	);

	function toggleSheet(target: 'attacks' | 'log') {
		sheet = sheet === target ? 'none' : target;
	}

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
	<div class="tac-mobile-shell" class:arena-impact-shake={attackVfx?.phase === 'impact'}>
		<BattleStadiumBackdrop themeId={effectiveStadium} myElement={myDomElem} oppElement={oppDomElem} compact={true} />
		<BattleVfxStage {cardVfx} {attackVfx} viewingPlayerId={viewerId} />

		<!-- 상단 프라이즈 도트 & 턴/CP HUD -->
		<header class="tac-m-hud">
			<div>
				<div style="font-size:0.74rem; font-weight:800; color:#f8fafc;">{opp.avatarEmoji} {opp.name}</div>
				<div class="tac-m-prize-dots">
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
				<div class="tac-m-prize-dots" style="justify-content:flex-end;">
					{#each Array(me.prizes.length) as _, idx (idx)}
						<span class="tac-m-dot mine"></span>
					{/each}
				</div>
			</div>
		</header>

		<!-- 상대 후열 3함정존 + 전열 3출전존 -->
		<section class="tac-m-field">
			<div class="tac-m-grid3 traps">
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
			</div>
			<div class="tac-m-grid3">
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
						atkMotionType={atkSpec?.motionType ?? 'heavy-slam'}
						atkDir={1}
						isVictimImpact={attackVfx?.phase === 'impact' && attackVfx?.attacker === me.id && attackVfx?.defenderInstanceId === mon?.instanceId}
						impactDamage={attackVfx?.damage ?? 0}
						impactWeakness={attackVfx?.hitWeakness ?? false}
						isHighlighted={cardVfx?.targetInstanceId !== undefined && cardVfx?.targetInstanceId === mon?.instanceId}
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
			<div class="tac-m-grid3">
				{#each me.frontRow as mon, idx (idx)}
					{@const wantsDrop =
						isMyTurn &&
						selectedHandCard !== null &&
						((selectedHandCard.supertype === 'Pokémon' && !selectedHandCard.evolvesFrom && mon === null) ||
							(selectedHandCard.supertype === 'Energy' && mon !== null) ||
							(selectedHandCard.supertype === 'Trainer' && selectedHandCard.tactical.kind === 'standard') ||
							Boolean(selectedHandCard.evolvesFrom && mon && !mon.faceDown && mon.card.name === selectedHandCard.evolvesFrom))}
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
						atkMotionType={atkSpec?.motionType ?? 'heavy-slam'}
						atkDir={-1}
						isVictimImpact={attackVfx?.phase === 'impact' && attackVfx?.attacker === opp.id && attackVfx?.defenderInstanceId === mon?.instanceId}
						impactDamage={attackVfx?.damage ?? 0}
						impactWeakness={attackVfx?.hitWeakness ?? false}
						isHighlighted={cardVfx?.targetInstanceId !== undefined && cardVfx?.targetInstanceId === mon?.instanceId}
						auraColor={cardVfx ? getElementVfx(cardVfx.element).primary : '#fde047'}
						onSlotClick={() => {
							onClickMyFrontSlot(idx);
							sheet = 'none';
						}}
						onInspect={onInspect}
					/>
				{/each}
			</div>

			<div class="tac-m-grid3 traps">
				{#each me.trapRow as trapSlot, idx (idx)}
					<TacticalFieldSlot
						kind="trap"
						index={idx}
						isOwner={true}
						compact={true}
						turnNumber={match.turnNumber}
						trap={trapSlot}
						dropHint={isMyTurn && selectedHandCard?.tactical.kind === 'trap' && trapSlot === null}
						onSlotClick={() => {
							onClickMyTrapSlot(idx);
							sheet = 'none';
						}}
						onFireTrap={() => onFireFreeTrap(idx)}
						onInspect={onInspect}
					/>
				{/each}
			</div>
		</section>

		<!-- 인라인 하단 손패 트레이 (전장 존을 가리지 않아 카드 돌출 후 존 즉시 탭 가능) -->
		{#if handOpen}
			<section class="tac-m-hand-dock">
				<div class="tac-m-hand-head">
					<span>🃏 손패 {me.hand.length}/10</span>
					<span>소환 {me.summonedThisTurn ? '완료' : '가능'} · 에너지 {me.energyAttachedThisTurn ? '완료' : '가능'}</span>
				</div>
				<div class="tac-m-hand-scroll" class:has-picked={selectedHandCard !== null}>
					{#each me.hand as card (card.id)}
						{@const picked = selectedHandCardId === card.id}
						{@const isBasicMon = card.supertype === 'Pokémon' && !card.evolvesFrom}
						<!-- svelte-ignore a11y_click_events_have_key_events -->
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<div class="tac-m-hand-item" class:picked>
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
		{/if}

		<!-- 슬라이드업 원핸드 바텀시트 (기술 / 로그) -->
		{#if sheet !== 'none'}
			<button type="button" class="tac-m-backdrop" aria-label="시트 닫기" onclick={() => (sheet = 'none')}></button>
			<div class="tac-m-sheet">
				<div class="tac-m-sheet-handle"></div>

				{#if sheet === 'attacks'}
					<div style="font-size:0.78rem; font-weight:800; color:#fff; margin-bottom:0.4rem;">
						⚔️ 기술 선택 · 출격: {activeAttacker && !activeAttacker.faceDown ? activeAttacker.card.name : `존 ${selectedAttackerSlot + 1}`} ▶ 타겟: 존 {selectedTargetSlot + 1}
					</div>
					{#if activeAttacker && !activeAttacker.faceDown && activeAttacker.card.attacks?.length}
						{#each activeAttacker.card.attacks as atk, atkIdx}
							{@const base = parseTacticalDamage(atk.damage)}
							{@const overheated = isAttackLockedByOverheat(activeAttacker, atkIdx, base, match.turnNumber)}
							{@const ccLocked = activeAttacker.status === 'paralyzed' || activeAttacker.status === 'asleep'}
							{@const payable = canPayAttackCost(activeAttacker.attachedEnergies, atk.cost)}
							{@const firstTurnLock = match.turnNumber === 1 && match.activePlayer === match.firstPlayer}
							{@const calc = previewTacticalDamage(match, me, activeAttacker, activeTarget, atk.damage, atk.text, atk.cost.length)}
							<button
								type="button"
								style="width:100%; text-align:left; padding:0.6rem; border-radius:10px; margin-bottom:0.4rem; border:1px solid rgba(250,204,21,0.4); background:rgba(250,204,21,0.12); color:#fff; cursor:pointer;"
								disabled={!isMyTurn || !payable || overheated || ccLocked || firstTurnLock || !activeTarget || Boolean(attackVfx)}
								onclick={() => {
									sheet = 'none';
									onAttack(atkIdx);
								}}
							>
								<div style="display:flex; justify-content:space-between; font-weight:800; font-size:0.82rem;">
									<span>{atk.name}</span>
									<span style="color:#fde047;">{calc.total} 피해{calc.hitWeakness ? ' (약점!)' : ''}</span>
								</div>
								<div style="display:flex; gap:4px; margin-top:3px; font-size:0.66rem; color:#cbd5e1;">
									{#each atk.cost as c, cIdx (cIdx)}
										<span style="width:9px; height:9px; border-radius:50%; background:{getEnergyMeta(c).color}; display:inline-block;"></span>
									{/each}
								</div>
							</button>
						{/each}
					{:else}
						<p style="font-size:0.75rem; color:#94a3b8;">내 앞면 출전 슬롯을 먼저 탭해주세요.</p>
					{/if}
				{:else}
					<div style="display:flex; gap:0.35rem; flex-wrap:wrap; margin-bottom:0.5rem;">
						{#each TACTICAL_ARCHETYPES as arch}
							<button
								type="button"
								style="font-size:0.68rem; font-weight:800; padding:0.3rem 0.5rem; border-radius:8px; border:1px solid {archetypeId === arch.id ? '#38bdf8' : 'rgba(255,255,255,0.15)'}; background:rgba(255,255,255,0.06); color:#fff;"
								onclick={() => {
									onSelectArchetype(arch.id);
									sheet = 'none';
								}}
							>
								{arch.badge} {arch.name}
							</button>
						{/each}
					</div>
					<div style="display:flex; gap:0.3rem; flex-wrap:wrap; margin-bottom:0.5rem;">
						{#each ['🔥 잘 부탁해!', '⚡ 멋진 수야!', '🏆 지지 않아!'] as em}
							<button
								type="button"
								style="font-size:0.68rem; padding:0.28rem 0.5rem; border-radius:7px; background:rgba(255,255,255,0.08); border:none; color:#e2e8f0;"
								onclick={() => onSendEmote(em)}
							>
								{em}
							</button>
						{/each}
					</div>
					<div style="display:flex; flex-direction:column; gap:0.3rem; font-size:0.72rem; color:#cbd5e1;">
						{#each match.logs.slice(0, 10) as entry (entry.id)}
							<div><strong>T{entry.turn}</strong> {entry.text}</div>
						{/each}
					</div>
				{/if}
			</div>
		{/if}

		<!-- 하단 엄지 도크 (4버튼) -->
		<nav class="tac-m-thumb-bar">
			<button type="button" class="tac-m-thumb-btn" class:active={handOpen} onclick={() => (handOpen = !handOpen)}>
				🃏 손패 ({me.hand.length})
			</button>
			<button type="button" class="tac-m-thumb-btn primary" class:active={sheet === 'attacks'} onclick={() => toggleSheet('attacks')}>
				⚔️ 기술
			</button>
			<button type="button" class="tac-m-thumb-btn" class:active={sheet === 'log'} onclick={() => toggleSheet('log')}>
				💬 덱·로그
			</button>
			<button
				type="button"
				class="tac-m-thumb-btn end"
				disabled={!isMyTurn || Boolean(attackVfx)}
				onclick={() => {
					sheet = 'none';
					onEndTurn();
				}}
			>
				⏭️ 턴종료
			</button>
		</nav>
	</div>
</div>
