<script lang="ts">
	import HoloCard from '../HoloCard.svelte';
	import {
		TACTICAL_FIELD_CARDS,
		TACTICAL_FLIP_MONSTERS,
		TACTICAL_TRAP_CARDS,
		type TacticalCard,
		type TrapTier
	} from '#lib/domain/tactical-catalog';
	import { getTrapTierLabel } from '#lib/domain/tactical-types';
	import type { TcgCard } from '#lib/domain/types';

	import { collectionStore } from '#lib/services/collection-store.svelte';

	interface Props {
		onclose: () => void;
		oninspect?: (card: TcgCard) => void;
	}

	let { onclose, oninspect }: Props = $props();

	type CatalogTab = 'traps' | 'flips' | 'fields';
	let activeTab = $state<CatalogTab>('traps');
	let trapFilter = $state<'all' | TrapTier>('all');

	const filteredTraps = $derived(
		trapFilter === 'all'
			? TACTICAL_TRAP_CARDS
			: TACTICAL_TRAP_CARDS.filter((c) => c.tactical.trapTier === trapFilter)
	);

	function triggerBadge(t?: string): string {
		if (t === 'on-attack') return '⚔️ 공격 선언 시';
		if (t === 'on-summon') return '📥 상대 소환 시';
		return '⚡ 프리체인 (언제든)';
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape' && !collectionStore.inspectedCard) {
			onclose();
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<div
	class="catalog-backdrop"
	role="presentation"
	onclick={(e) => {
		if (e.target === e.currentTarget) onclose();
	}}
>
	<div class="catalog-panel" role="dialog" aria-modal="true" aria-label="택티컬 카드 도감">
		<header class="catalog-head">
			<div>
				<span class="kicker">실력 중심 전술 카드 도감</span>
				<h2>📜 플립 · 함정(노말/레어/울트라) · 필드 카드 도감</h2>
			</div>
			<button type="button" class="btn-close" onclick={onclose}>✕ 닫기</button>
		</header>

		<div class="tab-bar">
			<button
				type="button"
				class:active={activeTab === 'traps'}
				onclick={() => (activeTab = 'traps')}
			>
				🪤 함정 카드 ({TACTICAL_TRAP_CARDS.length}종)
			</button>
			<button
				type="button"
				class:active={activeTab === 'flips'}
				onclick={() => (activeTab = 'flips')}
			>
				🔄 플립 몬스터 ({TACTICAL_FLIP_MONSTERS.length}종)
			</button>
			<button
				type="button"
				class:active={activeTab === 'fields'}
				onclick={() => (activeTab = 'fields')}
			>
				🏟️ 공유 필드 ({TACTICAL_FIELD_CARDS.length}종)
			</button>
		</div>

		{#if activeTab === 'traps'}
			<div class="sub-filter">
				<span class="rule-note">
					💡 선공 1턴 포함 세트 개수 무제한 · 단, 세트한 첫 턴에는 발동 불가 (다음 턴부터 발동)
				</span>
				<div class="tier-pills">
					<button type="button" class:active={trapFilter === 'all'} onclick={() => (trapFilter = 'all')}>
						전체 (12)
					</button>
					<button type="button" class:active={trapFilter === 'normal'} onclick={() => (trapFilter = 'normal')}>
						🛡️ 노말 (4)
					</button>
					<button type="button" class:active={trapFilter === 'rare'} onclick={() => (trapFilter = 'rare')}>
						💎 레어 (4)
					</button>
					<button type="button" class:active={trapFilter === 'ultra'} onclick={() => (trapFilter = 'ultra')}>
						👑 울트라 (4 · 에이스)
					</button>
				</div>
			</div>

			<div class="card-grid">
				{#each filteredTraps as item (item.id)}
					{@const tier = item.tactical.trapTier ?? 'normal'}
					<article class="catalog-card tier-{tier}">
						<div class="card-visual">
							<HoloCard card={item} lod="hand" eagerImage={true} onclick={() => oninspect?.(item)} />
						</div>
						<div class="card-meta">
							<div class="badge-row">
								<span class="tier-chip {tier}">{getTrapTierLabel(tier)}</span>
								<span class="cp-chip">{item.tactical.cpCost} CP</span>
								{#if item.tactical.aceLimitOne}
									<span class="ace-chip">덱 1장 제한</span>
								{/if}
							</div>
							<h3>{item.name}</h3>
							<span class="trig-label">{triggerBadge(item.tactical.trapTrigger)}</span>
							<p>{item.tactical.trapEffect}</p>
							<button type="button" class="inspect-link-btn" onclick={() => oninspect?.(item)}>
								🔍 3D 홀로그램 상세 보기
							</button>
						</div>
					</article>
				{/each}
			</div>
		{:else if activeTab === 'flips'}
			<div class="sub-filter">
				<span class="rule-note">
					💡 뒷면 피격 시 자동 앞면 전환 + 기본 플립 무조건 발동! 내 턴에 직접 반전 시 [능동 보너스] 추가 발동!
				</span>
			</div>
			<div class="card-grid">
				{#each TACTICAL_FLIP_MONSTERS as mon (mon.id)}
					<article class="catalog-card tier-flip">
						<div class="card-visual">
							<HoloCard card={mon} lod="hand" eagerImage={true} onclick={() => oninspect?.(mon)} />
						</div>
						<div class="card-meta">
							<div class="badge-row">
								<span class="tier-chip flip">🔄 FLIP · HP {mon.hp}</span>
								<span class="cp-chip">{mon.tactical.cpCost} CP</span>
							</div>
							<h3>{mon.name}</h3>
							<p><strong>[기본 플립: {mon.tactical.flipTitle}]</strong> {mon.tactical.flipEffect}</p>
							<p class="bonus-line"><strong>[✨ 능동 반전]</strong> {mon.tactical.activeFlipBonus}</p>
						</div>
					</article>
				{/each}
			</div>
		{:else}
			<div class="sub-filter">
				<span class="rule-note">
					💡 중앙 공유 필드 존(1칸)에 발동 시 기존 필드를 덮어쓰고 스타디움 지형을 즉시 변환합니다.
				</span>
			</div>
			<div class="card-grid">
				{#each TACTICAL_FIELD_CARDS as fld (fld.id)}
					<article class="catalog-card tier-field">
						<div class="card-visual">
							<HoloCard card={fld} lod="hand" eagerImage={true} onclick={() => oninspect?.(fld)} />
						</div>
						<div class="card-meta">
							<div class="badge-row">
								<span class="tier-chip field">🏟️ 공유 필드</span>
								<span class="cp-chip">{fld.tactical.cpCost} CP</span>
							</div>
							<h3>{fld.name}</h3>
							<p>{fld.tactical.fieldEffect}</p>
						</div>
					</article>
				{/each}
			</div>
		{/if}
	</div>
</div>

<style>
	.catalog-backdrop {
		position: fixed;
		inset: 0;
		z-index: 180;
		background: rgba(5, 8, 18, 0.84);
		backdrop-filter: blur(10px);
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0.75rem;
	}
	.catalog-panel {
		width: min(1120px, 100%);
		max-height: 90dvh;
		background: linear-gradient(165deg, #0f172a, #131c33);
		border: 1px solid rgba(148, 163, 184, 0.28);
		border-radius: 18px;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65);
	}
	.catalog-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
		padding: 0.9rem 1.15rem;
		border-bottom: 1px solid rgba(148, 163, 184, 0.16);
	}
	.kicker {
		font-size: 0.68rem;
		font-weight: 800;
		letter-spacing: 0.08em;
		color: #38bdf8;
	}
	.catalog-head h2 {
		margin: 0.15rem 0 0;
		font-size: clamp(0.98rem, 2.2vw, 1.25rem);
		color: #f8fafc;
	}
	.btn-close {
		padding: 0.45rem 0.85rem;
		border-radius: 999px;
		border: 1px solid rgba(148, 163, 184, 0.35);
		background: rgba(30, 41, 59, 0.8);
		color: #e2e8f0;
		font-weight: 700;
		cursor: pointer;
		white-space: nowrap;
	}
	.tab-bar {
		display: flex;
		gap: 0.45rem;
		padding: 0.65rem 1.15rem;
		background: rgba(15, 23, 42, 0.7);
		flex-wrap: wrap;
	}
	.tab-bar button,
	.tier-pills button {
		padding: 0.42rem 0.85rem;
		border-radius: 999px;
		border: 1px solid rgba(148, 163, 184, 0.25);
		background: rgba(30, 41, 59, 0.65);
		color: #cbd5e1;
		font-size: 0.8rem;
		font-weight: 700;
		cursor: pointer;
	}
	.tab-bar button.active,
	.tier-pills button.active {
		background: linear-gradient(135deg, #2563eb, #7c3aed);
		border-color: #93c5fd;
		color: #fff;
	}
	.sub-filter {
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5rem;
		padding: 0.55rem 1.15rem;
		border-bottom: 1px solid rgba(148, 163, 184, 0.14);
	}
	.rule-note {
		font-size: 0.76rem;
		color: #fde68a;
	}
	.tier-pills {
		display: flex;
		gap: 0.35rem;
		flex-wrap: wrap;
	}
	.card-grid {
		padding: 0.95rem 1.15rem;
		overflow-y: auto;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
		gap: 0.85rem;
	}
	.catalog-card {
		display: grid;
		grid-template-columns: 112px 1fr;
		gap: 0.8rem;
		padding: 0.75rem;
		border-radius: 14px;
		background: rgba(30, 41, 59, 0.62);
		border: 1px solid rgba(148, 163, 184, 0.22);
		align-items: center;
	}
	.catalog-card.tier-ultra {
		border-color: rgba(250, 204, 21, 0.65);
		background: linear-gradient(145deg, rgba(66, 32, 6, 0.5), rgba(30, 27, 75, 0.72));
	}
	.catalog-card.tier-rare {
		border-color: rgba(168, 85, 247, 0.55);
	}
	.card-visual {
		width: 112px;
	}
	.inspect-link-btn {
		margin-top: 0.42rem;
		padding: 0.26rem 0.6rem;
		border-radius: 8px;
		border: 1px solid rgba(216, 180, 254, 0.38);
		background: rgba(88, 28, 135, 0.42);
		color: #f3e8ff;
		font-size: 0.7rem;
		font-weight: 800;
		cursor: pointer;
	}
	.inspect-link-btn:hover {
		background: rgba(126, 34, 206, 0.65);
		border-color: #fde047;
	}
	.badge-row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
		margin-bottom: 0.25rem;
	}
	.tier-chip,
	.cp-chip,
	.ace-chip {
		font-size: 0.66rem;
		font-weight: 800;
		padding: 0.14rem 0.45rem;
		border-radius: 999px;
	}
	.tier-chip.normal {
		background: rgba(56, 189, 248, 0.2);
		color: #7dd3fc;
	}
	.tier-chip.rare {
		background: rgba(168, 85, 247, 0.25);
		color: #d8b4fe;
	}
	.tier-chip.ultra {
		background: linear-gradient(135deg, #f59e0b, #ef4444);
		color: #fff;
	}
	.tier-chip.flip {
		background: rgba(34, 197, 94, 0.22);
		color: #86efac;
	}
	.tier-chip.field {
		background: rgba(14, 165, 233, 0.25);
		color: #bae6fd;
	}
	.cp-chip {
		background: rgba(15, 23, 42, 0.85);
		color: #facc15;
		border: 1px solid rgba(250, 204, 21, 0.35);
	}
	.ace-chip {
		background: rgba(239, 68, 68, 0.25);
		color: #fca5a5;
	}
	.card-meta h3 {
		margin: 0 0 0.2rem;
		font-size: 0.92rem;
		color: #f8fafc;
	}
	.trig-label {
		display: inline-block;
		font-size: 0.7rem;
		color: #93c5fd;
		margin-bottom: 0.25rem;
		font-weight: 700;
	}
	.card-meta p {
		margin: 0.18rem 0 0;
		font-size: 0.75rem;
		line-height: 1.42;
		color: #cbd5e1;
	}
	.bonus-line {
		color: #fde68a !important;
	}
	@media (max-width: 640px) {
		.card-grid {
			grid-template-columns: 1fr;
			padding: 0.7rem;
		}
		.catalog-card {
			grid-template-columns: 82px 1fr;
		}
		.card-visual {
			width: 82px;
		}
	}
</style>
