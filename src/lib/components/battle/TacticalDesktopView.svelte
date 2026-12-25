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
	import { getRetreatBlockReason, getRetreatCost } from '#lib/domain/tactical-battle-engine';
	import { getTacticalOpponent, getTacticalPlayer } from '#lib/domain/tactical-effects';
	import type {
		TacticalArchetypeId,
		TacticalKnockout,
		TacticalMatchState,
		TacticalMonsterSlot
	} from '#lib/domain/tactical-types';
	import BattleStadiumBackdrop from './BattleStadiumBackdrop.svelte';
	import BattleVfxStage from './BattleVfxStage.svelte';
	import TacticalChainModal from './TacticalChainModal.svelte';
	import BenchSlot from './BenchSlot.svelte';
	import TacticalFieldSlot from './TacticalFieldSlot.svelte';
	import { getEnergyMeta } from './battle-helpers';
	import {
		getElementVfx,
		resolveStadiumTheme,
		type AttackMotionVfxEvent,
		type CardPlayVfxEvent,
		type StadiumThemeId,
		type TrapStage
	} from './battle-vfx';
	import './battle-motions.css';
	import './tactical-arena-pc.css';

	let {
		match,
		viewerId,
		archetypeId,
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
		onSelectArchetype,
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
		onAttack,
		onEndTurn,
		onSendEmote,
		onRespondChain,
		onInspect
	}: {
		match: TacticalMatchState;
		viewerId: PlayerId;
		archetypeId: TacticalArchetypeId;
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
		onSelectArchetype: (id: TacticalArchetypeId) => void;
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
		onAttack: (atkIdx: number) => void;
		onEndTurn: () => void;
		onSendEmote: (emote: string) => void;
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
	let isDemoFieldOnly = $derived(!match.sharedField && Boolean(previewFieldCard));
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

	const EMOTES = ['🔥 잘 부탁해!', '⚡ 멋진 수야!', '😱 앗 실수!', '🏆 지지 않아!'];
</script>

<TacticalChainModal
	pendingChain={match.pendingChain}
	defenderPlayer={chainDefender}
	onInspectCard={onInspect}
	{onRespondChain}
/>

<div class="tac-pc-arena">
	<!-- 좌측: 방 정보, 상대 아바타, 실시간 스탬프, 내 덱 보기 -->
	<aside class="tac-left-rail">
		<div class="tac-rail-card">
			<div class="tac-room-row">
				<span class="tac-room-chip">ROOM #{match.roomId}</span>
				<span class="tac-turn-chip">TURN {match.turnNumber}</span>
			</div>
			<div style="display:flex; gap:0.35rem; flex-wrap:wrap; margin-top:0.35rem;">
				<span class="tac-cp-pill">⚖️ {me.deckCp}/{me.cpCap} CP</span>
				<button
					type="button"
					class="tac-cp-pill"
					style="cursor:pointer; background:rgba(217,70,239,0.16); border-color:rgba(232,121,249,0.45); color:#f5d0fe;"
					onclick={onOpenCatalog}
				>
					📖 도감 27종
				</button>
			</div>
		</div>

		<div class="tac-rail-card tac-player-plate" class:active-glow={match.activePlayer === opp.id}>
			<div class="tac-avatar opp">{opp.avatarEmoji}</div>
			<div class="tac-p-name">{opp.name}</div>
			{#if opp.lastEmote}
				<div class="tac-emote-bubble">{opp.lastEmote}</div>
			{/if}
		</div>

		<div class="tac-rail-card">
			<div class="tac-rail-title">빠른 스탬프 전송</div>
			<div class="tac-emote-grid">
				{#each EMOTES as em}
					<button type="button" onclick={() => onSendEmote(em)}>{em}</button>
				{/each}
			</div>
		</div>

		<button type="button" class="tac-deck-btn" onclick={onOpenDeck}>🎴 내 덱 보기</button>
	</aside>

	<!-- 중앙: 스타디움 배경 + BattleVfxStage + 프라이즈/덱 + 3출전존/3함정존 + 부채꼴 손패 -->
	<section class="tac-playmat" class:picking class:arena-impact-shake={attackVfx?.phase === 'impact' ||
			(trapStage?.phase === 'effect' && trapStage.activation.card.tactical.trapTier === 'ultra')}>
		<BattleStadiumBackdrop themeId={effectiveStadium} myElement={myDomElem} oppElement={oppDomElem} />
		<BattleVfxStage {cardVfx} {attackVfx} {knockouts} {knockoutsHeld} {trapStage} {holoProjection} viewingPlayerId={viewerId} />

		<!-- 상대 진영: 좌 프라이즈 | 중앙(후열 함정 3 + 전열 출전 3) | 우 덱·트래시 -->
		<div class="tac-mat-half">
			<div class="tac-prize-zone">
				<span class="tac-zone-caption">프라이즈 {opp.prizes.length}</span>
				<div class="tac-prize-grid" data-prizes="opp">
					{#each Array(opp.prizes.length) as _, idx (idx)}
						<div class="tac-prize-card"></div>
					{/each}
				</div>
			</div>

			<div class="tac-zone-rows">
				<div class="tac-slot-strip back">
					{#each opp.trapRow as trapSlot, idx (idx)}
						<TacticalFieldSlot
							kind="trap"
							index={idx}
							isOwner={false}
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
				<div class="tac-slot-strip fronts">
					{#each opp.frontRow as mon, idx (idx)}
						<TacticalFieldSlot
							kind="front"
							index={idx}
							isOwner={false}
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
			</div>

			<div class="tac-deck-stack">
				<div class="tac-deck-pile" data-hand="opp">{opp.deck.length}</div>
				<span class="tac-zone-caption">패 {opp.hand.length} · 트래시 {opp.discard.length}</span>
			</div>
		</div>

		<!-- 중앙 라인: VS + 중앙 공유 필드 존 -->
		<div class="tac-center-line">
			<div class="tac-vs-badge">
				{#if match.winner}
					🏆 경기 종료
				{:else if isMyTurn}
					⚡ 내 턴
				{:else}
					⏳ 상대 턴
				{/if}
			</div>

			{#if displayedFieldCard}
				{@const fieldCard = displayedFieldCard}
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div
					class="tac-shared-field-pill holo-field-active"
					class:drop-hint={wantsFieldDrop}
					style="--field-rune:{fieldHoloSpec?.runeColor ?? '#34d399'}; --field-glow:{fieldHoloSpec?.floorGlow ?? 'rgba(16,185,129,0.34)'}; {wantsFieldDrop ? 'cursor:pointer;' : ''}"
					onclick={() => {
						if (wantsFieldDrop) onPlayInstantCard();
					}}
				>
					<div class="tac-shared-holo-aura" aria-hidden="true"></div>
					<div class="tac-shared-thumb-wrap">
						<TrapCardArtwork card={fieldCard} />
						<div class="tac-shared-holo-sweep" aria-hidden="true"></div>
						<button
							type="button"
							class="tac-shared-inspect-btn"
							aria-label="{fieldCard.name} 상세 보기"
							title="{fieldCard.name} 상세 보기"
							onclick={(e) => {
								e.stopPropagation();
								onInspect(fieldCard);
							}}
						>
							🔍
						</button>
					</div>
					<div style="position:relative; z-index:2;">
						<strong>
							🏟️ {wantsFieldDrop ? `클릭하여 '${selectedHandCard?.name}' 세팅` : fieldCard.name}
							{#if isDemoFieldOnly}
								<span class="tac-demo-field-chip">샘플 홀로 전개 중</span>
							{/if}
						</strong>
						<div style="font-size:0.66rem; color:#e0f2fe;">{fieldCard.tactical.fieldEffect}</div>
					</div>
				</div>
			{:else}
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div
					class="tac-shared-field-pill empty"
					class:drop-hint={wantsFieldDrop}
					style={wantsFieldDrop ? 'cursor:pointer;' : ''}
					onclick={() => {
						if (wantsFieldDrop) onPlayInstantCard();
					}}
				>
					{#if wantsFieldDrop}
						✨ 클릭하여 <strong>{selectedHandCard?.name}</strong> 세팅
					{:else}
						🏟️ 공유 필드
					{/if}
				</div>
			{/if}
		</div>

		<!-- 내 진영: 좌 프라이즈 | 중앙(전열 출전 3 + 후열 함정 3) | 우 덱·트래시 -->
		<div class="tac-mat-half">
			<div class="tac-prize-zone">
				<div class="tac-prize-grid" data-prizes="me">
					{#each Array(me.prizes.length) as _, idx (idx)}
						<div class="tac-prize-card"></div>
					{/each}
				</div>
				<span class="tac-zone-caption">프라이즈 {me.prizes.length}</span>
			</div>

			<div class="tac-zone-rows">
				<div class="tac-slot-strip fronts">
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

				<div class="tac-slot-strip back">
					{#each me.trapRow as trapSlot, idx (idx)}
						<TacticalFieldSlot
							kind="trap"
							index={idx}
							isOwner={true}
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
			</div>

			<div class="tac-deck-stack">
				<div class="tac-deck-pile">{me.deck.length}</div>
				<span class="tac-zone-caption">트래시 {me.discard.length}</span>
			</div>
		</div>

		<!-- 하단 부채꼴 호버 손패 -->
		<div class="tac-hand-dock">
			<div class="tac-hand-head">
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
			<div
				class="tac-fan-row" data-hand="me"
				class:has-picked={selectedHandCard !== null}
				style="--hand-count: {Math.max(1, me.hand.length)}"
			>
				{#each me.hand as card, idx (card.id)}
					{@const picked = selectedHandCardId === card.id}
					{@const isBasicMon = card.supertype === 'Pokémon' && !card.evolvesFrom}
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<!-- svelte-ignore a11y_no_static_element_interactions -->
					<div
						class="tac-fan-card"
						class:arriving={arrivingCardIds.includes(card.id)}
						class:picked
						style="--offset: {idx - (me.hand.length - 1) / 2}"
					>
						<div class="tac-fan-card-visual">
							<div class="tac-fan-holo-wrap">
								<HoloCard
									{card}
									lod="hand"
									faceDown={false}
									onclick={() => onPickHandCard(card)}
									onlongpress={() => onInspect(card)}
								/>
							</div>
							<button
								type="button"
								class="tac-fan-inspect-btn"
								aria-label="{card.name} 상세 보기"
								title="{card.name} 상세 보기"
								onclick={(e) => {
									e.stopPropagation();
									onInspect(card);
								}}
							>
								🔍
							</button>
						</div>

						{#if picked && isBasicMon}
							<div class="tac-fan-stance-toggle">
								<button
									type="button"
									class:active={!summonFaceDown}
									onclick={(e) => {
										e.stopPropagation();
										onToggleSummonFaceDown(false);
									}}
								>
									⚔️앞면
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
									🪤뒷면
								</button>
							</div>
						{/if}
					</div>
				{/each}
			</div>
		</div>
	</section>

	<!-- 우측: 내 플레이어 정보 + 아키타입 선택 + 타겟 지정 기술 발사 도크 -->
	<aside class="tac-right-dock">
		<div class="tac-rail-card tac-player-plate" class:active-glow={isMyTurn}>
			<div class="tac-avatar self">{me.avatarEmoji}</div>
			<div class="tac-p-name">{me.name}</div>
			{#if me.lastEmote}
				<div class="tac-emote-bubble">{me.lastEmote}</div>
			{/if}
		</div>

		<div class="tac-rail-card">
			<div class="tac-rail-title">전술 아키타입 전환</div>
			<div style="display:flex; flex-direction:column; gap:0.32rem; margin-top:0.45rem;">
				{#each TACTICAL_ARCHETYPES as arch}
					<button
						type="button"
						style="text-align:left; font-size:0.74rem; font-weight:800; padding:0.4rem 0.55rem; border-radius:8px; cursor:pointer; border:1px solid {archetypeId === arch.id ? '#38bdf8' : 'rgba(255,255,255,0.1)'}; background:{archetypeId === arch.id ? 'rgba(56,189,248,0.18)' : 'rgba(255,255,255,0.03)'}; color:#f8fafc;"
						onclick={() => onSelectArchetype(arch.id)}
					>
						{arch.badge} · {arch.name}
					</button>
				{/each}
			</div>
		</div>

		<div class="tac-rail-card">
			<div class="tac-rail-title">
				기술 ({activeAttacker && !activeAttacker.faceDown ? activeAttacker.card.name.replace(/\s*\[FLIP\]$/, '') : `출전 ${selectedAttackerSlot + 1}`})
			</div>
			<div style="font-size:0.71rem; color:#94a3b8; margin-top:3px; display:flex; flex-wrap:wrap; align-items:center; gap:4px;">
				<span>🎯 타겟: {activeTarget ? (activeTarget.faceDown ? `상대 출전 ${selectedTargetSlot + 1}` : activeTarget.card.name.replace(/\s*\[FLIP\]$/, '')) : '상대 슬롯 선택'}</span>
				{#if activeTarget && !activeTarget.faceDown && (activeTarget.card.weaknesses?.length ?? 0) > 0}
					<span style="color:#fde68a; font-weight:700;">
						(약점: {activeTarget.card.weaknesses?.map((w) => `${getEnergyMeta(w.type).icon}${getEnergyMeta(w.type).label}`).join('·')} +20)
					</span>
				{/if}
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
						class="tac-atk-btn"
						disabled={!isMyTurn || !payable || overheated || ccLocked || firstTurnLock || !activeTarget || Boolean(attackVfx)}
						onclick={() => onAttack(atkIdx)}
					>
						<div style="display:flex; justify-content:space-between; font-weight:800; font-size:0.84rem;">
							<span>⚔️ {atk.name}</span>
							<span style="color:#fde047;">{calc.total} 피해{calc.hitWeakness ? ' (약점!)' : ''}</span>
						</div>
						<div style="display:flex; gap:4px; align-items:center; margin-top:4px; font-size:0.68rem; color:#cbd5e1;">
							{#each atk.cost as c, cIdx (cIdx)}
								{@const meta = getEnergyMeta(c)}
								<span style="width:10px; height:10px; border-radius:50%; background:{meta.color}; display:inline-block;" title={meta.label}></span>
							{/each}
							{#if ccLocked}
								<span style="color:#fde047;">· {activeAttacker.status === 'paralyzed' ? '⚡ 마비 불능' : '💤 잠듦 불능'}</span>
							{:else if overheated}
								<span style="color:#fca5a5;">· 🌡️ 오버히트 예열 중</span>
							{:else if firstTurnLock}
								<span style="color:#fcd34d;">· 선공 1턴 공격 제한</span>
							{:else if !payable}
								<span>· 에너지 부족</span>
							{/if}
						</div>
					</button>
				{/each}
			{:else}
				<p style="font-size:0.75rem; color:#94a3b8; margin:0.55rem 0 0;">
					내 앞면 출전 슬롯(1~3)을 클릭하면 해당 포켓몬의 기술이 표시됩니다.
				</p>
			{/if}
		</div>

		<button
			type="button"
			class="tac-end-btn"
			disabled={!isMyTurn || Boolean(attackVfx)}
			onclick={onEndTurn}
		>
			⏭️ 턴 종료
		</button>
	</aside>
</div>
