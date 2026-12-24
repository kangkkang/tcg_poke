<script lang="ts">
	import './battle-motions.css';
	import HoloCard from '../HoloCard.svelte';
	import PokemonCardArtwork from '../PokemonCardArtwork.svelte';
	import BattleStadiumBackdrop from './BattleStadiumBackdrop.svelte';
	import BattleVfxStage from './BattleVfxStage.svelte';
	import MonsterHoloProjection from './MonsterHoloProjection.svelte';
	import {
		canPayAttackCost,
		computeAttackDamage,
		type BattleMatchState
	} from '#lib/domain/battle-engine';
	import type { TcgCard } from '#lib/domain/types';
	import {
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
		framedPreview?: boolean;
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
		framedPreview = false,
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

	type SheetKind = 'none' | 'attacks' | 'hand' | 'retreat' | 'logs';
	let openSheet = $state<SheetKind>('none');

	function toggleSheet(target: SheetKind) {
		openSheet = openSheet === target ? 'none' : target;
	}
</script>

<div
	class="mobile-shell"
	class:phone-bezel={framedPreview}
	class:arena-impact-shake={attackVfx?.phase === 'impact'}
>
	<BattleStadiumBackdrop
		themeId={stadiumTheme}
		myElement={view.me.active?.card.types[0]}
		oppElement={view.opp.active?.card.types[0]}
		compact={true}
	/>
	<BattleVfxStage
		{cardVfx}
		{attackVfx}
		viewingPlayerId={view.me.id}
	/>
	{#if framedPreview}
		<div class="phone-notch">
			<span>📱 모바일 원핸드 세로형 UX (390px 폰 뷰)</span>
		</div>
	{/if}

	<!-- 1. Compact Top Opponent HUD Strip -->
	<header class="m-top-hud">
		<div class="opp-id">
			<span class="emo">{view.opp.avatarEmoji}</span>
			<div>
				<strong>{view.opp.name}</strong>
				<div class="prize-dots" title="상대 남은 프라이즈 {view.opp.prizes.length}/{match.initialPrizes}">
					{#each Array(match.initialPrizes) as _, i (i)}
						<span class="dot" class:on={i < view.opp.prizes.length}></span>
					{/each}
				</div>
			</div>
		</div>
		<div class="hud-counters">
			<span>🃏{view.opp.hand.length}</span>
			<span>📚{view.opp.deck.length}</span>
			<button type="button" class="btn-mini-log" onclick={() => toggleSheet('logs')}>
				📜 T{match.turnNumber}
			</button>
		</div>
	</header>

	<!-- 2. Opponent Compact Bench Chip Ribbon -->
	<div class="m-opp-bench">
		{#each Array(5) as _, idx (idx)}
			{@const b = view.opp.bench[idx]}
			{#if b}
				<button type="button" class="m-chip" onclick={() => actions.onInspectCard(b.card)}>
					<div class="m-chip-art">
						<PokemonCardArtwork card={b.card} />
					</div>
					<div>
						<strong>{b.card.name}</strong>
						<span>{getRemainingHp(b)}HP</span>
					</div>
				</button>
			{:else}
				<div class="m-chip empty">빈칸</div>
			{/if}
		{/each}
	</div>

	<!-- 3. Portrait Vertical Duel Stage -->
	<div class="m-duel-stage">
		<!-- Opponent Active -->
		<div class="m-fighter opp">
			{#if view.opp.active}
				{@const oppAttacker = attackVfx?.attackerInstanceId === view.opp.active.instanceId}
				{@const oppVictim =
					attackVfx?.phase === 'impact' && attackVfx?.defenderInstanceId === view.opp.active.instanceId}
				<div
					class="m-card-box {oppAttacker && atkMotionSpec ? `atk-actor motion-${atkMotionSpec.motionType}` : ''}"
					class:def-victim-impact={oppVictim}
					class:holo-projected={holoProjection}
					class:mon-aura-highlight={cardVfx?.targetInstanceId === view.opp.active.instanceId}
					style="--atk-dir: 1; --hit-glow:{atkMotionSpec?.glow ?? '#ef4444'}; --buff-color:{cardBuffSpec?.primary ?? '#facc15'};"
				>
					<div class="m-card-tilt">
						<HoloCard
							card={view.opp.active.card}
							lod="board"
							onlongpress={(c) => actions.onInspectCard(c)}
							onclick={() => actions.onInspectCard(view.opp.active!.card)}
						/>
					</div>
					{#if holoProjection}
						<MonsterHoloProjection card={view.opp.active.card} compact={true} isOpponent={true} scale="duel" />
					{/if}
				</div>
				<div class="m-stat">
					<div class="m-name-row">
						<strong>{view.opp.active.card.name}</strong>
						<span>{getRemainingHp(view.opp.active)} HP</span>
					</div>
					<div class="m-hp-bar">
						<div
							style="width:{getHpPercent(view.opp.active)}%;background:{getHpBarColor(getHpPercent(view.opp.active))}"
						></div>
					</div>
					<div class="m-en">
						{#each view.opp.active.attachedEnergies as en, i (`${en}-${i}`)}
							<span>{getEnergyMeta(en).icon}</span>
						{/each}
					</div>
				</div>
			{/if}
		</div>

		<!-- Turn / Hit Divider -->
		<div class="m-center-banner">
			<span class="turn-pill" class:mine={view.isMyTurn}>
				{view.isMyTurn ? '⚡ 내 차례' : '⏳ 상대 차례'}
			</span>
			{#if match.lastHitBanner}
				<span class="hit-text">{match.lastHitBanner}</span>
			{:else if view.isFirstTurnRestricted}
				<span class="hit-text">선공 1턴: 에너지·벤치만 가능</span>
			{/if}
		</div>

		<!-- My Active -->
		<div class="m-fighter me">
			{#if view.me.active}
				{@const meAttacker = attackVfx?.attackerInstanceId === view.me.active.instanceId}
				{@const meVictim =
					attackVfx?.phase === 'impact' && attackVfx?.defenderInstanceId === view.me.active.instanceId}
				<div
					class="m-card-box mine {meAttacker && atkMotionSpec ? `atk-actor motion-${atkMotionSpec.motionType}` : ''}"
					class:def-victim-impact={meVictim}
					class:holo-projected={holoProjection}
					class:mon-aura-highlight={cardVfx?.targetInstanceId === view.me.active.instanceId}
					style="--atk-dir: -1; --hit-glow:{atkMotionSpec?.glow ?? '#ef4444'}; --buff-color:{cardBuffSpec?.primary ?? '#facc15'};"
				>
					<div class="m-card-tilt">
						<HoloCard
							card={view.me.active.card}
							lod="hand"
							onlongpress={(c) => actions.onInspectCard(c)}
							onclick={() => {
								if (isTargetCardSelected) actions.onSelectFieldTarget(view.me.active!);
								else toggleSheet('attacks');
							}}
						/>
					</div>
					{#if holoProjection}
						<MonsterHoloProjection card={view.me.active.card} compact={true} isOpponent={false} scale="duel" />
					{/if}
				</div>
				<div class="m-stat">
					<div class="m-name-row">
						<strong>{view.me.active.card.name}</strong>
						<span>{getRemainingHp(view.me.active)}/{view.me.active.card.hp ?? 100}</span>
					</div>
					<div class="m-hp-bar">
						<div
							style="width:{getHpPercent(view.me.active)}%;background:{getHpBarColor(getHpPercent(view.me.active))}"
						></div>
					</div>
					<div class="m-en">
						{#each view.me.active.attachedEnergies as en, i (`${en}-${i}`)}
							<span>{getEnergyMeta(en).icon}</span>
						{/each}
					</div>
					{#if isTargetCardSelected && pendingHandCard}
						<button
							type="button"
							class="m-apply-btn"
							onclick={() => actions.onSelectFieldTarget(view.me.active!)}
						>
							여기에 '{pendingHandCard.name}' 적용
						</button>
					{:else if view.isMyTurn}
						<button type="button" class="m-quick-atk" onclick={() => toggleSheet('attacks')}>
							⚔️ 터치하여 기술 선택
						</button>
					{/if}
				</div>
			{/if}
		</div>
	</div>

	{#if pendingHandCard && selectedPreview}
		<div class="m-selected-bar">
			<div class="m-sel-head">
				<strong>{pendingHandCard.name}</strong>
				<span>{selectedPreview.badge}</span>
			</div>
			<p>{selectedPreview.summary}</p>
			<div class="m-sel-btns">
				{#if selectedPreview.canDirectConfirm}
					<button
						type="button"
						class="m-btn-confirm"
						disabled={!canConfirmSelected}
						onclick={() => actions.onConfirmSelectedCard()}
					>
						{selectedPreview.confirmLabel}
					</button>
				{/if}
				<button type="button" class="m-btn-sub" onclick={() => actions.onCancelSelection()}>
					✕ 취소
				</button>
			</div>
		</div>
	{/if}

	<!-- 4. My Thumb-Reachable 5-Slot Bench Dock & Prize Dots -->
	<div class="m-my-bench-wrap">
		<div class="m-my-meta">
			<div class="prize-dots">
				<small>내 프라이즈 ({view.me.prizes.length}/{match.initialPrizes})</small>
				{#each Array(match.initialPrizes) as _, i (i)}
					<span class="dot mine" class:on={i < view.me.prizes.length}></span>
				{/each}
			</div>
			<small>🟢 기본소환 무제한 · 덱 {view.me.deck.length}</small>
		</div>
		<div class="m-bench-dock">
			{#each Array(5) as _, idx (idx)}
				{@const b = view.me.bench[idx]}
				{@const canSummonEmpty = !b && isBasicSelected && view.isMyTurn}
				<button
					type="button"
					class="m-bench-slot"
					class:highlight={Boolean((b && isTargetCardSelected) || canSummonEmpty)}
					disabled={!b && !canSummonEmpty}
					onclick={() => {
						if (canSummonEmpty) {
							actions.onConfirmSelectedCard();
							return;
						}
						if (!b) return;
						if (isTargetCardSelected) actions.onSelectFieldTarget(b);
						else actions.onInspectCard(b.card);
					}}
				>
					{#if b}
						<div class="m-slot-art">
							<PokemonCardArtwork card={b.card} />
						</div>
						<span>{getRemainingHp(b)}</span>
					{:else if canSummonEmpty}
						<small class="summon-plus">+소환</small>
					{:else}
						<small>+</small>
					{/if}
				</button>
			{/each}
		</div>
	</div>

	<!-- 5. Slide-Up Glass Bottom Sheet Drawer (Mobile Exclusive UX) -->
	{#if openSheet !== 'none'}
		<div class="m-bottom-sheet">
			<div class="sheet-header">
				<strong>
					{#if openSheet === 'hand'}🃏 내 손패 ({view.me.hand.length}장 · 길게 눌러 상세보기)
					{:else if openSheet === 'attacks'}⚔️ 배틀 기술 발동
					{:else if openSheet === 'retreat'}🔄 교체할 벤치 포켓몬 선택
					{:else}📜 배틀 진행 로그{/if}
				</strong>
				<button type="button" onclick={() => (openSheet = 'none')}>닫기 ✕</button>
			</div>

			{#if openSheet === 'hand'}
				<div class="m-hand-carousel">
					{#each view.me.hand as hc (hc.id)}
						{@const hcInfo = describeCardPreview(hc)}
						<div class="m-hand-card">
							<div class="m-thumb-inspect">
								<HoloCard
									card={hc}
									lod="board"
									onclick={() => {
										if (view.isMyTurn) {
											actions.onPlayHandCard(hc);
											openSheet = 'none';
										}
									}}
									onlongpress={(c) => actions.onInspectCard(c)}
								/>
							</div>
							<strong>{hc.name}</strong>
							<span class="m-card-desc">{hcInfo.summary}</span>
							<button
								type="button"
								class="m-play-select-btn"
								disabled={!view.isMyTurn}
								onclick={() => {
									actions.onPlayHandCard(hc);
									openSheet = 'none';
								}}
							>
								{getHandActionHint(hc)}
							</button>
						</div>
					{/each}
				</div>
			{:else if openSheet === 'attacks'}
				<div class="m-sheet-list">
					{#each view.me.active?.card.attacks ?? [] as atk, idx (atk.name)}
						{@const ok =
							view.isMyTurn &&
							!view.isFirstTurnRestricted &&
							canPayAttackCost(view.me.active?.attachedEnergies ?? [], atk.cost)}
						{@const preview =
							view.me.active && view.opp.active
								? computeAttackDamage(view.me.active, view.opp.active, atk.damage, view.me, atk.text, atk.cost.length, match.stadiumTheme)
								: { total: Number.parseInt(atk.damage, 10) || 0, hitWeakness: false }}
						<button
							type="button"
							class="m-atk-row"
							disabled={!ok}
							onclick={() => {
								actions.onAttack(idx);
								openSheet = 'none';
							}}
						>
							<span>
								{#each atk.cost as c, ci (`${c}-${ci}`)}{getEnergyMeta(c).icon}{/each}
								<strong>{atk.name}</strong>
							</span>
							<span class="m-dmg">{preview.total || atk.damage}{preview.hitWeakness ? ' (+20)' : ''}</span>
						</button>
					{/each}
				</div>
			{:else if openSheet === 'retreat'}
				<div class="m-sheet-list">
					{#each view.me.bench as bm (bm.instanceId)}
						<button
							type="button"
							class="m-atk-row"
							onclick={() => {
								actions.onRetreatTo(bm.instanceId);
								openSheet = 'none';
							}}
						>
							<span>🔄 {bm.card.name} 출전</span>
							<span>HP {getRemainingHp(bm)}</span>
						</button>
					{/each}
				</div>
			{:else if openSheet === 'logs'}
				<div class="m-log-scroll">
					{#each match.logs.slice(0, 12) as l (l.id)}
						<p>[T{l.turn}] {l.text}</p>
					{/each}
				</div>
			{/if}
		</div>
	{/if}

	<!-- 6. Bottom Thumb Navigation Action Bar -->
	<nav class="m-thumb-bar" aria-label="모바일 배틀 조작 바">
		<button
			type="button"
			class:active={openSheet === 'attacks'}
			onclick={() => toggleSheet('attacks')}
		>
			⚔️ 기술
		</button>
		<button
			type="button"
			class:active={openSheet === 'hand'}
			onclick={() => toggleSheet('hand')}
		>
			🃏 손패 ({view.me.hand.length})
		</button>
		<button
			type="button"
			class:active={openSheet === 'retreat'}
			disabled={!view.isMyTurn || match.retreatedThisTurn || view.me.bench.length === 0}
			onclick={() => toggleSheet('retreat')}
		>
			🔄 후퇴
		</button>
		<button
			type="button"
			class="end-btn"
			disabled={!view.isMyTurn}
			onclick={() => {
				openSheet = 'none';
				actions.onEndTurn();
			}}
		>
			⏭️ 턴종료
		</button>
	</nav>
</div>

<style>
	.mobile-shell {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
		background: linear-gradient(180deg, #090f1f 0%, #0f172a 55%, #172554 100%);
		border-radius: 22px;
		padding: 0.65rem;
		border: 1px solid rgba(148, 163, 184, 0.25);
		overflow: hidden;
	}
	.mobile-shell.phone-bezel {
		max-width: 400px;
		margin: 0 auto;
		border: 6px solid #1e293b;
		border-radius: 36px;
		box-shadow: 0 28px 65px rgba(0, 0, 0, 0.72);
	}
	.phone-notch,
	.m-top-hud,
	.m-opp-bench,
	.m-duel-stage,
	.m-my-bench-wrap,
	.m-thumb-bar {
		position: relative;
		z-index: 2;
	}
	.m-bottom-sheet {
		z-index: 30;
	}
	.phone-notch {
		text-align: center;
		font-size: 0.68rem;
		font-weight: 800;
		color: #93c5fd;
		padding-bottom: 0.2rem;
	}
	.m-top-hud {
		display: flex;
		justify-content: space-between;
		align-items: center;
		background: rgba(2, 6, 23, 0.72);
		padding: 0.45rem 0.65rem;
		border-radius: 12px;
	}
	.opp-id {
		display: flex;
		align-items: center;
		gap: 0.45rem;
	}
	.opp-id strong {
		font-size: 0.78rem;
		display: block;
	}
	.prize-dots {
		display: flex;
		align-items: center;
		gap: 0.22rem;
	}
	.prize-dots small {
		font-size: 0.68rem;
		color: #94a3b8;
		margin-right: 0.25rem;
	}
	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: #334155;
	}
	.dot.on {
		background: #60a5fa;
		box-shadow: 0 0 6px #60a5fa;
	}
	.dot.mine.on {
		background: #facc15;
		box-shadow: 0 0 6px #facc15;
	}
	.hud-counters {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		font-size: 0.74rem;
	}
	.btn-mini-log {
		padding: 0.25rem 0.5rem;
		border-radius: 8px;
		border: 1px solid rgba(148, 163, 184, 0.3);
		background: #1e293b;
		color: #fde047;
		font-size: 0.7rem;
		font-weight: 800;
		cursor: pointer;
	}
	.m-opp-bench {
		display: grid;
		grid-template-columns: repeat(5, 1fr);
		gap: 0.3rem;
	}
	.m-chip {
		background: rgba(15, 23, 42, 0.8);
		border: 1px solid rgba(148, 163, 184, 0.2);
		border-radius: 8px;
		padding: 0.2rem;
		color: #f8fafc;
		display: flex;
		flex-direction: column;
		align-items: center;
		font-size: 0.62rem;
		cursor: pointer;
	}
	.m-chip-art {
		width: 34px;
		flex-shrink: 0;
		border-radius: 3px;
		overflow: hidden;
	}
	.m-chip strong {
		max-width: 52px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		display: block;
	}
	.m-chip.empty {
		justify-content: center;
		color: #475569;
		min-height: 48px;
	}
	.m-duel-stage {
		display: flex;
		flex-direction: column;
		gap: 0.45rem;
		padding: 0.45rem;
		background: rgba(2, 6, 23, 0.45);
		border-radius: 16px;
	}
	.m-fighter {
		display: flex;
		align-items: center;
		gap: 0.65rem;
		justify-content: center;
	}
	.m-card-box {
		position: relative;
		width: 96px;
		flex-shrink: 0;
		overflow: visible;
	}
	.m-card-box.mine {
		width: 112px;
	}
	.m-card-tilt {
		transition: transform 0.28s cubic-bezier(0.2, 0.85, 0.3, 1);
	}
	.m-card-box.holo-projected {
		padding-top: 8px;
	}
	.m-card-box.holo-projected .m-card-tilt {
		transform: perspective(500px) rotateX(17deg) scale(0.96);
		transform-origin: center 78%;
	}
	.m-stat {
		flex: 1;
		max-width: 195px;
		display: flex;
		flex-direction: column;
		gap: 0.28rem;
	}
	.m-name-row {
		display: flex;
		justify-content: space-between;
		font-size: 0.78rem;
	}
	.m-hp-bar {
		height: 7px;
		background: #1e293b;
		border-radius: 99px;
		overflow: hidden;
	}
	.m-hp-bar div {
		height: 100%;
	}
	.m-en {
		font-size: 0.8rem;
		display: flex;
		gap: 0.18rem;
	}
	.m-quick-atk,
	.m-apply-btn {
		padding: 0.38rem 0.55rem;
		border-radius: 8px;
		border: none;
		font-size: 0.72rem;
		font-weight: 800;
		cursor: pointer;
	}
	.m-quick-atk {
		background: linear-gradient(135deg, #ea580c, #ef4444);
		color: white;
	}
	.m-apply-btn {
		background: #facc15;
		color: #0f172a;
	}
	.m-center-banner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.4rem;
		padding: 0.25rem 0.55rem;
		border-radius: 999px;
		background: rgba(30, 41, 59, 0.75);
		font-size: 0.7rem;
	}
	.turn-pill {
		font-weight: 900;
		color: #94a3b8;
	}
	.turn-pill.mine {
		color: #fde047;
	}
	.hit-text {
		color: #93c5fd;
		font-weight: 700;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.m-my-bench-wrap {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
	}
	.m-my-meta {
		display: flex;
		justify-content: space-between;
		align-items: center;
		font-size: 0.68rem;
		color: #94a3b8;
	}
	.m-bench-dock {
		display: grid;
		grid-template-columns: repeat(5, 1fr);
		gap: 0.35rem;
	}
	.m-bench-slot {
		min-height: 62px;
		border-radius: 10px;
		border: 1px solid rgba(148, 163, 184, 0.25);
		background: rgba(15, 23, 42, 0.85);
		color: #f8fafc;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		padding: 0.2rem;
		font-size: 0.65rem;
		cursor: pointer;
	}
	.m-bench-slot.highlight {
		border-color: #facc15;
		box-shadow: 0 0 10px rgba(250, 204, 21, 0.4);
	}
	.m-slot-art {
		width: 40px;
		border-radius: 4px;
		overflow: hidden;
	}
	.m-bottom-sheet {
		background: rgba(15, 23, 42, 0.97);
		border: 1px solid rgba(96, 165, 250, 0.45);
		border-radius: 16px;
		padding: 0.7rem;
		box-shadow: 0 -12px 30px rgba(0, 0, 0, 0.65);
	}
	.sheet-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		font-size: 0.78rem;
		margin-bottom: 0.55rem;
	}
	.sheet-header button {
		background: none;
		border: none;
		color: #94a3b8;
		font-weight: 800;
		cursor: pointer;
	}
	.m-selected-bar {
		background: rgba(15, 23, 42, 0.95);
		border: 1px solid rgba(250, 204, 21, 0.55);
		border-radius: 12px;
		padding: 0.45rem 0.6rem;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}
	.m-sel-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		font-size: 0.74rem;
	}
	.m-sel-head span {
		font-size: 0.64rem;
		color: #93c5fd;
	}
	.m-selected-bar p {
		margin: 0;
		font-size: 0.68rem;
		color: #e2e8f0;
		line-height: 1.3;
	}
	.m-sel-btns {
		display: flex;
		gap: 0.35rem;
		margin-top: 0.15rem;
	}
	.m-btn-confirm {
		flex: 1;
		padding: 0.36rem 0.5rem;
		border-radius: 8px;
		border: none;
		background: linear-gradient(135deg, #facc15, #f97316);
		color: #0f172a;
		font-size: 0.7rem;
		font-weight: 900;
		cursor: pointer;
	}
	.m-btn-confirm:disabled {
		opacity: 0.4;
	}
	.m-btn-sub {
		padding: 0.34rem 0.5rem;
		border-radius: 8px;
		border: 1px solid rgba(148, 163, 184, 0.35);
		background: rgba(30, 41, 59, 0.85);
		color: #f8fafc;
		font-size: 0.68rem;
		font-weight: 700;
		cursor: pointer;
	}
	.summon-plus {
		color: #86efac;
		font-weight: 800;
	}
	.m-hand-carousel {
		display: flex;
		gap: 0.55rem;
		overflow-x: auto;
		padding-bottom: 0.25rem;
	}
	.m-hand-card {
		width: 118px;
		flex-shrink: 0;
		background: rgba(30, 41, 59, 0.85);
		border-radius: 10px;
		padding: 0.4rem;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.25rem;
		font-size: 0.68rem;
	}
	.m-thumb-inspect {
		position: relative;
		width: 78px;
		padding: 0;
		border: none;
		background: none;
		cursor: pointer;
	}
	.m-card-desc {
		font-size: 0.61rem;
		color: #cbd5e1;
		line-height: 1.25;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		text-align: center;
		min-height: 1.5rem;
	}
	.m-play-select-btn {
		width: 100%;
		padding: 0.32rem;
		border-radius: 6px;
		border: none;
		background: #2563eb;
		color: white;
		font-size: 0.65rem;
		font-weight: 800;
		cursor: pointer;
	}
	.m-sheet-list {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
	}
	.m-atk-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 0.65rem 0.75rem;
		border-radius: 10px;
		border: 1px solid rgba(249, 115, 22, 0.45);
		background: rgba(30, 41, 59, 0.9);
		color: white;
		font-size: 0.8rem;
		cursor: pointer;
	}
	.m-atk-row:disabled {
		opacity: 0.4;
	}
	.m-dmg {
		color: #fde047;
		font-weight: 900;
	}
	.m-log-scroll {
		max-height: 150px;
		overflow-y: auto;
		font-size: 0.72rem;
		color: #cbd5e1;
	}
	.m-log-scroll p {
		margin: 0.2rem 0;
	}
	.m-thumb-bar {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 0.35rem;
	}
	.m-thumb-bar button {
		padding: 0.62rem 0.3rem;
		border-radius: 11px;
		border: 1px solid rgba(148, 163, 184, 0.25);
		background: rgba(30, 41, 59, 0.9);
		color: #f8fafc;
		font-size: 0.75rem;
		font-weight: 800;
		cursor: pointer;
	}
	.m-thumb-bar button.active {
		background: #2563eb;
		border-color: transparent;
	}
	.m-thumb-bar button.end-btn {
		background: linear-gradient(135deg, #7c3aed, #db2777);
		border-color: transparent;
	}
	.m-thumb-bar button:disabled {
		opacity: 0.4;
	}
</style>
