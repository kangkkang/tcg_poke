<script lang="ts">
	import HoloCard from './HoloCard.svelte';
	import { getStarterDeckPackages } from '#lib/domain/leveling-system';
	import type { StarterArchetypeId } from '#lib/domain/types';
	import { collectionStore } from '#lib/services/collection-store.svelte';

	interface Props {
		onClose: () => void;
		onStartBattle?: () => void;
	}

	let { onClose, onStartBattle }: Props = $props();

	const starterPackages = getStarterDeckPackages();

	let selectedId = $state<StarterArchetypeId>(
		collectionStore.progression.starterChosen ?? 'charmander'
	);

	const isInitialOnboarding = $derived(collectionStore.progression.starterChosen === null);

	function handleClaimStarter(id: StarterArchetypeId, goBattle = false) {
		selectedId = id;
		collectionStore.claimStarterDeck(id);
		if (goBattle && onStartBattle) {
			onStartBattle();
		}
	}
</script>

<div class="lab-backdrop" role="dialog" aria-modal="true" aria-label="오박사 연구소 20장 스타터 선택">
	<div class="lab-dialog">
		<header class="lab-header">
			<div class="prof-intro">
				<div class="prof-badge">🥼</div>
				<div>
					<span class="kicker">
						{isInitialOnboarding ? '첫 접속 환영 · 오박사 연구소' : '오박사 연구소 · 20장 공식 스타터'}
					</span>
					<h2>
						{isInitialOnboarding
							? '첫 여정을 함께할 20장 스타터 팩을 선택하세요!'
							: '오박사 연구소 20장 기본 스타터 팩 보관소'}
					</h2>
					<p>
						고레어도·진화 포켓몬 없이 <strong>순수 ♦1 노말 기본 포켓몬 7장</strong>과
						<strong>노말 함정 카드 4종 · 노말 아이템 2종</strong>으로 구성된 <strong>20장 고정 노말 스타터 팩</strong>입니다.
					</p>
				</div>
			</div>

			{#if !isInitialOnboarding}
				<button type="button" class="btn-close-lab" onclick={onClose} aria-label="닫기">✕</button>
			{/if}
		</header>

		<!-- 20장 고정 스타터 팩 핵심 구성 스트립 -->
		<section class="roadmap-strip" aria-label="20장 스타터 고정 규격 안내">
			<div class="roadmap-step unlocked">
				<div class="step-top">
					<span class="step-lv">DECK 20</span>
					<span class="step-state">20장 고정 규격</span>
				</div>
				<strong>20장 단일 공식 덱</strong>
				<small>모든 배틀 덱 20장 고정 · 3포인트 선취제</small>
			</div>
			<div class="roadmap-step unlocked">
				<div class="step-top">
					<span class="step-lv">NORMAL ♦1</span>
					<span class="step-state">진화·레어 0장</span>
				</div>
				<strong>순수 노말 기본 포켓몬 7장</strong>
				<small>전원 ♦1 노말 등급 · 부스터 개봉으로 상위 카드 수집</small>
			</div>
			<div class="roadmap-step unlocked">
				<div class="step-top">
					<span class="step-lv">TRAP ×4</span>
					<span class="step-state">노말 함정 수록</span>
				</div>
				<strong>♦1 노말 함정 4종 완비</strong>
				<small>베일 실드 · 연막 교대 · 비상 캡슐 · 기습 압정</small>
			</div>
		</section>

		<!-- 관동 스타팅 3종 선택 그리드 -->
		<section class="starter-grid">
			{#each starterPackages as pkg (pkg.id)}
				{@const isSelected = selectedId === pkg.id}
				{@const alreadyOwned = collectionStore.progression.unlockedStarterPacks.includes(pkg.id)}
				<div
					class="starter-card-Option"
					class:selected={isSelected}
					style:--accent={pkg.accentHex}
				>
					<div class="starter-top-tag">
						<span class="elem-pill">{pkg.emoji} {pkg.name}</span>
						{#if alreadyOwned}
							<span class="owned-pill">보유 중</span>
						{/if}
					</div>

					<div class="dual-preview-row">
						<div class="holo-mini-box">
							<HoloCard card={pkg.partnerShowcaseCard} lod="hand" eagerImage={true} />
							<span class="card-role-caption">♦1 노말 파트너</span>
						</div>
						<div class="evo-arrow">+</div>
						<div class="holo-mini-box">
							<HoloCard card={pkg.trapShowcaseCard} lod="hand" eagerImage={true} />
							<span class="card-role-caption">♦1 노말 함정</span>
						</div>
					</div>

					<p class="pkg-tagline">{pkg.tagline}</p>
					<p class="pkg-desc">{pkg.playstyle}</p>

					<div class="deck-recipe-pills">
						{#each pkg.entries as entry (entry.card.id)}
							<span class="recipe-chip">{entry.card.name} ×{entry.qty}</span>
						{/each}
					</div>

					<div class="upgrade-hint">🎯 수집 목표: {pkg.upgradeGoalText}</div>

					<div class="starter-cta-row">
						<button
							type="button"
							class="btn-pick-starter"
							onclick={() => handleClaimStarter(pkg.id, false)}
						>
							{alreadyOwned
								? `${pkg.emoji} 이 20장 덱 다시 장착`
								: isInitialOnboarding
									? `${pkg.emoji} 이 파트너로 시작 (+티켓 3장)`
									: `${pkg.emoji} 추가 무료 수령 & 장착`}
						</button>
						{#if isInitialOnboarding}
							<button
								type="button"
								class="btn-pick-and-battle"
								onclick={() => handleClaimStarter(pkg.id, true)}
							>
								⚔️ 선택 후 바로 20장 첫 배틀!
							</button>
						{/if}
					</div>
				</div>
			{/each}
		</section>


		{#if isInitialOnboarding}
			<footer class="lab-skip-foot">
				<button type="button" class="btn-later" onclick={onClose}>
					나중에 선택하고 먼저 부스터 팩 구경하기
				</button>
			</footer>
		{/if}
	</div>
</div>

<style>
	.lab-backdrop {
		position: fixed;
		inset: 0;
		z-index: 320;
		background: rgba(3, 7, 18, 0.84);
		backdrop-filter: blur(10px);
		display: flex;
		align-items: flex-start;
		justify-content: center;
		overflow-y: auto;
		padding: 1.5rem 1rem 3rem;
	}

	.lab-dialog {
		width: min(1160px, 100%);
		background: linear-gradient(180deg, #0f172a 0%, #090e1c 100%);
		border: 1px solid rgba(125, 211, 252, 0.28);
		border-radius: 24px;
		padding: 1.4rem 1.5rem;
		box-shadow: 0 30px 70px rgba(0, 0, 0, 0.75);
		display: flex;
		flex-direction: column;
		gap: 1.2rem;
	}

	.lab-header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 1rem;
	}

	.prof-intro {
		display: flex;
		align-items: flex-start;
		gap: 0.95rem;
	}

	.prof-badge {
		width: 52px;
		height: 52px;
		border-radius: 16px;
		background: linear-gradient(135deg, #0284c7, #6366f1);
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 1.7rem;
		flex-shrink: 0;
		box-shadow: 0 8px 20px rgba(2, 132, 199, 0.4);
	}

	.kicker {
		display: inline-block;
		font-size: 0.75rem;
		font-weight: 800;
		color: #38bdf8;
		letter-spacing: 0.05em;
		margin-bottom: 0.2rem;
	}

	.prof-intro h2 {
		margin: 0;
		font-size: 1.32rem;
		color: #f8fafc;
	}

	.prof-intro p {
		margin: 0.35rem 0 0;
		font-size: 0.85rem;
		color: #cbd5e1;
		line-height: 1.45;
	}

	.btn-close-lab {
		width: 36px;
		height: 36px;
		border-radius: 50%;
		border: 1px solid rgba(148, 163, 184, 0.3);
		background: rgba(30, 41, 59, 0.8);
		color: #e2e8f0;
		font-size: 1rem;
		cursor: pointer;
		flex-shrink: 0;
	}

	/* 3단계 로드맵 */
	.roadmap-strip {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.75rem;
	}

	.roadmap-step {
		background: rgba(15, 23, 42, 0.65);
		border: 1px dashed rgba(148, 163, 184, 0.28);
		border-radius: 14px;
		padding: 0.75rem 0.9rem;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		opacity: 0.68;
	}
	.roadmap-step.unlocked {
		opacity: 1;
		border-style: solid;
		border-color: rgba(56, 189, 248, 0.5);
		background: linear-gradient(135deg, rgba(14, 165, 233, 0.14), rgba(15, 23, 42, 0.9));
	}

	.step-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		font-size: 0.74rem;
		font-weight: 800;
	}
	.step-lv {
		color: #fde047;
	}
	.step-state {
		color: #7dd3fc;
	}
	.roadmap-step strong {
		font-size: 0.9rem;
		color: #f8fafc;
	}
	.roadmap-step small {
		font-size: 0.75rem;
		color: #94a3b8;
	}

	/* 관동 스타터 3종 그리드 */
	.starter-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 1rem;
	}

	.starter-card-Option {
		background: rgba(15, 23, 42, 0.82);
		border: 1.5px solid rgba(148, 163, 184, 0.22);
		border-radius: 18px;
		padding: 1rem;
		display: flex;
		flex-direction: column;
		gap: 0.7rem;
		transition: border-color 0.2s ease, box-shadow 0.2s ease;
	}
	.starter-card-Option:hover,
	.starter-card-Option.selected {
		border-color: var(--accent);
		box-shadow: 0 12px 30px rgba(0, 0, 0, 0.5), 0 0 0 1px var(--accent);
	}

	.starter-top-tag {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.elem-pill {
		font-size: 0.88rem;
		font-weight: 900;
		color: #f8fafc;
	}
	.owned-pill {
		font-size: 0.7rem;
		font-weight: 800;
		padding: 0.14rem 0.5rem;
		border-radius: 999px;
		background: rgba(16, 185, 129, 0.2);
		color: #6ee7b7;
		border: 1px solid rgba(16, 185, 129, 0.45);
	}

	.dual-preview-row {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.55rem;
		padding: 0.25rem 0;
	}
	.holo-mini-box {
		width: min(116px, 34vw);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.3rem;
	}
	.card-role-caption {
		font-size: 0.68rem;
		font-weight: 700;
		color: #cbd5e1;
	}
	.evo-arrow {
		color: #fde047;
		font-weight: 900;
		font-size: 1rem;
	}

	.pkg-tagline {
		margin: 0;
		font-size: 0.84rem;
		font-weight: 800;
		color: #f1f5f9;
	}
	.pkg-desc {
		margin: 0;
		font-size: 0.76rem;
		color: #94a3b8;
		line-height: 1.4;
	}

	.deck-recipe-pills {
		display: flex;
		flex-wrap: wrap;
		gap: 0.28rem;
	}
	.recipe-chip {
		font-size: 0.68rem;
		padding: 0.14rem 0.45rem;
		border-radius: 6px;
		background: rgba(30, 41, 59, 0.9);
		color: #cbd5e1;
		border: 1px solid rgba(148, 163, 184, 0.18);
	}

	.upgrade-hint {
		font-size: 0.73rem;
		color: #fde68a;
		background: rgba(250, 204, 21, 0.08);
		border: 1px solid rgba(250, 204, 21, 0.25);
		padding: 0.4rem 0.6rem;
		border-radius: 10px;
	}

	.starter-cta-row {
		margin-top: auto;
		display: flex;
		flex-direction: column;
		gap: 0.42rem;
	}

	.btn-pick-starter {
		width: 100%;
		padding: 0.68rem 0.9rem;
		border-radius: 12px;
		border: none;
		background: var(--accent);
		color: #fff;
		font-size: 0.84rem;
		font-weight: 800;
		cursor: pointer;
	}
	.btn-pick-and-battle {
		width: 100%;
		padding: 0.56rem 0.85rem;
		border-radius: 10px;
		border: 1px solid rgba(255, 255, 255, 0.26);
		background: rgba(30, 41, 59, 0.9);
		color: #f8fafc;
		font-size: 0.79rem;
		font-weight: 700;
		cursor: pointer;
	}

	.lab-skip-foot {
		display: flex;
		justify-content: center;
	}
	.btn-later {
		background: transparent;
		border: 1px dashed rgba(148, 163, 184, 0.4);
		color: #94a3b8;
		padding: 0.5rem 1.1rem;
		border-radius: 999px;
		font-size: 0.8rem;
		cursor: pointer;
	}

	@media (max-width: 960px) {
		.roadmap-strip,
		.starter-grid {
			grid-template-columns: 1fr;
		}
		.lab-backdrop {
			padding: 0.75rem 0.65rem 2.5rem;
		}
		.lab-dialog {
			padding: 1rem 0.95rem;
			border-radius: 18px;
		}
		.prof-intro h2 {
			font-size: 1.08rem;
		}
	}
</style>
