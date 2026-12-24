<script lang="ts">
	import './battle-motions.css';
	import HoloCard from '../HoloCard.svelte';
	import PokemonCardArtwork from '../PokemonCardArtwork.svelte';
	import AttackPicker from './AttackPicker.svelte';
	import BattleStadiumBackdrop from './BattleStadiumBackdrop.svelte';
	import BattleVfxStage from './BattleVfxStage.svelte';
	import MonsterHoloProjection from './MonsterHoloProjection.svelte';
	import {
		canPayAttackCost,
		computeAttackDamage,
		type BattleMatchState,
		type FieldPokemon
	} from '#lib/domain/battle-engine';
	import type { TcgCard } from '#lib/domain/types';
	import {
		buildClassicAttackOptions,
		describeCardPreview,
		getEnergyMeta,
		getHandActionHint,
		getHpBarColor,
		getHpPercent,
		getRemainingHp,
		type BattleActionCallbacks,
		type BattlePerspective
	} from './battle-helpers';
	import {
		getElementVfx,
		type AttackMotionVfxEvent,
		type CardPlayVfxEvent,
		type StadiumThemeId
	} from './battle-vfx';

	interface Props {
		match: BattleMatchState;
		view: BattlePerspective;
		stadiumTheme: StadiumThemeId;
		holoProjection?: boolean;
		cardVfx: CardPlayVfxEvent | null;
		attackVfx: AttackMotionVfxEvent | null;
		pendingHandCard: TcgCard | null;
		retreatMode: boolean;
		onToggleRetreat: () => void;
		actions: BattleActionCallbacks;
	}

	let {
		match,
		view,
		stadiumTheme,
		holoProjection = true,
		cardVfx,
		attackVfx,
		pendingHandCard,
		retreatMode,
		onToggleRetreat,
		actions
	}: Props = $props();

	const atkMotionSpec = $derived(attackVfx ? getElementVfx(attackVfx.element) : null);
	const cardBuffSpec = $derived(cardVfx ? getElementVfx(cardVfx.element) : null);
	const selectedPreview = $derived(pendingHandCard ? describeCardPreview(pendingHandCard) : null);
	const isBasicSelected = $derived(
		Boolean(
			pendingHandCard && pendingHandCard.supertype === 'Pokémon' && !pendingHandCard.evolvesFrom
		)
	);
	const isTargetCardSelected = $derived(
		Boolean(pendingHandCard && (pendingHandCard.supertype === 'Energy' || pendingHandCard.evolvesFrom))
	);
	const canConfirmSelected = $derived.by(() => {
		if (!view.isMyTurn || !pendingHandCard) return false;
		if (pendingHandCard.supertype === 'Trainer') {
			return !view.isFirstTurnRestricted && !match.supporterUsedThisTurn;
		}
		if (pendingHandCard.supertype === 'Pokémon' && !pendingHandCard.evolvesFrom) {
			return view.me.bench.length < 5;
		}
		return false;
	});

	let attackPickerOpen = $state(false);

	const EMOTES = ['🔥 잘 부탁해요!', '⚡ 승부다!', '👏 명승부!', '🤔 장고 중...'];
</script>

<div class="pc-arena">
	<!-- Left Column: Room Status, Emotes & Live Battle Log -->
	<aside class="pc-left-rail">
		<div class="room-box">
			<span class="room-tag">🖥️ PC 테이블탑 모드 · #{match.roomId}</span>
			<strong>Turn {match.turnNumber} · {view.isMyTurn ? '내 차례' : '상대 차례'}</strong>
			{#if view.isFirstTurnRestricted}
				<p class="rule-chip">선공 1턴 제약: 공격·서포트 불가</p>
			{/if}
		</div>

		<div class="player-card opp">
			<div class="avatar">{view.opp.avatarEmoji}</div>
			<div>
				<strong>{view.opp.name}</strong>
				<span>{view.opp.rankLabel}</span>
			</div>
			{#if view.opp.lastEmote}
				<div class="emote-bubble">{view.opp.lastEmote}</div>
			{/if}
		</div>

		<div class="emote-box">
			<span class="sec-label">실시간 스탬프 전송</span>
			<div class="emote-grid">
				{#each EMOTES as em (em)}
					<button type="button" onclick={() => actions.onSendEmote(em)}>{em}</button>
				{/each}
			</div>
		</div>

		<div class="log-box">
			<span class="sec-label">실시간 배틀 로그 ({match.deckSize}장 리그 · 프라이즈 {match.initialPrizes}장)</span>
			<div class="log-list">
				{#each match.logs as log (log.id)}
					<div class="log-item kind-{log.highlight ?? 'normal'}">
						<span class="t-badge">T{log.turn}</span>
						<span>{log.text}</span>
					</div>
				{/each}
			</div>
		</div>
	</aside>

	<!-- Center Column: Symmetric Playmat (Prizes 2x3 + 5 Bench + Active VS + Fanned Hand) -->
	<section
		class="pc-playmat"
		class:arena-impact-shake={attackVfx?.phase === 'impact'}
	>
		<BattleStadiumBackdrop
			themeId={stadiumTheme}
			myElement={view.me.active?.card.types[0]}
			oppElement={view.opp.active?.card.types[0]}
		/>
		<BattleVfxStage
			{cardVfx}
			{attackVfx}
			viewingPlayerId={view.me.id}
		/>

		<!-- Opponent Side -->
		<div class="mat-half opp-half">
			<div class="zone-col">
				<span class="zone-title">상대 프라이즈 ({view.opp.prizes.length}/{match.initialPrizes})</span>
				<div class="prize-grid">
					{#each Array(match.initialPrizes) as _, i (i)}
						<div class="prize-card" class:taken={i >= view.opp.prizes.length}></div>
					{/each}
				</div>
			</div>

			<div class="bench-row">
				{#each Array(5) as _, idx (idx)}
					{@const bmon = view.opp.bench[idx]}
					<div class="bench-slot">
						{#if bmon}
							<button
								type="button"
								class="mini-mon"
								onclick={() => actions.onInspectCard(bmon.card)}
							>
								<div class="mini-card-art">
									<PokemonCardArtwork card={bmon.card} />
								</div>
								<div class="mini-hp">
									<div
										style="width:{getHpPercent(bmon)}%;background:{getHpBarColor(getHpPercent(bmon))}"
									></div>
								</div>
								<span class="mini-name">{bmon.card.name} ({getRemainingHp(bmon)})</span>
							</button>
						{:else}
							<span class="empty-label">벤치 {idx + 1}</span>
						{/if}
					</div>
				{/each}
			</div>

			<div class="deck-col">
				<div class="pile">덱 <strong>{view.opp.deck.length}</strong></div>
				<div class="pile">손패 <strong>{view.opp.hand.length}</strong></div>
				<div class="pile">트래시 <strong>{view.opp.discard.length}</strong></div>
			</div>
		</div>

		<!-- Active VS Center -->
		<div class="active-duel-zone">
			{#snippet activeFighter(mon: FieldPokemon | null, isMine: boolean)}
				{@const isAttacker = Boolean(mon && attackVfx?.attackerInstanceId === mon.instanceId)}
				{@const isHitVictim = Boolean(
					mon && attackVfx?.phase === 'impact' && attackVfx?.defenderInstanceId === mon.instanceId
				)}
				{@const isJustBuffed = Boolean(mon && cardVfx?.targetInstanceId === mon.instanceId)}
				<div
					class="fighter-pod"
					class:mine={isMine}
					class:targetable={isMine && isTargetCardSelected}
					class:mon-aura-highlight={isJustBuffed}
					style="--atk-dir:{isMine ? -1 : 1}; --hit-glow:{atkMotionSpec?.glow ?? '#ef4444'}; --buff-color:{cardBuffSpec?.primary ?? '#facc15'};"
				>
					{#if mon}
						<div
							class="card-wrap {isAttacker && atkMotionSpec ? `atk-actor motion-${atkMotionSpec.motionType}` : ''}"
							class:def-victim-impact={isHitVictim}
							class:holo-projected={holoProjection}
						>
							<div class="classic-card-tilt">
								<HoloCard
									card={mon.card}
									lod="hand"
									onlongpress={(c) => actions.onInspectCard(c)}
									onclick={() =>
{
										if (isMine && isTargetCardSelected) actions.onSelectFieldTarget(mon);
										else if (!isMine && view.isMyTurn && !attackVfx) attackPickerOpen = true;
										else actions.onInspectCard(mon.card);
									}}
								/>
							</div>
							{#if holoProjection}
								<MonsterHoloProjection card={mon.card} isOpponent={!isMine} scale="duel" />
							{/if}
						</div>
						<div class="fighter-hud">
							<div class="hp-row">
								<strong>{mon.card.name}</strong>
								<span>{getRemainingHp(mon)} / {mon.card.hp ?? 100} HP</span>
							</div>
							<div class="hp-track">
								<div
									class="hp-fill"
									style="width:{getHpPercent(mon)}%;background:{getHpBarColor(getHpPercent(mon))}"
								></div>
							</div>
							<div class="energy-orbs">
								{#each mon.attachedEnergies as en, i (`${en}-${i}`)}
									<span class="orb" title={getEnergyMeta(en).label}>{getEnergyMeta(en).icon}</span>
								{/each}
								{#if mon.attachedEnergies.length === 0}
									<span class="no-en">부착 에너지 없음</span>
								{/if}
							</div>
							{#if isMine && isTargetCardSelected && pendingHandCard}
								<button
									type="button"
									class="btn-apply-here"
									onclick={() => actions.onSelectFieldTarget(mon)}
								>
									여기에 '{pendingHandCard.name}' 적용
								</button>
							{/if}
						</div>
					{:else}
						<div class="empty-active">포켓몬 없음</div>
					{/if}
				</div>
			{/snippet}

			{@render activeFighter(view.opp.active, false)}

			<div class="vs-center-badge">
				<span class="vs-pill">VS</span>
				{#if match.lastHitBanner}
					<div class="hit-toast">{match.lastHitBanner}</div>
				{/if}
			</div>

			{@render activeFighter(view.me.active, true)}
		</div>

		<!-- My Side -->
		<div class="mat-half my-half">
			<div class="zone-col">
				<span class="zone-title">내 프라이즈 ({view.me.prizes.length}/{match.initialPrizes})</span>
				<div class="prize-grid">
					{#each Array(match.initialPrizes) as _, i (i)}
						<div class="prize-card mine" class:taken={i >= view.me.prizes.length}></div>
					{/each}
				</div>
			</div>

			<div class="bench-row">
				{#each Array(5) as _, idx (idx)}
					{@const bmon = view.me.bench[idx]}
					<div
						class="bench-slot"
						class:selectable={Boolean(
							(bmon && (isTargetCardSelected || retreatMode)) || (!bmon && isBasicSelected && view.isMyTurn)
						)}
						class:mon-aura-highlight={Boolean(bmon && cardVfx?.targetInstanceId === bmon.instanceId)}
						style="--buff-color:{cardBuffSpec?.primary ?? '#facc15'}"
					>
						{#if bmon}
							<button
								type="button"
								class="mini-mon"
								onclick={() => {
									if (retreatMode) actions.onRetreatTo(bmon.instanceId);
									else if (isTargetCardSelected) actions.onSelectFieldTarget(bmon);
									else actions.onInspectCard(bmon.card);
								}}
							>
								<div class="mini-card-art">
									<PokemonCardArtwork card={bmon.card} />
								</div>
								<div class="mini-hp">
									<div
										style="width:{getHpPercent(bmon)}%;background:{getHpBarColor(getHpPercent(bmon))}"
									></div>
								</div>
								<span class="mini-name">
									{bmon.card.name} ({getRemainingHp(bmon)})
									{#each bmon.attachedEnergies as en, i (`${en}-${i}`)}
										{getEnergyMeta(en).icon}
									{/each}
								</span>
							</button>
						{:else if isBasicSelected && view.isMyTurn && pendingHandCard}
							<button
								type="button"
								class="empty-summon-btn"
								onclick={() => actions.onConfirmSelectedCard()}
							>
								➕ 여기에<br /><strong>{pendingHandCard.name}</strong><br />소환
							</button>
						{:else}
							<span class="empty-label">내 벤치 {idx + 1}</span>
						{/if}
					</div>
				{/each}
			</div>

			<div class="deck-col">
				<div class="pile">내 덱 <strong>{view.me.deck.length}</strong></div>
				<div class="pile">트래시 <strong>{view.me.discard.length}</strong></div>
			</div>
		</div>

		<!-- Always-Visible Hover Fan Hand Tray (PC Exclusive UX) -->
		<div class="pc-hand-tray">
			<div class="tray-head">
				<strong>
					🃏 내 손패 ({view.me.hand.length}장 · 1클릭 효과확인 · 🔍/길게누르기·우클릭 상세보기)
				</strong>
			</div>

			{#if pendingHandCard && selectedPreview}
				<div class="selected-card-bar">
					<div class="sel-info">
						<div class="sel-title-row">
							<span class="sel-badge">{selectedPreview.badge}</span>
							<strong>{pendingHandCard.name}</strong>
						</div>
						<p class="sel-summary">{selectedPreview.summary}</p>
					</div>
					<div class="sel-actions">
						{#if selectedPreview.canDirectConfirm}
							<button
								type="button"
								class="btn-confirm-play"
								disabled={!canConfirmSelected}
								onclick={() => actions.onConfirmSelectedCard()}
							>
								{selectedPreview.confirmLabel}
							</button>
						{/if}
						<button
							type="button"
							class="btn-inspect-full"
							onclick={() => actions.onInspectCard(pendingHandCard!)}
						>
							🔍 카드 상세
						</button>
						<button
							type="button"
							class="btn-cancel-sel"
							onclick={() => actions.onCancelSelection()}
						>
							✕ 취소
						</button>
					</div>
				</div>
			{/if}

			<div class="fan-row">
				{#each view.me.hand as hcard (hcard.id)}
					<div class="fan-item" class:selected={pendingHandCard?.id === hcard.id}>
						<div class="fan-card-holder">
							<HoloCard
								card={hcard}
								lod="board"
								onlongpress={(c) => actions.onInspectCard(c)}
								onclick={() =>
									view.isMyTurn ? actions.onPlayHandCard(hcard) : actions.onInspectCard(hcard)}
							/>
							<button
								type="button"
								class="btn-card-inspect"
								title="{hcard.name} 효과 상세보기 (길게 누르기·우클릭 가능)"
								aria-label="{hcard.name} 상세보기"
								onclick={(e) => {
									e.stopPropagation();
									actions.onInspectCard(hcard);
								}}
							>
								🔍
							</button>
						</div>
						<span class="action-tag">{getHandActionHint(hcard)}</span>
					</div>
				{/each}
			</div>
		</div>
	</section>

	<!-- Right Column: Tactical Attack & Turn Command Dock -->
	<aside class="pc-right-dock">
		<div class="player-card me">
			<div class="avatar">{view.me.avatarEmoji}</div>
			<div>
				<strong>{view.me.name}</strong>
				<span>{view.me.rankLabel}</span>
			</div>
			{#if view.me.lastEmote}
				<div class="emote-bubble mine">{view.me.lastEmote}</div>
			{/if}
		</div>

		<div class="quota-strip">
			<span class:used={match.energyAttachedThisTurn}>⚡ 에너지 {match.energyAttachedThisTurn ? '1/1' : '0/1'}</span>
			<span class:used={match.supporterUsedThisTurn}>✨ 서포트 {match.supporterUsedThisTurn ? '1/1' : '0/1'}</span>
			<span class:used={match.retreatedThisTurn}>🔄 후퇴 {match.retreatedThisTurn ? '1/1' : '0/1'}</span>
		</div>
		<div class="bench-rule-badge">
			🟢 기본 포켓몬 벤치 소환: <strong>한 턴 무제한</strong> (현재 벤치 {view.me.bench.length}/5)
		</div>

		<div class="cmd-panel">
			<span class="sec-label">
				배틀 포켓몬 기술 선언 (선언 시 턴 종료)
				{#if view.opp.active && (view.opp.active.card.weaknesses?.length ?? 0) > 0}
					· 상대 약점: {view.opp.active.card.weaknesses?.map((w) => `${getEnergyMeta(w.type).icon}${getEnergyMeta(w.type).label}`).join(' / ')} (+20)
				{/if}
			</span>
			{#if view.me.active?.card.attacks?.length}
				{#each view.me.active.card.attacks as atk, idx (atk.name)}
					{@const playable =
						view.isMyTurn &&
						!view.isFirstTurnRestricted &&
						canPayAttackCost(view.me.active.attachedEnergies, atk.cost)}
					{@const preview =
						view.opp.active
							? computeAttackDamage(view.me.active, view.opp.active, atk.damage, view.me, atk.text, atk.cost.length, match.stadiumTheme)
							: { total: Number.parseInt(atk.damage, 10) || 0, hitWeakness: false }}
					<button
						type="button"
						class="atk-btn"
						disabled={!playable}
						onclick={() => actions.onAttack(idx)}
					>
						<div class="atk-top">
							<span class="costs">
								{#each atk.cost as c, ci (`${c}-${ci}`)}
									{getEnergyMeta(c).icon}
								{/each}
							</span>
							<strong>{atk.name}</strong>
							<span class="dmg" class:weak={preview.hitWeakness}>
								{preview.total || atk.damage}
								{#if preview.hitWeakness}<small>약점+20</small>{/if}
							</span>
						</div>
						{#if atk.text}
							<p>{atk.text}</p>
						{/if}
					</button>
				{/each}
			{:else}
				<p class="muted">사용 가능한 기술이 없습니다.</p>
			{/if}
		</div>

		<div class="sub-cmds">
			<button
				type="button"
				class="btn-retreat"
				disabled={!view.isMyTurn || match.retreatedThisTurn || view.me.bench.length === 0}
				onclick={onToggleRetreat}
			>
				{retreatMode
					? '✕ 후퇴 취소 (벤치 클릭 대기중)'
					: `🔄 벤치와 후퇴 (비용 ${view.me.active?.card.convertedRetreatCost ?? 1})`}
			</button>
			<button
				type="button"
				class="btn-end-turn"
				disabled={!view.isMyTurn}
				onclick={actions.onEndTurn}
			>
				⏭️ 공격 없이 차례 마치기
			</button>
		</div>
	</aside>
</div>

{#if attackPickerOpen && view.isMyTurn && !attackVfx && view.me.active && view.opp.active}
	<AttackPicker
		attackerName={view.me.active.card.name}
		targetName={view.opp.active.card.name}
		options={buildClassicAttackOptions(match, view)}
		onpick={(idx) => {
			attackPickerOpen = false;
			actions.onAttack(idx);
		}}
		onclose={() => (attackPickerOpen = false)}
	/>
{/if}

<style>
	.pc-arena {
		display: grid;
		grid-template-columns: 255px 1fr 295px;
		gap: 1rem;
		align-items: start;
	}
	.pc-left-rail,
	.pc-right-dock {
		background: rgba(15, 23, 42, 0.82);
		border: 1px solid rgba(148, 163, 184, 0.2);
		border-radius: 18px;
		padding: 0.95rem;
		display: flex;
		flex-direction: column;
		gap: 0.85rem;
	}
	.room-box {
		background: rgba(30, 41, 59, 0.72);
		padding: 0.7rem;
		border-radius: 12px;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}
	.room-tag {
		font-size: 0.72rem;
		color: #38bdf8;
		font-weight: 800;
	}
	.rule-chip {
		margin: 0.2rem 0 0;
		font-size: 0.72rem;
		color: #fde047;
	}
	.player-card {
		position: relative;
		display: flex;
		align-items: center;
		gap: 0.65rem;
		padding: 0.65rem;
		border-radius: 12px;
		background: rgba(30, 41, 59, 0.6);
	}
	.player-card .avatar {
		font-size: 1.5rem;
	}
	.player-card strong {
		display: block;
		font-size: 0.86rem;
	}
	.player-card span {
		font-size: 0.72rem;
		color: #94a3b8;
	}
	.emote-bubble {
		position: absolute;
		top: -10px;
		right: 8px;
		background: #facc15;
		color: #0f172a;
		font-size: 0.7rem;
		font-weight: 800;
		padding: 0.18rem 0.5rem;
		border-radius: 999px;
	}
	.sec-label {
		font-size: 0.73rem;
		font-weight: 800;
		color: #94a3b8;
		display: block;
		margin-bottom: 0.35rem;
	}
	.emote-grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.35rem;
	}
	.emote-grid button {
		padding: 0.38rem;
		border-radius: 8px;
		border: 1px solid rgba(148, 163, 184, 0.22);
		background: rgba(15, 23, 42, 0.8);
		color: #e2e8f0;
		font-size: 0.74rem;
		cursor: pointer;
	}
	.log-list {
		max-height: 290px;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		font-size: 0.74rem;
	}
	.log-item {
		padding: 0.35rem 0.45rem;
		border-radius: 8px;
		background: rgba(2, 6, 23, 0.55);
		color: #cbd5e1;
	}
	.log-item.kind-attack {
		border-left: 3px solid #f97316;
	}
	.log-item.kind-ko {
		border-left: 3px solid #ef4444;
		color: #fecaca;
	}
	.log-item.kind-trainer {
		border-left: 3px solid #38bdf8;
	}
	.t-badge {
		font-weight: 800;
		color: #64748b;
		margin-right: 0.3rem;
	}
	.pc-playmat {
		position: relative;
		overflow: hidden;
		background: #070d1d;
		border: 1px solid rgba(148, 163, 184, 0.34);
		box-shadow: 0 22px 54px rgba(0, 0, 0, 0.52), inset 0 0 42px rgba(56, 189, 248, 0.08);
		border-radius: 22px;
		padding: 1rem;
		display: flex;
		flex-direction: column;
		gap: 0.9rem;
	}
	.mat-half,
	.active-duel-zone,
	.pc-hand-tray {
		position: relative;
		z-index: 2;
	}
	.mat-half {
		display: grid;
		grid-template-columns: 92px 1fr 92px;
		gap: 0.75rem;
		align-items: center;
	}
	.zone-title {
		font-size: 0.68rem;
		color: #94a3b8;
		display: block;
		margin-bottom: 0.3rem;
	}
	.prize-grid {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 0.25rem;
	}
	.prize-card {
		height: 28px;
		border-radius: 4px;
		background: linear-gradient(135deg, #1d4ed8, #7c3aed);
		border: 1px solid rgba(255, 255, 255, 0.35);
	}
	.prize-card.mine {
		background: linear-gradient(135deg, #ea580c, #eab308);
	}
	.prize-card.taken {
		opacity: 0.16;
		background: #1e293b;
	}
	.bench-row {
		display: grid;
		grid-template-columns: repeat(5, 1fr);
		gap: 0.45rem;
	}
	.bench-slot {
		min-height: 98px;
		border-radius: 10px;
		border: 1px dashed rgba(148, 163, 184, 0.25);
		background: rgba(2, 6, 23, 0.4);
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0.25rem;
	}
	.bench-slot.selectable {
		border-color: #fde047;
		box-shadow: 0 0 12px rgba(250, 204, 21, 0.3);
	}
	.mini-mon {
		background: none;
		border: none;
		color: #f8fafc;
		cursor: pointer;
		width: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.2rem;
	}
	.mini-card-art {
		width: 56px;
		border-radius: 5px;
		overflow: hidden;
	}
	.mini-hp {
		width: 90%;
		height: 4px;
		background: #1e293b;
		border-radius: 99px;
		overflow: hidden;
	}
	.mini-hp div {
		height: 100%;
	}
	.mini-name {
		font-size: 0.66rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		max-width: 100%;
	}
	.empty-label {
		font-size: 0.68rem;
		color: #475569;
	}
	.empty-summon-btn {
		width: 100%;
		height: 100%;
		min-height: 82px;
		border: none;
		border-radius: 8px;
		background: rgba(34, 197, 94, 0.16);
		color: #bbf7d0;
		font-size: 0.68rem;
		line-height: 1.3;
		cursor: pointer;
		transition: background 0.15s ease;
	}
	.empty-summon-btn:hover {
		background: rgba(34, 197, 94, 0.3);
	}
	.deck-col {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
	}
	.pile {
		background: rgba(2, 6, 23, 0.65);
		border: 1px solid rgba(148, 163, 184, 0.2);
		border-radius: 8px;
		padding: 0.3rem 0.5rem;
		font-size: 0.72rem;
		display: flex;
		justify-content: space-between;
	}
	.active-duel-zone {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		gap: 0.9rem;
		padding: 0.65rem;
		border-radius: 16px;
		background: rgba(2, 6, 23, 0.5);
	}
	.fighter-pod {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		justify-content: center;
	}
	.card-wrap {
		position: relative;
		width: 132px;
		flex-shrink: 0;
		overflow: visible;
	}
	.classic-card-tilt {
		transition: transform 0.28s cubic-bezier(0.2, 0.85, 0.3, 1);
	}
	.card-wrap.holo-projected {
		padding-top: 14px;
	}
	.card-wrap.holo-projected .classic-card-tilt {
		transform: perspective(540px) rotateX(18deg) scale(0.95);
		transform-origin: center 78%;
	}
	.fighter-hud {
		min-width: 135px;
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}
	.hp-row {
		display: flex;
		justify-content: space-between;
		font-size: 0.78rem;
		gap: 0.4rem;
	}
	.hp-track {
		height: 8px;
		background: #1e293b;
		border-radius: 999px;
		overflow: hidden;
	}
	.hp-fill {
		height: 100%;
		transition: width 0.25s ease;
	}
	.energy-orbs {
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem;
		font-size: 0.85rem;
	}
	.no-en {
		font-size: 0.7rem;
		color: #64748b;
	}
	.btn-apply-here {
		padding: 0.35rem 0.55rem;
		border-radius: 8px;
		border: none;
		background: #eab308;
		color: #0f172a;
		font-size: 0.72rem;
		font-weight: 800;
		cursor: pointer;
	}
	.vs-center-badge {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.35rem;
		max-width: 140px;
		text-align: center;
	}
	.vs-pill {
		font-weight: 900;
		font-size: 0.9rem;
		padding: 0.3rem 0.65rem;
		border-radius: 999px;
		background: linear-gradient(135deg, #ef4444, #6366f1);
	}
	.hit-toast {
		font-size: 0.7rem;
		color: #fde047;
		font-weight: 700;
	}
	.pc-hand-tray {
		border-top: 1px solid rgba(148, 163, 184, 0.18);
		padding-top: 0.75rem;
	}
	.tray-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		font-size: 0.78rem;
		margin-bottom: 0.55rem;
	}
	.pending-tip {
		color: #fde047;
		font-weight: 700;
	}
	.selected-card-bar {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
		padding: 0.55rem 0.75rem;
		margin-bottom: 0.5rem;
		border-radius: 12px;
		border: 1px solid rgba(250, 204, 21, 0.55);
		background: linear-gradient(135deg, rgba(15, 23, 42, 0.94), rgba(30, 41, 59, 0.92));
		box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45);
	}
	.sel-info {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		min-width: 0;
	}
	.sel-title-row {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		font-size: 0.82rem;
	}
	.sel-badge {
		font-size: 0.68rem;
		font-weight: 800;
		padding: 0.12rem 0.45rem;
		border-radius: 999px;
		background: rgba(59, 130, 246, 0.25);
		color: #93c5fd;
		border: 1px solid rgba(96, 165, 250, 0.4);
	}
	.sel-summary {
		margin: 0;
		font-size: 0.74rem;
		color: #e2e8f0;
		line-height: 1.35;
	}
	.sel-actions {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		flex-shrink: 0;
	}
	.btn-confirm-play {
		padding: 0.42rem 0.75rem;
		border-radius: 9px;
		border: none;
		background: linear-gradient(135deg, #facc15, #f97316);
		color: #0f172a;
		font-size: 0.74rem;
		font-weight: 900;
		cursor: pointer;
	}
	.btn-confirm-play:disabled {
		opacity: 0.42;
		cursor: not-allowed;
	}
	.btn-inspect-full,
	.btn-cancel-sel {
		padding: 0.4rem 0.55rem;
		border-radius: 8px;
		border: 1px solid rgba(148, 163, 184, 0.35);
		background: rgba(30, 41, 59, 0.85);
		color: #f8fafc;
		font-size: 0.72rem;
		font-weight: 700;
		cursor: pointer;
	}
	.fan-row {
		display: flex;
		gap: 0.55rem;
		overflow-x: auto;
		padding: 0.5rem 0.2rem 0.2rem;
	}
	.fan-item {
		width: 96px;
		flex-shrink: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.28rem;
		transition: transform 0.18s ease;
	}
	.fan-item:hover,
	.fan-item.selected {
		transform: translateY(-10px);
	}
	.fan-item.selected .fan-card-holder {
		outline: 2px solid #facc15;
		border-radius: 9px;
		box-shadow: 0 0 16px rgba(250, 204, 21, 0.45);
	}
	.fan-card-holder {
		position: relative;
		width: 100%;
	}
	.btn-card-inspect {
		position: absolute;
		top: 4px;
		right: 4px;
		z-index: 6;
		width: 24px;
		height: 24px;
		padding: 0;
		border-radius: 999px;
		border: 1px solid rgba(255, 255, 255, 0.45);
		background: rgba(15, 23, 42, 0.82);
		color: #f8fafc;
		font-size: 0.68rem;
		line-height: 1;
		display: grid;
		place-items: center;
		cursor: pointer;
		backdrop-filter: blur(4px);
		transition: transform 0.15s ease, background 0.15s ease;
	}
	.btn-card-inspect:hover {
		transform: scale(1.14);
		background: rgba(37, 99, 235, 0.92);
	}
	.action-tag {
		font-size: 0.66rem;
		color: #93c5fd;
		font-weight: 700;
	}
	.quota-strip {
		display: flex;
		justify-content: space-between;
		font-size: 0.72rem;
		background: rgba(2, 6, 23, 0.55);
		padding: 0.45rem 0.6rem;
		border-radius: 10px;
	}
	.quota-strip span.used {
		color: #64748b;
		text-decoration: line-through;
	}
	.bench-rule-badge {
		font-size: 0.69rem;
		color: #bbf7d0;
		background: rgba(20, 83, 45, 0.38);
		border: 1px solid rgba(74, 222, 128, 0.32);
		border-radius: 9px;
		padding: 0.34rem 0.55rem;
		text-align: center;
	}
	.atk-btn {
		width: 100%;
		text-align: left;
		padding: 0.7rem;
		margin-bottom: 0.5rem;
		border-radius: 12px;
		border: 1px solid rgba(249, 115, 22, 0.45);
		background: linear-gradient(135deg, rgba(154, 52, 18, 0.45), rgba(30, 41, 59, 0.85));
		color: white;
		cursor: pointer;
	}
	.atk-btn:disabled {
		opacity: 0.42;
		cursor: not-allowed;
		border-color: rgba(148, 163, 184, 0.2);
	}
	.atk-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.4rem;
	}
	.dmg {
		font-weight: 900;
		color: #fde047;
	}
	.dmg.weak small {
		display: block;
		font-size: 0.62rem;
		color: #fb7185;
	}
	.atk-btn p {
		margin: 0.3rem 0 0;
		font-size: 0.7rem;
		color: #cbd5e1;
	}
	.sub-cmds {
		display: flex;
		flex-direction: column;
		gap: 0.45rem;
	}
	.btn-retreat,
	.btn-end-turn {
		padding: 0.68rem;
		border-radius: 11px;
		border: none;
		font-weight: 800;
		font-size: 0.82rem;
		cursor: pointer;
	}
	.btn-retreat {
		background: rgba(51, 65, 85, 0.85);
		color: #e2e8f0;
	}
	.btn-end-turn {
		background: linear-gradient(135deg, #2563eb, #7c3aed);
		color: white;
	}
	.btn-retreat:disabled,
	.btn-end-turn:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}
</style>
