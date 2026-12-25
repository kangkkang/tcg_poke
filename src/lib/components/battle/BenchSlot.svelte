<script lang="ts">
	import HoloCard from '../HoloCard.svelte';
	import type { TacticalMonsterSlot } from '#lib/domain/tactical-types';
	import { getEnergyMeta } from './battle-helpers';

	interface Props {
		index: number;
		monster: TacticalMonsterSlot | null;
		isOwner: boolean;
		selected?: boolean;
		dropHint?: boolean;
		choosable?: boolean;
		/** 공격을 겨누는 중에 누를 수 있는 자리 */
		aimed?: 'current' | 'option' | null;
		onSlotClick: () => void;
		onInspect: (card: TacticalMonsterSlot['card']) => void;
	}

	let {
		index,
		monster,
		isOwner,
		selected = false,
		dropHint = false,
		choosable = false,
		aimed = null,
		onSlotClick,
		onInspect
	}: Props = $props();

	const STATUS_ICON: Record<string, string> = {
		poisoned: '☠️',
		burned: '🔥',
		paralyzed: '⚡',
		asleep: '💤'
	};
	const maxHp = $derived(monster?.card.hp ?? 70);
	const curHp = $derived(monster ? Math.max(0, maxHp - monster.damage) : 0);
</script>

<div data-mon-id={monster?.instanceId} data-slot="{isOwner ? 'me' : 'opp'}-bench-{index}" class="bench-slot" class:selected class:drop-hint={dropHint} class:choosable class:aimed={aimed !== null} class:aim-current={aimed === 'current'} class:opp={!isOwner}>
	{#if monster}
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="bench-card" onclick={onSlotClick}>
			<div class="bench-visual">
				<HoloCard
					card={monster.card}
					lod="board"
					listItem
					onlongpress={() => onInspect(monster.card)}
				/>
				{#if monster.status !== 'normal'}
					<span class="bench-status">{STATUS_ICON[monster.status]}</span>
				{/if}
				{#if monster.attachedEnergies.length > 0}
					<span class="bench-energy">
						{#each monster.attachedEnergies.slice(0, 5) as en, i (i)}
							<i style="background:{getEnergyMeta(en).color}"></i>
						{/each}
					</span>
				{/if}
			</div>
			<span class="bench-hp" class:danger={curHp <= maxHp * 0.35}>{curHp}/{maxHp}</span>
		</div>
	{:else}
		<button type="button" class="bench-empty" onclick={onSlotClick}>대기 {index + 1}</button>
	{/if}
</div>

<style>
	.bench-slot {
		min-width: 0;
	}
	.bench-card {
		border-radius: 8px;
		border: 1.5px solid rgba(56, 189, 248, 0.34);
		background: rgba(8, 47, 73, 0.45);
		cursor: pointer;
	}
	.bench-visual {
		position: relative;
		isolation: isolate;
	}
	.bench-hp {
		display: block;
		padding: 1px 0;
		text-align: center;
		font-size: 0.62rem;
		font-weight: 800;
		line-height: 1.2;
		color: #bbf7d0;
	}
	.bench-hp.danger {
		color: #fca5a5;
	}
	.bench-status {
		position: absolute;
		top: 2px;
		right: 2px;
		z-index: 6;
		font-size: 0.72rem;
		pointer-events: none;
	}
	.bench-energy {
		position: absolute;
		left: 3px;
		bottom: 3px;
		z-index: 6;
		display: flex;
		gap: 2px;
		pointer-events: none;
	}
	.bench-energy i {
		width: 9px;
		height: 9px;
		border-radius: 50%;
		border: 1px solid #fff;
	}
	.bench-empty {
		display: grid;
		place-items: center;
		width: 100%;
		aspect-ratio: 0.72;
		padding: 0;
		border-radius: 8px;
		border: 1.5px dashed rgba(56, 189, 248, 0.36);
		background: rgba(8, 47, 73, 0.3);
		color: #94a3b8;
		font-size: 0.64rem;
		font-weight: 800;
		cursor: pointer;
	}
	.opp .bench-empty {
		cursor: default;
	}
	.drop-hint .bench-empty,
	.drop-hint .bench-card {
		border-color: #38bdf8;
		box-shadow: 0 0 14px rgba(56, 189, 248, 0.5);
	}
	.selected .bench-card {
		border-color: #fde047;
		box-shadow: 0 0 14px rgba(250, 204, 21, 0.5);
	}
</style>
