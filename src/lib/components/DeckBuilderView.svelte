<script lang="ts">
	import HoloCard from './HoloCard.svelte';
	import DeckCardPickerModal from './DeckCardPickerModal.svelte';
	import type { TcgCard } from '#lib/domain/types';
	import { collectionStore } from '#lib/services/collection-store.svelte';

	interface Props {
		onGoBattle?: () => void;
	}

	let { onGoBattle }: Props = $props();

	let showPickerModal = $state(false);
	let toastMsg = $state('');
	let toastTimer: ReturnType<typeof setTimeout> | null = null;
	let editingName = $state(false);
	let draftDeckName = $state('');

	function showToast(msg: string) {
		toastMsg = msg;
		if (toastTimer) clearTimeout(toastTimer);
		toastTimer = setTimeout(() => {
			toastMsg = '';
		}, 2200);
	}
	const SUPERTYPE_ORDER: Record<string, number> = {
		Pokémon: 0,
		Trainer: 1,
		Energy: 2
	};

	const deckSlots = $derived.by(() => {
		const grouped: { card: TcgCard; qty: number }[] = [];
		for (const [cid, qty] of Object.entries(collectionStore.activeDeck.cards)) {
			const c = collectionStore.owned[cid]?.card;
			if (c && qty > 0) grouped.push({ card: c, qty });
		}
		grouped.sort((a, b) => {
			const oa = SUPERTYPE_ORDER[a.card.supertype] ?? 9;
			const ob = SUPERTYPE_ORDER[b.card.supertype] ?? 9;
			if (oa !== ob) return oa - ob;
			return a.card.name.localeCompare(b.card.name, 'ko');
		});
		const flat: { slotKey: string; card: TcgCard }[] = [];
		for (const { card, qty } of grouped) {
			for (let i = 0; i < qty; i += 1) {
				flat.push({ slotKey: `${card.id}#${i}`, card });
			}
		}
		return flat;
	});

	const validation = $derived(collectionStore.activeDeckValidation);
	const emptySlotCount = $derived(Math.max(0, validation.targetSize - deckSlots.length));

	function handleRemoveCard(card: TcgCard) {
		collectionStore.removeCardFromDeck(card.id);
		showToast(`'${card.name}' 1장을 덱에서 제외했습니다.`);
	}

	function startRename() {
		draftDeckName = collectionStore.activeDeck.name;
		editingName = true;
	}

	function commitRename() {
		collectionStore.renameActiveDeck(draftDeckName);
		editingName = false;
	}

	function handleDeleteDeck() {
		const targetName = collectionStore.activeDeck.name;
		if (collectionStore.deleteDeck(collectionStore.activeDeck.id)) {
			showToast(`'${targetName}' 덱 슬롯을 삭제했습니다.`);
		}
	}
</script>
<section class="deck-studio">
	{#if toastMsg}
		<div class="floating-toast" role="status">{toastMsg}</div>
	{/if}

	<!-- 상단 덱 슬롯 관리 & 빠른 출격 헤더 -->
	<div class="studio-toolbar">
		<div class="slot-group">
			<span class="slot-label">장착 덱</span>
			<select
				class="deck-select"
				value={collectionStore.activeDeck.id}
				onchange={(e) => {
					editingName = false;
					collectionStore.selectDeck(e.currentTarget.value);
				}}
			>
				{#each collectionStore.decks as d (d.id)}
					{@const cnt = Object.values(d.cards).reduce((s, n) => s + n, 0)}
					<option value={d.id}>{d.name} ({cnt}/20장)</option>
				{/each}
			</select>

			{#if editingName}
				<input
					class="rename-input"
					type="text"
					bind:value={draftDeckName}
					maxlength="28"
					onkeydown={(e) => {
						if (e.key === 'Enter') commitRename();
						if (e.key === 'Escape') editingName = false;
					}}
				/>
				<button type="button" class="btn-tool primary" onclick={commitRename}>저장</button>
			{:else}
				<button type="button" class="btn-tool" onclick={startRename}>✏️ 이름 변경</button>
			{/if}

			<button type="button" class="btn-tool add-cards" onclick={() => (showPickerModal = true)}>
				➕ 카드 추가
			</button>

			<button
				type="button"
				class="btn-tool"
				onclick={() => {
					collectionStore.createNewDeck(`커스텀 덱 #${collectionStore.decks.length + 1}`, 'pocket20');
					showToast('새 빈 20장 덱 슬롯을 생성했습니다.');
				}}
			>
				+ 새 덱 슬롯
			</button>

			{#if deckSlots.length > 0}
				<button
					type="button"
					class="btn-tool danger"
					onclick={() => collectionStore.clearActiveDeck()}
				>
					덱 비우기
				</button>
			{/if}

			{#if collectionStore.decks.length > 1}
				<button type="button" class="btn-tool danger" onclick={handleDeleteDeck}>슬롯 삭제</button>
			{/if}
		</div>

		<div class="quick-actions">
			<button type="button" class="btn-lab" onclick={() => collectionStore.openStarterLab()}>
				🥼 오박사 스타터 팩 받기
			</button>
			{#if onGoBattle}
				<button type="button" class="btn-battle-go" disabled={!validation.valid} onclick={onGoBattle}>
					⚔️ 이 덱으로 배틀 출격
				</button>
			{/if}
		</div>
	</div>
	<!-- 내 덱 20장 요약 바 -->
	<div class="deck-status-strip">
		<div class="status-left">
			<span class="deck-count-pill" class:valid={validation.valid}>
				{validation.totalCards} / {validation.targetSize}장
			</span>
			<span class="deck-count-pill" class:valid={validation.totalCp <= validation.cpCap}>
				{validation.totalCp} / {validation.cpCap} CP
			</span>
			<span class="ratio-inline">
				포켓몬 <strong>{validation.pokemonCount}</strong> · 함정/트레이너 <strong>{validation.trainerCount}</strong> · 에너지 <strong>{validation.energyCount}</strong>
			</span>
		</div>
		{#if validation.valid}
			<span class="validation-ok">✓ 20장 공식 아레나 출전 가능</span>
		{:else}
			<span class="validation-warn">{validation.errors[0] ?? '20장을 채워주세요'}</span>
		{/if}
	</div>
	<!-- 내 덱 20장 카드 보드 (20장만 표시, 각 카드 위 플로팅 제거 버튼) -->
	<div class="deck-20-grid">
		{#each deckSlots as { slotKey, card } (slotKey)}
			<div class="deck-card-slot">
				<div class="card-stage">
					<div class="card-holo-isolate">
						<HoloCard {card} lod="hand" listItem onclick={() => collectionStore.inspect(card, 'deck')} />
					</div>
					<button
						type="button"
						class="floating-remove-btn"
						title="{card.name} 덱에서 제거"
						aria-label="{card.name} 덱에서 제거"
						onclick={(e) => {
							e.stopPropagation();
							handleRemoveCard(card);
						}}
					>
						✕<span> 제거</span>
					</button>
				</div>
				<span class="slot-card-name">{card.name}</span>
			</div>
		{/each}

		{#each { length: emptySlotCount } as _, idx (`empty-${idx}`)}
			<button
				type="button"
				class="empty-card-slot"
				onclick={() => (showPickerModal = true)}
			>
				<span class="plus-circle">＋</span>
				<strong>카드 추가</strong>
				<small>{deckSlots.length + idx + 1} / 20</small>
			</button>
		{/each}
	</div>
	{#if showPickerModal}
		<DeckCardPickerModal onClose={() => (showPickerModal = false)} />
	{/if}
</section>
<style>
	.deck-studio {
		display: flex;
		flex-direction: column;
		gap: 1.15rem;
		position: relative;
	}

	.floating-toast {
		position: fixed;
		bottom: 1.5rem;
		left: 50%;
		transform: translateX(-50%);
		z-index: 60;
		background: rgba(15, 23, 42, 0.94);
		border: 1px solid rgba(251, 191, 36, 0.55);
		color: #fde68a;
		padding: 0.6rem 1.15rem;
		border-radius: 999px;
		font-size: 0.84rem;
		font-weight: 700;
		box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
	}

	.studio-toolbar {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
		background: rgba(15, 23, 42, 0.8);
		border: 1px solid rgba(148, 163, 184, 0.22);
		border-radius: 16px;
		padding: 0.85rem 1.1rem;
	}

	.slot-group,
	.quick-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}

	.slot-label {
		font-size: 0.82rem;
		font-weight: 800;
		color: #94a3b8;
	}

	.deck-select,
	.rename-input {
		background: #090f1f;
		border: 1px solid rgba(148, 163, 184, 0.34);
		color: #f8fafc;
		padding: 0.48rem 0.75rem;
		border-radius: 10px;
		font-size: 0.85rem;
		font-weight: 700;
	}
	.btn-tool,
	.btn-lab,
	.btn-battle-go {
		padding: 0.46rem 0.8rem;
		border-radius: 10px;
		font-size: 0.8rem;
		font-weight: 700;
		cursor: pointer;
	}
	.btn-tool {
		background: rgba(30, 41, 59, 0.85);
		border: 1px solid rgba(148, 163, 184, 0.28);
		color: #e2e8f0;
	}
	.btn-tool.primary {
		background: rgba(14, 165, 233, 0.25);
		border-color: rgba(56, 189, 248, 0.55);
		color: #bae6fd;
	}
	.btn-tool.add-cards {
		background: linear-gradient(135deg, rgba(16, 185, 129, 0.28), rgba(14, 165, 233, 0.28));
		border-color: rgba(52, 211, 153, 0.55);
		color: #d1fae5;
	}
	.btn-tool.danger {
		background: rgba(127, 29, 29, 0.35);
		border-color: rgba(248, 113, 113, 0.45);
		color: #fecaca;
	}
	.btn-lab {
		background: rgba(234, 179, 8, 0.16);
		border: 1px solid rgba(250, 204, 21, 0.45);
		color: #fef08a;
	}
	.btn-battle-go {
		background: linear-gradient(135deg, #2563eb, #0ea5e9);
		border: 1px solid rgba(125, 211, 252, 0.55);
		color: #ffffff;
	}
	.btn-battle-go:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.deck-status-strip {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
		padding: 0.7rem 1.05rem;
		border-radius: 14px;
		background: rgba(15, 23, 42, 0.68);
		border: 1px solid rgba(148, 163, 184, 0.18);
	}
	.status-left {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.7rem;
	}
	.ratio-inline {
		font-size: 0.83rem;
		color: #cbd5e1;
	}
	.validation-warn {
		font-size: 0.8rem;
		font-weight: 700;
		color: #fcd34d;
		background: rgba(245, 158, 11, 0.14);
		border: 1px solid rgba(251, 191, 36, 0.35);
		padding: 0.35rem 0.7rem;
		border-radius: 9px;
	}
	.deck-20-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
		gap: 1.25rem 1rem;
	}
	.deck-card-slot {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.4rem;
	}
	.card-stage {
		position: relative;
		width: 100%;
		isolation: isolate;
	}
	.card-holo-isolate {
		position: relative;
		z-index: 1;
		isolation: isolate;
	}
	.floating-remove-btn {
		position: absolute;
		top: 7px;
		right: 7px;
		z-index: 40;
		padding: 0.24rem 0.58rem;
		border-radius: 999px;
		border: 1px solid rgba(252, 165, 165, 0.65);
		background: rgba(127, 29, 29, 0.9);
		color: #fee2e2;
		font-size: 0.72rem;
		font-weight: 800;
		cursor: pointer;
		backdrop-filter: blur(6px);
		-webkit-backdrop-filter: blur(6px);
		box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45);
		opacity: 1;
		transform: translateZ(0) scale(1);
		transition: opacity 0.14s ease, transform 0.14s ease, background 0.14s ease;
	}
	.floating-remove-btn:hover {
		background: rgba(220, 38, 38, 0.96);
		transform: translateZ(0) scale(1.06);
	}
	@media (hover: hover) and (pointer: fine) and (min-width: 821px) {
		.floating-remove-btn {
			opacity: 0;
			pointer-events: none;
			transform: translateZ(0) scale(0.94);
		}
		.deck-card-slot:hover .floating-remove-btn,
		.card-stage:hover .floating-remove-btn,
		.card-stage:focus-within .floating-remove-btn {
			opacity: 1;
			pointer-events: auto;
			transform: translateZ(0) scale(1);
		}
		.deck-card-slot:hover .floating-remove-btn:hover,
		.card-stage:hover .floating-remove-btn:hover {
			background: rgba(220, 38, 38, 0.96);
			transform: translateZ(0) scale(1.06);
		}
	}
	.slot-card-name {
		font-size: 0.8rem;
		font-weight: 700;
		color: #e2e8f0;
		text-align: center;
	}
	.empty-card-slot {
		aspect-ratio: 0.718;
		width: 100%;
		border-radius: 14px;
		border: 2px dashed rgba(148, 163, 184, 0.34);
		background: rgba(15, 23, 42, 0.48);
		color: #94a3b8;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.35rem;
		cursor: pointer;
		transition: border-color 0.16s ease, background 0.16s ease, color 0.16s ease;
	}
	.empty-card-slot:hover {
		border-color: rgba(56, 189, 248, 0.65);
		background: rgba(14, 165, 233, 0.1);
		color: #e0f2fe;
	}
	.plus-circle {
		width: 38px;
		height: 38px;
		border-radius: 999px;
		border: 1px solid rgba(56, 189, 248, 0.45);
		background: rgba(14, 165, 233, 0.16);
		color: #7dd3fc;
		display: grid;
		place-items: center;
		font-size: 1.2rem;
		font-weight: 800;
	}
	.deck-count-pill {
		padding: 0.22rem 0.65rem;
		border-radius: 999px;
		font-size: 0.8rem;
		font-weight: 800;
		background: rgba(239, 68, 68, 0.2);
		color: #fca5a5;
		white-space: nowrap;
	}
	.deck-count-pill.valid {
		background: rgba(16, 185, 129, 0.22);
		color: #6ee7b7;
	}
	.validation-ok {
		font-size: 0.79rem;
		font-weight: 700;
		color: #6ee7b7;
		background: rgba(16, 185, 129, 0.14);
		border: 1px solid rgba(52, 211, 153, 0.3);
		padding: 0.35rem 0.7rem;
		border-radius: 9px;
	}

	@media (max-width: 640px) {
		.deck-20-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: 0.8rem 0.55rem;
		}
		/* 카드가 작아 그림을 가리지 않게 ✕만 둔다 */
		.floating-remove-btn {
			top: 3px;
			right: 3px;
			width: 32px;
			height: 32px;
			padding: 0;
		}
		.floating-remove-btn span {
			display: none;
		}
	}
</style>
