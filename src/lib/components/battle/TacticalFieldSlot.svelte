<script lang="ts">
	import HoloCard from '../HoloCard.svelte';
	import { canActivateTrapNow, type TacticalMonsterSlot, type TacticalTrapSlot } from '#lib/domain/tactical-types';
	import MonsterHoloProjection from './MonsterHoloProjection.svelte';
	import { getEnergyMeta } from './battle-helpers';
	import { RANGED_LUNGE, getAttackFx } from './fx/fx-presets';
	import './battle-motions.css';

	let {
		kind,
		index,
		isOwner,
		compact = false,
		holoProjection = true,
		turnNumber,
		monster = null,
		heldDamage = 0,
		inChain = false,
		trap = null,
		selected = false,
		dropHint = false,
		choosable = false,
		aimed = null,
		readiness = null,
		boost = 0,
		isActor = false,
		attackTargetId = undefined,
		attackElement = 'Colorless',
		entering = false,
		atkMotionType = 'meteor-impact',
		atkDir = -1,
		isVictimImpact = false,
		isHighlighted = false,
		auraColor = '#fde047',
		onSlotClick,
		onFireTrap,
		onInspect
	}: {
		kind: 'front' | 'trap';
		index: number;
		isOwner: boolean;
		compact?: boolean;
		holoProjection?: boolean;
		turnNumber: number;
		monster?: TacticalMonsterSlot | null;
		/** 이펙트가 나올 때까지 체력에서 빼지 않을 피해 */
		heldDamage?: number;
		/** 체인에 걸려 있어 밝게 남긴다 */
		inChain?: boolean;
		trap?: TacticalTrapSlot | null;
		selected?: boolean;
		dropHint?: boolean;
		/** 지금 고를 수 있는 자리 */
		choosable?: boolean;
		/** 공격을 겨누는 중에 누를 수 있는 자리 */
		aimed?: 'current' | 'option' | null;
		/** 지금 공격할 수 있는지 알려 주는 글 */
		readiness?: { ready: boolean; label: string } | null;
		/** 이번 턴에 기술에 더해지는 피해 */
		boost?: number;
		isActor?: boolean;
		attackTargetId?: string;
		attackElement?: string;
		entering?: boolean;
		atkMotionType?: string;
		atkDir?: number;
		isVictimImpact?: boolean;
		isHighlighted?: boolean;
		auraColor?: string;
		onSlotClick: () => void;
		onFireTrap?: () => void;
		onInspect?: (card: TacticalMonsterSlot['card']) => void;
	} = $props();

	let slotEl = $state<HTMLElement | null>(null);
	let lunge = $state<{ x: number; y: number } | null>(null);
	// 공격할 때 홀로그램이 날아갈 거리를 잰다
	$effect(() => {
		if (!isActor || !attackTargetId || !holoProjection || !slotEl) {
			lunge = null;
			return;
		}
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const target = slotEl
			.closest('.tac-table')
			?.querySelector(`[data-mon-id="${attackTargetId}"]`);
		if (!target) return;
		// 멀리서 쏘는 타입은 조금만 나갔다가 쏜다
		const reach = getAttackFx(attackElement).ranged ? RANGED_LUNGE : 0.88;
		const from = slotEl.getBoundingClientRect();
		const to = target.getBoundingClientRect();
		lunge = {
			x: Math.round((to.left + to.width / 2 - from.left - from.width / 2) * reach),
			y: Math.round((to.top - from.top) * reach)
		};
	});
</script>

{#if kind === 'front'}
	<div
		bind:this={slotEl}
		data-mon-id={monster?.instanceId}
		data-slot="{isOwner ? 'me' : 'opp'}-front-{index}"
		class="tslot front"
		class:compact
		class:selected
		class:drop-hint={dropHint}
		class:choosable
		class:aimed={aimed !== null}
		class:aim-current={aimed === 'current'}
		class:opp={!isOwner}
		class:in-chain={inChain}
		style="--atk-dir: {atkDir}; --aura-color: {auraColor}"
	>
		{#if monster}
			{@const maxHp = monster.card.hp ?? 70}
			{@const curHp = Math.min(maxHp, Math.max(0, maxHp - monster.damage) + heldDamage)}
			{@const canInspectMonster = Boolean((!monster.faceDown || isOwner) && onInspect)}
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="mon-card-holder {isActor && !lunge ? `atk-actor motion-${atkMotionType}` : ''}"
				class:def-victim-impact={isVictimImpact}
				class:mon-aura-highlight={isHighlighted}
				onclick={onSlotClick}
			>
				{#if monster.faceDown}
					<div class="card-face-visual facedown-card-wrap">
						<div class="holo-scale">
							<HoloCard
								card={monster.card}
								lod="board"
								faceDown={true}
								concealBackAura={!isOwner}
								onlongpress={canInspectMonster ? () => onInspect?.(monster.card) : undefined}
							/>
						</div>
						{#if isOwner}
							<span class="owner-peek-chip">
								{monster.card.name.replace(/\s*\[FLIP\]$/, '')}
							</span>
						{/if}
						{#if !compact && canInspectMonster}
							<button
								type="button"
								class="slot-inspect-btn"
								aria-label="{monster.card.name} 상세 보기"
								title="{monster.card.name} 상세 보기"
								onclick={(e) => {
									e.stopPropagation();
									onInspect?.(monster.card);
								}}
							>
								🔍
							</button>
						{/if}
					</div>
					{#if monster.attachedEnergies.length > 0}
						<div class="energy-dots overlay">
							{#each monster.attachedEnergies as en, eIdx (eIdx)}
								{@const em = getEnergyMeta(en)}
								<span
									class="e-dot"
									style="background:{isOwner ? em.color : '#475569'}"
								>
									{isOwner ? '' : '?'}
								</span>
							{/each}
						</div>
					{/if}
				{:else}
					<div class="card-face-visual" class:holo-projected={holoProjection}>
						<div class="holo-scale">
							<HoloCard
								card={monster.card}
								lod="board"
								onlongpress={canInspectMonster ? () => onInspect?.(monster.card) : undefined}
							/>
						</div>
						{#if holoProjection}
							<MonsterHoloProjection
								card={monster.card}
								{compact}
								isOpponent={!isOwner}
								{lunge}
								{entering}
							/>
						{/if}
						{#if !compact && canInspectMonster}
							<button
								type="button"
								class="slot-inspect-btn"
								aria-label="{monster.card.name} 상세 보기"
								title="{monster.card.name} 상세 보기"
								onclick={(e) => {
									e.stopPropagation();
									onInspect?.(monster.card);
								}}
							>
								🔍
							</button>
						{/if}
						{#if monster.attachedEnergies.length > 0}
							<div class="energy-dots bottom-left">
								{#each monster.attachedEnergies as en, eIdx (eIdx)}
									<span class="e-dot" style="background:{getEnergyMeta(en).color}"></span>
								{/each}
							</div>
						{/if}
					</div>
					{#if readiness}
						<span class="readiness" class:ready={readiness.ready}>{readiness.label}</span>
					{/if}
					<div class="hp-hud">
						<div class="hp-track">
							<div
								class="hp-fill"
								style="width:{Math.round((curHp / maxHp) * 100)}%"
								class:danger={curHp <= maxHp * 0.35}
							></div>
						</div>
						<span class="hp-txt">{curHp}/{maxHp}</span>
					</div>
				{/if}

				{#if !monster.faceDown}
					<div class="badge-stack">
						{#if monster.status === 'poisoned'}
							<span class="badge-chip cond poison">☠️독</span>
						{:else if monster.status === 'burned'}
							<span class="badge-chip cond burn">🔥화상</span>
						{:else if monster.status === 'paralyzed'}
							<span class="badge-chip cond para">⚡마비</span>
						{:else if monster.status === 'asleep'}
							<span class="badge-chip cond sleep">💤잠듦</span>
						{/if}
						{#if boost > 0}
							<span class="badge-chip hot">⚔️+{boost}</span>
						{/if}
						{#if monster.tempShield > 0}
							<span class="badge-chip shield">🛡️-{monster.tempShield}</span>
						{/if}
						{#if monster.thornsDamage > 0}
							<span class="badge-chip thorns">🌵{monster.thornsDamage}</span>
						{/if}
						{#if monster.overheatUntilTurn >= turnNumber}
							<span class="badge-chip hot">🌡️예열</span>
						{/if}
						{#if monster.attackLockTurn >= turnNumber}
							<span class="badge-chip locked">🚫기술</span>
						{/if}
						{#if monster.retreatLockTurn >= turnNumber}
							<span class="badge-chip locked">⛓️후퇴</span>
						{/if}
						{#if monster.evadeTurn >= turnNumber}
							<span class="badge-chip shield">💨회피</span>
						{/if}
					</div>
				{:else if monster.overheatUntilTurn >= turnNumber}
					<span class="badge-chip hot">🌡️예열</span>
				{/if}
			</div>
		{:else}
			<button type="button" class="empty-pad" onclick={onSlotClick}>
				<span class="pad-idx">출전 {index + 1}</span>
			</button>
		{/if}
	</div>
{:else}
	{@const readyCheck = trap ? canActivateTrapNow(trap, turnNumber) : { ok: false }}
	{@const canFireFree =
		isOwner && trap && trap.card.tactical.trapTrigger === 'free-chain' && readyCheck.ok}
	{@const tier = trap?.card.tactical.trapTier ?? 'normal'}
	{@const isSealed = Boolean(trap && trap.sealedTurn >= turnNumber)}
	<div data-mon-id={trap?.instanceId} data-slot="{isOwner ? 'me' : 'opp'}-trap-{index}" class="tslot trap" class:in-chain={inChain} class:compact class:choosable class:drop-hint={dropHint} class:opp={!isOwner}>
		{#if trap}
			{@const canInspectTrap = Boolean((isOwner || trap.revealed) && onInspect)}
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="mon-card-holder trap-card-holder {isOwner ? `owner-tier-${tier}` : ''}"
				onclick={onSlotClick}
			>
				<div class="card-face-visual facedown-card-wrap">
					<div class="holo-scale">
						<HoloCard
							card={trap.card}
							lod="board"
							faceDown={!trap.revealed}
							concealBackAura={!isOwner && !trap.revealed}
							onlongpress={canInspectTrap ? () => onInspect?.(trap.card) : undefined}
						/>
					</div>
					{#if isOwner && !trap.revealed}
						<span class="owner-peek-chip trap-peek">
							{trap.card.name.replace(/^👑\s*/, '')}
						</span>
					{/if}
					{#if !compact && canInspectTrap}
						<button
							type="button"
							class="slot-inspect-btn"
							aria-label="{trap.card.name} 상세 보기"
							title="{trap.card.name} 상세 보기"
							onclick={(e) => {
								e.stopPropagation();
								onInspect?.(trap.card);
							}}
						>
							🔍
						</button>
					{/if}
				</div>
				{#if isSealed}
					<span class="badge-chip sealed">🔒봉인</span>
				{/if}
			</div>

			{#if canFireFree && onFireTrap}
				<div class="slot-micro-bar">
					<button type="button" class="micro-btn fire-now" onclick={onFireTrap}>발동</button>
				</div>
			{/if}
		{:else}
			<button type="button" class="empty-pad trap-pad" onclick={onSlotClick}>
				<span class="pad-idx">함정 {index + 1}</span>
			</button>
		{/if}
	</div>
{/if}

<style>
	.tslot {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		overflow: visible;
	}
	.tslot:has(:global(.lunging)) {
		z-index: 20;
	}
	.mon-card-holder {
		position: relative;
		width: 100%;
		cursor: pointer;
		border-radius: 12px;
		border: 2px solid transparent;
		transition: border-color 0.16s, box-shadow 0.16s;
		overflow: visible;
	}
	.tslot.selected .mon-card-holder {
		border-color: #fde047;
		box-shadow: 0 0 18px rgba(250, 204, 21, 0.42);
	}
	.tslot.opp.selected .mon-card-holder {
		border-color: #f87171;
		box-shadow: 0 0 18px rgba(248, 113, 113, 0.45);
	}
	/* 카드의 작은 글씨 자리에 놓아 그림과 에너지를 가리지 않는다 */
	.readiness {
		position: absolute;
		bottom: 25%;
		left: 50%;
		z-index: 9;
		padding: 0.16rem 0.6rem;
		transform: translateX(-50%);
		border-radius: 99px;
		background: #334155;
		color: #e2e8f0;
		font-size: 0.78rem;
		font-weight: 800;
		white-space: nowrap;
		pointer-events: none;
	}
	.readiness.ready {
		background: #facc15;
		color: #241300;
		box-shadow: 0 0 14px rgba(250, 204, 21, 0.8);
	}
	.tslot.drop-hint .empty-pad,
	.tslot.drop-hint .mon-card-holder {
		border-color: #38bdf8;
		box-shadow: 0 0 16px rgba(56, 189, 248, 0.4);
	}
	.card-face-visual {
		position: relative;
		width: 100%;
		border-radius: 8px;
		isolation: isolate;
		overflow: visible;
	}
	.holo-scale {
		position: relative;
		width: 100%;
		z-index: 1;
		isolation: isolate;
		transition: transform 0.28s cubic-bezier(0.2, 0.85, 0.3, 1);
	}
	.card-face-visual.holo-projected .holo-scale {
		transform: perspective(620px) rotateX(9deg) scale(0.985);
		transform-origin: center bottom;
	}
	.facedown-card-wrap {
		position: relative;
		width: 100%;
		animation: setDown 0.24s ease-out;
	}
	@keyframes setDown {
		from {
			transform: translateY(-7px) scale(1.07);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.facedown-card-wrap {
			animation: none;
		}
	}
	.slot-inspect-btn {
		position: absolute;
		bottom: 6px;
		right: 6px;
		z-index: 60;
		width: 26px;
		height: 26px;
		border-radius: 50%;
		border: 1px solid rgba(255, 255, 255, 0.55);
		background: rgba(15, 23, 42, 0.54);
		backdrop-filter: blur(6px);
		-webkit-backdrop-filter: blur(6px);
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.48);
		color: rgba(255, 255, 255, 0.95);
		font-size: 0.7rem;
		display: grid;
		place-items: center;
		padding: 0;
		cursor: pointer;
		opacity: 0;
		pointer-events: none;
		transform: translateZ(0) scale(0.9);
		transition:
			opacity 0.14s ease,
			transform 0.14s ease,
			background 0.14s ease,
			border-color 0.14s ease;
	}
	.tslot.compact .slot-inspect-btn,
	.tslot.trap .slot-inspect-btn {
		bottom: 5px;
		right: 5px;
		width: 22px;
		height: 22px;
		font-size: 0.62rem;
	}
	.mon-card-holder:hover .slot-inspect-btn {
		opacity: 1;
		pointer-events: auto;
		transform: translateZ(0) scale(1);
	}
	.slot-inspect-btn:hover {
		background: rgba(15, 23, 42, 0.88);
		transform: translateZ(0) scale(1.14);
		border-color: #fde047;
	}
	@media (hover: none) {
		.slot-inspect-btn {
			display: none;
		}
	}
	.owner-peek-chip {
		position: absolute;
		left: 5px;
		right: 5px;
		bottom: 5px;
		z-index: 5;
		border-radius: 6px;
		background: rgba(9, 13, 22, 0.78);
		backdrop-filter: blur(4px);
		-webkit-backdrop-filter: blur(4px);
		border: 1px solid rgba(212, 175, 55, 0.22);
		padding: 0.14rem 0.28rem;
		font-size: 0.6rem;
		font-weight: 700;
		color: #e2e8f0;
		text-align: center;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		pointer-events: none;
	}
	.owner-peek-chip.trap-peek {
		left: 4px;
		right: 4px;
		bottom: 4px;
		font-size: 0.56rem;
	}
	.hp-hud {
		display: flex;
		align-items: center;
		gap: 4px;
		margin-top: 3px;
		padding: 0 2px;
	}
	.hp-track {
		flex: 1;
		height: 6px;
		background: #1e293b;
		border-radius: 99px;
		overflow: hidden;
	}
	.hp-fill {
		height: 100%;
		background: linear-gradient(90deg, #22c55e, #4ade80);
		transition: width 0.25s;
	}
	.hp-fill.danger {
		background: linear-gradient(90deg, #dc2626, #f97316);
	}
	.hp-txt {
		font-size: 0.62rem;
		font-weight: 800;
		color: #f8fafc;
	}
	.energy-dots.overlay,
	.energy-dots.bottom-left {
		position: absolute;
		left: 6px;
		display: flex;
		gap: 3px;
		flex-wrap: wrap;
		z-index: 6;
		pointer-events: none;
	}
	.energy-dots.overlay {
		top: 6px;
	}
	.energy-dots.bottom-left {
		bottom: 6px;
	}
	.e-dot {
		width: 13px;
		height: 13px;
		border-radius: 50%;
		border: 1.5px solid #fff;
		font-size: 0.52rem;
		font-weight: 900;
		color: #fff;
		display: grid;
		place-items: center;
	}
	.badge-stack {
		position: absolute;
		top: 5px;
		right: 5px;
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 2px;
		z-index: 6;
		pointer-events: none;
	}
	.badge-chip {
		position: absolute;
		top: 5px;
		right: 5px;
		font-size: 0.56rem;
		font-weight: 900;
		padding: 1px 5px;
		border-radius: 99px;
		z-index: 6;
		pointer-events: none;
	}
	.badge-stack .badge-chip {
		position: static;
	}
	.badge-chip.hot {
		background: rgba(239, 68, 68, 0.92);
		color: #fff;
	}
	.badge-chip.cond.poison {
		background: rgba(147, 51, 234, 0.92);
		color: #f3e8ff;
	}
	.badge-chip.cond.burn {
		background: rgba(234, 88, 12, 0.94);
		color: #ffedd5;
	}
	.badge-chip.cond.para {
		background: rgba(234, 179, 8, 0.95);
		color: #0f172a;
	}
	.badge-chip.cond.sleep {
		background: rgba(56, 189, 248, 0.92);
		color: #082f49;
	}
	.badge-chip.shield {
		background: rgba(14, 165, 233, 0.9);
		color: #fff;
	}
	.badge-chip.locked {
		background: rgba(76, 29, 149, 0.95);
		color: #ede9fe;
	}
	.badge-chip.thorns {
		background: rgba(22, 163, 74, 0.92);
		color: #dcfce7;
	}
	.badge-chip.sealed {
		background: rgba(15, 23, 42, 0.92);
		border: 1px solid rgba(244, 114, 182, 0.6);
		color: #fbcfe8;
	}
	.slot-micro-bar {
		display: flex;
		gap: 4px;
		margin-top: 3px;
		min-height: 20px;
	}
	.micro-btn {
		font-size: 0.62rem;
		font-weight: 800;
		padding: 2px 7px;
		border-radius: 6px;
		border: 1px solid rgba(255, 255, 255, 0.18);
		background: rgba(15, 23, 42, 0.88);
		color: #e2e8f0;
		cursor: pointer;
	}
	.micro-btn.fire-now {
		margin-top: 2px;
		background: linear-gradient(135deg, #d946ef, #ec4899);
		border: none;
		color: #fff;
	}
	.empty-pad {
		width: 100%;
		aspect-ratio: 0.76;
		border-radius: 11px;
		border: 1.5px dashed rgba(148, 163, 184, 0.32);
		background: rgba(15, 23, 42, 0.42);
		color: #94a3b8;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		cursor: pointer;
	}
	.empty-pad.trap-pad {
		aspect-ratio: 0.72;
		border-color: rgba(192, 132, 252, 0.36);
		background: rgba(30, 27, 75, 0.34);
	}
	.compact .empty-pad {
		aspect-ratio: 0.78;
	}
	.compact .empty-pad.trap-pad {
		aspect-ratio: 0.76;
	}
	.pad-idx {
		font-size: 0.66rem;
		font-weight: 800;
	}
	/* 카드가 놓인 출전 존도 빈 존과 같은 크기의 테두리로 보이게 한다 */
	.tslot.front .mon-card-holder {
		padding: 3px;
		background: rgba(15, 23, 42, 0.42);
	}
	.tslot.front:not(.selected):not(.drop-hint) .mon-card-holder {
		border-color: rgba(148, 163, 184, 0.32);
	}
	.tslot.front .empty-pad {
		aspect-ratio: 0.645;
	}
	.trap-card-holder {
		border-color: rgba(148, 163, 184, 0.24);
	}
	.trap-card-holder.owner-tier-rare {
		border-color: rgba(148, 163, 184, 0.36);
	}
	.trap-card-holder.owner-tier-ultra {
		border-color: rgba(212, 175, 55, 0.52);
	}
</style>
