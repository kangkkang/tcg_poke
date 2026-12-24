<script lang="ts">
	import { isCardLocked } from '#lib/domain/booster-pack-catalog';
	import HoloCard from './HoloCard.svelte';
	import {
		classifyPokemonArchetype,
		ensurePlayableBattleCard,
		getArchetypeMeta
	} from '#lib/domain/attack-effects';
	import { localizeType } from '#lib/domain/ko-translator';
	import type { TacticalCardMeta } from '#lib/domain/tactical-catalog';
	import { getTrapTierLabel } from '#lib/domain/tactical-types';
	import type { TcgCard } from '#lib/domain/types';
	import { fetchKoreanCardDetail } from '#lib/services/tcg-catalog';
	import { collectionStore } from '#lib/services/collection-store.svelte';

	interface Props {
		card: TcgCard;
		battleMode?: boolean;
		onclose: () => void;
	}

	let { card, battleMode = false, onclose }: Props = $props();
	let feedback = $state('');
	let loadingDetails = $state(false);
	let resolvedCard = $state<TcgCard | null>(null);

	const baseCardId = $derived(card.id.split('#')[0]);
	const rawDisplayCard = $derived(resolvedCard?.id === card.id ? resolvedCard : card);
	const rawTacticalMeta = $derived(
		(rawDisplayCard as TcgCard & { tactical?: TacticalCardMeta }).tactical ?? null
	);
	const displayCard = $derived(
		rawDisplayCard.supertype === 'Pokémon' && rawTacticalMeta?.kind !== 'flip-monster'
			? ensurePlayableBattleCard(rawDisplayCard)
			: rawDisplayCard
	);
	const tacticalMeta = $derived(
		(displayCard as TcgCard & { tactical?: TacticalCardMeta }).tactical ?? rawTacticalMeta
	);
	const pokemonArchetypeMeta = $derived(
		displayCard.supertype === 'Pokémon' && tacticalMeta?.kind !== 'flip-monster'
			? getArchetypeMeta(classifyPokemonArchetype(displayCard))
			: null
	);
	const isTacticalSpecial = $derived(Boolean(tacticalMeta && tacticalMeta.kind !== 'standard'));
	const isItemCard = $derived(
		displayCard.supertype === 'Trainer' &&
			tacticalMeta?.kind !== 'trap' &&
			tacticalMeta?.kind !== 'field' &&
			displayCard.subtypes.some((s) => s === '아이템' || s === 'Item')
	);
	const effectiveRules = $derived.by(() => {
		const base = displayCard.rules ? [...displayCard.rules] : [];
		if (isItemCard && !base.some((r) => r.includes('몇 장이라도'))) {
			base.push('아이템은 자신의 차례에 몇 장이라도 사용할 수 있다.');
		}
		return base;
	});

	const trapTriggerInfo = $derived.by(() => {
		const trig = tacticalMeta?.trapTrigger;
		if (trig === 'on-attack') {
			return {
				badge: '⚔️ 공격 선언 시 (카운터 체인)',
				desc: '상대 포켓몬이 공격을 선언한 순간 뒷면에서 앞면으로 뒤집어 체인 발동합니다.'
			};
		}
		if (trig === 'on-summon') {
			return {
				badge: '📥 상대 소환 시 (소환 반응 체인)',
				desc: '상대가 출전 존에 포켓몬을 내놓는 순간 뒷면에서 앞면으로 뒤집어 기습 발동합니다.'
			};
		}
		return {
			badge: '⚡ 프리체인 (내 턴 · 상대 턴 상시)',
			desc: '세트한 다음 턴부터 원하는 타이밍에 언제든 앞면으로 뒤집어 즉시 발동합니다.'
		};
	});

	$effect(() => {
		const target = card;
		const lookupId = target.id.split('#')[0];
		const targetTactical = (target as TcgCard & { tactical?: TacticalCardMeta }).tactical;
		resolvedCard = null;
		feedback = '';
		if (target.cardSource === 'ko-pocket' && !target.detailsLoaded) {
			loadingDetails = true;
			fetchKoreanCardDetail(lookupId)
				.then((full) => {
					if (full && full.id === lookupId) {
						const merged = {
							...full,
							id: target.id,
							...(targetTactical ? { tactical: targetTactical } : {})
						} as TcgCard;
						resolvedCard = merged;
						collectionStore.enrichCardDetail(full);
					}
				})
				.finally(() => {
					loadingDetails = false;
				});
		}
	});

	const ownedCount = $derived(collectionStore.owned[baseCardId]?.count ?? 0);
	const inDeckCount = $derived(collectionStore.activeDeck.cards[baseCardId] ?? 0);
	const craftLocked = $derived(isCardLocked(displayCard));
	const craftCost = $derived(collectionStore.getCraftCost(displayCard));
	const deckFormatLabel = '20장 공식 덱';
	const maxCopyPerDeck = 2;

	function handleCraft() {
		if (collectionStore.craftCard(displayCard)) {
			feedback = `'${displayCard.name}' 카드를 제작해 바인더에 추가했습니다!`;
		} else {
			feedback = `크래프팅 더스트가 부족합니다 (필요: ${craftCost}✦)`;
		}
	}

	function handleAddToDeck() {
		const res = collectionStore.addCardToDeck(displayCard);
		if (res.ok) {
			feedback = `${deckFormatLabel}에 '${displayCard.name}' 카드를 추가했습니다 (${inDeckCount}/${maxCopyPerDeck}).`;
		} else {
			feedback = res.reason ?? '덱에 추가할 수 없습니다.';
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') onclose();
	}

	const ENERGY_BADGE_COLORS: Record<string, string> = {
		Fire: '#ef4444',
		Water: '#38bdf8',
		Grass: '#22c55e',
		Lightning: '#facc15',
		Psychic: '#c084fc',
		Fighting: '#ea580c',
		Darkness: '#334155',
		Metal: '#94a3b8',
		Dragon: '#d97706',
		Fairy: '#f472b6',
		Colorless: '#e2e8f0'
	};
</script>

<svelte:window onkeydown={handleKeydown} />

<div
	class="modal-backdrop"
	role="presentation"
	onclick={(e) => {
		if (e.target === e.currentTarget) onclose();
	}}
>
	<div class="modal-dialog" class:battle={battleMode} role="dialog" aria-modal="true" aria-label={displayCard.name}>
		<button class="close-btn" type="button" onclick={onclose} aria-label="닫기">✕</button>

		<div class="showcase-col">
			<div class="showcase-card-wrap">
				<HoloCard card={displayCard} lod="showcase" idleShimmer={false} />
			</div>
		</div>

		<div class="details-col">
			<div class="badges-row">
				{#if tacticalMeta?.kind === 'trap'}
					<span class="badge trap-tier-{tacticalMeta.trapTier ?? 'normal'}">
						{getTrapTierLabel(tacticalMeta.trapTier)} 함정
					</span>
				{:else if tacticalMeta?.kind === 'flip-monster'}
					<span class="badge flip-badge">🔄 플립 포켓몬</span>
				{:else if tacticalMeta?.kind === 'field'}
					<span class="badge field-badge">🏟️ 공유 필드</span>
				{:else}
					<span class="badge">
						{displayCard.supertype === 'Pokémon'
							? '⚡ 포켓몬'
							: displayCard.supertype === 'Trainer'
								? '🃏 트레이너즈'
								: '🔋 에너지'}
					</span>
				{/if}
				{#if pokemonArchetypeMeta}
					<span class="badge archetype-badge" title={pokemonArchetypeMeta.summary}>
						{pokemonArchetypeMeta.icon} {pokemonArchetypeMeta.label}
					</span>
				{/if}
				{#if tacticalMeta?.aceLimitOne}
					<span class="badge tier-6">ACE · 1장 제한</span>
				{/if}
			</div>

			<div class="title-row">
				<div>
					<h2>{displayCard.name.replace(/\s*\[FLIP\]$/, '')}</h2>
				</div>
				<div class="stat-Group">
					{#if displayCard.hp}
						<span class="hp-stat"><small>HP</small> {displayCard.hp}</span>
					{/if}
					{#if tacticalMeta}
						<span class="cp-stat"><small>CP</small> {tacticalMeta.cpCost}</span>
					{/if}
				</div>
			</div>

			{#if tacticalMeta?.kind !== 'trap' && tacticalMeta?.kind !== 'field' && (displayCard.subtypes.length > 0 || displayCard.types.length > 0 || displayCard.evolvesFrom)}
				{@const cleanSubtypes = displayCard.subtypes.filter((s) => !s.includes('플립'))}
				<p class="sub-meta">
					{cleanSubtypes.join(' / ') || '기본'}
					{#if displayCard.types.length > 0}
						· <strong>{displayCard.types.map((t) => localizeType(t)).join(', ')}</strong> 속성
					{/if}
					{#if displayCard.evolvesFrom}
						· 진화 전: <strong>{displayCard.evolvesFrom}</strong>
					{/if}
				</p>
			{/if}

			{#if loadingDetails}
				<div class="loading-detail-pill">한글 기술 · 특성 상세 정보를 불러오는 중입니다...</div>
			{/if}

			{#if tacticalMeta?.kind === 'trap'}
				<div class="stat-section">
					<h4>발동 타이밍</h4>
					<div class="ability-box trap-trigger-box">
						<span class="trap-trig-pill">{trapTriggerInfo.badge}</span>
						<p>{trapTriggerInfo.desc}</p>
					</div>
				</div>
				<div class="stat-section">
					<h4>함정 효과</h4>
					<div class="ability-box trap-effect-box tier-{tacticalMeta.trapTier ?? 'normal'}">
						<p>{(tacticalMeta.trapEffect ?? displayCard.trainerEffect ?? '').replace(/^\[[^\]]+\]\s*/, '')}</p>
					</div>
				</div>
			{:else if tacticalMeta?.kind === 'flip-monster'}
				<div class="stat-section">
					<h4>플립 효과</h4>
					<div class="ability-box flip-effect-box">
						<strong>🔄 {tacticalMeta.flipTitle}</strong>
						<p>{tacticalMeta.flipEffect}</p>
					</div>
					{#if tacticalMeta.activeFlipBonus}
						<div class="ability-box flip-bonus-box">
							<span class="ability-tag" style="background:#7c3aed;">✨ 능동 반전 보너스</span>
							<p>{tacticalMeta.activeFlipBonus}</p>
						</div>
					{/if}
				</div>
			{:else if displayCard.trainerEffect}
				<div class="stat-section">
					<h4>{tacticalMeta?.kind === 'field' ? '공유 필드 환경 효과' : '트레이너즈 효과'}</h4>
					<div class="ability-box">
						<p>{displayCard.trainerEffect}</p>
					</div>
				</div>
			{/if}

			{#if tacticalMeta?.kind !== 'flip-monster' && displayCard.abilities && displayCard.abilities.length > 0}
				<div class="stat-section">
					<h4>특성</h4>
					{#each displayCard.abilities as ab}
						<div class="ability-box">
							<span class="ability-tag">{ab.type}</span>
							<strong>{ab.name}</strong>
							<p>{ab.text}</p>
						</div>
					{/each}
				</div>
			{/if}

			{#if displayCard.attacks && displayCard.attacks.length > 0}
				<div class="stat-section">
					<h4>기술 (배틀 스탯)</h4>
					{#each displayCard.attacks as atk}
						<div class="attack-box">
							<div class="attack-head">
								<div class="cost-dots">
									{#each atk.cost as c}
										<span
											class="energy-dot"
											style="background: {ENERGY_BADGE_COLORS[c] ?? '#cbd5e1'}"
											title={localizeType(c)}
										>
											{localizeType(c).slice(0, 1)}
										</span>
									{/each}
								</div>
								<strong class="attack-name">{atk.name}</strong>
								{#if atk.damage}
									<span class="attack-dmg">{atk.damage}</span>
								{/if}
							</div>
							{#if atk.text}
								<p class="attack-desc">{atk.text}</p>
							{/if}
						</div>
					{/each}
				</div>
			{/if}

			{#if effectiveRules.length > 0}
				<div class="rules-box">
					{#each effectiveRules as rule}
						<p>• {rule}</p>
					{/each}
				</div>
			{/if}

			{#if displayCard.supertype === 'Pokémon'}
				<div class="combat-footer">
					<div>
						<span>약점 {#if (displayCard.weaknesses?.length ?? 0) > 0}<em>(+20)</em>{/if}</span>
						{#if displayCard.weaknesses && displayCard.weaknesses.length > 0}
							<div class="weakness-chips">
								{#each displayCard.weaknesses as w (w.type)}
									<span class="weak-chip">
										<i
											class="weak-dot"
											style="background: {ENERGY_BADGE_COLORS[w.type] ?? '#e2e8f0'}"
										></i>
										{localizeType(w.type)}
									</span>
								{/each}
							</div>
						{:else}
							<strong>없음</strong>
						{/if}
					</div>
					<div>
						<span>저항력</span>
						<strong>
							{displayCard.resistances
								?.map((r) => `${localizeType(r.type)} ${r.value}`)
								.join(', ') || '없음'}
						</strong>
					</div>
					<div>
						<span>후퇴 비용</span>
						<strong>{displayCard.convertedRetreatCost ?? 0} 에너지</strong>
					</div>
				</div>
			{/if}

			{#if !battleMode && !isTacticalSpecial}
				<div class="inventory-actions">
					<div class="owned-info">
						<span>보유 수량: <strong>{ownedCount}장</strong></span>
						<span>현재 {deckFormatLabel} 투입: <strong>{inDeckCount}장</strong></span>
					</div>
					<div class="action-btns">
						<button type="button" class="btn-craft" disabled={craftLocked} onclick={handleCraft}>
							{craftLocked ? '🔒 추후 공개' : `✦ 제작 (${craftCost}✦)`}
						</button>
						<button
							type="button"
							class="btn-deck"
							disabled={ownedCount === 0}
							onclick={handleAddToDeck}
						>
							+ 덱에 넣기
						</button>
					</div>
					{#if feedback}
						<p class="feedback-msg">{feedback}</p>
					{/if}
				</div>
			{/if}
		</div>
	</div>
</div>

<style>
	.modal-backdrop {
		position: fixed;
		inset: 0;
		z-index: 320;
		background: rgba(3, 7, 18, 0.84);
		backdrop-filter: blur(12px);
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 1.5rem;
	}

	.modal-dialog {
		position: relative;
		width: min(980px, 100%);
		max-height: 90vh;
		overflow-y: auto;
		background: linear-gradient(145deg, #0f172a, #1e293b);
		border: 1px solid rgba(148, 163, 184, 0.25);
		border-radius: 24px;
		padding: 2rem;
		display: grid;
		grid-template-columns: minmax(270px, 350px) 1fr;
		gap: 2.25rem;
		box-shadow: 0 28px 65px rgba(0, 0, 0, 0.75);
	}

	.close-btn {
		position: absolute;
		top: 0.9rem;
		right: 0.9rem;
		z-index: 30;
		width: 38px;
		height: 38px;
		border-radius: 50%;
		border: 1px solid rgba(255, 255, 255, 0.24);
		background: rgba(15, 23, 42, 0.88);
		color: #f8fafc;
		font-size: 1.1rem;
		cursor: pointer;
	}

	.showcase-col {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.9rem;
	}

	.showcase-card-wrap {
		width: min(320px, 100%);
	}

	.details-col {
		display: flex;
		flex-direction: column;
		gap: 0.85rem;
		color: #f1f5f9;
	}

	.badges-row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.45rem;
	}

	.badge {
		font-size: 0.75rem;
		font-weight: 700;
		padding: 0.25rem 0.65rem;
		border-radius: 999px;
		background: rgba(51, 65, 85, 0.85);
		color: #e2e8f0;
	}
	.badge.tier-6 { background: rgba(234, 179, 8, 0.26); color: #fde047; border: 1px solid rgba(250, 204, 21, 0.5); }
	.badge.archetype-badge { background: rgba(56, 189, 248, 0.22); color: #bae6fd; border: 1px solid rgba(56, 189, 248, 0.5); }
	.badge.trap-tier-normal { background: rgba(217, 70, 239, 0.24); color: #f5d0fe; border: 1px solid rgba(232, 121, 249, 0.45); }
	.badge.trap-tier-rare { background: rgba(99, 102, 241, 0.28); color: #bae6fd; border: 1px solid rgba(56, 189, 248, 0.55); }
	.badge.trap-tier-ultra { background: linear-gradient(135deg, rgba(245, 158, 11, 0.35), rgba(225, 29, 72, 0.35)); color: #fef08a; border: 1px solid rgba(250, 204, 21, 0.7); }
	.badge.flip-badge { background: rgba(14, 165, 233, 0.25); color: #7dd3fc; border: 1px solid rgba(56, 189, 248, 0.45); }
	.badge.field-badge { background: rgba(16, 185, 129, 0.25); color: #6ee7b7; border: 1px solid rgba(52, 211, 153, 0.45); }
	.stat-Group {
		display: flex;
		align-items: baseline;
		gap: 0.75rem;
		flex-shrink: 0;
	}
	.cp-stat {
		font-size: 1.35rem;
		font-weight: 900;
		color: #fde047;
	}
	.cp-stat small {
		font-size: 0.8rem;
		color: #fef08a;
	}
	.trap-trig-pill {
		display: inline-block;
		font-size: 0.76rem;
		font-weight: 800;
		padding: 0.2rem 0.6rem;
		border-radius: 999px;
		background: rgba(168, 85, 247, 0.24);
		border: 1px solid rgba(216, 180, 254, 0.45);
		color: #f3e8ff;
	}
	.trap-effect-box.tier-normal { border-color: rgba(232, 121, 249, 0.45); background: linear-gradient(145deg, rgba(59, 7, 100, 0.42), rgba(15, 23, 42, 0.78)); }
	.trap-effect-box.tier-rare { border-color: rgba(56, 189, 248, 0.52); background: linear-gradient(145deg, rgba(30, 27, 75, 0.62), rgba(15, 23, 42, 0.82)); }
	.trap-effect-box.tier-ultra { border-color: rgba(250, 204, 21, 0.68); background: linear-gradient(145deg, rgba(69, 10, 26, 0.58), rgba(30, 27, 75, 0.82)); }

	.loading-detail-pill {
		font-size: 0.82rem;
		color: #7dd3fc;
		background: rgba(14, 165, 233, 0.14);
		border: 1px solid rgba(56, 189, 248, 0.3);
		padding: 0.5rem 0.75rem;
		border-radius: 10px;
	}

	.title-row {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 0.45rem 0.85rem;
	}

	.title-row h2 {
		margin: 0;
		font-size: clamp(1.35rem, 4.5vw, 1.75rem);
		font-weight: 800;
	}

	.hp-stat {
		font-size: 1.45rem;
		font-weight: 900;
		color: #f87171;
	}
	.hp-stat small {
		font-size: 0.85rem;
		color: #fca5a5;
	}

	.sub-meta {
		margin: 0;
		font-size: 0.88rem;
		color: #cbd5e1;
	}

	.stat-section h4 {
		margin: 0.35rem 0 0.45rem;
		font-size: 0.82rem;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: #94a3b8;
	}

	.ability-box,
	.attack-box {
		background: rgba(15, 23, 42, 0.65);
		border: 1px solid rgba(148, 163, 184, 0.16);
		border-radius: 12px;
		padding: 0.75rem 0.9rem;
		margin-bottom: 0.5rem;
	}

	.ability-tag {
		display: inline-block;
		font-size: 0.7rem;
		font-weight: 800;
		background: #dc2626;
		color: white;
		padding: 0.1rem 0.45rem;
		border-radius: 6px;
		margin-right: 0.4rem;
	}

	.ability-box p,
	.attack-desc {
		margin: 0.35rem 0 0;
		font-size: 0.84rem;
		color: #cbd5e1;
		line-height: 1.45;
	}

	.attack-head {
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}

	.cost-dots {
		display: flex;
		gap: 0.25rem;
	}

	.energy-dot {
		width: 20px;
		height: 20px;
		border-radius: 50%;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		font-size: 0.68rem;
		font-weight: 900;
		color: #0f172a;
	}

	.attack-name {
		flex: 1;
		font-size: 0.98rem;
	}

	.attack-dmg {
		font-size: 1.15rem;
		font-weight: 900;
		color: #fde047;
	}

	.rules-box {
		font-size: 0.8rem;
		color: #fde68a;
		background: rgba(234, 179, 8, 0.1);
		border: 1px solid rgba(250, 204, 21, 0.25);
		border-radius: 10px;
		padding: 0.6rem 0.8rem;
	}
	.rules-box p { margin: 0.2rem 0; }

	.combat-footer {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.5rem;
		background: rgba(15, 23, 42, 0.55);
		padding: 0.65rem 0.85rem;
		border-radius: 12px;
		font-size: 0.82rem;
	}
	.combat-footer div {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
	}
	.combat-footer span { color: #94a3b8; font-size: 0.74rem; }
	.combat-footer span em {
		font-style: normal;
		color: #fbbf24;
		font-weight: 800;
	}
	.weakness-chips {
		display: flex;
		flex-direction: row !important;
		flex-wrap: wrap;
		gap: 0.28rem !important;
		margin-top: 0.1rem;
	}
	.weak-chip {
		display: inline-flex;
		align-items: center;
		gap: 0.26rem;
		padding: 0.12rem 0.42rem;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.08);
		border: 1px solid rgba(255, 255, 255, 0.14);
		color: #f8fafc !important;
		font-size: 0.75rem !important;
		font-weight: 800;
	}
	.weak-dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		display: inline-block;
	}

	.inventory-actions {
		margin-top: auto;
		padding-top: 0.85rem;
		border-top: 1px solid rgba(148, 163, 184, 0.18);
		display: flex;
		flex-direction: column;
		gap: 0.65rem;
	}

	.owned-info {
		display: flex;
		justify-content: space-between;
		font-size: 0.88rem;
		color: #cbd5e1;
	}

	.action-btns {
		display: flex;
		gap: 0.65rem;
		flex-wrap: wrap;
	}

	.btn-craft,
	.btn-deck {
		flex: 1;
		padding: 0.7rem 1rem;
		border-radius: 12px;
		font-weight: 700;
		font-size: 0.9rem;
		cursor: pointer;
		border: none;
	}

	.btn-craft {
		background: linear-gradient(135deg, #6366f1, #8b5cf6);
		color: white;
	}

	.btn-deck {
		background: linear-gradient(135deg, #0ea5e9, #10b981);
		color: #042f2e;
	}
	.btn-craft:disabled,
	.btn-deck:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.feedback-msg {
		margin: 0;
		font-size: 0.84rem;
		color: #6ee7b7;
	}

	/* 휴대폰: 카드에 이미 적힌 정보는 다시 보여 주지 않고 카드만 크게 표시 */
	@media (max-width: 780px) {
		.modal-backdrop {
			padding: 1rem;
		}
		.modal-dialog {
			display: flex;
			flex-direction: column;
			align-items: center;
			gap: 1rem;
			width: auto;
			max-width: 100%;
			max-height: none;
			overflow: visible;
			padding: 0;
			border: none;
			background: none;
			box-shadow: none;
		}
		.close-btn {
			position: fixed;
			top: calc(0.9rem + env(safe-area-inset-top));
			width: 44px;
			height: 44px;
		}
		.showcase-card-wrap {
			width: min(380px, 90vw, calc((100dvh - 250px) * 0.716));
			touch-action: none;
			user-select: none;
			-webkit-user-select: none;
			-webkit-touch-callout: none;
		}
		.battle .showcase-card-wrap {
			width: min(400px, 92vw, calc((100dvh - 130px) * 0.716));
		}
		.battle .details-col {
			display: none;
		}
		.details-col {
			width: min(380px, 90vw);
		}
		.details-col > :not(.inventory-actions):not(.loading-detail-pill) {
			display: none;
		}
	}
</style>
